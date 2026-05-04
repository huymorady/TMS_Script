
    // ========================================================================
    // applied-from-batch 추적 (textarea가 배치 자동 적용분인지 식별)
    // ========================================================================
    // 짧은 동기 해시 (djb2 32-bit). crypto.subtle은 비동기·과대 — 여기선 변경 감지만 하므로 충돌 무시 가능.
    function hashTextShort(s) {
        const str = String(s ?? '');
        let h = 5381;
        for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
        return (h >>> 0).toString(36);
    }
    function loadAppliedFromBatch() {
        return lsGet(LS_KEYS.APPLIED_FROM_BATCH, {});
    }
    function saveAppliedFromBatch(map) {
        lsSet(LS_KEYS.APPLIED_FROM_BATCH, map);
    }
    function recordAppliedFromBatch(stringId, runId, phase, text) {
        const map = loadAppliedFromBatch();
        map[normalizeId(stringId)] = {
            runId: runId || null,
            appliedAt: new Date().toISOString(),
            phase: phase || 'phase3',
            hash: hashTextShort(text),
            textLength: String(text ?? '').length,
            text: String(text ?? ''),
        };
        saveAppliedFromBatch(map);
    }
    function clearAppliedFromBatch(stringId) {
        const map = loadAppliedFromBatch();
        if (map[normalizeId(stringId)] !== undefined) {
            delete map[normalizeId(stringId)];
            saveAppliedFromBatch(map);
        }
    }
    // v0.7.36 (#D10-P2): runId가 사라지면(GC/삭제) 해당 run으로 적용된 applied 기록도
    //   같이 정리한다. 남겨두면 staleness 검사가 사라진 run을 참조하려다 false alarm.
    function clearAppliedFromBatchByRunId(runId) {
        if (!runId) return 0;
        const map = loadAppliedFromBatch();
        let removed = 0;
        for (const key of Object.keys(map)) {
            if (map[key] && map[key].runId === runId) {
                delete map[key];
                removed += 1;
            }
        }
        if (removed > 0) saveAppliedFromBatch(map);
        return removed;
    }
    // v0.7.37 (#D11-P3): restore/import overwrite 후 orphan applied 기록 정리.
    //   skipGc:true 경로(restoreFromBackupSlot, importSessionsJson, maybeRestoreFromBackup)는
    //   saveBatchRuns 내부 GC가 돌지 않아 이전 runId를 참조하던 applied-from-batch 항목이
    //   orphan으로 남는다. 새 runs 키 집합만 살리고 나머지는 정리한다.
    function pruneAppliedFromBatchOrphans(allowedRunIds) {
        const allowed = (allowedRunIds instanceof Set)
            ? allowedRunIds
            : new Set(Array.isArray(allowedRunIds) ? allowedRunIds : Object.keys(allowedRunIds || {}));
        const map = loadAppliedFromBatch();
        let removed = 0;
        for (const key of Object.keys(map)) {
            const rid = map[key]?.runId;
            // runId가 비어있는 legacy 항목은 그대로 둔다 (어떤 run 소속인지 알 수 없음).
            if (rid && !allowed.has(rid)) {
                delete map[key];
                removed += 1;
            }
        }
        if (removed > 0) saveAppliedFromBatch(map);
        return removed;
    }
    function getAppliedFromBatch(stringId) {
        const map = loadAppliedFromBatch();
        return map[normalizeId(stringId)] || null;
    }
