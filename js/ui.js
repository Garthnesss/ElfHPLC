// On a phone the yellow box is off screen while you use a control, so it moves to just under that control.
// On wide screens it stays home.
export function followControl(box, controls) {
  const home = document.createComment('why');
  box.before(home);
  const goHome = () => { if (box.previousSibling !== home) home.after(box); };
  const follow = (e) => {
    const row = e.target.closest?.('[data-wrap], .ctl-row');
    if (!row || !window.matchMedia('(max-width: 900px)').matches) { goHome(); return; }
    if (row.nextSibling !== box) row.after(box);
  };
  controls.addEventListener('input', follow);
  controls.addEventListener('click', (e) => { if (e.target.closest('.seg button')) follow(e); });
  const onResize = () => { if (window.innerWidth > 900) goHome(); };
  window.addEventListener('resize', onResize);
  return { goHome, stop: () => window.removeEventListener('resize', onResize) };
}

// Paint a live gradient fill track on range inputs so slider position reads at a glance.
export function syncRangeFill(input) {
  if (!input || input.type !== 'range') return;
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  const val = Number(input.value || 0);
  const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  input.style.setProperty('--fill', `${pct.toFixed(1)}%`);
}

export function syncAllRanges(root) {
  for (const r of root.querySelectorAll('input[type="range"]')) syncRangeFill(r);
}
