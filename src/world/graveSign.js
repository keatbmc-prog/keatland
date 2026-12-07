// Hand-lettered graveyard signs: a weathered board on a post (or a slab of stone) with a few short lines painted /
// chiselled into it. It is part of the world (no UI): two draw calls (the board with its canvas texture, the post).
// To add another one, push an entry onto CEM_SIGNS in cemetery.js:
//   { at: [x, z], lines: ['A short line.', 'Another.'], kind: 'wood' | 'stone', yaw?: number (default: faces the spawn) }
// `lettering(lines, opts)` is also the way to put a few words on a headstone later (it returns a CanvasTexture).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mulberry32, fbm3 } from '../core/noise.js';

/** a canvas texture of hand-made lettering on weathered wood or stone; lines[0] is larger when there are 2+ lines */
export function lettering(lines, { kind = 'wood', w = 512, h = 360, seed = 7 } = {}) {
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
  const rows = []; lines.forEach((t, i) => { if (i > 0 && t.length > 13 && t.includes(' ')) { const ws = t.split(' '); let a = ''; while (ws.length > 1 && (a + ' ' + ws[0]).length <= Math.ceil(t.length / 2) + 1) a = (a ? a + ' ' : '') + ws.shift(); if (!a) a = ws.shift(); rows.push([a, i]); rows.push([ws.join(' '), i]); } else rows.push([t, i]); });
  lines = rows.map((r) => r[0]); const first = rows.map((r) => r[1] === 0);
  const n = lines.length, pad = 40, usable = h - pad * 2;
  const sizes = lines.map((_, i) => (first[i] && n > 1 ? 1.3 : 1)), tot = sizes.reduce((a, b) => a + b, 0);
  let y = pad;
  lines.forEach((text, li) => {
    const lh = usable * sizes[li] / tot; let fs = lh * 0.78;
    const font = (s) => `700 ${s}px "Bradley Hand", "Segoe Print", "Marker Felt", "Comic Sans MS", Georgia, "DejaVu Serif", serif`;
    x.font = font(fs); const widthOf = () => { let t = 0; for (const ch of text) t += x.measureText(ch).width + fs * 0.03; return t; };
    while (widthOf() > w - pad * 2 && fs > 14) { fs -= 2; x.font = font(fs); }
    let cx = (w - widthOf()) / 2; const base = y + lh * 0.74;
    x.textBaseline = 'alphabetic';
    for (const ch of text) {
      const cw = x.measureText(ch).width, dy = (r() - 0.5) * lh * 0.07, rot = (r() - 0.5) * 0.12, sc = 0.94 + r() * 0.12;
      for (const [ox, oy, col] of kind === 'stone' ? [[1.5, 1.5, 'rgba(235,232,220,.55)'], [0, 0, 'rgba(38,36,34,.92)']] : [[0.8, 0.6, 'rgba(30,18,8,.5)'], [0, 0, 'rgba(48,26,12,.93)'], [-0.5, 0.4, 'rgba(60,34,16,.5)']]) {
        x.save(); x.translate(cx + cw / 2 + ox, base + dy + oy); x.rotate(rot); x.scale(sc, 0.98 + r() * 0.06); x.fillStyle = col; x.textAlign = 'center'; x.fillText(ch, 0, 0); x.restore();
      }
      cx += cw + fs * 0.03;
    }
    // a worn, uneven underline under the first line
    if (n > 1 && first[li] && li === 0) { x.strokeStyle = kind === 'stone' ? 'rgba(38,36,34,.7)' : 'rgba(48,26,12,.75)'; x.lineWidth = 3; x.beginPath(); x.moveTo(pad + 20, base + 12); for (let u = pad + 20; u < w - pad - 20; u += 24) x.lineTo(u + 24, base + 12 + (r() - 0.5) * 4); x.stroke(); }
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
