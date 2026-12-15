// The story realm's art-direction pass (High-on-Life-ish): runs once after the realm is built.
//  1. Sweeps every MeshStandardMaterial under the story and Works roots into the toon kit with
//     per-zone rim / shadow colours (materials shared with the hub are cloned first, so the hub,
//     the gallery and the jungle are untouched).
//  2. Dresses each zone with "alive" organic pieces: goopy alien plants and boulders round the lot,
//     eyes on the Keatland Motors pylon and over the Reception door, eyes and fleshy growths in the
//     Backrooms wallpaper, eyes on the Works vats, and Yesterkeat's speaker critters in both.
//  3. Remodels the architecture (second pass): every static mesh in the realm is tessellated (to a
//     budget set by the quality tier) and moved by a shared world-space warp field, so Reception, the
//     Backrooms walls and doorways and the factory hall bulge, sway and melt softly without cracks,
//     floors stay where the collision says they are, and the Backrooms loop stays seamless. On top:
//     Reception gets soft rounded edges (fat corner and roof-edge rolls, a puffy awning, a pillowy
//     roof), the pylon goes goopy, the Backrooms ceilings drip, the factory grows fleshy ribs, its
//     pipes peristalt and its vats are veined, swelling organs.
// update(dt, t, camera, realm) animates the shared toon time, the eyes and the critters.
import * as THREE from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toonify, TOON, PA, punch, warpField, warpAt } from './toon.js';
import { WORKS } from '../../zones/works/layout.js';
import { toonMat, PAL } from './goop.js';
import { S, SL, FLOOR } from '../layout.js';
import { mulberry32 } from '../../core/noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

const ZONES = {
  lot: { rim: 0xff8ac8, shade: 0x3a5a8a, sat: 1.3, shadeK: 0.3 },
  reception: { rim: 0x3ef0ff, shade: 0x6a2a90, sat: 1.4, grad: 0.75, gradY0: -0.2, gradY1: 5.5 },
  backrooms: { rim: 0xb4ff3a, shade: 0x9a9a3a, sat: 1.3, shadeK: 0.2 }, // stays yellowed and liminal, just more alive
  works: { rim: 0x30e8ff, shade: 0x4a1a8a, sat: 1.35, grad: 0.55, gradY0: -1, gradY1: 22 },
};

function zoneOfStory(p) {
  const x = p.x - S.x, z = p.z - S.z;
  if (z < -36 || x > 18) return 'backrooms';
  if (x > SL.rx0 - 0.5 && x < SL.rx1 + 0.5 && z > SL.rz0 - 0.5 && z < SL.rz1 + 0.5) return 'reception';
  return 'lot';
}

export function restyleStory({ scene, story, works, collision, quality, keep = [] }) {
  const roots = [story.root, works.root];
  // materials used anywhere else in the scene (hub, gallery, jungle) must not change
  const shared = new Set(keep); // `keep`: library materials zones built later may still use (lazy zone building)
  const inRoots = (o) => { for (let q = o; q; q = q.parent) if (roots.includes(q) || q === story.sky) return true; return false; };
  scene.traverse((o) => { if (!o.material || inRoots(o)) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => shared.add(m)); });
  const clones = new Map();
  const tmp = new THREE.Vector3(), sph = new THREE.Sphere();
  const D = quality.detail;

  // ---- the warp fields (one per realm). Story: soft, period 15 in x (the Backrooms loop jumps 15 m),
  // with a goopy hot-spot on the Keatland Motors pylon. Works: big, slow, cathedral-scale sag.
  const pylonW = SL.pylon.clone().add(S);
  const storyWarp = warpField({ amp: 0.28, base: S.y + FLOOR, h: 3.4, period: 15, breathe: 0.35, hot: pylonW, hotR: 9, hotAmp: 0.75 });
  const worksWarp = warpField({ amp: 0.6, base: WORKS.y + 0.05, h: 24, period: 30, breathe: 0.25 });
  const useWarp = quality.warp !== false; // phones: no per-vertex architecture warp (and no tessellation)
  if (!useWarp) for (const W of [storyWarp, worksWarp]) { W.uWarpAmp.value = 0; W.uWarpHotAmp.value = 0; }
  const noWarp = new Set(); // materials on anything that moves on its own, or must not bend
  const noWarpRoots = [works.flood?.group, works.flood?.mesh, ...(Object.values(works.cast || {}).filter((v) => v?.isObject3D))].filter(Boolean);
  const warpable = (o) => {
    if (o.isSprite || o.isPoints || o.isLine || o.userData.noWarp) return false;
    for (let q = o; q; q = q.parent) { if (q.name?.startsWith('figure:') || noWarpRoots.includes(q) || q.userData?.noWarp) return false; }
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    return o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() < 160;
  };
  for (const r of roots) r.traverse((o) => { if (o.isMesh && o.material && !warpable(o)) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => noWarp.add(m)); });
  // ---- tessellation so flat walls have vertices to bend (budgeted by the quality tier)
  const edge = D >= 1 ? 0.6 : D >= 0.8 ? 0.85 : 1.3;
  const perMesh = Math.round(90000 * D); let triBudget = Math.round(1400000 * D);
  const tessCache = new Map(); const stats = { tess: [], skipped: [] };
  const tessellate = (o, scale) => {
    const g = o.geometry;
    if (o.isInstancedMesh || o.isSkinnedMesh || !g.attributes.position || g.morphAttributes?.position) return;
    if (tessCache.has(g)) { o.geometry = tessCache.get(g); return; }
    const ws = o.matrixWorld.getMaxScaleOnAxis() || 1; let e = (edge * scale) / ws, out = null;
    // multi-material geometry (the tiled boxes): tessellate each group on its own and merge them back with groups
    const multi = Array.isArray(o.material) && g.groups?.length;
    const ng = multi ? (g.index ? g.toNonIndexed() : g) : g;
    const parts = multi ? ng.groups.map((gr) => { const sub = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(ng.attributes)) sub.setAttribute(k, new THREE.BufferAttribute(a.array.slice(gr.start * a.itemSize, (gr.start + gr.count) * a.itemSize), a.itemSize, a.normalized)); return { sub, mi: gr.materialIndex }; }) : null;
    const run = (e) => {
      if (!multi) return new TessellateModifier(e, 24).modify(g);
      const subs = parts.map(({ sub }) => new TessellateModifier(e, 24).modify(sub));
      const m = mergeGeometries(subs, true); subs.forEach((x) => x.dispose());
      if (!m) return null; m.groups.forEach((gr, i) => { gr.materialIndex = parts[i].mi; }); return m;
    };
    for (let k = 0; k < 4; k++, e *= 1.7) {
      const t = run(e); if (!t) break;
      const tris = t.attributes.position.count / 3;
      if (tris <= perMesh && tris <= triBudget) { out = t; triBudget -= tris; break; }
      t.dispose();
    }
    if (!out) { stats.skipped.push([o.name || o.parent?.name, g.attributes.position.count / 3]); return; }
    stats.tess.push([o.name || o.parent?.name, g.attributes.position.count / 3, out.attributes.position.count / 3]);
    out.computeBoundingSphere(); out.boundingSphere.radius += 1.5;
    tessCache.set(g, out); o.geometry = out;
  };

  const sweep = (root, zoneFn) => {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      let figure = false; for (let q = o; q; q = q.parent) if (q.name?.startsWith('figure:')) { figure = true; break; }
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      sph.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
      const big = sph.radius > 3.5;
      const zone = zoneFn(sph.radius > 1 ? sph.center : o.getWorldPosition(tmp)); // merged meshes sit at the root origin: use their bounds
      const Z = ZONES[zone];
      const field = root === works.root ? worksWarp : storyWarp;
      const bend = useWarp && !figure && warpable(o) && !(Array.isArray(o.material) ? o.material : [o.material]).some((m) => noWarp.has(m) || (m.userData.toon && !m.userData.toonOpts?.warp));
      if (bend && sph.radius > 0.4 && !(zone === 'lot' && sph.radius > 40) && !(Array.isArray(o.material) ? o.material : [o.material]).some((m) => m.userData.toon || m.userData.role === 'pipe')) tessellate(o, root === works.root ? 2.2 : 1);
      if (bend) { o.geometry.computeBoundingSphere(); o.geometry.boundingSphere.radius += 1.5; }
      const fix = (m) => {
        if (!m.isMeshStandardMaterial || m.userData.toon || m.userData.noToon) return m;
        if (shared.has(m)) { if (!clones.has(m)) { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; clones.set(m, c); } m = clones.get(m); if (m.userData.toon) return m; }
        if (!m.map && m.color) punch(m.color, { sat: figure ? 1.25 : 1.35 });
        // the ground outside: candy-orange sand, slate blue-grey asphalt and pavement (not lavender)
        if (zone === 'lot' && big && m.map && m.color) m.color.set(sph.radius > 500 ? 0xffa066 : 0xbcc6d6);
        if (m.metalness > 0.5) { m.metalness *= 0.7; m.roughness = Math.min(1, m.roughness * 0.8); }
        if (m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() !== 0) m.emissiveIntensity *= 1.5;
        return toonify(m, figure
          ? { rim: zone === 'backrooms' ? 0x3af0ff : 0xff7ad8, rimK: 0.5, rimP: 2.6, sat: 1.25, shade: 0x6a2a9a, shadeK: 0.35, bands: 3, soft: 0.45 }
          : { rim: Z.rim, shade: Z.shade, shadeK: Z.shadeK ?? 0.5, sat: Z.sat, rimK: big ? 0.1 : 0.42, rimP: big ? 4.5 : 3.0, bands: big ? 4 : 3,
            grad: Z.grad ?? 0, gradY0: (root === works.root ? WORKS.y : S.y) + (Z.gradY0 ?? 0), gradY1: (root === works.root ? WORKS.y : S.y) + (Z.gradY1 ?? 4),
            warp: bend ? field : null,
            peri: m.userData.role === 'pipe' ? 0.16 : 0, organ: m.userData.role === 'organ' ? 0.32 : 0 });
      };
      o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material);
    });
  };

  const rng = mulberry32(4242);
  const alive = []; // { update(dt, t, cam), pos (world), realm }

  // ------------------------------------------------------------------ goop dressing removed (facility-route): the lot's alien plants,
  // goop boulders and boulder eyes, the pylon eyes and blob, the Reception door eyes and brow, the Backrooms eyes, growths
  // and speaker critters, and the Works vat eyes and speaker critters.
  const lot = new THREE.Group(); lot.name = 'style:lot'; story.root.add(lot);
  const pinned = [];
  const br = new THREE.Group(); br.name = 'style:backrooms'; story.root.add(br);
  const walls = (story.back.walls || []).filter((w) => Math.hypot(w.x2 - w.x1, w.z2 - w.z1) > 2);
  const roomAt = (x, z) => story.back.plan.at(x, z);
  const critters = [];
  const F = works.factory, wg = new THREE.Group(); wg.name = 'style:works'; works.root.add(wg);

  // ------------------------------------------------------------------ second pass: remodelled architecture
  const sw = useWarp ? { warp: storyWarp } : {}, ww = useWarp ? { warp: worksWarp } : {};
  const followers = []; // props stuck to warped surfaces ride the field: { o, base (local), w (world at rest), W, realm }
  const follow = (o, W, realm) => { o.updateWorldMatrix(true, false); const q = o.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); followers.push({ o, base: o.position.clone(), w: o.getWorldPosition(new THREE.Vector3()), W, realm, q, s: (o.parent?.matrixWorld.getMaxScaleOnAxis() || 1) }); };
  // Reception: the bulbous rolls, corner columns, cushion roof, door lip and window sills were removed (facility-route).
  // the pylon goo drips and pool were removed (facility-route).
  // the Backrooms ceiling drips were removed (facility-route).
  // the factory rib arches, rib-end blobs and vat collars were removed (facility-route).
  // props pinned to walls ride the warp (eyes, rings, growths and drips in the Backrooms; Reception's door eyes)
  const rides = (o) => { let w = false; o.traverse((q) => { if (q.material?.userData?.toonOpts?.warp) w = true; }); return !w; }; // already bent by the shader
  for (const o of [...br.children, ...pinned]) if (rides(o)) follow(o, storyWarp, 'story');
  wg.children.forEach((o) => { if (rides(o)) follow(o, worksWarp, 'works'); });

  // the goo: deep and saturated under the hall lights instead of pastel (strong saturation, violet shadows, magenta rim)
  if (works.flood?.surface?.material) toonify(works.flood.surface.material, { rim: PAL.magenta, rimK: 0.22, rimP: 3.5, sat: 1.85, shade: 0x1a0a5a, shadeK: 0.6, bands: 4, soft: 0.7 });

  // sweep after dressing so the new pieces get zone rims too (already-toon materials are skipped)
  sweep(story.root, (p) => zoneOfStory(p));
  sweep(works.root, () => 'works');

  // the walls' warp at head height round the player (see CollisionWorld.wallShift): sampled at a few
  // heights between the shoulders and the top of the head, keeping the strongest push
  const shiftOut = { x: 0, z: 0 }, sp = new THREE.Vector3(), sd = new THREE.Vector3();
  const wallShift = (W) => (x, z) => {
    let bx = 0, bz = 0, bm = -1;
    for (const y of [1.25, 1.6, 1.9]) { sp.set(x, W.uWarpBase.value + y, z); warpAt(W, sp, TOON.time.value, sd); const m = sd.x * sd.x + sd.z * sd.z; if (m > bm) { bm = m; bx = sd.x; bz = sd.z; } }
    shiftOut.x = bx; shiftOut.z = bz; return shiftOut;
  };
  return {
    lot, backrooms: br, works: wg, stats,
    /** the wall shift for a realm (null when the architecture does not bend) */
    wallShift(realm) { return !useWarp ? null : realm === 'story' ? wallShift(storyWarp) : realm === 'works' ? wallShift(worksWarp) : null; },
    update(dt, t, camera, realm) {
      TOON.time.value = t;
      PA.talk = Math.max(0, PA.talk - dt);
      if (realm !== 'story' && realm !== 'works') return;
      if (useWarp) for (const f of followers) { if (f.realm !== realm) continue; warpAt(f.W, f.w, t, tmp); f.o.position.copy(f.base).addScaledVector(tmp.applyQuaternion(f.q), 1 / f.s); }
      const cw = camera.position;
      for (const a of alive) {
        if (a.realm !== realm) continue;
        if (a.p && a.p.distanceToSquared(cw) > (a.near ?? 90) ** 2) continue;
        a.e.update(dt, t, cw);
      }
      for (const { c, realm: r } of critters) if (r === realm) c.update(dt, t, cw);
    },
  };
}
