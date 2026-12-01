/**
 * Latitude/longitude helpers: normalisation, parsing typed coordinates and
 * formatting them for display. Convention throughout the app: degrees,
 * north and east positive.
 */

import { locatorToLatLon } from "./maidenhead.js";

export const DEG = Math.PI / 180;

/**
 * A typed place: a locator ("FN31pr", giving the centre of its cell) or
 * latitude and longitude (see parseLatLon). Returns { lat, lon } or null.
 */
export function parsePosition(text) {
  return locatorToLatLon(text) ?? parseLatLon(text);
}

/** Wraps a longitude into [-180, 180). */
export function normalizeLongitude(lon) {
  // In range already: return it untouched, as the arithmetic below adds
  // rounding noise (151.21 would come back as 151.21000000000004).
  if (lon >= -180 && lon < 180) {
    return lon;
  }
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/** True when lat/lon are finite numbers inside the valid ranges. */
export function isValidLatLon(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
  );
}

// One coordinate: a signed decimal number, optionally followed by a hemisphere letter.
const COORD_TOKEN = /^([+-]?\d+(?:\.\d+)?)\s*°?\s*([NSEW])?$/i;

// A hemisphere letter standing apart from its number ("33.9 S"), to be glued
// back on so the split below sees one token per coordinate.
const DETACHED_HEMISPHERE = /\s+([NSEW])(?=[\s,;]|$)/gi;

/**
 * Parses "lat lon" typed by a person: "-33.87 151.21", "-33.87, 151.21",
 * "33.87S 151.21E" or "33.87 S, 151.21 E". Returns { lat, lon } (longitude
 * normalised to [-180, 180)) or null when the text is not a valid coordinate
 * pair.
 */
export function parseLatLon(text) {
  const parts = text
    .trim()
    .replace(DETACHED_HEMISPHERE, "$1")
    .split(/[\s,;]+/)
    .filter(Boolean);
  if (parts.length !== 2) {
    return null;
  }
  const lat = parseCoordToken(parts[0], "NS");
  const lon = parseCoordToken(parts[1], "EW");
  if (lat === null || lon === null || !isValidLatLon(lat, lon)) {
    return null;
  }
  return { lat, lon: normalizeLongitude(lon) };
}

function parseCoordToken(token, allowedHemispheres) {
  const match = COORD_TOKEN.exec(token);
  if (!match) {
    return null;
  }
  let value = Number(match[1]);
  const hemisphere = match[2]?.toUpperCase();
  if (hemisphere) {
    if (!allowedHemispheres.includes(hemisphere) || value < 0) {
      return null;
    }
    if (hemisphere === "S" || hemisphere === "W") {
      value = -value;
    }
  }
  return value;
}

/** Formats one angle as degrees and whole minutes with a hemisphere letter: 21° 45′ S. */
export function formatAngleDM(value, positiveLetter, negativeLetter) {
  const totalMinutes = Math.round(Math.abs(value) * 60);
  const degrees = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  // A value that rounds to zero takes the positive letter, as 0 does.
  const letter = value < 0 && totalMinutes > 0 ? negativeLetter : positiveLetter;
  return `${degrees}° ${String(minutes).padStart(2, "0")}′ ${letter}`;
}

/** Formats a position as "21° 45′ S, 156° 18′ W". */
export function formatLatLonDM(lat, lon) {
  return `${formatAngleDM(lat, "N", "S")}, ${formatAngleDM(lon, "E", "W")}`;
}
