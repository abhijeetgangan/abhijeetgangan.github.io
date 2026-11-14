#!/usr/bin/env -S uv run
# /// script
# requires-python = ">=3.10"
# dependencies = ["markdown", "jinja2", "pyyaml", "tomli"]
# ///
"""Site builder: uv run build.py build | serve | clean"""
import argparse
import datetime as dt
import functools
import shutil
import sys
import threading
import time
import traceback
from dataclasses import dataclass
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jinja2
import markdown
import tomli
import yaml

ROOT = Path(__file__).resolve().parent
PAGES, TEMPLATES, STATIC, SITE_TOML, OUT = ROOT / "content/pages", ROOT / "templates", ROOT / "static", ROOT / "site.toml", ROOT / "_site"
EXTENSIONS = ["tables", "footnotes", "fenced_code", "attr_list", "def_list", "abbr", "md_in_html", "sane_lists", "toc"]
EXTENSION_CONFIGS = {"toc": {"permalink": True, "permalink_title": "Link to this section"}}


@dataclass
class Page:
    kind: str  # home, page or 404
    path: str  # e.g. /research/
    title: str
    summary: str = ""
    html: str = ""
    description: str = ""  # <meta> description, if not the summary
    css: str = ""  # a stylesheet of its own, in static/css


def load_page(path: Path) -> Page:
    meta, body = {}, path.read_text(encoding="utf-8")
    if body.startswith("---\n"):
        front, _, body = body[4:].partition("\n---\n")
        meta = yaml.safe_load(front) or {}
    home = path.stem == "index"
    return Page("home" if home else "page", "/" if home else f"/{path.stem}/",
                meta.get("title") or path.stem.replace("-", " ").title(), meta.get("summary", ""),
                markdown.markdown(body, extensions=EXTENSIONS, extension_configs=EXTENSION_CONFIGS, output_format="html"),
                meta.get("description", ""), meta.get("css", ""))


def build(base_url: str = "", serve: bool = False) -> None:
    site = tomli.loads(SITE_TOML.read_text(encoding="utf-8"))
    site["base_url"] = (base_url or site.get("base_url", "")).rstrip("/")
    pages = [load_page(path) for path in sorted(PAGES.glob("*.md")) if not path.name.startswith("_")]
    if not any(page.kind == "home" for page in pages):
        raise FileNotFoundError(f"{PAGES / 'index.md'} is missing")
    env = jinja2.Environment(loader=jinja2.FileSystemLoader(TEMPLATES), autoescape=True)
    context = {"site": site, "serve": serve, "build_id": time.time_ns(), "year": dt.date.today().year}
    rendered = {page.path: env.get_template(f"{page.kind}.html").render(page=page, **context)
                for page in [*pages, Page("404", "/404.html", "Page not found")]}

    shutil.rmtree(OUT, ignore_errors=True)  # only after every page rendered
    shutil.copytree(STATIC, OUT)
    for url, html in rendered.items():
        target = OUT / url.strip("/") / "index.html" if url.endswith("/") else OUT / url.lstrip("/")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(html, encoding="utf-8")
    base = site["base_url"] or "http://localhost:8000"
    urls = "".join(f"  <url><loc>{base}{url}</loc></url>\n" for url in sorted(page.path for page in pages))
    (OUT / "sitemap.xml").write_text('<?xml version="1.0" encoding="utf-8"?>\n'
                                     f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n', encoding="utf-8")
    (OUT / ".nojekyll").write_text("")  # for GitHub Pages
    print(f"[build] {len(pages)} pages -> {OUT}")


def serve(port: int) -> None:
    class Handler(SimpleHTTPRequestHandler):
        def end_headers(self) -> None:
            self.send_header("Cache-Control", "no-store")
            super().end_headers()

        def log_message(self, format: str, *args: object) -> None:  # quiet
            pass

    def rebuild() -> None:
        try:
            build(serve=True)
        except Exception:  # noqa: BLE001 - keep serving the last build
            traceback.print_exc()

    def sources() -> dict[Path, float]:
        try:
            return {p: p.stat().st_mtime for d in (PAGES, TEMPLATES, STATIC) for p in d.rglob("*")} | {SITE_TOML: SITE_TOML.stat().st_mtime}
        except FileNotFoundError:  # a file vanished mid-scan
            return {}

    server = ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=str(OUT)))
    rebuild()
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print(f"[serve] http://127.0.0.1:{port}/ (Ctrl-C to stop)")
    seen = sources()
    try:
        while True:
            time.sleep(0.5)
            if (now := sources()) != seen:
                seen = now
                rebuild()
    except KeyboardInterrupt:
        server.shutdown()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("build", help="write _site/").add_argument("--base-url", default="", help="the site's address, for the sitemap")
    commands.add_parser("serve", help="build, serve on localhost and rebuild on every edit").add_argument("--port", type=int, default=8000)
    commands.add_parser("clean", help="delete _site/")
    args = parser.parse_args()
    try:
        if args.command == "build":
            build(args.base_url)
        elif args.command == "serve":
            serve(args.port)
        else:
            shutil.rmtree(OUT, ignore_errors=True)
    except OSError as exc:
        sys.exit(f"error: {exc}")


if __name__ == "__main__":
    main()
