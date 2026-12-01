/**
 * Sun altitude and the day / twilight / night bands drawn on the map.
 *
 * Altitudes are geometric (of the Sun's centre, no refraction), computed on a
 * sphere from the subsolar point. The day/twilight edge sits at -0.833°, the
 * altitude used for official sunrise and sunset: 34′ of horizon refraction
 * plus the Sun's 16′ semi-diameter. Twilight bands follow the standard
 * definitions (civil to -6°, nautical to -12°, astronomical to -18°).
 */

import { DEG } from "../geo/coords.js";

export const SUNSET_ALTITUDE_DEG = -0.833;
const CIVIL_TWILIGHT_END_DEG = -6;
const NAUTICAL_TWILIGHT_END_DEG = -12;
const ASTRONOMICAL_TWILIGHT_END_DEG = -18;

/**
 * Bands from brightest to darkest. `above` is the altitude a point must be at
 * or above to be in that band (night has no lower limit); `edgeLabel` names
 * the Sun's morning and evening crossings of that lower edge.
 */
export const BANDS = [
  { key: "day", name: "Day", above: SUNSET_ALTITUDE_DEG, edgeLabel: "Sunrise / sunset" },
  {
    key: "civil",
    name: "Civil twilight",
    above: CIVIL_TWILIGHT_END_DEG,
    edgeLabel: "Civil dawn / dusk",
  },
  {
    key: "nautical",
    name: "Nautical twilight",
    above: NAUTICAL_TWILIGHT_END_DEG,
    edgeLabel: "Nautical dawn / dusk",
  },
  {
    key: "astronomical",
    name: "Astronomical twilight",
    above: ASTRONOMICAL_TWILIGHT_END_DEG,
    edgeLabel: "Astronomical dawn / dusk",
  },
  { key: "night", name: "Night", above: -Infinity },
];

/**
 * The key of the band counted as the greyline. Hams use the word loosely,
 * for the twilight strip either side of the day edge; here it is civil
 * twilight, the band the map draws next to day.
 */
export const GREYLINE_BAND_KEY = "civil";

/** Sun altitude in degrees at (lat, lon), given the subsolar point. */
export function sunAltitudeDeg(lat, lon, subsolar) {
  const sinAltitude =
    Math.sin(lat * DEG) * Math.sin(subsolar.lat * DEG) +
    Math.cos(lat * DEG) *
      Math.cos(subsolar.lat * DEG) *
      Math.cos((lon - subsolar.lon) * DEG);
  return Math.asin(Math.max(-1, Math.min(1, sinAltitude))) / DEG;
}

/** The band (an entry of BANDS) for a Sun altitude in degrees. */
export function bandForAltitude(altitudeDeg) {
  return BANDS.find((band) => altitudeDeg >= band.above);
}
