/**
 * Pins panel: add stations by callsign, select one as the target, remove
 * them, and export or import the list as a JSON file.
 */

import { latLonToLocator } from "../geo/maidenhead.js";
import { loadCountryFile } from "../pins/countryFile.js";
import { parsePinsFile, pinsFileText, resolvePinInput } from "../pins/pins.js";
import { showFieldMessage } from "./dom.js";

const INPUT_HELP =
  "Enter a callsign, optionally followed by a locator (W1AW FN31pr) or latitude and longitude.";
const COUNTRY_FILE_ERROR =
  "The country list could not be loaded: add a locator, or reload the page to try again.";
const NOT_A_PINS_FILE = "That file is not a pins file exported from The Grey Line.";
const UNREADABLE_FILE = "That file could not be read.";
const EXPORT_FILE_NAME = "thegreyline-pins.json";

/**
 * `elements` holds the panel's DOM nodes: form, input, message, emptyHint,
 * list, exportButton, importButton and importInput (a hidden file input).
 * Callbacks: onAddPin(pin), onSelectPin(call), onRemovePin(call),
 * onImportPins(pins).
 */
export function createPinsPanel(elements, { onAddPin, onSelectPin, onRemovePin, onImportPins }) {
  const { form, input, message, emptyHint, list, exportButton, importButton, importInput } =
    elements;
  // What the list shows, to touch the DOM only when that changes: the panel
  // is shown on every frame of a slider drag, and rebuilding the list would
  // also move keyboard focus.
  let shownPins = null;
  let shownSelectedCall = null;
  let selectButtons = new Map(); // by callsign

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    addTypedPin();
  });
  // Fetched while the callsign is being typed, so adding it need not wait.
  input.addEventListener(
    "focus",
    () => loadCountryFile().catch((error) => console.error("Loading the country file failed:", error)),
    { once: true },
  );
  exportButton.addEventListener("click", exportPins);
  importButton.addEventListener("click", () => importInput.click());
  importInput.addEventListener("change", importPins);

  async function addTypedPin() {
    const submitted = input.value;
    const result = await resolvePinInput(submitted);
    if (result.error) {
      showMessage(errorMessage(result), true);
      return;
    }
    // Typing may have gone on while the country file loaded; keep it.
    if (input.value === submitted) {
      input.value = "";
    }
    showMessage("", false);
    onAddPin(result.pin);
  }

  // A data: URL needs no cleanup afterwards, and a pins file is small.
  function exportPins() {
    const link = document.createElement("a");
    link.href = `data:application/json;charset=utf-8,${encodeURIComponent(pinsFileText(shownPins))}`;
    link.download = EXPORT_FILE_NAME;
    link.click();
  }

  async function importPins() {
    const [file] = importInput.files;
    // Cleared so choosing the same file again fires another change.
    importInput.value = "";
    if (!file) {
      return;
    }
    let text;
    try {
      text = await file.text();
    } catch (error) {
      console.error("Reading the pins file failed:", error);
      showMessage(UNREADABLE_FILE, true);
      return;
    }
    const imported = parsePinsFile(text);
    if (!imported) {
      showMessage(NOT_A_PINS_FILE, true);
      return;
    }
    showMessage(importSummary(imported), false);
    onImportPins(imported.pins);
  }

  function pinItem(pin) {
    const select = document.createElement("button");
    select.type = "button";
    select.className = "btn pin-select";
    const call = document.createElement("span");
    call.className = "pin-call";
    call.textContent = pin.call;
    const where = document.createElement("span");
    where.className = "pin-where";
    where.textContent = describeWhere(pin);
    select.append(call, where);
    select.addEventListener("click", () => onSelectPin(pin.call));
    selectButtons.set(pin.call, select);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-small";
    remove.textContent = "×";
    remove.title = `Remove ${pin.call}`;
    remove.setAttribute("aria-label", `Remove ${pin.call}`);
    remove.addEventListener("click", () => onRemovePin(pin.call));

    const item = document.createElement("li");
    item.className = "pin-item";
    item.append(select, remove);
    return item;
  }

  function showMessage(text, isError) {
    showFieldMessage(message, text, isError);
  }

  return {
    showMessage,
    /** Reflects the pins (sorted, from pins.js) and the selected pin's callsign (or null). */
    show({ pins, selectedCall }) {
      if (pins === shownPins && selectedCall === shownSelectedCall) {
        return;
      }
      if (pins !== shownPins) {
        // Removing a pin rebuilds the list under its focused remove button;
        // focus moves to the row now in that place, or to the field.
        const focusedRow = [...list.children].findIndex((item) => item.contains(document.activeElement));
        shownPins = pins;
        selectButtons = new Map();
        list.replaceChildren(...pins.map(pinItem));
        emptyHint.hidden = pins.length > 0;
        exportButton.disabled = pins.length === 0;
        if (focusedRow >= 0) {
          const row = list.children[Math.min(focusedRow, list.children.length - 1)];
          (row?.querySelector(".btn-small") ?? input).focus();
        }
      }
      shownSelectedCall = selectedCall;
      for (const [call, button] of selectButtons) {
        const isSelected = call === selectedCall;
        button.classList.toggle("is-active", isSelected);
        button.setAttribute("aria-pressed", String(isSelected));
      }
    },
  };
}

function errorMessage({ error, call }) {
  switch (error) {
    case "countryFile":
      return COUNTRY_FILE_ERROR;
    case "noCountry":
      return `No country found for ${call}: add its locator, or latitude and longitude.`;
    default:
      return INPUT_HELP;
  }
}

// "FN31pr · United States", or "Centre of United States" for a pin placed by its callsign alone.
function describeWhere(pin) {
  if (pin.approximate) {
    return `Centre of ${pin.country ?? "its country"}`;
  }
  const locator = latLonToLocator(pin.lat, pin.lon);
  return pin.country ? `${locator} · ${pin.country}` : locator;
}

function importSummary({ pins, skipped }) {
  const added = `Imported ${pins.length} ${pins.length === 1 ? "pin" : "pins"}`;
  return skipped ? `${added}; ${skipped} invalid ${skipped === 1 ? "entry" : "entries"} skipped.` : `${added}.`;
}
