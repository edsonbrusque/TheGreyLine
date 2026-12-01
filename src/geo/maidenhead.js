/**
 * Maidenhead locator <-> latitude/longitude.
 *
 * A locator is built from pairs, each pair splitting the previous cell into a
 * finer grid (longitude first, then latitude):
 *   field        "FN"   letters A-R  18 x 18 cells of 20° x 10°
 *   square       "31"   digits 0-9   10 x 10 cells of 2° x 1°
 *   subsquare    "pr"   letters A-X  24 x 24 cells of 5′ x 2.5′
 *   extended     "41"   digits 0-9   10 x 10 cells of 30″ x 15″
 */

// Cell size in degrees [lon, lat] for each pair, and how that pair is written.
const PAIRS = [
  { lon: 20, lat: 10, kind: "letter" },
  { lon: 2, lat: 1, kind: "digit" },
  { lon: 2 / 24, lat: 1 / 24, kind: "letter" },
  { lon: 2 / 240, lat: 1 / 240, kind: "digit" },
];

const LOCATOR_PATTERN = /^[A-R]{2}(?:\d{2}(?:[A-X]{2}(?:\d{2})?)?)?$/i;

/**
 * Returns the centre of the locator's cell as { lat, lon }, or null when the
 * text is not a valid 2, 4, 6 or 8 character locator.
 */
export function locatorToLatLon(text) {
  const locator = text.trim().toUpperCase();
  if (!LOCATOR_PATTERN.test(locator)) {
    return null;
  }
  let lon = -180;
  let lat = -90;
  const pairCount = locator.length / 2;
  for (let i = 0; i < pairCount; i++) {
    const pair = PAIRS[i];
    lon += pairValue(locator[2 * i], pair.kind) * pair.lon;
    lat += pairValue(locator[2 * i + 1], pair.kind) * pair.lat;
  }
  const last = PAIRS[pairCount - 1];
  return { lat: lat + last.lat / 2, lon: lon + last.lon / 2 };
}

function pairValue(char, kind) {
  if (kind === "letter") {
    return char.charCodeAt(0) - 65;
  }
  return char.charCodeAt(0) - 48;
}

/**
 * Returns the locator containing (lat, lon), with pairCount pairs (1-4;
 * 3 gives the usual six characters). The subsquare letters are lower case,
 * as commonly written: "FN31pr".
 */
export function latLonToLocator(lat, lon, pairCount = 3) {
  // Offset to a 0..360 / 0..180 grid; nudge the top edge (lat 90, lon 180)
  // inside the last cell instead of overflowing it.
  let x = Math.min(lon + 180, 360 - 1e-9);
  let y = Math.min(lat + 90, 180 - 1e-9);
  let locator = "";
  for (let i = 0; i < pairCount; i++) {
    const pair = PAIRS[i];
    const xi = Math.floor(x / pair.lon);
    const yi = Math.floor(y / pair.lat);
    x -= xi * pair.lon;
    y -= yi * pair.lat;
    locator += pairChars(xi, yi, pair.kind, i);
  }
  return locator;
}

function pairChars(xi, yi, kind, pairIndex) {
  if (kind === "digit") {
    return String(xi) + String(yi);
  }
  // Field letters are upper case, subsquare letters lower case.
  const base = pairIndex === 0 ? 65 : 97;
  return String.fromCharCode(base + xi) + String.fromCharCode(base + yi);
}
