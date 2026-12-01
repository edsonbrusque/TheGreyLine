/**
 * Local time at a place: the zone from tz-lookup, the clock and offset from
 * the Intl time-zone data (summer time included).
 */

import { describe, test, expect } from "vitest";
import { loadTimeZones, timeZoneAt } from "../src/time/timeZone.js";
import { formatTimeInZone } from "../src/ui/format.js";

describe("time zone at a place", () => {
  test("is unknown until the zone data loads", async () => {
    expect(timeZoneAt({ lat: 40.71, lon: -74.01 })).toBeNull();
    await loadTimeZones();
    expect(timeZoneAt({ lat: 40.71, lon: -74.01 })).toBe("America/New_York");
    expect(timeZoneAt({ lat: -33.87, lon: 151.21 })).toBe("Australia/Sydney");
    expect(timeZoneAt({ lat: -33.92, lon: 18.42 })).toBe("Africa/Johannesburg");
  });
});

describe("clock in a time zone", () => {
  test("follows summer time", () => {
    expect(formatTimeInZone(new Date("2026-01-15T12:00:00Z"), "America/New_York")).toBe(
      "Thu 15 Jan 07:00 (UTC−5)",
    );
    expect(formatTimeInZone(new Date("2026-07-15T12:00:00Z"), "America/New_York")).toBe(
      "Wed 15 Jul 08:00 (UTC−4)",
    );
    expect(formatTimeInZone(new Date("2026-12-01T00:00:00Z"), "Australia/Sydney")).toBe(
      "Tue 1 Dec 11:00 (UTC+11)",
    );
  });

  test("shows half-hour and zero offsets", () => {
    expect(formatTimeInZone(new Date("2026-12-01T00:00:00Z"), "Asia/Kolkata")).toBe(
      "Tue 1 Dec 05:30 (UTC+5:30)",
    );
    expect(formatTimeInZone(new Date("2026-12-01T00:00:00Z"), "UTC")).toBe(
      "Tue 1 Dec 00:00 (UTC)",
    );
    expect(formatTimeInZone(new Date("2026-12-01T00:00:00Z"), "Asia/Kathmandu")).toBe(
      "Tue 1 Dec 05:45 (UTC+5:45)",
    );
  });
});
