# Iain's Launcher

An original, lightweight game library with animated stars, live search and a clickable game tile.

## Run the launcher

Download or clone this repository, open a terminal in its root, and run:

```sh
python serve.py
```

Open **http://127.0.0.1:8080/**. Stop the local server with Ctrl+C.

## Games

- **GTA III** — local setup using your own GTA3-WASM source archive and legally obtained game installation. See [games/gta3/README.md](games/gta3/README.md). The public repository contains only original launcher and setup code, not the game engine, game data or original artwork.

The launcher itself works without external dependencies. GTA III requires the separate native-to-WebAssembly build and its game files. The tile's original skyline placeholder is not official game artwork.
