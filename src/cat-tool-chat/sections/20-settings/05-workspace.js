        let _workspaceStatsCache = null;
        function invalidateWorkspaceStatsCache(reason = 'manual') {
            _workspaceStatsCache = null;
            dverbose('workspace stats cache invalidated:', reason);
        }
        function getCachedWorkspaceStats(options = {}) {
            const force = options.force === true;
            if (!force && _workspaceStatsCache) return _workspaceStatsCache;
            const value = {
                ws: getWorkspaceStats(),
                sStats: getSessionStats(), // 가장 오래된 세션 정보용
                cachedAt: Date.now(),
                reason: String(options.reason || (force ? 'forced' : 'initial')),
            };
            _workspaceStatsCache = value;
            return value;
        }

        function refreshSessionStats(options = {}) {
            const { ws, sStats } = getCachedWorkspaceStats(options);
            const statBody = $('.tw-stat-body', overlay);
            // LS quota 추정 (브라우저별 5~10MB. 5MB 기준 게이지 표시)
            const lsQuotaBytes = 5 * 1024 * 1024;
            const pct = Math.min(100, Math.round((ws.lsBytes / lsQuotaBytes) * 100));
            const overrideCell = ws.orphanOverrideEntryCount > 0
                ? `${ws.overrideCount}개 <span class="tw-ws-warn-badge" title="${ws.orphanOverrideRunCount}개 run의 ${ws.orphanOverrideEntryCount}개 override가 고아">⚠ orphan ${ws.orphanOverrideEntryCount}</span>`
                : `${ws.overrideCount}개`;
            const statErrorTitle = ws.hasErrors
                ? (ws.errors || []).map(e => `${e.source}: ${e.message}`).join('\n')
                : '';
            const statErrorRow = ws.hasErrors
                ? `<div class="tw-stat-row"><span class="tw-stat-label">상태 경고</span><span class="tw-stat-value"><span class="tw-ws-warn-badge" title="${escapeHtml(statErrorTitle)}">부분 실패 ${Number((ws.errors || []).length) || 0}개</span></span></div>`
                : '';
            statBody.innerHTML = `
                <div class="tw-stat-row"><span class="tw-stat-label">💬 채팅 세션</span><span class="tw-stat-value">${ws.sessionCount}개</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">📝 시스템 프롬프트</span><span class="tw-stat-value">${ws.promptCount}개</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">🧪 Batch Run</span><span class="tw-stat-value">${ws.runCount}개</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">✂ Override</span><span class="tw-stat-value">${overrideCell}</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">가장 오래된 세션</span><span class="tw-stat-value">${sStats.oldestDays}일 전</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">로컬스토리지 사용량</span><span class="tw-stat-value">${ws.lsKb} KB <span style="color:#666">(~${pct}% / 5MB)</span></span></div>
                ${statErrorRow}
                <div class="tw-ws-quota-bar"><div class="tw-ws-quota-bar-fill" style="width:${pct}%"></div></div>
            `;
        }

        // Batch Run 표 렌더
        function refreshRunsTable() {
            const body = $('.tw-ws-runs-body', overlay);
            if (!body) return;
            const runs = (() => { try { return loadBatchRuns(); } catch { return {}; } })();
            const overrides = (() => { try { return loadReviewOverrides(); } catch { return {}; } })();
            const activeId = getActiveBatchRunId();
            const ids = Object.keys(runs).sort((a, b) => {
                const ta = String(runs[a]?.updatedAt || runs[a]?.createdAt || '');
                const tb = String(runs[b]?.updatedAt || runs[b]?.createdAt || '');
                return tb.localeCompare(ta);
            });
            if (!ids.length) {
                body.innerHTML = `<div class="tw-ws-empty">배치 run이 없습니다.</div>`;
                return;
            }
            const rows = ids.map(id => {
                const r = runs[id] || {};
                const isActive = id === activeId;
                const created = String(r.createdAt || '').slice(0, 19).replace('T', ' ');
                const status = escapeHtml(String(r.status || '?'));
                const segCount = Array.isArray(r.segments) ? r.segments.length : (r.phase45?.parsed?.length || r.phase3?.parsed?.length || 0);
                const ovCount = overrides[id] ? Object.keys(overrides[id]).length : 0;
                const sessCount = (() => { try { return findSessionsForRun(id).length; } catch { return 0; } })();
                const sizeKb = (() => {
                    try { return (new Blob([JSON.stringify(r)]).size / 1024).toFixed(1); } catch { return '?'; }
                })();
                const labelHtml = r.label ? `<div style="color:#aaa;font-size:11px">${escapeHtml(String(r.label))}</div>` : '';
                return `
                <tr class="${isActive ? 'tw-ws-row-active' : ''}" data-run-id="${escapeHtml(id)}">
                    <td><div style="font-family:monospace;font-size:11px">${escapeHtml(id)}</div>${labelHtml}</td>
                    <td>${escapeHtml(created)}</td>
                    <td>${status}</td>
                    <td style="text-align:right">${segCount}</td>
                    <td style="text-align:right">${ovCount}</td>
                    <td style="text-align:right">${sizeKb} KB</td>
                    <td>
                        <div class="tw-ws-actions">
                            ${isActive ? '<button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-run-activate is-active" data-run-id="' + escapeHtml(id) + '" disabled title="이미 활성 run">✓ 활성</button>' : '<button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-run-activate" data-run-id="' + escapeHtml(id) + '">🔁 활성</button>'}
                            <button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-run-sessions" data-run-id="${escapeHtml(id)}" data-session-count="${sessCount}" title="이 run으로 만든 채팅 세션 보기" ${sessCount === 0 ? 'disabled' : ''}>💬 ${sessCount}</button>
                            <button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-run-export" data-run-id="${escapeHtml(id)}" title="이 run 1개만 export">📤</button>
                            <button type="button" class="tw-btn tw-btn-danger tw-btn-ws-run-delete" data-run-id="${escapeHtml(id)}">🗑</button>
                        </div>
                    </td>
                </tr>`;
            }).join('');
            body.innerHTML = `
            <table class="tw-ws-table">
                <thead><tr>
                    <th>Run ID</th><th>생성</th><th>상태</th><th style="text-align:right">행</th>
                    <th style="text-align:right">override</th><th style="text-align:right">크기</th><th>액션</th>
                </tr></thead>
                <tbody>${rows}</tbody>
            </table>`;
        }

        // Override 표 렌더 (run별)
        function refreshOverridesTable() {
            const body = $('.tw-ws-overrides-body', overlay);
            if (!body) return;
            const overrides = (() => { try { return loadReviewOverrides(); } catch { return {}; } })();
            const runs = (() => { try { return loadBatchRuns(); } catch { return {}; } })();
            const ids = Object.keys(overrides);
            if (!ids.length) {
                body.innerHTML = `<div class="tw-ws-empty">override가 없습니다.</div>`;
                return;
            }
            const rows = ids.sort().map(id => {
                const bucket = overrides[id] || {};
                const n = Object.keys(bucket).length;
                const orphan = !runs[id];
                return `
                <tr class="${orphan ? 'tw-ws-row-orphan' : ''}" data-run-id="${escapeHtml(id)}">
                    <td><div style="font-family:monospace;font-size:11px">${escapeHtml(id)}</div></td>
                    <td style="text-align:right">${n}개</td>
                    <td>${orphan ? '<span class="tw-ws-warn-badge">고아 (run 없음)</span>' : '<span style="color:#4ade80;font-size:11px">✓ run 존재</span>'}</td>
                    <td>
                        <div class="tw-ws-actions">
                            <button type="button" class="tw-btn tw-btn-danger tw-btn-ws-override-clear" data-run-id="${escapeHtml(id)}" title="이 run의 override 전부 삭제">🗑 비우기</button>
                        </div>
                    </td>
                </tr>`;
            }).join('');
            body.innerHTML = `
            <table class="tw-ws-table">
                <thead><tr><th>Run ID</th><th style="text-align:right">개수</th><th>상태</th><th>액션</th></tr></thead>
                <tbody>${rows}</tbody>
            </table>`;
        }

        // IDB 자동 백업 슬롯 표 렌더
        async function refreshSlotsTable() {
            const body = $('.tw-ws-slots-body', overlay);
            if (!body) return;
            body.innerHTML = `<div class="tw-ws-empty">로딩 중…</div>`;
            let all = [];
            try { all = await readAllBackupSlots(); } catch (e) {
                body.innerHTML = `<div class="tw-ws-empty">IDB 접근 실패: ${escapeHtml(String(e?.message || e))}</div>`;
                return;
            }
            if (!all.length) {
                body.innerHTML = `<div class="tw-ws-empty">자동 백업 슬롯이 비어 있습니다.</div>`;
                return;
            }
            all.sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
            const rows = all.map(snap => {
                const slot = snap.slot ?? '?';
                const savedAt = String(snap.savedAt || '').slice(0, 19).replace('T', ' ');
                const trigger = escapeHtml(String(snap.trigger || '?'));
                const sCount = snap.sessions ? Object.keys(snap.sessions).length : 0;
                const oCount = snap.overrides ? Object.values(snap.overrides).reduce((s, b) => s + Object.keys(b || {}).length, 0) : 0;
                const rCount = snap.runs ? Object.keys(snap.runs).length : 0;
                const sizeKb = (() => {
                    try { return (new Blob([JSON.stringify(snap)]).size / 1024).toFixed(1); } catch { return '?'; }
                })();
                return `
                <tr data-slot="${slot}">
                    <td>#${slot}</td>
                    <td>${escapeHtml(savedAt) || '-'}</td>
                    <td>${trigger}</td>
                    <td style="text-align:right">${sCount} / ${rCount} / ${oCount}</td>
                    <td style="text-align:right">${sizeKb} KB</td>
                    <td>
                        <div class="tw-ws-actions">
                            <button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-slot-download" data-slot="${slot}" title="JSON 다운로드">📤</button>
                            <button type="button" class="tw-btn tw-btn-danger tw-btn-ws-slot-restore" data-slot="${slot}" title="이 슬롯으로 LS 통째 덮어쓰기">♻ 복원</button>
                            <button type="button" class="tw-btn tw-btn-danger tw-btn-ws-slot-restore-partial" data-slot="${slot}" title="복원 항목 선택 후 부분 복원">♻ 선택</button>
                        </div>
                    </td>
                </tr>`;
            }).join('');
            body.innerHTML = `
            <table class="tw-ws-table">
                <thead><tr>
                    <th>Slot</th><th>저장 시각</th><th>Trigger</th>
                    <th style="text-align:right">세션 / run / override</th>
                    <th style="text-align:right">크기</th><th>액션</th>
                </tr></thead>
                <tbody>${rows}</tbody>
            </table>`;
        }

        // 워크스페이스 모든 패널 일괄 갱신
        function refreshWorkspaceUi(options = {}) {
            try { refreshSessionStats(options); } catch (e) { dwarn('stats refresh 실패', e); }
            try { refreshStorageTuningControls(); } catch (e) { dwarn('tuning refresh 실패', e); }
            try { refreshRunsTable(); } catch (e) { dwarn('runs refresh 실패', e); }
            try { refreshOverridesTable(); } catch (e) { dwarn('overrides refresh 실패', e); }
            refreshSlotsTable().catch(e => dwarn('slots refresh 실패', e));
        }

        // 워크스페이스 탭 이벤트 wiring을 named helper로 분리.
        function attachWorkspaceHandlers() {
            attachWorkspaceRunsHandlers();
            attachWorkspaceOverridesHandlers();
            attachWorkspaceSlotsHandlers();
            attachWorkspaceActivityHandlers();
            attachRunSessionsPopoverHandlers();
            attachWorkspaceDangerHandlers();
            attachSessionMaintenanceHandlers();
            attachStorageTuningHandlers();
        }

        function refreshStorageTuningControls() {
            const tuning = loadStorageTuning();
            const section = $('.tw-ws-tuning-section', overlay);
            if (!section) return;
            for (const [key, value] of Object.entries(tuning)) {
                const input = section.querySelector(`[data-tuning-key="${key}"]`);
                if (input) input.value = String(value);
                for (const label of $$(`[data-tuning-label="${key}"]`, overlay)) {
                    label.textContent = String(value);
                }
            }
            const pruneBtn = $('.tw-btn-ws-runs-prune', overlay);
            if (pruneBtn) {
                pruneBtn.title = `최근 ${tuning.batchRunsLimit}개를 제외하고 ${tuning.batchRunMaxAgeDays}일 초과된 완료 run을 정리 (활성/실행중 run은 보호)`;
            }
        }

        function readStorageTuningForm() {
            const section = $('.tw-ws-tuning-section', overlay);
            const patch = {};
            if (!section) return patch;
            for (const input of $$('[data-tuning-key]', section)) {
                patch[input.getAttribute('data-tuning-key')] = input.value;
            }
            return patch;
        }

        function attachStorageTuningHandlers() {
            const section = $('.tw-ws-tuning-section', overlay);
            if (!section) return;
            section.addEventListener('click', onStorageTuningClick);
        }

        async function onStorageTuningClick(e) {
            const save = e.target.closest('.tw-btn-storage-tuning-save');
            if (save) {
                const tuning = saveStorageTuning(readStorageTuningForm());
                logActivity('config', '보관/성능 설정 저장', tuning);
                toast('보관/성능 설정을 저장했습니다.', 'success');
                refreshStorageTuningControls();
                refreshSessionStats({ force: true, reason: 'storage-tuning-save' });
                try { startSegmentWatcher(); } catch (_) {}
                return;
            }
            const reset = e.target.closest('.tw-btn-storage-tuning-reset');
            if (reset) {
                const ok = await twConfirm({
                    title: '보관/성능 설정 초기화',
                    message: '세션 TTL, run 보관 수, 감지 간격을 기본값으로 되돌립니다.\n\n계속하시겠습니까?',
                });
                if (!ok) return;
                const tuning = resetStorageTuning();
                logActivity('config', '보관/성능 설정 기본값 복원', tuning);
                toast('보관/성능 설정을 기본값으로 되돌렸습니다.', 'success');
                refreshStorageTuningControls();
                refreshSessionStats({ force: true, reason: 'storage-tuning-reset' });
                try { startSegmentWatcher(); } catch (_) {}
                return;
            }
        }

        // Batch Run 섹션 이벤트 위임
        function attachWorkspaceRunsHandlers() {
            const runsSection = $('.tw-ws-runs-section', overlay);
            if (!runsSection) return;
            runsSection.addEventListener('click', onWorkspaceRunsClick);
        }

        async function onWorkspaceRunsClick(e) {
            const refresh = e.target.closest('.tw-btn-ws-runs-refresh');
            if (refresh) { refreshRunsTable(); refreshSessionStats({ force: true, reason: 'runs-refresh' }); return; }
            const prune = e.target.closest('.tw-btn-ws-runs-prune');
            if (prune) {
                const policy = getBatchRunRetentionPolicy();
                const dry = pruneOldRuns({ ...policy, dryRun: true });
                if (!dry.candidates.length) {
                    toast(`정리 대상 run이 없습니다 (정책: 최근 ${policy.keepRecent}개 유지 / ${policy.maxAgeDays}일 초과 / 활성·실행중 보호).`, 'info');
                    return;
                }
                const sample = dry.candidates.slice(0, 5).map(c => `• ${c.id} (${c.status}, ${c.ageDays}일)`).join('\n');
                const more = dry.candidates.length > 5 ? `\n…외 ${dry.candidates.length - 5}개` : '';
                const ok = await twConfirm({
                    title: '오래된 run 정리',
                    message: `정책: 최근 ${policy.keepRecent}개 유지 / ${policy.maxAgeDays}일 초과 / 활성·실행중 run 보호\n\n` +
                        `정리 대상 ${dry.candidates.length}개:\n${sample}${more}\n\n` +
                        `짝 override + 세션의 importedFromRunId도 함께 정리됩니다.\n계속하시겠습니까?`,
                    danger: true,
                });
                if (!ok) return;
                const r = pruneOldRuns({ ...policy, dryRun: false });
                if (r.saveFailed) {
                    logActivity('error', '오래된 run 정리 실패', { candidates: r.candidates.length, reason: 'saveBatchRuns failed' });
                    toast('정리 실패: batch run 저장에 실패해 관련 override/session/applied 정리를 건너뛰었습니다.', 'error');
                    refreshWorkspaceUi({ force: true, reason: 'runs-prune-failed' });
                    return;
                }
                logActivity('prune', `오래된 run 정리`, {
                    runs: r.removed,
                    overrideRuns: r.removedOverrideRuns,
                    nullifiedSessions: r.nullifiedSessions,
                    appliedEntries: r.removedAppliedEntries,
                });
                toast(`정리 완료: run ${r.removed} / override run ${r.removedOverrideRuns} / 세션 nullify ${r.nullifiedSessions} / applied ${r.removedAppliedEntries}`, 'success');
                invalidateWorkspaceStatsCache('runs-prune');
                refreshWorkspaceUi({ force: true, reason: 'runs-prune' });
                return;
            }
            const act = e.target.closest('.tw-btn-ws-run-activate');
            if (act) {
                const rid = act.getAttribute('data-run-id');
                setActiveBatchRunId(rid);
                syncBatchRunFromLs();
                logActivity('config', `활성 run 변경`, { runId: rid });
                toast(`run ${rid} 활성화`, 'success');
                invalidateWorkspaceStatsCache('active-run-change');
                refreshRunsTable();
                refreshSessionStats({ force: true, reason: 'active-run-change' });
                return;
            }
            const exp = e.target.closest('.tw-btn-ws-run-export');
            if (exp) {
                const rid = exp.getAttribute('data-run-id');
                const runs = loadBatchRuns();
                const overrides = loadReviewOverrides();
                const single = {
                    version: 3,
                    exported: new Date().toISOString(),
                    schemaVersion: CURRENT_SCHEMA_VERSION,
                    batchRuns: { [rid]: _stripRunForBackup(runs[rid] || {}) },
                    overrides: overrides[rid] ? { [rid]: overrides[rid] } : {},
                };
                downloadJson(JSON.stringify(single, null, 2), `tms_run_${rid}_${new Date().toISOString().slice(0,10)}.json`);
                toast(`run ${rid} export 완료`, 'success');
                return;
            }
            const del = e.target.closest('.tw-btn-ws-run-delete');
            if (del) {
                const rid = del.getAttribute('data-run-id');
                await onDeleteRun(rid);
                logActivity('prune', `run 삭제`, { runId: rid });
                invalidateWorkspaceStatsCache('run-delete');
                refreshWorkspaceUi({ force: true, reason: 'run-delete' });
                return;
            }
        }

        // Override 섹션 이벤트 위임
        function attachWorkspaceOverridesHandlers() {
            const overridesSection = $('.tw-ws-overrides-section', overlay);
            if (!overridesSection) return;
            overridesSection.addEventListener('click', onWorkspaceOverridesClick);
        }

        async function onWorkspaceOverridesClick(e) {
            const prune = e.target.closest('.tw-btn-ws-overrides-prune');
            if (prune) {
                const { ws } = getCachedWorkspaceStats({ force: true, reason: 'override-prune-preview' });
                if (ws.orphanOverrideRunCount === 0) {
                    toast('고아 override가 없습니다.', 'info');
                    return;
                }
                const ok = await twConfirm({
                    title: '고아 override 정리',
                    message: `run이 없는 override를 정리합니다.\n\nrun ${ws.orphanOverrideRunCount}개 / override ${ws.orphanOverrideEntryCount}개\n\n계속하시겠습니까?`,
                    danger: true,
                });
                if (!ok) return;
                const r = pruneOrphanOverrides();
                logActivity('prune', `고아 override 정리`, { runs: r.removedRuns, entries: r.removedEntries });
                toast(`정리 완료: run ${r.removedRuns}개 / override ${r.removedEntries}개`, 'success');
                invalidateWorkspaceStatsCache('override-prune');
                refreshOverridesTable();
                refreshSessionStats({ force: true, reason: 'override-prune' });
                return;
            }
            const clr = e.target.closest('.tw-btn-ws-override-clear');
            if (clr) {
                const rid = clr.getAttribute('data-run-id');
                const ok = await twConfirm({
                    title: 'override 비우기',
                    message: `run ${rid} 의 override를 모두 삭제합니다.\n\n계속하시겠습니까?`,
                    danger: true,
                });
                if (!ok) return;
                const n = clearOverridesForRun(rid);
                logActivity('prune', `override 비우기`, { runId: rid, count: n });
                toast(`override ${n}개 삭제됨`, 'success');
                invalidateWorkspaceStatsCache('override-clear');
                refreshOverridesTable();
                refreshSessionStats({ force: true, reason: 'override-clear' });
                // review 패널 열려 있으면 갱신
                if (typeof renderReviewTable === 'function' && currentMainTab === 'review') {
                    try { renderReviewTable(); } catch {}
                }
                return;
            }
        }

        // IDB 슬롯 섹션 이벤트 위임
        function attachWorkspaceSlotsHandlers() {
            const slotsSection = $('.tw-ws-slots-section', overlay);
            if (!slotsSection) return;
            slotsSection.addEventListener('click', onWorkspaceSlotsClick);
        }

        async function onWorkspaceSlotsClick(e) {
            const refresh = e.target.closest('.tw-btn-ws-slots-refresh');
            if (refresh) { refreshSlotsTable(); return; }
            const snap = e.target.closest('.tw-btn-ws-slots-snapshot');
            if (snap) {
                triggerBackupAsync('manual');
                toast('IDB 백업을 시작했습니다 (백그라운드).', 'info');
                setTimeout(() => refreshSlotsTable(), 400);
                return;
            }
            const dl = e.target.closest('.tw-btn-ws-slot-download');
            if (dl) {
                const slot = Number(dl.getAttribute('data-slot'));
                try {
                    const all = await readAllBackupSlots();
                    const s = all.find(x => x && x.slot === slot);
                    if (!s) { toast(`slot ${slot} 비어 있음`, 'warn'); return; }
                    downloadJson(JSON.stringify(s, null, 2), `tms_idb_slot${slot}_${(s.savedAt || '').slice(0,10)}.json`);
                    toast(`slot ${slot} 다운로드`, 'success');
                } catch (err) { toast(`다운로드 실패: ${err.message}`, 'error'); }
                return;
            }
            const rs = e.target.closest('.tw-btn-ws-slot-restore');
            if (rs && !e.target.closest('.tw-btn-ws-slot-restore-partial')) {
                const slot = Number(rs.getAttribute('data-slot'));
                const ok = await twConfirm({
                    title: 'IDB 슬롯 복원',
                    message: `slot ${slot} 의 스냅샷으로 LS의 sessions / overrides / batchRuns 를 통째 덮어씁니다.\n\n현재 데이터는 사라집니다 (복원 직전 IDB에 자동 1회 백업 후 진행).\n\n계속하시겠습니까?`,
                    danger: true,
                });
                if (!ok) return;
                try {
                    // triggerBackupAsync + 200ms sleep 대신 createBackupNow await —
                    //   실제로 모든 backup이 끝난 뒤에만 복원을 진행해서 safety net이 실제로 동작하게 만든다.
                    // pre-restore backup 실패는 조용히 삼키지 않고 사용자 confirm으로 승격.
                    try {
                        await createBackupNow('pre-restore');
                    } catch (be) {
                        dwarn('pre-restore backup 실패', be);
                        const proceed = await twConfirm({
                            title: 'pre-restore 백업 실패',
                            message: `복원 직전 자동 백업을 만들지 못했습니다 (${be.message || be}).\n\nsafety net 없이 그대로 복원을 진행하면 현재 데이터는 되돌릴 수 없습니다.\n\n그래도 계속하시겠습니까?`,
                            danger: true,
                        });
                        if (!proceed) { toast('복원 취소됨 (pre-restore 백업 실패)', 'warn'); return; }
                    }
                    const r = await restoreFromBackupSlot(slot, 'overwrite');
                    logActivity('restore', `IDB 슬롯 복원`, { slot, sessions: r.sessions, runs: r.runs, overrides: r.overrides });
                    toast(`복원 완료: 세션 ${r.sessions} / run ${r.runs} / override ${r.overrides}`, 'success');
                    invalidateWorkspaceStatsCache('slot-restore');
                    refreshWorkspaceUi({ force: true, reason: 'slot-restore' });
                    // 활성 run 메모리 동기화
                    try { syncBatchRunFromLs(); renderBatchRun(); } catch {}
                } catch (err) { toast(`복원 실패: ${err.message}`, 'error'); }
                return;
            }
            // 부분 복원 — 범위 선택 다이얼로그 후 제한된 scope만 덮어씀.
            const rsp = e.target.closest('.tw-btn-ws-slot-restore-partial');
            if (rsp) {
                const slot = Number(rsp.getAttribute('data-slot'));
                let counts = null;
                try {
                    const all = await readAllBackupSlots();
                    const s = all.find(x => x && x.slot === slot);
                    if (!s) { toast(`slot ${slot} 비어 있음`, 'warn'); return; }
                    counts = {
                        sessions: Object.keys(s.sessions || {}).length,
                        runs: Object.keys(s.runs || {}).length,
                        overrides: Object.values(s.overrides || {}).reduce((acc, b) => acc + Object.keys(b || {}).length, 0),
                    };
                } catch (_) { /* counts 없이도 다이얼로그는 열 수 있음 */ }
                const scope = await twChooseRestoreScope({ slot, counts });
                if (!scope) return;
                try {
                    // 부분 복원도 동일하게 사전 백업 await.
                    // 부분 복원도 pre-restore backup 실패를 사용자 confirm으로 승격.
                    try {
                        await createBackupNow('pre-restore');
                    } catch (be) {
                        dwarn('pre-restore backup 실패', be);
                        const proceed = await twConfirm({
                            title: 'pre-restore 백업 실패',
                            message: `부분 복원 직전 자동 백업을 만들지 못했습니다 (${be.message || be}).\n\nsafety net 없이 계속하시겠습니다?`,
                            danger: true,
                        });
                        if (!proceed) { toast('부분 복원 취소됨 (pre-restore 백업 실패)', 'warn'); return; }
                    }
                    const r = await restoreFromBackupSlot(slot, 'overwrite', scope);
                    const picked = [scope.sessions && '세션', scope.runs && 'run', scope.overrides && 'override'].filter(Boolean).join(' / ');
                    logActivity('restore', `IDB 슬롯 부분 복원`, { slot, picked, sessions: r.sessions, runs: r.runs, overrides: r.overrides });
                    toast(`부분 복원 완료(${picked}): 세션 ${r.sessions} / run ${r.runs} / override ${r.overrides}`, 'success');
                    invalidateWorkspaceStatsCache('slot-partial-restore');
                    refreshWorkspaceUi({ force: true, reason: 'slot-partial-restore' });
                    try { syncBatchRunFromLs(); renderBatchRun(); } catch {}
                } catch (err) { toast(`부분 복원 실패: ${err.message}`, 'error'); }
                return;
            }
        }

        // Activity / 감사 로그 섹션 + 콘솔 로그 레벨 토글
        const activitySection = $('.tw-ws-activity-section', overlay);
        function refreshLogLevelButtons() {
            if (!activitySection) return;
            const cur = (() => {
                try {
                    const stored = localStorage.getItem('tms_workflow_log_level');
                    return (stored && LOG_LEVEL_RANK[stored] != null) ? stored : 'warn';
                } catch { return 'warn'; }
            })();
            activitySection.querySelectorAll('.tw-btn-ws-log-level').forEach(b => {
                b.classList.toggle('is-active', b.getAttribute('data-level') === cur);
            });
        }
        function refreshActivityTable() {
            const body = activitySection && $('.tw-ws-activity-body', activitySection);
            if (!body) return;
            const log = getActivityLog();
            if (!log.length) {
                body.innerHTML = `<div class="tw-ws-empty">감사 로그가 비어 있습니다.</div>`;
                return;
            }
            body.innerHTML = log.map(e => {
                const ts = new Date(e.t || 0);
                const tstr = isFinite(ts.getTime()) ? `${String(ts.getMonth()+1).padStart(2,'0')}-${String(ts.getDate()).padStart(2,'0')} ${String(ts.getHours()).padStart(2,'0')}:${String(ts.getMinutes()).padStart(2,'0')}:${String(ts.getSeconds()).padStart(2,'0')}` : '?';
                const cat = String(e.cat || 'misc');
                const meta = e.meta != null ? (typeof e.meta === 'string' ? e.meta : (() => { try { return JSON.stringify(e.meta); } catch { return ''; } })()) : '';
                return `<div class="tw-ws-activity-row">
                    <span class="ts">${escapeHtml(tstr)}</span>
                    <span class="cat cat-${escapeHtml(cat)}">${escapeHtml(cat)}</span>
                    <span class="msg">${escapeHtml(String(e.msg || ''))}${meta ? `<span class="meta">${escapeHtml(meta)}</span>` : ''}</span>
                </div>`;
            }).join('');
        }
        function attachWorkspaceActivityHandlers() {
            if (!activitySection) return;
            activitySection.addEventListener('click', onWorkspaceActivityClick);
        }

        async function onWorkspaceActivityClick(e) {
            const lv = e.target.closest('.tw-btn-ws-log-level');
            if (lv) {
                const level = lv.getAttribute('data-level');
                if (level && LOG_LEVEL_RANK[level] != null) {
                    try { localStorage.setItem('tms_workflow_log_level', level); } catch {}
                    LOG_RANK = LOG_LEVEL_RANK[level];
                    refreshLogLevelButtons();
                    toast(`콘솔 로그 레벨 → ${level}`, 'info');
                    logActivity('config', `로그 레벨 변경 → ${level}`);
                    refreshActivityTable();
                }
                return;
            }
            if (e.target.closest('.tw-btn-ws-activity-refresh')) { refreshActivityTable(); return; }
            if (e.target.closest('.tw-btn-ws-activity-clear')) {
                const ok = await twConfirm({
                    title: '감사 로그 비우기',
                    message: `메모리·LS 의 activity 로그를 모두 지웁니다.\n\n계속하시겠습니까?`,
                    danger: true,
                });
                if (!ok) return;
                clearActivityLog();
                refreshActivityTable();
                toast('감사 로그를 비웠습니다.', 'success');
                return;
            }
        }

        // Run 행 → 채팅 세션 역방향 점프 popover
        function closeRunSessionsPopover() {
            const ex = document.querySelector('.tw-ws-run-sessions-popover');
            if (ex) ex.remove();
        }
        function openRunSessionsPopover(anchor, runId) {
            closeRunSessionsPopover();
            const sessions = findSessionsForRun(runId);
            const pop = document.createElement('div');
            pop.className = 'tw-ws-run-sessions-popover';
            const headHtml = `<div class="head"><span>💬 run ${escapeHtml(runId)} → 세션 (${sessions.length})</span><button type="button" class="tw-btn tw-btn-ghost tw-ws-run-sessions-close" style="font-size:11px;padding:2px 8px">닫기</button></div>`;
            const rowsHtml = sessions.length
                ? sessions.map(s => {
                    const ts = s.updated ? new Date(s.updated).toISOString().slice(0,16).replace('T',' ') : '';
                    return `<a href="#" class="session-row" data-session-id="${escapeHtml(s.stringId)}">
                        <div><span class="sid">${escapeHtml(s.stringId)}</span> <span style="color:#888;font-size:11px">· ${s.msgCount}msg · ${escapeHtml(ts)}</span></div>
                        ${s.lastMsgPreview ? `<div class="preview">${escapeHtml(s.lastMsgPreview)}</div>` : ''}
                    </a>`;
                }).join('')
                : `<div class="tw-ws-empty">관련 세션이 없습니다.</div>`;
            pop.innerHTML = headHtml + rowsHtml;
            const rect = anchor.getBoundingClientRect();
            pop.style.top = `${Math.round(rect.bottom + window.scrollY + 4)}px`;
            pop.style.left = `${Math.round(rect.left + window.scrollX)}px`;
            document.body.appendChild(pop);
            pop.addEventListener('click', (ev) => {
                if (ev.target.closest('.tw-ws-run-sessions-close')) { closeRunSessionsPopover(); return; }
                const row = ev.target.closest('.session-row');
                if (row) {
                    ev.preventDefault();
                    const sid = row.getAttribute('data-session-id');
                    closeRunSessionsPopover();
                    try {
                        // 모달 닫기 (워크스페이스 탭 → 채팅 패널 보이게)
                        // selector 오류 guard — 실제 클래스는 .tw-btn-settings-close.
                        //   popover 점프 도입 시 typo로 모달이 안 닫혀서
                        //   채팅 탭 점프가 처음부터 시각적으로 작동 안 했음.
                        const closeBtn = $('.tw-btn-settings-close', overlay);
                        if (closeBtn) closeBtn.click();
                        if (typeof setMainTab === 'function') setMainTab('chat');
                        try { currentStringId = sid; } catch {}
                        try { if (typeof loadSegmentInfo === 'function') loadSegmentInfo(sid); } catch (e) { dwarn('loadSegmentInfo 실패', e); }
                        try { if (typeof renderChatHistory === 'function') renderChatHistory(); } catch (e) { dwarn('renderChatHistory 실패', e); }
                        logActivity('config', `\uc138\uc158 \uc810\ud504`, { runId, sessionId: sid });
                    } catch (err) { dwarn('\uc138\uc158 \uc810\ud504 \uc2e4\ud328', err); }
                }
            });
            // 외부 클릭으로 닫기
            setTimeout(() => {
                document.addEventListener('click', function offClick(ev) {
                    if (!pop.contains(ev.target) && !ev.target.closest('.tw-btn-ws-run-sessions')) {
                        closeRunSessionsPopover();
                        document.removeEventListener('click', offClick, true);
                    }
                }, true);
            }, 0);
        }
        // runs 섹션에 sessions 버튼 클릭 위임 (capture)
        function attachRunSessionsPopoverHandlers() {
            const runsForSessions = $('.tw-ws-runs-section', overlay);
            if (!runsForSessions) return;
            runsForSessions.addEventListener('click', onRunSessionsPopoverClick);
        }

        function onRunSessionsPopoverClick(e) {
            const btn = e.target.closest('.tw-btn-ws-run-sessions');
            if (!btn || btn.disabled) return;
            e.stopPropagation();
            const rid = btn.getAttribute('data-run-id');
            openRunSessionsPopover(btn, rid);
        }

        // 위험 영역 (Factory Reset)
        function attachWorkspaceDangerHandlers() {
            const dangerSection = $('.tw-ws-danger-section', overlay);
            if (!dangerSection) return;
            dangerSection.addEventListener('click', onWorkspaceDangerClick);
        }

        async function createVerifiedPreResetBackup(label) {
            toast('초기화 전 백업을 만드는 중입니다...', 'info');
            const ok = await preActionBackup(label);
            if (!ok) throw new Error('초기화 전 백업을 만들지 못했습니다.');
            toast('초기화 전 백업 완료. 초기화를 진행합니다.', 'success');
            return true;
        }

        async function onWorkspaceDangerClick(e) {
            const isFull = !!e.target.closest('.tw-btn-ws-danger-reset-full');
            const isWs = !isFull && !!e.target.closest('.tw-btn-ws-danger-reset');
            if (!isFull && !isWs) return;
            const label = isFull ? '전체 초기화 (프롬프트 포함)' : '워크스페이스 초기화';
            const ok = await twConfirm({
                title: `🚨 ${label}`,
                message: `워크스페이스 LS 키${isFull ? ' + 시스템 프롬프트' : ''} 를 모두 삭제합니다.\n\n` +
                    `초기화 전 백업을 먼저 만들고, 성공이 확인된 뒤에만 초기화를 진행합니다.\n` +
                    `백업 실패 시 초기화는 중단됩니다. 이후 IDB 슬롯의 [♻ 복원] 으로 되돌릴 수 있습니다.\n\n` +
                    `정말 진행하시겠습니까?`,
                danger: true,
            });
            if (!ok) return;
            try {
                await createVerifiedPreResetBackup(label);
                const r = factoryResetWorkspace({ includePrompts: isFull });
                logActivity('reset', `${label} 완료`, { keys: r.clearedKeys.length, includePrompts: r.promptsCleared });
                toast(`초기화 완료: ${r.clearedKeys.length} 개 LS 키 삭제`, 'success');
                invalidateWorkspaceStatsCache('workspace-reset');
                refreshWorkspaceUi({ force: true, reason: 'workspace-reset' });
                // 메모리 동기화
                try { syncBatchRunFromLs(); } catch {}
                try { if (typeof renderBatchRun === 'function') renderBatchRun(); } catch {}
            } catch (err) {
                logActivity('error', `${label} 실패`, { msg: String(err && err.message || err) });
                toast(`초기화 실패: ${err.message || err}`, 'error');
            }
        }

        function attachSessionMaintenanceHandlers() {
            const pruneButton = $('.tw-btn-session-prune', overlay);
            if (!pruneButton) return;
            pruneButton.addEventListener('click', onSessionPruneClick);
        }

        function onSessionPruneClick() {
            const removed = pruneExpiredSessions();
            if (removed > 0) {
                toast(`오래된 세션 ${removed}개 삭제됨`, 'success');
            } else {
                toast(`${getStorageTuningValue('sessionTtlDays')}일 이상 된 세션이 없습니다.`, 'info');
            }
            invalidateWorkspaceStatsCache('session-prune');
            refreshSessionStats({ force: true, reason: 'session-prune' });
        }

        attachWorkspaceHandlers();

        // export 체크박스 매트릭스 + 프리셋
        const exportMatrix = $('.tw-ws-export-matrix', overlay);
