
    // ========================================================================
    // §14a 컨텍스트 수집
    // ========================================================================
    function buildSegmentContext(segment) {
        if (!segment) return '';

        const parts = [];
        parts.push(`[원문]\n${segment.origin_string || ''}`);

        if (segment.char_limit && segment.char_limit > 0) {
            parts.push(`[글자수 제한] ${segment.char_limit}자`);
        }

        if (segment.match_terms && segment.match_terms.length > 0) {
            const terms = segment.match_terms
                .map(t => {
                    const src = t.trans?.['zh-Hans'] || t.trans?.zh || '';
                    const dst = t.trans?.ko || '';
                    return (src && dst) ? `- ${src} → ${dst}` : null;
                })
                .filter(Boolean);
            if (terms.length) {
                parts.push(`[용어집]\n${terms.join('\n')}`);
            }
        }

        if (segment.context) {
            parts.push(`[Context ID] ${segment.context}`);
        }

        return parts.join('\n\n');
    }

    // ========================================================================
    // §14b 프롬프트 조립
    // ========================================================================
    function buildPrefixPrompt(systemPrompt, segmentContext, history, userMessage, sessionSystem, options = {}) {
        const sections = [];

        if (systemPrompt && systemPrompt.trim()) {
            sections.push(`=== 시스템 지침 ===\n${systemPrompt.trim()}`);
        }

        // batch import 시드된 컬텍스트 (segment context 보다 먼저 표시)
        if (sessionSystem && String(sessionSystem).trim()) {
            sections.push(`=== 배치 컬텍스트 ===\n${String(sessionSystem).trim()}`);
        }

        if (segmentContext) {
            sections.push(`=== 세그먼트 정보 ===\n${segmentContext}`);
        }

        if (history && history.length > 0) {
            const historyText = history
                .map(m => `[${m.role === 'user' ? '사용자' : 'AI'}]\n${m.content}`)
                .join('\n\n');
            sections.push(`=== 이전 대화 ===\n${historyText}`);
        }

        sections.push(`=== 현재 요청 ===\n${userMessage}`);
        // 워크플로우 모드에서는 JSON 출력을 요구하는 시스템 프롬프트와 충돌하지 않도록 기본 OUTPUT_RULE을 생략한다.
        // 호출부의 명시 workflow-mode flag를 우선하고, 기존 substring 감지는 하위 호환 fallback으로 유지한다.
        const isWorkflowMode = options.isWorkflowMode === true || (systemPrompt && (
            systemPrompt.includes('[WORKFLOW_MODE]') ||
            systemPrompt.includes('CURRENT_PHASE')
        ));
        if (!isWorkflowMode) {
            sections.push(OUTPUT_RULE);
        }

        return sections.join('\n\n---\n\n');
    }
