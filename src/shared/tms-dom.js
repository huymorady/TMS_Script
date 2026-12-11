  const TMS_ROW_SELECTOR = ".string-item";
  const TMS_ORIGIN_SELECTORS = ['[data-type="origin_string"].origin_string', ".origin_string"];
  const TMS_TEXTAREA_SELECTORS = [
    ".info-row .editContainer textarea.n-input__textarea-el",
    ".editContainer textarea.n-input__textarea-el",
    '.editContainer textarea[placeholder="请输入译文"]',
    "textarea.n-input__textarea-el",
  ];
  const TMS_MEMO_SELECTOR = ".translation-note";

  function isTmsMemoTextarea(element) {
    return Boolean(element && typeof element.closest === "function" && element.closest(TMS_MEMO_SELECTOR));
  }

  function isOwnedByTmsRow(element, row) {
    if (!element || !row) return false;
    if (typeof element.closest !== "function") return true;
    const owner = element.closest(TMS_ROW_SELECTOR);
    return !owner || owner === row;
  }

  function findTmsRow(element) {
    if (!element || typeof element.closest !== "function") return null;
    return element.closest(TMS_ROW_SELECTOR) || null;
  }

  function queryTmsRowMatches(row, selector, filterFn) {
    if (!row) return [];
    if (typeof row.querySelectorAll === "function") {
      return Array.from(row.querySelectorAll(selector)).filter(
        (el) => isOwnedByTmsRow(el, row) && (!filterFn || filterFn(el)),
      );
    }
    if (typeof row.querySelector === "function") {
      const match = row.querySelector(selector);
      return match && isOwnedByTmsRow(match, row) && (!filterFn || filterFn(match)) ? [match] : [];
    }
    return [];
  }

  function findTmsOriginInRow(row) {
    if (!row) return null;
    for (const selector of TMS_ORIGIN_SELECTORS) {
      const matches = queryTmsRowMatches(row, selector);
      if (matches.length > 0) return matches[0];
    }
    return null;
  }

  function findTmsTextareaInRow(row) {
    if (!row) return null;
    for (const selector of TMS_TEXTAREA_SELECTORS) {
      const matches = queryTmsRowMatches(row, selector, (el) => !isTmsMemoTextarea(el));
      if (matches.length > 0) return matches[0];
    }
    return null;
  }

  function collectTmsSegmentRows(root = document) {
    if (!root || typeof root.querySelectorAll !== "function") return [];
    const pairs = [];
    for (const row of root.querySelectorAll(TMS_ROW_SELECTOR)) {
      const origin = findTmsOriginInRow(row);
      const textarea = findTmsTextareaInRow(row);
      if (origin && textarea) {
        pairs.push({ row, origin, textarea });
      }
    }
    return pairs;
  }
