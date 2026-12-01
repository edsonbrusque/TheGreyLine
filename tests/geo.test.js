/**
 * Maidenhead locators and typed-coordinate parsing.
 */

import { describe, test, expect } from "vitest";
import { locatorToLatLon, latLonToLocator } from "../src/geo/maidenhead.js";
import {
  normalizeLongitude,
  parseLatLon,
  formatAngleDM,
  formatLatLonDM,
} from "../src/geo/coords.js";

describe("Maidenhead locators", () => {
  test("GF15 centres on 34.5° S, 57° W", () => {
    expect(locatorToLatLon("GF15")).toEqual({ lat: -34.5, lon: -57 });
  });

  test("W1AW (41.7148 N, 72.7272 W) is in FN31pr", () => {
    expect(latLonToLocator(41.7148, -72.7272)).toBe("FN31pr");
  });

  test("parsing ignores case and surrounding spaces", () => {
    expect(locatorToLatLon(" fn31PR ")).toEqual(locatorToLatLon("FN31pr"));
  });

  test("accepts 2, 4, 6 and 8 characters only", () => {
    for (const valid of ["FN", "FN31", "FN31pr", "FN31pr41"]) {
      expect(locatorToLatLon(valid)).not.toBeNull();
    }
    for (const invalid of ["", "F", "FN3", "FN31p", "SS00", "FN31yz", "FN31pr4"]) {
      expect(locatorToLatLon(invalid)).toBeNull();
    }
  });

  test("round-trips at every precision", () => {
    const lat = -33.8688;
    const lon = 151.2093;
    const cellSize = [
      [20, 10],
      [2, 1],
      [2 / 24, 1 / 24],
      [2 / 240, 1 / 240],
    ];
    for (let pairs = 1; pairs <= 4; pairs++) {
      const centre = locatorToLatLon(latLonToLocator(lat, lon, pairs));
      expect(Math.abs(centre.lon - lon)).toBeLessThanOrEqual(cellSize[pairs - 1][0] / 2);
      expect(Math.abs(centre.lat - lat)).toBeLessThanOrEqual(cellSize[pairs - 1][1] / 2);
    }
  });

  test("the north-east corner stays inside the grid", () => {
    expect(latLonToLocator(90, 180)).toBe("RR99xx");
    expect(latLonToLocator(-90, -180)).toBe("AA00aa");
  });
});

describe("coordinates", () => {
  test("normalizeLongitude wraps into [-180, 180)", () => {
    expect(normalizeLongitude(190)).toBe(-170);
    expect(normalizeLongitude(-190)).toBe(170);
    expect(normalizeLongitude(180)).toBe(-180);
    expect(normalizeLongitude(-45)).toBe(-45);
  });

  test("parses signed decimals with space, comma or semicolon", () => {
    expect(parseLatLon("-33.87 151.21")).toEqual({ lat: -33.87, lon: 151.21 });
    expect(parseLatLon("-33.87, 151.21")).toEqual({ lat: -33.87, lon: 151.21 });
    expect(parseLatLon("-33.87;151.21")).toEqual({ lat: -33.87, lon: 151.21 });
  });

  test("parses hemisphere letters", () => {
    expect(parseLatLon("33.87S 151.21E")).toEqual({ lat: -33.87, lon: 151.21 });
    expect(parseLatLon("41.7n 72.7w")).toEqual({ lat: 41.7, lon: -72.7 });
    expect(parseLatLon("33.87 S, 151.21 E")).toEqual({ lat: -33.87, lon: 151.21 });
    expect(parseLatLon("33.87° S 151.21° E")).toEqual({ lat: -33.87, lon: 151.21 });
  });

  test("normalises longitude 180 to -180", () => {
    expect(parseLatLon("0 180")).toEqual({ lat: 0, lon: -180 });
  });

  test("rejects out-of-range, misplaced letters and junk", () => {
    expect(parseLatLon("91 0")).toBeNull();
    expect(parseLatLon("0 181")).toBeNull();
    expect(parseLatLon("33.8E 151N")).toBeNull();
    expect(parseLatLon("-33.8S 151E")).toBeNull();
    expect(parseLatLon("FN31")).toBeNull();
    expect(parseLatLon("1 2 3")).toBeNull();
  });

  test("formats degrees and minutes", () => {
    expect(formatAngleDM(-21.75, "N", "S")).toBe("21° 45′ S");
    expect(formatAngleDM(10.9999, "N", "S")).toBe("11° 00′ N");
    expect(formatAngleDM(-0.004, "N", "S")).toBe("0° 00′ N");
    expect(formatLatLonDM(-21.75, -156.3)).toBe("21° 45′ S, 156° 18′ W");
  });
});
