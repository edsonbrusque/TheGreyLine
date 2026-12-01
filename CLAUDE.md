# CLAUDE.md

Guidance for AI assistants and new contributors. The shared VPS, deploy conventions and the `edsonbrusque.com` docroot layout are in the umbrella `C:\Devel\WebProjects\CLAUDE.md`.

## Overview

The Grey Line is a static, single-page greyline map for radio amateurs, served at `edsonbrusque.com/thegreyline`. Vanilla JS, Vite build, Vitest tests. Everything is computed in the browser: no server code, no map tiles, no API keys. The phased plan lives in [TODO.md](TODO.md).

## Commands

```bash
npm install
npm run dev                              # dev server
npm test                                 # Vitest, once
npm run build                            # relative asset URLs (base "./"): the same dist/ works under any path
pwsh ./deploy.ps1 [-SkipTests] [-SkipBuild]
```

`deploy.ps1` tests, builds, swaps only `/thegreyline` on the server (old folder removed, staged one renamed in), mirrors `dist/` into the local copy of the docroot, then fetches the page and its script over HTTPS. The SSH host and both paths live in the gitignored `deploy.local.ps1` (format: `deploy.local.example.ps1`), so the repository can be public; a fresh clone must create it before deploying.

The build also writes `dist/third-party-licenses.txt` (Vite `build.license`): the bundled libraries' MIT/ISC notices, which their licenses require to ship with copies. The page footer links to it. astronomy-engine ships no LICENSE file, so that list names it without text; its notice is kept instead as the `@preserve` comment in the JS bundle (`comments.legal` in `vite.config.js`). The project itself is MIT ([LICENSE](LICENSE)).

## Architecture

| Path | Role |
|---|---|
| `src/main.js` | Owns the state (time, live mode, home, picking, pointer), wires map and panels, keeps `?iso=` in the URL |
| `src/astro/subpoints.js` | Subsolar/sublunar points (geocentric, of-date, via astronomy-engine) and Moon phase |
| `src/astro/twilight.js` | Band thresholds, `BANDS`, spherical Sun altitude |
| `src/geo/` | `coords.js` (parse/format lat/lon), `maidenhead.js` (locator ↔ lat/lon) |
| `src/time/timeParams.js` | `?iso=` format, minute arithmetic, equinoxes/solstices |
| `src/map/worldMap.js` | Canvas (`#map` in `app.css` sets its 2:1 size), equirectangular projection, base layer at device pixels, shade layer at CSS pixels, pointer events |
| `src/map/shading.js` | Fills an ImageData with the per-pixel night overlay, opacity looked up by sin(altitude) |
| `src/map/basemap.js` | Ocean, graticule, land, borders; lazy-loads `world-atlas/countries-50m.json` as its own JS chunk (not a .json fetch: the server gzips JS but not JSON) |
| `src/map/markers.js`, `palette.js` | Sun/Moon/home symbols (their own colours); basemap and night colours and band opacities |
| `src/ui/` | `timeControls.js`, `homePanel.js`, `readouts.js` (legend, pointer line, Sun/Moon panel, `describePlace`), `format.js`, `dom.js` |
| `src/storage.js` | localStorage (keys prefixed `thegreyline.`); never throws |
| `tests/` | Unit tests; the astronomy tests check against timeanddate.com values for 2026-11-30 22:14 UTC |

## Conventions

- Angles in degrees, north and east positive; longitudes normalised to [-180, 180).
- Time is UTC everywhere inside the app; local time is display-only. `state.time` is always whole minutes (`main.js` floors every time it stores), so the live view redraws once a minute.
- Sun altitude is geometric (Sun's centre, no refraction) from the subsolar point; the day edge is −0.833° so it matches official sunrise/sunset, and bands follow `BANDS` in `twilight.js`. The shading, the legend and the readouts all derive from `BANDS` and `palette.js`; change them there.
- Version: `package.json` is the single source, injected as `__APP_VERSION__` (see `src/version.js`).

## Gotchas

- **Vitest and a lower-case drive letter.** A process started with cwd `c:\…` (lower-case, as this tool's Git Bash inherits from VS Code) loads Vitest twice and every suite fails with `Cannot read properties of undefined (reading 'config')`. Run tests from PowerShell, or `cd` elsewhere and back in Git Bash; the code is fine.
- **`GREYLINE_MAP_V1.91/`** is Radio-Timetraveller's map, all rights reserved. Feature reference only: gitignored, never copied from.

## Session memory

Non-committable working notes (WIP state, cross-session breadcrumbs) go in `MEMORY.local.md` at the repo root: gitignored, synced with the `C:\Devel` folder. Read it at the start of a session.
