/**
 * The world map canvas: equirectangular projection, basemap, night shading
 * and markers. CSS gives the canvas its size and 2:1 shape; this module
 * matches the backing store to it and keeps the basemap and the shading in
 * offscreen layers, so a time change only recomputes the shading and a home
 * change only redraws the markers.
 */

import { geoEquirectangular } from "d3-geo";
import { normalizeLongitude } from "../geo/coords.js";
import { drawBasemap } from "./basemap.js";
import { shadeEquirectangular } from "./shading.js";
import { drawSun, drawMoon, drawHome } from "./markers.js";
import { onPixelRatioChange } from "../ui/dom.js";

// Caps the device-pixel backing store (canvas memory) on very large or
// very dense screens.
const MAX_DEVICE_PIXELS = 4_000_000;

/**
 * Creates the map on `canvas`, which CSS sizes.
 * `onPointer({ lat, lon } | null)` reports where the pointer is;
 * `onSelect({ lat, lon })` reports a click or tap.
 */
export function createWorldMap(canvas, { onPointer, onSelect }) {
  const ctx = canvas.getContext("2d");
  const baseLayer = document.createElement("canvas");
  // The shading is a smooth field, so it is computed at CSS-pixel resolution
  // and scaled up: on a 2x screen that is a quarter of the per-pixel work.
  const shadeLayer = document.createElement("canvas");
  let world = null;
  let view = null; // { width, height, pixelRatio, projection, shadeImage }
  let scene = null; // { subsolar, sublunar, home }
  let shadedFor = null; // subsolar point the shade layer currently shows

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
      return;
    }
    const pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      Math.sqrt(MAX_DEVICE_PIXELS / (width * height)),
    );
    if (width === view?.width && height === view?.height && pixelRatio === view?.pixelRatio) {
      return;
    }
    for (const layer of [canvas, baseLayer]) {
      layer.width = Math.round(width * pixelRatio);
      layer.height = Math.round(height * pixelRatio);
    }
    shadeLayer.width = width;
    shadeLayer.height = height;
    view = {
      width,
      height,
      pixelRatio,
      // Scale from the width so 360° spans the canvas exactly, as the shading assumes.
      projection: geoEquirectangular()
        .scale(width / (2 * Math.PI))
        .translate([width / 2, height / 2]),
      shadeImage: new ImageData(width, height),
    };
    shadedFor = null;
    drawBaseLayer();
    render();
  }

  function drawBaseLayer() {
    const baseCtx = baseLayer.getContext("2d");
    baseCtx.setTransform(view.pixelRatio, 0, 0, view.pixelRatio, 0, 0);
    baseCtx.clearRect(0, 0, view.width, view.height);
    drawBasemap(baseCtx, view.projection, world);
  }

  function updateShadeLayer() {
    const { subsolar } = scene;
    if (shadedFor && shadedFor.lat === subsolar.lat && shadedFor.lon === subsolar.lon) {
      return;
    }
    shadeEquirectangular(view.shadeImage, subsolar);
    shadeLayer.getContext("2d").putImageData(view.shadeImage, 0, 0);
    shadedFor = subsolar;
  }

  function render() {
    if (!view || !scene) {
      return;
    }
    updateShadeLayer();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(baseLayer, 0, 0);
    ctx.drawImage(shadeLayer, 0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.pixelRatio, 0, 0, view.pixelRatio, 0, 0);
    drawMarker(drawMoon, scene.sublunar);
    drawMarker(drawSun, scene.subsolar);
    if (scene.home) {
      drawMarker(drawHome, scene.home);
    }
  }

  // The world map wraps around: a symbol near one edge also shows at the
  // other. Draw the copies a map-width away on both sides; the canvas clips
  // whatever falls outside.
  function drawMarker(draw, point) {
    const [x, y] = view.projection([point.lon, point.lat]);
    for (const offset of [-view.width, 0, view.width]) {
      draw(ctx, x + offset, y);
    }
  }

  function eventToLatLon(event) {
    if (!view) {
      return null;
    }
    const rect = canvas.getBoundingClientRect();
    const [lon, lat] = view.projection.invert([
      event.clientX - rect.left,
      event.clientY - rect.top,
    ]);
    return {
      lat: Math.max(-90, Math.min(90, lat)),
      lon: normalizeLongitude(lon),
    };
  }

  return {
    /** Supplies land and borders once loaded. */
    setWorld(loadedWorld) {
      world = loadedWorld;
      if (view) {
        drawBaseLayer();
        render();
      }
    },
    /** Shows a new moment and/or home: { subsolar, sublunar, home | null }. */
    setScene(nextScene) {
      scene = nextScene;
      render();
    },
    /** Switches the crosshair cursor used while picking a place. */
    setPicking(picking) {
      canvas.classList.toggle("is-picking", picking);
    },
  };
}
