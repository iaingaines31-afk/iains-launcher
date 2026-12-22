# GTA III — fan-made browser launcher

The GTA III tile in Iain's Launcher opens a browser player page with the selected cover image, a Play button, a loading screen, and fullscreen/exit controls.

## Runtime layout

- `games/loader-ui.js`, `games/gta3/game.js`, `games/gta3/index.js`, and `games/gta3/gamepad-emulator.js` are the browser loader/runtime scripts obtained from WASM Arcade.
- `gta3sky/packages.js` and `games/gta3/preload_files.list` describe the matching data package.
- The uploaded GitHub Release asset `gta3-data.data.zip` contains the six data chunks (`gta3-data.data.00` through `.05`) and `re3.wasm`.
- On first Play, `runtime-archive.js` downloads that release ZIP, unpacks it in the browser, and places the files in CacheStorage using the exact keys expected by the upstream loader. The package is about 116.4 MB after extraction. Later starts reuse the browser cache.

## Playing

1. Open the launcher on its HTTPS GitHub Pages site in an up-to-date desktop Chrome or Edge browser.
2. Open the GTA III tile.
3. Click **Play GTA III** and allow the first runtime download and extraction to finish.
4. When the game starts, click **Fullscreen** in the top bar.

The first download requires a stable connection and browser storage space. The runtime uses WebAssembly, WebGL 2, CacheStorage, and browser file storage. This build is intended for Windows desktop use.

## Cover image

Replace `games/gta3/cover.png` with another PNG/JPG image if you want a different GTA III tile and player splash image. Keep the filename `cover.png` to use it without changing the HTML.

## Credit and rights

This is an unofficial fan-made project and is not affiliated with or endorsed by Rockstar Games. The browser runtime implementation is adapted from **WASM Arcade** with permission. Credit is given to WASM Arcade, and this project will remove WASM Arcade material upon request. Grand Theft Auto III, its trademarks, and its game content remain the property of their respective rights holders. Permission from WASM Arcade to reuse its browser implementation does not by itself establish rights to redistribute any third-party publisher-owned game content; confirm the rights for any public distribution.
