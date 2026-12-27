const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function fixture() {
    const values = new Map();
    const state = { reads: 0, writes: [], fail: false, rows: [], quota: false };
    const storage = {
        getItem: key => values.get(key) ?? null,
        setItem(key, value) { if (state.quota && key === 'hayyiz-notes') throw new Error('QuotaExceededError'); values.set(key, String(value)); },
        removeItem: key => values.delete(key)
    };
    const context = vm.createContext({ console: { log() {}, warn() {} }, localStorage: storage, navigator: {},
        document: { addEventListener() {}, getElementById() { return null; }, querySelectorAll() { return []; } },
        location: { href: '', search: '' }, addEventListener() {}, setTimeout, clearTimeout,
        supabaseClient: {
            auth: { async getUser() { return { data: { user: { id: 'synthetic-account' } } }; } },
            from() {
                const query = {
                    select() { return this; }, eq() { return this; }, gt() { return this; },
                    then(resolve) { state.reads++; resolve(state.fail ? { error: { message: 'offline' } } : { data: state.rows, error: null }); },
                    async upsert(rows) { state.writes.push(rows); return state.fail ? { error: { message: 'offline' } } : { error: null }; }
                };
                return query;
            }
        }
    });
    context.window = context;
    return { context, values, state, load(file) { vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file }); } };
}

(async () => {
    const p = fixture(); p.load('common.js');
    const subject = p.context.hayyizAddSubject('الرياضيات');
    const event = { id: 'exam-one', name: 'اختبار الفصل الأول', date: '2026-11-12', type: 'exam', subjectId: subject.id };
    const task = p.context.hayyizConvertEventToTodo(event);
    assert.equal(task.subjectId, subject.id); assert.equal(task.taskType, 'review'); assert.equal(task.eventId, event.id);
    assert.equal(p.context.hayyizConvertEventToTodo({ ...event, name: 'اسم جديد', date: '2026-11-13' }).id, task.id);
    assert.notEqual(p.context.hayyizConvertEventToTodo({ ...event, id: 'exam-two' }).id, task.id);
    const assignment = p.context.hayyizConvertEventToTodo({ ...event, id: 'assignment-one', type: 'assignment' });
    assert.equal(assignment.taskType, 'assignment'); assert.equal(assignment.subjectId, subject.id);
    console.log('PASS calendar conversion keeps stable event/material identity without merging different events');

    const s = fixture(); s.load('sync.js');
    for (const tool of ['pdf', 'pdf-files', 'drawing', 'hayyiz-free-spaces-v1', '__proto__', 'constructor']) {
        await s.context.hayyizUploadItem(tool, 'file', { data: '%PDF-test-only' });
        await s.context.hayyizDeleteRemoteItem(tool, 'file', { data: '%PDF-test-only' });
    }
    assert.equal(s.state.reads, 0); assert.equal(s.state.writes.length, 0);
    console.log('PASS PDF/drawing/unknown tools never enter the cloud transport');
    s.values.set('hayyiz-notes', JSON.stringify([{ id: 'note', title: 'محلي', content: 'نص', updated: Date.now() }]));
    assert.equal(s.context.hayyizGetSyncStatus('notes').state, 'local');
    await s.context.hayyizSyncTool('notes');
    assert.equal(s.context.hayyizGetSyncStatus('notes').state, 'synced');
    s.state.fail = true; await s.context.hayyizSyncTool('notes');
    assert.equal(s.context.hayyizGetSyncStatus('notes').state, 'error');
    assert.equal(JSON.parse(s.values.get('hayyiz-notes'))[0].content, 'نص');
    console.log('PASS synchronization reports server failure while retaining the local note');
    s.state.fail = false;
    const cursor = s.values.get('hayyiz-sync-last-time-notes');
    s.state.rows = [{ item_id: 'note', data: { id: 'note', content: 'سحابي أحدث', updated: Date.now() + 1000 }, updated_at: new Date(Date.now() + 1000).toISOString() }];
    s.state.quota = true; await s.context.hayyizSyncTool('notes');
    assert.equal(s.context.hayyizGetSyncStatus('notes').state, 'error');
    assert.equal(s.values.get('hayyiz-sync-last-time-notes'), cursor, 'A failed local write cannot advance the download cursor');
    assert.equal(JSON.parse(s.values.get('hayyiz-notes'))[0].content, 'نص');
    console.log('PASS local quota failure preserves the prior value and sync cursor');
})().catch(error => { console.error(error); process.exitCode = 1; });


// Homepage must explain the product and expose one clear starting point.
{
    const home = fs.readFileSync('index.html', 'utf8');
    const about = fs.readFileSync('about.html', 'utf8');
    const common = fs.readFileSync('common.js', 'utf8');
    const styles = fs.readFileSync('style.css', 'utf8');
    const notes = fs.readFileSync('notes.html', 'utf8');
    assert.match(home, /<h1 class="home-title" id="home-title">ابدأ من هنا<\/h1>/);
    assert.match(home, /اختر الأداة التي تحتاجها الآن\./);
    assert.match(home, /href="gpa\.html" class="btn btn-primary btn-lg">احسب معدلك/);
    assert.doesNotMatch(home, /home-hero-actions[\s\S]*?رتّب مذاكرتك/);
    assert.doesNotMatch(home, /home-hero-note|بدون إنشاء حساب/);
    assert.match(home, /class="home-start-links"/);
    assert.match(home, /class="home-secondary-tools"/);
    assert.doesNotMatch(home, /<li><a href="gpa\.html">/);
    assert.equal((home.match(/class="home-faq-item"/g) || []).length, 3, 'Homepage retains exactly three FAQs');
    assert.equal((about.match(/class="home-faq-item"/g) || []).length, 7, 'The remaining seven FAQs move to About');
    for (const label of ['حاسبة المعدل','المهام','المؤقت','كل الأدوات','المساعد','المدونة','عن حيز']) {
        assert.ok(common.includes(label), 'Shared navigation includes ' + label);
    }
    assert.match(styles, /\.home-start-links/);
    // Extensionless and .html routes share the same current-page identity.
    const normalizeSource = common.slice(common.indexOf('function hayyizNormalizePagePath'), common.indexOf("document.addEventListener('DOMContentLoaded'"));
    const normalizeContext = vm.createContext({});
    vm.runInContext(normalizeSource, normalizeContext);
    assert.equal(normalizeContext.hayyizNormalizePagePath('/gpa.html'), 'gpa');
    assert.equal(normalizeContext.hayyizNormalizePagePath('/gpa'), 'gpa');
    assert.equal(normalizeContext.hayyizNormalizePagePath('/'), 'index');
    assert.equal(normalizeContext.hayyizNormalizePagePath('/index.html'), 'index');
    assert.equal(normalizeContext.hayyizIsCurrentPage('/gpa.html', 'gpa'), true);
    assert.equal(normalizeContext.hayyizIsCurrentPage('/gpa', 'gpa.html'), true);
    assert.equal(normalizeContext.hayyizIsCurrentPage('/todo.html', 'gpa'), false);
    assert.match(common, /toolLink\('notes\.html', 'الملاحظات'\)/);
    assert.doesNotMatch(common, /toolLink\('draw\.html'/, 'Drawing is not duplicated in the dropdown');
    assert.match(notes, /href="draw\.html"/, 'Drawing remains accessible from the notes page');
    assert.match(common, /const allToolPages = \['study-planner','workspaces','subject','notes','habits','calculator','game'\]/, 'Tool active-state paths use normalized names');
    for (const href of ['pomodoro.html','todo.html','gpa.html','study-planner.html','workspaces.html','subject.html','notes.html','habits.html','calculator.html','game.html','assistant.html','blog.html','about.html','contact.html','privacy.html','terms.html','about.html#hayyiz-backup-section']) {
        assert.ok(common.includes(href), 'Navigation preserves existing destination ' + href);
    }
    assert.match(styles, /\.nav-dropdown\.open \.nav-dropdown-menu\s*\{\s*display:\s*flex/s, 'Dropdown opens on mobile');

}
