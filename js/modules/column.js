import * as THREE from 'three';
import { DEFAULTS, simulate, vanDeemterCurve, pressureStatus } from '../chem.js';
import { setupCanvas, haloText } from '../plot.js';
import { syncRangeFill } from '../ui.js';
import { createStage, ball, coated, put, merge, packSpheres, isosurface, sponge, moleculeShape, seeded } from '../lab3d.js';
import { mountQuiz } from '../quiz-ui.js';

const SIZES = [1.8, 2.7, 3.5, 5, 10];
const SIZE_COLORS = { 1.8: '#7c3aed', 2.7: '#2563eb', 3.5: '#0891b2', 5: '#16a34a', 10: '#d97706' };

export function mount(el) {
  let p = { ...DEFAULTS, mode: 'isocratic', pctB: 50, dp: 5, flow: 1.0 };
  let hoverFlow = null;

  el.innerHTML = `
    <h1>Inside the column</h1>
    <p class="question">Why do smaller particles give sharper peaks but higher pressure?</p>
    <p class="lead">Your column is packed with millions of porous silica beads coated in C18 "hairs" (oily chains, 18 carbons long). Most sticky surface lives deep inside the pores. Zoom in three steps with the buttons under the picture: the packed bed, one bead cut open, and the inside of a single pore. Then change the bead size and flow and watch the gaps, the solvent and the molecules respond.</p>
    <div class="grid two">
      <div>
        <div class="stage" id="stage">
          <div class="overlay" id="ov"></div>
          <div class="stage-bar" id="camBar">
            <div class="btn-group"><button class="stage-btn" id="names">Names</button><button class="stage-btn" id="pause"></button></div>
            <div class="btn-group">
              <button class="stage-btn on" data-cam="bed">Packed bed</button>
              <button class="stage-btn" data-cam="bead">One bead, cut open</button>
              <button class="stage-btn" data-cam="pore">Inside a pore</button>
            </div>
          </div>
        </div>
        <div class="legend" style="margin-top:10px">
          <span class="legend-item"><span class="swatch" style="background:#1f8fe0"></span>Moving with the solvent</span>
          <span class="legend-item"><span class="swatch" style="background:#f59e0b"></span>Lagging inside a pore</span>
          <span class="legend-item"><span class="swatch" style="background:#35a596"></span>C18 chains</span>
        </div>
      </div>
      <div class="panel controls">
        <label style="margin-top:0">Particle size</label>
        <div class="seg" id="dpSeg">${SIZES.map((s) => `<button data-v="${s}" class="${s === p.dp ? 'on' : ''}">${s} µm</button>`).join('')}</div>
        <label>Flow rate <span class="val" id="flowv"></span></label>
        <input type="range" id="flow" min="0.05" max="3" step="0.05" value="${p.flow}">
        <canvas class="plot" id="vd" role="img" aria-label="Van Deemter curves: peak spreading against flow for five bead sizes" style="height:310px;margin-top:12px"></canvas>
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

  // Three scales of the same thing. Only the one on screen is drawn, and each is built the first time it is opened.
  const lab = createStage(stage, {
    label: 'Three close-ups: beads packed in the column, one porous bead cut open, and the C18 chains inside a pore.',
    reach: 9, minDistance: 3, maxDistance: 40, sun: [-6, 10, 9],
    views: {
      bed: { target: [0, 0, 0], turn: -0.42, tilt: 0.36, w: 11.8, h: 8.4 },
      bead: { target: [0, 0, 0], turn: 0.62, tilt: 0.42, w: 8.4, h: 5.7 },
      pore: { target: [0, -0.5, -0.4], turn: 0.3, tilt: 0.42, w: 14.4, h: 9.6 },
    },
  });
  const o = new THREE.Object3D(), vec = new THREE.Vector3(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const colIn = new THREE.Color('#f59e0b'), colOut = new THREE.Color('#1f8fe0');
  const SPEED = 3.2; // flow on screen at 1 mL/min, in units per second
  const scenes = {};
  let shown = 'bed';

  function instanced(geometry, material, n, parent, shadow = true) {
    const m = new THREE.InstancedMesh(geometry, material, n);
    m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = shadow;
    parent.add(m); return m;
  }

  // 1. Packed bed: a block 30 µm wide sawn out of the column, beads drawn to scale.
  const UM = 1 / 3; // 1 unit = 3 µm
  scenes.bed = () => {
    const root = new THREE.Group();
    const H = [5, 3, 2]; // half sizes: 30 × 18 × 12 µm
    const NT = 46, TAIL = 26;
    const trail = instanced(new THREE.SphereGeometry(0.075, 10, 8), ball('#1f8fe0'), NT * TAIL, root);
    const rnd = seeded(5);
    let beads = null, P = null, R = 1, grid = null, dp = 0;
    const cell = (v) => Math.floor(v / (2 * R)), key = (x, y, z) => x * 10007 + y * 101 + z;
    function pack() {
      if (beads) { root.remove(beads); beads.geometry.dispose(); beads.material.dispose(); beads.dispose(); }
      dp = p.dp; R = dp * UM / 2;
      const c = H.map((h) => Math.max(0.01, h - R * 0.55));
      const n = Math.round(0.5 * 8 * (c[0] + R) * (c[1] + R) * (c[2] + R) / (4 / 3 * Math.PI * R ** 3)); // half the space is bead
      P = packSpheres(n, R, [c.map((v) => -v), c], seeded(dp === 10 ? 32 : 23), { rounds: n > 700 ? 60 : n > 20 ? 160 : 400 });
      const q = R > 0.6 ? 48 : R > 0.4 ? 32 : 20;
      beads = instanced(new THREE.SphereGeometry(R * 0.985, q, Math.round(q * 0.7)), coated(), n, root);
      grid = new Map();
      const tone = new THREE.Color();
      for (let i = 0; i < n; i++) {
        o.position.fromArray(P, i * 3); o.scale.setScalar(1); o.updateMatrix();
        beads.setMatrixAt(i, o.matrix); beads.setColorAt(i, tone.setScalar(0.88 + rnd() * 0.12));
        const k = key(cell(P[i * 3]), cell(P[i * 3 + 1]), cell(P[i * 3 + 2]));
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(i);
      }
      threads.forEach(start);
    }
    // Slide a tracer off any bead it touches, so it has to thread the gaps.
    const push = V(), RT = 0.09;
    function clear(q) {
      for (let pass = 0; pass < 3; pass++) {
        const x = cell(q.x), y = cell(q.y), z = cell(q.z);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) for (const b of grid.get(key(x + i, y + j, z + k)) || []) {
          push.set(q.x - P[b * 3], q.y - P[b * 3 + 1], q.z - P[b * 3 + 2]);
          const d = push.length(), min = R + RT * Math.min(1, R / 0.6);
          if (d < min) { push.x *= 0.35; push.setLength(min - d + 0.002); q.add(push); }
        }
      }
    }
    const threads = Array.from({ length: NT }, () => ({ q: V(), tail: [] }));
    function start(t, first) {
      t.q.set(-H[0] - 0.7 - rnd() * (first === true ? 0.4 : 9), (rnd() - 0.5) * 2 * (H[1] - 0.2), H[2] - 0.1 - rnd() * 1.1);
      t.y = t.q.y; t.z = t.q.z; t.tail = [];
    }
    pack();
    return {
      root, pack,
      frame(dt) {
        if (dp !== p.dp) pack();
        const n = Math.max(1, Math.ceil(p.flow * 2)), h = dt * SPEED * p.flow / n;
        for (const t of threads) {
          for (let s = 0; s < n; s++) {
            t.q.x += h * (1.1 + Math.abs(t.q.y - t.y) * 0.4);
            t.q.y += (t.y - t.q.y) * Math.min(1, h * 0.5); t.q.z += (t.z - t.q.z) * Math.min(1, h * 0.5);
            clear(t.q);
            if (t.q.z > H[2] + R * 0.7) t.q.z = H[2] + R * 0.7;
            const l = t.tail[0];
            if (!l || l.distanceToSquared(t.q) > 0.0036) { t.tail.unshift(t.q.clone()); if (t.tail.length > TAIL) t.tail.pop(); }
          }
          if (t.q.x > H[0] + 1) start(t, true);
        }
        o.rotation.set(0, 0, 0);
        threads.forEach((t, i) => {
          for (let j = 0; j < TAIL; j++) {
            const q = t.tail[j];
            if (q) o.position.copy(q);
            o.scale.setScalar(q ? 1 - j / TAIL * 0.6 : 0); o.updateMatrix();
            trail.setMatrixAt(i * TAIL + j, o.matrix);
          }
        });
        trail.instanceMatrix.needsUpdate = true;
      },
      names: () => [
        { text: 'Bead: porous silica', at: V(P[0], P[1], P[2]).set(...frontBead()), side: 'left' },
        { text: 'Solvent squeezing through a gap', at: () => (threads.find((t) => t.q.x > -1 && t.q.x < 4) || threads[0]).q, side: 'right' },
      ],
    };
    function frontBead() {
      let best = 0, s = -1e9;
      for (let i = 0; i < P.length / 3; i++) { const v = P[i * 3 + 2] * 2 - Math.abs(P[i * 3] + 2.4) - Math.abs(P[i * 3 + 1] - 0.6); if (v > s) { s = v; best = i; } }
      return [P[best * 3], P[best * 3 + 1], P[best * 3 + 2] + R];
    }
  };

  // 2. One bead with a wedge sawn out: a sponge all the way in.
  scenes.bead = () => {
    const root = new THREE.Group(), R = 2.3, rnd = seeded(3), hole = sponge(0.155, rnd, 18, 0.05);
    const wedge = (x, y, z) => Math.min(x, y, z); // positive inside the missing corner
    const near = (x, y, z) => Math.max(Math.hypot(x, y, z) - R, wedge(x, y, z)); // negative inside what is left
    const field = (x, y, z) => { const s = near(x, y, z); return s > 0.12 || s < -0.62 ? s : Math.max(s, hole(x, y, z)); };
    const cutWhite = new THREE.Color('#f6f3ea'), coat = new THREE.Color('#3fb3a2');
    const g = isosurface(field, [-R - 0.1, -R - 0.1, -R - 0.1], [R + 0.1, R + 0.1, R + 0.1], 0.038, (x, y, z, c) => {
      const s = near(x, y, z);
      c.copy(s > hole(x, y, z) + 0.004 && wedge(x, y, z) > -0.05 && Math.hypot(x, y, z) < R - 0.05 ? cutWhite : coat);
    });
    put(root, g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }));
    const NM = 90, shape = moleculeShape('caff', 0.062, 10);
    const mesh = instanced(shape, ball('#ffffff', { roughness: 0.35 }), NM, root);
    const open = (q) => { const s = near(q.x, q.y, q.z); return s > 0.05 || hole(q.x, q.y, q.z) > 0.03; };
    const mols = Array.from({ length: NM }, (_, i) => ({ q: V(), v: rnd() * 6, i }));
    const enter = (m, spread) => { do m.q.set(-3.6 + (spread ? rnd() * 6.6 : 0), (rnd() - 0.35) * 4.6, (rnd() - 0.35) * 4.6); while (near(m.q.x, m.q.y, m.q.z) < 0.1); };
    mols.forEach((m) => enter(m, true));
    const step = V();
    // Start some inside, on the open faces, so there is something to watch at once.
    for (const m of mols.slice(0, 34)) for (let k = 0; k < 400; k++) {
      const f = Math.floor(rnd() * 3), a = [rnd() * R, rnd() * R]; a.splice(f, 0, -0.05 - rnd() * 0.12); m.q.set(...a);
      if (m.q.length() < R - 0.1 && open(m.q)) break;
    }
    return {
      root,
      frame(dt) {
        // Everything is drawn relative to the bead: against a bigger bead, both the flow and the wandering look slower,
        // but wandering loses out twice, because its time grows with the square of the size.
        const flow = SPEED * 0.55 * p.flow * Math.min(2, 5 / p.dp), wander = 0.30 * Math.min(2.2, 5 / p.dp);
        for (const m of mols) {
          const inside = near(m.q.x, m.q.y, m.q.z) < 0.03;
          const n = 3, h = dt / n;
          for (let s = 0; s < n; s++) {
            step.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(Math.sqrt(h) * wander * 3.4);
            if (!inside) {
              step.x += flow * h * Math.min(1, near(m.q.x, m.q.y, m.q.z) * 2.2 + 0.05);
              // Stream around the bead rather than into it, except where the corner is missing.
              const d = m.q.length(); if (d < R + 0.7 && wedge(m.q.x, m.q.y, m.q.z) < 0) step.addScaledVector(m.q, flow * h * 0.5 / d * Math.max(0, -m.q.x / d));
            }
            m.q.add(step);
            if (!open(m.q)) m.q.sub(step);
          }
          if (inside && near(m.q.x, m.q.y, m.q.z) < -0.3) m.q.sub(step); // stay where you can see it
          if (m.q.x > 3.7 || Math.abs(m.q.y) > 3 || Math.abs(m.q.z) > 3.2) enter(m);
          m.v += dt * (inside ? 0.8 : 2);
          o.position.copy(m.q); o.rotation.set(m.v, m.v * 0.7, 0); o.scale.setScalar(1); o.updateMatrix();
          mesh.setMatrixAt(m.i, o.matrix); mesh.setColorAt(m.i, inside ? colIn : colOut);
        }
        mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      },
      names: () => [
        { text: 'Pores run all the way in', at: V(0, 0.75, 0.85), side: 'left' },
        { text: 'Bare silica where it was cut', at: V(1.5, 0, 1.3), side: 'right' },
        { text: 'C18-coated outside', at: V(-0.9, 1.4, 1.62), side: 'left' },
      ],
    };
  };

  // 3. Inside a pore about 10 nm wide, with chains and molecules to scale: 1 unit = 1 nm.
  scenes.pore = () => {
    const root = new THREE.Group(), rnd = seeded(9), rough = sponge(0.75, rnd, 14, 0);
    const X = 6.6, RP = 4.6;
    const mid = (x) => [Math.sin(x * 0.35) * 0.35 + 1.1, Math.cos(x * 0.3) * 0.3 - 0.2];
    const wall = (x, y, z) => { const [cy, cz] = mid(x); return RP + rough(x, y, z) * 0.35 - Math.hypot(y - cy, z - cz); };
    const field = (x, y, z) => Math.max(Math.abs(x) - X, Math.abs(y + 1.3) - 3.5 + (z - 0.2) * 0.25, Math.abs(z + 1.2) - 4.3, y - 1.7 + z * 0.55, wall(x, y, z));
    const stone = new THREE.Color('#ece7da'), inner = new THREE.Color('#d9d3c4');
    const g = isosurface(field, [-X - 0.4, -6, -6.2], [X + 0.4, 5.4, 3.8], 0.17, (x, y, z, c) => c.copy(wall(x, y, z) > -0.06 ? inner : stone));
    put(root, g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));

    // C18: a zigzag of 18 carbons, about 2.2 nm long. Four shapes, rooted on the pore wall.
    const sway = { value: 0 };
    const chainMat = ball('#4fc0b0', { roughness: 0.45, clearcoat: 0.3, vertexColors: true });
    chainMat.onBeforeCompile = (s) => {
      s.uniforms.uT = sway;
      s.vertexShader = s.vertexShader.replace('void main() {', 'uniform float uT;\nvoid main() {').replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = float(gl_InstanceID) * 2.399; transformed.xz += .055 * position.y * vec2(sin(uT * 1.3 + ph), cos(uT * 1.1 + ph * 1.7)) * position.y;`);
    };
    const kinds = Array.from({ length: 4 }, (_, q) => {
      const r = seeded(40 + q), parts = [], c = V(0, 0.05, 0), dir = V(0, 1, 0);
      for (let i = 0; i < 18; i++) {
        const g = new THREE.IcosahedronGeometry(0.14, 1).translate(c.x + (i % 2 ? 0.05 : -0.05), c.y, c.z);
        const s = 0.3 + 0.7 * (i / 17) ** 0.8; // darker toward the root, where less light reaches
        g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(s), 3));
        parts.push(g);
        dir.add(V((r() - 0.5) * 0.5, 0.05, (r() - 0.5) * 0.5)).normalize();
        c.addScaledVector(dir, 0.127);
      }
      return merge(parts);
    });
    const pos = g.attributes.position, nor = g.attributes.normal, roots = [], used = new Set();
    const small = window.innerWidth < 700;
    for (let tries = 0; tries < 60000 && roots.length < (small ? 230 : 360); tries++) {
      const i = Math.floor(rnd() * pos.count); vec.fromBufferAttribute(pos, i);
      if (Math.abs(vec.x) > X - 0.15 || wall(vec.x, vec.y, vec.z) < -0.05) continue;
      const cellKey = `${Math.round(vec.x / 0.64)},${Math.round(vec.y / 0.64)},${Math.round(vec.z / 0.64)}`;
      if (used.has(cellKey)) continue; used.add(cellKey);
      roots.push({ q: vec.clone(), n: V(0, 0, 0).fromBufferAttribute(nor, i) });
    }
    const chains = kinds.map((k, q) => {
      const mine = roots.filter((_, i) => i % 4 === q);
      const m = instanced(k, chainMat, mine.length, root);
      const up = V(0, 1, 0), spin = new THREE.Quaternion();
      mine.forEach((r, i) => {
        const lean = r.n.clone().add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.55)).normalize();
        o.position.copy(r.q); o.quaternion.setFromUnitVectors(up, lean).multiply(spin.setFromAxisAngle(up, rnd() * 6.28)); o.scale.setScalar(0.85 + rnd() * 0.2); o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      return m;
    });
    o.quaternion.identity();

    // Solvent, faint, so the space reads as liquid.
    const NW = small ? 90 : 170;
    const water = instanced(merge([new THREE.SphereGeometry(0.12, 8, 6), new THREE.SphereGeometry(0.08, 8, 6).translate(0.1, 0.07, 0), new THREE.SphereGeometry(0.08, 8, 6).translate(-0.1, 0.07, 0)]),
      new THREE.MeshPhysicalMaterial({ color: '#7fc0e6', transparent: true, opacity: 0.4, roughness: 0.2, depthWrite: false }), NW, root, false);
    const NM = 18;
    const mesh = instanced(moleculeShape('caff', 0.3, 18), ball('#ffffff'), NM, root);
    const spot = (q) => { do { const x = (rnd() - 0.5) * 2 * X, [cy, cz] = mid(x), a = rnd() * 6.28, d = Math.sqrt(rnd()) * 3.9; q.set(x, cy + Math.cos(a) * d, cz + Math.sin(a) * d); } while (q.y > 2.9 || q.z > 2.6); return q; };
    const drops = Array.from({ length: NW }, () => ({ q: spot(V(0, 0, 0)), s: rnd() * 6 }));
    const mols = Array.from({ length: NM }, (_, i) => ({ q: spot(V(0, 0, 0)), s: rnd() * 6, held: 0, i }));
    const step = V();
    // Random walk that stays in the pore and near the cut, where it can be seen.
    const walk = (q, size) => {
      step.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(size); q.add(step);
      if (Math.abs(q.x) > X || q.y > 3.1 || q.z > 2.8 || wall(q.x, q.y, q.z) < 0.35) q.sub(step);
    };
    return {
      root,
      frame(dt) {
        sway.value += dt;
        const k = Math.sqrt(dt);
        drops.forEach((d, i) => { walk(d.q, k * 2.6); d.s += dt; o.position.copy(d.q); o.rotation.set(d.s, d.s * 1.3, 0); o.scale.setScalar(1); o.updateMatrix(); water.setMatrixAt(i, o.matrix); });
        for (const m of mols) {
          const depth = wall(m.q.x, m.q.y, m.q.z); // distance from the wall
          if (m.held > 0) { m.held -= dt; walk(m.q, k * 0.35); if (m.held <= 0) { const [cy, cz] = mid(m.q.x); m.free = 0.9; m.to = V(m.q.x, cy, cz); } }
          else {
            walk(m.q, k * 2.1);
            if (m.free > 0) { m.free -= dt; m.q.lerp(m.to, Math.min(1, dt * 1.5)); } else if (depth < 2 && rnd() < dt * 5) m.held = 0.8 + rnd() * 3.2;
          }
          m.s += dt * (m.held > 0 ? 0.25 : 1.6);
          o.position.copy(m.q); o.rotation.set(m.s, m.s * 0.6, 0); o.scale.setScalar(1); o.updateMatrix();
          mesh.setMatrixAt(m.i, o.matrix); mesh.setColorAt(m.i, m.held > 0 ? colIn : colOut);
        }
        o.rotation.set(0, 0, 0);
        water.instanceMatrix.needsUpdate = mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      },
      names: () => [
        { text: 'Silica wall', at: V(-4.6, -4.1, 2.3), side: 'left' },
        { text: 'C18 chain: 18 carbons', at: roots.reduce((a, b) => (Math.hypot(a.q.x + 2.4, a.q.y + 2.4, a.q.z - 1) < Math.hypot(b.q.x + 2.4, b.q.y + 2.4, b.q.z - 1) ? a : b)).q.clone().add(V(0, 1, 0.1)), side: 'left' },
        { text: 'Held by the chains', at: () => (mols.find((m) => m.held > 0) || mols[0]).q, side: 'right' },
        { text: 'Free in the liquid', at: () => (mols.find((m) => m.held <= 0) || mols[1]).q, side: 'right' },
      ],
    };
  };

  const built = {};
  function open(name) {
    built[name] ||= scenes[name]();
    if (!built[name].root.parent) lab.scene.add(built[name].root);
    for (const [k, s] of Object.entries(built)) s.root.visible = k === name;
    const deeper = ['bed', 'bead', 'pore'].indexOf(name) >= ['bed', 'bead', 'pore'].indexOf(shown);
    shown = name;
    lab.jump(name, deeper ? 1.7 : 0.6); // arrive by zooming in, or by backing out
    lab.labels.set(built[name].names());
    updateOverlay();
  }
  let paused = lab.still;
  const pauseBtn = el.querySelector('#pause');
  const showPause = () => { pauseBtn.textContent = paused ? 'Play' : 'Pause'; };
  showPause();
  lab.onFrame((dt) => { if (!paused) built[shown]?.frame(dt); });

  // How far the picture is slowed down: 1 unit is 3 µm, and u is the solvent speed from the model.
  function updateOverlay() {
    const trip = (p.dp / 5) ** 2;
    const slow = simulate(p).u * 1e6 * UM / (SPEED * p.flow);
    el.querySelector('#ov').textContent = {
      bed: `${p.dp} µm beads to scale · block is 30 µm wide · slowed ${Math.round(slow / 10) * 10}×`,
      bead: p.dp === 5 ? 'A 5 µm bead · pores drawn far bigger than life' : `A ${p.dp} µm bead · getting in and out takes ${trip < 1 ? trip.toFixed(2) : +trip.toFixed(1)}× as long as in a 5 µm bead`,
      pore: 'About 10 nm wide in every bead · the liquid in here stands still',
    }[shown];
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
        const at = { A: [Math.round(c.pts.length * 0.35), 14, 'center'], B: [3, -4, 'left'], C: [Math.round(c.pts.length * 0.98), -6, 'right'] }[key];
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
    curves.forEach((c, i) => {
      const exit = c.pts.findIndex((q) => q.flow > 0.5 && q.H * 1e6 > yMax * 0.9);
      const q = c.pts[exit > 0 ? exit : Math.round(c.pts.length * (0.44 + i * 0.065))];
      ctx.fillStyle = SIZE_COLORS[c.s];
      haloText(ctx, `${c.s} µm`, X(q.flow), Y(q.H) + 4);
    });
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
      ` Smaller particles shrink the path differences (A) and the pore lag (C·u); plain diffusion (B/u) stays the same. <b>Why the pressure climbs:</b> smaller beads leave narrower gaps between them, and pushing liquid through narrow gaps takes far more force. Half the bead size needs 4 times the pressure (1/d²)${P > 1500 ? '. This setting is beyond any pump you can buy today' : P > 400 ? ', and this setting is more than a standard 400 bar HPLC pump can deliver' : ''}.`;
  }

  el.querySelector('#camBar').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'names') { lab.labels.show(!lab.labels.shown); b.classList.toggle('on', lab.labels.shown); return; }
    if (b === pauseBtn) { paused = !paused; showPause(); return; }
    for (const x of el.querySelectorAll('#camBar [data-cam]')) x.classList.toggle('on', x === b);
    open(b.dataset.cam);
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
    if (shown === 'bed') { built.bed.pack(); lab.labels.set(built.bed.names()); }
  });
  flowEl.addEventListener('input', () => { p = { ...p, flow: Number(flowEl.value) }; updateOverlay(); drawVD(); renderStats(); });
  window.addEventListener('resize', drawVD);

  lab.start(); open('bed'); lab.setView('bed', true);
  el.querySelector('#names').classList.toggle('on', lab.labels.shown);
  drawVD(); renderStats(); mountQuiz(el, 'column');
  return () => {
    window.removeEventListener('resize', drawVD);
    for (const s of Object.values(built)) lab.scene.add(s.root);
    lab.dispose();
  };
}
