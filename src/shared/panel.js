  function makeDraggable(handleEl, panelEl, options = {}) {
    if (!handleEl || !panelEl) return () => {};
    const ignoreSelector = options.ignoreSelector || "button, input, textarea, select, a, [data-no-drag]";
    const dragThreshold = typeof options.dragThreshold === "number" ? options.dragThreshold : 3;
    let dragging = false;
    let moved = false;
    let suppressNextClick = false;
    let startX = 0;
    let startY = 0;
    let panelX = 0;
    let panelY = 0;
    let panelWidth = 0;
    let panelHeight = 0;

    function clampPosition(left, top) {
      const vw = typeof window !== "undefined" && typeof window.innerWidth === "number" ? window.innerWidth : Infinity;
      const vh = typeof window !== "undefined" && typeof window.innerHeight === "number" ? window.innerHeight : Infinity;
      const maxLeft = Number.isFinite(vw) ? Math.max(0, vw - panelWidth) : left;
      const maxTop = Number.isFinite(vh) ? Math.max(0, vh - Math.min(panelHeight, 40)) : top;
      return {
        left: Math.min(Math.max(0, left), maxLeft),
        top: Math.min(Math.max(0, top), maxTop),
      };
    }

    function onMouseMove(event) {
      if (!dragging) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (!moved) {
        if (Math.hypot(dx, dy) <= dragThreshold) return;
        moved = true;
        if (options.resetTransform !== false) panelEl.style.transform = "none";
      }
      const next = clampPosition(panelX + dx, panelY + dy);
      panelEl.style.left = `${next.left}px`;
      panelEl.style.top = `${next.top}px`;
      panelEl.style.right = "auto";
    }

    function onMouseUp() {
      if (!dragging) return;
      dragging = false;
      document.removeEventListener("mousemove", onMouseMove);
      if (moved) {
        suppressNextClick = true;
        setTimeout(() => { suppressNextClick = false; }, 0);
        if (typeof options.onDragEnd === "function") options.onDragEnd(panelEl);
      }
    }

    function onClickCapture(event) {
      if (!suppressNextClick) return;
      suppressNextClick = false;
      event.preventDefault();
      event.stopPropagation();
    }

    function onMouseDown(event) {
      if (event.button !== undefined && event.button !== 0) return;
      if (event.target && event.target.closest && event.target.closest(ignoreSelector)) return;
      const rect = panelEl.getBoundingClientRect();
      dragging = true;
      moved = false;
      suppressNextClick = false;
      startX = event.clientX;
      startY = event.clientY;
      panelX = rect.left;
      panelY = rect.top;
      panelWidth = rect.width || 0;
      panelHeight = rect.height || 0;
      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp, { once: true });
      event.preventDefault();
    }

    handleEl.addEventListener("mousedown", onMouseDown);
    handleEl.addEventListener("click", onClickCapture, true);
    return () => {
      dragging = false;
      moved = false;
      suppressNextClick = false;
      handleEl.removeEventListener("mousedown", onMouseDown);
      handleEl.removeEventListener("click", onClickCapture, true);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }
