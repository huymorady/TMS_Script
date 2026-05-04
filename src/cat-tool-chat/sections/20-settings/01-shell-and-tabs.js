
    // ========================================================================
    // §20 시스템 프롬프트 설정 패널
    // ========================================================================
    function attachSettingsTabHandlers(overlay, options) {
        const { tabButtons, promptsTab, categoriesTab, sessionsTab, refreshSessions, refreshCategories } = options;
        tabButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                tabButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const tab = btn.dataset.tab;
                promptsTab.style.display = tab === 'prompts' ? 'flex' : 'none';
                if (categoriesTab) categoriesTab.style.display = tab === 'categories' ? 'flex' : 'none';
                sessionsTab.style.display = tab === 'sessions' ? 'flex' : 'none';
                if (tab === 'sessions') refreshSessions();
                if (tab === 'categories') refreshCategories();
            });
        });
    }

    function showSettingsPanel() {
        if ($('.tw-settings-overlay', modalEl)) return;

        const storageTuning = loadStorageTuning();
        const retentionPolicyTitle = `최근 ${storageTuning.batchRunsLimit}개를 제외하고 ${storageTuning.batchRunMaxAgeDays}일 초과된 완료 run을 정리 (활성/실행중 run은 보호)`;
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
                    🗓️ <span data-tuning-label="sessionTtlDays">${storageTuning.sessionTtlDays}</span>일 이상 된 세션 정리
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
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-runs-prune" title="${escapeHtml(retentionPolicyTitle)}">🧹 오래된 run 정리</button>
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
            <div class="tw-stat-hint">💡 ${BACKUP_SLOT_COUNT}칸 ring buffer. override ${OVERRIDE_BACKUP_THRESHOLD}회마다 / 세션 저장 ${storageTuning.sessionBackupThreshold}회마다 / phase45 완료 시 자동 저장됩니다.</div>
        </div>
        <div class="tw-session-actions tw-ws-tuning-section">
            <div class="tw-ws-section-head">
                <div class="tw-stat-title">⚙️ 보관 · 성능 설정</div>
                <div class="tw-ws-section-head-actions">
                    <button class="tw-btn tw-btn-ghost tw-btn-storage-tuning-reset" title="기본값으로 되돌리기">↩ 기본값</button>
                    <button class="tw-btn tw-btn-primary tw-btn-storage-tuning-save" title="설정 저장">💾 저장</button>
                </div>
            </div>
            <div class="tw-ws-tuning-grid">
                <label>세션 TTL(일)<input type="number" min="1" max="365" step="1" data-tuning-key="sessionTtlDays" value="${storageTuning.sessionTtlDays}"></label>
                <label>보관 run 수<input type="number" min="3" max="100" step="1" data-tuning-key="batchRunsLimit" value="${storageTuning.batchRunsLimit}"></label>
                <label>오래된 run 기준(일)<input type="number" min="1" max="365" step="1" data-tuning-key="batchRunMaxAgeDays" value="${storageTuning.batchRunMaxAgeDays}"></label>
                <label>세그먼트 감지(ms)<input type="number" min="250" max="5000" step="50" data-tuning-key="segmentPollIntervalMs" value="${storageTuning.segmentPollIntervalMs}"></label>
                <label>세션 백업 주기<input type="number" min="5" max="500" step="1" data-tuning-key="sessionBackupThreshold" value="${storageTuning.sessionBackupThreshold}"></label>
            </div>
            <div class="tw-stat-hint">💡 저장 즉시 적용됩니다. 세그먼트 감지 간격은 값이 작을수록 빠르지만 페이지 부담이 커집니다.</div>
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
                • 마지막 대화로부터 <strong data-tuning-label="sessionTtlDays">${storageTuning.sessionTtlDays}</strong>일 이상 지난 세션은 모달 열 때 자동 삭제됩니다.<br>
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
        attachSettingsTabHandlers(overlay, {
            tabButtons,
            promptsTab,
            categoriesTab,
            sessionsTab,
            refreshSessions: () => {
                if (typeof refreshWorkspaceUi === 'function') refreshWorkspaceUi();
                else refreshSessionStats();
            },
            refreshCategories: () => {
                if (typeof refreshCategoryGuidelines === 'function') {
                    refreshCategoryGuidelines();
                }
                if (typeof refreshPhasePromptSlots === 'function') {
                    refreshPhasePromptSlots();
                }
            },
        });

        // v0.7.38 (#D12): 카테고리 가이드라인 탭 렌더 + 저장.
        //   22개 슬롯을 collapsible <details>로 그려 페이지 길이를 통제.
        //   textarea blur 또는 입력 디바운스 시 LS 저장. 0번은 항상 펼친 상태.
        // v0.7.40: 상단 toolbar (전역 활성 토글 + 통계 chip + 모두 펼치기/접기 + 비어있는 슬롯 숨기기) +
        //   슬롯 summary에 글자 수 / ⚡활성 chip / 미리보기 추가 + 활성 슬롯 좌측 보더 강조.
        // v0.7.43: Phase 프롬프트 슬롯 (3개) 렌더 + 편집/저장/기본값 복원.
        //   같은 categoriesTab 안 상단 섹션에 배치.
