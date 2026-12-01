# The Grey Line

A day, night and greyline world map for radio amateurs.

The Grey Line shows where it is day, twilight and night anywhere on Earth, now or at any moment you choose, along with the points where the Sun and the Moon are overhead and your own station. It is built for the radio amateur's interest in the terminator: low-band signals travel well along the greyline, and it matters when your station and a distant one sit in it together.

It runs entirely in the browser, with no account, API key or map tiles. The map, the shading and the astronomy are computed on the page.

![The Grey Line: world map with civil, nautical and astronomical twilight bands, the Sun and Moon overhead points, and the time, home and Sun/Moon panels](docs/screenshot.png)

**Live (in development):** <https://edsonbrusque.com/thegreyline/>

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
npm test
pwsh ./deploy.ps1    # test, build, publish and verify; needs deploy.local.ps1 (see deploy.local.example.ps1)
```

## Usage

- **Time.** The map follows the clock until you change the time: type a UTC date or time, drag the slider, use the jump buttons (10 minutes to 4 weeks) or jump to an equinox or solstice. A chosen time goes into the address (`?iso=20261130T2214`, UTC), so the view can be shared. **Now** goes back to following the clock.
- **Home.** Type a Maidenhead locator (`FN31pr`) or a latitude and longitude (`41.71, -72.73`), or use **Pick on map**. Home is saved in this browser only.
- **The map.** Point at any place to read its position, locator, Sun altitude and light. The shading starts at official sunset (Sun 0.833° below the horizon), then civil twilight to −6°, nautical to −12°, astronomical to −18°, then night.

## More

- [CLAUDE.md](CLAUDE.md): architecture, conventions and commands
- [TODO.md](TODO.md): the plan and pending work
- [CHANGELOG.md](CHANGELOG.md): changes between versions

## Credits and license

[MIT](LICENSE) © 2026 Edson Brusque.

Coastlines and borders: [Natural Earth](https://www.naturalearthdata.com/) (public domain), via `world-atlas`. Sun and Moon positions: [Astronomy Engine](https://github.com/cosinekitty/astronomy) (MIT). Projections: `d3-geo`; map data decoding: `topojson-client` (both ISC). The page footer links to `third-party-licenses.txt`, the build's list of bundled libraries and their licenses; Astronomy Engine's notice, which that list cannot include, stays in the JavaScript bundle.
