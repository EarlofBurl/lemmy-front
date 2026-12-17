<div align="center">
	<img src="static/logo.svg?sanitize=true" width="160" height="160" alt="logo">
	<h1>lemmy-front</h1>
</div>

**lemmy-front** is a personal, self-hosted web UI for [Lemmy](https://join-lemmy.org/) — a **fork of [Alexandrite](https://github.com/sheodox/alexandrite)** by [sheodox](https://github.com/sheodox).

Alexandrite is a beautiful desktop-first alternative frontend for Lemmy, a social link aggregator and discussion forum for the [Fediverse](https://simple.wikipedia.org/wiki/Fediverse). This fork keeps its look and feel, and adds the reading flow, media embedding and self-hosting bits I missed — see [below](#what-this-fork-changes). Upstream development has been quiet since early 2025, so this fork doubles as a maintained continuation of the Alexandrite experience on current Lemmy. The upstream project did all the heavy lifting; if you like Alexandrite, consider [supporting its author](https://www.buymeacoffee.com/sheodox).

This fork was developed with AI assistance — the usage is declared per process in [AI-DECLARATION.md](AI-DECLARATION.md), following the [AI-DECLARATION.md standard](https://ai-declaration.md/).

## Screenshots

<p align="center">
  <img src="screenshots/01.png" alt="lemmy-front screenshot 1" width="860" /><br /><br />
  <img src="screenshots/02.png" alt="lemmy-front screenshot 2" width="860" /><br /><br />
  <img src="screenshots/03.png" alt="lemmy-front screenshot 3" width="860" /><br /><br />
  <img src="screenshots/04.png" alt="lemmy-front screenshot 4" width="860" />
</p>

## What this fork changes

### Reading & navigation

- **Scroll-read**: posts are marked as read when they fully leave the viewport (not while they scroll past). Read posts get a small eye icon in the vote row — no dimming — which toggles read/unread on click; the post menu also has a "mark as read/unread" action. Marking on scroll and marking when opening a post can each be turned off separately in the settings.
- **Timeline persistence**: feed contents and the exact scroll position are kept per URL. Going to the settings, opening a post and pressing back (or switching feeds) returns you to the same spot without the feed reloading. The refresh button deliberately bypasses the cache. When a cached feed is restored (or the window regains focus), read flags are re-fetched in the background — without touching feed contents or scroll position — so posts marked read on another device (Boost, Voyager, ...) show as read immediately. Lemmy stores the read flag server-side, so this works across clients with the same account.
- **Hide read posts only in your personal feed** (opt-in via settings). Community and user feeds always show read posts — you can't lose content there.
- **Centered post overlay**: opening a post from the feed shows it as a centered overlay instead of a side column, so your attention doesn't bounce between columns.
- **Comment tools**: "collapse all / expand all" in posts, a copy-link button on comments and a jump-to-parent action.

### Media embedding

- **Inline video playback in the feed and post view.** Links to video platforms embed their player directly instead of showing a plain link card:
  - YouTube (all link forms: `watch?v=`, `youtu.be`, Shorts, `/live/`, embed links), including the privacy-friendly `youtube-nocookie` host
  - PeerTube — any self-hosted fediverse instance (`/w/…` short links and `videos/watch/…`)
  - Vimeo and Odysee
  - direct video files (`.mp4`/`.webm`) play natively with controls, volume and picture-in-picture
- **Sane playback behavior**: videos show a thumbnail facade first; the player starts muted when the video is fully in the viewport and pauses again when it scrolls out (keeping the position where the platform's player API allows it). At most one video plays at a time, and opening a post pauses the videos behind it.
- **Images**: capped at reasonable heights in cards and the post view (like Reddit or PieFed), clicking opens a fullscreen lightbox with zoom & pan.
- **Custom emojis**: instance emojis render at text height the way Lemmy's own UI shows them, instead of oversized images that blow up the layout.
- **Ordered lists keep their written numbers**: on submit, non-sequential numbered lists (countdowns like `10. 9. 8. …`, repeated or gapped numbers) are stored with escaped markers so every CommonMark client shows the numbers as written; lemmy-front additionally renders them correctly via `<li value>` even when viewing unescaped sources.

### Feeds

- **Keyword filter**: hide posts matching keywords or regular expressions from your feeds (settings → feed filter), e.g. to mute topics you're not interested in.
- **Block instance from the post menu**: a shortcut upstream is missing — block a post's home instance right from the feed. Blocks are stored by the Lemmy server for your account, so its posts and comments disappear everywhere, including in other clients like mobile apps. Already-loaded feed contents vanish instantly; Settings → Blocks manages the list (user and community blocks live there too).
- **Copy link** button on posts (copies the post URL to the clipboard).
- **Theme presets**: ready-made palettes on top of the usual hue sliders — Gruvbox (dark & light), Solarized Light, Catppuccin Mocha and Sepia — each with a matching background color, applied consistently on every page including the login and instance picker.

### Layout & readability

- **Text size setting**: an app-wide text scale (75–125%) in the settings, scaling titles, post content and the interface uniformly through the app's CSS variables.
- **Feed card width setting**: the card layout no longer has a fixed width — a slider (30–70rem) in the card settings lets you narrow the cards if images feel too dominant; narrower cards also tame tall images, similar to how Reddit's compact view reads.

### Onboarding

- **Instance picker with suggestions**: the login page has a searchable dropdown listing known Lemmy instances (daily-updated data from [lemmyverse.net](https://lemmyverse.net), sorted by user count) — type "world" and you'll find lemmy.world in an instant. Works everywhere the app isn't locked to one instance.

### Notifications

- **Notifications bell with dropdown**: the header bell (formerly "Unread") is now "Notifications" — clicking it opens a dropdown listing your notifications. Each entry shows title, time, community and post thumbnail where available, plus a snippet; clicking anywhere on the row opens the linked post/comment/PM and marks it read, the x dismisses the entry, "mark all read" clears the badge, and an "Open inbox" link stays in the dropdown. New unread inbox items appear as one entry per reply/mention/PM (sender, community, thumbnail, deep link), score milestones on your own posts/comments (5/10/50/100/1000 upvotes) likewise. The list is persisted in localStorage (last 100 entries, synced across tabs, deduped by item), and the unread-count baseline is persisted per instance so nothing re-fires on page reload; inbox entries auto-clear once the inbox is read.
- **Unread notifications**: browser/OS notifications for new replies, mentions and private messages (polled in the background), with a settings toggle, a permission prompt on first enable, a test button and a live status hint. Works in the web app and in the desktop apps.
- **Score milestones**: when one of your own posts or comments reaches 5, 10, 50, 100 or 1000 upvotes, you get a notification — in the bell dropdown as well as an OS/browser notification; clicking it opens the post, or the comment in its post context. The first run only seeds a baseline so old highly-voted content doesn't fire a notification storm; only newly crossed milestones notify. Respects the same notifications toggle.

### Self-hosting extras

- **Auth gate (login page in front of the app)**: a tiny, dependency-free reverse-auth proxy in [`proxy/`](proxy/) with a login page styled like Alexandrite, so bots and scrapers never reach the app or the Lemmy backend through your site — see [deployment](#deployment).
- **Docker healthcheck**: the image includes a `/healthz` endpoint and a node-based `HEALTHCHECK` (the image ships no curl/wget), so `docker ps` and orchestrators like compose/Portainer show a meaningful health state out of the box. The image is also published to GHCR — every GitHub release triggers a multi-arch build of `ghcr.io/earlofburl/lemmy-front:latest`.
- **Own branding**: the fork ships its own logo and favicon (a gradient badge with an upvote), replacing the upstream branding; the site name is configurable via `ALEXANDRITE_SITE_NAME`.

## License / license compliance

Alexandrite and this fork are licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)**. In accordance with the AGPL-3.0:

- This repository is the complete corresponding source code of the fork, including all modifications (every change is a commit in the git history). It was forked from upstream commit `452a180`.
- The license text is shipped unchanged in [LICENSE](LICENSE) and applies to the whole work, including this README's fork notice and the attribution above.
- Anyone interacting with this software over a network is entitled to the source code; the public repository satisfies this.
- No additional restrictions are imposed beyond the AGPL-3.0.

## Deployment

Everything runs in Docker. The fastest path is the **prebuilt image** on the GitHub Container Registry — `git clone` + `docker build` works too. The app image listens on `PORT` (default 3000) inside the container and does **not** do TLS — put your own reverse proxy (nginx, NPM, Caddy, Traefik, …) in front of it for HTTPS.

### 1a. Quick start with the prebuilt image

Every GitHub release automatically builds and publishes the image to GHCR (multi-arch: `linux/amd64` and `linux/arm64`) — no clone, no build, healthcheck included:

```bash
docker run -d --name lemmy-front --restart unless-stopped \
  -p 8536:3000 \
  -e HOST=0.0.0.0 \
  -e PORT=3000 \
  -e ALEXANDRITE_DEFAULT_INSTANCE=lemmy.world \
  -e ALEXANDRITE_SITE_NAME=Lemmy \
  ghcr.io/earlofburl/lemmy-front:latest
```

`latest` tracks the newest release. Pin an exact one with the release tag, e.g. `ghcr.io/earlofburl/lemmy-front:desktop-v0.1.3`. Leave out `ALEXANDRITE_SITE_NAME` to keep the default branding, and add `ALEXANDRITE_FORCE_INSTANCE=lemmy.world` if you want to lock the app to a single instance.

### 1b. Or: build the image yourself

```bash
git clone git@github.com:EarlofBurl/lemmy-front.git
cd lemmy-front
docker build -t lemmy-front:latest .
```

If you build your own image, use `lemmy-front:latest` where the examples say `ghcr.io/earlofburl/lemmy-front:latest`.

### 2. Run with the auth gate (recommended for public deployments)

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

| Variable                                    | Default                          | Purpose                                                                                                                                                                                         |
| ------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HOST` / `PORT`                             | `0.0.0.0` / `3000`               | what the app binds to inside the container                                                                                                                                                      |
| `ALEXANDRITE_DEFAULT_INSTANCE`              | —                                | instance preselected for new visitors                                                                                                                                                           |
| `ALEXANDRITE_FORCE_INSTANCE`                | —                                | restrict logins to this Lemmy instance. Leave empty to let users pick **any** Lemmy instance — Alexandrite is multi-instance by design, the browser talks to the chosen instance's API directly |
| `ALEXANDRITE_SITE_NAME`                     | —                                | custom site name shown in the UI                                                                                                                                                                |
| `ALEXANDRITE_WELCOME_LEMMY_HELP`            | `true`                           | show Lemmy intro on the login screen                                                                                                                                                            |
| `ALEXANDRITE_WELCOME_INSTANCE_HELP`         | `true`                           | show "find an instance" links                                                                                                                                                                   |
| `ALEXANDRITE_WELCOME_ACCOUNT_CREATE_BUTTON` | `true`                           | show account creation button                                                                                                                                                                    |
| proxy: `PORT` / `BACKEND_URL`               | `8080` / `http://localhost:3000` | proxy listen port / app address                                                                                                                                                                 |
| proxy: `PROXY_PASSWORD`                     | —                                | **required** password for the login page                                                                                                                                                        |
| proxy: `SESSION_SECRET`                     | random per start                 | persists login sessions across restarts                                                                                                                                                         |

See [.env.example](.env.example) for the full list of app variables.

## Desktop app

The repo contains a Tauri 2 desktop app (`src-tauri/`) that bundles the frontend as a fully static build (`npm run build:desktop`) and talks **directly** to your Lemmy instance's API — no self-hosted server or auth gate involved. Building the web app via Docker and installing the desktop app are both standalone options.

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
- **Linux (Flatpak)**: the manifest builds from a source tarball at `/tmp/lemmy-front-src.tar` — **create it fresh from your working tree before every build** (a stale tarball silently builds old code), then run the builder:
  ```bash
  tar -cf /tmp/lemmy-front-src.tar \
    --exclude=./node_modules --exclude=./.git --exclude=./.svelte-kit \
    --exclude=./build --exclude=./src-tauri/target \
    -C . .
  flatpak run org.flatpak.Builder --user --install-deps-from=flathub \
    --force-clean --state-dir=/tmp/.flatpak-builder \
    --repo=/tmp/lf-repo /tmp/lf-build \
    build-aux/flatpak/de.earlofburl.LemmyFront.json
  flatpak build-bundle /tmp/lf-repo lemmy-front_x86_64.flatpak de.earlofburl.LemmyFront stable
  ```
  Verify the built version via the metainfo before shipping: `grep -o 'version="[^"]*"' /tmp/lf-build/files/share/metainfo/de.earlofburl.LemmyFront.metainfo.xml | head -1`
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

The app is written in [Svelte](https://svelte.dev/) / [SvelteKit](https://kit.svelte.dev/) and talks to Lemmy purely client-side via [`lemmy-js-client`](https://github.com/LemmyNet/lemmy-js-client). The UI uses the author's own component library [sheodox-ui](https://github.com/sheodox/sheodox-ui), and the virtualized feed list is custom built.

### Syncing with upstream

This repo tracks upstream with two remotes — `origin` (this fork) and `upstream` (Alexandrite). To pull in upstream changes:

```bash
git fetch upstream
git merge upstream/main   # or: git rebase upstream/main
# resolve conflicts, run npm run check && npm run test:unit:ci
git push origin feature/scroll-read-timeline-persistence
git push origin feature/scroll-read-timeline-persistence:main
```

The fork's work lives in `feature/scroll-read-timeline-persistence`, which is kept in sync with `main`.
