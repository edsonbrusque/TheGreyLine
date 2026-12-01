/**
 * App orchestration: owns the state (time, live mode, home, picking), wires
 * the map and the panels, and keeps the URL in step with the time shown.
 */

import "./app.css";
import { APP_VERSION } from "./version.js";
import { subsolarPoint, sublunarPoint, moonPhase } from "./astro/subpoints.js";
import { floorToMinute, formatIsoParam, parseIsoParam } from "./time/timeParams.js";
import { createWorldMap } from "./map/worldMap.js";
import { loadWorld } from "./map/basemap.js";
import { createTimeControls } from "./ui/timeControls.js";
import { createHomePanel } from "./ui/homePanel.js";
import { createLegend, describePointer, showSky } from "./ui/readouts.js";
import { formatLocal, formatUtcDay, formatUtcTime } from "./ui/format.js";
import { loadHome, saveHome } from "./storage.js";

// How often the live view checks the clock. It redraws only when the minute
// changes; 10 s keeps it within a few seconds of the change.
const LIVE_CHECK_MS = 10_000;
// The URL is updated once the time stops changing, not on every slider
// step: browsers throttle (or reject) rapid history.replaceState calls.
const URL_SYNC_DELAY_MS = 300;
const POINTER_HINT = "Point at the map for position, locator and Sun altitude.";
const WORLD_LOAD_ERROR = "Coastlines could not be loaded; reload the page to try again.";

const $ = (selector) => document.querySelector(selector);

const initialTime = parseIsoParam(new URLSearchParams(location.search).get("iso"));
const state = {
  time: initialTime ?? floorToMinute(new Date()), // always whole minutes
  live: !initialTime,
  home: loadHome(),
  picking: false,
  pointer: null, // map position under the pointer, if any
  worldError: false, // the coastlines failed to load
  scene: null, // what render() derived from the time: subsolar, sublunar, phase
};

const map = createWorldMap($("#map"), {
  onPointer: (position) => {
    state.pointer = position;
    showPointer();
  },
  onSelect: (position) => {
    if (state.picking) {
      setHome(position);
      setPicking(false);
    }
  },
});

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
  },
  {
    onSetHome: setHome,
    onClearHome: () => setHome(null),
    onTogglePick: () => setPicking(!state.picking),
  },
);

createLegend($("#legend"));
$("#appVersion").textContent = `v${APP_VERSION}`;

loadWorld()
  .then(map.setWorld)
  .catch((error) => {
    console.error("Loading the coastlines failed:", error);
    state.worldError = true;
    showPointer();
  });

setInterval(refreshLiveTime, LIVE_CHECK_MS);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    refreshLiveTime();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.picking) {
    setPicking(false);
  }
});

render();

/* ---------- state changes ---------- */

function setTime(date, live) {
  state.time = floorToMinute(date);
  state.live = live;
  scheduleUrlSync();
  scheduleRender();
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

function setHome(home) {
  state.home = home;
  const saved = saveHome(home);
  homePanel.showMessage(
    saved ? "" : "This browser would not save it; home lasts until the page is closed.",
    !saved,
  );
  scheduleRender();
}

function setPicking(picking) {
  state.picking = picking;
  map.setPicking(picking);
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
  map.setScene({ subsolar: scene.subsolar, sublunar: scene.sublunar, home: state.home });
  timeControls.show(state.time, state.live);
  homePanel.show({ home: state.home, subsolar: scene.subsolar, picking: state.picking });
  showSky($("#skyDetails"), scene);
  showTimeHeader();
  showPointer();
}

function showTimeHeader() {
  $("#timeUtc").textContent = `${formatUtcDay(state.time)} · ${formatUtcTime(state.time)} UTC`;
  $("#timeLocal").textContent = `Local ${formatLocal(state.time)}`;
  const badge = $("#liveBadge");
  badge.textContent = state.live ? "Live" : "Set time";
  badge.classList.toggle("is-live", state.live);
}

// The pointer readout needs no coastlines, so it still shows after they fail
// to load; the error takes the hint's place.
function showPointer() {
  let text = POINTER_HINT;
  if (state.pointer) {
    text = describePointer(state.pointer, state.scene.subsolar);
  } else if (state.worldError) {
    text = WORLD_LOAD_ERROR;
  }
  $("#pointerReadout").textContent = text;
}
