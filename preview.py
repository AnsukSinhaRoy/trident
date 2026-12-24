"""Serve the standalone Ceryn site locally and open it in a browser.

The preview sends the same response headers as vercel.json, so anything the
security policy blocks in production is blocked here too.
"""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
from threading import Timer
import webbrowser

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"


def header_rules() -> list[tuple[re.Pattern, list[tuple[str, str]]]]:
    config = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
    return [
        (re.compile(rule["source"]), [(h["key"], h["value"]) for h in rule["headers"]])
        for rule in config.get("headers", [])
    ]


class Handler(SimpleHTTPRequestHandler):
    rules = header_rules()
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript", ".js": "text/javascript"}

    def end_headers(self) -> None:
        path = self.path.split("?", 1)[0]
        headers = {"Cache-Control": "no-cache"}
        for source, values in self.rules:
            if source.fullmatch(path):
                headers.update(values)
        for key, value in headers.items():
            self.send_header(key, value)
        super().end_headers()

    def send_error(self, code, message=None, explain=None) -> None:
        if code != 404:
            super().send_error(code, message, explain)
            return
        page = (DIST / "404.html").read_bytes()
        self.send_response(404)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(page)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(page)


class Server(ThreadingHTTPServer):
    # A page asks for about thirty files at once. The default queue of five can turn some away.
    request_queue_size = 128


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--port", type=int, default=0, help="port to use (default: any free port)")
    parser.add_argument("--no-browser", action="store_true", help="do not open a browser window")
    options = parser.parse_args()

    handler = partial(Handler, directory=str(DIST))
    with Server(("127.0.0.1", options.port), handler) as server:
        address, port = server.server_address
        url = f"http://{address}:{port}/"
        print(f"Ceryn preview is open at {url}. Press Ctrl+C to stop.", flush=True)
        if not options.no_browser:
            Timer(0.4, webbrowser.open, args=(url,)).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nPreview stopped.", flush=True)


if __name__ == "__main__":
    main()
