/**
 * Display formatting for times. The app shows UTC first, local time second.
 */

const pad2 = (n) => String(n).padStart(2, "0");

const UTC_DAY_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const LOCAL_DAY_FORMAT = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

const UTC_DAY_MONTH_FORMAT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

/** "22:14" in UTC. */
export function formatUtcTime(date) {
  return date.toISOString().slice(11, 16);
}

/** "Mon, 30 Nov 2026". */
export function formatUtcDay(date) {
  return UTC_DAY_FORMAT.format(date);
}

/** "Mon 30 Nov 17:14 (UTC−5)" in the browser's time zone. */
export function formatLocal(date) {
  const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  return `${LOCAL_DAY_FORMAT.format(date)} ${time} (${formatUtcOffset(date)})`;
}

/** The browser's offset from UTC at `date`: "UTC", "UTC−5", "UTC+5:30". */
function formatUtcOffset(date) {
  const offsetMinutes = -date.getTimezoneOffset();
  if (offsetMinutes === 0) {
    return "UTC";
  }
  const sign = offsetMinutes > 0 ? "+" : "−";
  const hours = Math.floor(Math.abs(offsetMinutes) / 60);
  const minutes = Math.abs(offsetMinutes) % 60;
  return `UTC${sign}${hours}${minutes ? ":" + pad2(minutes) : ""}`;
}

/** "20 Mar 14:46 UTC" for the season button tooltips. */
export function formatUtcShort(date) {
  return `${UTC_DAY_MONTH_FORMAT.format(date)} ${formatUtcTime(date)} UTC`;
}

/** An angle to one decimal with a true minus sign: "−3.2°". */
export function formatDegrees(value) {
  const rounded = value.toFixed(1);
  // A small negative rounds to "-0.0"; zero carries no sign.
  return `${rounded === "-0.0" ? "0.0" : rounded.replace("-", "−")}°`;
}
