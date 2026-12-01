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

function nextQuote(except) {
  let q = randomQuote(except), n = 0;
  while (/occasional squiggles/i.test(q) && n++ < 10) q = randomQuote(q);
  return q;
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Six slots (ids, names, destinations, travel). The sculptures use the toad colours
// only as a quiet accent on each frame's wood.
export const TOADS = [
  { id: 'hub', name: 'Gloria', dest: 'Hub', color: 0x58702a, seed: 1 },
  { id: 'story', name: 'Mortimer', dest: 'Keatland Motors', color: 0x6a3a5a, seed: 2 },
  { id: 'gallery', name: 'Dot', dest: 'Gallery', color: 0x3a6a72, seed: 3 },
  { id: 'jungle', name: 'Big Rhonda', dest: 'Jungle', color: 0x5a4630, seed: 4 },
  { id: 'encounters', name: 'Myrtle', dest: 'Encounters', color: 0x4a5a28, seed: 6 },
  { id: 'quotes', name: 'Wendell', dest: 'Letters', destFull: 'Letters & Occasional Squiggles', color: 0x4a4a62, seed: 5, travel: false },
];

const SPACING = 0.98;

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
function frameRing(hw, hh, thick, r, depth, seed, amp = 0.07, bottomFlare = 1) {
  const rng = mulberry32(seed);
  const ring = (outW, outH, rad, a) => {
    const shape = new THREE.Shape();
    const pts = [];
    const corner = (cx, cy, a0, a1) => {
      const n = 8;
      for (let i = 0; i <= n; i++) {
        const t = i / n, ang = a0 + (a1 - a0) * t;
        const j = 1 + (rng() - 0.5) * 2 * a;
        const y = (cy + Math.sin(ang) * rad * j) * (cy + Math.sin(ang) * rad < 0 ? bottomFlare : 1);
        pts.push(new THREE.Vector2(cx + Math.cos(ang) * rad * j, y));
      }
    };
    const side = (x0, y0, x1, y1, n = 8) => {
      for (let i = 1; i < n; i++) {
        const t = i / n, nx = -(y1 - y0), ny = (x1 - x0), L = Math.hypot(nx, ny) || 1;
        const j = (rng() - 0.5) * a * 2.8 + 0.35 * a * Math.sin(t * 9 + seed);
        let x = x0 + (x1 - x0) * t + (nx / L) * j, y = y0 + (y1 - y0) * t + (ny / L) * j;
        if (y < 0) { y *= bottomFlare; x *= 1 + (bottomFlare - 1) * 0.4; }
        pts.push(new THREE.Vector2(x, y));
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
  const inner = ring(hw - thick, hh - thick, Math.max(0.04, r - thick * 0.45), amp * 0.7);
  outer.holes.push(inner);
  const g = new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.02, bevelSegments: 3, curveSegments: 1 });
  g.translate(0, 0, -depth / 2);
  { const p = g.attributes.position; for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const chip = (fbm3(x * 14, y * 14, seed, 2) > 0.78 && Math.hypot(x / hw, y / hh) > 0.95) ? -0.012 : 0;
    p.setXYZ(i, x + 0.01 * Math.sin(y * 6.5 + seed) + chip * Math.sign(x || 1), y + 0.008 * Math.sin(x * 5.2 + seed * 2), z + 0.01 * fbm3(x * 7, y * 7, seed, 2));
  } }
  g.computeVertexNormals();
  { const uv = g.attributes.uv, p = g.attributes.position; if (uv) for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.atan2(p.getY(i), p.getX(i)) / Math.PI) * 2.4, p.getZ(i) * 8 + Math.hypot(p.getX(i), p.getY(i)) * 0.5); }
  return prep(g);
}

function woodMap() {
  const rng = mulberry32(19);
  return canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#4a2e18'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const n = 0.5 + 0.5 * Math.sin(y * 0.21 + Math.sin(y * 0.07) * 2);
      c.fillStyle = `rgba(${80 + n * 55 | 0},${48 + n * 30 | 0},${24 + n * 12 | 0},${0.4 + n * 0.28})`;
      c.fillRect(0, y, w, 1);
      if (y % 3 === 0) { c.fillStyle = `rgba(30,16,8,${0.1 + rng() * 0.14})`; c.fillRect(0, y, w, 1); }
    }
    for (let i = 0; i < 22; i++) {
      const x = rng() * w, y = rng() * h;
      c.strokeStyle = `rgba(40,22,10,${0.18 + rng() * 0.35})`; c.lineWidth = 1 + rng() * 2.4;
      c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 10; k++) c.lineTo(x + (rng() - 0.4) * 55, y + k * 10 + (rng() - 0.5) * 8);
      c.stroke();
    }
    for (let i = 0; i < 9; i++) {
      const x = rng() * w, y = rng() * h, r = 4 + rng() * 12;
      const g = c.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, 'rgba(40,24,12,0.75)'); g.addColorStop(1, 'rgba(40,24,12,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    }
    c.globalCompositeOperation = 'screen';
    c.fillStyle = 'rgba(180,150,110,0.08)'; c.fillRect(0, 0, w, h);
  }, { repeat: [2, 2] });
}

function backMap() {
  // stained wood panel the object sits on — mid, warm, with grain, not a void
  const rng = mulberry32(8);
  return canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#5a4630'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const n = 0.5 + 0.5 * Math.sin(y * 0.18 + Math.sin(y * 0.05) * 2.2);
      c.fillStyle = `rgba(${90 + n * 40 | 0},${64 + n * 28 | 0},${36 + n * 16 | 0},${0.45})`;
      c.fillRect(0, y, w, 1);
    }
    for (let i = 0; i < 30; i++) {
      c.strokeStyle = `rgba(40,28,16,${0.12 + rng() * 0.2})`; c.lineWidth = 1 + rng() * 1.8;
      const x = rng() * w; c.beginPath(); c.moveTo(x, 0);
      for (let y = 0; y < h; y += 8) c.lineTo(x + Math.sin(y * 0.1 + i) * 6, y);
      c.stroke();
    }
    // soft vignette so the object has a little well of shadow at the edges
    const g = c.createRadialGradient(w / 2, h / 2, w * 0.15, w / 2, h / 2, w * 0.7);
    g.addColorStop(0, 'rgba(255,230,180,0.07)'); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.28)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
}

function paintLetter(canvas, text, { cover = false } = {}) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = '#ead8b6'; ctx.fillRect(0, 0, w, h);
  const rng = mulberry32(((text || '') + (cover ? 'c' : 'i')).length * 17 + 9);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(${140 + rng() * 40},${90 + rng() * 30},40,${0.05 + rng() * 0.1})`;
    ctx.beginPath(); ctx.ellipse(rng() * w, rng() * h, 8 + rng() * 30, 4 + rng() * 16, rng() * 3, 0, 7); ctx.fill();
  }
  for (let i = 0; i < 500; i++) { ctx.fillStyle = `rgba(80,50,20,${0.05 + rng() * 0.07})`; ctx.fillRect(rng() * w, rng() * h, 1, 1); }
  // deckle
  ctx.strokeStyle = 'rgba(90,60,30,0.28)'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, w - 8, h - 8);
  if (cover) {
    // a faint crease and a tiny stain — no text on the outside
    ctx.strokeStyle = 'rgba(80,50,25,0.18)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(w * 0.08, 0); ctx.lineTo(w * 0.1, h); ctx.stroke();
    return;
  }
  ctx.fillStyle = '#1a1008';
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.font = '700 96px Caveat, cursive';
  const lines = wrapLines(ctx, text || '', w * 0.82, 5);
  const lh = 118, y0 = 36;
  lines.forEach((ln, i) => {
    ctx.save();
    ctx.translate(w * 0.09 + (rng() - 0.5) * 6, y0 + i * lh);
    ctx.rotate((rng() - 0.5) * 0.025);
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

function roundedCube(s, r = 0.055, seg = 6) {
  const g = new THREE.BoxGeometry(s, s, s, seg, seg, seg);
  const p = g.attributes.position, h = s / 2, inner = h - r;
  const v = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(THREE.MathUtils.clamp(v.x, -inner, inner), THREE.MathUtils.clamp(v.y, -inner, inner), THREE.MathUtils.clamp(v.z, -inner, inner));
    d.subVectors(v, c);
    if (d.lengthSq() > 1e-8) { d.setLength(r); p.setXYZ(i, c.x + d.x, c.y + d.y, c.z + d.z); }
  }
  g.computeVertexNormals();
  return prep(g);
}

function makeShared() {
  const wood = new THREE.MeshStandardMaterial({ map: woodMap(), roughness: 0.86, metalness: 0.04, vertexColors: true });
  const bronze = new THREE.MeshStandardMaterial({ color: 0x8a6a38, roughness: 0.38, metalness: 0.78, vertexColors: true });
  const felt = new THREE.MeshStandardMaterial({ map: backMap(), roughness: 0.92, metalness: 0.02, color: 0xffffff });
  const paint = new THREE.MeshStandardMaterial({ color: 0x8a4040, roughness: 0.5, metalness: 0.28 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.92, metalness: 0.05 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x8aa0b0, roughness: 0.08, metalness: 0.65, transparent: true, opacity: 0.42, depthWrite: false });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd0ccc0, roughness: 0.25, metalness: 0.92 });
  const paper = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0 });
  const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 0.7, 0.15), toneMapped: false, side: THREE.DoubleSide });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const halo = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.45, 0.1), transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  return { wood, bronze, felt, paint, rubber, glass, chrome, paper, flame, glow, halo };
}

function makeFrameShell(spec, mats) {
  const rng = mulberry32(spec.seed * 17);
  const root = new THREE.Group();
  const frame = new THREE.Group(); root.add(frame);
  const hw = 0.44 + rng() * 0.04, hh = 0.50 + rng() * 0.05, thick = 0.085 + rng() * 0.025, r = 0.075 + rng() * 0.03;
  const amp = 0.032 + rng() * 0.022, flare = 1 + rng() * 0.05;
  const ring = frameRing(hw, hh, thick, r, 0.11 + rng() * 0.03, spec.seed * 3, amp, flare);
  const accent = new THREE.Color(spec.color);
  // each frame has its own wood: walnut, oak, mahogany, green-grey, darker
  const tones = [new THREE.Color(0x6a3e22), new THREE.Color(0x7a5a34), new THREE.Color(0x4a2a1c), new THREE.Color(0x4a4a32), new THREE.Color(0x5a3820), new THREE.Color(0x3e4a28)];
  const tone = tones[(spec.seed - 1) % tones.length];
  colorize(ring, (v, c) => {
    const k = 0.7 + 0.35 * (fbm3(v.x * 5, v.y * 5, spec.seed, 2) * 0.5 + 0.5);
    c.copy(tone).multiplyScalar(k);
    if (Math.hypot(v.x / hw, v.y / hh) > 0.92) c.lerp(new THREE.Color(0.62, 0.52, 0.36), 0.3);
    c.lerp(accent, 0.06);
  });
  frame.add(new THREE.Mesh(ring, mats.wood));
  const lip = frameRing(hw - thick * 0.7, hh - thick * 0.7, 0.024, Math.max(0.03, r - 0.05), 0.12, spec.seed * 5 + 1, amp * 0.5, flare);
  colorize(lip, (v, c) => { const k = 0.65 + 0.4 * (0.5 + 0.5 * Math.sin(v.x * 18 + v.y * 15)); c.setRGB(k * 0.95, k * 0.78, k * 0.42); });
  frame.add(new THREE.Mesh(lip, mats.bronze));
  const nailG = new THREE.SphereGeometry(0.02, 6, 5); nailG.scale(1, 1, 0.5);
  const nails = [];
  const inset = thick * 0.45;
  for (const [x, y] of [[hw - inset, hh - inset], [-(hw - inset), hh - inset], [hw - inset, -(hh - inset)], [-(hw - inset), -(hh - inset)]]) {
    const n = nailG.clone(); n.translate(x + (rng() - 0.5) * 0.03, y + (rng() - 0.5) * 0.03, 0.062);
    nails.push(n);
  }
  frame.add(new THREE.Mesh(mergeC(nails.map((g) => colorize(g, (v, c) => c.setRGB(0.55, 0.42, 0.24)))), mats.bronze));
  // stained-wood well, slightly recessed, with a little depth so the object sits on it
  const iw = (hw - thick) * 2 - 0.01, ih = (hh - thick) * 2 - 0.01;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(iw, ih), mats.felt);
  back.position.z = -0.028; frame.add(back);
  const well = new THREE.Mesh(new THREE.BoxGeometry(iw, ih, 0.04), mats.felt);
  well.position.z = -0.05; frame.add(well);
  const wash = new THREE.Mesh(new THREE.PlaneGeometry(iw * 0.96, ih * 0.96), mats.glow.clone());
  wash.position.z = -0.02; frame.add(wash);
  frame.rotation.z = (rng() - 0.5) * 0.07;
  frame.rotation.y = (rng() - 0.5) * 0.05;
  return { root, frame, wash, hw, hh, thick, opening: { w: iw, h: ih } };
}

function makeLamp(mats) {
  // An open oil lamp: a shallow brass dish of oil, a wick, a teardrop flame and a hoop.
  // No tall stem — that read as a mushroom / doorknob.
  const g = new THREE.Group();
  const brass = mats.bronze;
  // a very short foot, just enough to sit on the backing
  const foot = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.09, 0.0), new THREE.Vector2(0.08, 0.025), new THREE.Vector2(0.05, 0.03),
  ], 16);
  colorize(foot, (v, c) => c.setRGB(0.78, 0.58, 0.28));
  g.add(new THREE.Mesh(prep(foot), brass));
  // shallow wide dish
  const dish = new THREE.LatheGeometry([
    new THREE.Vector2(0.05, 0.03),
    new THREE.Vector2(0.20, 0.035),
    new THREE.Vector2(0.24, 0.06),
    new THREE.Vector2(0.245, 0.10),
    new THREE.Vector2(0.22, 0.13),   // rim
    new THREE.Vector2(0.195, 0.115), // inner curl
  ], 24);
  colorize(dish, (v, c) => c.setRGB(0.92, 0.7, 0.34));
  g.add(new THREE.Mesh(prep(dish), brass));
  // dark inner wall so the oil has a well
  const well = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.04), new THREE.Vector2(0.185, 0.04), new THREE.Vector2(0.195, 0.09), new THREE.Vector2(0.18, 0.11),
  ], 20);
  g.add(new THREE.Mesh(prep(well), new THREE.MeshStandardMaterial({ color: 0x2a1408, roughness: 0.55, metalness: 0.15 })));
  // glowing oil, filling the dish — this has to read
  const oil = new THREE.Mesh(new THREE.CircleGeometry(0.175, 24), new THREE.MeshStandardMaterial({
    color: 0xffb030, roughness: 0.12, metalness: 0.25, emissive: 0xff8a18, emissiveIntensity: 1.35,
  }));
  oil.rotation.x = -Math.PI / 2; oil.position.y = 0.09; g.add(oil);
  // wick standing in the oil
  const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.07, 6), new THREE.MeshStandardMaterial({ color: 0x3a2a14, roughness: 0.95 }));
  wick.position.y = 0.125; g.add(wick);
  // teardrop flame
  const flameG = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, 0.0), new THREE.Vector2(0.032, 0.012), new THREE.Vector2(0.042, 0.045),
    new THREE.Vector2(0.03, 0.1), new THREE.Vector2(0.014, 0.17), new THREE.Vector2(0.0, 0.24),
  ], 12);
  const flame = new THREE.Mesh(prep(flameG), mats.flame.clone());
  flame.position.y = 0.16; g.add(flame);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), mats.halo.clone());
  halo.position.set(0, 0.22, 0.04); g.add(halo);
  // hoop handle off the rim, a full-looking loop in 3/4
  const hoop = new THREE.TorusGeometry(0.09, 0.015, 8, 22);
  hoop.rotateY(Math.PI / 2);
  const hoopM = new THREE.Mesh(prep(hoop), brass);
  hoopM.position.set(0.24, 0.1, 0.0); hoopM.rotation.z = 0.15; g.add(hoopM);
  const lampLight = new THREE.PointLight(0xff9a40, 0.75, 1.2, 1.4);
  lampLight.position.set(0, 0.2, 0.06); g.add(lampLight);
  // slightly above, 3/4, so the oil surface, wick, flame and hoop all show; fill the opening
  g.rotation.set(0.48, 0.55, 0.04);
  g.position.set(0.0, -0.14, 0.08);
  g.scale.setScalar(1.35);
  return { group: g, flame, halo, lampLight };
}

function makeCar(mats) {
  // Closely follows the in-world sedan in src/story/hubEntrance.js (same silhouette,
  // greenhouse, wheels, chrome, open driver's door), scaled to sit in the frame.
  const g = new THREE.Group();
  const S = 0.22;
  const side = new THREE.Shape();
  side.moveTo(-2.35 * S, 0.32 * S); side.lineTo(2.3 * S, 0.32 * S); side.quadraticCurveTo(2.42 * S, 0.36 * S, 2.42 * S, 0.55 * S);
  side.lineTo(2.38 * S, 0.82 * S); side.quadraticCurveTo(2.2 * S, 0.9 * S, 1.3 * S, 0.92 * S); side.lineTo(-1.6 * S, 0.94 * S);
  side.quadraticCurveTo(-2.3 * S, 0.94 * S, -2.4 * S, 0.85 * S); side.lineTo(-2.42 * S, 0.5 * S); side.quadraticCurveTo(-2.42 * S, 0.34 * S, -2.35 * S, 0.32 * S);
  const body = new THREE.ExtrudeGeometry(side, { depth: 1.76 * S, bevelEnabled: true, bevelThickness: 0.05 * S, bevelSize: 0.05 * S, bevelSegments: 2 });
  body.translate(0, 0, -0.88 * S); body.rotateY(-Math.PI / 2);
  g.add(new THREE.Mesh(prep(body), mats.paint));
  const cab = new THREE.Shape(); cab.moveTo(-1.45 * S, 0); cab.lineTo(1.0 * S, 0); cab.lineTo(0.35 * S, 0.5 * S); cab.lineTo(-0.95 * S, 0.52 * S); cab.lineTo(-1.45 * S, 0);
  const cabG = new THREE.ExtrudeGeometry(cab, { depth: 1.52 * S, bevelEnabled: true, bevelThickness: 0.04 * S, bevelSize: 0.04 * S, bevelSegments: 2 });
  cabG.translate(0, 0, -0.76 * S); cabG.rotateY(-Math.PI / 2);
  const cabM = new THREE.Mesh(prep(cabG), mats.glass); cabM.position.y = 0.94 * S; g.add(cabM);
  const roof = new THREE.BoxGeometry(1.5 * S, 0.05 * S, 1.25 * S); roof.translate(0, 1.47 * S, -0.3 * S);
  g.add(new THREE.Mesh(roof, mats.paint));
  // pillars
  for (const sx of [-0.77, 0.77]) {
    const a = new THREE.BoxGeometry(0.06 * S, 0.62 * S, 0.08 * S); a.translate(sx * S, 1.2 * S, 0.68 * S); a.rotateX(-0.9);
    const c = new THREE.BoxGeometry(0.06 * S, 0.58 * S, 0.08 * S); c.translate(sx * S, 1.2 * S, -1.2 * S); c.rotateX(0.75);
    const b = new THREE.BoxGeometry(0.05 * S, 0.5 * S, 0.06 * S); b.translate(sx * S, 1.2 * S, -0.25 * S);
    g.add(new THREE.Mesh(mergeC([a, c, b]), mats.paint));
  }
  const rubParts = [], chrParts = [];
  for (const [x, z] of [[-0.8, 1.45], [0.8, 1.45], [-0.8, -1.45], [0.8, -1.45]]) {
    const w = new THREE.CylinderGeometry(0.33 * S, 0.33 * S, 0.24 * S, 14); w.rotateZ(Math.PI / 2); w.translate(x * S, 0.33 * S, z * S); rubParts.push(w);
    const h = new THREE.CylinderGeometry(0.17 * S, 0.17 * S, 0.25 * S, 10); h.rotateZ(Math.PI / 2); h.translate(x * S, 0.33 * S, z * S); chrParts.push(h);
  }
  const bump = new THREE.BoxGeometry(1.86 * S, 0.16 * S, 0.12 * S);
  chrParts.push(bump.clone().translate(0, 0.45 * S, 2.45 * S), bump.clone().translate(0, 0.45 * S, -2.45 * S));
  g.add(new THREE.Mesh(mergeC(rubParts), mats.rubber));
  g.add(new THREE.Mesh(mergeC(chrParts), mats.chrome));
  const lit = new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xfff0c0, emissiveIntensity: 0.55, roughness: 0.4 });
  const light = new THREE.BoxGeometry(0.32 * S, 0.14 * S, 0.04 * S);
  g.add(new THREE.Mesh(mergeC([light.clone().translate(-0.68 * S, 0.7 * S, 2.43 * S), light.clone().translate(0.68 * S, 0.7 * S, 2.43 * S)]), lit));
  // driver's door, open (same habit as the lot car), hinged at its front edge on +X.
  // Negative yaw swings the panel OUT of the body; the previous +1.25 folded it inward
  // and a +0.88 body yaw hid that side from the overlay camera.
  const doorHinge = new THREE.Group(); doorHinge.position.set(0.92 * S, 0, 0.55 * S); doorHinge.rotation.y = -1.05;
  doorHinge.add(new THREE.Mesh(new THREE.BoxGeometry(0.07 * S, 0.6 * S, 1.05 * S).translate(0, 0.62 * S, -0.53 * S), mats.paint));
  doorHinge.add(new THREE.Mesh(new THREE.BoxGeometry(0.03 * S, 0.44 * S, 0.9 * S).translate(0, 1.15 * S, -0.5 * S), mats.glass));
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04 * S, 0.06 * S, 0.16 * S).translate(0.06 * S, 0.72 * S, -0.85 * S), mats.chrome);
  doorHinge.add(handle);
  g.add(doorHinge);
  // modest front 3/4 from the open-door side: enough yaw to see the swung door, not so much that it flattens into a side slab
  g.rotation.set(0.3, -0.62, 0.04);
  g.position.set(0.10, -0.14, 0.1);
  g.scale.setScalar(0.96);
  return { group: g };
}

function sculptLeaf(w, h, thick, seed) {
  const rng = mulberry32(seed);
  const rows = 28, cols = 14;
  const F = [], B = [], idx = [];
  const mid = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const y = t * h;
    const droop = 0.28 * t * t * h;
    const width = w * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, t * 1.02), 0.82)), 0.88);
    // serrated, ruffled margin — not a smooth ellipse
    const ruffle = 1 + 0.18 * Math.sin(t * 28 + seed) * Math.sin(t * 11 + seed * 2) + 0.12 * Math.sin(t * 52 + seed);
    const serr = 1 + 0.16 * Math.sin(t * Math.PI * 14 + seed * 3);
    const half = Math.max(0.01, width * ruffle * serr * 0.5);
    const tk = thick * (0.25 + 0.9 * Math.sin(Math.PI * t)) * (1 - t * 0.45) + 0.005;
    mid.push(V(0, y - droop * 0.25, -droop));
    for (let j = 0; j <= cols; j++) {
      const s = j / cols * 2 - 1;
      const edge = Math.abs(s);
      const cup = 0.22 * (1 - s * s) * Math.sin(Math.PI * t) * w;
      const jag = (edge > 0.72) ? 0.035 * Math.sin((t * 22 + s * 9 + seed) * 3.1) * w : 0;
      const x = s * half + jag;
      const z = -droop + cup + (edge > 0.8 ? 0.02 * Math.sin(t * 30 + s * 7) : 0);
      const tkNow = tk * (0.35 + 0.65 * (1 - edge * edge)); // thin at the margin, thick near the midrib
      const nx = s * 0.5, ny = 0.1, nz = 1;
      const L = Math.hypot(nx, ny, nz) || 1;
      F.push(x + nx / L * tkNow, y - droop * 0.25, z + nz / L * tkNow);
      B.push(x - nx / L * tkNow, y - droop * 0.25, z - nz / L * tkNow);
    }
  }
  const col = cols + 1;
  const push = (a, b, c) => idx.push(a, b, c);
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = i * col + j, b = a + 1, c = a + col, d = c + 1;
    push(a, c, b); push(b, c, d);
    const ao = (rows + 1) * col, a2 = ao + a, b2 = ao + b, c2 = ao + c, d2 = ao + d;
    push(a2, b2, c2); push(b2, d2, c2);
  }
  // stitch edges
  const ao = (rows + 1) * col;
  for (let i = 0; i < rows; i++) {
    // left s=-1, right s=1
    const l0 = i * col, l1 = (i + 1) * col, r0 = l0 + cols, r1 = l1 + cols;
    push(l0, ao + l0, l1); push(l1, ao + l0, ao + l1);
    push(r0, r1, ao + r0); push(r1, ao + r1, ao + r0);
  }
  const pos = new Float32Array(F.length + B.length);
  pos.set(F, 0); pos.set(B, F.length);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  colorize(g, (v, c) => {
    const t = Math.max(0, Math.min(1, v.y / h));
    const edge = Math.min(1, Math.abs(v.x) / (w * 0.5 + 0.01));
    c.setRGB(0.08 + t * 0.08, 0.22 + t * 0.2, 0.07 + t * 0.04);
    c.lerp(new THREE.Color(0.22, 0.42, 0.14), 0.3 * (1 - edge));
    if (Math.abs(v.x) < 0.028) c.lerp(new THREE.Color(0.18, 0.28, 0.08), 0.55); // midrib
  });
  return { geo: prep(g), mid };
}

function makeLeaf(mats) {
  const g = new THREE.Group();
  const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.04, side: THREE.DoubleSide });
  const a = sculptLeaf(0.62, 1.05, 0.028, 33);
  const main = new THREE.Mesh(a.geo, leafMat);
  // midrib
  if (a.mid.length > 2) {
    const rib = sweepGeometry(new THREE.CatmullRomCurve3(a.mid), { tubular: 14, radial: 6, radius: (t) => 0.016 * (1 - t * 0.7), capEnd: true });
    colorize(rib, (v, c) => c.setRGB(0.18, 0.24, 0.08));
    main.add(new THREE.Mesh(prep(rib), mats.wood));
    const veins = [];
    for (let i = 3; i < a.mid.length - 2; i += 2) {
      const p0 = a.mid[i], t = i / a.mid.length, half = 0.28 * Math.sin(Math.PI * t);
      for (const s of [-1, 1]) {
        const p1 = V(p0.x + s * half * 0.45, p0.y + 0.04, p0.z + 0.01);
        const p2 = V(p0.x + s * half, p0.y + 0.1, p0.z - 0.01);
        veins.push(sweepGeometry(new THREE.CatmullRomCurve3([p0, p1, p2]), { tubular: 5, radial: 4, radius: (u) => 0.006 * (1 - u), capEnd: true }));
      }
    }
    if (veins.length) { const vg = mergeC(veins.map((g) => colorize(g, (v, c) => c.setRGB(0.16, 0.22, 0.07)))); main.add(new THREE.Mesh(vg, mats.wood)); }
  }
  const stem = sweepGeometry(new THREE.CatmullRomCurve3([V(0, 0.02, 0), V(0.02, -0.12, 0.02), V(0.04, -0.22, 0.04)]), { tubular: 8, radial: 5, radius: (t) => 0.016 * (1 - t * 0.3) });
  colorize(stem, (v, c) => c.setRGB(0.32, 0.36, 0.16));
  main.add(new THREE.Mesh(prep(stem), mats.wood));
  main.rotation.set(-0.35, 0.4, 0.25);
  main.position.set(-0.02, -0.28, 0.04);
  g.add(main);
  // a smaller leaf tucked behind, also sculpted
  const b = sculptLeaf(0.42, 0.75, 0.022, 41);
  const back = new THREE.Mesh(b.geo, leafMat);
  back.rotation.set(-0.25, -0.55, -0.4);
  back.position.set(0.12, -0.18, -0.04);
  g.add(back);
  g.scale.setScalar(1.18);
  return { group: g };
}

function makePencil(mats) {
  const g = new THREE.Group();
  // painted yellow shaft, slightly faceted
  const shaft = new THREE.CylinderGeometry(0.018, 0.018, 0.52, 6);
  const paint = new THREE.MeshStandardMaterial({ color: 0xd4a012, roughness: 0.55, metalness: 0.05 });
  const sh = new THREE.Mesh(shaft, paint); g.add(sh);
  // wood cone + graphite tip
  const wood = new THREE.ConeGeometry(0.018, 0.07, 6); wood.translate(0, 0.295, 0);
  g.add(new THREE.Mesh(wood, new THREE.MeshStandardMaterial({ color: 0xc8a06a, roughness: 0.8 })));
  const tip = new THREE.ConeGeometry(0.006, 0.028, 6); tip.translate(0, 0.34, 0);
  g.add(new THREE.Mesh(tip, new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4, metalness: 0.2 })));
  // ferrule + eraser
  const fer = new THREE.CylinderGeometry(0.019, 0.019, 0.04, 8); fer.translate(0, -0.26, 0);
  g.add(new THREE.Mesh(fer, mats.chrome));
  const er = new THREE.CylinderGeometry(0.017, 0.017, 0.028, 8); er.translate(0, -0.29, 0);
  g.add(new THREE.Mesh(er, new THREE.MeshStandardMaterial({ color: 0xd48a8a, roughness: 0.85 })));
  return g;
}

function makeLetter(mats, quote) {
  const g = new THREE.Group();
  const inCanvas = document.createElement('canvas'); inCanvas.width = 512; inCanvas.height = 640;
  paintLetter(inCanvas, quote, { cover: false });
  const inTex = new THREE.CanvasTexture(inCanvas); inTex.colorSpace = THREE.SRGBColorSpace; inTex.needsUpdate = true;
  const outCanvas = document.createElement('canvas'); outCanvas.width = 512; outCanvas.height = 640;
  paintLetter(outCanvas, '', { cover: true });
  const outTex = new THREE.CanvasTexture(outCanvas); outTex.colorSpace = THREE.SRGBColorSpace;
  const inside = new THREE.MeshStandardMaterial({ map: inTex, roughness: 0.86, metalness: 0, color: 0xffffff });
  const outside = new THREE.MeshStandardMaterial({ map: outTex, roughness: 0.86, metalness: 0, color: 0xffffff });
  // back page (stays, writing faces the camera)
  const back = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.6), inside);
  back.position.set(0.23, 0, -0.006); g.add(back);
  const backOut = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.6), outside);
  backOut.position.set(0.23, 0, -0.014); backOut.rotation.y = Math.PI; g.add(backOut);
  const cover = new THREE.Group(); cover.position.set(0, 0, 0);
  const frontIn = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.6), outside); // inside of the cover is plain, quote lives on the back page
  frontIn.position.set(-0.23, 0, -0.003); cover.add(frontIn);
  const frontOut = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.6), outside);
  frontOut.position.set(-0.23, 0, -0.007); frontOut.rotation.y = Math.PI; cover.add(frontOut);
  cover.rotation.y = Math.PI;
  g.add(cover);
  const pencil = makePencil(mats);
  pencil.rotation.z = 1.15; pencil.position.set(0.12, -0.02, 0.04);
  g.add(pencil);
  g.position.set(-0.23, 0.0, 0.05);
  g.scale.setScalar(1.28);
  return { group: g, cover, canvas: inCanvas, tex: inTex, pencil };
}

function makeCube(mats, images) {
  const g = new THREE.Group();
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 384;
  paintCubeAtlas(canvas, images);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.05 });
  const cube = new THREE.Mesh(roundedCube(0.52, 0.055, 6), mat);
  cube.rotation.set(0.35, 0.55, 0.1);
  g.add(cube);
  g.position.y = -0.02;
  return { group: g, canvas, tex, mat };
}

function makeLog(mats) {
  // A small hollow mossy log, the same language as the in-world encounters portal.
  const g = new THREE.Group();
  const length = 1.15, radius = 0.24;
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const z = -i / 8 * length;
    pts.push(V(0.05 * Math.sin(i * 1.4), radius * 0.1 + 0.05 * Math.sin(i * 0.9), z));
  }
  const axis = new THREE.CatmullRomCurve3(pts);
  const R = (t, a) => radius * (1 + 0.14 * Math.sin(a * 3 + t * 9) + 0.1 * Math.sin(a * 7 + t * 4) + 0.08 * Math.sin(a * 2 + t * 13) + (t < 0.12 ? (0.12 - t) * 2.4 : 0) + (t > 0.85 ? (t - 0.85) * 1.2 : 0));
  const outer = sweepGeometry(axis, { tubular: 20, radial: 16, radius: R });
  colorize(outer, (v, c) => {
    const ring = 0.5 + 0.5 * Math.sin(v.z * 14);
    const k = 0.42 + 0.4 * ring + 0.12 * Math.sin(v.x * 18 + v.y * 10);
    c.setRGB(0.38 * k, 0.22 * k, 0.12 * k);
  });
  const inner = sweepGeometry(axis, { tubular: 14, radial: 12, radius: (t, a) => radius * 0.66 * (1 + 0.06 * Math.sin(a * 5 + t * 11)) });
  colorize(inner, (v, c) => c.setRGB(0.3, 0.13, 0.08));
  const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02 });
  const innerM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, side: THREE.BackSide, emissive: 0x2a1008, emissiveIntensity: 0.4 });
  g.add(new THREE.Mesh(prep(outer), bark));
  g.add(new THREE.Mesh(prep(inner), innerM));
  // ragged, splintered lip — not a clean pot rim
  const lip = new THREE.TorusGeometry(radius * 0.86, radius * 0.16, 8, 22);
  lip.scale(1, 1, 1.35); lip.translate(pts[0].x, pts[0].y, pts[0].z);
  { const p = lip.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), a = Math.atan2(y - pts[0].y, x - pts[0].x); p.setXYZ(i, p.getX(i) + 0.03 * Math.sin(a * 5), p.getY(i) + 0.025 * Math.sin(a * 7), p.getZ(i) + 0.04 * Math.sin(a * 6)); } lip.computeVertexNormals(); }
  colorize(lip, (v, c) => c.setRGB(0.34, 0.2, 0.1));
  g.add(new THREE.Mesh(prep(lip), bark));
  // moss patches draped on the bark — visible, but the hollow log stays the silhouette
  const mossMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, emissive: 0x142008, emissiveIntensity: 0.12 });
  const moss = [];
  const rng = mulberry32(77);
  for (let i = 0; i < 8; i++) {
    const t = 0.06 + rng() * 0.75, a = Math.PI / 2 + (rng() - 0.5) * 1.15, P = axis.getPointAt(t);
    const b = blobGeometry(0.07 + rng() * 0.05, { detail: 1, noise: 0.4, seed: 9 + i, squash: [1.45, 0.3, 1.15] });
    b.translate(P.x + Math.cos(a) * radius * 0.92, P.y + Math.sin(a) * radius * 0.92, P.z);
    moss.push(colorize(b, (v, c) => c.setRGB(0.26 + rng() * 0.1, 0.42 + rng() * 0.16, 0.11 + rng() * 0.05)));
  }
  for (let i = 0; i < 4; i++) {
    const a = 0.7 + i * 0.5, P = pts[0];
    const b = blobGeometry(0.065 + rng() * 0.04, { detail: 1, noise: 0.4, seed: 40 + i, squash: [1.25, 0.36, 1.05] });
    b.translate(P.x + Math.cos(a) * radius * 0.9, P.y + Math.sin(a) * radius * 0.9, P.z + 0.01);
    moss.push(colorize(b, (v, c) => c.setRGB(0.28 + rng() * 0.08, 0.46 + rng() * 0.12, 0.12)));
  }
  g.add(new THREE.Mesh(mergeC(moss), mossMat));
  // a couple of pale shelf fungi on the flank
  const fungus = [];
  for (let i = 0; i < 3; i++) {
    const t = 0.2 + i * 0.22, P = axis.getPointAt(t);
    const s = new THREE.SphereGeometry(0.08 + i * 0.015, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    s.scale(1.1, 0.28, 0.85); s.rotateZ(-0.4); s.translate(P.x + radius * 0.95, P.y + 0.02, P.z);
    fungus.push(colorize(s, (v, c) => c.setRGB(0.72, 0.48, 0.32)));
  }
  const funMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.08 });
  g.add(new THREE.Mesh(mergeC(fungus), funMat));
  // warm glow deep inside, like the crawl
  const glow = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.62, 16), new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.2, 0.45, 0.25), transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
  }));
  const mid = axis.getPointAt(0.55); glow.position.set(mid.x, mid.y, mid.z); glow.lookAt(0.15, 0.05, 0.8); g.add(glow);
  // mouth toward us and a little to the right, body stretching left so it reads as a log
  g.rotation.set(0.18, 0.42, 0.08);
  g.position.set(0.04, -0.14, 0.06);
  g.scale.setScalar(1.22);
  return { group: g };
}

function makeItem(spec, mats, quote, images) {
  const shell = makeFrameShell(spec, mats);
  const holder = new THREE.Group(); holder.position.z = 0.06; shell.frame.add(holder);
  let extra = {};
  if (spec.id === 'hub') { const o = makeLamp(mats); holder.add(o.group); extra = o; }
  else if (spec.id === 'story') { const o = makeCar(mats); holder.add(o.group); extra = o; }
  else if (spec.id === 'gallery') { const o = makeCube(mats, images); holder.add(o.group); extra = o; }
  else if (spec.id === 'jungle') { const o = makeLeaf(mats); holder.add(o.group); extra = o; }
  else if (spec.id === 'encounters') { const o = makeLog(mats); holder.add(o.group); extra = o; }
  else { const o = makeLetter(mats, quote); holder.add(o.group); extra = o; }
  return { spec, root: shell.root, frame: shell.frame, wash: shell.wash, item: holder, rng: mulberry32(spec.seed * 99), open: 0, want: 0, here: false, ...extra };
}

export const TOAD_CSS = `
  #toad-nav { position: fixed; top: env(safe-area-inset-top, 0px); left: env(safe-area-inset-left, 0px); right: env(safe-area-inset-right, 0px);
    height: 168px; z-index: 4; pointer-events: none; opacity: 0; transition: opacity .8s ease; }
  #toad-nav.on { opacity: 1; }
  #toad-nav .row { position: relative; display: flex; justify-content: center; align-items: stretch; height: 100%; max-width: 720px; margin: 0 auto; padding: 0 6px; box-sizing: border-box; }
  #toad-nav canvas { position: absolute; left: 0; right: 0; top: 0; width: 100%; height: calc(100% - 38px); display: block; pointer-events: none; }
  #toad-nav .toad { flex: 1 1 0; min-width: 0; max-width: 120px; margin: 0; padding: 0 2px 6px; border: 0; background: none; color: inherit;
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
  #toad-nav .quote { position: absolute; right: max(12px, env(safe-area-inset-right, 0px)); top: calc(100% + 4px); width: min(340px, 70vw);
    font-family: 'Caveat', cursive; font-size: 20px; line-height: 1.25; color: #f0d8c0; text-align: right;
    text-shadow: 0 1px 8px rgba(8,2,6,.9), 0 0 16px rgba(80,20,40,.5); pointer-events: none; opacity: 0; transition: opacity .35s ease;
    max-height: none; overflow: visible; }
  #toad-nav .quote.on { opacity: 1; }
  #toad-nav .sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); border: 0; }
  @media (max-width: 500px) {
    #toad-nav { height: 148px; }
    #toad-nav canvas { height: calc(100% - 36px); }
    #toad-nav .name { font-size: 10px; letter-spacing: .08em; }
    #toad-nav .dest { font-size: 9px; }
    #toad-nav .quote { top: calc(100% + 2px); font-size: 17px; width: min(280px, 78vw); }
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
    this.quote = nextQuote();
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
    const band = this.mobile ? 36 : 38;
    const w = Math.max(2, Math.floor(r.width) || innerWidth);
    const h = Math.max(2, Math.floor((r.height || 168) - band));
    const pr = this.mobile ? 1.15 : 2;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // fit the six frames to the button row's width, so each name sits under its frame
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
    const hereId = r === 'works' ? 'story' : r;
    for (const t of this.items) {
      t.here = hereId != null && t.spec.id === hereId;
      t.btn.classList.toggle('here', t.here);
    }
    this.dirty = true;
  }

  item(id) { return this.items.find((t) => t.spec.id === id); }

  open(id) {
    const t = this.item(id); if (!t) return;
    if (t.spec.id === 'quotes' && t.want < 0.5) this._setQuote(this.quote || nextQuote(), true);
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
      this._setQuote(nextQuote(this.quote), true);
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
      // present: come forward, nod, and scale up a little — clearly open, not a UI popup
      c.root.position.z = k * 0.18;
      c.frame.rotation.x = -0.02 - k * 0.06;
      c.item.position.z = 0.06 + k * 0.1;
      c.item.position.y = k * 0.02;
      c.item.scale.setScalar(1 + k * 0.1);
      if (c.cover) {
        c.cover.rotation.y = Math.PI * (1 - k);
        if (c.group) c.group.position.x = -0.23 * (1 - k);
      }
      if (c.pencil) {
        c.pencil.position.set(0.12 + k * 0.06, -0.02 - k * 0.16, 0.04 + k * 0.01);
        c.pencil.rotation.set(k * 0.15, 0, 1.15 + k * 0.2);
      }
      if (c.flame) {
        const flick = Math.sin(t * 11 + c.spec.seed);
        c.flame.scale.set(1, 1 + flick * 0.12, 1);
        c.flame.material.color.setRGB(1.65 + flick * 0.12, 0.62 + flick * 0.08, 0.12);
        if (c.halo) c.halo.material.opacity = 0.45 + 0.15 * flick;
        if (c.lampLight) c.lampLight.intensity = 0.55 + 0.2 * flick + k * 0.15;
        moving = true;
      }
      if (c.wash) {
        const here = c.here ? 0.28 : 0;
        const lamp = c.flame ? 0.2 : 0;
        c.wash.material.opacity = here + lamp + k * 0.08;
        if (c.here || c.flame || k > 0.01) moving = true;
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
