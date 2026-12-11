  function copyTextWithTextareaFallback(text) {
    if (!document || !document.body) return false;
    const textarea = document.createElement("textarea");
    textarea.value = String(text == null ? "" : text);
    textarea.setAttribute("readonly", "readonly");
    textarea.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    let ok = false;
    try {
      ok = Boolean(document.execCommand("copy"));
    } catch (_) {
      ok = false;
    } finally {
      textarea.remove();
    }
    return ok;
  }

  async function copyTextToClipboard(text) {
    const value = String(text == null ? "" : text);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(value);
        return true;
      } catch (_) {
        // Fallback to textarea execCommand when Clipboard API rejects
      }
    }
    return copyTextWithTextareaFallback(value);
  }

  async function readClipboardText() {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      throw new Error("Clipboard read is not available.");
    }
    return navigator.clipboard.readText();
  }
