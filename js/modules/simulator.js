import { simulate, signalAt, phiProgram, DEFAULTS, SOLVENTS } from '../chem.js';
import { setupCanvas } from '../plot.js';

const CONTROLS = [
  { group: 'Mobile phase' },
  { key: 'mode', label: 'Elution', type: 'seg', options: [['isocratic', 'Isocratic'], ['gradient', 'Gradient']] },
  { key: 'solvent', label: 'Organic solvent (B)', type: 'seg', options: [['ACN', 'Acetonitrile'], ['MeOH', 'Methanol']] },
  { key: 'pctB', label: '% organic', type: 'range', min: 5, max: 95, step: 1, unit: '%', show: (p) => p.mode === 'isocratic' },
  { key: 'gradStart', label: 'Gradient start', type: 'range', min: 5, max: 95, step: 1, unit: '%', show: (p) => p.mode === 'gradient' },
  { key: 'gradEnd', label: 'Gradient end', type: 'range', min: 5, max: 100, step: 1, unit: '%', show: (p) => p.mode === 'gradient' },
  { key: 'gradTime', label: 'Gradient time', type: 'range', min: 2, max: 40, step: 1, unit: ' min', show: (p) => p.mode === 'gradient' },
  { key: 'pH', label: 'pH of the water (A)', type: 'range', min: 2, max: 8, step: 0.1, unit: '' },
  { group: 'Pump and column' },
  { key: 'flow', label: 'Flow rate', type: 'range', min: 0.1, max: 3, step: 0.05, unit: ' mL/min' },
  { key: 'length', label: 'Column length', type: 'select', options: [[50, '50 mm'], [100, '100 mm'], [150, '150 mm'], [250, '250 mm']] },
  { key: 'id', label: 'Column inner diameter', type: 'select', options: [[2.1, '2.1 mm'], [3.0, '3.0 mm'], [4.6, '4.6 mm']] },
  { key: 'dp', label: 'Particle size', type: 'select', options: [[1.8, '1.8 µm'], [2.7, '2.7 µm'], [3.5, '3.5 µm'], [5, '5 µm'], [10, '10 µm']] },
  { key: 'temp', label: 'Column oven', type: 'range', min: 20, max: 70, step: 1, unit: ' °C' },
  { group: 'Injection and detector' },
  { key: 'injVol', label: 'Injection volume', type: 'range', min: 1, max: 100, step: 1, unit: ' µL' },
  { key: 'lambda', label: 'Detector wavelength', type: 'range', min: 190, max: 320, step: 1, unit: ' nm' },
  { key: 'runTime', label: 'Run time (plot length)', type: 'range', min: 5, max: 60, step: 1, unit: ' min' },
];

const NUMERIC = new Set(['pctB', 'gradStart', 'gradEnd', 'gradTime', 'pH', 'flow', 'length', 'id', 'dp', 'temp', 'injVol', 'lambda', 'runTime']);

export function mount(el) {
  let p = { ...DEFAULTS };
  let sim = simulate(p);
  let hoverT = null;
  let lastKey = null;
  let prevSim = null;

  el.innerHTML = `
    <h1>Chromatogram lab</h1>
    <p class="lead">A virtual reversed-phase HPLC with a C18 column and five compounds. Change one setting at a time and read the yellow box: it explains <em>why</em> the chromatogram moved.</p>
    <div class="grid lab">
      <div class="panel controls" id="ctl"></div>
      <div>
        <div class="panel">
          <canvas class="plot" id="plot"></canvas>
          <div class="legend" id="legend"></div>
          <div class="stats" id="stats"></div>
          <div class="why" id="why"><b>Try this:</b> hover over any peak to see what retention time, width and plate count mean on that peak. Then drag the <b>pH</b> slider from 2.5 up to 6 and watch aspirin and ibuprofen.</div>
        </div>
        <div class="panel" style="margin-top:16px">
          <h2>Peak table</h2>
          <p class="hint">This is the same information ChemStation's report gives you, plus k and resolution, which explain the retention times.</p>
          <table class="results" id="results"></table>
          <details class="math">
            <summary>Show the math</summary>
            <p><b>Dead time</b> t₀ is how long the unretained solvent takes to cross the column: column volume × porosity ÷ flow.</p>
            <p><b>Retention factor</b> <span class="eq">k = (t<sub>R</sub> − t₀) / t₀</span> is how many times longer a molecule spends stuck to the C18 than flowing. k = 4 means it spends 4 parts of its time stuck and 1 part moving.</p>
            <p><b>Solvent strength</b> <span class="eq">log k = log k<sub>w</sub> − S·φ</span> where φ is the organic fraction. Every 10% more organic cuts k by roughly 2 to 3 times.</p>
            <p><b>Plate count</b> <span class="eq">N = L / H = 5.54 (t<sub>R</sub> / w<sub>½</sub>)²</span> describes how narrow peaks stay. H comes from the van Deemter equation in module 2.</p>
            <p><b>Resolution</b> <span class="eq">R<sub>s</sub> = 1.18 (t<sub>R2</sub> − t<sub>R1</sub>) / (w<sub>½,1</sub> + w<sub>½,2</sub>)</span>. R<sub>s</sub> ≥ 1.5 means baseline separation. The Purnell equation shows its three knobs: <span class="eq">R<sub>s</sub> = (√N / 4) · ((α − 1) / α) · (k / (1 + k))</span> for efficiency, selectivity and retention.</p>
            <p><b>Backpressure</b> <span class="eq">ΔP ∝ F · η · L / (d<sub>p</sub>² · ID²)</span>. Halving the particle size quadruples the pressure.</p>
          </details>
        </div>
      </div>
    </div>`;

  const ctl = el.querySelector('#ctl');
  const canvas = el.querySelector('#plot');
  const whyEl = el.querySelector('#why');

  function buildControls() {
    let html = '';
    let open = false;
    for (const c of CONTROLS) {
      if (c.group) {
        if (open) html += '</fieldset>';
        html += `<fieldset><legend>${c.group}</legend>`;
        open = true;
        continue;
      }
      const hidden = c.show && !c.show(p) ? ' style="display:none"' : '';
      html += `<div data-wrap="${c.key}"${hidden}>`;
      if (c.type === 'range') {
        html += `<label>${c.label} <span class="val" data-val="${c.key}"></span></label>
                 <input type="range" data-key="${c.key}" min="${c.min}" max="${c.max}" step="${c.step}" value="${p[c.key]}">`;
      } else if (c.type === 'select') {
        html += `<label>${c.label}</label><select data-key="${c.key}">${c.options.map(([v, t]) => `<option value="${v}" ${v == p[c.key] ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
      } else if (c.type === 'seg') {
        html += `<label>${c.label}</label><div class="seg">${c.options.map(([v, t]) => `<button data-key="${c.key}" data-v="${v}" class="${p[c.key] === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;
      }
      html += '</div>';
    }
    html += `</fieldset><div class="btn-row"><button class="btn" id="reset">Reset to defaults</button></div>`;
    ctl.innerHTML = html;
    updateValues();
  }

  function updateValues() {
    for (const c of CONTROLS) {
      if (!c.key) continue;
      const v = ctl.querySelector(`[data-val="${c.key}"]`);
      if (v) v.textContent = (c.key === 'pH' ? Number(p[c.key]).toFixed(1) : p[c.key]) + c.unit;
      const wrap = ctl.querySelector(`[data-wrap="${c.key}"]`);
      if (wrap && c.show) wrap.style.display = c.show(p) ? '' : 'none';
      if (c.type === 'seg') for (const b of ctl.querySelectorAll(`button[data-key="${c.key}"]`)) b.classList.toggle('on', b.dataset.v === p[c.key]);
    }
  }

  function set(key, value) {
    prevSim = sim;
    lastKey = key;
    p = { ...p, [key]: NUMERIC.has(key) ? Number(value) : value };
    if (key === 'gradStart' && p.gradEnd < p.gradStart) p.gradEnd = p.gradStart;
    if (key === 'gradEnd' && p.gradStart > p.gradEnd) p.gradStart = p.gradEnd;
    sim = simulate(p);
    updateValues();
    for (const k of ['gradStart', 'gradEnd']) { const r = ctl.querySelector(`input[data-key="${k}"]`); if (r) r.value = p[k]; }
    renderAll();
  }

  ctl.addEventListener('input', (e) => { const k = e.target.dataset.key; if (k) set(k, e.target.value); });
  ctl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'reset') { p = { ...DEFAULTS }; sim = simulate(p); prevSim = null; buildControls(); renderAll(); whyEl.innerHTML = '<b>Reset.</b> Back to the starting method: a 20 to 90% acetonitrile gradient at pH 2.5.'; return; }
    if (b.dataset.key) set(b.dataset.key, b.dataset.v);
  });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const { left, width } = plotBox(r.width);
    hoverT = ((x - left) / width) * p.runTime;
    drawPlot();
  });
  canvas.addEventListener('mouseleave', () => { hoverT = null; drawPlot(); });

  function plotBox(w) { return { left: 52, right: w - 48, width: w - 100, top: 16 }; }

  function drawPlot() {
    const { ctx, w, h } = setupCanvas(canvas);
    const box = plotBox(w);
    const bottom = h - 34, plotH = bottom - box.top;
    const T = p.runTime;
    const n = 900;
    const ys = [];
    let yMax = 20;
    for (let i = 0; i <= n; i++) { const t = (i / n) * T; const y = signalAt(sim, t); ys.push(y); yMax = Math.max(yMax, y); }
    yMax *= 1.12;
    const X = (t) => box.left + (t / T) * box.width;
    const Y = (y) => bottom - (y / yMax) * plotH;

    ctx.clearRect(0, 0, w, h);
    ctx.font = '12px system-ui';
    // Axes and grid.
    ctx.strokeStyle = '#e5e7eb'; ctx.fillStyle = '#6b7280'; ctx.lineWidth = 1;
    const step = T <= 10 ? 1 : T <= 30 ? 2 : 5;
    for (let t = 0; t <= T + 1e-9; t += step) {
      ctx.beginPath(); ctx.moveTo(X(t), box.top); ctx.lineTo(X(t), bottom); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(String(t), X(t), bottom + 16);
    }
    ctx.fillText('Time (min)', box.left + box.width / 2, h - 2);
    ctx.save(); ctx.translate(12, box.top + plotH / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText(`Absorbance at ${p.lambda} nm (mAU)`, 0, 0); ctx.restore();
    ctx.textAlign = 'right';
    const yStep = niceStep(yMax / 5);
    for (let y = 0; y <= yMax; y += yStep) { ctx.fillText(String(Math.round(y)), box.left - 6, Y(y) + 4); }

    // Gradient %B trace on the right axis (what the column inlet sees).
    ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([5, 4]); ctx.beginPath();
    for (let i = 0; i <= 200; i++) {
      const t = (i / 200) * T;
      const phi = phiProgram(p, t - sim.geo.t0);
      const yy = bottom - phi * plotH;
      i ? ctx.lineTo(X(t), yy) : ctx.moveTo(X(t), yy);
    }
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'left';
    for (const v of [0, 50, 100]) ctx.fillText(v + '%', box.right + 6, bottom - (v / 100) * plotH + 4);
    ctx.save(); ctx.translate(w - 6, box.top + plotH / 2); ctx.rotate(Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('% organic at detector (dashed)', 0, 0); ctx.restore();

    // Dead time marker.
    ctx.strokeStyle = '#cbd5e1'; ctx.beginPath(); ctx.moveTo(X(sim.geo.t0), box.top); ctx.lineTo(X(sim.geo.t0), bottom); ctx.stroke();
    ctx.fillStyle = '#64748b'; ctx.textAlign = 'left'; ctx.fillText('t₀', X(sim.geo.t0) + 3, box.top + 10);

    // Colored fill under each peak, then the signal.
    for (const pk of sim.peaks) {
      if (!pk.eluted) continue;
      ctx.fillStyle = pk.compound.color + '33';
      ctx.beginPath(); ctx.moveTo(X(pk.tR - 4 * pk.sigma), bottom);
      for (let t = pk.tR - 4 * pk.sigma; t <= pk.tR + 4 * pk.sigma; t += pk.sigma / 10) {
        ctx.lineTo(X(t), Y(pk.height * Math.exp(-0.5 * ((t - pk.tR) / pk.sigma) ** 2) + 0));
      }
      ctx.lineTo(X(pk.tR + 4 * pk.sigma), bottom); ctx.fill();
    }
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6; ctx.beginPath();
    ys.forEach((y, i) => { const xx = X((i / n) * T); i ? ctx.lineTo(xx, Y(y)) : ctx.moveTo(xx, Y(y)); });
    ctx.stroke();

    // Peak labels.
    ctx.font = '11px system-ui'; ctx.textAlign = 'center';
    for (const pk of sim.peaks) {
      if (!pk.eluted) continue;
      ctx.fillStyle = pk.compound.color;
      ctx.fillText(pk.compound.name, X(pk.tR), Math.max(box.top + 10, Y(signalAt(sim, pk.tR)) - 6));
    }

    // Still on the column warning.
    const stuck = sim.peaks.filter((pk) => !pk.eluted);
    if (stuck.length) {
      ctx.fillStyle = '#c2410c'; ctx.textAlign = 'right'; ctx.font = '600 12px system-ui';
      ctx.fillText(`Still on the column: ${stuck.map((s) => s.compound.name).join(', ')} →`, box.right - 4, box.top + 12);
    }

    // Hover annotation on the nearest peak.
    if (hoverT != null) {
      const pk = sim.peaks.filter((q) => q.eluted).sort((a, b) => Math.abs(a.tR - hoverT) - Math.abs(b.tR - hoverT))[0];
      if (pk && Math.abs(pk.tR - hoverT) < Math.max(0.4, 4 * pk.sigma)) {
        const top = signalAt(sim, pk.tR);
        const half = top - pk.height / 2;
        ctx.strokeStyle = pk.compound.color; ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(X(pk.tR), Y(top)); ctx.lineTo(X(pk.tR), bottom); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(X(sim.geo.t0), bottom - 8); ctx.lineTo(X(pk.tR), bottom - 8); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(X(pk.tR - pk.w50 / 2), Y(half)); ctx.lineTo(X(pk.tR + pk.w50 / 2), Y(half)); ctx.stroke();
        const lines = [
          pk.compound.name,
          `Retention time tR = ${pk.tR.toFixed(2)} min`,
          `Retention factor k = ${pk.k.toFixed(2)} (stuck ${pk.k.toFixed(1)}× as long as moving)`,
          `Width at half height = ${(pk.w50 * 60).toFixed(1)} s`,
          `Plates on this peak N ≈ ${Math.round(5.54 * (pk.tR / pk.w50) ** 2).toLocaleString()}`,
          pk.compound.type === 'acid' ? `${Math.round(pk.fracNeutral * 100)}% neutral at pH ${p.pH.toFixed(1)} (pKa ${pk.compound.pKa})` : 'Neutral molecule: pH has little effect',
        ];
        const bw = 290, bh = lines.length * 16 + 10;
        let bx = X(pk.tR) + 12; if (bx + bw > box.right) bx = X(pk.tR) - bw - 12;
        const by = box.top + 20;
        ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.strokeStyle = pk.compound.color;
        ctx.fillRect(bx, by, bw, bh); ctx.strokeRect(bx, by, bw, bh);
        ctx.textAlign = 'left'; ctx.fillStyle = '#111827';
        lines.forEach((l, i) => { ctx.font = i ? '12px system-ui' : '600 12px system-ui'; ctx.fillText(l, bx + 8, by + 18 + i * 16); });
      }
    }
  }

  function renderStats() {
    const minRs = Math.min(...sim.sorted.filter((s) => s.rsNext != null && s.eluted).map((s) => s.rsNext));
    const P = sim.pressure;
    const pClass = P > 600 ? 'bad' : P > 400 ? 'bad' : 'ok';
    const pNote = P > 600 ? 'over UHPLC-only range' : P > 400 ? 'too high for many HPLCs' : 'fine';
    el.querySelector('#stats').innerHTML = `
      <div class="stat"><div class="k">Dead time t₀</div><div class="v">${sim.geo.t0.toFixed(2)} min</div></div>
      <div class="stat"><div class="k">Column plates N</div><div class="v">${Math.round(sim.N).toLocaleString()}</div></div>
      <div class="stat ${pClass}"><div class="k">Backpressure (${pNote})</div><div class="v">${Math.round(P)} bar</div></div>
      <div class="stat ${minRs >= 1.5 ? 'ok' : 'bad'}"><div class="k">Worst resolution</div><div class="v">${isFinite(minRs) ? minRs.toFixed(2) : '—'}</div></div>`;
    el.querySelector('#legend').innerHTML = sim.peaks.map((pk) => `<span><span class="swatch" style="background:${pk.compound.color}"></span>${pk.compound.name}</span>`).join('');
  }

  function renderTable() {
    el.querySelector('#results').innerHTML = `
      <tr><th>Compound</th><th>tR (min)</th><th>k</th><th>Width ½ (s)</th><th>Area</th><th>Rs to next</th></tr>
      ${sim.sorted.map((pk) => `<tr>
        <td><span class="swatch" style="background:${pk.compound.color}"></span>${pk.compound.name}</td>
        <td>${pk.eluted ? pk.tR.toFixed(2) : `<span class="warn">&gt; ${p.runTime}</span>`}</td>
        <td>${pk.k.toFixed(2)}</td>
        <td>${(pk.w50 * 60).toFixed(1)}</td>
        <td>${pk.eluted ? Math.round(pk.area) : '—'}</td>
        <td class="${pk.rsNext != null && pk.rsNext < 1.5 ? 'warn' : ''}">${pk.rsNext != null ? pk.rsNext.toFixed(2) : ''}</td></tr>`).join('')}`;
  }

  function renderWhy() {
    if (!prevSim || !lastKey) return;
    whyEl.innerHTML = explain(lastKey, prevSim, sim);
  }

  function renderAll() { drawPlot(); renderStats(); renderTable(); renderWhy(); }

  buildControls();
  renderAll();
  const onResize = () => drawPlot();
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}

function niceStep(x) {
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  const m = x / e;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e;
}

function byId(sim, id) { return sim.peaks.find((q) => q.compound.id === id); }
function dir(a, b, up = 'rose', down = 'fell') { return b > a ? up : down; }
function fmt(x, d = 2) { return Number(x).toFixed(d); }

function explain(key, a, b) {
  const pa = a.params, pb = b.params;
  const caffA = byId(a, 'caff'), caffB = byId(b, 'caff');
  const caffLine = `Caffeine moved from ${fmt(caffA.tR)} to ${fmt(caffB.tR)} min.`;
  switch (key) {
    case 'pctB':
    case 'gradStart':
    case 'gradEnd':
      return `<b>Why:</b> the C18 chains are greasy, and so are these molecules. In mostly water, a greasy molecule would rather sit on the C18 than in the water, so it sticks. Organic solvent makes the mobile phase greasier too, so molecules happily leave the C18 and travel. More organic means less time stuck, so everything comes out sooner. ${caffLine} Notice that the more retained compounds move the most: each one has its own "S" sensitivity, which is why changing % organic can also change the spacing between peaks.`;
    case 'gradTime':
      return `<b>Why:</b> a gradient raises the organic over time, so each compound sits stuck at the top of the column until the solvent gets strong enough to release it. A ${pb.gradTime > pa.gradTime ? 'longer, shallower' : 'shorter, steeper'} gradient means the solvent strength rises ${pb.gradTime > pa.gradTime ? 'more slowly, so peaks spread further apart (better resolution, longer run)' : 'faster, so peaks bunch together (shorter run, less resolution)'}. ${caffLine}`;
    case 'mode':
      return pb.mode === 'gradient'
        ? `<b>Why gradients exist:</b> with one fixed solvent, early peaks crowd together while late ones take forever and come out short and wide. A gradient starts weak to separate the early peaks, then gets stronger to push the sticky ones out as sharp peaks. Look at ibuprofen.`
        : `<b>Isocratic</b> means one fixed solvent mix. It is simple and very reproducible, but notice how late peaks get wide and short, and ibuprofen may never come out. Each peak's width grows with its retention time because it has spent longer spreading out on the column.`;
    case 'solvent':
      return `<b>Why:</b> methanol is a weaker solvent than acetonitrile for reversed phase, so you need more of it for the same retention. ${caffLine} Methanol-water mixtures are also thicker (more viscous), so backpressure went from ${Math.round(a.pressure)} to ${Math.round(b.pressure)} bar. Methanol also absorbs UV below about 205 nm, so at low wavelengths the baseline climbs during a gradient.`;
    case 'pH': {
      const aspA = byId(a, 'asp'), aspB = byId(b, 'asp');
      return `<b>Why:</b> aspirin (pKa 3.5) and ibuprofen (pKa 4.4) are acids. Below their pKa they hold onto their proton and stay neutral and greasy, so they stick to C18. Above their pKa they lose the proton and become charged, and charged molecules prefer water. At pH ${fmt(pb.pH, 1)} aspirin is ${Math.round(aspB.fracNeutral * 100)}% neutral (was ${Math.round(aspA.fracNeutral * 100)}%), and its retention time ${dir(aspA.tR, aspB.tR)} to ${fmt(aspB.tR)} min. Caffeine and acetaminophen are neutral here, so they barely move. This is why methods buffer the water: a small pH drift near a pKa makes peaks wander.`;
    }
    case 'flow':
      return `<b>Why:</b> faster flow pushes the same column volume through sooner, so t₀ ${dir(a.geo.t0, b.geo.t0)} to ${fmt(b.geo.t0)} min and every peak moves with it. Pressure scales directly with flow: ${Math.round(a.pressure)} → ${Math.round(b.pressure)} bar. Plate count ${dir(a.N, b.N)} from ${Math.round(a.N).toLocaleString()} to ${Math.round(b.N).toLocaleString()}: there is a "sweet spot" flow where peaks are sharpest. Module 2 shows that curve (the van Deemter plot).`;
    case 'length':
      return `<b>Why:</b> a longer column has more places for molecules to stick and more chances to separate, so plate count ${dir(a.N, b.N)} to ${Math.round(b.N).toLocaleString()}. But resolution only grows with the square root of length, while run time and pressure (${Math.round(a.pressure)} → ${Math.round(b.pressure)} bar) grow in direct proportion. Doubling the length buys only about 40% more resolution.`;
    case 'id':
      return `<b>Why:</b> at the same flow rate, a narrower column has the liquid moving faster through a smaller tube, so peaks come out sooner and pressure rises (${Math.round(a.pressure)} → ${Math.round(b.pressure)} bar). That is why narrow columns use lower flows: 2.1 mm columns usually run around 0.2 to 0.4 mL/min. They also use far less solvent and give taller peaks for the same injection.`;
    case 'dp':
      return `<b>Why:</b> molecules have to diffuse into and out of the pores of each particle. Small particles mean short trips, so all molecules of a compound stay closer together and peaks stay sharp: plates went from ${Math.round(a.N).toLocaleString()} to ${Math.round(b.N).toLocaleString()}. The price is pressure: the gaps between small particles are tiny, and pressure grows with 1/d², from ${Math.round(a.pressure)} to ${Math.round(b.pressure)} bar. That is why sub-2 µm columns need UHPLC pumps.`;
    case 'temp':
      return `<b>Why:</b> warmer liquid is thinner, so pressure dropped from ${Math.round(a.pressure)} to ${Math.round(b.pressure)} bar, and molecules diffuse faster, which helps keep peaks sharp. Warm molecules also have more energy to escape the C18, so retention ${dir(caffA.tR, caffB.tR, 'increases', 'drops')} a little. ${caffLine} This is why the column oven matters: a room that warms up by a few degrees in the afternoon will shift your retention times.`;
    case 'injVol':
      return `<b>Why:</b> peak area is proportional to the amount injected, so areas grew in proportion to volume. But the injection itself is a plug of liquid with a length. A big plug means the peak starts wide before the column even begins separating, so early, narrow peaks get wider and resolution can suffer. The first peak's width went from ${fmt(a.sorted[0].w50 * 60, 1)} to ${fmt(b.sorted[0].w50 * 60, 1)} s.`;
    case 'lambda':
      return `<b>Why:</b> a UV detector measures how much light the sample absorbs at one wavelength (Beer–Lambert law: absorbance = ε × path × concentration). Each compound absorbs best near its own wavelength: acetaminophen near 245 nm, caffeine near 273 nm, ibuprofen near 222 nm. The concentrations did not change, only how strongly each one shows up. Pick a wavelength where your compounds absorb and your solvents do not (acetonitrile is clear above about 190 nm, methanol above 205 nm).`;
    case 'runTime':
      return `<b>Tip:</b> the run time only changes how much of the chromatogram you record. If a compound is still on the column at the end, it can come out in the <i>next</i> injection as a ghost peak.`;
    default:
      return '';
  }
}
