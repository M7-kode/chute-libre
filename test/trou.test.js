import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../src/kerr.js';

const close = (x, y, tol, msg) => assert.ok(Math.abs(x - y) <= tol, `${msg ?? ''} ${x} contre ${y}`);
const look = (pos, a, target = [0, 0, 0]) => { // repère d'une caméra immobile qui vise le centre
  const f = target.map((v, i) => v - pos[i]), m = Math.hypot(...f), F = f.map((v) => v / m), up = [0, 0, 1];
  const R = [F[1] * up[2] - F[2] * up[1], F[2] * up[0] - F[0] * up[2], F[0] * up[1] - F[1] * up[0]], rn = Math.hypot(...R), Rn = R.map((v) => v / rn);
  const U = [Rn[1] * F[2] - Rn[2] * F[1], Rn[2] * F[0] - Rn[0] * F[2], Rn[0] * F[1] - Rn[1] * F[0]];
  return K.frame(pos, K.hover(pos, a), [F, Rn, U], a);
};
const swap = (e) => [e[0], e[2], e[3], e[1]]; // droite, haut, avant

test('les équations du mouvement sont bien la dérivée de H', () => {
  const H = (s, a) => { const F = K.field(s[1], s[2], s[3], a), P = F.l[1] * s[5] + F.l[2] * s[6] + F.l[3] * s[7] - s[4]; return 0.5 * (-(s[4] ** 2) + s[5] ** 2 + s[6] ** 2 + s[7] ** 2) - 0.5 * F.f * P * P; };
  for (let k = 0; k < 200; k++) {
    const a = Math.random() * 0.99, s = Float64Array.from([0, 3 + 4 * Math.random(), 2 * Math.random() - 1, 4 * Math.random() - 2, -1, ...[0, 0, 0].map(() => 2 * Math.random() - 1)]), d = new Float64Array(8);
    K.deriv(s, a, d);
    for (let i = 1; i < 4; i++) for (const [j, sg] of [[i + 4, 1], [i, -1]]) {
      const e = 1e-5, p = Float64Array.from(s), m = Float64Array.from(s); p[j] += e; m[j] -= e;
      close(sg === 1 ? d[i] : d[i + 4], (sg * (H(p, a) - H(m, a))) / (2 * e), 1e-7);
    }
  }
});

test('énergie, moment cinétique, Carter et H se conservent le long des rayons', () => {
  let worst = 0;
  for (let k = 0; k < 60; k++) {
    const a = 0.94, pos = [18 * Math.sin(1.2), 0, 18 * Math.cos(1.2)], e = swap(look(pos, a)), n = [0.8 * (Math.random() - 0.5), 0.8 * (Math.random() - 0.5), 1], m = Math.hypot(...n);
    const F = K.field(...pos, a), v = [0, 1, 2, 3].map((i) => -e[0][i] + (n[0] * e[1][i] + n[1] * e[2][i] + n[2] * e[3][i]) / m), c0 = K.constants([0, ...pos, ...K.lower(F, v)], a);
    const t = K.trace(pos, e, n.map((q) => q / m), a, { eta: 0.03 }); if (t.hit) continue;
    const c = K.constants(t.s, a); worst = Math.max(worst, Math.abs(c.H), Math.abs(c.L - c0.L), Math.abs(c.Q - c0.Q) / (1 + Math.abs(c0.Q)));
  }
  assert.ok(worst < 1e-4, `pire écart ${worst}`);
});

test("l'ombre calculée suit la courbe exacte de Bardeen", () => {
  for (const [a, inc] of [[0, 1.2], [0.5, Math.PI / 2], [0.94, 1.2], [0.998, Math.PI / 2]]) {
    const R = 2000, pos = [R * Math.sin(inc), 0, R * Math.cos(inc)], e = swap(look(pos, a)), edge = K.shadowEdge(a, inc);
    const lx = edge.map((p) => p[0]), cx = (Math.min(...lx) + Math.max(...lx)) / 2;
    for (const t of [0.3, 1.1, 2, 2.9, 4]) {
      const u = [Math.cos(t), Math.sin(t)]; let lo = 1, hi = 9;
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2, n = [(cx + m * u[0]) / R, (m * u[1]) / R, 1], q = Math.hypot(...n); if (K.trace(pos, e, n.map((v) => v / q), a, { eta: 0.04, far: 2100 }).hit) lo = m; else hi = m; }
      // rayon théorique dans la même direction, par interpolation angulaire
      let best = null; for (let i = 0; i < edge.length; i++) { const p = edge[i], q = edge[(i + 1) % edge.length], A = Math.atan2(p[1], p[0] - cx), B = Math.atan2(q[1], q[0] - cx); let da = B - A, dt = t - A; da -= 2 * Math.PI * Math.round(da / (2 * Math.PI)); dt -= 2 * Math.PI * Math.round(dt / (2 * Math.PI)); if (da && dt / da >= 0 && dt / da <= 1) best = Math.hypot(p[0] - cx, p[1]) * (1 - dt / da) + Math.hypot(q[0] - cx, q[1]) * (dt / da); }
      close(lo, best, 0.012 * best, `a=${a}, direction ${t} :`);
    }
  }
});

test('une masse sur orbite circulaire tourne à la vitesse de Kepler relativiste', () => {
  for (const a of [0, 0.7]) { const r = 9, { om, ut } = K.orbit(r, a), rho = Math.sqrt(r * r + a * a), pos = [rho, 0, 0], F = K.field(...pos, a), u = [ut, 0, ut * om * rho, 0];
    close(K.dot(F, u, u), -1, 1e-9, 'norme'); const s = Float64Array.from([0, ...pos, ...K.lower(F, u)]); while (s[0] < (2 * Math.PI) / om - 0.02) K.step(s, a, 0.02);
    close(K.radius(s[1], s[2], s[3], a), r, 1e-4, 'rayon'); close(Math.atan2(s[2], s[1]), 0, 0.01, 'angle'); }
});
test('dernière orbite stable : valeurs connues', () => { close(K.isco(0), 6, 1e-9); close(K.isco(0.998), 1.237, 1e-3); });
test('tomber : on traverse l’horizon en un temps propre fini', () => {
  const pos = [10, 0, 0], F = K.field(...pos, 0), s = Float64Array.from([0, ...pos, ...K.lower(F, K.hover(pos, 0))]); let tau = 0;
  while (K.radius(s[1], s[2], s[3], 0) > 2) { K.step(s, 0, 0.002); tau += 0.002; }
  const x = Math.acos(2 * 2 / 10 - 1), exact = Math.sqrt(125) * (x + Math.sin(x)); // cycloïde, départ au repos en r = 10
  close(tau, exact, 0.01);
});
