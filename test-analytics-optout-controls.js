'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('privacy.html', 'utf8');
assert.match(html, /id="privacy-exclude-device"/);
assert.match(html, /id="privacy-include-device"/);
assert.match(html, /privacy-analytics-controls\.js/);
assert.match(html, /script-src[^;]*'self'/);

const elements = {
  'privacy-exclude-device': { hidden: false, listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; } },
  'privacy-include-device': { hidden: true, listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; } },
  'privacy-exclude-status': { textContent: '' }
};
let cookie = '';
const document = {
  cookie,
  getElementById(id) { return elements[id] || null; }
};
Object.defineProperty(document, 'cookie', { get() { return cookie; }, set(value) {
  if (value.startsWith('hz_exclude=1')) cookie = 'hz_exclude=1';
  else if (value.startsWith('hz_exclude=;')) cookie = '';
}});
vm.runInNewContext(fs.readFileSync('privacy-analytics-controls.js', 'utf8'), { document });
assert.equal(elements['privacy-exclude-device'].hidden, false, 'Opt-out is available to visitors before any admin login');
assert.equal(elements['privacy-include-device'].hidden, true);
elements['privacy-exclude-device'].listeners.click();
assert.equal(cookie, 'hz_exclude=1', 'Opt-out sets the shared analytics exclusion cookie');
assert.equal(elements['privacy-exclude-device'].hidden, true);
assert.equal(elements['privacy-include-device'].hidden, false);
assert.match(elements['privacy-exclude-status'].textContent, /مستبعد/);
elements['privacy-include-device'].listeners.click();
assert.equal(cookie, '');
assert.equal(elements['privacy-exclude-device'].hidden, false);
assert.equal(elements['privacy-include-device'].hidden, true);
assert.match(elements['privacy-exclude-status'].textContent, /مشمول/);
console.log('Public analytics opt-out controls tests passed without an admin token.');
