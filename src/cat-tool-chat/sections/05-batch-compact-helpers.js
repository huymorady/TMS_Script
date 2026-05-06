
    // ========================================================================
    // §5  Batch compact workflow helpers
    // ========================================================================
    function normalizeSegmentListResponse(listData) {
        const payload = listData?.data;

        if (Array.isArray(payload)) {
            return {
                segments: payload,
                meta: { shape: 'data[]', count: payload.length },
            };
        }

        if (payload && typeof payload === 'object') {
            const items = Array.isArray(payload.items)
                ? payload.items
                : Array.isArray(payload.results)
                    ? payload.results
                    : [];
            return {
                segments: items,
                meta: {
                    shape: Array.isArray(payload.items)
                        ? 'data.items[]'
                        : Array.isArray(payload.results)
                            ? 'data.results[]'
                            : 'data{}',
                    count: payload.count ?? items.length,
                    page: payload.page,
                    totalPage: payload.total_page,
                },
            };
        }

        return {
            segments: [],
            meta: { shape: typeof payload, count: 0 },
        };
    }

    function normalizeId(id) {
        if (id == null) return '';
        const n = Number(id);
        if (Number.isFinite(n)) return n;
        return String(id ?? '').trim();
    }

    function analyzeIdCoverage(expectedIds, actualIds) {
        const expected = expectedIds.map(normalizeId);
        const actual = actualIds.map(normalizeId);
        const expectedSet = new Set(expected);
        const actualSet = new Set(actual);
        const seen = new Set();
        const duplicates = [];

        for (const id of actual) {
            if (seen.has(id) && !duplicates.includes(id)) duplicates.push(id);
            seen.add(id);
        }

        return {
            ok: expected.length === actual.length &&
                expected.every(id => actualSet.has(id)) &&
                actual.every(id => expectedSet.has(id)) &&
                duplicates.length === 0,
            missing: expected.filter(id => !actualSet.has(id)),
            extra: actual.filter(id => !expectedSet.has(id)),
            duplicates,
            expectedCount: expected.length,
            actualCount: actual.length,
        };
    }

    function getExtraOnlyRepairThreshold(expectedCount) {
        const n = Number(expectedCount);
        const base = Number.isFinite(n) && n > 0 ? n : 0;
        return Math.max(3, Math.ceil(base * 0.02));
    }

    function hasItems(value) {
        return Array.isArray(value) && value.length > 0;
    }

    function hasBlockingRepairIssues(phaseTag, validation) {
        if (phaseTag === PHASE_TAGS.PHASE1) {
            return hasItems(validation?.invalidGroups) ||
                (Number.isFinite(Number(validation?.groupsCount)) && Number(validation.groupsCount) <= 0) ||
                (Number.isFinite(Number(validation?.knownCategoryIdsCount)) && Number(validation.knownCategoryIdsCount) <= 0);
        }
        if (phaseTag === PHASE_TAGS.PHASE2) {
            return hasItems(validation?.wrongGroups) ||
                hasItems(validation?.invalidTranslationType) ||
                hasItems(validation?.emptyTranslations) ||
                hasItems(validation?.missingPlaceholders) ||
                hasItems(validation?.extraPlaceholders) ||
                hasItems(validation?.hanjaLike);
        }
        if (phaseTag === PHASE_TAGS.PHASE3) {
            return hasItems(validation?.wrongGroups) ||
                hasItems(validation?.missingTField) ||
                hasItems(validation?.invalidTType) ||
                hasItems(validation?.invalidReasons) ||
                hasItems(validation?.emptyFinals) ||
                hasItems(validation?.missingPlaceholders) ||
                hasItems(validation?.extraPlaceholders) ||
                hasItems(validation?.hanjaLike);
        }
        return true;
    }

    function classifyCoverageRepair(phaseTag, parsed, validation, expectedIds) {
        const coverage = validation?.coverage;
        const extra = Array.isArray(coverage?.extra) ? coverage.extra.map(normalizeId) : [];
        const missing = Array.isArray(coverage?.missing) ? coverage.missing : [];
        const duplicates = Array.isArray(coverage?.duplicates) ? coverage.duplicates : [];
        const expectedCount = Number.isFinite(Number(coverage?.expectedCount))
            ? Number(coverage.expectedCount)
            : (Array.isArray(expectedIds) ? expectedIds.length : 0);
        const threshold = getExtraOnlyRepairThreshold(expectedCount);
        const phaseMatches = parsed?.phase === phaseTag;
        const actualCount = Number(coverage?.actualCount);
        const actualDeltaOk = !Number.isFinite(actualCount) || actualCount === expectedCount + extra.length;

        if (validation?.ok) return { repairable: false, reason: 'already_ok', extra, threshold };
        if (!phaseMatches) return { repairable: false, reason: 'phase_mismatch', extra, threshold };
        if (!extra.length) return { repairable: false, reason: 'no_extra_ids', extra, threshold };
        if (missing.length || duplicates.length) return { repairable: false, reason: 'not_extra_only', extra, threshold };
        if (extra.length > threshold) return { repairable: false, reason: 'too_many_extra_ids', extra, threshold };
        if (!actualDeltaOk) return { repairable: false, reason: 'coverage_count_mismatch', extra, threshold };
        if (hasBlockingRepairIssues(phaseTag, validation)) return { repairable: false, reason: 'other_validation_failures', extra, threshold };
        return { repairable: true, reason: 'coverage_extra_only', extra, threshold };
    }

    function clonePlainJson(value) {
        return JSON.parse(JSON.stringify(value));
    }

    function repairPhase1ExtraIds(parsed, allowedIds) {
        const allowed = new Set((allowedIds || []).map(id => String(normalizeId(id))));
        const next = clonePlainJson(parsed);
        const removedIds = [];
        const removedGroups = [];
        next.groups = (Array.isArray(next.groups) ? next.groups : []).map(group => {
            const before = Array.isArray(group.ids) ? group.ids : [];
            const kept = before.filter(id => {
                const keep = allowed.has(String(normalizeId(id)));
                if (!keep) removedIds.push(normalizeId(id));
                return keep;
            });
            return { ...group, ids: kept };
        }).filter(group => {
            if (group.ids.length) return true;
            removedGroups.push(group.gid || null);
            return false;
        });
        return { parsed: next, removedIds, removedGroups };
    }

    function repairPhase2ExtraIds(parsed, allowedIds) {
        const allowed = new Set((allowedIds || []).map(id => String(normalizeId(id))));
        const next = clonePlainJson(parsed);
        const removedIds = [];
        next.translations = (Array.isArray(next.translations) ? next.translations : []).filter(item => {
            const keep = allowed.has(String(normalizeId(item?.id)));
            if (!keep) removedIds.push(normalizeId(item?.id));
            return keep;
        });
        return { parsed: next, removedIds, removedGroups: [] };
    }

    function repairPhase3ExtraIds(parsed, allowedIds) {
        const allowed = new Set((allowedIds || []).map(id => String(normalizeId(id))));
        const next = clonePlainJson(parsed);
        const removedIds = [];
        next.revisions = (Array.isArray(next.revisions) ? next.revisions : []).filter(item => {
            const keep = allowed.has(String(normalizeId(item?.id)));
            if (!keep) removedIds.push(normalizeId(item?.id));
            return keep;
        });
        return { parsed: next, removedIds, removedGroups: [] };
    }

    function repairParsedPhaseExtraIds(phaseTag, parsed, validation, allowedIds) {
        const classification = classifyCoverageRepair(phaseTag, parsed, validation, allowedIds);
        if (!classification.repairable) {
            return { applied: false, reason: classification.reason, threshold: classification.threshold };
        }

        const result = phaseTag === PHASE_TAGS.PHASE1
            ? repairPhase1ExtraIds(parsed, allowedIds)
            : phaseTag === PHASE_TAGS.PHASE2
                ? repairPhase2ExtraIds(parsed, allowedIds)
                : repairPhase3ExtraIds(parsed, allowedIds);
        const removedIds = Array.from(new Set(result.removedIds.map(normalizeId)));
        return {
            applied: removedIds.length > 0,
            parsed: result.parsed,
            metadata: {
                applied: true,
                kind: 'coverage_extra_only',
                removedIds,
                removedGroups: result.removedGroups.filter(gid => gid != null),
                revalidated: false,
                threshold: classification.threshold,
                repairedAt: new Date().toISOString(),
            },
        };
    }

    // === SHARED TOKEN PATTERN ===
    // 동일한 union을 cat-tool-shortcuts.user.js / cat-tool-tb.user.js와 공유한다.
    // 세 스크립트 중 하나라도 수정하면 나머지 두 곳도 함께 갱신한다.
    // 커버:
    //   - {value1}, {0}, {한글}, {value-1}, {user.name} 등 중괄호 플레이스홀더
    //   - %1$s, %2$d, %1$@, %1$i, %1$f 등 위치적 printf
    //   - %@, %s, %d, %i, %f, %05d, %3.2f 등 단순 printf + width spec
    //   - %u, %x, %X, %o, %c, %p, %g, %e 등 추가 printf 타입
    //   - %ld, %lld, %lu, %llu 등 long/longlong 수식
    //   - \n, \r, \t 이스케이프 시퀀스
    //   - <br>, <color=...>, <b>, <size=N>, <sprite=N> 등 임의 HTML/Unity rich text 태그
    //   - [color=#...], [b], [url=...], [sprite] 등 임의 BBCode 태그
    const TOKEN_PATTERN_PARTS = Object.freeze({
        bracePlaceholder: '\\{[^{}]+\\}',                 // 중괄호 플레이스홀더
        positionalPrintf: '%\\d+\\$[sdifuxXocpge@]',       // 위치적 printf
        longPrintf: '%[0-9]*(?:\\.[0-9]+)?l{1,2}[diouxX]', // %ld %lld %lu %llu
        simplePrintf: '%[0-9]*(?:\\.[0-9]+)?[sdifuxXocpge@]', // 단순 printf + width/precision
        escapedControl: '\\\\[nrt]',                       // \n \r \t 리터럴
        richTextTag: '</?[a-zA-Z][^>]*>',                   // 임의 HTML/Unity rich text
        bbcodeTag: '\\[/?[a-zA-Z][^\\]]*\\]',              // 임의 BBCode
    });

    function buildTokenPattern(parts = TOKEN_PATTERN_PARTS) {
        const source = Array.isArray(parts) ? parts.join('|') : Object.values(parts).join('|');
        return new RegExp(source, 'g');
    }

    const TOKEN_PATTERN = buildTokenPattern();
    const ESCAPED_MARKUP_TAG_PATTERN = /&lt;\/?[a-zA-Z][^<>]*?&gt;/g;
    const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;
    const NUMBER_SEQUENCE_PATTERN = /[+-]?\d[\d,]*(?:\.\d+)?(?:[-/]\d[\d,]*(?:\.\d+)?)*%?/g;

    function listEscapedMarkupTags(text) {
        return String(text || '').match(ESCAPED_MARKUP_TAG_PATTERN) || [];
    }

    function countChar(text, ch) {
        return Array.from(String(text || '')).filter(c => c === ch).length;
    }

    function trimUrlToken(token) {
        let out = String(token || '').replace(/[.,;:!?，。！？、]+$/g, '');
        const closingPairs = { ')': '(', ']': '[', '}': '{' };
        while (out) {
            const close = out[out.length - 1];
            const open = closingPairs[close];
            if (!open) break;
            if (countChar(out, close) <= countChar(out, open)) break;
            out = out.slice(0, -1);
        }
        return out;
    }

    function listUrls(text) {
        return (String(text || '').match(URL_PATTERN) || [])
            .map(trimUrlToken)
            .filter(Boolean);
    }

    function stripNumberPreservationNoise(text) {
        return String(text || '')
            .replace(TOKEN_PATTERN, ' ')
            .replace(ESCAPED_MARKUP_TAG_PATTERN, ' ')
            .replace(URL_PATTERN, ' ');
    }

    function listNumberSequences(text) {
        return stripNumberPreservationNoise(text).match(NUMBER_SEQUENCE_PATTERN) || [];
    }

    function buildOrderedPreservationMismatch(id, expected, actual, kind) {
        if (!expected.length && !actual.length) return null;
        if (expected.length === actual.length && expected.every((token, index) => token === actual[index])) return null;
        return { id, expected, actual, kind };
    }

    // 순서 있는 플레이스홀더 리스트 (중복 보존).
    //   extractPlaceholders는 Set 으로 중복을 떨구어 `%s %s` 순서 검사에는 쓰면 안 된다.
    function listPlaceholders(text) {
        return String(text || '').match(TOKEN_PATTERN) || [];
    }

    // hanja-like 검사 전 protected token을 제거한다.
    //   <color=...>, [color=#...] 같은 BBCode/HTML 태그 속 속성명이
    //   한자로 오인되는 경우가 있어 false positive가 발생했다.
    function stripProtectedTokens(text) {
        return String(text || '').replace(TOKEN_PATTERN, '');
    }

    function containsCjkIdeograph(text) {
        return /\p{Script=Han}/u.test(stripProtectedTokens(text));
    }

    function extractPlaceholders(text) {
        // presence(존재 여부) 검사용 — 중복 제거된 토큰 집합
        return Array.from(new Set(String(text || '').match(TOKEN_PATTERN) || []));
    }

    // 중복 플레이스홀더(`%s %s`)도 정확히 비교하기 위한 카운트 맵.
    // src/dst 토큰 카운트 차이를 비교하여 누락/초과 토큰을 토큰별 갯수까지 잡아낸다.
    function countPlaceholders(text) {
        const counts = new Map();
        for (const m of String(text || '').match(TOKEN_PATTERN) || []) {
            counts.set(m, (counts.get(m) || 0) + 1);
        }
        return counts;
    }

    // 토큰 카운트 기반 missing 검사. src 카운트 > dst 카운트인 토큰만 반환.
    // 반환 형식: [{ token, expected, actual }] — Phase 2/3 검증의 missingPlaceholders로 그대로 쓸 수 있음.
    function diffPlaceholderCounts(srcText, dstText) {
        const src = countPlaceholders(srcText);
        const dst = countPlaceholders(dstText);
        const out = [];
        for (const [token, n] of src) {
            const m = dst.get(token) || 0;
            if (m < n) out.push({ token, expected: n, actual: m });
        }
        return out;
    }

    // 토큰 카운트 기반 extra 검사. dst 카운트 > src 카운트인 토큰만 반환.
    // 원문에 없던 `{0}`가 번역에 끼어들거나, `%s`가 1→2로 늘어난 경우를 잡는다.
    // 반환 형식: [{ token, expected, actual }] (expected < actual)
    function diffPlaceholderExtras(srcText, dstText) {
        const src = countPlaceholders(srcText);
        const dst = countPlaceholders(dstText);
        const out = [];
        for (const [token, m] of dst) {
            const n = src.get(token) || 0;
            if (m > n) out.push({ token, expected: n, actual: m });
        }
        return out;
    }

    function countLiteralToken(text, token) {
        if (!token) return 0;
        return String(text || '').split(token).length - 1;
    }

    function normalizeEscapedControlTokensForSource(sourceText, targetText) {
        let text = String(targetText ?? '');
        const original = text;
        const src = String(sourceText || '');
        const replacements = { '\\n': 0, '\\r': 0, '\\t': 0 };

        if (src.includes('\\r') && src.includes('\\n')) {
            const before = text;
            text = text.replace(/\r\n/g, '\\r\\n');
            replacements['\\r'] += countLiteralToken(text, '\\r') - countLiteralToken(before, '\\r');
            replacements['\\n'] += countLiteralToken(text, '\\n') - countLiteralToken(before, '\\n');
        } else if (src.includes('\\n')) {
            const before = text;
            text = text.replace(/\r\n/g, '\\n').replace(/\n/g, '\\n');
            replacements['\\n'] += countLiteralToken(text, '\\n') - countLiteralToken(before, '\\n');
        } else if (src.includes('\\r')) {
            const before = text;
            text = text.replace(/\r\n/g, '\\r').replace(/\r/g, '\\r');
            replacements['\\r'] += countLiteralToken(text, '\\r') - countLiteralToken(before, '\\r');
        }

        if (src.includes('\\t')) {
            const before = text;
            text = text.replace(/\t/g, '\\t');
            replacements['\\t'] += countLiteralToken(text, '\\t') - countLiteralToken(before, '\\t');
        }

        return { text, changed: text !== original, replacements };
    }

    function repairParsedEscapedControlTokens(phaseTag, parsed, segmentSource) {
        const sourceById = new Map((segmentSource || []).map(seg => [normalizeId(seg.id), seg]));
        const listKey = phaseTag === PHASE_TAGS.PHASE2 ? 'translations' : phaseTag === PHASE_TAGS.PHASE3 ? 'revisions' : null;
        if (!listKey || !Array.isArray(parsed?.[listKey])) {
            return { applied: false, parsed, metadata: null };
        }

        let changedParsed = null;
        const changedIds = [];
        const totals = { '\\n': 0, '\\r': 0, '\\t': 0 };

        parsed[listKey].forEach((item, index) => {
            if (typeof item?.t !== 'string') return;
            const id = normalizeId(item.id);
            const src = sourceById.get(id)?.origin_string || '';
            const normalized = normalizeEscapedControlTokensForSource(src, item.t);
            if (!normalized.changed) return;

            if (!changedParsed) {
                changedParsed = { ...parsed, [listKey]: parsed[listKey].map(entry => ({ ...entry })) };
            }
            changedParsed[listKey][index].t = normalized.text;
            changedIds.push(id);
            totals['\\n'] += normalized.replacements['\\n'] || 0;
            totals['\\r'] += normalized.replacements['\\r'] || 0;
            totals['\\t'] += normalized.replacements['\\t'] || 0;
        });

        if (!changedParsed) return { applied: false, parsed, metadata: null };
        return {
            applied: true,
            parsed: changedParsed,
            metadata: {
                kind: 'escaped_control_tokens',
                changedCount: changedIds.length,
                changedIds,
                replacements: totals,
            },
        };
    }

    function stripCodeFence(text) {
        // 모든 ```json/``` 펜스를 제거. LLM이 두 개 블록을 붙이거나 닫는 펜스를
        // 빠뜨려도 안전하게 본문을 노출시키기 위해 글로벌 치환을 사용.
        return String(text || '')
            .trim()
            .replace(/```(?:json)?\s*/gi, '')
            .replace(/```/g, '')
            .trim();
    }

    // 텍스트에서 첫 번째 균형 잡힌 JSON 객체/배열 substring을 추출.
    // 문자열 리터럴과 이스케이프를 인지하므로 본문 뒤에 자연어/추가 블록이
    // 붙어 있어도 첫 완전 객체만 반환한다. 못 찾으면 null.
    // 앞쪽 닫히지 않은 `{` (예: "예: {")이 있으면 다음 후보에서 계속 탐색.
    //   이전에는 첫 시작점이 닫히지 않으면 바로 null 반환해서 뒤 정상 JSON을 놓쳐다.
    // extractAllJsonCandidates에 위임해 첫 후보만 반환한다.
    function extractFirstJsonValue(text) {
        const all = extractAllJsonCandidates(text);
        return all.length ? all[0] : null;
    }

    // 본문에서 모든 균형 잡힌 JSON 후보를 순서대로 추출.
    //   앞쪽 "닫힌 엉뚱한 JSON"(예: `{"example":true}`)이 있어도 뒤의 진짜 JSON을
    //   parseWorkflowJson이 expectedPhase로 골라낼 수 있도록 다중 후보를 제공.
    //   닫히지 않은 시작점은 건너뛴다.
    function extractAllJsonCandidates(text) {
        const src = String(text || '');
        const out = [];
        for (let i = 0; i < src.length; i++) {
            const ch = src[i];
            if (ch !== '{' && ch !== '[') continue;
            const open = ch;
            const close = ch === '{' ? '}' : ']';
            let depth = 0;
            let inString = false;
            let escape = false;
            let closedAt = -1;
            for (let j = i; j < src.length; j++) {
                const c = src[j];
                if (escape) { escape = false; continue; }
                if (inString) {
                    if (c === '\\') escape = true;
                    else if (c === '"') inString = false;
                    continue;
                }
                if (c === '"') { inString = true; continue; }
                if (c === open) depth++;
                else if (c === close) {
                    depth--;
                    if (depth === 0) { closedAt = j; break; }
                }
            }
            if (closedAt >= 0) {
                out.push(src.slice(i, closedAt + 1));
                i = closedAt; // 닫힌 괄호 이후에서 다음 후보 탐색
            }
            // 닫히지 않은 시작점은 버리고 i++로 다음 시작점 탐색
        }
        return out;
    }

    function parseWorkflowJson(rawText, expectedPhase) {
        const cleaned = stripCodeFence(rawText);
        // 1) 통째 파싱 시도
        let parsed = null;
        let firstError = null;
        try {
            parsed = JSON.parse(cleaned);
        } catch (e) {
            firstError = e;
        }
        // 2) 통째 파싱 성공 + phase 일치(또는 expectedPhase 미지정) → 그대로 반환
        if (parsed !== null && (!expectedPhase || parsed.phase === expectedPhase)) {
            return parsed;
        }
        // 3) 모든 JSON 후보를 순회하며 expectedPhase 일치 후보 탐색
        const candidates = extractAllJsonCandidates(cleaned);
        let firstParsed = parsed; // 통째 파싱이 성공했다면 이미 가진 값
        for (const cand of candidates) {
            if (cand === cleaned) continue; // 이미 위에서 시도함
            let p;
            try { p = JSON.parse(cand); } catch { continue; }
            if (firstParsed === null) firstParsed = p;
            if (!expectedPhase || p.phase === expectedPhase) return p;
        }
        // 4) phase 일치 후보 없음. 파싱은 되지만 phase가 다르면 명시적으로 알린다.
        if (firstParsed !== null) {
            if (expectedPhase && firstParsed.phase !== expectedPhase) {
                throw new Error(`phase 불일치: 기대=${expectedPhase}, 실제=${firstParsed.phase}`);
            }
            return firstParsed;
        }
        throw firstError || new Error('JSON 파싱 실패 — 유효한 후보 없음');
    }

    function stripTsvCodeFence(text) {
        return String(text || '')
            .trim()
            .replace(/^```(?:tsv|text)?\s*/i, '')
            .replace(/```\s*$/i, '')
            .trim();
    }

    function parseSimpleTsvRows(rawText) {
        const text = stripTsvCodeFence(rawText);
        if (/^NO_CHANGES\s*$/i.test(text)) {
            return { rows: [], noChanges: true, malformedRows: [] };
        }

        const entries = text
            .split(/\r?\n/)
            .map((line, index) => ({ text: line.trimEnd(), lineNumber: index + 1 }))
            .filter(entry => entry.text.trim())
            .filter(entry => !entry.text.trimStart().startsWith('#'));
        if (!entries.length) return { rows: [], noChanges: false, malformedRows: [] };

        const first = entries[0].text.split('\t').map(cell => cell.trim().toLowerCase());
        const hasHeader = first.includes('id') && first.includes('t');
        const header = hasHeader ? first : ['id', 't', 'r'];
        const body = hasHeader ? entries.slice(1) : entries;
        const idIndex = header.indexOf('id');
        const tIndex = header.indexOf('t');
        const rIndex = header.indexOf('r');
        const rows = [];
        const malformedRows = [];

        for (const entry of body) {
            const cols = entry.text.split('\t');
            const requiredMax = Math.max(idIndex, tIndex);
            if (idIndex < 0 || tIndex < 0 || cols.length <= requiredMax) {
                malformedRows.push({ line: entry.lineNumber, text: limitDiagnosticText(entry.text, 120) });
                continue;
            }
            const rawId = String(cols[idIndex] ?? '').trim();
            const id = normalizeId(rawId);
            if (rawId === '' || id === '') {
                malformedRows.push({ line: entry.lineNumber, text: limitDiagnosticText(entry.text, 120) });
                continue;
            }
            rows.push({
                id,
                t: String(cols[tIndex] ?? ''),
                r: rIndex >= 0 && cols.length > rIndex ? String(cols[rIndex] ?? '') : '',
            });
        }

        return { rows, noChanges: false, malformedRows };
    }

    function buildPhase1GroupById(phase1) {
        const out = new Map();
        for (const group of (phase1?.groups || [])) {
            for (const id of (group?.ids || [])) {
                out.set(normalizeId(id), String(group?.gid ?? ''));
            }
        }
        return out;
    }

    function buildPhase2TranslationById(phase2) {
        return new Map((phase2?.translations || []).map(item => [normalizeId(item?.id), item]));
    }

    function getPhase1Ids(phase1) {
        const out = [];
        for (const group of (phase1?.groups || [])) {
            for (const id of (group?.ids || [])) out.push(normalizeId(id));
        }
        return out;
    }

    function getPhase2Ids(phase2) {
        return (phase2?.translations || []).map(item => normalizeId(item?.id));
    }

    function getBatchPhaseExpectedIds(phaseTag, context = {}) {
        const explicit = Array.isArray(context.expectedIds) ? context.expectedIds.map(normalizeId) : [];
        if (explicit.length) return explicit;
        if (phaseTag === PHASE_TAGS.PHASE2) return getPhase1Ids(context.phase1);
        if (phaseTag === PHASE_TAGS.PHASE3) return getPhase2Ids(context.phase2);
        return [];
    }

    function parseReasonCodes(raw) {
        return String(raw || '')
            .split(',')
            .map(part => part.trim())
            .filter(Boolean);
    }

    function buildBatchPhaseOutputDiagnostics(rowIds, expectedIds, malformedRows, opts = {}) {
        const ids = (rowIds || []).map(normalizeId);
        const expected = (expectedIds || []).map(normalizeId);
        const coverage = analyzeIdCoverage(expected, ids);
        return {
            rowsCount: ids.length,
            extraIds: coverage.extra,
            duplicateIds: coverage.duplicates,
            missingIds: opts.allowOmissions ? [] : coverage.missing,
            malformedRows: malformedRows || [],
        };
    }

    function getParsedBatchPhaseRowIds(phaseTag, parsed) {
        if (phaseTag === PHASE_TAGS.PHASE2) return (parsed?.translations || []).map(item => normalizeId(item?.id));
        if (phaseTag === PHASE_TAGS.PHASE3) return (parsed?.revisions || []).map(item => normalizeId(item?.id));
        return [];
    }

    function wrapPhase2TsvOutput(rawText, context = {}) {
        const parsedTsv = parseSimpleTsvRows(rawText);
        const expectedIds = getBatchPhaseExpectedIds(PHASE_TAGS.PHASE2, context);
        const groupById = buildPhase1GroupById(context.phase1);
        const translations = parsedTsv.rows.map(row => ({
            id: row.id,
            gid: groupById.get(row.id) || '',
            t: row.t,
        }));
        return {
            parsed: {
                attempt_id: String(context.attemptId ?? context.attempt_id ?? ''),
                phase: PHASE_TAGS.PHASE2,
                translations,
            },
            sourceFormat: 'tsv',
            diagnostics: buildBatchPhaseOutputDiagnostics(
                parsedTsv.rows.map(row => row.id),
                expectedIds,
                parsedTsv.malformedRows
            ),
        };
    }

    function buildPhase2RevisionFromRow(row, phase2ById) {
        const original = phase2ById.get(row.id);
        return {
            id: row.id,
            gid: String(original?.gid ?? ''),
            t: row.t,
            r: parseReasonCodes(row.r),
        };
    }

    function wrapPhase3TsvOutput(rawText, context = {}) {
        const parsedTsv = parseSimpleTsvRows(rawText);
        const expectedIds = getBatchPhaseExpectedIds(PHASE_TAGS.PHASE3, context);
        const phase2ById = buildPhase2TranslationById(context.phase2);
        const rowsById = new Map();
        for (const row of parsedTsv.rows) {
            const list = rowsById.get(row.id) || [];
            list.push(row);
            rowsById.set(row.id, list);
        }

        const consumed = new Map();
        const revisions = expectedIds.map(id => {
            const rows = rowsById.get(id) || [];
            if (rows.length) {
                consumed.set(id, 1);
                return buildPhase2RevisionFromRow(rows[0], phase2ById);
            }
            const original = phase2ById.get(id);
            return {
                id,
                gid: String(original?.gid ?? ''),
                t: null,
                r: [],
            };
        });

        for (const row of parsedTsv.rows) {
            const used = consumed.get(row.id) || 0;
            if (used > 0) {
                consumed.set(row.id, used - 1);
                continue;
            }
            revisions.push(buildPhase2RevisionFromRow(row, phase2ById));
        }

        return {
            parsed: {
                attempt_id: String(context.attemptId ?? context.attempt_id ?? ''),
                phase: PHASE_TAGS.PHASE3,
                revisions,
            },
            sourceFormat: 'tsv',
            diagnostics: buildBatchPhaseOutputDiagnostics(
                parsedTsv.rows.map(row => row.id),
                expectedIds,
                parsedTsv.malformedRows,
                { allowOmissions: true }
            ),
        };
    }

    function parseBatchPhaseOutput(rawText, phaseTag, context = {}) {
        try {
            const parsed = parseWorkflowJson(rawText, phaseTag);
            const expectedIds = getBatchPhaseExpectedIds(phaseTag, context);
            return {
                parsed,
                sourceFormat: 'json',
                diagnostics: buildBatchPhaseOutputDiagnostics(
                    getParsedBatchPhaseRowIds(phaseTag, parsed),
                    expectedIds,
                    []
                ),
            };
        } catch (jsonError) {
            if (phaseTag === PHASE_TAGS.PHASE2) return wrapPhase2TsvOutput(rawText, context);
            if (phaseTag === PHASE_TAGS.PHASE3) return wrapPhase3TsvOutput(rawText, context);
            throw jsonError;
        }
    }

    function getJsonErrorContext(text, error) {
        const message = error?.message || '';
        const match = message.match(/position\s+(\d+)/i);
        if (!match) {
            return { message, position: null, before: '', after: '' };
        }

        const position = Number(match[1]);
        return {
            message,
            position,
            before: text.slice(Math.max(0, position - 140), position),
            after: text.slice(position, position + 140),
        };
    }

    function inspectSavedJson(rawText, expectedPhase) {
        // parseWorkflowJson이 내부에서 stripCodeFence를 다시 수행하므로 raw를 그대로 전달.
        // (이전 구현은 cleaned를 또 cleaning하는 중복이 있었다.)
        const cleaned = stripCodeFence(rawText);
        try {
            const parsed = parseWorkflowJson(rawText, expectedPhase);
            return { ok: true, cleaned, parsed };
        } catch (error) {
            return {
                ok: false,
                cleaned,
                error,
                context: getJsonErrorContext(cleaned, error),
            };
        }
    }

    function getSavedResultTopLevelType(parsed, parseError) {
        if (Array.isArray(parsed)) return 'array';
        if (parsed && typeof parsed === 'object') return 'object';
        if (parsed === null && parseError) return 'text';
        if (parsed === null) return 'null';
        return typeof parsed;
    }

    function parseFirstJsonCandidate(candidates) {
        for (const candidate of candidates) {
            try {
                return JSON.parse(candidate);
            } catch (_) {}
        }
        return null;
    }

    function limitDiagnosticText(value, max = 80) {
        const text = String(value ?? '');
        return text.length > max ? `${text.slice(0, max)}...` : text;
    }

    function summarizeSavedResultShape(rawText, expectedPhase) {
        const text = String(rawText || '');
        const cleaned = stripCodeFence(text);
        const candidates = extractAllJsonCandidates(cleaned);
        let parsed = null;
        let parseError = null;

        try {
            parsed = parseWorkflowJson(text, expectedPhase);
        } catch (error) {
            parseError = error;
            parsed = parseFirstJsonCandidate(candidates);
        }

        const topLevelType = getSavedResultTopLevelType(parsed, parseError);
        const keys = topLevelType === 'object'
            ? Object.keys(parsed).slice(0, 12).map(key => limitDiagnosticText(key, 40))
            : [];

        return {
            expectedPhase: expectedPhase || null,
            topLevelType,
            candidateCount: candidates.length,
            keys,
            phase: topLevelType === 'object' && parsed.phase != null ? limitDiagnosticText(parsed.phase, 20) : null,
            attemptId: topLevelType === 'object' ? limitDiagnosticText(parsed.attempt_id || parsed.attemptId || '', 80) || null : null,
            groupsCount: Array.isArray(parsed?.groups) ? parsed.groups.length : null,
            translationsCount: Array.isArray(parsed?.translations) ? parsed.translations.length : null,
            revisionsCount: Array.isArray(parsed?.revisions) ? parsed.revisions.length : null,
            matchesExpectedPhase: !!(expectedPhase && parsed?.phase === expectedPhase),
            parseError: parseError ? limitDiagnosticText(parseError.message || parseError, 120) : null,
        };
    }

    function formatSavedResultShapeSummary(summary) {
        if (!summary) return 'json=unknown';
        const parts = [
            `json=${summary.topLevelType || 'unknown'}`,
            `keys=${summary.keys?.length ? summary.keys.join('|') : '-'}`,
            `phase=${summary.phase || '없음'}`,
            `attempt=${summary.attemptId || '없음'}`,
        ];
        if (summary.groupsCount != null) parts.push(`groups=${summary.groupsCount}`);
        if (summary.translationsCount != null) parts.push(`translations=${summary.translationsCount}`);
        if (summary.revisionsCount != null) parts.push(`revisions=${summary.revisionsCount}`);
        parts.push(`candidates=${summary.candidateCount || 0}`);
        if (summary.parseError) parts.push(`parse=${summary.parseError}`);
        return parts.join(', ');
    }

    function classifySavedResultShapeIssue(summary, opts = {}) {
        if (!summary) return null;
        const details = [];
        const topLevelType = summary.topLevelType || 'unknown';
        const expectedPhase = summary.expectedPhase || '';
        const requireAttemptId = !!opts.requireAttemptId;

        if (topLevelType !== 'object') {
            details.push(`json=${topLevelType}`);
        }
        if (expectedPhase && !summary.phase) {
            details.push('phase 없음');
        } else if (expectedPhase && !summary.matchesExpectedPhase) {
            details.push(`phase 불일치: 기대=${expectedPhase}, 실제=${summary.phase || '없음'}`);
        }
        if (requireAttemptId && !summary.attemptId) {
            details.push('attempt 없음');
        }
        if (topLevelType === 'text' && summary.parseError) {
            details.push(`parse=${summary.parseError}`);
        }

        if (!details.length) return null;

        const messageParts = [];
        if (topLevelType !== 'object') messageParts.push('JSON 객체가 아닙니다');
        if (expectedPhase && !summary.phase) messageParts.push('phase 필드가 없습니다');
        else if (expectedPhase && !summary.matchesExpectedPhase) messageParts.push('phase가 기대값과 다릅니다');
        if (requireAttemptId && !summary.attemptId) messageParts.push('attempt_id가 없습니다');
        if (!messageParts.length && summary.parseError) messageParts.push('JSON 해석에 실패했습니다');

        return {
            type: 'SAVED_RESULT_SHAPE_ERROR',
            expectedPhase,
            details,
            message: messageParts.join(', '),
            recommendation: '저장본 구조가 Phase 출력 계약과 맞지 않습니다. 같은 Phase를 재실행하거나 큰 배치라면 더 작은 범위로 나누어 재시도하세요.',
        };
    }

    function classifySavedResult(rawText) {
        const text = String(rawText || '');
        if (/Read timeout/i.test(text) && /bedrock-runtime/i.test(text)) {
            return {
                type: 'BEDROCK_READ_TIMEOUT',
                message: 'Bedrock 모델 호출이 TMS 백엔드의 대기 시간 안에 끝나지 않았습니다.',
            };
        }
        if (/endpoint URL/i.test(text) && /invoke/i.test(text)) {
            return {
                type: 'MODEL_ENDPOINT_ERROR',
                message: '모델 엔드포인트 호출 오류 문자열이 결과 칸에 저장되었습니다.',
            };
        }
        return null;
    }

    function makeWorkflowError(message, code, meta = null) {
        const error = new Error(message);
        error.workflowCode = code;
        if (meta && typeof meta === 'object') {
            Object.assign(error, meta);
        }
        return error;
    }

    function collectPhase1CategoryIds(Phase1Compact) {
        const out = [];
        if (Array.isArray(Phase1Compact?.cats)) {
            out.push(...Phase1Compact.cats);
        }
        const groups = Array.isArray(Phase1Compact?.groups) ? Phase1Compact.groups : [];
        for (const group of groups) {
            if (Array.isArray(group?.cats)) out.push(...group.cats);
        }
        return out;
    }

    function collectKnownPhase1CategoryIds(categoryIds) {
        const out = [];
        if (Array.isArray(categoryIds)) {
            for (const value of categoryIds) {
                const id = (typeof value === 'object' && value) ? Number(value.id) : Number(value);
                if (Number.isInteger(id) && CATEGORY_ID_SET.has(id)) out.push(id);
            }
        }
        return out;
    }

    function validatePhase1Compact(Phase1Compact, segmentSource) {
        const expectedIds = segmentSource.map(seg => normalizeId(seg.id));
        const groups = Array.isArray(Phase1Compact?.groups) ? Phase1Compact.groups : [];
        const groupedIds = groups.flatMap(group => Array.isArray(group.ids) ? group.ids.map(normalizeId) : []);
        const coverage = analyzeIdCoverage(expectedIds, groupedIds);
        const categoryIds = collectPhase1CategoryIds(Phase1Compact);
        const knownCategoryIds = collectKnownPhase1CategoryIds(categoryIds);
        const hasTopLevelCats = Array.isArray(Phase1Compact?.cats);
        const groupsMissingCats = groups
            .map((group, index) => ({ group, index }))
            .filter(({ group }) => !Array.isArray(group?.cats))
            .map(({ group, index }) => ({ index, gid: group.gid || null }));
        const categoryContractOk = knownCategoryIds.length > 0;
        const invalidGroups = groups
            .map((group, index) => ({ group, index }))
            .filter(({ group }) =>
                !group.gid ||
                !Array.isArray(group.ids) ||
                !Array.isArray(group.rules)
            )
            .map(({ group, index }) => ({ index, gid: group.gid || null }));

        return {
            ok: Phase1Compact?.phase === PHASE_TAGS.PHASE1 &&
                groups.length > 0 &&
                coverage.ok &&
                categoryContractOk &&
                invalidGroups.length === 0,
            coverage,
            invalidGroups,
            categoryIdsCount: categoryIds.length,
            knownCategoryIdsCount: knownCategoryIds.length,
            hasTopLevelCats,
            groupsMissingCats,
            groupsCount: groups.length,
        };
    }

    function buildExpectedGroupMap(Phase1Compact) {
        const expectedGroupById = new Map();
        for (const group of (Phase1Compact?.groups || [])) {
            for (const id of (group.ids || [])) {
                expectedGroupById.set(normalizeId(id), group.gid);
            }
        }
        return expectedGroupById;
    }

    function expandTbTargetTerms(dstTerms) {
        const out = [];
        for (const raw of (Array.isArray(dstTerms) ? dstTerms : [])) {
            const parts = String(raw || '').split(/\s*\/\s*/).map(s => s.trim()).filter(Boolean);
            for (const part of parts) {
                if (!out.includes(part)) out.push(part);
            }
        }
        return out;
    }

    // warn-only 추가 검증 (char 길이, placeholder 순서, TB term 미사용)
    // - charLimitOver: segment.char_limit이 있을 때 final 길이가 limit 초과 (없으면 origin_string 길이 * 2.5 + 30 임시 cap)
    // - placeholderOrderMismatch: source/target placeholder 출현 순서가 다름
    // - tbTermsMissed: tbTerms Map에 source가 있지만 final이 target을 포함하지 않음
    // - escapedTagMismatch/urlMismatch/numberSequenceMismatch: 프롬프트 계약상 보존 토큰 drift
    function computeTranslationWarnings(items, sourceById, tbTerms, opts = {}) {
        const charLimitOver = [];
        const placeholderOrderMismatch = [];
        const tbTermsMissed = [];
        const escapedTagMismatch = [];
        const urlMismatch = [];
        const numberSequenceMismatch = [];
        const tb = tbTerms instanceof Map ? tbTerms : null;
        // TB 매칭 옵션. 기본값은 기존 동작 유지 (case-sensitive, minLen=1).
        const tbCaseSensitive = opts.tbCaseSensitive !== false;
        const tbMinLen = Number.isFinite(opts.tbMinLen) && opts.tbMinLen > 0 ? opts.tbMinLen : 1;

        for (const item of items) {
            if (typeof item.t !== 'string' || !item.t) continue;
            const id = normalizeId(item.id);
            const seg = sourceById.get(id);
            const src = seg?.origin_string || '';
            const finalText = item.t;

            // char limit
            const explicitLimit = Number(seg?.char_limit) || 0;
            const finalLen = Array.from(finalText).length;
            if (explicitLimit > 0) {
                if (finalLen > explicitLimit) charLimitOver.push({ id, length: finalLen, limit: explicitLimit, source: 'segment.char_limit' });
            } else if (src) {
                const srcLen = Array.from(src).length;
                const softLimit = Math.max(30, Math.ceil(srcLen * 2.5));
                if (finalLen > softLimit) charLimitOver.push({ id, length: finalLen, limit: softLimit, source: 'soft(2.5x+30)' });
            }

            // placeholder order
            // extractPlaceholders는 Set이라 `%s %s` 같은 중복 토큰의 순서가 사라진다.
            //   순서 검사에는 listPlaceholders(중복 보존)을 써야 D5 검증과 일관된다.
            const srcPh = listPlaceholders(src);
            if (srcPh.length >= 2) {
                const finalPh = listPlaceholders(finalText);
                const srcSeq = srcPh.filter(p => finalPh.includes(p));
                const finalSeq = finalPh.filter(p => srcPh.includes(p));
                const minLen = Math.min(srcSeq.length, finalSeq.length);
                let mismatched = false;
                for (let i = 0; i < minLen; i += 1) {
                    if (srcSeq[i] !== finalSeq[i]) { mismatched = true; break; }
                }
                if (mismatched) placeholderOrderMismatch.push({ id, expected: srcSeq, actual: finalSeq });
            }

            // 중복 토큰 카운트 부족도 warn-only로 잡기
            const phCountDiff = diffPlaceholderCounts(src, finalText);
            if (phCountDiff.length) {
                placeholderOrderMismatch.push({
                    id,
                    expected: phCountDiff.map(d => `${d.token}×${d.expected}`),
                    actual: phCountDiff.map(d => `${d.token}×${d.actual}`),
                    kind: 'count',
                });
            }

            const escapedTagWarning = buildOrderedPreservationMismatch(
                id,
                listEscapedMarkupTags(src),
                listEscapedMarkupTags(finalText),
                'escaped-tag'
            );
            if (escapedTagWarning) escapedTagMismatch.push(escapedTagWarning);

            const urlWarning = buildOrderedPreservationMismatch(
                id,
                listUrls(src),
                listUrls(finalText),
                'url'
            );
            if (urlWarning) urlMismatch.push(urlWarning);

            const numberWarning = buildOrderedPreservationMismatch(
                id,
                listNumberSequences(src),
                listNumberSequences(finalText),
                'number-sequence'
            );
            if (numberWarning) numberSequenceMismatch.push(numberWarning);

            // tb terms
            // caseSensitive/minLen 옵션 적용. 기본은 기존 동작.
            // tb는 Map<src, target[]>라 다수 target 중 하나라도
            //   dst에 들어있으면 통과.
            if (tb && tb.size && src) {
                const haystackSrc = tbCaseSensitive ? src : src.toLowerCase();
                const haystackDst = tbCaseSensitive ? finalText : finalText.toLowerCase();
                const missed = [];
                for (const [srcTerm, dstTerms] of tb) {
                    if (!srcTerm || !Array.isArray(dstTerms) || dstTerms.length === 0) continue;
                    if (srcTerm.length < tbMinLen) continue;
                    const needleSrc = tbCaseSensitive ? srcTerm : srcTerm.toLowerCase();
                    if (!haystackSrc.includes(needleSrc)) continue;
                    const targetAlternatives = expandTbTargetTerms(dstTerms);
                    const matched = targetAlternatives.some(dstTerm => {
                        if (!dstTerm) return false;
                        const needleDst = tbCaseSensitive ? dstTerm : dstTerm.toLowerCase();
                        return haystackDst.includes(needleDst);
                    });
                    if (!matched) {
                        missed.push({ src: srcTerm, expected: targetAlternatives.join(' / ') });
                    }
                }
                if (missed.length) tbTermsMissed.push({ id, terms: missed });
            }
        }
        return { charLimitOver, placeholderOrderMismatch, tbTermsMissed, escapedTagMismatch, urlMismatch, numberSequenceMismatch };
    }

    function validatePhase2Compact(Phase1Compact, Phase2Compact, segmentSource, options = {}) {
        const expectedIds = segmentSource.map(seg => normalizeId(seg.id));
        const expectedGroupById = buildExpectedGroupMap(Phase1Compact);
        const translations = Array.isArray(Phase2Compact?.translations) ? Phase2Compact.translations : [];
        const actualIds = translations.map(item => normalizeId(item.id));
        const coverage = analyzeIdCoverage(expectedIds, actualIds);

        const wrongGroups = translations
            .filter(item => expectedGroupById.get(normalizeId(item.id)) !== item.gid)
            .map(item => ({
                id: normalizeId(item.id),
                expected: expectedGroupById.get(normalizeId(item.id)),
                actual: item.gid,
            }));

        const sourceById = new Map(segmentSource.map(seg => [normalizeId(seg.id), seg]));
        const invalidTranslationType = translations
            .filter(item => typeof item.t !== 'string')
            .map(item => normalizeId(item.id));

        const emptyTranslations = translations
            .filter(item => typeof item.t === 'string' && !item.t.trim())
            .map(item => normalizeId(item.id));

        const missingPlaceholders = [];
        const extraPlaceholders = [];
        for (const item of translations) {
            const id = normalizeId(item.id);
            const src = sourceById.get(id)?.origin_string || '';
            const translated = typeof item.t === 'string' ? item.t : '';
            // 토큰 카운트 비교로 중복 누락(`%s %s` → `%s`)도 잡는다.
            const diff = diffPlaceholderCounts(src, translated);
            if (diff.length) {
                missingPlaceholders.push({
                    id,
                    missing: diff.map(d => d.expected > 1 ? `${d.token}(×${d.actual}/${d.expected})` : d.token),
                });
            }
            // src에 없거나 더 적은 토큰이 dst에 추가된 경우도 게이트로 잡는다.
            const extras = diffPlaceholderExtras(src, translated);
            if (extras.length) {
                extraPlaceholders.push({
                    id,
                    extra: extras.map(d => d.expected > 0 ? `${d.token}(×${d.actual}/${d.expected})` : `${d.token}(×${d.actual})`),
                });
            }
        }

        // \p{Script=Han}/u로 CJK Extensions A-G까지 감지한다.
        // protected token (BBCode/HTML 태그 속성명)을 제거한 뒤 검사한다.
        const hanjaLike = translations
            .filter(item => typeof item.t === 'string' && containsCjkIdeograph(stripProtectedTokens(item.t)))
            .map(item => normalizeId(item.id));

        // warn-only 추가 검증 (ok에 영향 없음)
        const warnings = computeTranslationWarnings(translations, sourceById, options.tbTerms, options.tbMatch);

        return {
            ok: Phase2Compact?.phase === PHASE_TAGS.PHASE2 &&
                coverage.ok &&
                wrongGroups.length === 0 &&
                invalidTranslationType.length === 0 &&
                emptyTranslations.length === 0 &&
                missingPlaceholders.length === 0 &&
                extraPlaceholders.length === 0 &&
                hanjaLike.length === 0,
            coverage,
            wrongGroups,
            invalidTranslationType,
            emptyTranslations,
            missingPlaceholders,
            extraPlaceholders,
            hanjaLike,
            // TB 누락 요약은 warn-only 공개이며 ok에는 영향 없음.
            tbMissing: warnings.tbTermsMissed || [],
            warnings,
        };
    }

    function validatePhase3Compact(Phase2Compact, Phase3Compact, segmentSource, options = {}) {
        const translations = Array.isArray(Phase2Compact?.translations) ? Phase2Compact.translations : [];
        const expectedIds = translations.map(item => normalizeId(item.id));
        const Phase2ById = new Map(translations.map(item => [normalizeId(item.id), item]));
        const revisions = Array.isArray(Phase3Compact?.revisions) ? Phase3Compact.revisions : [];
        const actualIds = revisions.map(item => normalizeId(item.id));
        const coverage = analyzeIdCoverage(expectedIds, actualIds);

        const wrongGroups = revisions
            .filter(item => Phase2ById.get(normalizeId(item.id))?.gid !== item.gid)
            .map(item => ({
                id: normalizeId(item.id),
                expected: Phase2ById.get(normalizeId(item.id))?.gid,
                actual: item.gid,
            }));

        const missingTField = revisions
            .filter(item => !Object.prototype.hasOwnProperty.call(item, 't'))
            .map(item => normalizeId(item.id));

        const invalidTType = revisions
            .filter(item => Object.prototype.hasOwnProperty.call(item, 't') && item.t !== null && typeof item.t !== 'string')
            .map(item => normalizeId(item.id));

        // Phase2와 동일한 텍스트가 들어온 revision은 사실상 no-op으로 간주 → reason 요구에서 제외
        const effectiveNoOpIds = new Set(
            revisions
                .filter(item => typeof item.t === 'string' && item.t === (Phase2ById.get(normalizeId(item.id))?.t ?? null))
                .map(item => normalizeId(item.id))
        );

        const invalidReasons = revisions
            .filter(item => {
                if (!Array.isArray(item.r)) return true;
                if (typeof item.t === 'string' && item.r.length === 0 && !effectiveNoOpIds.has(normalizeId(item.id))) return true;
                return false;
            })
            .map(item => normalizeId(item.id));

        const finalTextById = new Map();
        const emptyFinals = [];
        for (const item of revisions) {
            const id = normalizeId(item.id);
            const phase2Text = Phase2ById.get(id)?.t || '';
            const finalText = item.t === null ? phase2Text : (typeof item.t === 'string' ? item.t : '');
            finalTextById.set(id, finalText);
            if (!finalText.trim()) emptyFinals.push(id);
        }

        const sourceById = new Map(segmentSource.map(seg => [normalizeId(seg.id), seg]));
        const missingPlaceholders = [];
        const extraPlaceholders = [];
        for (const item of revisions) {
            const id = normalizeId(item.id);
            const src = sourceById.get(id)?.origin_string || '';
            const finalText = finalTextById.get(id) || '';
            // 토큰 카운트 비교로 중복 누락도 잡는다.
            const diff = diffPlaceholderCounts(src, finalText);
            if (diff.length) {
                missingPlaceholders.push({
                    id,
                    missing: diff.map(d => d.expected > 1 ? `${d.token}(×${d.actual}/${d.expected})` : d.token),
                });
            }
            // final 텍스트에 src보다 많은(또는 src에 없던) 토큰이 끼어든 경우도 게이트.
            const extras = diffPlaceholderExtras(src, finalText);
            if (extras.length) {
                extraPlaceholders.push({
                    id,
                    extra: extras.map(d => d.expected > 0 ? `${d.token}(×${d.actual}/${d.expected})` : `${d.token}(×${d.actual})`),
                });
            }
        }

        // \p{Script=Han}/u로 CJK Extensions A-G까지 감지한다.
        // protected token 제거 후 검사한다.
        const hanjaLike = revisions
            .filter(item => containsCjkIdeograph(stripProtectedTokens(finalTextById.get(normalizeId(item.id)) || '')))
            .map(item => normalizeId(item.id));

        // \uc0ac\uc2e4\uc0c1 no-op\uc744 \uc81c\uc678\ud55c \uc2e4\uc81c \ubcc0\uacbd \uac74\uc218
        const changedCount = revisions.filter(item => item.t !== null && !effectiveNoOpIds.has(normalizeId(item.id))).length;

        // warn-only 추가 검증 (final 텍스트 기준)
        const warnInputs = revisions.map(item => ({ id: normalizeId(item.id), gid: item.gid, t: finalTextById.get(normalizeId(item.id)) || '' }));
        const warnings = computeTranslationWarnings(warnInputs, sourceById, options.tbTerms, options.tbMatch);

        return {
            ok: Phase3Compact?.phase === PHASE_TAGS.PHASE3 &&
                coverage.ok &&
                wrongGroups.length === 0 &&
                missingTField.length === 0 &&
                invalidTType.length === 0 &&
                invalidReasons.length === 0 &&
                emptyFinals.length === 0 &&
                missingPlaceholders.length === 0 &&
                extraPlaceholders.length === 0 &&
                hanjaLike.length === 0,
            coverage,
            wrongGroups,
            missingTField,
            invalidTType,
            invalidReasons,
            emptyFinals,
            missingPlaceholders,
            extraPlaceholders,
            hanjaLike,
            // TB 누락 요약은 warn-only로 공개한다.
            tbMissing: warnings.tbTermsMissed || [],
            changedCount,
            warnings,
        };
    }

    function normalizeTbTermRow(source, target) {
        const s = String(source || '').trim();
        const t = String(target || '').trim();
        return s && t ? { source: s, target: t } : null;
    }

    function extractVisibleTbTerms() {
        const terms = [];
        const spans = document.querySelectorAll('div.origin_string[data-type="origin_string"] span.vb[data-tooltip]');
        for (const span of spans) {
            const row = normalizeTbTermRow(span.textContent, span.getAttribute('data-tooltip'));
            if (row) terms.push(row);
        }
        return terms;
    }

    function extractBatchApiTerms(segments) {
        const terms = [];
        for (const seg of (segments || [])) {
            for (const term of (seg.match_terms || [])) {
                const row = normalizeTbTermRow(term.trans?.['zh-Hans'] || term.trans?.zh, term.trans?.ko);
                if (row) terms.push(row);
            }
        }
        return terms;
    }

    function buildBatchTbSummary(segments) {
        // D5 검증과 정합 — 같은 source의 다중 target을 모두 보존.
        //   기존 Map<src, target>는 last-write-wins라 두 번째 target만 살아남고, 이후
        //   validateParsedPhase의 _addTb가 단일 entry만 받아 alternate 표기가 누락됐다.
        //   Map<src, target[]>로 누적한 뒤, formatBatchTbSummary가 그대로 쓸 수 있게
        //   같은 source당 (source, target) 행을 여러 개 펼쳐서 반환한다.
        const merged = new Map();
        function _push(source, target) {
            if (!source || !target) return;
            const arr = merged.get(source);
            if (arr) {
                if (!arr.includes(target)) arr.push(target);
            } else {
                merged.set(source, [target]);
            }
        }
        for (const term of extractBatchApiTerms(segments)) _push(term?.source, term?.target);
        for (const term of extractVisibleTbTerms()) _push(term?.source, term?.target);
        return Array.from(merged.entries())
            .sort((a, b) => a[0].localeCompare(b[0], 'zh-Hans'))
            .flatMap(([source, targets]) => targets.map(target => ({ source, target })));
    }

    function formatBatchTbSummary(tbSummary) {
        if (!tbSummary?.length) return '';
        const rows = ['src\tko'];
        for (const term of tbSummary) {
            rows.push([
                normalizePromptTableCell(term?.source),
                normalizePromptTableCell(term?.target),
            ].join('\t'));
        }
        return [
            '# BATCH_TB_TSV',
            'Columns: src, ko',
            '아래 용어는 현재 배치에서 동일하게 적용하세요.',
            rows.join('\n'),
        ].join('\n');
    }

    function normalizePromptTableCell(value) {
        const text = String(value ?? '').trim();
        if (!text) return '-';
        return text
            .replace(/\t/g, ' ')
            .replace(/\r?\n/g, '\\n')
            .replace(/[ ]{2,}/g, ' ');
    }

    function formatPhase1ResultTsv(parsed) {
        const rows = [
            `cats\t${normalizePromptTableCell((parsed?.cats || []).join(','))}`,
            `global_rules\t${normalizePromptTableCell((parsed?.global_rules || []).join(','))}`,
            '',
            'gid\tids\tcats\ttone\trules',
        ];
        for (const group of (parsed?.groups || [])) {
            rows.push([
                normalizePromptTableCell(group?.gid),
                normalizePromptTableCell((group?.ids || []).join(',')),
                normalizePromptTableCell((group?.cats || []).join(',')),
                normalizePromptTableCell(group?.tone),
                normalizePromptTableCell((group?.rules || []).join(',')),
            ].join('\t'));
        }
        return [
            '# PHASE1_GROUPS_TSV',
            'Columns: gid, ids, cats, tone, rules',
            rows.join('\n'),
        ].join('\n');
    }

    function formatPhase2ResultTsv(parsed) {
        const rows = ['id\tgid\tt'];
        for (const item of (parsed?.translations || [])) {
            rows.push([
                normalizePromptTableCell(item?.id),
                normalizePromptTableCell(item?.gid),
                normalizePromptTableCell(item?.t),
            ].join('\t'));
        }
        return [
            '# PHASE2_TRANSLATIONS_TSV',
            'Columns: id, gid, t',
            rows.join('\n'),
        ].join('\n');
    }
