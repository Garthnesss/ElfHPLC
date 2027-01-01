import { DEFAULTS, simulate, signalAt } from '../chem.js';
import { setupCanvas, haloText } from '../plot.js';
import { syncAllRanges } from '../ui.js';

const VIEWS = [
  ['all', 'All sections'],
  ['acq', 'Method & Run Control'],
  ['da', 'Data Analysis'],
];

const SECTIONS = [
  {
    id: 'pump', title: 'Pump & Gradient (G1312A)', view: 'acq',
    items: [
      {
        id: 'flow', name: 'Flow rate', link: '#simulator?focus=flow', linkLabel: 'Open in Chromatogram Lab →',
        phys: 'Sets mobile phase velocity u through the column. Higher flow drops dead time t₀ and raises pressure linearly, while shifting you along the van Deemter curve. Peak areas shrink as flow rises, because each band spends less time in the detector.',
        where: 'Method and Run Control → Instrument → Set up Pump → Flow (mL/min).',
        watch: 'Never jump straight to high flow on a cold column; ramp flow gradually so pressure stays below the column’s limit.',
      },
      {
        id: 'comp', name: 'Solvent %B & binary mixing', link: '#simulator?mode=isocratic&focus=pctB', linkLabel: 'Open in Chromatogram Lab →',
        phys: 'Sets the organic fraction φ. The G1312A Binary Pump uses two high-pressure dual-piston pumps to blend channels A and B after the pump heads (unlike a quaternary pump’s low-pressure proportioning valve). Stronger organic weakens hydrophobic binding to C18 so every compound elutes sooner.',
        where: 'Set up Pump → Solvents (Channels A and B, and initial %B).',
        watch: 'Check bottle labels! Swapping MeOH into an ACN method shifts retention later and raises pressure.',
      },
      {
        id: 'grad', name: 'Gradient timetable', link: '#simulator?focus=gradTime', linkLabel: 'Open in Chromatogram Lab →',
        phys: 'Ramps %B from start to end over time. Shallow gradients spread peaks apart for higher resolution; steep gradients compress runs.',
        where: 'Set up Pump → Timetable (Time, %B, Flow).',
        watch: 'Always include a high-%B wash and return to starting %B before the next injection.',
      },
      {
        id: 'stoptime', name: 'Stoptime & Posttime', link: '#bench', linkLabel: 'See equilibration in Bench Habits →',
        phys: 'Stoptime ends data recording and stops the run clock. Posttime holds the pump at initial conditions after Stoptime so the column re-equilibrates (5–10 column volumes plus dwell volume: ~0.6–0.9 mL on a G1312A BinPump with standard mixer, or ~0.18–0.48 mL without mixer) before the sequence injects the next vial.',
        where: 'Set up Pump → Stoptime and Posttime (min). On the G1314A VWD, set Stoptime to “As Pump” so modules stay synced.',
        watch: 'Leaving Posttime Off after a gradient causes the first peaks of the next injection to elute early and drift.',
      },
      {
        id: 'plim', name: 'Pressure limits (Min / Max)',
        phys: 'Hardware safety shutoff. Max pressure protects column frits, seals, and the G1312A pump (400 bar max up to 5 mL/min); min pressure stops the pump if a bottle runs dry or a fitting leaks.',
        where: 'Method and Run Control → Instrument → Set up Pump → Pressure Limits, Max and Min (bar).',
        watch: 'Set Max ~50–100 bar above normal operating pressure (never above 400 bar on the G1312A), and Min around 10–20 bar.',
      },
    ],
  },
  {
    id: 'injector', title: 'Autosampler (G1313A ALS)', view: 'acq',
    items: [
      {
        id: 'injVol', name: 'Injection volume & Draw speed', link: '#simulator?focus=injVol', linkLabel: 'Open in Chromatogram Lab →',
        phys: 'Injection volume (0.1–100 µL on the G1313A) sets how much sample enters the loop; area scales linearly, while oversized plugs broaden early peaks. Draw speed (default 200 µL/min) sets how fast the metering syringe pulls sample from the vial.',
        where: 'Set up Injector → Injection Volume (µL) and Draw Speed / Eject Speed (µL/min).',
        watch: 'Keep injection volume ≤ 1–2% of column void volume (5–20 µL for 150×4.6 mm). Lower Draw Speed to 50–100 µL/min for viscous samples (e.g., DMSO/glycerol) to prevent air bubbles and erratic peak areas.',
      },
      {
        id: 'wash', name: 'Needle wash (Vial / Flush port)',
        phys: 'Rinses the outside of the needle using either a wash vial or the built-in flush port (typically cutting carryover below 0.05%). It does not clean the inside of the needle, the needle seat, or the valve rotor seal: the mobile phase flushes those during the run.',
        where: 'Set up Injector → Injection with Needle Wash (select Wash Vial position or Flush Port time).',
        watch: 'If a blank after a high standard shows a small peak at the analyte’s exact tR, use a stronger wash solvent or longer flush. If it stays, suspect the needle seat or valve rotor seal.',
      },
    ],
  },
  {
    id: 'oven', title: 'Column Oven (G1316A TCC)', view: 'acq',
    items: [
      {
        id: 'temp', name: 'Temperature (°C)', link: '#simulator?focus=temp', linkLabel: 'Open in Chromatogram Lab →',
        phys: 'Peltier heating/cooling (10 °C below ambient up to 80 °C on the G1316A) controls mobile-phase viscosity (lowering pressure when warm) and shifts retention: sticking to C18 releases heat, so warmth works against it (~1–2% faster per °C isocratic, less in gradients).',
        where: 'Set up Column Thermostat → Temperature, Left and Right.',
        watch: 'Keep Left and Right blocks matched, close the door tightly, and wait for the Ready temperature tolerance before starting a sequence.',
      },
    ],
  },
  {
    id: 'detector', title: 'UV Detector (G1314A VWD)', view: 'acq',
    items: [
      {
        id: 'lambda', name: 'Signal wavelength (nm)', link: '#flowcell', linkLabel: 'Explore 3D VWD Flow Cell →',
        phys: 'Turns the monochromator grating to send one UV wavelength through the flow cell (exactly like Module 5B’s 3D Flow Cell). Each compound has its own molar absorptivity ε(λ) (Beer–Lambert law).',
        where: 'Set up VWD Signal → Wavelength (nm).',
        watch: 'The UV cutoff (ACN ~190 nm, MeOH ~205 nm) is where 1 cm of solvent already blocks 90% of the light, so it is not a safe limit. For a flat gradient baseline stay about 25 nm above it: 230 nm or higher with methanol.',
      },
      {
        id: 'bw', name: 'Wavelength timetable (VWD) vs. DAD',
        phys: 'Because a G1314A VWD measures one wavelength at a time, it has no DAD Bandwidth or Reference wavelength columns. Instead, you can program timed wavelength switches in the VWD Timetable to jump to each compound’s best λmax mid-run. (On a DAD, Bandwidth averages a nm window and Reference subtracts a non-absorbing wavelength to cancel RI drift.)',
        where: 'Set up VWD Signal → Timetable (Time, Wavelength nm).',
        watch: 'Always schedule VWD wavelength switches on flat baseline between peaks — switching while a peak is eluting creates a sharp baseline step or spike.',
      },
      {
        id: 'detpw', name: 'Peakwidth / Response time (Hz)', link: '#simulator', linkLabel: 'Check peak widths in Chromatogram Lab →',
        phys: 'Matches the G1314A VWD’s electronic noise filter (response time) and sampling rate (up to 13.74 Hz max) to your narrowest peak at half-height: > 0.4 min (8 s), > 0.2 min (4 s), > 0.1 min (2 s, typical HPLC), > 0.05 min (1 s), > 0.025 min (0.5 s), > 0.01 min (0.25 s), < 0.01 min (0.12 s).',
        where: 'Set up VWD Signal → Peakwidth (Response Time) dropdown.',
        watch: 'Do not confuse this with Integration Peak Width! Setting detector Peakwidth too wide over-filters sharp peaks and cuts height by up to ~20%; halving response time raises baseline noise by ~1.4×.',
      },
    ],
  },
  {
    id: 'sequence', title: 'Sequence & Methods', view: 'acq',
    items: [
      {
        id: 'seq', name: 'Sequence table & Sample types',
        phys: 'Automates a queue of vials with each vial’s method, injection count (Inj/Vial), and Sample Type: Sample (unknown), Calibration (builds/updates calibration curves), Blank, or Control/QC.',
        where: 'Method and Run Control → Sequence → Sequence Table (and Sequence Parameters).',
        watch: 'Marking a standard as “Sample” instead of “Calibration” skips updating the curve. Always place a blank right after your highest standard to verify zero carryover.',
      },
      {
        id: 'bracket', name: 'Bracketing',
        phys: 'Runs calibration standards before and after a block of unknown samples. ChemStation averages the opening and closing response factors for that bracket, cancelling slow detector or temperature drift across long overnight runs.',
        where: 'Sequence Table → Sample Type = Calibration before and after Samples, with Cyclic/Bracketed recalibration enabled in Sequence Parameters.',
        watch: 'If the closing bracket standard drifts outside your QC tolerance, every unknown inside that bracket is suspect.',
      },
      {
        id: 'masterda', name: 'Master Method (*.M) vs. DA.M',
        phys: 'A Master Method (*.M) is your template on disk. Every acquired run folder (.D) stores its own Data Analysis copy (DA.M). Editing the Master Method does not retroactively change old runs until you reprocess them.',
        where: 'Method → Edit Entire Method (wizard across all modules) and Method → Save Method As (always copy def_lc.m first).',
        watch: 'Batch reprocessing a sequence against a Master Method can overwrite custom manual integrations saved inside individual DA.M files.',
      },
    ],
  },
  {
    id: 'integ', title: 'Integration Events', view: 'da',
    items: [
      {
        id: 'slope', name: 'Slope sensitivity',
        phys: 'Sets how steep the signal rise must be before the integrator marks peak start and peak end. Too low integrates baseline noise; too high clips wide peaks early.',
        where: 'Data Analysis → Integration → Integration Events → Initial Events → Slope Sensitivity.',
        watch: 'Test it on the chromatogram below: lower it until noise gets picked up, then raise it until a small peak disappears.',
      },
      {
        id: 'pwidth', name: 'Integration Peak Width',
        phys: 'Sets the integrator’s smoothing/sampling window (in minutes) so it ignores wiggles much faster than a real peak. Too narrow follows noise; too wide merges neighboring peaks into one.',
        where: 'Data Analysis → Integration → Integration Events → Initial Events → Peak Width (min).',
        watch: 'Separate from the detector’s hardware Peakwidth (Hz) setting! Set this close to the width at half height of your narrowest peak of interest.',
      },
      {
        id: 'reject', name: 'Area & Height reject',
        phys: 'Discards tiny integrated blips below a minimum area or peak height so baseline ripples do not clutter your report table.',
        where: 'Data Analysis → Integration → Integration Events → Initial Events → Area Reject and Height Reject.',
        watch: 'Never set area reject higher than your lowest calibration standard or LOQ peak.',
      },
      {
        id: 'autoint', name: 'Auto Integrate',
        phys: 'Scans quiet baseline segments to estimate noise, runs a trial pass on early peaks to measure typical width, and computes initial Slope Sensitivity, Peak Width, and Area Reject automatically.',
        where: 'Data Analysis → Integration → Auto Integrate (or the Auto Integrate button in the playground below).',
        watch: 'Treat Auto Integrate as a starting point, then verify every peak’s baseline and lock fixed method events for validated routines.',
      },
      {
        id: 'timed', name: 'Timed Events (OFF, Tangent Skim)',
        phys: 'Applies local overrides at specific times: Integration OFF blanks out the noisy solvent front; Baseline Now forces a fresh baseline anchor; Tangent Skim draws a sloped tangent under a tiny rider peak sitting on a major peak’s tail instead of dropping vertically.',
        where: 'Data Analysis → Integration → Integration Events → Timed Events table (Time, Event, Value).',
        watch: 'Try both Integration OFF and Tangent Skim in the live playground below to see how dramatically Area and Area % change.',
      },
      {
        id: 'manual', name: 'Manual Integration (M flag)',
        phys: 'Lets you draw or drag peak start/end baselines by hand when automated events cannot handle a difficult matrix. ChemStation tags manually edited peaks with an “M” flag in the report and audit trail.',
        where: 'Data Analysis → Integration → Manual Integration toolbar, then save to the data file (DA.M).',
        watch: 'In regulated labs (GMP/GLP), manual integration requires a documented SOP reason and must never be used to force passing results; always try improving automatic/timed events first.',
      },
    ],
  },
  {
    id: 'cal', title: 'Calibration & Quantitation', view: 'da',
    items: [
      {
        id: 'caltab', name: 'Calibration table & RT windows', link: '#calibration', linkLabel: 'Open Calibration Lab →',
        phys: 'Links each compound name to its expected retention time (± an RT window, e.g. ±2–5%) and known standard concentration levels so ChemStation knows which peak is which and converts area to concentration.',
        where: 'Data Analysis → Calibration → Calibration Table / New Calibration Table.',
        watch: 'If retention drifts outside the RT window, ChemStation stops naming the peak — it vanishes from ESTD/ISTD quantitation and Performance reports.',
      },
      {
        id: 'origin', name: 'Curve fit & Origin', link: '#calibration', linkLabel: 'Try curve fit in Calibration Lab →',
        phys: 'Controls how the regression line treats (0, 0): Ignore fits freely (Area = m·C + b); Include treats (0, 0) as an extra point; Force pins the intercept to zero (Area = m·C).',
        where: 'Data Analysis → Calibration → Calibration Settings → Origin (Ignore / Include / Force).',
        watch: 'Forcing through zero can mask blank contamination or non-linearity at low levels; use Ignore unless your validated SOP specifically justifies forcing zero.',
      },
      {
        id: 'istd', name: 'ISTD & Recalibration', link: '#calibration', linkLabel: 'Compare ISTD vs ESTD →',
        phys: 'Internal Standard (ISTD) quantitation plots the Analyte/ISTD area ratio against concentration ratio, cancelling injection volume drift and evaporation. Recalibration updates response factors by either Replacing old levels or Averaging new standards in.',
        where: 'Data Analysis → Calibration → Calibration Table (check ISTD column) and Calibration → Recalibrate.',
        watch: 'Every standard and every unknown must receive the exact same concentration of internal standard, and the ISTD peak must never co-elute with sample matrix.',
      },
    ],
  },
  {
    id: 'report', title: 'Reports & Peak Codes', view: 'da',
    items: [
      {
        id: 'repstyle', name: 'Report styles (Area% vs. Performance)', link: '#simulator', linkLabel: 'Inspect metrics in Chromatogram Lab →',
        phys: 'Area Percent prints each peak’s % of total area without needing standards. Performance and Extended Performance append System Suitability metrics: capacity factor k′, theoretical plates N, resolution Rs, and peak symmetry / USP Tailing.',
        where: 'Data Analysis → Report → Specify Report → Report Style.',
        watch: 'Performance reports require peaks to be named in a Calibration Table. Also note: classic B.04’s default “Symm.” column uses an internal moment formula that can differ numerically from USP Tailing (W₀.₀₅ / 2f) — use Extended Performance when you need USP Tailing.',
      },
      {
        id: 'codes', name: 'Baseline codes (BB, BV, VB, VV, T, M)',
        phys: 'Every integrated peak gets a Type code describing how its start and end meet the baseline: B = Baseline, V = Valley (vertical drop line between fused peaks), T = Tangent skim on a major peak’s tail, and M = Manual integration.',
        where: 'Printed in the “Type” column of ChemStation integration and calibration reports (and shown live in the table below).',
        watch: 'Seeing BV, VB, or VV warns you that peaks did not return to baseline (Rs < 1.5), so area accuracy depends heavily on how the split or tangent skim is drawn.',
      },
    ],
  },
];

export function mount(el) {
  let activeView = 'all';
  let activeItem = SECTIONS[0].items[0];
  let slopeSens = 45;    // mAU/min threshold
  let peakWidth = 0.05;  // min (controls integrator smoothing window)
  let areaReject = 35;   // mAU·s
  let heightReject = 5;  // mAU
  let intOffFront = true; // Timed event: Integration OFF 0–2.5 min (solvent front)
  let tangentSkim = false; // Drop line (BV/VB) vs Tangent skim (BB/T) on aspirin rider

  const integSim = simulate({
    ...DEFAULTS,
    runTime: 16,
    fault: {
      noise: 4.5,
      peakOverrides: {
        asp: { concMult: 1.8, tailing: 2.0 },
      },
      ghostPeaks: [
        { tR: 1.62, sigma: 0.055, height: 32 }, // solvent front disturbance at t0
        { tR: 8.38, sigma: 0.052, height: 26 }, // minor rider peak on aspirin's tail
        { tR: 11.3, sigma: 0.14, height: 11 },  // small wide standalone impurity
      ],
    },
  });

  el.innerHTML = `
    <h1>Connecting it to ChemStation</h1>
    <p class="question">What does each method, sequence, calibration, and integration setting change physically?</p>
    <p class="lead">Click any section of an Agilent ChemStation workflow below to see what it changes inside the instrument or data file, jump straight to matching interactive labs, and experiment with Peak Width, Auto Integrate, Timed Events, and Tangent Skim live.</p>

    <div class="grid lab side">
      <div class="panel">
        <div class="ts-head" style="margin-bottom:8px">
          <h2 style="margin:0">Method &amp; Data Analysis Map</h2>
          <div class="seg" id="viewSeg" style="width:auto">
            ${VIEWS.map(([id, lbl]) => `<button type="button" data-view="${id}" class="${id === activeView ? 'on' : ''}" aria-pressed="${id === activeView}" style="flex:0 1 auto;white-space:nowrap;padding:5px 10px">${lbl}</button>`).join('')}
          </div>
        </div>
        <p class="hint" style="margin-top:0">Matched to <b>ChemStation for LC Rev. B.04.03</b> on an <b>Agilent 1100 Series</b> stack (<b>G1312A</b> BinPump, <b>G1313A</b> ALS, <b>G1316A</b> TCC, <b>G1314A</b> VWD; 400 bar max). Switch between <b>View → Method and Run Control</b> (use <b>Method → Edit Entire Method</b>, and copy <code>def_lc.m</code> with <b>Save Method As</b> first) and <b>View → Data Analysis</b> for integration, calibration, and reports.</p>
        <div class="cs-grid" id="csMap"></div>
      </div>

      <div class="panel info" id="csInfo"></div>
    </div>

    <div class="panel" style="margin-top:16px">
      <div class="ts-head">
        <h2 style="margin:0">Live Integration Events Playground</h2>
        <button type="button" class="btn primary" id="autoIntBtn">Auto Integrate</button>
      </div>
      <p class="hint" style="margin-top:6px">This trace has 5 real peaks, a noisy solvent front at t₀ (1.6 min), a minor rider peak on aspirin’s tail (8.38 min), and a small wide impurity (11.3 min). Noise is exaggerated so you can see how <b>Peak width</b>, <b>Slope sensitivity</b>, <b>Timed Integration OFF</b>, and <b>Tangent skim</b> change both the shaded baselines and the ChemStation <b>Type</b> codes (<code>BB</code>, <code>BV</code>, <code>VB</code>, <code>T</code>) — do not copy these slider numbers into a real method.</p>
      <div class="why" id="integWhy" aria-live="polite"></div>
      <div class="grid lab" style="margin-top:12px">
        <div class="controls">
          <label for="pwEl">Integration peak width <span class="val" id="pwV"></span></label>
          <input id="pwEl" type="range" min="0.01" max="0.15" step="0.01" value="${peakWidth}">
          <label for="slopeEl">Slope sensitivity <span class="val" id="slopeV"></span></label>
          <input id="slopeEl" type="range" min="10" max="150" step="5" value="${slopeSens}">
          <label for="areaEl">Area reject (mAU·s) <span class="val" id="areaV"></span></label>
          <input id="areaEl" type="range" min="0" max="250" step="5" value="${areaReject}">
          <label for="heightEl">Height reject (mAU) <span class="val" id="heightV"></span></label>
          <input id="heightEl" type="range" min="0" max="40" step="1" value="${heightReject}">

          <fieldset style="margin-top:14px">
            <legend>Timed Events &amp; Valley Handling</legend>
            <label style="display:flex;align-items:center;gap:7px;cursor:pointer;margin-top:6px">
              <input type="checkbox" id="intOffEl" ${intOffFront ? 'checked' : ''}>
              <span>Integration OFF (0.0–2.5 min solvent front)</span>
            </label>
            <label style="margin-top:10px">Overlapping rider peak (8.38 min)</label>
            <div class="seg" id="valleySeg">
              <button type="button" data-val="drop" class="${!tangentSkim ? 'on' : ''}" aria-pressed="${!tangentSkim}">Drop line (BV/VB)</button>
              <button type="button" data-val="tangent" class="${tangentSkim ? 'on' : ''}" aria-pressed="${tangentSkim}">Tangent skim (T)</button>
            </div>
          </fieldset>

          <div class="stats" id="integStats"></div>
        </div>
        <div>
          <canvas class="plot" id="integPlot" role="img" aria-label="Chromatogram with integrated peaks shaded and baseline drop or tangent lines shown" style="height:290px"></canvas>
          <div class="table-wrap" style="margin-top:10px">
            <table class="results" id="integTable"></table>
          </div>
        </div>
      </div>
    </div>`;

  const csMap = el.querySelector('#csMap');
  const csInfo = el.querySelector('#csInfo');
  const integCanvas = el.querySelector('#integPlot');
  const viewSeg = el.querySelector('#viewSeg');
  const valleySeg = el.querySelector('#valleySeg');

  function renderMap() {
    const visible = activeView === 'all' ? SECTIONS : SECTIONS.filter((s) => s.view === activeView);
    if (!visible.some((s) => s.items.some((x) => x.id === activeItem.id))) {
      activeItem = visible[0].items[0];
    }
    csMap.innerHTML = visible.map((sec) => `
      <div class="cs-block">
        <div class="cs-title">${sec.title}</div>
        ${sec.items.map((it) => `
          <button type="button" class="cs-item ${it.id === activeItem.id ? 'on' : ''}" data-item="${it.id}" aria-pressed="${it.id === activeItem.id}">${it.name}</button>
        `).join('')}
      </div>`).join('');
  }

  function renderInfo() {
    const it = activeItem;
    csInfo.innerHTML = `
      <h3>${it.name}</h3>
      <div class="label">What it does physically / in ChemStation</div><p>${it.phys}</p>
      <div class="label">Where to find it in ChemStation</div><p>${it.where}</p>
      <div class="label">Watch out for</div><p>${it.watch}</p>
      ${it.link ? `<div class="btn-row" style="margin-top:14px"><a href="${it.link}" class="btn primary">${it.linkLabel || 'Open interactive lab →'}</a></div>` : ''}`;
  }

  // Precompute raw signal trace once.
  const T = integSim.params.runTime;
  const DT = 0.005; // min
  const ys = [];
  for (let i = 0; i <= Math.round(T / DT); i++) ys.push(signalAt(integSim, i * DT));

  // Smooth the trace according to the live Integration Peak Width slider.
  function smoothedTrace() {
    const SM = Math.max(1, Math.round(peakWidth / (2 * DT)));
    const smooth = ys.map((_, i) => {
      let s = 0, n = 0;
      for (let j = Math.max(0, i - SM); j <= Math.min(ys.length - 1, i + SM); j++) { s += ys[j]; n++; }
      return s / n;
    });
    const slopeAt = (i) => (smooth[Math.min(ys.length - 1, i + SM)] - smooth[Math.max(0, i - SM)]) / (2 * SM * DT);
    return { smooth, slopeAt };
  }

  function detectPeaks() {
    const { smooth, slopeAt } = smoothedTrace();
    const minIdx = intOffFront ? Math.round(2.5 / DT) : 1;
    const raw = [];
    let start = -1, startType = 'B', falling = false, baseLevel = 0, valleyI = -1;

    const pushPeak = (end, endType) => {
      if (end - start >= 4) {
        let maxI = start, maxY = -Infinity;
        for (let j = start; j <= end; j++) {
          if (smooth[j] > maxY) { maxY = smooth[j]; maxI = j; }
        }
        raw.push({ startI: start, endI: end, maxI, startType, endType, tR: maxI * DT });
      }
      start = -1; falling = false; valleyI = -1;
    };

    for (let i = minIdx; i < ys.length; i++) {
      const d = slopeAt(i);
      if (start < 0) {
        if (d > slopeSens) { start = i; startType = 'B'; baseLevel = smooth[i]; valleyI = -1; }
      } else if (d < -slopeSens) {
        falling = true;
        valleyI = -1;
      } else if (falling) {
        if (valleyI < 0 || smooth[i] < smooth[valleyI]) valleyI = i;
        if (d > slopeSens && smooth[valleyI] > baseLevel + 4) {
          const splitAt = valleyI;
          pushPeak(splitAt, 'V');
          start = splitAt; startType = 'V';
        } else if (d > -slopeSens && (smooth[i] <= baseLevel + 4 || (i - valleyI) * DT > Math.max(0.08, peakWidth * 1.4))) {
          pushPeak(i, 'B');
        }
      } else if (d <= 0 && smooth[i] <= smooth[start]) {
        pushPeak(i, 'B');
      }
    }
    if (start >= 0) pushPeak(ys.length - 1, 'B');

    // Group valley-linked peaks so baselines and tangent skims match ChemStation geometry.
    const found = [];
    let idx = 0;
    while (idx < raw.length) {
      let gEnd = idx;
      while (gEnd < raw.length - 1 && raw[gEnd].endType === 'V' && raw[gEnd + 1].startType === 'V') gEnd++;
      const group = raw.slice(idx, gEnd + 1);
      const gStartI = group[0].startI;
      const gEndI = group[group.length - 1].endI;
      const gy0 = smooth[gStartI], gy1 = smooth[gEndI];
      const baseAt = (j) => gy0 + (gy1 - gy0) * (j - gStartI) / Math.max(1, gEndI - gStartI);

      // Measure baseline-relative heights for every peak in this fused group.
      const gHeights = group.map((pk) => Math.max(0, smooth[pk.maxI] - baseAt(pk.maxI)));

      // Check if tangent skim applies to a minor rider on the tail of a major peak.
      const skimmedSet = new Set();
      if (tangentSkim && group.length >= 2) {
        for (let k = 1; k < group.length; k++) {
          const prev = group[k - 1], cur = group[k];
          const valleyAboveBase = smooth[cur.startI] - baseAt(cur.startI);
          if (valleyAboveBase > 2 && gHeights[k] < gHeights[k - 1] * 0.65 && cur.endType === 'B') {
            skimmedSet.add(k);
          }
        }
      }

      for (let k = 0; k < group.length; k++) {
        const pk = group[k];
        const isSkim = skimmedSet.has(k);
        const nextIsSkim = skimmedSet.has(k + 1);
        let bStartI = pk.startI, bEndI = pk.endI;
        let bY0 = baseAt(pk.startI), bY1 = baseAt(pk.endI);
        let type = pk.startType + pk.endType;

        if (isSkim) {
          // Tangent line from valley directly to rider's baseline end.
          bY0 = smooth[pk.startI];
          bY1 = smooth[pk.endI];
          type = 'T';
        } else if (nextIsSkim) {
          // Parent peak absorbs the tail underneath the tangent line.
          type = pk.startType + 'B';
        }

        let area = 0, height = 0;
        const localBase = (j) => {
          if (isSkim) return bY0 + (bY1 - bY0) * (j - bStartI) / Math.max(1, bEndI - bStartI);
          return baseAt(j);
        };
        for (let j = pk.startI; j <= pk.endI; j++) {
          const v = Math.max(0, smooth[j] - localBase(j));
          area += v * DT * 60;
          if (v > height) height = v;
        }
        // If next peak is tangent-skimmed, add the parent's tail triangle underneath the tangent line.
        if (nextIsSkim) {
          const rider = group[k + 1];
          const rY0 = smooth[rider.startI], rY1 = smooth[rider.endI];
          for (let j = rider.startI; j <= rider.endI; j++) {
            const tanY = rY0 + (rY1 - rY0) * (j - rider.startI) / Math.max(1, rider.endI - rider.startI);
            const under = Math.max(0, tanY - baseAt(j));
            area += under * DT * 60;
          }
        }

        // Width at half height (min).
        const halfY = localBase(pk.maxI) + height / 2;
        let wL = pk.maxI, wR = pk.maxI;
        while (wL > pk.startI && smooth[wL] > halfY) wL--;
        while (wR < pk.endI && smooth[wR] > halfY) wR++;
        const widthMin = Math.max(DT, (wR - wL) * DT);

        found.push({
          ...pk,
          type,
          isSkim,
          nextIsSkim,
          bY0,
          bY1,
          gStartI,
          gEndI,
          gy0,
          gy1,
          area,
          height,
          widthMin,
          accepted: area >= areaReject && height >= heightReject,
        });
      }
      idx = gEnd + 1;
    }
    return { found, smooth };
  }

  let autoNote = '';

  function explainInteg(found) {
    if (autoNote) { const msg = autoNote; autoNote = ''; return msg; }
    const accepted = found.filter((q) => q.accepted);
    const has = (t, tol = 0.22) => accepted.some((q) => Math.abs(q.tR - t) < tol);
    const real = integSim.peaks.filter((q) => has(q.tR)).length;
    const frontPicked = has(1.62, 0.25);
    const rider = accepted.find((q) => Math.abs(q.tR - 8.38) < 0.18);
    const wideImp = has(11.3, 0.25);
    const rejected = found.filter((q) => !q.accepted).length;
    const knownCount = real + (frontPicked ? 1 : 0) + (rider ? 1 : 0) + (wideImp ? 1 : 0);
    const extraNoise = Math.max(0, accepted.length - knownCount);

    if (extraNoise > 0) {
      return `<b>Why:</b> ${extraNoise} baseline noise bump${extraNoise > 1 ? 's' : ''} entered the report. ${peakWidth <= 0.02 ? 'Your Integration Peak Width is very narrow, so the integrator follows fast baseline wiggles.' : 'Slope sensitivity and reject limits are low enough that ordinary baseline noise counts as peaks.'}`;
    }
    if (real < 5) {
      return `<b>Why:</b> ${5 - real} real peak${real < 4 ? 's are' : ' is'} missing. ${peakWidth >= 0.12 ? 'A very wide Peak Width smears sharp or neighboring peaks together.' : 'Your reject limits or slope sensitivity are set above that peak.'}`;
    }
    if (frontPicked) {
      return `<b>Why:</b> the unretained solvent front at 1.6 min is in the report, inflating total area and skewing every compound’s Area %. Turn on <b>Integration OFF (0.0–2.5 min)</b> to exclude it just like a timed ChemStation event.`;
    }
    if (rider) {
      const modeText = rider.type === 'T'
        ? `The rider peak at 8.38 min is <b>tangent-skimmed (T)</b>, so only its true peak area (${Math.round(rider.area)} mAU·s) is measured while aspirin keeps the tail underneath.`
        : `The rider peak at 8.38 min uses a <b>vertical drop line (${rider.type})</b>, handing part of aspirin’s tail into the rider’s area (${Math.round(rider.area)} mAU·s). Switch to <b>Tangent skim</b> to see the area drop.`;
      return `<b>Why:</b> all 5 real peaks${wideImp ? ' and the wide 11.3 min impurity' : ''} are integrated cleanly. ${modeText}${rejected > 6 ? ` (${rejected} noise bumps were caught by the reject limits.)` : ''}`;
    }
    if (peakWidth >= 0.1) {
      return `<b>Why:</b> with Peak Width at ${peakWidth.toFixed(2)} min, the heavy smoothing merged aspirin and its 8.38 min rider into one peak — showing why Integration Peak Width should match your narrowest peaks.`;
    }
    return `<b>Why:</b> all 5 main peaks are cleanly integrated${wideImp ? ' along with the 11.3 min impurity' : ''}, while smaller bumps are filtered out by slope sensitivity (${slopeSens} mAU/min) or reject limits.`;
  }

  function drawInteg() {
    el.querySelector('#pwV').textContent = `${peakWidth.toFixed(2)} min`;
    el.querySelector('#slopeV').textContent = `${slopeSens} mAU/min`;
    el.querySelector('#areaV').textContent = `${areaReject}`;
    el.querySelector('#heightV').textContent = `${heightReject}`;
    syncAllRanges(el);

    const { found, smooth } = detectPeaks();
    el.querySelector('#integWhy').innerHTML = explainInteg(found);
    const good = found.filter((p) => p.accepted);
    const rejCount = found.length - good.length;
    el.querySelector('#integStats').innerHTML = `
      <div class="stat ok"><div class="k">Integrated peaks</div><div class="v">${good.length}</div></div>
      <div class="stat"><div class="k">Found but rejected</div><div class="v">${rejCount}</div></div>`;

    // Render live ChemStation-style integration report table.
    const totalArea = good.reduce((s, pk) => s + pk.area, 0) || 1;
    el.querySelector('#integTable').innerHTML = `
      <thead><tr><th scope="col">#</th><th scope="col">RetTime (min)</th><th scope="col">Type</th><th scope="col">Width (min)</th><th scope="col">Area (mAU·s)</th><th scope="col">Height (mAU)</th><th scope="col">Area %</th></tr></thead>
      <tbody>
        ${good.length ? good.slice(0, 12).map((pk, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td>${pk.tR.toFixed(2)}</td>
            <td><span class="tag" style="padding:1px 7px;font-family:ui-monospace,SFMono-Regular,monospace">${pk.type}</span></td>
            <td>${pk.widthMin.toFixed(3)}</td>
            <td>${Math.round(pk.area)}</td>
            <td>${Math.round(pk.height)}</td>
            <td>${(pk.area / totalArea * 100).toFixed(1)}%</td>
          </tr>`).join('') : '<tr><td colspan="7" style="text-align:center;color:var(--muted)">No peaks passed the current reject thresholds.</td></tr>'}
      </tbody>`;

    const { ctx, w, h } = setupCanvas(integCanvas);
    const left = 44, right = w - 14, top = 16, bottom = h - 28;
    const pw = right - left, ph = bottom - top;
    const yMax = Math.max(40, ...ys) * 1.14;
    const X = (t) => left + (t / T) * pw;
    const Y = (y) => bottom - 10 - (y / yMax) * (ph - 10);

    ctx.clearRect(0, 0, w, h);
    ctx.font = '11px system-ui'; ctx.strokeStyle = '#e2e8f0'; ctx.fillStyle = '#64748b'; ctx.lineWidth = 1;
    for (let t = 0; t <= T; t += 2) {
      ctx.beginPath(); ctx.moveTo(X(t), top); ctx.lineTo(X(t), bottom); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(String(t), X(t), bottom + 14);
    }
    ctx.fillText('Time (min)', left + pw / 2, h - 1);

    // Timed Event: Integration OFF shaded band (0–2.5 min).
    if (intOffFront) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.fillRect(X(0), top, X(2.5) - X(0), bottom - top);
      ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([3, 3]); ctx.beginPath();
      ctx.moveTo(X(2.5), top); ctx.lineTo(X(2.5), bottom); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#475569'; ctx.font = '600 10px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('Int. OFF', (X(0) + X(2.5)) / 2, top + 11);
    }

    // Rejected finds: faint tick under axis.
    ctx.fillStyle = '#94a3b8';
    for (const pk of found) if (!pk.accepted) ctx.fillRect(X(pk.tR) - 1, bottom - 7, 2, 7);

    // Integrated peaks: shaded with baseline, drop lines, or tangent skim lines.
    for (const pk of good) {
      const x0 = X(pk.startI * DT), x1 = X(pk.endI * DT);
      const baseAt = (j) => pk.isSkim
        ? pk.bY0 + (pk.bY1 - pk.bY0) * (j - pk.startI) / Math.max(1, pk.endI - pk.startI)
        : pk.gy0 + (pk.gy1 - pk.gy0) * (j - pk.gStartI) / Math.max(1, pk.gEndI - pk.gStartI);

      ctx.fillStyle = pk.isSkim ? 'rgba(217, 119, 6, 0.30)' : 'rgba(13, 148, 136, 0.25)';
      ctx.beginPath();
      ctx.moveTo(x0, Y(baseAt(pk.startI)));
      for (let j = pk.startI; j <= pk.endI; j++) ctx.lineTo(X(j * DT), Y(ys[j]));
      ctx.lineTo(x1, Y(baseAt(pk.endI)));
      ctx.closePath();
      ctx.fill();

      // Baseline / tangent line stroke.
      ctx.strokeStyle = pk.isSkim ? '#d97706' : '#0d9488';
      ctx.lineWidth = pk.isSkim ? 2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(x0, Y(baseAt(pk.startI)));
      ctx.lineTo(x1, Y(baseAt(pk.endI)));
      ctx.stroke();

      // Vertical drop line at valley for BV/VB/VV peaks.
      if (!pk.isSkim && pk.startType === 'V') {
        ctx.strokeStyle = '#ea580c'; ctx.setLineDash([3, 2]); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x0, Y(smooth[pk.startI])); ctx.lineTo(x0, Y(baseAt(pk.startI))); ctx.stroke();
        ctx.setLineDash([]);
      }

      // Start/end tick marks on baseline.
      ctx.strokeStyle = pk.isSkim ? '#d97706' : '#0d9488'; ctx.lineWidth = 1.4;
      for (const [x, yVal] of [[x0, baseAt(pk.startI)], [x1, baseAt(pk.endI)]]) {
        ctx.beginPath(); ctx.moveTo(x, Y(yVal) - 5); ctx.lineTo(x, Y(yVal) + 5); ctx.stroke();
      }
    }

    // Main trace.
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.5; ctx.beginPath();
    ys.forEach((y, i) => { const xx = X(i * DT); i ? ctx.lineTo(xx, Y(y)) : ctx.moveTo(xx, Y(y)); });
    ctx.stroke();

    // Label top peaks with time + ChemStation Type code.
    ctx.fillStyle = '#0f766e'; ctx.font = '600 10.5px system-ui'; ctx.textAlign = 'center';
    for (const pk of [...good].sort((p, q) => q.height - p.height).slice(0, 8)) {
      haloText(ctx, `${pk.tR.toFixed(1)} (${pk.type})`, X(pk.tR), Math.max(top + 10, Y(ys[pk.maxI]) - 7));
    }
  }

  viewSeg.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-view]'); if (!b) return;
    activeView = b.dataset.view;
    for (const x of viewSeg.querySelectorAll('button')) {
      const on = x === b;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', String(on));
    }
    renderMap();
    renderInfo();
  });

  csMap.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-item]'); if (!b) return;
    for (const sec of SECTIONS) {
      const hit = sec.items.find((x) => x.id === b.dataset.item);
      if (hit) { activeItem = hit; break; }
    }
    for (const x of csMap.querySelectorAll('.cs-item')) {
      const on = x === b;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', String(on));
    }
    renderInfo();
  });

  el.querySelector('#pwEl').addEventListener('input', (e) => { peakWidth = Number(e.target.value); drawInteg(); });
  el.querySelector('#slopeEl').addEventListener('input', (e) => { slopeSens = Number(e.target.value); drawInteg(); });
  el.querySelector('#areaEl').addEventListener('input', (e) => { areaReject = Number(e.target.value); drawInteg(); });
  el.querySelector('#heightEl').addEventListener('input', (e) => { heightReject = Number(e.target.value); drawInteg(); });
  el.querySelector('#intOffEl').addEventListener('change', (e) => { intOffFront = e.target.checked; drawInteg(); });

  valleySeg.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-val]'); if (!b) return;
    tangentSkim = b.dataset.val === 'tangent';
    for (const x of valleySeg.querySelectorAll('button')) {
      const on = x === b;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', String(on));
    }
    drawInteg();
  });

  el.querySelector('#autoIntBtn').addEventListener('click', () => {
    // Estimate baseline noise from quiet region (0.1–1.2 min) and set clean initial events.
    const quiet = ys.slice(Math.round(0.1 / DT), Math.round(1.2 / DT));
    const noiseRange = Math.max(...quiet) - Math.min(...quiet);
    peakWidth = 0.05;
    slopeSens = Math.min(120, Math.max(25, Math.round((noiseRange * 10) / 5) * 5));
    areaReject = 35;
    heightReject = Math.max(4, Math.round(noiseRange * 1.1));
    intOffFront = true;
    el.querySelector('#pwEl').value = peakWidth;
    el.querySelector('#slopeEl').value = slopeSens;
    el.querySelector('#areaEl').value = areaReject;
    el.querySelector('#heightEl').value = heightReject;
    el.querySelector('#intOffEl').checked = true;
    autoNote = `<b>Auto Integrate:</b> measured ~${noiseRange.toFixed(1)} mAU baseline noise in the quiet start region, set Peak Width to <b>${peakWidth.toFixed(2)} min</b>, Slope Sensitivity to <b>${slopeSens} mAU/min</b>, Area Reject to <b>${areaReject}</b>, and turned <b>Integration OFF</b> across the solvent front.`;
    drawInteg();
  });

  const onResize = () => drawInteg();
  window.addEventListener('resize', onResize);
  renderMap();
  renderInfo();
  drawInteg();
  return () => window.removeEventListener('resize', onResize);
}
