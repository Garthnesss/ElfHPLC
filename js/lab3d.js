// The shared 3D studio: lighting, camera views, labels, and builders for realistic lab hardware.
// Every 3D page uses this, so they share one look. Nothing here knows any chemistry.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';

const TAU = Math.PI * 2;

// ---------------------------------------------------------------- lighting

// Soft boxes in a dim room. The dark gaps between them are what give metal and glass their edges.
function studioEnvironment(renderer) {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; void main(){ vec3 n = normalize(d);
      vec3 c = mix(vec3(.16,.18,.21), vec3(.62,.67,.72), smoothstep(-.5, .9, n.y));
      c = mix(c, vec3(.95,.98,1.), smoothstep(.2, 1., -n.z) * .55);
      gl_FragColor = vec4(c, 1.); }`,
  })));
  const box = (w, h, power, tint, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true,
      uniforms: { c: { value: new THREE.Color(tint).multiplyScalar(power) } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 u; uniform vec3 c; void main(){
        vec2 e = smoothstep(vec2(0.), vec2(.22), u) * smoothstep(vec2(0.), vec2(.22), 1. - u); gl_FragColor = vec4(c * e.x * e.y, e.x * e.y); }`,
    }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); scene.add(m);
  };
  box(22, 13, 3.4, '#ffffff', 0, 22, 5);
  box(6, 22, 5.5, '#fff6ea', -20, 6, 10);
  box(3, 20, 4.5, '#e8f3ff', 21, 5, 6);
  box(26, 3, 2.2, '#ffffff', 0, 6, 24);
  const gen = new THREE.PMREMGenerator(renderer);
  const target = gen.fromScene(scene, 0.015);
  gen.dispose();
  scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return target;
}

const BACKDROPS = {
  lab: ['#f3f7f8', '#aebcc4', '#8f9fa9'],
  dark: ['#33445a', '#141d2b', '#0b111c'],
  water: ['#e6f3f5', '#a9cdd8', '#86b2c2'],
};

// Full-screen gradient, brighter behind the subject.
function backdrop(name) {
  const [a, b, c] = BACKDROPS[name].map((x) => new THREE.Color(x).convertLinearToSRGB());
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { a: { value: a }, b: { value: b }, c: { value: c } },
    vertexShader: 'varying vec2 u; void main(){ u = position.xy; gl_Position = vec4(position.xy, 1., 1.); }',
    // Written for the screen, so convert to linear only when drawing into the image that glass looks through.
    fragmentShader: `varying vec2 u; uniform vec3 a, b, c; void main(){
      vec3 k = mix(a, b, smoothstep(.05, 1.35, length(u * vec2(.85, 1.) - vec2(0., .12))));
      k = mix(k, c, smoothstep(-.35, -1.25, u.y) * .75);
      k += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
      gl_FragColor = vec4(pow(k, vec3(2.2)), 1.);
      #include <colorspace_fragment>
    }`,
  }));
  m.frustumCulled = false; m.renderOrder = -1000;
  return m;
}

// ---------------------------------------------------------------- stage

/**
 * One 3D picture inside `host`.
 * views: { name: { target: [x,y,z], turn, tilt, w, h } }  turn/tilt in radians; w and h are the size that must fit.
 */
export function createStage(host, { views, view, back = 'lab', fov = 28, reach = 14, sun = [-6, 13, 9], minDistance = 3, maxDistance = 60, maxTilt = 1.62, label } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', label || '3D model. The text on this page explains what it shows.');
  host.prepend(renderer.domElement);
  host.classList.add('studio');
  host.classList.toggle('studio-dark', back === 'dark');

  const scene = new THREE.Scene();
  const env = studioEnvironment(renderer);
  scene.environment = env.texture;
  scene.environmentIntensity = back === 'dark' ? 0.55 : 0.85;
  scene.add(backdrop(back));

  const key = new THREE.DirectionalLight('#fff4e6', back === 'dark' ? 1.5 : 2.1);
  key.position.set(...sun);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 60 });
  key.shadow.radius = 4; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.05;
  scene.add(key, key.target);

  const camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 300);
  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minDistance, maxDistance, maxPolarAngle: maxTilt, enablePan: false });
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let current = view || Object.keys(views)[0];
  let glide = null, touched = false, foot = 0;
  controls.addEventListener('start', () => { glide = null; touched = true; });

  function place(v) {
    const half = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const usable = 1 - Math.min(0.3, foot / Math.max(1, host.clientHeight));
    const d = Math.max(v.h / 2 / half / usable, v.w / 2 / half / camera.aspect);
    return { t: new THREE.Vector3(...(typeof v.target === 'function' ? v.target() : v.target)), s: new THREE.Spherical(d, Math.PI / 2 - v.tilt, v.turn) };
  }
  function apply(t, s) {
    controls.target.copy(t);
    camera.position.setFromSpherical(s).add(t);
    camera.lookAt(t);
  }
  function setView(name, instant = false) {
    current = name; touched = false;
    const to = place(views[name]);
    controls.maxDistance = Math.max(maxDistance, to.s.radius * 1.3);
    if (instant || still) { glide = null; apply(to.t, to.s); return; }
    glide = { p: 0, to, from: { t: controls.target.clone(), s: new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)) } };
    // Turn the short way round.
    const d = glide.to.s.theta - glide.from.s.theta;
    if (Math.abs(d) > Math.PI) glide.from.s.theta += Math.sign(d) * TAU;
  }

  function resize() {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    const bar = host.querySelector('.stage-bar');
    foot = bar ? bar.offsetHeight + 12 : 0;
    camera.setViewOffset(w, h, 0, foot / 2, w, h); // keep the subject clear of the buttons
    if (!touched) setView(current, true);
    labels.layout();
  }

  const labels = makeLabels(host, camera);
  const frames = [];
  let raf = 0, last = performance.now(), onScreen = true;
  const seen = new IntersectionObserver((e) => { onScreen = e[0].isIntersecting; });
  seen.observe(host);
  const sized = new ResizeObserver(() => resize());

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    for (const f of frames) f(dt, now / 1000);
    if (!onScreen) return; // keep the simulation going, skip the drawing
    if (glide) {
      glide.p = Math.min(1, glide.p + dt / 1.1);
      const e = glide.p < 0.5 ? 4 * glide.p ** 3 : 1 - (-2 * glide.p + 2) ** 3 / 2;
      const { from: a, to: b } = glide;
      apply(a.t.clone().lerp(b.t, e), new THREE.Spherical(
        THREE.MathUtils.lerp(a.s.radius, b.s.radius, e), THREE.MathUtils.lerp(a.s.phi, b.s.phi, e), THREE.MathUtils.lerp(a.s.theta, b.s.theta, e)));
      if (glide.p >= 1) glide = null;
    } else controls.update();
    renderer.render(scene, camera);
    labels.layout();
  }

  // Cut to a view, then settle in from closer or farther away.
  function jump(name, from) {
    setView(name, true);
    if (still) return;
    camera.position.sub(controls.target).multiplyScalar(from).add(controls.target);
    controls.maxDistance = Math.max(controls.maxDistance, camera.position.distanceTo(controls.target) * 1.1);
    setView(name);
  }

  return {
    jump,
    renderer, scene, camera, controls, key, labels, still,
    setView,
    get view() { return current; },
    onFrame(f) { frames.push(f); },
    start() { resize(); setView(current, true); sized.observe(host); raf = requestAnimationFrame(loop); },
    dispose() {
      cancelAnimationFrame(raf); seen.disconnect(); sized.disconnect(); controls.dispose(); labels.dispose();
      scene.traverse((o) => {
        o.geometry?.dispose();
        for (const m of [o.material].flat()) if (m) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); }
        if (o.isInstancedMesh) o.dispose();
      });
      env.dispose(); renderer.dispose(); renderer.domElement.remove();
    },
  };
}

// Names in two columns with a line to each part. On a phone there is no room beside the model,
// so each part gets a numbered pin instead and the names go in a key under the picture.
const PHONE = 600, PIN = 25;
function makeLabels(host, camera) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'leader');
  svg.setAttribute('aria-hidden', 'true');
  const layer = document.createElement('div');
  layer.className = 'callouts';
  host.append(svg, layer);
  const key = document.createElement('ol');
  key.className = 'name-key';
  host.after(key);
  let items = [], shown = true, pins = host.clientWidth < PHONE;
  const v = new THREE.Vector3();

  function layout() {
    const W = host.clientWidth, H = host.clientHeight;
    if (W && pins !== W < PHONE) { pins = W < PHONE; build(); }
    const on = shown && items.length > 0;
    svg.style.display = layer.style.display = on ? '' : 'none';
    key.style.display = on && pins ? '' : 'none';
    if (!on) return;
    const top = 54, bottom = H - (host.querySelector('.stage-bar')?.offsetHeight || 0) - 22;
    for (const it of items) {
      const p = typeof it.at === 'function' ? it.at() : it.at;
      if (p.isObject3D) p.getWorldPosition(v); else v.copy(p);
      v.project(camera);
      it.x = (v.x + 1) / 2 * W; it.y = (1 - v.y) / 2 * H;
      it.hidden = v.z > 1 || it.x < 4 || it.x > W - 4 || it.y < 4 || it.y > H - 4;
    }
    if (pins) { placePins(W, bottom); return; }
    for (const side of ['left', 'right']) {
      const col = items.filter((i) => i.side === side && !i.hidden).sort((a, b) => a.y - b.y);
      let y = top;
      for (const it of col) { it.ly = Math.max(y, Math.min(bottom, it.y)); y = it.ly + it.h + 6; it.lx = side === 'left' ? 12 : W - 12 - it.w; }
      let limit = bottom;
      for (const it of [...col].reverse()) { it.ly = Math.min(it.ly, limit); limit = it.ly - it.h - 6; }
    }
    // Rows above and below, for models that fill the width.
    for (const side of ['top', 'bottom']) {
      const row = items.filter((i) => i.side === side && !i.hidden).sort((a, b) => a.x - b.x);
      const ys = row.map((i) => i.y), y = side === 'top' ? Math.max(top + 14, Math.min(...ys) - H * 0.2) : Math.min(bottom - 4, Math.max(...ys) + H * 0.2);
      let x = 12;
      for (const it of row) { it.ly = y; it.lx = Math.max(x, Math.min(W - 12 - it.w, it.x - it.w / 2)); x = it.lx + it.w + 8; }
      let limit = W - 12;
      for (const it of [...row].reverse()) { it.lx = Math.min(it.lx, limit - it.w); limit = it.lx - 8; }
    }
    for (const it of items) {
      it.el.style.visibility = it.line.style.visibility = it.dot.style.visibility = it.hidden ? 'hidden' : 'visible';
      if (it.hidden) continue;
      it.el.style.transform = `translate(${it.lx}px, ${it.ly - it.h / 2}px)`;
      const [x1, y1] = { left: [it.lx + it.w, it.ly], right: [it.lx, it.ly], top: [it.lx + it.w / 2, it.ly + it.h / 2], bottom: [it.lx + it.w / 2, it.ly - it.h / 2] }[it.side];
      it.line.setAttribute('x1', x1); it.line.setAttribute('y1', y1);
      it.line.setAttribute('x2', it.x); it.line.setAttribute('y2', it.y);
      it.dot.setAttribute('cx', it.x); it.dot.setAttribute('cy', it.y);
    }
  }

  // Pins sit on their parts. Where two would touch, they move apart and a line points back.
  function placePins(W, bottom) {
    const on = items.filter((i) => !i.hidden);
    for (const it of on) { it.lx = it.x; it.ly = it.y; }
    for (let pass = 0; pass < 12; pass++) {
      for (let a = 0; a < on.length; a++) for (let b = a + 1; b < on.length; b++) {
        let dx = on[b].lx - on[a].lx, dy = on[b].ly - on[a].ly;
        const d = Math.hypot(dx, dy);
        if (d >= PIN) continue;
        if (d < 0.01) { dx = 0; dy = 1; } else { dx /= d; dy /= d; }
        const push = (PIN - d) / 2;
        on[a].lx -= dx * push; on[a].ly -= dy * push; on[b].lx += dx * push; on[b].ly += dy * push;
      }
      for (const it of on) { it.lx = Math.min(W - 14, Math.max(14, it.lx)); it.ly = Math.min(bottom, Math.max(14, it.ly)); }
    }
    for (const it of items) {
      it.el.style.visibility = it.hidden ? 'hidden' : 'visible';
      const moved = !it.hidden && Math.hypot(it.lx - it.x, it.ly - it.y) > 6;
      it.line.style.visibility = it.dot.style.visibility = moved ? 'visible' : 'hidden';
      if (it.hidden) continue;
      it.el.style.transform = `translate(${it.lx - it.w / 2}px, ${it.ly - it.h / 2}px)`;
      for (const [k, q] of [['x1', it.lx], ['y1', it.ly], ['x2', it.x], ['y2', it.y]]) it.line.setAttribute(k, q);
      it.dot.setAttribute('cx', it.x); it.dot.setAttribute('cy', it.y);
    }
  }

  function build() {
    svg.replaceChildren(); layer.replaceChildren(); key.replaceChildren();
    layer.style.display = ''; // sizes read as zero while hidden
    items = items.map((l, i) => {
      const el = document.createElement(l.onClick ? 'button' : 'span');
      el.className = pins ? 'callout pin' : 'callout'; el.textContent = pins ? i + 1 : l.text;
      if (l.onClick) el.addEventListener('click', l.onClick);
      layer.append(el);
      if (pins) {
        if (l.onClick) el.setAttribute('aria-label', l.text); else el.setAttribute('aria-hidden', 'true');
        const row = document.createElement('li'), name = document.createElement(l.onClick ? 'button' : 'span');
        name.textContent = l.text;
        if (l.onClick) name.addEventListener('click', l.onClick);
        row.append(name); key.append(row);
      }
      const line = document.createElementNS(NS, 'line'), dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('r', 3.2); svg.append(line, dot);
      return { ...l, el, line, dot, w: el.offsetWidth, h: el.offsetHeight };
    });
  }

  return {
    layout,
    // list: [{ text, at: Vector3 | Object3D | () => Vector3, side: 'left' | 'right' | 'top' | 'bottom', onClick? }]
    set(list) {
      items = list; build(); layout();
    },
    show(on) { shown = on; layout(); },
    get shown() { return shown; },
    dispose() { svg.remove(); layer.remove(); key.remove(); },
  };
}

// ---------------------------------------------------------------- materials

const std = (o) => new THREE.MeshStandardMaterial(o);
const phys = (o) => new THREE.MeshPhysicalMaterial(o);

export const steel = (o) => std({ color: '#d9dee1', metalness: 1, roughness: 0.24, ...o });
export const brushed = (o) => phys({ color: '#cfd5d9', metalness: 1, roughness: 0.36, anisotropy: 0.7, ...o });
export const darkSteel = (o) => std({ color: '#8b959d', metalness: 1, roughness: 0.34, ...o });
export const cutFace = (o) => std({ color: '#aab4ba', metalness: 0.85, roughness: 0.5, side: THREE.DoubleSide, ...o });
export const paint = (o) => phys({ color: '#e9edee', roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.5, ...o });
export const graphite = (o) => phys({ color: '#2b333c', roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.45, ...o });
export const peek = (o) => phys({ color: '#c79c5f', roughness: 0.45, clearcoat: 0.3, ...o });
export const ptfe = (o) => std({ color: '#eef1ef', roughness: 0.4, ...o });
export const plastic = (color, o) => phys({ color, roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.3, ...o });
export const ball = (color, o) => phys({ color, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.22, ...o });

// Clear glass drawn as its reflections and its darker edges. What is inside stays visible.
export function glass({ color = '#86a5a6', body = 0.05, edge = 0.55 } = {}) {
  const m = phys({ color, roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.25 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
      float shine = dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(.333));
      diffuseColor.a = clamp(mix(${body.toFixed(3)}, ${edge.toFixed(3)}, pow(1. - facing, 2.4)) + shine * .75, 0., 1.);
      #include <opaque_fragment>`);
  };
  return m;
}

// Liquid that bends what is behind it and tints it with depth.
export const liquid = (color, o) => phys({ color: '#ffffff', roughness: 0.02, transmission: 1, ior: 1.34, thickness: 1.2, attenuationColor: new THREE.Color(color), attenuationDistance: 1.6, ...o });

// ---------------------------------------------------------------- shapes

const add = (parent, geometry, material, at, opts = {}) => {
  const m = new THREE.Mesh(geometry, material);
  if (at) m.position.set(...at);
  if (opts.turn) m.rotation.set(...opts.turn);
  m.castShadow = opts.cast !== false; m.receiveShadow = opts.receive !== false;
  parent.add(m);
  return m;
};
export { add as put };

/**
 * A part turned on a lathe. profile: [[radius, y], ...] going up the outside. Corners stay crisp, gentle bends are smoothed.
 * closed: the profile is a loop (a ring with its own wall). from / sweep: cut the part open.
 */
export function turned(profile, { seg = 72, from = 0, sweep = TAU, closed = false } = {}) {
  const P = closed ? [...profile, profile[0]] : profile;
  const n = P.length - 1;
  const N = [];
  for (let i = 0; i < n; i++) {
    const dr = P[i + 1][0] - P[i][0], dy = P[i + 1][1] - P[i][1], l = Math.hypot(dr, dy) || 1;
    N.push([dy / l, -dr / l]);
  }
  const blend = (i, j) => {
    if (j < 0 || j >= n) { if (!closed) return N[i]; j = (j + n) % n; }
    if (N[i][0] * N[j][0] + N[i][1] * N[j][1] < 0.8) return N[i];
    const a = [N[i][0] + N[j][0], N[i][1] + N[j][1]], l = Math.hypot(...a);
    return [a[0] / l, a[1] / l];
  };
  const pos = [], nor = [], uv = [], idx = [];
  let run = 0; // distance along the profile, so textures and brushing do not collapse on flat ends
  for (let i = 0; i < n; i++) {
    const len = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
    const base = pos.length / 3;
    const ends = [blend(i, i - 1), blend(i, i + 1)];
    for (let e = 0; e < 2; e++) {
      const [r, y] = P[i + e], [nr, ny] = ends[e];
      for (let j = 0; j <= seg; j++) {
        const a = from + (sweep * j) / seg, s = Math.sin(a), c = Math.cos(a);
        pos.push(r * s, y, r * c); nor.push(nr * s, ny, nr * c); uv.push(j / seg, run + e * len);
      }
    }
    run += len;
    for (let j = 0; j < seg; j++) {
      const a = base + j, c = a + 1, b = a + seg + 1, d = b + 1;
      idx.push(a, c, d, a, d, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Solid rod and hollow ring profiles with beveled edges.
export const rod = (r, y0, y1, b = 0.03) => [[0, y0], [r - b, y0], [r, y0 + b], [r, y1 - b], [r - b, y1], [0, y1]];
export const ring = (r0, r1, y0, y1, b = 0.03) => [[r1 - b, y0], [r1, y0 + b], [r1, y1 - b], [r1 - b, y1], [r0 + b, y1], [r0, y1 - b], [r0, y0 + b], [r0 + b, y0]];

// A ring cut open lengthwise, with proper faces where the saw went through.
export function cutaway(profile, from, sweep, material, face = cutFace()) {
  const g = new THREE.Group();
  add(g, turned(profile, { from, sweep, closed: true }), material);
  const shape = new THREE.Shape(profile.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const a of [from, from + sweep]) add(g, new THREE.ShapeGeometry(shape), face, null, { turn: [0, a - Math.PI / 2, 0], cast: false });
  return g;
}

// Box with rounded edges and corners.
export function rounded(w, h, d, r = 0.08, k = 4) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  const n = 2 * k + 1;
  const g = new THREE.BoxGeometry(2, 2, 2, n, n, n);
  const p = g.attributes.position, nn = g.attributes.normal, half = [w / 2, h / 2, d / 2];
  for (let i = 0; i < p.count; i++) {
    const inner = [], out = [];
    for (let a = 0; a < 3; a++) {
      const q = Math.round((p.getComponent(i, a) + 1) / 2 * n);
      const flat = half[a] - r;
      const near = q <= k ? -1 : 1, t = q <= k ? (k - q) / k : (q - k - 1) / k;
      inner[a] = near * flat; out[a] = near * Math.tan(t * Math.PI / 4);
    }
    const l = Math.hypot(...out) || 1;
    for (let a = 0; a < 3; a++) { p.setComponent(i, a, inner[a] + out[a] / l * r); nn.setComponent(i, a, out[a] / l); }
  }
  // Spread any texture evenly: the flat middle is one wide strip, so the original coordinates are uneven.
  const uv = g.attributes.uv, per = p.count / 6, S = [w, h, d];
  for (let i = 0; i < p.count; i++) {
    const [a, b] = [[2, 1], [2, 1], [0, 2], [0, 2], [0, 1], [0, 1]][Math.floor(i / per)];
    uv.setXY(i, p.getComponent(i, a) / S[a] + 0.5, p.getComponent(i, b) / S[b] + 0.5);
  }
  return g;
}

// Flat plate from an outline with holes, edges beveled. Points are [x, y]; it is centered on z.
export function plate(outline, depth, { holes = [], bevel = 0.02 } = {}) {
  const s = new THREE.Shape(outline.map((q) => new THREE.Vector2(...q)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map((q) => new THREE.Vector2(...q))));
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 16 });
  return g.translate(0, 0, -(depth - 2 * bevel) / 2);
}
export const circle = (r, n = 40, x = 0, y = 0) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(i / n * TAU), y + r * Math.sin(i / n * TAU)]);
export function roundRect(w, h, r, x = 0, y = 0) {
  const out = [];
  for (const [cx, cy, a0] of [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]]) {
    for (let i = 0; i <= 6; i++) { const a = (a0 + i / 6) * Math.PI / 2; out.push([x + cx + r * Math.cos(a), y + cy + r * Math.sin(a)]); }
  }
  return out;
}

// Hex nut or bolt head, and a finger-tight knurled fitting. Both stand along y.
export const hex = (r, h, hole = 0) => plate(circle(r, 6), h, { holes: hole ? [circle(hole, 24).reverse()] : [], bevel: Math.min(0.03, h / 6) }).rotateX(Math.PI / 2);
export function knurl(r, h, teeth = 22) {
  const pts = [];
  for (let i = 0; i < teeth * 2; i++) { const a = i / (teeth * 2) * TAU, q = i % 2 ? r * 0.93 : r; pts.push([q * Math.cos(a), q * Math.sin(a)]); }
  return plate(pts, h, { bevel: Math.min(0.03, h / 6) }).rotateX(Math.PI / 2);
}

// A path through points with rounded corners, for tubing.
export function route(points, bend = 0.35) {
  const v = points.map((q) => (q.isVector3 ? q : new THREE.Vector3(...q)));
  const path = new THREE.CurvePath();
  let from = v[0];
  const line = (a, b) => { if (a.distanceTo(b) > 1e-4) path.add(new THREE.LineCurve3(a, b)); };
  for (let i = 1; i < v.length - 1; i++) {
    const r = Math.min(bend, v[i].distanceTo(v[i - 1]) / 2, v[i].distanceTo(v[i + 1]) / 2);
    const a = v[i].clone().add(v[i - 1].clone().sub(v[i]).setLength(r));
    const b = v[i].clone().add(v[i + 1].clone().sub(v[i]).setLength(r));
    line(from, a);
    path.add(new THREE.QuadraticBezierCurve3(a, v[i], b));
    from = b;
  }
  line(from, v[v.length - 1]);
  return path;
}

export function texture(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Clear tubing with colored liquid pulses running through it. Call tick(dt * speed) to move them, reroute() to reshape. */
export function tubing(points, { r = 0.05, color = '#0ea5e9', bend = 0.35, every = 0.55 } = {}) {
  const map = texture(128, 4, (g) => {
    g.fillStyle = '#e3eaec'; g.fillRect(0, 0, 128, 4);
    const k = g.createLinearGradient(0, 0, 128, 0);
    k.addColorStop(0, '#e3eaec'); k.addColorStop(0.3, color); k.addColorStop(0.62, color); k.addColorStop(0.68, '#e3eaec');
    g.fillStyle = k; g.fillRect(0, 0, 128, 4);
  }, { repeat: true });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), phys({ map, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15 }));
  mesh.castShadow = true;
  let phase = 0;
  const reroute = (pts) => {
    const path = route(pts, bend), len = path.getLength();
    mesh.geometry.dispose();
    mesh.geometry = new THREE.TubeGeometry(path, Math.min(260, Math.max(24, Math.round(len * 14))), r, 10);
    map.repeat.x = Math.max(1, Math.round(len / every));
  };
  reroute(points);
  return { mesh, reroute, tick(d) { phase = (phase + d / every) % 1; map.offset.x = -phase; } };
}

// Printed text on a small flat plate.
export function decal(lines, w, h, { ink = '#22303a', back = null, size = 0.5, align = 'center' } = {}) {
  const S = 512, H = Math.round(S * h / w);
  const map = texture(S, H, (g) => {
    if (back) { g.fillStyle = back; g.beginPath(); g.roundRect(0, 0, S, H, 18); g.fill(); }
    g.fillStyle = ink; g.textAlign = align; g.textBaseline = 'middle';
    lines.forEach((t, i) => {
      g.font = `${i ? 500 : 700} ${H * size / lines.length * (i ? 0.72 : 1)}px system-ui, sans-serif`;
      g.fillText(t, align === 'center' ? S / 2 : 20, H * (i + 0.5) / lines.length, S - 30);
    });
  });
  return { map, geometry: new THREE.PlaneGeometry(w, h), material: std({ map, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }) };
}

// A floor that shows only the shadows, so the subject stands somewhere without a hard horizon.
export function shadowFloor(y, size = 80, opacity = 0.28) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShadowMaterial({ opacity, color: '#0b1a24' }));
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true;
  return m;
}

// Join geometries into one (uvs and colors too, when every part has them).
export function merge(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'color']) {
    if (!parts.every((g) => g.attributes[name])) continue;
    const size = parts[0].attributes[name].itemSize;
    const a = new Float32Array(parts.reduce((s, g) => s + g.attributes[name].array.length, 0));
    let at = 0;
    for (const g of parts) { a.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(a, size));
  }
  return out;
}

// Space-filling stand-ins for each compound: different outlines, so color is not the only cue.
export function moleculeShape(id, r = 0.12, detail = 14) {
  const L = {
    acet: [[-0.95, 0, 0, 0.9], [0.35, 0, 0, 1], [1.45, 0.35, 0, 0.72]],
    caff: [[-0.6, 0.35, 0, 1], [0.6, 0.35, 0, 0.92], [0, -0.65, 0, 0.92], [-1.35, 1.1, 0, 0.62], [1.4, 1, 0, 0.62]],
    asp: [[-0.5, 0, 0, 1], [0.65, 0.55, 0, 0.8], [0.65, -0.65, 0, 0.8], [1.6, 0.9, 0, 0.6]],
    mpb: [[-0.8, 0, 0, 0.85], [0.4, 0, 0, 1], [1.5, 0, 0, 0.7], [2.2, 0.55, 0, 0.55]],
    ibu: [[-1.8, 0.35, 0, 0.75], [-0.9, -0.2, 0, 0.85], [0.2, 0, 0, 1], [1.35, 0.1, 0, 0.8], [2.1, -0.6, 0, 0.62]],
  }[id];
  return merge(L.map(([x, y, z, s]) => new THREE.SphereGeometry(r * s, detail, Math.round(detail * 0.7)).translate(x * r, y * r, z * r)));
}

// Repeatable random numbers, so a scene looks the same on every visit.
export function seeded(seed = 7) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Spheres of radius r settled against each other: random like a real packed bed, not a crystal.
// box: [[x0,y0,z0],[x1,y1,z1]] for the centers. keep(p) may nudge a point back into a rounder space.
export function packSpheres(count, r, box, rnd, { keep, rounds = 70 } = {}) {
  const [a, b] = box, d = 2 * r, P = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = a[k] + rnd() * (b[k] - a[k]);
  const n = [0, 1, 2].map((k) => Math.max(1, Math.floor((b[k] - a[k]) / d) + 1));
  const cell = (k, v) => Math.min(n[k] - 1, Math.max(0, Math.floor((v - a[k]) / d)));
  const head = new Int32Array(n[0] * n[1] * n[2]), next = new Int32Array(count), v = new THREE.Vector3();
  for (let it = 0; it < rounds; it++) {
    head.fill(-1);
    for (let i = 0; i < count; i++) {
      const c = cell(0, P[i * 3]) + n[0] * (cell(1, P[i * 3 + 1]) + n[1] * cell(2, P[i * 3 + 2]));
      next[i] = head[c]; head[c] = i;
    }
    for (let i = 0; i < count; i++) {
      const c = [0, 1, 2].map((k) => cell(k, P[i * 3 + k]));
      for (let z = Math.max(0, c[2] - 1); z <= Math.min(n[2] - 1, c[2] + 1); z++)
        for (let y = Math.max(0, c[1] - 1); y <= Math.min(n[1] - 1, c[1] + 1); y++)
          for (let x = Math.max(0, c[0] - 1); x <= Math.min(n[0] - 1, c[0] + 1); x++)
            for (let j = head[x + n[0] * (y + n[1] * z)]; j >= 0; j = next[j]) {
              if (j <= i) continue;
              const dx = P[i * 3] - P[j * 3], dy = P[i * 3 + 1] - P[j * 3 + 1], dz = P[i * 3 + 2] - P[j * 3 + 2];
              const q = Math.hypot(dx, dy, dz);
              if (q >= d || q < 1e-6) continue;
              const s = (d - q) / q * 0.45;
              P[i * 3] += dx * s; P[i * 3 + 1] += dy * s; P[i * 3 + 2] += dz * s;
              P[j * 3] -= dx * s; P[j * 3 + 1] -= dy * s; P[j * 3 + 2] -= dz * s;
            }
      for (let k = 0; k < 3; k++) P[i * 3 + k] = Math.min(b[k], Math.max(a[k], P[i * 3 + k]));
      if (keep) { v.fromArray(P, i * 3); keep(v); v.toArray(P, i * 3); }
    }
  }
  return P;
}

// Silica with its oily C18 coat: white in the middle, honey-teal where the coat is seen edge-on.
export function coated(color = '#f1efe9', coat = '#2f9e8f', o = {}) {
  const m = std({ color, roughness: 0.62, ...o });
  m.onBeforeCompile = (s) => {
    s.uniforms.coat = { value: new THREE.Color(coat) };
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec3 coat;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float edgeOn = 1. - abs(dot(normalize(normal), normalize(vViewPosition)));
        diffuseColor.rgb = mix(diffuseColor.rgb, coat, smoothstep(.35, .95, edgeOn) * .85);`);
  };
  return m;
}

/**
 * Surface where field(x, y, z) = 0 (negative is solid), by the "surface nets" method.
 * tint(x, y, z, out) sets each point's color; crevices are darkened so the holes read as deep.
 */
export function isosurface(field, lo, hi, cell, tint) {
  const n = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / cell) + 1);
  const F = new Float32Array(n[0] * n[1] * n[2]);
  const at = (i, j, k) => i + n[0] * (j + n[1] * k);
  for (let k = 0, q = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) F[q++] = field(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const id = new Int32Array(F.length).fill(-1), pos = [], nor = [], col = [], idx = [];
  const f = new Float32Array(8), c = new THREE.Color(), e = cell * 0.6;
  const EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let neg = 0;
    for (let v = 0; v < 8; v++) { f[v] = F[at(i + (v & 1), j + ((v >> 1) & 1), k + (v >> 2))]; if (f[v] < 0) neg++; }
    if (!neg || neg === 8) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [p, q] of EDGE) {
      if ((f[p] < 0) === (f[q] < 0)) continue;
      const t = f[p] / (f[p] - f[q]);
      x += (p & 1) + t * ((q & 1) - (p & 1)); y += ((p >> 1) & 1) + t * (((q >> 1) & 1) - ((p >> 1) & 1)); z += (p >> 2) + t * ((q >> 2) - (p >> 2)); m++;
    }
    x = lo[0] + (i + x / m) * cell; y = lo[1] + (j + y / m) * cell; z = lo[2] + (k + z / m) * cell;
    let gx = field(x + e, y, z) - field(x - e, y, z), gy = field(x, y + e, z) - field(x, y - e, z), gz = field(x, y, z + e) - field(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
    let open = 0;
    for (const s of [2.5, 5, 9]) open += Math.min(1, Math.max(0, field(x + gx * s * cell, y + gy * s * cell, z + gz * s * cell) / (s * cell * 0.8))) / 3;
    tint(x, y, z, c);
    c.multiplyScalar(0.42 + 0.58 * open);
    id[at(i, j, k)] = pos.length / 3;
    pos.push(x, y, z); nor.push(gx, gy, gz); col.push(c.r, c.g, c.b);
  }
  const quad = (a, b, d, g, flip) => { if (a < 0 || b < 0 || d < 0 || g < 0) return; if (flip) idx.push(a, d, b, a, g, d); else idx.push(a, b, d, a, d, g); };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const s = F[at(i, j, k)] < 0;
    if (s !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

// A random sponge: waves of one length in many directions, added up. Real porous glass has this shape.
// Returns roughly the distance to the pore wall, positive inside a pore.
export function sponge(poreSize, rnd, waves = 18, solid = 0.1) {
  const k = Math.PI / poreSize, W = [];
  for (let i = 0; i < waves; i++) {
    const u = rnd() * 2 - 1, a = rnd() * TAU, s = Math.sqrt(1 - u * u);
    W.push(k * s * Math.cos(a), k * u, k * s * Math.sin(a), rnd() * TAU);
  }
  const amp = Math.sqrt(2 / waves), scale = 1.1 / k;
  return (x, y, z) => { let v = 0; for (let i = 0; i < W.length; i += 4) v += Math.cos(W[i] * x + W[i + 1] * y + W[i + 2] * z + W[i + 3]); return (v * amp - solid) * scale; };
}
