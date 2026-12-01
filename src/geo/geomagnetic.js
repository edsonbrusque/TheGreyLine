/**
 * Geomagnetic latitude, with the Earth's field taken as a dipole at its
 * centre: the latitude about the dipole's north pole. NOAA's space weather
 * scales give how far down the aurora reaches in this latitude.
 */

import { DEG } from "./coords.js";
import { latitudeAboutPoleDeg } from "./greatCircle.js";

// The dipole terms of IGRF-14 at 2025.0, in nT (NOAA NCEI's
// igrf14coeffs.txt). They put the north pole at 80.79° N, 72.76° W, moving
// about 0.04° a year, which is too slowly to matter here.
const IGRF_2025 = { g10: -29350.0, g11: -1410.3, h11: 4545.5 };

// The dipole's axis points along (−g11, −h11, −g10), x towards 0° E and z
// north, at its north pole.
const NORTH_POLE = (() => {
  const { g10, g11, h11 } = IGRF_2025;
  const length = Math.hypot(g10, g11, h11);
  return { lat: Math.asin(-g10 / length) / DEG, lon: Math.atan2(-h11, -g11) / DEG };
})();

/** The geomagnetic latitude of a place, in degrees, north positive. */
export function geomagneticLatitude(lat, lon) {
  return latitudeAboutPoleDeg(lat, lon, NORTH_POLE);
}

/**
 * How near `points` ({ lat, lon }) come to a geomagnetic pole: the highest
 * geomagnetic latitude among them, north or south, in degrees.
 */
export function highestGeomagneticLatitude(points) {
  return Math.max(...points.map(({ lat, lon }) => Math.abs(geomagneticLatitude(lat, lon))));
}
