/**
 * Placing the pins' labels on a map: right of the dot, left of it, or left out.
 */

import { describe, test, expect } from "vitest";
import { placePinLabels } from "../src/map/pinLabels.js";

// A 400 px wide map; labels 40 px wide and 14 px high, 10 px from their dots.
const SIZES = { offset: 10, height: 14, dotReach: 6, mapWidth: 400 };
const label = (x, y, extra = {}) => ({ x, y, width: 40, isSelected: false, ...extra });

describe("pin labels", () => {
  test("go right of their dots where there is room", () => {
    expect(placePinLabels([label(100, 100), label(100, 200)], [], SIZES)).toEqual(["right", "right"]);
  });

  test("the second of two that would overlap goes left of its dot", () => {
    // One dot 10 px under the other: their labels would lie one over the other.
    expect(placePinLabels([label(100, 100), label(100, 110)], [], SIZES)).toEqual(["right", "left"]);
  });

  test("a label with no room on either side is left out", () => {
    const labels = [label(100, 100), label(70, 100), label(100, 104)];
    // The third's right side is the first's label, its left side the second's dot.
    expect(placePinLabels(labels, [], SIZES)).toEqual(["right", "left", null]);
  });

  test("the selected pin's label is placed first, and always shows", () => {
    const crowded = [label(100, 100), label(70, 100), label(100, 104, { isSelected: true })];
    expect(placePinLabels(crowded, [], SIZES)).toEqual([null, "left", "right"]);
    // With nowhere free at all, it still shows.
    const boxedIn = [label(100, 100, { isSelected: true })];
    const markers = [
      { x: 120, y: 100, reach: 8 },
      { x: 80, y: 100, reach: 8 },
    ];
    expect(placePinLabels(boxedIn, markers, SIZES)).toEqual(["right"]);
  });

  test("keep clear of home, the target and other pins' dots", () => {
    const home = { x: 125, y: 100, reach: 8 };
    expect(placePinLabels([label(100, 100)], [home], SIZES)).toEqual(["left"]);
    // Another pin's dot where the label would go, but not its own.
    expect(placePinLabels([label(100, 100), label(125, 100)], [], SIZES)).toEqual(["left", "right"]);
  });

  test("stay inside the map", () => {
    expect(placePinLabels([label(380, 100)], [], SIZES)).toEqual(["left"]);
    expect(placePinLabels([label(20, 100)], [], SIZES)).toEqual(["right"]);
    // Selected with no room left of it: the side inside the map.
    const taken = [{ x: 350, y: 100, reach: 8 }];
    expect(placePinLabels([label(380, 100, { isSelected: true })], taken, SIZES)).toEqual(["left"]);
  });
});
