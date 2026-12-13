/**
 * Best times card: a timeline of the day, twilight and night at home and at
 * the target, the greyline windows they share, how dark each path is,
 * NOAA's Kp and how often WSPR heard the path on each band, with a readout
 * of the minute under the pointer (or the time shown).
 */

import { greylineWindowFrom, SEARCH_DAYS } from "../astro/bestTimes.js";
import { BANDS, GREYLINE_BAND_KEY } from "../astro/twilight.js";
import { HF_EFFECTS, MAX_LEVEL, stormEffectOnPath } from "../conditions/scales.js";
import { kpAt } from "../conditions/swpc.js";
import {
  bandStep,
  countsAt,
  countsOverSpan,
  MAX_RADIUS_KM,
  WSPR_BANDS,
  WSPR_DAYS,
} from "../conditions/wspr.js";
import { bandSwatchColor, darknessSwatchColor } from "../map/palette.js";
import { floorToMinute, MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from "../time/timeParams.js";
import { fillReadoutParts, legendItem, legendSwatch } from "./dom.js";
import { formatKp, formatUtcDayMonth, formatUtcShort, formatUtcTime } from "./format.js";

// How to set a home is the map's to say, until the visitor closes that
// (main.js): this only says what the card is for.
const HINT_NO_HOME = "The best times to work a place, once home is set.";
const HINT_NO_TARGET = "Click the map or a pin for the best times to work it.";
const HINT_AT_HOME = "That is home: there is no path to time.";
const NONE_BEFORE = `None in the ${SEARCH_DAYS} days before.`;
const NONE_AFTER = `None in the ${SEARCH_DAYS} days after.`;
const ANY_PATH = "Any way round";
const NO_KP = "NOAA could not be read";
const AXIS_HOUR_STEP = 6;
const GREYLINE_COLOR = "var(--accent)";
const NO_COLOR = "transparent";
// Kp blocks: quiet ones grey, storms from the accent (G1) to red (G5), at
// this strength when measured or estimated, fainter when predicted.
const KP_QUIET_COLOR = "var(--muted)";
const KP_STORM_COLORS = ["var(--accent)", "var(--error)"];
const KP_MEASURED_PERCENT = 75;
const KP_PREDICTED_PERCENT = 50;
const PATHS = ["short", "long"];
// Band rows, by bandStep: the bare track where the path was never heard,
// then the --band-step colours, lighter the more often it was; a hatch
// where too few stations were on the air to tell. The key's thirds are
// bandStep's.
const BAND_STEP_COLORS = [
  "var(--surface-2)",
  "var(--band-step-1)",
  "var(--band-step-2)",
  "var(--band-step-3)",
];
const BAND_HATCH =
  "repeating-linear-gradient(135deg, var(--border-strong) 0 1px, transparent 1px 4px)";
const BAND_KEY = [
  [BAND_STEP_COLORS[0], "Not heard"],
  [BAND_STEP_COLORS[1], "Heard on under ⅓ of the days tested"],
  [BAND_STEP_COLORS[2], "⅓ to ⅔"],
  [BAND_STEP_COLORS[3], "⅔ or more"],
  [BAND_HATCH, "Too few stations to tell"],
];
// Why the band rows are empty, by main.js's reason, shown in the first.
const NO_BANDS = {
  "same-square": "Home and the target share a grid square",
  "other-date": `WSPR's last ${WSPR_DAYS} days do not describe this date`,
  reading: "Reading wspr.live…",
  failed: "wspr.live could not be read",
};
const GREYLINE_BAND_NAME = BANDS.find((band) => band.key === GREYLINE_BAND_KEY).name;
const NOTE =
  `Greyline here is ${GREYLINE_BAND_NAME.toLowerCase()}, and a path is dark where the Sun ` +
  `has set. Kp is NOAA's, every 3 hours, fainter where predicted. Geomagnetic storms show ` +
  `orange (G1) to red (G5), and from G2 the readout gives NOAA's word on HF; at G2 only for ` +
  `a path reaching high geomagnetic latitudes. The band rows are WSPR spots from the last ` +
  `${WSPR_DAYS} days, the same each day: for each half-hour, on how many of the days a ` +
  `station near one end heard one near the other (within ${MAX_RADIUS_KM} km, less on short ` +
  `paths), of the days a transmitter in one area was heard while a receiver in the other ` +
  `was listening. WSPR decodes signals far below ` +
  `the noise, often from a few watts, so a path heard there was open but not necessarily ` +
  `workable on SSB; nor does WSPR say which way round the signal went.`;

/**
 * `elements` holds the card's DOM nodes: hint, body (shown with a result),
 * axis, the tracks (homeTrack, targetTrack, targetLabel, greylineTrack,
 * shortPathTrack, longPathTrack, kpTrack; the band rows are added after
 * them), overlay (over the tracks, taking the pointer) with its grid and
 * marker, readout, previousButton, nextButton and windowNotice; and, kept
 * in the page's help, bandKey (a .legend list) and note. Callback:
 * onSetTime(date).
 */
export function createBestTimesPanel(elements, { onSetTime }) {
  const { hint, body, overlay, marker, readout, previousButton, nextButton, windowNotice } =
    elements;
  // What the card shows: { home, target, result, targetName, conditions,
  // bands }. The card is shown on every frame of a slider drag, so its
  // tracks are rebuilt only when what they draw changes.
  let shown = null;
  let shownTime = null;
  let pointerX = null; // the pointer's clientX while it is over the tracks
  let shownReadout = null; // what the readout says, its parts joined
  const bandTracks = addBandRows(overlay);

  elements.note.textContent = NOTE;
  elements.bandKey.replaceChildren(
    ...BAND_KEY.map(([background, label]) => legendItem(legendSwatch(background), label)),
  );
  previousButton.addEventListener("click", () => stepWindow(-1));
  nextButton.addEventListener("click", () => stepWindow(+1));
  // The overlay and the buttons are in the body, shown only with a result;
  // only a leave can come after it is hidden.
  overlay.addEventListener("pointermove", (event) => {
    pointerX = event.clientX;
    showReadout();
  });
  overlay.addEventListener("pointerleave", () => {
    pointerX = null;
    if (shown) {
      showReadout();
    }
  });
  overlay.addEventListener("click", (event) => onSetTime(timeAt(event.clientX)));

  // The minute at `clientX` across the tracks, in the span shown now.
  function timeAt(clientX) {
    const { start, end } = shown.result;
    const box = overlay.getBoundingClientRect();
    const fraction = (clientX - box.left) / box.width;
    const time = floorToMinute(new Date(start.getTime() + fraction * (end - start)));
    return new Date(Math.min(Math.max(time, start), end - MS_PER_MINUTE));
  }

  // The minute under the pointer, read again each time: a click can move
  // the span under a pointer that stays still.
  function showReadout() {
    const { result, targetName, conditions, bands } = shown;
    const time = pointerX === null ? shownTime : timeAt(pointerX);
    const parts = describeMinute(result, targetName, time, conditions?.kp, bands.counts);
    // The card is shown on every frame of a slider drag: the readout's
    // spans are rebuilt only when what they say changes.
    const text = parts.join("\n");
    if (text !== shownReadout) {
      shownReadout = text;
      fillReadoutParts(readout, parts);
    }
  }

  // Shows the previous (-1) or next (+1) greyline window at its middle.
  function stepWindow(direction) {
    const found = greylineWindowFrom(shown.home, shown.target, shownTime, direction);
    if (found) {
      onSetTime(found.showAt);
    } else {
      windowNotice.textContent = direction > 0 ? NONE_AFTER : NONE_BEFORE;
    }
  }

  return {
    /**
     * Reflects home and the target ({ lat, lon } or null), the pin that is
     * the target (or null), the time shown, their best times (from
     * bestTimes: null at home, or while either is missing), the space
     * weather (from fetchConditions, or null before it is first read) and
     * what the band rows show: { counts } (parseBandCounts') or { reason }
     * (a key of NO_BANDS).
     */
    show({ home, target, pin, time, bestTimes, conditions, bands }) {
      hint.textContent = cardHint(home, target, bestTimes);
      body.hidden = !bestTimes;
      if (!bestTimes) {
        shown = null;
        pointerX = null;
        return;
      }
      const targetName = pin ? pin.call : "Target";
      const changed = bestTimes !== shown?.result || targetName !== shown.targetName;
      const conditionsChanged = changed || conditions !== shown.conditions;
      const bandsChanged =
        changed || bands.counts !== shown.bands.counts || bands.reason !== shown.bands.reason;
      shown = { home, target, result: bestTimes, targetName, conditions, bands };
      if (changed) {
        fillCard(elements, bestTimes, targetName);
      }
      if (bandsChanged) {
        fillBandTracks(bandTracks, bestTimes, bands);
      }
      if (conditionsChanged) {
        fillKpTrack(elements.kpTrack, bestTimes, conditions);
      }
      // A notice that no window was found holds until the time or target changes.
      if (changed || time.getTime() !== shownTime?.getTime()) {
        windowNotice.textContent = "";
      }
      shownTime = time;
      marker.style.left = `${percentAt(bestTimes, time)}%`;
      showReadout();
    },
  };
}

function cardHint(home, target, bestTimes) {
  if (!home) {
    return HINT_NO_HOME;
  }
  if (!target) {
    return HINT_NO_TARGET;
  }
  return bestTimes ? "" : HINT_AT_HOME;
}

function fillCard(elements, result, targetName) {
  const { axis, grid, homeTrack, targetTrack, targetLabel, greylineTrack } = elements;
  fillAxis(axis, grid, result);
  targetLabel.textContent = targetName;
  homeTrack.style.background = bandGradient(result, result.homeBands);
  targetTrack.style.background = bandGradient(result, result.targetBands);
  greylineTrack.style.background = greylineGradient(result);
  fillPathTrack(elements.shortPathTrack, result, "short");
  fillPathTrack(elements.longPathTrack, result, "long");
}

// Each day's date over its middle, then every AXIS_HOUR_STEP the hour above
// the tracks and a line down them, stronger at the midnight between days.
function fillAxis(axis, grid, result) {
  const labels = [];
  const lines = [];
  const stepMs = AXIS_HOUR_STEP * MS_PER_HOUR;
  for (let offset = 0; offset < result.end - result.start; offset += stepMs) {
    const time = new Date(result.start.getTime() + offset);
    const percent = percentAt(result, time);
    const isMidnight = offset % MS_PER_DAY === 0;
    if (isMidnight) {
      const middle = new Date(time.getTime() + MS_PER_DAY / 2);
      labels.push(placed("axis-day", formatUtcDayMonth(time), percentAt(result, middle)));
    }
    labels.push(placed("axis-hour", formatUtcTime(time).slice(0, 2), percent));
    // The first midnight is the tracks' left edge, which needs no strong line.
    lines.push(placed(isMidnight && offset > 0 ? "grid-line is-midnight" : "grid-line", "", percent));
  }
  axis.replaceChildren(...labels);
  grid.replaceChildren(...lines);
}

function placed(className, text, percent) {
  const node = document.createElement("span");
  node.className = className;
  node.textContent = text;
  node.style.left = `${percent}%`;
  return node;
}

function fillPathTrack(track, result, which) {
  track.textContent = result.darkness ? "" : ANY_PATH;
  track.style.background = result.darkness
    ? gradient(
        result,
        result.darkness.map((slot) => ({
          color: darknessSwatchColor(slot[which]),
          start: slot.start,
          end: slot.end,
        })),
      )
    : "";
}

function bandGradient(result, intervals) {
  return gradient(
    result,
    intervals.map(({ band, start, end }) => ({ color: bandSwatchColor(band.key), start, end })),
  );
}

function greylineGradient(result) {
  return gradient(
    result,
    withGaps(
      result,
      result.windows.map(({ start, end }) => ({ color: GREYLINE_COLOR, start, end })),
    ),
  );
}

// NOAA's Kp blocks over the span, or a note where it has none.
function fillKpTrack(track, result, conditions) {
  const slots = (conditions?.kp ?? []).filter(
    (slot) => slot.end > result.start && slot.start < result.end,
  );
  // Before NOAA's data is first read, the row stays empty.
  track.textContent = conditions && !slots.length ? noKpReason(result, conditions.kp) : "";
  track.style.background = slots.length
    ? gradient(
        result,
        withGaps(
          result,
          slots.map((slot) => ({ color: kpColor(slot), start: slot.start, end: slot.end })),
        ),
      )
    : "";
}

// Why the span has no Kp: NOAA's file covers only about a week back and two
// or three days ahead, or it could not be read.
function noKpReason(result, slots) {
  if (!slots) {
    return NO_KP;
  }
  return result.start >= slots.at(-1).end
    ? `Forecast ends ${formatUtcShort(slots.at(-1).end)}`
    : `Data starts ${formatUtcShort(slots[0].start)}`;
}

function kpColor({ gLevel, kind }) {
  const [low, high] = KP_STORM_COLORS;
  const base = gLevel
    ? `color-mix(in srgb, ${high} ${((gLevel - 1) / (MAX_LEVEL - 1)) * 100}%, ${low})`
    : KP_QUIET_COLOR;
  const percent = kind === "predicted" ? KP_PREDICTED_PERCENT : KP_MEASURED_PERCENT;
  return `color-mix(in srgb, ${base} ${percent}%, ${NO_COLOR})`;
}

// A label and a track for each of WSPR_BANDS, placed after the other rows:
// the overlay, last in the timeline, covers however many rows come before
// it. Returns the tracks.
function addBandRows(overlay) {
  return WSPR_BANDS.map(({ name }) => {
    const label = document.createElement("span");
    label.className = "timeline-label";
    label.textContent = name;
    const track = document.createElement("div");
    track.className = "timeline-track band-track";
    overlay.before(label, track);
    return track;
  });
}

// The band rows over the span: `counts`, the same each day, or in the first
// row the `reason` there are none.
function fillBandTracks(tracks, result, { counts, reason }) {
  const spans = counts && countsOverSpan(counts, result.start, result.end);
  WSPR_BANDS.forEach(({ code }, index) => {
    const track = tracks[index];
    track.textContent = index === 0 && reason ? NO_BANDS[reason] : "";
    track.style.background = spans ? bandBackground(result, spans[code]) : "";
    // Rows with no counts are outlined: a bare track is the key's "Not heard".
    track.classList.toggle("is-empty", !spans);
  });
}

// A band row's half-hours, each in its step's colour, with the hatch
// showing through where too few stations were on the air.
function bandBackground(result, spans) {
  const stops = spans.map(({ start, end, ...count }) => {
    const step = bandStep(count);
    return { color: step === null ? NO_COLOR : BAND_STEP_COLORS[step], start, end };
  });
  return `${gradient(result, stops)}, ${BAND_HATCH}`;
}

// Stops in time order, with the span's gaps around them filled with NO_COLOR.
function withGaps(result, stops) {
  const filled = [];
  let from = result.start;
  for (const stop of stops) {
    if (stop.start > from) {
      filled.push({ color: NO_COLOR, start: from, end: stop.start });
    }
    filled.push(stop);
    from = stop.end;
  }
  if (from < result.end) {
    filled.push({ color: NO_COLOR, start: from, end: result.end });
  }
  return filled;
}

// A left-to-right gradient of hard-edged { color, start, end } stops over
// the span, neighbours of one colour joined to keep it short. Stops may
// reach past the span (the bands and windows do): CSS draws only the part
// between 0% and 100%.
function gradient(result, stops) {
  const joined = [];
  for (const stop of stops) {
    const last = joined.at(-1);
    if (last && last.color === stop.color) {
      last.end = stop.end;
    } else {
      joined.push({ ...stop });
    }
  }
  const parts = joined.map(
    ({ color, start, end }) => `${color} ${percentAt(result, start)}% ${percentAt(result, end)}%`,
  );
  return `linear-gradient(to right, ${parts.join(", ")})`;
}

// Where `date` falls across the span, in percent, to three decimals.
function percentAt({ start, end }, date) {
  return Math.round(((date - start) / (end - start)) * 100_000) / 1000;
}

// The readout's parts, which app.css sets in a row or a line each: "1 Dec
// 21:40 UTC", "Home: Civil twilight", "W1AW: Day", "Short path all dark",
// "Long path 30% dark", "Kp 1.33", "WSPR days heard: 160 m 6/7"; in a
// greyline window, that window's two parts instead of each end's band, so
// the count stays the same. `kpSlots` are parseKp's, `bandCounts` the
// counts the band rows draw, if any.
function describeMinute(result, targetName, time, kpSlots, bandCounts) {
  const parts = [formatUtcShort(time)];
  const span = result.windows.find((entry) => time >= entry.start && time < entry.end);
  if (span) {
    parts.push(...describeWindow(span, targetName));
  } else {
    parts.push(
      `Home: ${bandAt(result.homeBands, time).name}`,
      `${targetName}: ${bandAt(result.targetBands, time).name}`,
    );
  }
  const slot = result.darkness?.find((entry) => time >= entry.start && time < entry.end);
  if (slot) {
    parts.push(`Short path ${describeDarkness(slot.short)}`, `Long path ${describeDarkness(slot.long)}`);
  }
  const kpSlot = kpAt(kpSlots, time);
  if (kpSlot) {
    parts.push(describeKp(kpSlot, result.reach));
  }
  if (bandCounts) {
    parts.push(describeBands(bandCounts, time));
  }
  return parts;
}

// "WSPR days heard: 40 m 6/7, 30 m 7/7": each band heard in the half-hour
// holding `time`, on how many of the days it was tested; or that none was,
// or that too few stations were on the air on any band to tell.
function describeBands(bandCounts, time) {
  const atTime = countsAt(bandCounts, time);
  const counts = WSPR_BANDS.map(({ code, name }) => ({ name, ...atTime[code] }));
  const testedEnough = counts.filter((count) => bandStep(count) !== null);
  if (!testedEnough.length) {
    return "WSPR: too few stations";
  }
  const heardBands = testedEnough.filter((count) => count.heard > 0);
  if (!heardBands.length) {
    return "WSPR: nothing heard";
  }
  const listed = heardBands.map((count) => `${count.name} ${count.heard}/${count.tested}`);
  return `WSPR days heard: ${listed.join(", ")}`;
}

// "Kp 2.33", "Kp 4.67, predicted (G1)", "Kp 7.00 (G3): HF radio may be
// intermittent". At G2 NOAA's line applies only to a path reaching high
// geomagnetic latitudes (see stormEffectOnPath): named when only one does.
function describeKp(slot, reach) {
  const { gLevel } = slot;
  let text = `Kp ${formatKp(slot)}`;
  if (gLevel) {
    text += ` (G${gLevel})`;
  }
  const affected = PATHS.filter((which) => stormEffectOnPath(gLevel, reach?.[which]));
  if (affected.length) {
    text += `: ${HF_EFFECTS.G[gLevel]}`;
  }
  if (affected.length === 1) {
    const [which] = affected;
    text += ` (${which} path, to ${Math.round(reach[which])}° geomagnetic)`;
  }
  return text;
}

// "Greyline at both 22:10–22:28 (18 min)" and "Home dusk, W1AW dusk"
function describeWindow(span, targetName) {
  const minutes = Math.round((span.end - span.start) / MS_PER_MINUTE);
  return [
    `Greyline at both ${formatUtcTime(span.start)}–${formatUtcTime(span.end)}` +
      ` (${minutes ? `${minutes} min` : "under 1 min"})`,
    `Home ${span.homeTwilight}, ${targetName} ${span.targetTwilight}`,
  ];
}

function bandAt(intervals, time) {
  return (intervals.find((interval) => time < interval.end) ?? intervals.at(-1)).band;
}

function describeDarkness(share) {
  if (share === 1) {
    return "all dark";
  }
  if (share === 0) {
    return "all sunlit";
  }
  // Kept off 0% and 100%, which would read as all sunlit or all dark.
  const percent = Math.min(99, Math.max(1, Math.round(share * 100)));
  return `${percent}% dark`;
}
