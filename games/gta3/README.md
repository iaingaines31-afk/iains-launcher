# GTA III — fan-made browser launcher

The GTA III tile in Iain's Launcher opens a browser player page with the selected cover image, a Play button, a loading screen, and fullscreen/exit controls.

## Publish the runtime files

The uploaded GitHub Release `gta3-runtime` contains `gta3-data.data.zip`, which holds the six data chunks (`gta3-data.data.00` through `.05`) and `re3.wasm`.

GitHub Release downloads do not provide browser CORS access, so the game must not fetch the release ZIP directly from the player page. Instead:

1. Open the repository's **Actions** tab.
2. Select **Publish GTA III runtime**.
3. Click **Run workflow** and leave the release tag as `gta3-runtime`.
4. Wait for the workflow to finish successfully.

The workflow downloads and extracts the ZIP on GitHub's server, validates all six chunks, and commits the files to these same-origin website paths:

- `gta3sky/gta3-data.data.00` through `gta3sky/gta3-data.data.05`
- `games/gta3/re3.wasm`

Each extracted file must be under GitHub's 100 MiB per-file limit, and the six chunks must total 116,440,535 bytes. GitHub Pages then serves the game files from the same site as the launcher, avoiding cross-origin browser requests.

## Playing

1. Open the launcher on its HTTPS GitHub Pages site in an up-to-date desktop Chrome or Edge browser.
2. Open the GTA III tile.
3. Click **Play GTA III** and allow the first runtime download and preparation to finish.
4. When the game starts, click **Fullscreen** in the top bar.

The first load downloads about 116.4 MB of data chunks and uses browser storage for caching and saves. This build uses WebAssembly, WebGL 2, CacheStorage, and browser file storage, and is intended for Windows desktop use.

## Cover image

Replace `games/gta3/cover.png` with another PNG/JPG image if you want a different GTA III tile and player splash image. Keep the filename `cover.png` to use it without changing the HTML.

## Credit and rights

This is an unofficial fan-made project and is not affiliated with or endorsed by Rockstar Games. The browser runtime implementation is adapted from **WASM Arcade** with permission. Credit is given to WASM Arcade, and this project will remove WASM Arcade material upon request. Grand Theft Auto III, its trademarks, and its game content remain the property of their respective rights holders. Permission from WASM Arcade to reuse its browser implementation does not by itself establish rights to redistribute any third-party publisher-owned game content; confirm the rights for any public distribution.
