<!-- Blind review, round 1, 2026-12-28, of commit 0b55eb3. Unedited reviewer report. Pictures were temporary and are not kept. -->

# Art direction review: ElfHPLC

Pictures are in `(temporary folder, not kept)`, given below as full paths.

## Looked at
- **Pages:** all ten at 1440x900 and 390x844, four each at 1000 px and 820x1180, three at 1920x1080.
- **3D:** low, high, near and far cameras, with bursts on separation and the column. Every instrument part selected.
- **Lab:** all presets, dark scope, pin, hover, extremes, one challenge, quiz right and wrong.
- **Other states:** calibration handles, six of 14 troubleshooting cards (one answered), phone menu, Tab focus.

**Not looked at:** real touch, other browsers, the other bench habits, a completed challenge, the 3D-page quizzes, the "Show the math" panels.

## Major

1. **Major: Separation, molecules vanish.** "Close-up inside" shows no molecules at all. Paused at one moment, Overview shows about 200 and Close-up shows none. On a phone, Overview crops off both column ends and no molecules appeared over about 12 s, while peaks still drew below. The page's main idea disappears. Right: molecules visible in every view, and Overview framed to fit the width.
`s_sc.png`
`s_mp.png`

2. **Major: Separation, packing missing.** Some loads show a full bed. Four reloads in a row showed a nearly empty tube with "Show packing particles" ticked. It can also disappear when you orbit. Molecules then stick to nothing. Right: a full bed on every load and at every angle.
`s_pp.png` (compare `d_separation.png`)

3. **Major: ChemStation playground chart unreadable by default.** Dozens of time labels for 57 rejected blips pile into a grey smear over the baseline and axis. The 10.7 min peak is shaded but has no label. Right: label only integrated peaks and show rejects as faint ticks.
`cs_crop.png`

4. **Major: Calibration unit is wrong by 1000x.** The panel heading reads "5 CALIBRATION STANDARDS (MG/ML)" above values in µg/mL. The capitals styling appears to turn µ into M. Right: never capitalise units. The lab table has the same problem: k shows as "K" and tR as "TR".
`crop_mgml.png`

5. **Major: Flow cell states an impossible number.** It says caffeine at 273 nm is at "104% of max ε", in both a tile and the Why text, on first load. Right: 100% at the maximum.
`full_flowcell.png`

6. **Major: Lab calls impossible pressure "UHPLC range".** With 1.8 µm, 250 mm and 3 mL/min it shows 2941 bar in mild orange (1960 bar at 2 mL/min). Real UHPLC stops near 1000–1500 bar. Right: a red "beyond any pump or column" state.
`x_2941.png`

7. **Major: Phone lab separates cause from effect.** The pH slider sits about 1,400 px below the chart, so you never see peaks move as you drag. Separation, flow cell and calibration also put controls below the picture. Right: keep a compact chart pinned while adjusting.
`m_simulator.png`
`mp_ph.png`

8. **Major: Instrument plumbing is broken.** The copy says to watch solvent flow from the bottles, but the tube ends in mid-air beside bottle A and bottle B has no tube. Right: both lines enter their bottles and run to the pump.
`d_instrument.png`

## Minor

- **Instrument, selection:** choosing Pump turns three module windows and the bottle caps vivid blue. Choosing Autosampler or the oven barely changes them. Choosing Solvent bottles drains the liquid colour and crops the pump. Use one clear outline on the chosen part.
`s_i.png`, `s_sel.png`
- **Instrument, views:** "Front view" is a three-quarter view. "Pull stack apart" removes all tubing and crops bottle B's label. Labels show through the back and cover the pump pistons and vials.
`s_ins.png`
- **Column bead:** pores are flat black discs, some overlapping. "Lagging inside pore" molecules sit on the surface, in pale cream instead of the legend's amber. "Pore close-up" never enters a pore; a cutaway would teach far more.
`s_c.png`
- **Zoom limits:** separation and column zoom out to an empty black screen. The bead zooms through its own shell. The camera goes under the floor.
`c_far.png`, `sep_far.png`
- **Flow cell:** lamp and detector are unlabelled near-black cubes, and both are out of frame on a phone.
`mp_fc.png`
- **Separation "Detector cell":** an opaque box that shows nothing being detected.
`sep_det.png`
- **Separation readout:** showed "measured 101%" stuck soon after injection.
`full_separation.png`
- **Lab tooltip:** the retention factor line spills past the box edge.
`tip_light.png`
- **Pressure strip:** text is visibly stretched and the numbers are clipped, in the lab and on troubleshooting.
`crops.png`
- **Chart labels collide:** Aspirin with the methylparaben peak, "Unknown: 76.7" with the calibration line, van Deemter labels with curves. The four faint particle-size curves have no key.
`full_column.png`
- **Weak contrast (small text needs 4.5:1):** Aspirin label 2.0, right axis 2.4, Module 6 tag 2.5, Module 1 tag 2.8, Ibuprofen on dark scope 2.4, home chart axis 2.9.
`full_simulator.png`, `lab_hover.png`
- **Hidden panels:** Method Challenges and every quiz look like empty title bars, with no arrow or "open" cue, unlike "Show the math".
`full_simulator.png`
- **Navigation:** Flow Cell is missing from the menu, highlights nothing, and sits alone as "5B" after Module 9. At 1000 px the menu wraps, leaving ChemStation on its own line.
`full_home.png`, `n_home.png`
- **Phone peak table:** "Rs to next" is cut off with no scroll hint.
`mp_table.png`
- **Small slips:** the home chart's "16m" is clipped, and "m" for minutes reads as metres. Calibration says the unknown peak is "below" when it is to the right (above, on a phone).
`full_calibration.png`

## What works well
- Clear, consistent page pattern: question, picture, yellow Why box.
- Troubleshooting is the strongest page: a real trace against a dashed reference, then an explanation of every wrong answer.
- Calibration handles look and feel draggable, and the error is immediate and visible.
- Pinned comparison, live challenge targets and quiz feedback are well judged.
- Bead size changes convincingly with the particle-size buttons.
- The home hero is polished and usable at once. Focus rings are visible, and no page scrolls sideways on a phone.
- Instrument shapes are generic, with no vendor branding.

Major problems: 8
