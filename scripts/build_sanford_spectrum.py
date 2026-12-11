#!/usr/bin/env python3
"""Generate the web-readable Sanford table directly from the archived audit workbook."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SOURCE = ROOT / "reference-data" / "Sanford_抗菌活性スペクトラム_監査用マスター.xlsx"
OUTPUT = ROOT / "data" / "sanford-spectrum.json"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE,
                    help="local path to the Library master workbook (kept out of the public preview branch)")
args = parser.parse_args()
SOURCE = args.source.expanduser().resolve()
if not SOURCE.is_file():
    raise SystemExit(f"Master workbook not found: {SOURCE}. Supply --source /path/to/Sanford_master.xlsx")

# Exact profile-to-row matches only. Unlisted profiles remain explicitly unregistered.
PROFILE_ROWS = {
    "シプロキサン": "CPFX", "オラセフ": "CXM-AX", "ミノサイクリン": "MINO",
    "ビブラマイシン": "DOXY", "エリスロシン": "EM", "ルリッド": "RXM",
    "ダラシン": "CLDM", "ジスロマック": "AZM", "ケフレックス": "CEX",
    "オーグメンチン": "AMPC/CVA", "フロモックス": "CFPN-PI",
    "メイアクト": "CDTR-PI", "バナン": "CPDX-PR", "クラリス": "CAM",
    "クラビット": "LVFX", "セフゾン": "CFDN", "ケフラール": "CCL",
    "バクタ": "ST", "ホスミシン": "FOM（経口）", "セファゾリン（注射）": "CEZ", "セフスパン": "CFIX",
    "セファゾリン": "CEZ", "セフトリアキソン（注射）": "CTRX",
    "アベロックス": "MFLX", "アモキシシリン（サワシリン）": "AMPC",
    "エタンブトール": "EB", "フラジール": "MNZ",
    "リネゾリド": "LZD",
    "バンコマイシン（経口）": "VCM", "バンコマイシン（注射）": "VCM",
}

wb = load_workbook(SOURCE, read_only=False, data_only=True)
ws = wb["スペクトルマスター"]
groups: list[dict] = []
for col in range(3, ws.max_column + 1):
    value = ws.cell(4, col).value
    if value:
        groups.append({"start": col, "name": str(value)})

organisms = []
for col in range(3, ws.max_column + 1):
    group = next((g["name"] for i, g in enumerate(groups)
                  if g["start"] <= col < (groups[i + 1]["start"] if i + 1 < len(groups) else ws.max_column + 1)), "未分類")
    organisms.append({"id": f"c{col}", "name": str(ws.cell(5, col).value), "group": group})

rows = {}
for row in range(6, ws.max_row + 1):
    name = str(ws.cell(row, 2).value)
    rows[name] = [ws.cell(row, col).value for col in range(3, ws.max_column + 1)]

profiles = {profile: code for profile, code in PROFILE_ROWS.items() if code in rows}
data = {
    "source": "Sanford 抗菌活性スペクトラム マスター（監査用マスター workbook の値を直接転記）",
    "sourceFile": SOURCE.name,
    "legend": {"++": "活性あり（強）", "+": "活性あり", "±": "活性が不確実／臨床的意義に注意", "0": "活性なし"},
    "note": "凡例の記述は表示用。各セルの評価記号は原本の値をそのまま保持。国内承認適応・ガイドライン推奨とは別の情報。",
    "profiles": profiles,
    "organisms": organisms,
    "rows": rows,
}
OUTPUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"Wrote {OUTPUT.relative_to(ROOT)}: {len(rows)} drug rows x {len(organisms)} organisms; {len(profiles)} exact profile mappings")
