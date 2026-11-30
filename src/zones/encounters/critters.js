// Procedural critters for the Encounters woods. A few parameterised body plans (anuran, snake, lizard,
// spider, insect, bird, fish, ...) cover every catalogued kind; each critter is ONE merged,
// vertex-coloured mesh with its own copy of the shared critter material (same shader program), so a
// body wave (snakes, fish, larvae) or a wing flap (birds, moths) is just two uniforms.
// Kinds not listed fall back to their category's body plan, so new manifest entries always get a body.
import * as THREE from 'three';
import { V, C, part, mergeParts, ell, cap, cone, tube, mulberry } from './kit.js';

const col = (hex) => new THREE.Color(hex);
const mixC = (a, b, t) => col(a).lerp(col(b), t);
const BLACK = 0x111014, EYE = 0x1a1210;
const eyes = (P, x, y, z, r, iris = 0xd8a040) => [part(ell(V(x, y, z), r), iris), part(ell(V(-x, y, z), r), iris), part(ell(V(x * 1.08, y + r * 0.1, z + r * 0.45), r * 0.55), EYE), part(ell(V(-x * 1.08, y + r * 0.1, z + r * 0.45), r * 0.55), EYE)];

// ---------------------------------------------------------------- body plans (head towards +z, up +y, metres)
function anuran(o, rng) {
  const L = o.len ?? 0.14, P = [], body = o.color ?? 0x7a6a3a, belly = o.belly ?? 0xd8c8a0, warts = o.warts ?? 0;
  const bodyCol = (p, n, out) => { out.copy(col(body)).lerp(col(belly), THREE.MathUtils.smoothstep(-n.y, 0.2, 0.8)); if (o.spots && Math.sin(p.x * 180 + Math.sin(p.z * 140) * 3) * Math.sin(p.z * 160) > 0.55) out.lerp(col(o.spots), 0.8); if (o.stripe && Math.abs(p.x) < L * 0.05 && n.y > 0.5) out.lerp(col(o.stripe), 0.8); return out; };
  P.push(part(ell(V(0, L * 0.34, 0), L * 0.5, o.wide ?? 0.95, o.tall ?? 0.62, 1.0, { seg: 14 }), bodyCol));
  P.push(part(ell(V(0, L * 0.36, L * 0.42), L * 0.3, o.pointy ? 0.8 : 1.15, 0.6, o.pointy ? 1.25 : 0.9, { seg: 12 }), bodyCol));
  if (!o.pointy) P.push(...eyes(P, L * 0.2, L * 0.55, L * 0.5, L * 0.085, o.iris ?? 0xc89040));
  else P.push(...eyes(P, L * 0.13, L * 0.48, L * 0.58, L * 0.045, 0x3a2a20));
  for (let k = 0; k < warts; k++) { const a = rng() * 6.28, b = rng() * 1.2; const p = V(Math.cos(a) * Math.sin(b) * L * 0.46, L * 0.34 + Math.cos(b) * L * 0.3, Math.sin(a) * Math.sin(b) * L * 0.48 - L * 0.05); P.push(part(ell(p, L * (0.03 + rng() * 0.03)), mixC(body, o.wartCol ?? 0x9a7a40, 0.6))); }
  if (o.glands) for (const s of [1, -1]) P.push(part(ell(V(s * L * 0.24, L * 0.55, L * 0.22), L * 0.12, 0.7, 0.45, 1.3), mixC(body, 0xb08a50, 0.5)));
  const legL = o.legs ?? 1;
  for (const s of [1, -1]) {
    // hind legs folded under (thigh forward, shin back, foot forward), front legs propped
    const hip = V(s * L * 0.32, L * 0.25, -L * 0.3), knee = V(s * L * 0.62, L * 0.16, L * 0.05 * legL), ankle = V(s * L * 0.42, L * 0.05, -L * 0.38), toe = V(s * L * 0.62, 0.005, L * 0.1);
    P.push(part(cap(hip, knee, L * 0.1), bodyCol), part(cap(knee, ankle, L * 0.07), bodyCol), part(cap(ankle, toe, L * 0.045), bodyCol));
    const sh = V(s * L * 0.26, L * 0.25, L * 0.3), hand = V(s * L * 0.34, 0.006, L * 0.5);
    P.push(part(cap(sh, hand, L * 0.05), bodyCol));
    if (o.pads) for (const t of [toe, hand]) P.push(part(ell(t.clone().setY(0.01), L * 0.05, 1, 0.6, 1), mixC(body, 0xe0d0a0, 0.4)));
  }
  return P;
}
function snake(o, rng) {
  const L = o.len ?? 1.4, R = o.r ?? 0.03, n = 9, pts = [];
  if (o.coil) { // a resting coil, the neck raised in an S, the rattle up in the middle
    for (let i = 0; i <= 28; i++) { const t = i / 28, a = t * Math.PI * 2 * 2.2, r = 0.26 - t * 0.17; pts.push(V(Math.cos(a) * r, R * (1 + t * 2.2), Math.sin(a) * r)); }
    pts.reverse(); pts.push(V(0.05, R * 4.5, 0.1), V(0.08, R * 6.5, 0.2), V(0.04, R * 7.2, 0.3));
  } else for (let i = 0; i <= n; i++) pts.push(V(Math.sin(i * 0.9) * L * 0.05, R * 0.9, -L / 2 + i / n * L));
  const pattern = o.pattern ?? 'plain', c1 = col(o.color ?? 0x6a5a40), c2 = col(o.color2 ?? 0x2a2420), bel = col(o.belly ?? 0xd8c8a0);
  const skin = (p, nn, out) => {
    const s = o.coil ? Math.atan2(p.z, p.x) * 3 + Math.hypot(p.x, p.z) * 40 : p.z / L * 30;
    out.copy(c1);
    if (pattern === 'bands') out.lerp(c2, Math.sin(s * 1.0) > 0.3 ? 1 : 0);
    if (pattern === 'blotch') out.lerp(c2, Math.sin(s) * Math.sin(p.x * 120) > 0.15 ? 0.85 : 0);
    if (pattern === 'stripes') { const lat = Math.atan2(nn.y, nn.x); if (Math.abs(Math.sin(lat * 3)) < 0.25) out.copy(col(o.stripe ?? 0xf0e080)); }
    if (pattern === 'diamonds') out.lerp(c2, Math.abs(Math.sin(s * 0.8)) > 0.75 ? 1 : 0).lerp(col(0xe8dcc0), Math.abs(Math.sin(s * 0.8)) > 0.62 && Math.abs(Math.sin(s * 0.8)) < 0.75 ? 0.7 : 0);
    out.lerp(bel, THREE.MathUtils.smoothstep(-nn.y, 0.3, 0.9));
    return out;
  };
  const P = [part(tube(pts, (t) => R * (o.coil ? (t < 0.04 ? 0.5 + t * 12 : 1) * (1 - 0.15 * t) : Math.min(1, t * 7 + 0.15) * (1 - Math.max(0, t - 0.85) * 2.5)), { seg: o.coil ? 90 : 60, radial: 8 }), skin, { w: o.coil ? 0 : (p) => 0.2 + 0.8 * (1 - THREE.MathUtils.smoothstep(p.z, -L / 2, L / 2)) })];
  const H = pts[pts.length - 1], Hd = H.clone().sub(pts[pts.length - 2]).normalize();
  const head = H.clone().addScaledVector(Hd, R * 1.1);
  P.push(part(ell(head, R * 1.5, o.coil ? 1.25 : 1.05, 0.7, 1.4, { rot: [0, Math.atan2(Hd.x, Hd.z), 0] }), (p, nn, out) => out.copy(c1).lerp(bel, THREE.MathUtils.smoothstep(-nn.y, 0.3, 0.9))));
  const eo = Hd.clone().cross(V(0, 1, 0)).normalize();
  for (const s of [1, -1]) P.push(part(ell(head.clone().addScaledVector(eo, s * R * 1.0).add(V(0, R * 0.45, 0)).addScaledVector(Hd, R * 0.6), R * 0.32), o.eye ?? 0x1a1410));
  if (o.coil) for (let k = 0; k < 6; k++) P.push(part(ell(V(0.015, R * 1.6 + 0.012 * k + 0.04, -0.02 * k + 0.03), R * (0.85 - k * 0.07), 1.1, 0.55, 0.9), mixC(0xd8c8a8, 0x8a7a60, k % 2)));
  return P;
}
function lizard(o, rng) {
  const L = o.len ?? 0.2, P = [], c = col(o.color ?? 0x8a7050), c2 = col(o.color2 ?? 0x4a3a2a);
  const skin = (p, n, out) => { out.copy(c); if (o.stripe && Math.abs(Math.abs(p.x) - L * 0.06) < L * 0.025 && n.y > 0.2) out.copy(col(o.stripe)); if (o.mottle && Math.sin(p.x * 220) * Math.sin(p.z * 190) > 0.3) out.lerp(c2, 0.7); out.lerp(col(o.belly ?? 0xd8c8a8), THREE.MathUtils.smoothstep(-n.y, 0.3, 0.9)); return out; };
  const w = o.flat ? 1.6 : 1;
  P.push(part(ell(V(0, L * 0.09, 0), L * 0.22, 0.8 * w, o.flat ? 0.38 : 0.55, 1.35, { seg: 12 }), skin));
  P.push(part(ell(V(0, L * 0.1, L * 0.34), L * 0.12, o.flat ? 1.2 : 0.85, 0.6, 1.25), skin));
  P.push(part(tube([V(0, L * 0.08, -L * 0.22), V(L * 0.03, L * 0.05, -L * 0.45), V(-L * 0.04, L * 0.03, -L * (o.flat ? 0.6 : 0.85)), V(0, L * 0.02, -L * (o.flat ? 0.7 : 1.15))], (t) => L * 0.07 * (1 - t * 0.92), { seg: 18, radial: 6 }), skin, { w: (p) => Math.max(0, -p.z / L) }));
  P.push(...eyes(P, L * 0.07, L * 0.15, L * 0.38, L * (o.bigEyes ? 0.04 : 0.026), o.bigEyes ? 0xc8b890 : 0x3a2a1a));
  for (const s of [1, -1]) for (const [z, f] of [[L * 0.17, 1], [-L * 0.15, -1]]) {
    const a = V(s * L * 0.13 * w, L * 0.08, z), k = V(s * L * 0.28 * w, L * 0.1, z + f * L * 0.04), ft = V(s * L * 0.33 * w, 0.004, z + f * L * 0.1);
    P.push(part(cap(a, k, L * 0.03), skin), part(cap(k, ft, L * 0.025), skin));
    if (o.bigEyes) P.push(part(ell(ft, L * 0.03, 1, 0.5, 1), 0xd8c8b0));
  }
  if (o.horns) { for (let k = 0; k < 5; k++) { const a = -0.9 + k * 0.45; const b = V(Math.sin(a) * L * 0.1, L * 0.14, L * 0.28 - Math.abs(Math.sin(a)) * L * 0.05); P.push(part(cone(b, b.clone().add(V(Math.sin(a) * L * 0.08, L * 0.04, -L * 0.1)), L * 0.018), 0xc8b090)); } for (let k = 0; k < 12; k++) { const s = k % 2 ? 1 : -1, z = -L * 0.2 + Math.floor(k / 2) * L * 0.07; const b = V(s * L * 0.3, L * 0.07, z); P.push(part(cone(b, b.clone().add(V(s * L * 0.05, 0.004, 0)), L * 0.015), 0xb09878)); } }
  if (o.spiky) for (let k = 0; k < 16; k++) { const a = rng() * 6.28, z = (rng() - 0.5) * L * 0.4; const b = V(Math.cos(a) * L * 0.15, L * 0.09 + Math.abs(Math.sin(a)) * L * 0.1, z); P.push(part(cone(b, b.clone().add(V(0, L * 0.03, -L * 0.04)), L * 0.015, 4), c2)); }
  return P;
}
function spider(o, rng) {
  const S = o.size ?? 0.06, P = [], body = o.color ?? 0x3a2a1a, ab = o.abd ?? body;
  const abdC = (p, n, out) => { out.copy(col(ab)); if (o.pattern === 'garden') { const b = Math.sin(p.z / S * 9) > 0.2; out.copy(col(b ? 0xf0c020 : 0x141210)); if (Math.abs(p.x) < S * 0.06) out.copy(col(0x141210)); } if (o.pattern === 'orb' && Math.sin(p.z / S * 14 + Math.abs(p.x) / S * 8) > 0.5) out.lerp(col(0xe0c890), 0.6); return out; };
  P.push(part(ell(V(0, S * 0.5, S * 0.32), S * 0.42, 0.9, 0.62, 1.05), body));
  P.push(part(ell(V(0, S * 0.62, -S * 0.42), S * (o.abdSize ?? 0.62), 0.85, 0.78, 1.15, { seg: 12 }), abdC));
  if (o.bigEyes) { P.push(part(ell(V(S * 0.14, S * 0.62, S * 0.68), S * 0.1), 0x0a0a0a), part(ell(V(-S * 0.14, S * 0.62, S * 0.68), S * 0.1), 0x0a0a0a)); P.push(part(ell(V(S * 0.14, S * 0.66, S * 0.74), S * 0.035), 0x6a8aa0), part(ell(V(-S * 0.14, S * 0.66, S * 0.74), S * 0.035), 0x6a8aa0)); }
  else for (const s of [1, -1]) P.push(part(ell(V(s * S * 0.08, S * 0.72, S * 0.62), S * 0.045), 0x0a0a0a));
  const LL = (o.legLen ?? 1.6) * S;
  for (const s of [1, -1]) for (let k = 0; k < 4; k++) {
    const a = (k - 1.5) * 0.48, base = V(s * S * 0.25, S * 0.48, S * 0.32 + (1.5 - k) * S * 0.08);
    const dir = V(s * Math.cos(a), 0, Math.sin(a) * 1.3).normalize();
    const knee = base.clone().addScaledVector(dir, LL * 0.45).add(V(0, LL * 0.35, 0)), foot = base.clone().addScaledVector(dir, LL).setY(0.003);
    const lc = o.legCol ?? body, lr = S * (o.hairy ? 0.075 : 0.04);
    P.push(part(cap(base, knee, lr), (p, n, out) => (o.bands && Math.sin(p.length() / S * 18) > 0.3 ? out.copy(col(o.bands)) : out.copy(col(lc)))), part(cap(knee, foot, lr * 0.8), (p, n, out) => (o.bands && Math.sin(p.length() / S * 18) > 0.3 ? out.copy(col(o.bands)) : out.copy(col(lc)))));
  }
  return P;
}
function insect(o, rng) {
  const S = o.size ?? 0.05, P = [], c = o.color ?? 0x2a2a2a, c2 = o.color2 ?? c;
  const seg = o.segments ?? 0;
  if (seg) { // larva / grub / centipede: a chain of segments
    for (let k = 0; k < seg; k++) { const t = k / (seg - 1), z = (t - 0.5) * S * (o.long ?? 2.2), y = o.curl ? Math.sin(t * Math.PI) * S * 0.35 : 0; const r = S * (o.taper ? 0.22 * (1 - Math.abs(t - 0.45) * 0.8) : 0.2) * (k === seg - 1 ? 1.1 : 1); P.push(part(ell(V(o.curl ? Math.sin(t * Math.PI * 0.9) * S * 0.25 : 0, r * 0.9 + y, z), r, 1.15, 0.85, 0.75), (p, n, out) => { out.copy(col(k === seg - 1 ? (o.head ?? c) : (k % 2 ? c : c2))); if (o.spots && n.y > 0.4 && k % 2) out.lerp(col(o.spots), 0.8); return out; }, { w: Math.abs(t - 1) })); if (o.legsPer) for (const s of [1, -1]) P.push(part(cap(V(s * r * 0.8, r * 0.6, z), V(s * r * 2.2, 0.002, z + S * 0.02), S * 0.02), o.legCol ?? c, { w: Math.abs(t - 1) })); }
    if (o.glow) P.push(part(ell(V(0, S * 0.2, -S * (o.long ?? 2.2) * 0.45), S * 0.12), 0xd8ff60));
    return P;
  }
  // head / thorax / abdomen, six legs, optional wings and antennae
  const abdL = o.abdLen ?? 1;
  P.push(part(ell(V(0, S * 0.42, S * 0.55), S * 0.22, 1, 0.9, 0.9), o.head ?? c));
  P.push(part(ell(V(0, S * 0.45, S * 0.15), S * 0.3, 1, 0.85, 1.0), o.thorax ?? c));
  P.push(part(ell(V(0, S * 0.42, -S * 0.5 * abdL), S * 0.34, o.abdWide ?? 0.95, 0.8, 1.45 * abdL), (p, n, out) => { out.copy(col(c)); if (o.bandsCol && Math.sin(p.z / S * 14) > 0.2) out.copy(col(o.bandsCol)); return out; }));
  if (o.eyes) for (const s of [1, -1]) P.push(part(ell(V(s * S * 0.15, S * 0.5, S * 0.62), S * 0.13), o.eyes));
  for (const s of [1, -1]) for (let k = 0; k < 3; k++) { const b = V(s * S * 0.2, S * 0.35, S * (0.3 - k * 0.18)), kn = b.clone().add(V(s * S * 0.35, S * 0.15, S * (0.1 - k * 0.12))), f = b.clone().add(V(s * S * 0.55, -S * 0.35 + 0.003, S * (0.2 - k * 0.3))); P.push(part(cap(b, kn, S * 0.035), o.legCol ?? c), part(cap(kn, f, S * 0.03), o.legCol ?? c)); }
  if (o.antennae) for (const s of [1, -1]) P.push(part(cap(V(s * S * 0.08, S * 0.55, S * 0.72), V(s * S * 0.35, S * 0.9, S * (o.antennae === 'long' ? 1.3 : 1.0)), S * 0.015), o.head ?? c));
  if (o.wings) for (const s of [1, -1]) { // flat leaf-like wings (aF lets them flap)
    const wg = new THREE.CircleGeometry(S * (o.wingSize ?? 0.75), 12); wg.scale(o.wingW ?? 0.55, 1, 1); wg.rotateX(-Math.PI / 2); wg.rotateY(s * (o.wingSpread ?? 0.35)); wg.translate(s * S * 0.38, S * 0.72, -S * 0.28);
    P.push(part(wg, (p, n, out) => { out.copy(col(o.wings)); if (o.wingPat && Math.sin(p.x / S * 12) * Math.sin(p.z / S * 10) > 0.3) out.lerp(col(o.wingPat), 0.8); return out; }, { f: s }));
  }
  return P;
}
function bird(o, rng) {
  const S = o.size ?? 0.25, P = [], c = o.color ?? 0x3a3030, bel = o.belly ?? c, head = o.head ?? c;
  const bodyC = (p, n, out) => out.copy(col(c)).lerp(col(bel), THREE.MathUtils.smoothstep(-n.y + n.z * 0.3, 0.0, 0.7));
  P.push(part(ell(V(0, S * 0.55, 0), S * 0.42, 0.8, 0.8, 1.2, { seg: 14 }), bodyC));
  const hz = o.longNeck ? S * 0.75 : S * 0.48, hy = o.longNeck ? S * 1.15 : S * 0.95;
  if (o.longNeck) P.push(part(cap(V(0, S * 0.7, S * 0.35), V(0, hy, hz), S * 0.09), head));
  P.push(part(ell(V(0, hy, hz), S * 0.2, 0.9, 0.95, 1.05), head));
  P.push(part(cone(V(0, hy, hz + S * 0.16), V(0, hy - S * (o.hook ? 0.08 : 0.02), hz + S * (o.beak ?? 0.32)), S * (o.beakR ?? 0.06), 6), o.beakCol ?? 0x3a3020));
  for (const s of [1, -1]) P.push(part(ell(V(s * S * 0.13, hy + S * 0.05, hz + S * 0.09), S * 0.04), o.eye ?? 0x0a0808));
  // tail: a fan or a wedge
  if (o.fan) { for (let k = 0; k < 9; k++) { const a = (k - 4) * 0.2; P.push(part(ell(V(Math.sin(a) * S * 0.55, S * 0.75 + Math.cos(a) * S * 0.55, -S * 0.5), S * 0.18, 0.5, 1.6, 0.15, { rot: [0.3, 0, -a] }), (p, n, out) => out.copy(col(o.tail ?? c)).lerp(col(0xd8c8a0), Math.sin(p.y / S * 9) > 0.7 ? 0.6 : 0))); } }
  else P.push(part(ell(V(0, S * 0.5, -S * 0.62), S * 0.22, 0.6, 0.18, 1.6, { rot: [-0.3, 0, 0] }), o.tail ?? c));
  // wings folded along the body (or spread to dry); aF flaps them
  for (const s of [1, -1]) { const spread = o.spread ? 1 : 0; const wg = ell(V(s * S * (0.3 + spread * 0.45), S * (0.62 + spread * 0.2), -S * 0.05), S * 0.36, spread ? 1.6 : 0.35, spread ? 0.12 : 0.6, spread ? 0.8 : 1.15, { rot: [0, 0, -s * (spread ? 0.2 : 0.15)] }); P.push(part(wg, (p, n, out) => out.copy(col(o.wing ?? c)).lerp(col(0x0a0808), Math.abs(p.x) / S > 0.9 ? 0.4 : 0), { f: s })); }
  if (o.legs !== false) for (const s of [1, -1]) P.push(part(cap(V(s * S * 0.12, S * 0.25, S * 0.05), V(s * S * 0.13, 0.003, S * 0.08), S * 0.03), o.legCol ?? 0x5a4a3a));
  if (o.wattle) P.push(part(ell(V(0, hy - S * 0.15, hz + S * 0.1), S * 0.08, 0.6, 1.4, 0.7), 0xc03040));
  return P;
}
function fish(o, rng) {
  const S = o.size ?? 0.2, P = [], c = col(o.color ?? 0x8a9a5a), b = col(o.belly ?? 0xe8d8a0);
  const skin = (p, n, out) => { out.copy(c).lerp(b, THREE.MathUtils.smoothstep(-n.y, 0.0, 0.8)); if (o.bars && Math.sin(p.z / S * 16) > 0.5 && n.y > -0.2) out.lerp(col(o.bars), 0.5); if (o.cheek && p.z > S * 0.2 && Math.abs(n.x) > 0.5) out.lerp(col(o.cheek), 0.5); return out; };
  P.push(part(ell(V(0, 0, 0), S * 0.5, 0.36, o.deep ?? 0.72, 1.0, { seg: 14 }), skin, { w: (p) => Math.max(0, -p.z / S) * 0.8 + 0.1 }));
  const tail = new THREE.ConeGeometry(S * 0.28, S * 0.36, 3); tail.rotateX(-Math.PI / 2); tail.scale(0.15, 1.1, 1); tail.translate(0, 0, -S * 0.62); P.push(part(tail, c.clone().multiplyScalar(0.8), { w: 1.2 }));
  const dor = new THREE.ConeGeometry(S * 0.25, S * 0.22, 3); dor.scale(0.12, 1, 1.6); dor.translate(0, S * 0.36, -S * 0.05); P.push(part(dor, c.clone().multiplyScalar(0.7), { w: 0.4 }));
  for (const s of [1, -1]) P.push(part(ell(V(s * S * 0.13, S * 0.08, S * 0.33), S * 0.06), 0x1a1410), part(ell(V(s * S * 0.13, S * 0.09, S * 0.36), S * 0.03), 0xd0c070));
  if (o.ear) for (const s of [1, -1]) P.push(part(ell(V(s * S * 0.17, S * 0.06, S * 0.2), S * 0.05, 0.4, 1, 1), o.ear));
  return P;
}
function crayfish(o, rng) {
  const S = 0.14, P = [], c = o.color ?? 0x8a3a24;
  for (let k = 0; k < 6; k++) P.push(part(ell(V(0, S * 0.2, -k * S * 0.17), S * (0.2 - k * 0.018), 1.1, 0.7, 0.75), c, { w: k / 6 }));
  P.push(part(ell(V(0, S * 0.24, S * 0.25), S * 0.26, 0.9, 0.75, 1.4), c));
  const fan = new THREE.CircleGeometry(S * 0.2, 8, 0, Math.PI); fan.rotateX(-Math.PI / 2); fan.translate(0, S * 0.15, -S * 1.0); P.push(part(fan, c, { w: 1 }));
  for (const s of [1, -1]) { const a = V(s * S * 0.18, S * 0.25, S * 0.5), b = V(s * S * 0.35, S * 0.3, S * 0.85); P.push(part(cap(a, b, S * 0.05), c), part(ell(b.clone().add(V(s * S * 0.04, 0, S * 0.16)), S * 0.11, 0.7, 0.45, 1.5), c)); P.push(part(cap(V(s * S * 0.05, S * 0.3, S * 0.6), V(s * S * 0.4, S * 0.4, S * 1.6), S * 0.012), c)); for (let k = 0; k < 3; k++) P.push(part(cap(V(s * S * 0.18, S * 0.18, S * (0.3 - k * 0.12)), V(s * S * 0.4, 0.003, S * (0.35 - k * 0.15)), S * 0.025), c)); }
  for (const s of [1, -1]) P.push(part(ell(V(s * S * 0.08, S * 0.36, S * 0.62), S * 0.035), 0x0a0a0a));
  return P;
}
function turtle(o) {
  const S = 0.28, P = [];
  P.push(part(ell(V(0, S * 0.32, 0), S * 0.5, 0.82, 0.48, 1.0, { seg: 16 }), (p, n, out) => out.copy(col(0x4a5a2a)).lerp(col(0xc8b040), Math.sin(p.x / S * 30) * Math.sin(p.z / S * 26) > 0.6 ? 0.6 : 0).lerp(col(0xd8c070), THREE.MathUtils.smoothstep(-n.y, 0.5, 1.0))));
  P.push(part(cap(V(0, S * 0.25, S * 0.4), V(0, S * 0.35, S * 0.68), S * 0.09), 0x3a4a2a), part(ell(V(0, S * 0.38, S * 0.72), S * 0.12, 0.9, 0.8, 1.2), (p, n, out) => out.copy(col(0x3a4a2a)).lerp(col(0xd03020), Math.abs(p.x) > S * 0.07 && p.y < S * 0.4 && p.z < S * 0.74 ? 0.9 : 0)));
  for (const s of [1, -1]) for (const z of [0.3, -0.3]) P.push(part(ell(V(s * S * 0.38, S * 0.15, z * S), S * 0.1, 1.3, 0.5, 0.9), 0x3a4a2a));
  for (const s of [1, -1]) P.push(part(ell(V(s * S * 0.07, S * 0.42, S * 0.8), S * 0.025), 0x0a0a0a));
  return P;
}
function mammalCow() {
  const P = [], c = 0xb07848, d = 0x6a4028;
  P.push(part(ell(V(0, 1.0, 0), 0.6, 0.62, 0.62, 1.35, { seg: 16 }), (p, n, out) => out.copy(col(c)).lerp(col(0xd8b890), THREE.MathUtils.smoothstep(-n.y, 0.4, 0.9) * 0.5)));
  P.push(part(cap(V(0, 1.15, 0.7), V(0, 1.05, 1.1), 0.2), c), part(ell(V(0, 1.0, 1.25), 0.2, 0.85, 1.0, 1.35), (p, n, out) => out.copy(col(c)).lerp(col(0x2a1a18), p.z > 1.45 ? 1 : 0)));
  for (const s of [1, -1]) { P.push(part(ell(V(s * 0.2, 1.12, 1.15), 0.1, 1.3, 0.4, 0.6, { rot: [0, 0, s * 0.3] }), d), part(ell(V(s * 0.13, 1.12, 1.33), 0.04), 0x0a0808)); for (const z of [0.55, -0.6]) P.push(part(cap(V(s * 0.22, 0.85, z), V(s * 0.22, 0.05, z + 0.02), 0.075), (p, n, out) => out.copy(col(c)).lerp(col(0x1a1210), p.y < 0.12 ? 1 : 0))); }
  P.push(part(cap(V(0, 1.15, -0.8), V(0, 0.55, -0.95), 0.03), c), part(ell(V(0, 0.68, -0.38), 0.14, 0.9, 0.55, 1.0), 0xe0a0a0));
  return P;
}
function bones() {
  const P = [], bc = 0xe0d6c0;
  for (let k = 0; k < 7; k++) { const z = -0.35 + k * 0.11, h = 0.28 - Math.abs(k - 3) * 0.02; const pts = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; pts.push(V(Math.cos(a) * 0.24, Math.sin(a) * h * 0.6 + 0.02, z + Math.sin(a) * 0.03)); } P.push(part(tube(pts, () => 0.012, { seg: 14, radial: 5 }), bc)); }
  P.push(part(tube([V(0, 0.05, -0.6), V(0, 0.1, 0), V(0, 0.07, 0.5)], () => 0.025, { seg: 12, radial: 6 }), bc));
  P.push(part(ell(V(0.1, 0.08, 0.75), 0.09, 0.8, 0.7, 1.6, { rot: [0, 0.4, 0] }), bc));
  for (const s of [1, -1]) P.push(part(tube([V(0.1 + s * 0.05, 0.14, 0.68), V(0.1 + s * 0.15, 0.3, 0.6), V(0.1 + s * 0.22, 0.42, 0.7)], () => 0.012, { seg: 8, radial: 5 }), 0xc8b8a0));
  P.push(part(cap(V(0.35, 0.03, -0.2), V(0.65, 0.03, 0.15), 0.02), bc), part(cap(V(-0.4, 0.03, 0.2), V(-0.7, 0.03, -0.1), 0.02), bc));
  return P;
}
function nest() {
  const P = [];
  const t = new THREE.TorusGeometry(0.13, 0.055, 8, 16); t.rotateX(Math.PI / 2); t.translate(0, 0.06, 0); P.push(part(t, (p, n, out) => out.copy(col(0x6a5034)).lerp(col(0xa08458), Math.sin(Math.atan2(p.z, p.x) * 23 + p.y * 90) > 0.4 ? 0.7 : 0)));
  P.push(part(ell(V(0, 0.03, 0), 0.12, 1, 0.35, 1), 0x4a3a28));
  for (let k = 0; k < 3; k++) { const a = k * 2.1; P.push(part(ell(V(Math.cos(a) * 0.045, 0.07, Math.sin(a) * 0.045), 0.032, 0.8, 0.8, 1.1, { rot: [0.3, a, 0] }), (p, n, out) => out.copy(col(0x9ad0d8)).lerp(col(0x5a3a2a), Math.sin(p.x * 600) * Math.sin(p.z * 640) > 0.7 ? 0.8 : 0))); }
  return P;
}
function barnacles(rng) {
  const P = [];
  for (let k = 0; k < 11; k++) { const a = rng() * 6.28, r = rng() * 0.09, b = V(Math.cos(a) * r, 0, Math.sin(a) * r), tip = b.clone().add(V((rng() - 0.5) * 0.08, 0.12 + rng() * 0.08, (rng() - 0.5) * 0.08)); P.push(part(cap(b, tip, 0.018), 0x5a3a3a), part(ell(tip, 0.028, 0.8, 1.3, 0.6), (p, n, out) => out.copy(col(0xe8e0d0)).lerp(col(0xff8a6a), p.y > tip.y + 0.02 ? 0.6 : 0))); }
  return P;
}
function galleries() {
  // a peeled, standing log section whose pale wood carries the larva galleries (drawn into vertex colour)
  const P = [], g = new THREE.CylinderGeometry(0.28, 0.32, 1.5, 24, 16, false); g.translate(0, 0.75, 0);
  P.push(part(g, (p, n, out) => { const a = Math.atan2(p.z, p.x), y = p.y; out.copy(col(0xc8ac80)); if (a > 1.2) out.copy(col(0x4a3a2a)); const u = a * 3, v = y * 9; const gal = Math.abs(Math.sin(u * 1.7 + Math.sin(v * 1.3) * 1.4)) < 0.12 && Math.sin(v * 0.6) > -0.2 || (Math.abs(Math.sin(v * 2.2 + u * 0.4)) < 0.08 && Math.cos(u * 2) > 0.2); if (a <= 1.2 && gal) out.copy(col(0x5a3a2a)); return out; }));
  return P;
}
function puppyParts() { // Little Bit: grey and black, a white blaze, a wiry coat, and his diplomatic sash
  const body = [], c = 0x4a4a50, w = 0xe8e4dc, k = 0x1a1a1e;
  const coat = (p, n, out) => { out.copy(col(c)).lerp(col(k), Math.sin(p.x * 60) * Math.sin(p.z * 50) > 0.3 ? 0.6 : 0); if (n.y < -0.4 || (p.z > 0.12 && n.z > 0.3)) out.lerp(col(w), 0.85); return out; };
  body.push(part(ell(V(0, 0.27, 0), 0.15, 0.85, 0.8, 1.35, { seg: 14 }), coat));
  body.push(part(ell(V(0, 0.42, 0.22), 0.11, 1.0, 0.95, 1.0, { seg: 14 }), (p, n, out) => { out.copy(col(k)); if (Math.abs(p.x) < 0.03 + (p.z - 0.22) * 0.3 && n.z > 0) out.copy(col(w)); return out; }));
  body.push(part(ell(V(0, 0.38, 0.31), 0.06, 0.85, 0.7, 1.1), w), part(ell(V(0, 0.39, 0.37), 0.022), 0x0a0a0a));
  for (const s of [1, -1]) body.push(part(ell(V(s * 0.045, 0.45, 0.31), 0.018), 0x0a0808), part(ell(V(s * 0.1, 0.46, 0.18), 0.06, 0.35, 1.2, 0.8, { rot: [0.2, 0, s * 0.5] }), k));
  body.push(part(cap(V(0, 0.32, -0.18), V(0, 0.45, -0.28), 0.025), c));
  const sash = new THREE.TorusGeometry(0.135, 0.018, 6, 24); sash.scale(0.95, 1.15, 1); sash.rotateY(Math.PI / 2); sash.rotateX(0.55); sash.translate(0, 0.29, 0.03); body.push(part(sash, (p, n, out) => out.copy(col(0xd8406a)).lerp(col(0xffc050), Math.abs(Math.sin(p.y * 90)) > 0.85 ? 0.8 : 0)));
  body.push(part(ell(V(0.1, 0.22, 0.12), 0.025, 1, 1, 0.4), 0xffc050)); // the medal
  return body;
}
function personParts() { // Keaten among the junipers: green shirt, dark trousers, half hidden
  const P = [], skin = 0xd8a07a, shirt = 0x5a6a3a, pants = 0x2a2a34;
  P.push(part(ell(V(0, 1.25, 0), 0.22, 1, 1.45, 0.75, { seg: 14 }), shirt));
  P.push(part(ell(V(0, 1.68, 0.02), 0.12, 0.9, 1.1, 1.0, { seg: 14 }), (p, n, out) => out.copy(col(skin)).lerp(col(0x6a4a30), p.y > 1.74 || (p.y < 1.62 && n.z > 0.2) ? 0.7 : 0)));
  for (const s of [1, -1]) { P.push(part(cap(V(s * 0.1, 0.85, 0), V(s * 0.1, 0.06, 0.02), 0.075), pants), part(cap(V(s * 0.25, 1.42, 0), V(s * 0.3, 1.0, 0.12), 0.055), shirt), part(cap(V(s * 0.3, 1.0, 0.12), V(s * 0.22, 1.38, 0.3), 0.045), skin)); P.push(part(ell(V(s * 0.045, 1.7, 0.12), 0.012), 0x1a1210)); }
  return P;
}
function plantParts(kind, rng) {
  const P = [], g = 0x4a6a2a;
  if (kind === 'pricklypear') { const pads = [[0, 0.25, 0, 0], [0.18, 0.55, 0.02, 0.5], [-0.16, 0.5, 0, -0.4], [0.05, 0.85, 0, 0.1]]; for (const [x, y, z, r] of pads) { const e = ell(V(x, y, z), 0.2, 0.8, 1.05, 0.2, { rot: [0, 0, r] }); P.push(part(e, (p, n, out) => out.copy(col(0x5a7a3a)).lerp(col(0xd8d0a0), Math.sin(p.x * 140) * Math.sin(p.y * 140) > 0.85 ? 0.8 : 0))); } for (let k = 0; k < 5; k++) P.push(part(ell(V(0.05 + (rng() - 0.5) * 0.35, 1.0 + rng() * 0.1, 0), 0.04, 0.8, 1.1, 0.8), 0xc0306a)); return P; }
  if (kind === 'yucca') { for (let k = 0; k < 22; k++) { const a = k * 2.4, t = 0.3 + (k % 5) * 0.12; P.push(part(cone(V(0, 0.05, 0), V(Math.cos(a) * t * 0.7, 0.4 + t * 0.6, Math.sin(a) * t * 0.7), 0.025, 3), (p, n, out) => out.copy(col(0x5a7a5a)).lerp(col(0xc8c080), p.y / 1.2))); } P.push(part(cap(V(0, 0.4, 0), V(0, 1.9, 0), 0.02), 0x6a7a3a)); for (let k = 0; k < 10; k++) P.push(part(ell(V((rng() - 0.5) * 0.12, 1.4 + k * 0.05, (rng() - 0.5) * 0.12), 0.035, 0.8, 1.2, 0.8), 0xf0e8d0)); return P; }
  if (kind === 'reeds') { for (let k = 0; k < 14; k++) { const x = (rng() - 0.5) * 0.5, z = (rng() - 0.5) * 0.5, H = 0.8 + rng() * 0.8; P.push(part(tube([V(x, 0, z), V(x * 1.1, H * 0.6, z), V(x * 1.4 + 0.08, H, z)], () => 0.01, { seg: 6, radial: 3 }), 0x7a8a40, { w: 0 })); } return P; }
  if (kind === 'vine') { const pts = []; for (let i = 0; i < 14; i++) pts.push(V(Math.sin(i * 0.9) * 0.25, i * 0.11, Math.cos(i * 0.9) * 0.25)); P.push(part(tube(pts, () => 0.012, { seg: 40, radial: 4 }), 0x5a4a2a)); for (let i = 1; i < 13; i++) { const p = pts[i]; P.push(part(ell(p.clone().add(V(0.05, 0, 0)), 0.06, 1, 0.15, 0.7, { rot: [0, i, 0.3] }), 0x4a7a3a)); } return P; }
  if (kind === 'umbel') { for (let k = 0; k < 5; k++) { const x = (rng() - 0.5) * 0.4, z = (rng() - 0.5) * 0.4, H = 0.6 + rng() * 0.4; P.push(part(cap(V(x, 0, z), V(x, H, z), 0.012), g)); for (let j = 0; j < 9; j++) { const a = j * 0.7; P.push(part(ell(V(x + Math.cos(a) * 0.07, H + 0.02, z + Math.sin(a) * 0.07), 0.025), 0xf0e8f0)); } } return P; }
  if (kind === 'mullein') { for (let k = 0; k < 9; k++) { const a = k * 0.7; P.push(part(ell(V(Math.cos(a) * 0.17, 0.05, Math.sin(a) * 0.17), 0.16, 0.5, 0.12, 1.1, { rot: [0, -a + Math.PI / 2, 0] }), 0x9aa88a)); } P.push(part(cap(V(0, 0, 0), V(0, 1.1, 0), 0.03), 0x9aa88a)); for (let k = 0; k < 12; k++) P.push(part(ell(V((rng() - 0.5) * 0.06, 0.65 + k * 0.04, (rng() - 0.5) * 0.06), 0.03), 0xf0d040)); return P; }
  if (kind === 'daisy') { for (let k = 0; k < 7; k++) { const x = (rng() - 0.5) * 0.45, z = (rng() - 0.5) * 0.45, H = 0.35 + rng() * 0.25; P.push(part(cap(V(x, 0, z), V(x, H, z), 0.01), g), part(ell(V(x, H, z), 0.04, 1, 0.5, 1), 0x5a3a2a)); for (let j = 0; j < 10; j++) { const a = j * 0.63; P.push(part(ell(V(x + Math.cos(a) * 0.06, H, z + Math.sin(a) * 0.06), 0.035, 1.2, 0.15, 0.45, { rot: [0, -a, 0] }), 0xb07ad8)); } } return P; }
  if (kind === 'greens') { for (let k = 0; k < 16; k++) { const a = k * 2.4, r = 0.08 + (k % 4) * 0.05; P.push(part(ell(V(Math.cos(a) * r, 0.12 + (k % 3) * 0.04, Math.sin(a) * r), 0.11, 0.55, 0.12, 1, { rot: [0.5, -a, 0] }), 0x5a8a3a)); } return P; }
  // berrybush (default)
  for (let k = 0; k < 6; k++) { const a = k * 1.1; P.push(part(ell(V(Math.cos(a) * 0.25, 0.4 + (k % 2) * 0.2, Math.sin(a) * 0.25), 0.3, 1, 0.8, 1), 0x3a5a2a)); }
  for (let k = 0; k < 18; k++) { const a = rng() * 6.28, b = rng() * 1.4; P.push(part(ell(V(Math.cos(a) * Math.sin(b) * 0.5, 0.45 + Math.cos(b) * 0.35, Math.sin(a) * Math.sin(b) * 0.5), 0.035), k % 3 ? 0x5a1a4a : 0xb02a4a)); }
  return P;
}
function mushroomParts(kind, rng) {
  const P = [];
  if (kind === 'shelf') { for (let k = 0; k < 5; k++) { const s = new THREE.SphereGeometry(0.16 - k * 0.015, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2); s.scale(1, 0.3, 0.7); s.translate(0, 0.15 + k * 0.14, 0.1); P.push(part(s, (p, n, out) => out.copy(col(0xd09050)).lerp(col(0x8a4a2a), Math.sin(Math.hypot(p.x, p.z - 0.1) * 90) > 0 ? 0.5 : 0))); } const st = new THREE.CylinderGeometry(0.16, 0.2, 0.9, 12); st.translate(0, 0.45, -0.08); P.push(part(st, 0x5a4434)); return P; }
  if (kind === 'puffballs') { for (let k = 0; k < 6; k++) { const a = rng() * 6.28, r = rng() * 0.25; P.push(part(ell(V(Math.cos(a) * r, 0.05, Math.sin(a) * r), 0.05 + rng() * 0.05, 1, 0.85, 1), 0xf0ead8)); } return P; }
  const n = kind === 'glowcaps' ? 9 : 6;
  for (let k = 0; k < n; k++) {
    const a = rng() * 6.28, r = rng() * 0.25, H = (kind === 'glowcaps' ? 0.06 : 0.1) + rng() * 0.1, x = Math.cos(a) * r, z = Math.sin(a) * r, cr = (kind === 'glowcaps' ? 0.025 : 0.05) + rng() * 0.03;
    P.push(part(cap(V(x, 0, z), V(x, H, z), cr * 0.25), 0xe8dcc8));
    const cp = new THREE.SphereGeometry(cr, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2); cp.scale(1, 0.7, 1); cp.translate(x, H, z);
    P.push(part(cp, kind === 'glowcaps' ? 0xff9ac8 : (p, nn, out) => out.copy(col(0xa0402a)).lerp(col(0xf0e0c0), Math.sin(p.x * 200) * Math.sin(p.z * 210) > 0.75 ? 1 : 0)));
  }
  return P;
}
function toadIdol() { // a carved limestone toad, moss on its back: a memorial seat for the river toad
  const P = anuran({ len: 0.5, color: 0xb8ac90, belly: 0xa89c80, warts: 18, wartCol: 0xc8bca0, glands: true, iris: 0xd0c090 }, mulberry(3));
  const base = new THREE.CylinderGeometry(0.36, 0.42, 0.2, 16); base.translate(0, -0.1, 0); P.push(part(base, 0xa89c80));
  return P;
}

// ---------------------------------------------------------------- the kinds (catalogued) -> body plan + look + motion
const KIND = {
  // toads and frogs (exact species do not matter): Keaten's favourites
  toadking: { plan: 'anuran', o: { len: 0.24, color: 0x8a7a54, belly: 0xd8c8a0, warts: 34, wartCol: 0xa88a50, glands: true }, crown: true },
  toad: { plan: 'anuran', o: { len: 0.13, color: 0x7a6a48, warts: 24, glands: true, spots: 0x4a3a28 } },
  toad2: { plan: 'anuran', o: { len: 0.12, color: 0x8a6a48, warts: 22, glands: true, stripe: 0xd8c890 } },
  narrowmouth: { plan: 'anuran', o: { len: 0.07, color: 0x4a3a34, belly: 0x8a8070, pointy: true, tall: 0.75, wide: 0.85 } },
  leopard: { plan: 'anuran', o: { len: 0.13, color: 0x6a8a4a, spots: 0x2a3a20, belly: 0xe8e0c8, tall: 0.5, wide: 0.75, legs: 1.3 } },
  treefrog: { plan: 'anuran', o: { len: 0.08, color: 0x7a8a6a, spots: 0x4a5a40, pads: true } },
  graytree: { plan: 'anuran', o: { len: 0.085, color: 0x8a8a7a, spots: 0x4a4a40, pads: true, belly: 0xe8d890 } },
  cricket: { plan: 'anuran', o: { len: 0.05, color: 0x6a6a4a, spots: 0x3a4a2a, stripe: 0x9ab050, tall: 0.5 } },
  cricket2: { plan: 'anuran', o: { len: 0.05, color: 0x7a6a50, spots: 0x3a2a20, tall: 0.5 } },
  toadidol: { plan: 'toadidol' },
  // snakes
  ratsnake: { plan: 'snake', o: { len: 1.6, r: 0.032, color: 0x8a7a5a, color2: 0x3a3028, pattern: 'blotch' } },
  ratsnake2: { plan: 'snake', o: { len: 1.5, r: 0.03, color: 0x7a6a4a, color2: 0x2a2420, pattern: 'blotch' } },
  ratsnake3: { plan: 'snake', o: { len: 1.3, r: 0.028, color: 0x9a8a6a, color2: 0x4a3a2a, pattern: 'blotch' } },
  plains: { plan: 'snake', o: { len: 1.1, r: 0.027, color: 0xa89878, color2: 0x6a4a34, pattern: 'blotch' } },
  water: { plan: 'snake', o: { len: 0.95, r: 0.032, color: 0x8a6a3a, color2: 0x3a2a1c, pattern: 'bands' } },
  waterdark: { plan: 'snake', o: { len: 0.9, r: 0.03, color: 0x4a4034, color2: 0x1a1814, pattern: 'blotch' } },
  ribbon: { plan: 'snake', o: { len: 0.85, r: 0.016, color: 0x1a1a1a, pattern: 'stripes', stripe: 0xf0d050 } },
  ribbon2: { plan: 'snake', o: { len: 0.8, r: 0.015, color: 0x2a2420, pattern: 'stripes', stripe: 0xe8c860 } },
  flathead: { plan: 'snake', o: { len: 0.3, r: 0.008, color: 0x9a6a4a, belly: 0xe8a0a0 } },
  rattlesnake: { plan: 'snake', o: { coil: true, r: 0.045, color: 0x8a7a5a, color2: 0x3a2e24, pattern: 'diamonds', eye: 0x6a5020 } },
  // lizards
  horned: { plan: 'lizard', o: { len: 0.16, color: 0xb09070, color2: 0x6a4a34, mottle: true, flat: true, horns: true } },
  skink: { plan: 'lizard', o: { len: 0.13, color: 0x7a5a3a, stripe: 0x2a1a14 } },
  gecko: { plan: 'lizard', o: { len: 0.12, color: 0xd8c0a8, color2: 0x8a6a5a, mottle: true, bigEyes: true, belly: 0xf0e0d0 } },
  spiny: { plan: 'lizard', o: { len: 0.26, color: 0x7a7a6a, color2: 0x3a3a34, mottle: true, spiky: true } },
  // spiders
  garden: { plan: 'spider', o: { size: 0.06, color: 0xe8e0d0, abd: 0xf0c020, pattern: 'garden', legCol: 0x1a1a1a, bands: 0xd0a040, legLen: 2.3 } },
  orb: { plan: 'spider', o: { size: 0.05, color: 0x8a5a3a, abd: 0x9a6a3a, pattern: 'orb', legLen: 1.7, bands: 0xc89a6a } },
  barn: { plan: 'spider', o: { size: 0.045, color: 0x6a4a2a, abd: 0x7a5a3a, pattern: 'orb', legLen: 1.6 } },
  jumper: { plan: 'spider', o: { size: 0.03, color: 0x1a1a1a, abd: 0x2a2a2a, bigEyes: true, legLen: 1.1, hairy: true, bands: 0xe8e0d0 } },
  lynx: { plan: 'spider', o: { size: 0.04, color: 0x5ac040, abd: 0x60c840, legLen: 2.0, legCol: 0xb8c060, bands: 0x1a1a1a } },
  tarantula: { plan: 'spider', o: { size: 0.09, color: 0x4a3426, abd: 0x3a281c, hairy: true, legLen: 1.5, abdSize: 0.7 } },
  // insects and kin
  flylarva: { plan: 'insect', o: { size: 0.06, segments: 9, color: 0x9a8a6a, color2: 0x7a6a50, long: 3, head: 0x4a3a2a }, wave: 0.02 },
  tachinid: { plan: 'insect', o: { size: 0.04, color: 0x2a2a2a, bandsCol: 0xe0b040, eyes: 0x8a3a2a, wings: 0xc8c8d0, wingSize: 0.9, abdLen: 0.8 } },
  horsefly: { plan: 'insect', o: { size: 0.05, color: 0x141414, eyes: 0x2a2a3a, wings: 0x404048, wingSize: 1.0, abdLen: 0.9, abdWide: 1.1 } },
  dungbeetle: { plan: 'insect', o: { size: 0.05, color: 0x2a5a3a, head: 0x3a6a8a, thorax: 0x8a3a3a, abdLen: 0.7, abdWide: 1.25, antennae: 'short' }, ball: true },
  grub: { plan: 'insect', o: { size: 0.06, segments: 10, color: 0xf0e8d8, color2: 0xe8dcc8, head: 0x8a5a2a, long: 2.2, curl: true, taper: true }, wave: 0.01 },
  beetlelarva: { plan: 'insect', o: { size: 0.05, segments: 9, color: 0x3a2a24, color2: 0x4a3a2a, head: 0x2a1a14, long: 2.6, legsPer: true }, wave: 0.01 },
  fireflylarva: { plan: 'insect', o: { size: 0.04, segments: 10, color: 0x2a2224, color2: 0x3a2a2c, spots: 0xe8a0a0, long: 2.6, glow: true }, glow: true },
  cicada: { plan: 'insect', o: { size: 0.06, color: 0x6a8a5a, head: 0x5a7a4a, eyes: 0xd03030, wings: 0xb8d0c0, wingSize: 1.1, wingSpread: 0.15, wingW: 0.45, abdLen: 0.9 } },
  cryptic: { plan: 'insect', o: { size: 0.055, color: 0x8a8a7a, head: 0x7a7a6a, eyes: 0x5a4a3a, wings: 0x9a9a8a, wingPat: 0x5a5a4a, wingSize: 1.1, wingSpread: 0.15, wingW: 0.45 } },
  planthopper: { plan: 'insect', o: { size: 0.035, color: 0x6ac050, head: 0x7ad060, eyes: 0xc04040, wings: 0x8ad070, wingSize: 1.0, wingSpread: 0.1, abdLen: 0.8 } },
  ant: { plan: 'insect', o: { size: 0.03, color: 0x1a1414, head: 0x2a1a14, thorax: 0x6a2a1a, abdLen: 0.9, antennae: 'long' } },
  lichenmoth: { plan: 'insect', o: { size: 0.04, color: 0x2a2a6a, head: 0x2a2a2a, wings: 0xe07a30, wingPat: 0x3a4ab0, wingSize: 1.2, wingW: 0.75, wingSpread: 0.6, antennae: 'short' } },
  webworm: { plan: 'insect', o: { size: 0.035, color: 0x8a7a5a, wings: 0xa08a60, wingPat: 0x5a4a34, wingSize: 1.2, wingW: 0.7, wingSpread: 0.7, antennae: 'long' } },
  centipede: { plan: 'insect', o: { size: 0.05, segments: 15, color: 0x2a4aa0, color2: 0x3a5ab0, head: 0xc03a2a, long: 4.2, legsPer: true, legCol: 0xe8c040 }, wave: 0.015 },
  // birds
  turkey: { plan: 'bird', o: { size: 0.6, color: 0x3a2e24, belly: 0x2a2018, head: 0x8aa0b8, wing: 0x5a4a3a, fan: true, tail: 0x5a4030, beak: 0.2, wattle: true, legCol: 0x8a6a5a } },
  eagle: { plan: 'bird', o: { size: 0.55, color: 0x3a2a1e, head: 0xf0ece0, beakCol: 0xe8b030, beak: 0.3, beakR: 0.07, hook: true, tail: 0xf0ece0, legCol: 0xe8b030 } },
  bobwhite: { plan: 'bird', o: { size: 0.16, color: 0x8a5a3a, belly: 0xd8c0a0, head: 0x6a4a30, beak: 0.16, beakR: 0.07 } },
  bunting: { plan: 'bird', o: { size: 0.12, color: 0x7ab040, belly: 0xe03a30, head: 0x3a4ad0, wing: 0x6aa040, beak: 0.18, beakR: 0.06 } },
  hummingbird: { plan: 'bird', o: { size: 0.07, color: 0x5a8a5a, belly: 0xe0e0d0, head: 0x5a8a5a, beak: 0.6, beakR: 0.03, legs: false } },
  raven: { plan: 'bird', o: { size: 0.34, color: 0x141418, head: 0x141418, beakCol: 0x101014, beak: 0.38, beakR: 0.08 } },
  cormorant: { plan: 'bird', o: { size: 0.42, color: 0x1a1a1e, head: 0x1a1a1e, beakCol: 0xe0902a, beak: 0.32, beakR: 0.045, hook: true, longNeck: true, spread: true } },
  // water
  shiner: { plan: 'fish', o: { size: 0.17, color: 0xc8b048, belly: 0xf0e0a0 } },
  bluegill: { plan: 'fish', o: { size: 0.18, color: 0x4a6a5a, belly: 0xe8b050, bars: 0x2a3a3a, deep: 0.9, ear: 0x101418 } },
  warmouth: { plan: 'fish', o: { size: 0.2, color: 0x5a4a34, belly: 0xc8a070, bars: 0x2a2018, cheek: 0x8a3a2a, deep: 0.8 } },
  sunfish: { plan: 'fish', o: { size: 0.17, color: 0x4a6a5a, belly: 0xe8c060, cheek: 0x2a8aa0, deep: 0.8, ear: 0x101418 } },
  crayfish: { plan: 'crayfish' },
  slider: { plan: 'turtle' },
  // the rest
  cow: { plan: 'cow' }, deer: { plan: 'bones' }, nest: { plan: 'nest' }, barnacles: { plan: 'barnacles' }, galleries: { plan: 'galleries' },
};
const BY_CATEGORY = { toad: 'toad', frog: 'treefrog', snake: 'ratsnake', lizard: 'skink', spider: 'orb', insect: 'ant', bird: 'bunting', fish: 'shiner', centipede: 'centipede', crayfish: 'crayfish', turtle: 'slider', mammal: 'cow', bones: 'deer', nest: 'nest', barnacles: 'barnacles', galleries: 'galleries' };

/** build the mesh parts for an entry; returns { geo, look } */
export function critterGeometry(entry, seed = 1) {
  const rng = mulberry(seed);
  const cat = entry.category, k = entry.kind;
  if (cat === 'plant') return { geo: mergeParts(plantParts(k, rng)), look: { size: 0.6 } };
  if (cat === 'mushroom') return { geo: mergeParts(mushroomParts(k, rng)), look: { size: 0.3, glow: k === 'glowcaps' } };
  if (cat === 'pet') return { geo: mergeParts(puppyParts()), look: { size: 0.4 } };
  if (cat === 'person') return { geo: mergeParts(personParts()), look: { size: 1.8 } };
  const K = KIND[k] || KIND[BY_CATEGORY[cat]] || KIND.ant;
  const o = K.o || {};
  let P;
  switch (K.plan) {
    case 'anuran': P = anuran(o, rng); break;
    case 'snake': P = snake(o, rng); break;
    case 'lizard': P = lizard(o, rng); break;
    case 'spider': P = spider(o, rng); break;
    case 'insect': P = insect(o, rng); break;
    case 'bird': P = bird(o, rng); break;
    case 'fish': P = fish(o, rng); break;
    case 'crayfish': P = crayfish(o, rng); break;
    case 'turtle': P = turtle(o); break;
    case 'cow': P = mammalCow(); break;
    case 'bones': P = bones(); break;
    case 'nest': P = nest(); break;
    case 'barnacles': P = barnacles(rng); break;
    case 'galleries': P = galleries(); break;
    case 'toadidol': P = toadIdol(); break;
    default: P = insect({}, rng);
  }
  if (K.crown) { // the toad king: a ring of tiny glowing caps for a crown
    const L = o.len; for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; const b = V(Math.cos(a) * L * 0.16, L * 0.62, L * 0.32 + Math.sin(a) * L * 0.14); P.push(part(cap(b, b.clone().add(V(0, L * 0.08, 0)), L * 0.012), 0xe8dcc8)); const cp = new THREE.SphereGeometry(L * 0.04, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2); cp.translate(b.x, b.y + L * 0.08, b.z); P.push(part(cp, 0xffb050)); }
  }
  if (K.ball) { const b = new THREE.IcosahedronGeometry(0.06, 2); b.translate(0, 0.06, 0.12); P.push(part(b, 0x5a4030)); }
  const plan = K.plan;
  const size = { anuran: o.len ?? 0.14, snake: o.coil ? 0.5 : (o.len ?? 1.2) * 0.5, lizard: (o.len ?? 0.2) * 1.2, spider: (o.size ?? 0.05) * 2.5, insect: (o.size ?? 0.05) * (o.segments ? 2 : 1.6), bird: (o.size ?? 0.25) * 1.4, fish: o.size ?? 0.2, crayfish: 0.25, turtle: 0.35, cow: 1.6, bones: 0.8, nest: 0.25, barnacles: 0.2, galleries: 1.5, toadidol: 0.5 }[plan] ?? 0.2;
  return { geo: mergeParts(P), look: { plan, size, wave: K.wave ?? (plan === 'snake' && !o.coil ? 0.06 : plan === 'fish' ? 0.04 : 0), freq: plan === 'snake' ? 9 / Math.max(0.3, o.len ?? 1) : plan === 'fish' ? 18 : 30, flap: plan === 'bird' || o.wings ? 1 : 0, glow: !!K.glow || !!o.glow, coil: !!o.coil, crown: !!K.crown } };
}

/** default interact style by size and type: small things are poked, big things and creatures slapped */
export function touchStyleFor(entry, look) {
  if (entry.touchStyle) return entry.touchStyle;
  if (entry.category === 'pet' || entry.kind === 'rattlesnake') return 'poke';
  if (entry.category === 'snake') return null; // ambiguous: either
  if (entry.category === 'person' || look.size > 0.55) return 'slap';
  return 'poke';
}

/** a cluster of caps for dressing (the toad grotto's ring) */
export function decorMushrooms(kind, seed = 1) { return mergeParts(mushroomParts(kind, mulberry(seed))); }
