import { Renderer } from './rendu.js';
import * as K from './kerr.js';

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const m = Math.hypot(...v); return v.map((q) => q / m); };
// Sagittarius A* : 4,3 millions de Soleils. GM/c² = 6,35 millions de km ; GM/c³ = 21,2 s.
const KM = 6.35, SEC = 21.2;
const fr = (v, d = 1) => v.toLocaleString('fr', { minimumFractionDigits: d, maximumFractionDigits: d });

export function voir($) {
  const cv = $('trou'); let R = null; try { R = new Renderer(cv); } catch { $('absent').hidden = false; }
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const S = { a: 0.9, temp: 6500, disque: 'vrai', ciel: 0, r: 27, th: 1.42, ph: 0.4, yaw: 0, pitch: 0, on: false, fall: null, scale: 0.4, time: 3, dirty: true };
  const say = (t) => { if ($('mot').textContent !== t) $('mot').textContent = t; };

  /* ---------- Caméra ---------- */
  function camera() {
    const f = S.fall; let pos, u;
    if (f) { pos = [f.s[1], f.s[2], f.s[3]]; const F = K.field(...pos, S.a), p = f.s.slice(4), P = F.l[1] * p[1] + F.l[2] * p[2] + F.l[3] * p[3] - p[0]; u = [-p[0] + F.f * P, p[1] - F.f * P * F.l[1], p[2] - F.f * P * F.l[2], p[3] - F.f * P * F.l[3]]; }
    else { pos = [S.r * Math.sin(S.th) * Math.cos(S.ph), S.r * Math.sin(S.th) * Math.sin(S.ph), S.r * Math.cos(S.th)]; u = K.hover(pos, S.a); }
    let F0 = unit(pos.map((v) => -v)), R0 = unit(cross(F0, [0, 0, 1])), U0 = cross(R0, F0);
    const cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), cp = Math.cos(S.pitch), sp = Math.sin(S.pitch), F1 = F0.map((v, i) => v * cy + R0[i] * sy), R1 = R0.map((v, i) => v * cy - F0[i] * sy);
    const F2 = F1.map((v, i) => v * cp + U0[i] * sp), U2 = U0.map((v, i) => v * cp - F1[i] * sp), e = K.frame(pos, u, [F2, R1, U2], S.a);
    return { pos, e: [e[0], e[2], e[3], e[1]], fov: f ? 1.25 : 0.86 };
  }
  function infos() {
    const p = S.fall ? [S.fall.s[1], S.fall.s[2], S.fall.s[3]] : camera().pos, r = K.radius(...p, S.a), rh = K.horizon(S.a);
    $('i-dist').textContent = `${fr(r * KM, 0)} millions de km`;
    if (S.fall) { $('i-temps').textContent = `${fr((S.fall.tau * SEC) / 60, 1)} min`; $('i-temps-l').textContent = 'de chute à ta montre'; return r / rh; }
    const m = 60 * Math.sqrt(1 - K.field(...p, S.a).f); $('i-temps').textContent = `${Math.floor(m)} min ${String(Math.floor((m % 1) * 60)).padStart(2, '0')} s`; $('i-temps-l').textContent = 'ici, pour 1 h au loin'; return r / rh;
  }

  /* ---------- Chute ---------- */
  function drop() {
    if (S.fall) { S.fall = null; S.yaw = S.pitch = 0; $('tomber').textContent = 'Tomber dedans'; say(TIPS[S.disque]); S.dirty = true; return; }
    S.r = Math.min(S.r, 16); const { pos } = camera(), F = K.field(...pos, S.a); S.yaw = S.pitch = 0;
    S.fall = { s: Float64Array.from([0, ...pos, ...K.lower(F, K.hover(pos, S.a))]), tau: 0, end: 0 }; $('tomber').textContent = 'Remonter'; say('Tu lâches tout. Tu ne sens rien : en chute libre, on flotte. Glisse pour regarder autour.');
  }
  function advance(dt) {
    const f = S.fall, inner = 1 - Math.sqrt(1 - S.a * S.a), stop = Math.max(0.3, inner * 1.12); let r = K.radius(f.s[1], f.s[2], f.s[3], S.a);
    if (f.end) { f.end += dt; if (f.end > 5) drop(); return; }
    let d = dt * 0.27 * Math.max(r, 0.8); while (d > 1e-9 && r > stop) { const h = Math.min(d, 0.01 * r); K.step(f.s, S.a, h); f.tau += h; d -= h; r = K.radius(f.s[1], f.s[2], f.s[3], S.a); }
    const rh = K.horizon(S.a);
    if (r <= stop) { f.end = 0.01; say(S.a < 0.1 ? 'Le calcul s’arrête ici : plus loin, la courbure devient infinie.' : 'Le calcul s’arrête au second horizon. Au-delà, plus personne ne sait.'); }
    else if (r < rh) say('Horizon franchi. Rien ne l’a signalé. Tu vois encore le ciel, mais plus personne ne peut te voir.');
    else if (r < rh * 1.6) say('Plus qu’un instant avant l’horizon.');
  }

  /* ---------- Image ---------- */
  let last = 0, slow = 0, fast = 0, eye = 1, count = 0;
  function frame(t) {
    if (!S.on) return; requestAnimationFrame(frame); if (!R || document.hidden) { last = t; return; }
    const dt = Math.min(0.1, (t - last) / 1000 || 0.016); last = t;
    if (S.fall) { advance(dt); S.dirty = true; } if (!still) { S.time += dt * 1.6; S.dirty = true; } if (!S.dirty) return; S.dirty = false;
    // Résolution : elle s'adapte à la puissance de la carte graphique.
    if (dt > 0.055) { slow++; fast = 0; } else if (dt < 0.024) { fast++; slow = 0; } else slow = fast = 0;
    if (slow > 3 && S.scale > 0.2) { S.scale = Math.max(0.2, S.scale * Math.max(0.6, Math.sqrt(0.04 / dt))); slow = 0; } if (fast > 50 && S.scale < 1) { S.scale = Math.min(1, S.scale * 1.12); fast = 0; }
    const k = Math.min(devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * k), h = Math.round(cv.clientHeight * k); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const c = camera(), low = still ? 0.5 : S.scale, fade = S.fall?.end ? Math.max(0, 1 - S.fall.end / 1.5) : 1;
    R.draw(c, { scale: Math.min(1, Math.max(low, 170 / Math.min(w, h))), bloom: S.fall ? 0.25 : 0.42, temp: S.disque === 'cinema' ? 4500 : S.temp, time: S.time, sky: S.disque === 'anneaux' ? 2 : S.ciel, disk: S.disque !== 'sans', rings: S.disque === 'anneaux', cine: S.disque === 'cinema', eta: S.disque === 'anneaux' ? 0.1 : 0.14, steps: S.disque === 'anneaux' ? 240 : 170, expo: fade * eye });
    if (S.fall) { if (count++ % 4 === 0) { const l = R.meter(), want = Math.min(1, Math.max(0.03, 0.55 / Math.max(l, 1e-3))); eye += (want - eye) * Math.min(1, dt * 14); } } else if (eye < 1) { eye = Math.min(1, eye + dt * 1.5); S.dirty = true; }
    infos();
  }

  /* ---------- Commandes ---------- */
  const TIPS = {
    vrai: 'À gauche, la matière fonce vers toi : elle paraît plus blanche et bien plus brillante.',
    cinema: 'La version de cinéma : on retire l’effet Doppler pour avoir une image symétrique.',
    anneaux: 'En orange, la lumière qui a fait un demi-tour. La fine ligne claire en a fait au moins deux.',
    sans: 'Sans disque, il ne reste que la lumière du ciel, tordue par la gravité.',
  };
  const group = (id, list, get, set) => { $(id).innerHTML = list.map(([v, l]) => `<button type="button" data-v="${v}">${l}</button>`).join(''); const up = () => { for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === String(get())); }; $(id).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; set(b.dataset.v); up(); S.dirty = true; }; up(); };
  group('c-disque', [['vrai', 'Réel'], ['cinema', 'Cinéma'], ['anneaux', 'Anneaux de photons'], ['sans', 'Aucun']], () => S.disque, (v) => { S.disque = v; if (!S.fall) say(TIPS[v]); });
  group('c-ciel', [['0', 'Étoiles'], ['1', 'Damier']], () => S.ciel, (v) => { S.ciel = +v; });
  const spin = () => { S.a = +$('spin').value; R?.setSpin(S.a); $('o-spin').textContent = S.a < 0.0005 ? 'à l’arrêt' : `${fr(S.a * 100, S.a > 0.99 ? 1 : 0)} % du maximum`; S.dirty = true; }, temp = () => { S.temp = +$('temp').value; $('o-temp').textContent = `${fr(S.temp, 0)} K`; S.dirty = true; };
  $('spin').oninput = () => { if (S.fall) drop(); spin(); }; $('temp').oninput = temp; spin(); temp(); say(TIPS.vrai);
  $('tomber').onclick = drop; $('ouvrir').onclick = () => { const h = ($('reglages').hidden = !$('reglages').hidden); $('ouvrir').setAttribute('aria-expanded', !h); $('ouvrir').textContent = h ? 'Régler' : 'Fermer'; };
  const pts = new Map(); let pinch = 0; const zoom = (k) => { if (!S.fall) { S.r = Math.min(60, Math.max(5, S.r * k)); S.dirty = true; } };
  const turn = (dx, dy) => { const s = 3.2 / Math.min(cv.clientWidth, cv.clientHeight); if (S.fall) { S.yaw -= dx * s * 0.6; S.pitch = Math.max(-1.4, Math.min(1.4, S.pitch + dy * s * 0.6)); } else { S.ph -= dx * s; S.th = Math.max(0.08, Math.min(Math.PI - 0.08, S.th - dy * s)); } S.dirty = true; };
  cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; };
  cv.onpointermove = (e) => { const p = pts.get(e.pointerId); if (!p) return; const q = [e.clientX, e.clientY]; if (pts.size === 1) turn(q[0] - p[0], q[1] - p[1]); pts.set(e.pointerId, q); if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; } };
  cv.onpointerup = cv.onpointercancel = (e) => { pts.delete(e.pointerId); pinch = 0; };
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  cv.onkeydown = (e) => { const k = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -30], ArrowDown: [0, 30] }[e.key]; if (k) turn(...k); else if (e.key === '+') zoom(0.9); else if (e.key === '-') zoom(1.1); else return; e.preventDefault(); };
  return { step: (dt) => advance(dt), infos, active(on) { const was = S.on; S.on = on; S.dirty = true; if (on && !was) { last = performance.now(); requestAnimationFrame(frame); } }, S };
}
