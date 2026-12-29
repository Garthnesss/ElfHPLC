import { DEFAULTS } from './chem.js';

export const QUIZZES = {
  separation: [
    {
      id: 'sep1',
      prompt: 'If you raise % organic (ACN) from 40% to 60%, what happens to k and retention time?',
      choices: [
        { id: 'a', label: 'Both k and retention time drop sharply', correct: true },
        { id: 'b', label: 'k drops, but dead time t₀ drops even faster' },
        { id: 'c', label: 'Retention time increases because the solvent is thicker' },
      ],
      explain: 'More organic solvent makes the mobile phase greasier, so analytes spend less time stuck on C18 (lower k) and elute sooner. Dead time t₀ stays constant at fixed flow.',
      checkSim: {
        before: { ...DEFAULTS, mode: 'isocratic', pctB: 40 },
        after: { ...DEFAULTS, mode: 'isocratic', pctB: 60 },
        describe: (a, b) => {
          const ca = a.peaks.find((p) => p.compound.id === 'caff');
          const cb = b.peaks.find((p) => p.compound.id === 'caff');
          return `Caffeine k: ${ca.k.toFixed(2)} → ${cb.k.toFixed(2)} (tR ${ca.tR.toFixed(2)} → ${cb.tR.toFixed(2)} min)`;
        },
      },
    },
    {
      id: 'sep2',
      prompt: 'While a molecule is NOT stuck to C18 (moving in the mobile phase), how fast does it travel?',
      choices: [
        { id: 'a', label: 'Smaller molecules travel faster than big ones' },
        { id: 'b', label: 'Every compound travels at the exact same solvent speed', correct: true },
        { id: 'c', label: 'Greasy molecules move slower even while dissolved' },
      ],
      explain: 'Every dissolved molecule rides the same flowing solvent stream. Separation happens only because different compounds spend different fractions of time paused on the C18 stationary phase.',
    },
    {
      id: 'sep3',
      prompt: 'A compound has k = 4. What fraction of its time in the column is it stuck to C18?',
      choices: [
        { id: 'a', label: '25% of the time' },
        { id: 'b', label: '80% of the time', correct: true },
        { id: 'c', label: '40% of the time' },
      ],
      explain: 'Time stuck : time moving = k : 1. So fraction stuck = k / (1 + k) = 4 / 5 = 80%.',
    },
    {
      id: 'sep4',
      prompt: 'Why do molecules of the exact same compound spread into a peak instead of exiting as a single spike?',
      choices: [
        { id: 'a', label: 'Each molecule takes a slightly different random number of stops and flow paths', correct: true },
        { id: 'b', label: 'The UV lamp flickers' },
        { id: 'c', label: 'The pump slows down mid-peak' },
      ],
      explain: 'Random adsorption/desorption events and varied flow paths around packing beads cause molecules of the same compound to drift slightly apart.',
    },
    {
      id: 'sep5',
      prompt: 'If k = 0 for a compound, when does it reach the detector?',
      choices: [
        { id: 'a', label: 'At t = 0 min' },
        { id: 'b', label: 'At the dead time t₀', correct: true },
        { id: 'c', label: 'It never leaves the column' },
      ],
      explain: 'tR = t₀(1 + k). When k = 0, the molecule never sticks to C18 and exits with the unretained solvent front at t₀.',
    },
  ],

  column: [
    {
      id: 'col1',
      prompt: 'You switch from a 5 µm column to a 1.8 µm column at the same flow rate. What happens to backpressure?',
      choices: [
        { id: 'a', label: 'It rises ~2.8× (proportional to 1/dp)' },
        { id: 'b', label: 'It rises ~7.7× (proportional to 1/dp²)', correct: true },
        { id: 'c', label: 'It stays the same because column length didn’t change' },
      ],
      explain: 'Pressure scales with 1/dp², so (5 / 1.8)² ≈ 7.7× higher backpressure — which is why sub-2 µm columns require UHPLC pumps.',
      checkSim: {
        before: { ...DEFAULTS, mode: 'isocratic', pctB: 50, dp: 5 }, // same method as the page
        after: { ...DEFAULTS, mode: 'isocratic', pctB: 50, dp: 1.8 },
        describe: (a, b) => `Pressure: ${Math.round(a.pressure)} → ${Math.round(b.pressure)} bar · Plates N: ${Math.round(a.N).toLocaleString()} → ${Math.round(b.N).toLocaleString()}`,
      },
    },
    {
      id: 'col2',
      prompt: 'On the van Deemter curve, why do peaks get wider at VERY LOW flow rates?',
      choices: [
        { id: 'a', label: 'Longitudinal diffusion (B/u): molecules wander apart while waiting in the column', correct: true },
        { id: 'b', label: 'Mass transfer lag (C·u) inside the pores' },
        { id: 'c', label: 'High backpressure crushes the beads' },
      ],
      explain: 'At very low flow, molecules spend a long time in the column and diffuse axially along the tube (the blue B/u term).',
    },
    {
      id: 'col3',
      prompt: 'Why do smaller particles flatten the right side (C·u term) of the van Deemter curve?',
      choices: [
        { id: 'a', label: 'Molecules have much shorter diffusion distances into and out of pores', correct: true },
        { id: 'b', label: 'Smaller particles have no pores' },
        { id: 'c', label: 'Smaller particles heat up the solvent' },
      ],
      explain: 'Diffusion time scales with radius squared (dp²). Smaller beads mean faster pore mass transfer, so you can run faster without smearing peaks.',
    },
    {
      id: 'col4',
      prompt: 'Most of the C18 stationary phase surface area lives:',
      choices: [
        { id: 'a', label: 'On the smooth outside skin of each silica bead' },
        { id: 'b', label: 'Deep inside the nanometer-scale pores of the silica beads', correct: true },
        { id: 'c', label: 'On the stainless-steel column wall' },
      ],
      explain: 'Porous silica packs huge surface area inside its ~10 nm pores, so analytes must diffuse in and out of pores to interact with C18.',
    },
    {
      id: 'col5',
      prompt: 'In an isocratic run, doubling column length (150 mm → 300 mm) at the same flow rate gives:',
      choices: [
        { id: 'a', label: '2× plates, 2× pressure, and ~1.4× (√2) more resolution', correct: true },
        { id: 'b', label: '2× resolution and half the pressure' },
        { id: 'c', label: '4× plates and 4× pressure' },
      ],
      explain: 'Plates N and pressure ΔP scale linearly with length L, while resolution scales with √N (so √2 ≈ 1.41×). In a gradient you only get this if you make the gradient longer too.',
    },
  ],

  simulator: [
    {
      id: 'sim1',
      prompt: 'Predict: you raise mobile phase pH from 2.5 to 5.5. Which peaks jump much earlier?',
      choices: [
        { id: 'a', label: 'All five peaks jump earlier together' },
        { id: 'b', label: 'Only Aspirin (pKa 3.5) and Ibuprofen (pKa 4.4) jump earlier', correct: true },
        { id: 'c', label: 'Only Caffeine and Acetaminophen jump earlier' },
      ],
      explain: 'Aspirin and ibuprofen are weak acids that ionize above their pKa. Charged molecules prefer water and barely stick to C18, while neutral compounds ignore pH.',
      checkSim: {
        before: { ...DEFAULTS, pH: 2.5 },
        after: { ...DEFAULTS, pH: 5.5 },
        describe: (a, b) => {
          const aspA = a.peaks.find((p) => p.compound.id === 'asp');
          const aspB = b.peaks.find((p) => p.compound.id === 'asp');
          const caffA = a.peaks.find((p) => p.compound.id === 'caff');
          const caffB = b.peaks.find((p) => p.compound.id === 'caff');
          return `Aspirin tR: ${aspA.tR.toFixed(2)} → ${aspB.tR.toFixed(2)} min · Caffeine tR: ${caffA.tR.toFixed(2)} → ${caffB.tR.toFixed(2)} min`;
        },
      },
    },
    {
      id: 'sim2',
      prompt: 'Predict: you switch organic solvent B from Acetonitrile to Methanol at the same %B.',
      choices: [
        { id: 'a', label: 'Peaks elute later and backpressure rises', correct: true },
        { id: 'b', label: 'Peaks elute earlier and backpressure drops' },
        { id: 'c', label: 'Nothing changes except UV wavelength' },
      ],
      explain: 'Methanol is a weaker reversed-phase eluent than ACN (longer retention) and forms thicker, more viscous mixtures with water (higher pressure).',
      checkSim: {
        before: { ...DEFAULTS, solvent: 'ACN' },
        after: { ...DEFAULTS, solvent: 'MeOH' },
        describe: (a, b) => {
          const ca = a.peaks.find((p) => p.compound.id === 'caff');
          const cb = b.peaks.find((p) => p.compound.id === 'caff');
          return `Caffeine tR: ${ca.tR.toFixed(2)} → ${cb.tR.toFixed(2)} min · Peak pressure: ${Math.round(a.pressure)} → ${Math.round(b.pressure)} bar`;
        },
      },
    },
    {
      id: 'sim3',
      prompt: 'Predict: you raise column oven temperature from 30 °C to 60 °C.',
      choices: [
        { id: 'a', label: 'Pressure drops and peaks elute earlier', correct: true },
        { id: 'b', label: 'Pressure rises and peaks elute later' },
        { id: 'c', label: 'Peak areas double' },
      ],
      explain: 'Hotter solvent has lower viscosity (lower pressure) and molecules escape C18 more easily (shorter retention).',
      checkSim: {
        before: { ...DEFAULTS, temp: 30 },
        after: { ...DEFAULTS, temp: 60 },
        describe: (a, b) => `Pressure: ${Math.round(a.pressure)} → ${Math.round(b.pressure)} bar · Ibuprofen tR: ${a.peaks[4].tR.toFixed(2)} → ${b.peaks[4].tR.toFixed(2)} min`,
      },
    },
    {
      id: 'sim4',
      prompt: 'Predict: you cut injection volume from 20 µL down to 5 µL.',
      choices: [
        { id: 'a', label: 'Peak areas drop 4×, and early peaks get slightly narrower', correct: true },
        { id: 'b', label: 'Retention times drop 4×' },
        { id: 'c', label: 'Backpressure drops 4×' },
      ],
      explain: 'Peak area is proportional to mass injected (volume × conc). A smaller starting plug also reduces extra-column band broadening on early peaks.',
    },
    {
      id: 'sim5',
      prompt: 'What does a resolution of Rs ≥ 1.5 between two adjacent peaks mean?',
      choices: [
        { id: 'a', label: 'Baseline separation (~99.7% resolved)', correct: true },
        { id: 'b', label: 'The peaks are completely co-eluting' },
        { id: 'c', label: 'The second peak is 1.5× taller' },
      ],
      explain: 'Rs = 1.5 means peak centers are 6σ apart (assuming equal width), returning the signal cleanly to baseline between peaks.',
    },
  ],

  instrument: [
    {
      id: 'inst1',
      prompt: 'Where in the HPLC flow path does pressure drop back to ~1 bar, causing dissolved air to form bubbles?',
      choices: [
        { id: 'a', label: 'Inside the pump head' },
        { id: 'b', label: 'Inside the UV detector flow cell (after the column)', correct: true },
        { id: 'c', label: 'Inside the solvent bottle' },
      ],
      explain: 'Pressure drops across the packed column bed down to near-ambient pressure at the detector cell, so undegassed air comes out of solution as spikes.',
    },
    {
      id: 'inst2',
      prompt: 'Why is the needle wash step in the autosampler especially important right after a high-concentration standard?',
      choices: [
        { id: 'a', label: 'To prevent trace sample carryover into the next blank or low standard', correct: true },
        { id: 'b', label: 'To cool down the column oven' },
        { id: 'c', label: 'To calibrate the UV lamp' },
      ],
      explain: 'Hydrophobic analytes stick to the needle exterior and valve rotor seal; without a strong wash they appear as a ghost peak in the next injection.',
    },
    {
      id: 'inst3',
      prompt: 'Why do gradient methods with Methanol climb in baseline absorbance at 202 nm?',
      choices: [
        { id: 'a', label: 'Methanol absorbs UV light below ~205 nm, so rising %MeOH lifts the background', correct: true },
        { id: 'b', label: 'The column oven heats the photodiode' },
        { id: 'c', label: 'The pump pistons wear out above 50% B' },
      ],
      explain: 'Every solvent has a UV cutoff. Methanol absorbs below ~205 nm, whereas acetonitrile stays transparent down to ~190 nm.',
    },
    {
      id: 'inst4',
      prompt: 'You see rhythmic sawtooth pressure drops every several seconds, in step with the pump strokes. Most likely cause?',
      choices: [
        { id: 'a', label: 'Air bubble in a pump head or a sticky check valve', correct: true },
        { id: 'b', label: 'Wrong detector wavelength' },
        { id: 'c', label: 'Column oven set 5 °C too high' },
      ],
      explain: 'Compressible air in a pump head (or a leaking check valve) causes each piston stroke to lose pressure momentarily, creating a periodic ripple.',
    },
    {
      id: 'inst5',
      prompt: 'Why does the column oven pre-heat incoming mobile phase before it hits the column packing?',
      choices: [
        { id: 'a', label: 'So radial temperature gradients don’t distort peak shape inside the column', correct: true },
        { id: 'b', label: 'To boil off acetonitrile' },
        { id: 'c', label: 'To increase mobile-phase viscosity' },
      ],
      explain: 'If cold solvent enters a hot column, the center flows slower/sticks more than the warmer walls, causing band distortion.',
    },
  ],
};
