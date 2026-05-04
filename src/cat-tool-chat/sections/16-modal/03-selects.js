
    function populateSelects(el) {
        renderAllPromptSelects(el);
        renderAllModelSelects(el);
    }

    function renderAllPromptSelects(root = modalEl) {
        if (!root) return;
        $$('.tw-chat-prompt-select', root).forEach(selectEl => renderChatPromptSelect(selectEl));
    }

    function renderAllModelSelects(root = modalEl) {
        $$('.tw-model-select', root).forEach(selectEl => renderModelSelect(selectEl));
    }

    // v0.7.48: 채팅 드롭다운 변경 → 활성 ID 저장. 배치 동기화는 제거됨.
    function syncChatPromptSelects(promptId) {
        setActivePromptId(promptId);
        if (!modalEl) return;
        $$('.tw-chat-prompt-select', modalEl).forEach(selectEl => {
            selectEl.value = promptId;
        });
    }

    function syncModelSelects(model) {
        lsSet(LS_KEYS.MODEL, model);
        if (!modalEl) return;
        $$('.tw-model-select', modalEl).forEach(selectEl => {
            selectEl.value = model;
        });
    }

    function renderModelSelect(modelSelect) {
        if (!modelSelect) return;
        modelSelect.innerHTML = MODELS.map(m =>
            `<option value="${m}">${m}</option>`).join('');
        modelSelect.value = lsGet(LS_KEYS.MODEL, MODELS[0]);
        modelSelect.onchange = () => syncModelSelects(modelSelect.value);
    }

    function renderChatPromptSelect(selectEl) {
        if (!selectEl) return;
        const prompts = loadPrompts();
        const activeId = getActivePromptId();
        selectEl.innerHTML = prompts.map(p =>
            `<option value="${escapeHtml(String(p.id))}" ${p.id === activeId ? 'selected' : ''}>${escapeHtml(p.name)}</option>`
        ).join('');
        selectEl.onchange = () => syncChatPromptSelects(selectEl.value);
    }
