/**
 * Band evidence from WSPR: on how many of the last WSPR_DAYS days spots
 * joined two areas in each UTC half-hour, band by band, read from
 * wspr.live's copy of the WSPRnet database (https://wspr.live/). Any page
 * may query it: it answers with Access-Control-Allow-Origin: * (checked
 * 2026-12-01). Its terms allow projects free to everyone and
 * non-commercial, and it asks that every query be limited by time and band.
 */

import { pathsBetween } from "../geo/greatCircle.js";
import { latLonToLocator, locatorToLatLon } from "../geo/maidenhead.js";
import {
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  utcDaysBetween,
  utcMinuteOfDay,
} from "../time/timeParams.js";
import { asText, fetchParsed } from "./fetchParsed.js";

const QUERY_URL = "https://db1.wspr.live/?query=";
export const WSPR_DAYS = 7;
// The counts cover the last week, so an hour-old reading is still good;
// with none to show yet, a failed reading is tried again sooner.
export const BANDS_REFRESH_MS = MS_PER_HOUR;
export const BANDS_RETRY_MS = 15 * MS_PER_MINUTE;
const SLOT_MINUTES = 30;
const SLOT_MS = SLOT_MINUTES * MS_PER_MINUTE;
const SLOTS_PER_DAY = MS_PER_DAY / SLOT_MS;
const SECONDS_PER_DAY = MS_PER_DAY / 1000;
// A half-hour tested on fewer days says too little to show.
const MIN_TESTED_DAYS = 3;
// The steps for a path heard: in thirds of the days it was tested.
const HEARD_STEPS = 3;
// Each area reaches MAX_RADIUS_KM from its grid square's centre, or a
// quarter of the way to the other area's centre when that is less, so a
// spot's length stays within half the path's of it. On a short path it
// still reaches SQUARE_REACH_KM, a square's half-diagonal at the equator,
// so it holds its own end wherever that is in the square; but never past
// halfway, so the two areas never overlap.
export const MAX_RADIUS_KM = 1000;
const OTHER_CENTRE_SHARE = 1 / 4;
const SQUARE_REACH_KM = 125;
const HALFWAY = 1 / 2;
// Locator pairs in a 4-character grid square ("FN31"): the areas' unit.
const SQUARE_PAIRS = 2;
// Kilometres per degree of latitude, rounded down so the band of latitude
// cut first always holds the whole area.
const KM_PER_DEGREE = 110;
// Balloon telemetry sends callsigns no station holds, beginning 0, 1 or Q,
// from locators that move with the balloon.
const BALLOON_CALL = "^[01Q]";

/** The bands shown, by wspr.live's band code (the frequency's leading MHz). */
export const WSPR_BANDS = [
  { code: 1, name: "160 m" },
  { code: 3, name: "80 m" },
  { code: 7, name: "40 m" },
  { code: 10, name: "30 m" },
  { code: 14, name: "20 m" },
  { code: 18, name: "17 m" },
  { code: 21, name: "15 m" },
  { code: 24, name: "12 m" },
  { code: 28, name: "10 m" },
];

/**
 * The two areas whose spots count, from home and the target: { key, a, b,
 * radiusKm }, `a` and `b` the centres of their 4-character grid squares
 * (only these reach wspr.live, never the exact positions) and `key` naming
 * the pair. Null when both are in one square.
 */
export function wsprAreas(home, target) {
  const squares = [home, target].map(({ lat, lon }) => latLonToLocator(lat, lon, SQUARE_PAIRS));
  if (squares[0] === squares[1]) {
    return null;
  }
  const [a, b] = squares.map(locatorToLatLon);
  const centresKm = pathsBetween(a, b).short.distanceKm;
  const shortPathKm = Math.min(SQUARE_REACH_KM, centresKm * HALFWAY);
  return {
    key: squares.join(" "),
    a,
    b,
    radiusKm: Math.min(MAX_RADIUS_KM, Math.max(centresKm * OTHER_CENTRE_SHARE, shortPathKm)),
  };
}

/**
 * The SQL for wspr.live: for each band and UTC half-hour ("slot", 0-47),
 * on how many of the last WSPR_DAYS days (24-hour periods back from now)
 * the path was heard, a spot joining the areas either way, and on how many
 * it was tested, a transmitter in one area heard by anyone while a
 * receiver in the other reported anything. Rows are tab-separated: band,
 * slot, heard, tested; slots with no spot in either area are left out. So
 * are spots dated after now, from a clock set ahead: each would count an
 * eighth day.
 */
export function wsprQuery({ a, b, radiusKm }) {
  const bands = WSPR_BANDS.map(({ code }) => code).join(", ");
  return `SELECT band, slot, countIf(heard) AS heard, countIf(tested) AS tested FROM (
WITH ${inArea("tx", a, radiusKm)} AS txA, ${inArea("rx", a, radiusKm)} AS rxA,
  ${inArea("tx", b, radiusKm)} AS txB, ${inArea("rx", b, radiusKm)} AS rxB
SELECT band, intDiv(toUInt32(now()) - toUInt32(time), ${SECONDS_PER_DAY}) AS day,
  intDiv(toUInt32(time) % ${SECONDS_PER_DAY}, ${SLOT_MS / 1000}) AS slot,
  max((txA AND rxB) OR (txB AND rxA)) AS heard,
  (max(txA) AND max(rxB)) OR (max(txB) AND max(rxA)) AS tested
FROM wspr.rx
WHERE time > now() - INTERVAL ${WSPR_DAYS} DAY AND time <= now() AND band IN (${bands})
  AND NOT match(tx_sign, '${BALLOON_CALL}') AND (txA OR rxA OR txB OR rxB)
GROUP BY band, day, slot)
GROUP BY band, slot FORMAT TSV`;
}

// A spot's transmitter ("tx") or receiver ("rx") inside an area: first in
// its band of latitude, a cheap test that spared wspr.live most of the
// distances (5.4 s of server time without it, 0.6-1.2 s with it, measured
// 2026-12-01), then within its radius. greatCircleDistance takes longitude
// first and gives metres.
function inArea(end, { lat, lon }, radiusKm) {
  const marginDeg = radiusKm / KM_PER_DEGREE;
  const south = (lat - marginDeg).toFixed(3);
  const north = (lat + marginDeg).toFixed(3);
  const metres = Math.round(radiusKm * 1000);
  return (
    `(${end}_lat BETWEEN ${south} AND ${north} AND ` +
    `greatCircleDistance(${end}_lon, ${end}_lat, ${lon.toFixed(3)}, ${lat.toFixed(3)}) < ${metres})`
  );
}

/**
 * wspr.live's answer to wsprQuery() as { [band code]: counts }, each band's
 * counts one { heard, tested } per slot (0 for slots it left out). Null when
 * any row is not a band shown, a slot, and counts with heard <= tested <=
 * WSPR_DAYS.
 */
export function parseBandCounts(text) {
  const bands = Object.fromEntries(
    WSPR_BANDS.map(({ code }) => [
      code,
      Array.from({ length: SLOTS_PER_DAY }, () => ({ heard: 0, tested: 0 })),
    ]),
  );
  for (const line of text.split("\n")) {
    if (!line) {
      continue;
    }
    const fields = line.split("\t");
    const [code, slot, heard, tested] = fields.map(Number);
    const valid =
      fields.length === 4 &&
      Object.hasOwn(bands, code) &&
      Number.isInteger(slot) &&
      slot >= 0 &&
      slot < SLOTS_PER_DAY &&
      Number.isInteger(heard) &&
      Number.isInteger(tested) &&
      heard >= 0 &&
      heard <= tested &&
      tested <= WSPR_DAYS;
    if (!valid) {
      return null;
    }
    bands[code][slot] = { heard, tested };
  }
  return bands;
}

/**
 * Asks wspr.live for the areas' band counts: { readAt, bands }, bands being
 * parseBandCounts' result. When that fails, bands are `previous`'s (an
 * earlier reading for the pair), since a week's counts outlast a retry, or
 * null. Never rejects.
 */
export async function fetchBandCounts(areas, previous = null) {
  const url = QUERY_URL + encodeURIComponent(wsprQuery(areas));
  const bands = await fetchParsed(url, asText, parseBandCounts, "wspr.live");
  return { readAt: new Date(), bands: bands ?? previous?.bands ?? null };
}

/**
 * How often a slot's path was heard, as a step: 0 never, then 1 to
 * HEARD_STEPS by the share of the days it was tested (1 under a third, 2
 * under two thirds, 3 two thirds or more). Null when it was tested on fewer
 * than MIN_TESTED_DAYS days.
 */
export function bandStep({ heard, tested }) {
  if (tested < MIN_TESTED_DAYS) {
    return null;
  }
  if (heard === 0) {
    return 0;
  }
  return 1 + Math.min(HEARD_STEPS - 1, Math.floor((HEARD_STEPS * heard) / tested));
}

/**
 * Whether counts from the last WSPR_DAYS days describe `date`'s UTC day:
 * whether it is within WSPR_DAYS days of `now`'s, either way.
 */
export function wsprDescribesDay(date, now) {
  return Math.abs(utcDaysBetween(now, date)) <= WSPR_DAYS;
}

/**
 * The counts laid over the span from `start` to `end`, the same each day:
 * for each band code, every half-hour in it as { start, end, heard,
 * tested }. `start` falls on a half-hour, as a UTC day's start does.
 */
export function countsOverSpan(counts, start, end) {
  const spans = [];
  for (let time = start.getTime(); time < end; time += SLOT_MS) {
    const from = new Date(time);
    spans.push({ start: from, end: new Date(time + SLOT_MS), slot: slotAt(from) });
  }
  return Object.fromEntries(
    WSPR_BANDS.map(({ code }) => [
      code,
      spans.map(({ slot, ...span }) => ({ ...span, ...counts[code][slot] })),
    ]),
  );
}

/** Each band's { heard, tested } for the half-hour holding `date`, by band code. */
export function countsAt(counts, date) {
  const slot = slotAt(date);
  return Object.fromEntries(WSPR_BANDS.map(({ code }) => [code, counts[code][slot]]));
}

// The slot (0-47) holding `date`'s UTC time of day.
function slotAt(date) {
  return Math.floor(utcMinuteOfDay(date) / SLOT_MINUTES);
}
