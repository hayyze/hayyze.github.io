const assert = require('node:assert/strict');
const fs = require('node:fs');

const edge = fs.readFileSync('./supabase/functions/hayyiz-web-push/index.ts', 'utf8');
const worker = fs.readFileSync('./sw.js', 'utf8');
const timer = fs.readFileSync('./pomodoro.js', 'utf8');
const migration = fs.readFileSync('./supabase/migrations/20261201091451_hayyiz_web_push.sql', 'utf8');

assert.match(edge, /jsr:@daaku\/webpush@0\.2\.0/, 'Edge Function uses a pinned WebCrypto-native Web Push library');
assert.match(edge, /hayyiz_read_web_push_config/, 'Edge Function reads server-side VAPID configuration from Vault');
assert.match(edge, /hayyiz_schedule_web_push_job/, 'Edge Function schedules timer completion on the server');
assert.match(edge, /hayyiz_claim_due_web_push_jobs/, 'Edge Function claims due server-side timer jobs');
assert.match(edge, /x-hayyiz-dispatch-token/, 'Cron dispatcher is protected by a Vault-held secret');
assert.match(edge, /safeEndpoint\(subscription\.endpoint\)/, 'Push endpoint host is validated before server requests');
assert.match(edge, /statusCode === 404 \|\| statusCode === 410/, 'Expired push subscriptions are disabled');
assert.match(edge, /Uint8Array.*fromBase64|Object\.defineProperty\(Uint8Array, "fromBase64"/s, 'Edge Runtime receives the required base64 compatibility method');

assert.match(worker, /self\.addEventListener\('push'/, 'Service Worker receives remote Push events');
assert.match(worker, /event\.waitUntil\(self\.registration\.showNotification/, 'Push events immediately display a visible system notification');

assert.match(timer, /registration\.pushManager\.subscribe/, 'Client subscribes the PWA to Web Push');
assert.match(timer, /applicationServerKey: decodeVapidPublicKey\(pushPublicKey\)/, 'Client subscribes using the server VAPID public key');
assert.match(timer, /action: 'schedule'/, 'Starting a timer schedules a remote notification');
assert.match(timer, /action: 'cancel'/, 'Pausing/resetting a timer cancels the remote notification');
assert.match(timer, /enqueuePushMutation/, 'Schedule/cancel calls are serialized to prevent pause/resume races');
assert.match(timer, /const pushDeviceStorage = window\.localStorage/, 'Push subscription credentials remain device-scoped across Hayyiz accounts');
assert.match(timer, /action: 'test'/, 'Enable button verifies delivery with a real server push');
assert.match(timer, /isStandaloneWebApp\(\)/, 'iOS browser tabs are distinguished from installed Home Screen apps');
assert.match(timer, /PUSH_ACTIVE_SESSION_KEY/, 'Local notifications are deduplicated against successfully scheduled remote pushes');

assert.match(migration, /ALTER TABLE public\.hayyiz_push_subscriptions ENABLE ROW LEVEL SECURITY/, 'Push subscriptions enforce RLS');
assert.match(migration, /ALTER TABLE public\.hayyiz_push_jobs ENABLE ROW LEVEL SECURITY/, 'Push jobs enforce RLS');
assert.match(migration, /REVOKE ALL PRIVILEGES ON TABLE public\.hayyiz_push_subscriptions\s+FROM PUBLIC, anon, authenticated/, 'Push subscription rows are not exposed to browser roles');
assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.hayyiz_read_web_push_config\(\)\s+TO service_role/, 'Only trusted server role can read VAPID secrets');
assert.match(migration, /cron\.schedule\(/, 'Database schedules the background dispatcher');
assert.match(migration, /'15 seconds'/, 'Background dispatcher runs at 15-second intervals');

console.log('PASS Web Push scheduling, security, and Service Worker regression checks');
