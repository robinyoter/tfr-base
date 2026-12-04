# Data build scripts (TFR Atlas)

- `build_un.py OUT` — reads UN WPP 2024 from https://github.com/PPgp/wpp2024 (`data/*.rda`, via `pyreadr`) and writes `atlas/data/summary.json` and `atlas/data/loc/<code>.json`. Then add ISO3 codes from https://github.com/lukes/ISO-3166-Countries-with-Regional-Codes.
- `build_eurostat.py SRC GEO OUT` — Eurostat `demo_r_find3` (TFR by NUTS 3, JSON-stat) + GISCO boundaries from https://github.com/eurostat/Nuts2json (2021, 10M) → `atlas/data/sub/<ISO3>.json`.
- `build_dhs.py OUT SKIP` — DHS Program API subnational TFR (`FE_FRTR_W_TFR`) matched by name to geoBoundaries ADM1 (gbOpen) polygons. Countries where fewer than 60% of ADM1 regions match are skipped.

Raw downloads are on the `data-src` branch. Topology is simplified with mapshaper.
