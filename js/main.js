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

// Right after an update, a browser can hold a mix of old and new files, and the page fails to load.
// Fetch every file again, skipping the cache, and reload once. If that does not help, say so.
const RETRY = 'elfhplc_retry';
async function recover(err) {
  console.warn('Page failed to load:', err);
  if (!sessionStorage.getItem(RETRY)) {
    sessionStorage.setItem(RETRY, '1');
    view.innerHTML = '<p class="lead">Getting the latest version…</p>';
    const files = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin));
    await Promise.allSettled([...new Set(files)].map((u) => fetch(u, { cache: 'reload' })));
    location.reload();
    return;
  }
  sessionStorage.removeItem(RETRY);
  view.innerHTML = '<h1>This page did not load</h1><p class="lead">Check your connection, then try again.</p><p><button class="btn primary" id="again">Try again</button></p>';
  view.querySelector('#again').addEventListener('click', () => location.reload());
}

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
  let mod, glossary;
  try {
    [mod, glossary] = await Promise.all([load(), import('./glossary.js')]);
    sessionStorage.removeItem(RETRY);
  } catch (err) {
    if (seq === renderSeq) await recover(err);
    return;
  }
  if (seq !== renderSeq) return; // superseded by a newer navigation
  window.scrollTo(0, 0); // before mount, so a module can scroll to the setting a link asked for
  cleanup = mod.mount(view) || null;
  glossary.mountGlossary(view, name);
}

window.addEventListener('hashchange', render);
render();
