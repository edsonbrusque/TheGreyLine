/**
 * WSPR band evidence: the areas asked about, the query, wspr.live's answer
 * made usable, and the steps the band rows draw. fetch is stubbed, so no
 * test reaches wspr.live.
 */

import { afterEach, beforeEach, describe, test, expect, vi } from "vitest";
import {
  bandStep,
  countsAt,
  countsOverSpan,
  fetchBandCounts,
  MAX_RADIUS_KM,
  parseBandCounts,
  WSPR_BANDS,
  WSPR_DAYS,
  wsprAreas,
  wsprDescribesDay,
  wsprQuery,
} from "../src/conditions/wspr.js";
import { pathsBetween } from "../src/geo/greatCircle.js";
import { stubFetch } from "./helpers.js";

const W1AW = { lat: 41.714, lon: -72.727 }; // FN31pr
const LONDON = { lat: 51.5, lon: -0.13 }; // IO91wm
const QUERY_URL = "https://db1.wspr.live/?query=";
// Rows as wspr.live answers wsprQuery(): band, slot, heard, tested.
const ANSWER = "1\t0\t6\t7\n1\t17\t0\t7\n14\t47\t2\t5\n";

describe("the areas asked about", () => {
  test("are the centres of each end's 4-character grid square, 1000 km round", () => {
    expect(wsprAreas(W1AW, LONDON)).toEqual({
      key: "FN31 IO91",
      a: { lat: 41.5, lon: -73 },
      b: { lat: 51.5, lon: -1 },
      radiusKm: MAX_RADIUS_KM,
    });
  });

  test.each([
    // Centres 8° of latitude apart (FN31, FN39): a quarter of the way.
    ["8°", { lat: 49.2, lon: -72.5 }, 889.6 / 4],
    // 4° (FN35): a quarter would be 111 km; a square's half-diagonal instead.
    ["4°", { lat: 45.2, lon: -72.5 }, 125],
    // 2° (FN33): the half-diagonal would overlap the other area; halfway.
    ["2°", { lat: 43.2, lon: -72.5 }, 222.4 / 2],
  ])("shrink on a path whose centres are %s apart", (_, target, radiusKm) => {
    expect(wsprAreas(W1AW, target).radiusKm).toBeCloseTo(radiusKm, 0);
  });

  test("hold each end on a short path, even from its square's corner", () => {
    const corner = { lat: 41.99, lon: -73.99 }; // FN31's north-west corner
    const { a, radiusKm } = wsprAreas(corner, { lat: 43.2, lon: -72.5 });
    expect(pathsBetween(corner, a).short.distanceKm).toBeLessThan(radiusKm);
  });

  test("are none when both ends share a square", () => {
    expect(wsprAreas(W1AW, { lat: 41.9, lon: -72.1 })).toBeNull();
  });
});

describe("the query", () => {
  const query = wsprQuery(wsprAreas(W1AW, LONDON));

  test("is limited by time and band, as wspr.live asks", () => {
    expect(query).toContain(`time > now() - INTERVAL ${WSPR_DAYS} DAY AND time <= now()`);
    expect(query).toContain(`band IN (${WSPR_BANDS.map(({ code }) => code).join(", ")})`);
  });

  test("names only the squares' centres, never the exact positions", () => {
    expect(query).toContain("-73.000, 41.500");
    expect(query).not.toMatch(/41\.714|72\.727|0\.130/);
  });

  test("cuts each end to a band of latitude holding the whole area, then by distance", () => {
    const area = new RegExp(
      String.raw`(tx|rx)_lat BETWEEN ([-\d.]+) AND ([-\d.]+) AND ` +
        String.raw`greatCircleDistance\(\1_lon, \1_lat, [-\d.]+, ([-\d.]+)\) < (\d+)`,
      "g",
    );
    const ends = [...query.matchAll(area)];
    expect(ends).toHaveLength(4);
    for (const [, , south, north, lat, metres] of ends) {
      // A degree of latitude is at most 111.2 km on the Earth's mean sphere.
      expect(Number(lat) - Number(south)).toBeGreaterThanOrEqual(Number(metres) / 1000 / 111.2);
      expect(Number(north) - Number(lat)).toBeGreaterThanOrEqual(Number(metres) / 1000 / 111.2);
    }
  });

  test("drops balloon telemetry", () => {
    expect(query).toContain("NOT match(tx_sign, '^[01Q]')");
  });
});

describe("wspr.live's answer", () => {
  test("gives every band shown 48 half-hours, zero where it left a slot out", () => {
    const bands = parseBandCounts(ANSWER);
    expect(Object.keys(bands).map(Number)).toEqual(WSPR_BANDS.map(({ code }) => code));
    for (const counts of Object.values(bands)) {
      expect(counts).toHaveLength(48);
    }
    expect(bands[1][0]).toEqual({ heard: 6, tested: 7 });
    expect(bands[1][17]).toEqual({ heard: 0, tested: 7 });
    expect(bands[14][47]).toEqual({ heard: 2, tested: 5 });
    expect(bands[28][0]).toEqual({ heard: 0, tested: 0 });
  });

  test("may be empty: no station in either area", () => {
    expect(parseBandCounts("")[7][10]).toEqual({ heard: 0, tested: 0 });
  });

  test.each([
    ["an error message", "Code: 62. DB::Exception: Syntax error (SYNTAX_ERROR)\n"],
    ["too few fields", "1\t0\t6\n"],
    ["a band not shown", "50\t0\t1\t2\n"],
    ["a slot past the day", "1\t48\t1\t2\n"],
    ["more days heard than tested", "1\t0\t3\t2\n"],
    ["more days than asked for", `1\t0\t1\t${WSPR_DAYS + 1}\n`],
    ["a fraction", "1\t0\t1.5\t2\n"],
  ])("is refused whole with %s", (_, text) => {
    expect(parseBandCounts(ANSWER + text)).toBeNull();
  });
});

describe("the steps drawn", () => {
  test.each([
    [{ heard: 0, tested: 2 }, null],
    [{ heard: 2, tested: 2 }, null],
    [{ heard: 0, tested: 3 }, 0],
    [{ heard: 2, tested: 7 }, 1],
    [{ heard: 2, tested: 6 }, 2],
    [{ heard: 4, tested: 7 }, 2],
    [{ heard: 4, tested: 6 }, 3],
    [{ heard: 7, tested: 7 }, 3],
  ])("%o is step %s", (count, step) => {
    expect(bandStep(count)).toBe(step);
  });

  test.each([
    ["00:00", 0],
    ["00:29", 0],
    ["00:30", 1],
    ["23:59", 47],
  ])("%s UTC reads half-hour %i", (time, slot) => {
    const counts = parseBandCounts(`28\t${slot}\t1\t3\n`);
    expect(countsAt(counts, new Date(`2026-12-01T${time}:00Z`))[28]).toEqual({ heard: 1, tested: 3 });
  });

  test("repeat each day over a span, half-hour by half-hour", () => {
    const counts = parseBandCounts(ANSWER);
    const start = new Date("2026-12-01T00:00Z");
    const spans = countsOverSpan(counts, start, new Date("2026-12-03T00:00Z"))[1];
    expect(spans).toHaveLength(96);
    expect(spans[0]).toEqual({ start, end: new Date("2026-12-01T00:30Z"), heard: 6, tested: 7 });
    expect(spans[48]).toEqual({
      start: new Date("2026-12-02T00:00Z"),
      end: new Date("2026-12-02T00:30Z"),
      heard: 6,
      tested: 7,
    });
  });

  test.each([
    ["2026-12-08T23:59Z", true],
    ["2026-12-09T00:00Z", false],
    ["2026-11-24T00:00Z", true],
    ["2026-11-23T23:59Z", false],
  ])("describe %s from 1 December: %s", (date, describes) => {
    expect(wsprDescribesDay(new Date(date), new Date("2026-12-01T12:00Z"))).toBe(describes);
  });
});

describe("reading wspr.live", () => {
  const areas = wsprAreas(W1AW, LONDON);

  beforeEach(() => {
    // A failed reading is logged; keep the test output clean.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("sends the query as the only parameter, with a time limit", async () => {
    const fetch = stubFetch(200, ANSWER);
    const { readAt, bands } = await fetchBandCounts(areas);
    const [url, options] = fetch.mock.calls[0];
    expect(url.startsWith(QUERY_URL)).toBe(true);
    expect(decodeURIComponent(url.slice(QUERY_URL.length))).toBe(wsprQuery(areas));
    expect(options.signal).toBeInstanceOf(AbortSignal);
    expect(readAt).toBeInstanceOf(Date);
    expect(bands[1][0]).toEqual({ heard: 6, tested: 7 });
  });

  test.each([
    ["an HTTP error", () => stubFetch(500, "Code: 241. DB::Exception: Memory limit exceeded")],
    ["an unusable answer", () => stubFetch(200, "<html>")],
    [
      "no answer in time",
      () =>
        vi.stubGlobal("fetch", async () => {
          throw new DOMException("", "TimeoutError");
        }),
    ],
  ])("has no counts after %s, and logs it", async (_, stub) => {
    stub();
    expect((await fetchBandCounts(areas)).bands).toBeNull();
    expect(console.error).toHaveBeenCalled();
  });

  test("keeps an earlier reading's counts when it fails", async () => {
    stubFetch(500, "");
    const earlier = { readAt: new Date(0), bands: parseBandCounts(ANSWER) };
    const reading = await fetchBandCounts(areas, earlier);
    expect(reading.bands).toBe(earlier.bands);
    expect(reading.readAt.getTime()).toBeGreaterThan(earlier.readAt.getTime());
  });
});
