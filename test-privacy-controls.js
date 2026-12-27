const fs = require('node:fs');
const assert = require('node:assert/strict');

const read = path => fs.readFileSync(path, 'utf8');
const privacy = read('privacy.html');
const terms = read('terms.html');
const authUi = read('auth-ui.js');
const supabase = read('supabase.js');
const assistant = read('functions/api/assistant.js');
const deleteFn = read('supabase/functions/hayyiz-delete-account/index.ts');
const pushFn = read('supabase/functions/hayyiz-web-push/index.ts');
const migration = read('supabase/migrations/20261202080000_privacy_data_rights.sql');
const pomodoro = read('pomodoro.js');
const pomodoroHtml = read('pomodoro.html');
const authConsentHtml = read('auth-consent.html');
const authConsentJs = read('auth-consent.js');
const authConsentMigration = read('supabase/migrations/20261227090000_hayyiz_auth_consents.sql');
const sync = read('sync.js');
const middleware = read('functions/_middleware.js');
const headers = read('_headers');
const serviceWorker = read('sw.js');
const assistantApi = read('functions/api/assistant.js');
const webPush = read('supabase/functions/hayyiz-web-push/index.ts');


assert.match(privacy, /مدة الاحتفاظ والحذف/, 'Privacy notice describes deletion and retention');
assert.match(privacy, /حقوقك وكيفية ممارستها/, 'Privacy notice explains data subject rights');
assert.match(privacy, /طوكيو/, 'Privacy notice identifies the current Supabase region');
assert.doesNotMatch(privacy, /Google Analytics|hayyiz-analytics-consent-v1/, 'Privacy notice contains no third-party analytics consent flow');
assert.match(privacy, /15 دقيقة/, 'Privacy notice states the AI operational event retention threshold');
assert.match(privacy, /مشاري علي محمد عسيري/, 'Privacy notice identifies the legal operator');
assert.doesNotMatch(privacy, /عنوان المشغّل|يُستكمل من المشغّل/, 'Privacy notice does not expose an unfilled operator address placeholder');
assert.match(privacy, /75 دقيقة/, 'Privacy notice explains the effective AI event retention under hourly cleanup');
assert.match(privacy, /25 ساعة/, 'Privacy notice explains the effective rate-limit record retention');
assert.match(privacy, /30 يومًا وساعة/, 'Privacy notice explains the hourly tombstone and push-job cleanup interval');
assert.match(privacy, /تعمل كل ساعة/, 'Privacy notice states the cleanup cadence');
assert.doesNotMatch(privacy, /لم تُنشر في هذه النسخة|قبل اعتبار الامتثال مكتملًا/, 'Public policy does not expose internal readiness notes');
assert.equal(fs.existsSync('docs/privacy-operations.md'), false, 'Internal privacy operations checklist is not published in the public repository');
assert.doesNotMatch(privacy, /عدم جمع البيانات الشخصية/, 'Privacy metadata does not falsely claim no personal data is collected');

assert.match(terms, /15\. الحسابات والقاصرون/, 'Terms restrict account features to adults');
assert.match(terms, /الجهة القضائية المختصة في المملكة/, 'Terms identify Saudi Arabia as the applicable jurisdiction without naming a specific court');
assert.match(terms, /لا تغني عن مراجعة المعلم أو الرجوع إلى المصدر الرسمي/, 'Terms warn that AI replies require teacher or official-source review');
assert.match(privacy, /أتم 18 سنة هجرية كاملة/, 'Privacy notice restricts accounts, sync and AI to adults');
assert.match(privacy, /إقرارًا ذاتيًا/, 'Privacy notice describes age confirmation as self-declaration');
assert.match(privacy, /إذا اكتشفنا أن حسابًا يعود إلى قاصر/, 'Privacy notice explains deletion when a minor account is discovered or reported');
assert.match(authUi, /id="auth-terms-privacy-accept" required/, 'Sign-up requires a separate terms/privacy checkbox');
assert.match(authUi, /id="auth-age-18-accept" required/, 'Sign-up requires a separate age-18 checkbox');
assert.match(authUi, /أقر بأنني أتممت 18 سنة هجرية أو أكثر/, 'Age acknowledgement uses the Saudi Hijri age-of-majority threshold');
assert.match(authUi, /يمكن استخدام جميع أدوات حيز دون حساب/, 'Sign-up explains that guest tools remain available');
assert.match(authUi, /!form\.querySelector\('#auth-terms-privacy-accept'\)\?\.checked/, 'Sign-up handler blocks submission without terms/privacy acknowledgement');
assert.match(authUi, /!form\.querySelector\('#auth-age-18-accept'\)\?\.checked/, 'Sign-up handler blocks submission without age-18 acknowledgement');
assert.match(supabase, /hayyiz_age_confirmed_18:\s*true/, 'Supabase registration metadata stores the age declaration');
assert.match(supabase, /hayyiz_age_confirmed_18_at:\s*new Date\(\)\.toISOString\(\)/, 'Supabase registration metadata stores the declaration timestamp');
assert.match(supabase, /hayyiz_terms_version:\s*'2026-12-03'/, 'Supabase metadata records the current terms version');
assert.match(supabase, /hayyiz_privacy_notice_version:\s*'2026-12-27'/, 'Supabase metadata records the current privacy version');
assert.match(authUi, /id="auth-google-link" href="auth-consent\.html"/, 'Email sign-in and sign-up route Google through the legal-consent page');
assert.match(authConsentHtml, /id="auth-consent-age"/, 'Google consent page requires an explicit age declaration');
assert.match(authConsentHtml, /id="auth-consent-policies"/, 'Google consent page requires a separate terms and privacy acknowledgement');
assert.match(authConsentHtml, /أقر بأنني أتممت 18 سنة هجرية أو أكثر/, 'Google consent page uses the agreed short age declaration');
assert.match(authConsentHtml, /href="terms\.html"/, 'Google consent page links to the terms');
assert.match(authConsentHtml, /href="privacy\.html"/, 'Google consent page links to the privacy notice');
assert.match(authConsentJs, /ageCheckbox\.checked && policiesCheckbox\.checked/, 'Google OAuth remains disabled until both legal acknowledgements are checked');
assert.match(authConsentJs, /provider: 'google'/, 'Google consent page starts the Google OAuth provider');
assert.match(authConsentJs, /hayyiz-pending-google-consent/, 'Google consent is carried across the OAuth redirect in tab-scoped storage');
assert.match(authConsentJs, /redirectTo: new URL\('\.\/', window\.location\.href\)/, 'Google OAuth returns to the same site origin');
assert.match(supabase, /hayyiz_auth_consents/, 'Google consent is persisted in Supabase after authentication');
assert.match(authConsentMigration, /ENABLE ROW LEVEL SECURITY/, 'Consent evidence table enables RLS');
assert.match(authConsentMigration, /auth\.uid\(\).*user_id/s, 'Consent evidence is restricted to the authenticated account');
assert.match(authConsentMigration, /DEFAULT statement_timestamp\(\)/, 'Consent time is generated by the database');
assert.doesNotMatch(authConsentMigration, /GRANT INSERT/, 'Clients cannot insert or supply consent evidence directly');
assert.match(authConsentMigration, /record_hayyiz_auth_consent/, 'Authenticated users submit consent through a server-controlled RPC');
assert.match(authConsentMigration, /auth\\.jwt\\(\\)/, 'The consent RPC derives the sign-in provider from the verified JWT');
assert.match(authConsentMigration, /capture_hayyiz_signup_consent/, 'New email registrations capture the existing declaration in an Auth trigger');
assert.match(authConsentMigration, /Require account legal consent/, 'RLS adds a restrictive consent gate to account data tables');
assert.doesNotMatch(authConsentMigration, /GRANT UPDATE|GRANT DELETE/, 'Authenticated users cannot rewrite or delete consent evidence');
assert.match(sync, /hayyizHasPendingGoogleConsent\(\)\) return false/, 'Cloud sync is blocked until pending Google consent is recorded');
assert.match(middleware, /'\/auth-consent\.html'/, 'Legal consent page bypasses ad and nonce rewriting');
assert.match(middleware, /page === '\/auth-consent\.html'\) return/, 'Legal consent page is excluded from server-view analytics');
assert.match(headers, /\/auth-consent\.html[\s\S]*?Cache-Control: no-store[\s\S]*?X-Robots-Tag: noindex/, 'Legal consent page is non-cacheable and excluded from indexing');
assert.match(serviceWorker, /'\.\/auth-consent\.css'/, 'Service Worker precaches legal-consent styling');
assert.match(serviceWorker, /'\.\/auth-consent\.js'/, 'Service Worker precaches legal-consent behavior');
assert.match(assistantApi, /hasAccountConsent\(user\)/, 'The AI endpoint rejects accounts without a stored consent record');
assert.match(webPush, /userHasAccountConsent\(userId\)/, 'Account-linked push subscriptions require a consent record');
assert.match(assistant, /env\.GEMINI_ENABLED === 'true' && env\.GEMINI_ALLOW_EXTERNAL_PROVIDER === 'true'/, 'Gemini remains disabled unless both explicit opt-in flags are true');
assert.match(assistant, /لا تفعّل Gemini المجاني مع جمهور قد يضم قاصرين دون مراجعة شروط Google/, 'Assistant source warns against enabling free Gemini with a potentially underage audience');
assert.match(authUi, /signInWithPassword\(\{ email: userEmail, password \}\)/, 'Account deletion requires password reauthentication');
assert.match(authUi, /hayyiz-delete-account/, 'Account deletion calls the server endpoint');
assert.match(authUi, /hayyizStorage\.clear\(\)/, 'Successful deletion clears current-device account storage');

assert.match(deleteFn, /admin\.auth\.getUser\(match\[1\]\)/, 'Deletion target is resolved from the verified bearer token');
assert.match(deleteFn, /last_sign_in_at/, 'Deletion requires a recent authenticated sign-in');
assert.match(deleteFn, /admin\.auth\.admin\.deleteUser\(userId, false\)/, 'Account deletion permanently removes the auth user');
assert.match(deleteFn, /WORKSPACE_TRANSFER_REQUIRED/, 'Deletion protects shared workspace data');
assert.match(deleteFn, /SHARED_TASKS_TRANSFER_REQUIRED/, 'Deletion protects shared tasks created by the account');
assert.match(deleteFn, /cleanup_deleted_user_operational_data/, 'Deletion cleans up account-bound AI events and rate-limit counters');
assert.match(migration, /cleanup_deleted_user_operational_data/, 'Migration provides a service-role-only operational-data cleanup helper');


assert.match(pushFn, /authorization\.match\(\/\^Bearer\\s\+/, 'Push account linking parses a standard bearer header');
assert.match(pushFn, /record\.user_id = userId/, 'Push subscriptions are linked to a verified signed-in account');
assert.match(pushFn, /action === "unsubscribe"/, 'Push endpoint supports server-side unsubscription');
assert.match(pushFn, /Access-Control-Allow-Headers.*Authorization/, 'Push CORS permits the optional user JWT');

assert.match(migration, /REFERENCES auth\.users\(id\) ON DELETE CASCADE/, 'Account deletion cascades to linked push subscriptions');
assert.match(migration, /deleted_at < pg_catalog\.now\(\) - INTERVAL '30 days'/, 'Expired deleted payloads are purged after the disclosed period');
assert.match(migration, /jsonb_build_object\('id', item_id\)/, 'Only minimal sync tombstone metadata remains after payload purge');
assert.match(migration, /cron\.schedule/, 'The purge runs automatically');
assert.match(migration, /session_user IN \('postgres', 'supabase_admin'\)/, 'Only trusted database maintenance sessions bypass sync write auth checks');
assert.match(migration, /v_trusted_maintenance BOOLEAN/, 'Maintenance bypass is explicitly scoped');


assert.match(pomodoroHtml, /disable-notifications-btn/, 'Timer offers an unsubscribe control');
assert.match(pomodoro, /action: 'unsubscribe'/, 'Unsubscribe removes the server-side subscription and queued jobs');

console.log('PASS: privacy, consent, deletion, retention, and Web Push controls');
