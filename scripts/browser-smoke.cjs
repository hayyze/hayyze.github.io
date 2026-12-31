/* Run with Playwright installed in the test environment; no browser dependency is shipped to students. */
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const root = process.cwd();
const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const pathname = url.pathname.replace(/\/$/, '/index.html');
    let file = path.resolve(root, '.' + pathname);
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    // The cookie also reaches service-worker precache requests, exercising the
    // redirected Responses returned by Pages without changing other contexts.
    const cleanUrls = req.headers['x-hayyiz-test-clean-urls'] === '1' ||
        /(?:^|;\s*)hayyiz-smoke-clean-urls=1(?:;|$)/.test(req.headers.cookie || '');
    if (cleanUrls && url.pathname.endsWith('.html') && fs.existsSync(file)) {
        const route = pathname === '/index.html' ? '/' : pathname.slice(0, -5);
        res.writeHead(301, {Location:route + url.search}).end(); return;
    }
    if (!path.extname(file) && fs.existsSync(file + '.html')) file += '.html';
    fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404).end(); return; }
        const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.png':'image/png' };
        res.writeHead(200, {'Content-Type':types[path.extname(file)] || 'application/octet-stream'}); res.end(data);
    });
});
(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch({ headless:true,
        executablePath: process.env.HAYYIZ_BROWSER_EXECUTABLE || undefined,
        args: ['--no-sandbox','--disable-gpu','--disable-software-rasterizer','--disable-dev-shm-usage']
    });
    try {
        await require('./ux-regressions.cjs')(browser, base);
        await require('./focus-lock-regressions.cjs')(browser, base);
        const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
        await context.addInitScript(() => { window.global = window; });
        await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
        let page = await context.newPage();
        page.setDefaultTimeout(10000);
        page.on('dialog', async dialog => { await dialog.accept(); });
        const errors = []; page.on('pageerror', error => errors.push(error.message));

        // Shared navigation: touch, native keyboard activation, RTL and dark mode.
        const navContext = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block'});
        await navContext.addInitScript(() => { window.global = window; });
        await navContext.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
        const navPage = await navContext.newPage();
        navPage.setDefaultTimeout(10000);
        await navPage.goto(base, {waitUntil:'load'});
        const navToggles = navPage.locator('.nav-dropdown-toggle');
        assert.equal(await navToggles.count(),2,'Navigation contains only Tools and More dropdowns');
        assert.equal(await navPage.locator('.logo').getAttribute('href'),'index.html','Logo returns to homepage');
        assert.equal(await navPage.locator('#nav-links .nav-home-link').getAttribute('href'),'index.html','Navigation exposes an explicit homepage link');
        assert.equal(await navPage.locator('.dropdown-group').count(),3,'Tools menu is split into three groups');
        assert.deepEqual(await navPage.locator('.dropdown-group-label').allTextContents(),['تنظيم المذاكرة والوقت','المواد والدرجات والتقويم','المساعد والمساحات والألعاب'],'Tools group headings are visible and descriptive');
        assert.equal(await navPage.evaluate(()=>getComputedStyle(document.documentElement).direction),'rtl','Navigation retains RTL direction');
        const actionCards = navPage.locator('.home-action-card');
        assert.equal(await actionCards.count(),4,'Homepage shows four starting cards');
        const cardRects = await actionCards.evaluateAll(items=>items.map(item=>{const r=item.getBoundingClientRect();return {top:r.top,left:r.left,height:r.height};}));
        assert(Math.abs(cardRects[0].top-cardRects[1].top)<=1 && Math.abs(cardRects[2].top-cardRects[3].top)<=1,'Mobile starting cards use a two-column grid');
        assert(cardRects[2].top > cardRects[0].top,'The second card row appears below the first');
        assert(Math.max(...cardRects.map(r=>r.height))-Math.min(...cardRects.map(r=>r.height)) <= 1,'Starting cards have equal heights');
        await navPage.locator('#menu-toggle').tap();
        assert.equal(await navPage.locator('#menu-toggle').getAttribute('aria-expanded'),'true','Mobile menu opens by touch');
        await navToggles.nth(0).click();
        assert.equal(await navToggles.nth(0).getAttribute('aria-expanded'),'true','Dropdown opens by mouse click');
        await navToggles.nth(0).click();
        assert.equal(await navToggles.nth(0).getAttribute('aria-expanded'),'false','Dropdown closes by mouse click');
        await navToggles.nth(0).tap();
        assert.equal(await navToggles.nth(0).getAttribute('aria-expanded'),'true','Tools dropdown opens by touch');
        assert(await navPage.locator('#nav-links').getByRole('link',{name:'حاسبة المعدل',exact:true}).isVisible(),'Tools menu exposes GPA calculator');
        const toolGroups = navPage.locator('#nav-links .dropdown-group');
        assert.equal(await toolGroups.count(),3,'Tools menu contains three groups');
        assert.deepEqual(await navPage.locator('.dropdown-group-label').allTextContents(),['تنظيم المذاكرة والوقت','المواد والدرجات والتقويم','المساعد والمساحات والألعاب'],'All group headings are rendered');
        for (const label of ['المهام','المؤقت','منظّم المذاكرة','الملاحظات','العادات','حاسبة المعدل','تقويم الطالب','المواد الدراسية','المساحات المشتركة','المساعد','لعبة الحروف']) {
            assert(await navPage.locator('#nav-links').getByRole('link',{name:label,exact:true}).isVisible(), 'Tools menu exposes '+label);
        }
        const lastTool = navPage.locator('#nav-links').getByRole('link',{name:'لعبة الحروف',exact:true});
        await lastTool.scrollIntoViewIfNeeded();
        assert(await lastTool.isVisible(),'The final tool link is reachable by scrolling');
        await navToggles.nth(1).tap();
        assert.equal(await navToggles.nth(0).getAttribute('aria-expanded'),'false','Opening More closes Tools');
        assert.equal(await navToggles.nth(1).getAttribute('aria-expanded'),'true','More dropdown opens by touch');
        await navToggles.nth(1).focus();
        await navToggles.nth(1).press('Escape');
        assert.equal(await navToggles.nth(1).getAttribute('aria-expanded'),'false','Escape closes the focused dropdown');
        // Escape also collapses the mobile navigation; reopen it before keyboard checks.
        await navPage.locator('#menu-toggle').tap();
        assert.equal(await navPage.locator('#menu-toggle').getAttribute('aria-expanded'),'true','Mobile navigation can reopen after Escape');
        await navToggles.nth(0).focus();
        await navToggles.nth(0).press('Enter');
        assert.equal(await navToggles.nth(0).getAttribute('aria-expanded'),'true','Enter activates the native dropdown button');
        await navToggles.nth(0).press('Space');
        assert.equal(await navToggles.nth(0).getAttribute('aria-expanded'),'false','Space activates the native dropdown button');
        await navPage.locator('#theme-toggle').tap();
        assert(await navPage.evaluate(()=>document.documentElement.classList.contains('theme-dark')),'Dark mode toggles on');
        await navPage.goto(new URL('gpa.html', base).href, {waitUntil:'load'});
        await navPage.locator('#menu-toggle').tap();
        await navPage.locator('#nav-links .nav-home-link').click();
        await navPage.waitForURL(url => url.pathname.endsWith('/') || url.pathname.endsWith('/index.html'));
        assert(await navPage.evaluate(()=>location.pathname.endsWith('/') || location.pathname.endsWith('/index.html')),'Explicit homepage link returns from a tool page');
        await navPage.locator('#menu-toggle').tap();
        assert.equal(await navPage.locator('#menu-toggle').getAttribute('aria-expanded'),'true','Mobile menu reopens after returning from a tool');
        await navToggles.nth(0).tap();
        assert.equal(await navToggles.nth(0).getAttribute('aria-expanded'),'true','Dropdown remains operable in dark mode');
        await navContext.close();

        await page.goto(base, {waitUntil:'load'});
        await page.locator('#student-quick-setup').waitFor();
        await page.locator('#setup-subject').fill('الرياضيات');
        await page.locator('#setup-task').fill('حل تمارين الجبر');
        await page.locator('#setup-minutes').fill('٤٥');
        await page.getByRole('button',{name:'ابنِ خطتي الأولى',exact:true}).click();
        assert.equal(await page.evaluate(()=>hayyizGetTodos().length),1);
        assert.equal(await page.locator('#student-quick-setup').count(),0);
        await page.locator('#planning-today-minutes').fill('١٠');
        await page.getByRole('button',{name:'تغيّر وقتي · حدّث الخطة',exact:true}).click();
        assert.equal(await page.evaluate(()=>hayyizGetDayCapacity(getTodayLocal()).remainingMinutes),10);
        await page.screenshot({path:process.env.HAYYIZ_SCREENSHOT_DIR ? path.join(process.env.HAYYIZ_SCREENSHOT_DIR,'hayyiz-mobile.png') : '/tmp/hayyiz-mobile.png',fullPage:true});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),'Mobile has no horizontal overflow');
        await page.locator('.dash-now-card button.btn-primary').click();
        await page.waitForURL('**/pomodoro.html?**');
        await page.waitForLoadState('load');
        await page.waitForFunction(()=>document.getElementById('timer-display')?.textContent === '10:00',{},{timeout:5000});
        assert.equal(await page.locator('#timer-display').textContent(),'10:00');
        assert.equal(await page.evaluate(()=>localStorage.getItem('hayyiz-pref-work')),null,'Session budget does not change saved timer preferences');
        await page.locator('#timer-start-btn').click();
        await page.reload();
        assert(await page.evaluate(()=>JSON.parse(localStorage.getItem('hayyiz-pomodoro-state')).status === 'running'));
        // Expire the actual persisted session; reconciliation must log it exactly once.
        await page.evaluate(()=>{setState({endTime:Date.now()-1000,status:'running'});const state=JSON.parse(localStorage.getItem('hayyiz-pomodoro-state'));state.endTime=Date.now()-1000;state.status='running';localStorage.setItem('hayyiz-pomodoro-state',JSON.stringify(state));});
        const expiredURL = page.url();
        await page.close();
        page = await context.newPage();
        page.setDefaultTimeout(10000);
        page.on('pageerror', error => errors.push(error.message));
        page.on('dialog', dialog => dialog.accept());
        await page.goto(expiredURL);
        const more=page.getByRole('button',{name:'أحتاج وقتًا إضافيًا · أضف 25 دقيقة للتقدير',exact:true});
        await more.waitFor(); await more.click();
        assert.equal(await page.evaluate(()=>hayyizGetTodos()[0].minutes),35);
        assert.equal(await page.evaluate(()=>hayyizGetTodos()[0].completed),false);
        assert.equal(await page.evaluate(()=>Number(localStorage.getItem('hayyiz-focus-minutes-today'))),10);
        await page.getByRole('button',{name:'المهمة مكتملة',exact:true}).click();
        assert.equal(await page.evaluate(()=>hayyizGetTodos()[0].completed),true);
        await page.goto(base+'/study-planner.html');
        const examDate = await page.evaluate(() => {
            const date = new Date(); date.setDate(date.getDate() + 10);
            return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
        });
        const weeklyHours = page.locator('#sp2-week-hours input');
        assert.equal(await weeklyHours.count(),7,'Planner exposes seven weekday availability inputs');
        for (let day=0;day<7;day++) await weeklyHours.nth(day).fill('2');
        const subjectCard = page.locator('#sp-subjects-list .sp2-subject-card').first();
        await subjectCard.locator('input[type="text"]').first().fill('رياضيات المنظم');
        await subjectCard.locator('input[type="date"]').fill(examDate);
        // Difficulty and level controls live inside the collapsed advanced section.
        await subjectCard.locator('.sp2-subject-options > summary').click();
        await subjectCard.locator('select').nth(0).selectOption('hard');
        await subjectCard.locator('select').nth(1).selectOption('weak');
        await subjectCard.getByRole('button',{name:'إضافة فصل للمادة 1'}).click();
        // Adding a topic must preserve the open section and focus the new chapter field.
        assert(await subjectCard.locator('.sp2-subject-options').evaluate(section=>section.open),'Adding a chapter keeps its section expanded');
        assert(await subjectCard.locator('.sp2-topic-row input[type="text"]').first().evaluate(input=>document.activeElement===input),'The new chapter name field receives focus');
        await subjectCard.locator('.sp2-topic-row input[type="text"]').first().fill('المعادلات');
        await page.locator('#sp-generate-plan-btn').click();
        await page.locator('#sp2-plan-view').waitFor({state:'visible'});
        assert(await page.locator('#sp2-metrics .sp2-metric').count()===4,'Planner displays its four progress metrics');
        assert(await page.locator('#sp2-day-nav .sp2-day-tab').count()>0,'Planner exposes navigable study days');
        const initialPlan = await page.evaluate(()=>JSON.parse(hayyizStorage.getItem('hayyiz-study-planner-v2')));
        assert(initialPlan.plan && initialPlan.plan.days.some(day=>day.sessions.length>0),'The generated plan contains daily sessions');
        const sessions = initialPlan.plan.days.flatMap(day=>day.sessions.filter(session=>!session.rescheduled));
        assert(sessions.length>0 && sessions.every(session=>session.minutes>=15 && session.minutes%15===0),'All generated session lengths are multiples of 15 minutes');
        assert(initialPlan.plan.days.every(day=>new Set(day.sessions.filter(session=>!session.rescheduled).map(session=>session.subjectId)).size<=2),'No day schedules more than two distinct subjects');
        await page.locator('#sp2-day-view .sp2-done-button').first().click();
        assert(await page.locator('#sp2-day-view .sp2-session-card.is-done').count()>0,'Completing a session updates the progress view');
        await page.reload();
        assert(await page.locator('#sp2-day-view .sp2-session-card.is-done').count()>0,'Completed session persists after reloading the page');
        await page.locator('#sp-generate-plan-btn').click();
        assert(await page.locator('#sp2-day-view .sp2-session-card.is-done').count()>0,'Generating an updated plan preserves previously completed sessions');
        await page.locator('#sp2-recalculate').click();
        assert(await page.locator('#sp2-day-view .sp2-session-card.is-done').count()>0,'Explicit recalculation also preserves completed sessions');
        const [jsonDownload] = await Promise.all([page.waitForEvent('download'),page.locator('#sp2-export-json').click()]);
        const jsonData = JSON.parse(fs.readFileSync(await jsonDownload.path(),'utf8'));
        assert.equal(jsonData.app,'hayyiz-study-planner');
        assert.equal(jsonData.version,2);
        await page.locator('#sp2-import-file').setInputFiles({name:'planner-roundtrip.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(jsonData))});
        await page.waitForFunction(()=>document.querySelector('#sp2-storage-status').textContent.includes('تم استيراد الخطة'));
        assert(await page.locator('#sp2-day-view .sp2-session-card.is-done').count()>0,'JSON import restores completed-session progress');
        const [icsDownload] = await Promise.all([page.waitForEvent('download'),page.locator('#sp2-export-calendar').click()]);
        const ics = fs.readFileSync(await icsDownload.path(),'utf8');
        assert(ics.startsWith('BEGIN:VCALENDAR') && ics.includes('BEGIN:VEVENT') && ics.endsWith('END:VCALENDAR'),'Calendar export creates a valid basic ICS document');
        await page.evaluate(()=>{window.__hayyizPrintCalled=false;window.print=()=>{window.__hayyizPrintCalled=true;};});
        await page.locator('#sp2-print').click();
        assert(await page.evaluate(()=>window.__hayyizPrintCalled),'Print/PDF button invokes the browser print flow');
        const beforeAdoption = await page.evaluate(()=>hayyizGetTodos().filter(task=>task.plannerSource===true).length);
        await page.locator('#sp-adopt-plan').click();
        await page.waitForFunction(()=>hayyizGetTodos().some(task=>task.plannerSource===true && task.text==='مراجعة رياضيات المنظم'));
        const adoptedPlannerTasks = await page.evaluate(()=>({
            exam:hayyizGetExams().find(exam=>exam.plannerSource===true && exam.date===JSON.parse(hayyizStorage.getItem('hayyiz-study-planner-v2')).plan.input.subjects[0].examDate),
            tasks:hayyizGetTodos().filter(task=>task.plannerSource===true && task.text==='مراجعة رياضيات المنظم')
        }));
        assert(adoptedPlannerTasks.exam && adoptedPlannerTasks.tasks.length===1,'Adoption creates one linked review task and the subject exam');
        await page.locator('#sp-adopt-plan').click();
        assert.equal(await page.evaluate(()=>hayyizGetTodos().filter(task=>task.plannerSource===true && task.text==='مراجعة رياضيات المنظم').length),1,'Repeated adoption does not create duplicate tasks');
        for (const width of [320,375,390]) {
            await page.setViewportSize({width,height:844});
            assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Planner has no horizontal overflow at '+width+'px');
        }
        const timerButton = page.locator('#sp2-day-view .sp2-session-actions button').filter({hasText:'ابدأ الجلسة'}).first();
        if (await timerButton.count()) {
            // Capture the incoming URL before Pomodoro consumes its one-time duration parameter.
            const [timerRequest] = await Promise.all([
                page.waitForRequest(request => request.isNavigationRequest() && new URL(request.url()).pathname.endsWith('/pomodoro.html')),
                timerButton.click()
            ]);
            const timerParams = new URL(timerRequest.url()).searchParams;
            assert(timerParams.get('task').includes('جلسة مذاكرة: رياضيات المنظم'));
            assert(Number(timerParams.get('sessionMinutes'))>0 && Number(timerParams.get('sessionMinutes'))<=180,'Study session deep-link passes a valid session duration');
        } else {
            await page.locator('#sp2-day-nav .sp2-day-tab').nth(1).click();
            const nextTimer = page.locator('#sp2-day-view .sp2-session-actions button').filter({hasText:'ابدأ الجلسة'}).first();
            const [timerRequest] = await Promise.all([
                page.waitForRequest(request => request.isNavigationRequest() && new URL(request.url()).pathname.endsWith('/pomodoro.html')),
                nextTimer.click()
            ]);
            const timerParams = new URL(timerRequest.url()).searchParams;
            assert(timerParams.get('task').includes('جلسة مذاكرة: رياضيات المنظم'));
            assert(Number(timerParams.get('sessionMinutes'))>0 && Number(timerParams.get('sessionMinutes'))<=180,'Study session deep-link passes a valid session duration');
        }
        await page.waitForURL('**/pomodoro.html?**');
        const persistedTimer = await page.evaluate(()=>JSON.parse(hayyizStorage.getItem('hayyiz-pomodoro-state')));
        assert(persistedTimer.totalDuration>0 && persistedTimer.totalDuration<=180*60,'Pomodoro initializes a bounded focus duration from the planner link');
        assert(persistedTimer.context.title.includes('جلسة مذاكرة: رياضيات المنظم'),'Pomodoro retains the selected planner session context');
        await page.goto(base);
        await page.locator('.planning-settings summary').first().click();
        await page.locator('#planning-week-0').fill('٦٠');
        await page.getByRole('button',{name:'حفظ الأسبوع وإعادة التوزيع',exact:true}).click();
        assert.equal(await page.evaluate(()=>hayyizGetPlanningPreferences().week[0]),60);
        await page.locator('.planning-settings summary').first().click();
        await page.locator('#planning-commitment-name').fill('درس خصوصي');
        await page.locator('.planning-days input').first().check();
        await page.getByRole('button',{name:'إضافة الالتزام',exact:true}).click();
        assert.equal(await page.evaluate(()=>hayyizGetPlanningPreferences().commitments.length),1);
        await page.getByText('مراجعة يومي وتجهيز الغد',{exact:true}).click();
        await page.locator('#planning-review-reason').selectOption('difficulty');
        await page.getByRole('button',{name:'حفظ مراجعة اليوم',exact:true}).click();
        assert.equal(await page.evaluate(()=>hayyizParseJSON('hayyiz-day-reviews',{})[getTodayLocal()].reason),'difficulty');
        await page.getByRole('button',{name:'تبديل الوضع الليلي',exact:true}).click();
        assert(await page.evaluate(()=>document.documentElement.classList.contains('theme-dark')));
        assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),'Expanded mobile controls fit viewport');
        await page.setViewportSize({width:1440,height:1000});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),'Desktop controls fit viewport');
        await page.screenshot({path:process.env.HAYYIZ_SCREENSHOT_DIR ? path.join(process.env.HAYYIZ_SCREENSHOT_DIR,'hayyiz-desktop.png') : '/tmp/hayyiz-desktop.png',fullPage:true});
        assert.deepEqual(errors,[], 'No uncaught application errors');
        console.log('Browser smoke PASSED: first plan, Arabic time, 10-minute session, reload/expiry, estimate extension, completion, planner adoption/reload, duplicate aggregation, standalone task deadlines, exam identity, estimate reconciliation, manual edits, new-plan action, week, commitment, review, dark mode, mobile and desktop.');
        await context.close();
        const standalone = await browser.newContext({serviceWorkers:'block'});
        await standalone.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
        const taskPage = await standalone.newPage();
        taskPage.on('pageerror',error=>errors.push(error.message));
        await taskPage.goto(base+'/todo.html');
        await taskPage.evaluate(()=>{
            localStorage.setItem('hayyiz-pref-daily-capacity','120');
            hayyizSaveTodos([{id:'flex',text:'عمل مرن',minutes:145,focusDone:25,priority:'high'}]);
        });
        await taskPage.reload();
        await taskPage.setViewportSize({width:390,height:844});
        assert(await taskPage.locator('#todo-date').isVisible(), 'Task due date is visible without opening secondary options');
        assert(await taskPage.locator('#todo-minutes').isVisible(), 'Task estimate is visible without opening secondary options');
        assert(await taskPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), 'Todo quick-add has no horizontal overflow at 390px');
        await taskPage.locator('#todo-input').fill('واجب اليوم');
        const dueValue=await taskPage.evaluate(()=>getTodayLocal()+'T18:30');
        await taskPage.locator('#todo-date').fill(dueValue);
        await taskPage.locator('#todo-minutes').fill('60');
        await taskPage.locator('#toggle-more-options').click();
        await taskPage.locator('#todo-priority').selectOption('low');
        await taskPage.locator('#todo-form button[type=submit]').click();
        await taskPage.getByRole('button',{name:'ليس الآن',exact:true}).click();
        await taskPage.getByRole('button',{name:'تعديل مهمة واجب اليوم',exact:true}).click();
        assert.equal(await taskPage.locator('#modal-input-date').getAttribute('type'),'datetime-local');
        await taskPage.locator('#modal-input-title').fill('واجب اليوم بعد التعديل');
        await taskPage.locator('#modal-task-form button[type=submit]').click();
        assert.equal(await taskPage.evaluate(()=>hayyizGetTodos().find(t=>t.text==='واجب اليوم بعد التعديل').date),dueValue);
        await taskPage.goto(base);
        assert.equal(await taskPage.evaluate(()=>hayyizComputeStudentDecisionState().dailyPlan.find(i=>i.task?.text==='واجب اليوم بعد التعديل')?.plannedMinutes),60);
        assert.match(await taskPage.locator('.dash-plan-list').textContent(),/واجب اليوم بعد التعديل/);
        const adopted=await taskPage.evaluate(()=>{
            const d=new Date(); d.setDate(d.getDate()+7);
            const date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
            const p=hayyizAdoptStudyPlan({targetDate:date,subjects:[{name:'مادة للاختبار',minutes:1800}]});
            const task=hayyizGetTodos().find(t=>t.eventId===p.targetId); return {id:task.id,targetId:p.targetId,date,text:task.text};
        });
        await taskPage.goto(base+'/todo.html');
        await taskPage.getByRole('button',{name:'تعديل مهمة '+adopted.text,exact:true}).click();
        assert.equal(await taskPage.locator('#modal-input-date').inputValue(),adopted.date);
        assert.equal(await taskPage.locator('#modal-input-date').getAttribute('type'),'date');
        await taskPage.locator('#modal-input-title').fill('تغيير العنوان فقط');
        await taskPage.locator('#modal-task-form button[type=submit]').click();
        assert(await taskPage.locator('#task-details-modal').evaluate(el=>el.classList.contains('hidden')),'A multi-day estimate can be saved through the real editor');
        assert.equal(await taskPage.evaluate(id=>hayyizGetTaskById(id).date,adopted.id),adopted.date);
        const reconciled=await taskPage.evaluate(({targetId,date,id})=>{
            const plan=hayyizAdoptStudyPlan({targetId,targetDate:date,subjects:[{name:'مادة للاختبار',minutes:2100}]});
            return {task:hayyizGetTaskById(id),protectedFields:plan.adoption.protectedFields};
        },adopted);
        assert.equal(reconciled.task.minutes,2100); assert.equal(reconciled.task.text,'تغيير العنوان فقط'); assert.deepEqual(reconciled.protectedFields,[]);
        await taskPage.reload();
        await taskPage.getByRole('button',{name:'تعديل مهمة تغيير العنوان فقط',exact:true}).click();
        await taskPage.locator('#modal-input-minutes').fill('2200');
        await taskPage.locator('#modal-input-date').fill(dueValue.slice(0,10));
        await taskPage.locator('#modal-task-form button[type=submit]').click();
        const protectedTask=await taskPage.evaluate(({targetId,date,id})=>{
            hayyizAdoptStudyPlan({targetId,targetDate:date,subjects:[{name:'مادة للاختبار',minutes:2300}]});
            return hayyizGetTaskById(id);
        },adopted);
        assert.equal(protectedTask.minutes,2200); assert.equal(protectedTask.date,dueValue.slice(0,10));
        // A fresh device may have preferences without the legacy capacity key.
        await taskPage.evaluate(()=>{
            localStorage.removeItem('hayyiz-pref-daily-capacity');
            hayyizSaveJSON('hayyiz-planning-preferences',{defaultMinutes:60,week:{},updatedAt:Date.now()});
        });
        await taskPage.goto(base+'/calculator.html');
        await taskPage.locator('.btn-multi-plan[data-id="'+adopted.targetId+'"]').click();
        assert.equal(await taskPage.locator('#multi-plan-capacity-input').inputValue(),'60');
        await taskPage.locator('#reevaluate-multi-plan-btn').click();
        assert.equal(await taskPage.evaluate(()=>hayyizDefaultCapacity()),60);
        await taskPage.locator('#multi-plan-capacity-input').selectOption('custom');
        await taskPage.locator('#multi-plan-capacity-custom').fill('0');
        await taskPage.locator('#reevaluate-multi-plan-btn').click();
        assert.equal(await taskPage.evaluate(()=>hayyizDefaultCapacity()),0,'Zero capacity stays zero through recalculation');
        await taskPage.locator('#multi-plan-capacity-custom').fill('-1');
        await taskPage.locator('#multi-plan-capacity-custom').dispatchEvent('change');
        assert.equal(await taskPage.evaluate(()=>hayyizDefaultCapacity()),0,'Invalid capacity never becomes a fallback budget');
        assert.equal(await taskPage.locator('#multi-plan-capacity-custom').evaluate(el=>el.checkValidity()),false);
        await taskPage.evaluate(()=>hayyizSavePlanningPreferences({defaultMinutes:75,week:{},updatedAt:Date.now()}));
        assert.equal(await taskPage.locator('#multi-plan-capacity-custom').inputValue(),'75','An open calendar refreshes after preference changes');
        assert.equal(await taskPage.locator('#multi-plan-capacity-custom').evaluate(el=>el.checkValidity()),true);
        await taskPage.locator('#reevaluate-multi-plan-btn').click();
        assert.equal(await taskPage.evaluate(()=>hayyizDefaultCapacity()),75);

        // Calendar mobile layout, disclosure states, filters and event form integration.
        await taskPage.goto(base+'/calculator.html');
        await taskPage.evaluate(() => {
            const offsetDate = days => {
                const date = new Date();
                date.setHours(12, 0, 0, 0);
                date.setDate(date.getDate() + days);
                return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
            };
            const now = Date.now();
            localStorage.setItem('hayyiz-student-exams', JSON.stringify([
                { id:'ux-cal-exam-a', name:'اختبار الكيمياء', type:'exam', date:offsetDate(1), time:'18:00', updated:now },
                { id:'ux-cal-exam-b', name:'اختبار الفيزياء', type:'exam', date:offsetDate(1), time:'18:00', updated:now + 1 },
                { id:'ux-cal-exam-past', name:'اختبار سابق', type:'exam', date:offsetDate(-1), time:'10:00', updated:now + 2 }
            ]));
            localStorage.setItem('hayyiz-custom-events', JSON.stringify([
                { id:'ux-cal-assignment', name:'تسليم مشروع الكيمياء', type:'assignment', date:offsetDate(3), time:'12:00', updated:now + 3 },
                { id:'ux-cal-personal', name:'موعد شخصي', type:'personal', date:offsetDate(15), time:'09:00', updated:now + 4 }
            ]));
        });
        await taskPage.reload();
        for (const width of [390, 320]) {
            await taskPage.setViewportSize({width,height:844});
            assert(await taskPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), 'Calendar has no horizontal overflow at '+width+'px');
            assert.equal(await taskPage.locator('main').count(), 1, 'Calendar page has a single main landmark');
            assert.equal(await taskPage.locator('.timeline-section').evaluate(el=>el.tagName), 'SECTION', 'Student timeline uses a section inside main');
            const gridColumns = await taskPage.locator('.status-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length);
            assert.equal(gridColumns, 2, 'Status summary uses two columns on mobile at '+width+'px');
        }
        const firstEventCard = taskPage.locator('.timeline-card').filter({hasText:'اختبار الكيمياء'}).first();
        assert(await firstEventCard.count() === 1, 'The next-day exam is visible in the active timeline');
        assert.equal(await taskPage.locator('.timeline-card.conflict-warning').count(), 2, 'Two events sharing a date and time are both marked as conflicting');
        assert(await taskPage.locator('.timeline-card').count() === 4, 'Active timeline displays exams, assignments and personal appointments');
        const cardOverflow = await firstEventCard.locator('.card-action-bar').evaluate(el=>el.scrollWidth<=el.clientWidth+1);
        assert(cardOverflow, 'Event card actions wrap within the card width on mobile');
        const pastToggle = taskPage.locator('#toggle-past-events-btn');
        assert.equal(await pastToggle.getAttribute('aria-expanded'), 'false', 'Past events start collapsed');
        assert((await pastToggle.textContent()).includes('الأحداث السابقة (1)'));
        await pastToggle.click();
        assert.equal(await pastToggle.getAttribute('aria-expanded'), 'true', 'Past events disclosure reports its expanded state');
        assert(await taskPage.locator('#group-past').isVisible(), 'Past events become visible when expanded');
        await pastToggle.click();
        assert.equal(await pastToggle.getAttribute('aria-expanded'), 'false', 'Past events return to collapsed state');
        await taskPage.locator('.filter-tab-btn[data-filter="exam"]').click();
        assert.equal(await taskPage.locator('.filter-tab-btn[data-filter="exam"]').getAttribute('aria-pressed'), 'true');
        assert.equal(await taskPage.locator('.timeline-card').count(), 2, 'Exam filter shows only exams');
        await taskPage.locator('.filter-tab-btn[data-filter="assignment"]').click();
        assert.equal(await taskPage.locator('.filter-tab-btn[data-filter="assignment"]').getAttribute('aria-pressed'), 'true');
        assert.equal(await taskPage.locator('.timeline-card').count(), 1, 'Assignment filter shows assignments and projects');
        await taskPage.locator('.filter-tab-btn[data-filter="all"]').click();
        assert.equal(await taskPage.locator('.filter-tab-btn[data-filter="all"]').getAttribute('aria-pressed'), 'true');

        const openEventForm = taskPage.locator('#open-add-exam-btn');
        await openEventForm.click();
        assert.equal(await openEventForm.getAttribute('aria-expanded'), 'true');
        assert(await taskPage.locator('#event-form-card').isVisible(), 'Event form opens from the main toolbar');
        await taskPage.locator('.quick-exam-btn[data-title="تسليم واجب"]').click();
        assert.equal(await taskPage.locator('#event-type-input').inputValue(), 'assignment');
        assert.equal(await taskPage.locator('#event-subject-group').evaluate(el=>getComputedStyle(el).display), 'none');
        await taskPage.locator('#event-name-input').fill('تسليم واجب جديد');
        await taskPage.locator('#event-date-input').fill(await taskPage.evaluate(() => {
            const date = new Date(); date.setDate(date.getDate() + 2);
            return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
        }));
        await taskPage.locator('#event-time-input').fill('20:00');
        await taskPage.locator('#add-event-form').evaluate(form=>form.requestSubmit());
        assert.equal(await openEventForm.getAttribute('aria-expanded'), 'false', 'Saving an event closes and resets the form disclosure');
        assert(await taskPage.locator('.timeline-card').filter({hasText:'تسليم واجب جديد'}).count() === 1, 'New event appears in the timeline after saving');
        const savedEventCard = taskPage.locator('.timeline-card').filter({hasText:'تسليم واجب جديد'}).first();
        await savedEventCard.locator('.btn-edit-event').click();
        assert.equal(await openEventForm.getAttribute('aria-expanded'), 'true', 'Editing an event opens the form disclosure');
        await taskPage.locator('#cancel-event-form-btn').click();
        assert.equal(await openEventForm.getAttribute('aria-expanded'), 'false', 'Cancelling an event edit closes the form disclosure');
        await taskPage.setViewportSize({width:1024,height:900});
        assert(await taskPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), 'Calendar desktop layout has no horizontal overflow');

        // The task list remains readable and its filters/completed section expose their state.
        await taskPage.goto(base+'/todo.html');
        await taskPage.evaluate(() => {
            const today = getTodayLocal();
            const tomorrowDate = new Date(); tomorrowDate.setDate(tomorrowDate.getDate() + 1);
            const tomorrow = [tomorrowDate.getFullYear(), String(tomorrowDate.getMonth() + 1).padStart(2, '0'), String(tomorrowDate.getDate()).padStart(2, '0')].join('-');
            hayyizSaveTodos([
                { id: 'ux-today', text: 'واجب العلوم', date: today, minutes: 30, priority: 'high', taskType: 'assignment', completed: false, created: 1 },
                { id: 'ux-tomorrow', text: 'مراجعة الرياضيات', date: tomorrow, minutes: 45, priority: 'medium', taskType: 'review', completed: false, created: 2 },
                { id: 'ux-no-date', text: 'قراءة الفصل', minutes: 20, priority: 'low', taskType: 'reading', completed: false, created: 3 },
                { id: 'ux-complete', text: 'مهمة مكتملة', minutes: 15, priority: 'medium', taskType: 'assignment', completed: true, created: 4 }
            ]);
        });
        await taskPage.reload();
        await taskPage.setViewportSize({width:390,height:844});
        const taskCard = taskPage.locator('.todo-item').filter({hasText:'واجب العلوم'}).first();
        const taskLayout = await taskCard.evaluate(el => {
            const content = el.querySelector('.todo-content').getBoundingClientRect();
            const actions = el.querySelector('.todo-actions').getBoundingClientRect();
            return {
                display: getComputedStyle(el).display,
                contentBottom: content.bottom,
                actionsTop: actions.top
            };
        });
        assert.equal(taskLayout.display, 'grid', 'Task cards use the compact mobile layout at 390px');
        assert(taskLayout.actionsTop >= taskLayout.contentBottom - 1, 'Task actions sit below the title and metadata on mobile');
        assert(await taskPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), 'Task cards and filters have no horizontal overflow at 390px');
        assert(await taskPage.locator('#todo-search-wrap').isVisible(), 'Search appears when the task count reaches four');
        await taskPage.locator('.filter-btn[data-filter="today"]').click();
        assert.equal(await taskPage.locator('.filter-btn[data-filter="today"]').getAttribute('aria-pressed'), 'true');
        assert.equal(await taskPage.locator('.todo-item').count(), 1, 'Today filter keeps only today and overdue tasks');
        await taskPage.locator('.filter-btn[data-filter="completed"]').click();
        assert.equal(await taskPage.locator('.filter-btn[data-filter="completed"]').getAttribute('aria-pressed'), 'true');
        assert.equal(await taskPage.locator('.todo-item').count(), 1, 'Completed filter shows completed tasks');
        await taskPage.locator('.filter-btn[data-filter="all"]').click();
        const completedToggle = taskPage.getByRole('button', {name:'عرض المكتملة',exact:true});
        assert.equal(await completedToggle.getAttribute('aria-expanded'), 'false');
        await completedToggle.click();
        assert.equal(await taskPage.getByRole('button', {name:'إخفاء المكتملة',exact:true}).getAttribute('aria-expanded'), 'true');
        assert(await taskPage.locator('#todo-completed-list').isVisible(), 'Completed tasks become visible when expanded');
        await taskPage.getByRole('button', {name:'إخفاء المكتملة',exact:true}).click();
        assert.equal(await taskPage.locator('#todo-completed-list').evaluate(el=>el.classList.contains('hidden')), true);
        await taskPage.locator('#todo-search-input').fill('العلوم');
        assert.equal(await taskPage.locator('.todo-item').count(), 1, 'Task search narrows results without breaking the list');
        await taskPage.locator('#todo-search-input').fill('');
        await taskPage.setViewportSize({width:1024,height:900});
        assert.equal(await taskCard.evaluate(el=>getComputedStyle(el).display), 'flex', 'Desktop task cards retain their existing horizontal layout');

        assert.deepEqual(errors,[],'No uncaught application errors in task/calendar integration');
        console.log('Task/calendar integration PASSED: deadlines, planning, responsive task cards, filters, search and completed-task disclosure.');
        await standalone.close();
        // Automatic recommendations must follow the same daily allocation across all three tools.
        const recommendations = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
        await recommendations.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
        await recommendations.route(base+'/__test_blank',route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Test transition</title>'}));
        const recommendationErrors=[];
        let recPage=await recommendations.newPage();
        const watchRecommendations = p=>{p.setDefaultTimeout(10000);p.on('pageerror',e=>recommendationErrors.push(e.message));p.on('dialog',d=>d.accept());};
        watchRecommendations(recPage);
        await recPage.goto(base);
        await recPage.evaluate(()=>{
            localStorage.clear();
            const d=new Date();d.setDate(d.getDate()+5);
            const later=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
            localStorage.setItem('hayyiz-pref-daily-capacity','10');
            hayyizSaveTodos([
                {id:'rec-urgent',text:'واجب اليوم',date:getTodayLocal(),minutes:30,priority:'medium',completed:false},
                {id:'rec-later',text:'مراجعة مؤجلة',date:later,minutes:120,focusDone:30,priority:'high',completed:false}
            ]);
        });
        await recPage.goto(base);
        assert.equal(await recPage.locator('.dash-now-title').textContent(),'واجب اليوم');
        await recPage.goto(base+'/todo.html');
        assert.equal(await recPage.locator('.todo-hero-title').textContent(),'واجب اليوم');
        assert.match(await recPage.locator('.todo-hero-meta').textContent(),/ضمن خطة اليوم 10 دقيقة/);
        await recPage.locator('#hero-action-btn').click();
        await recPage.waitForURL('**/pomodoro.html?**');await recPage.waitForLoadState('load');
        assert.equal(await recPage.locator('#timer-display').textContent(),'10:00');
        assert.equal(await recPage.evaluate(()=>localStorage.getItem('hayyiz-pref-work')),null);
        await recPage.locator('#timer-start-btn').click();
        const completedURL=recPage.url();
        // Leave the timer before expiring storage so its tick cannot consume the completion modal.
        await recPage.goto(base+'/__test_blank');
        await recPage.evaluate(()=>{
            const value=JSON.parse(localStorage.getItem('hayyiz-pomodoro-state'));
            value.endTime=Date.now()-1000;localStorage.setItem('hayyiz-pomodoro-state',JSON.stringify(value));
        });
        await recPage.goto(completedURL);
        await recPage.locator('.session-end-overlay').waitFor();
        assert.equal(await recPage.getByRole('button',{name:/المهمة التالية:/}).count(),0,'No automatic next task after the daily budget is spent');
        await recPage.goto(base+'/todo.html');
        assert.match(await recPage.locator('.todo-hero-card').textContent(),/مهامك محفوظة خارج وقت اليوم المتاح/);
        assert.equal(await recPage.locator('#hero-action-btn').count(),0);
        assert.equal(await recPage.evaluate(()=>hayyizGetTodos().filter(t=>!t.completed).length),2);
        // A stale card must recheck the budget even if storage changes without a UI notification.
        await recPage.evaluate(()=>{
            localStorage.removeItem('hayyiz-focus-history');
            localStorage.removeItem('hayyiz-focus-history-state');
            localStorage.removeItem('hayyiz-pomodoro-state');
            localStorage.removeItem('hayyiz-focus-minutes-today');
            hayyizSetTodayRemainingMinutes(10);
        });
        await recPage.locator('#hero-action-btn').waitFor();
        await recPage.evaluate(()=>{
            const prefs=hayyizGetPlanningPreferences();prefs.overrides[getTodayLocal()].minutes=0;
            localStorage.setItem('hayyiz-planning-preferences',JSON.stringify(prefs));
        });
        await recPage.locator('#hero-action-btn').click();
        assert.equal(new URL(recPage.url()).pathname,'/todo.html');
        assert.equal(await recPage.locator('#hero-action-btn').count(),0);
        // Recovered completion: only seven daily minutes remain for the next planned task.
        await recPage.evaluate(()=>{
            localStorage.clear();localStorage.setItem('hayyiz-pref-daily-capacity','10');
            hayyizSaveTodos([
                {id:'rec-done',text:'مهمة منجزة',minutes:3,focusDone:3,completed:true},
                {id:'rec-next',text:'الواجب التالي',date:getTodayLocal(),minutes:30,priority:'medium',completed:false},
                {id:'rec-deferred',text:'عمل غير مؤرخ',minutes:120,focusDone:30,priority:'high',completed:false}
            ]);
            localStorage.removeItem('hayyiz-focus-history-state');
            hayyizSaveJSON('hayyiz-focus-history',{[getTodayLocal()]:3});
            hayyizSaveFocusState({mode:'focus',status:'idle',remainingSeconds:0,totalDuration:180,endTime:null,
                context:{type:'task',id:'rec-done',title:'مهمة منجزة'},pendingNextMode:'break',
                pendingCompletionModal:{workMinJustDone:3,isLongBreak:false,breakMin:5}});
        });
        await recPage.goto(base+'/pomodoro.html');
        await recPage.getByRole('button',{name:'المهمة التالية: الواجب التالي',exact:true}).click();
        await recPage.waitForURL('**/pomodoro.html?**');await recPage.waitForLoadState('load');
        assert.equal(await recPage.locator('#timer-display').textContent(),'07:00');
        assert.equal(await recPage.evaluate(()=>hayyizGetFocusState().context.id),'rec-next');
        // A running or paused saved session remains resumable even when the daily budget is zero.
        for(const status of ['running','paused']) {
            await recPage.locator(status==='running'?'#timer-start-btn':'#timer-pause-btn').click();
            await recPage.evaluate(()=>hayyizSetTodayRemainingMinutes(0));
            const saved=await recPage.evaluate(()=>hayyizGetFocusState());
            await recPage.goto(base+'/todo.html');
            assert.match(await recPage.locator('#hero-action-btn').textContent(),/متابعة الجلسة المحفوظة/);
            await recPage.locator('#hero-action-btn').click();
            await recPage.waitForURL(base+'/pomodoro.html');await recPage.waitForLoadState('load');
            const resumed=await recPage.evaluate(()=>hayyizGetFocusState());
            assert.equal(resumed.status,status);assert.equal(resumed.context.id,'rec-next');
            assert.equal(resumed.totalDuration,saved.totalDuration);assert.equal(resumed.endTime,saved.endTime);
            assert.equal(resumed.sessionId,saved.sessionId);
        }
        assert.deepEqual(recommendationErrors,[]);
        console.log('Shared recommendations PASSED: dashboard/Todo agreement, budgeted launch, stale/zero budget, next task, preserved running/paused sessions.');
        await recommendations.close();
        // Use the production backup UI and real browser IndexedDB. No SDK or
        // remote account is needed to verify local data ownership after reload.
        const integrity = await browser.newContext({serviceWorkers:'block',acceptDownloads:true});
        await integrity.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
        const integrityPage=await integrity.newPage(); integrityPage.setDefaultTimeout(10000);
        const integrityErrors=[];integrityPage.on('pageerror',error=>integrityErrors.push(error.message));
        integrityPage.on('dialog',dialog=>dialog.accept());
        await integrityPage.goto(base+'/about.html');
        assert.equal(await integrityPage.evaluate(()=>hayyizStorage.scope),'guest');
        // A small valid one-page PDF, including real object offsets and xref.
        const pdfParts=['%PDF-1.4\n'], pdfOffsets=[0];
        const pdfObjects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
            '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Contents 4 0 R >>','<< /Length 0 >>\nstream\n\nendstream'];
        pdfObjects.forEach((body,index)=>{pdfOffsets.push(Buffer.byteLength(pdfParts.join('')));pdfParts.push((index+1)+' 0 obj\n'+body+'\nendobj\n');});
        const xref=Buffer.byteLength(pdfParts.join(''));
        pdfParts.push('xref\n0 5\n0000000000 65535 f \n'+pdfOffsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')+
            'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
        const pdfSource=pdfParts.join('');
        const whiteboard={spaces:[{id:'smoke-pdf-space',name:'رسم النسخة الاحتياطية',updated:1,pageIndex:0,bgStyle:'plain',
            metadata:{pdf:{fileName:'smoke-lesson.pdf',pageCount:1}},pages:[{
                strokes:[{tool:'pen',color:'#000000',size:2,points:[{x:10,y:20,pressure:0.5},{x:30,y:40,pressure:0.75}]}],
                texts:[{id:'smoke-text',text:'فكرة محفوظة',x:15,y:25,size:18,color:'#1e293b'}]
            }]}]};
        await integrityPage.evaluate(async({whiteboard,pdfSource})=>{
            hayyizStorage.setItem('hayyiz-notes',JSON.stringify([{id:'guest-note',content:'ملاحظة الزائر المحفوظة'}]));
            hayyizSaveJSON('hayyiz-subjects',[{id:'smoke-subject',name:'الرياضيات'}]);
            hayyizSaveTodos([{id:'smoke-keyboard-task',text:'مراجعة باللوحة',subjectId:'smoke-subject',completed:false,minutes:15}]);
            hayyizStorage.setItem('hayyiz-free-spaces-v1',JSON.stringify(whiteboard));
            hayyizStorage.setItem('hayyiz-draw-prefs',JSON.stringify({penSize:3,inputMode:'pen-only'}));
            const db=await new Promise((resolve,reject)=>{
                const request=indexedDB.open(hayyizStorage.databaseName('hayyiz-pdf-db'),1);
                request.onupgradeneeded=()=>request.result.createObjectStore('pdf_blobs',{keyPath:'spaceId'});
                request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
            });
            try { await new Promise((resolve,reject)=>{
                const transaction=db.transaction('pdf_blobs','readwrite');
                transaction.objectStore('pdf_blobs').put({spaceId:'smoke-pdf-space',fileName:'smoke-lesson.pdf',
                    data:new TextEncoder().encode(pdfSource).buffer,updated:1});
                transaction.oncomplete=resolve;transaction.onabort=()=>reject(transaction.error);
            }); } finally { db.close(); }
        },{whiteboard,pdfSource});
        const [download]=await Promise.all([integrityPage.waitForEvent('download'),integrityPage.locator('#hayyiz-export-btn').click()]);
        const archive=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
        assert.equal(archive.version,3);assert.equal(archive.pdfFiles.length,1);
        assert.equal(archive.pdfFiles[0].id,'smoke-pdf-space');
        assert.equal(Buffer.from(archive.pdfFiles[0].data,'base64').toString('ascii'),pdfSource);
        assert.deepEqual(JSON.parse(archive.keys['hayyiz-free-spaces-v1']),whiteboard,'Actual export preserves stroke points and text');
        await integrityPage.evaluate(async()=>{
            ['hayyiz-notes','hayyiz-todos','hayyiz-free-spaces-v1','hayyiz-draw-prefs'].forEach(key=>hayyizStorage.removeItem(key));
            const db=await new Promise((resolve,reject)=>{
                const request=indexedDB.open(hayyizStorage.databaseName('hayyiz-pdf-db'),1);
                request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
            });
            try { await new Promise((resolve,reject)=>{
                const transaction=db.transaction('pdf_blobs','readwrite');transaction.objectStore('pdf_blobs').clear();
                transaction.oncomplete=resolve;transaction.onabort=()=>reject(transaction.error);
            }); } finally { db.close(); }
        });
        await Promise.all([
            integrityPage.waitForNavigation({waitUntil:'load'}),
            integrityPage.locator('#hayyiz-import-file').setInputFiles({name:'hayyiz-v3.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(archive))})
        ]);
        const restored=await integrityPage.evaluate(async()=>{
            const db=await new Promise((resolve,reject)=>{
                const request=indexedDB.open(hayyizStorage.databaseName('hayyiz-pdf-db'),1);
                request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
            });
            let record;
            try { record=await new Promise((resolve,reject)=>{
                const transaction=db.transaction('pdf_blobs','readonly'), request=transaction.objectStore('pdf_blobs').get('smoke-pdf-space');
                transaction.oncomplete=()=>resolve(request.result);transaction.onabort=()=>reject(transaction.error);
            }); } finally { db.close(); }
            return {drawing:JSON.parse(hayyizStorage.getItem('hayyiz-free-spaces-v1')),notes:JSON.parse(hayyizStorage.getItem('hayyiz-notes')),
                prefs:JSON.parse(hayyizStorage.getItem('hayyiz-draw-prefs')),fileName:record.fileName,bytes:Array.from(new Uint8Array(record.data))};
        });
        assert.deepEqual(restored.drawing,whiteboard);assert.equal(restored.fileName,'smoke-lesson.pdf');
        assert.equal(Buffer.from(restored.bytes).toString('ascii'),pdfSource);
        assert.equal(restored.notes[0].content,'ملاحظة الزائر المحفوظة');assert.equal(restored.prefs.penSize,3);
        // Native button semantics must work with both Space and Enter, including
        // the re-render and the completed-task tab, without a mouse click.
        await integrityPage.goto(base+'/subject.html?id=smoke-subject');
        const completeTask=integrityPage.getByRole('button',{name:'إكمال مهمة مراجعة باللوحة',exact:true});
        assert.equal(await completeTask.getAttribute('aria-pressed'),'false');
        await completeTask.focus();assert(await completeTask.evaluate(el=>document.activeElement===el));
        await integrityPage.keyboard.press('Space');
        await integrityPage.waitForFunction(()=>hayyizGetTaskById('smoke-keyboard-task')?.completed===true);
        await integrityPage.locator('#tab-tasks-done').focus();await integrityPage.keyboard.press('Enter');
        const reopenTask=integrityPage.getByRole('button',{name:'إلغاء إكمال مهمة مراجعة باللوحة',exact:true});
        assert.equal(await reopenTask.getAttribute('aria-pressed'),'true');
        await reopenTask.focus();await integrityPage.keyboard.press('Enter');
        await integrityPage.waitForFunction(()=>hayyizGetTaskById('smoke-keyboard-task')?.completed===false);
        await integrityPage.reload();assert.equal(await integrityPage.evaluate(()=>hayyizGetTaskById('smoke-keyboard-task').completed),false);
        await integrityPage.goto(base+'/about.html');
        const authKey='sb-dzfdbjnqtgltuguqqdkz-auth-token';
        const guestNotes=await integrityPage.evaluate(()=>hayyizStorage.getItem('hayyiz-notes'));
        await integrityPage.evaluate(({authKey})=>{
            localStorage.setItem(authKey,JSON.stringify({user:{id:'smoke-user-a'}}));
        },{authKey});
        assert.equal(await integrityPage.evaluate(()=>hayyizStorage.scope),'guest','An existing document retains its original owner');
        await integrityPage.reload();
        assert.equal(await integrityPage.evaluate(()=>hayyizStorage.scope),'user:smoke-user-a');
        assert.equal(await integrityPage.evaluate(()=>hayyizStorage.getItem('hayyiz-notes')),null,'Sign-in does not silently claim guest notes');
        assert.equal(await integrityPage.evaluate(()=>hayyizStorage.getItem('hayyiz-free-spaces-v1')),null,'Guest drawings stay separate');
        assert.equal(await integrityPage.evaluate(()=>hayyizStorage.databaseName('hayyiz-pdf-db')),'hayyiz-pdf-db--smoke-user-a');
        await integrityPage.evaluate(()=>hayyizStorage.setItem('hayyiz-notes','[{"id":"account-a","content":"ملاحظة حساب أ"}]'));
        await integrityPage.evaluate(({authKey})=>localStorage.setItem(authKey,JSON.stringify({user:{id:'smoke-user-b'}})),{authKey});
        await integrityPage.reload();
        assert.equal(await integrityPage.evaluate(()=>hayyizStorage.scope),'user:smoke-user-b');
        assert.equal(await integrityPage.evaluate(()=>hayyizStorage.getItem('hayyiz-notes')),null,'A second account cannot inherit the first account');
        await integrityPage.evaluate(()=>hayyizStorage.setItem('hayyiz-notes','[{"id":"account-b","content":"ملاحظة حساب ب"}]'));
        await integrityPage.evaluate(({authKey})=>localStorage.setItem(authKey,JSON.stringify({user:{id:'smoke-user-a'}})),{authKey});
        await integrityPage.reload();
        assert.equal(await integrityPage.evaluate(()=>JSON.parse(hayyizStorage.getItem('hayyiz-notes'))[0].id),'account-a');
        assert(!await integrityPage.evaluate(()=>Object.keys(hayyizStorage.guestSnapshot()).some(key=>key.startsWith('hayyiz-account:'))));
        const scopedTodo = await integrityPage.context().newPage();
        const scopedSummary = await integrityPage.context().newPage();
        for (const p of [scopedTodo, scopedSummary]) p.on('pageerror', error => integrityErrors.push(error.message));
        await scopedTodo.goto(base + '/todo.html');
        await scopedSummary.goto(base + '/index.html');
        await scopedSummary.evaluate(() => {
            window.__scopedSummaryRenders = 0;
            window.addEventListener('hayyiz:summary-rendered', () => window.__scopedSummaryRenders++);
        });
        await integrityPage.evaluate(() => hayyizStorage.setItem('hayyiz-todos', JSON.stringify([
            { id: 'scoped-cross-tab', text: 'مهمة من تبويب الحساب الآخر', minutes: 25, priority: 'high', completed: false }
        ])));
        await scopedTodo.waitForFunction(() => document.getElementById('todo-hero-card').textContent.includes('مهمة من تبويب الحساب الآخر'));
        await scopedSummary.waitForFunction(() => window.__scopedSummaryRenders > 0);
        const renderCount = await scopedSummary.evaluate(() => window.__scopedSummaryRenders);
        await integrityPage.evaluate(() => localStorage.setItem('hayyiz-account:unrelated:hayyiz-todos', '[]'));
        await scopedSummary.waitForTimeout(100);
        assert.equal(await scopedSummary.evaluate(() => window.__scopedSummaryRenders), renderCount, 'Foreign account events do not refresh this account');
        await scopedTodo.close(); await scopedSummary.close();
        await integrityPage.evaluate(authKey=>localStorage.removeItem(authKey),authKey);await integrityPage.reload();
        assert.equal(await integrityPage.evaluate(()=>hayyizStorage.scope),'guest');
        assert.equal(await integrityPage.evaluate(()=>hayyizStorage.getItem('hayyiz-notes')),guestNotes,'Signing out recovers guest data unchanged');
        assert.deepEqual(integrityErrors,[],'Backup, account reloads and keyboard completion have no uncaught errors');
        await integrity.close();
        console.log('Storage/backup/keyboard PASSED: real v3 export/import UI, drawing geometry and PDF bytes in IndexedDB, guest/account reload isolation, subject completion by Space and Enter.');
        // Confirm that the first-party collector remains active without third-party analytics.
        const privacy = await browser.newContext({serviceWorkers:'block'});
        const blockedAnalyticsRequests=[], collectionRequests=[];
        await privacy.route('**/*', async route=>{
            const request=route.request(), url=new URL(request.url());
            if(url.origin===base){
                if(url.pathname==='/api/analytics/collect'&&request.method()==='POST'){
                    try{collectionRequests.push(JSON.parse(request.postData()||'{}'));}catch(_){}
                }
                return route.continue();
            }
            if(url.hostname.includes(['googletag','manager'].join('')) || url.hostname.includes(['google','-analytics'].join('')) || url.hostname.includes(['analytics','.google.com'].join(''))) blockedAnalyticsRequests.push(url.href);
            return route.abort();
        });
        const privacyPage=await privacy.newPage(); privacyPage.setDefaultTimeout(10000);
        const privacyErrors=[]; privacyPage.on('pageerror',error=>privacyErrors.push(error.message));
        // Keep this smoke test focused on page/event payloads; seed today's local date so
        // the independent new/returning classification request cannot race these assertions.
        await privacyPage.addInitScript(()=>{const d=new Date();localStorage.setItem('hz_last_visit',d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'));});
        await privacyPage.goto(base+'/pomodoro.html?task=PRIVATE_TITLE&taskId=PRIVATE_ID&sessionMinutes=10');
        assert.equal(await privacyPage.locator('script[src$="/analytics.js"]').count(),0);
        assert.equal(await privacyPage.locator('script[src$="usage-analytics.js"]').count(),1,'The first-party collector script remains present on tracked pages');
        await privacyPage.waitForTimeout(150);
        assert.equal(collectionRequests.length,0,'Sensitive query URLs do not send browser-side events');
        const pageViewRequest=privacyPage.waitForRequest(request=>new URL(request.url()).pathname==='/api/analytics/collect'&&request.method()==='POST',{timeout:5000});
        await privacyPage.goto(base+'/todo.html');
        await privacyPage.waitForFunction(()=>window.__hayyizUsageAnalyticsLoaded===true);
        await pageViewRequest;
        assert.equal(await privacyPage.locator('script[src$="/analytics.js"]').count(),0);
        assert.equal(await privacyPage.locator('script[src$="usage-analytics.js"]').count(),1);
        assert(collectionRequests.some(event=>event.page==='/todo'&&event.event==='page_view'),'A clean page still sends its internal page_view event');
        collectionRequests.length=0;
        const subjectViewRequest=privacyPage.waitForRequest(request=>new URL(request.url()).pathname==='/api/analytics/collect'&&request.method()==='POST',{timeout:5000});
        await privacyPage.goto(base+'/subject.html?id=123');
        await subjectViewRequest;
        assert.equal(await privacyPage.locator('script[src$="usage-analytics.js"]').count(),1,'Subject page loads the first-party collector');
        assert.deepEqual(collectionRequests,[{page:'/subject',event:'page_view'}],'Subject query route sends only the normalized page and event, never its ID');
        assert.deepEqual(blockedAnalyticsRequests,[],'No requests are sent to removed third-party analytics hosts');
        assert.deepEqual(privacyErrors,[],'Pages have no uncaught browser errors');
        await privacy.close();
        console.log('Analytics removal browser check PASSED: no third-party requests; first-party page_view still posts to the internal collector.');
        // Warm app shell, then verify offline navigation in a fresh service-worker-enabled context.
        const offline = await browser.newContext();
        await offline.addCookies([{url:base,name:'hayyiz-smoke-clean-urls',value:'1'}]);
        await offline.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
        const offPage=await offline.newPage();offPage.setDefaultTimeout(10000);
        const offlineErrors=[];offPage.on('pageerror',error=>offlineErrors.push(error.message));
        await offPage.goto(base);
        await offPage.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
        await offPage.waitForFunction(()=>!!navigator.serviceWorker.controller);
        assert.equal(await offPage.evaluate(async()=>!!(await caches.match(new URL('./todo.html',location.href).href))?.redirected),true,
            'The actual precache contains a Pages-style redirected HTML response');
        await offPage.evaluate(()=>{
            hayyizSaveJSON('hayyiz-subjects',[{id:'offline-subject',name:'مادة دون اتصال'}]);
            hayyizSaveTodos([{id:'offline-task',text:'مهمة محفوظة دون اتصال',subjectId:'offline-subject',minutes:15,completed:false}]);
        });
        await offline.setOffline(true);
        for(const route of ['/todo.html?subjectId=offline-subject&source=PRIVATE_OFFLINE',
            '/todo?subjectId=offline-subject&source=PRIVATE_OFFLINE']) {
            const response=await offPage.goto(base+route);
            assert.equal(response.status(),200);assert.equal(new URL(offPage.url()).searchParams.get('subjectId'),'offline-subject');
            await offPage.locator('.todo-text').filter({hasText:'مهمة محفوظة دون اتصال'}).waitFor();
            await offPage.reload();
            assert.equal(await offPage.locator('.todo-text').filter({hasText:'مهمة محفوظة دون اتصال'}).count(),1,'Query-bearing Todo reloads while offline');
        }
        const cachedUrls=await offPage.evaluate(async()=>{
            const urls=[];for(const name of await caches.keys()) for(const request of await(await caches.open(name)).keys()) urls.push(request.url);return urls;
        });
        assert(!cachedUrls.some(url=>url.includes('PRIVATE_OFFLINE')||url.includes('subjectId=')),'Task-specific queries do not become cache keys');
        assert.equal((await offPage.goto(base+'/unknown-student-route?private=1')).status(),503,'Unknown routes cannot receive a cached application document');
        await offPage.goto(base+'/study-planner.html');
        await offPage.locator('#sp2-week-hours input').first().waitFor();
        assert.equal(await offPage.locator('#sp2-week-hours input').count(),7,'Offline planner restores all seven availability controls');
        assert.equal(await offPage.locator('#sp2-empty-state').isVisible(),true,'Offline planner renders its first-use empty state');
        assert.equal(await offPage.locator('#sp2-plan-view').isVisible(),false,'Offline planner does not show an empty plan as if one exists');
        assert.equal(await offPage.locator('#sp-exam-select').count(),0,'Offline planner no longer depends on the removed legacy exam selector');
        await offPage.goto(base+'/index.html');
        assert.equal(await offPage.evaluate(()=>window.__hayyizUsageAnalyticsLoaded),true,'The first-party usage collector is cached offline');
        assert.deepEqual(offlineErrors,[],'Offline query/alias/reload flows have no uncaught errors');
        console.log('Offline app shell PASSED: redirected precache, Todo query/extensionless navigation and reload, preserved tasks, canonical cache keys, unknown-route rejection, unvisited planner and first-party usage collector.');
        await offline.close();
    } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server.close());
