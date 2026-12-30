const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const redirectsFile = path.join(__dirname, '_redirects');
assert.ok(fs.existsSync(redirectsFile), 'Cloudflare Pages legacy redirects file exists');

const rules = fs.readFileSync(redirectsFile, 'utf8')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
    .map(line => line.split(/\s+/));

const expected = new Map([
    ['/planner.html', '/study-planner'],
    ['/calendar.html', '/calculator'],
    ['/spaces.html', '/workspaces'],
    ['/letters-game.html', '/game'],
    ['/university-admission', '/university'],
    ['/required-grade', '/required-score']
]);

for (const [source, destination] of expected) {
    const matches = rules.filter(rule => rule[0] === source);
    assert.equal(matches.length, 1, `exactly one redirect exists for ${source}`);
    assert.equal(matches[0][1], destination, `${source} points to ${destination}`);
    assert.equal(matches[0][2], '301', `${source} uses a permanent redirect`);

    const targetFile = path.join(__dirname, destination.replace(/^\//, '') + '.html');
    assert.ok(fs.existsSync(targetFile), `redirect target exists: ${targetFile}`);
}

assert.equal(rules.length, expected.size, 'only the six audited legacy routes are redirected');
assert.ok(!rules.some(rule => /blog/i.test(rule[0]) || /blog/i.test(rule[1])), 'blog routes remain outside this change');

console.log('PASS legacy route redirects: 6 exact permanent redirects, valid targets, no blog routes');
