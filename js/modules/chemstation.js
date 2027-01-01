import { DEFAULTS, simulate, signalAt } from '../chem.js';
import { setupCanvas, haloText } from '../plot.js';
import { syncAllRanges } from '../ui.js';

const SECTIONS = [
  {
    id: 'pump', title: 'Pump & Gradient',
    items: [
      {
        id: 'flow', name: 'Flow rate', simKey: 'flow',
        phys: 'Sets mobile phase velocity u through the column. Higher flow drops dead time t₀ and raises pressure linearly, while shifting you along the van Deemter curve. Peak areas shrink as flow rises, because each band spends less time in the detector.',
        where: 'Set up Pump → Flow (mL/min).',
        watch: 'Never jump straight to high flow on a cold column; ramp flow gradually so pressure stays below the column’s limit.',
      },
      {
        id: 'comp', name: 'Solvent %B & channel', simKey: 'pctB',
        phys: 'Sets the organic fraction φ. Stronger organic (higher %B, or ACN vs MeOH) weakens hydrophobic binding to C18 so every compound elutes sooner.',
        where: 'Set up Pump → Solvents (A, B and %B).',
        watch: 'Check bottle labels! Swapping MeOH into an ACN method shifts retention later and raises pressure.',
      },
      {
        id: 'grad', name: 'Gradient timetable', simKey: 'gradTime',
        phys: 'Ramps %B from start to end over time. Shallow gradients spread peaks apart for higher resolution; steep gradients compress runs.',
        where: 'Set up Pump → Timetable (Time, %B, Flow).',
        watch: 'Always include a high-%B wash and a 5–10 column-volume re-equilibration step at starting %B.',
      },
      {
        id: 'plim', name: 'Pressure limits (Min / Max)', simKey: null,
        phys: 'Hardware safety shutoff. Max pressure protects column frits and seals from blockages; min pressure stops the pump if a bottle runs dry or a fitting leaks.',
        where: 'Set up Pump → Pressure Limits, Max and Min (bar).',
        watch: 'Set Max ~50–100 bar above normal operating pressure, and Min around 10–20 bar.',
      },
    ],
  },
  {
    id: 'injector', title: 'Autosampler / Injector',
    items: [
      {
        id: 'injVol', name: 'Injection volume', simKey: 'injVol',
        phys: 'Sets how many µL of sample enter the loop. Peak area scales linearly with volume, but oversized plugs broaden early peaks before separation begins.',
        where: 'Set up Injector → Injection Volume (µL).',
        watch: 'Keep injection volume ≤ 1–2% of column void volume (around 5–20 µL for 150×4.6 mm, 1–5 µL for 2.1 mm UHPLC).',
      },
      {
        id: 'wash', name: 'Needle wash', simKey: null,
        phys: 'Dips the needle in a vial of strong solvent before it injects, so sample clinging to the outside does not reach the next run. It does not clean the inside of the needle, the seat or the valve: the mobile phase flushes those during the run.',
        where: 'Set up Injector → Injection with Needle Wash, and the wash vial’s position.',
        watch: 'If a blank after a high standard shows a small peak at the analyte’s exact tR, use a stronger wash solvent. If it stays, suspect the needle seat or the valve’s rotor seal.',
      },
    ],
  },
  {
    id: 'oven', title: 'Column Compartment',
    items: [
      {
        id: 'temp', name: 'Temperature (°C)', simKey: 'temp',
        phys: 'Controls mobile-phase viscosity (lowering pressure when warm) and shifts the balance toward the liquid: sticking to C18 releases heat, so warmth works against it. Retention drops ~1–2% per °C in isocratic runs (less in a gradient, where the rising organic does most of the work).',
        where: 'Set up Column Thermostat → Temperature, left and right.',
        watch: 'Keep both sides matched and wait for the ready tolerance before starting a sequence.',
      },
    ],
  },
  {
    id: 'detector', title: 'UV / DAD Detector',
    items: [
      {
        id: 'lambda', name: 'Signal wavelength (nm)', simKey: 'lambda',
        phys: 'Selects which UV wavelength the photodiode measures. Each compound has its own molar absorptivity ε(λ) (Beer–Lambert law).',
        where: 'Set up DAD Signals → Signal A, Sample wavelength (nm). A VWD has just one wavelength.',
        watch: 'The UV cutoff (ACN ~190 nm, MeOH ~205 nm) is where 1 cm of solvent already blocks 90% of the light, so it is not a safe limit. For a flat gradient baseline stay about 25 nm above it: 230 nm or higher with methanol.',
      },
      {
        id: 'bw', name: 'Bandwidth & Reference', simKey: null,
        phys: 'Bandwidth averages a small nm window to reduce noise; Reference subtracts a non-absorbing wavelength (e.g., 360 nm) to cancel refractive-index baseline drift.',
        where: 'Set up DAD Signals → the Bw and Reference columns beside each signal.',
        watch: 'Make sure your analyte does not absorb at the reference wavelength, or it will subtract your real peak!',
      },
    ],
  },
  {
    id: 'integ', title: 'Integration Events',
    items: [
      {
        id: 'slope', name: 'Slope sensitivity', simKey: null,
        phys: 'Sets how steep the signal rise must be before the integrator marks peak start and peak end. Too low integrates baseline noise; too high clips wide peaks early.',
        where: 'Integration Events → Initial Events → Slope Sensitivity.',
        watch: 'Test it on the chromatogram below: lower it until noise gets picked up, then raise it until a small peak disappears.',
      },
      {
        id: 'pwidth', name: 'Peak width', simKey: null,
        phys: 'Tells the integrator how wide a real peak is, so it averages over about that time and ignores faster wiggles. Too narrow follows noise; too wide smears neighboring peaks into one.',
        where: 'Integration Events → Initial Events → Peak Width (min). The detector has its own Peakwidth setting, which sets how often it takes a reading.',
        watch: 'Set it close to the width at half height of your narrowest real peak.',
      },
      {
        id: 'reject', name: 'Area & Height reject', simKey: null,
        phys: 'Discards tiny integrated blips below a minimum area or peak height so baseline ripples do not clutter your report table.',
        where: 'Integration Events → Initial Events → Area Reject and Height Reject.',
        watch: 'Never set area reject higher than your lowest calibration standard or LOQ peak.',
      },
    ],
  },
];

export function mount(el) {
  let activeItem = SECTIONS[0].items[0];
  let slopeSens = 50;   // mAU/min threshold
  let areaReject = 40;  // mAU·s
  let heightReject = 4; // mAU

  const integSim = simulate({
    ...DEFAULTS,
    runTime: 16,
    fault: {
      noise: 5,
      ghostPeaks: [
        { tR: 6.7, sigma: 0.08, height: 13 },
        { tR: 11.3, sigma: 0.14, height: 8 },
      ],
    },
  });

  el.innerHTML = `
    <h1>Connecting it to ChemStation</h1>
    <p class="question">What does each method and integration setting change physically?</p>
    <p class="lead">Click any section of a generic HPLC method below to see what it changes inside the column or detector, try the ones the Chromatogram Lab has, and test how integration events decide which peaks make it into your report.</p>

    <div class="grid lab side">
      <div class="panel">
        <h2>Method Sections Map</h2>
        <p class="hint">In classic ChemStation the pump, injector, oven and detector settings are in the <b>Method and Run Control</b> view, under <b>Instrument</b>. Integration events are in the <b>Data Analysis</b> view, under <b>Integration</b>. Names differ a little between versions.</p>
        <div class="cs-grid" id="csMap">
          ${SECTIONS.map((sec) => `
            <div class="cs-block">
              <div class="cs-title">${sec.title}</div>
              ${sec.items.map((it) => `
                <button class="cs-item ${it.id === activeItem.id ? 'on' : ''}" data-item="${it.id}">${it.name}</button>
              `).join('')}
            </div>`).join('')}
        </div>
      </div>

      <div class="panel info" id="csInfo"></div>
    </div>

    <div class="panel" style="margin-top:16px">
      <h2>Live Integration Events Playground</h2>
      <p class="hint">This chromatogram has 5 real peaks plus baseline noise and 2 small, wide impurity peaks (near 6.7 and 11.3 min). Teal peaks go into the report; grey marks were found but rejected. The noise is drawn far stronger than a healthy detector’s so you can see what it does, and peak width is fixed at 0.05 min, so do not copy these slider values into a real method.</p>
      <div class="why" id="integWhy" aria-live="polite"></div>
      <div class="grid lab" style="margin-top:12px">
        <div class="controls">
          <label for="slopeEl">Slope sensitivity <span class="val" id="slopeV"></span></label>
          <input id="slopeEl" type="range" min="10" max="150" step="5" value="${slopeSens}">
          <label for="areaEl">Area reject (mAU·s) <span class="val" id="areaV"></span></label>
          <input id="areaEl" type="range" min="0" max="250" step="10" value="${areaReject}">
          <label for="heightEl">Height reject (mAU) <span class="val" id="heightV"></span></label>
          <input id="heightEl" type="range" min="0" max="40" step="1" value="${heightReject}">
          <div class="stats" id="integStats"></div>
        </div>
        <div>
          <canvas class="plot" id="integPlot" role="img" aria-label="Chromatogram with the integrated peaks shaded" style="height:280px"></canvas>
        </div>
      </div>
    </div>`;

  const csInfo = el.querySelector('#csInfo');
  const integCanvas = el.querySelector('#integPlot');

  function renderInfo() {
    const it = activeItem;
    // % organic is only shown in isocratic mode.
    const link = it.simKey ? `#simulator?${it.simKey === 'pctB' ? 'mode=isocratic&' : ''}focus=${it.simKey}` : null;
    csInfo.innerHTML = `
      <h3>${it.name}</h3>
      <div class="label">What it changes physically</div><p>${it.phys}</p>
      <div class="label">Where to find it in ChemStation</div><p>${it.where}</p>
      <div class="label">Watch out for</div><p>${it.watch}</p>
      ${link ? `<div class="btn-row" style="margin-top:14px"><a href="${link}" class="btn primary">Open in Chromatogram Lab →</a></div>` : ''}`;
  }

  // Trace, plus a copy averaged over ~0.05 min (what "peak width" does in a real integrator).
  const T = integSim.params.runTime;
  const DT = 0.005; // min
  const ys = [];
  for (let i = 0; i <= Math.round(T / DT); i++) ys.push(signalAt(integSim, i * DT));
  const SM = 5; // points each side
  const smooth = ys.map((_, i) => {
    let s = 0, n = 0;
    for (let j = Math.max(0, i - SM); j <= Math.min(ys.length - 1, i + SM); j++) { s += ys[j]; n++; }
    return s / n;
  });
  const slopeAt = (i) => (smooth[Math.min(ys.length - 1, i + SM)] - smooth[Math.max(0, i - SM)]) / (2 * SM * DT);

  // A peak starts when the signal climbs faster than the threshold. It ends when the fall flattens
  // out, or at the valley where the next climb starts.
  function detectPeaks() {
    const found = [];
    let start = -1, falling = false;
    const close = (end) => {
      let maxI = start, height = 0, area = 0;
      const y0 = smooth[start], y1 = smooth[end];
      for (let j = start; j <= end; j++) {
        const v = smooth[j] - (y0 + (y1 - y0) * (j - start) / Math.max(1, end - start));
        area += v * DT * 60;
        if (v > height) { height = v; maxI = j; }
      }
      if (end - start >= 4) found.push({ startI: start, endI: end, maxI, tR: maxI * DT, area, height, accepted: area >= areaReject && height >= heightReject });
      start = -1; falling = false;
    };
    for (let i = 1; i < ys.length; i++) {
      const d = slopeAt(i);
      if (start < 0) {
        if (d > slopeSens) start = i;
      } else if (d < -slopeSens) {
        falling = true;
      } else if (falling && d > slopeSens) {
        close(i); start = i;
      } else if (falling ? d > -slopeSens : d <= 0 && smooth[i] <= smooth[start]) {
        close(i);
      }
    }
    if (start >= 0) close(ys.length - 1);
    return found;
  }

  // Name what the current settings did, using the known positions of the real peaks.
  function explainInteg(found) {
    const has = (t) => found.some((q) => q.accepted && Math.abs(q.tR - t) < 0.25);
    const real = integSim.peaks.filter((q) => has(q.tR)).length;
    const blips = integSim.fault.ghostPeaks.filter((g) => has(g.tR)).length;
    const rejected = found.filter((q) => !q.accepted).length;
    const extra = found.filter((q) => q.accepted).length - real - blips;
    if (extra > 0) return `<b>Why:</b> ${extra} piece${extra > 1 ? 's' : ''} of baseline noise went into the report. The slope setting is low enough that ordinary wiggles count as peaks, and the reject limits are too low to throw them out.`;
    if (real < 5) return `<b>Why:</b> ${5 - real} real peak${real < 4 ? 's are' : ' is'} missing from the report, because the reject limits are higher than ${real < 4 ? 'they are' : 'it is'}. That is why a reject limit must stay below your smallest standard.`;
    const noise = rejected > 6 ? ` At ${slopeSens} mAU/min ordinary wiggles trigger it too: ${rejected} extra bumps were found, and only the reject limits keep them out.` : '';
    if (blips === 2) return `<b>Why:</b> all 5 real peaks and both impurities are in the report. The one at 11.3 min rises so gently that only a low slope setting catches it.${noise}`;
    const wideSeen = found.some((q) => Math.abs(q.tR - 11.3) < 0.25);
    const wide = slopeSens <= 15 ? 'is chopped into small pieces by the noise, because the integrator reacts to every wiggle'
      : !wideSeen ? `rises too gently to trigger ${slopeSens} mAU/min`
      : slopeSens > 30 ? `rises so gently that at ${slopeSens} mAU/min only its steepest part counts, which falls below the reject limits`
      : 'was found, but is below the reject limits';
    if (has(6.7)) return `<b>Why:</b> all 5 real peaks and the impurity at 6.7 min are in the report. The wider one at 11.3 min ${wide}.${noise}`;
    return `<b>Why:</b> only the 5 real peaks are in the report. The two impurities ${slopeSens > 75 ? `rise too gently for ${slopeSens} mAU/min` : 'are below the reject limits'}. That is fine if you do not care about them, and a problem if you are testing purity.${noise}`;
  }

  function drawInteg() {
    el.querySelector('#slopeV').textContent = `${slopeSens} mAU/min`;
    el.querySelector('#areaV').textContent = `${areaReject}`;
    el.querySelector('#heightV').textContent = `${heightReject}`;
    syncAllRanges(el);

    const found = detectPeaks();
    el.querySelector('#integWhy').innerHTML = explainInteg(found);
    const accCount = found.filter((p) => p.accepted).length;
    const rejCount = found.length - accCount;
    el.querySelector('#integStats').innerHTML = `
      <div class="stat ok"><div class="k">Integrated peaks</div><div class="v">${accCount}</div></div>
      <div class="stat"><div class="k">Found but rejected</div><div class="v">${rejCount}</div></div>`;

    const { ctx, w, h } = setupCanvas(integCanvas);
    const left = 44, right = w - 14, top = 16, bottom = h - 28;
    const pw = right - left, ph = bottom - top;
    let yMax = Math.max(40, ...ys) * 1.14;
    const X = (t) => left + (t / T) * pw;
    const Y = (y) => bottom - 10 - (y / yMax) * (ph - 10); // room for noise below zero

    ctx.clearRect(0, 0, w, h);
    ctx.font = '11px system-ui'; ctx.strokeStyle = '#e2e8f0'; ctx.fillStyle = '#64748b'; ctx.lineWidth = 1;
    for (let t = 0; t <= T; t += 2) {
      ctx.beginPath(); ctx.moveTo(X(t), top); ctx.lineTo(X(t), bottom); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(String(t), X(t), bottom + 14);
    }

    ctx.fillText('Time (min)', left + pw / 2, h - 1);

    // Rejected finds: a faint tick under the axis line, no label.
    ctx.fillStyle = '#94a3b8';
    for (const pk of found) if (!pk.accepted) ctx.fillRect(X(pk.tR) - 1, bottom - 7, 2, 7);

    // Integrated peaks: shaded, with start and end marks.
    const good = found.filter((pk) => pk.accepted);
    for (const pk of good) {
      const x0 = X(pk.startI * DT), x1 = X(pk.endI * DT);
      ctx.fillStyle = 'rgba(13, 148, 136, 0.28)';
      ctx.beginPath(); ctx.moveTo(x0, Y(smooth[pk.startI]));
      for (let j = pk.startI; j <= pk.endI; j++) ctx.lineTo(X(j * DT), Y(ys[j]));
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#0d9488'; ctx.lineWidth = 1.5;
      for (const [x, i] of [[x0, pk.startI], [x1, pk.endI]]) {
        ctx.beginPath(); ctx.moveTo(x, Y(smooth[i]) - 6); ctx.lineTo(x, Y(smooth[i]) + 6); ctx.stroke();
      }
    }

    // Main trace
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.5; ctx.beginPath();
    ys.forEach((y, i) => { const xx = X(i * DT); i ? ctx.lineTo(xx, Y(y)) : ctx.moveTo(xx, Y(y)); });
    ctx.stroke();

    // With dozens of accepted noise bumps, label only the tallest.
    ctx.fillStyle = '#0f766e'; ctx.font = '600 10.5px system-ui'; ctx.textAlign = 'center';
    for (const pk of [...good].sort((p, q) => q.height - p.height).slice(0, 7)) {
      haloText(ctx, `${pk.tR.toFixed(1)} min`, X(pk.tR), Math.max(top + 10, Y(ys[pk.maxI]) - 7));
    }
  }

  el.querySelector('#csMap').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-item]'); if (!b) return;
    for (const sec of SECTIONS) {
      const hit = sec.items.find((x) => x.id === b.dataset.item);
      if (hit) { activeItem = hit; break; }
    }
    for (const x of el.querySelectorAll('#csMap .cs-item')) x.classList.toggle('on', x === b);
    renderInfo();
  });

  el.querySelector('#slopeEl').addEventListener('input', (e) => { slopeSens = Number(e.target.value); drawInteg(); });
  el.querySelector('#areaEl').addEventListener('input', (e) => { areaReject = Number(e.target.value); drawInteg(); });
  el.querySelector('#heightEl').addEventListener('input', (e) => { heightReject = Number(e.target.value); drawInteg(); });

  const onResize = () => drawInteg();
  window.addEventListener('resize', onResize);
  renderInfo();
  drawInteg();
  return () => window.removeEventListener('resize', onResize);
}
