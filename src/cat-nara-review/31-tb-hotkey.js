  // A host document listener may consume Alt+Backquote before our document-idle listener.
  // Capture at window first; use the physical key as well as the layout-dependent key value.
  window.addEventListener('keydown', event => {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.code !== 'Backquote' && event.key !== '`' && event.key !== '~') return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.toString().trim()) return;
    consumeShortcut(event);
    try { handleTbAdd(); }
    catch (error) {
      console.error(`${LOG_PREFIX} TB 추가 실패`, error);
      showToast(`⚠ TB 추가 실패: ${error.message}`);
    }
  }, true);
