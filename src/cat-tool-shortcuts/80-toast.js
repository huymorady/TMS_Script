  // ═══════════════════════════════════════
  //  UI: 토스트 알림
  // ═══════════════════════════════════════

  let toastContainer = null;
  let toastTimer = null;

  function initToast() {
    if (toastContainer) return;

    toastContainer = document.createElement('div');
    toastContainer.id = 'cat-toast-container';
    document.body.appendChild(toastContainer);

    const toastStyle = document.createElement('style');
    toastStyle.textContent = `
      #cat-toast-container {
        position: fixed;
        bottom: 24px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 100001;
        pointer-events: none;
      }
      .cat-toast {
        background: #333;
        color: #e0e0e0;
        padding: 8px 18px;
        border-radius: 6px;
        font-family: -apple-system, sans-serif;
        font-size: 13px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.4);
        border-left: 3px solid #5ac8a0;
        opacity: 0;
        transform: translateY(10px);
        transition: opacity 0.3s, transform 0.3s;
        white-space: nowrap;
      }
      .cat-toast.show {
        opacity: 1;
        transform: translateY(0);
      }
      .cat-toast.hide {
        opacity: 0;
        transform: translateY(-10px);
      }
    `;
    document.head.appendChild(toastStyle);
  }

  function showToast(message, duration = 2000) {
    initToast();

    if (toastTimer) clearTimeout(toastTimer);
    toastContainer.innerHTML = '';

    const toast = document.createElement('div');
    toast.className = 'cat-toast';
    toast.textContent = message;
    toastContainer.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add('show');
    });

    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
      toast.classList.add('hide');
      setTimeout(() => { toastContainer.innerHTML = ''; }, 300);
    }, duration);
  }

  window.catToast = showToast;
