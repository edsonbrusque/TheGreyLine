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

/** Shows `text` in a panel's message line (.field-message), styled as an error or not. */
export function showFieldMessage(message, text, isError) {
  message.textContent = text;
  message.classList.toggle("is-error", isError);
}

/**
 * Shows `texts` in a readout line (.pointer-readout), each in a span
 * (.readout-part) that app.css sets beside the last or on a line of its
 * own. Returns the spans.
 */
export function fillReadoutParts(readout, texts) {
  const parts = texts.map((text) => {
    const part = document.createElement("span");
    part.className = "readout-part";
    part.textContent = text;
    return part;
  });
  readout.replaceChildren(...parts);
  return parts;
}

/** Shows on a "Pick on map" button whether the next click on the map is for it. */
export function showPickButton(button, isPicking) {
  button.classList.toggle("is-active", isPicking);
  button.setAttribute("aria-pressed", String(isPicking));
  button.textContent = isPicking ? "Click the map…" : "Pick on map";
}

/** A legend entry (.legend li): `icon`, a node, then `label`. */
export function legendItem(icon, label) {
  const item = document.createElement("li");
  const text = document.createElement("span");
  text.textContent = label;
  item.append(icon, text);
  return item;
}

/** A legend swatch filled with `background`, any CSS background. */
export function legendSwatch(background) {
  const swatch = document.createElement("span");
  swatch.className = "legend-swatch";
  swatch.style.background = background;
  return swatch;
}

/** Replaces the contents of a <dl> with [term, value] rows; a value is text or a node. */
export function fillDefinitionList(list, rows) {
  list.replaceChildren(
    ...rows.flatMap(([term, value]) => {
      const dt = document.createElement("dt");
      dt.textContent = term;
      const dd = document.createElement("dd");
      dd.append(value);
      return [dt, dd];
    }),
  );
}

/**
 * Replaces a table body with rows of [label, ...cells]: the label becomes
 * the row's header, each cell text or a node. A row with fewer cells than
 * `columns` (not counting the label) stretches its last cell over the rest.
 */
export function fillTableRows(body, rows, columns) {
  body.replaceChildren(
    ...rows.map(([label, ...cells]) => {
      const row = document.createElement("tr");
      const header = document.createElement("th");
      header.scope = "row";
      header.textContent = label;
      row.append(header);
      cells.forEach((content, index) => {
        const cell = document.createElement("td");
        cell.append(content);
        if (index === cells.length - 1) {
          cell.colSpan = columns - index;
        }
        row.append(cell);
      });
      return row;
    }),
  );
}
