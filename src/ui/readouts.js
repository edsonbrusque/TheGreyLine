/**
 * Read-only displays: the map legend, the pointer readout under the map,
 * the sun-times table and the Sun and Moon panel.
 */

import { BANDS, sunAltitudeDeg, bandForAltitude } from "../astro/twilight.js";
import { formatLatLonDM } from "../geo/coords.js";
import { pathsBetween } from "../geo/greatCircle.js";
import { latLonToLocator } from "../geo/maidenhead.js";
import { bandSwatchColor } from "../map/palette.js";
import {
  drawSun,
  drawMoon,
  drawHome,
  drawTarget,
  drawShortPathSample,
  drawLongPathSample,
  drawPinSample,
  drawApproximatePinSample,
} from "../map/markers.js";
import {
  fillDefinitionList,
  fillReadoutParts,
  fillTableRows,
  legendItem,
  legendSwatch,
  onPixelRatioChange,
} from "./dom.js";
import { utcDaysBetween } from "../time/timeParams.js";
import {
  formatBearing,
  formatDegrees,
  formatKm,
  formatMiles,
  formatUtcDay,
  formatUtcTime,
} from "./format.js";

const LEGEND_ICON_SIZE = 22;
// A sun-times row: the event's name, then its morning and evening times.
const SUN_TIMES_COLUMNS = 2;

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
    list.append(legendItem(legendSwatch(bandSwatchColor(band.key)), band.name));
  }
  const symbols = [
    [drawSun, "Sun overhead"],
    [drawMoon, "Moon overhead"],
    [drawHome, "Home"],
    [drawTarget, "Target"],
    [drawShortPathSample, "Short path"],
    [drawLongPathSample, "Long path"],
    [drawPinSample, "Pin"],
    [drawApproximatePinSample, "Pin at its country's centre"],
  ];
  for (const [draw, label] of symbols) {
    list.append(legendItem(symbolIcon(draw), label));
  }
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
 * locator, Sun altitude and light. Shared by the pointer line and the panels.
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

/** describePlace() as [term, value] rows for a panel's details list. */
export function placeRows(place, subsolar) {
  const facts = describePlace(place, subsolar);
  return [
    ["Locator", facts.locator],
    ["Position", facts.position],
    ["Sun altitude", facts.sunAltitude],
    ["Light", facts.light],
  ];
}

/**
 * The pointer line under the map, in the three parts app.css sets on one,
 * two or three lines: { place, sun, path }, as "position · locator", "Sun
 * −3.2° · Civil twilight" and, with a home, the short path from it: "243°,
 * 16,215 km (10,075 mi) from home" (null without one). app.css counts on
 * their longest: 30, 34 and 37 characters.
 */
export function describePointer(place, subsolar, home) {
  const facts = describePlace(place, subsolar);
  const paths = home && pathsBetween(home, place);
  let path = null;
  if (paths) {
    const { bearingDeg, distanceKm } = paths.short;
    path = `${formatBearing(bearingDeg)}, ${formatKm(distanceKm)} (${formatMiles(distanceKm)}) from home`;
  } else if (home) {
    path = "at home";
  }
  return {
    place: `${facts.position} · ${facts.locator}`,
    sun: `Sun ${facts.sunAltitude} · ${facts.light}`,
    path,
  };
}

/** Shows describePointer()'s parts in the pointer line, each a span for app.css to place. */
export function fillPointerReadout(readout, { place, sun, path }) {
  const parts = fillReadoutParts(readout, [place, sun, path].filter(Boolean));
  if (path) {
    parts.at(-1).classList.add("readout-path");
  }
}

/**
 * Fills a table body with one row per band edge from sunTimes(): the
 * event's name, then the morning and evening times in UTC, marked when on
 * another UTC date than `shownDate` (see eventTimeNode).
 */
export function fillSunTimesTable(body, rows, shownDate) {
  fillTableRows(
    body,
    rows.map(({ band, morning, evening, allDay }) =>
      allDay
        ? [band.edgeLabel, describeAllDay(band, allDay)]
        : [band.edgeLabel, eventTimeNode(morning, shownDate), eventTimeNode(evening, shownDate)],
    ),
    SUN_TIMES_COLUMNS,
  );
}

/** "Sun up all day" for the day edge, "Sun above −6.0° all day" for a twilight edge. */
export function describeAllDay(band, allDay) {
  if (band.key === "day") {
    return allDay === "above" ? "Sun up all day" : "Sun down all day";
  }
  return `Sun ${allDay} ${formatDegrees(band.above)} all day`;
}

/**
 * A crossing's time in UTC, "11:58", or "—" when there is none that day.
 * A place's day can straddle two UTC dates, so a time on another UTC date
 * than `shownDate` (the moment the page shows) gets a small "+1d" or "−1d",
 * titled with its full date.
 */
export function eventTimeNode(date, shownDate) {
  const node = document.createElement("span");
  if (!date) {
    node.textContent = "—";
    return node;
  }
  node.textContent = formatUtcTime(date);
  const days = utcDaysBetween(shownDate, date);
  if (days !== 0) {
    const marker = document.createElement("span");
    marker.className = "day-offset";
    marker.textContent = `${days > 0 ? "+" : "−"}${Math.abs(days)}d`;
    marker.title = formatUtcDay(date);
    node.append(marker);
  }
  return node;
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
