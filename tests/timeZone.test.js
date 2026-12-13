/**
 * Local time at a place: the zone from tz-lookup, the clock and offset from
 * the Intl time-zone data (summer time included).
 */

import { describe, test, expect } from "vitest";
import { loadTimeZones, timeZoneAt } from "../src/time/timeZone.js";
import {
  formatTimeInZone,
  formatUtcDay,
  formatUtcDayMonth,
  formatUtcShort,
  longestTimeInZoneLength,
} from "../src/ui/format.js";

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

  test("writes every month in three letters, as the UTC dates do", () => {
    const september = new Date("2026-09-30T12:00:00Z");
    expect(formatTimeInZone(september, "UTC")).toBe("Wed 30 Sep 12:00 (UTC)");
    expect(formatUtcDay(september)).toBe("Wed, 30 Sep 2026");
    expect(formatUtcShort(september)).toBe("30 Sep 12:00 UTC");
    expect(formatUtcDay(new Date("2026-06-01T00:00:00Z"))).toBe("Mon, 1 Jun 2026");
    const months = Array.from({ length: 12 }, (_, month) =>
      formatUtcDayMonth(new Date(Date.UTC(2026, month, 15))).slice(3),
    );
    expect(months.join(" ")).toBe("Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec");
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

  test("knows the longest text a zone's clock takes in a year", () => {
    // London's summer offset is the longer one; Sydney's summer is in January.
    expect(longestTimeInZoneLength(2026, "Europe/London")).toBe("Wed 30 Sep 23:02 (UTC+1)".length);
    expect(longestTimeInZoneLength(2026, "Australia/Sydney")).toBe(
      "Wed 30 Dec 09:02 (UTC+11)".length,
    );
    for (const zone of ["Europe/London", "America/New_York", "Asia/Kolkata", "Australia/Sydney", "UTC"]) {
      let longestSeen = 0;
      for (let day = 0; day < 365; day++) {
        const text = formatTimeInZone(new Date(Date.UTC(2026, 0, 1 + day, 12)), zone);
        longestSeen = Math.max(longestSeen, text.length);
      }
      expect(longestSeen).toBe(longestTimeInZoneLength(2026, zone));
    }
  });
});
