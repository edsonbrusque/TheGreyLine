/**
 * The night shading of both views, pixel by pixel: each pixel's opacity must
 * be the band opacity for the Sun altitude at the place the view's own d3
 * projection puts under that pixel. Pixels within half a degree of a band
 * edge are skipped, since the edges are deliberately soft.
 */

import { describe, test, expect } from "vitest";
import { BANDS, bandForAltitude, sunAltitudeDeg } from "../src/astro/twilight.js";
import { BAND_OPACITY } from "../src/map/palette.js";
import { AZIMUTHAL_VIEW, WORLD_VIEW } from "../src/map/views.js";

const SUBSOLAR = { lat: -21.75, lon: -156.3 };
const HOME = { lat: 41.7148, lon: -72.7272 };
const EDGE_MARGIN_DEG = 0.5;
const SAMPLE_STEP_PX = 5;

function blankImage(width, height) {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

function alphaAt(image, x, y) {
  return image.data[(y * image.width + x) * 4 + 3];
}

// The opacity a pixel at this Sun altitude must have, or null near a band edge.
function bandAlpha(altitudeDeg) {
  if (BANDS.some((band) => Math.abs(altitudeDeg - band.above) < EDGE_MARGIN_DEG)) {
    return null;
  }
  return Math.round(BAND_OPACITY[bandForAltitude(altitudeDeg).key] * 255);
}

// Shades an image the size of a fitted view's canvas, then compares sampled
// pixels on the map with the altitude at d3's inverse of their centres.
// Returns how many pixels it compared per opacity, so a test can check the
// comparison covered every band.
function shadeAndCompare(fitted, width, height) {
  const image = blankImage(width, height);
  fitted.shade(image, SUBSOLAR);
  const comparedByAlpha = new Map();
  for (let y = 0; y < height; y += SAMPLE_STEP_PX) {
    for (let x = 0; x < width; x += SAMPLE_STEP_PX) {
      const center = [x + 0.5, y + 0.5];
      if (!fitted.contains(...center)) {
        continue;
      }
      const [lon, lat] = fitted.projection.invert(center);
      const expected = bandAlpha(sunAltitudeDeg(lat, lon, SUBSOLAR));
      if (expected === null) {
        continue;
      }
      expect(alphaAt(image, x, y), `pixel ${x},${y}`).toBe(expected);
      comparedByAlpha.set(expected, (comparedByAlpha.get(expected) ?? 0) + 1);
    }
  }
  return comparedByAlpha;
}

describe("night shading", () => {
  test("world map pixels match their place's Sun altitude", () => {
    const compared = shadeAndCompare(WORLD_VIEW.fit(720, 360), 720, 360);
    expect(compared.size).toBe(BANDS.length);
  });

  test("azimuthal map pixels match their place's Sun altitude", () => {
    // Odd: one pixel's centre is exactly the disc's centre.
    const size = 401;
    const compared = shadeAndCompare(AZIMUTHAL_VIEW.fit(size, size, HOME), size, size);
    expect(compared.size).toBe(BANDS.length);
  });
});
