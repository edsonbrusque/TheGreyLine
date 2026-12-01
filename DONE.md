# Done

Engineering narrative of shipped work, newest first. One entry per commit.

## 2026-12-01 10:53 UTC — World map with twilight bands, time controls and home station

First version: a static page drawing its own equirectangular world map, shaded per pixel by Sun altitude, with time controls and a home station. Drawing our own map, rather than using Google Maps as the Radio-Timetraveller page it was modelled on does, needs no API key and avoids Web Mercator's cropped poles.

Positions come from astronomy-engine, geocentric and of-date (`GeoVector`, rotated EQJ→EQD, minus Greenwich sidereal time); its `Equator()` is topocentric, which would move the Moon by up to about 1°. Against timeanddate.com for 2026-11-30 22:14 UTC the subsolar point matches to the arc-minute, the sublunar point is 1′ off in longitude, and the 2026 equinoxes and solstices agree within two minutes (largest gap: September, 99 s after timeanddate's 00:04); the tests hold those values. The day edge is −0.833° (official sunset), not the geometric 0° the old page used.

Shading runs at CSS-pixel resolution and is scaled up: at device resolution a 4-megapixel pass took about 18.5 ms (measured in Node on this desktop), over a frame's budget during slider drags; at CSS resolution about 5 ms. Live mode floors the time to the minute, so the shading is recomputed once a minute rather than at every 10 s clock check.

The coastlines ship as a lazily imported JS chunk emitted as one `JSON.parse` (243 KB gzipped). A `.json` fetch would travel as 756 KB: the VPS's Apache `deflate.conf` compresses JavaScript but not `application/json` (checked 2026-12-01). The build uses relative asset URLs, so `deploy.ps1` needs no subpath flag; its server-specific settings live in the gitignored `deploy.local.ps1`, so the repository can be public. The address update waits 300 ms after the last change because browsers throttle rapid `history.replaceState` calls (known browser behaviour; the limits were not measured here).
