    function scrollToReviewRow(id) {
        if (!modalEl) return false;
        const norm = normalizeId(id);
        const row = $(`.tw-review-row[data-row-id="${CSS && CSS.escape ? CSS.escape(String(norm)) : String(norm)}"]`, modalEl);
        if (!row) return false;
        row.scrollIntoView({ block: 'center', behavior: 'smooth' });
        row.classList.remove('tw-review-row-flash');
        // reflow trigger then re-add for animation restart
        void row.offsetWidth;
        row.classList.add('tw-review-row-flash');
        return true;
    }

    function onToggleFailedOnly() {
        if (!reviewView.lastFailedIds.length) return;
        reviewView.showOnlyFailed = !reviewView.showOnlyFailed;
        renderReviewTable();
    }

    function onFailedChipClick(e) {
        const btn = e.target.closest('.tw-review-failed-chip');
        if (!btn) return;
        const id = btn.getAttribute('data-failed-id');
        if (!id) return;
        if (reviewView.showOnlyFailed) {
            // 필터 켜진 상태면 그대로 스크롤
            if (!scrollToReviewRow(id)) toast(`#${id} 행을 찾지 못했습니다.`, 'info');
            return;
        }
        // 필터 꺼진 상태에서는 한 번 렌더 후 스크롤
        if (!scrollToReviewRow(id)) toast(`#${id} 행을 찾지 못했습니다.`, 'info');
    }

    function makeDraggable(modal, handle) {
        let startX, startY, startLeft, startTop;
        handle.addEventListener('mousedown', (e) => {
            if (e.target.tagName === 'BUTTON') return;
            const rect = modal.getBoundingClientRect();
            startX = e.clientX; startY = e.clientY;
            startLeft = rect.left; startTop = rect.top;
            // transform 제거하고 left/top 절대 좌표로
            modal.style.transform = 'none';
            modal.style.left = `${rect.left}px`;
            modal.style.top = `${rect.top}px`;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp, { once: true });
        });
        function onMove(e) {
            modal.style.left = `${startLeft + e.clientX - startX}px`;
            modal.style.top = `${startTop + e.clientY - startY}px`;
        }
        function onUp() {
            document.removeEventListener('mousemove', onMove);
            saveModalPosition(modal);
        }
    }

    function makeResizable(modal, handle) {
        let startX, startY, startW, startH;
        handle.addEventListener('mousedown', (e) => {
            e.preventDefault();
            const rect = modal.getBoundingClientRect();
            startX = e.clientX; startY = e.clientY;
            startW = rect.width; startH = rect.height;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp, { once: true });
        });
        function onMove(e) {
            modal.style.width = `${Math.max(600, startW + e.clientX - startX)}px`;
            modal.style.height = `${Math.max(400, startH + e.clientY - startY)}px`;
        }
        function onUp() {
            document.removeEventListener('mousemove', onMove);
            saveModalSize(modal);
        }
    }

    function saveModalPosition(el) {
        const r = el.getBoundingClientRect();
        lsSet(LS_KEYS.MODAL_POS, { left: r.left, top: r.top });
    }
    function saveModalSize(el) {
        lsSet(LS_KEYS.MODAL_SIZE, { width: el.offsetWidth, height: el.offsetHeight });
    }
    function restoreModalPosition(el) {
        const pos = lsGet(LS_KEYS.MODAL_POS);
        const size = lsGet(LS_KEYS.MODAL_SIZE);
        if (pos) {
            el.style.transform = 'none';
            el.style.left = `${pos.left}px`;
            el.style.top = `${pos.top}px`;
        }
        if (size) {
            el.style.width = `${size.width}px`;
            el.style.height = `${size.height}px`;
        }
    }

    function isReviewTabActive() {
        if (!modalEl || currentMainTab !== 'review') return false;
        const panel = $('.tw-tab-content[data-tab-content="review"]', modalEl);
        return !!panel?.classList.contains('active');
    }

    function requestReviewRender(reason = 'unknown') {
        reviewView.needsRender = true;
        reviewView.lastRenderRequest = reason;
        if (!isReviewTabActive()) return false;
        renderReviewTable();
        return true;
    }

    function setMainTab(tab) {
        currentMainTab = tab || 'chat';
        if (!modalEl) return;

        $$('.tw-main-tab', modalEl).forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === currentMainTab);
        });
        $$('.tw-tab-content', modalEl).forEach(panel => {
            panel.classList.toggle('active', panel.dataset.tabContent === currentMainTab);
        });

        if (currentMainTab === 'batch') {
            ensureBatchRun();
            renderBatchRun();
        } else if (currentMainTab === 'review') {
            requestReviewRender('tab-open');
        } else if (currentMainTab === 'logs') {
            renderLogOutput();
        }
    }

    function isBatchBusy(status) {
        // v0.7.20 (#A1): phase running 상태도 busy로 처리.
        //   기존엔 'collecting'만 busy로 봐서 Phase 실행 중에도 버튼이 안 막혀
        //   같은 storageStringId에 prefix_prompt_tran 동시 쓰기 race 가능성이 있었음.
        //   restoreActiveBatchRun의 stale 마킹도 같은 함수를 쓰므로 reload 후 stale
        //   처리도 함께 정상화된다.
        return status === 'collecting'
            || status === 'phase12_running'
            || status === 'phase3_running'
            || status === 'phase45_running';
    }

    // v0.7.29 (#D3-P1-3): batch 작업 전역 mutex.
    //   confirm 구간, collect/reset/active 전환 중 race를 막는다. status 기반
    //   isBatchBusy는 confirm 이후에만 set되므로, 그 이전 구간에는 별도 lock 필요.
    // v0.7.34 (#D8-P1-1): cross-tab lease.
    //   기존 _batchOpLock은 같은 IIFE 내 메모리 변수라 다른 탭/창에서 동시에
    //   onRunBatchPhase / onBatchCollect를 누르면 둘 다 통과돼 storage cell race가
    //   재발할 수 있었다. localStorage 기반 lease + heartbeat로 cross-tab 직렬화.
    //   TTL을 넘긴 stale lease는 takeover 허용해 죽은 탭이 영구히 lock을 잡지 않게 한다.
    const LS_KEY_BATCH_LEASE = 'tms_workflow_batch_op_lease_v1';
    const BATCH_LEASE_TTL_MS = 15000;
    const BATCH_LEASE_HEARTBEAT_MS = 5000;
    const _tabId = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    let _batchOpLock = null; // 같은 탭 re-entry 빠른 차단용 in-memory 미러

    function _readBatchLease() {
        try {
            const raw = localStorage.getItem(LS_KEY_BATCH_LEASE);
            if (!raw) return null;
            const lease = JSON.parse(raw);
            return (lease && typeof lease === 'object') ? lease : null;
        } catch { return null; }
    }
    function _writeBatchLease(lease) {
        try { localStorage.setItem(LS_KEY_BATCH_LEASE, JSON.stringify(lease)); return true; }
        catch { return false; }
    }
    function _clearBatchLease(expectedTabId) {
        const cur = _readBatchLease();
        if (cur && cur.tabId !== expectedTabId) return; // 다른 탭이 takeover한 상태면 건드리지 않는다
        try { localStorage.removeItem(LS_KEY_BATCH_LEASE); } catch {}
    }
    function _isLeaseStale(lease) {
        if (!lease) return true;
        const last = lease.heartbeat || lease.at || 0;
        return Date.now() - last > BATCH_LEASE_TTL_MS;
    }

    async function withBatchLock(kind, fn) {
        const cur = _readBatchLease();
        if (cur && !_isLeaseStale(cur)) {
            const ageSec = Math.floor((Date.now() - (cur.at || Date.now())) / 1000);
            const where = cur.tabId === _tabId ? '이 탭' : '다른 탭';
            toast(`이미 batch 작업 중 (${where}): ${cur.kind} (${ageSec}s)`, 'warn');
            return;
        }
        const now = Date.now();
        const lease = { kind, tabId: _tabId, at: now, heartbeat: now };
        if (!_writeBatchLease(lease)) {
            toast('batch lock 획득 실패 (LS write 실패)', 'error');
            return;
        }
        _batchOpLock = { kind, at: now };
        const heartbeatTimer = setInterval(() => {
            const c = _readBatchLease();
            if (!c || c.tabId !== _tabId) {
                // 다른 탭이 takeover (TTL 초과로 우리 lease가 stale 판정 후 덮어쓰임)
                clearInterval(heartbeatTimer);
                return;
            }
            c.heartbeat = Date.now();
            _writeBatchLease(c);
        }, BATCH_LEASE_HEARTBEAT_MS);
        try {
            return await fn();
        } finally {
            clearInterval(heartbeatTimer);
            _clearBatchLease(_tabId);
            _batchOpLock = null;
        }
    }

    // v0.7.37 (#D11-P2): 정상 종료(탭 닫기/새로고침/네비게이션) 시 lease를 즉시 해제.
    //   안 그러면 BATCH_LEASE_TTL_MS(15s) 동안 다른 탭이 "이미 batch 작업 중 (다른 탭)" 으로
    //   차단된다. unload 직전 finally가 안 도는 케이스(예: phase 실행 중 탭 닫기)도 같이 보호.
    try {
        window.addEventListener('beforeunload', () => {
            try { _clearBatchLease(_tabId); } catch (_) {}
        });
    } catch (_) {}

    // 검증 객체에서 실패 사유를 짧은 토큰 배열로 추출. 간단 표시용.
