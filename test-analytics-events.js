'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');

const gpa = fs.readFileSync('gpa.js', 'utf8');
const calendar = fs.readFileSync('calculator.js', 'utf8');
const pomodoro = fs.readFileSync('pomodoro.js', 'utf8');
const collector = fs.readFileSync('usage-analytics.js', 'utf8');

const gpaHook = "window.dispatchEvent(new Event('hayyiz:gpa-calculated'))";
assert.equal((gpa.match(/window\.dispatchEvent\(new Event\('hayyiz:gpa-calculated'\)\)/g) || []).length, 4,
  'Each of the four GPA calculation paths emits one event after its successful result is rendered');
for (const successMarker of ['ensureShareButtons(weightedResult', 'ensureShareButtons(cumResult', 'renderRequiredResult(resultBox, res', 'renderGoalAndWhatIf(list, gpa, card)']) {
  const at = gpa.indexOf(successMarker);
  assert.notEqual(at, -1, 'Expected successful GPA render path: ' + successMarker);
  assert.ok(gpa.indexOf(gpaHook, at) > at, 'GPA event follows successful result rendering: ' + successMarker);
}

const createHook = "window.dispatchEvent(new Event('hayyiz:calendar-event-created'))";
assert.ok(calendar.includes(createHook), 'Calendar emits an event after successful creation');
assert.match(calendar, /if \(!saveEventToStorage\(eventObj, targetKey\)\) \{[\s\S]*?تعذر حفظ الموعد[\s\S]*?return;[\s\S]*?window\.dispatchEvent\(new Event\('hayyiz:calendar-event-created'\)\)/,
  'Calendar creation is counted only after storage succeeds');
assert.match(calendar, /hayyizStorage\.setItem\(storageKey, JSON\.stringify\(list\)\) !== false/, 'Calendar storage checks explicit false write results');
assert.match(calendar, /catch \(e\) \{\s*return false;\s*\}/, 'Calendar storage reports thrown read/write failures');
assert.equal((calendar.match(/hayyiz:calendar-event-created/g) || []).length, 1, 'Calendar creation emits exactly one event hook');

assert.match(pomodoro, /const isResume = state\.status === 'paused' && !!state\.sessionId;/,
  'Pomodoro distinguishes a resumed session from a new session');
assert.match(pomodoro, /saveState\(\);\s*if \(!isResume\) window\.dispatchEvent\(new Event\('hayyiz:pomodoro-started'\)\)/,
  'Pomodoro emits a start event only for a new session after saving state');

assert.match(collector, /addEventListener\('hayyiz:gpa-calculated',\(\)=>send\('gpa_calculate'\)\)/);
assert.match(collector, /addEventListener\('hayyiz:calendar-event-created',\(\)=>send\('calendar_event_create'\)\)/);
assert.match(collector, /addEventListener\('hayyiz:pomodoro-started',\(\)=>send\('pomodoro_start'\)\)/);
const clickHandler = collector.match(/document\.addEventListener\('click',[\s\S]*?\},true\);/)?.[0] || '';
assert.doesNotMatch(clickHandler, /gpa_calculate|calendar_event_create|pomodoro_start/,
  'These events are no longer counted from button presses');

console.log('Analytics event accuracy tests passed: successful GPA/calendar actions and new Pomodoro sessions only.');
