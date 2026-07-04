// popup.js - 登录按钮跳转 + 生词本设置

document.addEventListener('DOMContentLoaded', function () {
  // --- 登录按钮跳转 ---
  const loginLink = document.getElementById('login-link');
  loginLink.addEventListener('click', function (e) {
    e.preventDefault();
    chrome.tabs.create({ url: 'https://web.shanbay.com/web/account/login/' });
    window.close();
  });

  // --- 生词本复选框：加载 ---
  const checkbox = document.getElementById('add-to-wordbook');
  chrome.storage.local.get('addToWordbook', (result) => {
    // 默认 true
    checkbox.checked = result.addToWordbook !== false;
  });

  // --- 生词本复选框：保存 ---
  checkbox.addEventListener('change', () => {
    chrome.storage.local.set({ addToWordbook: checkbox.checked });
  });
});
