import { DEFAULTS, simulate, signalAt } from '../chem.js';
import { setupCanvas } from '../plot.js';
import { syncAllRanges } from '../ui.js';

const SECTIONS = [
  {
    id: 'pump', title: 'Pump & Gradient',
    items: [
      {
        id: 'flow', name: 'Flow rate', simKey: 'flow',
        phys: 'Sets mobile phase velocity u through the column. Higher flow drops dead time t₀ and raises pressure linearly, while shifting you along the van Deemter curve.',
        where: 'Pump panel → Flow (mL/min).',
        watch: 'Never jump straight to high flow on a cold column; ramp flow gradually so pressure stays below the column’s limit.',
      },
      {
        id: 'comp', name: 'Solvent %B & channel', simKey: 'pctB',
        phys: 'Sets the organic fraction φ. Stronger organic (higher %B, or ACN vs MeOH) weakens hydrophobic binding to C18 so every compound elutes sooner.',
        where: 'Pump panel → Solvents A/B & %B.',
        watch: 'Check bottle labels! Swapping MeOH into an ACN method shifts retention later and raises pressure.',
      },
      {
        id: 'grad', name: 'Gradient timetable', simKey: 'gradTime',
        phys: 'Ramps %B from start to end over time. Shallow gradients spread peaks apart for higher resolution; steep gradients compress runs.',
        where: 'Pump panel → Timetable (Time, %B).',
        watch: 'Always include a high-%B wash and a 5–10 column-volume re-equilibration step at starting %B.',
      },
      {
        id: 'plim', name: 'Pressure limits (Min / Max)', simKey: 'flow',
        phys: 'Hardware safety shutoff. Max pressure protects column frits and seals from blockages; min pressure stops the pump if a bottle runs dry or a fitting leaks.',
        where: 'Pump panel → Pressure Limits (bar).',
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
        where: 'Sampler panel → Injection Volume (µL).',
        watch: 'Keep injection volume ≤ 1–2% of column void volume (around 5–20 µL for 150×4.6 mm, 1–5 µL for 2.1 mm UHPLC).',
      },
      {
        id: 'wash', name: 'Needle wash', simKey: null,
        phys: 'Rinses the outside of the needle and valve seat with strong organic solvent between vials so sticky hydrophobic analytes do not carry over into blanks.',
        where: 'Sampler panel → Wash Vial / Flush Port.',
        watch: 'If a blank after a high standard shows a small peak at the analyte’s exact tR, strengthen or lengthen the needle wash.',
      },
    ],
  },
  {
    id: 'oven', title: 'Column Compartment',
    items: [
      {
        id: 'temp', name: 'Temperature (°C)', simKey: 'temp',
        phys: 'Controls mobile-phase viscosity (lowering pressure when warm) and speeds up adsorption/desorption kinetics, shifting retention ~1–2% earlier per °C.',
        where: 'Column Comp. → Left / Right Temperature.',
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
        where: 'DAD / VWD panel → Signal A Wavelength (nm).',
        watch: 'Stay above the mobile phase UV cutoff (ACN ~190 nm, MeOH ~205 nm) to avoid a climbing gradient baseline.',
      },
      {
        id: 'bw', name: 'Bandwidth & Reference', simKey: 'lambda',
        phys: 'Bandwidth averages a small nm window to reduce noise; Reference subtracts a non-absorbing wavelength (e.g., 360 nm) to cancel refractive-index baseline drift.',
        where: 'DAD panel → Bandwidth (nm) & Reference (nm).',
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
        where: 'Integration → Slope Sensitivity.',
        watch: 'Test it on the interactive chromatogram below!',
      },
      {
        id: 'reject', name: 'Area & Height reject', simKey: null,
        phys: 'Discards tiny integrated blips below a minimum area or peak height so baseline ripples do not clutter your report table.',
        where: 'Integration → Area Reject / Height Reject.',
        watch: 'Never set area reject higher than your lowest calibration standard or LOQ peak.',
      },
    ],
  },
];

export function mount(el) {
  let activeItem = SECTIONS[0].items[0];
  let slopeSens = 45;   // mAU/min threshold
  let areaReject = 40;  // mAU·s
  let heightReject = 8; // mAU

  const integSim = simulate({
    ...DEFAULTS,
    runTime: 16,
    fault: {
      noise: 5,
      ghostPeaks: [
        { tR: 4.9, sigma: 0.08, height: 13 },
        { tR: 13.7, sigma: 0.14, height: 8 },
      ],
    },
  });

  el.innerHTML = `
    <h1>Connecting it to ChemStation</h1>
    <p class="question">What does each method and integration setting change physically?</p>
    <p class="lead">Click any section of a generic HPLC method below to see what it changes inside the column or detector, jump straight to that knob in the Chromatogram Lab, and test how integration events decide which peaks make it into your report.</p>

    <div class="grid lab side">
      <div class="panel">
        <h2>Method Sections Map</h2>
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
      <p class="hint">This chromatogram has 5 real peaks plus baseline noise and 2 small impurity blips. Adjust <b>Slope sensitivity</b>, <b>Area reject</b>, and <b>Height reject</b> to see which peaks get integrated (teal) vs ignored (grey).</p>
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
          <canvas class="plot" id="integPlot" style="height:280px"></canvas>
        </div>
      </div>
    </div>`;

  const csInfo = el.querySelector('#csInfo');
  const integCanvas = el.querySelector('#integPlot');

  function renderInfo() {
    const it = activeItem;
    const link = it.simKey ? `#simulator?focus=${it.simKey}` : null;
    csInfo.innerHTML = `
      <h3>${it.name}</h3>
      <div class="label">What it changes physically</div><p>${it.phys}</p>
      <div class="label">Where to find it in ChemStation</div><p>${it.where}</p>
      <div class="label">Watch out for</div><p>${it.watch}</p>
      ${link ? `<div class="btn-row" style="margin-top:14px"><a href="${link}" class="btn primary">Open in Chromatogram Lab →</a></div>` : ''}`;
  }

  function detectPeaks() {
    const T = integSim.params.runTime;
    const N = 640;
    const dt = T / N;
    const ys = [];
    for (let i = 0; i <= N; i++) ys.push(signalAt(integSim, i * dt));

    // Simple slope-triggered peak finder
    const found = [];
    let inPeak = false, startI = 0;
    for (let i = 1; i < N; i++) {
      const slope = (ys[i] - ys[i - 1]) / dt;
      if (!inPeak && slope > slopeSens) {
        inPeak = true;
        startI = Math.max(0, i - 2);
      } else if (inPeak) {
        const backFlat = Math.abs(slope) < slopeSens * 0.35 && ys[i] < ys[startI] + 3;
        if (backFlat || i === N - 1) {
          inPeak = false;
          const endI = i;
          if (endI - startI < 3) continue;
          let maxH = 0, maxI = startI, areaMin = 0;
          const y0 = ys[startI], y1 = ys[endI];
          for (let j = startI; j <= endI; j++) {
            const frac = (j - startI) / (endI - startI);
            const base = y0 + (y1 - y0) * frac;
            const h = Math.max(0, ys[j] - base);
            if (h > maxH) { maxH = h; maxI = j; }
            if (j > startI) {
              const prevBase = y0 + (y1 - y0) * ((j - 1 - startI) / (endI - startI));
              areaMin += 0.5 * (Math.max(0, ys[j - 1] - prevBase) + h) * dt;
            }
          }
          const area = areaMin * 60;
          const accepted = area >= areaReject && maxH >= heightReject;
          found.push({ startI, endI, maxI, tR: maxI * dt, area, height: maxH, accepted });
        }
      }
    }
    return { ys, dt, T, N, found };
  }

  function drawInteg() {
    el.querySelector('#slopeV').textContent = `${slopeSens} mAU/min`;
    el.querySelector('#areaV').textContent = `${areaReject}`;
    el.querySelector('#heightV').textContent = `${heightReject}`;
    syncAllRanges(el);

    const { ys, dt, T, N, found } = detectPeaks();
    const accCount = found.filter((p) => p.accepted).length;
    const rejCount = found.length - accCount;
    el.querySelector('#integStats').innerHTML = `
      <div class="stat ok"><div class="k">Integrated peaks</div><div class="v">${accCount}</div></div>
      <div class="stat"><div class="k">Rejected blips</div><div class="v">${rejCount}</div></div>`;

    const { ctx, w, h } = setupCanvas(integCanvas);
    const left = 44, right = w - 14, top = 16, bottom = h - 28;
    const pw = right - left, ph = bottom - top;
    let yMax = Math.max(40, ...ys) * 1.14;
    const X = (t) => left + (t / T) * pw;
    const Y = (y) => bottom - (y / yMax) * ph;

    ctx.clearRect(0, 0, w, h);
    ctx.font = '11px system-ui'; ctx.strokeStyle = '#e2e8f0'; ctx.fillStyle = '#64748b'; ctx.lineWidth = 1;
    for (let t = 0; t <= T; t += 2) {
      ctx.beginPath(); ctx.moveTo(X(t), top); ctx.lineTo(X(t), bottom); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(String(t), X(t), bottom + 14);
    }

    // Shade integrated (teal) vs rejected (grey) peaks
    for (const pk of found) {
      ctx.fillStyle = pk.accepted ? 'rgba(13, 148, 136, 0.28)' : 'rgba(148, 163, 184, 0.25)';
      ctx.beginPath();
      ctx.moveTo(X(pk.startI * dt), Y(ys[pk.startI]));
      for (let j = pk.startI; j <= pk.endI; j++) ctx.lineTo(X(j * dt), Y(ys[j]));
      ctx.closePath(); ctx.fill();

      // Baseline tick marks
      ctx.strokeStyle = pk.accepted ? '#0d9488' : '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(X(pk.startI * dt), Y(ys[pk.startI]) - 6); ctx.lineTo(X(pk.startI * dt), Y(ys[pk.startI]) + 6);
      ctx.moveTo(X(pk.endI * dt), Y(ys[pk.endI]) - 6); ctx.lineTo(X(pk.endI * dt), Y(ys[pk.endI]) + 6);
      ctx.stroke();

      ctx.fillStyle = pk.accepted ? '#0f766e' : '#64748b';
      ctx.font = '600 10px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(pk.tR.toFixed(1) + 'm', X(pk.tR), Math.max(top + 10, Y(ys[pk.maxI]) - 7));
    }

    // Main trace
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.7; ctx.beginPath();
    ys.forEach((y, i) => { const xx = X(i * dt); i ? ctx.lineTo(xx, Y(y)) : ctx.moveTo(xx, Y(y)); });
    ctx.stroke();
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
