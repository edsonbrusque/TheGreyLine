/**
 * Read-only displays: the map legend, the pointer readout under the map and
 * the Sun and Moon panel.
 */

import { BANDS, sunAltitudeDeg, bandForAltitude } from "../astro/twilight.js";
import { formatLatLonDM } from "../geo/coords.js";
import { latLonToLocator } from "../geo/maidenhead.js";
import { bandSwatchColor } from "../map/palette.js";
import { drawSun, drawMoon, drawHome } from "../map/markers.js";
import { fillDefinitionList, onPixelRatioChange } from "./dom.js";
import { formatDegrees } from "./format.js";

const LEGEND_ICON_SIZE = 22;

/**
 * Fills the legend: one swatch per band, then the map symbols. The symbols
 * are drawn for the screen's pixel ratio, so they are redrawn when it changes.
 */
export function createLegend(list) {
  fillLegend(list);
  onPixelRatioChange(() => fillLegend(list));
}

function fillLegend(list) {
  list.replaceChildren();
  for (const band of BANDS) {
    const swatch = document.createElement("span");
    swatch.className = "legend-swatch";
    swatch.style.background = bandSwatchColor(band.key);
    list.append(legendItem(swatch, band.name));
  }
  const symbols = [
    [drawSun, "Sun overhead"],
    [drawMoon, "Moon overhead"],
    [drawHome, "Home"],
  ];
  for (const [draw, label] of symbols) {
    list.append(legendItem(symbolIcon(draw), label));
  }
}

function legendItem(icon, label) {
  const item = document.createElement("li");
  const text = document.createElement("span");
  text.textContent = label;
  item.append(icon, text);
  return item;
}

function symbolIcon(draw) {
  // Whole device pixels: a fractional ratio (1.25, 1.5) would otherwise be
  // truncated by the canvas size and leave the drawing scaled past its edge.
  const devicePixels = Math.round(LEGEND_ICON_SIZE * (window.devicePixelRatio || 1));
  const scale = devicePixels / LEGEND_ICON_SIZE;
  const canvas = document.createElement("canvas");
  canvas.width = devicePixels;
  canvas.height = devicePixels;
  canvas.style.width = `${LEGEND_ICON_SIZE}px`;
  canvas.style.height = `${LEGEND_ICON_SIZE}px`;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  draw(ctx, LEGEND_ICON_SIZE / 2, LEGEND_ICON_SIZE / 2);
  return canvas;
}

/**
 * What the app shows about a place ({ lat, lon }), formatted: position,
 * locator, Sun altitude and light. Shared by the pointer line and home panel.
 */
export function describePlace(place, subsolar) {
  const altitude = sunAltitudeDeg(place.lat, place.lon, subsolar);
  return {
    position: formatLatLonDM(place.lat, place.lon),
    locator: latLonToLocator(place.lat, place.lon),
    sunAltitude: formatDegrees(altitude),
    light: bandForAltitude(altitude).name,
  };
}

/** The pointer line under the map: "position · locator · Sun −3.2° · Civil twilight". */
export function describePointer(place, subsolar) {
  const facts = describePlace(place, subsolar);
  return [facts.position, facts.locator, `Sun ${facts.sunAltitude}`, facts.light].join(" · ");
}

/** Fills the Sun and Moon panel. */
export function showSky(list, { subsolar, sublunar, phase }) {
  const percentLit = Math.round(phase.fraction * 100);
  fillDefinitionList(list, [
    ["Sun overhead", formatLatLonDM(subsolar.lat, subsolar.lon)],
    ["Moon overhead", formatLatLonDM(sublunar.lat, sublunar.lon)],
    ["Moon", `${percentLit}% lit, ${phase.waxing ? "waxing" : "waning"}`],
  ]);
}
