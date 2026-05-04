
    // ========================================================================
    // §17 이벤트 핸들러
    // ========================================================================
    function attachHandlers(el) {
        $$('.tw-main-tab', el).forEach(btn => {
            btn.addEventListener('click', () => setMainTab(btn.dataset.tab));
        });

        // 닫기
        $('.tw-btn-close', el).addEventListener('click', () => hideModal());

        // 드래그
        makeDraggable(el, $('.tw-header', el));

        // 리사이즈
        makeResizable(el, $('.tw-resize-handle', el));

        // 전송 버튼
        $('.tw-btn-send', el).addEventListener('click', onSend);

        // Ctrl+Enter 전송
        $('.tw-chat-input', el).addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                onSend();
            }
        });

        // 세션 초기화
        $('.tw-btn-reset', el).addEventListener('click', onResetSession);

        // 번역 채택
        $('.tw-btn-adopt', el).addEventListener('click', onAdoptTranslation);

        // AI 메시지 인라인 액션 (셀로 적용 / 복사)
        const messagesEl = $('.tw-chat-messages', el);
        if (messagesEl) messagesEl.addEventListener('click', onChatMessageAction);

        // 설정 버튼
        $('.tw-btn-settings', el).addEventListener('click', showSettingsPanel);

        $('.tw-btn-batch-collect', el).addEventListener('click', onBatchCollect);
        $('.tw-btn-phase12', el).addEventListener('click', () => onRunBatchPhase('1+2'));
        $('.tw-btn-phase3', el).addEventListener('click', () => onRunBatchPhase('3'));
        $('.tw-btn-phase45', el).addEventListener('click', () => onRunBatchPhase('4+5'));
        $('.tw-btn-batch-refetch', el).addEventListener('click', onBatchRefetchResult);
        $('.tw-btn-batch-reset', el).addEventListener('click', onBatchReset);
        // v0.7.6 (#4): 컴팩트 모드 토글
        const compactBtn = $('.tw-btn-toggle-compact', el);
        const batchPanel = $('.tw-batch-panel', el);
        if (compactBtn && batchPanel) {
            const applyCompact = (on) => {
                batchPanel.classList.toggle('tw-compact', !!on);
                compactBtn.dataset.compact = on ? '1' : '0';
                compactBtn.textContent = on ? '컴팩트 ON' : '컴팩트';
                compactBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
            };
            applyCompact(lsGet(LS_KEYS.COMPACT_MODE) === '1');
            compactBtn.addEventListener('click', () => {
                const next = compactBtn.dataset.compact !== '1';
                applyCompact(next);
                lsSet(LS_KEYS.COMPACT_MODE, next ? '1' : '0');
            });
        }
        // v0.7.42: prompt log 토글 (테스트/디버깅 전용)
        const promptLogBtn = $('.tw-btn-toggle-prompt-log', el);
        if (promptLogBtn) {
            const applyPromptLog = (on) => {
                promptLogBtn.dataset.promptLog = on ? '1' : '0';
                promptLogBtn.textContent = on ? '로그 ON' : '로그 OFF';
                promptLogBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
            };
            applyPromptLog(loadVerbosePromptLogEnabled());
            promptLogBtn.addEventListener('click', () => {
                const next = promptLogBtn.dataset.promptLog !== '1';
                saveVerbosePromptLogEnabled(next);
                applyPromptLog(next);
                if (next) {
                    toast('프롬프트 로그 ON — 다음 Phase 실행부터 LLM 입력이 로그 탭에 기록됩니다. (LS 평문 저장, 테스트 후 OFF 권장)', 'info', 6000);
                } else {
                    toast('프롬프트 로그 OFF — 기존 항목은 보존되며 새 Phase는 메타만 남깁니다.', 'info', 4000);
                }
                renderLogOutput();
            });
        }
        $('.tw-btn-log-copy', el).addEventListener('click', onCopyLogOutput);
        $('.tw-btn-review-apply-selected', el).addEventListener('click', () => applyBatchTranslationsByIds(getSelectedReviewIds()));
        $('.tw-btn-review-apply-all', el).addEventListener('click', () => applyBatchTranslationsByIds(getReviewTranslationIds()));
        // 수정만 입력
        $('.tw-btn-review-apply-edited', el).addEventListener('click', () => applyBatchTranslationsByIds(getEditedReviewIds()));
        // 필터/정렬 변경 → 재렌더
        $('.tw-review-filter', el).addEventListener('change', (e) => { reviewView.filter = e.target.value || 'all'; renderReviewTable(); });
        $('.tw-review-sort', el).addEventListener('change', (e) => { reviewView.sort = e.target.value || 'id'; renderReviewTable(); });
        // 고아 override 정리
        $('.tw-btn-review-gc', el).addEventListener('click', onReviewOverrideGc);

        // 실패만 보기 토글 + 실패 ID 칩 클릭
        $('.tw-btn-review-failed-toggle', el).addEventListener('click', onToggleFailedOnly);
        $('.tw-review-failed-chips', el).addEventListener('click', onFailedChipClick);

        // 배치 패널 요약 카드 → review 탭 점프
        const batchCards = $('.tw-batch-summary-cards', el);
        if (batchCards) batchCards.addEventListener('click', onBatchSummaryCardClick);

        // 세그먼트 보기 버튼 / 오버레이 닫기
        const segBtn = $('.tw-btn-show-segments', el);
        if (segBtn) segBtn.addEventListener('click', openSegmentsOverlay);
        const segCloseBtn = $('.tw-btn-close-segments', el);
        if (segCloseBtn) segCloseBtn.addEventListener('click', closeSegmentsOverlay);
        // ESC로 오버레이 닫기
        const segOverlay = $('.tw-batch-segments-overlay', el);
        if (segOverlay) {
            segOverlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSegmentsOverlay(); });
        }

        // 비교 모드 select / 종료 버튼
        $('.tw-btn-review-compare-exit', el).addEventListener('click', onExitCompareMode);
        // v0.7.0 B5: override 포함 토글 — compare 모드에서만 노출
        $('.tw-review-compare-overrides', el).addEventListener('change', (e) => {
            reviewView.compareIncludeOverrides = !!e.target.checked;
            renderReviewTable();
        });
        // export JSON/CSV
        $('.tw-btn-review-export-json', el).addEventListener('click', onExportRunJson);
        $('.tw-btn-review-export-csv', el).addEventListener('click', onExportRunCsv);
        // override export/import
        $('.tw-btn-review-export-overrides', el).addEventListener('click', onExportOverrides);
        $('.tw-btn-review-import-overrides', el).addEventListener('click', () => {
            $('.tw-review-import-overrides-file', el)?.click();
        });
        $('.tw-review-import-overrides-file', el).addEventListener('change', onImportOverridesFile);
        // v0.7.0 G1-c: history 패널 토글 + 행 액션 위임
        $('.tw-btn-review-history', el).addEventListener('click', onToggleHistory);
        $('.tw-review-history-panel', el).addEventListener('click', (e) => {
            const act = e.target.closest('.tw-btn-history-activate');
            if (act) { onActivateRun(act.getAttribute('data-run-id')); return; }
            const cmp = e.target.closest('.tw-btn-history-compare');
            if (cmp) { onCompareWithRun(cmp.getAttribute('data-run-id')); return; }
            const cmpExit = e.target.closest('.tw-btn-history-compare-exit');
            if (cmpExit) { onExitCompareMode(); return; }
            const ren = e.target.closest('.tw-btn-history-rename');
            if (ren) { onRenameRun(ren.getAttribute('data-run-id')); return; }
            const del = e.target.closest('.tw-btn-history-delete');
            if (del) { onDeleteRun(del.getAttribute('data-run-id')); return; }
        });
        // 로그 필터/검색/다운로드
        $('.tw-log-level', el).addEventListener('change', onLogLevelChange);
        $('.tw-log-search', el).addEventListener('input', onLogSearchInput);
        $('.tw-btn-log-download', el).addEventListener('click', onDownloadLog);

        // v0.7.0 G1-b 보강: 실패/경고 phase step 클릭 → 로그 탭으로 점프 + phase 이름 필터
        const stepperEl = $('.tw-batch-stepper', el);
        if (stepperEl) {
            stepperEl.addEventListener('click', (e) => {
                const step = e.target.closest('.tw-batch-step.tw-step-actionable');
                if (!step) return;
                const key = step.getAttribute('data-phase-key');
                const PHASE_LOG_QUERY = { collect: '수집', phase12: phaseKeyDisplayLabel('phase12'), phase3: phaseKeyDisplayLabel('phase3'), phase45: phaseKeyDisplayLabel('phase45') };
                const q = PHASE_LOG_QUERY[key];
                if (!q) return;
                logView.query = q;
                setMainTab('logs');
                const searchInput = $('.tw-log-search', el);
                if (searchInput) searchInput.value = q;
                renderLogOutput();
                toast(`📜 로그 탭에서 "${q}" 항목으로 필터했어요`, 'info', 3000);
            });
        }

        $('.tw-review-table', el).addEventListener('click', async (e) => {
            // v0.7.0 B4 재설계: warn chip 클릭 → 위반 상세를 toast로 표시
            // (chip의 title 속성에 이미 상세 메시지가 들어있음. v0.6.10의 자기 행 flash는
            //  이미 보이는 행이라 정보적 가치가 낮아 상세 안내로 교체)
            const warnChip = e.target.closest('.tw-review-warn-chip');
            if (warnChip) {
                const kind = warnChip.classList.contains('tw-review-warn-tb') ? 'TB 용어'
                    : warnChip.classList.contains('tw-review-warn-order') ? 'placeholder 순서'
                    : warnChip.classList.contains('tw-review-warn-charlimit') ? '길이'
                    : '검증';
                const detail = warnChip.getAttribute('title') || '상세 없음';
                toast(`⚠ ${kind} — ${detail}`, 'warn', 6000);
                return;
            }

            const copyBtn = e.target.closest('.tw-btn-copy-final');
            if (copyBtn) {
                const text = getBatchFinalText(Number(copyBtn.dataset.id));
                if (!text) return;
                try {
                    await navigator.clipboard.writeText(text);
                    toast('최종 후보를 클립보드에 복사했습니다.', 'success');
                } catch {
                    toast('클립보드 복사에 실패했습니다.', 'error');
                }
                return;
            }

            const applyBtn = e.target.closest('.tw-btn-apply-final');
            if (applyBtn) {
                await applyBatchTranslationsByIds([Number(applyBtn.dataset.id)]);
                renderReviewTable(); // applied 배지 즉시 반영
                return;
            }

            // review → chat 점프
            const refineBtn = e.target.closest('.tw-btn-chat-refine');
            if (refineBtn) {
                await onChatRefineFromReview(Number(refineBtn.dataset.id));
                return;
            }

            // 인라인 직접 수정 진입
            const editBtn = e.target.closest('.tw-btn-edit-final');
            if (editBtn) {
                openInlineFinalEditor(normalizeId(editBtn.dataset.id));
                return;
            }
            // 인라인 수정 저장
            const saveBtn = e.target.closest('.tw-btn-edit-save');
            if (saveBtn) {
                commitInlineFinalEditor(normalizeId(saveBtn.dataset.id));
                return;
            }
            // 인라인 수정 취소
            const cancelBtn = e.target.closest('.tw-btn-edit-cancel');
            if (cancelBtn) {
                renderReviewTable();
                return;
            }
            // override 되돌리기
            const revertBtn = e.target.closest('.tw-btn-revert-final');
            if (revertBtn) {
                const id = normalizeId(revertBtn.dataset.id);
                const run = batchRun || restoreActiveBatchRun();
                if (run?.runId) {
                    const ok = await twConfirm({
                        title: '직접 수정 되돌리기',
                        message: `#${id} 직접 수정을 되돌리고 배치 결과로 복원하시겠습니까?`,
                        danger: true,
                    });
                    if (!ok) return;
                    clearReviewOverride(run.runId, id);
                    appendBatchLog(`#${id} 직접 수정 되돌림`, 'info');
                    renderReviewTable();
                }
                return;
            }
        });

        // v0.7.5: 검토 표 행 키보드 단축키 — ↑↓ 이동, E 편집, A 적용, C 복사
        $('.tw-review-table', el).addEventListener('keydown', async (e) => {
            const tag = (e.target.tagName || '').toUpperCase();
            // 입력 컨트롤에서는 단축키 가로채지 않음
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) return;
            if (e.ctrlKey || e.metaKey || e.altKey) return;

            const row = e.target.closest('.tw-review-row[data-row-id]');
            if (!row) return;
            const id = row.dataset.rowId;

            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                // v0.7.7 (#6): 청크 렌더 중이면 동기 flush로 인덱스 일관성 확보
                try { renderReviewTable._pendingFlush && renderReviewTable._pendingFlush(); } catch {}
                const rows = $$('.tw-review-row[data-row-id]', el);
                const idx = rows.indexOf(row);
                if (idx < 0) return;
                const nextIdx = e.key === 'ArrowDown' ? Math.min(rows.length - 1, idx + 1) : Math.max(0, idx - 1);
                const next = rows[nextIdx];
                if (next && next !== row) {
                    next.focus();
                    next.scrollIntoView({ block: 'nearest' });
                }
                return;
            }
            const k = e.key.toLowerCase();
            if (k === 'e') {
                e.preventDefault();
                openInlineFinalEditor(normalizeId(id));
                return;
            }
            if (k === 'a') {
                e.preventDefault();
                await applyBatchTranslationsByIds([Number(id)]);
                renderReviewTable();
                // 재렌더 후 같은 행에 포커스 복원
                const restored = $(`.tw-review-row[data-row-id="${CSS && CSS.escape ? CSS.escape(String(id)) : String(id)}"]`, el);
                if (restored) restored.focus();
                return;
            }
            if (k === 'c') {
                e.preventDefault();
                const text = getBatchFinalText(Number(id));
                if (!text) { toast(`#${id} 복사할 최종 후보가 없습니다.`, 'error'); return; }
                try {
                    await navigator.clipboard.writeText(text);
                    toast('최종 후보를 클립보드에 복사했습니다.', 'success');
                } catch {
                    toast('클립보드 복사에 실패했습니다.', 'error');
                }
                return;
            }
        });

        // v0.7.5: 행 어디든 클릭하면 키보드 포커스가 그 행으로 이동 (단축키 시작점 명확화)
        $('.tw-review-table', el).addEventListener('click', (e) => {
            const tag = (e.target.tagName || '').toUpperCase();
            if (tag === 'INPUT' || tag === 'BUTTON' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            const row = e.target.closest('.tw-review-row[data-row-id]');
            if (row && document.activeElement !== row) row.focus();
        });

        $('.tw-review-table', el).addEventListener('change', (e) => {
            if (!e.target.classList.contains('tw-review-select-all')) return;
            $$('.tw-review-select', el).forEach(input => {
                input.checked = e.target.checked;
            });
            const count = $$('.tw-review-select:checked', el).length;
            updateReviewApplyStatus(`${count}개 선택됨`);
        });

        $('.tw-review-table', el).addEventListener('change', (e) => {
            if (!e.target.classList.contains('tw-review-select')) return;
            const count = $$('.tw-review-select:checked', el).length;
            updateReviewApplyStatus(`${count}개 선택됨`);
        });
    }

    function updateReviewApplyStatus(message) {
        const el = $('.tw-review-apply-status', modalEl);
        if (el) el.textContent = message;
    }

    // 실패 ID 칩/토글 영역 갱신
    function refreshFailedChips() {
        if (!modalEl) return;
        const wrap = $('.tw-review-failed-chips', modalEl);
        const toggle = $('.tw-btn-review-failed-toggle', modalEl);
        if (!wrap || !toggle) return;
        const ids = reviewView.lastFailedIds || [];
        if (!ids.length) {
            wrap.classList.add('tw-hidden');
            toggle.classList.add('tw-hidden');
            toggle.classList.remove('tw-active');
            wrap.innerHTML = '';
            return;
        }
        wrap.classList.remove('tw-hidden');
        toggle.classList.remove('tw-hidden');
        toggle.textContent = `🔁 실패만 보기 (${ids.length})`;
        toggle.classList.toggle('tw-active', !!reviewView.showOnlyFailed);
        const preview = ids.slice(0, 12).map(id =>
            `<button type="button" class="tw-review-failed-chip" data-failed-id="${escapeHtml(String(id))}" title="#${escapeHtml(String(id))} 행으로 이동">#${escapeHtml(String(id))}</button>`
        ).join('');
        const more = ids.length > 12 ? `<span class="tw-muted" style="font-size:11px;">+${ids.length - 12}</span>` : '';
        wrap.innerHTML = preview + more;
    }

    // 특정 review row로 스크롤 + 짧은 하이라이트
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
            renderReviewTable();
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
    function summarizeValidationIssues(validation) {
        if (!validation) return [];
        const tokens = [];
        const c = validation.coverage;
        if (c && !c.ok) {
            if (c.missing?.length) tokens.push(`누락 ${c.missing.length}`);
            if (c.extra?.length) tokens.push(`추가 ${c.extra.length}`);
            if (c.duplicates?.length) tokens.push(`중복 ${c.duplicates.length}`);
        }
        // Phase 1+2 전용
        if (validation.invalidGroups?.length) {
            tokens.push(`그룹 스키마 ${validation.invalidGroups.length}`);
        }
        if (validation.groupsCount === 0) tokens.push('그룹 0');
        // Phase 3 / 4+5 공용
        if (validation.wrongGroups?.length) tokens.push(`그룹ID 불일치 ${validation.wrongGroups.length}`);
        if (validation.invalidTranslationType?.length) tokens.push(`번역타입 ${validation.invalidTranslationType.length}`);
        if (validation.emptyTranslations?.length) tokens.push(`빈 번역 ${validation.emptyTranslations.length}`);
        if (validation.missingPlaceholders?.length) tokens.push(`플레이스홀더 누락 ${validation.missingPlaceholders.length}`);
        // v0.7.19 (#4): extra placeholder 게이트 사유도 요약에 노출
        if (validation.extraPlaceholders?.length) tokens.push(`플레이스홀더 추가 ${validation.extraPlaceholders.length}`);
        if (validation.hanjaLike?.length) tokens.push(`한자 잔존 ${validation.hanjaLike.length}`);
        // v0.7.25 (#C4-P2-23): TB 누락도 요약 칩으로 노출 (warn-only — ok 제약 없음).
        if (validation.tbMissing?.length) tokens.push(`TB 누락 ${validation.tbMissing.length}`);
        // Phase 4+5 전용
        if (validation.missingTField?.length) tokens.push(`t 필드 ${validation.missingTField.length}`);
        if (validation.invalidTType?.length) tokens.push(`t 타입 ${validation.invalidTType.length}`);
        if (validation.invalidReasons?.length) tokens.push(`reason ${validation.invalidReasons.length}`);
        if (validation.emptyFinals?.length) tokens.push(`빈 최종 ${validation.emptyFinals.length}`);
        return tokens;
    }

    function formatPhaseValidation(validation) {
        if (!validation) return '대기';
        const c = validation.coverage;
        if (validation.ok) {
            return c ? `OK (${c.actualCount}/${c.expectedCount})` : 'OK';
        }
        const issues = summarizeValidationIssues(validation);
        const issueStr = issues.length ? ` — ${issues.join(', ')}` : '';
        const counts = c ? ` (${c.actualCount}/${c.expectedCount})` : '';
        return `주의 필요${counts}${issueStr}`;
    }

    // 배치 패널 카드용 요약 통계 — 순수 함수, run만 보고 집계
    // 반환 구조:
    //   { segments, phase3:{state,actual,expected}, phase45:{state,changed,kept,total},
    //     warns:{charLimit,order,tb,total}, applied:{count,drifted,unknown}, lastError }
    function buildBatchSummaryStats(run) {
        if (!run) return null;
        const segments = (run.segments || []).length;
        // phase3
        const p3v = run.phase3?.validation;
        const p3 = { state: 'pending', actual: 0, expected: 0 };
        if (p3v) {
            const cov = p3v.coverage || {};
            p3.actual = cov.actualCount || 0;
            p3.expected = cov.expectedCount || 0;
            p3.state = p3v.ok ? 'ok' : 'fail';
        }
        // phase45
        const p45v = run.phase45?.validation;
        const revisions = run.phase45?.parsed?.revisions || [];
        const changed = revisions.filter(r => r.t !== null && r.t !== undefined).length;
        const kept = revisions.length - changed;
        const p45 = {
            state: p45v ? (p45v.ok ? 'ok' : 'fail') : 'pending',
            changed, kept, total: revisions.length,
        };
        // warn-only (phase45 우선, 없으면 phase3 폴백)
        const warnSrc = (p45v?.warnings ? p45v : (run.phase3?.validation || {})).warnings || {};
        const warns = {
            charLimit: (warnSrc.charLimitOver || []).length,
            order: (warnSrc.placeholderOrderMismatch || []).length,
            tb: (warnSrc.tbTermsMissed || []).length,
        };
        warns.total = warns.charLimit + warns.order + warns.tb;
        return { segments, phase3: p3, phase45: p45, warns, lastError: run.lastError || null };
    }

    function renderBatchRun() {
        if (!modalEl) return;
        const run = batchRun || restoreActiveBatchRun();
        if (run && !batchRun) batchRun = run;

        const statusEl = $('.tw-batch-status', modalEl);
        const warningEl = $('.tw-batch-warning', modalEl);
        const segmentsEl = $('.tw-batch-segments', modalEl); // overlay body
        const segmentsBtn = $('.tw-btn-show-segments', modalEl);
        if (!statusEl || !warningEl || !segmentsEl) return;

        if (!run) {
            statusEl.textContent = '대기 중';
            warningEl.textContent = '';
            segmentsEl.innerHTML = '<span class="tw-muted">현재 페이지 수집을 먼저 실행하세요.</span>';
            if (segmentsBtn) {
                segmentsBtn.disabled = true;
                segmentsBtn.textContent = '📋 수집 세그먼트 보기';
            }
            renderBatchRunHeader(null);
            renderBatchPhaseStepper(null);
            renderBatchSummaryCards(null);
            renderBatchConfigRow(null);
            updateBatchButtons(null);
            renderBatchTimeline(null);
            renderLogOutput();
            renderReviewTable();
            return;
        }

        statusEl.textContent = BATCH_STATUS_LABELS[run.status] || run.status || '대기 중';

        renderBatchRunHeader(run);
        renderBatchPhaseStepper(run);
        renderBatchSummaryCards(run);
        renderBatchConfigRow(run);

        warningEl.textContent = run.storageStringId
            ? `주의: Phase 실행 결과는 storageStringId ${run.storageStringId}의 번역 칸에 저장됩니다. 테스트 후 수동 정리가 필요해요.`
            : '';

        const segCount = run.segments?.length || 0;
        if (segmentsBtn) {
            segmentsBtn.disabled = segCount === 0;
            segmentsBtn.textContent = segCount > 0
                ? `📋 수집 세그먼트 보기 (${segCount}개)`
                : '📋 수집 세그먼트 보기';
        }
        if (segCount) {
            const preview = run.segments.map(seg => {
                const text = String(seg.origin_string || '').replace(/\s+/g, ' ').slice(0, 200);
                return `<div><b>#${escapeHtml(seg.id)}</b> ${escapeHtml(text)}</div>`;
            }).join('');
            segmentsEl.innerHTML = preview;
        } else {
            segmentsEl.innerHTML = '<span class="tw-muted">현재 페이지 수집을 먼저 실행하세요.</span>';
        }

        updateBatchButtons(run);
        renderBatchTimeline(run);
        renderLogOutput();
        renderReviewTable();
    }

    // 사용 모델 미니 표시 (v0.7.48: 배치 활성 프롬프트 표시 제거 — Phase 슬롯 사용)
    function renderBatchConfigRow(run) {
        const el = $('.tw-batch-config-row', modalEl);
        if (!el) return;
        const model = (run && run.model) || (typeof getSelectedModel === 'function' ? getSelectedModel() : '');
        const items = [];
        if (model) items.push({ k: '모델', v: String(model) });
        if (run) {
            items.push({ k: '파일', v: `proj ${run.projectId || '?'} / file ${run.fileId || '?'} / lang ${run.languageId || '?'}` });
            if (run.page || run.pageSize) items.push({ k: '페이지', v: `${run.page || '?'} / ${run.pageSize || '?'}` });
        }
        if (!items.length) { el.innerHTML = ''; return; }
        el.innerHTML = items.map(it => `
            <span class="tw-batch-config-item" title="${escapeHtml(it.k)}: ${escapeHtml(it.v)}">
                <span class="tw-batch-config-key">${escapeHtml(it.k)}</span>
                <span class="tw-batch-config-val">${escapeHtml(it.v)}</span>
            </span>
        `).join('');
    }

    function openSegmentsOverlay() {
        if (!modalEl) return;
        const overlay = $('.tw-batch-segments-overlay', modalEl);
        if (overlay) overlay.classList.remove('tw-hidden');
    }
    function closeSegmentsOverlay() {
        if (!modalEl) return;
        const overlay = $('.tw-batch-segments-overlay', modalEl);
        if (overlay) overlay.classList.add('tw-hidden');
    }

    // 활성 run 헤더 카드
    function renderBatchRunHeader(run) {
        const el = $('.tw-batch-run-header', modalEl);
        const subtitleEl = $('.tw-batch-meta', modalEl);
        if (!el) return;
        if (!run) {
            el.classList.add('tw-hidden');
            el.innerHTML = '';
            if (subtitleEl) subtitleEl.classList.remove('tw-hidden');
            return;
        }
        el.classList.remove('tw-hidden');
        if (subtitleEl) subtitleEl.classList.add('tw-hidden'); // run 있으면 안내 문구 숨김
        const runIdShort = String(run.runId || '').slice(-12) || '?';
        const stamp = run.updatedAt ? String(run.updatedAt).slice(0, 19).replace('T', ' ') : '';
        const overrides = (function () {
            try {
                const all = loadReviewOverrides();
                return Object.keys(all[run.runId] || {}).length;
            } catch (_) { return 0; }
        })();
        // v0.7.16 (#4): 현재 URL의 page와 run.page가 다르면 경고 배지.
        // batchRunMatchesCurrentUrl이 page를 의도적으로 무시하므로 사용자에게 명시.
        let pageBadge = '';
        try {
            const cur = getUrlParams();
            const curPage = String(cur.page || '');
            const runPage = String(run.page || '');
            if (runPage && curPage && runPage !== curPage) {
                pageBadge = `<span class="tw-run-page-mismatch" title="이 run은 page=${escapeHtml(runPage)}에서 수집됨. 현재 URL은 page=${escapeHtml(curPage)}. 같은 file/lang이라 활성 run으로 유지되지만, 적용 대상 세그먼트가 다를 수 있습니다.">⚠ run page=${escapeHtml(runPage)} · 현재 page=${escapeHtml(curPage)}</span>`;
            }
        } catch (_) { /* URL parse 실패 — 배지 생략 */ }
        // v0.7.18 (#2): 백업에서 복원된 run은 segments가 없어 Phase 재실행 불가.
        //   사용자에게 "결과 보관용" 임을 시각적으로 명시.
        let restoredBadge = '';
        if (run.restoredFromBackup) {
            const ra = run.restoredAt ? String(run.restoredAt).slice(0, 19).replace('T', ' ') : '';
            restoredBadge = `<span class="tw-run-restored-badge" title="이 run은 IDB 백업에서 복원되었습니다 (${escapeHtml(ra)}). segments raw가 없어 Phase 재실행은 불가하며, 결과 검토/적용만 가능합니다.\n재실행이 필요하면 같은 file/lang에서 새로 수집을 시작하세요.">📦 백업 복원 · 재실행 불가</span>`;
        }
        // v0.7.24 (#C3-P0-4): currentStringId가 run.storageStringId와 다르면 경고 칩.
        //   Phase 결과가 항상 storageStringId 세그먼트의 번역 칸에 써지므로
        //   사용자가 "현재 세그먼트 = 쓰기 대상"으로 오해하는 걸 막는다.
        let storageBadge = '';
        try {
            const ssid = run.storageStringId ? String(run.storageStringId) : '';
            const csid = currentStringId ? String(currentStringId) : '';
            if (ssid && csid && normalizeId(ssid) !== normalizeId(csid)) {
                storageBadge = `<span class="tw-run-storage-mismatch" title="Phase 재실행 결과는 storageStringId=${escapeHtml(ssid)} 세그먼트의 번역 칸에 써집니다. 현재 보고 있는 세그먼트(${escapeHtml(csid)})가 아닙니다.">📝 쓰기 대상: ${escapeHtml(ssid)}</span>`;
            }
        } catch (_) { /* normalizeId 실패 — 배지 생략 */ }
        // v0.7.38 (#D12): Phase 1+2가 결정한 활성 카테고리 칩 (read-only).
        //   activeCategoryIds가 비어있으면 칩 자체를 숨김.
        let categoriesBadge = '';
        try {
            const ids = Array.isArray(run.activeCategoryIds) ? run.activeCategoryIds : [];
            if (ids.length) {
                const tooltip = ids.map(id => `[${id}] ${getCategoryName(id)}`).join('\n');
                const chips = ids.map(id => `#${id}`).join(' ');
                categoriesBadge = `<span class="tw-run-categories-badge" title="${escapeHtml(tooltip)}">활성 카테고리: ${escapeHtml(chips)}</span>`;
            }
        } catch (_) { /* 배지 생략 */ }
        el.innerHTML = `
            <div class="tw-batch-run-main">
                <span class="tw-batch-run-id" title="runId: ${escapeHtml(String(run.runId || ''))}${run.label ? `\n라벨: ${escapeHtml(String(run.label))}` : ''}">${escapeHtml(run.label || runIdShort)}</span>
                <span class="tw-batch-run-stamp">${escapeHtml(stamp)}</span>
            </div>
            <div class="tw-batch-run-meta-row">
                <span class="tw-batch-run-meta">project <b>${escapeHtml(String(run.projectId || '?'))}</b></span>
                <span class="tw-batch-run-meta">file <b>${escapeHtml(String(run.fileId || '?'))}</b></span>
                <span class="tw-batch-run-meta">lang <b>${escapeHtml(String(run.languageId || '?'))}</b></span>
                <span class="tw-batch-run-meta">override <b>${overrides}</b></span>
            </div>
            <div class="tw-batch-run-badges">
                ${pageBadge}
                ${restoredBadge}
                ${storageBadge}
                ${categoriesBadge}
            </div>
        `;
    }

    // Phase stepper — 단계별 상태 시각화
    function renderBatchPhaseStepper(run) {
        const el = $('.tw-batch-stepper', modalEl);
        if (!el) return;
        if (!run) { el.innerHTML = ''; return; }
        const busyStatus = run.status === 'collecting';
        const steps = [
            {
                key: 'collect', name: '수집',
                state: (run.segments && run.segments.length) ? 'done' : (busyStatus ? 'busy' : 'idle'),
                detail: run.segments?.length ? `${run.segments.length}개` : '',
            },
            {
                key: 'phase12', name: phaseKeyDisplayLabel('phase12'),
                state: phaseStateFor(run.phase12),
                detail: phaseStateDetail(run.phase12),
            },
            {
                key: 'phase3', name: phaseKeyDisplayLabel('phase3'),
                state: phaseStateFor(run.phase3),
                detail: phaseStateDetail(run.phase3),
            },
            {
                key: 'phase45', name: phaseKeyDisplayLabel('phase45'),
                state: phaseStateFor(run.phase45),
                detail: phaseStateDetail(run.phase45),
            },
        ];
        const ICON = { idle: '⭕', busy: '◐', done: '✅', warn: '⚠', fail: '❌' };
        // v0.7.0 G1-b 보강: fail/warn step 클릭 → 로그 탭 + phase 이름으로 필터
        const PHASE_LOG_QUERY = { collect: '수집', phase12: phaseKeyDisplayLabel('phase12'), phase3: phaseKeyDisplayLabel('phase3'), phase45: phaseKeyDisplayLabel('phase45') };
        // v0.7.1: 현재 실행 중인 phase는 busy 상태로 표시 (icon이 회전)
        const RUNNING_KEY_FOR_STATUS = {
            collecting: 'collect',
            phase12_running: 'phase12',
            phase3_running: 'phase3',
            phase45_running: 'phase45',
        };
        const runningKey = RUNNING_KEY_FOR_STATUS[run.status];
        el.innerHTML = steps.map(s => {
            // 현재 실행 중인 phase면 busy로 덮어쓰기 (단, 이미 done인 경우는 유지)
            if (runningKey === s.key && s.state !== 'done') {
                s.state = 'busy';
            }
            const cls = s.state === 'done' ? 'tw-step-done'
                : s.state === 'fail' ? 'tw-step-fail'
                : s.state === 'warn' ? 'tw-step-warn'
                : s.state === 'busy' ? 'tw-step-busy'
                : '';
            const actionable = (s.state === 'fail' || s.state === 'warn') && PHASE_LOG_QUERY[s.key];
            const dataAttr = actionable ? ` data-phase-key="${escapeHtml(s.key)}"` : '';
            const actionableCls = actionable ? ' tw-step-actionable' : '';
            const titleSuffix = actionable ? ' · 클릭 시 로그 탭에서 해당 phase 항목 필터' : '';
            const iconCls = s.state === 'busy' ? ' tw-batch-step-icon-spin' : '';
            return `<div class="tw-batch-step ${cls}${actionableCls}"${dataAttr} title="${escapeHtml(s.name)}: ${escapeHtml(s.state)}${titleSuffix}">
                <span class="tw-batch-step-icon${iconCls}">${ICON[s.state] || '⭕'}</span>
                <span class="tw-batch-step-name">${escapeHtml(s.name)}</span>
                ${s.detail ? `<span class="tw-batch-step-detail">${escapeHtml(s.detail)}</span>` : ''}
            </div>`;
        }).join('');
    }

    function phaseStateFor(phase) {
        if (!phase) return 'idle';
        if (phase.validation) return phase.validation.ok ? 'done' : 'fail';
        if (phase.parsed || phase.raw) return 'warn'; // 결과는 있는데 검증 미완
        return 'idle';
    }
    function phaseStateDetail(phase) {
        const c = phase?.validation?.coverage;
        if (!c) return '';
        const a = c.actualCount, e = c.expectedCount;
        if ((a == null) && (e == null)) return '';
        if (!a && !e) return ''; // 0/0은 숨김
        return `${a || 0}/${e || 0}`;
    }

    // 수집/검증 결과 카드 — 클릭 시 review 탭 필터 자동 적용
    function renderBatchSummaryCards(run) {
        const el = $('.tw-batch-summary-cards', modalEl);
        if (!el) return;
        if (!run) { el.innerHTML = ''; return; }
        const stats = buildBatchSummaryStats(run);
        if (!stats) { el.innerHTML = ''; return; }

        const cards = [];
        // 세그먼트 카드 (정보용, 클릭 비활성)
        cards.push({
            cls: 'tw-summary-info',
            label: '세그먼트',
            value: `${stats.segments}개`,
            sub: stats.segments ? '수집 OK' : '미수집',
        });
        // Phase 2
        if (stats.phase3.state !== 'pending') {
            const okCls = stats.phase3.state === 'ok' ? 'tw-summary-ok' : 'tw-summary-fail';
            cards.push({
                cls: okCls,
                label: phaseKeyDisplayLabel('phase3'),
                value: `${stats.phase3.actual}/${stats.phase3.expected}`,
                sub: stats.phase3.state === 'ok' ? '검증 통과' : '검증 실패',
            });
        }
        // Phase 3 — changed/kept 클릭 가능
        if (stats.phase45.state !== 'pending') {
            cards.push({
                cls: stats.phase45.state === 'ok' ? 'tw-summary-ok' : 'tw-summary-warn',
                label: `${phaseKeyDisplayLabel('phase45')} 변경`,
                value: `${stats.phase45.changed}`,
                sub: `유지 ${stats.phase45.kept} · 합 ${stats.phase45.total}`,
                clickFilter: 'edited',
            });
        }
        // Warn (있을 때만)
        if (stats.warns.total > 0) {
            const warnDetails = [];
            if (stats.warns.charLimit) warnDetails.push({ value: stats.warns.charLimit, label: '길이', filter: 'warn-charlimit' });
            if (stats.warns.order) warnDetails.push({ value: stats.warns.order, label: '순서', filter: 'warn-order' });
            if (stats.warns.tb) warnDetails.push({ value: stats.warns.tb, label: '용어', filter: 'warn-tb' });
            // 각 warn 종류별 카드
            for (const w of warnDetails) {
                cards.push({
                    cls: 'tw-summary-warn',
                    label: `Warn ${w.label}`,
                    value: `${w.value}`,
                    sub: '클릭 → 검토 필터',
                    clickFilter: w.filter,
                });
            }
        }
        // Applied / Drift
        const driftStats = computeAppliedStats(run);
        if (driftStats.count > 0) {
            cards.push({
                cls: driftStats.drifted > 0 ? 'tw-summary-warn' : 'tw-summary-ok',
                label: 'Applied',
                value: `${driftStats.count}`,
                sub: driftStats.drifted > 0
                    ? `drift ${driftStats.drifted} · 확인불가 ${driftStats.unknown}`
                    : `drift 0`,
                clickFilter: driftStats.drifted > 0 ? 'drifted' : 'applied',
            });
        }
        // 마지막 오류
        if (stats.lastError) {
            cards.push({
                cls: 'tw-summary-fail',
                label: '마지막 오류',
                value: '❌',
                sub: String(stats.lastError).slice(0, 80),
            });
        }
        el.innerHTML = cards.map(c => `
            <div class="tw-summary-card ${c.cls} ${c.clickFilter ? 'tw-summary-clickable' : ''}"
                 ${c.clickFilter ? `data-jump-filter="${escapeHtml(c.clickFilter)}"` : ''}
                 ${c.clickFilter ? `title="검토 탭으로 이동하고 필터 '${escapeHtml(c.clickFilter)}' 적용"` : ''}>
                <div class="tw-summary-label">${escapeHtml(c.label)}</div>
                <div class="tw-summary-value">${escapeHtml(c.value)}</div>
                ${c.sub ? `<div class="tw-summary-sub">${escapeHtml(c.sub)}</div>` : ''}
            </div>
        `).join('');
    }

    // 헬퍼: applied/drift 집계 (renderReviewTable의 로직 발췌, 카드용 경량 버전)
    function computeAppliedStats(run) {
        const out = { count: 0, drifted: 0, unknown: 0 };
        if (!run?.phase3?.parsed?.translations) return out;
        const segmentById = new Map((run.segments || []).map(seg => [normalizeId(seg.id), seg]));
        for (const tr of run.phase3.parsed.translations) {
            const id = normalizeId(tr.id);
            const a = getAppliedFromBatch(id);
            if (!a || (run.runId && a.runId && a.runId !== run.runId)) continue;
            out.count += 1;
            const ta = findTranslationTextareaForStringId(id);
            if (ta) {
                if (ta.value !== a.text) out.drifted += 1;
            } else {
                const seg = segmentById.get(id);
                const cur = seg?.active_result?.result;
                if (typeof cur === 'string') {
                    if (cur !== a.text) out.drifted += 1;
                } else {
                    out.unknown += 1;
                }
            }
        }
        return out;
    }

    // 카드 클릭 → review 탭으로 이동 + 필터 적용
    function onBatchSummaryCardClick(e) {
        const card = e.target.closest('.tw-summary-card.tw-summary-clickable');
        if (!card) return;
        const filter = card.getAttribute('data-jump-filter');
        if (!filter) return;
        // 비교 모드는 끄고 필터만 적용
        reviewView.compareMode = false;
        reviewView.compareRunId = null;
        reviewView.filter = filter;
        setMainTab('review');
        renderReviewTable();
    }

    function renderBatchTimeline(run) {
        if (!modalEl) return;
        const timelineEl = $('.tw-batch-timeline', modalEl);
        if (!timelineEl) return;

        if (!run) {
            timelineEl.innerHTML = `
<div class="tw-msg tw-msg-system tw-batch-event">
    <div class="tw-msg-content">현재 페이지 수집을 누르면 배치 작업 이벤트가 여기에 대화처럼 쌓입니다.</div>
</div>`;
            return;
        }

        const logs = run.logs || [];
        if (!logs.length) {
            timelineEl.innerHTML = `
<div class="tw-msg tw-msg-ai tw-batch-event tw-batch-event-info">
    <div class="tw-msg-role">배치 워크플로우</div>
    <div class="tw-msg-content">배치 세션이 준비되었습니다. 아래 프롬프트와 모델을 확인한 뒤 현재 페이지를 수집하세요.</div>
</div>`;
            return;
        }

        timelineEl.innerHTML = logs.map(log => {
            const type = ['success', 'warn', 'error'].includes(log.type) ? log.type : 'info';
            const time = log.at ? new Date(log.at).toLocaleTimeString('ko-KR', { hour12: false }) : '';
            const message = phaseDisplayText(log.message || '');
            return `
<div class="tw-msg tw-msg-ai tw-batch-event tw-batch-event-${type}">
    <div class="tw-msg-role">배치 이벤트${time ? ` · ${escapeHtml(time)}` : ''}</div>
    <div class="tw-msg-content">${escapeHtml(message)}</div>
</div>`;
        }).join('');
        timelineEl.scrollTop = timelineEl.scrollHeight;
    }

    function updateBatchButtons(run) {
        if (!modalEl) return;
        const busy = run ? isBatchBusy(run.status) : false;
        const collectBtn = $('.tw-btn-batch-collect', modalEl);
        const phase12Btn = $('.tw-btn-phase12', modalEl);
        const phase3Btn = $('.tw-btn-phase3', modalEl);
        const phase45Btn = $('.tw-btn-phase45', modalEl);
        const refetchBtn = $('.tw-btn-batch-refetch', modalEl);

        if (collectBtn) collectBtn.disabled = busy;
        if (phase12Btn) phase12Btn.disabled = busy || !run?.segments?.length;
        if (phase3Btn) phase3Btn.disabled = busy || !run?.phase12?.validation?.ok;
        if (phase45Btn) phase45Btn.disabled = busy || !run?.phase3?.validation?.ok;
        if (refetchBtn) refetchBtn.disabled = busy || !run?.storageStringId || !run?.lastExpectedPhase;
    }

    async function onBatchReset() {
        return withBatchLock('reset', async () => {
        const run = batchRun || restoreActiveBatchRun();
        if (run && isBatchBusy(run.status)) {
            toast(`실행 중인 batch run (${run.status})은 완료 후 초기화해주세요.`, 'error');
            return;
        }
        if (run) {
            const ok = await twConfirm({
                title: '배치 실행 기록 초기화',
                message: '현재 배치 실행 기록(JSON/로그/검증 상태)을 초기화할까요?\n\n이미 TMS 번역 칸에 저장된 storageStringId 결과는 삭제되지 않습니다.',
                danger: true,
            });
            if (!ok) return;
        }
        clearActiveBatchRun();
        toast('배치 실행 기록을 초기화했습니다.', 'success');
        }); // withBatchLock
    }

    function renderLogOutput() {
        if (!modalEl) return;
        const output = $('.tw-log-output', modalEl);
        if (!output) return;
        const run = batchRun || restoreActiveBatchRun();
        if (!run) {
            output.textContent = '아직 로그가 없습니다.';
            return;
        }

        // 레벨 필터/검색 적용
        const logLines = buildFilteredLogLines(run.logs, logView.level, logView.query);
        const jsonBlocks = [];
        if (run.lastError) jsonBlocks.push(`\n\n=== Last error ===\n${run.lastError}`);
        if (run.validations && Object.keys(run.validations).length) {
            jsonBlocks.push(`\n\n=== Validation object ===\n${JSON.stringify(run.validations, null, 2)}`);
        }
        if (run.phase12?.raw) jsonBlocks.push(`\n\n=== ${phaseKeyDisplayLabel('phase12')} raw ===\n${run.phase12.raw}`);
        if (run.phase3?.raw) jsonBlocks.push(`\n\n=== ${phaseKeyDisplayLabel('phase3')} raw ===\n${run.phase3.raw}`);
        if (run.phase45?.raw) jsonBlocks.push(`\n\n=== ${phaseKeyDisplayLabel('phase45')} raw ===\n${run.phase45.raw}`);
        // v0.7.42: verbose prompt log — 시간순으로 LLM에 전달한 prompt 본문(또는 redact 안내)을 dump.
        const promptLog = Array.isArray(run.promptLog) ? run.promptLog : [];
        if (promptLog.length) {
            const totalBytes = promptLog.reduce((s, e) => s + (typeof e.prompt === 'string' ? e.prompt.length : 0), 0);
            jsonBlocks.push(`\n\n=== Prompt log (${promptLog.length}건, 본문 합 ${totalBytes}자) ===`);
            for (const e of promptLog) {
                const t = e.at ? new Date(e.at).toLocaleTimeString('ko-KR', { hour12: false }) : '';
                const head = `--- ${phaseDisplayLabel(e.phase)} · ${t} · model=${e.model || '-'} · attemptId=${e.attemptId || '-'} · len=${e.promptLength ?? (e.prompt || '').length}`
                    + (Array.isArray(e.activeCategoryIds) && e.activeCategoryIds.length ? ` · cats=[${e.activeCategoryIds.join(',')}]` : '')
                    + (e.promptRedacted ? ' · [redacted]' : '')
                    + ' ---';
                jsonBlocks.push(`\n\n${head}\n${e.prompt || ''}`);
            }
        }
        const totalLogs = (run.logs || []).length;
        const filterTag = (logView.level !== 'all' || logView.query)
            ? `[필터: 레벨=${logView.level}${logView.query ? `, q="${logView.query}"` : ''} → ${logLines.length}/${totalLogs}건]\n\n`
            : '';
        const body = logLines.length ? logLines.join('\n') : (totalLogs ? '(필터 결과 없음)' : '아직 로그가 없습니다.');
        output.textContent = filterTag + body + jsonBlocks.join('');
    }

    async function onCopyLogOutput() {
        if (!modalEl) return;
        const output = $('.tw-log-output', modalEl);
        const text = output?.textContent || '';
        if (!text || text === '아직 로그가 없습니다.') {
            toast('복사할 로그가 없습니다.', 'info');
            return;
        }
        try {
            await navigator.clipboard.writeText(text);
            toast(`JSON/로그 전체 복사 완료 (${text.length.toLocaleString()}자)`, 'success');
        } catch (error) {
            derror('log copy 실패', error);
            toast('클립보드 복사 실패: ' + error.message, 'error');
        }
    }

    // 로그 레벨/검색/다운로드 핸들러
    function onLogLevelChange(e) { logView.level = (e.target.value || 'all').toLowerCase(); renderLogOutput(); }
    function onLogSearchInput(e) { logView.query = String(e.target.value || ''); renderLogOutput(); }
    function onDownloadLog() {
        const run = batchRun || restoreActiveBatchRun();
        if (!run) { toast('활성 batch run이 없어 다운로드할 로그가 없습니다.', 'info'); return; }
        const lines = buildFilteredLogLines(run.logs, logView.level, logView.query);
        if (!lines.length) { toast('필터 결과가 비어 있어 다운로드할 내용이 없습니다.', 'info'); return; }
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const tag = logView.level === 'all' ? 'all' : logView.level;
        downloadTextFile(`tms-${run.runId || 'run'}-log-${tag}-${stamp}.txt`, 'text/plain', lines.join('\n') + '\n');
        toast(`로그 ${lines.length}건 다운로드 시작`, 'success');
    }

    // v0.7.2: 비교 select를 제거하고 history 패널로 일원화—
    // refreshCompareSelect는 이제 컨트롤만(exit 버튼 / override 체크박스 / history 렌더) 갱신
    // v0.7.4: compare 종료/override 포함 컨트롤은 toolbar 외 상단 banner로 이동
    function refreshCompareSelect(currentRun) {
        if (!modalEl) return;
        const banner = $('.tw-compare-banner-bar', modalEl);
        if (banner) banner.classList.toggle('tw-hidden', !reviewView.compareMode);
        const ovrChk = $('.tw-review-compare-overrides', modalEl);
        if (ovrChk) ovrChk.checked = !!reviewView.compareIncludeOverrides;
        // v0.7.2: history 패널이 열려있으면 active/comparing 표시 갱신
        const panel = $('.tw-review-history-panel', modalEl);
        if (panel && !panel.classList.contains('tw-hidden')) renderHistoryPanel();
    }

    // v0.7.2: 비교 select 제거 후에도 남겨둔 프로그래마틱 입구—history 패널의 '비교' 버튼에서 호출
    function onCompareSelectChange(/* legacy */) { /* no-op (kept for backward refs) */ }

    function onExitCompareMode() {
        reviewView.compareMode = false;
        reviewView.compareRunId = null;
        renderReviewTable();
        renderHistoryPanel();
    }

    // 비교 표 렌더 — current vs prior run, 같은 project/file/language
    function renderCompareTable(currentRun, summaryEl, tableEl) {
        const runs = lsGet(LS_KEYS.BATCH_RUNS, {}) || {};
        const prior = runs[reviewView.compareRunId];
        if (!prior) {
            summaryEl.classList.remove('tw-review-summary-chips');
            summaryEl.textContent = '비교 대상 run을 찾을 수 없습니다 (삭제되었을 수 있음).';
            tableEl.innerHTML = '';
            return;
        }
        const rows = buildRunCompareRows(currentRun, prior, { includeOverrides: !!reviewView.compareIncludeOverrides });
        const changed = rows.filter(r => !r.sameFinal && !r.onlyInCurrent && !r.onlyInPrior).length;
        const onlyCurrent = rows.filter(r => r.onlyInCurrent).length;
        const onlyPrior = rows.filter(r => r.onlyInPrior).length;
        const overrideTag = reviewView.compareIncludeOverrides
            ? ` · ✏️ override 반영 (현재 ${rows.filter(r => r.currentOverride).length} / 직전 ${rows.filter(r => r.priorOverride).length})`
            : '';
        summaryEl.classList.remove('tw-review-summary-chips');
        summaryEl.textContent = `비교: 현재 run ${currentRun.runId} ↔ 직전 run ${prior.runId} · 총 ${rows.length}개 · 최종 변경 ${changed}개 · 현재만 ${onlyCurrent}개 · 직전만 ${onlyPrior}개${overrideTag}`;
        const head = `<div class="tw-compare-row tw-compare-head">
            <div class="tw-compare-cell">ID</div>
            <div class="tw-compare-cell">원문</div>
            <div class="tw-compare-cell">직전 final</div>
            <div class="tw-compare-cell">현재 final</div>
            <div class="tw-compare-cell">상태</div>
        </div>`;
        const body = rows.map(r => {
            let cls = 'tw-compare-row';
            let status, statusCls;
            if (r.onlyInCurrent) { cls += ' tw-compare-only'; status = '현재만'; statusCls = 'tw-compare-status-only'; }
            else if (r.onlyInPrior) { cls += ' tw-compare-only'; status = '직전만'; statusCls = 'tw-compare-status-only'; }
            else if (r.sameFinal) { status = '동일'; statusCls = 'tw-compare-status-same'; }
            else { cls += ' tw-compare-changed'; status = '변경'; statusCls = 'tw-compare-status-changed'; }
            const diffHtml = (!r.sameFinal && r.priorFinal && r.currentFinal)
                ? renderDiffHtml(diffWords(r.priorFinal, r.currentFinal))
                : escapeHtml(r.currentFinal || '');
            return `<div class="${cls}">
                <div class="tw-compare-cell">#${escapeHtml(r.id)}<div class="tw-muted" style="font-size:10px;margin-top:2px">${escapeHtml(r.gid || '')}</div></div>
                <div class="tw-compare-cell">${escapeHtml(r.src || '')}</div>
                <div class="tw-compare-cell">${escapeHtml(r.priorFinal || '')}</div>
                <div class="tw-compare-cell">${diffHtml}</div>
                <div class="tw-compare-cell"><span class="tw-compare-status ${statusCls}">${status}</span></div>
            </div>`;
        }).join('');
        tableEl.innerHTML = `<div class="tw-compare-banner">⚖ 비교 모드 — 직전 run의 ${reviewView.compareIncludeOverrides ? '실제 적용 결과 (override 포함)' : 'LLM 결과'}와 비교. 종료하려면 우측 상단 ↩ 버튼.</div>
            <div class="tw-compare-table">${head}${body}</div>`;
    }

    // 현재 run을 JSON / CSV로 다운로드
    function onExportRunJson() {
        const run = batchRun || restoreActiveBatchRun();
        if (!run) { toast('활성 batch run이 없어 내보낼 데이터가 없습니다.', 'info'); return; }
        const json = buildJsonExportFromRun(run, { includeRaw: false });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        downloadTextFile(`tms-${run.runId || 'run'}-${stamp}.json`, 'application/json', json);
        toast(`JSON 내보내기 완료 (${(json.length / 1024).toFixed(1)} KB)`, 'success');
        appendBatchLog('현재 run을 JSON으로 내보냄', 'info');
    }
    function onExportRunCsv() {
        const run = batchRun || restoreActiveBatchRun();
        if (!run) { toast('활성 batch run이 없어 내보낼 데이터가 없습니다.', 'info'); return; }
        const csv = buildCsvFromRun(run);
        const lineCount = csv.split('\r\n').length - 2; // header + trailing blank
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        // CSV는 Excel/Numbers 호환을 위해 BOM 부착
        downloadTextFile(`tms-${run.runId || 'run'}-${stamp}.csv`, 'text/csv', '\uFEFF' + csv);
        toast(`CSV 내보내기 완료 (${lineCount}행)`, 'success');
        appendBatchLog(`현재 run을 CSV로 내보냄 (${lineCount}행)`, 'info');
    }

    // override export/import
    function onExportOverrides() {
        const all = loadReviewOverrides() || {};
        const runIds = Object.keys(all);
        const itemCount = runIds.reduce((sum, rid) => sum + Object.keys(all[rid] || {}).length, 0);
        if (!itemCount) { toast('내보낼 직접 수정(override)이 없습니다.', 'info'); return; }
        const payload = {
            schema: 'tms_workflow_review_overrides',
            schemaVersion: 1,
            exportedAt: new Date().toISOString(),
            scriptVersion: (typeof GM_info !== 'undefined' && GM_info?.script?.version) || null,
            runCount: runIds.length,
            itemCount,
            overrides: all,
        };
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        downloadTextFile(`tms-overrides-${stamp}.json`, 'application/json', JSON.stringify(payload, null, 2));
        toast(`override 내보내기 완료 (run ${runIds.length}, 항목 ${itemCount})`, 'success');
    }
    function onImportOverridesFile(e) {
        const input = e.target;
        const file = input.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
            try {
                const text = String(reader.result || '');
                const parsed = JSON.parse(text);
                // v0.7.0 E1 보강: 다음 3가지 포맷 모두 허용
                //   1) wrapper: { schema, schemaVersion, overrides: {...} }   (v0.6.10 export)
                //   2) raw bucket: { [runId]: { [stringId]: { text, updatedAt } | string } }
                //      (사용자가 localStorage에서 직접 복사한 경우)
                //   3) wrapper에 schemaVersion이 다르면 사용자 확인 후 강행
                let incoming = null;
                let schemaVersion = null;
                if (parsed && typeof parsed === 'object' && parsed.overrides && typeof parsed.overrides === 'object') {
                    incoming = parsed.overrides;
                    schemaVersion = parsed.schemaVersion ?? null;
                } else if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    // raw bucket: 각 값이 객체이고 그 안의 값이 string 또는 {text} 면 OK
                    const sample = Object.values(parsed)[0];
                    if (sample && typeof sample === 'object' && !Array.isArray(sample)) {
                        incoming = parsed;
                    }
                }
                if (!incoming) {
                    toast('파일 형식이 올바르지 않습니다 (overrides 데이터 없음).', 'error');
                    return;
                }
                if (schemaVersion !== null && schemaVersion !== 1) {
                    const okSchema = await twConfirm({
                        title: '알려지지 않은 schemaVersion',
                        message: `이 파일의 schemaVersion=${schemaVersion} 은 알려진 형식이 아닙니다.\n\n그래도 가져오시겠습니까? (호환성은 보장되지 않음)`,
                        danger: true,
                    });
                    if (!okSchema) {
                        return;
                    }
                }
                const runIds = Object.keys(incoming);
                const incomingCount = runIds.reduce((s, rid) => s + Object.keys(incoming[rid] || {}).length, 0);
                if (!incomingCount) { toast('파일에 복원할 항목이 없습니다.', 'info'); return; }

                // 사전 충돌 분석 — 신규/변경/동일을 미리 카운트해서 confirm 메시지에 포함
                const current = loadReviewOverrides() || {};
                let added = 0;
                let changed = 0;
                let same = 0;
                for (const rid of runIds) {
                    const bucket = incoming[rid] || {};
                    const targetExisting = current[rid] || {};
                    for (const sid of Object.keys(bucket)) {
                        const v = bucket[sid];
                        const incomingText = typeof v === 'string'
                            ? v
                            : (v && typeof v === 'object' && typeof v.text === 'string' ? v.text : null);
                        if (incomingText === null) continue;
                        const existing = targetExisting[sid];
                        const existingText = typeof existing === 'string'
                            ? existing
                            : (existing && typeof existing === 'object' ? existing.text : null);
                        if (existing == null) added += 1;
                        else if (existingText === incomingText) same += 1;
                        else changed += 1;
                    }
                }
                const detail = `신규 ${added} · 변경 ${changed} · 동일 ${same}`;
                const okImport = await twConfirm({
                    title: 'override 가져오기',
                    message: `파일: run ${runIds.length}개 / 항목 ${incomingCount}개\n비교: ${detail}\n\n진행하면 변경된 항목은 파일 값으로 덮어쓰기 됩니다.`,
                    confirmLabel: '진행',
                    cancelLabel: '중단',
                });
                if (!okImport) {
                    return;
                }

                let appliedAdded = 0;
                let appliedChanged = 0;
                for (const rid of runIds) {
                    const bucket = incoming[rid] || {};
                    const target = current[rid] || (current[rid] = {});
                    for (const sid of Object.keys(bucket)) {
                        const v = bucket[sid];
                        const norm = typeof v === 'string'
                            ? { text: v, updatedAt: Date.now() }
                            : (v && typeof v === 'object' && typeof v.text === 'string'
                                ? { text: v.text, updatedAt: v.updatedAt || Date.now() }
                                : null);
                        if (!norm) continue;
                        const existing = target[sid];
                        const existingText = typeof existing === 'string'
                            ? existing
                            : (existing && typeof existing === 'object' ? existing.text : null);
                        if (existing == null) appliedAdded += 1;
                        else if (existingText !== norm.text) appliedChanged += 1;
                        target[sid] = norm;
                    }
                }
                saveReviewOverrides(current);
                toast(`override 가져오기 완료 — 신규 ${appliedAdded} / 덮어쓰기 ${appliedChanged} / 동일 ${same}`, 'success');
                appendBatchLog(`override 가져오기 (신규 ${appliedAdded}, 덮어쓰기 ${appliedChanged}, 동일 ${same}, schemaVersion=${schemaVersion ?? 'raw'})`, 'info');
                renderReviewTable();
            } catch (err) {
                derror('override import 실패:', err);
                toast('가져오기 실패: ' + err.message, 'error');
            } finally {
                input.value = '';
            }
        };
        reader.onerror = () => {
            toast('파일을 읽지 못했습니다.', 'error');
            input.value = '';
        };
        reader.readAsText(file);
    }

    // v0.7.0 G1-c: history 패널 — 이 파일의 과거 batch run을 나열하고
    // 활성 전환 / 삭제할 수 있게 함. compare-select와 달리 현재 활성 run도 포함.
    function onToggleHistory() {
        const panel = $('.tw-review-history-panel', modalEl);
        if (!panel) return;
        // v0.7.1: 토글을 먼저 적용한 뒤 렌더링해야 함.
        // (renderHistoryPanel은 panel이 hidden이면 early-return하므로 순서가 중요)
        panel.classList.toggle('tw-hidden');
        if (!panel.classList.contains('tw-hidden')) renderHistoryPanel();
    }
    function renderHistoryPanel() {
        const panel = $('.tw-review-history-panel', modalEl);
        if (!panel || panel.classList.contains('tw-hidden')) return;
        // v0.7.4: 동적 리스트는 .tw-history-list에만 쓰고 패널 헤더는 보존 (이벤트 핸들러 유지)
        const listEl = $('.tw-history-list', panel);
        if (!listEl) return;
        const runs = loadBatchRuns();
        const params = getUrlParams();
        const sameFile = Object.values(runs)
            .filter(r => r && r.runId &&
                String(r.projectId) === String(params.projectId || '') &&
                String(r.fileId) === String(params.fileId || '') &&
                String(r.languageId) === String(params.languageId || ''))
            .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
        if (!sameFile.length) {
            listEl.innerHTML = '<div class="tw-history-empty">이 파일에는 저장된 run 기록이 없습니다.</div>';
            return;
        }
        const activeId = getActiveBatchRunId();
        const compareId = reviewView.compareMode ? reviewView.compareRunId : null;
        const head = `<div class="tw-history-row tw-history-head">
    <div>업데이트</div><div>이름 / Run ID</div><div>상태</div><div>항목</div><div>동작</div>
</div>`;
        const body = sameFile.map(r => {
            const stamp = (r.updatedAt || r.createdAt || '').slice(0, 19).replace('T', ' ');
            const itemCount = r.phase3?.parsed?.translations?.length || 0;
            const statusLabel = (typeof BATCH_STATUS_LABELS === 'object' && BATCH_STATUS_LABELS[r.status]) || r.status || '-';
            const isActive = r.runId === activeId;
            const isComparing = compareId && r.runId === compareId;
            const displayName = r.label || r.runId;
            const badges = [];
            if (isActive) badges.push('<span class="tw-history-badge">현재</span>');
            if (isComparing) badges.push('<span class="tw-history-badge tw-history-badge-compare">비교 중</span>');
            // v0.7.2: 비교 버튼은 활성/현재 비교 중 row에서는 숨김
            const compareBtn = (!isActive && !isComparing)
                ? `<button class="tw-btn tw-btn-ghost tw-btn-history-compare" data-run-id="${escapeHtml(r.runId)}" title="이 run을 활성 run과 비교 (LLM 결과 drift)">↔ 비교</button>`
                : (isComparing ? `<button class="tw-btn tw-btn-ghost tw-btn-history-compare-exit" title="비교 종료">⨯ 비교 종료</button>` : '');
            const activateBtn = isActive
                ? ''
                : `<button class="tw-btn tw-btn-ghost tw-btn-history-activate" data-run-id="${escapeHtml(r.runId)}" title="이 run을 활성으로 전환 (이후 review/log/compare가 이 run 기준이 됨)">✓ 활성화</button>`;
            const renameBtn = `<button class="tw-btn tw-btn-ghost tw-btn-history-rename" data-run-id="${escapeHtml(r.runId)}" title="이 run에 라벨 지정 / 변경 (runId는 유지)">✏ 이름</button>`;
            const deleteBtn = `<button class="tw-btn tw-btn-ghost tw-btn-history-delete" data-run-id="${escapeHtml(r.runId)}" title="이 run 삭제 (override는 별도 키이므로 보존됨)">🗑 삭제</button>`;
            const rowCls = (isActive ? ' tw-history-active' : '') + (isComparing ? ' tw-history-comparing' : '');
            return `<div class="tw-history-row${rowCls}">
    <div title="${escapeHtml(r.createdAt || '')}">${escapeHtml(stamp || '-')}</div>
    <div class="tw-history-name">
        <span class="tw-history-name-text" title="${escapeHtml(displayName)}">${escapeHtml(displayName)}${badges.join('')}</span>
        ${r.label ? `<span class="tw-history-runid" title="${escapeHtml(r.runId)}">${escapeHtml(r.runId)}</span>` : ''}
    </div>
    <div class="tw-history-status" title="${escapeHtml(statusLabel)}">${escapeHtml(statusLabel)}</div>
    <div>${itemCount}</div>
    <div class="tw-history-actions">${activateBtn}${compareBtn}${renameBtn}${deleteBtn}</div>
</div>`;
        }).join('');
        listEl.innerHTML = head + body;
    }
    // v0.7.34 (#D8-P1-6): active 전환도 batch lock 안에서. 다른 탭에서 phase 실행 중인데
    //   여기서 active를 다른 run으로 바꾸면 phase 결과가 새 active run에 잘못 반영될 수 있다.
    function onActivateRun(runId) {
        return withBatchLock(`activate ${runId}`, async () => {
            if (!runId) return;
            const runs = loadBatchRuns();
            if (!runs[runId]) { toast('run을 찾을 수 없습니다.', 'error'); return; }
            // v0.7.2: 새로 활성화하는 run을 비교 대상으로 두면 안 되므로 자기 비교 충돌 시 비교 종료
            if (reviewView.compareMode && reviewView.compareRunId === runId) {
                reviewView.compareMode = false;
                reviewView.compareRunId = null;
            }
            setActiveBatchRunId(runId);
            syncBatchRunFromLs();
            renderBatchRun();
            renderHistoryPanel();
            toast(`run ${runId} 활성화`, 'success');
        });
    }
    // v0.7.34 (#D8-P1-6): 삭제도 batch lock 안에서. phase 실행 중인 run을 다른 탭에서 지우면
    //   storePhaseResult가 사라진 run에 쓰려다 race가 발생.
    async function onDeleteRun(runId) {
        return withBatchLock(`delete ${runId}`, async () => {
        if (!runId) return;
        const isActive = runId === getActiveBatchRunId();
        const msg = (isActive ? '⚠ 현재 활성 run을 삭제합니다.\n\n' : '')
            + `run을 삭제합니다.\n\n${runId}\n\n계속하시겠습니까?`;
        const ok = await twConfirm({ title: 'run 삭제', message: msg, danger: true });
        if (!ok) return;
        const runs = loadBatchRuns();
        delete runs[runId];
        saveBatchRuns(runs);
        // v0.7.8 (#4): dangling 정리 — 이 run을 importedFromRunId로 가진 SESSIONS 항목에서 nullify
        try {
            const danglingCount = nullifyDanglingImportedFromRunId(runId);
            if (danglingCount > 0) dverbose(`run ${runId} 삭제: dangling importedFromRunId ${danglingCount}건 nullify`);
        } catch (e) { dwarn('dangling importedFromRunId nullify 실패', e); }
        // v0.7.36 (#D10-P2): 삭제된 run으로 적용된 applied 기록도 같이 정리 (review staleness false alarm 방지).
        try {
            const appliedRemoved = clearAppliedFromBatchByRunId(runId);
            if (appliedRemoved > 0) dverbose(`run ${runId} 삭제: applied-from-batch ${appliedRemoved}건 정리`);
        } catch (e) { dwarn('applied-from-batch cleanup 실패', e); }
        if (isActive) {
            lsSet(LS_KEYS.ACTIVE_BATCH_RUN, null);
            batchRun = null;
            renderBatchRun();
        }
        // v0.7.2: 비교 대상이 삭제되면 비교 모드 종료
        if (reviewView.compareMode && reviewView.compareRunId === runId) {
            reviewView.compareMode = false;
            reviewView.compareRunId = null;
            renderBatchRun();
        }
        renderHistoryPanel();
        toast(`run ${runId} 삭제됨`, 'success');
        });
    }
    // v0.7.2: 라벨 변경 — runId는 유지하고 사용자 친화적 이름만 추가/수정
    function onRenameRun(runId) {
        if (!runId) return;
        const runs = loadBatchRuns();
        const run = runs[runId];
        if (!run) { toast('run을 찾을 수 없습니다.', 'error'); return; }
        const current = run.label || '';
        const next = prompt(`라벨 입력 (빈 값 + 확인 → 라벨 제거)\n\nrunId: ${runId}`, current);
        if (next === null) return; // cancel
        const trimmed = String(next || '').trim().slice(0, 80);
        if (trimmed) run.label = trimmed; else delete run.label;
        run.updatedAt = run.updatedAt || new Date().toISOString();
        runs[runId] = run;
        saveBatchRuns(runs);
        // 활성 run이면 메모리 사본도 동기화
        if (batchRun && batchRun.runId === runId) {
            if (trimmed) batchRun.label = trimmed; else delete batchRun.label;
            renderBatchRun();
        }
        renderHistoryPanel();
        toast(trimmed ? `라벨 변경: "${trimmed}"` : '라벨 제거됨', 'success');
    }
    // v0.7.2: history 패널의 '비교' 버튼 — 활성 run과 비교 모드 진입
    function onCompareWithRun(runId) {
        if (!runId) return;
        const activeId = getActiveBatchRunId();
        if (!activeId) { toast('활성 run이 없어 비교할 수 없습니다.', 'warn'); return; }
        if (runId === activeId) { toast('활성 run은 자신과 비교할 수 없습니다.', 'warn'); return; }
        const runs = loadBatchRuns();
        if (!runs[runId]) { toast('run을 찾을 수 없습니다.', 'error'); return; }
        reviewView.compareMode = true;
        reviewView.compareRunId = runId;
        renderReviewTable();
        renderHistoryPanel();
        toast(`${runs[runId].label || runId} 와 비교 시작`, 'info');
    }
    function getBatchFinalText(id) {
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.phase3?.parsed || !run.phase3.validation?.ok) return '';
        // 사용자 인라인 수정 override 우선
        const override = getReviewOverride(run.runId, id);
        if (typeof override === 'string') return override;
        const phase3 = (run.phase3.parsed.translations || []).find(item => normalizeId(item.id) === normalizeId(id));
        const revision = run.phase45?.validation?.ok
            ? (run.phase45?.parsed?.revisions || []).find(item => normalizeId(item.id) === normalizeId(id))
            : null;
        if (!phase3) return '';
        return revision && revision.t !== null ? String(revision.t || '') : String(phase3.t || '');
    }

    // 최종 후보 직접 수정 — v0.7.6 (#5) 부터는 인라인 textarea 대신 모달로 전환.
    //  - 좌측: 원문 / Phase3 / Phase4+5 (read-only)
    //  - 우측: 최종 후보 textarea (편집)
    // 단축키: Ctrl/Cmd+Enter 저장, Esc 취소
    function openInlineFinalEditor(stringId) {
        return openFinalEditModal(stringId);
    }

    function openFinalEditModal(stringId) {
        const id = normalizeId(stringId);
        if (!id) return;
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.runId) { toast('활성 batch run이 없어 편집할 수 없습니다.', 'error'); return; }
        // 동시에 두 개 띄우지 않음
        const existing = document.querySelector('.tw-final-edit-overlay');
        if (existing) existing.remove();

        const seg = (run.segments || []).find(s => normalizeId(s.id) === id);
        const phase3 = (run.phase3?.parsed?.translations || []).find(it => normalizeId(it.id) === id);
        const revision = run.phase45?.validation?.ok
            ? (run.phase45?.parsed?.revisions || []).find(it => normalizeId(it.id) === id)
            : null;
        const sourceText = String(seg?.origin_string || '');
        const phase3Text = String(phase3?.t || '');
        const phase45Text = revision && revision.t !== null ? String(revision.t || '') : '';
        const currentFinal = getBatchFinalText(id);
        const charLimit = Number(seg?.char_limit || 0) || 0;

        const overlay = document.createElement('div');
        overlay.className = 'tw-final-edit-overlay';
        overlay.innerHTML = `
<div class="tw-final-edit-dialog" role="dialog" aria-modal="true" aria-label="최종 후보 편집">
    <div class="tw-final-edit-header">
        <span class="tw-final-edit-title">✏ 최종 후보 편집 — #${escapeHtml(id)}${charLimit ? ` <span class="tw-final-edit-meta">(char_limit: ${charLimit})</span>` : ''}</span>
        <button type="button" class="tw-final-edit-close" title="닫기 (Esc)">✕</button>
    </div>
    <div class="tw-final-edit-body">
        <div class="tw-final-edit-col">
            <div class="tw-final-edit-section">
                <span class="tw-final-edit-section-label">원문 (source)</span>
                <div class="tw-final-edit-section-body${sourceText ? '' : ' tw-empty'}">${sourceText ? escapeHtml(sourceText) : '(없음)'}</div>
            </div>
            <div class="tw-final-edit-section">
                <span class="tw-final-edit-section-label">Phase 2 결과</span>
                <div class="tw-final-edit-section-body${phase3Text ? '' : ' tw-empty'}">${phase3Text ? escapeHtml(phase3Text) : '(없음)'}</div>
            </div>
            <div class="tw-final-edit-section">
                <span class="tw-final-edit-section-label">Phase 3 수정</span>
                <div class="tw-final-edit-section-body${phase45Text ? '' : ' tw-empty'}">${phase45Text ? escapeHtml(phase45Text) : '(수정 없음 / Phase4+5 미실행)'}</div>
            </div>
        </div>
        <div class="tw-final-edit-col">
            <div class="tw-final-edit-section" style="flex: 1 1 auto;">
                <span class="tw-final-edit-section-label">최종 후보 (편집)</span>
                <textarea class="tw-final-edit-textarea" data-id="${escapeHtml(id)}">${escapeHtml(currentFinal)}</textarea>
                <span class="tw-final-edit-meta tw-final-edit-counter">길이: ${currentFinal.length}자${charLimit ? ` / ${charLimit}` : ''}</span>
            </div>
        </div>
    </div>
    <div class="tw-final-edit-footer">
        <button type="button" class="tw-btn tw-btn-ghost tw-final-edit-cancel">취소</button>
        <button type="button" class="tw-btn tw-btn-primary tw-final-edit-save">💾 저장 (Ctrl+Enter)</button>
    </div>
</div>`;
        document.body.appendChild(overlay);

        const dialog = overlay.querySelector('.tw-final-edit-dialog');
        const ta = overlay.querySelector('.tw-final-edit-textarea');
        const counter = overlay.querySelector('.tw-final-edit-counter');
        const close = () => { overlay.remove(); };
        const updateCounter = () => {
            if (!counter || !ta) return;
            const len = ta.value.length;
            counter.textContent = `길이: ${len}자${charLimit ? ` / ${charLimit}` : ''}`;
            counter.style.color = (charLimit && len > charLimit) ? '#f87171' : '';
        };
        const save = () => {
            commitFinalEditModal(id, ta ? ta.value : '');
            close();
        };
        overlay.addEventListener('click', (ev) => { if (ev.target === overlay) close(); });
        overlay.querySelector('.tw-final-edit-close').addEventListener('click', close);
        overlay.querySelector('.tw-final-edit-cancel').addEventListener('click', close);
        overlay.querySelector('.tw-final-edit-save').addEventListener('click', save);
        if (ta) {
            ta.addEventListener('input', updateCounter);
            ta.addEventListener('keydown', (ev) => {
                if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); save(); }
                else if (ev.key === 'Escape') { ev.preventDefault(); close(); }
            });
            // 모달 외부에서도 Esc로 닫히도록
            dialog.addEventListener('keydown', (ev) => {
                if (ev.key === 'Escape') { ev.preventDefault(); close(); }
            });
            // 포커스 + 커서 끝
            setTimeout(() => {
                ta.focus();
                try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch {}
            }, 0);
        }
    }

    function commitFinalEditModal(stringId, newText) {
        const id = normalizeId(stringId);
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.runId) {
            toast('활성 batch run이 없어 저장할 수 없습니다.', 'error');
            return;
        }
        const text = String(newText == null ? '' : newText);
        const phase3 = (run.phase3?.parsed?.translations || []).find(it => normalizeId(it.id) === id);
        const revision = run.phase45?.validation?.ok
            ? (run.phase45?.parsed?.revisions || []).find(it => normalizeId(it.id) === id)
            : null;
        const original = revision && revision.t !== null ? String(revision.t || '') : String(phase3?.t || '');
        const override = getReviewOverride(run.runId, id);
        if (text === original) {
            if (override !== null) clearReviewOverride(run.runId, id);
            appendBatchLog(`#${id} 직접 수정이 원본과 같아 override 제거`, 'info');
        } else {
            setReviewOverride(run.runId, id, text);
            appendBatchLog(`#${id} 직접 수정 저장 (${text.length}자)`, 'success');
        }
        renderReviewTable();
    }

    // 구버전 호환 — 직접 호출되는 일은 없지만 export 등 외부 참조 안전망
    function _legacy_openInlineFinalEditor_INLINE(stringId) {
        if (!modalEl) return;
        const id = normalizeId(stringId);
        const wrap = modalEl.querySelector(`.tw-review-final-wrap[data-final-id="${CSS.escape(String(id))}"]`);
        if (!wrap) return;
        const current = getBatchFinalText(id);
        wrap.innerHTML = `
<div class="tw-review-final-edit">
    <textarea class="tw-review-final-textarea" data-id="${escapeHtml(id)}">${escapeHtml(current)}</textarea>
    <div class="tw-review-edit-buttons">
        <button class="tw-btn tw-btn-primary tw-btn-edit-save" data-id="${escapeHtml(id)}">저장</button>
        <button class="tw-btn tw-btn-ghost tw-btn-edit-cancel" data-id="${escapeHtml(id)}">취소</button>
    </div>
</div>`;
        const ta = wrap.querySelector('textarea');
        if (ta) {
            ta.focus();
            ta.setSelectionRange(ta.value.length, ta.value.length);
            // Ctrl/Cmd+Enter 저장, Esc 취소 단축키
            ta.addEventListener('keydown', (ev) => {
                if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
                    ev.preventDefault();
                    commitInlineFinalEditor(id);
                } else if (ev.key === 'Escape') {
                    ev.preventDefault();
                    renderReviewTable();
                }
            });
        }
    }

    function commitInlineFinalEditor(stringId) {
        if (!modalEl) return;
        const id = normalizeId(stringId);
        const ta = modalEl.querySelector(`.tw-review-final-textarea[data-id="${CSS.escape(String(id))}"]`);
        if (!ta) return;
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.runId) {
            toast('활성 batch run이 없어 저장할 수 없습니다.', 'error');
            return;
        }
        const newText = ta.value;
        // 배치 원본과 동일하면 override 제거 (의미 없는 빈 override 누적 방지)
        const override = getReviewOverride(run.runId, id);
        // 원본 텍스트 (override 무시 버전) 계산
        const phase3 = (run.phase3?.parsed?.translations || []).find(it => normalizeId(it.id) === id);
        const revision = run.phase45?.validation?.ok
            ? (run.phase45?.parsed?.revisions || []).find(it => normalizeId(it.id) === id)
            : null;
        const original = revision && revision.t !== null ? String(revision.t || '') : String(phase3?.t || '');
        if (newText === original) {
            if (override !== null) clearReviewOverride(run.runId, id);
            appendBatchLog(`#${id} 직접 수정이 원본과 같아 override 제거`, 'info');
        } else {
            setReviewOverride(run.runId, id, newText);
            appendBatchLog(`#${id} 직접 수정 저장 (${newText.length}자)`, 'success');
        }
        renderReviewTable();
    }

    function getReviewTranslationIds() {
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.phase3?.parsed || !run.phase3.validation?.ok) return [];
        return (run.phase3.parsed.translations || []).map(item => normalizeId(item.id));
    }

    function getSelectedReviewIds() {
        if (!modalEl) return [];
        return $$('.tw-review-select:checked', modalEl)
            .map(input => normalizeId(input.dataset.id))
            .filter(id => Number.isFinite(Number(id)));
    }

    // Phase 4+5에서 실제 수정이 일어났거나 직접 수정된 ID만 (no-op 유지는 제외)
    function getEditedReviewIds() {
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.phase3?.parsed || !run.phase3.validation?.ok) return [];
        const phase3Map = new Map((run.phase3.parsed.translations || []).map(it => [normalizeId(it.id), it]));
        const revisionMap = new Map(((run.phase45?.parsed?.revisions) || []).map(it => [normalizeId(it.id), it]));
        const ids = [];
        for (const [id, p3] of phase3Map) {
            if (typeof getReviewOverride(run.runId, id) === 'string') { ids.push(id); continue; }
            const rev = revisionMap.get(id);
            if (rev && typeof rev.t === 'string' && rev.t !== p3.t) ids.push(id);
        }
        return ids;
    }

    // 단어 단위 diff (Korean/CJK 안전 — 공백/문장부호 분할 LCS)
    function tokenizeForDiff(text) {
        return String(text || '').split(/(\s+|[.,!?…·\-\/()\[\]{}'"`~:;])/).filter(t => t.length > 0);
    }
    function diffWords(oldText, newText) {
        const a = tokenizeForDiff(oldText);
        const b = tokenizeForDiff(newText);
        const n = a.length, m = b.length;
        // LCS DP
        const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
        for (let i = n - 1; i >= 0; i -= 1) {
            for (let j = m - 1; j >= 0; j -= 1) {
                dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
            }
        }
        const ops = []; // {type:'eq'|'add'|'del', text}
        let i = 0, j = 0;
        while (i < n && j < m) {
            if (a[i] === b[j]) { ops.push({ type: 'eq', text: a[i] }); i += 1; j += 1; }
            else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push({ type: 'del', text: a[i] }); i += 1; }
            else { ops.push({ type: 'add', text: b[j] }); j += 1; }
        }
        while (i < n) { ops.push({ type: 'del', text: a[i] }); i += 1; }
        while (j < m) { ops.push({ type: 'add', text: b[j] }); j += 1; }
        // 인접한 같은 type 병합
        const merged = [];
        for (const op of ops) {
            const last = merged[merged.length - 1];
            if (last && last.type === op.type) last.text += op.text;
            else merged.push({ ...op });
        }
        return merged;
    }
    function renderDiffHtml(ops) {
        return ops.map(op => {
            if (op.type === 'eq') return escapeHtml(op.text);
            if (op.type === 'add') return `<span class="tw-diff-add">${escapeHtml(op.text)}</span>`;
            return `<span class="tw-diff-del">${escapeHtml(op.text)}</span>`;
        }).join('');
    }

    async function applyBatchFinalToTextarea(id) {
        const text = getBatchFinalText(id);
        if (!text) throw new Error(`#${id} 최종 후보가 없습니다.`);

        const item = findStringItemByStringId(id);
        if (!item) {
            throw new Error(`#${id} 세그먼트가 현재 화면 DOM에 없습니다. 해당 세그먼트가 보이도록 스크롤한 뒤 다시 시도하세요.`);
        }

        item.scrollIntoView({ block: 'center', behavior: 'smooth' });
        item.click();
        await sleep(120);

        const textarea = findTranslationTextareaForStringId(id);
        if (!textarea) {
            throw new Error(`#${id} 번역 textarea를 찾지 못했습니다. 세그먼트를 펼친 뒤 다시 시도하세요.`);
        }

        injectTextareaValue(textarea, text);
        // 적용 성공 기록 (drift 감지 용)
        try {
            const run = batchRun || restoreActiveBatchRun();
            if (run?.runId) {
                const phase = run.phase45?.validation?.ok ? 'phase45' : 'phase3';
                recordAppliedFromBatch(id, run.runId, phase, text);
            }
        } catch (err) {
            dwarn('applied-from-batch 기록 실패', err);
        }
        return { id, ok: true };
    }

    async function applyBatchTranslationsByIds(ids) {
        const uniqueIds = Array.from(new Set((ids || []).map(normalizeId)));
        if (!uniqueIds.length) {
            toast('입력할 세그먼트를 선택하세요.', 'error');
            updateReviewApplyStatus('선택된 항목이 없습니다.');
            return;
        }

        let success = 0;
        const failures = [];
        const total = uniqueIds.length;
        updateReviewApplyStatus(`${total}개 입력 시작...`);
        // 일괄 입력 시작 토스트 (1개일 때는 생략)
        if (total > 1) toast(`${total}개 일괄 입력을 시작합니다.`, 'info', 2500);

        for (let i = 0; i < uniqueIds.length; i += 1) {
            const id = uniqueIds[i];
            try {
                await applyBatchFinalToTextarea(id);
                success += 1;
                appendBatchLog(`#${id} textarea 입력 완료`, 'success');
            } catch (error) {
                failures.push({ id, message: error.message });
                appendBatchLog(`#${id} textarea 입력 실패: ${error.message}`, 'warn');
            }
            // 5개마다 또는 마지막에 진행 상태 갱신 (UI 업데이트 비용 절감)
            if ((i + 1) % 5 === 0 || i === uniqueIds.length - 1) {
                updateReviewApplyStatus(`진행 ${i + 1}/${total} · 성공 ${success} · 실패 ${failures.length}`);
            }
        }

        let message = failures.length
            ? `입력 완료 ${success}개, 실패 ${failures.length}개`
            : `입력 완료 ${success}개`;
        if (failures.length) {
            const previewIds = failures.slice(0, 5).map(f => `#${f.id}`).join(', ');
            const more = failures.length > 5 ? ` 외 ${failures.length - 5}개` : '';
            message += ` (실패: ${previewIds}${more})`;
        }
        updateReviewApplyStatus(message);
        toast(message, failures.length ? 'info' : 'success', 4500);
        // 실패 ID를 reviewView에 보존하고 칩 영역을 갱신
        reviewView.lastFailedIds = failures.map(f => normalizeId(f.id));
        if (!reviewView.lastFailedIds.length) reviewView.showOnlyFailed = false;
        // 입력 후 applied 배지/필터 갱신
        if (success > 0 || failures.length > 0) renderReviewTable();
    }

    // 고아 override 정리 클릭 핸들러
    async function onReviewOverrideGc() {
        const all = loadReviewOverrides();
        const totalRuns = Object.keys(all).length;
        const totalItems = Object.values(all).reduce((sum, b) => sum + Object.keys(b || {}).length, 0);
        if (!totalItems) { toast('정리할 직접 수정 데이터가 없습니다.', 'info'); return; }
        const knownRuns = lsGet(LS_KEYS.BATCH_RUNS, {}) || {};
        const activeRunId = lsGet(LS_KEYS.ACTIVE_BATCH_RUN, null);
        const orphanRunIds = Object.keys(all).filter(rid => !knownRuns[rid] && rid !== activeRunId);
        const orphanItems = orphanRunIds.reduce((sum, rid) => sum + Object.keys(all[rid] || {}).length, 0);

        let prunedActive = 0;
        if (activeRunId && all[activeRunId]) {
            const phase3Ids = new Set((knownRuns[activeRunId]?.phase3?.parsed?.translations || []).map(it => normalizeId(it.id)));
            if (phase3Ids.size) {
                for (const itemId of Object.keys(all[activeRunId])) {
                    if (!phase3Ids.has(normalizeId(itemId))) prunedActive += 1;
                }
            }
        }
        const removableItems = orphanItems + prunedActive;
        if (!removableItems) {
            toast(`정리할 고아 데이터가 없습니다. (전체 ${totalItems}개, run ${totalRuns}개 모두 활성/알려진 run 안에 있음)`, 'info', 3500);
            return;
        }
        const msg = `- 알려지지 않은 run: ${orphanRunIds.length}개 (항목 ${orphanItems}개)\n` +
            (prunedActive ? `- 활성 run 내 phase3에 없는 항목: ${prunedActive}개\n` : '') +
            `\n총 ${removableItems}개 항목을 삭제합니다. 진행하시겠습니까?`;
        const ok = await twConfirm({ title: '직접 수정 데이터 정리', message: msg, danger: true });
        if (!ok) return;
        const result = gcOrphanReviewOverrides();
        const after = loadReviewOverrides();
        const remaining = Object.values(after).reduce((sum, b) => sum + Object.keys(b || {}).length, 0);
        appendBatchLog(`override GC: run ${result.removedRunIds.length}개, 항목 ${result.totalItemsRemoved}개 삭제, 남음 ${remaining}개`, 'info');
        toast(`정리 완료 — ${result.totalItemsRemoved}개 삭제, 남음 ${remaining}개`, 'success', 3500);
        renderReviewTable();
    }

    // review 행 → chat 탭 점프 (단일 세그먼트 다듬기 모드)
    async function onChatRefineFromReview(stringId) {
        const id = normalizeId(stringId);
        const run = batchRun || restoreActiveBatchRun();
        if (!run) { toast('활성 배치 실행이 없습니다.', 'error'); return; }
        if (!getBatchFinalText(id)) { toast(`#${id} 적용 가능한 배치 결과가 없습니다.`, 'error'); return; }

        // 페이지 DOM에 없으면 조용히 중단 (P1: segmentWatcher가 currentStringId를 되돌려서 채팅이 틀어지는 혀난함 방지)
        const item = findStringItemByStringId(id);
        if (!item) {
            toast(`#${id} 세그먼트가 현재 페이지 DOM에 없습니다. 해당 세그먼트가 보이도록 스크롤/클릭한 뒤 다시 시도하세요.`, 'error', 4000);
            return;
        }
        item.scrollIntoView({ block: 'center', behavior: 'smooth' });
        item.click();
        await sleep(120);

        // 기존 chat 메시지가 있으면 덮어쓰기 confirm
        const existing = getSession(id);
        if (existing.messages && existing.messages.length > 0) {
            const ok = await twConfirm({
                title: '기존 chat 메시지 덮어쓰기',
                message: `#${id}에 이미 ${existing.messages.length}개의 chat 메시지가 있습니다.\n배치 결과로 새로 시드하면 기존 대화는 사라집니다. 계속하시겠습니까?`,
                danger: true,
            });
            if (!ok) return;
        }

        try {
            importBatchResultToChat(id, run);
        } catch (err) {
            toast(`시드 실패: ${err.message}`, 'error');
            return;
        }

        currentStringId = id;
        try { await loadSegmentInfo(id); } catch (err) { dwarn('loadSegmentInfo 실패', err); }
        setMainTab('chat');
        renderChatHistory();
        appendBatchLog(`#${id} chat 다듬기 모드로 시드됨`, 'info');
        toast(`#${id} chat 다듬기 모드로 전환됨`, 'success');
    }

    function renderReviewTable() {
        if (!modalEl) return;
        // 렌더 시작 시각 기록 (대량 run 감시용)
        renderReviewTable._t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        const summaryEl = $('.tw-review-summary', modalEl);
        const tableEl = $('.tw-review-table', modalEl);
        if (!summaryEl || !tableEl) return;
        const run = batchRun || restoreActiveBatchRun();

        // 비교 select 옵션 갱신 (run 변경/재렌더 시 동기화)
        refreshCompareSelect(run);
        // 일괄 입력 실패 ID 칩/토글 갱신
        refreshFailedChips();

        if (!run?.phase3?.parsed) {
            summaryEl.classList.remove('tw-review-summary-chips');
            summaryEl.textContent = '아직 Phase 2 결과가 없습니다.';
            tableEl.innerHTML = '';
            return;
        }
        if (!run.phase3.validation?.ok) {
            summaryEl.classList.remove('tw-review-summary-chips');
            summaryEl.textContent = 'Phase 2 검증이 실패해 결과 검토를 표시하지 않습니다. JSON/로그 탭에서 세부 오류를 확인하세요.';
            tableEl.innerHTML = '';
            return;
        }

        // 비교 모드 — 검토 표 자리에 비교 표를 렌더하고 종료
        if (reviewView.compareMode && reviewView.compareRunId) {
            renderCompareTable(run, summaryEl, tableEl);
            return;
        }

        const translations = run.phase3.parsed.translations || [];
        const usePhase45 = !!run.phase45?.validation?.ok;
        const revisions = usePhase45 ? (run.phase45?.parsed?.revisions || []) : [];
        const revisionById = new Map(revisions.map(item => [normalizeId(item.id), item]));
        const segmentById = new Map((run.segments || []).map(seg => [normalizeId(seg.id), seg]));
        const changedCount = revisions.filter(item => item.t !== null).length;

        // applied 기록 집계 (현 run에 속한 것만)
        let appliedCount = 0;
        let driftedCount = 0;
        let unknownCount = 0;
        for (const tr of translations) {
            const id = normalizeId(tr.id);
            const a = getAppliedFromBatch(id);
            if (!a || (run.runId && a.runId && a.runId !== run.runId)) continue;
            appliedCount += 1;
            const ta = findTranslationTextareaForStringId(id);
            if (ta) {
                if (ta.value !== a.text) driftedCount += 1;
            } else {
                const seg = segmentById.get(id);
                const cur = seg?.active_result?.result;
                if (typeof cur === 'string') {
                    if (cur !== a.text) driftedCount += 1;
                } else {
                    unknownCount += 1;
                }
            }
        }
        const appliedSummary = appliedCount
            ? `자동 적용 ${appliedCount}개 (수정 ${driftedCount}, 확인 불가 ${unknownCount})`
            : '자동 적용 없음';

        // 필터/정렬 컨트롤 동기화 + 분류 메타 사전 계산
        const filterSel = $('.tw-review-filter', modalEl);
        const sortSel = $('.tw-review-sort', modalEl);
        if (filterSel && filterSel.value !== reviewView.filter) filterSel.value = reviewView.filter;
        if (sortSel && sortSel.value !== reviewView.sort) sortSel.value = reviewView.sort;

        // phase45 validation에서 placeholder/hanja 분류 가져오기
        const phase45Validation = run.phase45?.validation || {};
        const missingPlaceholderIds = new Set((phase45Validation.missingPlaceholders || []).map(item => normalizeId(item.id)));
        const hanjaIds = new Set((phase45Validation.hanjaLike || []).map(id => normalizeId(id)));
        // warn-only 분류 (phase45 우선, 없으면 phase3로 폴백)
        const warnSource = (phase45Validation.warnings ? phase45Validation : (run.phase3?.validation || {})).warnings || {};
        const warnCharLimitIds = new Set((warnSource.charLimitOver || []).map(w => normalizeId(w.id)));
        const warnOrderIds = new Set((warnSource.placeholderOrderMismatch || []).map(w => normalizeId(w.id)));
        const warnTbIds = new Set((warnSource.tbTermsMissed || []).map(w => normalizeId(w.id)));

        const stateOrder = { override: 0, edit: 1, keep: 2, none: 3 };
        const descriptors = translations.map(item => {
            const id = normalizeId(item.id);
            const revision = revisionById.get(id);
            const isEffectiveKeep = revision && (revision.t === null || (typeof revision.t === 'string' && revision.t === item.t));
            const hasOverride = typeof getReviewOverride(run.runId, id) === 'string';
            let stateKey; // 'override' | 'edit' | 'keep' | 'none'
            if (hasOverride) stateKey = 'override';
            else if (revision && !isEffectiveKeep) stateKey = 'edit';
            else if (revision && isEffectiveKeep) stateKey = 'keep';
            else stateKey = 'none';
            const applied = getAppliedFromBatch(id);
            const appliedActive = !!(applied && (!run.runId || !applied.runId || applied.runId === run.runId));
            let appliedState = 'none';
            if (appliedActive) {
                const ta = findTranslationTextareaForStringId(id);
                if (ta) appliedState = ta.value === applied.text ? 'ok' : 'drifted';
                else {
                    const seg = segmentById.get(id);
                    const cur = seg?.active_result?.result;
                    appliedState = typeof cur === 'string' ? (cur === applied.text ? 'ok' : 'drifted') : 'unknown';
                }
            }
            return {
                id, item, revision, isEffectiveKeep, hasOverride, stateKey,
                appliedActive, appliedState,
                hasMissingPlaceholder: missingPlaceholderIds.has(id),
                hasHanja: hanjaIds.has(id),
                warnCharLimit: warnCharLimitIds.has(id),
                warnOrder: warnOrderIds.has(id),
                warnTb: warnTbIds.has(id),
            };
        });

        // 필터 적용
        const failedSet = reviewView.showOnlyFailed && reviewView.lastFailedIds.length
            ? new Set(reviewView.lastFailedIds.map(normalizeId))
            : null;
        const filtered = descriptors.filter(d => {
            if (failedSet && !failedSet.has(normalizeId(d.id))) return false;
            switch (reviewView.filter) {
                case 'edited': return d.stateKey === 'edit';
                case 'kept': return d.stateKey === 'keep' || d.stateKey === 'none';
                case 'overridden': return d.stateKey === 'override';
                case 'placeholder': return d.hasMissingPlaceholder;
                case 'hanja': return d.hasHanja;
                case 'applied': return d.appliedActive;
                case 'drifted': return d.appliedState === 'drifted';
                case 'warn-charlimit': return d.warnCharLimit;
                case 'warn-order': return d.warnOrder;
                case 'warn-tb': return d.warnTb;
                case 'all':
                default: return true;
            }
        });

        // 정렬 적용
        filtered.sort((a, b) => {
            if (reviewView.sort === 'group') {
                const cmp = String(a.item.gid || '').localeCompare(String(b.item.gid || ''));
                return cmp !== 0 ? cmp : a.id - b.id;
            }
            if (reviewView.sort === 'state') {
                const cmp = stateOrder[a.stateKey] - stateOrder[b.stateKey];
                return cmp !== 0 ? cmp : a.id - b.id;
            }
            return a.id - b.id;
        });

        const totalCount = descriptors.length;
        const shownCount = filtered.length;
        // v0.7.3: 요약을 챕으로 시각화 (색상별 등급: ok/edit/warn/info/fail/muted)
        const chips = [];
        chips.push(`<span class="tw-summary-chip tw-summary-chip-info" title="Phase 2 번역 총 개수"><span class="tw-summary-chip-label">번역</span> <b>${translations.length}</b></span>`);
        if (usePhase45) {
            const phase45Cls = changedCount > 0 ? 'tw-summary-chip-edit' : 'tw-summary-chip-ok';
            chips.push(`<span class="tw-summary-chip ${phase45Cls}" title="Phase 3 검수에서 수정된 개수"><span class="tw-summary-chip-label">Phase 3</span> <b>수정 ${changedCount}</b></span>`);
        } else {
            chips.push(`<span class="tw-summary-chip tw-summary-chip-muted" title="Phase 3 미적용 또는 검증 실패"><span class="tw-summary-chip-label">Phase 3</span> <b>—</b></span>`);
        }
        if (appliedCount) {
            const appliedCls = driftedCount > 0 ? 'tw-summary-chip-warn' : 'tw-summary-chip-ok';
            const driftSuffix = driftedCount > 0 ? ` <span class="tw-summary-chip-label">· 수정 ${driftedCount}</span>` : '';
            const unknownSuffix = unknownCount > 0 ? ` <span class="tw-summary-chip-label">· 확인불가 ${unknownCount}</span>` : '';
            chips.push(`<span class="tw-summary-chip ${appliedCls}" title="자동 적용된 항목 수 (drift는 이후 사용자 수정 수)"><span class="tw-summary-chip-label">자동 적용</span> <b>${appliedCount}</b>${driftSuffix}${unknownSuffix}</span>`);
        } else {
            chips.push(`<span class="tw-summary-chip tw-summary-chip-muted" title="이 run에서 자동 적용된 항목 없음"><span class="tw-summary-chip-label">자동 적용</span> <b>0</b></span>`);
        }
        const warnTotals = {
            charLimit: warnCharLimitIds.size,
            order: warnOrderIds.size,
            tb: warnTbIds.size,
        };
        const warnSum = warnTotals.charLimit + warnTotals.order + warnTotals.tb;
        if (warnSum > 0) {
            chips.push('<span class="tw-summary-divider"></span>');
            if (warnTotals.charLimit) chips.push(`<span class="tw-summary-chip tw-summary-chip-warn" title="길이 제한 초과"><span class="tw-summary-chip-label">⚠ 길이</span> <b>${warnTotals.charLimit}</b></span>`);
            if (warnTotals.order) chips.push(`<span class="tw-summary-chip tw-summary-chip-warn" title="placeholder 순서 불일치"><span class="tw-summary-chip-label">⚠ 순서</span> <b>${warnTotals.order}</b></span>`);
            if (warnTotals.tb) chips.push(`<span class="tw-summary-chip tw-summary-chip-warn" title="TB(용어집) 누락"><span class="tw-summary-chip-label">⚠ 용어</span> <b>${warnTotals.tb}</b></span>`);
        }
        if (reviewView.filter !== 'all') {
            chips.push('<span class="tw-summary-divider"></span>');
            chips.push(`<span class="tw-summary-chip tw-summary-chip-filter" title="현재 필터: ${escapeHtml(reviewView.filter)}"><span class="tw-summary-chip-label">필터</span> <b>${shownCount}/${totalCount}</b></span>`);
        }
        summaryEl.classList.add('tw-review-summary-chips');
        summaryEl.innerHTML = chips.join('');

        // v0.7.7 (#6): chunked render — 50행 청크 + requestIdleCallback. renderToken 으로 중단.
        const REVIEW_CHUNK_SIZE = 50;
        const buildRowHtml = (d) => {
            const item = d.item;
            const id = d.id;
            const seg = segmentById.get(id);
            const revision = d.revision;
            const finalText = getBatchFinalText(id);
            const isEffectiveKeep = d.isEffectiveKeep;
            const revisionText = revision && !isEffectiveKeep ? String(revision.t || '') : '';
            // flag chip (action 셀에서 분리, Phase 3 셀로 이동)
            let flagChipClass = 'tw-review-flag-chip';
            let flagChipText;
            if (revision) {
                if (isEffectiveKeep) { flagChipClass += ' tw-review-flag-keep'; flagChipText = '유지'; }
                else { flagChipClass += ' tw-review-flag-edit'; flagChipText = `수정: ${(revision.r || []).join(', ') || 'reason 없음'}`; }
            } else {
                flagChipText = 'Phase 2';
            }
            // override 적용 여부
            const hasOverride = d.hasOverride;
            const overrideChip = hasOverride
                ? `<span class="tw-review-flag-chip tw-review-flag-edit" title="사용자가 직접 수정한 최종 후보">✏️ 직접 수정</span>`
                : '';
            const workState = getSegmentWorkState(id);
            const chatBadge = workState.chat.hasSession
                ? `<span class="tw-review-chat-badge" title="채팅 세션 ${workState.chat.messageCount}개 메시지">💬</span>`
                : '';
            // applied-from-batch 배지
            let appliedBadge = '';
            if (d.appliedActive) {
                const applied = getAppliedFromBatch(id);
                const stateLabel = d.appliedState === 'drifted' ? ' — 이후 수정됨' : d.appliedState === 'unknown' ? ' — 현재 값 확인 불가 (DOM에 없음)' : '';
                const tip = `배치에서 자동 적용됨 (run ${applied.runId || '?'}, ${applied.phase})${stateLabel}`;
                const icon = d.appliedState === 'drifted' ? '🤖→✏️' : d.appliedState === 'unknown' ? '🤖❓' : '🤖';
                appliedBadge = ` <span class="tw-review-applied-badge" title="${escapeHtml(tip)}">${icon}</span>`;
            }
            // revisionText가 있으면 Phase 2 ↔ revision diff로 렌더
            const revisionHtml = revisionText
                ? `<div class="tw-review-text" title="Phase 2 대비 변경: 초록=추가, 빨강=삭제">${renderDiffHtml(diffWords(item.t || '', revisionText))}</div>`
                : '';
            // warn-only chip들 (final 셀에 부착)
            const warnChips = [];
            if (d.warnCharLimit) {
                const w = (warnSource.charLimitOver || []).find(x => normalizeId(x.id) === id);
                const tip = w ? `길이 ${w.length} / 한도 ${w.limit} (${w.source})` : '길이 초과';
                warnChips.push(`<span class="tw-review-warn-chip tw-review-warn-charlimit" title="${escapeHtml(tip)}">⚠ 길이</span>`);
            }
            if (d.warnOrder) {
                const w = (warnSource.placeholderOrderMismatch || []).find(x => normalizeId(x.id) === id);
                const tip = w ? `예상 순서: ${(w.expected || []).join(' → ')} / 실제: ${(w.actual || []).join(' → ')}` : 'placeholder 순서 다름';
                warnChips.push(`<span class="tw-review-warn-chip tw-review-warn-order" title="${escapeHtml(tip)}">⚠ 순서</span>`);
            }
            if (d.warnTb) {
                const w = (warnSource.tbTermsMissed || []).find(x => normalizeId(x.id) === id);
                const tip = w ? `누락된 용어: ${(w.terms || []).map(t => `${t.src}→${t.expected}`).join(', ')}` : 'TB 용어 누락';
                warnChips.push(`<span class="tw-review-warn-chip tw-review-warn-tb" title="${escapeHtml(tip)}">⚠ 용어</span>`);
            }
            const warnChipsHtml = warnChips.length ? `<div class="tw-review-warn-row">${warnChips.join('')}</div>` : '';
            return `
<div class="tw-review-row" data-row-id="${escapeHtml(id)}" data-has-override="${hasOverride ? '1' : '0'}" tabindex="0">
    <div class="tw-review-cell tw-review-check" data-label="선택"><input class="tw-review-select" type="checkbox" data-id="${escapeHtml(id)}"></div>
    <div class="tw-review-cell" data-label="ID">#${escapeHtml(id)}${chatBadge}${appliedBadge}</div>
    <div class="tw-review-cell" data-label="그룹">${escapeHtml(item.gid || '')}</div>
    <div class="tw-review-cell tw-review-source tw-review-text" data-label="원문">${escapeHtml(seg?.origin_string || '')}</div>
    <div class="tw-review-cell tw-review-text" data-label="Phase 2">${escapeHtml(item.t || '')}</div>
    <div class="tw-review-cell" data-label="Phase 3">${revisionHtml}<span class="${flagChipClass}">${escapeHtml(flagChipText)}</span></div>
    <div class="tw-review-cell" data-label="최종 후보"><div class="tw-review-final-wrap" data-final-id="${escapeHtml(id)}"><div class="tw-review-final-view tw-review-text">${escapeHtml(finalText)}</div>${overrideChip}${warnChipsHtml}</div></div>
    <div class="tw-review-cell tw-review-actions" data-label="동작"><button class="tw-btn tw-btn-primary tw-btn-apply-final" data-id="${escapeHtml(id)}" title="현재 textarea에 입력">입력</button><button class="tw-btn tw-btn-ghost tw-btn-edit-final" data-id="${escapeHtml(id)}" title="최종 후보를 직접 수정">✏️</button><button class="tw-btn tw-btn-ghost tw-btn-copy-final" data-id="${escapeHtml(id)}" title="최종 후보 복사">📋</button><button class="tw-btn tw-btn-ghost tw-btn-chat-refine" data-id="${escapeHtml(id)}" title="chat 탭에서 다듬기">💬</button>${hasOverride ? `<button class="tw-btn tw-btn-ghost tw-btn-revert-final" data-id="${escapeHtml(id)}" title="직접 수정 되돌리기">↺</button>` : ''}</div>
</div>`;
        };

        const headHtml = `
<div class="tw-review-row tw-review-head">
    <div><input class="tw-review-select-all" type="checkbox" title="전체 선택"></div><div>ID</div><div>그룹</div><div>원문</div><div>Phase 2</div><div>Phase 3</div><div>최종 후보</div><div>동작</div>
</div>`;

        // 첫 청크는 동기 렌더 (50행 또는 전체) — 이전 토큰의 비동기 청크를 무효화
        renderReviewTable._token = (renderReviewTable._token || 0) + 1;
        const myToken = renderReviewTable._token;
        const firstChunk = filtered.slice(0, REVIEW_CHUNK_SIZE).map(buildRowHtml).join('');
        tableEl.innerHTML = headHtml + firstChunk;

        // 남은 행은 청크 단위로 비동기 렌더
        if (filtered.length > REVIEW_CHUNK_SIZE) {
            let cursor = REVIEW_CHUNK_SIZE;
            const total = filtered.length;
            const renderNextChunk = (deadline) => {
                if (renderReviewTable._token !== myToken) return; // cancelled
                if (cursor >= total) {
                    renderReviewTable._pendingFlush = null;
                    return;
                }
                const end = Math.min(cursor + REVIEW_CHUNK_SIZE, total);
                const chunkHtml = filtered.slice(cursor, end).map(buildRowHtml).join('');
                tableEl.insertAdjacentHTML('beforeend', chunkHtml);
                cursor = end;
                if (cursor < total) {
                    scheduleNextChunk();
                } else {
                    renderReviewTable._pendingFlush = null;
                }
            };
            const scheduleNextChunk = () => {
                if (typeof requestIdleCallback === 'function') {
                    requestIdleCallback(renderNextChunk, { timeout: 200 });
                } else {
                    setTimeout(() => renderNextChunk({ timeRemaining: () => 0, didTimeout: true }), 0);
                }
            };
            // 동기 flush hook — 키보드 ↑↓ 점프 시 남은 행을 즉시 그려 인덱스 일관성 확보
            renderReviewTable._pendingFlush = () => {
                if (renderReviewTable._token !== myToken) return;
                if (cursor >= total) return;
                const restHtml = filtered.slice(cursor).map(buildRowHtml).join('');
                tableEl.insertAdjacentHTML('beforeend', restHtml);
                cursor = total;
                renderReviewTable._pendingFlush = null;
            };
            scheduleNextChunk();
        } else {
            renderReviewTable._pendingFlush = null;
        }

        updateReviewApplyStatus('입력은 textarea 값 주입까지만 수행합니다.');
        // 대용량 run 감시 (200+ 항목일 때 콘솔에 렌더 시간 기록)
        if (descriptors.length >= 200) {
            const dt = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - (renderReviewTable._t0 || 0);
            dverbose(`renderReviewTable: ${descriptors.length}개 행 / ${dt.toFixed(1)}ms (filtered=${filtered.length})`);
        }
    }

    async function onBatchCollect() {
        return withBatchLock('collect', async () => {
        // v0.7.29 (#D3-P1-3): 기존 실행 중 run을 메모리에서 갈아엎지 않도록 자체 방어.
        const existing = batchRun || restoreActiveBatchRun();
        if (existing && isBatchBusy(existing.status)) {
            toast(`이미 실행 중인 batch run이 있습니다 (${existing.status}). 완료 후 수집하세요.`, 'error');
            return;
        }
        batchRun = createBatchRunBase();
        try {
            setBatchStatus('collecting');
            appendBatchLog('현재 페이지 세그먼트 수집 시작');

            const { segments, meta } = await fetchCurrentPageSegments(batchRun);
            if (!segments.length) throw new Error('현재 페이지에서 세그먼트를 찾지 못했습니다.');

            const expectedIds = segments.map(seg => normalizeId(seg.id));
            const storageStringId = currentStringId && expectedIds.includes(normalizeId(currentStringId))
                ? normalizeId(currentStringId)
                : expectedIds[0];

            appendBatchLog(`세그먼트 ${segments.length}개 수집 (${meta.shape}, count=${meta.count ?? segments.length})`);
            const notesByStringId = await fetchBatchNotes(expectedIds);
            appendBatchLog(`备注 있는 세그먼트 ${Object.keys(notesByStringId).length}개 수집`);

            const storageSnapshot = await fetchSavedResultSnapshot(storageStringId);
            // v0.7.37 (#D11-P1): 수집 단계에서도 fail-closed로 baseline 오염 차단.
            //   fetchOk=false면 raw=''이 되어 initialStorageRaw가 빈 문자열로 고정 →
            //   이후 phase 실행에서 stale/false-positive 판단의 원인이 된다.
            if (!storageSnapshot.fetchOk) {
                throw new Error('storage cell snapshot 조회 실패 — segment id 불일치 또는 서버 오류. 페이지 새로고침 후 재시도하세요.');
            }
            const tbSummary = buildBatchTbSummary(segments);
            Object.assign(batchRun, {
                status: 'ready',
                segments,
                segmentMeta: meta,
                notesByStringId,
                storageStringId,
                initialStorageRaw: storageSnapshot.raw,
                tbSummary,
                phase12: null,
                phase3: null,
                phase45: null,
                validations: {},
                // v0.7.38 (#D12): 새 수집 = 새 분석 사이클. 이전 활성 카테고리 초기화.
                activeCategoryIds: [],
            });
            appendBatchLog(`파일 전체 TB 용어 ${tbSummary.length}개 준비`);
            if (storageSnapshot.raw) {
                appendBatchLog(`storageStringId 기존 결과 길이: ${storageSnapshot.raw.length}`, 'warn');
            }
            persistBatchRun(batchRun);
            renderBatchRun();
        } catch (error) {
            batchRun.status = 'failed';
            appendBatchLog(`수집 실패: ${error.message}`, 'error');
            persistBatchRun(batchRun);
            renderBatchRun();
            toast(error.message, 'error');
        }
        }); // withBatchLock
    }

    function getPreviousRawForPhase(run, phaseTag) {
        if (phaseTag === '1+2') return run.initialStorageRaw || '';
        if (phaseTag === '3') return run.phase12?.raw || '';
        if (phaseTag === '4+5') return run.phase3?.raw || '';
        return '';
    }

    function getRawForPhase(run, phaseTag) {
        if (phaseTag === '1+2') return run.phase12?.raw || '';
        if (phaseTag === '3') return run.phase3?.raw || '';
        if (phaseTag === '4+5') return run.phase45?.raw || '';
        return '';
    }

    function buildPromptForPhase(run, phaseTag, attemptId) {
        if (phaseTag === '1+2') return buildPhase12CompactPrompt(run, attemptId);
        if (phaseTag === '3') return buildPhase3CompactPrompt(run, attemptId);
        if (phaseTag === '4+5') return buildPhase45CompactPrompt(run, attemptId);
        throw new Error(`알 수 없는 Phase: ${phaseTag}`);
    }

    function validateParsedPhase(run, phaseTag, parsed) {
        if (phaseTag === '1+2') return validatePhase12Compact(parsed, run.segments);
        // v0.7.16 (#2): warn-only TB 검증에 run.tbSummary (API + visible 합본)를 우선 사용.
        // 수집 시점에 buildBatchTbSummary로 저장해 둔 전체 용어가 있으면 그걸 쓰고,
        // 비어 있으면(과거 run/마이그레이션) DOM의 visible terms로 폴백.
        // v0.7.31 (#D5-P1-15): 동일 source의 다중 target 보존 — Map<src, target[]>.
        //   이전엔 Map.set으로 last-write-wins라 같은 source의 두 번째 target만 검사 기준이 됐다.
        const tbTerms = new Map();
        function _addTb(src, dst) {
            if (!src || !dst) return;
            const arr = tbTerms.get(src);
            if (arr) {
                if (!arr.includes(dst)) arr.push(dst);
            } else {
                tbTerms.set(src, [dst]);
            }
        }
        if (Array.isArray(run.tbSummary) && run.tbSummary.length) {
            for (const t of run.tbSummary) _addTb(t?.source, t?.target);
        } else {
            try {
                for (const [s, d] of extractVisibleTbTerms()) _addTb(s, d);
            } catch (_) { /* DOM 미준비 — 빈 Map로 진행 */ }
        }
        const opts = { tbTerms };
        if (phaseTag === '3') return validatePhase3Compact(run.phase12.parsed, parsed, run.segments, opts);
        if (phaseTag === '4+5') return validatePhase45Compact(run.phase3.parsed, parsed, run.segments, opts);
        throw new Error(`알 수 없는 Phase: ${phaseTag}`);
    }

    function storePhaseResult(run, phaseTag, raw, parsed, validation) {
        const phaseResult = { raw, parsed, validation, updatedAt: new Date().toISOString() };
        // v0.7.27 (#D1-P0-1): downstream phase 결과 무효화.
        //   Phase 1+2 재실행 → phase3/phase45 stale, Phase 3 재실행 → phase45 stale.
        //   이전 코드는 상위 phase만 갈아끼우고 하위는 남겨둔 채로 renderReviewTable이
        //   `usePhase45 = !!run.phase45?.validation?.ok`로 옥은 phase45 revision을 final 후보로
        //   쓰는 정합성 버그가 있었다.
        if (phaseTag === '1+2') {
            run.phase12 = phaseResult;
            run.phase3 = null;
            run.phase45 = null;
            delete run.validations['3'];
            delete run.validations['4+5'];
            run.status = validation.ok ? 'phase12_ready' : 'failed';
            // v0.7.38 (#D12): Phase 1+2 성공 시점에 활성 카테고리 동기화.
            //   compact 스키마: 최상위 cats:[13,2] 또는 그룹별 cats가 합쳐진 형태.
            //   실패 시 또는 cats 누락 시 [0]만 남겨 공통 가이드는 유지.
            if (validation.ok) {
                const rawCats = Array.isArray(parsed?.cats) ? parsed.cats : [];
                run.activeCategoryIds = normalizeActiveCategoryIds(rawCats);
            } else {
                run.activeCategoryIds = normalizeActiveCategoryIds([]);
            }
        } else if (phaseTag === '3') {
            run.phase3 = phaseResult;
            run.phase45 = null;
            delete run.validations['4+5'];
            run.status = validation.ok ? 'phase3_ready' : 'failed';
        } else if (phaseTag === '4+5') {
            run.phase45 = phaseResult;
            run.status = validation.ok ? 'phase45_ready' : 'failed';
        }
        run.validations[phaseTag] = validation;
        if (validation.ok) run.lastError = null;
    }

    async function onRunBatchPhase(phaseTag) {
        return withBatchLock(`phase ${phaseTag}`, async () => {
        const run = ensureBatchRun();
        const phaseLabel = phaseDisplayLabel(phaseTag);
        // v0.7.20 (#A1): 진입 시 한 번 더 방어. UI 비활성화가 어긋났더라도
        //   동시 실행을 막아 storageStringId race를 차단.
        if (run && isBatchBusy(run.status)) {
            toast(`이미 실행 중입니다 (${run.status}). 완료 후 다시 시도하세요.`, 'error');
            return;
        }
        if (!run.segments?.length) {
            toast('먼저 현재 페이지를 수집하세요.', 'error');
            return;
        }
        if (phaseTag === '3' && !run.phase12?.validation?.ok) {
            toast('Phase 1 검증 통과 후 실행할 수 있습니다.', 'error');
            return;
        }
        if (phaseTag === '4+5' && !run.phase3?.validation?.ok) {
            toast('Phase 2 검증 통과 후 실행할 수 있습니다.', 'error');
            return;
        }

        // v0.7.28 (#D2-P1-4): storage cell 하드 덼어쓰기 보호.
        //   workflow JSON이 아닌 일반 번역이 들어있으면 (사람이 넣었을 가능성) 명시 수락 요구.
        //   v0.7.18 이하의 'warn' 로그만으로는 실수로 덼어쓰는 걸 완전 차단 못함.
        // v0.7.33 (#D7-P1-3): snapshot 조회 실패는 fail-closed.
        //   기존 catch는 dwarn만 하고 confirm을 생략한 채 진행해 사용자가
        //   storage cell 상태를 모르고 덮어쓸 수 있었다. fetchOk=false도
        //   동일하게 phase 실행 자체를 중단한다.
        try {
            const cellSnapshot = await fetchSavedResultSnapshot(run.storageStringId);
            if (!cellSnapshot.fetchOk) {
                appendBatchLog(`${phaseLabel} 실행 중단 — storage cell 조회 실패 (segment id 불일치 가능성). 페이지 새로고침 후 다시 시도하세요.`, 'error');
                toast(`storage cell 조회 실패로 ${phaseLabel} 실행 중단`, 'error', 5000);
                return;
            }
            const looksWorkflowJson = (() => {
                if (!cellSnapshot.raw) return true; // 비어있으면 OK
                try {
                    const p = parseWorkflowJson(cellSnapshot.raw);
                    return ['1+2', '3', '4+5'].includes(p?.phase);
                } catch { return false; }
            })();
            if (cellSnapshot.raw && !looksWorkflowJson) {
                const ok = await twConfirm({
                    title: 'storageStringId 기존 번역 덼어쓰기',
                    message: `#${run.storageStringId} 칸에 워크플로우 JSON이 아닌 기존 번역(${cellSnapshot.raw.length}자)이 있습니다.\n${phaseLabel} 실행 결과가 이 칸을 덼어씁니다.\n\n계속할까요?`,
                    danger: true,
                });
                if (!ok) {
                    appendBatchLog(`${phaseLabel} 실행 취소됨 — storage cell 덼어쓰기 거부`, 'info');
                    return;
                }
                appendBatchLog(`${phaseLabel}: storage cell 덼어쓰기 수락 (기존 내용 ${cellSnapshot.raw.length}자)`, 'warn');
            }
        } catch (e) {
            // v0.7.33 (#D7-P1-3): snapshot 조회 자체 실패도 fail-closed.
            appendBatchLog(`${phaseLabel} 실행 중단 — storage cell snapshot 조회 실패: ${e.message}`, 'error');
            toast(`storage cell 조회 실패로 ${phaseLabel} 실행 중단: ${e.message}`, 'error', 5000);
            return;
        }

        // override 보호 — phase 재실행은 최종 후보에 영향 줄 수 있음
        if ((phaseTag === '3' || phaseTag === '4+5') && run.runId) {
            const overrideCount = countReviewOverridesForRun(run.runId);
            if (overrideCount > 0) {
                const ok = await twConfirm({
                    title: `${phaseLabel} 재실행 — 직접 수정 보존`,
                    message: `이 run에 직접 수정한 최종 후보가 ${overrideCount}개 있습니다.\n` +
                        `${phaseLabel}을(를) 다시 실행하면 새 결과가 표시되지만 직접 수정값은 유지되어 우선 적용됩니다.\n\n` +
                        `계속하시겠습니까? (취소하면 실행이 중단됩니다)`,
                });
                if (!ok) {
                    appendBatchLog(`${phaseLabel} 재실행 취소됨 (직접 수정 ${overrideCount}개 유지)`, 'info');
                    return;
                }
                appendBatchLog(`${phaseLabel} 재실행 — 직접 수정 ${overrideCount}개는 유지됨`, 'warn');
            }
        }

        try {
            run.model = getSelectedModel() || run.model || MODELS[0];
            const statusMap = { '1+2': 'phase12_running', '3': 'phase3_running', '4+5': 'phase45_running' };
            run.status = statusMap[phaseTag];
            run.lastExpectedPhase = phaseTag;
            run.lastError = null;
            persistBatchRun(run);
            renderBatchRun();

            // v0.7.33 (#D7-P1-2): attempt_id 발급 — 매 실행마다 새 식별자를 prompt에 주입.
            //   응답 JSON의 attempt_id가 echo되지 않거나 다르면 stale로 처리.
            const attemptId = makeAttemptId();
            const prompt = buildPromptForPhase(run, phaseTag, attemptId);
            appendBatchLog(`${phaseLabel} 실행 시작, prompt length=${prompt.length}, attemptId=${attemptId}`);
            // v0.7.42: verbose prompt 로깅 ON일 때만 LLM에 전달한 prompt 본문을 run.promptLog 에 누적.
            //   용량 cap과 phase당 건수 cap은 _gcPromptLog 가 처리.
            try {
                if (loadVerbosePromptLogEnabled()) {
                    const activeIds = Array.isArray(run.activeCategoryIds) ? [...run.activeCategoryIds] : [];
                    appendPromptLog(run, {
                        at: new Date().toISOString(),
                        phase: phaseTag,
                        attemptId,
                        model: run.model || '',
                        promptLength: prompt.length,
                        prompt,
                        activeCategoryIds: activeIds,
                    });
                }
            } catch (e) { dwarn('promptLog 기록 실패', e); }

            // v0.7.28 (#D2-P0-2): stale result 오판 차단을 위해 실행 직전 storage cell의
            //   실제 raw를 snapshot으로 잡는다. 기존 in-memory `run.phase12?.raw` 기반은
            //   storage에 아직 남아있는 동일 phase의 과거 결과를 새 결과로 오인할 수 있었음.
            // v0.7.33 (#D7-P1-3): snapshot 조회 실패는 fail-closed.
            const beforeSnapshot = await fetchSavedResultSnapshot(run.storageStringId);
            if (!beforeSnapshot.fetchOk) {
                throw makeWorkflowError(`${phaseLabel} 실행 직전 storage cell snapshot 조회 실패 — segment id 불일치 가능성. 페이지 새로고침 후 재시도하세요.`, 'SNAPSHOT_FAIL');
            }
            const previousRaw = beforeSnapshot.raw;
            const taskId = await callPrefixPromptTran(run.projectId, run.storageStringId, prompt, run.model);
            appendBatchLog(`task 등록 완료: ${taskId}`);

            await pollTask(taskId, {
                maxAttempts: BATCH_MAX_POLL_ATTEMPTS,
                interval: BATCH_POLL_INTERVAL_MS,
                onProgress: (n, status, progress) => {
                    const tail = progress ? ` (${formatTaskProgress(progress)})` : '';
                    appendBatchLog(`${phaseLabel} 폴링 ${n}차: ${status}${tail}`);
                },
            });

            const { raw, parsed } = await waitForExpectedBatchResult(run, phaseTag, previousRaw, attemptId);
            const validation = validateParsedPhase(run, phaseTag, parsed);
            storePhaseResult(run, phaseTag, raw, parsed, validation);
            appendBatchLog(
                `${phaseLabel} 검증: ${formatPhaseValidation(validation)}`,
                validation.ok ? 'success' : 'warn'
            );
            persistBatchRun(run);
            renderBatchRun();
            if (validation.ok) toast(`${phaseLabel} 완료`, 'success');
        } catch (error) {
            const statusByCode = {
                STALE_RESULT: 'stale',
                BEDROCK_READ_TIMEOUT: 'bedrock_timeout',
                MODEL_ENDPOINT_ERROR: 'model_endpoint_error',
            };
            run.status = statusByCode[error.workflowCode] || 'failed';
            run.lastError = error.message;
            appendBatchLog(`${phaseLabel} 실패: ${error.message}`, 'error');
            persistBatchRun(run);
            renderBatchRun();
            toast(error.message, 'error', 5000);
        }
        }); // withBatchLock
    }

    // v0.7.34 (#D8-P1-6): refetch도 batch lock 안에서. phase 실행 / 다른 탭 refetch와 storage cell race 방지.
    async function onBatchRefetchResult() {
        return withBatchLock('refetch', async () => {
        const run = ensureBatchRun();
        if (!run.storageStringId || !run.lastExpectedPhase) {
            toast('다시 읽을 Phase 결과가 없습니다.', 'error');
            return;
        }

        try {
            appendBatchLog(`storageStringId ${run.storageStringId} 결과 다시 읽기 시작`);
            // v0.7.37 (#D11-P1): refetch도 D7과 동일하게 fail-closed.
            //   segment id 불일치/서버 오류로 seg=null이면 raw=''이되어
            //   stale 검사를 우회하고 staleCandidates 끌새 자리를 잡을 수 있다.
            const { raw, fetchOk } = await fetchSavedResultSnapshot(run.storageStringId);
            if (!fetchOk) {
                throw makeWorkflowError('storage cell snapshot 조회 실패 — segment id 불일치 또는 서버 오류. 페이지 새로고침 후 재시도하세요.', 'SNAPSHOT_FAIL');
            }
            const savedIssue = classifySavedResult(raw);
            if (savedIssue) {
                throw makeWorkflowError(savedIssue.message, savedIssue.type);
            }

            const parsed = parseWorkflowJson(raw, run.lastExpectedPhase);
            const staleCandidates = [
                getRawForPhase(run, run.lastExpectedPhase),
                run.initialStorageRaw || '',
            ].filter(Boolean);
            if (staleCandidates.some(staleRaw => raw === staleRaw)) {
                throw makeWorkflowError('저장본이 이미 알고 있는 같은 phase 결과와 동일합니다. 새 결과 반영 여부를 확인할 수 없어 stale로 처리합니다.', 'STALE_RESULT');
            }
            const validation = validateParsedPhase(run, run.lastExpectedPhase, parsed);
            storePhaseResult(run, run.lastExpectedPhase, raw, parsed, validation);
            appendBatchLog(
                `결과 다시 읽기 검증: ${formatPhaseValidation(validation)}`,
                validation.ok ? 'success' : 'warn'
            );
            persistBatchRun(run);
            renderBatchRun();
            toast('저장 결과를 다시 읽었습니다.', validation.ok ? 'success' : 'info');
        } catch (error) {
            const statusByCode = {
                STALE_RESULT: 'stale',
                BEDROCK_READ_TIMEOUT: 'bedrock_timeout',
                MODEL_ENDPOINT_ERROR: 'model_endpoint_error',
            };
            run.status = statusByCode[error.workflowCode] || 'failed';
            run.lastError = error.message;
            appendBatchLog(`결과 다시 읽기 실패: ${error.message}`, 'error');
            persistBatchRun(run);
            renderBatchRun();
            toast(error.message, 'error', 5000);
        }
        }); // withBatchLock
    }
