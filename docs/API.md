# Integrating PixoTap Feedback

[English quick start](../README.md) · [中文接入](../README.zh-CN.md) · [Agent runner](RUNNER.md)

## Hosting

Use a separate instance and durable directory for each project. Start one Node.js 24 process on a machine with local disk storage. The bundled SQLite service is intended for a single instance. It does not include a hosted inbox, user accounts or multi-tenant isolation.

Local development uses `npm start` at `http://127.0.0.1:4178`. For a local non-demo CLI service, supply PIXOTAP_ADMIN_TOKEN or keep the generated author.key private in your data directory. The browser asks for the owner key on a direct visit. Projects set up with connect.mjs also support single-use sign-in. A widget never needs a key. Explicit demos and programmatic test fixtures are separate from app deployments. Never expose the default listener through a tunnel or public proxy.

For a network deployment, terminate HTTPS at your proxy and route one dedicated origin to the service root. Replace the example domains below. Provision the directory for a non-root user. Generate a private secret once and keep it in your server's secret store. The following POSIX example assumes it is already set in the server environment.

~~~sh
export PIXOTAP_URL=https://feedback.example.org
export PIXOTAP_ORIGINS=https://app.example.org,https://www.example.org
export PIXOTAP_DATA=/var/lib/pixotap-feedback
export HOST=127.0.0.1
export PORT=4178
: "${PIXOTAP_ADMIN_TOKEN:?Provide a private admin secret}"
npm start
~~~

Open your HTTPS URL and enter the author secret in the dashboard. The key is kept in the current tab's session storage. Use a dedicated trusted origin. Do not serve third-party scripts there.

| Variable | Expected value |
| --- | --- |
| `PIXOTAP_URL` | Canonical public HTTPS origin. No trailing slash or subpath. |
| `PIXOTAP_ORIGINS` | Comma-separated browser origins allowed to submit. Include scheme and any non-default port. Local HTTP loopback apps are allowed in local development. |
| `PIXOTAP_ADMIN_TOKEN` | Required in network mode. Generate a random secret of 32+ characters. |
| `PIXOTAP_RUNNER_TOKEN` | Optional, must differ from the admin secret. Enables delivery of newly authorized jobs to the runner. |
| `PIXOTAP_REQUIRE_APPROVAL` | Set to `1` to keep every new submission under manual review. Disables the automation switch and its API. Unbatched items return to review. Existing approved jobs remain eligible. |
| `PIXOTAP_DATA` | Path for SQLite, its WAL files and Markdown exports. Defaults to `.data/` under the working directory. Keep it outside public assets and Git. |
| `PIXOTAP_BATCH_SECONDS` | 1–86400. Defaults to 60. The first submission starts a batch timer. |
| `HOST`, `PORT` | Bind host and port. When a proxy is on another machine, isolate the listener on a private network. |

Generate each secret separately, for example with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Keep both secrets out of the app, its HTML, version control, logs and URLs.

**Deployment checklist**

- Expose only the necessary endpoints. The public assets for embedding are `/pixotap.js` and `/pixotap.png`. Capture uses `POST` and CORS preflight `OPTIONS` on `/api/feedback`. Limit access to the dashboard and runner endpoints at your proxy.
- For guided setup, make `/connect.md` and `/feedback-kit.tar.gz` reachable by the coding assistant. The package uses a fixed list of public distribution files and requires the tar utility on the serving host. Keep local configuration, keys, user data and custom private code out of those files. If these endpoints are restricted, give the assistant the corresponding release source archive instead.
- Browser origin checks do not authenticate a caller. Native clients can send reports without an Origin header. Add edge rate limits and abuse filtering for public apps. The built-in limit is 40 submissions per minute per socket IP. Behind a proxy, requests can share that IP.
- The service stores reports, decisions and briefs until you remove the data. Define retention and user disclosure before rollout. Back up the data directory with the service stopped or with SQLite-aware tools. Do not publish feedback, databases or customer screenshots in GitHub issues.
- Use one persistent process. Large inboxes require additional pagination and capacity planning. The dashboard shows the latest 100 decisions plus older ready, running and failed jobs. Brief files remain on disk.

## Platforms

Use the public feedback origin for **your** application. The PixoTap guide does not collect your reports. Keep all author and worker credentials out of the app. For users on other devices, use an HTTPS inbox they can reach. A loopback URL is only useful when the inbox runs on that same device.

| Host | Feedback entry |
| --- | --- |
| Windows, macOS, Linux, ChromeOS, iPhone, iPad and Android browsers | [Web widget](#web-integration), with pointer, touch and keyboard controls |
| Electron, WebView2, WKWebView and Android WebView | Same widget on an HTTP(S) page with an allowed origin. For local files, use an app-owned native bridge with a fixed destination. |
| Native Windows WPF | [WPF control](#windows-wpf) |
| macOS 14+, iOS and iPadOS 17+ SwiftUI | [Root modifier](../README.md#swiftui) |
| Native Android Activity | [Android control](#android-activity) |
| Other native UI frameworks | Implement selection using the host framework. [Send a report](#send-a-report) from a trusted client. |

Only the creator needs a development environment for automatic fixes. The launcher is intended for Windows with PowerShell and NTFS, macOS and Linux. See [PowerShell setup](CONNECT.md#windows-powershell). Users can give feedback from a phone without installing any development tools.

### Windows WPF

Add [PixoTapFeedback.Wpf.cs](../native/PixoTapFeedback.Wpf.cs) to your .NET WPF project. Copy [pixotap.png](../web/pixotap.png) to `web/pixotap.png` with Build Action **Resource**. After initializing the window, attach to a named root Grid that covers the full client area.

~~~csharp
var feedback = PixoTap.PixoTapFeedback.Attach(
    RootGrid, "https://feedback.example.org", "/orders", "1.0");
Closed += (_, _) => feedback.Dispose();
~~~

Adjust `inset`, `horizontal` and `vertical` to avoid other controls. `feedback.Open()` also opens the selection overlay. Use a static page ID and test dragging, cancelling, retrying and keyboard submission at your users' display scale.

### Android Activity

For Android 7.0+ (API 24, Java 8), add [PixoTapFeedback.java](../native/PixoTapFeedback.java) to the application package, setting the package declaration to match. Supply [pixotap.png](../web/pixotap.png) in `res/drawable-nodpi`. Declare `android.permission.INTERNET` in the manifest. Call the following after `setContentView` and detach when the host is destroyed.

~~~java
PixoTapFeedback feedback = PixoTapFeedback.attach(
    this, "https://feedback.example.org", "/orders", R.drawable.pixotap);
~~~

Use a reachable HTTPS origin and test with the software keyboard open, gesture navigation and rotation. This helper refuses to use a shared global `java.net.CookieHandler`. If your app registers one, provide an isolated, cookie-free transport instead. Do not disable the app’s cookie manager. Keep author login out of the feedback flow.

## Web integration

The widget is a classic script. It uses Shadow DOM and pointer events, without a framework. Load it once per document. `data-endpoint` overrides the service origin if you bundle the script with your app.

~~~html
<script defer src="/vendor/pixotap.js"
        data-endpoint="https://feedback.example.org"
        data-page="/orders/:id"
        data-version="1.4.0"
        data-position="left"></script>
~~~

| Option | Behavior |
| --- | --- |
| `data-page` | Static page label. Without one the widget uses the pathname, omits the query and fragment, and replaces some dynamic segments with `:id`. Use an explicit value on personal or private routes. |
| `data-version` | App version, e.g. `1.4.0`. |
| `data-locale` | Omit to follow the page’s `<html lang>`, then the browser’s preferred languages. Automatic installs set `auto` to follow the browser even on a fixed-language page, or specify a locale to override both. |
| `data-icon-only` | The default pill shows the full icon and a translated label. Set to `true` only for a compact icon. The accessible name remains. |
| `--pixotap-offset-x`, `--pixotap-offset-y` | CSS length variables inherited from the host. Add space beyond the selected corner's normal inset. An explicit Y offset replaces automatic fixed-bar avoidance. |
| `data-position` | `manual` hides the floating button. Floating options are `top-left`, `top-right`, `bottom-left` (also `left`) and `bottom-right` (default). |
| `data-pixotap-trigger` | Attribute on any host button to open selection, including dynamically inserted controls. Use a native button with an accessible label. The script only needs to load once. |
| `data-pixotap` | Put this attribute on a control, e.g. `data-pixotap="player.play"`. It takes priority over the generated tag-name and sibling-position path. |
| `data-pixotap-private` | On a container, replaces the locator for selections centered inside it with `area`. The coordinates, page and user's own text are still sent. |

The web and SwiftUI controls support Simplified Chinese (`zh-Hans`), Traditional Chinese (`zh-Hant`), English (`en`), Japanese (`ja`), Korean (`ko`), Spanish (`es`), French (`fr`), German (`de`) and Portuguese (`pt`). Regional tags work too, e.g. `zh-TW`, `fr-CA` and `pt-BR`. English is the fallback. The widget checks the language again each time it opens. SwiftUI follows the view’s locale environment. Notes are sent in the user’s own words.

`window.PixoTapFeedback.open()` opens selection, `.close()` cancels it, and `.destroy()` removes the widget when idle. A successful submission fires `pixotap:sent` with `event.detail.count`. Users can press Escape to cancel or Ctrl/Command + Enter to send. Page content, input values and screenshots are not captured. The reporter can still type sensitive data into a note.

If your site enforces CSP, allow the script, image and API origins. A script nonce is propagated to the widget style tag. Test your site's styles and CSP before rollout. For sandboxed WebViews with a null origin, use a trusted native adapter to post the following payload. The server does not accept a browser's literal `Origin: null`.

## Send a report

Send JSON to `POST /api/feedback`. This request contains no author or runner credentials.

~~~json
{
  "id": "f2c52cee-18dc-4c87-bcd1-f56811264ea2",
  "page": "/player",
  "version": "1.4.0",
  "viewport": { "width": 390, "height": 844, "scrollX": 0, "scrollY": 0 },
  "notes": [
    {
      "target": "player.play",
      "rect": [0.42, 0.8, 0.16, 0.08],
      "text": "The play button is too small for one-handed use."
    }
  ]
}
~~~

Use a fresh ID for each submission (16–64 letters, digits, underscores or hyphens). Retry the same payload with its original ID if delivery is uncertain. The service responds with HTTP 201 and the ID. A matching retry returns the same ID with `duplicate: true`. A different payload with an existing ID returns 409.

Include 1–8 notes and up to 1200 UTF-16 units per message. The request body limit is 64 KiB. Use a page identifier up to 180 characters without query or fragment, a version up to 60 characters, and a simple target up to 200 characters. Prefer short non-personal identifiers using letters, digits, periods, hyphens and underscores. Use `area` when no precise locator exists.

Each rectangle contains left, top, width and height in fractions of the visible viewport. The origin is the top left. Width and height must be positive and the whole rectangle must fit within the viewport. Use CSS pixels on the web and points on Apple platforms. Scroll offsets are optional and default to zero.

A 400 response indicates invalid input, 403 a blocked origin, 413 an oversized body, 415 a missing JSON content type and 429 a temporary rate limit.
