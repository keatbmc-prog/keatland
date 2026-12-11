// The maker's wall: frames and shelves on the barn boards, filled from gallery.config.js. Empty slots are
// veiled (a cloth over a frame, a covered shape on a shelf). Photos load as textures, models as glTF.
// Frames, shelves and veils are merged (three draws for the whole wall); each real piece adds its own.
// Up to 5 photos hang in the top row of frames (the old wall: 3 frames over 3 shelves). More than 5 photos
// turns the shelf row into a second row of frames (5 over 4 for nine), with a low row of shelves beneath
// kept for models (a couple of veiled spots when there are none yet).
import * as THREE from 'three';
import { GALLERY } from './gallery.config.js';
import { SPOTS } from './layout.js';
import { Bin, box, lump, C, rnd } from './kit.js';

const base = () => (import.meta.env?.BASE_URL ?? '/');
const url = (src) => (/^(https?:|data:|blob:|\/)/.test(src) ? src : base() + src);

export function layoutSlots(pieces, minSlots = 6) {
  const photos = pieces.filter((p) => p.kind === 'photo'), models = pieces.filter((p) => p.kind === 'model');
  const g = SPOTS.gallery, span = g.z1 - g.z0, slots = [];
  if (photos.length <= 5) { // the original wall: frames on top, shelves below
    const cols = Math.min(5, Math.max(Math.ceil(minSlots / 2), photos.length, models.length));
    const step = span / cols;
    for (let c = 0; c < cols; c++) {
      const z = g.z0 + step * (c + 0.5);
      slots.push({ kind: 'photo', row: 0, col: c, z, y: g.y1 - 0.38, w: Math.min(0.8, step * 0.78), h: 0.6, piece: photos[c] ?? null });
      slots.push({ kind: 'model', row: 1, col: c, z, y: g.y0 + 0.05, w: Math.min(0.7, step * 0.8), piece: models[c] ?? null });
    }
    return slots;
  }
  const rows = []; for (let i = 0; i < photos.length; i += 5) rows.push(photos.slice(i, i + 5));
  const top = 2.5, bottom = rows.length > 2 ? 0.98 : 1.0, band = (top - bottom) / rows.length;
  rows.forEach((row, r) => {
    const step = span / Math.max(row.length, rows.length > 1 && r === 0 ? 5 : row.length), off = (span - step * row.length) / 2;
    row.forEach((p, c) => {
      const a = p.aspect ?? 0.75, maxH = Math.min(0.7, band - 0.1), maxW = Math.min(0.8, step * 0.86);
      let h = maxH, w = h * a; if (w > maxW) { w = maxW; h = w / a; }
      slots.push({ kind: 'photo', row: r, col: c, z: g.z1 - off - step * (c + 0.5), y: top - band * (r + 0.5) + 0.01, w, h, fixed: true, piece: p });
    });
  });
  const n = Math.max(2, models.length), step = span / Math.max(n, 3), off = (span - step * n) / 2;
  for (let c = 0; c < n; c++) slots.push({ kind: 'model', row: rows.length, col: c, z: g.z1 - off - step * (c + 0.5), y: 0.6, w: Math.min(0.7, step * 0.8), piece: models[c] ?? null });
  return slots;
}

export function buildGallery({ site, materials, quality, config = GALLERY }) {
  const mob = !!quality.mobile, group = new THREE.Group(); group.name = 'smithy:gallery'; site.add(group);
  const X = SPOTS.gallery.x + 0.04; // just off the boards
  let built = [];
  const api = { group, slots: [], loaded: 0, failed: 0 };
  function build(cfg) {
    for (const o of built) { group.remove(o); o.geometry?.dispose(); }
    built = []; api.loaded = 0; api.failed = 0;
    const slots = layoutSlots(cfg.pieces ?? [], cfg.minSlots ?? 6);
    const frames = new Bin(), veils = new Bin(), iron = new Bin();
    for (const s of slots) {
      if (s.kind === 'photo') {
        const w = s.w; let h = s.fixed ? s.h : s.piece?.aspect ? Math.min(0.72, w / s.piece.aspect) : s.h; s.h = h;
        const t = 0.045;
        for (const [dy, dz, ww, hh] of [[h / 2, 0, w + t, t], [-h / 2, 0, w + t, t], [0, w / 2, t, h], [0, -w / 2, t, h]]) frames.add(box(0.035, hh, ww, X + 0.018, s.y + dy, s.z + dz), C(0x4a3624).multiplyScalar(0.8 + Math.random() * 0.3), 1);
        iron.add(box(0.012, 0.012, 0.012, X + 0.04, s.y + h / 2 + 0.09, s.z), C(0x222222)); // the nail
        if (!s.piece) { // a cloth hung over the empty frame: lumpy, hanging longer at the bottom
          const g = new THREE.PlaneGeometry(w + 0.12, h + 0.22, 10, 12); g.rotateY(Math.PI / 2); const p = g.attributes.position;
          for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i), u = (h / 2 + 0.11 - y) / (h + 0.22); p.setX(i, 0.03 + Math.abs(Math.sin(z * 9 + s.col) * Math.sin(y * 7)) * 0.025 * (0.4 + u) + (Math.abs(z) > w / 2 ? -0.01 : 0)); p.setY(i, y - u * u * 0.05 * Math.cos(z * 4)); }
          g.computeVertexNormals(); g.translate(X + 0.02, s.y - 0.06, s.z); veils.add(g, C(0x6a5a48).multiplyScalar(0.75 + 0.2 * Math.sin(s.col * 2.1)), 1.5);
        }
      } else {
        const w = s.w; frames.add(box(0.26, 0.035, w, X + 0.13, s.y, s.z), C(0x5a4430), 1);
        for (const dz of [-w * 0.38, w * 0.38]) iron.add(box(0.2, 0.02, 0.02, X + 0.1, s.y - 0.07, s.z + dz, 0, 0, -0.6), C(0x2a2624));
        if (!s.piece) { veils.add(lump(0.13, X + 0.13, s.y + 0.1, s.z, 0.35, 40 + s.col, 1.0, 0.75, 1.8, 1), C(0x5e5040).multiplyScalar(0.8 + 0.15 * Math.cos(s.col))); }
      }
    }
    for (const [bin, mat, name] of [[frames, materials.wood, 'frames'], [veils, materials.cloth, 'veils'], [iron, materials.iron, 'iron']]) { const m = bin.mesh(mat, 'smithy:gallery:' + name); if (m) { m.receiveShadow = true; group.add(m); built.push(m); } }
    api.slots = slots;
    for (const s of slots) if (s.piece) (s.kind === 'photo' ? hangPhoto : placeModel)(s);
    return slots;
  }
  function hangPhoto(s) {
    new THREE.TextureLoader().load(url(s.piece.src), (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = mob ? 1 : 4;
      const a = s.piece.aspect ?? tex.image.width / tex.image.height; let w = s.w - 0.01, h = w / a; const maxH = s.fixed ? s.h - 0.01 : 0.72; if (h > maxH) { h = maxH; w = h * a; }
      // a print under glass: lit by the wall lamp, lifted a little so the knives read in the dusk shop
      const mat = mob ? new THREE.MeshLambertMaterial({ map: tex }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 });
      mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = tex; mat.emissiveIntensity = mob ? 0.32 : 0.28;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.rotation.y = Math.PI / 2; m.position.set(X + 0.03, s.y, s.z); m.name = 'smithy:work'; m.userData.title = s.piece.title ?? ''; group.add(m); built.push(m); api.loaded++;
    }, undefined, () => { api.failed++; });
  }
  function placeModel(s) {
    import('three/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) => new GLTFLoader().load(url(s.piece.src), (gltf) => {
      const o = gltf.scene, bb = new THREE.Box3().setFromObject(o), sz = bb.getSize(new THREE.Vector3()), k = (s.piece.size ?? 0.4) / Math.max(sz.x, sz.y, sz.z, 1e-3);
      o.scale.setScalar(k); o.rotation.y = s.piece.yaw ?? 0; o.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(o), c = b2.getCenter(new THREE.Vector3());
      o.position.set(X + 0.13 - c.x, s.y + 0.018 - b2.min.y, s.z - c.z); o.userData.title = s.piece.title ?? ''; o.name = 'smithy:work'; group.add(o); built.push(o); api.loaded++;
    }, undefined, () => { api.failed++; })).catch(() => { api.failed++; });
  }
  build(config);
  api.rebuild = (cfg) => build(cfg);
  void rnd;
  return api;
}
