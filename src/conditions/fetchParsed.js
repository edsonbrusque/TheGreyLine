/**
 * Reading a data service for the conditions modules: one request with a
 * time limit, its body made usable, and any failure logged, not thrown.
 */

const FETCH_TIMEOUT_MS = 8000;

/** Body readers for fetchParsed. */
export const asJson = (response) => response.json();
export const asText = (response) => response.text();

/**
 * Fetches `url`, reads its body with `read` (asJson or asText) and returns
 * `parse` of it. Returns null instead when the request fails or takes over
 * FETCH_TIMEOUT_MS, the answer is an HTTP error, or `parse` returns null,
 * and logs it as reading `name` failing. Never rejects.
 */
export async function fetchParsed(url, read, parse, name) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const value = parse(await read(response));
    if (value === null) {
      throw new Error("nothing usable in it");
    }
    return value;
  } catch (error) {
    console.error(`Reading ${name} failed:`, error);
    return null;
  }
}
