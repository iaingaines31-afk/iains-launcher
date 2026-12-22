# GTA III — fan-made browser launcher

The GTA III tile in Iain's Launcher opens a browser player page with the selected cover image, a Play button, loading display, and fullscreen/exit controls.

## Playing with your own local data

1. Open the launcher on its HTTPS GitHub Pages site in an up-to-date desktop Chrome or Edge browser.
2. Open the GTA III tile.
3. The first time, click **Choose local runtime ZIP & Play** and select a ZIP containing the six matching data chunks (`gta3-data.data.00` through `.05`) and `re3.wasm`, from game files you are authorized to use.
4. The player extracts the data locally into browser CacheStorage. Later visits on the same browser can use **Play GTA III** without selecting the ZIP again.
5. When the game starts, click **Fullscreen** in the top bar.

The six data chunks must total 116,440,535 bytes and match the manifest in `gta3sky/packages.js`. The browser uses about 116.4 MB of cache storage for the unpacked package. The files selected by the player are not uploaded to this website.

## Runtime code and manifests

- `games/loader-ui.js`, `games/gta3/game.js`, `games/gta3/index.js`, and `games/gta3/gamepad-emulator.js` are the browser runtime scripts obtained from WASM Arcade.
- `gta3sky/packages.js` and `games/gta3/preload_files.list` describe the matching data package.
- `games/gta3/runtime-archive.js` unpacks the user's selected local ZIP into browser storage.

## Cover image

Replace `games/gta3/cover.png` with another PNG/JPG image if you want a different image on the launcher tile and player splash screen. Keep the filename `cover.png`.

## Credit and rights

This is an unofficial fan-made project and is not affiliated with or endorsed by Rockstar Games. The browser runtime implementation is adapted from **WASM Arcade** with permission. Credit is given to WASM Arcade, and this project will remove WASM Arcade material upon request. Grand Theft Auto III, its trademarks, and its game content remain the property of their respective rights holders. Permission from WASM Arcade to reuse its browser implementation does not by itself establish rights to redistribute any third-party publisher-owned game content. Do not upload or publicly share game data unless you have the necessary rights.
