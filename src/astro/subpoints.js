/**
 * Sun and Moon positions on the map.
 *
 * A body's sub-point (subsolar / sublunar point) is the place on Earth where
 * that body's centre is straight overhead. It is computed geocentrically
 * (seen from the Earth's centre, which matters for the Moon: its parallax is
 * about 1°) and of-date (true equator and equinox of the moment), so that
 * declination maps to latitude and the hour angle at Greenwich to longitude.
 */

import * as Astronomy from "astronomy-engine";
import { normalizeLongitude } from "../geo/coords.js";

// The Earth turns 15° an hour: hours of right ascension or local time to degrees.
export const DEG_PER_HOUR = 15;

/** Sub-point of `body` (Astronomy.Body.Sun or .Moon) at `date`, as { lat, lon }. */
function subPoint(body, date) {
  const geocentricJ2000 = Astronomy.GeoVector(body, date, true);
  const geocentricOfDate = Astronomy.RotateVector(
    Astronomy.Rotation_EQJ_EQD(date),
    geocentricJ2000,
  );
  const equatorial = Astronomy.EquatorFromVector(geocentricOfDate);
  const greenwichSiderealHours = Astronomy.SiderealTime(date);
  return {
    lat: equatorial.dec,
    lon: normalizeLongitude(
      (equatorial.ra - greenwichSiderealHours) * DEG_PER_HOUR,
    ),
  };
}

export function subsolarPoint(date) {
  return subPoint(Astronomy.Body.Sun, date);
}

export function sublunarPoint(date) {
  return subPoint(Astronomy.Body.Moon, date);
}

/**
 * Moon phase for display: the illuminated fraction (0-1) and whether it is
 * waxing (new -> full) or waning (full -> new).
 */
export function moonPhase(date) {
  const illumination = Astronomy.Illumination(Astronomy.Body.Moon, date);
  const elongation = Astronomy.MoonPhase(date); // 0 new, 90 first quarter, 180 full, 270 last quarter
  return {
    fraction: illumination.phase_fraction,
    waxing: elongation < 180,
  };
}
