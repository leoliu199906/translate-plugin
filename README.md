# Code Translator

> Chrome 划词翻译扩展 —— 选中英文文本，即刻显示中文释义。

## ✨ 功能

- 🖱️ **划词即译**：选中页面任意英文文本，自动弹出中文释义
- 🎨 **Shadow DOM 隔离**：Tooltip 不受宿主页面的 CSS/JS 干扰
- 🌙 **暗色模式适配**：自动跟随系统主题切换背景色
- ⏱️ **超时控制**：5 秒超时自动取消，避免长时间等待
- 🔄 **请求去重**：快速连续选词时，自动取消上一次未完成的请求

## 📦 安装

### 方式一：开发者模式加载（推荐）

1. 下载或 Clone 本仓库
2. 打开 Chrome，访问 `chrome://extensions/`
3. 右上角开启 **开发者模式**
4. 点击 **加载已解压的扩展程序**
5. 选择本项目的 `translate-plugin` 文件夹
6. 完成！工具栏会出现 **T** 图标

### 方式二：Chrome Web Store

> 暂未上架，后续视需求发布。

## 🚀 使用方法

1. 在任意网页上，用鼠标选中一段英文文本
2. 等待约 200ms，选区附近会自动弹出翻译结果
3. 点击页面其他区域即可关闭翻译气泡

## ⚙️ 技术细节

| 项目 | 说明 |
|------|------|
| Manifest 版本 | V3 |
| 翻译 API | [MyMemory](https://mymemory.translated.net/)（免费，每日有请求限制） |
| UI 隔离 | Shadow DOM (closed mode) |
| 权限 | 无需额外权限 |

> ⚠️ **注意**：当前使用 MyMemory 免费 API，每日请求次数有限制（约 1000 次）。如遇"翻译暂不可用"，可能是触发了限流，请稍后再试。

## 📂 项目结构

```
translate-plugin/
├── content/
│   └── content.js        # 核心逻辑：划词检测、API 调用、Tooltip 渲染
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── manifest.json          # Chrome 扩展配置
├── popup.html             # 弹出页面
├── LICENSE
└── README.md
```

## 📄 License

[MIT](./LICENSE)
