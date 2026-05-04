const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const repoRoot = path.resolve(__dirname, "..");
const scriptPath = path.join(repoRoot, "cat-tool-chat.user.js");
const source = fs.readFileSync(scriptPath, "utf8");

function makeStubElement() {
  return {
    style: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    children: [],
    dataset: {},
    attributes: {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return true; },
    appendChild(child) { this.children.push(child); return child; },
    removeChild() {},
    insertBefore(child) { this.children.push(child); return child; },
    querySelector: () => null,
    querySelectorAll: () => [],
    getAttribute: () => null,
    setAttribute() {},
    removeAttribute() {},
    focus() {},
    blur() {},
    click() {},
    innerHTML: "",
    textContent: "",
    value: "",
  };
}

function makeSandbox() {
  let storage = {};
  const ls = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null),
    setItem: (k, v) => { storage[k] = String(v); },
    removeItem: (k) => { delete storage[k]; },
    clear: () => { storage = {}; },
    key: (i) => Object.keys(storage)[i] || null,
    get length() { return Object.keys(storage).length; },
  };
  const stubDoc = {
    addEventListener() {},
    removeEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => makeStubElement(),
    createTextNode: (t) => ({ textContent: t }),
    getElementById: () => null,
    body: makeStubElement(),
    head: makeStubElement(),
    documentElement: makeStubElement(),
    location: { href: "https://tms.skyunion.net/", pathname: "/", search: "" },
    readyState: "complete",
  };
  const stubWin = {
    addEventListener() {},
    removeEventListener() {},
    location: stubDoc.location,
    innerWidth: 1280,
    innerHeight: 720,
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Promise,
    URL,
    URLSearchParams,
    Map,
    Set,
    Date,
    JSON,
    Math,
    RegExp,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Error,
    Symbol,
    Uint8Array,
    Uint16Array,
    Uint32Array,
    document: stubDoc,
    window: stubWin,
    location: stubDoc.location,
    navigator: { clipboard: { writeText: async () => {} }, userAgent: "node-test" },
    localStorage: ls,
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {}, clear() {} },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => "" }),
    MutationObserver: class { observe() {} disconnect() {} },
    __TMS_TEST_HOOK__: true,
  };
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  stubWin.localStorage = ls;
  stubWin.document = stubDoc;
  return sandbox;
}

function loadExports() {
  const sandbox = makeSandbox();
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: "cat-tool-chat.user.js" });
  if (!sandbox.__TMS_TEST_EXPORTS__) throw new Error("test exports hook missing");
  return { exports: sandbox.__TMS_TEST_EXPORTS__, sandbox };
}

function makeFakeIdbSuccess(db) {
  return {
    open() {
      const req = { result: db };
      setTimeout(() => { req.onsuccess?.({ target: req }); }, 0);
      return req;
    },
  };
}

test("openBackupDb retries after IndexedDB becomes available", async () => {
  const { exports: api, sandbox } = loadExports();

  await assert.rejects(
    () => api.openBackupDb(),
    /IndexedDB unavailable/,
  );

  const db = { objectStoreNames: { contains: () => true } };
  sandbox.indexedDB = makeFakeIdbSuccess(db);

  assert.equal(await api.openBackupDb(), db);
});

test("openBackupDb clears a failed open request from the cache", async () => {
  const { exports: api, sandbox } = loadExports();
  const db = { objectStoreNames: { contains: () => true } };
  let calls = 0;

  sandbox.indexedDB = {
    open() {
      calls += 1;
      const req = { result: db };
      setTimeout(() => {
        if (calls === 1) {
          req.error = new Error("temporary IDB failure");
          req.onerror?.({ target: req });
        } else {
          req.onsuccess?.({ target: req });
        }
      }, 0);
      return req;
    },
  };

  await assert.rejects(
    () => api.openBackupDb(),
    /temporary IDB failure/,
  );

  assert.equal(await api.openBackupDb(), db);
  assert.equal(calls, 2);
});
