/**
 * Great-circle paths between two places: distance, bearings, and the short
 * and long path as lines d3 draws on any projection.
 *
 * The Earth is a sphere of mean radius 6371 km here, the usual choice for
 * beam headings; distances on the WGS84 ellipsoid differ by up to about 0.5%.
 */

import { geoDistance, geoInterpolate } from "d3-geo";
import { DEG, normalizeLongitude } from "./coords.js";

export const EARTH_RADIUS_KM = 6371;
export const CIRCUMFERENCE_KM = 2 * Math.PI * EARTH_RADIUS_KM;

// Below this angular separation (radians, about 6 mm on the ground) two
// places count as one, or as exact antipodes.
const SAME_POINT_RAD = 1e-9;

const toLonLat = (place) => [place.lon, place.lat];

/** Initial short-path bearing from `from` towards `to`, degrees clockwise from north in [0, 360). */
export function initialBearingDeg(from, to) {
  const lat1 = from.lat * DEG;
  const lat2 = to.lat * DEG;
  const deltaLon = (to.lon - from.lon) * DEG;
  const y = Math.sin(deltaLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLon);
  return normalizeBearing(Math.atan2(y, x) / DEG);
}

function normalizeBearing(deg) {
  return ((deg % 360) + 360) % 360;
}

/**
 * The latitude of (lat, lon) about `pole` ({ lat, lon }), in degrees: 90°
 * less the arc between them. About the subsolar point it is the Sun's
 * altitude, about the geomagnetic pole the geomagnetic latitude.
 */
export function latitudeAboutPoleDeg(lat, lon, pole) {
  const sine =
    Math.sin(lat * DEG) * Math.sin(pole.lat * DEG) +
    Math.cos(lat * DEG) * Math.cos(pole.lat * DEG) * Math.cos((lon - pole.lon) * DEG);
  // Clamped: rounding can carry the sine past ±1.
  return Math.asin(Math.max(-1, Math.min(1, sine))) / DEG;
}

/**
 * Points along a path's `line` (from pathsBetween) at most `stepDeg` of arc
 * apart, evenly spaced along each of its segments, both ends included, as
 * { lat, lon }.
 */
export function samplePathLine(line, stepDeg) {
  const [first, ...rest] = line.coordinates;
  const points = [{ lat: first[1], lon: first[0] }];
  let from = first;
  for (const to of rest) {
    const count = Math.max(1, Math.ceil(geoDistance(from, to) / DEG / stepDeg));
    const along = geoInterpolate(from, to);
    for (let i = 1; i <= count; i++) {
      const [lon, lat] = along(i / count);
      points.push({ lat, lon });
    }
    from = to;
  }
  return points;
}

/**
 * The short and long path from `home` to `target`, or null when they are
 * the same place. Each path has `bearingDeg` (leaving home),
 * `returnBearingDeg` (leaving the target towards home), `distanceKm` and
 * `line` (a GeoJSON LineString). From home's exact antipode every bearing
 * leads there, so the bearings and lines are null and only the distance
 * stands.
 */
export function pathsBetween(home, target) {
  const angle = geoDistance(toLonLat(home), toLonLat(target));
  if (angle < SAME_POINT_RAD) {
    return null;
  }
  const shortKm = angle * EARTH_RADIUS_KM;
  const longKm = CIRCUMFERENCE_KM - shortKm;
  if (Math.PI - angle < SAME_POINT_RAD) {
    const anyWay = { bearingDeg: null, returnBearingDeg: null, line: null };
    return { short: { ...anyWay, distanceKm: shortKm }, long: { ...anyWay, distanceKm: longKm } };
  }

  const bearing = initialBearingDeg(home, target);
  const returnBearing = initialBearingDeg(target, home);
  // d3 joins consecutive points by their shorter arc, so the long path goes
  // through the point opposite the short path's middle: both of its halves
  // are then shorter than 180°.
  const [midLon, midLat] = geoInterpolate(toLonLat(home), toLonLat(target))(0.5);
  const farSide = [normalizeLongitude(midLon + 180), -midLat];
  return {
    short: {
      bearingDeg: bearing,
      returnBearingDeg: returnBearing,
      distanceKm: shortKm,
      line: { type: "LineString", coordinates: [toLonLat(home), toLonLat(target)] },
    },
    long: {
      bearingDeg: normalizeBearing(bearing + 180),
      returnBearingDeg: normalizeBearing(returnBearing + 180),
      distanceKm: longKm,
      line: { type: "LineString", coordinates: [toLonLat(home), farSide, toLonLat(target)] },
    },
  };
}
