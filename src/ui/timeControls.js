/**
 * Time controls, under the map: UTC date and time inputs, a time-of-day and
 * a day-of-year slider, jump buttons and solstice/equinox shortcuts; and,
 * in the map's header, the Live or Now button. It reports the chosen time;
 * main.js owns the state (and floors it to whole minutes) and calls show()
 * to reflect it.
 */

import {
  MINUTES_PER_DAY,
  MINUTES_PER_HOUR,
  addMinutes,
  daysInUtcYear,
  formatIsoDate,
  parseIsoDate,
  parseTimeOfDay,
  seasonsOfYear,
  utcDayOfYear,
  utcMinuteOfDay,
  withUtcDayOfYear,
  withUtcMinuteOfDay,
} from "../time/timeParams.js";
import { formatUtcDayMonth, formatUtcShort, formatUtcTime } from "./format.js";

// The Live or Now button's two states: what it reads, and its tooltip.
const LIVE_STATE = { label: "Live", title: "The map is following the clock" };
const SET_TIME_STATE = { label: "Now", title: "Follow the clock again" };

// Exact steps; the sliders make the longer moves. Three back, then three
// forward: app.css lays them out as one row of six, or as a row of each.
const JUMPS = [
  { label: "−1 d", minutes: -MINUTES_PER_DAY, title: "Back 1 day" },
  { label: "−1 h", minutes: -MINUTES_PER_HOUR, title: "Back 1 hour" },
  { label: "−10 m", minutes: -10, title: "Back 10 minutes" },
  { label: "+10 m", minutes: 10, title: "Forward 10 minutes" },
  { label: "+1 h", minutes: MINUTES_PER_HOUR, title: "Forward 1 hour" },
  { label: "+1 d", minutes: MINUTES_PER_DAY, title: "Forward 1 day" },
];

/**
 * `elements` holds the panel's DOM nodes. `getTime()` returns the current
 * time, `onSetTime(date)` sets a fixed time and `onNow()` returns to
 * following the clock.
 */
export function createTimeControls(elements, { getTime, onSetTime, onNow }) {
  const { dateInput, timeInput, timeSlider, daySlider, jumps, seasons, nowButton } = elements;
  let seasonsYear = null;
  // The field the person is typing in. show() leaves it alone while it keeps
  // focus, so a re-render (the clock ticks each minute) cannot overwrite
  // text being typed; any other change (buttons, sliders) still updates it,
  // since Safari and Firefox on macOS leave focus in the field when a button
  // is clicked.
  let editedInput = null;

  // A time set by a button or a slider, not typed.
  function setTimeNotTyped(date) {
    editedInput = null;
    onSetTime(date);
  }

  for (const jump of JUMPS) {
    const button = makeButton(jump.label, jump.title);
    button.addEventListener("click", () => setTimeNotTyped(addMinutes(getTime(), jump.minutes)));
    jumps.append(button);
  }

  // Plain text fields, the same on every device: a browser's own date and
  // time fields follow its regional settings (09/08/2026, 08:25 AM). Enter,
  // or leaving the field, takes what was typed.
  watchTypedField(dateInput, parseIsoDate, (day) =>
    withUtcMinuteOfDay(day, utcMinuteOfDay(getTime())),
  );
  watchTypedField(timeInput, parseTimeOfDay, (minuteOfDay) =>
    withUtcMinuteOfDay(getTime(), minuteOfDay),
  );

  // `parse` reads the field's text (null: not understood) and `toTime` makes
  // what it read the time to show.
  function watchTypedField(input, parse, toTime) {
    input.addEventListener("input", () => {
      editedInput = input;
      input.removeAttribute("aria-invalid");
    });
    input.addEventListener("change", () => {
      // Only what was typed is taken. Firefox also reports a change on
      // leaving a field whose typed text Escape replaced with the time
      // shown, which would stop the map following the clock.
      if (editedInput !== input) {
        return;
      }
      const typed = parse(input.value);
      if (typed === null) {
        // Marked, and left as typed to be corrected.
        input.setAttribute("aria-invalid", "true");
        return;
      }
      // No longer being typed: show() writes it back in the one form.
      editedInput = null;
      onSetTime(toTime(typed));
    });
    // Leaving the field, or Escape in it, puts back the time shown, over
    // text that was not understood or not entered.
    input.addEventListener("blur", () => putBack(input));
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        putBack(input);
      }
    });
  }

  function putBack(input) {
    if (editedInput === input) {
      editedInput = null;
      showInputs(getTime());
    }
  }

  timeSlider.addEventListener("input", () =>
    setTimeNotTyped(withUtcMinuteOfDay(getTime(), timeSlider.valueAsNumber)),
  );

  daySlider.addEventListener("input", () =>
    setTimeNotTyped(withUtcDayOfYear(getTime(), daySlider.valueAsNumber)),
  );

  nowButton.addEventListener("click", () => {
    editedInput = null;
    onNow();
  });
  reserveNowButtonWidth();

  // The one button says whether the map follows the clock, and leads back
  // to it when it does not.
  function showLive(live) {
    const { label, title } = live ? LIVE_STATE : SET_TIME_STATE;
    nowButton.textContent = label;
    nowButton.title = title;
    nowButton.classList.toggle("is-live", live);
  }

  // The button keeps the width of the wider of its two states, so what
  // follows it in the map's header stays put when it changes. In em, to
  // hold at any zoom.
  function reserveNowButtonWidth() {
    const widths = [true, false].map((live) => {
      showLive(live);
      return nowButton.getBoundingClientRect().width;
    });
    const fontSizePx = parseFloat(getComputedStyle(nowButton).fontSize);
    nowButton.style.minWidth = `${Math.max(...widths) / fontSizePx}em`;
  }

  function isBeingTyped(input) {
    return input === editedInput && document.activeElement === input;
  }

  function showInputs(time) {
    showInput(dateInput, formatIsoDate(time));
    showInput(timeInput, formatUtcTime(time));
  }

  // Writes the field unless it is being typed in. What is written is never
  // wrong, so it also takes off the mark on text that was not understood.
  function showInput(input, text) {
    if (!isBeingTyped(input)) {
      input.value = text;
      input.removeAttribute("aria-invalid");
    }
  }

  function showSliders(time) {
    timeSlider.valueAsNumber = utcMinuteOfDay(time);
    // The end first: a value past it would be cut to it.
    daySlider.max = daysInUtcYear(time) - 1;
    daySlider.valueAsNumber = utcDayOfYear(time);
    // Read out as a date: the bare number of the day says little.
    daySlider.setAttribute("aria-valuetext", formatUtcDayMonth(time));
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
      showSliders(time);
      showLive(live);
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
