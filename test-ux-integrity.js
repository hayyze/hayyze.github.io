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
        hayyizHasAccountConsent: async () => true,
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
    const commonSource = fs.readFileSync('common.js', 'utf8');
    const styleSource = fs.readFileSync('style.css', 'utf8');
    assert.match(commonSource, /function groupHayyizToolNavigation/);
    assert.match(commonSource, /المذاكرة/);
    assert.match(commonSource, /التنظيم والمتابعة/);
    assert.match(commonSource, /menu\.replaceChildren\(fragment\)/);
    assert.match(styleSource, /\.nav-menu-group/);
    assert.match(styleSource, /\.nav-menu-heading/);
    console.log('PASS tool navigation groups existing links without replacing destinations');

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


// Homepage, navigation and footer stay focused and preserve every destination.
{
    const home = fs.readFileSync('index.html', 'utf8');
    const about = fs.readFileSync('about.html', 'utf8');
    const common = fs.readFileSync('common.js', 'utf8');
    const styles = fs.readFileSync('style.css', 'utf8');
    const notes = fs.readFileSync('notes.html', 'utf8');
    const gpa = fs.readFileSync('gpa.js', 'utf8');
    assert.match(home, /<h1 class="home-title" id="home-title">ماذا تريد أن تفعل الآن؟<\/h1>/);
    assert.match(home, /أدوات مجانية تساعدك على المذاكرة، ويمكنك البدء دون حساب\./);
    for (const [href, label] of [['gpa.html','أحسب معدلي'], ['todo.html','أرتّب مهامي'], ['pomodoro.html','أذاكر بتركيز'], ['study-planner.html','أخطط لمذاكرتي']]) {
        assert.ok(home.includes('href="' + href + '"><strong>' + label + '</strong></a>'));
    }
    assert.equal((home.match(/class="home-action-card"/g) || []).length, 4);
    assert.doesNotMatch(home, /احسب معدلك|أدوات تستخدمها كثيراً|home-start-links/);
    assert.match(home, /<details class="home-secondary-tools">/);
    assert.match(home, /<summary id="home-all-title">كل الأدوات<\/summary>/);
    const allToolsStart = home.indexOf('<section class="home-all-tools"');
    const allToolsEnd = home.indexOf('</section>', allToolsStart);
    const allTools = home.slice(allToolsStart, allToolsEnd);
    for (const href of ['gpa.html','todo.html','pomodoro.html','study-planner.html']) {
        assert.ok(!allTools.includes('href="' + href + '"'), href + ' is not duplicated under All tools');
    }
    assert.equal((home.match(/class="home-faq-item"/g) || []).length, 3, 'Homepage retains exactly three FAQs');
    assert.equal((about.match(/class="home-faq-item"/g) || []).length, 7, 'The remaining seven FAQs remain on About');
    assert.match(common, /homeLogo\.href = 'index\.html'/, 'The shared logo always returns to the homepage');
    const navStart = common.indexOf('// القائمة الرئيسية:');
    const navEnd = common.indexOf('// روابط السياسات', navStart);
    const nav = common.slice(navStart, navEnd);
    for (const label of ['الصفحة الرئيسية','الأدوات','المزيد','تنظيم المذاكرة والوقت','المواد والدرجات والتقويم','المساعد والمساحات والألعاب','حاسبة المعدل','المهام','المؤقت','منظّم المذاكرة','الملاحظات','تقويم الطالب','المواد الدراسية','العادات','المساحات المشتركة','المساعد','لعبة الحروف','عن حيز','المدونة','التواصل']) {
        assert.ok(nav.includes(label), 'Shared navigation includes ' + label);
    }
    assert.ok(nav.includes("dropdown('الأدوات'") && nav.includes("dropdown('المزيد'"), 'Navigation renders exactly the two requested dropdowns');
    assert.match(nav, /class="nav-home-link[\s\S]*?الصفحة الرئيسية/, 'Navigation has an explicit homepage link');
    assert.equal((nav.match(/label: '(?:تنظيم المذاكرة والوقت|المواد والدرجات والتقويم|المساعد والمساحات والألعاب)'/g) || []).length, 3, 'Tools are divided into three clear groups');
    assert.match(nav, /<section class="dropdown-group">[\s\S]*?<h3 class="dropdown-group-label">/, 'Tool groups render visible headings');
    assert.match(nav, /dropdown-group-items/, 'Tool links render directly below each group heading');
    assert.doesNotMatch(nav, /<details|<summary/, 'Tool groups do not use collapsible disclosure controls');
    assert.match(nav, /group\.pages\.map\(item\)\.join\(''\)/, 'Every group renders its tool links');
    assert.match(nav, /navLinks\.classList\.add\('nav-ready'\)/, 'Navigation is marked ready only after the new markup is rendered');
    assert.match(styles, /#nav-links:not\(\.nav-ready\)\s*\{\s*visibility:\s*hidden/s, 'Static navigation is hidden until the new navigation is ready');
    assert.doesNotMatch(nav, /privacy\.html|terms\.html|hayyiz-backup-section/);
    for (const href of ['privacy.html','terms.html','about.html#hayyiz-backup-section']) {
        assert.ok(common.includes("['" + href + "'"), 'Shared footer adds ' + href);
    }
    assert.match(common, /addEventListener\('keydown'/, 'Dropdowns support Escape handling');
    assert.match(common, /Enter and Space activate native buttons/, 'Enter and Space use native button activation');
    assert.match(common, /aria-expanded/, 'Dropdowns expose their expanded state');
    assert.match(styles, /\.nav-dropdown\.open \.nav-dropdown-menu\s*\{\s*display:\s*flex/s, 'Dropdown opens on mobile');
    assert.doesNotMatch(styles, /:focus-within \.nav-dropdown-menu/, 'Dropdown visibility follows its explicit open state');
    assert.match(styles, /\.home-action-cards[\s\S]*?grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
    assert.match(styles, /@media \(max-width: 900px\)[\s\S]*?\.home-action-cards[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
    assert.match(notes, /href="draw\.html"/, 'Drawing remains accessible from the notes page');
    assert.match(gpa, /gpa-study-planner-link/);
    assert.match(gpa, /تريد رفع معدلك؟ رتّب مذاكرتك/);
    assert.match(styles, /\.gpa-study-planner-link\s*\{/);
    for (const page of ['assistant.html','draw.html','forgot-password.html','reset-password.html','analytics-dashboard.html']) {
        const html = fs.readFileSync(page, 'utf8');
        const footer = html.match(/<footer[\s\S]*?<\/footer>/);
        assert.ok(footer, page + ' has a footer');
        for (const href of ['privacy.html','terms.html','about.html#hayyiz-backup-section']) {
            assert.ok(footer[0].includes(href), page + ' footer links to ' + href);
        }
    }
    for (const page of ['index.html','gpa.html','todo.html','pomodoro.html','about.html','contact.html','privacy.html','terms.html','blog.html','study-planner.html','notes.html','calculator.html','subject.html','habits.html','workspaces.html','game.html']) {
        const html = fs.readFileSync(page, 'utf8');
        const footer = html.match(/<footer[\s\S]*?<\/footer>/);
        assert.ok(footer, page + ' has a footer');
    }
    // Every user-facing HTML page has a footer; pages without common.js carry the links directly.
    for (const page of fs.readdirSync('.').filter(name => name.endsWith('.html') && name !== 'google0a782fcea85d8e7e.html')) {
        const html = fs.readFileSync(page, 'utf8');
        const footerStart = html.indexOf('<footer');
        const footerEnd = html.indexOf('</footer>', footerStart);
        assert.ok(footerStart >= 0 && footerEnd > footerStart, page + ' has a footer');
        const footer = html.slice(footerStart, footerEnd + '</footer>'.length);
        if (!html.includes('common.js')) {
            for (const href of ['privacy.html','terms.html','about.html#hayyiz-backup-section']) {
                assert.ok(footer.includes(href), page + ' includes ' + href + ' directly in its footer');
            }
        }
    }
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
}
