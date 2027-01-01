import { DEFAULTS, simulate, signalAt, pressureAt } from '../chem.js';
import { setupCanvas, drawPeakLabels } from '../plot.js';
import { syncRangeFill } from '../ui.js';

const HABITS = [
  {
    id: 'solvent',
    tab: 'Match sample solvent',
    goodTitle: 'Did it: 50 µL dissolved in mobile phase (35% ACN)',
    badTitle: 'Skipped it: 50 µL dissolved in 100% organic (ACN)',
    why: '<b>Why match the sample solvent?</b> In a 35% ACN run, injecting a sample dissolved in 100% ACN creates a tiny slug of ultra-strong solvent at the head of the column. Weakly retained early peaks (like acetaminophen) get blasted forward in the middle of that slug, splitting or fronting before the solvent mixes. The bigger the injection, the worse it gets. Late-eluting peaks still refocus onto the C18.',
    math: 'If the injection plug volume V<sub>inj</sub> is strong enough that k<sub>sample</sub> ≪ k<sub>mobile</sub>, the front of the band outruns the tail by Δt ≈ V<sub>inj</sub> / F before dilution.',
    base: { ...DEFAULTS, mode: 'isocratic', pctB: 35, runTime: 20, injVol: 50 },
    badFault: { fronting: 1.6, earlyOnly: true, split: { offset: -0.13, ratio: 0.48, earlyOnly: true } },
  },
  {
    id: 'degas',
    tab: 'Degas mobile phase',
    goodTitle: 'Did it: degassed mobile phase + active degasser',
    badTitle: 'Skipped it: dissolved air bubbles in pump & flow cell',
    why: '<b>Why degas?</b> Water and acetonitrile hold dissolved air. The mixture cannot hold as much air as the two separate liquids did, so blending them pushes gas out of solution. Inside the pump head, compressible bubbles cause rhythmic pressure ripples; downstream in the low-pressure UV flow cell, tiny bubbles scatter light and fire razor-thin spikes across your baseline.',
    math: 'Henry’s law: gas solubility drops when pressure falls from ~100 bar in the column down to ~1 bar in the detector flow cell, nucleating microbubbles.',
    base: { ...DEFAULTS, runTime: 16 },
    badFault: {
      pressureRipple: { amp: 28, period: 0.2 },
      spikes: [
        { t: 2.4, height: 170, width: 0.025 },
        { t: 6.8, height: 140, width: 0.02 },
        { t: 10.9, height: 210, width: 0.028 },
        { t: 14.1, height: 120, width: 0.02 },
      ],
    },
    showBubbles: true,
    showPressure: true,
  },
  {
    id: 'filter',
    tab: 'Filter samples & buffer',
    goodTitle: 'Did it: 0.22 µm filtered (steady pressure)',
    badTitle: 'Skipped it: unfiltered (frit plugging over 50 runs)',
    why: '<b>Why filter?</b> HPLC inlet frits have pores around 0.5–2 µm, and 1.8 µm UHPLC frits are even tighter (0.2 µm). Unfiltered dust, precipitated salts, or bacteria in old buffer gradually plug those pores. One injection looks harmless, but over 50 runs backpressure creeps up until it reaches the pump’s 400 bar limit. Then the pump shuts down and the rest of the sequence is lost.',
    math: 'If half the frit’s pores are blocked, the same flow must squeeze through the other half, so the frit’s pressure drop doubles. If the pores narrow instead, it is far worse: resistance goes as 1 / r<sub>pore</sub>⁴, so pores at half their radius need 16 times the pressure.',
    base: { ...DEFAULTS, dp: 2.7, runTime: 14 },
    showCreep: true,
  },
  {
    id: 'equil',
    tab: 'Equilibrate gradient',
    goodTitle: 'Did it: flushed 10 column volumes at 20% B',
    badTitle: 'Skipped it: injected before column returned to 20% B',
    why: '<b>Why equilibrate before a gradient?</b> At the end of the previous run, the column was full of 90% ACN. If you inject the next sample before flushing 5–10 column volumes of starting 20% ACN through the column, the early peaks meet leftover strong solvent and come out much sooner. The late peaks hardly notice: they were going to wait for the strong part of the gradient anyway. So the first injection of a sequence does not match the rest.',
    math: 'Equilibration volume V<sub>eq</sub> ≈ 5–10 × V<sub>m</sub> + V<sub>dwell</sub>. For a 150×4.6 mm column (V<sub>m</sub> ≈ 1.6 mL), that is 8–16 mL plus the ~1 mL dwell volume: about 9–17 minutes at 1.0 mL/min.',
    base: { ...DEFAULTS, runTime: 16 },
    badParams: { ...DEFAULTS, leftoverB: 16, runTime: 16 },
  },
  {
    id: 'flush-buffer',
    tab: 'Flush buffers first',
    goodTitle: 'Did it: water flush before high organic / storage',
    badTitle: 'Skipped it: phosphate buffer hit 90% ACN (salt precipitated)',
    why: '<b>Why flush buffers before high organic or storage?</b> Inorganic buffers like phosphate dissolve easily in water, but crash out as solid crystals when they meet high % acetonitrile. Crystals plug the column inlet frit, spike backpressure, and scratch pump and rotor seals. Flushing 5–10 column volumes of salt-free water before high-organic washes or storage prevents salt precipitation completely.',
    math: 'Buffer solubility drops steeply above ~60–70% ACN. Always bridge buffered mobile phases and high-organic storage solvents with a salt-free water flush (and never store a column in buffer).',
    base: { ...DEFAULTS, runTime: 16 },
    badFault: { pressureSalt: { startPhi: 0.58, maxAdd: 330 } },
    showPressure: true,
  },
  {
    id: 'guard-ramp',
    tab: 'Guard & ramp flow',
    goodTitle: 'Did it: guard cartridge + gradual flow ramp',
    badTitle: 'Skipped it: no guard + pressure shock (inlet void)',
    why: '<b>Why use a guard column and ramp flow gently?</b> A cheap replaceable guard cartridge traps sample particulates and sticky matrix before they foul your analytical column’s inlet frit. Ramping flow up gradually over 1–2 minutes on startup also prevents sudden hydraulic pressure shocks from compressing the packed silica bed into an inlet void — once a void opens, every peak splits into a doublet.',
    math: 'A sudden flow jump sends a steep pressure step across the column inlet, compacting packing beads and creating two flow paths with slightly different velocities that split every eluting band.',
    base: { ...DEFAULTS, runTime: 16 },
    badFault: { split: { offset: 0.15, ratio: 0.55 }, pressureMult: 1.35 },
    showPressure: true,
  },
];

// Unfiltered samples: pressure multiplier after n injections, and the injection where the pump gives up.
const PUMP_LIMIT = 400;
const creepMult = (n) => 1 + ((n - 1) / 49) * 1.45;
function tripInjection(baseP) {
  for (let n = 1; n <= 50; n++) if (baseP * creepMult(n) > PUMP_LIMIT) return n;
  return Infinity;
}

export function mount(el) {
  let activeId = 'solvent';
  let injCount = 10;
  let playing = false;
  let raf = 0;
  let lastT = performance.now();

  // Bubble animation state for degassing habit
  const bubbles = Array.from({ length: 14 }, () => ({
    x: 0.2 + Math.random() * 0.6,
    y: Math.random(),
    r: 2 + Math.random() * 3.5,
    spd: 0.18 + Math.random() * 0.25,
  }));

  el.innerHTML = `
    <h1>The why behind bench habits</h1>
    <p class="question">Why filter, degas, match solvents, equilibrate, flush buffers, and use a guard column?</p>
    <p class="lead">Lab habits feel like extra chores until you see what happens inside the column and detector when you skip them. Pick a habit below to compare <b>Did it</b> vs <b>Skipped it</b> side by side.</p>

    <div class="preset-bar" id="habitTabs" role="group" aria-label="Bench habits">
      <span class="preset-label">Bench habit</span>
      ${HABITS.map((h) => `<button type="button" class="chip ${h.id === activeId ? 'on' : ''}" data-h="${h.id}" aria-pressed="${h.id === activeId}">${h.tab}</button>`).join('')}
    </div>

    <div id="habitHost"></div>`;

  const host = el.querySelector('#habitHost');

  // After the pump trips there is no flow, so the detector records nothing.
  function creepParams(h, n, goodSim) {
    return { ...h.base, fault: { pressureMult: creepMult(n), blankRun: n >= tripInjection(goodSim.pressure) } };
  }

  function renderHabit() {
    const h = HABITS.find((x) => x.id === activeId);
    const goodSim = simulate(h.base);
    let badParams = h.badParams ? { ...h.badParams } : { ...h.base, fault: h.badFault || {} };
    if (h.showCreep) {
      badParams = creepParams(h, injCount, goodSim);
    }
    const badSim = simulate(badParams);

    host.innerHTML = `
      <div class="grid two">
        <div class="panel">
          <div class="ts-head"><h3 style="color:var(--good)">✓ ${h.goodTitle}</h3></div>
          <canvas class="plot" id="goodPlot" role="img" aria-label="Chromatogram when the step was done" style="height:240px"></canvas>
          ${h.showPressure ? `<canvas class="plot" id="goodPress" style="height:88px;margin-top:4px"></canvas>` : ''}
        </div>
        <div class="panel">
          <div class="ts-head"><h3 style="color:var(--warn)">✗ ${h.badTitle}</h3></div>
          <canvas class="plot" id="badPlot" role="img" aria-label="Chromatogram when the step was skipped" style="height:240px"></canvas>
          ${h.showPressure ? `<canvas class="plot" id="badPress" style="height:88px;margin-top:4px"></canvas>` : ''}
        </div>
      </div>

      ${h.showBubbles ? `
        <div class="panel" style="margin-top:16px">
          <h3>Live cutaway: what happens in the UV flow cell without degassing</h3>
          <canvas class="plot plot-dark" id="bubbleCanvas" role="img" aria-label="Animation of bubbles in the flow cell" style="height:150px"></canvas>
        </div>` : ''}

      ${h.showCreep ? `
        <div class="panel controls" style="margin-top:16px">
          <div class="ts-head">
            <label for="injSlider" style="margin:0">Injection number <span class="val" id="injVal">Injection #${injCount} of 50</span></label>
            <button class="btn primary" id="playCreep">${playing ? 'Pause' : 'Play 50 injections'}</button>
          </div>
          <input id="injSlider" type="range" min="1" max="50" step="1" value="${injCount}">
          <canvas class="plot" id="creepPlot" role="img" aria-label="Pressure rising over 50 injections" style="height:180px;margin-top:8px"></canvas>
        </div>` : ''}

      <div class="why">${h.why}</div>
      <details class="math">
        <summary>Show the physics</summary>
        <p>${h.math}</p>
      </details>`;

    drawChrom(host.querySelector('#goodPlot'), goodSim, null);
    drawChrom(host.querySelector('#badPlot'), badSim, goodSim);
    if (h.showPressure) {
      drawPress(host.querySelector('#goodPress'), goodSim);
      drawPress(host.querySelector('#badPress'), badSim);
    }
    if (h.showCreep) {
      const sEl = host.querySelector('#injSlider');
      syncRangeFill(sEl);
      drawCreep(host.querySelector('#creepPlot'), goodSim.pressure, injCount);
      sEl.addEventListener('input', () => {
        injCount = Number(sEl.value);
        host.querySelector('#injVal').textContent = `Injection #${injCount} of 50`;
        syncRangeFill(sEl);
        const bSim = simulate(creepParams(h, injCount, goodSim));
        drawChrom(host.querySelector('#badPlot'), bSim, goodSim);
        drawCreep(host.querySelector('#creepPlot'), goodSim.pressure, injCount);
      });
      host.querySelector('#playCreep').addEventListener('click', (e) => {
        playing = !playing;
        if (playing && injCount >= 50) injCount = 1;
        e.target.textContent = playing ? 'Pause' : 'Play 50 injections';
      });
    }
  }

  function drawChrom(canvas, sim, refSim) {
    if (!canvas) return;
    const { ctx, w, h } = setupCanvas(canvas);
    const left = 42, right = w - 12, top = 12, bottom = h - 26;
    const pw = right - left, ph = bottom - top;
    const T = sim.params.runTime;
    const n = 500;
    const ys = [], refYs = [];
    let yMax = 30;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * T;
      const y = signalAt(sim, t);
      ys.push(y); yMax = Math.max(yMax, y);
      if (refSim) { const ry = signalAt(refSim, t); refYs.push(ry); yMax = Math.max(yMax, ry); }
    }
    yMax *= 1.15;
    const X = (t) => left + (t / T) * pw;
    const Y = (y) => bottom - (y / yMax) * ph;

    ctx.clearRect(0, 0, w, h);
    ctx.font = '10.5px system-ui'; ctx.strokeStyle = '#e2e8f0'; ctx.fillStyle = '#64748b'; ctx.lineWidth = 1;
    for (let t = 0; t <= T; t += 4) {
      ctx.beginPath(); ctx.moveTo(X(t), top); ctx.lineTo(X(t), bottom); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(t ? `${t} min` : '0', Math.min(X(t), right - 14), bottom + 14);
    }

    if (refSim && refYs.length) {
      ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2; ctx.beginPath();
      refYs.forEach((y, i) => { const xx = X((i / n) * T); i ? ctx.lineTo(xx, Y(y)) : ctx.moveTo(xx, Y(y)); });
      ctx.stroke(); ctx.setLineDash([]);
    }

    ctx.strokeStyle = refSim ? '#c2410c' : '#0f172a'; ctx.lineWidth = 1.8; ctx.beginPath();
    ys.forEach((y, i) => { const xx = X((i / n) * T); i ? ctx.lineTo(xx, Y(y)) : ctx.moveTo(xx, Y(y)); });
    ctx.stroke();

    if (sim.fault?.blankRun) {
      ctx.fillStyle = '#b91c1c'; ctx.font = '600 13px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('Pump stopped at 400 bar. No flow, no data.', left + pw / 2, top + ph / 2);
      return;
    }
    ctx.font = '600 10.5px system-ui';
    drawPeakLabels(ctx, sim.sorted.filter((pk) => pk.eluted).map((pk) => ({
      text: pk.compound.name, x: X(pk.tR), y: Y(signalAt(sim, pk.tR)), color: pk.compound.ink,
    })), { left, right, top });
  }

  function drawPress(canvas, sim) {
    if (!canvas) return;
    const { ctx, w, h } = setupCanvas(canvas);
    const left = 42, right = w - 12, top = 8, bottom = h - 16;
    const T = sim.params.runTime;
    const n = 1200; // enough points to draw every pump stroke
    const ps = []; let pMax = 120;
    for (let i = 0; i <= n; i++) { const pv = pressureAt(sim, (i / n) * T); ps.push(pv); pMax = Math.max(pMax, pv); }
    pMax = Math.ceil((pMax * 1.15) / 20) * 20;
    const X = (t) => left + (t / T) * (right - left);
    const Y = (p) => bottom - (p / pMax) * (bottom - top);
    ctx.clearRect(0, 0, w, h);
    ctx.font = '10px system-ui'; ctx.fillStyle = '#64748b'; ctx.textAlign = 'right';
    ctx.fillText(Math.round(pMax) + ' bar', left - 4, top + 10);
    ctx.fillText('0', left - 4, bottom);
    ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 1.7; ctx.beginPath();
    ps.forEach((p, i) => { const xx = X((i / n) * T); i ? ctx.lineTo(xx, Y(p)) : ctx.moveTo(xx, Y(p)); });
    ctx.stroke();
  }

  function drawCreep(canvas, baseP, currentInj) {
    if (!canvas) return;
    const { ctx, w, h } = setupCanvas(canvas);
    const left = 48, right = w - 16, top = 14, bottom = h - 26;
    const pw = right - left, ph = bottom - top;
    const pMax = 460;
    const trip = tripInjection(baseP);
    const lastN = Math.min(50, trip);
    const X = (n) => left + ((n - 1) / 49) * pw;
    const Y = (p) => bottom - (p / pMax) * ph;

    ctx.clearRect(0, 0, w, h);
    ctx.font = '11px system-ui'; ctx.strokeStyle = '#e2e8f0'; ctx.fillStyle = '#64748b'; ctx.lineWidth = 1;
    for (let n = 1; n <= 50; n += 7) {
      ctx.beginPath(); ctx.moveTo(X(n), top); ctx.lineTo(X(n), bottom); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText('#' + n, X(n), bottom + 14);
    }
    // 400 bar limit line
    ctx.strokeStyle = '#ef4444'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(left, Y(400)); ctx.lineTo(right, Y(400)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#dc2626'; ctx.textAlign = 'left'; ctx.fillText('400 bar pump limit', left + 6, Y(400) - 5);

    // Filtered line (flat)
    ctx.strokeStyle = '#16a34a'; ctx.lineWidth = 2; ctx.beginPath();
    ctx.moveTo(X(1), Y(baseP)); ctx.lineTo(X(50), Y(baseP)); ctx.stroke();

    // Unfiltered creep line
    ctx.strokeStyle = '#ea580c'; ctx.lineWidth = 2.2; ctx.beginPath();
    for (let n = 1; n <= lastN; n++) {
      const p = Math.min(PUMP_LIMIT, baseP * creepMult(n));
      n === 1 ? ctx.moveTo(X(n), Y(p)) : ctx.lineTo(X(n), Y(p));
    }
    ctx.stroke();

    if (trip <= 50) {
      ctx.setLineDash([3, 3]); ctx.strokeStyle = '#b91c1c'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X(trip), Y(PUMP_LIMIT)); ctx.lineTo(X(trip), Y(0)); ctx.lineTo(X(50), Y(0)); ctx.stroke();
      ctx.setLineDash([]);
    }

    const stopped = currentInj >= trip;
    const curP = stopped ? 0 : baseP * creepMult(currentInj);
    ctx.fillStyle = stopped ? '#b91c1c' : '#ea580c';
    ctx.beginPath(); ctx.arc(X(currentInj), Y(curP), 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = stopped ? '#b91c1c' : '#c2410c';
    ctx.textAlign = 'right'; ctx.font = '600 11px system-ui';
    ctx.fillText(stopped ? `Unfiltered: pump shut down at injection #${trip}` : `Unfiltered: ${Math.round(curP)} bar`, right - 6, top + 12);
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    if (activeId === 'degas') {
      const bc = host.querySelector('#bubbleCanvas');
      if (bc) {
        const { ctx, w, h } = setupCanvas(bc);
        ctx.clearRect(0, 0, w, h);
        // Quartz flow cell channel & UV light beam
        const cy = h * 0.5, ch = 56;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.fillRect(40, cy - ch / 2, w - 80, ch);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)'; ctx.lineWidth = 2;
        ctx.strokeRect(40, cy - ch / 2, w - 80, ch);

        let blocked = false;
        const beamX = w * 0.52;
        for (const b of bubbles) {
          b.y -= b.spd * dt;
          if (b.y < 0.05) { b.y = 0.95; b.x = 0.25 + Math.random() * 0.55; }
          const bx = 40 + b.x * (w - 80);
          const by = (cy - ch / 2) + b.y * ch;
          if (Math.abs(bx - beamX) < 12) blocked = true;
          ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
          ctx.beginPath(); ctx.arc(bx, by, b.r, 0, Math.PI * 2); ctx.fill();
        }
        // UV beam top -> bottom across cell
        ctx.strokeStyle = blocked ? '#fb923c' : '#a855f7';
        ctx.lineWidth = blocked ? 2 : 5;
        ctx.beginPath(); ctx.moveTo(beamX, 10); ctx.lineTo(beamX, h - 10); ctx.stroke();
        ctx.fillStyle = '#e2e8f0'; ctx.font = '600 12px system-ui'; ctx.textAlign = 'left';
        ctx.fillText(blocked ? '⚡ Bubble scattering UV beam → detector spike!' : 'UV beam → photodiode (clean liquid)', 52, 22);
      }
    }

    if (activeId === 'filter' && playing) {
      injCount += dt * 7.5;
      if (injCount >= 50) { injCount = 50; playing = false; const pb = host.querySelector('#playCreep'); if (pb) pb.textContent = 'Play 50 injections'; }
      const nInt = Math.round(injCount);
      const sEl = host.querySelector('#injSlider');
      if (sEl) {
        sEl.value = nInt; syncRangeFill(sEl);
        host.querySelector('#injVal').textContent = `Injection #${nInt} of 50`;
        const hObj = HABITS.find((x) => x.id === 'filter');
        const gSim = simulate(hObj.base);
        drawChrom(host.querySelector('#badPlot'), simulate(creepParams(hObj, nInt, gSim)), gSim);
        drawCreep(host.querySelector('#creepPlot'), gSim.pressure, nInt);
      }
    }
  }

  el.querySelector('#habitTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-h]'); if (!b) return;
    activeId = b.dataset.h;
    playing = false;
    for (const x of el.querySelectorAll('#habitTabs button')) {
      const on = x === b;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', String(on));
    }
    renderHabit();
  });

  const onResize = () => renderHabit();
  window.addEventListener('resize', onResize);
  renderHabit();
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); };
}
