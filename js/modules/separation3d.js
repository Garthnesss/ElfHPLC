import * as THREE from 'three';
import { COMPOUNDS, DEFAULTS, retentionFactor } from '../chem.js';
import { setupCanvas } from '../plot.js';
import { syncRangeFill } from '../ui.js';
import {
  createStage, brushed, steel, darkSteel, graphite, cutFace, peek, glass, ball, coated,
  put, cutaway, ring, rod, turned, plate, roundRect, rounded, knurl, route, decal, shadowFloor,
  packSpheres, moleculeShape, seeded,
} from '../lab3d.js';
import { mountQuiz } from '../quiz-ui.js';

const SHOWN = ['acet', 'caff', 'asp'];
const PER = 75;               // molecules per compound
const LEN = 20;               // column length in scene units
const RAD = 1.75;             // column radius
const FLOOR = -4.4;           // bench height
const CELL = LEN / 2 + 6.4;   // where the detector cell sits
const FLOW_V = 4;             // mobile phase speed, units per second
const MEAN_STUCK = 0.35;      // average seconds a molecule stays stuck each time

export function mount(el) {
  el.innerHTML = `
    <h1>Why separation happens</h1>
    <p class="question">Why do two compounds in the same vial come out at different times?</p>
    <p class="lead">Every molecule rides the same flowing solvent (blue streaks). The steel tube is cut open so you can see the packed beads. They are coated with C18: oily chains, 18 carbons long. Oil and water do not mix, so the greasier a molecule is, the more it prefers the coating to the watery solvent, and the more of its time it spends stuck. A molecule sitting still on a bead is stuck right now.</p>
    <div class="grid lab live">
      <div class="panel controls">
        <label>% organic in the mobile phase <span class="val" id="pctv"></span></label>
        <input type="range" id="pct" min="15" max="60" step="1" value="30">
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
        <div class="stage live-first wide" id="stage">
          <div class="overlay" id="ov">Solvent flows left to right · not to scale</div>
          <div class="stage-bar" id="camBar">
            <div class="btn-group"><button class="stage-btn" id="names">Names</button></div>
            <div class="btn-group">
              <button class="stage-btn on" data-cam="overview">Whole column</button>
              <button class="stage-btn" data-cam="inside">Close-up inside</button>
              <button class="stage-btn" data-cam="detector">Detector cell</button>
            </div>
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

  const lab = createStage(stage, {
    label: 'Cut-away HPLC column packed with silica beads. Colored molecules travel left to right and pause on the beads.',
    reach: 20, minDistance: 3, maxDistance: 70, maxTilt: 1.75,
    views: {
      overview: { target: [2.1, -0.9, 0], turn: -0.22, tilt: 0.3, w: 36.5, h: 11.5 },
      inside: { target: [0, -0.1, 0.2], turn: -0.1, tilt: 0.42, w: 8, h: 4.9 },
      detector: { target: [CELL - 1.2, 0.1, 0], turn: 0.3, tilt: 0.24, w: 10.5, h: 7.6 },
    },
  });
  const { scene } = lab;
  const metal = brushed(), hub = steel(), dark = graphite(), face = cutFace();
  const column = new THREE.Group(); // everything here is built standing up, then laid on its side: up becomes right
  column.rotation.z = -Math.PI / 2;
  scene.add(column);

  // The saw cut: steel remains below and behind, so you look straight onto the packed bed.
  const FROM = 0.73, SWEEP = 3.38;
  column.add(cutaway(ring(RAD, RAD + 0.42, -LEN / 2 - 0.3, LEN / 2 + 0.3, 0.04), FROM, SWEEP, metal, face));
  for (const s of [-1, 1]) {
    const Y = (d) => s * (LEN / 2 + d);
    let nut = [[RAD + 0.44, Y(-1.1)], [2.66, Y(-1.1)], [2.75, Y(-1)], [2.75, Y(0.5)], [2.62, Y(0.62)], [2.62, Y(0.74)], [2.75, Y(0.86)], [2.75, Y(1.5)], [2.6, Y(1.66)],
      [1.1, Y(1.66)], [1.04, Y(1.72)], [1.04, Y(2.3)], [0.96, Y(2.38)], [0.46, Y(2.38)], [0.46, Y(1.35)], [0.12, Y(1.1)], [0.12, Y(0.85)], [RAD - 0.1, Y(0.58)], [RAD + 0.44, Y(0.58)]];
    if (s < 0) nut = nut.reverse();
    column.add(cutaway(nut, FROM, SWEEP, hub, face));
    // Frit: a disc of sintered steel that keeps the beads in.
    const frit = put(column, turned(rod(RAD, Math.min(Y(0.02), Y(0.4)), Math.max(Y(0.02), Y(0.4)), 0.02), { from: FROM, sweep: SWEEP }), darkSteel({ roughness: 0.75, metalness: 0.7 }));
    frit.material.side = THREE.DoubleSide;
    // Finger-tight fitting and its tubing.
    put(column, knurl(0.78, 0.95), peek(), [0, Y(3.05), 0]);
    put(column, turned(rod(0.44, Math.min(Y(1.4), Y(2.7)), Math.max(Y(1.4), Y(2.7)))), peek());
    put(column, turned(rod(0.4, Math.min(Y(3.5), Y(4)), Math.max(Y(3.5), Y(4)), 0.08)), peek());
  }
  const line = (pts) => put(scene, new THREE.TubeGeometry(route(pts, 0.9), 90, 0.13, 14), steel());
  line([[-LEN / 2 - 1.2, 0, 0], [-LEN / 2 - 5.2, 0, 0], [-LEN / 2 - 5.2, FLOOR + 0.4, -1.6], [-LEN / 2 - 8.5, FLOOR + 0.2, -3]]);
  line([[LEN / 2 + 1.2, 0, 0], [CELL - 1.5, 0, 0]]);
  line([[CELL + 1.5, 0, 0], [CELL + 2.7, 0, 0], [CELL + 2.7, FLOOR, 0.6]]);

  // Cradles and bench.
  for (const x of [-7.6, 7.6]) {
    put(scene, rounded(1.1, 0.3, 3.4, 0.1), dark, [x, FLOOR + 0.15, 0]);
    put(scene, rounded(0.7, -FLOOR - 1.7, 1, 0.12), dark, [x, (FLOOR - 1.7) / 2, 0]);
    put(scene, turned(ring(RAD + 0.43, RAD + 0.72, x - 0.4, x + 0.4, 0.06), { closed: true, from: 1.15, sweep: 2.75 }), dark, null, { turn: [0, 0, -Math.PI / 2] }).material.side = THREE.DoubleSide;
  }
  scene.add(shadowFloor(FLOOR));

  // Detector cell: lamp above, quartz cell across the middle, light sensor below.
  const det3d = new THREE.Group(); det3d.position.x = CELL; scene.add(det3d);
  put(det3d, plate(roundRect(3, 4.6, 0.25), 1.5, { holes: [roundRect(1.9, 2.1, 0.12).reverse()], bevel: 0.05 }), dark, [0, 0, -0.1]);
  put(det3d, rounded(2.6, 4.2, 0.2, 0.06), graphite({ color: '#1a2027' }), [0, 0, -0.85]);
  put(det3d, rounded(1.6, -FLOOR - 2.3, 1.1, 0.1), dark, [0, (FLOOR - 2.3) / 2, -0.1]);
  put(det3d, rounded(2.6, 0.3, 2.4, 0.1), dark, [0, FLOOR + 0.15, -0.1]);
  for (const s of [-1, 1]) {
    put(det3d, turned(ring(0.14, 0.62, -0.28, 0.28, 0.05), { closed: true }), hub, [s * 0.98, 0, 0.1], { turn: [0, 0, Math.PI / 2] });
    put(det3d, turned(ring(0.3, 0.55, -0.12, 0.12, 0.04), { closed: true }), hub, [0, s * 0.98, 0.1]);
  }
  const quartz = put(det3d, new THREE.CylinderGeometry(0.42, 0.42, 1.5, 40, 1, true), glass({ color: '#9cc6d6', body: 0.12, edge: 0.7 }), [0, 0, 0.1], { turn: [0, 0, Math.PI / 2], cast: false });
  quartz.renderOrder = 4;
  const beamMat = new THREE.MeshBasicMaterial({ color: '#8b5cf6', transparent: true, opacity: 0.75, depthWrite: false });
  put(det3d, new THREE.CylinderGeometry(0.2, 0.2, 0.62, 20), beamMat, [0, 0.72, 0.1], { cast: false, receive: false });
  const beamOut = beamMat.clone();
  put(det3d, new THREE.CylinderGeometry(0.2, 0.2, 1.45, 20), beamOut, [0, -0.32, 0.1], { cast: false, receive: false });
  const lampTag = decal(['UV lamp'], 1.3, 0.34, { ink: '#d8c7ff', size: 0.72 }), diodeTag = decal(['Light sensor'], 1.7, 0.34, { ink: '#cfe3ee', size: 0.72 });
  put(det3d, lampTag.geometry, lampTag.material, [0, 1.66, 0.67], { cast: false });
  put(det3d, diodeTag.geometry, diodeTag.material, [0, -1.66, 0.67], { cast: false });

  // The packed bed, sawn level with the axis. Molecules run across the open face.
  const rnd = seeded(11);
  const tiltQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.72);
  const bed = new THREE.Group(); bed.quaternion.copy(tiltQ); scene.add(bed); // in here +z points out of the cut face
  const BEAD = 0.28, DEEP = 3 * BEAD;
  const packed = packSpheres(660, BEAD, [[-LEN / 2 + 0.2, -RAD + BEAD, -DEEP], [LEN / 2 - 0.2, RAD - BEAD, 0]], rnd, {
    keep(v) { const r = Math.hypot(v.y, v.z), m = RAD - BEAD; if (r > m) { v.y *= m / r; v.z *= m / r; } },
  });
  const NB = packed.length / 3;
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(BEAD, 22, 16), coated(), NB);
  beads.castShadow = beads.receiveShadow = true;
  const m4 = new THREE.Matrix4(), tone = new THREE.Color();
  const top = []; // beads on the open face, sorted into slices, for molecules to land on
  for (let i = 0; i < NB; i++) {
    const [x, y, z] = [packed[i * 3], packed[i * 3 + 1], packed[i * 3 + 2]];
    beads.setMatrixAt(i, m4.makeTranslation(x, y, z));
    beads.setColorAt(i, tone.setScalar(0.9 + rnd() * 0.1));
    if (z > -BEAD * 1.4) (top[Math.floor(x + LEN / 2)] ||= []).push([x, y, z]);
  }
  bed.add(beads);

  const NSTREAM = 80;
  const streamMesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.022, 0.6, 3, 6).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2f8fd0', transparent: true, opacity: 0.55, depthWrite: false }), NSTREAM);
  const streams = Array.from({ length: NSTREAM }, () => ({ x: (rnd() - 0.5) * LEN, y: (rnd() - 0.5) * 2 * (RAD - 0.2), z: 0.3 + rnd() * 0.45 }));
  streamMesh.frustumCulled = false;
  bed.add(streamMesh);

  // Molecules.
  const groups = SHOWN.map((id) => {
    const c = COMPOUNDS.find((q) => q.id === id);
    const mat = ball(c.color);
    const mesh = new THREE.InstancedMesh(moleculeShape(id, 0.12), mat, PER);
    mesh.frustumCulled = false; mesh.castShadow = true;
    bed.add(mesh);
    const inCell = new THREE.InstancedMesh(mesh.geometry, mat, PER);
    inCell.frustumCulled = false; det3d.add(inCell);
    return { c, mat, mesh, inCell, mols: [], hist: [], k: 1, stuckTime: 0, moveTime: 0, recentExit: 0 };
  });

  let simTime = 0, paused = lab.still, spotlightId = null;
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
        const y = (Math.random() - 0.5) * 2 * (RAD - 0.25), z = 0.2 + Math.random() * 0.4;
        return { x: -LEN / 2 + 0.1 + Math.random() * 0.5, y, z, stuck: false, done: false, out: 0, spin: Math.random() * 6, at: null };
      });
    }
    updateReadout();
  }

  // Stick to the closest bead on the open face, on the side the molecule came from.
  const tmp = new THREE.Vector3();
  function land(m) {
    m.stuck = true;
    const s = Math.floor(m.x + LEN / 2);
    let best = null, d2 = 1e9;
    for (let i = s - 1; i <= s + 1; i++) for (const b of top[i] || []) {
      const q = (b[0] - m.x) ** 2 + (b[1] - m.y) ** 2 + (b[2] - m.z) ** 2;
      if (q < d2) { d2 = q; best = b; }
    }
    if (!best) { m.at = [m.x, m.y, 0.1]; return; }
    tmp.set(m.x - best[0], m.y - best[1], Math.max(0.12, m.z - best[2])).setLength(BEAD + 0.09);
    m.at = [best[0] + tmp.x, best[1] + tmp.y, best[2] + tmp.z];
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
        if (m.done) { m.out += dt; continue; }
        if (m.stuck) {
          g.stuckTime += dt;
          if (Math.random() < pRelease) { m.stuck = false; m.z = 0.2 + Math.random() * 0.4; }
        } else {
          g.moveTime += dt;
          m.x += FLOW_V * dt * (0.7 + Math.random() * 0.6);
          m.y = Math.max(-RAD + 0.25, Math.min(RAD - 0.25, m.y + (Math.random() - 0.5) * 0.12));
          m.z = Math.max(0.12, Math.min(0.65, m.z + (Math.random() - 0.5) * 0.08));
          if (Math.random() < pGrab) land(m);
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
  function syncMeshes(dt = 0) {
    dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
    streams.forEach((s, i) => { dummy.position.set(s.x, s.y, s.z); dummy.updateMatrix(); streamMesh.setMatrixAt(i, dummy.matrix); });
    streamMesh.instanceMatrix.needsUpdate = true;

    const ease = dt ? 1 - Math.exp(-dt * 16) : 1;
    let dim = 0;
    for (const g of groups) {
      const faded = spotlightId && spotlightId !== g.c.id;
      g.mat.opacity = faded ? 0.16 : 1;
      if (g.mat.transparent !== !!faded) { g.mat.transparent = !!faded; g.mat.needsUpdate = true; }
      g.mols.forEach((m, i) => {
        const goal = m.stuck && m.at ? m.at : [m.x, m.y, m.z];
        if (!m.show || goal[0] < m.show[0] - 3) m.show = [...goal];
        for (let k = 0; k < 3; k++) m.show[k] += (goal[k] - m.show[k]) * (k === 0 && !m.stuck ? Math.max(ease, 0.5) : ease);
        if (!m.stuck) m.spin += dt * 2.2;
        dummy.position.fromArray(m.show);
        dummy.rotation.set(m.spin * 0.7, m.spin, m.spin * 0.4);
        dummy.scale.setScalar(m.done ? 0 : 1);
        dummy.updateMatrix();
        g.mesh.setMatrixAt(i, dummy.matrix);
        // Out of the column: a quick trip down the tubing, then in view as it crosses the cell.
        const q = m.done ? (m.out - 0.25) / 0.45 : 2;
        const inside = q > 0 && q < 1;
        dummy.position.set(-0.7 + q * 1.4, Math.sin(i * 7.3) * 0.22, 0.1 + Math.cos(i * 4.1) * 0.22);
        dummy.scale.setScalar(inside ? 0.85 : 0);
        dummy.updateMatrix();
        g.inCell.setMatrixAt(i, dummy.matrix);
        if (inside) dim += 0.16;
      });
      g.mesh.instanceMatrix.needsUpdate = g.inCell.instanceMatrix.needsUpdate = true;
    }
    beamOut.opacity += (0.75 * Math.exp(-dim) + 0.05 - beamOut.opacity) * 0.3; // less light gets through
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

  let readoutTick = 0;
  lab.onFrame((dt) => {
    if (paused) return;
    const sub = Number(spdEl.value);
    const n = Math.ceil(sub * 2);
    for (let i = 0; i < n; i++) step((dt * sub) / n);
    syncMeshes(dt * sub);
    readoutTick += dt;
    if (readoutTick > 0.25) { readoutTick = 0; updateReadout(); drawDetector(); }
  });

  const P = (x, y, z) => new THREE.Vector3(x, y, z);
  const NAMES = {
    overview: [
      { text: 'From the autosampler', at: P(-LEN / 2 - 5.2, -2, -0.8), side: 'bottom' },
      { text: 'Finger-tight fitting', at: P(-LEN / 2 - 3, -0.4, 0.6), side: 'top' },
      { text: 'Frit: holds the beads in', at: P(-LEN / 2 - 0.2, 0.4, 0.7), side: 'top' },
      { text: 'Steel tube, cut open', at: P(-3, -1.75, 1.2), side: 'bottom' },
      { text: 'Packed silica beads', at: P(4, 0.7, 0.6), side: 'top' },
      { text: 'UV detector cell', at: P(CELL, 0.5, 0.6), side: 'top' },
      { text: 'To waste', at: P(CELL + 2.7, -2.2, 0.3), side: 'bottom' },
    ],
    inside: [
      { text: 'Silica bead', at: () => tmp.fromArray(near).applyQuaternion(tiltQ).clone(), side: 'left' },
      { text: 'Oily C18 coat', at: () => tmp.fromArray(near2).add(P(0, 0.2, 0.12)).applyQuaternion(tiltQ).clone(), side: 'right' },
      { text: 'Steel wall', at: P(2.2, -1.75, 1.15), side: 'right' },
    ],
    detector: [
      { text: 'UV light in', at: P(CELL, 0.75, 0.3), side: 'right' },
      { text: 'Quartz cell', at: P(CELL + 0.5, 0.2, 0.5), side: 'right' },
      { text: 'Light that got through', at: P(CELL, -0.75, 0.3), side: 'right' },
    ],
  };
  const face3 = top.flat().sort((p, q) => q[2] - p[2]).slice(0, 160);
  const nearest = (x, y) => face3.reduce((p, q) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(q[0] - x, q[1] - y) ? p : q));
  const near = nearest(-1.9, 0.5), near2 = nearest(1.9, 0.4);

  // With the packing hidden, nothing should point at beads.
  let cam = 'overview';
  const setNames = () => lab.labels.set(NAMES[cam].filter((n) => beads.visible || !/bead|coat/i.test(n.text) || n.text.startsWith('Frit')));
  el.querySelector('#camBar').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'names') { lab.labels.show(!lab.labels.shown); b.classList.toggle('on', lab.labels.shown); return; }
    for (const x of el.querySelectorAll('#camBar [data-cam]')) x.classList.toggle('on', x === b);
    lab.setView(b.dataset.cam);
    cam = b.dataset.cam; setNames();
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
  el.querySelector('#pack').addEventListener('change', (e) => { beads.visible = e.target.checked; setNames(); });
  window.addEventListener('resize', drawDetector);

  el.querySelector('#pause').textContent = paused ? 'Play' : 'Pause';
  inject(); syncMeshes(); lab.start(); setNames();
  el.querySelector('#names').classList.toggle('on', lab.labels.shown);
  drawDetector();
  mountQuiz(el, 'separation');
  return () => { window.removeEventListener('resize', drawDetector); lab.dispose(); };
}

function smooth(arr) {
  return arr.map((_, i) => {
    let s = 0, n = 0;
    for (let j = -2; j <= 2; j++) { const v = arr[i + j]; if (v != null) { s += v; n++; } }
    return s / n;
  });
}
