/**
 * Settings kept in this browser (localStorage). Reading never throws: data
 * that is missing, corrupt or blocked by the browser reads as "not set".
 */

import { isValidLatLon } from "./geo/coords.js";

const HOME_KEY = "thegreyline.home";
const VIEW_KEY = "thegreyline.view";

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
