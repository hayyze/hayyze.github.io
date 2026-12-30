(function (global) {
    'use strict';

    var STORAGE_KEY = 'hayyiz-study-planner-v2';
    var DAY_NAMES = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    var TYPE_LABELS = { foundation: 'تأسيس', review: 'مراجعة', practice: 'حل أسئلة' };
    var DIFFICULTY = { easy: 0.8, medium: 1, hard: 1.45 };
    var LEVEL = { weak: 1.45, medium: 1, good: 0.7 };

    function localDateString(date) {
        var d = date instanceof Date ? date : new Date(date);
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    function parseLocalDate(value) {
        if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
        var parts = value.split('-').map(Number);
        var date = new Date(parts[0], parts[1] - 1, parts[2]);
        return date.getFullYear() === parts[0] && date.getMonth() === parts[1] - 1 && date.getDate() === parts[2] ? date : null;
    }

    function addDays(value, amount) {
        var date = parseLocalDate(value);
        if (!date) return '';
        date.setDate(date.getDate() + amount);
        return localDateString(date);
    }

    function daysBetween(from, to) {
        var a = parseLocalDate(from);
        var b = parseLocalDate(to);
        if (!a || !b) return null;
        return Math.round((b.getTime() - a.getTime()) / 86400000);
    }

    function makeId(prefix) {
        return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    }

    function roundToQuarterHour(value) {
        return Math.max(15, Math.round(value / 15) * 15);
    }

    function unitDifficulty(subject, topic) {
        return topic && topic.difficulty ? topic.difficulty : subject.difficulty;
    }

    function buildStudyPlan(input, todayValue) {
        var today = todayValue ? localDateString(todayValue) : localDateString(new Date());
        var subjects = input.subjects.map(function (source, index) {
            var subject = {
                id: String(source.id || ('subject-' + index)),
                name: String(source.name || '').trim(),
                examDate: source.examDate,
                difficulty: DIFFICULTY[source.difficulty] ? source.difficulty : 'medium',
                level: LEVEL[source.level] ? source.level : 'medium',
                topics: Array.isArray(source.topics) ? source.topics.slice() : []
            };
            var eligibleDates = [];
            var dayCount = Math.max(0, Math.min(366, daysBetween(today, subject.examDate) || 0));
            for (var offset = 0; offset < dayCount; offset++) {
                var date = addDays(today, offset);
                var dayIndex = parseLocalDate(date).getDay();
                if ((Number(input.weeklyHours[dayIndex]) || 0) > 0) eligibleDates.push(date);
            }
            var sourceUnits = subject.topics.length ? subject.topics : [{ id: 'whole-' + subject.id, name: '', difficulty: subject.difficulty }];
            var units = sourceUnits.map(function (topic, topicIndex) {
                var hardness = DIFFICULTY[unitDifficulty(subject, topic)] || 1;
                var knowledge = LEVEL[subject.level] || 1;
                var baseMinutes = subject.topics.length ? 90 : 180;
                var demand = roundToQuarterHour(baseMinutes * hardness * knowledge);
                var contentRemaining = Math.ceil((demand * 0.8) / 15) * 15;
                return {
                    id: String(topic.id || ('topic-' + topicIndex)),
                    name: String(topic.name || '').trim(),
                    weight: hardness * knowledge,
                    demand: demand,
                    contentRemaining: Math.min(demand, contentRemaining),
                    reviewRemaining: Math.max(0, demand - contentRemaining),
                    selected: true
                };
            });
            var postponed = [];
            if (dayCount > 0 && dayCount < 5 && units.length > 1) {
                var ranked = units.slice().sort(function (a, b) { return b.weight - a.weight || a.id.localeCompare(b.id); });
                var weightTotal = ranked.reduce(function (sum, unit) { return sum + unit.weight; }, 0);
                var focusLimit = weightTotal * 0.8;
                var selectedWeight = 0;
                ranked.forEach(function (unit, unitIndex) {
                    if (unitIndex === 0 || selectedWeight < focusLimit) {
                        selectedWeight += unit.weight;
                    } else {
                        unit.selected = false;
                        unit.contentRemaining = 0;
                        unit.reviewRemaining = 0;
                        unit.remaining = 0;
                        postponed.push(unit.name || subject.name);
                    }
                });
            }
            var selectedUnits = units.filter(function (unit) { return unit.selected; });
            var demandTotal = selectedUnits.reduce(function (sum, unit) { return sum + unit.demand; }, 0);
            var contentTotal = selectedUnits.reduce(function (sum, unit) { return sum + unit.contentRemaining; }, 0);
            var reviewTotal = selectedUnits.reduce(function (sum, unit) { return sum + unit.reviewRemaining; }, 0);
            var difficultyWeight = DIFFICULTY[subject.difficulty] || 1;
            var levelWeight = LEVEL[subject.level] || 1;
            return {
                id: subject.id,
                name: subject.name,
                examDate: subject.examDate,
                difficulty: subject.difficulty,
                level: subject.level,
                topics: subject.topics,
                units: selectedUnits,
                postponed: postponed,
                eligibleDates: eligibleDates,
                dayCount: dayCount,
                demand: demandTotal,
                contentRemaining: contentTotal,
                reviewRemaining: reviewTotal,
                remaining: demandTotal,
                priorityWeight: difficultyWeight * levelWeight,
                scheduled: 0
            };
        });

        var finalDate = subjects.reduce(function (latest, subject) {
            return subject.examDate > latest ? subject.examDate : latest;
        }, today);
        var days = [];
        var currentDate = today;
        var dayLimit = Math.max(0, Math.min(366, daysBetween(today, finalDate) || 0));

        for (var dayOffset = 0; dayOffset < dayLimit; dayOffset++) {
            var weekday = parseLocalDate(currentDate).getDay();
            var capacity = Math.max(0, Math.round((Number(input.weeklyHours[weekday]) || 0) * 60));
            var day = { date: currentDate, capacityMinutes: capacity, sessions: [] };
            var candidates = subjects.filter(function (subject) {
                return subject.examDate > currentDate && subject.remaining > 0 && subject.eligibleDates.indexOf(currentDate) !== -1;
            }).map(function (subject) {
                var dayIndex = subject.eligibleDates.indexOf(currentDate);
                var reviewDays = Math.max(1, Math.ceil(subject.eligibleDates.length * 0.2));
                var reviewStart = Math.max(0, subject.eligibleDates.length - reviewDays);
                var finalStudyDay = dayIndex === subject.eligibleDates.length - 1;
                var reviewPhase = dayIndex >= reviewStart || finalStudyDay;
                var phaseRemaining = subject.units.reduce(function (sum, unit) {
                    return sum + (reviewPhase ? unit.reviewRemaining : unit.contentRemaining);
                }, 0);
                if (finalStudyDay) phaseRemaining = subject.remaining;
                if (!phaseRemaining) return null;
                var phaseDaysLeft = Math.max(1, (reviewPhase ? subject.eligibleDates.length : reviewStart) - dayIndex);
                var minimumTarget = reviewPhase ? 15 : 30;
                var target = finalStudyDay ? phaseRemaining :
                    Math.min(phaseRemaining, Math.max(minimumTarget, Math.ceil((phaseRemaining / phaseDaysLeft) / 15) * 15));
                if (!target) return null;
                var daysLeft = Math.max(1, daysBetween(currentDate, subject.examDate));
                var remainingRatio = subject.demand ? phaseRemaining / subject.demand : 0;
                var rotationFactor = 1 / (1 + subject.scheduled / 90);
                var urgency = 1 + (3 / daysLeft);
                return { subject: subject, reviewPhase: reviewPhase, lastDay: finalStudyDay,
                    dailyTarget: target, score: subject.priorityWeight * urgency * Math.max(0.2, remainingRatio) * rotationFactor };
            }).filter(Boolean).sort(function (a, b) {
                return b.score - a.score || a.subject.examDate.localeCompare(b.subject.examDate) || a.subject.name.localeCompare(b.subject.name);
            }).slice(0, 2);

            if (capacity > 0 && candidates.length) {
                var available = Math.min(capacity, candidates.reduce(function (sum, entry) { return sum + entry.dailyTarget; }, 0));
                var firstShare = available;
                if (candidates.length > 1) {
                    var ratio = candidates[0].score / (candidates[0].score + candidates[1].score);
                    var preferredShare = Math.round((available * ratio) / 15) * 15;
                    var reserveForSecond = candidates[1].dailyTarget >= 15 && available >= 30 ? 15 : 0;
                    var maxFirstShare = Math.min(candidates[0].dailyTarget, available - reserveForSecond);
                    firstShare = Math.min(maxFirstShare, Math.max(15, preferredShare));
                } else {
                    firstShare = Math.min(available, candidates[0].dailyTarget);
                }
                var assigned = [];
                if (firstShare > 0) assigned.push({ entry: candidates[0], minutes: firstShare });
                var secondShare = candidates.length > 1 ? Math.min(candidates[1].dailyTarget, available - firstShare) : 0;
                if (secondShare > 0) assigned.push({ entry: candidates[1], minutes: secondShare });
                var remainder = available - assigned.reduce(function (sum, item) { return sum + item.minutes; }, 0);
                for (var c = 0; c < candidates.length && remainder > 0; c++) {
                    var extra = Math.min(remainder, candidates[c].dailyTarget - (assigned.find(function (a) { return a.entry === candidates[c]; }) || { minutes: 0 }).minutes);
                    if (extra > 0) {
                        var existing = assigned.find(function (a) { return a.entry === candidates[c]; });
                        if (existing) existing.minutes += extra;
                        else assigned.push({ entry: candidates[c], minutes: extra });
                        remainder -= extra;
                    }
                }

                assigned.forEach(function (allocation) {
                    var subject = allocation.entry.subject;
                    var amount = allocation.minutes;
                    var isLastDay = allocation.entry.lastDay;
                    var reviewPhase = allocation.entry.reviewPhase;
                    var actual = 0;
                    if (isLastDay) {
                        var reviewMinutes = Math.min(amount, Math.ceil(amount / 30) * 15);
                        actual += addSessions(day, subject, reviewMinutes, 'review', 'reviewRemaining');
                        actual += addSessions(day, subject, reviewMinutes - actual, 'review', 'contentRemaining');
                        var practiceRequested = amount - actual;
                        var practiceDone = addSessions(day, subject, practiceRequested, 'practice', 'reviewRemaining');
                        practiceDone += addSessions(day, subject, practiceRequested - practiceDone, 'practice', 'contentRemaining');
                        actual += practiceDone;
                    } else if (reviewPhase) {
                        var practiceMinutes = Math.floor((amount * 0.4) / 15) * 15;
                        actual += addSessions(day, subject, amount - practiceMinutes, 'review', 'reviewRemaining');
                        actual += addSessions(day, subject, amount - practiceMinutes - actual, 'review', 'contentRemaining');
                        var practiceDone = addSessions(day, subject, practiceMinutes, 'practice', 'reviewRemaining');
                        practiceDone += addSessions(day, subject, practiceMinutes - practiceDone, 'practice', 'contentRemaining');
                        actual += practiceDone;
                    } else if (subject.level === 'good') {
                        actual += addSessions(day, subject, amount, 'practice', 'contentRemaining');
                    } else {
                        actual += addSessions(day, subject, amount, 'foundation', 'contentRemaining');
                    }
                    subject.contentRemaining = subject.units.reduce(function (sum, unit) { return sum + unit.contentRemaining; }, 0);
                    subject.reviewRemaining = subject.units.reduce(function (sum, unit) { return sum + unit.reviewRemaining; }, 0);
                    subject.remaining = subject.contentRemaining + subject.reviewRemaining;
                    subject.scheduled += actual;
                });
            }
            days.push(day);
            currentDate = addDays(currentDate, 1);
        }

        function addSessions(day, subject, requestedMinutes, type, remainingField) {
            var left = Math.max(0, requestedMinutes);
            var sequence = 0;
            var added = 0;
            while (left > 0) {
                var unit = subject.units.filter(function (item) { return item[remainingField] > 0; })
                    .sort(function (a, b) { return b.weight - a.weight || a.id.localeCompare(b.id); })[0];
                if (!unit) break;
                var minutes = Math.min(60, left, unit[remainingField]);
                if (minutes <= 0) break;
                var sessionId = [subject.id, day.date, unit.id, type, remainingField, sequence].join(':');
                day.sessions.push({
                    id: sessionId,
                    subjectId: subject.id,
                    subjectName: subject.name,
                    topicId: unit.id,
                    topicName: unit.name,
                    minutes: minutes,
                    type: type,
                    done: false,
                    doneAt: null,
                    rescheduled: false
                });
                unit[remainingField] -= minutes;
                left -= minutes;
                added += minutes;
                sequence++;
            }
            return added;
        }

        var subjectStats = subjects.map(function (subject) {
            var pending = subject.units.filter(function (unit) { return unit.contentRemaining + unit.reviewRemaining > 0; })
                .map(function (unit) { return unit.name || subject.name; });
            return {
                id: subject.id,
                name: subject.name,
                examDate: subject.examDate,
                difficulty: subject.difficulty,
                level: subject.level,
                demandMinutes: subject.demand,
                plannedMinutes: subject.scheduled,
                remainingMinutes: subject.remaining,
                focusTopics: subject.units.map(function (unit) { return unit.name || subject.name; }),
                postponed: subject.postponed.slice(),
                remainingTopics: pending,
                reason: buildReason(subject)
            };
        });

        var totalPlanned = subjectStats.reduce(function (sum, subject) { return sum + subject.plannedMinutes; }, 0);
        var totalRemaining = subjectStats.reduce(function (sum, subject) { return sum + subject.remainingMinutes; }, 0);
        var totalCapacity = days.reduce(function (sum, day) { return sum + day.capacityMinutes; }, 0);
        return {
            days: days,
            subjects: subjectStats,
            totalPlannedMinutes: totalPlanned,
            totalRemainingMinutes: totalRemaining,
            availableMinutes: totalCapacity,
            shortage: totalRemaining > 0,
            shortTimeMode: subjects.some(function (subject) { return subject.dayCount > 0 && subject.dayCount < 5; })
        };
    }

    function rescheduleMissedSessions(plan, todayValue) {
        var nextPlan = JSON.parse(JSON.stringify(plan || {}));
        if (Array.isArray(nextPlan.days)) nextPlan.days.sort(function (a, b) {
            return String(a && a.date || '').localeCompare(String(b && b.date || ''));
        });
        var today = typeof todayValue === 'string' && parseLocalDate(todayValue) ?
            todayValue : localDateString(todayValue || new Date());
        if (!Array.isArray(nextPlan.days) || !Array.isArray(nextPlan.subjects)) {
            return { plan: nextPlan, movedMinutes: 0, remainingMinutes: 0, missedCount: 0 };
        }
        var missed = [];
        nextPlan.days.forEach(function (day) {
            if (!day || typeof day.date !== 'string' || day.date > today || !Array.isArray(day.sessions)) return;
            day.sessions.forEach(function (session) {
                if (session && !session.done && !session.rescheduled) missed.push({ session: session, sourceDate: day.date });
            });
        });
        var movedMinutes = 0;
        var remainingMinutes = 0;
        missed.forEach(function (missedItem) {
            var session = missedItem.session;
            var remaining = Number(session.minutes) || 0;
            var subject = nextPlan.subjects.find(function (item) { return item && item.id === session.subjectId; });
            if (!subject) {
                remainingMinutes += remaining;
                return;
            }
            var eligibleDates = nextPlan.days.filter(function (day) {
                return day && typeof day.date === 'string' && day.date < subject.examDate && Number(day.capacityMinutes) > 0;
            }).map(function (day) { return day.date; }).sort();
            var reviewDays = Math.max(1, Math.ceil(eligibleDates.length * 0.2));
            var reviewStartIndex = Math.max(0, eligibleDates.length - reviewDays);
            for (var i = 0; i < nextPlan.days.length && remaining > 0; i++) {
                var future = nextPlan.days[i];
                if (!future || typeof future.date !== 'string' || future.date <= today ||
                    future.date >= subject.examDate || !Array.isArray(future.sessions)) continue;
                var dayDate = parseLocalDate(future.date);
                if (!dayDate) continue;
                var weeklyHours = nextPlan.input && Array.isArray(nextPlan.input.weeklyHours) ? nextPlan.input.weeklyHours : [];
                var baseCapacity = Math.round((Number(weeklyHours[dayDate.getDay()]) || 0) * 60);
                var used = future.sessions.filter(function (item) { return item && !item.rescheduled; })
                    .reduce(function (sum, item) { return sum + (Number(item.minutes) || 0); }, 0);
                var extraAlready = Math.max(0, used - baseCapacity);
                var room = Math.max(0, baseCapacity + 30 - used);
                if (room <= 0 || extraAlready >= 30) continue;
                var subjectIds = new Set(future.sessions.filter(function (item) { return item && !item.rescheduled; })
                    .map(function (item) { return item.subjectId; }));
                if (!subjectIds.has(session.subjectId) && subjectIds.size >= 2) continue;
                var chunk = Math.min(30, room, remaining, 30 - extraAlready);
                if (chunk <= 0) continue;
                var targetType = session.type;
                var targetDayIndex = eligibleDates.indexOf(future.date);
                if (targetType === 'foundation' && targetDayIndex >= reviewStartIndex) targetType = 'review';
                future.sessions.push({
                    id: session.id + ':moved:' + future.date + ':' + movedMinutes,
                    subjectId: session.subjectId,
                    subjectName: session.subjectName,
                    topicId: session.topicId,
                    topicName: session.topicName,
                    minutes: chunk,
                    type: targetType,
                    done: false,
                    doneAt: null,
                    rescheduled: false,
                    movedFrom: missedItem.sourceDate
                });
                remaining -= chunk;
                movedMinutes += chunk;
            }
            if (remaining === 0) {
                session.rescheduled = true;
            } else {
                if (remaining < Number(session.minutes)) session.minutes = remaining;
                remainingMinutes += remaining;
            }
        });
        nextPlan.shortage = Boolean(nextPlan.shortage || remainingMinutes > 0);
        return { plan: nextPlan, movedMinutes: movedMinutes, remainingMinutes: remainingMinutes, missedCount: missed.length };
    }

    function buildReason(subject) {
        var difficultyText = { easy: 'منخفضة', medium: 'متوسطة', hard: 'مرتفعة' }[subject.difficulty] || 'متوسطة';
        var levelText = { weak: 'ضعيف', medium: 'متوسط', good: 'جيد' }[subject.level] || 'متوسط';
        var examDate = formatDate(subject.examDate, { day: 'numeric', month: 'long', year: 'numeric' });
        return 'يراعي التوزيع أن صعوبة المادة ' + difficultyText + '، وأن مستواك الحالي فيها ' + levelText + '، إلى جانب موعد اختبارها في ' + examDate + '.';
    }

    var api = {
        buildStudyPlan: buildStudyPlan,
        rescheduleMissedSessions: rescheduleMissedSessions,
        preserveProgress: preserveProgress,
        localDateString: localDateString,
        addDays: addDays,
        formatHours: formatHours,
        formatDayCount: formatDayCount
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (global) global.HayyizStudyPlanner = api;

    if (typeof document === 'undefined') return;

    function validStoredPlan(plan) {
        if (!plan || typeof plan !== 'object' || !Array.isArray(plan.days) || plan.days.length > 366 ||
            !Array.isArray(plan.subjects) || !plan.input || !Array.isArray(plan.input.weeklyHours) ||
            plan.input.weeklyHours.length !== 7 || !Array.isArray(plan.input.subjects)) return false;
        if (!plan.days.every(function (day) {
            return day && parseLocalDate(day.date) && Array.isArray(day.sessions) && day.sessions.length <= 300 &&
                day.sessions.every(function (session) {
                    return session && typeof session.id === 'string' && typeof session.subjectName === 'string' &&
                        typeof session.topicName === 'string' && Number.isFinite(Number(session.minutes)) &&
                        Number(session.minutes) > 0 && Number(session.minutes) <= 180 &&
                        ['foundation', 'review', 'practice'].includes(session.type) &&
                        typeof session.done === 'boolean' && typeof session.rescheduled === 'boolean';
                });
        })) return false;
        return plan.subjects.every(function (subject) {
            return subject && typeof subject.name === 'string' && Array.isArray(subject.focusTopics) &&
                Array.isArray(subject.postponed) && Array.isArray(subject.remainingTopics);
        });
    }

    function safeRead() {
        try {
            var storage = global.hayyizStorage || global.localStorage;
            var raw = storage.getItem(STORAGE_KEY);
            if (!raw) return null;
            var parsed = JSON.parse(raw);
            if (!parsed || parsed.version !== 2 || !parsed.input ||
                !Array.isArray(parsed.input.weeklyHours) || parsed.input.weeklyHours.length !== 7 ||
                !Array.isArray(parsed.input.subjects) || parsed.input.subjects.length > 15) return null;
            parsed.plan = validStoredPlan(parsed.plan) ? parsed.plan : null;
            return parsed;
        } catch (error) {
            return null;
        }
    }

    function safeWrite(value) {
        try {
            var storage = global.hayyizStorage || global.localStorage;
            storage.setItem(STORAGE_KEY, JSON.stringify(value));
            return true;
        } catch (error) {
            return false;
        }
    }

    function element(tag, className, text) {
        var node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = text;
        return node;
    }

    var fieldSequence = 0;
    function appendField(parent, labelText, input) {
        var wrap = element('div', 'sp2-field');
        if (!input.id) input.id = 'sp2-field-' + (++fieldSequence);
        var label = element('label', '', labelText);
        label.htmlFor = input.id;
        wrap.appendChild(label);
        wrap.appendChild(input);
        parent.appendChild(wrap);
        return wrap;
    }

    function textInput(value, placeholder, label) {
        var input = element('input', 'sp2-input');
        input.type = 'text';
        input.value = value || '';
        input.placeholder = placeholder || '';
        input.setAttribute('aria-label', label);
        input.autocomplete = 'off';
        input.maxLength = 120;
        return input;
    }

    function dateInput(value, minDate, maxDate, label) {
        var input = element('input', 'sp2-input');
        input.type = 'date';
        input.value = value || '';
        input.min = minDate;
        input.max = maxDate;
        input.setAttribute('aria-label', label);
        return input;
    }

    function selectInput(options, value, label) {
        var input = element('select', 'sp2-input');
        input.setAttribute('aria-label', label);
        options.forEach(function (option) {
            var item = element('option', '', option.label);
            item.value = option.value;
            input.appendChild(item);
        });
        input.value = value;
        return input;
    }

    function createButton(text, className, label) {
        var button = element('button', className || 'sp2-button', text);
        button.type = 'button';
        button.setAttribute('aria-label', label || text);
        return button;
    }

    function formatHourCount(count) {
        if (count === 1) return 'ساعة واحدة';
        if (count === 2) return 'ساعتان';
        if (count >= 3 && count <= 10) return count + ' ساعات';
        return count + ' ساعة';
    }

    function formatMinuteCount(count) {
        if (count === 1) return 'دقيقة واحدة';
        if (count === 2) return 'دقيقتان';
        if (count >= 3 && count <= 10) return count + ' دقائق';
        return count + ' دقيقة';
    }

    function formatHours(minutes) {
        var value = Math.max(0, Math.round(Number(minutes) || 0));
        var hours = Math.floor(value / 60);
        var rest = value % 60;
        if (!hours) return formatMinuteCount(rest);
        if (!rest) return formatHourCount(hours);
        return formatHourCount(hours) + ' و' + formatMinuteCount(rest);
    }

    function formatDayCount(value) {
        var count = Math.max(0, Math.floor(Number(value) || 0));
        if (count === 1) return 'يوم واحد';
        if (count === 2) return 'يومان';
        if (count >= 3 && count <= 10) return count + ' أيام';
        if (count >= 11 && count <= 99) return count + ' يومًا';
        return count + ' يوم';
    }

    function formatDate(date, options) {
        var parsed = parseLocalDate(date);
        return parsed ? parsed.toLocaleDateString('ar-SA-u-ca-gregory', options || { weekday: 'long', day: 'numeric', month: 'long' }) : date;
    }

    function downloadFile(name, content, type) {
        try {
            var blob = new Blob([content], { type: type });
            var url = URL.createObjectURL(blob);
            var link = element('a');
            link.href = url;
            link.download = name;
            link.hidden = true;
            document.body.appendChild(link);
            link.click();
            link.remove();
            global.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        } catch (error) {
            showStatus('تعذّر إنشاء الملف في هذا المتصفح. جرّب استخدام متصفح آخر.', true);
        }
    }

    var initial = safeRead();
    var savedSubjects = initial && Array.isArray(initial.input && initial.input.subjects) ? initial.input.subjects : [];
    var state = {
        availability: initial && Array.isArray(initial.input && initial.input.weeklyHours) ?
            initial.input.weeklyHours.slice(0, 7).map(function (hours) { return Number.isFinite(Number(hours)) ? Math.max(0, Math.min(16, Number(hours))) : 0; }) :
            [3, 3, 3, 3, 3, 4, 4],
        subjects: savedSubjects.filter(function (subject) { return subject && typeof subject === 'object'; }).slice(0, 15).map(function (subject) {
            return {
                id: String(subject.id || makeId('subject')),
                name: typeof subject.name === 'string' ? subject.name.slice(0, 100) : '',
                examDate: typeof subject.examDate === 'string' ? subject.examDate : '',
                difficulty: ['easy', 'medium', 'hard'].includes(subject.difficulty) ? subject.difficulty : 'medium',
                level: ['weak', 'medium', 'good'].includes(subject.level) ? subject.level : 'medium',
                topics: (Array.isArray(subject.topics) ? subject.topics : []).filter(function (topic) {
                    return topic && typeof topic === 'object' && typeof topic.name === 'string';
                }).slice(0, 100).map(function (topic) {
                    return { id: String(topic.id || makeId('topic')), name: topic.name.slice(0, 120), difficulty: ['easy', 'medium', 'hard'].includes(topic.difficulty) ? topic.difficulty : '' };
                })
            };
        }),
        plan: initial && initial.plan && Array.isArray(initial.plan.days) ? initial.plan : null,
        selectedDate: initial && typeof initial.selectedDate === 'string' ? initial.selectedDate : ''
    };
    if (state.subjects.length === 0) state.subjects = [newSubject()];
    // Older empty configurations may have persisted seven zero-hour days; use the suggested starting point.
    if (!state.availability.some(function (hours) { return hours > 0; })) state.availability = [3, 3, 3, 3, 3, 4, 4];
    var nodes = {
        week: document.getElementById('sp2-week-hours'),
        subjects: document.getElementById('sp-subjects-list'),
        addSubject: document.getElementById('sp-add-subject-btn'),
        generate: document.getElementById('sp-generate-plan-btn'),
        error: document.getElementById('sp2-error'),
        status: document.getElementById('sp2-storage-status'),
        empty: document.getElementById('sp2-empty-state'),
        planView: document.getElementById('sp2-plan-view'),
        dayNav: document.getElementById('sp2-day-nav'),
        dayView: document.getElementById('sp2-day-view'),
        printDays: document.getElementById('sp2-print-days'),
        metrics: document.getElementById('sp2-metrics'),
        progress: document.getElementById('sp2-progress'),
        subjectProgress: document.getElementById('sp2-subject-progress'),
        why: document.getElementById('sp2-why'),
        warning: document.getElementById('sp2-warning'),
        adopt: document.getElementById('sp-adopt-plan'),
        newPlan: document.getElementById('sp2-new-plan'),
        deletePlan: document.getElementById('sp2-delete-plan'),
        exportJson: document.getElementById('sp2-export-json'),
        importJson: document.getElementById('sp2-import-json'),
        importFile: document.getElementById('sp2-import-file'),
        exportCalendar: document.getElementById('sp2-export-calendar'),
        sharePlan: document.getElementById('sp2-share-plan'),
        print: document.getElementById('sp2-print'),
        missToday: document.getElementById('sp2-miss-today'),
        recalculate: document.getElementById('sp2-recalculate')
    };

    function newSubject() {
        return { id: makeId('subject'), name: '', examDate: '', difficulty: 'medium', level: 'medium', topics: [] };
    }

    function snapshotInput() {
        return {
            weeklyHours: state.availability.map(function (value) { return Math.max(0, Number(value) || 0); }),
            subjects: state.subjects.map(function (subject) {
                return {
                    id: String(subject.id),
                    name: String(subject.name || '').trim(),
                    examDate: String(subject.examDate || ''),
                    difficulty: subject.difficulty || 'medium',
                    level: subject.level || 'medium',
                    topics: (Array.isArray(subject.topics) ? subject.topics : []).map(function (topic) {
                        return { id: String(topic.id || makeId('topic')), name: String(topic.name || '').trim(), difficulty: topic.difficulty || '' };
                    }).filter(function (topic) { return topic.name; })
                };
            })
        };
    }

    function setStatus(message, isError) {
        if (!nodes.status) return;
        nodes.status.textContent = message;
        nodes.status.classList.toggle('is-error', Boolean(isError));
    }

    function showStatus(message, isError) {
        if (nodes.error) {
            nodes.error.textContent = message;
            nodes.error.hidden = !isError;
        }
        setStatus(isError ? '' : message, isError);
    }

    function persist() {
        var saved = safeWrite({ version: 2, input: snapshotInput(), plan: state.plan, selectedDate: state.selectedDate });
        if (!saved) setStatus('تعذّر حفظ الخطة على هذا الجهاز؛ قد يكون التخزين المحلي معطّلًا أو ممتلئًا. صدّر نسخة JSON للاحتفاظ بها.', true);
        return saved;
    }

    function renderAvailability() {
        if (!nodes.week) return;
        nodes.week.replaceChildren();
        DAY_NAMES.forEach(function (day, index) {
            var field = element('div', 'sp2-day-field');
            var label = element('label', '', day);
            var input = element('input', 'sp2-input');
            input.type = 'number';
            input.min = '0';
            input.max = '16';
            input.step = '0.5';
            input.inputMode = 'decimal';
            input.value = Number(state.availability[index]) > 0 ? String(state.availability[index]) : '';
            input.placeholder = '0';
            input.setAttribute('aria-label', 'عدد ساعات المذاكرة يوم ' + day);
            label.appendChild(input);
            field.appendChild(label);
            input.addEventListener('input', function () {
                state.availability[index] = input.value === '' ? 0 : Number(input.value);
                persist();
            });
            nodes.week.appendChild(field);
        });
    }

    function renderSubjects() {
        if (!nodes.subjects) return;
        // Re-rendering after topic edits must not collapse the section the student is using.
        var openAdvancedSections = Array.from(nodes.subjects.querySelectorAll('.sp2-subject-options'))
            .map(function (section) { return section.open; });
        nodes.subjects.replaceChildren();
        var today = localDateString(new Date());
        var maxDate = addDays(today, 366);
        state.subjects.forEach(function (subject, index) {
            var card = element('fieldset', 'sp2-subject-card');
            var top = element('div', 'sp2-subject-head');
            top.appendChild(element('legend', 'sp2-subject-title', 'المادة ' + (index + 1)));
            var remove = createButton('حذف المادة', 'sp2-remove', 'حذف المادة ' + (index + 1));
            remove.disabled = state.subjects.length <= 1;
            remove.addEventListener('click', function () {
                state.subjects = state.subjects.filter(function (item) { return item.id !== subject.id; });
                renderSubjects();
                persist();
            });
            top.appendChild(remove);
            card.appendChild(top);

            var grid = element('div', 'sp2-subject-grid');
            var name = textInput(subject.name, 'مثال: الرياضيات', 'اسم المادة');
            name.required = true;
            name.maxLength = 80;
            appendField(grid, 'اسم المادة', name);
            var exam = dateInput(subject.examDate, addDays(today, 1), maxDate, 'تاريخ اختبار المادة');
            appendField(grid, 'تاريخ الاختبار', exam);
            card.appendChild(grid);

            name.addEventListener('input', function () { subject.name = name.value; persist(); });
            exam.addEventListener('change', function () { subject.examDate = exam.value; persist(); });

            var advanced = element('details', 'sp2-subject-options');
            advanced.open = openAdvancedSections[index] === true;
            advanced.appendChild(element('summary', '', 'الصعوبة والمستوى والفصول'));
            var advancedGrid = element('div', 'sp2-subject-grid');
            var difficulty = selectInput([
                { value: 'easy', label: 'سهلة' }, { value: 'medium', label: 'متوسطة' }, { value: 'hard', label: 'صعبة' }
            ], subject.difficulty, 'صعوبة المادة');
            appendField(advancedGrid, 'صعوبة المادة', difficulty);
            var level = selectInput([
                { value: 'weak', label: 'ضعيف' }, { value: 'medium', label: 'متوسط' }, { value: 'good', label: 'جيد' }
            ], subject.level, 'مستواي الحالي في المادة');
            appendField(advancedGrid, 'مستواي الحالي', level);
            advanced.appendChild(advancedGrid);
            difficulty.addEventListener('change', function () { subject.difficulty = difficulty.value; persist(); });
            level.addEventListener('change', function () { subject.level = level.value; persist(); });

            var topicHeader = element('div', 'sp2-topic-header');
            topicHeader.appendChild(element('strong', '', 'الفصول والموضوعات (اختياري)'));
            var addTopic = createButton('إضافة فصل', 'sp2-button sp2-button-light', 'إضافة فصل للمادة ' + (index + 1));
            topicHeader.appendChild(addTopic);
            advanced.appendChild(topicHeader);
            var topics = element('div', 'sp2-topics');
            (subject.topics || []).forEach(function (topic, topicIndex) {
                var row = element('div', 'sp2-topic-row');
                var topicName = textInput(topic.name, 'اسم الفصل أو الموضوع', 'اسم الفصل');
                topicName.maxLength = 120;
                var topicDifficulty = selectInput([
                    { value: '', label: 'حسب صعوبة المادة' },
                    { value: 'easy', label: 'سهل' },
                    { value: 'medium', label: 'متوسط' },
                    { value: 'hard', label: 'صعب' }
                ], topic.difficulty || '', 'صعوبة الفصل');
                var removeTopic = createButton('إزالة', 'sp2-remove-topic', 'إزالة الفصل ' + (topicIndex + 1));
                row.appendChild(topicName);
                row.appendChild(topicDifficulty);
                row.appendChild(removeTopic);
                topicName.addEventListener('input', function () { topic.name = topicName.value; persist(); });
                topicDifficulty.addEventListener('change', function () { topic.difficulty = topicDifficulty.value; persist(); });
                removeTopic.addEventListener('click', function () {
                    subject.topics = subject.topics.filter(function (item) { return item.id !== topic.id; });
                    renderSubjects();
                    persist();
                });
                topics.appendChild(row);
            });
            addTopic.addEventListener('click', function () {
                subject.topics = Array.isArray(subject.topics) ? subject.topics : [];
                subject.topics.push({ id: makeId('topic'), name: '', difficulty: '' });
                renderSubjects();
                persist();
                var fields = nodes.subjects.querySelectorAll('.sp2-topic-row input');
                if (fields.length) fields[fields.length - 1].focus();
            });
            advanced.appendChild(topics);
            card.appendChild(advanced);
            nodes.subjects.appendChild(card);
        });
    }

    function collectAndValidate() {
        var input = snapshotInput();
        if (input.weeklyHours.some(function (hours) { return !Number.isFinite(hours) || hours < 0 || hours > 16; })) {
            return { error: 'أدخل عدد ساعات بين 0 و16 لكل يوم.' };
        }
        if (!input.weeklyHours.some(function (hours) { return hours > 0; })) {
            return { error: 'حدّد ساعة واحدة على الأقل في يوم واحد.' };
        }
        if (!input.subjects.length || input.subjects.length > 15) return { error: 'أضف مادة واحدة على الأقل، وبحد أقصى 15 مادة.' };
        var today = localDateString(new Date());
        var names = new Set();
        for (var i = 0; i < input.subjects.length; i++) {
            var subject = input.subjects[i];
            if (!subject.name) return { error: 'أدخل اسمًا لكل مادة قبل حساب الخطة.' };
            if (subject.name.length > 80) return { error: 'يجب ألا يتجاوز اسم المادة 80 حرفًا.' };
            if (subject.topics.some(function (topic) { return topic.name.length > 120; })) {
                return { error: 'يجب ألا يتجاوز اسم الفصل 120 حرفًا.' };
            }
            var nameKey = subject.name.toLocaleLowerCase();
            if (names.has(nameKey)) return { error: 'توجد مادتان بالاسم نفسه. اجمعهما في مادة واحدة أو غيّر اسم إحداهما.' };
            names.add(nameKey);
            if (!parseLocalDate(subject.examDate) || daysBetween(today, subject.examDate) < 1) {
                return { error: 'حدّد لكل مادة موعد اختبار يقع بعد اليوم.' };
            }
            if (daysBetween(today, subject.examDate) > 366) return { error: 'لا يمكن إنشاء خطة لاختبار يبعد موعده أكثر من سنة عن اليوم.' };
            if (subject.topics.length > 100) return { error: 'لا يمكن إضافة أكثر من 100 فصل للمادة الواحدة.' };
        }
        return { input: input };
    }

    function preserveProgress(newPlan, previousPlan) {
        if (!previousPlan) return newPlan;
        var prior = new Map();
        function progressKey(session) {
            return String(session.id || '').split(':moved:')[0];
        }
        (previousPlan.days || []).forEach(function (day) {
            (day.sessions || []).forEach(function (session) {
                if (!session.done || session.rescheduled) return;
                var key = progressKey(session);
                var record = prior.get(key) || { minutes: 0, doneAt: session.doneAt || null };
                record.minutes += Math.max(0, Number(session.minutes) || 0);
                record.doneAt = session.doneAt || record.doneAt;
                prior.set(key, record);
            });
        });
        newPlan.days.forEach(function (day) {
            day.sessions.forEach(function (session) {
                var key = progressKey(session);
                var record = prior.get(key);
                if (record && record.minutes >= session.minutes) {
                    session.done = true;
                    session.doneAt = record.doneAt;
                    record.minutes -= session.minutes;
                }
            });
        });
        newPlan.adoptedTargets = previousPlan.adoptedTargets || {};
        return newPlan;
    }

    function computePlan(keepProgress) {
        var validation = collectAndValidate();
        if (validation.error) {
            if (nodes.error) {
                nodes.error.textContent = validation.error;
                nodes.error.hidden = false;
            }
            if (nodes.planView) nodes.planView.hidden = true;
            if (nodes.empty) nodes.empty.hidden = false;
            return false;
        }
        var previous = state.plan;
        var result = buildStudyPlan(validation.input, new Date());
        result.id = previous && previous.id ? previous.id : makeId('plan');
        result.createdAt = previous && previous.createdAt ? previous.createdAt : new Date().toISOString();
        result.adoptedTargets = previous && previous.adoptedTargets ? Object.assign({}, previous.adoptedTargets) : {};
        state.plan = keepProgress ? preserveProgress(result, previous) : result;
        state.plan.input = validation.input;
        state.selectedDate = state.plan.days.some(function (day) { return day.date === state.selectedDate; }) ? state.selectedDate :
            (state.plan.days.find(function (day) { return day.sessions.length; }) || state.plan.days[0] || {}).date || '';
        if (nodes.error) nodes.error.hidden = true;
        renderPlan();
        persist();
        // Analytics counts only the first plan; recalculation/re-creation with a
        // saved plan present is not a new study_plan_create.
        if (!previous) global.dispatchEvent(new Event('hayyiz:study-plan-created'));
        return true;
    }

    function getActiveSessions(plan) {
        var result = [];
        (plan.days || []).forEach(function (day) {
            (day.sessions || []).forEach(function (session) {
                if (!session.rescheduled) result.push(session);
            });
        });
        return result;
    }

    function completedMinutes(sessions) {
        return sessions.filter(function (session) { return session.done && !session.rescheduled; })
            .reduce(function (sum, session) { return sum + (Number(session.minutes) || 0); }, 0);
    }

    function streakCount(sessions) {
        var completedDays = new Set(sessions.filter(function (session) { return session.done && session.doneAt; }).map(function (session) { return session.doneAt; }));
        var today = localDateString(new Date());
        var start = completedDays.has(today) ? today : addDays(today, -1);
        var count = 0;
        while (start && completedDays.has(start)) {
            count++;
            start = addDays(start, -1);
        }
        return count;
    }

    function renderPlan() {
        if (!state.plan || !nodes.planView || !nodes.empty) return;
        nodes.empty.hidden = true;
        nodes.planView.hidden = false;
        var sessions = getActiveSessions(state.plan);
        var total = sessions.reduce(function (sum, session) { return sum + (Number(session.minutes) || 0); }, 0);
        var done = completedMinutes(sessions);
        var percent = total ? Math.round(done / total * 100) : 0;
        nodes.metrics.replaceChildren();
        [
            ['أيام الخطة', String(state.plan.days.length)],
            ['الساعات المجدولة', formatHours(total)],
            ['الساعات المنجزة', formatHours(done)],
            ['سلسلة الالتزام', formatDayCount(streakCount(sessions))]
        ].forEach(function (metric) {
            var box = element('div', 'sp2-metric');
            box.appendChild(element('strong', '', metric[1]));
            box.appendChild(element('span', '', metric[0]));
            nodes.metrics.appendChild(box);
        });

        nodes.progress.replaceChildren();
        nodes.progress.appendChild(element('div', 'sp2-progress-label', 'التقدم العام: أنجزت ' + formatHours(done) + ' من ' + formatHours(total)));
        var bar = element('div', 'sp2-progress-track');
        var fill = element('span', 'sp2-progress-fill');
        fill.style.width = percent + '%';
        fill.setAttribute('role', 'progressbar');
        fill.setAttribute('aria-valuenow', String(percent));
        fill.setAttribute('aria-valuemin', '0');
        fill.setAttribute('aria-valuemax', '100');
        fill.setAttribute('aria-label', 'التقدم العام ' + percent + ' بالمئة');
        bar.appendChild(fill);
        nodes.progress.appendChild(bar);

        nodes.subjectProgress.replaceChildren();
        state.plan.subjects.forEach(function (subject) {
            var subjectSessions = sessions.filter(function (session) { return session.subjectId === subject.id; });
            var subjectDone = completedMinutes(subjectSessions);
            var subjectTotal = subjectSessions.reduce(function (sum, session) { return sum + session.minutes; }, 0);
            var row = element('div', 'sp2-subject-progress-row');
            var head = element('div', 'sp2-progress-label');
            head.appendChild(element('strong', '', subject.name));
            head.appendChild(element('span', '', 'أنجزت ' + formatHours(subjectDone) + ' من ' + formatHours(subjectTotal)));
            row.appendChild(head);
            var subjectBar = element('div', 'sp2-progress-track');
            var subjectFill = element('span', 'sp2-progress-fill');
            subjectFill.style.width = (subjectTotal ? Math.round(subjectDone / subjectTotal * 100) : 0) + '%';
            subjectBar.appendChild(subjectFill);
            row.appendChild(subjectBar);
            nodes.subjectProgress.appendChild(row);
        });

        nodes.warning.replaceChildren();
        var hasPostponedTopics = state.plan.subjects.some(function (subject) {
            return subject.postponed && subject.postponed.length;
        });
        if (state.plan.shortage || state.plan.shortTimeMode || hasPostponedTopics) {
            var warning = element('div', 'sp2-warning-box');
            if (state.plan.shortage) {
                warning.appendChild(element('strong', '', 'قد لا يكفي الوقت لإنهاء جميع الموضوعات'));
                warning.appendChild(element('p', '', 'بحسب التقدير التقريبي الذي يعتمد على الصعوبة ومستواك الحالي وعدد الفصول، قد لا تكفي الساعات المتاحة لإنهاء جميع الموضوعات المختارة. ابدأ بالمواد الأضعف والأقرب اختبارًا، وراجع قائمة الأولويات المؤجلة.'));
            } else {
                warning.appendChild(element('strong', '', 'خطة مركّزة للوقت القصير'));
                warning.appendChild(element('p', '', 'يركّز الجدول على الفصول الأعلى أولوية وفق تقدير الصعوبة ومستواك الحالي. لا تدخل الفصول المؤجلة في الوقت المجدول؛ راجعها يدويًا إذا توفر وقت إضافي.'));
            }
            state.plan.subjects.forEach(function (subject) {
                if (subject.focusTopics && subject.focusTopics.length) {
                    warning.appendChild(element('p', '', subject.name + ': الفصول ذات الأولوية: ' + subject.focusTopics.join('، ')));
                }
                if (subject.postponed && subject.postponed.length) {
                    warning.appendChild(element('p', '', subject.name + ': تُؤجّل الفصول الأقل أولوية: ' + subject.postponed.join('، ')));
                }
                if (subject.remainingTopics && subject.remainingTopics.length) {
                    warning.appendChild(element('p', '', subject.name + ': لم تتسع الخطة لجدولة الفصول التالية: ' + subject.remainingTopics.join('، ')));
                }
            });
            nodes.warning.appendChild(warning);
        }

        nodes.why.replaceChildren();
        state.plan.subjects.forEach(function (subject) {
            var item = element('li', '', subject.name + ': ' + subject.reason + ' خُصص لهذه المادة ' + formatHours(subject.plannedMinutes) + ' من إجمالي وقت الخطة.');
            nodes.why.appendChild(item);
        });
        renderDayNavigation();
        renderDay();
        renderPrintSchedule();
    }

    function renderPrintSchedule() {
        if (!nodes.printDays) return;
        nodes.printDays.replaceChildren();
        state.plan.days.forEach(function (day) {
            var sessions = day.sessions.filter(function (session) { return !session.rescheduled; });
            if (!sessions.length) return;
            var section = element('section', 'sp2-print-day');
            section.appendChild(element('h3', '', formatDate(day.date)));
            var list = element('ul', 'sp2-print-sessions');
            sessions.forEach(function (session) {
                var text = session.subjectName + (session.topicName ? ' · ' + session.topicName : '') +
                    ' · ' + formatHours(session.minutes) + ' · ' + TYPE_LABELS[session.type] +
                    (session.done ? ' · منجزة' : '') +
                    (session.movedFrom ? ' · أُعيدت من ' + formatDate(session.movedFrom) : '');
                list.appendChild(element('li', '', text));
            });
            section.appendChild(list);
            nodes.printDays.appendChild(section);
        });
    }

    function renderDayNavigation() {
        nodes.dayNav.replaceChildren();
        state.plan.days.forEach(function (day) {
            if (day.capacityMinutes <= 0 && !day.sessions.length) return;
            var button = createButton(formatDate(day.date, { weekday: 'short', day: 'numeric', month: 'short' }), 'sp2-day-tab', 'عرض جلسات ' + formatDate(day.date));
            button.classList.toggle('is-selected', day.date === state.selectedDate);
            button.classList.toggle('is-today', day.date === localDateString(new Date()));
            button.setAttribute('aria-pressed', String(day.date === state.selectedDate));
            button.addEventListener('click', function () {
                state.selectedDate = day.date;
                renderDayNavigation();
                renderDay();
                persist();
            });
            nodes.dayNav.appendChild(button);
        });
    }

    function renderDay() {
        var day = state.plan.days.find(function (item) { return item.date === state.selectedDate; });
        nodes.dayView.replaceChildren();
        if (!day) {
            nodes.dayView.appendChild(element('p', 'sp2-empty-day', 'لا توجد أيام مجدولة بعد.'));
            return;
        }
        var heading = element('div', 'sp2-day-heading');
        heading.appendChild(element('h3', '', formatDate(day.date)));
        if (day.date === localDateString(new Date())) heading.appendChild(element('span', 'sp2-today-tag', 'اليوم'));
        heading.appendChild(element('span', 'sp2-capacity', 'المتاح: ' + formatHours(day.capacityMinutes)));
        nodes.dayView.appendChild(heading);

        if (!day.sessions.length) {
            nodes.dayView.appendChild(element('p', 'sp2-empty-day', 'لا توجد جلسات مخططة لهذا اليوم. يمكنك استغلاله للراحة أو لمراجعة ما تحتاج إليه.'));
            return;
        }
        var list = element('div', 'sp2-session-list');
        day.sessions.forEach(function (session) {
            var card = element('article', 'sp2-session-card');
            card.classList.toggle('is-done', Boolean(session.done));
            card.classList.toggle('is-rescheduled', Boolean(session.rescheduled));
            var info = element('div', 'sp2-session-info');
            info.appendChild(element('strong', 'sp2-session-subject', session.subjectName));
            if (session.topicName) info.appendChild(element('span', 'sp2-session-topic', session.topicName));
            info.appendChild(element('span', 'sp2-session-meta', formatHours(session.minutes) + ' · ' + TYPE_LABELS[session.type]));
            if (session.rescheduled) info.appendChild(element('span', 'sp2-session-state', 'أُعيدت جدولة هذه الجلسة'));
            card.appendChild(info);
            var actions = element('div', 'sp2-session-actions');
            if (!session.rescheduled) {
                var doneButton = createButton(session.done ? 'إلغاء تسجيل الإنجاز' : 'تمت', 'sp2-button sp2-done-button', (session.done ? 'إلغاء تسجيل إنجاز' : 'تسجيل إنجاز') + ' جلسة ' + session.subjectName);
                doneButton.setAttribute('aria-pressed', String(Boolean(session.done)));
                doneButton.addEventListener('click', function () {
                    session.done = !session.done;
                    session.doneAt = session.done ? localDateString(new Date()) : null;
                    persist();
                    renderPlan();
                });
                actions.appendChild(doneButton);
                var timerButton = createButton('ابدأ الجلسة', 'sp2-button sp2-button-light', 'ابدأ جلسة ' + session.subjectName);
                timerButton.addEventListener('click', function () {
                    var label = 'جلسة مذاكرة: ' + session.subjectName + (session.topicName ? ' · ' + session.topicName : '');
                    var params = new URLSearchParams();
                    params.set('task', label);
                    params.set('sessionMinutes', String(Math.min(180, Math.max(1, session.minutes))));
                    global.location.href = 'pomodoro.html?' + params.toString();
                });
                actions.appendChild(timerButton);
            }
            card.appendChild(actions);
            list.appendChild(card);
        });
        nodes.dayView.appendChild(list);
    }

    function rescheduleMissedDay() {
        if (!state.plan) return;
        var today = localDateString(new Date());
        var result;
        try {
            result = rescheduleMissedSessions(state.plan, today);
        } catch (error) {
            showStatus('تعذّرت إعادة جدولة الجلسات. صدّر نسخة JSON من خطتك، ثم حاول مرة أخرى.', true);
            return;
        }
        if (!result.missedCount) {
            showStatus('لا توجد جلسات فائتة حتى اليوم تحتاج إلى إعادة جدولة.', false);
            return;
        }
        state.plan = result.plan;
        showStatus(result.remainingMinutes > 0
            ? 'لم تتسع الأيام المتبقية لجميع الجلسات الفائتة. أُعيد توزيع ' + formatHours(result.movedMinutes) + '، وبقيت ' + formatHours(result.remainingMinutes) + ' دون موعد بديل.'
            : 'أُعيد توزيع الجلسات الفائتة، مع زيادة لا تتجاوز 30 دقيقة على السعة اليومية وبحد أقصى مادتين في اليوم.', result.remainingMinutes > 0);
        persist();
        renderPlan();
    }

    function sharePlanCard() {
        if (!state.plan) {
            showStatus('أنشئ الخطة أولًا قبل مشاركتها.', true);
            return;
        }
        if (typeof global.hayyizGenerateStudyPlanShareImage !== 'function') {
            showStatus('تعذّر تحميل بطاقة المشاركة. أعد تحميل الصفحة، ثم حاول مرة أخرى.', true);
            return;
        }
        var today = localDateString(new Date());
        var subjects = (state.plan.subjects || []).slice().sort(function (a, b) {
            return String(a.examDate || '').localeCompare(String(b.examDate || ''));
        });
        var nearestExamDays = null;
        subjects.forEach(function (subject) {
            var days = daysBetween(today, subject.examDate);
            if (days !== null && days >= 0 && (nearestExamDays === null || days < nearestExamDays)) nearestExamDays = days;
        });
        var shareText = 'هذي خطتي قبل الاختبار من حيز — سوِّ خطتك مجانًا: ' +
            'https://hayyze.pages.dev/study-planner?utm_source=share&utm_medium=share&utm_campaign=study_plan_card';
        if (nodes.sharePlan) nodes.sharePlan.disabled = true;
        function finish(message) {
            if (nodes.sharePlan) nodes.sharePlan.disabled = false;
            global.dispatchEvent(new Event('hayyiz:study-plan-shared'));
            showStatus(message, false);
        }
        function downloadCard(blob) {
            var url = URL.createObjectURL(blob);
            var link = element('a');
            link.href = url;
            link.download = 'hayyiz-study-plan.png';
            link.hidden = true;
            document.body.appendChild(link);
            link.click();
            link.remove();
            global.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
            if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(shareText).catch(function () {});
            }
            finish('نُزّلت بطاقة الخطة، ونُسخ رابط المشاركة إن أمكن.');
        }
        global.hayyizGenerateStudyPlanShareImage({
            planDays: state.plan.days.length,
            totalMinutes: state.plan.totalPlannedMinutes,
            nearestExamDays: nearestExamDays,
            subjects: subjects.map(function (subject) {
                return { name: subject.name, plannedMinutes: subject.plannedMinutes };
            })
        }).then(function (blob) {
            var file = null;
            try { file = new File([blob], 'hayyiz-study-plan.png', { type: 'image/png' }); } catch (error) { file = null; }
            if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
                return navigator.share({ title: 'خطتي قبل الاختبار — حيز', text: shareText, files: [file] })
                    .then(function () { finish('تمت مشاركة بطاقة الخطة.'); })
                    .catch(function (error) {
                        if (error && error.name === 'AbortError') {
                            if (nodes.sharePlan) nodes.sharePlan.disabled = false;
                            return;
                        }
                        downloadCard(blob);
                    });
            }
            downloadCard(blob);
            return null;
        }).catch(function () {
            if (nodes.sharePlan) nodes.sharePlan.disabled = false;
            showStatus('تعذّر إنشاء بطاقة الخطة في هذا المتصفح. جرّب استخدام متصفح آخر.', true);
        });
    }

    function downloadJSON() {
        if (!state.plan) {
            showStatus('أنشئ الخطة أولًا قبل تصديرها.', true);
            return;
        }
        var data = {
            app: 'hayyiz-study-planner',
            version: 2,
            exportedAt: new Date().toISOString(),
            input: state.plan.input || snapshotInput(),
            plan: state.plan
        };
        downloadFile('hayyiz-study-plan.json', JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
    }

    function importJSON(file) {
        if (!file || file.size > 2 * 1024 * 1024) {
            showStatus('اختر ملف JSON لا يتجاوز حجمه 2 ميجابايت.', true);
            return;
        }
        var reader = new FileReader();
        reader.onload = function () {
            try {
                var data = JSON.parse(String(reader.result || ''));
                if (!data || data.app !== 'hayyiz-study-planner' || data.version !== 2 || !data.input ||
                    !Array.isArray(data.input.subjects) || !Array.isArray(data.input.weeklyHours) ||
                    data.input.weeklyHours.length !== 7 || !data.plan || !Array.isArray(data.plan.days)) {
                    throw new Error('بنية ملف الخطة غير صحيحة.');
                }
                if (data.input.subjects.length < 1 || data.input.subjects.length > 15 || data.plan.days.length > 366) {
                    throw new Error('عدد المواد أو الأيام خارج الحدود المسموحة.');
                }
                if (!data.input.weeklyHours.every(function (hours) { return Number.isFinite(Number(hours)) && Number(hours) >= 0 && Number(hours) <= 16; })) {
                    throw new Error('قيم ساعات المذاكرة في ملف الخطة غير صالحة.');
                }
                var subjectIds = new Set();
                data.input.subjects.forEach(function (subject) {
                    if (!subject || typeof subject.id !== 'string' || !subject.id || subject.id.length > 128 ||
                        typeof subject.name !== 'string' || !subject.name.trim() || subject.name.length > 80 ||
                        !parseLocalDate(subject.examDate) || !['easy', 'medium', 'hard'].includes(subject.difficulty) ||
                        !['weak', 'medium', 'good'].includes(subject.level) || !Array.isArray(subject.topics) || subject.topics.length > 100 ||
                        subjectIds.has(subject.id)) throw new Error('بيانات إحدى المواد غير صالحة.');
                    subjectIds.add(subject.id);
                    subject.topics.forEach(function (topic) {
                        if (!topic || typeof topic.id !== 'string' || typeof topic.name !== 'string' || !topic.name.trim() ||
                            topic.name.length > 120 || !['', 'easy', 'medium', 'hard'].includes(topic.difficulty || '')) {
                            throw new Error('بيانات أحد الفصول غير صالحة.');
                        }
                    });
                });
                if (!Array.isArray(data.plan.subjects) || data.plan.subjects.length !== data.input.subjects.length ||
                    !Number.isFinite(Number(data.plan.totalPlannedMinutes)) || !Number.isFinite(Number(data.plan.totalRemainingMinutes)) ||
                    !Number.isFinite(Number(data.plan.availableMinutes)) || typeof data.plan.shortage !== 'boolean') {
                    throw new Error('بيانات ملخص تقدم المواد غير صالحة.');
                }
                data.plan.subjects.forEach(function (subject) {
                    if (!subject || !subjectIds.has(subject.id) || typeof subject.name !== 'string' ||
                        !parseLocalDate(subject.examDate) ||
                        !['demandMinutes', 'plannedMinutes', 'remainingMinutes'].every(function (key) {
                            return Number.isFinite(Number(subject[key])) && Number(subject[key]) >= 0;
                        }) ||
                        !Array.isArray(subject.focusTopics) || !subject.focusTopics.every(function (name) { return typeof name === 'string'; }) ||
                        !Array.isArray(subject.postponed) || !subject.postponed.every(function (name) { return typeof name === 'string'; }) ||
                        !Array.isArray(subject.remainingTopics) || !subject.remainingTopics.every(function (name) { return typeof name === 'string'; }) ||
                        typeof subject.reason !== 'string') throw new Error('بيانات تقدم إحدى المواد غير صالحة.');
                });
                data.plan.days.forEach(function (day) {
                    if (!day || !parseLocalDate(day.date) || !Number.isFinite(Number(day.capacityMinutes)) ||
                        Number(day.capacityMinutes) < 0 || Number(day.capacityMinutes) > 960 ||
                        !Array.isArray(day.sessions) || day.sessions.length > 300) throw new Error('بيانات أحد الأيام غير صالحة.');
                    day.sessions.forEach(function (session) {
                        if (!session || typeof session.id !== 'string' || session.id.length > 240 ||
                            !subjectIds.has(session.subjectId) || typeof session.subjectName !== 'string' ||
                            session.subjectName.length > 80 || typeof session.topicName !== 'string' ||
                            session.topicName.length > 120 || !Number.isFinite(Number(session.minutes)) ||
                            Number(session.minutes) < 1 || Number(session.minutes) > 180 ||
                            !['foundation', 'review', 'practice'].includes(session.type) ||
                            typeof session.done !== 'boolean' || typeof session.rescheduled !== 'boolean' ||
                            (session.doneAt !== null && session.doneAt !== undefined && !parseLocalDate(session.doneAt)) ||
                            (session.movedFrom !== undefined && !parseLocalDate(session.movedFrom))) {
                            throw new Error('بيانات إحدى الجلسات غير صالحة.');
                        }
                    });
                });
                state.availability = data.input.weeklyHours.slice();
                state.subjects = data.input.subjects.map(function (subject) {
                    return {
                        id: String(subject.id || makeId('subject')),
                        name: subject.name,
                        examDate: subject.examDate,
                        difficulty: subject.difficulty,
                        level: subject.level,
                        topics: subject.topics.map(function (topic) {
                            return { id: String(topic.id || makeId('topic')), name: topic.name, difficulty: topic.difficulty || '' };
                        })
                    };
                });
                state.plan = data.plan;
                state.plan.input = data.input;
                state.selectedDate = state.plan.days[0] ? state.plan.days[0].date : '';
                renderAvailability();
                renderSubjects();
                renderPlan();
                persist();
                showStatus('تم استيراد الخطة وحفظها على هذا الجهاز.', false);
            } catch (error) {
                showStatus(error.message || 'تعذّر استيراد ملف الخطة.', true);
            }
        };
        reader.onerror = function () { showStatus('تعذّرت قراءة الملف المحدد.', true); };
        reader.readAsText(file, 'utf-8');
    }

    function icsEscape(value) {
        return String(value || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
    }

    function exportCalendar() {
        if (!state.plan) {
            showStatus('أنشئ الخطة أولًا قبل تصديرها.', true);
            return;
        }
        var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hayyiz//Study Planner//AR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
        state.plan.days.forEach(function (day) {
            day.sessions.filter(function (session) { return !session.rescheduled; }).forEach(function (session) {
                var nextDate = addDays(day.date, 1).replace(/-/g, '');
                lines.push('BEGIN:VEVENT');
                lines.push('UID:' + icsEscape(session.id) + '@hayyze.pages.dev');
                lines.push('DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''));
                lines.push('DTSTART;VALUE=DATE:' + day.date.replace(/-/g, ''));
                lines.push('DTEND;VALUE=DATE:' + nextDate);
                lines.push('SUMMARY:' + icsEscape(session.subjectName + (session.topicName ? ' - ' + session.topicName : '')));
                lines.push('DESCRIPTION:' + icsEscape(TYPE_LABELS[session.type] + ' · المدة: ' + formatHours(session.minutes) + ' · يمكنك تحديد وقت الجلسة بعد استيراد ملف التقويم.'));
                lines.push('END:VEVENT');
            });
        });
        lines.push('END:VCALENDAR');
        downloadFile('hayyiz-study-plan.ics', lines.join('\r\n'), 'text/calendar;charset=utf-8');
        showStatus('تم تصدير ملف التقويم. ستظهر الجلسات كأحداث طوال اليوم؛ لأن المنظم لا يحدد ساعة بدء المذاكرة.', false);
    }

    function adoptIntoTasks() {
        if (!state.plan || typeof global.hayyizAdoptStudyPlan !== 'function') {
            showStatus('تعذّر تحميل تكامل المهام. أعد تحميل الصفحة، ثم حاول مرة أخرى.', true);
            return;
        }
        var inputSubjects = state.plan.input.subjects;
        var failures = [];
        inputSubjects.forEach(function (subject) {
            var sessions = getActiveSessions(state.plan).filter(function (session) { return session.subjectId === subject.id; });
            var minutes = sessions.reduce(function (sum, session) { return sum + session.minutes; }, 0);
            if (!minutes) return;
            var priority = subject.difficulty === 'hard' || subject.level === 'weak' ? 'high' :
                (subject.difficulty === 'easy' && subject.level === 'good' ? 'low' : 'medium');
            var existingId = state.plan.adoptedTargets && state.plan.adoptedTargets[subject.id];
            var result = global.hayyizAdoptStudyPlan({
                targetId: existingId || null,
                targetDate: subject.examDate,
                subjects: [{ name: subject.name, minutes: minutes, priority: priority }]
            });
            if (!result) failures.push(subject.name);
            else {
                state.plan.adoptedTargets = state.plan.adoptedTargets || {};
                state.plan.adoptedTargets[subject.id] = result.targetId;
            }
        });
        persist();
        showStatus(failures.length
            ? 'تعذرت إضافة المواد التالية إلى قائمة مهامك: ' + failures.join('، ') + '. تحقّق من مواعيد اختباراتها، ثم أعد المحاولة.'
            : 'أُضيفت المواد إلى قائمة مهامك بمواعيد اختبارات مستقلة، مع الاحتفاظ بالتقدم السابق.', failures.length > 0);
    }

    function resetForm() {
        state.availability = [3, 3, 3, 3, 3, 4, 4];
        state.subjects = [newSubject()];
        state.plan = null;
        state.selectedDate = '';
        renderAvailability();
        renderSubjects();
        renderPlanPlaceholder();
        persist();
    }

    function renderPlanPlaceholder() {
        if (nodes.planView) nodes.planView.hidden = true;
        if (nodes.empty) nodes.empty.hidden = false;
        if (nodes.error) nodes.error.hidden = true;
    }

    function wireEvents() {
        nodes.addSubject.addEventListener('click', function () {
            if (state.subjects.length >= 15) {
                showStatus('يمكنك إضافة 15 مادة كحد أقصى.', true);
                return;
            }
            state.subjects.push(newSubject());
            renderSubjects();
            persist();
            var last = nodes.subjects.querySelector('.sp2-subject-card:last-child input');
            if (last) last.focus();
        });
        document.getElementById('sp2-preset').addEventListener('click', function () {
            state.availability = [3, 3, 3, 3, 3, 4, 4];
            renderAvailability();
            persist();
        });
        nodes.generate.addEventListener('click', function () { computePlan(Boolean(state.plan)); });
        nodes.recalculate.addEventListener('click', function () { computePlan(true); });
        nodes.missToday.addEventListener('click', rescheduleMissedDay);
        nodes.adopt.addEventListener('click', adoptIntoTasks);
        nodes.newPlan.addEventListener('click', function () {
            if (state.plan && !global.confirm('سيؤدي بدء خطة جديدة إلى استبدال الخطة الحالية ومسح إنجازاتها. لن تُحذف المهام التي سبق اعتمادها في «مهامي». صدّر نسخة احتياطية قبل المتابعة إذا كنت تحتاج إلى الاحتفاظ بالخطة الحالية. هل تريد المتابعة؟')) return;
            resetForm();
            showStatus('بدأت خطة جديدة. أدخل مواعيد اختبارات المواد وحدّد ساعاتك المتاحة.', false);
        });
        nodes.deletePlan.addEventListener('click', function () {
            if (!state.plan) {
                showStatus('لا توجد خطة محفوظة لحذفها.', false);
                return;
            }
            if (!global.confirm('سيحذف هذا الإجراء جدول الخطة وإنجازاتها المحفوظة على هذا الجهاز فقط. لن تُحذف المهام التي سبق اعتمادها في «مهامي». هل تريد المتابعة؟')) return;
            state.plan = null;
            state.selectedDate = '';
            persist();
            renderPlanPlaceholder();
            showStatus('حُذفت الخطة الحالية من هذا الجهاز.', false);
        });
        nodes.exportJson.addEventListener('click', downloadJSON);
        nodes.importJson.addEventListener('click', function () { nodes.importFile.click(); });
        nodes.importFile.addEventListener('change', function () {
            var file = nodes.importFile.files && nodes.importFile.files[0];
            if (file) importJSON(file);
            nodes.importFile.value = '';
        });
        nodes.exportCalendar.addEventListener('click', exportCalendar);
        if (nodes.sharePlan) nodes.sharePlan.addEventListener('click', sharePlanCard);
        nodes.print.addEventListener('click', function () { global.print(); });
    }

    function init() {
        renderAvailability();
        renderSubjects();
        wireEvents();
        if (state.plan) {
            state.plan.days = state.plan.days.map(function (day) {
                day.sessions = day.sessions.map(function (session) {
                    session.rescheduled = Boolean(session.rescheduled);
                    return session;
                });
                return day;
            });
            if (!state.selectedDate || !state.plan.days.some(function (day) { return day.date === state.selectedDate; })) {
                state.selectedDate = (state.plan.days.find(function (day) { return day.sessions.length; }) || state.plan.days[0] || {}).date || '';
            }
            renderPlan();
        } else {
            renderPlanPlaceholder();
        }
        if (!safeWrite({ version: 2, input: snapshotInput(), plan: state.plan, selectedDate: state.selectedDate })) {
            setStatus('تعذّر الوصول إلى التخزين المحلي في هذه الجلسة؛ لذلك لم تُحفَظ الخطة. صدّر نسخة JSON للاحتفاظ بها.', true);
        } else {
            setStatus('تُحفَظ خطتك على هذا الجهاز فقط.', false);
        }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})(typeof window !== 'undefined' ? window : null);