  // ═══════════════════════════════════════
  //  단축키
  // ═══════════════════════════════════════

  document.addEventListener('keydown', function (e) {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;

    const isKeyW = e.code === 'KeyW' || e.key === 'w' || e.key === 'W';
    const isKeyQ = e.code === 'KeyQ' || e.key === 'q' || e.key === 'Q';

    // Alt+Shift+W: 현재 로드된 행 일괄 삽입
    if (e.shiftKey && isKeyW) {
      e.preventDefault(); e.stopImmediatePropagation();
      insertAll();
      return;
    }

    if (e.shiftKey) return;

    // Alt+Q: 팝업 토글
    if (isKeyQ) {
      e.preventDefault(); e.stopImmediatePropagation();
      panel.classList.toggle('visible');
      if (panel.classList.contains('visible')) {
        document.getElementById('cat-lookup-input').focus();
      }
      return;
    }

    // Alt+W: 현재 세그먼트 매칭 삽입
    if (isKeyW) {
      e.preventDefault(); e.stopImmediatePropagation();
      insertCurrent();
      return;
    }
  }, true);
