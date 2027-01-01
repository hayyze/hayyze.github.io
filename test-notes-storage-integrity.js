'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('notes.js', 'utf8');
function extract(startMarker, endMarker) {
    const start = source.indexOf(startMarker);
    assert.notEqual(start, -1, 'Function start marker exists: ' + startMarker);
    const end = source.indexOf(endMarker, start);
    assert.notEqual(end, -1, 'Function end marker exists: ' + endMarker);
    return source.slice(start, end).trim();
}

const loadFunction = extract('function loadAndNormalizeNotes() {', '\n\n    // Read the latest collection');
const saveFunction = extract('async function saveNotes(', '\n\n    function noteVersion');

function harness(raw) {
    const data = new Map();
    const writes = [];
    if (raw !== undefined) data.set('hayyiz-notes', raw);
    const errors = [];
    const storage = {
        scope: 'guest',
        getItem(key) { return data.has(key) ? data.get(key) : null; },
        setItem(key, value) { writes.push([key, String(value)]); data.set(key, String(value)); return true; },
        removeItem(key) { data.delete(key); }
    };
    const context = vm.createContext({
        hayyizStorage: storage,
        notesLoadError: false,
        generateUniqueId: () => 'generated-note-id',
        subjectMatch: () => null,
        showSaveError: message => errors.push(message),
        saveCopyBtn: { hidden: true },
        navigator: {}
    });
    vm.runInContext(loadFunction + '\n' + saveFunction +
        '\nthis.loadNotes = loadAndNormalizeNotes; this.saveNote = saveNotes;', context);
    return { context, data, writes, errors };
}

(async () => {
    {
        const corrupt = '[{"id":"keep","content":';
        const h = harness(corrupt);
        assert.deepEqual(Array.from(h.context.loadNotes()), []);
        assert.equal(h.context.notesLoadError, true);
        const saved = await h.context.saveNote('new', () => ({ id: 'new', content: 'replacement' }));
        assert.equal(saved, false, 'saving must be blocked while the stored collection is unreadable');
        assert.equal(h.data.get('hayyiz-notes'), corrupt, 'the original corrupt bytes must remain untouched');
        assert.equal(h.writes.length, 0, 'no write may replace the unreadable value');
        assert.equal(h.errors.length, 1);
    }

    {
        const invalidShape = '{"id":"not-an-array"}';
        const h = harness(invalidShape);
        h.context.loadNotes();
        assert.equal(h.context.notesLoadError, true, 'valid JSON with the wrong shape is still invalid storage');
        assert.equal(h.data.get('hayyiz-notes'), invalidShape);
        const saved = await h.context.saveNote('new', () => ({ id: 'new' }));
        assert.equal(saved, false);
        assert.equal(h.data.get('hayyiz-notes'), invalidShape);
        assert.equal(h.writes.length, 0);
    }

    {
        const h = harness(undefined);
        assert.deepEqual(Array.from(h.context.loadNotes()), []);
        assert.equal(h.context.notesLoadError, false, 'a genuinely absent key is an empty collection');
        const saved = await h.context.saveNote('new', () => ({ id: 'new', content: 'safe' }));
        assert.equal(saved.id, 'new');
        assert.deepEqual(JSON.parse(h.data.get('hayyiz-notes')), [{ id: 'new', content: 'safe' }]);
        assert.equal(h.writes.length, 1);
    }

    {
        const original = '[{"id":"existing","title":"ملاحظة","content":"نص","created":1}]';
        const h = harness(original);
        const loaded = h.context.loadNotes();
        assert.equal(loaded.length, 1);
        assert.equal(loaded[0].id, 'existing');
        assert.equal(h.context.notesLoadError, false);
        const saved = await h.context.saveNote('existing', note => ({ ...note, content: 'updated' }));
        assert.equal(saved.content, 'updated');
        assert.equal(JSON.parse(h.data.get('hayyiz-notes'))[0].content, 'updated');
    }

    console.log('PASS notes storage corruption guard (4 cases)');
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
