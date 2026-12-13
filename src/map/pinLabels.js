/**
 * Where the pins' labels go on a map, so that none covers another, a pin's
 * dot, or home or the target: right of its dot, or left of it, or left out.
 * Plain geometry in canvas pixels, with nothing drawn here.
 */

/**
 * The side of its dot each label goes on: "right", "left", or null for a
 * label left out, in the order of `labels`. Each label is { x, y, width,
 * isSelected }: its dot's place, its text's width, and whether its pin is
 * selected. `markers` are the other things not to cover, as { x, y, reach }
 * (how far each reaches from its point). `sizes` is { offset, height,
 * dotReach, mapWidth }: the gap from a dot's centre to its label, a label's
 * height, how far a dot reaches, and the map's width, which a label stays
 * inside.
 *
 * The selected pin's label is placed first and always shows; the others
 * follow in order, each taking the first side where it covers nothing
 * placed before it.
 */
export function placePinLabels(labels, markers, sizes) {
  const dots = labels.map(({ x, y }) => squareAround(x, y, sizes.dotReach));
  const taken = markers.map(({ x, y, reach }) => squareAround(x, y, reach));
  const sides = labels.map(() => null);
  const order = labels.map((_, index) => index).sort((a, b) => labels[b].isSelected - labels[a].isSelected);
  for (const index of order) {
    const label = labels[index];
    const others = [...taken, ...dots.filter((_, dotIndex) => dotIndex !== index)];
    const fits = (side) => {
      const box = labelBox(label, side, sizes);
      return isInside(box, sizes.mapWidth) && !others.some((other) => overlap(box, other));
    };
    let side = ["right", "left"].find(fits) ?? null;
    if (!side && label.isSelected) {
      side = isInside(labelBox(label, "right", sizes), sizes.mapWidth) ? "right" : "left";
    }
    if (side) {
      sides[index] = side;
      taken.push(labelBox(label, side, sizes));
    }
  }
  return sides;
}

// The box a label takes on one side of its dot: { left, right, top, bottom }.
function labelBox({ x, y, width }, side, { offset, height }) {
  const near = side === "right" ? x + offset : x - offset - width;
  return { left: near, right: near + width, top: y - height / 2, bottom: y + height / 2 };
}

function squareAround(x, y, reach) {
  return { left: x - reach, right: x + reach, top: y - reach, bottom: y + reach };
}

function isInside(box, mapWidth) {
  return box.left >= 0 && box.right <= mapWidth;
}

function overlap(a, b) {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}
