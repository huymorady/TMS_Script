
    // ========================================================================
    // §21 단축키 등록 (Alt+Z) + 디버그 export
    // ========================================================================
    function notifyModalOpenFailure(label, err) {
        const msg = `${label}: ${err && err.message || err}`;
        toast(msg, 'error');
        try { logActivity('error', msg); } catch (_) {}
    }
    const HOTKEY_FOCUS_POLICIES = Object.freeze({
        A: '모달 내부 또는 일반 페이지 포커스에서는 Alt+Z를 허용한다.',
        B: '모달 밖 INPUT/contentEditable 포커스에서는 사용자의 입력을 보호하기 위해 차단한다.',
        C: '모달 밖 TEXTAREA 포커스는 TMS 번역 입력창으로 간주해 허용한다.',
    });
    function shouldHandleAltZForTarget(target) {
        const inOwnModal = !!(modalEl && target && target.nodeType && modalEl.contains(target));
        if (inOwnModal) return { ok: true, policy: 'A', reason: 'own-modal' };
        const tagName = String(target && target.tagName || '').toUpperCase();
        if (tagName === 'INPUT' || !!(target && target.isContentEditable)) {
            return { ok: false, policy: 'B', reason: 'input-or-contenteditable' };
        }
        if (tagName === 'TEXTAREA') {
            return { ok: true, policy: 'C', reason: 'textarea' };
        }
        return { ok: true, policy: 'A', reason: 'page' };
    }
    document.addEventListener('keydown', (e) => {
        // Alt+Z (Mac에선 Option+Z). e.code 기준으로 키보드 레이아웃 영향을 줄인다.
        const isAltZ = e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey &&
                       e.code === 'KeyZ';
        if (!isAltZ) return;

        const tgt = e.target;
        const hotkeyDecision = shouldHandleAltZForTarget(tgt);
        if (!hotkeyDecision.ok) {
            dverbose(`Alt+Z - 정책 ${hotkeyDecision.policy} 차단:`, hotkeyDecision.reason);
            return;
        }
        if (hotkeyDecision.policy === 'C') {
            dverbose('Alt+Z - 정책 C 허용:', hotkeyDecision.reason);
        }

        e.preventDefault();
        e.stopPropagation();

        dverbose('Alt+Z 감지 → 모달 토글 시도');
        try {
            if (modalEl && modalEl.style.display !== 'none' && !modalEl.classList.contains('tw-hidden')) {
                dverbose('모달 숨기기');
                hideModal();
            } else {
                dverbose('모달 열기 시도');
                showModal().catch(err => {
                    console.error('[TMS-WF] showModal 실패:', err);
                    notifyModalOpenFailure('TMS Workflow 모달 오픈 실패', err);
                });
            }
        } catch (err) {
            console.error('[TMS-WF] 에러:', err);
            notifyModalOpenFailure('TMS Workflow 에러', err);
        }
    }, true);

    // 진단용: window에 함수 노출
    // debug surface gate — localStorage.tms_workflow_debug_surface === 'on'일 때만
    //   getSegment / getCurrentStringId / getParams 등 상세 디버그 surface를 노출한다.
    //   open / close / version은 관리용으로 항상 남겨 둔다.
    {
        window.tmsWorkflow = {
            open: () => showModal(),
            close: () => hideModal(),
        };
        if (isDebugSurfaceEnabled({ warn: true })) {
            window.tmsWorkflow.getCurrentStringId = () => getCurrentStringId(true);
            window.tmsWorkflow.getParams = () => getUrlParams();
            window.tmsWorkflow.getSegment = async (id) => {
                const sid = id || getCurrentStringId();
                if (!sid) return null;
                return await fetchSegmentDetail(sid);
            };
        }
    }

    // node 테스트 환경에서만 내부 순수 함수를 노출 (브라우저에서는 영향 없음)
    if (typeof globalThis !== 'undefined' && globalThis.__TMS_TEST_HOOK__) {
        globalThis.__TMS_TEST_EXPORTS__ = {
            // validators
            validatePhase12Compact, validatePhase3Compact, validatePhase45Compact, computeTranslationWarnings,
            parseBatchPhaseOutput,
            extractPlaceholders, analyzeIdCoverage, normalizeId,
            classifyCoverageRepair, repairParsedPhaseExtraIds, repairParsedEscapedControlTokens,
            summarizeSavedResultShape, formatSavedResultShapeSummary, classifySavedResultShapeIssue,
            extractStringIdFromItem,
            collectPhase12CategoryIds,
            TOKEN_PATTERN_PARTS, buildTokenPattern, containsCjkIdeograph,
            listEscapedMarkupTags, listUrls, listNumberSequences,
            normalizeTbTermRow, extractVisibleTbTerms, extractBatchApiTerms, buildBatchTbSummary,
            normalizePromptTableCell, formatBatchTbSummary, formatBatchSegmentList,
            formatPhase12ResultTsv, formatPhase3ResultTsv,
            resolveFinalCandidate,
            // diff
            diffWords, tokenizeForDiff, renderDiffHtml,
            // override LS
            getReviewOverride, setReviewOverride, clearReviewOverride,
            loadReviewOverrides, saveReviewOverrides, countReviewOverridesForRun,
            gcOrphanReviewOverrides, normalizeReviewOverrideEntry,
            buildReviewOverrideGcIndex, normalizeActiveRunIdForKnownRuns,
            // applied-from-batch
            recordAppliedFromBatch, getAppliedFromBatch,
            normalizeAppliedFromBatchRecord, getAppliedFromBatchTextState,
            pruneAppliedFromBatchOrphans,
            // export/compare/log 헬퍼
            findPriorRunsForCurrent, buildRunCompareRows,
            buildCsvFromRun, buildJsonExportFromRun,
            buildFilteredLogLines,
            // API helpers
            fetchActiveResultSnapshot, formatTaskFailureTraceback,
            normalizeBatchNotesChunkSize, isRetryableBatchNotesError, mergeBatchNotes,
            // 배치 패널 카드 통계
            buildBatchSummaryStats, computeAppliedStats,
            buildBatchValidationDiagnostics, formatBatchValidationDiagnosticReport,
            buildBatchValidationDiagnosticsForRun,
            // IDB backup helpers
            openBackupDb, buildBackupSnapshot, _stripRunForBackup,
            // storage/maintenance helpers
            getWorkspaceStats, runModalOpenMaintenance,
            // misc
            escapeHtml, LS_KEYS,
            getDebugSurfaceSetting, isDebugSurfaceEnabled,
            pruneCorruptedStorageQuarantine, parseCorruptedStorageTimestamp, copyActivityMeta,
            normalizeStorageTuning, loadStorageTuning, saveStorageTuning,
            resetStorageTuning, getStorageTuningValue, getBatchRunRetentionPolicy,
            normalizeBatchPhasePromptConfig, loadBatchPhasePromptConfig, saveBatchPhasePromptConfig,
            migrateBatchPhasePromptConfigStorage, getBatchPhaseFrame, getBatchPhasePromptDefault,
            createCategorySnapshotMeta, normalizeActiveCategoryIdsWithMeta,
            HOTKEY_FOCUS_POLICIES, shouldHandleAltZForTarget,
        };
    }

    console.log('%c[TMS Workflow v' + SCRIPT_VERSION + '] 로드됨. Alt+Z로 모달 오픈 · 워크스페이스 탭에 📜 Activity / 🚨 위험 영역 카드 포함', 'background:#4ade80;color:#000;padding:2px 6px;border-radius:3px;font-weight:600');
    console.log('%c[TMS Workflow] 진단: window.tmsWorkflow.open() / window.tmsLog("verbose") · window.tmsActivity는 localStorage.tms_workflow_debug_surface=on 시 노출', 'color:#888');
    // 활성 인스턴스가 정확히 어떤 버전인지 확인할 수 있도록 window 노출
    try { window.tmsWorkflow = window.tmsWorkflow || {}; window.tmsWorkflow.version = SCRIPT_VERSION; } catch (_) {}
