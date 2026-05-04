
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
        // v0.3.3: 워크플로우 모드에서는 기본 OUTPUT_RULE 생략
        // (v3.1 프롬프트 등 JSON 출력을 요구하는 시스템 프롬프트에서 사용)
        // v0.8.19: 호출부가 명시 플래그를 넘길 수 있게 하되, 기존 substring 감지는 호환용으로 유지.
        const isWorkflowMode = options.isWorkflowMode === true || (systemPrompt && (
            systemPrompt.includes('[WORKFLOW_MODE]') ||
            systemPrompt.includes('CURRENT_PHASE')
        ));
        if (!isWorkflowMode) {
            sections.push(OUTPUT_RULE);
        }

        return sections.join('\n\n---\n\n');
    }
