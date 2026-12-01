/**
 * Best times: each place's bands over the span, the greyline windows the two
 * share, and how much of each path lies dark. The bands are checked against
 * the sun times, which the astronomy tests check against timeanddate.com.
 */

import { describe, test, expect } from "vitest";
import {
  SLOT_MINUTES,
  SPAN_HOURS,
  bandIntervals,
  bestTimes,
  greylineWindowFrom,
  greylineWindows,
  minuteToShow,
  pathDarkness,
  pathSamples,
} from "../src/astro/bestTimes.js";
import { subsolarPoint } from "../src/astro/subpoints.js";
import { sunTimes } from "../src/astro/sunTimes.js";
import { BANDS, SUNSET_ALTITUDE_DEG, sunAltitudeDeg } from "../src/astro/twilight.js";
import { pathsBetween } from "../src/geo/greatCircle.js";
import { floorToMinute, MS_PER_HOUR, MS_PER_MINUTE } from "../src/time/timeParams.js";

const W1AW = { lat: 41.7148, lon: -72.7272 };
// At home's antipode the Sun's altitude is home's, negated.
const W1AW_ANTIPODE = { lat: -W1AW.lat, lon: W1AW.lon + 180 };
const TOKYO = { lat: 35.6762, lon: 139.6503 };
const TROMSO = { lat: 69.6489, lon: 18.9551 };
const START = new Date("2026-12-01T00:00:00Z");
const END = new Date(START.getTime() + SPAN_HOURS * MS_PER_HOUR);
// Two searches from different starts converge on the same instant to well
// within this.
const SAME_INSTANT_MS = 1000;

const hour = (hours) => new Date(START.getTime() + hours * MS_PER_HOUR);
const band = (key) => BANDS.find((entry) => entry.key === key);

// Contiguous intervals from [key, endHour] pairs, the first from hour 0.
function intervals(...parts) {
  let from = 0;
  return parts.map(([key, to]) => {
    const interval = { band: band(key), start: hour(from), end: hour(to) };
    from = to;
    return interval;
  });
}

function expectContiguous(list, start, end) {
  expect(list.at(0).start).toEqual(start);
  expect(list.at(-1).end).toEqual(end);
  list.slice(1).forEach((interval, i) => {
    expect(interval.start).toEqual(list[i].end);
    expect(interval.band).not.toBe(list[i].band);
  });
}

describe("bands over the span", () => {
  test("W1AW steps through every band, at its sun times", () => {
    const list = bandIntervals(W1AW, START, END);
    expectContiguous(list, START, END);
    expect(list.slice(0, 9).map((interval) => interval.band.key)).toEqual([
      "night",
      "astronomical",
      "nautical",
      "civil",
      "day",
      "civil",
      "nautical",
      "astronomical",
      "night",
    ]);
    const { rows } = sunTimes(W1AW, new Date("2026-12-01T15:00:00Z"));
    const sunrise = rows.find((row) => row.band.key === "day").morning;
    const civilDusk = rows.find((row) => row.band.key === "civil").evening;
    expect(Math.abs(list[4].start - sunrise)).toBeLessThan(SAME_INSTANT_MS);
    expect(Math.abs(list[5].end - civilDusk)).toBeLessThan(SAME_INSTANT_MS);
  });

  test("Tromsø in polar night never reaches day", () => {
    const list = bandIntervals(TROMSO, START, END);
    expectContiguous(list, START, END);
    expect(list.map((interval) => interval.band.key)).not.toContain("day");
    expect(list.map((interval) => interval.band.key)).toContain("civil");
  });
});

describe("greyline windows", () => {
  test("are where both places are in civil twilight at once", () => {
    const home = intervals(["day", 1], ["civil", 3], ["nautical", 48]);
    const target = intervals(["nautical", 2], ["civil", 4], ["day", 48]);
    expect(greylineWindows(home, target)).toEqual([{ start: hour(2), end: hour(3) }]);
  });

  test("need more than a touch", () => {
    const home = intervals(["day", 1], ["civil", 2], ["nautical", 48]);
    const touching = intervals(["nautical", 2], ["civil", 3], ["day", 48]);
    const apart = intervals(["nautical", 5], ["civil", 6], ["day", 48]);
    expect(greylineWindows(home, touching)).toEqual([]);
    expect(greylineWindows(home, apart)).toEqual([]);
  });

  test("W1AW's dusk meets Tokyo's dawn, from W1AW's sunset to Tokyo's sunrise", () => {
    const { windows } = bestTimes(W1AW, TOKYO, hour(15));
    const first = windows.find((span) => span.start > hour(15));
    expect(first).toMatchObject({ homeTwilight: "dusk", targetTwilight: "dawn" });
    expect(first.showAt).toEqual(floorToMinute(new Date((first.start.getTime() + first.end.getTime()) / 2)));
    const sunset = sunTimes(W1AW, hour(15)).rows[0].evening;
    const sunrise = sunTimes(TOKYO, first.end).rows[0].morning;
    expect(Math.abs(first.start - sunset)).toBeLessThan(SAME_INSTANT_MS);
    expect(Math.abs(first.end - sunrise)).toBeLessThan(SAME_INSTANT_MS);
  });

  test("are whole where one runs over the start of the span", () => {
    // Denver's dusk and dawn on the equator at 84° E meet over 00:00 UTC.
    const denver = { lat: 39.74, lon: -104.99 };
    const target = { lat: 0, lon: 84 };
    const spanStart = hour(24);
    const across = (result) =>
      result.windows.find((span) => span.start < spanStart && span.end > spanStart);
    const seenFromAfter = across(bestTimes(denver, target, hour(36)));
    const seenFromBefore = across(bestTimes(denver, target, hour(12)));
    expect(Math.abs(seenFromAfter.start - seenFromBefore.start)).toBeLessThan(SAME_INSTANT_MS);
    expect(Math.abs(seenFromAfter.end - seenFromBefore.end)).toBeLessThan(SAME_INSTANT_MS);
  });
});

describe("stepping through the greyline windows", () => {
  const step = (time, direction) => greylineWindowFrom(W1AW, TOKYO, time, direction);
  const sameWindow = (a, b) => expect(Math.abs(a.start - b.start)).toBeLessThan(SAME_INSTANT_MS);

  test("next and previous move a window at a time, past the span either way", () => {
    const first = step(hour(15), +1);
    expect(first.start.toISOString()).toMatch(/^2026-12-01T21:/);
    const second = step(first.showAt, +1);
    expect(second.start.toISOString()).toMatch(/^2026-12-02T21:/);
    sameWindow(step(second.showAt, -1), first);
    expect(step(hour(15), -1).start.toISOString()).toMatch(/^2026-11-30T21:/);
  });

  test("lead out of the window the time is in, either way", () => {
    const first = step(hour(15), +1);
    const inside = new Date(first.start.getTime() + MS_PER_MINUTE);
    expect(step(inside, +1).start.toISOString()).toMatch(/^2026-12-02T21:/);
    expect(step(inside, -1).start.toISOString()).toMatch(/^2026-11-30T21:/);
  });

  test("land inside a window, a short one included", () => {
    const at = (time) => new Date(`2026-12-01T${time}Z`);
    // The middle's minute, as the app floors times.
    expect(minuteToShow(at("21:21:30"), at("21:32:10"))).toEqual(at("21:26:00"));
    // 21:30:10 to 21:31:40: the middle's minute, 21:30, is before the start.
    expect(minuteToShow(at("21:30:10"), at("21:31:40"))).toEqual(at("21:31:00"));
    // No whole minute inside: the middle's, just before the start.
    expect(minuteToShow(at("21:30:10"), at("21:30:40"))).toEqual(at("21:30:00"));
  });

  test("find none where the two ends are never in the greyline together", () => {
    expect(greylineWindowFrom(W1AW, W1AW_ANTIPODE, hour(15), +1)).toBeNull();
    expect(greylineWindowFrom(W1AW, W1AW_ANTIPODE, hour(15), -1)).toBeNull();
  });
});

describe("path darkness", () => {
  // At 2026-11-30 22:14 UTC the Sun is overhead at about 21.8° S, 156.3° W
  // (see the astronomy tests), so it is midnight near 21.8° N, 23.7° E.
  const SLOT_START = new Date("2026-11-30T22:09:00Z"); // a slot centred on 22:14
  const oneSlot = (home, target) =>
    pathDarkness(
      pathSamples(pathsBetween(home, target)),
      SLOT_START,
      new Date(SLOT_START.getTime() + SLOT_MINUTES * MS_PER_MINUTE),
    );

  test("is all of a path near midnight, none of one near noon", () => {
    const [nearMidnight] = oneSlot({ lat: 20, lon: 20 }, { lat: 24, lon: 28 });
    expect(nearMidnight.short).toBe(1);
    expect(nearMidnight.long).toBeGreaterThan(0);
    expect(nearMidnight.long).toBeLessThan(1);
    const [nearNoon] = oneSlot({ lat: -20, lon: -150 }, { lat: -24, lon: -160 });
    expect(nearNoon.short).toBe(0);
  });

  test("covers the span in slots", () => {
    const slots = pathDarkness(pathSamples(pathsBetween(W1AW, TOKYO)), START, END);
    expect(slots).toHaveLength((SPAN_HOURS * 60) / SLOT_MINUTES);
    expect(slots.at(0).start).toEqual(START);
    expect(slots.at(-1).end).toEqual(END);
    slots.slice(1).forEach((slot, i) => expect(slot.start).toEqual(slots[i].end));
  });

  test("is not given from home's antipode, where every way is a path", () => {
    expect(pathSamples(pathsBetween(W1AW, W1AW_ANTIPODE))).toBeNull();
    expect(bestTimes(W1AW, W1AW_ANTIPODE, START)).toMatchObject({ darkness: null, reach: null });
  });

  // The shares come from dot products; the altitudes they stand for agree.
  test("matches the Sun's altitude along the path", () => {
    const [slot] = oneSlot(W1AW, TOKYO);
    const subsolar = subsolarPoint(new Date(SLOT_START.getTime() + (SLOT_MINUTES / 2) * MS_PER_MINUTE));
    const points = pathSamples(pathsBetween(W1AW, TOKYO)).short;
    const dark = points.filter(
      ({ lat, lon }) => sunAltitudeDeg(lat, lon, subsolar) < SUNSET_ALTITUDE_DEG,
    );
    expect(slot.short).toBe(dark.length / points.length);
  });
});

test("best times are kept for the shown UTC day, and none for home itself", () => {
  const morning = bestTimes(W1AW, TOKYO, hour(6));
  expect(morning.start).toEqual(START);
  expect(morning.end).toEqual(END);
  expect(bestTimes(W1AW, TOKYO, hour(23))).toBe(morning);
  expect(bestTimes(W1AW, TOKYO, hour(24)).start).toEqual(hour(24));
  expect(bestTimes(W1AW, { ...W1AW }, hour(6))).toBeNull();
});
