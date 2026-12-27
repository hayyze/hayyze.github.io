/**
 * test-security-audit.js — Comprehensive Automated Security & Rate Limiting Audit Suite
 * Validates RLS rules, server-side rate limits, payload limits, auth safety, and secret isolation.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('=== RUNNING HAYYIZ SECURITY & AUDIT TEST SUITE ===\n');

let passedTests = 0;

function runTest(name, fn) {
    try {
        fn();
        console.log(`✅ PASS: ${name}`);
        passedTests++;
    } catch (err) {
        console.error(`❌ FAIL: ${name}`);
        console.error(err);
        process.exit(1);
    }
}

// 1. Audit SQL Migration File for Security Standards
runTest('SQL Security: db-pre-request function ERRCODE PGRST with status 429 DETAIL and NOTIFY reload', () => {
    const sql = fs.readFileSync(path.join(__dirname, 'supabase-schema-and-security.sql'), 'utf8');
    assert.ok(sql.includes("PERFORM set_config('response.status', '429', FALSE);"),
        'db-pre-request must set HTTP status 429 with is_local=FALSE');
    assert.ok(sql.includes("ERRCODE = 'PGRST'"),
        'db-pre-request exception must use ERRCODE = \'PGRST\'');
    assert.ok(sql.includes('"status": 429'),
        'db-pre-request DETAIL payload must specify status: 429');
    assert.ok(sql.includes('"status_text": "Too Many Requests"'),
        'db-pre-request DETAIL payload must specify Too Many Requests status text');
    assert.ok(sql.includes("headers_jsonb->>'x-forwarded-for'"),
        'IP extraction must parse x-forwarded-for header from request.headers');
    assert.ok(sql.includes("pgrst.db_pre_request = 'private.pre_request'"),
        'PostgREST db-pre-request setting must register private.pre_request');
    assert.ok(sql.includes("NOTIFY pgrst, 'reload config';"),
        'Must issue NOTIFY pgrst, \'reload config\' after setting db_pre_request');
    assert.ok(sql.includes("GRANT EXECUTE ON FUNCTION private.pre_request() TO authenticator;"),
        'private.pre_request must grant EXECUTE to authenticator role');
});

// 4. PostgREST db-pre-request Integration Logic Simulator
runTest('PostgREST Pre-Request Functional Simulation: 2xx normal vs 429 rate-limited responses', () => {
    // Simulated PostgREST GUC state and rate limit table
    const rateLimitsStore = new Map();
    let gucStatus = '200';
    let gucHeaders = [];

    function checkRateLimitSim(key, maxAttempts, windowSec) {
        const now = Date.now();
        const entry = rateLimitsStore.get(key);
        if (!entry || entry.expiresAt < now) {
            rateLimitsStore.set(key, { attempts: 1, expiresAt: now + windowSec * 1000 });
            return true;
        }
        if (entry.attempts < maxAttempts) {
            entry.attempts++;
            return true;
        }
        return false;
    }

    function preRequestSim(reqMethod, reqPath, headersJson, userUid) {
        if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(reqMethod) && (!reqPath || reqPath.includes('sync_items'))) {
            let userAllowed = true;
            let ipAllowed = true;
            let clientIp = 'unknown';

            if (headersJson && headersJson['x-forwarded-for']) {
                clientIp = headersJson['x-forwarded-for'].split(',')[0].trim();
            }

            if (userUid) {
                userAllowed = checkRateLimitSim(`sync_write_user:${userUid}`, 2, 60); // Max 2 for testing
            }
            if (clientIp !== 'unknown') {
                ipAllowed = checkRateLimitSim(`sync_write_ip:${clientIp}`, 3, 60); // Max 3 for testing
            }

            if (!userAllowed || !ipAllowed) {
                gucStatus = '429';
                gucHeaders = [{ 'Retry-After': '60' }];
                throw new Error('PGRST: Rate limit exceeded {"status": 429, "status_text": "Too Many Requests"}');
            }
        }
        gucStatus = '200';
        return true;
    }

    // Attempt 1 & 2: Normal write requests for user_123 -> Status 200
    assert.doesNotThrow(() => preRequestSim('POST', '/sync_items', { 'x-forwarded-for': '192.168.1.1' }, 'user_123'));
    assert.strictEqual(gucStatus, '200');

    assert.doesNotThrow(() => preRequestSim('POST', '/sync_items', { 'x-forwarded-for': '192.168.1.1' }, 'user_123'));
    assert.strictEqual(gucStatus, '200');

    // Attempt 3: User limit breached -> Throws exception & sets HTTP 429 + Retry-After header
    assert.throws(() => preRequestSim('POST', '/sync_items', { 'x-forwarded-for': '192.168.1.1' }, 'user_123'), /PGRST/);
    assert.strictEqual(gucStatus, '429');
    assert.deepStrictEqual(gucHeaders, [{ 'Retry-After': '60' }]);
});

runTest('SQL Security: Trigger returns OLD on DELETE operations', () => {
    const sql = fs.readFileSync(path.join(__dirname, 'supabase-schema-and-security.sql'), 'utf8');
    assert.ok(sql.includes("IF TG_OP = 'DELETE' THEN"), 'Trigger missing TG_OP = DELETE handling');
    assert.ok(sql.includes("RETURN OLD;"), 'Trigger must return OLD on DELETE');
});

runTest('SQL Security: private.check_rate_limit uses an atomic upsert', () => {
    const sql = fs.readFileSync(path.join(__dirname, 'supabase-schema-and-security.sql'), 'utf8');
    assert.ok(sql.includes('INSERT INTO private.rate_limits AS rate_limit'),
        'Rate limits must use an atomic INSERT');
    assert.ok(sql.includes('ON CONFLICT (key) DO UPDATE'),
        'Rate limits must atomically increment concurrent requests');
    assert.ok(!sql.includes('SELECT * INTO rec FROM private.rate_limits WHERE key = p_key FOR UPDATE;'),
        'Do not rely on FOR UPDATE to lock a missing rate-limit row');
});

runTest('SQL Security: all authenticated workspace RPC writes are rate-limited', () => {
    const sql = fs.readFileSync(path.join(__dirname, 'supabase-schema-and-security.sql'), 'utf8');
    const actions = ['workspace_create', 'workspace_invite', 'task_create', 'task_progress', 'focus_session_write'];
    actions.forEach(action => assert.ok(sql.includes(`private.consume_rpc_rate_limit('${action}')`),
        `Missing server-side rate limit for ${action}`));
    assert.ok(sql.includes('REVOKE ALL ON FUNCTION private.check_rate_limit(TEXT, INT, INT) FROM PUBLIC, anon, authenticated;'),
        'The internal rate-limit primitive must not be callable by API roles');
});

runTest('SQL Security: direct writes cannot bypass validated workspace RPCs', () => {
    const sql = fs.readFileSync(path.join(__dirname, 'supabase-schema-and-security.sql'), 'utf8');
    assert.ok(sql.includes('REVOKE INSERT ON public.workspaces, public.tasks, public.workspace_members, public.task_members'),
        'Workspace/task/member inserts must be RPC-only');
    assert.ok(sql.includes('REVOKE INSERT, UPDATE ON public.task_progress'),
        'Task progress must be written through the permission-checking RPC');
    assert.ok(sql.includes("IF TG_OP = 'INSERT' AND NOT private.consume_rpc_rate_limit('focus_session_write') THEN"),
        'Legacy focus-session inserts must be rate-limited at the table trigger');
    assert.ok(sql.includes("RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$"),
        'The idempotent focus RPC must execute with its validated server privileges');
});

runTest('SQL Security: profile emails are not granted to authenticated users', () => {
    const sql = fs.readFileSync(path.join(__dirname, 'supabase-schema-and-security.sql'), 'utf8');
    assert.ok(sql.includes('REVOKE SELECT (email) ON public.profiles FROM PUBLIC, anon, authenticated;'),
        'Email SELECT must be explicitly revoked');
    assert.ok(sql.includes('GRANT SELECT (id, display_name, updated_at) ON public.profiles TO authenticated;'),
        'Only non-sensitive profile columns should be granted');
    assert.ok(!/GRANT SELECT\s*\([^)]*\bemail\b/i.test(sql),
        'Do not grant email visibility through another column-level grant');
});

runTest('PDF Security: patched PDF.js runtime does not enable document scripting', () => {
    const draw = fs.readFileSync(path.join(__dirname, 'draw.html'), 'utf8');
    const core = fs.readFileSync(path.join(__dirname, 'pdf.min.mjs'), 'utf8');
    const worker = fs.readFileSync(path.join(__dirname, 'pdf.worker.min.mjs'), 'utf8');
    assert.match(draw, /PDFJS_VERSION\s*=\s*['"]6\.4\.299['"]/, 'The pinned PDF.js release must be newer than the security fix');
    assert.match(draw, /enableXfa\s*:\s*false/, 'XFA document support must remain disabled explicitly');
    assert.match(draw, /GlobalWorkerOptions\.workerSrc\s*=\s*PDFJS_LOCAL_WORKER/, 'The patched same-origin worker must be selected');
    assert.match(core, /6\.4\.299/, 'The core artifact must match the pinned patched release');
    assert.match(worker, /6\.4\.299/, 'The worker artifact must match the pinned patched release');
    assert.doesNotMatch(draw, /isEvalSupported\s*:|enableScripting\s*:|disableScripting\s*:/, 'Do not rely on obsolete or unsupported PDF.js loading parameters');
});

runTest('SQL Security: All SECURITY DEFINER functions set search_path = \'\'', () => {
    const sql = fs.readFileSync(path.join(__dirname, 'supabase-schema-and-security.sql'), 'utf8');
    const headers = sql.split(/CREATE OR REPLACE FUNCTION\s+/i).slice(1).map(part => part.split(/\bAS\s+\$\$/i)[0]);
    const definers = headers.filter(header => /\bSECURITY DEFINER\b/i.test(header));
    assert.ok(definers.length > 0, 'Expected privileged functions in the schema');
    definers.forEach(header => assert.match(header, /SET\s+search_path\s*=\s*''/i,
        'Privileged function must set its own empty search_path: ' + header.split('(')[0]));
});

runTest('SQL Security: RLS policies strictly enforce auth.uid() = user_id', () => {
    const sql = fs.readFileSync(path.join(__dirname, 'supabase-schema-and-security.sql'), 'utf8');
    assert.match(sql, /\(select auth\.uid\(\)\) = user_id/i, 'Own-row policies must check the caller ID once per statement');
});

runTest('SQL Security: Private schema permissions revoked from public, anon, and authenticated', () => {
    const sql = fs.readFileSync(path.join(__dirname, 'supabase-schema-and-security.sql'), 'utf8');
    assert.ok(sql.includes('REVOKE ALL ON ALL TABLES IN SCHEMA private FROM PUBLIC, anon, authenticated;'),
        'Private tables must be revoked from public');
    assert.ok(sql.includes('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC, anon, authenticated;'),
        'Private functions must be revoked from public');
});

runTest('SQL Security: cleanup_old_tombstones revoked from authenticated and granted to service_role', () => {
    const sql = fs.readFileSync(path.join(__dirname, 'supabase-schema-and-security.sql'), 'utf8');
    assert.ok(sql.includes('REVOKE ALL ON FUNCTION public.cleanup_old_tombstones(INT) FROM PUBLIC, anon, authenticated;'),
        'cleanup_old_tombstones must be revoked from public/anon/authenticated');
    assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.cleanup_old_tombstones(INT) TO service_role;'),
        'cleanup_old_tombstones must be granted only to service_role');
});

// 2. Client Code Base Secret Leak Audit
runTest('Secret Audit: No service_role key present in client JavaScript files', () => {
    const jsFiles = ['supabase.js', 'sync.js', 'auth-ui.js', 'common.js'];
    jsFiles.forEach(file => {
        const content = fs.readFileSync(path.join(__dirname, file), 'utf8');
        assert.ok(!content.includes('service_role'), `File ${file} contains reference to service_role!`);
        assert.ok(!content.includes('secret'), `File ${file} contains reference to secret!`);
    });
});

runTest('Supply-chain Security: browser SDK and local PDF.js artifacts are version-pinned', () => {
    const supabase = fs.readFileSync(path.join(__dirname, 'supabase.js'), 'utf8');
    const draw = fs.readFileSync(path.join(__dirname, 'draw.html'), 'utf8');
    const core = fs.readFileSync(path.join(__dirname, 'pdf.min.mjs'), 'utf8');
    const worker = fs.readFileSync(path.join(__dirname, 'pdf.worker.min.mjs'), 'utf8');
    assert.ok(supabase.includes('@supabase/supabase-js@2.118.0/dist/umd/supabase.js'),
        'Supabase SDK must be pinned to a tested release');
    assert.ok(supabase.includes("script.integrity = 'sha384-TcHRA3zBbn+Lexh5n+Oil4guNPOS3rjNDpGRAN46u/s/mB2IZ50ceC6TYDU2yvgK'"), 'Dynamic Supabase SDK must use the verified SRI hash');
    assert.ok(supabase.includes("script.crossOrigin = 'anonymous'"), 'Dynamic Supabase SDK must use anonymous CORS');
    const htmlFiles = fs.readdirSync(__dirname).filter(file => file.endsWith('.html'));
    const sdkTags = htmlFiles.flatMap(file => {
        const html = fs.readFileSync(path.join(__dirname, file), 'utf8');
        return [...html.matchAll(/<script\\b[^>]*@supabase\\/supabase-js@2[^>]*><\\/script>/g)].map(match => ({ file, tag: match[0] }));
    });
    assert.equal(sdkTags.length, 11, 'Exactly 11 HTML pages should load the browser Supabase SDK directly');
    sdkTags.forEach(({ file, tag }) => {
        assert.ok(tag.includes('supabase-js@2.118.0/dist/umd/supabase.js'), `${file} must use the pinned SDK`);
        assert.ok(tag.includes('integrity="sha384-TcHRA3zBbn+Lexh5n+Oil4guNPOS3rjNDpGRAN46u/s/mB2IZ50ceC6TYDU2yvgK"'), `${file} must include the SRI hash`);
        assert.ok(tag.includes('crossorigin="anonymous"'), `${file} must use anonymous CORS`);
    });
    assert.match(draw, /PDFJS_VERSION\s*=\s*['"]6\.4\.299['"]/,
        'PDF.js ESM must be pinned to a patched upstream release');
    assert.match(core, /6\.4\.299/, 'The vendored PDF.js core must match the pinned release');
    assert.match(worker, /6\.4\.299/, 'The vendored PDF.js worker must match the pinned release');
    assert.doesNotMatch(draw, /PDFJS_CDN|cdn\.jsdelivr\.net/, 'PDF.js must load locally, not from a CDN');
});

runTest('Client IP Audit: No reliance on client-supplied IP headers (x-forwarded-for / cf-connecting-ip)', () => {
    const jsFiles = ['supabase.js', 'sync.js', 'auth-ui.js'];
    jsFiles.forEach(file => {
        const content = fs.readFileSync(path.join(__dirname, file), 'utf8');
        assert.ok(!content.includes('x-forwarded-for'), `File ${file} relies on x-forwarded-for header!`);
        assert.ok(!content.includes('cf-connecting-ip'), `File ${file} relies on cf-connecting-ip header!`);
    });
});

// 3. Auth UI & Error Handling Simulation
runTest('Auth UI: Rate limit HTTP 429 returns friendly Arabic error message', () => {
    const authUiJs = fs.readFileSync(path.join(__dirname, 'auth-ui.js'), 'utf8');
    assert.ok(authUiJs.includes("status === 429 || msg.includes('rate limit') || msg.includes('too many requests') || msg.includes('over_email_send_rate_limit')"),
        'auth-ui.js must detect status 429 and rate limit codes');
    assert.ok(authUiJs.includes('تم تجاوز حد الطلبات المسموح به'),
        'auth-ui.js must translate rate limits to Arabic message');
});

console.log(`\n===================================`);
console.log(`SECURITY AUDIT RESULTS: ${passedTests} Passed, 0 Failed`);
console.log(`===================================\n`);
