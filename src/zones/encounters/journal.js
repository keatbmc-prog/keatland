// The field journal: a small notebook (found on the stump by the log) that you hold up in front of you.
// Every encounter has a silhouette; found ones fill in with colour and a name. Drawn on a canvas page
// spread, redrawn only when something changes.
import * as THREE from 'three';
import { V } from './kit.js';

const INK = '#3a2418', FADE = 'rgba(58,36,24,0.16)';
const TINT = { toad: '#8a7a4a', frog: '#5a8a4a', snake: '#7a5a3a', lizard: '#9a7a5a', spider: '#5a3a2a', insect: '#4a5a3a', centipede: '#3a4aa0', bird: '#6a4a6a', fish: '#5a7a8a', crayfish: '#a04a2a', turtle: '#4a6a2a', mammal: '#a0784a', bones: '#9a8a70', nest: '#6a8aa0', barnacles: '#a06a5a', galleries: '#7a5a3a', pet: '#4a4a50', person: '#5a6a3a', plant: '#4a7a3a', mushroom: '#a05a4a' };

/** a little silhouette per body plan (centred at 0,0, about 1 unit) */
function icon(g, e) {
  const c = e.category, k = e.kind;
  const ov = (x, y, rx, ry, r = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, r, 0, Math.PI * 2); g.fill(); };
  const ln = (pts, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) g.lineTo(p[0], p[1]); g.stroke(); };
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (c === 'toad' || c === 'frog') { const t = c === 'toad'; ov(0, 0.05, t ? 0.42 : 0.36, t ? 0.3 : 0.24); ov(0, -0.25, 0.22, 0.16); ov(-0.14, -0.36, 0.07, 0.07); ov(0.14, -0.36, 0.07, 0.07); for (const s of [1, -1]) { ln([[s * 0.3, 0.15], [s * 0.55, 0.0], [s * 0.4, 0.35], [s * 0.6, 0.45]], 0.09); ln([[s * 0.2, -0.1], [s * 0.38, -0.3]], 0.07); } return; }
  if (c === 'snake') { if (k === 'rattlesnake') { g.lineWidth = 0.13; g.beginPath(); g.arc(0, 0.1, 0.32, 0, Math.PI * 1.7); g.stroke(); g.beginPath(); g.arc(0, 0.1, 0.15, 0, Math.PI * 2); g.stroke(); ov(0.25, -0.35, 0.1, 0.07); return; } ln([[-0.6, 0.3], [-0.3, -0.1], [0, 0.25], [0.3, -0.15], [0.55, -0.1]], 0.12); ov(0.58, -0.1, 0.1, 0.07); return; }
  if (c === 'lizard') { ov(0, 0, 0.28, 0.13); ov(0.36, 0, 0.13, 0.09); ln([[-0.25, 0], [-0.5, 0.1], [-0.7, -0.05]], 0.07); for (const s of [1, -1]) { ln([[0.15, 0], [0.22, s * 0.25]], 0.05); ln([[-0.15, 0], [-0.22, s * 0.25]], 0.05); } return; }
  if (c === 'spider') { ov(0, -0.15, 0.13, 0.12); ov(0, 0.18, 0.2, 0.22); for (const s of [1, -1]) for (let i = 0; i < 4; i++) ln([[s * 0.1, -0.15], [s * 0.4, -0.35 + i * 0.18], [s * 0.55, -0.2 + i * 0.22]], 0.035); return; }
  if (c === 'centipede') { for (let i = 0; i < 9; i++) { const x = -0.6 + i * 0.15, y = Math.sin(i * 0.8) * 0.08; ov(x, y, 0.08, 0.07); ln([[x, y - 0.06], [x, y - 0.18]], 0.025); ln([[x, y + 0.06], [x, y + 0.18]], 0.025); } return; }
  if (c === 'insect') { if (/larva|grub/.test(k)) { for (let i = 0; i < 7; i++) ov(-0.45 + i * 0.15, Math.sin(i * 0.7) * 0.05, 0.1, 0.1); return; } ov(0, 0.25, 0.14, 0.26); ov(0, -0.05, 0.12, 0.1); ov(0, -0.22, 0.09, 0.08); for (const s of [1, -1]) for (let i = 0; i < 3; i++) ln([[s * 0.08, -0.08 + i * 0.12], [s * 0.3, -0.15 + i * 0.2]], 0.03); if (/moth|cicada|fly|hopper|cryptic|tachinid|webworm/.test(k)) { g.globalAlpha *= 0.65; ov(-0.26, 0.15, 0.24, 0.12, -0.5); ov(0.26, 0.15, 0.24, 0.12, 0.5); g.globalAlpha /= 0.65; } return; }
  if (c === 'bird') { ov(0, 0.05, 0.32, 0.2); ov(0.3, -0.15, 0.14, 0.13); g.beginPath(); g.moveTo(0.42, -0.17); g.lineTo(0.62, -0.13); g.lineTo(0.42, -0.1); g.fill(); g.beginPath(); g.moveTo(-0.25, 0); g.lineTo(-0.6, -0.1); g.lineTo(-0.55, 0.15); g.fill(); ln([[0, 0.22], [-0.03, 0.4]], 0.03); ln([[0.08, 0.22], [0.1, 0.4]], 0.03); return; }
  if (c === 'fish') { ov(0, 0, 0.36, 0.2); g.beginPath(); g.moveTo(-0.3, 0); g.lineTo(-0.6, -0.2); g.lineTo(-0.6, 0.2); g.fill(); return; }
  if (c === 'crayfish') { for (let i = 0; i < 5; i++) ov(-0.1 - i * 0.12, 0, 0.09 - i * 0.008, 0.08); ov(0.15, 0, 0.18, 0.12); for (const s of [1, -1]) { ln([[0.2, s * 0.08], [0.45, s * 0.25]], 0.05); ov(0.55, s * 0.28, 0.12, 0.06); } return; }
  if (c === 'turtle') { ov(0, 0, 0.36, 0.26); ov(0.42, 0, 0.1, 0.08); for (const s of [1, -1]) { ov(0.2, s * 0.26, 0.07, 0.05); ov(-0.2, s * 0.26, 0.07, 0.05); } return; }
  if (c === 'mammal') { ov(0, 0, 0.42, 0.2); ov(0.48, -0.12, 0.13, 0.1); for (const x of [-0.3, -0.15, 0.15, 0.3]) ln([[x, 0.1], [x, 0.42]], 0.06); return; }
  if (c === 'bones') { g.lineWidth = 0.04; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(-0.2 + i * 0.12, 0.1, 0.25, Math.PI, Math.PI * 2); g.stroke(); } ln([[-0.5, 0.1], [0.5, 0.1]], 0.05); ov(0.55, 0.05, 0.1, 0.07); return; }
  if (c === 'nest') { g.beginPath(); g.ellipse(0, 0.05, 0.4, 0.22, 0, 0, Math.PI); g.fill(); for (const x of [-0.15, 0, 0.15]) ov(x, -0.05, 0.08, 0.1); return; }
  if (c === 'barnacles') { for (let i = 0; i < 5; i++) { const x = -0.3 + i * 0.15; ln([[x, 0.35], [x + 0.03, -0.05]], 0.05); ov(x + 0.03, -0.12, 0.06, 0.1); } return; }
  if (c === 'galleries') { g.fillRect(-0.25, -0.5, 0.5, 1.0); g.strokeStyle = '#f0e4c8'; ln([[-0.1, -0.35], [0.0, -0.15], [-0.08, 0.1], [0.05, 0.3]], 0.04); ln([[0.05, -0.4], [0.12, -0.2]], 0.03); return; }
  if (c === 'pet') { ov(0, 0.05, 0.32, 0.18); ov(0.35, -0.18, 0.15, 0.13); ov(0.42, -0.32, 0.05, 0.1, 0.4); ov(0.25, -0.32, 0.05, 0.1, -0.4); for (const x of [-0.2, 0.2]) ln([[x, 0.15], [x, 0.4]], 0.06); ln([[-0.3, 0], [-0.45, -0.2]], 0.05); return; }
  if (c === 'person') { ov(0, -0.45, 0.1, 0.12); ov(0, -0.1, 0.16, 0.25); ln([[-0.07, 0.15], [-0.08, 0.55]], 0.08); ln([[0.07, 0.15], [0.08, 0.55]], 0.08); return; }
  if (c === 'mushroom') { for (const [x, s] of [[-0.2, 0.8], [0.15, 1]]) { g.beginPath(); g.ellipse(x, -0.05 * s, 0.25 * s, 0.17 * s, 0, Math.PI, Math.PI * 2); g.fill(); ln([[x, -0.05 * s], [x, 0.35]], 0.07 * s); } return; }
  if (c === 'plant') { ln([[0, 0.45], [0, -0.35]], 0.04); for (let i = 0; i < 4; i++) { const y = 0.3 - i * 0.18, s = i % 2 ? 1 : -1; ov(s * 0.16, y, 0.16, 0.07, s * -0.5); } return; }
  ov(0, 0, 0.3, 0.2);
}

export class Journal {
  constructor({ camera, entries, mobile }) {
    this.entries = entries; this.open = false; this.k = 0; this.dirty = true; this.found = new Set();
    this.W = mobile ? 1024 : 1536; this.H = Math.round(this.W * 0.62);
    this.canvas = document.createElement('canvas'); this.canvas.width = this.W; this.canvas.height = this.H;
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.group = new THREE.Group(); this.group.visible = false; camera.add(this.group);
    // the spread: two pages bowed up from the gutter, on a soft leather cover
    const pg = new THREE.PlaneGeometry(1, 0.62, 24, 2); { const p = pg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, 0.05 * Math.pow(Math.abs(x) * 2, 0.6) - 0.05 * Math.pow(Math.abs(x) * 2, 3)); } }
    const mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, color: 0xd8d0c0 });
    this.pages = new THREE.Mesh(pg, mat); this.pages.renderOrder = 2e6;
    const cv = new THREE.Shape(); const w = 0.53, h = 0.345, r = 0.04; cv.moveTo(-w + r, -h); cv.lineTo(w - r, -h); cv.quadraticCurveTo(w, -h, w, -h + r); cv.lineTo(w, h - r); cv.quadraticCurveTo(w, h, w - r, h); cv.lineTo(-w + r, h); cv.quadraticCurveTo(-w, h, -w, h - r); cv.lineTo(-w, -h + r); cv.quadraticCurveTo(-w, -h, -w + r, -h);
    const cover = new THREE.Mesh(new THREE.ShapeGeometry(cv, 6), new THREE.MeshBasicMaterial({ color: 0x4a2232, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    cover.position.z = -0.012; cover.renderOrder = 2e6 - 1;
    this.mats = [mat, cover.material];
    this.group.add(cover, this.pages);
    this.group.scale.setScalar(0.42);
  }
  setFound(set) { this.found = set; this.dirty = true; }
  toggle(v = !this.open) { this.open = v; if (v) this.dirty = true; }
  draw() {
    const g = this.canvas.getContext('2d'), W = this.W, H = this.H, s = W / 1536;
    g.clearRect(0, 0, W, H);
    // paper, with a soft gutter shadow and foxing
    const pg = g.createLinearGradient(0, 0, W, 0); pg.addColorStop(0, '#d8c8a0'); pg.addColorStop(0.47, '#e8dcbc'); pg.addColorStop(0.5, '#b8a47c'); pg.addColorStop(0.53, '#e8dcbc'); pg.addColorStop(1, '#d8c8a0');
    g.fillStyle = pg; g.beginPath(); g.roundRect(4, 4, W - 8, H - 8, 18 * s); g.fill();
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(150,110,70,0.05)'; g.beginPath(); g.arc((i * 397) % W, (i * 211) % H, (10 + (i * 13) % 30) * s, 0, 7); g.fill(); }
    const E = this.entries, n = E.length, nFound = E.filter((e) => this.found.has(e.id)).length;
    g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = `${64 * s}px Caveat, cursive`; g.fillText('Encounters', 46 * s, 82 * s);
    g.font = `${40 * s}px Caveat, cursive`; g.fillText(`${nFound} of ${n} found`, 50 * s, 128 * s);
    g.textAlign = 'right'; g.font = `${30 * s}px Caveat, cursive`; g.fillStyle = 'rgba(58,36,24,0.7)'; g.fillText('field journal \u00b7 K.', W - 46 * s, 70 * s);
    // the grid: left page then right page
    const cols = 6, rows = Math.ceil(n / (cols * 2)), top = 160 * s, cellW = (W / 2 - 80 * s) / cols, cellH = (H - top - 30 * s) / rows;
    E.forEach((e, i) => {
      const page = i < cols * rows ? 0 : 1, j = page ? i - cols * rows : i, cx = (page ? W / 2 + 40 * s : 40 * s) + (j % cols + 0.5) * cellW, cy = top + (Math.floor(j / cols) + 0.42) * cellH;
      const f = this.found.has(e.id), sz = Math.min(cellW, cellH) * 0.5;
      g.save(); g.translate(cx, cy); g.scale(sz, sz);
      g.fillStyle = f ? (TINT[e.category] || '#5a4a3a') : FADE; g.strokeStyle = g.fillStyle; g.globalAlpha = 1;
      icon(g, e); g.restore();
      g.textAlign = 'center'; g.fillStyle = f ? INK : 'rgba(58,36,24,0.28)'; g.font = `${Math.round(19 * s)}px Caveat, cursive`;
      let label = f ? e.label : '?'; if (f && e.placeholder) label += ' *';
      while (g.measureText(label).width > cellW * 0.95 && label.length > 4) label = label.slice(0, -2) + '\u2026';
      g.fillText(label, cx, cy + cellH * 0.47);
    });
    g.textAlign = 'left'; g.font = `${22 * s}px Caveat, cursive`; g.fillStyle = 'rgba(58,36,24,0.6)'; g.fillText('* photo to come', W / 2 + 46 * s, H - 22 * s);
    this.tex.needsUpdate = true; this.dirty = false;
  }
  update(dt, camera) {
    this.k += ((this.open ? 1 : 0) - this.k) * Math.min(1, dt * (this.open ? 7 : 9));
    this.group.visible = this.k > 0.01;
    if (!this.group.visible) return;
    if (this.dirty) this.draw();
    // held up in front of you, slightly below centre, tilted towards you; slides up from below
    const portrait = camera.aspect < 1, d = 0.42, tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fitW = Math.min(1, (2 * d * tv * camera.aspect * 0.94) / 1.06); // keep the whole spread on screen
    this.group.scale.setScalar(Math.min(portrait ? 0.9 : 0.5, fitW * 0.95) * (portrait ? 1 : 1));
    this.group.position.set(0, -0.03 - (1 - this.k) * 0.4, -d);
    this.group.rotation.set(-0.12 - (1 - this.k) * 0.6, 0, 0);
    for (const m of this.mats) m.opacity = this.k;
  }
}
