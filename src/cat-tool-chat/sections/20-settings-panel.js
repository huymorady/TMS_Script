
    // ========================================================================
    // §20 시스템 프롬프트 설정 패널
    // ========================================================================
    function showSettingsPanel() {
        if ($('.tw-settings-overlay', modalEl)) return;

        const overlay = document.createElement('div');
        overlay.className = 'tw-settings-overlay';
        overlay.innerHTML = `
<div class="tw-settings-panel">
    <div class="tw-settings-header">
        <span class="tw-settings-header-title">⚙️ 설정</span>
        <div class="tw-settings-tabs">
            <button class="tw-settings-tab active" data-tab="prompts">📝 시스템 프롬프트</button>
            <button class="tw-settings-tab" data-tab="categories">🎨 카테고리 가이드라인</button>
            <button class="tw-settings-tab" data-tab="sessions">🧰 워크스페이스</button>
        </div>
        <button class="tw-btn tw-btn-ghost tw-btn-settings-close">닫기</button>
    </div>
    <div class="tw-settings-content tw-settings-tab-prompts">
        <div class="tw-settings-prompt-body">
            <div class="tw-settings-list"></div>
            <div class="tw-settings-editor">
                <div class="tw-prompt-header-row">
                    <input type="text" class="tw-prompt-name" placeholder="프롬프트 이름">
                    <button class="tw-btn tw-btn-ghost tw-btn-settings-new">+ 새 프롬프트</button>
                </div>
                <textarea class="tw-prompt-content" placeholder="시스템 프롬프트 내용을 입력하세요 (예: v3.1 프롬프트)"></textarea>
                <div class="tw-settings-buttons">
                    <button class="tw-btn tw-btn-ghost tw-btn-settings-delete">🗑️ 삭제</button>
                    <button class="tw-btn tw-btn-primary tw-btn-settings-save" style="margin-left:auto">💾 저장</button>
                </div>
            </div>
        </div>
    </div>
    <div class="tw-settings-content tw-settings-tab-categories" style="display:none; flex-direction:column; gap:10px; overflow-y:auto; min-height:0; padding-right:6px;">
        <!-- v0.7.43: Phase 프롬프트 슬롯 (3개). 비어 있으면 기존 chat 프롬프트로 폴백. -->
        <div class="tw-phase-prompts-section">
            <div class="tw-stat-title">📝 Phase 프롬프트 (3 슬롯)</div>
            <div class="tw-stat-hint" style="margin-bottom:6px;">
                💡 각 Phase에 보낼 시스템 프롬프트 본문입니다. 슬롯이 비어 있으면 기존 시스템 프롬프트 탭의 활성 프롬프트로 폴백합니다.<br>
                내부 데이터 키: <code>phase12 / phase3 / phase45</code> (run 데이터와 호환).
            </div>
            <div class="tw-phase-prompts-list"></div>
        </div>
        <div class="tw-phase-prompts-divider"></div>
        <div class="tw-stat-title">🏷️ 카테고리 가이드라인 (22 슬롯)</div>
        <div class="tw-category-toolbar">
            <label class="tw-category-master-toggle" title="끄면 Phase 2/3 프롬프트에 카테고리 가이드라인 블록이 주입되지 않습니다.">
                <input type="checkbox" class="tw-category-enable-toggle" checked>
                <span class="tw-category-enable-text">⚡ 카테고리 가이드라인 주입 활성</span>
            </label>
            <div class="tw-category-stats">
                <span class="tw-summary-chip tw-summary-chip-info tw-category-chip-filled">채워짐 0/22</span>
                <span class="tw-summary-chip tw-summary-chip-ok tw-category-chip-active">활성 0</span>
            </div>
            <div class="tw-category-actions">
                <input type="search" class="tw-category-search" placeholder="🔍 카테고리 이름 검색…" />
            </div>
        </div>
        <!-- v0.7.47: Phase별 토큰/글자수 라이브 미터 (현재 활성 카테고리 + 슬롯 본문 + Frame 합산 추정치) -->
        <div class="tw-category-token-meter">
            <span class="tw-token-meter-label">📊 다음 호출 추정치 (자):</span>
            <span class="tw-token-meter-cell" data-phase="1+2">P1 <b class="tw-token-meter-val">–</b></span>
            <span class="tw-token-meter-cell" data-phase="3">P2 <b class="tw-token-meter-val">–</b></span>
            <span class="tw-token-meter-cell" data-phase="4+5">P3 <b class="tw-token-meter-val">–</b></span>
        </div>
        <div class="tw-stat-hint tw-category-disabled-banner" style="display:none;">
            ⚠ 카테고리 가이드라인 주입이 <b>꺼져 있습니다</b>. Phase 2/3 프롬프트에 본문이 추가되지 않습니다.
        </div>
        <div class="tw-stat-hint" style="margin-bottom:4px;">
            💡 Phase 1 분석에서 활성으로 분류된 카테고리는 <b>컬러 테두리</b>로 표시됩니다. 카드를 클릭하면 본문 편집 패널이 열립니다.<br>
            카테고리 0(공통)은 항상 활성으로 취급됩니다.
        </div>
        <div class="tw-category-list"></div>
    </div>
    <div class="tw-settings-content tw-settings-tab-sessions" style="display:none; flex-direction:column; gap:16px; overflow-y:auto; min-height:0; padding-right:6px;">
        <div class="tw-session-stats">
            <div class="tw-stat-title">📊 저장 현황</div>
            <div class="tw-stat-body"></div>
        </div>
        <div class="tw-session-actions">
            <div class="tw-stat-title">🧹 채팅 세션 관리</div>
            <div class="tw-session-buttons">
                <button class="tw-btn tw-btn-ghost tw-btn-session-prune">
                    🗓️ ${SESSION_TTL_DAYS}일 이상 된 세션 정리
                </button>
                <button class="tw-btn tw-btn-danger tw-btn-session-clear-all">
                    ⚠️ 모든 세션 삭제
                </button>
            </div>
            <div class="tw-stat-hint">💡 세션만 영향받고 시스템 프롬프트는 보존됩니다.</div>
        </div>
        <div class="tw-session-actions tw-ws-runs-section">
            <div class="tw-ws-section-head">
                <div class="tw-stat-title">🧪 Batch Run 관리</div>
                <div class="tw-ws-section-head-actions">
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-runs-prune" title="최근 10개를 제외하고 30일 초과된 완료 run을 정리 (활성/실행중 run은 보호)">🧹 오래된 run 정리</button>
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-runs-refresh" title="목록 갱신">🔄</button>
                </div>
            </div>
            <div class="tw-ws-runs-body"></div>
            <div class="tw-stat-hint">💡 활성 run은 좌측에 초록 줄로 표시됩니다. 정리 시 짝 override + 고아 importedFromRunId가 함께 정리됩니다.</div>
        </div>
        <div class="tw-session-actions tw-ws-overrides-section">
            <div class="tw-ws-section-head">
                <div class="tw-stat-title">✂ Override 관리</div>
                <div class="tw-ws-section-head-actions">
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-overrides-prune" title="고아 override (run이 없는 항목) 일괄 삭제">🧹 고아 override 정리</button>
                </div>
            </div>
            <div class="tw-ws-overrides-body"></div>
            <div class="tw-stat-hint">💡 override는 사용자가 review 패널에서 직접 수정한 최종 후보입니다. run이 삭제되면 자동 정리되지 않습니다.</div>
        </div>
        <div class="tw-session-actions tw-ws-slots-section">
            <div class="tw-ws-section-head">
                <div class="tw-stat-title">💾 IDB 자동 백업 슬롯</div>
                <div class="tw-ws-section-head-actions">
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-slots-snapshot" title="지금 즉시 IDB에 백업 1회 강제 저장">📸 지금 백업</button>
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-slots-refresh" title="목록 갱신">🔄</button>
                </div>
            </div>
            <div class="tw-ws-slots-body"></div>
            <div class="tw-stat-hint">💡 ${BACKUP_SLOT_COUNT}칸 ring buffer. override ${OVERRIDE_BACKUP_THRESHOLD}회마다 / phase45 완료 시 자동 저장됩니다.</div>
        </div>
        <div class="tw-session-actions">
            <div class="tw-stat-title">📦 백업 · 복원</div>
            <div class="tw-ws-export-matrix" data-role="export-matrix">
                <label><input type="checkbox" data-export-key="sessions" checked> 💬 세션 <span class="tw-ws-matrix-count" data-count="sessions"></span></label>
                <label><input type="checkbox" data-export-key="prompts"> 📝 프롬프트 (제목만) <span class="tw-ws-matrix-count" data-count="prompts"></span></label>
                <label title="프롬프트 본문까지 원본 포함. 공유/다른 기기로 이동 시 노출 주의."><input type="checkbox" data-export-key="promptContent"> ⚠ 프롬프트 본문 포함 (raw)</label>
                <label><input type="checkbox" data-export-key="categoryGuidelines"> 🎨 카테고리 가이드라인 <span class="tw-ws-matrix-count" data-count="categoryGuidelines"></span></label>
                <label><input type="checkbox" data-export-key="batchRuns"> 🧪 Batch Run <span class="tw-ws-matrix-count" data-count="batchRuns"></span></label>
                <label><input type="checkbox" data-export-key="overrides"> ✂ Override <span class="tw-ws-matrix-count" data-count="overrides"></span></label>
                <label title="batch run의 무거운 raw segment 제외 (권장)"><input type="checkbox" data-export-key="stripRaw" checked> raw segment 제외</label>
            </div>
            <div class="tw-session-buttons">
                <button class="tw-btn tw-btn-primary tw-btn-export-selected" title="위에서 체크된 항목만 한 파일로 백업">📤 선택 항목 백업</button>
                <button class="tw-btn tw-btn-ghost tw-btn-export-preset" data-preset="sessions">세션만</button>
                <button class="tw-btn tw-btn-ghost tw-btn-export-preset" data-preset="sessions+prompts">세션+프롬프트</button>
                <button class="tw-btn tw-btn-ghost tw-btn-export-preset" data-preset="workspace">워크스페이스 전체</button>
                <button class="tw-btn tw-btn-ghost tw-btn-session-import">📥 JSON에서 복원</button>
            </div>
            <div class="tw-stat-hint">💡 프리셋 버튼은 체크박스를 자동으로 맞추기만 하므로 다시 한 번 [📤 선택 항목 백업]을 눌러 다운로드하세요. 복원은 항목별 신규/덮어쓸/동일 카운트를 미리 보여줍니다.</div>
            <input type="file" class="tw-session-import-file" accept=".json,application/json" style="display:none">
        </div>
        <div class="tw-session-actions tw-ws-activity-section">
            <div class="tw-ws-section-head">
                <div class="tw-stat-title">📜 Activity / 감사 로그</div>
                <div class="tw-ws-section-head-actions">
                    <span class="tw-ws-log-controls" data-role="log-level-controls">
                        <span style="color:#777;font-size:11px;margin-right:4px">콘솔:</span>
                        <button type="button" class="tw-ws-log-btn tw-btn-ws-log-level" data-level="silent">silent</button>
                        <button type="button" class="tw-ws-log-btn tw-btn-ws-log-level" data-level="error">error</button>
                        <button type="button" class="tw-ws-log-btn tw-btn-ws-log-level" data-level="warn">warn</button>
                        <button type="button" class="tw-ws-log-btn tw-btn-ws-log-level" data-level="info">info</button>
                        <button type="button" class="tw-ws-log-btn tw-btn-ws-log-level" data-level="verbose">verbose</button>
                    </span>
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-activity-refresh" title="갱신">🔄</button>
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-activity-clear" title="감사 로그 비우기">🗑 비우기</button>
                </div>
            </div>
            <div class="tw-ws-activity-body"></div>
            <div class="tw-stat-hint">💡 최근 ${ACTIVITY_RING_CAP}건의 워크스페이스 변경 이력 (백업·복원·정리·초기화). 콘솔 로그 레벨은 즉시 적용됩니다.</div>
        </div>
        <div class="tw-session-actions tw-ws-danger-section">
            <div class="tw-ws-section-head">
                <div class="tw-stat-title">🚨 위험 영역</div>
            </div>
            <div class="tw-ws-danger-buttons">
                <button class="tw-btn tw-btn-danger-zone tw-btn-ws-danger-reset" title="LS의 워크스페이스 키 전체 초기화 (사전 백업 자동)">🚨 워크스페이스 초기화</button>
                <button class="tw-btn tw-btn-danger-zone tw-btn-ws-danger-reset-full" title="시스템 프롬프트까지 포함해서 전체 초기화 (사전 백업 자동)">🚨 전체 초기화 (프롬프트 포함)</button>
            </div>
            <div class="tw-stat-hint">💡 초기화 직전에 IDB 슬롯에 자동 백업이 1회 저장됩니다. 백업 슬롯 카드의 [♻ 복원] 으로 되돌릴 수 있습니다.</div>
        </div>
        <div class="tw-session-info">
            <div class="tw-stat-title">ℹ️ 자동 정리 정책</div>
            <div class="tw-session-info-body">
                • 마지막 대화로부터 <strong>${SESSION_TTL_DAYS}일</strong> 이상 지난 세션은 모달 열 때 자동 삭제됩니다.<br>
                • 자동 정리는 <strong>세션에만 적용</strong>되며 시스템 프롬프트는 영향받지 않습니다.<br>
                • 데이터는 브라우저 localStorage에 저장됩니다 (쿠키 사용 안 함).
            </div>
        </div>
    </div>
</div>`;
        modalEl.appendChild(overlay);

        // ==== 탭 전환 ====
        const tabButtons = $$('.tw-settings-tab', overlay);
        const promptsTab = $('.tw-settings-tab-prompts', overlay);
        const categoriesTab = $('.tw-settings-tab-categories', overlay);
        const sessionsTab = $('.tw-settings-tab-sessions', overlay);
        tabButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                tabButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const tab = btn.dataset.tab;
                promptsTab.style.display = tab === 'prompts' ? 'flex' : 'none';
                if (categoriesTab) categoriesTab.style.display = tab === 'categories' ? 'flex' : 'none';
                sessionsTab.style.display = tab === 'sessions' ? 'flex' : 'none';
                if (tab === 'sessions') {
                    if (typeof refreshWorkspaceUi === 'function') refreshWorkspaceUi();
                    else refreshSessionStats();
                }
                if (tab === 'categories' && typeof refreshCategoryGuidelines === 'function') {
                    refreshCategoryGuidelines();
                }
                if (tab === 'categories' && typeof refreshPhasePromptSlots === 'function') {
                    refreshPhasePromptSlots();
                }
            });
        });

        // v0.7.38 (#D12): 카테고리 가이드라인 탭 렌더 + 저장.
        //   22개 슬롯을 collapsible <details>로 그려 페이지 길이를 통제.
        //   textarea blur 또는 입력 디바운스 시 LS 저장. 0번은 항상 펼친 상태.
        // v0.7.40: 상단 toolbar (전역 활성 토글 + 통계 chip + 모두 펼치기/접기 + 비어있는 슬롯 숨기기) +
        //   슬롯 summary에 글자 수 / ⚡활성 chip / 미리보기 추가 + 활성 슬롯 좌측 보더 강조.
        // v0.7.43: Phase 프롬프트 슬롯 (3개) 렌더 + 편집/저장/기본값 복원.
        //   같은 categoriesTab 안 상단 섹션에 배치.
        function refreshPhasePromptSlots() {
            if (!categoriesTab) return;
            const listEl = $('.tw-phase-prompts-list', categoriesTab);
            if (!listEl) return;
            const stored = loadBatchPhasePrompts();
            listEl.innerHTML = BATCH_PHASE_SLOT_KEYS.map(slot => {
                const label = BATCH_PHASE_SLOT_LABELS[slot] || slot;
                const isCustom = typeof stored[slot] === 'string';
                const content = isCustom ? stored[slot] : (BATCH_PHASE_PROMPT_DEFAULTS[slot] || '');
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
            // v0.7.45: 미리보기 버튼 — 클릭 시 getWorkflowBasePrompt(phaseTag) 결과를 인라인 패널에 토글 표시.
            //   슬롯 본문이 비어 있으면 디폴트 시드 또는 chat 폴백이 적용된 실제 결과를 그대로 보여준다.
            const _slotToPhaseTag = { phase12: '1+2', phase3: '3', phase45: '4+5' };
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

            // ---- 카드 클릭 핸들러 (확장 토글) ----
            $$('.tw-category-card', listEl).forEach(card => {
                card.addEventListener('click', () => {
                    const id = Number(card.dataset.id);
                    if (!CATEGORY_ID_SET.has(id)) return;
                    categoriesTab._expandedCategoryId = (categoriesTab._expandedCategoryId === id) ? null : id;
                    refreshCategoryGuidelines();
                });
            });

            // ---- 확장 패널 텍스트에어리어/닫기 핸들러 ----
            const expandedPanel = $('.tw-category-expand', listEl);
            if (expandedPanel) {
                const ta = $('.tw-category-content', expandedPanel);
                if (ta) {
                    let saveTimer = null;
                    const commit = () => {
                        if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
                        unregisterSettingsCommit(commit);
                        const id = Number(ta.dataset.id);
                        if (!CATEGORY_ID_SET.has(id)) return;
                        const cur = loadCategoryGuidelines();
                        cur[id] = { name: getCategoryName(id), content: ta.value };
                        saveCategoryGuidelines(cur);
                        // 카드 메타 갱신 (재렌더 없이)
                        const card = $(`.tw-category-card[data-id="${id}"]`, listEl);
                        if (card) {
                            const lenEl = card.querySelector('.tw-card-len');
                            if (lenEl) lenEl.textContent = `${ta.value.length}자`;
                            const filled = (ta.value || '').trim().length > 0;
                            card.classList.toggle('is-empty', !filled);
                        }
                        const lenInfo = $('.tw-expand-len', expandedPanel);
                        if (lenInfo) lenInfo.textContent = `${ta.value.length}자`;
                        // 채워짐 chip + 토큰 미터 갱신
                        const fillNow = CATEGORY_CATALOG.reduce((a, c) => a + ((loadCategoryGuidelines()[c.id]?.content || '').trim() ? 1 : 0), 0);
                        if (filledChip) filledChip.textContent = `채워짐 ${fillNow}/${CATEGORY_CATALOG.length}`;
                        refreshCategoryTokenMeter();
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
                }
                const closeBtn = $('.tw-btn-card-close', expandedPanel);
                if (closeBtn) closeBtn.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    categoriesTab._expandedCategoryId = null;
                    refreshCategoryGuidelines();
                });
            }

            // ---- 토큰 미터 갱신 ----
            refreshCategoryTokenMeter();

            // ---- toolbar 핸들러 (한 번만 바인딩) ----
            if (!categoriesTab._toolbarBound) {
                categoriesTab._toolbarBound = true;
                if (enableToggle) {
                    enableToggle.addEventListener('change', () => {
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
                    });
                }
                if (searchEl) {
                    searchEl.addEventListener('input', () => refreshCategoryGuidelines());
                }
                // v0.7.47: 윈도우 리사이즈 시 확장 패널 위치 재계산 (반응형 열 수 변동 대응)
                window.addEventListener('resize', () => {
                    if (categoriesTab._expandedCategoryId !== null) {
                        positionCategoryExpandPanel($('.tw-category-list', categoriesTab));
                    }
                });
            }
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

        function refresh() {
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
            $$('.tw-settings-list-item', listEl).forEach(item => {
                item.addEventListener('click', () => {
                    currentEditingId = item.dataset.id;
                    const p = prompts.find(x => x.id === currentEditingId);
                    nameInput.value = p.name;
                    contentTextarea.value = p.content;
                    $$('.tw-settings-list-item', listEl).forEach(el => el.classList.remove('active'));
                    item.classList.add('active');
                });
            });
            const p = prompts.find(x => x.id === currentEditingId) || prompts[0];
            currentEditingId = p.id;
            nameInput.value = p.name;
            contentTextarea.value = p.content;
        }
        refresh();

        $('.tw-btn-settings-close', overlay).addEventListener('click', () => {
            overlay.remove();
            renderAllPromptSelects(modalEl);
        });

        $('.tw-btn-settings-new', overlay).addEventListener('click', () => {
            const prompts = loadPrompts();
            const newId = `p_${Date.now()}`;
            prompts.push({ id: newId, name: '새 프롬프트', content: '' });
            savePrompts(prompts);
            currentEditingId = newId;
            refresh();
            nameInput.focus();
        });

        $('.tw-btn-settings-save', overlay).addEventListener('click', () => {
            const name = nameInput.value.trim() || '이름 없음';
            const content = contentTextarea.value;
            const prompts = loadPrompts();
            const p = prompts.find(x => x.id === currentEditingId);
            if (p) {
                p.name = name;
                p.content = content;
                savePrompts(prompts);
                refresh();
                toast('저장됨', 'success');
            }
        });

        $('.tw-btn-settings-delete', overlay).addEventListener('click', async () => {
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
            refresh();
            // 폴백된 활성 ID가 메인 모달의 드롭다운에도 반영되도록
            renderAllPromptSelects(modalEl);
            toast(isActive ? '삭제됨. 활성 프롬프트가 변경되었습니다.' : '삭제됨', 'success');
        });

        // ==== 세션 관리 탭 ====
        function refreshSessionStats() {
            const ws = getWorkspaceStats();
            const sStats = getSessionStats(); // 가장 오래된 세션 정보용
            const statBody = $('.tw-stat-body', overlay);
            // LS quota 추정 (브라우저별 5~10MB. 5MB 기준 게이지 표시)
            const lsQuotaBytes = 5 * 1024 * 1024;
            const pct = Math.min(100, Math.round((ws.lsBytes / lsQuotaBytes) * 100));
            const overrideCell = ws.orphanOverrideEntryCount > 0
                ? `${ws.overrideCount}개 <span class="tw-ws-warn-badge" title="${ws.orphanOverrideRunCount}개 run의 ${ws.orphanOverrideEntryCount}개 override가 고아">⚠ orphan ${ws.orphanOverrideEntryCount}</span>`
                : `${ws.overrideCount}개`;
            statBody.innerHTML = `
                <div class="tw-stat-row"><span class="tw-stat-label">💬 채팅 세션</span><span class="tw-stat-value">${ws.sessionCount}개</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">📝 시스템 프롬프트</span><span class="tw-stat-value">${ws.promptCount}개</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">🧪 Batch Run</span><span class="tw-stat-value">${ws.runCount}개</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">✂ Override</span><span class="tw-stat-value">${overrideCell}</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">가장 오래된 세션</span><span class="tw-stat-value">${sStats.oldestDays}일 전</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">로컬스토리지 사용량</span><span class="tw-stat-value">${ws.lsKb} KB <span style="color:#666">(~${pct}% / 5MB)</span></span></div>
                <div class="tw-ws-quota-bar"><div class="tw-ws-quota-bar-fill" style="width:${pct}%"></div></div>
            `;
        }

        // v0.7.9: Batch Run 표 렌더
        function refreshRunsTable() {
            const body = $('.tw-ws-runs-body', overlay);
            if (!body) return;
            const runs = (() => { try { return loadBatchRuns(); } catch { return {}; } })();
            const overrides = (() => { try { return loadReviewOverrides(); } catch { return {}; } })();
            const activeId = getActiveBatchRunId();
            const ids = Object.keys(runs).sort((a, b) => {
                const ta = String(runs[a]?.updatedAt || runs[a]?.createdAt || '');
                const tb = String(runs[b]?.updatedAt || runs[b]?.createdAt || '');
                return tb.localeCompare(ta);
            });
            if (!ids.length) {
                body.innerHTML = `<div class="tw-ws-empty">배치 run이 없습니다.</div>`;
                return;
            }
            const rows = ids.map(id => {
                const r = runs[id] || {};
                const isActive = id === activeId;
                const created = String(r.createdAt || '').slice(0, 19).replace('T', ' ');
                const status = escapeHtml(String(r.status || '?'));
                const segCount = Array.isArray(r.segments) ? r.segments.length : (r.phase45?.parsed?.length || r.phase3?.parsed?.length || 0);
                const ovCount = overrides[id] ? Object.keys(overrides[id]).length : 0;
                const sessCount = (() => { try { return findSessionsForRun(id).length; } catch { return 0; } })();
                const sizeKb = (() => {
                    try { return (new Blob([JSON.stringify(r)]).size / 1024).toFixed(1); } catch { return '?'; }
                })();
                const labelHtml = r.label ? `<div style="color:#aaa;font-size:11px">${escapeHtml(String(r.label))}</div>` : '';
                return `
                <tr class="${isActive ? 'tw-ws-row-active' : ''}" data-run-id="${escapeHtml(id)}">
                    <td><div style="font-family:monospace;font-size:11px">${escapeHtml(id)}</div>${labelHtml}</td>
                    <td>${escapeHtml(created)}</td>
                    <td>${status}</td>
                    <td style="text-align:right">${segCount}</td>
                    <td style="text-align:right">${ovCount}</td>
                    <td style="text-align:right">${sizeKb} KB</td>
                    <td>
                        <div class="tw-ws-actions">
                            ${isActive ? '<button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-run-activate is-active" data-run-id="' + escapeHtml(id) + '" disabled title="이미 활성 run">✓ 활성</button>' : '<button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-run-activate" data-run-id="' + escapeHtml(id) + '">🔁 활성</button>'}
                            <button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-run-sessions" data-run-id="${escapeHtml(id)}" data-session-count="${sessCount}" title="이 run으로 만든 채팅 세션 보기" ${sessCount === 0 ? 'disabled' : ''}>💬 ${sessCount}</button>
                            <button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-run-export" data-run-id="${escapeHtml(id)}" title="이 run 1개만 export">📤</button>
                            <button type="button" class="tw-btn tw-btn-danger tw-btn-ws-run-delete" data-run-id="${escapeHtml(id)}">🗑</button>
                        </div>
                    </td>
                </tr>`;
            }).join('');
            body.innerHTML = `
            <table class="tw-ws-table">
                <thead><tr>
                    <th>Run ID</th><th>생성</th><th>상태</th><th style="text-align:right">행</th>
                    <th style="text-align:right">override</th><th style="text-align:right">크기</th><th>액션</th>
                </tr></thead>
                <tbody>${rows}</tbody>
            </table>`;
        }

        // v0.7.9: Override 표 렌더 (run별)
        function refreshOverridesTable() {
            const body = $('.tw-ws-overrides-body', overlay);
            if (!body) return;
            const overrides = (() => { try { return loadReviewOverrides(); } catch { return {}; } })();
            const runs = (() => { try { return loadBatchRuns(); } catch { return {}; } })();
            const ids = Object.keys(overrides);
            if (!ids.length) {
                body.innerHTML = `<div class="tw-ws-empty">override가 없습니다.</div>`;
                return;
            }
            const rows = ids.sort().map(id => {
                const bucket = overrides[id] || {};
                const n = Object.keys(bucket).length;
                const orphan = !runs[id];
                return `
                <tr class="${orphan ? 'tw-ws-row-orphan' : ''}" data-run-id="${escapeHtml(id)}">
                    <td><div style="font-family:monospace;font-size:11px">${escapeHtml(id)}</div></td>
                    <td style="text-align:right">${n}개</td>
                    <td>${orphan ? '<span class="tw-ws-warn-badge">고아 (run 없음)</span>' : '<span style="color:#4ade80;font-size:11px">✓ run 존재</span>'}</td>
                    <td>
                        <div class="tw-ws-actions">
                            <button type="button" class="tw-btn tw-btn-danger tw-btn-ws-override-clear" data-run-id="${escapeHtml(id)}" title="이 run의 override 전부 삭제">🗑 비우기</button>
                        </div>
                    </td>
                </tr>`;
            }).join('');
            body.innerHTML = `
            <table class="tw-ws-table">
                <thead><tr><th>Run ID</th><th style="text-align:right">개수</th><th>상태</th><th>액션</th></tr></thead>
                <tbody>${rows}</tbody>
            </table>`;
        }

        // v0.7.9: IDB 자동 백업 슬롯 표 렌더
        async function refreshSlotsTable() {
            const body = $('.tw-ws-slots-body', overlay);
            if (!body) return;
            body.innerHTML = `<div class="tw-ws-empty">로딩 중…</div>`;
            let all = [];
            try { all = await readAllBackupSlots(); } catch (e) {
                body.innerHTML = `<div class="tw-ws-empty">IDB 접근 실패: ${escapeHtml(String(e?.message || e))}</div>`;
                return;
            }
            if (!all.length) {
                body.innerHTML = `<div class="tw-ws-empty">자동 백업 슬롯이 비어 있습니다.</div>`;
                return;
            }
            all.sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
            const rows = all.map(snap => {
                const slot = snap.slot ?? '?';
                const savedAt = String(snap.savedAt || '').slice(0, 19).replace('T', ' ');
                const trigger = escapeHtml(String(snap.trigger || '?'));
                const sCount = snap.sessions ? Object.keys(snap.sessions).length : 0;
                const oCount = snap.overrides ? Object.values(snap.overrides).reduce((s, b) => s + Object.keys(b || {}).length, 0) : 0;
                const rCount = snap.runs ? Object.keys(snap.runs).length : 0;
                const sizeKb = (() => {
                    try { return (new Blob([JSON.stringify(snap)]).size / 1024).toFixed(1); } catch { return '?'; }
                })();
                return `
                <tr data-slot="${slot}">
                    <td>#${slot}</td>
                    <td>${escapeHtml(savedAt) || '-'}</td>
                    <td>${trigger}</td>
                    <td style="text-align:right">${sCount} / ${rCount} / ${oCount}</td>
                    <td style="text-align:right">${sizeKb} KB</td>
                    <td>
                        <div class="tw-ws-actions">
                            <button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-slot-download" data-slot="${slot}" title="JSON 다운로드">📤</button>
                            <button type="button" class="tw-btn tw-btn-danger tw-btn-ws-slot-restore" data-slot="${slot}" title="이 슬롯으로 LS 통째 덮어쓰기">♻ 복원</button>
                            <button type="button" class="tw-btn tw-btn-danger tw-btn-ws-slot-restore-partial" data-slot="${slot}" title="복원 항목 선택 후 부분 복원">♻ 선택</button>
                        </div>
                    </td>
                </tr>`;
            }).join('');
            body.innerHTML = `
            <table class="tw-ws-table">
                <thead><tr>
                    <th>Slot</th><th>저장 시각</th><th>Trigger</th>
                    <th style="text-align:right">세션 / run / override</th>
                    <th style="text-align:right">크기</th><th>액션</th>
                </tr></thead>
                <tbody>${rows}</tbody>
            </table>`;
        }

        // v0.7.9: 워크스페이스 모든 패널 일괄 갱신
        function refreshWorkspaceUi() {
            try { refreshSessionStats(); } catch (e) { dwarn('stats refresh 실패', e); }
            try { refreshRunsTable(); } catch (e) { dwarn('runs refresh 실패', e); }
            try { refreshOverridesTable(); } catch (e) { dwarn('overrides refresh 실패', e); }
            refreshSlotsTable().catch(e => dwarn('slots refresh 실패', e));
        }

        // v0.7.9: Batch Run 섹션 이벤트 위임
        const runsSection = $('.tw-ws-runs-section', overlay);
        if (runsSection) {
            runsSection.addEventListener('click', async (e) => {
                const refresh = e.target.closest('.tw-btn-ws-runs-refresh');
                if (refresh) { refreshRunsTable(); refreshSessionStats(); return; }
                const prune = e.target.closest('.tw-btn-ws-runs-prune');
                if (prune) {
                    const dry = pruneOldRuns({ keepRecent: 10, maxAgeDays: 30, dryRun: true });
                    if (!dry.candidates.length) {
                        toast('정리 대상 run이 없습니다 (정책: 최근 10개 유지 / 30일 초과 / 활성·실행중 보호).', 'info');
                        return;
                    }
                    const sample = dry.candidates.slice(0, 5).map(c => `• ${c.id} (${c.status}, ${c.ageDays}일)`).join('\n');
                    const more = dry.candidates.length > 5 ? `\n…외 ${dry.candidates.length - 5}개` : '';
                    const ok = await twConfirm({
                        title: '오래된 run 정리',
                        message: `정책: 최근 10개 유지 / 30일 초과 / 활성·실행중 run 보호\n\n` +
                            `정리 대상 ${dry.candidates.length}개:\n${sample}${more}\n\n` +
                            `짝 override + 세션의 importedFromRunId도 함께 정리됩니다.\n계속하시겠습니까?`,
                        danger: true,
                    });
                    if (!ok) return;
                    const r = pruneOldRuns({ keepRecent: 10, maxAgeDays: 30, dryRun: false });
                    logActivity('prune', `오래된 run 정리`, { runs: r.removed, overrideRuns: r.removedOverrideRuns, nullifiedSessions: r.nullifiedSessions });
                    toast(`정리 완료: run ${r.removed} / override run ${r.removedOverrideRuns} / 세션 nullify ${r.nullifiedSessions}`, 'success');
                    refreshWorkspaceUi();
                    return;
                }
                const act = e.target.closest('.tw-btn-ws-run-activate');
                if (act) {
                    const rid = act.getAttribute('data-run-id');
                    setActiveBatchRunId(rid);
                    syncBatchRunFromLs();
                    logActivity('config', `활성 run 변경`, { runId: rid });
                    toast(`run ${rid} 활성화`, 'success');
                    refreshRunsTable();
                    return;
                }
                const exp = e.target.closest('.tw-btn-ws-run-export');
                if (exp) {
                    const rid = exp.getAttribute('data-run-id');
                    const runs = loadBatchRuns();
                    const overrides = loadReviewOverrides();
                    const single = {
                        version: 3,
                        exported: new Date().toISOString(),
                        schemaVersion: CURRENT_SCHEMA_VERSION,
                        batchRuns: { [rid]: _stripRunForBackup(runs[rid] || {}) },
                        overrides: overrides[rid] ? { [rid]: overrides[rid] } : {},
                    };
                    downloadJson(JSON.stringify(single, null, 2), `tms_run_${rid}_${new Date().toISOString().slice(0,10)}.json`);
                    toast(`run ${rid} export 완료`, 'success');
                    return;
                }
                const del = e.target.closest('.tw-btn-ws-run-delete');
                if (del) {
                    const rid = del.getAttribute('data-run-id');
                    await onDeleteRun(rid);
                    logActivity('prune', `run 삭제`, { runId: rid });
                    refreshWorkspaceUi();
                    return;
                }
            });
        }

        // v0.7.9: Override 섹션 이벤트 위임
        const overridesSection = $('.tw-ws-overrides-section', overlay);
        if (overridesSection) {
            overridesSection.addEventListener('click', async (e) => {
                const prune = e.target.closest('.tw-btn-ws-overrides-prune');
                if (prune) {
                    const ws = getWorkspaceStats();
                    if (ws.orphanOverrideRunCount === 0) {
                        toast('고아 override가 없습니다.', 'info');
                        return;
                    }
                    const ok = await twConfirm({
                        title: '고아 override 정리',
                        message: `run이 없는 override를 정리합니다.\n\nrun ${ws.orphanOverrideRunCount}개 / override ${ws.orphanOverrideEntryCount}개\n\n계속하시겠습니까?`,
                        danger: true,
                    });
                    if (!ok) return;
                    const r = pruneOrphanOverrides();
                    logActivity('prune', `고아 override 정리`, { runs: r.removedRuns, entries: r.removedEntries });
                    toast(`정리 완료: run ${r.removedRuns}개 / override ${r.removedEntries}개`, 'success');
                    refreshOverridesTable();
                    refreshSessionStats();
                    return;
                }
                const clr = e.target.closest('.tw-btn-ws-override-clear');
                if (clr) {
                    const rid = clr.getAttribute('data-run-id');
                    const ok = await twConfirm({
                        title: 'override 비우기',
                        message: `run ${rid} 의 override를 모두 삭제합니다.\n\n계속하시겠습니까?`,
                        danger: true,
                    });
                    if (!ok) return;
                    const n = clearOverridesForRun(rid);
                    logActivity('prune', `override 비우기`, { runId: rid, count: n });
                    toast(`override ${n}개 삭제됨`, 'success');
                    refreshOverridesTable();
                    refreshSessionStats();
                    // review 패널 열려 있으면 갱신
                    if (typeof renderReviewTable === 'function' && currentMainTab === 'review') {
                        try { renderReviewTable(); } catch {}
                    }
                    return;
                }
            });
        }

        // v0.7.9: IDB 슬롯 섹션 이벤트 위임
        const slotsSection = $('.tw-ws-slots-section', overlay);
        if (slotsSection) {
            slotsSection.addEventListener('click', async (e) => {
                const refresh = e.target.closest('.tw-btn-ws-slots-refresh');
                if (refresh) { refreshSlotsTable(); return; }
                const snap = e.target.closest('.tw-btn-ws-slots-snapshot');
                if (snap) {
                    triggerBackupAsync('manual');
                    toast('IDB 백업을 시작했습니다 (백그라운드).', 'info');
                    setTimeout(() => refreshSlotsTable(), 400);
                    return;
                }
                const dl = e.target.closest('.tw-btn-ws-slot-download');
                if (dl) {
                    const slot = Number(dl.getAttribute('data-slot'));
                    try {
                        const all = await readAllBackupSlots();
                        const s = all.find(x => x && x.slot === slot);
                        if (!s) { toast(`slot ${slot} 비어 있음`, 'warn'); return; }
                        downloadJson(JSON.stringify(s, null, 2), `tms_idb_slot${slot}_${(s.savedAt || '').slice(0,10)}.json`);
                        toast(`slot ${slot} 다운로드`, 'success');
                    } catch (err) { toast(`다운로드 실패: ${err.message}`, 'error'); }
                    return;
                }
                const rs = e.target.closest('.tw-btn-ws-slot-restore');
                if (rs && !e.target.closest('.tw-btn-ws-slot-restore-partial')) {
                    const slot = Number(rs.getAttribute('data-slot'));
                    const ok = await twConfirm({
                        title: 'IDB 슬롯 복원',
                        message: `slot ${slot} 의 스냅샷으로 LS의 sessions / overrides / batchRuns 를 통째 덮어씁니다.\n\n현재 데이터는 사라집니다 (복원 직전 IDB에 자동 1회 백업 후 진행).\n\n계속하시겠습니까?`,
                        danger: true,
                    });
                    if (!ok) return;
                    try {
                        // v0.7.30 (#D4-P1-5): triggerBackupAsync + 200ms sleep 대신 createBackupNow await —
                        //   실제로 모듄 backup이 끝난 뒤에만 복원을 진행해서 safety net이 실제로 동작하게 만든다.
                        // v0.7.35 (#D9-P1-7): pre-restore backup 실패는 조용히 삼키지 않고 사용자 confirm으로 승격.
                        try {
                            await createBackupNow('pre-restore');
                        } catch (be) {
                            dwarn('pre-restore backup 실패', be);
                            const proceed = await twConfirm({
                                title: 'pre-restore 백업 실패',
                                message: `복원 직전 자동 백업을 만들지 못했습니다 (${be.message || be}).\n\nsafety net 없이 그대로 복원을 진행하면 현재 데이터는 되돌릴 수 없습니다.\n\n그래도 계속하시겠습니까?`,
                                danger: true,
                            });
                            if (!proceed) { toast('복원 취소됨 (pre-restore 백업 실패)', 'warn'); return; }
                        }
                        const r = await restoreFromBackupSlot(slot, 'overwrite');
                        logActivity('restore', `IDB 슬롯 복원`, { slot, sessions: r.sessions, runs: r.runs, overrides: r.overrides });
                        toast(`복원 완료: 세션 ${r.sessions} / run ${r.runs} / override ${r.overrides}`, 'success');
                        refreshWorkspaceUi();
                        // 활성 run 메모리 동기화
                        try { syncBatchRunFromLs(); renderBatchRun(); } catch {}
                    } catch (err) { toast(`복원 실패: ${err.message}`, 'error'); }
                    return;
                }
                // v0.7.24 (#C3-P1-14): 부분 복원 — 범위 선택 다이얼로그 후 제한된 scope만 덮어씀.
                const rsp = e.target.closest('.tw-btn-ws-slot-restore-partial');
                if (rsp) {
                    const slot = Number(rsp.getAttribute('data-slot'));
                    let counts = null;
                    try {
                        const all = await readAllBackupSlots();
                        const s = all.find(x => x && x.slot === slot);
                        if (!s) { toast(`slot ${slot} 비어 있음`, 'warn'); return; }
                        counts = {
                            sessions: Object.keys(s.sessions || {}).length,
                            runs: Object.keys(s.runs || {}).length,
                            overrides: Object.values(s.overrides || {}).reduce((acc, b) => acc + Object.keys(b || {}).length, 0),
                        };
                    } catch (_) { /* counts 없이도 다이얼로그는 열 수 있음 */ }
                    const scope = await twChooseRestoreScope({ slot, counts });
                    if (!scope) return;
                    try {
                        // v0.7.30 (#D4-P1-5): 부분 복원도 동일하게 사전 백업 await.
                        // v0.7.35 (#D9-P1-7): 부분 복원도 pre-restore backup 실패를 사용자 confirm으로 승격.
                        try {
                            await createBackupNow('pre-restore');
                        } catch (be) {
                            dwarn('pre-restore backup 실패', be);
                            const proceed = await twConfirm({
                                title: 'pre-restore 백업 실패',
                                message: `부분 복원 직전 자동 백업을 만들지 못했습니다 (${be.message || be}).\n\nsafety net 없이 계속하시겠습니다?`,
                                danger: true,
                            });
                            if (!proceed) { toast('부분 복원 취소됨 (pre-restore 백업 실패)', 'warn'); return; }
                        }
                        const r = await restoreFromBackupSlot(slot, 'overwrite', scope);
                        const picked = [scope.sessions && '세션', scope.runs && 'run', scope.overrides && 'override'].filter(Boolean).join(' / ');
                        logActivity('restore', `IDB 슬롯 부분 복원`, { slot, picked, sessions: r.sessions, runs: r.runs, overrides: r.overrides });
                        toast(`부분 복원 완료(${picked}): 세션 ${r.sessions} / run ${r.runs} / override ${r.overrides}`, 'success');
                        refreshWorkspaceUi();
                        try { syncBatchRunFromLs(); renderBatchRun(); } catch {}
                    } catch (err) { toast(`부분 복원 실패: ${err.message}`, 'error'); }
                    return;
                }
            });
        }

        // v0.7.11: Activity / 감사 로그 섹션 + 콘솔 로그 레벨 토글
        const activitySection = $('.tw-ws-activity-section', overlay);
        function refreshLogLevelButtons() {
            if (!activitySection) return;
            const cur = (() => {
                try {
                    const stored = localStorage.getItem('tms_workflow_log_level');
                    return (stored && LOG_LEVEL_RANK[stored] != null) ? stored : 'warn';
                } catch { return 'warn'; }
            })();
            activitySection.querySelectorAll('.tw-btn-ws-log-level').forEach(b => {
                b.classList.toggle('is-active', b.getAttribute('data-level') === cur);
            });
        }
        function refreshActivityTable() {
            const body = activitySection && $('.tw-ws-activity-body', activitySection);
            if (!body) return;
            const log = getActivityLog();
            if (!log.length) {
                body.innerHTML = `<div class="tw-ws-empty">감사 로그가 비어 있습니다.</div>`;
                return;
            }
            body.innerHTML = log.map(e => {
                const ts = new Date(e.t || 0);
                const tstr = isFinite(ts.getTime()) ? `${String(ts.getMonth()+1).padStart(2,'0')}-${String(ts.getDate()).padStart(2,'0')} ${String(ts.getHours()).padStart(2,'0')}:${String(ts.getMinutes()).padStart(2,'0')}:${String(ts.getSeconds()).padStart(2,'0')}` : '?';
                const cat = String(e.cat || 'misc');
                const meta = e.meta != null ? (typeof e.meta === 'string' ? e.meta : (() => { try { return JSON.stringify(e.meta); } catch { return ''; } })()) : '';
                return `<div class="tw-ws-activity-row">
                    <span class="ts">${escapeHtml(tstr)}</span>
                    <span class="cat cat-${escapeHtml(cat)}">${escapeHtml(cat)}</span>
                    <span class="msg">${escapeHtml(String(e.msg || ''))}${meta ? `<span class="meta">${escapeHtml(meta)}</span>` : ''}</span>
                </div>`;
            }).join('');
        }
        if (activitySection) {
            activitySection.addEventListener('click', async (e) => {
                const lv = e.target.closest('.tw-btn-ws-log-level');
                if (lv) {
                    const level = lv.getAttribute('data-level');
                    if (level && LOG_LEVEL_RANK[level] != null) {
                        try { localStorage.setItem('tms_workflow_log_level', level); } catch {}
                        LOG_RANK = LOG_LEVEL_RANK[level];
                        refreshLogLevelButtons();
                        toast(`콘솔 로그 레벨 → ${level}`, 'info');
                        logActivity('config', `로그 레벨 변경 → ${level}`);
                        refreshActivityTable();
                    }
                    return;
                }
                if (e.target.closest('.tw-btn-ws-activity-refresh')) { refreshActivityTable(); return; }
                if (e.target.closest('.tw-btn-ws-activity-clear')) {
                    const ok = await twConfirm({
                        title: '감사 로그 비우기',
                        message: `메모리·LS 의 activity 로그를 모두 지웁니다.\n\n계속하시겠습니까?`,
                        danger: true,
                    });
                    if (!ok) return;
                    clearActivityLog();
                    refreshActivityTable();
                    toast('감사 로그를 비웠습니다.', 'success');
                    return;
                }
            });
        }

        // v0.7.11: Run 행 → 채팅 세션 역방향 점프 popover
        function closeRunSessionsPopover() {
            const ex = document.querySelector('.tw-ws-run-sessions-popover');
            if (ex) ex.remove();
        }
        function openRunSessionsPopover(anchor, runId) {
            closeRunSessionsPopover();
            const sessions = findSessionsForRun(runId);
            const pop = document.createElement('div');
            pop.className = 'tw-ws-run-sessions-popover';
            const headHtml = `<div class="head"><span>💬 run ${escapeHtml(runId)} → 세션 (${sessions.length})</span><button type="button" class="tw-btn tw-btn-ghost tw-ws-run-sessions-close" style="font-size:11px;padding:2px 8px">닫기</button></div>`;
            const rowsHtml = sessions.length
                ? sessions.map(s => {
                    const ts = s.updated ? new Date(s.updated).toISOString().slice(0,16).replace('T',' ') : '';
                    return `<a href="#" class="session-row" data-session-id="${escapeHtml(s.stringId)}">
                        <div><span class="sid">${escapeHtml(s.stringId)}</span> <span style="color:#888;font-size:11px">· ${s.msgCount}msg · ${escapeHtml(ts)}</span></div>
                        ${s.lastMsgPreview ? `<div class="preview">${escapeHtml(s.lastMsgPreview)}</div>` : ''}
                    </a>`;
                }).join('')
                : `<div class="tw-ws-empty">관련 세션이 없습니다.</div>`;
            pop.innerHTML = headHtml + rowsHtml;
            const rect = anchor.getBoundingClientRect();
            pop.style.top = `${Math.round(rect.bottom + window.scrollY + 4)}px`;
            pop.style.left = `${Math.round(rect.left + window.scrollX)}px`;
            document.body.appendChild(pop);
            pop.addEventListener('click', (ev) => {
                if (ev.target.closest('.tw-ws-run-sessions-close')) { closeRunSessionsPopover(); return; }
                const row = ev.target.closest('.session-row');
                if (row) {
                    ev.preventDefault();
                    const sid = row.getAttribute('data-session-id');
                    closeRunSessionsPopover();
                    try {
                        // 모달 닫기 (워크스페이스 탭 → 채팅 패널 보이게)
                        // v0.7.20 (#A3): selector 오류 fix — 실제 클래스는 .tw-btn-settings-close.
                        //   v0.7.11에서 popover 점프 도입 시 typo로 모달이 안 닫혀서
                        //   채팅 탭 점프가 처음부터 시각적으로 작동 안 했음.
                        const closeBtn = $('.tw-btn-settings-close', overlay);
                        if (closeBtn) closeBtn.click();
                        if (typeof setMainTab === 'function') setMainTab('chat');
                        try { currentStringId = sid; } catch {}
                        try { if (typeof loadSegmentInfo === 'function') loadSegmentInfo(sid); } catch (e) { dwarn('loadSegmentInfo 실패', e); }
                        try { if (typeof renderChatHistory === 'function') renderChatHistory(); } catch (e) { dwarn('renderChatHistory 실패', e); }
                        logActivity('config', `\uc138\uc158 \uc810\ud504`, { runId, sessionId: sid });
                    } catch (err) { dwarn('\uc138\uc158 \uc810\ud504 \uc2e4\ud328', err); }
                }
            });
            // 외부 클릭으로 닫기
            setTimeout(() => {
                document.addEventListener('click', function offClick(ev) {
                    if (!pop.contains(ev.target) && !ev.target.closest('.tw-btn-ws-run-sessions')) {
                        closeRunSessionsPopover();
                        document.removeEventListener('click', offClick, true);
                    }
                }, true);
            }, 0);
        }
        // runs 섹션에 sessions 버튼 클릭 위임 (capture)
        const _runsForSessions = $('.tw-ws-runs-section', overlay);
        if (_runsForSessions) {
            _runsForSessions.addEventListener('click', (e) => {
                const btn = e.target.closest('.tw-btn-ws-run-sessions');
                if (!btn || btn.disabled) return;
                e.stopPropagation();
                const rid = btn.getAttribute('data-run-id');
                openRunSessionsPopover(btn, rid);
            });
        }

        // v0.7.11: 위험 영역 (Factory Reset)
        const dangerSection = $('.tw-ws-danger-section', overlay);
        if (dangerSection) {
            dangerSection.addEventListener('click', async (e) => {
                const isFull = !!e.target.closest('.tw-btn-ws-danger-reset-full');
                const isWs = !isFull && !!e.target.closest('.tw-btn-ws-danger-reset');
                if (!isFull && !isWs) return;
                const label = isFull ? '전체 초기화 (프롬프트 포함)' : '워크스페이스 초기화';
                const ok = await twConfirm({
                    title: `🚨 ${label}`,
                    message: `워크스페이스 LS 키${isFull ? ' + 시스템 프롬프트' : ''} 를 모두 삭제합니다.\n\n` +
                        `직전에 IDB 슬롯에 자동 1회 백업되며, 이후 IDB 슬롯의 [♻ 복원] 으로 되돌릴 수 있습니다.\n\n` +
                        `정말 진행하시겠습니까?`,
                    danger: true,
                });
                if (!ok) return;
                try {
                    await preActionBackup(label);
                    const r = factoryResetWorkspace({ includePrompts: isFull });
                    logActivity('reset', `${label} 완료`, { keys: r.clearedKeys.length, includePrompts: r.promptsCleared });
                    toast(`초기화 완료: ${r.clearedKeys.length} 개 LS 키 삭제`, 'success');
                    refreshWorkspaceUi();
                    // 메모리 동기화
                    try { syncBatchRunFromLs(); } catch {}
                    try { if (typeof renderBatchRun === 'function') renderBatchRun(); } catch {}
                } catch (err) {
                    logActivity('error', `${label} 실패`, { msg: String(err && err.message || err) });
                    toast(`초기화 실패: ${err.message || err}`, 'error');
                }
            });
        }

        $('.tw-btn-session-prune', overlay).addEventListener('click', () => {
            const removed = pruneExpiredSessions();
            if (removed > 0) {
                toast(`오래된 세션 ${removed}개 삭제됨`, 'success');
            } else {
                toast(`${SESSION_TTL_DAYS}일 이상 된 세션이 없습니다.`, 'info');
            }
            refreshSessionStats();
        });

        // v0.7.10: export 체크박스 매트릭스 + 프리셋
        const exportMatrix = $('.tw-ws-export-matrix', overlay);
        function getExportMatrix() {
            const get = (key) => {
                const el = exportMatrix && exportMatrix.querySelector(`input[data-export-key="${key}"]`);
                return !!(el && el.checked);
            };
            return {
                sessions: get('sessions'),
                prompts: get('prompts'),
                promptContent: get('promptContent'),
                categoryGuidelines: get('categoryGuidelines'),
                batchRuns: get('batchRuns'),
                overrides: get('overrides'),
                stripRaw: get('stripRaw'),
            };
        }
        function setExportMatrix(state) {
            for (const [k, v] of Object.entries(state)) {
                const el = exportMatrix && exportMatrix.querySelector(`input[data-export-key="${k}"]`);
                if (el) el.checked = !!v;
            }
        }
        function refreshExportMatrixCounts() {
            if (!exportMatrix) return;
            const ws = (() => { try { return getWorkspaceStats(); } catch { return null; } })();
            if (!ws) return;
            let cgCount = 0;
            try {
                const cg = loadCategoryGuidelines();
                cgCount = Object.keys(cg).filter(k => (cg[k]?.content || '').trim().length > 0).length;
            } catch (_) {}
            const counts = {
                sessions: ws.sessionCount,
                prompts: ws.promptCount,
                batchRuns: ws.runCount,
                overrides: ws.overrideCount,
                categoryGuidelines: cgCount,
            };
            for (const [k, v] of Object.entries(counts)) {
                const el = exportMatrix.querySelector(`[data-count="${k}"]`);
                if (el) el.textContent = `(${v})`;
            }
        }
        refreshExportMatrixCounts();
        // 매트릭스 카운트는 워크스페이스 진입 시 한 번 더 갱신되도록 refreshWorkspaceUi에 hook
        const _origRefreshWs = refreshWorkspaceUi;
        refreshWorkspaceUi = function patchedRefreshWorkspaceUi() {
            try { _origRefreshWs(); } catch (e) { dwarn('ws refresh 실패', e); }
            try { refreshExportMatrixCounts(); } catch {}
            try { refreshActivityTable(); } catch (e) { dwarn('activity refresh 실패', e); }
            try { refreshLogLevelButtons(); } catch (e) { dwarn('log btn refresh 실패', e); }
        };
        // 초기 1회 강제 호출 (워크스페이스 탭 처음 들어오면 자동 호출되지만, activity 초기 표시를 보장)
        try { refreshActivityTable(); refreshLogLevelButtons(); } catch {}

        $('.tw-btn-export-selected', overlay).addEventListener('click', () => {
            const m = getExportMatrix();
            if (!m.sessions && !m.prompts && !m.batchRuns && !m.overrides && !m.categoryGuidelines) {
                toast('백업할 항목을 1개 이상 선택하세요.', 'warn');
                return;
            }
            const json = exportSessionsJson({
                includeSessions: m.sessions,
                includePrompts: m.prompts,
                includeBatchRuns: m.batchRuns,
                includeOverrides: m.overrides,
                includeCategoryGuidelines: m.categoryGuidelines,
                stripRawSegments: m.stripRaw,
                redactPromptContent: !m.promptContent, // v0.7.41: 본문 포함 체크 시 raw
            });
            const parts = [];
            if (m.sessions) parts.push('s');
            if (m.prompts) parts.push('p');
            if (m.categoryGuidelines) parts.push('c');
            if (m.batchRuns) parts.push('r');
            if (m.overrides) parts.push('o');
            const tag = parts.join('') || 'empty';
            const fname = `tms_backup_${tag}_${new Date().toISOString().slice(0,10)}.json`;
            downloadJson(json, fname);
            const labels = [];
            if (m.sessions) labels.push('세션');
            if (m.prompts) labels.push(m.promptContent ? '프롬프트(raw)' : '프롬프트(제목)');
            if (m.categoryGuidelines) labels.push('카테고리');
            if (m.batchRuns) labels.push('run');
            if (m.overrides) labels.push('override');
            toast(`백업 다운로드: ${labels.join(' + ')}` + (m.batchRuns && m.stripRaw ? ' (raw 제외)' : ''), 'success');
        });

        overlay.querySelectorAll('.tw-btn-export-preset').forEach(btn => {
            btn.addEventListener('click', () => {
                const preset = btn.getAttribute('data-preset');
                if (preset === 'sessions') {
                    setExportMatrix({ sessions: true, prompts: false, promptContent: false, categoryGuidelines: false, batchRuns: false, overrides: false });
                } else if (preset === 'sessions+prompts') {
                    setExportMatrix({ sessions: true, prompts: true, promptContent: false, categoryGuidelines: false, batchRuns: false, overrides: false });
                } else if (preset === 'workspace') {
                    setExportMatrix({ sessions: true, prompts: true, promptContent: true, categoryGuidelines: true, batchRuns: true, overrides: true });
                }
                toast(`프리셋 적용: ${btn.textContent.trim()}`, 'info');
            });
        });

        function downloadJson(json, filename) {
            const blob = new Blob([json], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = filename;
            a.click();
        }

        const importFileInput = $('.tw-session-import-file', overlay);
        $('.tw-btn-session-import', overlay).addEventListener('click', () => {
            importFileInput.click();
        });
        importFileInput.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;

            try {
                const text = await file.text();
                const preview = JSON.parse(text);
                const hasSessions = !!preview.sessions;
                const hasPrompts = !!preview.prompts;
                const hasOverrides = !!preview.overrides; // v0.7.8 (#2)
                const hasBatchRuns = !!preview.batchRuns; // v0.7.8 (#2)
                const hasCategoryGuidelines = preview.categoryGuidelines !== undefined; // v0.7.41
                const sessionCount = hasSessions ? Object.keys(preview.sessions).length : 0;
                const promptCount = hasPrompts ? preview.prompts.length : 0;
                const overrideCount = hasOverrides
                    ? Object.values(preview.overrides).reduce((s, b) => s + Object.keys(b || {}).length, 0)
                    : 0;
                const batchRunCount = hasBatchRuns ? Object.keys(preview.batchRuns).length : 0;
                const categoryGuidelineCount = hasCategoryGuidelines
                    ? Object.keys(preview.categoryGuidelines || {}).filter(k => (preview.categoryGuidelines[k]?.content || '').trim().length > 0).length
                    : 0;

                if (!hasSessions && !hasPrompts && !hasOverrides && !hasBatchRuns && !hasCategoryGuidelines) {
                    toast('유효하지 않은 백업 파일입니다.', 'error');
                    importFileInput.value = '';
                    return;
                }

                // v0.7.10: 항목별 신규/덮어쓸/동일 카운트 미리보기
                let diff = null;
                try { diff = diffImportPreview(preview); } catch (e) { dwarn('diff 실패', e); }
                const fmtDiff = (label, total, d) => {
                    if (!d) return `• ${label} ${total}개`;
                    return `• ${label} ${total}개 → 신규 ${d.added} / 덮어쓸 ${d.overwrite} / 동일 ${d.same}`;
                };
                const previewLines = [];
                if (hasSessions) previewLines.push(fmtDiff('세션', sessionCount, diff && diff.sessions));
                if (hasPrompts) previewLines.push(fmtDiff('프롬프트', promptCount, diff && diff.prompts));
                if (hasCategoryGuidelines) previewLines.push(`• 카테고리 가이드라인 ${categoryGuidelineCount}개`);
                if (hasBatchRuns) previewLines.push(fmtDiff('batch run', batchRunCount, diff && diff.batchRuns));
                if (hasOverrides) previewLines.push(fmtDiff('override entry', overrideCount, diff && diff.overrides));

                // 사용자에게 복원 범위 선택 요청
                let restorePrompts = false;
                if (hasPrompts) {
                    restorePrompts = await twConfirm({
                        title: '프롬프트 복원 여부',
                        message: `이 백업에는 다음이 포함되어 있습니다:\n\n` + previewLines.join('\n') +
                            `\n\n프롬프트도 함께 복원하시겠습니까?`,
                        confirmLabel: '세션 + 프롬프트',
                        cancelLabel: '세션만',
                    });
                }

                // v0.7.41: 카테고리 가이드라인 복원 여부
                let restoreCategoryGuidelines = false;
                if (hasCategoryGuidelines) {
                    restoreCategoryGuidelines = await twConfirm({
                        title: '카테고리 가이드라인 복원',
                        message: `이 백업에는 카테고리 가이드라인 ${categoryGuidelineCount}개가 있습니다.\n\n기존 22개 슬롯은 통째로 덮어쓰여집니다.\n복원하시겠습니까?`,
                        confirmLabel: '복원',
                        cancelLabel: '건너뜀',
                        danger: true,
                    });
                }

                // v0.7.8 (#2): workspace 백업이면 overrides/batchRuns 복원 여부 추가 prompt
                let restoreOverrides = false;
                let restoreBatchRuns = false;
                if (hasOverrides || hasBatchRuns) {
                    restoreBatchRuns = await twConfirm({
                        title: '워크스페이스 복원 여부',
                        message: `이 백업에 포함된 워크스페이스 데이터를 복원하시겠습니까?\n\n` +
                            (hasBatchRuns ? fmtDiff('batch run', batchRunCount, diff && diff.batchRuns) + ' (raw segment 제외)\n' : '') +
                            (hasOverrides ? fmtDiff('override entry', overrideCount, diff && diff.overrides) + '\n' : '') +
                            `\n기존 데이터는 동일 키 기준으로 덮어씌워집니다.`,
                        confirmLabel: '복원',
                        cancelLabel: '건너뜀',
                        danger: true,
                    });
                    restoreOverrides = restoreBatchRuns && hasOverrides;
                }

                // 세션 복원 최종 확인 — diff 요약 재표시
                if (hasSessions) {
                    const lines = [];
                    if (diff && diff.sessions) {
                        lines.push(fmtDiff('세션', sessionCount, diff.sessions));
                    } else {
                        lines.push(`세션 ${sessionCount}개`);
                    }
                    if (restorePrompts) lines.push(fmtDiff('프롬프트', promptCount, diff && diff.prompts));
                    if (restoreBatchRuns) lines.push(fmtDiff('batch run', batchRunCount, diff && diff.batchRuns));
                    if (restoreOverrides) lines.push(fmtDiff('override entry', overrideCount, diff && diff.overrides));
                    const msg = lines.join('\n') + `\n\n동일 키는 덮어쓰기됩니다 (값이 같으면 변화 없음).\n계속하시겠습니까?`;
                    const okRestore = await twConfirm({ title: '복원 확인', message: msg, danger: true });
                    if (!okRestore) {
                        importFileInput.value = '';
                        return;
                    }
                }

                const result = importSessionsJson(text, {
                    restoreSessions: hasSessions,
                    restorePrompts: restorePrompts,
                    restoreOverrides: restoreOverrides,
                    restoreBatchRuns: restoreBatchRuns,
                    restoreCategoryGuidelines: restoreCategoryGuidelines,
                });

                const parts = [];
                if (result.sessionsCount > 0) parts.push(`세션 ${result.sessionsCount}개`);
                if (result.promptsCount > 0) parts.push(`프롬프트 ${result.promptsCount}개`);
                if (result.categoryGuidelinesCount > 0) parts.push(`카테고리 ${result.categoryGuidelinesCount}개`);
                if (result.batchRunsCount > 0) parts.push(`batch run ${result.batchRunsCount}개`);
                if (result.overridesCount > 0) parts.push(`override ${result.overridesCount}개`);
                toast(`복원 완료: ${parts.join(', ')}`, 'success');

                refreshSessionStats();
                // 프롬프트도 복원됐으면 드롭다운 갱신
                if (result.promptsCount > 0) {
                    renderAllPromptSelects(modalEl);
                    refresh(); // 프롬프트 편집 화면도 갱신
                }
                // v0.7.41: 카테고리 가이드라인 복원 시 settings 패널도 갱신
                if (result.categoryGuidelinesCount > 0) {
                    try { refreshExportMatrixCounts(); } catch (_) {}
                }
            } catch (err) {
                toast('복원 실패: ' + err.message, 'error');
                console.error('[TMS-WF] import error', err);
            }
            importFileInput.value = '';
        });

        $('.tw-btn-session-clear-all', overlay).addEventListener('click', async () => {
            const stats = getSessionStats();
            if (stats.count === 0) {
                toast('삭제할 세션이 없습니다.', 'info');
                return;
            }
            const ok = await twConfirm({
                title: '모든 세션 삭제',
                message: `정말로 ${stats.count}개의 모든 세션을 삭제하시겠습니까?\n\n⚠️ 세션만 삭제되며 시스템 프롬프트는 보존됩니다.\n이 작업은 되돌릴 수 없습니다.`,
                danger: true,
            });
            if (!ok) return;
            clearAllSessions();
            toast('모든 세션이 삭제되었습니다. (프롬프트는 보존됨)', 'success');
            refreshSessionStats();
            if (currentStringId) renderChatHistory();
        });

        // 초기화 시 통계 로드
        refreshWorkspaceUi();
    }
