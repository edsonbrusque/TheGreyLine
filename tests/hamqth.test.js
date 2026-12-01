/**
 * HamQTH lookups: which callsigns are looked up, the key's form and its
 * saving, reading the callbook's answers, and pins placed by them. fetch is
 * stubbed: no request leaves the machine.
 */

import { afterEach, beforeEach, describe, test, expect, vi } from "vitest";
import {
  hamqthLookupCall,
  hamqthProfileUrl,
  isHamqthKey,
  lookupStation,
} from "../src/pins/hamqth.js";
import { resolvePinInput } from "../src/pins/pins.js";
import { loadHamqthKey, saveHamqthKey } from "../src/storage.js";
import { HAMQTH_TEST_KEY as KEY, pin, stubFetch, stubStorage } from "./helpers.js";

// A made-up callbook answer for W1AW at ARRL headquarters, cut to what is read.
const W1AW_RECORD = {
  callsign: "W1AW",
  qth: "Newington",
  country: "United States",
  location: { lat: 41.7148, lon: -72.7272, grid: "FN31pr" },
};

beforeEach(() => {
  // The failures are logged; keep the test output clean.
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("which callsigns are looked up", () => {
  test("a callsign, or its operator's for one with an operating suffix", () => {
    expect(hamqthLookupCall("W1AW")).toBe("W1AW");
    expect(hamqthLookupCall("W1AW/P")).toBe("W1AW");
    expect(hamqthLookupCall("W1AW/1")).toBe("W1AW"); // its own call area
  });

  test("none for one that a prefix or call area moves, or one at sea", () => {
    expect(hamqthLookupCall("W1AW/4")).toBeNull();
    expect(hamqthLookupCall("KH6/W1AW")).toBeNull();
    expect(hamqthLookupCall("W1AW/MM")).toBeNull();
  });
});

describe("the key", () => {
  test("checks its form", () => {
    expect(isHamqthKey(KEY)).toBe(true);
    expect(isHamqthKey(KEY.toUpperCase())).toBe(true);
    expect(isHamqthKey(KEY.slice(0, -1))).toBe(false);
    expect(isHamqthKey(`${KEY}0`)).toBe(false);
    expect(isHamqthKey(KEY.replace("hqk_", "hqk-"))).toBe(false);
    expect(isHamqthKey(KEY.replace(/.$/, "g"))).toBe(false);
    expect(isHamqthKey(null)).toBe(false);
  });

  test("is saved, loaded and forgotten", () => {
    const items = stubStorage();
    expect(loadHamqthKey()).toBeNull();
    expect(saveHamqthKey(KEY)).toBe(true);
    expect(loadHamqthKey()).toBe(KEY);
    items.set("thegreyline.hamqthKey", JSON.stringify("hqk_short"));
    expect(loadHamqthKey()).toBeNull();
    expect(saveHamqthKey(null)).toBe(true);
    expect(items.has("thegreyline.hamqthKey")).toBe(false);
  });
});

test("links to the operator's HamQTH profile", () => {
  expect(hamqthProfileUrl("W1AW")).toBe("https://www.hamqth.com/w1aw");
  expect(hamqthProfileUrl("W1AW/P")).toBe("https://www.hamqth.com/w1aw");
});

describe("callbook lookups", () => {
  test("reads the position, the QTH and the country", async () => {
    const fetch = stubFetch(200, W1AW_RECORD);
    expect(await lookupStation("W1AW", KEY)).toEqual({
      station: { lat: 41.7148, lon: -72.7272, qth: "Newington", country: "United States" },
    });
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe("https://www.hamqth.com/api/v2/callbook/W1AW?app=The%20Grey%20Line");
    expect(options.headers).toEqual({ Authorization: `Bearer ${KEY}` });
  });

  test("encodes the callsign in the address, and tidies the answer", async () => {
    const fetch = stubFetch(200, {
      qth: " ",
      country: null,
      location: { lat: 10, lon: 180 },
    });
    expect(await lookupStation("W1AW/P", KEY)).toEqual({
      station: { lat: 10, lon: -180, qth: null, country: null },
    });
    expect(fetch.mock.calls[0][0]).toContain("/callbook/W1AW%2FP?");
  });

  test("tells an unknown call or a missing position from a refused key", async () => {
    stubFetch(404, { status: 404, detail: "Callsign W1AW not found." });
    expect(await lookupStation("W1AW", KEY)).toEqual({ error: "notFound" });
    stubFetch(422, { status: 422 }); // a callsign HamQTH will not take
    expect(await lookupStation("W1AW", KEY)).toEqual({ error: "notFound" });
    stubFetch(200, { ...W1AW_RECORD, location: null });
    expect(await lookupStation("W1AW", KEY)).toEqual({ error: "notFound" });
    stubFetch(200, { ...W1AW_RECORD, location: { lat: null, lon: null, grid: null } });
    expect(await lookupStation("W1AW", KEY)).toEqual({ error: "notFound" });
    stubFetch(401, { status: 401 });
    expect(await lookupStation("W1AW", KEY)).toEqual({ error: "badKey" });
  });

  test("fails on busy or broken answers, and on no answer", async () => {
    for (const status of [429, 500, 503]) {
      stubFetch(status, { status });
      expect(await lookupStation("W1AW", KEY)).toEqual({ error: "failed" });
    }
    vi.stubGlobal("fetch", async () => new Response("<html>", { status: 200 }));
    expect(await lookupStation("W1AW", KEY)).toEqual({ error: "failed" });
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await lookupStation("W1AW", KEY)).toEqual({ error: "failed" });
    vi.stubGlobal("fetch", async () => {
      throw new DOMException("The operation timed out.", "TimeoutError");
    });
    expect(await lookupStation("W1AW", KEY)).toEqual({ error: "failed" });
  });
});

describe("pins looked up on HamQTH", () => {
  const AT_USA_CENTRE = pin("W1AW", 37.6, -91.87, { country: "United States", approximate: true });

  test("places a callsign alone where HamQTH says", async () => {
    stubFetch(200, W1AW_RECORD);
    const onLookup = vi.fn();
    expect(await resolvePinInput("w1aw", { hamqthKey: KEY, onLookup })).toEqual({
      pin: pin("W1AW", 41.7148, -72.7272, {
        country: "United States",
        fromHamqth: true,
        qth: "Newington",
      }),
    });
    expect(onLookup).toHaveBeenCalledWith("W1AW");
  });

  test("asks for the operator's own record for a portable call", async () => {
    const fetch = stubFetch(200, W1AW_RECORD);
    const onLookup = vi.fn();
    const result = await resolvePinInput("W1AW/P", { hamqthKey: KEY, onLookup });
    expect(fetch.mock.calls[0][0]).toContain("/callbook/W1AW?");
    expect(onLookup).toHaveBeenCalledWith("W1AW");
    expect(result.pin).toMatchObject({ call: "W1AW/P", fromHamqth: true, qth: "Newington" });
  });

  test("falls back to the country's centre, saying why", async () => {
    stubFetch(401, { status: 401 });
    expect(await resolvePinInput("W1AW", { hamqthKey: KEY })).toEqual({
      pin: AT_USA_CENTRE,
      lookupError: "badKey",
    });
    // No country file entry either (Q is no country's prefix).
    stubFetch(404, { status: 404 });
    expect(await resolvePinInput("QQ1ABC", { hamqthKey: KEY })).toEqual({
      error: "noCountry",
      call: "QQ1ABC",
      lookupError: "notFound",
    });
  });

  test("takes HamQTH's country when the country file has none", async () => {
    stubFetch(200, { ...W1AW_RECORD, callsign: "QQ1ABC" });
    expect((await resolvePinInput("QQ1ABC", { hamqthKey: KEY })).pin).toMatchObject({
      country: "United States",
      fromHamqth: true,
    });
  });

  test("does not look up a typed position, a call a prefix moves, or without a key", async () => {
    const fetch = stubFetch(200, W1AW_RECORD);
    const onLookup = vi.fn();
    expect((await resolvePinInput("W1AW FN31pr", { hamqthKey: KEY, onLookup })).pin.fromHamqth).toBe(
      false,
    );
    expect((await resolvePinInput("KH6/W1AW", { hamqthKey: KEY, onLookup })).pin.country).toBe(
      "Hawaii",
    );
    expect(await resolvePinInput("W1AW", { onLookup })).toEqual({ pin: AT_USA_CENTRE });
    expect(fetch).not.toHaveBeenCalled();
    expect(onLookup).not.toHaveBeenCalled();
  });
});
