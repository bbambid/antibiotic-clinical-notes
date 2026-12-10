# UI refresh preview (2026-12-10)

The UI layer in `ui-refresh.js` and `ui-refresh.css` rearranges the existing rendered article DOM. It does not rewrite `content/overrides.json` or the clinical image catalog. The bottom navigation is a presentation layer over the existing tabs and editing workflow.

## Sanford reference data

`data/sanford-spectrum.json` was generated from the current audit master `Sanford_抗菌活性スペクトラム_監査用マスター.xlsx`. The source workbook remains the source of truth but is intentionally kept outside the public preview branch. The JSON is generated for browser display and must not be edited manually. To rebuild, provide your local copy of the master:

```sh
python scripts/build_sanford_spectrum.py --source /path/to/Sanford_抗菌活性スペクトラム_監査用マスター.xlsx
```

The profile-to-row map is an explicit allowlist in the build script. Drugs absent from the allowlist or absent from the workbook are displayed as `未登録`. The exporter preserves the source symbols and organism order. The legend labels are explanatory UI text; no cell value is inferred.

The spectrum is antibacterial activity reference data only. It does not indicate Japanese approved indications or guideline recommendations.

## Preview validation

Run `python scripts/check-integrity.py` and `node --check ui-refresh.js`. The workbook exporter requires `openpyxl`. The web version and service worker cache versions are both set to `210` for this branch.

## Scope and status

This is a local, non-production preview branch. No clinical profile text, disease text, source URL, image ID, or clinical image mapping was edited. Safari/browser interaction screenshots have not been generated for this preview.
