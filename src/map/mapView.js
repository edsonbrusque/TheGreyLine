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
import { drawHome, drawMoon, drawSun, drawTarget, strokeGreatCirclePath } from "./markers.js";
import { onPixelRatioChange } from "../ui/dom.js";

// Caps the device-pixel backing store (canvas memory) on very large or
// very dense screens.
const MAX_DEVICE_PIXELS = 4_000_000;

/**
 * Creates a map of `view` (from views.js) on `canvas`, which CSS sizes. A
 * hidden canvas measures 0×0 and keeps its layers until it shows again; a
 * view centred on home draws nothing until the scene has a home. Layers are
 * drawn on render, so a map that is never shown never draws its basemap.
 * `onPointer({ lat, lon } | null)` reports where the pointer is;
 * `onSelect({ lat, lon })` reports a click or tap on the map.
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
  let scene = null; // { subsolar, sublunar, home, target, paths }
  let shadedFor = null; // subsolar point the shade layer currently shows
  let isShown = false; // the canvas last measured more than 0×0

  new ResizeObserver(resize).observe(canvas);
  onPixelRatioChange(resize);
  resize();

  canvas.addEventListener("pointermove", (event) => onPointer(eventToLatLon(event)));
  canvas.addEventListener("pointerdown", (event) => onPointer(eventToLatLon(event)));
  canvas.addEventListener("pointerleave", () => onPointer(null));
  canvas.addEventListener("click", (event) => {
    const position = eventToLatLon(event);
    if (position) {
      onSelect(position);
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

  // Draws a symbol at each of the view's wrap-around copies of the point;
  // the canvas clips whatever falls outside.
  function drawMarker(draw, point) {
    const [x, y] = layout.fitted.projection([point.lon, point.lat]);
    for (const offset of layout.fitted.wrapOffsets) {
      draw(ctx, x + offset, y);
    }
  }

  function eventToLatLon(event) {
    if (!layout?.fitted) {
      return null;
    }
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (!layout.fitted.contains(x, y)) {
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
    /** Shows a new scene: { subsolar, sublunar, home, target, paths }, the last three possibly null. */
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
