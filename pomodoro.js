var hayyizStorage = (typeof window !== 'undefined' && window.hayyizStorage) || (typeof localStorage !== 'undefined' ? localStorage : undefined);
document.addEventListener('DOMContentLoaded', () => {

    const sessionParam = new URLSearchParams(window.location.search || '').get('sessionMinutes');
    let plannedSessionMinutes = typeof hayyizParseMinutes === 'function' ? hayyizParseMinutes(sessionParam) : null;
    if (!plannedSessionMinutes || plannedSessionMinutes > 180) plannedSessionMinutes = null;

    // ========== DOM Elements ==========
    const timerDisplay = document.getElementById('timer-display');
    const progressBar = document.getElementById('timer-progress-bar');
    const startBtn = document.getElementById('timer-start-btn');
    const pauseBtn = document.getElementById('timer-pause-btn');
    const resetBtn = document.getElementById('timer-reset-btn');
    const workInput = document.getElementById('work-minutes');
    const breakInput = document.getElementById('break-minutes');
    const longBreakInput = document.getElementById('long-break-minutes');
    const modeWork = document.getElementById('mode-work');
    const modeBreak = document.getElementById('mode-break');
    const sessionsCount = document.getElementById('completed-sessions-count');
    const srAnnouncer = document.getElementById('sr-timer-announcer');

    // Context & Goal DOM elements (will be enhanced in HTML)
    const contextSelect = document.getElementById('focus-context-select');
    const contextTitleEl = document.getElementById('current-focus-title');
    const contextMetaEl = document.getElementById('current-focus-meta');
    const dailyGoalProgressEl = document.getElementById('daily-goal-progress');
    const dailyGoalTextEl = document.getElementById('daily-goal-text');
    const streakBadgeEl = document.getElementById('focus-streak-badge');

    // Preset buttons
    const presetBtns = document.querySelectorAll('.preset-btn');

    // ========== State Machine Definition ==========
    // Mode: 'focus' | 'break' | 'longBreak'
    // Status: 'idle' | 'running' | 'paused' | 'completed'
    let state = {
        mode: 'focus',
        status: 'idle',
        endTime: null,
        remainingSeconds: 25 * 60,
        totalDuration: 25 * 60,
        sessionInCycle: 0,
        sessionId: null,
        startedAt: null,
        context: {
            type: 'free', // 'task' | 'event' | 'free'
            id: null,
            title: 'تركيز حر',
            subjectId: null
        }
    };

    let timerInterval = null;

    // ========== Prefs & Goal Helper Functions ==========
    function loadPreferences() {
        const savedWork = hayyizStorage.getItem('hayyiz-pref-work');
        const savedBreak = hayyizStorage.getItem('hayyiz-pref-break');
        const savedLong = hayyizStorage.getItem('hayyiz-pref-long');

        if (workInput && savedWork) workInput.value = savedWork;
        if (breakInput && savedBreak) breakInput.value = savedBreak;
        if (longBreakInput && savedLong) longBreakInput.value = savedLong;
    }

    function savePreferences() {
        const w = workInput ? Math.max(1, Math.min(180, parseInt(workInput.value, 10) || 25)) : 25;
        const b = breakInput ? Math.max(1, Math.min(60, parseInt(breakInput.value, 10) || 5)) : 5;
        const lb = longBreakInput ? Math.max(1, Math.min(60, parseInt(longBreakInput.value, 10) || 15)) : 15;

        const nowMs = Date.now();
        hayyizStorage.setItem('hayyiz-pref-work', String(w));
        hayyizStorage.setItem('hayyiz-pref-break', String(b));
        hayyizStorage.setItem('hayyiz-pref-long', String(lb));
        hayyizStorage.setItem('hayyiz-pomodoro-prefs-updated', String(nowMs));

        if (typeof hayyizUploadItem === 'function') {
            hayyizUploadItem('pomodoro-prefs', 'prefs', { work: String(w), break: String(b), long: String(lb) });
        }
    }

    [workInput, breakInput, longBreakInput].forEach((inp) => {
        if (inp) {
            inp.addEventListener('change', () => {
                savePreferences();
                if (state.status === 'idle') {
                    resetTimerToCurrentMode();
                }
            });
        }
    });

    // Preset selection logic (e.g. 25/5, 50/10, 90/15)
    presetBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const w = parseInt(btn.dataset.work, 10);
            const b = parseInt(btn.dataset.break, 10);
            const lb = parseInt(btn.dataset.longbreak || '15', 10);

            if (workInput) workInput.value = w;
            if (breakInput) breakInput.value = b;
            if (longBreakInput) longBreakInput.value = lb;

            savePreferences();
            presetBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            if (state.status === 'idle') {
                resetTimerToCurrentMode();
            }
        });
    });

    // Screen reader accessible announcement (updates only on state changes)
    function announceSR(msg) {
        if (srAnnouncer) {
            srAnnouncer.textContent = msg;
        }
    }

    // ========== Context Management ==========
    function initContextFromParamsAndStorage() {
        const urlParams = new URLSearchParams(window.location.search);
        const subjectIdFromUrl = urlParams.get('subjectId');
        const taskIdFromUrl = urlParams.get('taskId');
        const taskFromUrl = urlParams.get('task');
        const eventFromUrl = urlParams.get('event');

        const wsTaskIdFromUrl = urlParams.get('workspace_task_id') || urlParams.get('workspaceTaskId');
        const wsIdFromUrl = urlParams.get('workspace_id') || urlParams.get('workspaceId');

        const savedTaskName = hayyizStorage.getItem('hayyiz-current-task');
        const savedTaskId = hayyizStorage.getItem('hayyiz-current-task-id');
        const savedEventRaw = hayyizStorage.getItem('hayyiz-current-event');

        let eventObj = null;
        try { eventObj = savedEventRaw ? JSON.parse(savedEventRaw) : null; } catch (e) {}

        if (subjectIdFromUrl) {
            let matchedSub = null;
            if (typeof hayyizGetSubjectById === 'function') {
                matchedSub = hayyizGetSubjectById(subjectIdFromUrl);
            }
            if (!matchedSub && typeof hayyizGetSubjects === 'function') {
                matchedSub = hayyizGetSubjects().find(s => s && String(s.id) === String(subjectIdFromUrl));
            }
            if (matchedSub) {
                state.context = {
                    type: 'free',
                    id: null,
                    title: matchedSub.name,
                    subjectId: matchedSub.id
                };
                updateContextUI();
                return;
            }
        }

        if (taskIdFromUrl || taskFromUrl || savedTaskId || savedTaskName) {
            const searchId = taskIdFromUrl || savedTaskId;
            const searchTitle = taskFromUrl || savedTaskName;
            let foundTask = null;
            let subjectId = null;

            const todos = typeof hayyizGetTodos === 'function' ? hayyizGetTodos() : [];
            if (todos.length) {
                if (searchId) {
                    foundTask = todos.find(t => t && String(t.id) === String(searchId));
                }
                if (!foundTask && searchTitle) {
                    foundTask = todos.find(t => t && t.text === searchTitle);
                }
            }

            const title = foundTask ? foundTask.text : (searchTitle || 'مهمة دراسية');
            const taskId = foundTask ? foundTask.id : (searchId || null);
            subjectId = foundTask ? (foundTask.subjectId || null) : null;

            const finalWsTaskId = wsTaskIdFromUrl || (foundTask ? (foundTask.workspaceTaskId || foundTask.workspace_task_id) : null);
            const finalWsId = wsIdFromUrl || (foundTask ? (foundTask.workspaceId || foundTask.workspace_id) : null);

            state.context = {
                type: 'task',
                id: taskId,
                title: title,
                subjectId: subjectId,
                workspaceTaskId: finalWsTaskId,
                workspaceId: finalWsId
            };
            hayyizStorage.setItem('hayyiz-current-task', title);
            if (taskId) hayyizStorage.setItem('hayyiz-current-task-id', taskId);

            if (foundTask) {
                const workMin = workInput ? (parseInt(workInput.value, 10) || 25) : 25;
                const totalMinutes = foundTask.minutes ? parseInt(foundTask.minutes, 10) : null;
                const plan = {
                    text: foundTask.text,
                    id: foundTask.id,
                    index: todos.findIndex(t => t && t.id === foundTask.id),
                    subjectId: foundTask.subjectId || null,
                    totalMinutes: totalMinutes && totalMinutes > 0 ? totalMinutes : null,
                    focusDone: foundTask.focusDone ? parseInt(foundTask.focusDone, 10) || 0 : 0,
                    sessionsDone: foundTask.sessionsDone ? parseInt(foundTask.sessionsDone, 10) || 0 : 0,
                    sessionsNeeded: totalMinutes && totalMinutes > 0 ? Math.ceil(totalMinutes / workMin) : null
                };
                hayyizStorage.setItem('hayyiz-task-session', JSON.stringify(plan));
            }
        } else if (eventFromUrl || (eventObj && eventObj.name)) {
            const title = eventFromUrl || eventObj.name;
            state.context = {
                type: 'event',
                id: eventObj ? eventObj.id : null,
                title: title,
                subjectId: eventObj ? eventObj.subjectId : null
            };
        } else {
            state.context = {
                type: 'free',
                id: null,
                title: 'تركيز حر',
                subjectId: null
            };
        }

        updateContextUI();
    }

    function updateContextUI() {
        const box = document.getElementById('current-task-box');
        const nameEl = document.getElementById('current-task-name') || contextTitleEl;
        const metaEl = document.getElementById('current-task-meta') || contextMetaEl;

        if (box) box.style.display = 'block';

        if (nameEl) {
            if (state.context.type === 'task') {
                nameEl.textContent = state.context.title;
            } else if (state.context.type === 'event') {
                nameEl.textContent = `استعداد: ${state.context.title}`;
            } else if (state.context.subjectId) {
                nameEl.textContent = `تركيز مادة: ${state.context.title}`;
            } else {
                nameEl.textContent = 'جلسة تركيز حرة';
            }
        }

        if (metaEl) {
            const workMin = workInput ? (parseInt(workInput.value, 10) || 25) : 25;
            if (state.context.type === 'task') {
                const plan = loadTaskSession();
                if (plan && plan.totalMinutes) {
                    const needed = plan.sessionsNeeded || Math.ceil(plan.totalMinutes / workMin);
                    const done = plan.sessionsDone || 0;
                    metaEl.textContent = `جلسة ${Math.min(done + 1, needed)} من ${needed} · ${plan.focusDone || 0}/${plan.totalMinutes} دقيقة`;
                } else if (plan && plan.sessionsDone) {
                    metaEl.textContent = `جلسات مكتملة: ${plan.sessionsDone} · ${plan.focusDone || 0} دقيقة`;
                } else {
                    metaEl.textContent = `مهمة محددة · ${workMin} دقيقة لكل جلسة`;
                }
            } else if (state.context.type === 'event') {
                metaEl.textContent = `مرتبط بحدث التقويم · ${workMin} دقيقة`;
            } else if (state.context.subjectId) {
                metaEl.textContent = `مرتبط بمادة ${state.context.title} · ${workMin} دقيقة`;
            } else {
                metaEl.textContent = `بدون مهمة محددة · ${workMin} دقيقة`;
            }
        }

        // Populating task selector dropdown if present
        if (contextSelect && typeof hayyizGetTodos === 'function') {
            contextSelect.innerHTML = '';

            const freeOpt = document.createElement('option');
            freeOpt.value = 'free';
            freeOpt.textContent = '🎯 تركيز حر (بدون مهمة)';
            contextSelect.appendChild(freeOpt);

            const activeTodos = hayyizGetTodos().filter(t => !t.completed);
            activeTodos.forEach(t => {
                const opt = document.createElement('option');
                opt.value = 'task:' + t.id;
                opt.textContent = '📋 مهمة: ' + t.text;
                if (state.context.type === 'task' && (state.context.id === t.id || state.context.title === t.text)) {
                    opt.selected = true;
                }
                contextSelect.appendChild(opt);
            });

            const calendarEvents = typeof hayyizGetSavedCalendarEvents === 'function' ? hayyizGetSavedCalendarEvents() : [];
            calendarEvents.slice(0, 5).forEach(ev => {
                const opt = document.createElement('option');
                opt.value = 'event:' + ev.id;
                opt.textContent = '📅 حدث: ' + ev.name;
                if (state.context.type === 'event' && (state.context.id === ev.id || state.context.title === ev.name)) {
                    opt.selected = true;
                }
                contextSelect.appendChild(opt);
            });
        }
    }

    if (contextSelect) {
        contextSelect.addEventListener('change', () => {
            const val = contextSelect.value;
            if (val === 'free') {
                state.context = { type: 'free', id: null, title: 'تركيز حر', subjectId: null };
                hayyizStorage.removeItem('hayyiz-current-task');
                hayyizStorage.removeItem('hayyiz-current-task-id');
                hayyizStorage.removeItem('hayyiz-current-event');
            } else if (val.startsWith('task:')) {
                const id = val.replace('task:', '');
                const todos = typeof hayyizGetTodos === 'function' ? hayyizGetTodos() : [];
                const t = todos.find(x => x.id === id);
                if (t) {
                    if (typeof hayyizLaunchPomodoro === 'function') {
                        hayyizLaunchPomodoro(t);
                        return;
                    }
                    state.context = { type: 'task', id: t.id, title: t.text, subjectId: t.subjectId || null };
                    hayyizStorage.setItem('hayyiz-current-task', t.text);
                    hayyizStorage.setItem('hayyiz-current-task-id', t.id);
                }
            } else if (val.startsWith('event:')) {
                const id = val.replace('event:', '');
                const events = typeof hayyizGetAllCalendarEvents === 'function' ? hayyizGetAllCalendarEvents() : [];
                const ev = events.find(x => x.id === id);
                if (ev) {
                    state.context = { type: 'event', id: ev.id, title: ev.name, subjectId: ev.subjectId || null };
                    hayyizStorage.setItem('hayyiz-current-event', JSON.stringify(ev));
                }
            }
            updateContextUI();
        });
    }

    function loadTaskSession() {
        try {
            return JSON.parse(hayyizStorage.getItem('hayyiz-task-session') || 'null');
        } catch (e) { return null; }
    }

    // ========== Sound & Notifications ==========
    function playNotificationSound() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const oscillator = ctx.createOscillator();
            const gain = ctx.createGain();

            oscillator.connect(gain);
            gain.connect(ctx.destination);

            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(880, ctx.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.3);

            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.8);

            oscillator.start(ctx.currentTime);
            oscillator.stop(ctx.currentTime + 0.8);
        } catch (e) {}
    }

    const NOTIFICATION_HISTORY_KEY = 'hayyiz-pomodoro-notification-history';

    function setNotificationStatus(message, isError) {
        const statusEl = document.getElementById('notification-status');
        if (!statusEl) return;
        statusEl.textContent = message || '';
        statusEl.classList.toggle('is-error', Boolean(isError));
        statusEl.classList.toggle('is-success', Boolean(message) && !isError);
    }

    const PUSH_API_URL = 'https://dzfdbjnqtgltuguqqdkz.supabase.co/functions/v1/hayyiz-web-push';
    const PUSH_DEVICE_TOKEN_KEY = 'hayyiz-web-push-device-token';
    const PUSH_ENABLED_KEY = 'hayyiz-web-push-enabled';
    const PUSH_ACTIVE_SESSION_KEY = 'hayyiz-web-push-active-session';
    // Push subscriptions belong to this browser/PWA installation, not to a
    // Hayyiz account. Keep these three device keys outside account-scoped storage.
    const pushDeviceStorage = window.localStorage;
    let pushPublicKey = null;
    let pushConfigPromise = null;
    let pushRegistrationPromise = null;
    let preparedPushRegistration = null;
    let pushMutationQueue = Promise.resolve();

    function enqueuePushMutation(payload) {
        const request = pushMutationQueue.catch(() => {}).then(() => callPushApi(payload));
        pushMutationQueue = request;
        return request;
    }
    let preparedPushSubscription = null;

    function isIOSDevice() {
        return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
            (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    }

    function isStandaloneWebApp() {
        return Boolean(
            window.matchMedia?.('(display-mode: standalone)').matches ||
            window.matchMedia?.('(display-mode: fullscreen)').matches ||
            navigator.standalone
        );
    }

    function getPushDeviceToken() {
        let token = pushDeviceStorage.getItem(PUSH_DEVICE_TOKEN_KEY);
        if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) return token;

        const bytes = crypto.getRandomValues(new Uint8Array(32));
        let binary = '';
        bytes.forEach(byte => { binary += String.fromCharCode(byte); });
        token = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
        pushDeviceStorage.setItem(PUSH_DEVICE_TOKEN_KEY, token);
        return token;
    }

    async function callPushApi(payload) {
        const headers = { 'Content-Type': 'application/json' };
        // When a user is signed in, bind the device subscription to that account
        // so account deletion can remove its server-side push data as well.
        try {
            const client = window.supabaseClient;
            if (client?.auth?.getSession) {
                const { data } = await client.auth.getSession();
                const token = data?.session?.access_token;
                if (token) headers.Authorization = 'Bearer ' + token;
            }
        } catch (_) {}
        const response = await fetch(PUSH_API_URL, {
            method: 'POST',
            headers,
            cache: 'no-store',
            body: JSON.stringify(payload)
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
            const error = new Error(result.error || 'تعذر الاتصال بخدمة إشعارات الخلفية.');
            error.status = response.status;
            throw error;
        }
        return result;
    }

    function decodeVapidPublicKey(value) {
        const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
        const binary = atob(normalized + '='.repeat((4 - normalized.length % 4) % 4));
        return Uint8Array.from(binary, character => character.charCodeAt(0));
    }

    function preparePushRuntime() {
        if (!pushRegistrationPromise && navigator.serviceWorker) {
            pushRegistrationPromise = navigator.serviceWorker.ready;
        }
        if (!pushConfigPromise) {
            pushConfigPromise = callPushApi({ action: 'initialize' })
                .then(result => {
                    if (!result.publicKey || typeof result.publicKey !== 'string') {
                        throw new Error('خدمة الإشعارات لم تُرجع مفتاح الاشتراك.');
                    }
                    pushPublicKey = result.publicKey;
                    return result.publicKey;
                })
                .catch(error => {
                    pushConfigPromise = null;
                    throw error;
                });
        }

        // Resolve the registration and any existing subscription before the
        // user taps Enable. iOS requires subscribe() to follow user activation.
        return Promise.all([pushRegistrationPromise, pushConfigPromise]).then(async ([registration]) => {
            preparedPushRegistration = registration;
            preparedPushSubscription = registration.pushManager
                ? await registration.pushManager.getSubscription()
                : null;
            return registration;
        });
    }

    async function registerBackgroundPush(subscription) {
        await callPushApi({
            action: 'subscribe',
            deviceToken: getPushDeviceToken(),
            subscription: subscription.toJSON()
        });
    }

    async function scheduleBackgroundNotification() {
        if (
            pushDeviceStorage.getItem(PUSH_ENABLED_KEY) !== '1' ||
            !state.sessionId ||
            state.status !== 'running' ||
            !state.endTime
        ) return;

        const sessionId = state.sessionId;
        const mode = state.mode === 'focus' ? 'focus' : 'break';
        const durationMinutes = Math.max(1, Math.round(state.totalDuration / 60));
        const breakMinutes = Math.max(1, Math.min(60, parseInt(breakInput?.value || '5', 10) || 5));

        try {
            await enqueuePushMutation({
                action: 'schedule',
                deviceToken: getPushDeviceToken(),
                sessionId,
                mode,
                scheduledAt: new Date(state.endTime).toISOString(),
                durationMinutes,
                breakMinutes
            });
            pushDeviceStorage.setItem(PUSH_ACTIVE_SESSION_KEY, sessionId + ':' + mode);
            setNotificationStatus('تمت جدولة إشعار نهاية المؤقت من الخادم. سيصل حتى عند إغلاق حيز.', false);
        } catch (error) {
            if (await handlePushUnauthorized(error)) return;
            console.warn('[Hayyiz] تعذر جدولة إشعار الخلفية:', error);
            setNotificationStatus(
                'تعذر جدولة إشعار الخلفية. سيبقى التنبيه المحلي متاحًا ما دامت الصفحة تعمل.',
                true
            );
        }
    }

    function cancelBackgroundNotification(sessionId) {
        if (pushDeviceStorage.getItem(PUSH_ENABLED_KEY) !== '1') return;
        const token = getPushDeviceToken();
        enqueuePushMutation({ action: 'cancel', deviceToken: token, sessionId: sessionId || null })
            .catch(error => console.warn('[Hayyiz] تعذر إلغاء إشعار الخلفية:', error));
        pushDeviceStorage.removeItem(PUSH_ACTIVE_SESSION_KEY);
    }

    async function showNotification(title, body, extraOptions) {
        if (typeof Notification === 'undefined') {
            return { ok: false, reason: 'unsupported' };
        }
        if (Notification.permission !== 'granted') {
            return { ok: false, reason: 'permission' };
        }

        const options = Object.assign({
            body: body,
            icon: './android-chrome-192x192.png',
            badge: './favicon-32x32.png',
            tag: 'hayyiz-pomodoro',
            renotify: false,
            silent: false,
            data: { url: './pomodoro.html' }
        }, extraOptions || {});

        // Service Worker notifications work in both browser tabs and installed PWAs.
        try {
            if (navigator.serviceWorker && navigator.serviceWorker.ready) {
                const registration = await navigator.serviceWorker.ready;
                if (registration && typeof registration.showNotification === 'function') {
                    await registration.showNotification(title, options);
                    return { ok: true, via: 'service-worker' };
                }
            }
        } catch (error) {
            console.warn('[Hayyiz] تعذر إرسال الإشعار عبر Service Worker:', error);
        }

        // Browser fallback for implementations that expose Notification but not SW notifications.
        try {
            if (typeof Notification === 'function') {
                new Notification(title, options);
                return { ok: true, via: 'notification-api' };
            }
        } catch (error) {
            console.warn('[Hayyiz] تعذر إرسال إشعار النظام:', error);
        }

        return { ok: false, reason: 'delivery' };
    }

    function readNotificationHistory() {
        try {
            const value = JSON.parse(hayyizStorage.getItem(NOTIFICATION_HISTORY_KEY) || '[]');
            return Array.isArray(value) ? value.filter(item => typeof item === 'string').slice(-80) : [];
        } catch (error) {
            return [];
        }
    }

    async function notifyCompletedSession(payload, mode) {
        if (!payload || !payload.sessionId) return false;

        // A successfully scheduled server push is the source of truth for
        // this session. Avoid issuing a second local notification when the
        // timer also completes while the page is still active.
        if (pushDeviceStorage.getItem(PUSH_ACTIVE_SESSION_KEY) === String(payload.sessionId) + ':' + mode) {
            setNotificationStatus('إشعار انتهاء المؤقت مجدول من الخادم.', false);
            return true;
        }

        const notificationId = mode + ':' + String(payload.sessionId);
        const history = readNotificationHistory();
        if (history.includes(notificationId)) return false;

        // Claim synchronously before awaiting the browser, preventing duplicate tabs from alerting twice.
        history.push(notificationId);
        hayyizStorage.setItem(NOTIFICATION_HISTORY_KEY, JSON.stringify(history.slice(-80)));

        const isBreak = mode === 'break';
        const title = isBreak ? 'حيز — انتهت الاستراحة' : 'حيز — انتهى وقت التركيز';
        const body = isBreak
            ? `انتهت الاستراحة ( ${payload.breakMin || 5} دقائق ). حان وقت العودة إلى التركيز.`
            : (payload.isLongBreak
                ? `أكملت 4 جلسات تركيز. خذ استراحة طويلة (${payload.breakMin} دقائق).`
                : `أحسنت! أتممت جلسة التركيز (${payload.workMinJustDone} دقيقة). خذ استراحة (${payload.breakMin} دقائق).`);

        const result = await showNotification(title, body, {
            tag: 'hayyiz-pomodoro-' + mode + '-' + String(payload.sessionId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80),
            renotify: false
        });

        if (!result.ok) {
            const current = readNotificationHistory().filter(item => item !== notificationId);
            hayyizStorage.setItem(NOTIFICATION_HISTORY_KEY, JSON.stringify(current.slice(-80)));
            setNotificationStatus('تعذر إرسال إشعار انتهاء المؤقت. تحقق من إذن الإشعارات وإعدادات النظام.', true);
            return false;
        }
        return true;
    }

    // ========== State Machine Persistence & Load ==========
    function ensureTodayStats() {
        const today = typeof getTodayLocal === 'function' ? getTodayLocal() : new Date().toISOString().slice(0, 10);
        const lastDay = hayyizStorage.getItem('hayyiz-sessions-day');
        if (lastDay !== today) {
            hayyizStorage.setItem('hayyiz-sessions-today', '0');
            hayyizStorage.setItem('hayyiz-focus-minutes-today', '0');
            hayyizStorage.setItem('hayyiz-sessions-day', today);
        }
    }

    function saveState() {
        if (typeof hayyizEnsureTodayStats === 'function') hayyizEnsureTodayStats();
        else ensureTodayStats();

        const payload = {
            mode: state.mode,
            status: state.status,
            endTime: state.endTime,
            remainingSeconds: state.remainingSeconds,
            totalDuration: state.totalDuration,
            sessionInCycle: state.sessionInCycle,
            sessionId: state.sessionId,
            startedAt: state.startedAt,
            workMinutes: workInput ? workInput.value : '25',
            breakMinutes: breakInput ? breakInput.value : '5',
            longBreakMinutes: longBreakInput ? longBreakInput.value : '15',
            context: state.context,
            lastUpdated: Date.now()
        };

        if (typeof hayyizSaveFocusState === 'function') {
            if (hayyizSaveFocusState(payload) === false) return;
        } else {
            hayyizStorage.setItem('hayyiz-pomodoro-state', JSON.stringify(payload));
        }
        hayyizStorage.setItem('hayyiz-session-in-cycle', String(state.sessionInCycle));
    }

    function clearSessionParameter() {
        if (sessionParam && window.history && typeof window.history.replaceState === 'function') {
            const url = new URL(window.location.href);
            url.searchParams.delete('sessionMinutes');
            window.history.replaceState(null, '', url);
        }
    }

    function loadState() {
        if (typeof hayyizEnsureTodayStats === 'function') hayyizEnsureTodayStats();
        else ensureTodayStats();
        loadPreferences();

        const requestedContext = Object.assign({}, state.context);
        let restored = typeof hayyizReconcilePomodoroState === 'function' ? hayyizReconcilePomodoroState() : null;

        if (!restored) {
            resetTimerToCurrentMode();
            clearSessionParameter();
            return;
        }

        state.mode = restored.mode || 'focus';
        state.status = restored.status || 'idle';
        state.totalDuration = restored.totalDuration || (state.mode === 'focus' ? parseInt(workInput?.value || '25', 10) * 60 : 5 * 60);
        state.remainingSeconds = typeof restored.remainingSeconds === 'number' ? restored.remainingSeconds : state.totalDuration;
        state.endTime = restored.endTime || null;
        state.sessionInCycle = typeof restored.sessionInCycle === 'number' ? restored.sessionInCycle : 0;
        state.sessionId = restored.sessionId || null;
        state.startedAt = restored.startedAt || null;
        if (restored.context) state.context = restored.context;

        if (plannedSessionMinutes && state.status === 'idle' && !restored.pendingCompletionModal && !restored.pendingNextMode) {
            state.context = requestedContext;
            state.mode = 'focus';
            resetTimerToCurrentMode();
            updateContextUI();
        }
        clearSessionParameter();

        // عرض نافذة الاكتمال إذا حُسب الانتهاء أثناء عدم التواجد بالصفحة
        if (restored.pendingCompletionModal) {
            plannedSessionMinutes = null;
            const p = restored.pendingCompletionModal;
            playNotificationSound();
            notifyCompletedSession(p, 'focus');
            announceSR('انتهت جلسة التركيز بنجاح');

            if (restored.pendingNextMode) {
                state.mode = restored.pendingNextMode;
                restored.mode = restored.pendingNextMode;
            }
            resetTimerToCurrentMode();

            showCompletionModal(p.workMinJustDone, p.isLongBreak, p.breakMin);

            // مسح الـ modal من الحالة لتجنب التكرار عند تحديث الصفحة
            delete restored.pendingCompletionModal;
            delete restored.pendingNextMode;
            saveState();
            return;
        }

        if (restored.pendingNextMode) {
            plannedSessionMinutes = null;
            if (restored.pendingBreakNotification) {
                notifyCompletedSession(restored.pendingBreakNotification, 'break');
                announceSR('انتهت الاستراحة، حان وقت العودة إلى التركيز');
                delete restored.pendingBreakNotification;
            }
            if (state.mode !== restored.pendingNextMode) {
                state.mode = restored.pendingNextMode;
                restored.mode = restored.pendingNextMode;
            }
            resetTimerToCurrentMode();
            delete restored.pendingNextMode;
            saveState();
            return;
        }

        if (state.status === 'running' && state.endTime) {
            resumeTimerInterval();
            scheduleBackgroundNotification();
        } else {
            updateUI();
        }
    }

    // ========== Timer Core & UI Renderer ==========
    function resetTimerToCurrentMode() {
        clearInterval(timerInterval);
        state.status = 'idle';
        state.endTime = null;
        state.sessionId = null;
        state.startedAt = null;

        let mins = 25;
        if (state.mode === 'focus') {
            mins = parseInt(workInput?.value || '25', 10) || 25;
            if (plannedSessionMinutes) mins = Math.min(mins, plannedSessionMinutes);
        } else if (state.mode === 'longBreak') {
            mins = parseInt(longBreakInput?.value || '15', 10) || 15;
        } else {
            mins = parseInt(breakInput?.value || '5', 10) || 5;
        }

        state.totalDuration = mins * 60;
        state.remainingSeconds = state.totalDuration;

        updateUI();
        saveState();
    }

    function startTimer() {
        if (state.status === 'running') return;
        const isResume = state.status === 'paused' && !!state.sessionId;

        let rem = state.remainingSeconds;
        if (rem <= 0) rem = state.totalDuration;

        if (state.status !== 'paused' || !state.sessionId) {
            state.sessionId = 's_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
            state.startedAt = new Date().toISOString();
        }
        state.endTime = Date.now() + rem * 1000;
        state.status = 'running';

        announceSR('بدأت جلسة ' + (state.mode === 'focus' ? 'التركيز' : 'الراحة'));

        resumeTimerInterval();
        saveState();
        if (!isResume) window.dispatchEvent(new Event('hayyiz:pomodoro-started'));
        // Web Push is scheduled server-side; it does not depend on this page
        // remaining alive after the timer starts.
        scheduleBackgroundNotification();
    }

    function pauseTimer() {
        if (state.status !== 'running') return;

        cancelBackgroundNotification(state.sessionId);
        clearInterval(timerInterval);
        state.status = 'paused';

        if (state.endTime) {
            state.remainingSeconds = Math.max(0, Math.round((state.endTime - Date.now()) / 1000));
            state.endTime = null;
        }

        announceSR('تم إيقاف المؤقت موقتاً');
        updateUI();
        saveState();
    }

    function resetTimer() {
        cancelBackgroundNotification(state.sessionId);
        resetTimerToCurrentMode();
        announceSR('تمت إعادة ضبط المؤقت');
    }

    function resumeTimerInterval() {
        clearInterval(timerInterval);
        timerInterval = setInterval(tick, 250);
        updateUI();
    }

    let retryFocusSaveAt = 0;
    function tick() {
        if (state.status !== 'running' || !state.endTime || Date.now() < retryFocusSaveAt) return;

        // إجراء مطابقة الحالة من مصدر الحقيقة
        const reconciled = typeof hayyizReconcilePomodoroState === 'function' ? hayyizReconcilePomodoroState() : null;
        if (!reconciled && typeof hayyizReconcilePomodoroState === 'function') {
            const message = 'تعذر حفظ جلسة التركيز. ستتم إعادة المحاولة تلقائيًا؛ أبقِ الصفحة مفتوحة ووفّر مساحة على الجهاز.';
            const error = document.getElementById('timer-save-error');
            if (error) { error.textContent = message; error.hidden = false; }
            announceSR(message);
            retryFocusSaveAt = Date.now() + 5000;
            return;
        }

        retryFocusSaveAt = 0;
        const saveError = document.getElementById('timer-save-error');
        if (saveError) saveError.hidden = true;

        if (reconciled && (reconciled.status === 'completed' || reconciled.status === 'idle')) {
            clearInterval(timerInterval);
            state = Object.assign(state, reconciled);
            plannedSessionMinutes = null;
            if (reconciled.pendingNextMode) {
                state.mode = reconciled.pendingNextMode;
                reconciled.mode = reconciled.pendingNextMode;
            }
            resetTimerToCurrentMode();

            if (reconciled.pendingCompletionModal) {
                const p = reconciled.pendingCompletionModal;
                playNotificationSound();
                notifyCompletedSession(p, 'focus');
                announceSR('انتهت جلسة التركيز بنجاح');
                window.dispatchEvent(new Event('hayyiz:focus-completed'));
                showCompletionModal(p.workMinJustDone, p.isLongBreak, p.breakMin);

                delete reconciled.pendingCompletionModal;
                delete reconciled.pendingNextMode;
            } else if (reconciled.pendingBreakNotification) {
                notifyCompletedSession(reconciled.pendingBreakNotification, 'break');
                announceSR('انتهت الاستراحة، حان وقت العودة إلى التركيز');
                delete reconciled.pendingBreakNotification;
                delete reconciled.pendingNextMode;
            }
            saveState();
            return;
        }

        if (reconciled) state = Object.assign(state, reconciled);
        state.remainingSeconds = Math.max(0, Math.round((state.endTime - Date.now()) / 1000));
        updateUI();
        // endTime is already persisted; a render tick must not overwrite a
        // newer completion from another document with its running snapshot.
    }

    // ========== Inline Duration Editing ==========
    let isInlineEditing = false;

    function startInlineEdit() {
        if (state.status !== 'idle' || isInlineEditing || !timerDisplay) return;

        isInlineEditing = true;
        let currentMins = Math.floor(state.remainingSeconds / 60);
        if (state.mode === 'focus') {
            currentMins = parseInt(workInput?.value || '25', 10) || 25;
        } else if (state.mode === 'longBreak') {
            currentMins = parseInt(longBreakInput?.value || '15', 10) || 15;
        } else {
            currentMins = parseInt(breakInput?.value || '5', 10) || 5;
        }

        const input = document.createElement('input');
        input.type = 'number';
        input.className = 'timer-inline-input';
        input.value = currentMins;
        input.min = '1';
        input.max = state.mode === 'focus' ? '180' : '60';

        timerDisplay.innerHTML = '';
        timerDisplay.appendChild(input);
        input.focus();
        input.select();

        let finished = false;

        function commitEdit() {
            if (finished) return;
            finished = true;
            isInlineEditing = false;

            const val = parseInt(input.value, 10);
            const maxVal = state.mode === 'focus' ? 180 : 60;

            if (!isNaN(val) && val >= 1 && val <= maxVal) {
                if (state.mode === 'focus') {
                    if (workInput) workInput.value = val;
                } else if (state.mode === 'longBreak') {
                    if (longBreakInput) longBreakInput.value = val;
                } else {
                    if (breakInput) breakInput.value = val;
                }
                savePreferences();
                resetTimerToCurrentMode();
                updateContextUI();
            } else {
                updateUI();
            }
        }

        function cancelEdit() {
            if (finished) return;
            finished = true;
            isInlineEditing = false;
            updateUI();
        }

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                commitEdit();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                cancelEdit();
            }
        });

        input.addEventListener('blur', () => {
            commitEdit();
        });
    }

    if (timerDisplay) {
        timerDisplay.addEventListener('dblclick', (e) => {
            e.preventDefault();
            startInlineEdit();
        });

        let touchTimer = null;
        timerDisplay.addEventListener('touchend', (e) => {
            if (state.status !== 'idle') return;
            if (touchTimer) {
                clearTimeout(touchTimer);
                touchTimer = null;
                e.preventDefault();
                startInlineEdit();
            } else {
                touchTimer = setTimeout(() => {
                    touchTimer = null;
                }, 300);
            }
        });
    }

    function updateUI() {
        if (isInlineEditing) return;

        const remaining = state.remainingSeconds;
        const min = Math.floor(remaining / 60);
        const sec = remaining % 60;
        const formatted = `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;

        if (timerDisplay) {
            timerDisplay.textContent = formatted;
        }

        // Update page title during active timer
        if (state.status === 'running') {
            document.title = `(${formatted}) حيز — ${state.mode === 'focus' ? 'تركيز' : 'راحة'}`;
        } else {
            document.title = 'مؤقت بومودورو للمذاكرة أونلاين | حيز';
        }

        if (progressBar) {
            const pct = state.totalDuration > 0 ? (remaining / state.totalDuration) * 100 : 0;
            progressBar.style.width = `${Math.max(0, Math.min(100, pct))}%`;
        }

        // Button states
        if (startBtn) {
            if (state.status === 'running') {
                startBtn.innerHTML = '<i class="fa-solid fa-play"></i> يعمل...';
                startBtn.disabled = true;
            } else if (state.status === 'paused') {
                startBtn.innerHTML = '<i class="fa-solid fa-play"></i> استئناف';
                startBtn.disabled = false;
            } else {
                startBtn.innerHTML = '<i class="fa-solid fa-play"></i> تشغيل';
                startBtn.disabled = false;
            }
        }

        if (pauseBtn) {
            pauseBtn.disabled = (state.status !== 'running');
        }

        // Mode tabs active state
        if (modeWork && modeBreak) {
            if (state.mode === 'focus') {
                modeWork.classList.add('active');
                modeBreak.classList.remove('active');
            } else {
                modeBreak.classList.add('active');
                modeWork.classList.remove('active');
            }
        }

        // Completed sessions & Stats
        const totalCompleted = parseInt(hayyizStorage.getItem('hayyiz-sessions') || '0', 10);
        if (sessionsCount) sessionsCount.textContent = totalCompleted;

        updateStatsAndInsightsUI();
    }

    function updateStatsAndInsightsUI() {
        const todayMinutes = parseInt(hayyizStorage.getItem('hayyiz-focus-minutes-today') || '0', 10);
        const todaySessions = parseInt(hayyizStorage.getItem('hayyiz-sessions-today') || '0', 10);

        const todayMinEl = document.getElementById('focus-minutes-today');
        const todaySessEl = document.getElementById('focus-sessions-today');

        if (todayMinEl) todayMinEl.textContent = todayMinutes + ' دقيقة';
        if (todaySessEl) todaySessEl.textContent = todaySessions;

        // Daily Goal Progress
        const dailyGoal = typeof hayyizGetDailyGoal === 'function' ? hayyizGetDailyGoal() : null;
        if (dailyGoalProgressEl && dailyGoalTextEl) {
            const capacity = typeof hayyizGetDayCapacity === 'function' ? hayyizGetDayCapacity(getTodayLocal()) : null;
            const goalTargetMin = capacity ? capacity.remainingMinutes + capacity.focusedMinutes : 120; // Default daily focus target 120 mins
            const pct = Math.min(100, Math.round((todayMinutes / Math.max(1, goalTargetMin)) * 100));
            dailyGoalProgressEl.style.width = pct + '%';
            dailyGoalTextEl.textContent = `هدف اليوم: ${todayMinutes}/${goalTargetMin} دقيقة (${pct}%)`;
        }

        // Streak
        if (streakBadgeEl) {
            const streak = typeof hayyizCalculateStreak === 'function' ? hayyizCalculateStreak() : 0;
            streakBadgeEl.textContent = streak > 0 ? `${streak} أيام استمرارية 🔥` : 'ابدأ سلسلة الاستمرارية اليوم!';
        }
    }

    // ========== Completion & Workflow Flow ==========
    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    // Interactive Completion Modal (Student OS Decision Modal)
    function showCompletionModal(workMinJustDone, isLongBreak, breakMin) {
        // Show decision modal only for Student OS contexts (tasks or events)
        if (!state.context || state.context.type === 'free') return;

        document.querySelector('.session-end-overlay')?.remove();

        const overlay = document.createElement('div');
        overlay.className = 'session-end-overlay task-modal-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');

        const modal = document.createElement('div');
        modal.className = 'task-modal';

        const h3 = document.createElement('h3');
        h3.innerHTML = '🎉 انتهت جلسة التركيز';
        modal.appendChild(h3);

        const summaryP = document.createElement('p');
        summaryP.style.color = 'var(--text-muted)';
        summaryP.style.fontSize = '0.95rem';
        summaryP.textContent = `أنجزت ${workMinJustDone} دقيقة تركيز حقيقي · ${state.context.title}`;
        modal.appendChild(summaryP);

        const actions = document.createElement('div');
        actions.className = 'modal-actions';
        actions.style.flexDirection = 'column';
        actions.style.gap = '0.5rem';

        function closeModal() {
            overlay.remove();
        }

        // 1. المهمة مكتملة (أنشط عند ربط الجلسة بمهمة)
        if (state.context.type === 'task' && state.context.id) {
            const completeTaskBtn = document.createElement('button');
            completeTaskBtn.type = 'button';
            completeTaskBtn.className = 'btn btn-primary';
            completeTaskBtn.innerHTML = '<i class="fa-solid fa-check"></i> المهمة مكتملة';
            completeTaskBtn.addEventListener('click', async () => {
                completeTaskBtn.disabled = true;
                try {
                    const completed = await hayyizCompleteTask(state.context.id, state.context.title);
                    if (!completed) throw new Error('المهمة لم تعد موجودة.');
                    if (typeof hayyizReevaluateMultiDayPlan === 'function') hayyizReevaluateMultiDayPlan();
                    closeModal();
                    updateContextUI();
                } catch (error) {
                    completeTaskBtn.disabled = false;
                    summaryP.textContent = error.message || 'تعذر حفظ إكمال المهمة؛ حاول عند عودة الاتصال.';
                }
            });
            actions.appendChild(completeTaskBtn);
        }

        if (state.context.type === 'task' && state.context.id) {
            const more = document.createElement('button');
            more.type = 'button'; more.className = 'btn btn-outline';
            more.textContent = 'أحتاج وقتًا إضافيًا · أضف 25 دقيقة للتقدير';
            more.addEventListener('click', () => {
                if (typeof hayyizExtendTaskEstimate === 'function' && hayyizExtendTaskEstimate(state.context.id, 25)) {
                    summaryP.textContent = 'أُضيفت 25 دقيقة للتقدير وأُعيد توزيع المتبقي. خذ استراحتك ثم استكمل المهمة.';
                    more.disabled = true;
                    updateContextUI();
                }
            });
            actions.appendChild(more);
        }

        // 2. المهمة التالية
        try {
            if (typeof hayyizRecommendNext === 'function') {
                const rec = hayyizRecommendNext(5);
                const nextRecTask = rec && rec.ranked ? rec.ranked.find(r => r.task && r.task.id !== state.context.id)?.task : null;
                if (nextRecTask) {
                    const nextBtn = document.createElement('button');
                    nextBtn.type = 'button';
                    nextBtn.className = 'btn btn-outline';
                    const truncatedText = nextRecTask.text.length > 25 ? nextRecTask.text.slice(0, 25) + '…' : nextRecTask.text;
                    nextBtn.innerHTML = `<i class="fa-solid fa-forward"></i> المهمة التالية: ${escapeHtml(truncatedText)}`;
                    nextBtn.addEventListener('click', () => {
                        if (hayyizLaunchPlannedTask(nextRecTask.id)) closeModal();
                        else {
                            nextBtn.remove();
                            summaryP.textContent = 'تغيّرت خطة اليوم أو انتهى وقتها المتاح. راجع خطة يومك قبل جلسة جديدة.';
                        }
                    });
                    actions.appendChild(nextBtn);
                }
            }
        } catch (e) {}

        // 3. استراحة
        const breakBtn = document.createElement('button');
        breakBtn.type = 'button';
        breakBtn.className = 'btn btn-outline';
        breakBtn.innerHTML = `<i class="fa-solid fa-coffee"></i> استراحة (${breakMin} دقيقة)`;
        breakBtn.addEventListener('click', () => {
            closeModal();
            startTimer();
        });
        actions.appendChild(breakBtn);

        // 4. تسجيل ملاحظة
        const noteBtn = document.createElement('button');
        noteBtn.type = 'button';
        noteBtn.className = 'btn btn-outline';
        noteBtn.innerHTML = '<i class="fa-solid fa-note-sticky"></i> تسجيل ملاحظة';
        noteBtn.addEventListener('click', () => {
            closeModal();
            let noteUrl = 'notes.html?title=' + encodeURIComponent(state.context.title);
            if (state.context.type === 'task' && state.context.id) {
                noteUrl += '&taskId=' + encodeURIComponent(state.context.id);
            }
            window.location.href = noteUrl;
        });
        actions.appendChild(noteBtn);

        // Dismiss / Close
        const dismissBtn = document.createElement('button');
        dismissBtn.type = 'button';
        dismissBtn.className = 'btn btn-outline';
        dismissBtn.style.opacity = '0.8';
        dismissBtn.textContent = 'إغلاق';
        dismissBtn.addEventListener('click', closeModal);
        actions.appendChild(dismissBtn);

        modal.appendChild(actions);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModal();
        });
    }

    // ========== Mode Controls ==========
    function switchToWork() {
        pauseTimer();
        state.mode = 'focus';
        resetTimerToCurrentMode();
        updateContextUI();
    }

    function switchToBreak() {
        pauseTimer();
        state.mode = 'break';
        resetTimerToCurrentMode();
    }

    // ========== Event Listeners ==========
    if (startBtn) startBtn.addEventListener('click', () => {
        if (state.status === 'running') return;
        startTimer();
    });

    if (pauseBtn) pauseBtn.addEventListener('click', pauseTimer);
    if (resetBtn) resetBtn.addEventListener('click', resetTimer);

    if (modeWork) modeWork.addEventListener('click', switchToWork);
    if (modeBreak) modeBreak.addEventListener('click', switchToBreak);

    // Document Visibility & Unload Handlers
    window.addEventListener('beforeunload', (e) => {
        saveState();
        if (state.status === 'running') {
            e.preventDefault();
            e.returnValue = '';
        }
    });

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            saveState();
        } else {
            loadState();
        }
    });

    // ========== Background Web Push & Notification Permission ==========
    const notifBtn = document.getElementById('enable-notifications-btn');
    const disableNotifBtn = document.getElementById('disable-notifications-btn');

    function updateNotifButton() {
        if (!notifBtn) return;
        const pushEnabled = pushDeviceStorage.getItem(PUSH_ENABLED_KEY) === '1';
        if (disableNotifBtn) disableNotifBtn.hidden = !pushEnabled;
        if (typeof Notification === 'undefined') {
            notifBtn.disabled = true;
            notifBtn.innerHTML = '<i class="fa-solid fa-bell-slash"></i> الإشعارات غير مدعومة';
            setNotificationStatus('هذا المتصفح لا يدعم إشعارات النظام.', true);
            return;
        }

        if (Notification.permission === 'denied') {
            notifBtn.innerHTML = '<i class="fa-solid fa-bell-slash"></i> الإشعارات محظورة';
            notifBtn.disabled = true;
            notifBtn.style.opacity = '0.7';
        } else if (pushDeviceStorage.getItem(PUSH_ENABLED_KEY) === '1') {
            notifBtn.innerHTML = '<i class="fa-solid fa-bell"></i> اختبار إشعار الخلفية';
            notifBtn.disabled = false;
            notifBtn.style.opacity = '1';
        } else {
            notifBtn.innerHTML = '<i class="fa-solid fa-bell"></i> تفعيل إشعارات الخلفية';
            notifBtn.disabled = false;
            notifBtn.style.opacity = '1';
        }
    }

    async function enableBackgroundPushFromUserGesture() {
        if (typeof Notification === 'undefined') {
            throw new Error('هذا المتصفح لا يدعم إشعارات النظام.');
        }

        // iOS only exposes Web Push to a Home Screen web app, not an ordinary tab.
        if (isIOSDevice() && !isStandaloneWebApp()) {
            throw new Error('على iPhone، افتح حيز من أيقونته بعد إضافته إلى الشاشة الرئيسية. Safari المفتوح كعلامة تبويب لا يستقبل Web Push في الخلفية.');
        }
        if (!navigator.serviceWorker || !('PushManager' in window)) {
            throw new Error('هذا المتصفح لا يدعم Web Push. سيعمل التنبيه المحلي فقط أثناء بقاء الصفحة نشطة.');
        }

        // Everything required for subscribe() is preloaded before the tap.
        // Do not await a network request between permission and PushManager.subscribe().
        const registration = preparedPushRegistration;
        if (!registration || !registration.pushManager || !pushPublicKey) {
            throw new Error('خدمة الإشعارات لم تجهز بعد. أعد تحميل صفحة المؤقت ثم جرّب مرة أخرى.');
        }

        const permissionRequest = Notification.permission === 'default'
            ? Notification.requestPermission()
            : Promise.resolve(Notification.permission);
        const permission = await permissionRequest;

        if (permission !== 'granted') {
            throw new Error(permission === 'denied'
                ? 'الإشعارات محظورة لهذا التطبيق. اسمح بها من إعدادات إشعارات iPhone.'
                : 'لم تمنح الإذن لإرسال الإشعارات.');
        }

        // This is the first asynchronous Push API operation after permission.
        const subscription = preparedPushSubscription || await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: decodeVapidPublicKey(pushPublicKey)
        });
        preparedPushSubscription = subscription;

        await registerBackgroundPush(subscription);
        const testResult = await callPushApi({
            action: 'test',
            deviceToken: getPushDeviceToken()
        });
        if (!testResult.accepted) {
            throw new Error('تم تسجيل الجهاز لكن خدمة الإرسال لم تؤكد الاختبار.');
        }
        pushDeviceStorage.setItem(PUSH_ENABLED_KEY, '1');
        await scheduleBackgroundNotification();
        setNotificationStatus('تم إرسال اختبار Web Push عبر الخادم. تحقق من شاشة القفل ومركز الإشعارات.', false);
    }

    async function handlePushUnauthorized(error) {
        if (error?.status !== 401) return false;
        try {
            await disableBackgroundPush();
        } catch (cleanupError) {
            console.warn('[Hayyiz] تعذر تنظيف اشتراك الإشعارات بعد انتهاء الجلسة:', cleanupError);
            pushDeviceStorage.removeItem(PUSH_ENABLED_KEY);
            pushDeviceStorage.removeItem(PUSH_ACTIVE_SESSION_KEY);
            pushDeviceStorage.removeItem(PUSH_DEVICE_TOKEN_KEY);
            preparedPushSubscription = null;
            updateNotifButton();
        }
        setNotificationStatus('أعد تفعيل الإشعارات', true);
        return true;
    }

    async function disableBackgroundPush() {
        const token = pushDeviceStorage.getItem(PUSH_DEVICE_TOKEN_KEY);
        if (token) {
            // Delete server-side endpoint, encryption material and pending job payloads first.
            await enqueuePushMutation({ action: 'unsubscribe', deviceToken: token });
        }
        try {
            const registration = preparedPushRegistration ||
                (navigator.serviceWorker ? await navigator.serviceWorker.ready : null);
            const subscription = registration?.pushManager
                ? await registration.pushManager.getSubscription()
                : null;
            if (subscription) await subscription.unsubscribe();
        } catch (error) {
            // The server record is already gone; local browser revocation is best-effort.
            console.warn('[Hayyiz] تعذر إلغاء اشتراك المتصفح محليًا:', error);
        }
        pushDeviceStorage.removeItem(PUSH_ENABLED_KEY);
        pushDeviceStorage.removeItem(PUSH_ACTIVE_SESSION_KEY);
        pushDeviceStorage.removeItem(PUSH_DEVICE_TOKEN_KEY);
        preparedPushSubscription = null;
        setNotificationStatus('أُوقف Web Push وحُذف اشتراك هذا الجهاز من خادم حيز.', false);
        updateNotifButton();
    }

    if (disableNotifBtn) {
        disableNotifBtn.addEventListener('click', async () => {
            disableNotifBtn.disabled = true;
            setNotificationStatus('جارٍ حذف اشتراك الإشعارات من الخادم…', false);
            try {
                await disableBackgroundPush();
            } catch (error) {
                console.warn('[Hayyiz] تعذر إلغاء Web Push:', error);
                setNotificationStatus(error?.message || 'تعذر حذف اشتراك الإشعارات. حاول مجددًا.', true);
            } finally {
                disableNotifBtn.disabled = false;
            }
        });
    }

    if (notifBtn) {
        notifBtn.addEventListener('click', async () => {
            notifBtn.disabled = true;
            setNotificationStatus('جارٍ تفعيل إشعارات الخلفية والتحقق من وصولها…', false);

            try {
                await enableBackgroundPushFromUserGesture();
            } catch (error) {
                if (await handlePushUnauthorized(error)) return;
                console.warn('[Hayyiz] فشل تفعيل Web Push:', error);
                const message = error && error.message ? error.message : 'تعذر تفعيل إشعارات الخلفية.';
                setNotificationStatus(message, true);

                // Keep the in-app/system foreground notification as a fallback.
                if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                    const result = await showNotification(
                        'حيز — اختبار التنبيه المحلي',
                        'هذا تنبيه محلي. لإشعارات الخلفية على iPhone افتح نسخة حيز المثبتة من الشاشة الرئيسية.',
                        { tag: 'hayyiz-local-notification-test-' + Date.now(), renotify: true }
                    );
                    if (result.ok && !isIOSDevice()) {
                        setNotificationStatus(message + ' تم إرسال تنبيه محلي بديل، لكنه لا يثبت عمل الخلفية.', true);
                    }
                }
            } finally {
                notifBtn.disabled = false;
                updateNotifButton();
            }
        });

        updateNotifButton();
        window.addEventListener('focus', updateNotifButton);
    }

    // Prepare Push API configuration before the user taps Enable. The VAPID
    // public key is public; the private key and dispatcher token stay in Vault.
    window.addEventListener('load', () => {
        if (!navigator.serviceWorker || !('PushManager' in window)) return;
        pushRegistrationPromise = navigator.serviceWorker.ready;
        preparePushRuntime().catch(error => {
            console.warn('[Hayyiz] تعذر تهيئة Web Push:', error);
            setNotificationStatus('خدمة الإشعارات الخلفية غير متاحة حاليًا. أعد تحميل الصفحة بعد نشر تحديث الخدمة.', true);
        });
    });

    // ========== Initialization ==========
    initContextFromParamsAndStorage();
    loadState();

    if (typeof global !== 'undefined') {
        global.initContextFromParamsAndStorage = initContextFromParamsAndStorage;
        global.getState = () => state;
        global.setState = (newState) => { state = Object.assign(state, newState); };
    }

    if (typeof hayyizRegisterSyncCallback === 'function') {
        hayyizRegisterSyncCallback('pomodoro-prefs', (prefs) => {
            if (prefs && typeof prefs === 'object') {
                if (workInput && prefs.work) workInput.value = prefs.work;
                if (breakInput && prefs.break) breakInput.value = prefs.break;
                if (longBreakInput && prefs.long) longBreakInput.value = prefs.long;
                if (state.status === 'idle') {
                    resetTimerToCurrentMode();
                }
            }
        });
    }

    if (typeof hayyizSyncTool === 'function') {
        hayyizSyncTool('pomodoro-prefs');
    }
    if (typeof initAuthListener === 'function') {
        initAuthListener();
    }
});

if (typeof module !== 'undefined' && module.exports) {
    try {
        module.exports = {
            initContextFromParamsAndStorage: typeof initContextFromParamsAndStorage !== 'undefined' ? initContextFromParamsAndStorage : null
        };
    } catch (e) {}
}
