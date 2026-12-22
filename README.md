# Iain's Launcher

An original, lightweight Windows PC game library with animated stars, live search and game tiles.

## Supported platform

This version is being developed for Windows 10 and Windows 11 PCs only. Chromebook, phone, tablet, macOS and Linux support are not included for now. GTA III is intended to run in a compatible desktop browser on Windows.

## Open as a website

Publish the repository root to a static web host. This project needs no backend or desktop launcher. For GitHub Pages, open **Settings → Pages**, select **Deploy from a branch**, choose **main / (root)**, and save. After Pages is deployed, open its displayed site URL in Chrome or Edge. The game and all styles use relative paths, so the launcher also works inside a subdirectory of another website.

The launcher library can open directly from `index.html`, but WebAssembly games must run through HTTP or HTTPS, not `file://`.

## GTA III

The first tile opens `games/gta3/index.html`. The game page checks that the visitor is on Windows, and checks WebAssembly, WebGL 2, and the expected static runtime files before enabling Play. Players need their own compatible GTA III installation data.

The runtime is **not yet included**: the supplied archive contains a third-party source port, not finished WASM binaries, and its redistribution permission has not been established. Build and publish the runtime only if you have the applicable permissions, following [the owner setup guide](games/gta3/README.md). Never publish original GTA III game data without permission.

## Local preview (optional)

Website maintainers who want a local preview may still run `python serve.py` and visit http://127.0.0.1:8080/. This is not needed for visitors to a hosted site.
