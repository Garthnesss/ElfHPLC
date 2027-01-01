// Plain-language definitions. main.js adds a "Words on this page" section under each module's intro.
const TERMS = {
  c18: ['C18', 'The coating on the packing beads: chains of 18 carbon atoms. They are oily, so oily (“greasy”) molecules like to sit on them.'],
  rp: ['Reversed-phase', 'The most common kind of HPLC: an oily coating (C18) and a watery liquid. Greasier molecules stay longer.'],
  mobile: ['Mobile phase (eluent)', 'The liquid pumped through the column: water or buffer mixed with an organic solvent.'],
  acn: ['ACN / MeOH', 'Acetonitrile and methanol, the two usual organic solvents. More of either pushes molecules off the C18 sooner.'],
  t0: ['Dead time t₀', 'How long a molecule that never sticks takes to pass through the column. Nothing can come out earlier.'],
  k: ['Retention factor k', 'Time stuck divided by time moving. k = 1 means half the time stuck; k = 4 means 4 parts stuck to 1 part moving, or 80%.'],
  tr: ['Retention time tR', 'When a peak’s top reaches the detector, counted from the injection.'],
  plates: ['Plates N', 'A score for how narrow a column keeps its peaks. Picture the column cut into thin slices, with each slice sorting the molecules once more: more slices, sharper peaks.'],
  vd: ['Van Deemter curve', 'A plot of peak spreading against flow. Its lowest point is the flow that gives the sharpest peaks.'],
  iso: ['Isocratic / gradient', 'Isocratic keeps the solvent mix fixed for the whole run. A gradient raises the organic solvent as the run goes on.'],
  rs: ['Resolution Rs', 'How well two neighboring peaks are separated. 1.5 or more means the signal returns to baseline between them.'],
  pka: ['pKa', 'The pH where half of a compound’s molecules carry a charge. An acid is charged above its pKa, a base below it. Charged molecules prefer water, so they stick less.'],
  buffer: ['Buffer', 'Salts or acids added to the water to hold its pH steady.'],
  frit: ['Frit', 'A fine metal filter at each end of the column. It holds the beads in and is the first thing dirt blocks.'],
  bead: ['Porous silica', 'The packing: tiny glass-like beads full of holes. Almost all of the C18 sits on the walls of those holes, called pores.'],
  grating: ['Grating', 'A mirror with very fine grooves that fans light out by wavelength, like a rainbow. Turning it picks the wavelength.'],
  slit: ['Slit', 'A narrow opening that lets only one thin slice of that fan of light through.'],
  rotor: ['Injection valve', 'A turning disc that switches the measured sample into the high-pressure flow without stopping the pump.'],
  valve: ['Check valve', 'A one-way valve in the pump head. If it sticks, liquid slips backward and the pressure ripples.'],
  silanol: ['Silanols', 'Bare Si–OH spots on the silica that the C18 does not cover. Basic (positively charged) molecules cling to them.'],
  endcap: ['Endcapped', 'A column treated to cover most of its leftover silanols.'],
  void: ['Void', 'An empty gap at the column inlet where the packing has settled.'],
  front: ['Fronting / tailing', 'A lopsided peak: fronting leans out early, tailing drags on late.'],
  ghost: ['Ghost peak', 'A peak that does not belong to the sample you just injected.'],
  beer: ['Beer–Lambert law', 'Twice the concentration absorbs twice as much. This is why peak area can be turned into an amount.'],
  eps: ['ε (molar absorptivity)', 'How strongly a compound absorbs light at one wavelength.'],
  lmax: ['λmax', 'The wavelength at the top of a compound’s main absorption band.'],
  au: ['AU and %T', 'Absorbance units, and the percent of light that gets through. 1 AU means 10% gets through, 2 AU means 1%.'],
  cutoff: ['UV cutoff', 'The wavelength below which a solvent itself blocks most of the light.'],
  dad: ['DAD / VWD', 'Diode-array detector (records many wavelengths at once) and variable-wavelength detector (records one).'],
  bw: ['Bandwidth', 'How wide a slice of wavelengths the detector averages into one signal.'],
  std: ['Standard', 'A sample whose concentration you already know, used to turn area into concentration.'],
  loq: ['LOQ', 'Limit of quantitation: the smallest amount you can measure reliably.'],
  colvol: ['Column volume', 'The liquid that fits in the packed column, about 1.6 mL for 150 × 4.6 mm.'],
  dwell: ['Dwell volume', 'The volume between the pump’s mixing point and the column inlet. A gradient reaches the column delayed by dwell volume ÷ flow rate.'],
  guard: ['Guard column', 'A short, inexpensive cartridge before the analytical column that traps dirt and strongly retained junk before it ruins the main column.'],
  tf: ['Tailing factor Tf', 'USP measure of peak symmetry at 5% height (W₀.₀₅ / 2f). 1.0 is symmetric; > 1.5 means tailing, < 1.0 means fronting.'],
  overload: ['Mass vs. volume overload', 'Too much injection volume widens early peaks; too much analyte mass saturates the C18 sites, fronting the peak into a shark’s-fin shape.'],
  dewet: ['Dewetting (phase collapse)', 'In 100% water on standard C18, water’s surface tension pushes liquid out of the oily pores, collapsing retention until you re-wet with pure organic.'],
  backflush: ['Reverse flush', 'Flipping a column backward (disconnected from the detector) at half flow with buffer-free solvent to push trapped particles off the inlet frit.'],
  carryover: ['Carryover', 'Trace sample from one injection riding into the next run on the needle exterior, needle seat, or valve rotor seal.'],
  resptime: ['Response time / data rate', 'The detector’s electronic noise filter and sampling rate (Hz), set via Peakwidth in VWD/DAD Signals to capture 15–20 points across your narrowest peak.'],
  posttime: ['Posttime', 'Hold time after Stoptime ends so the pump flushes 5–10 column volumes of starting solvent to re-equilibrate a gradient column before the next injection.'],
  bcodes: ['Baseline codes (BB/BV/VB/VV)', 'ChemStation’s two-letter peak start/end codes: B = Baseline, V = Valley drop line, T = Tangent skim, and M = Manual integration.'],
  tangent: ['Tangent skim', 'Drawing a sloped tangent baseline under a minor rider peak on a large peak’s tail instead of a vertical drop line, giving a more accurate area.'],
  bracket: ['Bracketing', 'Running calibration standards before and after a block of unknowns so ChemStation averages both to cancel slow instrument drift.'],
  istd: ['ISTD (Internal standard)', 'A fixed amount of reference compound added to every standard and unknown so area ratios cancel out injection drift and evaporation.'],
  masterda: ['Master Method vs. DA.M', 'Your *.M Master Method is the template on disk; each acquired .D run keeps its own DA.M copy so editing a Master Method does not alter old data until reprocessed.'],
};

const PAGES = {
  separation: ['c18', 'bead', 'frit', 'mobile', 'acn', 'k', 't0'],
  column: ['c18', 'bead', 'plates', 'vd', 'mobile'],
  simulator: ['rp', 'c18', 'mobile', 'acn', 'iso', 'dwell', 'tr', 't0', 'k', 'plates', 'rs', 'pka', 'overload'],
  instrument: ['mobile', 'c18', 'buffer', 'frit', 'guard', 'valve', 'rotor', 'void', 'silanol', 'dad', 'cutoff'],
  calibration: ['std', 'istd', 'bracket', 'beer', 'eps', 'loq'],
  bench: ['mobile', 'acn', 'frit', 'guard', 'iso', 'colvol', 'dwell', 'posttime', 'front'],
  troubleshooting: ['frit', 'guard', 'backflush', 'valve', 'void', 'front', 'tf', 'overload', 'dewet', 'silanol', 'endcap', 'ghost', 'carryover', 'pka', 'buffer', 'cutoff', 'iso'],
  chemstation: ['mobile', 'acn', 'iso', 'dwell', 'posttime', 'dad', 'bw', 'resptime', 'eps', 'cutoff', 'bcodes', 'tangent', 'istd', 'bracket', 'masterda', 'loq', 'colvol', 'carryover'],
  flowcell: ['grating', 'slit', 'beer', 'eps', 'lmax', 'au', 'cutoff'],
};

export function mountGlossary(el, page) {
  const lead = el.querySelector('.lead');
  if (!PAGES[page] || !lead) return;
  const box = document.createElement('details');
  box.className = 'words';
  box.innerHTML = `<summary>Words on this page</summary><dl>${PAGES[page]
    .map((id) => `<div><dt>${TERMS[id][0]}</dt><dd>${TERMS[id][1]}</dd></div>`).join('')}</dl>`;
  lead.after(box);
}
