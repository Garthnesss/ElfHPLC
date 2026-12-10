// Teaching model of reversed-phase HPLC.
// All numbers are simplified textbook relationships with realistic magnitudes.
// They are for building intuition, not for predicting real methods.

export const COMPOUNDS = [
  // logkw: log k in 100% water; S: how fast log k falls as organic rises.
  // type/pKa: acids lose retention when they ionize (pH above pKa).
  // lambdaMax (nm) and eps (relative absorbance) drive the UV detector.
  { id: 'acet', name: 'Acetaminophen', color: '#e4572e', logkw: 1.45, S: 3.2, type: 'neutral', lambdaMax: 245, eps: 1.0, conc: 1.0 },
  { id: 'caff', name: 'Caffeine', color: '#2a9d8f', logkw: 1.95, S: 3.4, type: 'neutral', lambdaMax: 273, eps: 0.9, conc: 1.0 },
  { id: 'asp', name: 'Aspirin', color: '#f3a712', logkw: 2.55, S: 3.6, type: 'acid', pKa: 3.5, lambdaMax: 228, eps: 0.8, conc: 1.0 },
  { id: 'mpb', name: 'Methylparaben', color: '#669bbc', logkw: 2.62, S: 3.62, type: 'neutral', lambdaMax: 256, eps: 1.1, conc: 0.8 },
  { id: 'ibu', name: 'Ibuprofen', color: '#7b2d8b', logkw: 4.3, S: 4.6, type: 'acid', pKa: 4.4, lambdaMax: 222, eps: 0.6, conc: 1.2 },
];

export const SOLVENTS = {
  ACN: { name: 'Acetonitrile', strength: 1.0, uvCutoff: 190, viscBump: 1.0, viscPure: 0.34 },
  MeOH: { name: 'Methanol', strength: 0.8, uvCutoff: 205, viscBump: 3.0, viscPure: 0.55 },
};

export const DEFAULTS = {
  mode: 'gradient',        // 'isocratic' | 'gradient'
  solvent: 'ACN',
  pctB: 40,                // isocratic % organic
  gradStart: 20, gradEnd: 90, gradTime: 12, // gradient program, % and min
  dwellVol: 1.0,           // mL, volume between mixer and column (delays the gradient)
  flow: 1.0,               // mL/min
  length: 150,             // mm
  id: 4.6,                 // mm
  dp: 5,                   // particle size, µm
  temp: 30,                // °C
  pH: 2.5,
  lambda: 254,             // nm
  injVol: 10,              // µL
  runTime: 20,             // min
};

const TOTAL_POROSITY = 0.65;
const FLOW_RESISTANCE = 1500; // dimensionless, packed bed
const VD_A = 1.0, VD_B = 2.0, VD_C = 0.05; // reduced van Deemter coefficients

// Viscosity of the water/organic mix in cP (mixtures are thicker than either pure solvent).
export function viscosity(phi, solventKey, temp) {
  const s = SOLVENTS[solventKey];
  const eta25 = 0.89 * (1 - phi) + s.viscPure * phi + s.viscBump * phi * (1 - phi) * 0.9;
  return eta25 * Math.exp(-0.018 * (temp - 25));
}

// Diffusion coefficient of a small molecule, m²/s. Faster when warm and when the liquid is thin.
export function diffusion(eta, temp) {
  return 1.0e-9 * ((temp + 273.15) / 298.15) * (0.89 / eta);
}

export function fractionNeutral(c, pH) {
  if (c.type === 'acid') return 1 / (1 + Math.pow(10, pH - c.pKa));
  if (c.type === 'base') return 1 / (1 + Math.pow(10, c.pKa - pH));
  return 1;
}

// Retention factor k at organic fraction phi (0..1).
export function retentionFactor(c, phi, p) {
  const S = c.S * SOLVENTS[p.solvent].strength;
  const kNeutral = Math.pow(10, c.logkw - S * phi - 0.01 * (p.temp - 30));
  const fn = fractionNeutral(c, p.pH);
  const kIon = kNeutral / 15; // charged molecules prefer water, so they barely stick
  return fn * kNeutral + (1 - fn) * kIon;
}

export function columnGeometry(p) {
  const L = p.length / 1000;               // m
  const r = p.id / 2000;                   // m
  const area = Math.PI * r * r;            // m²
  const Vm = area * L * TOTAL_POROSITY * 1e6; // mL
  const t0 = Vm / p.flow;                  // min
  return { L, area, Vm, t0 };
}

// Organic fraction (0..1) of the solvent that left the pump at time t (min), after the dwell delay.
export function phiProgram(p, t) {
  if (p.mode === 'isocratic') return p.pctB / 100;
  const tDwell = p.dwellVol / p.flow;
  const tt = t - tDwell;
  if (tt <= 0) return p.gradStart / 100;
  if (tt >= p.gradTime) return p.gradEnd / 100;
  return (p.gradStart + (p.gradEnd - p.gradStart) * tt / p.gradTime) / 100;
}

// Plate height H (m) from the van Deemter equation in reduced form.
export function plateHeight(dp_m, u, Dm) {
  const nu = u * dp_m / Dm;
  const a = VD_A, b = VD_B / nu, c = VD_C * nu;
  return { H: dp_m * (a + b + c), A: dp_m * a, B: dp_m * b, C: dp_m * c, nu };
}

export function simulate(p) {
  const geo = columnGeometry(p);
  const dp_m = p.dp * 1e-6;
  const u = geo.L / (geo.t0 * 60); // m/s linear velocity of the mobile phase

  // Use the mid-run composition to set diffusion and plate count.
  const phiMid = p.mode === 'isocratic' ? p.pctB / 100 : (p.gradStart + p.gradEnd) / 200;
  const etaMid = viscosity(phiMid, p.solvent, p.temp);
  const Dm = diffusion(etaMid, p.temp);
  const vd = plateHeight(dp_m, u, Dm);
  const N = geo.L / vd.H;

  // Pressure uses the thickest mixture seen during the run.
  let etaMax = 0;
  const phis = p.mode === 'isocratic' ? [p.pctB / 100] : sampleRange(p.gradStart / 100, p.gradEnd / 100, 30);
  for (const ph of phis) etaMax = Math.max(etaMax, viscosity(ph, p.solvent, p.temp));
  const fault = p.fault || null;
  const Fm3s = p.flow * 1e-6 / 60;
  const pressureFactor = Fm3s * 1e-3 * geo.L * FLOW_RESISTANCE / (geo.area * dp_m * dp_m) / 1e5; // bar per cP
  const pressureMult = fault && fault.pressureMult != null ? fault.pressureMult : 1;
  const pressure = etaMax * pressureFactor * pressureMult;

  // Injection band: a big injection is a wide starting plug.
  const injTime = (p.injVol / 1000) / p.flow; // min
  const sigmaInj = injTime / Math.sqrt(12);
  const broaden = fault && fault.broadening ? fault.broadening : 1;

  const peaks = COMPOUNDS.map((c) => {
    let tR, kElute;
    if (p.mode === 'isocratic') {
      kElute = retentionFactor(c, p.pctB / 100, p);
      tR = geo.t0 * (1 + kElute);
    } else {
      // March the molecule down the column; it feels the solvent that entered x/u0 ago.
      const dt = geo.t0 / 400;
      let x = 0, t = 0;
      const u0 = geo.L / geo.t0; // m/min
      while (x < geo.L && t < p.runTime * 3) {
        const phi = phiProgram(p, t - x / u0);
        const k = retentionFactor(c, phi, p);
        x += (u0 / (1 + k)) * dt;
        t += dt;
      }
      tR = t;
      kElute = retentionFactor(c, phiProgram(p, t - geo.t0), p);
    }
    const sigmaCol = geo.t0 * (1 + kElute) / Math.sqrt(N);
    const sigma = Math.sqrt(sigmaCol * sigmaCol + sigmaInj * sigmaInj) * broaden;
    const absorb = c.eps * Math.exp(-Math.pow(p.lambda - c.lambdaMax, 2) / (2 * 28 * 28)) + 0.04 * c.eps;
    const area = c.conc * absorb * p.injVol * 60; // mAU·s-ish
    const height = area / (sigma * 60 * Math.sqrt(2 * Math.PI));
    const kApparent = (tR - geo.t0) / geo.t0;
    return {
      compound: c, tR, k: kApparent, kElute, sigma, w50: 2.355 * sigma, area, height,
      fracNeutral: fractionNeutral(c, p.pH), eluted: tR <= p.runTime,
      plates: Math.pow(tR / sigma, 2),
    };
  });

  const sorted = [...peaks].sort((a, b) => a.tR - b.tR);
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i], b = sorted[i + 1];
    a.rsNext = b ? 1.18 * (b.tR - a.tR) / (a.w50 + b.w50) : null;
    a.nextName = b ? b.compound.name : null;
  }

  return { params: { ...p }, geo, u, Dm, vd, N, pressure, pressureFactor, etaMax, peaks, sorted, injTime, fault };
}

function sampleRange(a, b, n) {
  const out = [];
  for (let i = 0; i <= n; i++) out.push(a + (b - a) * i / n);
  return out;
}

// Baseline from the solvent itself absorbing UV light near its cutoff wavelength.
export function solventBaseline(p, t) {
  const s = SOLVENTS[p.solvent];
  const phi = phiProgram(p, t - columnGeometry(p).t0);
  const over = Math.max(0, 1 - (p.lambda - s.uvCutoff) / 30);
  return phi * over * 60; // mAU
}

function peakShape(t, tR, sigma, height, tail = 0, front = 0) {
  const dt = t - tR;
  const sL = sigma * (1 + front);
  const sR = sigma * (1 + tail);
  const s = dt < 0 ? sL : sR;
  const z = dt / s;
  if (Math.abs(z) >= 8) return 0;
  // Conserve peak area when asymmetric.
  const norm = (2 * sigma) / (sL + sR);
  return height * norm * Math.exp(-0.5 * z * z);
}

// Deterministic pseudo-random value in [-0.5, 0.5] so noisy plots do not flicker on redraw.
function detNoise(t) {
  const x = Math.sin(t * 1298.713 + 0.17) * 43758.5453 + Math.sin(t * 4731.19 + 1.3) * 19283.11;
  return (x - Math.floor(x)) - 0.5;
}

// Instantaneous backpressure (bar) at time t (min), including any simulated fault.
export function pressureAt(sim, t) {
  const p = sim.params;
  const f = sim.fault;
  const phi = phiProgram(p, t);
  const eta = viscosity(phi, p.solvent, p.temp);
  const mult = f && f.pressureMult != null ? f.pressureMult : 1;
  let bar = eta * sim.pressureFactor * mult;
  if (f && f.pressureCreep) bar += f.pressureCreep * t;
  if (f && f.pressureRipple) {
    const { amp, period } = f.pressureRipple;
    const phase = (t % period) / period;
    // Sawtooth drop + recovery typical of an air bubble or sticky check valve.
    const dip = phase < 0.25 ? (phase / 0.25) : Math.max(0, 1 - (phase - 0.25) / 0.75);
    bar -= amp * dip;
  }
  return Math.max(0, bar);
}

// Detector signal (mAU) at time t (min).
export function signalAt(sim, t, noise = 0) {
  const f = sim.fault;
  let y = solventBaseline(sim.params, t);
  if (f) {
    if (f.baselineDrift) y += f.baselineDrift * t;
    if (f.baselineWave) y += f.baselineWave.amp * Math.sin((2 * Math.PI * t) / f.baselineWave.period);
  }
  if (!f || !f.blankRun) {
    const firstId = sim.sorted[0]?.compound.id;
    for (const pk of sim.peaks) {
      const isEarly = pk.compound.id === firstId || pk.tR < sim.geo.t0 * 2.2;
      const tail = f && f.tailing && (!f.tailingFilter || (f.tailingFilter === 'acids' && pk.compound.type === 'acid')) ? f.tailing : 0;
      const front = f && f.fronting && (!f.earlyOnly || isEarly) ? f.fronting : 0;
      if (f && f.split && (!f.split.earlyOnly || isEarly)) {
        const { offset, ratio } = f.split;
        const w1 = 1 / (1 + ratio);
        const w2 = ratio / (1 + ratio);
        y += peakShape(t, pk.tR, pk.sigma, pk.height * w1, tail, front);
        y += peakShape(t, pk.tR + offset, pk.sigma, pk.height * w2, tail, front);
      } else {
        y += peakShape(t, pk.tR, pk.sigma, pk.height, tail, front);
      }
    }
  }
  if (f && f.ghostPeaks) {
    for (const gp of f.ghostPeaks) {
      y += peakShape(t, gp.tR, gp.sigma, gp.height, gp.tailing || 0, gp.fronting || 0);
    }
  }
  if (f && f.spikes) {
    for (const sp of f.spikes) {
      const z = (t - sp.t) / sp.width;
      if (Math.abs(z) < 6) y += sp.height * Math.exp(-0.5 * z * z);
    }
  }
  const totalNoise = noise + (f && f.noise ? f.noise : 0);
  if (totalNoise) y += (noise ? (Math.random() - 0.5) * noise : 0) + (f && f.noise ? detNoise(t) * f.noise : 0);
  return y;
}

// Van Deemter curve across a range of flows, for plotting.
export function vanDeemterCurve(p, flows) {
  return flows.map((F) => {
    const q = { ...p, flow: F };
    const geo = columnGeometry(q);
    const u = geo.L / (geo.t0 * 60);
    const eta = viscosity(p.mode === 'isocratic' ? p.pctB / 100 : 0.5, p.solvent, p.temp);
    const Dm = diffusion(eta, p.temp);
    const vd = plateHeight(p.dp * 1e-6, u, Dm);
    return { flow: F, u, ...vd };
  });
}
