
    // ========================================================================
    // §12 리뷰 탭 인라인 수정 override (run+id 키, phase 데이터는 불변 유지)
    // ========================================================================
    const REVIEW_OVERRIDE_ENTRY_VERSION = 2;
    function isReviewOverrideObject(value) {
        return !!(value && typeof value === 'object' && !Array.isArray(value));
    }
    function normalizeReviewOverrideEntry(entry) {
        const migratedAt = new Date().toISOString();
        if (typeof entry === 'string') {
            return {
                entry: {
                    schemaVersion: REVIEW_OVERRIDE_ENTRY_VERSION,
                    text: entry,
                    updatedAt: Date.now(),
                    migratedAt,
                },
                changed: true,
            };
        }
        if (!isReviewOverrideObject(entry) || typeof entry.text !== 'string') {
            return { entry: null, changed: true };
        }
        const updatedAt = Number(entry.updatedAt);
        const normalized = {
            schemaVersion: REVIEW_OVERRIDE_ENTRY_VERSION,
            text: entry.text,
            updatedAt: Number.isFinite(updatedAt) ? updatedAt : Date.now(),
        };
        if (typeof entry.migratedAt === 'string') normalized.migratedAt = entry.migratedAt;
        else if (entry.schemaVersion !== REVIEW_OVERRIDE_ENTRY_VERSION || !Number.isFinite(updatedAt)) normalized.migratedAt = migratedAt;

        const changed = entry.schemaVersion !== normalized.schemaVersion ||
            entry.text !== normalized.text ||
            Number(entry.updatedAt) !== normalized.updatedAt;
        return { entry: normalized, changed };
    }
    function normalizeReviewOverridesMap(raw) {
        const source = isReviewOverrideObject(raw) ? raw : {};
        let changed = source !== raw;
        const out = {};
        let migratedCount = 0;
        let droppedCount = 0;
        for (const [runId, bucket] of Object.entries(source)) {
            if (!isReviewOverrideObject(bucket)) {
                changed = true;
                droppedCount++;
                continue;
            }
            const nextBucket = {};
            for (const [stringId, entry] of Object.entries(bucket)) {
                const id = normalizeId(stringId);
                if (!id) {
                    changed = true;
                    droppedCount++;
                    continue;
                }
                const normalized = normalizeReviewOverrideEntry(entry);
                if (!normalized.entry) {
                    changed = true;
                    droppedCount++;
                    continue;
                }
                nextBucket[id] = normalized.entry;
                if (String(id) !== String(stringId) || normalized.changed) {
                    changed = true;
                    migratedCount++;
                }
            }
            if (Object.keys(nextBucket).length) out[runId] = nextBucket;
            else if (Object.keys(bucket).length) changed = true;
        }
        return { map: out, changed, migratedCount, droppedCount };
    }
    function migrateReviewOverridesStorage() {
        const raw = lsGet(LS_KEYS.REVIEW_OVERRIDES, {});
        const result = normalizeReviewOverridesMap(raw);
        if (result.changed) {
            lsSet(LS_KEYS.REVIEW_OVERRIDES, result.map);
            try {
                logActivity('cleanup', 'review override 저장 구조 마이그레이션', {
                    migrated: result.migratedCount,
                    dropped: result.droppedCount,
                    version: REVIEW_OVERRIDE_ENTRY_VERSION,
                });
            } catch (_) {}
        }
        return result;
    }
    function loadReviewOverrides() {
        // 객체 구조 가드와 레거시 string entry 승격을 통해 저장 형식을 안전하게 맞춘다.
        return migrateReviewOverridesStorage().map;
    }
    function saveReviewOverrides(map) {
        // 저장 성공/실패를 호출부에 전파해 UI가 실패를 성공처럼 처리하지 않게 한다.
        return lsSet(LS_KEYS.REVIEW_OVERRIDES, normalizeReviewOverridesMap(map).map);
    }
    function getReviewOverride(runId, stringId) {
        if (!runId) return null;
        const all = loadReviewOverrides();
        const bucket = all[runId];
        if (!bucket) return null;
        const v = bucket[normalizeId(stringId)];
        // migration — 과거에는 string, 이제는 { text, updatedAt }
        if (typeof v === 'string') return v;
        if (v && typeof v === 'object' && typeof v.text === 'string') return v.text;
        return null;
    }
    function setReviewOverride(runId, stringId, text) {
        if (!runId) return false;
        const all = loadReviewOverrides();
        const bucket = all[runId] || (all[runId] = {});
        bucket[normalizeId(stringId)] = {
            schemaVersion: REVIEW_OVERRIDE_ENTRY_VERSION,
            text: String(text ?? ''),
            updatedAt: Date.now(),
        };
        const ok = saveReviewOverrides(all);
        if (!ok) return false;
        try { _bumpOverrideWriteCounter(); } catch (e) { dwarn('backup counter bump 실패', e); }
        return true;
    }
    function clearReviewOverride(runId, stringId) {
        if (!runId) return false;
        const all = loadReviewOverrides();
        const bucket = all[runId];
        if (!bucket) return true;
        delete bucket[normalizeId(stringId)];
        if (!Object.keys(bucket).length) delete all[runId];
        const ok = saveReviewOverrides(all);
        if (!ok) return false;
        try { _bumpOverrideWriteCounter(); } catch (e) { dwarn('backup counter bump 실패', e); }
        return true;
    }
    // 활성 run의 override 개수 계산 (phase 재실행 가드용)
    function countReviewOverridesForRun(runId) {
        if (!runId) return 0;
        const bucket = loadReviewOverrides()[runId];
        return bucket ? Object.keys(bucket).length : 0;
    }

    function loadKnownRunsForReviewOverrideGc() {
        try {
            return (typeof loadBatchRuns === 'function') ? loadBatchRuns() : (lsGet(LS_KEYS.BATCH_RUNS, {}) || {});
        } catch (e) {
            try { dwarn('override GC: BATCH_RUNS 조회 실패', e); } catch (_) {}
            return {};
        }
    }
    function normalizeActiveRunIdForKnownRuns(knownRuns, activeRunId, options = {}) {
        const normalized = activeRunId && knownRuns[activeRunId] ? activeRunId : null;
        const staleActiveRunId = activeRunId && !normalized ? activeRunId : null;
        if (staleActiveRunId && options.clearStaleActive === true) {
            try { lsSet(LS_KEYS.ACTIVE_BATCH_RUN, null); } catch (_) {}
            try { logActivity('cleanup', 'stale active batch run id 정리', { runId: staleActiveRunId }); } catch (_) {}
        }
        return { activeRunId: normalized, staleActiveRunId };
    }
    function buildReviewOverrideGcIndex(options = {}) {
        const knownRuns = loadKnownRunsForReviewOverrideGc();
        const rawActiveRunId = lsGet(LS_KEYS.ACTIVE_BATCH_RUN, null);
        const active = normalizeActiveRunIdForKnownRuns(knownRuns, rawActiveRunId, options);
        return {
            knownRuns,
            knownRunIds: new Set(Object.keys(knownRuns)),
            activeRunId: active.activeRunId,
            staleActiveRunId: active.staleActiveRunId,
        };
    }

    // 고아 override 정리 — 알려진 batch run 또는 활성 run 외 버킷 + 활성 run 내 phase3에 없는 ID 정리
    function gcOrphanReviewOverrides(options = {}) {
        const all = loadReviewOverrides();
        const allRunIds = Object.keys(all);
        if (!allRunIds.length) return { removedRunIds: [], removedItems: [], totalItemsRemoved: 0, runIdsKept: [], staleActiveRunId: null };

        const index = buildReviewOverrideGcIndex({ clearStaleActive: options.clearStaleActive !== false });
        const { knownRuns, knownRunIds, activeRunId, staleActiveRunId } = index;

        const removedRunIds = [];
        const removedItems = [];
        for (const runId of allRunIds) {
            const bucket = all[runId] || {};
            if (!knownRunIds.has(runId)) {
                removedRunIds.push(runId);
                for (const itemId of Object.keys(bucket)) removedItems.push({ runId, id: itemId });
                delete all[runId];
                continue;
            }
            // 활성 run의 경우 phase3에 더 이상 존재하지 않는 ID도 정리
            if (options.pruneMissingIds !== false && runId === activeRunId) {
                const run = knownRuns[runId];
                const phase3Ids = new Set((run?.phase3?.parsed?.translations || []).map(it => normalizeId(it.id)));
                if (phase3Ids.size === 0) continue; // phase3 없으면 정리 보류
                for (const itemId of Object.keys(bucket)) {
                    if (!phase3Ids.has(normalizeId(itemId))) {
                        removedItems.push({ runId, id: itemId });
                        delete bucket[itemId];
                    }
                }
                if (!Object.keys(bucket).length) delete all[runId];
            }
        }
        if (removedRunIds.length || removedItems.length) saveReviewOverrides(all);
        return {
            removedRunIds,
            removedItems,
            totalItemsRemoved: removedItems.length,
            runIdsKept: Object.keys(all),
            staleActiveRunId,
        };
    }

    // 같은 project/file/language 컨텍스트의 직전 run 후보 목록.
    // - currentRun을 제외하고 updatedAt 내림차순 정렬.
    // - phase3 결과가 있는 run만 비교 의미가 있으므로 그것만 노출.
    function findPriorRunsForCurrent(runs, currentRun) {
        if (!currentRun) return [];
        const list = Object.values(runs || {})
            .filter(r => r && r.runId && r.runId !== currentRun.runId)
            .filter(r =>
                String(r.projectId) === String(currentRun.projectId) &&
                String(r.fileId) === String(currentRun.fileId) &&
                String(r.languageId) === String(currentRun.languageId))
            .filter(r => Array.isArray(r.phase3?.parsed?.translations) && r.phase3.parsed.translations.length > 0)
            .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
        return list;
    }

    // 두 run 사이의 phase3/phase45 final 텍스트 diff 행 빌드.
    // override는 의도적으로 무시 — "LLM 결과 자체"의 drift만 보기 위함.
    // includeOverrides=true는 override를 final에 덮어 실제 적용 결과 기준 drift를 비교하는 계약이다.
    function buildRunCompareRows(currentRun, priorRun, options = {}) {
        if (!currentRun || !priorRun) return [];
        const includeOverrides = !!options.includeOverrides;
        const overlay = (run, id) => {
            const phase3 = (run.phase3?.parsed?.translations || []).find(t => normalizeId(t.id) === id);
            const rev = (run.phase45?.parsed?.revisions || []).find(r => normalizeId(r.id) === id);
            const phase45Ok = !!run.phase45?.validation?.ok;
            let finalText = phase3?.t || '';
            let overrideText = null;
            if (phase45Ok && rev) {
                if (rev.t !== null && rev.t !== undefined) finalText = String(rev.t);
            }
            if (includeOverrides) {
                overrideText = getReviewOverride(run.runId, id);
                if (overrideText !== null && overrideText !== undefined) finalText = overrideText;
            }
            return {
                phase3Text: phase3?.t || '',
                finalText,
                overrideText,
                src: phase3?.src || '',
                gid: phase3?.gid || '',
            };
        };
        const ids = new Set();
        (currentRun.phase3?.parsed?.translations || []).forEach(t => ids.add(normalizeId(t.id)));
        (priorRun.phase3?.parsed?.translations || []).forEach(t => ids.add(normalizeId(t.id)));
        const rows = [];
        for (const id of ids) {
            const cur = overlay(currentRun, id);
            const prev = overlay(priorRun, id);
            const sameFinal = cur.finalText === prev.finalText;
            const samePhase3 = cur.phase3Text === prev.phase3Text;
            rows.push({
                id,
                gid: cur.gid || prev.gid,
                src: cur.src || prev.src,
                priorPhase3: prev.phase3Text,
                priorFinal: prev.finalText,
                currentPhase3: cur.phase3Text,
                currentFinal: cur.finalText,
                priorOverride: prev.overrideText || null,
                currentOverride: cur.overrideText || null,
                sameFinal,
                samePhase3,
                onlyInCurrent: !prev.phase3Text && !!cur.phase3Text,
                onlyInPrior: !cur.phase3Text && !!prev.phase3Text,
            });
        }
        return rows.sort((a, b) => Number(a.id) - Number(b.id));
    }

    // run 한 개를 CSV로 직렬화. RFC 4180 호환 (CRLF 줄바꿈, 큰따옴표 이스케이프).
    function buildCsvFromRun(run) {
        if (!run) return '';
        const segById = new Map((run.segments || []).map(s => [normalizeId(s.id), s]));
        const phase3ById = new Map((run.phase3?.parsed?.translations || []).map(t => [normalizeId(t.id), t]));
        const revById = new Map((run.phase45?.parsed?.revisions || []).map(r => [normalizeId(r.id), r]));
        const phase45Ok = !!run.phase45?.validation?.ok;
        const overrides = lsGet(LS_KEYS.REVIEW_OVERRIDES, {})?.[run.runId] || {};
        const ids = new Set();
        for (const id of phase3ById.keys()) ids.add(id);
        for (const id of segById.keys()) ids.add(id);
        const idList = Array.from(ids).sort((a, b) => Number(a) - Number(b));

        const headers = ['id', 'gid', 'origin', 'phase3', 'phase45_revision', 'phase45_reasons', 'override', 'final', 'has_override'];
        const esc = (v) => {
            const s = v == null ? '' : String(v);
            if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
            return s;
        };
        const lines = [headers.join(',')];
        for (const id of idList) {
            const seg = segById.get(id);
            const phase3 = phase3ById.get(id);
            const rev = revById.get(id);
            const overrideEntry = overrides[id];
            const overrideText = overrideEntry == null ? ''
                : (typeof overrideEntry === 'string' ? overrideEntry : (overrideEntry.text || ''));
            let finalText = phase3?.t || '';
            if (phase45Ok && rev && rev.t !== null && rev.t !== undefined) finalText = String(rev.t);
            if (overrideText) finalText = overrideText;
            lines.push([
                id,
                phase3?.gid || '',
                seg?.origin_string || '',
                phase3?.t || '',
                rev ? (rev.t === null ? '<keep>' : (rev.t || '')) : '',
                rev && Array.isArray(rev.r) ? rev.r.join('|') : '',
                overrideText,
                finalText,
                overrideText ? '1' : '0',
            ].map(esc).join(','));
        }
        return lines.join('\r\n') + '\r\n';
    }

    // run 직렬화 JSON — raw 필드는 용량을 키워 별도 토글로 포함.
    function buildJsonExportFromRun(run, options = {}) {
        if (!run) return '';
        const includeRaw = !!options.includeRaw;
        const cloned = JSON.parse(JSON.stringify(run));
        if (!includeRaw) {
            if (cloned.phase12) delete cloned.phase12.raw;
            if (cloned.phase3) delete cloned.phase3.raw;
            if (cloned.phase45) delete cloned.phase45.raw;
        }
        cloned.exportedAt = new Date().toISOString();
        cloned.exportedFromVersion = '0.6.9';
        return JSON.stringify(cloned, null, 2);
    }

    // 로그 행을 한 단위 객체로 정규화. type/level은 lower-case.
    function buildFilteredLogLines(logs, level, query) {
        const list = Array.isArray(logs) ? logs : [];
        const lvl = (level || 'all').toLowerCase();
        const q = (query || '').trim().toLowerCase();
        return list
            .filter(log => {
                const msg = phaseDisplayText(log.message || '');
                if (lvl !== 'all' && String(log.type || 'info').toLowerCase() !== lvl) return false;
                if (q && !msg.toLowerCase().includes(q)) return false;
                return true;
            })
            .map(log => `[${log.at}] ${String(log.type || 'info').toUpperCase()} ${phaseDisplayText(log.message || '')}`);
    }

    // 클라이언트 다운로드 헬퍼.
    function downloadTextFile(filename, mime, content) {
        const blob = new Blob([content], { type: mime + ';charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch {} }, 100);
    }
