import * as THREE from 'three';
import { RING_FIELDS, Workpiece } from './metal.js';
import { SM, SPOTS, V, W } from './layout.js';
import { Bin, box, cyl } from './kit.js';
import { toolPose } from '../fun/physics/tools.js';

const TOOL_LEDGE = { x0: 5.59, x1: 6.09, z0: -2.73, z1: -1.86, y: 1.24 };
const PAD = { x0: 5.01, x1: 5.87, z0: -2.92, z1: -1.47, y: 0.925 };
export const SCRAP_TRAY = { x: -4.9, z: 0.31 };
const TRAY = { x0: SCRAP_TRAY.x - 0.4, x1: SCRAP_TRAY.x + 0.41, z0: SCRAP_TRAY.z - 0.31, z1: SCRAP_TRAY.z + 0.32, y: 0.46 };
const TRAY_LEVER = V(SCRAP_TRAY.x + 0.36, 0.87, SCRAP_TRAY.z - 0.11);
const DISPLAY = Array.from({ length: 5 }, (_, i) => V(5.76, 1.29 + (i % 2) * 0.31, -0.16 + i * 0.29));
const within = (p, r, margin = 0) => p.x >= r.x0 - margin && p.x <= r.x1 + margin && p.z >= r.z0 - margin && p.z <= r.z1 + margin;
const rivetGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.016, 7);
const rivetMat = new THREE.MeshStandardMaterial({ color: 0x77716a, roughness: 0.65, metalness: 0.55 });

/** Resample both sides of a cut onto the same fixed ring budget. The cut plane and poses
 * survive resampling, and each fragment retains its share of the original mass. */
export function splitPiece(wp, ring, quality) {
  const n = wp.n;
  if (ring < 3 || ring > n - 3 || wp.components.length || wp.length < 0.045) return null;
  const source = Object.fromEntries(RING_FIELDS.map((key) => [key, wp[key].slice()]));
  const right = new Workpiece(wp.kind, { quality });
  const initialMass = wp.mass, leftMass = initialMass * wp.volume(0, ring) / wp.volume();
  const q = wp.mesh.quaternion.clone(), at = wp.mesh.position.clone();
  const start = wp.centers[0].clone(), cut = wp.centers[ring].clone();
  const lerp = (a, t) => THREE.MathUtils.lerp(a[Math.floor(t)], a[Math.min(a.length - 1, Math.ceil(t))], t % 1);
  function fill(out, from, to, origin, mass) {
    const step = (to - from) / n;
    out.hardened = wp.hardened; out.heatCredit = wp.heatCredit;
    out.transformed = true;
    for (const key of RING_FIELDS) {
      for (let i = 0; i < out[key].length; i++) {
        const u = from + i * step;
        out[key][i] = key === 'ds' ? lerp(source.ds, u) * step :
          key === 'bend' ? (i ? lerp(source.bend, u) * step : 0) :
          key === 'holes' ? source.holes[Math.floor(u)] : lerp(source[key], u);
      }
    }
    out.mass = mass;
    out.mesh.quaternion.copy(q);
    out.reindex(); out.rebuild(-1); out.writeAttrs(true);
    out.mesh.position.copy(at).add(origin.applyQuaternion(q)).sub(out.centers[0].clone().applyQuaternion(q));
    out.mesh.updateMatrixWorld(true); out.syncBody();
  }
  fill(wp, 0, ring, start, leftMass);
  const a = Math.atan2(wp._tz[n], wp._tx[n]);
  fill(right, ring, n, cut, initialMass - leftMass);
  const end = right.centers[0].clone().applyQuaternion(q).add(right.mesh.position);
  right.mesh.rotateY(-a);
  right.mesh.position.copy(end).sub(right.centers[0].clone().applyQuaternion(right.mesh.quaternion));
  return right;
}

export function attachComponent(parent, piece, joint, at) {
  parent.mesh.add(piece.mesh);
  piece.mesh.updateMatrix();
  parent.components.push({ piece, joint, at });
  if (joint === 'rivet') {
    const pin = new THREE.Mesh(rivetGeo, rivetMat);
    pin.position.fromArray(at);
    parent.mesh.add(pin);
  }
}

export function equipmentKind(wp) {
  if (wp.material === 'wood' && wp.components.length === 1 && wp.components[0].piece.material === 'steel' && wp.length >= 0.18) {
    const head = wp.components[0].piece;
    if (head.mass >= 0.085 && head.length < 0.19 && wp.w[wp.n >> 1] < 0.032) return 'crafted hammer';
  }
  if (wp.material === 'steel' && wp.length >= 0.2 && wp.components.length === 1 &&
      wp.components[0].joint === 'rivet' && wp.components[0].piece.material === 'steel' &&
      wp.components[0].piece.length >= 0.2 && wp.bend.every((v) => Math.abs(v) < 0.2)) return 'crafted tongs';
  if (wp.material === 'steel' && !wp.components.length && wp.hardened && wp.length >= 0.09 &&
    wp.w[wp.n] < wp.w[wp.n >> 1] * 0.68 && wp.polish[wp.n] >= 0.45) return 'crafted chisel';
  return null;
}

function hardware(kind) {
  const b = new Bin();
  b.add(cyl(0.018, 0.019, 0.15, 0, 0, 0, 8, Math.PI / 2), 0x8f5d37);
  if (kind === 'shave') {
    b.add(box(0.17, 0.014, 0.045, 0, 0, -0.085), 0x989898);
    for (const x of [-0.09, 0.09]) b.add(box(0.035, 0.035, 0.13, x, 0, -0.07), 0x905c33);
  } else {
    const r = kind === 'drill' ? 0.009 : 0.015;
    b.add(cyl(r * 0.6, r, 0.14, 0, 0, -0.13, 8, Math.PI / 2), 0x646067);
    if (kind === 'cut') b.add(box(0.047, 0.013, 0.045, 0, 0, -0.21), 0xb7a797);
    if (kind === 'drill') b.add(box(0.14, 0.018, 0.024, 0.025, 0, -0.045), 0x6e5d4b);
  }
  return b;
}

export function buildCrafting({ root, site, world, tools, stations, work, quality, fx, sounds, mark, changed, scraps, savedScrap }) {
  const material = work.toolMaterial, clock = new Map();
  const stock = { steel: 0, wood: 0 };
  for (const k of Object.keys(stock)) if (Number.isFinite(savedScrap?.[k])) stock[k] = Math.max(0, Math.min(30, savedScrap[k]));
  const furniture = new Bin();
  furniture.add(box(0.5, 0.028, 0.87, 5.84, TOOL_LEDGE.y - 0.014, -2.295), 0x5a4439);
  furniture.add(box(0.86, 0.025, 1.45, 5.44, PAD.y - 0.0125, -2.195), 0x544136);
  for (const z of [-2.8, -1.6]) furniture.add(box(0.47, 0.065, 0.035, 5.61, PAD.y + 0.02, z), 0x544b42);
  const { x: sx, z: sz } = SCRAP_TRAY;
  furniture.add(box(0.83, 0.09, 0.66, sx, 0.414, sz), 0x473829);
  for (const dx of [-0.38, 0.38]) furniture.add(box(0.06, 0.16, 0.66, sx + dx, 0.49, sz), 0x514339);
  for (const dz of [-0.3, 0.29]) furniture.add(box(0.83, 0.16, 0.06, sx, 0.49, sz + dz), 0x514339);
  for (const dx of [-0.32, 0.32]) furniture.add(box(0.09, 0.41, 0.52, sx + dx, 0.205, sz), 0x3e312a);
  furniture.add(box(0.045, 0.48, 0.045, TRAY_LEVER.x, 0.66, TRAY_LEVER.z, 0.12), 0x716660);
  furniture.add(cyl(0.048, 0.031, 0.065, TRAY_LEVER.x, TRAY_LEVER.y, TRAY_LEVER.z), 0x976247);
  for (const p of DISPLAY) furniture.add(box(0.34, 0.024, 0.27, 5.86, p.y - 0.04, p.z), 0x5a4439);
  site.add(furniture.mesh(material, 'smithy:workbench-and-scrap'));
  world.addSurface((x, z, maxY) => {
    const lx = x - SM.x, lz = z - SM.z;
    for (const r of [TOOL_LEDGE, PAD, TRAY]) if (SM.y + r.y <= maxY && lx >= r.x0 && lx <= r.x1 && lz >= r.z0 && lz <= r.z1) return SM.y + r.y;
    return null;
  });

  const available = (p) => p.body && !p.body.held && !p.clamped && !p.demo && p.displayed == null;
  const onPad = (p) => within(p.body.center.clone().sub(SM), PAD, 0.04) && Math.abs(p.body.bottom - SM.y - PAD.y) < 0.17;
  function fasten(wp, ring) {
    if (!available(wp) || !onPad(wp) || wp.maxTemp > 160) return false;
    const loop = wp.isLoop(), hole = wp.holes[ring] >= 1 ? ring : wp.holes[ring - 1] >= 1 ? ring - 1 : -1;
    if (!loop && hole < 0) return false;
    const target = loop ? wp.body.center.clone() : wp.ringWorld(hole).lerp(wp.ringWorld(hole + 1), 0.5);
    let best = null;
    for (const p of work.pieces) {
      if (p === wp || !available(p) || p.maxTemp > 160 || !onPad(p) || wp.components.length + p.components.length >= 12) continue;
      if (loop && p.isLoop()) {
        const d = p.body.center.distanceTo(target);
        if (d < 0.29 && (!best || d < best.d)) best = { p, d, i: -1 };
      } else if (!loop) {
        for (let i = 1; i < p.n - 1; i++) if (p.holes[i] >= 1) {
          const d = target.distanceTo(p.ringWorld(i).lerp(p.ringWorld(i + 1), 0.5));
          if (d < 0.17 && (!best || d < best.d)) best = { p, d, i };
        }
      }
    }
    if (!best) return false;
    const other = best.p;
    // Use the player's placement to choose the parts. Snap only the mating features.
    if (loop) {
      const gap = wp.ringWorld(0).lerp(wp.ringWorld(wp.n), 0.5);
      const rim = other.centers[0].clone().lerp(other.centers[other.n], 0.5);
      const rotation = wp.mesh.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2));
      other.mesh.quaternion.copy(rotation);
      other.mesh.position.copy(gap).sub(rim.applyQuaternion(rotation)).add(V(0, -0.023, 0));
    } else {
      const crossed = wp.material !== other.material;
      other.mesh.quaternion.copy(wp.mesh.quaternion);
      if (crossed) other.mesh.rotateY(Math.PI / 2);
      else if (wp.material === 'steel' && wp.length >= 0.2 && other.length >= 0.2) other.mesh.rotateY(-0.13);
      const socket = other.centers[best.i].clone().lerp(other.centers[best.i + 1], 0.5).applyQuaternion(other.mesh.quaternion);
      const gap = (wp.t[hole] + other.t[best.i]) * 0.45;
      other.mesh.position.copy(target).sub(socket).add(V(0, -gap, 0).applyQuaternion(wp.mesh.quaternion));
    }
    const pos = other.mesh.position.clone(), q = other.mesh.quaternion.clone(), children = [...other.components];
    work.detachBody(other);
    other.mesh.position.copy(wp.mesh.worldToLocal(pos));
    other.mesh.quaternion.copy(wp.mesh.quaternion.clone().invert().multiply(q));
    const at = wp.mesh.worldToLocal(target.clone()).toArray();
    if (!loop) at[1] += wp.t[hole] * 0.5;
    attachComponent(wp, other, loop ? 'link' : 'rivet', at);
    other.mesh.updateMatrixWorld(true);
    for (const child of children) {
      const pin = wp.mesh.worldToLocal(other.mesh.localToWorld(V(...child.at))).toArray();
      wp.mesh.attach(child.piece.mesh);
      wp.components.push({ ...child, at: pin });
    }
    other.components.length = 0;
    wp.transformed = true; wp.syncBody(); work.refreshEquipment(wp); world.wake(wp.body);
    return true;
  }

  function operate(kind, hit) {
    if (hit?.kind !== 'bar') return false;
    const { wp, ring, point, mode } = hit;
    if (wp.demo || wp.displayed != null || !wp.body || (wp.components.length && kind !== 'rivet')) return false;
    const hot = wp.plasticAt(ring) > 0.16;
    const supported = mode === 'face' || mode === 'horn';
    const bench = !wp.clamped && onPad(wp);
    let done = false, complete = true;
    switch (kind) {
      case 'punch':
        done = supported && wp.material === 'steel' && hot && wp.bore(ring, 0.42);
        complete = done && wp.holes[THREE.MathUtils.clamp(ring, 1, wp.n - 2)] >= 1;
        break;
      case 'drill':
        done = bench && wp.temp[ring] < 160 && wp.bore(ring, 0.55 / (0.5 + wp.hardness[ring]));
        complete = done && wp.holes[THREE.MathUtils.clamp(ring, 1, wp.n - 2)] >= 1;
        break;
      case 'cut':
        if ((supported && wp.material === 'steel' && hot || bench && wp.material === 'wood') &&
            ring >= 3 && ring <= wp.n - 3) {
          if (wp.damage[ring] < 0.76) {
            wp.damage[ring] = Math.min(1, wp.damage[ring] + 0.39);
            wp.t[ring] = Math.max(0.002, wp.t[ring] * 0.72);
            wp.rebuild(ring);
            done = true; complete = false;
          } else if (wp.length >= 0.045 && work.room(wp)) {
            const offcut = splitPiece(wp, ring, quality);
            if (offcut) {
              offcut.mesh.position.z += 0.038; work.addExisting(offcut);
              done = true;
            }
          }
        }
        break;
      case 'shave':
        done = bench && wp.shave(ring);
        break;
      case 'rivet':
        done = bench && fasten(wp, ring);
        break;
    }
    sounds.strike(point, wp.material === 'wood' ? 'soft' : hot ? 'hot' : 'cold', done ? 0.72 : 0.32);
    if (!done) return false;
    wp.transformed = true;
    if (wp.material === 'steel') fx.scale(point.clone().sub(SM), hot ? 12 : 3);
    // Only completed holes/cuts count. Local shaping already has to remove material.
    if (complete) mark(kind, wp, point, ring);
    work.refreshEquipment(wp);
    changed();
    return true;
  }
  function use(kind) {
    if (world.t < (clock.get(kind) ?? 0)) return true;
    clock.set(kind, world.t + 0.24);
    operate(kind, work.aimStrike());
    return true;
  }

  const rack = [
    ['punch', 'Hot punch', 5.9, 1.27, -2.54],
    ['cut', 'Hot cut / wood chisel', 5.9, 1.27, -2.07],
    ['drill', 'Brace drill', 5.57, 0.97, -1.36],
    ['rivet', 'Rivet set / link', 5.76, 0.97, -2.96],
    ['shave', 'Drawknife', 5.39, 0.97, -1.67],
  ];
  for (const [kind, name, x, y, z] of rack) {
    const mesh = hardware(kind).mesh(material, 'smithy:' + kind);
    mesh.position.copy(W(x, y, z)); mesh.rotation.y = Math.PI / 2;
    root.add(mesh);
    const b = world.add(mesh, { realm: 'smithy', id: mesh.name, hint: name, mass: 0.35, place: true, metal: true,
      hold: { dist: 0.48, drop: 0.19, side: 0.23, passive: true, q: toolPose(0.18, 0.25, 0) } });
    tools.registerTool(b, { kind: name, use: () => use(kind) });
    world.settle(b);
  }

  const aim = (at, label, run, r = 0.12) => stations.aims.push({ at, label, run, r, reach: 2.05, touch: 'poke' });
  const take = (kind, at) => work.restock(kind, W(at.x, at.y, at.z));
  aim(V(5.82, 0.91, 1.14), 'take handle blank', () => take('wood', V(5.54, 1.02, 0.9)), 0.16);
  {
    const bin = new Bin();
    bin.add(box(0.26, 0.055, 0.29, 5.78, 0.932, 1.03), 0x875638);
    bin.add(box(0.32, 0.035, 0.28, 5.27, 0.929, 0.59), 0x72503d);
    site.add(bin.mesh(material, 'smithy:handle-stock'));
  }
  aim(TRAY_LEVER, 'reclaim scraps', () => {
    const p = work.pieces.find((wp) => available(wp) && wp.maxTemp < 150 &&
      within(wp.body.center.clone().sub(SM), TRAY) && wp.body.bottom < SM.y + 0.65);
    if (!p) return;
    for (const piece of [p, ...p.components.map((c) => c.piece)]) stock[piece.material] += piece.mass;
    work.discard(p); scraps(V(sx, TRAY.y + 0.09, sz), 1);
    sounds.clang(W(sx, 0.5, sz), 0.55); changed();
  });
  aim(V(sx + 0.34, 0.52, sz + 0.42), 'take reclaimed stock', () => {
    const type = stock.steel >= 0.035 ? 'steel' : stock.wood >= 0.012 ? 'wood' : null;
    if (!type) return;
    const p = take(type === 'steel' ? 'bar' : 'wood', V(sx - 0.03, 0.56, sz + 0.02));
    if (!p) return;
    const mass = Math.min(stock[type], p.mass);
    const scale = Math.cbrt(mass / p.mass);
    for (const a of [p.ds, p.w, p.t]) for (let i = 0; i < a.length; i++) a[i] *= scale;
    stock[type] -= mass; p.mass = mass; p.rebuild(-1); changed();
  });
  for (const [i, at] of DISPLAY.entries()) aim(at, () => work.pieces.some((wp) => wp.displayed === i) ? 'unpin display piece' : 'display piece from bench', () => {
    const displayed = work.pieces.find((wp) => wp.displayed === i);
    if (displayed) {
      displayed.displayed = null; displayed.body.anchored = false; world.wake(displayed.body); changed(); return;
    }
    const p = work.pieces.find((wp) => available(wp) && wp.maxTemp < 100 && wp.body.center.distanceTo(W(5.27, 0.96, 0.59)) < 0.26);
    if (!p) return;
    p.displayed = i;
    p.mesh.quaternion.setFromAxisAngle(V(0, 1, 0), Math.PI / 2);
    p.mesh.position.copy(at).add(SM).sub(p.body.offset.clone().applyQuaternion(p.mesh.quaternion));
    p.body.syncFromObject(); p.body.vel.set(0, 0, 0); p.body.state = 'sleep'; p.body.anchored = true;
    sounds.clang(p.body.center, 0.3); changed();
  }, 0.085);

  return { operate, use, stock };
}
