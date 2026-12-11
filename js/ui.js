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
