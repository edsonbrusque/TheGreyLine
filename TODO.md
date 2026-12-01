# TODO

## Plan: The Grey Line, v1

### Goal

A greyline page for radio amateurs at `edsonbrusque.com/thegreyline`, in English. It joins the strengths of timeanddate's Day and Night map (whole-globe view, exact twilight bands, Sun and Moon positions, quick time jumps) and the Radio-Timetraveller greyline map (home location, paths, bearings, sunrise/sunset). On top of those it adds stations pinned by callsign, the best times to work them, and live solar conditions.

### Approach

- **Stack:** vanilla JS with a Vite build and Vitest tests, like RetroChess. Libraries, MIT, ISC or CC0: `d3-geo` (projections, great circles, antimeridian clipping), `topojson-client` + `world-atlas` (Natural Earth 1:50m land and borders, public domain; 243 KB gzipped, loaded after the page), `astronomy-engine` (Sun and Moon positions, rise/set and twilight times), `@photostructure/tz-lookup` (time zone by position).
- **HamQTH:** a pin typed without a position is looked up on HamQTH before it falls back to its country's centre from cty.dat. It needs a free account: the user's own API key is kept in their browser, and HamQTH asks for a visible "Data provided by HamQTH.com".
- **Best times:** for home and a pin over the next 48 h: a timeline of day, twilight and night at both ends; the windows when both are in the greyline at once; and how much of the short and long path is dark, hour by hour. Band hints follow rules of thumb (a dark path favours 160–40 m; a sunlit path with high solar flux favours 20–10 m; high Kp hurts polar paths) and are labelled as rules of thumb.
- **Conditions:** solar flux, Kp and A index from NOAA SWPC, which browsers are allowed to call directly (checked).

### Phases

4. **HamQTH lookup.** API key setup, lookup, attribution.
5. **Best times.** Greyline-overlap windows, path-darkness timeline, band hints.
6. **Conditions.** The NOAA SWPC solar panel.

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
