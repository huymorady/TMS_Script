
    // ========================================================================
    // §18 모달 Show/Hide + 세그먼트 로드 + 자동 감지 폴링
    // ========================================================================
    let segmentWatcherId = null;
    // race 가드: 이전 watcher의 in-flight loadSegmentInfo()가 다음 watcher가 시작된 뒤
    // 늦게 도착해서 stale render를 트리거하는 것을 막기 위한 epoch.
    let segmentWatcherEpoch = 0n;
    function nextSegmentLifecycleToken(current) {
        const base = typeof current === 'bigint'
            ? current
            : BigInt(Number.isSafeInteger(current) ? current : 0);
        return base + 1n;
    }
    function nextSegmentWatcherEpoch() {
        segmentWatcherEpoch = nextSegmentLifecycleToken(segmentWatcherEpoch);
        return segmentWatcherEpoch;
    }
    const modalOpenMaintenanceState = {
        schemaChecked: false,
        backupRestoreChecked: false,
        lastPruneAt: 0,
    };

    async function runModalOpenMaintenance(now = Date.now()) {
        if (!modalOpenMaintenanceState.schemaChecked) {
            try { ensureSchemaVersion(); }
            catch (e) { console.warn('schema version 가드 실패', e); }
            finally { modalOpenMaintenanceState.schemaChecked = true; }
        }

        const shouldRunDailyPrune = !modalOpenMaintenanceState.lastPruneAt
            || (now - modalOpenMaintenanceState.lastPruneAt) >= MODAL_MAINTENANCE_INTERVAL_MS;
        if (shouldRunDailyPrune) {
            try { pruneCorruptedStorageQuarantine(); }
            catch (e) { dwarn('LS 손상 격리 정리 실패', e); }
        }

        if (!modalOpenMaintenanceState.backupRestoreChecked) {
            modalOpenMaintenanceState.backupRestoreChecked = true;
            try { await maybeRestoreFromBackup(); }
            catch (e) { dwarn('IDB 백업 복원 체크 실패', e); }
        }

        if (shouldRunDailyPrune) {
            try { pruneExpiredSessions(); }
            catch (e) { console.warn('세션 정리 실패', e); }
            modalOpenMaintenanceState.lastPruneAt = now;
        }
    }

    // 모달 열린 동안 세그먼트 변경 자동 감지
    function startSegmentWatcher() {
        stopSegmentWatcher();
        const myEpoch = nextSegmentWatcherEpoch();
        segmentWatcherId = setInterval(async () => {
            // 세대가 바뀌면 (다른 watcher가 시작) 조용히 종료
            if (myEpoch !== segmentWatcherEpoch) return;
            if (!modalEl || modalEl.style.display === 'none') {
                stopSegmentWatcher();
                return;
            }
            const newId = getCurrentStringId();
            if (newId && newId !== currentStringId) {
                dverbose(`세그먼트 변경 감지: ${currentStringId} → ${newId}`);
                const targetId = newId;
                currentStringId = targetId;
                try {
                    await loadSegmentInfo(targetId);
                    // 로드 완료 시점에서 epoch나 대상 세그먼트가 바뀌었으면
                    // 이 render는 stale이므로 버린다.
                    if (myEpoch !== segmentWatcherEpoch) return;
                    if (currentStringId !== targetId) return;
                    renderChatHistory();
                } catch (e) {
                    console.error('[TMS-WF] 세그먼트 자동 갱신 실패:', e);
                }
            }
        }, getStorageTuningValue('segmentPollIntervalMs'));
    }
    function stopSegmentWatcher() {
        if (segmentWatcherId) {
            clearInterval(segmentWatcherId);
            segmentWatcherId = null;
        }
        // 변경 세대를 올려 남아 있는 in-flight tick이 스스로 종료하도록 유도
        nextSegmentWatcherEpoch();
    }

    async function showModal() {
        const stringId = getCurrentStringId(true); // verbose: 모달 열 때는 로그 남김
        if (!stringId) {
            toast('현재 선택된 세그먼트를 찾지 못했습니다. 세그먼트를 먼저 클릭하세요.', 'error');
            return;
        }

        await runModalOpenMaintenance();

        currentStringId = stringId;

        const el = createModal();
        el.classList.remove('tw-hidden');
        el.style.display = 'flex';

        // 세그먼트 로드
        await loadSegmentInfo(stringId);

        // 세션 복원 — LS를 단일 source-of-truth로 강제 (다른 URL 메모리의 stale run 방지)
        renderChatHistory();
        syncBatchRunFromLs();
        setMainTab(currentMainTab);

        // 자동 감지 폴링 시작
        startSegmentWatcher();

        // 입력창 포커스
        if (currentMainTab === 'chat') {
            setTimeout(() => $('.tw-chat-input', el).focus(), 100);
        }
    }

    function hideModal() {
        if (modalEl) modalEl.style.display = 'none';
        stopSegmentWatcher();
    }

    function renderContextSection(label, valueHtml) {
        return `
<div class="tw-context-section">
    <div class="tw-context-label">${escapeHtml(label)}</div>
    <div class="tw-context-value">${valueHtml}</div>
</div>`;
    }

    function renderSegmentContext(seg, stringId) {
        const contextSections = [];
        contextSections.push(renderContextSection('원문', escapeHtml(seg.origin_string || '')));
        if (seg.char_limit && seg.char_limit > 0) {
            contextSections.push(renderContextSection('글자수 제한', `${Number(seg.char_limit) || 0}자`));
        }
        if (Array.isArray(seg.match_terms) && seg.match_terms.length) {
            const terms = seg.match_terms.map(t => {
                const s = t.trans?.['zh-Hans'] || t.trans?.zh || '?';
                const d = t.trans?.ko || '?';
                return `${escapeHtml(s)} → ${escapeHtml(d)}`;
            }).join('<br>');
            contextSections.push(renderContextSection(`용어집 (${seg.match_terms.length})`, terms));
        }
        if (seg.active_result?.result) {
            contextSections.push(renderContextSection('현재 번역', escapeHtml(seg.active_result.result)));
        }
        if (seg.context) {
            contextSections.push(renderContextSection('Context ID', escapeHtml(seg.context)));
        }

        // 배치 정보 (있을 때만 표시)
        const workState = getSegmentWorkState(stringId);
        if (workState.batch.hasPhase3 || workState.batch.hasRevision) {
            const lines = [];
            if (workState.batch.groupId) {
                lines.push(`<div><b>그룹:</b> ${escapeHtml(workState.batch.groupId)}</div>`);
            }
            if (workState.batch.phase3Text) {
                lines.push(`<div><b>Phase 2:</b> ${escapeHtml(workState.batch.phase3Text)}</div>`);
            }
            if (workState.batch.hasRevision) {
                if (workState.batch.changed && workState.batch.revisionText) {
                    const reasons = workState.batch.reasons.length
                        ? ` <span class="tw-muted">(${escapeHtml(workState.batch.reasons.join(', '))})</span>`
                        : '';
                    lines.push(`<div><b>Phase 3:</b> ${escapeHtml(workState.batch.revisionText)}${reasons}</div>`);
                } else {
                    lines.push('<div><b>Phase 3:</b> <span class="tw-muted">유지 (Phase 2 그대로)</span></div>');
                }
            }
            contextSections.push(renderContextSection('📦 배치 결과', lines.join('')));
        }
        return contextSections.join('');
    }

    async function loadSegmentInfo(stringId) {
        // v0.7.22 (#C1-P1-7): 빠른 세그먼트 전환 시 동시 로드 race 방지.
        //   token + stringId 둘 다 검증해야 같은 세그먼트로 빠르게 다시 들어왔을 때도 안전.
        // v0.7.29 (#D3-P1-7): 진입 시 currentSegment를 즉시 비워 이전 세그먼트가 잘못 남는 걸 막는다.
        //   이전에는 fetchSegmentDetail 실패 시 currentSegment가 이전 값으로 유지되어
        //   onSend에서 (새 stringId + 이전 segment) 조합 snapshot이 생길 수 있었다.
        const token = nextSegmentLifecycleToken(loadSegmentInfo._token);
        loadSegmentInfo._token = token;
        currentSegment = null;
        const infoEl = $('.tw-seg-info', modalEl);
        const contentEl = $('.tw-context-content', modalEl);
        infoEl.textContent = `#${stringId} 정보 로딩 중…`;
        contentEl.innerHTML = '<span class="tw-muted">로딩 중…</span>';

        try {
            const seg = await fetchSegmentDetail(stringId);
            if (token !== loadSegmentInfo._token || stringId !== currentStringId) {
                dverbose('loadSegmentInfo stale 폐기', { stringId, current: currentStringId });
                return;
            }
            if (!seg) {
                contentEl.innerHTML = '<span class="tw-muted">세그먼트 정보를 불러오지 못했습니다.</span>';
                return;
            }
            currentSegment = seg;

            infoEl.textContent = `#${stringId} · ${seg.context || '—'} · ${seg.file_name || ''}`;

            contentEl.innerHTML = renderSegmentContext(seg, stringId);
        } catch (e) {
            if (token !== loadSegmentInfo._token) return;
            contentEl.innerHTML = `<span class="tw-muted">오류: ${escapeHtml(e.message)}</span>`;
        }
    }
    loadSegmentInfo._token = 0n;
