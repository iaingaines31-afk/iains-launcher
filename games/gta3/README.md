# GTA III — WASM Arcade browser runtime integration

This is an independent fan-made browser launcher for Windows 10/11. It adapts the WASM Arcade browser runtime and loader with permission from WASM Arcade. The live implementation is not embedded in an iframe.

## Runtime layout

The text-based runtime/configuration files inspected from the WASM Arcade GTA III page are placed at their expected paths:

```
games/
  loader-ui.js
  gta3/
    game.js
    index.js
    gamepad-emulator.js
    preload_files.list
    warm.json
    re3.wasm                 # required binary; not included in this commit
gta3sky/
  packages.js
  gta3-data.data.00          # required binary; not included in this commit
  gta3-data.data.01
  gta3-data.data.02
  gta3-data.data.03
  gta3-data.data.04
  gta3-data.data.05
gta3-assets/
  local/                     # any per-file streamed assets required by the runtime
```

The game loader is patched to resolve all requests under the repository's GitHub Pages project path (`/iains-launcher/`) as well as a root-hosted local preview. The page checks for the loader, manifest, WebAssembly engine and six data chunks before enabling Start.

## Remaining setup

The inspection upload was a text capture of the live scripts and manifest. It did not contain the binary WebAssembly engine or binary data chunks. The status page will remain in **GTA III runtime is incomplete** until these files are added:

- `games/gta3/re3.wasm`
- `gta3sky/gta3-data.data.00` through `gta3-data.data.05`

The manifest reports an uncompressed data package size of 116,440,535 bytes. The six chunk URLs returned Brotli-encoded responses on WASM Arcade's server; browsers automatically decompress those responses when fetched. A file downloaded from JavaScript as a Blob is therefore the decoded response body, which is what the Emscripten package loader expects.

Use GitHub Desktop or Git from a local clone for files larger than GitHub's 25 MB browser upload limit. GitHub's normal Git push has a 100 MB per-file limit, and GitHub Pages has separate publishing limits. Do not use Git LFS for files that must be served directly by GitHub Pages.

## Rights and attribution

WASM Arcade gave permission to reuse, modify, host and stream copies of materials it owns or controls, subject to attribution, identifying the project as fan-made, and removing those materials if requested. This repository credits WASM Arcade and will honor a takedown request.

WASM Arcade's permission does not necessarily grant rights to third-party content it does not own. The original GTA III game assets, names and trademarks belong to their respective rights holders. Do not redistribute those assets unless the relevant rights holder has authorized it. Preserve the applicable upstream open-source license notices for re3 and every other included project.

## Browser support

The current page targets Windows 10/11 desktop browsers with WebAssembly and WebGL 2. Chrome or Edge with hardware acceleration enabled is recommended.
