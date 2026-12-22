"""Serve Iain's Launcher locally. No game data is uploaded or served from disk."""
from __future__ import annotations

import argparse
import functools
import http.server
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".wasm": "application/wasm"}

    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_head(self):
        parts = unquote(urlsplit(self.path).path).split("/")
        # Never expose the source archive, extracted engine source or installation folders.
        if any(part.startswith(".") or "\\" in part or part.lower() == "gamefiles" or part.lower().endswith(".zip") for part in parts):
            self.send_error(404)
            return None
        dest = Path(self.translate_path(self.path)).resolve()
        if not dest.is_relative_to(ROOT):
            self.send_error(404)
            return None
        if dest.is_dir() and not (dest / "index.html").is_file():
            self.send_error(404)
            return None
        return super().send_head()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()
    handler = functools.partial(Handler, directory=str(ROOT))
    with http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        print(f"Iain's Launcher: http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
