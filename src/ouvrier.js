// La recherche tourne dans son propre fil, pour ne pas bloquer la page.
// Si le navigateur refuse, trouver.js appelle engine() directement, dans la page.
import { Search } from './loi.js';
import { SETS } from './donnees.js';
export function engine(post) {
  let S = null, job = 0;
  return (m) => {
    if (m.type === 'mesurer') { post({ type: 'mesures', id: m.id, rows: SETS[m.id].make() }); return; }
    if (m.type === 'arreter') { job++; return; }
    if (m.type === 'chercher') S = new Search(m.X, m.y, { seed: m.seed, ops: m.ops });
    const me = ++job, t0 = performance.now(), total = m.seconds * 1000;
    const tick = () => {
      if (me !== job || !S) return; S.run(110); const t = performance.now() - t0;
      post({ type: 'progres', set: m.set, evals: S.evals, done: t >= total, best: S.best(m.precision), front: S.front(Math.min(1e-6, m.precision)) });
      if (t < total) setTimeout(tick, 0);
    };
    tick();
  };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) { const run = engine((m) => postMessage(m)); self.onmessage = (e) => run(e.data); postMessage({ type: 'pret' }); }
