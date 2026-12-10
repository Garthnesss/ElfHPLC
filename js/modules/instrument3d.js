import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';

// A generic modular HPLC stack, top to bottom. Simplified teaching shapes, not any vendor's design.
const PARTS = [
  {
    id: 'solvents', name: 'Solvent bottles', y: 6.0, h: 1.4, color: 0x93c5fd,
    what: 'Bottle A is usually water or buffer; bottle B is the organic solvent (acetonitrile or methanol). Filters on the inlet lines keep particles out.',
    why: 'The pump draws from these bottles for the whole run. Anything in them, such as dust, bacteria grown in old buffer or dissolved air, ends up in your column or detector.',
    chem: 'Solvent names, bottle fill levels, and which channel (A, B, C, D) feeds which %.',
    wrong: 'An empty or cracked-open bottle lets the pump suck air: pressure ripples and retention times jump. Old aqueous buffer grows microbes that clog frits.',
  },
  {
    id: 'detector', name: 'UV detector', y: 4.4, h: 1.0, color: 0xc4b5fd,
    what: 'Shines UV light through a tiny flow cell (about 10 µL) and measures how much light the liquid absorbs. A diode-array detector (DAD) measures every wavelength at once.',
    why: 'Absorbance follows Beer–Lambert: A = ε · path · concentration. So the signal is proportional to how much compound is in the cell, which is why peak area tracks concentration. ε depends on wavelength, which is why your method sets one.',
    chem: 'Signal wavelength and bandwidth, reference wavelength, and data rate (peak width setting).',
    wrong: 'An air bubble in the flow cell gives sharp spikes. An aging lamp gives a noisy baseline. Choosing a wavelength where the solvent absorbs gives a drifting baseline during gradients.',
  },
  {
    id: 'oven', name: 'Column oven', y: 3.1, h: 1.0, color: 0xfca5a5,
    what: 'Holds the column at a set temperature, often 30 to 40 °C, and pre-heats the solvent before it enters.',
    why: 'Retention depends on temperature, roughly 1 to 2% per °C. Without an oven, retention times drift as the room warms through the day. Warmer columns also run at lower pressure because the solvent is thinner.',
    chem: 'Column temperature (left and right), and the ready/not-ready temperature tolerance.',
    wrong: 'Starting a sequence before the oven reaches temperature makes the first injections shift.',
  },
  {
    id: 'sampler', name: 'Autosampler', y: 1.8, h: 1.0, color: 0xfde68a,
    what: 'Draws an exact volume from your vial with a needle and switches a valve so the flowing solvent sweeps that plug onto the column.',
    why: 'The injection must be the same volume every time, or peak areas will not compare between runs. A needle wash removes leftover sample so it does not show up in the next injection.',
    chem: 'Injection volume, draw speed, needle wash, and vial positions in your sequence table.',
    wrong: 'Carryover (a small peak in a blank) from poor needle washing. Air in the vial draw from a too-low fill level. Sample dissolved in strong solvent gives split or fronting peaks.',
  },
  {
    id: 'pump', name: 'Pump and degasser', y: 0.5, h: 1.2, color: 0x86efac,
    what: 'Pistons push solvent at a steady flow against high pressure (hundreds of bar). A mixing valve blends A and B to make the % organic or the gradient. The degasser pulls dissolved air out first.',
    why: 'Retention time depends directly on flow and composition, so the pump has to be precise. Dissolved air comes out of solution as bubbles when pressure drops in the detector, so it is removed first.',
    chem: 'Flow rate, solvent composition or gradient table, and the max/min pressure limits that stop the run if something is wrong.',
    wrong: 'Pressure ripple means a bubble or a sticky check valve. Pressure too high means a blockage. Pressure too low or zero means a leak or an empty bottle.',
  },
  {
    id: 'column', name: 'Column', y: 3.1, h: 0, color: 0x94a3b8, inside: 'oven',
    what: 'A steel tube packed with porous C18-coated silica beads. This is where the separation actually happens.',
    why: 'Each compound spends a different fraction of its time stuck to the C18, so they travel at different average speeds. Modules 1 and 2 show this up close.',
    chem: 'Column description and serial number for tracking; the method sets flow and temperature for it.',
    wrong: 'A void at the inlet gives split peaks; a blocked frit gives high pressure; a worn-out column gives tailing and lost resolution.',
  },
];

const FLOW_PATH = [
  [-2.0, 6.0, 0.6], [-3.6, 6.0, 0.6], [-3.6, 0.5, 0.6], [-2.6, 0.5, 0.6], // bottles down to the pump
  [-3.4, 0.5, 1.4], [-3.4, 1.8, 1.4], [-2.6, 1.8, 1.4],                    // pump up to the sampler
  [-3.4, 1.8, 2.0], [-3.4, 3.1, 2.0], [-1.9, 3.1, 2.0],                    // sampler to column inlet
  [1.9, 3.1, 2.0],                                                         // through the column
  [3.4, 3.1, 2.0], [3.4, 4.4, 2.0], [2.6, 4.4, 2.0],                       // column to detector
  [3.4, 4.4, 1.0], [3.4, -0.6, 1.0], [4.6, -0.6, 1.0],                     // detector to waste
];

export function mount(el) {
  el.innerHTML = `
    <h1>The instrument, part by part</h1>
    <p class="question">Why degas? Why a column oven? Why does the detector need a specific wavelength?</p>
    <p class="lead">Click any module to see what it does, why it matters, which method settings control it, and what it looks like when it goes wrong. The blue dots trace the solvent's path from bottle to waste.</p>
    <div class="grid lab side">
      <div>
        <div class="stage" id="stage" style="height:540px"><div class="overlay">Click a module · drag to rotate</div></div>
        <div class="btn-row"><button class="btn" id="explode">Pull the stack apart</button><button class="btn" id="front">Front view</button></div>
      </div>
      <div class="panel info" id="info"><h3>Pick a module</h3><p class="hint">Start with the pump at the bottom and follow the blue solvent path up through the stack.</p></div>
    </div>`;

  const stage = el.querySelector('#stage');
  const info = el.querySelector('#info');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b1220);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true;
  function frontView() { camera.position.set(9, 6, 14); controls.target.set(0, 3, 0); }
  frontView();
  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(6, 12, 10); scene.add(sun);

  const stack = new THREE.Group(); scene.add(stack);
  const meshes = [];
  const base = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.6 });

  for (const part of PARTS) {
    const g = new THREE.Group(); g.position.y = part.y; g.userData.baseY = part.y; stack.add(g);
    if (part.id === 'solvents') {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(5, 0.2, 3.2), base.clone()); tray.position.y = -0.6; g.add(tray);
      for (const [x, c] of [[-1.2, 0xbfdbfe], [1.2, 0xfde68a]]) {
        const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 24), new THREE.MeshPhysicalMaterial({ color: c, transparent: true, opacity: 0.55, roughness: 0.1 }));
        bottle.position.set(x, 0.05, 0); g.add(bottle);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 16), new THREE.MeshStandardMaterial({ color: 0x1d4ed8 })); cap.position.set(x, 0.75, 0); g.add(cap);
        g.add(label(x < 0 ? 'A: water' : 'B: organic', x, 1.25, 0, 0.5));
        bottle.userData.part = part; meshes.push(bottle); tray.userData.part = part; meshes.push(tray);
      }
    } else if (part.id === 'column') {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.4, 20), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.25 }));
      col.rotation.z = Math.PI / 2; col.position.set(0, 0, 2.0); g.add(col);
      col.userData.part = part; meshes.push(col);
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(5, part.h, 3.2), base.clone()); g.add(box);
      const face = new THREE.Mesh(new THREE.BoxGeometry(4.6, part.h * 0.55, 0.05), new THREE.MeshStandardMaterial({ color: part.color, roughness: 0.4 }));
      face.position.z = 1.62; g.add(face);
      g.add(label(part.name, 0, part.id === 'oven' ? 0.32 : 0, 1.7, part.id === 'oven' ? 0.4 : 0.55));
      box.userData.part = part; face.userData.part = part; meshes.push(box, face);
      if (part.id === 'oven') { box.material.transparent = true; box.material.opacity = 0.35; face.position.y = part.h * 0.3; face.scale.y = 0.4; }
    }
    part.group = g;
  }
  const waste = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 20), new THREE.MeshStandardMaterial({ color: 0x78716c })); waste.position.set(4.9, -0.9, 1.0); scene.add(waste);
  scene.add(label('Waste', 4.9, -0.1, 1.0, 0.45));

  // Tubing and moving solvent.
  const curve = new THREE.CurvePath();
  for (let i = 0; i < FLOW_PATH.length - 1; i++) curve.add(new THREE.LineCurve3(new THREE.Vector3(...FLOW_PATH[i]), new THREE.Vector3(...FLOW_PATH[i + 1])));
  const tubeMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 400, 0.05, 8, false), new THREE.MeshStandardMaterial({ color: 0x64748b, transparent: true, opacity: 0.6 }));
  scene.add(tubeMesh);
  const ND = 60;
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), ND);
  scene.add(dots);

  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  let selected = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  let downAt = null;
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return; // that was a drag
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(meshes, false).find((h) => h.object.userData.part);
    if (hit) select(hit.object.userData.part);
  });

  function select(part) {
    selected = part;
    for (const m of meshes) {
      if (!m.material.emissive) continue;
      m.material.emissive.setHex(m.userData.part === part ? 0x1d4ed8 : 0x000000);
      m.material.emissiveIntensity = 0.5;
    }
    info.innerHTML = `<h3>${part.name}</h3>
      <div class="label">What it does</div><p>${part.what}</p>
      <div class="label">Why it matters</div><p>${part.why}</p>
      <div class="label">Where you set it in ChemStation</div><p>${part.chem}</p>
      <div class="label">When it goes wrong</div><p>${part.wrong}</p>`;
  }

  let exploded = false, explodeT = 0;
  el.querySelector('#explode').addEventListener('click', (e) => { exploded = !exploded; e.target.textContent = exploded ? 'Put the stack back' : 'Pull the stack apart'; });
  el.querySelector('#front').addEventListener('click', frontView);

  function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  window.addEventListener('resize', resize);

  let raf = 0, t = 0;
  const o = new THREE.Object3D();
  function loop() {
    raf = requestAnimationFrame(loop);
    t += 0.0025;
    explodeT += ((exploded ? 1 : 0) - explodeT) * 0.08;
    const order = ['pump', 'sampler', 'oven', 'detector', 'solvents'];
    for (const part of PARTS) {
      const idx = order.indexOf(part.inside || part.id);
      part.group.position.y = part.group.userData.baseY + explodeT * idx * 0.9;
    }
    tubeMesh.visible = dots.visible = explodeT < 0.05;
    for (let i = 0; i < ND; i++) {
      const u = (t + i / ND) % 1;
      o.position.copy(curve.getPointAt(u)); o.updateMatrix(); dots.setMatrixAt(i, o.matrix);
    }
    dots.instanceMatrix.needsUpdate = true;
    controls.update(); renderer.render(scene, camera);
  }
  resize(); raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); controls.dispose(); renderer.dispose(); };
}

function label(text, x, y, z, size) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d');
  g.font = '600 52px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(15,23,42,.75)'; const w = g.measureText(text).width + 40;
  g.fillRect((512 - w) / 2, 8, w, 80);
  g.fillStyle = '#f8fafc'; g.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  s.position.set(x, y, z); s.scale.set(size * 5.33, size, 1); s.renderOrder = 10;
  return s;
}
