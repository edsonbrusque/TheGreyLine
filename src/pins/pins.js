/**
 * Pins: stations kept by callsign, and places kept by locator. A pin is
 * { call, lat, lon, country, approximate, fromHamqth, qth, isLocator }:
 * - `isLocator` is true when the pin is a locator with no station: `call` is
 *   then that locator ("FN31pr"), and the pin sits at the centre of its cell;
 * - `country` is the entity's name from the country file, or HamQTH's when
 *   the file has none (null when neither has one);
 * - `approximate` is true when the pin sits at that country's centre, with
 *   no position typed or found on HamQTH;
 * - `fromHamqth` is true when the position is the one in the station's
 *   HamQTH profile, and `qth` is that profile's town (or null).
 */

import { isValidLatLon, normalizeLongitude, parsePosition } from "../geo/coords.js";
import { latLonToLocator, locatorToLatLon } from "../geo/maidenhead.js";
import { normalizeCallsign } from "./callsign.js";
import { entityForCallsign, loadCountryFile } from "./countryFile.js";
import { hamqthLookupCall, lookupStation, textOrNull } from "./hamqth.js";

const PINS_FILE_FORMAT = "thegreyline-pins";
const PINS_FILE_VERSION = 1;
// The shortest locator pinned, a grid square: a field ("FN") is 20° by 10°.
const MIN_LOCATOR_LENGTH = 4;
// The one length at which a locator ends in letters, as a callsign does.
const CALLSIGN_LIKE_LOCATOR_LENGTH = 6;
// About 100 m: far finer than a click on the map, a pixel of which is 20 km or more.
const PICKED_DECIMALS = 3;

/**
 * The pin for a locator alone ("FN31", "fn31PR"), or null when `text` is not
 * one. Callsigns end in a letter, so none has the form of a 4 or 8 character
 * locator. A few special-event ones have that of a 6 character one (GB50AB):
 * the locator wins, as it is far likelier, and such a station is pinned by
 * typing its position after the callsign.
 */
export function makeLocatorPin(text) {
  const locator = typeof text === "string" ? text.trim() : "";
  const centre = locator.length >= MIN_LOCATOR_LENGTH ? locatorToLatLon(locator) : null;
  if (!centre) {
    return null;
  }
  // Read back from the centre, for the usual upper and lower case.
  const call = latLonToLocator(centre.lat, centre.lon, locator.length / 2);
  return { ...makePin(call, centre, null), isLocator: true };
}

/**
 * Parses a typed station: "W1AW", "W1AW FN31pr" or "W1AW 41.71, -72.73".
 * Returns { call, position }, position null when none was typed, or null
 * when the text is not one of those.
 */
export function parsePinInput(text) {
  const [first, ...rest] = text.trim().split(/\s+/);
  const call = normalizeCallsign(first);
  if (!call) {
    return null;
  }
  const positionText = rest.join(" ");
  if (!positionText) {
    return { call, position: null };
  }
  const position = parsePosition(positionText);
  return position ? { call, position } : null;
}

/**
 * What to type for a pin at `position`, picked on the map, when the field
 * holds `text`: its callsign with that position in place of any typed, or
 * the position's locator when the field holds none or a locator alone. A
 * locator that may be a callsign (GB50AB, see makeLocatorPin()) is taken for
 * one here: a locator needs no place picked for it, and the callsign would
 * otherwise be lost without a word. Text that starts with no callsign keeps
 * its first word, so it is refused as typed text is.
 */
export function pickedPinText(text, { lat, lon }) {
  const typed = text.trim();
  const [first] = typed.split(/\s+/);
  const isLocatorOnly =
    makeLocatorPin(typed) !== null && typed.length !== CALLSIGN_LIKE_LOCATOR_LENGTH;
  if (!first || isLocatorOnly) {
    return latLonToLocator(lat, lon);
  }
  return `${first} ${lat.toFixed(PICKED_DECIMALS)}, ${lon.toFixed(PICKED_DECIMALS)}`;
}

/**
 * Turns typed text into a pin: a locator alone as makeLocatorPin() does,
 * anything else by looking its callsign up in the country file and, given
 * a HamQTH API key and no typed position, on HamQTH (see
 * hamqthLookupCall()); `onLookup(lookupCall)` is called as that lookup
 * starts, with the callsign asked for (W1AW for W1AW/P).
 * Returns { pin }, or { error, call } where error is:
 * - "input": neither a locator nor a callsign with an optional position (call
 *   undefined);
 * - "countryFile": the country file failed to load, and there is no position;
 * - "noCountry": there is no position, and the file has no country for the call.
 * With a position, a failed country file only leaves the country out. A
 * failed HamQTH lookup sets `lookupError` to an error of lookupStation().
 */
export async function resolvePinInput(text, { hamqthKey = null, onLookup } = {}) {
  const locatorPin = makeLocatorPin(text);
  if (locatorPin) {
    return { pin: locatorPin };
  }
  const typed = parsePinInput(text);
  if (!typed) {
    return { error: "input" };
  }
  const { call, position } = typed;
  const lookupCall = !position && hamqthKey !== null ? hamqthLookupCall(call) : null;
  if (lookupCall) {
    onLookup?.(lookupCall);
  }
  const [countryFile, lookup] = await Promise.all([
    loadCountryFile().catch((error) => {
      console.error("Loading the country file failed:", error);
      return null;
    }),
    lookupCall ? lookupStation(lookupCall, hamqthKey) : null,
  ]);
  const entity = countryFile && entityForCallsign(countryFile, call);
  const pin = makePin(call, position, entity, lookup?.station ?? null);
  const lookupError = lookup?.error;
  if (!pin) {
    return { error: countryFile ? "noCountry" : "countryFile", call, lookupError };
  }
  return { pin, lookupError };
}

/**
 * A pin at the typed `position`, or else at a HamQTH `station` (from
 * lookupStation()), or else at the centre of `entity` (from the country
 * file); null when there is none of them.
 */
export function makePin(call, position, entity, station = null) {
  const place = position ?? station ?? entity;
  if (!place) {
    return null;
  }
  return {
    call,
    lat: place.lat,
    lon: place.lon,
    country: entity?.name ?? station?.country ?? null,
    approximate: place === entity,
    fromHamqth: place === station,
    qth: station?.qth ?? null,
    isLocator: false,
  };
}

/**
 * The callsign to select after a click on `pins` (drawn as one dot),
 * stepping through them: the first when none of them is selected, the one
 * after the selected one, then none (null) after the last, so a lone pin
 * toggles as its list entry does.
 */
export function nextSelectedCall(pins, selectedCall) {
  const index = pins.findIndex((pin) => pin.call === selectedCall);
  return index === pins.length - 1 ? null : pins[index + 1].call;
}

/**
 * The pin to add for `pin`, a typed one: its namesake in `pins` instead when
 * `pin` is only at its country's centre (no lookup, or a failed one) and the
 * namesake has an exact position, so a callsign typed alone never loses it.
 */
export function pinToAdd(pins, pin) {
  if (!pin.approximate) {
    return pin;
  }
  const namesake = pins.find((other) => other.call === pin.call);
  return namesake && !namesake.approximate ? namesake : pin;
}

/** `pins` with `added` merged in by callsign, an added pin replacing its namesake, sorted by callsign. */
export function mergePins(pins, added) {
  const byCall = new Map(pins.map((pin) => [pin.call, pin]));
  for (const pin of added) {
    byCall.set(pin.call, pin);
  }
  return [...byCall.values()].sort((a, b) => a.call.localeCompare(b.call));
}

/**
 * The valid pins in an array read from outside the app (storage or an
 * imported file), merged by callsign: { pins, skipped }.
 */
export function sanitizePins(values) {
  const pins = values.map(sanitizePin).filter(Boolean);
  return { pins: mergePins([], pins), skipped: values.length - pins.length };
}

function sanitizePin(value) {
  // A locator is its own position, so nothing else of such a pin is read.
  if (value?.isLocator === true) {
    return makeLocatorPin(value.call);
  }
  const call = normalizeCallsign(value?.call);
  if (!call || !isValidLatLon(value.lat, value.lon)) {
    return null;
  }
  return {
    call,
    lat: value.lat,
    lon: normalizeLongitude(value.lon),
    country: textOrNull(value.country),
    approximate: value.approximate === true,
    // Pins saved or exported before HamQTH lookups have neither.
    fromHamqth: value.fromHamqth === true,
    qth: textOrNull(value.qth),
    isLocator: false,
  };
}

/** The text of an export file holding `pins`. */
export function pinsFileText(pins) {
  return JSON.stringify(
    { format: PINS_FILE_FORMAT, version: PINS_FILE_VERSION, pins },
    null,
    2,
  );
}

/** Reads an export file's text: { pins, skipped }, or null when it is not one. */
export function parsePinsFile(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (data?.format !== PINS_FILE_FORMAT || !Array.isArray(data.pins)) {
    return null;
  }
  return sanitizePins(data.pins);
}
