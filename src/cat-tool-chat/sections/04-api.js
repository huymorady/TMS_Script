
    // ========================================================================
    // §4  API 래퍼
    // ========================================================================
    async function apiJson(url, options = {}) {
        const csrf = getCsrfToken();
        const res = await fetch(url, {
            credentials: 'same-origin',
            ...options,
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': csrf,
                'X-Requested-With': 'XMLHttpRequest',
                ...(options.headers || {}),
            },
        });

        // 컨텐츠 타입 먼저 검사. HTML 에러페이지/로그인 리다이렉트는 res.json()에서
        // SyntaxError로 터져 원인 파악이 어렵다. 명시적 메시지로 교체.
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        const isJson = contentType.includes('application/json') || contentType.includes('+json');
        if (!isJson) {
            const text = await res.text().catch(() => '');
            // 응답 본문은 maskSensitive로 요약하고 verbose 모드에서만 원문을 노출한다.
            const looksLikeLogin = /<form[^>]*login|<title[^>]*\bsign\s*in|csrf|\u767b\u5f55|\ub85c\uadf8\uc778/i.test(text);
            const hint = looksLikeLogin ? ' (로그인 세션 만료 가능성)' : '';
            const summary = maskSensitive(text);
            throw new Error(`API 응답이 JSON이 아닙니다 [${res.status}] content-type=${contentType || 'none'}${hint}: ${summary}`);
        }

        let data;
        try {
            data = await res.json();
        } catch (error) {
            // 파서 에러 메시지는 길이를 제한해 로그와 토스트 노출을 줄인다.
            throw new Error(`API JSON 파싱 실패 [${res.status}]: ${maskSensitive(error.message, { headChars: 120 })}`);
        }
        if (!res.ok || data.result === false) {
            // 서버 메시지에는 ID/path가 섞일 수 있어 마스킹한다.
            const rawMsg = data && (data.message || data.error || data.detail);
            const msgPart = rawMsg ? ` ${maskSensitive(String(rawMsg), { headChars: 160 })}` : '';
            throw new Error(`API 오류: ${res.status}${msgPart}`);
        }
        return data;
    }

    async function fetchSegmentDetail(stringId) {
        // API 계약 문서와 맞춰 URL/DOM에서 온 ID를 모두 엄격 검증한다.
        //   parseInt 단독 사용은 "123abc"를 123으로 통과시키므로 API 호출 전에 차단.
        const params = getUrlParams();
        const requestStringId = parseRequiredInt(stringId, 'stringId');
        const projectId = parseRequiredInt(params.projectId, 'projectId');
        const fileId = parseRequiredInt(params.fileId, 'fileId');
        const languageId = parseRequiredInt(params.languageId, 'languageId');
        const url = `/api/translate/strings/?id=${requestStringId}&project=${projectId}&target_language=${languageId}&file=${fileId}`;
        const data = await apiJson(url);
        const seg = data.data?.[0] || null;
        // 서버 응답이 요청한 stringId와 다른 세그먼트면 폐기.
        //   nonce echo 가 없는 환경에서 stale/cross response 의 1차 방어선.
        const segId = seg?.id ?? seg?.string_id ?? seg?.stringId;
        if (segId != null && String(segId) !== String(requestStringId)) {
            dwarn('fetchSegmentDetail: id 불일치 — 응답 폐기', { requested: requestStringId, got: segId });
            return null;
        }
        return seg;
    }

    async function callPrefixPromptTran(projectId, stringId, prefixPrompt, model) {
        const projectNum = parseRequiredInt(projectId, 'projectId');
        const stringNum = parseRequiredInt(stringId, 'stringId');
        const languageId = parseRequiredInt(getUrlParams().languageId, 'languageId');
        const data = await apiJson(
            `/api/translate/projects/${projectNum}/prefix_prompt_tran/`,
            {
                method: 'POST',
                body: JSON.stringify({
                    language_id_list: [languageId],
                    string_id_list: [stringNum],
                    prefix_prompt: prefixPrompt,
                    is_associated: true,
                    model,
                }),
            }
        );
        return data.data.task_id;
    }

    // task_results.result 필드는 이중 인코딩된 JSON 문자열. {TOTAL, SUCCESS, FAILURE, PROCESS} 구조.
    // PROCESS는 실시간 완료 카운터(2026-04-23 레퍼런스 확정). STARTED 시점에도 그값이 채워져 온다.
    function parseTaskProgress(rawResult) {
        if (!rawResult || typeof rawResult !== 'string') return null;
        try {
            const parsed = JSON.parse(rawResult);
            if (parsed == null || typeof parsed !== 'object') return null;
            const total = Number(parsed.TOTAL);
            const processed = Number(parsed.PROCESS);
            if (!Number.isFinite(total) || total <= 0) return null;
            const safeProcessed = Number.isFinite(processed) ? Math.max(0, processed) : 0;
            const percent = Math.min(100, Math.round((safeProcessed / total) * 100));
            return {
                processed: safeProcessed,
                total,
                percent,
                success: Number.isFinite(Number(parsed.SUCCESS)) ? Number(parsed.SUCCESS) : null,
                failure: Number.isFinite(Number(parsed.FAILURE)) ? Number(parsed.FAILURE) : null,
            };
        } catch (_e) {
            return null;
        }
    }

    function formatTaskProgress(progress) {
        if (!progress) return '';
        return `${progress.processed}/${progress.total} (${progress.percent}%)`;
    }

    function formatTaskFailureTraceback(traceback) {
        const text = traceback == null ? '' : String(traceback);
        if (!text.trim()) return '알 수 없음';
        return maskSensitive(text, { headChars: 0, force: true });
    }

    async function pollTask(taskId, { maxAttempts = 20, interval = 5000, onProgress } = {}) {
        for (let i = 0; i < maxAttempts; i++) {
            await sleep(interval);
            const data = await apiJson(`/api/translate/task_results/${taskId}/`);
            const status = data.data.status;
            const progress = parseTaskProgress(data.data.result);
            if (onProgress) onProgress(i + 1, status, progress);
            if (status === 'SUCCESS') return data.data;
            if (status === 'FAILURE') {
                if (data.data.traceback) dverbose('pollTask FAILURE traceback raw', { taskId, traceback: data.data.traceback });
                throw new Error(`작업 실패: ${formatTaskFailureTraceback(data.data.traceback)}`);
            }
        }
        const totalSec = Math.round((maxAttempts * interval) / 1000);
        throw new Error(`폴링 시간 초과 (${totalSec}초, ${maxAttempts}회 시도)`);
    }

    async function fetchActiveResult(stringId) {
        const snapshot = await fetchActiveResultSnapshot(stringId);
        return snapshot.result;
    }

    async function fetchActiveResultSnapshot(stringId) {
        const seg = await fetchSegmentDetail(stringId);
        if (!seg) return { fetchOk: false, result: '' };
        return { fetchOk: true, result: seg?.active_result?.result || '' };
    }

    // chat 단건 결과 보수적 사니타이즈.
    // 실측된 LLM 오염 패턴 (레퍼런스 주의사항 #1):
    //   - 코드펜스 감싸기: \`\`\`...\`\`\` 또는 \`\`\`lang\n...\n\`\`\`
    //   - 양끝 따옴표: " " “ ” ‘ ’ 「 」
    //   - 양끝 마크다운 볼드/이탈릭: ** ... **, * ... *, _ ... _
    //   - 첨머의 "번역:", "번역 결과:" 같은 라벨 한 줄
    // batch 결과(JSON 원본 등)에는 적용하지 않음. chat 단일 세그먼트 경로에서만 호출.
    function sanitizeChatTranslation(raw) {
        if (typeof raw !== 'string') return '';
        let s = raw.trim();
        if (!s) return s;
        // 1) 코드펜스 풀기 (양끝에 있을 때만)
        const fence = s.match(/^```(?:[\w-]+)?\s*\n?([\s\S]*?)\n?```$/);
        if (fence) s = fence[1].trim();
        // 2) 앞의 "번역(문|결과)?\s*[:：]\s*" 라벨 한 줄 제거 (레이블 뒤가 비었으면 다음 줄로 넓혀)
        s = s.replace(/^\s*번역(?:문|결과)?\s*[:：]\s*\n?/, '').trim();
        // 3) 양끝 마크다운 볼드/이탈릭/밑줄 (양쪽이 짝이 맞을 때만)
        const wraps = [
            ['**', '**'], ['*', '*'], ['__', '__'], ['_', '_'],
        ];
        for (let pass = 0; pass < 2; pass++) {
            for (const [open, close] of wraps) {
                if (s.length > open.length + close.length
                    && s.startsWith(open) && s.endsWith(close)) {
                    const inner = s.slice(open.length, -close.length);
                    // 내부에 같은 마커가 또 있으면 의미 있는 마크일 가능성 — 풀지 않음
                    if (!inner.includes(open)) s = inner.trim();
                }
            }
        }
        // 4) 양끝 따옴표 한 겨어만 제거 (짝 맞는 경우)
        const quotePairs = [
            ['"', '"'], ["'", "'"], ['“', '”'], ['‘', '’'], ['「', '」'], ['『', '』'],
        ];
        for (const [open, close] of quotePairs) {
            if (s.length > 1 && s.startsWith(open) && s.endsWith(close)) {
                const inner = s.slice(open.length, -close.length);
                if (!inner.includes(open) && !inner.includes(close)) s = inner.trim();
            }
        }
        return s;
    }
