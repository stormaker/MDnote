# MDnote 全流程研发与方法论总册

> **项目**：MDnote（macOS 原生桌面 Markdown 阅读与编辑器）
> **仓库**：https://github.com/stormaker/MDnote
> **最新版本**：`v0.1.3`（https://github.com/stormaker/MDnote/releases/tag/v0.1.3）
> **日期**：2026-12-23

## 目录

1. [第一部分：Typora 逆向分析报告（REA）](#第一部分typora-逆向分析报告rea)
2. [第二部分：MDnote 开发报工（2026-12-23）](#第二部分mdnote-开发报工2026-12-23)
3. [第三部分：AI 产品开发指导手册](#第三部分ai-产品开发指导手册)

---

## 第一部分：Typora 逆向分析报告（REA）

> 目标：`/Volumes/Docs/IO/MDnote/Typora.app`（与 `/Applications`、`~/Desktop` 下副本版本相同，均为 1.14.16）
> 工具：REA CLI 6.5.0（`rea`），仅做静态分析，**没有运行**目标程序。
> 证据原始 JSON 存放在 `~/.gemini/antigravity-cli/brain/7da3db5b-…/scratch/`。

### 0. 证据索引

| # | REA 操作 | Evidence ID | 内容 |
|---|---|---|---|
| E1 | `inspect_plist` | `ev_0fb6d113…0405` | Info.plist |
| E2 | `inspect_signature` | `ev_c4c2f077…1fa0` | 代码签名与 entitlements |
| E3 | `inspect_macho` | `ev_55365c91…c176` | Mach-O 头部与依赖库 |
| E4 | `trace_dylib_resolution` | `ev_52aee8fc…0573` | dyld 加载解析（结果：complete，无未解析镜像） |
| E5 | `inspect_native_dispatch_metadata` | `ev_a0f04d3d…2fc1` | ObjC 类、方法、ivar、协议 |
| E6 | `decode_interface_builder` | `ev_d91d711c…9a6d` | MainMenu、Document、Preferences 等 nib |
| E7 | `analyze_javascript_application` | `ev_628cef95…07a9` | TypeMark 前端 JS 图谱 |

下文标注说明：**[观察]** 是 REA 或原始字节直接给出的事实；**[推断]** 是我根据证据得出的结论；**[未知]** 是本次没能确认的部分。

---

### 1. 结论速览

Typora for macOS **不是 Electron 应用**。它由两部分组成：
- 外层是一个用 **原生 Objective-C 写的 Cocoa 壳**，体积约 1.6 MB/架构。
- 里面嵌着一个 **WKWebView**，加载约 33 MB 的 Web 前端，开发代号 **TypeMark**。

所见即所得的 Markdown 编辑器本体，几乎全部是 TypeMark 里的 JavaScript（`appsrc/main.js`，约 1.7 MB，已压缩但没有加密）。原生层负责的是窗口、文件、菜单、导出/打印、许可证、自动更新和系统集成。两层之间通过一个改造过的 **WebViewJavascriptBridge** 通信，命令采用“命名空间.方法”的形式。

```mermaid
flowchart LR
  subgraph Native["Typora (ObjC / AppKit)"]
    App["TyApplication / TyApplicationDelegate"]
    DC["DocumentController / Document (NSDocument)"]
    WC["TyWindowController (299 方法)"]
    CB["CommandBridge + 14 个 *Commands"]
    URL["DocWebViewURLHandler (WKURLSchemeHandler)"]
    Ext["PandocBridge / TyPDFEngine / IPicBridge / LicenseManager / Sparkle"]
  end
  subgraph Web["WKWebView: TypeMark/index.html"]
    Br["window.bridge (callHandler / callSync)"]
    Ed["File.editor.* (main.js)"]
    Lib["CodeMirror / MathJax4 / Mermaid / marked / Raven"]
  end
  App --> DC --> WC --> CB
  CB <-->|"webkit.messageHandlers._bridge / prompt('__bridge__')"| Br
  Br <--> Ed --> Lib
  URL -->|"typora-app / typora-theme / typora-user-images"| Web
  WC --> Ext
```

---

### 2. 包与二进制身份

| 项 | 值 | 来源 |
|---|---|---|
| Bundle ID | `abnerworks.Typora`，版本 1.14.16 (build 7791) | E1 [观察] |
| 主类 | `NSPrincipalClass = TyApplication`，`NSMainNibFile = MainMenu` | E1 |
| 最低系统 | macOS 12.0；使用 SDK macOS 27.2 / Xcode 27B52 构建 | E1, E3 |
| 架构 | Universal：x86_64 + arm64；arm64 UUID `BCC82541-1F58-3937-AA6A-91C63B96DA29` | E3 |
| 可执行 SHA-256 | `472cd7a7…8305` | 全部证据 |
| 签名 | Developer ID: **Abner Lee (9HWK5273G4)**，开启 Hardened Runtime，带时间戳 | E2 |
| Entitlements | `allow-jit`、`allow-unsigned-executable-memory`、`allow-dyld-environment-variables` | E2 |
| ATS | `NSAllowsArbitraryLoads = true`（允许任意 HTTP 加载） | E1 |
| 自动更新 | Sparkle 1.24（`SUFeedURL = https://typora.io/releases/macos.xml`） | E1, E3 |
| 支持的文档类型 | Markdown：md、markdown、mmd、mdown、mkd、mdwn、mdtxt、mdtext、rmarkdown、rmd、apib、qmd、mdx；纯文本 txt；文件夹（Viewer） | E1 |

**语言与链接库 [观察]**：E5 中解出 **100 个 ObjC 类、14 个 Category、31 个协议，Swift 元数据为 0**，说明这是纯 Objective-C 程序。依赖库（E3）有：WebKit、AppKit、PDFKit、Quartz、QuickLookUI、CoreLocation、Security、SystemConfiguration、IOKit、Carbon、UniformTypeIdentifiers、libz，外加 `@rpath/Sparkle.framework`。

**[推断]** 需要 JIT 和无签名可执行内存，是为了让 WebKit/JavaScriptCore 正常运行。`allow-dyld-environment-variables` 会削弱 Hardened Runtime 对 DYLD 注入的防护。

---

### 3. 原生层架构（基于 E5 的 ObjC 元数据）

#### 3.1 应用与文档骨架
- `TyApplication : NSApplication`，`TyApplicationDelegate`（94 个方法，同时是 `SUUpdaterDelegate` 和 `NSTouchBarProvider`）。
- `DocumentController : NSDocumentController` → `Document : NSDocument`（95 个方法），另有 `TextBundleDocument`（支持 `.textbundle`）。
- `Document` 的关键方法：`readFromData:ofType:error:`、`dataOfType:error:`、`saveToURL:…`、`syncToClient`/`syncToSelf`、`backupDocumentSnap:`（崩溃恢复快照，配合 `DocumentSnap`）、`convertToTextBundle:`、`isInCloud`、`presentedItemDidChange`。
- `DocumentFileWatcher`：同时使用 NSFilePresenter 和 POSIX 两种文件监听，带防抖（`finishDebounceTimer:`），并会忽略自身写入引起的变更（`shouldIgnoreChangeCausedByLocalWrite`）。
- `TyWindowController`（**299 个方法**，整个程序的中枢）：菜单 `op*:` 动作、导出、打印、侧边栏、专注/打字机模式等都在这里。
- `TTWindow : NSWindow`、标题栏左右两个 Accessory 控制器、`WordCountButton`/`WordCountPopover`、`TyTouchBar`（121 个方法）。

#### 3.2 WebView 宿主
- `DocWebView : WKWebView`：负责拖放、Services 菜单、拼写候选 Touch Bar、同步执行 JS（`evaluateJavascriptSync:`）、缩放和富文本粘贴。
- `DocWebViewURLHandler`（实现 `WKURLSchemeHandler`）：`webView:startURLSchemeTask:`，并有 `+mimeTypeForFileAtPath:`。
  - 二进制里的 scheme/host 字符串 [观察]：`typora-app`、`typora-theme`、`typora-user-images`、`typora-license`、`typora-root-url`、`typora-wkprint-style`，以及 `http://typora-app/`、`http://typora-theme/`。
  - [推断] 页面里的资源（应用自带资源、主题 CSS、用户本地图片）都经由这些自定义 scheme/host 走原生读取，绕开 WKWebView 对 `file://` 的限制。
- 遗留的 WebKit1 代码：`WebViewDelegate`、`WebViewProxy`/`WebViewProxyURLProtocol`、`PrintPanelAccessoryController` 仍实现 `WebFrameLoadDelegate`/`WebPolicyDelegate`。[推断] 这是从旧版 WebView 迁移后留下的兼容代码。
- Category `WKProcessPool (SharedProcessPool)`：多个窗口共用同一个 WebContent 进程池。

#### 3.3 Category / Swizzle（猴子补丁）
`NSObject (PrivateSwizzleCategory)`、`NSSpellChecker (RequestCandidatesSwizzling)`、`NSSavePanel (Catalina)`、`NSTask (timeout)`、`NSOperationQueue (Timeout)`；另有 `AGi18n` 系列 Category（NSMenu、NSButton、NSWindow 等），用于运行时本地化界面文字。

#### 3.4 外部能力模块
| 类 | 作用（由方法名推断） |
|---|---|
| `PandocBridge` | 检测 pandoc 路径和版本，通过 `runPandocWithArg:`/`export:to:optArgs:` 导入导出 docx、epub、latex 等格式 |
| `TyPDFEngine` + `YP*`（YPDocument、YPObject、YPXref…，共 14 个类） | 用 WKWebView 打印出 PDF，再由**自带的 PDF 对象解析器**修复链接、锚点和字体，并写入书签大纲（`buildOutlineWithObject:onPDF:`） |
| `IPicBridge` / `iPic*` | 图片上传：可通过 iPic 或 PicGo/PicList（`picgo-app`、`piclist-app`，以及 `http://127.0.0.1:36677/upload`）上传，也支持自定义命令 |
| `SpawnTask` | 启动外部进程（pandoc、自定义导出命令、上传器） |
| `QuickOpenCommands` | 用 Spotlight（`NSMetadataQuery` 谓词）和文件枚举实现快速打开 |
| `LicenseManager` + `Crypto` | 试用期、在线和离线激活、设备指纹、签名校验（详见 §6） |
| `Updater` | Sparkle 委托 |
| `Setting` | 封装 NSUserDefaults，提供主题、深色模式，以及分析事件队列（`addAnalyticsEvents:`/`popAnalyticsEvents`） |

---

### 4. 原生 ↔ JS 桥（核心机制）

#### 4.1 传输通道 [观察]
- `index.html` 的内联脚本定义了 `window.bridge = {registerHandler, callHandler, _handleMessageFromObjC}`。
  - **异步调用**：`webkit.messageHandlers["_bridge"].postMessage({handlerName, data, callbackId})`，原生端由 `WKWebViewJavascriptBridge` 的 `userContentController:didReceiveScriptMessage:` 接收。
  - **同步调用**：`bridge.callSync(method, data)` 会执行 `prompt("__bridge__", JSON.stringify(dict))`。原生端 `CommandBridge` 实现了 `WKUIDelegate` 的 `webView:runJavaScriptTextInputPanelWithPrompt:defaultText:…completionHandler:`。[推断] 原生端拦截这个特殊的 prompt，把返回值放进 completionHandler，从而在 WKWebView 里实现**同步**的 JS→原生调用。这是 WKWebView 应用里常见的做法。
- 原生调用 JS：`callHandler:data:responseCallback:`、`triggerEvent:data:`、`evaluateJavaScriptSync:`。

#### 4.2 命令分发 [观察 + 推断]
- `CommandBridge -registerJavascriptAPIs`，带有访问器 `quickOpen / path / contextMenu / menu / images / documentCommands / windowCommands`。
- `CommandsBase`（提供 `selectorForWebScriptName:`、`callMethod:data:`）的 14 个子类：`Clipboard`、`ContextMenu`（169 个方法）、`Controller`、`Document`、`Image`、`Library`、`Menu`、`Path`、`QuickOpen`、`Setting`、`Touchbar`、`Window`、`Word`、`*Commands`。
- 前端里静态找到 **106 个不同的 handler 名**，按命名空间统计：`window.`(46) `library.`(36) `path.`(34) `touchBar.`(30) `controller.`(30) `document.`(25) `images.`(20) `clipboard.`(12) `quickOpen.`(10) `word.`(8) `contextMenu.`(8) `setting.`(6) `logger.`(4) `menu.`(2)。
- [推断] 分发流程：`"path.openFile"` 先按命名空间找到 `PathCommands` 实例，再由 `selectorForWebScriptName:` 把方法名映射成 ObjC selector 并调用。

#### 4.3 菜单 → 编辑器
E6 从 MainMenu 和 Document 两个 nib 解出 231 个 action 连接和 201 个不同的 selector，例如 `opHeader1:`…`opHeader6:`、`opTable:`、`opMathBlock:`、`opAlertTip/Note/Important/Warning/Caution:`（GitHub 风格提示块）、`toggleSourceMode:`、`toggleFocusMode:`、`toggleTypeWriterMode:`、`exportPDF:`、`uploadAllImage:` 等。这些 `op*:` 在 `TyWindowController` 里都有同名实现（E5）。[推断] 实现方式是把操作转发给 JS 端的 `File.editor.UserOp` / `stylize` 去执行。

---

### 5. TypeMark 前端（E7 + 文件检查）

| 路径 | 说明 |
|---|---|
| `index.html` | 宿主页面，内联了 bridge 引导脚本（共 5 段内联 JS，REA 未分析这部分，见局限） |
| `appsrc/main.js` (1.71 MB) | 编辑器主体，用 SystemJS 打包，**压缩但没有加密或混淆** |
| `appsrc/window/frame.js` (1.71 MB) | 与 main.js 结构相同的另一份构建，[推断] 用于另一种窗口形态 |
| `appsrc/finder-worker.js` | 文件树和搜索用的 Worker，`require("path")`、chokidar |
| `page-dist/` | React（CRA）构建的设置页、欢迎页、许可证页（`Preferences.*.js`、`LicenseIndex.*.js`、`WelcomeIndex.*.js`） |
| `lib/` | CodeMirror 模式包、**MathJax 4**（含 xypic）、Mermaid 和 ZenUML、flowchart/sequence 图（`diagram.min.js`）、aws-sdk（[推断] 用于 S3 图床）、bootstrap |
| `lib/bin/{arm,x64}/rg` | 自带的 **ripgrep** 二进制，用于全局搜索 |
| `style/themes/` | 内置主题：github、gothic、newsprint、night、pixyll、whitey |

**编辑器子系统 [观察：`File.editor.*` 标识符出现次数]**：`imgEdit`、`sourceView`（源码模式，基于 CodeMirror）、`library`（文件树和侧栏）、`selection`、`stylize`、`export`、`mathBlock`/`mathInline`、`UserOp`、`tableEdit`、`undo`、`fences`（代码块）、`nodeMap`（文档节点树）、`diagrams`、`spellChecker`、`searchPanel`、`quickOpenPanel`、`store`、`writingArea`。

**同一套代码跑多个平台 [观察]**：`File.isMac`(201 次)、`File.isNode`(151)、`File.isWin`(102)、`reqnode`(195)；Worker 路径写作 `(debugMode?"lib":"lib.asar")+"/image-worker.js"`。[推断] Windows/Linux 的 Electron 版和 macOS 的 WKWebView 版共用一份前端代码，按运行时分支切换；macOS 上 Node 相关分支应当不会执行。

**E7 图谱统计 [观察]**：494 个节点、2740 条边；`electron-renderer`=1（只是 index.html 被归类为渲染页）；`browser_windows`、`preload`、`ipc` 均为 0，与“非 Electron”的结论一致。识别出的端点和存储：
- `https://typora.io/api/endpoint`
- `http://127.0.0.1:36677/upload`（PicGo 本地服务）
- `localStorage.{get,set,remove}Item/clear`

**外部服务 [观察：字符串]**：`typora.io`/`store.typora.io`/`support.typora.io`、中国区 `typoraio.cn`/`support.typoraio.cn`/`dian.typora.com.cn`、`dict.typora.io`、`latex.codecogs.com`、**Sentry**（`…@sentry.typora.io`，使用 Raven 客户端）。

---

### 6. 许可证子系统（只看架构，不涉及绕过）

`LicenseManager` 的方法包括：`fingerPrintOld/New`、`+rawMachineId`、`deviceLabel`、`ensureInstallDate`、`dayRemains`、`activate:with:force:callback:`、`deactivate:`、`renew`、`offlineActivationMachineCode`、`offlineActivation:callback:`、`verifySig:`、`readLicenseInfo`/`writeLicenseInfo`、`sendPost:data:host:callback:`。`Crypto` 提供 `hash`、`verify:with:` 和 AES 加解密。

[推断] 流程大致是：用设备指纹加邮箱和激活码向服务器激活，服务器返回签名，本地验签后用 AES 加密保存；没有激活时按安装日期计算试用天数；另有离线激活通道。按照合规边界，本报告**没有**提取密钥，也没有分析校验逻辑的弱点。

---

### 7. 局限与未知

- **没有反编译函数体**：本机没有 Hopper、Ghidra、IDA 或 rizin（`rea providers` 只列出 native-macos、artifact-graph 等元数据类 provider）。所以 §4.2 的分发细节、§6 的流程都是根据**方法名和字符串推断**的，没有看到伪代码。
- JS 只分析了 `appsrc/main.js`、`frame.js`、`finder-worker.js` 和 `index.html` 这 4 个文件；另外 184 个文件（lib/、page-dist/、locales/）只做了清点。`index.html` 的 5 段内联 JS 没有纳入 REA 图谱，bridge 部分是我人工阅读的。
- 全部是静态分析，没有观察过运行时行为。上面列出的端点只代表“代码里存在”，不代表“一定会被请求”。
- 没有确认 `frame.js` 和 `main.js` 的具体用途差异。

### 8. 建议的下一步

1. 安装 Ghidra（或 Hopper）后用 `rea open_binary` + `function` 反编译 `CommandsBase -callMethod:data:`、`CommandBridge -webView:runJavaScriptTextInputPanelWithPrompt:…`、`DocWebViewURLHandler -webView:startURLSchemeTask:`，把 §4 的推断落实成代码级证据。
2. 对 `main.js` 用 `trace-application-feature` 追踪单个功能（例如 `File.editor.export` → `bridge.callHandler`）。
3. 如需运行时佐证，可用 `capture-native-ui-scenario` 或 Safari Web Inspector（需打开 WKWebView 的 inspectable）观察实际的桥接消息。

---

## 第二部分：MDnote 开发报工（2026-12-23）

> **项目名称**：MDnote（macOS 原生桌面 Markdown 阅读与编辑器）
> **技术栈**：TypeScript + Vite + CodeMirror 6 + markdown-it + KaTeX + Highlight.js + IconPark + Rust + Tauri v2（原生 WKWebView）
> **代码仓库**：https://github.com/stormaker/MDnote
> **当前已安装版本**：`/Applications/MDnote.app`（`v0.1.3`，体积 **11.05 MiB**，DMG 约 **4.99 MiB**）
> **最新 Release**：https://github.com/stormaker/MDnote/releases/tag/v0.1.3

---

### 一、工作总览

| 阶段 | 核心产出 | 关键结果 |
| :--- | :--- | :--- |
| 1. 逆向分析与对标 | [Typora-REA逆向分析报告.md](file:///Volumes/Docs/IO/MDnote/Typora-REA逆向分析报告.md) | 确认 Typora macOS 为「纯 ObjC 原生壳 + WKWebView (TypeMark JS)」架构，**非 Electron** |
| 2. 反编译器环境准备 | OpenJDK 21 + Ghidra 12.1.4 | 完成安装与 SHA-256 校验，解压至 `~/Tools/ghidra_12.1.4_PUBLIC` |
| 3. 架构重构与核心开发 | `MDnote`（TypeScript + Rust / Tauri v2） | 完成原生能力层、编辑器核心层、导出引擎、主题系统与 i18n |
| 4. UI 打磨与功能迭代 | 极简 macOS 界面 + IconPark + 偏好设置面板 | 基于截图多轮快迭代，修复 4 个典型渲染与状态持久化问题 |
| 5. 系统集成与发布 | 文件关联、DMG 打包、GitHub 开源发布 | 建公开库 `stormaker/MDnote`，发布 `v0.1.0` ~ `v0.1.3` |

---

### 二、阶段一：逆向工程分析与架构拆解

#### 2.1 REA 静态分析方法与发现
使用 **REA 6.5.0** 对 `Typora.app`（1.14.16，48 MB，Universal x86_64/arm64）执行纯静态检查（未运行目标程序）：
- **二进制与签名**：`inspect_plist`、`inspect_signature`、`inspect_macho`、`trace_dylib_resolution`
  - Developer ID: Abner Lee，开启 Hardened Runtime，但包含 `allow-jit`、`allow-unsigned-executable-memory`、`allow-dyld-environment-variables`。
- **原生层元数据**：`inspect_native_dispatch_metadata`
  - 共解出 **100 个 ObjC 类、14 个 Category、31 个协议，Swift 元数据为 0**。
  - 核心骨架：`TyApplication` → `DocumentController` → `Document` → `TyWindowController`（299 个方法）→ `CommandBridge` + 14 个 `*Commands` 子类。
- **WebView 与 JS 桥**：
  - `DocWebViewURLHandler`（`WKURLSchemeHandler`）处理 `typora-app` / `typora-theme` / `typora-user-images` 自定义协议。
  - 异步桥：`webkit.messageHandlers._bridge.postMessage`。
  - 同步桥：`prompt("__bridge__")` 由原生 `WKUIDelegate` 拦截返回。
  - 前端 `appsrc/main.js`（1.71 MB）仅压缩未加密，含 CodeMirror、MathJax 4、Mermaid、ripgrep 与 Raven/Sentry。
- **Nib 与交互**：`decode_interface_builder` 解出 231 个 action 连接与 201 个 selector。

#### 2.2 反编译环境准备
- 通过 Homebrew 安装 `openjdk@21`。
- 下载并校验 `Ghidra 12.1.4`（SHA-256 完全匹配 `ddac49f9…d4db`），解压至 `~/Tools/ghidra_12.1.4_PUBLIC`。

---

### 三、阶段二：架构设计与技术选型

对标 Typora「原生壳 + WebView 编辑器」的低内存设计思想，用 **Rust + TypeScript** 彻底重写外壳与能力层：

```text
┌────────────────── MDnote.app (11.05 MiB) ──────────────────┐
│ Rust 原生外壳与能力层（Tauri v2 / macOS 原生 WKWebView）     │
│  ├─ fs_commands.rs       文件读写/目录树/全文搜索/assets图片 │
│  ├─ theme_commands.rs    CSS+可选JS主题管理与导入           │
│  ├─ export_commands.rs   HTML / Headless PDF / Pandoc Word │
│  ├─ settings_commands.rs settings.json 原子读写持久化       │
│  ├─ watcher_commands.rs  notify 外部文件变更监听            │
│  └─ lib.rs               原生菜单栏、文件关联、打开事件     │
├──────────────── Tauri Typed IPC (invoke/event) ────────────┤
│ TypeScript 编辑器与 UI 层（Vite + CodeMirror 6）            │
│  ├─ editor.ts / livePreview.ts  所见即所得与源码双模式      │
│  ├─ markdown.ts                 markdown-it+KaTeX+hljs     │
│  ├─ settings.ts / i18n.ts       持久化设置与简/繁/英三语    │
│  ├─ icons.ts                    IconPark 线性图标封装       │
│  └─ main.ts / styles.css        极简macOS UI与毛玻璃右键菜单│
└────────────────────────────────────────────────────────────┘
```

**体积对比**：Typora.app **48 MB** → MDnote.app **11.05 MiB**（DMG **4.99 MiB**）。

---

### 四、阶段三：核心功能需求与实施明细

| 需求项 | 提出要求 | 实施落地 |
| :--- | :--- | :--- |
| **双模式编辑** | 去除分栏和阅读模式，仅保留「所见即所得」与「源码模式」 | CodeMirror 6 + `Compartment` 动态切换 `wysiwygLivePreview` 与 `lineNumbers`，快捷键 `⌘/` 或底栏 `</>` 一键切换，底层共用同一份 Markdown 文本 |
| **所见即所得渲染** | 标题/粗体/删除线/代码/链接/引用/分割线/复选框/表格/公式 | `src/livePreview.ts` 实时装饰；光标移入该行自动展开源码，移出自动渲染，零格式丢失 |
| **分级目录 (TOC)** | 侧栏大纲树可折叠；去除 `+TOC` 按钮；文档内 `[TOC]` 实时渲染 | H1–H6 嵌套树带 `▾/▸` 折叠箭头，点击任意节点直达对应标题；`[TOC]` 在编辑区、导出 HTML/PDF 中自动渲染为嵌套可点击目录 |
| **数学公式渲染** | 离线渲染 `$...$` 与 `$$...$$` | 内置 **KaTeX**（`katex.min.css` 内联打包），导出 Word 时由 Pandoc `--from=gfm+footnotes+tex_math_dollars` 转为原生公式 |
| **CSS+JS 显示模板** | 兼容 Typora `.css` 主题及可选 `.js` 脚本，英文单列菜单 | 预览与导出统一使用 `<div id="write">` 容器；导入 6 套 `.css` 主题至 `~/Library/Application Support/mdnote/themes/`；原生 **主题** 菜单去重合并为 `Github / Newsprint / Night / Gothic / Pixyll / Whitey` + `导入主题…` |
| **HTML / PDF / Word 导出** | 导出功能放入原生菜单栏「文件 → 导出」 | HTML 单文件内嵌 CSS/KaTeX/高亮；PDF 自动探测 Chrome/Edge/Chromium 无头渲染；Word 调用本机 `pandoc 3.9` 支持目录、章节编号、参考模板与相对图片路径 |
| **Live Save 自动保存** | 编辑随时自动保存，但**不显示底部保存状态文字**避免干扰专注 | 已打开文件 600ms 静默落盘，未保存草稿 450ms 暂存；仅出错时提示 |
| **图片粘贴自动归档** | 剪贴板粘贴图片自动在根目录建 `assets/` 保存 | Rust `fs_save_image_to_assets` 自动建目录并防重名递增；启用 Tauri `assetProtocol` 直接渲染本地 `assets/` 图片 |
| **极简 macOS UI** | 参考 Typora 布局、滚轮贴最右、侧栏可收起、IconPark 图标 | `titleBarStyle: "Overlay"` + `hiddenTitle: true`；移除顶部双工具栏；侧栏右上角加收起按钮；全应用替换为 `@icon-park/svg` 线性图标 |
| **毛玻璃右键菜单** | 对齐 macOS 原生质感与级联子菜单 | `backdrop-filter: blur(24px)`，支持段落（`⌘1`–`⌘6`、`⌘0`、`⌥⌘Q/O/U/X`）、格式、插入（含 `[TOC]`/表格/公式/代码块）、显示模式、导出 |
| **设置面板与持久化** | 7 大分类参考 Typora，所有设置自动持久化到本地 JSON | `src/settings.ts` + Rust `settings_commands.rs` 原子写入 `~/Library/Application Support/mdnote/settings.json`，通用页提供可点击路径与 Finder「打开」按钮；移除关于页技术栈字样 |
| **字体缩放与 View 菜单** | `⌘+` / `⌘-` 放大缩小字体，并在原生菜单栏列出对应快捷键 | `⌘=`/`⌘+`、`⌘-`、`⇧⌘0` 实时调整 10–36px 并持久化；**视图** 菜单补齐全部 11 项功能与快捷键 |
| **i18n 多语种** | 支持简体中文、繁體中文、English | `src/i18n.ts` 无依赖字典，设置中切换立即刷新界面并持久化 |
| **启动与关闭体验** | 默认打开空白文档、去掉占位提示文字、双击标题改名、关闭时未保存提示 | 默认 `startupBehavior: "new"`，移除 placeholder；双击 `#doc-title` 行内重命名；关闭窗口时 `onCloseRequested` 弹出 **保存 / 不保存 / 取消** |
| **文件类型关联** | 与 Markdown 文件类型注册，双击/打开方式直达对应文件 | 配置 `fileAssociations`（`md`/`markdown`/`mmd`/`txt` 等 14 种扩展名），执行 `lsregister -f`，Rust 接入 `RunEvent::Opened` 兼容冷启动与热启动 |

---

### 五、关键问题排查与根因修复记录

1. **Cargo 首次编译卡顿 8 分钟无 `target` 目录**
   - **根因**：未配置镜像源，Cargo 默认连接 `index.crates.io` 极慢，而本机 `~/.cargo/registry/cache` 已有 1.3 GB `rsproxy.cn` 缓存。
   - **修复**：在项目本地 `src-tauri/.cargo/config.toml` 配置 `rsproxy-sparse`，依赖拉取耗时从 >8 分钟降至 **<10 秒**，首次全量 Release 编译 **53 秒**，后续增量编译 **12–15 秒**。
2. **WYSIWYG 编辑区整页空白**
   - **根因**：CodeMirror 6 的 `ViewPlugin` 禁止返回跨换行符（`\n`）的 `Decoration.replace`，示例文档中的多行 `$$...$$` 数学块触发内部异常导致视图中断渲染。
   - **修复**：改为按行扫描、单行装饰 + 防重叠区间跟踪（`addSingleLineDeco`），数学块与 GFM 表格均采用「隐藏分隔行 + 单行 Widget 挂载」方案。
3. **标题下划线与选中浅绿填充**
   - **根因**：`defaultHighlightStyle` 默认给标题加下划线，且 `highlightSelectionMatches()` 会把相同词高亮为浅绿背景。
   - **修复**：移除 `highlightSelectionMatches()`，强制 `.cm-live-h` 系列 `text-decoration: none` 与 `.cm-selectionMatch` 透明。
4. **`settings.json` 每次启动都被旧值 `"restore"` 覆盖**
   - **根因**：`init()` 同步调用 `applyTheme()` → `saveSettings()`，在异步读取磁盘 `settings.json` 完成前就用旧 `localStorage` 覆盖了磁盘文件；同时旧脚本用 `pkill -f "/Applications/MDnote.app"` 未真正终止二进制名 `mdnote`。
   - **修复**：`applyTheme/applyMode` 增加 `persist = false` 参数供启动阶段调用，且改用 `killall mdnote` 彻底重启。实测重启后 `settings.json` 稳定保持 `"startupBehavior": "new"`。

---

### 六、验证与发布记录

- **导出冒烟测试**：成功生成 `sample.html`（291 B）、`sample.pdf`（27 KB，Chrome `--headless=new`）、`sample.docx`（10 KB，Pandoc 3.9 含公式）。
- **文件关联验证**：`plutil -extract CFBundleDocumentTypes` 确认 12 个 Markdown 扩展名 + 2 个文本扩展名均以 `Editor / Default` 注册。
- **GitHub 发布历程**：
  - `v0.1.0`：初始开源版本与 DMG（4.99 MiB）
  - `v0.1.1`：补齐 macOS 文件类型关联与 `RunEvent::Opened`
  - `v0.1.2`：新增「文件 → 最近打开」子菜单、修复空白启动覆盖问题、双击标题重命名
  - `v0.1.3`：新增关闭窗口未保存确认对话框（保存 / 不保存 / 取消）
- **后续交付约定**：修改阶段仅执行本地 `--bundles app` 编译安装供测试，**待明确确认后再统一打 `.dmg`、推送与发布 GitHub Release**。

---

### 七、后续可迭代清单（Backlog）

- [ ] 编辑区 WYSIWYG 支持行内渲染本地 `assets/` 图片缩略图（目前在预览/导出与 `TableWidget` 已就绪）
- [ ] **主题 / 文件 → 最近打开** 菜单支持运行中动态刷新（当前启动时从 `settings.json` 构建）
- [ ] 增加 Mermaid / 流程图 / 时序图离线渲染支持
- [ ] 为 `MDnote.app` 配置 Apple Developer ID 签名与 Notarization 公证，免除 Gatekeeper 提示

---

## 第三部分：AI 产品开发指导手册

> 本手册总结了用 **AI Agent 协同开发一款原生桌面级产品（MDnote）** 的完整方法论，适用于「对标现有标杆软件 → 快速架构重构 → 高频截图驱动迭代 → 打包发布」的全流程。

---

### 1. 核心心法：把 AI 当作“全栈工程合伙人”，而非代码片段生成器

1. **先证据，后设计**：有标杆产品时，先做只读静态分析（如 REA / `otool` / 资源清点），看清它的**真实架构**（例如 Typora macOS 是 ObjC + WKWebView 而非 Electron），避免盲目选型导致体积臃肿。
2. **明确架构边界，一次定型**：桌面应用优先划分「原生能力层（Rust / Tauri）」与「交互编辑层（TypeScript）」，用强类型 `bridge.ts` 统一封装 IPC 调用，后续加功能只需横向扩展模块，不会牵一发而动全身。
3. **小步快跑，视觉驱动**：对于桌面/前端产品，**一张标注红框的截图抵得上十段文字描述**。发现视觉瑕疵或交互不顺，直接截图 + 一句话指出目标，AI 能精准定位到具体 CSS/插件/配置行。
4. **本地测试与正式发布严格解耦**：开发期只跑增量构建（`--bundles app`，12~15 秒），**禁止每次小改动都打 DMG 或发 Release**；等一轮验收通过后再统一升版本号、打包 DMG、推送 GitHub Release。

---

### 2. 标准七阶段开发流水线

```mermaid
flowchart LR
  S1["1. 对标与分析"] --> S2["2. 架构与选型"]
  S2 --> S3["3. 垂直切片原型"]
  S3 --> S4["4. 截图驱动打磨"]
  S4 --> S5["5. 原生能力集成"]
  S5 --> S6["6. 根因排查与瘦身"]
  S6 --> S7["7. 门禁打包与发布"]
```

#### 阶段 1：对标分析（Benchmark & Evidence）
- **目标**：搞清楚标杆软件的包结构、语言、核心子系统和外部依赖。
- **原则**：只做静态分析，区分 `[观察]`（事实）、`[推断]`（合理推测）、`[未知]`（待验证）；不涉及任何破解或绕过合规边界。
- **产出**：一页式架构报告（模块图 + 技术栈表 + 核心功能清单）。

#### 阶段 2：技术选型与目录分层
- **轻量桌面推荐组合**：**Tauri v2（Rust + 系统原生 WKWebView）+ TypeScript + Vite**
  - 相比 Electron 动辄 150 MB+，MDnote 仅 **11 MB（DMG 5 MB）**，启动秒开。
- **推荐目录结构**：
  ```text
  app/
  ├── src/                  # TypeScript 前端层
  │   ├── bridge.ts         # 唯一调用原生能力的强类型网关
  │   ├── editor.ts         # 核心编辑引擎封装
  │   ├── livePreview.ts    # 所见即所得装饰/组件扩展
  │   ├── markdown.ts       # 解析、渲染、公式、HTML导出模板
  │   ├── settings.ts       # 配置模型与磁盘持久化
  │   ├── i18n.ts           # 多语言字典（zh-CN / zh-TW / en）
  │   ├── icons.ts          # 统一图标库封装（如 IconPark）
  │   ├── styles.css        # CSS 变量主题系统
  │   └── main.ts           # 状态与事件编排
  └── src-tauri/            # Rust 原生能力层
      ├── src/lib.rs        # 窗口、菜单栏、生命周期事件
      └── src/commands/     # 按领域拆分的原生命令模块
          ├── fs_commands.rs
          ├── theme_commands.rs
          ├── export_commands.rs
          ├── settings_commands.rs
          └── watcher_commands.rs
  ```

#### 阶段 3：垂直切片原型（先跑通主链路）
- 第一轮只做「能打开 → 能编辑 → 能保存 → 能导出」的最小闭环。
- **先跑一次冒烟测试**：例如直接用命令行验证 `pandoc --to=docx` 和 `Chrome --headless=new --print-to-pdf`，确保外部引擎可用后再接 UI。

#### 阶段 4：截图驱动的 UX 极简打磨
- 每次迭代只改 1~3 个聚焦点，优先做减法：
  - **去冗余模式**：如果核心场景是所见即所得 + 源码，果断砍掉分栏/纯阅读等中间态。
  - **去视觉噪音**：取消多余工具栏、隐藏非关键实时状态文字、去掉空白页占位提示、统一单列菜单命名风格。
  - **原生感细节**：macOS `titleBarStyle: "Overlay"` + `hiddenTitle: true`、毛玻璃级联右键菜单、统一线性图标库（`@icon-park/svg`）。

#### 阶段 5：原生操作系统深度集成
桌面应用要做到“像原生软件”，重点检查这 6 项清单：
- [ ] **文件关联**：`tauri.conf.json` 配置 `fileAssociations`（生成 `CFBundleDocumentTypes`）+ `lsregister -f` + `RunEvent::Opened`（兼顾冷启动缓存队列与热启动事件）。
- [ ] **自动保存 & 退出保护**：编辑时静默防抖落盘；关闭窗口用 `onCloseRequested` 拦截未保存更改，弹出 **保存 / 不保存 / 取消**。
- [ ] **配置文件持久化**：用 Rust 原子写（先写 `.tmp` 再 `rename`）保存 `settings.json`，并在设置页提供一键 Finder 定位打开。
- [ ] **快捷键与原生菜单对齐**：常用功能（`⌘/`、`⌘+`/`⌘-`、`⇧⌘L`、`⌘,`、`⌘E`）同时在代码与原生菜单栏中注册。
- [ ] **最近打开 (`Open Recent`)**：持久化记录路径，提供「清除菜单」。
- [ ] **资源本地化**：粘贴图片自动建 `assets/` 目录防重名保存，配合 `assetProtocol` 直接渲染。

#### 阶段 6：高频踩坑与避坑清单（来自本次实战）

| 常见坑 | 表现 | 标准解法 |
| :--- | :--- | :--- |
| Cargo 下载极慢 | 构建卡住好几分钟无 `target` | 项目级 `.cargo/config.toml` 配 `rsproxy-sparse` 镜像，不污染全局配置 |
| CodeMirror 6 视图空白 | 编辑区整页白屏无报错 | `ViewPlugin` **禁止**跨换行符 `Decoration.replace`；改用按行隐藏/挂载 Widget + 区间防重叠跟踪 |
| 编辑器多余下划线/高亮 | 标题带下划线、相同词浅绿底 | 移除 `highlightSelectionMatches()`，在样式中覆盖 `defaultHighlightStyle` 默认下划线 |
| 启动配置被旧缓存覆盖 | 改了 `settings.json` 重启又变回去 | 启动阶段调用 `applyTheme/applyMode` 时传 `persist = false`，先异步读盘再决定是否恢复草稿 |
| 旧进程未退出导致“改了没生效” | `open App.app` 只激活了旧窗口 | 用 `killall <binary_name>`（如 `killall mdnote`）而非模糊 `pkill -f` |
| macOS 找不到 `dirs::config_dir()` | 以为在 `~/.config/` | macOS 上 `dirs::config_dir()` 指向 `~/Library/Application Support/` |

#### 阶段 7：发布门禁（Release Checklist）
只有在你**明确验收测试完成**后，才执行发布步骤：
1. 核对 `tauri.conf.json` 与 `Cargo.toml` 版本号一致。
2. 执行 `npx tauri build --bundles app,dmg`。
3. 核验 `Info.plist`（版本、权限、文件关联）与 DMG 体积。
4. 安装到 `/Applications/` 并执行 `lsregister -f`。
5. `git commit` + `git push origin main`。
6. `gh release create vX.Y.Z <dmg> --notes "..."`。
7. 在 Release Notes 中附未签名本地包提示：`xattr -cr /Applications/<App>.app`。

---

### 3. 与 AI 高效协作的提问模板

- **提出功能要求**（范围 + 约束 + 验收标准）：
  > 「在设置面板增加 XX 项，自动持久化到 `settings.json`，并在 XX 菜单中提供对应快捷键；先只编译安装本地 `.app` 供我测试，不要打包 DMG 或发 Release。」
- **反馈 UI 问题**（截图 + 红框 + 目标）：
  > 「[贴图] 去掉红框里的下划线和浅绿填充，滚动条贴齐窗口最右侧。」
- **要求根因定位**（现象 + 复现条件）：
  > 「点击 `.md` 选择 MDnote 没有打开对应文件，检查 `Info.plist` 文件关联和启动打开事件。」
- **统一收尾发布**：
  > 「测试全部通过，请升版本为 `vX.Y.Z`，打包 DMG，推送 GitHub 并发布 Release。」

---

### 4. 一句话原则

**先用静态证据看清边界，再用 Rust + TS 做最小闭环，用截图高频打磨体验，用本地 JSON 守护用户数据，最后经人工验收后再统一打包发布。**
