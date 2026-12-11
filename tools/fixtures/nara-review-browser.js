(function () {
  let cases = 0;
  const assert = (value, message) => { if (!value) throw new Error(message); };
  const parse = html => new DOMParser().parseFromString(html, 'text/html');
  const expectError = fn => { let caught = false; try { fn(); } catch (_) { caught = true; } assert(caught, 'Expected parser failure'); };
  let report;
  try {
    const errors = parse(resultFixtures.errors);
    const result = parseNara(errors, '오늘은 날씨가 조아요. 내일 뵈요.');
    assert(result.errors.length === 2, 'Two errors');
    assert(result.errors[0].original === '조아요', 'Original word');
    assert(result.errors[0].suggestions.join('/') === '좋아요/죄어요', 'Candidates without edit UI');
    assert(result.errors[1].help.includes("'ㅚ'"), 'Full help'); cases++;
    assert(parseNara(parse(resultFixtures.clean), '안녕하세요.').errorCount === 0, 'Clean result'); cases++;
    expectError(() => parseNara(errors, '다른 번역문')); cases++;
    const missing = parse(resultFixtures.errors); missing.querySelector('dl').remove();
    expectError(() => parseNara(missing, result.checkedText)); cases++;
    assert(parseNara(parse('<main></main>'), '') === null, 'Loading is not clean'); cases++;
    // Same mistaken expression appearing twice must not be deduplicated.
    const duplicate = parse(resultFixtures.errors.replace(/뵈요/g, '조아요'));
    assert(parseNara(duplicate, '오늘은 날씨가 조아요. 내일 조아요.').errors.length === 2, 'Repeated errors'); cases++;
    const rows = document.createElement('div');
    rows.innerHTML = `<div class="string-item" id="839" data-key="xstringItem9113854"><span class="string-index">1</span><div class="origin_string" data-type="origin_string">今天天气很好。</div><div class="editContainer"><textarea placeholder="请输入译文"></textarea></div><div class="translation-note"><textarea></textarea></div></div><div class="string-item" id="840" data-key="xstringItem9113855"><div class="origin_string" data-type="origin_string">SECOND</div><div class="editContainer"><textarea placeholder="请输入译文"></textarea></div></div>`;
    document.body.appendChild(rows);
    const target = rows.querySelector('.editContainer textarea'); target.value = ' 편집 중 번역문\n둘째 줄 ';
    const record = captureSpellerSegment(target);
    assert(record.segmentNumber === '839' && record.segmentId === '9113854' && record.fileId === '31976', 'Stable identifiers');
    assert(record.source === '今天天气很好。' && record.translation === target.value, 'Exact row and draft');
    assert(captureSpellerSegment(rows.querySelector('.translation-note textarea')) === null, 'Never capture note field'); cases++;
    report = { ok: true, cases };
  } catch (error) { report = { ok: false, cases, error: error.stack }; }
  const out = document.createElement('pre'); out.id = 'test-result'; out.textContent = JSON.stringify(report); document.body.appendChild(out);
})();
