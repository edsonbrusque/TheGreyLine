# The Grey Line

A day, night and greyline world map for radio amateurs.

The Grey Line shows where it is day, twilight and night anywhere on Earth, now or at any moment you choose, along with the points where the Sun and the Moon are overhead and your own station. From your station it draws the short and long path to any place, with bearings and distances, on the world map or on a map centred on you, and it keeps the stations you pin by callsign. It is built for the radio amateur's interest in the terminator: low-band signals travel well along the greyline, and it matters when your station and a distant one sit in it together, which the page works out for you.

It runs entirely in the browser, with no map tiles, and needs no account or API key: the map, the shading and the astronomy are computed on the page, the space weather is read live from NOAA, and which bands have been open is read from WSPR spots on wspr.live. An optional HamQTH key of your own places pinned stations more exactly.

![The Grey Line: world map with civil, nautical and astronomical twilight bands, the Sun and Moon overhead points, and the short and long paths from a home station in Connecticut to Tokyo, both in the greyline; under it the date and time with their sliders, and the best-times timeline, which marks their shared greyline windows and, band by band, the half-hours when WSPR heard the path](docs/screenshot.png)

**Live (in development):** <https://pp5oo.com/>

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
npm test
npm run build        # static files in dist/: host them anywhere, at the root or under a path
```

## Usage

- **Time.** The map follows the clock until you change the time: type a UTC date (`2026-09-08`) or time (`08:25`), drag the day-of-year or the time-of-day slider, use the jump buttons (10 minutes, 1 hour, 1 day) or jump to an equinox or solstice. A chosen time goes into the address (`?iso=20261130T2214`, UTC), so the view can be shared. The button in the map's header reads **Live** while the map follows the clock and **Now**, the way back to it, while a time is set.
- **Home.** Type a Maidenhead locator (`FN31pr`) or a latitude and longitude (`41.71, -72.73`), or use **Pick on map**. Home is saved in this browser only. The Home panel lists its sunrise, sunset and dawn and dusk times in UTC; a time on the next or previous UTC date is marked +1d or −1d.
- **The map.** Point at any place, or tap it on a touch screen, to read its position, locator, Sun altitude and light, and, with home set, its bearing and distance from home. The shading starts at official sunset (Sun 0.833° below the horizon), then civil twilight to −6°, nautical to −12°, astronomical to −18°, then night. **Legend and help**, at the top of the page, goes to the map's legend, the best times' key and a short how-to at its end.
- **Views.** **World** shows the whole Earth. **Azimuthal** is centred on home, so it needs one: every path from home is a straight line, rings mark every 5,000 km and the edge shows the bearings, with home's antipode all around the rim.
- **Paths.** With home set, click a place or select a pin to draw the short path (solid) and long path (dashed). The Path panel gives both bearings, the bearings back to you and the distances, and the place's local time, sunrise and sunset. **Clear** or Esc removes it.
- **Best times.** With home set and a target chosen, the Best times card covers the UTC day shown and the next. It shows day, twilight and night at both ends, the windows when both are in the greyline (civil twilight) at once, and how much of the short and long path is dark. Point at it to read any minute, or click to show the map then; **Previous** and **Next** step through the greyline windows, up to 7 days either way. Its band rows, 160 to 10 m, come from [WSPR](https://www.wsprnet.org/) spots over the last 7 days, read from [wspr.live](https://wspr.live/): for each half-hour, on how many of the days a station within 1000 km of one end (less on short paths) heard one near the other, out of the days a transmitter in one area was heard while a receiver in the other was listening. They are hatched where too few were on the air to tell, and shown only for dates within a week of today. WSPR decodes signals far below the noise, so a path heard there was open, not necessarily workable on SSB. To ask, the page sends wspr.live the centres of home's and the target's 4-character grid squares, never their exact positions. Its Kp row is NOAA's planetary Kp every 3 hours, measured or forecast, from about a week back to two or three days ahead, coloured orange to red at geomagnetic storm levels; from G2 up the readout quotes what NOAA says such a storm does to HF, at G2 only for a path that reaches high geomagnetic latitudes.
- **Space weather.** The Sun and Moon panel shows NOAA's latest solar flux, Kp, X-ray class and the levels of its three scales: radio blackouts (R), solar radiation storms (S) and geomagnetic storms (G). For each level that NOAA says affects HF (every level above 0 except G1), it quotes NOAA's description. It always shows the present, whatever time the map shows, and is read again every 15 minutes while the page is in view.
- **Pins.** Type a callsign, optionally followed by a locator or a latitude and longitude (`W1AW FN31pr`), or a locator alone (`FN31pr`) to pin a place. **Pick on map** pins the place you click next: under the callsign in the field, or else as its locator. A callsign alone goes at its country's centre (a hollow dot), and a portable call such as `VP9/W1AW` counts for the country it is operated from. Select a pin in the list or on the map to make it the target; for a station, the Path panel adds its country and a link to its qrz.com page. Pins whose dots would overlap share one, labelled `W1AW +2`, and each click on it selects the next; a label that would cover another, or a dot, is left out. Pins are saved in this browser; **Export** and **Import** move them to another as a JSON file.
- **HamQTH lookup.** With a free [HamQTH](https://www.hamqth.com/) account, create an API key under Apps and API keys and save it under **HamQTH lookup** in the Pins panel. A callsign typed alone is then placed where its station's HamQTH profile says, and the Path panel shows its QTH with a link to the profile. A portable call whose prefix or call area moves it (`KH6/W1AW`, `W1AW/4`) still goes at its country's centre. The key is kept in this browser's local storage and is sent only to HamQTH; **Remove** forgets it. If HamQTH refuses it, the page stops using it for the rest of the visit.

## More

- [CLAUDE.md](CLAUDE.md): architecture, conventions and commands
- [TODO.md](TODO.md): the plan and pending work
- [CHANGELOG.md](CHANGELOG.md): changes between versions

## Credits and license

[MIT](LICENSE) © 2026 Edson Brusque.

Coastlines and borders: [Natural Earth](https://www.naturalearthdata.com/) (public domain), via `world-atlas`. Sun and Moon positions: [Astronomy Engine](https://github.com/cosinekitty/astronomy) (MIT). Projections: `d3-geo`; map data decoding: `topojson-client` (both ISC). Callsign prefixes: [AD1C's country files](https://www.country-files.com/) (MIT). Station positions, with your own key: data provided by [HamQTH.com](https://www.hamqth.com/). Space weather: [NOAA's Space Weather Prediction Center](https://www.spaceweather.gov/) (public domain). Band evidence: WSPR spots reported to [WSPRnet](https://www.wsprnet.org/), read through [wspr.live](https://wspr.live/), whose terms allow free, non-commercial use. Time zones: `@photostructure/tz-lookup` (CC0), built from [timezone-boundary-builder](https://github.com/evansiroky/timezone-boundary-builder) data (ODbL). The page footer links to `third-party-licenses.txt`, the build's list of bundled libraries and their licenses. Astronomy Engine's notice and the country file's, which that list cannot include, stay in the JavaScript files.
