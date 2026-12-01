// Directory of framed objects: a small persistent row along the top of the screen. Each frame holds
// a little sculpture of a place. Hover, keyboard focus or a first tap presents the object; a second
// tap (or a click on an already-open frame) travels there. Wendell keeps the Letters — his frame
// holds a folded letter, which shows a random quote when opened, and does not travel. The frames
// live in their own low-res overlay scene so they stay off the world's draw-call budget, and the
// overlay only redraws when something actually moved.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { blobGeometry, sweepGeometry } from '../geometry/sweep.js';
import { canvasTexture } from '../materials/textures.js';
import { mulberry32, fbm3 } from '../core/noise.js';
import { randomQuote } from '../data/quotes.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Same five slots as before (ids, names, destinations, travel). The sculptures use the toad colours
// only as a quiet accent on each frame's wood.
export const TOADS = [
  { id: 'hub', name: 'Gloria', dest: 'Hub', color: 0x58702a, seed: 1 },
  { id: 'story', name: 'Mortimer', dest: 'Keatland Motors', color: 0x6a3a5a, seed: 2 },
  { id: 'gallery', name: 'Dot', dest: 'Gallery', color: 0x3a6a72, seed: 3 },
  { id: 'jungle', name: 'Big Rhonda', dest: 'Jungle', color: 0x5a4630, seed: 4 },
  { id: 'quotes', name: 'Wendell', dest: 'Letters', destFull: 'Letters & Occasional Squiggles', color: 0x4a4a62, seed: 5, travel: false },
];

const SPACING = 1.18;

function hexCss(n) { return '#' + n.toString(16).padStart(6, '0'); }

function wrapLines(ctx, text, maxW, maxLines = 5) {
  const words = String(text).split(/\s+/), lines = [];
  let line = '';
  for (const w of words) {
    const trial = line ? line + ' ' + w : w;
    if (ctx.measureText(trial).width > maxW && line) { lines.push(line); line = w; }
    else line = trial;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const keep = lines.slice(0, maxLines);
    keep[maxLines - 1] = keep[maxLines - 1].replace(/[.,;:!?]?$/, '') + '…';
    return keep;
  }
  return lines;
}

function prep(g) {
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); }
  return g;
}
function colorize(g, fn) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color(), v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v, col, i); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
function mergeC(geoms) {
  return mergeGeometries(geoms.filter(Boolean).map(prep), false);
}

/** Irregular rounded-rect ring, slightly different every time, extruded with a soft bevel. */
function frameRing(hw, hh, thick, r, depth, seed, amp = 0.035) {
  const rng = mulberry32(seed);
  const ring = (outW, outH, rad, a) => {
    const shape = new THREE.Shape();
    const pts = [];
    const corner = (cx, cy, a0, a1) => {
      const n = 6;
      for (let i = 0; i <= n; i++) {
        const t = i / n, ang = a0 + (a1 - a0) * t;
        const j = 1 + (rng() - 0.5) * 2 * a;
        pts.push(new THREE.Vector2(cx + Math.cos(ang) * rad * j, cy + Math.sin(ang) * rad * j));
      }
    };
    const side = (x0, y0, x1, y1, n = 5) => {
      for (let i = 1; i < n; i++) {
        const t = i / n, nx = -(y1 - y0), ny = (x1 - x0), L = Math.hypot(nx, ny) || 1;
        const j = (rng() - 0.5) * a * 2.2;
        pts.push(new THREE.Vector2(x0 + (x1 - x0) * t + (nx / L) * j, y0 + (y1 - y0) * t + (ny / L) * j));
      }
    };
    corner(outW - rad, outH - rad, 0, Math.PI / 2);
    side(outW - rad, outH, -outW + rad, outH);
    corner(-outW + rad, outH - rad, Math.PI / 2, Math.PI);
    side(-outW, outH - rad, -outW, -outH + rad);
    corner(-outW + rad, -outH + rad, Math.PI, Math.PI * 1.5);
    side(-outW + rad, -outH, outW - rad, -outH);
    corner(outW - rad, -outH + rad, Math.PI * 1.5, Math.PI * 2);
    side(outW, -outH + rad, outW, outH - rad);
    shape.setFromPoints(pts);
    shape.closePath();
    return shape;
  };
  const outer = ring(hw, hh, r, amp);
  const inner = ring(hw - thick, hh - thick, Math.max(0.04, r - thick * 0.45), amp * 0.6);
  outer.holes.push(inner);
  const g = new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.016, bevelSegments: 2, curveSegments: 1 });
  g.translate(0, 0, -depth / 2);
  // a little warp, so no two rails are ruler-straight
  { const p = g.attributes.position; for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x + 0.012 * Math.sin(y * 7 + seed), y + 0.01 * Math.sin(x * 6 + seed * 2), z + 0.01 * fbm3(x * 8, y * 8, seed, 2));
  } }
  g.computeVertexNormals();
  // wood uvs along the rail
  { const uv = g.attributes.uv, p = g.attributes.position; if (uv) for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.atan2(p.getY(i), p.getX(i)) / Math.PI) * 2, p.getZ(i) * 8 + Math.hypot(p.getX(i), p.getY(i)) * 0.4); }
  return prep(g);
}

function woodMap() {
  const rng = mulberry32(19);
  return canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#5a3a22'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const n = 0.5 + 0.5 * Math.sin(y * 0.21 + Math.sin(y * 0.07) * 2);
      c.fillStyle = `rgba(${70 + n * 50 | 0},${42 + n * 28 | 0},${22 + n * 12 | 0},${0.35 + n * 0.25})`;
      c.fillRect(0, y, w, 1);
      if (y % 3 === 0) { c.fillStyle = `rgba(30,16,8,${0.08 + rng() * 0.12})`; c.fillRect(0, y, w, 1); }
    }
    for (let i = 0; i < 18; i++) {
      const x = rng() * w, y = rng() * h;
      c.strokeStyle = `rgba(40,22,10,${0.15 + rng() * 0.3})`; c.lineWidth = 1 + rng() * 2;
      c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 8; k++) c.lineTo(x + (rng() - 0.4) * 50, y + k * 10 + (rng() - 0.5) * 8);
      c.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const x = rng() * w, y = rng() * h, r = 4 + rng() * 10;
      const g = c.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(40,24,12,0.7)'); g.addColorStop(1, 'rgba(40,24,12,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    }
    // pale worn edges / dust
    c.globalCompositeOperation = 'screen';
    c.fillStyle = 'rgba(180,150,110,0.07)'; c.fillRect(0, 0, w, h);
  }, { repeat: [2, 2] });
}

function feltMap() {
  const rng = mulberry32(4);
  return canvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = '#2c2418'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const v = 40 + rng() * 36;
      c.fillStyle = `rgba(${v + 14},${v},${v - 10},${0.3 + rng() * 0.4})`;
      c.fillRect(rng() * w, rng() * h, 1 + rng() * 2, 1);
    }
  });
}

function leafMap() {
  const rng = mulberry32(33);
  return canvasTexture(256, 384, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.translate(w / 2, h * 0.08);
    const L = h * 0.86, half = (t) => {
      const s = Math.sin(Math.PI * Math.min(1, t * 1.05));
      return (w * 0.42) * Math.pow(s, 0.85) * (0.85 + 0.2 * Math.sin(t * 9));
    };
    const draw = (sign) => {
      c.beginPath(); c.moveTo(0, 0);
      for (let i = 0; i <= 28; i++) { const t = i / 28; c.lineTo(sign * half(t) * (0.92 + rng() * 0.12), t * L); }
      c.lineTo(0, L); c.closePath();
    };
    const grd = c.createLinearGradient(-w * 0.4, 0, w * 0.4, L);
    grd.addColorStop(0, '#1e3a14'); grd.addColorStop(0.45, '#3a6a28'); grd.addColorStop(1, '#7a9a40');
    c.fillStyle = grd; draw(-1); c.fill(); draw(1); c.fill();
    // veins
    c.strokeStyle = 'rgba(30, 50, 18, 0.55)'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 8); c.quadraticCurveTo(6, L * 0.5, 0, L - 4); c.stroke();
    for (let i = 1; i < 11; i++) {
      const t = i / 11, y = t * L * 0.92, x = half(t) * 0.92;
      c.lineWidth = 1.4; c.strokeStyle = `rgba(40,70,20,${0.35 + rng() * 0.3})`;
      c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(x * 0.4, y + 10, x, y + 8 + rng() * 12); c.stroke();
      c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(-x * 0.4, y + 10, -x, y + 8 + rng() * 12); c.stroke();
    }
    // a little gold-green shine like the leaf portal
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = 'rgba(180, 220, 80, 0.12)';
    c.beginPath(); c.ellipse(-w * 0.08, L * 0.35, w * 0.16, L * 0.3, -0.4, 0, 7); c.fill();
  }, { wrap: false, srgb: true });
}

function paintLetter(canvas, text) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = '#e8dcc0'; ctx.fillRect(0, 0, w, h);
  const rng = mulberry32((text || '').length * 17 + 9);
  // foxing and fibres
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = `rgba(${140 + rng() * 40},${90 + rng() * 30},40,${0.04 + rng() * 0.08})`;
    ctx.beginPath(); ctx.ellipse(rng() * w, rng() * h, 8 + rng() * 28, 4 + rng() * 14, rng() * 3, 0, 7); ctx.fill();
  }
  for (let i = 0; i < 400; i++) { ctx.fillStyle = `rgba(80,50,20,${0.04 + rng() * 0.06})`; ctx.fillRect(rng() * w, rng() * h, 1, 1); }
  // deckled edge shade
  ctx.strokeStyle = 'rgba(90,60,30,0.25)'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
  ctx.fillStyle = '#2a1810';
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.font = '700 48px Caveat, cursive';
  const lines = wrapLines(ctx, text || '', w * 0.8, 8);
  const lh = 58, y0 = 36;
  lines.forEach((ln, i) => {
    ctx.save();
    ctx.translate(w * 0.1 + (rng() - 0.5) * 4, y0 + i * lh);
    ctx.rotate((rng() - 0.5) * 0.03);
    ctx.fillText(ln, 0, 0);
    ctx.restore();
  });
}

function paintCubeAtlas(canvas, images) {
  const ctx = canvas.getContext('2d');
  const s = canvas.width / 3;
  ctx.fillStyle = '#1a1210'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 9; i++) {
    const x = (i % 3) * s, y = Math.floor(i / 3) * s;
    const img = images?.[i % (images?.length || 1)];
    if (img && (img.naturalWidth || img.width)) {
      const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, side = Math.min(iw, ih);
      ctx.drawImage(img, (iw - side) / 2, (ih - side) / 2, side, side, x + 1, y + 1, s - 2, s - 2);
    } else {
      const hue = (i * 47 + 20) % 360;
      const g = ctx.createLinearGradient(x, y, x + s, y + s);
      g.addColorStop(0, `hsl(${hue},28%,32%)`); g.addColorStop(1, `hsl(${(hue + 40) % 360},30%,16%)`);
      ctx.fillStyle = g; ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
    }
    ctx.strokeStyle = 'rgba(20,10,8,0.6)'; ctx.lineWidth = 2; ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
  }
}

function makeShared() {
  const wood = new THREE.MeshStandardMaterial({ map: woodMap(), roughness: 0.86, metalness: 0.04, vertexColors: true });
  const bronze = new THREE.MeshStandardMaterial({ color: 0x6a5a3a, roughness: 0.45, metalness: 0.72, vertexColors: true });
  const felt = new THREE.MeshStandardMaterial({ map: feltMap(), roughness: 0.95, metalness: 0, color: 0xc8b898 });
  const paint = new THREE.MeshStandardMaterial({ color: 0x7a3a3a, roughness: 0.55, metalness: 0.3 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.92, metalness: 0.05 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1a2228, roughness: 0.1, metalness: 0.55, transparent: true, opacity: 0.5, depthWrite: false });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc8c4b8, roughness: 0.28, metalness: 0.9 });
  const stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.05 });
  const paper = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, vertexColors: false });
  const leaf = new THREE.MeshStandardMaterial({ map: leafMap(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.7, metalness: 0.05 });
  const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.55, 0.12), toneMapped: false });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  return { wood, bronze, felt, paint, rubber, glass, chrome, stone, paper, leaf, flame, glow };
}

function makeFrameShell(spec, mats) {
  const rng = mulberry32(spec.seed * 17);
  const root = new THREE.Group();
  const frame = new THREE.Group(); root.add(frame);
  const hw = 0.46 + rng() * 0.03, hh = 0.52 + rng() * 0.03, thick = 0.09 + rng() * 0.02, r = 0.08 + rng() * 0.03;
  const ring = frameRing(hw, hh, thick, r, 0.09, spec.seed * 3);
  const accent = new THREE.Color(spec.color);
  colorize(ring, (v, c) => {
    const k = 0.72 + 0.28 * (fbm3(v.x * 6, v.y * 6, spec.seed, 2) * 0.5 + 0.5);
    c.setRGB(k, k * 0.95, k * 0.85);
    if (Math.hypot(v.x, v.y) > Math.max(hw, hh) * 0.92) c.lerp(new THREE.Color(0.55, 0.48, 0.36), 0.25); // worn rim
    c.lerp(accent, 0.08);
  });
  frame.add(new THREE.Mesh(ring, mats.wood));
  // tarnished inner lip
  const lip = frameRing(hw - thick * 0.72, hh - thick * 0.72, 0.022, Math.max(0.03, r - 0.05), 0.1, spec.seed * 5 + 1, 0.02);
  colorize(lip, (v, c) => { const k = 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(v.x * 20 + v.y * 17)); c.setRGB(k, k * 0.85, k * 0.55); });
  frame.add(new THREE.Mesh(lip, mats.bronze));
  // nail heads
  const nailG = new THREE.SphereGeometry(0.018, 6, 5); nailG.scale(1, 1, 0.45);
  const nails = [];
  for (const [x, y] of [[hw - 0.08, hh - 0.08], [-(hw - 0.08), hh - 0.08], [hw - 0.08, -(hh - 0.08)], [-(hw - 0.08), -(hh - 0.08)]]) {
    const n = nailG.clone(); n.translate(x + (rng() - 0.5) * 0.02, y + (rng() - 0.5) * 0.02, 0.052);
    nails.push(n);
  }
  const nailM = mergeC(nails.map((g) => colorize(g, (v, c) => c.setRGB(0.55, 0.45, 0.28))));
  frame.add(new THREE.Mesh(nailM, mats.bronze));
  // felt backing, slightly recessed
  const back = new THREE.Mesh(new THREE.PlaneGeometry((hw - thick) * 2 - 0.02, (hh - thick) * 2 - 0.02), mats.felt);
  back.position.z = -0.02; frame.add(back);
  // a quiet warm wash, used to mark "here" (and a little when open)
  const wash = new THREE.Mesh(new THREE.PlaneGeometry((hw - thick) * 2 - 0.04, (hh - thick) * 2 - 0.04), mats.glow.clone());
  wash.position.z = -0.015; frame.add(wash);
  frame.rotation.z = (rng() - 0.5) * 0.05;
  frame.rotation.y = (rng() - 0.5) * 0.06;
  return { root, frame, wash, hw, hh, thick, opening: { w: (hw - thick) * 2, h: (hh - thick) * 2 } };
}

function makeLamp(mats) {
  const g = new THREE.Group();
  // brass oil lamp: shallow dish, dark oil, wick, amber flame, a hoop handle
  const dishP = [new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.13, 0.0), new THREE.Vector2(0.14, 0.03), new THREE.Vector2(0.11, 0.05), new THREE.Vector2(0.02, 0.05)];
  const dish = new THREE.LatheGeometry(dishP, 14); dish.translate(0, -0.08, 0);
  g.add(new THREE.Mesh(prep(dish), mats.bronze));
  const oil = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), new THREE.MeshStandardMaterial({ color: 0x1a0c06, roughness: 0.25, metalness: 0.3, emissive: 0x3a1808, emissiveIntensity: 0.25 }));
  oil.rotation.x = -Math.PI / 2; oil.position.y = -0.03; g.add(oil);
  const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.07, 5), new THREE.MeshStandardMaterial({ color: 0x3a2a18, roughness: 0.9 }));
  wick.position.y = 0.0; g.add(wick);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 7), mats.flame.clone());
  flame.scale.set(0.7, 1.6, 0.7); flame.position.set(0, 0.08, 0); g.add(flame);
  const handle = sweepGeometry(new THREE.CatmullRomCurve3([V(0.12, -0.05, 0), V(0.2, 0.0, 0), V(0.18, 0.1, 0), V(0.1, 0.12, 0)]), { tubular: 8, radial: 5, radius: () => 0.012 });
  g.add(new THREE.Mesh(prep(handle), mats.bronze));
  g.rotation.set(-0.2, 0.4, 0);
  g.position.y = -0.06;
  g.scale.setScalar(1.2);
  return { group: g, flame };
}


function makeCar(mats) {
  const g = new THREE.Group();
  // a small sculpted maroon sedan, 3/4 from above so the wheels and cabin read
  const side = new THREE.Shape();
  side.moveTo(-0.46, 0.05); side.lineTo(0.44, 0.05); side.quadraticCurveTo(0.5, 0.06, 0.5, 0.11);
  side.lineTo(0.48, 0.2); side.quadraticCurveTo(0.4, 0.23, 0.22, 0.23); side.lineTo(-0.28, 0.24);
  side.quadraticCurveTo(-0.48, 0.24, -0.5, 0.2); side.lineTo(-0.5, 0.11); side.quadraticCurveTo(-0.5, 0.05, -0.46, 0.05);
  const body = new THREE.ExtrudeGeometry(side, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.016, bevelSegments: 2 });
  body.translate(0, 0, -0.21); body.rotateY(-Math.PI / 2);
  g.add(new THREE.Mesh(prep(body), mats.paint));
  const cab = new THREE.Shape(); cab.moveTo(-0.28, 0); cab.lineTo(0.2, 0); cab.lineTo(0.06, 0.13); cab.lineTo(-0.18, 0.13); cab.lineTo(-0.28, 0);
  const cabG = new THREE.ExtrudeGeometry(cab, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 });
  cabG.translate(0, 0, -0.18); cabG.rotateY(-Math.PI / 2);
  const cabM = new THREE.Mesh(prep(cabG), mats.glass); cabM.position.y = 0.23; g.add(cabM);
  const roof = new THREE.BoxGeometry(0.36, 0.016, 0.3); roof.translate(0, 0.37, -0.05); g.add(new THREE.Mesh(roof, mats.paint));
  const rubParts = [], chrParts = [];
  for (const [x, z] of [[-0.18, 0.3], [0.18, 0.3], [-0.18, -0.3], [0.18, -0.3]]) {
    const w = new THREE.CylinderGeometry(0.09, 0.09, 0.07, 12); w.rotateZ(Math.PI / 2); w.translate(x, 0.09, z); rubParts.push(w);
    const h = new THREE.CylinderGeometry(0.045, 0.045, 0.074, 8); h.rotateZ(Math.PI / 2); h.translate(x, 0.09, z); chrParts.push(h);
  }
  const bump = new THREE.BoxGeometry(0.44, 0.04, 0.04);
  chrParts.push(bump.clone().translate(0, 0.1, 0.52), bump.clone().translate(0, 0.1, -0.52));
  g.add(new THREE.Mesh(mergeC(rubParts), mats.rubber));
  g.add(new THREE.Mesh(mergeC(chrParts), mats.chrome));
  const lit = new THREE.MeshStandardMaterial({ color: 0xfff4d0, emissive: 0xffe0a0, emissiveIntensity: 0.55, roughness: 0.4 });
  const light = new THREE.BoxGeometry(0.08, 0.04, 0.02);
  g.add(new THREE.Mesh(mergeC([light.clone().translate(-0.14, 0.16, 0.52), light.clone().translate(0.14, 0.16, 0.52)]), lit));
  // the driver's door, slightly open — the in-world car's habit
  const hinge = new THREE.Group(); hinge.position.set(0.22, 0, 0.12); hinge.rotation.y = 0.7;
  hinge.add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.28), mats.paint));
  g.add(hinge);
  // sit in the frame, nose toward us, slightly above so the wheels show
  g.rotation.set(0.28, 0.95, 0.04);
  g.position.set(0.0, -0.1, 0.02);
  g.scale.setScalar(0.95);
  return { group: g };
}


function makeCube(mats, images) {
  const g = new THREE.Group();
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 384;
  paintCubeAtlas(canvas, images);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.05 });
  // a slightly rounded cube, photos on every face (box UVs already cover a 1x1; we use a 3x3 atlas
  // by repeating 3 times so each face shows a grid of photos, like the real cube's stickers)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 1);
  const cube = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42, 1, 1, 1), mat);
  // give the stickers a visible grid by using a custom UV: 3x3 cells across each face already in the atlas,
  // so one face = the whole 3x3, which reads as the photo cube at this size
  cube.rotation.set(0.35, 0.55, 0.1);
  g.add(cube);
  g.position.y = -0.02;
  return { group: g, canvas, tex, mat };
}

function makeLeaf(mats) {
  const g = new THREE.Group();
  const card = (sx, rot, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.82), mats.leaf);
    m.position.set(sx * 0.06, -0.04, z); m.rotation.set(-0.2 + rot * 0.15, rot, sx * 0.2);
    return m;
  };
  g.add(card(-1, -0.25, 0.0), card(1, 0.2, 0.03));
  const stem = new THREE.CylinderGeometry(0.012, 0.018, 0.22, 5); stem.translate(0, -0.28, 0.01);
  g.add(new THREE.Mesh(stem, mats.wood));
  g.rotation.z = 0.15;
  return { group: g };
}

function makeLetter(mats, quote) {
  const g = new THREE.Group();
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 640;
  paintLetter(canvas, quote);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
  const paper = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0, color: 0xffffff });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.66), paper);
  back.position.set(0, -0.02, 0); g.add(back);
  // front flap: blank outside, hinged at the top; covers the writing when shut
  const flap = new THREE.Group(); flap.position.set(0, 0.31, 0.003);
  const outCanvas = document.createElement('canvas'); outCanvas.width = 256; outCanvas.height = 320;
  paintLetter(outCanvas, '');
  const otex = new THREE.CanvasTexture(outCanvas); otex.colorSpace = THREE.SRGBColorSpace;
  const outMat = new THREE.MeshStandardMaterial({ map: otex, roughness: 0.88, metalness: 0, color: 0xffffff, side: THREE.DoubleSide });
  const flapMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.66), outMat);
  flapMesh.position.y = -0.33; flap.add(flapMesh);
  g.add(flap);
  const pparts = [];
  const shaft = new THREE.CylinderGeometry(0.016, 0.016, 0.56, 7); shaft.rotateZ(1.2); pparts.push(colorize(shaft, (v, c) => c.setRGB(0.55, 0.38, 0.2)));
  const tip = new THREE.ConeGeometry(0.016, 0.08, 7); tip.rotateZ(1.2); tip.translate(0.26, -0.13, 0);
  pparts.push(colorize(tip, (v, c) => { c.setRGB(0.7, 0.58, 0.38); if (v.x > 0.28) c.setRGB(0.12, 0.12, 0.14); }));
  const pencil = new THREE.Mesh(mergeC(pparts), mats.wood);
  pencil.position.set(0.02, -0.04, 0.03); g.add(pencil);
  g.rotation.z = -0.08;
  return { group: g, flap, canvas, tex, pencil };
}


function makeItem(spec, mats, quote, images) {
  const shell = makeFrameShell(spec, mats);
  const holder = new THREE.Group(); holder.position.z = 0.05; shell.frame.add(holder);
  let extra = {};
  if (spec.id === 'hub') { const o = makeLamp(mats); holder.add(o.group); extra = o; }
  else if (spec.id === 'story') { const o = makeCar(mats); holder.add(o.group); extra = o; }
  else if (spec.id === 'gallery') { const o = makeCube(mats, images); holder.add(o.group); extra = o; }
  else if (spec.id === 'jungle') { const o = makeLeaf(mats); holder.add(o.group); extra = o; }
  else { const o = makeLetter(mats, quote); holder.add(o.group); extra = o; }
  return { spec, root: shell.root, frame: shell.frame, wash: shell.wash, item: holder, rng: mulberry32(spec.seed * 99), open: 0, want: 0, here: false, ...extra };
}

export const TOAD_CSS = `
  #toad-nav { position: fixed; top: env(safe-area-inset-top, 0px); left: env(safe-area-inset-left, 0px); right: env(safe-area-inset-right, 0px);
    height: 150px; z-index: 4; pointer-events: none; opacity: 0; transition: opacity .8s ease; }
  #toad-nav.on { opacity: 1; }
  #toad-nav .row { position: relative; display: flex; justify-content: center; align-items: stretch; height: 100%; max-width: 640px; margin: 0 auto; padding: 0 10px; box-sizing: border-box; }
  #toad-nav canvas { position: absolute; left: 0; right: 0; top: 0; width: 100%; height: calc(100% - 36px); display: block; pointer-events: none; }
  #toad-nav .toad { flex: 1 1 0; min-width: 0; max-width: 140px; margin: 0; padding: 0 3px 6px; border: 0; background: none; color: inherit;
    pointer-events: auto; cursor: pointer; display: flex; flex-direction: column; justify-content: flex-end; align-items: center;
    -webkit-tap-highlight-color: transparent; font: inherit; }
  #toad-nav .toad:focus { outline: none; }
  #toad-nav .toad:focus-visible .name { text-shadow: 0 0 10px rgba(255,200,130,.85), 0 1px 4px rgba(0,0,0,.8); letter-spacing: .16em; }
  #toad-nav .name { font-family: 'Special Elite', monospace; font-size: 11px; letter-spacing: .12em; text-transform: lowercase;
    color: rgba(235,225,205,.88); text-shadow: 0 1px 6px rgba(0,0,0,.85); line-height: 1.2; text-align: center; pointer-events: none; }
  #toad-nav .dest { font-family: 'Special Elite', monospace; font-size: 10px; letter-spacing: .08em; text-transform: lowercase;
    color: rgba(243,226,176,.95); text-shadow: 0 1px 8px rgba(0,0,0,.9); line-height: 1.15; text-align: center; min-height: 1.15em;
    opacity: 0; max-height: 0; overflow: hidden; transform: translateY(-2px); transition: opacity .25s ease, transform .25s ease, max-height .2s ease; pointer-events: none; }
  #toad-nav .toad.open .dest, #toad-nav .toad.here .dest { max-height: 4.2em; transform: none; }
  #toad-nav .toad.open .dest { opacity: .95; }
  #toad-nav .toad.here .name { color: rgba(255,236,200,.98); }
  #toad-nav .toad.here .dest { opacity: .6; } /* dest stays faintly visible, so "here" reads without a badge */
  #toad-nav .toad.here.open .dest { opacity: .95; }
  #toad-nav .quote { position: absolute; right: max(12px, env(safe-area-inset-right, 0px)); top: 128px; width: min(340px, 70vw);
    font-family: 'Caveat', cursive; font-size: 20px; line-height: 1.25; color: #f0d8c0; text-align: right;
    text-shadow: 0 1px 8px rgba(8,2,6,.9), 0 0 16px rgba(80,20,40,.5); pointer-events: none; opacity: 0; transition: opacity .35s ease;
    max-height: 7.5em; overflow: hidden; }
  #toad-nav .quote.on { opacity: 1; }
  #toad-nav .sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); border: 0; }
  @media (max-width: 500px) {
    #toad-nav { height: 128px; }
    #toad-nav canvas { height: calc(100% - 34px); }
    #toad-nav .name { font-size: 10px; letter-spacing: .08em; }
    #toad-nav .dest { font-size: 9px; }
    #toad-nav .quote { top: 108px; font-size: 17px; width: min(280px, 78vw); }
  }
  @media (prefers-reduced-motion: reduce) {
    #toad-nav, #toad-nav .dest, #toad-nav .quote { transition: none; }
  }
`;

export class ToadNav {
  constructor({ quality, onTravel }) {
    this.onTravel = onTravel;
    this.mobile = !!quality?.mobile;
    this.reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.visible = false;
    this.busy = false;
    this.realm = null;
    this.t = 0;
    this.dirty = true;
    this.lastDraw = -1;
    this.quote = randomQuote();
    this.mats = makeShared();

    const style = document.createElement('style'); style.textContent = TOAD_CSS; document.head.appendChild(style);
    const el = this.el = document.createElement('div'); el.id = 'toad-nav'; el.setAttribute('hidden', '');
    el.innerHTML = `<div class="row" role="navigation" aria-label="Directory"><canvas aria-hidden="true"></canvas></div>
      <p class="quote" hidden></p>
      <ul class="sr" id="toad-list"></ul>`;
    document.body.appendChild(el);
    this.row = el.querySelector('.row');
    this.canvas = el.querySelector('canvas');
    this.quoteEl = el.querySelector('.quote');
    this.listEl = el.querySelector('#toad-list');

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 2.8, 0.1, 20);
    this.camera.position.set(0, 0.08, 3.6);
    this.camera.lookAt(0, 0.02, 0);
    this.scene.add(new THREE.HemisphereLight(0xf0e0c8, 0x1a100c, 0.7));
    const key = new THREE.DirectionalLight(0xffe6c8, 1.25); key.position.set(-0.6, 2.2, 5.6); this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xc8b49a, 0.28); fill.position.set(3.4, 0.4, 2.4); this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffd0a0, 0.18); rim.position.set(-2.5, 0.6, -2.2); this.scene.add(rim);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: false, powerPreference: 'low-power', stencil: false, premultipliedAlpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.35;
    this.renderer.info.autoReset = true;

    this.items = TOADS.map((spec, i) => {
      const it = makeItem(spec, this.mats, this.quote, null);
      it.root.position.set((i - (TOADS.length - 1) / 2) * SPACING, 0, 0);
      this.scene.add(it.root);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toad';
      btn.dataset.id = spec.id;
      btn.innerHTML = `<span class="name">${spec.name}</span><span class="dest">${spec.dest}</span>`;
      btn.setAttribute('aria-label', this._label(spec, false));
      btn.setAttribute('aria-expanded', 'false');
      btn.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') this.open(spec.id); });
      btn.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch' && document.activeElement !== btn) this.close(spec.id); });
      btn.addEventListener('focus', () => this.open(spec.id));
      btn.addEventListener('blur', () => this.close(spec.id));
      btn.addEventListener('click', (e) => { e.preventDefault(); this.activate(spec.id); });
      btn.addEventListener('touchstart', (e) => { e.stopPropagation(); }, { passive: true });
      btn.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); this.activate(spec.id); }, { passive: false });
      btn.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
      this.row.appendChild(btn);
      const li = document.createElement('li');
      li.textContent = spec.travel === false ? `${spec.name}: ${spec.destFull || spec.dest} (opens a quote)` : `${spec.name}: ${spec.dest}`;
      this.listEl.appendChild(li);
      it.btn = btn;
      return it;
    });

    this._onDocDown = (e) => { if (!this.el.contains(e.target)) this.closeAll(); };
    this._onKey = (e) => { if (e.key === 'Escape') this.closeAll(); };
    document.addEventListener('pointerdown', this._onDocDown, true);
    document.addEventListener('keydown', this._onKey);
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
    this._setQuote(this.quote, false);
    this.renderer.compile(this.scene, this.camera);
    this.setRealm('hub');
    this.render(true);
    this._loadPhotos();
    if (document.fonts?.ready) document.fonts.ready.then(() => { this._setQuote(this.quote, this.quoteEl.classList.contains('on')); this.render(true); });
  }

  _loadPhotos() {
    const files = ['ig-01.jpg', 'ig-02.jpg', 'ig-03.jpg', 'ig-04.jpg', 'ig-05.jpg', 'ig-06.jpg', 'ig-07.jpg', 'ig-08.jpg', 'ig-09.jpg'];
    const load = (src) => new Promise((res) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
    Promise.all(files.map((f) => load('./gallery/' + f))).then((imgs) => {
      const ok = imgs.filter(Boolean); if (!ok.length) return;
      const cube = this.items.find((t) => t.spec.id === 'gallery'); if (!cube?.canvas) return;
      paintCubeAtlas(cube.canvas, ok); cube.tex.needsUpdate = true; this.dirty = true;
    });
  }

  _label(spec, open) {
    const dest = spec.destFull || spec.dest;
    if (spec.id === 'quotes') return open ? `${spec.name}. ${dest}. ${this.quote}` : `${spec.name}. ${dest}. Opens a quote.`;
    return open ? `${spec.name}. ${dest}. Travel there.` : `${spec.name}. ${dest}.`;
  }

  _setQuote(text, reveal) {
    this.quote = text;
    const w = this.items.find((t) => t.spec.id === 'quotes');
    if (w?.canvas) {
      paintLetter(w.canvas, text);
      w.tex.needsUpdate = true;
      w.btn?.setAttribute('aria-label', this._label(w.spec, w.want > 0.5));
    }
    this.quoteEl.textContent = text;
    this.quoteEl.hidden = !reveal;
    this.quoteEl.classList.toggle('on', !!reveal);
    this.dirty = true;
  }

  resize() {
    const r = this.row.getBoundingClientRect();
    const band = this.mobile ? 34 : 36;
    const w = Math.max(2, Math.floor(r.width) || innerWidth);
    const h = Math.max(2, Math.floor((r.height || 150) - band));
    const pr = this.mobile ? 1 : Math.min(1.25, devicePixelRatio || 1);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // fit the five frames to the button row's width, so each name sits under its frame
    const needW = SPACING * (TOADS.length - 1) + 1.05;
    const visH = (needW / this.camera.aspect) * 1.04;
    const dist = this.camera.position.distanceTo(new THREE.Vector3(0, 0.02, 0));
    this.camera.fov = 2 * Math.atan(visH / (2 * dist)) * 180 / Math.PI;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  show() {
    if (this.visible) return;
    this.visible = true;
    this.el.removeAttribute('hidden');
    this.el.classList.add('on');
    this.resize();
    this.dirty = true;
    this.render(true);
  }

  /** the cemetery has no directory (the frames appear once you are underground) */
  hide() {
    if (!this.visible) return;
    this.visible = false;
    this.closeAll();
    this.el.classList.remove('on');
    this.el.setAttribute('hidden', '');
  }

  setBusy(v) { this.busy = !!v; }
  setRealm(r) {
    if (r === this.realm) return;
    this.realm = r;
    // Works shares Mortimer with the Motors lot. Encounters has no slot, so none is "here".
    const hereId = r === 'works' ? 'story' : r === 'encounters' ? null : r;
    for (const t of this.items) {
      t.here = hereId != null && t.spec.id === hereId;
      t.btn.classList.toggle('here', t.here);
    }
    this.dirty = true;
  }

  item(id) { return this.items.find((t) => t.spec.id === id); }

  open(id) {
    const t = this.item(id); if (!t) return;
    if (t.spec.id === 'quotes' && t.want < 0.5) this._setQuote(this.quote || randomQuote(), true);
    t.want = 1;
    t.btn.classList.add('open');
    t.btn.setAttribute('aria-expanded', 'true');
    t.btn.setAttribute('aria-label', this._label(t.spec, true));
    this.dirty = true;
  }

  close(id) {
    const t = this.item(id); if (!t) return;
    t.want = 0;
    t.btn.classList.remove('open');
    t.btn.setAttribute('aria-expanded', 'false');
    t.btn.setAttribute('aria-label', this._label(t.spec, false));
    if (t.spec.id === 'quotes') { this.quoteEl.classList.remove('on'); this.quoteEl.hidden = true; }
    this.dirty = true;
  }

  closeAll() { for (const t of this.items) this.close(t.spec.id); }

  /** first activation opens; a second on an already-open frame travels (or draws a new quote). */
  activate(id) {
    const t = this.item(id); if (!t) return;
    const opened = t.want > 0.5 || t.open > 0.55;
    if (!opened) { this.open(id); return; }
    if (t.spec.travel === false) {
      this._setQuote(randomQuote(this.quote), true);
      return;
    }
    if (this.busy) return;
    this.onTravel?.(id);
    this.closeAll();
  }

  update(dt, ctx = {}) {
    if (ctx.busy != null) this.busy = !!ctx.busy;
    if (ctx.realm) this.setRealm(ctx.realm);
    this.t += dt;
    const t = this.t;
    let moving = false;
    const speed = this.reduced ? 40 : 8;
    for (const c of this.items) {
      const prev = c.open;
      c.open += (c.want - c.open) * Math.min(1, dt * speed);
      if (this.reduced) c.open = c.want;
      if (Math.abs(c.open - prev) > 0.001 || c.want > 0.01) moving = true;
      const k = c.open;
      // the frame presents itself: a little closer, a slight nod; the object stays in its designed pose
      c.root.position.z = k * 0.16;
      c.frame.rotation.x = -0.02 - k * 0.08;
      c.item.position.z = 0.05 + k * 0.07;
      c.item.position.y = k * 0.02;
      if (c.flap) { c.flap.rotation.x = k * Math.PI; c.flap.position.z = 0.003 - k * 0.03; c.flap.visible = k < 0.85; }
      if (c.pencil) { c.pencil.position.set(0.02 + k * 0.06, -0.12 * k - 0.04, 0.04); c.pencil.rotation.z = k * 0.12; }
      if (c.flame) { const flick = Math.sin(t * 11 + c.spec.seed); c.flame.scale.set(0.7, 1.55 + flick * 0.2, 0.7); c.flame.material.color.setRGB(1.55 + flick * 0.1, 0.5 + flick * 0.06, 0.1); moving = true; }
      if (c.wash) {
        const here = c.here ? 0.32 : 0;
        c.wash.material.opacity = here + k * 0.06;
        if (c.here || k > 0.01) moving = true;
      }
    }
    if (moving) this.dirty = true;
  }

  /** draw if something changed, or at a low idle rate, or when `force`d (screenshots). */
  render(force = false) {
    if (!this.visible && !force) return;
    const now = performance.now();
    const idleOk = now - this.lastDraw > (this.mobile ? 90 : 70);
    if (!force && !this.dirty && !idleOk) return;
    this.renderer.render(this.scene, this.camera);
    this.lastDraw = now;
    this.dirty = false;
  }

  info() {
    const i = this.renderer.info.render;
    return { calls: i.calls, tris: i.triangles };
  }
}
