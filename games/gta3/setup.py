"""Build the user's local GTA3-WASM source archive without publishing it."""
from __future__ import annotations

import argparse
import hashlib
import shutil
import stat
import subprocess
import sys
import tempfile
from pathlib import Path, PurePosixPath
from zipfile import BadZipFile, ZipFile

HERE = Path(__file__).resolve().parent
LOCAL = HERE / ".local"
RUNTIME = HERE / "runtime"
PREFIX = "GTA3-WASM-main"
SOURCE_DIRS = {"src", "vendor", "cmake", "web", "audiotest", "rendertest"}
SOURCE_FILES = {"CMakeLists.txt", "README.md", "manual.md", "docs/GAME_ASSETS.md"}
REQUIRED_SOURCE = ("CMakeLists.txt", "src/CMakeLists.txt", "vendor/librw/CMakeLists.txt", "web/index.html")
FRONTEND = (
    "index.html", "styles.css", "asset-manifest.json", "vfs.js", "saves.js",
    "input.js", "perf.js", "boot.js", "launcher.js",
    "rendertest.html", "rendertest-launcher.js", "audiotest.html", "audiotest-launcher.js",
)
BUILD_OUTPUTS = ("re3_wasm.js", "re3_wasm.wasm")


def extract_source(archive: Path) -> Path:
    # Cache by archive hash so different versions don't silently overwrite a source tree.
    digest = hashlib.sha256()
    with archive.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    LOCAL.mkdir(exist_ok=True)
    source = LOCAL / ("source-" + digest.hexdigest()[:16])
    if all((source / name).is_file() for name in REQUIRED_SOURCE):
        return source
    if source.exists():
        raise RuntimeError(f"Incomplete source directory: {source}. Rename it before retrying.")
    with tempfile.TemporaryDirectory(prefix="extract-", dir=LOCAL) as work:
        stage = Path(work) / "source"
        stage.mkdir()
        with ZipFile(archive) as bundle:
            seen: set[str] = set()
            for entry in bundle.infolist():
                # Only the supplied build tree is needed, not reports, installers or game data.
                path = PurePosixPath(entry.filename)
                parts = path.parts
                if not parts or parts[0] != PREFIX or entry.is_dir():
                    continue
                sub = parts[1:]
                if not sub or any(part in ("", ".", "..") or "\\" in part or ":" in part for part in sub):
                    raise ValueError(f"Unsafe archive entry: {entry.filename}")
                rel = PurePosixPath(*sub)
                if str(rel) not in SOURCE_FILES and sub[0] not in SOURCE_DIRS:
                    continue
                if sub[0] == "web" and len(sub) > 1 and sub[1] == "build":
                    continue  # no packaged game data or prebuilt binaries from the archive
                if stat.S_ISLNK(entry.external_attr >> 16):
                    raise ValueError(f"Unexpected symbolic link: {entry.filename}")
                folded = str(rel).casefold()
                if folded in seen:
                    raise ValueError(f"Duplicate archive filename: {entry.filename}")
                seen.add(folded)
                dest = stage.joinpath(*sub)
                dest.parent.mkdir(parents=True, exist_ok=True)
                with bundle.open(entry) as infile, dest.open("wb") as outfile:
                    shutil.copyfileobj(infile, outfile)
        missing = [name for name in REQUIRED_SOURCE if not (stage / name).is_file()]
        if missing:
            raise ValueError("Not the expected GTA3-WASM source archive. Missing: " + ", ".join(missing))
        stage.rename(source)
    return source


def tool(name: str) -> str:
    found = shutil.which(name)
    if found is None:
        raise RuntimeError(f"Missing {name}. Install CMake and activate the Emscripten SDK before building. See README.md.")
    return found


def run_build(source: Path, jobs: int) -> None:
    emcmake = tool("emcmake")
    cmake = tool("cmake")
    tool("emcc")
    build = source / "build-wasm"
    configure = [emcmake, cmake, "-S", str(source), "-B", str(build), "-DCMAKE_BUILD_TYPE=Release"]
    if not (build / "CMakeCache.txt").exists() and shutil.which("ninja"):
        configure += ["-G", "Ninja"]
    subprocess.run(configure, check=True, cwd=source)
    subprocess.run([cmake, "--build", str(build), "--target", "re3_wasm", "--parallel", str(jobs)],
                   check=True, cwd=source)


def copy_runtime(source: Path) -> None:
    web = source / "web"
    missing = [name for name in FRONTEND if not (web / name).is_file()]
    missing.extend("build/" + name for name in BUILD_OUTPUTS if not (web / "build" / name).is_file())
    if missing:
        raise RuntimeError("The build is incomplete: " + ", ".join(missing))
    with (web / "build" / "re3_wasm.wasm").open("rb") as wasm:
        if wasm.read(4) != b"\x00asm":
            raise ValueError("The generated WASM file does not have a valid WebAssembly header.")
    target = RUNTIME / "web"
    (target / "build").mkdir(parents=True, exist_ok=True)
    for name in FRONTEND:
        shutil.copy2(web / name, target / name)
    for name in BUILD_OUTPUTS:
        shutil.copy2(web / "build" / name, target / "build" / name)
    # The original frontend has a link to its documentation. Keep that local too.
    (RUNTIME / "docs").mkdir(exist_ok=True)
    shutil.copy2(source / "docs" / "GAME_ASSETS.md", RUNTIME / "docs" / "GAME_ASSETS.md")
    shutil.copy2(source / "README.md", RUNTIME / "UPSTREAM-README.md")
    print(f"Runtime ready at {target}")
    print("From the launcher root: python serve.py")
    print("Open http://127.0.0.1:8080/games/gta3/ and choose Play GTA III.")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="Path to your GTA3-WASM-main.zip")
    parser.add_argument("--jobs", type=int, default=4, help="Parallel build jobs (default: 4)")
    parser.add_argument("--extract-only", action="store_true", help="Validate and extract without running the build")
    args = parser.parse_args()
    if not 1 <= args.jobs <= 64:
        parser.error("--jobs must be between 1 and 64")
    try:
        source = extract_source(args.archive.expanduser().resolve(strict=True))
        print(f"Local source: {source}", flush=True)
        if args.extract_only:
            return 0
        run_build(source, args.jobs)
        copy_runtime(source)
        return 0
    except (OSError, ValueError, RuntimeError, BadZipFile, subprocess.CalledProcessError) as exc:
        print(f"Setup failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
