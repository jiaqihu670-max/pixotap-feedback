# <img src="web/pixotap.png" width="36" alt=""> PixoTap Feedback

**Let users point to a problem in your app. Give your coding agent one reviewed brief.**

[简体中文](README.zh-CN.md) · [Web widget](#add-it-to-your-app) · [SwiftUI](#swiftui) · [Other platforms](docs/API.md) · [Agent setup](docs/RUNNER.md) · [Download ZIP](https://github.com/jiaqihu670-max/pixotap-feedback/releases/download/v0.5.0/PixoTap-Feedback-0.5.0.zip)

An independent project in the PixoTap ecosystem for solo developers. Self-host it with Node.js 24 and SQLite. No account, runtime dependencies or AI key required to collect and review feedback.

## Connect with a coding assistant

[Try the five-step demo](https://feedback.pixotap.com/) ([GitHub Pages mirror](https://jiaqihu670-max.github.io/pixotap-feedback/)), then [copy the setup prompt](https://feedback.pixotap.com/#install) into a coding assistant that can access GitHub, edit your project and run commands. The assistant downloads the tagged release and follows [the integration guide](docs/CONNECT.md). No attachment is needed. You can also [set it up yourself](https://feedback.pixotap.com/#install/manual).

> Download v0.5.0 of https://github.com/jiaqihu670-max/pixotap-feedback outside this project. Read docs/CONNECT.md and integrate PixoTap here. Use the platform’s labeled Feedback button as the only public control to select an area and comment without signing in. Only the verified owner may open the dashboard, view or hide automatic summaries and approve changes. Only after I approve, have my AI edit and test on a separate branch. Do not push or publish. Test both roles and open the owner's dashboard privately. Never share credentials.

**App users** get a labeled Feedback button. Anyone can mark a region and send a note without signing in. The setup site, feedback widget and author dashboard support English, Simplified and Traditional Chinese, Japanese, Korean, Spanish, French, German and Portuguese. Automatic installations follow the browser language. Manual embeds without a language setting prefer the page language.

**Only the verified author** can read feedback, hide summaries and approve proposals. For a project connected by the assistant, run `node connect.mjs --repo "/path/to/app" --open` from the kit on the author's Windows, macOS or Linux desktop to return to the dashboard. Keep the key and temporary sign-in link private. The project launcher waits for approval before invoking your agent. Public installations need [your own reachable HTTPS service](docs/API.md#hosting).

Upgrading an existing project from v0.3.0, v0.4.0 or v0.4.1? [Stop the old worker before updating](docs/RUNNER.md#setup-from-the-ai-prompt).

![A user marks the play button and suggests a larger touch target](docs/feedback.png)

## Try the complete loop

**Local demos only.** Both `npm run demo` and `npm run codex` without a project let you try both roles on one machine without signing in to the dashboard. Never expose them to the network or copy their dashboard links into an app.

~~~sh
git clone --depth 1 --branch v0.5.0 https://github.com/jiaqihu670-max/pixotap-feedback.git
cd pixotap-feedback
npm run demo
~~~

Open [the local player](http://127.0.0.1:4177). Click Feedback, drag around Play, type **Make the play button larger** and send. Open the author dashboard, approve the selected proposal and confirm. Download the [Markdown brief](docs/example-brief.md) or return to the player to see the larger button.

The demo has a separate database and built-in presets for the player. It works offline without a coding agent. Briefs retain original comments.

## Run Codex after approval

With Git, Node.js 24+ and a signed-in Codex CLI, run `npm run codex`. Open the [standalone player](http://127.0.0.1:4191/), click the toolbar icon and submit feedback. In the [dashboard](http://127.0.0.1:4178/#review), select the proposals and confirm approval for Codex. Follow progress in the dialog or history. Refresh the player after a successful change.

This command requires author approval for every batch. The sample uses a private local Git repository under `.codex-local/player`. Tests run on a separate candidate checkout before advancing the local preview. For your own project, configure a dedicated checkout, allowlisted UI files and a test command in `runner.local.json`, then run `npm run codex -- runner.local.json`. See [the setup guide](docs/RUNNER.md). Review the selected comments first. Codex may process them and the project with your account and consume usage. No push or deployment is included.

## Add it to your app

Choose [Windows WPF](docs/API.md#windows-wpf), [SwiftUI](#swiftui), [Android](docs/API.md#android-activity) or the web widget below. The browser widget works across desktop and mobile layouts, including HTTP(S) WebViews. Other UI frameworks can implement the [report API](docs/API.md#send-a-report). For a Windows development machine see [PowerShell setup](docs/CONNECT.md#windows-powershell).

Keep the icon and localized Feedback label visible. Use `data-position` to change corners, or the host CSS variables `--pixotap-offset-x` and `--pixotap-offset-y` to leave room for controls. For a compact toolbar, `data-icon-only="true"` or SwiftUI's `iconOnly: true` hides the text.

For local collection and review without a worker, run the feedback service from the cloned folder.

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
  <img src="http://127.0.0.1:4178/pixotap.png" width="24" height="24" alt=""> Feedback
</button>
<script defer src="http://127.0.0.1:4178/pixotap.js" data-position="manual"></script>
~~~

Open the [author dashboard](http://127.0.0.1:4178/#review) and sign in privately using the key from the file identified at startup. For a separate host app, run `node examples/serve.mjs` in a second terminal and visit [the sample reading list](http://127.0.0.1:4190). The same script works with HTTP(S) pages inside Electron and WebViews.

**Before distributing your app**, [deploy one service per project](docs/API.md#hosting) and replace the local origin with your HTTPS service URL. Keep the local port private. Set `PIXOTAP_REQUIRE_APPROVAL=1` to enforce approval on the server. To run fixes, configure a [separate worker](docs/RUNNER.md#separate-service-and-worker) on your development machine. Never embed the dashboard URL, keys or worker configuration in the client.

~~~html
<button data-pixotap="player.play">Play</button>
<script defer src="https://feedback.example.org/pixotap.js"
        data-page="/player" data-version="1.4.0"></script>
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

The project launcher always enforces author approval. Only a standalone server with the approval lock disabled allows the author to opt into automatic batching.

| Mode | What happens after submission |
| --- | --- |
| Author review (default) | The service groups similar notes. Inspect the proposal and evidence, edit it, then approve or set aside each group. |
| Automatic | Explicitly enable automatic batching to process new submissions after 60 seconds. Existing drafts and detected conflicts stay in review. |
| With the optional runner | A separate process takes authorized briefs, runs your agent and tests, then creates a local Git branch or fast-forwards a dedicated checkout. |

Each approved batch produces one Markdown file in `.data/briefs/`. The file includes original notes, locations, proposed outcomes and acceptance checks. Local rules primarily recognize Chinese and English, plus common size requests in the other supported languages. It can miss nuance. Public feedback is untrusted, so review the scope before enabling automation.

The [runner](docs/RUNNER.md) is opt-in. The default service never modifies source code. The runner has no push, release or deployment step. Run `npm test` to exercise the approval gates and Git workflow with a deterministic test agent.

[MIT code license](LICENSE) · [Icon usage](BRAND.md)
