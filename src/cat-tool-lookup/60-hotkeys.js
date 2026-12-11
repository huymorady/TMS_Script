  // ═══════════════════════════════════════
  //  단축키
  // ═══════════════════════════════════════

  document.addEventListener('keydown', function (e) {
    if (!e.altKey || e.ctrlKey) return;

    // Alt+Shift+W: 현재 로드된 행 일괄 삽입
    if (e.shiftKey && (e.key === 'W' || e.key === 'w')) {
      e.preventDefault(); e.stopImmediatePropagation();
      insertAll();
      return;
    }

    if (e.shiftKey) return;

    // Alt+Q: 팝업 토글
    if (e.key === 'q' || e.key === 'Q') {
      e.preventDefault(); e.stopImmediatePropagation();
      panel.classList.toggle('visible');
      if (panel.classList.contains('visible')) {
        document.getElementById('cat-lookup-input').focus();
      }
      return;
    }

    // Alt+W: 현재 세그먼트 매칭 삽입
    if (e.key === 'w' || e.key === 'W') {
      e.preventDefault(); e.stopImmediatePropagation();
      insertCurrent();
      return;
    }
  }, true);
