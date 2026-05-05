  /**
   * 마크다운 표 행을 셀로 분할 (이스케이프된 \| 처리)
   *
   * 마크다운에서 셀 안에 리터럴 | 문자를 넣을 때 \|로 이스케이프함.
   * 단순 split('|')은 이를 셀 구분자로 잘못 처리해서 셀 개수가 어긋남.
   * 트릭: split 전에 \|를 placeholder로 치환하고, split 후 다시 복원.
   */
  function splitCells(line) {
    const PLACEHOLDER = '\u0000'; // null 문자 — 일반 텍스트에 등장하지 않음
    const escaped = line.replace(/\\\|/g, PLACEHOLDER);
    const cells = escaped
      .split('|')
      .map(c => c.trim().replace(new RegExp(PLACEHOLDER, 'g'), '|'));
    if (cells[0] === '') cells.shift();
    if (cells[cells.length - 1] === '') cells.pop();
    return cells;
  }

  /**
   * 마크다운 표 셀 값을 정리:
   *  1) 양 끝의 따옴표 제거 ("..." 또는 '...')
   *  2) 셀 안의 엑셀 CSV 이스케이프 해제 ("" → ")
   *
   * 엑셀에서 셀 안에 따옴표가 있을 때 셀 전체가 "..."로 감싸지고
   * 내부 "는 ""로 이스케이프됨. 이걸 LLM이 마크다운으로 변환할 때 그대로
   * 남겨버리는 경우가 있어서, CAT 원문(단일 따옴표 사용)과 매칭이 깨짐.
   * 예) <link=""store?{{X}}""> → <link="store?{{X}}">
   */
  function unescapeCell(s) {
    if (!s) return s;
    let result = s;
    if (result.length >= 2) {
      const first = result[0];
      const last = result[result.length - 1];
      if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
        result = result.slice(1, -1);
      }
    }
    // 엑셀 CSV "" → " 디이스케이프
    result = result.replace(/""/g, '"');
    return result;
  }

  /**
   * 텍스트 정규화 (매칭용 키 생성)
   *
   * 다음 변형들을 모두 같은 키로 흡수해서 매칭 성공률을 높임:
   *  - <br> ↔ \n 통일
   *  - \r\n / \r → \n 통일
   *  - 빈 줄(연속된 \n) 압축 — 엑셀 원본의 <br>+\n 이중 줄바꿈 대응
   *  - 각 줄의 양 끝 공백 제거 — 엑셀 셀의 들여쓰기 공백, 줄 끝 trailing space 대응
   *  - 빈 줄 자체는 제거
   *
   * 단어 사이 공백은 보존 (의도적 차이를 흡수하지 않음)
   */
  function normalize(text) {
    return text
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .map(line => line.trim())
      .filter(line => line)
      .join('\n');
  }

  /**
   * 헤더 셀에서 괄호 안 부가정보를 제거하고 별칭과 비교
   * 예) "원문 (zh-CN)"  → "원문"     → SOURCE 매칭
   *     "최종 수정안 (ko-KR)" → "최종 수정안" → TARGET 매칭
   *     "번역문"        → "번역문"   → TARGET 매칭
   *
   * 괄호는 반각 () 와 전각 () 모두 인식.
   * 공백은 모두 단일 공백으로 압축한 뒤 양 끝 trim.
   */
  function matchHeaderAlias(cell, aliases) {
    if (!cell) return false;
    const normalized = cell
      .replace(/[\(（][^)）]*[\)）]/g, '') // 괄호와 그 내용 제거 (반각/전각 모두)
      .replace(/\s+/g, ' ')
      .trim();
    return aliases.some(alias => normalized === alias);
  }

  /**
   * 텍스트를 단락으로 분할.
   * - <br>과 \n은 모두 줄바꿈 효과를 가짐
   * - 줄바꿈 효과가 ≥ 2 연속이면 단락 경계 (즉 "빈 줄" 발생)
   * - 단락 안의 <br>은 보존, 단락 사이의 separator도 원본 그대로 보존
   *
   * 반환: [{ text, separatorAfter }, ...]
   *   - text: 단락 본문 (단락 내부 <br>과 \n 그대로)
   *   - separatorAfter: 다음 단락까지의 구분자 (마지막 단락은 끝 trailing 또는 '')
   */
  function parseParagraphs(text) {
    const tempText = String(text || '').replace(/<br\s*\/?>/gi, '<<BR>>');

    // 토큰화
    const tokens = [];
    let i = 0;
    while (i < tempText.length) {
      if (tempText.startsWith('<<BR>>', i)) {
        tokens.push({ type: 'BR' });
        i += 6;
      } else if (tempText[i] === '\n') {
        tokens.push({ type: 'NL' });
        i += 1;
      } else if (tempText[i] === '\r') {
        i += 1;
      } else {
        let buf = '';
        while (i < tempText.length && !tempText.startsWith('<<BR>>', i) && tempText[i] !== '\n' && tempText[i] !== '\r') {
          buf += tempText[i];
          i += 1;
        }
        tokens.push({ type: 'TEXT', raw: buf });
      }
    }

    // 단락 분할
    const paragraphs = [];
    let currentText = '';
    let buffer = '';
    let bufferLineBreaks = 0;

    function commitBuffer() {
      if (currentText && bufferLineBreaks >= 2) {
        paragraphs.push({ text: currentText, separatorAfter: buffer });
        currentText = '';
      } else if (currentText) {
        currentText += buffer;
      }
      buffer = '';
      bufferLineBreaks = 0;
    }

    for (const tok of tokens) {
      if (tok.type === 'TEXT') {
        if (tok.raw.trim() === '') {
          buffer += tok.raw;
        } else {
          if (buffer || bufferLineBreaks > 0) commitBuffer();
          currentText += tok.raw;
        }
      } else if (tok.type === 'BR') {
        buffer += '<<BR>>';
        bufferLineBreaks += 1;
      } else if (tok.type === 'NL') {
        buffer += '\n';
        bufferLineBreaks += 1;
      }
    }

    if (currentText) paragraphs.push({ text: currentText, separatorAfter: buffer });

    return paragraphs.map(p => ({
      text: p.text.replace(/<<BR>>/g, '<br>'),
      separatorAfter: p.separatorAfter.replace(/<<BR>>/g, '<br>'),
    }));
  }

  /**
   * 원문의 <br>/줄 구조에 맞춰 번역문을 변환
   *
   * 1) 원문에 <br>이 노출되어 있지 않으면 → <br> → \n 변환 (기존 동작)
   *
   * 2) 원문에 <br>이 노출되어 있으면:
   *    a) 단락 개수가 일치 → 단락 인덱스 매핑
   *       각 번역문 단락 사이에 원문 단락 사이의 separator를 그대로 삽입
   *       → 원문 패턴(<br>, <br><br>, 빈 줄 위치 등)을 정확히 재현
   *    b) 단락 개수가 불일치 → 안전 폴백
   *       - 원문에 <br><br> 있으면: 번역문의 <br>은 모두 보존
   *       - 원문에 <br><br> 없으면: 번역문의 <br><br>을 단락 구분자(\n\n)로 변환
   *       - 어느 경우든 모든 <br> 뒤에 줄바꿈 추가
   */
  function convertTranslationForOrigin(translation, origin) {
    const originHasBrText = origin && /<br\s*\/?>/i.test(origin);
    if (!originHasBrText) {
      return translation.replace(/<br\s*\/?>/gi, '\n');
    }

    const originParas = parseParagraphs(origin);
    const transParas = parseParagraphs(translation);

    // 단락 개수 일치 → 인덱스 매핑
    if (originParas.length > 0 && originParas.length === transParas.length) {
      let result = '';
      for (let idx = 0; idx < transParas.length; idx++) {
        result += transParas[idx].text;
        result += originParas[idx].separatorAfter;
      }
      // 단락 안의 <br> 뒤에 줄바꿈 추가 (시각 정렬)
      result = result.replace(/<br\s*\/?>(\r?\n)?/gi, (match, existingNL) => {
        return existingNL ? match : match + '\n';
      });
      return result;
    }

    // 폴백: 해석 B
    const originHasConsecutiveBr = /<br\s*\/?>\s*<br\s*\/?>/i.test(origin);
    let result = translation;

    if (!originHasConsecutiveBr) {
      // 원문에 <br><br>이 없으면 번역문의 <br><br>은 단락 구분자로 변환
      result = result.replace(/(<br\s*\/?>)((?:\s*<br\s*\/?>)+)/gi, (match, first, rest) => {
        const extraBrCount = (rest.match(/<br\s*\/?>/gi) || []).length;
        return first + '\n' + '\n'.repeat(extraBrCount);
      });
    }

    // 모든 <br> 뒤에 줄바꿈 추가
    result = result.replace(/<br\s*\/?>(\r?\n)?/gi, (match, existingNL) => {
      return existingNL ? match : match + '\n';
    });
    return result;
  }

  /** textarea에서 같은 행의 원문 찾기 */
  function findOriginForTextarea(textarea) {
    // 방법 1: DOM 구조 기반
    const row = textarea.closest(SEL.ROW)
      || textarea.closest('.n-input')?.parentElement?.parentElement;
    if (row) {
      const origin = row.querySelector(SEL.ORIGIN)
        || row.parentElement?.querySelector(SEL.ORIGIN);
      if (origin) return origin.textContent.trim();
    }

    // 방법 2: 인덱스 기반
    const allTextareas = document.querySelectorAll(SEL.TEXTAREA);
    const allOrigins = document.querySelectorAll(SEL.ORIGIN);
    const idx = Array.from(allTextareas).indexOf(textarea);
    if (idx >= 0 && idx < allOrigins.length) {
      return allOrigins[idx].textContent.trim();
    }

    return null;
  }
