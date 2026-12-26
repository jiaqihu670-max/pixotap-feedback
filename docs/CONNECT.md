# 接入 PixoTap Feedback 0.3 · 给编程助手

目标是完成接入、自测和启动，并把作者工作台交付给创作者。自己执行可执行的步骤。先核实当前应用和已有服务，保留用户改动。不要批准真实反馈，不要替创作者打开免审批，不要把凭证放进提示词、网页或版本库。

## 获取相同版本

从公开仓库 https://github.com/jiaqihu670-max/pixotap-feedback 获取标签 v0.3.0。若已检出或解压本版，就使用现有目录，避免重复安装。没有本地副本时，用 git clone --depth 1 --branch v0.3.0 https://github.com/jiaqihu670-max/pixotap-feedback.git ，或直接[下载 ZIP](https://github.com/jiaqihu670-max/pixotap-feedback/releases/download/v0.3.0/PixoTap-Feedback-0.3.0.zip)。如果发行附件不可用，使用[标签归档](https://github.com/jiaqihu670-max/pixotap-feedback/archive/refs/tags/v0.3.0.zip)。无需向创作者索取源码包。

核对来源、package.json 版本和安装脚本。安装在独立持久目录，放在目标仓库和网站公开目录之外。不要把反馈或密钥发到下载站点。已运行的自托管实例也能从它自己的 /feedback-kit.tar.gz 导出同版本公开代码。GitHub Pages 只负责展示指南，不提供收件、审批或执行服务。

## 准备项目

先识别应用实际类型和发布环境。面向外部用户的应用若已有授权的 HTTPS 主机和开发机，按下方「收取其他设备和外部用户的反馈」接入，不能把本机回环地址放进发布版本。无现成部署权限时先完成下方开发环境接入。

如果是没有 Git 历史的新项目，先检查它是否在其他仓库中。仅在独立新项目内建立本地 Git 基线，逐个选择不含凭证的必要源文件和测试文件，不提交无关文件。已有仓库不要重置、清理或擅自提交作者的改动。验证测试能在干净的 Git 副本中运行，依赖、构建产物和未跟踪的脚本不会自动进入修复副本。

## 本机接入

1. 找到目标应用的 Git 根、页面、UI 源文件和真实测试命令。需要 Node.js 24+、Git、有项目权限且可从标准输入运行的编程助手。默认用已登录的 Codex CLI。可用其他已配置的非交互式编程助手，需支持在当前临时副本内修改文件、从 stdin 收取完整任务、以退出码报告结果。不要猜造 CLI 参数。若工作区有未提交改动，保护它们，核对用于修复的 Git 基线。
2. 在工具包目录运行下方命令。替换示例路径、允许修改的 UI 文件和项目测试。命令会为该项目选择空闲端口、建立独立 Git 工作树、启动只接受人工审批的反馈工作台和常驻运行器。默认只生成本地分支。启动器会保存状态，重复运行不会重复添加图标。检查运行结果，勿改动其他项目正在使用的服务。

~~~sh
node connect.mjs --repo "/path/to/app" --entry index.html --files '["index.html","src/style.css"]' --test '["node","--test"]'
~~~

- 普通网页或 Vite 的 HTML 入口可以用 --entry。只选 Git 已跟踪的 UI 文件。使用能在干净副本实际验证项目行为的测试，避免没有断言的空测试。可选 --agent '["可执行文件","参数"]' 指定已获授权的助手。运行器无权代为发布。
- 其他框架不要填 --entry。用启动器返回的服务地址接入。HTTP(S) 网页在根布局只加载一次 `<script defer src="服务地址/pixotap.js"></script>`。自定义位置使用 data-position="manual"，把带 data-pixotap-trigger 的按钮放在合适位置，图标用 /pixotap.png。对重要控件设置稳定的 data-pixotap，页面和版本不要含个人数据。不要覆盖已有手工入口。
- SwiftUI 项目加入 native/PixoTapFeedback.swift 和 web/pixotap.png（图片名 pixotap），在全窗口根视图使用 .pixoTapFeedback(baseURL: URL(string: "服务地址")!, page: "/home")。自定义位置用 PixoTapFeedbackButton 与同一 Bool 绑定。其他原生框架、纯文件页和自定义协议按 docs/API.md 实现框选与提交，不能假定有现成插件。
- 用 node connect.mjs --repo "/path/to/app" 检查或重启项目。加 --stop 仅停止这一套服务。保持运行器在线。记录工具包位置和重启方法，不能把临时进程称为永久托管。

## 收取其他设备和外部用户的反馈

优先复用创作者已经授权的 HTTPS 服务和持久化磁盘。每个应用单独部署。没有权限时先完成本机接入，明确报告公网环节仍需的最小条件。不能把 127.0.0.1 写进公开发布包。不要公开本机端口。

按 docs/API.md 在服务器用 npm start 启动单实例服务，配置 PIXOTAP_URL、PIXOTAP_ORIGINS、PIXOTAP_DATA、不同的作者与运行器密钥。启用 PIXOTAP_REQUIRE_APPROVAL=1 以强制逐批批准。按 docs/RUNNER.md 在开发者的隔离开发机运行独立运行器，令 runner.local.json 的 service 指向专用 HTTPS 域名，配置同一运行器密钥、助手、专用 Git 工作副本、测试和文件范围。用 node runner.mjs runner.local.json 持续轮询，按主机已有的进程管理方式托管。网页和软件指向公网反馈服务地址，密钥只进服务端和开发机的密钥管理。不要把本机启动器的端口当成线上服务。

## 验收与交付

通过 HTTP(S) 启动并打开目标应用。用隔离测试数据验证点击、框选、发送、原话保留、相似建议归并、可隐藏总结和审批前不改代码。仅在隔离测试库用测试批次验证审批后领取、测试及本地分支，绝不越权批准作者待办。确认运行器已连接。不要在正式收件箱遗留测试意见。不要为自测审批真实反馈。告知创作者反馈入口、作者工作台、已验证的能力、仍需什么权限和停止方法。不要推送、发布或冒充已完成未验证的步骤。
