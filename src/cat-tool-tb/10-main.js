  // ═══════════════════════════════════════
  //  상수 정의
  // ═══════════════════════════════════════

  const SCRIPT_VERSION = '5.6';
  const LOG_PREFIX = '[TB 도구]';

  // DOM 셀렉터
  const SEL = {
    ORIGIN: 'div.origin_string[data-type="origin_string"]',
    TEXTAREA: 'textarea.n-input__textarea-el',
    TB_SPAN: 'div.origin_string[data-type="origin_string"] span.vb[data-tooltip]',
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

  // 숫자 추출 정규식 (태그 내부 제외를 위해 태그를 먼저 제거 후 사용)
  const NUMBER_PATTERN = /\d+(?:\.\d+)?/g;

  // 괄호 짝 정의
  const BRACKET_PAIRS = [
    ['(', ')'],
    ['[', ']'],
    ['（', '）'],
    ['【', '】'],
    ['「', '」'],
    ['『', '』'],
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

  // ─── AI 맞춤법 검수 (v5.0) ───
  const QA_REPORT_MARKER = '<<<QA_REPORT>>>';
  const POLL_INTERVAL_MS = 5000;
  const POLL_MAX_ATTEMPTS = 24;            // 약 2분
  const SESSION_BACKUP_KEY = 'TMS_QA_BACKUP';
  const MODEL_CACHE_KEY = 'TMS_QA_MODELS';
  const MODEL_CACHE_TTL_MS = 24 * 60 * 60 * 1000;  // 24시간
  const DEFAULT_MODEL = 'claude-sonnet-4-6';
  const VALID_AI_QA_TYPES = ['typo', 'particle', 'tb'];
  const AI_QA_LABELS = {
    typo: '🤖 오타',
    particle: '🤖 조사',
    tb: '🤖 TB',
  };
  // 검사 대상 상한 (안전장치)
  const MAX_PAIRS_WARNING = 100;
