# TFR Atlas (tfr.theojaffee.net): feature audit, 2026-12-04

Tested in a browser at 1400×1000 and at a 375×812 phone size. This file only describes what the site does, so we can build our own version on open data. It contains none of its code.

## Layout
- **Year timeline** at the top: 1950 → 2100 with a "today" (2026) mark, a ▶ play button and a "Today" button. Years after 2026 are dashed and turn projections on. Keyboard works: ←/→ move one year, End jumps to 2100. On a mouse, a click past "today" snaps back to 2026 while projections are off.
- **Map / Table / About** tabs, a "Find a country…" search, and region buttons: World, Africa, Asia, Europe, Latin America, N. America, Oceania.
- The map is a choropleth of TFR: 0.5 … 2.1 … 6, a diverging scale from dark red through cream to green, with a ▼ marker for the selected place's value. It has full-screen and zoom buttons and two-finger pan.
- **Side panel** for the selected place: TFR (ⓘ shows its source), population, median age, share aged 65+. Below that is a population pyramid with:
  - an outline of another year: 2026 / UN medium / 2000 / 1975 / 1950 / none, or the parent country for a region;
  - 5-year or 1-year age groups;
  - people or %.
- **"<Place> TFR Projections"** section, Off/On. When on:
  - Fertility: Default (latest data, follows UN declines without the UN's assumed rebound), UN medium, or Custom (drag a handle on the chart to a target TFR by a chosen year).
  - Migration: None / Half / UN / Double.
  - Life expectancy: Keeps rising / Frozen at 2026.
  - Reset all.
  - Tiles: population in 2100 vs today and vs UN, peak population and its year, births per year in 2099, share aged 65+ and median age in 2100.
- **Charts** for every place: Generations (100 parents → children → grandchildren → great-grandchildren, as dot grids), population by age (under 15 / 15–64 / 65+, count or share), fertility rate (estimates + projection, replacement line at 2.1), births and deaths, median age, and old-age dependency.
- The URL keeps the state: `#loc=<UN code>&sub=<ISO region>&co=<county FIPS>&yr=&proj=1&mode=custom&tfr=&by=`.

## Sub-national drill-down (the key feature)
Clicking a country colours its regions; clicking a region gives that region its own full panel: pyramid, projections and charts. Region values are scaled to the country's UN path ("its level relative to India"). Years with no data use the nearest year with data, and the legend says so ("22 states, estimated from nearest data"). The About tab lists the source of every value, year by year, with links.

**USA goes three levels deep:** country → state → county, and each county has its own pyramid and projection.

There is sub-national data for **151 countries**. Examples:
| Country | Level | Units | Years |
|---|---|---|---|
| India | state | 22 | 1993–2024 (DHS, then SRS) |
| USA | state + county | 51 | 2018–2026 (NCHS, CDC WONDER) |
| Germany | district | 401 | 2014–2026 (Eurostat NUTS3, Destatis) |
| Russia | region | 85 | 2020–2024 (Rosstat) |
| Ukraine | oblast | 25 | 2007–2021 (Ukrstat; Crimea has no data) |
| China | province | 31 | 2020 only (census) |
| Nigeria | region | 37 | 1990–2024 (DHS) |
| Israel | district | 7 | 2005–2025 (CBS) |
| France | département | 101 | 2013–2026 |
| Italy | province | 107 | 2013–2026 |
| Turkey | province | 81 | 1993–2026 |
| Japan | prefecture | 47 | 2018–2026 |

Most of Africa and South Asia comes only from the **DHS Program API** (`FE_FRTR_W_TFR`, subnational breakdown). Europe comes from **Eurostat NUTS 3 fertility indicators** plus national statistics offices for 2025–26. Latin America comes from DHS plus national institutes (INEGI, IBGE/DATASUS, DANE, INE…). Some countries use MICS reports.

Country-level data is all **UN World Population Prospects 2024** (single-year pyramids, life tables, age-specific fertility, migration, variants: low/high/95%/constant fertility/zero migration).

## Where to get the same data openly
- UN WPP 2024: population.un.org/wpp (CSV downloads). We already use it in un.js.
- DHS API: api.dhsprogram.com (free; subnational TFR for about 90 countries).
- Eurostat: `demo_r_find3` (TFR by NUTS 3) plus GISCO NUTS boundaries.
- Boundaries: Natural Earth admin-1 (states/provinces) for everything else.
- USA: CDC WONDER natality + Census county boundaries.

## Problems found
1. Changing only the URL hash (back/forward, or a pasted link while the page is open) does not update the view. It needs a full reload.
2. On a phone, the colour legend is wider than the screen; the "6" label is cut off.
3. With projections off, a mouse click on the timeline past 2026 snaps back to 2026. Only dragging, the keyboard or ▶ goes into the future.
4. China has a single year of regional data (2020); all other years are scaled from it.
5. The Table tab only ranks countries. It doesn't list the regions of the selected country.
6. I saw no console errors.
