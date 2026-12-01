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
