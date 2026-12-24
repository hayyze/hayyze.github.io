/* Live student plan preview for the homepage. Uses the shared planning engine only. */
(function () {
    'use strict';

    function getElement(root, selector) {
        return root && typeof root.querySelector === 'function' ? root.querySelector(selector) : null;
    }

    function formatMinutes(value) {
        const minutes = Number(value);
        if (!Number.isFinite(minutes) || minutes <= 0) return '';
        return minutes.toLocaleString('ar-SA') + ' دقيقة';
    }

    function getNearestExam(state) {
        const exams = Array.isArray(state && state.exams) ? state.exams : [];
        const today = state && state.today;
        if (!today || typeof hayyizDaysUntil !== 'function') return null;

        return exams
            .filter(exam => exam && !exam.done && exam.date && (exam.name || exam.title))
            .map(exam => {
                let days;
                try { days = hayyizDaysUntil(String(exam.date).slice(0, 10)); }
                catch (error) { return null; }
                return Number.isFinite(days) && days >= 0 ? { exam, days } : null;
            })
            .filter(Boolean)
            .sort((a, b) => a.days - b.days)[0] || null;
    }

    function examTiming(days) {
        if (days === 0) return 'اليوم';
        if (days === 1) return 'غداً';
        return 'بعد ' + Number(days).toLocaleString('ar-SA') + ' أيام';
    }

    function render() {
        const root = document.querySelector('.home-plan-preview');
        if (!root) return;

        const label = getElement(root, '.home-plan-preview-label');
        const examParts = root.querySelectorAll('.home-plan-exam > span, .home-plan-exam > strong, .home-plan-exam > small');
        const tasksHeading = getElement(root, '.home-plan-tasks h3');
        const tasksList = getElement(root, '.home-plan-tasks ul');
        const action = getElement(root, '.home-plan-focus-link');
        if (!label || examParts.length < 3 || !tasksHeading || !tasksList || !action) return;

        let state = null;
        try {
            if (typeof hayyizComputeStudentDecisionState === 'function') {
                state = hayyizComputeStudentDecisionState();
            }
        } catch (error) {
            state = null;
        }

        const plannedTasks = state && Array.isArray(state.dailyPlan)
            ? state.dailyPlan.filter(item => item && item.task && Number(item.plannedMinutes) > 0).slice(0, 3)
            : [];
        const hasPlan = plannedTasks.length > 0;

        label.textContent = hasPlan ? 'خطة اليوم' : 'ابدأ من هنا';
        root.setAttribute('aria-label', hasPlan ? 'خطة اليوم الدراسية' : 'إعداد خطة اليوم الدراسية');

        const nearest = getNearestExam(state);
        examParts[0].textContent = 'الاختبار القادم';
        examParts[1].textContent = nearest ? (nearest.exam.name || nearest.exam.title) : 'لا يوجد اختبار مسجل';
        examParts[2].textContent = nearest ? examTiming(nearest.days) : 'يمكنك إضافة موعد اختبارك';

        tasksHeading.textContent = hasPlan ? 'مهام اليوم' : 'مهامك';
        tasksList.replaceChildren();

        if (hasPlan) {
            plannedTasks.forEach(item => {
                const row = document.createElement('li');
                const title = document.createElement('span');
                const duration = document.createElement('time');
                title.textContent = String(item.task.text || item.title || 'مهمة دراسية');
                duration.textContent = formatMinutes(item.plannedMinutes);
                row.append(title, duration);
                tasksList.appendChild(row);
            });
        } else {
            const row = document.createElement('li');
            const message = document.createElement('span');
            message.textContent = 'لا توجد مهام موزعة لليوم بعد.';
            row.appendChild(message);
            tasksList.appendChild(row);
        }

        action.href = hasPlan ? 'pomodoro.html' : 'study-planner.html';
        action.textContent = hasPlan ? 'افتح مؤقّت التركيز' : 'أنشئ خطة مذاكرة';
    }

    window.hayyizRenderHomePlanPreview = render;
    document.addEventListener('DOMContentLoaded', render);
    window.addEventListener('hayyiz:planning-changed', render);
    window.addEventListener('hayyiz:summary-rendered', render);
    window.addEventListener('storage', event => {
        const key = window.hayyizStorage && typeof window.hayyizStorage.logicalKey === 'function'
            ? window.hayyizStorage.logicalKey(event.key)
            : event.key;
        if (key === null || ['hayyiz-todos', 'hayyiz-student-exams', 'hayyiz-exams',
            'hayyiz-planning-preferences', 'hayyiz-pref-daily-capacity', 'hayyiz-multi-day-plans'].includes(key)) {
            render();
        }
    });
})();
