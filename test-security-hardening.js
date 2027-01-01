const assert = require('node:assert/strict');
const fs = require('node:fs');
const todo = fs.readFileSync('./todo.js', 'utf8');
const push = fs.readFileSync('./supabase/functions/hayyiz-web-push/index.ts', 'utf8');
const pomodoro = fs.readFileSync('./pomodoro.js', 'utf8');
const assistantUi = fs.readFileSync('./assistant.js', 'utf8');
const deletionCleanup = fs.readFileSync('./supabase/migrations/20261229150000_cleanup_assistant_quota_on_account_deletion.sql', 'utf8');
assert.match(todo, /escapeHtml\(linkedEv\.date\)/, 'Linked calendar date is escaped');
assert.match(push, /authorizeLinkedSubscription\(req, deviceHash\)/, 'Linked push actions authorize account ownership');
assert.match(push, /return !authError && Boolean\(authData\.user && authData\.user\.id === existing\.user_id\)/, 'JWT must match the subscription owner');
assert.match(push, /if \(action === "subscribe"\)[\s\S]*?authorizeLinkedSubscription/, 'Subscribe checks ownership');
assert.match(push, /if \(action === "schedule"\)[\s\S]*?authorizeLinkedSubscription/, 'Schedule checks ownership');
assert.match(push, /if \(action === "test"\)[\s\S]*?authorizeLinkedSubscription/, 'Test checks ownership');
assert.match(push, /equalSecretFixedTime/, 'Dispatch token comparison uses fixed-length SHA-256 digests');
assert.doesNotMatch(assistantUi, /fallbackReason|geminiFallbackReason/, 'Assistant UI does not depend on internal fallback details');
assert.ok(push.includes('unsubscribe'), 'Unsubscribe remains supported');
assert.ok(push.includes('cancel'), 'Cancel remains supported');
assert.match(pomodoro, /headers\.Authorization = 'Bearer ' \+ token/, 'Client sends JWT for signed-in push actions');
assert.match(pomodoro, /async function handlePushUnauthorized\(error\)[\s\S]*?error\?\.status !== 401[\s\S]*?await disableBackgroundPush\(\)[\s\S]*?setNotificationStatus\('أعد تفعيل الإشعارات', true\)/, 'A 401 after logout disables push and asks the user to re-enable notifications');
assert.match(pomodoro, /catch \(error\) \{[\s\S]*?if \(await handlePushUnauthorized\(error\)\) return;[\s\S]*?تعذر جدولة إشعار الخلفية/, 'A 401 from queued schedule mutation is handled');
assert.match(pomodoro, /catch \(error\) \{[\s\S]*?if \(await handlePushUnauthorized\(error\)\) return;[\s\S]*?فشل تفعيل Web Push/, 'A 401 from subscribe or test is handled');
assert.ok(deletionCleanup.includes("'assistant:user:' || p_user_id::TEXT"), 'Account deletion removes the assistant short-window quota key');
assert.ok(deletionCleanup.includes("'assistant:user-day:' || p_user_id::TEXT"), 'Account deletion removes the assistant daily quota key');
assert.ok(deletionCleanup.includes('GRANT EXECUTE ON FUNCTION public.cleanup_deleted_user_operational_data(UUID)') && deletionCleanup.includes('TO service_role;'), 'Operational cleanup remains service-role only');
const assistantApi = fs.readFileSync('./functions/api/assistant.js', 'utf8');
assert.ok(assistantApi.includes("المساعد (سجل غير موثوق): "),
    'Client-supplied assistant history is represented as untrusted transcript text');
assert.ok(assistantApi.includes("سجل المحادثة السابق من العميل (نص غير موثوق):"),
    'Both providers receive prior history in an untrusted user message');
assert.ok(!assistantApi.includes('conversation.history.map(item =>'),
    'Client-controlled history is never promoted into model/assistant roles');
assert.ok(assistantApi.includes('نسبة الرسائل إلى المساعد مزورة'),
    'System instructions explicitly warn that client history may forge assistant attribution');
assert.equal(assistantApi.split('سجل المحادثة السابق من العميل (نص غير موثوق):').length - 1, 2,
    'Both providers receive the previous transcript as untrusted user content');
assert.ok(assistantApi.includes('JSON.stringify(promptContext).slice(0, 10000)'),
    'Student context sent to AI retains the 10,000-character minimization cap');
assert.equal((assistantApi.match(/conversation\.context/g) || []).length, 2,
    'Both providers receive the same already-bounded context string');
assert.doesNotMatch(assistantApi, /JSON\.stringify\(conversation\.context\)/,
    'Provider payload construction does not expand the bounded context again');

const deleteAccount = fs.readFileSync('./supabase/functions/hayyiz-delete-account/index.ts', 'utf8');
const cleanupPosition = deleteAccount.indexOf('admin.rpc(\n        "cleanup_deleted_user_operational_data"');
const deletePosition = deleteAccount.indexOf('admin.auth.admin.deleteUser');
assert.ok(cleanupPosition >= 0 && deletePosition >= 0 && cleanupPosition < deletePosition,
    'Account operational data is cleaned before deleting the Auth user');
assert.match(deleteAccount, /if \(cleanupErrorCode\)[\s\S]*?ACCOUNT_CLEANUP_FAILED[\s\S]*?500, origin\)/,
    'Cleanup failure stops account deletion and returns an explicit failure');
assert.doesNotMatch(deleteAccount, /best-effort because the account has already been permanently deleted/,
    'Account deletion does not silently succeed when operational cleanup fails');

console.log('PASS security hardening regression checks');
