# CLAUDE.md

Guidance for AI assistants and new contributors. The shared VPS, deploy conventions and the `edsonbrusque.com` docroot layout are in the umbrella `C:\Devel\WebProjects\CLAUDE.md`.

## Overview

The Grey Line is a static, single-page greyline map for radio amateurs, served at `edsonbrusque.com/thegreyline`. Vanilla JS, Vite build, Vitest tests. Everything is computed in the browser: no server code, no map tiles, no API keys of ours (HamQTH lookups use the visitor's own; NOAA's space weather and wspr.live's WSPR spots need none). The phased plan lives in [TODO.md](TODO.md).

## Commands

```bash
npm install
npm run dev                              # dev server
npm test                                 # Vitest, once
npm run build                            # relative asset URLs (base "./"): the same dist/ works under any path
pwsh ./deploy.ps1 [-SkipTests] [-SkipBuild] [-Preview]
```

`deploy.ps1` tests, builds, swaps only `/thegreyline` on the server (old folder removed, staged one renamed in), mirrors `dist/` into the local copy of the docroot, then fetches the page and its script over HTTPS. `-Preview` does the same for `/thegreyline/preview`, leaving the live page alone; the next normal deploy replaces the whole folder and so removes the preview. The SSH host and both paths live in the gitignored `deploy.local.ps1` (format: `deploy.local.example.ps1`), so the repository can be public; a fresh clone must create it before deploying.

The build also writes `dist/third-party-licenses.txt` (Vite `build.license`): the bundled libraries' license notices, which MIT and ISC require to ship with copies. The page footer links to it. astronomy-engine ships no LICENSE file, so that list names it without text; its notice is kept instead as the `@preserve` comment in the JS bundle (`comments.legal` in `vite.config.js`). cty.dat is no npm package, so its MIT notice is the `/*!` comment in `src/data/countryFileData.js`, kept the same way in the country-file chunk. The project itself is MIT ([LICENSE](LICENSE)).

## Architecture

| Path | Role |
|---|---|
| `src/main.js` | Owns the state (time, live mode, home, target or selected pin, pins, HamQTH key, view, picking, pointer, space weather, WSPR readings by pair), wires the maps and panels, shows the chosen view, keeps `?iso=` in the URL, reads NOAA and wspr.live again while the page is visible; `bandRows()` decides what the band rows show |
| `src/astro/subpoints.js` | Subsolar/sublunar points (geocentric, of-date, via astronomy-engine) and Moon phase |
| `src/astro/twilight.js` | Band thresholds, `BANDS`, the greyline band, spherical Sun altitude |
| `src/astro/sunTimes.js` | A place's crossings of each `BANDS` edge (astronomy-engine `SearchAltitude`): over its local solar day, cached, or over any span (`sunCrossings`) |
| `src/astro/bestTimes.js` | Best times for home and the target over the shown UTC day and the next: each end's bands, the greyline windows (found a day past either end, so they are whole), path darkness per 10 minutes, how near each path comes to a geomagnetic pole; cached. `greylineWindowFrom` steps to the previous or next window |
| `src/geo/` | `coords.js` (parse/format lat/lon, `parsePosition` for a typed locator or lat/lon), `maidenhead.js` (locator ↔ lat/lon), `greatCircle.js` (bearings, distances, latitude about a pole, short/long path lines and points along them), `geomagnetic.js` (geomagnetic latitude about IGRF-14's dipole pole) |
| `src/conditions/` | `swpc.js` (NOAA SWPC's flux, Kp, scale levels and X-ray class: reading and parsing), `scales.js` (NOAA's scales: each level's effect on HF, and which reach a path), `wspr.js` (WSPR band counts from wspr.live: the areas asked about, the query, parsing, steps, refresh periods), `fetchParsed.js` (one request with a time limit, never rejecting, shared by both readers) |
| `src/pins/` | `callsign.js` (checking a callsign; which part of a portable call places it), `countryFile.js` (cty.dat parse and prefix lookup, loaded on first use), `hamqth.js` (HamQTH callbook lookup with the visitor's key, and which call to ask for), `pins.js` (typed text → pin, the pin list, the export file) |
| `src/data/` | `cty.dat` (AD1C's country file) and `countryFileData.js`, which imports it as text under its notice |
| `src/time/` | `timeParams.js` (`?iso=` format, minute and day arithmetic, equinoxes/solstices), `timeZone.js` (IANA zone at a position via tz-lookup, loaded on first use) |
| `src/map/mapView.js` | One canvas showing one view: base layer at device pixels, shade layer at CSS pixels (clipped to the disc in the azimuthal view), paths, pins (merged into one dot within the click radius), markers, pointer events; draws only while shown |
| `src/map/views.js` | World (equirectangular) and azimuthal (centred on home) views; `fit()` gives a canvas size its projection, shading, grid, labels and hit test. `--map-height` in `app.css` sizes both canvases |
| `src/map/shading.js` | Fills an ImageData with the per-pixel night overlay for either projection, whole 32-bit pixels looked up by sin(altitude) |
| `src/map/basemap.js` | Ocean, the view's grid, land, borders; lazy-loads `world-atlas/countries-50m.json` as its own JS chunk (not a .json fetch: the server gzips JS but not JSON) |
| `src/map/markers.js`, `palette.js` | Sun/Moon/home/target/pin symbols, path styles and haloed map text (their own colours); basemap and night colours and band opacities |
| `src/ui/` | `timeControls.js`, `homePanel.js`, `pinsPanel.js`, `hamqthSettings.js` (the key field), `pathPanel.js`, `bestTimesPanel.js` (the timeline card; it adds the band rows itself), `spaceWeatherPanel.js` (NOAA's present conditions, in the Sun and Moon panel), `readouts.js` (legend, pointer line, sun-times table, Sun/Moon panel, `describePlace`), `format.js`, `dom.js` |
| `src/storage.js` | localStorage (keys prefixed `thegreyline.`; the origin is shared with the other `edsonbrusque.com` apps); never throws |
| `tests/` | Unit tests, with shared stubs in `helpers.js`; `fetch` is stubbed, so no test reaches HamQTH, NOAA or wspr.live. The astronomy tests check against timeanddate.com (its Day and Night map for 2026-11-30 22:14 UTC, its sun pages for sun times); the shading tests compare pixels with d3's inverse projection |

## Conventions

- Angles in degrees, north and east positive; longitudes normalised to [-180, 180).
- Time is UTC everywhere inside the app; local time is display-only. `state.time` is always whole minutes (`main.js` floors every time it stores), so the live view redraws once a minute.
- Sun altitude is geometric (Sun's centre, no refraction) from the subsolar point; the day edge is −0.833° so it matches official sunrise/sunset, and bands follow `BANDS` in `twilight.js`. The shading, the legend, the readouts, the sun times (the Home table's row names are each band's `edgeLabel`) and the best-times timeline's home and target rows all derive from `BANDS` and `palette.js`, and the greyline is the band `GREYLINE_BAND_KEY` names; change them there. The timeline's 160–10 m rows are radio bands, another kind: `WSPR_BANDS` in `wspr.js`.
- Version: `package.json` is the single source, injected as `__APP_VERSION__` (see `src/version.js`).

## Gotchas

- **Vitest and a lower-case drive letter.** A process started with cwd `c:\…` (lower-case, as this tool's Git Bash inherits from VS Code) loads Vitest twice and every suite fails with `Cannot read properties of undefined (reading 'config')`. Run tests from PowerShell, or `cd` elsewhere and back in Git Bash; the code is fine.
- **`GREYLINE_MAP_V1.91/`** is Radio-Timetraveller's map, all rights reserved. Feature reference only: gitignored, never copied from.
- **Updating cty.dat is a browser job.** country-files.com refuses scripted downloads. Download the current CTY release zip in a browser, replace `src/data/cty.dat` with its `cty.dat` converted to LF (`git diff --check` flags the CRs otherwise), update the release number and date in `countryFileData.js`'s comment, and run the tests: they check lookups against the bundled file.

## Session memory

Non-committable working notes (WIP state, cross-session breadcrumbs) go in `MEMORY.local.md` at the repo root: gitignored, synced with the `C:\Devel` folder. Read it at the start of a session.
