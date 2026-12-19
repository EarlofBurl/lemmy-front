# Welcome to Fedi-Front – 0.1.7 is out [AI Assisted]

Welcome to the new Fedi-Front community! Version 0.1.7 is the first release under the Fedi-Front name. Fedi-Front is a self-hosted web UI and desktop app for Lemmy and PieFed, built as a fork of Alexandrite.

## Highlights

- Lemmy v3 support alongside a PieFed Alpha preview, with per-instance backend detection
- Combined Lemmy and PieFed instance picker
- Scroll-read, optional hide-read and feed/scroll restoration
- Inline video playback, image lightbox, theme presets and adjustable text/card sizes
- Notifications for replies, mentions, private messages and score milestones
- Web/Docker deployment and desktop apps for Windows and Linux

## Download 0.1.7

[Open the release on GitHub](https://github.com/EarlofBurl/lemmy-front/releases/tag/desktop-v0.1.7).

- Windows: [NSIS installer](https://github.com/EarlofBurl/lemmy-front/releases/download/desktop-v0.1.7/lemmy-front_0.1.7_x64-setup.exe)
- Linux: [Flatpak](https://github.com/EarlofBurl/lemmy-front/releases/download/desktop-v0.1.7/lemmy-front_0.1.7_x86_64.flatpak) or [.deb](https://github.com/EarlofBurl/lemmy-front/releases/download/desktop-v0.1.7/lemmy-front_0.1.7_amd64.deb)
- Docker: `ghcr.io/earlofburl/lemmy-front:desktop-v0.1.7` (also available as `:latest`)

Full installation and quick-start instructions are in the [README](https://github.com/EarlofBurl/lemmy-front#quick-start).

## Verification

Alongside manual testing by the maintainer in daily use across web, Docker, Flatpak and Windows, release 0.1.7 passed 218 automated unit tests and 7 read-only PieFed live tests, plus lint, Svelte/Rust checks, web/desktop builds and browser smoke tests.

## PieFed preview

PieFed support is still an Alpha preview. Reports, moderation, registration, native PieFed-only features and Lemmy v4 are not implemented yet; PieFed account settings are partial. When reporting a bug, please include your instance URL/version and what you expected versus what happened.

## Join in

Share your setup, feedback and ideas here. Source code and the issue tracker are available in the [GitHub repository](https://github.com/EarlofBurl/lemmy-front).

## Credits & license

Fedi-Front is a fork of [Alexandrite](https://github.com/sheodox/alexandrite) by [sheodox](https://github.com/sheodox). Huge thanks to sheodox for creating Alexandrite and laying the foundation for this project. Please consider [supporting sheodox](https://www.buymeacoffee.com/sheodox).

Fedi-Front and Alexandrite are licensed under [AGPL-3.0](https://github.com/EarlofBurl/lemmy-front/blob/main/LICENSE).

## AI disclosure

```
AI disclosure:
design: assist
implementation: auto
testing: auto
documentation: auto
review: pair
deployment: auto
```

Full details are available in the [AI declaration](https://github.com/EarlofBurl/lemmy-front/blob/main/AI-DECLARATION.md).
