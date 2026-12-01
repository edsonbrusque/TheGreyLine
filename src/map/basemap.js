/**
 * The static map underneath the shading: ocean, graticule, land, borders and
 * coastlines from Natural Earth (via the world-atlas package).
 */

import { geoGraticule, geoPath } from "d3-geo";
import { feature, mesh } from "topojson-client";
import { MAP_COLORS } from "./palette.js";

const GRATICULE_STEP_DEG = 30;
const EQUATOR = {
  type: "LineString",
  coordinates: [
    [-180, 0],
    [-90, 0],
    [0, 0],
    [90, 0],
    [180, 0],
  ],
};

/**
 * Loads land and borders. The 1:50m data is about 240 KB gzipped, so it is
 * a separate chunk fetched after the page and controls are up.
 */
export async function loadWorld() {
  const { default: topology } = await import("world-atlas/countries-50m.json");
  return {
    land: feature(topology, topology.objects.land),
    // Internal borders only: arcs shared by two countries.
    borders: mesh(topology, topology.objects.countries, (a, b) => a !== b),
  };
}

/** Draws the basemap with `projection` into `ctx`; `world` may still be null while loading. */
export function drawBasemap(ctx, projection, world) {
  const path = geoPath(projection, ctx);

  ctx.beginPath();
  path({ type: "Sphere" });
  ctx.fillStyle = MAP_COLORS.ocean;
  ctx.fill();

  strokePath(ctx, path, geoGraticule().step([GRATICULE_STEP_DEG, GRATICULE_STEP_DEG])(), MAP_COLORS.graticule, 1);
  strokePath(ctx, path, EQUATOR, MAP_COLORS.equator, 1);

  if (!world) {
    return;
  }
  // The land outline is the costliest path; build it once for fill and coastline.
  const land = new Path2D();
  geoPath(projection, land)(world.land);
  ctx.fillStyle = MAP_COLORS.land;
  ctx.fill(land);
  strokePath(ctx, path, world.borders, MAP_COLORS.border, 0.6);
  ctx.strokeStyle = MAP_COLORS.coast;
  ctx.lineWidth = 0.7;
  ctx.stroke(land);
}

function strokePath(ctx, path, geometry, color, lineWidth) {
  ctx.beginPath();
  path(geometry);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}
