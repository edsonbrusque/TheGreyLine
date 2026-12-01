/**
 * Map symbols for the Sun, the Moon and home. Sizes are in CSS pixels; the
 * same functions draw the legend icons.
 */

const SUN_RADIUS = 6;
const SUN_RAY_COUNT = 8;
const SUN_RAY_INNER = SUN_RADIUS + 2;
const SUN_RAY_OUTER = SUN_RAY_INNER + 4;
const MOON_RADIUS = 6;
const HOME_RADIUS = 5.5;
const HOME_DOT_RADIUS = 1.8;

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
  // A white halo keeps the ring visible on both the light day side and dark night side.
  ctx.beginPath();
  ctx.arc(x, y, HOME_RADIUS, 0, 2 * Math.PI);
  ctx.strokeStyle = "#ffffff";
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
