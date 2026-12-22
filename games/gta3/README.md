# GTA III — local setup

This folder connects the launcher to the GTA3-WASM project supplied by Iain. Its source ZIP is not a finished WebAssembly build. The original PC game's data and the upstream engine/source are not redistributed by this repository. Keep your copy on your computer.

## 1. Prerequisites

- Your original `GTA3-WASM-main.zip` archive.
- A legally obtained GTA III PC installation compatible with the supplied engine.
- Python 3.9+, CMake and Ninja (recommended).
- Emscripten SDK installed and activated in your terminal so `emcc` and `emcmake` are available. See the SDK's official installation instructions: https://emscripten.org/docs/getting_started/downloads.html
- A current WebGL2/WebAssembly-capable browser such as Edge or Chrome.

On Windows use the Emscripten SDK environment (run its `emsdk_env.bat` in Command Prompt). Then return to the launcher directory in that same terminal.

## 2. Build the engine

From the launcher repository root, run:

```sh
python games/gta3/setup.py "C:\path\to\GTA3-WASM-main.zip"
```

Replace the example path with the actual ZIP location. The setup script extracts the needed upstream build tree into a local, ignored folder and builds the existing `re3_wasm` target with Emscripten/CMake. The resulting JavaScript glue, WASM and upstream browser frontend are copied to the ignored `games/gta3/runtime/` folder. It never bundles your GTA III installation. The archive's authors and upstream project credits remain in the local runtime's original README.

If you only want to validate and extract the source, add `--extract-only`.

## 3. Launch

```sh
python serve.py
```

Open http://127.0.0.1:8080/ and select the GTA III tile. The game's setup page checks for the installed runtime before displaying the Play button.

When the upstream game interface loads, select **Choose GTA III folder** and choose the original installation directory. Once the port reports your required assets are present, select **Start engine**. Your original assets are read locally by the browser. No game files need to be stored in or uploaded to this public repository.

## Troubleshooting

- **Runtime not available:** Build the WASM target first and restart the local server; you can use Check again on the game setup page.
- **Missing emcmake / emcc / cmake:** Activate the SDK and ensure CMake is available on PATH.
- **Missing game assets:** Select the complete original GTA III installation, not the source ZIP.
- **Browser storage permission or storage quota:** The supplied port uses browser-local storage; allow sufficient disk space and try a normal, non-private browser window.
- **Build errors:** Read the terminal output and the upstream manual in the extracted source tree. The port's toolchain may require a compatible Emscripten version.

The launcher uses a loopback-only HTTP server that serves WebAssembly with the correct MIME type. Do not upload the local source, runtime, or original GTA III files to a public repository unless you have permission to redistribute them.

**Validation status:** the source archive layout and launcher integration are checked; a full Emscripten build and gameplay still require the SDK and original game data on your computer.
