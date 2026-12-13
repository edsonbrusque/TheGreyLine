/**
 * Display formatting for times, angles and distances. The app shows UTC
 * first, local time second.
 */

const KM_PER_MILE = 1.609344;

const pad2 = (n) => String(n).padStart(2, "0");
const WHOLE_NUMBER = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

// The months as the app writes them, three letters each, as the day slider
// and the season buttons do. Not Intl's: its British English has "Sept".
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const UTC_WEEKDAY_FORMAT = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short" });

// One formatter per time zone (undefined: the browser's), built on first use.
const zoneFormats = new Map();
// The longest date and time formatTimeInZone() writes before the offset:
// two digits in the day.
const LONGEST_ZONE_TIME = "Wed 30 Sep 22:02";

/** "22:14" in UTC. */
export function formatUtcTime(date) {
  // Not sliced from toISOString(): years outside 0-9999 lengthen its date part.
  return `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
}

/** "Mon, 30 Nov 2026". */
export function formatUtcDay(date) {
  return `${UTC_WEEKDAY_FORMAT.format(date)}, ${formatUtcDayMonth(date)} ${date.getUTCFullYear()}`;
}

/**
 * "Mon 30 Nov 17:14 (UTC−5)": the clock at `date` in the IANA time zone
 * `timeZone` ("America/New_York"), or in the browser's when it is omitted.
 */
export function formatTimeInZone(date, timeZone) {
  const part = Object.fromEntries(
    zoneFormat(timeZone)
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  );
  // Intl writes the offset "GMT-5", "GMT+5:30" or "GMT"; the app writes UTC and a true minus.
  const offset = part.timeZoneName.replace("GMT", "UTC").replace("-", "−");
  // The month comes as its number, to be written as the app writes months;
  // beside a numbered month Intl pads the day ("01"), which the app does not.
  const month = MONTHS[Number(part.month) - 1];
  return `${part.weekday} ${Number(part.day)} ${month} ${part.hour}:${part.minute} (${offset})`;
}

/**
 * The most characters formatTimeInZone() writes for a time in `year` in
 * `timeZone` (the browser's when omitted): its longest date and time, with
 * the longer of the zone's offsets in January and in July, which differ
 * where summer time is kept ("(UTC)" and "(UTC+1)" in London).
 */
export function longestTimeInZoneLength(year, timeZone) {
  const offsetLengths = [0, 6].map((month) => {
    const text = formatTimeInZone(new Date(Date.UTC(year, month, 1)), timeZone);
    return text.length - text.lastIndexOf("(");
  });
  return `${LONGEST_ZONE_TIME} `.length + Math.max(...offsetLengths);
}

function zoneFormat(timeZone) {
  let format = zoneFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZoneName: "shortOffset",
    });
    zoneFormats.set(timeZone, format);
  }
  return format;
}

/** "20 Mar" in UTC. */
export function formatUtcDayMonth(date) {
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** "20 Mar 14:46 UTC". */
export function formatUtcShort(date) {
  return `${formatUtcDayMonth(date)} ${formatUtcTime(date)} UTC`;
}

/** A Kp slot's value as NOAA writes it, then how it was found unless measured: "4.67, predicted". */
export function formatKp({ kp, kind }) {
  return kind === "observed" ? kp.toFixed(2) : `${kp.toFixed(2)}, ${kind}`;
}

/** An angle to one decimal with a true minus sign: "−3.2°". */
export function formatDegrees(value) {
  const rounded = value.toFixed(1);
  // A small negative rounds to "-0.0"; zero carries no sign.
  return `${rounded === "-0.0" ? "0.0" : rounded.replace("-", "−")}°`;
}

/** A bearing to the whole degree, "243°"; null (from home's antipode, every way) reads "any". */
export function formatBearing(deg) {
  if (deg === null) {
    return "any";
  }
  return `${Math.round(deg) % 360}°`;
}

/** "16,215 km". */
export function formatKm(km) {
  return `${WHOLE_NUMBER.format(km)} km`;
}

/** A distance given in km, in miles: "10,075 mi". */
export function formatMiles(km) {
  return `${WHOLE_NUMBER.format(km / KM_PER_MILE)} mi`;
}
