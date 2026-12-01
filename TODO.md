# TODO

## Plan: The Grey Line, v1

### Goal

A greyline page for radio amateurs at `edsonbrusque.com/thegreyline`, in English. It joins the strengths of timeanddate's Day and Night map (whole-globe view, exact twilight bands, Sun and Moon positions, quick time jumps) and the Radio-Timetraveller greyline map (home location, paths, bearings, sunrise/sunset). On top of those it adds stations pinned by callsign, the best times to work them, and live solar conditions.

### Approach

- **Stack:** vanilla JS with a Vite build and Vitest tests, like RetroChess. Libraries, MIT, ISC or CC0: `d3-geo` (projections, great circles, antimeridian clipping), `topojson-client` + `world-atlas` (Natural Earth 1:50m land and borders, public domain; 243 KB gzipped, loaded after the page), `astronomy-engine` (Sun and Moon positions, rise/set and twilight times), `@photostructure/tz-lookup` (time zone by position).
- **Conditions:** solar flux, Kp and A index from NOAA SWPC, which browsers are allowed to call directly (checked). The best-times band hints, rules of thumb that so far go by path darkness alone, then take them in: a sunlit path with high solar flux favours 20–10 m; high Kp hurts polar paths.

### Phases

6. **Conditions.** The NOAA SWPC solar panel, and the flux and Kp band hints.
7. **Layout.** Improve the one-column page: in a 1366×630 window (measured) the map stops at its 360 px floor and the time slider still falls below the window.

### Out of scope

- QRZ lookups through its API. Free accounts get reduced data that QRZ's spec calls "primarily intended for testing and troubleshooting"; pins link to qrz.com instead.
- A real propagation engine (VOACAP, ITU-R P.533). Band hints stay rules of thumb.
- Server-side code on the VPS. That also rules out hamqsl.com's band summary and KC2G's ionosonde/MUF data, since neither lets browsers call it directly.
- Street-level zoom and map tiles.
- Syncing pins between devices (export/import covers it).
- Portuguese.
- Code from Radio-Timetraveller's map. It is all rights reserved, so it stays a feature reference only and stays out of git.

### Risks / open questions

- **Final address:** `/thegreyline` is for development; where it finally lives is decided later (the build works under any path).
