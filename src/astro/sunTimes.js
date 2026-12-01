/**
 * Sunrise, sunset and twilight times at a place, for one local solar day
 * or any other span.
 *
 * Each time is when the Sun's centre crosses an edge from BANDS: the same
 * geometric altitudes the map is shaded by, so a listed sunrise is the
 * minute the map's day edge passes the place.
 */

import * as Astronomy from "astronomy-engine";
import { BANDS, sunAltitudeDeg } from "./twilight.js";
import { DEG_PER_HOUR, subsolarPoint } from "./subpoints.js";
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, startOfUtcDay } from "../time/timeParams.js";

const RISING = +1;
const SETTING = -1;
const SEARCH_DAYS = 1;
// The Sun crosses an altitude the same way at most about once a day, so a
// search for the next crossing restarts this long after the last one,
// clear of the search's own tolerance.
const RESTART_AFTER_MS = MS_PER_MINUTE;
// The times depend only on the place and its local day, but the page asks
// for them every frame of a slider drag: a handful covers home, the target
// and a day either side.
const CACHE_SIZE = 8;
const cache = new Map();

// Every band has a lower edge except night.
const EDGE_BANDS = BANDS.filter((band) => Number.isFinite(band.above));

/**
 * The local solar day at `place` containing `date`, from one local mean
 * midnight (UTC + lon/15 h) to the next. `start` is that midnight as an
 * instant; `localDate` is the day's calendar date, held as midnight UTC of
 * that date so the UTC formatters print it.
 */
export function localSolarDay(place, date) {
  const offsetMs = (place.lon / DEG_PER_HOUR) * MS_PER_HOUR;
  const localDate = startOfUtcDay(new Date(date.getTime() + offsetMs));
  return { start: new Date(localDate.getTime() - offsetMs), localDate };
}

/**
 * Sun times in the local solar day at `place` ({ lat, lon }) containing
 * `date`: { localDate, rows }, with `localDate` as in localSolarDay. `rows`
 * holds each band edge's crossings, brightest first, as
 * { band, morning, evening, allDay }:
 * - `band` is the BANDS entry whose lower edge it is: day for sunrise and
 *   sunset, civil for civil dawn and dusk, and so on;
 * - `morning` and `evening` are the rising and setting crossings as Dates,
 *   or null when the Sun does not cross that way that day;
 * - `allDay` is null, or, when there is neither crossing, "above" or
 *   "below": where the Sun stays all day.
 * Results are cached and shared, so callers must not change them.
 */
export function sunTimes(place, date) {
  const { start, localDate } = localSolarDay(place, date);
  const key = `${place.lat},${place.lon},${start.getTime()}`;
  let result = cache.get(key);
  if (!result) {
    if (cache.size >= CACHE_SIZE) {
      cache.clear();
    }
    result = { localDate, rows: findCrossings(place, start) };
    cache.set(key, result);
  }
  return result;
}

/**
 * Every crossing of a BANDS edge at `place` from `start` to `end` (Dates),
 * in time order, as { date, band, rising }: `band` is the BANDS entry whose
 * lower edge the Sun crosses, `rising` whether it crosses upwards. Found by
 * the same search as sunTimes(), so the two agree.
 */
export function sunCrossings(place, start, end) {
  const observer = new Astronomy.Observer(place.lat, place.lon, 0);
  const crossings = [];
  for (const band of EDGE_BANDS) {
    for (const direction of [RISING, SETTING]) {
      let from = start;
      while (from < end) {
        const date = findCrossing(observer, direction, from, (end - from) / MS_PER_DAY, band.above);
        if (!date || date >= end) {
          break;
        }
        crossings.push({ date, band, rising: direction === RISING });
        from = new Date(date.getTime() + RESTART_AFTER_MS);
      }
    }
  }
  return crossings.sort((a, b) => a.date - b.date);
}

function findCrossings(place, start) {
  const observer = new Astronomy.Observer(place.lat, place.lon, 0);
  const startAltitude = sunAltitudeDeg(place.lat, place.lon, subsolarPoint(start));
  return EDGE_BANDS.map((band) => {
    const morning = findCrossing(observer, RISING, start, SEARCH_DAYS, band.above);
    const evening = findCrossing(observer, SETTING, start, SEARCH_DAYS, band.above);
    let allDay = null;
    if (!morning && !evening) {
      allDay = startAltitude >= band.above ? "above" : "below";
    }
    return { band, morning, evening, allDay };
  });
}

// The first time from `start`, within `days`, that the Sun crosses
// `altitudeDeg` in `direction`, or null.
function findCrossing(observer, direction, start, days, altitudeDeg) {
  const event = Astronomy.SearchAltitude(
    Astronomy.Body.Sun,
    observer,
    direction,
    start,
    days,
    altitudeDeg,
  );
  return event ? event.date : null;
}
