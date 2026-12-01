/**
 * Night and twilight shading, computed for every pixel from the Sun's
 * altitude there. Each band edge is a short soft step rather than a hard
 * pixel boundary, so the bands stay smooth at any size.
 */

import { DEG } from "../geo/coords.js";
import { BANDS } from "../astro/twilight.js";
import { BAND_OPACITY, NIGHT_RGB } from "./palette.js";

// Width (in degrees of Sun altitude) of the soft step at each band edge.
const EDGE_SOFTNESS_DEG = 0.3;

// Opacity is looked up by sin(altitude), which is what the per-pixel maths
// produces, instead of calling asin for millions of pixels. 8192 steps over
// [-1, 1] resolve altitude to about 0.014° near the horizon.
const LUT_SIZE = 8192;
const LUT_SCALE = (LUT_SIZE - 1) / 2;
const ALPHA_BY_SIN_ALTITUDE = buildAlphaTable();

function buildAlphaTable() {
  // Crossing below a band's upper edge adds the opacity step from the band above.
  const steps = [];
  for (let i = 1; i < BANDS.length; i++) {
    steps.push({
      edgeDeg: BANDS[i - 1].above,
      opacityStep: BAND_OPACITY[BANDS[i].key] - BAND_OPACITY[BANDS[i - 1].key],
    });
  }
  const table = new Uint8ClampedArray(LUT_SIZE);
  for (let i = 0; i < LUT_SIZE; i++) {
    const altitudeDeg = Math.asin(i / LUT_SCALE - 1) / DEG;
    let opacity = 0;
    for (const step of steps) {
      const progress = (step.edgeDeg - altitudeDeg) / EDGE_SOFTNESS_DEG + 0.5;
      opacity += step.opacityStep * Math.min(1, Math.max(0, progress));
    }
    table[i] = Math.round(opacity * 255);
  }
  return table;
}

/**
 * Fills `image` (an ImageData covering the whole world in equirectangular
 * projection: x = longitude -180..180, y = latitude 90..-90) with the night
 * overlay for the given subsolar point.
 */
export function shadeEquirectangular(image, subsolar) {
  const { width, height, data } = image;
  const sinDeclination = Math.sin(subsolar.lat * DEG);
  const cosDeclination = Math.cos(subsolar.lat * DEG);

  // sin(altitude) = sin(lat) sin(dec) + cos(lat) cos(dec) cos(hour angle).
  // The hour-angle term depends only on the column, so compute it once per column.
  const cosHourAngle = new Float64Array(width);
  for (let x = 0; x < width; x++) {
    const lon = -180 + ((x + 0.5) * 360) / width;
    cosHourAngle[x] = Math.cos((lon - subsolar.lon) * DEG);
  }

  const [red, green, blue] = NIGHT_RGB;
  let offset = 0;
  for (let y = 0; y < height; y++) {
    const lat = 90 - ((y + 0.5) * 180) / height;
    const rowSin = Math.sin(lat * DEG) * sinDeclination;
    const rowCos = Math.cos(lat * DEG) * cosDeclination;
    for (let x = 0; x < width; x++) {
      const sinAltitude = rowSin + rowCos * cosHourAngle[x];
      data[offset] = red;
      data[offset + 1] = green;
      data[offset + 2] = blue;
      data[offset + 3] =
        ALPHA_BY_SIN_ALTITUDE[Math.round((sinAltitude + 1) * LUT_SCALE)];
      offset += 4;
    }
  }
}
