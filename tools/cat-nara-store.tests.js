const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
function tab(store = new Map()) {
  const ctx = { crypto, Date, GM: { getValue: async (k, fallback = null) => store.has(k) ? structuredClone(store.get(k)) : fallback,
    setValue: async (k,v) => { await new Promise(r=>setTimeout(r,5));store.set(k, structuredClone(v)); }, deleteValue: async k => store.delete(k), listValues: async () => [...store.keys()] } };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/cat-nara-review/10-store.js'), 'utf8'), ctx);
  return ctx;
}
const record = { fileId: 'a', segmentId: '1001', segmentNumber: '839', source: '中文', translation: '조아요.\r\n안녕.' };
const result = { status: 'complete', checkedText: '조아요.\n안녕.', errorCount: 1, errors: [{ original: '조아요', suggestions: ['좋아요', '죄어요'], help: '도움말' }] };
test('browser storage: separate TMS/Nara tabs join exact snapshots without an index race', async () => {
  const store = new Map(), tms = tab(store), nara = tab(store), tms2 = tab(store);
  const a = await tms.createBrowserReview(record), b = await tms2.createBrowserReview({...record, fileId: 'b'});
  await nara.saveBrowserReviewResult(a.id, result);
  assert.equal((await tms.readBrowserReview(a.id)).status, 'complete');
  assert.equal((await tms2.readBrowserReview(b.id)).status, 'pending');
  assert.equal((await tms.listBrowserReviews()).length, 2);
  assert.equal((await tms.readBrowserReview(a.id)).translation, record.translation);
});
test('browser storage: mismatch rejected; completed result survives later failures and identical retries', async () => {
  const ctx = tab(); const job = await ctx.createBrowserReview(record);
  await assert.rejects(async () => await ctx.saveBrowserReviewResult(job.id, {...result, checkedText:'다른 문장'}), /다릅니다/);
  await assert.rejects(async () => await ctx.saveBrowserReviewResult(job.id, {...result, errorCount:0}), /개수/);
  await ctx.saveBrowserReviewResult(job.id, result); await ctx.saveBrowserReviewResult(job.id, result);
  await ctx.saveBrowserReviewResult(job.id, {status:'collection_failed', message:'late failure'});
  assert.equal((await ctx.readBrowserReview(job.id)).status, 'complete');
});
test('browser exports: JSON preserves exact data; CSV quotes multiline values and neutralizes formulas', async () => {
  const ctx = tab(); const job = await ctx.createBrowserReview({...record, source: '=1+1,"中文"\n줄'});
  await ctx.saveBrowserReviewResult(job.id, result);
  const jobs = await ctx.listBrowserReviews(); const data = JSON.parse(ctx.serializeBrowserReviews(jobs,'json'));
  assert.equal(data.records[0].source, '=1+1,"中文"\n줄'); assert.equal(data.records[0].translation, record.translation);
  const csv = ctx.serializeBrowserReviews(jobs,'csv');
  assert.ok(csv.startsWith('\ufeff')); assert.match(csv, /'=1\+1,""中文""\n줄/); assert.match(csv,/좋아요 \/ 죄어요/);
});
test('browser records: clean, failed, pending are distinct; cleared storage fails explicitly', async () => {
  const ctx = tab(); const job = await ctx.createBrowserReview({...record,translation:'안녕.'});
  assert.match(ctx.reviewStatusLabel(await ctx.readBrowserReview(job.id)), /미수집/);
  await ctx.saveBrowserReviewResult(job.id,{status:'check_failed',message:'실패'});
  assert.equal(ctx.reviewStatusLabel(await ctx.readBrowserReview(job.id)), '검사 실패');
  await ctx.saveBrowserReviewResult(job.id,{status:'complete',checkedText:'안녕.',errorCount:0,errors:[]});
  assert.equal(ctx.reviewStatusLabel(await ctx.readBrowserReview(job.id)), '지적 없음');
  await assert.rejects(()=>tab().readBrowserReview(job.id), /기록이 없습니다/);
});
test('integrated build contains no local receiver or cross-origin network calls', async () => {
  const code=fs.readFileSync(path.join(__dirname,'../cat-nara-review.user.js'),'utf8');
  assert.doesNotMatch(code, /127\.0\.0\.1|17843|GM_xmlhttpRequest|requestLocalJson|fetch\s*\(/);
});

test('linked tab stays blank until persistence completes, then navigates with the saved ID', async () => {
  let finishWrite, opened = 0;
  const popup = { location: { href: 'about:blank' }, close() {} };
  const ctx = { window: { open: () => { opened++; return popup; } },
    createBrowserReview: () => new Promise(resolve => { finishWrite = resolve; }),
    copyTextToClipboard: async () => true, showToast() {}, console: { log() {} },
    SPELLER_URL: 'https://nara-speller.co.kr/speller/?auto=true' };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/cat-nara-review/40-tms-speller.js'),'utf8'),ctx);
  const pending=ctx.copyForSpellCheck('번역문','ok','ok',record);
  assert.equal(opened,1);assert.equal(popup.location.href,'about:blank');
  finishWrite({id:'saved-id'});await pending;
  assert.equal(popup.location.href,'https://nara-speller.co.kr/speller/?auto=true&reviewSession=2#review=saved-id');
});
test('rechecking replaces a segment with its latest draft and rejects stale results', async () => {
  const store = new Map(), ctx = tab(store);
  const old = await ctx.createBrowserReview(record);
  await ctx.saveBrowserReviewResult(old.id, result);
  const next = await ctx.createBrowserReview({...record, translation:'새 번역.'});
  const jobs = await ctx.listBrowserReviews();
  assert.equal(jobs.length, 1); assert.equal(jobs[0].id, next.id);
  assert.equal(jobs[0].translation,'새 번역.'); assert.equal(jobs[0].status,'pending');
  assert.ok(![...store.keys()].some(k=>k.includes(old.id)));
  await assert.rejects(()=>ctx.saveBrowserReviewResult(old.id,result), /기록이 없습니다/);
  const repeat = await ctx.createBrowserReview({...record, translation:'새 번역.'});
  assert.equal((await ctx.listBrowserReviews())[0].id,repeat.id);
});
test('identical text in different segments, files or languages stays separate', async () => {
  const ctx=tab();
  for (const change of [{},{segmentId:'2'},{fileId:'b'},{languageId:'27'}]) await ctx.createBrowserReview({...record,...change});
  assert.equal((await ctx.listBrowserReviews()).length,4);
});
test('legacy duplicates display newest; scoped deletion removes all snapshots and events', async () => {
  const store=new Map(),ctx=tab(store);
  const a=await ctx.createBrowserReview(record);
  await ctx.saveBrowserReviewResult(a.id,result);
  store.set('cat-nara-v2:job:legacy',{...a,id:'legacy',createdAt:'2000-01-01T00:00:00.000Z'});
  const b=await ctx.createBrowserReview({...record,fileId:'b'});
  assert.equal((await ctx.listBrowserReviews()).length,2);
  const targets=(await ctx.rawBrowserReviews()).filter(j=>j.fileId==='a');
  await ctx.deleteBrowserReviews(targets.map(j=>j.id));
  assert.equal((await ctx.listBrowserReviews())[0].id,b.id);
  assert.equal(store.size,1);
  await assert.rejects(()=>ctx.saveBrowserReviewResult(a.id,result),/기록이 없습니다/);
});
test('deleting while result write is pending cannot resurrect records or leave events', async () => {
  const store=new Map(),ctx=tab(store),job=await ctx.createBrowserReview(record);
  let started,finish; const waiting=new Promise(r=>started=r);
  ctx.GM.setValue=async(k,v)=>{started();await new Promise(r=>finish=r);store.set(k,v);};
  const saving=ctx.saveBrowserReviewResult(job.id,result);
  await waiting; await ctx.deleteBrowserReviews([job.id]);finish();
  await assert.rejects(()=>saving,/삭제되었거나/);assert.equal(store.size,0);
});
test('concurrent checks show one latest record and deletion only affects selected IDs', async () => {
  const store=new Map(),a=tab(store),b=tab(store);
  await Promise.all([a.createBrowserReview(record),b.createBrowserReview(record)]);
  assert.equal((await a.listBrowserReviews()).length,1);
  const targets=(await a.rawBrowserReviews()).map(j=>j.id);
  const latest=await b.createBrowserReview(record);
  await a.deleteBrowserReviews(targets);
  assert.equal((await a.listBrowserReviews())[0].id,latest.id);
});
