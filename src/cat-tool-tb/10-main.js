  // ═══════════════════════════════════════
  //  상수 정의
  // ═══════════════════════════════════════

  const SCRIPT_VERSION = '6.0';
  const LOG_PREFIX = '[TB 도구]';

  // DOM 셀렉터
  const SEL = {
    TB_SPAN: 'span.vb[data-tooltip]',
  };

  // === SHARED TOKEN PATTERN ===
  // cat-tool-chat.user.js / cat-tool-shortcuts.user.js와 동일한 union. 세 곳 함께 유지.
  const TAG_PATTERN = new RegExp(
    '\\{[^{}]+\\}'                  // {value1}, {0}, {한글}, {user.name}
    + '|%\\d+\\$[sd@]'              // %1$s, %2$d, %1$@
    + '|%[@sd]'                       // %s, %d, %@
    + '|\\\\[nrt]'                  // \n \r \t 리터럴
    + '|</?[a-zA-Z][^>]*>'            // <br>, <color>, <b>, <size>, <sprite> 등
    + '|\\[/?[a-zA-Z][^\\]]*\\]'   // [color], [b], [url] 등
  , 'g');

  // 숫자 추출 정규식 (천단위 쉼표 포함, 태그 내부 제외를 위해 태그를 먼저 제거 후 사용)
  const NUMBER_PATTERN = /(?:\d{1,3}(?:,\d{3})+(?!\d)|\d+)(?:\.\d+)?/g;

  // 괄호 짝 정의 (「」/『』는 QUOTE_PAIRS에서만 검사해 중복 보고 방지)
  const BRACKET_PAIRS = [
    ['(', ')'],
    ['[', ']'],
    ['（', '）'],
    ['【', '】'],
  ];

  // 따옴표 짝 정의
  const QUOTE_PAIRS = [
    ['\u201C', '\u201D'],  // " "
    ['\u2018', '\u2019'],  // ' '
    ['「', '」'],
    ['『', '』'],
  ];

  // QA 오류 유형 라벨
  const QA_LABELS = {
    UNTRANSLATED: '미번역',
    IDENTICAL: '원문동일',
    LEADING_SPACE: '앞 공백',
    TRAILING_SPACE: '뒤 공백',
    CONSECUTIVE_SPACE: '연속 공백',
    NUMBER_MISMATCH: '숫자 불일치',
    BRACKET_MISMATCH: '괄호 불일치',
    QUOTE_MISMATCH: '따옴표 불일치',
    TAG_MISMATCH: '태그 불일치',
    TAG_ORDER: '태그 순서',
    NEWLINE_MISMATCH: '줄바꿈 불일치',
    PERIOD_MISMATCH: '마침표 불일치',
    REPEAT_CHAR: '반복 문자',
    PLACEHOLDER_SPACE: '플레이스홀더 공백',
  };
