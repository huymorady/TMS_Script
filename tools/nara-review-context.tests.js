const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const id = '12345678-1234-1234-1234-123456789abc';
const token = 'a'.repeat(64);
function context(search, hash, cache = new Map()) {
  const location = { pathname: '/speller/', search, hash };
  const sandbox = { location, window: { location }, URLSearchParams, console, Date,
    sessionStorage: { setItem: (k, v) => cache.set(k, v), getItem: k => cache.get(k), removeItem: k => cache.delete(k) },
    history: { replaceState: (_, __, url) => { location.hash = ''; } } };
  vm.createContext(sandbox);
  for (const name of ['10-main.js', '40-review.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/nara-speller-auto', name), 'utf8'), sandbox);
  return { cache, sandbox, init: () => vm.runInContext('initReviewContext(); reviewContext', sandbox) };
}
test('review context: survives F5 and result navigation without storing source text in the URL', () => {
  const h = context('?auto=true&reviewSession=1', `#review=${id}.${token}`);
  assert.equal(h.init().id, id); assert.equal(h.sandbox.location.hash, '');
  const reload = context('?auto=true&reviewSession=1', '', h.cache);
  assert.equal(reload.init().id, id);
  vm.runInContext('markReviewSubmitted()', reload.sandbox);
  const result = context('', '', h.cache); result.sandbox.location.pathname = '/results/';
  assert.equal(result.init().submitted, true);
});
test('review context: unlinked auto run clears prior segment; independent tabs do not mix', () => {
  const a = context('?auto=true&reviewSession=1', `#review=${id}.${token}`); a.init();
  const b = context('?auto=true', ''); assert.equal(b.init(), null);
  const unlinked = context('?auto=true', '', a.cache); assert.equal(unlinked.init(), null);
  assert.equal(a.cache.size, 0);
});
test('review context: expired reference is removed', () => {
  const h = context('?auto=true&reviewSession=1', `#review=${id}.${token}`); h.init();
  const data = JSON.parse(h.cache.values().next().value); data.createdAt = Date.now() - 3 * 60 * 60 * 1000;
  h.cache.set('nara-segment-review-v1', JSON.stringify(data));
  assert.equal(context('?auto=true&reviewSession=1', '', h.cache).init(), null);
});
