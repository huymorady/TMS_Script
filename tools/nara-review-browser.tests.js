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

test('nara segment review: real result DOM, duplicate errors, clean result and TMS row identity',
  { skip: browser ? false : 'Set TMS_TEST_BROWSER to a Chromium executable', timeout: 45000 }, () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'nara-review-dom-'));
    try {
      const nara = fs.readFileSync(path.join(repo, 'nara-speller-auto.user.js'), 'utf8');
      const start = fs.readFileSync(path.join(repo, 'src/nara-speller-auto/90-startup.js'), 'utf8');
      const testedBundle = nara.replace(start, 'window.parseNara = extractNaraResult;');
      const tmsDomSource = fs.readFileSync(path.join(repo, 'src/shared/tms-dom.js'), 'utf8');
      const captureSource = fs.readFileSync(path.join(repo, 'src/cat-tool-shortcuts/70-speller.js'), 'utf8');
      const errors = fs.readFileSync(path.join(__dirname, 'fixtures/nara-results-errors.html'), 'utf8');
      const clean = fs.readFileSync(path.join(__dirname, 'fixtures/nara-results-clean.html'), 'utf8');
      const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/nara-review-browser.js'), 'utf8');
      const inputs = `window.resultFixtures = ${JSON.stringify({ errors, clean })};`;
      const html = '<!doctype html><meta charset="utf-8"><body><script>'
        + (inputs + testedBundle + tmsDomSource + captureSource + fixture).replace(/<\/script/gi, '<\\/script') + '</script>';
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
      assert.equal(report.cases, 7);
      console.log('Nara DOM checks:', report);
    } finally {
      // Only remove the exact fresh temporary directory created by this test.
      assert.equal(path.dirname(path.resolve(temp)), path.resolve(os.tmpdir()));
      assert.ok(path.basename(temp).startsWith('nara-review-dom-'));
      fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  });
