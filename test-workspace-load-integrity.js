const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('./spaces.js', 'utf8');
let passed = 0;
let failed = 0;
function assert(condition, message) {
    if (condition) { console.log('PASS ' + message); passed++; }
    else { console.error('FAIL ' + message); failed++; }
}
function makeBrowser(client) {
    const saved = [];
    const elements = new Map();
    const browser = {
        __HAYYIZ_TEST__: true,
        console,
        Date,
        setTimeout,
        clearTimeout,
        hayyizStorage: { isCurrentUser: () => true },
        localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
        hayyizGetTodos: () => [{ id: 'local-ws-task', workspaceTaskId: 'deleted-remotely', text: 'Keep me' }],
        hayyizSaveTodos: todos => saved.push(todos),
        ensureSupabaseLoaded: async () => client,
        document: {
            readyState: 'loading',
            addEventListener() {},
            getElementById(id) {
                if (!id.startsWith('stat-')) return null;
                if (!elements.has(id)) elements.set(id, { textContent: '', classList: { add() {}, remove() {} } });
                return elements.get(id);
            },
            querySelectorAll() { return []; }
        }
    };
    browser.window = browser;
    browser.global = browser;
    vm.runInNewContext(source, browser, { filename: 'spaces.js' });
    return { browser, saved };
}
function clientFor(tableData, failedTable) {
    return {
        async rpc() { return { data: [], error: null }; },
        from(table) {
            const query = {
                select() { return query; },
                order() { return query; },
                in() { return query; },
                gte() { return query; },
                range(from, to) {
                    if (table === failedTable) return Promise.resolve({ data: null, error: { message: 'simulated network failure' } });
                    const rows = tableData[table] || [];
                    return Promise.resolve({ data: rows.slice(from, to + 1), error: null });
                }
            };
            return query;
        }
    };
}
(async () => {
    // Pagination must retrieve every row, including records beyond the API's first page.
    {
        const rows = Array.from({ length: 1201 }, (_, id) => ({ id }));
        let calls = 0;
        const browser = makeBrowser(clientFor({}, null)).browser;
        const result = await browser.__hayyizWorkspaceTestHooks.fetchAllWorkspaceRows(() => ({
            range(from, to) { calls++; return Promise.resolve({ data: rows.slice(from, to + 1), error: null }); }
        }), 'test rows');
        assert(result.length === 1201 && result[1200].id === 1200 && calls === 3,
            'pagination loads all rows across multiple pages');
    }

    // Every required dataset is fail-closed: no partial snapshot may remove local tasks.
    const failureCases = [
        { table: 'workspaces', data: {} },
        { table: 'workspace_members', data: { workspaces: [{ id: 'ws-1' }] } },
        { table: 'tasks', data: { workspaces: [] } },
        { table: 'task_members', data: { workspaces: [], tasks: [{ id: 'task-1' }] } },
        { table: 'task_progress', data: { workspaces: [], tasks: [{ id: 'task-1' }] } },
        { table: 'focus_sessions', data: { workspaces: [], tasks: [] } }
    ];
    for (const scenario of failureCases) {
        const { browser, saved } = makeBrowser(clientFor(scenario.data, scenario.table));
        browser.__hayyizWorkspaceTestHooks.setCurrentUser({ id: 'user-1' });
        const loaded = await browser.__hayyizWorkspaceTestHooks.loadAllWorkspaceData();
        browser.syncWorkspaceTasksToLocalTodos(); // Simulate a realtime callback during the failed-load window.
        assert(loaded === false && saved.length === 0 && !browser.__hayyizWorkspaceTestHooks.getCaches().workspaceSnapshotReady,
            'failed ' + scenario.table + ' query preserves local workspace tasks');
    }

    // A complete successful snapshot may safely reconcile genuinely deleted remote tasks.
    {
        const { browser, saved } = makeBrowser(clientFor({
            workspaces: [], tasks: [], focus_sessions: []
        }, null));
        browser.__hayyizWorkspaceTestHooks.setCurrentUser({ id: 'user-1' });
        const loaded = await browser.__hayyizWorkspaceTestHooks.loadAllWorkspaceData();
        assert(loaded === true && saved.length === 1 && saved[0].length === 0 && browser.__hayyizWorkspaceTestHooks.getCaches().workspaceSnapshotReady,
            'complete successful snapshot performs workspace-task cleanup');
    }

    console.log('WORKSPACE LOAD INTEGRITY: ' + passed + ' passed, ' + failed + ' failed');
    if (failed) process.exit(1);
})().catch(error => { console.error(error); process.exit(1); });
