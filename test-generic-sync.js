const fs = require('fs');

// Mock browser environment for Node.js
global.window = global;
global.document = {
    readyState: 'complete',
    body: { classList: { toggle: () => {} } },
    documentElement: { classList: { toggle: () => {}, contains: () => false } },
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    addEventListener: () => {}
};

global.localStorage = {
    _data: {},
    getItem(k) { return this._data[k] || null; },
    setItem(k, v) { this._data[k] = String(v); },
    removeItem(k) { delete this._data[k]; },
    clear() { this._data = {}; }
};

// Mock Supabase client & sync database with incremental query support
let currentUser = null;
let mockDb = [];
let mockServerNow = Date.UTC(2027, 0, 1, 0, 0, 0);
let failNextUpsert = 0;
let onNextUpsertFailure = null;
let nextUpsertFailureMessage = null;
let deferNextUpsert = null;
let lastReadUsedIncremental = null;
let delayedGetUserResponses = [];

function createMockQuery() {
    return {
        _toolFilter: null,
        _userFilter: null,
        _gtFilter: null,
        select() { return this; },
        eq(col, val) {
            if (col === 'tool') this._toolFilter = val;
            if (col === 'user_id') this._userFilter = val;
            return this;
        },
        gt(col, val) {
            if (col === 'updated_at' || col === 'server_updated_at') this._gtFilter = val;
            return this;
        },
        then(resolve) {
            lastReadUsedIncremental = Boolean(this._gtFilter);
            if (mockDb === null) {
                resolve({ data: null, error: { message: 'Network Error' } });
                return;
            }
            let res = mockDb;
            if (this._toolFilter) {
                res = res.filter(row => row.tool === this._toolFilter);
            }
            if (this._userFilter) {
                res = res.filter(row => row.user_id === this._userFilter);
            }
            if (this._gtFilter) {
                res = res.filter(row => (row.server_updated_at || row.updated_at) && (row.server_updated_at || row.updated_at) > this._gtFilter);
            }
            resolve({ data: JSON.parse(JSON.stringify(res)), error: null });
        },
        async upsert(payloads, options) {
            if (mockDb === null) return { error: { message: 'Network Error' } };
            if (failNextUpsert > 0) {
                failNextUpsert--;
                if (onNextUpsertFailure) {
                    const notifyFailure = onNextUpsertFailure;
                    onNextUpsertFailure = null;
                    notifyFailure();
                }
                const message = nextUpsertFailureMessage || 'Write rejected';
                nextUpsertFailureMessage = null;
                return { error: { message } };
            }
            const list = Array.isArray(payloads) ? payloads : [payloads];
            list.forEach(payload => {
                const idx = mockDb.findIndex(r => r.user_id === payload.user_id && r.tool === payload.tool && r.item_id === payload.item_id);
                if (idx >= 0) {
                    mockDb[idx] = { ...JSON.parse(JSON.stringify(payload)), server_updated_at: new Date(++mockServerNow).toISOString() };
                } else {
                    mockDb.push({ ...JSON.parse(JSON.stringify(payload)), server_updated_at: new Date(++mockServerNow).toISOString() });
                }
            });
            if (deferNextUpsert) {
                const deferred = deferNextUpsert;
                deferNextUpsert = null;
                deferred.started();
                await deferred.response;
            }
            return { error: null };
        }
    };
}

global.supabaseClient = {
    auth: {
        async getUser() {
            if (delayedGetUserResponses.length > 0) return await delayedGetUserResponses.shift();
            if (!currentUser) return { data: { user: null }, error: null };
            return { data: { user: currentUser }, error: null };
        },
        onAuthStateChange(cb) {
            this._authCb = cb;
        }
    },
    from(table) {
        return createMockQuery();
    },
    async rpc(name) {
        if (name === 'get_sync_server_time') return { data: new Date(++mockServerNow).toISOString(), error: null };
        return { data: null, error: { message: 'Unknown RPC' } };
    }
};

// Load common.js and sync.js
const commonJs = fs.readFileSync('./common.js', 'utf8');
eval(commonJs);

global.hayyizHasAccountConsent = async () => true;
const syncJs = fs.readFileSync('./sync.js', 'utf8');
eval(syncJs);

let passed = 0;
let failed = 0;

function assert(cond, msg) {
    if (cond) {
        console.log(`✅ PASS: ${msg}`);
        passed++;
    } else {
        console.error(`❌ FAIL: ${msg}`);
        failed++;
    }
}

async function runTests() {
    console.log('=== RUNNING VERIFICATION TEST SUITE ===\n');

    currentUser = { id: 'user_dev_1' };
    mockDb = [];
    localStorage.clear();

    // SCENARIO 1: Notes Delete -> Refresh -> Remains Deleted
    console.log('--- SCENARIO 1: Notes Delete -> Refresh ---');
    const note1 = { id: 'n1', title: 'ملاحظة 1', content: 'محتوى 1', created: 1000, updated: 1000 };
    localStorage.setItem('hayyiz-notes', JSON.stringify([note1]));
    await hayyizUploadNote(note1);

    // User deletes note1 locally
    localStorage.setItem('hayyiz-notes', JSON.stringify([]));
    await hayyizDeleteRemoteNote('n1', note1);

    // Verify remote tombstone payload has non-null data and deleted_at
    const tombstoneRow1 = mockDb.find(r => r.tool === 'notes' && r.item_id === 'n1');
    assert(tombstoneRow1 && tombstoneRow1.data !== null && typeof tombstoneRow1.data === 'object' && tombstoneRow1.deleted_at !== null, 'Scenario 1: Tombstone payload contains data != null and deleted_at != null');

    // Refresh / Sync simulation
    await hayyizSyncNotes();
    const notesAfterRefresh = JSON.parse(localStorage.getItem('hayyiz-notes') || '[]');
    assert(notesAfterRefresh.length === 0, 'Scenario 1: Deleted note does NOT return on refresh');

    // SCENARIO 2: Notes Cross-Device Delete
    console.log('\n--- SCENARIO 2: Notes Cross-Device Delete ---');
    // Device A creates N2
    const note2 = { id: 'n2', title: 'ملاحظة 2', content: 'محتوى 2', created: 2000, updated: 2000 };
    localStorage.setItem('hayyiz-notes', JSON.stringify([note2]));
    await hayyizUploadNote(note2);

    // Device B syncs and receives N2
    localStorage.clear();
    await hayyizSyncNotes();
    let notesB = JSON.parse(localStorage.getItem('hayyiz-notes') || '[]');
    assert(notesB.length === 1 && notesB[0].id === 'n2', 'Scenario 2: Device B receives Note 2');

    // Device A deletes N2
    await hayyizDeleteRemoteNote('n2');

    // Device B syncs
    await hayyizSyncNotes();
    notesB = JSON.parse(localStorage.getItem('hayyiz-notes') || '[]');
    assert(notesB.length === 0, 'Scenario 2: Device B removes Note 2 after Device A deletes it');

    // SCENARIO 3: Todo Complete & Uncomplete Cross-Device
    console.log('\n--- SCENARIO 3: Todo Complete & Uncomplete Cross-Device ---');
    const task1 = { id: 't1', text: 'مهمة 1', completed: false, priority: 'high', created: 1000, updated: 1000 };
    localStorage.setItem('hayyiz-todos', JSON.stringify([task1]));
    await hayyizUploadItem('todos', 't1', task1);

    // Device B syncs
    localStorage.clear();
    await hayyizSyncTool('todos');
    let todosB = JSON.parse(localStorage.getItem('hayyiz-todos') || '[]');
    assert(todosB.length === 1 && todosB[0].completed === false, 'Scenario 3: Device B receives uncompleted Task 1');

    // Device A completes Task 1
    const task1Completed = { ...task1, completed: true, updated: 3000 };
    await hayyizUploadItem('todos', 't1', task1Completed);

    // Device B syncs
    await hayyizSyncTool('todos');
    todosB = JSON.parse(localStorage.getItem('hayyiz-todos') || '[]');
    assert(todosB[0].completed === true, 'Scenario 3: Device B sees completed status after Device A completes Task 1');

    // Device B uncompletes Task 1
    const task1Uncompleted = { ...todosB[0], completed: false, updated: 5000 };
    localStorage.setItem('hayyiz-todos', JSON.stringify([task1Uncompleted]));
    await hayyizUploadItem('todos', 't1', task1Uncompleted);

    // Device A syncs
    await hayyizSyncTool('todos');
    const todosA = JSON.parse(localStorage.getItem('hayyiz-todos') || '[]');
    assert(todosA[0].completed === false, 'Scenario 3: Device A sees uncompleted status after Device B uncompletes Task 1');

    // SCENARIO 4: Habits Cross-Device Sync
    console.log('\n--- SCENARIO 4: Habits Cross-Device Sync ---');
    const habit1 = { id: 'hb1', name: 'قراءة كتاب', streak: 3, lastCompleted: '2026-05-10', created: 1000, updated: 1000 };
    localStorage.setItem('hayyiz-habits', JSON.stringify([habit1]));
    await hayyizUploadItem('habits', 'hb1', habit1);

    localStorage.clear();
    await hayyizSyncTool('habits');
    const habitsB = JSON.parse(localStorage.getItem('hayyiz-habits') || '[]');
    assert(habitsB.length === 1 && habitsB[0].streak === 3, 'Scenario 4: Habits sync correctly to Device B');

    // SCENARIO 5: Calendar Add / Edit / Delete
    console.log('\n--- SCENARIO 5: Calendar Add / Edit / Delete ---');
    const exam1 = { id: 'ex1', name: 'اختبار الفيزياء', date: '2026-06-10', type: 'exam', updated: 1000 };
    localStorage.setItem('hayyiz-student-exams', JSON.stringify([exam1]));
    await hayyizUploadItem('student-exams', 'ex1', exam1);

    localStorage.clear();
    await hayyizSyncTool('student-exams');
    let examsB = JSON.parse(localStorage.getItem('hayyiz-student-exams') || '[]');
    assert(examsB.length === 1 && examsB[0].name === 'اختبار الفيزياء', 'Scenario 5: Calendar exam syncs to Device B');

    // Edit exam
    const exam1Edited = { ...exam1, name: 'اختبار الفيزياء المتقدم', updated: 4000 };
    await hayyizUploadItem('student-exams', 'ex1', exam1Edited);
    await hayyizSyncTool('student-exams');
    examsB = JSON.parse(localStorage.getItem('hayyiz-student-exams') || '[]');
    assert(examsB[0].name === 'اختبار الفيزياء المتقدم', 'Scenario 5: Calendar exam edit syncs to Device B');

    // Delete exam
    await hayyizDeleteRemoteItem('student-exams', 'ex1');
    await hayyizSyncTool('student-exams');
    examsB = JSON.parse(localStorage.getItem('hayyiz-student-exams') || '[]');
    assert(examsB.length === 0, 'Scenario 5: Calendar exam deletion syncs tombstone to Device B');

    // SCENARIO 6: Pomodoro Preferences Sync & Stable Timestamp
    console.log('\n--- SCENARIO 6: Pomodoro Preferences & Stable Timestamps ---');
    localStorage.setItem('hayyiz-pref-work', '40');
    localStorage.setItem('hayyiz-pref-break', '8');
    localStorage.setItem('hayyiz-pref-long', '20');
    localStorage.setItem('hayyiz-pomodoro-prefs-updated', '123456');
    await hayyizUploadItem('pomodoro-prefs', 'prefs', { work: '40', break: '8', long: '20' });

    localStorage.clear();
    await hayyizSyncTool('pomodoro-prefs');
    assert(localStorage.getItem('hayyiz-pref-work') === '40', 'Scenario 6: Pomodoro prefs work duration synced');

    const tsBefore = localStorage.getItem('hayyiz-pomodoro-prefs-updated');
    await hayyizSyncTool('pomodoro-prefs');
    const tsAfter = localStorage.getItem('hayyiz-pomodoro-prefs-updated');
    assert(tsBefore === tsAfter, 'Scenario 6: Page refresh / sync does NOT mutate stable metadata timestamp');

    // SCENARIO 7: Offline Deletion -> Reconnect -> Sync
    console.log('\n--- SCENARIO 7: Offline Deletion -> Reconnect -> Sync ---');
    // Device A goes offline
    const noteOffline = { id: 'n_off', title: 'أوفلاين', content: 'محتوى أوفلاين', created: 1000, updated: 1000 };
    localStorage.setItem('hayyiz-notes', JSON.stringify([noteOffline]));
    await hayyizUploadNote(noteOffline);

    // Simulate network disconnect
    let networkDbBackup = mockDb;
    mockDb = null; // network down

    // Delete offline with previous note data
    localStorage.setItem('hayyiz-notes', JSON.stringify([]));
    hayyizRecordLocalDelete('notes', 'n_off', 5000, noteOffline);

    // Reconnect network
    mockDb = networkDbBackup;

    // Run sync on Device A (clear last sync time to simulate offline sync cycle)
    localStorage.removeItem('hayyiz-sync-last-time-notes');
    await hayyizSyncNotes();

    // Verify tombstone sent on reconnect has non-null data
    const tombstoneOffline = mockDb.find(r => r.tool === 'notes' && r.item_id === 'n_off');
    assert(tombstoneOffline && tombstoneOffline.data !== null && tombstoneOffline.deleted_at !== null, 'Scenario 7: Reconnected tombstone has non-null data and deleted_at');

    // Device B syncs
    localStorage.clear();
    await hayyizSyncNotes();
    const notesBOffline = JSON.parse(localStorage.getItem('hayyiz-notes') || '[]');
    assert(notesBOffline.length === 0, 'Scenario 7: Offline deletion pushes tombstone on reconnect and removes item on Device B');

    // SCENARIO 7B: Pending Tombstone Retention, Retry, and Account Isolation
    console.log('\n--- SCENARIO 7B: Aged Offline Tombstone Retry & Isolation ---');
    const oldDeleteTime = Date.now() - (31 * 24 * 60 * 60 * 1000);
    const agedNote = { id: 'n_aged', title: 'حذف قديم', content: 'بيانات محذوفة', created: oldDeleteTime - 1000, updated: oldDeleteTime - 1000 };
    const isolationRows = () => [
        { user_id: 'user_dev_1', tool: 'notes', item_id: 'n_aged', data: agedNote, updated_at: new Date(agedNote.updated).toISOString(), deleted_at: null },
        { user_id: 'user_dev_1', tool: 'notes', item_id: 'n_shared', data: { id: 'n_shared', title: 'للمستخدم الحالي', updated: oldDeleteTime - 1 }, updated_at: new Date(oldDeleteTime - 1).toISOString(), deleted_at: null },
        { user_id: 'user_other', tool: 'notes', item_id: 'n_aged', data: { id: 'n_aged', title: 'حساب آخر', updated: oldDeleteTime - 1000 }, updated_at: new Date(oldDeleteTime - 1000).toISOString(), deleted_at: null }
    ];
    mockDb = isolationRows();
    localStorage.clear();
    localStorage.setItem('hayyiz-notes', JSON.stringify([]));
    localStorage.removeItem('hayyiz-sync-last-time-notes');
    mockDb = null;
    hayyizRecordLocalDelete('notes', 'n_aged', oldDeleteTime, agedNote);
    const realNow = Date.now;
    Date.now = () => oldDeleteTime + (31 * 24 * 60 * 60 * 1000) + 1;
    hayyizCleanupOldLocalTombstones();
    let agedRegistry = JSON.parse(localStorage.getItem('hayyiz-deleted-items') || '{}');
    assert(agedRegistry['notes:n_aged'] && agedRegistry['notes:n_aged'].synced === false, 'Scenario 7B: Unconfirmed tombstone survives more than 30 days offline');

    mockDb = isolationRows();
    failNextUpsert = 1;
    const pendingOperationId = JSON.parse(localStorage.getItem('hayyiz-deleted-items'))['notes:n_aged'].operationId;
    await hayyizSyncNotes();
    agedRegistry = JSON.parse(localStorage.getItem('hayyiz-deleted-items') || '{}');
    const firstAttemptRow = mockDb.find(r => r.user_id === 'user_dev_1' && r.tool === 'notes' && r.item_id === 'n_aged');
    assert(agedRegistry['notes:n_aged'] && agedRegistry['notes:n_aged'].synced === false && agedRegistry['notes:n_aged'].operationId === pendingOperationId && firstAttemptRow.deleted_at === null, 'Scenario 7B: Failed remote delete remains pending with its operation ID');

    await hayyizSyncNotes();
    agedRegistry = JSON.parse(localStorage.getItem('hayyiz-deleted-items') || '{}');
    const confirmedRow = mockDb.find(r => r.user_id === 'user_dev_1' && r.tool === 'notes' && r.item_id === 'n_aged');
    assert(confirmedRow.deleted_at !== null && agedRegistry['notes:n_aged'].synced === true && agedRegistry['notes:n_aged'].operationId === pendingOperationId, 'Scenario 7B: Retry confirms the same delete operation');
    assert(mockDb.find(r => r.user_id === 'user_other' && r.item_id === 'n_aged').deleted_at === null, 'Scenario 7B: Deletion does not affect another account with the same item ID');
    assert(mockDb.find(r => r.user_id === 'user_dev_1' && r.item_id === 'n_shared').deleted_at === null, 'Scenario 7B: Deletion does not affect another item in the same account');

    localStorage.clear();
    localStorage.setItem('hayyiz-notes', JSON.stringify([agedNote]));
    await hayyizSyncNotes();
    const notesAfterAgedDelete = JSON.parse(localStorage.getItem('hayyiz-notes') || '[]');
    assert(!notesAfterAgedDelete.some(note => note.id === 'n_aged'), 'Scenario 7B: Deleted item does not return after another sync');

    // Legacy numeric tombstones have no acknowledgement field and must be treated as pending.
    localStorage.clear();
    mockDb = [];
    localStorage.setItem('hayyiz-notes', JSON.stringify([]));
    localStorage.setItem('hayyiz-deleted-items', JSON.stringify({ 'notes:n_legacy': oldDeleteTime }));
    Date.now = () => oldDeleteTime + (31 * 24 * 60 * 60 * 1000) + 1;
    hayyizCleanupOldLocalTombstones();
    assert(JSON.parse(localStorage.getItem('hayyiz-deleted-items') || '{}')['notes:n_legacy'] === oldDeleteTime, 'Scenario 7B: Legacy tombstone format remains pending after 30 days');
    await hayyizSyncNotes();
    assert(mockDb.some(r => r.user_id === 'user_dev_1' && r.item_id === 'n_legacy' && r.deleted_at), 'Scenario 7B: Legacy tombstone is uploaded and acknowledged');
    Date.now = realNow;

    // SCENARIO 8: First Login Merge
    console.log('\n--- SCENARIO 8: First Login Merge ---');
    mockDb = [
        { user_id: 'user_dev_1', tool: 'todos', item_id: 't_remote', data: { id: 't_remote', text: 'مهمة سحابية', created: 1000, updated: 1000 }, updated_at: '2026-01-01T00:00:00Z', deleted_at: null }
    ];

    // Local unauthenticated data before login
    localStorage.setItem('hayyiz-todos', JSON.stringify([
        { id: 't_local', text: 'مهمة محلية', created: 2000, updated: 2000 }
    ]));

    // User logs in and runs sync
    await hayyizSyncTool('todos');
    const todosMerged = JSON.parse(localStorage.getItem('hayyiz-todos') || '[]');
    assert(todosMerged.length === 2 && todosMerged.some(t => t.id === 't_local') && todosMerged.some(t => t.id === 't_remote'), 'Scenario 8: First login merges local and remote data without data loss');

    // SCENARIO 9: Stale-State Audit Verification
    console.log('\n--- SCENARIO 9: Stale-State Audit Verification ---');
    const taskNewState = { id: 't_audit', text: 'النص الحديث جداً', completed: true, updated: 999999 };
    localStorage.setItem('hayyiz-todos', JSON.stringify([taskNewState]));
    await hayyizUploadItem('todos', 't_audit', taskNewState);

    const remoteRow = mockDb.find(r => r.tool === 'todos' && r.item_id === 't_audit');
    assert(remoteRow && remoteRow.data.text === 'النص الحديث جداً' && remoteRow.data.completed === true, 'Scenario 9: Payload sent to Supabase equals exact final local state');

    // SCENARIO 10: Collection and Single Tombstone Timestamp Conflicts
    console.log('\n--- SCENARIO 10: Local/Remote Tombstone Timestamp Conflicts ---');
    const conflictNow = Date.now();
    async function checkCollectionTombstoneConflict(label, localTime, remoteTime, expectedTime) {
        mockDb = [{
            user_id: 'user_dev_1', tool: 'notes', item_id: 'n_conflict',
            data: { id: 'n_conflict', title: 'محذوف', updated: remoteTime - 1 },
            updated_at: new Date(remoteTime).toISOString(), deleted_at: new Date(remoteTime).toISOString()
        }];
        localStorage.clear();
        localStorage.setItem('hayyiz-notes', JSON.stringify([]));
        localStorage.removeItem('hayyiz-sync-last-time-notes');
        hayyizRecordLocalDelete('notes', 'n_conflict', localTime, { id: 'n_conflict', title: 'محذوف محليًا' });
        await hayyizSyncNotes();
        const row = mockDb[0];
        const marker = JSON.parse(localStorage.getItem('hayyiz-deleted-items') || '{}')['notes:n_conflict'];
        assert(Date.parse(row.deleted_at) === expectedTime && marker.synced === true, `Scenario 10: Collection ${label} tombstone conflict resolves to the newest/equal deletion`);
    }
    await checkCollectionTombstoneConflict('local newer', conflictNow - 1000, conflictNow - 2000, conflictNow - 1000);
    await checkCollectionTombstoneConflict('remote newer', conflictNow - 2000, conflictNow - 1000, conflictNow - 1000);
    await hayyizSyncNotes();
    assert(lastReadUsedIncremental === true, 'Scenario 10: Confirmed cloud tombstone does not force full fetches on later syncs');
    await checkCollectionTombstoneConflict('equal timestamps', conflictNow - 1000, conflictNow - 1000, conflictNow - 1000);

    async function checkSingleTombstoneConflict(label, localTime, remoteTime, expectedTime) {
        mockDb = [{
            user_id: 'user_dev_1', tool: 'academic-goal', item_id: 'goal',
            data: { goal: 'هدف محذوف', updatedAt: remoteTime - 1 },
            updated_at: new Date(remoteTime).toISOString(), deleted_at: new Date(remoteTime).toISOString()
        }];
        localStorage.clear();
        localStorage.removeItem('hayyiz-sync-last-time-academic-goal');
        hayyizRecordLocalDelete('academic-goal', 'goal', localTime, { goal: 'هدف محذوف محليًا' });
        await hayyizSyncTool('academic-goal');
        const row = mockDb[0];
        const marker = JSON.parse(localStorage.getItem('hayyiz-deleted-items') || '{}')['academic-goal:goal'];
        assert(Date.parse(row.deleted_at) === expectedTime && marker.synced === true, `Scenario 10: Single ${label} tombstone conflict resolves to the newest/equal deletion`);
    }
    await checkSingleTombstoneConflict('local newer', conflictNow - 1000, conflictNow - 2000, conflictNow - 1000);
    await checkSingleTombstoneConflict('remote newer', conflictNow - 2000, conflictNow - 1000, conflictNow - 1000);
    await checkSingleTombstoneConflict('equal timestamps', conflictNow - 1000, conflictNow - 1000, conflictNow - 1000);

    // A later local edit supersedes an older local delete, even when the cloud has a tombstone.
    const activeLocalTime = conflictNow - 500;
    const oldLocalDeleteTime = conflictNow - 1000;
    const cloudDeleteTime = conflictNow - 750;
    mockDb = [{
        user_id: 'user_dev_1', tool: 'academic-goal', item_id: 'goal',
        data: { goal: 'هدف محذوف', updatedAt: cloudDeleteTime - 1 },
        updated_at: new Date(cloudDeleteTime).toISOString(), deleted_at: new Date(cloudDeleteTime).toISOString()
    }];
    localStorage.clear();
    const editedGoal = { goal: 'تعديل محلي أحدث', updatedAt: activeLocalTime };
    localStorage.setItem('hayyiz-academic-goal', JSON.stringify(editedGoal));
    hayyizRecordLocalDelete('academic-goal', 'goal', oldLocalDeleteTime, { goal: 'حذف محلي قديم' });
    await hayyizSyncTool('academic-goal');
    assert(JSON.parse(localStorage.getItem('hayyiz-academic-goal')).goal === editedGoal.goal && mockDb[0].deleted_at === null, 'Scenario 10: Active single-item edit newer than both tombstones is kept and uploaded');
    assert(!JSON.parse(localStorage.getItem('hayyiz-deleted-items') || '{}')['academic-goal:goal'], 'Scenario 10: Superseded single-item delete marker is cleared');

    mockDb = [{
        user_id: 'user_dev_1', tool: 'notes', item_id: 'n_active',
        data: { id: 'n_active', title: 'عنصر محذوف', updated: cloudDeleteTime - 1 },
        updated_at: new Date(cloudDeleteTime).toISOString(), deleted_at: new Date(cloudDeleteTime).toISOString()
    }];
    localStorage.clear();
    const editedNote = { id: 'n_active', title: 'تعديل محلي أحدث', updated: activeLocalTime };
    localStorage.setItem('hayyiz-notes', JSON.stringify([editedNote]));
    hayyizRecordLocalDelete('notes', 'n_active', oldLocalDeleteTime, { id: 'n_active', title: 'حذف محلي قديم' });
    await hayyizSyncNotes();
    assert(mockDb[0].deleted_at === null && mockDb[0].data.title === editedNote.title, 'Scenario 10: Active collection edit newer than both tombstones is kept and uploaded');
    assert(!JSON.parse(localStorage.getItem('hayyiz-deleted-items') || '{}')['notes:n_active'], 'Scenario 10: Superseded collection delete marker is cleared');

    mockDb = [{
        user_id: 'user_dev_1', tool: 'academic-goal', item_id: 'goal',
        data: { goal: 'هدف قديم', updatedAt: conflictNow - 2000 },
        updated_at: new Date(conflictNow - 1500).toISOString(), deleted_at: new Date(conflictNow - 1000).toISOString()
    }];
    localStorage.clear();
    localStorage.setItem('hayyiz-academic-goal', JSON.stringify({ goal: 'هدف قديم', updatedAt: conflictNow - 2000 }));
    await hayyizSyncTool('academic-goal');
    assert(localStorage.getItem('hayyiz-academic-goal') === null, 'Scenario 10: Old single-item state is removed by newer cloud tombstone');

    // A stale local item must not override a newer cloud tombstone.
    mockDb = [{
        user_id: 'user_dev_1', tool: 'notes', item_id: 'n_old_device',
        data: { id: 'n_old_device', title: 'قديم', updated: conflictNow - 2000 },
        updated_at: new Date(conflictNow - 1500).toISOString(), deleted_at: new Date(conflictNow - 1000).toISOString()
    }];
    localStorage.clear();
    localStorage.setItem('hayyiz-notes', JSON.stringify([{ id: 'n_old_device', title: 'قديم', updated: conflictNow - 2000 }]));
    await hayyizSyncNotes();
    assert(JSON.parse(localStorage.getItem('hayyiz-notes') || '[]').length === 0, 'Scenario 10: Old-device item is removed by newer cloud tombstone');

    // SCENARIO 11: Two Local Deletes with the Same Clock Value and Delayed First Response
    console.log('\n--- SCENARIO 11: Tombstone Operation ID Race ---');
    const realNowForRace = Date.now;
    const fixedNow = realNowForRace();
    Date.now = () => fixedNow;
    mockDb = [];
    localStorage.clear();
    localStorage.setItem('hayyiz-notes', JSON.stringify([]));
    localStorage.setItem('hayyiz-sync-last-time-notes', 'before-race');
    let releaseFirst;
    let firstStarted;
    const firstStartedPromise = new Promise(resolve => { firstStarted = resolve; });
    const firstResponse = new Promise(resolve => { releaseFirst = resolve; });
    deferNextUpsert = { started: firstStarted, response: firstResponse };
    const firstDelete = hayyizDeleteRemoteItem('notes', 'n_race', { id: 'n_race', title: 'حذف 1' });
    await firstStartedPromise;
    const firstOperationId = JSON.parse(localStorage.getItem('hayyiz-deleted-items'))['notes:n_race'].operationId;
    let releaseSecond;
    let secondStarted;
    const secondStartedPromise = new Promise(resolve => { secondStarted = resolve; });
    const secondResponse = new Promise(resolve => { releaseSecond = resolve; });
    deferNextUpsert = { started: secondStarted, response: secondResponse };
    const secondDelete = hayyizDeleteRemoteItem('notes', 'n_race', { id: 'n_race', title: 'حذف 2' });
    const secondPendingEntry = JSON.parse(localStorage.getItem('hayyiz-deleted-items'))['notes:n_race'];
    assert(secondPendingEntry.operationId !== firstOperationId && secondPendingEntry.synced === false, 'Scenario 11: Same-millisecond deletes receive distinct operation IDs');
    releaseFirst();
    const firstDeleteResult = await firstDelete;
    await secondStartedPromise;
    const afterFirstResponse = JSON.parse(localStorage.getItem('hayyiz-deleted-items'))['notes:n_race'];
    assert(firstDeleteResult && firstDeleteResult.skipped, 'Scenario 11: First delete response is treated as stale after a newer delete is recorded');
    assert(afterFirstResponse.operationId === secondPendingEntry.operationId && afterFirstResponse.synced === false, 'Scenario 11: Delayed first response cannot acknowledge the second delete');
    assert(localStorage.getItem('hayyiz-sync-last-time-notes') === 'before-race', 'Scenario 11: Stale successful response cannot update lastSyncTime');
    releaseSecond();
    await secondDelete;
    const afterSecondResponse = JSON.parse(localStorage.getItem('hayyiz-deleted-items'))['notes:n_race'];
    assert(afterSecondResponse.operationId === secondPendingEntry.operationId && afterSecondResponse.synced === true, 'Scenario 11: Second response acknowledges only the current delete operation');
    assert(localStorage.getItem('hayyiz-sync-last-time-notes') === new Date(mockServerNow).toISOString(), 'Scenario 11: Only the latest confirmed delete advances lastSyncTime using the database clock');
    Date.now = realNowForRace;

    // SCENARIO 12: Delayed Auth Cannot Reorder an Individual Delete Ahead of a Newer Collection Delete
    console.log('\n--- SCENARIO 12: Delayed Auth and Tombstone Write Ordering ---');
    const realNowForOrdering = Date.now;
    const authRaceTimeA = realNowForOrdering();
    Date.now = () => authRaceTimeA;
    mockDb = [];
    localStorage.clear();
    localStorage.setItem('hayyiz-notes', JSON.stringify([]));
    let releaseAuthA;
    delayedGetUserResponses = [new Promise(resolve => { releaseAuthA = resolve; })];
    const authDelayedA = hayyizDeleteRemoteItem('notes', 'n_auth_order', { id: 'n_auth_order', title: 'حذف A' });
    const operationA = JSON.parse(localStorage.getItem('hayyiz-deleted-items'))['notes:n_auth_order'].operationId;
    const authRaceTimeB = authRaceTimeA + 1000;
    Date.now = () => authRaceTimeB;
    hayyizRecordLocalDelete('notes', 'n_auth_order', authRaceTimeB, { id: 'n_auth_order', title: 'حذف B' });
    const operationB = JSON.parse(localStorage.getItem('hayyiz-deleted-items'))['notes:n_auth_order'].operationId;
    await hayyizSyncNotes();
    const authRaceRowAfterB = mockDb.find(r => r.user_id === 'user_dev_1' && r.item_id === 'n_auth_order');
    const lastSyncAfterB = localStorage.getItem('hayyiz-sync-last-time-notes');
    assert(operationA !== operationB && authRaceRowAfterB.deleted_at === new Date(authRaceTimeB).toISOString(), 'Scenario 12: Newer collection deletion reaches Supabase while older individual auth is delayed');
    releaseAuthA({ data: { user: currentUser }, error: null });
    const delayedAResult = await authDelayedA;
    const authRaceMarkerAfterA = JSON.parse(localStorage.getItem('hayyiz-deleted-items'))['notes:n_auth_order'];
    assert(delayedAResult && delayedAResult.skipped && mockDb.find(r => r.item_id === 'n_auth_order').deleted_at === new Date(authRaceTimeB).toISOString(), 'Scenario 12: Delayed individual delete is skipped and cannot overwrite the newer cloud tombstone');
    assert(authRaceMarkerAfterA.operationId === operationB && authRaceMarkerAfterA.synced === true && localStorage.getItem('hayyiz-sync-last-time-notes') === lastSyncAfterB, 'Scenario 12: Older individual delete cannot change local confirmation or lastSyncTime');
    assert(hayyizGetSyncStatus('notes').state !== 'syncing', 'Scenario 12: Skipped individual delete does not leave the tool in syncing state');

    // SCENARIO 13: Older Collection Batch Queued Behind a Newer Individual Delete
    console.log('\n--- SCENARIO 13: Collection Batch Superseded by Individual Delete ---');
    const collectionRaceTimeA = authRaceTimeA + 2000;
    const collectionRaceTimeB = authRaceTimeA + 3000;
    Date.now = () => collectionRaceTimeA;
    mockDb = [];
    localStorage.clear();
    const queuedNote = { id: 'n_upload_first', title: 'عنصر منفصل', created: collectionRaceTimeA - 100, updated: collectionRaceTimeA - 100 };
    localStorage.setItem('hayyiz-notes', JSON.stringify([queuedNote]));
    localStorage.removeItem('hayyiz-sync-last-time-notes');
    hayyizRecordLocalDelete('notes', 'n_bulk_order', collectionRaceTimeA, { id: 'n_bulk_order', title: 'حذف جماعي A' });
    const collectionOperationA = JSON.parse(localStorage.getItem('hayyiz-deleted-items'))['notes:n_bulk_order'].operationId;
    let releaseCollectionUpload;
    let collectionUploadStarted;
    const collectionUploadStartedPromise = new Promise(resolve => { collectionUploadStarted = resolve; });
    const collectionUploadResponse = new Promise(resolve => { releaseCollectionUpload = resolve; });
    deferNextUpsert = { started: collectionUploadStarted, response: collectionUploadResponse };
    const olderCollectionSync = hayyizSyncNotes();
    await collectionUploadStartedPromise;

    Date.now = () => collectionRaceTimeB;
    const newerIndividualDelete = hayyizDeleteRemoteItem('notes', 'n_bulk_order', { id: 'n_bulk_order', title: 'حذف فردي B' });
    const collectionOperationB = JSON.parse(localStorage.getItem('hayyiz-deleted-items'))['notes:n_bulk_order'].operationId;
    await new Promise(resolve => setTimeout(resolve, 0));
    assert(collectionOperationA !== collectionOperationB, 'Scenario 13: Newer individual delete replaces the queued collection operation ID');
    releaseCollectionUpload();
    await newerIndividualDelete;
    const collectionRaceRowAfterB = mockDb.find(r => r.user_id === 'user_dev_1' && r.item_id === 'n_bulk_order');
    const collectionLastSyncAfterB = localStorage.getItem('hayyiz-sync-last-time-notes');
    await olderCollectionSync;
    const collectionMarkerAfterA = JSON.parse(localStorage.getItem('hayyiz-deleted-items'))['notes:n_bulk_order'];
    assert(collectionRaceRowAfterB.deleted_at === new Date(collectionRaceTimeB).toISOString() && mockDb.find(r => r.item_id === 'n_bulk_order').deleted_at === new Date(collectionRaceTimeB).toISOString(), 'Scenario 13: Superseded collection batch cannot overwrite newer individual tombstone');
    assert(collectionMarkerAfterA.operationId === collectionOperationB && collectionMarkerAfterA.synced === true && localStorage.getItem('hayyiz-sync-last-time-notes') === collectionLastSyncAfterB, 'Scenario 13: Skipped collection batch cannot change local confirmation or lastSyncTime');
    assert(hayyizGetSyncStatus('notes').state !== 'syncing', 'Scenario 13: Skipped collection delete does not leave the tool in syncing state');
    Date.now = realNowForOrdering;

    // SCENARIO 14: A Retry Becomes Stale While Waiting After a Network Failure
    console.log('\n--- SCENARIO 14: Stale Tombstone During Retry Backoff ---');
    mockDb = [];
    localStorage.clear();
    localStorage.setItem('hayyiz-notes', JSON.stringify([]));
    localStorage.setItem('hayyiz-sync-last-time-notes', 'before-retry');
    failNextUpsert = 1;
    nextUpsertFailureMessage = 'Network Error';
    let notifyFirstFailure;
    const firstFailureObserved = new Promise(resolve => { notifyFirstFailure = resolve; });
    onNextUpsertFailure = notifyFirstFailure;
    const retryingDelete = hayyizDeleteRemoteItem('notes', 'n_retry_stale', { id: 'n_retry_stale', title: 'حذف A' });
    await firstFailureObserved;
    const staleRetryOperation = JSON.parse(localStorage.getItem('hayyiz-deleted-items'))['notes:n_retry_stale'].operationId;
    hayyizRecordLocalDelete('notes', 'n_retry_stale', Date.now() + 1, { id: 'n_retry_stale', title: 'حذف B' });
    const latestRetryEntry = JSON.parse(localStorage.getItem('hayyiz-deleted-items'))['notes:n_retry_stale'];
    const retryResult = await retryingDelete;
    assert(retryResult && retryResult.skipped && latestRetryEntry.operationId !== staleRetryOperation, 'Scenario 14: Network retry is skipped after a newer local delete supersedes it');
    assert(hayyizGetSyncStatus('notes').state !== 'syncing', 'Scenario 14: Stale retry does not leave the tool in syncing state');
    assert(localStorage.getItem('hayyiz-sync-last-time-notes') === 'before-retry' && JSON.parse(localStorage.getItem('hayyiz-deleted-items'))['notes:n_retry_stale'].operationId === latestRetryEntry.operationId, 'Scenario 14: Skipped retry does not update lastSyncTime or replace the latest operation');

    // SCENARIO 15: Device Clock Skew Cannot Advance the Incremental Cursor
    console.log('\\n--- SCENARIO 15: Device Clock Skew and Server Cursor ---');
    const realNowForSkew = Date.now;
    const skewedDeviceNow = Date.UTC(2035, 0, 1);
    Date.now = () => skewedDeviceNow;
    mockDb = [];
    localStorage.clear();
    const skewedTask = { id: 't_clock_skew', text: 'ساعة جهاز منحرفة', completed: false, created: skewedDeviceNow, updated: skewedDeviceNow };
    localStorage.setItem('hayyiz-todos', JSON.stringify([skewedTask]));
    await hayyizSyncTool('todos');
    const serverCursor = localStorage.getItem('hayyiz-sync-last-time-todos');
    assert(Boolean(serverCursor) && Date.parse(serverCursor) < skewedDeviceNow, 'Scenario 15: Incremental cursor uses the server clock, not a device clock set in the future');
    assert(mockDb.some(row => row.item_id === 't_clock_skew' && row.server_updated_at), 'Scenario 15: Remote sync rows receive a server-owned timestamp');
    Date.now = realNowForSkew;

    console.log(`\n===================================`);
    console.log(`TEST SUITE RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log(`===================================\n`);

    if (failed > 0) process.exit(1);
}

runTests();
