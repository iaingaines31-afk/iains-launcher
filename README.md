# Iain's Launcher

An original, lightweight game library with a browser-based Chromium VM launch page.

## Supported platform

The game-library page is a static website and can be opened on a modern browser. GTA III's separate game runtime still has its own platform and compatibility requirements described below.

The **Browser** link opens a separate Chromium browser running in a Linux virtual machine inside the browser tab. It is intended for modern desktop browsers and Chromebooks with enough memory, but performance depends heavily on the device. The browser VM project recommends at least 8 GiB of RAM.

## Browser VM (Chromium)

Open the **BROWSER** tab in the site, enter a website or search, and choose **LAUNCH CHROMIUM**. It opens the hosted browser VM as a normal top-level page; it is not embedded in an iframe.

The browser runtime is provided by [Side by Side](https://github.com/michidk/sidebyside), an open-source project licensed under MIT or Apache-2.0. The first launch downloads browser components and can take a few minutes. IainHub launches Chromium only to reduce resource use; the virtual browser still needs substantial RAM and CPU.

This is a separate browser session. It does not inherit extensions, passwords, bookmarks or logins from the Chromebook's normal Chrome browser. Its default network connection uses public Wisp relays; those relays can see the destination hosts the virtual browser connects to. Avoid entering sensitive information into the virtual browser.

## Open as a website

Publish the repository root to a static web host. This project needs no backend for the game library or browser launch page. For GitHub Pages, open **Settings → Pages**, select **Deploy from a branch**, choose **main / (root)**, and save. After Pages is deployed, open its displayed site URL in Chrome or Edge. The launcher uses relative paths, so it also works inside a subdirectory of another website.

The launcher library can open directly from `index.html`, but WebAssembly games must run through HTTP or HTTPS, not `file://`.

## GTA III

The first tile opens `games/gta3/index.html`. The game page checks that the visitor is on Windows, and checks WebAssembly, WebGL 2, and the expected static runtime files before enabling Play. Players need their own compatible GTA III installation data.

The runtime is **not yet included**: the supplied archive contains a third-party source port, not finished WASM binaries, and its redistribution permission has not been established. Build and publish the runtime only if you have the applicable permissions, following [the owner setup guide](games/gta3/README.md). Never publish original GTA III game data without permission.

## Local preview (optional)

Website maintainers who want a local preview may still run `python serve.py` and visit http://127.0.0.1:8080/. This is not needed for visitors to a hosted site.
