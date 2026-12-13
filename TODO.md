# TODO

## Plan: The Grey Line, v1

### Goal

A greyline page for radio amateurs, on a domain of its own, in English. It joins the strengths of timeanddate's Day and Night map (whole-globe view, exact twilight bands, Sun and Moon positions, quick time jumps) and the Radio-Timetraveller greyline map (home location, paths, bearings, sunrise/sunset). On top of those it adds stations pinned by callsign, the best times to work them, and live solar conditions.

### Approach

- **Stack:** vanilla JS with a Vite build and Vitest tests, like RetroChess. Libraries, MIT, ISC or CC0: `d3-geo` (projections, great circles, antimeridian clipping), `topojson-client` + `world-atlas` (Natural Earth 1:50m land and borders, public domain; 243 KB gzipped, loaded after the page), `astronomy-engine` (Sun and Moon positions, rise/set and twilight times), `@photostructure/tz-lookup` (time zone by position).
- **Conditions:** solar flux, Kp, the X-ray class and NOAA's scale levels from NOAA SWPC, and WSPR spots from wspr.live, both of which browsers may read directly. Storm hints quote NOAA's own scales; band hints are how often WSPR heard the path.

### Phases

9. **WSPR by callsign.** An option to count only one station's spots in the best-times band rows. Today they say whether the band was open for anyone near home; with a callsign they say whether that station was heard at the target, or heard it. Not urgent.
   - The callsign replaces the home area, as transmitter or receiver; the target keeps its 1000 km area.
   - The station counts as on the air in a half-hour when it has a spot on any band, not only on the row's. Otherwise a closed band, where nobody hears it, shows as "too few stations" instead of "never heard".
   - A band counts only when the station has spots on it on at least 3 of the 7 days. That leaves out bands it does not use, and stray misreports (a receiver logging a 10 m signal on 30 m too).
   - Off by default, and the page says that the callsign goes to wspr.live, which today gets only grid squares.

### Out of scope

- QRZ lookups through its API. Free accounts get reduced data that QRZ's spec calls "primarily intended for testing and troubleshooting"; pins link to qrz.com instead.
- A real propagation engine (VOACAP, ITU-R P.533).
- Server-side code on the VPS. That also rules out hamqsl.com's band summary and KC2G's station list, since neither lets browsers call it directly.
- Street-level zoom and map tiles.
- Syncing pins between devices (export/import covers it).
- A radius setting for the WSPR areas. Where WSPR stations are sparse, a smaller area empties the rows (one home measured 2026-12-12 had 1 to 5 transmitters per band from 40 to 10 m within 250 km), and each change would cost wspr.live another query.
- Portuguese.
- Code from Radio-Timetraveller's map. It is all rights reserved, so it stays a feature reference only and stays out of git.

### Risks / open questions

- **wspr.live's consent:** its page invites app authors to get in touch. The band rows are live: write now, and adapt the query to its answer.
