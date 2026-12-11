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


def api(method, path, payload=None):
    """GitHub REST API through the GitHub CLI (REST only, so it works anywhere gh does)."""
    args = ["gh", "api", "-X", method, path]
    if payload is not None:
        args += ["--input", "-"]
    out = subprocess.run(args, input=json.dumps(payload) if payload is not None else None,
                         capture_output=True, text=True)
    if out.returncode != 0 and not (method == "POST" and path.endswith("/labels") and "already_exists" in out.stdout):
        raise SystemExit(f"gh api {method} {path} failed: {out.stdout or out.stderr}")
    return json.loads(out.stdout or "null")


def main():
    create = "--create" in sys.argv
    items = list(sections())
    existing = set()
    if create:
        for label, color in (("year-one", "1d76db"), ("phase-0", "5319e7"), ("phase-1", "0e8a16"), ("phase-2", "fbca04"), ("phase-3", "d93f0b")):
            api("POST", f"repos/{REPO}/labels", {"name": label, "color": color})
        page = 1
        while True:
            batch = api("GET", f"repos/{REPO}/issues?state=all&per_page=100&page={page}")
            existing |= {i["title"] for i in batch}
            if len(batch) < 100:
                break
            page += 1
    for s in items:
        title = f"{s['n']}. {s['title']}"
        body = "\n".join(s["body"]).strip() + f"\n\nFrom the Year One design: `docs/design-year-one.md`, section {s['n']}."
        labels = ["year-one", f"phase-{s['phase']}"]
        if not create:
            print(f"[{','.join(labels)}] {title}")
            continue
        if title in existing:
            print(f"skip (exists): {title}")
            continue
        issue = api("POST", f"repos/{REPO}/issues", {"title": title, "body": body, "labels": labels})
        print(f"created #{issue['number']}: {title}")
    print(f"{len(items)} sections")


if __name__ == "__main__":
    main()
