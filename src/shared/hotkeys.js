  function normalizeShortcutKey(key) {
    return String(key || "").toLowerCase();
  }

  function matchesShortcutKey(event, key) {
    const normalized = normalizeShortcutKey(key);
    if (!normalized) return false;
    if (normalizeShortcutKey(event.key) === normalized) return true;
    if (/^[a-z]$/.test(normalized) && event.code === `Key${normalized.toUpperCase()}`) return true;
    return false;
  }

  function isPlainAltKey(event, key) {
    return !!event
      && !event.repeat
      && event.altKey
      && !event.ctrlKey
      && !event.shiftKey
      && !event.metaKey
      && matchesShortcutKey(event, key);
  }

  function isAltShiftKey(event, key) {
    return !!event
      && !event.repeat
      && event.altKey
      && event.shiftKey
      && !event.ctrlKey
      && !event.metaKey
      && matchesShortcutKey(event, key);
  }

  function consumeShortcut(event) {
    if (!event) return;
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
  }
