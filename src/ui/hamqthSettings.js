/**
 * HamQTH settings, in the Pins panel: the visitor's own API key, which
 * places a callsign typed alone where its HamQTH profile says.
 */

import { isHamqthKey } from "../pins/hamqth.js";
import { showFieldMessage } from "./dom.js";

const KEY_SAVED = "A key is saved in this browser: a callsign alone is looked up on HamQTH.";
const KEY_NOT_SAVED = "This browser would not save the key; it lasts until the page is closed.";
const KEY_REMOVED = "Key removed: a callsign alone is placed at its country's centre.";
const NOT_A_KEY = "That is not a HamQTH API key, which is hqk_ followed by 64 hex digits (0-9, a-f).";

/**
 * `elements` holds the settings' DOM nodes: form, input (the key field),
 * message and removeButton. `hasKey` says whether a key is saved already.
 * Callback: onSaveKey(key, or null to forget it), returning false when the
 * browser refuses storage.
 */
export function createHamqthSettings(elements, { hasKey, onSaveKey }) {
  const { form, input, message, removeButton } = elements;
  showKeyState(hasKey, hasKey ? KEY_SAVED : "");

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const key = input.value.trim();
    if (!isHamqthKey(key)) {
      showFieldMessage(message, NOT_A_KEY, true);
      return;
    }
    input.value = "";
    const saved = onSaveKey(key);
    showKeyState(true, saved ? KEY_SAVED : KEY_NOT_SAVED, !saved);
  });
  removeButton.addEventListener("click", () => {
    onSaveKey(null);
    showKeyState(false, KEY_REMOVED);
    // The button is now disabled, which would drop keyboard focus.
    input.focus();
  });

  function showKeyState(keySet, text, isError = false) {
    removeButton.disabled = !keySet;
    showFieldMessage(message, text, isError);
  }
}
