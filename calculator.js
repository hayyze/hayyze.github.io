var hayyizStorage = (typeof window !== 'undefined' && window.hayyizStorage) || (typeof localStorage !== 'undefined' ? localStorage : undefined);
/**
 * تقويم الطالب وخطة المواعيد الدراسية — Hayyiz Student Calendar & Timeline
 * إدارة العمر، والخط الزمني التفاعلي للاختبارات والمواعيد والواجبات
 */

(function () {
    'use strict';

    const STORAGE_KEY_BIRTHDATE = 'hayyiz-birthdate';
    const STORAGE_KEY_EXAMS = 'hayyiz-student-exams';
    const STORAGE_KEY_EVENTS = 'hayyiz-custom-events';

    let countdownInterval = null;
    let currentFilter = 'all';
    let showPastEvents = false;
    let activePlanConfig = null;

    document.addEventListener('DOMContentLoaded', initCalculator);

    function initCalculator() {
        bindBirthdateControls();
        bindEventFormControls();
        bindToolbarControls();
        bindResetButton();

        loadSavedBirthdate();
        renderStudentTimeline();

        // مؤقت واحد مركزي لتحديث العدادات التنازلية
        if (countdownInterval) clearInterval(countdownInterval);
        countdownInterval = setInterval(() => {
            if (!document.hidden) {
                renderStudentTimeline();
            }
        }, 30000);

        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                renderStudentTimeline();
            }
        });

        if (typeof hayyizRegisterSyncCallback === 'function') {
            hayyizRegisterSyncCallback('student-exams', () => renderStudentTimeline());
            hayyizRegisterSyncCallback('custom-events', () => renderStudentTimeline());
            hayyizRegisterSyncCallback('planning-preferences', refreshActiveStudyPlan);
            hayyizRegisterSyncCallback('birthdate', () => {
                loadSavedBirthdate();
                renderStudentTimeline();
            });
        }

        if (typeof hayyizSyncTool === 'function') {
            hayyizSyncTool('student-exams');
            hayyizSyncTool('custom-events');
            hayyizSyncTool('birthdate');
        }
        if (typeof initAuthListener === 'function') {
            initAuthListener();
        }

        window.addEventListener('hayyiz:planning-changed', refreshActiveStudyPlan);
        // قراءة المعاملات من الرابط للفتح المباشر لخطة عدة أيام
        try {
            const urlParams = new URLSearchParams(window.location.search);
            const planTargetId = urlParams.get('planTargetId');
            const targetDate = urlParams.get('targetDate');
            const subjectId = urlParams.get('subjectId');
            if (planTargetId) {
                showMultiDayPlanUI({
                    targetId: planTargetId,
                    targetDate: targetDate || '',
                    subjectId: subjectId || null
                });
            }
        } catch (e) {}
    }

    /* =========================================================
     * 1. معلومات العمر والهيرو بار (Hero Status Dashboard)
     * ========================================================= */

    function bindBirthdateControls() {
        const toggleBtn = document.getElementById('toggle-birthdate-form-btn');
        const formWrapper = document.getElementById('birthdate-form-wrapper');
        const birthInput = document.getElementById('birthdate-input');
        const saveBtn = document.getElementById('save-birthdate-btn');
        const cancelBtn = document.getElementById('cancel-birthdate-btn');

        if (toggleBtn && formWrapper) {
            toggleBtn.addEventListener('click', () => {
                const isHidden = formWrapper.style.display === 'none';
                formWrapper.style.display = isHidden ? 'block' : 'none';
                toggleBtn.setAttribute('aria-expanded', isHidden ? 'true' : 'false');
                if (isHidden && birthInput) birthInput.focus();
            });
        }

        if (saveBtn && birthInput) {
            saveBtn.addEventListener('click', () => {
                const dateVal = birthInput.value;
                if (!dateVal) {
                    showBirthdateError('الرجاء اختيار تاريخ ميلاد صحيح.');
                    return;
                }
                const birthObj = new Date(dateVal + 'T00:00:00');
                const todayMidnight = new Date();
                todayMidnight.setHours(0, 0, 0, 0);

                if (isNaN(birthObj.getTime()) || birthObj > todayMidnight) {
                    showBirthdateError('تاريخ الميلاد يجب أن يكون في الماضي.');
                    return;
                }

                showBirthdateError('');
                const nowMs = Date.now();
                hayyizStorage.setItem(STORAGE_KEY_BIRTHDATE, dateVal);
                hayyizStorage.setItem('hayyiz-birthdate-updated', String(nowMs));
                if (typeof hayyizUploadItem === 'function') {
                    hayyizUploadItem('birthdate', 'birthdate', dateVal);
                }
                if (formWrapper) formWrapper.style.display = 'none';
                if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
                updateHeroDashboard();
            });
        }

        if (cancelBtn && formWrapper) {
            cancelBtn.addEventListener('click', () => {
                showBirthdateError('');
                formWrapper.style.display = 'none';
                if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
            });
        }
    }

    function showBirthdateError(msg) {
        const errEl = document.getElementById('birthdate-error');
        if (!errEl) return;
        if (msg) {
            errEl.textContent = msg;
            errEl.style.display = 'block';
        } else {
            errEl.textContent = '';
            errEl.style.display = 'none';
        }
    }

    function loadSavedBirthdate() {
        const saved = hayyizStorage.getItem(STORAGE_KEY_BIRTHDATE);
        const birthInput = document.getElementById('birthdate-input');
        const btnLbl = document.getElementById('birthdate-btn-lbl');
        if (saved && birthInput) {
            birthInput.value = saved;
            if (btnLbl) btnLbl.textContent = 'تعديل تاريخ الميلاد';
        }
    }

    function updateHeroDashboard() {
        const birthdate = hayyizStorage.getItem(STORAGE_KEY_BIRTHDATE);
        const heroAgeVal = document.getElementById('hero-age-val');
        const heroAgeSub = document.getElementById('hero-age-sub');
        const heroNearestVal = document.getElementById('hero-nearest-val');
        const heroNearestSub = document.getElementById('hero-nearest-sub');
        const heroCountdownVal = document.getElementById('hero-countdown-val');
        const heroCountdownSub = document.getElementById('hero-countdown-sub');
        const heroWeekVal = document.getElementById('hero-week-val');
        const hero18Sub = document.getElementById('hero-18-sub');
        const btnLbl = document.getElementById('birthdate-btn-lbl');

        if (birthdate) {
            if (btnLbl) btnLbl.textContent = 'تعديل تاريخ الميلاد';
            const birthObj = new Date(birthdate + 'T00:00:00');
            const nowObj = new Date();
            const todayMidnight = new Date();
            todayMidnight.setHours(0, 0, 0, 0);

            if (!isNaN(birthObj.getTime()) && birthObj <= todayMidnight) {
                const age = typeof hayyizCalculateExactAge === 'function'
                    ? hayyizCalculateExactAge(birthObj, todayMidnight)
                    : calculateExactAgeFallback(birthObj, todayMidnight);

                if (heroAgeVal) heroAgeVal.textContent = `${age.years} سنة و${age.months} شهر`;
                if (heroAgeSub) heroAgeSub.textContent = `مواليد ${formatDateArabic(birthdate)} (${age.days} يوم)`;

                const status18 = typeof hayyizGet18Status === 'function'
                    ? hayyizGet18Status(birthObj, nowObj)
                    : get18StatusFallback(birthObj, nowObj);

                if (hero18Sub) {
                    if (status18.is18OrOlder) {
                        hero18Sub.textContent = `بلغت 18 سنة في ${status18.date18Str}`;
                    } else {
                        let rem = '';
                        if (status18.years > 0) rem += `${status18.years}س `;
                        if (status18.months > 0) rem += `${status18.months}ش `;
                        if (status18.days > 0 || (!status18.years && !status18.months)) rem += `${status18.days}ي`;
                        hero18Sub.textContent = `باقي على 18: ${rem.trim()} (${status18.date18Str})`;
                    }
                }
            }
        } else {
            if (btnLbl) btnLbl.textContent = 'تحديد تاريخ الميلاد';
            if (heroAgeVal) heroAgeVal.textContent = '--';
            if (heroAgeSub) heroAgeSub.textContent = 'أدخل تاريخ ميلادك';
            if (hero18Sub) hero18Sub.textContent = 'بلوغ 18: --';
        }

        // جلب الملخص التنازلي من common.js
        const calSummary = typeof hayyizGetCalendarSummary === 'function'
            ? hayyizGetCalendarSummary()
            : null;

        if (calSummary && calSummary.nearestEvent) {
            const ev = calSummary.nearestEvent;
            if (heroNearestVal) heroNearestVal.textContent = ev.name;

            const typeMap = { exam: 'اختبار', assignment: 'واجب/مشروع', personal: 'موعد شخصي', custom: 'حدث مخصص' };
            if (heroNearestSub) heroNearestSub.textContent = `${typeMap[ev.type] || 'موعد'} · ${formatDateArabic(ev.date)}`;

            const countdown = calculateContextualCountdown(ev);
            if (heroCountdownVal) heroCountdownVal.textContent = countdown.mainText;
            if (heroCountdownSub) heroCountdownSub.textContent = countdown.subText || 'أقرب استحقاق قادم';
        } else {
            if (heroNearestVal) heroNearestVal.textContent = 'لا توجد مواعيد';
            if (heroNearestSub) heroNearestSub.textContent = 'أضف اختبارك أو موعدك';
            if (heroCountdownVal) heroCountdownVal.textContent = '--';
            if (heroCountdownSub) heroCountdownSub.textContent = 'عَدّ تنازلي آلي';
        }

        if (heroWeekVal && calSummary) {
            heroWeekVal.textContent = `${calSummary.thisWeekCount} أحداث`;
        }
    }

    /* =========================================================
     * 2. أشرطة الأدوات والفلترة والنماذج
     * ========================================================= */

    function setEventFormTriggersExpanded(isExpanded) {
        ['open-add-exam-btn', 'empty-add-event-btn'].forEach(id => {
            const button = document.getElementById(id);
            if (button) button.setAttribute('aria-expanded', String(isExpanded));
        });
    }

    function bindToolbarControls() {
        const openAddBtn = document.getElementById('open-add-exam-btn');
        const emptyAddBtn = document.getElementById('empty-add-event-btn');
        const formCard = document.getElementById('event-form-card');
        const filterBtns = document.querySelectorAll('.filter-tab-btn');
        const togglePastBtn = document.getElementById('toggle-past-events-btn');

        const handleOpenForm = () => {
            resetEventForm();
            if (formCard) {
                formCard.style.display = 'block';
                setEventFormTriggersExpanded(true);
                formCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
                const nameInput = document.getElementById('event-name-input');
                if (nameInput) nameInput.focus();
            }
        };

        if (openAddBtn) openAddBtn.addEventListener('click', handleOpenForm);
        if (emptyAddBtn) emptyAddBtn.addEventListener('click', handleOpenForm);

        filterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                filterBtns.forEach(b => {
                    b.classList.remove('active');
                    b.setAttribute('aria-pressed', 'false');
                    b.style.background = 'transparent';
                    b.style.color = 'var(--text)';
                });
                btn.classList.add('active');
                btn.setAttribute('aria-pressed', 'true');
                btn.style.background = 'var(--primary)';
                btn.style.color = '#ffffff';

                currentFilter = btn.getAttribute('data-filter') || 'all';
                renderStudentTimeline();
            });
        });

        if (togglePastBtn) {
            togglePastBtn.addEventListener('click', () => {
                showPastEvents = !showPastEvents;
                renderStudentTimeline();
            });
        }
    }

    function updateSubjectFieldVisibility(selectedSubjectId) {
        const typeInput = document.getElementById('event-type-input');
        const subjectGroup = document.getElementById('event-subject-group');
        const subjectSelect = document.getElementById('event-subject-input');

        if (!typeInput || !subjectGroup) return;

        const isExam = typeInput.value === 'exam';
        subjectGroup.style.display = isExam ? 'block' : 'none';

        if (isExam && subjectSelect) {
            if (typeof hayyizFillSubjectSelect === 'function') {
                hayyizFillSubjectSelect(subjectSelect, selectedSubjectId || subjectSelect.value || '');
            }
        }
    }

    function bindEventFormControls() {
        const form = document.getElementById('add-event-form');
        const cancelBtn = document.getElementById('cancel-event-form-btn');
        const formCard = document.getElementById('event-form-card');
        const typeInput = document.getElementById('event-type-input');

        if (typeInput) {
            typeInput.addEventListener('change', () => {
                updateSubjectFieldVisibility();
            });
        }

        if (form) {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                saveEventFromForm();
            });
        }

        if (cancelBtn && formCard) {
            cancelBtn.addEventListener('click', () => {
                resetEventForm();
                formCard.style.display = 'none';
                setEventFormTriggersExpanded(false);
            });
        }

        const quickBtns = document.querySelectorAll('.quick-exam-btn');
        quickBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const nameInput = document.getElementById('event-name-input');
                const typeInput = document.getElementById('event-type-input');
                const dateInput = document.getElementById('event-date-input');
                const title = btn.getAttribute('data-title');
                const type = btn.getAttribute('data-type') || 'exam';

                if (nameInput && title) {
                    nameInput.value = title;
                    if (typeInput) typeInput.value = type;
                    if (dateInput && !dateInput.value) {
                        dateInput.value = getTodayLocalStr();
                    }
                    updateSubjectFieldVisibility();
                    if (dateInput) dateInput.focus();
                }
            });
        });
    }

    function resetEventForm() {
        const form = document.getElementById('add-event-form');
        const editIdInput = document.getElementById('event-edit-id');
        const storageKeyInput = document.getElementById('event-storage-key');
        const formTitle = document.getElementById('form-card-title');
        const saveBtnText = document.getElementById('save-btn-text');
        const subjectSelect = document.getElementById('event-subject-input');

        if (form) form.reset();
        if (editIdInput) editIdInput.value = '';
        if (storageKeyInput) storageKeyInput.value = '';
        if (subjectSelect) subjectSelect.value = '';

        if (formTitle) formTitle.innerHTML = '<i class="fa-solid fa-calendar-plus"></i> إضافة موعد جديد إلى خطك الزمني';
        if (saveBtnText) saveBtnText.textContent = 'إضافة إلى الخط الزمني';

        const dateInput = document.getElementById('event-date-input');
        if (dateInput) dateInput.value = getTodayLocalStr();

        updateSubjectFieldVisibility('');
    }

    function editEvent(id, storageKey) {
        if (!id || !storageKey) return;
        const allEvents = typeof hayyizGetAllCalendarEvents === 'function'
            ? hayyizGetAllCalendarEvents()
            : getSavedEventsFallback();

        const target = allEvents.find(e => e.id === id);
        if (!target) return;

        const formCard = document.getElementById('event-form-card');
        const editIdInput = document.getElementById('event-edit-id');
        const storageKeyInput = document.getElementById('event-storage-key');
        const nameInput = document.getElementById('event-name-input');
        const typeInput = document.getElementById('event-type-input');
        const dateInput = document.getElementById('event-date-input');
        const timeInput = document.getElementById('event-time-input');
        const formTitle = document.getElementById('form-card-title');
        const saveBtnText = document.getElementById('save-btn-text');

        if (editIdInput) editIdInput.value = target.id;
        if (storageKeyInput) storageKeyInput.value = target._storageKey || storageKey;
        if (nameInput) nameInput.value = target.name || '';
        if (typeInput) typeInput.value = target.type || 'exam';
        if (dateInput) dateInput.value = target.date || '';
        if (timeInput) timeInput.value = target.time || '';

        if (formTitle) formTitle.innerHTML = '<i class="fa-solid fa-pen-to-square"></i> تعديل الموعد في خطك الزمني';
        if (saveBtnText) saveBtnText.textContent = 'حفظ التغييرات';

        updateSubjectFieldVisibility(target.subjectId || '');

        if (formCard) {
            formCard.style.display = 'block';
            setEventFormTriggersExpanded(true);
            formCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
            if (nameInput) nameInput.focus();
        }
    }

    function saveEventFromForm() {
        const editId = document.getElementById('event-edit-id').value;
        const oldStorageKey = document.getElementById('event-storage-key').value;
        const nameInput = document.getElementById('event-name-input');
        const typeInput = document.getElementById('event-type-input');
        const dateInput = document.getElementById('event-date-input');
        const timeInput = document.getElementById('event-time-input');
        const subjectInput = document.getElementById('event-subject-input');

        if (!nameInput || !dateInput) return;

        const name = nameInput.value.trim();
        const type = typeInput ? typeInput.value : 'exam';
        const date = dateInput.value;
        const time = timeInput ? timeInput.value : '';

        if (!name || !date) return;

        const targetKey = (type === 'exam') ? STORAGE_KEY_EXAMS : STORAGE_KEY_EVENTS;

        let subjectId = null;
        let subjectName = null;
        if (type === 'exam' && subjectInput && subjectInput.value) {
            subjectId = subjectInput.value;
            if (typeof hayyizGetSubjectName === 'function') {
                subjectName = hayyizGetSubjectName(subjectId) || null;
            }
        }

        const nowMs = Date.now();
        const eventObj = {
            id: editId || ((type === 'exam' ? 'ex_' : 'ev_') + nowMs.toString(36) + Math.random().toString(36).slice(2, 6)),
            name,
            type,
            date,
            time,
            subjectId: type === 'exam' ? subjectId : null,
            updated: nowMs
        };
        if (type === 'exam' && subjectName) {
            eventObj.subject = subjectName;
        }

        if (editId) {
            // When moving between lists, commit the destination first. If that fails,
            // the original event remains untouched in its current list.
            if (!saveEventToStorage(eventObj, targetKey)) {
                alert('تعذر حفظ الموعد. لم تُحذف البيانات السابقة؛ حاول مرة أخرى.');
                return;
            }
            if (oldStorageKey && oldStorageKey !== targetKey) {
                deleteEventFromStorage(editId, oldStorageKey);
            }
        } else {
            if (!saveEventToStorage(eventObj, targetKey)) {
                alert('تعذر حفظ الموعد. لم تُحفظ التغييرات؛ تحقق من مساحة التخزين وحاول مرة أخرى.');
                return;
            }
            window.dispatchEvent(new Event('hayyiz:calendar-event-created'));
        }

        const toolName = targetKey === STORAGE_KEY_EXAMS ? 'student-exams' : 'custom-events';
        if (typeof hayyizUploadItem === 'function') {
            hayyizUploadItem(toolName, eventObj.id, eventObj);
        }

        const formCard = document.getElementById('event-form-card');
        if (formCard) formCard.style.display = 'none';
        setEventFormTriggersExpanded(false);
        resetEventForm();
        renderStudentTimeline();
    }

    function saveEventToStorage(eventObj, storageKey) {
        try {
            const raw = hayyizStorage.getItem(storageKey);
            let list = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(list)) return false;

            const idx = list.findIndex(item => item && item.id === eventObj.id);
            if (idx >= 0) {
                list[idx] = Object.assign({}, list[idx], eventObj);
            } else {
                list.push(eventObj);
            }
            // Native localStorage throws on failure; the wrapper also returns false
            // when an adapter can report a failed write without throwing.
            return hayyizStorage.setItem(storageKey, JSON.stringify(list)) !== false;
        } catch (e) {
            return false;
        }
    }

    function deleteEventFromStorage(id, storageKey) {
        if (!id || !storageKey) return;
        try {
            const raw = hayyizStorage.getItem(storageKey);
            let list = raw ? JSON.parse(raw) : [];
            let eventToDelete = null;
            if (Array.isArray(list)) {
                eventToDelete = list.find(item => item && item.id === id) || null;
                list = list.filter(item => item && item.id !== id);
                hayyizStorage.setItem(storageKey, JSON.stringify(list));
            }
            const toolName = storageKey === STORAGE_KEY_EXAMS ? 'student-exams' : 'custom-events';
            if (typeof hayyizDeleteRemoteItem === 'function') {
                hayyizDeleteRemoteItem(toolName, id, eventToDelete);
            }
        } catch (e) { /* تجاهل */ }
    }

    /* =========================================================
     * 3. بناء واستعراض الخط الزمني (Student Timeline Renderer)
     * ========================================================= */

    function renderStudentTimeline() {
        updateHeroDashboard();

        const allEvents = typeof hayyizGetAllCalendarEvents === 'function'
            ? hayyizGetAllCalendarEvents()
            : getSavedEventsFallback();

        // تصفية بحسب التبويب المفتوح
        let filtered = allEvents;
        if (currentFilter === 'exam') {
            filtered = allEvents.filter(e => e.type === 'exam');
        } else if (currentFilter === 'assignment') {
            filtered = allEvents.filter(e => e.type === 'assignment');
        }

        // الكشف عن التعارضات في الوقت/التاريخ
        const conflictMap = findConflicts(filtered);

        const now = new Date();
        const todayStr = getTodayLocalStr();

        // تصنيف زمني ذكي
        const todayTomorrowEvents = [];
        const thisWeekEvents = [];
        const futureEvents = [];
        const pastEvents = [];

        const t0 = new Date(`${todayStr}T00:00:00`).getTime();
        const tWeekEnd = t0 + (7 * 24 * 60 * 60 * 1000);

        filtered.forEach(ev => {
            const isPassed = isEventPassedCheck(ev, now, todayStr);
            if (isPassed) {
                pastEvents.push(ev);
            } else {
                const tEv = new Date(`${ev.date}T00:00:00`).getTime();
                const diffDays = Math.round((tEv - t0) / (1000 * 60 * 60 * 24));

                if (diffDays <= 1) {
                    todayTomorrowEvents.push(ev);
                } else if (tEv <= tWeekEnd) {
                    thisWeekEvents.push(ev);
                } else {
                    futureEvents.push(ev);
                }
            }
        });

        // ترتيب الأقسام زمنيًا
        todayTomorrowEvents.sort((a, b) => getEventTimestamp(a) - getEventTimestamp(b));
        thisWeekEvents.sort((a, b) => getEventTimestamp(a) - getEventTimestamp(b));
        futureEvents.sort((a, b) => getEventTimestamp(a) - getEventTimestamp(b));
        pastEvents.sort((a, b) => getEventTimestamp(b) - getEventTimestamp(a)); // الأحدث سابقة أولاً

        // تحديث زر الأحداث السابقة
        const pastBtnLbl = document.getElementById('past-btn-lbl');
        const pastToggleBtn = document.getElementById('toggle-past-events-btn');
        if (pastBtnLbl) {
            pastBtnLbl.textContent = showPastEvents
                ? `إخفاء الأحداث السابقة (${pastEvents.length})`
                : `الأحداث السابقة (${pastEvents.length})`;
        }
        if (pastToggleBtn) {
            pastToggleBtn.setAttribute('aria-expanded', String(showPastEvents));
        }

        const emptyEl = document.getElementById('events-empty');
        const activeTotalCount = todayTomorrowEvents.length + thisWeekEvents.length + futureEvents.length;

        if (activeTotalCount === 0 && (!showPastEvents || pastEvents.length === 0)) {
            if (emptyEl) emptyEl.style.display = 'block';
            hideTimelineGroups();
            return;
        }

        if (emptyEl) emptyEl.style.display = 'none';

        // عرض الأقسام
        renderGroup('group-today-tomorrow', 'count-today-tomorrow', 'cards-today-tomorrow', todayTomorrowEvents, conflictMap);
        renderGroup('group-this-week', 'count-this-week', 'cards-this-week', thisWeekEvents, conflictMap);
        renderGroup('group-future', 'count-future', 'cards-future', futureEvents, conflictMap);

        if (showPastEvents) {
            renderGroup('group-past', 'count-past', 'cards-past', pastEvents, conflictMap);
        } else {
            hidePastTimelineGroup();
        }
    }

    function hideTimelineGroups() {
        ['group-today-tomorrow', 'group-this-week', 'group-future', 'group-past'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.style.display = 'none';
        });
        hidePastTimelineGroup();
    }

    function hidePastTimelineGroup() {
        const pastGroup = document.getElementById('group-past');
        const pastContainer = document.getElementById('cards-past');
        if (pastGroup) pastGroup.style.display = 'none';
        if (pastContainer) pastContainer.innerHTML = '';
    }

    function renderGroup(groupId, countId, containerId, events, conflictMap) {
        const groupEl = document.getElementById(groupId);
        const countEl = document.getElementById(countId);
        const containerEl = document.getElementById(containerId);

        if (!groupEl || !containerEl) return;

        if (events.length === 0) {
            groupEl.style.display = 'none';
            containerEl.innerHTML = '';
            return;
        }

        groupEl.style.display = 'flex';
        if (countEl) countEl.textContent = events.length;

        containerEl.innerHTML = '';

        events.forEach(ev => {
            const card = createTimelineCard(ev, conflictMap.has(ev.id));
            containerEl.appendChild(card);
        });
    }

    function createTimelineCard(ev, hasConflict) {
        const card = document.createElement('div');
        card.className = 'timeline-card';
        if (hasConflict) card.classList.add('conflict-warning');

        const typeBadges = {
            exam: { class: 'badge-exam', text: '<i class="fa-solid fa-pen-ruler"></i> اختبار' },
            assignment: { class: 'badge-assignment', text: '<i class="fa-solid fa-file-pen"></i> واجب/مشروع' },
            personal: { class: 'badge-personal', text: '<i class="fa-solid fa-user-clock"></i> موعد شخصي' },
            custom: { class: 'badge-custom', text: '<i class="fa-solid fa-bookmark"></i> حدث مخصص' }
        };

        const badgeInfo = typeBadges[ev.type] || typeBadges.custom;
        const countdownInfo = calculateContextualCountdown(ev);

        let dateDisplay = formatDateArabic(ev.date);
        if (ev.time) dateDisplay += ` — ${ev.time}`;

        card.innerHTML = `
            <div class="card-top-row">
                <div class="card-title-group">
                    <h3 class="card-title">${escapeHtml(ev.name)}</h3>
                    <span class="card-subtitle"><i class="fa-regular fa-calendar"></i> ${dateDisplay}</span>
                </div>
                <span class="badge ${badgeInfo.class}"></span>
            </div>

            ${hasConflict ? `
                <div class="card-conflict-tag">
                    <i class="fa-solid fa-triangle-exclamation"></i> يوجد تعارض مع موعد آخر في نفس الوقت
                </div>
            ` : ''}

            <div class="card-countdown-box">
                <span class="card-countdown-main">${countdownInfo.mainText}</span>
                <span class="card-countdown-sub">${countdownInfo.subText}</span>
            </div>

            <div class="card-action-bar">
                <div class="card-quick-links">
                    <button type="button" class="action-btn-mini btn-multi-plan" data-id="${ev.id}" data-name="${escapeHtml(ev.name)}" data-date="${ev.date}" data-type="${ev.type}" data-subject="${ev.subjectId || ''}" title="إنشاء/عرض خطة متعددة الأيام">
                        <i class="fa-solid fa-calendar-week"></i> خطة عدة أيام
                    </button>
                    <button type="button" class="action-btn-mini btn-convert-todo" data-id="${ev.id}" data-key="${ev._storageKey}" title="تحويل إلى مهمة في قائمة المهام">
                        <i class="fa-solid fa-list-check"></i> تحويل لمهمة
                    </button>
                    ${ev.type === 'exam' ? `
                        <button type="button" class="action-btn-mini btn-start-pomo" data-name="${escapeHtml(ev.name)}" title="بدء جلسة تركيز للاستعداد للاختبار">
                            <i class="fa-solid fa-play"></i> تركيز
                        </button>
                    ` : ''}
                </div>

                <div style="display: flex; gap: 0.3rem;">
                    <button type="button" class="action-btn-mini btn-edit-event" data-id="${ev.id}" data-key="${ev._storageKey}" title="تعديل الموعد">
                        <i class="fa-solid fa-pen"></i> تعديل
                    </button>
                    <button type="button" class="action-btn-mini action-btn-delete btn-delete-event" data-id="${ev.id}" data-key="${ev._storageKey}" title="حذف الموعد">
                        <i class="fa-solid fa-trash-can"></i> حذف
                    </button>
                </div>
            </div>
        `;

        // Populating badge content safely using DOM APIs (No innerHTML string interpolation for subject links)
        const badgeSpan = card.querySelector('.badge');
        if (badgeSpan) {
            badgeSpan.textContent = '';
            if (ev.type === 'exam' && ev.subjectId) {
                const subName = typeof hayyizGetSubjectName === 'function' ? hayyizGetSubjectName(ev.subjectId) : (ev.subject || '');
                if (subName) {
                    const subLink = document.createElement('a');
                    subLink.href = `subject.html?id=${encodeURIComponent(ev.subjectId)}`;
                    subLink.style.cssText = 'color: inherit; text-decoration: underline;';
                    subLink.textContent = subName;
                    badgeSpan.appendChild(subLink);
                    badgeSpan.appendChild(document.createTextNode(' · '));
                }
            }
            const iconI = document.createElement('i');
            if (ev.type === 'exam') iconI.className = 'fa-solid fa-pen-ruler';
            else if (ev.type === 'assignment') iconI.className = 'fa-solid fa-file-pen';
            else if (ev.type === 'personal') iconI.className = 'fa-solid fa-user-clock';
            else iconI.className = 'fa-solid fa-bookmark';

            const typeText = ev.type === 'exam' ? ' اختبار' : (ev.type === 'assignment' ? ' واجب/مشروع' : (ev.type === 'personal' ? ' موعد شخصي' : ' حدث مخصص'));

            badgeSpan.appendChild(iconI);
            badgeSpan.appendChild(document.createTextNode(typeText));
        }

        // ربط التفاعلات
        const editBtn = card.querySelector('.btn-edit-event');
        const deleteBtn = card.querySelector('.btn-delete-event');
        const todoBtn = card.querySelector('.btn-convert-todo');
        const pomoBtn = card.querySelector('.btn-start-pomo');
        const multiPlanBtn = card.querySelector('.btn-multi-plan');

        if (multiPlanBtn) {
            multiPlanBtn.addEventListener('click', () => {
                showMultiDayPlanUI({
                    targetId: ev.id,
                    targetName: ev.name,
                    targetDate: ev.date,
                    targetType: ev.type,
                    subjectId: ev.subjectId || null
                });
            });
        }

        if (editBtn) {
            editBtn.addEventListener('click', () => editEvent(ev.id, ev._storageKey));
        }

        if (deleteBtn) {
            deleteBtn.addEventListener('click', () => {
                if (confirm(`هل أنت متأكد من حذف الموعد "${ev.name}"؟`)) {
                    deleteEventFromStorage(ev.id, ev._storageKey);
                    renderStudentTimeline();
                }
            });
        }

        if (todoBtn) {
            todoBtn.addEventListener('click', () => {
                if (typeof hayyizConvertEventToTodo === 'function') {
                    try {
                        const task = hayyizConvertEventToTodo(ev);
                        if (task) alert(`مهمة "${ev.name}" محفوظة في قائمة المهام الدراسية.`);
                    } catch (_) { alert('تعذر حفظ المهمة على هذا الجهاز. لم تُحفظ المهمة؛ وفّر مساحة ثم حاول مجددًا.'); }
                }
            });
        }

        if (pomoBtn) {
            pomoBtn.addEventListener('click', () => {
                if (typeof hayyizLaunchPomodoro === 'function') {
                    hayyizLaunchPomodoro(ev);
                } else {
                    window.location.href = 'pomodoro.html';
                }
            });
        }

        return card;
    }

    /* =========================================================
     * 4. الحسابات المساعدة والعد التنازلي الذكي
     * ========================================================= */

    function isEventPassedCheck(ev, nowObj, todayStr) {
        if (!ev.date) return true;
        if (ev.time) {
            const target = new Date(`${ev.date}T${ev.time}:00`);
            if (isNaN(target.getTime())) return true;
            return target.getTime() < nowObj.getTime();
        } else {
            return ev.date < todayStr;
        }
    }

    function calculateContextualCountdown(ev) {
        const now = new Date();
        const todayStr = getTodayLocalStr();

        if (ev.time) {
            const target = new Date(`${ev.date}T${ev.time}:00`);
            if (isNaN(target.getTime())) {
                return { mainText: 'تاريخ غير صالح', subText: '' };
            }

            const diffMs = target.getTime() - now.getTime();

            if (diffMs > 0) {
                const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
                const totalDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
                const remHours = totalHours % 24;

                if (totalDays === 0) {
                    const remMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
                    if (totalHours > 0) {
                        return { mainText: `بعد ${totalHours} س و${remMinutes} د`, subText: 'متبقي على الوقت المحدد اليوم' };
                    } else {
                        return { mainText: `بعد ${remMinutes} دقيقة`, subText: 'متبقي على الوقت المحدد' };
                    }
                } else if (totalDays === 1) {
                    return { mainText: 'غداً', subText: `الساعة ${ev.time}` };
                } else if (totalDays < 7) {
                    return { mainText: `بعد ${totalDays} أيام`, subText: remHours > 0 ? `و${remHours} ساعة` : 'متبقي على الموعد' };
                } else {
                    return { mainText: `بعد ${totalDays} يومًا`, subText: `في ${formatDateArabic(ev.date)}` };
                }
            } else {
                if (ev.date === todayStr) {
                    return { mainText: 'اليوم', subText: 'حان موعد اليوم' };
                } else {
                    const passedDays = Math.max(1, Math.floor(Math.abs(diffMs) / (1000 * 60 * 60 * 24)));
                    return { mainText: 'انتهى', subText: `مضى عليه ${passedDays} يوم` };
                }
            }
        } else {
            const t0 = new Date(`${todayStr}T00:00:00`).getTime();
            const t1 = new Date(`${ev.date}T00:00:00`).getTime();
            const diffDays = Math.round((t1 - t0) / (1000 * 60 * 60 * 24));

            if (diffDays === 0) {
                return { mainText: 'اليوم', subText: 'موعد اليوم المستحق' };
            } else if (diffDays === 1) {
                return { mainText: 'غداً', subText: 'مستحق غداً' };
            } else if (diffDays > 1 && diffDays < 7) {
                return { mainText: `بعد ${diffDays} أيام`, subText: 'هذا الأسبوع' };
            } else if (diffDays >= 7) {
                return { mainText: `بعد ${diffDays} يومًا`, subText: `في ${formatDateArabic(ev.date)}` };
            } else {
                const passedDays = Math.abs(diffDays);
                return { mainText: 'انتهى', subText: `مضى عليه ${passedDays} يوم` };
            }
        }
    }

    function findConflicts(events) {
        const conflicts = new Set();
        const map = {};

        events.forEach(ev => {
            if (!ev.date) return;
            const key = ev.date + (ev.time ? `_${ev.time}` : '');
            if (map[key]) {
                conflicts.add(ev.id);
                conflicts.add(map[key]);
            } else {
                map[key] = ev.id;
            }
        });

        return conflicts;
    }

    function getSavedEventsFallback() {
        const events = [];
        try {
            const rawExams = hayyizStorage.getItem(STORAGE_KEY_EXAMS);
            const examsList = rawExams ? JSON.parse(rawExams) : [];
            if (Array.isArray(examsList)) {
                examsList.forEach(item => {
                    if (item && item.name && item.date) {
                        events.push({
                            id: item.id || ('ex_' + Date.now()),
                            name: item.name,
                            date: item.date,
                            time: item.time || '',
                            type: item.type || 'exam',
                            subjectId: item.subjectId || null,
                            subject: item.subject || null,
                            _storageKey: STORAGE_KEY_EXAMS
                        });
                    }
                });
            }
        } catch (e) { /* تجاهل */ }

        try {
            const rawEvents = hayyizStorage.getItem(STORAGE_KEY_EVENTS);
            const customList = rawEvents ? JSON.parse(rawEvents) : [];
            if (Array.isArray(customList)) {
                customList.forEach(item => {
                    if (item && item.name && item.date) {
                        events.push({
                            id: item.id || ('ev_' + Date.now()),
                            name: item.name,
                            date: item.date,
                            time: item.time || '',
                            type: item.type || 'personal',
                            _storageKey: STORAGE_KEY_EVENTS
                        });
                    }
                });
            }
        } catch (e) { /* تجاهل */ }

        return events;
    }

    function calculateExactAgeFallback(birthDateObj, nowObj) {
        const end = new Date(nowObj.getFullYear(), nowObj.getMonth(), nowObj.getDate());
        const start = new Date(birthDateObj.getFullYear(), birthDateObj.getMonth(), birthDateObj.getDate());
        if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return { years: 0, months: 0, days: 0 };
        let count = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth();
        const anniversary = months => {
            const anchor = new Date(start.getFullYear(), start.getMonth() + months, 1);
            anchor.setDate(Math.min(start.getDate(), new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate()));
            return anchor;
        };
        if (anniversary(count) > end) count--;
        const anchor = anniversary(count);
        const days = Math.round((Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) - Date.UTC(anchor.getFullYear(), anchor.getMonth(), anchor.getDate())) / 86400000);
        return { years: Math.floor(count / 12), months: count % 12, days };
    }

    function get18StatusFallback(birthDateObj, nowObj) {
        const year18 = birthDateObj.getFullYear() + 18;
        const month18 = birthDateObj.getMonth();
        const day18 = birthDateObj.getDate();

        let date18 = new Date(year18, month18, day18);
        if (date18.getMonth() !== month18) {
            date18 = new Date(year18, month18, 28);
        }

        date18.setHours(0, 0, 0, 0);
        const todayMidnight = new Date(nowObj.getFullYear(), nowObj.getMonth(), nowObj.getDate());
        const date18Str = formatDateArabic(formatDateIso(date18));

        if (todayMidnight >= date18) {
            return { is18OrOlder: true, date18Str };
        } else {
            const rem = calculateExactAgeFallback(todayMidnight, date18);
            return { is18OrOlder: false, years: rem.years, months: rem.months, days: rem.days, date18Str };
        }
    }

    function getEventTimestamp(ev) {
        if (!ev.date) return Infinity;
        if (ev.time) {
            const d = new Date(`${ev.date}T${ev.time}:00`);
            if (!isNaN(d.getTime())) return d.getTime();
        }
        const d = new Date(`${ev.date}T00:00:00`);
        return isNaN(d.getTime()) ? Infinity : d.getTime();
    }

    function getTodayLocalStr() {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    function formatDateIso(d) {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    function formatDateArabic(dateStr) {
        if (!dateStr) return '';
        const parts = dateStr.split('-');
        if (parts.length !== 3) return dateStr;
        const year = parts[0];
        const month = parseInt(parts[1], 10);
        const day = parseInt(parts[2], 10);

        const monthNames = [
            'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
            'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
        ];

        return `${day} ${monthNames[month - 1]} ${year}`;
    }

    function bindResetButton() {
        const resetBtn = document.getElementById('reset-calc-btn');
        if (!resetBtn) return;

        resetBtn.addEventListener('click', () => {
            const ok = confirm('هل أنت متأكد من أتك تريد إعادة تعيين كافة بيانات تقويم الطالب (تاريخ الميلاد، الاختبارات، والمواعيد المحفوظة)؟');
            if (!ok) return;

            const examsList = JSON.parse(hayyizStorage.getItem(STORAGE_KEY_EXAMS) || '[]');
            const eventsList = JSON.parse(hayyizStorage.getItem(STORAGE_KEY_EVENTS) || '[]');

            if (Array.isArray(examsList) && typeof hayyizDeleteRemoteItem === 'function') {
                examsList.forEach(e => { if (e && e.id) hayyizDeleteRemoteItem('student-exams', e.id, e); });
            }
            if (Array.isArray(eventsList) && typeof hayyizDeleteRemoteItem === 'function') {
                eventsList.forEach(e => { if (e && e.id) hayyizDeleteRemoteItem('custom-events', e.id, e); });
            }
            const birthdateVal = hayyizStorage.getItem(STORAGE_KEY_BIRTHDATE);
            if (typeof hayyizDeleteRemoteItem === 'function') {
                hayyizDeleteRemoteItem('birthdate', 'birthdate', birthdateVal);
            }

            hayyizStorage.removeItem(STORAGE_KEY_BIRTHDATE);
            hayyizStorage.removeItem(STORAGE_KEY_EXAMS);
            hayyizStorage.removeItem(STORAGE_KEY_EVENTS);

            const birthInput = document.getElementById('birthdate-input');
            if (birthInput) birthInput.value = '';

            renderStudentTimeline();
        });
    }

    function escapeHtml(str) {
        if (!str) return '';
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function refreshActiveStudyPlan() {
        const section = document.getElementById('multi-day-plan-section');
        if (activePlanConfig && section && section.style.display !== 'none') showMultiDayPlanUI(activePlanConfig);
    }

    function showMultiDayPlanUI(config) {
        if (!config || !config.targetId) return;

        const sec = document.getElementById('multi-day-plan-section');
        const container = document.getElementById('multi-day-plan-content');
        const capacitySelect = document.getElementById('multi-plan-capacity-input');
        const capacityCustom = document.getElementById('multi-plan-capacity-custom');
        if (!sec || !container) return;

        activePlanConfig = config;
        if (capacityCustom) capacityCustom.setCustomValidity('');
        const savedCap = String(hayyizDefaultCapacity());
        if (capacitySelect) {
            if (['60', '120', '180', '240'].includes(String(savedCap))) {
                capacitySelect.value = String(savedCap);
                if (capacityCustom) capacityCustom.style.display = 'none';
            } else {
                capacitySelect.value = 'custom';
                if (capacityCustom) {
                    capacityCustom.value = String(savedCap);
                    capacityCustom.style.display = 'inline-block';
                }
            }
        }

        if (typeof hayyizReevaluateMultiDayPlan === 'function') hayyizReevaluateMultiDayPlan();
        let plan = typeof hayyizGetMultiDayPlan === 'function' ? hayyizGetMultiDayPlan(config.targetId) : null;
        if (!plan || (config.targetDate && plan.targetDate !== config.targetDate)) {
            if (typeof hayyizComputeMultiDayPlan === 'function') {
                plan = hayyizComputeMultiDayPlan(config);
            }
        }

        if (!plan) return;

        sec.style.display = 'block';
        sec.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

        renderMultiDayPlanCards(container, plan, config);

        const getSelectedCapacity = () => {
            if (!capacitySelect) return hayyizDefaultCapacity();
            return hayyizParseMinutes(capacitySelect.value === 'custom' ? capacityCustom?.value : capacitySelect.value);
        };

        const updatePlanForCapacity = () => {
            if (typeof hayyizComputeMultiDayPlan === 'function') {
                const capVal = getSelectedCapacity();
                if (capacityCustom) {
                    capacityCustom.setCustomValidity(capVal === null ? 'أدخل دقائق صحيحة من صفر إلى 1440.' : '');
                    if (capVal === null) { capacityCustom.reportValidity(); return; }
                }
                if (capVal === null) return;
                const fresh = hayyizComputeMultiDayPlan(Object.assign({}, config, { dailyCapacityMinutes: capVal }));
                if (fresh) renderMultiDayPlanCards(container, fresh, config);
            }
        };

        const closeBtn = document.getElementById('close-multi-plan-btn');
        if (closeBtn) {
            closeBtn.onclick = () => { sec.style.display = 'none'; };
        }

        const reevalBtn = document.getElementById('reevaluate-multi-plan-btn');
        if (reevalBtn) {
            // Rebuild using current shared preferences; only an explicit capacity edit changes them.
            reevalBtn.onclick = () => showMultiDayPlanUI(config);
        }

        if (capacitySelect) {
            capacitySelect.onchange = () => {
                if (capacitySelect.value === 'custom') {
                    if (capacityCustom) {
                        capacityCustom.style.display = 'inline-block';
                        capacityCustom.focus();
                    }
                } else {
                    if (capacityCustom) capacityCustom.style.display = 'none';
                    updatePlanForCapacity();
                }
            };
        }

        if (capacityCustom) {
            capacityCustom.onchange = updatePlanForCapacity;
        }
    }

    function renderMultiDayPlanCards(container, plan, config) {
        container.innerHTML = '';

        const workMin = parseInt(hayyizStorage.getItem('hayyiz-pref-work') || '25', 10) || 25;
        const calcPomoSessions = (min) => {
            if (typeof hayyizCalculateFocusSessions === 'function') {
                return hayyizCalculateFocusSessions(min, workMin);
            }
            if (!min || min <= 0) return 0;
            return Math.ceil(min / workMin);
        };
        const formatPomoSessions = (min) => {
            if (typeof hayyizFormatFocusSessions === 'function') {
                return hayyizFormatFocusSessions(min, workMin);
            }
            const count = calcPomoSessions(min);
            if (count === 0) return '0 جلسات';
            if (count === 1) return 'جلسة واحدة';
            if (count === 2) return 'جلستان';
            if (count >= 3 && count <= 10) return `${count} جلسات`;
            return `${count} جلسة`;
        };

        const TASK_TYPE_LABELS = {
            assignment: 'واجب',
            exam: 'اختبار',
            review: 'مراجعة',
            practice: 'حل أسئلة',
            memorization: 'حفظ',
            project: 'مشروع',
            research: 'بحث',
            reading: 'قراءة',
            summary: 'تلخيص',
            general: 'عام'
        };

        const metaBar = document.createElement('div');
        metaBar.style.cssText = 'display: flex; gap: 1rem; flex-wrap: wrap; justify-content: space-between; align-items: center; background: var(--bg); padding: 0.85rem 1rem; border-radius: var(--radius-sm, 10px); margin-bottom: 1rem; border: 1px solid var(--border);';

        const daysText = plan.daysRemaining === 0 ? 'اليوم المستحق!' : (plan.daysRemaining === 1 ? 'متبقي يوم واحد' : `متبقي ${plan.daysRemaining} أيام`);
        const plannedMin = plan.totalPlannedMinutes || 0;
        const unallocatedMin = plan.totalUnallocatedMinutes || 0;
        const totalReqSessions = calcPomoSessions(plan.totalRequiredMinutes);

        metaBar.innerHTML = `
            <div>
                <strong style="font-size: 1.05rem; color: var(--text);">${escapeHtml(plan.targetName)}</strong>
                <span style="font-size: 0.85rem; color: var(--text-muted); display: block;">${formatDateArabic(plan.targetDate)} · ${daysText} · القدرة: ${plan.dailyCapacityMinutes} د افتراضيًا، مع مراعاة الأسبوع والالتزامات (جلسة بومودورو: ${workMin}د)</span>
            </div>
            <div style="display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;">
                <span class="badge ${plan.isCapacityExceeded ? 'badge-assignment' : 'badge-exam'}">${escapeHtml(plan.statusLabel)}</span>
                <span class="status-item-sub">المطلوب: ${plan.totalRequiredMinutes}د (≈ ${totalReqSessions} جلسات) | الموزع: ${plannedMin}د ${unallocatedMin > 0 ? `| العجز غير الموزع: ${unallocatedMin}د` : ''}</span>
            </div>
        `;
        container.appendChild(metaBar);

        // Actionable deficit notice when capacity is exceeded
        if (plan.isCapacityExceeded && unallocatedMin > 0) {
            const deficitSessions = calcPomoSessions(unallocatedMin);

            let firstOpenTaskId = null;
            if (plan.schedule && plan.schedule.length > 0) {
                for (const dayItem of plan.schedule) {
                    if (dayItem.tasks && dayItem.tasks.length > 0) {
                        const found = dayItem.tasks.find(t => t && t.taskId && !t.completed);
                        if (found) {
                            firstOpenTaskId = found.taskId;
                            break;
                        }
                    }
                }
            }
            if (!firstOpenTaskId && typeof hayyizGetTodos === 'function') {
                const todos = hayyizGetTodos();
                const openLinked = todos.find(t => t && !t.completed && (
                    (t.eventId && String(t.eventId) === String(config.targetId)) ||
                    (t.goalId && String(t.goalId) === String(config.targetId)) ||
                    (config.subjectId && t.subjectId && String(t.subjectId) === String(config.subjectId))
                ));
                if (openLinked) {
                    firstOpenTaskId = openLinked.id;
                }
            }

            const pomoUrl = firstOpenTaskId
                ? `pomodoro.html?taskId=${encodeURIComponent(firstOpenTaskId)}`
                : 'pomodoro.html';

            const deficitCard = document.createElement('div');
            deficitCard.className = 'multi-plan-deficit-notice';
            deficitCard.innerHTML = `
                <div style="display: flex; align-items: center; gap: 0.5rem; font-weight: 700; color: var(--danger, #ef4444);">
                    <i class="fa-solid fa-triangle-exclamation"></i> لا تكفي الأيام المتاحة لإنجاز جميع المهام ضمن قدرتك اليومية (${plan.dailyCapacityMinutes} د/يوم)
                </div>
                <div style="font-size: 0.88rem; color: var(--text);">
                    المتبقي غير الموزع: <strong>${unallocatedMin} دقيقة</strong> (تحتاج تقريبًا <strong>${formatPomoSessions(unallocatedMin)}</strong> إضافة لإنهاء جميع المهام).
                </div>
                <div style="font-size: 0.85rem; color: var(--text-muted);">
                    ننصح باستخدام مؤقت بومودورو لإنجاز جلسات التركيز المطلوبة مباشرة دون تراكم.
                </div>
                <div>
                    <a href="${pomoUrl}" class="btn btn-primary btn-sm" style="display: inline-flex; align-items: center; gap: 0.35rem; margin-top: 0.2rem;">
                        <i class="fa-solid fa-play"></i> ابدأ جلسة التركيز الآن
                    </a>
                </div>
            `;
            container.appendChild(deficitCard);
        }

        if (!plan.schedule || plan.schedule.length === 0) {
            const emptyMsg = document.createElement('div');
            emptyMsg.className = 'empty-state';
            emptyMsg.style.padding = '1.5rem';
            emptyMsg.innerHTML = `
                <i class="fa-solid fa-clipboard-list"></i>
                <h3>لا توجد مهام دراسية مرتبطة بهذا الهدف حالياً</h3>
                <p>أضف مهام جديدة وحدد مادتها أو اربطها بهذا الموعد ليقوم النظام بتوزيع الحمل عبر الأيام آلياً.</p>
                <a href="todo.html" class="btn btn-primary btn-sm"><i class="fa-solid fa-plus"></i> إضافة مهام للمادة</a>
            `;
            container.appendChild(emptyMsg);
            return;
        }

        const grid = document.createElement('div');
        grid.style.cssText = 'display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 0.85rem;';

        plan.schedule.forEach((dayItem) => {
            const card = document.createElement('div');
            card.style.cssText = 'background: var(--bg); border: 1px solid var(--border); border-radius: var(--radius-sm, 12px); padding: 0.85rem; display: flex; flex-direction: column; justify-content: space-between; gap: 0.6rem;';
            if (dayItem.isToday) card.style.borderColor = 'var(--primary, #4f46e5)';

            const topRow = document.createElement('div');
            topRow.style.cssText = 'display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border); padding-bottom: 0.4rem;';

            const dateLabel = document.createElement('strong');
            dateLabel.style.fontSize = '0.9rem';
            dateLabel.style.color = 'var(--text)';
            dateLabel.textContent = (dayItem.isToday ? 'اليوم · ' : '') + formatDateArabic(dayItem.date);

            const statusBadge = document.createElement('span');
            statusBadge.className = dayItem.isBufferDay ? 'badge badge-personal' : 'badge badge-assignment';
            statusBadge.style.fontSize = '0.75rem';
            statusBadge.textContent = dayItem.dayStatusLabel;

            topRow.appendChild(dateLabel);
            topRow.appendChild(statusBadge);
            card.appendChild(topRow);

            const taskList = document.createElement('div');
            taskList.style.cssText = 'display: flex; flex-direction: column; gap: 0.4rem; flex: 1;';

            if (dayItem.tasks.length === 0) {
                const freeText = document.createElement('span');
                freeText.style.cssText = 'font-size: 0.82rem; color: var(--text-muted); font-style: italic;';
                freeText.textContent = dayItem.isBufferDay ? 'مخصص للمراجعة النهائية والتأهب' : 'يوم راحة أو بدون مهام جديدة';
                taskList.appendChild(freeText);
            } else {
                dayItem.tasks.forEach((t) => {
                    const taskRow = document.createElement('div');
                    taskRow.style.cssText = 'display: flex; justify-content: space-between; align-items: center; font-size: 0.82rem; background: var(--bg-card); padding: 0.35rem 0.5rem; border-radius: 6px; border: 1px solid var(--border);';

                    const typeBadgeText = TASK_TYPE_LABELS[t.taskType] || TASK_TYPE_LABELS.general;
                    const sessStr = formatPomoSessions(t.remainingMinutes);

                    const tLeft = document.createElement('div');
                    tLeft.style.cssText = 'display: flex; align-items: center; gap: 0.35rem; overflow: hidden;';

                    const tBadge = document.createElement('span');
                    tBadge.className = 'badge badge-custom';
                    tBadge.style.cssText = 'font-size: 0.7rem; padding: 0.1rem 0.35rem; flex-shrink: 0;';
                    tBadge.textContent = typeBadgeText;

                    const tTitle = document.createElement('span');
                    tTitle.style.cssText = 'font-weight: 600; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 130px;';
                    tTitle.textContent = t.text;

                    tLeft.appendChild(tBadge);
                    tLeft.appendChild(tTitle);

                    const tMin = document.createElement('span');
                    tMin.style.cssText = 'color: var(--text-muted); font-size: 0.75rem; flex-shrink: 0;';
                    tMin.textContent = `${t.remainingMinutes}د · ${sessStr}`;

                    taskRow.appendChild(tLeft);
                    taskRow.appendChild(tMin);
                    taskList.appendChild(taskRow);
                });
            }
            card.appendChild(taskList);

            const footerRow = document.createElement('div');
            footerRow.style.cssText = 'display: flex; justify-content: space-between; align-items: center; font-size: 0.8rem; color: var(--text-muted); border-top: 1px dashed var(--border); padding-top: 0.4rem;';

            const daySessionsStr = formatPomoSessions(dayItem.plannedMinutes);
            const loadText = document.createElement('span');
            loadText.textContent = `الحمل: ${dayItem.plannedMinutes} دقيقة (≈ ${daySessionsStr})`;

            footerRow.appendChild(loadText);
            if (dayItem.isToday && dayItem.tasks.length > 0) {
                const focusBtn = document.createElement('a');
                focusBtn.href = `pomodoro.html?taskId=${encodeURIComponent(dayItem.tasks[0].taskId)}`;
                focusBtn.className = 'action-btn-mini';
                focusBtn.style.cssText = 'padding: 0.2rem 0.5rem; font-size: 0.75rem;';
                focusBtn.innerHTML = '<i class="fa-solid fa-play"></i> تركيز اليوم';
                footerRow.appendChild(focusBtn);
            }
            card.appendChild(footerRow);

            grid.appendChild(card);
        });

        container.appendChild(grid);
    }

    if (typeof window !== 'undefined') {
        window._hayyizTestCalendarForm = {
            saveEventFromForm,
            editEvent,
            resetEventForm,
            updateSubjectFieldVisibility,
            showMultiDayPlanUI
        };
    }

})();
