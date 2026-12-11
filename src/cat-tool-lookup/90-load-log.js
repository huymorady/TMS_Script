  // ═══════════════════════════════════════
  //  로드 완료
  // ═══════════════════════════════════════

  console.log(`${LOG_PREFIX} v${SCRIPT_VERSION} 로드 완료`);
  console.log('  Alt+Q       → 팝업 열기/닫기');
  console.log('  Alt+W       → 현재 세그먼트 매칭 삽입');
  console.log('  Alt+Shift+W → 현재 로드된 행 초안 저장/삽입');
  console.log(`  지원 헤더(원문):   ${HEADER_ALIASES.SOURCE.join(' / ')} (+ "(zh-CN)" 같은 괄호 부가정보 허용)`);
  console.log(`  지원 헤더(번역문): ${HEADER_ALIASES.TARGET.join(' / ')} (+ "(ko-KR)" 같은 괄호 부가정보 허용)`);
  console.log(`  선택 헤더(키):     ${HEADER_ALIASES.KEY.join(' / ')} (동일 원문 분기용)`);
