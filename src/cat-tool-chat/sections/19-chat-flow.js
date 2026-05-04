
    // ========================================================================
    // §19 채팅 흐름
    // ========================================================================
    function renderChatHistory() {
        const messagesEl = $('.tw-chat-messages', modalEl);
        const session = getSession(currentStringId);
        messagesEl.innerHTML = '';

        // batch import 시드 배지 노출
        // v0.7.8 (#3): runId가 있으면 클릭 가능한 태그로 표시 — review 탭 점프
        if (session.system && session.source === 'batch_import') {
            const runId = session.importedFromRunId || '';
            if (runId) {
                const sysMsg = appendMessage('system', '📦 배치 결과로 시드됨 — 아래 후보를 출발점으로 요청을 입력하세요.');
                const contentEl = $('.tw-msg-content', sysMsg);
                if (contentEl) {
                    const tag = document.createElement('a');
                    tag.className = 'tw-chat-runid-tag';
                    tag.href = '#';
                    tag.dataset.runId = String(runId);
                    tag.title = 'review 탭에서 이 run을 활성화하고 해당 행으로 점프';
                    tag.textContent = ` (run ${runId})`;
                    // 📦 ... 시드됨 [tag] — 아래 ...
                    const seedMatch = contentEl.firstChild && contentEl.firstChild.nodeType === 3
                        ? contentEl.firstChild.nodeValue : '';
                    if (seedMatch) {
                        const insertAt = seedMatch.indexOf('시드됨');
                        if (insertAt >= 0) {
                            const before = seedMatch.slice(0, insertAt + '시드됨'.length);
                            const after = seedMatch.slice(insertAt + '시드됨'.length);
                            contentEl.firstChild.nodeValue = before;
                            contentEl.appendChild(tag);
                            contentEl.appendChild(document.createTextNode(after));
                        } else {
                            contentEl.appendChild(tag);
                        }
                    }
                }
            } else {
                appendMessage('system', '📦 배치 결과로 시드됨 — 아래 후보를 출발점으로 요청을 입력하세요.');
            }
        }

        if (!session.messages.length) {
            appendMessage('system', '새 세션입니다. 번역 요청을 입력하세요.');
        } else {
            session.messages.forEach(m => appendMessage(m.role, m.content));
        }

        updateAdoptButton(session);
    }

    function appendMessage(role, content) {
        const messagesEl = $('.tw-chat-messages', modalEl);
        const msg = document.createElement('div');
        msg.className = `tw-msg tw-msg-${role}`;
        const label = role === 'user' ? '나' : role === 'ai' ? 'AI' : '';
        // AI 메시지마다 인라인 적용/복사 액션 부착
        // v0.7.8 (#1): "✓ override 굳히기" 추가 — 채팅 결과를 현재 run의 review override로 반영
        const actions = role === 'ai'
            ? `<div class="tw-msg-actions">
    <button type="button" class="tw-msg-action tw-msg-action-apply" title="이 결과를 현재 세그먼트 textarea에 적용">✓ 셀로 적용</button>
    <button type="button" class="tw-msg-action tw-msg-action-override" title="이 결과를 현재 run의 최종 후보 override로 저장 (결과 검토에 반영)">✓ override 굳히기</button>
    <button type="button" class="tw-msg-action tw-msg-action-copy" title="이 결과를 클립보드로 복사">📋 복사</button>
</div>`
            : '';
        msg.innerHTML = `
${label ? `<div class="tw-msg-role">${label}</div>` : ''}
<div class="tw-msg-content">${escapeHtml(content)}</div>${actions}`;
        messagesEl.appendChild(msg);
        messagesEl.scrollTop = messagesEl.scrollHeight;
        return msg;
    }

    function isModalOwnedNode(node) {
        return !!(node && modalEl && typeof modalEl.contains === 'function' && modalEl.contains(node));
    }

    function isChatProgressMessageConnected(msgEl) {
        return isModalOwnedNode(msgEl);
    }

    function updateProgressMessage(msgEl, text) {
        if (!isChatProgressMessageConnected(msgEl)) return false;
        const content = $('.tw-msg-content', msgEl);
        if (!content) return false;
        content.textContent = text;
        return true;
    }

    function updateAdoptButton(session) {
        const btn = $('.tw-btn-adopt', modalEl);
        // 마지막 메시지가 AI이면 활성화
        const last = session.messages[session.messages.length - 1];
        btn.disabled = !(last && last.role === 'ai');
    }

    async function onSend() {
        const input = $('.tw-chat-input', modalEl);
        const userMessage = input.value.trim();
        if (!userMessage) return;
        if (!currentStringId || !currentSegment) {
            toast('세그먼트 정보가 없습니다.', 'error');
            return;
        }

        // v0.7.18 (#1): 진입 시점의 stringId/segment를 즉시 snapshot으로 고정.
        //   currentStringId/currentSegment는 watcher(L6684)가 0.5s마다 갱신하므로
        //   await 경계를 넘으면 다른 세그먼트의 결과가 원래 세그먼트로 잘못 저장될 수 있다.
        //   이후 모든 in-flight 참조는 request* 만 사용한다.
        // v0.7.29 (#D3-P1-7): currentSegment의 속 아이디와 currentStringId가 일치하는지 재확인.
        const requestStringId = currentStringId;
        const requestSegment = currentSegment;
        const segId = normalizeId(requestSegment?.id || requestSegment?.string_id);
        if (!segId) {
            toast('세그먼트 ID를 확인하지 못했습니다. 세그먼트를 다시 선택하세요.', 'error');
            return;
        }
        if (segId && segId !== normalizeId(requestStringId)) {
            toast('세그먼트 정보와 stringId가 일치하지 않습니다. 잠시 후 다시 시도하세요.', 'error');
            return;
        }

        const sendBtn = $('.tw-btn-send', modalEl);
        sendBtn.disabled = true;

        // 사용자 메시지 추가
        const session = getSession(requestStringId);
        session.messages.push({ role: 'user', content: userMessage });
        setSession(requestStringId, session);
        appendMessage('user', userMessage);
        input.value = '';

        // AI 진행 메시지
        const progressMsg = appendMessage('ai', '⏳ 요청 전송 중…');
        progressMsg.classList.add('tw-msg-progress');

        try {
            // 프롬프트 조립
            const activePrompt = getActivePrompt();
            const systemPrompt = activePrompt?.content || '';
            const segmentCtx = buildSegmentContext(requestSegment);

            // 대화 이력은 방금 추가한 user를 제외하고 과거만
            const history = session.messages.slice(0, -1);
            const prefixPrompt = buildPrefixPrompt(systemPrompt, segmentCtx, history, userMessage, session.system || null, {
                isWorkflowMode: false,
            });

            // v0.7.17 (#3): 운영 중 원문/대화/프롬프트가 콘솔에 그대로 남는 걸 막는다.
            //   verbose 레벨일 때만 전체 본문 출력, 그 외에는 길이/마스킹 요약만.
            // v0.7.26 (#C5-P1-17): banner/log prompt 노출 sweep 재확인 — 이 사이트가 원문 노출 가능성이 있는 유일 지점이며 LOG_RANK>=4 가드로 보호됨.
            if (LOG_RANK >= 4) {
                console.groupCollapsed('[TMS Workflow] prefix_prompt 전송');
                console.log(prefixPrompt);
                console.groupEnd();
            } else {
                dinfo('prefix_prompt 전송', maskSensitive(prefixPrompt));
            }

            // API 호출
            const { projectId } = getUrlParams();
            const model = getSelectedModel();

            updateProgressMessage(progressMsg, '⏳ 작업 등록 중…');
            const taskId = await callPrefixPromptTran(projectId, requestStringId, prefixPrompt, model);

            updateProgressMessage(progressMsg, '⏳ 처리 중… (5초 간격 폴링)');
            await pollTask(taskId, {
                onProgress: (n, status, progress) => {
                    const tail = progress ? ` — ${formatTaskProgress(progress)}` : '';
                    updateProgressMessage(progressMsg, `⏳ 처리 중… [${n}차] ${status}${tail}`);
                },
            });

            updateProgressMessage(progressMsg, '⏳ 결과 조회 중…');
            const resultSnapshot = await fetchActiveResultSnapshot(requestStringId);
            if (!resultSnapshot.fetchOk) {
                throw new Error(`결과 조회 실패: 세그먼트 ${requestStringId}를 API에서 확인하지 못했습니다.`);
            }
            const rawResult = resultSnapshot.result;
            const result = sanitizeChatTranslation(rawResult);
            if (rawResult && result !== rawResult) {
                dverbose('sanitize:', { before: rawResult, after: result });
            }

            if (!result) {
                updateProgressMessage(progressMsg, '⚠️ 결과가 비어있습니다. 세그먼트 상태를 확인하세요.');
                if (isChatProgressMessageConnected(progressMsg)) {
                    progressMsg.classList.remove('tw-msg-progress');
                }
                return;
            }

            // 결과 메시지로 교체
            if (isChatProgressMessageConnected(progressMsg)) {
                progressMsg.classList.remove('tw-msg-progress');
                $('.tw-msg-content', progressMsg).textContent = result;
            }

            // v0.7.22 (#C1-P1-10): 세션을 재로딩해서 push — 그 사이에 사용자가
            //   같은 세그먼트에 새 메시지를 더 쌓았을 수 있으므로. (sendBtn은 한 번에 하나만
            //   돌아가지만, 외부 경로—batch chat seed/import—로 세션이 변경될 수 있음)
            const freshSession = getSession(requestStringId);
            freshSession.messages.push({ role: 'ai', content: result });
            setSession(requestStringId, freshSession);

            // v0.7.18 (#1): UI/segment 변경은 still 같은 세그먼트일 때만.
            //   세그먼트가 바뀐 경우는 저장만 하고 UI 갱신/segment mutation 생략.
            if (currentStringId === requestStringId) {
                requestSegment.active_result = { ...requestSegment.active_result, result };
                loadSegmentInfo(requestStringId);
                updateAdoptButton(session);
            } else {
                try { toast(`다른 세그먼트(${requestStringId})의 결과가 도착해 세션에 저장만 했습니다.`, 'info'); } catch (_) {}
                dinfo('onSend: segment changed during await — store only', { requested: requestStringId, current: currentStringId });
            }
        } catch (e) {
            if (isChatProgressMessageConnected(progressMsg)) {
                progressMsg.classList.remove('tw-msg-progress');
                $('.tw-msg-content', progressMsg).textContent = `❌ 오류: ${e.message}`;
            }
            console.error('[TMS Workflow]', e);
        } finally {
            if (isModalOwnedNode(sendBtn)) sendBtn.disabled = false;
        }
    }

    async function onResetSession() {
        if (!currentStringId) return;
        const ok = await twConfirm({
            title: '대화 이력 초기화',
            message: '현재 세그먼트의 대화 이력을 초기화하시겠습니까?\n(번역 자체는 삭제되지 않습니다)',
            danger: true,
        });
        if (!ok) return;
        clearSession(currentStringId);
        renderChatHistory();
        toast('세션 초기화됨', 'success');
    }

    // AI 메시지 인라인 액션 (셀로 적용 / 복사)
    function onChatMessageAction(e) {
        // v0.7.8 (#3): runId 태그 클릭 → review 탭 점프
        const runTag = e.target.closest('.tw-chat-runid-tag');
        if (runTag) {
            e.preventDefault();
            const runId = runTag.dataset.runId;
            if (!runId) return;
            const runs = (() => { try { return loadBatchRuns(); } catch { return {}; } })();
            if (!runs[runId]) {
                toast(`run ${runId} 가 더 이상 존재하지 않습니다 (삭제됨/만료)`, 'warn');
                return;
            }
            try {
                if (getActiveBatchRunId() !== runId) {
                    setActiveBatchRunId(runId);
                    syncBatchRunFromLs();
                }
                setMainTab('review');
                // 해당 행으로 스크롤 + flash
                const targetId = currentStringId;
                if (targetId) {
                    setTimeout(() => {
                        try { renderReviewTable._pendingFlush && renderReviewTable._pendingFlush(); } catch {}
                        const safe = (typeof CSS !== 'undefined' && CSS.escape) ? CSS.escape(String(targetId)) : String(targetId);
                        const row = $(`.tw-review-row[data-row-id="${safe}"]`, modalEl);
                        if (row) {
                            row.scrollIntoView({ block: 'center', behavior: 'smooth' });
                            row.classList.add('tw-review-row-flash');
                            setTimeout(() => row.classList.remove('tw-review-row-flash'), 1500);
                            row.focus();
                        }
                    }, 50);
                }
            } catch (err) {
                derror('runId 태그 점프 실패', err);
                toast('점프 실패: ' + err.message, 'error');
            }
            return;
        }

        const btn = e.target.closest('.tw-msg-action');
        if (!btn) return;
        const msgEl = btn.closest('.tw-msg');
        if (!msgEl || !msgEl.classList.contains('tw-msg-ai')) return;
        if (msgEl.classList.contains('tw-msg-progress')) return;
        const contentEl = $('.tw-msg-content', msgEl);
        const text = contentEl ? contentEl.textContent : '';
        if (!text) return;

        if (btn.classList.contains('tw-msg-action-copy')) {
            if (navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(text).then(
                    () => toast('복사했습니다.', 'success'),
                    () => toast('클립보드 복사 실패', 'error'),
                );
            } else {
                toast('이 환경에서는 클립보드를 사용할 수 없습니다.', 'error');
            }
            return;
        }

        // v0.7.8 (#1): override로 굳히기 — chat 결과를 review override에 영속 반영
        if (btn.classList.contains('tw-msg-action-override')) {
            if (!currentStringId) {
                toast('현재 세그먼트 ID를 알 수 없습니다.', 'error');
                return;
            }
            const session = getSession(currentStringId);
            // 우선순위: session.importedFromRunId (배치 시드된 경우) → 활성 batch run
            const runId = session.importedFromRunId || getActiveBatchRunId();
            if (!runId) {
                toast('현재 활성 batch run이 없어 override로 굳힐 수 없습니다.', 'warn');
                return;
            }
            // v0.7.21 (#B5): run에 해당 stringId가 실제로 존재하는지 검증.
            //   없으면 review 표에도 안 나타나고 후일 혼동의 원인이 됨.
            // v0.7.27 (#D1-P0-8): translations는 배열이다. hasOwnProperty(array, '12345')는
            //   id가 배열 index와 우연히 일치할 때만 true라 실제 segment id(큰 숫자)는
            //   항상 false. 유효한 세그먼트이어도 거절되는 버그였다.
            //   배열을 순회하며 normalizeId로 비교해야 올바르다.
            try {
                const runs = loadBatchRuns();
                const run = runs[runId];
                const translations = run?.phase3?.parsed?.translations || [];
                const targetId = normalizeId(currentStringId);
                const has = Array.isArray(translations) && translations.some(it => normalizeId(it?.id) === targetId);
                if (!has) {
                    toast(`run ${runId}에 세그먼트 ${currentStringId}가 없어 override로 굳힐 수 없습니다.`, 'warn');
                    return;
                }
            } catch (e) { dwarn('override gate 검증 실패', e); }
            try {
                setReviewOverride(runId, currentStringId, text);
                toast(`override로 굳혔습니다 (run ${runId})`, 'success');
                // review 탭이 열려 있으면 즉시 갱신
                if (currentMainTab === 'review') {
                    try { renderReviewTable(); } catch {}
                }
            } catch (err) {
                derror('override 굳히기 실패', err);
                toast('override 저장 실패: ' + err.message, 'error');
            }
            return;
        }

        if (btn.classList.contains('tw-msg-action-apply')) {
            if (!currentStringId) {
                toast('현재 세그먼트 ID를 알 수 없습니다.', 'error');
                return;
            }
            // v0.7.32 (#D6-P2-9): apply 경로는 strict lookup — 활성 item / focused fallback 수용 안 함.
            const textarea = findTranslationTextareaStrict(currentStringId);
            if (!textarea) {
                toast('번역 입력창을 찾지 못했습니다. 세그먼트를 먼저 클릭하세요.', 'error');
                if (navigator.clipboard?.writeText) {
                    navigator.clipboard.writeText(text).then(
                        () => toast('대신 클립보드에 복사했습니다.', 'info'),
                    );
                }
                return;
            }
            try {
                injectTextareaValue(textarea, text);
                try { clearAppliedFromBatch(currentStringId); } catch (err) { /* noop */ }
                toast('이 결과를 셀에 적용했습니다.', 'success');
            } catch (err) {
                console.error('[TMS-WF] inline apply 실패:', err);
                toast('적용 실패: ' + err.message, 'error');
            }
        }
    }

    function onAdoptTranslation() {
        const session = getSession(currentStringId);
        const last = session.messages[session.messages.length - 1];
        if (!last || last.role !== 'ai') {
            toast('AI 응답이 없어 채택할 번역이 없습니다.', 'error');
            return;
        }

        const translation = last.content;

        // 번역 입력 textarea 찾기
        // v0.7.32 (#D6-P2-9): adopt 경로도 strict lookup으로 일점 수행.
        const textarea = findTranslationTextareaStrict(currentStringId);
        if (!textarea) {
            // 원인: 사용자가 해당 세그먼트 UI를 열지 않은 상태
            toast('번역 입력창을 찾지 못했습니다. 세그먼트를 먼저 클릭하세요.', 'error');
            console.warn('[TMS-WF] 번역 입력창 탐색 실패. 시도한 전략:',
                TRANSLATION_TEXTAREA_HINTS);
            // 대안: 클립보드에 복사
            if (navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(translation).then(() => {
                    toast('대신 클립보드에 복사했습니다.', 'info');
                });
            }
            return;
        }

        // 값 주입
        try {
            injectTextareaValue(textarea, translation);
            // chat에서 채택한 순간 출처가 batch→chat으로 전환되므로 applied 기록 제거
            try { clearAppliedFromBatch(currentStringId); } catch (err) { console.warn('[TMS-WF] applied 기록 제거 실패', err); }
            toast('번역 입력창에 채웠습니다. 확인 후 저장하세요.', 'success');
            dverbose('textarea 주입 완료:', translation.slice(0, 50) + '...');
            hideModal();
        } catch (e) {
            console.error('[TMS-WF] textarea 주입 실패:', e);
            toast('번역 주입 실패: ' + e.message, 'error');
        }
    }
