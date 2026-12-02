# Changelog

All notable changes to The Grey Line are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Added a world map of day, civil, nautical and astronomical twilight, and night, with the points where the Sun and the Moon are overhead. Daylight ends at official sunset (Sun 0.833° below the horizon).
- Added time controls: UTC date and time, a time-of-day slider, jumps from 10 minutes to 4 weeks, equinox and solstice shortcuts, and Now to follow the clock. A chosen time is kept in the address (`?iso=YYYYMMDDTHHMM`) so a view can be shared.
- Added a home station, set from a Maidenhead locator, a latitude and longitude, or a click on the map, and saved in the browser. The panel shows its locator, position, Sun altitude and light.
- Added a pointer readout with the position, locator, Sun altitude and light under the pointer, plus a Sun and Moon panel with both overhead points and the Moon's phase.
- Added the MIT license, with the bundled libraries' licenses linked from the page footer.
- Added an azimuthal map centred on home, beside the world map behind a World / Azimuthal switch: every path from home is a straight line, with distance rings every 5,000 km and bearings around the edge. The chosen view is remembered in the browser.
- Added short and long great-circle paths from home to any place clicked on either map, drawn on both maps, with a Path panel giving each path's bearing, return bearing and distance in kilometres and miles, and the place's locator, Sun altitude, sunrise and sunset. The pointer readout now also gives the bearing and distance from home.
- Added sunrise, sunset and civil, nautical and astronomical dawn and dusk times for home, in UTC, at the same Sun altitudes as the map's bands. A time on another UTC date than the one shown is marked +1d or −1d.
- Added pins: stations kept by callsign, typed alone or with a locator or latitude and longitude, drawn with their callsigns on both maps and saved in the browser, with export and import to a JSON file. A callsign alone is placed at its country's centre from AD1C's country files; a portable call such as VP9/W1AW counts for the country it is operated from. Pins that would overlap share one dot, and clicking it steps through them.
- Added the target's local time, summer time included, to the Path panel; for a selected pin the panel also gives its country and a link to its qrz.com page.
- Added HamQTH lookups: with your own free HamQTH API key, saved in this browser, a callsign typed alone is placed where its station's HamQTH profile says, and the Path panel shows the station's QTH with a link to that profile. Without a key, for a call whose prefix or call area moves it (such as KH6/W1AW), or when the lookup gives no position, the pin goes at its country's centre as before, unless that call already has a pin with an exact position, which is kept. A key HamQTH refuses is not used again for the rest of the visit.
- Added best times for home and the target over the UTC day shown and the next: day, twilight and night at both ends, the windows when both are in the greyline (civil twilight) at once, and how much of the short and long path is dark. Pointing at the timeline reads out any minute, a click shows the map at that time, and Previous and Next step through the greyline windows up to 7 days either way.
- Added space weather from NOAA to the Sun and Moon panel: the latest solar flux, Kp and X-ray class, and the levels of NOAA's radio blackout (R), solar radiation storm (S) and geomagnetic storm (G) scales, with NOAA's description of the effect on HF for each level that has one. It shows the present and is read again every 15 minutes.
- Added a Kp row to the best times: NOAA's planetary Kp every 3 hours, measured or forecast, coloured by geomagnetic storm level. From G2 up the readout quotes NOAA's description of the storm's effect on HF; at G2, only for a path that reaches high geomagnetic latitudes.
- Added band rows to the best times, 160 to 10 m, from WSPR spots read from wspr.live: for each half-hour, on how many of the last 7 days a station near one end heard one near the other, with a key, and hatching where too few stations were on the air to tell. The readout lists the bands heard at the time pointed at. Only the centres of home's and the target's 4-character grid squares are sent to wspr.live.
- Added a link to the source code on GitHub in the page footer.

### Changed

- Changed the page to one column: the map, the time controls in a strip under it, the best times, then the other panels side by side. The map is sized so the time slider shows with it on full-HD screens and larger.
