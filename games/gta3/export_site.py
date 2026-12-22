"""Export a static launcher site with a runtime you have permission to redistribute."""
from __future__ import annotations

import argparse
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[2]
GAME = ROOT / "games" / "gta3"
LAUNCHER_FILES = (
    "index.html", ".nojekyll", "games/launcher.css", "games/launcher.js",
    "games/gta3/index.html", "games/gta3/setup-status.js", "games/gta3/cover.png",
)
RUNTIME_FILES = (
    "web/index.html", "web/styles.css", "web/asset-manifest.json",
    "web/vfs.js", "web/saves.js", "web/input.js", "web/perf.js",
    "web/boot.js", "web/launcher.js",
    "web/rendertest.html", "web/rendertest-launcher.js",
    "web/audiotest.html", "web/audiotest-launcher.js",
    "web/build/re3_wasm.js", "web/build/re3_wasm.wasm",
    "docs/GAME_ASSETS.md", "UPSTREAM-README.md",
)


def export(destination: Path) -> None:
    destination = destination.resolve()
    if destination.exists():
        raise ValueError("Destination already exists. Choose a new folder.")
    if destination.is_relative_to(GAME):
        raise ValueError("Choose a destination outside games/gta3.")
    files = [(ROOT / name, name) for name in LAUNCHER_FILES]
    files.extend((GAME / "runtime" / name, "games/gta3/runtime/" + name)
                 for name in RUNTIME_FILES)
    for source, _ in files:
        if source.is_symlink() or not source.is_file():
            raise ValueError(f"Missing or invalid required file: {source}")
    wasm = GAME / "runtime/web/build/re3_wasm.wasm"
    with wasm.open("rb") as stream:
        if stream.read(8) != b"\x00asm\x01\x00\x00\x00":
            raise ValueError("The runtime is not a valid WebAssembly 1.0 file.")
    destination.mkdir(parents=True)
    try:
        for source, name in files:
            target = destination / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, target)
    except OSError:
        shutil.rmtree(destination)
        raise
    print(f"Static site exported to {destination}")
    print("Review and include applicable third-party license notices before publishing.")
    print("Original game files are not in the export.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--permission-to-publish-runtime", action="store_true",
                        help="Confirm you have permission to redistribute the runtime.")
    args = parser.parse_args()
    if not args.permission_to_publish_runtime:
        parser.error("Confirm you have permission to redistribute the runtime before exporting.")
    try:
        export(args.destination)
    except (ValueError, OSError) as exc:
        parser.exit(1, f"Export failed: {exc}\n")
