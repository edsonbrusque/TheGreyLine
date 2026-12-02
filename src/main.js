/**
 * App orchestration: owns the state (time, live mode, home, target, pins,
 * HamQTH key, view, picking, space weather, band evidence), wires the maps
 * and the panels, reads NOAA's data and wspr.live's while the page is seen,
 * and keeps the URL in step with the time shown.
 */

import "./app.css";
import { APP_VERSION } from "./version.js";
import { subsolarPoint, sublunarPoint, moonPhase } from "./astro/subpoints.js";
import { sunTimes } from "./astro/sunTimes.js";
import { bestTimes } from "./astro/bestTimes.js";
import { pathsBetween } from "./geo/greatCircle.js";
import { fetchConditions, REFRESH_MINUTES } from "./conditions/swpc.js";
import {
  BANDS_REFRESH_MS,
  BANDS_RETRY_MS,
  fetchBandCounts,
  wsprAreas,
  wsprDescribesDay,
} from "./conditions/wspr.js";
import { mergePins, nextSelectedCall } from "./pins/pins.js";
import { floorToMinute, formatIsoParam, MS_PER_MINUTE, parseIsoParam } from "./time/timeParams.js";
import { loadTimeZones, timeZoneAt } from "./time/timeZone.js";
import { createMapView } from "./map/mapView.js";
import { AZIMUTHAL_VIEW, WORLD_VIEW } from "./map/views.js";
import { loadWorld } from "./map/basemap.js";
import { createTimeControls } from "./ui/timeControls.js";
import { createHomePanel } from "./ui/homePanel.js";
import { createPinsPanel } from "./ui/pinsPanel.js";
import { createHamqthSettings } from "./ui/hamqthSettings.js";
import { createPathPanel } from "./ui/pathPanel.js";
import { createBestTimesPanel } from "./ui/bestTimesPanel.js";
import { createLegend, describePointer, showSky } from "./ui/readouts.js";
import { createSpaceWeatherPanel } from "./ui/spaceWeatherPanel.js";
import { formatTimeInZone, formatUtcDay, formatUtcTime } from "./ui/format.js";
import {
  loadHamqthKey,
  loadHome,
  loadPins,
  loadView,
  saveHamqthKey,
  saveHome,
  savePins,
  saveView,
} from "./storage.js";

// How often the clock is checked. The live view redraws only when the
// minute changes, 10 s keeping it within a few seconds of the change; NOAA's
// data is read again once it is REFRESH_MINUTES old.
const CLOCK_CHECK_MS = 10_000;
const CONDITIONS_REFRESH_MS = REFRESH_MINUTES * MS_PER_MINUTE;
// A pair is asked of wspr.live only once home and the target have stayed on
// it a moment, not for every target passed on the way.
const BANDS_SETTLE_MS = 1000;
// The URL is updated once the time stops changing, not on every slider
// step: browsers throttle (or reject) rapid history.replaceState calls.
const URL_SYNC_DELAY_MS = 300;
const POINTER_HINT = "Point at the map for position, locator and Sun altitude.";
const WORLD_LOAD_ERROR = "Coastlines could not be loaded; reload the page to try again.";
const VIEW_NEEDS_HOME = "Set home first: this view is centred on it.";

const $ = (selector) => document.querySelector(selector);

const initialTime = parseIsoParam(new URLSearchParams(location.search).get("iso"));
const state = {
  time: initialTime ?? floorToMinute(new Date()), // always whole minutes
  live: !initialTime,
  home: loadHome(),
  target: null, // the place picked on the map, for the paths from home
  pins: loadPins(), // sorted by callsign; replaced, never changed in place
  selectedCall: null, // the pin that is the target instead, if any
  hamqthKey: loadHamqthKey(), // the visitor's HamQTH API key, or null
  view: "world", // the chosen view; one centred on home shows only with a home
  picking: false,
  pointer: null, // map position under the pointer, if any
  worldError: false, // the coastlines failed to load
  scene: null, // what render() derived from the time: subsolar, sublunar, phase
  conditions: null, // NOAA's space weather from fetchConditions(), once read
  // wspr.live's band counts by pair of areas (wsprAreas' key), kept for the
  // visit: fetchBandCounts' { readAt, bands }
  bandReadings: new Map(),
};
let readingConditions = false;
const readingBands = new Set(); // keys of the pairs being read
let settlingBandsKey = null; // the pair waiting BANDS_SETTLE_MS to be read
let settleBandsTimer = null;
let shownBands = null; // what render() last gave the band rows (bandRows')

const mapCallbacks = {
  onPointer: (position) => {
    state.pointer = position;
    showPointer();
  },
  onSelect: (position, pinsHere) => {
    if (state.picking) {
      setHome(position);
      setPicking(false);
    } else if (pinsHere) {
      selectPin(nextSelectedCall(pinsHere, state.selectedCall));
    } else if (state.home) {
      setTarget(position);
    }
  },
};
// The views by name, in switch order; the first is the fallback while a
// view centred on home has no home to centre on.
const maps = {
  world: mapEntry(WORLD_VIEW, "#worldMap", "#worldViewButton"),
  azimuthal: mapEntry(AZIMUTHAL_VIEW, "#azimuthalMap", "#azimuthalViewButton"),
};
const savedView = loadView();
if (Object.hasOwn(maps, savedView)) {
  state.view = savedView;
}

const timeControls = createTimeControls(
  {
    dateInput: $("#dateInput"),
    timeInput: $("#timeInput"),
    slider: $("#timeSlider"),
    jumps: $("#jumps"),
    seasons: $("#seasons"),
    nowButton: $("#nowButton"),
  },
  {
    getTime: () => state.time,
    onSetTime: (date) => setTime(date, false),
    onNow: () => setTime(new Date(), true),
  },
);

const homePanel = createHomePanel(
  {
    form: $("#homeForm"),
    input: $("#homeInput"),
    pickButton: $("#pickHomeButton"),
    clearButton: $("#clearHomeButton"),
    message: $("#homeMessage"),
    details: $("#homeDetails"),
    sunTable: $("#homeSunTable"),
    sunCaption: $("#homeSunCaption"),
    sunRows: $("#homeSunRows"),
  },
  {
    onSetHome: setHome,
    onClearHome: () => setHome(null),
    onTogglePick: () => setPicking(!state.picking),
  },
);

const pinsPanel = createPinsPanel(
  {
    form: $("#pinForm"),
    input: $("#pinInput"),
    message: $("#pinMessage"),
    emptyHint: $("#pinEmptyHint"),
    list: $("#pinList"),
    exportButton: $("#exportPinsButton"),
    importButton: $("#importPinsButton"),
    importInput: $("#importPinsInput"),
  },
  {
    getHamqthKey: () => state.hamqthKey,
    getPins: () => state.pins,
    getTarget: () => state.selectedCall ?? state.target,
    onKeyRefused: () => {
      // Not sent again this visit unless a new key is saved; the saved one
      // stays until removed or replaced, so a reload tries it once more.
      state.hamqthKey = null;
      hamqthSettings.showKeyRefused();
    },
    onAddPin: (pin, select) => {
      setPins(mergePins(state.pins, [pin]));
      if (select) {
        selectPin(pin.call);
      }
    },
    // Selecting the selected pin again deselects it.
    onSelectPin: (call) => selectPin(call === state.selectedCall ? null : call),
    onRemovePin: (call) => {
      if (call === state.selectedCall) {
        state.selectedCall = null;
      }
      setPins(state.pins.filter((pin) => pin.call !== call));
    },
    onImportPins: (pins) => setPins(mergePins(state.pins, pins)),
  },
);

const hamqthSettings = createHamqthSettings(
  {
    form: $("#hamqthForm"),
    input: $("#hamqthKeyInput"),
    message: $("#hamqthMessage"),
    removeButton: $("#removeHamqthKeyButton"),
  },
  {
    hasKey: state.hamqthKey !== null,
    onSaveKey: (key) => {
      state.hamqthKey = key;
      return saveHamqthKey(key);
    },
  },
);

const pathPanel = createPathPanel(
  {
    hint: $("#pathHint"),
    table: $("#pathTable"),
    rows: $("#pathRows"),
    details: $("#pathDetails"),
    clearButton: $("#clearTargetButton"),
  },
  { onClearTarget: () => setTarget(null) },
);

const bestTimesPanel = createBestTimesPanel(
  {
    hint: $("#timesHint"),
    body: $("#timesBody"),
    axis: $("#timelineAxis"),
    homeTrack: $("#homeTrack"),
    targetTrack: $("#targetTrack"),
    targetLabel: $("#targetTrackLabel"),
    greylineTrack: $("#greylineTrack"),
    shortPathTrack: $("#shortPathTrack"),
    longPathTrack: $("#longPathTrack"),
    kpTrack: $("#kpTrack"),
    bandKey: $("#bandKey"),
    overlay: $("#timelineOverlay"),
    grid: $("#timelineGrid"),
    marker: $("#timelineMarker"),
    readout: $("#timelineReadout"),
    previousButton: $("#previousWindowButton"),
    nextButton: $("#nextWindowButton"),
    windowNotice: $("#windowNotice"),
    note: $("#timesNote"),
  },
  { onSetTime: (date) => setTime(date, false) },
);

const spaceWeatherPanel = createSpaceWeatherPanel({
  time: $("#spaceWeatherTime"),
  details: $("#spaceWeatherDetails"),
  effects: $("#spaceWeatherEffects"),
});

for (const [view, { button }] of Object.entries(maps)) {
  button.addEventListener("click", () => setView(view));
}

createLegend($("#legend"));
$("#appVersion").textContent = `v${APP_VERSION}`;

loadWorld()
  .then((world) => {
    for (const { map } of Object.values(maps)) {
      map.setWorld(world);
    }
    scheduleRender();
  })
  .catch((error) => {
    console.error("Loading the coastlines failed:", error);
    state.worldError = true;
    showPointer();
  });

setInterval(checkClock, CLOCK_CHECK_MS);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    checkClock();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") {
    return;
  }
  if (state.picking) {
    setPicking(false);
  } else if ((state.target || state.selectedCall) && !isTypingField(event.target)) {
    setTarget(null);
  }
});

render();
refreshConditions();

/* ---------- state changes ---------- */

function setTime(date, live) {
  state.time = floorToMinute(date);
  state.live = live;
  scheduleUrlSync();
  scheduleRender();
}

// The space weather shows the present, so its Kp moves on with the clock
// even while the page shows another time and nothing redraws it. So can the
// band rows: a day shown leaves WSPR's last week at midnight UTC.
function checkClock() {
  refreshLiveTime();
  refreshConditions();
  const bands = bandRows(currentTarget());
  refreshBands(bands.areas);
  if (bands.reason !== shownBands?.reason || bands.counts !== shownBands?.counts) {
    scheduleRender();
  }
  spaceWeatherPanel.show(state.conditions, new Date());
}

function refreshLiveTime() {
  if (!state.live) {
    return;
  }
  const now = floorToMinute(new Date());
  if (now.getTime() !== state.time.getTime()) {
    state.time = now;
    scheduleRender();
  }
}

// Reads NOAA's data while the page is seen, once it is CONDITIONS_REFRESH_MS
// old (a reading that failed included), or when the clock was set back
// past the last reading. fetchConditions never rejects.
function refreshConditions() {
  const fresh = state.conditions && isFresh(state.conditions.readAt, CONDITIONS_REFRESH_MS);
  if (readingConditions || document.visibilityState !== "visible" || fresh) {
    return;
  }
  readingConditions = true;
  fetchConditions(state.conditions).then((conditions) => {
    readingConditions = false;
    state.conditions = conditions;
    scheduleRender();
  });
}

// Whether a reading made at `readAt` is under `maxAgeMs` old. One from
// after now, the clock having been set back past it, is not.
function isFresh(readAt, maxAgeMs) {
  const age = Date.now() - readAt;
  return age >= 0 && age < maxAgeMs;
}

/**
 * What the Best times card's band rows show for home and `target`: { counts }
 * from wspr.live, or { reason } why not: "same-square" (given too with no
 * home or target, when the card is hidden), "other-date" (WSPR's last week
 * does not describe the day shown), "reading" or "failed". `areas`
 * (wsprAreas') is there whenever the rows want counts, so they get read.
 */
function bandRows(target) {
  const areas = state.home && target ? wsprAreas(state.home, target) : null;
  if (!areas) {
    return { reason: "same-square" };
  }
  if (!wsprDescribesDay(state.time, new Date())) {
    return { reason: "other-date" };
  }
  const reading = state.bandReadings.get(areas.key);
  if (reading?.bands) {
    return { areas, counts: reading.bands };
  }
  return { areas, reason: reading ? "failed" : "reading" };
}

// Reads the band counts for `areas` (bandRows', null when the rows want
// none) while the page is seen: once the pair has stayed for
// BANDS_SETTLE_MS, then again when its reading is BANDS_REFRESH_MS old
// (BANDS_RETRY_MS with no counts yet). Another pair, or none, cancels the
// wait.
function refreshBands(areas) {
  if (settlingBandsKey !== areas?.key) {
    clearTimeout(settleBandsTimer);
    settlingBandsKey = null;
  }
  if (
    !areas ||
    areas.key === settlingBandsKey ||
    readingBands.has(areas.key) ||
    document.visibilityState !== "visible"
  ) {
    return;
  }
  const reading = state.bandReadings.get(areas.key);
  const maxAgeMs = reading?.bands ? BANDS_REFRESH_MS : BANDS_RETRY_MS;
  if (reading && isFresh(reading.readAt, maxAgeMs)) {
    return;
  }
  settlingBandsKey = areas.key;
  settleBandsTimer = setTimeout(() => {
    settlingBandsKey = null;
    // A page hidden meanwhile is read once it is seen again (checkClock).
    if (document.visibilityState === "visible") {
      readBands(areas);
    }
  }, BANDS_SETTLE_MS);
}

// An answer is kept under its own pair, so one arriving after the target
// changed shows only if that pair is shown again. fetchBandCounts never
// rejects.
function readBands(areas) {
  readingBands.add(areas.key);
  fetchBandCounts(areas, state.bandReadings.get(areas.key)).then((reading) => {
    readingBands.delete(areas.key);
    state.bandReadings.set(areas.key, reading);
    scheduleRender();
  });
}

function setHome(home) {
  state.home = home;
  if (!home) {
    state.target = null;
  }
  const saved = saveHome(home);
  homePanel.showMessage(
    saved ? "" : "This browser would not save it; home lasts until the page is closed.",
    !saved,
  );
  scheduleRender();
}

// A place picked on the map; null clears the target, a selected pin included.
function setTarget(target) {
  state.target = target;
  state.selectedCall = null;
  if (target) {
    requestTimeZones();
  }
  scheduleRender();
}

// Makes the pin with this callsign the target (null: no pin).
function selectPin(call) {
  state.selectedCall = call;
  state.target = null;
  if (call) {
    requestTimeZones();
  }
  scheduleRender();
}

// The target's local time needs the time-zone data, loaded with the first
// target; the page renders again once it arrives. A failed load leaves the
// local time out and is tried again with the next target.
function requestTimeZones() {
  loadTimeZones().then(scheduleRender, (error) =>
    console.error("Loading the time zones failed:", error),
  );
}

function setPins(pins) {
  state.pins = pins;
  if (!savePins(pins)) {
    pinsPanel.showMessage("This browser would not save the pins; they last until the page is closed.", true);
  }
  scheduleRender();
}

// The selected pin, if any.
function selectedPin() {
  return state.pins.find((pin) => pin.call === state.selectedCall) ?? null;
}

// The target: the selected pin, or a place picked on the map, or null.
function currentTarget() {
  return selectedPin() ?? state.target;
}

// Escape typed in a field belongs to that field (abandoning a typed locator
// or date), so it does not also clear the target. The slider takes no typing.
function isTypingField(element) {
  return element instanceof Element && element.matches('input:not([type="range"]), textarea');
}

// Not being able to save the view costs only the choice on the next visit,
// so a refusal is not reported.
function setView(view) {
  state.view = view;
  saveView(view);
  scheduleRender();
}

function setPicking(picking) {
  state.picking = picking;
  for (const { map } of Object.values(maps)) {
    map.setPicking(picking);
  }
  scheduleRender();
}

// A fixed time lives in the URL (?iso=YYYYMMDDTHHMM, UTC) so the view can be
// shared; following the clock leaves the URL bare.
let urlSyncTimer = null;
function scheduleUrlSync() {
  clearTimeout(urlSyncTimer);
  urlSyncTimer = setTimeout(() => {
    const url = new URL(location.href);
    if (state.live) {
      url.searchParams.delete("iso");
    } else {
      url.searchParams.set("iso", formatIsoParam(state.time));
    }
    history.replaceState(null, "", url);
  }, URL_SYNC_DELAY_MS);
}

/* ---------- rendering ---------- */

// Slider drags fire faster than frames; draw at most once per frame.
let renderQueued = false;
function scheduleRender() {
  if (renderQueued) {
    return;
  }
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    render();
  });
}

function render() {
  const scene = {
    subsolar: subsolarPoint(state.time),
    sublunar: sublunarPoint(state.time),
    phase: moonPhase(state.time),
  };
  state.scene = scene;
  const pin = selectedPin();
  const target = currentTarget();
  const paths = state.home && target ? pathsBetween(state.home, target) : null;
  const bands = bandRows(target);
  shownBands = bands;
  refreshBands(bands.areas);
  showMap({
    subsolar: scene.subsolar,
    sublunar: scene.sublunar,
    home: state.home,
    target,
    paths,
    pins: state.pins,
    selectedCall: state.selectedCall,
  });
  timeControls.show(state.time, state.live);
  homePanel.show({
    home: state.home,
    time: state.time,
    subsolar: scene.subsolar,
    picking: state.picking,
    sunTimes: state.home && sunTimes(state.home, state.time),
  });
  pinsPanel.show({ pins: state.pins, selectedCall: state.selectedCall });
  pathPanel.show({
    home: state.home,
    target,
    pin,
    paths,
    time: state.time,
    subsolar: scene.subsolar,
    targetSunTimes: target && sunTimes(target, state.time),
    timeZone: target && timeZoneAt(target),
  });
  bestTimesPanel.show({
    home: state.home,
    target,
    pin,
    time: state.time,
    bestTimes: state.home && target && bestTimes(state.home, target, state.time),
    conditions: state.conditions,
    bands,
  });
  showSky($("#skyDetails"), scene);
  spaceWeatherPanel.show(state.conditions, new Date());
  showTimeHeader();
  showPointer();
}

function mapEntry(view, canvasSelector, buttonSelector) {
  const canvas = $(canvasSelector);
  return {
    view,
    canvas,
    button: $(buttonSelector),
    map: createMapView(canvas, view, mapCallbacks),
  };
}

// A view centred on home can show only once there is a home.
function isAvailable({ view }) {
  return !view.centredOnHome || state.home !== null;
}

// Shows the chosen view, or the first available one while it cannot show.
// Only the visible map is drawn; a hidden one catches up when it shows again.
function showMap(mapScene) {
  const shown = isAvailable(maps[state.view])
    ? state.view
    : Object.keys(maps).find((name) => isAvailable(maps[name]));
  for (const [name, entry] of Object.entries(maps)) {
    const available = isAvailable(entry);
    const isShown = name === shown;
    entry.canvas.hidden = !isShown;
    entry.button.disabled = !available;
    entry.button.title = available ? "" : VIEW_NEEDS_HOME;
    entry.button.classList.toggle("is-active", isShown);
    entry.button.setAttribute("aria-pressed", String(isShown));
    if (isShown) {
      entry.map.setScene(mapScene);
    }
  }
}

function showTimeHeader() {
  $("#timeUtc").textContent = `${formatUtcDay(state.time)} · ${formatUtcTime(state.time)} UTC`;
  // No zone given: the browser's own.
  $("#timeLocal").textContent = `Local ${formatTimeInZone(state.time)}`;
  const badge = $("#liveBadge");
  badge.textContent = state.live ? "Live" : "Set time";
  badge.classList.toggle("is-live", state.live);
}

// The pointer readout needs no coastlines, so it still shows after they fail
// to load; the error takes the hint's place.
function showPointer() {
  let text = POINTER_HINT;
  if (state.pointer) {
    text = describePointer(state.pointer, state.scene.subsolar, state.home);
  } else if (state.worldError) {
    text = WORLD_LOAD_ERROR;
  }
  $("#pointerReadout").textContent = text;
}
