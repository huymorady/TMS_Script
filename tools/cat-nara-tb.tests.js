const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const test = require('node:test');

const repo = path.resolve(__dirname, '..');
const browser = [process.env.TMS_TEST_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(p => p && fs.existsSync(p));

test('TB shortcut: document interception, physical Backquote and popup autofill',
  { skip: browser ? false : 'Set TMS_TEST_BROWSER to a Chromium executable', timeout: 45000 }, () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-nara-tb-'));
    try {
      const bundle = fs.readFileSync(path.join(repo, 'cat-nara-review.user.js'), 'utf8');
      const tested = bundle.replace("if (location.hostname !== 'tms.skyunion.net') return;", '');
      const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/cat-nara-tb-browser.js'), 'utf8');
      const setup = `window.GM={getValue:async(k,d=null)=>d,setValue:async()=>{},deleteValue:async()=>{},listValues:async()=>[]};document.addEventListener('keydown',e=>{if(e.altKey)e.stopImmediatePropagation()},true);`;
      const html = '<!doctype html><meta charset="utf-8"><body><script>' + (setup + tested + fixture).replace(/<\/script/gi, '<\\/script') + '</script>';
      const file = path.join(temp, 'test.html');
      fs.writeFileSync(file, html);
      const result = spawnSync(browser, ['--headless', '--disable-gpu', '--no-first-run',
        '--no-default-browser-check', '--disable-background-networking',
        `--user-data-dir=${path.join(temp, 'profile')}`, '--dump-dom', '--virtual-time-budget=5000',
        pathToFileURL(file).href + '#/translating?projectId=128&fileId=31976&languageId=27'], { encoding: 'utf8', timeout: 35000, windowsHide: true, maxBuffer: 2 * 1024 * 1024 });
      assert.ifError(result.error);
      const match = result.stdout.match(/<pre id="test-result">([^<]+)<\/pre>/);
      assert.ok(match, `No browser result; exit=${result.status}; ${result.stderr.slice(-1500)}`);
      const report = JSON.parse(match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&gt;/g, '>').replace(/&lt;/g, '<'));
      assert.equal(report.ok, true, JSON.stringify(report));
      assert.equal(report.cases, 4);
      console.log('Nara DOM checks:', report);
    } finally {
      // Only remove the exact fresh temporary directory created by this test.
      assert.equal(path.dirname(path.resolve(temp)), path.resolve(os.tmpdir()));
      assert.ok(path.basename(temp).startsWith('cat-nara-tb-'));
      fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  });
