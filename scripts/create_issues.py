#!/usr/bin/env python3
"""Turn docs/design-year-one.md into GitHub issues, one per numbered section.

Usage (needs the GitHub CLI, signed in):
    python3 scripts/create_issues.py            # dry run: prints what it would create
    python3 scripts/create_issues.py --create   # creates the issues

Each issue gets a phase label (phase-1, phase-2, phase-3) and the label year-one.
Running it twice would create duplicates, so it skips titles that already exist.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

REPO = "VanderpoolTeacher/the-living-pond"
DOC = Path(__file__).resolve().parent.parent / "docs" / "design-year-one.md"


def sections():
    phase = None
    current = None
    for line in DOC.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^## Phase (\d)", line)
        if m:
            phase = m.group(1)
            continue
        m = re.match(r"^### (\d+)\. (.+)$", line)
        if m:
            if current:
                yield current
            current = {"n": int(m.group(1)), "title": m.group(2).strip(), "phase": phase, "body": []}
            continue
        if current and (line.startswith("## ") or line.strip() == "---"):
            yield current
            current = None
            continue
        if current:
            current["body"].append(line)
    if current:
        yield current


def gh(*args):
    return subprocess.run(["gh", *args], check=True, capture_output=True, text=True).stdout


def main():
    create = "--create" in sys.argv
    items = list(sections())
    existing = set()
    if create:
        for label, color in (("year-one", "1d76db"), ("phase-1", "0e8a16"), ("phase-2", "fbca04"), ("phase-3", "d93f0b")):
            subprocess.run(["gh", "label", "create", label, "--repo", REPO, "--color", color, "--force"], capture_output=True)
        existing = {i["title"] for i in json.loads(gh("issue", "list", "--repo", REPO, "--state", "all", "--limit", "500", "--json", "title"))}
    for s in items:
        title = f"{s['n']}. {s['title']}"
        body = "\n".join(s["body"]).strip() + f"\n\nFrom the Year One design: `docs/design-year-one.md`, section {s['n']}."
        labels = f"year-one,phase-{s['phase']}"
        if not create:
            print(f"[{labels}] {title}")
            continue
        if title in existing:
            print(f"skip (exists): {title}")
            continue
        url = gh("issue", "create", "--repo", REPO, "--title", title, "--body", body, "--label", labels).strip()
        print(f"created: {title} -> {url}")
    print(f"{len(items)} sections")


if __name__ == "__main__":
    main()
