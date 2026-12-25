// Banc d'essai : 16 lois connues, cinq recherches indépendantes chacune, avec et sans bruit.
// Une loi est « retrouvée » si la formule choisie reste juste hors du domaine des mesures (extrapolation).
// Usage : node bench/loi.js [secondes] [recherches] [bruit]
import { Search, evaluate, text, rng } from '../src/loi.js';
const SEC = +(process.argv[2] ?? 6), RUNS = +(process.argv[3] ?? 5), NOISE = +(process.argv[4] ?? 0);
const L = (name, vars, dom, f, ops) => ({ name, vars, dom, f, ops });
const LAWS = [
  L('Chute des corps', ['t'], [[0.2, 3]], (t) => 4.905 * t * t),
  L('Kepler', ['d'], [[0.4, 30]], (d) => d ** 1.5),
  L('Pendule', ['l'], [[0.1, 3]], (l) => 2 * Math.PI * Math.sqrt(l / 9.81)),
  L('Énergie cinétique', ['m', 'v'], [[1, 5], [1, 10]], (m, v) => 0.5 * m * v * v),
  L('Gravitation', ['m', 'M', 'r'], [[1, 5], [1, 5], [1, 5]], (m, M, r) => (6.674 * m * M) / (r * r)),
  L('Gaz parfait', ['n', 'T', 'V'], [[1, 4], [250, 400], [5, 40]], (n, T, V) => (8.314 * n * T) / V),
  L('Résistances en parallèle', ['p', 'q'], [[1, 9], [1, 9]], (p, q) => (p * q) / (p + q)),
  L('Dilatation du temps', ['v'], [[0.05, 0.9]], (v) => 1 / Math.sqrt(1 - v * v)),
  L('Doppler relativiste', ['v'], [[-0.8, 0.8]], (v) => Math.sqrt((1 + v) / (1 - v))),
  L('Horloge près d’un trou noir', ['r'], [[2.2, 40]], (r) => Math.sqrt(1 - 2 / r)),
  L('Orbite autour d’un trou noir', ['r', 'a'], [[7, 25], [0, 0.95]], (r, a) => 2 * Math.PI * (r ** 1.5 + a)),
  L('Rydberg (Balmer)', ['n'], [[3, 12]], (n) => 0.01097 * (0.25 - 1 / (n * n))),
  L('Décroissance radioactive', ['t'], [[0, 6]], (t) => 3 * Math.exp(-0.7 * t), ['+', '-', '*', '/', 'exp']),
  L('Onde amortie', ['t'], [[0, 8]], (t) => Math.exp(-0.3 * t) * Math.cos(2 * t), ['+', '-', '*', '/', 'exp', 'cos']),
  L('Addition des vitesses', ['u', 'v'], [[0.1, 0.8], [0.1, 0.8]], (u, v) => (u + v) / (1 + u * v)),
  L('Corps noir (Planck)', ['x'], [[0.3, 9]], (x) => x ** 3 / (Math.exp(x) - 1), ['+', '-', '*', '/', '^', 'exp']),
];
const only = process.argv[5]?.split(",").map(Number), out = [];
for (const [li, law] of LAWS.entries()) {
  if (only && !only.includes(li)) continue;
  let ok = 0; const times = [], found = [];
  for (let run = 0; run < RUNS; run++) {
    const r = rng(1000 * li + run + 7), N = 40, k = law.vars.length;
    const pts = Array.from({ length: N }, (_, i) => law.dom.map(([a, b]) => (k === 1 ? a + ((b - a) * i) / (N - 1) : a + (b - a) * r.u())));
    const X = law.vars.map((_, j) => pts.map((p) => p[j])), clean = pts.map((p) => law.f(...p)), y = clean.map((v) => v * (1 + NOISE * r.g()));
    const S = new Search(X, y, { seed: 31 * li + run, ops: law.ops ?? ['+', '-', '*', '/', '^', 'sqrt'], relative: NOISE > 0 ? true : null });
    // Points neufs, un peu plus loin que les mesures.
    const T = Array.from({ length: 60 }, () => law.dom.map(([a, b]) => { const w = b - a, hi = b < 1 ? Math.min(0.96, b + 0.3 * w) : b + 0.3 * w; return a + (hi - a) * r.u(); })), TX = law.vars.map((_, j) => T.map((p) => p[j])), ty = T.map((p) => law.f(...p)), sc = Math.max(...ty.map(Math.abs));
    const good = (m) => { const p = evaluate(m.n, TX, 60); return Math.sqrt(p.reduce((s, v, i) => s + (v - ty[i]) ** 2, 0) / 60) < (NOISE ? 2 * NOISE : 1e-3) * sc; };
    const t0 = performance.now(); let first = null, b = null;
    while (performance.now() - t0 < SEC * 1000) { S.run(250); b = S.best(Math.max(NOISE, 1e-6)); if (b && good(b)) { first ??= (performance.now() - t0) / 1000; if (!NOISE && b.err < 1e-7) break; } }
    if (good(b)) { ok++; times.push(first); } found.push(text(b.n, law.vars));
  }
  times.sort((a, b) => a - b); out.push({ law: law.name, ok, runs: RUNS, median: times.length ? +times[times.length >> 1].toFixed(2) : null, found });
  process.stderr.write(`${law.name} : ${ok}/${RUNS}  ${found[0]}\n`);
}
console.log(JSON.stringify({ seconds: SEC, noise: NOISE, laws: out }, null, 1));
