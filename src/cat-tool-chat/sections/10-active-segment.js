
    // ========================================================================
    // §10 활성 세그먼트 식별 (TMS Naive UI 기반, API Logger 독립)
    // ========================================================================
    function getVisibleStringItemCandidates(items) {
        const vw = window.innerWidth || document.documentElement.clientWidth || 0;
        const vh = window.innerHeight || document.documentElement.clientHeight || 0;
        return [...(items || [])]
            .map((item, index) => ({ item, index, rect: item.getBoundingClientRect() }))
            .filter(({ rect }) => (
                rect.bottom >= 0
                && rect.top <= vh
                && rect.right >= 0
                && rect.left <= vw
            ))
            .sort((a, b) => {
                const topA = a.rect.top >= 0 ? a.rect.top : vh + Math.abs(a.rect.top);
                const topB = b.rect.top >= 0 ? b.rect.top : vh + Math.abs(b.rect.top);
                const leftA = a.rect.left >= 0 ? a.rect.left : vw + Math.abs(a.rect.left);
                const leftB = b.rect.left >= 0 ? b.rect.left : vw + Math.abs(b.rect.left);
                return topA - topB || leftA - leftB || a.index - b.index;
            });
    }

    function findActiveStringItem() {
        // 1순위: .string-item.active (포커스된 세그먼트)
        const active = document.querySelector('.string-item.active');
        if (active) return active;

        // 2순위: 포커스된 textarea의 조상 .string-item
        const focused = document.activeElement;
        if (focused && focused.tagName === 'TEXTAREA' && !modalEl?.contains(focused)) {
            const item = focused.closest('.string-item');
            if (item) return item;
        }

        // 3순위: 화면에 보이는 .string-item 중 위쪽, 왼쪽 순서 우선 (grid layout fallback)
        const items = document.querySelectorAll('.string-item');
        const visible = getVisibleStringItemCandidates(items);
        if (visible.length) return visible[0].item;

        return null;
    }

    // string-item의 data-key 에서 API string_id 추출
    // 패턴: "{prefix}stringItem{string_id}" — 끝의 숫자가 API ID
    function extractStringIdFromItem(item) {
        if (!item) return null;
        const key = item.dataset?.key || '';
        // "stringItem" 토큰 뒤의 숫자 추출
        const m = key.match(/stringItem(\d+)/);
        if (m) return parseInt(m[1], 10);
        return null;
    }

    // ========================================================================
    // §10b 현재 세그먼트 ID 추출 (DOM만 사용, API Logger 불필요)
    // ========================================================================
    // 폴링으로 자주 호출되므로 로그는 verbose=false일 때 생략
    function getCurrentStringId(verbose = false) {
        const activeItem = findActiveStringItem();
        if (!activeItem) {
            if (verbose) dwarn('활성 .string-item을 찾지 못함');
            return null;
        }

        const stringId = extractStringIdFromItem(activeItem);
        if (stringId) {
            if (verbose) {
                dverbose(`활성 세그먼트 string_id: ${stringId} (DOM row#${activeItem.id})`);
            }
            return stringId;
        }

        if (verbose) {
            dwarn('data-key에서 string_id 추출 실패:', activeItem.dataset?.key);
        }
        return null;
    }

    // ========================================================================
    // §10c 세그먼트 통합 상태 (채팅·배치 합쳐서 조회)
    // ========================================================================
    /**
     * 세그먼트 하나에 대해 채팅 세션과 배치 실행 결과를 통합 조회.
     * 읽기 전용. UI 표시 및 추후 크로스 액션의 기반.
     *
     * @param {number|string} stringId
     * @returns {{
     *   id: number|string,
     *   chat: {
     *     hasSession: boolean,
     *     messageCount: number,
     *     lastTranslation: string|null,
     *     updatedAt: number|null
     *   },
     *   batch: {
     *     runId: string|null,
     *     hasPhase3: boolean,
     *     phase3Text: string|null,
     *     groupId: string|null,
     *     hasRevision: boolean,
     *     revisionText: string|null,
     *     changed: boolean,
     *     reasons: string[]
     *   },
     *   finalCandidate: string|null,
     *   finalCandidateStatus: 'phase45_revision'|'phase45_keep'|'phase3'|'chat'|'none',
     *   finalCandidateSource: 'phase45'|'phase3'|'chat'|'none',
     *   status: 'fresh'|'chat_only'|'batch_only'|'both'
     * }}
     */
    function resolveFinalCandidate({ chat = {}, batch = {} } = {}) {
        if (batch.revisionText) {
            return { text: batch.revisionText, status: 'phase45_revision', source: 'phase45' };
        }
        if (batch.hasRevision && batch.hasPhase3 && batch.phase3Text) {
            return { text: batch.phase3Text, status: 'phase45_keep', source: 'phase3' };
        }
        if (batch.hasPhase3 && batch.phase3Text) {
            return { text: batch.phase3Text, status: 'phase3', source: 'phase3' };
        }
        if (chat.lastTranslation) {
            return { text: chat.lastTranslation, status: 'chat', source: 'chat' };
        }
        return { text: null, status: 'none', source: 'none' };
    }

    function getSegmentWorkState(stringId) {
        const id = normalizeId(stringId);

        // 채팅 세션 측
        const sessions = loadSessions();
        const session = sessions[id] || sessions[String(id)] || null;
        const messages = (session && Array.isArray(session.messages)) ? session.messages : [];
        const lastAi = [...messages].reverse().find(m => m.role === 'ai') || null;
        const chat = {
            hasSession: messages.length > 0,
            messageCount: messages.length,
            lastTranslation: lastAi?.content || null,
            updatedAt: session?.updated || null,
        };

        // 배치 측 (활성 런만 참조 — 일관성 유지)
        const run = batchRun || restoreActiveBatchRun();
        const phase3Item = run?.phase3?.parsed?.translations
            ?.find(t => normalizeId(t.id) === id) || null;
        const revisionItem = run?.phase45?.parsed?.revisions
            ?.find(r => normalizeId(r.id) === id) || null;

        const batch = {
            runId: run?.runId || null,
            hasPhase3: !!phase3Item,
            phase3Text: phase3Item?.t || null,
            groupId: phase3Item?.gid || revisionItem?.gid || null,
            hasRevision: !!revisionItem,
            // revisionItem.t === null 의미: Phase 3 그대로 사용 (변경 없음)
            revisionText: (revisionItem && revisionItem.t !== null && typeof revisionItem.t === 'string')
                ? revisionItem.t
                : null,
            changed: !!(revisionItem && revisionItem.t !== null && revisionItem.t !== undefined),
            reasons: Array.isArray(revisionItem?.r) ? revisionItem.r : [],
        };

        // 최종 후보: revision 수정문 → phase45 keep(phase3 유지) → phase3 → 채팅 마지막 AI 답변 순
        const resolvedFinal = resolveFinalCandidate({ chat, batch });
        const finalCandidate = resolvedFinal.text;
        const finalCandidateStatus = resolvedFinal.status;
        const finalCandidateSource = resolvedFinal.source;

        let status = 'fresh';
        if (chat.hasSession && (batch.hasPhase3 || batch.hasRevision)) status = 'both';
        else if (chat.hasSession) status = 'chat_only';
        else if (batch.hasPhase3 || batch.hasRevision) status = 'batch_only';

        return { id, chat, batch, finalCandidate, finalCandidateStatus, finalCandidateSource, status };
    }
