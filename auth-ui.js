var hayyizStorage = (typeof window !== 'undefined' && window.hayyizStorage) || (typeof localStorage !== 'undefined' ? localStorage : undefined);
/**
 * auth-ui.js — واجهة المستخدم والمصادقة الخاصة بمنصة حيز عبر Supabase Auth
 * يتضمن ترجمة وتفسير أخطاء تجاوز الحدود (429 Rate Limiting) والتحكم بتبريد أزرار الواجهة (Cooldown UI)
 */

(function (global) {
    'use strict';

    let currentAuthUser = null;
    let submitCooldownTimer = null;
    let authReturnFocus = null;
    const AUTH_COOLDOWN_SECONDS = 10; // مهلة التبريد لمنع السبام بالنقر المتكرر

    /**
     * ترجمة رسائل الخطأ من Supabase إلى اللغة العربية
     */
    function formatAuthError(error) {
        if (!error) return 'حدث خطأ غير متوقع. يرجى المحاولة لاحقاً.';
        const msg = (error.message || '').toLowerCase();
        const code = (error.code || '').toLowerCase();
        const status = error.status || (msg.includes('429') ? 429 : 0);

        if (status === 429 || msg.includes('rate limit') || msg.includes('too many requests') || msg.includes('over_email_send_rate_limit') || code === 'over_email_send_rate_limit') {
            return 'تم تجاوز حد الطلبات المسموح به. يرجى الانتظار بضع دقائق قبل المحاولة مرة أخرى.';
        }
        if (msg.includes('user already registered') || msg.includes('already exists') || code === 'user_already_exists') {
            return 'البريد الإلكتروني مستخدم مسبقاً.';
        }
        if (msg.includes('invalid login credentials') || msg.includes('invalid credentials') || code === 'invalid_credentials') {
            return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
        }
        if (msg.includes('email not confirmed') || code === 'email_not_confirmed') {
            return 'البريد الإلكتروني غير مؤكد. يرجى التحقق من صندوق الوارد في بريدك الإلكتروني.';
        }
        if (msg.includes('password should be at least') || msg.includes('weak password')) {
            return 'كلمة المرور ضعيفة. يجب أن تكون 6 أحرف على الأقل.';
        }
        if (msg.includes('invalid email') || msg.includes('unable to validate email')) {
            return 'يرجى إدخال بريد إلكتروني صحيح.';
        }
        if (msg.includes('fetch') || msg.includes('network') || msg.includes('failed to fetch')) {
            return 'خطأ في الاتصال بالشبكة. يرجى التحقق من اتصالك بالإنترنت.';
        }
        return error.message || 'حدث خطأ أثناء الاتصال بالخادم.';
    }

    /**
     * تطبيق فترة تبريد (Cooldown) على الأزرار في الواجهة لتجنب النقر المتكرر والـ Request Flooding
     */
    function applyButtonCooldown(buttonEl, originalHtml, seconds = AUTH_COOLDOWN_SECONDS) {
        if (!buttonEl) return;
        if (submitCooldownTimer) clearInterval(submitCooldownTimer);

        let remaining = seconds;
        buttonEl.disabled = true;
        buttonEl.innerHTML = `<i class="fa-solid fa-clock" aria-hidden="true"></i> يرجى الانتظار (${remaining}s)`;

        submitCooldownTimer = setInterval(() => {
            remaining--;
            if (remaining <= 0) {
                clearInterval(submitCooldownTimer);
                submitCooldownTimer = null;
                buttonEl.disabled = false;
                buttonEl.innerHTML = originalHtml;
            } else {
                buttonEl.innerHTML = `<i class="fa-solid fa-clock" aria-hidden="true"></i> يرجى الانتظار (${remaining}s)`;
            }
        }, 1000);
    }

    /**
     * تحديث زر التوثيق في النافبار
     */
    function updateNavAuthButton(user) {
        currentAuthUser = user;
        const navActions = document.querySelector('.nav-actions');
        if (!navActions) return;

        let authBtn = document.getElementById('nav-auth-btn');
        if (!authBtn) {
            authBtn = document.createElement('button');
            authBtn.id = 'nav-auth-btn';
            authBtn.type = 'button';
            authBtn.className = 'nav-auth-btn';
            authBtn.addEventListener('click', () => {
                openAuthModal();
            });
            // إدراج الزر قبل زر تبديل الوضع الليلي
            const themeBtn = navActions.querySelector('#theme-toggle');
            if (themeBtn) {
                navActions.insertBefore(authBtn, themeBtn);
            } else {
                navActions.appendChild(authBtn);
            }
        }

        if (user) {
            authBtn.className = 'nav-auth-btn logged-in';
            authBtn.setAttribute('aria-label', 'حسابي');
            authBtn.innerHTML = '<i class="fa-solid fa-user" aria-hidden="true"></i> <span>حسابي</span>';
        } else {
            authBtn.className = 'nav-auth-btn logged-out';
            authBtn.setAttribute('aria-label', 'تسجيل الدخول');
            authBtn.innerHTML = '<i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> <span>تسجيل الدخول</span>';
        }
    }

    /**
     * إغلاق نافذة التوثيق
     */
    function closeAuthModal() {
        if (submitCooldownTimer) {
            clearInterval(submitCooldownTimer);
            submitCooldownTimer = null;
        }
        const modal = document.getElementById('hayyiz-auth-modal');
        if (modal) {
            modal.remove();
            if (authReturnFocus && typeof authReturnFocus.focus === 'function') authReturnFocus.focus();
            authReturnFocus = null;
        }
    }

    /**
     * فتح نافذة التوثيق (تسجيل الدخول / إنشاء حساب / البروفايل)
     */
    function openAuthModal(mode = null) {
        closeAuthModal();
        authReturnFocus = document.activeElement;

        if (typeof ensureSupabaseLoaded === 'function') {
            ensureSupabaseLoaded().catch(() => {});
        }

        const user = currentAuthUser;
        let currentMode = mode || (user ? 'profile' : 'login');

        const modalOverlay = document.createElement('div');
        modalOverlay.id = 'hayyiz-auth-modal';
        modalOverlay.className = 'modal auth-modal-overlay';
        modalOverlay.setAttribute('role', 'dialog');
        modalOverlay.setAttribute('aria-modal', 'true');
        modalOverlay.setAttribute('aria-labelledby', 'auth-modal-title');
        modalOverlay.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                closeAuthModal();
            } else if (event.key === 'Tab') {
                const controls = Array.from(modalOverlay.querySelectorAll('button, input, a[href]')).filter(el => !el.disabled);
                const first = controls[0], last = controls[controls.length - 1];
                if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
                else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
            }
        });

        modalOverlay.addEventListener('click', (e) => {
            if (e.target === modalOverlay) {
                closeAuthModal();
            }
        });

        const modalContent = document.createElement('div');
        modalContent.className = 'modal-content auth-modal-content';

        modalOverlay.appendChild(modalContent);
        document.body.appendChild(modalOverlay);

        renderModalBody(currentMode);
        try {
            const savedConsentError = sessionStorage.getItem('hayyiz-google-consent-error');
            if (savedConsentError) {
                sessionStorage.removeItem('hayyiz-google-consent-error');
                showAuthAlert(savedConsentError, 'danger');
            }
        } catch (_) {}

        function renderModalBody(viewMode) {
            const previousEmail = modalContent.querySelector('#auth-email');
            const emailValue = previousEmail ? previousEmail.value : '';
            if (submitCooldownTimer) { clearInterval(submitCooldownTimer); submitCooldownTimer = null; }
            currentMode = viewMode;
            let submitting = false;

            if (currentMode === 'profile' && currentAuthUser) {
                const userEmail = currentAuthUser.email || '';
                modalContent.innerHTML = `
                    <button type="button" class="close-modal" aria-label="إغلاق">&times;</button>
                    <div class="auth-modal-header">
                        <div class="auth-icon"><i class="fa-solid fa-user-check" aria-hidden="true"></i></div>
                        <h3 id="auth-modal-title">حسابي</h3>
                    </div>
                    <div class="auth-modal-body">
                        <div class="auth-field-group">
                            <label>البريد الإلكتروني</label>
                            <div class="auth-email-display">${escapeHtml(userEmail)}</div>
                        </div>
                        <div id="auth-alert" class="auth-alert hidden" role="status" aria-live="polite" aria-atomic="true"></div>
                        <div class="auth-actions">
                            <button type="button" id="auth-logout-btn" class="btn btn-primary width-full">
                                <i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i> تسجيل الخروج
                            </button>
                        </div>
                        <section class="auth-danger-zone" aria-labelledby="auth-delete-title">
                            <h4 id="auth-delete-title">حذف الحساب نهائيًا</h4>
                            <p>سيُحذف حسابك وبيانات المزامنة السحابية والملف الشخصي واشتراكات Web Push المرتبطة بالحساب. لا يمكن استعادة هذه البيانات بعد الحذف.</p>
                            <p>لا يستطيع الخادم حذف الملفات المحلية أو النسخ الاحتياطية التي نزّلتها أو بيانات هذا الحساب من أجهزتك الأخرى. احذفها من كل جهاز على حدة.</p>
                            <div class="auth-field-group">
                                <label for="auth-delete-password">كلمة مرور الحساب للتأكيد</label>
                                <input type="password" id="auth-delete-password" class="auth-input" autocomplete="current-password" required>
                            </div>
                            <div class="auth-field-group">
                                <label for="auth-delete-confirmation">اكتب «احذف حسابي» للمتابعة</label>
                                <input type="text" id="auth-delete-confirmation" class="auth-input" autocomplete="off" required>
                            </div>
                            <button type="button" id="auth-delete-account-btn" class="btn btn-outline width-full" style="color:var(--danger);border-color:var(--danger);">
                                <i class="fa-solid fa-trash" aria-hidden="true"></i> حذف الحساب وبياناته
                            </button>
                        </section>
                    </div>
                `;

                modalContent.querySelector('.close-modal').addEventListener('click', closeAuthModal);
                if (hayyizStorage.accountId && hayyizStorage.guestSnapshot) {
                    const device = hayyizStorage.guestSnapshot();
                    const hasData = ['hayyiz-todos', 'hayyiz-notes', 'hayyiz-habits', 'hayyiz-free-spaces-v1'].some(key => {
                        try { const value = JSON.parse(device[key] || 'null'); return Array.isArray(value) ? value.length > 0 : value && Array.isArray(value.spaces) && value.spaces.length > 0; }
                        catch (_) { return false; }
                    });
                    if (hasData) {
                        const link = document.createElement('a');
                        link.href = 'about.html#hayyiz-device-data-controls';
                        link.className = 'btn btn-outline width-full';
                        link.textContent = 'إضافة بيانات هذا الجهاز إلى حسابي';
                        modalContent.querySelector('.auth-actions').appendChild(link);
                    }
                }
                modalContent.querySelector('#auth-logout-btn').addEventListener('click', async () => {
                    const logoutBtn = modalContent.querySelector('#auth-logout-btn');
                    logoutBtn.disabled = true;
                    logoutBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> جاري تسجيل الخروج...';

                    try {
                        let result;
                        if (typeof hayyizSignOut === 'function') {
                            result = await hayyizSignOut();
                        } else if (typeof supabaseClient !== 'undefined' && supabaseClient.auth) {
                            result = await supabaseClient.auth.signOut();
                        }
                        if (result && result.error) throw result.error;
                        closeAuthModal();
                    } catch (e) {
                        showAuthAlert(formatAuthError(e), 'danger');
                        logoutBtn.disabled = false;
                        logoutBtn.innerHTML = '<i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i> تسجيل الخروج';
                    }
                });

                modalContent.querySelector('#auth-delete-account-btn').addEventListener('click', async () => {
                    const deleteBtn = modalContent.querySelector('#auth-delete-account-btn');
                    const password = modalContent.querySelector('#auth-delete-password').value;
                    const confirmation = modalContent.querySelector('#auth-delete-confirmation').value.trim();
                    if (!password) {
                        showAuthAlert('أدخل كلمة المرور لتأكيد ملكية الحساب.', 'danger');
                        return;
                    }
                    if (confirmation !== 'احذف حسابي') {
                        showAuthAlert('اكتب العبارة المطلوبة كما تظهر تمامًا.', 'danger');
                        return;
                    }
                    const accepted = window.confirm('سيُحذف الحساب والبيانات السحابية نهائيًا. هل تريد المتابعة؟');
                    if (!accepted) return;

                    deleteBtn.disabled = true;
                    deleteBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> جارٍ التحقق والحذف…';
                    try {
                        const client = typeof ensureSupabaseLoaded === 'function'
                            ? await ensureSupabaseLoaded()
                            : window.supabaseClient;
                        if (!client?.auth || !client?.functions) throw new Error('تعذر الاتصال بخدمة الحسابات.');

                        // Reauthenticate with the account password before the irreversible server action.
                        const verified = await client.auth.signInWithPassword({ email: userEmail, password });
                        if (verified.error || !verified.data?.session) {
                            throw new Error('تعذر التحقق من كلمة المرور. لم يُحذف الحساب.');
                        }

                        const { data, error } = await client.functions.invoke('hayyiz-delete-account', {
                            body: { confirmation: 'DELETE' }
                        });
                        if (error) {
                            let details = null;
                            try { details = await error.context?.json?.(); } catch (_) {}
                            throw new Error(details?.error || error.message || 'تعذر حذف الحساب.');
                        }
                        if (!data?.ok) throw new Error(data?.error || 'لم يؤكد الخادم حذف الحساب.');

                        // Remove any older device-only subscription that predates account linking.
                        // Account-linked subscriptions are also removed by the database FK cascade.
                        try {
                            const deviceToken = localStorage.getItem('hayyiz-web-push-device-token');
                            if (deviceToken) {
                                await fetch('https://dzfdbjnqtgltuguqqdkz.supabase.co/functions/v1/hayyiz-web-push', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    cache: 'no-store',
                                    body: JSON.stringify({ action: 'unsubscribe', deviceToken })
                                });
                            }
                        } catch (_) {}

                        // Remove this device's account-scoped local data and local PDF database.
                        try { if (hayyizStorage && typeof hayyizStorage.clear === 'function') hayyizStorage.clear(); } catch (_) {}
                        try {
                            const dbName = hayyizStorage?.databaseName?.('hayyiz-pdf-db');
                            if (dbName && typeof indexedDB !== 'undefined') {
                                await new Promise(resolve => {
                                    const request = indexedDB.deleteDatabase(dbName);
                                    request.onsuccess = resolve;
                                    request.onerror = resolve;
                                    request.onblocked = resolve;
                                });
                            }
                        } catch (_) {}
                        try {
                            const registration = await navigator.serviceWorker?.ready;
                            const subscription = registration?.pushManager
                                ? await registration.pushManager.getSubscription()
                                : null;
                            if (subscription) await subscription.unsubscribe();
                        } catch (_) {}
                        try {
                            localStorage.removeItem('hayyiz-web-push-device-token');
                            localStorage.removeItem('hayyiz-web-push-enabled');
                            localStorage.removeItem('hayyiz-web-push-active-session');
                        } catch (_) {}
                        try { await client.auth.signOut({ scope: 'local' }); } catch (_) {}
                        closeAuthModal();
                        window.location.reload();
                    } catch (error) {
                        showAuthAlert(error?.message || 'تعذر حذف الحساب. لم يتم مسح بيانات هذا الجهاز.', 'danger');
                        deleteBtn.disabled = false;
                        deleteBtn.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> حذف الحساب وبياناته';
                    }
                });

            } else if (currentMode === 'signup') {
                modalContent.innerHTML = `
                    <button type="button" class="close-modal" aria-label="إغلاق">&times;</button>
                    <div class="auth-modal-header">
                        <div class="auth-icon"><i class="fa-solid fa-user-plus" aria-hidden="true"></i></div>
                        <h3 id="auth-modal-title">إنشاء حساب</h3>
                    </div>
                    <form id="auth-form" class="auth-form" novalidate>
                        <div id="auth-alert" class="auth-alert hidden" role="status" aria-live="polite" aria-atomic="true"></div>
                        <div class="auth-field-group">
                            <label for="auth-email">البريد الإلكتروني</label>
                            <input type="email" id="auth-email" class="auth-input" placeholder="name@example.com" required autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false">
                        </div>
                        <div class="auth-field-group">
                            <label for="auth-password">كلمة المرور</label>
                            <div class="auth-password-field">
                                <input type="password" id="auth-password" class="auth-input" placeholder="••••••••" required autocomplete="new-password">
                                <button type="button" class="auth-password-toggle" aria-controls="auth-password" aria-label="إظهار كلمة المرور" aria-pressed="false">إظهار</button>
                            </div>
                        </div>
                        <div class="auth-field-group">
                            <label for="auth-confirm-password">تأكيد كلمة المرور</label>
                            <div class="auth-password-field">
                                <input type="password" id="auth-confirm-password" class="auth-input" placeholder="••••••••" required autocomplete="new-password">
                                <button type="button" class="auth-password-toggle" aria-controls="auth-confirm-password" aria-label="إظهار تأكيد كلمة المرور" aria-pressed="false">إظهار</button>
                            </div>
                        </div>
                        <p class="auth-age-notice" role="note">يمكن استخدام جميع أدوات حيز دون حساب. الحسابات والمزامنة والمساعد الذكي لمن بلغ 18 فقط.</p>
                        <div class="auth-field-group auth-legal-acceptance">
                            <label class="auth-consent-label" for="auth-terms-privacy-accept">
                                <input type="checkbox" id="auth-terms-privacy-accept" required>
                                قرأت <a href="terms.html" target="_blank" rel="noopener noreferrer">شروط الاستخدام</a> و<a href="privacy.html" target="_blank" rel="noopener noreferrer">سياسة الخصوصية</a> وأوافق على شروط الاستخدام.
                            </label>
                            <label class="auth-consent-label" for="auth-age-18-accept">
                                <input type="checkbox" id="auth-age-18-accept" required>
                                أقر بأنني أتممت 18 سنة هجرية أو أكثر.
                            </label>
                        </div>
                        <button type="submit" id="auth-submit-btn" class="btn btn-primary width-full">
                            <i class="fa-solid fa-user-plus" aria-hidden="true"></i> إنشاء الحساب
                        </button>
                    </form>
                    <div class="auth-google-action">
                        <a id="auth-google-link" href="auth-consent.html" class="btn btn-outline width-full">
                            <span class="auth-google-mark" aria-hidden="true">G</span>
                            المتابعة باستخدام Google
                        </a>
                    </div>
                    <div class="auth-modal-footer">
                        <span>لدي حساب؟</span>
                        <button type="button" id="switch-to-login" class="auth-switch-link">تسجيل الدخول</button>
                    </div>
                `;

                modalContent.querySelector('.close-modal').addEventListener('click', closeAuthModal);
                modalContent.querySelector('#switch-to-login').addEventListener('click', () => renderModalBody('login'));

                const form = modalContent.querySelector('#auth-form');
                form.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    if (submitting) return;
                    hideAuthAlert();

                    const email = form.querySelector('#auth-email').value.trim();
                    const password = form.querySelector('#auth-password').value;
                    const confirmPassword = form.querySelector('#auth-confirm-password').value;

                    if (!validateEmail(form, email)) return;
                    if (!form.querySelector('#auth-terms-privacy-accept')?.checked) {
                        showAuthAlert('يجب قراءة الشروط وسياسة الخصوصية قبل إنشاء الحساب.', 'danger');
                        return;
                    }
                    if (!form.querySelector('#auth-age-18-accept')?.checked) {
                        showAuthAlert('يجب الإقرار بأنك أتممت 18 سنة هجرية أو أكثر لإنشاء الحساب.', 'danger');
                        return;
                    }
                    if (!password) {
                        showFieldError(form.querySelector('#auth-password'), 'يرجى إدخال كلمة المرور.');
                        return;
                    }
                    if (password.length < 6) {
                        showFieldError(form.querySelector('#auth-password'), 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
                        return;
                    }
                    if (password !== confirmPassword) {
                        showFieldError(form.querySelector('#auth-confirm-password'), 'كلمات المرور غير متطابقة.');
                        return;
                    }

                    const submitBtn = form.querySelector('#auth-submit-btn');
                    const originalBtnHtml = submitBtn.innerHTML;
                    submitting = true;
                    form.setAttribute('aria-busy', 'true');
                    submitBtn.disabled = true;
                    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> جاري إنشاء الحساب...';

                    try {
                        let res = null;
                        if (typeof hayyizSignUp === 'function') {
                            res = await hayyizSignUp(email, password, true);
                        } else if (typeof supabaseClient !== 'undefined' && supabaseClient.auth) {
                            res = await supabaseClient.auth.signUp({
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

                        if (!res) throw new Error('تعذر تجهيز تسجيل الدخول. أعد المحاولة.');
                        if (res.error) {
                            showAuthAlert(formatAuthError(res.error), 'danger');
                            restoreSubmitButton(submitBtn, originalBtnHtml, res.error);
                        } else {
                            if (res && res.data && res.data.session) {
                                closeAuthModal();
                                if (typeof hayyizSyncAllUserData === 'function') {
                                    hayyizSyncAllUserData();
                                }
                            } else {
                                showAuthAlert('تم إنشاء الحساب. تحقق من بريدك الإلكتروني لتأكيد الحساب.', 'success');
                                form.reset();
                                applyButtonCooldown(submitBtn, originalBtnHtml);
                            }
                        }
                    } catch (err) {
                        showAuthAlert(formatAuthError(err), 'danger');
                        restoreSubmitButton(submitBtn, originalBtnHtml, err);
                    } finally {
                        submitting = false;
                        form.setAttribute('aria-busy', 'false');
                    }
                });

            } else {
                // login mode (default)
                modalContent.innerHTML = `
                    <button type="button" class="close-modal" aria-label="إغلاق">&times;</button>
                    <div class="auth-modal-header">
                        <div class="auth-icon"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i></div>
                        <h3 id="auth-modal-title">تسجيل الدخول</h3>
                    </div>
                    <form id="auth-form" class="auth-form" novalidate>
                        <div id="auth-alert" class="auth-alert hidden" role="status" aria-live="polite" aria-atomic="true"></div>
                        <div class="auth-field-group">
                            <label for="auth-email">البريد الإلكتروني</label>
                            <input type="email" id="auth-email" class="auth-input" placeholder="name@example.com" required autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false">
                        </div>
                        <div class="auth-field-group">
                            <label for="auth-password">كلمة المرور</label>
                            <div class="auth-password-field">
                                <input type="password" id="auth-password" class="auth-input" placeholder="••••••••" required autocomplete="current-password">
                                <button type="button" class="auth-password-toggle" aria-controls="auth-password" aria-label="إظهار كلمة المرور" aria-pressed="false">إظهار</button>
                            </div>
                        </div>
                        <a href="forgot-password.html" class="auth-switch-link auth-forgot-link">نسيت كلمة المرور؟</a>
                        <button type="submit" id="auth-submit-btn" class="btn btn-primary width-full">
                            <i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> تسجيل الدخول
                        </button>
                    </form>
                    <div class="auth-google-action">
                        <a id="auth-google-link" href="auth-consent.html" class="btn btn-outline width-full">
                            <span class="auth-google-mark" aria-hidden="true">G</span>
                            المتابعة باستخدام Google
                        </a>
                    </div>
                    <div class="auth-modal-footer">
                        <span>ليس لديك حساب؟</span>
                        <button type="button" id="switch-to-signup" class="auth-switch-link">إنشاء حساب</button>
                    </div>
                `;

                modalContent.querySelector('.close-modal').addEventListener('click', closeAuthModal);
                modalContent.querySelector('#switch-to-signup').addEventListener('click', () => renderModalBody('signup'));

                const form = modalContent.querySelector('#auth-form');
                form.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    if (submitting) return;
                    hideAuthAlert();

                    const email = form.querySelector('#auth-email').value.trim();
                    const password = form.querySelector('#auth-password').value;

                    if (!validateEmail(form, email)) return;
                    if (!password) {
                        showFieldError(form.querySelector('#auth-password'), 'يرجى إدخال كلمة المرور.');
                        return;
                    }

                    const submitBtn = form.querySelector('#auth-submit-btn');
                    const originalBtnHtml = submitBtn.innerHTML;
                    submitting = true;
                    form.setAttribute('aria-busy', 'true');
                    submitBtn.disabled = true;
                    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> جاري تسجيل الدخول...';

                    try {
                        let res = null;
                        if (typeof hayyizSignIn === 'function') {
                            res = await hayyizSignIn(email, password);
                        } else if (typeof supabaseClient !== 'undefined' && supabaseClient.auth) {
                            res = await supabaseClient.auth.signInWithPassword({ email, password });
                        }

                        if (!res) throw new Error('تعذر تجهيز تسجيل الدخول. أعد المحاولة.');
                        if (res.error) {
                            showAuthAlert(formatAuthError(res.error), 'danger');
                            restoreSubmitButton(submitBtn, originalBtnHtml, res.error);
                        } else {
                            closeAuthModal();
                            if (typeof hayyizSyncAllUserData === 'function') {
                                hayyizSyncAllUserData();
                            }
                        }
                    } catch (err) {
                        showAuthAlert(formatAuthError(err), 'danger');
                        restoreSubmitButton(submitBtn, originalBtnHtml, err);
                    } finally {
                        submitting = false;
                        form.setAttribute('aria-busy', 'false');
                    }
                });
            }

            const emailInput = modalContent.querySelector('#auth-email');
            if (emailInput) emailInput.value = emailValue;
            modalContent.querySelectorAll('.auth-password-toggle').forEach(button => {
                button.addEventListener('click', () => {
                    const input = modalContent.querySelector('#' + button.getAttribute('aria-controls'));
                    const reveal = input.type === 'password';
                    input.type = reveal ? 'text' : 'password';
                    button.textContent = reveal ? 'إخفاء' : 'إظهار';
                    button.setAttribute('aria-pressed', String(reveal));
                    button.setAttribute('aria-label', (reveal ? 'إخفاء ' : 'إظهار ') + (input.id === 'auth-confirm-password' ? 'تأكيد كلمة المرور' : 'كلمة المرور'));
                });
            });
            modalContent.querySelectorAll('input').forEach(input => {
                input.addEventListener('input', () => input.setAttribute('aria-invalid', 'false'));
            });
            const focusTarget = emailInput || modalContent.querySelector('.close-modal');
            if (focusTarget && typeof focusTarget.focus === 'function') focusTarget.focus();
        }

        function showFieldError(input, message) {
            showAuthAlert(message, 'danger');
            input.setAttribute('aria-invalid', 'true');
            input.setAttribute('aria-describedby', 'auth-alert');
            if (typeof input.focus === 'function') input.focus();
        }

        function validateEmail(form, email) {
            const input = form.querySelector('#auth-email');
            if (!email) { showFieldError(input, 'يرجى إدخال البريد الإلكتروني.'); return false; }
            if (input.validity ? input.validity.typeMismatch : !/^[^\s@]+@[^\s@]+$/.test(email)) {
                showFieldError(input, 'يرجى إدخال بريد إلكتروني صحيح، مثل name@example.com.');
                return false;
            }
            return true;
        }

        function restoreSubmitButton(button, html, error) {
            if (formatAuthError(error).includes('تم تجاوز حد الطلبات')) {
                applyButtonCooldown(button, html);
            } else {
                button.disabled = false;
                button.innerHTML = html;
            }
        }

        function showAuthAlert(msg, type = 'danger') {
            const alertEl = modalContent.querySelector('#auth-alert');
            if (!alertEl) return;
            alertEl.className = `auth-alert auth-alert-${type}`;
            alertEl.textContent = msg;
            if (alertEl.classList && typeof alertEl.classList.remove === 'function') {
                alertEl.classList.remove('hidden');
            }
        }

        function hideAuthAlert() {
            const alertEl = modalContent.querySelector('#auth-alert');
            if (!alertEl) return;
            if (alertEl.classList && typeof alertEl.classList.add === 'function') {
                alertEl.classList.add('hidden');
            }
        }

        function escapeHtml(str) {
            return String(str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#039;');
        }
    }

    /**
     * تهيئة واجهة التوثيق ومستمع الحالة
     */
    function initAuthUI() {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', setupAuth);
        } else {
            setupAuth();
        }
    }

    function setupAuth() {
        if (typeof initAuthListener === 'function') initAuthListener();
        updateNavAuthButton(null);
        const attachedClients = new WeakSet();
        let authRenderEpoch = 0;
        let consentProcessingUserId = null;

        const applyClientAuth = (client) => {
            if (!client || !client.auth || attachedClients.has(client)) return;
            attachedClients.add(client);
            const epoch = authRenderEpoch;
            client.auth.getUser().then(({ data, error }) => {
                if (epoch !== authRenderEpoch) return;
                if (!error && data && data.user) {
                    updateNavAuthButton(data.user);
                } else {
                    updateNavAuthButton(null);
                }
            }).catch(() => {
                if (epoch !== authRenderEpoch) return;
                updateNavAuthButton(null);
            });

            if (!window.__hayyizAuthUIListenerRegistered) {
                window.__hayyizAuthUIListenerRegistered = true;
                client.auth.onAuthStateChange((event, session) => {
                    authRenderEpoch++;
                    const user = session ? session.user : null;
                    updateNavAuthButton(user);

                    let pendingConsent = null;
                    try { pendingConsent = sessionStorage.getItem('hayyiz-pending-google-consent'); } catch (_) {}
                    const providers = user && user.app_metadata && Array.isArray(user.app_metadata.providers)
                        ? user.app_metadata.providers : [];
                    const isGoogleIdentity = Boolean(user && (
                        (user.app_metadata && user.app_metadata.provider === 'google') ||
                        providers.includes('google')
                    ));

                    if (user && pendingConsent && isGoogleIdentity) {
                        if (consentProcessingUserId !== user.id) {
                            consentProcessingUserId = user.id;
                            // Do not await Supabase calls inside its auth-state callback.
                            setTimeout(async () => {
                                try {
                                    if (typeof hayyizRecordPendingGoogleConsent !== 'function') {
                                        throw new Error('خدمة تسجيل الموافقة غير متاحة.');
                                    }
                                    await hayyizRecordPendingGoogleConsent(client, user);
                                    if (typeof hayyizSyncAllUserData === 'function') {
                                        await hayyizSyncAllUserData();
                                    }
                                } catch (error) {
                                    try { sessionStorage.removeItem('hayyiz-pending-google-consent'); } catch (_) {}
                                    try {
                                        sessionStorage.setItem(
                                            'hayyiz-google-consent-error',
                                            'تعذر حفظ إقرار العمر والموافقة في قاعدة البيانات؛ لم تبدأ المزامنة. أعد المحاولة لاحقًا.'
                                        );
                                    } catch (_) {}
                                    try { await client.auth.signOut(); } catch (_) {}
                                } finally {
                                    consentProcessingUserId = null;
                                }
                            }, 0);
                        }
                        return;
                    }

                    // A cancelled Google flow must not affect a later email/password login.
                    if (user && pendingConsent && !isGoogleIdentity) {
                        try { sessionStorage.removeItem('hayyiz-pending-google-consent'); } catch (_) {}
                    }

                    if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
                        if (user && typeof hayyizSyncAllUserData === 'function') {
                            hayyizSyncAllUserData();
                        }
                    }
                });
            }
        };

        if (typeof window.addEventListener === 'function') {
            window.addEventListener('hayyiz:supabase-ready', event => applyClientAuth(event.detail));
        }

        if (typeof hasSavedSupabaseSession === 'function' && hasSavedSupabaseSession()) {
            if (typeof ensureSupabaseLoaded === 'function') {
                ensureSupabaseLoaded().then(applyClientAuth).catch(() => updateNavAuthButton(null));
            }
        } else if (typeof window !== 'undefined' && window.supabaseClient && window.supabaseClient.auth) {
            applyClientAuth(window.supabaseClient);
        }
    }

    // بدء التشغيل تلقائياً عند استيراد السكريبت
    initAuthUI();

    // تصدير الواجهات العامة
    global.hayyizOpenAuthModal = openAuthModal;
    global.hayyizCloseAuthModal = closeAuthModal;
    global.hayyizUpdateNavAuthButton = updateNavAuthButton;
    global.formatAuthError = formatAuthError;

})(typeof window !== 'undefined' ? window : global);
