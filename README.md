<div align="center">
	<img src="static/logo.svg?sanitize=true" width="160" height="160" alt="logo">
	<h1>Fedi-Front</h1>
	<p><a href="https://lemmy.world/c/Fedi_Front">Join the Fedi-Front community on Lemmy</a></p>
</div>

**Fedi-Front** is a personal, self-hosted web UI for [Lemmy](https://join-lemmy.org/) and [PieFed](https://join.piefed.social/) — a **fork of [Alexandrite](https://github.com/sheodox/alexandrite)** by [sheodox](https://github.com/sheodox).

Alexandrite is a beautiful desktop-first alternative frontend for Fediverse discussion platforms. Fedi-Front keeps its look and feel, and adds the reading flow, media embedding, self-hosting bits and multi-backend support I missed — see [below](#what-this-fork-changes). The upstream project did all the heavy lifting; if you like Alexandrite, consider [supporting its author](https://www.buymeacoffee.com/sheodox).

This fork was developed with AI assistance — the usage is declared per process in [AI-DECLARATION.md](AI-DECLARATION.md), following the [AI-DECLARATION.md standard](https://ai-declaration.md/).

## Screenshots

<p align="center">
  <img src="screenshots/01.png" alt="Fedi-Front screenshot 1" width="860" /><br /><br />
  <img src="screenshots/02.png" alt="Fedi-Front screenshot 2" width="860" /><br /><br />
  <img src="screenshots/03.png" alt="Fedi-Front screenshot 3" width="860" /><br /><br />
  <img src="screenshots/04.png" alt="Fedi-Front screenshot 4" width="860" />
</p>

## What this fork changes

### Reading & navigation

- **Scroll-read**: posts are marked as read when they fully leave the viewport (not while they scroll past). Read posts get a small eye icon in the vote row — no dimming — which toggles read/unread on click; the post menu also has a "mark as read/unread" action. Marking on scroll and marking when opening a post can each be turned off separately in the settings.
- **Timeline persistence**: feed contents and the exact scroll position are kept per URL. Going to the settings, opening a post and pressing back (or switching feeds) returns you to the same spot without the feed reloading. The refresh button deliberately bypasses the cache. When a cached feed is restored (or the window regains focus), read flags are re-fetched in the background — without touching feed contents or scroll position — so posts marked read on another device (Boost, Voyager, ...) show as read immediately. Lemmy stores the read flag server-side, so this works across clients with the same account.
- **Hide read posts only in your personal feed** (opt-in via settings). Community and user feeds always show read posts — you can't lose content there. On PieFed this choice is stored locally per browser/profile and the server-wide PieFed flag is left untouched, because that flag would also filter community/profile feeds.
- **Centered post overlay**: opening a post from the feed shows it as a centered overlay instead of a side column, so your attention doesn't bounce between columns.
- **Comment tools**: "collapse all / expand all" in posts, a copy-link button on comments and a jump-to-parent action.
- **Comment navigation**: the feed's comment button opens the post directly at its comments. "Collapse replies" collapses loaded replies while keeping top-level comments available.
- **Configurable keyboard navigation**: the current post/comment is visibly highlighted during keyboard navigation. Feed and post hotkeys can be remapped in Settings using the characters produced by the active keyboard layout (including Neo2 layers), with context-aware conflict detection and a reset to defaults. Markdown editor, submit, and lightbox shortcuts remain separate.

### Posting

- **Community guidelines**: the create-post page shows a collapsible community description/rules panel and a link to the community whenever the backend provides a description. No extra request is made, and the panel stays hidden when no description is available.

### Media embedding

- **Inline video playback in the feed and post view.** Links to video platforms embed their player directly instead of showing a plain link card:
  - YouTube (all link forms: `watch?v=`, `youtu.be`, Shorts, `/live/`, embed links), including the privacy-friendly `youtube-nocookie` host
  - PeerTube — any self-hosted fediverse instance (`/w/…` short links and `videos/watch/…`)
  - Vimeo and Odysee
  - direct video files (`.mp4`/`.webm`) play natively with controls, volume and picture-in-picture
- **Sane playback behavior**: videos show a thumbnail facade first; the player starts muted when the video is fully in the viewport and pauses again when it scrolls out (keeping the position where the platform's player API allows it). At most one video plays at a time, and opening a post pauses the videos behind it.
- **Images**: capped at reasonable heights in cards and the post view (like Reddit or PieFed), clicking opens a fullscreen lightbox with zoom & pan.
- **Custom emojis**: instance emojis render at text height the way Lemmy's own UI shows them, instead of oversized images that blow up the layout.
- **Ordered lists keep their written numbers**: on submit, non-sequential numbered lists (countdowns like `10. 9. 8. …`, repeated or gapped numbers) are stored with escaped markers so every CommonMark client shows the numbers as written; Fedi-Front additionally renders them correctly via `<li value>` even when viewing unescaped sources.

### Feeds

- **Stable virtualized feeds**: inbox entries keep their measured height and scroll anchor when notifications arrive, entries are read or dismissed, or the order changes. Filter changes reset cleanly, and pagination does not duplicate or drop rows.
- **NSFW quick blur**: a toolbar toggle left of the layout selector temporarily blurs NSFW images without changing the saved Hide/Blur/Show setting. Switching it off restores the previous presentation; with Show as the basis, NSFW post text remains visible.
- **Keyword filter**: hide posts matching keywords or regular expressions from your feeds (settings → feed filter), e.g. to mute topics you're not interested in.
- **Block instance from the post menu**: a shortcut upstream is missing — block a post's home instance right from the feed. Blocks are stored by the Lemmy server for your account, so its posts and comments disappear everywhere, including in other clients like mobile apps. Already-loaded feed contents vanish instantly; Settings → Blocks manages the list (user and community blocks live there too).
- **Copy link** button on posts (copies the post URL to the clipboard).
- **Theme presets**: ready-made palettes on top of the usual hue sliders — Gruvbox (dark & light), Solarized Light, Catppuccin Mocha and Sepia — each with a matching background color, applied consistently on every page including the login and instance picker.

### Layout & readability

- **Text size setting**: an app-wide text scale (75–125%) in the settings, scaling titles, post content and the interface uniformly through the app's CSS variables.
- **Feed card width setting**: the card layout no longer has a fixed width — a slider (30–70rem) in the card settings lets you narrow the cards if images feel too dominant; narrower cards also tame tall images, similar to how Reddit's compact view reads.

### Onboarding

- **Lemmy + PieFed instance picker**: the login dropdown searches the daily-updated [lemmyverse.net](https://lemmyverse.net) directory and PieFed's own instance-chooser API. Entries are labelled by backend; Lemmy shows total users while PieFed shows monthly active users (MAU). Each backend is ranked by its own metric and the two groups are interleaved rather than compared as equivalent numbers. Selecting a PieFed instance shows the preview notice before login. Works everywhere the app isn't locked to one instance.

### Notifications

- **Notifications bell with dropdown**: the header bell (formerly "Unread") is now "Notifications" — clicking it opens a dropdown listing your notifications. Each entry shows title, time, community and post thumbnail where available, plus a snippet; clicking anywhere on the row opens the linked post/comment/PM and marks it read, the x dismisses the entry, "mark all read" clears the badge, and an "Open inbox" link stays in the dropdown. New unread inbox items appear as one entry per reply/mention/PM (sender, community, thumbnail, deep link). Optional score milestones on your own posts/comments (5/10/50/100/1000 upvotes) appear only after explicit opt-in. The list is persisted in localStorage (last 100 entries, synced across tabs, deduped by item), and the unread-count baseline is persisted per instance so nothing re-fires on page reload; inbox entries auto-clear once the inbox is read.
- **Unread notifications**: browser/OS notifications for new replies, mentions and private messages (polled in the background), with a settings toggle, a permission prompt on first enable, a test button and a live status hint. Works in the web app and in the desktop apps.
- **Score milestones (opt-in, default off)**: an optional settings checkbox enables local notifications when one of your own posts or comments reaches 5, 10, 50, 100 or 1000 upvotes. The bell and Inbox → Upvotes history stay hidden while disabled, without deleting existing entries or changing their read state. Enabling or re-enabling first seeds a silent per-account baseline, so old scores and crossings while disabled do not fire a backlog. Browser/OS pop-ups additionally require the separate notifications toggle; in-app entries can be used without them.

### Self-hosting extras

- **Auth gate (login page in front of the app)**: a tiny, dependency-free reverse-auth proxy in [`proxy/`](proxy/) with a login page styled like Fedi-Front, so bots and scrapers never reach the app or the Lemmy/PieFed backend through your site — see [deployment](#deployment).
- **Docker healthcheck**: the image includes a `/healthz` endpoint and a node-based `HEALTHCHECK` (the image ships no curl/wget), so `docker ps` and orchestrators like compose/Portainer show a meaningful health state out of the box. The image is also published to GHCR — every GitHub release triggers a multi-arch build of `ghcr.io/earlofburl/lemmy-front:latest`.
- **Own branding**: the fork ships its own logo and favicon (a gradient badge with an upvote), replacing the upstream branding; the site name is configurable via `ALEXANDRITE_SITE_NAME`.

## Quick start

### Web / Docker

```bash
docker run -d --name fedi-front --restart unless-stopped \
  -p 8536:3000 \
  -e HOST=0.0.0.0 \
  -e PORT=3000 \
  -e ALEXANDRITE_DEFAULT_INSTANCE=lemmy.world \
  -e ALEXANDRITE_SITE_NAME=Fedi-Front \
  ghcr.io/earlofburl/lemmy-front:latest
```

Open `http://localhost:8536`. The login page suggests both Lemmy and PieFed instances; you can also enter any supported host manually. `latest` tracks the newest release, or pin this release with `ghcr.io/earlofburl/lemmy-front:desktop-v0.1.11`. See [Deployment](#deployment) for building from source, Docker Compose, the optional auth gate and all environment variables.

### Desktop

Download the Windows NSIS setup or the Linux Flatpak/.deb bundle from [GitHub releases](https://github.com/EarlofBurl/lemmy-front/releases). The desktop app talks directly to the selected Lemmy/PieFed instance and does not need Docker or the auth proxy. See [Desktop app](#desktop-app) for install and build commands.

## Backend support matrix (Preview)

Fedi-Front detects and validates the backend per instance. Capabilities are derived from the installed adapter, so unsupported actions are hidden where possible and direct visits to unsupported pages return a clear `501` response instead of an internal adapter error.

| Area                                                           | Lemmy v3 | PieFed Alpha                | Lemmy v4      |
| -------------------------------------------------------------- | -------- | --------------------------- | ------------- |
| Guest browsing, site, feeds, posts, comments and search        | Yes      | Yes, mapped                 | Detected only |
| Login and existing profiles                                    | Yes      | Yes                         | Not yet       |
| Votes, saves and read state                                    | Yes      | Yes                         | Not yet       |
| Create/edit/delete posts and comments                          | Yes      | Yes                         | Not yet       |
| Community list and follow/unfollow                             | Yes      | Yes                         | Not yet       |
| User, community and instance blocks                            | Yes      | Yes                         | Not yet       |
| Read/create/edit/delete private messages                       | Yes      | Yes                         | Not yet       |
| Image upload in the editor/composer                            | Yes      | Yes; no pictrs `delete_url` | Not yet       |
| URL metadata and federated-instance list                       | Yes      | Yes                         | Not yet       |
| Reports, modlog and moderation actions                         | Yes      | **Not yet**                 | Not yet       |
| Account settings                                               | Yes      | **Partial**                 | Not yet       |
| Registration                                                   | Yes      | **Not yet**                 | Not yet       |
| Native topics/feeds, polls, events, flairs and emoji reactions | No       | **Not yet**                 | Not yet       |

### Preview limitations

- PieFed Alpha is a moving target. Endpoint contracts are unit-tested, but write paths still need testing against each target instance and account; instance versions can expose different route sets.
- PieFed post, search and community sorts are normalized to supported Alpha values, and unsupported options are hidden where possible. Not every Lemmy sort or filter has a native PieFed equivalent.
- Reports, moderation and registration are intentionally outside this preview. Account settings are partial: email, default listing, discussion languages, score/avatar visibility and avatar/banner upload in that dialog are not exposed yet. Native PieFed data fields are not rendered yet.
- **Hide read on PieFed is local and feed-only.** Fedi-Front does not change PieFed’s server-wide `show_read_posts` flag; it filters read posts locally only in the personal home feed. Community/profile feeds and `includeRead` sync keep all posts. The choice is stored per browser/profile rather than synchronized as an account setting.
- The Alpha site response does not expose global post/comment counts, so those sidebar counters can show zero. User lookup by username can also be flaky on some Alpha versions; ID-based lookup is preferred where available.
- Lemmy v4 is detected and labelled, but a v4-only instance is rejected with an explanatory message rather than receiving v3 requests. Dual v3/v4 instances continue to use v3.
- The visible product name is **Fedi-Front**. Existing `ALEXANDRITE_` environment variables, storage keys, the Tauri package/product name and identifier, Flatpak app ID, repository URLs and GHCR image names remain unchanged so current logins, settings and deb/NSIS/Flatpak updates keep working. Upstream Alexandrite attribution is preserved.
- The GUI is English only. PieFed preview information appears during instance selection/login and in account settings, not as a permanent feed banner.

Please use the [backend issue template](.github/ISSUE_TEMPLATE/backend-issue.md) and include the instance, detected software/version, expected action and actual error. This helps separate core bugs from backend capability gaps without turning every request into a new feature.

## Deployment

The [Quick start](#quick-start) uses the prebuilt GHCR image; every GitHub release publishes a multi-arch image (`linux/amd64` and `linux/arm64`) with the included healthcheck. The app listens on `PORT` (default 3000) inside the container and does **not** do TLS — put your own reverse proxy (nginx, NPM, Caddy, Traefik, …) in front of it for HTTPS.

Leave out `ALEXANDRITE_SITE_NAME` to keep the default branding, and add `ALEXANDRITE_FORCE_INSTANCE=lemmy.world` if you want to restrict login and account selection to a single instance. This does not prevent visitors from manually browsing other public instances in the URL; use the auth gate or your reverse proxy when you need full access control.

### Build the image yourself

```bash
git clone git@github.com:EarlofBurl/lemmy-front.git
cd lemmy-front
docker build -t lemmy-front:latest .
```

If you build your own image, use `lemmy-front:latest` where the examples say `ghcr.io/earlofburl/lemmy-front:latest`.

### Run with the auth gate (recommended for public deployments)

Build the proxy and put it in front of the app:

```bash
cd proxy
docker build -t lemmy-front-proxy .

docker run -d --name lemmy-front-proxy --restart unless-stopped --network host \
  -e PORT=8537 \
  -e BACKEND_URL=http://localhost:8536 \
  -e PROXY_PASSWORD='<choose-a-strong-password>' \
  -e SESSION_SECRET='<random-string-to-persist-sessions-across-restarts>' \
  lemmy-front-proxy
```

Point your reverse proxy at `http://<host>:8537/` instead of the app. How it behaves:

- Unauthenticated HTML requests are redirected to a login page (styled like the app), unauthenticated asset/API requests get `401`.
- With a valid cookie (HMAC-signed) everything is proxied to the app; `GET /logout` clears the cookie again.
- HTML responses are sent with `Cache-Control: no-store`, so no shared cache ever serves your pages without the gate.

With `--network host` both containers talk over `localhost` (app on 8536, proxy on 8537). Without host networking, set `BACKEND_URL` to the app container's address.

#### Or: both containers with docker compose

The repo ships a [docker-compose.yml](docker-compose.yml) that builds and runs the app **and** the auth gate in one go. The login password is configured via the environment (`.env` file or shell), never in the compose file:

```bash
cp .env.example .env   # then edit .env and set PROXY_PASSWORD (and SESSION_SECRET)
docker compose up -d --build
```

This publishes the app on `APP_PORT` (default `8536`, for direct LAN access) and the auth gate on `PROXY_PORT` (default `8537`, for your reverse proxy). Inside the compose network the proxy reaches the app via the service name (`http://lemmy-front:3000`). `docker compose` refuses to start until `PROXY_PASSWORD` is set.

### Environment variables

| Variable                                    | Default                          | Purpose                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HOST` / `PORT`                             | `0.0.0.0` / `3000`               | what the app binds to inside the container                                                                                                                                                                                                                                                               |
| `ALEXANDRITE_DEFAULT_INSTANCE`              | —                                | instance preselected for new visitors                                                                                                                                                                                                                                                                    |
| `ALEXANDRITE_FORCE_INSTANCE`                | —                                | restrict login and account selection to this instance; manually browsing other public instances in the URL remains possible. Leave empty to let users pick **any** supported Lemmy/PieFed instance — Fedi-Front is multi-instance by design, and the browser talks to the chosen instance's API directly |
| `ALEXANDRITE_SITE_NAME`                     | —                                | custom site name shown in the UI                                                                                                                                                                                                                                                                         |
| `ALEXANDRITE_WELCOME_LEMMY_HELP`            | `true`                           | show Lemmy intro on the login screen                                                                                                                                                                                                                                                                     |
| `ALEXANDRITE_WELCOME_INSTANCE_HELP`         | `true`                           | show "find an instance" links                                                                                                                                                                                                                                                                            |
| `ALEXANDRITE_WELCOME_ACCOUNT_CREATE_BUTTON` | `true`                           | show account creation button                                                                                                                                                                                                                                                                             |
| proxy: `PORT` / `BACKEND_URL`               | `8080` / `http://localhost:3000` | proxy listen port / app address                                                                                                                                                                                                                                                                          |
| proxy: `PROXY_PASSWORD`                     | —                                | **required** password for the login page                                                                                                                                                                                                                                                                 |
| proxy: `SESSION_SECRET`                     | random per start                 | persists login sessions across restarts                                                                                                                                                                                                                                                                  |

See [.env.example](.env.example) for the full list of app variables.

## Desktop app

The repo contains a Tauri 2 desktop app (`src-tauri/`) that bundles the frontend as a fully static build (`npm run build:desktop`) and talks **directly** to your chosen Lemmy/PieFed instance's API — no self-hosted server or auth gate involved. Building the web app via Docker and installing the desktop app are both standalone options.

The window is borderless: the app draws its own window controls (minimize / maximize / close plus a header drag region), so the title bar looks and behaves identically everywhere — including Wayland compositors that don't do server-side decorations (niri, GNOME) and Windows.

### Install

Prebuilt bundles are attached to the [GitHub releases](https://github.com/EarlofBurl/lemmy-front/releases):

- **Windows**: `lemmy-front_x.y.z_x64-setup.exe` — the NSIS installer.
- **Linux (Flatpak)**: `lemmy-front_x86_64.flatpak` — install with
  ```bash
  flatpak install lemmy-front_x86_64.flatpak   # pulls the GNOME runtime from Flathub automatically
  flatpak run de.earlofburl.LemmyFront
  ```
  Flatpak is the recommended Linux distribution: the GNOME 50 runtime ships a maintained WebKitGTK inside the sandbox, so the app runs out of the box on every distro with Flatpak. (A `.deb` is attached as well; the AppImage was dropped because it bundles the build system's WebKitGTK, which fails to render on modern distros.)

### Build it yourself

- **Windows**: `npm ci && npx tauri build` — needs the Rust MSVC toolchain and the Visual Studio Build Tools (VCTools workload).
- **Linux (Flatpak)**: the manifest builds from a source tarball at `/tmp/lemmy-front-src.tar` — **create it fresh from the commit you want to ship** (a stale tarball silently builds old code), then run the builder. The `/tmp` filesystem mapping allows the builder sandbox to read the tarball and write its build directories:
  ```bash
  git archive --format=tar --prefix=./ -o /tmp/lemmy-front-src.tar HEAD
  flatpak run --filesystem=/tmp org.flatpak.Builder --user --install-deps-from=flathub \
    --force-clean --state-dir=/tmp/.flatpak-builder \
    --repo=/tmp/lf-repo /tmp/lf-build \
    build-aux/flatpak/de.earlofburl.LemmyFront.json
  flatpak build-bundle /tmp/lf-repo lemmy-front_x86_64.flatpak de.earlofburl.LemmyFront stable
  ```
  Verify the built release via the metainfo before shipping: `grep -m1 -o '<release version="[^"]*"' /tmp/lf-build/files/share/metainfo/de.earlofburl.LemmyFront.metainfo.xml`
- **Local development**: `npx tauri dev` starts the app with the Vite dev server; `npm run desktop` wraps `tauri build`.

Releases: pushing a tag `desktop-v*` triggers the [Desktop workflow](.github/workflows/desktop.yml), which builds the Windows NSIS setup and a `.deb` and uploads them to a draft GitHub release. The Flatpak bundle is built locally with `org.flatpak.Builder` (see above) and attached to the release by hand — the CI’s old flatpak-builder trips over its rofiles-fuse setup during `npm ci`. First-party icons are generated from the fork logo in `src-tauri/icons/`.

## Development

```bash
npm install
npm run dev          # dev server
npm run check        # svelte-check
npm run lint         # prettier + eslint
npm run test:unit:ci # vitest
npm run build        # production build
```

The app is written in [Svelte](https://svelte.dev/) / [SvelteKit](https://kit.svelte.dev/) and talks to backends purely client-side: Lemmy v3 via [`lemmy-js-client`](https://github.com/LemmyNet/lemmy-js-client), PieFed Alpha via the mapping adapter in `src/lib/piefed/`. The UI uses the author's own component library [sheodox-ui](https://github.com/sheodox/sheodox-ui), and the virtualized feed list is custom built.

### Syncing with upstream

This repo tracks upstream with two remotes — `origin` (this fork) and `upstream` (Alexandrite). To pull in upstream changes:

```bash
git fetch upstream
git merge upstream/main   # or: git rebase upstream/main
# resolve conflicts, run npm run check && npm run test:unit:ci
git push origin HEAD
```

Feature work happens on topic branches. Releases are built from `desktop-v*` tags; the desktop workflow creates a draft release, and the Flatpak bundle is attached before publishing.

## License / license compliance

Alexandrite and this fork are licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)**. In accordance with the AGPL-3.0:

- This repository is the complete corresponding source code of the fork, including all modifications (every change is a commit in the git history). It was forked from upstream commit `452a180`.
- The license text is shipped unchanged in [LICENSE](LICENSE) and applies to the whole work, including this README's fork notice and the attribution above.
- Anyone interacting with this software over a network is entitled to the source code; the public repository satisfies this.
- No additional restrictions are imposed beyond the AGPL-3.0.
