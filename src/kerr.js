// Trou noir de Kerr en coordonnées de Kerr–Schild (cartésiennes, régulières à l'horizon).
// Unités : G = c = 1 et masse = 1. L'axe de rotation est z, a est le spin (0 à 1).
//   g_mn = eta_mn + f l_m l_n        H = 1/2 g^mn p_m p_n  (0 pour la lumière, -1/2 pour une masse)
// État d'une trajectoire : s = [t, x, y, z, pt, px, py, pz], avec les impulsions en bas.

export const horizon = (a) => 1 + Math.sqrt(1 - a * a);

/** Dernière orbite circulaire stable, dans le sens du spin (Bardeen, Press et Teukolsky 1972). */
export function isco(a) {
  const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a)), z2 = Math.sqrt(3 * a * a + z1 * z1);
  return 3 + z2 - Math.sqrt((3 - z1) * (3 + z1 + 2 * z2));
}

export function radius(x, y, z, a) {
  const w = x * x + y * y + z * z - a * a;
  return Math.sqrt((w + Math.sqrt(w * w + 4 * a * a * z * z)) / 2);
}

/** f et l en un point. */
export function field(x, y, z, a) {
  const r = radius(x, y, z, a), k = 1 / (r * r + a * a);
  return { r, f: (2 * r * r * r) / (r ** 4 + a * a * z * z), l: [1, (r * x + a * y) * k, (r * y - a * x) * k, z / r] };
}
/** Produit scalaire de deux vecteurs (indices en haut). */
export function dot(F, u, v) {
  const lu = u[0] + F.l[1] * u[1] + F.l[2] * u[2] + F.l[3] * u[3], lv = v[0] + F.l[1] * v[1] + F.l[2] * v[2] + F.l[3] * v[3];
  return -u[0] * v[0] + u[1] * v[1] + u[2] * v[2] + u[3] * v[3] + F.f * lu * lv;
}
/** Abaisse l'indice d'un vecteur. */
export function lower(F, u) {
  const c = F.f * (u[0] + F.l[1] * u[1] + F.l[2] * u[2] + F.l[3] * u[3]);
  return [-u[0] + c, u[1] + c * F.l[1], u[2] + c * F.l[2], u[3] + c * F.l[3]];
}

/** Équations de Hamilton : dérivée de l'état, écrite dans d. */
export function deriv(s, a, d) {
  const x = s[1], y = s[2], z = s[3], pt = s[4], px = s[5], py = s[6], pz = s[7], a2 = a * a;
  const w = x * x + y * y + z * z - a2, D = Math.sqrt(w * w + 4 * a2 * z * z), r2 = (w + D) / 2, r = Math.sqrt(r2);
  const k = 1 / (r2 + a2), q = r2 * r2 + a2 * z * z, f = (2 * r2 * r) / q;
  const lx = (r * x + a * y) * k, ly = (r * y - a * x) * k, lz = z / r;
  const S = lx * px + ly * py + lz * pz, P = S - pt, fP = f * P;
  const rx = (x * r) / D, ry = (y * r) / D, rz = (z * (r2 + a2)) / (r * D);
  const fr = (6 * r2 * q - 8 * r2 * r2 * r2) / (q * q), fz = (-4 * r2 * r * a2 * z) / (q * q);
  const A = x * px + y * py, Bz = y * px - x * py, Sr = A * k - (r * A + a * Bz) * 2 * r * k * k - (z * pz) / r2;
  const u = 0.5 * P * P;
  d[0] = -pt + fP; d[1] = px - fP * lx; d[2] = py - fP * ly; d[3] = pz - fP * lz; d[4] = 0;
  d[5] = u * fr * rx + fP * (k * (r * px - a * py) + Sr * rx);
  d[6] = u * fr * ry + fP * (k * (r * py + a * px) + Sr * ry);
  d[7] = u * (fr * rz + fz) + fP * (pz / r + Sr * rz);
  return r;
}

const K = [0, 1, 2, 3].map(() => new Float64Array(8)), T = new Float64Array(8);
/** Un pas de Runge–Kutta d'ordre 4. */
export function step(s, a, h) {
  deriv(s, a, K[0]);
  for (let i = 0; i < 8; i++) T[i] = s[i] + 0.5 * h * K[0][i]; deriv(T, a, K[1]);
  for (let i = 0; i < 8; i++) T[i] = s[i] + 0.5 * h * K[1][i]; deriv(T, a, K[2]);
  for (let i = 0; i < 8; i++) T[i] = s[i] + h * K[2][i]; deriv(T, a, K[3]);
  for (let i = 0; i < 8; i++) s[i] += (h / 6) * (K[0][i] + 2 * K[1][i] + 2 * K[2][i] + K[3][i]);
}

/** Quantités conservées : énergie, moment cinétique, constante de Carter, et H. */
export function constants(s, a) {
  const F = field(s[1], s[2], s[3], a), [, , , , pt, px, py, pz] = s, { r, f, l } = F;
  const P = l[1] * px + l[2] * py + l[3] * pz - pt, H = 0.5 * (-pt * pt + px * px + py * py + pz * pz) - 0.5 * f * P * P;
  const E = -pt, L = s[1] * py - s[2] * px, ct = s[3] / r, st2 = 1 - ct * ct;
  // p_theta : dérivée de la position par rapport à theta, contractée avec p
  const st = Math.sqrt(Math.max(st2, 1e-300)), cphi = [s[1] / st, s[2] / st];
  const pth = (cphi[0] * px + cphi[1] * py) * ct - r * st * pz;
  return { E, L, H, Q: pth * pth + ct * ct * (a * a * (-2 * H - E * E) + (L * L) / Math.max(st2, 1e-300)) };
}

/** Repère local (tétrade) d'un observateur de vitesse u : temps, droite, haut, avant. */
export function frame(pos, u, axes, a) {
  const F = field(...pos, a), n = Math.sqrt(-dot(F, u, u)), e = [u.map((v) => v / n)];
  for (const ax of axes) {
    let v = [0, ...ax];
    const c0 = dot(F, v, e[0]); v = v.map((q, i) => q + c0 * e[0][i]);
    for (let j = 1; j < e.length; j++) { const c = dot(F, v, e[j]); v = v.map((q, i) => q - c * e[j][i]); }
    const m = Math.sqrt(dot(F, v, v)); e.push(v.map((q) => q / m));
  }
  return e;
}
/** Vitesse d'un observateur immobile par rapport aux étoiles (possible hors de l'ergosphère). */
export function hover(pos, a) { const F = field(...pos, a); return [1 / Math.sqrt(1 - F.f), 0, 0, 0]; }

/** Vitesse de la matière sur une orbite circulaire équatoriale, dans le sens du spin. */
export function orbit(r, a) {
  const s = Math.sqrt(r), om = 1 / (r * s + a), ut = (r * s + a) / Math.sqrt(r * r * r - 3 * r * r + 2 * a * r * s);
  return { om, ut };
}

/** Suit un rayon lumineux vers le passé. n : direction de visée dans le repère local. */
export function trace(pos, e, n, a, { eta = 0.05, far = 60, max = 4000 } = {}) {
  const F = field(...pos, a), v = [0, 1, 2, 3].map((i) => -e[0][i] + n[0] * e[1][i] + n[1] * e[2][i] + n[2] * e[3][i]);
  const p = lower(F, v), s = Float64Array.from([0, ...pos, ...p]), rh = horizon(a), d = new Float64Array(8);
  for (let i = 0; i < max; i++) {
    const r = deriv(s, a, d), sp = Math.hypot(d[1], d[2], d[3]);
    if (r > far && s[1] * d[1] + s[2] * d[2] + s[3] * d[3] > 0) return { hit: false, dir: [d[1] / sp, d[2] / sp, d[3] / sp], s, steps: i };
    if (Math.hypot(s[5], s[6], s[7]) > 300 * Math.abs(s[4]) || Math.abs(r - rh) < 1e-3 * rh) return { hit: true, s, steps: i };
    step(s, a, (eta * r) / sp);
  }
  return { hit: true, s, steps: max };
}

/** Bord théorique de l'ombre, vu de très loin sous l'inclinaison inc (Bardeen 1973). */
export function shadowEdge(a, inc, count = 400) {
  if (a < 1e-6) return Array.from({ length: count }, (_, i) => { const t = (2 * Math.PI * i) / count; return [Math.sqrt(27) * Math.cos(t), Math.sqrt(27) * Math.sin(t)]; });
  const rp = 2 * (1 + Math.cos((2 / 3) * Math.acos(-a))), rm = 2 * (1 + Math.cos((2 / 3) * Math.acos(a))), top = [], bot = [];
  for (let i = 0; i <= count; i++) {
    const r = rm + ((rp - rm) * (1 - Math.cos((Math.PI * i) / count))) / 2; // rm : photon dans le sens du spin
    const xi = (r * r * (3 - r) - a * a * (r + 1)) / (a * (r - 1)), et = (r ** 3 * (4 * a * a - r * (r - 3) ** 2)) / (a * a * (r - 1) ** 2);
    const al = -xi / Math.sin(inc), b2 = et + a * a * Math.cos(inc) ** 2 - (xi * Math.cos(inc)) ** 2 / Math.sin(inc) ** 2;
    if (b2 >= 0) { top.push([al, Math.sqrt(b2)]); bot.push([al, -Math.sqrt(b2)]); }
  }
  return [...top, ...bot.reverse()];
}

/** Flux du disque mince relativiste (Page et Thorne 1974), normalisé à 1 au maximum. */
export function diskFlux(a, rOut, count = 256) {
  const r0 = isco(a), E = (r) => (r ** 1.5 - 2 * Math.sqrt(r) + a) / (r ** 0.75 * Math.sqrt(r ** 1.5 - 3 * Math.sqrt(r) + 2 * a)),
    J = (r) => (r * r - 2 * a * Math.sqrt(r) + a * a) / (r ** 0.75 * Math.sqrt(r ** 1.5 - 3 * Math.sqrt(r) + 2 * a)), W = (r) => 1 / (r ** 1.5 + a);
  const out = new Float64Array(count), N = 24; let I = 0, max = 0, prev = r0;
  for (let i = 0; i < count; i++) {
    const r = r0 + ((rOut - r0) * i) / (count - 1);
    for (let j = 0; j < N && r > prev; j++) { const h = (r - prev) / N, m = prev + (j + 0.5) * h, e = 1e-5; I += (E(m) - W(m) * J(m)) * ((J(m + e) - J(m - e)) / (2 * e)) * h; }
    prev = r;
    out[i] = i ? ((1.5 * Math.sqrt(r) * W(r) ** 2) / r / (E(r) - W(r) * J(r)) ** 2) * I : 0; max = Math.max(max, out[i]);
  }
  return out.map((v) => v / max);
}
