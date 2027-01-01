import { simulate, signalAt, solventBaseline, pressureAt, phiProgram, pressureStatus, worstResolution, DEFAULTS } from '../chem.js';
import { setupCanvas, drawPeakLabels } from '../plot.js';
import { syncAllRanges, followControl } from '../ui.js';
import { mountQuiz } from '../quiz-ui.js';

const CHALLENGES = [
  {
    id: 'fast-hplc',
    label: 'Challenge 1: Fast & Clean HPLC',
    desc: 'Elute all 5 peaks in ≤ 8.0 min with baseline resolution (Rs ≥ 1.50) and standard HPLC pressure (≤ 350 bar).',
    check: (sim) => {
      const allOut = sim.peaks.every((p) => p.eluted);
      const lastT = Math.max(...sim.peaks.map((p) => p.tR));
      const minRs = Math.min(...sim.sorted.filter((s, i) => s.eluted && s.rsNext != null && sim.sorted[i + 1]?.eluted).map((s) => s.rsNext));
      return [
        { label: `All 5 eluted ≤ 8.0 min (${lastT.toFixed(1)} min)`, ok: allOut && lastT <= 8.0 },
        { label: `Worst Rs ≥ 1.50 (${isFinite(minRs) ? minRs.toFixed(2) : '—'})`, ok: allOut && isFinite(minRs) && minRs >= 1.5 },
        { label: `Pressure ≤ 350 bar (${Math.round(sim.pressure)} bar)`, ok: sim.pressure <= 350 },
      ];
    },
  },
  {
    id: 'uhplc-6',
    label: 'Challenge 2: Under 3 Minutes',
    desc: 'Speed up the separation: all 5 peaks eluted in ≤ 3.0 min with worst Rs ≥ 1.50, on a mid-range pump (≤ 600 bar).',
    check: (sim) => {
      const allOut = sim.peaks.every((p) => p.eluted);
      const lastT = Math.max(...sim.peaks.map((p) => p.tR));
      const minRs = Math.min(...sim.sorted.filter((s, i) => s.eluted && s.rsNext != null && sim.sorted[i + 1]?.eluted).map((s) => s.rsNext));
      return [
        { label: `All 5 eluted ≤ 3.0 min (${lastT.toFixed(1)} min)`, ok: allOut && lastT <= 3.0 },
        { label: `Worst Rs ≥ 1.50 (${isFinite(minRs) ? minRs.toFixed(2) : '—'})`, ok: allOut && isFinite(minRs) && minRs >= 1.5 },
        { label: `Pressure ≤ 600 bar (${Math.round(sim.pressure).toLocaleString()} bar)`, ok: sim.pressure <= 600 },
      ];
    },
  },
  {
    id: 'acid-swap',
    label: 'Challenge 3: Slip Aspirin In Between',
    desc: 'Make aspirin come out after acetaminophen but before caffeine, with every peak still separated (Rs ≥ 1.50). A few tenths of a pH unit decide the order here, which is why buffers are made so carefully.',
    check: (sim) => {
      const allOut = sim.peaks.every((p) => p.eluted);
      const asp = sim.peaks.find((p) => p.compound.id === 'asp');
      const caff = sim.peaks.find((p) => p.compound.id === 'caff');
      const acet = sim.peaks.find((p) => p.compound.id === 'acet');
      const { rs } = worstResolution(sim);
      return [
        { label: `Acetaminophen (${acet.tR.toFixed(2)}) < Aspirin (${asp.tR.toFixed(2)})`, ok: acet.tR < asp.tR },
        { label: `Worst Rs ≥ 1.50 (${isFinite(rs) ? rs.toFixed(2) : '—'})`, ok: allOut && isFinite(rs) && rs >= 1.5 },
        { label: `Aspirin (${asp.tR.toFixed(2)}) < Caffeine (${caff.tR.toFixed(2)})`, ok: asp.tR < caff.tR },
        { label: 'All 5 peaks eluted', ok: allOut },
      ];
    },
  },
];

const PRESETS = [
  {
    id: 'default', label: 'Default gradient',
    params: { ...DEFAULTS },
    why: '<b>Starting method:</b> a 20→90% acetonitrile gradient at pH 2.5 on a 150×4.6 mm, 5 µm C18 column. All five peaks are baseline-resolved at ~76 bar.',
  },
  {
    id: 'uhplc', label: 'Fast UHPLC (1.8 µm)',
    params: { ...DEFAULTS, length: 50, id: 2.1, dp: 1.8, flow: 0.5, dwellVol: 0.2, gradTime: 4, runTime: 6, injVol: 2 },
    why: '<b>Fast UHPLC:</b> shrinking to 1.8 µm particles on a short 50×2.1 mm column cuts the run from 13 minutes to under 4, with peaks a few seconds wide. The price is pressure (ΔP scales with 1/d²). The pump’s mixer is small too (0.2 mL dwell volume); with a normal 1 mL one, this gradient would reach the column 2 minutes late.',
  },
  {
    id: 'ph-shift', label: 'pH shift (pH 5.5)',
    params: { ...DEFAULTS, pH: 5.5 },
    why: '<b>pH shift:</b> at pH 5.5 both aspirin (pKa 3.5) and ibuprofen (pKa 4.4) are ionized and negatively charged, so they stick to C18 less and come out earlier — while acetaminophen, caffeine and methylparaben, which carry no charge here, stay put.',
  },
  {
    id: 'meoh-uv', label: 'MeOH UV cutoff (202 nm)',
    params: { ...DEFAULTS, solvent: 'MeOH', lambda: 202 },
    why: '<b>Methanol UV cutoff:</b> methanol itself absorbs strongly near its 205 nm cutoff, so the baseline climbs by hundreds of mAU along with %B, and small peaks would be lost on that slope. Notice also the higher pressure hump in the middle of the gradient where methanol-water viscosity peaks!',
  },
  {
    id: 'iso-crowd', label: 'Isocratic: no strength fits all',
    params: { ...DEFAULTS, mode: 'isocratic', pctB: 40, runTime: 25 },
    why: '<b>Why gradients exist:</b> no single solvent strength suits all five compounds. At a fixed 40% ACN acetaminophen and caffeine are out within 3 minutes, aspirin takes 7, methylparaben takes 12 and comes out low and wide, and ibuprofen is still on the column when the run ends (it would need over an hour). Make it stronger to rush ibuprofen out and the early peaks pile up near t₀. A gradient does both jobs in one run.',
  },
  {
    id: 'big-inj', label: 'Volume overload (80 µL)',
    params: { ...DEFAULTS, injVol: 80 },
    why: '<b>Volume overload:</b> injecting an oversized 80 µL plug makes peak areas 8× larger, but the wide starting band smears early peaks and hurts resolution. (Too much analyte <i>mass</i> causes a separate problem — mass overload — which fronts peaks into a shark’s-fin shape and shifts retention earlier.)',
  },
];

const CONTROLS = [
  { group: 'Mobile phase' },
  { key: 'mode', label: 'Elution', type: 'seg', options: [['isocratic', 'Isocratic'], ['gradient', 'Gradient']] },
  { key: 'solvent', label: 'Organic solvent (B)', type: 'seg', options: [['ACN', 'Acetonitrile'], ['MeOH', 'Methanol']] },
  { key: 'pctB', label: '% organic', type: 'range', min: 5, max: 95, step: 1, unit: '%', show: (p) => p.mode === 'isocratic' },
  { key: 'gradStart', label: 'Gradient start', type: 'range', min: 5, max: 95, step: 1, unit: '%', show: (p) => p.mode === 'gradient' },
  { key: 'gradEnd', label: 'Gradient end', type: 'range', min: 5, max: 100, step: 1, unit: '%', show: (p) => p.mode === 'gradient' },
  { key: 'gradTime', label: 'Gradient time', type: 'range', min: 2, max: 40, step: 1, unit: ' min', show: (p) => p.mode === 'gradient' },
  { key: 'dwellVol', label: 'Dwell volume (mixer to column)', type: 'range', min: 0.1, max: 3, step: 0.1, unit: ' mL', show: (p) => p.mode === 'gradient' },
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

const NUMERIC = new Set(['dwellVol', 'pctB', 'gradStart', 'gradEnd', 'gradTime', 'pH', 'flow', 'length', 'id', 'dp', 'temp', 'injVol', 'lambda', 'runTime']);

// A value from a link: only what the matching control could have set.
function fromLink(key, raw) {
  const c = CONTROLS.find((q) => q.key === key);
  if (!c) return undefined;
  if (c.options) return c.options.map(([v]) => v).find((v) => String(v) === raw);
  const x = Number(raw);
  return raw.trim() && Number.isFinite(x) ? Math.min(c.max, Math.max(c.min, x)) : undefined;
}

let kept = null; // the method in use, so a look at another page does not lose it

export function mount(el) {
  let p = { ...DEFAULTS };
  let focusKey = null;
  const qIdx = location.hash.indexOf('?');
  if (qIdx !== -1) {
    const sp = new URLSearchParams(location.hash.slice(qIdx + 1));
    focusKey = sp.get('focus');
    if (focusKey && kept) p = { ...kept };
    for (const [k, v] of sp.entries()) {
      const good = fromLink(k, v);
      if (good !== undefined) p[k] = good;
    }
    if (p.gradEnd < p.gradStart) p.gradEnd = p.gradStart;
  } else if (kept) p = { ...kept };
  const isDefault = () => Object.keys(DEFAULTS).every((k) => p[k] === DEFAULTS[k]);
  let sim = simulate(p);
  let pinnedSim = null;
  let darkScope = false;
  let hoverT = null;
  let lastKey = null;
  let dragging = false, dragTimer = 0;
  let prevSim = null;
  let activePreset = isDefault() ? 'default' : null;
  let activeChallenge = null;

  el.innerHTML = `
    <h1>Chromatogram lab</h1>
    <p class="lead">A live reversed-phase HPLC with a C18 column and five compounds. Try a preset below, pin a snapshot to compare before/after, or drag any slider and read the yellow box to see <em>why</em> the chromatogram moved.</p>
    <div class="preset-bar" id="presets">
      <span class="preset-label">Presets</span>
      ${PRESETS.map((pr) => `<button class="chip ${pr.id === activePreset ? 'on' : ''}" data-preset="${pr.id}">${pr.label}</button>`).join('')}
    </div>
    <details class="panel challenge-bar" id="chalBox">
      <summary><b>Method Challenges</b> <span class="hint">— test your method-development instincts</span></summary>
      <div class="preset-bar" id="chalTabs" style="margin:10px 0 8px">
        ${CHALLENGES.map((ch) => `<button class="chip" data-chal="${ch.id}">${ch.label}</button>`).join('')}
      </div>
      <div id="chalStatus"><p class="hint" style="margin:0">Pick a challenge above to see live pass/fail targets.</p></div>
    </details>
    <div class="grid lab live lab-sim">
      <div class="panel controls" id="ctl"></div>
      <div class="live-main">
        <div class="panel live-plot">
          <div class="ts-head" style="margin-bottom:8px">
            <div class="legend" id="legend" style="margin-top:0"></div>
            <div class="btn-row" style="margin-top:0">
              <button class="btn" id="shareBtn" title="Copy a shareable link to this exact method">Copy share link</button>
              <button class="btn" id="scopeBtn" title="Toggle dark oscilloscope theme">Dark scope</button>
              <button class="btn" id="pinBtn" title="Lock current chromatogram as a dashed reference overlay">Pin snapshot to compare</button>
            </div>
          </div>
          <div id="plotWrap">
            <canvas class="plot" id="plot" role="img" aria-label="Chromatogram: detector signal over time. The peak table below lists the same peaks." style="height:330px"></canvas>
            <canvas class="plot" id="pressPlot" role="img" aria-label="Pump pressure over time" style="height:96px;margin-top:4px"></canvas>
          </div>
          <div class="why" id="why" aria-live="polite"><b>Try this:</b> hover over any peak to inspect t<sub>R</sub>, k, and width. Click <b>Pin snapshot to compare</b>, then drag the <b>pH</b> slider from 2.5 up to 6 and watch aspirin and ibuprofen sprint ahead of the dashed snapshot.</div>
          <div class="stats" id="stats"></div>
        </div>
        <div class="panel live-rest" style="margin-top:16px">
          <h2>Peak table</h2>
          <p class="hint">Retention time, width, area, height and area % are what ChemStation’s Area Percent report prints. k and resolution (R<sub>s</sub>) show why peaks separate or overlap; ChemStation prints those in its Performance report.</p>
          <div class="table-wrap"><table class="results" id="results"></table></div>
          <details class="math">
            <summary>Show the math</summary>
            <p><b>Dead time</b> t₀ is how long unretained solvent takes to cross the column: column volume × porosity ÷ flow.</p>
            <p><b>Retention factor</b> <span class="eq">k = (t<sub>R</sub> − t₀) / t₀</span> is how many times longer a molecule spends stuck to C18 than flowing. k = 4 means 4 parts stuck, 1 part moving.</p>
            <p><b>Solvent strength</b> <span class="eq">log k = log k<sub>w</sub> − S·φ</span> where φ is the organic fraction. Every 10% more organic cuts k by a little more than half.</p>
            <p><b>Plate count</b> <span class="eq">N = L / H = 5.54 (t<sub>R</sub> / w<sub>½</sub>)²</span> (valid for isocratic runs; in gradients, peaks are compressed so apparent N is larger than column N).</p>
            <p><b>Resolution</b> <span class="eq">R<sub>s</sub> = 1.18 (t<sub>R2</sub> − t<sub>R1</sub>) / (w<sub>½,1</sub> + w<sub>½,2</sub>)</span>. R<sub>s</sub> ≥ 1.5 means baseline separation. Purnell equation: <span class="eq">R<sub>s</sub> = (√N / 4) · ((α − 1) / α) · (k / (1 + k))</span>.</p>
            <p><b>Backpressure</b> <span class="eq">ΔP ∝ F · η · L / (d<sub>p</sub>² · ID²)</span>. Halving particle size quadruples pressure.</p>
          </details>
        </div>
      </div>
    </div>`;

  const ctl = el.querySelector('#ctl');
  const canvas = el.querySelector('#plot');
  const pressCanvas = el.querySelector('#pressPlot');
  const whyEl = el.querySelector('#why');
  const pinBtn = el.querySelector('#pinBtn');
  const why = followControl(whyEl, ctl);

  function buildControls() {
    why.goHome(); // the controls are about to be replaced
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
      const cid = `ctl_${c.key}`;
      html += `<div data-wrap="${c.key}"${hidden}>`;
      if (c.type === 'range') {
        html += `<label for="${cid}">${c.label} <span class="val" data-val="${c.key}"></span></label>
                 <input id="${cid}" type="range" data-key="${c.key}" min="${c.min}" max="${c.max}" step="${c.step}" value="${p[c.key]}">`;
        if (c.key === 'lambda') {
          html += `<div class="uv-bar"></div><div class="uv-bar-labels"><span>190 (ACN)</span><span>205 (MeOH)</span><span>254 nm</span><span>320 nm</span></div>`;
        }
      } else if (c.type === 'select') {
        html += `<label for="${cid}">${c.label}</label><select id="${cid}" data-key="${c.key}">${c.options.map(([v, t]) => `<option value="${v}" ${v == p[c.key] ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
      } else if (c.type === 'seg') {
        html += `<label>${c.label}</label><div class="seg">${c.options.map(([v, t]) => `<button data-key="${c.key}" data-v="${v}" class="${p[c.key] === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;
      }
      html += '</div>';
    }
    html += `</fieldset><div class="btn-row"><button class="btn" id="reset" style="width:100%">Reset to defaults</button></div>`;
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
    syncAllRanges(ctl);
  }

  function syncPresetChips() {
    for (const b of el.querySelectorAll('#presets button')) b.classList.toggle('on', b.dataset.preset === activePreset);
  }

  function set(key, value) {
    activePreset = null;
    syncPresetChips();
    // One drag is one change: compare with where the slider started, not with the last pixel.
    if (key !== lastKey || !dragging) prevSim = sim;
    dragging = true;
    clearTimeout(dragTimer);
    dragTimer = setTimeout(() => { dragging = false; }, 1500);
    lastKey = key;
    p = { ...p, [key]: NUMERIC.has(key) ? Number(value) : value };
    if (key === 'gradStart' && p.gradEnd < p.gradStart) p.gradEnd = p.gradStart;
    if (key === 'gradEnd' && p.gradStart > p.gradEnd) p.gradStart = p.gradEnd;
    sim = simulate(p);
    updateValues();
    for (const k of ['gradStart', 'gradEnd']) { const r = ctl.querySelector(`input[data-key="${k}"]`); if (r) r.value = p[k]; }
    renderAll();
  }

  el.querySelector('#presets').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-preset]'); if (!b) return;
    const pr = PRESETS.find((x) => x.id === b.dataset.preset); if (!pr) return;
    activePreset = pr.id;
    syncPresetChips();
    p = { ...pr.params };
    sim = simulate(p);
    prevSim = null;
    lastKey = null;
    buildControls();
    renderAll();
    whyEl.innerHTML = pr.why;
  });

  const scopeBtn = el.querySelector('#scopeBtn');
  const shareBtn = el.querySelector('#shareBtn');
  const plotWrap = el.querySelector('#plotWrap');

  shareBtn.addEventListener('click', async () => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(p)) {
      if (v !== DEFAULTS[k]) sp.set(k, String(v));
    }
    const qs = sp.toString();
    const url = `${location.origin}${location.pathname}#simulator${qs ? '?' + qs : ''}`;
    try {
      await navigator.clipboard.writeText(url);
      shareBtn.textContent = 'Link copied!';
    } catch {
      location.hash = `simulator${qs ? '?' + qs : ''}`;
      shareBtn.textContent = 'URL updated!';
    }
    setTimeout(() => { shareBtn.textContent = 'Copy share link'; }, 1800);
  });

  el.querySelector('#chalTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-chal]'); if (!b) return;
    activeChallenge = activeChallenge === b.dataset.chal ? null : b.dataset.chal;
    for (const x of el.querySelectorAll('#chalTabs button')) x.classList.toggle('on', x.dataset.chal === activeChallenge);
    renderChallenge();
  });

  function renderChallenge() {
    const box = el.querySelector('#chalStatus');
    if (!activeChallenge) {
      box.innerHTML = `<p class="hint" style="margin:0">Pick a challenge above to see live pass/fail targets.</p>`;
      return;
    }
    const ch = CHALLENGES.find((x) => x.id === activeChallenge);
    const checks = ch.check(sim);
    const won = checks.every((c) => c.ok);
    box.innerHTML = `
      <p style="margin:0 0 8px;font-size:13.5px">${ch.desc}</p>
      <div class="challenge-goals">
        ${checks.map((c) => `<span class="challenge-goal ${c.ok ? 'ok' : ''}">${c.ok ? '✓' : '○'} ${c.label}</span>`).join('')}
        ${won ? `<span class="challenge-win">★ Challenge complete!</span>` : ''}
      </div>`;
  }

  scopeBtn.addEventListener('click', () => {
    darkScope = !darkScope;
    plotWrap.classList.toggle('plot-dark', darkScope);
    scopeBtn.classList.toggle('active-pin', darkScope);
    scopeBtn.textContent = darkScope ? 'Light paper' : 'Dark scope';
    drawPlot(); drawPressure();
  });

  pinBtn.addEventListener('click', () => {
    if (pinnedSim) {
      pinnedSim = null;
      pinBtn.classList.remove('active-pin');
      pinBtn.textContent = 'Pin snapshot to compare';
    } else {
      pinnedSim = sim;
      pinBtn.classList.add('active-pin');
      pinBtn.textContent = 'Clear pinned snapshot';
    }
    drawPlot();
    drawPressure();
  });

  ctl.addEventListener('input', (e) => { const k = e.target.dataset.key; if (!k) return; if (e.target.type !== 'range') dragging = false; set(k, e.target.value); });
  ctl.addEventListener('pointerup', () => { dragging = false; });
  ctl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'reset') {
      activePreset = 'default';
      syncPresetChips();
      p = { ...DEFAULTS }; sim = simulate(p); prevSim = null; lastKey = null;
      buildControls(); renderAll();
      whyEl.innerHTML = PRESETS[0].why;
      return;
    }
    if (b.dataset.key) { dragging = false; set(b.dataset.key, b.dataset.v); }
  });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const { left, width } = plotBox(r.width);
    hoverT = ((x - left) / width) * p.runTime;
    drawPlot();
  });
  canvas.addEventListener('mouseleave', () => { hoverT = null; drawPlot(); });

  function plotBox(w) { return { left: 52, right: w - 48, width: w - 100, top: 18 }; }

  function drawPlot() {
    const { ctx, w, h } = setupCanvas(canvas);
    const box = plotBox(w);
    const bottom = h - 32, plotH = bottom - box.top;
    const T = p.runTime;
    const n = Math.min(6000, Math.max(900, Math.ceil(T / Math.min(...sim.peaks.map((q) => q.sigma)) * 4))); // enough points to reach the top of the sharpest peak
    const ys = [], pinYs = [];
    let yMax = 25;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * T;
      const y = signalAt(sim, t);
      ys.push(y); yMax = Math.max(yMax, y);
      if (pinnedSim) {
        const py = signalAt(pinnedSim, t);
        pinYs.push(py); yMax = Math.max(yMax, py);
      }
    }
    yMax *= 1.14;
    const X = (t) => box.left + (t / T) * box.width;
    const Y = (y) => bottom - (y / yMax) * plotH;

    ctx.clearRect(0, 0, w, h);
    if (darkScope) { ctx.fillStyle = '#090f1e'; ctx.fillRect(0, 0, w, h); }
    ctx.font = '11.5px system-ui';

    // Grid & axes.
    ctx.strokeStyle = darkScope ? 'rgba(148,163,184,0.14)' : '#e2e8f0';
    ctx.fillStyle = darkScope ? '#94a3b8' : '#64748b';
    ctx.lineWidth = 1;
    const step = T <= 10 ? 1 : T <= 30 ? 2 : 5;
    for (let t = 0; t <= T + 1e-9; t += step) {
      ctx.beginPath(); ctx.moveTo(X(t), box.top); ctx.lineTo(X(t), bottom); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(String(t), X(t), bottom + 15);
    }
    ctx.fillText('Time (min)', box.left + box.width / 2, h - 2);
    ctx.save(); ctx.translate(13, box.top + plotH / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText(`UV ${p.lambda} nm (mAU)`, 0, 0); ctx.restore();
    ctx.textAlign = 'right';
    const yStep = niceStep(yMax / 5);
    for (let y = 0; y <= yMax; y += yStep) {
      ctx.beginPath(); ctx.moveTo(box.left, Y(y)); ctx.lineTo(box.right, Y(y)); ctx.stroke();
      ctx.fillText(String(Math.round(y)), box.left - 6, Y(y) + 4);
    }

    // Gradient %B trace on right axis.
    ctx.strokeStyle = '#cbd5e1'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2; ctx.beginPath();
    for (let i = 0; i <= 200; i++) {
      const t = (i / 200) * T;
      const phi = phiProgram(p, t - sim.geo.t0);
      const yy = bottom - phi * plotH;
      i ? ctx.lineTo(X(t), yy) : ctx.moveTo(X(t), yy);
    }
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = darkScope ? '#94a3b8' : '#64748b'; ctx.textAlign = 'left';
    for (const v of [0, 50, 100]) ctx.fillText(v + '%', box.right + 6, bottom - (v / 100) * plotH + 4);
    ctx.save(); ctx.translate(w - 7, box.top + plotH / 2); ctx.rotate(Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('% organic at detector', 0, 0); ctx.restore();

    // Dead time marker.
    ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(X(sim.geo.t0), box.top); ctx.lineTo(X(sim.geo.t0), bottom); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#64748b'; ctx.textAlign = 'left'; ctx.fillText('t₀', X(sim.geo.t0) + 4, box.top + 11);

    // Pinned snapshot overlay (dashed amber-grey).
    if (pinnedSim && pinYs.length) {
      ctx.strokeStyle = '#d97706'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5; ctx.globalAlpha = 0.7; ctx.beginPath();
      pinYs.forEach((y, i) => { const xx = X((i / n) * T); i ? ctx.lineTo(xx, Y(y)) : ctx.moveTo(xx, Y(y)); });
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }

    // Colored gradient fill under each peak, properly anchored to solventBaseline(p, t)!
    for (const pk of sim.peaks) {
      if (!pk.eluted) continue;
      const baseAtApex = solventBaseline(p, pk.tR);
      const grad = ctx.createLinearGradient(0, Y(baseAtApex + pk.height), 0, Y(baseAtApex));
      grad.addColorStop(0, pk.compound.color + '55');
      grad.addColorStop(1, pk.compound.color + '0d');
      ctx.fillStyle = grad;
      const t0 = Math.max(0, pk.tR - 4 * pk.sigma);
      const t1 = Math.min(T, pk.tR + 4 * pk.sigma);
      const stepT = Math.max(pk.sigma / 10, 0.004);
      ctx.beginPath();
      ctx.moveTo(X(t0), Y(solventBaseline(p, t0)));
      for (let t = t0; t <= t1; t += stepT) {
        const b = solventBaseline(p, t);
        const v = pk.height * Math.exp(-0.5 * ((t - pk.tR) / pk.sigma) ** 2);
        ctx.lineTo(X(t), Y(b + v));
      }
      for (let t = t1; t >= t0; t -= stepT) {
        ctx.lineTo(X(t), Y(solventBaseline(p, t)));
      }
      ctx.closePath();
      ctx.fill();
    }

    // Crisp signal trace.
    ctx.save();
    if (darkScope) { ctx.shadowColor = 'rgba(56, 189, 248, 0.7)'; ctx.shadowBlur = 7; }
    ctx.strokeStyle = darkScope ? '#38bdf8' : '#0f172a'; ctx.lineWidth = 1.9; ctx.beginPath();
    ys.forEach((y, i) => { const xx = X((i / n) * T); i ? ctx.lineTo(xx, Y(y)) : ctx.moveTo(xx, Y(y)); });
    ctx.stroke();
    ctx.restore();

    // Peak labels.
    ctx.font = '600 11px system-ui';
    drawPeakLabels(ctx, sim.peaks.filter((pk) => pk.eluted).map((pk) => ({
      text: pk.compound.name, x: X(pk.tR), y: Y(signalAt(sim, pk.tR)), color: darkScope ? pk.compound.inkDark : pk.compound.ink,
    })), { left: box.left, right: box.right, top: box.top, bg: darkScope ? '#090f1e' : '#ffffff' });

    // Uneluted warning.
    const stuck = sim.peaks.filter((pk) => !pk.eluted);
    if (stuck.length) {
      ctx.fillStyle = '#c2410c'; ctx.textAlign = 'right'; ctx.font = '600 12px system-ui';
      ctx.fillText(`Still on column: ${stuck.map((s) => s.compound.name).join(', ')} →`, box.right - 4, box.top + 12);
    }

    // Hover annotation on nearest peak.
    if (hoverT != null && hoverT >= 0 && hoverT <= T) {
      const pk = sim.peaks.filter((q) => q.eluted).sort((a, b) => Math.abs(a.tR - hoverT) - Math.abs(b.tR - hoverT))[0];
      if (pk && Math.abs(pk.tR - hoverT) < Math.max(0.45, 4 * pk.sigma)) {
        const topY = signalAt(sim, pk.tR);
        const halfY = topY - pk.height / 2;
        ctx.strokeStyle = pk.compound.color; ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(X(pk.tR), Y(topY)); ctx.lineTo(X(pk.tR), bottom); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(X(sim.geo.t0), bottom - 8); ctx.lineTo(X(pk.tR), bottom - 8); ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(X(pk.tR - pk.w50 / 2), Y(halfY)); ctx.lineTo(X(pk.tR + pk.w50 / 2), Y(halfY)); ctx.stroke();

        const nEst = Math.round(5.54 * (pk.tR / pk.w50) ** 2).toLocaleString();
        const lines = [
          pk.compound.name,
          `Retention time tR = ${pk.tR.toFixed(2)} min`,
          `Retention factor k = ${pk.k.toFixed(2)} (stuck ${pk.k.toFixed(1)}× as long as moving)`,
          `Width at half height = ${(pk.w50 * 60).toFixed(1)} s`,
          p.mode === 'gradient' ? `Apparent N ≈ ${nEst} (narrowed by gradient)` : `Plates on this peak N ≈ ${nEst}`,
          pk.compound.type === 'acid' ? `${Math.round(pk.fracNeutral * 100)}% neutral at pH ${p.pH.toFixed(1)} (pKa ${pk.compound.pKa})` : 'Neutral molecule: pH has little effect',
        ];
        ctx.font = '700 12.5px system-ui';
        const bw = Math.min(box.width - 8, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 22), bh = lines.length * 16 + 14;
        let bx = X(pk.tR) + 12; if (bx + bw > box.right) bx = X(pk.tR) - bw - 12;
        bx = Math.max(box.left + 4, bx);
        const by = box.top + 18;
        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.16)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
        ctx.fillStyle = 'rgba(255,255,255,0.97)'; ctx.strokeStyle = pk.compound.color; ctx.lineWidth = 1.5;
        ctx.fillRect(bx, by, bw, bh); ctx.strokeRect(bx, by, bw, bh);
        ctx.restore();
        ctx.textAlign = 'left'; ctx.fillStyle = '#0f172a';
        lines.forEach((l, i) => { ctx.font = i ? '12px system-ui' : '700 12.5px system-ui'; ctx.fillText(l, bx + 10, by + 19 + i * 16, bw - 18); });
      }
    }
  }

  function drawPressure() {
    const { ctx, w, h } = setupCanvas(pressCanvas);
    const box = plotBox(w);
    const top = 10, bottom = h - 18, plotH = bottom - top;
    const T = p.runTime;
    const n = 260;
    const ps = [], pinPs = [];
    let pMax = 120;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * T;
      const pv = pressureAt(sim, t);
      ps.push(pv); pMax = Math.max(pMax, pv);
      if (pinnedSim) {
        const pp = pressureAt(pinnedSim, t);
        pinPs.push(pp); pMax = Math.max(pMax, pp);
      }
    }
    pMax = Math.ceil((pMax * 1.15) / 20) * 20;
    const X = (t) => box.left + (t / T) * box.width;
    const Y = (bar) => bottom - (bar / pMax) * plotH;

    ctx.clearRect(0, 0, w, h);
    if (darkScope) { ctx.fillStyle = '#090f1e'; ctx.fillRect(0, 0, w, h); }
    ctx.font = '10.5px system-ui';
    ctx.strokeStyle = darkScope ? 'rgba(148,163,184,0.14)' : '#e2e8f0';
    ctx.fillStyle = darkScope ? '#94a3b8' : '#64748b';
    ctx.lineWidth = 1;
    const pStep = niceStep(pMax / 2.5);
    for (let bar = 0; bar <= pMax; bar += pStep) {
      ctx.beginPath(); ctx.moveTo(box.left, Y(bar)); ctx.lineTo(box.right, Y(bar)); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText(String(Math.round(bar)), box.left - 6, Y(bar) + 3.5);
    }
    ctx.save(); ctx.translate(13, top + plotH / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('Pressure (bar)', 0, 0); ctx.restore();

    if (pinnedSim && pinPs.length) {
      ctx.strokeStyle = '#d97706'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.3; ctx.globalAlpha = 0.7; ctx.beginPath();
      pinPs.forEach((v, i) => { const xx = X((i / n) * T); i ? ctx.lineTo(xx, Y(v)) : ctx.moveTo(xx, Y(v)); });
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }

    const pGrad = ctx.createLinearGradient(0, top, 0, bottom);
    pGrad.addColorStop(0, 'rgba(37, 99, 235, 0.22)');
    pGrad.addColorStop(1, 'rgba(37, 99, 235, 0.02)');
    ctx.fillStyle = pGrad;
    ctx.beginPath(); ctx.moveTo(X(0), bottom);
    ps.forEach((v, i) => ctx.lineTo(X((i / n) * T), Y(v)));
    ctx.lineTo(X(T), bottom); ctx.fill();

    ctx.strokeStyle = darkScope ? '#60a5fa' : '#2563eb'; ctx.lineWidth = 1.8; ctx.beginPath();
    ps.forEach((v, i) => { const xx = X((i / n) * T); i ? ctx.lineTo(xx, Y(v)) : ctx.moveTo(xx, Y(v)); });
    ctx.stroke();
  }

  function renderStats() {
    const { rs: minRs, missing } = worstResolution(sim);
    const P = sim.pressure;
    const st = pressureStatus(P);
    el.querySelector('#stats').innerHTML = `
      <div class="stat"><div class="k">Dead time t₀</div><div class="v">${sim.geo.t0.toFixed(2)} min</div></div>
      <div class="stat"><div class="k">Column plates N</div><div class="v">${Math.round(sim.N).toLocaleString()}</div></div>
      <div class="stat ${st.level}"><div class="k">Peak pressure (${st.label})</div><div class="v">${Math.round(P).toLocaleString()} bar</div></div>
      <div class="stat ${minRs >= 1.5 && !missing ? 'ok' : 'bad'}"><div class="k">Worst resolution${missing ? ` (${missing} peak${missing > 1 ? 's' : ''} never came out)` : ''}</div><div class="v">${isFinite(minRs) ? minRs.toFixed(2) : '—'}</div></div>`;
    el.querySelector('#legend').innerHTML = sim.peaks.map((pk) => `<span class="legend-item"><span class="swatch" style="background:${pk.compound.color}"></span>${pk.compound.name}</span>`).join('');
  }

  function renderTable() {
    const total = sim.peaks.filter((q) => q.eluted).reduce((s, q) => s + q.area, 0);
    el.querySelector('#results').innerHTML = `
      <tr><th>Compound</th><th>tR (min)</th><th>k</th><th>Width ½ (min)</th><th>Area</th><th>Height</th><th>Area %</th><th>Rs to next</th></tr>
      ${sim.sorted.map((pk, idx) => {
        const nextEluted = sim.sorted[idx + 1]?.eluted;
        const showRs = pk.eluted && nextEluted && pk.rsNext != null;
        return `<tr>
          <td><span class="swatch" style="background:${pk.compound.color}"></span>${pk.compound.name}</td>
          <td>${pk.eluted ? pk.tR.toFixed(2) : `<span class="warn">&gt; ${p.runTime}</span>`}</td>
          <td>${pk.eluted ? pk.k.toFixed(2) : '—'}</td>
          <td>${pk.eluted ? pk.w50.toFixed(4) : '—'}</td>
          <td>${pk.eluted ? Math.round(pk.area) : '—'}</td>
          <td>${pk.eluted ? Math.round(pk.height) : '—'}</td>
          <td>${pk.eluted ? (pk.area / total * 100).toFixed(1) : '—'}</td>
          <td class="${showRs && pk.rsNext < 1.5 ? 'warn' : ''}">${showRs ? pk.rsNext.toFixed(2) : '—'}</td></tr>`;
      }).join('')}`;
  }

  function renderWhy() {
    if (!prevSim || !lastKey) return;
    whyEl.innerHTML = explain(lastKey, prevSim, sim);
  }

  function renderAll() { kept = p; drawPlot(); drawPressure(); renderStats(); renderTable(); renderWhy(); renderChallenge(); }

  buildControls();
  renderAll();
  mountQuiz(el, 'simulator');
  if (focusKey) {
    const targetWrap = [...ctl.querySelectorAll('[data-wrap]')].find((q) => q.dataset.wrap === focusKey);
    if (targetWrap) {
      targetWrap.classList.add('ctl-highlight');
      targetWrap.querySelector('input, select, button')?.focus({ preventScroll: true });
      targetWrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }
  const onResize = () => { drawPlot(); drawPressure(); };
  window.addEventListener('resize', onResize);
  return () => { why.stop(); clearTimeout(dragTimer); window.removeEventListener('resize', onResize); };
}

function niceStep(x) {
  if (x <= 0 || !isFinite(x)) return 10;
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  const m = x / e;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e;
}

function byId(sim, id) { return sim.peaks.find((q) => q.compound.id === id); }
function dir(a, b, up = 'rose', down = 'fell') { return b > a ? up : down; }
function fmt(x, d = 2) { return Number(x).toFixed(d); }

function areaChange(a, b) {
  const grew = b.peaks.filter((q, i) => q.area > a.peaks[i].area * 1.02).length, shrank = b.peaks.filter((q, i) => q.area < a.peaks[i].area * 0.98).length;
  const n = (x) => `${x} peak${x === 1 ? '' : 's'}`;
  return grew && shrank ? `${n(grew)} grew and ${shrank} shrank` : grew ? `${n(grew)} grew` : shrank ? `${n(shrank)} shrank` : 'the peaks hardly changed';
}

function explain(key, a, b) {
  const pa = a.params, pb = b.params;
  const caffA = byId(a, 'caff'), caffB = byId(b, 'caff');
  const caffLine = `Caffeine moved from ${fmt(caffA.tR)} to ${fmt(caffB.tR)} min.`;
  switch (key) {
    case 'pctB':
    case 'gradStart':
    case 'gradEnd':
      return `<b>Why:</b> the C18 chains are greasy, and so are these molecules. In mostly water, a greasy molecule prefers the C18 over water, so it sticks. Organic solvent makes the mobile phase greasier too, so molecules leave the C18 sooner. ${caffLine} Because each compound has its own sensitivity (S), changing % organic can also change peak spacing.`;
    case 'gradTime':
      return `<b>Why:</b> a gradient raises % organic over time, so each compound waits near the inlet until the solvent gets strong enough to release it. A ${pb.gradTime > pa.gradTime ? 'longer, shallower' : 'shorter, steeper'} gradient raises solvent strength ${pb.gradTime > pa.gradTime ? 'more slowly, spreading peaks further apart (better resolution, longer run)' : 'faster, bunching peaks together (shorter run, less resolution)'}. ${caffLine}`;
    case 'mode':
      return pb.mode === 'gradient'
        ? `<b>Why gradients exist:</b> with one fixed solvent you must compromise. Strong enough to move the greasy compounds, and the early peaks crowd together near t₀; weak enough to separate the early ones, and the greasy ones take forever and come out low and wide. A gradient starts weak to separate early peaks, then ramps stronger to push sticky ones out sharp.`
        : `<b>Isocratic</b> uses one fixed solvent mix. It is simple and reproducible, but late peaks grow wide and short, and very greasy compounds like ibuprofen may stay stuck on the column.`;
    case 'solvent':
      return `<b>Why:</b> methanol is a weaker reversed-phase solvent than acetonitrile, so you need more of it for the same retention. ${caffLine} Methanol-water mixtures are also more viscous (look at the pressure hump below), shifting peak pressure from ${Math.round(a.pressure)} to ${Math.round(b.pressure)} bar. Methanol’s UV cutoff is ~205 nm (where 1 cm already blocks 90% of light), so gradients climb unless you stay near 230 nm or higher.`;
    case 'pH': {
      const aspA = byId(a, 'asp'), aspB = byId(b, 'asp');
      return `<b>Why:</b> aspirin (pKa 3.5) and ibuprofen (pKa 4.4) are weak acids. Below their pKa they stay neutral and greasy, sticking to C18. Above their pKa they ionize and prefer water. At pH ${fmt(pb.pH, 1)} aspirin is ${Math.round(aspB.fracNeutral * 100)}% neutral (was ${Math.round(aspA.fracNeutral * 100)}%), and its t<sub>R</sub> ${dir(aspA.tR, aspB.tR)} to ${fmt(aspB.tR)} min. Neutral caffeine and acetaminophen barely move.`;
    }
    case 'flow':
      return `<b>Why:</b> ${pb.flow > pa.flow ? 'faster' : 'slower'} flow pushes the column volume through ${pb.flow > pa.flow ? 'sooner' : 'more slowly'}, so t₀ ${dir(a.geo.t0, b.geo.t0)} to ${fmt(b.geo.t0)} min. Pressure scales directly with flow: ${Math.round(a.pressure)} → ${Math.round(b.pressure)} bar. Plate count ${dir(a.N, b.N)} from ${Math.round(a.N).toLocaleString()} to ${Math.round(b.N).toLocaleString()} (see Module 2 for the van Deemter sweet spot). Peak areas ${dir(b.params.flow, a.params.flow)} too: the detector sees concentration, and at ${pb.flow > pa.flow ? 'faster flow each band spends less time' : 'slower flow each band spends longer'} in the cell. Standards and samples must run at the same flow, or the amounts come out wrong.`;
    case 'length': {
      const longer = pb.length > pa.length;
      const last = (s) => s.sorted[s.sorted.length - 1];
      if (!last(a).eluted || !last(b).eluted) return `<b>Why:</b> a ${longer ? 'longer' : 'shorter'} column gives ${longer ? 'more' : 'fewer'} plates (${Math.round(a.N).toLocaleString()} → ${Math.round(b.N).toLocaleString()}), and pressure and dead time change in step with length (${Math.round(a.pressure)} → ${Math.round(b.pressure)} bar). The recording stops at ${pb.runTime} minutes, before every peak is out. Raise the run time to see them all.`;
      const lastA = last(a).tR, lastB = last(b).tR;
      const base = `<b>Why:</b> a ${longer ? 'longer' : 'shorter'} column gives ${longer ? 'more' : 'fewer'} plates (${Math.round(a.N).toLocaleString()} → ${Math.round(b.N).toLocaleString()}), and pressure and dead time change in step with length (${Math.round(a.pressure)} → ${Math.round(b.pressure)} bar). `;
      return base + (pb.mode === 'gradient'
        ? `The peaks move less than you might expect: the last one went from ${fmt(lastA)} to ${fmt(lastB)} min, and worst resolution from ${fmt(worstResolution(a).rs)} to ${fmt(worstResolution(b).rs)}. The gradient still takes ${pb.gradTime} minutes, and it is the rising solvent that releases each compound. To get the benefit of a longer column, make the gradient longer in proportion.`
        : `With a fixed solvent, run time changes in step too (last peak ${fmt(lastA, 1)} → ${fmt(lastB, 1)} min), but resolution grows only with √length, so doubling the column buys about 40% more.`);
    }
    case 'id':
      return pb.id < pa.id
        ? `<b>Why:</b> at the same flow rate, liquid has to move faster through a narrower tube, so dead time shrinks (${fmt(a.geo.t0)} → ${fmt(b.geo.t0)} min), peaks come out sooner and pressure climbs (${Math.round(a.pressure)} → ${Math.round(b.pressure)} bar). Narrow 2.1 mm columns normally run at 0.2–0.4 mL/min. At that flow the same sample is dissolved in far less liquid, so peaks are taller and you use less solvent.`
        : `<b>Why:</b> at the same flow rate, liquid moves more slowly through a wider tube, so dead time grows (${fmt(a.geo.t0)} → ${fmt(b.geo.t0)} min), peaks come out later and pressure falls (${Math.round(a.pressure)} → ${Math.round(b.pressure)} bar). To keep the same speed, a wider column needs more flow: four times the cross-section takes four times the flow, and four times the solvent.`;
    case 'dp':
      return pb.dp < pa.dp
        ? `<b>Why:</b> smaller particles shorten the trips in and out of the pores and even out the paths between beads, so peaks get sharper: plates went from ${Math.round(a.N).toLocaleString()} to ${Math.round(b.N).toLocaleString()}. The price is narrower gaps, and pressure that grows with 1/d² (${Math.round(a.pressure)} → ${Math.round(b.pressure)} bar).`
        : `<b>Why:</b> bigger particles mean longer trips in and out of the pores and more uneven paths between beads, so peaks get wider: plates went from ${Math.round(a.N).toLocaleString()} to ${Math.round(b.N).toLocaleString()}. What you gain is wide gaps and low pressure (${Math.round(a.pressure)} → ${Math.round(b.pressure)} bar).`;
    case 'dwellVol':
      return `<b>Why:</b> the pump mixes A and B upstream, and the new mix has to fill the mixer and tubing before the column feels it. At ${fmt(pb.flow)} mL/min, ${fmt(pb.dwellVol, 1)} mL takes ${fmt(pb.dwellVol / pb.flow, 1)} min, so the gradient reaches the column that much late and ${pb.dwellVol > pa.dwellVol ? 'every peak waits longer' : 'peaks come out sooner'}. ${caffLine} This is why the same gradient method can give different retention times on two instruments.`;
    case 'temp': {
      const warmer = pb.temp > pa.temp;
      return `<b>Why:</b> ${warmer ? 'warmer liquid is thinner' : 'cooler liquid is thicker'}, so pressure ${dir(a.pressure, b.pressure, 'rose', 'dropped')} from ${Math.round(a.pressure)} to ${Math.round(b.pressure)} bar, and diffusion ${warmer ? 'speeds up' : 'slows down'}. ${warmer ? 'Warmer' : 'Cooler'} molecules ${warmer ? 'spend less of their time on the C18 (sticking releases heat, so warmth works against it)' : 'spend more of their time on the C18'}, so retention ${dir(caffA.tR, caffB.tR, 'increased', 'dropped')}. ${caffLine} That is why a stable column oven is essential.`;
    }
    case 'injVol': {
      const bigger = pb.injVol > pa.injVol;
      return `<b>Why:</b> peak area tracks total mass injected, so areas ${bigger ? 'grew' : 'shrank'} in proportion to volume. Because the injection itself is a liquid plug, a ${bigger ? 'larger plug widens' : 'smaller plug sharpens'} early narrow peaks: the first peak’s width went from ${fmt(a.sorted[0].w50 * 60, 1)} to ${fmt(b.sorted[0].w50 * 60, 1)} s.`;
    }
    case 'lambda':
      return `<b>Why:</b> Beer–Lambert law (A = ε · path · concentration) depends on each compound’s wavelength spectrum: the main bands are near 245 nm for acetaminophen, 273 nm for caffeine and 222 nm for ibuprofen. Concentrations did not change, only how strongly each compound absorbs: at ${pb.lambda} nm ${areaChange(a, b)}.${pb.lambda < 212 ? ' Down here nearly everything absorbs, including solvents and impurities, so a peak tells you less about what it is.' : ''}`;
    case 'runTime':
      return `<b>Tip:</b> run time only sets how long you record. Any compound still on the column when the run stops can elute during the <i>next</i> injection as a wide ghost peak.`;
    default:
      return '';
  }
}
