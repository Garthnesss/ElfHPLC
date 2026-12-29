<!-- Blind review, round 1, 2026-12-28, of commit 0b55eb3. Unedited reviewer report. Pictures were temporary and are not kept. -->

## What I looked at
I opened all ten pages. I used:
- the lab: ACN and MeOH, gradient and isocratic, 1.8–10 µm, 2.1 and 4.6 mm, 0.2–3 mL/min, 80 µL, 202/205 nm, and all 3 challenges
- all 14 troubleshooting cards, all 20 quiz questions, all six instrument parts and all four bench habits

I then checked formulas in the code.

**Not done:** Home and Separation sliders, dragging the calibration handles, and phone width. I read most ChemStation setting texts and some lab explanations in the source, not on screen.

**[C]** = I calculated or measured it. **[M]** = from memory or experience.

Pictures are in `(temporary folder, not kept)`. The full path is given for each.

## Major

1. **ChemStation integrator merges two resolved peaks by default.** [C] Aspirin has no label. Its area is added to methylparaben: one peak from 10.55 to 11.35 min, area 911, against true areas of 331 and 548. Their Rs is 4.19, so they should be two peaks. They only separate at a slope setting of about 100.
 `cs_plot.png`

2. **Calibration heading reads "5 CALIBRATION STANDARDS (MG/ML)".** Capital styling turns µ into M, a 1000× unit error. It should be µg/mL.
 `calibration_full.png`

3. **Peak area ignores flow rate.** [C] Going from 1.0 to 0.5 mL/min leaves acetaminophen at 594. UV area in mAU·s goes as 1/flow, so it should be about 1188. The Calibration page's "sums up every molecule" is only true at constant flow. This hides why flow accuracy matters for quantitation. The app also says 2.1 mm columns at 0.2–0.4 mL/min give "taller peaks", but its own isocratic model gives 116 mAU against 133 on 4.6 mm.
 `lab_flow05_table.png`

4. **Impossible pressures are called "UHPLC range" and win a challenge.** [C] 2.1 mm, 1.8 µm at 3 mL/min shows "8466 bar" and "★ Challenge complete!" ("any pressure allowed"). The maximum settings reach 25,698 bar. Real limits are about 400, 600 and 1200–1300 bar, depending on the system [M]. Say "beyond any instrument" and cap the challenge.
 `lab_absurd_pressure.png`

5. **Low-UV absorbance is backwards.** The app says caffeine "absorbs strongest at 273 nm" and falls to 9% at 205 nm. Caffeine absorbs more near 205 nm than at 273 nm, and aromatics generally absorb strongly at 200–210 nm [M]. A learner would conclude that low UV loses signal, when the real trade-off is selectivity and baseline.
 `flow_205.png`

6. **The flow cell's opening view says "104% of max ε".** Nothing can exceed 100% of its maximum. The model adds a 4% floor on top of the peak [C].
 `flowcell_full.png`

7. **Tailing card (8) blames silanols, "especially the ionizable ones".** The ionizable compounds here are acids, mostly neutral at pH 2.5. Silanol tailing mainly affects protonated basic amines [M]. The plot also tails all five peaks equally. Add a base such as amitriptyline and tail only that.
 `ts_8.png`

8. **Dead-volume card (14) shows the wrong signature.** It blames tubing between injector and column, in a 20–90% gradient, for doubling every peak. A gradient refocuses that band at the column head, so pre-column volume has little effect; post-column volume does the damage [M]. In isocratic runs, early narrow peaks suffer most. Doubling these peaks needs about 50 µL (σ) of extra spreading at the detector side [C]. Make the run isocratic, or move the tubing after the column.
 `ts_14.png`

9. **The column-length explanation contradicts its own numbers.** For 150→250 mm in the default gradient, it says run time scales linearly and resolution grows with √L. The screen shows worst Rs 4.19→4.15 and last peak 15.32→17.95 min (+17%, not +67%) [C]. The rule holds for isocratic runs, or when gradient time is scaled too.
 `lab_length250_why.png`

10. **Degassing: "Mixing them releases heat" (water and acetonitrile).** That mixture cools; methanol–water warms [M]. Gas comes out because the mixture holds less air than the two separate solvents did.
 `bench_degas_full.png`

11. **Filter math: "Blocking half the open pores more than quadruples the frit's pressure drop."** At fixed flow it doubles [C]. The r⁴ rule applies to narrowing pores: half the radius gives 16×. The plot also runs to 640 bar with a normal chromatogram, past the "400 bar pump limit" it says trips the pump.
 `bench_filter_math.png`

## Minor

- **Methanol baseline is far too small.** It rises about 46 mAU at 202 nm [C]. "Cutoff" means about 1 AU in 1 cm, so expect many hundreds of mAU [M]. The card says "from 0", but the plot starts at 13.
 `ts_12.png`
- **Retention is too strong.** Caffeine has k = 2.6 at 45% ACN; in practice it is near the void. Ibuprofen has k ≈ 285 at 40%; expect tens [M].
 `separation_full.png`
- **"Smaller particles lower every part of the curve."** Not the B/u term: 15.3 µm at 0.1 mL/min for 10, 5 and 1.8 µm alike [C].
 `column_full.png`
- **Sample-solvent split is exaggerated.** It shows 0.18 min for 10 µL; the page's own V/F gives 0.01 min [C]. Use 50–100 µL.
 `bench_solvent_full.png`
- **Calibration opens with an unexplained −1.7% bias.** Only the unknown is clipped, not the standards [C].
 `calibration_full.png`
- **Ripples "every 20–30 seconds" are blamed on "each piston stroke".** Strokes at 1 mL/min take a few seconds [M].
 `ts_6v.png`
- **Text only, no picture:**
  - Card 2 says buffer 1.5–2 units from pKa; the default pH 2.5 is only 1.0 from aspirin's 3.5.
  - Card 13 suggests a holmium test for lamp noise; that checks wavelength accuracy.
  - The temperature text credits kinetics for retention shifts; the cause is thermodynamic.
  - Integration events omit Peak Width.
  - Equilibration "~10 minutes" should be 9–17 by its own formula.

## What works well
- Dead time, viscosity trends, 1/dp² pressure and the default 76 bar are realistic.
- The k, "fraction stuck" and Rs explanations are correct. All 20 quiz answers are right.
- The pH lesson, leak, clogged-frit, carryover and late-eluter cards teach sound reasoning, including why the other answers fail.
- Reference-wavelength, bracketing and area-reject advice is good practice.

Major problems: 11
