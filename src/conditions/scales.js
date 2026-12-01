/**
 * NOAA's space weather scales (https://www.swpc.noaa.gov/noaa-scales-explanation,
 * read 2026-12-01): what each level of radio blackout (R), solar radiation
 * storm (S) and geomagnetic storm (G) does to HF radio, in NOAA's words.
 * Levels run from 0 (none) to 5.
 */

// The scales, by NOAA's letters.
export const SCALES = ["R", "S", "G"];
export const LEVEL_NAMES = ["None", "Minor", "Moderate", "Strong", "Severe", "Extreme"];
export const MAX_LEVEL = LEVEL_NAMES.length - 1;

// Each scale's effects, indexed by level; level 0 has none, and NOAA lists
// none on HF at G1. R and S are NOAA's sentences, G its clauses.
export const HF_EFFECTS = {
  R: [
    null,
    "Weak or minor degradation of HF radio communication on sunlit side, occasional loss of radio contact.",
    "Limited blackout of HF radio communication on sunlit side, loss of radio contact for tens of minutes.",
    "Wide area blackout of HF radio communication, loss of radio contact for about an hour on sunlit side of Earth.",
    "HF radio communication blackout on most of the sunlit side of Earth for one to two hours. HF radio contact lost during this time.",
    "Complete HF (high frequency) radio blackout on the entire sunlit side of the Earth lasting for a number of hours. This results in no HF radio contact with mariners and en route aviators in this sector.",
  ],
  S: [
    null,
    "Minor impacts on HF radio in the polar regions.",
    "Small effects on HF propagation through the polar regions and navigation at polar cap locations possibly affected.",
    "Degraded HF radio propagation through the polar regions and navigation position errors likely.",
    "Blackout of HF radio communications through the polar regions and increased navigation errors over several days are likely.",
    "Complete blackout of HF (high frequency) communications possible through the polar regions, and position errors make navigation operations extremely difficult.",
  ],
  G: [
    null,
    null,
    "HF radio propagation can fade at higher latitudes",
    "HF radio may be intermittent",
    "HF radio propagation sporadic",
    "HF (high frequency) radio propagation may be impossible in many areas for one to two days",
  ],
};

// How far down the aurora typically reaches at G2, in degrees of
// geomagnetic latitude.
const G2_AURORA_LAT = 55;

/**
 * NOAA's HF effect of geomagnetic storm level `gLevel` on a path that
 * reaches `reachDeg` of geomagnetic latitude, north or south (undefined when
 * not known), or null. NOAA says G2's fading comes "at higher latitudes",
 * and gives 55° as where its aurora typically reaches; taking the first to
 * mean past the second is this app's reading, not NOAA's rule. NOAA does
 * not limit the effects from G3 up to high latitudes.
 */
export function stormEffectOnPath(gLevel, reachDeg) {
  if (gLevel === 2 && !(reachDeg > G2_AURORA_LAT)) {
    return null;
  }
  return HF_EFFECTS.G[gLevel] ?? null;
}
