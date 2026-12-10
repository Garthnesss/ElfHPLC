// Tiny hash router. Each module exports mount(el) and may return a cleanup function.
const routes = {
  home: () => import('./modules/home.js'),
  separation: () => import('./modules/separation3d.js'),
  column: () => import('./modules/column.js'),
  simulator: () => import('./modules/simulator.js'),
  instrument: () => import('./modules/instrument3d.js'),
  troubleshooting: () => import('./modules/troubleshooting.js'),
};

const view = document.getElementById('view');
const nav = document.getElementById('nav');
const menuBtn = document.querySelector('.menu-btn');
let cleanup = null;

menuBtn.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menuBtn.setAttribute('aria-expanded', String(open));
});

async function render() {
  const name = (location.hash.slice(1) || 'home').split('?')[0];
  const load = routes[name] || routes.home;
  if (typeof cleanup === 'function') cleanup();
  cleanup = null;
  view.innerHTML = '';
  nav.classList.remove('open');
  for (const a of nav.querySelectorAll('a')) a.classList.toggle('active', a.getAttribute('href') === '#' + name);
  const mod = await load();
  cleanup = mod.mount(view) || null;
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', render);
render();
