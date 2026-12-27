(function () {
    'use strict';

    const TERMS_VERSION = '2026-12-03';
    const PRIVACY_VERSION = '2026-12-27';
    const PENDING_KEY = 'hayyiz-pending-google-consent';

    const ageCheckbox = document.getElementById('auth-consent-age');
    const policiesCheckbox = document.getElementById('auth-consent-policies');
    const submitButton = document.getElementById('google-oauth-submit');
    const alertElement = document.getElementById('auth-consent-alert');

    if (!ageCheckbox || !policiesCheckbox || !submitButton || !alertElement) return;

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
            showError('تعذر حفظ إقرارك في هذه الجلسة. فعّل تخزين الجلسة في المتصفح ثم أعد المحاولة.');
            return;
        }

        submitButton.disabled = true;
        submitButton.setAttribute('aria-busy', 'true');
        const originalText = submitButton.textContent;
        submitButton.textContent = 'جارٍ الانتقال إلى Google…';

        try {
            if (typeof window.ensureSupabaseLoaded !== 'function') {
                throw new Error('Supabase client is unavailable');
            }
            const client = await window.ensureSupabaseLoaded();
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
            try { storage.removeItem(PENDING_KEY); } catch (_) {}
            console.error('[Hayyiz Auth] Google OAuth could not start:', error);
            showError('تعذر بدء تسجيل الدخول باستخدام Google. تحقق من إعداد الخدمة واتصالك ثم أعد المحاولة.');
            submitButton.textContent = originalText;
            submitButton.removeAttribute('aria-busy');
            updateButton();
        }
    });

    updateButton();
})();
