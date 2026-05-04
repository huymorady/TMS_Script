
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
