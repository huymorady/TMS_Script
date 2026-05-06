
    // ========================================================================
    // §13 batch → chat 시드
    // ========================================================================
    // batch 결과를 chat 세션 system 메시지로 시드
    function importBatchResultToChat(stringId, run, options = {}) {
        const id = normalizeId(stringId);
        if (!run) throw new Error('활성 batch run이 없습니다.');
        const Phase3Ok = !!run.phase3?.validation?.ok;
        const requested = options.phase || 'auto';
        const allowFallback = options.allowFallback !== false;
        const phase = (requested === 'phase3' || (requested === 'auto' && Phase3Ok)) ? 'phase3' : 'phase2';

        const Phase2Item = (run.phase2?.parsed?.translations || []).find(t => normalizeId(t.id) === id);
        const revisionItem = (run.phase3?.parsed?.revisions || []).find(r => normalizeId(r.id) === id);
        const segItem = (run.segments || []).find(s => normalizeId(s.id) === id);

        let candidateText = '';
        let fallbackUsed = false;
        if (phase === 'phase3' && revisionItem && revisionItem.t !== null && revisionItem.t !== undefined) {
            candidateText = String(revisionItem.t);
        } else if (Phase2Item) {
            candidateText = String(Phase2Item.t || '');
        }
        if (!candidateText && allowFallback && typeof segItem?.active_result?.result === 'string') {
            candidateText = String(segItem.active_result.result || '');
            fallbackUsed = true;
        }
        if (!candidateText && !allowFallback) throw new Error(`#${id} 배치 결과에서 사용할 텍스트가 없습니다.`);

        const sysLines = [];
        sysLines.push(`이 세션은 batch run ${run.runId || '?'} 의 ${phase} 결과로 시드되었습니다.`);
        if (segItem?.origin_string) sysLines.push(`원문: ${segItem.origin_string}`);
        if (Phase2Item?.t) sysLines.push(`Phase 2 후보: ${Phase2Item.t}`);
        if (revisionItem) {
            if (revisionItem.t === null) {
                sysLines.push(`Phase 3: 유지 (Phase 2 그대로 사용)`);
            } else if (revisionItem.t !== undefined) {
                const reasons = Array.isArray(revisionItem.r) && revisionItem.r.length ? ` [근거: ${revisionItem.r.join(', ')}]` : '';
                sysLines.push(`Phase 3 수정안: ${revisionItem.t}${reasons}`);
            }
        }
        if (!candidateText && allowFallback) {
            sysLines.push('배치 결과 텍스트가 비어 있어 후보 없이 채팅 세션만 생성되었습니다.');
        }

        // 같은 gid의 다른 세그먼트 샘플 (톤/스타일 일관성 참고용, 최대 5개)
        if (Phase2Item?.gid) {
            const segById = new Map((run.segments || []).map(s => [normalizeId(s.id), s]));
            const revById = new Map(((run.phase3?.parsed?.revisions) || []).map(r => [normalizeId(r.id), r]));
            const siblings = (run.phase2?.parsed?.translations || [])
                .filter(it => it.gid === Phase2Item.gid && normalizeId(it.id) !== id)
                .slice(0, 5);
            if (siblings.length) {
                const lines = siblings.map(it => {
                    const sid = normalizeId(it.id);
                    const src = segById.get(sid)?.origin_string || '';
                    const rev = revById.get(sid);
                    const finalText = (rev && rev.t !== null && rev.t !== undefined) ? String(rev.t) : it.t;
                    return `- #${sid}: "${src}" → "${finalText}"`;
                });
                sysLines.push(`[같은 그룹 ${Phase2Item.gid} 샘플 ${siblings.length}개 (톤/스타일 참고)]\n${lines.join('\n')}`);
            }
        }

        // 세그먼트별 TB 용어 매핑 (segment.match_terms)
        if (Array.isArray(segItem?.match_terms) && segItem.match_terms.length) {
            const terms = segItem.match_terms
                .map(t => {
                    const src = t?.trans?.['zh-Hans'] || t?.trans?.zh || '';
                    const dst = t?.trans?.ko || '';
                    return (src && dst) ? `- ${src} → ${dst}` : null;
                })
                .filter(Boolean);
            if (terms.length) sysLines.push(`[적용 용어 (TB)]\n${terms.join('\n')}`);
        }

        // 글자수 제한
        if (segItem?.char_limit && segItem.char_limit > 0) {
            sysLines.push(`[글자수 제한] ${segItem.char_limit}자`);
        }

        sysLines.push(`이 후보를 출발점으로, 이후 사용자 요청에 따라 다듬으세요. 같은 그룹의 톤/용어를 일관되게 유지하세요.`);
        const systemText = sysLines.join('\n');

        const session = getSession(id);
        session.messages = candidateText ? [{ role: 'ai', content: candidateText }] : [];
        session.system = systemText;
        session.source = 'batch_import';
        session.importedFromRunId = run.runId || null;
        session.importedAt = new Date().toISOString();
        setSession(id, session);
        return { phase, text: candidateText, fallbackUsed };
    }
