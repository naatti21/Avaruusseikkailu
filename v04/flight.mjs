// Avaruusseikkailu 0.4: how the ship turns and lands. Pure maths (no DOM, no three.js), nothing is allocated per frame.
// A ship `o` has a position x, y, z, an orientation quaternion q, and the axes f (nose), u (roof), r (right wing)
// plus yaw and pitch, which axes() derives from q. The nose is free to go all the way round: loops are possible.
export const newAxes = () => ({q: [0, 0, 0, 1], f: [0, 0, -1], u: [0, 1, 0], r: [1, 0, 0]});

export function axes(o) {
  const q = o.q, n = 1 / Math.hypot(q[0], q[1], q[2], q[3]); for (let i = 0; i < 4; i++) q[i] *= n;
  const x = q[0], y = q[1], z = q[2], w = q[3], f = o.f, u = o.u, r = o.r;
  r[0] = 1 - 2 * (y * y + z * z); r[1] = 2 * (x * y + w * z); r[2] = 2 * (x * z - w * y);
  u[0] = 2 * (x * y - w * z); u[1] = 1 - 2 * (x * x + z * z); u[2] = 2 * (y * z + w * x);
  f[0] = -2 * (x * z + w * y); f[1] = -2 * (y * z - w * x); f[2] = -(1 - 2 * (x * x + y * y));
  o.pitch = Math.asin(Math.max(-1, Math.min(1, f[1]))); if (Math.abs(f[1]) < .995) o.yaw = Math.atan2(-f[0], -f[2]);
}
export function orient(o, yaw, pitch) {
  const a = Math.sin(yaw / 2), b = Math.cos(yaw / 2), c = Math.sin(pitch / 2), d = Math.cos(pitch / 2);
  o.q[0] = b * c; o.q[1] = a * d; o.q[2] = -a * c; o.q[3] = b * d; axes(o); o.yaw = yaw; o.pitch = pitch;
}
// Turn about the ship's own axis: 0 = right wing (pitch), 1 = roof (yaw), 2 = tail (roll).
export function turn(o, axis, ang) {
  const q = o.q, s = Math.sin(ang / 2), c = Math.cos(ang / 2), x = q[0], y = q[1], z = q[2], w = q[3];
  if (axis === 0) { q[0] = x * c + w * s; q[1] = y * c + z * s; q[2] = z * c - y * s; q[3] = w * c - x * s; }
  else if (axis === 1) { q[0] = x * c - z * s; q[1] = y * c + w * s; q[2] = z * c + x * s; q[3] = w * c - y * s; }
  else { q[0] = x * c + y * s; q[1] = y * c - x * s; q[2] = z * c + w * s; q[3] = w * c - z * s; }
}
// Stick input: right -1..1 turns, up -1..1 lifts the nose. Letting go of the stick rolls the ship upright again,
// also out of the top of a loop; near the vertical there is no horizon to level to.
export function steer(o, right, up, dt, power = 1) {
  turn(o, 0, up * 1.25 * power * dt); turn(o, 1, -right * 1.15 * power * dt); axes(o);
  const roll = Math.atan2(o.r[1], o.u[1]), flat = 1 - o.f[1] * o.f[1], pull = Math.abs(up);
  const rate = Math.abs(roll) > 1.2 ? (pull > .25 ? 0 : 2.6) : 2.4 * (1 - .6 * Math.min(1, pull));
  turn(o, 2, -Math.sign(roll) * Math.min(Math.abs(roll), rate * flat * dt * Math.min(1, .25 + Math.abs(roll)))); axes(o);
}
const wrap = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
// Ease to a heading and nose angle at no more than `rate` rad/s, wings level.
export function face(o, yaw, pitch, rate, dt) {
  const e = wrap(yaw - o.yaw), m = rate * dt, k = Math.min(1, dt * 3), roll = Math.atan2(o.r[1], o.u[1]);
  orient(o, o.yaw + Math.max(-m, Math.min(m, e * k)), o.pitch + Math.max(-m, Math.min(m, (pitch - o.pitch) * k)));
  const left = roll - Math.sign(roll) * Math.min(Math.abs(roll), 2.4 * dt); if (Math.abs(left) > 1e-3) { turn(o, 2, left); const y = o.yaw, p = o.pitch; axes(o); o.yaw = y; o.pitch = p; }
  return Math.abs(e);
}
// Loop counter: how far the nose has gone round without a break. Returns true once per full loop.
export function loopStep(o, up, dt) {
  o.loop = up > .3 ? (o.loop || 0) + up * 1.25 * dt : 0; if (o.u[1] < -.5) o.over = true; if (!o.loop) o.over = false;
  if (o.loop > 5.6 && o.over && o.u[1] > .6) { o.loop = 0; o.over = false; return true; } return false;
}

// Automatic landing. a = {x, z, floor, yaw, vx, vy, vz}: target, ship height when standing, final heading (null = keep), velocity.
// The approach brakes at a steady rate, holds clear of the ground, and ends in a slow vertical descent. True when standing.
export function landStep(o, a, ground, dt) {
  const dx = a.x - o.x, dz = a.z - o.z, d = Math.hypot(dx, dz), ux = d > .01 ? dx / d : 0, uz = d > .01 ? dz / d : 0;
  const err = d > 60 ? Math.abs(wrap(Math.atan2(-dx, -dz) - o.yaw)) : 0;
  // Far out the ship flies where it points, turning as it slows; close in the thrusters carry it straight to the spot.
  let sp = Math.min(620, Math.sqrt(2 * 45 * Math.max(0, d - 2)) + Math.min(2, d)); if (d > 60) sp *= Math.max(.12, Math.cos(Math.min(1.5, err)));
  const w = Math.min(1, Math.max(0, (d - 250) / 400)), hx = ux * (1 - w) + -Math.sin(o.yaw) * w, hz = uz * (1 - w) + -Math.cos(o.yaw) * w, k = Math.min(1, dt * 2.6);
  a.vx += (hx * sp - a.vx) * k; a.vz += (hz * sp - a.vz) * k; if (d < 6) { a.vx = dx * 1.6; a.vz = dz * 1.6; }
  o.x += a.vx * dt; o.z += a.vz * dt;
  const here = ground(o.x, o.z), v = Math.hypot(a.vx, a.vz), look = d > 80 ? Math.min(v * 1.6, d) : 0, there = look ? Math.max(ground(o.x + a.vx / (v || 1) * look, o.z + a.vz / (v || 1) * look), ground(o.x + a.vx / (v || 1) * look * .5, o.z + a.vz / (v || 1) * look * .5)) : here;
  const low = d < 5, h = o.y - here - a.floor, want = low ? 0 : Math.max(here, there) - here + Math.min(420, 16 + d * .16) - a.floor;
  // Down gently: the closer to the ground, the slower.
  let vy = (want - h) * (low ? .75 : 1.3); vy = Math.max(-Math.min(340, 4 + Math.max(0, h) * .55), Math.min(160, vy)); if (low) vy = Math.min(vy, -1.1);
  a.vy += Math.max(-120 * dt, Math.min(120 * dt, (vy - a.vy) * Math.min(1, dt * 3.5))); o.y = Math.max(here + a.floor, o.y + a.vy * dt);
  o.speed = Math.hypot(a.vx, a.vy, a.vz);
  const e = face(o, d > 60 ? Math.atan2(-dx, -dz) : a.yaw == null ? o.yaw : a.yaw, d > 60 ? Math.max(-.35, Math.min(.12, a.vy / Math.max(60, v))) : .03, 1.5, dt);
  return low && o.y - here - a.floor < .03 && d < 1 && e < .05;
}
// Throttle closed near the ground: the ship levels, stops and sinks to land where it is. True when standing.
export function sinkStep(o, floor, ground, dt) {
  const h = o.y - ground(o.x, o.z) - floor, v = Math.min(95, 1.6 + Math.max(0, h) * .42); o.sink = (o.sink || 0) + (v - (o.sink || 0)) * Math.min(1, dt * 2); o.y -= Math.min(Math.max(0, h), o.sink * dt);
  return h < .05 && o.speed < 25;
}
// Take-off: straight up on the lift jets until everything built nearby is below, then the engines take over. True at the top.
export function riseStep(o, top, turnIn, dt) {
  const left = top - o.y; o.lift = Math.min((o.lift || 0) + 42 * dt, 80, 14 + Math.max(0, left) * 1.6); o.y += o.lift * dt; o.speed = o.lift; orient(o, o.yaw - turnIn * .9 * dt, o.pitch + (.14 - o.pitch) * Math.min(1, dt * 2));
  if (o.y < top) return false; o.lift = 0; return true;
}
