        function refreshCategoryGuidelines() {
            if (!categoriesTab) return;
            const listEl = $('.tw-category-list', categoriesTab);
            if (!listEl) return;
            const map = loadCategoryGuidelines();
            const enabled = loadCategoryGuidelinesEnabled();
            const run = (typeof batchRun !== 'undefined' && batchRun) || null;
            const activeIdSet = new Set(Array.isArray(run?.activeCategoryIds) ? run.activeCategoryIds : []);
            activeIdSet.add(0); // 0번은 항상 활성 취급

            // ---- 상단 toolbar 상태 동기화 ----
            categoriesTab.classList.toggle('is-disabled', !enabled);
            const enableToggle = $('.tw-category-enable-toggle', categoriesTab);
            if (enableToggle && enableToggle.checked !== enabled) enableToggle.checked = enabled;
            const enableText = $('.tw-category-enable-text', categoriesTab);
            if (enableText) enableText.textContent = enabled ? '⚡ 카테고리 가이드라인 주입 활성' : '⚡ 카테고리 가이드라인 주입 비활성';
            const banner = $('.tw-category-disabled-banner', categoriesTab);
            if (banner) banner.style.display = enabled ? 'none' : '';

            const filledCount = CATEGORY_CATALOG.reduce((acc, cat) => {
                const c = (map[cat.id]?.content || '').trim();
                return acc + (c ? 1 : 0);
            }, 0);
            const filledChip = $('.tw-category-chip-filled', categoriesTab);
            if (filledChip) filledChip.textContent = `채워짐 ${filledCount}/${CATEGORY_CATALOG.length}`;
            const activeChip = $('.tw-category-chip-active', categoriesTab);
            if (activeChip) {
                const n = activeIdSet.size;
                activeChip.textContent = run?.runId ? `활성 ${n} (현재 run)` : `활성 ${n} (run 없음)`;
                activeChip.classList.toggle('tw-summary-chip-muted', !run?.runId);
            }

            // v0.7.47: 검색 박스 + 단일 확장 패널 상태 (탭 인스턴스에 보존)
            const searchEl = $('.tw-category-search', categoriesTab);
            const searchTerm = (searchEl && searchEl.value || '').trim().toLowerCase();
            if (typeof categoriesTab._expandedCategoryId === 'undefined') {
                categoriesTab._expandedCategoryId = null;
            }
            const expandedId = categoriesTab._expandedCategoryId;

            // ---- 카드 렌더 ----
            listEl.innerHTML = CATEGORY_CATALOG.map(cat => {
                const v = map[cat.id] || { name: cat.name, content: '' };
                const content = v.content || '';
                const filled = content.trim().length > 0;
                const isActive = activeIdSet.has(cat.id);
                const isExpanded = (expandedId === cat.id);
                const matchesSearch = !searchTerm || cat.name.toLowerCase().includes(searchTerm) || String(cat.id).includes(searchTerm);
                const cardCls = [
                    'tw-category-card',
                    isActive ? 'is-active' : '',
                    !filled ? 'is-empty' : '',
                    isExpanded ? 'is-expanded' : '',
                    matchesSearch ? '' : 'is-hidden',
                ].filter(Boolean).join(' ');
                const statusLabel = isActive ? '⚡ ACTIVE' : '— idle —';
                return `
                    <button type="button" class="${cardCls}" data-id="${cat.id}" title="${escapeHtml(cat.name)} — 클릭하여 본문 편집">
                        <div class="tw-card-head">
                            <span class="tw-card-id">[${cat.id}]</span>
                            <span class="tw-card-name">${escapeHtml(cat.name)}</span>
                        </div>
                        <div class="tw-card-meta">
                            <span class="tw-card-len">${content.length}자</span>
                            <span class="tw-card-status">${statusLabel}</span>
                        </div>
                    </button>
                `;
            }).join('');

            // ---- 단일 확장 패널 (있으면 카드 행 끝에 삽입) ----
            const expandPanel = (expandedId !== null && CATEGORY_ID_SET.has(expandedId))
                ? renderCategoryExpandPanel(expandedId, map)
                : null;
            if (expandPanel) {
                listEl.appendChild(expandPanel);
                positionCategoryExpandPanel(listEl);
            }

            const expandedPanel = $('.tw-category-expand', listEl);
            attachCategoryGuidelineHandlers({ listEl, expandedPanel, filledChip });

            // ---- 토큰 미터 갱신 ----
            refreshCategoryTokenMeter();
        }

        function attachCategoryGuidelineHandlers({ listEl, expandedPanel, filledChip }) {
            attachCategoryCardHandlers(listEl);
            attachCategoryExpandPanelHandlers(expandedPanel, listEl, filledChip);
            attachCategoryToolbarHandlers();
        }

        function attachCategoryToolbarHandlers() {
            if (!categoriesTab || categoriesTab._toolbarBound) return;
            const enableToggle = $('.tw-category-enable-toggle', categoriesTab);
            const searchEl = $('.tw-category-search', categoriesTab);

            categoriesTab._toolbarBound = true;
            if (enableToggle) {
                enableToggle.addEventListener('change', () => onCategoryEnableToggleChange(enableToggle));
            }
            if (searchEl) {
                searchEl.addEventListener('input', onCategorySearchInput);
            }
            // v0.7.47: 윈도우 리사이즈 시 확장 패널 위치 재계산 (반응형 열 수 변동 대응)
            window.addEventListener('resize', () => {
                if (categoriesTab._expandedCategoryId !== null) {
                    scheduleCategoryExpandPanelPosition();
                }
            });
        }

        function onCategoryEnableToggleChange(enableToggle) {
            const wanted = enableToggle.checked === true;
            const saved = saveCategoryGuidelinesEnabled(wanted);
            const persisted = loadCategoryGuidelinesEnabled();
            if (!saved || persisted !== wanted) {
                enableToggle.checked = persisted;
                if (typeof logActivity === 'function') {
                    logActivity('warn', '카테고리 가이드라인 토글 저장 재동기화', { wanted, persisted, saved });
                }
                toast('카테고리 가이드라인 설정 저장을 확인하지 못해 저장된 값으로 되돌렸습니다.', 'warn');
                refreshCategoryGuidelines();
                return;
            }
            if (typeof logActivity === 'function') {
                logActivity('config', `카테고리 가이드라인 주입 ${persisted ? '활성' : '비활성'}`);
            }
            toast(persisted ? '카테고리 가이드라인 주입을 활성화했습니다.' : '카테고리 가이드라인 주입을 비활성화했습니다. (Phase 2/3에 주입되지 않음)', 'info');
            refreshCategoryGuidelines();
        }

        function onCategorySearchInput() {
            refreshCategoryGuidelines();
        }

        function scheduleCategoryExpandPanelPosition() {
            const listEl = categoriesTab ? $('.tw-category-list', categoriesTab) : null;
            if (!listEl) return;
            if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => positionCategoryExpandPanel(listEl));
            } else {
                setTimeout(() => positionCategoryExpandPanel(listEl), 0);
            }
        }

        function attachCategoryCardHandlers(listEl) {
            $$('.tw-category-card', listEl).forEach(card => {
                card.addEventListener('click', () => onCategoryCardClick(card));
            });
        }

        function onCategoryCardClick(card) {
            if (!categoriesTab || categoriesTab._categoryExpandLock) return;
            categoriesTab._categoryExpandLock = true;
            try {
                const id = Number(card.dataset.id);
                if (!CATEGORY_ID_SET.has(id)) return;
                categoriesTab._expandedCategoryId = (categoriesTab._expandedCategoryId === id) ? null : id;
                refreshCategoryGuidelines();
            } finally {
                setTimeout(() => {
                    if (categoriesTab) categoriesTab._categoryExpandLock = false;
                }, 0);
            }
        }

        function attachCategoryExpandPanelHandlers(expandedPanel, listEl, filledChip) {
            if (!expandedPanel) return;
            const ta = $('.tw-category-content', expandedPanel);
            if (ta) {
                let saveTimer = null;
                const commit = () => {
                    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
                    unregisterSettingsCommit(commit);
                    commitCategoryGuidelineEdit(ta, expandedPanel, listEl, filledChip);
                };
                ta.addEventListener('input', () => {
                    if (saveTimer) clearTimeout(saveTimer);
                    registerSettingsCommit(commit);
                    saveTimer = setTimeout(() => {
                        saveTimer = null;
                        commit();
                    }, 400);
                });
                ta.addEventListener('blur', commit);
            }
            const closeBtn = $('.tw-btn-card-close', expandedPanel);
            if (closeBtn) closeBtn.addEventListener('click', onCategoryExpandCloseClick);
        }

        function commitCategoryGuidelineEdit(ta, expandedPanel, listEl, filledChip) {
            const id = Number(ta.dataset.id);
            if (!CATEGORY_ID_SET.has(id)) return;
            const cur = loadCategoryGuidelines();
            cur[id] = { name: getCategoryName(id), content: ta.value };
            saveCategoryGuidelines(cur);

            const card = $(`.tw-category-card[data-id="${id}"]`, listEl);
            if (card) {
                const lenEl = card.querySelector('.tw-card-len');
                if (lenEl) lenEl.textContent = `${ta.value.length}자`;
                const filled = (ta.value || '').trim().length > 0;
                card.classList.toggle('is-empty', !filled);
            }
            const lenInfo = $('.tw-expand-len', expandedPanel);
            if (lenInfo) lenInfo.textContent = `${ta.value.length}자`;

            const fillNow = CATEGORY_CATALOG.reduce((a, c) => a + ((loadCategoryGuidelines()[c.id]?.content || '').trim() ? 1 : 0), 0);
            if (filledChip) filledChip.textContent = `채워짐 ${fillNow}/${CATEGORY_CATALOG.length}`;
            refreshCategoryTokenMeter();
        }

        function onCategoryExpandCloseClick(ev) {
            ev.stopPropagation();
            if (!categoriesTab) return;
            categoriesTab._expandedCategoryId = null;
            refreshCategoryGuidelines();
        }

        // v0.7.47: 카테고리 확장 편집 패널 DOM 생성.
        function renderCategoryExpandPanel(id, map) {
            const v = map[id] || { name: getCategoryName(id), content: '' };
            const content = v.content || '';
            const wrap = document.createElement('div');
            wrap.className = 'tw-category-expand';
            wrap.dataset.id = String(id);
            wrap.innerHTML = `
                <div class="tw-expand-head">
                    <span class="tw-expand-title">[${id}] ${escapeHtml(getCategoryName(id))}</span>
                    <span class="tw-expand-len">${content.length}자</span>
                    <button type="button" class="tw-btn-card-close" title="편집 패널 닫기">× 닫기</button>
                </div>
                <textarea class="tw-category-content" data-id="${id}"
                    placeholder="이 카테고리의 세부 가이드라인을 입력하세요. 비워 두면 주입되지 않습니다.">${escapeHtml(content)}</textarea>
            `;
            return wrap;
        }

        // v0.7.47: 확장 패널을 클릭한 카드와 같은 행의 마지막 카드 뒤로 옮긴다.
        //   같은 offsetTop 클러스터로 행을 식별 → 다음 카드 앞에 삽입.
        function positionCategoryExpandPanel(listEl) {
            if (!listEl) return;
            const panel = listEl.querySelector('.tw-category-expand');
            if (!panel) return;
            const expandedId = panel.dataset.id;
            const cards = Array.from(listEl.querySelectorAll('.tw-category-card:not(.is-hidden)'));
            const expandedCard = cards.find(c => c.dataset.id === expandedId);
            if (!expandedCard) return;
            const rowTop = expandedCard.offsetTop;
            let lastInRow = expandedCard;
            for (const c of cards) {
                if (c.offsetTop === rowTop) lastInRow = c;
            }
            if (lastInRow.nextSibling !== panel) {
                listEl.insertBefore(panel, lastInRow.nextSibling);
            }
        }

        // v0.7.47: Phase별 다음 호출 글자수 추정 (Frame + 슬롯 본문 + 활성 카테고리 가이드라인).
        //   카테고리 본문 변경 시 input 핸들러가 즉시 갱신.
        function refreshCategoryTokenMeter() {
            if (!categoriesTab) return;
            const meter = $('.tw-category-token-meter', categoriesTab);
            if (!meter) return;
            const run = (typeof batchRun !== 'undefined' && batchRun) || null;
            const activeIds = (Array.isArray(run?.activeCategoryIds) && run.activeCategoryIds.length)
                ? run.activeCategoryIds
                : [0];
            const cells = $$('.tw-token-meter-cell', meter);
            cells.forEach(cell => {
                const phaseTag = cell.dataset.phase;
                let total = 0;
                try {
                    const base = getWorkflowBasePrompt(phaseTag) || '';
                    total = base.length;
                    if (phaseTag === '3' || phaseTag === '4+5') {
                        const block = buildActiveCategoryGuidelinesBlock(activeIds, { checklistOnly: phaseTag === '4+5' });
                        if (block) total += block.length + 5; // '\n\n---\n' 정도 여유
                    }
                } catch (err) {
                    total = 0;
                }
                const valEl = cell.querySelector('.tw-token-meter-val');
                if (valEl) valEl.textContent = total > 0 ? total.toLocaleString() : '–';
                cell.classList.toggle('is-warn', total > 30000 && total <= 60000);
                cell.classList.toggle('is-danger', total > 60000);
            });
        }

        // ==== 시스템 프롬프트 탭 ====
        // v0.7.48: 채팅·배치 동기화 잠금 토글 제거 (배치 경로는 Phase 슬롯 사용).

        // 편집 진입 시 기본으로 보여줄 프롬프트: 활성 프롬프트 기준
        let currentEditingId = getActivePromptId();

        const listEl = $('.tw-settings-list', overlay);
        const nameInput = $('.tw-prompt-name', overlay);
        const contentTextarea = $('.tw-prompt-content', overlay);
