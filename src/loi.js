// Recherche de formules par évolution (régression symbolique).
// Des populations de formules mutent, se croisent, simplifient et ajustent leurs constantes.
// On garde la meilleure formule pour chaque niveau de complexité.

export const OPS = {
  '+': 2, '-': 2, '*': 2, '/': 2, '^': 2, sqrt: 1, exp: 1, log: 1, sin: 1, cos: 1, sq: 1,
};
// Un nœud : {op, a, b} | {c: nombre} | {v: indice de variable}
const C = (c) => ({ c }), V = (v) => ({ v });
const isC = (n) => n.c !== undefined, isV = (n) => n.v !== undefined;
export const copy = (n) => (isC(n) ? { c: n.c } : isV(n) ? { v: n.v } : n.b ? { op: n.op, a: copy(n.a), b: copy(n.b) } : { op: n.op, a: copy(n.a) });
export const size = (n) => (n.op ? 1 + size(n.a) + (n.b ? size(n.b) : 0) : 1);
const nodes = (n, out = []) => { out.push(n); if (n.op) { nodes(n.a, out); if (n.b) nodes(n.b, out); } return out; };
const consts = (n) => nodes(n).filter(isC);
/** On n'autorise que des puissances constantes : x^3/2 oui, 2^x non (exp est là pour ça). */
const sane = (n) => !n.op || (n.op === '^' ? isC(n.b) && Math.abs(n.b.c) <= 6 && !isC(n.a) && sane(n.a) : sane(n.a) && (!n.b || sane(n.b)));

export function rng(seed) {
  let s = seed | 0;
  const u = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { u, g: () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()), i: (n) => Math.floor(u() * n) };
}

const f2 = { '+': (x, y) => x + y, '-': (x, y) => x - y, '*': (x, y) => x * y, '/': (x, y) => x / y, '^': (x, y) => Math.pow(x, y) };
const f1 = { sqrt: Math.sqrt, exp: Math.exp, log: Math.log, sin: Math.sin, cos: Math.cos, sq: (x) => x * x };

/** Évalue la formule sur tous les points à la fois. X : une colonne par variable.
 *  Les colonnes de travail sont réutilisées d'un appel à l'autre : c'est ce qui rend la recherche rapide. */
let POOL = [], POOLN = 0;
function ev(n, X, N, d) {
  if (n.v !== undefined) return X[n.v];
  const out = (POOL[d] ??= new Float64Array(N));
  if (n.c !== undefined) return out.fill(n.c);
  const A = ev(n.a, X, N, d + 1), o = n.op;
  if (!n.b) {
    if (o === 'sqrt') for (let i = 0; i < N; i++) out[i] = Math.sqrt(A[i]); else if (o === 'sq') for (let i = 0; i < N; i++) out[i] = A[i] * A[i];
    else { const f = f1[o]; for (let i = 0; i < N; i++) out[i] = f(A[i]); } return out;
  }
  if (n.b.c !== undefined) {
    const c = n.b.c;
    if (o === '+') for (let i = 0; i < N; i++) out[i] = A[i] + c; else if (o === '-') for (let i = 0; i < N; i++) out[i] = A[i] - c;
    else if (o === '*') for (let i = 0; i < N; i++) out[i] = A[i] * c; else if (o === '/') for (let i = 0; i < N; i++) out[i] = A[i] / c;
    else if (c === 2) for (let i = 0; i < N; i++) out[i] = A[i] * A[i]; else if (c === -1) for (let i = 0; i < N; i++) out[i] = 1 / A[i]; else if (c === 0.5) for (let i = 0; i < N; i++) out[i] = Math.sqrt(A[i]);
    else for (let i = 0; i < N; i++) out[i] = Math.pow(A[i], c); return out;
  }
  const B = ev(n.b, X, N, A === out ? d + 1 : d + 12); // branche droite : autre jeu de colonnes
  if (o === '+') for (let i = 0; i < N; i++) out[i] = A[i] + B[i]; else if (o === '-') for (let i = 0; i < N; i++) out[i] = A[i] - B[i];
  else if (o === '*') for (let i = 0; i < N; i++) out[i] = A[i] * B[i]; else if (o === '/') for (let i = 0; i < N; i++) out[i] = A[i] / B[i];
  else for (let i = 0; i < N; i++) out[i] = Math.pow(A[i], B[i]); return out;
}
const raw = (n, X, N) => { if (N !== POOLN) { POOL = []; POOLN = N; } return ev(n, X, N, 0); };
export const evaluate = (n, X, N) => Float64Array.from(raw(n, X, N));

/** Simplifications sûres : calcul des constantes, éléments neutres, regroupement. */
export function simplify(n) {
  if (!n.op) return n;
  const a = simplify(n.a), b = n.b && simplify(n.b), o = n.op;
  if (isC(a) && (!b || isC(b))) { const v = b ? f2[o](a.c, b.c) : f1[o](a.c); return Number.isFinite(v) ? C(v) : b ? { op: o, a, b } : { op: o, a }; } // débordement : la formule sera écartée
  if (b) {
    if (isC(b)) {
      if ((o === '+' || o === '-') && b.c === 0) return a; if ((o === '*' || o === '/' || o === '^') && b.c === 1) return a; if (o === '*' && b.c === 0) return C(0);
      if (o === '-') return simplify({ op: '+', a, b: C(-b.c) }); if (o === '/' && b.c !== 0) return simplify({ op: '*', a, b: C(1 / b.c) });
      if ((o === '+' || o === '*') && a.op === o) { if (isC(a.b)) return simplify({ op: o, a: a.a, b: C(f2[o](a.b.c, b.c)) }); }
      if (o === '*' && a.op === '/' && isC(a.a)) return { op: '/', a: C(a.a.c * b.c), b: a.b };
      if (o === '*' && a.op === '+' && isC(a.b) && ((a.a.op === '/' && isC(a.a.a)) || (a.a.op === '*' && isC(a.a.b)))) return simplify({ op: '+', a: { op: '*', a: a.a, b: C(b.c) }, b: C(a.b.c * b.c) });
      if (o === '^' && a.op === '^' && isC(a.b) && (a.b.c % 2 !== 0 || Number.isInteger(b.c))) return simplify({ op: '^', a: a.a, b: C(a.b.c * b.c) }); // (u²)^½ vaut |u|, pas u
    }
    if (isC(a) && (o === '+' || o === '*')) return simplify({ op: o, a: b, b: a });
    const same = key(a) === key(b); if (same && o === '-') return C(0); if (same && o === '/') return C(1);
  } else if (o === 'exp' && a.op === 'log') return a.a; else if (o === 'log' && a.op === 'exp') return a.a;
  return b ? { op: o, a, b } : { op: o, a };
}
export const key = (n) => (isC(n) ? n.c.toPrecision(6) : isV(n) ? 'v' + n.v : n.b ? `(${key(n.a)}${n.op}${key(n.b)})` : `${n.op}(${key(n.a)})`);

export class Search {
  /** X : colonnes de mesures, y : ce qu'on veut expliquer. */
  constructor(X, y, { ops = ['+', '-', '*', '/', '^', 'sqrt'], seed = 1, maxSize = 13, islands = 6, pop = 48, relative = null } = {}) {
    this.X = X.map((c) => Float64Array.from(c)); this.y = Float64Array.from(y); this.N = y.length; this.r = rng(seed);
    this.un = ops.filter((o) => OPS[o] === 1); this.bi = ops.filter((o) => OPS[o] === 2); this.max = maxSize;
    const ab = [...this.y].map(Math.abs), lo = Math.min(...ab), hi = Math.max(...ab);
    // Mesures étalées sur plusieurs ordres de grandeur : on juge l'erreur relative.
    this.relative = relative ?? (lo > 0 && hi / lo > 15);
    const mean = this.y.reduce((s, v) => s + v, 0) / this.N, sd = Math.sqrt(this.y.reduce((s, v) => s + (v - mean) ** 2, 0) / this.N) || 1;
    this.w = this.y.map((v) => 1 / (this.relative ? Math.abs(v) : sd));
    this.scale = Math.max(...ab) || 1;
    this.hof = new Map(); this.evals = 0; this.gen = 0; this.freq = new Float64Array(maxSize + 2).fill(1);
    this.isl = Array.from({ length: islands }, () => Array.from({ length: pop }, () => this.make(this.tree(2))));
  }
  power() { return C([2, 0.5, -1, 1.5, 3, -0.5, -2][this.r.i(7)]); }
  leaf() { return this.r.u() < 0.62 ? V(this.r.i(this.X.length)) : C(this.r.u() < 0.5 ? 1 + this.r.i(4) : +(this.r.g() * 2).toFixed(3) || 1); }
  tree(d) {
    if (d <= 0 || this.r.u() < 0.25) return this.leaf();
    if (this.un.length && this.r.u() < 0.25) return { op: this.un[this.r.i(this.un.length)], a: this.tree(d - 1) };
    const o = this.bi[this.r.i(this.bi.length)]; return o === '^' ? { op: o, a: this.tree(d - 1), b: this.power() } : { op: o, a: this.tree(d - 1), b: this.tree(d - 1) };
  }
  loss(n) {
    this.evals++; const { N, y, w } = this, p = raw(n, this.X, N); let s = 0;
    for (let i = 0; i < N; i++) { const e = (p[i] - y[i]) * w[i]; s += e * e; }
    return Number.isFinite(s) ? s / N : Infinity;
  }
  make(n) {
    n = simplify(n); const m = { n, k: size(n), e: sane(n) ? this.loss(n) : Infinity, t: this.gen };
    if (m.k <= this.max && m.e < Infinity) this.record(m);
    return m;
  }
  record(m) {
    const old = this.hof.get(m.k); if (old && old.e <= m.e * (1 + 1e-9)) return;
    const best = { n: copy(m.n), k: m.k, e: m.e, tuned: m.tuned }; this.hof.set(m.k, best);
    if (!m.tuned) { const t = this.tune(best.n, 24); if (t.e < best.e) this.hof.set(m.k, { ...t, k: m.k, tuned: true }); else best.tuned = true; }
    this.changed = true;
  }
  /** Ajuste les constantes (Levenberg–Marquardt, dérivées numériques). */
  tune(n0, iters = 8) {
    let n = copy(n0), cs = consts(n), K = cs.length, e = this.loss(n); if (!K || K > 6 || e === Infinity) return { n, e, k: size(n) };
    let lam = 1e-2; const N = this.N;
    for (let it = 0; it < iters; it++) {
      const p = evaluate(n, this.X, N), J = cs.map((c) => { const v = c.c, h = 1e-6 * (Math.abs(v) + 1e-3); c.c = v + h; const q = evaluate(n, this.X, N); c.c = v; for (let i = 0; i < N; i++) q[i] = ((q[i] - p[i]) / h) * this.w[i]; return q; });
      this.evals += K + 1;
      const A = J.map((u) => J.map((v) => { let s = 0; for (let i = 0; i < N; i++) s += u[i] * v[i]; return s; })), g = J.map((u) => { let s = 0; for (let i = 0; i < N; i++) s += u[i] * (this.y[i] - p[i]) * this.w[i]; return s; });
      let ok = false;
      for (let t = 0; t < 5 && !ok; t++) {
        const d = solve(A.map((row, i) => row.map((v, j) => (i === j ? v * (1 + lam) + 1e-14 : v))), g); if (!d) { lam *= 10; continue; }
        const old = cs.map((c) => c.c); cs.forEach((c, i) => { c.c += d[i]; }); const e2 = this.loss(n);
        if (e2 < e) { ok = true; const gain = (e - e2) / e; e = e2; lam = Math.max(lam / 8, 1e-9); if (gain < 1e-7) it = iters; } else { cs.forEach((c, i) => { c.c = old[i]; }); lam *= 8; }
      }
      if (!ok) break;
    }
    return { n, e, k: size(n) };
  }
  mutate(n) {
    n = copy(n); const all = nodes(n), t = all[this.r.i(all.length)], z = this.r.u();
    const set = (o) => { for (const k of ['c', 'v', 'op', 'a', 'b']) delete t[k]; Object.assign(t, o); };
    if (z < 0.22) { const c = consts(n); if (c.length) { const q = c[this.r.i(c.length)]; q.c *= this.r.u() < 0.1 ? -1 : Math.exp(this.r.g() * 0.4); return n; } }
    if (z < 0.37 && t.op) { const same = t.b ? this.bi : this.un; t.op = same[this.r.i(same.length)]; return n; }
    if (z < 0.62) { const old = copy(t); if (this.un.length && this.r.u() < 0.25) set({ op: this.un[this.r.i(this.un.length)], a: old }); else { const o = this.bi[this.r.i(this.bi.length)], l = o === '^' ? this.power() : this.leaf(); set(o === '^' || this.r.u() < 0.5 ? { op: o, a: old, b: l } : { op: o, a: l, b: old }); } return n; }
    if (z < 0.8 && t.op) { set(copy(t.b && this.r.u() < 0.5 ? t.b : t.a)); return n; }
    if (z < 0.93) { set(this.tree(1)); return n; }
    return this.tree(3);
  }
  cross(p, q) { const n = copy(p), a = nodes(n), t = a[this.r.i(a.length)], b = nodes(q), s = copy(b[this.r.i(b.length)]); for (const k of ['c', 'v', 'op', 'a', 'b']) delete t[k]; Object.assign(t, s); return n; }
  fit(m) { return Math.log(m.e + 1e-30) + 0.12 * m.k + 1.2 * (this.freq[Math.min(m.k, this.max + 1)] / this.total); }
  pick(P) { let b = null; for (let i = 0; i < 6; i++) { const m = P[this.r.i(P.length)]; if (!b || this.fit(m) < this.fit(b)) b = m; } return b; }
  /** Une génération sur chaque île. */
  step() {
    this.gen++; this.total = this.freq.reduce((s, v) => s + v, 0) / 4;
    for (const P of this.isl) {
      for (let i = 0; i < P.length / 2; i++) {
        const p = this.pick(P); let n = this.r.u() < 0.18 ? this.cross(p.n, this.pick(P).n) : this.mutate(p.n);
        if (size(n) > this.max + 4) continue;
        let m = this.make(n); if (m.k > this.max || m.e === Infinity) continue;
        if (this.r.u() < 0.12) { const t = this.tune(m.n, 6); if (t.e < m.e) { m = { ...t, k: size(t.n), t: this.gen, tuned: true }; this.record(m); } }
        this.freq[m.k]++;
        let old = 0; for (let j = 1; j < P.length; j++) if (P[j].t < P[old].t) old = j; // on remplace la plus vieille
        P[old] = m;
      }
      if (this.r.u() < 0.08 && this.hof.size) { const h = [...this.hof.values()], b = h[this.r.i(h.length)]; P[this.r.i(P.length)] = { n: copy(b.n), k: b.k, e: b.e, t: this.gen, tuned: true }; }
    }
    if (this.gen % 60 === 0) { const s = this.isl[this.r.i(this.isl.length)], d = this.isl[this.r.i(this.isl.length)]; d[this.r.i(d.length)] = { ...this.pick(s) }; for (let i = 0; i < this.freq.length; i++) this.freq[i] = 1 + this.freq[i] * 0.5; }
  }
  run(ms) { const t = performance.now(); while (performance.now() - t < ms) this.step(); return this; }
  /** Front : chaque formule plus complexe doit être vraiment meilleure. */
  front(floor = 0) {
    const out = []; let best = Infinity;
    for (const m of [...this.hof.values()].sort((a, b) => a.k - b.k)) if (m.e < best * 0.97) { out.push(m); best = m.e; if (best <= floor * floor) break; } // déjà aussi précis que les mesures
    return out.map((m, i) => ({ ...m, err: Math.sqrt(m.e), score: i ? Math.log((out[i - 1].e + 1e-24) / (m.e + 1e-24)) / (m.k - out[i - 1].k) : 0 }));
  }
  /** La formule retenue : le meilleur compromis entre précision et longueur (critère voisin du BIC).
   *  `floor` : erreur relative en dessous de laquelle on ne distingue plus rien (précision des mesures). */
  best(floor = 1e-6) {
    let b = null, bs = Infinity;
    for (const m of this.front()) { const v = this.N * Math.log(m.e + floor * floor) + 3.5 * m.k + (m.k > 1 ? 0 : 4); if (v < bs) { bs = v; b = m; } }
    return b && this.snap(b, floor);
  }
  /** Remplace une constante par une valeur simple (2π, 3/2…) seulement si la formule reste aussi juste. */
  snap(m, floor = 1e-6) {
    let n = copy(m.n), e = m.e; const limit = Math.max(e * (1 + 4 / Math.max(2, this.N - consts(n).length)), floor * floor), fixed = []; // deux écarts types, ou la précision des mesures
    for (let i = 0; i < consts(n).length; i++) {
      const v = consts(n)[i].c; let done = false;
      for (const [w, h] of NICE) {
        const target = Math.sign(v) * w; if (Math.abs(v - target) > 0.03 * w || done) continue;
        const t = copy(n), c = consts(t); c[i].c = target; for (let q = 0; q < 3; q++) this.nudge(t, new Set([...fixed.map((f) => f[0]), i]));
        const et = this.loss(t); if (et <= limit) { n = t; e = et; fixed.push([i, h]); done = true; }
      }
    }
    consts(n).forEach((c, i) => { const f = fixed.find((q) => q[0] === i); if (f) c.h = (c.c < 0 ? '−' : '') + f[1]; });
    return { ...m, n, e, err: Math.sqrt(e) };
  }
  /** Réajuste les constantes libres, les autres restant fixées. */
  nudge(n, fixed) {
    const cs = consts(n).filter((_, i) => !fixed.has(i)), K = cs.length; if (!K) return; const N = this.N, p = evaluate(n, this.X, N), e = this.loss(n);
    const J = cs.map((c) => { const v = c.c, h = 1e-6 * (Math.abs(v) + 1e-3); c.c = v + h; const q = evaluate(n, this.X, N); c.c = v; for (let i = 0; i < N; i++) q[i] = ((q[i] - p[i]) / h) * this.w[i]; return q; });
    const d = solve(J.map((u, i) => J.map((v, j) => { let s = 0; for (let k = 0; k < N; k++) s += u[k] * v[k]; return s * (i === j ? 1 + 1e-9 : 1); })), J.map((u) => { let s = 0; for (let k = 0; k < N; k++) s += u[k] * (this.y[k] - p[k]) * this.w[k]; return s; })); if (!d) return;
    const old = cs.map((c) => c.c); cs.forEach((c, i) => { c.c += d[i]; }); if (!(this.loss(n) <= e)) cs.forEach((c, i) => { c.c = old[i]; });
  }
}

function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; if (!(Math.abs(M[p][i]) > 1e-300)) return null; [M[i], M[p]] = [M[p], M[i]];
    for (let j = i + 1; j < n; j++) { const f = M[j][i] / M[i][i]; for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k]; }
  }
  const x = new Array(n); for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let k = i + 1; k < n; k++) s -= M[i][k] * x[k]; x[i] = s / M[i][i]; if (!Number.isFinite(x[i])) return null; } return x;
}

/* ---------- Écriture lisible ---------- */
const PI = Math.PI;
const NICE = [];
{ const g = (a, b) => (b ? g(b, a % b) : a);
  for (let p = 1; p <= 12; p++) NICE.push([p, `${p}`]);
  for (const q of [2, 3, 4]) for (let p = 1; p < 10; p++) if (g(p, q) === 1) NICE.push([p / q, `${p}/${q}`]);
  for (const [p, q] of [[1, 1], [2, 1], [4, 1], [1, 2], [4, 3]]) NICE.push([(p / q) * PI, `${p === 1 ? '' : p}π${q === 1 ? '' : `/${q}`}`]); }

const fmt = (v) => (Math.abs(v) >= 1e5 || Math.abs(v) < 1e-3 ? v.toExponential(2).replace(/e\+?(-?)(\d+)/, (_, s, d) => `·10<sup>${s ? '−' : ''}${d}</sup>`) : String(+v.toPrecision(4))).replace('-', '−').replace('.', ',');
const val = (c) => c.h ?? fmt(c.c);

// Forme canonique d'un produit : coefficient × bases élevées à une puissance.
function product(n) {
  if (isC(n)) return { c: n.c, h: n.h, f: [] };
  if (n.op === '*' || n.op === '/') {
    const p = product(n.a), q = product(n.b), inv = n.op === '/' ? -1 : 1, f = p.f.map((x) => ({ ...x }));
    for (const x of q.f) { const o = f.find((y) => key(y.b) === key(x.b)); if (o) o.e += inv * x.e; else f.push({ b: x.b, e: inv * x.e }); }
    const c = inv > 0 ? p.c * q.c : p.c / q.c; return { c, h: q.c === 1 ? p.h : p.c === 1 && inv > 0 ? q.h : undefined, f: f.filter((x) => Math.abs(x.e) > 1e-9) };
  }
  if (n.op === 'sq' || n.op === 'sqrt' || (n.op === '^' && isC(n.b))) {
    const e = n.op === 'sq' ? 2 : n.op === 'sqrt' ? 0.5 : n.b.c, p = product(n.a); if (p.c > 0 && (p.f.length <= 1 || Number.isInteger(e)) && (p.c === 1 || p.f.length)) return { c: p.c ** e, f: p.f.map((x) => ({ b: x.b, e: x.e * e, h: x.e === 1 ? n.b?.h : undefined })) };
    return { c: 1, f: [{ b: n.a, e, h: n.b?.h }] };
  }
  return { c: 1, f: [{ b: n, e: 1 }] };
}
const terms = (n, s = 1) => (n.op === '+' || n.op === '-' ? [...terms(n.a, s), ...terms(n.b, n.op === '-' ? -s : s)] : [{ p: product(n), s }]);
const sup = (e, h) => { const t = h ?? (Math.abs(e * 2 - Math.round(e * 2)) < 1e-9 && e % 1 ? `${Math.round(e * 2)}/2` : fmt(e)); return `<sup>${t}</sup>`; };

/** Formule en HTML simple (exposants en <sup>). */
export function html(n, names) {
  const base = (m, wrap) => { const t = html(m, names); return wrap && (m.op === '+' || m.op === '-' || m.op === '*' || m.op === '/' || m.op === '^' || m.op === 'sq') ? `(${t})` : t; };
  const factor = (x) => (x.e === 1 ? base(x.b, x.b.op === '+' || x.b.op === '-') : x.e === 0.5 ? `√(${html(x.b, names)})`.replace(/^√\(([^\s()+−·/]+)\)$/, '√$1') : `${base(x.b, true)}${sup(x.e, x.h)}`);
  const prod = (p, abs) => {
    const c = abs ? Math.abs(p.c) : p.c, h = p.h && abs ? p.h.replace('−', '') : p.h, up = p.f.filter((x) => x.e > 0), dn = p.f.filter((x) => x.e < 0).map((x) => ({ ...x, e: -x.e, h: undefined }));
    let top = up.map(factor).join('·'); const nice = NICE.find(([w]) => Math.abs(Math.abs(c) - w) < 1e-9 * w), ch = h ?? (nice ? (c < 0 ? '−' : '') + nice[1] : fmt(c));
    if (Math.abs(c - 1) > 1e-12 || !top) top = top ? `${c === -1 ? '−' : ch.includes('/') ? `(${ch})·` : `${ch}·`}${top}` : ch;
    return dn.length ? `${top} / ${dn.length > 1 ? `(${dn.map(factor).join('·')})` : /[+−·]/.test(factor(dn[0])) && !factor(dn[0]).startsWith('(') ? `(${factor(dn[0])})` : factor(dn[0])}` : top;
  };
  if (isC(n)) return val(n); if (isV(n)) return names[n.v];
  if (n.op === '+' || n.op === '-') {
    let t = terms(n).map(({ p, s }) => ({ ...p, c: p.c * s, h: s < 0 && p.h ? (p.h.startsWith('−') ? p.h.slice(1) : '−' + p.h) : p.h }));
    // même coefficient partout : on le met en facteur
    if (t.length > 1 && t.every((q) => q.f.length && Math.abs(q.c - t[0].c) < 1e-6 * Math.abs(t[0].c)) && Math.abs(t[0].c - 1) > 1e-9) { const c = t[0]; return prod({ c: c.c, h: c.h, f: [{ b: { op: 'raw', a: C(0), s: t.map((q) => prod({ c: 1, f: q.f })).join(' + ') }, e: 1 }] }).replace('·RAW', (m) => m); }
    t = t.sort((p, q) => (q.c > 0) - (p.c > 0)); return t.map((q, i) => (i ? (q.c < 0 ? ' − ' : ' + ') + prod(q, true) : prod(q))).join('');
  }
  if (n.op === 'raw') return `(${n.s})`;
  if (['exp', 'log', 'sin', 'cos'].includes(n.op)) return `${n.op === 'log' ? 'ln' : n.op}(${html(n.a, names)})`;
  if (n.op === '^' && !isC(n.b)) return `${base(n.a, true)}<sup>${html(n.b, names)}</sup>`;
  return prod(product(n));
}
export const text = (n, names) => html(n, names).replace(/<sup>(.*?)<\/sup>/g, (_, e) => (/^[\w,−]+$/.test(e) ? `^${e}` : `^(${e})`));
