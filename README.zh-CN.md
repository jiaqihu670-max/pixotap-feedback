# <img src="web/pixotap.png" width="36" alt=""> PixoTap Feedback

**让用户在应用里框出问题，把多个人的建议合成一份编程助手可以执行的任务。**

[English](README.md) · [下载源码 ZIP](https://github.com/jiaqihu670-max/pixotap-feedback/releases/download/v0.5.0/PixoTap-Feedback-0.5.0.zip) · [查看任务文件示例](docs/example-brief.md) · [其他平台接口](docs/API.md)

这是 PixoTap 生态中面向独立开发者的子项目。每个开发者运行自己的服务，反馈进入自己的 SQLite 数据库。收集、归并、审批和导出都无需注册账号或配置 AI 密钥。

## 让 AI 接入

先看[首页演示](https://feedback.pixotap.com/)（[GitHub Pages 备用入口](https://jiaqihu670-max.github.io/pixotap-feedback/)），再到[安装页复制提示词](https://feedback.pixotap.com/#install)，粘贴给能联网、读写项目和执行命令的编程助手。助手会从 GitHub 获取对应版本，按[接入说明](docs/CONNECT.md)操作。无需转发源码包，也可以选择[自行部署](https://feedback.pixotap.com/#install/manual)。

> 请从 https://github.com/jiaqihu670-max/pixotap-feedback 下载 v0.5.0 到项目外，先读 docs/CONNECT.md，再直接为当前项目接入 PixoTap。按项目平台接入带图标和文字的「反馈」按钮，普通用户只看到该入口，可免登录框选留言。只有验证通过的作者能进入工作台，查看可隐藏的自动总结并审批。只有我点批准后，才让我的 AI 在独立分支修改代码并测试，不推送、不发布。请分别验证两种身份，在作者端打开工作台，勿分享凭据。

**普通用户**在应用里只看到带图标和文字的「反馈」按钮，无需登录即可框选留言。公开页面、作者工作台和反馈组件支持简体中文、繁体中文、英语、日语、韩语、西班牙语、法语、德语和葡萄牙语。自动接入的网页组件默认跟随浏览器语言。手动省略 `data-locale` 时优先跟随页面语言。

**只有验证通过的作者**能进入工作台查看和审批。通过助手接入后，在作者自己的 Windows、Mac 或 Linux 桌面上进入工具包目录，运行 `node connect.mjs --repo "/path/to/app" --open` 即可重新打开工作台。保管好密钥和一次性登录链接。不要把审批入口、作者凭据或运行器配置打进用户安装包。

从 v0.3.0、v0.4.0 或 v0.4.1 升级时，先在原工具包目录运行 `node connect.mjs --repo "/path/to/app" --stop`，保留原有 `.codex-local/` 和项目路径，更新工具包后再用 `--open` 打开。详见[升级说明](docs/RUNNER.md#setup-from-the-ai-prompt)。

自动总结在收件端按本地规则生成。作者可隐藏总结、逐项查看原话、编辑、批准、搁置或批量处理。摘要与合并可能误判，不会因低频自动丢弃建议。外部用户需要能访问的 HTTPS 收件服务。开发者可以复用自己的主机，修复任务由开发机上的运行器领取，代码无需常驻收件服务器。

![在播放器上框选播放键并写下建议](docs/feedback.png)

## 先试一次

**仅限本机演示。** `npm run demo` 和不带项目参数的 `npm run codex` 让你在同一台电脑免登录体验两种身份。禁止将演示端口对外开放，或将演示里的工作台入口复制到正式应用。

安装 Node.js 24 或更高版本，运行下面三行。项目没有需要另行安装的运行依赖。

~~~sh
git clone --depth 1 --branch v0.5.0 https://github.com/jiaqihu670-max/pixotap-feedback.git
cd pixotap-feedback
npm run demo
~~~

1. 打开[本机播放器](http://127.0.0.1:4177)，点击「反馈」，拖动框选播放按钮，写下「把播放按钮放大一点」。
2. 点击「再框一处」，选中进度条，写下「提高进度条对比度」，一起发送。
3. 进入「作者工作台」，查看原话、位置、版本和预期变化。播放按钮的方案会写明从 62 px 放大到 82 px。可以改写、取消勾选或搁置。
4. 确认批准后，下载一份 Markdown 交给编程助手，或点「查看变化」返回播放器。演示支持播放键、收藏键、标题、封面、进度条的尺寸及进度条对比度预设。其他建议和手动改写的方案只生成文件。

试用数据保存在 `.demo/`。演示用本地预设展示审批效果，不连接外部模型，也不会改动你的项目代码。

## 批准后让 Codex 自动改代码

在已安装 Git、Node.js 24+ 和新版 Codex CLI 的本机，确认 `codex login status` 已登录。停止占用 4178 的其他服务，然后运行 `npm run codex`。无需手动复制账号凭证或设置运行器密钥。该模式始终逐批审批。

1. 打开[独立播放器](http://127.0.0.1:4191/)，点右上角「反馈」，选择一个控件并发送建议。可先试「把收藏按钮调到 50px」。
2. 进入[作者工作台](http://127.0.0.1:4178/#review)，核对项目、原话和方案，点「批准所选」→「批准并交给 Codex」。也可先编辑方案。批准前不会调用 Codex。
3. 处理窗口自动显示进度，可以关掉窗口后到「处理记录」复查。测试通过后点「查看变化」或刷新播放器。失败时先核对提示和本地分支。不要重复提交同一条。

内置项目是独立的本地 Git 仓库 `.codex-local/player/`，没有远端。只会接收 `app.css` 和 `player.js` 的改动。每批在临时副本里执行，另取干净副本运行 `node verify.mjs`。通过后创建 `pixotap/<批次号>`，并快进该播放器的 `local-preview`，下次启动保留已应用的修改。重新打开时用户原话、工作台记录和任务文件保存在 `.codex-local/player-data/`。停止服务请在终端按 Control+C。不要把本地服务映射到公网。

**接入创作者自己的工程**。复制 [examples/runner.json](examples/runner.json) 为 `runner.local.json`，填入专用 Git 工作副本的绝对路径、基础分支、允许修改的文件和测试命令，运行 `npm run codex -- runner.local.json`。建议保留 `branch`，核对测试通过的本地分支后再合并。使用 `fast-forward` 则通过后直接更新专用本地分支。切换项目使用独立数据目录。不会推送或发布。详见[运行器说明](docs/RUNNER.md)。

批准后，所选意见、控件位置及相关项目内容可能发给所登录的 Codex 服务，并消耗账号额度。请核对改动范围，在隔离的开发环境中运行，不要放入生产凭证。

## 接入自己的应用

只在本机收取反馈和审批时，在工具包目录运行 `npm start`，打开[作者工作台](http://127.0.0.1:4178/#review)，使用终端提示的本机密钥文件中的密钥登录。此命令不会启动运行器。

### 选择平台

Windows、Mac 和 Linux 开发者可在自己的电脑运行工作台和代码修复任务。Windows 参考 [PowerShell 安装命令](docs/CONNECT.md#windows-powershell)，使用个人 NTFS 目录保存私有状态。手机和平板用户只需打开已接入的应用，跨设备收件使用创作者的 HTTPS 地址。

- 原生 Windows WPF 项目添加 [C# 控件](native/PixoTapFeedback.Wpf.cs)，将图标作为 WPF Resource，在窗口根 Grid 调用 [Attach](docs/API.md#windows-wpf)。
- macOS、iOS、iPadOS 可用下方 SwiftUI 组件。Android Activity 可用 [Java 控件](docs/API.md#android-activity)。
- Windows、Mac、Linux、ChromeOS、iPhone、iPad、Android 的现代浏览器及 HTTP(S) WebView 复用网页组件。其他原生框架用自身的选区界面和[提交接口](docs/API.md#send-a-report)。

### 网页、Electron 和 WebView

本地 HTTP 页面只需在 `</body>` 前粘贴一行。

~~~html
<script defer src="http://127.0.0.1:4178/pixotap.js"></script>
~~~

### 放置反馈入口

默认显示完整图标和本地化的「反馈」文字。优先选择空闲的工具栏位置或不遮挡导航和主要操作的安全区域。网页可在宿主 CSS 设置 `--pixotap-offset-x`、`--pixotap-offset-y` 额外留白。只有空间特别紧张时才用 `data-icon-only="true"`，SwiftUI 对应用 `iconOnly: true`。

把下面的按钮放到导航栏、工具栏、侧边栏或页面正文，也可以给已有按钮加上 `data-pixotap-trigger`。同一页可放多个入口，脚本只需一份。用 `manual` 隐藏默认悬浮按钮，退出反馈后也不会重复出现。

~~~html
<button type="button" data-pixotap-trigger>
  <img src="http://127.0.0.1:4178/pixotap.png" width="24" height="24" alt=""> 反馈
</button>
<script defer src="http://127.0.0.1:4178/pixotap.js" data-position="manual"></script>
~~~

菜单事件也可调用 `window.PixoTapFeedback.open()`。悬浮模式支持 `top-left`、`top-right`、`bottom-left`、`bottom-right`。使用[透明图标](web/pixotap.png)时保持原比例，避免圆形遮罩裁掉右上角的指针。

想先接到另一款应用里，可以另开终端运行 `node examples/serve.mjs`，访问[独立示例网页](http://127.0.0.1:4190)。开发者面板的「接入指南」也能直接复制代码。

**给其他用户使用前，先部署自己的 HTTPS 服务。** 将脚本地址换成真实域名。给常用控件加稳定标识，便于把不同分辨率的报告归到同一位置。

~~~html
<button data-pixotap="player.play">播放</button>
<script defer src="https://feedback.example.org/pixotap.js"
        data-page="/player" data-version="1.4.0"></script>
~~~

使用 HTTP(S) 来源的 WebView 可直接复用。纯本地文件页和自定义协议请通过受信任的原生桥接层调用[提交接口](docs/API.md#send-a-report)。

### macOS 和 iOS

把 [PixoTapFeedback.swift](native/PixoTapFeedback.swift) 加入 macOS 14+ 或 iOS 17+ 工程。将 [pixotap.png](web/pixotap.png) 放入 Assets，命名为 `pixotap`。在整页根视图使用下面的修饰符。沙盒化的 Mac 应用需要允许发出网络连接。

~~~swift
PlayerView()
    .pixoTapFeedback(baseURL: URL(string: "https://feedback.example.org")!,
                     page: "/player", version: "1.4.0")
~~~

可给播放键加 `.pixoTapTarget("player.play")`。其他原生框架可以按[相同数据结构](docs/API.md)提交。

用同一个 Binding 将入口放到软件工具栏。也可以在菜单或已有按钮中设置 `showFeedback = true`。框选多处时，点「再框一处」后可直接发送先前写好的反馈，或返回修改上一条。

~~~swift
@State private var showFeedback = false

var body: some View {
    PlayerView()
        .toolbar {
            PixoTapFeedbackButton(isPresented: $showFeedback, size: 28)
        }
        .pixoTapFeedback(baseURL: URL(string: "https://feedback.example.org")!,
                         page: "/player", version: "1.4.0",
                         isPresented: $showFeedback, showsFloatingButton: false)
}
~~~

## 单独启动服务时的审批选项

`node connect.mjs` 和 `npm run codex` 始终要求作者审批。单独启动 `npm start` 时，设置 `PIXOTAP_REQUIRE_APPROVAL=1` 也能锁定人工审批。只有未锁定时才能开启全自动。当前页签会保留已保存的改写和勾选状态，变更的建议需要重新核对。退出登录会清除本页签草稿。

| 选择 | 处理方式 |
| --- | --- |
| 默认作者审批 | 用户发送后立即保存。后台按页面、控件和建议类型归并，展示预计改动。只有选中并确认的方案才会生成任务。 |
| 开启全自动 | 只对开启后收到的新反馈生效。正式服务从每批首条开始等 60 秒，演示等 10 秒。识别到的相反建议保留给作者。关闭后，尚未打包的建议回到待审批。 |
| 只用文件 | 每批保存在 `.data/briefs/`，也可从处理记录复制或下载。把整份文件交给自己的 Vibe Coding agent。 |
| 连接运行器 | 由独立进程领取任务，调用你选定的编程助手。在临时 Git 副本中修改，另取干净副本测试。默认创建本地分支。显式选择 `fast-forward` 后可自动更新专用工作副本。 |

**全自动改代码需要同时开启全自动、配置自己的编程助手和运行器。** 工作台上的开关只控制审批。没有运行器时，流程停在生成文件。历史上仅授权生成文件的批次不会在接入运行器后补发。系统不会推送 GitHub 或发布应用。

本地归并主要使用中英文关键词，也能识别其他支持语言的部分常见尺寸建议，可能遗漏复杂语义、否定或跨页面冲突。每份文件都保留所选建议原文、定位、验收要求和回退说明，供编程助手核对。首次接入建议先使用默认审批。

## 部署与自动执行

- 每个项目单独运行一个实例，使用独立的持久化目录。默认监听本机回环地址，作者接口需要凭据。请勿把默认端口直接映射到公网。
- 正式环境在 HTTPS 反向代理后运行，设置 `PIXOTAP_URL`、`PIXOTAP_ORIGINS`、`PIXOTAP_DATA`、随机的 `PIXOTAP_ADMIN_TOKEN` 和 `PIXOTAP_REQUIRE_APPROVAL=1`。[配置示例与接口说明](docs/API.md#hosting)列出了所有参数。
- 如需改代码，在服务和独立运行器上分别注入同一个 `PIXOTAP_RUNNER_TOKEN`，与作者密钥分开。复制 [examples/runner.json](examples/runner.json) 为 `runner.local.json`，修改专用仓库路径、基础分支、允许的文件、编程助手和测试命令。运行 `node runner.mjs runner.local.json --once` 领取一批，去掉 `--once` 后持续轮询。详见[运行器说明](docs/RUNNER.md)。
- 用户留言属于不可信输入。运行器和测试请放在隔离环境中，使用最小权限，远离生产凭证与部署权限。接入模型前先向用户说明反馈去向和保留周期。

一次最多提交 8 处，默认不截屏、不读取输入框内容。页面标识、位置、版本、用户留言及控件定位会发给开发者。涉及个人信息的路径请显式使用通用的 `data-page`，不要将用户姓名或密钥放入标识。运行 `npm test` 可验证后台、审批及 Git 流程。

[代码使用 MIT 许可](LICENSE) · [品牌图标使用范围](BRAND.md)
