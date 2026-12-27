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
                hayyiz_privacy_notice_version: '2026-12-03'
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
