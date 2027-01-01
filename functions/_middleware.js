import { ALLOWED_PAGES, recordUsageEvent } from './api/analytics/collect.js';

const AUTH_ONLY_PATHS = new Set([
    '/forgot-password',
    '/forgot-password.html',
    '/reset-password',
    '/reset-password.html',
    '/auth-consent',
    '/auth-consent.html',
    '/analytics-dashboard',
    '/analytics-dashboard.html'
]);

function createNonce() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
}

const GLOBAL_STATIC_CSP = "form-action 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; upgrade-insecure-requests";

function mergeCspPolicies(pagePolicy, responsePolicy) {
    const directives = new Map();

    // Pages Functions responses do not inherit Cloudflare Pages _headers rules.
    // Re-apply the repository's global static CSP as part of the merged policy.
    for (const policy of [pagePolicy, responsePolicy, GLOBAL_STATIC_CSP].filter(Boolean)) {
        for (const part of policy.split(';')) {
            const tokens = part.trim().split(/\s+/).filter(Boolean);
            if (!tokens.length) continue;

            const name = tokens.shift().toLowerCase();
            const existing = directives.get(name);
            if (!existing) {
                directives.set(name, [...new Set(tokens)]);
                continue;
            }

            // The current Cloudflare _headers policy repeats three directives
            // from the page policy with identical values. Fail closed rather
            // than silently widening a directive if a future policy differs.
            const previous = [...existing].sort();
            const incoming = [...new Set(tokens)].sort();
            if (previous.join(' ') !== incoming.join(' ')) return null;
        }
    }

    return directives;
}

function addTokens(directives, name, tokens, fallback) {
    const current = directives.get(name) || fallback || [];
    directives.set(name, [...new Set([...current, ...tokens])]);
}

function serializeCsp(directives) {
    return [...directives.entries()]
        .map(([name, values]) => name + (values.length ? ' ' + values.join(' ') : ''))
        .join('; ');
}

function applySiteSecurityHeaders(headers, hostname) {
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Strict-Transport-Security', 'max-age=31536000');
    headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    headers.delete('Access-Control-Allow-Origin');
    if (hostname !== 'hayyze.pages.dev') {
        headers.set('X-Robots-Tag', 'noindex');
    }
}

function buildAdSenseCsp(pagePolicy, responsePolicy, nonce) {
    const baseDirectives = mergeCspPolicies(pagePolicy, responsePolicy);
    if (!baseDirectives) return null;

    // This baseline policy is kept for offline HTML after removing the live
    // AdSense loader and per-response script nonces.
    const offlinePolicy = serializeCsp(baseDirectives);
    const directives = new Map(
        [...baseDirectives.entries()].map(([name, values]) => [name, [...values]])
    );

    const nonceSource = "'nonce-" + nonce + "'";
    const strictScriptSources = [
        nonceSource,
        "'strict-dynamic'",
        "'unsafe-inline'",
        "'unsafe-eval'",
        'https:',
        'http:'
    ];

    // Google documents this nonce + strict-dynamic pattern for AdSense CSP.
    // script-src-attr 'none' is retained to keep inline event handlers blocked.
    addTokens(directives, 'script-src', strictScriptSources);
    addTokens(directives, 'script-src-elem', strictScriptSources, directives.get('script-src'));

    // Keep default-src 'self'. Explicit HTTPS-only directives allow the
    // cross-origin ad frames, creative images, media, and ad measurement calls.
    addTokens(directives, 'frame-src', ['https:'], ["'self'"]);
    addTokens(directives, 'img-src', ['https:'], directives.get('default-src') || ["'self'"]);
    addTokens(directives, 'connect-src', ['https:'], directives.get('default-src') || ["'self'"]);
    addTokens(directives, 'media-src', ['https:'], directives.get('default-src') || ["'self'"]);

    return {
        policy: serializeCsp(directives),
        offlinePolicy
    };
}

function readCspMeta(html) {
    const tagMatch = /<meta\b(?=[^>]*\bhttp-equiv\s*=\s*(?:"Content-Security-Policy"|'Content-Security-Policy'))[^>]*>/i.exec(html);
    if (!tagMatch) return null;

    const contentMatch = /\bcontent\s*=\s*(["'])([\s\S]*?)\1/i.exec(tagMatch[0]);
    if (!contentMatch) return null;

    return { tag: tagMatch[0], policy: contentMatch[2] };
}

// Aggregate page count taken on the server, so it also works when scripts are
// blocked. Stores day + page only, with no identifier, so it counts every visit
// (disclosed in privacy.html). Browser-side events still respect DNT and GPC.
function countServerView(request, env, waitUntil) {
    const url = new URL(request.url);
    const page = url.pathname.replace(/\/$/, '') || '/';
    if (page === '/auth-consent' || page === '/auth-consent.html') return;
    const allowedQuery = new Set(['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'igsh', 'igshid', 'gclid', 'ttclid']);
    const queryAllowed = [...url.searchParams.keys()].every((key) => allowedQuery.has(key));
    const excluded = /(?:^|;\s*)hz_exclude=1(?:;|$)/.test(request.headers.get('Cookie') || '');
    if (!env?.USAGE_ANALYTICS || url.hostname !== 'hayyze.pages.dev' || excluded || !queryAllowed ||
        !ALLOWED_PAGES.has(page) ||
        request.headers.get('Sec-Fetch-Dest') !== 'document' ||
        /bot|crawl|spider|headless/i.test(request.headers.get('User-Agent') || '')) return;
    waitUntil(recordUsageEvent(env.USAGE_ANALYTICS, { page, event: 'server_view' }).catch(() => {}));
}

export async function onRequest({ request, next, env, waitUntil }) {
    let response = await next();
    const contentType = response.headers.get('Content-Type') || '';
    if (!contentType.toLowerCase().includes('text/html')) return response;

    // CORS is unnecessary for document navigations; remove inherited headers
    // from every HTML response, including non-200 and auth responses.
    if (response.headers.has('Access-Control-Allow-Origin')) {
        const headers = new Headers(response.headers);
        headers.delete('Access-Control-Allow-Origin');
        response = new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers
        });
    }
    if (request.method !== 'GET' || response.status !== 200) return response;

    countServerView(request, env, waitUntil);

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/$/, '') || '/';
    if (pathname === '/analytics-dashboard' || pathname === '/analytics-dashboard.html') {
        const headers = new Headers(response.headers);
        const dashboardHtml = await response.clone().text();
        const dashboardCsp = readCspMeta(dashboardHtml);
        if (dashboardCsp) headers.set('Content-Security-Policy', dashboardCsp.policy);
        headers.set('Cache-Control', 'no-store');
        headers.set('Pragma', 'no-cache');
        headers.set('Referrer-Policy', 'no-referrer');
        headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
        headers.set('X-Content-Type-Options', 'nosniff');
        headers.set('X-Frame-Options', 'DENY');
        // A private dashboard must never inherit a wildcard CORS header.
        headers.delete('Access-Control-Allow-Origin');
        return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers
        });
    }
    if (AUTH_ONLY_PATHS.has(pathname)) return response;

    const html = await response.clone().text();
    const cspMeta = readCspMeta(html);
    if (!cspMeta || !/<head\b/i.test(html)) return response;

    const responsePolicy = response.headers.get('Content-Security-Policy') || '';

    // Service Worker pre-caching needs a clean HTML shell: preserve the page's
    // static CSP and security headers, but do not add a nonce or advertising.
    if (request.headers.get('X-Hayyiz-Offline-Shell') === '1') {
        const baseDirectives = mergeCspPolicies(cspMeta.policy, responsePolicy);
        if (!baseDirectives) return response;

        const headers = new Headers(response.headers);
        headers.set('Content-Security-Policy', serializeCsp(baseDirectives));
        applySiteSecurityHeaders(headers, url.hostname);

        return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers
        });
    }

    const nonce = createNonce();
    const csp = buildAdSenseCsp(cspMeta.policy, responsePolicy, nonce);
    if (!csp) return response;

    const headers = new Headers(response.headers);

    // The response body is rewritten, so its original validators/encoding no
    // longer describe the transmitted representation. A fresh nonce also
    // requires revalidation rather than reuse of an old HTML response.
    headers.delete('Content-Length');
    headers.delete('Content-Encoding');
    headers.delete('ETag');
    headers.set('Cache-Control', 'private, no-store, max-age=0');
    headers.set('Pragma', 'no-cache');
    headers.set('Content-Security-Policy', csp.policy);
    // Used only by the Service Worker to rebuild a clean offline shell.
    // The live page receives the nonce-bearing policy above.
    headers.set('X-Hayyiz-Offline-CSP', csp.offlinePolicy);
    applySiteSecurityHeaders(headers, url.hostname);

    const withoutMetaPolicy = html.replace(cspMeta.tag, '');
    const rewrittenResponse = new Response(withoutMetaPolicy, {
        status: response.status,
        statusText: response.statusText,
        headers
    });

    // Nonce every existing script. common.js uses its own nonce to create the
    // AdSense loader as a script element, avoiding raw HTML insertion here.
    return new HTMLRewriter()
        .on('script', {
            element(element) {
                element.setAttribute('nonce', nonce);
            }
        })
        .transform(rewrittenResponse);
}
