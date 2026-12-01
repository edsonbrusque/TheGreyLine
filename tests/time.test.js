/**
 * The `?iso=` URL parameter and minute arithmetic.
 */

import { describe, test, expect } from "vitest";
import {
  formatIsoParam,
  parseIsoParam,
  floorToMinute,
  addMinutes,
  utcMinuteOfDay,
  withUtcMinuteOfDay,
  utcDaysBetween,
} from "../src/time/timeParams.js";

describe("?iso= parameter", () => {
  test("formats in UTC to the minute", () => {
    expect(formatIsoParam(new Date("2026-11-30T22:14:59Z"))).toBe("20261130T2214");
    expect(formatIsoParam(new Date("2026-01-02T03:04:00Z"))).toBe("20260102T0304");
  });

  test("parses what it formats", () => {
    expect(parseIsoParam("20261130T2214")?.toISOString()).toBe(
      "2026-11-30T22:14:00.000Z",
    );
  });

  test("rejects impossible dates and malformed text", () => {
    for (const bad of [null, "", "20261131T1200", "20261130T2400", "2026113T1200", "20261130 2214"]) {
      expect(parseIsoParam(bad)).toBeNull();
    }
  });
});

describe("minute arithmetic", () => {
  const t = new Date("2026-11-30T22:14:37.250Z");

  test("floorToMinute drops seconds", () => {
    expect(floorToMinute(t).toISOString()).toBe("2026-11-30T22:14:00.000Z");
  });

  test("addMinutes crosses day boundaries", () => {
    expect(addMinutes(floorToMinute(t), 120).toISOString()).toBe(
      "2026-12-01T00:14:00.000Z",
    );
  });

  test("minute of day and back", () => {
    expect(utcMinuteOfDay(t)).toBe(22 * 60 + 14);
    expect(withUtcMinuteOfDay(t, 0).toISOString()).toBe("2026-11-30T00:00:00.000Z");
    expect(withUtcMinuteOfDay(t, 1439).toISOString()).toBe("2026-11-30T23:59:00.000Z");
  });

  test("withUtcMinuteOfDay keeps years 0-99", () => {
    const year50 = new Date(Date.parse("0050-06-01T12:00:00Z"));
    expect(withUtcMinuteOfDay(year50, 60).toISOString()).toBe("0050-06-01T01:00:00.000Z");
  });
});

describe("UTC dates", () => {
  test("utcDaysBetween counts calendar dates, not 24-hour spans", () => {
    const lateEvening = new Date("2026-12-01T23:59:00Z");
    expect(utcDaysBetween(lateEvening, new Date("2026-12-02T00:01:00Z"))).toBe(1);
    expect(utcDaysBetween(lateEvening, new Date("2026-12-01T00:00:00Z"))).toBe(0);
    expect(utcDaysBetween(lateEvening, new Date("2026-11-30T23:59:00Z"))).toBe(-1);
  });
});
