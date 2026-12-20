// The Catecholamine Works hall: architecture and machinery. Static structure is batched into a few
// vertex-coloured merged meshes (pipes, steelwork, rails, rollers) and instanced meshes (lamps,
// bottles, flanges), so the hall stays cheap to draw at every quality tier. Moving parts (the
// valve wheel, the gauge needle, the giant doors, the plates over the drain, the CJP button and
// valves, the monitors) are kept as separate objects and handed back to works.js / the director.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WL, spiralPoint } from './layout.js';
import { factoryFloor, steelPlate, blockWall, corrugated, grating, treadPlate, screen, crt, gaugeFace, handText } from './paint.js';
import { signTexture, signPlane } from '../../story/paint.js';
import { columnMaterial, shaftMaterial } from './shaders.js';
import { dustMotes } from '../../story/reception.js';
import { movableScenery } from '../../fun/physics/scenery.js';
import { mulberry32 } from '../../core/noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...o });
const UP = V(0, 1, 0);
const KEEP = ['position', 'normal', 'uv', 'color'];

/** vertex-coloured merged geometry: one draw call for lots of steelwork */
class Batch {
  constructor() { this.list = []; }
  add(geo, m4, color) {
    const g = geo.clone(); g.applyMatrix4(m4);
    for (const k of Object.keys(g.attributes)) if (!KEEP.includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.list.push(g.index ? g.toNonIndexed() : g);
  }
  /** a box from a to b (its long axis), cross-section w x h */
  beam(a, b, w, h, color) {
    const d = b.clone().sub(a), L = d.length(); if (L < 1e-4) return;
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
    this.add(BOX, new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, V(w, L, h)), color);
  }
  /** a cylinder from a to b */
  rod(a, b, r, color, seg = 10) {
    const d = b.clone().sub(a), L = d.length(); if (L < 1e-4) return;
    const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
    const ns = this.segLen ? Math.max(1, Math.min(48, Math.ceil(L / this.segLen))) : 1; // pipes: rings along the length so they can peristalt
    this.add(ns > 1 ? (CYLS[seg + '_' + ns] ||= new THREE.CylinderGeometry(1, 1, 1, seg, ns, false)) : cylGeo(seg), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, V(r, L, r)), color);
  }
  at(geo, p, s, color, q = new THREE.Quaternion()) { this.add(geo, new THREE.Matrix4().compose(p, q, typeof s === 'number' ? V(s, s, s) : s), color); }
  mesh(mat, { cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(mergeGeometries(this.list, false), mat); m.castShadow = cast; m.receiveShadow = receive; this.list = []; return m;
  }
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYLS = {}; const cylGeo = (seg) => (CYLS[seg] ||= new THREE.CylinderGeometry(1, 1, 1, seg, 1, false));
const SPH = new THREE.SphereGeometry(1, 12, 8);
const TOR = new THREE.TorusGeometry(1, 0.08, 6, 28);

/** a wall face with rectangular openings, cut into a grid of cells, UVs in metres / tile */
function wallFace(len, H, holes, bands) {
  const us = new Set([0, len]), vs = new Set([0, H]);
  holes.forEach((h) => { us.add(h.u0); us.add(h.u1); vs.add(h.v0); vs.add(h.v1); });
  bands.forEach((b) => { vs.add(b.v0); vs.add(b.v1); });
  const U = [...us].sort((a, b) => a - b), Vv = [...vs].filter((v) => v >= 0 && v <= H).sort((a, b) => a - b);
  const out = bands.map(() => []);
  for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < Vv.length - 1; j++) {
    const u0 = U[i], u1 = U[i + 1], v0 = Vv[j], v1 = Vv[j + 1], cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
    if (holes.some((h) => cu > h.u0 && cu < h.u1 && cv > h.v0 && cv < h.v1)) continue;
    const bi = bands.findIndex((b) => cv >= b.v0 && cv <= b.v1); if (bi < 0) continue;
    const b = bands[bi];
    const g = new THREE.PlaneGeometry(u1 - u0, v1 - v0); g.translate(cu, cv, 0);
    const uv = g.attributes.uv, p = g.attributes.position;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, p.getX(k) / b.tu, (p.getY(k) - b.v0) / b.tv);
    out[bi].push(g);
  }
  return out.map((l) => (l.length ? mergeGeometries(l, false) : null));
}

export function buildFactory({ root, quality, collision, WORKS }) {
  const rng = mulberry32(77);
  const D = quality.detail;
  const g = new THREE.Group(); g.name = 'works:hall'; root.add(g);
  const steel = new Batch(), pipes = new Batch(), rails = new Batch(), glow = new Batch(); pipes.segLen = 0.45 / Math.max(0.5, quality?.detail ?? 1);
  const batchMat = std({ vertexColors: true, roughness: 0.55, metalness: 0.55 });
  const pipeMat = std({ vertexColors: true, roughness: 0.31, metalness: 0.82 });
  const railMat = std({ vertexColors: true, roughness: 0.6, metalness: 0.6 });
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const { hx, hz, roof } = WL;
  let bottlerObs = null, pullVatObs = null;

  // ---------------------------------------------------------------- floor (with the drain hole)
  const floorTex = factoryFloor(hx * 2, hz * 2, WL.drain);
  floorTex.repeat.set(1 / (hx * 2), 1 / (hz * 2)); floorTex.offset.set(0.5, 0.5);
  const shape = new THREE.Shape(); shape.moveTo(-hx, -hz); shape.lineTo(hx, -hz); shape.lineTo(hx, hz); shape.lineTo(-hx, hz); shape.closePath();
  const hole = new THREE.Path(); hole.absarc(WL.drain.x, -WL.drain.z, WL.plateR, 0, Math.PI * 2, true); shape.holes.push(hole);
  const fg = new THREE.ShapeGeometry(shape, 48); fg.rotateX(-Math.PI / 2);
  // ShapeGeometry uv = (x, y) with y = -z: v runs north (top of the canvas) to south
  const floorMat = std({ map: floorTex, roughness: 0.78, metalness: 0.05 });
  const floor = new THREE.Mesh(fg, floorMat); floor.receiveShadow = true; g.add(floor);
  // thick edge of the slab around the pit
  const pitWall = new THREE.Mesh(new THREE.CylinderGeometry(WL.plateR, WL.plateR, 1.6, 64, 1, true), std({ color: 0x55504a, roughness: 0.9, side: THREE.BackSide }));
  pitWall.position.set(WL.drain.x, -0.8, WL.drain.z); g.add(pitWall);

  // ---------------------------------------------------------------- walls
  const tBlock = blockWall(5); const tCor = corrugated(6);
  const matBlock = std({ map: tBlock, roughness: 0.9 }), matCor = std({ map: tCor, roughness: 0.6, metalness: 0.4, color: 0x9a9890 });
  const bands = [{ v0: 0, v1: 7, tu: 4, tv: 7 }, { v0: 7, v1: roof, tu: 3, tv: 6 }];
  const walls = [
    { o: V(-hx, 0, -hz), n: V(0, 0, 1), len: hx * 2, holes: [{ u0: WL.door.x + hx - 1.4, u1: WL.door.x + hx + 1.4, v0: 0, v1: 3.35 }] },
    { o: V(hx, 0, hz), n: V(0, 0, -1), len: hx * 2, holes: WL.windows.map((c) => ({ u0: hx - c - 2.5, u1: hx - c + 2.5, v0: 11.2, v1: 14.8 })) },
    { o: V(-hx, 0, hz), n: V(1, 0, 0), len: hz * 2, holes: [{ u0: hz - WL.bigDoors.z1, u1: hz - WL.bigDoors.z0, v0: 0, v1: WL.bigDoors.h }] },
    { o: V(hx, 0, -hz), n: V(-1, 0, 0), len: hz * 2, holes: [{ u0: WL.freedom.z + hz - 1.15, u1: WL.freedom.z + hz + 1.15, v0: 0, v1: 3.0 }] },
  ];
  let freedomBarrier;
  for (const w of walls) {
    const right = UP.clone().cross(w.n); const basis = new THREE.Matrix4().makeBasis(right, UP, w.n).setPosition(w.o);
    const [lo, hi] = wallFace(w.len, roof + 1, w.holes, [bands[0], { ...bands[1], v1: roof + 1 }]);
    for (const [geo, mat] of [[lo, matBlock], [hi, matCor]]) { if (!geo) continue; geo.applyMatrix4(basis); const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = true; g.add(m); }
    // pilasters every 8 m + knee braces
    for (let u = 4; u < w.len - 1; u += 8) {
      if (w.holes.some((h) => u > h.u0 - 0.6 && u < h.u1 + 0.6)) continue;
      const p = w.o.clone().addScaledVector(right, u).addScaledVector(w.n, 0.3);
      steel.beam(p, p.clone().setY(roof - 4.5), 0.55, 0.45, 0x2c3034);
      steel.beam(p.clone().setY(roof - 8), p.clone().setY(roof - 4.5).addScaledVector(w.n, 3), 0.25, 0.25, 0x2c3034);
      // a band of rivet plate and grime at the foot
      steel.beam(p.clone().setY(0), p.clone().setY(0.6), 0.8, 0.7, 0x3a3631);
    }
    // wall collision
    const a = w.o.clone().addScaledVector(w.n, 0.3), b = a.clone().addScaledVector(right, w.len);
    const barrier = (start,end) => collision.addWall({
      x1:a.x+WORKS.x,z1:start+WORKS.z,x2:b.x+WORKS.x,z2:end+WORKS.z,r:.3,
    });
    if (w.n.x === -1) {
      barrier(a.z,WL.freedom.z-1.15);
      freedomBarrier=barrier(WL.freedom.z-1.15,WL.freedom.z+1.15);
      barrier(WL.freedom.z+1.15,b.z);
    } else barrier(a.z,b.z);
  }

  // windows: grimy glass glowing with the day outside, mullions
  const winTex = signTexture([''], { w: 256, h: 256, bg: '#fff4dc', fg: '#fff', weather: 0.9, seed: 9 });
  const winMat = new THREE.MeshBasicMaterial({ map: winTex, color: 0xffe6b8, toneMapped: false });
  for (const c of WL.windows) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.6), winMat);
    m.position.set(c, 13, hz + .05); m.rotation.y = Math.PI; g.add(m);
    for (let i = 0; i <= 4; i++) {
      const x = c - 2.5 + i * 1.25;
      steel.beam(V(x, 11.2, hz - .05), V(x, 14.8, hz - .05), .09, .08, 0x283335);
    }
    steel.beam(V(c - 2.5, 13, hz - .05), V(c + 2.5, 13, hz - .05), .1, .1, 0x283335);
  }

  // The corridor entrance is on grade. The steel leaves can be used to go back at any time.
  {
    const frame = std({ color: 0x53616a, metalness: .8, roughness: .44 });
    const x = WL.door.x;
    for (const side of [-1, 1]) {
      steel.beam(V(x + side * 1.45, 0, -hz + .06), V(x + side * 1.45, 3.4, -hz + .06), .18, .18, 0xc9a227);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.36, 3.05, .12), frame);
      leaf.position.set(x + side * .69, 1.53, -hz + .08); g.add(leaf);
      const slot = new THREE.Mesh(new THREE.PlaneGeometry(.33, .56), new THREE.MeshBasicMaterial({ color: 0xe5e7d3 }));
      slot.position.set(0, .45, .064); leaf.add(slot);
    }
    const exit = signPlane(signTexture(['BACKROOMS'], {w:512,h:112,bg:'#173e30',fg:'#ddf2db',font:'Oswald'}), 2.1, .46, { emissive: .3 });
    exit.position.set(x, 3.57, -hz + .12); g.add(exit);
    const warning = signPlane(signTexture(['DO NOT LICK', 'THE EQUIPMENT'], {w:512,h:256,bg:'#d6ac41',fg:'#191914',font:'Oswald',weight:'700'}), 2.1, 1.05);
    warning.position.set(x - 3.05, 1.85, -hz + .05); g.add(warning);
  }

  // ---------------------------------------------------------------- roof: trusses, purlins, deck
  const roofY = (x) => roof - 0.5 - Math.abs(x) / hx * 2.5;
  for (let z = -hz + 4; z < hz; z += 8) {
    const bot = (x) => V(x, roof - 5, z), top = (x) => V(x, roofY(x), z);
    steel.beam(bot(-hx), bot(hx), 0.3, 0.35, 0x24272a);
    steel.beam(top(-hx), top(0), 0.32, 0.35, 0x24272a); steel.beam(top(0), top(hx), 0.32, 0.35, 0x24272a);
    for (let x = -hx; x < hx; x += 4) { steel.beam(bot(x), top(x), 0.14, 0.14, 0x2a2e31); steel.beam(bot(x), top(x + 4), 0.12, 0.12, 0x2a2e31); }
  }
  for (let x = -hx; x <= hx; x += 4) steel.beam(V(x, roofY(x) + 0.25, -hz), V(x, roofY(x) + 0.25, hz), 0.18, 0.22, 0x1d2022);
  const deckMat = std({ map: corrugated(12), color: 0x4a4440, roughness: 0.7, metalness: 0.3, side: THREE.DoubleSide });
  deckMat.map.repeat.set(10, 30);
  const deckY = x => roofY(x) + .45;
  function roofPanel(x0, x1, z0, z1, material = deckMat) {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute([
      x0,deckY(x0),z0, x1,deckY(x1),z0, x0,deckY(x0),z1, x1,deckY(x1),z1,
    ],3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute([
      x0/hx,z0/(2*hz), x1/hx,z0/(2*hz), x0/hx,z1/(2*hz), x1/hx,z1/(2*hz),
    ],2));
    geom.setIndex([0,1,2,2,1,3]);
    geom.computeVertexNormals();
    const tile = new THREE.Mesh(geom, material); tile.castShadow = true; g.add(tile);
    return tile;
  }
  const {x:dropX,z:dropZ} = WL.chairDrop;
  const x0 = dropX-1.8, x1 = dropX+1.8, z0 = dropZ-1.65, z1 = dropZ+1.65;
  roofPanel(0,hx,-hz,hz);
  roofPanel(-hx,x0,-hz,hz); roofPanel(x1,0,-hz,hz);
  roofPanel(x0,x1,-hz,z0); roofPanel(x0,x1,z1,hz);
  const roofHatch = roofPanel(x0,x1,z0,z1);
  roofHatch.userData.noMerge = true;
  {
    // a few skylights the dust has nearly closed
    const skyM = new THREE.MeshBasicMaterial({ color: 0x8c7a5a, toneMapped: false });
    for (let z = -16; z <= 16; z += 16) { const p = new THREE.Mesh(new THREE.PlaneGeometry(3, 6), skyM); p.rotation.x = Math.PI / 2; p.position.set(-8, roofY(-8) + 0.1, z); g.add(p); const p2 = p.clone(); p2.position.x = 8; g.add(p2); } }

  // ---------------------------------------------------------------- ring catwalk at 9 m
  const gratTex = grating(); gratTex.repeat.set(1, 1);
  const gratMat = std({ map: gratTex, alphaTest: 0.5, metalness: 0.6, roughness: 0.55, side: THREE.DoubleSide, color: 0x8a8a84 });
  const cw = WL.catwalkY, inset = 0.35, wid = 2.0;
  const walk = (x0, z0, x1, z1, gaps = []) => {
    const len = Math.hypot(x1 - x0, z1 - z0); const geo = new THREE.PlaneGeometry(len, wid); geo.rotateX(-Math.PI / 2);
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 1.0, uv.getY(i) * wid / 1.0);
    const m = new THREE.Mesh(geo, gratMat); m.position.set((x0 + x1) / 2, cw, (z0 + z1) / 2); m.rotation.y = -Math.atan2(z1 - z0, x1 - x0); m.receiveShadow = true; m.userData.collisionManaged = true; g.add(m);
    const y = cw + WORKS.y;
    collision.addGround((x, z, maxY) => y <= maxY &&
      Math.abs(x - WORKS.x - m.position.x) <= (z0 === z1 ? len : wid) / 2 &&
      Math.abs(z - WORKS.z - m.position.z) <= (z0 === z1 ? wid : len) / 2 ? y : null);
    // stringers, rails, posts, brackets
    const d = V(x1 - x0, 0, z1 - z0).normalize(), n = V(-d.z, 0, d.x);
    for (const s of [-1, 1]) steel.beam(V(x0, cw - 0.12, z0).addScaledVector(n, s * wid / 2), V(x1, cw - 0.12, z1).addScaledVector(n, s * wid / 2), 0.1, 0.22, 0x33373a);
    // which side faces the hall? the one pointing at the centre
    const mid = V((x0 + x1) / 2, 0, (z0 + z1) / 2); const inSide = n.dot(mid.clone().negate()) > 0 ? 1 : -1;
    for (const side of [-1, 1]) {
      if (side !== inSide && !gaps.length) continue;
      const edge = (k) => V(x0, cw, z0).addScaledVector(d, k).addScaledVector(n, side * wid / 2);
      const openings = gaps.filter(gap => gap.side === side).map(gap => {
        const center = d.x * ((gap.x ?? x0) - x0) + d.z * ((gap.z ?? z0) - z0);
        return [center - gap.r, center + gap.r];
      });
      const segments = openings.length ? [[0, openings[0][0]], [openings[0][1], len]] : [[0, len]];
      for (const [from, to] of segments) {
        const a = edge(from), b = edge(to);
        for (const y of [.54, 1.05]) rails.beam(a.clone().setY(cw + y), b.clone().setY(cw + y), .06, .06, 0xc3a254);
        for (let k = from; k <= to; k += 1.4) {
          const point = edge(k);
          rails.beam(point, point.clone().setY(cw + 1.08), .05, .05, 0xc3a254);
        }
        collision.addWall({x1:a.x+WORKS.x,z1:a.z+WORKS.z,x2:b.x+WORKS.x,z2:b.z+WORKS.z,
          r:.045,bottom:WORKS.y+cw,top:WORKS.y+cw+1.05});
      }
    }
  };
  const ix = hx - inset - wid / 2, iz = hz - inset - wid / 2;
  walk(-ix, -iz, ix, -iz); walk(ix, -iz + wid / 2, ix, iz - wid / 2, [{side:1,z:WL.bridgeZ,r:1.05}]);
  walk(ix, iz, -ix, iz); walk(-ix, iz - wid / 2, -ix, -iz + wid / 2, [{side:1,z:WL.bridgeZ,r:1.05}]);
  walk(-ix + .85, WL.bridgeZ, ix - .85, WL.bridgeZ, [{side:1,x:WL.stair.c.x,r:1.08}]);
  for (const x of [-13, -3, 8, 15]) {
    steel.beam(V(x, cw - .2, WL.bridgeZ), V(x, roof - 3.8, WL.bridgeZ), .1, .1, 0x343a3b);
  }

  // Swept treads and an uninterrupted outer rail around a single steel pole.
  const ST = WL.stair, nSteps = Math.round(ST.turns * ST.treadsPerTurn), rise = ST.y0 / nSteps;
  const stairPts = [];
  for (let i = 0; i <= nSteps; i++) {
    const u = i / nSteps, a = ST.aTop - u * ST.turns * Math.PI * 2;
    const q = new THREE.Quaternion().setFromAxisAngle(UP, -a);
    const p = spiralPoint(u, ST.r * .56);
    steel.at(BOX, p.clone().setY(p.y - .045), V(ST.r * .88, .09, .69), 0x526166, q);
    steel.at(BOX, spiralPoint(u, ST.r * .975).setY(p.y - .025), V(.06, .045, .62), 0xb29956, q);
    const edge = spiralPoint(u, ST.r);
    if (i % 2 === 0) rails.beam(edge, edge.clone().setY(p.y + 1), .045, .045, 0xc3a254);
    stairPts.push(edge.clone().setY(p.y + 1));
    if (i) {
      const last = spiralPoint((i - 1) / nSteps, ST.r);
      collision.addWall({x1:last.x+WORKS.x,z1:last.z+WORKS.z,x2:edge.x+WORKS.x,z2:edge.z+WORKS.z,
        r:.04,bottom:WORKS.y+p.y+.06,top:WORKS.y+p.y+1.12});
    }
  }
  steel.rod(V(ST.c.x, 0, ST.c.z), V(ST.c.x, ST.y0 + 1, ST.c.z), .22, 0x383e40, 16);
  collision.addObstacle({ x:ST.c.x+WORKS.x, z:ST.c.z+WORKS.z, r:.22, top:WORKS.y+ST.y0+1 });
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stairPts), nSteps * 2, .045, 6, false);
  rails.add(tube, new THREE.Matrix4(), 0xc3a254);
  collision.addGround((x, z, maxY) => {
    const dx = x - WORKS.x - ST.c.x, dz = z - WORKS.z - ST.c.z;
    const r = Math.hypot(dx, dz), circle = Math.PI * 2;
    if (r < .18 || r > ST.r + .02) return null;
    const fromTop = THREE.MathUtils.euclideanModulo(ST.aTop - Math.atan2(dz, dx), circle);
    for (let a = fromTop; a <= ST.turns * circle + .13; a += circle) {
      const step = Math.round(a / circle * ST.treadsPerTurn);
      const y = WORKS.y + ST.y0 - step * rise;
      if (y <= maxY && step <= nSteps) return y;
    }
    return null;
  });
  const stairTop = spiralPoint(0);
  steel.at(BOX,V(stairTop.x,cw-.09,-9.66),V(1.9,.18,.85),0x455255);
  collision.addGround((x,z,maxY) => maxY >= WORKS.y+cw && Math.abs(x-WORKS.x-stairTop.x) < .95 &&
    Math.abs(z-WORKS.z+9.66) < .425 ? WORKS.y+cw : null);

  // ---------------------------------------------------------------- vats
  const brassSkin = steelPlate(11, '#ba8941', { rust: .31, panel: 3 });
  brassSkin.repeat.set(3, 2);
  const vatMat = std({ map: brassSkin, color:0xffcf83, metalness: .72, roughness: .34 });
  const domeMat = std({ color:0xb38a48, metalness: .8, roughness: .31 });
  const LABELS = [['TYROSINE', 'LOCALLY SOURCED'], ['L-DOPA', 'TYROSINE HYDROXYLASE STAGE'], ['DOPAMINE', 'WANT'], ['NOREPINEPHRINE', 'VIGILANCE'], ['EPINEPHRINE', 'CARDIOVASCULAR CONSEQUENCES'], ['DOPAMINE β-HYDROXYLASE', 'CATALYST RESERVE']];
  const LCOL = ['#3f6e4a', '#2e4f7a', '#2e6a4a', '#9b1e14', '#a36a10', '#4a4a52'];
  const vats = [];
  WL.vats.forEach(([x, z, r, h], i) => {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32, 1, true), vatMat); body.position.set(x, h / 2 + 1.2, z); body.castShadow = body.receiveShadow = true; g.add(body);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeMat); dome.scale.y = 0.42; dome.position.set(x, h + 1.2, z); dome.castShadow = true; g.add(dome);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.3, 1.2, 40, 1, true), vatMat); cone.position.set(x, 0.6 + 0.0, z); g.add(cone);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.785; steel.beam(V(x + Math.cos(a) * r * 0.92, 0, z + Math.sin(a) * r * 0.92), V(x + Math.cos(a) * r * 0.98, 2.2, z + Math.sin(a) * r * 0.98), 0.3, 0.3, 0x2f3236); }
    { const band = new THREE.TorusGeometry(r * 1.01, 0.07, 6, 48); for (let k = 1; k < h; k += 2.6) steel.at(band, V(x, 1.2 + k, z), 1, 0x5a5e60, new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2)); }
    // face the hall centre
    const ang = Math.atan2(-x, 2 - z), f = V(Math.sin(ang), 0, Math.cos(ang)), side = V(f.z, 0, -f.x);
    // ladder + cage
    const lb = V(x, 0, z).addScaledVector(f, r + 0.35).addScaledVector(side, r * 0.55);
    for (const s of [-0.25, 0.25]) rails.beam(lb.clone().addScaledVector(side, s), lb.clone().addScaledVector(side, s).setY(h + 1.6), 0.05, 0.05, 0x6b6f72);
    for (let y = 0.4; y < h + 1.4; y += 0.32) rails.beam(lb.clone().addScaledVector(side, -0.25).setY(y), lb.clone().addScaledVector(side, 0.25).setY(y), 0.03, 0.03, 0x6b6f72);
    // sight glass (liquid inside, glowing)
    const sg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, h * 0.7, 10), columnMaterial(new THREE.Color(LCOL[i]).offsetHSL(0, 0.2, 0.25).getHex(), { fill: 0.55 + rng() * 0.35, height: h * 0.7 }));
    sg.position.copy(V(x, 1.2 + h * 0.45, z).addScaledVector(f, r + 0.12).addScaledVector(side, -r * 0.4)); g.add(sg);
    // stencilled label plate
    const tex = signTexture(LABELS[i], { w: 1024, h: 360, bg: '#d9d2bd', fg: LCOL[i], font: 'Oswald', weight: '700', sizes: [1, 0.42], weather: 0.7, seed: 30 + i, border: 10 });
    const lab = signPlane(tex, Math.min(5.2, r * 1.25), Math.min(5.2, r * 1.25) * 0.35, { roughness: 0.7 }); lab.position.copy(V(x, 1.2 + h * 0.62, z).addScaledVector(f, r + 0.03)); lab.lookAt(lab.position.clone().add(f)); g.add(lab);
    collision.addObstacle({ x:x+WORKS.x,z:z+WORKS.z,r:r+.06,top:WORKS.y+h+1.2+r*.42,standR:0 });
    vats.push({ x, z, r, h, top: V(x, h + 1.2 + r * 0.42, z), label: LABELS[i][0] });
  });

  // ---------------------------------------------------------------- glass reaction columns
  const columnMats = [];
  const CC = [0xff8a1e, 0xd1281a, 0xffc24a, 0x7ad16a, 0xff5a1e, 0xffa040, 0xd1281a, 0xffd070];
  WL.columns.forEach(([x, z], i) => {
    const h = 6.8 + (i % 3) * 1.25, r = .64;
    const m = columnMaterial(CC[i % CC.length], { fill: 0.6 + rng() * 0.3, height: h }); columnMats.push(m);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20, 1, true), m); c.position.set(x, 1.0 + h / 2, z); c.renderOrder = 3; c.userData.collisionManaged = true; g.add(c);
    const feed = Math.sign(x || 1) * (hx - .8);
    pipes.rod(V(x,h+1.6,z),V(feed,h+1.6,z),.18,0xa9bac3,10);
    pipes.rod(V(feed,h+1.6,z),V(feed,roof-3.6,z),.18,0xa9bac3,10);
    steel.rod(V(x, 0, z), V(x, 1.0, z), r * 1.3, 0x2e3134, 20);
    steel.rod(V(x, 1.0 + h, z), V(x, 1.6 + h, z), r * 1.25, 0x2e3134, 20);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; rails.beam(V(x + Math.cos(a) * r * 1.12, 1.0, z + Math.sin(a) * r * 1.12), V(x + Math.cos(a) * r * 1.12, 1.0 + h, z + Math.sin(a) * r * 1.12), 0.04, 0.04, 0x4a4d50); }
    // a soft pool of light at the foot
    const pool = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), new THREE.MeshBasicMaterial({ color: CC[i % CC.length], transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(x, 0.02, z); g.add(pool);
    collision.addObstacle({ x: x + WORKS.x, z: z + WORKS.z, r: r * 1.4 + 0.2 });
  });

  // ---------------------------------------------------------------- pipe network
  const PC = [0x8a2f22, 0xc9a227, 0x3f6e4a, 0x9aa0a4, 0xd8d2c4, 0x2e4f7a, 0x7b4a2a];
  const flangeGeo = new THREE.CylinderGeometry(1, 1, 1, 14);
  const route = (pts, r, col) => {
    for (let i = 0; i < pts.length - 1; i++) {
      pipes.rod(pts[i], pts[i + 1], r, col, 12);
      const d = pts[i + 1].clone().sub(pts[i]), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
      for (let k = 1.2; k < L - 0.6; k += 3.2) pipes.at(flangeGeo, pts[i].clone().addScaledVector(d, k / L), V(r * 1.45, 0.09, r * 1.45), 0x2a2a28, q);
    }
    for (let i = 1; i < pts.length - 1; i++) pipes.at(SPH, pts[i], r * 1.18, col);
  };
  // from every vat dome up into the roof manifolds, across, and down to the line
  vats.forEach((v, i) => {
    const col = i % 2 ? PC[i] : 0xb7c5ca, r = .28 + rng() * .12, hy = 11.8 + (i % 3) * .55;
    const tx = -7.5 + i * 3, tz = 14.6 - i * .43;
    route([v.top, v.top.clone().setY(hy), V(v.x, hy, tz), V(tx, hy, tz), V(tx, 4.6, tz), V(tx, 4.6, 15.2)], r, col);
    route([V(v.x + v.r * 0.6, v.h + 1.2 + v.r * 0.2, v.z), V(v.x + v.r * 0.6, roof - 5.6, v.z), V(v.x > 0 ? hx - 1 : -hx + 1, roof - 5.6, v.z)], 0.18, 0x9aa0a4);
  });
  // wall bundles: three runs around the hall at 5.2 / 5.8 / 6.4 m with brackets
  [5.2, 5.8, 6.4].forEach((y, k) => {
    const c = [0x8a2f22, 0xd8d2c4, 0x2e4f7a][k], o = 0.6 + k * 0.05;
    route([V(-hx + o, y, -hz + o), V(hx - o, y, -hz + o), V(hx - o, y, hz - o), V(-hx + o, y, hz - o), V(-hx + o, y, 10)], 0.13, c);
  });
  for (let u = -hz + 6; u < hz; u += 6) { for (const x of [-hx + 0.3, hx - 0.3]) steel.beam(V(x, 4.9, u), V(x + Math.sign(-x) * 0.9, 4.9, u), 0.08, 0.08, 0x2c3034); }
  // random vertical drops along the walls, valves on some
  const nDrops = Math.round(12 * D);
  for (let i = 0; i < nDrops; i++) {
    const side = Math.floor(rng() * 4), t = rng() * 0.9 + 0.05, col = PC[Math.floor(rng() * PC.length)], r = 0.08 + rng() * 0.12;
    const p = side === 0 ? V(-hx + 0.8 + t * hx * 2 * 0.96, 0, -hz + 0.9) : side === 1 ? V(hx - 0.9, 0, -hz + 0.8 + t * hz * 2 * 0.96) : side === 2 ? V(-hx + 0.8 + t * hx * 2 * 0.96, 0, hz - 0.9) : V(-hx + 0.9, 0, -hz + 0.8 + t * hz * 2 * 0.96);
    if (side === 3 && Math.abs(p.z) < 10) continue; if (side === 1 && Math.abs(p.z - WL.freedom.z) < 3) continue;
    route([p.clone().setY(0.0), p.clone().setY(roof - 6)], r, col);
    if (rng() < 0.5) { pipes.at(TOR, p.clone().setY(1.3 + rng()), V(r * 3.4, r * 3.4, r * 3.4), 0xb01e14, new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2)); }
  }
  // overhead crossings
  for (let i = 0; i < Math.round(10 * D); i++) {
    const z = -18 + rng() * 36, y = 11.8 + rng() * 1.35, col = PC[Math.floor(rng() * PC.length)];
    route([V(-hx + 0.6, y, z), V(hx - 0.6, y, z)], 0.14 + rng() * 0.16, col);
  }

  // A service branch on the approach to the bypass gives the tour a working side aisle.
  const inspection = V(10.15,1.45,-9.25);
  route([inspection.clone().setY(0),inspection.clone().setY(10.9),V(13.9,10.9,-9.25),V(13.9,10.9,-15.5)],.23,0x9caaa9);
  steel.at(TOR,inspection.clone().add(V(-.24,0,0)),.25,0x93643a,
    new THREE.Quaternion().setFromAxisAngle(UP,-Math.PI/2));
  collision.addObstacle({ x:inspection.x+WORKS.x,z:inspection.z+WORKS.z,r:.25,top:WORKS.y+10.9,standR:0 });

  // ---------------------------------------------------------------- bottling line
  const CV = WL.conveyor, cvLen = CV.x1 - CV.x0;
  steel.beam(V(CV.x0, CV.y - 0.05, CV.z - 0.55), V(CV.x1, CV.y - 0.05, CV.z - 0.55), 0.08, 0.28, 0x3a5a6a);
  steel.beam(V(CV.x0, CV.y - 0.05, CV.z + 0.55), V(CV.x1, CV.y - 0.05, CV.z + 0.55), 0.08, 0.28, 0x3a5a6a);
  for (let x = CV.x0 + 0.5; x < CV.x1; x += 2.5) for (const s of [-0.5, 0.5]) steel.beam(V(x, 0, CV.z + s), V(x, CV.y - 0.15, CV.z + s), 0.08, 0.08, 0x2c3a44);
  for (let x = CV.x0; x <= CV.x1; x += D < 0.7 ? 0.5 : 0.25) steel.at(cylGeo(8), V(x, CV.y - 0.08, CV.z), V(0.05, 1.04, 0.05), 0x9aa0a4, new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2));
  const beltTex = canvasStripe(); beltTex.repeat.set(cvLen / 0.6, 1);
  const belt = new THREE.Mesh(new THREE.PlaneGeometry(cvLen, 1.0), std({ map: beltTex, roughness: 0.85, color: 0x555048 })); belt.rotation.x = -Math.PI / 2; belt.position.set((CV.x0 + CV.x1) / 2, CV.y - 0.01, CV.z); belt.receiveShadow = true; g.add(belt);
  collision.addWall({ x1: CV.x0 + WORKS.x, z1: CV.z + WORKS.z, x2: CV.x1 + WORKS.x, z2: CV.z + WORKS.z, r: 0.55, top: WORKS.y + CV.y });
  // bottles: amber glass, label colour by stage
  const spacing = .72, nB = Math.round(cvLen / spacing);
  const bottleGeo = new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.075, 0.02], [0.075, 0.17], [0.06, 0.21], [0.025, 0.25], [0.022, 0.3], [0.026, 0.31], [0, 0.31]].map(([x, y]) => new THREE.Vector2(x, y)), 12);
  const bottles = new THREE.InstancedMesh(bottleGeo, std({ color: 0x6a2e08, roughness: 0.12, metalness: 0.0, emissive: 0x3a1004, emissiveIntensity: 0.4, transparent: true, opacity: 0.92 }), nB);
  const labels = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.078, 0.078, 0.08, 12, 1, true), std({ color: 0xffffff, roughness: 0.7 }), nB);
  const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8), std({ color: 0xd8d2c4, metalness: 0.7, roughness: 0.3 }), nB);
  const LC = [new THREE.Color(0x4fa36a), new THREE.Color(0xc0291c), new THREE.Color(0xe0b020)];
  for (let i = 0; i < nB; i++) labels.setColorAt(i, LC[i % 3]);
  bottles.castShadow = true; bottles.userData.collisionManaged = labels.userData.collisionManaged = caps.userData.collisionManaged = true; g.add(bottles, labels, caps);
  const bottleState = { off: 0, speed: 0.55 };
  const dummy = new THREE.Object3D();
  function updateBottles(dt) {
    bottleState.off = (bottleState.off + dt * bottleState.speed) % cvLen;
    for (let i = 0; i < nB; i++) {
      const x = CV.x0 + ((i * spacing + bottleState.off) % cvLen);
      dummy.position.set(x, CV.y, CV.z + Math.sin(i * 1.7) * 0.18); dummy.rotation.set(0, i, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
      bottles.setMatrixAt(i, dummy.matrix);
      dummy.position.y = CV.y + 0.1; dummy.updateMatrix(); labels.setMatrixAt(i, dummy.matrix);
      dummy.position.y = CV.y + 0.325; dummy.updateMatrix(); caps.setMatrixAt(i, dummy.matrix);
    }
    bottles.instanceMatrix.needsUpdate = labels.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = true;
  }
  updateBottles(0);
  // the machines at both ends, the bottler housing, hoppers, control panels with lit buttons
  const machMat = std({ map: steelPlate(21, '#3f5f6e', { rust: 0.4, panel: 2 }), metalness: 0.55, roughness: 0.5 });
  const machine = (x, z, w, h, d, name) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), machMat); m.position.set(x, h / 2, z); m.castShadow = m.receiveShadow = true; g.add(m);
    steel.rod(V(x - w * 0.2, h, z), V(x - w * 0.2, h + 1.0, z), 0.45, 0x8d9193, 18);
    steel.at(new THREE.ConeGeometry(1, 1, 18), V(x - w * 0.2, h + 1.6, z), V(0.9, 1.2, 0.9), 0x8d9193, new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI));
    const t = signTexture([name], { w: 512, h: 128, bg: '#c9a227', fg: '#1c1a16', font: 'Oswald', weight: '700', weather: 0.5, seed: x | 0 });
    const s = signPlane(t, 2.2, 0.55); s.position.set(x, h - 0.5, z - d / 2 - 0.01); s.rotation.y = Math.PI; g.add(s);
    for (let k = 0; k < 8; k++) glow.at(SPH, V(x - w * 0.35 + (k % 4) * 0.22, 1.3 + Math.floor(k / 4) * 0.22, z - d / 2 - 0.02), 0.05, [0xff3010, 0x30ff60, 0xffc020][k % 3]);
  };
  machine(CV.x0 - 2.6, CV.z, 4.8, 3.4, 3.6, 'FILLER 1'); machine(CV.x1 + 2.6, CV.z, 4.8, 3.4, 3.6, 'CAPPER 2');
  // the bottler housing (Moss gets washed onto this)
  { const B = WL.bottler; const m = new THREE.Mesh(new THREE.BoxGeometry(3.2, WL.bottlerTop, 2.4), machMat); m.position.set(B.x, WL.bottlerTop / 2, B.z); m.castShadow = m.receiveShadow = true; g.add(m);
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.06, 2.5), std({ map: treadPlate(), metalness: 0.7, roughness: 0.45 })); top.position.set(B.x, WL.bottlerTop + 0.03, B.z); top.receiveShadow = true; g.add(top);
    collision.addGround((x, z) => { const lx = x - WORKS.x - B.x, lz = z - WORKS.z - B.z; return Math.abs(lx) < 1.6 && Math.abs(lz) < 1.2 ? WORKS.y + WL.bottlerTop + 0.06 : null; });
    bottlerObs = collision.addObstacle({ x: B.x + WORKS.x, z: B.z + WORKS.z, r: 1.4, top: WORKS.y + WL.bottlerTop + 0.06 }); }
  // the stainless dopamine pipe right above it
  const dopa = [V(CV.x0 - 1, WL.dopaPipeY, 13.6), V(-4, WL.dopaPipeY, 13.6), V(-4, 12.2, 13.6)];
  route(dopa, 0.22, 0xc8ccce);
  for (let x = -9; x < -4; x += 4.2) { const t = signTexture(['DOPAMINE  ▶'], { w: 512, h: 96, bg: '#2e6a4a', fg: '#f2eedc', font: 'Oswald', weight: '700', weather: 0.3, seed: 60 + x }); const s = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.5, 20, 1, true, Math.PI * 0.5, Math.PI), std({ map: t, roughness: 0.6 })); s.rotation.z = Math.PI / 2; s.position.set(x, WL.dopaPipeY, 13.6); g.add(s); }
  const PRODUCTS = [
    { lines:['DOPAMINE', 'Want.'], tag:'#235740', glass:0x72d89a },
    { lines:['NOREPINEPHRINE', 'PAY ATTENTION TO THAT', 'FUCKING THING.'], tag:'#942e26', glass:0xf08b56 },
    { lines:['EPINEPHRINE', 'THE FUCKING THING IS', 'NOW CHASING YOU.'], tag:'#967027', glass:0xf0cb71 },
  ];
  const samples = PRODUCTS.map(({ lines, tag, glass }, i) => {
    const tex = signTexture(lines, { w:1024, h:450, bg:tag, fg:'#fff5d7', font:'Oswald', weight:'700',
      sizes:[1.22,.68,.68].slice(0,lines.length), weather:.12, seed:70+i, border:11 });
    const x = -5.6 + i * 5.6;
    const board = signPlane(tex, 4.5, 1.98, { emissive:.2 });
    board.position.set(x, 3.95, CV.z - .08); board.rotation.y = Math.PI; g.add(board);
    for (const dx of [-1.85,1.85]) steel.rod(V(x+dx,4.93,CV.z),V(x+dx,roof-3.2,CV.z),.035,0x343835,6);

    const sample = new THREE.Group(); sample.userData.collisionManaged = true; g.add(sample);
    const bottle = new THREE.Mesh(bottleGeo, std({color:glass, metalness:.22, roughness:.25, emissive:glass, emissiveIntensity:.23}));
    bottle.scale.set(4.3,2.75,4.3); sample.add(bottle);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(.105,.105,.08,10),std({color:0xbeccd1,metalness:.77}));
    cap.position.y = .885; sample.add(cap);
    const label = signPlane(tex,.65,.286,{ emissive:.28 });
    label.position.set(0,.42,-.327); label.rotation.y = Math.PI; sample.add(label);
    return sample;
  });
  let batchAt = null;
  function showBatch() { batchAt = 4.9; }
  function updateSamples(dt) {
    if (batchAt !== null) batchAt += dt * bottleState.speed;
    for (const [i, sample] of samples.entries()) {
      const distance = batchAt === null
        ? THREE.MathUtils.euclideanModulo(bottleState.off + 3.2 + i * 4.6, cvLen)
        : batchAt - i * 1.9;
      sample.visible = distance > .15 && distance < cvLen - .15;
      sample.position.set(CV.x0 + distance, CV.y, CV.z - .14);
    }
    if (batchAt > cvLen + 4) batchAt = null;
  }

  // The crew works across two separate machines. Piston travel and panel indicators run before entry.
  const stations = [V(-8.2,0,-15.6), V(-4.85,0,10.25)];
  const stationTargets = stations.map((p,i) => {
    const h = i ? 1.22 : 1.06;
    steel.at(BOX,p.clone().setY(h/2),V(1.35,h,1.06), i ? 0x53656a : 0x5f654e);
    steel.at(BOX,p.clone().setY(.13),V(1.62,.26,1.24),0x363c3d);
    steel.at(BOX,p.clone().add(V(0,h,-.02)),V(1.46,.14,1.18),0x7c8278);
    route([p.clone().add(V(.5,.65,.36)),p.clone().add(V(.5,.65,1)),p.clone().add(V(.5,3.4,1)),V(i ? -4 : -10,3.4,p.z+1)],.13,0xbb9e69);
    collision.addObstacle({ x:p.x+WORKS.x,z:p.z+WORKS.z,hx:.69,hz:.56,top:WORKS.y+h+.07 });
    for (const x of [-.37,-.12,.12]) glow.at(SPH,p.clone().add(V(x,h-.17,-.55)),.047,x < 0 ? 0x70dc90 : 0xf5b640);
    return p.clone().add(V(0,h+.12,-.37));
  });
  const pistons = stationTargets.map((p,i) => {
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(.15,.12,.47,12),std({color:0xb8c1bd,metalness:.8,roughness:.3}));
    piston.position.copy(p).add(V(.38,.25,.48)); piston.userData.collisionManaged = true; g.add(piston);
    const collar = p.clone().add(V(.38,0,.48));
    steel.rod(collar,collar.clone().add(V(0,.22,0)),.2,0x4e5e64,12);
    if (i === 0) {
      const mouth = p.clone().add(V(-.29,-.06,.32));
      steel.at(new THREE.CylinderGeometry(.44,.18,.4,12,1,true),mouth,.99,0xa49567);
    }
    return { piston, y:piston.position.y };
  });

  // ---------------------------------------------------------------- NOREPINEPHRINE pipe, valve, gauge
  const NP = WL.norPipe;
  route([V(NP.x, 0, NP.z), V(NP.x, roof - 2.6, NP.z)], 0.32, 0xb01e14);
  route([V(NP.x, 3.6, NP.z), V(NP.x, 3.6, CV.z), V(CV.x1 + 1.0, 3.6, CV.z)], 0.2, 0xb01e14);
  steel.at(SPH, V(NP.x, 1.25, NP.z), V(0.5, 0.42, 0.5), 0x7a1a12);
  steel.rod(V(NP.x, 1.25, NP.z), V(NP.x, 1.25, NP.z - 0.62), 0.07, 0x55504a, 10);
  const wheel = new THREE.Group(); wheel.position.set(NP.x, 1.25, NP.z - 0.64); g.add(wheel);
  { const wm = std({ color: 0xc0281a, roughness: 0.45, metalness: 0.4 }); const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 10, 36), wm); rim.castShadow = true; wheel.add(rim);
    for (let k = 0; k < 5; k++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 6), wm); const a = k / 5 * Math.PI * 2; sp.position.set(Math.cos(a) * 0.21, Math.sin(a) * 0.21, 0); sp.rotation.z = a - Math.PI / 2; wheel.add(sp); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 12), wm); hub.rotation.x = Math.PI / 2; wheel.add(hub); }
  const gauge = new THREE.Group(); gauge.position.set(NP.x + 0.83, 2.34, NP.z - 0.33); g.add(gauge); gauge.scale.setScalar(1.55);
  steel.rod(V(NP.x, 2.25, NP.z), V(NP.x + 0.75, 2.25, NP.z), 0.05, 0x55504a, 8);
  { const face = new THREE.Mesh(new THREE.CircleGeometry(0.36, 40), std({ map: gaugeFace(), roughness: 0.5, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 })); face.rotation.y = Math.PI; gauge.add(face);
    const bez = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.035, 8, 40), std({ color: 0xb8b2a0, metalness: 0.9, roughness: 0.25 })); gauge.add(bez);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 32), std({ color: 0x2a2826, metalness: 0.6 })); back.rotation.x = Math.PI / 2; back.position.z = 0.07; gauge.add(back); }
  const needleHolder = new THREE.Group(); needleHolder.rotation.y = Math.PI; gauge.add(needleHolder);
  const needle = new THREE.Group(); needle.position.z = 0.012; needleHolder.add(needle);
  { const n = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.3, 0.008), std({ color: 0x111111 })); n.position.y = 0.13; needle.add(n); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 12), std({ color: 0x111111 })); c.rotation.x = Math.PI / 2; needle.add(c); }
  let pressure;
  const setGauge = (f) => {
    pressure = f; // f 0..1 along the dial (0 = NORMAL start, 1 = the unlabeled red)
    const a = Math.PI * 0.75 + f * Math.PI * 1.5; // canvas angle, y down; face is mirrored by rotation.y = PI
    needle.rotation.z = -a - Math.PI / 2; // canvas angles run clockwise (y down); the needle mesh points +y
  };
  setGauge(0.1);
  { const t = signTexture(['NOREPINEPHRINE:', 'EMERGENCY DISTRIBUTION ONLY'], { w: 1024, h: 300, bg: '#efe8d6', fg: '#b01e14', font: 'Oswald', weight: '700', sizes: [1, 0.72], weather: 0.5, seed: 81, border: 10 }); const s = signPlane(t, 1.9, 0.56); s.position.set(NP.x, 3.0, NP.z - 0.34); s.rotation.y = Math.PI; g.add(s); }

  // ---------------------------------------------------------------- the giant doors (west)
  const BD = WL.bigDoors;
  const doorTex = steelPlate(31, '#4d4a44', { rust: 0.9, panel: 3 }); doorTex.repeat.set(2, 4);
  const doorMat = std({ map: doorTex, metalness: 0.6, roughness: 0.55 });
  const leaves = [];
  for (const s of [-1, 1]) {
    const hinge = new THREE.Group(); hinge.userData.collisionManaged = true; hinge.position.set(-hx + 0.25, 0, s < 0 ? BD.z0 : BD.z1); g.add(hinge);
    const w = (BD.z1 - BD.z0) / 2;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.35, BD.h, w), doorMat); leaf.position.set(0, BD.h / 2, -s * w / 2); leaf.castShadow = leaf.receiveShadow = true; hinge.add(leaf);
    const bm = std({ color: 0x2c2a26, metalness: 0.6, roughness: 0.5 });
    for (const y of [1.5, BD.h / 2, BD.h - 1.5]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.4, w), bm); b.position.set(0.25, y, -s * w / 2); hinge.add(b); }
    const diag = new THREE.Mesh(new THREE.BoxGeometry(0.18, Math.hypot(BD.h - 3, w), 0.35), bm); diag.position.set(0.26, BD.h / 2, -s * w / 2); diag.rotation.x = s * Math.atan2(w, BD.h - 3); hinge.add(diag);
    const t = signTexture(['INTAKE'], { w: 512, h: 160, bg: '#c9a227', fg: '#1c1a16', font: 'Oswald', weight: '700', weather: 0.7, seed: 90 + s }); const sg = signPlane(t, 3, 0.95); sg.position.set(0.37, 5, -s * w / 2); sg.rotation.y = Math.PI / 2; hinge.add(sg);
    leaves.push({ hinge, s, open: 0 });
  }
  const doorWall = collision.addWall({ x1: -hx + 0.3 + WORKS.x, z1: BD.z0 + WORKS.z, x2: -hx + 0.3 + WORKS.x, z2: BD.z1 + WORKS.z, r: 0.35 });
  // the intake tunnel beyond, dark, where the tide comes from
  { const tun = new THREE.Mesh(new THREE.BoxGeometry(22, BD.h + 2, BD.z1 - BD.z0 + 2), std({ map: (() => { const t = blockWall(15); t.repeat.set(5, 2); return t; })(), side: THREE.BackSide, color: 0x6a645c })); tun.position.set(-hx - 11, BD.h / 2 + 1, 0); tun.receiveShadow = true; g.add(tun);
    const far = new THREE.Mesh(new THREE.PlaneGeometry(10, 8), new THREE.MeshBasicMaterial({ color: 0x3a2410, toneMapped: false })); far.position.set(-hx - 21.9, 4, 0); far.rotation.y = Math.PI / 2; g.add(far); }

  // ---------------------------------------------------------------- FREEDOMLAND, lit over a door (east)
  const FR = WL.freedom;
  const freedomHandle = V(hx - .17, 1.05, FR.z + .85);
  const freedomHinge=new THREE.Group();
  freedomHinge.position.set(hx+.02,0,FR.z-1.15);
  freedomHinge.userData.collisionManaged=true; g.add(freedomHinge);
  const setFreedomDoor = amount => {
    freedomHinge.rotation.y=amount*Math.PI*.51;
    freedomBarrier.off=amount>.65;
  };
  { const frame = std({ color: 0x3a3631, metalness: 0.5, roughness: 0.5 });
    steel.beam(V(hx - 0.25, 0, FR.z - 1.2), V(hx - 0.25, 3.1, FR.z - 1.2), 0.25, 0.2, 0x3a3631); steel.beam(V(hx - 0.25, 0, FR.z + 1.2), V(hx - 0.25, 3.1, FR.z + 1.2), 0.25, 0.2, 0x3a3631); steel.beam(V(hx - 0.25, 3.1, FR.z - 1.3), V(hx - 0.25, 3.1, FR.z + 1.3), 0.25, 0.25, 0x3a3631);
    void frame;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.0, 2.3), std({ color: 0xd8cfb6, roughness: 0.6 })); door.position.set(0,1.5,1.15); freedomHinge.add(door);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), std({ color: 0xc9a24a, metalness: 0.9, roughness: 0.3 })); knob.position.copy(freedomHandle).sub(freedomHinge.position); freedomHinge.add(knob);
    const t = signTexture(['FREEDOMLAND'], { w: 1024, h: 220, bg: '#efe3c4', fg: '#a3261c', font: 'Rye', weather: 0.4, seed: 95, border: 10 });
    const s = signPlane(t, 5.2, 1.1, { emissive: 0.9 }); s.position.set(hx - 0.2, 4.0, FR.z); s.rotation.y = -Math.PI / 2; g.add(s);
    for (let k = 0; k < 10; k++) glow.at(SPH, V(hx - 0.25, 4.0 + (k < 5 ? 0.68 : -0.68), FR.z - 2.4 + (k % 5) * 1.2), 0.07, 0xffe0a0); }
  const freedomLight = new THREE.PointLight(0xffc890, 6, 14, 1.8); freedomLight.position.set(hx - 2.2, 4.2, FR.z); g.add(freedomLight);
  // the barricade (built by the tide)
  const barricade = new THREE.Group(); barricade.position.set(hx - 2.0, 0, FR.z); g.add(barricade);
  { const wood = std({ color: 0x7a5634, roughness: 0.85 }), pvc = std({ color: 0xe8e6e0, roughness: 0.5 }), card = std({ color: 0xa98a5e, roughness: 0.9 });
    for (let k = 0; k < 22; k++) { const m = new THREE.Mesh(k % 3 === 0 ? new THREE.CylinderGeometry(0.05, 0.05, 2.4 + rng() * 2, 8) : new THREE.BoxGeometry(0.1 + rng() * 0.3, 0.08 + rng() * 0.6, 1.8 + rng() * 2.4), k % 3 === 0 ? pvc : k % 4 === 0 ? card : wood); m.position.set((rng() - 0.5) * 1.6, 0.2 + rng() * 2.2, (rng() - 0.5) * 2.4); m.rotation.set((rng() - 0.5) * 1.4, rng() * 3, (rng() - 0.5) * 1.4); m.castShadow = true; barricade.add(m); } }
  barricade.visible = false;

  // ---------------------------------------------------------------- the drain: grate, plug, chain, plates
  const DR = WL.drain;
  const plates = [];
  const plateMat = std({ map: (() => { const t = treadPlate(17); t.repeat.set(0.5, 0.5); return t; })(), metalness: 0.75, roughness: 0.42, color: 0xb0b0a8 });
  for (let k = 0; k < 8; k++) {
    const a0 = k / 8 * Math.PI * 2 + 0.012, a1 = (k + 1) / 8 * Math.PI * 2 - 0.012;
    const sh = new THREE.Shape(); sh.absarc(0, 0, WL.plateR - 0.05, a0, a1, false); sh.absarc(0, 0, 1.5, a1, a0, true);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: false, curveSegments: 10 }); geo.rotateX(Math.PI / 2); // shape y -> -z? (rotateX +90: y -> z)
    const m = new THREE.Mesh(geo, plateMat); m.position.set(DR.x, 0.0, DR.z); m.castShadow = m.receiveShadow = true; m.userData.collisionManaged = true; g.add(m);
    const mid = (a0 + a1) / 2; plates.push({ m, dir: V(Math.cos(mid), 0, Math.sin(mid)), open: 0 });
  }
  const bolts = [];
  const boltMaterial = std({ color:0x78766b, metalness:.85, roughness:.3 });
  const boltGeo = new THREE.BoxGeometry(.56,.22,.34);
  const rail = new THREE.Group(); rail.name = 'works:hold-rim'; g.add(rail);
  rail.visible = false; rail.userData.collisionManaged = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(WL.plateR-.15,.055,6,64), boltMaterial);
  rim.rotation.x = Math.PI/2; rim.position.set(DR.x,-.1,DR.z); rail.add(rim);
  const ledge = new THREE.Mesh(new THREE.RingGeometry(WL.plateR-.92,WL.plateR,64),
    std({ color:0x796443, metalness:.72, side:THREE.DoubleSide }));
  ledge.rotation.x = -Math.PI/2; ledge.position.set(DR.x,-.42,DR.z); rail.add(ledge);
  for (let i=0;i<3;i++) {
    const angle = -.8+i*2.1;
    const dir = V(Math.cos(angle),0,Math.sin(angle));
    const mesh = new THREE.Mesh(boltGeo,boltMaterial);
    mesh.rotation.y = -angle;
    mesh.userData.collisionManaged = true; g.add(mesh);
    bolts.push({ mesh,dir,open:0 });
  }
  // Seams on the drain plates.

  const ringM = new THREE.Mesh(new THREE.RingGeometry(1.42, 1.52, 48), std({ color: 0x2a2826, metalness: 0.8 })); ringM.rotation.x = -Math.PI / 2; ringM.position.set(DR.x, 0.015, DR.z); ringM.userData.noMerge = true; g.add(ringM);
  const grate = new THREE.Mesh(new THREE.CircleGeometry(1.5, 40), std({ map: (() => { const t = grating(); t.repeat.set(3, 3); return t; })(), alphaTest: 0.5, metalness: 0.7, roughness: 0.5, side: THREE.DoubleSide })); grate.rotation.x = -Math.PI / 2; grate.position.set(DR.x, -0.03, DR.z); grate.userData.collisionManaged = true; g.add(grate);
  const throat = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.2, 5, 32, 1, true), std({ color: 0x0e0c0a, side: THREE.BackSide })); throat.position.set(DR.x, -2.5, DR.z); throat.userData.noMerge = true; g.add(throat);
  // the plug (as wide as a tractor tire)
  const plug = new THREE.Group(); plug.userData.collisionManaged = true; plug.position.set(DR.x, 0.0, DR.z); g.add(plug);
  { const rub = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.22, 0.42, 40), std({ color: 0x1b1a19, roughness: 0.7 })); rub.position.y = 0.05; rub.castShadow = true; plug.add(rub);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.08, 32), std({ color: 0x8d9193, metalness: 0.85, roughness: 0.35 })); cap.position.y = 0.3; plug.add(cap);
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 8, 20), cap.material); eye.position.y = 0.5; plug.add(eye);
    for (let k = 0; k < 8; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 6), cap.material); b.position.set(Math.cos(k / 8 * 6.283) * 0.7, 0.35, Math.sin(k / 8 * 6.283) * 0.7); plug.add(b); } }
  const plugEye = () => plug.localToWorld(V(0, 0.5, 0));
  // chain: links along a sagging curve from the plug eye to wherever it is being hauled from
  const nLinks = 60;
  const chain = new THREE.InstancedMesh(new THREE.TorusGeometry(0.07, 0.022, 6, 12), std({ color: 0x5a5550, metalness: 0.85, roughness: 0.4 }), nLinks); chain.visible = false; chain.userData.collisionManaged = true; chain.castShadow = true; g.add(chain);
  const chainPoint = V(), chainNext = V();
  const setChain = (aLocal, bLocal, sag = .6, guide = null) => {
    chain.visible = true;
    const bend = guide ? aLocal.distanceTo(guide) / (aLocal.distanceTo(guide) + guide.distanceTo(bLocal)) : 1;
    const at = (t, out) => {
      if (guide && t > bend) return out.lerpVectors(guide,bLocal,(t-bend)/(1-bend));
      const u = t / Math.max(.001,bend);
      out.lerpVectors(aLocal,guide ?? bLocal,u);
      out.y -= Math.sin(u * Math.PI) * sag;
      return out;
    };
    for (let i = 0; i < nLinks; i++) {
      const t = i / nLinks;
      dummy.position.copy(at(t,chainPoint));
      dummy.lookAt(at(Math.min(1,t+.02),chainNext));
      dummy.rotateY(Math.PI/2);
      dummy.rotateX(i%2 ? Math.PI/2 : 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      chain.setMatrixAt(i,dummy.matrix);
    }
    chain.instanceMatrix.needsUpdate = true;
  };
  // the bolted-down vat everyone stands on to haul
  { const PV = WL.pullVat; const m = new THREE.Mesh(new THREE.CylinderGeometry(WL.pullVatR, WL.pullVatR * 1.04, WL.pullVatH, 36), std({ map: (() => { const t = steelPlate(44, '#7f8385', { rust: 0.7 }); t.repeat.set(4, 1); return t; })(), metalness: 0.7, roughness: 0.45 })); m.position.set(PV.x, WL.pullVatH / 2, PV.z); m.castShadow = m.receiveShadow = true; g.add(m);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(WL.pullVatR * 1.02, WL.pullVatR * 1.02, 0.08, 36), std({ map: treadPlate(45), metalness: 0.7, roughness: 0.4 })); lid.position.set(PV.x, WL.pullVatH + 0.04, PV.z); lid.receiveShadow = true; g.add(lid);
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; steel.at(cylGeo(6), V(PV.x + Math.cos(a) * WL.pullVatR * 1.06, 0.1, PV.z + Math.sin(a) * WL.pullVatR * 1.06), V(0.08, 0.2, 0.08), 0x8d9193); }
    collision.addGround((x, z) => (Math.hypot(x - WORKS.x - PV.x, z - WORKS.z - PV.z) < WL.pullVatR - 0.1 ? WORKS.y + WL.pullVatH + 0.08 : null));
    pullVatObs = collision.addObstacle({ x: PV.x + WORKS.x, z: PV.z + WORKS.z, r: WL.pullVatR + 0.05, top: WORKS.y + WL.pullVatH + 0.08 }); }

  // ---------------------------------------------------------------- the Cathartic Jettison Protocol panel
  const CJ = WL.cjp; const cjpYaw = Math.atan2(DR.x - CJ.x, DR.z - CJ.z);
  const cjp = new THREE.Group(); cjp.position.set(CJ.x, 0, CJ.z); cjp.rotation.y = cjpYaw; cjp.userData.noMerge = true; g.add(cjp);
  { const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7, 1.4), std({ map: (() => { const t = blockWall(50); t.repeat.set(1, 1); return t; })(), roughness: 0.9 })); pier.position.set(0, 3.5, -0.7); pier.castShadow = pier.receiveShadow = true; cjp.add(pier);
    const hz2 = signTexture([''], { w: 512, h: 64, bg: '#c9a227', fg: '#000', weather: 0.6, seed: 3 }); const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.3), std({ map: hazardTex() })); stripe.position.set(0, 2.55, 0.01); cjp.add(stripe); void hz2;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.55, 0.08), std({ color: 0x5d6064, metalness: 0.8, roughness: 0.35 })); plate.position.set(0, 1.55, 0.04); plate.castShadow = true; cjp.add(plate);
    const head = signTexture(['CJP'], { w: 512, h: 160, bg: '#1c1a16', fg: '#e8dcc0', font: 'Oswald', weight: '700', weather: 0.3, seed: 4 }); const hs = signPlane(head, 0.7, 0.22); hs.position.set(0, 2.18, 0.085); cjp.add(hs);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false })); lamp.position.set(0, 2.85, 0.25); cjp.add(lamp); }
  const cjpValves = [];
  for (let k = 0; k < 3; k++) { const v = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 8, 24), std({ color: 0xc0281a, metalness: 0.4, roughness: 0.4 })); v.position.set(-0.55 + k * 0.55, 1.95, 0.14); cjp.add(v); const sp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.03), v.material); v.add(sp); cjpValves.push(v); }
  const keySlot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 16), std({ color: 0xd0d0cc, metalness: 0.95, roughness: 0.15 })); keySlot.rotation.x = Math.PI / 2; keySlot.position.set(-0.55, 1.35, 0.1); cjp.add(keySlot);
  { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.06, 0.02), std({ color: 0x050505 })); sl.position.set(-0.55, 1.35, 0.13); cjp.add(sl); }
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 12, 40), new THREE.MeshPhysicalMaterial({ color: 0xe8e4dc, metalness: 1, roughness: 0.08, clearcoat: 1 })); bezel.position.set(0.3, 1.32, 0.1); cjp.add(bezel);
  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 32), std({ color: 0xd0140c, roughness: 0.25, emissive: 0x5a0402, emissiveIntensity: 0.6 })); button.rotation.x = Math.PI / 2; button.position.set(0.3, 1.32, 0.14); cjp.add(button);
  { const t = signTexture([
      'CATHARTIC JETTISON PROTOCOL',
      'For circumstances in which accumulated',
      'internal cargo threatens continued operation.',
      'WARNING: RELEASE IS IRREVERSIBLE.',
    ], { w:1024,h:420,bg:'#ba9b57',fg:'#231a10',font:'Oswald',weight:'600',
      sizes:[1,.68,.68,.77],weather:.12,seed:7,border:8,borderColor:'#6e5420' });
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.16,.88),
      new THREE.MeshBasicMaterial({ map:t, color:0xcab488 }));
    plaque.position.set(0,3.47,.025); cjp.add(plaque);
    const note = new THREE.Mesh(new THREE.PlaneGeometry(2.16,.39),
      new THREE.MeshBasicMaterial({ map:handText(['DO NOT ACTIVATE JUST BECAUSE','YOU CAN HANDLE WHAT COMES OUT.'],
        { w:1024,h:185,size:66,color:'#221b15',bg:'#bcaa87',rot:-.02 }),color:0xe2d6c1 }));
    note.position.set(0,2.82,.028); cjp.add(note);
  }
  const cjpFront = () => cjp.localToWorld(V(0, 1.4, 1.2));

  // ---------------------------------------------------------------- monitors + clock (facing north)
  const MO = WL.monitors;
  const screens = [];
  const screenHome = ['KEATLAND NEUROCHEMICAL', 'LINE 1: NOMINAL', '> _'];
  { const frameM = std({ color: 0x2a2c2e, metalness: 0.6, roughness: 0.5 });
    steel.beam(V(MO.x - 6, MO.y - 1.5, MO.z + 0.2), V(MO.x + 6, MO.y - 1.5, MO.z + 0.2), 0.24, 0.6, 0x2a2c2e);
    for (const dx of [-5.6, 5.6]) steel.beam(V(MO.x + dx, 0, MO.z + 0.3), V(MO.x + dx, MO.y + 2.8, MO.z + 0.3), 0.22, 0.22, 0x2a2c2e);
    for (let k = 0; k < 3; k++) {
      const x = MO.x + (k - 1) * 3.6;
      const box = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.45, 1.8), std({ color: 0xcfc6ae, roughness: 0.6 })); box.position.set(x, MO.y, MO.z + 0.4); box.castShadow = true; g.add(box);
      const sc = screen(512, 384); sc.draw((c, w, h) => crt(c, w, h, screenHome, { size: 44 }));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.05), new THREE.MeshBasicMaterial({ map: sc.texture, toneMapped: false, color: 0xbbbbbb })); m.position.set(x, MO.y, MO.z - 0.51); m.rotation.y = Math.PI; g.add(m);
      screens.push({ ...sc, mesh: m });
    }
    void frameM;
    const ck = screen(512, 160); ck.draw((c, w, h) => clockFace(c, w, h, '3:16 AM'));
    const cm = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.75), new THREE.MeshBasicMaterial({ map: ck.texture, toneMapped: false })); cm.position.set(MO.x, MO.y + 1.95, MO.z - 0.05); cm.rotation.y = Math.PI; g.add(cm);
    const cb = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.4), std({ color: 0x1a1a1a })); cb.position.set(MO.x, MO.y + 1.95, MO.z + 0.16); g.add(cb);
    screens.clock = ck; }

  // The maintenance repeater is readable from the west floor without opening a UI.
  const displayMat = new THREE.MeshBasicMaterial({ map:screens[1].texture,toneMapped:false });
  const clockMat = new THREE.MeshBasicMaterial({ map:screens.clock.texture,toneMapped:false });
  const repeater = new THREE.Group();
  repeater.position.set(-10.6,2.52,-5.65); repeater.rotation.y=Math.PI*.5; g.add(repeater);
  const bezelMat=std({ color:0x34332c,metalness:.65 });
  for (const [y,width,height,material] of [[0,2.25,1.52,displayMat],[1.01,1.54,.46,clockMat]]) {
    const casing=new THREE.Mesh(new THREE.BoxGeometry(width+.18,height+.15,.23),bezelMat);
    casing.position.set(0,y,-.09); repeater.add(casing);
    const glass=new THREE.Mesh(new THREE.PlaneGeometry(width,height),material);
    glass.position.set(0,y,.035); repeater.add(glass);
  }
  const leg=new THREE.Mesh(new THREE.BoxGeometry(.18,1.74,.18),bezelMat);
  leg.position.set(0,-1.64,-.1); repeater.add(leg);

  function setClock(time) {
    screens.clock.draw((c,w,h)=>clockFace(c,w,h,time));
  }
  function showPersonnel(state) {
    const onboarding=[
      {t:'KEATLAND EMPLOYEE ONBOARDING',size:43},'APPLICANT: DALE','STATUS: HIRED',
      {t:'PREREQUISITE: MUST FIRST BE FIRED',size:39},'STATUS: PENDING',
    ];
    const error=[
      {t:'PROCEDURAL ERROR',size:67},'EMPLOYEE ATTEMPTED TO QUIT','PRIOR TO HIRING',
    ];
    const lines=state==='onboard' ? onboarding : state==='error' ? error : screenHome;
    const style=state==='error' ? {color:'#ff5337',bg:'#1a0402',size:47} : {size:46};
    screens.forEach(sc=>sc.draw((c,w,h)=>crt(c,w,h,lines,style)));
  }

  // A secondary floor-facing terminal stays readable from the Freedomland aisle.
  const hrTerminal = V(hx - .95, 2.65, FR.z + 3.0);
  {
    const casing = new THREE.Mesh(new THREE.BoxGeometry(.34, 1.4, 2.7), std({ color: 0x3b3730, metalness: .5 }));
    casing.position.copy(hrTerminal).x += .21; g.add(casing);
    const display = new THREE.Mesh(new THREE.PlaneGeometry(2.45, 1.16),
      new THREE.MeshBasicMaterial({ map: screens[1].texture, toneMapped: false, color: 0xbbbbbb }));
    display.position.copy(hrTerminal); display.rotation.y = -Math.PI / 2; g.add(display);
  }
  function showComplaint(filed) {
    const lines = filed ? ['KEATLAND HUMAN RESOURCES', 'COMPLAINT #000001', 'SUCCESSFULLY FILED'] : screenHome;
    screens[1].draw((c, w, h) => crt(c, w, h, lines, { size: 39 }));
  }

  // ---------------------------------------------------------------- intercom horns, alarm beacons
  const speakers = [V(-hx + 0.6, 8, -20), V(hx - 0.6, 8, -20), V(-hx + 0.6, 8, 22), V(hx - 0.6, 8, 22), V(0, 8, -hz + 0.6), V(8, 8, hz - 0.6), V(-6, 8.2, 3), V(MO.x, MO.y + 2.4, MO.z)];
  for (const p of speakers) { const dir = V(-p.x, 0, 2 - p.z).normalize(); const q = new THREE.Quaternion().setFromUnitVectors(UP, dir); steel.at(new THREE.CylinderGeometry(0.32, 0.08, 0.6, 14, 1, true), p.clone().addScaledVector(dir, 0.2), 1, 0x8a8478, q); steel.at(BOX, p, V(0.18, 0.18, 0.18), 0x3a3631); }
  const beaconPos = [V(-hx + 0.5, 11.5, 0 + 12), V(hx - 0.5, 11.5, 0), V(0, 11.5, -hz + 0.5), V(NP.x, 4.4, NP.z), V(-4, 11.5, hz - 0.5)];
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x401008, toneMapped: false });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xff2010, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const beacons = beaconPos.map((p) => {
    const b = new THREE.Group(); b.position.copy(p); b.userData.collisionManaged = true; g.add(b);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), beaconMat); b.add(dome);
    const spin = new THREE.Group(); b.add(spin);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(2.2, 9, 20, 1, true), beamMat); beam.rotation.z = Math.PI / 2; beam.position.x = 4.5; spin.add(beam);
    return { b, spin };
  });
  const alarmLights = [new THREE.PointLight(0xff2010, 0, 40, 1.5), new THREE.PointLight(0xff2010, 0, 40, 1.5)];
  alarmLights[0].position.set(-12, 10, 0); alarmLights[1].position.set(14, 10, 14); g.add(...alarmLights);

  // ---------------------------------------------------------------- lamps, light shafts, dust
  const lampPos = [V(7.4,5.2,-19.5),V(-11,10.8,-9.9),V(-.8,11.8,-13.5),V(8.7,4.7,6.3),V(0,4.8,10.9)];
  for (const x of [-14, -5, 5, 14]) for (const z of [-16,-5, 5, 16]) lampPos.push(V(x, 10.7, z));
  const shadeGeo = new THREE.CylinderGeometry(0.18, 0.9, 0.7, 20, 1, true);
  const shades = new THREE.InstancedMesh(shadeGeo, std({ color: 0x2f4a3a, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }), lampPos.length);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe0a8, toneMapped: false }), lampPos.length);
  lampPos.forEach((p, i) => { dummy.position.copy(p); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); shades.setMatrixAt(i, dummy.matrix); dummy.position.y -= 0.25; dummy.updateMatrix(); bulbs.setMatrixAt(i, dummy.matrix); rails.rod(p.clone().setY(p.y + 0.35), p.clone().setY(roof - 5), 0.015, 0x2a2a28, 5); });
  g.add(shades, bulbs);
  const shafts = [];
  if (D >= 0.7) {
    const coneGeo = new THREE.CylinderGeometry(0.75, 4.2, 12, 24, 1, true);
    const coneMat = shaftMaterial(0xffd9a0, 0.075);
    lampPos.filter(p => p.y > 10).slice(0, 8).forEach((p) => { const c = new THREE.Mesh(coneGeo, coneMat); c.position.copy(p).setY(p.y - 0.3 - 6); g.add(c); });
    shafts.push(coneMat);
  }
  // window shafts: big soft beams from the south windows along the light direction
  const SUN = V(0.22, -0.62, -0.75).normalize();
  const winShaftMat = shaftMaterial(0xffe2b0, 0.22);
  for (const c of WL.windows) {
    const L = 22; const geo = new THREE.CylinderGeometry(1, 1, 1, 4, 1, true); geo.rotateY(Math.PI / 4); geo.scale(3.4 * Math.SQRT2, L, 4.0 * Math.SQRT2);
    const m = new THREE.Mesh(geo, winShaftMat); const top = V(c, 13, hz - 0.2);
    m.position.copy(top).addScaledVector(SUN, L / 2); m.quaternion.setFromUnitVectors(UP, SUN.clone().negate()); g.add(m);
  }
  const motes = dustMotes(Math.round(820 * D), new THREE.Box3(V(-hx + 2, 0.5, -hz + 2), V(hx - 2, 13, hz - 2)), 0xffe6c0, 1.5); g.add(motes);

  // ---------------------------------------------------------------- misc. floor clutter: drums, pallets, carts
  for (let i = 0; i < Math.round(18 * D); i++) {
    const x = (rng() < 0.5 ? -1 : 1) * (12 + rng() * 5), z = -19 + rng() * 38;
    if (Math.hypot(x - NP.x, z - NP.z) < 3 || Math.hypot(x - WL.stair.c.x, z - WL.stair.c.z) < 5.5 || Math.abs(z - CV.z) < 3 || (x < -15 && Math.abs(z) < 7) || (x > 15 && Math.abs(z - FR.z) < 4)) continue;
    if (WL.vats.some(([vx, vz, vr]) => Math.hypot(x - vx, z - vz) < vr + 1.5) || WL.columns.some(([cx2, cz2]) => Math.hypot(x - cx2, z - cz2) < 2)) continue;
    const k = rng();
    if (k < 0.55) { const n = 1 + Math.floor(rng() * 3); for (let j = 0; j < n; j++) { const px = x + (j % 2) * 0.62, pz = z + Math.floor(j / 2) * 0.62; steel.rod(V(px, 0, pz), V(px, 0.88, pz), 0.29, [0x2e4f7a, 0x8a2f22, 0x3f6e4a, 0xc9a227][Math.floor(rng() * 4)], 14); } }
    else { steel.beam(V(x, 0.07, z), V(x, 0.07, z + 1.2), 1.0, 0.14, 0x8a6a44); for (let j = 0; j < 3; j++) steel.at(BOX, V(x, 0.14 + 0.2 + j * 0.36, z + 0.6), V(0.9, 0.34, 1.1), [0xa98a5e, 0x9a7a52][j % 2]); }
  }

  const drumMat = std({ map:steelPlate(8,'#435953',{rust:.28}), metalness:.54, roughness:.58 });
  for (const [i, [x,z]] of [[7.7,-16.2],[-6.6,-14.2],[-4.3,13.95]].entries()) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(.31,.31,.76,14),drumMat);
    drum.position.set(x,.38,z);
    drum.castShadow = drum.receiveShadow = true;
    g.add(drum);
    movableScenery(drum,'works-feed-drum-'+i, i === 1 ? 3.2 : 2.2, 12,{surface:'metal',roll:'drum'});
  }

  // assemble batches
  g.add(steel.mesh(batchMat), pipes.mesh(pipeMat), rails.mesh(railMat), glow.mesh(glowMat, { cast: false, receive: false }));

  // floor provider for the hall (null inside the pit when the plates are gone)
  const pit = { open: false };
  let machineTime = 0;
  collision.addGround((x, z) => {
    const lx = x - WORKS.x, lz = z - WORKS.z;
    if (lx < -hx - 0.5 || lx > hx + 0.5 || lz < -hz - 0.5 || lz > hz + 0.5) return null;
    if (pit.open) {
      const r = Math.hypot(lx-DR.x,lz-DR.z);
      if (r < WL.plateR) {
        const angle = (Math.atan2(lz-DR.z,lx-DR.x)+Math.PI*2)%(Math.PI*2);
        const plate=plates[Math.floor(angle/(Math.PI/4))];
        if (r>=1.5+plate.open*7.6 && plate.open<.6) return WORKS.y;
        if (r>WL.plateR-.91) return WORKS.y-.42;
        return null;
      }
    }
    return WORKS.y;
  });

  // ---------------------------------------------------------------- runtime
  let alarm = 0, power = 1;
  return {
    group: g, vats, bottlerObs, pullVatObs, wheel, gauge, setGauge, leaves, doorWall, barricade, freedomLight, freedomHandle, setFreedomDoor, hrTerminal, showComplaint, plates, plug, plugEye, setChain, chain, grate,
    showPersonnel, setClock, throat, drainRing:ringM, holdRim:rail, bolts, roofHatch, chairDropHeight:deckY(dropX), cjp, cjpValves, button, bezel, keySlot, cjpFront, screens, speakers, lampPos, beacons, columnMats, bottleState, shafts, pit, SUN,
    stationTargets, inspection, samples, showBatch, cancelBatch() { batchAt = null; }, beaconsAt: beaconPos,
    intakeStrain: 0, intakeOpen: 0, conveyorPower:null,
    get pressure() { return pressure; },
    get alarm() { return alarm; }, set alarm(v) { alarm = v; },
    get power() { return power; }, set power(v) { power = v; },
    update(dt, t) {
      bottleState.speed = .83 * (this.conveyorPower ?? power);
      machineTime += dt * power;
      beltTex.offset.x = (beltTex.offset.x - dt * bottleState.speed / 0.6) % 1;
      updateBottles(dt);
      updateSamples(dt);
      for (const [i, {piston,y}] of pistons.entries()) piston.position.y = y + .24 * Math.pow(.5 + .5 * Math.sin(machineTime * 2.6 + i * 2), 3);
      for (const { hinge, s } of leaves) hinge.rotation.y = -s * this.intakeOpen + s * this.intakeStrain * Math.sin(t * 21 + s) * .017;
      for (const m of columnMats) m.uniforms.uPower.value = power;
      bulbs.material.color.setHex(0xffe0a8).multiplyScalar(0.12 + 0.88 * power); for (const m of shafts) m.uniforms.uK.value = 0.15 + 0.85 * power;
      // alarm beacons spin and the red lights throb
      beamMat.opacity = 0.22 * alarm; beaconMat.color.setRGB(0.25 + 0.75 * alarm, 0.06 + 0.06 * alarm, 0.03);
      beacons.forEach((b, i) => { b.spin.rotation.y = t * 4.2 + i; });
      const throb = alarm * (0.5 + 0.5 * Math.sin(t * 5.2));
      alarmLights.forEach((l, i) => { l.intensity = 260 * throb * (i ? 0.8 : 1); });
      for (const b of bolts) b.mesh.position.set(
        DR.x+b.dir.x*(WL.plateR-.28+b.open*.77), -.04-.15*b.open, DR.z+b.dir.z*(WL.plateR-.28+b.open*.77));
      for (const p of plates) { p.m.position.set(DR.x + p.dir.x * p.open * 7.6, Math.sin(Math.min(1, p.open * 3) * Math.PI / 2) * 0.35 - Math.max(0, p.open - 0.4) * 0.6, DR.z + p.dir.z * p.open * 7.6); p.m.visible = p.open < 0.99; }
    },
  };
}

function canvasStripe() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#3a3632'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#26231f'; for (let x = 0; x < 128; x += 16) g.fillRect(x, 0, 6, 64);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function hazardTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#d9a520'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#16140f'; for (let x = -64; x < 576; x += 64) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 32, 64); g.lineTo(x + 64, 0); g.lineTo(x + 32, 0); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** red seven-segment-ish clock face */
export function clockFace(g, w, h, text) {
  g.fillStyle = '#0a0302'; g.fillRect(0, 0, w, h);
  g.font = `${h * 0.86}px "VT323"`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,40,20,0.08)'; g.fillText('8:88 AM', w / 2, h / 2 + 4);
  g.shadowColor = '#ff2a10'; g.shadowBlur = 18; g.fillStyle = '#ff3a1c'; g.fillText(text, w / 2, h / 2 + 4); g.shadowBlur = 0;
}
