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
    normalizedIndex = {};
    conflictData = {};
    keyedData = {};
    keyedConflicts = {};
    dataCount = 0;
  }
  function row(id, source, value = '', contextKey = '') {
    const item = document.createElement('div');
    item.className = 'string-item';
    item.dataset.key = `123stringItem${id}`;
    if (contextKey) item.id = contextKey;
    item.innerHTML = '<div data-type="origin_string" class="origin_string"></div>'
      + '<div class="info-row"><div class="editContainer"><textarea class="n-input__textarea-el" placeholder="请输入译文"></textarea></div></div>';
    item.querySelector('.origin_string').textContent = source;
    item.querySelector('textarea').value = value;
    document.body.append(item);
    const record = {id,project:'128',file:'31976',project_id:128,file_id:31976,target_language_id:27,origin_string:source,active_result:{result:value}};
    if (contextKey) record.context = contextKey;
    server.set(String(id), record);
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

    // Case 12: Multiline quoted markdown table parsed via parseInput + bulk insertAll
    reset();
    const panelWrap12 = document.createElement('div');
    panelWrap12.innerHTML = '<textarea id="cat-lookup-input"></textarea><span id="cat-lookup-count">0</span><div id="cat-lookup-preview"></div>';
    document.body.append(panelWrap12);
    const multiSource = '尊敬的馆长：\n系统检测到"异常"操作。\n\n请立即停止。';
    const expectedMultiTarget = '\n\n관장님, 안녕하세요.\n시스템에서 "비정상" 활동이 감지되었습니다.\n\n즉시 중단해 주세요.\n';
    const multiRow = row(1, multiSource);
    document.getElementById('cat-lookup-input').value = [
      '| No. | 원문 | 번역문 | 검수 메모 |',
      '| --- | --- | --- | --- |',
      '| 1 | "\n\n尊敬的馆长：\n系统检测到""异常""操作。\n\n请立即停止。\n" | "\n\n관장님, 안녕하세요.\n시스템에서 ""비정상"" 활동이 감지되었습니다.\n\n즉시 중단해 주세요.\n" | - |',
    ].join('\n');
    parseInput();
    const multiStats = await insertAll();
    check(multiStats.inserted === 1 && multiStats.conflict === 0 && posts === 1, 'multiline insertAll failed');
    check(multiRow.querySelector('textarea').value === expectedMultiTarget, 'multiline textarea value mismatch');
    check(server.get('1').active_result.result === expectedMultiTarget, 'multiline server draft mismatch');
    cases++;

    // Case 13: Duplicate-source conflict skipped in insertAll and blocked in insertCurrent (Alt+W)
    reset();
    const panelWrap13 = document.createElement('div');
    panelWrap13.innerHTML = '<textarea id="cat-lookup-input"></textarea><span id="cat-lookup-count">0</span><div id="cat-lookup-preview"></div>';
    document.body.append(panelWrap13);
    const toasts13 = [];
    window.catToast = msg => toasts13.push(msg);
    const dupRow1 = row(1, '请您停止违规操作！');
    const dupRow2 = row(2, '请您停止违规操作！');
    const safeRow = row(3, '通用提示');
    document.getElementById('cat-lookup-input').value = [
      '| No. | 원문 | 번역문 |',
      '| --- | --- | --- |',
      '| 1 | 请您停止违规操作！ | 비인가 프로그램 중단 안내 |',
      '| 2 | 请您停止违规操作！ | 계정 공유 중단 안내 |',
      '| 3 | 通用提示 | 공통 안내 |',
      '| 4 | 通用提示 | 공통 안내 |',
    ].join('\n');
    parseInput();
    check(document.getElementById('cat-lookup-preview').textContent.includes('중복 원문 충돌'), 'preview missing conflict warning');
    const dupStats = await insertAll();
    check(dupStats.inserted === 1 && dupStats.conflict === 2 && posts === 1 && networkCalls === 3, `duplicate conflict stats mismatch: ${JSON.stringify({dupStats, posts, networkCalls})}`);
    check(dupRow1.querySelector('textarea').value === '' && dupRow2.querySelector('textarea').value === '', 'conflicted row was overwritten');
    check(safeRow.querySelector('textarea').value === '공통 안내', 'non-conflicting row not inserted');
    toasts13.length = 0;
    dupRow1.querySelector('textarea').focus();
    insertCurrent();
    check(dupRow1.querySelector('textarea').value === '', 'Alt+W wrote conflicted duplicate');
    check(toasts13.some(t => t.includes('⚠️ 중복 원문 충돌')), `Alt+W missing conflict toast: ${JSON.stringify(toasts13)}`);
    delete window.catToast;
    cases++;

    // Case 14: Optional Text_key disambiguation in real DOM (.string-item[id]) + fallback conflict skip
    reset();
    const panelWrap14 = document.createElement('div');
    panelWrap14.innerHTML = '<textarea id="cat-lookup-input"></textarea><span id="cat-lookup-count">0</span><div id="cat-lookup-preview"></div>';
    document.body.append(panelWrap14);
    const keyRow1 = row(1, '请您停止违规操作！', '', 'MAIL_WARN_1');
    const keyRow2 = row(2, '请您停止违规操作！', '', 'MAIL_WARN_2');
    const noKeyRow = row(3, '请您停止违规操作！');
    document.getElementById('cat-lookup-input').value = [
      '| Text_key | 원문 | 번역문 |',
      '| --- | --- | --- |',
      '| MAIL_WARN_1 | 请您停止违规操作！ | 경고 1번 번역 |',
      '| MAIL_WARN_2 | 请您停止违规操作！ | 경고 2번 번역 |',
    ].join('\n');
    parseInput();
    check(document.getElementById('cat-lookup-preview').textContent.includes('키 분기 항목'), 'preview missing keyed disambiguation table');
    check(document.getElementById('cat-lookup-preview').textContent.includes('MAIL_WARN_1'), 'preview missing key label');
    const keyedStats = await insertAll();
    check(keyedStats.inserted === 2 && keyedStats.conflict === 1 && posts === 2, `keyed disambiguation stats mismatch: ${JSON.stringify({keyedStats, posts})}`);
    check(keyRow1.querySelector('textarea').value === '경고 1번 번역', 'keyRow1 mismatch');
    check(keyRow2.querySelector('textarea').value === '경고 2번 번역', 'keyRow2 mismatch');
    check(noKeyRow.querySelector('textarea').value === '', 'unkeyed duplicate row was written');
    cases++;

    // Case 15 (T3 & T4): \r\n server origin normalization, strict null/missing context check, post-save detach warning, and <br> leading/trailing break preservation
    reset();
    const crlfRow = row(1, '\n<br>第一行<br>第二行\n');
    server.get('1').origin_string = '\r\n<br>第一行<br>第二行\r\n';
    const nullCtxRow = row(2, '同源键', '', 'CTX_OK');
    server.get('2').context = null;
    const validCtxRow = row(3, '同源键', '', 'CTX_REAL');
    const detachAfterSaveRow = row(4, '保存后分离');
    registerEntry('\n<br>第一行<br>第二行\n', '\n<br>첫째 줄<br>둘째 줄\n', '');
    registerEntry('同源键', '키A 번역', 'CTX_OK');
    registerEntry('同源键', '키B 번역', 'CTX_REAL');
    registerEntry('保存后分离', '저장 후 분리됨', '');
    rebuildIndex();
    const origFetch15 = window.fetch;
    const warns15 = [];
    const origWarn15 = console.warn;
    console.warn = (...args) => warns15.push(args.join(' '));
    let saved4Reads = 0;
    window.fetch = async (url, options = {}) => {
      const res = await origFetch15(url, options);
      if (options.method !== 'POST' && String(url).includes('id=4')) {
        saved4Reads++;
        if (saved4Reads === 2) detachAfterSaveRow.remove();
      }
      return res;
    };
    const t3Stats = await insertAll();
    window.fetch = origFetch15;
    console.warn = origWarn15;
    check(t3Stats.inserted === 2 && t3Stats.conflict === 2 && posts === 3, `T3/T4 stats mismatch: ${JSON.stringify({t3Stats, posts})}`);
    check(crlfRow.querySelector('textarea').value === '\n<br>\n첫째 줄<br>\n둘째 줄\n', `T4 leading/trailing br mismatch: ${JSON.stringify(crlfRow.querySelector('textarea').value)}`);
    check(nullCtxRow.querySelector('textarea').value === '', 'null server context was not rejected');
    check(validCtxRow.querySelector('textarea').value === '키B 번역', 'valid server context failed');
    check(server.get('4').active_result.result === '저장 후 분리됨', 'server draft 4 was not saved');
    check(warns15.some(w => w.includes('서버 초안은 이미 저장')), `missing distinct post-save detach warning: ${JSON.stringify(warns15)}`);
    cases++;

    // Case 16 (T1, T2, UX2, UX3): Korean IME hotkeys + repeat/metaKey guards, readOnly Alt+W guard, drag-vs-click collapse guard, preview pre-wrap
    reset();
    document.body.innerHTML = '';
    document.body.append(panel);
    panel.classList.remove('visible', 'collapsed');
    // Alt+Q under Korean IME (key='ㅂ', code='KeyQ') opens panel
    document.dispatchEvent(new KeyboardEvent('keydown', { altKey: true, key: 'ㅂ', code: 'KeyQ', bubbles: true, cancelable: true }));
    check(panel.classList.contains('visible'), 'Korean IME Alt+Q did not open panel');
    // Meta+Alt+Q and repeat Alt+Q are ignored
    document.dispatchEvent(new KeyboardEvent('keydown', { altKey: true, metaKey: true, key: 'q', code: 'KeyQ', bubbles: true, cancelable: true }));
    check(panel.classList.contains('visible'), 'Meta+Alt+Q should be ignored');
    document.dispatchEvent(new KeyboardEvent('keydown', { altKey: true, repeat: true, key: 'q', code: 'KeyQ', bubbles: true, cancelable: true }));
    check(panel.classList.contains('visible'), 'Repeat Alt+Q should be ignored');

    // Drag > 3px on header/title suppresses immediate click collapse
    const title = document.getElementById('cat-lookup-title');
    title.dispatchEvent(new MouseEvent('mousedown', { clientX: 50, clientY: 50, bubbles: true }));
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 70, clientY: 50, bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup', { clientX: 70, clientY: 50, bubbles: true }));
    title.click();
    check(!panel.classList.contains('collapsed'), 'Drag movement accidentally toggled collapse');
    await new Promise(resolve => setTimeout(resolve, 10));
    // Plain click toggles collapse
    title.dispatchEvent(new MouseEvent('mousedown', { clientX: 70, clientY: 50, bubbles: true }));
    document.dispatchEvent(new MouseEvent('mouseup', { clientX: 70, clientY: 50, bubbles: true }));
    title.click();
    check(panel.classList.contains('collapsed'), 'Plain click did not toggle collapse');
    title.click();
    check(!panel.classList.contains('collapsed'), 'Second plain click did not expand');

    // Korean IME Alt+W inserts into editable textarea and refuses readOnly textarea
    const imeRow = row(10, '韩文输入测试');
    const roRow = row(11, '韩文输入测试');
    roRow.querySelector('textarea').readOnly = true;
    data({ '韩文输入测试': '한글 IME 테스트' });
    imeRow.querySelector('textarea').focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { altKey: true, key: 'ㅈ', code: 'KeyW', bubbles: true, cancelable: true }));
    check(imeRow.querySelector('textarea').value === '한글 IME 테스트', 'Korean IME Alt+W failed to insert');
    roRow.querySelector('textarea').focus();
    const toasts16 = [];
    window.catToast = msg => toasts16.push(msg);
    document.dispatchEvent(new KeyboardEvent('keydown', { altKey: true, key: 'ㅈ', code: 'KeyW', bubbles: true, cancelable: true }));
    check(roRow.querySelector('textarea').value === '', 'Alt+W mutated readOnly textarea');
    check(toasts16.some(t => t.includes('편집할 수 없는 입력창')), 'Alt+W missing readOnly warning toast');
    delete window.catToast;

    // Preview table cells use white-space: pre-wrap (UX2)
    updatePreview();
    const previewCell = document.querySelector('#cat-lookup-preview .tms-ui-table td');
    check(previewCell && getComputedStyle(previewCell).whiteSpace === 'pre-wrap', 'preview td missing white-space: pre-wrap');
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
