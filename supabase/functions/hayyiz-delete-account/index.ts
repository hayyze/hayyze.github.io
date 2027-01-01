import { createClient } from "npm:@supabase/supabase-js@2.118.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const APP_ORIGIN = "https://hayyze.pages.dev";

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

function json(body: Record<string, unknown>, status = 200, origin: string | null = APP_ORIGIN) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  });
  if (origin === APP_ORIGIN) {
    headers.set("Access-Control-Allow-Origin", APP_ORIGIN);
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "authorization, apikey, x-client-info, content-type");
    headers.set("Access-Control-Max-Age", "86400");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    if (origin !== APP_ORIGIN) return json({ error: "Origin not allowed." }, 403, null);
    return json({ ok: true }, 200, origin);
  }
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405, null);
  if (origin !== APP_ORIGIN) return json({ error: "Origin not allowed." }, 403, null);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return json({ error: "Account deletion is not configured." }, 503, origin);
  }

  try {
    const authorization = req.headers.get("authorization") || "";
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (!match) return json({ error: "Authentication required." }, 401, origin);

    const raw = await req.text();
    if (raw.length > 4096) return json({ error: "Request is too large." }, 413, origin);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw);
    } catch {
      return json({ error: "Invalid request body." }, 400, origin);
    }
    if (body.confirmation !== "DELETE") {
      return json({ error: "Explicit account-deletion confirmation is required." }, 400, origin);
    }

    // Resolve identity from the signed Supabase access token. Never accept a user id
    // supplied by the browser as the deletion target.
    const { data: authData, error: authError } = await admin.auth.getUser(match[1]);
    if (authError || !authData.user) {
      return json({ error: "The session is no longer valid. Sign in again." }, 401, origin);
    }
    const userId = authData.user.id;
    const lastSignInAt = Date.parse(authData.user.last_sign_in_at || "");
    if (!Number.isFinite(lastSignInAt) || Date.now() - lastSignInAt > 5 * 60 * 1000) {
      return json({
        error: "لأمان حسابك، أعد إدخال كلمة المرور ثم أعد طلب حذف الحساب.",
        code: "RECENT_AUTHENTICATION_REQUIRED",
      }, 401, origin);
    }

    // Do not cascade-delete a shared workspace or leave it without an owner.
    // Ask the account holder to arrange a transfer through support first.
    const { data: createdWorkspaces, error: workspaceError } = await admin
      .from("workspaces")
      .select("id")
      .eq("created_by", userId);
    if (workspaceError) throw workspaceError;
    const createdIds = new Set((createdWorkspaces || []).map((workspace) => workspace.id));

    for (const workspace of createdWorkspaces || []) {
      const { count, error } = await admin
        .from("workspace_members")
        .select("user_id", { count: "exact", head: true })
        .eq("workspace_id", workspace.id)
        .neq("user_id", userId);
      if (error) throw error;
      if ((count || 0) > 0) {
        return json({
          error: "لديك مساحة مشتركة أنشأتها. حفاظًا على بيانات الأعضاء، اطلب نقل ملكيتها عبر hayyze.privacy@gmail.com قبل حذف الحساب.",
          code: "WORKSPACE_TRANSFER_REQUIRED",
        }, 409, origin);
      }
    }

    // A task creator can own shared tasks inside a workspace they do not own.
    // Block deletion rather than allowing the tasks.creator_id cascade to remove shared work.
    const { data: createdTasks, error: tasksError } = await admin
      .from("tasks")
      .select("id, workspace_id, scope")
      .eq("creator_id", userId)
      .not("workspace_id", "is", null);
    if (tasksError) throw tasksError;

    for (const task of createdTasks || []) {
      if (task.scope === "me") continue;
      const { count, error } = await admin
        .from("workspace_members")
        .select("user_id", { count: "exact", head: true })
        .eq("workspace_id", task.workspace_id)
        .neq("user_id", userId);
      if (error) throw error;
      if ((count || 0) > 0) {
        return json({
          error: "أنشأت مهمة مشتركة يستخدمها أعضاء آخرون. اطلب نقل ملكية المهمة عبر hayyze.privacy@gmail.com قبل حذف الحساب.",
          code: "SHARED_TASKS_TRANSFER_REQUIRED",
        }, 409, origin);
      }
    }

    const { data: ownedWorkspaces, error: ownerError } = await admin
      .from("workspace_members")
      .select("workspace_id")
      .eq("user_id", userId)
      .eq("role", "owner");
    if (ownerError) throw ownerError;

    for (const membership of ownedWorkspaces || []) {
      // A workspace created by this user and containing no other members will
      // cascade with the account. Other workspaces must keep an owner.
      if (createdIds.has(membership.workspace_id)) continue;
      const { count, error } = await admin
        .from("workspace_members")
        .select("user_id", { count: "exact", head: true })
        .eq("workspace_id", membership.workspace_id)
        .eq("role", "owner")
        .neq("user_id", userId);
      if (error) throw error;
      if ((count || 0) === 0) {
        return json({
          error: "أنت المالك الوحيد لمساحة لا تملك صلاحية حذفها ضمن هذا الحساب. اطلب نقل الملكية عبر hayyze.privacy@gmail.com قبل حذف الحساب.",
          code: "WORKSPACE_TRANSFER_REQUIRED",
        }, 409, origin);
      }
    }

    // Clean account-linked operational data before deleting the Auth user.
    // If cleanup cannot be confirmed, keep the account intact so deletion can be retried.
    let cleanupErrorCode = "";
    try {
      const { error: operationalCleanupError } = await admin.rpc(
        "cleanup_deleted_user_operational_data",
        { p_user_id: userId },
      );
      if (operationalCleanupError) cleanupErrorCode = operationalCleanupError.code || "cleanup_error";
    } catch (_) {
      cleanupErrorCode = "cleanup_unavailable";
    }
    if (cleanupErrorCode) {
      console.error("Account operational-data cleanup failed:", cleanupErrorCode);
      return json({
        error: "تعذر تنظيف بيانات الحساب التشغيلية الآن. لم يُحذف الحساب؛ حاول مجددًا أو تواصل مع الدعم.",
        code: "ACCOUNT_CLEANUP_FAILED",
      }, 500, origin);
    }

    // The auth.users foreign-key cascades remove the profile, cloud-sync rows,
    // account-owned workspaces/tasks, sessions, and account-linked push subscriptions.
    // Revoke refresh-token sessions across devices before deleting the user.
    // Already-issued access JWTs may remain cryptographically valid until exp.
    const { error: revokeError } = await admin.auth.admin.signOut(match[1], "global");
    if (revokeError) {
      console.warn("Account session revocation returned an error:", revokeError.code || "auth_error");
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(userId, false);
    if (deleteError) {
      console.error("Account deletion failed:", deleteError.code || "auth_admin_error");
      return json({
        error: "تعذر حذف الحساب الآن. تواصل مع الدعم لطلب الإتلاف اليدوي.",
        code: "ACCOUNT_DELETION_FAILED",
      }, 500, origin);
    }

    return json({ ok: true }, 200, origin);
  } catch (error) {
    console.error("Account deletion request failed:", error instanceof Error ? error.message : "unknown_error");
    return json({ error: "تعذر معالجة طلب حذف الحساب. تواصل مع الدعم." }, 500, origin);
  }
});
