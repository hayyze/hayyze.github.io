const ADSENSE_PUBLISHER_ID = 'ca-pub-2025962823813270';
const ADSENSE_SCRIPT_URL = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + ADSENSE_PUBLISHER_ID;
const AUTH_ONLY_PATHS = new Set([
    '/forgot-password',
    '/forgot-password.html',
    '/reset-password',
    '/reset-password.html'
]);

function createNonce() {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
}

function readCspMeta(html) {
    const tagMatch = /<meta\\b(?=[^>]*\\bhttp-equiv\\s*=\\s*(?:"Content-Security-Policy"|'Content-Security-Policy'))[^>]*>/i.exec(html);
    if (!tagMatch) return null;

    const contentMatch = /\\bcontent\\s*=\\s*(["'])([\\s\\S]*?)\\1/i.exec(tagMatch[0]);
    if (!contentMatch) return null;

    return { tag: tagMatch[0], policy: contentMatch[2] };
}

function addTokens(directives, name, tokens, fallback) {
    const current = directives.get(name) || fallback || [];
    directives.set(name, [...new Set([...current, ...tokens])]);
}

function buildAdSenseCsp(policy, nonce) {
    const directives = new Map();

    for (const part of policy.split(';')) {
        const tokens = part.trim().split(/\\s+/).filter(Boolean);
        if (!tokens.length) continue;
        const name = tokens.shift().toLowerCase();
        const existing = directives.get(name) || [];
        directives.set(name, [...new Set([...existing, ...tokens])]);
    }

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

    return [...directives.entries()]
        .map(([name, values]) => name + (values.length ? ' ' + values.join(' ') : ''))
        .join('; ');
}

export async function onRequest({ request, next }) {
    const response = await next();
    const contentType = response.headers.get('Content-Type') || '';
    if (request.method !== 'GET' || response.status !== 200 ||
        !contentType.toLowerCase().includes('text/html')) {
        return response;
    }

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\\/$/, '') || '/';
    if (AUTH_ONLY_PATHS.has(pathname)) return response;

    const html = await response.clone().text();
    const cspMeta = readCspMeta(html);
    if (!cspMeta || !/<head\\b/i.test(html)) return response;

    const nonce = createNonce();
    const csp = buildAdSenseCsp(cspMeta.policy, nonce);
    const headers = new Headers(response.headers);

    // The response body is rewritten, so its original validators/encoding no
    // longer describe the transmitted representation. A fresh nonce also
    // requires revalidation rather than reuse of an old HTML response.
    headers.delete('Content-Length');
    headers.delete('Content-Encoding');
    headers.delete('ETag');
    headers.set('Cache-Control', 'private, no-store, max-age=0');
    headers.set('Pragma', 'no-cache');
    headers.append('Content-Security-Policy', csp);

    const withoutMetaPolicy = html.replace(cspMeta.tag, '');
    const injectAds = url.hostname === 'hayyze.pages.dev' &&
        !withoutMetaPolicy.includes('pagead2.googlesyndication.com/pagead/js/adsbygoogle.js');

    const adsScript = injectAds
        ? '<script async nonce="' + nonce + '" src="' + ADSENSE_SCRIPT_URL + '" crossorigin="anonymous"></script>'
        : '';

    const rewrittenResponse = new Response(withoutMetaPolicy, {
        status: response.status,
        statusText: response.statusText,
        headers
    });

    return new HTMLRewriter()
        .on('script', {
            element(element) {
                element.setAttribute('nonce', nonce);
            }
        })
        .on('head', {
            element(element) {
                if (adsScript) element.append(adsScript, { html: true });
            }
        })
        .transform(rewrittenResponse);
}
