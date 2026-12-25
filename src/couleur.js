// Couleur d'un corps chauffé à T kelvins : loi de Planck × sensibilité de l'œil (CIE 1931, approximation de Wyman 2013).
const G = (x, m, a, b) => Math.exp(-0.5 * ((x - m) * (x < m ? a : b)) ** 2);
const cie = (l) => [1.056 * G(l, 599.8, 0.0264, 0.0323) + 0.362 * G(l, 442, 0.0624, 0.0374) - 0.065 * G(l, 501.1, 0.049, 0.0382), 0.821 * G(l, 568.8, 0.0213, 0.0247) + 0.286 * G(l, 530.9, 0.0613, 0.0322), 1.217 * G(l, 437, 0.0845, 0.0278) + 0.681 * G(l, 459, 0.0385, 0.0725)];
/** Renvoie {rgb linéaire ramené à 1 au maximum, Y : luminance}. */
export function blackbody(T) {
  let X = 0, Y = 0, Z = 0;
  for (let l = 380; l <= 780; l += 5) { const m = l * 1e-9, B = 1e-14 / (m ** 5 * (Math.exp(0.014387769 / (m * T)) - 1)), c = cie(l); X += B * c[0]; Y += B * c[1]; Z += B * c[2]; }
  let rgb = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z];
  const lo = Math.min(0, ...rgb); rgb = rgb.map((v) => v - lo); const m = Math.max(...rgb);
  return { rgb: rgb.map((v) => v / m), Y };
}
export const hex = (T) => '#' + blackbody(T).rgb.map((v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('').toUpperCase();
