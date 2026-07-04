(function () {
  'use strict';

  const HOST_ID = '__ct-tooltip-host';
  const API_URL = 'https://api.mymemory.translated.net/get';
  const TIMEOUT_MS = 5000;

  let currentController = null;
  let debounceTimer = null;
  let tooltipEl = null;
  let requestVersion = 0;
  let isMouseDown = false;

  // ──────────────────────────────────────────────
  // (a) 英文/数字判断
  // ──────────────────────────────────────────────
  function isAlphanumericToken(text) {
    if (!text || text.trim().length === 0) return false;
    const tokens = text.trim().split(/\s+/);
    return tokens.every(t => /^[a-zA-Z0-9]+$/.test(t));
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
  // (b2) 扇贝单词：发送到 background 加入生词本
  // ──────────────────────────────────────────────
  function addToShanbay(word) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(
        { type: 'ADD_TO_SHANBAY', word: word },
        (response) => {
          const lastError = chrome.runtime.lastError;
          if (lastError) {
            resolve(null);
            return;
          }
          resolve(response || null);
        }
      );
    });
  }

  // ──────────────────────────────────────────────
  // (c) Tooltip UI（Shadow DOM 隔离）
  // ──────────────────────────────────────────────
  function removeTooltip() {
    const host = document.getElementById(HOST_ID);
    if (host) host.remove();
    tooltipEl = null;
  }

  function positionTooltip(el, rect) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const elRect = el.getBoundingClientRect();
    const elW = elRect.width;
    const elH = elRect.height;

    // 右对齐于选区
    let left = rect.right - elW;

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
    removeTooltip(); // 防御性清理

    const host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = `
      all: initial !important;
      position: fixed !important;
      z-index: 2147483647 !important;
      pointer-events: none !important;
    `;

    const shadow = host.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = `
      #tooltip {
        position: fixed !important;
        z-index: 2147483647 !important;
        width: max-content !important;
        min-width: 60px !important;
        max-width: 320px !important;
        box-sizing: border-box !important;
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
        animation: none !important;
      }

      @media (prefers-color-scheme: dark) {
        #tooltip {
          background: #2d2d2d !important;
          color: #e0e0e0 !important;
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4) !important;
        }
      }
    `;

    const el = document.createElement('div');
    el.id = 'tooltip';
    el.textContent = text;

    shadow.appendChild(style);
    shadow.appendChild(el);
    document.body.appendChild(host);

    tooltipEl = el;

    positionTooltip(el, rect);
  }

  // 更新已有 tooltip 的内容（不销毁重建，避免闪烁）
  function updateTooltip(text, rect) {
    if (!tooltipEl) return;
    tooltipEl.textContent = text;
    if (rect) {
      positionTooltip(tooltipEl, rect);
    }
  }

  // ─────────────────────────────────────────────
  // (d) 事件控制
  // ──────────────────────────────────────────────

  // mousedown：按下时立即关闭已有 tooltip + 取消待执行的翻译定时器
  document.addEventListener('mousedown', function (e) {
    isMouseDown = true;
    clearTimeout(debounceTimer);
    if (!e.target.closest('#' + HOST_ID)) {
      removeTooltip();
    }
  });

  // mouseup：松开鼠标时重置拖选标志，触发一轮 selectionchange 检查
  document.addEventListener('mouseup', function () {
    isMouseDown = false;
    // 鼠标释放后主动触发 selectionchange，让翻译在 200ms 防抖后执行
    // （拖选期间 isMouseDown 为 true 时定时器回调会被跳过）
    document.dispatchEvent(new Event('selectionchange'));
  });

  // selectionchange：覆盖拖选、双击、键盘选词（Shift+方向键）
  // clearTimeout 提供天然防抖，只有选区稳定 200ms 后才触发翻译
  document.addEventListener('selectionchange', function () {
    clearTimeout(debounceTimer);
    requestVersion++;
    const myVersion = requestVersion;

    debounceTimer = setTimeout(async function () {
      if (myVersion !== requestVersion) return;
      // 鼠标仍按下（拖选中），不触发翻译
      if (isMouseDown) return;

      const selection = window.getSelection();
      const selectedText = selection ? selection.toString().trim() : '';

      if (!selectedText) {
        removeTooltip();
        return;
      }

      if (!isAlphanumericToken(selectedText)) {
        removeTooltip();
        return;
      }

      // 取消上一次未完成的请求
      if (currentController) {
        currentController.abort();
      }
      currentController = new AbortController();

      // 超时控制
      const timeoutId = setTimeout(function () {
        currentController.abort();
      }, TIMEOUT_MS);

      // 获取选区位置
      if (selection.rangeCount === 0) return;
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();

      // 先显示加载中提示
      showTooltip('翻译中…', rect);

      const result = await translate(selectedText, currentController.signal);
      clearTimeout(timeoutId);

      if (result === null) return;

      // 版本号最终校验
      if (myVersion !== requestVersion) return;

      // 选区可能已变化，重新获取
      const currentSelection = window.getSelection();
      const currentText = currentSelection ? currentSelection.toString().trim() : '';
      if (currentText !== selectedText) return;

      if (currentSelection.rangeCount === 0) return;
      const currentRange = currentSelection.getRangeAt(0);
      const currentRect = currentRange.getBoundingClientRect();
      updateTooltip(result, currentRect);

      // 条件化加入扇贝生词本
      try {
        if (!/\s/.test(selectedText)) {
          const storage = await chrome.storage.local.get('addToWordbook');
          if (storage.addToWordbook !== false) {
            await addToShanbay(selectedText.toLowerCase());
          }
        }
      } catch (err) {
        // silently ignore add-to-shanbay errors
      }
    }, 200);
  });

})();
