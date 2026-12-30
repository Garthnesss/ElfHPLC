import { DEFAULTS, simulate } from '../chem.js';
import { setupCanvas, haloText } from '../plot.js';
import { syncAllRanges, followControl } from '../ui.js';

const STD_DEFAULTS = [10, 25, 50, 100, 200]; // µg/mL
const WHY_TOPICS = {
  beer: `<b>Beer–Lambert law:</b> absorbance is proportional to concentration (A = ε · b · c). As a peak flows through the UV cell, adding up absorbance over time gives the <b>peak area</b>, which scales linearly with concentration. This only holds at a constant flow rate: at half the flow, a band spends twice as long in the cell and its area doubles.`,
  area: `<b>Why area beats height:</b> when a column ages or a fitting leaves a small gap, the peak spreads: its <i>height</i> drops while its width grows. Its <i>area</i> stays the same, because the same number of molecules still crossed the detector.`,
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
  const WINDOW = 4.2; // peak widths (σ) each side; wide enough to catch 99.99% of the peak
  let intStart = caff.tR - WINDOW * caff.sigma;
  let intEnd = caff.tR + WINDOW * caff.sigma;
  let activeTopic = 'beer';
  let dragging = null; // 'start' | 'end' | null

  el.innerHTML = `
    <h1>From peak to number</h1>
    <p class="question">Why does peak area track concentration, and why do we run standards?</p>
    <p class="lead">Prepare 5 caffeine standards, inject an unknown, and watch how the calibration line turns peak area into concentration. Drag the orange integration handles on the unknown peak or introduce a 2% pipetting error to see how easily a result shifts.</p>

    <div class="grid lab live">
      <div class="panel controls">
        <fieldset>
          <legend>5 Calibration Standards (µg/mL)</legend>
          ${stdConcs.map((c, i) => `
            <div class="ctl-row" style="margin-top:8px">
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
          <div class="ctl-row"><label for="pipErr">Std 5 pipetting error <span class="val" id="pipErrV">0%</span></label>
          <input id="pipErr" type="range" min="-10" max="10" step="1" value="0"></div>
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
          <div class="ctl-row"><label for="mkStart">Start marker <span class="val" id="mkStartV"></span></label>
          <input id="mkStart" type="range" step="0.005"></div>
          <div class="ctl-row"><label for="mkEnd">End marker <span class="val" id="mkEndV"></span></label>
          <input id="mkEnd" type="range" step="0.005"></div>
          <p class="hint" style="margin:8px 0 0">Where the integration starts and stops. You can also drag the orange markers on the “Unknown peak” plot.</p>
        </fieldset>
      </div>

      <div class="live-main">
        <div class="grid two live-first">
          <div class="panel">
            <h2>Calibration curve (Area vs Conc.)</h2>
            <canvas class="plot" id="calPlot" role="img" aria-label="Calibration line: peak area against concentration" style="height:270px"></canvas>
            <div class="stats" id="calStats"></div>
          </div>
          <div class="panel">
            <h2>Unknown peak (drag baseline handles)</h2>
            <canvas class="plot" id="peakPlot" role="img" aria-label="The unknown’s peak with start and end markers. The two marker sliders move them." style="height:270px;touch-action:pan-y"></canvas>
            <div class="stats" id="unkStats"></div>
          </div>
        </div>

        <div class="panel live-rest" style="margin-top:16px">
          <div class="why" id="calNow" style="margin:0 0 14px" aria-live="polite"></div>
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
      // The vial really holds this much; the learner plots it at the nominal value.
      const actual = i === 4 ? nominal * (1 + pipetteErrPct / 100) : nominal;
      pts.push({ idx: i, nominal, area: actual * areaPerConc });
    }
    return pts;
  }

  function fitLine(pts) {
    if (new Set(pts.map((q) => q.nominal)).size < 2) return null; // one point fits any line
    const n = pts.length;
    const mx = pts.reduce((s, p) => s + p.nominal, 0) / n;
    const my = pts.reduce((s, p) => s + p.area, 0) / n;
    let num = 0, den = 0;
    for (const p of pts) { num += (p.nominal - mx) * (p.area - my); den += (p.nominal - mx) ** 2; }
    const m = num / den;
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

  // The two marker sliders do the same as dragging on the plot, for keyboards and small screens.
  function syncMarkers() {
    const { tMin, tMax } = peakWindow();
    for (const [id, t] of [['mkStart', intStart], ['mkEnd', intEnd]]) {
      const r = el.querySelector(`#${id}`);
      r.min = tMin.toFixed(3); r.max = tMax.toFixed(3); r.value = t;
      el.querySelector(`#${id}V`).textContent = `${t.toFixed(2)} min`;
    }
    syncAllRanges(el);
  }

  function drawAll() {
    syncMarkers();
    const pts = getStandardPoints();
    const fit = fitLine(pts);
    const unkArea = integrateUnknown();
    const unkCalc = fit && fit.m > 0 ? (unkArea - fit.b) / fit.m : null;
    const errPct = unkCalc == null ? null : ((unkCalc - unknownTrueConc) / unknownTrueConc) * 100;

    // 1. Calibration plot
    {
      const { ctx, w, h } = setupCanvas(calCanvas);
      const left = 54, right = w - 16, top = 14, bottom = h - 32;
      const pw = right - left, ph = bottom - top;
      const maxX = Math.max(220, ...stdConcs, unkCalc ?? 0) * 1.1;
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

      if (fit) {
        ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(X(0), Y(fit.b)); ctx.lineTo(X(maxX), Y(fit.m * maxX + fit.b)); ctx.stroke();
      } else {
        // Without a line, the unknown is only an area.
        ctx.strokeStyle = '#0d9488'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(left, Y(unkArea)); ctx.lineTo(right, Y(unkArea)); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#0f766e'; ctx.font = '600 11px system-ui'; ctx.textAlign = 'center';
        haloText(ctx, `Unknown: area ${Math.round(unkArea)}, but how much is that?`, left + pw / 2, Y(unkArea) - 8);
      }

      for (const p of pts) {
        ctx.fillStyle = p.idx === 4 && pipetteErrPct !== 0 ? '#ea580c' : '#2563eb';
        ctx.beginPath(); ctx.arc(X(p.nominal), Y(p.area), 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
      }

      if (unkCalc != null && unkCalc >= 0 && unkCalc <= maxX) {
        ctx.strokeStyle = '#0d9488'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(left, Y(unkArea)); ctx.lineTo(X(unkCalc), Y(unkArea)); ctx.lineTo(X(unkCalc), bottom);
        ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#0d9488';
        ctx.beginPath(); ctx.arc(X(unkCalc), Y(unkArea), 6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#0f766e'; ctx.font = '600 11px system-ui'; ctx.textAlign = 'left';
        haloText(ctx, `Unknown: ${unkCalc.toFixed(1)} µg/mL`, Math.min(right - 125, X(unkCalc) + 12), Math.min(bottom - 8, Y(unkArea) + 18));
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
        ctx.fillStyle = '#c2410c'; ctx.font = '600 10.5px system-ui'; ctx.textAlign = lbl === 'Start' ? 'right' : 'left';
        haloText(ctx, lbl, hx + (lbl === 'Start' ? -5 : 5), top + 10);
      }
    }

    const exactLine = fit && pts.length === 2; // two points always give R² = 1
    el.querySelector('#calStats').innerHTML = `
      <div class="stat ${!fit ? 'bad' : exactLine ? '' : fit.r2 >= 0.999 ? 'ok' : 'bad'}"><div class="k">Linearity R²${exactLine ? ' (2 points: always 1)' : ''}</div><div class="v">${fit ? fit.r2.toFixed(5) : '—'}</div></div>
      <div class="stat"><div class="k">Slope (m)</div><div class="v">${fit ? fit.m.toFixed(2) : '—'}</div></div>
      <div class="stat"><div class="k">Intercept (b)</div><div class="v">${fit ? fit.b.toFixed(1) : '—'}</div></div>`;

    const shownErr = errPct == null ? null : Math.abs(errPct) < 0.05 ? '0.0' : `${errPct > 0 ? '+' : ''}${errPct.toFixed(1)}`;
    el.querySelector('#unkStats').innerHTML = `
      <div class="stat"><div class="k">Integrated area</div><div class="v">${Math.round(unkArea)} mAU·s</div></div>
      <div class="stat ${errPct != null && Math.abs(errPct) <= 2 ? 'ok' : 'bad'}"><div class="k">Measured conc.</div><div class="v">${unkCalc == null ? 'Unknown' : `${unkCalc.toFixed(1)} µg/mL`}</div></div>
      <div class="stat"><div class="k">True conc. (error)</div><div class="v">${unknownTrueConc}${shownErr == null ? '' : ` (${shownErr}%)`}</div></div>`;
    el.querySelector('#calNow').innerHTML = explainNow({ pts, fit, unkCalc, shownErr });
  }

  // The yellow box describes the biggest problem in the current setup.
  function explainNow({ pts, fit, unkCalc, shownErr }) {
    if (!fit) {
      return `<b>Why standards:</b> the detector gives an area, not an amount. With ${pts.length ? 'only one concentration' : 'no standards'}, there is no line to turn that area into µg/mL. Tick at least two standards at different concentrations.`;
    }
    const lo = Math.min(...pts.map((q) => q.nominal)), hi = Math.max(...pts.map((q) => q.nominal));
    const t0 = Math.min(intStart, intEnd), t1 = Math.max(intStart, intEnd);
    const cut = t0 > caff.tR - 2.8 * caff.sigma || t1 < caff.tR + 2.8 * caff.sigma;
    if (cut) return `<b>Why the baseline matters:</b> your markers cut off part of the peak, so its area is too small and the result is off by ${shownErr}%. The standards were integrated in full. Integrate samples and standards the same way.`;
    if (unkCalc == null) return `<b>Why standards must be right:</b> the error in Std 5 is so large that the line slopes downward, as if more caffeine gave less signal. No amount can be read from it.`;
    if (unkCalc < lo || unkCalc > hi) return `<b>Why bracketing matters:</b> the unknown (${unkCalc.toFixed(1)} µg/mL) lies outside your standards (${lo}–${hi} µg/mL). The line has not been tested there, so you are guessing that it stays straight.`;
    if (pipetteErrPct !== 0 && injected[4]) return `<b>Why pipetting matters:</b> Std 5 really holds ${pipetteErrPct > 0 ? 'more' : 'less'} than its label says, by ${Math.abs(pipetteErrPct)}%. It sits at the end of the line, so it tilts the whole line, and the unknown comes out ${shownErr}% off. ${fit.r2 >= 0.999 ? `R² still looks fine (${fit.r2.toFixed(5)}), so a good R² does not prove the standards were right.` : 'R² drops as well, which is your warning.'}`;
    if (pts.length === 2) return `<b>Why more than two:</b> any two points make a perfect line, so R² = 1 tells you nothing here. A third standard is what shows whether the response is really straight.`;
    return `<b>Why it works:</b> area grows in step with concentration, so ${pts.length} known samples draw a straight line, and the unknown’s area reads off it as ${unkCalc.toFixed(1)} µg/mL. Try removing standards, adding a pipetting error, or dragging an orange marker into the peak.`;
  }

  function tFromEvent(e) {
    const r = peakCanvas.getBoundingClientRect();
    const left = 44, right = r.width - 16;
    const { tMin, tMax } = peakWindow();
    const frac = Math.min(1, Math.max(0, (e.clientX - r.left - left) / (right - left)));
    return tMin + frac * (tMax - tMin);
  }
  // Only a press on a marker grabs it, so scrolling past the plot on a phone changes nothing.
  const GRAB = 24; // px
  let grabOffset = 0;
  function markerNear(e) {
    const { tMin, tMax } = peakWindow();
    const perPx = (tMax - tMin) / (peakCanvas.getBoundingClientRect().width - 60);
    const t = tFromEvent(e), ds = Math.abs(t - intStart), de = Math.abs(t - intEnd);
    return Math.min(ds, de) > GRAB * perPx ? null : ds <= de ? 'start' : 'end';
  }
  let before = null;
  peakCanvas.addEventListener('pointerdown', (e) => {
    dragging = markerNear(e);
    if (!dragging) return;
    before = [intStart, intEnd];
    grabOffset = (dragging === 'start' ? intStart : intEnd) - tFromEvent(e);
    peakCanvas.setPointerCapture(e.pointerId);
  });
  peakCanvas.addEventListener('pointermove', (e) => {
    if (!dragging) { peakCanvas.style.cursor = markerNear(e) ? 'ew-resize' : 'default'; return; }
    const { tMin, tMax } = peakWindow();
    const t = Math.min(tMax, Math.max(tMin, tFromEvent(e) + grabOffset));
    if (dragging === 'start') intStart = t; else intEnd = t;
    drawAll();
  });
  peakCanvas.addEventListener('pointerup', () => { dragging = null; });
  peakCanvas.addEventListener('pointercancel', () => { // the browser took over to scroll
    if (dragging) { [intStart, intEnd] = before; dragging = null; drawAll(); }
  });

  el.addEventListener('input', (e) => {
    if (e.target.dataset.std != null) {
      const i = Number(e.target.dataset.std);
      stdConcs[i] = Number(e.target.value);
      el.querySelector(`#stdv_${i}`).textContent = `${stdConcs[i]} µg/mL`;
      syncAllRanges(el);
      drawAll();
    } else if (e.target.id === 'mkStart' || e.target.id === 'mkEnd') {
      if (e.target.id === 'mkStart') intStart = Number(e.target.value); else intEnd = Number(e.target.value);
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
    pipetteErrPct = 0; pipErrEl.value = 0; el.querySelector('#pipErrV').textContent = '0%';
    syncAllRanges(el); drawAll();
  });
  el.querySelector('#newUnk').addEventListener('click', () => {
    unknownTrueConc = Math.round(25 + Math.random() * 145);
    intStart = caff.tR - WINDOW * caff.sigma;
    intEnd = caff.tR + WINDOW * caff.sigma;
    drawAll();
  });
  el.querySelector('#resetInt').addEventListener('click', () => {
    intStart = caff.tR - WINDOW * caff.sigma;
    intEnd = caff.tR + WINDOW * caff.sigma;
    drawAll();
  });

  el.querySelector('#whyTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-t]'); if (!b) return;
    activeTopic = b.dataset.t;
    for (const x of el.querySelectorAll('#whyTabs button')) x.classList.toggle('on', x === b);
    el.querySelector('#whyBox').innerHTML = WHY_TOPICS[activeTopic];
  });

  const why = followControl(el.querySelector('#calNow'), el.querySelector('.controls'));
  const onResize = () => drawAll();
  window.addEventListener('resize', onResize);
  syncAllRanges(el);
  drawAll();
  return () => { why.stop(); window.removeEventListener('resize', onResize); };
}
