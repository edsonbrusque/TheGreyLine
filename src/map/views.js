/**
 * The two map views. A view's `fit(width, height, center)` lays it out on a
 * canvas of that size (CSS pixels) and returns what the map needs:
 * - `projection`, the d3 projection;
 * - `wrapOffsets`, the x offsets at which each symbol is drawn;
 * - `contains(x, y)`, whether a canvas point is on the map;
 * - `shade(image, subsolar)`, the night shading for an image of the canvas;
 * - `clipShadeToMap`, whether that shading is clipped to the drawn map (the
 *   azimuthal disc) or laid over the whole canvas (the world, whose map can
 *   fall half a pixel short of the canvas height);
 * - `drawGrid(ctx, path)`, the grid under the land;
 * - `drawLabels(ctx)`, labels drawn over the shading.
 * `centredOnHome` says whether `center` is home, without which the view
 * cannot be drawn.
 */

import { geoAzimuthalEquidistant, geoEquirectangular } from "d3-geo";
import { DEG } from "../geo/coords.js";
import { CIRCUMFERENCE_KM } from "../geo/greatCircle.js";
import { formatBearing, formatKm } from "../ui/format.js";
import { drawGraticule } from "./basemap.js";
import { MAP_COLORS } from "./palette.js";
import { shadeAzimuthal, shadeEquirectangular } from "./shading.js";

// Room around the azimuthal disc for the bearing labels.
const RIM_MARGIN_PX = 18;
const RIM_LABEL_GAP_PX = 10;
const SPOKE_STEP_DEG = 30;
const HALF_CIRCUMFERENCE_KM = CIRCUMFERENCE_KM / 2;
// The rim is 20,015 km away; a 20,000 km ring would sit on it.
const RING_DISTANCES_KM = [5000, 10000, 15000];
const LABEL_FONT = "11px system-ui, sans-serif";
const LABEL_HALO_WIDTH = 3;
// Ring labels sit just right of the north spoke and just above their ring.
const RING_LABEL_SPOKE_GAP_PX = 3;
const RING_LABEL_RING_GAP_PX = 1;
const COMPASS_POINTS = { 0: "N", 90: "E", 180: "S", 270: "W" };

/** Equirectangular world map: 360° across the canvas width, 180° down its height. */
export const WORLD_VIEW = {
  centredOnHome: false,
  fit(width, height) {
    return {
      // Scaled from the width so 360° spans the canvas exactly, as the shading assumes.
      projection: geoEquirectangular()
        .scale(width / (2 * Math.PI))
        .translate([width / 2, height / 2]),
      // The map wraps around: a symbol near one edge also shows at the other.
      wrapOffsets: [-width, 0, width],
      contains: () => true,
      shade: (image, subsolar) => shadeEquirectangular(image, subsolar),
      clipShadeToMap: false,
      drawGrid: drawGraticule,
      drawLabels: () => {},
    };
  },
};

/**
 * Azimuthal equidistant map centred on home, north up: every great circle
 * through home is a straight line, distance from the centre is distance
 * from home, and the rim is home's antipode.
 */
export const AZIMUTHAL_VIEW = {
  centredOnHome: true,
  fit(width, height, center) {
    const disc = {
      x: width / 2,
      y: height / 2,
      radius: Math.min(width, height) / 2 - RIM_MARGIN_PX,
    };
    return {
      projection: geoAzimuthalEquidistant()
        .rotate([-center.lon, -center.lat])
        // Distance on the map is scale × angle, so the antipode (π away) lands on the rim.
        .scale(disc.radius / Math.PI)
        .translate([disc.x, disc.y]),
      wrapOffsets: [0],
      contains: (x, y) => Math.hypot(x - disc.x, y - disc.y) <= disc.radius,
      shade: (image, subsolar) => shadeAzimuthal(image, subsolar, center, disc),
      clipShadeToMap: true,
      drawGrid: (ctx) => drawRangeGrid(ctx, disc),
      drawLabels: (ctx) => drawRangeLabels(ctx, disc),
    };
  },
};

function kmToPixels(km, disc) {
  return (km / HALF_CIRCUMFERENCE_KM) * disc.radius;
}

// A screen point at `distance` pixels from the centre along `bearingDeg`.
function pointAt(disc, bearingDeg, distance) {
  return [
    disc.x + distance * Math.sin(bearingDeg * DEG),
    disc.y - distance * Math.cos(bearingDeg * DEG),
  ];
}

/** Bearing spokes and distance rings, drawn under the land like the world's graticule. */
function drawRangeGrid(ctx, disc) {
  ctx.save();
  ctx.strokeStyle = MAP_COLORS.graticule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let bearing = 0; bearing < 360; bearing += SPOKE_STEP_DEG) {
    ctx.moveTo(disc.x, disc.y);
    ctx.lineTo(...pointAt(disc, bearing, disc.radius));
  }
  for (const km of RING_DISTANCES_KM) {
    const radius = kmToPixels(km, disc);
    ctx.moveTo(disc.x + radius, disc.y);
    ctx.arc(disc.x, disc.y, radius, 0, 2 * Math.PI);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Ring distances along the north spoke, with a light halo so they read on
 * the night side too, and bearings around the rim.
 */
function drawRangeLabels(ctx, disc) {
  ctx.save();
  ctx.font = LABEL_FONT;
  ctx.textBaseline = "bottom";
  ctx.textAlign = "left";
  ctx.lineJoin = "round";
  ctx.lineWidth = LABEL_HALO_WIDTH;
  ctx.strokeStyle = MAP_COLORS.rangeLabelHalo;
  ctx.fillStyle = MAP_COLORS.rangeLabel;
  for (const km of RING_DISTANCES_KM) {
    const position = [
      disc.x + RING_LABEL_SPOKE_GAP_PX,
      disc.y - kmToPixels(km, disc) - RING_LABEL_RING_GAP_PX,
    ];
    ctx.strokeText(formatKm(km), ...position);
    ctx.fillText(formatKm(km), ...position);
  }
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillStyle = MAP_COLORS.rimLabel;
  for (let bearing = 0; bearing < 360; bearing += SPOKE_STEP_DEG) {
    const label = COMPASS_POINTS[bearing] ?? formatBearing(bearing);
    ctx.fillText(label, ...pointAt(disc, bearing, disc.radius + RIM_LABEL_GAP_PX));
  }
  ctx.restore();
}
