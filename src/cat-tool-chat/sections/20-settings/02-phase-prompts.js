        function refreshPhasePromptSlots() {
            if (!categoriesTab) return;
            const listEl = $('.tw-phase-prompts-list', categoriesTab);
            if (!listEl) return;
            const stored = loadBatchPhasePrompts();
            listEl.innerHTML = BATCH_PHASE_SLOT_KEYS.map(slot => {
                const label = BATCH_PHASE_SLOT_LABELS[slot] || slot;
                const isCustom = typeof stored[slot] === 'string';
                const content = isCustom ? stored[slot] : getBatchPhasePromptDefault(slot);
                const len = content.length;
                const statusCls = isCustom ? 'is-custom' : 'is-fallback';
                const statusText = isCustom ? '사용자 편집' : '기본값(폴백)';
                return `
                    <div class="tw-phase-prompt-item" data-slot="${slot}">
                        <div class="tw-phase-prompt-head">
                            <span>${escapeHtml(label)}</span>
                            <span class="tw-phase-prompt-key">[${slot}]</span>
                            <span class="tw-phase-prompt-status ${statusCls}">${statusText}</span>
                            <span class="tw-phase-prompt-len">${len}자</span>
                        </div>
                        <textarea class="tw-phase-prompt-content" data-slot="${slot}"
                            placeholder="이 Phase에 보낼 시스템 프롬프트 본문을 입력하세요. 비워두면 기존 시스템 프롬프트로 폴백합니다."
                        >${escapeHtml(content)}</textarea>
                        <div class="tw-phase-prompt-actions">
                            <button type="button" class="tw-btn tw-btn-ghost tw-btn-phase-prompt-preview" data-slot="${slot}">👁️ 미리보기</button>
                            <button type="button" class="tw-btn tw-btn-ghost tw-btn-phase-prompt-reset" data-slot="${slot}">↺ 기본값으로 복원</button>
                        </div>
                        <pre class="tw-phase-prompt-preview" data-slot="${slot}" hidden></pre>
                    </div>
                `;
            }).join('');
            $$('.tw-phase-prompt-content', listEl).forEach(ta => {
                let saveTimer = null;
                const commit = () => {
                    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
                    unregisterSettingsCommit(commit);
                    const slot = ta.dataset.slot;
                    if (!BATCH_PHASE_SLOT_KEYS.includes(slot)) return;
                    setBatchPhasePrompt(slot, ta.value);
                    const item = ta.closest('.tw-phase-prompt-item');
                    if (item) {
                        const lenEl = item.querySelector('.tw-phase-prompt-len');
                        if (lenEl) lenEl.textContent = `${ta.value.length}자`;
                        const statusEl = item.querySelector('.tw-phase-prompt-status');
                        if (statusEl) {
                            statusEl.classList.remove('is-fallback');
                            statusEl.classList.add('is-custom');
                            statusEl.textContent = '사용자 편집';
                        }
                    }
                };
                ta.addEventListener('input', () => {
                    if (saveTimer) clearTimeout(saveTimer);
                    registerSettingsCommit(commit);
                    saveTimer = setTimeout(() => {
                        saveTimer = null;
                        commit();
                    }, 400);
                });
                ta.addEventListener('blur', () => {
                    commit();
                });
            });
            // 미리보기 버튼 — 클릭 시 getWorkflowBasePrompt(phaseTag) 결과를 인라인 패널에 토글 표시.
            //   슬롯 본문이 비어 있으면 디폴트 시드 또는 chat 폴백이 적용된 실제 결과를 그대로 보여준다.
            const _slotToPhaseTag = {
                phase1: PHASE_TAGS.PHASE1,
                phase2: PHASE_TAGS.PHASE2,
                phase3: PHASE_TAGS.PHASE3,
            };
            $$('.tw-btn-phase-prompt-preview', listEl).forEach(btn => {
                btn.addEventListener('click', () => {
                    const slot = btn.dataset.slot;
                    if (!BATCH_PHASE_SLOT_KEYS.includes(slot)) return;
                    const item = btn.closest('.tw-phase-prompt-item');
                    const pre = item && item.querySelector('.tw-phase-prompt-preview');
                    if (!pre) return;
                    const isOpen = pre.classList.contains('is-open');
                    if (isOpen) {
                        pre.classList.remove('is-open');
                        pre.hidden = true;
                        btn.textContent = '👁️ 미리보기';
                        return;
                    }
                    let body = '';
                    let source = 'unknown';
                    try {
                        body = getWorkflowBasePrompt(_slotToPhaseTag[slot]) || '';
                        const stored = loadBatchPhasePrompts();
                        if (typeof stored[slot] === 'string' && stored[slot].trim()) source = '사용자 슬롯 + Frame';
                        else source = '디폴트 시드 + Frame';
                    } catch (err) {
                        body = `[미리보기 실패] ${err && err.message || err}`;
                        source = 'error';
                    }
                    const meta = `<span class="tw-phase-prompt-preview-meta">출처: ${escapeHtml(source)} · ${body.length}자</span>\n`;
                    pre.innerHTML = meta + escapeHtml(body);
                    pre.classList.add('is-open');
                    pre.hidden = false;
                    btn.textContent = '🙈 미리보기 닫기';
                });
            });
            $$('.tw-btn-phase-prompt-reset', listEl).forEach(btn => {
                btn.addEventListener('click', () => {
                    const slot = btn.dataset.slot;
                    if (!BATCH_PHASE_SLOT_KEYS.includes(slot)) return;
                    if (!confirm(`${BATCH_PHASE_SLOT_LABELS[slot]} 슬롯을 비우고 기본값(폴백)으로 되돌립니다. 진행할까요?`)) return;
                    resetBatchPhasePrompt(slot);
                    if (typeof logActivity === 'function') {
                        logActivity('config', `Phase 프롬프트 슬롯 [${slot}] 기본값 복원`);
                    }
                    toast(`${BATCH_PHASE_SLOT_LABELS[slot]} 슬롯을 기본값으로 되돌렸습니다.`, 'info');
                    refreshPhasePromptSlots();
                });
            });
        }
