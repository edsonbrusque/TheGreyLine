/**
 * Small DOM helpers shared by the panels and the map.
 */

/**
 * Calls `callback` whenever the device pixel ratio changes: browser zoom, or
 * the window moving to a screen of another density. Watching an element's
 * size is not enough, since zooming a wide window can leave it unchanged.
 */
export function onPixelRatioChange(callback) {
  const query = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  query.addEventListener(
    "change",
    () => {
      callback();
      onPixelRatioChange(callback);
    },
    { once: true },
  );
}

/** Replaces the contents of a <dl> with [term, value] rows. */
export function fillDefinitionList(list, rows) {
  list.replaceChildren(
    ...rows.flatMap(([term, value]) => {
      const dt = document.createElement("dt");
      dt.textContent = term;
      const dd = document.createElement("dd");
      dd.textContent = value;
      return [dt, dd];
    }),
  );
}
