/**
 * Pins: callsigns, the country file, typed pins, the pin list and its
 * export file, and saving pins.
 */

import { afterEach, describe, test, expect, vi } from "vitest";
import { baseCall, locationPart, normalizeCallsign } from "../src/pins/callsign.js";
import { entityForCallsign, parseCountryFile } from "../src/pins/countryFile.js";
import {
  makeLocatorPin,
  makePin,
  mergePins,
  nextSelectedCall,
  parsePinInput,
  parsePinsFile,
  pickedPinText,
  pinToAdd,
  pinsFileText,
  resolvePinInput,
  sanitizePins,
} from "../src/pins/pins.js";
import { loadPins, savePins } from "../src/storage.js";
import { COUNTRY_FILE_TEXT } from "../src/data/countryFileData.js";
import { HAMQTH_TEST_KEY, pin, stubStorage } from "./helpers.js";

describe("callsigns", () => {
  test("upper-cases and checks a callsign", () => {
    expect(normalizeCallsign(" w1aw ")).toBe("W1AW");
    expect(normalizeCallsign("vp9/w1aw")).toBe("VP9/W1AW");
    expect(normalizeCallsign("W1AW/")).toBeNull();
    expect(normalizeCallsign("FN31-PR")).toBeNull();
    expect(normalizeCallsign("VERSION")).toBeNull(); // no digit
    expect(normalizeCallsign("1234")).toBeNull(); // no letter
    expect(normalizeCallsign(42)).toBeNull();
  });

  test("finds the part of a compound callsign that places the station", () => {
    expect(locationPart("W1AW")).toBe("W1AW");
    expect(locationPart("W1AW/P")).toBe("W1AW");
    expect(locationPart("W1AW/4")).toBe("W4AW"); // the area digit replaces the call's own
    expect(locationPart("UA3ABC/9")).toBe("UA9ABC");
    expect(locationPart("K1A/0")).toBe("K0A");
    expect(locationPart("W1AW/QRP")).toBe("W1AW");
    expect(locationPart("W1AW/R")).toBe("W1AW"); // rover, not Russia
    expect(locationPart("VP9/W1AW")).toBe("VP9");
    expect(locationPart("W1AW/VP9")).toBe("VP9");
    expect(locationPart("VP2E/W1AW/P")).toBe("VP2E");
    expect(locationPart("K1ABC/G4ABC")).toBe("K1ABC"); // a tie: the first
    expect(locationPart("W1AW/MM")).toBeNull();
    expect(locationPart("W1AW/AM")).toBeNull();
    expect(locationPart("A1/B2/C3")).toBeNull();
  });

  test("finds the operator's own callsign", () => {
    expect(baseCall("W1AW")).toBe("W1AW");
    expect(baseCall("VP9/W1AW")).toBe("W1AW");
    expect(baseCall("W1AW/P")).toBe("W1AW");
    // A tie: locationPart() takes the first as the prefix, so the operator is the last.
    expect(baseCall("VP2E/W1AW")).toBe("W1AW");
    expect(baseCall("VP2E/W1AW/P")).toBe("W1AW");
    expect(baseCall("VP9/K1A")).toBe("K1A");
    expect(baseCall("K1A/QRPP")).toBe("K1A"); // a suffix is never the operator
  });
});

describe("country file format", () => {
  // Two made-up entities in cty.dat's layout, with every alias override.
  const SAMPLE = [
    "Testland:                 14:  27:  EU:   41.90:   -12.43:    -1.0:  *T1:",
    "    T1,T2(5)[6],=T1ABC/P<1.0/2.0>,",
    "    T3{AF}~3.0~;",
    "Otherland:                05:  08:  NA:   37.60:    91.87:     5.0:  O1:",
    "    O1,T1,=T1XYZ;",
    "",
  ].join("\r\n");
  const table = parseCountryFile(SAMPLE);

  test("reads the header, east-positive", () => {
    expect(entityForCallsign(table, "T1AA")).toEqual({ name: "Testland", lat: 41.9, lon: 12.43 });
    expect(entityForCallsign(table, "O1AA").lon).toBeCloseTo(-91.87, 10);
  });

  test("strips the overrides after an alias", () => {
    expect(entityForCallsign(table, "T2AA").name).toBe("Testland");
    expect(entityForCallsign(table, "T3AA").name).toBe("Testland");
    expect(table.exact.has("T1ABC/P")).toBe(true);
  });

  test("keeps the first of a duplicated prefix; exact calls win over prefixes", () => {
    expect(entityForCallsign(table, "T1QQ").name).toBe("Testland");
    expect(entityForCallsign(table, "T1XYZ").name).toBe("Otherland");
  });

  test("returns null for an unknown prefix", () => {
    expect(entityForCallsign(table, "X1AA")).toBeNull();
  });
});

describe("the bundled country file", () => {
  const table = parseCountryFile(COUNTRY_FILE_TEXT);
  const entityName = (call) => entityForCallsign(table, call)?.name ?? null;

  test("places callsigns by prefix", () => {
    expect(entityName("W1AW")).toBe("United States");
    expect(entityName("JA1ABC")).toBe("Japan");
    expect(entityName("PY2ABC")).toBe("Brazil");
    expect(entityName("KL7ABC")).toBe("Alaska");
    expect(entityName("IT9ABC")).toBe("Sicily"); // an entity on the WAE list only
  });

  test("places compound callsigns", () => {
    expect(entityName("KH6/W1AW")).toBe("Hawaii");
    expect(entityName("W1AW/KH6")).toBe("Hawaii");
    expect(entityName("VP9/W1AW")).toBe("Bermuda");
    expect(entityName("W1AW/P")).toBe("United States");
    expect(entityName("W1AW/4")).toBe("United States");
    // The area digit picks between two entities.
    expect(entityName("UA3ABC")).toBe("European Russia");
    expect(entityName("UA3ABC/9")).toBe("Asiatic Russia");
    expect(entityName("UA9ABC/3")).toBe("European Russia");
  });

  test("uses exact entries, for the whole call and for its home part", () => {
    expect(entityName("N1GU")).toBe("Guam");
    expect(entityName("N1GU/P")).toBe("Guam");
    expect(entityName("RA0LQ/MM")).toBe("Asiatic Russia");
  });

  test("has no country for maritime mobile or an unallocated prefix", () => {
    expect(entityName("W1AW/MM")).toBeNull();
    expect(entityName("QQ1ABC")).toBeNull();
  });

  test("has no position overrides, which the parser drops", () => {
    // A future release with <lat/lon> overrides needs countryFile.js to use them.
    expect(COUNTRY_FILE_TEXT).not.toMatch(/<[^>]*>/);
    // Zone overrides are there, so the override text really was searched.
    expect(COUNTRY_FILE_TEXT).toMatch(/\(\d+\)/);
  });

  test("gives entity centres east-positive", () => {
    const usa = entityForCallsign(table, "W1AW");
    expect(usa.lat).toBe(37.6);
    expect(usa.lon).toBe(-91.87);
  });
});

describe("typed pins", () => {
  test("reads a callsign alone, with a locator, or with coordinates", () => {
    expect(parsePinInput("w1aw")).toEqual({ call: "W1AW", position: null });
    const withLocator = parsePinInput(" w1aw  fn31pr ");
    expect(withLocator.call).toBe("W1AW");
    expect(withLocator.position.lat).toBeCloseTo(41.729, 3);
    expect(withLocator.position.lon).toBeCloseTo(-72.708, 3);
    expect(parsePinInput("VK2ABC 33.87 S, 151.21 E")).toEqual({
      call: "VK2ABC",
      position: { lat: -33.87, lon: 151.21 },
    });
  });

  test("rejects anything else", () => {
    expect(parsePinInput("")).toBeNull();
    expect(parsePinInput("W1AW nowhere")).toBeNull();
    expect(parsePinInput("W1AW 95 0")).toBeNull();
    expect(parsePinInput("W1-AW FN31")).toBeNull();
  });

  test("makes a pin at the typed position, else at the country's centre", () => {
    const usa = { name: "United States", lat: 37.6, lon: -91.87 };
    expect(makePin("W1AW", { lat: 41.7, lon: -72.7 }, usa)).toEqual(
      pin("W1AW", 41.7, -72.7, { country: "United States" }),
    );
    expect(makePin("W1AW", null, usa)).toEqual(
      pin("W1AW", 37.6, -91.87, { country: "United States", approximate: true }),
    );
    expect(makePin("W1AW/MM", { lat: 10, lon: -30 }, null)).toEqual(pin("W1AW/MM", 10, -30));
    expect(makePin("QQ1ABC", null, null)).toBeNull();
  });

  test("makes a pin at a HamQTH station's position, with its QTH", () => {
    const usa = { name: "United States", lat: 37.6, lon: -91.87 };
    const station = { lat: 41.71, lon: -72.73, qth: "Newington", country: "USA" };
    expect(makePin("W1AW", null, usa, station)).toEqual(
      pin("W1AW", 41.71, -72.73, { country: "United States", fromHamqth: true, qth: "Newington" }),
    );
    expect(makePin("QQ1ABC", null, null, station).country).toBe("USA");
  });

  test("resolves typed text with the bundled country file", async () => {
    expect(await resolvePinInput("w1aw")).toEqual({
      pin: pin("W1AW", 37.6, -91.87, { country: "United States", approximate: true }),
    });
    const typed = await resolvePinInput("W1AW 41.71, -72.73");
    expect(typed.pin).toEqual(pin("W1AW", 41.71, -72.73, { country: "United States" }));
    expect((await resolvePinInput("W1AW/MM 10 -30")).pin.country).toBeNull();
    expect(await resolvePinInput("W1AW/MM")).toEqual({ error: "noCountry", call: "W1AW/MM" });
    expect(await resolvePinInput("not a call!")).toEqual({ error: "input" });
  });
});

describe("locator pins", () => {
  test("pins a locator alone at the centre of its cell, in the usual case", () => {
    expect(makeLocatorPin("fn31")).toEqual(pin("FN31", 41.5, -73, { isLocator: true }));
    expect(makeLocatorPin(" FN31PR ").call).toBe("FN31pr");
    expect(makeLocatorPin("fn31pr41").call).toBe("FN31pr41");
  });

  test("leaves fields, callsigns and everything else alone", () => {
    for (const other of ["FN", "W1AW", "JA1ABC", "TC29TC", "SN31", "FN31pz", "FN31 W1AW", "", null, 42]) {
      expect(makeLocatorPin(other)).toBeNull();
    }
  });

  test("no callsign in the bundled country file reads as a locator", () => {
    const { exact } = parseCountryFile(COUNTRY_FILE_TEXT);
    const calls = [...exact.keys()];
    expect(calls.length).toBeGreaterThan(1000);
    expect(calls.filter(makeLocatorPin)).toEqual([]);
  });

  test("a typed locator needs no lookup; a callsign with a position stays a callsign", async () => {
    const onLookup = vi.fn();
    const typed = await resolvePinInput("FN31pr", { hamqthKey: HAMQTH_TEST_KEY, onLookup });
    expect(typed).toEqual({ pin: makeLocatorPin("FN31pr") });
    expect(onLookup).not.toHaveBeenCalled();
    // A special-event call with a locator's form.
    const { pin: station } = await resolvePinInput("GB50AB IO91");
    expect(station).toMatchObject({ call: "GB50AB", country: "England", isLocator: false });
  });

  test("a place picked on the map goes under the callsign typed, or its locator", async () => {
    const place = { lat: 41.7148, lon: -72.7272 };
    expect(pickedPinText("", place)).toBe("FN31pr");
    expect(pickedPinText(" io91 ", place)).toBe("FN31pr"); // a locator typed: replaced
    expect(pickedPinText(" w1aw ", place)).toBe("w1aw 41.715, -72.727");
    expect(pickedPinText("W1AW IO91", place)).toBe("W1AW 41.715, -72.727");
    // A callsign with a locator's form: kept, and pinned as a station there.
    expect(pickedPinText("GB50AB", place)).toBe("GB50AB 41.715, -72.727");
    const { pin: station } = await resolvePinInput(pickedPinText("GB50AB", place));
    expect(station).toMatchObject({ call: "GB50AB", isLocator: false, approximate: false });
    // Close to zero, where a plain number would read "1e-7".
    const { pin: picked } = await resolvePinInput(pickedPinText("W1AW", { lat: -1e-7, lon: 1e-7 }));
    expect(picked).toMatchObject({ call: "W1AW", approximate: false });
    expect(picked.lat).toBeCloseTo(0, 3);
    // Not a callsign: refused, as when typed.
    expect(await resolvePinInput(pickedPinText("W1-AW", place))).toEqual({ error: "input" });
  });

  test("survives saving and export, its position read from the locator", () => {
    const pins = [makeLocatorPin("FN31"), makeLocatorPin("FN31pr")];
    expect(parsePinsFile(pinsFileText(pins))).toEqual({ pins, skipped: 0 });
    expect(sanitizePins([{ call: "fn31", lat: 0, lon: 0, isLocator: true }]).pins).toEqual([pins[0]]);
    expect(sanitizePins([{ call: "W1AW", lat: 0, lon: 0, isLocator: true }]).skipped).toBe(1);
  });
});

describe("pin list", () => {
  test("merges by callsign, replacing a namesake, sorted", () => {
    const merged = mergePins(
      [pin("W1AW", 1, 1), pin("K1ABC", 2, 2)],
      [pin("W1AW", 3, 3), pin("9A1A", 4, 4)],
    );
    expect(merged.map((p) => [p.call, p.lat])).toEqual([
      ["9A1A", 4],
      ["K1ABC", 2],
      ["W1AW", 3],
    ]);
  });

  test("keeps an exact pin over a country centre typed for the same call", () => {
    const centre = pin("W1AW", 37.6, -91.87, { country: "United States", approximate: true });
    const exact = pin("W1AW", 41.7, -72.7, { country: "United States", fromHamqth: true });
    expect(pinToAdd([exact, pin("K1ABC", 2, 2)], centre)).toBe(exact);
    expect(pinToAdd([{ ...centre, lat: 0 }], centre)).toBe(centre);
    expect(pinToAdd([pin("K1ABC", 2, 2)], centre)).toBe(centre);
    // An exact position typed or looked up replaces the old one.
    const moved = { ...exact, lat: 42 };
    expect(pinToAdd([exact], moved)).toBe(moved);
  });

  test("steps a click through pins sharing a dot, then deselects", () => {
    const here = [pin("K4ABC", 0, 0), pin("W1AW", 0, 0), pin("W5ABC", 0, 0)];
    expect(nextSelectedCall(here, null)).toBe("K4ABC");
    expect(nextSelectedCall(here, "VK2ABC")).toBe("K4ABC"); // a pin elsewhere is selected
    expect(nextSelectedCall(here, "K4ABC")).toBe("W1AW");
    expect(nextSelectedCall(here, "W5ABC")).toBeNull();
    // A lone pin toggles, as its list entry does.
    expect(nextSelectedCall([pin("W1AW", 0, 0)], null)).toBe("W1AW");
    expect(nextSelectedCall([pin("W1AW", 0, 0)], "W1AW")).toBeNull();
  });

  test("keeps only valid pins from outside data, normalised", () => {
    const { pins, skipped } = sanitizePins([
      { call: "w1aw", lat: 41.7, lon: -72.7, country: "United States", approximate: true },
      { call: "W1AW/MM", lat: 10, lon: -30, country: 5, fromHamqth: "yes", qth: 7 },
      { call: "VK2ABC", lat: -33.87, lon: 151.21, fromHamqth: true, qth: " Sydney " },
      { call: "K1ABC", lat: 42.4, lon: -71.1, country: " ", fromHamqth: true, qth: "" },
      { call: "not a call", lat: 0, lon: 0 },
      { call: "K1ABC", lat: 91, lon: 0 },
      null,
      "W1AW",
    ]);
    expect(pins).toEqual([
      pin("K1ABC", 42.4, -71.1, { fromHamqth: true }), // blank text read as none
      pin("VK2ABC", -33.87, 151.21, { fromHamqth: true, qth: "Sydney" }),
      pin("W1AW", 41.7, -72.7, { country: "United States", approximate: true }),
      pin("W1AW/MM", 10, -30),
    ]);
    expect(skipped).toBe(4);
  });

  test("round-trips through an export file", () => {
    const pins = [pin("VK2ABC", -33.87, 151.21, { country: "Australia" })];
    expect(parsePinsFile(pinsFileText(pins))).toEqual({ pins, skipped: 0 });
  });

  test("rejects a file that is not a pins file", () => {
    expect(parsePinsFile("not json")).toBeNull();
    expect(parsePinsFile('{"pins": []}')).toBeNull();
    expect(parsePinsFile('{"format": "thegreyline-pins"}')).toBeNull();
  });
});

describe("saved pins", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("saves and loads the pins", () => {
    stubStorage();
    const pins = [pin("W1AW", 41.7, -72.7, { country: "United States" })];
    expect(savePins(pins)).toBe(true);
    expect(loadPins()).toEqual(pins);
  });

  test("loads nothing from missing, corrupt or invalid data", () => {
    const items = stubStorage();
    expect(loadPins()).toEqual([]);
    items.set("thegreyline.pins", "{broken");
    expect(loadPins()).toEqual([]);
    items.set("thegreyline.pins", JSON.stringify({ call: "W1AW" }));
    expect(loadPins()).toEqual([]);
    items.set("thegreyline.pins", JSON.stringify([{ call: "W1AW", lat: 99, lon: 0 }]));
    expect(loadPins()).toEqual([]);
  });

  test("reports a refused save", () => {
    vi.stubGlobal("localStorage", {
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    });
    expect(savePins([])).toBe(false);
  });
});
