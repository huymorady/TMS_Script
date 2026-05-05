  // ═══════════════════════════════════════
  //  AI 맞춤법 검수 — 유틸 (v5.0)
  // ═══════════════════════════════════════

  /** CSRF 토큰 추출 */
  function getCsrfToken() {
    const m = document.cookie.match(/csrftoken=([^;]+)/);
    if (!m) throw new Error('csrftoken 쿠키 없음 (로그인 필요)');
    return m[1];
  }
  /** URL hash 의 query 파라미터 추출 */
  function getUrlParams() {
    const hash = location.hash || '';
    const queryStart = hash.indexOf('?');
    const queryStr = queryStart >= 0 ? hash.slice(queryStart + 1) : '';
    const p = new URLSearchParams(queryStr);
    return {
      projectId: p.get('projectId'),
      languageId: p.get('languageId'),
      fileId: p.get('fileId'),
    };
  }

  /** CSRF 자동 부착 fetch wrapper */
  async function apiJson(url, options = {}) {
    const opts = {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'X-CSRFToken': getCsrfToken(),
        ...(options.headers || {}),
      },
      ...options,
    };
    const r = await fetch(url, opts);
    const text = await r.text();
    let json;
    try { json = JSON.parse(text); } catch { json = { raw: text }; }
    if (!r.ok) {
      console.error(`${LOG_PREFIX} HTTP ${r.status}`, url, json);
      throw new Error(`API 실패: ${r.status} ${url}`);
    }
    return json;
  }

  /** 모델 목록 조회 (24시간 캐싱) */
  async function fetchModelList() {
    try {
      const cached = sessionStorage.getItem(MODEL_CACHE_KEY);
      if (cached) {
        const { models, timestamp } = JSON.parse(cached);
        if (Date.now() - timestamp < MODEL_CACHE_TTL_MS) {
          return models;
        }
      }
    } catch (_) {/* 캐시 손상 시 재조회 */}

    const data = await apiJson('/api/translate/model_list/');
    const models = data.data || [];
    sessionStorage.setItem(MODEL_CACHE_KEY, JSON.stringify({
      models,
      timestamp: Date.now(),
    }));
    return models;
  }

  /** 세그먼트 상세 조회 */
  async function fetchSegmentDetail(segId) {
    const { projectId, languageId, fileId } = getUrlParams();
    const url = `/api/translate/strings/?id=${segId}&project=${projectId}&target_language=${languageId}&file=${fileId}`;
    const data = await apiJson(url);
    return data.data?.[0] || null;
  }

  /** prefix_prompt_tran/ 호출 */
  async function callPrefixPromptTran({ projectId, languageId, stringId, prompt, model }) {
    const data = await apiJson(`/api/translate/projects/${projectId}/prefix_prompt_tran/`, {
      method: 'POST',
      body: JSON.stringify({
        language_id_list: [languageId],
        string_id_list: [stringId],
        prefix_prompt: prompt,
        is_associated: false,
        model,
      }),
    });
    return data.data?.task_id;
  }

  /** task_results/ 폴링 */
  async function pollTask(taskId, onProgress) {
    for (let i = 0; i < POLL_MAX_ATTEMPTS; i++) {
      await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
      const r = await apiJson(`/api/translate/task_results/${taskId}/`);
      const status = r.data?.status;
      let counter = {};
      try { counter = JSON.parse(r.data?.result || '{}'); } catch {}
      if (onProgress) onProgress({ attempt: i + 1, status, counter });
      if (status === 'SUCCESS') return r.data;
      if (status === 'FAILURE') {
        throw new Error(`작업 실패: ${r.data?.traceback || '알 수 없음'}`);
      }
    }
    throw new Error('폴링 타임아웃 (2분 초과)');
  }

  /** 백업본을 results_active/ 로 POST 하여 복원 */
  async function restoreSegment(backup) {
    await apiJson('/api/translate/results_active/', {
      method: 'POST',
      body: JSON.stringify({
        language: backup.languageId,
        result: backup.result,
        translator_type: backup.translator_type,
        belong_to: backup.segId,
      }),
    });
  }

  /** DOM 마지막 세그먼트의 string_id 추출 (data-key 기반) */
  function getLastSegmentId() {
    const items = document.querySelectorAll('.string-item');
    if (items.length === 0) {
      throw new Error('세그먼트가 화면에 없습니다.');
    }
    const lastEl = items[items.length - 1];
    const dataKey = lastEl.getAttribute('data-key') || '';
    const m = dataKey.match(/stringItem(\d+)/);
    if (!m) {
      throw new Error(`data-key 패턴 미일치: "${dataKey}"`);
    }
    return parseInt(m[1], 10);
  }
