#!/usr/bin/env python3
"""Build the same site pages at /plus while keeping their assets at the site root."""

from __future__ import annotations

import re
import sys
from pathlib import Path


HTML_FILES = ("index.html", "index-ru.html", "index-en.html", "index-az.html")
ABSOLUTE_SCHEME = re.compile(r"^[a-z][a-z0-9+.-]*:", re.IGNORECASE)


def root_relative(match: re.Match[str]) -> str:
    attribute, value = match.group(1), match.group(2)
    if not value or value.startswith(("/", "#", "?")) or ABSOLUTE_SCHEME.match(value):
        return match.group(0)
    if value.startswith("../"):
        raise ValueError(f"Unexpected parent-relative URL in {attribute}: {value}")
    while value.startswith("./"):
        value = value[2:]
    return f'{attribute}="/{value}"'


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("usage: prepare-plus-route.py SOURCE_ROOT PLUS_DESTINATION")

    source_root, destination = Path(sys.argv[1]), Path(sys.argv[2])
    destination.mkdir(parents=True, exist_ok=True)
    for name in HTML_FILES:
        source = (source_root / name).read_text(encoding="utf-8")
        expanded_route = re.sub(r'\b(src|href)="([^"]*)"', root_relative, source)
        target = destination / name
        target.write_text(expanded_route, encoding="utf-8")
        if not target.is_file() or not target.stat().st_size:
            raise RuntimeError(f"Expanded route page was not created: {target}")


if __name__ == "__main__":
    main()
