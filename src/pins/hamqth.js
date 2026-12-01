/**
 * HamQTH (https://www.hamqth.com/) callbook lookups with the visitor's own
 * API key, through its API v2, documented at
 * https://www.hamqth.com/developers. Browsers may call it from any page: it
 * answers with Access-Control-Allow-Origin: *.
 */

import { isValidLatLon, normalizeLongitude } from "../geo/coords.js";
import { baseCall, locationPart } from "./callsign.js";

const SITE_URL = "https://www.hamqth.com/";
const CALLBOOK_URL = `${SITE_URL}api/v2/callbook/`;
// Named in HamQTH's lookup statistics (the `app` parameter).
const APP_NAME = "The Grey Line";
const LOOKUP_TIMEOUT_MS = 8000;
// A key as HamQTH issues it: "hqk_", then 64 hex digits.
const KEY_PATTERN = /^hqk_[0-9a-f]{64}$/i;
const HTTP_UNAUTHORIZED = 401;
const HTTP_NOT_FOUND = 404;
// "Invalid parameter": the callsign is the only parameter that varies, so
// HamQTH refused it as a callsign, and asking again cannot help.
const HTTP_UNPROCESSABLE = 422;

/** Whether `text` has the form of a HamQTH API key. */
export function isHamqthKey(text) {
  return typeof text === "string" && KEY_PATTERN.test(text);
}

/**
 * The callsign to look up on HamQTH for an upper-case callsign, or null
 * when no HamQTH record tells where it is. That is the operator's own call,
 * whose record has their home position: right for W1AW/P (→ W1AW), wrong
 * for W1AW/4 or KH6/W1AW, which are not looked up. HamQTH can hold a record
 * under a portable form too, but anyone may register one: W1AW/P's was
 * spam placed in Hanoi (seen 2026-12-01).
 */
export function hamqthLookupCall(call) {
  const operator = baseCall(call);
  return locationPart(call) === operator ? operator : null;
}

/** The HamQTH profile page of an upper-case callsign's operator: W1AW/P → W1AW's. */
export function hamqthProfileUrl(call) {
  return SITE_URL + encodeURIComponent(baseCall(call).toLowerCase());
}

/**
 * Looks an upper-case callsign up in HamQTH's callbook with the API key
 * `key`. Returns { station: { lat, lon, qth, country } }, qth and country
 * null when HamQTH has none, or { error } where error is:
 * - "notFound": HamQTH has no record of the call (or refuses it as a
 *   callsign), or no position in it;
 * - "badKey": HamQTH refused the key, revoked or mistyped;
 * - "failed": no answer in time, or no usable one.
 */
export async function lookupStation(call, key) {
  const url = `${CALLBOOK_URL}${encodeURIComponent(call)}?app=${encodeURIComponent(APP_NAME)}`;
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
    if (response.status === HTTP_UNAUTHORIZED) {
      return { error: "badKey" };
    }
    if (response.status === HTTP_NOT_FOUND || response.status === HTTP_UNPROCESSABLE) {
      return { error: "notFound" };
    }
    if (!response.ok) {
      console.error(`The HamQTH lookup of ${call} failed: HTTP ${response.status}`);
      return { error: "failed" };
    }
    return stationFromRecord(await response.json());
  } catch (error) {
    console.error(`The HamQTH lookup of ${call} failed:`, error);
    return { error: "failed" };
  }
}

function stationFromRecord(record) {
  const { lat, lon } = record?.location ?? {};
  if (!isValidLatLon(lat, lon)) {
    return { error: "notFound" };
  }
  return {
    station: {
      lat,
      lon: normalizeLongitude(lon),
      qth: textOrNull(record.qth),
      country: textOrNull(record.country),
    },
  };
}

/** `value` trimmed, or null when it is not text or is blank. */
export function textOrNull(value) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
