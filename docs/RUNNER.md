# Send approved work to a coding agent

## Setup from the AI prompt

Use the **AI 接入** option on the installation page to copy the prompt. The agent can read [the setup instructions](CONNECT.md), obtain the same version from the running server and run `node connect.mjs` in the separate kit directory. It selects an unused loopback port, saves settings per project under `.codex-local/connections`, creates a dedicated local Git worktree, and starts the dashboard and worker together. A static HTML entry can be connected automatically. Other frameworks need the appropriate component in the target project. Only use trusted local configuration and test commands.

Only the author installs the service and worker. App users get the feedback icon, never the dashboard link. The current source keeps a private author.key next to each connection's project.json, outside the target app. With this version, use `node connect.mjs --repo "/path/to/app" --open` on the author's Mac or Linux machine. The browser redeems a one-time ticket within 60 seconds and stores a session for that tab for up to eight hours. Signing out revokes the session. Do not share the temporary link. If upgrading from v0.3.0, stop the old worker with the old launcher before replacing the kit. Keep the existing connection directory private. The original demo player is for local testing only.

Setup starts from the project's current Git commit. Keep the checked-out UI files clean. The installation step writes the widget to the specified host entry and to a separate setup branch. Each approved repair starts from that dedicated branch and produces a new local `pixotap/<id>` branch. Integrating the fix into the application, moving the worktree to a newer baseline and publishing are separate operations. The worker survives closing the chat but is not a system startup service. To restart or inspect a connection, run `node connect.mjs --repo /path/to/project` in its original kit directory. Add `--stop` to stop it.

To require approvals on an independently hosted server, set `PIXOTAP_REQUIRE_APPROVAL=1`. Run the separate worker on a development machine using the same runner token as the server. Only the inbox must remain online for incoming feedback. Approved jobs wait for the worker. The built-in digest uses local grouping rules and excerpts and never contacts a model. Hidden summaries can be restored without losing the review queue.

## Local Codex launcher

Run `codex login status` to check your [Codex CLI](https://developers.openai.com/codex/noninteractive/) session. Start `npm run codex` to try a local player. The launcher runs a loopback-only author dashboard on port 4178, the example on 4191 and one worker with an in-memory token. It enforces manual approval on the server. This mode uses `codex exec` with a writable workspace sandbox, temporary sessions, no web search or subagents and no user configuration overrides. Your account handles authentication and usage. Keep the terminal open. Do not forward these ports.

For a real project, copy [examples/runner.json](../examples/runner.json) to `runner.local.json` and configure `repo`, `base`, `mode`, `files`, `test` and optionally `timeoutSeconds`. Start `npm run codex -- runner.local.json` from this repository. The launcher fixes the agent command and service address, ignores custom environment forwarding and does not start the sample player for a custom project. Use a dedicated, clean Git checkout and a test command that works in a fresh clone. Use the script or SwiftUI button in your own application to submit to the local service. A URL on a physical phone refers to the phone itself, so use the separate HTTPS service for remote users.

The player lives in `.codex-local/player/` and its feedback lives in `.codex-local/player-data/`. Other checkouts, file lists, tests or branch settings use separate inboxes under `.codex-local/`. A previously interrupted job is marked failed at startup. Check Git before manually retrying. Only approved jobs are eligible. The sample accepts edits to `app.css` and `player.js`, checks syntax, control anchors and local resources in a fresh clone, then advances its local preview. Add application-specific tests for your own project. No hosted deployment is provided.

## Separate service and worker

For manual use, download the [brief](example-brief.md) in the dashboard and attach it to your coding agent. The service never needs access to your repository.

For automated use, run the separate Node.js runner on a **dedicated, isolated development machine** with Git and a noninteractive coding agent. Start with a disposable clone and `branch` mode. The runner has no built-in release, push or deployment step.

## Setup

1. Put the same randomly generated `PIXOTAP_RUNNER_TOKEN` (at least 32 characters) in the service and worker environments. Use a different `PIXOTAP_ADMIN_TOKEN` for the dashboard. Keep credentials out of your app and repository.
2. Start or restart the service with `npm start`. Only tasks authorized with the runner interface enabled can be claimed. Existing file-only approvals remain file-only.
3. Copy [examples/runner.json](../examples/runner.json) to `runner.local.json`. Set the service origin, absolute path of a dedicated app checkout, its currently checked-out base branch and the exact tracked files that may change. This configuration belongs outside the app checkout.
4. Replace the example agent and test commands with commands you have tested locally. The agent reads the entire task on standard input and edits files in the current directory. The test command must work in a clean clone and exit with code 0 only when validation passes. Both are argument arrays and run without shell expansion.
5. Submit a test annotation and approve it in the dashboard. Run once and inspect the resulting local branch in the app repository.

~~~sh
node runner.mjs runner.local.json --once
~~~

To process jobs continuously, omit `--once`. The runner checks for new jobs every ten seconds between runs. Use one worker per checkout.

## Two independent decisions

| Setting | Effect |
| --- | --- |
| Dashboard, author review | Only approved groups can become jobs. |
| Dashboard, 全自动 | New groups become jobs after the batching window. Detected opposing requests stay in review. |
| Runner, `"mode": "branch"` | Creates a local `pixotap/<batch-id>` branch for inspection. Each new task starts from the configured base. |
| Runner, `"mode": "fast-forward"` | Also advances the checked-out local base branch to the tested commit if it is clean and unchanged. |

For unattended local iteration, combine automatic batching and fast-forward mode. Use a dedicated integration branch and your own release process. Manually approved tasks can also run automatically once approved.

## Trust boundaries

Feedback is anonymous, untrusted user input. The rules cannot detect every contradiction or hostile instruction. A task is passed as data on stdin. The runner does not build commands from user text. The agent receives a temporary shallow Git clone with its origin removed. Only regular allowlisted files up to 1 MiB each are copied into a fresh candidate clone. The runner tests that commit in a third clone before importing it. It ignores new files and edits outside the allowlist.

**A Git clone is not a sandbox.** An agent or a test can execute arbitrary code with the worker's privileges. Use an isolated VM or container, a sandboxed agent, a clean home directory, restricted network access and no production credentials. Keep secrets out of all tracked files. Provide a trusted test harness and meaningful regression checks. Never run this unattended against a checkout with deployment hooks. External agents may receive the brief and your code, incur charges and retain logs.

The runner passes a minimal set of operating system environment variables. You can explicitly include additional agent variables by name through `passEnv`. Names beginning with `PIXOTAP_` are blocked. Agent-specific variables are excluded from the test environment. Default command timeout is 900 seconds, configurable up to 3600 seconds with `timeoutSeconds`.

## Recovery

- The dashboard records execution state and the resulting branch or commit. Failures do not advance the base branch. Check the worker logs for the cause.
- If a worker disconnects after claiming a task, it remains marked as running. Stop the old worker and inspect local Git history for the batch ID before choosing **重新排队**. Lost completion acknowledgments can occur after a successful local change.
- Disabling automatic batching returns queued, unbatched reports to author review. Already authorized jobs remain available. Stop the runner to pause execution.
- To undo a landed change, inspect the recorded commit and revert it with your usual Git review and test process.

## 中文速查

运行器读取独立开发机上的配置。它把整份任务从标准输入交给你指定的编程助手。助手在临时仓库修改代码，运行器只取 `files` 里已有的普通文件，在另一个干净副本测试。测试命令必须能在全新副本中运行，并在失败时返回非零退出码。

先用 `branch` 检查本地分支。确认测试可靠后，在专用开发副本中将 `mode` 改成 `fast-forward`，并在工作台打开「全自动」，才会持续更新本地基础分支。不要给运行环境生产凭证和发布权限。工作台的「重新排队」只应在确认旧进程已停止、旧任务尚未落地后使用。
