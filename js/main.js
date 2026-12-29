import { mountGlossary } from './glossary.js';

// Tiny hash router. Each module exports mount(el) and may return a cleanup function.
const routes = {
  home: () => import('./modules/home.js'),
  separation: () => import('./modules/separation3d.js'),
  column: () => import('./modules/column.js'),
  simulator: () => import('./modules/simulator.js'),
  instrument: () => import('./modules/instrument3d.js'),
  calibration: () => import('./modules/calibration.js'),
  bench: () => import('./modules/bench.js'),
  troubleshooting: () => import('./modules/troubleshooting.js'),
  chemstation: () => import('./modules/chemstation.js'),
  flowcell: () => import('./modules/flowcell3d.js'),
};

const view = document.getElementById('view');
const nav = document.getElementById('nav');
const menuBtn = document.querySelector('.menu-btn');
let cleanup = null;
let renderSeq = 0;

menuBtn.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menuBtn.setAttribute('aria-expanded', String(open));
});

async function render() {
  const seq = ++renderSeq;
  const name = (location.hash.slice(1) || 'home').split('?')[0];
  const load = routes[name] || routes.home;
  if (typeof cleanup === 'function') cleanup();
  cleanup = null;
  view.innerHTML = '';
  nav.classList.remove('open');
  menuBtn.setAttribute('aria-expanded', 'false');
  for (const a of nav.querySelectorAll('a')) a.classList.toggle('active', a.getAttribute('href') === '#' + name);
  const mod = await load();
  if (seq !== renderSeq) return; // superseded by a newer navigation
  window.scrollTo(0, 0); // before mount, so a module can scroll to the setting a link asked for
  cleanup = mod.mount(view) || null;
  mountGlossary(view, name);
}

window.addEventListener('hashchange', render);
render();
