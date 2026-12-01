# Done

Engineering narrative of shipped work, newest first. One entry per commit.

## 2026-12-01 15:53 UTC — Pins by callsign, with country centres and local time

A callsign typed without a position is placed at its DXCC entity's centre from AD1C's country file, bundled as `src/data/cty.dat` (CTY-3639, line endings made LF). The file is MIT-licensed: the site's copyright page and the release's `copyright.txt` say so, read 2026-12-01. Its notice is the `/*!` comment in `countryFileData.js`, which the build keeps in the lazily loaded chunk (35.7 KB gzipped). The site refuses scripted downloads (a browser gets the file), so updates are by hand. Lookup follows the format page's rules: west-positive longitude, `=` for exact callsigns, the first occurrence winning. Reading a portable call is this app's own rule, set out in `callsign.js`: /P and the like are dropped, the shorter of two parts is the prefix, and /MM has no country. A call-area digit replaces the call's own, as logging programs do: a bare /9 dropped would leave UA3ABC/9 in European Russia, 2,700 km from Asiatic Russia's centre. WAE-only entities such as Sicily are kept, since they place a station better than the entity around them.

Local time comes from `@photostructure/tz-lookup` (CC0, 29.2 KB gzipped), which maps a position to an IANA zone, then Intl's `shortOffset` gives that zone's offset, summer time included. The package README reports that about 5% of likely-inhabited points get a zone whose offsets differ from those of the precise `geo-tz`. Its grid comes from timezone-boundary-builder, whose output data is ODbL, hence the footer credit. A position-based zone, not cty.dat's offset, because cty.dat has one standard-time offset per entity: the lower 48 states all read as Eastern, with no summer time. Both chunks load on first need: the country file when the pin field gets focus, the zones with the first target.

Callsigns placed by prefix alone stack exactly at their country's centre, and some neighbouring centres fall close together: Italy and Vatican City are about 3 px apart on a 1000 px world map. So pins whose dots land within the 10 px click radius share one dot, labelled with the selected pin, or else the first, plus a count ("W1AW +2"). Each click on it selects the next pin, then none, so a lone pin toggles as its list entry does.

## 2026-12-01 13:00 UTC — Azimuthal view, short and long paths, and sun times

The world map module became `mapView.js`, a canvas that draws whichever view `views.js` fits to it: the equirectangular world or an azimuthal equidistant map centred on home. Each view has its own canvas and only the shown one renders, so switching back reuses the other's layers instead of redrawing its basemap (70–100 ms of main-thread work in Chromium on this desktop, measured).

The azimuthal shading computes each pixel's Sun altitude from a closed form (in `shadeAzimuthal`) rather than inverting the d3 projection per pixel. Measured in Node on this desktop for an 860×860 pass: 18.9 ms with per-pixel sin/cos and byte writes, 11.8 ms with the trig looked up by radius, 2.6 ms adding one 32-bit write per pixel from a colour table; that write also took the world pass (1050×525) to 0.5 ms. In Chromium a 770 px disc takes 3.2 ms, and 16 ms with the CPU throttled 4×; a phone's disc is about 360 px, under a quarter of those pixels. Tried by hand on a real phone, slider drags included, it is fast (not timed). The pass fills the whole square and the canvas clips it to the basemap with `source-atop`: shading that stopped at the rim looked jagged once scaled up to device pixels.

Sun times use astronomy-engine's `SearchAltitude` at the `BANDS` edges, −0.833° included, not `SearchRiseSet`, so a listed sunrise is the minute the map's day edge reaches the place. Against timeanddate.com for 1 December 2026, all eight W1AW times and Tromsø's six twilight times (polar night, no sunrise) agree to the minute. A place's times cover its local mean solar day around the displayed time, so they can fall on the UTC date either side, hence the +1d / −1d marker. Eight searches take 0.5 ms, so results are cached by place and day for slider drags.

`deploy.ps1 -Preview` publishes the build to `/thegreyline/preview` without touching the live page.

## 2026-12-01 10:53 UTC — World map with twilight bands, time controls and home station

First version: a static page drawing its own equirectangular world map, shaded per pixel by Sun altitude, with time controls and a home station. Drawing our own map, rather than using Google Maps as the Radio-Timetraveller page it was modelled on does, needs no API key and avoids Web Mercator's cropped poles.

Positions come from astronomy-engine, geocentric and of-date (`GeoVector`, rotated EQJ→EQD, minus Greenwich sidereal time); its `Equator()` is topocentric, which would move the Moon by up to about 1°. Against timeanddate.com for 2026-11-30 22:14 UTC the subsolar point matches to the arc-minute, the sublunar point is 1′ off in longitude, and the 2026 equinoxes and solstices agree within two minutes (largest gap: September, 99 s after timeanddate's 00:04); the tests hold those values. The day edge is −0.833° (official sunset), not the geometric 0° the old page used.

Shading runs at CSS-pixel resolution and is scaled up: at device resolution a 4-megapixel pass took about 18.5 ms (measured in Node on this desktop), over a frame's budget during slider drags; at CSS resolution about 5 ms. Live mode floors the time to the minute, so the shading is recomputed once a minute rather than at every 10 s clock check.

The coastlines ship as a lazily imported JS chunk emitted as one `JSON.parse` (243 KB gzipped). A `.json` fetch would travel as 756 KB: the VPS's Apache `deflate.conf` compresses JavaScript but not `application/json` (checked 2026-12-01). The build uses relative asset URLs, so `deploy.ps1` needs no subpath flag; its server-specific settings live in the gitignored `deploy.local.ps1`, so the repository can be public. The address update waits 300 ms after the last change because browsers throttle rapid `history.replaceState` calls (known browser behaviour; the limits were not measured here).
