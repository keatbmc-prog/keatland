// THE SMITHY - a blacksmith's lean-to at dusk in the post oaks, reached through the sword's stone.
// buildSmithy() makes it (lazily, the first time the hub's lever is pulled); main.js shows it as the
// 'smithy' realm. Modules:
//   layout.js   where everything stands          shop.js      the building and still things (merged)
//   stations.js the fire, blower, belt, water,    metal.js     forgeable steel (heat, shape, polish)
//               bell, bulb                       work.js      steel + hammer + tongs + grinding/quench
//   fx.js       sparks, embers, smoke, steam      sounds.js    procedural audio (shed reverb)
//   demo.js     the cinder smith (ring the bell)  gallery.js   the maker's wall (gallery.config.js)
//   portal.js   the heat portal + its ride        gate.js      the lever and portal at the sword (hub)
//   persist.js  your steel and the work lights, kept in localStorage between visits
import * as THREE from 'three';
import { SM, SPOTS, BAY, APRON, ARRIVAL, smithyFloor, V, W } from './layout.js';
import { buildShop } from './shop.js';
import { buildStations } from './stations.js';
import { makeFx } from './fx.js';
import { buildCinderpeed } from './cinderpeed.js';
import { buildCrafting, SCRAP_TRAY } from './crafting.js';
import { buildWork } from './work.js';
import { buildGallery } from './gallery.js';
import { buildDemo } from './demo.js';
import { makePortal } from './portal.js';
import { openSmithySave } from './persist.js';
import { blobGeometry } from '../geometry/sweep.js';
import { organicMaterial } from '../materials/library.js';

export { SM, ARRIVAL };

export function buildSmithy({ scene, quality, collision, physics, camera, player, fp, audio, sounds, time }) {
  const mob = !!quality.mobile;
  const root = new THREE.Group(); root.name = 'smithy'; root.visible = false; scene.add(root);
  const site = new THREE.Group(); site.name = 'smithy:site'; site.position.copy(SM); root.add(site);
  const shop = buildShop({ site, quality });
  const fx = makeFx(quality); for (const p of fx.group) site.add(p);
  const stations = buildStations({ site, quality, materials: shop.materials, fx, sounds, time });
  const state = { active: false };
  let dirty = false;
  const changed = () => { dirty = true; };
  const mark = (...args) => resident.mark(...args);
  const saveSession = openSmithySave();
  const previous = saveSession.loaded;
  const work = buildWork({ root, quality, physics, stations, fx, sounds, camera, player, fp, audio, collision, mark, changed, saved: previous });
  const gallery = buildGallery({ site, materials: shop.materials, quality });
  const demo = buildDemo({ site, root, quality, stations, work, fx, sounds, time, camera });
  const resident = buildCinderpeed({ site, quality, camera, player, sounds, demo, stations, work, changed, saved: previous?.resident });
  const crafts = buildCrafting({ root, site, world: physics.world, tools: physics.tools, stations, work, quality, fx, sounds,
    mark, changed, scraps: resident.scatter, savedScrap: previous?.scrap });
  work.crafting = crafts;
  if (previous?.lights) stations.setWorkLights(true, true);
  const saveNow = () => {
    dirty = false;
    return saveSession.save(work, { lights: stations.lightsOn, resident: resident.snapshot(), scrap: crafts.stock });
  };
  const saveWhileActive = () => { if (state.active) saveNow(); };
  addEventListener('pagehide', saveWhileActive);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveWhileActive(); });

  // ---------------------------------------------------------------- the way back: the other half of the sword's stone, split open
  const R = SPOTS.stone, ry = R.yaw, n = V(Math.sin(ry), 0, Math.cos(ry)), tg = V(Math.cos(ry), 0, -Math.sin(ry));
  const stoneMat = organicMaterial({ color: 0x4a4744, color2: 0x1a1918, veinColor: 0xff7a2a, veinAmount: 1.1, veinScale: 1.6, breath: 0, roughness: 0.85, rim: 0.2, rimColor: 0x2a1a10, colorScale: 0.5 });
  const halves = [-1, 1].map((s) => { const g = blobGeometry(0.85, { detail: mob ? 3 : 4, noise: 0.3, noiseScale: 1.4, ridge: 0.12, squash: [0.75, 1.25, 1.0], seed: 12 + s }); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getX(i) * s < 0.05) p.setX(i, s * 0.05 + p.getX(i) * 0.15); g.computeVertexNormals(); g.rotateZ(-s * 0.1); g.translate(s * 0.72, 0.85, 0); return g; });
  const stone = new THREE.Group(); stone.position.copy(W(R.x, -0.05, R.z)); stone.rotation.y = ry; root.add(stone);
  for (const g of halves) { const m = new THREE.Mesh(g, stoneMat); m.castShadow = !mob; m.receiveShadow = true; stone.add(m); }
  const back = makePortal({ time, width: 1.05, height: 2.0, seed: 7.3 }); back.open = 1; back.mesh.position.set(0, 0.02, 0.05); stone.add(back.mesh);
  for (const s of [-1, 1]) collision.addObstacle({ x: stone.position.x + tg.x * s * 0.85, z: stone.position.z + tg.z * s * 0.85, r: 0.5, kind: 'smithy-stone', navigationOnly: true });
  const portalPos = stone.position.clone();
  const atReturn = (p) => { const d = p.clone().sub(portalPos); d.y = 0; const along = d.dot(n), side = d.dot(tg); return along < 0.55 && along > -0.5 && Math.abs(side) < 0.42; };

  // ---------------------------------------------------------------- collision: the dirt floor, the furniture, the tin walls
  collision.addGround((x, z) => smithyFloor(x, z));
  const L = (x, z) => [SM.x + x, SM.z + z];
  const block = (x, z, r, extra = {}) => { const [wx, wz] = L(x, z); return collision.addObstacle({ x: wx, z: wz, r, kind: 'smithy', navigationOnly: true, ...extra }); };
  block(-3.9, -3.55, 0.62); block(-1.55, -1.15, 0.36); block(-3.0, -1.05, 0.36); block(-0.6, -1.9, 0.3); block(-5.35, -3.5, 0.35);
  for (let x = 2.35; x <= 3.6; x += 0.4) block(x, -4.1, 0.38);
  for (let z = -3.0; z <= 1.2; z += 0.45) block(5.45, z, 0.5);
  for (let x = 0; x <= 1.5; x += 0.4) block(x, -4.3, 0.25);
  block(SCRAP_TRAY.x, SCRAP_TRAY.z, 0.43);
  block(-2.35, -4.0, 0.22); block(0.25, -4.3, 0.32); block(-5.6, 2.9, 0.45); block(5.7, 3.4, 0.5); block(-5.4, -1.8, 0.32);
  const wall = (x1, z1, x2, z2) => { const [a, b] = L(x1, z1), [c, d] = L(x2, z2); collision.addWall({ x1: a, z1: b, x2: c, z2: d, r: 0.12 }); };
  wall(BAY.x0, BAY.z0, BAY.x1, BAY.z0); wall(BAY.x0, BAY.z0, BAY.x0, BAY.z1); wall(BAY.x1, BAY.z0, BAY.x1, BAY.z1);
  // where props come to rest: the forge bed (in the fire), its brick rim, the anvil's face and horn, the tables, the quench drum's floor
  const F = SPOTS.forge.bed, A = SPOTS.anvil, Q = SPOTS.quench, ws = SPOTS.whetstone;
  const rects = [
    { ...F, y: F.y }, { x0: F.x0 - 0.2, x1: F.x1 + 0.2, z0: F.z0 - 0.2, z1: F.z1 + 0.22, y: SPOTS.forge.top },
    A.face, A.horn, SPOTS.toolTable, SPOTS.shelf, SPOTS.grinder.bench, SPOTS.bench,
    { x0: ws.x - 0.12, x1: ws.x + 0.12, z0: ws.z - 0.045, z1: ws.z + 0.045, y: ws.y + 0.02 },
  ];
  physics.world.addSurface((x, z, maxY) => {
    const lx = x - SM.x, lz = z - SM.z; if (lx < -7 || lx > 7 || lz < -5 || lz > 8) return null;
    if (Math.hypot(lx - Q.x, lz - Q.z) < Q.r - 0.02) return SM.y + Q.bottom;
    let best = null; for (const r of rects) if (lx > r.x0 && lx < r.x1 && lz > r.z0 && lz < r.z1) { const y = SM.y + r.y; if (y <= maxY && (best === null || y > best)) { best = y; if (r === rects[0]) break; } }
    return best;
  });

  // ---------------------------------------------------------------- what you can use (E / tap): the crank, the switch, the bell, the stock drum, the way back
  const RUN = { crank: () => stations.crankIt(), switch: () => stations.toggleGrinder(), ring: () => { stations.ringBell(); demo.begin(); } };
  const _v = new THREE.Vector3(), _d = new THREE.Vector3();
  function action(onReturn) {
    if (physics.holdingTool?.()) return null;
    const o = camera.position; camera.getWorldDirection(_d);
    if (Math.hypot(o.x - portalPos.x, o.z - portalPos.z) < 2.0) return { label: 'return', travel: true, touchStyle: 'slap', run: onReturn };
    let best = null, bd = 1e9;
    for (const a of stations.aims) {
      _v.copy(a.at).add(SM).sub(o); const t = _v.dot(_d), dist = _v.length(); if (dist > a.reach || t < 0.2) continue;
      const perp = Math.sqrt(Math.max(0, dist * dist - t * t)); if (perp > a.r + (quality.touch ? 0.1 : 0)) continue;
      if (perp < bd) { bd = perp; best = a; }
    }
    if (best) return { label: typeof best.label === 'function' ? best.label() : best.label, touchStyle: best.touch ?? 'poke', run: best.run ?? RUN[best.id], repeat: !!best.repeat };
    return null;
  }

  // ---------------------------------------------------------------- per frame
  const forgeAt = W(SPOTS.forge.x, 1.0, SPOTS.forge.z);
  let flyT = 0, saveT = 4, dirtyT = 0, departed = 0;
  function setActive(on) {
    if (state.active === on) return;
    state.active = on; root.visible = on; resident.setActive(on);
    if (on && departed) {
      const cool = Math.exp(-(Date.now() - departed) / 90000);
      const coolPiece = (wp) => {
        for (let i = 0; i <= wp.n; i++) wp.temp[i] = 22 + (wp.temp[i] - 22) * cool;
        wp.writeAttrs();
      };
      for (const wp of work.pieces) {
        coolPiece(wp);
        for (const { piece } of wp.components) coolPiece(piece);
      }
    }
    if (!on) departed = Date.now();
    sounds.dusk(on); if (!on) { sounds.forge(forgeAt, 0); sounds.hiss(forgeAt, 0); sounds.grinder(forgeAt, false, 0); }
    if (!on) saveNow();
  }
  function update(dt, t) {
    if (!state.active) return;
    saveT -= dt; dirtyT = dirty ? dirtyT + dt : 0;
    if (saveT < 0 || dirtyT > 0.8) { saveT = 4; dirtyT = 0; saveNow(); }
    stations.update(dt, t); work.update(dt); resident.update(dt, t); demo.update(dt, t); fx.update(dt, 0.005);
    sounds.forge(forgeAt, stations.intensity());
    shop.sky.material.uniforms.uTime.value = t; shop.sky.position.copy(camera.position).sub(SM);
    flyT -= dt; if (flyT < 0) { flyT = mob ? 0.7 : 0.35; const a = Math.random() * Math.PI * 2, r = 7.5 + Math.random() * 9; fx.firefly(V(Math.cos(a) * r, 0.4 + Math.random() * 1.8, 1.5 + Math.sin(a) * r)); }
  }
  const api = { root, site, shop, stations, work, gallery, demo, fx, sightings: resident.sightings, stone, returnPortal: back, returnNormal: n, arrival: ARRIVAL, portalPos, atReturn, action, setActive, update, state, floor: smithyFloor, saveNow };
  if (import.meta.env.DEV) api.dev = {
    cinderpeed: resident.debug,
    stock: (kind) => work.restock(kind, W(5.44, 1.01, -2.2)),
    heat: (wp, temperature = 1120) => { wp.temp.fill(temperature); wp.writeAttrs(true); },
    operate: (kind, wp, ring, mode = 'face') => crafts.operate(kind, { kind: 'bar', wp, ring, mode, point: wp.ringWorld(ring) }),
    save: saveNow,
  };
  return api;
}
