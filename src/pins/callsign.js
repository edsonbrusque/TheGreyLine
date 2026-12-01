/**
 * Callsigns as typed for a pin: checking them, and reading a compound
 * (portable) callsign such as VP9/W1AW or W1AW/P.
 */

// Letters and digits, in parts joined by "/".
const CALLSIGN_PATTERN = /^[A-Z0-9]+(?:\/[A-Z0-9]+)*$/;
const MAX_CALLSIGN_LENGTH = 20;

// Suffixes that say how a station operates, not where: portable, mobile,
// alternative address, beacon, rover, low power, lighthouse.
const OPERATING_SUFFIXES = new Set(["P", "M", "A", "B", "R", "QRP", "QRPP", "LH"]);
// Maritime and aeronautical mobile: at sea or in the air, in no country.
const NO_COUNTRY_SUFFIXES = new Set(["MM", "AM"]);
const CALL_AREA_DIGIT = /^\d$/;
// A callsign's own area digit: its last digit, with only letters after it (the 3 in UA3ABC).
const AREA_DIGIT_IN_CALL = /\d(?=[A-Z]*$)/;

/** The callsign upper-cased, or null when `text` is not one (it needs a letter and a digit). */
export function normalizeCallsign(text) {
  if (typeof text !== "string") {
    return null;
  }
  const call = text.trim().toUpperCase();
  if (
    call.length > MAX_CALLSIGN_LENGTH ||
    !CALLSIGN_PATTERN.test(call) ||
    !/[A-Z]/.test(call) ||
    !/\d/.test(call)
  ) {
    return null;
  }
  return call;
}

/**
 * The part of a callsign that tells where the station is, for a prefix
 * lookup, or null when none does. This app's rule:
 * - an operating suffix is dropped: W1AW/P → W1AW;
 * - a call-area digit takes the place of the call's own, as logging
 *   programs do: UA3ABC/9 → UA9ABC (Asiatic, not European, Russia);
 * - /MM and /AM give null;
 * - of two parts left, the shorter is the prefix of the country operated
 *   from (the first on a tie): VP9/W1AW and W1AW/VP9 → VP9.
 */
export function locationPart(call) {
  const parts = call.split("/");
  if (parts.some((part) => NO_COUNTRY_SUFFIXES.has(part))) {
    return null;
  }
  const kept = parts.filter((part) => !isSuffix(part));
  if (kept.length === 1) {
    const areaDigit = parts.find((part) => CALL_AREA_DIGIT.test(part));
    return areaDigit ? kept[0].replace(AREA_DIGIT_IN_CALL, areaDigit) : kept[0];
  }
  if (kept.length === 2) {
    return kept[1].length < kept[0].length ? kept[1] : kept[0];
  }
  return null;
}

/**
 * The operator's own callsign inside a compound one: of the parts left once
 * suffixes and call-area digits are dropped, the longest, the last on a tie
 * (locationPart() takes the first as the prefix). VP9/W1AW, VP2E/W1AW and
 * W1AW/P → W1AW; K1A/QRPP → K1A.
 */
export function baseCall(call) {
  const parts = call.split("/");
  const kept = parts.filter((part) => !isSuffix(part));
  return (kept.length > 0 ? kept : parts).reduce((longest, part) =>
    part.length >= longest.length ? part : longest,
  );
}

// A part that is neither a prefix nor the operator's callsign.
function isSuffix(part) {
  return OPERATING_SUFFIXES.has(part) || NO_COUNTRY_SUFFIXES.has(part) || CALL_AREA_DIGIT.test(part);
}
