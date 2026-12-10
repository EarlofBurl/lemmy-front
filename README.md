<div align="center">
	<img src="static/logo.svg?sanitize=true" width="160" height="160" alt="logo">
	<h1>Alexandrite</h1>
</div>

[Alexandrite](https://alexandrite.app/) is a beautiful desktop-first alternative web UI for [Lemmy](https://join-lemmy.org/), a social link aggregator and discussion forum for the [Fediverse](https://simple.wikipedia.org/wiki/Fediverse).

## Fork: lemmy-front

This repository is a **fork of [sheodox/alexandrite](https://github.com/sheodox/alexandrite)** (upstream commit `452a180`), maintained as a personal, self-hosted Lemmy frontend ("lemmy-front").

### License / license compliance

Both the upstream project and this fork are licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)** — see [LICENSE](LICENSE), which is the same license text as the upstream project. In accordance with the AGPL-3.0:

- This repository is the **complete corresponding source code** of the deployed fork, including all modifications (each change is a commit in the git history, see the `feature/*` branches).
- The license text is shipped unchanged in [LICENSE](LICENSE) and applies to the whole work.
- Anyone who interacts with this software over a network (i.e. every visitor of a self-hosted deployment) is entitled to the source code; this is satisfied by this public repository.
- No additional restrictions are imposed beyond the AGPL-3.0.

### Changes in this fork

- **Scroll-read**: posts are marked as read when they fully leave the scroll viewport (shown as an eye icon in the vote row, not by hiding/dimming)
- **Timeline persistence**: feed contents and scroll position are kept per URL, so navigating back (from a post, settings, ...) returns to the exact same spot without reloading
- **Hide read posts only in the personal feed**: community and user feeds always show read posts
- **Custom site name** via `ALEXANDRITE_SITE_NAME` and a custom favicon
- **Optional auth proxy** (`proxy/`): a small login page in front of the app (see below), so the instance is not exposed to scrapers/bots when published via a reverse proxy

Alexandrite comes packed full of features!

- Infinite scrolling
- View posts in an overlay or side-by-side with the feed in a second column so you don't lose your spot
- Customizable theme hue
- Powerful account switcher, login to different accounts across the same or different instances simultaneously in different browser tabs
- Most mod tools
- Supports most markdown formatting

## Support Development

A lot of time and effort has gone into Alexandrite. If you would like to support development you can [Buy Me a Coffee](https://www.buymeacoffee.com/sheodox). I really appreciate all the support!

## Self Hosting

Alexandrite supports self hosting with a few configuration options. Check out the [example environment variable config](.env.example) to see what options can be passed as arguments to `docker`.

### Using Docker

The easiest way to host Alexandrite would be using a prebuilt image, or building from source using the provided [Dockerfile](Dockerfile).

The app listens inside the container to port `3000` and doesn't provide HTTPs, you'll probably want to configure your own reverse proxy between the internet and Alexandrite to provide HTTPS.

Run using:

```bash
docker run -p 3000:3000 ghcr.io/sheodox/alexandrite:latest
```

Or, with some customized options:

```bash
docker run -p 3000:3000 --env 'ALEXANDRITE_DEFAULT_INSTANCE=programming.dev' ghcr.io/sheodox/alexandrite:latest
```

Or as part of a docker compose setup:

```yaml
version: '3.7'
services:
  # ...
  alexandrite:
    image: ghcr.io/sheodox/alexandrite:latest
    ports:
      - 3000:3000
    environment:
      # example config only allowing logins to example.com
      # with no links to Lemmy docs, or an instance list
      ALEXANDRITE_DEFAULT_INSTANCE: example.com
      ALEXANDRITE_WELCOME_LEMMY_HELP: false
      ALEXANDRITE_WELCOME_INSTANCE_HELP: false
      ALEXANDRITE_FORCE_INSTANCE: example.com
```

### Serverless

You can alternatively host Alexandrite on the serverless platforms supported by [Sveltekit's `adapter-auto`](https://kit.svelte.dev/docs/adapter-auto). It should be pretty low on resource usage, as SSR is disabled.

## Contributing

PRs are welcome! The app is written in [Svelte](https://svelte.dev/) using [Sveltekit](https://kit.svelte.dev/), running with SSR disabled, as all interactions with Lemmy are done client-side using [`lemmy-js-client`](https://github.com/LemmyNet/lemmy-js-client).

One small warning, I really enjoy figuring out how things work and doing things myself for the learning experience instead of using third party libraries. The UI is written using my own very sparsely documented [UI/component library](https://github.com/sheodox/sheodox-ui) that is a mix of pre-built components and Bootstrap/Tailwind-like utility classes. The [virtualized list renderer](src/lib/VirtualFeed.svelte) is also custom built.

### Auth proxy (login page in front of the app)

If you publish this fork on the internet through a reverse proxy, you can put `proxy/` in front of it so bots/scrapers only ever see a login page. It is a dependency-free Node server that serves a login page in the same layout as Alexandrite and only forwards requests with a valid auth cookie to the app:

```bash
cd proxy
docker build -t lemmy-front-proxy .
docker run -d --name lemmy-front-proxy -p 8537:8080 \
  -e BACKEND_URL=http://localhost:8536 \
  -e PROXY_PASSWORD='<choose-a-strong-password>' \
  lemmy-front-proxy
```

Then point your reverse proxy (e.g. an npm `http-proxy`/`http-proxy-middleware` setup) at port `8537` instead of the app directly. The login password is set via `PROXY_PASSWORD`; sessions are HMAC-signed cookies (`SESSION_SECRET` to persist them across restarts, otherwise a random secret is used per start). `GET /logout` clears the cookie.
