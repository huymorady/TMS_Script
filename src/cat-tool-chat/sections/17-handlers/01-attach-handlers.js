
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

        attachReviewTableHandlers(el);
    }
