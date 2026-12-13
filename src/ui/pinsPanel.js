/**
 * Pins panel: add stations by callsign and places by locator, typed or
 * picked on the map, select one as the target, remove them, and export or
 * import the list as a JSON file.
 */

import { latLonToLocator } from "../geo/maidenhead.js";
import { loadCountryFile } from "../pins/countryFile.js";
import {
  parsePinsFile,
  pickedPinText,
  pinToAdd,
  pinsFileText,
  resolvePinInput,
} from "../pins/pins.js";
import { showFieldMessage, showPickButton } from "./dom.js";

const INPUT_HELP =
  "Enter a locator, or a callsign, optionally followed by its locator (W1AW FN31pr) or latitude and longitude.";
const COUNTRY_FILE_ERROR =
  "The country list could not be loaded: add a locator, or reload the page to try again.";
const NOT_A_PINS_FILE = "That file is not a pins file exported from The Grey Line.";
const UNREADABLE_FILE = "That file could not be read.";
const EXPORT_FILE_NAME = "thegreyline-pins.json";
const OVERLAID_SCROLLBAR_CLASS = "has-overlaid-scrollbar";

/**
 * `elements` holds the panel's DOM nodes: form, input, pickButton, message,
 * emptyHint, list, exportButton, importButton and importInput (a hidden file
 * input).
 * Callbacks: getHamqthKey() (the visitor's HamQTH API key, or null),
 * getPins() (the pins now, which the list shows only from the next frame),
 * getTarget() (what the target is now: the selected pin's callsign, a
 * picked place, or null), onAddPin(pin, select) (select: make it the
 * target), onKeyRefused() (HamQTH refused the key), onSelectPin(call),
 * onRemovePin(call), onImportPins(pins), onTogglePick().
 */
export function createPinsPanel(
  elements,
  {
    getHamqthKey,
    getPins,
    getTarget,
    onAddPin,
    onKeyRefused,
    onSelectPin,
    onRemovePin,
    onImportPins,
    onTogglePick,
  },
) {
  const {
    form,
    input,
    pickButton,
    message,
    emptyHint,
    list,
    exportButton,
    importButton,
    importInput,
  } = elements;
  // What the list shows, to touch the DOM only when that changes: the panel
  // is shown on every frame of a slider drag, and rebuilding the list would
  // also move keyboard focus.
  let shownPins = null;
  let shownSelectedCall = null;
  let selectButtons = new Map(); // by callsign
  const pendingTexts = new Set(); // typed texts still being resolved
  // Submissions are numbered in order. A HamQTH lookup can finish after a
  // later submission's pin was added; it must not replace that pin, nor take
  // the selection from a newer one, nor from a target the visitor chose
  // while it ran.
  let submissions = 0;
  let newestAdded = 0; // the number of the newest submission whose pin was added
  const addedBy = new Map(); // callsign -> the number of the submission that added its pin
  // The pin this panel last made the target, and how many submissions had
  // been made by then.
  let selectedByPanel = { call: null, submissions: 0 };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submitInput();
  });
  pickButton.addEventListener("click", onTogglePick);
  // Fetched while the callsign is being typed, so adding it need not wait.
  input.addEventListener(
    "focus",
    () => loadCountryFile().catch((error) => console.error("Loading the country file failed:", error)),
    { once: true },
  );
  exportButton.addEventListener("click", exportPins);
  importButton.addEventListener("click", () => importInput.click());
  importInput.addEventListener("change", importPins);

  // Adds the pin the field's text describes. The same text submitted again
  // while HamQTH answers would ask it again; other text goes ahead, so a call
  // typed meanwhile is not dropped.
  async function submitInput() {
    const submitted = input.value;
    if (pendingTexts.has(submitted)) {
      return;
    }
    pendingTexts.add(submitted);
    submissions += 1;
    try {
      await addTypedPin(submitted, submissions, getTarget());
    } finally {
      pendingTexts.delete(submitted);
    }
  }

  // `targetAtSubmit` is getTarget()'s answer when the text was submitted.
  async function addTypedPin(submitted, number, targetAtSubmit) {
    let lookupCall = null; // the callsign asked of HamQTH: W1AW for W1AW/P
    const result = await resolvePinInput(submitted, {
      hamqthKey: getHamqthKey(),
      onLookup: (call) => {
        lookupCall = call;
        showMessage(`Looking up ${call} on HamQTH…`, false);
      },
    });
    if (result.error) {
      const text = `${lookupMessage(result.lookupError, lookupCall)} ${errorMessage(result)}`;
      showMessage(text.trim(), true);
      return;
    }
    // Typing may have gone on while the country file or HamQTH answered; keep it.
    if (input.value === submitted) {
      input.value = "";
    }
    if ((addedBy.get(result.pin.call) ?? 0) > number) {
      return;
    }
    addedBy.set(result.pin.call, number);
    const select = number > newestAdded && targetUntouched(number, targetAtSubmit);
    newestAdded = Math.max(newestAdded, number);
    const { lookupError } = result;
    const pin = pinToAdd(getPins(), result.pin);
    const kept = pin === result.pin ? "" : `${pin.call} keeps its position.`;
    // A refused key needs the visitor to act; the other failures don't.
    const text = `${lookupMessage(lookupError, lookupCall)} ${kept}`;
    showMessage(text.trim(), lookupError === "badKey");
    if (lookupError === "badKey") {
      onKeyRefused();
    }
    onAddPin(pin, select);
    if (select) {
      selectedByPanel = { call: pin.call, submissions };
    }
  }

  // Whether the visitor has left the target alone since submission `number`
  // was made, when it was `targetAtSubmit`. A pin this panel made the target
  // after that submission is not the visitor's choice.
  function targetUntouched(number, targetAtSubmit) {
    const target = getTarget();
    return (
      target === targetAtSubmit ||
      (selectedByPanel.submissions >= number && target === selectedByPanel.call)
    );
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
    remove.className = "btn btn-small btn-icon";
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
    /**
     * Adds a pin at `position`, picked on the map (see pickedPinText), as if
     * typed: text refused stays in the field to be corrected.
     */
    addPicked(position) {
      input.value = pickedPinText(input.value, position);
      submitInput();
    },
    /**
     * Reflects the pins (sorted, from pins.js), the selected pin's callsign
     * (or null) and whether a pin is being picked on the map.
     */
    show({ pins, selectedCall, picking }) {
      showPickButton(pickButton, picking);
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
        list.classList.toggle(OVERLAID_SCROLLBAR_CLASS, hasOverlaidScrollbar(list));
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

// Whether `list` scrolls under a scrollbar the browser draws over its
// content, taking no width of its own (Windows 11, macOS, phones): such a
// bar would cover the remove buttons at the list's edge, so app.css moves
// the rows aside for it. A scrollbar with a track already has its own room.
function hasOverlaidScrollbar(list) {
  const scrolls = list.scrollHeight > list.clientHeight;
  return scrolls && list.offsetWidth === list.clientWidth;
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

// What went wrong with the HamQTH lookup of `call`, or "" when nothing did.
// An added pin's list entry already says where it went instead.
function lookupMessage(lookupError, call) {
  switch (lookupError) {
    case "notFound":
      return `HamQTH has no position for ${call}.`;
    case "badKey":
      return "HamQTH refused the API key: create a new one in your HamQTH settings.";
    case "failed":
      return `The HamQTH lookup of ${call} failed; add it again later to retry.`;
    default:
      return "";
  }
}

// "FN31pr · United States", or "Centre of United States" for a pin at its
// country's centre. A locator's pin is named by where it is already.
function describeWhere(pin) {
  if (pin.isLocator) {
    return "Locator";
  }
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
