const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createReceiver, readJobs, render } = require('./nara-review-cli');
const record = { projectId: '128', fileId: '31976', languageId: '27', segmentId: '9113854', segmentNumber: '839', displayIndex: '1', source: '今天天气很好。', translation: '오늘은 날씨가 조아요.' };
const result = { status: 'complete', checkedText: record.translation, errorCount: 1, errors: [{ original: '조아요', suggestions: ['좋아요', '죄어요'], help: '받침 누락 가능성' }] };

test('receiver: identity, persistence, authorization, integrity, idempotence and reporting', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nara-review-test-'));
  const server = createReceiver(dir);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = async (route, body, extraHeaders = {}) => {
    const response = await fetch(base + route, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-Local-Client': 'userscript', 'Content-Type': 'application/json', ...extraHeaders }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, data: await response.json() };
  };
  try {
    assert.equal((await request('/jobs', record, { Origin: 'https://evil.example' })).status, 403);
    assert.equal((await request('/jobs', { ...record, segmentId: '' })).status, 400);
    const a = (await request('/jobs', record)).data;
    const b = (await request('/jobs', { ...record, fileId: '999', translation: '안녕하세요.' })).data;
    assert.notEqual(a.id, b.id);
    const route = `/jobs/${a.id}?token=${a.token}`;
    assert.equal((await request(`/jobs/${a.id}?token=bad`)).status, 403);
    assert.equal((await request(route)).data.translation, record.translation);
    assert.equal((await request(route)).data.token, undefined);
    assert.equal((await request(`/jobs/${a.id}/result?token=${a.token}`, { ...result, checkedText: '다른 문장' })).status, 409);
    assert.equal((await request(`/jobs/${a.id}/result?token=${a.token}`, { ...result, errorCount: 0 })).status, 400);
    assert.equal((await request(`/jobs/${a.id}/result?token=${a.token}`, result)).status, 200);
    assert.equal((await request(`/jobs/${a.id}/result?token=${a.token}`, result)).status, 200);
    assert.equal((await request(`/jobs/${a.id}/result?token=${a.token}`, { status: 'check_failed', message: 'late failure' })).status, 409);
    assert.equal((await request(`/jobs/${b.id}/result?token=${b.token}`, { status: 'collection_failed', message: 'offline' })).status, 200);
    assert.equal((await request(`/jobs/${b.id}/result?token=${b.token}`, { status: 'complete', checkedText: '안녕하세요.', errorCount: 0, errors: [] })).status, 200);
    const jobs = readJobs(dir);
    assert.equal(jobs.length, 2);
    assert.equal(jobs.find(j => j.id === a.id).result.errors[0].original, '조아요');
    const md = render(jobs); assert.match(md, /839/); assert.match(md, /今天天气很好/); assert.match(md, /지적 없음/);
    const json = render(jobs, 'json'); assert.ok(!json.includes(a.token)); assert.equal(JSON.parse(json).length, 2);
    const csv = render([{ ...jobs[0], source: '=1+1', translation: '"hello"\nworld' }], 'csv');
    assert.match(csv, /'=1\+1/); assert.match(csv, /""hello""/);
  } finally {
    await new Promise(resolve => server.close(resolve));
    assert.equal(path.dirname(dir), os.tmpdir());
    assert.ok(path.basename(dir).startsWith('nara-review-test-'));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
