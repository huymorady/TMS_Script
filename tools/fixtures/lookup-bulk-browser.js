(async () => {
  let cases = 0;
  let server = new Map(), networkCalls = 0, posts = 0;
  let rejectReads = false, staleWrites = false;
  location.hash = '/translating?projectId=128&fileId=31976&languageId=27';
  Object.defineProperty(document, 'cookie', {get: () => 'csrftoken=test-only'});
  window.fetch = async (url, options = {}) => {
    networkCalls++;
    const response = (data, ok = true) => ({ok,status:ok?200:401,headers:{get:()=> 'application/json'},json:async()=>({result:ok,data})});
    if (rejectReads) return response(null,false);
    if (options.method === 'POST') {
      check(url === '/api/translate/results_active/', 'unexpected write endpoint');
      check(options.headers['X-CSRFToken'] === 'test-only', 'missing CSRF');
      const payload = JSON.parse(options.body);
      check(payload.language === 27 && payload.translator_type === 1, 'wrong draft payload');
      posts++;
      if (!staleWrites) server.get(String(payload.belong_to)).active_result.result = payload.result;
      return response({});
    }
    const query = new URL(url, 'https://tms.skyunion.net').searchParams;
    check(query.get('project') === '128' && query.get('file') === '31976' && query.get('target_language') === '27', 'wrong scope');
    const item = server.get(query.get('id'));
    return response(item ? [structuredClone(item)] : []);
  };
  XMLHttpRequest.prototype.send = () => { throw new Error('Unexpected XHR'); };
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  function reset() {
    document.body.innerHTML = '<input id="focus-anchor"><div id="cat-lookup-status"></div>';
    server = new Map(); networkCalls = 0; posts = 0; rejectReads = false; staleWrites = false;
    lookupData = {};
    dataCount = 0;
  }
  function row(id, source, value = '') {
    const item = document.createElement('div');
    item.className = 'string-item';
    item.dataset.key = `123stringItem${id}`;
    item.innerHTML = '<div data-type="origin_string" class="origin_string"></div>'
      + '<div class="info-row"><div class="editContainer"><textarea class="n-input__textarea-el" placeholder="请输入译文"></textarea></div></div>';
    item.querySelector('.origin_string').textContent = source;
    item.querySelector('textarea').value = value;
    document.body.append(item);
    server.set(String(id), {id,project:'128',file:'31976',project_id:128,file_id:31976,target_language_id:27,origin_string:source,active_result:{result:value}});
    return item;
  }
  function data(entries) { lookupData = entries; dataCount = Object.keys(entries).length; rebuildIndex(); }
  try {
    if (document.readyState !== 'complete') await new Promise(resolve => window.addEventListener('load', resolve, {once:true}));
    await new Promise(resolve => setTimeout(resolve, 50));
    // Reproduce the live 100-row layout with a memo between the first two targets.
    reset();
    const entries = {};
    const rows = Array.from({length:100}, (_, i) => {
      entries[`源${i}`] = `번역${i}`;
      return row(i + 1, `源${i}`, i === 50 ? '기존 번역' : '');
    });
    const note = document.createElement('div');
    note.className = 'translation-note';
    note.innerHTML = '<textarea class="n-input__textarea-el" placeholder="给译员或校对人员留言"></textarea>';
    rows[0].querySelector('.info-row').append(note);
    const extras = document.createElement('div');
    extras.innerHTML = '<div class="origin_string">源0</div><textarea class="n-input__textarea-el" placeholder="Enter text"></textarea><textarea class="n-input__textarea-el" placeholder="Translation"></textarea>';
    document.body.append(extras);
    data(entries);
    const focus = document.getElementById('focus-anchor');
    focus.focus();
    let focusEvents = 0, blurEvents = 0, clickEvents = 0;
    const events = [];
    document.addEventListener('focus', () => focusEvents++, true);
    document.addEventListener('blur', () => blurEvents++, true);
    document.addEventListener('click', () => clickEvents++, true);
    const inputListener = e => events.push([e.target, e.type]);
    document.addEventListener('input', inputListener);
    document.addEventListener('change', inputListener);
    const stats = await insertAll();
    check(stats.inserted === 99 && stats.existing === 1, '100-row counts');
    rows.forEach((r, i) => check(r.querySelector('textarea').value === (i === 50 ? '기존 번역' : `번역${i}`), `row ${i} mismatch`));
    check(note.querySelector('textarea').value === '', 'memo was modified');
    check([...extras.querySelectorAll('textarea')].every(t => t.value === ''), 'aux input was modified');
    check(events.length === 198 && events.every(([t]) => t.closest('.editContainer')), 'wrong event targets/count');
    check(document.activeElement === focus && !focusEvents && !blurEvents && !clickEvents, `focus/blur/click/network side effect: ${JSON.stringify({focusEvents,blurEvents,clickEvents,networkCalls,active:document.activeElement?.id})}`);
    check(document.getElementById('cat-lookup-status').textContent.includes('초안 저장·입력 확인'), 'saved claim');
    document.removeEventListener('input', inputListener);
    document.removeEventListener('change', inputListener);
    check(posts === 99 && networkCalls === 297, 'draft preflight/write/readback missing');
    // Simulate the site bulk-save/TB-refresh path: it loads server values again.
    rows.forEach((r,i) => { r.querySelector('textarea').value = server.get(String(i+1)).active_result.result; });
    rows.forEach((r,i) => check(r.querySelector('textarea').value === (i === 50 ? '기존 번역' : `번역${i}`), 'server refresh lost untouched input'));
    cases++;

    reset();
    const missing = row(1, 'a'); missing.querySelector('textarea').remove();
    const duplicate = row(2, 'a'); duplicate.querySelector('.editContainer').append(document.createElement('textarea'));
    duplicate.querySelectorAll('textarea')[1].className = 'n-input__textarea-el';
    const disabled = row(3, 'a'); disabled.querySelector('textarea').disabled = true;
    const readonly = row(4, 'a'); readonly.querySelector('textarea').readOnly = true;
    const noId = row(5, 'a'); noId.removeAttribute('data-key');
    const noSource = row(6, 'a'); noSource.querySelector('.origin_string').remove();
    const unmatched = row(7, 'unknown');
    const valid = row(8, 'a');
    data({a:'정답'});
    const skipped = await insertAll();
    check(skipped.unavailable === 6 && skipped.unmatched === 1 && skipped.inserted === 1, 'invalid row handling');
    check(valid.querySelector('textarea').value === '정답' && unmatched.querySelector('textarea').value === '', 'missing rows shifted matching');
    cases++;

    reset();
    const reverted = row(1, 'a');
    reverted.querySelector('textarea').addEventListener('input', e => queueMicrotask(() => { e.target.value = ''; }));
    const detached = row(2, 'b');
    detached.querySelector('textarea').addEventListener('input', () => queueMicrotask(() => detached.remove()));
    data({a:'A',b:'B'});
    const failed = await insertAll();
    check(failed.failed === 2 && failed.inserted === 0, 'rerender/revert counted as success');
    cases++;

    reset();
    const active = row(1, 'a');
    const ta = active.querySelector('textarea');
    ta.focus();
    const beforeFocus = focusEvents, beforeBlur = blurEvents;
    let inputCount = 0;
    ta.addEventListener('input', () => inputCount++);
    data({a:'A'});
    const first = insertAll();
    const repeated = await insertAll();
    check(repeated === undefined, 'reentrant insert was not blocked');
    check((await first).inserted === 1 && inputCount === 1, 'repeat dispatched input twice');
    check(document.activeElement === ta && focusEvents === beforeFocus && blurEvents === beforeBlur, 'active target focus changed');
    check((await insertAll()).existing === 1, 'running guard was not released');
    cases++;

    reset();
    const multiline = row(1, 'a\nb');
    data({'a<br>b':'가<br>나'});
    check((await insertAll()).inserted === 1 && multiline.querySelector('textarea').value === '가\n나', 'normalization/line conversion regression');
    check(posts === 1 && networkCalls === 3, 'draft persistence missing');
    cases++;
    reset();
    const conflict = row(1, 'a'); row(2, 'b');
    server.get('1').active_result.result = '서버의 다른 번역';
    data({a:'A',b:'B'});
    const conflictStats = await insertAll();
    check(conflictStats.conflict === 1 && conflictStats.inserted === 1 && posts === 1, 'server conflict overwritten');
    check(conflict.querySelector('textarea').value === '', 'conflicting local value written');
    cases++;

    reset(); row(1,'a'); row(2,'b'); data({a:'A',b:'B'}); rejectReads = true;
    const auth = await insertAll();
    check(auth.failed === 1 && posts === 0 && networkCalls === 1 && auth.error, 'auth failure not stopped');
    cases++;

    reset(); row(1,'a'); row(2,'b'); data({a:'A',b:'B'}); staleWrites = true;
    const stale = await insertAll();
    check(stale.failed === 1 && stale.inserted === 0 && posts === 1 && stale.error, 'readback mismatch not stopped');
    check([...document.querySelectorAll('textarea')].every(t=>t.value === ''), 'unverified draft displayed');
    cases++;
    reset(); row(1,'a'); data({a:'A'});
    server.get('1').target_language = 99;
    const mismatch = await insertAll();
    check(mismatch.failed === 1 && posts === 0 && mismatch.error.includes('target_language'), 'conflicting language aliases accepted');
    cases++;

    reset(); row(1,'a'); data({a:'A'});
    delete server.get('1').target_language_id;
    const missingLanguage = await insertAll();
    check(missingLanguage.failed === 1 && posts === 0, 'missing language accepted');
    cases++;

    reset(); row(1,'a'); data({a:'A'});
    delete server.get('1').target_language_id;
    server.get('1').target_language = 27;
    check((await insertAll()).inserted === 1, 'list serializer no longer accepted');
    cases++;
    document.body.innerHTML = '';
    const result = document.createElement('pre'); result.id = 'test-result';
    result.textContent = JSON.stringify({ok:true,cases,rows:100,noFocusOrBlur:true,draftReadback:true});
    document.body.append(result);
  } catch (error) {
    document.body.innerHTML = '';
    const result = document.createElement('pre'); result.id = 'test-result';
    result.textContent = JSON.stringify({ok:false,cases,error:String(error),stack:error.stack});
    document.body.append(result);
  }
})();
