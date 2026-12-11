  function downloadBrowserReviews(jobs, format) {
    if (!jobs.length) throw new Error('내보낼 검사 기록이 없습니다.');
    const blob = new Blob([serializeBrowserReviews(jobs, format)], { type: format === 'json' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `nara-reviews-${new Date().toISOString().replace(/[:.]/g, '-')}.${format}`;
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function ensureReviewExportStyles() {
    if (!document.head) return;
    injectTmsUiThemeStyles('cat-nara-ui-theme', { rootSelector: '#cat-nara-export, #nara-auto-status' });
    if (document.getElementById('cat-nara-export-style')) return;
    const style = document.createElement('style'); style.id = 'cat-nara-export-style';
    style.textContent = `
      #cat-nara-export { position:fixed;right:20px;bottom:20px;z-index:2147483646;font:13px/1.5 var(--tms-ui-font-family);color:var(--tms-ui-fg); }
      #cat-nara-export * { box-sizing:border-box; }
      #cat-nara-export [hidden] { display:none!important; }
      #cat-nara-export button:focus-visible { outline:2px solid var(--tms-ui-accent);outline-offset:3px; }
      #cat-nara-export .review-launcher { display:flex;align-items:center;gap:8px;padding:10px 14px;background:var(--tms-ui-bg-2);color:var(--tms-ui-fg);border:1px solid var(--tms-ui-border);border-radius:8px;box-shadow:var(--tms-ui-shadow-panel);font-size:13px; }
      #cat-nara-export .review-launcher:hover,#cat-nara-export .review-launcher[aria-expanded="true"] { border-color:var(--tms-ui-accent);background:var(--tms-ui-bg-3); }
      #cat-nara-export .review-mark { color:var(--tms-ui-accent);font-size:16px;line-height:1; }
      #cat-nara-export .review-panel { position:absolute;right:0;bottom:calc(100% + 12px);width:min(360px,calc(100vw - 32px));max-height:calc(100dvh - 100px);display:flex;flex-direction:column;overflow:hidden; }
      #cat-nara-export .tms-ui-panel-header { cursor:default; }
      #cat-nara-export .review-body { padding:16px;gap:14px;overflow:auto; }
      #cat-nara-export .review-connection { padding:10px 12px;border:1px solid var(--tms-ui-border);border-left:3px solid var(--tms-ui-accent);border-radius:6px;background:var(--tms-ui-bg-2);font-size:12px;overflow-wrap:anywhere; }
      #cat-nara-export .review-label { display:block;font-size:12px;color:var(--tms-ui-muted);margin-bottom:6px; }
      #cat-nara-export .tms-ui-select { width:100%;min-height:36px; }
      #cat-nara-export .review-summary { font-size:12px;min-height:18px;color:var(--tms-ui-fg);overflow-wrap:anywhere; }
      #cat-nara-export .review-empty { color:var(--tms-ui-muted); }
      #cat-nara-export .review-buttons { display:grid;grid-template-columns:1fr 1fr;gap:8px; }
      #cat-nara-export .review-buttons button { min-height:36px;font-weight:600; }
      #cat-nara-export .review-footer { display:flex;justify-content:space-between;gap:12px;padding:10px 16px;background:var(--tms-ui-bg-2);border-top:1px solid var(--tms-ui-border);font-size:11px;color:var(--tms-ui-muted); }
      #cat-nara-export .review-note { margin:0;color:var(--tms-ui-muted);font-size:11px; }
      #nara-auto-status { background:var(--tms-ui-bg-2)!important;color:var(--tms-ui-fg)!important;border:1px solid var(--tms-ui-border)!important;border-left:3px solid var(--tms-ui-accent)!important;box-shadow:var(--tms-ui-shadow-panel)!important;font-family:var(--tms-ui-font-family)!important;font-size:12px!important; }
      #nara-auto-status button { background:var(--tms-ui-accent);color:#111;border:0;border-radius:4px;font-weight:600; }
      @media(max-width:480px) { #cat-nara-export { right:16px;bottom:16px; } #nara-auto-status { bottom:72px!important;max-width:calc(100vw - 32px)!important; } }
    `;
    document.head.appendChild(style);
  }
  let reviewExportRoot = null;
  function mountReviewExport() {
    ensureReviewExportStyles();
    if (!document.body || document.getElementById('cat-nara-export')) return;
    if (reviewExportRoot) { document.body.appendChild(reviewExportRoot); return; }
    const box = document.createElement('div'); box.id = 'cat-nara-export'; box.className = 'tms-ui-root';
    box.innerHTML = `
      <button type="button" class="tms-ui-button review-launcher" aria-expanded="false" aria-controls="cat-nara-record-panel"><span class="review-mark" aria-hidden="true">✓</span><span>검사 기록</span></button>
      <section id="cat-nara-record-panel" class="tms-ui-panel review-panel" aria-label="검사 기록" hidden>
        <div class="tms-ui-panel-header">
          <span class="tms-ui-panel-title">검사 기록</span>
          <div class="tms-ui-panel-actions">
            <button type="button" class="tms-ui-icon-button review-refresh" aria-label="기록 새로고침" title="기록 새로고침">↻</button>
            <button type="button" class="tms-ui-icon-button review-close" aria-label="닫기" title="닫기">✕</button>
          </div>
        </div>
        <div class="tms-ui-panel-body review-body">
          <div class="review-connection"></div>
          <div><label for="cat-nara-file-filter" class="review-label">내보낼 파일</label><select id="cat-nara-file-filter" class="tms-ui-select" aria-label="내보낼 파일"></select></div>
          <div class="review-summary" role="status" aria-live="polite"></div>
          <div class="review-buttons">
            <button type="button" class="tms-ui-button tms-ui-button-ghost" data-format="json" disabled>JSON 내보내기</button>
            <button type="button" class="tms-ui-button tms-ui-button-primary" data-format="csv" disabled>CSV 내보내기</button>
          </div>
          <button type="button" class="tms-ui-button tms-ui-button-ghost review-delete" disabled>전체 기록 삭제</button>
          <p class="review-note">JSON은 전체 검사 정보, CSV는 표로 저장합니다.</p>
        </div>
        <div class="review-footer"><span>이 브라우저에 저장됨</span><span>v${SCRIPT_VERSION}</span></div>
      </section>`;
    const toggle = box.querySelector('.review-launcher');
    const panel = box.querySelector('.review-panel');
    const filter = box.querySelector('select');
    const connection = box.querySelector('.review-connection');
    const summary = box.querySelector('.review-summary');
    const buttons = Array.from(box.querySelectorAll('[data-format]'));
    const deleteButton = box.querySelector('.review-delete');
    let jobs = [], loading = false;
    const selected = () => jobs.filter(job => !filter.value || job.fileId === filter.value);
    const summarize = () => {
      const records = selected();
      summary.textContent = records.length ? `${records.length}건 · 완료 ${records.filter(j => j.status === 'complete').length}건` : '아직 검사 기록이 없습니다. 번역칸에서 Alt+S로 시작하세요.';
      summary.classList.toggle('review-empty', !records.length);
      buttons.forEach(button => { button.disabled = loading || !records.length; });
      deleteButton.disabled = loading || !records.length;
      deleteButton.textContent = filter.value ? '선택 파일 기록 삭제' : '전체 기록 삭제';
    };
    const refresh = async () => {
      if (loading) return;
      loading = true; deleteButton.disabled = true; summary.textContent = '기록을 불러오는 중…'; buttons.forEach(button => { button.disabled = true; });
      try {
        const previous = filter.value; jobs = await listBrowserReviews(); filter.replaceChildren();
        for (const id of ['', ...new Set(jobs.map(j => j.fileId))]) {
          const option = document.createElement('option'); option.value = id; option.textContent = id ? `파일 ${id}` : '전체 파일'; filter.appendChild(option);
        }
        if (Array.from(filter.options).some(o => o.value === previous)) filter.value = previous;
        if (location.hostname === 'nara-speller.co.kr') {
          let context = null;
          try { context = JSON.parse(sessionStorage.getItem('cat-nara-browser-review-v2')); } catch (_) { /* no link */ }
          const linked = context && jobs.find(job => job.id === context.id);
          connection.textContent = linked ? `현재 검사 · 파일 ${linked.fileId} / 세그먼트 ${linked.segmentNumber}`
            : context ? '연결된 검사 기록을 찾지 못했습니다. 동일한 통합본 하나만 활성화되어 있는지 확인하세요.'
            : '세그먼트 연결 없음 · TMS의 번역칸에서 Alt+S로 열면 결과가 연결됩니다.';
        } else connection.textContent = '번역칸에서 Alt+S로 검사한 결과를 모아 내보냅니다.';
        loading = false; summarize();
      } catch (error) { loading = false; summary.textContent = error.message; }
    };
    const closePanel = () => { panel.hidden = true; toggle.setAttribute('aria-expanded', 'false'); toggle.focus(); };
    toggle.addEventListener('click', () => { panel.hidden = !panel.hidden; toggle.setAttribute('aria-expanded', String(!panel.hidden)); if (!panel.hidden) refresh(); });
    box.querySelector('.review-close').addEventListener('click', closePanel);
    box.querySelector('.review-refresh').addEventListener('click', refresh);
    box.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) { event.stopPropagation(); closePanel(); } });
    filter.addEventListener('change', summarize);
    for (const button of buttons) {
      button.addEventListener('click', async () => {
        if (loading) return;
        loading = true; buttons.forEach(b => { b.disabled = true; });
        try { jobs = await listBrowserReviews(); downloadBrowserReviews(selected(), button.dataset.format); loading = false; summarize(); }
        catch (error) { loading = false; summarize(); summary.textContent = error.message; }
      });
    }
    deleteButton.addEventListener('click', async () => {
      if (loading) return;
      loading = true; deleteButton.disabled = true; buttons.forEach(button => { button.disabled = true; });
      try {
        const scope = filter.value;
        const targets = (await rawBrowserReviews()).filter(job => !scope || job.fileId === scope);
        const count = new Set(targets.map(reviewIdentity)).size;
        if (targets.length && window.confirm(`${scope ? '파일 ' + scope : '전체 파일'}의 검사 기록 ${count}건을 삭제할까요? 이전 중복 기록도 함께 삭제되며 되돌릴 수 없습니다.`)) {
          await deleteBrowserReviews(targets.map(job => job.id));
        }
        loading = false; await refresh();
      } catch (error) { loading = false; summarize(); summary.textContent = `삭제 실패: ${error.message}`; }
    });
    reviewExportRoot = box; document.body.appendChild(box);
  }
  mountReviewExport();
  // Restore both UI and styles if hydration or SPA navigation removes them.
  const reviewExportObserver = new MutationObserver(() => {
    if (!reviewExportRoot?.isConnected || !document.getElementById('cat-nara-ui-theme') || !document.getElementById('cat-nara-export-style')) mountReviewExport();
  });
  reviewExportObserver.observe(document, { childList: true, subtree: true });
