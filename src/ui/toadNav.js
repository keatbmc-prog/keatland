// Treasure-mouth toad directory: a small persistent row of goo-toads along the top of the
// screen. Hover, keyboard focus or a first tap opens a mouth like a treasure chest and
// reveals its destination; a second tap (or a click on an already-open toad) travels there.
// Wendell keeps the Letters — he shows a random quote and does not travel. The toads live
// in their own low-res overlay scene so they stay off the world's draw-call budget, and
// the overlay only redraws when something actually moved.
import * as THREE from 'three';
import { blobGeometry, sweepGeometry } from '../geometry/sweep.js';
import { merge } from '../geometry/generators.js';
import { organicMaterial, getTextures } from '../materials/library.js';
import { mulberry32 } from '../core/noise.js';
import { randomQuote } from '../data/quotes.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Same congregation as the hub, one doorway each. Destinations match what exists in the world.
export const TOADS = [
  { id: 'hub', name: 'Gloria', dest: 'Hub', color: 0x58702a, color2: 0x1c260a, vein: 0xd8ff6a, scale: 1.0, size: 0.72, eyes: [{ x: -0.35, y: 0.55, z: 0.55, r: 0.28, iris: 'irisGreen' }, { x: 0.38, y: 0.62, z: 0.5, r: 0.2, iris: 'irisGreen' }], lure: true, seed: 1 },
  { id: 'story', name: 'Mortimer', dest: 'Keatland Motors', color: 0x6a3a5a, color2: 0x220c1c, vein: 0xff7ab0, scale: 1.15, size: 0.7, eyes: [{ x: 0, y: 1.05, z: 0.15, r: 0.22, iris: 'irisPink', stalk: 0.7 }, { x: -0.4, y: 0.95, z: 0.1, r: 0.17, iris: 'irisPink', stalk: 0.5 }, { x: 0.42, y: 0.9, z: 0.15, r: 0.15, iris: 'iris', stalk: 0.45 }], seed: 2 },
  { id: 'gallery', name: 'Dot', dest: 'Gallery', color: 0x3a6a72, color2: 0x0c2226, vein: 0x9ff4ff, scale: 0.62, size: 0.8, eyes: [{ x: -0.3, y: 0.5, z: 0.6, r: 0.16, iris: 'iris' }, { x: 0.05, y: 0.62, z: 0.62, r: 0.13, iris: 'irisGreen' }, { x: 0.33, y: 0.5, z: 0.58, r: 0.15, iris: 'irisPink' }, { x: -0.12, y: 0.8, z: 0.45, r: 0.1, iris: 'iris' }, { x: 0.22, y: 0.82, z: 0.42, r: 0.09, iris: 'irisGreen' }], seed: 3 },
  { id: 'jungle', name: 'Big Rhonda', dest: 'Jungle', color: 0x5a4630, color2: 0x1e140a, vein: 0xffc060, scale: 1.85, size: 0.62, eyes: [{ x: -0.38, y: 0.6, z: 0.55, r: 0.24, iris: 'iris' }, { x: 0.36, y: 0.58, z: 0.56, r: 0.3, iris: 'iris' }], crown: true, seed: 4 },
  { id: 'quotes', name: 'Wendell', dest: 'Letters & Occasional Squiggles', color: 0x4a4a62, color2: 0x12121e, vein: 0xb6a0ff, scale: 0.95, size: 0.7, eyes: [{ x: 0.05, y: 0.7, z: 0.5, r: 0.38, iris: 'irisPink' }], candle: true, crooked: true, seed: 5, travel: false },
];

const SPACING = 1.22;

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

function paintCard(canvas, text, { quote = false } = {}) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f3e2b0';
  ctx.shadowColor = 'rgba(255, 170, 90, 0.85)';
  ctx.shadowBlur = quote ? 10 : 14;
  if (quote) {
    ctx.font = '600 36px Caveat, cursive';
    const lines = wrapLines(ctx, text, w * 0.86, 4);
    const lh = 38, y0 = h / 2 - (lines.length - 1) * lh / 2;
    lines.forEach((ln, i) => ctx.fillText(ln, w / 2, y0 + i * lh));
  } else {
    ctx.font = '28px Special Elite, monospace';
    const lines = wrapLines(ctx, text, w * 0.92, 3);
    const lh = 34, y0 = h / 2 - (lines.length - 1) * lh / 2;
    lines.forEach((ln, i) => ctx.fillText(ln, w / 2, y0 + i * lh));
  }
}

function makeToad(spec) {
  const T = getTextures();
  const rng = mulberry32(spec.seed * 99);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  root.scale.setScalar(spec.size);
  const skin = organicMaterial({
    color: spec.color, color2: spec.color2, veinColor: spec.vein, veinAmount: 0.35, veinScale: 2.2,
    breath: 0.02, breathScale: 1.4, rim: 0.55, rimColor: spec.vein, roughness: 0.38, colorScale: 0.9,
  });
  const bodyG = blobGeometry(0.85, { detail: 2, noise: 0.22, noiseScale: 1.8, seed: spec.seed * 3.1, squash: [1.25, 0.82, 1.1], lumps: [{ dir: [0, 1, -0.4], size: 3, amp: 0.25 }, { dir: [spec.crooked ? 0.8 : 0.2, 0.6, 0.3], size: 5, amp: 0.2 }] });
  bodyG.translate(0, 0.62, 0);
  const parts = [bodyG];
  for (let k = 0; k < 5; k++) {
    const a = rng() * Math.PI * 2, el = 0.3 + rng() * 1.0;
    const d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el) - 0.3).normalize();
    const w = blobGeometry(0.1 + rng() * 0.12, { detail: 1, noise: 0.3, seed: spec.seed * 10 + k });
    w.translate(d.x * 0.95, 0.62 + d.y * 0.7, d.z * 0.85); parts.push(w);
  }
  for (let k = 0; k < 4; k++) {
    const z = -0.5 + k * 0.2, y = 1.18 - Math.abs(k - 1.5) * 0.06;
    const c = new THREE.CatmullRomCurve3([V(0, y - 0.15, z), V(0, y + 0.18, z - 0.08), V(0, y + 0.3, z - 0.22)]);
    parts.push(sweepGeometry(c, { tubular: 6, radial: 4, radius: (t) => 0.07 * (1 - t), capEnd: true }));
  }
  const legG = new THREE.CapsuleGeometry(0.16, 0.35, 3, 6);
  const footG = new THREE.SphereGeometry(0.2, 8, 5);
  for (const [lx, lz] of [[-0.6, 0.45], [0.6, 0.45], [-0.6, -0.45], [0.6, -0.45]]) {
    const lg = legG.clone(); lg.rotateZ(lx > 0 ? -0.5 : 0.5); lg.translate(lx, 0.28, lz); parts.push(lg);
    const fg = footG.clone(); fg.scale(1.3, 0.4, 1.6); fg.translate(lx * 1.25, 0.06, lz + 0.08); parts.push(fg);
  }

  if (spec.lure) {
    const c = new THREE.CatmullRomCurve3([V(0, 1.2, -0.1), V(0, 2.0, 0.15), V(0, 2.2, 0.7), V(0, 1.95, 1.15)]);
    parts.push(sweepGeometry(c, { tubular: 12, radial: 5, radius: (t) => 0.055 * (1 - t * 0.5) }));
  }
  if (spec.candle) {
    const wax = new THREE.CylinderGeometry(0.08, 0.1, 0.5, 8); wax.rotateZ(-0.3); wax.translate(0.5, 1.35, 0.1); parts.push(wax);
  }
  if (spec.crown) {
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2, r = 0.42;
      const c = new THREE.CatmullRomCurve3([
        V(Math.cos(a) * r, 1.18, Math.sin(a) * r - 0.1),
        V(Math.cos(a) * r * 1.35, 1.48, Math.sin(a) * r * 1.35 - 0.1),
        V(Math.cos(a) * r * 1.15, 1.7 + (k % 2) * 0.16, Math.sin(a) * r * 1.15 - 0.1),
      ]);
      parts.push(sweepGeometry(c, { tubular: 6, radial: 4, radius: (t) => 0.055 * (1 - t), capEnd: true }));
    }
  }
  body.add(new THREE.Mesh(merge(parts), skin));

  const mouth = new THREE.Group(); mouth.position.set(0, 0.44, 0.78); body.add(mouth);
  const cavity = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), new THREE.MeshStandardMaterial({ color: 0x1a0306, roughness: 0.45, emissive: 0x2a0810, emissiveIntensity: 0.55 }));
  cavity.scale.set(1.3, 0.12, 0.45); mouth.add(cavity);
  const jaw = new THREE.Group(); jaw.position.set(0, 0.34, 0.62); body.add(jaw);
  const lip = new THREE.Mesh(blobGeometry(0.32, { detail: 1, noise: 0.16, squash: [1.7, 0.32, 0.75], seed: spec.seed * 17 }), skin);
  lip.position.set(0, -0.02, 0.28); jaw.add(lip);
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.35 });
  const teeth = [];
  const nt = 7 + Math.floor(rng() * 3);
  for (let k = 0; k < nt; k++) {
    const x = -0.5 + (k / (nt - 1)) * 1.0, l = 0.06 + rng() * 0.08;
    const tg = new THREE.ConeGeometry(0.03 + rng() * 0.02, l, 4); tg.rotateX(Math.PI); tg.rotateZ((rng() - 0.5) * 0.5);
    tg.translate(x, 0.02 - l / 2, 0.16 - Math.abs(x) * 0.12); teeth.push(tg);
  }
  const teethMesh = new THREE.Mesh(merge(teeth), toothMat); mouth.add(teethMesh);

  const cardCanvas = document.createElement('canvas'); cardCanvas.width = 384; cardCanvas.height = 192;
  paintCard(cardCanvas, spec.dest, { quote: spec.id === 'quotes' });
  const cardTex = new THREE.CanvasTexture(cardCanvas);
  cardTex.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.58),
    new THREE.MeshBasicMaterial({ map: cardTex, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
  );
  card.position.set(0, 0.06, 0.12); mouth.add(card);

  const eyes = [];
  const scleraMat = new THREE.MeshStandardMaterial({ map: T.sclera, roughness: 0.15, emissive: 0x111111 });
  for (const e of spec.eyes) {
    const eg = new THREE.Group(); eg.position.set(e.x, e.y + 0.1, e.z);
    if (e.stalk) {
      const c = new THREE.CatmullRomCurve3([V(0, -e.stalk, -0.1), V(0.05, -e.stalk * 0.4, 0), V(0, 0, 0)]);
      eg.add(new THREE.Mesh(sweepGeometry(c, { tubular: 8, radial: 5, radius: (t) => 0.07 * (1 - t * 0.3) }), skin));
      eg.position.y += e.stalk;
    }
    const ball = new THREE.Mesh(new THREE.SphereGeometry(e.r, 12, 10), scleraMat); eg.add(ball);
    const irisMat = new THREE.MeshStandardMaterial({ map: T[e.iris], roughness: 0.1, emissive: 0xffffff, emissiveMap: T[e.iris], emissiveIntensity: 0.35 });
    const iris = new THREE.Mesh(new THREE.CircleGeometry(e.r * 0.62, 16), irisMat); iris.position.z = e.r * 0.93; ball.add(iris);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(e.r * 1.08, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), skin);
    lid.rotation.x = -1.6; eg.add(lid);
    body.add(eg);
    eyes.push({ g: eg, ball, lid, blinkT: rng() * 4 });
  }

  let bulb = null, flame = null;
  if (spec.lure) {
    bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.6, 0.9) }));
    bulb.position.set(0, 1.85, 1.2); body.add(bulb);
  }
  if (spec.candle) {
    flame = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 0.5) }));
    flame.scale.set(1, 2, 1); flame.position.set(0.6, 1.68, 0.1); body.add(flame);
  }

  return { spec, root, body, mouth, cavity, jaw, teeth: teethMesh, card, cardCanvas, cardTex, eyes, bulb, flame, rng, open: 0, want: 0, here: false };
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
    opacity: 0; transform: translateY(-2px); transition: opacity .25s ease, transform .25s ease; pointer-events: none; }
  #toad-nav .toad.open .dest { opacity: .95; transform: none; }
  #toad-nav .toad.here .name { color: rgba(255,240,210,.95); }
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

    const style = document.createElement('style'); style.textContent = TOAD_CSS; document.head.appendChild(style);
    const el = this.el = document.createElement('div'); el.id = 'toad-nav'; el.setAttribute('hidden', '');
    el.innerHTML = `<div class="row" role="navigation" aria-label="Toad directory"><canvas aria-hidden="true"></canvas></div>
      <p class="quote" hidden></p>
      <ul class="sr" id="toad-list"></ul>`;
    document.body.appendChild(el);
    this.row = el.querySelector('.row');
    this.canvas = el.querySelector('canvas');
    this.quoteEl = el.querySelector('.quote');
    this.listEl = el.querySelector('#toad-list');

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 2.8, 0.1, 20);
    this.camera.position.set(0, 0.72, 4.1);
    this.camera.lookAt(0, 0.58, 0);
    this.scene.add(new THREE.HemisphereLight(0xffd4c4, 0x1a0a14, 0.9));
    const key = new THREE.DirectionalLight(0xffe6c8, 1.15); key.position.set(-1.6, 3.4, 5.5); this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xb8a0ff, 0.32); fill.position.set(4, 0.6, 2.2); this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0xff8aa0, 0.28); rim.position.set(-3, 0.2, -2); this.scene.add(rim);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: false, powerPreference: 'low-power', stencil: false, premultipliedAlpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.55;
    this.renderer.info.autoReset = true;

    this.items = TOADS.map((spec, i) => {
      const toad = makeToad(spec);
      toad.root.position.set((i - (TOADS.length - 1) / 2) * SPACING, 0, 0);
      this.scene.add(toad.root);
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
      // touchend (not pointerenter) opens on a first tap, so a finger landing doesn't also travel
      btn.addEventListener('touchstart', (e) => { e.stopPropagation(); }, { passive: true });
      btn.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); this.activate(spec.id); }, { passive: false });
      btn.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
      this.row.appendChild(btn);
      const li = document.createElement('li');
      li.textContent = spec.travel === false ? `${spec.name}: ${spec.dest} (opens a quote)` : `${spec.name}: ${spec.dest}`;
      this.listEl.appendChild(li);
      toad.btn = btn;
      return toad;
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
  }

  _label(spec, open) {
    if (spec.id === 'quotes') return open ? `${spec.name}. ${spec.dest}. ${this.quote}` : `${spec.name}. ${spec.dest}. Opens a quote.`;
    return open ? `${spec.name}. ${spec.dest}. Travel there.` : `${spec.name}. ${spec.dest}.`;
  }

  _setQuote(text, reveal) {
    this.quote = text;
    const w = this.items.find((t) => t.spec.id === 'quotes');
    if (w) {
      paintCard(w.cardCanvas, text, { quote: true });
      w.cardTex.needsUpdate = true;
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
    const needW = SPACING * (TOADS.length - 1) + 1.7;
    const needH = 2.05;
    const visH = Math.max(needH, needW / this.camera.aspect) * 1.08;
    const dist = this.camera.position.distanceTo(new THREE.Vector3(0, 0.58, 0));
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

  /** the cemetery has no toads (they're all underground) */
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
    // Works shares Mortimer with the Motors lot. Encounters has no toad, so none is "here".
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

  /** first activation opens; a second on an already-open mouth travels (or draws a new quote). */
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
      const breath = Math.sin(t * 1.25 + c.spec.seed) * 0.03;
      const lean = c.open * 0.18;
      c.body.rotation.z = (c.spec.crooked ? 0.1 : 0) + Math.sin(t * 0.7 + c.spec.seed) * 0.03;
      c.body.rotation.x = -lean + breath * 0.4;
      const sq = 1 + breath * (1 - c.open * 0.4);
      c.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      c.root.position.z = c.open * 0.28;
      c.cavity.scale.set(1.35 + c.open * 0.1, 0.1 + c.open * 0.95, 0.5 + c.open * 0.3);
      c.jaw.rotation.x = c.open * 0.9;
      c.teeth.position.y = c.open * 0.14;
      c.card.position.set(0, 0.02 + c.open * 0.1, 0.1 + c.open * 0.32);
      c.card.rotation.x = -0.12;
      c.card.material.opacity = Math.max(0, (c.open - 0.18) / 0.65);
      for (const e of c.eyes) {
        e.blinkT -= dt;
        let lid = -1.6;
        if (e.blinkT < 0) { lid = 1.45; moving = true; if (e.blinkT < -0.12) e.blinkT = 1.6 + c.rng() * 5; }
        e.lid.rotation.x += (lid - e.lid.rotation.x) * Math.min(1, dt * 22);
        e.ball.rotation.y = Math.sin(t * 0.4 + c.spec.seed) * 0.12;
        e.ball.rotation.x = -0.08 - c.open * 0.08;
      }
      if (c.bulb) { const k = 1 + 0.35 * Math.sin(t * 3 + c.spec.seed) + c.open * 0.35; c.bulb.material.color.setRGB(2.2 * k, 2.6 * k, 0.9 * k); }
      if (c.flame) { c.flame.scale.set(1, 1.8 + Math.sin(t * 13) * 0.3, 1); moving = true; }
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
