/**
 * The `?iso=` URL parameter and minute arithmetic.
 */

import { describe, test, expect } from "vitest";
import {
  formatIsoDate,
  formatIsoParam,
  parseIsoDate,
  parseIsoParam,
  parseTimeOfDay,
  floorToMinute,
  addMinutes,
  utcMinuteOfDay,
  withUtcMinuteOfDay,
  utcDaysBetween,
  utcDayOfYear,
  daysInUtcYear,
  withUtcDayOfYear,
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

describe("typed date and time", () => {
  test("shows a date as year, month, day", () => {
    expect(formatIsoDate(new Date("2026-09-08T22:14:00Z"))).toBe("2026-09-08");
    expect(formatIsoDate(new Date("2026-12-31T23:59:00Z"))).toBe("2026-12-31");
    expect(formatIsoDate(new Date(Date.parse("0050-06-01T12:00:00Z")))).toBe("0050-06-01");
  });

  test("reads a date with dashes, loosely, or as eight digits", () => {
    for (const typed of ["2026-09-08", " 2026-9-8 ", "20260908"]) {
      expect(parseIsoDate(typed)?.toISOString()).toBe("2026-09-08T00:00:00.000Z");
    }
    expect(parseIsoDate("2028-02-29")?.toISOString()).toBe("2028-02-29T00:00:00.000Z");
    expect(parseIsoDate("0050-06-01")?.toISOString()).toBe("0050-06-01T00:00:00.000Z");
    expect(parseIsoDate(formatIsoDate(new Date("2026-11-30T22:14:00Z")))?.toISOString()).toBe(
      "2026-11-30T00:00:00.000Z",
    );
  });

  test("refuses what is not a real date", () => {
    for (const bad of ["", "2026-11-31", "2027-02-29", "2026-13-01", "2026-00-10", "2026-09", "09/08/2026", "2026908", "tomorrow"]) {
      expect(parseIsoDate(bad)).toBeNull();
    }
  });

  test("reads a time of day with or without its colon", () => {
    expect(parseTimeOfDay("08:25")).toBe(8 * 60 + 25);
    expect(parseTimeOfDay(" 8:25 ")).toBe(8 * 60 + 25);
    expect(parseTimeOfDay("0825")).toBe(8 * 60 + 25);
    expect(parseTimeOfDay("825")).toBe(8 * 60 + 25);
    expect(parseTimeOfDay("00:00")).toBe(0);
    expect(parseTimeOfDay("23:59")).toBe(1439);
  });

  test("refuses what is not a time of day", () => {
    for (const bad of ["", "24:00", "12:60", "8", "08:5", "08:25 AM", "8.25", "noon"]) {
      expect(parseTimeOfDay(bad)).toBeNull();
    }
  });
});

describe("UTC dates", () => {
  test("utcDaysBetween counts calendar dates, not 24-hour spans", () => {
    const lateEvening = new Date("2026-12-01T23:59:00Z");
    expect(utcDaysBetween(lateEvening, new Date("2026-12-02T00:01:00Z"))).toBe(1);
    expect(utcDaysBetween(lateEvening, new Date("2026-12-01T00:00:00Z"))).toBe(0);
    expect(utcDaysBetween(lateEvening, new Date("2026-11-30T23:59:00Z"))).toBe(-1);
  });

  test("day of the year, from 0 on 1 January to the year's last day", () => {
    expect(utcDayOfYear(new Date("2026-01-01T00:00:00Z"))).toBe(0);
    expect(utcDayOfYear(new Date("2026-03-01T12:00:00Z"))).toBe(59);
    expect(utcDayOfYear(new Date("2026-12-31T23:59:00Z"))).toBe(364);
    expect(utcDayOfYear(new Date("2028-03-01T12:00:00Z"))).toBe(60);
    expect(utcDayOfYear(new Date("2028-12-31T23:59:00Z"))).toBe(365);
  });

  test("daysInUtcYear knows leap years, years 0-99 included", () => {
    const days = (text) => daysInUtcYear(new Date(text));
    expect(days("2026-12-12T14:23:00Z")).toBe(365);
    expect(days("2028-02-29T14:23:00Z")).toBe(366);
    expect(days("2100-06-01T00:00:00Z")).toBe(365);
    // Year 0 is a leap year and 1900, which Date.UTC() would read it as, is not.
    expect(days("0000-06-01T00:00:00Z")).toBe(366);
  });

  test("withUtcDayOfYear keeps the year and the time of day", () => {
    const t = new Date("2028-12-12T14:23:00Z");
    expect(withUtcDayOfYear(t, 0).toISOString()).toBe("2028-01-01T14:23:00.000Z");
    expect(withUtcDayOfYear(t, 59).toISOString()).toBe("2028-02-29T14:23:00.000Z");
    expect(withUtcDayOfYear(t, 365).toISOString()).toBe("2028-12-31T14:23:00.000Z");
    expect(withUtcDayOfYear(t, utcDayOfYear(t))).toEqual(t);
  });
});
