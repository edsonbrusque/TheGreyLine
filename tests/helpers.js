/**
 * Shared by the pin and HamQTH tests: a pin factory, a well-formed (made-up)
 * HamQTH key, and stubs for localStorage and fetch. Undo the stubs with
 * vi.unstubAllGlobals().
 */

import { vi } from "vitest";

export const HAMQTH_TEST_KEY = `hqk_${"0123456789abcdef".repeat(4)}`;

/** A pin as pins.js makes it, with `extra` fields over the defaults. */
export const pin = (call, lat, lon, extra = {}) => ({
  call,
  lat,
  lon,
  country: null,
  approximate: false,
  fromHamqth: false,
  qth: null,
  isLocator: false,
  ...extra,
});

/** Replaces localStorage with an empty in-memory one; returns its Map of items. */
export function stubStorage() {
  const items = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
  });
  return items;
}

/**
 * Replaces fetch with one answering every request with `status` and `body`,
 * as text when it is a string and as JSON otherwise; returns it.
 */
export function stubFetch(status, body) {
  const fetch = vi.fn(async () =>
    typeof body === "string" ? new Response(body, { status }) : Response.json(body, { status }),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
