  /**
   * '"'로 시작하는 셀이 유효한 따옴표 셀인지 선행 검사:
   * 이스케이프 쌍("")을 건너뛰고 나오는 닫는 '"' 뒤에 공백/탭 후 '|', '\n', EOF가
   * 이어질 때만 따옴표 셀로 인정한다. 닫히지 않은 대사 따옴표(| "你好 | 「안녕 |)가
   * 이후 셀과 행을 삼키는 문제를 방지한다.
   */
  function hasValidQuotedCellEnd(text, startIdx) {
    const len = text.length;
    let j = startIdx + 1;
    while (j < len) {
      if (text[j] === '\n') {
        // '| ... |\n| ...' 패턴은 마크다운 표의 행 경계이므로 따옴표 셀이 이를 넘어가지 않음
        let prev = j - 1;
        while (prev > startIdx && (text[prev] === ' ' || text[prev] === '\t')) prev--;
        let next = j + 1;
        while (next < len && (text[next] === ' ' || text[next] === '\t')) next++;
        if (prev > startIdx && text[prev] === '|' && next < len && text[next] === '|') {
          return false;
        }
        j++;
        continue;
      }
      if (text[j] === '"') {
        if (j + 1 < len && text[j + 1] === '"') {
          j += 2;
          continue;
        }
        let k = j + 1;
        while (k < len && (text[k] === ' ' || text[k] === '\t')) k++;
        if (k < len && text[k] === '|') return true;
        if (k >= len || text[k] === '\n') {
          // '| "\n' 형태는 다음 셀의 여는 멀티라인 따옴표이므로 닫는 따옴표로 오인하지 않음
          let prev = j - 1;
          while (prev > startIdx && (text[prev] === ' ' || text[prev] === '\t')) prev--;
          if (prev > startIdx && text[prev] === '|') return false;
          return true;
        }
        return false;
      }
      j++;
    }
    return false;
  }

  /**
   * 마크다운 표 원문에서 논리 행(셀 배열) 목록을 추출.
   *
   * - 줄 시작(앞 공백 무시)이 '|'인 행만 표 행으로 인식 (표 앞뒤 문단·빈 줄 무시)
   * - 셀이 '"'로 시작하고 유효한 닫는 '"'가 있으면 따옴표 셀로 취급해 내부의 실제 줄바꿈(\n),
   *   빈 줄, '|', CSV 이스케이프("")를 하나의 셀로 유지
   * - 닫는 '"'가 없으면 선두 '"'를 일반 문자로 처리
   * - 마크다운 파이프 이스케이프(\|)는 리터럴 '|'로 복원
   * - 단일 행 마크다운 표와 100% 호환
   */
  function parseTableRows(raw) {
    const text = String(raw || '').replace(/\r\n?/g, '\n');
    const rows = [];
    const len = text.length;
    let i = 0;

    while (i < len) {
      while (i < len && (text[i] === ' ' || text[i] === '\t')) i++;
      if (i >= len) break;
      if (text[i] === '\n') { i++; continue; }

      if (text[i] !== '|') {
        while (i < len && text[i] !== '\n') i++;
        if (i < len && text[i] === '\n') i++;
        continue;
      }

      i++; // 선두 '|' 소비
      const cells = [];

      while (i < len) {
        while (i < len && (text[i] === ' ' || text[i] === '\t')) i++;
        if (i >= len) break;
        if (text[i] === '\n') { i++; break; }

        let cell = '';
        let inQuotes = false;

        if (text[i] === '"' && hasValidQuotedCellEnd(text, i)) {
          inQuotes = true;
          cell += '"';
          i++;
        }

        while (i < len) {
          const ch = text[i];

          if (inQuotes) {
            if (ch === '"') {
              if (i + 1 < len && text[i + 1] === '"') {
                cell += '""';
                i += 2;
                continue;
              }
              cell += '"';
              inQuotes = false;
              i++;
              continue;
            }
            if (ch === '\\' && i + 1 < len && text[i + 1] === '|') {
              cell += '|';
              i += 2;
              continue;
            }
            cell += ch;
            i++;
            continue;
          }

          if (ch === '\\' && i + 1 < len && text[i + 1] === '|') {
            cell += '|';
            i += 2;
            continue;
          }
          if (ch === '|') {
            i++;
            break;
          }
          if (ch === '\n') {
            break;
          }
          cell += ch;
          i++;
        }

        cells.push(cell.trim());

        if (i < len && text[i] === '\n') {
          i++;
          break;
        }
      }

      if (cells.length > 0) rows.push(cells);
    }

    return rows;
  }

  /**
   * 마크다운 표 셀 값을 정리:
   *  1) 엑셀 CSV/멀티라인 따옴표 래핑 해제 ("..." 안에 \n 또는 "" 이스케이프가 있고
   *     쌍이 맞지 않는 단일 "가 없을 때만 외곽 "..." 제거 — 일반 단일 행 대사 "..." 및 '...' 보존)
   *  2) 셀 안의 엑셀 CSV 이스케이프 해제 ("" → ")
   *
   * 예) "<link=""store?{{X}}"">" → <link="store?{{X}}">
   *     "欢迎光临！"              → "欢迎光临！" (보존)
   *     '你好'                    → '你好' (보존)
   */
  function unescapeCell(s) {
    if (!s) return s;
    let result = s;
    if (result.length >= 2 && result[0] === '"' && result[result.length - 1] === '"') {
      const inner = result.slice(1, -1);
      const isCsvQuoted = inner.includes('\n') || inner.includes('""');
      if (isCsvQuoted && !inner.replace(/""/g, '').includes('"')) {
        result = inner;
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
   * 헤더 셀에서 마크다운 강조(** / __ / `)와 괄호 안 부가정보를 제거하고 별칭과 비교
   * 예) "**원문** (zh-CN)"      → "원문"        → SOURCE 매칭
   *     "**최종 수정안** (ko-KR)" → "최종 수정안" → TARGET 매칭
   *     "`Text_key`"            → "text_key"    → KEY 매칭
   *
   * 괄호는 반각 () 와 전각 () 모두 인식.
   * 공백은 모두 단일 공백으로 압축한 뒤 양 끝 trim.
   */
  function matchHeaderAlias(cell, aliases) {
    if (!cell) return false;
    const normalized = String(cell)
      .replace(/\*\*|__|`/g, '')
      .replace(/[\(（][^)）]*[\)）]/g, '') // 괄호와 그 내용 제거 (반각/전각 모두)
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    return aliases.some(alias => normalized === alias.toLowerCase());
  }

  /** GFM 마크다운 표 정렬 구분선 판별 (-, ---, :---, ---:, :-: 등) */
  function isSeparatorRow(cells) {
    return Array.isArray(cells) && cells.length > 0 && cells.every(c => /^:?-+:?$/.test(c));
  }

  /**
   * 헤더 행에서 키/원문/번역문 열 인덱스 감지.
   * 번역문 후보 열이 여러 개이면 TARGET_HEADER_PRIORITY 순서(최종 수정안 > 최종 번역문 > 수정안 > 번역문)로 선택.
   */
  function detectTableHeader(headerCells) {
    if (!Array.isArray(headerCells)) return null;
    let keyIdx = -1;
    let srcIdx = -1;
    let tgtIdx = -1;
    let bestTgtPriority = Infinity;

    for (let i = 0; i < headerCells.length; i++) {
      if (keyIdx === -1 && matchHeaderAlias(headerCells[i], HEADER_ALIASES.KEY)) {
        keyIdx = i;
        continue;
      }
      if (srcIdx === -1 && matchHeaderAlias(headerCells[i], HEADER_ALIASES.SOURCE)) {
        srcIdx = i;
        continue;
      }
      const priority = TARGET_HEADER_PRIORITY.findIndex(alias => matchHeaderAlias(headerCells[i], [alias]));
      if (priority !== -1 && priority < bestTgtPriority) {
        bestTgtPriority = priority;
        tgtIdx = i;
      }
    }

    if (srcIdx === -1 || tgtIdx === -1) return null;
    return {
      keyIdx,
      srcIdx,
      tgtIdx,
      keyLabel: keyIdx !== -1 ? headerCells[keyIdx] : '',
      srcLabel: headerCells[srcIdx],
      tgtLabel: headerCells[tgtIdx],
    };
  }

  /**
   * 텍스트를 단락으로 분할.
   * - <br>과 \n은 모두 줄바꿈 효과를 가짐
   * - 줄바꿈 효과가 ≥ 2 연속이면 단락 경계 (즉 "빈 줄" 발생)
   * - 첫 단락 앞의 선두 구분자(leading)와 각 단락 뒤의 separatorAfter를 원본 그대로 보존
   *
   * 반환: { leading, paragraphs: [{ text, separatorAfter }, ...] }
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
    let leading = '';
    let currentText = '';
    let buffer = '';
    let bufferLineBreaks = 0;

    function commitBuffer() {
      if (!currentText) {
        if (paragraphs.length === 0) {
          leading += buffer;
        }
      } else if (bufferLineBreaks >= 2) {
        paragraphs.push({ text: currentText, separatorAfter: buffer });
        currentText = '';
      } else {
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

    if (currentText) {
      paragraphs.push({ text: currentText, separatorAfter: buffer });
    } else if (paragraphs.length === 0 && buffer) {
      leading += buffer;
    }

    return {
      leading: leading.replace(/<<BR>>/g, '<br>'),
      paragraphs: paragraphs.map(p => ({
        text: p.text.replace(/<<BR>>/g, '<br>'),
        separatorAfter: p.separatorAfter.replace(/<<BR>>/g, '<br>'),
      })),
    };
  }

  /**
   * 원문의 <br>/줄 구조에 맞춰 번역문을 변환
   *
   * 1) 원문에 <br>이 노출되어 있지 않으면 → <br> → \n 변환 (기존 동작)
   *
   * 2) 원문에 <br>이 노출되어 있으면:
   *    a) 단락 개수가 일치 → 단락 인덱스 매핑
   *       각 번역문 단락 사이에 원문 단락 사이의 separator를 그대로 삽입
   *       선두/말미 줄바꿈·<br>은 원문에 명시된 경우 우선 사용하고, 원문이 trim된 경우 번역문 것을 보존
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

    const originParsed = parseParagraphs(origin);
    const transParsed = parseParagraphs(translation);
    const originParas = originParsed.paragraphs;
    const transParas = transParsed.paragraphs;
    const hasBreak = s => /<br\s*\/?>|\n/i.test(s);

    // 단락 개수 일치 → 인덱스 매핑
    if (originParas.length > 0 && originParas.length === transParas.length) {
      const leadingSep = hasBreak(originParsed.leading)
        ? originParsed.leading
        : transParsed.leading;
      let result = leadingSep;
      for (let idx = 0; idx < transParas.length; idx++) {
        result += transParas[idx].text;
        if (idx === transParas.length - 1) {
          const origTrailing = originParas[idx].separatorAfter;
          const transTrailing = transParas[idx].separatorAfter;
          result += hasBreak(origTrailing) ? origTrailing : transTrailing;
        } else {
          result += originParas[idx].separatorAfter;
        }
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

  /** textarea에서 같은 행의 원문 원본 텍스트(선두/말미 줄바꿈 보존, 개행 정규화) 찾기 */
  function findRawOriginForTextarea(textarea) {
    if (!textarea || isTmsMemoTextarea(textarea)) return null;
    const row = findTmsRow(textarea);
    if (!row) return null;
    const origin = findTmsOriginInRow(row);
    return origin ? String(origin.textContent || '').replace(/\r\n?/g, '\n') : null;
  }

  /** textarea에서 같은 행의 원문 찾기 */
  function findOriginForTextarea(textarea) {
    const raw = findRawOriginForTextarea(textarea);
    return raw !== null ? raw.trim() : null;
  }

  /** textarea가 속한 .string-item 행의 키(HTML id = API context) 조회 */
  function findRowKeyForTextarea(textarea) {
    const row = findTmsRow(textarea);
    return row ? (row.getAttribute('id') || '').trim() : '';
  }
