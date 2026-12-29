import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { DEFAULTS, simulate, vanDeemterCurve, pressureStatus } from '../chem.js';
import { setupCanvas, haloText } from '../plot.js';
import { syncRangeFill } from '../ui.js';
import { applyStudioEnv } from '../scene-env.js';
import { mountQuiz } from '../quiz-ui.js';

const SIZES = [1.8, 2.7, 3.5, 5, 10];
const SIZE_COLORS = { 1.8: '#7c3aed', 2.7: '#2563eb', 3.5: '#0891b2', 5: '#16a34a', 10: '#d97706' };

export function mount(el) {
  let p = { ...DEFAULTS, mode: 'isocratic', pctB: 50, dp: 5, flow: 1.0 };
  let hoverFlow = null;

  el.innerHTML = `
    <h1>Inside the column</h1>
    <p class="question">Why do smaller particles give sharper peaks but higher pressure?</p>
    <p class="lead">Your column is packed with millions of porous silica beads coated in C18 "hairs" (oily chains, 18 carbons long). Most sticky surface lives deep inside the pores. Crank up the flow rate below and watch the blue solvent rush past while amber molecules trapped inside pores lag behind.</p>
    <div class="grid two">
      <div>
        <div class="stage" id="stage">
          <div class="overlay" id="ov"></div>
          <div class="stage-bar" id="camBar">
            <button class="stage-btn on" data-cam="whole">Whole bead</button>
            <button class="stage-btn" data-cam="pore">Pore close-up</button>
          </div>
        </div>
        <div class="legend" style="margin-top:10px">
          <span class="legend-item"><span class="swatch" style="background:#38bdf8"></span>Molecule in flowing solvent</span>
          <span class="legend-item"><span class="swatch" style="background:#f59e0b"></span>Molecule lagging inside pore</span>
          <span class="legend-item"><span class="swatch" style="background:#5eead4"></span>C18 chains</span>
        </div>
      </div>
      <div class="panel controls">
        <label style="margin-top:0">Particle size</label>
        <div class="seg" id="dpSeg">${SIZES.map((s) => `<button data-v="${s}" class="${s === p.dp ? 'on' : ''}">${s} µm</button>`).join('')}</div>
        <label>Flow rate <span class="val" id="flowv"></span></label>
        <input type="range" id="flow" min="0.05" max="3" step="0.05" value="${p.flow}">
        <canvas class="plot" id="vd" style="height:310px;margin-top:12px"></canvas>
        <div class="stats" id="stats"></div>
      </div>
    </div>
    <div class="why" id="why"></div>
    <details class="math">
      <summary>Show the math: the van Deemter equation</summary>
      <p><span class="eq">H = A + B/u + C·u</span> where H is the plate height (smaller is better: more plates fit in the column) and u is how fast the solvent moves.</p>
      <p><b>A, eddy diffusion:</b> molecules take different paths around the beads, some short, some long. It scales with particle size and does not depend on flow.</p>
      <p><b>B/u, longitudinal diffusion:</b> molecules diffuse along the column while they wait. The slower the flow, the longer they wait, so this term grows at low flow.</p>
      <p><b>C·u, mass transfer:</b> molecules inside a pore fall behind the ones in the flowing stream. The faster the flow and the deeper the pores (bigger particles), the worse it gets. It scales with d<sub>p</sub>².</p>
      <p>Pressure follows <span class="eq">ΔP ∝ F · η · L / d<sub>p</sub>²</span>, so going from 5 µm to 1.8 µm raises pressure about 7.7 times at the same flow.</p>
    </details>`;

  const stage = el.querySelector('#stage');
  const vd = el.querySelector('#vd');
  const flowEl = el.querySelector('#flow');

  // 3D bead studio scene.
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x090f1e);
  const disposeEnv = applyStudioEnv(renderer, scene);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  const camGoalPos = new THREE.Vector3(0, 1.5, 9.2);
  let camLerping = false;
  camera.position.copy(camGoalPos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.autoRotate = true; controls.autoRotateSpeed = 0.55;
  controls.minDistance = 4; controls.maxDistance = 16;
  controls.addEventListener('start', () => { camLerping = false; });

  scene.add(new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 0.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(5, 7, 7); scene.add(sun);
  const rim = new THREE.DirectionalLight(0x2dd4bf, 0.9); rim.position.set(-6, -3, -5); scene.add(rim);

  const beadGroup = new THREE.Group(); scene.add(beadGroup);
  const R = 2;

  // Translucent silica sphere + subtle glowing core to suggest internal pore volume.
  const silica = new THREE.Mesh(
    new THREE.SphereGeometry(R, 64, 48),
    new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0, roughness: 0.45, metalness: 0.05,
      transparent: true, opacity: 0.52, clearcoat: 0.3,
    }),
  );
  const innerCore = new THREE.Mesh(
    new THREE.SphereGeometry(R * 0.88, 32, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, wireframe: true, transparent: true, opacity: 0.18 }),
  );
  beadGroup.add(silica, innerCore);

  // Pore openings.
  const NPORE = 160;
  const pores = new THREE.InstancedMesh(new THREE.CircleGeometry(0.115, 16), new THREE.MeshBasicMaterial({ color: 0x0f172a }), NPORE);
  // C18 hydrophobic brush chains (teal-silver).
  const NCH = 2200;
  const chains = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.009, 0.007, 0.24, 5),
    new THREE.MeshStandardMaterial({ color: 0x5eead4, roughness: 0.4, metalness: 0.1 }),
    NCH,
  );
  const o = new THREE.Object3D(); const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < NPORE; i++) {
    const n = randUnit(); o.position.copy(n).multiplyScalar(R + 0.004); o.lookAt(n.clone().multiplyScalar(5)); o.updateMatrix(); pores.setMatrixAt(i, o.matrix);
  }
  for (let i = 0; i < NCH; i++) {
    const n = randUnit(); const dir = n.clone().add(randUnit().multiplyScalar(0.35)).normalize();
    o.position.copy(n).multiplyScalar(R + 0.11); o.quaternion.setFromUnitVectors(up, dir); o.scale.set(1, 1, 1); o.updateMatrix(); chains.setMatrixAt(i, o.matrix);
  }
  beadGroup.add(pores, chains);

  // External solvent flow streaks rushing past the bead (speed tracks flow slider!).
  const NFLOW = 70;
  const flowMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.7, 6),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.3 }),
    NFLOW,
  );
  const flowLines = Array.from({ length: NFLOW }, () => ({
    x: (Math.random() - 0.5) * 14,
    y: (Math.random() - 0.5) * 7,
    z: (Math.random() - 0.5) * 7,
  }));
  flowMesh.frustumCulled = false;
  scene.add(flowMesh);

  // Two-state analyte molecules: cyan outside (moving with flow), amber inside pores (diffusing slowly).
  const NM = 48;
  const mols = Array.from({ length: NM }, () => ({ pos: randUnit().multiplyScalar(R * 0.4 + Math.random() * 2.8) }));
  const molMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.075, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, envMapIntensity: 0.35 }),
    NM,
  );
  const colIn = new THREE.Color(0xf59e0b);
  const colOut = new THREE.Color(0x38bdf8);
  molMesh.frustumCulled = false;
  scene.add(molMesh);

  function updateOverlay() {
    const trip = (p.dp / 2) ** 2 / 6;
    el.querySelector('#ov').textContent = `${p.dp} µm bead · pores ~10 nm · diffusion trip to center: ${(trip / ((5 / 2) ** 2 / 6)).toFixed(2)}× vs 5 µm`;
    const s = p.dp / 5;
    beadGroup.scale.setScalar(Math.min(1.5, 0.55 + s * 0.55));
  }

  let raf = 0;
  function loop() {
    raf = requestAnimationFrame(loop);
    const scale = beadGroup.scale.x;
    const Rs = R * scale;
    const flowSpd = 0.03 + p.flow * 0.09;

    // External solvent streaks.
    for (let i = 0; i < NFLOW; i++) {
      const f = flowLines[i];
      f.x += flowSpd;
      if (f.x > 7) f.x = -7;
      // Push streaks gently around the bead
      const d = Math.hypot(f.x, f.y, f.z);
      let y = f.y, z = f.z;
      if (d < Rs + 0.5) {
        const push = (Rs + 0.5) / Math.max(0.2, Math.hypot(y, z));
        y *= push; z *= push;
      }
      o.position.set(f.x, y, z);
      o.rotation.set(0, 0, Math.PI / 2);
      o.scale.set(1, 0.6 + p.flow * 0.5, 1);
      o.updateMatrix();
      flowMesh.setMatrixAt(i, o.matrix);
    }
    flowMesh.instanceMatrix.needsUpdate = true;

    // Analyte molecules.
    mols.forEach((m, i) => {
      const r0 = m.pos.length();
      const inside = r0 < Rs + 0.12;
      m.pos.add(randUnit().multiplyScalar(inside ? 0.045 : 0.065));
      if (!inside) m.pos.x += flowSpd * 0.45;
      const r = m.pos.length();
      if (r > Rs + 2.4) {
        m.pos.copy(randUnit().multiplyScalar(Rs + 1.8));
        if (m.pos.x > 0) m.pos.x *= -1;
      }
      if (r < 0.25) m.pos.multiplyScalar(0.25 / r);
      o.position.copy(m.pos); o.quaternion.identity(); o.scale.setScalar(inside ? 1.15 : 0.9); o.updateMatrix();
      molMesh.setMatrixAt(i, o.matrix);
      molMesh.setColorAt(i, inside ? colIn : colOut);
    });
    molMesh.instanceMatrix.needsUpdate = true;
    if (molMesh.instanceColor) molMesh.instanceColor.needsUpdate = true;

    if (camLerping) {
      camera.position.lerp(camGoalPos, 0.08);
      if (camera.position.distanceTo(camGoalPos) < 0.08) camLerping = false;
    }
    controls.update();
    renderer.render(scene, camera);
  }

  function vdBox(w, h) { return { left: 46, right: w - 12, top: 14, bottom: h - 34 }; }

  function drawVD() {
    const { ctx, w, h } = setupCanvas(vd);
    ctx.clearRect(0, 0, w, h);
    const { left, right, top, bottom } = vdBox(w, h);
    const flows = []; for (let F = 0.05; F <= 3.0001; F += 0.025) flows.push(F);
    const curves = SIZES.map((s) => ({ s, pts: vanDeemterCurve({ ...p, dp: s }, flows) }));
    const yMax = 38; // µm
    const X = (F) => left + (F / 3) * (right - left);
    const Y = (H) => bottom - ((H * 1e6) / yMax) * (bottom - top);

    // Sweet-spot highlight band for selected particle size.
    const selCurve = curves.find((c) => c.s === p.dp);
    const best = selCurve.pts.reduce((a, b) => (b.H < a.H ? b : a));
    const bandL = Math.max(left, X(best.flow * 0.65));
    const bandR = Math.min(right, X(best.flow * 1.45));
    ctx.fillStyle = 'rgba(22, 163, 74, 0.08)';
    ctx.fillRect(bandL, top, bandR - bandL, bottom - top);
    ctx.fillStyle = '#15803d'; ctx.font = '600 10px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('Sweet spot', (bandL + bandR) / 2, top + 11);

    // Grid & axes.
    ctx.strokeStyle = '#e2e8f0'; ctx.fillStyle = '#64748b'; ctx.font = '11px system-ui'; ctx.lineWidth = 1;
    for (let F = 0; F <= 3; F += 0.5) {
      ctx.beginPath(); ctx.moveTo(X(F), top); ctx.lineTo(X(F), bottom); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(F.toFixed(1), X(F), bottom + 14);
    }
    for (let H = 0; H <= yMax; H += 10) {
      ctx.beginPath(); ctx.moveTo(left, Y(H * 1e-6)); ctx.lineTo(right, Y(H * 1e-6)); ctx.stroke();
      ctx.textAlign = 'right'; ctx.fillText(String(H), left - 6, Y(H * 1e-6) + 4);
    }
    ctx.textAlign = 'center'; ctx.fillText('Flow (mL/min, 4.6 mm column)', (left + right) / 2, h - 4);
    ctx.save(); ctx.translate(12, (top + bottom) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('Plate height H (µm), lower = sharper', 0, 0); ctx.restore();

    // Clip curves to plot area so high-H curves exit cleanly instead of flattening!
    ctx.save();
    ctx.beginPath(); ctx.rect(left, top, right - left, bottom - top); ctx.clip();

    for (const c of curves) {
      const on = c.s === p.dp;
      ctx.strokeStyle = SIZE_COLORS[c.s]; ctx.lineWidth = on ? 3 : 1.3; ctx.globalAlpha = on ? 1 : 0.38;
      ctx.beginPath(); c.pts.forEach((q, i) => (i ? ctx.lineTo(X(q.flow), Y(q.H)) : ctx.moveTo(X(q.flow), Y(q.H)))); ctx.stroke();
      ctx.globalAlpha = 1;
      if (!on) continue;

      for (const [key, col, label] of [['A', '#64748b', 'A: path differences'], ['B', '#0ea5e9', 'B/u: diffusion'], ['C', '#ef4444', 'C·u: pore lag']]) {
        ctx.strokeStyle = col; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.4; ctx.beginPath();
        c.pts.forEach((q, i) => (i ? ctx.lineTo(X(q.flow), Y(q[key])) : ctx.moveTo(X(q.flow), Y(q[key])))); ctx.stroke(); ctx.setLineDash([]);
        const at = { A: [Math.round(c.pts.length * 0.35), 14, 'center'], B: [3, -4, 'left'], C: [c.pts.length - 2, -6, 'right'] }[key];
        const lp = c.pts[at[0]];
        ctx.fillStyle = col; ctx.textAlign = at[2]; ctx.font = '600 10.5px system-ui';
        haloText(ctx, label, X(lp.flow) + (key === 'B' ? 6 : 0), Math.min(bottom - 6, Math.max(top + 22, Y(lp[key]) + at[1])));
      }

      // Active operating point with halo.
      const cur = vanDeemterCurve(p, [p.flow])[0];
      const cx = X(p.flow), cy = Y(cur.H);
      ctx.fillStyle = SIZE_COLORS[c.s] + '33'; ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = SIZE_COLORS[c.s]; ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    }
    // Name each curve by its bead size, where it leaves the plot or near the right edge.
    ctx.font = '700 10.5px system-ui'; ctx.textAlign = 'center';
    for (const c of curves) {
      const exit = c.pts.findIndex((q) => q.flow > 0.5 && q.H * 1e6 > yMax * 0.9);
      const q = c.pts[exit > 0 ? exit : Math.round(c.pts.length * 0.72)];
      ctx.fillStyle = SIZE_COLORS[c.s];
      haloText(ctx, `${c.s} µm`, X(q.flow), Y(q.H) + 4);
    }
    ctx.restore();

    // Hover crosshair readout.
    if (hoverFlow != null && hoverFlow >= 0.05 && hoverFlow <= 3) {
      const hv = vanDeemterCurve(p, [hoverFlow])[0];
      const hx = X(hoverFlow);
      ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(hx, top); ctx.lineTo(hx, bottom); ctx.stroke();
      ctx.setLineDash([]);
      const tip = `${hoverFlow.toFixed(2)} mL/min → H = ${(hv.H * 1e6).toFixed(1)} µm (A ${(hv.A * 1e6).toFixed(1)} · B ${(hv.B * 1e6).toFixed(1)} · C ${(hv.C * 1e6).toFixed(1)})`;
      ctx.font = '600 11px system-ui';
      const tw = ctx.measureText(tip).width + 14;
      const bx = Math.min(right - tw, Math.max(left, hx - tw / 2));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(bx, top + 2, tw, 20);
      ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'left';
      ctx.fillText(tip, bx + 7, top + 15);
    }
  }

  function renderStats() {
    const sim = simulate(p);
    const flows = []; for (let F = 0.05; F <= 3; F += 0.02) flows.push(F);
    const best = vanDeemterCurve(p, flows).reduce((a, b) => (b.H < a.H ? b : a));
    const P = sim.pressure;
    el.querySelector('#stats').innerHTML = `
      <div class="stat"><div class="k">Plates (150 mm)</div><div class="v">${Math.round(sim.N).toLocaleString()}</div></div>
      <div class="stat"><div class="k">Sharpest at</div><div class="v">${best.flow.toFixed(2)} mL/min</div></div>
      <div class="stat ${pressureStatus(P).level}"><div class="k">Pressure (${pressureStatus(P).label})</div><div class="v">${Math.round(P)} bar</div></div>`;
    el.querySelector('#flowv').textContent = p.flow.toFixed(2) + ' mL/min';
    syncRangeFill(flowEl);
    el.querySelector('#why').innerHTML = `<b>Why:</b> at ${p.flow.toFixed(2)} mL/min with ${p.dp} µm particles, the column gives about ${Math.round(sim.N).toLocaleString()} plates (more plates = narrower peaks) at ${Math.round(P)} bar. ` +
      (p.flow < best.flow * 0.6 ? 'You are below the sweet spot: molecules spend so long in the column that they spread out by plain diffusion (the blue B/u term).' :
        p.flow > best.flow * 1.6 ? 'You are above the sweet spot: the solvent rushes past before molecules can get out of the pores, so they lag and smear (the red C·u term).' :
          'You are in the sweet spot, where the B/u and C·u effects balance.') +
      ` Smaller particles shrink the path differences (A) and the pore lag (C·u); plain diffusion (B/u) stays the same. <b>Why the pressure climbs:</b> smaller beads leave narrower gaps between them, and pushing liquid through narrow gaps takes far more force. Half the bead size needs 4 times the pressure (1/d²)${P > 1300 ? '. This setting is beyond any real pump or column' : P > 400 ? ', and this setting is more than a standard 400 bar HPLC pump can deliver' : ''}.`;
  }

  function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); drawVD(); }

  el.querySelector('#camBar').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cam]'); if (!b) return;
    for (const x of el.querySelectorAll('#camBar button')) x.classList.toggle('on', x === b);
    camGoalPos.set(0, b.dataset.cam === 'pore' ? 0.6 : 1.5, b.dataset.cam === 'pore' ? 4.4 : 9.2);
    camLerping = true;
  });

  vd.addEventListener('mousemove', (e) => {
    const r = vd.getBoundingClientRect();
    const { left, right } = vdBox(r.width, r.height);
    hoverFlow = ((e.clientX - r.left - left) / (right - left)) * 3;
    drawVD();
  });
  vd.addEventListener('mouseleave', () => { hoverFlow = null; drawVD(); });

  el.querySelector('#dpSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    p = { ...p, dp: Number(b.dataset.v) };
    for (const x of el.querySelectorAll('#dpSeg button')) x.classList.toggle('on', x === b);
    updateOverlay(); drawVD(); renderStats();
  });
  flowEl.addEventListener('input', () => { p = { ...p, flow: Number(flowEl.value) }; drawVD(); renderStats(); });
  window.addEventListener('resize', resize);

  updateOverlay(); resize(); renderStats(); mountQuiz(el, 'column'); raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); disposeEnv(); controls.dispose(); renderer.dispose(); };
}

function randUnit() {
  const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
  return new THREE.Vector3(s * Math.cos(a), u, s * Math.sin(a));
}
