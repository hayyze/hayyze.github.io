const assert = require('node:assert/strict');
const fs = require('node:fs');

// Valid one-page PDF with a Type0 font and ToUnicode CMap for Arabic extraction.
function localPdf() {
    const arabicText = 'اختبار PDF عربي لحيز';
    // PDF text streams commonly store RTL glyphs in visual order.
    const glyphOrderText = arabicText.split(' ').map(word =>
        word === 'PDF' ? word : Array.from(word).reverse().join('')
    ).join(' ');
    const codePoints = Array.from(glyphOrderText);
    const unique = [...new Set(codePoints)];
    const cidByChar = new Map(unique.map((character, index) => [character, index + 1]));
    const pdfHex = codePoints.map(character => cidByChar.get(character).toString(16).padStart(4, '0')).join('');
    const cmapEntries = unique.map(character => {
        const cid = cidByChar.get(character).toString(16).padStart(4, '0');
        const unicode = character.codePointAt(0).toString(16).padStart(4, '0');
        return '<' + cid + '> <' + unicode + '>';
    });
    const cmap = [
        '/CIDInit /ProcSet findresource begin',
        '12 dict begin',
        'begincmap',
        '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
        '/CMapName /Adobe-Identity-UCS def',
        '/CMapType 2 def',
        '1 begincodespacerange',
        '<0000> <FFFF>',
        'endcodespacerange',
        cmapEntries.length + ' beginbfchar',
        ...cmapEntries,
        'endbfchar',
        'endcmap',
        'CMapName currentdict /CMap defineresource pop',
        'end',
        'end'
    ].join('\n');
    const stream = 'BT /F1 12 Tf 20 180 Td <' + pdfHex + '> Tj ET';
    const objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 240] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
        '<< /Length ' + Buffer.byteLength(stream) + ' >>\nstream\n' + stream + '\nendstream',
        '<< /Type /Font /Subtype /Type0 /BaseFont /Arial /Encoding /Identity-H /DescendantFonts [6 0 R] /ToUnicode 8 0 R >>',
        '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Arial /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 7 0 R /DW 1000 >>',
        '<< /Type /FontDescriptor /FontName /Arial /Flags 4 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 >>',
        '<< /Length ' + Buffer.byteLength(cmap) + ' >>\nstream\n' + cmap + '\nendstream'
    ];
    let text = '%PDF-1.4\n', offsets = [0];
    objects.forEach((object, index) => {
        offsets.push(Buffer.byteLength(text));
        text += (index + 1) + ' 0 obj\n' + object + '\nendobj\n';
    });
    const xref = Buffer.byteLength(text);
    text += 'xref\n0 9\n0000000000 65535 f \n' +
        offsets.slice(1).map(offset => String(offset).padStart(10, '0') + ' 00000 n ').join('\n') +
        '\ntrailer\n<< /Size 9 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    return Buffer.from(text);
}

module.exports = async function verifyUx(browser, base) {
    const context = await browser.newContext({ viewport: { width: 1060, height: 900 }, serviceWorkers: 'block' });
    const errors = [], cloudRequests = [];
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        // Push setup is isolated from UX tests. The app may initialize Web Push
        // on page load, but these tests specifically assert that PDF import and
        // local backups never call Supabase data APIs or upload file contents.
        if (
            url.hostname === 'dzfdbjnqtgltuguqqdkz.supabase.co' &&
            url.pathname === '/functions/v1/hayyiz-web-push'
        ) {
            return route.fulfill({
                status: 503,
                contentType: 'application/json',
                body: JSON.stringify({ error: 'Web Push is disabled in isolated UX tests.' })
            });
        }
        if (url.hostname.endsWith('.supabase.co')) cloudRequests.push(route.request().url());
        return url.origin === base ? route.continue() : route.abort();
    });
    async function page(path) {
        const result = await context.newPage(); result.setDefaultTimeout(10000);
        result.on('pageerror', error => errors.push(error.message));
        result.on('dialog', dialog => dialog.accept());
        await result.goto(base + path);
        return result;
    }
    async function textMode(p) {
        if (await p.locator('#choose-text-notes').isVisible()) await p.locator('#choose-text-notes').click();
    }
    async function save(p, title, content) {
        await textMode(p);
        await p.locator('#note-title').fill(title); await p.locator('#note-content').fill(content);
        await p.locator('#note-submit-btn').click();
        await p.waitForFunction(() => document.getElementById('note-content').value === '');
    }
    function card(p, title) { return p.locator('.note-card').filter({ has: p.getByRole('heading', { name: title, exact: true }) }); }
    try {
        const a = await page('/notes.html');
        const subject = await a.evaluate(() => hayyizAddSubject('الرياضيات'));
        await a.reload(); await textMode(a);
        const b = await page('/notes.html'); await textMode(b);
        await a.locator('#notes-extra-details summary').click();
        await a.locator('#note-subject-select').selectOption(subject.id);
        assert.equal(await a.locator('#note-subject-select option').filter({ hasText: /^رياضيات$/ }).count(), 0, 'A legacy subject alias cannot duplicate the existing material');
        await save(a, 'ملاحظة أ', 'من التبويب الأول');
        await save(b, 'ملاحظة ب', 'من التبويب الثاني');
        await Promise.all([save(a, 'حفظ متزامن أ', 'نص متزامن أ'), save(b, 'حفظ متزامن ب', 'نص متزامن ب')]);
        const saved = await a.evaluate(() => JSON.parse(hayyizStorage.getItem('hayyiz-notes')));
        assert.equal(saved.length, 4, 'Sequential and simultaneous tab writes preserve every new note');
        const original = saved.find(note => note.title === 'ملاحظة أ');
        assert.equal(original.subjectId, subject.id);

        await card(a, 'ملاحظة أ').getByRole('button', { name: 'تعديل', exact: true }).click();
        await a.locator('#note-content').fill('تعديل قديم لم يُحفظ');
        await card(b, 'ملاحظة أ').getByRole('button', { name: 'تعديل', exact: true }).click();
        await b.locator('#note-content').fill('تعديل أحدث محفوظ');
        await b.locator('#note-submit-btn').click();
        await b.waitForFunction(() => document.getElementById('note-content').value === '');
        await a.locator('#note-submit-btn').click();
        await a.locator('#note-save-copy-btn').waitFor({ state: 'visible' });
        assert.equal(await a.locator('#note-content').inputValue(), 'تعديل قديم لم يُحفظ');
        assert.equal(await a.evaluate(id => JSON.parse(hayyizStorage.getItem('hayyiz-notes')).find(note => note.id === id).content, original.id), 'تعديل أحدث محفوظ');
        await a.locator('#note-save-copy-btn').click();
        await a.waitForFunction(() => document.getElementById('note-content').value === '');
        assert.equal(await a.evaluate(() => JSON.parse(hayyizStorage.getItem('hayyiz-notes')).length), 5);

        await card(b, 'ملاحظة ب').getByRole('button', { name: 'تعديل', exact: true }).click();
        await b.locator('#note-content').fill('مسودة تعديل قابلة للاسترجاع');
        await b.reload();
        await b.waitForFunction(() => document.getElementById('note-content').value === 'مسودة تعديل قابلة للاسترجاع');
        assert.equal(await b.locator('#note-submit-btn').textContent(), 'تحديث الملاحظة');
        await b.locator('#note-submit-btn').click();
        await b.waitForFunction(() => document.getElementById('note-content').value === '');

        await a.locator('#note-title').fill('ملاحظة عند امتلاء التخزين');
        await a.locator('#note-content').fill('يجب الاحتفاظ بهذا النص');
        await a.evaluate(() => {
            window.__notesSetItem = Storage.prototype.setItem;
            Storage.prototype.setItem = function (key, value) {
                if (key === 'hayyiz-notes' || key.endsWith(':hayyiz-notes')) throw new DOMException('Full', 'QuotaExceededError');
                return window.__notesSetItem.call(this, key, value);
            };
        });
        await a.locator('#note-submit-btn').click();
        await a.waitForFunction(() => document.getElementById('note-save-status').textContent.includes('تعذر الحفظ'));
        assert.equal(await a.locator('#note-content').inputValue(), 'يجب الاحتفاظ بهذا النص');
        assert.equal(await a.evaluate(() => JSON.parse(hayyizStorage.getItem('hayyiz-notes')).length), 5);
        await a.evaluate(() => { Storage.prototype.setItem = window.__notesSetItem; });
        await a.locator('#note-submit-btn').click();
        await a.waitForFunction(() => document.getElementById('note-content').value === '');

        // window.open copies sessionStorage, just like a duplicated tab.
        await a.locator('#note-title').fill('مسودة التبويب الأصلي');
        await a.locator('#note-content').fill('مسودة أ مستقلة');
        await a.evaluate(() => sessionStorage.setItem('clone-proof', 'copied'));
        const clonedPage = context.waitForEvent('page');
        await a.evaluate(() => window.open('/notes.html', '_blank'));
        const clone = await clonedPage;
        await clone.waitForLoadState('load');
        assert.equal(await clone.evaluate(() => sessionStorage.getItem('clone-proof')), 'copied');
        await textMode(clone);
        assert.equal(await clone.locator('#note-content').inputValue(), '', 'A cloned tab cannot recover an active editor draft');
        await clone.locator('#note-title').fill('مسودة التبويب المنسوخ');
        await clone.locator('#note-content').fill('مسودة ب مستقلة');
        await a.locator('#note-submit-btn').click();
        await a.waitForFunction(() => document.getElementById('note-content').value === '');
        await clone.reload();
        await clone.waitForFunction(() => document.getElementById('note-content').value === 'مسودة ب مستقلة');
        await clone.locator('#note-submit-btn').click();
        await clone.waitForFunction(() => document.getElementById('note-content').value === '');
        await clone.reload(); await textMode(clone);
        assert.equal(await clone.locator('#note-content').inputValue(), '', 'Saved recovery drafts do not resurrect');
        await clone.close();

        await a.evaluate(() => {
            const notes = JSON.parse(hayyizStorage.getItem('hayyiz-notes'));
            notes.push({ id: 'unresolved-subject', title: 'ملاحظة بمادة محذوفة', content: 'نص محفوظ', subject: 'مادة غير متاحة', subjectId: 'deleted-first', tags: [], created: Date.now() });
            notes.push({ id: 'legacy-no-subject-id', title: 'ملاحظة قديمة', content: 'النص القديم', subject: 'مادة قديمة مستقلة', tags: [], created: Date.now() });
            hayyizStorage.setItem('hayyiz-notes', JSON.stringify(notes));
        });
        await a.reload(); await textMode(a);
        await card(a, 'ملاحظة قديمة').getByRole('button', { name: 'تعديل', exact: true }).click();
        await a.locator('#note-content').fill('النص الجديد دون تعارض وهمي');
        await a.locator('#note-submit-btn').click();
        await a.waitForFunction(() => document.getElementById('note-content').value === '');
        assert.equal(await a.evaluate(() => JSON.parse(hayyizStorage.getItem('hayyiz-notes')).find(n => n.id === 'legacy-no-subject-id').content), 'النص الجديد دون تعارض وهمي');

        await card(a, 'ملاحظة بمادة محذوفة').getByRole('button', { name: 'تعديل', exact: true }).click();
        await a.locator('#note-content').fill('تعديل لا يلغي تعارض المادة');
        await a.evaluate(() => {
            const notes = JSON.parse(hayyizStorage.getItem('hayyiz-notes'));
            notes.find(n => n.id === 'unresolved-subject').subjectId = 'deleted-second';
            hayyizStorage.setItem('hayyiz-notes', JSON.stringify(notes));
        });
        await a.locator('#note-submit-btn').click();
        await a.locator('#note-save-copy-btn').waitFor({ state: 'visible' });
        assert.equal(await a.evaluate(() => JSON.parse(hayyizStorage.getItem('hayyiz-notes')).find(n => n.id === 'unresolved-subject').content), 'نص محفوظ', 'Unresolved subject IDs retain real edit conflicts');

        const linked = await page('/subject.html?id=' + encodeURIComponent(subject.id));
        await linked.locator('#subject-notes-container a').filter({ hasText: 'عرض' }).first().click();
        await linked.locator('#note-view-modal').waitFor({ state: 'visible' });
        assert.equal(await linked.locator('#view-note-title').textContent(), 'ملاحظة أ');
        await linked.locator('#close-view-modal').click();
        await linked.reload();
        await linked.locator('#note-view-modal').waitFor({ state: 'visible' });
        console.log('UX notes PASSED: cross-tab writes, conflict copy, edit-draft recovery, quota retention and material deep links.');

        const plan = await page('/study-planner.html');
        const target = await plan.evaluate(() => { const day = new Date(); day.setDate(day.getDate() + 10); return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('-'); });
        // Availability is intentionally visible in the simplified planner form.
        const dailyHours = plan.locator('#sp2-week-hours input');
        assert.equal(await dailyHours.count(), 7, 'Planner renders one availability input for every weekday');
        for (let i = 0; i < 7; i++) await dailyHours.nth(i).fill('2');
        const subjectCard = plan.locator('#sp-subjects-list .sp2-subject-card').first();
        await subjectCard.locator('.sp2-subject-options > summary').click();
        await subjectCard.locator('input[type="text"]').first().fill('اختبار واجهة المنظم');
        await subjectCard.locator('input[type="date"]').fill(target);
        await subjectCard.locator('select').nth(0).selectOption('hard');
        await subjectCard.locator('select').nth(1).selectOption('weak');
        await subjectCard.getByRole('button', { name: 'إضافة فصل للمادة 1' }).click();
        // Adding a topic keeps the advanced section open and focuses the new row.
        assert(await subjectCard.locator('.sp2-subject-options').evaluate(section => section.open), 'Adding a topic keeps its advanced section expanded');
        assert(await subjectCard.locator('.sp2-topic-row input[type="text"]').first().evaluate(input => document.activeElement === input), 'The new topic field receives focus');
        await subjectCard.locator('.sp2-topic-row input[type="text"]').first().fill('الفصل الأول');
        await plan.locator('#sp-generate-plan-btn').click();
        await plan.locator('#sp2-plan-view').waitFor({ state: 'visible' });
        const scheduledCount = await plan.locator('#sp2-day-view .sp2-session-card').count();
        assert(scheduledCount > 0, 'Planner creates visible daily study sessions');
        const stored = await plan.evaluate(() => JSON.parse(hayyizStorage.getItem('hayyiz-study-planner-v2')));
        assert(stored && stored.plan && stored.plan.days.length > 0, 'Generated plan is saved locally');
        const scheduled = stored.plan.days.flatMap(day => day.sessions.filter(session => !session.rescheduled));
        assert(scheduled.length > 0 && scheduled.every(session => session.minutes >= 15 && session.minutes % 15 === 0), 'Sessions use valid 15-minute increments');
        assert(stored.plan.days.every(day => new Set(day.sessions.filter(session => !session.rescheduled).map(session => session.subjectId)).size <= 2), 'No day contains more than two distinct subjects');
        await plan.locator('#sp2-day-view .sp2-done-button').first().click();
        assert(await plan.locator('#sp2-day-view .sp2-session-card.is-done').count() > 0, 'A completed session updates its DOM state');
        await plan.reload();
        assert(await plan.locator('#sp2-day-view .sp2-session-card.is-done').count() > 0, 'Session completion survives a page reload');
        await plan.locator('#sp2-recalculate').click();
        assert(await plan.locator('#sp2-day-view .sp2-session-card.is-done').count() > 0, 'Recalculation retains completed-session progress');
        await plan.setViewportSize({ width: 390, height: 844 });
        assert(await plan.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Planner and shared navigation fit mobile');
        await plan.locator('#menu-toggle').click();
        await plan.locator('.nav-dropdown-toggle').first().click();
        await plan.locator('a.dropdown-item[href="study-planner.html"]').waitFor({ state: 'visible' });
        assert.deepEqual(errors, [], 'Study planner interactions produce no uncaught browser errors');

        const calendar = await page('/calculator.html');
        const exam = await calendar.evaluate(id => {
            const date = getTodayLocal();
            const exam = { id: 'ux-exam', name: 'اختبار مرتبط بالمادة', type: 'exam', subjectId: id, date, updated: Date.now() };
            hayyizSaveJSON('hayyiz-student-exams', [exam]); return exam;
        }, subject.id);
        await calendar.reload(); await calendar.locator('.btn-convert-todo').click();
        const task = await calendar.evaluate(id => hayyizGetTodos().find(todo => todo.eventId === id), exam.id);
        assert.equal(task.subjectId, subject.id); assert.equal(task.taskType, 'review');
        await calendar.locator('.btn-start-pomo').click();
        await calendar.waitForURL('**/pomodoro.html?**');
        assert.equal(await calendar.evaluate(() => JSON.parse(hayyizStorage.getItem('hayyiz-current-event')).id), exam.id);
        assert.equal(await calendar.evaluate(() => JSON.parse(hayyizStorage.getItem('hayyiz-current-event')).subjectId), subject.id);
        console.log('UX planning PASSED: exact hours/minutes/phases, mobile navigation and calendar task/focus context.');

        const drawing = await page('/draw.html');
        const pdf = localPdf();
        await drawing.locator('#pdfFileInput').setInputFiles({ name: 'arabic-test.pdf', mimeType: 'application/pdf', buffer: pdf });
        // All external requests are blocked: PDF.js must load its same-origin legacy ESM files.
        await drawing.waitForFunction(() => window.hayyizPdfJsLocalRuntime === true);
        await drawing.waitForFunction(() => JSON.parse((window.hayyizStorage || localStorage).getItem('hayyiz-free-spaces-v1') || '{"spaces":[]}').spaces.some(space => space.metadata?.pdf?.fileName === 'arabic-test.pdf'));
        assert.equal(await drawing.evaluate(() => window.hayyizPdfJsVersion), '6.4.299', 'the expected patched PDF.js runtime is active');
        const extractedArabic = await drawing.evaluate(async bytes => {
            const loadingTask = window.pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
            const document = await loadingTask.promise;
            const page = await document.getPage(1);
            const textContent = await page.getTextContent();
            const extracted = textContent.items.map(item => item.str || '').join(' ');
            await loadingTask.destroy();
            return extracted;
        }, Array.from(pdf));
        assert.match(extractedArabic.replace(/\s+/g, ' '), /اختبار PDF عربي لحيز/, 'PDF.js maps RTL visual glyph order to Arabic Unicode text');
        await drawing.evaluate(() => {
            window.__drawingSetItem = Storage.prototype.setItem;
            Storage.prototype.setItem = function (key, value) {
                if (key.endsWith('hayyiz-free-spaces-v1')) throw new DOMException('Full', 'QuotaExceededError');
                return window.__drawingSetItem.call(this, key, value);
            };
        });
        await drawing.locator('#btnText').click();
        await drawing.locator('#drawCanvas').click({ position: { x: 300, y: 200 } });
        await drawing.locator('#textInput').fill('نص الرسم غير المحفوظ');
        await drawing.locator('#textInput').press('Enter');
        await drawing.locator('#draw-save-status').waitFor({ state: 'visible' });
        const [download] = await Promise.all([drawing.waitForEvent('download'), drawing.locator('#btnExportUnsaved').click()]);
        const archive = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
        const snapshot = JSON.parse(archive.keys['hayyiz-free-spaces-v1']);
        assert(snapshot.spaces.some(space => space.pages.some(p => p.texts.some(text => text.text === 'نص الرسم غير المحفوظ'))), 'Emergency export includes unsaved memory contents');
        assert.equal(archive.pdfFiles.length, 1); assert(Buffer.from(archive.pdfFiles[0].data, 'base64').equals(pdf));
        assert.deepEqual(cloudRequests, [], 'PDF import and local backups do not call Supabase');
        await drawing.evaluate(() => { Storage.prototype.setItem = window.__drawingSetItem; });
        await drawing.locator('#btnRetryDrawingSave').click();
        await drawing.locator('#draw-save-status').waitFor({ state: 'hidden' });
        assert.deepEqual(errors, []);
        console.log('UX drawing PASSED: local legacy PDF.js, Arabic PDF text extraction, visible quota failure, complete emergency backup and zero Supabase file requests.');
        // Verify the precached local core and worker after the browser is taken offline.
        const offlineContext = await browser.newContext({
            viewport: { width: 1060, height: 900 },
            serviceWorkers: 'allow'
        });
        await offlineContext.addInitScript(() => {
            try { localStorage.setItem('hayyiz-analytics-consent-v1', 'denied'); } catch (_) {}
        });
        await offlineContext.route('**/*', route => {
            return new URL(route.request().url()).origin === base ? route.continue() : route.abort();
        });
        try {
            const offlineDrawing = await offlineContext.newPage();
            const offlineErrors = [];
            // The Service Worker precaches the full 77-asset app shell; allow CI enough time
            // for installation and activation on a cold browser profile.
            offlineDrawing.setDefaultTimeout(60000);
            offlineDrawing.on('pageerror', error => offlineErrors.push(error.message));
            await offlineDrawing.goto(base + '/draw.html');
            await offlineDrawing.waitForFunction(async () => {
                const registration = await navigator.serviceWorker.getRegistration();
                return Boolean(registration && registration.active);
            });
            // The active-registration and controller checks below are bounded by Playwright's timeout.
            // Avoid awaiting navigator.serviceWorker.ready directly: it can remain pending indefinitely
            // in isolated browser contexts when activation is interrupted.
            await offlineDrawing.reload();
            await offlineDrawing.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
            await offlineDrawing.waitForFunction(async () => {
                const urls = ['pdf.min.mjs', 'pdf.worker.min.mjs'].map(file => new URL(file, location.href).href);
                const responses = await Promise.all(urls.map(url => caches.match(url)));
                return responses.every(Boolean);
            });
            await offlineContext.setOffline(true);
            await offlineDrawing.locator('#pdfFileInput').setInputFiles({
                name: 'arabic-offline-test.pdf',
                mimeType: 'application/pdf',
                buffer: pdf
            });
            await offlineDrawing.waitForFunction(() =>
                window.hayyizPdfJsLocalRuntime === true &&
                JSON.parse((window.hayyizStorage || localStorage).getItem('hayyiz-free-spaces-v1') || '{"spaces":[]}').spaces
                    .some(space => space.metadata?.pdf?.fileName === 'arabic-offline-test.pdf')
            );
            assert.equal(await offlineDrawing.evaluate(() => window.hayyizPdfJsVersion), '6.4.299');
            assert.deepEqual(offlineErrors, [], 'the local PDF.js core and worker load with the browser offline');
            console.log('UX drawing OFFLINE PASSED: Service Worker served both legacy ESM files while offline.');
        } finally {
            await offlineContext.setOffline(false).catch(() => {});
            await offlineContext.close();
        }
    } finally { await context.close(); }
};
