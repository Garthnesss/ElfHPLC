import * as THREE from 'three';
import {
  createStage, steel, brushed, darkSteel, paint, graphite, peek, ptfe, plastic, glass, liquid, cutFace,
  put, turned, rod, ring, cutaway, rounded, plate, roundRect, circle, hex, knurl, route, tubing, texture, decal, shadowFloor,
} from '../lab3d.js';
import { mountQuiz } from '../quiz-ui.js';

// Original generic modular HPLC stack, in the order the solvent flows. No vendor trade dress.
const PARTS = [
  {
    id: 'solvents', name: 'Solvent bottles',
    what: 'Bottle A holds water or aqueous buffer; bottle B holds organic solvent (acetonitrile or methanol). Inlet sinker filters keep particles out of the lines.',
    why: 'The pump draws from these bottles for the entire run. Dust, microbes in old buffer, or dissolved air all end up in your column or detector.',
    chem: 'Solvent names, bottle fill levels, and which channel (A, B, C, D) feeds each percentage.',
    wrong: 'An empty or loose bottle lets the pump pull air: pressure ripples and retention times jump. Old aqueous buffer grows microbes that clog inlet frits.',
    care: 'Replace aqueous buffers every few days, keep premixed bottles capped so organic does not evaporate, and inspect or sonicate inlet sinker filters if flow starves.',
  },
  {
    id: 'pump', name: 'Pump & degasser',
    what: 'Dual reciprocating pistons deliver steady flow against hundreds of bar while a proportioning valve blends A and B. The inline vacuum degasser strips dissolved air first.',
    why: 'Retention time depends directly on flow and %B precision. Removing dissolved air prevents bubbles from forming when pressure drops in the detector.',
    chem: 'Flow rate, %B or gradient timetable, and min/max pressure limits.',
    wrong: 'Rhythmic pressure ripples mean a bubble or sticky check valve. Steady high pressure means a blockage; low pressure means a leak or empty bottle.',
    care: 'Flush buffer salts out with water before shutting down, keep rear-seal wash running when using buffers, and replace piston seals and check valves on a regular schedule.',
  },
  {
    id: 'sampler', name: 'Autosampler',
    what: 'Draws an exact microliter volume from a sample vial with a precision needle and switches a high-pressure valve to sweep that plug onto the column.',
    why: 'Injection volume must be identical across standards and unknowns so peak areas compare fairly. Needle washing removes sticky traces between vials.',
    chem: 'Injection volume, draw speed, needle wash, and sequence vial positions.',
    wrong: 'Poor needle washing causes carryover peaks in blanks. Sample dissolved in 100% organic splits or fronts early peaks. Air in the syringe or a worn rotor seal causes erratic peak areas.',
    care: 'Keep needle-wash vials topped up with fresh strong solvent, flush buffered systems with water so salt does not scratch the rotor seal, and replace rotor seals and needle seats at preventive intervals.',
  },
  {
    id: 'oven', name: 'Column oven',
    what: 'Holds the column at a steady temperature (often 30–40 °C) and pre-heats incoming solvent.',
    why: 'Retention shifts roughly 1–2% per °C in isocratic runs (less in a gradient). Without an oven, peaks drift as the room warms. Higher temperatures also thin the mobile phase and lower backpressure.',
    chem: 'Left/right temperature setpoints and ready/not-ready temperature tolerance.',
    wrong: 'Starting a sequence before the oven equilibrates causes retention drift on the first few injections.',
    care: 'Keep the oven door fully closed, check that pre-heater capillary fittings are dry and leak-free, and confirm actual temperature matches the setpoint.',
  },
  {
    id: 'column', name: 'C18 Column',
    what: 'A stainless-steel tube packed with porous C18-coated silica beads where molecules actually separate.',
    why: 'Each compound spends a different fraction of time stuck to the C18 chains (retention factor k), so they travel at different average speeds.',
    chem: 'Column description and serial tracking; flow, gradient and temperature are set in the method.',
    wrong: 'An inlet void splits every peak; a plugged frit raises pressure; worn C18 exposes silanols, which make basic compounds tail.',
    care: 'Use a guard column and 0.22–0.45 µm sample filters, ramp flow gradually on startup to avoid bed shock, flush all buffer salts out with water before storing in organic/water, and stay within the rated pH and temperature limits.',
  },
  {
    id: 'detector', name: 'UV detector',
    what: 'Shines UV light through a tiny flow cell (~10 µL) and measures how much light the eluting band absorbs. A diode-array detector (DAD) captures every wavelength at once.',
    why: 'Absorbance follows Beer–Lambert (A = ε · path · concentration), so peak area tracks concentration. Each compound has its own absorption bands, so the wavelength decides which ones you see well.',
    chem: 'Signal wavelength, bandwidth, reference wavelength, and peak width / data rate.',
    wrong: 'Air bubbles in the flow cell cause razor-thin spikes. An aging lamp creates fuzzy baseline noise. Working near a solvent’s UV cutoff makes the baseline climb during gradients.',
    care: 'Track deuterium lamp hours (typically 1,500–2,000 h), run lamp intensity and wavelength checks periodically, and never reverse-flush a dirty column through the flow cell.',
  },
];

// Where each module sits, bottom to top. apart: how many steps it lifts when the stack is pulled apart.
const STACK = {
  detector: { y: 0.95, h: 1.5, apart: 0 },
  oven: { y: 2.75, h: 2.0, apart: 1 },
  sampler: { y: 4.85, h: 2.1, apart: 2 },
  pump: { y: 6.8, h: 1.7, apart: 3 },
  solvents: { y: 7.72, h: 0.3, apart: 4 },
};
const GAP = 1.25;
const W = 5.4, D = 4.2, FRONT = D / 2;

export function mount(el) {
  el.innerHTML = `
    <h1>The instrument, part by part</h1>
    <p class="question">Why degas? Why a column oven? Why does the detector need a specific wavelength?</p>
    <p class="lead">Click any module in the 3D stack (or pick one below the picture) to inspect what it does, why it matters, where you set it in ChemStation, and how it fails. The doors are off so you can see the working parts. Water (blue) and organic (amber) leave their bottles at the top, meet in the pump and work their way down: bottles → pump → autosampler → column → UV detector → waste.</p>
    <div class="grid lab side">
      <div>
        <div class="stage tall" id="stage">
          <div class="overlay" id="tip">${window.matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click'} a part · drag to turn</div>
          <div class="stage-bar">
            <div class="btn-group">
              <button class="stage-btn" id="names">Names</button>
              <button class="stage-btn" id="explode">Pull stack apart</button>
              <button class="stage-btn" id="pauseFlow"></button>
            </div>
            <div class="btn-group">
              <button class="stage-btn on" data-cam="whole">Whole stack</button>
              <button class="stage-btn" data-cam="front">Front</button>
            </div>
          </div>
        </div>
        <div class="part-pills" id="partPills">
          ${PARTS.map((pt) => `<button class="chip" data-part="${pt.id}">${pt.name}</button>`).join('')}
        </div>
      </div>
      <div class="panel info" id="info">
        <h3>Pick a module</h3>
        <p class="hint">Start with the <b>Pump &amp; degasser</b> near the top and follow the solvent down through the stack.</p>
      </div>
    </div>`;

  const stage = el.querySelector('#stage');
  const info = el.querySelector('#info');
  const partPills = el.querySelector('#partPills');

  let explodeT = 0, exploded = false, flowPaused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lift = (id) => (STACK[id === 'column' ? 'oven' : id].apart * GAP);
  const partY = (id) => STACK[id === 'column' ? 'oven' : id].y;
  // Aim at a module wherever it is about to be.
  const aim = (id, dx = 0, dy = 0) => () => [dx, partY(id) + dy + (exploded ? lift(id) : 0), 1];
  const lab = createStage(stage, {
    label: 'HPLC stack with its doors off: solvent bottles, pump, autosampler, column oven, UV detector and a waste bottle.',
    reach: 13, sun: [-7, 16, 13], minDistance: 5, maxDistance: 60, maxTilt: 1.58,
    views: {
      whole: { target: () => (exploded ? [0.7, 7.5, 0] : [0.7, 5.35, 0]), turn: 0.42, tilt: 0.2, w: 12.5, h: 12.4 },
      apart: { target: [0.7, 8, 0], turn: 0.42, tilt: 0.16, w: 13, h: 18 },
      front: { target: () => (exploded ? [0.7, 7.6, 0] : [0.7, 5.35, 0]), turn: 0, tilt: 0.06, w: 12, h: 12 },
      frontApart: { target: [0.7, 7.6, 0], turn: 0, tilt: 0.05, w: 13, h: 16.8 },
      solvents: { target: aim('solvents', 0, 1.35), turn: 0.3, tilt: 0.16, w: 7, h: 4.2 },
      pump: { target: aim('pump'), turn: 0.28, tilt: 0.16, w: 6.4, h: 3 },
      sampler: { target: aim('sampler'), turn: 0.28, tilt: 0.3, w: 6.4, h: 3.1 },
      oven: { target: aim('oven'), turn: 0.28, tilt: 0.2, w: 6.4, h: 3 },
      column: { target: aim('column', -0.1, 0.05), turn: 0.12, tilt: 0.18, w: 5, h: 2.3 },
      detector: { target: aim('detector'), turn: 0.28, tilt: 0.26, w: 6.4, h: 2.9 },
    },
  });
  const { scene } = lab;
  const M = {
    case: paint(), bay: graphite({ color: '#39434c', roughness: 0.6 }), dark: graphite(), steel: steel(), brushed: brushed(), gun: darkSteel(),
    peek: peek(), ptfe: ptfe(), blue: plastic('#2f6fb0'), glass: glass(), seam: graphite({ color: '#1c2329', roughness: 0.8 }), cut: cutFace(),
  };
  const X90 = [Math.PI / 2, 0, 0], Z90 = [0, 0, Math.PI / 2];
  const groups = {}, rings = {};
  const metalLine = (g, pts, r = 0.028, bend = 0.12) => put(g, new THREE.TubeGeometry(route(pts, bend), 60, r, 8), M.steel);
  const nut = (g, at, turn = X90, r = 0.09, m = M.gun) => put(g, hex(r, 0.14), m, at, { turn });
  const tag = (g, lines, w, h, at, opt, turn) => { const d = decal(lines, w, h, opt); return put(g, d.geometry, d.material, at, { cast: false, turn }); };

  // A module: casing with an open bay, status light, name and side vents.
  function module(id, name) {
    const { y, h } = STACK[id], g = new THREE.Group();
    g.userData = { part: id, y }; g.position.y = y; scene.add(g); groups[id] = g;
    const bw = 4.5, bh = h - 0.36, depth = 1.5;
    put(g, rounded(W, h, D - depth, 0.14), M.case, [0, 0, -depth / 2]);
    put(g, plate(roundRect(W, h, 0.14), depth + 0.12, { holes: [roundRect(bw, bh, 0.08, -0.22).reverse()], bevel: 0.05 }), M.case, [0, 0, FRONT - (depth + 0.12) / 2]);
    put(g, new THREE.PlaneGeometry(bw + 0.1, bh + 0.1), M.bay, [-0.22, 0, FRONT - depth + 0.02]);
    put(g, rounded(W - 0.3, 0.1, D - 0.3, 0.04), M.seam, [0, -h / 2 - 0.04, 0]);
    put(g, new THREE.CapsuleGeometry(0.035, h * 0.36, 4, 10), new THREE.MeshStandardMaterial({ color: '#0f5132', emissive: '#22c55e', emissiveIntensity: 1.3, roughness: 0.4 }), [2.38, h * 0.16, FRONT + 0.005], { cast: false });
    tag(g, [name], 0.66, 0.11, [2.38, -0.08 - 0.33 - (h - 1.5) * 0.12, FRONT + 0.003], { size: 0.85, ink: '#33424c' }, [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) put(g, rounded(0.03, h * 0.5, 0.09, 0.012, 2), M.seam, [s * W / 2, 0, -1.5 + i * 0.22], { cast: false });
    // Frame that lights up when the module is picked.
    rings[id] = put(g, plate(roundRect(W + 0.16, h + 0.1, 0.18), 0.07, { holes: [roundRect(W - 0.02, h - 0.08, 0.12).reverse()], bevel: 0.015 }), new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0ea5e9', emissiveIntensity: 0.6 }), [0, 0, FRONT + 0.01], { cast: false });
    rings[id].visible = false;
    g.floor = -bh / 2; g.back = FRONT - depth + 0.05;
    return g;
  }
  const Zf = FRONT - 0.55; // working plane inside the bays

  // ---- Bottles in their tray
  const top = new THREE.Group(); top.userData = { part: 'solvents', y: STACK.solvents.y }; top.position.y = STACK.solvents.y; scene.add(top); groups.solvents = top;
  put(top, plate(roundRect(W, D, 0.2), 0.42, { holes: [roundRect(W - 0.24, D - 0.24, 0.12).reverse()], bevel: 0.04 }), M.case, [0, 0.06, 0], { turn: X90 });
  put(top, rounded(W - 0.1, 0.1, D - 0.1, 0.03), M.bay, [0, -0.1, 0]);
  rings.solvents = put(top, plate(roundRect(W + 0.16, 0.52, 0.16), 0.07, { holes: [roundRect(W - 0.02, 0.36, 0.08).reverse()], bevel: 0.015 }), new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0ea5e9', emissiveIntensity: 0.6 }), [0, 0.06, FRONT + 0.01], { cast: false });
  rings.solvents.visible = false;
  function bottle(g, x, z, lines, color, cap, level, s = 1) {
    const b = new THREE.Group(); b.position.set(x, -0.04, z); b.scale.setScalar(s); g.add(b);
    const shell = [[0, 0.02], [0.78, 0.02], [0.86, 0.1], [0.86, 1.42], [0.83, 1.55], [0.74, 1.68], [0.42, 1.88], [0.36, 1.96], [0.36, 2.16]];
    put(b, turned(shell), M.glass, null, { cast: false }).renderOrder = 5;
    put(b, turned([[0, 0.07], [0.74, 0.07], [0.8, 0.13], [0.8, level], [0, level]]), liquid(color));
    const skin = put(b, turned([[0, 0.05], [0.82, 0.05], [0.84, 0.12], [0.84, 1.2], [0, 1.2]]), M.glass); skin.visible = false;
    put(b, knurl(0.46, 0.36, 30), cap, [0, 2.3, 0]);
    put(b, turned(rod(0.2, 2.46, 2.58, 0.02)), M.ptfe);
    // Pick-up line and its sinker filter.
    put(b, new THREE.CylinderGeometry(0.035, 0.035, 2.25, 10), M.ptfe, [0, 1.35, 0]);
    put(b, turned(rod(0.1, 0.12, 0.46, 0.03)), darkSteel({ roughness: 0.7 }));
    const paper = decal(lines, 1.05, 0.52, { back: '#fdfdfb', size: 0.62 });
    const wrap = turned([[0.868, 0.52], [0.868, 1.04]], { seg: 24, from: -0.62, sweep: 1.24 });
    const uv = wrap.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) / 0.52);
    paper.geometry.dispose();
    put(b, wrap, paper.material, null, { cast: false }).renderOrder = 6;
    return b;
  }
  bottle(top, -1.3, 0.35, ['A', 'Water + buffer'], '#a9dcf5', M.blue, 1.18);
  bottle(top, 1.3, 0.35, ['B', 'Acetonitrile'], '#f6cf83', plastic('#d28b1c'), 0.98);

  // ---- Pump and degasser
  const pump = module('pump', 'PUMP');
  // Degasser: vacuum chamber with a coil of thin gas-permeable tubing behind a window.
  put(pump, rounded(1.15, 1.06, 0.5, 0.06), M.dark, [-1.78, 0, Zf - 0.35]);
  const coil = (r, turns, len, n = 160) => new THREE.CatmullRomCurve3(Array.from({ length: n }, (_, i) => new THREE.Vector3((i / (n - 1) - 0.5) * len, Math.cos(i / n * turns * 6.283) * r, Math.sin(i / n * turns * 6.283) * r)));
  put(pump, new THREE.TubeGeometry(coil(0.17, 9, 0.8), 260, 0.024, 7), M.ptfe, [-1.78, 0.2, Zf - 0.06]);
  put(pump, new THREE.TubeGeometry(coil(0.17, 9, 0.8), 260, 0.024, 7), M.ptfe, [-1.78, -0.24, Zf - 0.06]);
  put(pump, rounded(1.02, 0.94, 0.42, 0.05), glass({ body: 0.1 }), [-1.78, 0, Zf - 0.05], { cast: false }).renderOrder = 5;
  // Proportioning valve: opens for A and B in turn to set the blend.
  put(pump, turned(rod(0.27, 0, 0.42, 0.04)), M.ptfe, [-0.78, 0.02, Zf - 0.35], { turn: X90 });
  put(pump, rounded(0.36, 0.36, 0.5, 0.05), M.dark, [-0.78, 0.02, Zf - 0.55]);
  for (const a of [0.6, 2.2, 3.7, 5.3]) nut(pump, [-0.78 + Math.cos(a) * 0.17, 0.02 + Math.sin(a) * 0.17, Zf + 0.09], X90, 0.05, M.blue);
  // Two pump heads, sawn open: a sapphire piston, and a ball valve below and above.
  const heads = [0.15, 1.32].map((x, i) => {
    const h = new THREE.Group(); h.position.set(x, 0, Zf - 0.12); h.scale.y = 0.8; pump.add(h);
    put(h, plate(roundRect(0.92, 0.86, 0.08), 0.62, { holes: [roundRect(0.62, 0.26, 0.05, 0.06).reverse()], bevel: 0.03 }), M.brushed);
    put(h, new THREE.PlaneGeometry(0.76, 0.3), new THREE.MeshStandardMaterial({ color: '#bfe6fb', emissive: '#38a7e0', emissiveIntensity: 0.25, roughness: 0.3 }), [0.06, 0, -0.1], { cast: false });
    const piston = put(h, new THREE.CylinderGeometry(0.095, 0.095, 0.5, 24), ptfe({ color: '#fbfdff', roughness: 0.08 }), [0.3, 0, 0.06], { turn: Z90 });
    put(h, turned(ring(0.1, 0.17, -0.045, 0.045, 0.01), { closed: true }), M.dark, [0.31, 0, 0.06], { turn: Z90 });
    put(h, turned(rod(0.21, 0, 0.3, 0.03)), M.steel, [0.46, 0, 0], { turn: [0, 0, -Math.PI / 2] });
    for (const [bx, by] of [[-0.36, 0.33], [0.36, 0.33], [-0.36, -0.33], [0.36, -0.33]]) put(h, turned([[0, 0.05], [0.028, 0.05], [0.028, 0.07], [0.055, 0.07], [0.055, 0], [0, 0]].reverse(), { seg: 20 }), M.gun, [bx, by, 0.31], { turn: X90 });
    const balls = [-1, 1].map((s) => {
      put(h, hex(0.17, 0.24), M.gun, [-0.16, s * 0.53, 0.02]);
      put(h, turned(rod(0.12, -0.05, 0.05)), M.steel, [-0.16, s * 0.68, 0.02]);
      put(h, turned(ring(0.05, 0.1, -0.07, 0.07, 0.01), { closed: true }), glass({ body: 0.2 }), [-0.16, s * 0.29, 0.31], { cast: false });
      return put(h, new THREE.SphereGeometry(0.055, 16, 12), plastic('#d2203f'), [-0.16, s * 0.29, 0.33]);
    });
    return { piston, balls, phase: i * Math.PI };
  });
  put(pump, knurl(0.17, 0.2, 18), M.dark, [1.9, 0.42, Zf + 0.1], { turn: X90 }); // purge valve
  put(pump, rounded(0.26, 0.26, 0.3, 0.04), M.steel, [1.9, 0.42, Zf - 0.12]);
  const zc = Zf - 0.1;
  metalLine(pump, [[-0.78, -0.2, Zf - 0.1], [-0.78, -0.62, zc], [-0.01, -0.62, zc], [-0.01, -0.5, zc]]);
  metalLine(pump, [[-0.01, 0.5, zc], [-0.01, 0.62, zc], [0.62, 0.62, zc], [0.62, -0.62, zc], [1.16, -0.62, zc], [1.16, -0.5, zc]]);
  metalLine(pump, [[1.16, 0.5, zc], [1.16, 0.62, zc], [1.9, 0.62, zc], [1.9, 0.5, zc]]);
  metalLine(pump, [[-1.4, -0.24, Zf], [-1.02, -0.24, Zf], [-1.02, -0.06, Zf + 0.16], [-0.93, -0.06, Zf + 0.1]], 0.03, 0.06);
  metalLine(pump, [[-1.4, 0.2, Zf], [-1.02, 0.2, Zf], [-1.02, 0.12, Zf + 0.16], [-0.93, 0.12, Zf + 0.1]], 0.03, 0.06);

  // ---- Autosampler
  const sampler = module('sampler', 'SAMPLER');
  const tray = -0.42;
  put(sampler, rounded(2.7, 0.14, 1.2, 0.04), M.dark, [-1, tray - 0.32, Zf - 0.1]);
  put(sampler, plate(roundRect(2.6, 1.1, 0.06), 0.07, { holes: [].concat(...[0, 1, 2].map((r) => Array.from({ length: 6 }, (_, c) => circle(0.145, 20, -1.05 + c * 0.42, -0.36 + r * 0.36).reverse()))), bevel: 0.01 }), M.brushed, [-1, tray + 0.02, Zf - 0.1], { turn: X90 });
  const VIAL = ['#f4b860', '#8fd0c6', '#f1a08c', '#b8d4ec', '#d9b6e2', '#f7de9b'];
  const vialGlass = glass({ body: 0.12, edge: 0.7 }), capMat = plastic('#2b6cb0'), septum = plastic('#c94f3d');
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
    const at = [-2.05 + c * 0.42, tray - 0.24, Zf - 0.46 + r * 0.36];
    put(sampler, turned([[0, 0], [0.12, 0], [0.13, 0.02], [0.13, 0.38], [0.08, 0.44], [0.08, 0.5]], { seg: 24 }), vialGlass, at, { cast: false }).renderOrder = 5;
    put(sampler, new THREE.CylinderGeometry(0.11, 0.11, 0.26, 18), plastic(VIAL[(c + r * 2) % 6], { transparent: true, opacity: 0.85 }), [at[0], at[1] + 0.15, at[2]]);
    put(sampler, turned(ring(0.045, 0.1, 0.47, 0.6, 0.015), { closed: true, seg: 24 }), capMat, at);
    put(sampler, new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14), septum, [at[0], at[1] + 0.58, at[2]]);
  }
  // Needle arm on its rail. It draws from a vial, then delivers at the seat beside the valve.
  put(sampler, rounded(4.2, 0.1, 0.1, 0.03), M.steel, [-0.25, 0.68, Zf - 0.55]);
  put(sampler, rounded(4.2, 0.1, 0.1, 0.03), M.steel, [-0.25, 0.5, Zf - 0.55]);
  const NZ = Zf + 0.26; // over the front row of vials
  const arm = new THREE.Group(); sampler.add(arm);
  put(arm, rounded(0.42, 0.42, 0.22, 0.05), M.dark, [0, 0.58, Zf - 0.45]);
  put(arm, rounded(0.2, 0.2, 0.62, 0.04), M.case, [0, 0.62, Zf - 0.14]);
  put(arm, rounded(0.09, 0.72, 0.07, 0.02), M.steel, [0, 0.39, NZ - 0.115]); // the rail the needle slides on
  const needle = new THREE.Group(); arm.add(needle);
  put(needle, rounded(0.17, 0.26, 0.17, 0.04), M.blue, [0, 0.58, NZ]);
  put(needle, new THREE.CylinderGeometry(0.022, 0.022, 0.42, 12), M.steel, [0, 0.27, NZ]);
  put(needle, new THREE.CylinderGeometry(0.022, 0.002, 0.06, 12), M.steel, [0, 0.03, NZ]);
  const SEAT = [0.72, -0.3];
  put(sampler, turned(rod(0.17, -0.12, 0.1, 0.03)), M.peek, [SEAT[0], SEAT[1], NZ]);
  put(sampler, rounded(0.4, 0.5, 0.4, 0.05), M.dark, [SEAT[0], SEAT[1] - 0.36, NZ - 0.05]);
  // Six-port valve, with the sample loop across two ports.
  const VX = 1.5, VY = -0.28;
  put(sampler, turned(rod(0.44, 0, 0.36, 0.05)), M.brushed, [VX, VY, Zf - 0.3], { turn: X90 });
  put(sampler, turned(rod(0.3, 0, 0.5, 0.04)), M.dark, [VX, VY, Zf - 0.72], { turn: X90 });
  put(sampler, turned(rod(0.09, 0, 0.05, 0.02)), M.gun, [VX, VY, Zf + 0.06], { turn: X90 });
  const port = (i) => [VX + Math.cos(i * Math.PI / 3 + Math.PI / 6) * 0.29, VY + Math.sin(i * Math.PI / 3 + Math.PI / 6) * 0.29];
  for (let i = 0; i < 6; i++) { const [x, y] = port(i); nut(sampler, [x, y, Zf + 0.12], X90, 0.075, M.peek); }
  const loopCurve = new THREE.CatmullRomCurve3([[...port(0), Zf + 0.12], [...port(0), Zf + 0.34], ...Array.from({ length: 40 }, (_, i) => [VX + 0.12 + Math.cos(i / 40 * 18.8 + 0.6) * 0.24, 0.42 + Math.sin(i / 40 * 18.8 + 0.6) * 0.24, Zf + 0.3 - i * 0.006]), [...port(1), Zf + 0.34], [...port(1), Zf + 0.12]].map((q) => new THREE.Vector3(...q)));
  put(sampler, new THREE.TubeGeometry(loopCurve, 260, 0.024, 8), M.steel);
  metalLine(sampler, [[SEAT[0], SEAT[1] - 0.05, NZ + 0.14], [SEAT[0], SEAT[1] - 0.05, NZ + 0.26], [port(3)[0], port(3)[1], NZ + 0.26], [port(3)[0], port(3)[1], Zf + 0.12]], 0.024, 0.08);

  // ---- Column oven and column
  const oven = module('oven', 'OVEN');
  const heat = new THREE.MeshStandardMaterial({ color: '#8a4a33', emissive: '#ff6a2a', emissiveIntensity: 0.22, metalness: 0.5, roughness: 0.5 });
  put(oven, rounded(3.7, 1.35, 0.14, 0.04), M.cut, [-0.3, 0, FRONT - 1.4]);
  for (let i = 0; i < 24; i++) put(oven, rounded(0.06, 1.2, 0.26, 0.02, 2), i % 2 ? M.brushed : heat, [-2.03 + i * 0.15, 0, FRONT - 1.24]);
  for (const y of [-0.68, 0.68]) put(oven, rounded(3.5, 0.05, 0.05, 0.02), new THREE.MeshStandardMaterial({ color: '#ff8a4c', emissive: '#ff6a2a', emissiveIntensity: 1.2 }), [-0.3, y, FRONT - 1.05], { cast: false });
  const screen = tag(oven, ['30.0 °C'], 0.78, 0.26, [-1.75, -0.66, Zf + 0.12], { back: '#0d1a16', ink: '#7ff0b2', size: 0.8 });
  screen.material.emissive = new THREE.Color('#ffffff'); screen.material.emissiveMap = screen.material.map; screen.material.emissiveIntensity = 0.6;
  put(oven, rounded(0.9, 0.36, 0.1, 0.04), M.dark, [-1.75, -0.66, Zf + 0.05]);
  const col = new THREE.Group(); col.userData = { part: 'column' }; col.position.set(-0.3, 0.05, Zf); oven.add(col); groups.column = col;
  const CL = 1.35;
  put(col, turned(rod(0.17, -CL, CL, 0.02)), M.brushed, null, { turn: Z90 });
  for (const s of [-1, 1]) {
    put(col, hex(0.26, 0.36), M.steel, [s * (CL + 0.02), 0, 0], { turn: Z90 });
    put(col, turned(rod(0.19, -0.13, 0.13, 0.03)), M.steel, [s * (CL + 0.26), 0, 0], { turn: Z90 });
    put(col, knurl(0.15, 0.24, 16), M.peek, [s * (CL + 0.5), 0, 0], { turn: Z90 });
    put(oven, rounded(0.16, 0.24, 0.62, 0.04), M.dark, [-0.3 + s * 0.85, -0.16, Zf - 0.28]);
    put(oven, turned(ring(0.18, 0.24, -0.09, 0.09, 0.02), { closed: true, from: 1.9, sweep: 4.0 }), M.dark, [-0.3 + s * 0.85, 0.05, Zf], { turn: Z90 }).material.side = THREE.DoubleSide;
  }
  const lab2 = turned([[0.174, -0.62], [0.174, 0.62]], { seg: 20, from: -0.95, sweep: 1.9 });
  const luv = lab2.attributes.uv; for (let i = 0; i < luv.count; i++) { const u = luv.getX(i); luv.setXY(i, luv.getY(i) / 1.24, 1 - u); }
  put(col, lab2, decal(['C18   150 × 4.6 mm   5 µm   FLOW →'], 1.24, 0.33, { back: '#f7f8f6', size: 0.34 }).material, null, { turn: [0, 0, -Math.PI / 2], cast: false });
  rings.column = put(col, plate(roundRect(4.05, 0.72, 0.2), 0.05, { holes: [roundRect(3.93, 0.6, 0.15).reverse()], bevel: 0.012 }), new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0ea5e9', emissiveIntensity: 0.6 }), [0, 0, 0.1], { cast: false });
  rings.column.visible = false;

  // ---- UV detector: lamp, lens, flow cell, diode array
  const det = module('detector', 'DETECTOR');
  put(det, rounded(4.2, 0.1, 1.1, 0.03), M.dark, [-0.25, -0.5, Zf - 0.15]);
  const uv = new THREE.MeshBasicMaterial({ color: '#a26bff', transparent: true, opacity: 0.85 });
  put(det, plate(roundRect(0.92, 0.86, 0.08), 0.8, { holes: [roundRect(0.6, 0.56, 0.06).reverse()], bevel: 0.03 }), M.brushed, [-1.88, -0.02, Zf - 0.12]);
  for (let i = 0; i < 5; i++) put(det, rounded(0.94, 0.035, 0.84, 0.01, 2), M.gun, [-1.88, 0.46 + i * 0.05, Zf - 0.12]);
  put(det, turned([[0, -0.2], [0.12, -0.2], [0.17, -0.1], [0.17, 0.1], [0.1, 0.21], [0, 0.22]], { seg: 30 }), glass({ color: '#b79cff', body: 0.3 }), [-1.88, -0.02, Zf], { cast: false });
  const bulb = put(det, new THREE.SphereGeometry(0.075, 18, 14), new THREE.MeshBasicMaterial({ color: '#f3eaff' }), [-1.88, -0.02, Zf], { cast: false });
  const glow = put(det, new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: texture(128, 128, (g) => { const k = g.createRadialGradient(64, 64, 2, 64, 64, 62); k.addColorStop(0, 'rgba(214,190,255,1)'); k.addColorStop(0.35, 'rgba(162,107,255,.45)'); k.addColorStop(1, 'rgba(162,107,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); }), transparent: true, depthWrite: false }), [-1.88, -0.02, Zf + 0.31], { cast: false, receive: false });
  put(det, new THREE.CylinderGeometry(0.035, 0.035, 3.1, 14), uv, [-0.1, -0.02, Zf], { turn: Z90, cast: false, receive: false });
  put(det, new THREE.SphereGeometry(0.24, 30, 20).scale(0.32, 1, 1), glass({ color: '#9ccbe0', body: 0.25, edge: 0.8 }), [-1.02, -0.02, Zf], { cast: false });
  put(det, turned(ring(0.23, 0.3, -0.06, 0.06, 0.015), { closed: true }), M.dark, [-1.02, -0.02, Zf], { turn: Z90 });
  put(det, rounded(0.14, 0.3, 0.14, 0.03), M.dark, [-1.02, -0.36, Zf]);
  // Flow cell block, cut open along the light path.
  put(det, plate(roundRect(1.05, 0.72, 0.06), 0.6, { holes: [roundRect(0.72, 0.2, 0.03).reverse()], bevel: 0.025 }), M.steel, [0, -0.02, Zf - 0.05]);
  put(det, new THREE.PlaneGeometry(0.76, 0.24), new THREE.MeshStandardMaterial({ color: '#dff1fa', roughness: 0.2 }), [0, -0.02, Zf - 0.12], { cast: false });
  for (const s of [-1, 1]) { put(det, turned(rod(0.14, 0, 0.05, 0.01)), glass({ body: 0.3 }), [s * 0.52, -0.02, Zf], { turn: Z90 }); nut(det, [s * 0.3, -0.02 + s * 0.4, Zf], [0, 0, 0], 0.09, M.peek); }
  put(det, rounded(0.5, 0.86, 0.72, 0.05), M.dark, [1.45, -0.02, Zf - 0.1]);
  put(det, new THREE.PlaneGeometry(0.34, 0.5), new THREE.MeshStandardMaterial({ map: texture(128, 64, (g, w, h) => { g.fillStyle = '#10151a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { g.fillStyle = `hsl(${290 - i * 10} 70% 62%)`; g.fillRect(4 + i * 4.7, 10, 3, h - 20); } }), roughness: 0.3 }), [1.195, -0.02, Zf], { turn: [0, -Math.PI / 2, 0], cast: false });

  // ---- Waste, bench
  const waste = new THREE.Group(); waste.position.set(4.35, 0.06, 0.9); scene.add(waste);
  bottle(waste, 0, 0, ['WASTE', 'organic + aqueous'], '#d5c99a', plastic('#a83232'), 0.66);
  for (const [x, z] of [[-2.2, 1.6], [2.2, 1.6], [-2.2, -1.6], [2.2, -1.6]]) put(scene, turned(rod(0.22, 0, 0.16)), M.seam, [x, 0, z]);
  scene.add(shadowFloor(0));

  // ---- Tubing between modules. Each end belongs to a part, so the lines stretch when the stack comes apart.
  const F = FRONT + 0.3;
  const LINES = [
    { color: '#1f8fe0', pts: [['solvents', -1.3, 2.5, 0.35], ['solvents', -1.3, 2.95, 0.35], ['solvents', -2.3, 2.95, 1.7], ['solvents', -2.45, 0.6, F], ['pump', -2.2, 0.2, F], ['pump', -2.2, 0.2, Zf]] },
    { color: '#e8a020', pts: [['solvents', 1.3, 2.5, 0.35], ['solvents', 1.3, 3.15, 0.35], ['solvents', -2.05, 3.15, 1.9], ['solvents', -2.2, 0.6, F + 0.16], ['pump', -1.98, -0.24, F + 0.16], ['pump', -2.0, -0.24, Zf]] },
    { color: '#1fa7a0', pts: [['pump', 1.9, 0.3, Zf + 0.1], ['pump', 1.9, -0.3, F], ['sampler', 1.95, 0.7, F], ['sampler', port(5)[0], port(5)[1] + 0.2, F], ['sampler', ...port(5), Zf + 0.18]] },
    { color: '#1fa7a0', pts: [['sampler', ...port(4), Zf + 0.18], ['sampler', port(4)[0], port(4)[1] - 0.12, F], ['sampler', -2.4, -0.88, F], ['oven', -2.4, 0.5, F], ['oven', -2.38, 0.05, Zf + 0.2], ['oven', -2.1, 0.05, Zf]] },
    { color: '#1fa7a0', pts: [['oven', 1.6, 0.05, Zf], ['oven', 1.95, 0.05, Zf + 0.2], ['oven', 1.98, -0.3, F], ['detector', 1.1, 0.85, F], ['detector', -0.3, 0.8, F], ['detector', -0.3, -0.42, F - 0.2], ['detector', -0.3, -0.42, Zf]] },
    { color: '#8b8f4a', pts: [['detector', 0.3, 0.42, Zf], ['detector', 0.36, 0.5, F], ['detector', 2.6, 0.5, F], [null, 3.3, 2.0, 1.9], [null, 4.35, 3.1, 0.9], [null, 4.35, 2.5, 0.9]] },
  ];
  const at = (q) => new THREE.Vector3(q[1], q[2] + (q[0] ? groups[q[0]].position.y : 0), q[3]);
  const lines = LINES.map((l) => { const t = tubing(l.pts.map(at), { r: 0.05, color: l.color, bend: 0.4 }); scene.add(t.mesh); return { ...t, pts: l.pts }; });
  function settle() {
    for (const [id, s] of Object.entries(STACK)) groups[id].position.y = s.y + explodeT * s.apart * GAP;
    for (const l of lines) l.reroute(l.pts.map(at));
  }

  // ---- Picking
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), canvas = lab.renderer.domElement;
  let downAt = null;
  const roots = Object.values(groups);
  function hitPart(e) {
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, lab.camera);
    for (let o = ray.intersectObjects(roots, true)[0]?.object; o; o = o.parent) if (o.userData.part) return PARTS.find((q) => q.id === o.userData.part);
    return null;
  }
  let hoverAt = 0;
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons || performance.now() - hoverAt < 60) return;
    hoverAt = performance.now();
    canvas.style.cursor = hitPart(e) ? 'pointer' : 'grab';
  });
  // On a phone the tip covers the solvent lines, so it goes once it has been read or used.
  const tip = el.querySelector('#tip'), tipTimer = setTimeout(() => { if (stage.clientWidth < 600) tip.classList.add('gone'); }, 5000);
  canvas.addEventListener('pointerdown', () => { if (stage.clientWidth < 600) tip.classList.add('gone'); });
  canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
    const p = hitPart(e);
    if (p) select(p);
  });

  const markView = (name) => { for (const b of el.querySelectorAll('[data-cam]')) b.classList.toggle('on', b.dataset.cam === name); };
  function goTo(name) {
    lab.setView(exploded && name === 'whole' ? 'apart' : exploded && name === 'front' ? 'frontApart' : name);
    markView(name);
  }
  function select(part, zoom = true) {
    for (const b of partPills.querySelectorAll('button')) b.classList.toggle('on', b.dataset.part === part.id);
    for (const [id, r] of Object.entries(rings)) r.visible = id === part.id;
    if (zoom) goTo(part.id);
    nameParts();
    info.innerHTML = `<h3>${part.name}</h3>
      <div class="label">What it does</div><p>${part.what}</p>
      <div class="label">Why it matters</div><p>${part.why}</p>
      <div class="label">Where you set it in ChemStation</div><p>${part.chem}</p>
      <div class="label">When it goes wrong</div><p>${part.wrong}</p>
      <div class="label">Preventive care</div><p>${part.care}</p>
      ${part.id === 'detector' ? `<div class="btn-row" style="margin-top:12px"><a href="#flowcell" class="btn primary">Explore 3D UV Flow Cell &amp; Beer–Lambert →</a></div>` : ''}`;
  }

  // Names: the modules from afar, the working parts up close.
  const spot = (id, x, y, z = Zf + 0.2) => () => new THREE.Vector3(x, y + groups[id === 'column' ? 'oven' : id].position.y, z);
  const INSIDE = {
    solvents: [['Bottle A: water + buffer', -1.3, 1, 1.2, 'left'], ['Sinker filter', -1.3, 0.25, 0.5, 'left'], ['Bottle B: organic', 1.3, 0.9, 1.2, 'right'], ['Line to the degasser', -2.35, 1.5, 2.1, 'left']],
    pump: [['Degasser', -1.9, 0.3, Zf + 0.2, 'left'], ['Blending valve', -0.78, 0.02, Zf + 0.1, 'left'], ['Piston', 0.4, 0, Zf, 'right'], ['Check valve ball', 1.16, -0.23, Zf + 0.2, 'right'], ['Purge valve', 1.9, 0.42, Zf + 0.2, 'right']],
    sampler: [['Sample vials', -1.6, -0.2, Zf + 0.2, 'left'], ['Needle', 0, 0, 0, 'left', () => needle.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.58, NZ + 0.09))], ['Needle seat', 0.72, -0.3, NZ + 0.15, 'left'], ['Sample loop', 1.86, 0.44, Zf + 0.2, 'right'], ['Injection valve', 1.6, -0.28, Zf + 0.1, 'right']],
    oven: [['Heated block', -1.6, 0.55, 1, 'left'], ['Column', -0.8, 0.05, Zf + 0.17, 'left'], ['Temperature', -2.1, -0.52, Zf + 0.12, 'left']],
    column: [['Inlet end', -1.65, 0.05, Zf + 0.2, 'left'], ['Steel tube, packed inside', 0.6, 0.15, Zf + 0.1, 'right'], ['Outlet, to the detector', 1.4, 0.05, Zf + 0.1, 'right']],
    detector: [['UV lamp', -1.88, 0, Zf + 0.1, 'left'], ['Lens', -1.02, 0.15, Zf, 'left'], ['Flow cell, cut open', 0.1, 0, Zf, 'right'], ['Light sensor', 1.45, 0.1, Zf + 0.25, 'right']],
  };
  const SIDES = { solvents: ['left', 2.2, 1.2, 0.35], pump: ['left', -2.45, 0.4, FRONT], sampler: ['left', -2.5, 0.4, FRONT], oven: ['left', -2.5, 0.6, FRONT], column: ['right', 1.1, 0.05, Zf + 0.2], detector: ['left', -2.5, 0.3, FRONT] };
  function nameParts() {
    const v = lab.view;
    if (INSIDE[v]) { lab.labels.set(INSIDE[v].map(([text, x, y, z, side, f]) => ({ text, side, at: f || spot(v, x, y, z) }))); return; }
    lab.labels.set([...PARTS.map((q) => ({ text: q.name, side: SIDES[q.id][0], at: spot(q.id, q.id === 'solvents' ? -2.1 : SIDES[q.id][1], SIDES[q.id][2], SIDES[q.id][3]), onClick: () => select(q) })),
      { text: 'Waste', side: 'right', at: new THREE.Vector3(4.9, 1.2, 1.4) }]);
  }

  partPills.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-part]'); if (!b) return;
    const pt = PARTS.find((x) => x.id === b.dataset.part);
    if (pt) select(pt);
  });

  el.querySelector('#explode').addEventListener('click', (e) => {
    exploded = !exploded;
    e.target.classList.toggle('on', exploded);
    e.target.textContent = exploded ? 'Put it together' : 'Pull stack apart';
    goTo('whole'); nameParts();
  });
  el.querySelector('.stage-bar').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.cam) { goTo(b.dataset.cam); nameParts(); }
    if (b.id === 'names') { lab.labels.show(!lab.labels.shown); b.classList.toggle('on', lab.labels.shown); }
  });
  el.querySelector('#pauseFlow').addEventListener('click', (e) => {
    flowPaused = !flowPaused;
    e.target.classList.toggle('on', flowPaused);
    e.target.textContent = flowPaused ? 'Resume flow' : 'Pause flow';
  });

  const smooth = (q) => { const x = Math.min(1, Math.max(0, q)); return x * x * (3 - 2 * x); };
  let t = 0;
  lab.onFrame((dt) => {
    const goal = exploded ? 1 : 0;
    if (Math.abs(goal - explodeT) > 1e-4) {
      explodeT = lab.still ? goal : explodeT + (goal - explodeT) * (1 - Math.exp(-dt * 5));
      if (Math.abs(goal - explodeT) < 0.002) explodeT = goal;
      settle();
    }
    if (flowPaused) return;
    t += dt;
    // A then B takes its turn at the blending valve; after that the blend moves at one speed.
    for (const l of lines) l.tick(dt * 0.7);
    for (const h of heads) {
      const a = t * 2.4 + h.phase, drawing = Math.cos(a) > 0; // piston pulling back fills the head
      h.piston.position.x = 0.27 + Math.sin(a) * 0.15;
      h.balls[0].position.y += ((drawing ? -0.255 : -0.32) - h.balls[0].position.y) * 0.3; // the ball lifts to let liquid through
      h.balls[1].position.y += ((drawing ? 0.255 : 0.32) - h.balls[1].position.y) * 0.3;
    }
    // Needle: over the vial, down, up, across to the seat, down, up.
    const c = (t / 7) % 1, vial = -2.05 + (Math.floor(t / 7) % 6) * 0.42;
    const over = smooth((c - 0.4) / 0.14) - smooth((c - 0.86) / 0.14);
    arm.position.x = vial + (SEAT[0] - vial) * over;
    needle.position.y = -0.4 * (smooth((c - 0.06) / 0.08) - smooth((c - 0.3) / 0.08)) - 0.24 * (smooth((c - 0.56) / 0.06) - smooth((c - 0.78) / 0.06));
    const flick = 1 + Math.sin(t * 23) * 0.02;
    glow.scale.setScalar(flick); bulb.scale.setScalar(flick);
  });

  el.querySelector('#pauseFlow').textContent = flowPaused ? 'Resume flow' : 'Pause flow';
  settle(); lab.start(); select(PARTS.find((x) => x.id === 'pump'), false); nameParts();
  el.querySelector('#names').classList.toggle('on', lab.labels.shown);
  mountQuiz(el, 'instrument');
  return () => { clearTimeout(tipTimer); lab.dispose(); };
}
