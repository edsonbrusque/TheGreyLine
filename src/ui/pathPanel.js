/**
 * Path panel: the target (a pin, or a place picked on the map), the short
 * and long path to it from home, and its local time and Sun.
 */

import { baseCall } from "../pins/callsign.js";
import { hamqthProfileUrl } from "../pins/hamqth.js";
import { fillDefinitionList, fillTableRows } from "./dom.js";
import { formatBearing, formatKm, formatMiles, formatTimeInZone } from "./format.js";
import { describeAllDay, eventTimeNode, placeRows } from "./readouts.js";

// How to set a home is the map's to say, until the visitor closes that
// (main.js): this only says what the panel is for.
const HINT_NO_HOME = "The paths to a place, once home is set.";
const HINT_NO_TARGET = "Click the map or a pin for the short and long path from home.";
const HINT_AT_HOME = "That is home: there is no path to draw.";
// The path table's value columns: short path, long path.
const PATH_COLUMNS = 2;
const QRZ_PAGE_URL = "https://www.qrz.com/db/";

/**
 * `elements` holds the panel's DOM nodes: hint, table and its body (rows),
 * details and clearButton. Callback: onClearTarget().
 */
export function createPathPanel(elements, { onClearTarget }) {
  const { hint, table, rows, details, clearButton } = elements;
  clearButton.addEventListener("click", onClearTarget);

  return {
    /**
     * Reflects home and the target ({ lat, lon } or null), the pin that is
     * the target (or null), their paths (from pathsBetween, or null), the
     * time shown, the subsolar point, the target's sun times (from
     * sunTimes, or null) and its IANA time zone (null while unknown).
     */
    show({ home, target, pin, paths, time, subsolar, targetSunTimes, timeZone }) {
      clearButton.disabled = !target;
      hint.textContent = pathHint(home, target, pin, paths);
      table.hidden = !paths;
      if (paths) {
        fillPathRows(rows, paths);
      }
      if (!target) {
        details.replaceChildren();
        return;
      }
      // Rebuilt on every render (the times and the Sun change), which would
      // drop keyboard focus from a link; it is given back, without scrolling
      // the page back to it once a minute.
      const focusedLink = [...details.querySelectorAll("a")].indexOf(document.activeElement);
      fillDefinitionList(details, [
        ...(pin ? pinRows(pin) : []),
        ...(timeZone ? [["Local time", localTimeNode(time, timeZone)]] : []),
        ...placeRows(target, subsolar),
        ...sunriseRows(targetSunTimes, time),
      ]);
      if (focusedLink >= 0) {
        details.querySelectorAll("a")[focusedLink]?.focus({ preventScroll: true });
      }
    },
  };
}

function pathHint(home, target, pin, paths) {
  if (!home) {
    return HINT_NO_HOME;
  }
  if (!target) {
    return HINT_NO_TARGET;
  }
  if (!paths) {
    return HINT_AT_HOME;
  }
  if (pin?.approximate) {
    return `${pin.call} sits at the centre of ${pin.country ?? "its country"}; add its locator for truer paths.`;
  }
  return "";
}

function pinRows(pin) {
  if (pin.isLocator) {
    return [["Pin", `Centre of ${pin.call}`]];
  }
  return [
    ["Station", qrzLink(pin.call)],
    ...(pin.fromHamqth ? [["QTH", hamqthLink(pin)]] : []),
    ["Country", pin.country ?? "—"],
  ];
}

// The callsign, linked to the operator's qrz.com page (a portable call's
// page is its operator's own: VP9/W1AW → W1AW).
function qrzLink(call) {
  const operator = baseCall(call);
  return externalLink(QRZ_PAGE_URL + encodeURIComponent(operator), call, `${operator} on qrz.com`);
}

// The town in the station's HamQTH profile, linked to that profile.
function hamqthLink(pin) {
  const text = pin.qth ?? "HamQTH profile";
  return externalLink(hamqthProfileUrl(pin.call), text, "Position from HamQTH.com");
}

function externalLink(href, text, title) {
  const link = document.createElement("a");
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.title = title;
  link.textContent = text;
  return link;
}

function localTimeNode(time, timeZone) {
  const node = document.createElement("span");
  node.textContent = formatTimeInZone(time, timeZone);
  node.title = `${timeZone}, the time zone estimated from the position`;
  return node;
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
