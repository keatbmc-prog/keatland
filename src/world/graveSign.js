// Hand-lettered graveyard signs: a weathered board on a post (or a slab of stone) with a few short lines painted /
// chiselled into it. It is part of the world (no UI): two draw calls (the board with its canvas texture, the post).
// To add another one, push an entry onto CEM_SIGNS in cemetery.js:
//   { at: [x, z], lines: ['A short line.', 'Another.'], kind: 'wood' | 'stone' | 'headstone', yaw?: number (default: faces the spawn) }
// 'headstone': a weathered rounded-top gravestone standing in the turf (one draw call), chiselled lettering. The arrival warning is one.
// `lettering(lines, opts)` is also the way to put a few words on a headstone later (it returns a CanvasTexture).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mulberry32, fbm3 } from '../core/noise.js';

/** a canvas texture of hand-made lettering on weathered wood or stone; lines[0] is larger when there are 2+ lines */
export function lettering(lines, { kind = 'wood', w = 512, h = 360, seed = 7, chiselled = false, plain = false, top = 0, band = 0, side = 0 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), r = mulberry32(seed);
  // the board: grain (wood) or pitted lichen (stone), darker at the edges, rain streaks
  const img = x.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = (j * w + i) * 4; let v;
    if (kind === 'stone') { const n = fbm3(i * 0.04, j * 0.04, seed, 3) * 0.5 + 0.5, p = fbm3(i * 0.2, j * 0.2, 9, 1) * 0.5 + 0.5; v = [150 + 50 * n - 30 * (p > 0.7), 152 + 50 * n - 28 * (p > 0.7), 146 + 44 * n - 26 * (p > 0.7)]; }
    else { const g = fbm3(i * 0.012, j * 0.22 + seed, 1.5, 3) * 0.5 + 0.5, f = 0.5 + 0.5 * Math.sin(j * 0.55 + g * 6); v = [150 + 38 * g + 16 * f, 120 + 32 * g + 14 * f, 84 + 26 * g + 10 * f]; }
    const ex = Math.min(i, w - 1 - i) / 26, ey = Math.min(j, h - 1 - j) / 26, edge = Math.min(1, Math.min(ex, ey)), s = 0.62 + 0.38 * edge;
    const streak = fbm3(i * 0.09, j * 0.01, seed + 3, 2) > 0.18 ? 0.86 : 1;
    img.data[k] = v[0] * s * streak; img.data[k + 1] = v[1] * s * streak; img.data[k + 2] = v[2] * s * streak; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  if (kind !== 'stone') { // nail heads and a split
    x.fillStyle = 'rgba(40,30,20,.7)'; for (const [a, b] of [[22, 22], [w - 22, 22], [22, h - 22], [w - 22, h - 22]]) { x.beginPath(); x.arc(a, b, 5, 0, 7); x.fill(); }
    x.strokeStyle = 'rgba(35,25,15,.55)'; x.lineWidth = 2; x.beginPath(); x.moveTo(w * 0.62, 0); x.lineTo(w * 0.6, h * 0.3); x.lineTo(w * 0.64, h * 0.55); x.stroke();
  }
  // the lettering: every letter a little off (baseline, slant, size), painted twice so the edges are uneven
  // a long line wraps onto two (so the lettering stays big enough to read on a phone); the first line is a little larger
  const rows = []; const explicit = lines.some((t) => t.startsWith('|'));
  lines.forEach((t, i) => { if (t.startsWith('|')) { rows.push([t.slice(1).trim(), -1]); return; } if (!explicit && i > 0 && t.length > 13 && t.includes(' ')) { const ws = t.split(' '); let a = ''; while (ws.length > 1 && (a + ' ' + ws[0]).length <= Math.ceil(t.length / 2) + 1) a = (a ? a + ' ' : '') + ws.shift(); if (!a) a = ws.shift(); rows.push([a, i]); rows.push([ws.join(' '), i]); } else rows.push([t, i]); });
  lines = rows.map((r) => r[0]); const first = rows.map((r) => r[1] === 0);
  const n = lines.length, pad = 40, usable = (h - pad * 2) * (band || 1), padX = side ? w * side : pad; // side: fraction of the width kept clear on each side
  const sizes = lines.map((_, i) => (first[i] && n > 1 ? 1.3 : 1)), tot = sizes.reduce((a, b) => a + b, 0);
  let y = top ? h * top : pad;
  lines.forEach((text, li) => {
    const lh = usable * sizes[li] / tot; let fs = lh * 0.78;
    const font = (s) => chiselled ? `600 ${s}px "DejaVu Sans Mono", "Nimbus Mono PS", monospace` : `700 ${s}px "Bradley Hand", "Segoe Print", "Marker Felt", "Comic Sans MS", Georgia, "DejaVu Serif", serif`;
    x.font = font(fs); const widthOf = () => { let t = 0; for (const ch of text) t += x.measureText(ch).width + fs * 0.03; return t; };
    while (widthOf() > w - padX * 2 && fs > 14) { fs -= 2; x.font = font(fs); }
    let cx = (w - widthOf()) / 2; const base = y + lh * 0.74;
    x.textBaseline = 'alphabetic';
    for (const ch of text) {
      const cw = x.measureText(ch).width, dy = (r() - 0.5) * lh * 0.07, rot = (r() - 0.5) * 0.12, sc = 0.94 + r() * 0.12;
      for (const [ox, oy, col] of chiselled ? [[3, 3, 'rgba(236,234,222,.95)'], [-1.2, -1.2, 'rgba(20,18,16,.5)'], [0, 0, 'rgba(22,20,18,1)']] : kind === 'stone' ? [[1.5, 1.5, 'rgba(235,232,220,.55)'], [0, 0, 'rgba(38,36,34,.92)']] : [[0.8, 0.6, 'rgba(30,18,8,.5)'], [0, 0, 'rgba(48,26,12,.93)'], [-0.5, 0.4, 'rgba(60,34,16,.5)']]) {
        x.save(); x.translate(cx + cw / 2 + ox, base + dy + oy); x.rotate(rot); x.scale(sc, 0.98 + r() * 0.06); x.fillStyle = col; x.textAlign = 'center'; x.fillText(ch, 0, 0); x.restore();
      }
      cx += cw + fs * 0.03;
    }
    // a worn, uneven underline under the first line
    if (!plain && n > 1 && first[li] && li === 0) { x.strokeStyle = kind === 'stone' ? 'rgba(38,36,34,.7)' : 'rgba(48,26,12,.75)'; x.lineWidth = 3; x.beginPath(); x.moveTo(pad + 20, base + 12); for (let u = pad + 20; u < w - pad - 20; u += 24) x.lineTo(u + 24, base + 12 + (r() - 0.5) * 4); x.stroke(); }
    y += lh;
  });
  // wear over the paint: scuffs and a few flakes that show the board again
  x.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(${kind === 'stone' ? '150,150,142' : '150,120,84'},${0.06 + r() * 0.12})`; x.beginPath(); x.arc(r() * w, r() * h, 1 + r() * 3, 0, 7); x.fill(); }
  x.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** build one sign standing at world (x, y, z) facing `yaw` (local +Z toward the reader); -> { group, obstacle:{x,z,r}, lines } */
export function buildSign({ lines, kind = 'wood', x, y, z, yaw = 0, width = 1.35, height = 0.95, quality }) {
  const group = new THREE.Group(); group.name = 'cem-sign'; group.position.set(x, y, z); group.rotation.y = yaw;
  if (kind === 'headstone') return buildHeadstone({ lines, x, y, z, yaw, group, quality });
  const stone = kind === 'stone', mobile = !!quality?.mobile;
  const tex = lettering(lines, { kind, seed: 3 + Math.round(Math.abs(x * 7 + z * 3)) % 40 });
  const board = new THREE.Mesh(new RoundedBoxGeometry(width, height, stone ? 0.14 : 0.055, 1, 0.02), new THREE.MeshLambertMaterial({ map: tex }));
  board.position.set(0, stone ? height / 2 : 1.12, 0); board.rotation.z = stone ? 0 : 0.025; board.rotation.x = stone ? -0.04 : -0.06; board.name = 'cem-sign-board'; group.add(board);
  if (!stone) { // two stakes behind the board, one a little shorter than the other, in dark weathered wood
    const geo = new THREE.BoxGeometry(0.08, 1.55, 0.07); const g2 = geo.clone(); geo.translate(-0.42, 0.77, -0.06); g2.scale(1, 0.8, 1); g2.translate(0.44, 0.62, -0.06);
    const post = new THREE.Mesh(mergeTwo(geo, g2), new THREE.MeshLambertMaterial({ color: 0x3a2a1c })); post.name = 'cem-sign-post'; group.add(post);
  }
  group.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  group.userData.mobile = mobile;
  return { group, obstacle: { x, z, r: stone ? 0.5 : 0.5 }, lines };
}
function mergeTwo(a, b) { // (two small boxes -> one geometry, so the post is a single draw call)
  const pa = a.toNonIndexed(), pb = b.toNonIndexed(), n = pa.attributes.position.count + pb.attributes.position.count, out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) { const A = pa.attributes[k], B = pb.attributes[k], arr = new Float32Array(A.array.length + B.array.length); arr.set(A.array); arr.set(B.array, A.array.length); out.setAttribute(k, new THREE.BufferAttribute(arr, A.itemSize)); }
  return out;
}

/** a rounded-top gravestone (like the cemetery's tablets, bigger), with chiselled lettering on its face. One mesh, one draw call. */
function buildHeadstone({ lines, x, y, z, yaw, group, quality }) {
  const w = 0.78, shoulder = 1.15, depth = 0.2, N = 40; // half width, height of the straight sides, thickness
  const sh = new THREE.Shape(), r = mulberry32(19);
  sh.moveTo(-w, -0.35); sh.lineTo(w, -0.35);
  for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI, chip = i === 33 || i === 34 ? -0.035 : 0; const j = (r() - 0.5) * 0.012 + chip; sh.lineTo(Math.cos(a) * (w + j), shoulder + Math.sin(a) * (w * 0.72 + j)); }
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.022, bevelSegments: 2, curveSegments: 4, steps: 1 });
  g.translate(0, 0, -depth / 2);
  { const p = g.attributes.position, tw = 0.03; for (let i = 0; i < p.count; i++) { const yy = p.getY(i), k = 1 - Math.max(0, yy) * 0.04; const px = p.getX(i) * k, pz = p.getZ(i); p.setXYZ(i, px * Math.cos(tw * yy) - pz * Math.sin(tw * yy), yy, px * Math.sin(tw * yy) + pz * Math.cos(tw * yy)); } }
  g.computeVertexNormals();
  // UVs: the front face carries the lettering (its texture spans the face); every other face samples a plain patch of stone in its corner
  const n = g.attributes.normal, uv = g.attributes.uv, p = g.attributes.position;
  const yLo = -0.05, yHi = shoulder + w * 0.72, xLo = -w, xHi = w;
  for (let i = 0; i < p.count; i++) {
    if (n.getZ(i) > 0.7) uv.setXY(i, (p.getX(i) - xLo) / (xHi - xLo), (p.getY(i) - yLo) / (yHi - yLo));
    else uv.setXY(i, 0.03 + 0.05 * (uv.getX(i) % 1), 0.03 + 0.05 * (uv.getY(i) % 1));
  }
  const col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const yy = p.getY(i), moss = Math.max(0, 1 - (yy + 0.3) / 0.42) * (fbm3(p.getX(i) * 3, 1.7, p.getZ(i) * 3, 2) * 0.3 + 0.7);
    c.setRGB(0.74, 0.74, 0.71); if (moss > 0.25) c.lerp(new THREE.Color(0.3, 0.38, 0.2), Math.min(0.8, (moss - 0.25) * 1.4));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const aspect = (xHi - xLo) / (yHi - yLo);
  const tex = lettering(lines, { kind: 'stone', chiselled: true, plain: true, top: 0.07, band: 0.6, side: 0.17, w: 512, h: Math.round(512 / aspect), seed: 11 });
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex, vertexColors: true }));
  mesh.name = 'cem-sign-headstone'; mesh.castShadow = false; group.add(mesh);
  group.rotation.x = -0.035; // settled, leaning back a touch
  return { group, obstacle: { x, z, r: 0.7 }, lines };
}
