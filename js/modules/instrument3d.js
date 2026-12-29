import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { applyStudioEnv, makeGlowSprite, makeLabel as label, fitWidth } from '../scene-env.js';
import { mountQuiz } from '../quiz-ui.js';

// Original generic modular HPLC stack, top to bottom. No vendor trade dress.
const PARTS = [
  {
    id: 'solvents', name: 'Solvent bottles', y: 6.15, h: 1.4, color: 0x38bdf8,
    what: 'Bottle A holds water or aqueous buffer; bottle B holds organic solvent (acetonitrile or methanol). Inlet sinker filters keep particles out of the lines.',
    why: 'The pump draws from these bottles for the entire run. Dust, microbes in old buffer, or dissolved air all end up in your column or detector.',
    chem: 'Solvent names, bottle fill levels, and which channel (A, B, C, D) feeds each percentage.',
    wrong: 'An empty or loose bottle lets the pump pull air: pressure ripples and retention times jump. Old aqueous buffer grows microbes that clog inlet frits.',
  },
  {
    id: 'detector', name: 'UV detector', y: 4.5, h: 1.05, color: 0xa78bfa,
    what: 'Shines UV light through a tiny flow cell (~10 µL) and measures how much light the eluting band absorbs. A diode-array detector (DAD) captures every wavelength at once.',
    why: 'Absorbance follows Beer–Lambert (A = ε · path · concentration), so peak area tracks concentration. Each compound has its own absorption bands, so the wavelength decides which ones you see well.',
    chem: 'Signal wavelength, bandwidth, reference wavelength, and peak width / data rate.',
    wrong: 'Air bubbles in the flow cell cause razor-thin spikes. An aging lamp creates fuzzy baseline noise. Working near a solvent’s UV cutoff makes the baseline climb during gradients.',
  },
  {
    id: 'oven', name: 'Column oven', y: 3.15, h: 1.05, color: 0xfb7185,
    what: 'Holds the column at a steady temperature (often 30–40 °C) and pre-heats incoming solvent.',
    why: 'Retention shifts roughly 1–2% per °C. Without an oven, peaks drift as the room warms. Higher temperatures also thin the mobile phase and lower backpressure.',
    chem: 'Left/right temperature setpoints and ready/not-ready temperature tolerance.',
    wrong: 'Starting a sequence before the oven equilibrates causes retention drift on the first few injections.',
  },
  {
    id: 'sampler', name: 'Autosampler', y: 1.8, h: 1.05, color: 0xfbbf24,
    what: 'Draws an exact microliter volume from a sample vial with a precision needle and switches a high-pressure valve to sweep that plug onto the column.',
    why: 'Injection volume must be identical across standards and unknowns so peak areas compare fairly. Needle washing removes sticky traces between vials.',
    chem: 'Injection volume, draw speed, needle wash, and sequence vial positions.',
    wrong: 'Poor needle washing causes carryover peaks in blanks. Sample dissolved in 100% organic splits or fronts early peaks.',
  },
  {
    id: 'pump', name: 'Pump & degasser', y: 0.45, h: 1.2, color: 0x34d399,
    what: 'Dual reciprocating pistons deliver steady flow against hundreds of bar while a proportioning valve blends A and B. The inline vacuum degasser strips dissolved air first.',
    why: 'Retention time depends directly on flow and %B precision. Removing dissolved air prevents bubbles from forming when pressure drops in the detector.',
    chem: 'Flow rate, %B or gradient timetable, and min/max pressure limits.',
    wrong: 'Rhythmic pressure ripples mean a bubble or sticky check valve. Steady high pressure means a blockage; low pressure means a leak or empty bottle.',
  },
  {
    id: 'column', name: 'C18 Column', y: 3.15, h: 0, color: 0x94a3b8, inside: 'oven',
    what: 'A stainless-steel tube packed with porous C18-coated silica beads where molecules actually separate.',
    why: 'Each compound spends a different fraction of time stuck to the C18 chains (retention factor k), so they travel at different average speeds.',
    chem: 'Column description and serial tracking; flow, gradient and temperature are set in the method.',
    wrong: 'An inlet void splits every peak; a plugged frit raises pressure; worn C18 exposes silanols, which make basic compounds tail.',
  },
];

// Tubing. Each bottle has its own line to the pump, which blends them and sends one line on.
const TUBES = [
  { color: 0x38bdf8, path: [[-1.25, 6.95, 0], [-1.25, 7.25, 0], [-3.65, 7.25, 0.9], [-3.65, 0.6, 0.9], [-2.5, 0.6, 0.9]] },
  { color: 0xfbbf24, path: [[1.25, 6.95, 0], [1.25, 7.45, 0], [-3.95, 7.45, 0.4], [-3.95, 0.35, 0.4], [-2.5, 0.35, 0.4]] },
  { color: 0x38bdf8, path: [
    [-2.5, 0.45, 1.4], [-3.25, 0.45, 1.4], [-3.25, 1.8, 1.4], [-2.5, 1.8, 1.4],
    [-2.5, 1.8, 1.7], [-3.25, 1.8, 2.0], [-3.25, 3.15, 2.0], [-1.95, 3.15, 2.0],
    [1.95, 3.15, 2.0],
    [3.45, 3.15, 2.0], [3.45, 4.5, 2.0], [2.65, 4.5, 2.0],
    [3.45, 4.5, 1.0], [3.45, -0.6, 1.0], [4.65, -0.6, 1.0],
  ] },
];

export function mount(el) {
  el.innerHTML = `
    <h1>The instrument, part by part</h1>
    <p class="question">Why degas? Why a column oven? Why does the detector need a specific wavelength?</p>
    <p class="lead">Click any module in the 3D stack (or pick one below) to inspect what it does, why it matters, where you set it in ChemStation, and how it fails. Watch water (blue) and organic (amber) leave their bottles, meet in the pump and travel on: bottles → pump → autosampler → column → UV detector → waste.</p>
    <div class="grid lab side">
      <div>
        <div class="stage" id="stage" style="height:540px">
          <div class="overlay">Click a module · drag to rotate · scroll to zoom</div>
          <div class="stage-bar">
            <button class="stage-btn" id="explode">Pull stack apart</button>
            <button class="stage-btn" id="front">Front view</button>
            <button class="stage-btn" id="pauseFlow">Pause flow</button>
          </div>
        </div>
        <div class="part-pills" id="partPills">
          ${PARTS.map((pt) => `<button class="chip" data-part="${pt.id}">${pt.name}</button>`).join('')}
        </div>
      </div>
      <div class="panel info" id="info">
        <h3>Pick a module</h3>
        <p class="hint">Start with the <b>Pump &amp; degasser</b> at the bottom and follow the glowing blue solvent path up through the stack.</p>
      </div>
    </div>`;

  const stage = el.querySelector('#stage');
  const info = el.querySelector('#info');
  const partPills = el.querySelector('#partPills');

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x090f1e);
  const disposeEnv = applyStudioEnv(renderer, scene);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 5; controls.maxDistance = 40; controls.maxPolarAngle = Math.PI * 0.55;

  const camGoalPos = new THREE.Vector3(8.5, 5.8, 14);
  const camGoalTgt = new THREE.Vector3(0, 3.1, 0);
  let camLerping = false;
  function home() {
    camGoalPos.set(8.8, 6.0, 15);
    camGoalTgt.set(0, 3.3, 0);
    fitWidth(camera, camGoalPos, camGoalTgt, 5.6);
  }
  function frontView() {
    camGoalPos.set(0, 4.2, 18);
    camGoalTgt.set(0, 3.4, 0);
    fitWidth(camera, camGoalPos, camGoalTgt, 5.6);
    camLerping = true;
  }
  camera.position.copy(camGoalPos);
  controls.target.copy(camGoalTgt);
  controls.addEventListener('start', () => { camLerping = false; });

  scene.add(new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 0.75));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(7, 13, 10); scene.add(sun);
  const rim = new THREE.DirectionalLight(0x38bdf8, 0.8); rim.position.set(-8, 4, -8); scene.add(rim);

  const grid = new THREE.GridHelper(32, 24, 0x1e293b, 0x111a2e);
  grid.position.y = -1.35;
  scene.add(grid);

  const stack = new THREE.Group(); scene.add(stack);
  const meshes = [];
  const chassisMat = () => new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.12 });
  const darkBayMat = () => new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.3 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.22 });

  const pistons = [];
  let uvBeam = null;
  let uvHalo = null;
  let needle = null;

  for (const part of PARTS) {
    const g = new THREE.Group(); g.position.y = part.y; g.userData.baseY = part.y; stack.add(g);

    if (part.id === 'solvents') {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.22, 3.3), chassisMat()); tray.position.y = -0.6; g.add(tray);
      tray.userData.part = part; meshes.push(tray);
      for (const [x, liqCol, txt] of [[-1.25, 0x38bdf8, 'A: Water / Buffer'], [1.25, 0xfbbf24, 'B: Organic']]) {
        const glass = new THREE.Mesh(
          new THREE.CylinderGeometry(0.56, 0.56, 1.15, 28),
          new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.35, roughness: 0.08, clearcoat: 1 }),
        );
        glass.position.set(x, 0.08, 0); g.add(glass);
        const liquid = new THREE.Mesh(
          new THREE.CylinderGeometry(0.51, 0.51, 0.78, 24),
          new THREE.MeshStandardMaterial({ color: liqCol, emissive: liqCol, emissiveIntensity: 0.18, transparent: true, opacity: 0.75, roughness: 0.2 }),
        );
        liquid.position.set(x, -0.08, 0); g.add(liquid);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.28, 18), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.3 }));
        cap.position.set(x, 0.78, 0); g.add(cap);
        const dip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.25, 8), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
        dip.position.set(x, 0.12, 0); g.add(dip);
        g.add(label(txt, x * 1.25, 1.75, 0, 0.45));
        glass.userData.part = part; liquid.userData.part = part; meshes.push(glass, liquid);
      }
    } else if (part.id === 'column') {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.4, 24), steelMat);
      col.rotation.z = Math.PI / 2; col.position.set(0, 0, 2.0); g.add(col);
      for (const sx of [-1.72, 1.72]) {
        const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.22, 6), new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.25 }));
        nut.rotation.z = Math.PI / 2; nut.position.set(sx, 0, 2.0); g.add(nut);
      }
      col.userData.part = part; meshes.push(col);
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(5.1, part.h, 3.25), chassisMat()); g.add(box);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.12, 0.12, 3.27), new THREE.MeshStandardMaterial({ color: part.color, emissive: part.color, emissiveIntensity: 0.35, roughness: 0.3 }));
      stripe.position.y = part.h / 2 - 0.08; g.add(stripe);
      const bay = new THREE.Mesh(new THREE.BoxGeometry(3.7, part.h * 0.58, 0.12), darkBayMat());
      bay.position.set(-0.2, -0.05, 1.6); g.add(bay);
      // Status LED
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: part.color }));
      led.position.set(2.1, 0.1, 1.66); g.add(led);

      if (part.id === 'pump') {
        // Dual animated reciprocating pistons!
        for (const px of [-0.95, 0.45]) {
          const head = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.35, 16), steelMat);
          head.rotation.z = Math.PI / 2; head.position.set(px, -0.05, 1.68); g.add(head);
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 12), new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.6, roughness: 0.2 }));
          rod.rotation.z = Math.PI / 2; rod.position.set(px + 0.25, -0.05, 1.68); g.add(rod);
          pistons.push({ rod, baseX: px + 0.25, phase: px < 0 ? 0 : Math.PI });
        }
      } else if (part.id === 'sampler') {
        // Mini rack of colorful sample vials behind the bay
        const vialColors = [0xe4572e, 0x2a9d8f, 0xf3a712, 0x669bbc, 0x7b2d8b, 0x38bdf8];
        for (let i = 0; i < 6; i++) {
          const vx = -1.5 + i * 0.52;
          const v = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.34, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.7 }));
          v.position.set(vx, -0.1, 1.66); g.add(v);
          const vc = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.09, 12), new THREE.MeshStandardMaterial({ color: vialColors[i] }));
          vc.position.set(vx, 0.11, 1.66); g.add(vc);
        }
        needle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.012, 0.36, 8), steelMat);
        needle.position.set(-0.46, 0.25, 1.66); g.add(needle);
      } else if (part.id === 'detector') {
        // Glowing UV beam + optical halo inside window
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshBasicMaterial({ color: 0xc084fc }));
        lamp.position.set(-1.3, -0.05, 1.68); g.add(lamp);
        uvBeam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, 2.3, 10),
          new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.75 }),
        );
        uvBeam.rotation.z = Math.PI / 2; uvBeam.position.set(-0.15, -0.05, 1.68); g.add(uvBeam);
        uvHalo = makeGlowSprite(0xa855f7, 2.2, 0.65);
        uvHalo.position.set(-1.3, -0.05, 1.78); g.add(uvHalo);
      } else if (part.id === 'oven') {
        box.material.transparent = true; box.material.opacity = 0.32;
        bay.visible = false;
        const warmGlow = makeGlowSprite(0xfb7185, 3.6, 0.28);
        warmGlow.position.set(0, 0, 1.2); g.add(warmGlow);
      }

      g.add(label(part.name, 0, part.id === 'oven' ? 0.36 : 0.3, 1.78, part.id === 'oven' ? 0.38 : 0.44));
      box.userData.part = part; stripe.userData.part = part; bay.userData.part = part;
      meshes.push(box, stripe, bay);
    }
    // One clear outline marks the selected part, without recoloring anything.
    const size = part.id === 'column' ? [4.0, 0.62, 0.62] : part.id === 'solvents' ? [5.3, 1.75, 3.45] : [5.3, part.h + 0.08, 3.45];
    const outline = new THREE.Mesh(
      new THREE.BoxGeometry(...size),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.1, depthWrite: false }),
    );
    outline.add(new THREE.LineSegments(new THREE.EdgesGeometry(outline.geometry), new THREE.LineBasicMaterial({ color: 0x7dd3fc })));
    outline.position.set(0, part.id === 'solvents' ? 0.15 : 0, part.id === 'column' ? 2.0 : 0);
    outline.visible = false;
    g.add(outline);
    part.outline = outline;
    part.group = g;
  }

  const waste = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 20), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 }));
  waste.position.set(4.95, -0.9, 1.0); scene.add(waste);
  scene.add(label('Waste', 4.95, -0.12, 1.0, 0.4));

  // Capillary tubing and glowing solvent pulses.
  const lines = TUBES.map(({ color, path }) => {
    const curve = new THREE.CurvePath();
    for (let i = 0; i < path.length - 1; i++) {
      curve.add(new THREE.LineCurve3(new THREE.Vector3(...path[i]), new THREE.Vector3(...path[i + 1])));
    }
    const length = curve.getLength();
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 400, 0.052, 8, false),
      new THREE.MeshStandardMaterial({ color: 0x64748b, transparent: true, opacity: 0.55 }),
    );
    const n = Math.round(length * 2.1);
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshBasicMaterial({ color }), n);
    dots.frustumCulled = false;
    scene.add(tube, dots);
    return { curve, length, tube, dots, n };
  });

  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  let downAt = null;
  let hoveredPart = null;
  let selected = null;

  function hitPart(e) {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(meshes, false).find((h) => h.object.userData.part);
    return hit ? hit.object.userData.part : null;
  }

  renderer.domElement.addEventListener('pointermove', (e) => {
    const p = hitPart(e);
    hoveredPart = p;
    renderer.domElement.style.cursor = p ? 'pointer' : 'grab';
  });
  renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
    const p = hitPart(e);
    if (p) select(p);
  });

  function select(part) {
    selected = part;
    for (const b of partPills.querySelectorAll('button')) b.classList.toggle('on', b.dataset.part === part.id);
    for (const q of PARTS) q.outline.visible = q === part;
    // Lean toward the part, but keep the whole stack in view.
    camGoalPos.copy(camera.position);
    camGoalTgt.set(0, 3.3 + (part.group.position.y - 3.3) * 0.2, 0);
    camLerping = true;
    info.innerHTML = `<h3>${part.name}</h3>
      <div class="label">What it does</div><p>${part.what}</p>
      <div class="label">Why it matters</div><p>${part.why}</p>
      <div class="label">Where you set it in ChemStation</div><p>${part.chem}</p>
      <div class="label">When it goes wrong</div><p>${part.wrong}</p>
      ${part.id === 'detector' ? `<div class="btn-row" style="margin-top:12px"><a href="#flowcell" class="btn primary">Explore 3D UV Flow Cell &amp; Beer–Lambert →</a></div>` : ''}`;
  }

  partPills.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-part]'); if (!b) return;
    const pt = PARTS.find((x) => x.id === b.dataset.part);
    if (pt) select(pt);
  });

  let exploded = false, explodeT = 0, flowPaused = false;
  el.querySelector('#explode').addEventListener('click', (e) => {
    exploded = !exploded;
    e.target.classList.toggle('on', exploded);
    e.target.textContent = exploded ? 'Assemble stack' : 'Pull stack apart';
    if (exploded) { camGoalPos.set(12, 8, 21); camGoalTgt.set(0, 5, 0); fitWidth(camera, camGoalPos, camGoalTgt, 5.6); } else home();
    camLerping = true;
  });
  el.querySelector('#front').addEventListener('click', frontView);
  el.querySelector('#pauseFlow').addEventListener('click', (e) => {
    flowPaused = !flowPaused;
    e.target.classList.toggle('on', flowPaused);
    e.target.textContent = flowPaused ? 'Resume flow' : 'Pause flow';
  });

  function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  window.addEventListener('resize', resize);

  let raf = 0, t = 0;
  const o = new THREE.Object3D();
  function loop() {
    raf = requestAnimationFrame(loop);
    if (!flowPaused) t += 0.0028;
    explodeT += ((exploded ? 1 : 0) - explodeT) * 0.08;
    const order = ['pump', 'sampler', 'oven', 'detector', 'solvents'];
    for (const part of PARTS) {
      const idx = order.indexOf(part.inside || part.id);
      part.group.position.y = part.group.userData.baseY + explodeT * idx * 0.9;
    }
    // Animate pump pistons, autosampler needle & UV beam.
    for (const pi of pistons) {
      pi.rod.position.x = pi.baseX + Math.sin(t * 28 + pi.phase) * 0.16;
    }
    if (needle) {
      const cyc = (t * 2.4) % 1;
      needle.position.y = 0.28 - (cyc < 0.25 ? Math.sin((cyc / 0.25) * Math.PI) * 0.18 : 0);
    }
    if (uvBeam) uvBeam.material.opacity = 0.55 + Math.sin(t * 18) * 0.22;
    if (uvHalo) uvHalo.material.opacity = 0.5 + Math.sin(t * 18) * 0.2;

    for (const ln of lines) {
      ln.tube.visible = ln.dots.visible = explodeT < 0.05;
      for (let i = 0; i < ln.n; i++) {
        o.position.copy(ln.curve.getPointAt((t * 34 / ln.length + i / ln.n) % 1)); o.updateMatrix(); ln.dots.setMatrixAt(i, o.matrix);
      }
      ln.dots.instanceMatrix.needsUpdate = true;
    }

    if (camLerping) {
      camera.position.lerp(camGoalPos, 0.07);
      controls.target.lerp(camGoalTgt, 0.07);
      if (camera.position.distanceTo(camGoalPos) < 0.08 && controls.target.distanceTo(camGoalTgt) < 0.08) camLerping = false;
    }
    controls.update();
    renderer.render(scene, camera);
  }

  resize();
  select(PARTS.find((x) => x.id === 'pump'));
  camLerping = false;
  home(); camera.position.copy(camGoalPos); controls.target.copy(camGoalTgt);
  mountQuiz(el, 'instrument');
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); disposeEnv(); controls.dispose(); renderer.dispose(); };
}
