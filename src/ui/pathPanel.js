/**
 * Path panel: the target picked on the map, the short and long path to it
 * from home, and what the Sun is doing there.
 */

import { fillDefinitionList, fillTableRows } from "./dom.js";
import { formatBearing, formatKm, formatMiles } from "./format.js";
import { describeAllDay, eventTimeNode, placeRows } from "./readouts.js";

const HINT_NO_HOME = "Set home, then click the map for the paths to any place.";
const HINT_NO_TARGET = "Click the map for the short and long path from home.";
const HINT_AT_HOME = "That is home: there is no path to draw.";
// The path table's value columns: short path, long path.
const PATH_COLUMNS = 2;

/**
 * `elements` holds the panel's DOM nodes: hint, table and its body (rows),
 * details and clearButton. Callback: onClearTarget().
 */
export function createPathPanel(elements, { onClearTarget }) {
  const { hint, table, rows, details, clearButton } = elements;
  clearButton.addEventListener("click", onClearTarget);

  return {
    /**
     * Reflects home and the target ({ lat, lon } or null), their paths
     * (from pathsBetween, or null), the time shown, the subsolar point and
     * the target's sun times (from sunTimes, or null).
     */
    show({ home, target, paths, time, subsolar, targetSunTimes }) {
      clearButton.disabled = !target;
      hint.textContent = pathHint(home, target, paths);
      table.hidden = !paths;
      if (paths) {
        fillPathRows(rows, paths);
      }
      if (!target) {
        details.replaceChildren();
        return;
      }
      fillDefinitionList(details, [
        ...placeRows(target, subsolar),
        ...sunriseRows(targetSunTimes, time),
      ]);
    },
  };
}

function pathHint(home, target, paths) {
  if (!home) {
    return HINT_NO_HOME;
  }
  if (!target) {
    return HINT_NO_TARGET;
  }
  return paths ? "" : HINT_AT_HOME;
}

function fillPathRows(body, { short, long }) {
  fillTableRows(
    body,
    [
      ["Bearing", formatBearing(short.bearingDeg), formatBearing(long.bearingDeg)],
      ["Return bearing", formatBearing(short.returnBearingDeg), formatBearing(long.returnBearingDeg)],
      ["Distance", distanceLines(short.distanceKm), distanceLines(long.distanceKm)],
    ],
    PATH_COLUMNS,
  );
}

// A distance on two lines: kilometres, then miles.
function distanceLines(km) {
  const node = document.createElement("span");
  for (const text of [formatKm(km), formatMiles(km)]) {
    const line = document.createElement("span");
    line.className = "cell-line";
    line.textContent = text;
    node.append(line);
  }
  return node;
}

// The target's sunrise and sunset rows, from the day edge of its sun times.
function sunriseRows(targetSunTimes, time) {
  if (!targetSunTimes) {
    return [];
  }
  const { band, morning, evening, allDay } = targetSunTimes.rows.find(
    (row) => row.band.key === "day",
  );
  if (allDay) {
    return [[band.edgeLabel, describeAllDay(band, allDay)]];
  }
  return [
    ["Sunrise, UTC", eventTimeNode(morning, time)],
    ["Sunset, UTC", eventTimeNode(evening, time)],
  ];
}
