/**
 * Space weather from NOAA's Space Weather Prediction Center, read from its
 * data service (https://services.swpc.noaa.gov/). Any page may call it: it
 * answers with Access-Control-Allow-Origin: * (checked 2026-12-01). NOAA's
 * data is in the public domain.
 */

import { MS_PER_HOUR } from "../time/timeParams.js";
import { SCALES } from "./scales.js";

const SERVICE_URL = "https://services.swpc.noaa.gov/";
const FETCH_TIMEOUT_MS = 8000;
// How old the data may get before it is read again: the scales and the
// X-ray class change within minutes, Kp every 3 hours, the flux daily.
export const REFRESH_MINUTES = 15;
// A file that fails keeps its last good value this long, so one failed
// reading does not blank what is still current, but an hour-old flare or
// storm level is not shown as now.
const KEEP_FAILED_MS = MS_PER_HOUR;
const KP_SLOT_MS = 3 * MS_PER_HOUR;
const KP_KINDS = ["observed", "estimated", "predicted"];
// NOAA's time tags are UTC, some without the "Z".
const TIME_TAG = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ?$/;
// An X-ray flare class: a letter, then the flux within it ("B4.4", "X1.2").
const FLARE_CLASS = /^[ABCMX]\d+(\.\d+)?$/;

// Each file read, with the parser that makes it usable.
const FILES = {
  flux: ["products/summary/10cm-flux.json", parseFlux],
  kp: ["products/noaa-planetary-k-index-forecast.json", parseKp],
  scales: ["products/noaa-scales.json", parseScales],
  xray: ["json/goes/primary/xray-flares-latest.json", parseXray],
};

/**
 * Reads the latest space weather: { flux, kp, scales, xray, readAt,
 * readTimes }. The first four come from the parsers below. A file that
 * fails keeps its value from `previous` (an earlier result) when that was
 * read within KEEP_FAILED_MS, and is null otherwise. readAt is when this
 * reading finished, readTimes when each value was read.
 */
export async function fetchConditions(previous = null) {
  const entries = await Promise.all(
    Object.entries(FILES).map(async ([name, [path, parse]]) => [name, await fetchFile(path, parse)]),
  );
  const readAt = new Date();
  const conditions = { readAt, readTimes: {} };
  for (const [name, value] of entries) {
    const keep =
      value === null && previous?.[name] && readAt - previous.readTimes[name] < KEEP_FAILED_MS;
    conditions[name] = keep ? previous[name] : value;
    conditions.readTimes[name] = keep ? previous.readTimes[name] : readAt;
  }
  return conditions;
}

async function fetchFile(path, parse) {
  try {
    const response = await fetch(SERVICE_URL + path, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const value = parse(await response.json());
    if (value === null) {
      throw new Error("nothing usable in it");
    }
    return value;
  } catch (error) {
    console.error(`Reading NOAA's ${path} failed:`, error);
    return null;
  }
}

/** The latest daily 10.7 cm solar flux: { sfu, time } (time measured), or null. */
export function parseFlux(data) {
  const readings = (Array.isArray(data) ? data : []).flatMap((entry) => {
    const time = utcDate(entry?.time_tag);
    return time && Number.isFinite(entry.flux) ? [{ sfu: entry.flux, time }] : [];
  });
  return readings.sort((a, b) => a.time - b.time).at(-1) ?? null;
}

/**
 * Planetary Kp for every 3 hours NOAA gives, past and forecast, as slots
 * { start, end, kp, kind, gLevel } in time order: `kind` is "observed",
 * "estimated" or "predicted", `gLevel` NOAA's G level (0 below G1). Null
 * when none is usable.
 */
export function parseKp(data) {
  const slots = (Array.isArray(data) ? data : []).flatMap((entry) => {
    const start = utcDate(entry?.time_tag);
    if (!start || !Number.isFinite(entry.kp) || !KP_KINDS.includes(entry.observed)) {
      return [];
    }
    const end = new Date(start.getTime() + KP_SLOT_MS);
    return [{ start, end, kp: entry.kp, kind: entry.observed, gLevel: gLevelOf(entry.noaa_scale) }];
  });
  return slots.length ? slots.sort((a, b) => a.start - b.start) : null;
}

/** The Kp slot (from parseKp) holding `date`, or null. */
export function kpAt(slots, date) {
  return slots?.find((slot) => date >= slot.start && date < slot.end) ?? null;
}

/** NOAA's levels now (0-5) on each of its SCALES, keyed by its letter: { R, S, G }, or null. */
export function parseScales(data) {
  const now = data?.["0"];
  const levels = Object.fromEntries(SCALES.map((scale) => [scale, levelOf(now?.[scale]?.Scale)]));
  return Object.values(levels).includes(null) ? null : levels;
}

/** The X-ray flare class now ("B4.4"), or null. */
export function parseXray(data) {
  const flareClass = Array.isArray(data) ? data.at(-1)?.current_class : null;
  return FLARE_CLASS.test(flareClass) ? flareClass : null;
}

function utcDate(tag) {
  if (typeof tag !== "string" || !TIME_TAG.test(tag)) {
    return null;
  }
  const date = new Date(tag.endsWith("Z") ? tag : `${tag}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

// "G1"-"G5" as 1-5; null (as NOAA leaves quiet slots) or anything else as 0.
function gLevelOf(scale) {
  const match = /^G([1-5])$/.exec(scale ?? "");
  return match ? Number(match[1]) : 0;
}

// A level as NOAA writes it, "0"-"5", as a number, or null.
function levelOf(text) {
  return /^[0-5]$/.test(text ?? "") ? Number(text) : null;
}
