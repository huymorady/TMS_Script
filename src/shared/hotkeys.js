  function normalizeShortcutKey(key) {
    return String(key || "").toLowerCase();
  }

  function isPlainAltKey(event, key) {
    return !!event
      && event.altKey
      && !event.ctrlKey
      && !event.shiftKey
      && !event.metaKey
      && normalizeShortcutKey(event.key) === normalizeShortcutKey(key);
  }

  function isAltShiftKey(event, key) {
    return !!event
      && event.altKey
      && event.shiftKey
      && !event.ctrlKey
      && !event.metaKey
      && normalizeShortcutKey(event.key) === normalizeShortcutKey(key);
  }

  function consumeShortcut(event) {
    if (!event) return;
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
  }
