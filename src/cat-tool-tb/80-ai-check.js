  // ═══════════════════════════════════════
  //  AI 맞춤법 검수 — 메인 흐름 (v5.0)
  // ═══════════════════════════════════════

  /** 모델 드롭다운 초기화 (1회) */
  let modelDropdownReady = false;
  async function setupModelDropdown() {
    if (modelDropdownReady) return;
    const select = document.getElementById('cat-tb-ai-model');
    select.innerHTML = '<option>로딩 중...</option>';
    try {
      const models = await fetchModelList();
      if (!models || models.length === 0) {
        select.innerHTML = `<option value="${DEFAULT_MODEL}">${DEFAULT_MODEL}</option>`;
      } else {
        select.innerHTML = models.map(m =>
          `<option value="${escapeHtml(m)}"${m === DEFAULT_MODEL ? ' selected' : ''}>${escapeHtml(m)}</option>`
        ).join('');
      }
      modelDropdownReady = true;
    } catch (e) {
      console.warn(`${LOG_PREFIX} 모델 목록 조회 실패, 기본값 사용:`, e);
      select.innerHTML = `<option value="${DEFAULT_MODEL}">${DEFAULT_MODEL}</option>`;
      modelDropdownReady = true;
    }
  }

  /** AI 상태 업데이트 헬퍼 */
  function setAIStatus(text, kind = '') {
    const el = document.getElementById('cat-tb-ai-status');
    el.textContent = text;
    el.className = '';
    if (kind) el.classList.add(kind);
  }

  /** 페이지 이탈 차단 (검수 진행 중) */
  function beforeUnloadGuard(e) {
    e.preventDefault();
    e.returnValue = 'AI 맞춤법 검수가 진행 중입니다. 지금 떠나면 마지막 세그먼트가 복원되지 않을 수 있습니다.';
  }

  function getSelectedAiModel() {
    return document.getElementById('cat-tb-ai-model').value || DEFAULT_MODEL;
  }

  function collectAiCheckTargets() {
    const pairs = getSegmentPairs();
    if (pairs.length === 0) {
      setAIStatus('검사할 세그먼트가 없습니다', 'error');
      return null;
    }

    const targetPairs = pairs.slice(0, -1)
      .filter(p => p.targetText.trim().length > 0)
      .map(p => ({
        segNum: p.segNum,
        src: p.sourceText,
        tgt: p.targetText,
        originEl: p.originEl,
        textarea: p.textarea,
      }));

    if (targetPairs.length === 0) {
      setAIStatus('번역문이 있는 세그먼트가 없습니다 (마지막 세그먼트 제외 시)', 'error');
      return null;
    }
    return { pairs, targetPairs, lastSegId: getLastSegmentId() };
  }

  function confirmLargeAiCheck(targetCount) {
    if (targetCount <= MAX_PAIRS_WARNING) return true;
    return confirm(
      `검사 대상이 ${targetCount}개입니다.\n` +
      `시간이 오래 걸리고 LLM 응답 안정성이 떨어질 수 있습니다.\n\n` +
      `진행할까요?`
    );
  }

  async function createAiCheckBackup(lastSegId) {
    const seg = await fetchSegmentDetail(lastSegId);
    if (!seg) {
      setAIStatus('마지막 세그먼트 조회 실패', 'error');
      return null;
    }
    const { languageId } = getUrlParams();
    return {
      segId: lastSegId,
      languageId: parseInt(languageId, 10),
      result: seg.active_result?.result || '',
      translator_type: seg.active_result?.translator_type ?? 2,
    };
  }

  function confirmAiCheckRun({ pairs, targetPairs, model, backup }) {
    const preview = backup.result.slice(0, 60) || '(빈 번역)';
    return confirm(
      `🤖 AI 맞춤법 검수를 시작합니다.\n\n` +
      `• 검사 대상: ${targetPairs.length}개 세그먼트\n` +
      `• 모델: ${model}\n` +
      `• 임시 사용(dummy) 세그먼트: #${pairs.length} (ID ${backup.segId}) — 검사 대상에서 제외됨\n` +
      `• 임시 세그먼트의 현재 번역문은 일시적으로 변경되었다가 자동 복원됩니다.\n\n` +
      `현재 번역문: ${preview}${backup.result.length > 60 ? '...' : ''}\n\n` +
      `진행할까요?`
    );
  }

  function startAiCheckUi(btn, backup) {
    aiQAState.inProgress = true;
    aiQAState.backupForRestore = backup;
    btn.disabled = true;
    window.addEventListener('beforeunload', beforeUnloadGuard);
    persistAiBackup(backup);
  }

  function finishAiCheckUi(btn) {
    aiQAState.inProgress = false;
    btn.disabled = false;
    window.removeEventListener('beforeunload', beforeUnloadGuard);
  }

  function persistAiBackup(backup) {
    sessionStorage.setItem(SESSION_BACKUP_KEY, JSON.stringify(backup));
    console.warn(`${LOG_PREFIX} 백업 저장. 복원 실패 시:`, backup);
  }

  async function executeAiCheckTask({ targetPairs, backup, model }) {
    const tbList = tbObjectToList(extractTbTerms());
    const prompt = buildQAPrompt({ pairs: targetPairs, tbList });
    console.log(`${LOG_PREFIX} 프롬프트 길이: ${prompt.length}자`);

    setAIStatus('호출 중...', 'running');
    const { projectId } = getUrlParams();
    const taskId = await callPrefixPromptTran({
      projectId,
      languageId: backup.languageId,
      stringId: backup.segId,
      prompt,
      model,
    });

    await pollTask(taskId, ({ attempt, status, counter }) => {
      const proc = counter.PROCESS ?? '?';
      const total = counter.TOTAL ?? '?';
      setAIStatus(`폴링 ${attempt}회: ${status} (${proc}/${total})`, 'running');
    });

    setAIStatus('결과 추출 중...', 'running');
    const segDetail = await fetchSegmentDetail(backup.segId);
    return segDetail?.active_result?.result || '';
  }

  function extractAndValidateAiReport(llmOutput, targetPairs) {
    console.log(`${LOG_PREFIX} LLM 원본 응답:`, llmOutput);
    const report = parseQAReport(llmOutput);
    const validated = validateQAReport(report, targetPairs.length);
    if (validated.dropped.length > 0) {
      console.warn(`${LOG_PREFIX} 검증 실패 항목 ${validated.dropped.length}건:`, validated.dropped);
    }
    return validated;
  }

  function mapAiReportToIssues(errors, targetPairs) {
    return errors.map(e => {
      const targetPair = targetPairs[e.seg_id - 1];
      if (!targetPair) {
        console.warn(`${LOG_PREFIX} seg_id ${e.seg_id} 매핑 실패`);
        return null;
      }
      return {
        segNum: targetPair.segNum,
        originEl: targetPair.originEl,
        textarea: targetPair.textarea,
        type: AI_QA_LABELS[e.type] || e.type,
        original: e.original,
        suggestion: e.suggestion,
        reason: e.reason,
      };
    }).filter(Boolean);
  }

  async function restoreAndVerifyBackup(backup) {
    setAIStatus('복원 중...', 'running');
    await restoreSegment(backup);
    const segAfter = await fetchSegmentDetail(backup.segId);
    const restoredText = segAfter?.active_result?.result || '';
    if (restoredText !== backup.result) {
      throw new Error('복원 후 번역문 불일치');
    }
    clearAiBackup();
  }

  function clearAiBackup() {
    sessionStorage.removeItem(SESSION_BACKUP_KEY);
    aiQAState.backupForRestore = null;
  }

  async function handleAiCheckError(err, backup) {
    console.error(`${LOG_PREFIX} AI 검수 오류:`, err);
    setAIStatus(`❌ 오류: ${err.message}`, 'error');
    try {
      await restoreSegment(backup);
      const segAfter = await fetchSegmentDetail(backup.segId);
      if ((segAfter?.active_result?.result || '') === backup.result) {
        clearAiBackup();
        console.log(`${LOG_PREFIX} 에러 후 복원 성공`);
      } else {
        showRecoveryUI(backup);
      }
    } catch (restoreErr) {
      console.error(`${LOG_PREFIX} 복원 실패:`, restoreErr);
      showRecoveryUI(backup);
    }
  }

  /** AI 검수 메인 함수 */
  async function runAICheck() {
    if (aiQAState.inProgress) {
      console.warn(`${LOG_PREFIX} 이미 진행 중`);
      return;
    }

    const btn = document.getElementById('cat-tb-ai-run');
    const model = getSelectedAiModel();
    const targetInfo = collectAiCheckTargets();
    if (!targetInfo || !confirmLargeAiCheck(targetInfo.targetPairs.length)) return;

    const backup = await createAiCheckBackup(targetInfo.lastSegId);
    if (!backup || !confirmAiCheckRun({ ...targetInfo, model, backup })) return;

    startAiCheckUi(btn, backup);
    try {
      const llmOutput = await executeAiCheckTask({ targetPairs: targetInfo.targetPairs, backup, model });
      const validated = extractAndValidateAiReport(llmOutput, targetInfo.targetPairs);
      aiQAState.issues = mapAiReportToIssues(validated.errors, targetInfo.targetPairs);
      await restoreAndVerifyBackup(backup);
      setAIStatus(`✅ 검수 완료 — ${aiQAState.issues.length}건 검출 (${targetInfo.targetPairs.length}개 검사)`, 'success');
      displayQA();
      if (window.catToast) window.catToast(`🤖 AI 검수: ${aiQAState.issues.length}건 검출`);
    } catch (err) {
      await handleAiCheckError(err, backup);
    } finally {
      finishAiCheckUi(btn);
    }
  }

  /** 복원 실패 시 수동 복구 UI */
  function showRecoveryUI(backup) {
    const ctrls = document.getElementById('cat-tb-ai-controls');
    let recover = document.getElementById('cat-tb-ai-recover');
    if (!recover) {
      recover = document.createElement('div');
      recover.id = 'cat-tb-ai-recover';
      ctrls.appendChild(recover);
    }
    recover.innerHTML = `
      ⚠️ <strong>마지막 세그먼트 복원 실패</strong><br>
      세그먼트 ID: ${backup.segId}<br>
      백업본 길이: ${backup.result.length}자 (콘솔 로그 + sessionStorage 보관)<br>
      <button id="cat-tb-ai-recover-btn">수동 복구 시도</button>
      <button id="cat-tb-ai-recover-dismiss">닫기 (수동 처리)</button>
    `;
    document.getElementById('cat-tb-ai-recover-btn').addEventListener('click', async () => {
      try {
        await restoreSegment(backup);
        clearAiBackup();
        recover.remove();
        setAIStatus('✅ 수동 복구 성공', 'success');
      } catch (e) {
        console.error(`${LOG_PREFIX} 수동 복구 실패:`, e);
        recover.querySelector('#cat-tb-ai-recover-btn').textContent = '재시도';
      }
    });
    document.getElementById('cat-tb-ai-recover-dismiss').addEventListener('click', () => {
      recover.remove();
    });
  }

  /** 페이지 진입 시 미완 백업 감지 */
  function checkPendingBackup() {
    const stored = sessionStorage.getItem(SESSION_BACKUP_KEY);
    if (!stored) return;
    try {
      const backup = JSON.parse(stored);
      console.warn(`${LOG_PREFIX} 미완 백업 감지:`, backup);
      // QA 탭 열린 후 표시되도록 상태 보관
      aiQAState.backupForRestore = backup;
    } catch (_) {
      sessionStorage.removeItem(SESSION_BACKUP_KEY);
    }
  }
  checkPendingBackup();
