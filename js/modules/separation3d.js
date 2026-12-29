import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { COMPOUNDS, DEFAULTS, retentionFactor } from '../chem.js';
import { setupCanvas } from '../plot.js';
import { syncRangeFill } from '../ui.js';
import { applyStudioEnv, makeGlowSprite, fitWidth } from '../scene-env.js';
import { mountQuiz } from '../quiz-ui.js';

const SHOWN = ['acet', 'caff', 'asp'];
const PER = 75;               // molecules per compound
const LEN = 20;               // column length in scene units
const RAD = 1.45;             // column radius
const FLOW_V = 4;             // mobile phase speed, units per second
const MEAN_STUCK = 0.35;      // average seconds a molecule stays stuck each time

export function mount(el) {
  el.innerHTML = `
    <h1>Why separation happens</h1>
    <p class="question">Why do two compounds in the same vial come out at different times?</p>
    <p class="lead">Every molecule rides the same flowing solvent (faint blue streaks). The beads are coated with C18: oily chains, 18 carbons long. Oil and water do not mix, so the greasier a molecule is, the more it prefers the coating to the watery solvent, and the more of its time it spends stuck. A larger dot is stuck right now.</p>
    <div class="grid lab live">
      <div class="panel controls">
        <label>% organic in the mobile phase <span class="val" id="pctv"></span></label>
        <input type="range" id="pct" min="30" max="70" step="1" value="45">
        <label>Playback speed <span class="val" id="spdv"></span></label>
        <input type="range" id="spd" min="0.5" max="4" step="0.5" value="1.5">
        <div class="btn-row">
          <button class="btn primary" id="inject">Inject again</button>
          <button class="btn" id="pause">Pause</button>
        </div>
        <label style="margin-top:14px;display:flex;align-items:center;gap:6px;cursor:pointer">
          <input type="checkbox" id="pack" checked> Show packing particles
        </label>
        <div style="margin-top:14px">
          <div class="hint" style="margin-bottom:6px">Click a compound to spotlight it:</div>
          <div id="readout"></div>
        </div>
        <p class="hint" style="margin-top:10px">Drag to rotate · scroll or pinch to zoom.</p>
      </div>
      <div class="live-main">
        <div class="stage live-first" id="stage">
          <div class="overlay" id="ov">Inlet (left) → solvent flows → UV detector cell (right)</div>
          <div class="stage-bar" id="camBar">
            <button class="stage-btn on" data-cam="overview">Overview</button>
            <button class="stage-btn" data-cam="inside">Close-up inside</button>
            <button class="stage-btn" data-cam="detector">Detector cell</button>
          </div>
        </div>
        <div class="panel live-rest" style="margin-top:14px">
          <h3>What the UV detector sees (live chromatogram)</h3>
          <canvas class="plot" id="det" style="height:200px"></canvas>
          <div class="why" id="why"></div>
        </div>
      </div>
    </div>`;

  const stage = el.querySelector('#stage');
  const det = el.querySelector('#det');
  const pctEl = el.querySelector('#pct');
  const spdEl = el.querySelector('#spd');

  // Scene & studio lighting.
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x090f1e);
  scene.fog = new THREE.FogExp2(0x090f1e, 0.014);
  const disposeEnv = applyStudioEnv(renderer, scene);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  const camTarget = new THREE.Vector3(0.5, 0, 0);
  const camGoalPos = new THREE.Vector3(-3, 6.5, 22);
  const camGoalTgt = new THREE.Vector3(0.5, 0, 0);
  let camLerping = false;
  camera.position.copy(camGoalPos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(camTarget);
  controls.enableDamping = true;
  controls.minDistance = 3; controls.maxDistance = 60; controls.maxPolarAngle = Math.PI * 0.6;
  controls.addEventListener('start', () => { camLerping = false; });

  scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.75));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(6, 12, 10);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
  rim.position.set(-10, -4, -8);
  scene.add(rim);

  // Subtle lab floor grid.
  const grid = new THREE.GridHelper(48, 32, 0x1e293b, 0x111a2e);
  grid.position.y = -3.4;
  scene.add(grid);

  // Glass/steel column with hex end fittings.
  const shell = new THREE.Mesh(
    new THREE.CylinderGeometry(RAD, RAD, LEN, 48, 1, true),
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd, transparent: true, opacity: 0.13,
      side: THREE.DoubleSide, roughness: 0.08, metalness: 0.1, clearcoat: 1,
      depthWrite: false, // otherwise the glass hides the beads whenever it happens to draw first
    }),
  );
  shell.rotation.z = Math.PI / 2;
  scene.add(shell);

  // End rings & hex fittings.
  const steel = new THREE.MeshStandardMaterial({ color: 0xb0bac8, metalness: 0.85, roughness: 0.25 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.35 });
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(RAD * 1.18, RAD * 1.18, 0.55, 32), steel);
    cap.rotation.z = Math.PI / 2; cap.position.x = s * (LEN / 2 + 0.28); scene.add(cap);
    const hex = new THREE.Mesh(new THREE.CylinderGeometry(RAD * 0.72, RAD * 0.72, 0.5, 6), darkSteel);
    hex.rotation.z = Math.PI / 2; hex.position.x = s * (LEN / 2 + 0.8); scene.add(hex);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.2, 14), steel);
    tube.rotation.z = Math.PI / 2; tube.position.x = s * (LEN / 2 + 2.4); scene.add(tube);
  }

  // UV Detector flow cell at the outlet: glows with the active eluting compound!
  const detGroup = new THREE.Group();
  detGroup.position.x = LEN / 2 + 4.3;
  const detBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.7, 1.5),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.3, roughness: 0.35, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  const detMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.55, roughness: 0.2 });
  const detCore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.76, 20), detMat);
  const detBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 2.4, 12),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55 }),
  );
  const detGlow = makeGlowSprite(0x38bdf8, 3.2, 0.55);
  detGroup.add(detBody, detCore, detBeam, detGlow);
  scene.add(detGroup);

  // Packing: porous silica beads coated in C18.
  const NP = 900;
  const beads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.2, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.85, transparent: true, opacity: 0.42 }),
    NP,
  );
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < NP; i++) {
    const [y, z] = randDisk(RAD * 0.92);
    m4.makeTranslation(-LEN / 2 + Math.random() * LEN, y, z);
    beads.setMatrixAt(i, m4);
  }
  scene.add(beads);

  // Animated mobile-phase solvent streaks so you can see constant flow speed.
  const NSTREAM = 110;
  const streamMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.75, 6),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.28 }),
    NSTREAM,
  );
  const streams = Array.from({ length: NSTREAM }, () => {
    const [y, z] = randDisk(RAD * 0.88);
    return { x: -LEN / 2 + Math.random() * LEN, y, z };
  });
  streamMesh.frustumCulled = false;
  scene.add(streamMesh);

  // Molecules.
  const groups = SHOWN.map((id) => {
    const c = COMPOUNDS.find((q) => q.id === id);
    const mat = new THREE.MeshStandardMaterial({ color: c.color, emissive: c.color, emissiveIntensity: 0.45, roughness: 0.25 });
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.115, 12, 10), mat, PER);
    // three.js caches the bounds from the injection point, so without this the molecules
    // vanish whenever the inlet is off screen.
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { c, mat, mesh, mols: [], hist: [], k: 1, stuckTime: 0, moveTime: 0, recentExit: 0 };
  });

  let simTime = 0, paused = false, raf = 0, spotlightId = null;
  const HIST_BIN = 0.5;

  function params() { return { ...DEFAULTS, mode: 'isocratic', pctB: Number(pctEl.value) }; }

  function inject() {
    simTime = 0;
    const p = params();
    for (const g of groups) {
      g.k = retentionFactor(g.c, p.pctB / 100, p);
      g.hist = new Array(80).fill(0);
      g.stuckTime = 0; g.moveTime = 0; g.recentExit = 0;
      g.mols = Array.from({ length: PER }, () => {
        const [y, z] = randDisk(RAD * 0.85);
        return { x: -LEN / 2 + Math.random() * 0.55, y, z, stuck: false, done: false };
      });
    }
    updateReadout();
  }

  function step(dt) {
    simTime += dt;
    for (const s of streams) {
      s.x += FLOW_V * dt;
      if (s.x > LEN / 2) s.x -= LEN;
    }
    for (const g of groups) {
      g.recentExit = Math.max(0, g.recentExit - dt * 2.5);
      const release = 1 / MEAN_STUCK;
      const grab = g.k * release;
      // Exact Poisson transition probabilities prevent clipping at high k.
      const pRelease = 1 - Math.exp(-release * dt);
      const pGrab = 1 - Math.exp(-grab * dt);
      for (const m of g.mols) {
        if (m.done) continue;
        if (m.stuck) {
          g.stuckTime += dt;
          if (Math.random() < pRelease) m.stuck = false;
        } else {
          g.moveTime += dt;
          m.x += FLOW_V * dt * (0.7 + Math.random() * 0.6);
          m.y += (Math.random() - 0.5) * 0.22; m.z += (Math.random() - 0.5) * 0.22;
          const r = Math.hypot(m.y, m.z);
          if (r > RAD * 0.9) { m.y *= (RAD * 0.9) / r; m.z *= (RAD * 0.9) / r; }
          if (Math.random() < pGrab) m.stuck = true;
          if (m.x >= LEN / 2) {
            m.done = true;
            g.recentExit = Math.min(1, g.recentExit + 0.35);
            const bin = Math.floor(simTime / HIST_BIN);
            while (bin >= g.hist.length) g.hist.push(0);
            g.hist[bin]++;
          }
        }
      }
    }
  }

  const dummy = new THREE.Object3D();
  const baseColor = new THREE.Color(0x38bdf8);
  const mixColor = new THREE.Color();

  function syncMeshes() {
    for (let i = 0; i < NSTREAM; i++) {
      const s = streams[i];
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, 0, Math.PI / 2);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      streamMesh.setMatrixAt(i, dummy.matrix);
    }
    streamMesh.instanceMatrix.needsUpdate = true;

    let strongest = null;
    for (const g of groups) {
      const dim = spotlightId && spotlightId !== g.c.id;
      g.mat.opacity = dim ? 0.14 : 1;
      g.mat.transparent = dim;
      g.mols.forEach((m, i) => {
        dummy.position.set(m.x, m.y, m.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(m.done ? 0.0001 : m.stuck ? 1.65 : 0.95);
        dummy.updateMatrix();
        g.mesh.setMatrixAt(i, dummy.matrix);
      });
      g.mesh.instanceMatrix.needsUpdate = true;
      if (!strongest || g.recentExit > strongest.recentExit) strongest = g;
    }

    // Pulse detector cell color when molecules exit.
    if (strongest && strongest.recentExit > 0.05) {
      mixColor.set(strongest.c.color);
      detMat.color.copy(baseColor).lerp(mixColor, strongest.recentExit);
      detMat.emissive.copy(detMat.color);
      detMat.emissiveIntensity = 0.55 + strongest.recentExit * 1.4;
    } else {
      detMat.color.copy(baseColor);
      detMat.emissive.copy(baseColor);
      detMat.emissiveIntensity = 0.45;
    }
  }

  function drawDetector() {
    const { ctx, w, h } = setupCanvas(det);
    ctx.clearRect(0, 0, w, h);
    const left = 40, bottom = h - 26, top = 12, right = w - 12;
    let lastT = 20;
    for (const g of groups) g.hist.forEach((v, i) => { if (v) lastT = Math.max(lastT, (i + 4) * HIST_BIN); });
    lastT = Math.max(lastT, simTime + 2);
    const X = (t) => left + (t / lastT) * (right - left);
    const yMax = Math.max(8, ...groups.map((g) => Math.max(...smooth(g.hist))));
    const Y = (v) => bottom - (v / yMax) * (bottom - top);

    ctx.strokeStyle = '#e2e8f0'; ctx.fillStyle = '#64748b'; ctx.font = '11px system-ui'; ctx.textAlign = 'center';
    const stepT = lastT > 120 ? 20 : lastT > 60 ? 10 : 5;
    for (let t = 0; t <= lastT; t += stepT) {
      ctx.beginPath(); ctx.moveTo(X(t), top); ctx.lineTo(X(t), bottom); ctx.stroke();
      ctx.fillText(t + ' s', X(t), bottom + 15);
    }

    for (const g of groups) {
      const s = smooth(g.hist);
      const dim = spotlightId && spotlightId !== g.c.id;
      ctx.save();
      ctx.globalAlpha = dim ? 0.2 : 1;
      const grad = ctx.createLinearGradient(0, top, 0, bottom);
      grad.addColorStop(0, g.c.color + '44');
      grad.addColorStop(1, g.c.color + '04');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(X(0), bottom);
      s.forEach((v, i) => { const t = i * HIST_BIN; if (t <= lastT) ctx.lineTo(X(t), Y(v)); });
      ctx.lineTo(X(Math.min(lastT, (s.length - 1) * HIST_BIN)), bottom);
      ctx.fill();

      ctx.strokeStyle = g.c.color; ctx.lineWidth = dim ? 1.4 : 2.2; ctx.beginPath();
      s.forEach((v, i) => { const t = i * HIST_BIN; if (t > lastT) return; i ? ctx.lineTo(X(t), Y(v)) : ctx.moveTo(X(t), Y(v)); });
      ctx.stroke();
      ctx.restore();
    }

    // Active time cursor.
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(X(simTime), top); ctx.lineTo(X(simTime), bottom); ctx.stroke();
    ctx.setLineDash([]);
  }

  function updateReadout() {
    syncRangeFill(pctEl); syncRangeFill(spdEl);
    el.querySelector('#pctv').textContent = pctEl.value + '%';
    el.querySelector('#spdv').textContent = spdEl.value + '×';
    el.querySelector('#readout').innerHTML = groups.map((g) => {
      const frac = g.k / (1 + g.k);
      const measured = g.stuckTime + g.moveTime > 0 ? g.stuckTime / (g.stuckTime + g.moveTime) : 0;
      const active = spotlightId === g.c.id;
      return `<div class="legend-item clickable ${spotlightId && !active ? 'dim' : ''}" data-spot="${g.c.id}" style="display:block;border-radius:10px;padding:7px 10px;margin:6px 0;${active ? 'border-color:' + g.c.color + ';background:#fff' : ''}">
        <div><span class="swatch" style="background:${g.c.color}"></span><b>${g.c.name}</b> <span style="float:right;font-size:12px;color:#475569">k = ${g.k.toFixed(1)}</span></div>
        <div class="hint" style="font-size:12px">Expected stuck ${Math.round(frac * 100)}% · measured ${Math.round(measured * 100)}%</div>
      </div>`;
    }).join('') + `<p class="hint" style="margin:8px 0 0"><b>k</b> is time stuck ÷ time moving, so the stuck share is k ÷ (1 + k). A molecule that never sticks (k = 0) leaves at the <b>dead time t₀</b>, about ${(LEN / FLOW_V).toFixed(0)} s here.</p>`;
    const [a, , c] = groups;
    el.querySelector('#why').innerHTML = `<b>Why:</b> all three ride the same solvent at the same speed while moving. What differs is how greasy they are: ${a.c.name} has more water-loving groups, so water holds on to it, while ${c.c.name} would rather sit on the oily C18. ${a.c.name} is stuck only about ${Math.round(100 * a.k / (1 + a.k))}% of the time, so it reaches the detector first. ${c.c.name} is stuck about ${Math.round(100 * c.k / (1 + c.k))}% of the time, so it lags far behind. Each molecule’s stops are random, so molecules of the same compound drift apart a little: that spreading is the peak width. Raise the % organic and every molecule lets go sooner, so all of them speed up.`;
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    drawDetector();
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
      if (readoutTick > 0.25) { readoutTick = 0; updateReadout(); drawDetector(); }
    }
    if (camLerping) {
      camera.position.lerp(camGoalPos, 0.08);
      controls.target.lerp(camGoalTgt, 0.08);
      if (camera.position.distanceTo(camGoalPos) < 0.08) camLerping = false;
    }
    controls.update();
    renderer.render(scene, camera);
  }

  function setCam(mode) {
    if (mode === 'overview') { camGoalPos.set(-3, 6.5, 22); camGoalTgt.set(0.5, 0, 0); fitWidth(camera, camGoalPos, camGoalTgt, 15.5); }
    else if (mode === 'inside') { camGoalPos.set(0, 1.8, 5.2); camGoalTgt.set(0, 0, 0); }
    else if (mode === 'detector') { camGoalPos.set(LEN / 2 + 1.5, 3.2, 8.5); camGoalTgt.set(LEN / 2 + 3.5, 0, 0); }
  }
  el.querySelector('#camBar').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cam]'); if (!b) return;
    for (const x of el.querySelectorAll('#camBar button')) x.classList.toggle('on', x === b);
    setCam(b.dataset.cam);
    camLerping = true;
  });

  el.querySelector('#readout').addEventListener('click', (e) => {
    const item = e.target.closest('[data-spot]'); if (!item) return;
    spotlightId = spotlightId === item.dataset.spot ? null : item.dataset.spot;
    updateReadout(); syncMeshes(); drawDetector();
  });

  pctEl.addEventListener('input', () => { inject(); drawDetector(); });
  spdEl.addEventListener('input', updateReadout);
  el.querySelector('#inject').addEventListener('click', () => { inject(); drawDetector(); });
  el.querySelector('#pause').addEventListener('click', (e) => { paused = !paused; e.target.textContent = paused ? 'Play' : 'Pause'; });
  el.querySelector('#pack').addEventListener('change', (e) => { beads.visible = e.target.checked; });
  window.addEventListener('resize', resize);

  resize(); setCam('overview'); camera.position.copy(camGoalPos);
  inject(); syncMeshes(); drawDetector();
  mountQuiz(el, 'separation');
  raf = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    disposeEnv(); controls.dispose(); renderer.dispose();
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
