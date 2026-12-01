/**
 * Best times to work a target, over the 48 h from the start of the shown UTC
 * day: the day, twilight and night at home and at the target, the windows
 * when both are in the greyline, how much of the short and long path lies
 * dark, and how near each passes to a geomagnetic pole.
 */

import {
  BANDS,
  GREYLINE_BAND_KEY,
  SUNSET_ALTITUDE_DEG,
  bandForAltitude,
  sunAltitudeDeg,
} from "./twilight.js";
import { subsolarPoint } from "./subpoints.js";
import { sunCrossings } from "./sunTimes.js";
import { DEG } from "../geo/coords.js";
import { highestGeomagneticLatitude } from "../geo/geomagnetic.js";
import { pathsBetween, samplePathLine } from "../geo/greatCircle.js";
import {
  floorToMinute,
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  startOfUtcDay,
} from "../time/timeParams.js";

// The shown UTC day and the next: the time slider spans the first, so
// dragging it leaves the span, and so the cached result, in place.
export const SPAN_HOURS = 48;
// Path darkness is sampled once per slot, at its middle, and along the path
// every degree of arc: 288 slots of 360 samples for both paths.
export const SLOT_MINUTES = 10;
const PATH_SAMPLE_DEG = 1;
// How far greylineWindowFrom() looks either way.
export const SEARCH_DAYS = 7;
// Windows are found over a range reaching this far past the times that
// matter: one running over the range's edge would be cut there, its middle
// misplaced. Only polar twilights outlast it.
const PAD_MS = MS_PER_DAY;
// Whether the Sun is rising is read from its altitude this much later.
const TREND_MS = MS_PER_MINUTE;
// sin() of the day edge's altitude: a place below it is dark.
const SIN_DAY_EDGE = Math.sin(SUNSET_ALTITUDE_DEG * DEG);
// A handful covers switching between a few targets.
const CACHE_SIZE = 4;
const cache = new Map();

/**
 * Everything for home and the target ({ lat, lon }) over the SPAN_HOURS from
 * the start of `time`'s UTC day, or null when they are the same place:
 * { start, end, homeBands, targetBands, windows, darkness, reach }. The
 * bands (from bandIntervals) and the windows (as greylineWindowFrom gives
 * them) reach a day past either end of the span, so a window over its edge
 * is whole; the darkness (from pathDarkness) covers the span; the reach is
 * { short, long }, how near each path comes to a geomagnetic pole (from
 * highestGeomagneticLatitude). Darkness and reach are null from home's
 * antipode. Results are cached and shared, so callers must not change them.
 */
export function bestTimes(home, target, time) {
  const start = startOfUtcDay(time);
  const key = `${home.lat},${home.lon},${target.lat},${target.lon},${start.getTime()}`;
  if (!cache.has(key)) {
    if (cache.size >= CACHE_SIZE) {
      cache.clear();
    }
    cache.set(key, computeBestTimes(home, target, start));
  }
  return cache.get(key);
}

function computeBestTimes(home, target, start) {
  const paths = pathsBetween(home, target);
  if (!paths) {
    return null;
  }
  const end = new Date(start.getTime() + SPAN_HOURS * MS_PER_HOUR);
  const from = new Date(start.getTime() - PAD_MS);
  const to = new Date(end.getTime() + PAD_MS);
  const homeBands = bandIntervals(home, from, to);
  const targetBands = bandIntervals(target, from, to);
  const samples = pathSamples(paths);
  return {
    start,
    end,
    homeBands,
    targetBands,
    windows: describeWindows(home, target, homeBands, targetBands),
    darkness: samples && pathDarkness(samples, start, end),
    reach: samples && {
      short: highestGeomagneticLatitude(samples.short),
      long: highestGeomagneticLatitude(samples.long),
    },
  };
}

/**
 * The greyline window to show after `time` (`direction` +1) or before it
 * (-1), within SEARCH_DAYS, or null: { start, end, homeTwilight,
 * targetTwilight, showAt }, with each end's "dawn" or "dusk" and `showAt`
 * from minuteToShow. Next is the first window to start after `time`,
 * previous the last to end by it, so from inside one either way leads to
 * another. Next also passes over a window whose `showAt` is `time`: one
 * holding no whole minute is shown just before its start.
 */
export function greylineWindowFrom(home, target, time, direction) {
  const at = (offsetMs) => new Date(time.getTime() + offsetMs);
  const searchMs = SEARCH_DAYS * MS_PER_DAY;
  // Both ends are searched PAD_MS wide, so a window over either is whole.
  if (direction > 0) {
    const limit = at(searchMs);
    const windows = findWindows(home, target, at(-PAD_MS), at(searchMs + PAD_MS));
    return (
      windows.find((entry) => entry.start > time && entry.showAt > time && entry.start < limit) ??
      null
    );
  }
  const limit = at(-searchMs);
  const windows = findWindows(home, target, at(-searchMs - PAD_MS), at(PAD_MS));
  return windows.findLast((entry) => entry.end <= time && entry.end > limit) ?? null;
}

function findWindows(home, target, from, to) {
  return describeWindows(home, target, bandIntervals(home, from, to), bandIntervals(target, from, to));
}

// greylineWindows, with each end's dawn or dusk and the minute that shows it.
function describeWindows(home, target, homeBands, targetBands) {
  return greylineWindows(homeBands, targetBands).map((span) => {
    const middle = new Date((span.start.getTime() + span.end.getTime()) / 2);
    return {
      ...span,
      homeTwilight: twilightAt(home, middle),
      targetTwilight: twilightAt(target, middle),
      showAt: minuteToShow(span.start, span.end),
    };
  });
}

/**
 * The minute that shows the window from `start` to `end`: its middle,
 * floored as the app's times are, but no earlier than its first whole
 * minute, so a window of a minute or two is not shown before it starts.
 * One holding no whole minute gets its middle's minute, just before it.
 */
export function minuteToShow(start, end) {
  const middle = floorToMinute(new Date((start.getTime() + end.getTime()) / 2));
  const firstWhole = Math.ceil(start.getTime() / MS_PER_MINUTE) * MS_PER_MINUTE;
  return firstWhole < end.getTime() ? new Date(Math.max(middle, firstWhole)) : middle;
}

/**
 * The bands the Sun puts `place` in from `start` to `end`, as contiguous
 * { band, start, end } in time order (`band` an entry of BANDS).
 */
export function bandIntervals(place, start, end) {
  let band = bandForAltitude(sunAltitudeDeg(place.lat, place.lon, subsolarPoint(start)));
  let from = start;
  const intervals = [];
  for (const crossing of sunCrossings(place, start, end)) {
    // Each crossing sets the band outright: rising over a band's lower edge
    // enters that band, setting below it enters the next one down. Should the
    // altitude at `start` disagree with the search by a hair, only the first
    // interval is touched.
    const next = crossing.rising ? crossing.band : BANDS[BANDS.indexOf(crossing.band) + 1];
    if (next === band) {
      continue;
    }
    if (crossing.date > from) {
      intervals.push({ band, start: from, end: crossing.date });
    }
    band = next;
    from = crossing.date;
  }
  intervals.push({ band, start: from, end });
  return intervals;
}

/**
 * The spans when both places are in the greyline band (GREYLINE_BAND_KEY),
 * from their bandIntervals, as { start, end } in time order. Spans that
 * only touch make no window.
 */
export function greylineWindows(homeIntervals, targetIntervals) {
  const inGreyline = ({ band }) => band.key === GREYLINE_BAND_KEY;
  const targetSpans = targetIntervals.filter(inGreyline);
  const windows = [];
  // Each list is in time order and its spans are apart, so the overlaps come out in order.
  for (const homeSpan of homeIntervals.filter(inGreyline)) {
    for (const targetSpan of targetSpans) {
      const start = Math.max(homeSpan.start, targetSpan.start);
      const end = Math.min(homeSpan.end, targetSpan.end);
      if (start < end) {
        windows.push({ start: new Date(start), end: new Date(end) });
      }
    }
  }
  return windows;
}

// "dawn" while the Sun climbs at `place` at `date`, "dusk" while it sinks.
function twilightAt(place, date) {
  const altitude = (at) => sunAltitudeDeg(place.lat, place.lon, subsolarPoint(at));
  return altitude(new Date(date.getTime() + TREND_MS)) > altitude(date) ? "dawn" : "dusk";
}

/**
 * The short and long path (from pathsBetween) as points every
 * PATH_SAMPLE_DEG of arc: { short, long }, each a list of { lat, lon }; null
 * from home's antipode, where every way is a path.
 */
export function pathSamples(paths) {
  if (!paths.short.line) {
    return null;
  }
  return {
    short: samplePathLine(paths.short.line, PATH_SAMPLE_DEG),
    long: samplePathLine(paths.long.line, PATH_SAMPLE_DEG),
  };
}

/**
 * The share of each sampled path (from pathSamples) where the Sun is below
 * the day edge, in slots of SLOT_MINUTES from `start` to `end`, as
 * { start, end, short, long } with the shares from 0 to 1.
 */
export function pathDarkness(samples, start, end) {
  const short = samples.short.map(unitVector);
  const long = samples.long.map(unitVector);
  const slotMs = SLOT_MINUTES * MS_PER_MINUTE;
  const slots = [];
  for (let slotStart = start.getTime(); slotStart < end.getTime(); slotStart += slotMs) {
    const sun = unitVector(subsolarPoint(new Date(slotStart + slotMs / 2)));
    slots.push({
      start: new Date(slotStart),
      end: new Date(slotStart + slotMs),
      short: darkShare(short, sun),
      long: darkShare(long, sun),
    });
  }
  return slots;
}

// The sine of the Sun's altitude at a place is the dot product of the
// place's and the subsolar point's unit vectors (sunAltitudeDeg's formula),
// so a path's fixed samples are made vectors once, and each slot costs one
// dot product per sample.
function darkShare(points, sun) {
  let dark = 0;
  for (const [x, y, z] of points) {
    if (x * sun[0] + y * sun[1] + z * sun[2] < SIN_DAY_EDGE) {
      dark += 1;
    }
  }
  return dark / points.length;
}

function unitVector({ lat, lon }) {
  const cosLat = Math.cos(lat * DEG);
  return [cosLat * Math.cos(lon * DEG), cosLat * Math.sin(lon * DEG), Math.sin(lat * DEG)];
}
