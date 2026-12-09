#!/usr/bin/env python3
"""Validate the static data and version references used by the clinical-notes PWA."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
errors: list[str] = []


def fail(message: str) -> None:
    errors.append(message)


def read_text(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8")
    except Exception as exc:  # report a useful file-level failure
        fail(f"{path.relative_to(ROOT)}: cannot read UTF-8 text ({exc})")
        return ""


try:
    overrides = json.loads(read_text(ROOT / "content/overrides.json"))
except json.JSONDecodeError as exc:
    fail(f"content/overrides.json: invalid JSON ({exc})")
    overrides = {}

try:
    catalog = json.loads(read_text(ROOT / "data/clinical-images.json"))
except json.JSONDecodeError as exc:
    fail(f"data/clinical-images.json: invalid JSON ({exc})")
    catalog = {}

if not isinstance(overrides, dict) or not isinstance(overrides.get("drugs"), dict) or not isinstance(overrides.get("diseases"), dict):
    fail("content/overrides.json: expected top-level drugs and diseases objects")

items = catalog.get("items", []) if isinstance(catalog, dict) else []
if not isinstance(items, list):
    fail("data/clinical-images.json: expected an items array")
    items = []

image_ids: set[str] = set()
for item in items:
    if not isinstance(item, dict) or not isinstance(item.get("id"), str) or not isinstance(item.get("path"), str):
        fail("data/clinical-images.json: every item needs string id and path")
        continue
    image_id, relative_path = item["id"], item["path"]
    if image_id in image_ids:
        fail(f"data/clinical-images.json: duplicate image id {image_id}")
    image_ids.add(image_id)
    image_path = ROOT / relative_path
    if not image_path.is_file():
        fail(f"data/clinical-images.json: image file is missing: {relative_path}")

for relative_path in ("index.html", "content/overrides.json"):
    source = read_text(ROOT / relative_path)
    for match in re.finditer(r"\[\[image:([A-Za-z0-9_-]+)\]\]", source):
        image_id = match.group(1)
        if image_id not in image_ids:
            fail(f"{relative_path}: image reference has no catalog item: {image_id}")

index_text = read_text(ROOT / "index.html")
sw_text = read_text(ROOT / "sw.js")
app_match = re.search(r"OFFLINE PWA v(\d+)", index_text)
cache_match = re.search(r"antibiotic-note-v(\d+)-", sw_text)
registration_match = re.search(r"\./sw\.js\?v=(\d+)", index_text)
if not app_match:
    fail("index.html: OFFLINE PWA version marker is missing")
if not cache_match:
    fail("sw.js: versioned cache name is missing")
if not registration_match:
    fail("index.html: Service Worker registration version is missing")
if app_match and cache_match and app_match.group(1) != cache_match.group(1):
    fail(f"app version {app_match.group(1)} does not match cache version {cache_match.group(1)}")
if app_match and registration_match and app_match.group(1) != registration_match.group(1):
    fail(f"app version {app_match.group(1)} does not match Service Worker URL version {registration_match.group(1)}")

if errors:
    print("\n".join(f"ERROR: {message}" for message in errors), file=sys.stderr)
    sys.exit(1)

print(f"Integrity check passed: app v{app_match.group(1)}, {len(image_ids)} image assets, JSON and references valid.")
