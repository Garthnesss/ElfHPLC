import { DEFAULTS, simulate, signalAt } from '../chem.js';
import { setupCanvas, drawPeakLabels } from '../plot.js';
import { syncRangeFill } from '../ui.js';

const ART = {
  sep: `<svg viewBox="0 0 280 82" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="aSep" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#38bdf8" stop-opacity=".18"/><stop offset="100%" stop-color="#38bdf8" stop-opacity=".04"/></linearGradient></defs>
    <line x1="16" y1="41" x2="48" y2="41" stroke="#64748b" stroke-width="3"/>
    <line x1="232" y1="41" x2="264" y2="41" stroke="#64748b" stroke-width="3"/>
    <rect x="44" y="21" width="192" height="40" rx="10" fill="url(#aSep)" stroke="#38bdf8" stroke-opacity=".55" stroke-width="1.5"/>
    <rect x="40" y="18" width="10" height="46" rx="3" fill="#94a3b8"/><rect x="230" y="18" width="10" height="46" rx="3" fill="#94a3b8"/>
    <circle cx="88" cy="34" r="4" fill="#f3a712"/><circle cx="96" cy="48" r="3.5" fill="#f3a712"/><circle cx="82" cy="45" r="3" fill="#f3a712"/>
    <circle cx="145" cy="36" r="4" fill="#2a9d8f"/><circle cx="154" cy="47" r="3.5" fill="#2a9d8f"/><circle cx="139" cy="49" r="3" fill="#2a9d8f"/>
    <circle cx="198" cy="35" r="4" fill="#e4572e"/><circle cx="207" cy="46" r="3.5" fill="#e4572e"/><circle cx="192" cy="48" r="3" fill="#e4572e"/>
  </svg>`,
  col: `<svg viewBox="0 0 280 82" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="86" cy="41" r="24" fill="#1e293b" stroke="#2dd4bf" stroke-width="2" stroke-dasharray="3 3"/>
    <circle cx="86" cy="41" r="18" fill="#0f172a" stroke="#5eead4" stroke-opacity=".4"/>
    <circle cx="80" cy="36" r="3" fill="#f59e0b"/><circle cx="92" cy="46" r="2.6" fill="#f59e0b"/>
    <circle cx="52" cy="33" r="2.5" fill="#38bdf8"/><circle cx="120" cy="48" r="2.5" fill="#38bdf8"/>
    <path d="M148 64 Q168 18 192 48 T260 22" stroke="#2dd4bf" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <circle cx="188" cy="45" r="4.5" fill="#2dd4bf" stroke="#fff" stroke-width="1.5"/>
  </svg>`,
  sim: `<svg viewBox="0 0 280 82" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M18 66 L54 66 C62 66 66 36 72 36 C78 36 82 66 90 66 L104 66 C112 66 117 20 124 20 C131 20 136 66 144 66 L160 66 C168 66 174 30 181 30 C188 30 194 66 202 66 L216 66 C224 66 230 14 238 14 C246 14 252 66 262 66" stroke="#38bdf8" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M18 66 L262 18" stroke="#94a3b8" stroke-opacity=".45" stroke-width="1.3" stroke-dasharray="4 4"/>
    <circle cx="72" cy="36" r="3" fill="#e4572e"/><circle cx="124" cy="20" r="3" fill="#2a9d8f"/><circle cx="181" cy="30" r="3" fill="#f3a712"/><circle cx="238" cy="14" r="3" fill="#a855f7"/>
  </svg>`,
  inst: `<svg viewBox="0 0 280 82" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="88" y="10" width="104" height="14" rx="3" fill="#1e293b" stroke="#a78bfa" stroke-width="1.4"/>
    <rect x="88" y="28" width="104" height="14" rx="3" fill="#1e293b" stroke="#fb7185" stroke-width="1.4"/>
    <rect x="88" y="46" width="104" height="14" rx="3" fill="#1e293b" stroke="#fbbf24" stroke-width="1.4"/>
    <rect x="88" y="64" width="104" height="12" rx="3" fill="#1e293b" stroke="#34d399" stroke-width="1.4"/>
    <path d="M74 70 L74 17 L88 17" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="3 3"/>
    <circle cx="100" cy="17" r="2.2" fill="#a78bfa"/><circle cx="100" cy="35" r="2.2" fill="#fb7185"/><circle cx="100" cy="53" r="2.2" fill="#fbbf24"/><circle cx="100" cy="70" r="2.2" fill="#34d399"/>
  </svg>`,
  ts: `<svg viewBox="0 0 280 82" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M18 64 L64 64 C70 64 74 28 80 28 C86 28 94 64 114 64 L132 64 L136 14 L140 64 L172 64 C178 64 182 32 188 32 C192 32 194 46 198 34 C202 22 208 64 218 64 L262 64" stroke="#fb923c" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <path d="M18 64 L64 64 C70 64 74 30 80 30 C86 30 90 64 96 64 L172 64 C178 64 182 32 188 32 C194 32 198 64 204 64 L262 64" stroke="#94a3b8" stroke-opacity=".4" stroke-width="1.3" stroke-dasharray="4 4"/>
    <circle cx="136" cy="14" r="3.5" fill="#f97316"/>
  </svg>`,
  cal: `<svg viewBox="0 0 280 82" fill="none" xmlns="http://www.w3.org/2000/svg">
    <line x1="48" y1="68" x2="238" y2="68" stroke="#475569" stroke-width="1.5"/>
    <line x1="48" y1="14" x2="48" y2="68" stroke="#475569" stroke-width="1.5"/>
    <line x1="52" y1="64" x2="226" y2="16" stroke="#10b981" stroke-width="2.2"/>
    <circle cx="72" cy="58" r="3.5" fill="#34d399"/><circle cx="106" cy="49" r="3.5" fill="#34d399"/><circle cx="144" cy="39" r="3.5" fill="#34d399"/><circle cx="186" cy="27" r="3.5" fill="#34d399"/><circle cx="220" cy="18" r="3.5" fill="#34d399"/>
    <circle cx="162" cy="34" r="4.5" fill="#f59e0b" stroke="#fff" stroke-width="1.5"/>
  </svg>`,
  bench: `<svg viewBox="0 0 280 82" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="28" y="16" width="102" height="50" rx="6" fill="#0f172a" stroke="#10b981" stroke-opacity=".5"/>
    <path d="M38 56 L58 56 C62 56 64 28 68 28 C72 28 74 56 78 56 L120 56" stroke="#34d399" stroke-width="2" fill="none"/>
    <rect x="150" y="16" width="102" height="50" rx="6" fill="#0f172a" stroke="#f59e0b" stroke-opacity=".5"/>
    <path d="M160 56 L176 56 L180 34 L184 44 L188 26 L194 56 L242 56" stroke="#fbbf24" stroke-width="2" fill="none"/>
  </svg>`,
  chem: `<svg viewBox="0 0 280 82" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="36" y="16" width="60" height="50" rx="5" fill="#1e293b" stroke="#6366f1"/>
    <rect x="110" y="16" width="60" height="50" rx="5" fill="#1e293b" stroke="#818cf8"/>
    <rect x="184" y="16" width="60" height="50" rx="5" fill="#1e293b" stroke="#a5b4fc"/>
    <line x1="96" y1="41" x2="110" y2="41" stroke="#818cf8" stroke-width="2"/>
    <line x1="170" y1="41" x2="184" y2="41" stroke="#818cf8" stroke-width="2"/>
    <circle cx="66" cy="41" r="6" fill="#6366f1"/><circle cx="140" cy="41" r="6" fill="#818cf8"/><circle cx="214" cy="41" r="6" fill="#a5b4fc"/>
  </svg>`,
  flow: `<svg viewBox="0 0 280 82" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="30" y="24" width="32" height="34" rx="4" fill="#1e293b" stroke="#a855f7"/>
    <rect x="92" y="20" width="96" height="42" rx="10" fill="#0f172a" stroke="#38bdf8" stroke-opacity=".6"/>
    <rect x="218" y="24" width="32" height="34" rx="4" fill="#1e293b" stroke="#38bdf8"/>
    <line x1="62" y1="41" x2="92" y2="41" stroke="#c084fc" stroke-width="5"/>
    <line x1="188" y1="41" x2="218" y2="41" stroke="#c084fc" stroke-opacity=".35" stroke-width="5"/>
    <circle cx="125" cy="36" r="4" fill="#2a9d8f"/><circle cx="145" cy="44" r="4" fill="#2a9d8f"/><circle cx="160" cy="35" r="4" fill="#2a9d8f"/>
  </svg>`,
};

const MODULES = [
  { n: 1, art: 'sep', accent: '#0ea5e9', href: '#separation', title: 'Why separation happens', q: 'Why do two compounds in the same vial come out at different times?', tag: '3D column + quiz' },
  { n: 2, art: 'col', accent: '#0d9488', href: '#column', title: 'Inside the column', q: 'Why do smaller particles give sharper peaks but higher pressure?', tag: '3D bead + quiz' },
  { n: '3–4', art: 'sim', accent: '#2563eb', href: '#simulator', title: 'Chromatogram lab', q: 'Why does more organic make everything elute sooner? What do k, N and resolution measure?', tag: 'Simulator + challenges' },
  { n: 5, art: 'inst', accent: '#7c3aed', href: '#instrument', title: 'The instrument, part by part', q: 'Why degas? Why a column oven? Why a specific wavelength?', tag: '3D stack + quiz' },
  { n: '5B', art: 'flow', accent: '#a855f7', href: '#flowcell', title: '3D UV Flow Cell', q: 'How do molecules dim the UV beam to create an absorbance peak?', tag: '3D Beer–Lambert lab' },
  { n: 6, art: 'cal', accent: '#10b981', href: '#calibration', title: 'From peak to number', q: 'Why does peak area track concentration, and why run standards?', tag: 'Calibration + integration' },
  { n: 7, art: 'bench', accent: '#059669', href: '#bench', title: 'The why behind bench habits', q: 'Why filter, why degas, why match the sample solvent, why equilibrate?', tag: 'Side-by-side lab' },
  { n: 8, art: 'ts', accent: '#ea580c', href: '#troubleshooting', title: 'Troubleshooting', q: 'What causes high pressure, tailing, ghost peaks and drifting retention?', tag: '14 diagnostic cards' },
  { n: 9, art: 'chem', accent: '#6366f1', href: '#chemstation', title: 'Connecting it to ChemStation', q: 'What does each method and integration setting change physically?', tag: 'Method map + integrator' },
];

export function mount(el) {
  el.innerHTML = `
    <section class="hero">
      <div>
        <div class="hero-kicker"><span class="hero-dot"></span> Interactive Reversed-Phase HPLC Lab</div>
        <h1>Learn <em>why</em> HPLC works, not just which buttons to click.</h1>
        <p class="lead">You already know how to run a sample. Explore live 3D columns, porous C18 beads, an interactive chromatogram simulator, a clickable instrument stack, and 14 troubleshooting scenarios — all driven by one shared chemistry model.</p>
        <div class="hero-actions">
          <a href="#separation" class="btn primary">Start at Module 1 →</a>
          <a href="#simulator" class="btn ghost-dark">Open Chromatogram Lab</a>
          <a href="#troubleshooting" class="btn ghost-dark">Practice Troubleshooting</a>
        </div>
      </div>
      <div class="hero-canvas-wrap">
        <div class="hero-canvas-head">
          <strong><span class="hero-dot"></span> Live UV 254 nm Detector</strong>
          <span id="heroMeta">C18 · 45% ACN · 30 °C</span>
        </div>
        <canvas class="hero-plot" id="heroPlot"></canvas>
        <div class="hero-mini-ctl">
          <span>Try it — % Organic (ACN)</span>
          <input type="range" id="heroPct" min="25" max="75" step="1" value="45">
          <span class="hero-mini-val" id="heroPctVal">45% ACN</span>
        </div>
      </div>
    </section>

    <div class="grid cards">
      ${MODULES.map((m) => `
        <${m.href ? `a href="${m.href}"` : 'div'} class="card ${m.href ? '' : 'soon'}" style="--c:${m.accent}">
          <div class="card-art">${ART[m.art]}</div>
          <div class="card-body">
            <div class="card-top"><span class="num">Module ${m.n}</span></div>
            <h3>${m.title}</h3>
            <p>${m.q}</p>
            <div class="card-foot">
              <span class="tag">${m.tag}</span>
              ${m.href ? '<span class="card-arrow">→</span>' : ''}
            </div>
          </div>
        </${m.href ? 'a' : 'div'}>`).join('')}
    </div>
    <p class="hint" style="margin-top:22px">All numbers come from simplified textbook equations in <code>js/chem.js</code> with realistic magnitudes. They build physical intuition and are not a substitute for validated lab methods.</p>
  `;

  const canvas = el.querySelector('#heroPlot');
  const pctEl = el.querySelector('#heroPct');
  const pctVal = el.querySelector('#heroPctVal');
  const metaEl = el.querySelector('#heroMeta');

  let sim = null;
  let ys = [];
  let yMax = 20;
  const N = 360;
  const T = 16;

  function recompute() {
    const pctB = Number(pctEl.value);
    syncRangeFill(pctEl);
    pctVal.textContent = `${pctB}% ACN`;
    metaEl.textContent = `C18 · ${pctB}% ACN isocratic · 30 °C`;
    sim = simulate({ ...DEFAULTS, mode: 'isocratic', pctB, runTime: T });
    ys = [];
    yMax = 25;
    for (let i = 0; i <= N; i++) {
      const y = signalAt(sim, (i / N) * T);
      ys.push(y);
      yMax = Math.max(yMax, y);
    }
    yMax *= 1.18;
  }

  recompute();
  pctEl.addEventListener('input', recompute);

  let sweep = 0.78;
  let raf = 0;
  let last = performance.now();

  function draw(now) {
    raf = requestAnimationFrame(draw);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    sweep = (sweep + dt * 0.09) % 1.15;
    const prog = Math.min(1, sweep);

    const { ctx, w, h } = setupCanvas(canvas);
    const padL = 8, padR = 8, padT = 16, padB = 20;
    const pw = w - padL - padR, ph = h - padT - padB;
    const X = (t) => padL + (t / T) * pw;
    const Y = (y) => h - padB - (y / yMax) * ph;

    ctx.clearRect(0, 0, w, h);

    // Subtle oscilloscope grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    for (let t = 0; t <= T; t += 4) {
      ctx.beginPath(); ctx.moveTo(X(t), padT); ctx.lineTo(X(t), h - padB); ctx.stroke();
      ctx.fillStyle = 'rgba(203, 213, 225, 0.9)';
      ctx.font = '10px system-ui'; ctx.textAlign = 'center';
      ctx.textAlign = t === 0 ? 'left' : t === T ? 'right' : 'center';
      ctx.fillText(t ? `${t} min` : '0', X(t), h - 5);
    }

    // Always-visible translucent colored fills under all eluted peaks so hero is always rich!
    for (const pk of sim.peaks) {
      if (!pk.eluted) continue;
      const grad = ctx.createLinearGradient(0, Y(pk.height), 0, h - padB);
      grad.addColorStop(0, pk.compound.color + '70');
      grad.addColorStop(1, pk.compound.color + '05');
      ctx.fillStyle = grad;
      const tStart = Math.max(0, pk.tR - 4 * pk.sigma);
      const tEnd = Math.min(T, pk.tR + 4 * pk.sigma);
      ctx.beginPath();
      ctx.moveTo(X(tStart), h - padB);
      for (let t = tStart; t <= tEnd; t += Math.max(pk.sigma / 8, 0.01)) {
        ctx.lineTo(X(t), Y(pk.height * Math.exp(-0.5 * ((t - pk.tR) / pk.sigma) ** 2)));
      }
      ctx.lineTo(X(tEnd), h - padB);
      ctx.fill();
    }

    // Subtle full trace underneath
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const xx = X((i / N) * T), yy = Y(ys[i]);
      i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
    }
    ctx.stroke();

    // Glowing active sweep segment
    const maxIdx = Math.floor(prog * N);
    ctx.save();
    ctx.shadowColor = 'rgba(56, 189, 248, 0.75)';
    ctx.shadowBlur = 9;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i <= maxIdx; i++) {
      const xx = X((i / N) * T), yy = Y(ys[i]);
      i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
    }
    ctx.stroke();
    ctx.restore();

    if (maxIdx > 0 && maxIdx <= N) {
      const hx = X((maxIdx / N) * T), hy = Y(ys[maxIdx]);
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(hx, hy, 3.2, 0, Math.PI * 2); ctx.fill();
    }

    // Peak labels
    ctx.font = '600 10px system-ui';
    drawPeakLabels(ctx, sim.peaks.filter((pk) => pk.eluted).map((pk) => ({
      text: pk.compound.name, x: X(pk.tR), y: Y(signalAt(sim, pk.tR)), color: '#e2e8f0',
    })), { left: 4, right: w - 4, top: padT - 6, bg: '#070b16' });
  }

  raf = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(raf);
}
