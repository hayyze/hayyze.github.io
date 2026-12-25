var hayyizStorage = (typeof window !== 'undefined' && window.hayyizStorage) || (typeof localStorage !== 'undefined' ? localStorage : undefined);
/* Analytics is not loaded until the visitor explicitly opts in. */
(function () {
    'use strict';
    if (window.__hayyizAnalyticsInitialized) return;
    window.__hayyizAnalyticsInitialized = true;

    const stream = 'G-F94Z3H2D3S';
    const CONSENT_KEY = 'hayyiz-analytics-consent-v1';
    const pages = new Set(["/", "/about.html", "/blog-1.html", "/blog-10.html", "/blog-11.html", "/blog-12.html", "/blog-13.html", "/blog-14.html", "/blog-15.html", "/blog-16.html", "/blog-2.html", "/blog-3.html", "/blog-4.html", "/blog-5.html", "/blog-6.html", "/blog-7.html", "/blog-8.html", "/blog-9.html", "/blog.html", "/calculator.html", "/contact.html", "/cumulative.html", "/draw.html", "/first-intermediate.html", "/first-secondary.html", "/founder.html", "/game.html", "/gpa.html", "/habits.html", "/index.html", "/intermediate.html", "/notes.html", "/pomodoro.html", "/privacy.html", "/required-score.html", "/study-planner.html", "/workspaces.html", "/assistant.html", "/subject.html", "/draw.html", "/habits.html", "/secondary.html", "/intermediate.html", "/university.html", "/second-intermediate.html", "/second-secondary.html", "/secondary.html", "/third-intermediate.html", "/third-secondary.html", "/todo.html", "/university.html", "/weighted.html"]);
    for (const page of Array.from(pages)) if (page.endsWith('.html')) pages.add(page.slice(0, -5));

    const actions = new Set(['first_plan', 'plan_adopted', 'focus_started', 'focus_completed', 'task_completed', 'time_updated', 'day_reviewed', 'estimate_extended']);
    const initial = new URL(window.location.href);
    const title = document.title || 'حيز';
    let ready = false;
    let loaded = false;
    let usageLoaded = false;

    function permitted() {
        const url = new URL(window.location.href);
        return ['http:', 'https:'].includes(url.protocol) && pages.has(url.pathname) &&
            !initial.search && !initial.hash && !url.search && !url.hash &&
            !initial.username && !initial.password && !url.username && !url.password &&
            url.origin === initial.origin && url.pathname === initial.pathname &&
            navigator.doNotTrack !== '1' && navigator.globalPrivacyControl !== true;
    }

    function context() {
        let referrer = '';
        try {
            const previous = new URL(document.referrer);
            if (['http:', 'https:'].includes(previous.protocol)) referrer = previous.origin + '/';
        } catch (_) {}
        return { page_location: initial.origin + initial.pathname, page_referrer: referrer, page_title: title };
    }

    function push() { window.dataLayer.push(arguments); }
    window.dataLayer = Array.isArray(window.dataLayer) ? window.dataLayer : [];
    // Google Consent Mode starts denied even before the analytics library is requested.
    push('consent', 'default', {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied'
    });

    function currentChoice() {
        try { return window.localStorage.getItem(CONSENT_KEY); } catch (_) { return null; }
    }

    function saveChoice(choice) {
        try { window.localStorage.setItem(CONSENT_KEY, choice); } catch (_) {}
    }

    function clearAnalyticsCookies() {
        try {
            const hostname = window.location.hostname;
            const secure = window.location.protocol === 'https:' ? '; Secure' : '';
            document.cookie.split(';').forEach(part => {
                const name = part.split('=')[0].trim();
                if (!/^(_ga|_gid|_gat|_gac_|AMP_TOKEN)/.test(name)) return;

                const expiry = name + '=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; SameSite=Lax' + secure;
                // Expire both host-only cookies and cookies scoped to this site's host.
                // Do not expire the shared pages.dev parent domain used by other tenants.
                document.cookie = expiry;
                if (hostname && hostname.includes('.')) {
                    document.cookie = expiry + '; Domain=' + hostname;
                    document.cookie = expiry + '; Domain=.' + hostname;
                }
            });
        } catch (_) {}
    }

    window.hayyizSendPlanningEvent = function (name) {
        if (!ready || currentChoice() !== 'granted' || !actions.has(name) || !permitted()) return false;
        try {
            if (hayyizStorage.getItem('hayyiz-planning-metrics') !== 'enabled') return false;
        } catch (_) { return false; }
        push('event', 'planning_' + name, Object.assign(context(), {
            event_category: 'student_planning',
            send_to: stream
        }));
        return true;
    };

    window.gtag = function (command, name) {
        // Do not allow callers to send arbitrary payloads or unsanitized event fields.
        if (command !== 'event' || typeof name !== 'string' || !name.startsWith('planning_')) return false;
        return window.hayyizSendPlanningEvent(name.slice(9));
    };

    function loadUsageAnalytics() {
        if (usageLoaded || !permitted()) return;
        usageLoaded = true;
        const script = document.createElement('script');
        script.src = '/usage-analytics.js';
        script.async = true;
        script.referrerPolicy = 'no-referrer';
        script.onerror = function () { usageLoaded = false; };
        document.head.appendChild(script);
    }

    function loadAnalytics() {
        if (loaded || !permitted() || currentChoice() !== 'granted') return;
        loaded = true;
        // First-party usage collection is intentionally disabled while its server-side abuse controls are reviewed.
        push('consent', 'update', {
            analytics_storage: 'granted',
            ad_storage: 'denied',
            ad_user_data: 'denied',
            ad_personalization: 'denied'
        });
        const safe = context();
        push('js', new Date());
        push('set', safe);
        push('config', stream, Object.assign({}, safe, {
            send_page_view: false,
            allow_google_signals: false,
            allow_ad_personalization_signals: false
        }));
        push('event', 'page_view', Object.assign({}, safe, { send_to: stream }));
        const tag = document.createElement('script');
        tag.async = true;
        tag.referrerPolicy = 'no-referrer';
        tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + stream;
        tag.onload = function () {
            ready = true;
            if (typeof window.hayyizFlushPlanningEvents === 'function') window.hayyizFlushPlanningEvents();
        };
        tag.onerror = function () {
            loaded = false;
            ready = false;
        };
        document.head.appendChild(tag);
    }

    function setConsent(choice) {
        saveChoice(choice);
        window.dispatchEvent(new CustomEvent('hayyiz:analytics-consent', { detail: { choice } }));
        if (choice === 'granted') {
            loadAnalytics();
        } else {
            ready = false;
            if (loaded) {
                push('consent', 'update', {
                    analytics_storage: 'denied',
                    ad_storage: 'denied',
                    ad_user_data: 'denied',
                    ad_personalization: 'denied'
                });
            }
            clearAnalyticsCookies();
        }
        removeBanner();
    }

    let banner = null;
    function removeBanner() {
        if (banner) banner.remove();
        banner = null;
    }

    function showConsentBanner() {
        if (!permitted() || currentChoice() === 'granted' || currentChoice() === 'denied' || banner) return;
        const mount = () => {
            if (!document.body || banner || currentChoice() === 'granted' || currentChoice() === 'denied') return;
            const styles = document.createElement('style');
            styles.id = 'hayyiz-analytics-consent-style';
            styles.textContent = `
                .hayyiz-consent-banner{position:fixed;z-index:99999;inset:auto 16px 16px 16px;max-width:720px;margin:auto;padding:18px;background:var(--card-bg,#fff);color:var(--text,#222);border:1px solid var(--border,#ddd);border-radius:14px;box-shadow:0 10px 35px rgba(0,0,0,.18);font:inherit}
                .hayyiz-consent-banner p{margin:0 0 14px;line-height:1.7}
                .hayyiz-consent-actions{display:flex;gap:10px;flex-wrap:wrap}
                .hayyiz-consent-actions button{min-height:42px;padding:8px 16px;border-radius:9px;border:1px solid var(--primary,#315f8c);background:var(--primary,#315f8c);color:#fff;font:inherit;cursor:pointer}
            `;
            if (!document.getElementById(styles.id)) document.head.appendChild(styles);
            banner = document.createElement('section');
            banner.className = 'hayyiz-consent-banner';
            banner.setAttribute('role', 'dialog');
            banner.setAttribute('aria-modal', 'false');
            banner.setAttribute('aria-label', 'خيارات تحليلات الاستخدام');
            const message = document.createElement('p');
            message.textContent = 'نستخدم Google Analytics اختيارياً لقياس زيارات الموقع. لن يبدأ Google Analytics إلا بعد موافقتك، ويمكنك الرفض والاستمرار في استخدام جميع الأدوات.';
            const actionsRow = document.createElement('div');
            actionsRow.className = 'hayyiz-consent-actions';
            const accept = document.createElement('button');
            accept.type = 'button';
            accept.className = 'hayyiz-consent-accept';
            accept.textContent = 'السماح بالتحليلات';
            accept.addEventListener('click', () => setConsent('granted'));
            const reject = document.createElement('button');
            reject.type = 'button';
            reject.className = 'hayyiz-consent-reject';
            reject.textContent = 'رفض التحليلات';
            reject.addEventListener('click', () => setConsent('denied'));
            actionsRow.append(accept, reject);
            banner.append(message, actionsRow);
            document.body.appendChild(banner);
        };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
        else mount();
    }

    window.hayyizOpenAnalyticsPreferences = function () {
        saveChoice('unset');
        removeBanner();
        showConsentBanner();
    };

    function bindPreferencesControl() {
        const button = document.getElementById('hayyiz-analytics-preferences');
        if (button && !button.dataset.bound) {
            button.dataset.bound = 'true';
            button.addEventListener('click', () => window.hayyizOpenAnalyticsPreferences());
        }
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindPreferencesControl, { once: true });
    } else {
        bindPreferencesControl();
    }

    if (!permitted()) return;
    loadUsageAnalytics();
    if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true) {
        saveChoice('denied');
        clearAnalyticsCookies();
        return;
    }

    if (currentChoice() === 'denied') clearAnalyticsCookies();

    if (currentChoice() === 'granted') {
        if (!['/', '/index', '/index.html'].includes(initial.pathname)) loadAnalytics();
        else if (document.readyState === 'complete') setTimeout(loadAnalytics, 800);
        else window.addEventListener('load', () => setTimeout(loadAnalytics, 800), { once: true });
    } else {
        showConsentBanner();
    }
})();
