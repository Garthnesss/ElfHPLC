import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { COMPOUNDS, DEFAULTS, retentionFactor } from '../chem.js';
import { setupCanvas } from '../plot.js';

const SHOWN = ['acet', 'caff', 'asp'];
const PER = 70;               // molecules per compound
const LEN = 20;               // column length in scene units
const RAD = 1.4;              // column radius
const FLOW_V = 4;             // mobile phase speed, units per second
const MEAN_STUCK = 0.35;      // average seconds a molecule stays stuck each time

export function mount(el) {
  el.innerHTML = `
    <h1>Why separation happens</h1>
    <p class="question">Why do two compounds in the same vial come out at different times?</p>
    <p class="lead">Every molecule rides the same flowing solvent. The difference is how often it grabs onto the C18 coating of the packing and stops. Watch the molecules below: a bigger dot means it is stuck right now.</p>
    <div class="grid lab">
      <div class="panel controls">
        <label>% organic in the mobile phase <span class="val" id="pctv"></span></label>
        <input type="range" id="pct" min="30" max="70" step="1" value="45">
        <label>Speed <span class="val" id="spdv"></span></label>
        <input type="range" id="spd" min="0.5" max="4" step="0.5" value="1.5">
        <div class="btn-row">
          <button class="btn primary" id="inject">Inject again</button>
          <button class="btn" id="pause">Pause</button>
        </div>
        <label style="margin-top:14px"><input type="checkbox" id="pack" checked> Show packing particles</label>
        <div id="readout" style="margin-top:12px"></div>
        <p class="hint">Drag to rotate, scroll or pinch to zoom.</p>
      </div>
      <div>
        <div class="stage" id="stage"><div class="overlay" id="ov">Inlet (left) → solvent flows → detector (right)</div></div>
        <div class="panel" style="margin-top:12px">
          <h3>What the detector sees</h3>
          <canvas class="plot" id="det" style="height:180px"></canvas>
          <div class="why" id="why"></div>
        </div>
      </div>
    </div>`;

  const stage = el.querySelector('#stage');
  const det = el.querySelector('#det');
  const pctEl = el.querySelector('#pct');
  const spdEl = el.querySelector('#spd');

  // Scene setup.
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1220);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  camera.position.set(-4, 7, 22);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 0);
  controls.enableDamping = true;
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(5, 10, 8); scene.add(sun);

  // Glass column with steel end fittings.
  const shell = new THREE.Mesh(
    new THREE.CylinderGeometry(RAD, RAD, LEN, 48, 1, true),
    new THREE.MeshPhysicalMaterial({ color: 0x9fc5ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, roughness: 0.1 }),
  );
  shell.rotation.z = Math.PI / 2; scene.add(shell);
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa4b2, metalness: 0.8, roughness: 0.3 });
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(RAD * 1.15, RAD * 1.15, 0.6, 32), steel);
    cap.rotation.z = Math.PI / 2; cap.position.x = s * (LEN / 2 + 0.3); scene.add(cap);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3, 12), steel);
    tube.rotation.z = Math.PI / 2; tube.position.x = s * (LEN / 2 + 2); scene.add(tube);
  }
  // Detector flow cell glow at the outlet.
  const cell = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x38bdf8, emissiveIntensity: 0.4 }));
  cell.position.x = LEN / 2 + 3.8; scene.add(cell);

  // Packing: porous silica beads coated in C18.
  const NP = 900;
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.9, transparent: true, opacity: 0.55 }), NP);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < NP; i++) {
    const [y, z] = randDisk(RAD * 0.92);
    m4.makeTranslation(-LEN / 2 + Math.random() * LEN, y, z);
    beads.setMatrixAt(i, m4);
  }
  scene.add(beads);

  // Molecules.
  const groups = SHOWN.map((id) => {
    const c = COMPOUNDS.find((q) => q.id === id);
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 12, 10), new THREE.MeshStandardMaterial({ color: c.color, emissive: c.color, emissiveIntensity: 0.35 }), PER);
    scene.add(mesh);
    return { c, mesh, mols: [], hist: [], k: 1, stuckTime: 0, moveTime: 0 };
  });

  let simTime = 0, paused = false, raf = 0;
  const HIST_BIN = 0.5, HIST_MAX = 120;

  function params() { return { ...DEFAULTS, mode: 'isocratic', pctB: Number(pctEl.value) }; }

  function inject() {
    simTime = 0;
    const p = params();
    for (const g of groups) {
      g.k = retentionFactor(g.c, p.pctB / 100, p);
      g.hist = new Array(Math.ceil(HIST_MAX / HIST_BIN)).fill(0);
      g.stuckTime = 0; g.moveTime = 0;
      g.mols = Array.from({ length: PER }, () => {
        const [y, z] = randDisk(RAD * 0.85);
        return { x: -LEN / 2 + Math.random() * 0.6, y, z, stuck: false, done: false };
      });
    }
    updateReadout();
  }

  function step(dt) {
    simTime += dt;
    for (const g of groups) {
      const release = 1 / MEAN_STUCK;
      const grab = g.k * release; // rates chosen so time stuck : time moving = k : 1
      for (const m of g.mols) {
        if (m.done) continue;
        if (m.stuck) {
          g.stuckTime += dt;
          if (Math.random() < release * dt) m.stuck = false;
        } else {
          g.moveTime += dt;
          // Flow is faster in the middle of each channel and slower near beads: a random speed per step.
          m.x += FLOW_V * dt * (0.7 + Math.random() * 0.6);
          m.y += (Math.random() - 0.5) * 0.25; m.z += (Math.random() - 0.5) * 0.25;
          const r = Math.hypot(m.y, m.z); if (r > RAD * 0.9) { m.y *= (RAD * 0.9) / r; m.z *= (RAD * 0.9) / r; }
          if (Math.random() < grab * dt) m.stuck = true;
          if (m.x >= LEN / 2) {
            m.done = true;
            const bin = Math.floor(simTime / HIST_BIN);
            if (bin < g.hist.length) g.hist[bin]++;
          }
        }
      }
    }
  }

  const dummy = new THREE.Object3D();
  function syncMeshes() {
    for (const g of groups) {
      g.mols.forEach((m, i) => {
        dummy.position.set(m.x, m.y, m.z);
        dummy.scale.setScalar(m.done ? 0.0001 : m.stuck ? 1.6 : 1);
        dummy.updateMatrix();
        g.mesh.setMatrixAt(i, dummy.matrix);
      });
      g.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  function drawDetector() {
    const { ctx, w, h } = setupCanvas(det);
    ctx.clearRect(0, 0, w, h);
    const left = 40, bottom = h - 24, top = 10, right = w - 10;
    let lastT = 20;
    for (const g of groups) g.hist.forEach((v, i) => { if (v) lastT = Math.max(lastT, (i + 4) * HIST_BIN); });
    lastT = Math.max(lastT, simTime + 2);
    const X = (t) => left + (t / lastT) * (right - left);
    const yMax = Math.max(8, ...groups.map((g) => Math.max(...smooth(g.hist))));
    const Y = (v) => bottom - (v / yMax) * (bottom - top);
    ctx.strokeStyle = '#e5e7eb'; ctx.fillStyle = '#6b7280'; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
    for (let t = 0; t <= lastT; t += lastT > 60 ? 10 : 5) { ctx.beginPath(); ctx.moveTo(X(t), top); ctx.lineTo(X(t), bottom); ctx.stroke(); ctx.fillText(t + ' s', X(t), bottom + 14); }
    for (const g of groups) {
      const s = smooth(g.hist);
      ctx.strokeStyle = g.c.color; ctx.lineWidth = 2; ctx.beginPath();
      s.forEach((v, i) => { const t = i * HIST_BIN; if (t > lastT) return; i ? ctx.lineTo(X(t), Y(v)) : ctx.moveTo(X(t), Y(v)); });
      ctx.stroke();
    }
    ctx.strokeStyle = '#ef4444'; ctx.beginPath(); ctx.moveTo(X(simTime), top); ctx.lineTo(X(simTime), bottom); ctx.stroke();
  }

  function updateReadout() {
    el.querySelector('#pctv').textContent = pctEl.value + '%';
    el.querySelector('#spdv').textContent = spdEl.value + '×';
    el.querySelector('#readout').innerHTML = groups.map((g) => {
      const frac = g.k / (1 + g.k);
      const measured = g.stuckTime + g.moveTime > 0 ? g.stuckTime / (g.stuckTime + g.moveTime) : 0;
      return `<div style="margin:6px 0"><span class="swatch" style="background:${g.c.color}"></span><b>${g.c.name}</b><br>
        <span class="hint">k = ${g.k.toFixed(1)} · should be stuck ${Math.round(frac * 100)}% of the time · measured ${Math.round(measured * 100)}%</span></div>`;
    }).join('');
    const [a, b, c] = groups;
    el.querySelector('#why').innerHTML = `<b>Why:</b> all three ride the same solvent at the same speed while moving. ${a.c.name} is stuck only about ${Math.round(100 * a.k / (1 + a.k))}% of the time, so it reaches the detector first. ${c.c.name} is stuck about ${Math.round(100 * c.k / (1 + c.k))}% of the time, so it lags far behind. Each molecule's stops are random, so molecules of the same compound drift apart a little: that spreading is the peak width. Raise the % organic and every molecule lets go sooner, so all of them speed up.`;
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  let last = performance.now(), readoutTick = 0;
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!paused) {
      const sub = Number(spdEl.value);
      const n = Math.ceil(sub * 2);
      for (let i = 0; i < n; i++) step((dt * sub) / n);
      syncMeshes();
      readoutTick += dt;
      if (readoutTick > 0.3) { readoutTick = 0; updateReadout(); drawDetector(); }
    }
    controls.update();
    renderer.render(scene, camera);
  }

  pctEl.addEventListener('input', () => { inject(); drawDetector(); });
  spdEl.addEventListener('input', updateReadout);
  el.querySelector('#inject').addEventListener('click', () => { inject(); drawDetector(); });
  el.querySelector('#pause').addEventListener('click', (e) => { paused = !paused; e.target.textContent = paused ? 'Play' : 'Pause'; });
  el.querySelector('#pack').addEventListener('change', (e) => { beads.visible = e.target.checked; });
  window.addEventListener('resize', resize);

  resize(); inject(); syncMeshes(); drawDetector();
  raf = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    controls.dispose(); renderer.dispose();
  };
}

function randDisk(r) {
  const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r;
  return [Math.cos(a) * d, Math.sin(a) * d];
}

function smooth(arr) {
  return arr.map((_, i) => {
    let s = 0, n = 0;
    for (let j = -2; j <= 2; j++) { const v = arr[i + j]; if (v != null) { s += v; n++; } }
    return s / n;
  });
}
