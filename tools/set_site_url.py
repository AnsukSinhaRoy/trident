"""Write the live address into the pages' link previews, then build the sitemap.

Link previews and search engines need absolute addresses, and a static site has
no way to know its own. Run this once, and again if the domain changes:

    python tools/set_site_url.py https://example.com
"""

import argparse
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit

DIST = Path(__file__).resolve().parent.parent / "dist"
PAGES = {
    "index.html": "",
    "performance.html": "performance.html",
    "research.html": "research.html",
    "execution.html": "execution.html",
    "about.html": "about.html",
}


def site_root(value: str) -> str:
    parts = urlsplit(value)
    if parts.scheme != "https" or not parts.netloc or parts.query or parts.fragment or parts.path.strip("/"):
        raise ValueError("Give the site's address on its own, such as https://example.com")
    return f"https://{parts.netloc}/"


def with_address(page: str, root: str, path: str) -> str:
    for pattern, value in (
        (r'(<link rel="canonical" href=")[^"]*', root + path),
        (r'(<meta property="og:url" content=")[^"]*', root + path),
        (r'(<meta property="og:image" content=")[^"]*', root + "social-card.png"),
    ):
        page, count = re.subn(pattern, lambda match: match.group(1) + value, page)
        if count != 1:
            raise ValueError(f"Expected one match for {pattern}, found {count}")
    return page


def sitemap(root: str) -> str:
    urls = "".join(f"  <url><loc>{root}{path}</loc></url>\n" for path in PAGES.values())
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + "</urlset>\n")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("address")
    try:
        root = site_root(parser.parse_args().address)
        pages = {name: with_address((DIST / name).read_text(encoding="utf-8"), root, path) for name, path in PAGES.items()}
    except ValueError as error:
        print(error, file=sys.stderr)
        return 1
    for name, page in pages.items():
        (DIST / name).write_text(page, encoding="utf-8", newline="\n")
    (DIST / "sitemap.xml").write_text(sitemap(root), encoding="utf-8", newline="\n")
    (DIST / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {root}sitemap.xml\n", encoding="utf-8", newline="\n")
    print(f"Updated {len(pages)} pages, sitemap.xml and robots.txt for {root}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
