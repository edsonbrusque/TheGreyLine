# TODO

## Plan: The Grey Line, v1

### Goal

A greyline page for radio amateurs at `edsonbrusque.com/thegreyline`, in English. It joins the strengths of timeanddate's Day and Night map (whole-globe view, exact twilight bands, Sun and Moon positions, quick time jumps) and the Radio-Timetraveller greyline map (home location, paths, bearings, sunrise/sunset). On top of those it adds stations pinned by callsign, the best times to work them, and live solar conditions.

### Approach

- **Stack:** vanilla JS with a Vite build and Vitest tests, like RetroChess. Libraries, all MIT/ISC: `d3-geo` (projections, great circles, antimeridian clipping), `topojson-client` + `world-atlas` (Natural Earth 1:50m land and borders, public domain; 243 KB gzipped, loaded after the page), `astronomy-engine` (Sun and Moon positions, rise/set and twilight times).
- **Map:** a second view beside the world map: an azimuthal equidistant map centred on home, where every great-circle path from home is a straight line, shaded per pixel with the same bands.
- **Pins:** typed as `CALL`, `CALL FN31` (4-, 6- or 8-character locator) or `CALL lat lon`. The position is resolved in this order: what was typed, then a HamQTH lookup (free account; the user's own API key is kept in their browser; HamQTH asks for a visible "Data provided by HamQTH.com"), then the callsign prefix from AD1C's country file (cty.dat), placed at the country's centre and marked as approximate. Pins are kept in localStorage, with export/import to a JSON file. Each pin shows short- and long-path bearing and distance, local time, sunrise and sunset, and a link to its qrz.com page.
- **Best times:** for home and a pin over the next 48 h: a timeline of day, twilight and night at both ends; the windows when both are in the greyline at once; and how much of the short and long path is dark, hour by hour. Band hints follow rules of thumb (a dark path favours 160–40 m; a sunlit path with high solar flux favours 20–10 m; high Kp hurts polar paths) and are labelled as rules of thumb.
- **Conditions:** solar flux, Kp and A index from NOAA SWPC, which browsers are allowed to call directly (checked).

### Phases

2. **Paths.** The azimuthal view centred on home; short and long great-circle paths with bearing and distance; sunrise, sunset and twilight times for home.
3. **Pins.** Callsign input parsing (on top of the existing locator and coordinate parsers), prefix fallback from cty.dat, pin storage, export/import.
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

- **cty.dat terms:** confirm AD1C's terms allow bundling it in a public page before phase 3.
- **Azimuthal shading speed:** the world map's shading reads each pixel's latitude and longitude straight off the grid. The azimuthal view cannot, and inverting the d3 projection for every pixel is likely too slow for slider drags, so phase 2 needs its own direct pixel-to-Sun-altitude formula. Measure it on a phone.
- **Final address:** `/thegreyline` is for development; where it finally lives is decided later (the build works under any path).
