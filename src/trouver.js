import { SETS } from './donnees.js';
import { html, evaluate } from './loi.js';
import { engine } from './ouvrier.js';
const fr = (v, d) => v.toLocaleString('fr', { maximumFractionDigits: d }), esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pct = (e) => (e < 1e-6 ? 'exact' : e < 1e-4 ? '< 0,01 %' : `± ${fr(e * 100, e < 0.01 ? 2 : 1)} %`);

export function trouver($) {
  let W = null, cur = null, rows = null, names = null, seed = 1, best = null, started = false, on = false, busy = false; const cache = {};
  // Fil séparé si possible, sinon recherche dans la page.
  let run = null, wait = []; const flush = () => { for (const m of wait) run(m); wait = []; };
  const inPage = () => { if (!run) { run = engine((m) => setTimeout(receive, 0, m)); flush(); } };
  const post = (m) => {
    if (run) return run(m); wait.push(m); if (W) return;
    try { W = new Worker(new URL('./ouvrier.js', import.meta.url), { type: 'module' }); W.onerror = inPage; W.onmessage = ({ data }) => { if (data.type === 'pret') { if (!run) { run = (q) => W.postMessage(q); flush(); } } else receive(data); }; setTimeout(inPage, 4000); } catch { W = 1; inPage(); }
  };
  $('sets').innerHTML = Object.entries(SETS).map(([id, s]) => `<button type="button" data-id="${id}">${s.label}</button>`).join('');
  $('sets').onclick = (e) => { const b = e.target.closest('button'); if (b) choose(b.dataset.id); };
  const mark = () => { for (const b of $('sets').children) b.setAttribute('aria-pressed', b.dataset.id === cur); };

  function choose(id) {
    cur = id; mark(); const s = SETS[id]; names = [...s.x, s.y]; $('question').textContent = s.ask; $('loi').hidden = true; $('humains').hidden = false; $('humains').setAttribute('aria-expanded', 'false'); $('formule').textContent = `${s.y} = ?`; $('formule').className = 'court';
    $('etat').textContent = s.from === 'trou' ? 'Mesures en cours dans le trou noir…' : 'Lecture des mesures…'; $('echelle').innerHTML = ''; $('graphe').innerHTML = '';
    if (cache[id]) begin(cache[id]); else post({ type: 'mesurer', id });
  }
  function begin(r, again = false) {
    rows = r; best = null; const k = names.length - 1, set = SETS[cur];
    post({ type: 'chercher', set: cur, X: Array.from({ length: k }, (_, j) => rows.map((q) => q[j])), y: rows.map((q) => q[k]), ops: set?.ops ?? (cur === 'perso' ? ['+', '-', '*', '/', '^', 'sqrt', 'exp', 'cos'] : undefined), seed: again ? ++seed : seed, seconds: 7, precision: set?.precision ?? 3e-3 }); busy = true; $('chercher').textContent = 'Arrêter';
  }
  function receive(m) {
    if (m.type === 'mesures') { cache[m.id] = m.rows; if (m.id === cur) begin(m.rows); return; }
    if (m.set !== cur || !m.best) return; best = m.best; const y = names.at(-1), f = html(best.n, names).replace(/\.0+(?=\D|$)/g, '');
    const out = `${esc(y)} = ${f}`; if ($('formule').innerHTML !== out) { $('formule').innerHTML = out; const n = $('formule').textContent.length; $('formule').className = n < 12 ? 'court' : n > 26 ? 'long' : ''; }
    $('etat').textContent = `${m.done ? 'Terminé' : 'Elle cherche'} : ${fr(m.evals, 0)} formules essayées. ${best.err < 1e-6 ? 'Elle tombe exactement sur les mesures' : `Écart avec les mesures : ${pct(best.err)}`}.`;
    ladder(m.front); draw(); if (m.done) { busy = false; $('chercher').textContent = 'Chercher encore'; }
  }
  function ladder(front) {
    const lo = Math.log10(1e-7), w = (e) => Math.max(1, Math.min(100, ((Math.log10(Math.max(e, 1e-7)) - lo) / -lo) * 100)); let l = front; if (l.length > 6) { const i = Math.max(0, l.findIndex((m) => m.k === best.k)); l = l.slice(Math.max(0, Math.min(i - 3, l.length - 6)), Math.max(0, Math.min(i - 3, l.length - 6)) + 6); }
    $('echelle').innerHTML = l.map((m) => { const c = m.k === best.k, q = c ? best : m; return `<li class="${c ? 'choisie' : ''}"><span>${html(q.n, names)}</span><em>${pct(q.err)}</em><i style="width:${w(q.err)}%"></i></li>`; }).join('');
  }
  function draw() {
    const g = $('graphe'), w = g.clientWidth, h = g.clientHeight; if (!w || !rows || !best) return; const k = names.length - 1, L = 58, B = 34, y = rows.map((r) => r[k]);
    const two = k > 1, X = two ? y : rows.map((r) => r[0]), pred = evaluate(best.n, Array.from({ length: k }, (_, j) => rows.map((r) => r[j])), rows.length);
    const pos = (a) => Math.min(...a) > 0 && Math.max(...a) / Math.min(...a) > 25, lx = pos(X), ly = pos(y), T = (v, l) => (l ? Math.log10(v) : v);
    let xs = X, x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...y), y1 = Math.max(...y); if (!lx) x0 -= (x1 - x0) * 0.04; if (!ly) y0 -= (y1 - y0) * 0.05; y1 += ly ? 0 : (y1 - y0) * 0.04;
    const px = (v) => L + ((T(v, lx) - T(x0, lx)) / (T(x1, lx) - T(x0, lx))) * (w - L - 14), py = (v) => h - B - ((T(v, ly) - T(y0, ly)) / (T(y1, ly) - T(y0, ly))) * (h - B - 14);
    const ticks = (a, b, l) => { if (l) { const o = []; for (let e = Math.ceil(Math.log10(a)); e <= Math.log10(b) + 1e-9; e++) o.push(10 ** e); if (o.length > 1) return o; return [a * 1.0001, Math.sqrt(a * b), b * 0.9999].map((v) => +v.toPrecision(1)).filter((v) => v >= a && v <= b); } const s = 10 ** Math.floor(Math.log10((b - a) / 3)), st = [1, 2, 5, 10].map((q) => q * s).find((q) => (b - a) / q <= 5), o = []; for (let v = Math.ceil(a / st) * st; v <= b; v += st) o.push(+v.toPrecision(6)); return o; };
    let s = ''; for (const v of ticks(y0, y1, ly)) s += `<line x1="${L}" x2="${w - 14}" y1="${py(v)}" y2="${py(v)}" stroke="#D9D2D6"/><text x="${L - 8}" y="${py(v) + 4}" text-anchor="end">${fr(v, 4)}</text>`;
    for (const v of ticks(x0, x1, lx)) s += `<text x="${px(v)}" y="${h - B + 19}" text-anchor="middle">${fr(v, 4)}</text>`;
    if (two) s += `<line x1="${px(x0)}" y1="${py(Math.max(x0, y0))}" x2="${px(x1)}" y2="${py(x1)}" stroke="#FF8700" stroke-width="3"/>`;
    else { const N = 160, G = Array.from({ length: N }, (_, i) => (lx ? 10 ** (T(x0, 1) + ((T(x1, 1) - T(x0, 1)) * i) / (N - 1)) : x0 + ((x1 - x0) * i) / (N - 1))), P = evaluate(best.n, [G], N); let pen = false; s += '<path fill="none" stroke="#FF8700" stroke-width="3" d="'; for (let i = 0; i < N; i++) { const ok = Number.isFinite(P[i]) && (!ly || P[i] > 0) && py(P[i]) > -40 && py(P[i]) < h; s += ok ? `${pen ? 'L' : 'M'}${px(G[i]).toFixed(1)} ${py(P[i]).toFixed(1)}` : ''; pen = ok; } s += '"/>'; }
    rows.forEach((r, i) => { const v = two ? pred[i] : X[i]; if (Number.isFinite(v) && (!lx || v > 0)) s += `<circle cx="${px(v)}" cy="${py(y[i])}" r="4.5"/>`; });
    g.innerHTML = s; g.setAttribute('viewBox', `0 0 ${w} ${h}`); $('g-titre').textContent = two ? 'Prédit contre mesuré' : 'Les mesures et la formule';
    $('g-note').textContent = two ? `Chaque point est une mesure. Horizontalement, ${names[k]} prédit ; verticalement, ${names[k]} mesuré. Sur la ligne, la formule tombe juste.` : `Points : mesures. Ligne : formule.${SETS[cur] ? ` Ici, ${SETS[cur].units}.` : ''}${lx ? ' Échelles logarithmiques.' : ''}`;
  }
  $('chercher').onclick = () => { if (busy) { post({ type: 'arreter' }); busy = false; $('chercher').textContent = 'Chercher encore'; return; } if (rows) begin(rows, true); };
  $('humains').onclick = () => { const s = SETS[cur]; if (!s) return; $('loi').textContent = `La loi connue : ${s.law}.`; $('loi').hidden = !$('loi').hidden; $('humains').setAttribute('aria-expanded', !$('loi').hidden); };
  $('lancer').onclick = () => {
    const err = (t) => { $('erreur').textContent = t; }; err('');
    const r = $('saisie').value.trim().split(/\n+/).map((l) => (/[;\t]/.test(l) ? l.split(/[;\t]+/).map((v) => v.trim().replace(',', '.')) : l.trim().split(/\s*,\s*|\s+/)).filter((v) => v !== '').map(Number)); const k = r[0]?.length ?? 0;
    if (r.length < 5) return err(`Il faut au moins 5 mesures, tu en as ${r.length === 1 && !k ? 0 : r.length}.`); if (k < 2 || k > 5) return err('Il faut entre 2 et 5 colonnes.'); const b = r.findIndex((q) => q.length !== k || q.some((v) => !Number.isFinite(v))); if (b >= 0) return err(`La ligne ${b + 1} n’a pas ${k} nombres.`);
    let n = $('noms').value.split(/[,;]/).map((v) => v.trim().slice(0, 12)).filter(Boolean); if (n.length !== k) n = [...'xuvw'.slice(0, k - 1), 'y'];
    names = n.map(esc); cur = 'perso'; mark(); $('question').textContent = `Comment ${n.at(-1)} dépend-il de ${n.slice(0, -1).join(', ')} ?`; $('loi').hidden = true; $('humains').hidden = true; $('formule').textContent = `${n.at(-1)} = ?`; $('formule').className = 'court'; scrollTo({ top: 0 }); begin(r);
  };
  new ResizeObserver(() => on && draw()).observe($('graphe'));
  return { active(v) { on = v; if (v && !started) { started = true; choose('horloge'); } else if (v) draw(); } };
}
