/**
 * Home panel: set home from a locator or coordinates, pick it on the map,
 * clear it, and show what the Sun is doing there and when it rises and sets.
 */

import { locatorToLatLon } from "../geo/maidenhead.js";
import { parseLatLon } from "../geo/coords.js";
import { fillDefinitionList } from "./dom.js";
import { formatUtcDay } from "./format.js";
import { fillSunTimesTable, placeRows } from "./readouts.js";

const INPUT_HELP =
  "Enter a locator such as FN31pr, or latitude and longitude such as 41.71, -72.73.";

/**
 * `elements` holds the panel's DOM nodes. Callbacks: onSetHome({ lat, lon }),
 * onClearHome(), onTogglePick().
 */
export function createHomePanel(elements, { onSetHome, onClearHome, onTogglePick }) {
  const { form, input, pickButton, clearButton, message, details, sunTable, sunCaption, sunRows } =
    elements;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    // A locator gives the centre of its cell.
    const position = locatorToLatLon(input.value) ?? parseLatLon(input.value);
    if (!position) {
      showMessage(INPUT_HELP, true);
      return;
    }
    input.value = "";
    onSetHome(position);
  });
  pickButton.addEventListener("click", onTogglePick);
  clearButton.addEventListener("click", onClearHome);

  function showMessage(text, isError) {
    message.textContent = text;
    message.classList.toggle("is-error", isError);
  }

  return {
    showMessage,
    /**
     * Reflects home ({ lat, lon } or null), the time shown, the subsolar
     * point, picking mode and home's sun times ({ localDate, rows } from
     * sunTimes, or null).
     */
    show({ home, time, subsolar, picking, sunTimes }) {
      pickButton.classList.toggle("is-active", picking);
      pickButton.setAttribute("aria-pressed", String(picking));
      pickButton.textContent = picking ? "Click the map…" : "Pick on map";
      clearButton.disabled = !home;
      sunTable.hidden = !home;
      if (!home) {
        fillDefinitionList(details, [["Home", "Not set"]]);
        return;
      }
      sunCaption.textContent = `${formatUtcDay(sunTimes.localDate)} at home, in UTC`;
      fillSunTimesTable(sunRows, sunTimes.rows, time);
      fillDefinitionList(details, placeRows(home, subsolar));
    },
  };
}
