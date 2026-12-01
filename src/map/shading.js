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

// The overlay colour is looked up by sin(altitude), which is what the
// per-pixel maths produces, instead of calling asin for every pixel. 8192
// steps over [-1, 1] resolve altitude to about 0.014° near the horizon.
const LUT_SIZE = 8192;
const LUT_SCALE = (LUT_SIZE - 1) / 2;
const PIXEL_BY_SIN_ALTITUDE = buildPixelTable();

// The azimuthal pass looks up cos and sin of the angular distance by radius,
// in steps of 1/8 pixel: at most 0.03° of distance off on a 400-pixel radius.
const RADIUS_STEPS_PER_PIXEL = 8;

/**
 * Whole RGBA pixels, written to an image one 32-bit word at a time. The
 * table is filled through a byte view and read through a 32-bit view of the
 * same buffer, as the image is, so the platform's byte order never matters.
 */
function buildPixelTable() {
  // Crossing below a band's upper edge adds the opacity step from the band above.
  const steps = [];
  for (let i = 1; i < BANDS.length; i++) {
    steps.push({
      edgeDeg: BANDS[i - 1].above,
      opacityStep: BAND_OPACITY[BANDS[i].key] - BAND_OPACITY[BANDS[i - 1].key],
    });
  }
  const table = new Uint32Array(LUT_SIZE);
  const bytes = new Uint8ClampedArray(table.buffer);
  const [red, green, blue] = NIGHT_RGB;
  for (let i = 0; i < LUT_SIZE; i++) {
    const altitudeDeg = Math.asin(i / LUT_SCALE - 1) / DEG;
    let opacity = 0;
    for (const step of steps) {
      const progress = (step.edgeDeg - altitudeDeg) / EDGE_SOFTNESS_DEG + 0.5;
      opacity += step.opacityStep * Math.min(1, Math.max(0, progress));
    }
    bytes.set([red, green, blue, Math.round(opacity * 255)], i * 4);
  }
  return table;
}

function pixelWords(image) {
  return new Uint32Array(image.data.buffer, image.data.byteOffset, image.width * image.height);
}

// Rounds sin(altitude) to its table entry. |sin| <= 1 keeps it in range.
function pixelForSinAltitude(sinAltitude) {
  return PIXEL_BY_SIN_ALTITUDE[((sinAltitude + 1) * LUT_SCALE + 0.5) | 0];
}

/**
 * Fills `image` (an ImageData covering the whole world in equirectangular
 * projection: x = longitude -180..180, y = latitude 90..-90) with the night
 * overlay for the given subsolar point.
 */
export function shadeEquirectangular(image, subsolar) {
  const { width, height } = image;
  const pixels = pixelWords(image);
  const sinDeclination = Math.sin(subsolar.lat * DEG);
  const cosDeclination = Math.cos(subsolar.lat * DEG);

  // sin(altitude) = sin(lat) sin(dec) + cos(lat) cos(dec) cos(hour angle).
  // The hour-angle term depends only on the column, so compute it once per column.
  const cosHourAngle = new Float64Array(width);
  for (let x = 0; x < width; x++) {
    const lon = -180 + ((x + 0.5) * 360) / width;
    cosHourAngle[x] = Math.cos((lon - subsolar.lon) * DEG);
  }

  let index = 0;
  for (let y = 0; y < height; y++) {
    const lat = 90 - ((y + 0.5) * 180) / height;
    const rowSin = Math.sin(lat * DEG) * sinDeclination;
    const rowCos = Math.cos(lat * DEG) * cosDeclination;
    for (let x = 0; x < width; x++, index++) {
      pixels[index] = pixelForSinAltitude(rowSin + rowCos * cosHourAngle[x]);
    }
  }
}

/**
 * Fills `image` with the night overlay for an azimuthal equidistant map
 * centred on `center` ({ lat, lon }, north up): a disc of `disc.radius`
 * pixels around (`disc.x`, `disc.y`), whose rim is the centre's antipode.
 * The whole image is filled, past the rim too (the same great circles,
 * continued beyond the antipode), so the caller clips it to the map's disc.
 */
export function shadeAzimuthal(image, subsolar, center, disc) {
  const { width, height } = image;
  const pixels = pixelWords(image);
  const sun = unitVector(subsolar);
  const [up, east, north] = localFrame(center);
  // The Sun's direction in the centre's frame.
  const sunUp = dot(sun, up);
  const sunEast = dot(sun, east);
  const sunNorth = dot(sun, north);

  // A pixel ρ pixels from the centre, at bearing θ, is the point an angular
  // distance c = πρ/R away along θ. Its Sun altitude is
  //   sin(alt) = cos c · sunUp + sin c · (sin θ · sunEast + cos θ · sunNorth),
  // and with screen offsets dx = ρ sin θ, dy = −ρ cos θ (north is up):
  //   sin(alt) = cos c · sunUp + (sin c / ρ) · (dx · sunEast − dy · sunNorth).
  // cos c and sin c depend only on ρ, so they come from a table reaching
  // the image corner farthest from the centre.
  const farthest = Math.hypot(
    Math.max(disc.x, width - disc.x),
    Math.max(disc.y, height - disc.y),
  );
  const tableSize = Math.ceil(farthest * RADIUS_STEPS_PER_PIXEL) + 1;
  const cosByRadius = new Float64Array(tableSize);
  const sinByRadius = new Float64Array(tableSize);
  for (let i = 0; i < tableSize; i++) {
    const distanceRad = (Math.PI * i) / RADIUS_STEPS_PER_PIXEL / disc.radius;
    cosByRadius[i] = Math.cos(distanceRad);
    sinByRadius[i] = Math.sin(distanceRad);
  }

  let index = 0;
  for (let y = 0; y < height; y++) {
    const dy = y + 0.5 - disc.y;
    const dySquared = dy * dy;
    const dyNorth = dy * sunNorth;
    for (let x = 0; x < width; x++, index++) {
      const dx = x + 0.5 - disc.x;
      const rho = Math.sqrt(dx * dx + dySquared);
      const step = (rho * RADIUS_STEPS_PER_PIXEL + 0.5) | 0;
      // Dividing by the exact ρ, not the table's, keeps |sin(alt)| <= 1. At
      // ρ = 0 the table's sin is 0, so any divisor gives the right 0.
      const sinAltitude =
        cosByRadius[step] * sunUp +
        (sinByRadius[step] / (rho || 1)) * (dx * sunEast - dyNorth);
      pixels[index] = pixelForSinAltitude(sinAltitude);
    }
  }
}

function unitVector({ lat, lon }) {
  const cosLat = Math.cos(lat * DEG);
  return [cosLat * Math.cos(lon * DEG), cosLat * Math.sin(lon * DEG), Math.sin(lat * DEG)];
}

// Up, east and north unit vectors at a place, in Earth-centred coordinates.
function localFrame({ lat, lon }) {
  const sinLat = Math.sin(lat * DEG);
  const cosLat = Math.cos(lat * DEG);
  const sinLon = Math.sin(lon * DEG);
  const cosLon = Math.cos(lon * DEG);
  return [
    [cosLat * cosLon, cosLat * sinLon, sinLat],
    [-sinLon, cosLon, 0],
    [-sinLat * cosLon, -sinLat * sinLon, cosLat],
  ];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
