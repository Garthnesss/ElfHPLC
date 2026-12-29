import * as THREE from 'three';

// Generates a lightweight procedural studio softbox environment map so metallic steel,
// chrome fittings, and glass tubes reflect realistic specular highlights without external HDRIs.
export function applyStudioEnv(renderer, scene) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b1222);

  const panels = [
    { pos: [0, 8, 2], rot: [Math.PI / 2, 0, 0], size: [16, 10], color: 0xffffff },
    { pos: [9, 3, 4], rot: [0, -Math.PI / 2, 0], size: [10, 8], color: 0xbae6fd },
    { pos: [-9, 2, -3], rot: [0, Math.PI / 2, 0], size: [10, 8], color: 0x60a5fa },
    { pos: [0, -7, 0], rot: [-Math.PI / 2, 0, 0], size: [18, 18], color: 0x1e293b },
    { pos: [0, 4, -10], rot: [0, 0, 0], size: [14, 6], color: 0x38bdf8 },
  ];
  for (const p of panels) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(p.size[0], p.size[1]),
      new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide }),
    );
    m.position.set(...p.pos);
    m.rotation.set(...p.rot);
    envScene.add(m);
  }

  const rt = pmrem.fromScene(envScene, 0.04);
  scene.environment = rt.texture;
  pmrem.dispose();
  return () => rt.dispose();
}

// Soft radial glow sprite texture for UV beams, detector flow cells, and thermal halos.
export function makeGlowSprite(colorHex, size = 1.6, opacity = 0.7) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const col = new THREE.Color(colorHex);
  const r = Math.round(col.r * 255), g = Math.round(col.g * 255), b = Math.round(col.b * 255);
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, `rgba(255,255,255,${opacity})`);
  grad.addColorStop(0.28, `rgba(${r},${g},${b},${opacity * 0.85})`);
  grad.addColorStop(0.65, `rgba(${r},${g},${b},${opacity * 0.25})`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(size, size, 1);
  return sp;
}

// Move a camera goal back along its line of sight until halfWidth fits across the view (phones).
export function fitWidth(camera, goalPos, target, halfWidth) {
  const d = goalPos.distanceTo(target) || 1;
  const need = halfWidth / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
  if (need > d) goalPos.sub(target).multiplyScalar(need / d).add(target);
  return goalPos;
}

// Rounded text label that always faces the camera.
export function makeLabel(text, x, y, z, size) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d');
  g.font = '600 46px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(490, g.measureText(text).width + 44);
  g.fillStyle = 'rgba(11, 17, 32, 0.82)';
  g.beginPath(); g.roundRect((512 - w) / 2, 10, w, 76, 18); g.fill();
  g.strokeStyle = 'rgba(148, 163, 184, 0.35)'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#f8fafc'; g.fillText(text, 256, 50);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  s.position.set(x, y, z); s.scale.set(size * 5.33, size, 1); s.renderOrder = 10;
  return s;
}
