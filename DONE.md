# Done

Engineering narrative of shipped work, newest first. One entry per commit.

## 2026-12-13 13:48 UTC — The map and time in one box, a day-of-year slider, locator pins and messages for what needs a home

The Time box joined the Map's, since they are the controls used together: the Live or Now button sits in the map's header, and the date and the time each have a field and a slider under the map. `--map-height` is the window less everything else in that box (`--map-others` in `app.css`, where the numbers are explained), so both sliders stay in the window. Measured 2026-12-13 in Chromium at 1.5 device pixels per CSS pixel, the sliders end at 930 px of a 1920×940 window, 608 of 1292×620 and 639 of 1366×650. By the same sum a 1366×630 window, where the map had stopped at its 360 px floor with the slider below the window, gets a 421 px map. The legend and the band key moved, with a new how-to, to one Legend and help box at the page's end; the user chose that over folding each in place.

Texts that change length no longer move their neighbours. The header's date and local time keep the width of their longest text and shrink with the map where it is narrower (`.time-utc` in `app.css`, `reserveHeaderWidths()`); the pointer line and the best-times readout hold their heights (`.map-readout`, `.timeline-readout`). Those rules count characters, so they depend on what `describePointer()` and the header write.

The date and time are plain text fields, not the browser's own (why is at `watchTypedField()`'s calls in `timeControls.js`): the user chose one form on every device over the calendar pop-up. The day slider took over the long moves, so the jump buttons went from twelve to six.

A pin can be a locator with no station (`makeLocatorPin()`, which also says why locators and callsigns do not collide), and a pin's place can be picked on the map as home's can (`state.picking`). Pin labels go right or left of their dots or are left out, the selected pin's first (`placePinLabels()`).

A button that cannot work yet stays pressable (`aria-disabled`, where `disabled` would swallow the click) and the map says why: Azimuthal before a home gave no feedback at all. The first visit's prompt to set home is one of those notices (`shownNotice()` in `main.js`); closing any of them closes it for good. On a phone the notices sit under the map: over it, an 87 px notice hid about half of a 155 px map (measured).

## 2026-12-02 00:33 UTC — Band rows from WSPR spots on the best-times timeline

The best-times card's band hints were rules of thumb from path darkness. Nine rows, 160 to 10 m, now show how often WSPR spots joined home's and the target's areas over the last 7 days, read from wspr.live, a ClickHouse copy of WSPRnet's database. What is counted is set out at `wsprQuery()`, the areas and what reaches wspr.live at `wsprAreas()`, and wspr.live's access and terms at the top of `wspr.js`. A half-hour heard on a single day keeps its colour on purpose: some such spots are stray decodes, but some are short real openings.

Measured on 2026-12-01, a 7-day query read about 47 million rows. Its server time with and without the cut by latitude is noted at `inArea()`; a cut by longitude as well made no clear difference. From this desktop one reading took 3.2 s in Node. In the browser the rows filled 2.7 s after a pin was picked, 1 s of that being the wait for the pair to settle. Balloon telemetry made W1AW–Tokyo look open on 20 m around the clock: QA2VGC's locator moved across Japan from spot to spot. `BALLOON_CALL` now drops such callsigns.

On real pairs, with 1000 km circles over 7 days, W1AW–London, Rio–London, Nairobi–London, Sydney–London and W1AW–Rio gave crisp patterns. W1AW–Tokyo and Johannesburg–W1AW were partial, and Buenos Aires–Tokyo was mostly untestable. Half-hours show the greyline. W1AW–London on 160 m was heard on 6–7 of 7 days from the 21:30 UTC slot through the 08:00 one; W1AW's sunset was at 21:21 and London's sunrise at 07:43 (astronomy-engine).

The alternatives tested the same day lost:
- **KC2G's planner** (`prop.kc2g.com/hfprop/planner_table`) answers browsers but is undocumented and returns 25 KB of HTML (0.58 s). On four pairs its predicted reliability agreed with WSPR within an hour or two on 40–10 m. It had 160 m closed every night on W1AW–London, which WSPR heard on 6–7 nights of 7, and it missed 20 and 30 m at night on long paths.
- **NOAA's D-RAP** (2.4 KB) peaked at 2.0 MHz on a quiet day, so it adds nothing to NOAA's R scale.
- **MINIMUF** was not built: it gives only a maximum usable frequency, so it cannot show the low bands closing.

When a pair is read, and read again, is set out at `refreshBands()` in `main.js`. NOAA's reader and wspr.live's now share `fetchParsed`. The rows were checked in the browser, against wspr.live itself and with it replaced through route interception:
- wspr.live blocked;
- a slow answer arriving after the target changed;
- a return to a pair already read;
- a far date;
- 375 px;
- the hourly re-read, under a fake clock.

## 2026-12-01 21:38 UTC — Space weather from NOAA, and Kp on the best-times timeline

The page reads four of NOAA SWPC's JSON files: the latest noon flux, Kp every 3 hours (observed, estimated and predicted, with NOAA's own G level), the current R, S and G levels, and the X-ray class. All answer any origin (curl, 2026-12-01, along with twelve other SWPC products) and come to about 1.2 KB per reading. They are read on load and again once 15 minutes old, only while the page is visible; each file stands alone, and one that fails keeps its last value for up to an hour, past which an old flare or storm level would read as now. A failed reading counts as a reading, so NOAA is not retried in a loop. NOAA's pages are public domain, used without implying its endorsement (the NWS disclaimer SWPC links to).

The hints quote NOAA's scales page (read 2026-12-01) instead of rules of our own: it gives an HF effect for G2 to G5, R1 to R5 and S1 to S5, and none for G1. Only G2's ("can fade at higher latitudes") is tied to latitude, and taking it as past G2's typical aurora line, 55° geomagnetic, is this app's reading. Solar flux has no threshold: NOAA gives none, and a search of ARRL's pages found none. The A index is left out: it is the day's mean of the same 3-hour readings, and NOAA serves it only as a fixed-width table whose missing values run together ("-1-1-1").

Geomagnetic latitude is the latitude about IGRF-14's dipole pole at 2025.0, 80.79° N, 72.76° W, which moves about 0.04° a year; the Sun's altitude now shares its function. W1AW sits at 50.9° geomagnetic, and W1AW–Tokyo reaches 74° both ways (computed): a great circle's two geomagnetic apexes are antipodal, one on each path.

The panel always shows the present; the Kp row follows the days shown, and NOAA's file spans only about a week back to two or three days ahead, so outside it the row names the edge. A storm, NOAA blocked, and one file failing were checked in the browser with NOAA's files replaced through Playwright's route interception; the tests stub `fetch`.

Pins and HamQTH got three fixes. A typed pin is checked against the pins as they are, not as the list last drew them, so two submissions resolving together cannot put a callsign alone over its exact pin. A looked-up pin becomes the target only if the visitor has not chosen another meanwhile; one this panel selected after the submission does not count as the visitor's. After HamQTH refuses the key (HTTP 401), which its documentation says not to retry, the page stops sending it for the rest of the visit; it stays saved until removed or replaced, so a reload tries it once more. Each case was checked in the browser with HamQTH replaced as above. Separately, Previous and Next now search a day past their 7-day limit, as `bestTimes()` does past its span, so a window over the limit is whole and shown at its middle.

## 2026-12-01 19:17 UTC — Best times for home and the target, and a one-column page

The Best times card spans the shown UTC day and the next, so dragging the slider, which spans the first, only moves its marker; results are cached by home, target and day. Each end's bands come from every crossing of a `BANDS` edge, found by `sunCrossings()` with the same `SearchAltitude` call `sunTimes()` makes, so they match the Home table (within 1 s, tested; searches begun at different instants differ by milliseconds). The greyline is civil twilight. Windows are where both ends' civil intervals overlap, found over the span plus a day either side, so one running over midnight UTC is whole and its middle, where Previous and Next land, is right. Stepping searches its own range up to 7 days away. Next is the first window to start after the shown time and Previous the last to end by it, so a step from inside a window always leaves it.

Path darkness is the share of samples, one per degree of arc, where the Sun is below the day edge, every 10 minutes. Each sample is a unit vector, made once, and the test is a dot product with the subsolar point's: the same formula as `sunAltitudeDeg`, and a test checks they agree. Measured on this desktop, a fresh result takes 9–10 ms in Chromium, 43 ms with the CPU throttled 4×. A step that finds no window within 7 days takes 14 ms in Node. The timeline is plain DOM: each track is a CSS gradient with hard stops at the exact times.

The page is now one column, with the time controls in a strip under the map. `--map-height` is the window's height less 350 px. At 1920×940 the header, the map card's other rows and the strip down to its slider took about 340 px (measured), so 10 px are spare. A 360 px floor keeps the map usable. At 1366×630 the map sits on that floor and the slider is still below the window.

Pins typed by callsign got three fixes. A callsign typed alone now keeps an existing exact pin whenever it would only reach the country's centre: without a key, for a call moved by its prefix, or after a failed lookup; before, only the last kept it. Typed pins are numbered as they are submitted, so a HamQTH answer arriving after a later submission's pin was added is dropped when it is for the same call, and otherwise no longer takes the selection from it. An imported blank QTH or country is read as none, as HamQTH's own answers are.

## 2026-12-01 17:24 UTC — HamQTH lookups for pins typed by callsign alone

A callsign typed without a position is looked up on HamQTH's API v2 (`GET /api/v2/callbook/{call}`, JSON), documented at hamqth.com/developers with its OpenAPI file as the reference. Each visitor saves their own key (`hqk_` and 64 hex digits, created under Apps and API keys) and the site ships none: a key in the bundle would be public, and HamQTH says whoever holds one can act as its owner. HamQTH advises a key field over the callsign and password login, so there is no login at all. The page calls HamQTH directly. Its developers page says every endpoint allows any origin, and curl showed it on 2026-12-01: the preflight answers 204, allowing `Authorization` from any origin, and errors carry the same header, so the page can read a 401.

Which call is asked for, and why W1AW/4 and KH6/W1AW are not looked up, is explained at `hamqthLookupCall()`. A profile's position is only as good as its owner keeps it: on 2026-12-01 W1AW's record gave QTH "Anchorage" with an FN31 position. Hence the settings text inviting visitors to keep their own profile current, which HamQTH asks for along with the visible credit.

The lookup runs alongside the country-file load and times out after 8 s. A failure still adds the pin at its country's centre, with a message, unless the call already has a pin with an exact position, which a failed refresh keeps. Submitting the same text again while it is pending is ignored, as it would ask HamQTH again; other text goes ahead. A HamQTH pin's country stays cty.dat's, for consistent names, and is HamQTH's only when cty.dat has none. The key lives in localStorage, which belongs to the whole `edsonbrusque.com` origin, so the other apps served there can read it; the README says so. The tests stub `fetch`, and the lookup was also checked live with a real key.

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
