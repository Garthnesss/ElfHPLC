import * as THREE from 'three';
import { COMPOUNDS, absorptivity } from '../chem.js';
import { setupCanvas } from '../plot.js';
import { syncAllRanges } from '../ui.js';
import {
  createStage, steel, brushed, darkSteel, graphite, peek, plastic, glass, ball, cutFace,
  put, turned, rod, ring, cutaway, rounded, plate, roundRect, hex, knurl, route, texture, shadowFloor, moleculeShape, seeded,
} from '../lab3d.js';

export function mount(el) {
  let compoundId = 'caff';
  let lambda = 273;
  let conc = 1.0;
  let paused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let simTime = 0;

  el.innerHTML = `
    <h1>3D UV Flow Cell &amp; Beer–Lambert</h1>
    <p class="question">How does a UV detector turn molecules in the flow cell into a chromatogram peak?</p>
    <p class="lead">The lamp makes every UV wavelength at once. A grating (a mirror with fine grooves) fans them out like a rainbow, and turning it decides which one passes through the slit and into the flow cell. Watch the beam fade along the cell as a band of molecules passes, then recover.</p>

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
          <button class="btn" id="fcPause">${paused ? 'Play' : 'Pause'}</button>
        </div>

        <div class="stats" id="fcStats" style="margin-top:14px"></div>
        <p class="hint" style="margin-top:10px">UV is invisible, so the beam colors are stand-ins that match the bar above, and the molecules are drawn millions of times too big. This is a single-wavelength detector (VWD). A diode-array detector (DAD) sends all the light through the cell first and fans it out afterward. Drag to turn the model. <a href="#instrument">← Back to 3D Instrument</a></p>
      </div>

      <div class="live-main">
        <div class="stage live-first" id="stage">
          <div class="overlay" id="fcOv"></div>
          <div class="stage-bar" id="camBar">
            <div class="btn-group"><button class="stage-btn" id="names">Names</button></div>
            <div class="btn-group">
              <button class="stage-btn on" data-cam="whole">Whole light path</button>
              <button class="stage-btn" data-cam="grating">Grating and slit</button>
              <button class="stage-btn" data-cam="cell">Inside the cell</button>
            </div>
          </div>
        </div>
        <div class="panel live-rest" style="margin-top:14px">
          <h3>Live Absorbance (AU) &amp; Transmittance (%T)</h3>
          <canvas class="plot" id="fcPlot" role="img" aria-label="Absorbance and transmitted light as the peak passes" style="height:200px"></canvas>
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

  const lab = createStage(stage, {
    label: 'Light path of a UV detector: lamp, turning grating, slit, cut-open flow cell with molecules, and light sensor.',
    back: 'dark', reach: 11, sun: [-5, 12, 8], minDistance: 3, maxDistance: 40, maxTilt: 1.5,
    views: {
      whole: { target: [-0.6, 0, -1.1], turn: 0.12, tilt: 0.62, w: 15.6, h: 9.4 },
      grating: { target: [-4.7, -0.1, -1.2], turn: 0.95, tilt: 0.85, w: 6.6, h: 6 },
      cell: { target: [0, 0.05, 0], turn: 0, tilt: 0.3, w: 6.6, h: 3.9 },
    },
  });
  const { scene } = lab;
  const M = { steel: steel(), brushed: brushed(), gun: darkSteel(), dark: graphite(), plate: graphite({ color: '#46525e', roughness: 0.55 }), peek: peek(), cut: cutFace(), quartz: glass({ color: '#a8d4e6', body: 0.12, edge: 0.75 }) };
  const Z90 = [0, 0, Math.PI / 2], X90 = [Math.PI / 2, 0, 0];
  const BASE = -1.55, L = 4.6; // bench height; cell length on screen (10 mm in life)
  // The lamp sits on the grating's side of the slit plate, so only the chosen color ever meets the plate.
  const LAMP = new THREE.Vector3(-4.95, 0, -4.05), GRATE = new THREE.Vector3(-6.1, 0, 0), SLIT = -3.35;

  // Optical bench with its grid of threaded holes.
  put(scene, rounded(16, 0.35, 8.4, 0.12), graphite({
    color: '#ffffff', roughness: 0.5,
    map: texture(512, 512, (g) => { g.fillStyle = '#39444f'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = '#10161c'; g.beginPath(); g.arc(32 + i * 64, 32 + j * 64, 7, 0, 7); g.fill(); g.strokeStyle = '#66737f'; g.lineWidth = 1.5; g.stroke(); } }, { repeat: true }),
  }), [-0.6, BASE - 0.18, -1.1]).material.map.repeat.set(2, 1);
  scene.add(shadowFloor(BASE - 0.36));
  const post = (x, z, top) => { put(scene, turned(rod(0.5, BASE, BASE + 0.14)), M.gun, [x, 0, z]); put(scene, turned(rod(0.14, BASE + 0.1, top)), M.steel, [x, 0, z]); };

  // Colors to stand in for wavelengths, matching the bar beside the slider.
  const STOPS = [[190, '#6d3fd0'], [222, '#8b4df5'], [262, '#3f72f0'], [294, '#19a8ea'], [320, '#12bd86']].map(([l, c]) => [l, new THREE.Color(c)]);
  const colorOf = (l, out = new THREE.Color()) => { for (let i = 1; i < STOPS.length; i++) if (l <= STOPS[i][0] || i === STOPS.length - 1) { const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i]; return out.copy(ca).lerp(cb, Math.min(1, Math.max(0, (l - a) / (b - a)))); } return out; };

  // Lamp: a glass bulb in a finned, open housing, facing the grating.
  const lamp = new THREE.Group(); lamp.position.copy(LAMP); lamp.lookAt(GRATE); scene.add(lamp);
  put(lamp, plate(roundRect(1.9, 2.3, 0.14), 1.9, { holes: [roundRect(1.3, 1.5, 0.1).reverse()], bevel: 0.05 }), M.dark);
  put(lamp, rounded(1.8, 2.2, 0.16, 0.05), M.dark, [0, 0, -0.95]);
  for (let i = 0; i < 6; i++) put(lamp, rounded(1.94, 0.07, 1.8, 0.03, 2), M.gun, [0, 1.2 + i * 0.12, 0]);
  put(lamp, turned([[0, -0.72], [0.26, -0.72], [0.28, -0.5], [0.42, -0.2], [0.42, 0.3], [0.3, 0.56], [0, 0.64]]), glass({ color: '#cbb8ff', body: 0.16, edge: 0.7 }), [0, 0, 0.15], { cast: false });
  put(lamp, rounded(0.34, 0.5, 0.12, 0.03), M.gun, [0, 0, 0.05]);
  put(lamp, new THREE.SphereGeometry(0.13, 20, 14), new THREE.MeshBasicMaterial({ color: '#ffffff' }), [0, 0, 0.18], { cast: false });
  const halo = texture(128, 128, (g) => { const k = g.createRadialGradient(64, 64, 2, 64, 64, 63); k.addColorStop(0, '#fff'); k.addColorStop(0.18, 'rgba(255,255,255,.55)'); k.addColorStop(0.5, 'rgba(255,255,255,.12)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); });
  const glowAt = (parent, at, size, color, opacity) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.position.set(...at); s.scale.setScalar(size); parent.add(s); return s;
  };
  glowAt(lamp, [0, 0, 0.4], 3.2, '#b79cff', 0.9);

  // Light: soft-edged, brightest in the middle, added on top of the scene.
  const lightMat = (o = {}) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, ...o });
  function ray(a, b, r0, r1, mat) {
    const m = put(scene, new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), 24, 1, true), mat, null, { cast: false, receive: false });
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    m.renderOrder = 8; return m;
  }
  const out = GRATE.clone().sub(LAMP).normalize();
  const lens = LAMP.clone().addScaledVector(out, 1.9);
  ray(LAMP.clone().addScaledVector(out, 0.5), lens, 0.1, 0.34, lightMat({ color: '#c9b6ff', opacity: 0.16 }));
  ray(lens, GRATE, 0.34, 0.24, lightMat({ color: '#c9b6ff', opacity: 0.2 }));
  const lensHold = new THREE.Group(); lensHold.position.copy(lens); lensHold.lookAt(GRATE); scene.add(lensHold);
  put(lensHold, new THREE.SphereGeometry(0.56, 40, 24).scale(1, 1, 0.26), M.quartz, null, { cast: false });
  put(lensHold, turned(ring(0.54, 0.7, -0.11, 0.11, 0.03), { closed: true }), M.dark, null, { turn: X90 });
  post(lens.x, lens.z, -0.66);

  // Grating on a turntable.
  const table = new THREE.Group(); table.position.copy(GRATE); scene.add(table);
  put(table, turned(rod(0.95, BASE + 0.1, BASE + 0.4, 0.05)), M.brushed);
  put(table, rounded(0.5, 0.5, 1.2, 0.06), M.dark, [-0.24, BASE + 0.62, 0]);
  put(table, rounded(0.14, 1.5, 1.5, 0.03), M.dark, [-0.1, 0, 0]);
  const grooves = texture(256, 8, (g) => { for (let i = 0; i < 64; i++) { g.fillStyle = `hsl(${(i * 13) % 360} 45% ${i % 2 ? 78 : 52}%)`; g.fillRect(i * 4, 0, 4, 8); } });
  put(table, new THREE.PlaneGeometry(1.34, 1.34), new THREE.MeshPhysicalMaterial({ map: grooves, metalness: 1, roughness: 0.22, iridescence: 1, iridescenceIOR: 1.8 }), [-0.025, 0, 0], { turn: [0, Math.PI / 2, 0] });
  put(scene, turned(rod(1.15, BASE, BASE + 0.1, 0.02)), M.gun, [GRATE.x, 0, 0]);

  // The fan of wavelengths. Where each lands on the slit plate depends on the wavelength in the middle.
  const FAN = 60, SPREAD = 0.028; // units along the plate per nm
  const fanGeo = new THREE.BufferGeometry();
  const fanPos = new Float32Array((FAN + 1) * 6), fanCol = new Float32Array((FAN + 1) * 6), fanIdx = [];
  for (let i = 0; i < FAN; i++) fanIdx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
  fanGeo.setAttribute('position', new THREE.BufferAttribute(fanPos, 3)); fanGeo.setAttribute('color', new THREE.BufferAttribute(fanCol, 3)); fanGeo.setIndex(fanIdx);
  const fan = new THREE.Mesh(fanGeo, lightMat({ vertexColors: true, opacity: 0.6 })); fan.frustumCulled = false; fan.renderOrder = 8; scene.add(fan);
  const strip = put(scene, new THREE.PlaneGeometry(130 * SPREAD, 0.42), lightMat({ opacity: 0.85, map: texture(256, 32, (g, w, h) => {
    const k = g.createLinearGradient(0, 0, w, 0); for (const [l, c] of STOPS) k.addColorStop((l - 190) / 130, '#' + c.getHexString()); g.fillStyle = k; g.fillRect(0, 0, w, h);
    const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, '#000'); v.addColorStop(0.5, 'rgba(0,0,0,0)'); v.addColorStop(1, '#000'); g.fillStyle = v; g.fillRect(0, 0, w, h);
  }) }), [SLIT - 0.085, 0, 0], { turn: [0, -Math.PI / 2, 0], cast: false, receive: false });
  put(scene, plate(roundRect(7.4, 1.7, 0.12), 0.14, { holes: [roundRect(0.13, 0.8, 0.03).reverse()], bevel: 0.03 }), M.dark, [SLIT, 0, 0], { turn: [0, Math.PI / 2, 0] });
  for (const z of [-2.6, 2.6]) post(SLIT, z, -0.8);

  // Flow cell: steel body sawn open, quartz windows, liquid channel, tubing in at the bottom and out at the top.
  const cell = new THREE.Group(); cell.rotation.z = -Math.PI / 2; scene.add(cell);
  cell.add(cutaway(ring(0.62, 1.2, -L / 2, L / 2, 0.04), 1.12, 3.0, M.brushed, M.cut)); // open toward you and upward
  for (const s of [-1, 1]) {
    put(cell, turned(rod(0.66, s * (L / 2 + 0.13) - 0.1, s * (L / 2 + 0.13) + 0.1, 0.02)), M.quartz, null, { cast: false }).renderOrder = 9;
    put(cell, turned(ring(0.6, 1.32, s * (L / 2 + 0.16) - 0.16, s * (L / 2 + 0.16) + 0.16, 0.05), { closed: true }), M.gun);
    for (let i = 0; i < 6; i++) put(cell, hex(0.1, 0.12), M.steel, [Math.sin(i * 1.047 + 0.5) * 0.98, s * (L / 2 + 0.36), Math.cos(i * 1.047 + 0.5) * 0.98]);
  }
  put(cell, new THREE.CylinderGeometry(0.6, 0.6, L - 0.02, 48, 1, true), glass({ color: '#7cc3e8', body: 0.1, edge: 0.4 }), null, { cast: false }).renderOrder = 7;
  const TX = L / 2 - 0.45;
  const pipe = (pts) => put(scene, new THREE.TubeGeometry(route(pts, 0.6), 80, 0.12, 14), M.steel);
  pipe([[-TX, -0.7, -0.35], [-TX, -1.25, -0.35], [-TX, -1.25, 3.6], [-TX, -7, 3.6]]);
  pipe([[TX, 0.7, -0.35], [TX, 1.9, -0.35], [TX + 0.4, 1.9, -5.7], [TX + 0.4, -7, -5.7]]);
  put(scene, knurl(0.26, 0.36, 18), M.peek, [TX, 1.36, -0.35]);
  put(scene, turned(rod(0.17, 0.9, 1.2)), M.peek, [TX, 0, -0.35]);
  for (const x of [-1.1, 1.1]) put(scene, rounded(0.5, 0.5, 1.1, 0.06), M.dark, [x, BASE + 0.2, 0]);

  // The beam in the cell loses light all the way along, exactly as the absorbance says.
  const beamColor = new THREE.Color();
  const BRIGHT = 0.36; // each beam is seen through two skins, twice
  const cellBeam = lightMat({ opacity: BRIGHT });
  cellBeam.onBeforeCompile = (s) => {
    s.uniforms.uA = cellBeam.userData.uA;
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying float along;\nvoid main() {\nalong = uv.y;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uA; varying float along;\nvoid main() {').replace('#include <opaque_fragment>', 'diffuseColor.a *= pow(10., -uA * along);\n#include <opaque_fragment>');
  };
  cellBeam.userData.uA = { value: 0 };
  const V = (x, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const inMat = lightMat({ opacity: BRIGHT }), outMat = lightMat({ opacity: BRIGHT });
  const chosen = ray(V(GRATE.x), V(SLIT), 0.2, 0.09, inMat.clone());
  ray(V(SLIT), V(-L / 2 - 0.05), 0.09, 0.17, inMat);
  for (const r of [0.09, 0.17]) { ray(V(-L / 2), V(L / 2), r, r, cellBeam); ray(V(L / 2 + 0.05), V(4.62), r, r, outMat); }

  // Light sensor.
  put(scene, plate(roundRect(2, 2, 0.14), 0.9, { holes: [roundRect(0.9, 0.9, 0.44).reverse()], bevel: 0.05 }), M.dark, [5.2, 0, 0], { turn: [0, Math.PI / 2, 0] });
  put(scene, rounded(0.7, 1.9, 1.9, 0.1), M.dark, [5.9, 0, 0]);
  put(scene, new THREE.CylinderGeometry(0.44, 0.44, 0.06, 40), new THREE.MeshStandardMaterial({ color: '#23303c', metalness: 0.6, roughness: 0.25 }), [4.95, 0, 0], { turn: Z90 });
  post(5.6, 0, -0.95);
  const spot = glowAt(scene, [4.7, 0, 0], 1.7, '#ffffff', 0.9);
  put(scene, new THREE.TubeGeometry(route([[6.2, -0.5, 0], [6.9, -0.5, 0], [6.9, BASE + 0.06, -0.4], [6.9, BASE + 0.06, -4.6]], 0.4), 70, 0.07, 10), plastic('#1c2228'));

  // Molecules of the chosen compound.
  const NM = 170, rnd = seeded(17);
  const molMat = ball('#2a9d8f');
  let molMesh = null;
  function setShape(id) {
    if (molMesh) { scene.remove(molMesh); molMesh.geometry.dispose(); molMesh.dispose(); }
    molMesh = new THREE.InstancedMesh(moleculeShape(id, 0.085, 12), molMat, NM);
    molMesh.frustumCulled = false; molMesh.castShadow = true; scene.add(molMesh);
  }
  setShape(compoundId);
  const mols = Array.from({ length: NM }, () => { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 0.5; return { x: (rnd() - 0.5) * L, y: Math.cos(a) * r, z: Math.sin(a) * r, s: rnd() * 6 }; });

  function aimGrating() {
    colorOf(lambda, beamColor);
    for (const m of [inMat, outMat, cellBeam, chosen.material]) m.color.copy(beamColor);
    spot.material.color.copy(beamColor).lerp(new THREE.Color('#ffffff'), 0.25);
    table.rotation.y = 0.65 + (255 - lambda) * 0.0035; // turned halfway between the lamp and the slit, more or less
    const c = new THREE.Color();
    for (let i = 0; i <= FAN; i++) {
      const l = 190 + (i / FAN) * 130;
      colorOf(l, c);
      fanPos.set([GRATE.x + 0.05, 0, 0, SLIT - 0.08, 0, (l - lambda) * SPREAD], i * 6);
      fanCol.set([c.r * 0.5, c.g * 0.5, c.b * 0.5, c.r, c.g, c.b], i * 6);
    }
    fanGeo.attributes.position.needsUpdate = fanGeo.attributes.color.needsUpdate = true;
    strip.position.z = (255 - lambda) * SPREAD;
  }

  const CYCLE = 8.0; // seconds per peak sweep
  function getCompound() { return COMPOUNDS.find((c) => c.id === compoundId); }

  function absorbanceAt(t) {
    const c = getCompound();
    const e = absorptivity(c, lambda);
    const z = (t - CYCLE * 0.45) / 0.85;
    const peakShape = Math.exp(-0.5 * z * z);
    return e * conc * 0.95 * peakShape; // peak AU ~ 0.1 .. 2.0
  }

  const LIMIT = 2.5; // AU; about where real detectors saturate into a flat top
  function measuredAt(t) { return Math.min(LIMIT, absorbanceAt(t)); }

  function updateText() {
    const c = getCompound();
    const e = absorptivity(c, lambda);
    const peakA = e * conc * 0.95;
    const clipped = peakA > LIMIT;
    const shownA = Math.min(LIMIT, peakA);
    const minT = Math.pow(10, -peakA) * 100;
    el.querySelector('#fcLambdaV').textContent = `${lambda} nm`;
    el.querySelector('#fcConcV').textContent = `${conc.toFixed(1)}×`;
    syncAllRanges(el);

    molMat.color.set(c.color);
    aimGrating();

    el.querySelector('#fcStats').innerHTML = `
      <div class="stat"><div class="k">ε at ${lambda} nm vs main band</div><div class="v">${(e / c.eps * 100).toFixed(0)}%</div></div>
      <div class="stat ${clipped ? 'bad' : ''}"><div class="k">Peak absorbance${clipped ? ` (ideal ${peakA.toFixed(1)} AU)` : ''}</div><div class="v">${shownA.toFixed(2)} AU${clipped ? ' clip' : ''}</div></div>
      <div class="stat ${minT < 15 ? 'bad' : 'ok'}"><div class="k">Min light transmitted</div><div class="v">${minT.toFixed(1)}% T</div></div>`;

    const diff = Math.abs(lambda - c.lambdaMax);
    const pct = `${(e / c.eps * 100).toFixed(0)}%`;
    const through = `${minT.toFixed(1)}%`;
    el.querySelector('#fcWhy').innerHTML = `<b>Why:</b> ${c.name} has its main absorption band at <b>${c.lambdaMax} nm</b>. ` +
      (e / c.eps > 1.05 ? `At <b>${lambda} nm</b> it absorbs even more (${pct} of that band), because far-UV light is absorbed by almost any molecule with a ring or double bond. More signal sounds good, but solvents and impurities absorb here too, so the baseline drifts and you can no longer tell compounds apart. That is why methods usually use the main band.` :
        diff <= 10 ? `At <b>${lambda} nm</b> you are right on it (${pct}), so only ${through} of the light gets through at the peak’s top.` :
          `At <b>${lambda} nm</b> you are ${diff} nm away, so it absorbs only ${pct} as strongly and ${through} of the light still gets through at the peak’s top.`) +
      (clipped ? ` <b>Detector saturated:</b> Beer–Lambert predicts ${peakA.toFixed(1)} AU (dotted curve), but real UV detectors flatten out around ${LIMIT.toFixed(1)} AU because almost no light is left to measure — producing a classic flat-topped peak. Dilute the sample or pick a weaker wavelength.` : '');
  }

  function drawPlot() {
    const { ctx, w, h } = setupCanvas(plotCanvas);
    const left = 48, right = w - 48, top = 14, bottom = h - 28;
    const pw = right - left, ph = bottom - top;
    const c = getCompound();
    const rawPeakA = absorptivity(c, lambda) * conc * 0.95;
    const clipped = rawPeakA > LIMIT;
    const peakA = Math.max(0.5, (clipped ? Math.max(LIMIT * 1.25, Math.min(rawPeakA, LIMIT * 1.6)) : rawPeakA) * 1.15);
    const X = (t) => left + (t / CYCLE) * pw;
    const YA = (a) => bottom - (Math.min(peakA, a) / peakA) * ph;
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

    // Detector saturation ceiling + ideal unclipped Beer–Lambert curve when saturated.
    if (clipped) {
      const yLim = YA(LIMIT);
      ctx.strokeStyle = '#dc2626'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(left, yLim); ctx.lineTo(right, yLim); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#b91c1c'; ctx.textAlign = 'left'; ctx.font = '600 10.5px system-ui';
      ctx.fillText(`Detector ceiling (~${LIMIT.toFixed(1)} AU)`, left + 6, yLim - 5);

      ctx.strokeStyle = c.color; ctx.globalAlpha = 0.35; ctx.setLineDash([2, 3]); ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const t = (i / 180) * CYCLE;
        const a = absorbanceAt(t);
        i ? ctx.lineTo(X(t), YA(a)) : ctx.moveTo(X(t), YA(a));
      }
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }

    // %T dashed curve
    ctx.strokeStyle = '#0ea5e9'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const t = (i / 180) * CYCLE;
      const pct = Math.pow(10, -absorbanceAt(t)) * 100;
      i ? ctx.lineTo(X(t), YT(pct)) : ctx.moveTo(X(t), YT(pct));
    }
    ctx.stroke(); ctx.setLineDash([]);

    // Measured detector absorbance solid curve (clips flat at LIMIT)
    ctx.strokeStyle = c.color; ctx.lineWidth = 2.2; ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const t = (i / 180) * CYCLE;
      const a = measuredAt(t);
      i ? ctx.lineTo(X(t), YA(a)) : ctx.moveTo(X(t), YA(a));
    }
    ctx.stroke();

    // Live cursor
    const curA = measuredAt(simTime);
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(X(simTime), top); ctx.lineTo(X(simTime), bottom); ctx.stroke();
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(X(simTime), YA(curA), 5, 0, Math.PI * 2); ctx.fill();
  }

  const dummy = new THREE.Object3D();
  lab.onFrame((dt) => {
    if (!paused) simTime = (simTime + dt) % CYCLE;
    const A = absorbanceAt(simTime);
    const T = Math.pow(10, -A); // share of the light that gets through
    cellBeam.userData.uA.value = A;
    outMat.opacity = BRIGHT * T;
    spot.material.opacity = 0.05 + 0.85 * T;

    // How many molecules are in view follows the concentration in the cell right now.
    const z = (simTime - CYCLE * 0.45) / 0.85;
    const active = Math.round(NM * Math.min(1, Math.exp(-0.5 * z * z) * conc / 2.5));
    mols.forEach((m, i) => {
      if (!paused) { m.x += dt * 1.5 * (1.25 - (m.y * m.y + m.z * m.z) * 1.6); m.s += dt * 1.4; }
      if (m.x > L / 2 - 0.1) m.x -= L - 0.2;
      dummy.position.set(m.x, m.y, m.z); dummy.rotation.set(m.s, m.s * 0.7, 0);
      dummy.scale.setScalar(i < active ? 1 : 0);
      dummy.updateMatrix(); molMesh.setMatrixAt(i, dummy.matrix);
    });
    molMesh.instanceMatrix.needsUpdate = true;
    const shownA = Math.min(LIMIT, A);
    el.querySelector('#fcOv').textContent = `A = ${shownA.toFixed(2)} AU${A > LIMIT ? ' (detector saturated)' : ''} · ${(T * 100).toFixed(0)}% of the light gets through · not to scale`;
    drawPlot();
  });

  const NAMES = {
    whole: [
      { text: 'UV lamp', at: LAMP.clone().add(V(0, 0.9, 0)), side: 'right' },
      { text: 'Grating: turns to pick a wavelength', at: GRATE.clone().add(V(0, 0.6, 0.1)), side: 'left' },
      { text: 'Slit: lets one wavelength through', at: V(SLIT, 0.3, 0.05), side: 'left' },
      { text: 'Flow cell, cut open', at: V(0.4, 0.5, 0.6), side: 'right' },
      { text: 'From the column', at: V(-TX, -1.25, 3), side: 'left' },
      { text: 'To waste', at: V(TX + 0.1, 1.9, -1.4), side: 'right' },
      { text: 'Light sensor', at: V(5.2, 0.6, 0.9), side: 'right' },
    ],
    grating: [
      { text: 'Grating: a mirror with fine grooves', at: () => table.localToWorld(V(0, 0.35, 0.25)), side: 'left' },
      { text: 'All wavelengths, mixed', at: GRATE.clone().lerp(lens, 0.5), side: 'right' },
      { text: 'Fanned out by the grooves', at: () => V((GRATE.x + SLIT) / 2 + 0.5, 0, (255 - lambda) * SPREAD * 0.7), side: 'left' },
      { text: 'Slit: only one color fits through', at: V(SLIT - 0.08, 0.3, 0), side: 'right' },
    ],
    cell: [
      { text: 'Quartz window', at: V(-L / 2 - 0.1, 0.35, 0.45), side: 'left' },
      { text: 'Full beam in', at: V(-L / 2 - 0.65, 0, 0), side: 'left' },
      { text: 'What is left', at: V(L / 2 + 0.75, 0, 0), side: 'right' },
      { text: '10 mm of liquid for the light to cross', at: V(0.9, -0.35, 0.3), side: 'right' },
    ],
  };
  el.querySelector('#camBar').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'names') { lab.labels.show(!lab.labels.shown); b.classList.toggle('on', lab.labels.shown); return; }
    for (const x of el.querySelectorAll('#camBar [data-cam]')) x.classList.toggle('on', x === b);
    lab.setView(b.dataset.cam); lab.labels.set(NAMES[b.dataset.cam]);
  });

  el.querySelector('#fcComp').addEventListener('change', (e) => {
    compoundId = e.target.value;
    const c = getCompound();
    lambda = c.lambdaMax;
    setShape(c.id);
    el.querySelector('#fcLambda').value = lambda;
    updateText();
  });
  el.querySelector('#fcLambda').addEventListener('input', (e) => { lambda = Number(e.target.value); updateText(); });
  el.querySelector('#fcConc').addEventListener('input', (e) => { conc = Number(e.target.value); updateText(); });
  el.querySelector('#fcRestart').addEventListener('click', () => { simTime = 0; });
  el.querySelector('#fcPause').addEventListener('click', (e) => { paused = !paused; e.target.textContent = paused ? 'Play' : 'Pause'; });
  window.addEventListener('resize', drawPlot);

  updateText(); lab.start(); lab.labels.set(NAMES.whole);
  el.querySelector('#names').classList.toggle('on', lab.labels.shown);
  return () => { window.removeEventListener('resize', drawPlot); lab.dispose(); };
}
