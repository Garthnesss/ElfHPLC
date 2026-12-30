# Working on ElfHPLC (for any AI coding agent: Claude, Gemini, others)

ElfHPLC is an interactive web app that teaches **why** HPLC works. The learner (Garth) already knows the lab
procedure and has run samples on Agilent ChemStation. The goal is the reasons behind each step, taught with
3D models, animations and things the learner can drag and tweak.

## Ground rules

- **No build step.** Plain HTML, CSS and ES modules. Open `index.html` through any static server
  (`python3 -m http.server`) and it runs. It must keep working on GitHub Pages.
- **Three.js is vendored** in `vendor/three/` (version 0.187.0) and mapped by the import map in `index.html`.
  Import it as `import * as THREE from 'three'` and addons from `three/addons/...`. Do not load from a CDN.
  If you need another addon, copy it from the same three.js version into `vendor/three/addons/`.
- **One shared chemistry model:** `js/chem.js`. Every number shown to the learner (retention, k, plates,
  pressure, absorbance) comes from it, so all modules agree. Extend it rather than writing a second model.
  The equations are simplified on purpose; keep magnitudes realistic.
- **Teaching voice:** every interactive control should have a short "Why:" explanation in plain language
  (the yellow `.why` box). Lead with the physical reason, then the number that changed. Avoid jargon or
  define it on first use. Offer the equations in a collapsible "Show the math" section, never up front.
- **Original visuals only.** Generic instrument shapes; no vendor logos, screenshots or trade dress.
  ChemStation may be named to tell the learner where a setting lives.

## Layout

| Path | What it is |
| --- | --- |
| `index.html` | Shell, nav, import map |
| `css/style.css` | All styles. Reuse `.panel`, `.controls`, `.why`, `.stats`, `.stage`, `.question`, `.lead` |
| `js/main.js` | Hash router. Add a route here for a new module |
| `js/chem.js` | The shared HPLC model (compounds, retention, van Deemter, pressure, detector) |
| `js/plot.js` | `setupCanvas()` for crisp 2D canvas plots, `drawPeakLabels()` and `haloText()` for readable labels |
| `js/lab3d.js` | The shared 3D studio: `createStage()` (light, camera views, name tags that become numbered pins on phones, cleanup), materials, and builders for machined parts, glass, tubing, packed beads and porous silica. Use it for every 3D page |
| `images/` | Pictures of the 3D models for the home cards. Retake them if a model changes |
| `js/store.js` | Saved progress. Use `load()` and `save()`; never touch `localStorage` directly, because browsers can block it |
| `js/ui.js` | Slider fill, and `followControl()`, which keeps the yellow box beside the control in use on phones |
| `js/glossary.js` | Plain-language definitions, shown under each module's intro. Add new terms here |
| `docs/reviews/` | Reports from blind reviews |
| `js/modules/home.js` | Module cards. Flip a card from "Coming soon" to a link when its module ships |
| `js/modules/*.js` | One file per module. Each exports `mount(el)` and returns a cleanup function |

## Module contract

```js
export function mount(el) {
  el.innerHTML = `...`;            // build the page
  // start animations, add listeners
  return () => { /* cancelAnimationFrame, removeEventListener, renderer.dispose() */ };
}
```

The router calls the cleanup when the learner navigates away, so stop every loop and listener there.

## 3D models

- Build with `js/lab3d.js`; do not set up a renderer in a module. One look: a bright lab, brushed steel, real shadows.
- Show how the thing works: cut it open, label it, and make the page's controls change what the model does.
- Say in the picture when something is not to scale.
- Give each view a size that must fit (`w`, `h`), so it frames itself on a phone as well.

## Checking your work

1. Serve the folder and open each page; the browser console must show no errors.
2. Try it at phone width (about 390 px); the layout collapses to one column below 900 px.
3. Sanity-check numbers against `js/chem.js` and the simulator page.

## Collaboration

Claude and Gemini both work in this repository. Work on your own branch, open a pull request into `main`,
and describe what you changed and how you tested it. Open tasks are listed in `docs/tasks.md`; mark a task
as taken in your PR so two agents do not build the same thing.
