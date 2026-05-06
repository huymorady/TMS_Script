
    // ========================================================================
    // §7  세션 관리 (TTL 기반 자동 정리 + 수동 관리)
    // ========================================================================
    function loadSessions() {
        const v = lsGet(LS_KEYS.SESSIONS, {});
        // 손상된 세션 구조면 기본값으로 폴백한다.
        if (v && typeof v === 'object' && !Array.isArray(v)) return v;
        warnStorageFallback(LS_KEYS.SESSIONS, 'sessions 구조가 객체가 아님', {
            type: Array.isArray(v) ? 'array' : typeof v,
        });
        return {};
    }
    function saveSessions(sessions) {
        // 저장 성공/실패를 호출부에 전파한다.
        return lsSet(LS_KEYS.SESSIONS, sessions);
    }
    function getSession(stringId) {
        const sessions = loadSessions();
        return sessions[stringId] || { messages: [], system: null, source: 'manual', importedFromRunId: null, importedAt: null, updated: Date.now() };
    }
    function setSession(stringId, session) {
        const sessions = loadSessions();
        session.updated = Date.now(); // 마지막 업데이트 시각 기록
        sessions[stringId] = session;
        const ok = saveSessions(sessions);
        // 세션 쓰기 누적 카운터는 N회마다 IDB 백업을 트리거한다.
        if (ok) {
            try { _bumpSessionWriteCounter(); } catch (e) { dwarn('session backup counter bump 실패', e); }
        }
        return ok;
    }
    function clearSession(stringId) {
        const sessions = loadSessions();
        delete sessions[stringId];
        saveSessions(sessions);
    }

    // TTL 기반 자동 정리 (모달 열 때 호출)
    function pruneExpiredSessions() {
        const sessions = loadSessions();
        const now = Date.now();
        const ttlDays = getStorageTuningValue('sessionTtlDays');
        const ttlMs = ttlDays * 24 * 60 * 60 * 1000;
        let removed = 0;
        for (const [id, session] of Object.entries(sessions)) {
            const updated = session.updated || 0;
            const age = now - updated;
            if (age < 0) continue;
            if (age > ttlMs) {
                delete sessions[id];
                removed++;
            }
        }
        if (removed > 0) {
            saveSessions(sessions);
            dinfo(`${ttlDays}일 이상 된 세션 ${removed}개 자동 정리됨`);
        }
        return removed;
    }

    // 세션 통계 (설정 패널용)
    function getSessionStats() {
        const sessions = loadSessions();
        const ids = Object.keys(sessions);
        const json = JSON.stringify(sessions);
        const sizeKb = (new Blob([json]).size / 1024).toFixed(1);
        let oldestAge = 0;
        const now = Date.now();
        for (const s of Object.values(sessions)) {
            const age = now - (s.updated || 0);
            if (age < 0) continue;
            if (age > oldestAge) oldestAge = age;
        }
        const oldestDays = Math.floor(oldestAge / (24 * 60 * 60 * 1000));
        return {
            count: ids.length,
            sizeKb,
            oldestDays,
        };
    }

    // 모든 세션 삭제 (프롬프트는 유지)
    function clearAllSessions() {
        saveSessions({});
    }

    // 워크스페이스 전체 통계 (sessions + prompts + runs + overrides + IDB slots + LS approx)
    // 설정 패널 "📊 저장 현황" 카드와 관리 섹션이 공유.
    function getWorkspaceStats() {
        const errors = [];
        const safeRead = (source, read, fallback) => {
            try {
                return read();
            } catch (e) {
                errors.push({
                    source,
                    message: e && e.message ? e.message : String(e),
                });
                return fallback;
            }
        };
        const sessions = safeRead('sessions', () => loadSessions(), {});
        const prompts = safeRead('prompts', () => loadPrompts(), []);
        const runs = safeRead('batchRuns', () => loadBatchRuns(), {});
        const overrides = safeRead('reviewOverrides', () => loadReviewOverrides(), {});

        const sessionCount = Object.keys(sessions).length;
        const promptCount = Array.isArray(prompts) ? prompts.length : 0;
        const runCount = Object.keys(runs).length;

        // override count + orphan
        let overrideCount = 0;
        let orphanOverrideRunCount = 0;
        let orphanOverrideEntryCount = 0;
        for (const [runId, bucket] of Object.entries(overrides)) {
            const n = Object.keys(bucket || {}).length;
            overrideCount += n;
            if (!runs[runId]) {
                orphanOverrideRunCount++;
                orphanOverrideEntryCount += n;
            }
        }

        // LS approx size (우리가 쓰는 키만)
        let lsBytes = 0;
        try {
            for (const k of Object.values(LS_KEYS)) {
                const v = localStorage.getItem(k);
                if (v != null) lsBytes += k.length + v.length;
            }
        } catch (e) {
            errors.push({
                source: 'localStorage',
                message: e && e.message ? e.message : String(e),
            });
        }
        const lsKb = (lsBytes / 1024).toFixed(1);

        return {
            sessionCount, promptCount, runCount,
            overrideCount, orphanOverrideRunCount, orphanOverrideEntryCount,
            lsBytes, lsKb,
            errors,
            hasErrors: errors.length > 0,
        };
    }

    // override 관리 (수동 정리)
    function clearOverridesForRun(runId) {
        if (!runId) return 0;
        const all = loadReviewOverrides();
        const bucket = all[runId];
        const n = bucket ? Object.keys(bucket).length : 0;
        if (n > 0) {
            delete all[runId];
            saveReviewOverrides(all);
        }
        return n;
    }
    function pruneOrphanOverrides() {
        const all = loadReviewOverrides();
        const runs = loadBatchRuns();
        let removedRuns = 0, removedEntries = 0;
        for (const runId of Object.keys(all)) {
            if (!runs[runId]) {
                removedEntries += Object.keys(all[runId] || {}).length;
                delete all[runId];
                removedRuns++;
            }
        }
        if (removedRuns > 0) saveReviewOverrides(all);
        return { removedRuns, removedEntries };
    }

    function cleanupPrunedBatchRunReferences(runId) {
        const out = { removedOverrideRuns: 0, nullifiedSessions: 0, removedAppliedEntries: 0 };
        try {
            const n = clearOverridesForRun(runId);
            if (n > 0) out.removedOverrideRuns = 1;
        } catch (e) { dwarn(`pruneOldRuns override cleanup 실패 ${runId}`, e); }
        try {
            out.nullifiedSessions += nullifyDanglingImportedFromRunId(runId) || 0;
        } catch (e) { dwarn(`pruneOldRuns importedFromRunId cleanup 실패 ${runId}`, e); }
        try {
            out.removedAppliedEntries += clearAppliedFromBatchByRunId(runId) || 0;
        } catch (e) { dwarn(`pruneOldRuns appliedFromBatch cleanup 실패 ${runId}`, e); }
        return out;
    }

    // run GC 정책 = (가장 최근 keepRecent개는 무조건 유지) AND (활성 run 보호) AND (보호 상태 보호) AND (maxAgeDays 초과만 삭제 후보).
    // dryRun=true면 candidates만 반환. dryRun=false면 실제 삭제 저장 성공 후 짝 override + dangling import + applied 기록 정리.
    function pruneOldRuns(opts = {}) {
        const {
            keepRecent = getBatchRunRetentionPolicy().keepRecent,
            maxAgeDays = getBatchRunRetentionPolicy().maxAgeDays,
            protectActive = true,
            protectStatuses = ['running', 'phase45_ready'],
            dryRun = true,
        } = opts;
        const runs = loadBatchRuns();
        const activeId = (() => { try { return getActiveBatchRunId && getActiveBatchRunId(); } catch { return null; } })();
        const protectSet = new Set(protectStatuses);
        const ageMs = Math.max(0, maxAgeDays) * 24 * 60 * 60 * 1000;
        const now = Date.now();
        const ts = (r) => {
            const v = r.updatedAt || r.createdAt || '';
            const t = Date.parse(v);
            return Number.isFinite(t) ? t : 0;
        };
        const sorted = Object.entries(runs).sort((a, b) => ts(b[1]) - ts(a[1]));
        const protectedByRecent = new Set(sorted.slice(0, Math.max(0, keepRecent)).map(([id]) => id));
        const candidates = [];
        for (const [id, r] of sorted) {
            if (protectedByRecent.has(id)) continue;
            if (protectActive && id === activeId) continue;
            if (protectSet.has(String(r.status || ''))) continue;
            const t = ts(r);
            if (t === 0) continue; // timestamp 미상은 보수적으로 보호
            if (now - t < ageMs) continue;
            candidates.push({
                id,
                status: String(r.status || '?'),
                ageDays: Math.floor((now - t) / (24 * 60 * 60 * 1000)),
            });
        }
        if (dryRun) {
            return {
                candidates,
                removed: 0,
                removedOverrideRuns: 0,
                nullifiedSessions: 0,
                removedAppliedEntries: 0,
                saveFailed: false,
            };
        }
        let removedOverrideRuns = 0;
        let nullifiedSessions = 0;
        let removedAppliedEntries = 0;
        const remaining = { ...runs };
        for (const c of candidates) {
            delete remaining[c.id];
        }
        if (candidates.length > 0) {
            const saved = saveBatchRuns(remaining, { skipGc: true });
            if (!saved) {
                return {
                    candidates,
                    removed: 0,
                    removedOverrideRuns: 0,
                    nullifiedSessions: 0,
                    removedAppliedEntries: 0,
                    saveFailed: true,
                };
            }
        }
        for (const c of candidates) {
            const cleanup = cleanupPrunedBatchRunReferences(c.id);
            removedOverrideRuns += cleanup.removedOverrideRuns;
            nullifiedSessions += cleanup.nullifiedSessions;
            removedAppliedEntries += cleanup.removedAppliedEntries;
        }
        return {
            candidates,
            removed: candidates.length,
            removedOverrideRuns,
            nullifiedSessions,
            removedAppliedEntries,
            saveFailed: false,
        };
    }

    // import diff/preview. 백업 JSON과 현재 LS를 비교해 신규/덮어쓸/동일 카운트를 카테고리별로 계산.
    // sessions/batchRuns/overrides는 id-keyed 객체, prompts는 array(name keyed)로 가정.
    function diffImportPreview(data) {
        const out = {
            sessions: null, prompts: null, batchRuns: null, overrides: null,
        };
        const stableStringify = (v) => {
            try { return JSON.stringify(v); } catch { return String(v); }
        };
        const diffObj = (incoming, current) => {
            let added = 0, overwrite = 0, same = 0;
            const inc = incoming || {};
            const cur = current || {};
            for (const k of Object.keys(inc)) {
                if (!(k in cur)) { added++; continue; }
                if (stableStringify(inc[k]) === stableStringify(cur[k])) same++;
                else overwrite++;
            }
            return { added, overwrite, same, incoming: Object.keys(inc).length };
        };
        if (data && data.sessions) {
            try { out.sessions = diffObj(data.sessions, loadSessions()); }
            catch { out.sessions = diffObj(data.sessions, {}); }
        }
        if (data && data.batchRuns) {
            try { out.batchRuns = diffObj(data.batchRuns, loadBatchRuns()); }
            catch { out.batchRuns = diffObj(data.batchRuns, {}); }
        }
        if (data && data.overrides) {
            // override는 runId 단위가 아니라 stringId entry 단위로 카운트하는 게 의미가 있음
            const incoming = data.overrides || {};
            const current = (() => { try { return loadReviewOverrides(); } catch { return {}; } })();
            let added = 0, overwrite = 0, same = 0, total = 0;
            for (const runId of Object.keys(incoming)) {
                const incBucket = incoming[runId] || {};
                const curBucket = current[runId] || {};
                for (const stringId of Object.keys(incBucket)) {
                    total++;
                    if (!(stringId in curBucket)) { added++; continue; }
                    if (stableStringify(incBucket[stringId]) === stableStringify(curBucket[stringId])) same++;
                    else overwrite++;
                }
            }
            out.overrides = { added, overwrite, same, incoming: total };
        }
        if (data && Array.isArray(data.prompts)) {
            const cur = (() => { try { return loadPrompts(); } catch { return []; } })();
            const curMap = new Map((cur || []).map(p => [p && p.name, p]));
            let added = 0, overwrite = 0, same = 0;
            for (const p of data.prompts) {
                const name = p && p.name;
                if (!curMap.has(name)) { added++; continue; }
                if (stableStringify(p) === stableStringify(curMap.get(name))) same++;
                else overwrite++;
            }
            out.prompts = { added, overwrite, same, incoming: data.prompts.length };
        }
        return out;
    }

    // run → 그 run으로 만들어진 chat 세션 역방향 조회.
    // 반환: [{stringId, updated, importedAt, msgCount, lastMsgPreview}], updated 내림차순.
    function findSessionsForRun(runId) {
        if (!runId) return [];
        const sessions = loadSessions();
        const out = [];
        for (const [stringId, s] of Object.entries(sessions || {})) {
            if (!s || s.importedFromRunId !== runId) continue;
            const msgs = Array.isArray(s.messages) ? s.messages : [];
            const last = msgs[msgs.length - 1];
            const preview = last && typeof last.content === 'string'
                ? last.content.slice(0, 80).replace(/\s+/g, ' ').trim()
                : '';
            out.push({
                stringId,
                updated: s.updated || 0,
                importedAt: s.importedAt || null,
                msgCount: msgs.length,
                lastMsgPreview: preview,
            });
        }
        out.sort((a, b) => (b.updated || 0) - (a.updated || 0));
        return out;
    }

    // Factory Reset. 모든 LS 워크스페이스 키와 IDB 백업을 비운다.
    // - 안전망: 호출 직전에 자동 1회 IDB 백업 (caller가 별도 호출). 본 함수는 LS만 정리.
    // - prompts는 옵션 (기본은 보존: 사용자가 손수 만든 시스템 프롬프트는 잘 보존되어야 함).
    // - 반환: { clearedKeys: [...], promptsCleared: bool }
    function factoryResetWorkspace(opts = {}) {
        const { includePrompts = false } = opts;
        const clearedKeys = [];
        const targetKeys = [
            LS_KEYS.SESSIONS,
            LS_KEYS.BATCH_RUNS,
            LS_KEYS.ACTIVE_BATCH_RUN,
            LS_KEYS.APPLIED_FROM_BATCH,
            LS_KEYS.REVIEW_OVERRIDES,
            LS_KEYS.OVERRIDE_WRITE_COUNTER,
            LS_KEYS.SESSION_WRITE_COUNTER,
            LS_KEYS.BACKUP_NEXT_SLOT,
            LS_KEYS.COMPACT_MODE,
        ];
        if (includePrompts) {
            targetKeys.push(LS_KEYS.SYSTEM_PROMPTS);
            targetKeys.push(LS_KEYS.ACTIVE_PROMPT_ID);
            // 제거된 legacy LS 키도 잔여 흔적 정리 대상에 포함.
            targetKeys.push('tms_workflow_chat_active_prompt_v1');
            targetKeys.push('tms_workflow_batch_active_prompt_v1');
            targetKeys.push('tms_workflow_prompt_lock_v1');
        }
        for (const k of targetKeys) {
            try {
                if (localStorage.getItem(k) != null) {
                    localStorage.removeItem(k);
                    clearedKeys.push(k);
                }
            } catch (e) { try { console.warn(LOG_TAG, 'reset key 실패', k, e); } catch {} }
        }
        return { clearedKeys, promptsCleared: !!includePrompts };
    }

    // 위험 작업 직전 안전망 백업. triggerBackupAsync('pre-action') wrapper.
    // - 호출 후 짧게 sleep해서 IDB 쓰기가 시작되도록.
    async function preActionBackup(actionLabel) {
        // IDB write 완료를 실제로 기다린다 (기존 200ms sleep 제거).
        //   IDB blocked/quota로 실패하면 false 반환 → 호출부가 reset/위험 액션을 중단.
        try {
            if (typeof createBackupNow === 'function') {
                await createBackupNow('pre-action');
                logActivity('backup', `pre-action 백업 (${actionLabel || 'unknown'})`);
                return true;
            }
        } catch (e) {
            try { console.warn(LOG_TAG, 'pre-action backup 실패', e); } catch {}
            try { logActivity('error', `pre-action 백업 실패 (${actionLabel || 'unknown'}): ${e?.message || e}`); } catch {}
        }
        return false;
    }

    // BATCH_RUNS GC 시 SESSIONS의 dangling importedFromRunId nullify.
    // - 세션 자체는 유지 (대화 이력 손실 방지). importedFromRunId만 null로 설정.
    // - source는 'batch_import' 그대로 둔다 (히스토리 흔적 보존).
    // 반환: nullify된 세션 개수
    function nullifyDanglingImportedFromRunId(runId) {
        if (!runId) return 0;
        const sessions = loadSessions();
        let count = 0;
        for (const id of Object.keys(sessions)) {
            const s = sessions[id];
            if (s && s.importedFromRunId === runId) {
                s.importedFromRunId = null;
                count++;
            }
        }
        if (count > 0) saveSessions(sessions);
        return count;
    }

    // 프롬프트 redact 헬퍼.
    //   includePrompts: true로 export할 때, 기본은 content를 {redacted:true,length,hash}로 마스킹.
    //   prompt 원문이 백업 파일/공유 채널로 새는 걸 막는다. 사용자가 raw가 필요하면 명시적으로 redactPromptContent:false 지정.
    function _redactPromptContent(prompts) {
        if (!Array.isArray(prompts)) return prompts;
        return prompts.map((p) => {
            if (!p || typeof p !== 'object') return p;
            const content = typeof p.content === 'string' ? p.content : '';
            const len = content.length;
            let h = 5381;
            for (let i = 0; i < len; i++) h = ((h << 5) + h + content.charCodeAt(i)) | 0;
            const hex = (h >>> 0).toString(16).padStart(8, '0');
            const { content: _omit, ...rest } = p;
            return { ...rest, content: { redacted: true, length: len, hash: hex } };
        });
    }

    // Export: 세션만 / 프롬프트만 / 전체 선택 가능
    // includeBatchRuns / includeOverrides 옵션으로 워크스페이스 통째로 백업 가능.
    // includePrompts: true일 때 redactPromptContent 기본 true.
    function exportSessionsJson(opts = {}) {
        const {
            includeSessions = true,
            includePrompts = false,
            includeBatchRuns = false,
            includeOverrides = false,
            includeCategoryGuidelines = false, // 카테고리 가이드라인 22개 슬롯 백업
            stripRawSegments = true, // batch run의 무거운 raw 섹션 기본 제거
            redactPromptContent = true, // 기본 redact, 명시적으로 false 줄 때만 raw
        } = opts;
        const data = {
            version: 3, // workspace 필드 포함 export 형식
            exported: new Date().toISOString(),
            schemaVersion: typeof CURRENT_SCHEMA_VERSION !== 'undefined' ? CURRENT_SCHEMA_VERSION : 1,
        };
        if (includeSessions) data.sessions = loadSessions();
        if (includePrompts) {
            const raw = loadPrompts();
            data.prompts = redactPromptContent ? _redactPromptContent(raw) : raw;
            data.promptsRedacted = !!redactPromptContent;
        }
        if (includeOverrides) {
            try { data.overrides = loadReviewOverrides(); } catch { data.overrides = {}; }
        }
        if (includeBatchRuns) {
            try {
                const raw = loadBatchRuns();
                if (stripRawSegments && typeof _stripRunForBackup === 'function') {
                    const stripped = {};
                    for (const [id, r] of Object.entries(raw)) stripped[id] = _stripRunForBackup(r);
                    data.batchRuns = stripped;
                } else {
                    data.batchRuns = raw;
                }
            } catch { data.batchRuns = {}; }
        }
        // 카테고리 가이드라인 (원본 그대로 명시적 포함 시에만).
        if (includeCategoryGuidelines) {
            try { data.categoryGuidelines = loadCategoryGuidelines(); } catch { data.categoryGuidelines = {}; }
            try { data.categoryGuidelinesEnabled = loadCategoryGuidelinesEnabled(); } catch { data.categoryGuidelinesEnabled = true; }
        }
        return JSON.stringify(data, null, 2);
    }

    // Import: 세션과 프롬프트를 선택적으로 복원
    // 반환: { sessionsCount, promptsCount, overridesCount, batchRunsCount, hasSessions, hasPrompts, hasOverrides, hasBatchRuns }
    function importSessionsJson(jsonStr, opts = {}) {
        const {
            restoreSessions = true,
            restorePrompts = false,
            restoreOverrides = false,
            restoreBatchRuns = false,
            restoreCategoryGuidelines = false,
            mergeSessions = false, // true면 기존 세션에 병합, false면 덮어쓰기
            mergeOverrides = false,
            mergeBatchRuns = false,
        } = opts;

        const data = JSON.parse(jsonStr);
        const hasSessions = !!data.sessions;
        const hasPrompts = !!data.prompts;
        const hasOverrides = !!data.overrides;
        const hasBatchRuns = !!data.batchRuns;
        const hasCategoryGuidelines = data.categoryGuidelines !== undefined;
        if (!hasSessions && !hasPrompts && !hasOverrides && !hasBatchRuns && !hasCategoryGuidelines) {
            throw new Error('잘못된 형식: sessions/prompts/overrides/batchRuns/categoryGuidelines 중 하나도 없습니다.');
        }

        // pre-validation — 저장 전에 포맷 검증을 한 번 끝낸 다음 저장 시작.
        //   기존엔 prompts 단계에서 redacted/형식 오류를 throw했는데, 그 시점엔 이미 sessions가 저장되어
        //   _rollbackImport 호출 없이 부분 적용 상태로 남을 수 있었다. 저장 이전에 한 번에 검증한다.
        let _validatedPromptList = null;
        // 페이로드 타입 검증을 prompts 검증과 같은 단계에서 같이 처리.
        //   sessions/overrides/batchRuns는 plain object, prompts는 array여야 한다.
        //   잘못된 타입(문자열·배열 혼동·null)이 그대로 LS에 들어가면 이후 load 함수의
        //   defensive 가드 fallback에 의존하게 되어 백업 시점의 원본 데이터를 잃을 수 있다.
        function _isPlainObject(v) {
            return !!v && typeof v === 'object' && !Array.isArray(v);
        }
        if (restoreSessions && hasSessions && !_isPlainObject(data.sessions)) {
            throw new Error('sessions 페이로드가 객체 형태가 아닙니다 (import 중단).');
        }
        if (restoreOverrides && hasOverrides && !_isPlainObject(data.overrides)) {
            throw new Error('overrides 페이로드가 객체 형태가 아닙니다 (import 중단).');
        }
        if (restoreBatchRuns && hasBatchRuns && !_isPlainObject(data.batchRuns)) {
            throw new Error('batchRuns 페이로드가 객체 형태가 아닙니다 (import 중단).');
        }
        if (restorePrompts && hasPrompts && !Array.isArray(data.prompts)) {
            throw new Error('prompts 페이로드가 배열 형태가 아닙니다 (import 중단).');
        }
        if (restorePrompts && hasPrompts) {
            if (data.promptsRedacted) {
                throw new Error('이 백업의 프롬프트 내용은 redacted 상태라 복원할 수 없습니다. 원문 포함 백업을 사용하세요 (export 시 redactPromptContent: false).');
            }
            const safe = (data.prompts || []).filter(p => p && typeof p.content === 'string');
            if (safe.length !== (data.prompts || []).length) {
                throw new Error(`프롬프트 ${(data.prompts || []).length - safe.length}개가 잘못된 형식(content가 string이 아님)으로 복원 중단.`);
            }
            _validatedPromptList = safe;
        }

        let categoryGuidelinesCount = 0;
        let sessionsCount = 0;
        let promptsCount = 0;
        let overridesCount = 0;
        let batchRunsCount = 0;

        // import 원자성 강화.
        //   기존엔 saveSessions/savePrompts/saveReviewOverrides 반환값을 무시해
        //   sessions 저장은 실패했지만 overrides/runs는 그대로 쓰이는 일이 있을 수 있었다.
        //   import 시작 전 LS 스냅을 떨어 실패 시 rollback하고, 모든 save 반환값을 검사한다.
        const _priorSnapshot = {
            sessions: restoreSessions && hasSessions ? loadSessions() : null,
            prompts: restorePrompts && hasPrompts ? loadPrompts() : null,
            overrides: restoreOverrides && hasOverrides ? loadReviewOverrides() : null,
            batchRuns: restoreBatchRuns && hasBatchRuns ? loadBatchRuns() : null,
        };
        function _rollbackImport(reason) {
            try {
                if (_priorSnapshot.sessions !== null) saveSessions(_priorSnapshot.sessions);
                if (_priorSnapshot.prompts !== null) savePrompts(_priorSnapshot.prompts);
                if (_priorSnapshot.overrides !== null) saveReviewOverrides(_priorSnapshot.overrides);
                if (_priorSnapshot.batchRuns !== null) saveBatchRuns(_priorSnapshot.batchRuns, { skipGc: true });
                try { logActivity('warn', `import rollback: ${reason}`); } catch (_) {}
            } catch (e) {
                try { logActivity('error', `import rollback 자체 실패: ${e.message}`); } catch (_) {}
            }
        }

        if (restoreSessions && hasSessions) {
            const payload = mergeSessions ? { ...loadSessions(), ...data.sessions } : data.sessions;
            const ok = saveSessions(payload);
            if (!ok) {
                _rollbackImport('saveSessions 실패');
                throw new Error('sessions 저장 실패 — LS 용량 초과 가능성. 변경 사항은 롤백되었습니다.');
            }
            sessionsCount = Object.keys(data.sessions).length;
        }

        if (restorePrompts && hasPrompts) {
            // pre-validation으로 이미 redacted/형식 검증 완료.
            //   여기서는 저장 및 rollback만 담당.
            const safe = _validatedPromptList || [];
            const promptsOk = savePrompts(safe);
            if (!promptsOk) {
                _rollbackImport('savePrompts 실패');
                throw new Error('prompts 저장 실패 — LS 용량 초과 가능성. 변경 사항은 롤백되었습니다.');
            }
            promptsCount = safe.length;
        }

        if (restoreOverrides && hasOverrides) {
            let payload;
            if (mergeOverrides) {
                const existing = loadReviewOverrides();
                const merged = { ...existing };
                for (const [runId, bucket] of Object.entries(data.overrides)) {
                    merged[runId] = { ...(merged[runId] || {}), ...bucket };
                }
                payload = merged;
            } else {
                payload = data.overrides;
            }
            // saveReviewOverrides 실패 전파.
            const ok = saveReviewOverrides(payload);
            if (!ok) {
                _rollbackImport('saveReviewOverrides 실패');
                throw new Error('overrides 저장 실패 — LS 용량 초과 가능성. 변경 사항은 롤백되었습니다.');
            }
            overridesCount = Object.values(data.overrides).reduce((sum, b) => sum + Object.keys(b || {}).length, 0);
        }

        if (restoreBatchRuns && hasBatchRuns) {
            // import 시에도 10건 자동 잘림 방지를 위해 skipGc 사용.
            // JSON export 기본값이 stripRawSegments=true라 import된 run도 segments 없음 → 백업 복원과 동일 표시.
            // 저장 실패를 throw로 호출부에 전파한다.
            const incoming = _markRunsAsRestored({ ...data.batchRuns });
            const ok = mergeBatchRuns
                ? saveBatchRuns({ ...loadBatchRuns(), ...incoming }, { skipGc: true })
                : saveBatchRuns(incoming, { skipGc: true });
            if (!ok) {
                try { logActivity('error', `import: batch run 저장 실패 (LS quota?)`, { count: Object.keys(incoming).length }); } catch (_) {}
                _rollbackImport('saveBatchRuns 실패');
                throw new Error('batch run 저장 실패 — LS 용량 초과 가능성. 워크스페이스 탭에서 오래된 run 정리 후 다시 시도하세요. 변경 사항은 롤백되었습니다.');
            }
            // overwrite import는 기존 runs 집합을 통째로 교체하므로
            //   사라진 runId를 가리키던 applied-from-batch 기록을 같이 정리.
            //   merge import는 기존 runs를 보존하므로 orphan이 생기지 않는다.
            if (!mergeBatchRuns) {
                try { pruneAppliedFromBatchOrphans(new Set(Object.keys(incoming))); } catch (e) { dwarn('import: applied orphan 정리 실패', e); }
            }
            batchRunsCount = Object.keys(data.batchRuns).length;
        }

        // 카테고리 가이드라인 복원 (항상 overwrite). enabled 스위치도 같이 적용.
        if (restoreCategoryGuidelines && hasCategoryGuidelines) {
            const incoming = (data.categoryGuidelines && typeof data.categoryGuidelines === 'object' && !Array.isArray(data.categoryGuidelines))
                ? data.categoryGuidelines : {};
            const cgOk = saveCategoryGuidelines(incoming);
            if (!cgOk) {
                _rollbackImport('saveCategoryGuidelines 실패');
                throw new Error('categoryGuidelines 저장 실패 — LS 용량 초과 가능성. 변경 사항은 롤백되었습니다.');
            }
            if (typeof data.categoryGuidelinesEnabled === 'boolean') {
                try { saveCategoryGuidelinesEnabled(data.categoryGuidelinesEnabled); } catch (_) {}
            }
            categoryGuidelinesCount = Object.keys(incoming).length;
        }

        return {
            sessionsCount, promptsCount, overridesCount, batchRunsCount, categoryGuidelinesCount,
            hasSessions, hasPrompts, hasOverrides, hasBatchRuns, hasCategoryGuidelines,
        };
    }
