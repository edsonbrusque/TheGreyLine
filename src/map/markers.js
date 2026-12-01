/**
 * Map symbols for the Sun, the Moon, home and the target, and the style of
 * the paths between home and the target. Sizes are in CSS pixels; the same
 * functions draw the legend icons.
 */

const SUN_RADIUS = 6;
const SUN_RAY_COUNT = 8;
const SUN_RAY_INNER = SUN_RADIUS + 2;
const SUN_RAY_OUTER = SUN_RAY_INNER + 4;
const MOON_RADIUS = 6;
const HOME_RADIUS = 5.5;
const HOME_DOT_RADIUS = 1.8;
// White halos keep symbols and paths visible on both the light day side and dark night side.
const HALO_COLOR = "#ffffff";
const TARGET_HALF_DIAGONAL = 6.5;
const TARGET_HALO_WIDTH = 3;
const PATH_COLOR = "#7c3aed";
const PATH_WIDTH = 2;
const PATH_HALO_WIDTH = 4.5;
const LONG_PATH_DASH = [8, 5];
const PATH_SAMPLE_HALF_LENGTH = 9;

export function drawSun(ctx, x, y) {
  ctx.save();
  ctx.strokeStyle = "#b45309";
  ctx.lineWidth = 1.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i < SUN_RAY_COUNT; i++) {
    const angle = (i * 2 * Math.PI) / SUN_RAY_COUNT;
    ctx.moveTo(x + SUN_RAY_INNER * Math.cos(angle), y + SUN_RAY_INNER * Math.sin(angle));
    ctx.lineTo(x + SUN_RAY_OUTER * Math.cos(angle), y + SUN_RAY_OUTER * Math.sin(angle));
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, SUN_RADIUS, 0, 2 * Math.PI);
  ctx.fillStyle = "#fbbf24";
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

export function drawMoon(ctx, x, y) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, MOON_RADIUS, 0, 2 * Math.PI);
  ctx.fillStyle = "#eef1f5";
  ctx.fill();
  ctx.strokeStyle = "#4b5563";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

export function drawHome(ctx, x, y) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, HOME_RADIUS, 0, 2 * Math.PI);
  ctx.strokeStyle = HALO_COLOR;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = "#dc2626";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, HOME_DOT_RADIUS, 0, 2 * Math.PI);
  ctx.fillStyle = "#dc2626";
  ctx.fill();
  ctx.restore();
}

export function drawTarget(ctx, x, y) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y - TARGET_HALF_DIAGONAL);
  ctx.lineTo(x + TARGET_HALF_DIAGONAL, y);
  ctx.lineTo(x, y + TARGET_HALF_DIAGONAL);
  ctx.lineTo(x - TARGET_HALF_DIAGONAL, y);
  ctx.closePath();
  ctx.lineJoin = "round";
  ctx.strokeStyle = HALO_COLOR;
  ctx.lineWidth = TARGET_HALO_WIDTH;
  ctx.stroke();
  ctx.fillStyle = PATH_COLOR;
  ctx.fill();
  ctx.restore();
}

/** Strokes the path already built in `ctx` as the short path (solid) or the long path (dashed). */
export function strokeGreatCirclePath(ctx, isLongPath) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.setLineDash(isLongPath ? LONG_PATH_DASH : []);
  ctx.strokeStyle = HALO_COLOR;
  ctx.lineWidth = PATH_HALO_WIDTH;
  ctx.stroke();
  ctx.strokeStyle = PATH_COLOR;
  ctx.lineWidth = PATH_WIDTH;
  ctx.stroke();
  ctx.restore();
}

export function drawShortPathSample(ctx, x, y) {
  drawPathSample(ctx, x, y, false);
}

export function drawLongPathSample(ctx, x, y) {
  drawPathSample(ctx, x, y, true);
}

function drawPathSample(ctx, x, y, isLongPath) {
  ctx.beginPath();
  ctx.moveTo(x - PATH_SAMPLE_HALF_LENGTH, y);
  ctx.lineTo(x + PATH_SAMPLE_HALF_LENGTH, y);
  strokeGreatCirclePath(ctx, isLongPath);
}
