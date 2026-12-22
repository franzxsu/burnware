// Checks the aiming with a pretend iPhone: a made-up north, a slow and noisy compass, and the switch past 45°.
// The compass rule it follows was measured on a real iPhone (AR-js-org/locar.js pull request 39).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Look, axes, facing, mul, quat, twist } from '../js/look.js';
import { RAD, DEG, azOf, elOf, turn, wrap } from '../js/geo.js';

/** The attitude of a phone whose camera looks at az, el and which is rolled by some degrees. */
function pose(az, el, roll = 0) {
  const v = facing(az, el, roll), x = v.right, y = v.up, z = v.ahead.map((a) => -a);
  // matrix (columns x, y, z) to w, x, y, z
  const m = [[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]], t = m[0][0] + m[1][1] + m[2][2];
  let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [s / 4, (m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s]; }
  else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) { const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2; q = [(m[2][1] - m[1][2]) / s, s / 4, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s]; }
  else if (m[1][1] > m[2][2]) { const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2; q = [(m[0][2] - m[2][0]) / s, (m[0][1] + m[1][0]) / s, s / 4, (m[1][2] + m[2][1]) / s]; }
  else { const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2; q = [(m[1][0] - m[0][1]) / s, (m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, s / 4]; }
  return q;
}
/** Back to the angles a browser reports (the rules in the W3C text, which WebKit follows). */
function angles(q) {
  const [x, y, z] = axes(q), m11 = x[0], m21 = x[1], m31 = x[2], m12 = y[0], m22 = y[1], m32 = y[2], m33 = z[2];
  let a, b, g;
  if (m33 > 0) { a = Math.atan2(-m12, m22); b = Math.asin(Math.max(-1, Math.min(1, m32))); g = Math.atan2(-m31, m33); }
  else { a = Math.atan2(m12, -m22); b = -Math.asin(Math.max(-1, Math.min(1, m32))); b += b >= 0 ? -Math.PI : Math.PI; g = Math.atan2(m31, -m33); }
  return { alpha: turn(a * DEG), beta: b * DEG, gamma: g * DEG };
}

class Phone {
  constructor({ start = 137, noise = 0, lag = 0, wrong = 0, seed = 1 } = {}) { Object.assign(this, { start, noise, lag, wrong, seed }); this.h = null; }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647 * 2 - 1; }
  /** What the phone reports in this pose. */
  read(az, el, roll, dt) {
    const real = pose(az, el, roll), z = axes(real)[2], back = -z[2] > Math.SQRT1_2;
    const heading = turn(-(back ? twist(mul(real, [0, 0, 1, 0])) : twist(real)) + this.wrong);
    // the real compass trails behind
    this.h = this.h == null || !this.lag || Math.abs(wrap(heading - this.h)) > 120 ? heading : turn(this.h + wrap(heading - this.h) * (1 - Math.exp(-dt / this.lag)));
    const s = this.start * RAD / 2, rel = mul([Math.cos(s), 0, 0, Math.sin(s)], real);
    return { ...angles(rel), webkitCompassHeading: turn(this.h + this.rnd() * this.noise), webkitCompassAccuracy: 10 };
  }
}
/** Plays a movement (seconds -> az, el, roll) and gives the worst miss after a warm-up. */
function play(phone, path, seconds, { from = 2, look = new Look() } = {}) {
  let worst = 0, sum = 0, n = 0;
  for (let i = 0; i <= seconds * 60; i++) {
    const s = i / 60, [az, el, roll = 0] = path(s); look.feed(phone.read(az, el, roll, 1 / 60), 1000 + s * 1000);
    const v = look.view(1000 + s * 1000); if (!v || s < from) continue;
    const want = facing(az, el, roll), miss = Math.acos(Math.min(1, v.ahead[0] * want.ahead[0] + v.ahead[1] * want.ahead[1] + v.ahead[2] * want.ahead[2])) * DEG;
    worst = Math.max(worst, miss); sum += miss; n++;
  }
  return { worst, mean: sum / n, look };
}

test('the three angles and the axes agree with the W3C rules', () => {
  for (const [az, el, roll] of [[0, 0, 0], [90, 10, 0], [200, -40, 12], [315, 70, -30], [45, 89, 5], [10, -80, 100]]) {
    const q = pose(az, el, roll), a = angles(q), [, , z] = axes(quat(a.alpha, a.beta, a.gamma)), f = z.map((v) => -v);
    assert.ok(Math.abs(wrap(azOf(f) - az)) < 1e-6 || Math.abs(el) > 89.9, `az ${azOf(f)} for ${az}`);
    assert.ok(Math.abs(elOf(f) - el) < 1e-6, `el ${elOf(f)} for ${el}`);
  }
});
test('a phone read like a book, then lifted to the sky, keeps pointing the right way', () => {
  const r = play(new Phone(), (s) => [210, -45 + Math.min(1, Math.max(0, (s - 2) / 1.5)) * 105, 0], 12);
  assert.ok(r.worst < 1, `worst ${r.worst}`); assert.ok(r.look.sure);
});
test('any start, any side, any roll', () => {
  let bad = 0;
  for (const start of [0, 91, 179, 270.5]) for (const az of [0, 77, 181, 299]) for (const roll of [-60, -20, 0, 15, 88]) {
    const r = play(new Phone({ start }), (s) => [az + s * 3, -30 + Math.min(1, s / 4) * 95, roll], 8);
    if (r.worst > 0.8) bad++;
  }
  assert.equal(bad, 0);
});
test('noise and lag stay small', () => {
  const r = play(new Phone({ noise: 6, lag: 0.4, seed: 7 }), (s) => [120 + 50 * Math.sin(s / 2), 10 + 35 * Math.sin(s / 3), 8 * Math.sin(s)], 40, { from: 8 });
  assert.ok(r.mean < 2, `mean ${r.mean}`); assert.ok(r.worst < 6, `worst ${r.worst}`);
});
test('starting with the phone already up in the air works, and gets better once it comes down', () => {
  const r = play(new Phone({ start: 222 }), (s) => [300, 70 - Math.max(0, Math.min(1, (s - 4) / 2)) * 60, 0], 10, { from: 0.2 });
  assert.ok(r.worst < 1, `worst ${r.worst}`); assert.ok(r.look.sure);
});
test('a wrong compass is fixed by lining up once, and stays fixed', () => {
  const phone = new Phone({ wrong: 18 }), look = new Look();
  play(phone, () => [80, 20, 0], 5, { look });
  let v = look.view(6000); assert.ok(Math.abs(wrap(azOf(v.ahead) - 80) - 18) < 0.5, `was ${azOf(v.ahead)}`);
  look.aim(v, 80, 24); // the moon really is at 80, 24
  let worst = 0;
  for (let i = 0; i < 60 * 60; i++) {
    const s = i / 60, az = 80 + 60 * Math.sin(s / 5), el = 20 + 40 * Math.sin(s / 7); look.feed(phone.read(az, el, 0, 1 / 60), 6100 + s * 1000); v = look.view(6100 + s * 1000);
    if (s > 0.5) worst = Math.max(worst, Math.abs(wrap(azOf(v.ahead) - az)) * Math.cos(el * RAD));
  }
  assert.ok(worst < 1, `worst ${worst}`); assert.ok(Math.abs(look.trimUp - 4) < 0.01);
});
test('between steel buildings: lined up once, it stays right in every direction', () => {
  // wrong by up to 35 degrees, and differently wherever you turn
  class Bent extends Phone { read(az, el, roll, dt) { this.wrong = 10 + 25 * Math.sin((az - 40) * RAD); return super.read(az, el, roll, dt); } }
  const phone = new Bent({ noise: 3, lag: 0.2 }), look = new Look(); play(phone, () => [190, 30], 6, { look }); look.aim(look.view(7000), 190, 30);
  let worst = 0; for (let i = 0; i < 60 * 180; i++) { const s = i / 60, az = 190 + 170 * Math.sin(s / 25), el = 25 + 20 * Math.sin(s / 9); look.feed(phone.read(az, el, 0, 1 / 60), 7100 + s * 1000); const v = look.view(7100 + s * 1000); if (s > 0.5) worst = Math.max(worst, Math.abs(wrap(azOf(v.ahead) - az))); }
  assert.ok(worst < 1.6, `worst ${worst} after three minutes`); assert.equal(look.lost, false);
  look.restart(); look.feed(phone.read(200, 20, 0, 1 / 60), 300e3); assert.equal(look.lost, true, 'says so after a break'); assert.equal(look.held, false);
});
test('true north, not magnetic north', () => {
  const look = new Look(); look.decl = -7.9; // Tokyo
  play(new Phone(), () => [100, 0, 0], 4, { look, from: 9 });
  assert.ok(Math.abs(wrap(azOf(look.view(5000).ahead) - (100 - 7.9))) < 0.2);
});
test('coming back after a pause starts over with the new made-up north', () => {
  const look = new Look(); play(new Phone({ start: 10 }), () => [40, 0, 0], 4, { look });
  const later = new Phone({ start: 200 });
  for (let i = 0; i < 120; i++) look.feed(later.read(40, 0, 0, 1 / 60), 60000 + i * 16.7);
  assert.ok(Math.abs(wrap(azOf(look.view(62000).ahead) - 40)) < 0.5);
});
test('an uncalibrated compass is not believed', () => {
  const look = new Look(); look.feed({ alpha: 10, beta: 40, gamma: 0, webkitCompassHeading: 0, webkitCompassAccuracy: -1 }, 1000);
  assert.equal(look.view(1000), null); assert.equal(look.acc, -1);
});
test('no compass at all: it still follows the phone, and lining up once is enough', () => {
  const phone = new Phone({ start: 77 }), look = new Look(), at = (s, az, el, acc) => { look.feed({ ...phone.read(az, el, 0, 1 / 60), webkitCompassAccuracy: acc }, 1000 + s * 1000); return look.view(1000 + s * 1000); };
  let v; for (let i = 0; i < 180; i++) v = at(i / 60, 120, 10, -1);
  assert.ok(v, 'follows'); look.aim(v, 120, 10);
  for (let i = 180; i < 300; i++) v = at(i / 60, 120 + (i - 180) / 2, 10, -1);
  assert.ok(Math.abs(wrap(azOf(v.ahead) - 179.5)) < 1.5, `${azOf(v.ahead)}`);
  // the compass wakes up later and is 40 degrees wrong: the person's own correction wins
  phone.wrong = 40; for (let i = 300; i < 900; i++) v = at(i / 60, 180, 10, 10);
  assert.ok(Math.abs(wrap(azOf(v.ahead) - 180)) < 1.5, `${azOf(v.ahead)}`);
});
test('coming back with a new made-up north right away', () => {
  const look = new Look(); play(new Phone({ start: 10 }), () => [40, 0, 0], 4, { look }); look.restart();
  const later = new Phone({ start: 200 }); let v; for (let i = 0; i < 60; i++) { look.feed(later.read(40, 0, 0, 1 / 60), 5500 + i * 16.7); v = look.view(5500 + i * 16.7); assert.ok(!v || Math.abs(wrap(azOf(v.ahead) - 40)) < 0.6, `${i} ${v && azOf(v.ahead)}`); }
});
test('Android: absolute readings are used, unknown ones are ignored', () => {
  const look = new Look(), a = angles(pose(33, 15, 0));
  look.feed({ ...a, absolute: false }, 1000); assert.equal(look.view(1000), null);
  look.feed({ ...a, absolute: true }, 1016); assert.ok(Math.abs(wrap(azOf(look.view(1016).ahead) - 33)) < 1e-6);
});
test('sideways screens keep up as up', () => {
  // held sideways with the right edge up: the browser says 90
  const look = new Look(), a = angles(pose(150, 12, -90)); look.feed({ ...a, absolute: true }, 1000);
  const v = look.view(1000, 90); assert.ok(v.up[2] > 0.97, `up ${v.up}`); assert.ok(Math.abs(wrap(azOf(v.ahead) - 150)) < 1e-6);
});
