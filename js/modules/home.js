import { DEFAULTS, simulate, signalAt } from '../chem.js';
import { setupCanvas } from '../plot.js';

const ICONS = {
  sep: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="8" width="18" height="8" rx="4"/><circle cx="8" cy="12" r="1.4" fill="currentColor"/><circle cx="13" cy="11" r="1.4" fill="currentColor"/><circle cx="16.5" cy="13" r="1.4" fill="currentColor"/></svg>`,
  col: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><circle cx="10" cy="10" r="1" fill="currentColor"/><circle cx="14.5" cy="11.5" r="1" fill="currentColor"/><circle cx="11.5" cy="14.5" r="1" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>`,
  sim: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18"/><path d="M4 18h2.5c1.2 0 1.8-9 3-9s1.8 9 3 9h1c1.2 0 2-13 3.2-13s2 13 3.3 13"/></svg>`,
  inst: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="3" width="16" height="5" rx="1.5"/><rect x="4" y="10" width="16" height="5" rx="1.5"/><rect x="4" y="17" width="16" height="4" rx="1.5"/><circle cx="8" cy="5.5" r="1" fill="currentColor"/><circle cx="8" cy="12.5" r="1" fill="currentColor"/></svg>`,
  cal: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20h16M4 20V4"/><path d="M6 17L19 6"/><circle cx="8" cy="15.3" r="1.4" fill="currentColor"/><circle cx="12.5" cy="11.5" r="1.4" fill="currentColor"/><circle cx="17" cy="7.7" r="1.4" fill="currentColor"/></svg>`,
  bench: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 3h6M10 3v6l-4.5 9a2 2 0 0 0 1.8 3h9.4a2 2 0 0 0 1.8-3L14 9V3"/></svg>`,
  ts: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.8L2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.8a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 16.5h.01"/></svg>`,
  chem: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>`,
};

const MODULES = [
  { n: 1, icon: 'sep', href: '#separation', title: 'Why separation happens', q: 'Why do two compounds in the same vial come out at different times?', tag: '3D column animation' },
  { n: 2, icon: 'col', href: '#column', title: 'Inside the column', q: 'Why do smaller particles give sharper peaks but higher pressure?', tag: '3D bead + van Deemter' },
  { n: '3–4', icon: 'sim', href: '#simulator', title: 'Chromatogram lab', q: 'Why does more organic make everything elute sooner? What do k, N and resolution measure?', tag: 'Interactive simulator' },
  { n: 5, icon: 'inst', href: '#instrument', title: 'The instrument, part by part', q: 'Why degas? Why a column oven? Why a specific wavelength?', tag: '3D instrument stack' },
  { n: 6, icon: 'cal', title: 'From peak to number', q: 'Why does peak area track concentration, and why run standards?', tag: 'Coming soon' },
  { n: 7, icon: 'bench', title: 'The why behind bench habits', q: 'Why filter, why match the sample solvent, why does pipetting error matter?', tag: 'Coming soon' },
  { n: 8, icon: 'ts', href: '#troubleshooting', title: 'Troubleshooting', q: 'What causes high pressure, tailing, ghost peaks and drifting retention?', tag: '14 diagnostic cards' },
  { n: 9, icon: 'chem', title: 'Connecting it to ChemStation', q: 'What does each method setting change physically?', tag: 'Coming soon' },
];

export function mount(el) {
  el.innerHTML = `
    <section class="hero">
      <div>
        <div class="hero-kicker"><span class="hero-dot"></span> Interactive Reversed-Phase HPLC Lab</div>
        <h1>Learn <em>why</em> HPLC works, not just which buttons to click.</h1>
        <p class="lead">You already know how to run a sample. Explore live 3D columns, porous C18 beads, an interactive chromatogram simulator, a clickable instrument stack, and 14 troubleshooting scenarios — all driven by one shared chemistry model.</p>
        <div class="hero-actions">
          <a href="#simulator" class="btn primary">Open Chromatogram Lab →</a>
          <a href="#separation" class="btn ghost-dark">Start at Module 1</a>
          <a href="#troubleshooting" class="btn ghost-dark">Practice Troubleshooting</a>
        </div>
      </div>
      <div class="hero-canvas-wrap">
        <div class="hero-canvas-head">
          <strong>Live UV 254 nm Detector Sweep</strong>
          <span>C18 · 20→90% ACN · 30 °C</span>
        </div>
        <canvas class="hero-plot" id="heroPlot"></canvas>
      </div>
    </section>

    <div class="grid cards">
      ${MODULES.map((m) => `
        <${m.href ? `a href="${m.href}"` : 'div'} class="card ${m.href ? '' : 'soon'}">
          <div class="card-top">
            <span class="card-icon">${ICONS[m.icon]}</span>
            <span class="num">Module ${m.n}</span>
          </div>
          <h3>${m.title}</h3>
          <p>${m.q}</p>
          <div class="card-foot">
            <span class="tag">${m.tag}</span>
            ${m.href ? '<span class="card-arrow">→</span>' : ''}
          </div>
        </${m.href ? 'a' : 'div'}>`).join('')}
    </div>
    <p class="hint" style="margin-top:22px">All numbers come from simplified textbook equations in <code>js/chem.js</code> with realistic magnitudes. They build physical intuition and are not a substitute for validated lab methods.</p>
  `;

  // Animated live chromatogram sweep in the hero banner.
  const canvas = el.querySelector('#heroPlot');
  const sim = simulate({ ...DEFAULTS, runTime: 15 });
  const T = sim.params.runTime;
  const N = 360;
  const ys = [];
  let yMax = 20;
  for (let i = 0; i <= N; i++) {
    const y = signalAt(sim, (i / N) * T);
    ys.push(y);
    yMax = Math.max(yMax, y);
  }
  yMax *= 1.15;

  let sweep = 0.65; // 0..1 progress
  let raf = 0;
  let last = performance.now();

  function draw(now) {
    raf = requestAnimationFrame(draw);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    sweep = (sweep + dt * 0.085) % 1.18;
    const prog = Math.min(1, sweep);

    const { ctx, w, h } = setupCanvas(canvas);
    const padL = 8, padR = 8, padT = 14, padB = 20;
    const pw = w - padL - padR, ph = h - padT - padB;
    const X = (t) => padL + (t / T) * pw;
    const Y = (y) => h - padB - (y / yMax) * ph;

    ctx.clearRect(0, 0, w, h);

    // Subtle dark grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    for (let t = 0; t <= T; t += 3) {
      ctx.beginPath(); ctx.moveTo(X(t), padT); ctx.lineTo(X(t), h - padB); ctx.stroke();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.font = '10px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(t + 'm', X(t), h - 5);
    }

    const maxIdx = Math.floor(prog * N);
    const curT = prog * T;

    // Colored translucent fills under peaks already swept past
    for (const pk of sim.peaks) {
      if (pk.tR - 3 * pk.sigma > curT) continue;
      const grad = ctx.createLinearGradient(0, Y(pk.height), 0, h - padB);
      grad.addColorStop(0, pk.compound.color + '66');
      grad.addColorStop(1, pk.compound.color + '05');
      ctx.fillStyle = grad;
      ctx.beginPath();
      const tStart = Math.max(0, pk.tR - 4 * pk.sigma);
      const tEnd = Math.min(curT, pk.tR + 4 * pk.sigma);
      ctx.moveTo(X(tStart), h - padB);
      for (let t = tStart; t <= tEnd; t += pk.sigma / 8) {
        ctx.lineTo(X(t), Y(pk.height * Math.exp(-0.5 * ((t - pk.tR) / pk.sigma) ** 2)));
      }
      ctx.lineTo(X(tEnd), h - padB);
      ctx.fill();
    }

    // Glowing cyan signal line
    ctx.save();
    ctx.shadowColor = 'rgba(56, 189, 248, 0.65)';
    ctx.shadowBlur = 8;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= maxIdx; i++) {
      const xx = X((i / N) * T), yy = Y(ys[i]);
      i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
    }
    ctx.stroke();
    ctx.restore();

    // Active sweep head dot
    if (maxIdx > 0 && maxIdx <= N) {
      const hx = X((maxIdx / N) * T), hy = Y(ys[maxIdx]);
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(hx, hy, 3.2, 0, Math.PI * 2); ctx.fill();
    }

    // Peak labels once apex is swept
    ctx.font = '600 10px system-ui'; ctx.textAlign = 'center';
    for (const pk of sim.peaks) {
      if (pk.tR > curT) continue;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(pk.compound.name, X(pk.tR), Math.max(padT + 8, Y(signalAt(sim, pk.tR)) - 7));
    }
  }

  raf = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(raf);
}
