/**
 * Sun/Moon sub-points, seasons, twilight bands and sun times. Positions and
 * seasons are checked against timeanddate.com's Day and Night map for
 * 2026-11-30 22:14 UTC (worldclock/sunearth.html?iso=20261130T2214), which
 * gives positions to the arc-minute and season times to the minute; sun
 * times against its sun pages, cited at each test.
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
import { localSolarDay, sunCrossings, sunTimes } from "../src/astro/sunTimes.js";
import { MS_PER_DAY, seasonsOfYear } from "../src/time/timeParams.js";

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

describe("sun times", () => {
  const W1AW = { lat: 41.7148, lon: -72.7272 };
  const TROMSO = { lat: 69.6489, lon: 18.9551 };
  // timeanddate.com gives whole minutes; ours are to the second.
  const SUN_TIME_TOLERANCE_MS = 60_000;

  // Checks each edge's morning and evening crossing against "HH:MM" UTC
  // times on `day` ("YYYY-MM-DD"); null expects no crossing.
  function expectTimes(rows, day, expected) {
    expect(rows.map((row) => row.band.key)).toEqual(Object.keys(expected));
    for (const row of rows) {
      const [morning, evening] = expected[row.band.key];
      for (const [found, time] of [
        [row.morning, morning],
        [row.evening, evening],
      ]) {
        if (time === null) {
          expect(found, row.band.key).toBeNull();
        } else {
          const diff = Math.abs(found.getTime() - Date.parse(`${day}T${time}:00Z`));
          expect(diff, `${row.band.key} ${time}`).toBeLessThan(SUN_TIME_TOLERANCE_MS);
        }
      }
    }
  }

  // timeanddate.com/sun/@41.7148,-72.7272?month=12&year=2026 (local UTC-5),
  // converted to UTC.
  test("W1AW on 1 December 2026 matches timeanddate.com", () => {
    const { rows } = sunTimes(W1AW, new Date("2026-12-01T15:00:00Z"));
    expectTimes(rows, "2026-12-01", {
      day: ["11:58", "21:21"],
      civil: ["11:27", "21:52"],
      nautical: ["10:53", "22:26"],
      astronomical: ["10:19", "23:00"],
    });
    expect(rows.every((row) => row.allDay === null)).toBe(true);
  });

  // timeanddate.com/sun/@69.6489,18.9551?month=12&year=2026 (local UTC+1):
  // "Down, doesn't rise", with civil, nautical and astronomical twilight.
  test("Tromsø on 1 December 2026: polar night, matching timeanddate.com", () => {
    const { rows } = sunTimes(TROMSO, new Date("2026-12-01T12:00:00Z"));
    expectTimes(rows, "2026-12-01", {
      day: [null, null],
      civil: ["07:49", "13:16"],
      nautical: ["06:16", "14:49"],
      astronomical: ["05:00", "16:04"],
    });
    expect(rows[0].allDay).toBe("below");
  });

  test("Tromsø at the June solstice: up all day, never darker than day", () => {
    const { rows } = sunTimes(TROMSO, new Date("2026-06-21T12:00:00Z"));
    expect(rows.map((row) => row.allDay)).toEqual(["above", "above", "above", "above"]);
  });

  test("crossings over a span are the sun times' own", () => {
    const shown = new Date("2026-12-01T15:00:00Z");
    const { start } = localSolarDay(W1AW, shown);
    const crossings = sunCrossings(W1AW, start, new Date(start.getTime() + MS_PER_DAY));
    const expected = sunTimes(W1AW, shown).rows.flatMap(({ band, morning, evening }) => [
      { date: morning, band, rising: true },
      { date: evening, band, rising: false },
    ]);
    expect(crossings).toEqual(expected.sort((a, b) => a.date - b.date));
  });

  test("the local solar day runs between local mean midnights", () => {
    // At 75° W local mean time is UTC-5: 03:00 UTC on 1 Dec is 22:00 on 30 Nov.
    const day = localSolarDay({ lat: 0, lon: -75 }, new Date("2026-12-01T03:00:00Z"));
    expect(day.start.toISOString()).toBe("2026-11-30T05:00:00.000Z");
    expect(day.localDate.toISOString()).toBe("2026-11-30T00:00:00.000Z");
  });
});
