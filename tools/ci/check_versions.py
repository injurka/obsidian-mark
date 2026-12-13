#!/usr/bin/env python3
"""Compare versions.json with npm registry and report drift.

Usage:
    python3 tools/ci/check_versions.py            # human table, exit 1 on drift
    python3 tools/ci/check_versions.py --update   # rewrite versions.json
    python3 tools/ci/check_versions.py --format markdown
"""
from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import json
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
VERSIONS = os.path.join(HERE, "versions.json")


def latest(package: str) -> tuple[str, str]:
    url = "https://registry.npmjs.org/" + package.replace("/", "%2F")
    req = urllib.request.Request(url, headers={"Accept": "application/vnd.npm.install-v1+json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.load(resp)
        version = data.get("dist-tags", {}).get("latest", "?")
        return package, version
    except Exception as exc:  # noqa: BLE001
        return package, f"ERROR: {exc}"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--update", action="store_true")
    parser.add_argument("--format", choices=["text", "markdown"], default="text")
    args = parser.parse_args()

    data = json.load(open(VERSIONS, encoding="utf-8"))
    packages = data["packages"]

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        current = dict(pool.map(latest, packages))

    drift = []
    for pkg, pinned in packages.items():
        actual = current[pkg]
        if actual != pinned:
            drift.append((pkg, pinned, actual))

    if args.update:
        data["packages"] = {pkg: current[pkg] for pkg in packages}
        data["checked_at"] = dt.date.today().isoformat()
        json.dump(data, open(VERSIONS, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
        open(VERSIONS, "a", encoding="utf-8").write("\n")
        print(f"updated {len(packages)} packages; drift before update: {len(drift)}")
        for pkg, pinned, actual in drift:
            print(f"  {pkg}: {pinned} -> {actual}")
        return 0

    if args.format == "markdown":
        print("| Пакет | В базе | В npm |")
        print("|---|---|---|")
        for pkg, pinned, actual in drift:
            print(f"| `{pkg}` | {pinned} | {actual} |")
        if not drift:
            print("| — | — | — |")
    else:
        print(f"checked_at: {data.get('checked_at')} | packages: {len(packages)} | drift: {len(drift)}")
        for pkg, pinned, actual in drift:
            print(f"  DRIFT  {pkg}: vault={pinned} npm={actual}")

    return 1 if drift else 0


if __name__ == "__main__":
    sys.exit(main())
