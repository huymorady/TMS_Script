
    // ========================================================================
    // §15 Batch workflow state + prompt builders
    // ========================================================================
    function loadBatchRuns() {
        const v = lsGet(LS_KEYS.BATCH_RUNS, {});
        // 저장소 값이 객체 맵이 아닐 때 빈 run 맵으로 안전하게 복구.
        return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
    }

    function normalizeSaveBatchRunsOptions(opts = {}) {
        const options = { skipGc: opts && opts.skipGc === true };
        if (opts && opts.skipGc != null && opts.skipGc !== true && opts.skipGc !== false) {
            try { dwarn('saveBatchRuns skipGc 값이 boolean이 아니어서 false로 처리', { skipGc: opts.skipGc }); } catch (_) {}
        }
        return options;
    }

    function saveBatchRuns(runs, opts = {}) {
        // GC: 최근 updatedAt 기준 BATCH_RUNS_LIMIT개만 보관. activeRunId는 무조건 포함.
        // restore/import 경로에서는 opts.skipGc=true로 전체 run 집합을 보존.
        //   그래야 백업에 run이 20개 있어도 복원 시 최근 10개로 조용히 잘리지 않음.
        // GC로 삭제되는 run 관련 dangling 데이터도 같이 정리.
        //   이전에는 GC는 runs[id]만 넘고 review override와 SESSIONS importedFromRunId가 남아
        //   review tab에서 존재하지 않는 run을 가리키는 dangling 레코드가 남았다.
        const options = normalizeSaveBatchRunsOptions(opts);
        const limit = getStorageTuningValue('batchRunsLimit');
        const ids = Object.keys(runs || {});
        const deletedIds = [];
        if (options.skipGc === true) {
            // 명시적 보존 경로: restore/import/rollback처럼 호출부가 전체 run 집합 보존을 책임지는 경우.
        } else if (ids.length > limit) {
            const activeId = getActiveBatchRunId();
            const sorted = ids
                .map(id => ({ id, ts: runs[id]?.updatedAt || runs[id]?.createdAt || '' }))
                .sort((a, b) => (b.ts || '').localeCompare(a.ts || ''));
            const keep = new Set(sorted.slice(0, limit).map(x => x.id));
            if (activeId) keep.add(activeId);
            for (const id of ids) {
                if (!keep.has(id)) {
                    delete runs[id];
                    deletedIds.push(id);
                }
            }
        }
        const ok = lsSet(LS_KEYS.BATCH_RUNS, runs);
        if (ok && deletedIds.length) {
            for (const id of deletedIds) {
                try { clearOverridesForRun(id); } catch (e) { dwarn(`GC override cleanup 실패 ${id}`, e); }
                try { nullifyDanglingImportedFromRunId(id); } catch (e) { dwarn(`GC importedFromRunId nullify 실패 ${id}`, e); }
                // GC된 run으로 적용된 applied 기록도 같이 정리.
                try { clearAppliedFromBatchByRunId(id); } catch (e) { dwarn(`GC appliedFromBatch cleanup 실패 ${id}`, e); }
            }
            try { logActivity('cleanup', `batchRuns GC: ${deletedIds.length}개 run 제거 및 dangling 참조 정리`); } catch (_) {}
        }
        return ok;
    }

    function getActiveBatchRunId() {
        return lsGet(LS_KEYS.ACTIVE_BATCH_RUN, null);
    }

    function setActiveBatchRunId(runId) {
        lsSet(LS_KEYS.ACTIVE_BATCH_RUN, runId);
    }

    function makeBatchRunId(params) {
        // 충돌 방지: 1초 안에 같은 파일에서 두 번 수집해도 고유 ID.
        //   yyyyMMddHHmmssMMM-pPID-fFID-lLID-RAND4
        // 과거 형식 (yyyyMMddHHmmss-fileFID) 도 LS에 그대로 호환 — 새로 생성되는 것만 신형식.
        const now = new Date();
        const stamp = now.toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
        const ms = String(now.getUTCMilliseconds()).padStart(3, '0');
        const rand = Math.random().toString(36).slice(2, 6).padEnd(4, '0').slice(0, 4);
        if (rand.length !== 4) {
            throw new Error('makeBatchRunId random suffix must be 4 characters.');
        }
        const pid = params.projectId || '?';
        const fid = params.fileId || '?';
        const lid = params.languageId || '?';
        return `${stamp}${ms}-p${pid}-f${fid}-l${lid}-${rand}`;
    }

    // attempt_id용 식별자 생성.
    //   Phase 1 JSON은 LLM echo로 stale을 확인하고, Phase 2/3 TSV는 readback 시
    //   스크립트가 canonical parsed 결과에 내부 부착한다.
    //   이전 실행의 결과가 storage에 그대로 남아있는 경우(LLM 미수신/타임아웃)에도
    //   `raw === previousRaw` 비교만으로는 구분 어려운 케이스를 보강한다.
    function makeAttemptId() {
        const ts = Date.now().toString(36);
        const rand = Math.random().toString(36).slice(2, 8).padEnd(6, '0');
        return `att_${ts}_${rand}`;
    }

    function batchRunMatchesCurrentUrl(run) {
        if (!run) return false;
        const params = getUrlParams();
        // page 키는 비교하지 않는다. 페이지 이동 후 돌아와도 활성 런을 잃지
        // 않게 하기 위함. (project/file/language가 같으면 재시작으로 본다.)
        return String(run.projectId) === String(params.projectId || '') &&
            String(run.fileId) === String(params.fileId || '') &&
            String(run.languageId) === String(params.languageId || '');
    }

    function persistBatchRun(run) {
        if (!run) return;
        // 이전 디바운스 예약이 있으면 모두 치우고 즉시 쓰기로 적용.
        if (_batchPersistTimer) {
            clearTimeout(_batchPersistTimer);
            _batchPersistTimer = null;
            _batchPersistPending = null;
        }
        const prevStatus = (() => { try { return loadBatchRuns()[run.runId]?.status; } catch { return null; } })();
        run.updatedAt = new Date().toISOString();
        const runs = loadBatchRuns();
        runs[run.runId] = run;
        // 저장 실패를 삼키지 않고 toast 경고 + activity log로 올린다.
        const ok = saveBatchRuns(runs);
        if (!ok) {
            try { logActivity('error', `batch run 저장 실패 (LS quota?) — ${run.runId}`, { runId: run.runId, status: run.status }); } catch (_) {}
            try { toast('⚠ batch run 저장 실패 — LS 용량 증가로 인한 가능성. 워크스페이스 탭에서 오래된 run 정리를 시도하세요.', 'error'); } catch (_) {}
            return;
        }
        // active run hijack 방지.
        //   다른 탭/사용자가 별도 run을 active로 둔 상태에서 background 완료가
        //   발생해도 active를 흔들지 않는다. active가 비었거나 자기 자신이면 reaffirm.
        const _activeNow = getActiveBatchRunId();
        if (!_activeNow || _activeNow === run.runId) {
            setActiveBatchRunId(run.runId);
        }
        // Phase 3 완료 전이(신규/재시도)에만 backup trigger.
        if (run.status === 'phase3_ready' && prevStatus !== 'phase3_ready') {
            try { triggerBackupAsync('run-complete'); } catch (e) { dwarn('run-complete backup 실패', e); }
        }
    }

    // appendBatchLog 같은 핫패스다. 다음 중요 이벤트(persistBatchRun 직호출)
    // 또는 BATCH_LOG_PERSIST_DEBOUNCE_MS 경과 시 플러시된다.
    let _batchPersistTimer = null;
    let _batchPersistPending = null;
    function persistBatchRunDebounced(run) {
        if (!run) return;
        _batchPersistPending = run;
        if (_batchPersistTimer) return;
        _batchPersistTimer = setTimeout(() => {
            const pending = _batchPersistPending;
            _batchPersistTimer = null;
            _batchPersistPending = null;
            if (pending) persistBatchRun(pending);
        }, BATCH_LOG_PERSIST_DEBOUNCE_MS);
    }
    // 페이지 숨김/닫힘 시 디바운스 대기중인 로그를 손실하지 않도록 즉시 플러시.
    window.addEventListener('pagehide', () => {
        if (_batchPersistPending) persistBatchRun(_batchPersistPending);
    });

    function clearActiveBatchRun() {
        const runId = batchRun?.runId || getActiveBatchRunId();
        if (runId) {
            const runs = loadBatchRuns();
            delete runs[runId];
            saveBatchRuns(runs);
            // 수동 초기화도 dangling override / session 참조 정리.
            try { clearOverridesForRun(runId); } catch (e) { dwarn(`clearActiveBatchRun override cleanup 실패 ${runId}`, e); }
            try { nullifyDanglingImportedFromRunId(runId); } catch (e) { dwarn(`clearActiveBatchRun importedFromRunId nullify 실패 ${runId}`, e); }
        }
        lsSet(LS_KEYS.ACTIVE_BATCH_RUN, null);
        batchRun = null;
        renderBatchRun();
    }

    function restoreActiveBatchRun() {
        const runId = getActiveBatchRunId();
        if (!runId) return null;
        const runs = loadBatchRuns();
        const run = runs[runId] || null;
        if (run && !batchRunMatchesCurrentUrl(run)) {
            lsSet(LS_KEYS.ACTIVE_BATCH_RUN, null);
            return null;
        }
        // stale 마킹은 idempotent해야 한다. 이미 stale로 설정된 run을 다시 불러도
        // 경고 로그가 중복 push되지 않는다.
        if (run && isBatchBusy(run.status)) {
            run.status = 'stale';
            run.lastError = '이전 실행이 진행 중 상태에서 중단되었습니다. 결과 다시 읽기 또는 Phase 재실행을 선택하세요.';
            run.logs = run.logs || [];
            run.logs.push({
                at: new Date().toISOString(),
                type: 'warn',
                message: run.lastError,
            });
            runs[runId] = run;
            saveBatchRuns(runs);
        }
        return run;
    }

    // LS를 단일 source-of-truth로 강제. 모달 재오픈/탭 변경 등 시점에서 호출하면
    // 메모리의 stale batchRun을 LS 상태에 맞게 재동기화한다.
    function syncBatchRunFromLs() {
        const runId = getActiveBatchRunId();
        if (!runId) {
            // LS에 활성 run이 없으면 메모리도 비워 다른 URL의 stale 런이 남지 않게.
            batchRun = null;
            return null;
        }
        const restored = restoreActiveBatchRun();
        batchRun = restored;
        return restored;
    }

    function createBatchRunBase() {
        const params = getUrlParams();
        const page = parseInt(params.page || '1', 10) || 1;
        const pageSize = parseInt(params.pageSize || String(BATCH_DEFAULT_PAGE_SIZE), 10) || BATCH_DEFAULT_PAGE_SIZE;
        const run = {
            runId: makeBatchRunId(params),
            projectId: parseRequiredInt(params.projectId, 'projectId'),
            fileId: parseRequiredInt(params.fileId, 'fileId'),
            languageId: parseRequiredInt(params.languageId, 'languageId'),
            page,
            pageSize,
            model: getSelectedModel(),
            scope: 'current_page',
            status: 'idle',
            segments: [],
            notesByStringId: {},
            storageStringId: null,
            initialStorageRaw: '',
            tbSummary: [],
            phase1: null,
            phase2: null,
            phase3: null,
            validations: {},
            logs: [],
            lastExpectedPhase: null,
            lastError: null,
            // Phase 1 분석으로 채워질 활성 카테고리 ID 배열.
            //   새 run 생성 시 빈 배열로 시작 → Phase 1 성공 직후 storePhaseResult가 채움.
            //   카탈로그 0번(공통 가이드)은 normalizeActiveCategoryIds가 항상 포함시킨다.
            activeCategoryIds: [],
            activeCategoryMeta: createCategorySnapshotMeta([]),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        };
        persistBatchRun(run);
        return run;
    }

    function ensureBatchRun() {
        if (!batchRun) {
            batchRun = restoreActiveBatchRun() || createBatchRunBase();
        }
        return batchRun;
    }

    function appendBatchLog(message, type = 'info') {
        const run = ensureBatchRun();
        run.logs.push({
            at: new Date().toISOString(),
            type,
            message,
        });
        if (run.logs.length > 300) run.logs = run.logs.slice(-300);
        // 핫패스 LS 쓰기를 디바운스. 중요 상태 변경(setBatchStatus,
        // phase 결과, error, clearActiveBatchRun 등)은 다른 경로에서 persistBatchRun으로
        // 즉시 플러시되므로 일관성이 유지된다.
        persistBatchRunDebounced(run);
        renderBatchRun();
    }

    function setBatchStatus(status) {
        const run = ensureBatchRun();
        run.status = status;
        persistBatchRun(run);
        renderBatchRun();
    }

    async function fetchCurrentPageSegments(run) {
        const url = `/api/translate/strings/?project=${run.projectId}&target_language=${run.languageId}&file=${run.fileId}&page=${run.page}&page_size=${run.pageSize}`;
        const data = await apiJson(url);
        return normalizeSegmentListResponse(data);
    }

    function normalizeBatchNotesChunkSize(value = BATCH_NOTES_CHUNK_SIZE) {
        const n = Number(value);
        if (!Number.isFinite(n)) return BATCH_NOTES_CHUNK_SIZE;
        return Math.min(BATCH_NOTES_CHUNK_SIZE, Math.max(BATCH_NOTES_CHUNK_MIN, Math.round(n)));
    }

    function isRetryableBatchNotesError(error) {
        const status = Number(error?.status ?? error?.response?.status ?? error?.data?.status);
        if ([414, 431, 502, 503, 504].includes(status)) return true;
        const msg = String(error?.message || '');
        return /\b(414|431|502|503|504)\b|URI Too Long|Request Header Fields Too Large|Bad Gateway|Gateway Timeout|Service Unavailable/i.test(msg);
    }

    async function fetchBatchNotesChunk(chunk) {
        const query = chunk.map(id => `strings=${encodeURIComponent(id)}`).join('&');
        return apiJson(`/api/translate/string_notes/?${query}`);
    }

    function mergeBatchNotes(notesByStringId, noteData, allowedIdSet = null) {
        const stats = { keptStringIds: 0, ignoredStringIds: 0 };
        const ignoredIds = new Set();
        for (const note of (noteData?.data || [])) {
            for (const sid of (note.strings || [])) {
                const id = normalizeId(sid);
                if (allowedIdSet && !allowedIdSet.has(String(id))) {
                    ignoredIds.add(String(id));
                    continue;
                }
                const bucket = (notesByStringId[id] ||= []);
                // 청크가 나뉘어도 동일 note.id가 여러 청크에 속한 세그먼트를 공유할 수 있으므로
                // (note.strings 배열이 청크 경계를 걸칠 때) note.id 기준 dedupe.
                if (note.id != null && bucket.some(n => n._id === note.id)) continue;
                bucket.push({ col: note.col, content: note.content, _id: note.id });
                stats.keptStringIds += 1;
            }
        }
        stats.ignoredStringIds = ignoredIds.size;
        Object.defineProperty(stats, 'ignoredIds', {
            value: Array.from(ignoredIds),
            enumerable: false,
            configurable: true,
        });
        return stats;
    }

    async function fetchBatchNotes(expectedIds, opts = {}) {
        if (!expectedIds.length) return {};
        // 레퍼런스 주의: string_notes 는 반복 파라미터 형식만 지원하며, URL 길이가 길면 서버가 502/무응답이 될 수 있다.
        // 기본 100개 청크로 시작하되 retryable 서버/URL 실패는 청크를 절반으로 줄여 같은 offset을 재시도한다.
        const uniqueIds = Array.from(new Set(expectedIds.map(id => String(id))));
        const allowedIdSet = new Set(uniqueIds);
        const notesByStringId = {};
        const stats = { keptStringIds: 0, ignoredStringIds: 0 };
        const ignoredIds = new Set();
        let chunkSize = normalizeBatchNotesChunkSize(opts.chunkSize);
        for (let i = 0; i < uniqueIds.length;) {
            const chunk = uniqueIds.slice(i, i + chunkSize);
            try {
                const noteData = await fetchBatchNotesChunk(chunk);
                const chunkStats = mergeBatchNotes(notesByStringId, noteData, allowedIdSet);
                stats.keptStringIds += chunkStats.keptStringIds;
                for (const ignoredId of (chunkStats.ignoredIds || [])) ignoredIds.add(ignoredId);
                stats.ignoredStringIds = ignoredIds.size;
                i += chunk.length;
            } catch (error) {
                if (isRetryableBatchNotesError(error) && chunkSize > BATCH_NOTES_CHUNK_MIN) {
                    const previousSize = chunkSize;
                    chunkSize = Math.max(BATCH_NOTES_CHUNK_MIN, Math.floor(chunkSize / 2));
                    appendBatchLog(`备注 조회 청크 ${previousSize}개 실패 — ${chunkSize}개로 줄여 재시도`, 'warn');
                    continue;
                }
                throw error;
            }
        }
        // 내부 _id 키는 소비측에 노출할 필요 없으므로 제거.
        for (const id of Object.keys(notesByStringId)) {
            notesByStringId[id] = notesByStringId[id].map(({ col, content }) => ({ col, content }));
        }
        Object.defineProperty(notesByStringId, '__stats', {
            value: stats,
            enumerable: false,
            configurable: true,
        });
        return notesByStringId;
    }

    async function fetchSavedResultSnapshot(storageStringId) {
        const seg = await fetchSegmentDetail(storageStringId);
        // seg=null(요청 stringId와 응답 mismatch / fetch 실패)을
        //   raw='' empty cell과 구분하기 위해 fetchOk 플래그 동봉. 호출부에서
        //   "비어있어서 OK" 판정과 "조회 자체 실패" 판정을 분리한다.
        return {
            raw: seg?.active_result?.result || '',
            segment: seg,
            fetchOk: seg !== null,
        };
    }

    function getWorkflowBasePrompt(phaseTag) {
        // Phase별 사용자 슬롯이 있으면 그 본문을 사용.
        // 슬롯 본문(또는 디폴트 시드) 위에 Phase frame을 항상 prepend.
        // frame/default seed는 BATCH_PHASE_PROMPT_CONFIG를 통해 읽는다.
        const slot = phaseTagToSlot(phaseTag);
        if (!slot) {
            throw new Error(`getWorkflowBasePrompt: 알 수 없는 phaseTag "${phaseTag}". phase1/phase2/phase3 중 하나여야 합니다.`);
        }
        const storedMap = loadBatchPhasePrompts();
        const stored = (storedMap[slot] || '').trim();
        const body = stored || (getBatchPhasePromptDefault(slot) || '').trim();
        if (!body) {
            throw new Error(`Phase 프롬프트 슬롯 [${slot}] 본문과 디폴트 시드가 모두 비어 있습니다. 설정 탭에서 프롬프트를 채워주세요.`);
        }
        return `${getBatchPhaseFrame()}\n\n${body}`;
    }

    function formatBatchSegmentList(run) {
        const rows = ['no\tid\tlimit\tsrc\ttb\tnotes'];
        (run.segments || []).forEach((seg, index) => {
            const id = normalizeId(seg.id);
            const notes = (run.notesByStringId?.[id] || [])
                .sort((a, b) => a.col - b.col)
                .map(note => `c${note.col}=${note.content}`)
                .join('; ');

            const terms = (seg.match_terms || [])
                .map(term => {
                    const src = term.trans?.['zh-Hans'] || term.trans?.zh || '';
                    const dst = term.trans?.ko || '';
                    return src && dst ? `${src}=>${dst}` : null;
                })
                .filter(Boolean)
                .join('; ');

            rows.push([
                index + 1,
                id,
                Number(seg.char_limit) > 0 ? seg.char_limit : '-',
                normalizePromptTableCell(seg.origin_string || ''),
                normalizePromptTableCell(terms),
                normalizePromptTableCell(notes),
            ].join('\t'));
        });
        return [
            '# SEGMENTS_TSV',
            'Columns: no, id, limit, src, tb, notes',
            rows.join('\n'),
        ].join('\n');
    }

    function buildBatchPhasePrompt(phaseTag, run, extraBlocks, finalInstruction, attemptId) {
        const tbSummaryBlock = formatBatchTbSummary(run.tbSummary || buildBatchTbSummary(run.segments));
        // Phase 1 JSON만 attempt_id echo로 stale을 확인한다.
        // Phase 2/3 TSV는 스크립트가 readback 시 attempt_id를 내부 부착한다.
        const shouldEchoAttemptId = phaseTag === PHASE_TAGS.PHASE1 && !!attemptId;
        const attemptBlock = shouldEchoAttemptId ? [
            '',
            `# attempt_id 강제: 응답 JSON 최상위에 "attempt_id":"${attemptId}"를 그대로 복사하세요.`,
        ] : [];
        // Phase 2/3에 한해 활성 카테고리 가이드라인을 주입.
        //   Phase 1은 카테고리 자체를 결정하는 단계라 주입하지 않는다.
        //   activeCategoryIds가 비어있거나 모든 슬롯이 비면 빈 문자열 → 블록 생략.
        //   Phase 3(검수)에서는 최소한의 체크리스트만 추출해 토큰 절감 (Phase 2 번역은 전체 본문 유지).
        const categoryBlocks = (phaseTag === PHASE_TAGS.PHASE2 || phaseTag === PHASE_TAGS.PHASE3)
            ? (function () {
                const checklistOnly = (phaseTag === PHASE_TAGS.PHASE3);
                const block = buildActiveCategoryGuidelinesBlock(run.activeCategoryIds || [], { checklistOnly });
                return block ? ['---', block] : [];
            })()
            : [];
        return [
            getWorkflowBasePrompt(phaseTag),
            '---',
            '# 파일 정보',
            `- 프로젝트 ID: ${run.projectId}`,
            `- 파일 ID: ${run.fileId}`,
            `- 처리 대상: 현재 페이지 ${run.segments.length}개 세그먼트`,
            '',
            ...(tbSummaryBlock ? [tbSummaryBlock, ''] : []),
            formatBatchSegmentList(run),
            '',
            ...(extraBlocks.length ? [...extraBlocks, ''] : []),
            ...(categoryBlocks.length ? [...categoryBlocks, ''] : []),
            '---',
            '',
            `[CURRENT_PHASE: ${phaseTag}]`,
            ...(shouldEchoAttemptId ? [`[ATTEMPT_ID: ${attemptId}]`] : []),
            '',
            finalInstruction,
            ...attemptBlock,
        ].join('\n');
    }

    function getBatchExpectedIds(run) {
        return (run.segments || []).map(seg => normalizeId(seg.id));
    }

    function isTsvBatchOutputPhase(phaseTag) {
        return phaseTag === PHASE_TAGS.PHASE2 || phaseTag === PHASE_TAGS.PHASE3;
    }

    function getBatchPhaseOutputExpectedIds(run, phaseTag) {
        if (phaseTag === PHASE_TAGS.PHASE3) {
            return (run.phase2?.parsed?.translations || []).map(item => normalizeId(item.id));
        }
        return getBatchExpectedIds(run);
    }

    function getBatchPhaseOutputParseContext(run, phaseTag, attemptId = '') {
        return {
            attemptId,
            phase1: run.phase1?.parsed,
            phase2: run.phase2?.parsed,
            expectedIds: getBatchPhaseOutputExpectedIds(run, phaseTag),
        };
    }

    function formatBatchPhaseOutputDiagnosticsSummary(parseResult) {
        if (!parseResult) return 'output=unknown';
        const diagnostics = parseResult.diagnostics || {};
        const malformed = Array.isArray(diagnostics.malformedRows) ? diagnostics.malformedRows.length : 0;
        const extra = Array.isArray(diagnostics.extraIds) ? diagnostics.extraIds.length : 0;
        const missing = Array.isArray(diagnostics.missingIds) ? diagnostics.missingIds.length : 0;
        const duplicate = Array.isArray(diagnostics.duplicateIds) ? diagnostics.duplicateIds.length : 0;
        return [
            `output=${parseResult.sourceFormat || 'unknown'}`,
            `rows=${diagnostics.rowsCount ?? 0}`,
            `malformed=${malformed}`,
            `extra=${extra}`,
            `missing=${missing}`,
            `duplicates=${duplicate}`,
        ].join(', ');
    }

    function getTsvMalformedOnlyIssue(parseResult) {
        if (parseResult?.sourceFormat !== 'tsv') return null;
        const diagnostics = parseResult.diagnostics || {};
        const rowsCount = Number(diagnostics.rowsCount) || 0;
        const malformedRows = Array.isArray(diagnostics.malformedRows) ? diagnostics.malformedRows : [];
        if (!malformedRows.length || rowsCount > 0) return null;
        return {
            rowsCount,
            malformedCount: malformedRows.length,
            malformedRows,
        };
    }

    function formatTsvMalformedOnlyMessage(phaseLabel, issue) {
        return `${phaseLabel} TSV 해석 실패: malformed rows ${issue.malformedCount}, parsed rows ${issue.rowsCount}`;
    }

    function buildPhase1CompactPrompt(run, attemptId) {
        const expectedIds = getBatchExpectedIds(run);
        return buildBatchPhasePrompt(
            PHASE_TAGS.PHASE1,
            run,
            [
                '---',
                '# Compact JSON output contract',
                '이 UI 실행에서는 상세 Phase 1 출력 스키마를 사용하지 않습니다.',
                '아래 compact 스키마만 사용하세요. 문자열 설명은 짧게 쓰고, reason/next_step_proposal/긴 문장 필드는 만들지 마세요.',
                '',
                '# Allowed IDs',
                'groups[].ids에는 아래 id만 사용할 수 있습니다.',
                '목록에 없는 인접 id, 추정 id, 숨은 id를 절대 추가하지 마세요.',
                'ID가 3씩 증가해 보여도 누락된 중간/앞뒤 id를 생성하지 마세요.',
                JSON.stringify(expectedIds),
                '',
                '```json',
                '{',
                '  "phase": "phase1",',
                '  "cats": [13, 2],',
                '  "note_schema": {"col8": "placeholder_zh", "col9": "placeholder_en"},',
                '  "groups": [',
                '    {"gid": "G1", "ids": [5840062], "cats": [13], "tone": "formal_mail", "rules": ["preserve_placeholders", "use_tb_terms"]}',
                '  ],',
                '  "global_rules": ["preserve_value_tokens"]',
                '}',
                '```',
            ],
            [
                `${run.segments.length}개 전체 세그먼트에 대해 Phase 1 분석을 수행하세요.`,
                '출력은 compact JSON 한 개만 허용합니다.',
                '모든 Allowed IDs가 정확히 하나의 groups[].ids에 포함되어야 합니다.',
                'Allowed IDs 밖의 id는 하나도 출력하지 마세요.',
                '설명형 문장, 마크다운, 추가 필드는 출력하지 마세요.',
            ].join('\n'),
            attemptId
        );
    }

    function buildPhase2CompactPrompt(run, attemptId) {
        const expectedIds = getBatchExpectedIds(run);
        return buildBatchPhasePrompt(
            PHASE_TAGS.PHASE2,
            run,
            [
                '---',
                '# 확정된 Phase 1 compact 결과',
                '아래 TSV는 직전 단계의 확정 결과입니다. gid, ids, cats, tone, rules를 그대로 사용하세요.',
                formatPhase1ResultTsv(run.phase1.parsed),
                '',
                '# Phase 2 TSV output contract',
                '아래 TSV만 출력하세요. JSON, markdown, 설명문, summary, notes는 출력하지 마세요.',
                '첫 줄은 반드시 `id<TAB>t` 헤더를 사용하세요.',
                '번역문 t에 줄바꿈이 필요하면 실제 줄바꿈이 아니라 리터럴 \\n으로 쓰세요.',
                '',
                'id\tt',
                '5840062\t번역문',
                '',
                '# Allowed IDs',
                'id 열에는 아래 id만 사용할 수 있습니다.',
                JSON.stringify(expectedIds),
            ],
            [
                `${run.segments.length}개 전체 세그먼트에 대해 Phase 2 번역을 수행하세요.`,
                'Phase 1 compact 결과의 그룹 전략을 그대로 따르세요.',
                'TSV에는 모든 Allowed IDs가 정확히 한 번씩 포함되어야 합니다.',
                'Allowed IDs 밖의 id는 하나도 출력하지 마세요.',
                '번역문에는 한국어 번역만 넣고 설명을 섞지 마세요.',
                'placeholder와 value token은 원문 그대로 보존하세요.',
            ].join('\n'),
            attemptId
        );
    }

    function buildPhase3CompactPrompt(run, attemptId) {
        const expectedIds = getBatchExpectedIds(run);
        return buildBatchPhasePrompt(
            PHASE_TAGS.PHASE3,
            run,
            [
                '---',
                '# 확정된 Phase 1 compact 결과',
                '아래 TSV는 확정된 그룹 전략입니다. 새 분석을 만들지 말고 그대로 따르세요.',
                formatPhase1ResultTsv(run.phase1.parsed),
                '',
                '# 확정된 Phase 2 compact 결과',
                '아래 TSV의 t 열을 기준으로 검수하세요.',
                formatPhase2ResultTsv(run.phase2.parsed),
                '',
                '# Phase 3 TSV output contract',
                '수정이 필요한 행만 TSV로 출력하세요. 수정하지 않는 ID는 생략하세요.',
                '수정이 하나도 없으면 NO_CHANGES만 출력하세요.',
                '첫 줄은 `id<TAB>t<TAB>r` 헤더를 사용하세요.',
                'r은 짧은 reason code를 comma로 구분합니다. 예: term,placeholder,style,char_limit,grammar',
                '번역문 t에 줄바꿈이 필요하면 실제 줄바꿈이 아니라 리터럴 \\n으로 쓰세요.',
                '',
                'id\tt\tr',
                '5840062\t수정 번역문\tstyle',
                '',
                '# Allowed IDs',
                'id 열에는 아래 id만 사용할 수 있습니다.',
                JSON.stringify(expectedIds),
            ],
            [
                `${run.segments.length}개 전체 세그먼트에 대해 Phase 3 검수를 수행하세요.`,
                'Phase 2 번역을 기준으로 검수만 수행하고, 번역을 처음부터 다시 만들지 마세요.',
                '수정이 필요한 ID만 TSV에 출력하고, 생략한 ID는 Phase 2 번역을 유지하세요.',
                'Allowed IDs 밖의 id는 하나도 출력하지 마세요.',
                '문제 없으면 반드시 NO_CHANGES만 출력하세요.',
                '수정 번역문 t에는 한국어 최종 번역만 넣고 설명을 섞지 마세요.',
                'placeholder와 value token은 원문 그대로 보존하세요.',
            ].join('\n'),
            attemptId
        );
    }

    async function waitForExpectedBatchResult(run, expectedPhase, previousRaw, expectedAttemptId, opts = {}) {
        const maxAttempts = Math.max(1, Number(opts.maxAttempts) || BATCH_RESULT_RETRY_ATTEMPTS);
        const intervalMs = Math.max(0, Number(opts.intervalMs) || BATCH_RESULT_RETRY_INTERVAL_MS);
        const logLabel = opts.logLabel || '결과 조회';
        const expectedPhaseLabel = phaseDisplayLabel(expectedPhase);
        let lastRaw = '';
        let lastParsed = null;
        let lastInspection = null;
        let lastShapeSummary = '';
        let lastShapeIssue = null;
        let lastTsvMalformedIssue = null;
        // attempt_id mismatch 추적용. loop를 빠져나간 뒤
        //   "phase는 맞지만 attempt_id가 다른" 케이스를 STALE로 분류한다.
        let lastAttemptMismatch = null;

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            const snapshot = await fetchSavedResultSnapshot(run.storageStringId);
            // fetchOk 실패는 빈 셀로 간주하지 않고 fail-closed로 중단한다.
            if (!snapshot.fetchOk) {
                appendBatchLog(`${logLabel} ${attempt}차: storage cell snapshot 조회 실패 — 대기`, 'warn');
                if (attempt < maxAttempts) {
                    await sleep(intervalMs);
                    continue;
                }
                throw makeWorkflowError(`${expectedPhaseLabel} 결과 조회 중 storage cell snapshot 조회가 끝까지 실패했습니다. 페이지 새로고침 후 재시도하세요.`, 'SNAPSHOT_FAIL');
            }
            const raw = snapshot.raw;
            lastRaw = raw;
            let parsed = null;
            let parsedResult = null;
            try {
                if (expectedPhase === PHASE_TAGS.PHASE1) {
                    // expectedPhase를 넘겨 다중 JSON 후보 중 phase 일치 후보 우선 선택.
                    //   호출부가 expectedPhase를 넘겨야 phase 우선 분기가 실제로 동작한다.
                    parsed = parseWorkflowJson(raw, expectedPhase);
                    parsedResult = { parsed, sourceFormat: 'json', diagnostics: null };
                } else {
                    parsedResult = parseBatchPhaseOutput(raw, expectedPhase, getBatchPhaseOutputParseContext(run, expectedPhase, expectedAttemptId));
                    parsed = parsedResult.parsed;
                }
                lastParsed = parsed;
                lastInspection = { ok: true, parsed, sourceFormat: parsedResult.sourceFormat, diagnostics: parsedResult.diagnostics };
            } catch (error) {
                lastInspection = isTsvBatchOutputPhase(expectedPhase)
                    ? { ok: false, error, context: null }
                    : inspectSavedJson(raw, expectedPhase);
            }

            const changed = raw !== previousRaw;
            const savedIssue = parsed ? null : classifySavedResult(raw);
            const tsvMalformedIssue = getTsvMalformedOnlyIssue(parsedResult);
            const shape = parsedResult?.sourceFormat === 'tsv'
                ? null
                : summarizeSavedResultShape(raw, expectedPhase);
            const shapeSummary = parsedResult?.sourceFormat === 'tsv'
                ? formatBatchPhaseOutputDiagnosticsSummary(parsedResult)
                : formatSavedResultShapeSummary(shape);
            const shapeIssue = parsedResult?.sourceFormat === 'tsv'
                ? null
                : classifySavedResultShapeIssue(shape, { requireAttemptId: !!expectedAttemptId });
            lastShapeSummary = shapeSummary;
            lastShapeIssue = shapeIssue;
            lastTsvMalformedIssue = tsvMalformedIssue;
            appendBatchLog(`${logLabel} ${attempt}차: changed=${changed}, phase=${parsed?.phase ? phaseDisplayLabel(parsed.phase) : '미확인'}, length=${raw.length}, issue=${savedIssue?.type || '-'}, ${shapeSummary}`);

            if (savedIssue) {
                throw makeWorkflowError(`${expectedPhaseLabel} 저장 결과가 ${savedIssue.type}입니다. ${savedIssue.message}`, savedIssue.type);
            }

            if (changed && tsvMalformedIssue) {
                throw makeWorkflowError(
                    formatTsvMalformedOnlyMessage(expectedPhaseLabel, tsvMalformedIssue),
                    'PARSE_ERROR',
                    { expectedPhase, batchOutputDiagnostics: parsedResult.diagnostics }
                );
            }

            if (changed && shapeIssue) {
                throw makeWorkflowError(
                    `${expectedPhaseLabel} 저장본 구조 오류: ${shapeIssue.message} (${shapeSummary})`,
                    'SAVED_RESULT_SHAPE_ERROR',
                    {
                        expectedPhase,
                        savedResultShapeSummary: shapeSummary,
                        savedResultShapeIssue: shapeIssue,
                    }
                );
            }

            if (parsed?.phase === expectedPhase && changed) {
                // attempt_id echo 검증.
                //   응답에 attempt_id가 누락되었거나 expected와 다르면 다음 회차까지 대기.
                //   loop 종료까지도 일치 못 하면 아래에서 STALE_RESULT로 분류.
                if (expectedAttemptId && parsedResult.sourceFormat !== 'tsv') {
                    const got = parsed.attempt_id || parsed.attemptId || null;
                    if (got !== expectedAttemptId) {
                        lastAttemptMismatch = got;
                        appendBatchLog(`결과 ${attempt}차: phase 일치하나 attempt_id mismatch (expected=${expectedAttemptId}, got=${got || '없음'}) — 대기`, 'warn');
                        await sleep(intervalMs);
                        continue;
                    }
                }
                return { raw, parsed };
            }

            await sleep(intervalMs);
        }

        // phase는 맞지만 attempt_id가 끝까지 mismatch면 stale로 명시.
        if (expectedAttemptId && lastParsed?.phase === expectedPhase && lastAttemptMismatch !== null) {
            throw makeWorkflowError(`${expectedPhaseLabel} 응답의 attempt_id가 일치하지 않습니다 (expected=${expectedAttemptId}, got=${lastAttemptMismatch || '없음'}). 이전 실행 결과가 그대로 남아 있을 가능성이 큽니다.`, 'STALE_RESULT');
        }

        if (opts.acceptSameRawWhenAlreadyValid && lastParsed?.phase === expectedPhase && lastRaw === previousRaw) {
            return { raw: lastRaw, parsed: lastParsed, sameRaw: true };
        }

        if (lastParsed?.phase === expectedPhase) {
            throw makeWorkflowError(`${expectedPhaseLabel} 결과가 기존 저장본과 같아 새 결과 반영 여부를 확인할 수 없습니다. storage string을 정리하거나 결과 다시 읽기를 사용하세요.`, 'STALE_RESULT');
        }

        if (lastParsed?.phase && lastParsed.phase !== expectedPhase) {
            throw makeWorkflowError(`${expectedPhaseLabel} 대신 ${phaseDisplayLabel(lastParsed.phase)} 저장본이 확인되었습니다.`, 'STALE_RESULT');
        }

        if (lastRaw === previousRaw) {
            throw makeWorkflowError(`${expectedPhaseLabel} 결과가 저장본에 반영되지 않았습니다. storage string 기존 번역이 유지된 상태일 수 있습니다.`, 'STALE_RESULT');
        }

        if (lastTsvMalformedIssue) {
            throw makeWorkflowError(
                formatTsvMalformedOnlyMessage(expectedPhaseLabel, lastTsvMalformedIssue),
                'PARSE_ERROR',
                { expectedPhase, batchOutputDiagnostics: lastInspection?.diagnostics || null }
            );
        }

        if (lastShapeIssue) {
            throw makeWorkflowError(
                `${expectedPhaseLabel} 저장본 구조 오류: ${lastShapeIssue.message} (${lastShapeSummary})`,
                'SAVED_RESULT_SHAPE_ERROR',
                {
                    expectedPhase,
                    savedResultShapeSummary: lastShapeSummary,
                    savedResultShapeIssue: lastShapeIssue,
                }
            );
        }

        if (lastInspection && !lastInspection.ok) {
            const context = lastInspection.context?.position != null
                ? ` 위치=${lastInspection.context.position}`
                : '';
            const formatLabel = isTsvBatchOutputPhase(expectedPhase) ? 'TSV/JSON' : 'JSON';
            throw makeWorkflowError(`${expectedPhaseLabel} 결과 ${formatLabel} 파싱 실패:${context} ${lastInspection.error.message}`, 'PARSE_ERROR');
        }

        throw new Error(`${expectedPhaseLabel} 결과가 저장본에서 확인되지 않았습니다.`);
    }

    async function waitForExpectedBatchResultWithStaleConfirm(run, expectedPhase, previousRaw, expectedAttemptId, opts = {}) {
        try {
            return await waitForExpectedBatchResult(run, expectedPhase, previousRaw, expectedAttemptId, opts);
        } catch (error) {
            if (error?.workflowCode !== 'STALE_RESULT') throw error;
            appendBatchLog(`${phaseDisplayLabel(expectedPhase)} 결과가 stale로 분류되어 짧게 재확인합니다.`, 'warn');
            return waitForExpectedBatchResult(run, expectedPhase, previousRaw, expectedAttemptId, {
                ...opts,
                maxAttempts: BATCH_STALE_CONFIRM_ATTEMPTS,
                intervalMs: BATCH_STALE_CONFIRM_INTERVAL_MS,
                logLabel: 'stale 확인 조회',
            });
        }
    }
