/**
 * AD1C's country file (cty.dat, https://www.country-files.com/): the DXCC
 * entity a callsign belongs to, and that entity's centre. The format is
 * documented at https://www.country-files.com/cty-dat-format/.
 */

import { isValidLatLon, normalizeLongitude } from "../geo/coords.js";
import { locationPart } from "./callsign.js";

// An entity's header has eight fields ending in ":", then its alias list.
const HEADER_FIELD_COUNT = 8;
// What may follow an alias prefix: CQ zone (#), ITU zone [#], position
// <#/#>, continent {aa} and time offset ~#~ overrides. A position override
// would move the station; the bundled file has none (a test checks), so they
// are dropped with the rest.
const ALIAS_OVERRIDES = /[([<{~].*$/;

/**
 * Parses cty.dat text into { exact, prefixes }: Maps from an exact callsign
 * and from an alias prefix to its entity, { name, lat, lon }.
 */
export function parseCountryFile(text) {
  const exact = new Map();
  const prefixes = new Map();
  // Each entity ends with the ";" after its last alias.
  for (const record of text.split(";")) {
    const fields = record.split(":");
    if (fields.length !== HEADER_FIELD_COUNT + 1) {
      continue;
    }
    const entity = parseHeader(fields);
    if (!entity) {
      continue;
    }
    for (const alias of fields[HEADER_FIELD_COUNT].split(",")) {
      const token = alias.trim().replace(ALIAS_OVERRIDES, "");
      if (!token) {
        continue;
      }
      // "=" marks a whole callsign rather than a prefix.
      const [map, key] = token.startsWith("=") ? [exact, token.slice(1)] : [prefixes, token];
      // The file's rule: when a callsign appears twice, the first one counts.
      if (!map.has(key)) {
        map.set(key, entity);
      }
    }
  }
  return { exact, prefixes };
}

// Fields: name, CQ zone, ITU zone, continent, latitude (north positive),
// longitude (west positive), UTC offset (west positive), primary prefix.
// Entities on the WAE list only ("*" before the prefix, such as Sicily)
// are kept: they place a station better than the DXCC entity around them.
function parseHeader(fields) {
  const lat = Number(fields[4]);
  const lon = -Number(fields[5]);
  if (!isValidLatLon(lat, lon)) {
    return null;
  }
  return { name: fields[0].trim(), lat, lon: normalizeLongitude(lon) };
}

/**
 * The entity of an upper-case callsign, or null when the file has none: an
 * exact entry for the whole callsign first, then for the part locationPart()
 * picks, then that part's longest matching prefix.
 */
export function entityForCallsign(table, call) {
  const exact = table.exact.get(call);
  if (exact) {
    return exact;
  }
  const part = locationPart(call);
  if (!part) {
    return null;
  }
  return table.exact.get(part) ?? longestPrefixEntity(table.prefixes, part);
}

function longestPrefixEntity(prefixes, part) {
  for (let length = part.length; length > 0; length--) {
    const entity = prefixes.get(part.slice(0, length));
    if (entity) {
      return entity;
    }
  }
  return null;
}

let loading = null;

/**
 * The parsed country file, loaded on first use as its own chunk. A failed
 * load is forgotten, so the next call tries again.
 */
export function loadCountryFile() {
  loading ??= import("../data/countryFileData.js").then(
    (module) => parseCountryFile(module.COUNTRY_FILE_TEXT),
    (error) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}
