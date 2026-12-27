const SUPABASE_URL = 'https://dzfdbjnqtgltuguqqdkz.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_zXE2LbHMIAiTFjrYTyb7GA_zrHGa1rv';

let supabaseClient = (typeof window !== 'undefined' && window.supabaseClient) || null;
let supabaseLoadingPromise = null;
const supabaseReadyClients = new WeakSet();

function hayyizPublishSupabaseReady(client) {
    if (!client || supabaseReadyClients.has(client)) return client;
    supabaseReadyClients.add(client);
    if (typeof window !== 'undefined') {
        window.supabaseClient = client;
        if (window.hayyizStorage && typeof window.hayyizStorage.transitionTo === 'function' && client.auth && typeof client.auth.onAuthStateChange === 'function') {
            client.auth.onAuthStateChange((event, session) => {
                if (event === 'SIGNED_OUT' || (session && session.user)) {
                    setTimeout(() => window.hayyizStorage.transitionTo(session?.user?.id || null), 0);
                }
            });
        }
        if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('hayyiz:supabase-ready', { detail: client }));
        }
    }
    return client;
}

function ensureSupabaseLoaded() {
    if (supabaseClient) {
        return Promise.resolve(hayyizPublishSupabaseReady(supabaseClient));
    }
    if (typeof window !== 'undefined' && window.supabase && typeof window.supabase.createClient === 'function') {
        supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
        window.supabaseClient = supabaseClient;
        return Promise.resolve(hayyizPublishSupabaseReady(supabaseClient));
    }
    if (supabaseLoadingPromise) {
        return supabaseLoadingPromise;
    }

    supabaseLoadingPromise = new Promise((resolve, reject) => {
        if (typeof document === 'undefined') {
            return reject(new Error('Document unavailable'));
        }
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/dist/umd/supabase.js';
        script.integrity = 'sha384-TcHRA3zBbn+Lexh5n+Oil4guNPOS3rjNDpGRAN46u/s/mB2IZ50ceC6TYDU2yvgK';
        script.crossOrigin = 'anonymous';
        script.onload = () => {
            if (window.supabase && typeof window.supabase.createClient === 'function') {
                supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
                window.supabaseClient = supabaseClient;
                resolve(hayyizPublishSupabaseReady(supabaseClient));
            } else {
                reject(new Error('Supabase failed to initialize'));
            }
        };
        script.onerror = (err) => reject(err);
        document.head.appendChild(script);
    });

    supabaseLoadingPromise = supabaseLoadingPromise.catch(error => {
        supabaseLoadingPromise = null;
        throw error;
    });
    return supabaseLoadingPromise;
}

if (typeof window !== 'undefined' && window.supabase && typeof window.supabase.createClient === 'function') {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
    window.supabaseClient = supabaseClient;
    hayyizPublishSupabaseReady(supabaseClient);
}

// إنشاء حساب جديد عبر Supabase Auth مباشرة
async function hayyizSignUp(email, password, ageConfirmed18) {
    if (ageConfirmed18 !== true) {
        throw new Error('يلزم الإقرار بأن عمرك 18 سنة أو أكثر قبل إنشاء الحساب.');
    }
    const client = await ensureSupabaseLoaded();
    return await client.auth.signUp({
        email,
        password,
        options: {
            emailRedirectTo: 'https://hayyze.pages.dev/',
            data: {
                hayyiz_age_confirmed_18: true,
                hayyiz_age_confirmed_18_at: new Date().toISOString(),
                hayyiz_terms_version: '2026-12-03',
                hayyiz_privacy_notice_version: '2026-12-27'
            }
        }
    });
}

// تسجيل الدخول
async function hayyizSignIn(email, password) {
    const client = await ensureSupabaseLoaded();
    return await client.auth.signInWithPassword({
        email,
        password
    });
}

// تسجيل الخروج
async function hayyizSignOut() {
    const client = await ensureSupabaseLoaded();
    return await client.auth.signOut();
}

// الحصول على المستخدم الحالي
async function hayyizGetUser() {
    try {
        const client = await ensureSupabaseLoaded();
        const { data, error } = await client.auth.getUser();
        if (error) return null;
        return data.user;
    } catch (e) {
        return null;
    }
}

function hasSavedSupabaseSession() {
    try {
        if (typeof localStorage === 'undefined') return false;
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
                const val = localStorage.getItem(key);
                if (val && val.includes('access_token')) {
                    return true;
                }
            }
        }
    } catch (e) {}
    return false;
}

if (typeof window !== 'undefined') {
    window.ensureSupabaseLoaded = ensureSupabaseLoaded;
    window.hasSavedSupabaseSession = hasSavedSupabaseSession;
}


const HAYYIZ_PENDING_GOOGLE_CONSENT_KEY = 'hayyiz-pending-google-consent';

function hayyizHasPendingGoogleConsent() {
    try {
        return typeof sessionStorage !== 'undefined' &&
            Boolean(sessionStorage.getItem(HAYYIZ_PENDING_GOOGLE_CONSENT_KEY));
    } catch (_) {
        return false;
    }
}

async function hayyizRecordPendingGoogleConsent(client, user) {
    if (!client || typeof client.from !== 'function' || !user || !user.id) {
        throw new Error('تعذر تجهيز سجل الموافقة.');
    }

    let raw = null;
    try {
        raw = sessionStorage.getItem(HAYYIZ_PENDING_GOOGLE_CONSENT_KEY);
    } catch (_) {}
    if (!raw) throw new Error('لم نعثر على إقرار العمر والموافقة لهذه الجلسة.');

    let consent;
    try {
        consent = JSON.parse(raw);
    } catch (_) {
        throw new Error('بيانات الإقرار غير صالحة.');
    }

    if (!consent || consent.ageConfirmed18 !== true ||
        consent.termsVersion !== '2026-12-03' ||
        consent.privacyVersion !== '2026-12-27' ||
        consent.provider !== 'google') {
        throw new Error('إقرار العمر أو إصدار الموافقات غير صالح.');
    }

    const { error } = await client.rpc('record_hayyiz_auth_consent', {
        p_age_confirmed_18: true,
        p_terms_version: consent.termsVersion,
        p_privacy_notice_version: consent.privacyVersion
    });
    if (error) throw error;

    try { sessionStorage.removeItem(HAYYIZ_PENDING_GOOGLE_CONSENT_KEY); } catch (_) {}
    return true;
}

async function hayyizHasAccountConsent(user) {
    if (!user || !user.id) return false;
    const client = await ensureSupabaseLoaded();
    const { data, error } = await client
        .from('hayyiz_auth_consents')
        .select('user_id')
        .eq('user_id', user.id)
        .eq('terms_version', '2026-12-03')
        .eq('privacy_notice_version', '2026-12-27')
        .eq('age_confirmed_18', true)
        .limit(1);
    if (error) throw error;
    return Array.isArray(data) && data.length > 0;
}

if (typeof window !== 'undefined') {
    window.hayyizHasPendingGoogleConsent = hayyizHasPendingGoogleConsent;
    window.hayyizRecordPendingGoogleConsent = hayyizRecordPendingGoogleConsent;
    window.hayyizHasAccountConsent = hayyizHasAccountConsent;
}
