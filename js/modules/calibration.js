import { DEFAULTS, simulate } from '../chem.js';
import { setupCanvas } from '../plot.js';
import { syncAllRanges } from '../ui.js';

const STD_DEFAULTS = [10, 25, 50, 100, 200]; // µg/mL
const WHY_TOPICS = {
  beer: `<b>Beer–Lambert law:</b> absorbance is proportional to concentration (A = ε · b · c). As a peak flows through the UV cell, integrating absorbance over time sums up every molecule that passed through — so total <b>peak area</b> scales linearly with concentration.`,
  area: `<b>Why area beats height:</b> if a column ages slightly, temperature shifts, or injection volume widens the peak, peak <i>height</i> drops while width grows. Total <i>area</i> stays constant because the same number of molecules still crossed the detector.`,
  bracket: `<b>Why bracketing standards matter:</b> always keep your unknown between your lowest and highest standards. Extrapolating past the top standard risks hitting detector saturation (where Beer–Lambert bends) or magnifying small slope errors.`,
  istd: `<b>Internal vs external standard:</b> external calibration (shown here) relies on identical injection volume and sample prep every run. Adding a known amount of an <i>internal standard</i> to every vial cancels out injection-volume drift and evaporation because you plot the <b>area ratio</b> instead of raw area.`,
};

export function mount(el) {
  const baseSim = simulate({ ...DEFAULTS, mode: 'isocratic', pctB: 40, lambda: 273, runTime: 10 });
  const caff = baseSim.peaks.find((q) => q.compound.id === 'caff');
  // Scale factor so 100 µg/mL gives realistic mAU·s area from chem.js
  const areaPerConc = caff.area / 100;

  let stdConcs = [...STD_DEFAULTS];
  let injected = [true, true, true, true, true];
  let pipetteErrPct = 0; // applied to Standard 5 (index 4)
  let unknownTrueConc = 78; // µg/mL
  let intStart = caff.tR - 3.2 * caff.sigma;
  let intEnd = caff.tR + 3.2 * caff.sigma;
  let activeTopic = 'beer';
  let dragging = null; // 'start' | 'end' | null

  el.innerHTML = `
    <h1>From peak to number</h1>
    <p class="question">Why does peak area track concentration, and why do we run standards?</p>
    <p class="lead">Prepare 5 caffeine standards, inject an unknown, and watch how the calibration line turns peak area into concentration. Drag the orange integration handles on the unknown peak or introduce a 2% pipetting error to see how easily a result shifts.</p>

    <div class="grid lab">
      <div class="panel controls">
        <fieldset>
          <legend>5 Calibration Standards (µg/mL)</legend>
          ${stdConcs.map((c, i) => `
            <div style="margin-top:8px">
              <label for="std_${i}">
                <input type="checkbox" data-inj="${i}" checked style="margin-right:5px">
                Std ${i + 1} <span class="val" id="stdv_${i}">${c} µg/mL</span>
              </label>
              <input id="std_${i}" type="range" data-std="${i}" min="5" max="250" step="5" value="${c}">
            </div>`).join('')}
          <div class="btn-row">
            <button class="btn" id="resetStds" style="flex:1">Reset standards</button>
          </div>
        </fieldset>

        <fieldset>
          <legend>Pipetting Error Simulator</legend>
          <label for="pipErr">Std 5 pipetting error <span class="val" id="pipErrV">0%</span></label>
          <input id="pipErr" type="range" min="-10" max="10" step="1" value="0">
          <div class="btn-row">
            <button class="btn" id="err2">+2% error</button>
            <button class="btn" id="err0">0% (exact)</button>
          </div>
        </fieldset>

        <fieldset>
          <legend>Unknown Sample</legend>
          <div class="btn-row" style="margin-top:4px">
            <button class="btn primary" id="newUnk" style="flex:1">Inject new unknown</button>
            <button class="btn" id="resetInt">Reset baseline</button>
          </div>
          <p class="hint" style="margin:8px 0 0">Drag the left/right orange markers on the Unknown peak below to move the integration baseline.</p>
        </fieldset>
      </div>

      <div>
        <div class="grid two">
          <div class="panel">
            <h2>Calibration curve (Area vs Conc.)</h2>
            <canvas class="plot" id="calPlot" style="height:270px"></canvas>
            <div class="stats" id="calStats"></div>
          </div>
          <div class="panel">
            <h2>Unknown peak (drag baseline handles)</h2>
            <canvas class="plot" id="peakPlot" style="height:270px;cursor:ew-resize"></canvas>
            <div class="stats" id="unkStats"></div>
          </div>
        </div>

        <div class="panel" style="margin-top:16px">
          <div class="preset-bar" id="whyTabs" style="margin-bottom:8px">
            <span class="preset-label">Why it works</span>
            <button class="chip on" data-t="beer">Beer–Lambert</button>
            <button class="chip" data-t="area">Area vs height</button>
            <button class="chip" data-t="bracket">Bracketing standards</button>
            <button class="chip" data-t="istd">Internal vs external std</button>
          </div>
          <div class="why" id="whyBox" style="margin-top:0">${WHY_TOPICS.beer}</div>
          <details class="math">
            <summary>Show the math: linear regression &amp; integration</summary>
            <p><b>Peak area</b> integrates UV absorbance above the baseline: <span class="eq">Area = ∫ (A(t) − A<sub>base</sub>(t)) dt</span> (in mAU·s).</p>
            <p><b>Calibration line:</b> <span class="eq">Area = m · C + b</span> fitted by ordinary least squares, where <span class="eq">m</span> is detector sensitivity (slope) and <span class="eq">b</span> is the y-intercept. An ideal Beer–Lambert curve has <span class="eq">R² ≥ 0.999</span>.</p>
            <p><b>Unknown concentration:</b> <span class="eq">C<sub>unknown</sub> = (Area<sub>unknown</sub> − b) / m</span>.</p>
          </details>
        </div>
      </div>
    </div>`;

  const calCanvas = el.querySelector('#calPlot');
  const peakCanvas = el.querySelector('#peakPlot');
  const pipErrEl = el.querySelector('#pipErr');

  function peakAt(t, conc) {
    const scale = conc / 100;
    const z = (t - caff.tR) / caff.sigma;
    return Math.abs(z) < 8 ? caff.height * scale * Math.exp(-0.5 * z * z) : 0;
  }

  function integrateUnknown() {
    const t0 = Math.min(intStart, intEnd);
    const t1 = Math.max(intStart, intEnd);
    const steps = 160;
    const dt = (t1 - t0) / steps;
    if (dt <= 0) return 0;
    const y0 = peakAt(t0, unknownTrueConc);
    const y1 = peakAt(t1, unknownTrueConc);
    let areaMin = 0;
    for (let i = 0; i < steps; i++) {
      const ta = t0 + i * dt, tb = ta + dt;
      const baseA = y0 + (y1 - y0) * (i / steps);
      const baseB = y0 + (y1 - y0) * ((i + 1) / steps);
      const ha = Math.max(0, peakAt(ta, unknownTrueConc) - baseA);
      const hb = Math.max(0, peakAt(tb, unknownTrueConc) - baseB);
      areaMin += 0.5 * (ha + hb) * dt;
    }
    return areaMin * 60;
  }

  function getStandardPoints() {
    const pts = [];
    for (let i = 0; i < stdConcs.length; i++) {
      if (!injected[i]) continue;
      const nominal = stdConcs[i];
      const actual = i === 4 ? nominal * (1 + pipetteErrPct / 100) : nominal;
      pts.push({ idx: i, nominal, area: actual * areaPerConc });
    }
    return pts;
  }

  function fitLine(pts) {
    if (pts.length < 2) return { m: areaPerConc, b: 0, r2: 1 };
    const n = pts.length;
    const mx = pts.reduce((s, p) => s + p.nominal, 0) / n;
    const my = pts.reduce((s, p) => s + p.area, 0) / n;
    let num = 0, den = 0;
    for (const p of pts) { num += (p.nominal - mx) * (p.area - my); den += (p.nominal - mx) ** 2; }
    const m = den > 0 ? num / den : areaPerConc;
    const b = my - m * mx;
    let ssRes = 0, ssTot = 0;
    for (const p of pts) {
      ssRes += (p.area - (m * p.nominal + b)) ** 2;
      ssTot += (p.area - my) ** 2;
    }
    const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 1;
    return { m, b, r2 };
  }

  function peakWindow() {
    return { tMin: caff.tR - 5.2 * caff.sigma, tMax: caff.tR + 5.2 * caff.sigma };
  }

  function drawAll() {
    const pts = getStandardPoints();
    const fit = fitLine(pts);
    const unkArea = integrateUnknown();
    const unkCalc = fit.m > 0 ? (unkArea - fit.b) / fit.m : 0;
    const errPct = ((unkCalc - unknownTrueConc) / unknownTrueConc) * 100;

    // 1. Calibration plot
    {
      const { ctx, w, h } = setupCanvas(calCanvas);
      const left = 54, right = w - 16, top = 14, bottom = h - 32;
      const pw = right - left, ph = bottom - top;
      const maxX = Math.max(220, ...stdConcs, unkCalc) * 1.1;
      const maxY = Math.max(250 * areaPerConc, ...pts.map((p) => p.area), unkArea) * 1.12;
      const X = (c) => left + (c / maxX) * pw;
      const Y = (a) => bottom - (a / maxY) * ph;

      ctx.clearRect(0, 0, w, h);
      ctx.font = '11px system-ui'; ctx.strokeStyle = '#e2e8f0'; ctx.fillStyle = '#64748b'; ctx.lineWidth = 1;
      for (let c = 0; c <= maxX; c += 50) {
        ctx.beginPath(); ctx.moveTo(X(c), top); ctx.lineTo(X(c), bottom); ctx.stroke();
        ctx.textAlign = 'center'; ctx.fillText(String(c), X(c), bottom + 14);
      }
      ctx.fillText('Concentration (µg/mL)', left + pw / 2, h - 2);
      const yStep = Math.max(100, Math.round(maxY / 4 / 100) * 100);
      for (let a = 0; a <= maxY; a += yStep) {
        ctx.beginPath(); ctx.moveTo(left, Y(a)); ctx.lineTo(right, Y(a)); ctx.stroke();
        ctx.textAlign = 'right'; ctx.fillText(String(Math.round(a)), left - 6, Y(a) + 4);
      }
      ctx.save(); ctx.translate(12, top + ph / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('Peak area (mAU·s)', 0, 0); ctx.restore();

      ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(X(0), Y(fit.b)); ctx.lineTo(X(maxX), Y(fit.m * maxX + fit.b)); ctx.stroke();

      for (const p of pts) {
        ctx.fillStyle = p.idx === 4 && pipetteErrPct !== 0 ? '#ea580c' : '#2563eb';
        ctx.beginPath(); ctx.arc(X(p.nominal), Y(p.area), 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
      }

      if (unkCalc >= 0 && unkCalc <= maxX) {
        ctx.strokeStyle = '#0d9488'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(left, Y(unkArea)); ctx.lineTo(X(unkCalc), Y(unkArea)); ctx.lineTo(X(unkCalc), bottom);
        ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#0d9488';
        ctx.beginPath(); ctx.arc(X(unkCalc), Y(unkArea), 6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#0f766e'; ctx.font = '600 11px system-ui'; ctx.textAlign = 'left';
        ctx.fillText(`Unknown: ${unkCalc.toFixed(1)} µg/mL`, Math.min(right - 125, X(unkCalc) + 8), Math.max(top + 14, Y(unkArea) - 8));
      }
    }

    // 2. Zoomed-in unknown peak with draggable baseline handles
    {
      const { ctx, w, h } = setupCanvas(peakCanvas);
      const left = 44, right = w - 16, top = 16, bottom = h - 30;
      const pw = right - left, ph = bottom - top;
      const { tMin, tMax } = peakWindow();
      const yMax = Math.max(40, peakAt(caff.tR, unknownTrueConc) * 1.18);
      const X = (t) => left + ((t - tMin) / (tMax - tMin)) * pw;
      const Y = (y) => bottom - (y / yMax) * ph;

      ctx.clearRect(0, 0, w, h);
      ctx.font = '11px system-ui'; ctx.strokeStyle = '#e2e8f0'; ctx.fillStyle = '#64748b'; ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const t = tMin + (i / 4) * (tMax - tMin);
        ctx.beginPath(); ctx.moveTo(X(t), top); ctx.lineTo(X(t), bottom); ctx.stroke();
        ctx.textAlign = 'center'; ctx.fillText(t.toFixed(2), X(t), bottom + 14);
      }
      ctx.fillText('Time (min)', left + pw / 2, h - 2);

      const t0 = Math.min(intStart, intEnd), t1 = Math.max(intStart, intEnd);
      const y0 = peakAt(t0, unknownTrueConc), y1 = peakAt(t1, unknownTrueConc);
      const grad = ctx.createLinearGradient(0, top, 0, bottom);
      grad.addColorStop(0, 'rgba(13, 148, 136, 0.45)');
      grad.addColorStop(1, 'rgba(13, 148, 136, 0.08)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(X(t0), Y(y0));
      for (let i = 0; i <= 100; i++) {
        const t = t0 + (i / 100) * (t1 - t0);
        ctx.lineTo(X(t), Y(peakAt(t, unknownTrueConc)));
      }
      ctx.lineTo(X(t1), Y(y1));
      ctx.closePath(); ctx.fill();

      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const t = tMin + (i / 180) * (tMax - tMin);
        const xx = X(t), yy = Y(peakAt(t, unknownTrueConc));
        i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
      }
      ctx.stroke();

      ctx.strokeStyle = '#ea580c'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(X(t0), Y(y0)); ctx.lineTo(X(t1), Y(y1)); ctx.stroke();
      ctx.setLineDash([]);

      for (const [tt, yy, lbl] of [[intStart, peakAt(intStart, unknownTrueConc), 'Start'], [intEnd, peakAt(intEnd, unknownTrueConc), 'End']]) {
        const hx = X(tt), hy = Y(yy);
        ctx.strokeStyle = '#ea580c'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(hx, top); ctx.lineTo(hx, bottom); ctx.stroke();
        ctx.fillStyle = '#ea580c'; ctx.beginPath(); ctx.arc(hx, hy, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#c2410c'; ctx.font = '600 10.5px system-ui'; ctx.textAlign = 'center';
        ctx.fillText(lbl, hx, top + 10);
      }
    }

    el.querySelector('#calStats').innerHTML = `
      <div class="stat ${fit.r2 >= 0.999 ? 'ok' : 'bad'}"><div class="k">Linearity R²</div><div class="v">${fit.r2.toFixed(5)}</div></div>
      <div class="stat"><div class="k">Slope (m)</div><div class="v">${fit.m.toFixed(2)}</div></div>
      <div class="stat"><div class="k">Intercept (b)</div><div class="v">${fit.b.toFixed(1)}</div></div>`;

    const absErr = Math.abs(errPct);
    el.querySelector('#unkStats').innerHTML = `
      <div class="stat"><div class="k">Integrated area</div><div class="v">${Math.round(unkArea)} mAU·s</div></div>
      <div class="stat ${absErr <= 2 ? 'ok' : 'bad'}"><div class="k">Measured conc.</div><div class="v">${unkCalc.toFixed(1)} µg/mL</div></div>
      <div class="stat"><div class="k">True conc. (bias)</div><div class="v">${unknownTrueConc} (${errPct >= 0 ? '+' : ''}${errPct.toFixed(1)}%)</div></div>`;
  }

  function tFromEvent(e) {
    const r = peakCanvas.getBoundingClientRect();
    const left = 44, right = r.width - 16;
    const { tMin, tMax } = peakWindow();
    const frac = Math.min(1, Math.max(0, (e.clientX - r.left - left) / (right - left)));
    return tMin + frac * (tMax - tMin);
  }
  peakCanvas.addEventListener('pointerdown', (e) => {
    const t = tFromEvent(e);
    dragging = Math.abs(t - intStart) <= Math.abs(t - intEnd) ? 'start' : 'end';
    peakCanvas.setPointerCapture(e.pointerId);
    if (dragging === 'start') intStart = t; else intEnd = t;
    drawAll();
  });
  peakCanvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const t = tFromEvent(e);
    if (dragging === 'start') intStart = t; else intEnd = t;
    drawAll();
  });
  peakCanvas.addEventListener('pointerup', () => { dragging = null; });

  el.addEventListener('input', (e) => {
    if (e.target.dataset.std != null) {
      const i = Number(e.target.dataset.std);
      stdConcs[i] = Number(e.target.value);
      el.querySelector(`#stdv_${i}`).textContent = `${stdConcs[i]} µg/mL`;
      syncAllRanges(el);
      drawAll();
    } else if (e.target.id === 'pipErr') {
      pipetteErrPct = Number(e.target.value);
      el.querySelector('#pipErrV').textContent = `${pipetteErrPct >= 0 ? '+' : ''}${pipetteErrPct}%`;
      syncAllRanges(el);
      drawAll();
    }
  });
  el.addEventListener('change', (e) => {
    if (e.target.dataset.inj != null) {
      injected[Number(e.target.dataset.inj)] = e.target.checked;
      drawAll();
    }
  });

  el.querySelector('#err2').addEventListener('click', () => {
    pipetteErrPct = 2; pipErrEl.value = 2; el.querySelector('#pipErrV').textContent = '+2%';
    syncAllRanges(el); drawAll();
  });
  el.querySelector('#err0').addEventListener('click', () => {
    pipetteErrPct = 0; pipErrEl.value = 0; el.querySelector('#pipErrV').textContent = '0%';
    syncAllRanges(el); drawAll();
  });
  el.querySelector('#resetStds').addEventListener('click', () => {
    stdConcs = [...STD_DEFAULTS];
    injected = [true, true, true, true, true];
    stdConcs.forEach((c, i) => {
      el.querySelector(`#std_${i}`).value = c;
      el.querySelector(`#stdv_${i}`).textContent = `${c} µg/mL`;
      el.querySelector(`[data-inj="${i}"]`).checked = true;
    });
    syncAllRanges(el); drawAll();
  });
  el.querySelector('#newUnk').addEventListener('click', () => {
    unknownTrueConc = Math.round(25 + Math.random() * 145);
    intStart = caff.tR - 3.2 * caff.sigma;
    intEnd = caff.tR + 3.2 * caff.sigma;
    drawAll();
  });
  el.querySelector('#resetInt').addEventListener('click', () => {
    intStart = caff.tR - 3.2 * caff.sigma;
    intEnd = caff.tR + 3.2 * caff.sigma;
    drawAll();
  });

  el.querySelector('#whyTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-t]'); if (!b) return;
    activeTopic = b.dataset.t;
    for (const x of el.querySelectorAll('#whyTabs button')) x.classList.toggle('on', x === b);
    el.querySelector('#whyBox').innerHTML = WHY_TOPICS[activeTopic];
  });

  const onResize = () => drawAll();
  window.addEventListener('resize', onResize);
  syncAllRanges(el);
  drawAll();
  return () => window.removeEventListener('resize', onResize);
}
