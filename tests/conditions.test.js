/**
 * Space weather: NOAA's files read and made usable, geomagnetic latitude,
 * and NOAA's storm effects on a path. The test data are entries from NOAA's
 * files as served on 2026-12-01; fetch is stubbed, so no test reaches NOAA.
 */

import { afterEach, beforeEach, describe, test, expect, vi } from "vitest";
import { bestTimes } from "../src/astro/bestTimes.js";
import { HF_EFFECTS, stormEffectOnPath } from "../src/conditions/scales.js";
import {
  fetchConditions,
  kpAt,
  parseFlux,
  parseKp,
  parseScales,
  parseXray,
} from "../src/conditions/swpc.js";
import { geomagneticLatitude } from "../src/geo/geomagnetic.js";

const FLUX = [{ flux: 102, time_tag: "2026-11-30T20:00:00" }];
const KP = [
  { time_tag: "2026-12-01T15:00:00", kp: 1.33, observed: "observed", noaa_scale: null },
  { time_tag: "2026-12-01T18:00:00", kp: 0.67, observed: "estimated", noaa_scale: null },
  { time_tag: "2026-12-01T21:00:00", kp: 1.33, observed: "estimated", noaa_scale: null },
  { time_tag: "2026-12-03T21:00:00", kp: 3.33, observed: "predicted", noaa_scale: null },
  { time_tag: "2026-12-04T00:00:00", kp: 4.67, observed: "predicted", noaa_scale: "G1" },
];
const SCALES = {
  0: {
    DateStamp: "2026-12-01",
    TimeStamp: "19:19:00",
    R: { Scale: "0", Text: "none", MinorProb: null, MajorProb: null },
    S: { Scale: "0", Text: "none", Prob: null },
    G: { Scale: "0", Text: "none" },
  },
  1: {
    DateStamp: "2026-12-01",
    TimeStamp: "19:19:00",
    R: { Scale: null, Text: null, MinorProb: "5", MajorProb: "1" },
    S: { Scale: null, Text: null, Prob: "1" },
    G: { Scale: "0", Text: "none" },
  },
};
const XRAY = [
  {
    time_tag: "2026-12-01T19:17:00Z",
    satellite: 18,
    current_class: "B4.4",
    begin_time: "2026-12-01T17:10:00Z",
    max_class: "C1.2",
    end_time: "2026-12-01T17:36:00Z",
  },
];
const FILES = {
  "products/summary/10cm-flux.json": FLUX,
  "products/noaa-planetary-k-index-forecast.json": KP,
  "products/noaa-scales.json": SCALES,
  "json/goes/primary/xray-flares-latest.json": XRAY,
};
const SERVICE_URL = "https://services.swpc.noaa.gov/";

const utc = (text) => new Date(`${text}Z`);

describe("NOAA's files", () => {
  test("give the latest flux", () => {
    expect(parseFlux(FLUX)).toEqual({ sfu: 102, time: utc("2026-11-30T20:00:00") });
    expect(parseFlux([])).toBeNull();
    expect(parseFlux({ error: "?" })).toBeNull();
  });

  test("give Kp in 3-hour slots, with how it was found and the G level", () => {
    const slots = parseKp(KP);
    expect(slots).toHaveLength(KP.length);
    expect(slots[1]).toEqual({
      start: utc("2026-12-01T18:00:00"),
      end: utc("2026-12-01T21:00:00"),
      kp: 0.67,
      kind: "estimated",
      gLevel: 0,
    });
    expect(slots.at(-1)).toMatchObject({ kp: 4.67, kind: "predicted", gLevel: 1 });
  });

  test("skip Kp entries they cannot use", () => {
    const slots = parseKp([
      ...KP.slice(0, 1),
      { time_tag: "2026-12-01T18:00:00", kp: null, observed: "observed", noaa_scale: null },
      { time_tag: "soon", kp: 2, observed: "observed", noaa_scale: null },
      { time_tag: "2026-12-01T18:00:00", kp: 2, observed: "guessed", noaa_scale: null },
    ]);
    expect(slots).toHaveLength(1);
    expect(parseKp([])).toBeNull();
  });

  test("give the R, S and G levels now, and the X-ray class", () => {
    expect(parseScales(SCALES)).toEqual({ R: 0, S: 0, G: 0 });
    expect(parseScales({ ...SCALES, 0: { ...SCALES[0], G: { Scale: null } } })).toBeNull();
    expect(parseXray(XRAY)).toBe("B4.4");
    expect(parseXray([{ ...XRAY[0], current_class: "" }])).toBeNull();
  });
});

describe("the Kp slot for a time", () => {
  const slots = parseKp(KP);

  test("holds its start and not its end", () => {
    expect(kpAt(slots, utc("2026-12-01T18:00:00")).kp).toBe(0.67);
    expect(kpAt(slots, utc("2026-12-01T20:59:00")).kp).toBe(0.67);
    expect(kpAt(slots, utc("2026-12-01T21:00:00")).kp).toBe(1.33);
  });

  test("is none outside NOAA's slots, or without them", () => {
    expect(kpAt(slots, utc("2026-12-01T14:59:00"))).toBeNull();
    expect(kpAt(slots, utc("2026-12-02T12:00:00"))).toBeNull();
    expect(kpAt(null, utc("2026-12-01T18:00:00"))).toBeNull();
  });
});

describe("reading NOAA", () => {
  beforeEach(() => {
    // A failed file is logged; keep the test output clean.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // fetch answering each file from `files` (path → body), 404 for the rest.
  function stubNoaa(files) {
    const fetch = vi.fn(async (url) => {
      const path = url.slice(SERVICE_URL.length);
      return path in files ? Response.json(files[path]) : new Response("", { status: 404 });
    });
    vi.stubGlobal("fetch", fetch);
    return fetch;
  }

  test("asks NOAA's data service for each file, with a time limit", async () => {
    const fetch = stubNoaa(FILES);
    const conditions = await fetchConditions();
    expect(fetch.mock.calls.map(([url]) => url).sort()).toEqual(
      Object.keys(FILES).map((path) => SERVICE_URL + path).sort(),
    );
    expect(fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
    expect(conditions.flux.sfu).toBe(102);
    expect(conditions.kp).toHaveLength(KP.length);
    expect(conditions.scales.G).toBe(0);
    expect(conditions.xray).toBe("B4.4");
    expect(conditions.readAt).toBeInstanceOf(Date);
  });

  test("keeps the files that came when another fails", async () => {
    const { "products/noaa-scales.json": _, ...others } = FILES;
    stubNoaa(others);
    const conditions = await fetchConditions();
    expect(conditions.scales).toBeNull();
    expect(conditions.flux.sfu).toBe(102);
  });

  test("keeps a file's last value through a failed reading, for up to an hour", async () => {
    stubNoaa(FILES);
    const first = await fetchConditions();
    const { "products/noaa-planetary-k-index-forecast.json": _, ...withoutKp } = FILES;
    stubNoaa(withoutKp);
    const second = await fetchConditions(first);
    expect(second.kp).toBe(first.kp);
    expect(second.readTimes.kp).toBe(first.readTimes.kp);
    expect(second.readTimes.flux).toBe(second.readAt);
    const hourAgo = new Date(second.readAt - 60 * 60_000);
    const third = await fetchConditions({ ...second, readTimes: { ...second.readTimes, kp: hourAgo } });
    expect(third.kp).toBeNull();
  });

  test("gives none when NOAA cannot be reached, or answers what is no JSON", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await fetchConditions()).toMatchObject({ flux: null, kp: null, scales: null, xray: null });
    vi.stubGlobal("fetch", async () => new Response("<html>", { status: 200 }));
    expect(await fetchConditions()).toMatchObject({ flux: null, kp: null, scales: null, xray: null });
  });
});

// The formula is latitudeAboutPoleDeg's, tested as the Sun's altitude in
// the astronomy tests; here, that the pole is IGRF-14's for 2025.
test("geomagnetic latitude is 90° at 80.79° N, 72.76° W", () => {
  expect(geomagneticLatitude(80.79, -72.76)).toBeCloseTo(90, 1);
});

describe("storm effects on a path", () => {
  const W1AW = { lat: 41.7148, lon: -72.7272 };
  const TOKYO = { lat: 35.6762, lon: 139.6503 };
  const DAY = new Date("2026-12-01T00:00:00Z");
  const polar = bestTimes(W1AW, TOKYO, DAY).reach.short;
  const equatorial = bestTimes({ lat: 0, lon: 0 }, { lat: 0, lon: 60 }, DAY).reach.short;

  test("a polar path reaches high geomagnetic latitudes, an equatorial one does not", () => {
    expect(polar).toBeGreaterThan(55);
    // The equator is never more than the dipole's tilt, about 9°, from the geomagnetic equator.
    expect(equatorial).toBeLessThan(10);
  });

  test("start at G2, there only for paths past 55° geomagnetic", () => {
    expect(stormEffectOnPath(0, polar)).toBeNull();
    expect(stormEffectOnPath(1, polar)).toBeNull();
    expect(stormEffectOnPath(2, polar)).toBe(HF_EFFECTS.G[2]);
    expect(stormEffectOnPath(2, equatorial)).toBeNull();
    expect(stormEffectOnPath(2, undefined)).toBeNull();
  });

  test("reach every path from G3", () => {
    expect(stormEffectOnPath(3, equatorial)).toBe(HF_EFFECTS.G[3]);
    expect(stormEffectOnPath(5, undefined)).toBe(HF_EFFECTS.G[5]);
  });
});
