import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { DEFAULTS, simulate, vanDeemterCurve } from '../chem.js';
import { setupCanvas } from '../plot.js';

const SIZES = [1.8, 2.7, 3.5, 5, 10];
const SIZE_COLORS = { 1.8: '#7c3aed', 2.7: '#2563eb', 3.5: '#0891b2', 5: '#16a34a', 10: '#ca8a04' };

export function mount(el) {
  let p = { ...DEFAULTS, mode: 'isocratic', pctB: 50, dp: 5, flow: 1.0 };

  el.innerHTML = `
    <h1>Inside the column</h1>
    <p class="question">Why do smaller particles give sharper peaks but higher pressure?</p>
    <p class="lead">Your column is packed with millions of porous silica beads. Each bead is coated, inside its pores too, with C18 chains: 18-carbon "hairs" that greasy molecules stick to. Most of that sticky surface is inside the pores, so molecules have to diffuse in and back out.</p>
    <div class="grid two">
      <div>
        <div class="stage" id="stage"><div class="overlay" id="ov"></div></div>
        <p class="hint">One bead, zoomed in. The grey hairs are C18 chains; dark spots are pore openings; colored dots are analyte molecules wandering in and out. Drag to rotate.</p>
      </div>
      <div class="panel controls">
        <label>Particle size</label>
        <div class="seg" id="dpSeg">${SIZES.map((s) => `<button data-v="${s}" class="${s === p.dp ? 'on' : ''}">${s} µm</button>`).join('')}</div>
        <label>Flow rate <span class="val" id="flowv"></span></label>
        <input type="range" id="flow" min="0.05" max="3" step="0.05" value="${p.flow}">
        <canvas class="plot" id="vd" style="height:300px;margin-top:12px"></canvas>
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

  // 3D bead.
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b1220);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100); camera.position.set(0, 1.5, 9);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.autoRotate = true; controls.autoRotateSpeed = 0.6;
  scene.add(new THREE.AmbientLight(0xffffff, 0.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(4, 6, 6); scene.add(sun);

  const beadGroup = new THREE.Group(); scene.add(beadGroup);
  const R = 2;
  const silica = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 48), new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.95, transparent: true, opacity: 0.85 }));
  beadGroup.add(silica);
  // Pore openings.
  const NPORE = 160;
  const pores = new THREE.InstancedMesh(new THREE.CircleGeometry(0.11, 16), new THREE.MeshBasicMaterial({ color: 0x1f2937 }), NPORE);
  // C18 chains.
  const NCH = 2200;
  const chains = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 4), new THREE.MeshStandardMaterial({ color: 0x9ca3af }), NCH);
  const o = new THREE.Object3D(); const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < NPORE; i++) {
    const n = randUnit(); o.position.copy(n).multiplyScalar(R + 0.002); o.lookAt(n.clone().multiplyScalar(5)); o.updateMatrix(); pores.setMatrixAt(i, o.matrix);
  }
  for (let i = 0; i < NCH; i++) {
    const n = randUnit(); const dir = n.clone().add(randUnit().multiplyScalar(0.35)).normalize();
    o.position.copy(n).multiplyScalar(R + 0.1); o.quaternion.setFromUnitVectors(up, dir); o.scale.set(1, 1, 1); o.updateMatrix(); chains.setMatrixAt(i, o.matrix);
  }
  beadGroup.add(pores, chains);

  // Analyte molecules diffusing around and into the bead.
  const NM = 40;
  const mols = Array.from({ length: NM }, () => ({ pos: randUnit().multiplyScalar(R + 0.3 + Math.random() * 1.5) }));
  const molMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.5 }), NM);
  scene.add(molMesh);

  function updateOverlay() {
    const trip = (p.dp / 2) ** 2 / 6; // relative diffusion time, ∝ r²
    el.querySelector('#ov').textContent = `${p.dp} µm bead · pores ~10 nm wide · trip to the bead's center takes ${(trip / ((5 / 2) ** 2 / 6)).toFixed(2)}× as long as in a 5 µm bead`;
    const s = p.dp / 5; beadGroup.scale.setScalar(Math.min(1.6, 0.55 + s * 0.6));
  }

  let raf = 0;
  function loop() {
    raf = requestAnimationFrame(loop);
    const scale = beadGroup.scale.x;
    const Rs = R * scale;
    mols.forEach((m, i) => {
      m.pos.add(randUnit().multiplyScalar(0.06));
      const r = m.pos.length();
      if (r > Rs + 2) m.pos.multiplyScalar((Rs + 2) / r);
      if (r < 0.2) m.pos.multiplyScalar(0.2 / r);
      o.position.copy(m.pos); o.quaternion.identity(); o.scale.setScalar(1); o.updateMatrix(); molMesh.setMatrixAt(i, o.matrix);
    });
    molMesh.instanceMatrix.needsUpdate = true;
    controls.update(); renderer.render(scene, camera);
  }

  function drawVD() {
    const { ctx, w, h } = setupCanvas(vd);
    ctx.clearRect(0, 0, w, h);
    const left = 46, right = w - 10, top = 12, bottom = h - 34;
    const flows = []; for (let F = 0.05; F <= 3.0001; F += 0.025) flows.push(F);
    const curves = SIZES.map((s) => ({ s, pts: vanDeemterCurve({ ...p, dp: s }, flows) }));
    const yMax = 30; // µm
    const X = (F) => left + (F / 3) * (right - left);
    const Y = (H) => bottom - Math.min(H * 1e6, yMax) / yMax * (bottom - top);
    ctx.strokeStyle = '#e5e7eb'; ctx.fillStyle = '#6b7280'; ctx.font = '11px system-ui'; ctx.lineWidth = 1;
    for (let F = 0; F <= 3; F += 0.5) { ctx.beginPath(); ctx.moveTo(X(F), top); ctx.lineTo(X(F), bottom); ctx.stroke(); ctx.textAlign = 'center'; ctx.fillText(F.toFixed(1), X(F), bottom + 14); }
    for (let H = 0; H <= yMax; H += 5) { ctx.textAlign = 'right'; ctx.fillText(String(H), left - 6, Y(H * 1e-6) + 4); }
    ctx.textAlign = 'center'; ctx.fillText('Flow (mL/min, 4.6 mm column)', (left + right) / 2, h - 4);
    ctx.save(); ctx.translate(12, (top + bottom) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('Plate height H (µm), lower = sharper', 0, 0); ctx.restore();

    for (const c of curves) {
      const on = c.s === p.dp;
      ctx.strokeStyle = SIZE_COLORS[c.s]; ctx.lineWidth = on ? 3 : 1.2; ctx.globalAlpha = on ? 1 : 0.45;
      ctx.beginPath(); c.pts.forEach((q, i) => (i ? ctx.lineTo(X(q.flow), Y(q.H)) : ctx.moveTo(X(q.flow), Y(q.H)))); ctx.stroke();
      ctx.globalAlpha = 1;
      if (!on) continue;
      // The three terms for the selected size.
      for (const [key, col, label] of [['A', '#64748b', 'A: path differences'], ['B', '#0ea5e9', 'B: diffusion while waiting'], ['C', '#ef4444', 'C: lag inside pores']]) {
        ctx.strokeStyle = col; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.4; ctx.beginPath();
        c.pts.forEach((q, i) => (i ? ctx.lineTo(X(q.flow), Y(q[key])) : ctx.moveTo(X(q.flow), Y(q[key])))); ctx.stroke(); ctx.setLineDash([]);
        // Label spots chosen so the three labels never collide.
        const at = { A: [Math.round(c.pts.length * 0.3), 16, 'center'], B: [2, -4, 'left'], C: [c.pts.length - 1, -8, 'right'] }[key];
        const lp = c.pts[at[0]];
        ctx.fillStyle = col; ctx.textAlign = at[2];
        ctx.fillText(label, X(lp.flow) + (key === 'B' ? 8 : 0), Math.max(top + 10, Y(lp[key]) + at[1]));
      }
      const cur = vanDeemterCurve(p, [p.flow])[0];
      ctx.fillStyle = SIZE_COLORS[c.s]; ctx.beginPath(); ctx.arc(X(p.flow), Y(cur.H), 6, 0, Math.PI * 2); ctx.fill();
    }
  }

  function renderStats() {
    const sim = simulate(p);
    const flows = []; for (let F = 0.05; F <= 3; F += 0.01) flows.push(F);
    const best = vanDeemterCurve(p, flows).reduce((a, b) => (b.H < a.H ? b : a));
    const P = sim.pressure;
    el.querySelector('#stats').innerHTML = `
      <div class="stat"><div class="k">Plates (150 mm)</div><div class="v">${Math.round(sim.N).toLocaleString()}</div></div>
      <div class="stat"><div class="k">Sharpest at</div><div class="v">${best.flow.toFixed(2)} mL/min</div></div>
      <div class="stat ${P > 400 ? 'bad' : 'ok'}"><div class="k">Pressure</div><div class="v">${Math.round(P)} bar</div></div>`;
    el.querySelector('#flowv').textContent = p.flow.toFixed(2) + ' mL/min';
    el.querySelector('#why').innerHTML = `<b>Why:</b> at ${p.flow.toFixed(2)} mL/min with ${p.dp} µm particles, the column gives about ${Math.round(sim.N).toLocaleString()} plates at ${Math.round(P)} bar. ` +
      (p.flow < best.flow * 0.6 ? 'You are below the sweet spot: molecules spend so long in the column that they spread out by plain diffusion (the blue B term).' :
        p.flow > best.flow * 1.6 ? 'You are above the sweet spot: the solvent rushes past before molecules can get out of the pores, so they lag and smear (the red C term).' :
          'You are near the sweet spot, where the B and C effects balance.') +
      ` Smaller particles lower every part of the curve and flatten the right side, so you can run faster without losing sharpness. But pressure rises with 1/d²${P > 400 ? ', and this setting is beyond what a standard HPLC pump can deliver' : ''}.`;
  }

  function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); drawVD(); }

  el.querySelector('#dpSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    p = { ...p, dp: Number(b.dataset.v) };
    for (const x of el.querySelectorAll('#dpSeg button')) x.classList.toggle('on', x === b);
    updateOverlay(); drawVD(); renderStats();
  });
  flowEl.addEventListener('input', () => { p = { ...p, flow: Number(flowEl.value) }; drawVD(); renderStats(); });
  window.addEventListener('resize', resize);

  updateOverlay(); resize(); renderStats(); raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); controls.dispose(); renderer.dispose(); };
}

function randUnit() {
  const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
  return new THREE.Vector3(s * Math.cos(a), u, s * Math.sin(a));
}
