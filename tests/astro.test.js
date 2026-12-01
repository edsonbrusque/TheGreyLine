/**
 * Sun/Moon sub-points, seasons and twilight bands, checked against
 * timeanddate.com's Day and Night map for 2026-11-30 22:14 UTC
 * (worldclock/sunearth.html?iso=20261130T2214), which gives positions to the
 * arc-minute and season times to the minute.
 */

import { describe, test, expect } from "vitest";
import {
  subsolarPoint,
  sublunarPoint,
  moonPhase,
} from "../src/astro/subpoints.js";
import {
  sunAltitudeDeg,
  bandForAltitude,
  SUNSET_ALTITUDE_DEG,
} from "../src/astro/twilight.js";
import { seasonsOfYear } from "../src/time/timeParams.js";

const REFERENCE_TIME = new Date("2026-11-30T22:14:00Z");
const ARCMINUTE = 1 / 60;
// timeanddate rounds to whole arc-minutes; allow that plus a little.
const POSITION_TOLERANCE_DEG = 2 * ARCMINUTE;
const SEASON_TOLERANCE_MS = 2 * 60_000;

function degreesMinutes(degrees, minutes, sign) {
  return sign * (degrees + minutes / 60);
}

describe("sub-points against timeanddate.com", () => {
  test("subsolar point is 21° 45′ S, 156° 18′ W", () => {
    const sun = subsolarPoint(REFERENCE_TIME);
    expect(Math.abs(sun.lat - degreesMinutes(21, 45, -1))).toBeLessThan(
      POSITION_TOLERANCE_DEG,
    );
    expect(Math.abs(sun.lon - degreesMinutes(156, 18, -1))).toBeLessThan(
      POSITION_TOLERANCE_DEG,
    );
  });

  test("sublunar point is 8° 57′ N, 112° 47′ E", () => {
    const moon = sublunarPoint(REFERENCE_TIME);
    expect(Math.abs(moon.lat - degreesMinutes(8, 57, 1))).toBeLessThan(
      POSITION_TOLERANCE_DEG,
    );
    expect(Math.abs(moon.lon - degreesMinutes(112, 47, 1))).toBeLessThan(
      POSITION_TOLERANCE_DEG,
    );
  });

  test("moon phase is a fraction with a waxing flag", () => {
    const phase = moonPhase(REFERENCE_TIME);
    expect(phase.fraction).toBeGreaterThanOrEqual(0);
    expect(phase.fraction).toBeLessThanOrEqual(1);
    expect(typeof phase.waxing).toBe("boolean");
  });
});

describe("seasons", () => {
  // Measured: March -24 s, June +60 s, September +99 s, December +22 s.
  test("2026 equinoxes and solstices match timeanddate.com within two minutes", () => {
    const expected = [
      "2026-03-20T14:46:00Z",
      "2026-06-21T08:24:00Z",
      "2026-09-23T00:04:00Z",
      "2026-12-21T20:50:00Z",
    ];
    const seasons = seasonsOfYear(2026);
    expect(seasons.map((s) => s.label)).toEqual([
      "March equinox",
      "June solstice",
      "September equinox",
      "December solstice",
    ]);
    seasons.forEach((season, i) => {
      const diff = Math.abs(season.date.getTime() - Date.parse(expected[i]));
      expect(diff).toBeLessThan(SEASON_TOLERANCE_MS);
    });
  });
});

describe("sun altitude and bands", () => {
  const subsolar = { lat: -21.75, lon: -156.3 };

  test("90° at the subsolar point, -90° at its antipode", () => {
    expect(sunAltitudeDeg(subsolar.lat, subsolar.lon, subsolar)).toBeCloseTo(90, 6);
    expect(sunAltitudeDeg(21.75, 23.7, subsolar)).toBeCloseTo(-90, 6);
  });

  test("0° a quarter of the globe away", () => {
    expect(sunAltitudeDeg(subsolar.lat + 90, subsolar.lon, subsolar)).toBeCloseTo(0, 6);
  });

  test("band edges", () => {
    expect(bandForAltitude(10).key).toBe("day");
    expect(bandForAltitude(SUNSET_ALTITUDE_DEG).key).toBe("day");
    expect(bandForAltitude(-0.84).key).toBe("civil");
    expect(bandForAltitude(-6).key).toBe("civil");
    expect(bandForAltitude(-6.01).key).toBe("nautical");
    expect(bandForAltitude(-12.01).key).toBe("astronomical");
    expect(bandForAltitude(-18.01).key).toBe("night");
    expect(bandForAltitude(-90).key).toBe("night");
  });
});
