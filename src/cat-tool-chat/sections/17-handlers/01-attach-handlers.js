
    // ========================================================================
    // §17 이벤트 핸들러
    // ========================================================================
    function toggleLsFlag(button, {
        storageKey,
        datasetKey = 'flag',
        onText,
        offText,
        readValue,
        writeValue,
        applyState,
        afterToggle,
    }) {
        if (!button) return;

        const readCurrent = () => (
            typeof readValue === 'function'
                ? !!readValue()
                : lsGet(storageKey) === '1'
        );
        const renderState = (on) => {
            const enabled = !!on;
            button.dataset[datasetKey] = enabled ? '1' : '0';
            button.textContent = enabled ? onText : offText;
            button.setAttribute('aria-pressed', enabled ? 'true' : 'false');
            if (typeof applyState === 'function') applyState(enabled);
        };
        const persistState = (on) => {
            if (typeof writeValue === 'function') return writeValue(!!on);
            return lsSet(storageKey, on ? '1' : '0');
        };

        renderState(readCurrent());
        button.addEventListener('click', () => {
            const next = button.dataset[datasetKey] !== '1';
            persistState(next);
            renderState(next);
            if (typeof afterToggle === 'function') afterToggle(next);
        });
    }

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
            toggleLsFlag(compactBtn, {
                storageKey: LS_KEYS.COMPACT_MODE,
                datasetKey: 'compact',
                onText: '컴팩트 ON',
                offText: '컴팩트',
                applyState: (on) => {
                    batchPanel.classList.toggle('tw-compact', !!on);
                },
            });
        }
        // v0.7.42: prompt log 토글 (테스트/디버깅 전용)
        const promptLogBtn = $('.tw-btn-toggle-prompt-log', el);
        if (promptLogBtn) {
            toggleLsFlag(promptLogBtn, {
                storageKey: LS_KEYS.VERBOSE_PROMPT_LOG_ENABLED,
                datasetKey: 'promptLog',
                onText: '로그 ON',
                offText: '로그 OFF',
                readValue: loadVerbosePromptLogEnabled,
                writeValue: saveVerbosePromptLogEnabled,
                afterToggle: (next) => {
                    if (next) {
                        toast('프롬프트 로그 ON — 다음 Phase 실행부터 LLM 입력이 로그 탭에 기록됩니다. (LS 평문 저장, 테스트 후 OFF 권장)', 'info', 6000);
                    } else {
                        toast('프롬프트 로그 OFF — 기존 항목은 보존되며 새 Phase는 메타만 남깁니다.', 'info', 4000);
                    }
                    renderLogOutput();
                },
            });
        }
        $('.tw-btn-log-copy', el).addEventListener('click', onCopyLogOutput);
        $('.tw-btn-review-apply-selected', el).addEventListener('click', () => applyBatchAndRender(getSelectedReviewIds));
        $('.tw-btn-review-apply-all', el).addEventListener('click', () => applyBatchAndRender(getReviewTranslationIds));
        // 수정만 입력
        $('.tw-btn-review-apply-edited', el).addEventListener('click', () => applyBatchAndRender(getEditedReviewIds));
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
