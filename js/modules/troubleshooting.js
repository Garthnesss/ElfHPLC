import { COMPOUNDS, BASE_COMPOUND, DEFAULTS, simulate, signalAt, pressureAt, phiProgram } from '../chem.js';
import { setupCanvas, drawPeakLabels } from '../plot.js';
import { load, save } from '../store.js';

const STORAGE_KEY = 'elfhplc_troubleshooting_v1';
const BASE_METHOD = { ...DEFAULTS, runTime: 16 };

// 14 diagnostic scenarios generated live from js/chem.js.
const CARDS = [
  {
    id: 'temp-high',
    category: 'Retention',
    title: 'All peaks came out early — and pressure dropped',
    prompt: 'You run your standard 5-compound mix. Every peak elutes earlier than yesterday’s reference run (dashed grey), and column pressure is noticeably lower.',
    base: BASE_METHOD,
    makeFault: (base) => ({ ...base, temp: 50 }),
    choices: [
      {
        id: 'flow-high',
        label: 'Pump flow rate is set too high',
        why: 'Higher flow would make peaks elute earlier, but it would raise backpressure instead of lowering it.',
      },
      {
        id: 'temp-high',
        label: 'Column oven temperature is too high',
        correct: true,
        why: 'Warmer mobile phase has lower viscosity (so backpressure falls) and molecules spend less of their time on the C18 (sticking releases heat, so warmth works against it), shifting every peak earlier. With a fixed solvent mix that is roughly 1–2% per °C; in a gradient like this one it is less, because the rising solvent does most of the work.',
      },
      {
        id: 'ph-drift',
        label: 'Mobile phase pH drifted upward',
        why: 'A pH shift only moves ionizable compounds (aspirin and ibuprofen). Neutral compounds like acetaminophen and caffeine would stay put.',
      },
      {
        id: 'clogged-frit',
        label: 'Column inlet frit is partially clogged',
        why: 'A clogged frit raises backpressure without speeding up retention.',
      },
    ],
    fix: 'Check the column oven setpoint and actual temperature readback in ChemStation, and make sure the oven door is closed.',
  },
  {
    id: 'ph-drift',
    category: 'Retention',
    title: 'Only two peaks jumped way earlier',
    prompt: 'Acetaminophen, caffeine and methylparaben are right on time, but aspirin and ibuprofen suddenly shifted several minutes earlier.',
    base: BASE_METHOD,
    makeFault: (base) => ({ ...base, pH: 4.8 }),
    choices: [
      {
        id: 'ph-drift',
        label: 'Aqueous mobile phase (A) pH drifted upward',
        correct: true,
        why: 'Aspirin (pKa 3.5) and ibuprofen (pKa 4.4) are weak acids. When pH rises above their pKa, they lose a proton and become negatively charged, so they prefer the water and stop sticking to C18. The three neutral compounds barely notice.',
      },
      {
        id: 'more-b',
        label: 'Organic %B is higher than programmed',
        why: 'Extra organic solvent strengthens the mobile phase for every compound, shifting all five peaks earlier — not just the two acids.',
      },
      {
        id: 'temp-high',
        label: 'Column oven overheated',
        why: 'Higher temperature lowers pressure and shifts all five peaks earlier together.',
      },
      {
        id: 'leak',
        label: 'Pre-column fitting is leaking',
        why: 'A leak lowers flow through the column, shifting all peaks later and dropping pressure.',
      },
    ],
    fix: 'Measure the pH of bottle A and prepare fresh buffer. Small pH errors matter most near a compound’s pKa. This method’s pH 2.5 is only 1 unit from aspirin’s 3.5, so it needs a careful buffer; 1.5–2 units away is safer.',
  },
  {
    id: 'inlet-void',
    category: 'Peak shape',
    title: 'Every single peak has a matching twin shoulder',
    prompt: 'Pressure and retention times look normal, but all five peaks across the entire chromatogram are split into matching doublets.',
    base: BASE_METHOD,
    makeFault: (base) => ({ ...base, fault: { split: { offset: 0.16, ratio: 0.55 } } }),
    choices: [
      {
        id: 'strong-solvent',
        label: 'Sample was dissolved in 100% organic solvent',
        why: 'A too-strong sample solvent mainly distorts or splits early-eluting peaks. Late-eluting peaks refocus at the head of the column and stay sharp.',
      },
      {
        id: 'coelution',
        label: 'An unknown contaminant is co-eluting with one compound',
        why: 'A single contaminant would only distort one region of the chromatogram, not produce the exact same split shape on all five peaks.',
      },
      {
        id: 'void',
        label: 'Column inlet void or partially blocked inlet frit',
        correct: true,
        why: 'When packing settles at the head of the column (a void) or part of the frit plugs, the sample plug splits into two flow paths of slightly different speeds. Because every analyte passes through that same damaged inlet, every peak gets the same twin shoulder.',
      },
      {
        id: 'bubble-det',
        label: 'Air bubble trapped in the UV flow cell',
        why: 'Flow-cell bubbles produce razor-thin random spikes, not smooth, uniform shoulders on every analyte peak.',
      },
    ],
    fix: 'Try a gentle reverse flush only if the column manual allows it; otherwise replace the guard column or install a new analytical column.',
  },
  {
    id: 'strong-solvent',
    category: 'Peak shape',
    title: 'Only the earliest peak is fronted and misshapen',
    prompt: 'In this isocratic run (35% ACN, 50 µL injected), acetaminophen comes out badly fronted with a leading shoulder, while the later peaks look clean and symmetrical.',
    base: { ...BASE_METHOD, mode: 'isocratic', pctB: 35, runTime: 20, injVol: 50 },
    makeFault: (base) => ({ ...base, fault: { fronting: 1.5, earlyOnly: true, split: { offset: -0.13, ratio: 0.42, earlyOnly: true } } }),
    choices: [
      {
        id: 'void',
        label: 'Column inlet void',
        why: 'An inlet void splits every peak across the run, not just the first one.',
      },
      {
        id: 'strong-solvent',
        label: 'Sample dissolved in a stronger solvent than the mobile phase',
        correct: true,
        why: 'When the sample vial is 100% organic (stronger than the 35% ACN mobile phase), the injection plug temporarily blasts weakly retained early peaks forward before the solvent mixes and dilutes. Strongly retained later peaks still focus onto the C18.',
      },
      {
        id: 'dying-lamp',
        label: 'Deuterium UV lamp is nearing end of life',
        why: 'A weak lamp adds constant fuzzy noise across the whole baseline rather than fronting one early peak.',
      },
      {
        id: 'clogged-frit',
        label: 'Blocked outlet frit',
        why: 'A blocked frit raises system pressure; it does not selectively front only the earliest peak.',
      },
    ],
    fix: 'Dilute the sample in starting mobile phase (or a weaker water-rich mix), or reduce the injection volume.',
  },
  {
    id: 'clogged-frit',
    category: 'Pressure',
    title: 'Backpressure nearly doubled, but peaks are on time',
    prompt: 'The chromatogram looks completely normal and peaks elute right on schedule, yet system pressure jumped from ~76 bar to ~141 bar and sits steady.',
    base: BASE_METHOD,
    makeFault: (base) => ({ ...base, fault: { pressureMult: 1.85 } }),
    choices: [
      {
        id: 'clogged-frit',
        label: 'Blocked column inlet frit or inline filter',
        correct: true,
        why: 'Particles from unfiltered samples or microbial growth in aqueous buffer plug the tiny pores of the inlet frit. The pump works harder to push the same 1.0 mL/min through the restriction, so pressure climbs steadily while flow rate (and retention) stays normal.',
      },
      {
        id: 'pump-bubble',
        label: 'Air bubble trapped in the pump head',
        why: 'Air in a pump head is compressible, causing rhythmic pressure drops (ripples) and unstable flow, not steady high pressure.',
      },
      {
        id: 'meoh-swap',
        label: 'Bottle B was accidentally filled with methanol instead of ACN',
        why: 'Methanol does raise pressure (it is more viscous), but it is also a weaker solvent — so all peaks would shift noticeably later too.',
      },
      {
        id: 'leak',
        label: 'Loose fitting between pump and column',
        why: 'A leak releases pressure and drops it below normal.',
      },
    ],
    fix: 'Find the blockage by opening one connection at a time, from the detector back toward the pump. Each time, stop the pump and wait for the pressure to reach zero before loosening the fitting, then restart at low flow and see whether the pressure is still high. Wear eye protection. Replace the guard cartridge or inline filter, and filter samples through 0.22–0.45 µm syringe filters.',
  },
  {
    id: 'pump-bubble',
    category: 'Pressure',
    title: 'The pressure trace ripples',
    prompt: 'Look closely at the pressure trace: it dips and recovers every several seconds, in a repeating sawtooth all through the run.',
    base: BASE_METHOD,
    makeFault: (base) => ({ ...base, flow: 0.96, fault: { pressureRipple: { amp: 34, period: 0.2 } } }),
    choices: [
      {
        id: 'clogged-frit',
        label: 'Plugged column inlet frit',
        why: 'A clogged frit produces high, steady pressure, not periodic downward dips.',
      },
      {
        id: 'pump-bubble',
        label: 'Air bubble in the pump head or sticky check valve',
        correct: true,
        why: 'Liquid is nearly incompressible, but an air bubble compresses and expands with each piston stroke (or a sticky check valve lets solvent slip backward). Each stroke fails to deliver full pressure, creating a classic rhythmic ripple.',
      },
      {
        id: 'wrong-lambda',
        label: 'Detector wavelength set too low',
        why: 'Wavelength affects UV absorbance and baseline drift, never pump pressure.',
      },
      {
        id: 'oven-off',
        label: 'Column oven turned off',
        why: 'A cooler column raises pressure smoothly and steadily; it does not cause rapid sawtooth ripples.',
      },
    ],
    fix: 'Open the purge valve and prime the pump at high flow (3–5 mL/min) with degassed solvent. Check that the vacuum degasser is on and bottle inlet filters are submerged.',
  },
  {
    id: 'pre-column-leak',
    category: 'Pressure',
    title: 'Pressure dropped by 45% and every peak is late',
    prompt: 'The pump is still set to 1.0 mL/min, but backpressure fell from ~76 bar to ~42 bar and every single peak eluted much later than normal.',
    base: { ...BASE_METHOD, runTime: 20 },
    makeFault: (base) => ({ ...base, flow: 0.55 }),
    choices: [
      {
        id: 'temp-low',
        label: 'Column oven cooled down',
        why: 'Cooler solvent is thicker, which would raise pressure rather than lower it.',
      },
      {
        id: 'pre-column-leak',
        label: 'Leak at a fitting before the column',
        correct: true,
        why: 'Because solvent is escaping before it reaches the column, the column only receives ~0.55 mL/min instead of 1.0 mL/min. Lower flow through the column directly drops backpressure and increases dead time t₀, pushing every peak later. Peak areas grow too, because each band drifts through the detector more slowly.',
      },
      {
        id: 'too-much-b',
        label: 'Mobile phase has too much organic solvent',
        why: 'Higher % organic would make peaks elute earlier, not later.',
      },
      {
        id: 'worn-column',
        label: 'Stationary phase C18 chains have stripped off',
        why: 'Lost C18 phase reduces retention (peaks come out earlier) and does not cut pressure in half.',
      },
    ],
    fix: 'Inspect every fitting from the pump outlet through the autosampler to the column inlet for dampness or salt crust, and snug or replace the ferrule.',
  },
  {
    id: 'tailing-silanols',
    category: 'Peak shape',
    title: 'Only the basic drug drags a long tail',
    prompt: 'This sample also contains amitriptyline, a basic drug, and the buffer is at pH 4.5. Pressure and retention are normal and the other peaks are sharp, but amitriptyline has a steep front and a long trailing tail.',
    base: { ...BASE_METHOD, pH: 4.5, compounds: [...COMPOUNDS, BASE_COMPOUND] },
    makeFault: (base) => ({ ...base, fault: { tailing: 3.2, tailingFilter: 'base' } }),
    choices: [
      {
        id: 'tailing',
        label: 'Secondary silanol interactions on an aging column',
        correct: true,
        why: 'As a C18 column ages (especially at high pH or high temperature), C18 chains hydrolyze and expose silanols (Si–OH) on the silica. Many of these carry a negative charge at this pH. Amitriptyline carries a positive charge, so some of its molecules cling to them and let go slowly, which drags out the back of the peak. Neutral and acidic compounds are not attracted, so they stay sharp.',
      },
      {
        id: 'bubble-det',
        label: 'Air bubbles passing through the UV flow cell',
        why: 'Bubbles in the detector cause narrow vertical spikes, not a smooth tail on one compound.',
      },
      {
        id: 'wrong-lambda',
        label: 'Detector wavelength set to 280 nm',
        why: 'Changing wavelength scales peak heights up or down, but does not distort their shape.',
      },
      {
        id: 'low-flow',
        label: 'Flow rate set to 0.5 mL/min',
        why: 'Lower flow shifts all peaks later and halves pressure; it does not make one peak tail at its normal retention time.',
      },
    ],
    fix: 'Try a fresh column, or a well-endcapped C18 made for basic compounds. Lowering the pH to about 2.5–3 also helps, because most silanols lose their charge there. Keep mobile phase pH within the column’s rated range (typically pH 2–8 for standard silica).',
  },
  {
    id: 'flow-cell-spikes',
    category: 'Baseline',
    title: 'Razor-thin spikes across the chromatogram',
    prompt: 'Pressure is rock steady and all five peaks elute normally, but several needle-sharp spikes shoot up out of the baseline.',
    base: BASE_METHOD,
    makeFault: (base) => ({
      ...base,
      fault: {
        spikes: [
          { t: 2.8, height: 190, width: 0.025 },
          { t: 6.8, height: 155, width: 0.02 },
          { t: 11.4, height: 220, width: 0.03 },
        ],
      },
    }),
    choices: [
      {
        id: 'carryover',
        label: 'Sample carryover from the previous injection',
        why: 'Carryover peaks travel through the column, so they have normal chromatographic widths and appear at known analyte retention times.',
      },
      {
        id: 'dying-lamp',
        label: 'Aging UV lamp',
        why: 'A failing lamp raises continuous fuzzy noise across the entire baseline, not isolated tall vertical spikes.',
      },
      {
        id: 'flow-cell-bubbles',
        label: 'Air bubbles passing through the UV flow cell',
        correct: true,
        why: 'Dissolved gas comes out of solution at the low-pressure detector outlet and forms tiny bubbles. When a bubble crosses the UV light beam, it scatters light away from the photodiode for a fraction of a second, registering as a razor-thin absorbance spike.',
      },
      {
        id: 'inlet-void',
        label: 'Column inlet void',
        why: 'An inlet void splits actual analyte peaks into doublets; it does not create spikes on flat baseline.',
      },
    ],
    fix: 'Check that the degasser is working, degas fresh mobile phases, and ensure a small backpressure restrictor is on the detector outlet line to keep gas dissolved in the cell.',
  },
  {
    id: 'needle-carryover',
    category: 'Ghost peaks',
    title: 'A small ibuprofen peak in a pure blank vial',
    prompt: 'Right after running a concentrated standard, you inject a blank vial of mobile phase. No peaks should appear — yet a small, normal-width peak shows up right where ibuprofen elutes.',
    base: BASE_METHOD,
    showRef: false,
    makeFault: (base, refSim) => {
      const ibu = refSim.peaks.find((q) => q.compound.id === 'ibu');
      return {
        ...base,
        fault: {
          blankRun: true,
          ghostPeaks: [{ tR: ibu.tR, sigma: ibu.sigma, height: ibu.height * 0.14 }],
        },
      };
    },
    choices: [
      {
        id: 'carryover',
        label: 'Autosampler needle or valve carryover',
        correct: true,
        why: 'Sticky, hydrophobic compounds like ibuprofen cling to the outside of the injection needle or inside the rotor seal. If the needle wash is skipped or uses too weak a solvent, a trace rides into the next blank injection and elutes at ibuprofen’s exact retention time and width.',
      },
      {
        id: 'flow-cell-bubble',
        label: 'Air bubble in the UV flow cell',
        why: 'An air bubble makes a razor-thin spike at a random time, not a smooth Gaussian peak matching ibuprofen’s exact retention time and peak width.',
      },
      {
        id: 'uv-cutoff',
        label: 'Mobile phase absorbing UV light',
        why: 'Solvent UV absorption creates a smooth rising baseline during the gradient, not a discrete peak.',
      },
      {
        id: 'clogged-frit',
        label: 'Plugged inlet frit',
        why: 'A plugged frit raises pressure; it does not inject ibuprofen into a blank.',
      },
    ],
    fix: 'Enable or lengthen the needle wash in ChemStation using a strong organic wash solvent (e.g., 80–100% ACN or IPA/water), and inspect the injection valve rotor seal if carryover persists.',
  },
  {
    id: 'late-eluter-ghost',
    category: 'Ghost peaks',
    title: 'An unusually wide mystery peak in the middle of the run',
    prompt: 'All five expected peaks are present and sharp, plus an extra mystery peak at ~6.8 min that is noticeably much wider than the neighboring peaks around it.',
    base: BASE_METHOD,
    makeFault: (base) => ({
      ...base,
      fault: {
        ghostPeaks: [{ tR: 6.8, sigma: 0.42, height: 55 }],
      },
    }),
    choices: [
      {
        id: 'needle-carryover',
        label: 'Autosampler carryover of caffeine from the previous vial',
        why: 'Caffeine injected at t = 0 would elute at caffeine’s retention time with the same narrow peak width as the real caffeine peak.',
      },
      {
        id: 'late-eluter',
        label: 'Late-eluting compound left on the column from the previous run',
        correct: true,
        why: 'Peak width grows with total time spent traveling through the column. A peak that is far wider than its neighbors did not start with this injection — it was still creeping down the column from an earlier run whose stop time or high-%B flush was too short.',
      },
      {
        id: 'bubble',
        label: 'Air bubble in the detector cell',
        why: 'Detector bubbles create spikes much narrower than real peaks, never extra-wide Gaussian peaks.',
      },
      {
        id: 'ph-drift',
        label: 'Mobile phase pH drifted',
        why: 'A pH drift moves existing acidic peaks; it cannot create a sixth, extra-wide peak.',
      },
    ],
    fix: 'Add a high-%B wash step (e.g., 95% ACN for 3–5 min) at the end of your gradient before re-equilibrating, so strongly retained junk leaves before the next sample starts.',
  },
  {
    id: 'baseline-drift-uv',
    category: 'Baseline',
    title: 'Baseline climbs smoothly right along with the gradient',
    prompt: 'You switched to methanol (B) and set the detector to 202 nm to catch weak absorbers. Now the baseline climbs by hundreds of mAU in lockstep with the dashed % organic curve.',
    base: { ...BASE_METHOD, solvent: 'MeOH', lambda: 254, runTime: 20 },
    makeFault: (base) => ({ ...base, solvent: 'MeOH', lambda: 202 }),
    choices: [
      {
        id: 'dying-lamp',
        label: 'Failing deuterium lamp',
        why: 'A failing lamp causes high-frequency random noise across the whole run, not a smooth ramp that mirrors the %B gradient.',
      },
      {
        id: 'uv-cutoff',
        label: 'Solvent UV absorption near methanol’s cutoff wavelength',
        correct: true,
        why: 'At its 205 nm cutoff, 1 cm of methanol already blocks 90% of the light, and it still absorbs noticeably 25 nm above that (acetonitrile’s cutoff is ~190 nm). As the gradient increases % methanol in the flow cell, background absorbance rises right along with %B.',
      },
      {
        id: 'leak',
        label: 'Pre-column fitting leak',
        why: 'A leak drops backpressure and delays peaks; it does not make the baseline climb with %B.',
      },
      {
        id: 'bubbles',
        label: 'Undegassed mobile phase',
        why: 'Dissolved air causes sharp spikes and pressure ripples, not a smooth, reproducible baseline slope.',
      },
    ],
    fix: 'Use acetonitrile instead of methanol when working below 210 nm, or move at least 25 nm above methanol’s 205 nm cutoff (about 230 nm or higher).',
  },
  {
    id: 'noisy-lamp',
    category: 'Baseline',
    title: 'Fuzzy, high-frequency baseline noise hiding small peaks',
    prompt: 'Pressure is steady and retention times are spot on, but the entire baseline is covered in rapid fuzz from start to finish.',
    base: BASE_METHOD,
    makeFault: (base) => ({ ...base, fault: { noise: 18 } }),
    choices: [
      {
        id: 'pump-bubble',
        label: 'Air bubble in the pump head',
        why: 'An air bubble in the pump shows up first as rhythmic ripples on the pressure trace.',
      },
      {
        id: 'dying-lamp',
        label: 'Aging UV lamp (low lamp energy) or dirty flow cell windows',
        correct: true,
        why: 'When a deuterium lamp ages (often past 1,500–2,000 hours) or flow cell windows get fouled, far less light reaches the photodiode. The detector has to amplify a tiny signal, which boosts random electronic and shot noise across the entire run.',
      },
      {
        id: 'uv-cutoff',
        label: 'Solvent absorbing UV during the gradient',
        why: 'Solvent absorption produces a smooth baseline climb that tracks %B, not constant fuzz starting at t = 0.',
      },
      {
        id: 'strong-solvent',
        label: 'Sample dissolved in 100% organic',
        why: 'Sample solvent mismatch distorts early peak shapes, not the empty baseline.',
      },
    ],
    fix: 'Check lamp hours and run the lamp intensity test in ChemStation diagnostics. (The holmium oxide test is for wavelength accuracy, not noise.) Flush the flow cell or replace the deuterium lamp.',
  },
  {
    id: 'dead-volume',
    category: 'Peak shape',
    title: 'All peaks are about twice as wide and half as tall — pressure unchanged',
    prompt: 'The system was serviced this morning. Pressure, retention times and peak areas are practically unchanged, yet every peak is wide and low.',
    base: BASE_METHOD,
    makeFault: (base) => ({ ...base, fault: { postColumnVol: 50 } }), // µL of spreading (σ), about what a wide-bore tube adds
    choices: [
      {
        id: 'half-inj',
        label: 'Injection volume was cut in half',
        why: 'Halving injection volume cuts peak areas in half and actually keeps early peaks slightly sharper, not twice as wide.',
      },
      {
        id: 'dead-volume',
        label: 'Dead volume after the column (tubing too wide, or a badly seated fitting)',
        correct: true,
        why: 'Oversized tubing or a ferrule that leaves a gap at the port acts like a tiny mixing chamber. The column delivered sharp bands, but they spread out again on the way to the detector, so every peak gets wider and lower with the same area. In a gradient like this one, the place matters: spreading before the column is mostly undone, because the weak starting solvent parks each compound in a narrow band at the column inlet. In an isocratic run, dead volume on either side hurts, and the early, narrow peaks suffer most.',
      },
      {
        id: 'temp-high',
        label: 'Column oven set too hot',
        why: 'A hotter column lowers pressure and makes peaks elute earlier and sharper, not wider.',
      },
      {
        id: 'more-b',
        label: 'Mobile phase % organic is too high',
        why: 'Higher % organic shifts all peaks earlier instead of keeping retention times identical.',
      },
    ],
    fix: 'Use narrow-bore tubing (0.12–0.17 mm ID), as short as practical, between injector, column and detector, and reseat fittings flush against the port.',
  },
];

function loadProgress() {
  const { answered } = load(STORAGE_KEY);
  return { answered: Object.fromEntries(Object.entries(answered || {}).filter(([, a]) => a && typeof a === 'object')) };
}
const saveProgress = (prog) => save(STORAGE_KEY, prog);

// The right answer takes each position in turn, so a position never gives it away.
function ordered(card) {
  const rest = card.choices.filter((c) => !c.correct);
  rest.splice([2, 0, 3, 1][CARDS.indexOf(card) % 4], 0, card.choices.find((c) => c.correct));
  return rest;
}

export function cardScore() {
  const got = CARDS.map((c) => loadProgress().answered[c.id]).filter(Boolean);
  return { total: CARDS.length, answered: got.length, right: got.filter((a) => a.correct).length };
}

export function mount(el) {
  let progress = loadProgress();
  let filter = 'all'; // 'all' | 'unanswered' | 'missed'
  let currentId = CARDS[0].id;
  let heldId = null; // a card just answered stays put until the learner moves on, whatever the filter
  let showRef = true;

  el.innerHTML = `
    <h1>Troubleshooting</h1>
    <p class="question">What causes high pressure, tailing, fronting, ghost peaks, drift and shifting retention?</p>
    <p class="lead">Each card is a real-world symptom generated from the HPLC model. Compare the dark chromatogram and pressure trace to the normal reference (dashed grey), pick the cause, and read why it fits — and why the others don’t.</p>
    <div class="panel ts-bar">
      <div class="ts-score" id="score"></div>
      <div class="btn-row" style="margin-top:0">
        <div class="seg" id="filterSeg">
          <button data-f="all" class="on">All (${CARDS.length})</button>
          <button data-f="unanswered">Unanswered</button>
          <button data-f="missed">Missed</button>
        </div>
        <button class="btn" id="resetProg">Reset score</button>
      </div>
    </div>
    <div class="ts-pills" id="pills"></div>
    <div id="cardHost"></div>
    <details class="math">
      <summary>Show the troubleshooting checklist &amp; math</summary>
      <p><b>1. Check pressure first:</b> <span class="eq">ΔP ∝ F · η · L / (d<sub>p</sub>² · ID²)</span>. Steady high pressure points to a blockage (frit/filter); steady low pressure + late peaks points to a leak; rhythmic ripples point to air in the pump head or a sticky check valve.</p>
      <p><b>2. Check retention times:</b> if <i>all</i> peaks shift together, look at flow, % organic, or temperature (~1–2% per °C). If only <i>acids or bases</i> move while neutral peaks stay put, look at mobile phase pH relative to pKa.</p>
      <p><b>3. Check peak shape:</b> uniform splitting on all peaks → inlet void; distortion only on early peaks → strong sample solvent; tailing (USP tailing factor <span class="eq">T<sub>f</sub> = W<sub>0.05</sub> / (2f) &gt; 1.5</span>) on basic compounds → silanol interactions; broad peaks with unchanged area &amp; retention → dead volume, usually between column and detector.</p>
      <p><b>4. Check the baseline &amp; blanks:</b> razor-thin spikes → flow-cell bubbles; constant fuzz → aging UV lamp; smooth ramp tracking %B → solvent UV cutoff; extra peak in a blank at an analyte’s exact t<sub>R</sub> → needle carryover; extra-wide mystery peak → late eluter from the previous run.</p>
    </details>`;

  const scoreEl = el.querySelector('#score');
  const pillsEl = el.querySelector('#pills');
  const hostEl = el.querySelector('#cardHost');
  const filterSeg = el.querySelector('#filterSeg');

  function visibleCards() {
    if (filter === 'unanswered') return CARDS.filter((c) => c.id === heldId || !progress.answered[c.id]);
    if (filter === 'missed') return CARDS.filter((c) => c.id === heldId || progress.answered[c.id] && !progress.answered[c.id].correct);
    return CARDS;
  }

  function renderHeader() {
    const entries = Object.values(progress.answered);
    const total = CARDS.length;
    const done = entries.length;
    const correct = entries.filter((e) => e.correct).length;
    const pct = done ? Math.round((correct / done) * 100) : 0;
    scoreEl.innerHTML = `<b>Score: ${correct} / ${total}</b> <span class="hint">(${done} answered${done ? ` · ${pct}% right` : ''})</span>
      <div class="ts-progress"><div style="width:${Math.round((done / total) * 100)}%"></div></div>`;

    const list = visibleCards();
    const unCount = CARDS.filter((c) => !progress.answered[c.id]).length;
    const missCount = CARDS.filter((c) => progress.answered[c.id] && !progress.answered[c.id].correct).length;
    filterSeg.querySelector('[data-f="unanswered"]').textContent = `Unanswered (${unCount})`;
    filterSeg.querySelector('[data-f="missed"]').textContent = `Missed (${missCount})`;

    pillsEl.innerHTML = list.map((c) => {
      const idx = CARDS.indexOf(c) + 1;
      const ans = progress.answered[c.id];
      const cls = ['ts-pill', c.id === currentId ? 'active' : '', ans ? (ans.correct ? 'ok' : 'bad') : ''].filter(Boolean).join(' ');
      return `<button class="${cls}" data-id="${c.id}" title="${c.title}">${idx}${ans ? (ans.correct ? ' ✓' : ' ✗') : ''}</button>`;
    }).join('');
  }

  function drawTraces(card, refSim, faultSim) {
    const chromCanvas = hostEl.querySelector('#chrom');
    const pressCanvas = hostEl.querySelector('#press');
    if (!chromCanvas || !pressCanvas) return;

    // 1. Chromatogram canvas.
    {
      const { ctx, w, h } = setupCanvas(chromCanvas);
      const left = 48, right = w - 42, top = 14, bottom = h - 30;
      const plotW = right - left, plotH = bottom - top;
      const T = faultSim.params.runTime;
      const n = 750;
      const faultYs = [], refYs = [];
      let yMin = 0, yMax = 25;
      for (let i = 0; i <= n; i++) {
        const t = (i / n) * T;
        const fy = signalAt(faultSim, t);
        faultYs.push(fy);
        yMin = Math.min(yMin, fy);
        yMax = Math.max(yMax, fy);
        if (showRef && card.showRef !== false) {
          const ry = signalAt(refSim, t);
          refYs.push(ry);
          yMax = Math.max(yMax, ry);
        }
      }
      yMax *= 1.12;
      yMin = Math.min(0, yMin - 5);
      const X = (t) => left + (t / T) * plotW;
      const Y = (y) => bottom - ((y - yMin) / (yMax - yMin)) * plotH;

      ctx.clearRect(0, 0, w, h);
      ctx.font = '11px system-ui';
      ctx.strokeStyle = '#e5e7eb'; ctx.fillStyle = '#6b7280'; ctx.lineWidth = 1;
      const tStep = T <= 12 ? 2 : 2;
      for (let t = 0; t <= T + 1e-9; t += tStep) {
        ctx.beginPath(); ctx.moveTo(X(t), top); ctx.lineTo(X(t), bottom); ctx.stroke();
        ctx.textAlign = 'center'; ctx.fillText(String(t), X(t), bottom + 14);
      }
      ctx.fillText('Time (min)', left + plotW / 2, h - 2);
      ctx.save(); ctx.translate(12, top + plotH / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText(`UV ${faultSim.params.lambda} nm (mAU)`, 0, 0); ctx.restore();
      ctx.textAlign = 'right';
      const yStep = niceStep((yMax - yMin) / 4);
      for (let y = 0; y <= yMax; y += yStep) {
        ctx.fillText(String(Math.round(y)), left - 6, Y(y) + 4);
      }

      // Dashed %B gradient overlay if gradient mode.
      if (faultSim.params.mode === 'gradient') {
        ctx.strokeStyle = '#cbd5e1'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath();
        for (let i = 0; i <= 150; i++) {
          const t = (i / 150) * T;
          const phi = phiProgram(faultSim.params, t - faultSim.geo.t0);
          const yy = bottom - phi * plotH;
          i ? ctx.lineTo(X(t), yy) : ctx.moveTo(X(t), yy);
        }
        ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#64748b'; ctx.textAlign = 'left';
        for (const v of [0, 50, 100]) ctx.fillText(v + '%', right + 4, bottom - (v / 100) * plotH + 4);
      }

      // Reference (normal run) overlay.
      if (showRef && card.showRef !== false && refYs.length) {
        ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.4; ctx.beginPath();
        refYs.forEach((y, i) => { const xx = X((i / n) * T); i ? ctx.lineTo(xx, Y(y)) : ctx.moveTo(xx, Y(y)); });
        ctx.stroke(); ctx.setLineDash([]);
      }

      // Soft gradient fill under faulty chromatogram trace.
      const cGrad = ctx.createLinearGradient(0, top, 0, bottom);
      cGrad.addColorStop(0, 'rgba(15, 23, 42, 0.14)');
      cGrad.addColorStop(1, 'rgba(15, 23, 42, 0.01)');
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.moveTo(X(0), bottom);
      faultYs.forEach((y, i) => ctx.lineTo(X((i / n) * T), Y(y)));
      ctx.lineTo(X(T), bottom);
      ctx.fill();

      // Faulty chromatogram trace.
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.9; ctx.beginPath();
      faultYs.forEach((y, i) => { const xx = X((i / n) * T); i ? ctx.lineTo(xx, Y(y)) : ctx.moveTo(xx, Y(y)); });
      ctx.stroke();

      // Label peaks cleanly inside bounds with horizontal/vertical collision stagger.
      if (!faultSim.fault?.blankRun) {
        ctx.font = '600 10.5px system-ui';
        drawPeakLabels(ctx, faultSim.sorted.filter((pk) => pk.eluted).map((pk) => ({
          text: pk.compound.name, x: X(pk.tR), y: Y(signalAt(faultSim, pk.tR)), color: pk.compound.ink,
        })), { left, right, top });
      } else if (faultSim.fault?.ghostPeaks) {
        ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#c2410c';
        for (const gp of faultSim.fault.ghostPeaks) {
          const lx = Math.min(right - 45, Math.max(left + 45, X(gp.tR)));
          ctx.fillText('Unexpected peak', lx, Math.max(top + 12, Y(gp.height) - 8));
        }
      }
    }

    // 2. Pressure trace canvas.
    {
      const { ctx, w, h } = setupCanvas(pressCanvas);
      const left = 48, right = w - 42, top = 12, bottom = h - 24;
      const plotW = right - left, plotH = bottom - top;
      const T = faultSim.params.runTime;
      const n = 1600; // enough points to draw every pump stroke
      const faultPs = [], refPs = [];
      let pMax = 140;
      for (let i = 0; i <= n; i++) {
        const t = (i / n) * T;
        const fp = pressureAt(faultSim, t);
        const rp = pressureAt(refSim, t);
        faultPs.push(fp); refPs.push(rp);
        pMax = Math.max(pMax, fp, rp);
      }
      pMax = Math.ceil((pMax * 1.15) / 20) * 20;
      const X = (t) => left + (t / T) * plotW;
      const Y = (bar) => bottom - (bar / pMax) * plotH;

      ctx.clearRect(0, 0, w, h);
      ctx.font = '11px system-ui';
      ctx.strokeStyle = '#e5e7eb'; ctx.fillStyle = '#6b7280'; ctx.lineWidth = 1;
      for (let p = 0; p <= pMax; p += niceStep(pMax / 3)) {
        ctx.beginPath(); ctx.moveTo(left, Y(p)); ctx.lineTo(right, Y(p)); ctx.stroke();
        ctx.textAlign = 'right'; ctx.fillText(String(Math.round(p)), left - 6, Y(p) + 4);
      }
      ctx.save(); ctx.translate(12, top + plotH / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('Pressure (bar)', 0, 0); ctx.restore();

      // Reference pressure.
      if (showRef) {
        ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.3; ctx.beginPath();
        refPs.forEach((p, i) => { const xx = X((i / n) * T); i ? ctx.lineTo(xx, Y(p)) : ctx.moveTo(xx, Y(p)); });
        ctx.stroke(); ctx.setLineDash([]);
      }

      // Soft fill + actual pressure trace.
      const pGrad = ctx.createLinearGradient(0, top, 0, bottom);
      pGrad.addColorStop(0, 'rgba(37, 99, 235, 0.22)');
      pGrad.addColorStop(1, 'rgba(37, 99, 235, 0.02)');
      ctx.fillStyle = pGrad;
      ctx.beginPath(); ctx.moveTo(X(0), bottom);
      faultPs.forEach((p, i) => ctx.lineTo(X((i / n) * T), Y(p)));
      ctx.lineTo(X(T), bottom); ctx.fill();

      ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 1.9; ctx.beginPath();
      faultPs.forEach((p, i) => { const xx = X((i / n) * T); i ? ctx.lineTo(xx, Y(p)) : ctx.moveTo(xx, Y(p)); });
      ctx.stroke();
    }
  }

  let activeSims = null;

  function renderCard() {
    renderHeader();
    const list = visibleCards();
    if (!list.length) {
      activeSims = null;
      hostEl.innerHTML = `<div class="panel"><p>${filter === 'unanswered' ? 'You have answered every card.' : 'No missed cards.'} <button class="btn" id="showAll">Show all cards</button></p></div>`;
      hostEl.querySelector('#showAll').addEventListener('click', () => { filter = 'all'; syncFilterUI(); renderCard(); });
      return;
    }
    if (!list.some((c) => c.id === currentId)) currentId = list[0].id;
    const card = list.find((c) => c.id === currentId);
    const idxInList = list.indexOf(card);
    const cardNum = CARDS.indexOf(card) + 1;

    const refSim = simulate(card.base);
    const faultParams = card.makeFault(card.base, refSim);
    const faultSim = simulate(faultParams);
    activeSims = { card, refSim, faultSim };

    const ans = progress.answered[card.id] || null;
    const pDiff = Math.round(faultSim.pressure - refSim.pressure);
    const pLabel = Math.abs(pDiff) <= 5 ? 'Normal' : pDiff > 0 ? `+${pDiff} bar vs normal` : `${pDiff} bar vs normal`;
    const pClass = Math.abs(pDiff) > 15 || faultSim.fault?.pressureRipple ? 'bad' : 'ok';

    const correctChoice = card.choices.find((c) => c.correct);
    const wrongChoices = card.choices.filter((c) => !c.correct);

    hostEl.innerHTML = `
      <div class="grid lab side">
        <div class="panel">
          <div class="ts-head">
            <span class="tag" style="margin-top:0">Card ${cardNum} of ${CARDS.length} · ${card.category}</span>
            ${card.showRef !== false ? `<label class="ts-toggle"><input type="checkbox" id="refToggle" ${showRef ? 'checked' : ''}> Show normal reference (dashed)</label>` : ''}
          </div>
          <h2 style="margin-top:8px">${card.title}</h2>
          <p class="hint" style="margin-top:0">${card.prompt}</p>
          <canvas class="plot" id="chrom" role="img" aria-label="Chromatogram for this card, with the normal run dashed" style="height:260px"></canvas>
          <canvas class="plot" id="press" role="img" aria-label="Pressure trace for this card" style="height:110px;margin-top:4px"></canvas>
          <div class="stats">
            <div class="stat ${pClass}"><div class="k">Peak pressure (${faultSim.fault?.pressureRipple ? 'rippling' : pLabel})</div><div class="v">${Math.round(faultSim.pressure)} bar</div></div>
            <div class="stat"><div class="k">Normal pressure</div><div class="v">${Math.round(refSim.pressure)} bar</div></div>
            <div class="stat"><div class="k">Method</div><div class="v" style="font-size:14px">${faultSim.params.mode === 'gradient' ? `${faultSim.params.gradStart}–${faultSim.params.gradEnd}% ${faultSim.params.solvent}` : `${faultSim.params.pctB}% ${faultSim.params.solvent} iso`} · ${faultSim.params.lambda} nm</div></div>
          </div>
        </div>
        <div class="panel">
          <h3>What is the most likely cause?</h3>
          <div class="ts-choices" id="choices">
            ${ordered(card).map((ch, i) => {
              const letter = String.fromCharCode(65 + i);
              let cls = 'ts-choice';
              if (ans) {
                if (ch.correct) cls += ' right';
                else if (ch.id === ans.choiceId) cls += ' wrong';
              }
              return `<button class="${cls}" data-ch="${ch.id}" ${ans ? 'disabled' : ''}>
                <span class="ts-letter">${letter}</span>
                <span>${ch.label}</span>
              </button>`;
            }).join('')}
          </div>
          ${ans ? `
            <div class="why" id="verdict" tabindex="-1">
              <b>${ans.correct ? 'Correct.' : 'Not quite.'} Why (${correctChoice.label}):</b> ${correctChoice.why}
              <p style="margin:8px 0 0"><b>In the lab:</b> ${card.fix}</p>
            </div>
            <div class="ts-others">
              <div class="label">Why the other choices don’t fit</div>
              ${wrongChoices.map((w) => `<p><b>${w.label}:</b> ${w.why}</p>`).join('')}
            </div>
          ` : `<p class="hint" style="margin-top:12px">Pick an answer to see the physical explanation and why the other choices do not match this trace.</p>`}
          <div class="btn-row" style="margin-top:16px;justify-content:space-between">
            <button class="btn" id="prevCard" ${idxInList === 0 ? 'disabled' : ''}>← Previous</button>
            <button class="btn primary" id="nextCard">${idxInList < list.length - 1 ? 'Next card →' : 'Back to first'}</button>
          </div>
        </div>
      </div>`;

    drawTraces(card, refSim, faultSim);

    const refToggle = hostEl.querySelector('#refToggle');
    if (refToggle) {
      refToggle.addEventListener('change', (e) => {
        showRef = e.target.checked;
        drawTraces(card, refSim, faultSim);
      });
    }

    hostEl.querySelector('#choices').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-ch]');
      if (!btn || progress.answered[card.id]) return;
      const choiceId = btn.dataset.ch;
      const picked = card.choices.find((c) => c.id === choiceId);
      progress = loadProgress(); // another tab may have answered something since
      progress.answered[card.id] = { choiceId, correct: Boolean(picked?.correct) };
      saveProgress(progress);
      heldId = card.id;
      renderCard();
      hostEl.querySelector('#verdict')?.focus({ preventScroll: true });
    });

    hostEl.querySelector('#prevCard').addEventListener('click', () => {
      heldId = null;
      if (idxInList > 0) { currentId = list[idxInList - 1].id; renderCard(); }
    });
    hostEl.querySelector('#nextCard').addEventListener('click', () => {
      const nextIdx = idxInList < list.length - 1 ? idxInList + 1 : 0;
      heldId = null;
      currentId = list[nextIdx].id;
      renderCard();
    });
  }

  function syncFilterUI() {
    for (const b of filterSeg.querySelectorAll('button')) b.classList.toggle('on', b.dataset.f === filter);
  }

  filterSeg.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-f]');
    if (!b) return;
    heldId = null;
    filter = b.dataset.f;
    syncFilterUI();
    renderCard();
  });

  pillsEl.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-id]');
    if (!b) return;
    heldId = null;
    currentId = b.dataset.id;
    renderCard();
  });

  el.querySelector('#resetProg').addEventListener('click', () => {
    progress = { answered: {} };
    saveProgress(progress);
    filter = 'all';
    syncFilterUI();
    currentId = CARDS[0].id;
    renderCard();
  });

  const onResize = () => {
    if (activeSims) drawTraces(activeSims.card, activeSims.refSim, activeSims.faultSim);
  };
  window.addEventListener('resize', onResize);

  renderCard();

  return () => {
    window.removeEventListener('resize', onResize);
  };
}

function niceStep(x) {
  if (x <= 0 || !isFinite(x)) return 10;
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  const m = x / e;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e;
}
