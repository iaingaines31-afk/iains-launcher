# GTA III — browser/website integration

## For players on Chrome or Chromebook

1. Open the **hosted launcher website**, not a downloaded file.
2. Click the GTA III tile, then **Play GTA III** once the runtime is available.
3. In the game interface, choose your own compatible GTA III PC installation folder, and start the engine when the asset check passes.

Chrome must support WebAssembly and WebGL 2. Imported game data and saves stay in browser storage. The site's visitors do not install Python, Linux, CMake or Emscripten.

## For the website owner only

The supplied `GTA3-WASM-main.zip` contains source and browser scripts, but no compiled runtime. No license granting redistribution has been established for the entire port; obtain permission before publishing any of its code/runtime. Owning a copy of the game does not grant permission to redistribute it.

Once you have authority to host a compatible runtime, the static game page expects the following paths:

```
games/gta3/runtime/
  web/
    index.html
    styles.css
    asset-manifest.json
    vfs.js
    saves.js
    input.js
    perf.js
    boot.js
    launcher.js
    build/
      re3_wasm.js
      re3_wasm.wasm
  docs/
    GAME_ASSETS.md
```

Keep the complete licensed frontend and the matching generated JS/WASM together, preserving upstream credits and applicable license notices. The supplied port has no pthread or SharedArrayBuffer requirement, according to its build configuration. Serve WebAssembly as `application/wasm`, JS as a JavaScript MIME type, JSON as `application/json` and HTML as `text/html`. Use HTTPS for public hosting. Do not redirect missing runtime assets to the home page.

### Building once (optional owner workflow)

On a build computer, install Python 3.9+, CMake, Ninja (recommended), and Emscripten SDK. Activate the SDK, then run from the repository root:

```sh
python games/gta3/setup.py "path/to/GTA3-WASM-main.zip"
```

The script builds the runtime locally under the ignored `games/gta3/runtime/` directory without copying any original game data into it. You may preview locally with `python serve.py`; visitors do not run that command.

If you have the applicable redistribution rights, deploy the launcher and the authorized browser runtime together to a static host, at the paths above. Use the export helper to make a deployable folder containing only the launcher and the expected runtime files:

```sh
python games/gta3/export_site.py --permission-to-publish-runtime site-output
```

The helper keeps original game installation files, zipped sources and private build directories out of the export. Upload the **contents** of the output folder to your web host after reviewing the port's credits/license requirements.

## Current status

The static launcher integration is complete, but the game cannot actually launch until the authorized compiled runtime is hosted. Gameplay on Chromebook also depends on device performance and compatible game data.
