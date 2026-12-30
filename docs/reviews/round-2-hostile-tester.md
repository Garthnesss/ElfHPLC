<!-- Blind review, round 2, 2026-12-30, of commit 9e7affd. Unedited reviewer report. Pictures were temporary and are not kept. -->

## What I tried
- **Navigation:** all 10 pages at 1440, 844, 720 (equals 200% zoom), 610, 390 and 320 px wide. Rapid page jumping, back/forward, reloads, and rotating with 3D names on and off.
- **Bad input:** 22 altered share links; corrupted, full and blocked saved data.
- **Controls:** 500 random extreme changes on each page that has sliders or menus.
- **Accessibility:** keyboard only, reduced motion, screen-reader tree, measured contrast.
- **Learning:** all quizzes, challenges and cards.

**Not tried:** real phones, Safari/Firefox, a real screen reader, memory use over long sessions. Contrast of text inside charts and on gradient backgrounds was not measured.

Pictures are in `(temporary folder, not kept)`.

## Major

**1. Troubleshooting: the "Unanswered" filter hides every explanation.**
- Steps: #troubleshooting → Unanswered → pick any answer.
- Happens: the card vanishes and the next one appears. No right/wrong message and no "why"; only the score changes. A double-click also answers the next card (score showed "2 answered").
- Should: stay on the answered card until Next.
- Pictures: `ts-unans-before.png`, `ts-unans-after.png`, `unans-double.png`

**2. Chromatogram lab: the Why box is false when the column gets wider.**
- Steps: set inner diameter to 2.1 mm, wait 2 s, set it back to 4.6 mm.
- Happens: "a narrower tube pushes liquid faster, so peaks elute sooner and pressure jumps (366 → 76 bar)". The tube got wider, peaks came later and pressure fell. If you switch back within 1.5 s it says "jumps (76 → 76 bar)".
- Should: describe the direction chosen, as the flow and temperature texts do. Particle size has the same one-way wording (1.8 → 10 µm still says "sharpening peaks").
- Picture: `why-id.png`

**3. Calibration on a phone: scrolling past the peak plot changes the result.**
- Steps: 390 px, touch-swipe up starting on "Unknown peak". That plot sits between the calibration curve and the controls, so it is hard to avoid.
- Happens: the page scrolls and the Start marker also jumps to the finger. The result went from 78.0 to 32.6 µg/mL (-58.2%), both times.
- Should: only grabbing a marker moves it.
- Picture: `cal-touch.png`

**4. With browser storage blocked, every page is blank.**
- Steps: make localStorage and sessionStorage throw "access denied", as browsers do when all site data is blocked. I simulated this; it affects few users, but totally.
- Happens: only the menu bar shows, with no message. `main.js` touches sessionStorage while loading, and again in its own error handler.
- Should: work without saving.
- Picture: `blocked.png`

## Minor: passing without learning

**5. All three challenges fall to a preset click.** "pH shift" completes 1 and 3; "Fast UHPLC" completes 2. The presets sit directly above the challenges. `chal-win.png`

**6. Answer positions give quizzes away.** Across 20 questions the right answer is A 13 times, B 7, C never. Always clicking the first option scores 4/5 on both the Lab and Instrument quizzes. The right answer is the longest (or tied longest) in 16 of 20. On the 14 cards it is B 8, A 4, C 2, D never.

**7. Some questions answer themselves.** The dead-volume card says someone swapped in leftover tubing, and the answer says "tubing too wide". "Ripples, in step with the pump" leads to "air bubble in the pump head".

**8. Quizzes don't explain wrong picks.** They give one general explanation; the cards explain every option.

## Minor: robustness

**9. Share links aren't checked.**
- `#simulator?pH=4&solvent=Me` (a cut-off link) gives a blank page. `badlink.png`
- `dp=0`, `dwellVol=abc` and `pctB=500` leave the chart, stats and table broken or empty.
- `flow=abc` shows "NaN min".
- `flow=-1` shows -76 bar, labelled "normal HPLC range".
- `runTime=5000000` froze the page for about 5 s, and larger values take longer.

**10. Corrupted saved data blanks pages.** Quiz data of `null` blanks Home; card data of `{"answered":null}` breaks Home and Troubleshooting. Cut-off JSON is handled well.

**11. With storage full, quiz clicks do nothing.** No message appears. The cards still work.

**12. Two Troubleshooting tabs overwrite each other.** One answer in each, then reload: only one is kept.

**13. "Infinity" appears in a Why box.** Run time 5 min, column length 250 mm: "worst resolution from Infinity to Infinity". It also gives the last peak as 15.00 min, which is a calculation cap, not a result. `why-inf.png`

**14. Calibration error.** Untick Std 1–3, set Std 4 to 200, Std 5 to 205, pipetting error -10%. The console logs "Cannot read properties of null" and the yellow box goes stale. `cal-neg.png`

**15. "Reset standards" keeps the pipetting error** (still +2%).

**16. Lab settings are lost on leaving the page.** pH 7 was back to 2.5 after Column → Back, though the Why text sends learners to Module 2.

**17. At 210 nm the Why box says "you gain signal",** but three of five areas fell (methylparaben 527 → 266). `lambda-desk.png`

## Minor: phone and accessibility

**18. On phones, results are off-screen while you adjust.** In Calibration neither the plots nor the Why box is visible beside the sliders. In the Lab the chart stays in view but the Why box doesn't. `cal-phone.png`, `sim-phone-ctl.png`

**19. Sliders show no keyboard focus.** The outline is removed with no replacement; other Lab controls show one.

**20. Answering a quiz question by keyboard drops focus,** and the next Tab goes to the site logo.

**21. The integration markers can't be moved by keyboard.**

**22. Reduced motion is mostly ignored.** All five animated pages I checked keep moving, and Home and Column have no Pause button.

**23. Screen readers miss state.** Chart canvases have no name, selected buttons don't say so, card results aren't announced, and every page has the same title.

## What survived
- No script ran from links or saved data.
- 120 rapid page changes plus back/forward gave no console errors or duplicate pages.
- No sideways scrolling at 390 or 720 px.
- 3D names survived rotation and toggling. They never left the picture, and the only overlap was two pins touching slightly on Separation.
- Measured body text met 4.5:1, apart from decorative card arrows and a disabled button.
- Extreme slider values gave no NaN or negative results on any page.

I cleared this test window's saved data for the site.

Major problems: 4
