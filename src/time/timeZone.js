/**
 * The time zone at a place, from @photostructure/tz-lookup. It estimates the
 * zone from a compact grid built from timezone-boundary-builder's shapes, so
 * a place near a zone border can get its neighbour's zone. The browser's
 * own time-zone data then gives that zone's offset, summer time included.
 */

let lookup = null;
let loading = null;
// Whether this browser's Intl knows each zone name met so far: one newer
// than its time-zone data (America/Coyhaique, from tzdata 2025b) would make
// every formatter for it throw.
const supportedZones = new Map();

/**
 * Loads the zone grid on first use, as its own chunk; timeZoneAt() answers
 * once this resolves. A failed load is forgotten, so the next call tries again.
 */
export function loadTimeZones() {
  loading ??= import("@photostructure/tz-lookup").then(
    (module) => {
      lookup = module.default;
    },
    (error) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}

/**
 * The IANA time zone at `place` ({ lat, lon }), or null until
 * loadTimeZones() has resolved or when this browser does not know the zone.
 */
export function timeZoneAt(place) {
  if (!lookup) {
    return null;
  }
  const zone = lookup(place.lat, place.lon);
  return isSupportedZone(zone) ? zone : null;
}

function isSupportedZone(zone) {
  let supported = supportedZones.get(zone);
  if (supported === undefined) {
    try {
      new Intl.DateTimeFormat("en-GB", { timeZone: zone });
      supported = true;
    } catch (error) {
      console.error(`This browser does not know the time zone ${zone}:`, error);
      supported = false;
    }
    supportedZones.set(zone, supported);
  }
  return supported;
}
