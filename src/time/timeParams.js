/**
 * Time helpers: the `?iso=` URL parameter, dates and times as typed,
 * minute, day and day-of-year arithmetic and the solstice/equinox
 * shortcuts. All times are handled as UTC.
 */

import * as Astronomy from "astronomy-engine";

const HOURS_PER_DAY = 24;
export const MINUTES_PER_HOUR = 60;
export const MINUTES_PER_DAY = HOURS_PER_DAY * MINUTES_PER_HOUR;
export const MS_PER_MINUTE = 60_000;
export const MS_PER_HOUR = MINUTES_PER_HOUR * MS_PER_MINUTE;
export const MS_PER_DAY = HOURS_PER_DAY * MS_PER_HOUR;

// YYYYMMDDTHHMM in UTC, the same form timeanddate.com uses for its maps.
const ISO_PARAM_PATTERN = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})$/;

/** Formats a Date as the `?iso=` value, e.g. "20261130T2214" (UTC, minutes). */
export function formatIsoParam(date) {
  // "2026-11-30T22:14:59.000Z" -> "2026-11-30T22:14" -> "20261130T2214"
  return date.toISOString().slice(0, 16).replace(/[-:]/g, "");
}

/** Parses an `?iso=` value into a Date, or null when it is not a real UTC time. */
export function parseIsoParam(text) {
  const match = ISO_PARAM_PATTERN.exec(text ?? "");
  if (!match) {
    return null;
  }
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute));
  // Date.UTC rolls 31 Nov into 1 Dec; reject anything that did not round-trip.
  if (formatIsoParam(date) !== match[0]) {
    return null;
  }
  return date;
}

// A date as typed: "2026-09-08", "2026-9-8", or "20260908" from a keypad
// with digits only.
const TYPED_DATE_PATTERN = /^(\d{4})(?:-(\d{1,2})-(\d{1,2})|(\d{2})(\d{2}))$/;
// A time of day as typed: "08:25", "8:25", or "0825" and "825".
const TYPED_TIME_PATTERN = /^(\d{1,2}):?(\d{2})$/;

/** A Date's UTC date as the date field shows it: "2026-09-08". */
export function formatIsoDate(date) {
  const pad = (value, length) => String(value).padStart(length, "0");
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1, 2)}-${pad(date.getUTCDate(), 2)}`;
}

/**
 * Reads a typed UTC date (see TYPED_DATE_PATTERN) as the Date of its
 * midnight, or null when the text is not a real date.
 */
export function parseIsoDate(text) {
  const match = TYPED_DATE_PATTERN.exec(text.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2] ?? match[4]);
  const day = Number(match[3] ?? match[5]);
  // Set on a copy of year 2000, as Date.UTC() would read years 0-99 as
  // 1900-1999. It rolls 31 Nov into 1 Dec; such a date is refused.
  const date = new Date(Date.UTC(2000, 0, 1));
  date.setUTCFullYear(year, month - 1, day);
  const isReal = date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isReal ? date : null;
}

/**
 * Reads a typed time of day (see TYPED_TIME_PATTERN) as minutes since
 * midnight (0-1439), or null when the text is not one.
 */
export function parseTimeOfDay(text) {
  const match = TYPED_TIME_PATTERN.exec(text.trim());
  if (!match) {
    return null;
  }
  const [hour, minute] = match.slice(1).map(Number);
  if (hour >= HOURS_PER_DAY || minute >= MINUTES_PER_HOUR) {
    return null;
  }
  return hour * MINUTES_PER_HOUR + minute;
}

/** Drops seconds and milliseconds: the app steps time in whole minutes. */
export function floorToMinute(date) {
  return new Date(Math.floor(date.getTime() / MS_PER_MINUTE) * MS_PER_MINUTE);
}

export function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * MS_PER_MINUTE);
}

/** Minutes since 00:00 UTC of the same day (0-1439). */
export function utcMinuteOfDay(date) {
  return date.getUTCHours() * MINUTES_PER_HOUR + date.getUTCMinutes();
}

/** Midnight UTC at the start of `date`'s UTC day. */
export function startOfUtcDay(date) {
  // Floored arithmetically: Date.UTC() would read years 0-99 as 1900-1999.
  return new Date(Math.floor(date.getTime() / MS_PER_DAY) * MS_PER_DAY);
}

/** UTC calendar days from `from`'s date to `to`'s: 1 when `to` is on the next UTC date. */
export function utcDaysBetween(from, to) {
  return (startOfUtcDay(to) - startOfUtcDay(from)) / MS_PER_DAY;
}

/** The same UTC day as `date`, at `minuteOfDay` minutes past midnight. */
export function withUtcMinuteOfDay(date, minuteOfDay) {
  return new Date(startOfUtcDay(date).getTime() + minuteOfDay * MS_PER_MINUTE);
}

/** UTC days since 1 January of `date`'s UTC year (0-364, or 365 in a leap year). */
export function utcDayOfYear(date) {
  return utcDaysBetween(startOfUtcYear(date), date);
}

/** How many days `date`'s UTC year has: 365 or 366. */
export function daysInUtcYear(date) {
  const start = startOfUtcYear(date);
  const nextStart = new Date(start);
  nextStart.setUTCFullYear(start.getUTCFullYear() + 1);
  return utcDaysBetween(start, nextStart);
}

/** The same UTC year and time of day as `date`, `dayOfYear` days after 1 January. */
export function withUtcDayOfYear(date, dayOfYear) {
  return new Date(date.getTime() + (dayOfYear - utcDayOfYear(date)) * MS_PER_DAY);
}

// Midnight UTC on 1 January of `date`'s UTC year. Set on a copy, as
// Date.UTC() would read years 0-99 as 1900-1999.
function startOfUtcYear(date) {
  const start = startOfUtcDay(date);
  start.setUTCMonth(0, 1);
  return start;
}

/** Equinoxes and solstices of a year, in calendar order, as { label, shortLabel, date }. */
export function seasonsOfYear(year) {
  const seasons = Astronomy.Seasons(year);
  return [
    { label: "March equinox", shortLabel: "Mar equinox", date: seasons.mar_equinox.date },
    { label: "June solstice", shortLabel: "Jun solstice", date: seasons.jun_solstice.date },
    { label: "September equinox", shortLabel: "Sep equinox", date: seasons.sep_equinox.date },
    { label: "December solstice", shortLabel: "Dec solstice", date: seasons.dec_solstice.date },
  ];
}
