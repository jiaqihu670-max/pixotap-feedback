# PixoTap Feedback v0.5.0 · Integration guide for coding assistants

[中文操作说明](#中文操作说明) · [Walkthrough](https://feedback.pixotap.com/) · [AI setup](https://feedback.pixotap.com/#install) · [Self-hosting](https://feedback.pixotap.com/#install/manual)

## English quick start

Perform the integration and checks in the user's project. Reply in their language. Preserve their work. Keep the Feedback button public and the review dashboard private. Never approve real suggestions, enable unattended approval, push changes or publish the app.

1. **Get the kit.** Use an existing v0.5.0 checkout or [download the release ZIP](https://github.com/jiaqihu670-max/pixotap-feedback/releases/download/v0.5.0/PixoTap-Feedback-0.5.0.zip) to a persistent private location outside the app repository and any web root. Verify the source, version in `package.json` and scripts. Check for an [existing connection](RUNNER.md#setup-from-the-ai-prompt) before installing. The public site only distributes the guide and code.
2. **Choose the environment.** For users on other devices, use an authorized HTTPS host as described below. If unavailable, complete local integration and state exactly what is still needed for remote users. Never ship a loopback address or expose the local demo. A working local setup requires Node.js 24+, Git, a signed-in Codex CLI or a configured noninteractive coding agent, clean tracked UI files and a meaningful test command that works in a fresh clone.
3. **Connect a local project.** From the kit directory, adapt this example to the actual Git root, tracked entry, allowed files and tests. The launcher creates a dedicated worktree and starts the local service and worker. The worker tests approved fixes and creates local branches. On restart, the launcher checks the current widget without reinstalling it. If you switched branches or replaced the local script with a production endpoint, return to the integrated checkout before restarting. Never overwrite a production endpoint.

~~~sh
node connect.mjs --repo "/path/to/app" --entry index.html --files '["index.html","src/style.css"]' --test '["node","--test"]'
~~~

4. **Embed only the Feedback button.** For a tracked HTML entry, `--entry` installs the widget. Otherwise omit it, retain `--files` and integrate the returned widget URL once in the web app's root layout. Choose the [platform adapter](API.md#platforms) that matches the app. Prefer a visible, localized label next to the full icon in a free toolbar slot or safe corner. For an unsupported native toolkit, implement selection in its own UI and [send the same payload](API.md#send-a-report). New automatic installs use `data-locale="auto"` to follow each browser. For an app with a user-selected language, bind the widget to that language instead. Keep author buttons, login links, keys, private configuration and worker controls out of the public app.
5. **For a public project**, deploy one [HTTPS inbox](API.md#hosting) per app on the creator's authorized infrastructure. Use durable storage, allowed origins, separate private admin and worker tokens, and `PIXOTAP_REQUIRE_APPROVAL=1`. Point clients to that HTTPS origin. Run a [dedicated worker](RUNNER.md#separate-service-and-worker) on an isolated development machine with the same runner token, the server origin, a clean checkout, `branch` mode, a file allowlist and tests. Keep it online with `node runner.mjs runner.local.json`. The author signs in on the trusted HTTPS origin.
6. **Verify both roles.** Use isolated test data. A guest can send feedback and cannot read reports, see batches, approve or claim jobs, even with the dashboard URL. Check that the author can sign in, review, hide summaries and sign out. Verify no code changes before approval. Only approve synthetic test batches in a disposable project. Check the worker, test result and local branch. Report checks actually completed.
7. **Open the local dashboard for the author.** On the author's own Windows, macOS or Linux desktop with a browser, run `node connect.mjs --repo "/path/to/app" --open` after verification. Otherwise have the author sign in privately using the local key file identified by the launcher. Give only the credential-free dashboard address, kit location and commands to reopen or stop the connection (`--stop`). Never print keys, private configuration or one-time sign-in URLs in chat, logs or screenshots.

### Windows PowerShell

From a private NTFS folder outside the app repository, use Node.js 24+, Git for Windows and a signed-in Codex CLI. Windows PowerShell 5.1 may strip quotes from inline JSON. Have the assistant write a temporary UTF-8 setup file with the same `entry`, `files`, `test` and optional `agent` values. Omit `entry` when integrating native UI or a framework without a tracked HTML entry. For WPF, use a tracked XAML view and the project's actual tests. Keep project paths absolute and Git paths relative. Do not put keys in this file.

~~~powershell
$setup = Join-Path $env:TEMP ("pixotap-" + [guid]::NewGuid() + ".json")
'{"entry":"index.html","files":["index.html"],"test":["node","--test"]}' | Set-Content -Encoding UTF8 -LiteralPath $setup
node connect.mjs --repo "C:\Dev\My App" --setup $setup
Remove-Item -LiteralPath $setup
node connect.mjs --repo "C:\Dev\My App" --open
~~~

Use Windows PowerShell and a filesystem with owner-only access to private state. The launcher will stop if it cannot verify the ACL. Use `codex.exe` or the standard npm installation of Codex. For a custom agent prefer a native executable or an explicit Node entry point. Never pass arbitrary shell code as a test command.

## 中文操作说明

目标是完成接入、自测和启动，并把作者工作台交付给创作者。自己执行可执行的步骤。先核实当前应用和已有服务，保留用户改动。不要批准真实反馈，不要替创作者打开免审批，不要把凭证放进提示词、网页或版本库。

## 普通用户和作者

所有人都能在产品内点「反馈」、框选并提交建议。默认显示完整 PixoTap 图标和本地化的「反馈」文字，设置“提交反馈”辅助功能标签。优先放在空闲的工具栏位置或安全区边缘，避开主要操作、导航和软键盘。用户界面不要放工作台、管理员登录、反馈数量或任务记录。所有访客组件只需要公开的收件地址。

作者工作台独立于提交入口。需要在作者自己的应用里提供入口时，必须先用已验证的作者身份确认授权，不能只判断本机地址、客户端开关或隐藏按钮。普通用户不能启动运行器。不要把作者密钥、登录票据、运行器密钥或配置放入客户端、安装包、日志、截图或 AI 对话。新接入默认用 `data-locale="auto"` 跟随每个访问者的浏览器。应用有用户自选语言时，优先绑定到应用当前语言。

分别验收两种身份。无凭据的用户应能提交，但无法读取反馈、查看批次、审批或领取任务。作者可登录、查看、批准和退出。用访客窗口确认退出后不能恢复工作台内容。不要在交付中提供带有凭据的链接。

## 获取相同版本

若已检出或解压本版，就使用现有目录，避免重复安装。从旧版本升级请先[停止原有运行器并保留连接目录](RUNNER.md#setup-from-the-ai-prompt)。没有本地副本时，用 `git clone --depth 1 --branch v0.5.0 https://github.com/jiaqihu670-max/pixotap-feedback.git`，或直接[下载 ZIP](https://github.com/jiaqihu670-max/pixotap-feedback/releases/download/v0.5.0/PixoTap-Feedback-0.5.0.zip)。如果发行附件不可用，使用[标签归档](https://github.com/jiaqihu670-max/pixotap-feedback/archive/refs/tags/v0.5.0.zip)。无需向创作者索取源码包。

核对来源、package.json 版本和安装脚本。安装在独立持久目录，放在目标仓库和网站公开目录之外。不要把反馈或密钥发到下载站点。已运行的自托管实例也能从它自己的 /feedback-kit.tar.gz 导出同版本公开代码。GitHub Pages 只负责展示指南，不提供收件、审批或执行服务。

## 准备项目

先识别应用实际类型和发布环境。面向外部用户的应用若已有授权的 HTTPS 主机和开发机，按下方「收取其他设备和外部用户的反馈」接入，不能把本机回环地址放进发布版本。无现成部署权限时先完成下方开发环境接入。

如果是没有 Git 历史的新项目，先检查它是否在其他仓库中。仅在独立新项目内建立本地 Git 基线，逐个选择不含凭证的必要源文件和测试文件，不提交无关文件。已有仓库不要重置、清理或擅自提交作者的改动。验证测试能在干净的 Git 副本中运行，依赖、构建产物和未跟踪的脚本不会自动进入修复副本。

## 本机接入

Windows 请用个人 NTFS 目录，安装 Node.js 24+、Git for Windows，登录 Codex。助手按[上面的 PowerShell 示例](#windows-powershell)生成 UTF-8 配置，使用 `--setup` 传参，避免旧版 PowerShell 丢失 JSON 引号。原生项目省略 `entry`，将 `files` 换成已提交的界面文件，将 `test` 换成真实测试。macOS 和 Linux 可以直接使用下方命令。

1. 找到目标应用的 Git 根、页面、UI 源文件和真实测试命令。需要 Node.js 24+、Git、有项目权限且可从标准输入运行的编程助手。默认用已登录的 Codex CLI。可用其他已配置的非交互式编程助手，需支持在当前临时副本内修改文件、从 stdin 收取完整任务、以退出码报告结果。不要猜造 CLI 参数。若工作区有未提交改动，保护它们，核对用于修复的 Git 基线。
2. 在工具包目录运行下方命令。替换示例路径、允许修改的 UI 文件和项目测试。命令会为该项目选择空闲端口、建立独立 Git 工作树、启动只接受人工审批的反馈工作台和常驻运行器。默认只生成本地分支。只有首次使用 --entry 时才会写入入口。检查、重启和 --open 只核对脚本。若已切到没有该脚本的分支，或已换成正式收件地址，先回到原接入副本。不要把本机脚本写入生产入口。检查运行结果，勿改动其他项目正在使用的服务。

~~~sh
node connect.mjs --repo "/path/to/app" --entry index.html --files '["index.html","src/style.css"]' --test '["node","--test"]'
~~~

- 普通网页或 Vite 的 HTML 入口可以用 --entry。只选 Git 已跟踪的 UI 文件。使用能在干净副本实际验证项目行为的测试，避免没有断言的空测试。可选 --agent '["可执行文件","参数"]' 指定已获授权的助手。运行器无权代为发布。
- 其他框架不要填 --entry。用启动器返回的服务地址接入。HTTP(S) 网页在根布局只加载一次 `<script defer src="服务地址/pixotap.js" data-locale="auto"></script>`。自定义位置使用 data-position="manual"，把带 data-pixotap-trigger 的按钮放在合适位置，图标用 /pixotap.png。对重要控件设置稳定的 data-pixotap，页面和版本不要含个人数据。不要覆盖已有手工入口。
- 原生 Windows WPF 用 [PixoTapFeedback.Wpf.cs](../native/PixoTapFeedback.Wpf.cs)，绑定窗口根 Grid。Android 用 [PixoTapFeedback.java](../native/PixoTapFeedback.java)。详见[各平台接入示例](API.md#platforms)。优先在当前应用的系统和屏幕尺寸验收，鼠标、手指、软键盘、缩放和横竖屏都应可用。
- SwiftUI 项目加入 native/PixoTapFeedback.swift 和 web/pixotap.png（图片名 pixotap），在全窗口根视图使用 .pixoTapFeedback(baseURL: URL(string: "服务地址")!, page: "/home")。自定义位置用 PixoTapFeedbackButton 与同一 Bool 绑定。其他原生框架、纯文件页和自定义协议按 docs/API.md 实现框选与提交，不能假定有现成插件。
- 用 node connect.mjs --repo "/path/to/app" 检查或重启项目。加 --stop 仅停止这一套服务。保持运行器在线。记录工具包位置和重启方法，不能把临时进程称为永久托管。

## 收取其他设备和外部用户的反馈

优先复用创作者已经授权的 HTTPS 服务和持久化磁盘。每个应用单独部署。没有权限时先完成本机接入，明确报告公网环节仍需的最小条件。不能把 127.0.0.1 写进公开发布包。不要公开本机端口。

按 docs/API.md 在服务器用 npm start 启动单实例服务，配置 PIXOTAP_URL、PIXOTAP_ORIGINS、PIXOTAP_DATA、不同的作者与运行器密钥。启用 PIXOTAP_REQUIRE_APPROVAL=1 以强制逐批批准。按 docs/RUNNER.md 在开发者的隔离开发机运行独立运行器，令 runner.local.json 的 service 指向专用 HTTPS 域名，配置同一运行器密钥、助手、专用 Git 工作副本、测试和文件范围。用 node runner.mjs runner.local.json 持续轮询，按主机已有的进程管理方式托管。网页和软件指向公网反馈服务地址，密钥只进服务端和开发机的密钥管理。不要把本机启动器的端口当成线上服务。

## 验收与交付

通过 HTTP(S) 启动网页应用，原生应用在对应平台打开。用隔离测试数据验证点击、框选、发送、原话保留、相似建议归并、可隐藏总结和审批前不改代码。仅在隔离测试库用测试批次验证审批后领取、测试及本地分支，绝不越权批准作者待办。确认运行器已连接。不要在正式收件箱遗留测试意见。

本机接入验收后，在作者自己的 Windows、Mac 或有 `xdg-open` 的 Linux 桌面上，从工具包目录执行 `node connect.mjs --repo "/path/to/app" --open`，直接为作者打开工作台。没有可用的桌面浏览器时，让作者在自己的设备上根据启动器输出的 `authorKeyFile` 字段找到本机文件，私下输入密钥。公网部署时由作者在可信 HTTPS 域名登录。不要向作者索取密钥或发送临时登录链接。

用创作者的语言交付反馈入口、不带凭据的工作台地址、工具包位置、重新打开及停止命令。说明验收结果和还缺的权限。不要推送、发布或冒充已完成未验证的步骤。
