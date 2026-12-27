(function () {
    'use strict';

    const TERMS_VERSION = '2026-12-03';
    const PRIVACY_VERSION = '2026-12-27';
    const PENDING_KEY = 'hayyiz-pending-google-consent';

    const ageCheckbox = document.getElementById('auth-consent-age');
    const policiesCheckbox = document.getElementById('auth-consent-policies');
    const submitButton = document.getElementById('google-oauth-submit');
    const alertElement = document.getElementById('auth-consent-alert');
    const signOutButton = document.getElementById('auth-consent-signout');
    const existingSessionMode = new URLSearchParams(window.location.search).get('mode') === 'existing';

    try {
        if (localStorage.getItem('hayyiz-theme') === 'dark') document.documentElement.classList.add('theme-dark');
    } catch (_) {}

    if (!ageCheckbox || !policiesCheckbox || !submitButton || !alertElement) return;

    if (existingSessionMode) {
        document.getElementById('auth-consent-title').textContent = 'أكمل الموافقة لاستخدام حسابك';
        submitButton.textContent = 'تأكيد ومتابعة';
        const googleMark = submitButton.querySelector('.auth-google-mark');
        if (googleMark) googleMark.hidden = true;
        if (signOutButton) signOutButton.hidden = false;
    }

    function updateButton() {
        submitButton.disabled = !(ageCheckbox.checked && policiesCheckbox.checked);
    }

    function showError(message) {
        alertElement.textContent = message;
        alertElement.hidden = false;
    }

    function clearError() {
        alertElement.textContent = '';
        alertElement.hidden = true;
    }

    ageCheckbox.addEventListener('change', updateButton);
    policiesCheckbox.addEventListener('change', updateButton);

    submitButton.addEventListener('click', async function () {
        clearError();
        if (!ageCheckbox.checked || !policiesCheckbox.checked) {
            showError('يلزم تأكيد العمر والموافقة على الشروط وسياسة الخصوصية قبل المتابعة.');
            updateButton();
            return;
        }

        submitButton.disabled = true;
        submitButton.setAttribute('aria-busy', 'true');
        const originalText = submitButton.textContent;

        try {
            if (typeof window.ensureSupabaseLoaded !== 'function') {
                throw new Error('Supabase client is unavailable');
            }
            const client = await window.ensureSupabaseLoaded();

            if (existingSessionMode) {
                submitButton.textContent = 'جارٍ حفظ الموافقة…';
                const { data, error: userError } = await client.auth.getUser();
                if (userError || !data || !data.user) {
                    throw new Error('انتهت جلسة الحساب. ارجع إلى حيز وسجّل الدخول مجددًا.');
                }
                const { error } = await client.rpc('record_hayyiz_auth_consent', {
                    p_terms_version: TERMS_VERSION,
                    p_privacy_notice_version: PRIVACY_VERSION
                });
                if (error) throw error;
                try { window.sessionStorage.removeItem(PENDING_KEY); } catch (_) {}
                window.location.replace('./');
                return;
            }

            let storage;
            try {
                storage = window.sessionStorage;
                storage.setItem(PENDING_KEY, JSON.stringify({
                    ageConfirmed18: true,
                    termsVersion: TERMS_VERSION,
                    privacyVersion: PRIVACY_VERSION,
                    provider: 'google'
                }));
            } catch (_) {
                throw new Error('تعذر حفظ إقرارك في هذه الجلسة. فعّل تخزين الجلسة في المتصفح ثم أعد المحاولة.');
            }

            submitButton.textContent = 'جارٍ الانتقال إلى Google…';
            const { error } = await client.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo: new URL('./', window.location.href).toString(),
                    queryParams: { prompt: 'select_account' }
                }
            });
            if (error) throw error;
            // Supabase redirects the browser to Google when OAuth is configured.
        } catch (error) {
            try { window.sessionStorage.removeItem(PENDING_KEY); } catch (_) {}
            console.error('[Hayyiz Auth] Consent or Google OAuth could not complete:', error);
            showError(error && error.message && error.message.includes('انتهت جلسة')
                ? error.message
                : 'تعذر إكمال الموافقة أو تسجيل الدخول. تحقق من الإعدادات والاتصال ثم أعد المحاولة.');
            submitButton.textContent = originalText;
            submitButton.removeAttribute('aria-busy');
            updateButton();
        }
    });

    if (signOutButton) {
        signOutButton.addEventListener('click', async function () {
            signOutButton.disabled = true;
            try {
                if (typeof window.ensureSupabaseLoaded !== 'function') throw new Error('Supabase client is unavailable');
                const client = await window.ensureSupabaseLoaded();
                const { error } = await client.auth.signOut();
                if (error) throw error;
                window.location.replace('./');
            } catch (error) {
                signOutButton.disabled = false;
                showError('تعذر تسجيل الخروج الآن. أعد المحاولة.');
            }
        });
    }

    updateButton();
})();
