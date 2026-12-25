// Les jeux de mesures. Les trois derniers sont PRIS dans le trou noir, avec le moteur de kerr.js.
import { field, lower, frame, hover, trace, orbit, step, radius } from './kerr.js';

// Demi-grand axe (en distances Terre–Soleil) et période (en années) : valeurs usuelles des éphémérides.
const PLANETS = [['Mercure', 0.387, 0.2408], ['Vénus', 0.723, 0.6152], ['Terre', 1, 1], ['Mars', 1.524, 1.8808], ['Jupiter', 5.203, 11.862], ['Saturne', 9.537, 29.447], ['Uranus', 19.19, 84.02], ['Neptune', 30.07, 164.79]];

/** Rayons lumineux envoyés à différentes distances de visée b ; on mesure l'angle de déviation. */
export function lightBending(a = 0, bs = null) {
  bs ??= Array.from({ length: 24 }, (_, i) => 25 * 100 ** (i / 23));
  const R = 2e6; return bs.map((b) => {
    const s = Float64Array.from([0, -R, -b, 0, ...lower(field(-R, -b, 0, a), [1, 1, 0, 0])]), d0 = [1, 0]; // presque une ligne droite au départ
    { const F = field(-R, -b, 0, a), v = [0, 1, 0, 0], B = 1 + F.f * F.l[1] ** 2, A = F.f * F.l[1], D = Math.sqrt(A * A + B * (1 - F.f)); const t = (A + D) / (1 - F.f); s.set(lower(F, [t, ...v.slice(1)]), 4); }
    for (;;) { const r = radius(s[1], s[2], s[3], a); if (r > R * 1.0001 && s[1] > 0) break; step(s, a, 0.04 * r); if (r < 2.05) return NaN; }
    const F = field(s[1], s[2], s[3], a), h = [], P = F.l[1] * s[5] + F.l[2] * s[6] - s[4]; h.push(s[5] - F.f * P * F.l[1], s[6] - F.f * P * F.l[2]);
    return Math.atan2(h[1], h[0]) - Math.atan2(d0[1], d0[0]); // angle total, en radians
  }).map((v, i) => [bs[i], v]);
}
/** Horloges immobiles à différentes distances : on compare leur rythme à celui d'une horloge très loin, par signaux lumineux. */
export function clocks(rs = null) {
  rs ??= Array.from({ length: 20 }, (_, i) => 2.15 * (60 / 2.15) ** (i / 19));
  return rs.map((r) => { // photon radial montant : l'énergie reçue sur l'énergie émise donne le rapport des rythmes
    const pos = [r, 0, 0], F = field(...pos, 0), u = hover(pos, 0), e = frame(pos, u, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 0), s = Float64Array.from([0, ...pos, ...lower(F, [0, 1, 2, 3].map((i) => e[0][i] + e[1][i]))]);
    while (s[1] < 1e6) step(s, 0, 0.03 * s[1] / Math.max(1e-3, Math.abs(s[5] - field(s[1], 0, 0, 0).f * (s[5] - s[4]))));
    const w = hover([s[1], s[2], s[3]], 0); return [r, -(w[0] * s[4])];
  });
}
/** Matière en orbite : durée d'un tour, pour plusieurs rayons et plusieurs spins. */
export function orbits() {
  const out = []; for (const a of [0, 0.3, 0.6, 0.9]) for (const r of [7, 9, 12, 16, 22]) {
    const { om, ut } = orbit(r, a), rho = Math.sqrt(r * r + a * a), F = field(rho, 0, 0, a), s = Float64Array.from([0, rho, 0, 0, ...lower(F, [ut, 0, ut * om * rho, 0])]);
    let py = 0, pt = 0, h = 0.01 * r; for (;;) { py = s[2]; pt = s[0]; step(s, a, h); if (py < 0 && s[2] >= 0) break; } // un tour complet : y repasse par 0
    out.push([r, a, pt + ((s[0] - pt) * -py) / (s[2] - py)]);
  } return out;
}
export function fall(seed = 3) { let q = seed; const u = () => (q = (q * 16807) % 2147483647) / 2147483647; return Array.from({ length: 14 }, (_, i) => { const t = 0.15 + i * 0.14; return [t, +(0.5 * 9.81 * t * t * (1 + 0.02 * (u() + u() + u() - 1.5))).toFixed(3)]; }); }

export const SETS = {
  lumiere: { precision: 2e-3, label: 'Lumière déviée', from: 'trou', x: ['b'], y: 'α', units: 'b en GM/c², α en radians', ask: 'De combien la lumière est-elle déviée quand elle passe à la distance b ?', law: 'α = 4/b au premier ordre (Einstein, 1915)', make: () => lightBending() },
  horloge: { precision: 1e-6, label: 'Horloges ralenties', from: 'trou', x: ['r'], y: 'τ', units: 'r en GM/c², τ : rythme de l’horloge par rapport au lointain', ask: 'À quelle vitesse une horloge bat-elle à la distance r ?', law: 'τ = √(1 − 2/r) (Schwarzschild, 1916)', make: () => clocks() },
  orbite: { precision: 1e-6, label: 'Orbites et spin', from: 'trou', x: ['r', 'a'], y: 'T', units: 'r en GM/c², a : spin, T en GM/c³', ask: 'Combien dure un tour, selon la distance r et le spin a ?', law: 'T = 2π(r^(3/2) + a) (Bardeen, Press et Teukolsky, 1972)', make: () => orbits() },
  kepler: { precision: 1e-3, label: 'Planètes', from: 'ciel', x: ['d'], y: 'T', units: 'd en distances Terre–Soleil, T en années', ask: 'Combien dure l’année d’une planète, selon sa distance d au Soleil ?', law: 'T = d^(3/2) (Kepler, 1619)', make: () => PLANETS.map((p) => [p[1], p[2]]) },
  chute: { precision: 1e-2, label: 'Objet qui tombe', from: 'terre', x: ['t'], y: 'h', units: 't en secondes, h en mètres ; mesures simulées, avec 1 % d’erreur', ask: 'De combien un objet tombe-t-il en t secondes ?', law: 'h = g·t²/2 (Galilée, 1638)', make: () => fall() },
};
