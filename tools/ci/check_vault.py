#!/usr/bin/env python3
"""Vault CI: frontmatter, links, structure, mermaid captions.

Usage:
    python3 tools/ci/check_vault.py [vault-subdir]

Exit code 0 — no errors; 1 — errors found. Warnings do not fail the build.
"""
from __future__ import annotations

import datetime as dt
import os
import re
import sys

try:
    import yaml
except ImportError:  # pragma: no cover
    print("PyYAML is required: pip install pyyaml", file=sys.stderr)
    sys.exit(2)

DEFAULT_ROOT = os.path.join("Frontend", "05 Frameworks", "Vue")
ALLOWED = {
    "type": {"note", "hub", "internal", "meta", "moc", "decision", "practice"},
    "level": {"basic", "middle", "senior", "internals", "meta"},
    "status": {"stable", "experimental", "legacy", "meta"},
}
REQUIRED = ("type", "tags", "level", "status", "verified", "vue_version")
FENCE = re.compile(r"```.*?```", re.S)
INLINE = re.compile(r"`[^`\n]*`")
LINK = re.compile(r"\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]")
MERMAID = re.compile(r"```mermaid[ \t]*\r?\n(.*?)```", re.S)
ASSET_EXT = (".png", ".jpg", ".jpeg", ".svg", ".pdf", ".webp", ".gif", ".excalidraw")


def main() -> int:
    root = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_ROOT
    if not os.path.isdir(root):
        print(f"vault not found: {root}", file=sys.stderr)
        return 2

    files, names, assets = [], set(), set()
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in {".output", ".git", ".obsidian", "node_modules"}]
        for fn in filenames:
            assets.add(fn)
            if fn.endswith(".md"):
                p = os.path.join(dirpath, fn)
                files.append(p)
                names.add(os.path.splitext(fn)[0])

    # aliases declared in frontmatter are valid link targets in Obsidian
    aliases: set[str] = set()
    for p in files:
        head = open(p, encoding="utf-8", errors="replace").read(1200)
        if not head.startswith("---\n"):
            continue
        end = head.find("\n---", 4)
        if end == -1:
            continue
        try:
            meta = yaml.safe_load(head[4:end])
        except Exception:  # noqa: BLE001
            continue
        if isinstance(meta, dict):
            for alias in meta.get("aliases") or []:
                aliases.add(str(alias))

    taxonomy = set()
    tax_path = os.path.join(root, "_meta", "TAXONOMY.md")
    if os.path.exists(tax_path):
        taxonomy = set(re.findall(r"^\|\s*`(vue/[^`]+)`\s*\|", open(tax_path, encoding="utf-8").read(), re.M))

    # links may point to notes in the parent folder (e.g. [[Frameworks]])
    parent = os.path.dirname(os.path.abspath(root))
    if os.path.isdir(parent):
        for fn in os.listdir(parent):
            if fn.endswith(".md"):
                names.add(os.path.splitext(fn)[0])

    errors: list[str] = []
    warnings: list[str] = []
    checked = 0

    for p in sorted(files):
        rel = os.path.relpath(p, root)
        text = open(p, encoding="utf-8", errors="replace").read()
        checked += 1

        if not text.strip():
            errors.append(f"{rel}: empty file")
            continue

        if not text.startswith("---\n"):
            errors.append(f"{rel}: no YAML frontmatter")
            body = text
        else:
            end = text.find("\n---", 4)
            if end == -1:
                errors.append(f"{rel}: frontmatter is not closed")
                body = text
            else:
                raw = text[4:end]
                body = text[end + 4 :].lstrip("\n")
                try:
                    meta = yaml.safe_load(raw)
                except Exception as exc:  # noqa: BLE001
                    errors.append(f"{rel}: invalid YAML: {exc}")
                    meta = None
                if isinstance(meta, dict):
                    for key in REQUIRED:
                        if key not in meta:
                            errors.append(f"{rel}: missing frontmatter field '{key}'")
                    for key, allowed in ALLOWED.items():
                        if meta.get(key) is not None and meta[key] not in allowed:
                            errors.append(f"{rel}: {key}='{meta[key]}' is not one of {sorted(allowed)}")
                    tags = meta.get("tags")
                    if not isinstance(tags, list) or not tags:
                        errors.append(f"{rel}: tags must be a non-empty list")
                    else:
                        for tag in tags:
                            if not str(tag).startswith("vue/"):
                                errors.append(f"{rel}: tag '{tag}' must start with 'vue/'")
                            elif taxonomy and tag not in taxonomy:
                                warnings.append(f"{rel}: tag '{tag}' is not listed in TAXONOMY.md")
                    verified = meta.get("verified")
                    if isinstance(verified, dt.date):
                        pass
                    elif isinstance(verified, str):
                        try:
                            dt.date.fromisoformat(verified)
                        except ValueError:
                            errors.append(f"{rel}: verified='{verified}' is not YYYY-MM-DD")
                    else:
                        errors.append(f"{rel}: verified must be a date")
                    canonical = meta.get("canonical")
                    if canonical:
                        m = LINK.fullmatch(str(canonical))
                        if not m:
                            errors.append(f"{rel}: canonical must be a wikilink, got '{canonical}'")
                        elif m.group(1).split("/")[-1] not in names:
                            errors.append(f"{rel}: canonical target [[{m.group(1)}]] not found")

        h1 = [ln for ln in FENCE.sub("", body).splitlines() if ln.startswith("# ")]
        if not h1:
            errors.append(f"{rel}: no H1 heading")
        elif len(h1) > 1:
            errors.append(f"{rel}: more than one H1 heading")

        if body.count("```") % 2 != 0:
            errors.append(f"{rel}: unbalanced code fences")

        clean = INLINE.sub("", FENCE.sub("", body))
        for m in LINK.finditer(clean):
            target = m.group(1).strip()
            if target.startswith("http") or target.lower().endswith(ASSET_EXT):
                continue
            base = target.split("/")[-1]
            if base not in names and base not in assets and base not in aliases and f"{base}.md" not in assets:
                errors.append(f"{rel}: broken wikilink [[{target}]]")

        for m in MERMAID.finditer(body):
            start = m.start()
            before = body[max(0, start - 400) : start]
            if "Схема" not in before and "Визуализация" not in before:
                warnings.append(f"{rel}: mermaid block has no 'Схема:' caption above")

        if "TODO" in body or "TBD" in body:
            warnings.append(f"{rel}: contains TODO/TBD")

    print(f"checked: {checked} files")
    print(f"errors: {len(errors)} | warnings: {len(warnings)}")
    for e in errors[:80]:
        print("  ERROR  ", e)
    for w in warnings[:40]:
        print("  WARN   ", w)
    if len(errors) > 80:
        print(f"  ... and {len(errors) - 80} more errors")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
