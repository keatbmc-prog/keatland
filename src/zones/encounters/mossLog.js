// The big hollow mossy log: the portal to the Encounters woods (in the hub) and the way back (in the
// woods). You crawl in at the mouth and come out of the other log. One merged mesh for the bark shell,
// one for the moss / fungus / glow, so each log is a handful of draw calls.
import * as THREE from 'three';
import { sweepGeometry, blobGeometry, ensureAttrs } from '../../geometry/sweep.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { organicMaterial, getTextures } from '../../materials/library.js';
import { fbm3 } from '../../core/noise.js';
import { V, mulberry } from './kit.js';

const canon = (g) => { ensureAttrs(g); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'aSway', 'aPhase'].includes(k)) g.deleteAttribute(k); if (!g.attributes.normal) g.computeVertexNormals(); if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); } return g; };

let MATS = null;
function mats() {
  if (MATS) return MATS;
  const T = getTextures();
  MATS = {
    bark: organicMaterial({ color: 0x4a3426, color2: 0x1c120e, veinColor: 0xff7aa8, veinAmount: 0.22, veinScale: 0.9, breath: 0.015, roughness: 0.88, rim: 0.25, rimColor: 0x5a2a4a, normalMap: T.barkNormal, normalScale: 1.6, colorScale: 0.4 }),
    inner: organicMaterial({ color: 0x6a3a2c, color2: 0x2a1410, veinColor: 0xffb050, veinAmount: 0.55, veinScale: 1.6, breath: 0.03, roughness: 0.7, rim: 0.1, normalMap: T.fleshNormal, normalScale: 1.2, side: THREE.BackSide, emissive: 0x1a0804 }),
    moss: organicMaterial({ color: 0x5f7a2a, color2: 0x2c3a14, veinColor: 0xff9ac8, veinAmount: 0.18, veinScale: 2.2, breath: 0.04, roughness: 0.95, rim: 0.35, rimColor: 0x8aa04a, normalMap: T.fleshNormal, normalScale: 2.2, colorScale: 0.9 }),
    fungus: organicMaterial({ color: 0xe0a070, color2: 0x8a4a5a, veinColor: 0xffb050, veinAmount: 0.4, veinScale: 3, breath: 0.02, roughness: 0.5, rim: 0.5, rimColor: 0xff7aa8, emissive: 0x2a0c10 }),
  };
  return MATS;
}

/**
 * @param base   world position of the mouth (on the ground)
 * @param facing yaw the mouth opens towards (its outward direction)
 */
export function buildMossLog({ parent, base, facing = 0, ground = () => base.y, collision = null, length = 6.2, radius = 1.2, seed = 5, detail = 1 }) {
  const rng = mulberry(seed), M = mats();
  const g = new THREE.Group(); g.name = 'mossLog'; g.position.copy(base); g.rotation.y = facing; parent.add(g);
  const front = V(Math.sin(facing), 0, Math.cos(facing));
  // the log runs from the mouth (local z = 0) back to z = -length, resting on the ground
  const gy = (lz) => { const w = base.clone().addScaledVector(front, lz); return (ground(w.x, w.z) ?? base.y) - base.y; };
  const sag = (z) => 0.15 * Math.sin((z / length) * Math.PI);
  const pts = [];
  for (let i = 0; i <= 8; i++) { const z = -i / 8 * length; pts.push(V(0.12 * Math.sin(i * 1.3 + seed), radius * 0.86 + gy(z) * 0.6 + sag(-z), z + 0.35)); }
  const axis = new THREE.CatmullRomCurve3(pts);
  const tub = Math.round(40 * Math.max(0.6, detail)), rad = Math.round(22 * Math.max(0.6, detail));
  // the shell: thick, split, knotted; the mouth flares and is ragged
  const R = (t, a) => radius * (1 + 0.08 * Math.sin(a * 3 + t * 9 + seed) + 0.06 * fbm3(Math.cos(a) * 2, t * 6, Math.sin(a) * 2 + seed, 3) + (t < 0.05 ? (0.05 - t) * 3 : 0) + 0.12 * Math.pow(Math.max(0, Math.sin(a * 2 + 1)) * Math.max(0, Math.sin(t * 17 + seed)), 6));
  const outer = canon(sweepGeometry(axis, { tubular: tub, radial: rad, radius: R, uvScale: [3, 4] }));
  const inner = canon(sweepGeometry(axis, { tubular: tub, radial: rad, radius: (t, a) => radius * 0.8 * (1 + 0.05 * Math.sin(a * 5 + t * 13)), uvScale: [3, 4] }));
  // a ragged lip joining outer and inner at the mouth (a torus squashed along the axis)
  const lip = new THREE.TorusGeometry(radius * 0.92, radius * 0.16, 10, rad * 2); lip.scale(1, 1, 1.4); lip.translate(pts[0].x, pts[0].y, pts[0].z);
  { const p = lip.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), a = Math.atan2(y - pts[0].y, x); p.setZ(i, p.getZ(i) + 0.05 * Math.sin(a * 7 + seed)); } lip.computeVertexNormals(); }
  const lipFar = lip.clone(); lipFar.translate(0, pts[8].y - pts[0].y, pts[8].z - pts[0].z);
  const shell = new THREE.Mesh(mergeGeometries([outer, canon(lip), canon(lipFar)]), M.bark); shell.castShadow = shell.receiveShadow = true;
  const innerM = new THREE.Mesh(inner, M.inner);
  // moss: lumpy carpets over the top half; shelf fungus and small caps along the flanks
  const moss = [], fungus = [];
  const nM = Math.round(22 * Math.max(0.5, detail));
  for (let i = 0; i < nM; i++) {
    const t = 0.04 + rng() * 0.92, a = Math.PI / 2 + (rng() - 0.5) * 2.2; const P = axis.getPointAt(t);
    const b = blobGeometry(0.35 + rng() * 0.45, { detail: 2, noise: 0.4, seed: rng() * 9, squash: [1.3, 0.38, 1.2] });
    b.translate(P.x + Math.cos(a) * radius * 1.02, P.y + Math.sin(a) * radius * 1.0, P.z); moss.push(canon(b));
  }
  for (let i = 0; i < Math.round(9 * Math.max(0.5, detail)); i++) {
    const t = 0.1 + rng() * 0.8, side = rng() < 0.5 ? -1 : 1, P = axis.getPointAt(t), a = side > 0 ? 0.15 : Math.PI - 0.15;
    const s = new THREE.SphereGeometry(0.22 + rng() * 0.2, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2); s.scale(1, 0.28, 0.8); s.rotateZ(side * 0.12);
    s.translate(P.x + Math.cos(a) * radius * 1.05 + side * 0.08, P.y + Math.sin(a) * radius + (rng() - 0.2) * 0.5, P.z); fungus.push(canon(s));
  }
  // little caps on stems at the mouth
  for (let i = 0; i < 7; i++) { const a = 0.4 + i * 0.35, x = Math.cos(a) * radius * 1.15, y = pts[0].y + Math.sin(a) * radius * 1.1; const st = new THREE.CylinderGeometry(0.02, 0.03, 0.14, 6); st.translate(x, y + 0.07, 0.25); const c = new THREE.SphereGeometry(0.07, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); c.scale(1, 0.6, 1); c.translate(x, y + 0.14, 0.25); fungus.push(canon(st), canon(c)); }
  const mossM = new THREE.Mesh(mergeGeometries(moss), M.moss); mossM.receiveShadow = true;
  const funM = new THREE.Mesh(mergeGeometries(fungus), M.fungus);
  // the glow deep inside: a soft amber disc you crawl towards
  const glowT = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,190,110,0.9)'); gr.addColorStop(0.4, 'rgba(255,120,150,0.35)'); gr.addColorStop(1, 'rgba(90,40,80,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(radius * 1.9, radius * 1.9), new THREE.MeshBasicMaterial({ map: glowT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  glow.position.copy(axis.getPointAt(0.55)); g.add(shell, innerM, mossM, funM, glow);
  // collision: the shell is solid except the mouth you crawl into
  if (collision) for (let z = -1.6; z > -length; z -= 1.1) { const w = base.clone().addScaledVector(front, z); collision.addObstacle({ x: w.x, z: w.z, r: radius * 1.05, top: base.y + radius * 1.82, kind: 'log' }); } // FUN:move: walk along its back
  const center = base.clone();
  return {
    group: g, center, front, axis, glow, length, radius,
    /** distance in front of the mouth (along) and sideways (side) */
    local(p) { const d = p.clone().sub(center); return { along: d.dot(front), side: d.x * Math.cos(facing) - d.z * Math.sin(facing) }; },
    /** world point inside the log: lz < 0 goes in, at crawling height */
    inside(lz, h = 0.62) { const p = center.clone().addScaledVector(front, lz); p.y = center.y + gy(Math.min(0, lz)) + h + (lz < 0 ? 0.25 : 0); return p; },
    update(dt, t) { glow.material.opacity = 0.75 + 0.25 * Math.sin(t * 1.7); },
  };
}

/** the crawl: down onto hands and knees, through the dark bark, out of the other log, and up */
export function logRide(transitions, { from, to, toPos, toYaw, setRealm, realm, name }) {
  const T = transitions; if (T.active) return;
  const cam = T.camera; T.player.enabled = false; T.audio?.whoosh(4, false);
  const start = cam.position.clone(), startQ = cam.quaternion.clone();
  const A = 3.0, DUR = 6.6, up = V(0, 1, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  const look = (p, dir, roll = 0) => { m.lookAt(p, p.clone().add(dir), up); q.setFromRotationMatrix(m); return q; };
  let swapped = false;
  T.active = {
    name, dur: DUR,
    step: (t) => {
      const P = T.post.uniforms;
      if (t < A) {
        const u = t / A, k = u * u * (3 - 2 * u);
        // kneel at the mouth, then crawl in (a hands-and-knees rhythm: bob and a little roll)
        const kneel = from.inside(0.8, 0.75), deep = from.inside(-from.length * 0.62, 0.62);
        const p = k < 0.35 ? start.clone().lerp(kneel, k / 0.35) : kneel.clone().lerp(deep, (k - 0.35) / 0.65);
        const crawl = Math.max(0, (k - 0.3) / 0.7);
        p.y += Math.abs(Math.sin(t * 5.2)) * 0.05 * crawl;
        cam.position.copy(p);
        cam.quaternion.copy(startQ).slerp(look(p, from.front.clone().negate().setY(-0.08)), Math.min(1, k * 2.2));
        cam.rotateZ(Math.sin(t * 2.6) * 0.035 * crawl);
        P.uFade.value = Math.max(0, (u - 0.72) / 0.28) * 0.95; P.uChroma.value = 0.002 * u;
        return;
      }
      if (!swapped) { swapped = true; setRealm(realm); T.audio?.whoosh(3, true); }
      const v = Math.min(1, (t - A) / (DUR - A)), k = v * v * (3 - 2 * v);
      // crawl out of the other log's mouth, then stand up facing out
      const inP = to.inside(-2.4, 0.62), mouth = to.inside(0.9, 0.7), stand = toPos.clone().setY(toPos.y + 1.7);
      const p = k < 0.6 ? inP.clone().lerp(mouth, k / 0.6) : mouth.clone().lerp(stand, (k - 0.6) / 0.4);
      p.y += Math.abs(Math.sin(t * 5.2)) * 0.05 * (1 - k);
      cam.position.copy(p);
      const dir = V(-Math.sin(toYaw), 0, -Math.cos(toYaw)); dir.y = -0.06 * (1 - k);
      cam.quaternion.copy(look(p, dir)); cam.rotateZ(Math.sin(t * 2.6) * 0.035 * (1 - k));
      P.uFade.value = Math.max(0, 0.95 - v * 2.4); P.uChroma.value = 0.002 * (1 - k);
    },
    end: () => { T.post.uniforms.uFade.value = 0; T.player.teleport(toPos.clone(), toYaw, 0); },
  };
  T.t = 0;
}
