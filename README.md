# <img src="web/pixotap.png" width="36" alt=""> PixoTap Feedback

**Let users point to a problem in your app. Give your coding agent one reviewed brief.**

[简体中文](README.zh-CN.md) · [Web widget](#add-it-to-your-app) · [SwiftUI](#swiftui) · [Other platforms](docs/API.md) · [Agent setup](docs/RUNNER.md) · [Download ZIP](https://github.com/jiaqihu670-max/pixotap-feedback/releases/download/v0.3.0/PixoTap-Feedback-0.3.0.zip)

An independent project in the PixoTap ecosystem for solo developers. Self-host it with Node.js 24 and SQLite. No account, runtime dependencies or AI key required to collect and review feedback.

## Connect with a coding assistant

Open the [public setup page](https://jiaqihu670-max.github.io/pixotap-feedback/) and copy the prompt into a coding assistant that can access GitHub, edit your project and run commands. The assistant downloads the tagged version. No archive attachment is needed. Manual setup is the second option.

> Download v0.3.0 of https://github.com/jiaqihu670-max/pixotap-feedback outside this project. Read docs/CONNECT.md first. Give all users the feedback icon and show the review dashboard and optional summaries only to a verified author. Wait for my approval before my coding assistant makes and tests fixes on a separate branch. Do not push or publish. Verify the setup and give me the dashboard URL.

Feedback is grouped and summarized with local rules. Authors can hide the summary, inspect original comments, and approve individual proposals or a selection. The project launcher requires author approval before an agent runs. Remote users need a reachable HTTPS service, which you can run on your own infrastructure.

![A user marks the play button and suggests a larger touch target](docs/feedback.png)

## Try the complete loop

~~~sh
git clone https://github.com/jiaqihu670-max/pixotap-feedback.git
cd pixotap-feedback
npm run demo
~~~

Open [the local player](http://127.0.0.1:4177). Click the PixoTap icon, drag around Play and type **Make the play button larger**. Click **发送** to send. In **作者工作台** (review), choose **批准所选** (approve selected) and confirm. Download the [Markdown brief](docs/example-brief.md) or use **查看变化** to see the larger button.

The demo has a separate database and built-in presets for the player. It works offline without a coding agent. The widget supports English and Simplified Chinese. The author dashboard and generated proposals use Simplified Chinese, with bilingual instructions in the exported brief.

## Run Codex after approval

With Git, Node.js 24+ and a signed-in Codex CLI, run `npm run codex`. Open the [standalone player](http://127.0.0.1:4191/), click the toolbar icon and submit feedback. In the [dashboard](http://127.0.0.1:4178/#review), select the proposals and confirm **批准并交给 Codex**. Follow progress in the dialog or **处理记录**. Refresh the player after a successful change.

This command requires author approval for every batch. The sample uses a private local Git repository under `.codex-local/player`. Tests run on a separate candidate checkout before advancing the local preview. For your own project, configure a dedicated checkout, allowlisted UI files and a test command in `runner.local.json`, then run `npm run codex -- runner.local.json`. See [the setup guide](docs/RUNNER.md). Review the selected comments first. Codex may process them and the project with your account and consume usage. No push or deployment is included.

## Add it to your app

Run the feedback service from the cloned folder.

~~~sh
npm start
~~~

For a local web app, paste this before the closing body tag.

~~~html
<script defer src="http://127.0.0.1:4178/pixotap.js"></script>
~~~

To place the [transparent icon](web/pixotap.png) anywhere, put a button in your toolbar, navigation or content. Use this snippet instead of the floating widget above.

~~~html
<button type="button" data-pixotap-trigger>
  <img src="http://127.0.0.1:4178/pixotap.png" width="36" height="36" alt="Send feedback">
</button>
<script defer src="http://127.0.0.1:4178/pixotap.js" data-position="manual"></script>
~~~

Open the [author dashboard](http://127.0.0.1:4178/#review). To try a separate host app, run `node examples/serve.mjs` in a second terminal and visit [the sample reading list](http://127.0.0.1:4190). The same script works with HTTP(S) pages inside Electron and WebViews.

**Before distributing your app**, [deploy one service per project](docs/API.md#hosting) and replace the local origin with your HTTPS service URL. The default local dashboard trusts local processes. Keep the local port private.

~~~html
<button data-pixotap="player.play">Play</button>
<script defer src="https://feedback.example.org/pixotap.js"
        data-page="/player" data-version="1.4.0" data-locale="en"></script>
~~~

Use stable control names and page labels to group reports across screen sizes. Users can annotate up to eight regions per submission. The widget sends notes, app version, page identifier, control locator, viewport, scroll position and normalized rectangles. It takes no screenshots and reads no input values. See [privacy and integration details](docs/API.md).

### SwiftUI

For a custom location, put `PixoTapFeedbackButton(isPresented: $showFeedback, size: 28)` in any toolbar or view. Supply the same Boolean binding as `isPresented: $showFeedback, showsFloatingButton: false` to the root modifier.

Copy [PixoTapFeedback.swift](native/PixoTapFeedback.swift) into a macOS 14+ or iOS 17+ target and add [pixotap.png](web/pixotap.png) to the asset catalog as `pixotap`. Apply the modifier to the root view. Optionally tag individual controls with `.pixoTapTarget("player.play")`.

~~~swift
PlayerView()
    .pixoTapFeedback(baseURL: URL(string: "https://feedback.example.org")!,
                     page: "/player", version: "1.4.0")
~~~

For other frameworks, submit the same [JSON payload](docs/API.md#send-a-report).

## Decide what happens next

| Mode | What happens after submission |
| --- | --- |
| Author review (default) | The service groups similar notes. Inspect the proposal and evidence, edit it, then approve or set aside each group. |
| Automatic | Explicitly enable **全自动** to batch new submissions after 60 seconds. Existing drafts and detected conflicts stay in review. |
| With the optional runner | A separate process takes authorized briefs, runs your agent and tests, then creates a local Git branch or fast-forwards a dedicated checkout. |

Each approved batch produces one Markdown file in `.data/briefs/`. The file includes original notes, locations, proposed outcomes and acceptance checks. Grouping uses local Chinese and English keyword rules. It can miss nuance. Public feedback is untrusted, so review the scope before enabling automation.

The [runner](docs/RUNNER.md) is opt-in. The default service never modifies source code. The runner has no push, release or deployment step. Run `npm test` to exercise the approval gates and Git workflow with a deterministic test agent.

[MIT code license](LICENSE) · [Icon usage](BRAND.md)
