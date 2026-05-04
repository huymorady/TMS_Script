
    // ========================================================================
    // §8  IndexedDB ring 백업 — v0.7.7 (#12)
    // - 5 slot ring buffer. nextSlot은 LS에 보관(IDB 실패 시에도 진행).
    // - snapshot 내용: sessions(전체) + overrides(전체) + runs(메타+parsed only, raw 제외)
    // - trigger: override 누적 N회, 또는 phase45 완료, 또는 수동.
    // - restore: LS의 sessions/runs/overrides가 모두 비어 있을 때만 prompt.
    // ========================================================================
    let _backupDbPromise = null;
    function openBackupDb() {
        if (_backupDbPromise) return _backupDbPromise;
        if (typeof indexedDB === 'undefined') {
            return Promise.reject(new Error('IndexedDB unavailable'));
        }
        const openPromise = new Promise((resolve, reject) => {
            let req;
            try { req = indexedDB.open(BACKUP_DB_NAME, BACKUP_DB_VERSION); }
            catch (e) { reject(e); return; }
            req.onupgradeneeded = (ev) => {
                const db = ev.target.result;
                if (!db.objectStoreNames.contains(BACKUP_STORE)) {
                    db.createObjectStore(BACKUP_STORE, { keyPath: 'slot' });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error || new Error('IDB open failed'));
            req.onblocked = () => reject(new Error('IDB open blocked'));
        });
        _backupDbPromise = openPromise;
        // v0.8.8: 실패한 open promise는 캐시에 남기지 않는다.
        // 브라우저/사이트 상태가 회복된 뒤 다음 백업/복원 호출에서 다시 열 수 있게 한다.
        openPromise.catch(() => {
            if (_backupDbPromise === openPromise) _backupDbPromise = null;
        });
        return openPromise;
    }

    function settleIdbOnce(resolve, reject, timerRef) {
        let settled = false;
        return (ok, value) => {
            if (settled) return;
            settled = true;
            if (timerRef && timerRef.id) clearTimeout(timerRef.id);
            if (ok) resolve(value);
            else reject(value);
        };
    }

    function _idbReq(req, { label = 'IDB request', timeoutMs = IDB_REQUEST_TIMEOUT_MS } = {}) {
        return new Promise((resolve, reject) => {
            const timerRef = { id: null };
            const settle = settleIdbOnce(resolve, reject, timerRef);
            timerRef.id = setTimeout(() => {
                settle(false, new Error(`${label} timed out after ${timeoutMs}ms`));
            }, timeoutMs);
            try {
                req.onsuccess = () => settle(true, req.result);
                req.onerror = () => settle(false, req.error || new Error(`${label} failed`));
            } catch (e) {
                settle(false, e);
            }
        });
    }

    async function writeBackupSlot(snapshot) {
        const db = await openBackupDb();
        return new Promise((resolve, reject) => {
            const timerRef = { id: null };
            const settle = settleIdbOnce(resolve, reject, timerRef);
            timerRef.id = setTimeout(() => {
                settle(false, new Error(`IDB backup transaction timed out after ${IDB_TRANSACTION_TIMEOUT_MS}ms`));
            }, IDB_TRANSACTION_TIMEOUT_MS);
            try {
                const tx = db.transaction(BACKUP_STORE, 'readwrite');
                tx.oncomplete = () => settle(true, snapshot.slot);
                tx.onerror = () => settle(false, tx.error || new Error('IDB backup transaction failed'));
                tx.onabort = () => settle(false, tx.error || new Error('IDB backup transaction aborted'));
                const putReq = tx.objectStore(BACKUP_STORE).put(snapshot);
                putReq.onerror = () => settle(false, putReq.error || tx.error || new Error('IDB backup put failed'));
            } catch (e) {
                settle(false, e);
            }
        });
    }

    async function readAllBackupSlots() {
        const db = await openBackupDb();
        let req;
        try {
            const tx = db.transaction(BACKUP_STORE, 'readonly');
            req = tx.objectStore(BACKUP_STORE).getAll();
        } catch (e) {
            throw e;
        }
        const all = await _idbReq(req, { label: 'IDB backup getAll' });
        return Array.isArray(all) ? all : [];
    }

    function parseBackupSavedAt(snapshot) {
        const t = Date.parse(snapshot && snapshot.savedAt || '');
        return Number.isFinite(t) ? t : 0;
    }

    async function getLatestBackupSnapshot() {
        const all = await readAllBackupSlots().catch(() => []);
        if (!all.length) return null;
        all.sort((a, b) => parseBackupSavedAt(b) - parseBackupSavedAt(a)
            || Number(b && b.slot || 0) - Number(a && a.slot || 0));
        return all[0];
    }

    function _stripRunForBackup(run, { includeRaw = false } = {}) {
        if (!run || typeof run !== 'object') return run;
        const out = { ...run };
        if (includeRaw) return out;
        // raw segments: 무겁고 서버에서 다시 받을 수 있음 — 백업 제외
        delete out.segments;
        // v0.7.42: verbose prompt 로그는 디버깅 전용이므로 백업에서 제외.
        delete out.promptLog;
        // phase raw text도 제외 (parsed 만 보존)
        for (const k of ['phase12', 'phase3', 'phase45']) {
            if (out[k] && typeof out[k] === 'object') {
                const phase = { ...out[k] };
                delete phase.raw;
                out[k] = phase;
            }
        }
        return out;
    }

    function buildBackupSnapshot(trigger = 'manual', options = {}) {
        const sessions = (() => { try { return loadSessions(); } catch { return {}; } })();
        const overrides = (() => { try { return loadReviewOverrides(); } catch { return {}; } })();
        const runsRaw = (() => { try { return loadBatchRuns(); } catch { return {}; } })();
        const runs = {};
        for (const [id, r] of Object.entries(runsRaw)) {
            runs[id] = _stripRunForBackup(r, options);
        }
        return {
            // slot은 호출부에서 결정
            savedAt: new Date().toISOString(),
            schemaVersion: CURRENT_SCHEMA_VERSION,
            trigger: String(trigger),
            sessions,
            overrides,
            runs,
        };
    }

    function _nextBackupSlot() {
        const cur = Number(lsGet(LS_KEYS.BACKUP_NEXT_SLOT, 0)) || 0;
        const slot = ((cur % BACKUP_SLOT_COUNT) + BACKUP_SLOT_COUNT) % BACKUP_SLOT_COUNT;
        lsSet(LS_KEYS.BACKUP_NEXT_SLOT, (slot + 1) % BACKUP_SLOT_COUNT);
        return slot;
    }

    // fire-and-forget. 실패해도 운영에는 영향 없음 (LS가 source of truth).
    // v0.7.21 (#B1): backup 완료 근거가 필요한 경로는 await 가능한
    //   버전을 쓰도록 분리. 내부 IDB write Promise를 돌려준다.
    //   실패 시 호출부에서 reset/위험 액션을 중단할 수 있도록 throw.
    async function createBackupNow(trigger = 'manual') {
        const snap = buildBackupSnapshot(trigger);
        snap.slot = _nextBackupSlot();
        await writeBackupSlot(snap);
        return snap.slot;
    }

    function triggerBackupAsync(trigger = 'manual') {
        try {
            const snap = buildBackupSnapshot(trigger);
            snap.slot = _nextBackupSlot();
            // v0.7.21 (#B1): fire-and-forget 경로. await 가 필요하면 createBackupNow 사용.
            return writeBackupSlot(snap)
                .then(() => { dverbose(`backup slot ${snap.slot} 작성 (${trigger})`); return snap.slot; })
                .catch((e) => { dwarn('IDB backup 실패', e); throw e; });
        } catch (e) {
            dwarn('backup snapshot 빌드 실패', e);
            return Promise.reject(e);
        }
    }

    function _bumpOverrideWriteCounter() {
        const cur = Number(lsGet(LS_KEYS.OVERRIDE_WRITE_COUNTER, 0)) || 0;
        const next = cur + 1;
        if (next >= OVERRIDE_BACKUP_THRESHOLD) {
            lsSet(LS_KEYS.OVERRIDE_WRITE_COUNTER, 0);
            triggerBackupAsync('override-batch');
        } else {
            lsSet(LS_KEYS.OVERRIDE_WRITE_COUNTER, next);
        }
    }

    // v0.7.23 (#C2-P1-13): 세션 쓰기 N회마다 백업 trigger.
    //   원래 override 변경만 카운트해서 chat-only 워크플로우에서는 백업이 안 돌았음.
    function _bumpSessionWriteCounter() {
        const cur = Number(lsGet(LS_KEYS.SESSION_WRITE_COUNTER, 0)) || 0;
        const next = cur + 1;
        const threshold = getStorageTuningValue('sessionBackupThreshold');
        if (next >= threshold) {
            lsSet(LS_KEYS.SESSION_WRITE_COUNTER, 0);
            triggerBackupAsync('session-batch');
        } else {
            lsSet(LS_KEYS.SESSION_WRITE_COUNTER, next);
        }
    }

    // v0.7.18 (#2): 복원된 run은 segments가 빠져 있어 재실행 가드(L5258 phase12Btn disable)로 막힌다.
    //   사용자에게 "이 run은 복원본 — 결과 보관용"이라고 한 눈에 보이게 run에 플래그 주입.
    //   header 칩은 renderBatchRunHeader에서 렌더링.
    function _markRunsAsRestored(runs) {
        if (!runs || typeof runs !== 'object') return runs;
        const stamp = new Date().toISOString();
        for (const id of Object.keys(runs)) {
            const r = runs[id];
            if (!r || typeof r !== 'object') continue;
            if (!Array.isArray(r.segments) || !r.segments.length) {
                r.restoredFromBackup = true;
                r.restoredAt = stamp;
            }
        }
        return runs;
    }

    // v0.7.9: 특정 슬롯에서 강제 복원 (수동 트리거). 호출부에서 confirm 책임.
    // mode: 'overwrite' (기본 — LS 통째 교체) | 'merge' (슬롯이 가진 키만 덮어씀)
    // v0.7.24 (#C3-P1-14): scope 인자로 부분 복원 지원. 기본값은 전체 true (기존 동작 호환).
    async function restoreFromBackupSlot(slot, mode = 'overwrite', scope = { sessions: true, overrides: true, runs: true }) {
        const sc = {
            sessions: scope?.sessions !== false,
            overrides: scope?.overrides !== false,
            runs: scope?.runs !== false,
        };
        if (!sc.sessions && !sc.overrides && !sc.runs) {
            throw new Error('복원할 항목을 하나 이상 선택하세요.');
        }
        const all = await readAllBackupSlots();
        const snap = all.find(s => s && s.slot === slot);
        if (!snap) throw new Error(`slot ${slot} 비어 있음`);
        // v0.7.18 (#3): 복원 시 전체 보존. (#2): segments 누락 run에 플래그.
        const restoredRuns = _markRunsAsRestored({ ...(snap.runs || {}) });
        // v0.7.35 (#D9-P1-5): _priorSnapshot pattern.
        //   기존엔 첫 save 실패 후 throw만 했고, 두 번째/세 번째 save 실패는 throw 시점에
        //   이미 LS가 부분 변경된 상태였다. 사전 스냅 후 어떤 단계 실패든 prior로 되돌린다.
        const _priorSnapshot = {
            sessions: sc.sessions ? loadSessions() : null,
            overrides: sc.overrides ? loadReviewOverrides() : null,
            batchRuns: sc.runs ? loadBatchRuns() : null,
        };
        function _rollbackRestore(reason) {
            try {
                if (_priorSnapshot.sessions !== null) saveSessions(_priorSnapshot.sessions);
                if (_priorSnapshot.overrides !== null) saveReviewOverrides(_priorSnapshot.overrides);
                if (_priorSnapshot.batchRuns !== null) saveBatchRuns(_priorSnapshot.batchRuns, { skipGc: true });
                try { logActivity('warn', `IDB restore rollback: ${reason}`); } catch (_) {}
            } catch (e) {
                try { logActivity('error', `IDB restore rollback 자체 실패: ${e.message}`); } catch (_) {}
            }
        }
        // v0.7.19 (#3): 저장 실패 감지 — skipGc로 11건+ 복원시 quota 가능성 ↑. 실패 시 throw로 호출부에 알림.
        // v0.7.21 (#B3): 부분 복원/부분 손실 방지 — 가장 큰 batchRuns를 먼저 저장해
        //   quota 실패 시 sessions/overrides가 이미 덮이는 일 없이 롤백. 단,
        //   merge 모드에서 snap.runs가 없으면 batchRuns step을 건너뛴다.
        let runsOk = true;
        if (mode === 'overwrite') {
            if (sc.runs) {
                runsOk = saveBatchRuns(restoredRuns, { skipGc: true });
                if (!runsOk) {
                    try { logActivity('error', `IDB 복원(overwrite): batch run 저장 실패 — sessions/overrides 복원 중단 slot=${slot}`, { runs: Object.keys(restoredRuns).length }); } catch (_) {}
                    _rollbackRestore('saveBatchRuns 실패 (overwrite)');
                    throw new Error('batch run 저장 실패 — 변경 사항은 롤백되었습니다. 오래된 run 정리 후 다시 시도하세요.');
                }
                // v0.7.37 (#D11-P3): overwrite는 기존 runs 집합을 통째로 교체하므로
                //   사라진 runId를 가리키던 applied-from-batch 기록을 같이 정리.
                try { pruneAppliedFromBatchOrphans(new Set(Object.keys(restoredRuns))); } catch (e) { dwarn('IDB 복원(overwrite): applied orphan 정리 실패', e); }
            }
            const sOk = sc.sessions ? saveSessions(snap.sessions || {}) : true;
            const oOk = sc.overrides ? saveReviewOverrides(snap.overrides || {}) : true;
            if (!sOk || !oOk) {
                try { logActivity('error', `IDB 복원(overwrite): sessions/overrides 저장 실패 slot=${slot}`, { sOk, oOk }); } catch (_) {}
                _rollbackRestore('saveSessions/saveReviewOverrides 실패 (overwrite)');
                throw new Error('sessions/overrides 저장 실패 — 변경 사항은 롤백되었습니다.');
            }
        } else {
            // merge: 슬롯이 가진 키만 덮어씀
            if (sc.runs && snap.runs) {
                runsOk = saveBatchRuns({ ...loadBatchRuns(), ...restoredRuns }, { skipGc: true });
                if (!runsOk) {
                    try { logActivity('error', `IDB 복원(merge): batch run 저장 실패 — sessions/overrides merge 중단 slot=${slot}`, { runs: Object.keys(restoredRuns).length }); } catch (_) {}
                    _rollbackRestore('saveBatchRuns 실패 (merge)');
                    throw new Error('batch run 저장 실패 — 변경 사항은 롤백되었습니다. 오래된 run 정리 후 다시 시도하세요.');
                }
            }
            if (sc.sessions && snap.sessions) {
                const ok = saveSessions({ ...loadSessions(), ...snap.sessions });
                if (!ok) {
                    try { logActivity('error', `IDB 복원(merge): sessions 저장 실패 slot=${slot}`); } catch (_) {}
                    _rollbackRestore('saveSessions 실패 (merge)');
                    throw new Error('sessions 저장 실패 — 변경 사항은 롤백되었습니다.');
                }
            }
            if (sc.overrides && snap.overrides) {
                const cur = loadReviewOverrides();
                const merged = { ...cur };
                for (const [rid, b] of Object.entries(snap.overrides)) {
                    merged[rid] = { ...(merged[rid] || {}), ...b };
                }
                const ok = saveReviewOverrides(merged);
                if (!ok) {
                    try { logActivity('error', `IDB 복원(merge): overrides 저장 실패 slot=${slot}`); } catch (_) {}
                    _rollbackRestore('saveReviewOverrides 실패 (merge)');
                    throw new Error('overrides 저장 실패 — 변경 사항은 롤백되었습니다.');
                }
            }
        }
        return {
            sessions: sc.sessions ? Object.keys(snap.sessions || {}).length : 0,
            overrides: sc.overrides ? Object.values(snap.overrides || {}).reduce((s, b) => s + Object.keys(b || {}).length, 0) : 0,
            runs: sc.runs ? Object.keys(snap.runs || {}).length : 0,
            scope: sc,
        };
    }

    // 모달 진입 시 호출. LS가 비어 있고 IDB에 백업이 있을 때만 사용자에게 복원 prompt.
    async function maybeRestoreFromBackup() {
        let sessions = {}, overrides = {}, runs = {};
        try { sessions = loadSessions(); } catch {}
        try { overrides = loadReviewOverrides(); } catch {}
        try { runs = loadBatchRuns(); } catch {}
        const lsEmpty = !Object.keys(sessions).length
            && !Object.keys(overrides).length
            && !Object.keys(runs).length;
        if (!lsEmpty) return false;
        const snap = await getLatestBackupSnapshot().catch(() => null);
        if (!snap) return false;
        const sCount = snap.sessions ? Object.keys(snap.sessions).length : 0;
        const oCount = snap.overrides ? Object.keys(snap.overrides).length : 0;
        const rCount = snap.runs ? Object.keys(snap.runs).length : 0;
        if (sCount + oCount + rCount === 0) return false;
        const ok = await twConfirm({
            title: 'IDB 백업 복원',
            message: `로컬 저장소가 비어 있는데 IDB에 백업이 남아 있습니다 (${snap.savedAt?.slice(0, 19) || '?'}, trigger=${snap.trigger}).\n`
                + `복원: 세션 ${sCount}개 / override ${oCount}개 / run ${rCount}개\n\n`
                + '복원하시겠습니까? (취소하면 빈 상태로 진행)',
        });
        if (!ok) return false;
        // v0.7.35 (#D9-P1-5): _priorSnapshot pattern.
        //   사전 조건상 LS는 비어 있지만, 호출 사이의 race로 다른 탭/스크립트가 채웠을 수 있다.
        //   안전하게 prior 캡처 후 어떤 단계 실패든 복원한다.
        const _priorSnapshot = {
            sessions: loadSessions(),
            overrides: loadReviewOverrides(),
            batchRuns: loadBatchRuns(),
        };
        function _rollbackAutoRestore(reason) {
            try {
                saveSessions(_priorSnapshot.sessions);
                saveReviewOverrides(_priorSnapshot.overrides);
                saveBatchRuns(_priorSnapshot.batchRuns, { skipGc: true });
                try { logActivity('warn', `IDB auto-restore rollback: ${reason}`); } catch (_) {}
            } catch (e) {
                try { logActivity('error', `IDB auto-restore rollback 자체 실패: ${e.message}`); } catch (_) {}
            }
        }
        try {
            // v0.7.30 (#D4-P1-5): 자동 복원도 sessions/overrides save 반환값 점검.
            if (snap.sessions) {
                const sOk = saveSessions(snap.sessions);
                if (!sOk) { _rollbackAutoRestore('saveSessions 실패'); throw new Error('sessions 저장 실패 — LS 용량 초과 가능성. 변경 사항은 롤백되었습니다.'); }
            }
            if (snap.overrides) {
                const oOk = saveReviewOverrides(snap.overrides);
                if (!oOk) { _rollbackAutoRestore('saveReviewOverrides 실패'); throw new Error('overrides 저장 실패 — LS 용량 초과 가능성. 변경 사항은 롤백되었습니다.'); }
            }
            // v0.7.18 (#2,#3): 복원본 run에 플래그 + 전체 보존 (최근 10개 잘림 방지)
            // v0.7.19 (#3): 저장 실패 감지
            if (snap.runs) {
                const runsOk = saveBatchRuns(_markRunsAsRestored({ ...snap.runs }), { skipGc: true });
                if (!runsOk) {
                    try { logActivity('error', `IDB auto-restore: batch run 저장 실패 (LS quota?)`, { runs: rCount }); } catch (_) {}
                    _rollbackAutoRestore('saveBatchRuns 실패');
                    throw new Error('batch run 저장 실패 — LS 용량 초과 가능성. 변경 사항은 롤백되었습니다.');
                }
                // v0.7.37 (#D11-P3): auto-restore도 overwrite와 동일하게 orphan applied 정리.
                //   사전 LS empty 가드는 sessions/overrides/runs만 보고 applied-from-batch는 안 본다.
                try { pruneAppliedFromBatchOrphans(new Set(Object.keys(snap.runs))); } catch (e) { dwarn('IDB auto-restore: applied orphan 정리 실패', e); }
            }
            toast(`IDB 백업 복원: 세션 ${sCount} / override ${oCount} / run ${rCount}`, 'success');
            return true;
        } catch (e) {
            derror('IDB 복원 실패', e);
            toast(`복원 실패: ${e.message}`, 'error');
            return false;
        }
    }
