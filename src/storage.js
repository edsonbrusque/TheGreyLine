/**
 * Settings kept in this browser (localStorage). Reading never throws: data
 * that is missing, corrupt or blocked by the browser reads as "not set".
 */

import { isValidLatLon } from "./geo/coords.js";
import { isHamqthKey } from "./pins/hamqth.js";
import { sanitizePins } from "./pins/pins.js";

const HOME_KEY = "thegreyline.home";
const VIEW_KEY = "thegreyline.view";
const PINS_KEY = "thegreyline.pins";
const HAMQTH_KEY_ITEM = "thegreyline.hamqthKey"; // the storage item holding the HamQTH API key
const START_PROMPT_KEY = "thegreyline.startPromptClosed";

/** The saved home as { lat, lon }, or null. */
export function loadHome() {
  const saved = readJson(HOME_KEY);
  if (saved && isValidLatLon(saved.lat, saved.lon)) {
    return { lat: saved.lat, lon: saved.lon };
  }
  return null;
}

/** Saves (or, with null, forgets) home. Returns false when the browser refuses storage. */
export function saveHome(home) {
  return writeJson(HOME_KEY, home && { lat: home.lat, lon: home.lon });
}

/** The saved map view's name, or null; the caller checks it names a view. */
export function loadView() {
  const saved = readJson(VIEW_KEY);
  return typeof saved === "string" ? saved : null;
}

/** Saves the map view's name. Returns false when the browser refuses storage. */
export function saveView(view) {
  return writeJson(VIEW_KEY, view);
}

/** The saved pins (see pins.js), the invalid ones dropped; empty when none are saved. */
export function loadPins() {
  const saved = readJson(PINS_KEY);
  return Array.isArray(saved) ? sanitizePins(saved).pins : [];
}

/** Saves the pins. Returns false when the browser refuses storage. */
export function savePins(pins) {
  return writeJson(PINS_KEY, pins);
}

/** The saved HamQTH API key, or null. */
export function loadHamqthKey() {
  const saved = readJson(HAMQTH_KEY_ITEM);
  return isHamqthKey(saved) ? saved : null;
}

/** Saves (or, with null, forgets) the HamQTH API key. Returns false when the browser refuses storage. */
export function saveHamqthKey(key) {
  return writeJson(HAMQTH_KEY_ITEM, key);
}

/** Whether the visitor closed the prompt to set home, on this visit or an earlier one. */
export function loadStartPromptClosed() {
  return readJson(START_PROMPT_KEY) === true;
}

/** Keeps that the visitor closed the prompt to set home. Returns false when the browser refuses storage. */
export function saveStartPromptClosed() {
  return writeJson(START_PROMPT_KEY, true);
}

function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    // Unparseable or inaccessible storage: behave as if nothing was saved.
    return null;
  }
}

// Stores `value` as JSON, or removes the key for null.
function writeJson(key, value) {
  try {
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
    return true;
  } catch {
    // Private browsing or storage disabled: the caller decides whether to tell the user.
    return false;
  }
}
