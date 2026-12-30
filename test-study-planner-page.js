/* test-study-planner-page.js - Validation script for Study Planner page */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('=== RUNNING STUDY PLANNER PAGE VALIDATION SUITE ===\n');

// 1. Verify File Existence
assert(fs.existsSync('study-planner.html'), 'study-planner.html must exist');
assert(fs.existsSync('study-planner.css'), 'study-planner.css must exist');
assert(fs.existsSync('study-planner.js'), 'study-planner.js must exist');
console.log('✅ PASS: study-planner.html, study-planner.css, and study-planner.js exist.');

// 2. Read study-planner.html Content
const htmlContent = fs.readFileSync('study-planner.html', 'utf8');

// Check H1 Count
const h1Matches = htmlContent.match(/<h1[^>]*>[\s\S]*?<\/h1>/gi);
assert(h1Matches && h1Matches.length === 1, `Expected exactly 1 <h1> tag, found ${h1Matches ? h1Matches.length : 0}`);
console.log('✅ PASS: Exactly 1 <h1> heading present in study-planner.html.');

// Check Canonical Tag
assert(htmlContent.includes('<link rel="canonical" href="https://hayyze.pages.dev/study-planner.html">'), 'Canonical URL tag must point to study-planner.html');
console.log('✅ PASS: Canonical tag correctly set to https://hayyze.pages.dev/study-planner.html.');

// Check CSS Import
assert(htmlContent.includes('study-planner.css'), 'study-planner.html must import study-planner.css');
assert(htmlContent.includes('href="style.css"') && htmlContent.includes('id="nav-links"'), 'Planner must reuse the existing accessible site navigation and styles');
console.log('✅ PASS: study-planner.html imports the shared navigation styles and preserves study-planner.css.');

// Check Restricted JS File Imports in study-planner.html
assert(htmlContent.includes('common.js'), 'study-planner.html must reuse the shared planning engine');
assert(!htmlContent.includes('sw.js'), 'study-planner.html must NOT import sw.js');
assert(!htmlContent.includes('supabase.js'), 'study-planner.html must NOT import supabase.js');
assert(!htmlContent.includes('sync.js'), 'study-planner.html must NOT import sync.js');
console.log('✅ PASS: study-planner.html reuses common.js without loading standalone cloud dependencies.');

// Check the V2 tool surface and retained explanatory content in static HTML
const requiredPhrases = [
    'منظم المذاكرة قبل الاختبار', // Intro Title
    'بيانات خطتك', // V2 planner input
    'جدول مذاكرتك اليومي', // V2 plan output
    'منهجية التخطيط: كيف يعمل هذا المنظم؟', // Methodology
    'كيف يقدّر المنظم وقت كل مادة؟',
    'كيف يراعي المنظم موعد الاختبار؟',
    'ماذا يحدث عندما يكون الاختبار قريبًا؟',
    'أمثلة تطبيقية', // Real Practical Examples
    'طالب أمامه 14 يومًا',
    'طالب أمامه 4 أيام فقط',
    'طالب أمامه 21 يومًا',
    'أخطاء شائعة في تخطيط المذاكرة', // Common Errors
    'متى لا تكون هذه الأداة مناسبة لك؟', // Anti-fit / Transparency
    'أسئلة شائعة حول استخدام الخطة', // FAQ
    'الخطوة التالية: كيف تبدأ الآن؟' // Conclusion
];

requiredPhrases.forEach(phrase => {
    assert(htmlContent.includes(phrase), `study-planner.html must contain static HTML phrase: "${phrase}"`);
});
console.log('✅ PASS: V2 planner surface and retained explanatory sections are present in static HTML.');

// 3. Verify Internal Link in index.html
const indexContent = fs.readFileSync('index.html', 'utf8');
assert(indexContent.includes('study-planner.html'), 'index.html must contain an internal link to study-planner.html');
console.log('✅ PASS: index.html contains internal link to study-planner.html.');

// 4. Adoption uses the real task engine while retaining the standalone layout.
const planner = fs.readFileSync('study-planner.js', 'utf8');
const plannerApi = require('./study-planner.js');
assert(htmlContent.includes('sp-adopt-plan'), 'Planner exposes explicit adoption action');
assert(planner.includes('hayyizAdoptStudyPlan'), 'Adoption reuses the shared task/subject/plan data layer');
assert(planner.includes("var STORAGE_KEY = 'hayyiz-study-planner-v2'"), 'Planner persists its versioned local plan');
const common = fs.readFileSync('common.js', 'utf8');
assert(common.includes("'hayyiz-study-planner-v2'"), 'Planner data is included in the existing backup/sanitization allowlists');
assert(htmlContent.includes('id="sp2-week-hours"') && htmlContent.includes('id="sp2-plan-view"') && htmlContent.includes('id="sp2-day-nav"'), 'Page exposes weekly availability, plan output and day navigation');
assert(htmlContent.includes('id="sp2-preset"') && htmlContent.includes('تطبيق الإعداد المقترح'), 'Suggested settings action is the first planning action');
assert(htmlContent.includes('<fieldset class="sp2-fieldset sp2-availability">') && htmlContent.includes('عدد الساعات المتاحة يوميًا'), 'Weekly availability is a prominent, always-visible primary input');
assert(htmlContent.indexOf('sp2-availability') < htmlContent.indexOf('sp2-subjects-head'), 'Weekly availability appears before subject details');
assert(htmlContent.includes('<details class="sp2-method-details sp2-guide-details">') && htmlContent.includes('نصائح وأمثلة لتنظيم المذاكرة'), 'Long-form guidance is collapsed by default to keep the tool focused');
assert(htmlContent.includes('<details class="sp2-method-details">') && htmlContent.includes('كيف تُحسب خطة المذاكرة؟'), 'Calculation methodology is collapsed below the planner');
assert(planner.includes('[3, 3, 3, 3, 3, 4, 4]'), 'Fresh plans have useful suggested weekly availability by default');
assert(htmlContent.includes('هذه الأولوية تقدير داخلي') && htmlContent.includes('أوزانًا رسمية للفصول') && !htmlContent.includes('ذات الوزن الأكبر في الاختبار'), 'Methodology accurately distinguishes priority heuristics from official exam weighting');

// 5. Arabic copy and duration grammar regressions
assert.strictEqual(plannerApi.formatHours(60), 'ساعة واحدة', 'A single hour uses the correct Arabic form');
assert.strictEqual(plannerApi.formatHours(120), 'ساعتان', 'Two hours use the dual form');
assert.strictEqual(plannerApi.formatHours(375), '6 ساعات و15 دقيقة', 'Compound durations use correct hour pluralization');
assert.strictEqual(plannerApi.formatHours(105), 'ساعة واحدة و45 دقيقة', 'One hour plus minutes uses correct Arabic grammar');
assert.strictEqual(plannerApi.formatHours(2), 'دقيقتان', 'Two minutes use the dual form');
assert.strictEqual(plannerApi.formatDayCount(3), '3 أيام', 'Day streaks use the correct plural form');

const samplePlan = plannerApi.buildStudyPlan({
    weeklyHours: [2, 2, 2, 2, 2, 2, 2],
    subjects: [{
        id: 'copy-check',
        name: 'قدرات كمي',
        examDate: '2026-12-31',
        difficulty: 'medium',
        level: 'weak',
        topics: []
    }]
}, '2026-12-01');
const reasonText = samplePlan.subjects[0].reason;
assert(reasonText.includes('صعوبة المادة متوسطة') && reasonText.includes('مستواك الحالي فيها ضعيف'), 'Generated study rationale uses grammatical difficulty and level wording');
assert(reasonText.includes('٢٠٢٦') && !reasonText.includes('2026-12-31'), 'Generated study rationale displays a readable date instead of an ISO date');
assert(!htmlContent.includes('أول 50% من الوقت المتبقي') && !htmlContent.includes('حصة الساعات التراكمية'), 'Static methodology does not retain descriptions inconsistent with the current algorithm');

console.log('STUDY PLANNER VALIDATION RESULTS: ALL PASSED');
