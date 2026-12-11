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

test('integrated browser script: stored results, export UI and downloaded JSON/CSV',
  { skip: browser ? false : 'Set TMS_TEST_BROWSER to a Chromium executable', timeout: 45000 }, () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-nara-browser-'));
    try {
      const bundle = fs.readFileSync(path.join(repo, 'cat-nara-review.user.js'), 'utf8');
      const startup = fs.readFileSync(path.join(repo, 'src/cat-nara-review/70-nara-startup.js'), 'utf8');
      const tested = bundle.replace("if (location.hostname !== 'nara-speller.co.kr') return;", '')
        .replace(startup, 'window.parseNara = extractNaraResult;\n' + startup)
        .replace(/\}\)\(\);\s*$/, 'window.reviewAPI = {createBrowserReview, saveBrowserReviewResult, listBrowserReviews};\n})();');
      const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/cat-nara-browser.js'), 'utf8');
      const errors = fs.readFileSync(path.join(__dirname, 'fixtures/nara-results-errors.html'), 'utf8');
      const clean = fs.readFileSync(path.join(__dirname, 'fixtures/nara-results-clean.html'), 'utf8');
      const setup = `const gmData = new Map(); window.GM={getValue:async(k,d=null)=>gmData.has(k)?structuredClone(gmData.get(k)):d, setValue:async(k,v)=>gmData.set(k,structuredClone(v)), deleteValue:async k=>gmData.delete(k), listValues:async()=>[...gmData.keys()]}; window.resultFixtures=${JSON.stringify({errors,clean})};`;
      require('node:vm').runInNewContext('new Function(code)', {code:setup + tested + fixture});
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
      assert.equal(report.cases, 9);
      console.log('Nara DOM checks:', report);
    } finally {
      // Only remove the exact fresh temporary directory created by this test.
      assert.equal(path.dirname(path.resolve(temp)), path.resolve(os.tmpdir()));
      assert.ok(path.basename(temp).startsWith('cat-nara-browser-'));
      fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  });
