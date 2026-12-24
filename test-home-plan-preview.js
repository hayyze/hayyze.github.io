const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

function createNode(tag) {
    return {
        tagName: tag.toUpperCase(), textContent: '', href: '', attributes: {}, children: [],
        append(...nodes) { this.children.push(...nodes); },
        appendChild(node) { this.children.push(node); return node; },
        replaceChildren(...nodes) { this.children = nodes; },
        setAttribute(name, value) { this.attributes[name] = String(value); },
        querySelector(selector) { return this.selectors[selector] || null; },
        querySelectorAll(selector) { return this.selectors[selector] || []; },
        selectors: {}
    };
}

const label = createNode('span');
const examName = createNode('strong');
const examLabel = createNode('span');
const examTiming = createNode('small');
const heading = createNode('h3');
const list = createNode('ul');
const action = createNode('a');
const root = createNode('aside');
root.selectors['.home-plan-preview-label'] = label;
root.selectors['.home-plan-exam > span, .home-plan-exam > strong, .home-plan-exam > small'] = [examLabel, examName, examTiming];
root.selectors['.home-plan-tasks h3'] = heading;
root.selectors['.home-plan-tasks ul'] = list;
root.selectors['.home-plan-focus-link'] = action;

const listeners = {};
let state = { today: '2026-12-24', exams: [], dailyPlan: [] };
const window = {
    addEventListener(name, callback) { (listeners[name] ||= []).push(callback); },
    hayyizStorage: { logicalKey: key => key }
};
const document = {
    querySelector(selector) { return selector === '.home-plan-preview' ? root : null; },
    createElement: createNode,
    addEventListener(name, callback) { (listeners[name] ||= []).push(callback); }
};
const context = vm.createContext({
    window, document, hayyizComputeStudentDecisionState: () => state,
    hayyizDaysUntil: date => Math.round((new Date(date + 'T12:00:00Z') - new Date('2026-12-24T12:00:00Z')) / 86400000),
    Number, String, Array, Math, Date
});
vm.runInContext(fs.readFileSync('home-plan-preview.js', 'utf8'), context);
const fire = name => (listeners[name] || []).forEach(callback => callback({ key: null }));

fire('DOMContentLoaded');
assert.equal(label.textContent, 'ابدأ من هنا');
assert.equal(root.attributes['aria-label'], 'إعداد خطة اليوم الدراسية');
assert.equal(list.children[0].children[0].textContent, 'لا توجد مهام موزعة لليوم بعد.');
assert.equal(action.href, 'study-planner.html');
assert.equal(action.textContent, 'أنشئ خطة مذاكرة');

state = {
    today: '2026-12-24',
    exams: [{ id: 'exam-1', name: 'رياضيات', date: '2026-12-27', done: false }],
    dailyPlan: [
        { task: { id: 'a', text: 'مراجعة الفصل الثالث' }, plannedMinutes: 45 },
        { task: { id: 'b', text: 'حل أسئلة سابقة' }, plannedMinutes: 30 },
        { task: { id: 'c', text: 'تلخيص الدرس' }, plannedMinutes: 25 },
        { task: { id: 'd', text: 'مهمة خارج المعاينة' }, plannedMinutes: 15 },
        { task: { id: 'e', text: 'مهمة غير موزعة' }, plannedMinutes: 0 }
    ]
};
fire('hayyiz:planning-changed');
assert.equal(label.textContent, 'خطة اليوم');
assert.equal(root.attributes['aria-label'], 'خطة اليوم الدراسية');
assert.equal(examName.textContent, 'رياضيات');
assert.equal(examTiming.textContent, 'بعد ٣ أيام');
assert.equal(list.children.length, 3);
assert.equal(list.children[0].children[0].textContent, 'مراجعة الفصل الثالث');
assert.equal(list.children[0].children[1].textContent, '٤٥ دقيقة');
assert.equal(action.href, 'pomodoro.html');

state.dailyPlan = [];
state.exams[0].done = true;
fire('hayyiz:summary-rendered');
assert.equal(examName.textContent, 'لا يوجد اختبار مسجل');
assert.equal(label.textContent, 'ابدأ من هنا');
console.log('Homepage live plan preview: empty state, real tasks, durations, nearest exam and refresh events PASSED');
