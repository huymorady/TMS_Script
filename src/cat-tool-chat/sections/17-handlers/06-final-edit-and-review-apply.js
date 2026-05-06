    function getBatchFinalText(id) {
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.phase3?.parsed || !run.phase3.validation?.ok) return '';
        // 사용자 인라인 수정 override 우선
        const override = getReviewOverride(run.runId, id);
        if (typeof override === 'string') return override;
        const phase3 = (run.phase3.parsed.translations || []).find(item => normalizeId(item.id) === normalizeId(id));
        const revision = run.phase45?.validation?.ok
            ? (run.phase45?.parsed?.revisions || []).find(item => normalizeId(item.id) === normalizeId(id))
            : null;
        if (!phase3) return '';
        return revision && revision.t !== null ? String(revision.t || '') : String(phase3.t || '');
    }

    // 최종 후보 직접 수정은 원문/검수 후보를 함께 보며 편집할 수 있게 모달에서 처리한다.
    //  - 좌측: 원문 / Phase3 / Phase4+5 (read-only)
    //  - 우측: 최종 후보 textarea (편집)
    // 단축키: Ctrl/Cmd+Enter 저장, Esc 취소
    function openInlineFinalEditor(stringId) {
        return openFinalEditModal(stringId);
    }

    function reportReviewOverrideSaveFailure(id, actionLabel) {
        const message = `#${id} override ${actionLabel} 실패 — localStorage 용량 또는 권한을 확인하세요.`;
        toast(message, 'error');
        appendBatchLog(message, 'error');
        return false;
    }

    function openFinalEditModal(stringId) {
        const id = normalizeId(stringId);
        if (!id) return;
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.runId) { toast('활성 batch run이 없어 편집할 수 없습니다.', 'error'); return; }
        // 동시에 두 개 띄우지 않음
        const existing = document.querySelector('.tw-final-edit-overlay');
        if (existing) existing.remove();

        const seg = (run.segments || []).find(s => normalizeId(s.id) === id);
        const phase3 = (run.phase3?.parsed?.translations || []).find(it => normalizeId(it.id) === id);
        const revision = run.phase45?.validation?.ok
            ? (run.phase45?.parsed?.revisions || []).find(it => normalizeId(it.id) === id)
            : null;
        const sourceText = String(seg?.origin_string || '');
        const phase3Text = String(phase3?.t || '');
        const phase45Text = revision && revision.t !== null ? String(revision.t || '') : '';
        const currentFinal = getBatchFinalText(id);
        const charLimit = Number(seg?.char_limit || 0) || 0;

        const overlay = document.createElement('div');
        overlay.className = 'tw-final-edit-overlay';
        overlay.innerHTML = `
<div class="tw-final-edit-dialog" role="dialog" aria-modal="true" aria-label="최종 후보 편집">
    <div class="tw-final-edit-header">
        <span class="tw-final-edit-title">✏ 최종 후보 편집 — #${escapeHtml(id)}${charLimit ? ` <span class="tw-final-edit-meta">(char_limit: ${charLimit})</span>` : ''}</span>
        <button type="button" class="tw-final-edit-close" title="닫기 (Esc)">✕</button>
    </div>
    <div class="tw-final-edit-body">
        <div class="tw-final-edit-col">
            <div class="tw-final-edit-section">
                <span class="tw-final-edit-section-label">원문 (source)</span>
                <div class="tw-final-edit-section-body${sourceText ? '' : ' tw-empty'}">${sourceText ? escapeHtml(sourceText) : '(없음)'}</div>
            </div>
            <div class="tw-final-edit-section">
                <span class="tw-final-edit-section-label">Phase 2 결과</span>
                <div class="tw-final-edit-section-body${phase3Text ? '' : ' tw-empty'}">${phase3Text ? escapeHtml(phase3Text) : '(없음)'}</div>
            </div>
            <div class="tw-final-edit-section">
                <span class="tw-final-edit-section-label">Phase 3 수정</span>
                <div class="tw-final-edit-section-body${phase45Text ? '' : ' tw-empty'}">${phase45Text ? escapeHtml(phase45Text) : '(수정 없음 / Phase4+5 미실행)'}</div>
            </div>
        </div>
        <div class="tw-final-edit-col">
            <div class="tw-final-edit-section" style="flex: 1 1 auto;">
                <span class="tw-final-edit-section-label">최종 후보 (편집)</span>
                <textarea class="tw-final-edit-textarea" data-id="${escapeHtml(id)}">${escapeHtml(currentFinal)}</textarea>
                <span class="tw-final-edit-meta tw-final-edit-counter">길이: ${currentFinal.length}자${charLimit ? ` / ${charLimit}` : ''}</span>
            </div>
        </div>
    </div>
    <div class="tw-final-edit-footer">
        <button type="button" class="tw-btn tw-btn-ghost tw-final-edit-cancel">취소</button>
        <button type="button" class="tw-btn tw-btn-primary tw-final-edit-save">💾 저장 (Ctrl+Enter)</button>
    </div>
</div>`;
        document.body.appendChild(overlay);

        const dialog = overlay.querySelector('.tw-final-edit-dialog');
        const ta = overlay.querySelector('.tw-final-edit-textarea');
        const counter = overlay.querySelector('.tw-final-edit-counter');
        const close = () => { overlay.remove(); };
        const updateCounter = () => {
            if (!counter || !ta) return;
            const len = ta.value.length;
            counter.textContent = `길이: ${len}자${charLimit ? ` / ${charLimit}` : ''}`;
            counter.style.color = (charLimit && len > charLimit) ? '#f87171' : '';
        };
        const save = () => {
            if (commitFinalEditModal(id, ta ? ta.value : '')) close();
        };
        overlay.addEventListener('click', (ev) => { if (ev.target === overlay) close(); });
        overlay.querySelector('.tw-final-edit-close').addEventListener('click', close);
        overlay.querySelector('.tw-final-edit-cancel').addEventListener('click', close);
        overlay.querySelector('.tw-final-edit-save').addEventListener('click', save);
        if (ta) {
            ta.addEventListener('input', updateCounter);
            ta.addEventListener('keydown', (ev) => {
                if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); save(); }
                else if (ev.key === 'Escape') { ev.preventDefault(); close(); }
            });
            // 모달 외부에서도 Esc로 닫히도록
            dialog.addEventListener('keydown', (ev) => {
                if (ev.key === 'Escape') { ev.preventDefault(); close(); }
            });
            // 포커스 + 커서 끝
            setTimeout(() => {
                ta.focus();
                try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch {}
            }, 0);
        }
    }

    function commitFinalEditModal(stringId, newText) {
        const id = normalizeId(stringId);
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.runId) {
            toast('활성 batch run이 없어 저장할 수 없습니다.', 'error');
            return false;
        }
        const text = String(newText == null ? '' : newText);
        const phase3 = (run.phase3?.parsed?.translations || []).find(it => normalizeId(it.id) === id);
        const revision = run.phase45?.validation?.ok
            ? (run.phase45?.parsed?.revisions || []).find(it => normalizeId(it.id) === id)
            : null;
        const original = revision && revision.t !== null ? String(revision.t || '') : String(phase3?.t || '');
        const override = getReviewOverride(run.runId, id);
        if (text === original) {
            if (override !== null && !clearReviewOverride(run.runId, id)) {
                return reportReviewOverrideSaveFailure(id, '삭제');
            }
            appendBatchLog(`#${id} 직접 수정이 원본과 같아 override 제거`, 'info');
        } else {
            if (!setReviewOverride(run.runId, id, text)) {
                return reportReviewOverrideSaveFailure(id, '저장');
            }
            appendBatchLog(`#${id} 직접 수정 저장 (${text.length}자)`, 'success');
        }
        renderReviewTable();
        return true;
    }

    // 구버전 호환 — 직접 호출되는 일은 없지만 export 등 외부 참조 안전망
    function _legacy_openInlineFinalEditor_INLINE(stringId) {
        if (!modalEl) return;
        const id = normalizeId(stringId);
        const wrap = modalEl.querySelector(`.tw-review-final-wrap[data-final-id="${CSS.escape(String(id))}"]`);
        if (!wrap) return;
        const current = getBatchFinalText(id);
        wrap.innerHTML = `
<div class="tw-review-final-edit">
    <textarea class="tw-review-final-textarea" data-id="${escapeHtml(id)}">${escapeHtml(current)}</textarea>
    <div class="tw-review-edit-buttons">
        <button class="tw-btn tw-btn-primary tw-btn-edit-save" data-id="${escapeHtml(id)}">저장</button>
        <button class="tw-btn tw-btn-ghost tw-btn-edit-cancel" data-id="${escapeHtml(id)}">취소</button>
    </div>
</div>`;
        const ta = wrap.querySelector('textarea');
        if (ta) {
            ta.focus();
            ta.setSelectionRange(ta.value.length, ta.value.length);
            // Ctrl/Cmd+Enter 저장, Esc 취소 단축키
            ta.addEventListener('keydown', (ev) => {
                if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
                    ev.preventDefault();
                    commitInlineFinalEditor(id);
                } else if (ev.key === 'Escape') {
                    ev.preventDefault();
                    renderReviewTable();
                }
            });
        }
    }

    function commitInlineFinalEditor(stringId) {
        if (!modalEl) return;
        const id = normalizeId(stringId);
        const ta = modalEl.querySelector(`.tw-review-final-textarea[data-id="${CSS.escape(String(id))}"]`);
        if (!ta) return;
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.runId) {
            toast('활성 batch run이 없어 저장할 수 없습니다.', 'error');
            return false;
        }
        const newText = ta.value;
        // 배치 원본과 동일하면 override 제거 (의미 없는 빈 override 누적 방지)
        const override = getReviewOverride(run.runId, id);
        // 원본 텍스트 (override 무시 버전) 계산
        const phase3 = (run.phase3?.parsed?.translations || []).find(it => normalizeId(it.id) === id);
        const revision = run.phase45?.validation?.ok
            ? (run.phase45?.parsed?.revisions || []).find(it => normalizeId(it.id) === id)
            : null;
        const original = revision && revision.t !== null ? String(revision.t || '') : String(phase3?.t || '');
        if (newText === original) {
            if (override !== null && !clearReviewOverride(run.runId, id)) {
                return reportReviewOverrideSaveFailure(id, '삭제');
            }
            appendBatchLog(`#${id} 직접 수정이 원본과 같아 override 제거`, 'info');
        } else {
            if (!setReviewOverride(run.runId, id, newText)) {
                return reportReviewOverrideSaveFailure(id, '저장');
            }
            appendBatchLog(`#${id} 직접 수정 저장 (${newText.length}자)`, 'success');
        }
        renderReviewTable();
        return true;
    }

    function getReviewTranslationIds() {
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.phase3?.parsed || !run.phase3.validation?.ok) return [];
        return (run.phase3.parsed.translations || []).map(item => normalizeId(item.id));
    }

    function getSelectedReviewIds() {
        if (!modalEl) return [];
        return $$('.tw-review-select:checked', modalEl)
            .map(input => normalizeId(input.dataset.id))
            .filter(id => Number.isFinite(Number(id)));
    }

    // Phase 4+5에서 실제 수정이 일어났거나 직접 수정된 ID만 (no-op 유지는 제외)
    function getEditedReviewIds() {
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.phase3?.parsed || !run.phase3.validation?.ok) return [];
        const phase3Map = new Map((run.phase3.parsed.translations || []).map(it => [normalizeId(it.id), it]));
        const revisionMap = new Map(((run.phase45?.parsed?.revisions) || []).map(it => [normalizeId(it.id), it]));
        const ids = [];
        for (const [id, p3] of phase3Map) {
            if (typeof getReviewOverride(run.runId, id) === 'string') { ids.push(id); continue; }
            const rev = revisionMap.get(id);
            if (rev && typeof rev.t === 'string' && rev.t !== p3.t) ids.push(id);
        }
        return ids;
    }

    // 단어 단위 diff (Korean/CJK 안전 — 공백/문장부호 분할 LCS)
    function tokenizeForDiff(text) {
        return String(text || '').split(/(\s+|[.,!?…·\-\/()\[\]{}'"`~:;])/).filter(t => t.length > 0);
    }
    function diffWords(oldText, newText) {
        const a = tokenizeForDiff(oldText);
        const b = tokenizeForDiff(newText);
        const n = a.length, m = b.length;
        // LCS DP
        const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
        for (let i = n - 1; i >= 0; i -= 1) {
            for (let j = m - 1; j >= 0; j -= 1) {
                dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
            }
        }
        const ops = []; // {type:'eq'|'add'|'del', text}
        let i = 0, j = 0;
        while (i < n && j < m) {
            if (a[i] === b[j]) { ops.push({ type: 'eq', text: a[i] }); i += 1; j += 1; }
            else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push({ type: 'del', text: a[i] }); i += 1; }
            else { ops.push({ type: 'add', text: b[j] }); j += 1; }
        }
        while (i < n) { ops.push({ type: 'del', text: a[i] }); i += 1; }
        while (j < m) { ops.push({ type: 'add', text: b[j] }); j += 1; }
        // 인접한 같은 type 병합
        const merged = [];
        for (const op of ops) {
            const last = merged[merged.length - 1];
            if (last && last.type === op.type) last.text += op.text;
            else merged.push({ ...op });
        }
        return merged;
    }
    function renderDiffHtml(ops) {
        return ops.map(op => {
            if (op.type === 'eq') return escapeHtml(op.text);
            if (op.type === 'add') return `<span class="tw-diff-add">${escapeHtml(op.text)}</span>`;
            return `<span class="tw-diff-del">${escapeHtml(op.text)}</span>`;
        }).join('');
    }

    async function applyBatchFinalToTextarea(id) {
        const text = getBatchFinalText(id);
        if (!text) throw new Error(`#${id} 최종 후보가 없습니다.`);

        const item = findStringItemByStringId(id);
        if (!item) {
            throw new Error(`#${id} 세그먼트가 현재 화면 DOM에 없습니다. 해당 세그먼트가 보이도록 스크롤한 뒤 다시 시도하세요.`);
        }

        item.scrollIntoView({ block: 'center', behavior: 'smooth' });
        item.click();
        await sleep(120);

        const textarea = findTranslationTextareaForStringId(id);
        if (!textarea) {
            throw new Error(`#${id} 번역 textarea를 찾지 못했습니다. 세그먼트를 펼친 뒤 다시 시도하세요.`);
        }

        injectTextareaValue(textarea, text);
        // 적용 성공 기록 (drift 감지 용)
        try {
            const run = batchRun || restoreActiveBatchRun();
            if (run?.runId) {
                const phase = run.phase45?.validation?.ok ? 'phase45' : 'phase3';
                recordAppliedFromBatch(id, run.runId, phase, text);
            }
        } catch (err) {
            dwarn('applied-from-batch 기록 실패', err);
        }
        return { id, ok: true };
    }

    async function applyBatchTranslationsByIds(ids) {
        const uniqueIds = Array.from(new Set((ids || []).map(normalizeId)));
        if (!uniqueIds.length) {
            toast('입력할 세그먼트를 선택하세요.', 'error');
            updateReviewApplyStatus('선택된 항목이 없습니다.');
            return;
        }

        let success = 0;
        const failures = [];
        const total = uniqueIds.length;
        updateReviewApplyStatus(`${total}개 입력 시작...`);
        // 일괄 입력 시작 토스트 (1개일 때는 생략)
        if (total > 1) toast(`${total}개 일괄 입력을 시작합니다.`, 'info', 2500);

        for (let i = 0; i < uniqueIds.length; i += 1) {
            const id = uniqueIds[i];
            try {
                await applyBatchFinalToTextarea(id);
                success += 1;
                appendBatchLog(`#${id} textarea 입력 완료`, 'success');
            } catch (error) {
                failures.push({ id, message: error.message });
                appendBatchLog(`#${id} textarea 입력 실패: ${error.message}`, 'warn');
            }
            // 5개마다 또는 마지막에 진행 상태 갱신 (UI 업데이트 비용 절감)
            if ((i + 1) % 5 === 0 || i === uniqueIds.length - 1) {
                updateReviewApplyStatus(`진행 ${i + 1}/${total} · 성공 ${success} · 실패 ${failures.length}`);
            }
        }

        let message = failures.length
            ? `입력 완료 ${success}개, 실패 ${failures.length}개`
            : `입력 완료 ${success}개`;
        if (failures.length) {
            const previewIds = failures.slice(0, 5).map(f => `#${f.id}`).join(', ');
            const more = failures.length > 5 ? ` 외 ${failures.length - 5}개` : '';
            message += ` (실패: ${previewIds}${more})`;
        }
        updateReviewApplyStatus(message);
        toast(message, failures.length ? 'info' : 'success', 4500);
        // 실패 ID를 reviewView에 보존하고 칩 영역을 갱신
        reviewView.lastFailedIds = failures.map(f => normalizeId(f.id));
        if (!reviewView.lastFailedIds.length) reviewView.showOnlyFailed = false;
        // 입력 후 applied 배지/필터 갱신
        if (success > 0 || failures.length > 0) renderReviewTable();
    }

    async function applyBatchAndRender(getIds) {
        const ids = typeof getIds === 'function' ? getIds() : getIds;
        await applyBatchTranslationsByIds(ids);
        renderBatchRun();
        renderReviewTable();
    }

    // 고아 override 정리 클릭 핸들러
    async function onReviewOverrideGc() {
        const all = loadReviewOverrides();
        const totalRuns = Object.keys(all).length;
        const totalItems = Object.values(all).reduce((sum, b) => sum + Object.keys(b || {}).length, 0);
        if (!totalItems) { toast('정리할 직접 수정 데이터가 없습니다.', 'info'); return; }
        const gcIndex = buildReviewOverrideGcIndex({ clearStaleActive: false });
        const { knownRuns, knownRunIds, activeRunId, staleActiveRunId } = gcIndex;
        const orphanRunIds = Object.keys(all).filter(rid => !knownRunIds.has(rid));
        const orphanItems = orphanRunIds.reduce((sum, rid) => sum + Object.keys(all[rid] || {}).length, 0);

        let prunedActive = 0;
        if (activeRunId && all[activeRunId]) {
            const phase3Ids = new Set((knownRuns[activeRunId]?.phase3?.parsed?.translations || []).map(it => normalizeId(it.id)));
            if (phase3Ids.size) {
                for (const itemId of Object.keys(all[activeRunId])) {
                    if (!phase3Ids.has(normalizeId(itemId))) prunedActive += 1;
                }
            }
        }
        const removableItems = orphanItems + prunedActive;
        if (!removableItems) {
            toast(`정리할 고아 데이터가 없습니다. (전체 ${totalItems}개, run ${totalRuns}개 모두 활성/알려진 run 안에 있음)`, 'info', 3500);
            return;
        }
        const msg = `- 알려지지 않은 run: ${orphanRunIds.length}개 (항목 ${orphanItems}개)\n` +
            (prunedActive ? `- 활성 run 내 phase3에 없는 항목: ${prunedActive}개\n` : '') +
            (staleActiveRunId ? `- stale activeRunId 정리: ${staleActiveRunId}\n` : '') +
            `\n총 ${removableItems}개 항목을 삭제합니다. 진행하시겠습니까?`;
        const ok = await twConfirm({ title: '직접 수정 데이터 정리', message: msg, danger: true });
        if (!ok) return;
        const result = gcOrphanReviewOverrides();
        const after = loadReviewOverrides();
        const remaining = Object.values(after).reduce((sum, b) => sum + Object.keys(b || {}).length, 0);
        appendBatchLog(`override GC: run ${result.removedRunIds.length}개, 항목 ${result.totalItemsRemoved}개 삭제, 남음 ${remaining}개`, 'info');
        toast(`정리 완료 — ${result.totalItemsRemoved}개 삭제, 남음 ${remaining}개`, 'success', 3500);
        renderReviewTable();
    }

    // review 행 → chat 탭 점프 (단일 세그먼트 다듬기 모드)
    async function onChatRefineFromReview(stringId) {
        const id = normalizeId(stringId);
        const run = batchRun || restoreActiveBatchRun();
        if (!run) { toast('활성 배치 실행이 없습니다.', 'error'); return; }
        if (!getBatchFinalText(id)) { toast(`#${id} 적용 가능한 배치 결과가 없습니다.`, 'error'); return; }

        // 페이지 DOM에 없으면 조용히 중단 (P1: segmentWatcher가 currentStringId를 되돌려서 채팅이 틀어지는 혀난함 방지)
        const item = findStringItemByStringId(id);
        if (!item) {
            toast(`#${id} 세그먼트가 현재 페이지 DOM에 없습니다. 해당 세그먼트가 보이도록 스크롤/클릭한 뒤 다시 시도하세요.`, 'error', 4000);
            return;
        }
        item.scrollIntoView({ block: 'center', behavior: 'smooth' });
        item.click();
        await sleep(120);

        // 기존 chat 메시지가 있으면 덮어쓰기 confirm
        const existing = getSession(id);
        if (existing.messages && existing.messages.length > 0) {
            const ok = await twConfirm({
                title: '기존 chat 메시지 덮어쓰기',
                message: `#${id}에 이미 ${existing.messages.length}개의 chat 메시지가 있습니다.\n배치 결과로 새로 시드하면 기존 대화는 사라집니다. 계속하시겠습니까?`,
                danger: true,
            });
            if (!ok) return;
        }

        try {
            importBatchResultToChat(id, run);
        } catch (err) {
            toast(`시드 실패: ${err.message}`, 'error');
            return;
        }

        currentStringId = id;
        try { await loadSegmentInfo(id); } catch (err) { dwarn('loadSegmentInfo 실패', err); }
        setMainTab('chat');
        renderChatHistory();
        appendBatchLog(`#${id} chat 다듬기 모드로 시드됨`, 'info');
        toast(`#${id} chat 다듬기 모드로 전환됨`, 'success');
    }
