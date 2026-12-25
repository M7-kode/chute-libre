import test from 'node:test';
import assert from 'node:assert/strict';
import { Search, evaluate, simplify, text, size, rng } from '../src/loi.js';
import { SETS } from '../src/donnees.js';
const C = (c) => ({ c }), V = (v) => ({ v }), O = (op, a, b) => (b ? { op, a, b } : { op, a });

test('l’évaluation suit les règles de calcul', () => {
  const y = evaluate(O('/', O('+', V(0), C(1)), O('sqrt', V(1))), [[1, 3], [4, 16]], 2); assert.deepEqual([...y], [1, 1]);
});
test('simplifier ne change jamais la valeur d’une formule', () => {
  const S = new Search([[1, 2, 3, 4], [2, 1, 5, 3]], [1, 2, 3, 4], { seed: 3, islands: 1, pop: 4 }), X = S.X; let checked = 0;
  for (let i = 0; i < 4000; i++) { const n = S.tree(3), a = evaluate(n, X, 4), m = simplify(n), b = evaluate(m, X, 4); assert.ok(size(m) <= size(n)); for (let k = 0; k < 4; k++) if (Number.isFinite(a[k]) && Math.abs(a[k]) < 1e9 && Number.isFinite(b[k])) { assert.ok(Math.abs(a[k] - b[k]) <= 1e-7 * (1 + Math.abs(a[k])), text(n, ['x', 'y'])); checked++; } }
  assert.ok(checked > 5000);
});
test('un débordement ne bloque pas la simplification', () => { for (const op of ['+', '*', '-', '^']) assert.ok(simplify(O(op, C(1e308), C(op === '-' ? -1e308 : 1e308)))); });
test('Kepler retrouvé dans les planètes', () => {
  const s = SETS.kepler, r = s.make(), S = new Search([r.map((q) => q[0])], r.map((q) => q[1]), { seed: 1 }); S.run(2500); const n = S.best(s.precision).n, y = evaluate(n, [[4, 100]], 2);
  assert.ok(Math.abs(y[0] / 8 - 1) < 0.01 && Math.abs(y[1] / 1000 - 1) < 0.02, text(n, ['d', 'T']));
});
test('l’horloge près du trou noir : √(1 − 2/r)', () => {
  const s = SETS.horloge, r = s.make(), S = new Search([r.map((q) => q[0])], r.map((q) => q[1]), { seed: 2 }); S.run(3000); const n = S.best(s.precision).n; const y = evaluate(n, [[2.5, 400]], 2);
  assert.ok(Math.abs(y[0] - Math.sqrt(0.2)) < 1e-4 && Math.abs(y[1] - Math.sqrt(0.995)) < 1e-6, text(n, ['r', 'τ']));
});
test('du hasard pur ne devient pas une grande loi', () => {
  const g = rng(5), x = Array.from({ length: 40 }, () => 1 + 4 * g.u()), y = x.map(() => 5 + g.g()); const S = new Search([x], y, { seed: 4 }); S.run(1500); assert.ok(size(S.best(1e-3).n) <= 5, text(S.best(1e-3).n, ['x', 'y']));
});
