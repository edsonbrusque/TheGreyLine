/**
 * Settings kept in this browser (localStorage). Reading never throws: data
 * that is missing, corrupt or blocked by the browser reads as "not set".
 */

import { isValidLatLon } from "./geo/coords.js";

const HOME_KEY = "thegreyline.home";

/** The saved home as { lat, lon }, or null. */
export function loadHome() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(HOME_KEY));
  } catch {
    // Unparseable or inaccessible storage: behave as if no home was saved.
    return null;
  }
  if (saved && isValidLatLon(saved.lat, saved.lon)) {
    return { lat: saved.lat, lon: saved.lon };
  }
  return null;
}

/** Saves (or, with null, forgets) home. Returns false when the browser refuses storage. */
export function saveHome(home) {
  try {
    if (home) {
      localStorage.setItem(HOME_KEY, JSON.stringify({ lat: home.lat, lon: home.lon }));
    } else {
      localStorage.removeItem(HOME_KEY);
    }
    return true;
  } catch {
    // Private browsing or storage disabled: the caller tells the user.
    return false;
  }
}
