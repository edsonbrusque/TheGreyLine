/**
 * A map canvas showing one view from views.js (world or azimuthal): basemap,
 * night shading, paths and markers. CSS gives the canvas its size; this
 * module matches the backing store to it and keeps the basemap and the
 * shading in offscreen layers, so a time change only recomputes the shading
 * and a target change only redraws the paths and markers.
 */

import { geoPath } from "d3-geo";
import { normalizeLongitude } from "../geo/coords.js";
import { drawBasemap } from "./basemap.js";
import {
  LABEL_LAYOUT,
  drawHome,
  drawMoon,
  drawPin,
  drawPinLabel,
  drawSun,
  drawTarget,
  pinLabelWidth,
  strokeGreatCirclePath,
} from "./markers.js";
import { placePinLabels } from "./pinLabels.js";
import { onPixelRatioChange } from "../ui/dom.js";

// Caps the device-pixel backing store (canvas memory) on very large or
// very dense screens.
const MAX_DEVICE_PIXELS = 4_000_000;
// A click this close to a pin's dot selects the pin; a fingertip covers
// about that. Pins closer together than this share one dot, since a click
// could not tell them apart.
const PIN_HIT_RADIUS_PX = 10;
// How far a symbol reaches from its point: the widest, a pin's label, runs
// up to about 190 px to its right (a 20-character callsign and its "+12").
// A copy further off the canvas shows nothing.
const SYMBOL_REACH_PX = 200;

/**
 * Creates a map of `view` (from views.js) on `canvas`, which CSS sizes. A
 * hidden canvas measures 0×0 and keeps its layers until it shows again; a
 * view centred on home draws nothing until the scene has a home. Layers are
 * drawn on render, so a map that is never shown never draws its basemap.
 * `onPointer({ lat, lon } | null)` reports where the pointer is;
 * `onSelect({ lat, lon }, pins | null)` reports a click or tap on the map,
 * with the pins sharing the dot clicked, if any, in list order.
 */
export function createMapView(canvas, view, { onPointer, onSelect }) {
  const ctx = canvas.getContext("2d");
  const baseLayer = document.createElement("canvas");
  // The shading is a smooth field, so it is computed at CSS-pixel resolution
  // and scaled up: on a 2x screen that is a quarter of the per-pixel work.
  const shadeLayer = document.createElement("canvas");
  let world = null;
  // { width, height, pixelRatio, shadeImage, center, fitted, baseIsCurrent };
  // `fitted` is view.fit() for this size (and centre, for a view centred on
  // home), or null while a view centred on home has no home.
  let layout = null;
  let scene = null; // { subsolar, sublunar, home, target, paths, pins, selectedCall }
  let shadedFor = null; // subsolar point the shade layer currently shows
  let isShown = false; // the canvas last measured more than 0×0
  // The pins' dots as last laid out, kept until the pins or the layout change.
  let pinDots = { pins: null, fitted: null, dots: [] };
  // Their labels as last laid out (pinLabelsLaidOut), for those dots.
  let pinLabels = { dots: null, labels: [] };

  new ResizeObserver(resize).observe(canvas);
  onPixelRatioChange(resize);
  resize();

  canvas.addEventListener("pointermove", (event) => onPointer(pointToLatLon(canvasPoint(event))));
  canvas.addEventListener("pointerdown", (event) => onPointer(pointToLatLon(canvasPoint(event))));
  // A finger leaves as it lifts: the place it tapped stays reported, as a
  // mouse's does while it rests there.
  canvas.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "touch") {
      onPointer(null);
    }
  });
  canvas.addEventListener("click", (event) => {
    const point = canvasPoint(event);
    const position = pointToLatLon(point);
    if (position) {
      onSelect(position, pinsNear(point));
    }
  });

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) {
      // Just hidden: no pointerleave follows, so drop the place under the pointer.
      if (isShown) {
        isShown = false;
        onPointer(null);
      }
      return;
    }
    isShown = true;
    const pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      Math.sqrt(MAX_DEVICE_PIXELS / (width * height)),
    );
    if (width === layout?.width && height === layout?.height && pixelRatio === layout?.pixelRatio) {
      return;
    }
    for (const layer of [canvas, baseLayer]) {
      layer.width = Math.round(width * pixelRatio);
      layer.height = Math.round(height * pixelRatio);
    }
    shadeLayer.width = width;
    shadeLayer.height = height;
    layout = { width, height, pixelRatio, shadeImage: new ImageData(width, height) };
    placeMap();
    render();
  }

  // The place the view is centred on: home, for a view centred on home.
  function wantedCenter() {
    return view.centredOnHome ? (scene?.home ?? null) : null;
  }

  function placeMap() {
    const center = wantedCenter();
    layout.center = center;
    layout.fitted =
      view.centredOnHome && !center ? null : view.fit(layout.width, layout.height, center);
    layout.baseIsCurrent = false;
    shadedFor = null;
  }

  function drawBaseLayer() {
    const baseCtx = baseLayer.getContext("2d");
    baseCtx.setTransform(layout.pixelRatio, 0, 0, layout.pixelRatio, 0, 0);
    baseCtx.clearRect(0, 0, layout.width, layout.height);
    drawBasemap(baseCtx, layout.fitted.projection, world, layout.fitted.drawGrid);
    layout.baseIsCurrent = true;
  }

  function updateShadeLayer() {
    if (samePlace(shadedFor, scene.subsolar)) {
      return;
    }
    layout.fitted.shade(layout.shadeImage, scene.subsolar);
    shadeLayer.getContext("2d").putImageData(layout.shadeImage, 0, 0);
    shadedFor = scene.subsolar;
  }

  function render() {
    if (!layout || !scene) {
      return;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!layout.fitted) {
      return;
    }
    if (!layout.baseIsCurrent) {
      drawBaseLayer();
    }
    updateShadeLayer();
    ctx.drawImage(baseLayer, 0, 0);
    // Clipped, the shading only lands where the basemap drew: the azimuthal
    // disc keeps the basemap's smooth rim, and the corners stay clear.
    if (layout.fitted.clipShadeToMap) {
      ctx.globalCompositeOperation = "source-atop";
    }
    ctx.drawImage(shadeLayer, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = "source-over";
    ctx.setTransform(layout.pixelRatio, 0, 0, layout.pixelRatio, 0, 0);
    layout.fitted.drawLabels(ctx);
    drawPaths();
    drawPins();
    drawMarker(drawMoon, scene.sublunar);
    drawMarker(drawSun, scene.subsolar);
    if (scene.home) {
      drawMarker(drawHome, scene.home);
    }
    if (scene.target) {
      drawMarker(drawTarget, scene.target);
    }
  }

  // The long path first, so the short one is drawn over it where they meet.
  function drawPaths() {
    if (!scene.paths?.short.line) {
      return;
    }
    const path = geoPath(layout.fitted.projection, ctx);
    for (const [line, isLongPath] of [
      [scene.paths.long.line, true],
      [scene.paths.short.line, false],
    ]) {
      ctx.beginPath();
      path(line);
      strokeGreatCirclePath(ctx, isLongPath);
    }
  }

  // One dot and one label per dot's worth of pins, dots first so no dot
  // covers a neighbour's label. Each is drawn where the pin it is labelled
  // with lies: the selected one, which gets no dot (the target marker takes
  // its place), or else the first. "W1AW +2" marks a dot three pins share.
  // A label that would cover another is left out (pinLabelsLaidOut).
  function drawPins() {
    const dots = pinDotsLaidOut();
    for (const dot of dots) {
      if (!selectedOn(dot)) {
        drawCopies((c, x, y) => drawPin(c, x, y, dot[0].pin.approximate), dot[0].x, dot[0].y);
      }
    }
    for (const { x, y, text, side } of pinLabelsLaidOut(dots)) {
      if (side) {
        drawCopies((c, copyX, copyY) => drawPinLabel(c, copyX, copyY, text, side), x, y);
      }
    }
  }

  // Each dot's label as { x, y, text, side }: where its pin lies, what it
  // says, and the side of the dot it goes on, or null when it is left out
  // for want of room (placePinLabels). Laid out again only when what it
  // depends on changes, not on every frame of a slider drag.
  function pinLabelsLaidOut(dots) {
    const { home, target, selectedCall } = scene;
    const isCurrent =
      pinLabels.dots === dots &&
      pinLabels.home === home &&
      pinLabels.target === target &&
      pinLabels.selectedCall === selectedCall;
    if (isCurrent) {
      return pinLabels.labels;
    }
    const labels = dots.map((dot) => {
      const selected = selectedOn(dot);
      const shown = selected ?? dot[0];
      const text = dot.length > 1 ? `${shown.pin.call} +${dot.length - 1}` : shown.pin.call;
      return { x: shown.x, y: shown.y, text, width: pinLabelWidth(ctx, text), isSelected: Boolean(selected) };
    });
    const markers = [];
    if (home) {
      markers.push(markerAt(home, LABEL_LAYOUT.homeReach));
    }
    // A selected pin's own place is the target's, which its label may sit by.
    if (target && !selectedCall) {
      markers.push(markerAt(target, LABEL_LAYOUT.targetReach));
    }
    const sides = placePinLabels(labels, markers, { ...LABEL_LAYOUT, mapWidth: layout.width });
    pinLabels = {
      dots,
      home,
      target,
      selectedCall,
      labels: labels.map((label, index) => ({ ...label, side: sides[index] })),
    };
    return pinLabels.labels;
  }

  // A place's point on the canvas, with how far its symbol reaches from it.
  function markerAt(place, reach) {
    const [x, y] = canvasPointOf(place);
    return { x, y, reach };
  }

  // Where a place ({ lat, lon }) lies on the canvas: [x, y] in CSS pixels.
  function canvasPointOf(place) {
    return layout.fitted.projection([place.lon, place.lat]);
  }

  // The pins as dots: lists of { pin, x, y } (the pins in list order, each
  // at its own canvas point), a pin joining the first dot whose first pin is
  // within PIN_HIT_RADIUS_PX, across the world map's wrap-around edge too.
  // Laid out again only when the pins or the layout change, not on every
  // frame of a slider drag.
  function pinDotsLaidOut() {
    if (pinDots.pins === scene.pins && pinDots.fitted === layout.fitted) {
      return pinDots.dots;
    }
    const dots = [];
    for (const pin of scene.pins) {
      const [x, y] = canvasPointOf(pin);
      const dot = dots.find(([first]) =>
        layout.fitted.wrapOffsets.some(
          (offset) => Math.hypot(first.x + offset - x, first.y - y) <= PIN_HIT_RADIUS_PX,
        ),
      );
      if (dot) {
        dot.push({ pin, x, y });
      } else {
        dots.push([{ pin, x, y }]);
      }
    }
    pinDots = { pins: scene.pins, fitted: layout.fitted, dots };
    return dots;
  }

  function selectedOn(dot) {
    return dot.find(({ pin }) => pin.call === scene.selectedCall) ?? null;
  }

  function drawMarker(draw, point) {
    drawCopies(draw, ...canvasPointOf(point));
  }

  // Draws a symbol at canvas point (x, y), once per wrap-around copy that shows.
  function drawCopies(draw, x, y) {
    for (const copyX of copiesX(x)) {
      draw(ctx, copyX, y);
    }
  }

  // The x of each of the view's wrap-around copies of canvas x that can
  // show on the canvas: the world map repeats a map-width either side.
  function copiesX(x) {
    return layout.fitted.wrapOffsets
      .map((offset) => x + offset)
      .filter((copyX) => copyX > -SYMBOL_REACH_PX && copyX < layout.width + SYMBOL_REACH_PX);
  }

  // The pins of the dot nearest to canvas point [x, y], within
  // PIN_HIT_RADIUS_PX of one of them, in list order; null when none is.
  function pinsNear([x, y]) {
    if (!scene) {
      return null;
    }
    let nearest = null;
    let nearestDistance = PIN_HIT_RADIUS_PX;
    for (const dot of pinDotsLaidOut()) {
      for (const member of dot) {
        for (const copyX of copiesX(member.x)) {
          const distance = Math.hypot(copyX - x, member.y - y);
          if (distance <= nearestDistance) {
            nearest = dot;
            nearestDistance = distance;
          }
        }
      }
    }
    return nearest && nearest.map(({ pin }) => pin);
  }

  // An event's position on the canvas, in CSS pixels.
  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }

  function pointToLatLon([x, y]) {
    if (!layout?.fitted || !layout.fitted.contains(x, y)) {
      return null;
    }
    const [lon, lat] = layout.fitted.projection.invert([x, y]);
    return {
      lat: Math.max(-90, Math.min(90, lat)),
      lon: normalizeLongitude(lon),
    };
  }

  return {
    /** Supplies land and borders once loaded; they show from the next setScene. */
    setWorld(loadedWorld) {
      world = loadedWorld;
      if (layout) {
        layout.baseIsCurrent = false;
      }
    },
    /**
     * Shows a new scene: { subsolar, sublunar, home, target, paths, pins,
     * selectedCall }. Home, target, paths and selectedCall may be null;
     * pins is an array (see pins.js).
     */
    setScene(nextScene) {
      scene = nextScene;
      if (layout && !samePlace(layout.center, wantedCenter())) {
        placeMap();
        // The map moved under a pointer that may not: its place is stale.
        onPointer(null);
      }
      render();
    },
    /** Switches the crosshair cursor used while picking a place. */
    setPicking(picking) {
      canvas.classList.toggle("is-picking", picking);
    },
  };
}

function samePlace(a, b) {
  return a === b || (a !== null && b !== null && a.lat === b.lat && a.lon === b.lon);
}
