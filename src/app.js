import { voir } from './voir.js';
import { trouver } from './trouver.js';
const $ = (id) => document.getElementById(id);
const V = voir($), T = trouver($);
function route() {
  const t = location.hash === '#trouver'; document.body.classList.toggle('clair', t); $('vue-trouver').hidden = !t; $('vue-voir').hidden = t;
  $('logo').src = `icones/logo-${t ? 'noir' : 'blanc'}.svg`; $('nav-voir').toggleAttribute('aria-current', !t); $('nav-trouver').toggleAttribute('aria-current', t);
  V.active(!t); T.active(t); scrollTo(0, 0);
}
addEventListener('hashchange', route); route();
globalThis.chute = { voir: V, trouver: T }; // pour explorer depuis la console
