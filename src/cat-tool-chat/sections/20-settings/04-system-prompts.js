
        function refreshSystemPrompts() {
            const prompts = loadPrompts();
            const activeId = getActivePromptId();
            listEl.innerHTML = prompts.map(p => {
                const badgeHtml = p.id === activeId
                    ? '<span class="tw-prompt-badges"><span class="tw-prompt-badge tw-prompt-badge-chat" title="채팅 탭에서 활성">💬</span></span>'
                    : '';
                return `<div class="tw-settings-list-item ${p.id === currentEditingId ? 'active' : ''}"
                              data-id="${escapeHtml(String(p.id))}">
                          <span class="tw-prompt-list-name">${escapeHtml(p.name)}</span>
                          ${badgeHtml}
                        </div>`;
            }).join('');
            attachSystemPromptListHandlers(prompts);
            const p = prompts.find(x => x.id === currentEditingId) || prompts[0];
            currentEditingId = p.id;
            nameInput.value = p.name;
            contentTextarea.value = p.content;
        }

        function attachSystemPromptHandlers() {
            const closeBtn = $('.tw-btn-settings-close', overlay);
            const newBtn = $('.tw-btn-settings-new', overlay);
            const saveBtn = $('.tw-btn-settings-save', overlay);
            const deleteBtn = $('.tw-btn-settings-delete', overlay);

            if (closeBtn) closeBtn.addEventListener('click', onSettingsCloseClick);
            if (newBtn) newBtn.addEventListener('click', onSettingsNewPromptClick);
            if (saveBtn) saveBtn.addEventListener('click', onSettingsSavePromptClick);
            if (deleteBtn) deleteBtn.addEventListener('click', onSettingsDeletePromptClick);
        }

        function attachSystemPromptListHandlers(prompts) {
            $$('.tw-settings-list-item', listEl).forEach(item => {
                item.addEventListener('click', () => selectSystemPromptForEdit(item.dataset.id, prompts));
            });
        }

        function selectSystemPromptForEdit(id, prompts) {
            currentEditingId = id;
            const p = prompts.find(x => x.id === currentEditingId);
            if (!p) return;
            nameInput.value = p.name;
            contentTextarea.value = p.content;
            $$('.tw-settings-list-item', listEl).forEach(el => {
                el.classList.toggle('active', el.dataset.id === currentEditingId);
            });
        }

        function onSettingsCloseClick() {
            overlay.remove();
            renderAllPromptSelects(modalEl);
        }

        function onSettingsNewPromptClick() {
            const prompts = loadPrompts();
            const newId = `p_${Date.now()}`;
            prompts.push({ id: newId, name: '새 프롬프트', content: '' });
            savePrompts(prompts);
            currentEditingId = newId;
            refreshSystemPrompts();
            nameInput.focus();
        }

        function onSettingsSavePromptClick() {
            const name = nameInput.value.trim() || '이름 없음';
            const content = contentTextarea.value;
            const prompts = loadPrompts();
            const p = prompts.find(x => x.id === currentEditingId);
            if (p) {
                p.name = name;
                p.content = content;
                savePrompts(prompts);
                refreshSystemPrompts();
                toast('저장됨', 'success');
            }
        }

        async function onSettingsDeletePromptClick() {
            const prompts = loadPrompts();
            if (prompts.length <= 1) {
                toast('최소 1개의 프롬프트는 유지해야 합니다.', 'error');
                return;
            }

            // v0.7.48: 활성 프롬프트는 단일이므로 채팅 활성 여부만 점검
            const isActive = getActivePromptId() === currentEditingId;

            const targetName = nameInput.value || '(이름 없음)';
            let confirmMsg = `'${targetName}' 프롬프트를 삭제하시겠습니까?`;
            if (isActive) {
                confirmMsg = `⚠️ '${targetName}' 프롬프트는 현재 채팅 탭에서 활성입니다.\n` +
                    `삭제하면 첫 번째 프롬프트로 자동 전환됩니다.\n\n` +
                    `계속 삭제하시겠습니까?`;
            }

            const okDeletePrompt = await twConfirm({
                title: '프롬프트 삭제',
                message: confirmMsg,
                danger: true,
            });
            if (!okDeletePrompt) return;

            const filtered = prompts.filter(x => x.id !== currentEditingId);
            savePrompts(filtered);
            // 활성 ID가 삭제 대상이면 첫 번째 프롬프트로 폴백
            if (getActivePromptId() === currentEditingId) {
                setActivePromptId(filtered[0].id);
            }
            currentEditingId = filtered[0].id;
            refreshSystemPrompts();
            // 폴백된 활성 ID가 메인 모달의 드롭다운에도 반영되도록
            renderAllPromptSelects(modalEl);
            toast(isActive ? '삭제됨. 활성 프롬프트가 변경되었습니다.' : '삭제됨', 'success');
        }

        refreshSystemPrompts();
        attachSystemPromptHandlers();

        // ==== 세션 관리 탭 ====
