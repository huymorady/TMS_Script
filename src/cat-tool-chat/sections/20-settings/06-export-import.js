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
            const ws = (() => {
                try {
                    if (typeof getCachedWorkspaceStats === 'function') return getCachedWorkspaceStats().ws;
                    return getWorkspaceStats();
                } catch { return null; }
            })();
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
        refreshWorkspaceUi = function patchedRefreshWorkspaceUi(options = {}) {
            try { _origRefreshWs(options); } catch (e) { dwarn('ws refresh 실패', e); }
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

                invalidateWorkspaceStatsCache('json-import');
                refreshSessionStats({ force: true, reason: 'json-import' });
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
            invalidateWorkspaceStatsCache('session-clear-all');
            refreshSessionStats({ force: true, reason: 'session-clear-all' });
            if (currentStringId) renderChatHistory();
        });

        // 초기화 시 통계 로드
        refreshWorkspaceUi();
    }
