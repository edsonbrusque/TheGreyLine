/**
 * Map colours, shared by the basemap, the night shading and the legend so
 * the legend swatches always match what the map draws.
 */

export const MAP_COLORS = {
  ocean: "#b7d0e8",
  land: "#f3f0e7",
  coast: "#5e6f86",
  border: "rgba(94, 111, 134, 0.45)",
  graticule: "rgba(40, 70, 110, 0.16)",
  equator: "rgba(40, 70, 110, 0.38)",
  rangeLabel: "rgba(40, 70, 110, 0.9)",
  // Behind text drawn on the map, so it reads on the night side too.
  labelHalo: "rgba(255, 255, 255, 0.8)",
  // Bearing labels sit outside the azimuthal disc, on the page: --muted in app.css.
  rimLabel: "#8b9bb0",
};

// The night overlay is one colour laid over the map at a growing opacity.
export const NIGHT_RGB = [4, 14, 58];

// Overlay opacity inside each band (key from BANDS in astro/twilight.js).
export const BAND_OPACITY = {
  day: 0,
  civil: 0.2,
  nautical: 0.36,
  astronomical: 0.5,
  night: 0.62,
};

/**
 * The colour of land seen through a band's overlay, for legend swatches, as
 * a CSS colour (the same sRGB blend the canvas does).
 */
export function bandSwatchColor(bandKey) {
  const nightPercent = BAND_OPACITY[bandKey] * 100;
  return `color-mix(in srgb, rgb(${NIGHT_RGB.join(" ")}) ${nightPercent}%, ${MAP_COLORS.land})`;
}
