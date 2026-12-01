/**
 * Pins: stations kept by callsign. A pin is { call, lat, lon, country,
 * approximate }: `country` is the entity's name from the country file (null
 * when the file has none), and `approximate` is true when no position was
 * typed, so the pin sits at that country's centre.
 */

import { isValidLatLon, normalizeLongitude, parsePosition } from "../geo/coords.js";
import { normalizeCallsign } from "./callsign.js";
import { entityForCallsign, loadCountryFile } from "./countryFile.js";

const PINS_FILE_FORMAT = "thegreyline-pins";
const PINS_FILE_VERSION = 1;

/**
 * Parses a typed pin: "W1AW", "W1AW FN31pr" or "W1AW 41.71, -72.73".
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
 * Turns typed text into a pin, looking its callsign up in the country file.
 * Returns { pin }, or { error, call } where error is:
 * - "input": not a callsign with an optional position (call undefined);
 * - "countryFile": the country file failed to load and no position was typed;
 * - "noCountry": no position was typed and the file has no country for the call.
 * With a typed position, a failed country file only leaves the country out.
 */
export async function resolvePinInput(text) {
  const typed = parsePinInput(text);
  if (!typed) {
    return { error: "input" };
  }
  let entity = null;
  try {
    entity = entityForCallsign(await loadCountryFile(), typed.call);
  } catch (error) {
    console.error("Loading the country file failed:", error);
    if (!typed.position) {
      return { error: "countryFile", call: typed.call };
    }
  }
  const pin = makePin(typed.call, typed.position, entity);
  return pin ? { pin } : { error: "noCountry", call: typed.call };
}

/**
 * A pin at the typed `position`, or else at the centre of `entity` (from
 * the country file, or null); null when there is neither.
 */
export function makePin(call, position, entity) {
  const place = position ?? entity;
  if (!place) {
    return null;
  }
  return {
    call,
    lat: place.lat,
    lon: place.lon,
    country: entity?.name ?? null,
    approximate: !position,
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
  const call = normalizeCallsign(value?.call);
  if (!call || !isValidLatLon(value.lat, value.lon)) {
    return null;
  }
  return {
    call,
    lat: value.lat,
    lon: normalizeLongitude(value.lon),
    country: typeof value.country === "string" ? value.country : null,
    approximate: value.approximate === true,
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
