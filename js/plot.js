// Size a canvas for crisp drawing on high-DPI screens. Returns a context in CSS pixels.
export function setupCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(200, rect.width), h = Math.max(40, rect.height);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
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

// Text with a background-colored halo, so labels stay readable over lines.
export function haloText(ctx, text, x, y, bg = '#ffffff') {
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = bg;
  ctx.strokeText(text, x, y);
  ctx.restore();
  ctx.fillText(text, x, y);
}

// Label peaks without covering a taller neighbor or another label.
// items: [{ text, x, y, color }] where (x, y) is the peak top in canvas pixels.
export function drawPeakLabels(ctx, items, { left, right, top, bg = '#ffffff' }) {
  const list = [...items].sort((a, b) => a.x - b.x);
  const placed = [];
  ctx.textAlign = 'left';
  list.forEach((it, i) => {
    const w = ctx.measureText(it.text).width;
    let lx = it.x - w / 2;
    const y0 = Math.max(top + 10, it.y - 7);
    const next = list[i + 1], prev = list[i - 1];
    if (next && next.y < y0 && next.x - 6 < lx + w) lx = next.x - 6 - w;
    if (prev && prev.y < y0 && prev.x + 6 > lx) lx = prev.x + 6;
    lx = Math.min(right - w, Math.max(left, lx));
    let y = y0;
    const hits = () => placed.some((q) => lx < q.x + q.w + 4 && q.x < lx + w + 4 && Math.abs(q.y - y) < 12);
    while (hits() && y - 12 > top) y -= 12;
    while (hits() && y < y0 + 60) y += 12;
    placed.push({ x: lx, y, w });
    ctx.fillStyle = it.color;
    haloText(ctx, it.text, lx, y, bg);
  });
}
