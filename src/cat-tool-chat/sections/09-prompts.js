
    // ========================================================================
    // §9  시스템 프롬프트 관리
    // ========================================================================
    function loadPrompts() {
        const prompts = lsGet(LS_KEYS.SYSTEM_PROMPTS, null);
        // 저장된 prompt 목록은 배열만 유효하다. 객체/손상된 값이면 기본값으로 폴백한다.
        if (!Array.isArray(prompts) || prompts.length === 0) {
            if (prompts != null) {
                warnStorageFallback(LS_KEYS.SYSTEM_PROMPTS, 'prompt 목록이 비어 있거나 배열이 아님', {
                    type: Array.isArray(prompts) ? 'array' : typeof prompts,
                    length: Array.isArray(prompts) ? prompts.length : undefined,
                });
            }
            lsSet(LS_KEYS.SYSTEM_PROMPTS, [DEFAULT_PROMPT]);
            return [DEFAULT_PROMPT];
        }
        return prompts;
    }
    function savePrompts(prompts) {
        // 저장 결과를 그대로 반환해 호출부가 실패를 감지하게 한다.
        return lsSet(LS_KEYS.SYSTEM_PROMPTS, prompts);
    }

    // 카테고리별 세부 가이드라인 LS 저장소.
    //   구조: { [id:number]: { name:string, content:string } }
    //   id가 CATEGORY_ID_SET에 없으면 무시. content가 비어있으면 주입 단계에서 skip.
    function loadCategoryGuidelines() {
        const v = lsGet(LS_KEYS.CATEGORY_GUIDELINES, {});
        if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
        const out = {};
        for (const [k, val] of Object.entries(v)) {
            const id = Number(k);
            if (!Number.isInteger(id) || !CATEGORY_ID_SET.has(id)) continue;
            if (!val || typeof val !== 'object') continue;
            out[id] = {
                name: typeof val.name === 'string' ? val.name : getCategoryName(id),
                content: typeof val.content === 'string' ? val.content : '',
            };
        }
        return out;
    }
    function saveCategoryGuidelines(map) {
        return lsSet(LS_KEYS.CATEGORY_GUIDELINES, map || {});
    }
    function getCategoryGuidelineContent(id) {
        const map = loadCategoryGuidelines();
        const v = map[id];
        return (v && typeof v.content === 'string') ? v.content : '';
    }
    // 카테고리 가이드라인 전역 주입 스위치. 저장되지 않았으면 true로 간주한다.
    function loadCategoryGuidelinesEnabled() {
        const v = lsGet(LS_KEYS.CATEGORY_GUIDELINES_ENABLED, true);
        if (typeof v === 'boolean') return v;
        warnStorageFallback(LS_KEYS.CATEGORY_GUIDELINES_ENABLED, 'boolean이 아닌 활성값', {
            type: typeof v,
            value: String(v).slice(0, 80),
        });
        return typeof v === 'boolean' ? v : true;
    }
    function saveCategoryGuidelinesEnabled(enabled) {
        return lsSet(LS_KEYS.CATEGORY_GUIDELINES_ENABLED, enabled === true);
    }
    // verbose prompt 로깅 토글 (테스트/디버깅 전용). default false.
    //   ON 시 phase 실행마다 LLM에게 보낸 prompt 본문 + 메타를 run.promptLog 에 push.
    function loadVerbosePromptLogEnabled() {
        return !!lsGet(LS_KEYS.VERBOSE_PROMPT_LOG_ENABLED, false);
    }
    function saveVerbosePromptLogEnabled(enabled) {
        return lsSet(LS_KEYS.VERBOSE_PROMPT_LOG_ENABLED, !!enabled);
    }
    // Phase별 프롬프트 슬롯. 내부 키 set은 phase1/phase2/phase3로 고정.
    //   - 각 슬롯이 비어있거나 미설정이면 BATCH_PHASE_PROMPT_CONFIG의 default seed로 폴백.
    const BATCH_PHASE_SLOT_KEYS = ['phase1', 'phase2', 'phase3'];
    const BATCH_PHASE_SLOT_LABELS = {
        phase1: 'Phase 1 — 분석',
        phase2: 'Phase 2 — 번역',
        phase3: 'Phase 3 — 검수',
    };
    // 모든 Phase 슬롯 위에 자동 prepend되는 frame의 안전 fallback.
    //   실제 런타임 값은 LS_KEYS.BATCH_PHASE_PROMPT_CONFIG에서 정규화해 읽는다.
    //   역할 1줄 + 하드 출력 규칙(5 safety guarantees). 실제 출력 형식은 Phase별 output contract가 정한다.
    const BATCH_PHASE_FRAME_FALLBACK = [
        '# 역할',
        '너는 중국어(zh-Hans) → 한국어(ko) 게임 번역 전문가다. 아래 단계 지시에 따라 작업한다.',
        '',
        '# 하드 출력 규칙 (모든 응답에 항상 적용)',
        '1. 현재 Phase의 output contract에 지정된 형식만 출력한다. JSON/TSV/NO_CHANGES 중 contract가 허용한 형식만 사용한다.',
        '2. 모든 id는 입력 "Allowed IDs" 안의 값과 정확히 일치해야 한다. 누락·추가·추정 ID 금지.',
        '3. placeholder, HTML/XML 태그, 변수 토큰, 숫자, URL은 원문을 1:1 보존한다.',
        '4. markdown 헤더, 설명문, 코드펜스, summary, notes, warnings, next_step 등 contract 밖의 자유 서술은 금지.',
        '5. 줄바꿈이 필요한 번역문은 실제 줄바꿈 대신 리터럴 \\n으로 쓴다.',
    ].join('\n');
    // 디폴트 시드 fallback: 사용자가 슬롯을 비워두고 config도 없으면 이 본문이 사용된다.
    //   Frame과 builder의 extraBlocks(스키마/Allowed IDs/직전 raw)와 결합되어 최종 프롬프트가 된다.
    //   기존 monolith(~9.4k chars)와 달리 phase별로만 필요한 지시만 담는다.
    const BATCH_PHASE_PROMPT_DEFAULT_FALLBACKS = Object.freeze({
        phase1: [
            '# Phase 1 — 세그먼트 분석 및 그룹화',
            '',
            '## 목표',
            '- 각 세그먼트의 도메인 카테고리를 0~21 범위에서 1~3개 선정한다.',
            '- 같은 톤/카테고리/규칙 묶음을 갖는 세그먼트들을 group으로 묶는다.',
            '- 이 단계에서는 분석/그룹화만 수행. 번역, 검수, 자유 서술은 금지.',
            '',
            '## 카테고리 가이드',
            '- 0번은 공통(항상 활성)이며, 1~21번은 도메인별(UI/시스템, NPC 대사, 아이템명, 스킬 설명, 미션, 도움말, 약관 등).',
            '- 활성 카테고리는 Phase 2/3 단계에서 본문이 자동 주입된다. 여기서는 cats 배열로 id만 선정.',
            '',
            '## 그룹화 규칙',
            '- 같은 화면/창(UI area), 같은 화자, 같은 출력 매체끼리 묶는다.',
            '- group마다 tone(formal_mail / colloquial / system_terse / lore_narrative / button_label 등), rules("preserve_placeholders", "use_tb_terms" 등)를 명시한다.',
            '- 备注(col8/col9)에 placeholder 매핑이 있으면 group rules에 "preserve_placeholders" 추가.',
            '- 모든 Allowed IDs는 정확히 하나의 group.ids에 속해야 한다.',
        ].join('\n'),
        phase2: [
            '# Phase 2 — 한국어 번역',
            '',
            '## 목표',
            '- Phase 1 그룹 전략과 활성 카테고리 가이드라인을 따라 한국어 번역을 생성한다.',
            '- 카테고리 분류, 그룹 구조는 Phase 1 결과를 그대로 사용. 새로 분석하지 마라.',
            '',
            '## 우선순위',
            '1. TB 사전 용어가 있으면 그대로 사용 (대소문자/공백/구두점 정확히).',
            '2. placeholder({0}, %s, %d, <color>, <br>, &lt;...&gt;, 숫자, URL 등)는 원문 위치/형태/개수 1:1 보존.',
            '3. 글자수 제한이 지정된 세그먼트는 한국어 결과도 한도 내로.',
            '4. 그룹 tone과 활성 카테고리 가이드라인을 적용.',
            '5. 의역은 의미·뉘앙스 보존 한도에서만 허용.',
            '',
            '## 금지',
            '- 설명문, 주석, 영어 번역 혼입.',
            '- placeholder 임의 생성/제거/순서 변경.',
            '- 카테고리 재분류 또는 그룹 재구성.',
            '- 한 세그먼트에 여러 번역 후보 나열 (단일 t만 출력).',
        ].join('\n'),
        phase3: [
            '# Phase 3 — 번역 검수',
            '',
            '## 목표',
            '- Phase 2 번역을 점검해 필요할 때만 수정한다. 처음부터 다시 번역하지 마라.',
            '- 수정이 필요한 ID만 TSV에 출력한다. 문제 없으면 NO_CHANGES만 출력한다.',
            '',
            '## 점검 항목 (체크리스트)',
            '- term: TB 사전 용어 일치 / 누락된 사전 용어 적용',
            '- placeholder: 토큰 위치·개수·형태가 원문과 동일',
            '- style: 그룹 tone, 활성 카테고리 가이드라인 충족',
            '- char_limit: 글자수 한도 초과 여부',
            '- grammar: 한국어 어법, 띄어쓰기, 종결어미 일관성',
            '',
            '## 출력 규칙',
            '- r은 위 5개 코드만 사용 (term / placeholder / style / char_limit / grammar). 자유 서술 금지.',
            '- t는 한국어 번역만. 설명, 영어 표기, 메타 정보 혼입 금지.',
            '- placeholder/숫자/URL은 Phase 2 결과의 원문 토큰을 그대로 유지.',
        ].join('\n'),
    });
    const BATCH_PHASE_PROMPT_CONFIG_VERSION = 2;
    const BATCH_PHASE_PROMPT_CONFIG_DEFAULT = Object.freeze({
        version: BATCH_PHASE_PROMPT_CONFIG_VERSION,
        frame: BATCH_PHASE_FRAME_FALLBACK,
        defaults: BATCH_PHASE_PROMPT_DEFAULT_FALLBACKS,
    });
    function isLegacyJsonOnlyPhaseFrame(value) {
        return /출력은 단일 JSON 한 개만 허용|attempt_id를 응답 JSON 최상위/.test(String(value || ''));
    }
    function isLegacyJsonOnlyPhaseDefault(slot, value) {
        const text = String(value || '');
        if (!text.trim()) return true;
        if (slot === 'phase2') {
            return /compact JSON|translations\[\]|JSON phase 필드|응답 JSON/.test(text);
        }
        if (slot === 'phase3') {
            return /revisions\[\]|\{"t": null, "r": \[\]\}|JSON/.test(text);
        }
        return false;
    }
    function isLegacyJsonOnlyBatchPhasePrompt(slot, value) {
        const text = String(value || '');
        if (!text.trim()) return false;
        if (slot === 'phase2') {
            return /compact JSON|translations\[\]|JSON phase 필드|응답 JSON|attempt_id/.test(text);
        }
        if (slot === 'phase3') {
            return /compact JSON|revisions\[\]|\{"t": null, "r": \[\]\}|응답 JSON|attempt_id/.test(text);
        }
        return false;
    }
    function normalizeBatchPhasePromptConfig(raw) {
        const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
        const version = Number(src.version) || 0;
        const rawDefaults = (src.defaults && typeof src.defaults === 'object' && !Array.isArray(src.defaults))
            ? src.defaults
            : {};
        const defaults = {};
        for (const slot of BATCH_PHASE_SLOT_KEYS) {
            const value = rawDefaults[slot];
            const shouldUseStored = (typeof value === 'string')
                && !(version < BATCH_PHASE_PROMPT_CONFIG_VERSION && isLegacyJsonOnlyPhaseDefault(slot, value));
            defaults[slot] = shouldUseStored
                ? value
                : (BATCH_PHASE_PROMPT_CONFIG_DEFAULT.defaults[slot] || '');
        }
        const frame = (typeof src.frame === 'string' && src.frame.trim() && !isLegacyJsonOnlyPhaseFrame(src.frame))
            ? src.frame
            : BATCH_PHASE_PROMPT_CONFIG_DEFAULT.frame;
        return {
            version: BATCH_PHASE_PROMPT_CONFIG_VERSION,
            frame,
            defaults,
        };
    }
    function loadBatchPhasePromptConfig() {
        return normalizeBatchPhasePromptConfig(lsGet(LS_KEYS.BATCH_PHASE_PROMPT_CONFIG, null));
    }
    function saveBatchPhasePromptConfig(config) {
        return lsSet(LS_KEYS.BATCH_PHASE_PROMPT_CONFIG, normalizeBatchPhasePromptConfig(config));
    }
    function migrateBatchPhasePromptConfigStorage() {
        return saveBatchPhasePromptConfig(lsGet(LS_KEYS.BATCH_PHASE_PROMPT_CONFIG, null));
    }
    function resetBatchPhasePromptConfig() {
        return saveBatchPhasePromptConfig(BATCH_PHASE_PROMPT_CONFIG_DEFAULT);
    }
    function getBatchPhaseFrame() {
        return loadBatchPhasePromptConfig().frame;
    }
    function getBatchPhasePromptDefault(slot) {
        const k = _normalizeBatchPhasePromptSlot(slot);
        if (!k) return '';
        return loadBatchPhasePromptConfig().defaults[k] || '';
    }
    function _normalizeBatchPhasePromptSlot(slot) {
        return BATCH_PHASE_SLOT_KEYS.includes(slot) ? slot : null;
    }
    function loadBatchPhasePrompts() {
        const v = lsGet(LS_KEYS.BATCH_PHASE_PROMPTS, {});
        if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
        const out = {};
        for (const k of BATCH_PHASE_SLOT_KEYS) {
            if (typeof v[k] === 'string' && !isLegacyJsonOnlyBatchPhasePrompt(k, v[k])) out[k] = v[k];
        }
        return out;
    }
    function saveBatchPhasePrompts(map) {
        const out = {};
        for (const k of BATCH_PHASE_SLOT_KEYS) {
            if (map && typeof map[k] === 'string' && !isLegacyJsonOnlyBatchPhasePrompt(k, map[k])) out[k] = map[k];
        }
        return lsSet(LS_KEYS.BATCH_PHASE_PROMPTS, out);
    }
    function getBatchPhasePrompt(slot) {
        const k = _normalizeBatchPhasePromptSlot(slot);
        if (!k) return '';
        const map = loadBatchPhasePrompts();
        if (typeof map[k] === 'string') return map[k];
        return getBatchPhasePromptDefault(k);
    }
    function setBatchPhasePrompt(slot, content) {
        const k = _normalizeBatchPhasePromptSlot(slot);
        if (!k) return false;
        const map = loadBatchPhasePrompts();
        map[k] = String(content == null ? '' : content);
        return saveBatchPhasePrompts(map);
    }
    function resetBatchPhasePrompt(slot) {
        const k = _normalizeBatchPhasePromptSlot(slot);
        if (!k) return false;
        const map = loadBatchPhasePrompts();
        delete map[k];
        return saveBatchPhasePrompts(map);
    }
    // phaseTag(phase1/phase2/phase3) → slot key.
    function phaseTagToSlot(phaseTag) {
        if (phaseTag === PHASE_TAGS.PHASE1) return 'phase1';
        if (phaseTag === PHASE_TAGS.PHASE2) return 'phase2';
        if (phaseTag === PHASE_TAGS.PHASE3) return 'phase3';
        return null;
    }
    // phase당 최근 N건만 보관 + 총 크기 cap. 둘 다 넘으면 오래된 항목부터 prompt 본문을 [redacted]로 치환.
    const PROMPT_LOG_PER_PHASE_KEEP = 3;
    const PROMPT_LOG_TOTAL_BYTE_CAP = 1_000_000; // 1MB
    function _gcPromptLog(promptLog) {
        if (!Array.isArray(promptLog) || !promptLog.length) return promptLog;
        // 1) phase별 최근 N건 초과는 prompt 본문 redact (메타는 보존).
        const byPhase = {};
        for (let i = promptLog.length - 1; i >= 0; i--) {
            const e = promptLog[i];
            const k = e.phase || 'unknown';
            (byPhase[k] ||= []).push(i);
        }
        for (const idxs of Object.values(byPhase)) {
            // idxs는 최신→오래된 순. KEEP 이후를 redact.
            for (let j = PROMPT_LOG_PER_PHASE_KEEP; j < idxs.length; j++) {
                const e = promptLog[idxs[j]];
                if (e && typeof e.prompt === 'string') {
                    e.promptRedacted = true;
                    e.promptLength = e.prompt.length;
                    e.prompt = `[redacted: phase ${e.phase}당 최근 ${PROMPT_LOG_PER_PHASE_KEEP}건만 본문 보존]`;
                }
            }
        }
        // 2) 총 byte cap 초과면 가장 오래된 항목부터 redact.
        let totalBytes = promptLog.reduce((s, e) => s + (typeof e.prompt === 'string' ? e.prompt.length : 0), 0);
        for (let i = 0; i < promptLog.length && totalBytes > PROMPT_LOG_TOTAL_BYTE_CAP; i++) {
            const e = promptLog[i];
            if (e && typeof e.prompt === 'string' && !e.promptRedacted) {
                totalBytes -= e.prompt.length;
                e.promptRedacted = true;
                e.promptLength = e.prompt.length;
                e.prompt = `[redacted: 전체 prompt log가 ${PROMPT_LOG_TOTAL_BYTE_CAP}byte cap 초과]`;
            }
        }
        return promptLog;
    }
    function appendPromptLog(run, entry) {
        if (!run) return;
        if (!Array.isArray(run.promptLog)) run.promptLog = [];
        run.promptLog.push(entry);
        _gcPromptLog(run.promptLog);
    }
    function createCategorySnapshotMeta(droppedIds) {
        const cleanDropped = Array.from(new Set((Array.isArray(droppedIds) ? droppedIds : [])
            .map(Number)
            .filter(id => Number.isInteger(id))))
            .sort((a, b) => a - b);
        return {
            catalogVersion: CATEGORY_CATALOG_VERSION,
            droppedIds: cleanDropped,
        };
    }
    // Phase 1 compact 결과의 cats 배열을 정규화.
    //   숫자 또는 {id:number}만 받고 카탈로그에 있는 것만 유지 + 중복 제거 + 0번은 항상 포함.
    //   0번 슬롯이 비어있어도 활성 표시는 한다 (사용자가 채워두면 자동 주입).
    //   알 수 없는 미래 ID는 droppedIds 메타로 남겨 silent drop을 피한다.
    function normalizeActiveCategoryIdsWithMeta(rawIds) {
        const out = new Set([0]); // 0번은 항상 활성
        const dropped = [];
        if (Array.isArray(rawIds)) {
            for (const v of rawIds) {
                const id = (typeof v === 'object' && v) ? Number(v.id) : Number(v);
                if (!Number.isInteger(id)) continue;
                if (CATEGORY_ID_SET.has(id)) out.add(id);
                else dropped.push(id);
            }
        }
        return {
            ids: [...out].sort((a, b) => a - b),
            meta: createCategorySnapshotMeta(dropped),
        };
    }
    function normalizeActiveCategoryIds(rawIds) {
        return normalizeActiveCategoryIdsWithMeta(rawIds).ids;
    }
    // Phase 2/3 프롬프트에 끼울 카테고리 가이드라인 블록 빌드.
    //   activeIds 중 content가 채워진 것만 포함. 모두 비어있으면 빈 문자열.
    //   전역 주입 스위치가 false면 조기 반환.
    //   opts.checklistOnly=true면 각 카테고리 본문에서 "### ✅ ... 체크리스트" 섹션만 추출한다 (Phase 3 검수용).
    function buildActiveCategoryGuidelinesBlock(activeIds, opts) {
        if (!loadCategoryGuidelinesEnabled()) return '';
        const checklistOnly = !!(opts && opts.checklistOnly);
        const ids = Array.isArray(activeIds) ? activeIds : [];
        const map = loadCategoryGuidelines();
        const sections = [];
        for (const id of ids) {
            const rawContent = (map[id]?.content || '').trim();
            if (!rawContent) continue;
            const content = checklistOnly ? extractCategoryChecklist(rawContent) : rawContent;
            if (!content.trim()) continue;
            sections.push(`## [카테고리 ${id}] ${getCategoryName(id)}\n${content}`);
        }
        if (!sections.length) return '';
        const header = checklistOnly
            ? [
                '# 활성 카테고리별 검수 체크리스트',
                '아래 항목은 활성 카테고리 가이드라인의 "✅ 최종 점검 체크리스트"만 추출한 것입니다.',
                '검수 시 각 bullet을 위반 여부 판정에 활용하세요.',
            ]
            : [
                '# 활성 카테고리별 세부 가이드라인',
                '아래 가이드라인은 Phase 1 분석에서 활성화된 카테고리에 해당합니다.',
                '번역/검수 시 시스템 프롬프트와 함께 반드시 준수하세요.',
            ];
        return [
            ...header,
            '',
            ...sections,
        ].join('\n\n');
    }

    // 카테고리 본문에서 "### ✅ ... 체크리스트" 섹션만 추출.
    //   모든 카테고리 가이드라인이 동일한 구조를 따르므로 (### ✅ ... ~ 다음 ### 또는 "---" 또는 EOF) 안전하게 추출 가능.
    //   섹션을 찾지 못하면 원본 그대로 반환 (안전 폴백).
    function extractCategoryChecklist(content) {
        if (typeof content !== 'string' || !content) return '';
        const lines = content.split(/\r?\n/);
        let startIdx = -1;
        for (let i = 0; i < lines.length; i++) {
            // "### ✅ " 시작 또는 "### ✅ ... 체크리스트" 패턴을 허용.
            if (/^###\s+✅/.test(lines[i])) { startIdx = i; break; }
        }
        if (startIdx < 0) return content; // 섹션 미발견 → 원본 폴백.
        let endIdx = lines.length;
        for (let j = startIdx + 1; j < lines.length; j++) {
            const ln = lines[j];
            if (/^###?\s+/.test(ln) || /^---\s*$/.test(ln)) { endIdx = j; break; }
        }
        return lines.slice(startIdx, endIdx).join('\n').trim();
    }

    // ----- 활성 프롬프트 ID (채팅 단일 ID로 유지) -----
    // workflow(Phase 실행) 경로는 더 이상 이 프롬프트를 읽지 않는다 (Phase 슬롯 + Frame 사용).
    // 활성 프롬프트는 채팅 탭에서만 쓰인다.
    function getActivePromptId() {
        return lsGet(LS_KEYS.ACTIVE_PROMPT_ID, 'default');
    }
    function setActivePromptId(id) {
        lsSet(LS_KEYS.ACTIVE_PROMPT_ID, id);
    }
    function getActivePrompt() {
        const prompts = loadPrompts();
        const id = getActivePromptId();
        return prompts.find(p => p.id === id) || prompts[0];
    }

    function getSelectedModel() {
        return $('.tw-model-select', modalEl)?.value || lsGet(LS_KEYS.MODEL, MODELS[0]);
    }
