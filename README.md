# Iain's Launcher

An original, lightweight game library with a self-hosted Chromium virtual-browser launch page.

## Supported platform

The game-library page is a static website and can be opened on a modern browser. GTA III's separate game runtime still has its own platform and compatibility requirements described below.

The **Browser** link opens Chromium in a Linux virtual machine running inside the browser tab. It is intended for modern desktop browsers and Chromebooks with enough memory, but performance depends heavily on the device. The upstream browser VM project recommends at least 8 GiB of RAM.

## Browser VM (Chromium)

Open the **BROWSER** tab in the site, enter a website or search, and choose **LAUNCH CHROMIUM**. The VM interface is built into `browser/runtime/` by [the GitHub Actions workflow](.github/workflows/build-browser-vm.yml), using the open-source [Side by Side](https://github.com/michidk/sidebyside) project (MIT or Apache-2.0). It is served from this repository's GitHub Pages site, rather than embedded from a third-party iframe.

The first launch downloads Chromium's browser packages from the Nix package cache and can take a few minutes. IainHub starts Chromium only, rather than several browsers together. The VM still uses about 2 GiB of memory for one browser and guest pages can be slower than normal Chrome because the browser runs emulated.

This is a separate browser session. It does not inherit extensions, passwords, bookmarks or logins from the Chromebook's normal Chrome browser. Its default internet connection uses public Wisp relays; those relays can see the destination hosts the virtual browser connects to. Avoid entering sensitive information into the virtual browser. A link to the upstream hosted demo is included as a fallback while the self-hosted VM build is being published.

## Open as a website

Publish the repository root to a static web host. This project needs no backend for the game library or browser launch page. For GitHub Pages, open **Settings → Pages**, select **Deploy from a branch**, choose **main / (root)**, and save. After Pages is deployed, open its displayed site URL in Chrome or Edge. The launcher uses relative paths, so it also works inside a subdirectory of another website.

The launcher library can open directly from `index.html`, but WebAssembly games must run through HTTP or HTTPS, not `file://`.

## GTA III

The first tile opens `games/gta3/index.html`. The game page checks that the visitor is on Windows, and checks WebAssembly, WebGL 2, and the expected static runtime files before enabling Play. Players need their own compatible GTA III installation data.

The runtime is **not yet included**: the supplied archive contains a third-party source port, not finished WASM binaries, and its redistribution permission has not been established. Build and publish the runtime only if you have the applicable permissions, following [the owner setup guide](games/gta3/README.md). Never publish original GTA III game data without permission.

## Local preview (optional)

Website maintainers who want a local preview may still run `python serve.py` and visit http://127.0.0.1:8080/. This is not needed for visitors to a hosted site.
