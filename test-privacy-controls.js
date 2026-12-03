const fs = require('node:fs');
const assert = require('node:assert/strict');

const read = path => fs.readFileSync(path, 'utf8');
const analytics = read('analytics.js');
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

assert.match(analytics, /analytics_storage:\s*'denied'/, 'Analytics consent defaults to denied');
assert.match(analytics, /currentChoice\(\) !== 'granted'/, 'Analytics sends no events without opt-in');
assert.match(analytics, /hayyizOpenAnalyticsPreferences/, 'Visitors can reopen analytics preferences');
assert.match(analytics, /hayyiz-analytics-consent-v1/, 'Analytics choice is persisted');
assert.match(analytics, /Domain=' \+ hostname/, 'Cookie removal includes the current site host domain');
assert.match(analytics, /hayyiz-consent-actions button/, 'Accept and reject share the same button style');

assert.match(privacy, /مدة الاحتفاظ والحذف/, 'Privacy notice describes deletion and retention');
assert.match(privacy, /حقوقك وكيفية ممارستها/, 'Privacy notice explains data subject rights');
assert.match(privacy, /طوكيو/, 'Privacy notice identifies the current Supabase region');
assert.match(privacy, /Google Analytics/, 'Privacy notice describes analytics processing');
assert.match(privacy, /15 دقيقة/, 'Privacy notice states the AI operational event retention threshold');
assert.match(privacy, /الاسم القانوني للمشغّل:.*يُستكمل من المشغّل/, 'Privacy notice leaves the legal operator name for the owner to complete');
assert.match(privacy, /عنوان المشغّل:.*يُستكمل من المشغّل/, 'Privacy notice leaves the operator address for the owner to complete');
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
assert.match(supabase, /hayyiz_privacy_notice_version:\s*'2026-12-03'/, 'Supabase metadata records the current privacy version');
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
