<!-- Blind review, round 2, 2026-12-30, of commit 9e7affd. Unedited reviewer report. Pictures were temporary and are not kept. -->

## What I looked at
**Used:**
- All ten pages at 1440x900, all six simulator presets, and the simulator sliders at their ends.
- All 20 quiz questions and all 14 troubleshooting cards, once each, with right and wrong answers.
- Two of the three challenges completed, plus calibration, the bench tabs and the integration playground.
- `chem.js`, re-run by hand for t0, k, Rs, plates, pressure and baselines.

**Not covered:** phone widths, other browsers, and most 3D camera views. On Column I tried only 1.8 and 5 µm in the page. I did not run the filter animation.

**Sources:** Agilent's PDFs returned 403. [M] means from memory; the rest I checked.

## Findings

**1. Major: ChemStation, Signal wavelength; Troubleshooting card 12.**
- The page says "Stay above the mobile phase UV cutoff (… MeOH ~205 nm) to avoid a climbing gradient baseline". The card's fix is "~210+ nm".
- The app disproves this. Its own simulator climbs 442 mAU at 210 nm and 367 mAU at 212 nm. It is still 176 at 220 and 70 at 230.
- Cutoff is where 1 cm of solvent already absorbs 1 AU. Right advice: stay about 25–30 nm above it for methanol gradients, or use ACN.
- `meoh212.png`, `chemstation.png`

**2. Major: Flow cell, caffeine at 320 nm.**
- It shows "ε at 320 nm vs main band 27%" and 0.23 AU. Caffeine has essentially no absorbance above about 300 nm (Thermo application note, via search summary), so this should be ~0%.
- At 254 nm it shows 80%, although caffeine's real minimum is near 245 nm.
- The cause is one 28 nm-wide Gaussian for every compound. It also feeds the simulator.
- `fc320.png`

**3. Major: Calibration, "Area vs height".**
- "…or injection volume widens the peak, peak height drops… Total area stays constant because the same number of molecules still crossed the detector."
- More volume means more molecules. In the simulator, 10→80 µL takes acetaminophen area from 571 to 4,568 and height from 160 to 921.
- Remove injection volume from that sentence.
- `area.png`, `preset-big-inj.png`

**4. Major: Habits, Equilibrate gradient.**
- The text says "the first peaks" elute earlier. The picture moves methylparaben most (9.44→6.49 min), against 4.05→2.16 for acetaminophen. Ibuprofen also moves 1.7 min.
- The code simply runs a different gradient, 42→90%. A poorly equilibrated column mainly hits early peaks, and late ones barely move [M].
- `bench-equil.png`

**5. Minor: Simulator, Peak table.**
- "Same numbers ChemStation reports". A real Area Percent report has RetTime, Type, Width **[min]**, Area, **Height** and **Area %**.
- This table gives width in seconds and omits Type, Height and Area %. The Performance report style already gives k and resolution [M].
- `simtable.png`

**6. Minor: Troubleshooting card 1.**
- "every peak earlier by roughly 1–2% per °C". The +20 °C picture shows 7% (ibuprofen) to 17% (acetaminophen), or 0.35–0.8% per °C.
- 1–2% suits isocratic runs, not this gradient.
- `ts-temp-high.png`

**7. Minor: ChemStation "Where to find it".**
- "Integration → Slope Sensitivity" and "Pump panel" are not usable paths. Give the view and menu, such as Data Analysis → Integration → Integration Events, and Method and Run Control → Set up Pump [M].
- `chem-top.png`

**8. Minor: Integration playground.**
- Peak width is explained but has no slider. The code silently averages over about 0.05 min.
- Noise is 5 mAU, hundreds of times a healthy detector [M], and not labelled as exaggerated. Say the slider values do not transfer.
- `integ.png`

**9. Minor: ChemStation links.**
- The page promises to "jump straight to that knob". Pressure limits opens the Flow slider and Bandwidth & Reference opens Wavelength.
- `link-plim.png`

**10. Minor: Needle wash.**
- It says the wash rinses the "needle and valve seat". A wash vial only cleans the needle's outside [M].

**11. Minor: Dwell volume is hidden.**
- The simulator never mentions it, yet a 0–12 min gradient starts rising at 2.6 min at the detector.
- "Fast UHPLC" keeps 1.0 mL, a 2 min hold at 0.5 mL/min. UHPLC systems are nearer 0.1–0.4 mL [M].
- `preset-uhplc.png`

**12. Minor: Same preset, clipped peak.**
- The acetaminophen trace is drawn to 204 mAU, but the model's height is 299. The plot has too few points for 0.7 s peaks.
- `preset-uhplc.png`

**13. Minor: Flow cell optics.**
- It shows only a turning grating before the cell (VWD). The Instrument page describes a DAD and links here. In a DAD, white light crosses the cell first and the grating comes after.
- `fc320.png`

**14. Minor: Flow cell at 190 nm, 2.5×.**
- It reads 6.52 AU. Real detectors flatten around 2–3 AU [M], as its own math box warns.
- `fc190.png`

**15. Minor: Column at 1.8 µm, 2.6 mL/min.**
- 1,390 bar is called "beyond any instrument". Thermo's Vanquish Horizon is rated 1,500 bar.
- `col1330.png`

**16. Minor: Plates run high.**
- 18,377 for 150 mm, 5 µm. Expect about 10,000–13,000 [M].

**17. Minor: Separation picture has no "not to scale" note.**
- It draws about six beads across the bore. A 4.6 mm column holds about 900 at 5 µm.
- `top-separation.png`

## What a daily ChemStation user would miss on the ChemStation page
All from memory.
1. Manual integration and timed events (Integration ON/OFF, baseline now, baseline at valleys), and when an auditor accepts them.
2. Auto Integrate, and typical starting values for initial events.
3. Baseline codes (BB, BV, VB), tangent skim versus drop line, and shoulders.
4. Calibration table: levels, retention windows, origin handling, ISTD, recalibration.
5. Sequence table: vial, sample type, injections per vial, brackets, blanks.
6. Report styles, especially Performance (k, tailing, plates, resolution).
7. Detector Peakwidth/response time, which is easily confused with integration peak width.
8. Stoptime, Posttime, and saving method changes versus reprocessing old data.

## What works well
- t0 (1.62 min), Rs, 1/dp² pressure, and pH effects on acids all check out by hand. Pages agree on them.
- Area rising at low flow is correct and rarely taught.
- Troubleshooting is strong. Wrong answers get real reasons, and the dead-volume, late-eluter and frit cards ring true, with safe advice.
- The +2% standard error leaving R² at 0.9999 is an excellent lesson.
- Slope and reject limits behave believably, and the reject advice is sound.

Housekeeping: I briefly kept two small calculation scripts in the chemist folder and deleted them. One of my own shell commands (task `bcs9i6q9b`) is hung waiting for input. I left it because I was told not to stop processes. If it ever resumes, it would drive the port 9531 window, so stop it.

Major problems: 4
