/**
 * Great-circle distance, bearings and the short and long paths. Bearings
 * and distances are checked against d3's azimuthal equidistant projection,
 * an independent implementation: centred on home, it puts each place in the
 * direction of its bearing, at its angular distance from the centre.
 */

import { describe, test, expect } from "vitest";
import { geoAzimuthalEquidistant, geoDistance } from "d3-geo";
import { DEG } from "../src/geo/coords.js";
import {
  CIRCUMFERENCE_KM,
  EARTH_RADIUS_KM,
  initialBearingDeg,
  pathsBetween,
  samplePathLine,
} from "../src/geo/greatCircle.js";

const W1AW = { lat: 41.7148, lon: -72.7272 };
const SYDNEY = { lat: -33.8688, lon: 151.2093 };
const toLonLat = (place) => [place.lon, place.lat];

// Unit-scale azimuthal projection centred on `center`: a place's screen
// offset has length = angular distance in radians, direction = bearing.
function bearingAndAngleOnAzimuthalMap(center, lonLat) {
  const projection = geoAzimuthalEquidistant()
    .rotate([-center.lon, -center.lat])
    .scale(1)
    .translate([0, 0]);
  const [x, y] = projection(lonLat);
  return {
    bearingDeg: (Math.atan2(x, -y) / DEG + 360) % 360,
    angleRad: Math.hypot(x, y),
  };
}

describe("distance and bearing", () => {
  test("a quarter of the equator is 10,007.5 km, due east", () => {
    const origin = { lat: 0, lon: 0 };
    const quarterEast = { lat: 0, lon: 90 };
    const { short } = pathsBetween(origin, quarterEast);
    expect(short.distanceKm).toBeCloseTo(10007.5, 1);
    expect(short.bearingDeg).toBeCloseTo(90, 9);
  });

  test("due north, south and west", () => {
    expect(initialBearingDeg({ lat: 10, lon: 20 }, { lat: 40, lon: 20 })).toBeCloseTo(0, 9);
    expect(initialBearingDeg({ lat: 10, lon: 20 }, { lat: -40, lon: 20 })).toBeCloseTo(180, 9);
    expect(initialBearingDeg({ lat: 0, lon: 0 }, { lat: 0, lon: -30 })).toBeCloseTo(270, 9);
  });

  test("agree with where the azimuthal projection puts the place", () => {
    const onMap = bearingAndAngleOnAzimuthalMap(W1AW, [SYDNEY.lon, SYDNEY.lat]);
    const { short } = pathsBetween(W1AW, SYDNEY);
    expect(short.bearingDeg).toBeCloseTo(onMap.bearingDeg, 6);
    expect(short.distanceKm).toBeCloseTo(onMap.angleRad * EARTH_RADIUS_KM, 3);
  });
});

describe("short and long paths", () => {
  const paths = pathsBetween(W1AW, SYDNEY);

  test("the long path is the rest of the circle, leaving and returning the opposite way", () => {
    expect(paths.short.distanceKm + paths.long.distanceKm).toBeCloseTo(CIRCUMFERENCE_KM, 6);
    expect((paths.long.bearingDeg - paths.short.bearingDeg + 360) % 360).toBeCloseTo(180, 9);
    expect((paths.long.returnBearingDeg - paths.short.returnBearingDeg + 360) % 360).toBeCloseTo(
      180,
      9,
    );
    expect(paths.short.returnBearingDeg).toBeCloseTo(initialBearingDeg(SYDNEY, W1AW), 9);
  });

  test("the long path's line leaves home along the long-path bearing", () => {
    // Its middle point lies on the long path, half of it away from home.
    const middle = paths.long.line.coordinates[1];
    const onMap = bearingAndAngleOnAzimuthalMap(W1AW, middle);
    expect(onMap.bearingDeg).toBeCloseTo(paths.long.bearingDeg, 6);
    expect(onMap.angleRad * EARTH_RADIUS_KM).toBeCloseTo(paths.long.distanceKm / 2, 3);
  });

  test("the lines run from home to the target", () => {
    for (const { line } of [paths.short, paths.long]) {
      expect(line.coordinates.at(0)).toEqual([W1AW.lon, W1AW.lat]);
      expect(line.coordinates.at(-1)).toEqual([SYDNEY.lon, SYDNEY.lat]);
    }
  });

  test("are sampled end to end, a degree or less apart", () => {
    for (const { line, distanceKm } of [paths.short, paths.long]) {
      const points = samplePathLine(line, 1);
      expect(points.at(0)).toEqual(W1AW);
      expect(points.at(-1).lat).toBeCloseTo(SYDNEY.lat, 9);
      expect(points.at(-1).lon).toBeCloseTo(SYDNEY.lon, 9);
      const gapsDeg = points
        .slice(1)
        .map((point, i) => geoDistance(toLonLat(points[i]), toLonLat(point)) / DEG);
      expect(Math.max(...gapsDeg)).toBeLessThanOrEqual(1);
      // Evenly spaced: the gaps add up to the path, with none to spare.
      const pathDeg = distanceKm / EARTH_RADIUS_KM / DEG;
      expect(gapsDeg.reduce((sum, gap) => sum + gap)).toBeCloseTo(pathDeg, 6);
      expect(points.length).toBeLessThanOrEqual(Math.ceil(pathDeg) + 2);
    }
    // The long path's samples pass its far-side point.
    const farSide = paths.long.line.coordinates[1];
    const longPoints = samplePathLine(paths.long.line, 1);
    const nearestRad = Math.min(...longPoints.map((point) => geoDistance(toLonLat(point), farSide)));
    expect(nearestRad).toBeLessThan(1e-9);
  });

  test("the same place has no path", () => {
    expect(pathsBetween(W1AW, { ...W1AW })).toBeNull();
  });

  test("from home's antipode every bearing leads there", () => {
    const antipode = { lat: -W1AW.lat, lon: W1AW.lon + 180 };
    const { short, long } = pathsBetween(W1AW, antipode);
    for (const path of [short, long]) {
      expect(path.bearingDeg).toBeNull();
      expect(path.returnBearingDeg).toBeNull();
      expect(path.line).toBeNull();
      expect(path.distanceKm).toBeCloseTo(CIRCUMFERENCE_KM / 2, 3);
    }
  });
});
