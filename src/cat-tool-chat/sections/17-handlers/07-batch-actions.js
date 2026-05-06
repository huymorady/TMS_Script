
    function invalidateReviewTablePendingChunks() {
        renderReviewTable._token = (renderReviewTable._token || 0) + 1;
        renderReviewTable._pendingFlush = null;
        return renderReviewTable._token;
    }

    function renderReviewTable() {
        const myToken = invalidateReviewTablePendingChunks();
        if (!modalEl) return;
        reviewView.needsRender = false;
        reviewView.hasRendered = true;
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

        if (!run?.phase2?.parsed) {
            summaryEl.classList.remove('tw-review-summary-chips');
            summaryEl.textContent = '아직 Phase 2 결과가 없습니다.';
            tableEl.innerHTML = '';
            return;
        }
        if (!run.phase2.validation?.ok) {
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

        const translations = run.phase2.parsed.translations || [];
        const usePhase3 = !!run.phase3?.validation?.ok;
        const revisions = usePhase3 ? (run.phase3?.parsed?.revisions || []) : [];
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
                if (getAppliedFromBatchTextState(a, ta.value) === 'drifted') driftedCount += 1;
            } else {
                const seg = segmentById.get(id);
                const cur = seg?.active_result?.result;
                if (typeof cur === 'string') {
                    if (getAppliedFromBatchTextState(a, cur) === 'drifted') driftedCount += 1;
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

        // Phase3 validation에서 placeholder/hanja 분류 가져오기
        const Phase3Validation = run.phase3?.validation || {};
        const missingPlaceholderIds = new Set((Phase3Validation.missingPlaceholders || []).map(item => normalizeId(item.id)));
        const hanjaIds = new Set((Phase3Validation.hanjaLike || []).map(id => normalizeId(id)));
        // warn-only 분류 (유효한 Phase3만 우선, 실패한 Phase3면 실제 렌더 기준인 Phase2로 폴백)
        const warnSource = (usePhase3 && Phase3Validation.warnings ? Phase3Validation : (run.phase2?.validation || {})).warnings || {};
        const warnCharLimitIds = new Set((warnSource.charLimitOver || []).map(w => normalizeId(w.id)));
        const warnOrderIds = new Set((warnSource.placeholderOrderMismatch || []).map(w => normalizeId(w.id)));
        const warnTbIds = new Set((warnSource.tbTermsMissed || []).map(w => normalizeId(w.id)));
        const warnPreserveIds = collectPreservationWarningIds(warnSource);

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
                if (ta) appliedState = getAppliedFromBatchTextState(applied, ta.value);
                else {
                    const seg = segmentById.get(id);
                    const cur = seg?.active_result?.result;
                    appliedState = typeof cur === 'string' ? getAppliedFromBatchTextState(applied, cur) : 'unknown';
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
                warnPreserve: warnPreserveIds.has(id),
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
                case 'warn-preserve': return d.warnPreserve;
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
        // 요약은 칩으로 시각화해 번역/수정/경고/적용 상태를 같은 줄에서 비교한다.
        const chips = [];
        chips.push(`<span class="tw-summary-chip tw-summary-chip-info" title="Phase 2 번역 총 개수"><span class="tw-summary-chip-label">번역</span> <b>${translations.length}</b></span>`);
        if (usePhase3) {
            const Phase3Cls = changedCount > 0 ? 'tw-summary-chip-edit' : 'tw-summary-chip-ok';
            chips.push(`<span class="tw-summary-chip ${Phase3Cls}" title="Phase 3 검수에서 수정된 개수"><span class="tw-summary-chip-label">Phase 3</span> <b>수정 ${changedCount}</b></span>`);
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
            preserve: warnPreserveIds.size,
        };
        const warnSum = warnTotals.charLimit + warnTotals.order + warnTotals.tb + warnTotals.preserve;
        if (warnSum > 0) {
            chips.push('<span class="tw-summary-divider"></span>');
            if (warnTotals.charLimit) chips.push(`<span class="tw-summary-chip tw-summary-chip-warn" title="길이 제한 초과"><span class="tw-summary-chip-label">⚠ 길이</span> <b>${warnTotals.charLimit}</b></span>`);
            if (warnTotals.order) chips.push(`<span class="tw-summary-chip tw-summary-chip-warn" title="placeholder 순서 불일치"><span class="tw-summary-chip-label">⚠ 순서</span> <b>${warnTotals.order}</b></span>`);
            if (warnTotals.tb) chips.push(`<span class="tw-summary-chip tw-summary-chip-warn" title="TB(용어집) 누락"><span class="tw-summary-chip-label">⚠ 용어</span> <b>${warnTotals.tb}</b></span>`);
            if (warnTotals.preserve) chips.push(`<span class="tw-summary-chip tw-summary-chip-warn" title="escaped tag, URL, 숫자 보존 차이"><span class="tw-summary-chip-label">⚠ 보존</span> <b>${warnTotals.preserve}</b></span>`);
        }
        if (reviewView.filter !== 'all') {
            chips.push('<span class="tw-summary-divider"></span>');
            chips.push(`<span class="tw-summary-chip tw-summary-chip-filter" title="현재 필터: ${escapeHtml(reviewView.filter)}"><span class="tw-summary-chip-label">필터</span> <b>${shownCount}/${totalCount}</b></span>`);
        }
        summaryEl.classList.add('tw-review-summary-chips');
        summaryEl.innerHTML = chips.join('');

        // chunked render: 50행 청크와 requestIdleCallback으로 긴 review table 렌더를 끊어 처리한다.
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
            if (d.warnPreserve) {
                const tip = formatPreservationWarningDetails(warnSource, id);
                warnChips.push(`<span class="tw-review-warn-chip tw-review-warn-preserve" title="${escapeHtml(tip)}">⚠ 보존</span>`);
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

        // 첫 청크는 동기 렌더 (50행 또는 전체). token은 함수 시작에서 이미 갱신했다.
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
        // 기존 실행 중 run을 메모리에서 갈아엎지 않도록 collect 진입에서도 자체 방어한다.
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
            const noteStats = notesByStringId.__stats || { ignoredStringIds: 0 };
            const ignoredNoteSuffix = noteStats.ignoredStringIds
                ? ` (외부 연결 ID ${noteStats.ignoredStringIds}개 무시)`
                : '';
            appendBatchLog(`备注 있는 현재 페이지 세그먼트 ${Object.keys(notesByStringId).length}개 수집${ignoredNoteSuffix}`);

            const storageSnapshot = await fetchSavedResultSnapshot(storageStringId);
            // 수집 단계에서도 fail-closed로 baseline 오염을 차단한다.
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
                phase1: null,
                phase2: null,
                phase3: null,
                validations: {},
                lastPhaseIssue: null,
                // 새 수집은 새 분석 사이클이므로 이전 활성 카테고리를 초기화한다.
                activeCategoryIds: [],
                activeCategoryMeta: createCategorySnapshotMeta([]),
            });
            appendBatchLog(`배치 TB 용어 ${tbSummary.length}개 준비`);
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
        if (phaseTag === PHASE_TAGS.PHASE1) return run.initialStorageRaw || '';
        if (phaseTag === PHASE_TAGS.PHASE2) return run.phase1?.raw || '';
        if (phaseTag === PHASE_TAGS.PHASE3) return run.phase2?.raw || '';
        return '';
    }

    function getRawForPhase(run, phaseTag) {
        if (phaseTag === PHASE_TAGS.PHASE1) return run.phase1?.raw || '';
        if (phaseTag === PHASE_TAGS.PHASE2) return run.phase2?.raw || '';
        if (phaseTag === PHASE_TAGS.PHASE3) return run.phase3?.raw || '';
        return '';
    }

    function buildPromptForPhase(run, phaseTag, attemptId) {
        if (phaseTag === PHASE_TAGS.PHASE1) return buildPhase1CompactPrompt(run, attemptId);
        if (phaseTag === PHASE_TAGS.PHASE2) return buildPhase2CompactPrompt(run, attemptId);
        if (phaseTag === PHASE_TAGS.PHASE3) return buildPhase3CompactPrompt(run, attemptId);
        throw new Error(`알 수 없는 Phase: ${phaseTag}`);
    }

    function validateParsedPhase(run, phaseTag, parsed) {
        if (phaseTag === PHASE_TAGS.PHASE1) return validatePhase1Compact(parsed, run.segments);
        // warn-only TB 검증에는 run.tbSummary(API + visible 합본)를 우선 사용한다.
        // 수집 시점에 buildBatchTbSummary로 저장해 둔 전체 용어가 있으면 그걸 쓰고,
        // 비어 있으면(과거 run/마이그레이션) DOM의 visible terms로 폴백.
        // 동일 source의 다중 target을 보존한다. Map<src, target[]>.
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
                for (const t of extractVisibleTbTerms()) _addTb(t?.source, t?.target);
            } catch (_) { /* DOM 미준비 — 빈 Map로 진행 */ }
        }
        const opts = { tbTerms };
        if (phaseTag === PHASE_TAGS.PHASE2) return validatePhase2Compact(run.phase1.parsed, parsed, run.segments, opts);
        if (phaseTag === PHASE_TAGS.PHASE3) return validatePhase3Compact(run.phase2.parsed, parsed, run.segments, opts);
        throw new Error(`알 수 없는 Phase: ${phaseTag}`);
    }

    function getExpectedIdsForRepair(run, phaseTag) {
        if (phaseTag === PHASE_TAGS.PHASE3) {
            return (run.phase2?.parsed?.translations || []).map(item => normalizeId(item.id));
        }
        return (run.segments || []).map(seg => normalizeId(seg.id));
    }

    function tryRepairParsedPhase(run, phaseTag, parsed, validation) {
        const expectedIds = getExpectedIdsForRepair(run, phaseTag);
        const repair = repairParsedPhaseExtraIds(phaseTag, parsed, validation, expectedIds);
        if (!repair.applied) return null;

        const repairedValidation = validateParsedPhase(run, phaseTag, repair.parsed);
        if (!repairedValidation.ok) {
            appendBatchLog(`${phaseDisplayLabel(phaseTag)} 검증 보정 실패: extra ID 제거 후에도 coverage 불일치 유지`, 'warn');
            return null;
        }

        repair.metadata.revalidated = true;
        const removedText = repair.metadata.removedIds.join(', ');
        appendBatchLog(`${phaseDisplayLabel(phaseTag)} 검증 보정: extra ID ${repair.metadata.removedIds.length}개 제거 후 통과 (${removedText})`, 'warn');
        return { parsed: repair.parsed, validation: repairedValidation, metadata: repair.metadata };
    }

    function tryNormalizeParsedEscapedControlTokens(run, phaseTag, parsed) {
        const repair = repairParsedEscapedControlTokens(phaseTag, parsed, run.segments);
        if (!repair.applied) return null;

        const replacements = Object.entries(repair.metadata.replacements || {})
            .filter(([, n]) => n > 0)
            .map(([token, n]) => `${token} ${n}개`)
            .join(', ');
        appendBatchLog(`${phaseDisplayLabel(phaseTag)} 보정: escaped control ${repair.metadata.changedCount}개 항목 정규화${replacements ? ` (${replacements})` : ''}`, 'warn');
        return repair;
    }

    function mergePhaseRepairMetadata(...repairs) {
        const list = repairs
            .map(repair => repair?.metadata || repair)
            .filter(Boolean);
        if (!list.length) return null;
        if (list.length === 1) return list[0];
        return { kind: 'combined', repairs: list };
    }

    function storePhaseResult(run, phaseTag, raw, parsed, validation, repair = null) {
        const phaseResult = { raw, parsed, validation, repair: repair?.metadata || null, updatedAt: new Date().toISOString() };
        // upstream phase 재실행 시 downstream phase 결과를 무효화한다.
        //   Phase 1 재실행 → Phase 2/3 stale, Phase 2 재실행 → Phase 3 stale.
        //   이전 코드는 상위 phase만 갈아끼우고 하위는 남겨둔 채로 renderReviewTable이
        //   `usePhase3 = !!run.phase3?.validation?.ok`로 오래된 Phase3 revision을 final 후보로
        //   쓰는 정합성 버그가 있었다.
        if (phaseTag === PHASE_TAGS.PHASE1) {
            run.phase1 = phaseResult;
            run.phase2 = null;
            run.phase3 = null;
            delete run.validations[PHASE_TAGS.PHASE2];
            delete run.validations[PHASE_TAGS.PHASE3];
            run.status = validation.ok ? 'phase1_ready' : 'failed';
            // Phase 1 성공 시점에 top-level/group-level category source를 함께 동기화한다.
            //   category source가 전혀 없으면 validation에서 실패 처리한다.
            if (validation.ok) {
                const rawCats = collectPhase1CategoryIds(parsed);
                const categoryMeta = normalizeActiveCategoryIdsWithMeta(rawCats);
                run.activeCategoryIds = categoryMeta.ids;
                run.activeCategoryMeta = categoryMeta.meta;
                if (categoryMeta.meta.droppedIds.length) {
                    appendBatchLog(`Phase 1 카테고리: 알 수 없는 ID ${categoryMeta.meta.droppedIds.join(', ')} 무시됨 (catalog v${categoryMeta.meta.catalogVersion})`, 'warn');
                }
            } else {
                const categoryMeta = normalizeActiveCategoryIdsWithMeta([]);
                run.activeCategoryIds = categoryMeta.ids;
                run.activeCategoryMeta = categoryMeta.meta;
            }
        } else if (phaseTag === PHASE_TAGS.PHASE2) {
            run.phase2 = phaseResult;
            run.phase3 = null;
            delete run.validations[PHASE_TAGS.PHASE3];
            run.status = validation.ok ? 'phase2_ready' : 'failed';
        } else if (phaseTag === PHASE_TAGS.PHASE3) {
            run.phase3 = phaseResult;
            run.status = validation.ok ? 'phase3_ready' : 'failed';
        }
        run.validations[phaseTag] = validation;
        run.lastPhaseIssue = null;
        if (validation.ok) run.lastError = null;
    }

    function validateBatchPhaseStart(run, phaseTag, phaseLabel) {
        // phase 진입 시 한 번 더 방어한다. UI 비활성화가 어긋났더라도
        //   동시 실행을 막아 storageStringId race를 차단.
        if (run && isBatchBusy(run.status)) {
            toast(`이미 실행 중입니다 (${run.status}). 완료 후 다시 시도하세요.`, 'error');
            return false;
        }
        if (!run.segments?.length) {
            toast('먼저 현재 페이지를 수집하세요.', 'error');
            return false;
        }
        if (phaseTag === PHASE_TAGS.PHASE2 && !run.phase1?.validation?.ok) {
            toast('Phase 1 검증 통과 후 실행할 수 있습니다.', 'error');
            return false;
        }
        if (phaseTag === PHASE_TAGS.PHASE3 && !run.phase2?.validation?.ok) {
            toast('Phase 2 검증 통과 후 실행할 수 있습니다.', 'error');
            return false;
        }
        return true;
    }

    function getPhaseResultForTag(run, phaseTag) {
        if (phaseTag === PHASE_TAGS.PHASE1) return run.phase1 || null;
        if (phaseTag === PHASE_TAGS.PHASE2) return run.phase2 || null;
        if (phaseTag === PHASE_TAGS.PHASE3) return run.phase3 || null;
        return null;
    }

    function isBatchPhaseCompleted(run, phaseTag) {
        return !!getPhaseResultForTag(run, phaseTag)?.validation?.ok;
    }

    function isWorkflowLikeBatchOutputForPhase(run, phaseTag, cellSnapshot) {
        const raw = cellSnapshot?.raw || '';
        if (!raw) return true;
        try {
            const parsed = parseWorkflowJson(raw);
            return Object.values(PHASE_TAGS).includes(parsed?.phase);
        } catch (_) { /* TSV fallback below */ }

        if (!isTsvBatchOutputPhase(phaseTag)) return false;
        try {
            const parsedOutput = parseBatchPhaseOutput(cellSnapshot.raw, phaseTag, getBatchPhaseOutputParseContext(run, phaseTag));
            if (parsedOutput.sourceFormat !== 'tsv') return Object.values(PHASE_TAGS).includes(parsedOutput.parsed?.phase);
            const diagnostics = parsedOutput.diagnostics || {};
            const malformed = Array.isArray(diagnostics.malformedRows) ? diagnostics.malformedRows.length : 0;
            const rows = Number(diagnostics.rowsCount) || 0;
            const noChanges = phaseTag === PHASE_TAGS.PHASE3 && /^NO_CHANGES\s*$/i.test(stripTsvCodeFence(raw));
            return malformed === 0 && (rows > 0 || noChanges);
        } catch (_) {
            return false;
        }
    }

    async function confirmCompletedBatchPhaseRerun(run, phaseTag, phaseLabel) {
        if (!isBatchPhaseCompleted(run, phaseTag)) return true;
        return twConfirm({
            title: `${phaseLabel} 이미 완료됨`,
            message: `${phaseLabel}는 이미 검증을 통과했습니다.\n\n닫기를 누르면 기존 결과를 유지합니다. 재실행하면 같은 결과가 저장될 경우 변경 없음으로 판정될 수 있습니다.`,
            okText: '재실행',
            cancelText: '닫기',
            danger: false,
        });
    }

    async function confirmBatchStorageOverwrite(run, phaseTag, phaseLabel) {
        // storage cell 하드 덮어쓰기 보호.
        //   workflow 출력(JSON/TSV)이 아닌 일반 번역이 들어있으면 (사람이 넣었을 가능성) 명시 수락 요구.
        //   warn 로그만으로는 실수 덮어쓰기를 막기 부족하므로 hard confirm으로 막는다.
        // snapshot 조회 실패는 fail-closed.
        //   기존 catch는 dwarn만 하고 confirm을 생략한 채 진행해 사용자가
        //   storage cell 상태를 모르고 덮어쓸 수 있었다. fetchOk=false도
        //   동일하게 phase 실행 자체를 중단한다.
        try {
            const cellSnapshot = await fetchSavedResultSnapshot(run.storageStringId);
            if (!cellSnapshot.fetchOk) {
                appendBatchLog(`${phaseLabel} 실행 중단 — storage cell 조회 실패 (segment id 불일치 가능성). 페이지 새로고침 후 다시 시도하세요.`, 'error');
                toast(`storage cell 조회 실패로 ${phaseLabel} 실행 중단`, 'error', 5000);
                return false;
            }
            const looksWorkflowOutput = isWorkflowLikeBatchOutputForPhase(run, phaseTag, cellSnapshot);
            if (cellSnapshot.raw && !looksWorkflowOutput) {
                const ok = await twConfirm({
                    title: 'storageStringId 기존 번역 덮어쓰기',
                    message: `#${run.storageStringId} 칸에 워크플로우 출력이 아닌 기존 번역(${cellSnapshot.raw.length}자)이 있습니다.\n${phaseLabel} 실행 결과가 이 칸을 덮어씁니다.\n\n계속할까요?`,
                    danger: true,
                });
                if (!ok) {
                    appendBatchLog(`${phaseLabel} 실행 취소됨 — storage cell 덮어쓰기 거부`, 'info');
                    return false;
                }
                appendBatchLog(`${phaseLabel}: storage cell 덮어쓰기 수락 (기존 내용 ${cellSnapshot.raw.length}자)`, 'warn');
            }
            return true;
        } catch (e) {
            // snapshot 조회 자체 실패도 fail-closed.
            appendBatchLog(`${phaseLabel} 실행 중단 — storage cell snapshot 조회 실패: ${e.message}`, 'error');
            toast(`storage cell 조회 실패로 ${phaseLabel} 실행 중단: ${e.message}`, 'error', 5000);
            return false;
        }
    }

    function getOverridePreservationPromptMeta(run, phaseTag, phaseLabel) {
        if (!run?.runId) return null;
        // 직접 수정 override는 최종 후보 위에 덮이는 값이다.
        // 그래서 Phase 2 재실행(기준 번역 교체)과 Phase 3 재실행(검수 교체)처럼
        // 최종 후보를 바꾸는 phase에서만 확인한다. Phase 1은 후보 텍스트를 직접 만들지 않는다.
        if (phaseTag !== PHASE_TAGS.PHASE2 && phaseTag !== PHASE_TAGS.PHASE3) return null;
        const overrideCount = countReviewOverridesForRun(run.runId);
        if (overrideCount <= 0) return null;
        return {
            overrideCount,
            title: `${phaseLabel} 재실행 — 직접 수정 보존`,
            message: `이 run에 직접 수정한 최종 후보가 ${overrideCount}개 있습니다.\n` +
                `${phaseLabel}을(를) 다시 실행하면 새 결과가 표시되지만 직접 수정값은 유지되어 우선 적용됩니다.\n\n` +
                `계속하시겠습니까? (취소하면 실행이 중단됩니다)`,
        };
    }
    async function confirmBatchOverridePreservation(run, phaseTag, phaseLabel) {
        const meta = getOverridePreservationPromptMeta(run, phaseTag, phaseLabel);
        if (meta) {
            const ok = await twConfirm({
                title: meta.title,
                message: meta.message,
            });
            if (!ok) {
                appendBatchLog(`${phaseLabel} 재실행 취소됨 (직접 수정 ${meta.overrideCount}개 유지)`, 'info');
                return false;
            }
            appendBatchLog(`${phaseLabel} 재실행 — 직접 수정 ${meta.overrideCount}개는 유지됨`, 'warn');
        }
        return true;
    }

    function prepareBatchPhaseRun(run, phaseTag) {
        run.model = getSelectedModel() || run.model || MODELS[0];
        const statusMap = {
            [PHASE_TAGS.PHASE1]: 'phase1_running',
            [PHASE_TAGS.PHASE2]: 'phase2_running',
            [PHASE_TAGS.PHASE3]: 'phase3_running',
        };
        run.status = statusMap[phaseTag];
        run.lastExpectedPhase = phaseTag;
        run.lastError = null;
        run.lastPhaseIssue = null;
        persistBatchRun(run);
        renderBatchRun();
    }

    async function executeBatchPhaseTask(run, phaseTag, phaseLabel) {
        // attempt_id는 매 실행마다 새 식별자를 prompt에 주입해 응답 신선도를 확인한다.
        //   응답 JSON의 attempt_id가 echo되지 않거나 다르면 stale로 처리.
        const alreadyCompleted = isBatchPhaseCompleted(run, phaseTag);
        const attemptId = makeAttemptId();
        const prompt = buildPromptForPhase(run, phaseTag, attemptId);
        appendBatchLog(`${phaseLabel} 실행 시작, prompt length=${prompt.length}, attemptId=${attemptId}`);
        // verbose prompt 로깅 ON일 때만 LLM에 전달한 prompt 본문을 run.promptLog 에 누적.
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

        // stale result 오판 차단을 위해 실행 직전 storage cell의
        //   실제 raw를 snapshot으로 잡는다. 기존 in-memory `run.phase1?.raw` 기반은
        //   storage에 아직 남아있는 동일 phase의 과거 결과를 새 결과로 오인할 수 있었음.
        // snapshot 조회 실패는 fail-closed.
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

        const { raw, parsed, sameRaw } = await waitForExpectedBatchResultWithStaleConfirm(run, phaseTag, previousRaw, attemptId, {
            acceptSameRawWhenAlreadyValid: alreadyCompleted,
        });
        let acceptedParsed = parsed;
        const escapedRepair = tryNormalizeParsedEscapedControlTokens(run, phaseTag, acceptedParsed);
        if (escapedRepair) acceptedParsed = escapedRepair.parsed;

        let validation = validateParsedPhase(run, phaseTag, acceptedParsed);
        let repair = null;
        if (!validation.ok) {
            const extraRepair = tryRepairParsedPhase(run, phaseTag, acceptedParsed, validation);
            if (extraRepair) {
                acceptedParsed = extraRepair.parsed;
                validation = extraRepair.validation;
                repair = extraRepair;
            }
        }
        if (escapedRepair) repair = { metadata: mergePhaseRepairMetadata(escapedRepair, repair) };
        return { raw, parsed: acceptedParsed, validation, repair, sameRaw };
    }

    function handleBatchPhaseSuccess(run, phaseTag, phaseLabel, execution) {
        const { raw, parsed, validation, repair } = execution;
        if (execution.sameRaw) {
            appendBatchLog(`${phaseLabel} 재실행 결과가 기존 저장본과 동일해 기존 결과를 유지합니다.`, 'warn');
        }
        storePhaseResult(run, phaseTag, raw, parsed, validation, repair);
        appendBatchLog(
            `${phaseLabel} 검증: ${formatPhaseValidation(validation)}`,
            validation.ok ? 'success' : 'warn'
        );
        persistBatchRun(run);
        renderBatchRun();
        if (validation.ok) toast(`${phaseLabel} 완료`, 'success');
    }

    function buildBatchPhaseFailureIssue(phaseTag, error) {
        if (!error) return null;
        if (error.workflowCode === 'SAVED_RESULT_SHAPE_ERROR') {
            const issue = error.savedResultShapeIssue || {};
            return {
                kind: 'saved_result_shape',
                phaseTag,
                message: issue.message || error.message,
                details: Array.isArray(issue.details) ? issue.details : [],
                shapeSummary: error.savedResultShapeSummary || '',
                recommendation: issue.recommendation || '저장본 구조가 Phase 출력 계약과 맞지 않습니다. 같은 Phase를 재실행하거나 큰 배치라면 더 작은 범위로 나누어 재시도하세요.',
                updatedAt: new Date().toISOString(),
            };
        }
        if (error.workflowCode === 'PARSE_ERROR') {
            return {
                kind: 'saved_result_shape',
                phaseTag,
                message: '저장본 JSON 파싱에 실패했습니다.',
                details: [error.message],
                shapeSummary: '',
                recommendation: 'JSON/로그 탭에서 저장본 구조를 확인한 뒤 같은 Phase를 재실행하세요.',
                updatedAt: new Date().toISOString(),
            };
        }
        return null;
    }

    function handleBatchPhaseFailure(run, phaseTag, phaseLabel, error) {
        const statusByCode = {
            STALE_RESULT: 'stale',
            BEDROCK_READ_TIMEOUT: 'bedrock_timeout',
            MODEL_ENDPOINT_ERROR: 'model_endpoint_error',
            SAVED_RESULT_SHAPE_ERROR: 'failed',
            PARSE_ERROR: 'failed',
        };
        run.status = statusByCode[error.workflowCode] || 'failed';
        run.lastError = error.message;
        run.lastPhaseIssue = buildBatchPhaseFailureIssue(phaseTag, error);
        appendBatchLog(`${phaseLabel} 실패: ${error.message}`, 'error');
        persistBatchRun(run);
        renderBatchRun();
        toast(error.message, 'error', 5000);
    }

    async function onRunBatchPhase(phaseTag) {
        return withBatchLock(`phase ${phaseTag}`, async () => {
            const run = ensureBatchRun();
            const phaseLabel = phaseDisplayLabel(phaseTag);
            if (!validateBatchPhaseStart(run, phaseTag, phaseLabel)) return;
            if (!await confirmCompletedBatchPhaseRerun(run, phaseTag, phaseLabel)) return;
            if (!await confirmBatchStorageOverwrite(run, phaseTag, phaseLabel)) return;
            if (!await confirmBatchOverridePreservation(run, phaseTag, phaseLabel)) return;

            try {
                prepareBatchPhaseRun(run, phaseTag);
                const execution = await executeBatchPhaseTask(run, phaseTag, phaseLabel);
                handleBatchPhaseSuccess(run, phaseTag, phaseLabel, execution);
            } catch (error) {
                handleBatchPhaseFailure(run, phaseTag, phaseLabel, error);
            }
        }); // withBatchLock
    }

    // refetch도 batch lock 안에서 처리해 phase 실행/다른 탭 refetch와 storage cell race를 막는다.
    async function onBatchRefetchResult() {
        return withBatchLock('refetch', async () => {
        const run = ensureBatchRun();
        if (!run.storageStringId || !run.lastExpectedPhase) {
            toast('다시 읽을 Phase 결과가 없습니다.', 'error');
            return;
        }

        try {
            appendBatchLog(`storageStringId ${run.storageStringId} 결과 다시 읽기 시작`);
            // refetch도 fail-closed로 처리한다.
            //   segment id 불일치/서버 오류로 seg=null이면 raw=''이 되어
            //   stale 검사를 우회하고 staleCandidates가 잘못 잡힐 수 있다.
            const { raw, fetchOk } = await fetchSavedResultSnapshot(run.storageStringId);
            if (!fetchOk) {
                throw makeWorkflowError('storage cell snapshot 조회 실패 — segment id 불일치 또는 서버 오류. 페이지 새로고침 후 재시도하세요.', 'SNAPSHOT_FAIL');
            }
            const savedIssue = classifySavedResult(raw);
            if (savedIssue) {
                throw makeWorkflowError(savedIssue.message, savedIssue.type);
            }

            let parsed = null;
            let parsedResult = null;
            if (run.lastExpectedPhase === PHASE_TAGS.PHASE1) {
                parsed = parseWorkflowJson(raw, run.lastExpectedPhase);
            } else {
                parsedResult = parseBatchPhaseOutput(raw, run.lastExpectedPhase, getBatchPhaseOutputParseContext(run, run.lastExpectedPhase));
                const tsvMalformedIssue = getTsvMalformedOnlyIssue(parsedResult);
                if (tsvMalformedIssue) {
                    throw makeWorkflowError(
                        formatTsvMalformedOnlyMessage(phaseDisplayLabel(run.lastExpectedPhase), tsvMalformedIssue),
                        'PARSE_ERROR',
                        { expectedPhase: run.lastExpectedPhase, batchOutputDiagnostics: parsedResult.diagnostics }
                    );
                }
                parsed = parsedResult.parsed;
            }
            const staleCandidates = [
                getRawForPhase(run, run.lastExpectedPhase),
                run.initialStorageRaw || '',
            ].filter(Boolean);
            if (staleCandidates.some(staleRaw => raw === staleRaw)) {
                throw makeWorkflowError('저장본이 이미 알고 있는 같은 phase 결과와 동일합니다. 새 결과 반영 여부를 확인할 수 없어 stale로 처리합니다.', 'STALE_RESULT');
            }
            const escapedRepair = tryNormalizeParsedEscapedControlTokens(run, run.lastExpectedPhase, parsed);
            if (escapedRepair) parsed = escapedRepair.parsed;
            const validation = validateParsedPhase(run, run.lastExpectedPhase, parsed);
            storePhaseResult(run, run.lastExpectedPhase, raw, parsed, validation, escapedRepair);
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
