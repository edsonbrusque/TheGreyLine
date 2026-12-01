# TODO

## Plan: The Grey Line, v1

### Goal

A greyline page for radio amateurs at `edsonbrusque.com/thegreyline`, in English. It joins the strengths of timeanddate's Day and Night map (whole-globe view, exact twilight bands, Sun and Moon positions, quick time jumps) and the Radio-Timetraveller greyline map (home location, paths, bearings, sunrise/sunset). On top of those it adds stations pinned by callsign, the best times to work them, and live solar conditions.

### Approach

- **Stack:** vanilla JS with a Vite build and Vitest tests, like RetroChess. Libraries, MIT, ISC or CC0: `d3-geo` (projections, great circles, antimeridian clipping), `topojson-client` + `world-atlas` (Natural Earth 1:50m land and borders, public domain; 243 KB gzipped, loaded after the page), `astronomy-engine` (Sun and Moon positions, rise/set and twilight times), `@photostructure/tz-lookup` (time zone by position).
- **Conditions:** solar flux, Kp, the X-ray class and NOAA's scale levels from NOAA SWPC, which browsers may read directly. Storm hints quote NOAA's own scales; the band hints otherwise go by path darkness until phase 8.

### Phases

7. **Layout.** Improve the one-column page: in a 1366×630 window (measured) the map stops at its 360 px floor and the time slider still falls below the window.
8. **Band suggestions from evidence.** Replace the darkness rules of thumb with something measured or modelled, after testing the candidates on real pairs: WSPR spots between home's and the target's areas from wspr.live, by band and hour (for example over the last 3 days); a MUF estimate from a published model such as MINIMUF; NOAA's D-RAP absorption map. wspr.live and D-RAP answer browsers; PSK Reporter does not (all checked 2026-12-01). wspr.live asks that every query be limited by time and band, and invites application authors to contact it. Done when the Best times hints rest on the chosen source, with the test results in DONE.md.

### Out of scope

- QRZ lookups through its API. Free accounts get reduced data that QRZ's spec calls "primarily intended for testing and troubleshooting"; pins link to qrz.com instead.
- A real propagation engine (VOACAP, ITU-R P.533).
- Server-side code on the VPS. That also rules out hamqsl.com's band summary and KC2G's ionosonde/MUF data, since neither lets browsers call it directly.
- Street-level zoom and map tiles.
- Syncing pins between devices (export/import covers it).
- Portuguese.
- Code from Radio-Timetraveller's map. It is all rights reserved, so it stays a feature reference only and stays out of git.

### Risks / open questions

- **Final address:** `/thegreyline` is for development; where it finally lives is decided later (the build works under any path).
