
    // ========================================================================
    // §11 applied-from-batch 추적 (textarea가 배치 자동 적용분인지 식별)
    // ========================================================================
    // 짧은 동기 해시 (djb2 32-bit). crypto.subtle은 비동기·과대 — 여기선 변경 감지만 하므로 충돌 무시 가능.
    function hashTextShort(s) {
        const str = String(s ?? '');
        let h = 5381;
        for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
        return (h >>> 0).toString(36);
    }
    const APPLIED_FROM_BATCH_RECORD_VERSION = 2;
    function isPlainRecord(value) {
        return !!(value && typeof value === 'object' && !Array.isArray(value));
    }
    function normalizeAppliedTextLength(value, fallbackText) {
        const n = Number(value);
        if (Number.isFinite(n) && n >= 0) return Math.round(n);
        return typeof fallbackText === 'string' ? fallbackText.length : null;
    }
    function normalizeAppliedRunId(value) {
        const s = String(value == null ? '' : value).trim();
        return s ? s : null;
    }
    function normalizeAppliedFromBatchRecord(entry) {
        const migratedAt = new Date().toISOString();
        if (typeof entry === 'string') {
            return {
                record: {
                    schemaVersion: APPLIED_FROM_BATCH_RECORD_VERSION,
                    runId: null,
                    runIdMissingReason: 'legacy_text_record',
                    appliedAt: null,
                    phase: 'legacy',
                    hash: hashTextShort(entry),
                    textLength: entry.length,
                    migratedAt,
                },
                changed: true,
            };
        }
        if (!isPlainRecord(entry)) return { record: null, changed: true };

        const text = typeof entry.text === 'string' ? entry.text : null;
        const hash = (typeof entry.hash === 'string' && entry.hash)
            ? entry.hash
            : (text !== null ? hashTextShort(text) : '');
        const textLength = normalizeAppliedTextLength(entry.textLength, text);
        if (!hash || textLength === null) return { record: null, changed: true };

        const runId = normalizeAppliedRunId(entry.runId);
        const record = {
            schemaVersion: APPLIED_FROM_BATCH_RECORD_VERSION,
            runId,
            runIdMissingReason: runId ? null : String(entry.runIdMissingReason || 'legacy_or_missing').slice(0, 80),
            appliedAt: typeof entry.appliedAt === 'string' ? entry.appliedAt : null,
            phase: entry.phase ? String(entry.phase) : 'phase3',
            hash,
            textLength,
        };
        if (typeof entry.migratedAt === 'string') record.migratedAt = entry.migratedAt;
        else if (entry.schemaVersion !== APPLIED_FROM_BATCH_RECORD_VERSION || Object.prototype.hasOwnProperty.call(entry, 'text')) record.migratedAt = migratedAt;

        const changed = entry.schemaVersion !== record.schemaVersion ||
            entry.runId !== record.runId ||
            entry.runIdMissingReason !== record.runIdMissingReason ||
            entry.appliedAt !== record.appliedAt ||
            String(entry.phase || 'phase3') !== record.phase ||
            entry.hash !== record.hash ||
            Number(entry.textLength) !== record.textLength ||
            Object.prototype.hasOwnProperty.call(entry, 'text');
        return { record, changed };
    }
    function normalizeAppliedFromBatchMap(raw) {
        const source = isPlainRecord(raw) ? raw : {};
        let changed = source !== raw;
        const map = {};
        let migratedCount = 0;
        let droppedCount = 0;
        for (const [key, entry] of Object.entries(source)) {
            const id = normalizeId(key);
            if (!id) {
                changed = true;
                droppedCount++;
                continue;
            }
            const normalized = normalizeAppliedFromBatchRecord(entry);
            if (!normalized.record) {
                changed = true;
                droppedCount++;
                continue;
            }
            map[id] = normalized.record;
            if (String(id) !== String(key) || normalized.changed) {
                changed = true;
                migratedCount++;
            }
        }
        return { map, changed, migratedCount, droppedCount };
    }
    function migrateAppliedFromBatchStorage() {
        const raw = lsGet(LS_KEYS.APPLIED_FROM_BATCH, {});
        const result = normalizeAppliedFromBatchMap(raw);
        if (result.changed) {
            lsSet(LS_KEYS.APPLIED_FROM_BATCH, result.map);
            try {
                logActivity('cleanup', 'applied-from-batch 저장 구조 마이그레이션', {
                    migrated: result.migratedCount,
                    dropped: result.droppedCount,
                    version: APPLIED_FROM_BATCH_RECORD_VERSION,
                });
            } catch (_) {}
        }
        return result;
    }
    function loadAppliedFromBatch() {
        return migrateAppliedFromBatchStorage().map;
    }
    function saveAppliedFromBatch(map) {
        const normalized = normalizeAppliedFromBatchMap(map);
        lsSet(LS_KEYS.APPLIED_FROM_BATCH, normalized.map);
    }
    function buildAppliedFromBatchRecord(runId, phase, text) {
        const body = String(text ?? '');
        const rid = normalizeAppliedRunId(runId);
        return {
            schemaVersion: APPLIED_FROM_BATCH_RECORD_VERSION,
            runId: rid,
            runIdMissingReason: rid ? null : 'missing_at_write',
            appliedAt: new Date().toISOString(),
            phase: phase || 'phase3',
            hash: hashTextShort(body),
            textLength: body.length,
        };
    }
    function recordAppliedFromBatch(stringId, runId, phase, text) {
        const map = loadAppliedFromBatch();
        map[normalizeId(stringId)] = buildAppliedFromBatchRecord(runId, phase, text);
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
    function assertRunIdSet(allowedRunIds) {
        if (!(allowedRunIds instanceof Set)) {
            throw new TypeError('pruneAppliedFromBatchOrphans requires a Set of allowed runIds.');
        }
        return allowedRunIds;
    }
    function pruneAppliedFromBatchOrphans(allowedRunIds) {
        const allowed = assertRunIdSet(allowedRunIds);
        const map = loadAppliedFromBatch();
        let removed = 0;
        for (const key of Object.keys(map)) {
            const rid = map[key]?.runId;
            // runId가 비어있는 v2 항목은 reason만 남기고 보존한다 (어떤 run 소속인지 알 수 없음).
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
    function getAppliedFromBatchTextState(record, currentText) {
        if (!record) return 'unknown';
        const text = String(currentText ?? '');
        if (typeof record.text === 'string') {
            return text === record.text ? 'ok' : 'drifted';
        }
        if (typeof record.hash === 'string' && Number.isFinite(Number(record.textLength))) {
            return text.length === Number(record.textLength) && hashTextShort(text) === record.hash
                ? 'ok'
                : 'drifted';
        }
        return 'unknown';
    }
