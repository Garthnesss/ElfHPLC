import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { COMPOUNDS, absorptivity } from '../chem.js';
import { setupCanvas } from '../plot.js';
import { syncAllRanges } from '../ui.js';
import { applyStudioEnv, makeGlowSprite, makeLabel, fitWidth } from '../scene-env.js';

export function mount(el) {
  let compoundId = 'caff';
  let lambda = 273;
  let conc = 1.0;
  let paused = false;
  let simTime = 0;

  el.innerHTML = `
    <h1>3D UV Flow Cell &amp; Beer–Lambert</h1>
    <p class="question">How does a UV detector turn molecules in the flow cell into a chromatogram peak?</p>
    <p class="lead">As an eluting band sweeps through the 10 mm quartz flow cell, molecules absorb UV light at your chosen wavelength. Watch the transmitted beam (right) dim as the band passes, then brighten back up — and see why wavelength matters.</p>

    <div class="grid lab live">
      <div class="panel controls">
        <label for="fcComp">Compound passing through cell</label>
        <select id="fcComp">
          ${COMPOUNDS.map((c) => `<option value="${c.id}" ${c.id === compoundId ? 'selected' : ''}>${c.name} (main band ${c.lambdaMax} nm)</option>`).join('')}
        </select>

        <label for="fcLambda">Detector wavelength <span class="val" id="fcLambdaV">${lambda} nm</span></label>
        <input id="fcLambda" type="range" min="190" max="320" step="1" value="${lambda}">
        <div class="uv-bar"></div>
        <div class="uv-bar-labels"><span>190 nm</span><span>254 nm</span><span>320 nm</span></div>

        <label for="fcConc">Relative concentration <span class="val" id="fcConcV">${conc.toFixed(1)}×</span></label>
        <input id="fcConc" type="range" min="0.2" max="2.5" step="0.1" value="${conc}">

        <div class="btn-row">
          <button class="btn primary" id="fcRestart">Send peak again</button>
          <button class="btn" id="fcPause">Pause</button>
        </div>

        <div class="stats" id="fcStats" style="margin-top:14px"></div>
        <p class="hint" style="margin-top:10px">Drag to rotate the cutaway cell · <a href="#instrument">← Back to 3D Instrument</a></p>
      </div>

      <div class="live-main">
        <div class="stage live-first" id="stage" style="height:400px">
          <div class="overlay" id="fcOv">Deuterium lamp (left) → Quartz flow cell (10 mm) → Photodiode (right)</div>
        </div>
        <div class="panel live-rest" style="margin-top:14px">
          <h3>Live Absorbance (AU) &amp; Transmittance (%T)</h3>
          <canvas class="plot" id="fcPlot" style="height:200px"></canvas>
          <div class="why" id="fcWhy"></div>
          <details class="math">
            <summary>Show the math: Beer–Lambert law</summary>
            <p><span class="eq">A = −log₁₀(I / I₀) = ε(λ) · b · c</span></p>
            <p>Where <span class="eq">I₀</span> is incident light entering the cell, <span class="eq">I</span> is transmitted light reaching the photodiode, <span class="eq">b</span> is the optical path length (typically 10 mm), and <span class="eq">ε(λ)</span> is how strongly the molecule absorbs at wavelength λ.</p>
            <p>Because <span class="eq">A = 1.0</span> means only <span class="eq">10%</span> of light gets through (<span class="eq">%T = 100 · 10<sup>−A</sup></span>), very high concentrations eventually run out of light and flatten the top of the calibration curve.</p>
          </details>
        </div>
      </div>
    </div>`;

  const stage = el.querySelector('#stage');
  const plotCanvas = el.querySelector('#fcPlot');

  // 3D Cutaway Flow Cell Scene
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x090f1e);
  const disposeEnv = applyStudioEnv(renderer, scene);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 3.2, 10.5);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 4; controls.maxDistance = 30;

  scene.add(new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 0.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(5, 8, 7); scene.add(sun);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.35, roughness: 0.4 });

  // Lamp housing (left)
  const lampBox = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.0, 1.8), darkMat);
  lampBox.position.set(-4.6, 0, 0); scene.add(lampBox);
  const lampOrb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshBasicMaterial({ color: 0xc084fc }));
  lampOrb.position.set(-3.7, 0, 0); scene.add(lampOrb);
  const lampGlow = makeGlowSprite(0xa855f7, 2.2, 0.75);
  lampGlow.position.set(-3.6, 0, 0); scene.add(lampGlow);

  // Photodiode housing (right)
  const pdBox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.8, 1.8), darkMat);
  pdBox.position.set(4.6, 0, 0); scene.add(pdBox);
  const pdSensorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const pdSensor = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.15, 20), pdSensorMat);
  pdSensor.rotation.z = Math.PI / 2; pdSensor.position.set(3.85, 0, 0); scene.add(pdSensor);
  const pdGlow = makeGlowSprite(0x38bdf8, 2.0, 0.65);
  pdGlow.position.set(3.7, 0, 0); scene.add(pdGlow);

  scene.add(makeLabel('UV lamp', -4.6, 1.5, 0, 0.42), makeLabel('Flow cell', 0, 1.5, 0, 0.42), makeLabel('Photodiode', 4.6, 1.5, 0, 0.42));

  // Cutaway quartz flow cell body (Z-flow channel)
  const CELL_LEN = 4.6;
  const cellShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 0.85, CELL_LEN, 32, 1, true, 0, Math.PI * 1.45),
    new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.26, side: THREE.DoubleSide, roughness: 0.08, clearcoat: 1 }),
  );
  cellShell.rotation.z = Math.PI / 2;
  cellShell.rotation.x = 0.6;
  scene.add(cellShell);

  // Inlet & outlet Z-tubes
  const inletTube = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.0, 14), steelMat);
  inletTube.position.set(-CELL_LEN / 2 + 0.3, -1.35, 0); scene.add(inletTube);
  const outletTube = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.0, 14), steelMat);
  outletTube.position.set(CELL_LEN / 2 - 0.3, 1.35, 0); scene.add(outletTube);

  // Incident beam I0 (left -> cell) and Transmitted beam I (cell -> photodiode)
  const incBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 3.8, 16),
    new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.7 }),
  );
  incBeam.rotation.z = Math.PI / 2; incBeam.position.set(-1.8, 0, 0); scene.add(incBeam);

  const transMat = new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.7 });
  const transBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.8, 16), transMat);
  transBeam.rotation.z = Math.PI / 2; transBeam.position.set(1.9, 0, 0); scene.add(transBeam);

  // Analyte molecules flowing through the cell
  const NM = 90;
  const molMat = new THREE.MeshStandardMaterial({ color: 0x2a9d8f, emissive: 0x2a9d8f, emissiveIntensity: 0.4 });
  const molMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.095, 10, 8), molMat, NM);
  molMesh.frustumCulled = false;
  scene.add(molMesh);
  const mols = Array.from({ length: NM }, (_, i) => ({
    x: -CELL_LEN / 2 + (i / NM) * CELL_LEN,
    y: (Math.random() - 0.5) * 1.1,
    z: (Math.random() - 0.5) * 1.1,
  }));

  const CYCLE = 8.0; // seconds per peak sweep
  function getCompound() { return COMPOUNDS.find((c) => c.id === compoundId); }

  function absorbanceAt(t) {
    const c = getCompound();
    const e = absorptivity(c, lambda);
    const z = (t - CYCLE * 0.45) / 0.85;
    const peakShape = Math.exp(-0.5 * z * z);
    return e * conc * 0.95 * peakShape; // peak AU ~ 0.1 .. 2.0
  }

  function updateText() {
    const c = getCompound();
    const e = absorptivity(c, lambda);
    const peakA = e * conc * 0.95;
    const minT = Math.pow(10, -peakA) * 100;
    el.querySelector('#fcLambdaV').textContent = `${lambda} nm`;
    el.querySelector('#fcConcV').textContent = `${conc.toFixed(1)}×`;
    syncAllRanges(el);

    molMat.color.set(c.color);
    molMat.emissive.set(c.color);

    el.querySelector('#fcStats').innerHTML = `
      <div class="stat"><div class="k">ε at ${lambda} nm vs main band</div><div class="v">${(e / c.eps * 100).toFixed(0)}%</div></div>
      <div class="stat"><div class="k">Peak absorbance</div><div class="v">${peakA.toFixed(2)} AU</div></div>
      <div class="stat ${minT < 15 ? 'bad' : 'ok'}"><div class="k">Min light transmitted</div><div class="v">${minT.toFixed(1)}% T</div></div>`;

    const diff = Math.abs(lambda - c.lambdaMax);
    const pct = `${(e / c.eps * 100).toFixed(0)}%`;
    const through = `${minT.toFixed(1)}%`;
    el.querySelector('#fcWhy').innerHTML = `<b>Why:</b> ${c.name} has its main absorption band at <b>${c.lambdaMax} nm</b>. ` +
      (e / c.eps > 1.05 ? `At <b>${lambda} nm</b> it absorbs even more (${pct} of that band), because far-UV light is absorbed by almost any molecule with a ring or double bond. More signal sounds good, but solvents and impurities absorb here too, so the baseline drifts and you can no longer tell compounds apart. That is why methods usually use the main band.` :
        diff <= 10 ? `At <b>${lambda} nm</b> you are right on it (${pct}), so only ${through} of the light gets through at the peak’s top.` :
          `At <b>${lambda} nm</b> you are ${diff} nm away, so it absorbs only ${pct} as strongly and ${through} of the light still gets through at the peak’s top.`);
  }

  function drawPlot() {
    const { ctx, w, h } = setupCanvas(plotCanvas);
    const left = 48, right = w - 48, top = 14, bottom = h - 28;
    const pw = right - left, ph = bottom - top;
    const c = getCompound();
    const peakA = Math.max(0.5, absorptivity(c, lambda) * conc * 0.95 * 1.15);
    const X = (t) => left + (t / CYCLE) * pw;
    const YA = (a) => bottom - (a / peakA) * ph;
    const YT = (pct) => bottom - (pct / 100) * ph;

    ctx.clearRect(0, 0, w, h);
    ctx.font = '11px system-ui'; ctx.strokeStyle = '#e2e8f0'; ctx.fillStyle = '#64748b'; ctx.lineWidth = 1;
    for (let t = 0; t <= CYCLE; t += 2) {
      ctx.beginPath(); ctx.moveTo(X(t), top); ctx.lineTo(X(t), bottom); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(t + ' s', X(t), bottom + 14);
    }
    ctx.fillStyle = c.color; ctx.textAlign = 'right';
    ctx.fillText(peakA.toFixed(1) + ' AU', left - 6, top + 10);
    ctx.fillText('0 AU', left - 6, bottom);
    ctx.fillStyle = '#0ea5e9'; ctx.textAlign = 'left';
    ctx.fillText('100% T', right + 6, top + 10);
    ctx.fillText('0% T', right + 6, bottom);

    // %T dashed curve
    ctx.strokeStyle = '#0ea5e9'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const t = (i / 180) * CYCLE;
      const pct = Math.pow(10, -absorbanceAt(t)) * 100;
      i ? ctx.lineTo(X(t), YT(pct)) : ctx.moveTo(X(t), YT(pct));
    }
    ctx.stroke(); ctx.setLineDash([]);

    // Absorbance solid curve
    ctx.strokeStyle = c.color; ctx.lineWidth = 2.2; ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const t = (i / 180) * CYCLE;
      const a = absorbanceAt(t);
      i ? ctx.lineTo(X(t), YA(a)) : ctx.moveTo(X(t), YA(a));
    }
    ctx.stroke();

    // Live cursor
    const curA = absorbanceAt(simTime);
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(X(simTime), top); ctx.lineTo(X(simTime), bottom); ctx.stroke();
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(X(simTime), YA(curA), 5, 0, Math.PI * 2); ctx.fill();
  }

  let raf = 0, last = performance.now();
  const dummy = new THREE.Object3D();
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!paused) simTime = (simTime + dt) % CYCLE;

    const A = absorbanceAt(simTime);
    const T = Math.pow(10, -A); // 0..1 transmittance

    // Dim transmitted beam & photodiode glow dynamically!
    transMat.opacity = 0.08 + 0.72 * T;
    pdGlow.material.opacity = 0.08 + 0.65 * T;
    pdSensorMat.color.setHex(0x38bdf8).multiplyScalar(0.25 + 0.75 * T);

    // Move molecules across cell; scale visibility with instantaneous concentration in cell
    const z = (simTime - CYCLE * 0.45) / 0.85;
    const bandDensity = Math.exp(-0.5 * z * z);
    const activeCount = Math.max(4, Math.round(NM * Math.min(1, 0.12 + bandDensity * conc * 0.5)));

    for (let i = 0; i < NM; i++) {
      const m = mols[i];
      if (!paused) m.x += dt * 1.4;
      if (m.x > CELL_LEN / 2) m.x -= CELL_LEN;
      dummy.position.set(m.x, m.y, m.z);
      dummy.scale.setScalar(i < activeCount ? 1 : 0.0001);
      dummy.updateMatrix();
      molMesh.setMatrixAt(i, dummy.matrix);
    }
    molMesh.instanceMatrix.needsUpdate = true;

    el.querySelector('#fcOv').textContent = `A = ${A.toFixed(2)} AU · Transmitted light = ${(T * 100).toFixed(0)}%`;
    drawPlot();
    controls.update();
    renderer.render(scene, camera);
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    drawPlot();
  }

  el.querySelector('#fcComp').addEventListener('change', (e) => {
    compoundId = e.target.value;
    const c = getCompound();
    lambda = c.lambdaMax;
    el.querySelector('#fcLambda').value = lambda;
    updateText();
  });
  el.querySelector('#fcLambda').addEventListener('input', (e) => { lambda = Number(e.target.value); updateText(); });
  el.querySelector('#fcConc').addEventListener('input', (e) => { conc = Number(e.target.value); updateText(); });
  el.querySelector('#fcRestart').addEventListener('click', () => { simTime = 0; });
  el.querySelector('#fcPause').addEventListener('click', (e) => { paused = !paused; e.target.textContent = paused ? 'Play' : 'Pause'; });
  window.addEventListener('resize', resize);

  resize(); fitWidth(camera, camera.position, controls.target, 6.2); updateText();
  raf = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); disposeEnv(); controls.dispose(); renderer.dispose(); };
}
