  // ═══════════════════════════════════════
  //  상수 정의
  // ═══════════════════════════════════════

  const SCRIPT_VERSION = '3.6.2';
  const LOG_PREFIX = '[번역 조회]';

  // sessionStorage 키
  const STORAGE_KEY = 'cat-lookup-data';

  // 헤더 별칭 (괄호 안 부가정보 — 예: "(zh-CN)", "(ko-KR)" — 는 자동 제거 후 대소문자 무시 비교)
  // 배열의 첫 번째 원소가 "대표 이름"으로 미리보기 등 UI에 표시됨
  const HEADER_ALIASES = {
    KEY: ['Text_key', 'Text key', 'key', 'String ID', 'String_ID', '源字符串ID'],
    SOURCE: ['원문'],
    TARGET: ['번역문', '최종 수정안', '최종 번역문', '수정안'],
  };

  // 동일 표에 번역문 후보 열이 여러 개일 때 우선 선택 순서
  const TARGET_HEADER_PRIORITY = ['최종 수정안', '최종 번역문', '수정안', '번역문'];
