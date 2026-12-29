import * as webpush from "jsr:@daaku/webpush@0.2.0";
import { createClient } from "npm:@supabase/supabase-js@2.118.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP_ORIGIN = "https://hayyze.pages.dev";
const VAPID_SUBJECT = "https://hayyze.pages.dev/about.html";
const DEVICE_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const HEX_HASH_RE = /^[0-9a-f]{64}$/;

const encoder = new TextEncoder();

// Supabase's hosted Edge Runtime currently runs Deno 2.1, which predates
// Uint8Array.fromBase64()/toBase64(). The Web Push JSR package uses those
// standard methods, so provide compatible base64/base64url implementations.
const Uint8ArrayCompat = Uint8Array as unknown as {
  fromBase64?: (input: string, options?: { alphabet?: string; lastChunkHandling?: string }) => Uint8Array;
};
if (typeof Uint8ArrayCompat.fromBase64 !== "function") {
  Object.defineProperty(Uint8Array, "fromBase64", {
    configurable: true,
    value(input: string, options?: { alphabet?: string }) {
      const alphabet = options?.alphabet || "base64";
      let normalized = input.replace(/\s/g, "");
      if (alphabet === "base64url") normalized = normalized.replace(/-/g, "+").replace(/_/g, "/");
      normalized += "=".repeat((4 - normalized.length % 4) % 4);
      const binary = atob(normalized);
      const output = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) output[i] = binary.charCodeAt(i);
      return output;
    },
  });
}
if (typeof Uint8Array.prototype.toBase64 !== "function") {
  Object.defineProperty(Uint8Array.prototype, "toBase64", {
    configurable: true,
    value(options?: { alphabet?: string; omitPadding?: boolean }) {
      let binary = "";
      for (const byte of this as Uint8Array) binary += String.fromCharCode(byte);
      let encoded = btoa(binary);
      if (options?.alphabet === "base64url") encoded = encoded.replace(/\+/g, "-").replace(/\//g, "_");
      if (options?.omitPadding) encoded = encoded.replace(/=+$/g, "");
      return encoded;
    },
  });
}

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  throw new Error("Supabase server credentials are not configured.");
}

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

type PushSubscription = {
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
};

type PushJob = {
  id: string;
  subscription_id: string;
  session_id: string;
  mode: "focus" | "break";
  payload: { title: string; body: string; url: string; tag: string };
  attempts: number;
};

function json(data: unknown, status = 200, origin: string | null = APP_ORIGIN) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  });
  if (origin === APP_ORIGIN) {
    headers.set("Access-Control-Allow-Origin", APP_ORIGIN);
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization, apikey, x-client-info, X-Hayyiz-Dispatch-Token");
    headers.set("Access-Control-Max-Age", "86400");
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function randomUrlToken(bytes = 32) {
  const value = crypto.getRandomValues(new Uint8Array(bytes));
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function equalSecretFixedTime(supplied: string, expected: string) {
  const [left, right] = await Promise.all([sha256Hex(supplied), sha256Hex(expected)]);
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

async function authorizeLinkedSubscription(req: Request, deviceHash: string) {
  const { data: existing, error } = await admin.from("hayyiz_push_subscriptions")
    .select("user_id").eq("device_hash", deviceHash).maybeSingle();
  if (error) throw error;
  if (!existing?.user_id) return null;
  const authorization = req.headers.get("authorization") || "";
  const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
  if (!tokenMatch) throw new Error("A valid account session is required for this subscription.");
  const { data: authData, error: authError } = await admin.auth.getUser(tokenMatch[1]);
  if (authError || !authData.user || authData.user.id !== existing.user_id) {
    throw new Error("The subscription belongs to a different account.");
  }
  return existing.user_id as string;
}

function safeEndpoint(endpoint: unknown): URL {
  if (typeof endpoint !== "string" || endpoint.length > 4096) {
    throw new Error("Invalid push endpoint.");
  }
  const url = new URL(endpoint);
  const host = url.hostname.toLowerCase();
  const allowed =
    host === "fcm.googleapis.com" ||
    host.endsWith(".push.apple.com") ||
    host === "push.apple.com" ||
    host.endsWith(".push.services.mozilla.com") ||
    host === "push.services.mozilla.com" ||
    host === "notify.windows.com" ||
    host.endsWith(".notify.windows.com");
  if (
    url.protocol !== "https:" || !allowed || url.username || url.password ||
    (url.port && url.port !== "443") || url.hash
  ) {
    throw new Error("Unsupported push service endpoint.");
  }
  return url;
}

async function getPushConfig() {
  const read = async () => {
    const { data, error } = await admin.rpc("hayyiz_read_web_push_config");
    if (error) throw error;
    return (data || {}) as Record<string, string>;
  };

  let config = await read();
  if (
    !config.hayyiz_web_push_vapid_public ||
    !config.hayyiz_web_push_vapid_private ||
    !config.hayyiz_web_push_vapid_subject ||
    !config.hayyiz_web_push_dispatch_token
  ) {
    const privateKey = await webpush.generateVapidKey();
    const publicKey = await webpush.vapidPublicKey(privateKey);
    try {
      const { error } = await admin.rpc("hayyiz_store_web_push_config", {
        p_vapid_public: publicKey,
        p_vapid_private: JSON.stringify(privateKey),
        p_vapid_subject: VAPID_SUBJECT,
        p_dispatch_token: randomUrlToken(),
      });
      if (error) throw error;
    } catch (error) {
      // Another first-time initializer may have won the Vault insert race.
      config = await read();
      if (
        !config.hayyiz_web_push_vapid_public ||
        !config.hayyiz_web_push_vapid_private ||
        !config.hayyiz_web_push_dispatch_token
      ) throw error;
    }
    config = await read();
  }

  const vapidPrivateKey = JSON.parse(config.hayyiz_web_push_vapid_private);
  if (!config.hayyiz_web_push_vapid_public) {
    throw new Error("Web Push public key is missing.");
  }
  return { ...config, vapidPrivateKey };
}

function validDeviceToken(value: unknown): value is string {
  return typeof value === "string" && DEVICE_TOKEN_RE.test(value);
}

async function readBody(req: Request) {
  const raw = await req.text();
  if (raw.length > 16_384) throw new Error("Request body is too large.");
  const value = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid request.");
  }
  return value as Record<string, unknown>;
}

async function userHasAccountConsent(userId: string): Promise<boolean> {
  const { data, error } = await admin
    .from("hayyiz_auth_consents")
    .select("user_id")
    .eq("user_id", userId)
    .eq("age_confirmed_18", true)
    .eq("terms_version", "2026-12-03")
    .eq("privacy_notice_version", "2026-12-27")
    .limit(1);
  if (error) throw error;
  return Array.isArray(data) && data.some((row) => row?.user_id === userId);
}

async function storeSubscription(deviceHash: string, subscription: PushSubscription, userId: string | null) {
  const endpoint = safeEndpoint(subscription.endpoint);
  if (
    !subscription.keys ||
    typeof subscription.keys.p256dh !== "string" ||
    typeof subscription.keys.auth !== "string" ||
    subscription.keys.p256dh.length > 256 ||
    subscription.keys.auth.length > 256
  ) throw new Error("Invalid push subscription keys.");

  const record: Record<string, unknown> = {
    device_hash: deviceHash,
    subscription,
    endpoint_host: endpoint.hostname,
    enabled: true,
    updated_at: new Date().toISOString(),
  };
  // Attach the device to the signed-in account when a valid user JWT is present.
  // Guest subscriptions remain device-scoped and continue to work without an account.
  if (userId) record.user_id = userId;
  const { error } = await admin.from("hayyiz_push_subscriptions").upsert(record, { onConflict: "device_hash" });
  if (error) throw error;
}

async function sendPush(subscription: PushSubscription, payload: Record<string, unknown>) {
  safeEndpoint(subscription.endpoint);
  const config = await getPushConfig();
  return await webpush.send(subscription, JSON.stringify(payload), {
    vapid: config.vapidPrivateKey,
    subscriber: config.hayyiz_web_push_vapid_subject || VAPID_SUBJECT,
    ttl: 600,
    urgency: "high",
  });
}

async function dispatchJobs() {
  const { data: jobs, error } = await admin.rpc("hayyiz_claim_due_web_push_jobs", {
    p_limit: 50,
  });
  if (error) throw error;

  const results: Array<{ id: string; status: string }> = [];
  for (const job of (jobs || []) as PushJob[]) {
    const { data: row, error: subscriptionError } = await admin
      .from("hayyiz_push_subscriptions")
      .select("id, subscription, enabled")
      .eq("id", job.subscription_id)
      .maybeSingle();

    if (subscriptionError || !row || !row.enabled) {
      await admin.from("hayyiz_push_jobs")
        .update({ status: "failed", last_error: "subscription_unavailable" })
        .eq("id", job.id);
      results.push({ id: job.id, status: "failed" });
      continue;
    }

    try {
      await sendPush(row.subscription as PushSubscription, {
        ...job.payload,
        icon: "/android-chrome-192x192.png",
        badge: "/favicon-32x32.png",
        requireInteraction: false,
      });
      await admin.from("hayyiz_push_jobs").update({
        status: "sent",
        sent_at: new Date().toISOString(),
        claimed_at: null,
        last_error: null,
      }).eq("id", job.id);
      results.push({ id: job.id, status: "sent" });
    } catch (error) {
      const statusCode = Number((error as { statusCode?: number })?.statusCode || 0);
      const message = statusCode ? "push_http_" + statusCode : "push_delivery_error";

      if (statusCode === 404 || statusCode === 410) {
        await admin.from("hayyiz_push_subscriptions")
          .update({ enabled: false, updated_at: new Date().toISOString() })
          .eq("id", job.subscription_id);
        await admin.from("hayyiz_push_jobs").update({
          status: "failed", last_error: "subscription_expired", claimed_at: null,
        }).eq("id", job.id);
        results.push({ id: job.id, status: "expired" });
      } else if ((statusCode === 429 || statusCode >= 500 || !statusCode) && job.attempts < 5) {
        const delaySeconds = Math.min(300, 15 * (2 ** Math.max(0, job.attempts - 1)));
        await admin.from("hayyiz_push_jobs").update({
          status: "pending",
          scheduled_at: new Date(Date.now() + delaySeconds * 1000).toISOString(),
          claimed_at: null,
          last_error: message,
        }).eq("id", job.id);
        results.push({ id: job.id, status: "retry" });
      } else {
        await admin.from("hayyiz_push_jobs").update({
          status: "failed", claimed_at: null, last_error: message,
        }).eq("id", job.id);
        results.push({ id: job.id, status: "failed" });
      }
    }
  }

  return { claimed: (jobs || []).length, results };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    if (origin !== APP_ORIGIN) return json({ error: "Origin not allowed." }, 403, null);
    return json({ ok: true }, 200, origin);
  }
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405, null);

  try {
    const body = await readBody(req);
    const action = body.action;

    if (action === "dispatch") {
      const config = await getPushConfig();
      const supplied = req.headers.get("x-hayyiz-dispatch-token") || "";
      if (!supplied || !(await equalSecretFixedTime(supplied, config.hayyiz_web_push_dispatch_token))) {
        return json({ error: "Unauthorized." }, 401, null);
      }
      return json(await dispatchJobs(), 200, null);
    }

    if (origin !== APP_ORIGIN) return json({ error: "Origin not allowed." }, 403, null);

    if (action === "initialize") {
      const config = await getPushConfig();
      return json({ publicKey: config.hayyiz_web_push_vapid_public });
    }

    if (!validDeviceToken(body.deviceToken)) {
      return json({ error: "Invalid device token." }, 400, origin);
    }
    const deviceHash = await sha256Hex(body.deviceToken);

    if (action === "subscribe") {
      let userId: string | null = null;
      try { await authorizeLinkedSubscription(req, deviceHash); }
      catch (_) { return json({ error: "A valid session for the linked account is required." }, 401, origin); }
      const authorization = req.headers.get("authorization") || "";
      if (authorization) {
        const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
        if (!tokenMatch) return json({ error: "Invalid user session." }, 401, origin);
        const { data: authData, error: authError } = await admin.auth.getUser(tokenMatch[1]);
        if (authError || !authData.user) return json({ error: "Invalid user session." }, 401, origin);
        userId = authData.user.id;
        if (!(await userHasAccountConsent(userId))) {
          return json({ error: "Complete the account age and policy consent first." }, 403, origin);
        }
      }
      const subscription = body.subscription as PushSubscription;
      if (!subscription || typeof subscription !== "object") {
        return json({ error: "Missing push subscription." }, 400, origin);
      }
      safeEndpoint(subscription.endpoint);
      if (JSON.stringify(subscription).length > 8192) {
        return json({ error: "Subscription is too large." }, 413, origin);
      }
      await storeSubscription(deviceHash, subscription, userId);
      return json({ ok: true }, 200, origin);
    }

    if (action === "unsubscribe") {
      const { data: existing, error: lookupError } = await admin
        .from("hayyiz_push_subscriptions")
        .select("id")
        .eq("device_hash", deviceHash)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (existing) {
        // The jobs table has ON DELETE CASCADE; deleting the subscription also
        // removes queued payloads and stops future delivery to this device.
        const { error: deleteError } = await admin
          .from("hayyiz_push_subscriptions")
          .delete()
          .eq("id", existing.id);
        if (deleteError) throw deleteError;
      }
      return json({ ok: true, removed: Boolean(existing) }, 200, origin);
    }

    if (action === "test") {
      try { await authorizeLinkedSubscription(req, deviceHash); }
      catch (_) { return json({ error: "A valid session for the linked account is required." }, 401, origin); }
      await getPushConfig();
      const { data: sub, error } = await admin.from("hayyiz_push_subscriptions")
        .select("id, subscription, enabled, last_test_sent_at")
        .eq("device_hash", deviceHash)
        .maybeSingle();
      if (error) throw error;
      if (!sub || !sub.enabled) {
        return json({ error: "Push subscription not found. Enable notifications again." }, 404, origin);
      }
      if (sub.last_test_sent_at && Date.now() - Date.parse(sub.last_test_sent_at) < 30_000) {
        return json({ error: "Please wait before sending another test notification." }, 429, origin);
      }
      await admin.from("hayyiz_push_subscriptions")
        .update({ last_test_sent_at: new Date().toISOString() })
        .eq("id", sub.id);
      try {
        await sendPush(sub.subscription as PushSubscription, {
          title: "حيز — اختبار إشعار الخلفية",
          body: "وصل هذا الإشعار عبر Web Push من خادم حيز.",
          icon: "/android-chrome-192x192.png",
          badge: "/favicon-32x32.png",
          tag: "hayyiz-web-push-test",
          url: "/pomodoro.html",
        });
        return json({ ok: true, accepted: true }, 200, origin);
      } catch (error) {
        const statusCode = Number((error as { statusCode?: number })?.statusCode || 0);
        if (statusCode === 404 || statusCode === 410) {
          await admin.from("hayyiz_push_subscriptions")
            .update({ enabled: false, updated_at: new Date().toISOString() })
            .eq("id", sub.id);
        }
        console.error(statusCode || "delivery_error");
        return json({ error: "Push service rejected the test notification.", statusCode }, 502, origin);
      }
    }

    if (action === "schedule") {
      try { await authorizeLinkedSubscription(req, deviceHash); }
      catch (_) { return json({ error: "A valid session for the linked account is required." }, 401, origin); }
      const mode = body.mode;
      const sessionId = body.sessionId;
      const scheduledAt = new Date(String(body.scheduledAt || ""));
      const durationMinutes = Number(body.durationMinutes);
      const breakMinutes = Number(body.breakMinutes);
      if (
        (mode !== "focus" && mode !== "break") ||
        typeof sessionId !== "string" || sessionId.length < 6 || sessionId.length > 120 ||
        !Number.isFinite(scheduledAt.getTime()) ||
        scheduledAt.getTime() < Date.now() - 120_000 ||
        scheduledAt.getTime() > Date.now() + 4 * 60 * 60 * 1000 ||
        !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 180 ||
        !Number.isInteger(breakMinutes) || breakMinutes < 1 || breakMinutes > 60
      ) return json({ error: "Invalid timer schedule." }, 400, origin);

      await getPushConfig();
      const payload = mode === "focus"
        ? {
            title: "حيز — انتهى وقت التركيز",
            body: "أحسنت! أتممت جلسة التركيز (" + durationMinutes + " دقيقة). حان وقت الاستراحة (" + breakMinutes + " دقائق).",
            url: "/pomodoro.html",
            tag: "hayyiz-pomodoro-focus-" + sessionId,
          }
        : {
            title: "حيز — انتهت الاستراحة",
            body: "انتهت الاستراحة (" + durationMinutes + " دقائق). حان وقت العودة إلى التركيز.",
            url: "/pomodoro.html",
            tag: "hayyiz-pomodoro-break-" + sessionId,
          };

      const { data, error } = await admin.rpc("hayyiz_schedule_web_push_job", {
        p_device_hash: deviceHash,
        p_session_id: sessionId,
        p_mode: mode,
        p_scheduled_at: scheduledAt.toISOString(),
        p_payload: payload,
      });
      if (error) throw error;
      return json({ ok: true, jobId: data }, 200, origin);
    }

    if (action === "cancel") {
      const sessionId = typeof body.sessionId === "string" ? body.sessionId : null;
      if (sessionId && (sessionId.length < 6 || sessionId.length > 120)) {
        return json({ error: "Invalid session identifier." }, 400, origin);
      }
      await getPushConfig();
      const { data, error } = await admin.rpc("hayyiz_cancel_web_push_jobs", {
        p_device_hash: deviceHash,
        p_session_id: sessionId,
      });
      if (error) throw error;
      return json({ ok: true, cancelled: data || 0 }, 200, origin);
    }

    return json({ error: "Unknown action." }, 400, origin);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "unknown_error");
    return json({ error: "Web Push request failed." }, 500, origin === APP_ORIGIN ? origin : null);
  }
});
