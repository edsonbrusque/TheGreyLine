/**
 * Time panel: UTC date and time inputs, a time-of-day slider, jump buttons,
 * solstice/equinox shortcuts and Now. It reports the chosen time; main.js
 * owns the state (and floors it to whole minutes) and calls show() to reflect it.
 */

import {
  MS_PER_MINUTE,
  addMinutes,
  seasonsOfYear,
  utcMinuteOfDay,
  withUtcMinuteOfDay,
} from "../time/timeParams.js";
import { formatUtcShort } from "./format.js";

const HOUR = 60;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

const JUMPS = [
  { label: "−4 wk", minutes: -4 * WEEK, title: "Back 4 weeks" },
  { label: "−1 d", minutes: -DAY, title: "Back 1 day" },
  { label: "−12 h", minutes: -12 * HOUR, title: "Back 12 hours" },
  { label: "−6 h", minutes: -6 * HOUR, title: "Back 6 hours" },
  { label: "−1 h", minutes: -HOUR, title: "Back 1 hour" },
  { label: "−10 m", minutes: -10, title: "Back 10 minutes" },
  { label: "+10 m", minutes: 10, title: "Forward 10 minutes" },
  { label: "+1 h", minutes: HOUR, title: "Forward 1 hour" },
  { label: "+6 h", minutes: 6 * HOUR, title: "Forward 6 hours" },
  { label: "+12 h", minutes: 12 * HOUR, title: "Forward 12 hours" },
  { label: "+1 d", minutes: DAY, title: "Forward 1 day" },
  { label: "+4 wk", minutes: 4 * WEEK, title: "Forward 4 weeks" },
];

/**
 * `elements` holds the panel's DOM nodes. `getTime()` returns the current
 * time, `onSetTime(date)` sets a fixed time and `onNow()` returns to
 * following the clock.
 */
export function createTimeControls(elements, { getTime, onSetTime, onNow }) {
  const { dateInput, timeInput, slider, jumps, seasons, nowButton } = elements;
  let seasonsYear = null;
  // The input the person last typed in. show() leaves it alone while it keeps
  // focus, so a re-render cannot overwrite a value being typed; any other
  // change (buttons, slider, the clock) still updates it, since Safari and
  // Firefox on macOS leave focus in the field when a button is clicked.
  let editedInput = null;

  // A time set by a button or the slider, not typed.
  function setTimeNotTyped(date) {
    editedInput = null;
    onSetTime(date);
  }

  for (const jump of JUMPS) {
    const button = makeButton(jump.label, jump.title);
    button.addEventListener("click", () => setTimeNotTyped(addMinutes(getTime(), jump.minutes)));
    jumps.append(button);
  }

  // The inputs' valueAsNumber is milliseconds: since 1970 at UTC midnight for
  // the date, since midnight for the time. NaN while the field is cleared.
  dateInput.addEventListener("change", () => {
    editedInput = dateInput;
    if (Number.isNaN(dateInput.valueAsNumber)) {
      return;
    }
    onSetTime(withUtcMinuteOfDay(new Date(dateInput.valueAsNumber), utcMinuteOfDay(getTime())));
  });

  timeInput.addEventListener("change", () => {
    editedInput = timeInput;
    if (Number.isNaN(timeInput.valueAsNumber)) {
      return;
    }
    onSetTime(withUtcMinuteOfDay(getTime(), timeInput.valueAsNumber / MS_PER_MINUTE));
  });

  // Leaving a field puts back the time shown, over a half-typed or cleared value.
  for (const input of [dateInput, timeInput]) {
    input.addEventListener("blur", () => {
      if (editedInput === input) {
        editedInput = null;
        showInputs(getTime());
      }
    });
  }

  slider.addEventListener("input", () =>
    setTimeNotTyped(withUtcMinuteOfDay(getTime(), slider.valueAsNumber)),
  );

  nowButton.addEventListener("click", () => {
    editedInput = null;
    onNow();
  });

  function isBeingTyped(input) {
    return input === editedInput && document.activeElement === input;
  }

  function showInputs(time) {
    if (!isBeingTyped(dateInput)) {
      dateInput.valueAsNumber = time.getTime();
    }
    if (!isBeingTyped(timeInput)) {
      timeInput.valueAsNumber = utcMinuteOfDay(time) * MS_PER_MINUTE;
    }
  }

  // Season buttons follow the year being viewed.
  function showSeasons(year) {
    if (year === seasonsYear) {
      return;
    }
    seasonsYear = year;
    seasons.replaceChildren();
    for (const season of seasonsOfYear(year)) {
      const button = makeButton(
        season.shortLabel,
        `${season.label} ${year}: ${formatUtcShort(season.date)}`,
      );
      button.addEventListener("click", () => setTimeNotTyped(season.date));
      seasons.append(button);
    }
  }

  return {
    /** Reflects the current time (whole minutes) and whether it follows the clock. */
    show(time, live) {
      showInputs(time);
      slider.valueAsNumber = utcMinuteOfDay(time);
      nowButton.classList.toggle("is-active", live);
      nowButton.setAttribute("aria-pressed", String(live));
      showSeasons(time.getUTCFullYear());
    },
  };
}

function makeButton(label, title) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn btn-small";
  button.textContent = label;
  button.title = title;
  button.setAttribute("aria-label", title);
  return button;
}
