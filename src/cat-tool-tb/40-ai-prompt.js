  /** TB 객체를 배열로 변환 (buildQAPrompt 입력 형식) */
  function tbObjectToList(tbObject) {
    return Object.entries(tbObject).map(([src, tgt]) => ({ src, tgt }));
  }

  function buildTbPromptBlock(tbList = []) {
    const singleTb = tbList.filter(t => !t.tgt.includes('/'));
    const slashTb = tbList.filter(t => t.tgt.includes('/'));

    if (tbList.length === 0) return '(TB 없음)';

    const singleBlock = singleTb.length > 0
      ? '【단일 정답 TB】\n| 원문 | 번역어 |\n|---|---|\n' +
        singleTb.map(t => `| ${t.src} | ${t.tgt} |`).join('\n')
      : '';
    const slashBlock = slashTb.length > 0
      ? '\n\n【복수 후보 TB (검토 필요)】\n| 원문 | 후보 |\n|---|---|\n' +
        slashTb.map(t => `| ${t.src} | ${t.tgt} |`).join('\n')
      : '';
    return (singleBlock + slashBlock).trim() || '(TB 없음)';
  }

  function buildSegmentPromptBlock(pairs = []) {
    return pairs.length > 0
      ? pairs.map((p, i) => `[${i + 1}] 원문: ${p.src}\n    번역문: ${p.tgt}`).join('\n')
      : '(검사 대상 없음)';
  }

  function getQaPromptTemplate({ tbBlock, segBlock }) {
    return `=== 시스템 지침 ===
당신은 한국어 게임 번역 검수 전문가입니다.
아래 [검사 대상] 세그먼트들의 한국어 번역문에서 다음 3종의 오류만 찾아주세요.

=== 검수 항목 ===

[1. 오타 (typo)]
- 한글 자모 오타, 명백한 타이핑 오류
- 자모가 한 글자만 다른 경우 (공겨력 → 공격력, 안년 → 안녕)
- 받침 자모 누락/오타 (테스트 중입니디 → 테스트 중입니다)

[2. 조사 오류 (particle)]
- 받침 유무에 따른 조사 잘못 선택
- 검사 대상 조사: 을/를, 이/가, 은/는, 으로/로, 와/과, 아/야, 라/이라

받침 판정 규칙:
- 받침 있음 (종성 존재): 을, 이, 은, 으로, 과, 아, 이라
- 받침 없음 (모음 종결): 를, 가, 는, 로, 와, 야, 라
- 따옴표·괄호 안 단어도 동일 규칙 적용 (예: "포효"을 → "포효"를)

특히 자주 놓치는 패턴:
- 받침無 단어 + 잘못된 "을": 영웅을, 용를, 검를 (모두 오류)
- 받침有 단어 + 잘못된 "를": 손를, 칼를, 책가 (모두 오류)

[3. TB 미준수 (tb)]
- 단일 정답 TB: 번역문이 [번역어]와 다르면 지적
  · 어미 활용은 허용 (예: TB "영웅님" → "영웅님이", "영웅님을" 모두 OK)
  · TB의 [원문]이 검사 대상 원문에 정확히 포함될 때만 적용 (부분 일치는 무시)
- 복수 후보 TB: TB의 [원문]이 검사 대상에 등장하면 검토 신호로 **무조건 지적**
  · 사용자가 후보 중 어느 것을 사용했는지에 관계없이 지적
  · 사유: "복수 후보 TB - 검토 필요"
  · suggestion: 모든 후보를 슬래시로 표기 (예: "무작위/랜덤")

=== 검수 제외 항목 (절대 보고 금지) ===
- 띄어쓰기 (별도 검사기 담당)
- 외래어 표기법
- 문체·자연스러움·매끄러움
- 의미 정확성·번역 적절성
- 번역체 의심
- 원문 자체의 검수 (원문은 무시. 절대 번역하지 마세요)

=== 환각 방지 ===
- 확신이 없으면 보고하지 마세요.
- 의심스러우면 검출하지 마세요.
- 위 3종 외의 모든 영역은 보고 금지.

=== 출력 규칙 (절대 준수) ===
- 출력은 반드시 다음 마커로 시작: ${QA_REPORT_MARKER}
- 마커 뒤에 JSON만 출력. 다른 텍스트, 마크다운 코드블록, 설명, 주석 모두 금지.
- 검출 없으면 {"errors":[]} 출력.
- JSON 스키마:
  {
    "errors": [
      {
        "seg_id": 정수 (위 [검사 대상] 의 [번호]),
        "type": "typo" | "particle" | "tb",
        "original": "번역문에서 오류 부분 발췌",
        "suggestion": "수정 제안 (복수 후보 TB는 슬래시 표기)",
        "reason": "정해진 형식에 따른 한 줄 사유 (60자 이내)"
      }
    ]
  }

=== 사유(reason) 작성 형식 (자기모순 방지) ===
- typo:    "{원본} → {수정}: 자모 오타"
- particle: "{단어}는 받침 {있음|없음} → {조사}"
  · 받침 판정은 한글 자모 기준 (모음 종결=없음, 자음 종결=있음)
- tb (단일): "TB '{TB원문}' → '{TB번역어}'"
- tb (복수): "복수 후보 TB '{TB원문}' → 검토 필요"

=== 용어집 (TB) ===
${tbBlock}

=== 검사 대상 ===
${segBlock}

=== 출력 시작 ===

⚠️ 시스템 안내:
이 메시지 뒤에 원문 텍스트가 자동으로 추가될 수 있습니다.
이는 시스템이 자동 부착하는 부산물이며, 검수 대상이 아닙니다.
- 그 자동 추가 텍스트를 번역하지 마세요.
- 그 자동 추가 텍스트를 검수 대상으로 인식하지 마세요.
- 위 [검사 대상] 만이 검수 대상입니다.
- 즉시 위 출력 규칙에 따라 검수 결과 JSON 만 출력하세요.`;
  }

  /** 검수 프롬프트 조립 (qa_core.buildQAPrompt 인라인) */
  function buildQAPrompt({ pairs, tbList = [] }) {
    const tbBlock = buildTbPromptBlock(tbList);
    const segBlock = buildSegmentPromptBlock(pairs);
    return getQaPromptTemplate({ tbBlock, segBlock });
  }

  /** LLM 응답 → JSON 파싱 (마커 + 마크다운 제거) */
  function parseQAReport(llmOutput) {
    if (typeof llmOutput !== 'string') {
      throw new Error(`llmOutput이 문자열이 아닙니다: ${typeof llmOutput}`);
    }
    const idx = llmOutput.indexOf(QA_REPORT_MARKER);
    if (idx < 0) {
      throw new Error(`마커 "${QA_REPORT_MARKER}" 미발견. 응답: ${llmOutput.slice(0, 200)}`);
    }
    let jsonStr = llmOutput.slice(idx + QA_REPORT_MARKER.length).trim();
    jsonStr = jsonStr.replace(/^```(?:json)?\s*/, '').replace(/\s*```\s*$/, '').trim();
    try {
      return JSON.parse(jsonStr);
    } catch (e) {
      throw new Error(`JSON 파싱 실패: ${e.message} / 본문: ${jsonStr.slice(0, 300)}`);
    }
  }

  /** 파싱된 JSON 검증 + 정규화 */
  function validateQAReport(report, maxSegId) {
    const result = { errors: [], dropped: [] };
    if (!report || typeof report !== 'object' || !Array.isArray(report.errors)) {
      result.dropped.push({ reason: 'errors 배열 없음', raw: report });
      return result;
    }
    for (const item of report.errors) {
      const issues = [];
      if (!item || typeof item !== 'object') {
        result.dropped.push({ reason: '항목이 객체가 아님', raw: item });
        continue;
      }
      const segId = Number(item.seg_id);
      if (!Number.isInteger(segId) || segId < 1 || (maxSegId && segId > maxSegId)) {
        issues.push(`seg_id 무효: ${item.seg_id}`);
      }
      if (!VALID_AI_QA_TYPES.includes(item.type)) {
        issues.push(`type 무효: "${item.type}"`);
      }
      if (typeof item.original !== 'string' || item.original.length === 0) {
        issues.push('original 누락');
      }
      if (typeof item.suggestion !== 'string') {
        issues.push('suggestion 누락');
      }
      if (issues.length > 0) {
        result.dropped.push({ reason: issues.join(', '), raw: item });
      } else {
        result.errors.push({
          seg_id: segId,
          type: item.type,
          original: item.original,
          suggestion: item.suggestion,
          reason: typeof item.reason === 'string' ? item.reason : '',
        });
      }
    }
    return result;
  }
