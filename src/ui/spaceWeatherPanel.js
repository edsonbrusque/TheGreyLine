/**
 * The space weather part of the Sun and Moon panel: NOAA's latest solar
 * flux, Kp, X-ray class and scale levels, with NOAA's word on HF for each
 * level that has one. It shows the present, whatever time the page shows.
 */

import { HF_EFFECTS, LEVEL_NAMES, SCALES } from "../conditions/scales.js";
import { kpAt, REFRESH_MINUTES } from "../conditions/swpc.js";
import { fillDefinitionList } from "./dom.js";
import { formatKp, formatUtcDayMonth, formatUtcTime } from "./format.js";

const LOADING = "(reading NOAA's data…)";
const NOTHING_READ = "(NOAA)";
const UNAVAILABLE = "unavailable";
const ALL_FAILED = `NOAA's data could not be read. The page tries again every ${REFRESH_MINUTES} minutes.`;

/**
 * `elements` holds the part's DOM nodes: time (in the heading), details (a
 * definition list) and effects (a paragraph).
 */
export function createSpaceWeatherPanel(elements) {
  // What the part shows: { conditions, kpNow }. It is shown on every frame
  // of a slider drag, but changes only with a reading or a new Kp slot.
  let shown = null;

  return {
    /**
     * Reflects fetchConditions()'s result (null before it first comes);
     * `now` picks the Kp slot.
     */
    show(conditions, now) {
      const kpNow = kpAt(conditions?.kp, now);
      if (shown && shown.conditions === conditions && shown.kpNow === kpNow) {
        return;
      }
      shown = { conditions, kpNow };
      fill(elements, conditions, kpNow);
    },
  };
}

function fill({ time, details, effects }, conditions, kpNow) {
  if (!conditions) {
    time.textContent = LOADING;
    details.replaceChildren();
    effects.textContent = "";
    return;
  }
  const { flux, kp, scales, xray, readAt } = conditions;
  const nothingRead = !flux && !kp && !scales && !xray;
  time.textContent = nothingRead ? NOTHING_READ : `(NOAA, read ${formatUtcTime(readAt)} UTC)`;
  fillDefinitionList(details, [
    ["Solar flux", flux ? `${Math.round(flux.sfu)} sfu, ${formatUtcDayMonth(flux.time)}` : UNAVAILABLE],
    ["Kp", kpNow ? formatKp(kpNow) : UNAVAILABLE],
    ["X-rays", xray ?? UNAVAILABLE],
    ["NOAA scales", scales ? SCALES.map((scale) => `${scale}${scales[scale]}`).join(" ") : UNAVAILABLE],
  ]);
  effects.textContent = nothingRead ? ALL_FAILED : describeEffects(scales);
}

// "R1 (Minor): Weak or minor degradation …" for each scale above 0 whose
// level NOAA gives an HF effect.
function describeEffects(scales) {
  if (!scales) {
    return "";
  }
  return SCALES.flatMap((scale) => {
    const level = scales[scale];
    const effect = HF_EFFECTS[scale][level];
    return effect ? [`${scale}${level} (${LEVEL_NAMES[level]}): ${asSentence(effect)}`] : [];
  }).join(" ");
}

// NOAA's G effects are clauses; the others are already sentences.
function asSentence(text) {
  return text.endsWith(".") ? text : `${text}.`;
}
