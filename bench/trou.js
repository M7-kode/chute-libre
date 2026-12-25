// Précision du trou noir : bord de l'ombre calculé rayon par rayon, comparé à la courbe exacte de Bardeen.
//   node bench/trou.js [directions=96]
import * as K from '../src/kerr.js';
import { writeFileSync, mkdirSync } from 'node:fs';
const N = +(process.argv[2] ?? 96), SPINS = [0, 0.5, 0.9, 0.998], ETAS = [0.3, 0.2, 0.14, 0.1, 0.05], R0 = 2000, INC = (75 * Math.PI) / 180, out = [];
const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
for (const eta of ETAS) {
  let sum = 0, worst = 0, n = 0; const t0 = performance.now();
  for (const a of SPINS) {
    const pos = [R0 * Math.sin(INC), 0, R0 * Math.cos(INC)], F = pos.map((v) => -v / R0), R = [0, 1, 0], U = [-Math.cos(INC), 0, Math.sin(INC)], e = K.frame(pos, K.hover(pos, a), [F, R, U], a), cam = [e[0], e[2], e[3], e[1]];
    const poly = K.shadowEdge(a, INC, 4000), cx = (Math.min(...poly.map((p) => p[0])) + Math.max(...poly.map((p) => p[0]))) / 2;
    const cap = (x, y) => K.trace(pos, cam, [x, y, Math.sqrt(1 - x * x - y * y)], a, { eta, far: R0 * 1.5, max: 20000 }).hit;
    const cross = (test, u, v) => { let lo = 0, hi = 12; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; test(cx + m * u, m * v) ? (lo = m) : (hi = m); } return lo; };
    for (let i = 0; i < N; i++) { const t = (2 * Math.PI * (i + 0.5)) / N, u = Math.cos(t), v = Math.sin(t), exact = cross((x, y) => inside(poly, x, y), u, v), got = cross((x, y) => cap(x / R0, y / R0), u, v), err = Math.abs(got / exact - 1); sum += err; n++; if (err > worst) worst = err; }
  }
  const row = { eta, mean: sum / n, worst, s: (performance.now() - t0) / 1000 }; out.push(row); console.log(`pas ${eta} : écart moyen ${(row.mean * 100).toFixed(3)} %, pire ${(row.worst * 100).toFixed(3)} %`);
}
mkdirSync(new URL('./resultats/', import.meta.url), { recursive: true }); writeFileSync(new URL('./resultats/trou.json', import.meta.url), JSON.stringify(out, null, 1));
