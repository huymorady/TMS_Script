
    function updateReviewApplyStatus(message) {
        const el = $('.tw-review-apply-status', modalEl);
        if (el) el.textContent = message;
    }

    // 실패 ID 칩/토글 영역 갱신
    function refreshFailedChips() {
        if (!modalEl) return;
        const wrap = $('.tw-review-failed-chips', modalEl);
        const toggle = $('.tw-btn-review-failed-toggle', modalEl);
        if (!wrap || !toggle) return;
        const ids = reviewView.lastFailedIds || [];
        if (!ids.length) {
            wrap.classList.add('tw-hidden');
            toggle.classList.add('tw-hidden');
            toggle.classList.remove('tw-active');
            wrap.innerHTML = '';
            return;
        }
        wrap.classList.remove('tw-hidden');
        toggle.classList.remove('tw-hidden');
        toggle.textContent = `🔁 실패만 보기 (${ids.length})`;
        toggle.classList.toggle('tw-active', !!reviewView.showOnlyFailed);
        const preview = ids.slice(0, 12).map(id =>
            `<button type="button" class="tw-review-failed-chip" data-failed-id="${escapeHtml(String(id))}" title="#${escapeHtml(String(id))} 행으로 이동">#${escapeHtml(String(id))}</button>`
        ).join('');
        const more = ids.length > 12 ? `<span class="tw-muted" style="font-size:11px;">+${ids.length - 12}</span>` : '';
        wrap.innerHTML = preview + more;
    }

    // 특정 review row로 스크롤 + 짧은 하이라이트
    function attachReviewTableHandlers(el) {
        const table = $('.tw-review-table', el);
        if (!table) return;
        table.addEventListener('click', onReviewTableClick);
        table.addEventListener('keydown', onReviewTableKeydown);
        table.addEventListener('change', onReviewTableSelectionChange);
    }

    function findReviewRowById(root, id) {
        const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(String(id)) : String(id);
        return $(`.tw-review-row[data-row-id="${escaped}"]`, root || modalEl);
    }

    async function copyReviewFinalText(id, { emptyToast = false } = {}) {
        const text = getBatchFinalText(Number(id));
        if (!text) {
            if (emptyToast) toast(`#${id} 복사할 최종 후보가 없습니다.`, 'error');
            return false;
        }
        try {
            await navigator.clipboard.writeText(text);
            toast('최종 후보를 클립보드에 복사했습니다.', 'success');
            return true;
        } catch {
            toast('클립보드 복사에 실패했습니다.', 'error');
            return false;
        }
    }

    async function handleReviewRevertFinal(id) {
        const normalizedId = normalizeId(id);
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.runId) return;
        const ok = await twConfirm({
            title: '직접 수정 되돌리기',
            message: `#${normalizedId} 직접 수정을 되돌리고 배치 결과로 복원하시겠습니까?`,
            danger: true,
        });
        if (!ok) return;
        if (!clearReviewOverride(run.runId, normalizedId)) {
            toast(`#${normalizedId} override 삭제 실패 — localStorage 용량 또는 권한을 확인하세요.`, 'error');
            appendBatchLog(`#${normalizedId} 직접 수정 되돌리기 실패`, 'error');
            return;
        }
        appendBatchLog(`#${normalizedId} 직접 수정 되돌림`, 'info');
        renderReviewTable();
    }

    function focusReviewRowFromClick(e) {
        const tag = (e.target.tagName || '').toUpperCase();
        if (tag === 'INPUT' || tag === 'BUTTON' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        const row = e.target.closest('.tw-review-row[data-row-id]');
        if (row && document.activeElement !== row) row.focus();
    }

    function isReviewShortcutInput(target) {
        const tag = (target.tagName || '').toUpperCase();
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    }

    function moveReviewRowFocus(table, row, direction) {
        // 청크 렌더 중이면 동기 flush로 현재 DOM 행과 인덱스 일관성을 맞춘다.
        try { renderReviewTable._pendingFlush && renderReviewTable._pendingFlush(); } catch {}
        const rows = $$('.tw-review-row[data-row-id]', table);
        const idx = rows.indexOf(row);
        if (idx < 0) return;
        const nextIdx = direction === 'down'
            ? Math.min(rows.length - 1, idx + 1)
            : Math.max(0, idx - 1);
        const next = rows[nextIdx];
        if (next && next !== row) {
            next.focus();
            next.scrollIntoView({ block: 'nearest' });
        }
    }

    async function onReviewTableClick(e) {
        // warn chip 클릭 시 title에 담긴 위반 상세를 toast로 표시한다.
        // 이미 보이는 행을 다시 flash하기보다 상세 안내를 직접 보여준다.
        const warnChip = e.target.closest('.tw-review-warn-chip');
        if (warnChip) {
            const kind = warnChip.classList.contains('tw-review-warn-tb') ? 'TB 용어'
                : warnChip.classList.contains('tw-review-warn-order') ? 'placeholder 순서'
                : warnChip.classList.contains('tw-review-warn-charlimit') ? '길이'
                : warnChip.classList.contains('tw-review-warn-preserve') ? '보존 토큰'
                : '검증';
            const detail = warnChip.getAttribute('title') || '상세 없음';
            toast(`⚠ ${kind} — ${detail}`, 'warn', 6000);
            return;
        }

        const copyBtn = e.target.closest('.tw-btn-copy-final');
        if (copyBtn) {
            await copyReviewFinalText(copyBtn.dataset.id);
            return;
        }

        const applyBtn = e.target.closest('.tw-btn-apply-final');
        if (applyBtn) {
            await applyBatchAndRender([Number(applyBtn.dataset.id)]);
            return;
        }

        const refineBtn = e.target.closest('.tw-btn-chat-refine');
        if (refineBtn) {
            await onChatRefineFromReview(Number(refineBtn.dataset.id));
            return;
        }

        const editBtn = e.target.closest('.tw-btn-edit-final');
        if (editBtn) {
            openInlineFinalEditor(normalizeId(editBtn.dataset.id));
            return;
        }

        const saveBtn = e.target.closest('.tw-btn-edit-save');
        if (saveBtn) {
            commitInlineFinalEditor(normalizeId(saveBtn.dataset.id));
            return;
        }

        const cancelBtn = e.target.closest('.tw-btn-edit-cancel');
        if (cancelBtn) {
            renderReviewTable();
            return;
        }

        const revertBtn = e.target.closest('.tw-btn-revert-final');
        if (revertBtn) {
            await handleReviewRevertFinal(revertBtn.dataset.id);
            return;
        }

        focusReviewRowFromClick(e);
    }

    async function onReviewTableKeydown(e) {
        if (isReviewShortcutInput(e.target)) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;

        const row = e.target.closest('.tw-review-row[data-row-id]');
        if (!row) return;
        const id = row.dataset.rowId;

        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            moveReviewRowFocus(e.currentTarget || modalEl, row, e.key === 'ArrowDown' ? 'down' : 'up');
            return;
        }

        const k = e.key.toLowerCase();
        if (k === 'e') {
            e.preventDefault();
            openInlineFinalEditor(normalizeId(id));
            return;
        }
        if (k === 'a') {
            e.preventDefault();
            await applyBatchAndRender([Number(id)]);
            const restored = findReviewRowById(e.currentTarget || modalEl, id);
            if (restored) restored.focus();
            return;
        }
        if (k === 'c') {
            e.preventDefault();
            await copyReviewFinalText(id, { emptyToast: true });
        }
    }

    function onReviewTableSelectionChange(e) {
        if (e.target.classList.contains('tw-review-select-all')) {
            $$('.tw-review-select', e.currentTarget || modalEl).forEach(input => {
                input.checked = e.target.checked;
            });
        } else if (!e.target.classList.contains('tw-review-select')) {
            return;
        }
        const count = $$('.tw-review-select:checked', e.currentTarget || modalEl).length;
        updateReviewApplyStatus(`${count}개 선택됨`);
    }
