import { DEFAULTS } from './chem.js';

// no: why that answer is wrong, shown to whoever picks it.
export const QUIZZES = {
  separation: [
    {
      id: 'sep1',
      prompt: 'If you raise % organic (ACN) from 40% to 60%, what happens to k and retention time?',
      choices: [
        { id: 'a', label: 'Both k and retention time drop sharply', correct: true },
        { id: 'b', label: 'k drops, but t₀ drops too, so the spacing stays the same', no: 't₀ depends only on flow and column volume.' },
        { id: 'c', label: 'Retention time rises, because the new mix is thicker', no: 'Thickness changes pressure, not how long molecules stick.' },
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
        { id: 'a', label: 'Small molecules move fastest, because they diffuse faster', no: 'Diffusion spreads a band; it does not carry it along.' },
        { id: 'b', label: 'Every compound moves at the solvent’s own speed', correct: true },
        { id: 'c', label: 'Greasy molecules drag behind even while they are dissolved', no: 'Greasy molecules are late because they stop more often, not because they swim slower.' },
      ],
      explain: 'Every dissolved molecule rides the same flowing solvent stream. Separation happens only because different compounds spend different fractions of time paused on the C18 stationary phase.',
    },
    {
      id: 'sep3',
      prompt: 'A compound has k = 4. What fraction of its time in the column is it stuck to C18?',
      choices: [
        { id: 'a', label: '25%, because it is one part in four', no: 'k = 4 is a ratio of stuck to moving, not one part in four.' },
        { id: 'b', label: '80%, four parts in five', correct: true },
        { id: 'c', label: '40%, ten times k', no: 'k is not a tenth of a percentage.' },
      ],
      explain: 'Time stuck : time moving = k : 1. So fraction stuck = k / (1 + k) = 4 / 5 = 80%.',
    },
    {
      id: 'sep4',
      prompt: 'Why do molecules of the exact same compound spread into a peak instead of exiting as a single spike?',
      choices: [
        { id: 'a', label: 'Each molecule makes a random number of stops and takes its own path', correct: true },
        { id: 'b', label: 'The detector smears a sharp band while it measures it', no: 'A detector adds a little width, but the band is already wide when it leaves the column.' },
        { id: 'c', label: 'The pump slows and speeds up while the peak passes', no: 'A steady pump still gives peaks with width.' },
      ],
      explain: 'Random adsorption/desorption events and varied flow paths around packing beads cause molecules of the same compound to drift slightly apart.',
    },
    {
      id: 'sep5',
      prompt: 'If k = 0 for a compound, when does it reach the detector?',
      choices: [
        { id: 'a', label: 'At 0 minutes, as soon as it is injected', no: 'Even a molecule that never sticks must travel the length of the column.' },
        { id: 'b', label: 'At the dead time t₀, with the solvent front', correct: true },
        { id: 'c', label: 'Never, because nothing pushes it along', no: 'The solvent carries it; sticking is what holds molecules back.' },
      ],
      explain: 'tR = t₀(1 + k). When k = 0, the molecule never sticks to C18 and exits with the unretained solvent front at t₀.',
    },
  ],

  column: [
    {
      id: 'col1',
      prompt: 'You switch from a 5 µm column to a 1.8 µm column at the same flow rate. What happens to backpressure?',
      choices: [
        { id: 'a', label: 'It rises about 2.8 times (as 1/dp)', no: 'That would be right if pressure followed 1/dp, but gaps get narrower in both directions.' },
        { id: 'b', label: 'It rises about 7.7 times (as 1/dp²)', correct: true },
        { id: 'c', label: 'It stays the same, because length and flow did not change', no: 'The gaps between the beads did change.' },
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
        { id: 'a', label: 'Diffusion (B/u): molecules wander apart while they wait', correct: true },
        { id: 'b', label: 'Pore lag (C·u): molecules cannot leave the pores in time', no: 'Pore lag is the problem at high flow; slow flow gives molecules plenty of time.' },
        { id: 'c', label: 'Path differences (A): slow liquid takes more routes', no: 'The A term is about the packing and hardly changes with flow.' },
      ],
      explain: 'At very low flow, molecules spend a long time in the column and diffuse axially along the tube (the blue B/u term).',
    },
    {
      id: 'col3',
      prompt: 'Why do smaller particles flatten the right side (C·u term) of the van Deemter curve?',
      choices: [
        { id: 'a', label: 'The trip into and out of a pore is much shorter', correct: true },
        { id: 'b', label: 'Small particles have no pores, so nothing can lag', no: 'They are porous too, and nearly all their surface is inside.' },
        { id: 'c', label: 'Small particles warm the solvent, which speeds up diffusion', no: 'Friction does warm it a little, but the short trip is what flattens the curve.' },
      ],
      explain: 'Diffusion time scales with radius squared (dp²). Smaller beads mean faster pore mass transfer, so you can run faster without smearing peaks.',
    },
    {
      id: 'col4',
      prompt: 'Most of the C18 stationary phase surface area lives:',
      choices: [
        { id: 'a', label: 'On the outside skin of each bead, where the solvent flows past', no: 'The outside is well under 1% of the surface.' },
        { id: 'b', label: 'Inside the beads, on the walls of nanometer-wide pores', correct: true },
        { id: 'c', label: 'On the steel wall, which is polished and coated as well', no: 'The wall only holds the packing.' },
      ],
      explain: 'Porous silica packs huge surface area inside its ~10 nm pores, so analytes must diffuse in and out of pores to interact with C18.',
    },
    {
      id: 'col5',
      prompt: 'In an isocratic run, doubling column length (150 mm → 300 mm) at the same flow rate gives:',
      choices: [
        { id: 'a', label: '2× plates, 2× pressure, 1.4× resolution', correct: true },
        { id: 'b', label: '2× plates, 2× pressure, 2× resolution', no: 'Resolution follows the square root of plates.' },
        { id: 'c', label: '4× plates, 4× pressure, 2× resolution', no: 'Plates and pressure follow length directly, not its square.' },
      ],
      explain: 'Plates N and pressure ΔP scale linearly with length L, while resolution scales with √N (so √2 ≈ 1.41×). In a gradient you only get this if you make the gradient longer too.',
    },
  ],

  simulator: [
    {
      id: 'sim1',
      prompt: 'Predict: you raise mobile phase pH from 2.5 to 5.5. Which peaks jump much earlier?',
      choices: [
        { id: 'a', label: 'All five, because the C18 coating changes with pH', no: 'The C18 has no charge to change; the molecules do.' },
        { id: 'b', label: 'Aspirin (pKa 3.5) and ibuprofen (pKa 4.4)', correct: true },
        { id: 'c', label: 'Caffeine and acetaminophen, the least greasy two', no: 'They carry no charge in this pH range, so pH does not touch them.' },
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
        { id: 'a', label: 'Peaks come out later and pressure rises', correct: true },
        { id: 'b', label: 'Peaks come out earlier and pressure rises', no: 'Methanol is the weaker of the two solvents, so molecules stay longer.' },
        { id: 'c', label: 'Peaks come out later and pressure falls', no: 'Methanol and water together are thicker than either alone.' },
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
        { id: 'a', label: 'Pressure drops and peaks come out earlier', correct: true },
        { id: 'b', label: 'Pressure rises, because hot liquid expands', no: 'The liquid gets much thinner, and that matters far more.' },
        { id: 'c', label: 'Pressure drops and peaks come out later', no: 'Heat makes molecules let go of the C18 sooner.' },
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
        { id: 'a', label: 'Areas fall 4×, and early peaks get slightly narrower', correct: true },
        { id: 'b', label: 'Areas fall 4×, and every peak comes out 4× sooner', no: 'Volume injected does not change how strongly molecules stick.' },
        { id: 'c', label: 'Areas stay the same, because the concentration did not change', no: 'Area counts how much was injected: volume times concentration.' },
      ],
      explain: 'Peak area is proportional to mass injected (volume × conc). A smaller starting plug also reduces extra-column band broadening on early peaks.',
    },
    {
      id: 'sim5',
      prompt: 'What does a resolution of Rs ≥ 1.5 between two adjacent peaks mean?',
      choices: [
        { id: 'a', label: 'The signal returns to baseline between them', correct: true },
        { id: 'b', label: 'The peaks touch at half their height', no: 'That is nearer Rs = 0.6.' },
        { id: 'c', label: 'The second peak takes 1.5 times as long to come out', no: 'That compares retention times. Rs compares the gap with the widths.' },
      ],
      explain: 'Rs = 1.5 means peak centers are 6σ apart (assuming equal width), returning the signal cleanly to baseline between peaks.',
    },
  ],

  instrument: [
    {
      id: 'inst1',
      prompt: 'Where in the HPLC flow path does pressure drop back to ~1 bar, causing dissolved air to form bubbles?',
      choices: [
        { id: 'a', label: 'In the pump head, while the piston pulls back', no: 'A bubble there causes pressure ripples, but the big drop is across the column.' },
        { id: 'b', label: 'In the detector’s flow cell, after the column', correct: true },
        { id: 'c', label: 'In the bottle, where the solvent meets the air', no: 'That is where air gets in, not where it comes back out.' },
      ],
      explain: 'Pressure drops across the packed column bed down to near-ambient pressure at the detector cell, so undegassed air comes out of solution as spikes.',
    },
    {
      id: 'inst2',
      prompt: 'Why is the needle wash step in the autosampler especially important right after a high-concentration standard?',
      choices: [
        { id: 'a', label: 'To keep traces of it out of the next vial’s run', correct: true },
        { id: 'b', label: 'To cool the needle before it enters the next vial', no: 'Temperature is not the issue.' },
        { id: 'c', label: 'To dilute the next sample to the right strength', no: 'A wash must never change the next sample.' },
      ],
      explain: 'Hydrophobic analytes cling to the outside of the injection needle; without a strong wash vial they ride into the next run as a carryover peak. (If carryover persists even with a strong wash, suspect the needle seat or valve rotor seal.)',
    },
    {
      id: 'inst3',
      prompt: 'Why do gradient methods with Methanol climb in baseline absorbance at 202 nm?',
      choices: [
        { id: 'a', label: 'Methanol itself absorbs at 202 nm, and there is more of it each minute', correct: true },
        { id: 'b', label: 'The lamp drifts brighter as it warms up during the run', no: 'That would drift in every run, not follow %B.' },
        { id: 'c', label: 'The peaks grow wider and merge into the baseline', no: 'The climb is there in a blank run too.' },
      ],
      explain: 'At methanol’s ~205 nm UV cutoff, 1 cm of pure solvent already blocks 90% of the light, and it still absorbs noticeably ~25 nm above that (around 230 nm). Acetonitrile’s cutoff is ~190 nm, so it stays much cleaner at low UV.',
    },
    {
      id: 'inst4',
      prompt: 'You see rhythmic pressure dips that repeat every several seconds, all through the run. Most likely cause?',
      choices: [
        { id: 'a', label: 'An air bubble in the pump head, or a sticky check valve', correct: true },
        { id: 'b', label: 'A frit that is slowly filling with dirt', no: 'That raises the pressure steadily. It does not come and go.' },
        { id: 'c', label: 'The oven switching its heater on and off', no: 'The oven reacts over minutes, not seconds.' },
      ],
      explain: 'Compressible air in a pump head (or a leaking check valve) causes each piston stroke to lose pressure momentarily, creating a periodic ripple.',
    },
    {
      id: 'inst5',
      prompt: 'Why does the column oven pre-heat incoming mobile phase before it hits the column packing?',
      choices: [
        { id: 'a', label: 'So the liquid at the center and at the wall is equally warm', correct: true },
        { id: 'b', label: 'So any dissolved air boils off before the column', no: 'The degasser removes air; bubbles in the column would be a problem.' },
        { id: 'c', label: 'So the solvent gets thicker and holds the bands together', no: 'Warm solvent is thinner.' },
      ],
      explain: 'If cold solvent enters a hot column, the center flows slower/sticks more than the warmer walls, causing band distortion.',
    },
  ],
};
