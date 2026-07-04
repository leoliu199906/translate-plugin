(function () {
  'use strict';

  const HOST_ID = '__ct-tooltip-host';
  const API_URL = 'https://api.mymemory.translated.net/get';
  const TIMEOUT_MS = 5000;

  let currentController = null;
  let mouseupTimer = null;

  // ──────────────────────────────────────────────
  // (a) 英文判断
  // ──────────────────────────────────────────────
  function isEnglish(text) {
    if (!text || text.trim().length === 0) return false;
    return !/[\u4e00-\u9fa5]/.test(text);
  }

  // ──────────────────────────────────────────────
  // (b) API 调用
  // ──────────────────────────────────────────────
  async function translate(text, signal) {
    try {
      const url = `${API_URL}?q=${encodeURIComponent(text)}&langpair=en|zh-CN`;
      const response = await fetch(url, { signal });
      if (!response.ok) return '翻译暂不可用';
      const data = await response.json();
      const translated = data?.responseData?.translatedText;
      return translated || '翻译暂不可用';
    } catch (err) {
      if (err.name === 'AbortError') return null;
      return '翻译暂不可用';
    }
  }

  // ──────────────────────────────────────────────
  // (c) Tooltip UI（Shadow DOM 隔离）
  // ──────────────────────────────────────────────
  function removeTooltip() {
    const host = document.getElementById(HOST_ID);
    if (host) host.remove();
  }

  function positionTooltip(el, rect) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const elRect = el.getBoundingClientRect();
    const elW = elRect.width;
    const elH = elRect.height;

    // 水平居中于选区
    let left = rect.left + rect.width / 2 - elW / 2;

    // 默认在选区下方 8px
    let top = rect.bottom + 8;

    // 底部溢出 → 切换到选区上方
    if (top + elH > vh) {
      top = rect.top - elH - 8;
    }

    // 顶部溢出（上方也放不下）
    if (top < 0) {
      top = 4;
    }

    // 左右溢出视口
    if (left < 4) {
      left = 4;
    } else if (left + elW > vw - 4) {
      left = vw - elW - 4;
    }

    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }

  function showTooltip(text, rect) {
    removeTooltip();

    // 创建宿主元素（用于挂载 Shadow DOM）
    const host = document.createElement('div');
    host.id = HOST_ID;

    // 使用 Shadow DOM 完全隔离宿主页面的 CSS 和 JS
    const shadow = host.attachShadow({ mode: 'closed' });

    // 在 Shadow DOM 内部注入样式（不受宿主页面 CSS 影响）
    const style = document.createElement('style');
    style.textContent = `
      #tooltip {
        position: fixed !important;
        z-index: 2147483647 !important;
        max-width: 320px !important;
        padding: 10px 14px !important;
        border-radius: 8px !important;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15) !important;
        background: #ffffff !important;
        color: #1a1a1a !important;
        font-size: 14px !important;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
        line-height: 1.5 !important;
        word-break: break-word !important;
        pointer-events: auto !important;
        animation: __ct-fadein 0.15s ease !important;
      }

      @media (prefers-color-scheme: dark) {
        #tooltip {
          background: #2d2d2d !important;
          color: #e0e0e0 !important;
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4) !important;
        }
      }

      @keyframes __ct-fadein {
        from {
          opacity: 0;
          transform: translateY(4px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
    `;

    // 创建 tooltip 元素（在 Shadow DOM 内部，宿主 JS 无法访问）
    const el = document.createElement('div');
    el.id = 'tooltip';
    el.textContent = text;

    shadow.appendChild(style);
    shadow.appendChild(el);
    document.body.appendChild(host);

    // 先渲染再定位，以获取真实尺寸
    positionTooltip(el, rect);
  }

  // ──────────────────────────────────────────────
  // (d) 事件控制
  // ──────────────────────────────────────────────

  // mouseup：延迟 200ms 处理选区
  document.addEventListener('mouseup', function (e) {
    clearTimeout(mouseupTimer);

    mouseupTimer = setTimeout(async function () {
      const selection = window.getSelection();
      const selectedText = selection ? selection.toString().trim() : '';

      if (!selectedText || !isEnglish(selectedText)) {
        return;
      }

      // 取消上一次未完成的请求
      if (currentController) {
        currentController.abort();
      }
      currentController = new AbortController();

      // 超时控制：5 秒
      const timeoutId = setTimeout(function () {
        currentController.abort();
      }, TIMEOUT_MS);

      // 获取选区位置
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();

      // 先显示加载中提示
      showTooltip('翻译中…', rect);

      const result = await translate(selectedText, currentController.signal);
      clearTimeout(timeoutId);

      // 请求被取消（新的请求已取代旧的）
      if (result === null) return;

      // 选区可能已变化，重新获取
      const currentSelection = window.getSelection();
      const currentText = currentSelection ? currentSelection.toString().trim() : '';
      if (currentText !== selectedText) return;

      const currentRange = currentSelection.getRangeAt(0);
      const currentRect = currentRange.getBoundingClientRect();
      showTooltip(result, currentRect);
    }, 200);
  });

  // mousedown：点击 Tooltip 外部时关闭
  document.addEventListener('mousedown', function (e) {
    const host = document.getElementById(HOST_ID);
    if (!host) return;
    if (host.contains(e.target)) return;
    removeTooltip();
  });
})();
