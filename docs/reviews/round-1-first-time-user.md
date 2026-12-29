<!-- Blind review, round 1, 2026-12-28, of commit 0b55eb3. Unedited reviewer report. Pictures were temporary and are not kept. -->

All pictures are in `(temporary folder, not kept)`.

## Proof of learning
- **Why a mixture separates:** Every molecule moves at the same speed while it is in the liquid. They differ in how much time they spend stuck to a greasy coating (C18) on the beads. Acetaminophen is stuck 51% of the time and aspirin 89%, so aspirin comes out later. More organic solvent makes the liquid greasier, so everything lets go sooner. The coloured bands pulling apart in Module 1 convinced me, plus the "greasy" yellow box in the lab.
- **What makes peaks sharp or wide:** Each molecule stops a random number of times, so identical molecules drift apart. Big beads mean long trips in and out of pores. Very slow flow gives molecules time to wander. Module 2's curve and the overlaid bead sizes convinced me.
- **How a peak becomes a concentration:** Molecules block UV light, and adding up the blocked light over time gives the area. Known standards make a line, and you read the unknown off it. The dimming beam and the calibration plot convinced me.
- **Still don't understand:**
  - what a "plate" is
  - why smaller beads raise pressure
  - why aspirin is greasier than acetaminophen
  - what C18 stands for
  - what pKa is

## What I looked at
- **Tried:** every module and the flow cell, all presets, all three challenges (all completed), snapshot, share link, Back button and extreme settings. I took all four quizzes with deliberate misses, answered 7 of 14 troubleshooting cards, reloaded pages, and checked phone home, menu, lab, Module 1 and ChemStation.
- **Not tried:** cards 7 and 9–14 answered, rotating the 3D models, moving lab sliders on the phone.

## Findings

**Major**
1. **Molecules vanish in Module 1.**
   - "Close-up inside" never showed one molecule in any of my tries, even paused with bands mid-column. It shows only beads or an empty tube.
   - On a phone, even the default Overview shows none, and both column ends are cut off. The main lesson is invisible there.
   - `m1o.png` then `m1p.png`, `m1m.png`, `ph8b.png`, `ph9.png`
2. **Wrong unit in Calibration.** The heading reads "5 CALIBRATION STANDARDS (MG/ML)" above values in µg/mL, a 1000× contradiction. `cal1.png`
3. **ChemStation "Live Integration Events Playground" is broken as it opens.**
   - Dozens of time labels overlap into a smear.
   - The large 10.7 min peak has no label, while both impurity blips count as peaks.
   - The text says too low a slope setting "integrates baseline noise". The lowest setting picked up the least: 5 peaks and 14 blips, against 6 and 57 at the default.
   - `cs2.png`, `cs-zoom.png`, `cs-low.png`
4. **The "Isocratic crowding" preset shows the opposite of its text.** It says early peaks "crowd together near t₀". The picture shows peaks at 4 and 8 min with "Worst resolution 22.16" in green, better than the default's 4.19. Two compounds never came out, and the box is still green. `pre-Isocr.png`
5. **Calibration works with no standards.** Untick all five and it still draws a line, shows R² 1.00000 in green and reports 143.6 µg/mL. That undoes "why do we run standards?" `cal6.png`
6. **The lab labels 8466 bar "UHPLC range".** I also reached 14,110 bar. It is orange, but reads as a normal range for some instruments. The app gives no upper limit, so an expert should set the wording. `ex4.png`

**Minor**
- **Module 1 skips the root reason.** It says how often compounds stick, not why they differ. The "greasy" explanation appears only in the lab's yellow box. `m1d.png`
- **The Module 1 quiz asks untaught things:** "dead time t₀" and turning k into a percentage. `m1f.png`
- **Module 2 never answers half its own question,** why pressure rises. It says only "1/d²". The faint curves have no bead-size labels. `m2b.png`
- **Module 2 contradicts itself.** The page says 69 bar at 5 µm; its quiz says 76. `m2a.png`, `m2f.png`
- **The lab's "Why" box is below the screen** while you drag the upper sliders, though the intro tells you to read it. On a phone the sliders sit far below the chart. `lab6.png`, `ph3full.png`
- **The lab's before/after numbers can cover only the last bit of a drag.** Mine said caffeine moved "from 12.35 to 12.91"; it started at 8.45. `lab5.png`
- **The peak pop-up's text spills out of its box.** `lab9.png`
- **Calibration's yellow box never reacts** to dragging limits, pipetting error or removing standards. "Reset baseline" leaves an unexplained −1.7% error. There is no quiz. `cal3.png`
- **"Open in Chromatogram Lab" doesn't go to the setting.** The page promises to "jump straight to that knob"; I landed at the top with nothing highlighted. `jump.png`
- **The flow cell claims "104% of max".** `flow2.png`
- **Filter habit:** the pump "trips its 400 bar limit", yet the plot runs on to 640 bar. `hab4.png`
- **Card 5 advises disconnecting tubing** without saying whether to stop the pump first. `ts4.png` shows the card layout, not this text.
- **Home page:** the brightest button skips Module 1. Module 5B comes after 9 and isn't in the menu. The Module 7 card promises pipetting error, which is in Module 6. No scores show on the cards. `home.png`, `desk.png`

## Words used without explanation
- **Never explained:** C18, ACN, reversed-phase, mobile phase, plates, pKa, buffer, frit, check valve, silanols, endcapped, void, fronting, eluent, LOQ, ε, λmax, bandwidth, DAD.
- **Explained late or only in a fold-out:** k, t₀, van Deemter, resolution, isocratic.

## What works well
- Troubleshooting is the best part: it explains why each wrong answer is wrong, then what to do in the lab.
- Quiz feedback and its "Live model check" taught me even when I missed.
- Pinned snapshots, live challenge targets and the pH swap make cause and effect obvious.
- Did it / Skipped it comparisons are instantly clear.
- Quiz and card scores survive reloads. Back and the share link work.

Major problems: 6
