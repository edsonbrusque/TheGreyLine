/**
 * Time helpers: the `?iso=` URL parameter, minute arithmetic and the
 * solstice/equinox shortcuts. All times are handled as UTC.
 */

import * as Astronomy from "astronomy-engine";

export const MS_PER_MINUTE = 60_000;
export const MS_PER_HOUR = 60 * MS_PER_MINUTE;
export const MS_PER_DAY = 24 * MS_PER_HOUR;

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

/** Drops seconds and milliseconds: the app steps time in whole minutes. */
export function floorToMinute(date) {
  return new Date(Math.floor(date.getTime() / MS_PER_MINUTE) * MS_PER_MINUTE);
}

export function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * MS_PER_MINUTE);
}

/** Minutes since 00:00 UTC of the same day (0-1439). */
export function utcMinuteOfDay(date) {
  return date.getUTCHours() * 60 + date.getUTCMinutes();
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
