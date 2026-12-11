const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function harness() {
  const state = { focus: true, ready: true, reads: 0, clicks: 0, error: null, disabledDelay: 0, inputs: 0, onInput: null, text: '오늘은 날씨가 조아요.' };
  const nodes = [];
  function node(tag = 'DIV') {
    return { tagName: tag, children: [], style: {}, value: '', isConnected: true,
      setAttribute() {}, appendChild(child) { this.children.push(child); nodes.push(child); },
      replaceChildren() { this.children = []; }, remove() { this.isConnected = false; },
      querySelector() { return node(); }, querySelectorAll() { return []; },
      addEventListener(type, handler) { this[type] = handler; }, focus() {},
      dispatchEvent(event) { if (event.type !== "input") return; state.inputs++; if (state.onInput) { state.onInput(this); return; } setTimeout(() => { submit.disabled = false; }, state.disabledDelay); } };
  }
  let textarea = node('TEXTAREA');
  const submit = { disabled: true, click() { state.clicks++; } };
  const listeners = new Map();
  const document = { addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name), body: node(), visibilityState: 'visible', hasFocus: () => state.focus,
    createElement: tag => node(tag.toUpperCase()),
    getElementById: id => nodes.find(n => n.id === id && n.isConnected),
    querySelector: selector => state.ready ? (selector.startsWith('textarea') ? textarea : submit) : null };
  const location = { hostname: 'nara-speller.co.kr', search: '', hash: '', pathname: '/speller/' };
  const context = { document, location, history: { replaceState() {} }, sessionStorage: { getItem: () => null, removeItem() {} }, window: { location }, URLSearchParams,
    setTimeout, clearTimeout, setInterval, clearInterval, Event: class { constructor(type) { this.type = type; } }, console: { log() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    navigator: { clipboard: { async readText() { state.reads++; if (state.error) throw state.error; return state.text; } } } };
  vm.createContext(context);
  const bundle = fs.readFileSync(path.join(__dirname, '../cat-nara-review.user.js'), 'utf8').replace('READY_TIMEOUT_MS = 15000', 'READY_TIMEOUT_MS = 1200');
  vm.runInContext(bundle.replace("if (!isAutoMode() || !location.pathname.startsWith('/speller')) return;",
    'globalThis.api = { runAutoSpeller, waitForReady }; if (!isAutoMode()) return;'), context);
  return { state, document, api: context.api, submit, listeners,
    get textarea() { return textarea; },
    replaceTextarea() { textarea = node('TEXTAREA'); } };
}

test('nara: missing DOM rejects at deadline instead of hanging forever', async () => {
  const h = harness(); h.state.ready = false;
  await assert.rejects(h.api.waitForReady(15), /입력창/);
});
test('nara: reads clipboard only after tab gains focus and submits once', async () => {
  const h = harness(); h.state.focus = false;
  const running = h.api.runAutoSpeller();
  await new Promise(r => setTimeout(r, 30));
  assert.equal(h.state.reads, 0);
  h.state.focus = true;
  await running;
  assert.equal(h.state.reads, 1); assert.equal(h.state.clicks, 1);
  await h.api.runAutoSpeller(); assert.equal(h.state.clicks, 1);
});
test('nara: permission denial shows retry; click reads immediately and recovers', async () => {
  const h = harness(); h.state.error = Object.assign(new Error('denied'), { name: 'NotAllowedError' });
  await h.api.runAutoSpeller();
  assert.equal(h.state.clicks, 0);
  const panel = h.document.getElementById('nara-auto-status');
  assert.match(panel.children[0].textContent, /클립보드 읽기가 차단/);
  h.state.error = null;
  const retry = panel.children[1].click();
  assert.equal(h.state.reads, 2, 'read happens within click, before readiness awaits');
  await retry;
  assert.equal(h.state.clicks, 1);
  assert.equal(h.document.getElementById('nara-auto-status'), undefined);
});
test('nara: waits beyond fixed 300ms when submit stays disabled', async () => {
  const h = harness(); h.state.disabledDelay = 600;
  const running = h.api.runAutoSpeller();
  await new Promise(r => setTimeout(r, 400));
  assert.equal(h.state.clicks, 0);
  await running;
  assert.equal(h.state.clicks, 1);
});
test('nara: duplicate activation does not read or submit twice', async () => {
  const h = harness();
  await Promise.all([h.api.runAutoSpeller(), h.api.runAutoSpeller(true)]);
  assert.equal(h.state.reads, 1); assert.equal(h.state.clicks, 1);
});

test('nara: retries when initial hydration erases the injected text', async () => {
  const h = harness();
  h.state.onInput = el => {
    if (h.state.inputs === 1) el.value = '';
    else h.submit.disabled = false;
  };
  await h.api.runAutoSpeller();
  assert.equal(h.state.clicks, 1);
  assert.equal(h.textarea.value, h.state.text);
});
test('nara: retries on a new textarea after the initial DOM is replaced', async () => {
  const h = harness();
  h.state.onInput = () => {
    if (h.state.inputs === 1) h.replaceTextarea();
    else h.submit.disabled = false;
  };
  await h.api.runAutoSpeller();
  assert.equal(h.state.clicks, 1);
  assert.equal(h.textarea.value, h.state.text);
});
test('nara: replays input after listeners attach even when DOM value survived', async () => {
  const h = harness();
  h.state.onInput = () => { if (h.state.inputs > 1) h.submit.disabled = false; };
  await h.api.runAutoSpeller();
  assert.equal(h.state.clicks, 1);
});
test('nara: normalizes Windows clipboard line endings for textarea comparisons', async () => {
  const h = harness(); h.state.text = '첫째 줄\r\n둘째 줄';
  h.state.onInput = el => { el.value = el.value.replace(/\r\n?/g, '\n'); h.submit.disabled = false; };
  await h.api.runAutoSpeller();
  assert.equal(h.state.clicks, 1);
});

test('nara: a trusted manual edit cancels recovery without overwriting it', async () => {
  const h = harness();
  h.state.onInput = el => {
    el.value = '사용자가 직접 입력한 문장';
    h.listeners.get('input')({ isTrusted: true, target: { matches: () => true } });
  };
  await h.api.runAutoSpeller();
  assert.equal(h.state.clicks, 0);
  assert.equal(h.textarea.value, '사용자가 직접 입력한 문장');
  assert.match(h.document.getElementById('nara-auto-status').children[0].textContent, /직접 입력/);
  assert.equal(h.listeners.has('input'), false);
});
test('nara: permanent reset stops at the deadline with a specific error', async () => {
  const h = harness(); h.state.onInput = el => { el.value = ''; };
  await h.api.runAutoSpeller();
  assert.equal(h.state.clicks, 0);
  assert.match(h.document.getElementById('nara-auto-status').children[0].textContent, /입력값이 유지되지/);
});
