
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
