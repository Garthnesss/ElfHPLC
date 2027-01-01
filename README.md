# ElfHPLC

An interactive web app for learning **why** HPLC works, not just how to run it.

## Modules

1. **Why separation happens.** A steel column cut open in 3D, where molecules stick to and release from the packing, with a live
   detector trace building up as they exit.
2. **Inside the column.** Three 3D close-ups (the packed bed, one porous bead cut open, and
   the C18 chains inside a pore), and an interactive van Deemter plot showing why
   small particles give sharp peaks and high pressure.
3. and 4. **Chromatogram lab.** A reversed-phase HPLC simulator: change % organic, gradient, pH, flow, column,
   particle size, temperature, injection volume and wavelength, and read why the chromatogram changed.
5. **The instrument.** A detailed 3D HPLC stack with its doors off, which you can pull apart, with what each module does, why it matters, where you set it
   in ChemStation, and what goes wrong.

   A linked **3D flow cell** page (5B) follows UV light from lamp to grating, slit, flow cell and sensor, and
   shows how a passing band dims the beam.
6. **From peak to number.** Build a calibration line, read an unknown off it, and see how standards, pipetting
   and integration limits change the result.
7. **The why behind bench habits.** Filtering, degassing, solvent matching, equilibration, buffer flushing, and guard columns, done and skipped.
8. **Troubleshooting.** 22 faulty chromatograms to diagnose, filterable by symptom category.
9. **Connecting it to ChemStation.** 23 method, sequence, calibration, report and integration settings, plus a live peak integrator with Peak Width, Auto Integrate, Timed OFF, Tangent Skim and Type codes (`BB`, `BV`, `VB`, `T`).

Modules 1 to 5 end with a quiz, and every module has a short glossary.

## Run it

No install or build needed.

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

## Contributing

Both Claude and Google Gemini work on this repository. See [AGENTS.md](AGENTS.md) for the conventions and
[docs/tasks.md](docs/tasks.md) for open tasks.

The numbers come from simplified textbook equations with realistic magnitudes. They build intuition and are
not a substitute for validated methods. Three.js is included under its MIT license (`vendor/three/LICENSE`).
