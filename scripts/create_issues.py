#!/usr/bin/env python3
"""Turn a design document into GitHub issues, one per numbered section.

Usage (needs the GitHub CLI, signed in):
    python3 scripts/create_issues.py                 # Year One, dry run: prints what it would create
    python3 scripts/create_issues.py city            # the city (docs/design-city.md), dry run
    python3 scripts/create_issues.py city --create   # creates the issues

Each issue gets a phase label (phase-1, phase-2, ...) and the label of its document (year-one or city).
Running it twice would create duplicates, so it skips titles that already exist.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

REPO = "VanderpoolTeacher/the-living-pond"
DOCS = Path(__file__).resolve().parent.parent / "docs"
DESIGNS = {   # name on the command line, which is also the label: file, what to call it, phase labels and their colors
    "year-one": ("design-year-one.md", "Year One", {"phase-0": "5319e7", "phase-1": "0e8a16", "phase-2": "fbca04", "phase-3": "d93f0b"}),
    "city": ("design-city.md", "City", {"phase-4": "0052cc", "phase-5": "c5def5", "phase-6": "8c52ff", "phase-7": "f9a8d4"}),
}
COLORS = {"year-one": "1d76db", "city": "006b75"}


def sections(doc):
    phase = None
    current = None
    for line in doc.read_text(encoding="utf-8").splitlines():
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
    design = next((a for a in sys.argv[1:] if not a.startswith("-")), "year-one")
    if design not in DESIGNS:
        raise SystemExit("Which design? One of: " + ", ".join(DESIGNS))
    filename, name, phases = DESIGNS[design]
    items = list(sections(DOCS / filename))
    existing = set()
    if create:
        for label, color in [(design, COLORS[design])] + list(phases.items()):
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
        body = "\n".join(s["body"]).strip() + f"\n\nFrom the {name} design: `docs/{filename}`, section {s['n']}. Section and decision numbers in this issue are the ones in that document, not issue numbers."
        labels = [design, f"phase-{s['phase']}"]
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
