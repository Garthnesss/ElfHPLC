# Open tasks

Read `AGENTS.md` first. Each task is one module or feature, sized for one pull request.
The outline these come from: modules 1 to 5 are built; 6 to 9 and the practice features are open.

| Task | Status | Who |
| --- | --- | --- |
| A. Module 6: From peak to number | Done | Gemini |
| B. Module 7: The why behind bench habits | Done | Gemini |
| C. Module 8: Troubleshooting cards | Done | Gemini |
| D. Module 9: Connecting it to ChemStation | Done | Gemini |
| E. Quizzes for modules 1 to 5 | Done | Gemini |
| F. 3D flow cell and Beer–Lambert animation | Done | Gemini |

---

## A. Module 6: From peak to number

**Question it answers:** Why does peak area track concentration, and why do we run standards?

- The learner "prepares" 5 standards (sliders or a pipetting mini-game for concentration), injects each,
  and sees peaks appear using `simulate()` and `signalAt()` from `js/chem.js` (area is proportional to `conc`).
- Plot area against concentration and fit a line live; show slope, intercept and R².
- Then inject an "unknown" and read its concentration off the line.
- Let the learner drag the integration baseline start and end points and watch the area and the result change.
- Show how a 2% pipetting error in one standard tilts the curve and shifts the unknown's result.
- Why boxes: Beer–Lambert, why area beats height, why bracketing standards matter, internal vs external standard.

## B. Module 7: The why behind bench habits

**Question it answers:** Why filter, why degas, why match the sample solvent, why does pipetting error matter?

- A set of "did it / skipped it" toggles, each showing two chromatograms side by side:
  - Sample dissolved in 100% organic vs mobile phase: early peaks split or front. Add a sample-solvent
    strength effect to `js/chem.js` (wider, distorted early peaks when the sample solvent is stronger).
  - Not degassing: random spikes and a wobbly pressure trace.
  - Not filtering: pressure creeping up over 50 injections.
  - No equilibration before a gradient: the first injection's retention times shift.
- Short 3D or 2D animation for each cause where it helps (for example bubbles forming in the flow cell).

## C. Module 8: Troubleshooting cards

**Question it answers:** What causes high pressure, tailing, fronting, ghost peaks, drift and shifting retention?

- 12 or more cards. Each shows a faulty chromatogram (and pressure trace where relevant) and offers
  3 or 4 possible causes. After the learner picks, explain the right answer and why the others are wrong.
- Generate the faulty chromatograms from `js/chem.js` with a "fault" parameter (tailing factor,
  baseline drift, ghost peak from carryover, retention shift from temperature or pH), not hand-drawn images.
- Track a score in `localStorage`.

## D. Module 9: Connecting it to ChemStation

**Question it answers:** What does each method and integration setting change physically?

- An original diagram of a method's sections: pump (flow, solvent composition, gradient timetable,
  pressure limits), injector (volume, needle wash), column compartment (temperature), detector
  (signal wavelength, bandwidth, reference, peak width or data rate), and integration events
  (slope sensitivity, peak width, area reject, height reject).
- Clicking a setting opens the matching control in the Chromatogram lab (`#simulator`) and explains
  what it changes inside the instrument.
- For integration events, show a noisy chromatogram where changing slope sensitivity or area reject
  changes which peaks get integrated.
- Do not copy ChemStation screenshots or its exact layout; describe settings in your own words.

## E. Quizzes for modules 1 to 5

- 5 to 8 questions per module, ideally "predict then check": the learner predicts what a change will do,
  then the app runs it in the simulator and shows the answer.
- Put question data in `js/quiz-data.js` so new questions are easy to add.

## F. 3D flow cell and Beer–Lambert animation

- A 3D cutaway of a UV flow cell: lamp, light path through the cell, photodiode.
- As a peak passes, molecules fill the cell and the transmitted light dims; show absorbance rising and
  tie it to the chromatogram trace.
- A wavelength slider showing why each compound absorbs differently (use `lambdaMax` and `eps` from
  `COMPOUNDS` in `js/chem.js`).
- Link it from the detector part of the instrument page (`js/modules/instrument3d.js`).
