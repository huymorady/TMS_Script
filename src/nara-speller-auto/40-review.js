  const REVIEW_BASE = 'http://127.0.0.1:17843/jobs/';
  const REVIEW_KEY = 'nara-segment-review-v1';
  let reviewContext = null;
  let reviewJob = null;
  let reviewCaptureRunning = false;
  let reviewCaptureDone = false;
  let pendingReviewResult = null;

  function initReviewContext() {
    const value = new URLSearchParams(location.hash.slice(1)).get('review');
    if (value && /^[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(value)) {
      const [id, token] = value.split('.');
      reviewContext = { id, token, createdAt: Date.now(), submitted: false };
      sessionStorage.setItem(REVIEW_KEY, JSON.stringify(reviewContext));
      history.replaceState(null, '', location.pathname + location.search);
    } else if (isAutoMode() && location.pathname.startsWith('/speller') && new URLSearchParams(location.search).get('reviewSession') !== '1') {
      // A new unlinked auto run must not inherit a previous segment in the same tab.
      sessionStorage.removeItem(REVIEW_KEY);
    } else {
      try { reviewContext = JSON.parse(sessionStorage.getItem(REVIEW_KEY)); } catch (_) { /* invalid cache */ }
    }
    if (reviewContext && (!/^[a-f0-9-]{36}$/.test(reviewContext.id) || !/^[a-f0-9]{64}$/.test(reviewContext.token) || Date.now() - reviewContext.createdAt > 2 * 60 * 60 * 1000)) {
      reviewContext = null; sessionStorage.removeItem(REVIEW_KEY);
    }
  }
  function reviewUrl(suffix = '') {
    return REVIEW_BASE + reviewContext.id + suffix + '?token=' + reviewContext.token;
  }
  async function getReviewJob() {
    if (!reviewJob) reviewJob = await requestLocalJson('GET', reviewUrl());
    return reviewJob;
  }
  function markReviewSubmitted() {
    if (!reviewContext) return;
    reviewContext.submitted = true;
    sessionStorage.setItem(REVIEW_KEY, JSON.stringify(reviewContext));
  }
  async function recordReviewFailure(status, message) {
    if (!reviewContext) return;
    try { await requestLocalJson('POST', reviewUrl('/result'), { status, message }); }
    catch (error) { console.log(`${LOG_PREFIX} 실패 상태 기록 불가`, error.message); }
  }

  function extractNaraResult(root, expectedText) {
    const heading = Array.from(root.querySelectorAll('h2')).find(e => e.textContent.includes('맞춤법/문법 오류'));
    const countMatch = heading?.textContent.match(/오류\s*(\d+)\s*개/);
    const section = root.querySelector('section');
    if (!countMatch || !section) return null;
    // The correction preview embeds recommendation buttons beside the original words.
    const original = section.cloneNode(true);
    original.querySelectorAll('button').forEach(e => e.remove());
    const checkedText = original.textContent.replace(/\r\n?/g, '\n');
    if (checkedText !== expectedText.replace(/\r\n?/g, '\n')) throw new Error('결과 문장이 검사 당시 번역문과 다릅니다. 페이지 분할 또는 수동 수정 여부를 확인해 주세요.');
    const errorCount = Number(countMatch[1]);
    const errors = [];
    for (const dl of root.querySelectorAll('dl')) {
      const fields = new Map(Array.from(dl.querySelectorAll('dt')).map(dt => [dt.textContent.trim(), dt.nextElementSibling]));
      if (!fields.has('입력 내용')) continue;
      const input = fields.get('입력 내용')?.querySelector('button')?.textContent.trim();
      const candidates = fields.get('대치어');
      const helpNode = fields.get('도움말')?.querySelector('p');
      if (!input || !candidates || !helpNode) throw new Error('오류 설명 구조가 바뀌어 결과를 수집하지 못했습니다.');
      const suggestions = Array.from(candidates.querySelectorAll('button'))
        .filter(b => !b.querySelector('svg')) // Exclude the desktop/mobile edit buttons.
        .map(b => b.textContent.trim()).filter(Boolean);
      errors.push({ original: input, suggestions, help: helpNode.textContent.trim() });
    }
    if (errors.length !== errorCount) throw new Error(`오류 개수 불일치: 화면 ${errorCount}개 / 수집 ${errors.length}개`);
    return { status: 'complete', checkedText, errorCount, errors };
  }

  async function captureReviewResult() {
    if (!reviewContext?.submitted || reviewCaptureRunning || reviewCaptureDone) return;
    reviewCaptureRunning = true;
    try {
      const job = await getReviewJob();
      if (!pendingReviewResult) {
        const deadline = Date.now() + READY_TIMEOUT_MS;
        while (Date.now() < deadline) {
          pendingReviewResult = extractNaraResult(document.querySelector('main') || document, job.translation);
          if (pendingReviewResult) break;
          await new Promise(resolve => setTimeout(resolve, 300));
        }
        if (!pendingReviewResult) throw new Error('결과 화면이 준비되지 않았습니다.');
      }
      await requestLocalJson('POST', reviewUrl('/result'), pendingReviewResult);
      reviewCaptureDone = true;
      showSpellerStatus(`세그먼트 ${job.segmentNumber} 결과 저장 완료 · ${pendingReviewResult.errorCount ? '지적 ' + pendingReviewResult.errorCount + '개' : '지적 없음'}`);
    } catch (error) {
      await recordReviewFailure('collection_failed', error.message);
      showSpellerStatus(`결과 수집 실패: ${error.message}`, true, captureReviewResult, '결과 저장 다시 시도');
    } finally { reviewCaptureRunning = false; }
  }
  function startReviewWatcher() {
    if (!reviewContext) return;
    let attempted = false;
    const timer = setInterval(() => {
      if (!attempted && reviewContext.submitted && location.pathname.startsWith('/results')) {
        attempted = true; clearInterval(timer); captureReviewResult();
      }
    }, 300);
    // Bound the observer lifetime if the site never leaves the input screen.
    setTimeout(() => clearInterval(timer), 2 * 60 * 1000);
  }
