// The Smithy's working stations (the parts that move or glow): the coal fire and its flames, the hand-crank
// blower that makes it roar, the belt grinder (its belt runs, its switch flips), the whetstone, the quench
// water (ripples), the bell over the smith's stool, the hanging bulb. Each station is found by aiming at it
// (aims[]: { id, at (local), r, reach, label, touch }), the fire's heat and the water are offered to the
// steel through env(worldPos).
import * as THREE from 'three';
import { SM, SPOTS, V } from './layout.js';
import { Bin, box, cyl, lump, C, rnd, rng } from './kit.js';

const NOISE = `float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
export { NOISE };
const FLAME_VS = `varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FLAME_FS = `varying vec2 vUv; varying vec3 vP; uniform float uTime; uniform float uHeat; ${NOISE}
  void main() { vec2 u = vUv; float n = n3(vec3(u.x * 4.0 + vP.x * 3.0, u.y * 3.0 - uTime * 2.6, vP.z * 3.0 + uTime * 0.3));
    float shape = smoothstep(0.5, 0.15, abs(u.x - 0.5) * (1.0 + u.y * 1.6)) * smoothstep(1.0, 0.05, u.y + n * 0.55 * (0.6 + 0.6 * (1.0 - uHeat)));
    vec3 c = mix(vec3(1.0, 0.25, 0.03), vec3(1.0, 0.75, 0.32), smoothstep(0.6, 0.0, u.y)); c = mix(c, vec3(0.6, 0.75, 1.0), smoothstep(0.08, 0.0, u.y) * uHeat * 0.6);
    gl_FragColor = vec4(c * shape * (0.35 + 1.2 * uHeat), 1.0); }`;
const WATER_VS = `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const WATER_FS = `varying vec2 vP; uniform float uTime; uniform vec3 uSplash; uniform float uGlow; uniform float uR;
  void main() { float r = length(vP) / uR; float age = uTime - uSplash.z; vec2 sp = vP - uSplash.xy;
    float ring = sin(length(sp) * 90.0 - age * 14.0) * exp(-age * 1.6) * smoothstep(age * 0.35 + 0.05, age * 0.35 - 0.02, length(sp));
    float idle = sin(vP.x * 40.0 + uTime * 0.9) * sin(vP.y * 37.0 - uTime * 0.7) * 0.06;
    vec3 c = vec3(0.03, 0.045, 0.05) + vec3(0.9, 0.35, 0.1) * (0.05 + 0.2 * uGlow) * (0.6 + idle * 4.0 + ring * 2.0);
    c += vec3(0.25, 0.3, 0.35) * smoothstep(0.75, 1.0, r) * 0.25; // the meniscus at the rim
    gl_FragColor = vec4(c, 1.0); }`;

export function buildStations({ site, quality, materials, fx, sounds, time }) {
  const mob = !!quality.mobile, M = materials;
  const out = { aims: [], boost: 0, grinderOn: false, beltSpeed: 0 };
  // ---- the fire: coals (one mesh, their cracks glow with the fire's heat) and a few flame tongues
  const f = SPOTS.forge, b = f.bed;
  { const bin = new Bin(); const n = mob ? 46 : 90;
    for (let i = 0; i < n; i++) { const x = b.x0 + 0.03 + rng() * (b.x1 - b.x0 - 0.06), z = b.z0 + 0.03 + rng() * (b.z1 - b.z0 - 0.06), r = 0.022 + rng() * 0.03; bin.add(lump(r, x, b.y + r * 0.4 + rng() * 0.03, z, 0.35, i + 50, 1, 0.75, 1, mob ? 0 : 1), (p, nn, o) => o.setRGB(0.08, 0.075, 0.07)); }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uHeat = out.heatU = { value: 0.3 }; s.uniforms.uTime = time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCP = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCP; uniform float uHeat; uniform float uTime;\n' + NOISE)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float cn = n3(vCP * 38.0 + vec3(0.0, uTime * 0.25, 0.0)) * 0.7 + n3(vCP * 90.0 - uTime * 0.4) * 0.3;
          float hotK = smoothstep(0.55 - uHeat * 0.35, 0.95, cn) * (0.45 + 0.75 * uHeat) * (0.85 + 0.15 * sin(uTime * 7.0 + vCP.x * 40.0));
          totalEmissiveRadiance += mix(vec3(0.7, 0.08, 0.0), vec3(1.0, 0.55, 0.12), hotK) * hotK * 3.2;`);
    };
    mat.customProgramCacheKey = () => 'smithy-coals';
    out.coals = bin.mesh(mat, 'smithy:coals'); site.add(out.coals); }
  { const parts = []; for (let i = 0; i < (mob ? 4 : 7); i++) { const g = new THREE.PlaneGeometry(0.22, 0.34); g.translate(0, 0.17, 0); g.rotateY(rng() * Math.PI); g.translate(b.x0 + 0.1 + rng() * (b.x1 - b.x0 - 0.2), b.y + 0.04, b.z0 + 0.08 + rng() * (b.z1 - b.z0 - 0.16)); parts.push(g); }
    const fg = mergePlanes(parts);
    out.flameMat = new THREE.ShaderMaterial({ vertexShader: FLAME_VS, fragmentShader: FLAME_FS, uniforms: { uTime: time, uHeat: { value: 0.3 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    out.flames = new THREE.Mesh(fg, out.flameMat); out.flames.name = 'smithy:flames'; out.flames.renderOrder = 4; site.add(out.flames); }
  // ---- the blower's crank
  { const bl = SPOTS.bellows, bin = new Bin(); bin.add(box(0.03, 0.24, 0.02, 0, 0.1, 0), C(0x2a2a2a)); bin.add(cyl(0.018, 0.018, 0.1, 0, 0.21, 0.05, 6, Math.PI / 2), C(0x6a4a2a)); bin.add(cyl(0.03, 0.03, 0.04, 0, 0, 0, 8, Math.PI / 2), C(0x2a2a2a));
    out.crank = bin.mesh(M.iron, 'smithy:crank'); out.crank.position.set(bl.x, 0.95, bl.z + 0.09); site.add(out.crank); out.crankSpin = 0;
    out.aims.push({ id: 'crank', at: V(bl.x, 1.0, bl.z + 0.1), r: 0.32, reach: 2.2, label: 'crank', touch: 'poke', repeat: true }); /* (hold E / X: keep cranking) */ }
  // ---- the grinder: its belt (scrolling grit) and its switch
  { const g = SPOTS.grinder, x = g.x;
    const pts = [[-3.98, 1.575], [-3.65, 1.31], [-3.65, 1.03], [-4.18, 0.92], [-4.36, 1.0], [-4.3, 1.1], [-4.1, 1.5]].map(([z, y]) => new THREE.Vector2(z, y));
    const loop = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(x, p.y, p.x)), true, 'centripetal', 0.2);
    const N = 90, pos = [], uv = [], idx = [], P = new THREE.Vector3(); let L = 0, prev = null;
    for (let i = 0; i <= N; i++) { loop.getPointAt(i / N, P); if (prev) L += P.distanceTo(prev); prev = P.clone(); pos.push(P.x - 0.025, P.y, P.z, P.x + 0.025, P.y, P.z); uv.push(0, L * 4, 1, L * 4); }
    for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bg.setIndex(idx); bg.computeVertexNormals();
    const c = document.createElement('canvas'); c.width = 64; c.height = 128; const cx = c.getContext('2d'); cx.fillStyle = '#2a3a6a'; cx.fillRect(0, 0, 64, 128); for (let i = 0; i < 700; i++) { cx.fillStyle = ['#1a2440', '#5a6a9a', '#c0a040', '#101018'][i % 4]; cx.fillRect(Math.random() * 64, Math.random() * 128, 1.5, 1.5); } cx.fillStyle = '#d8d0c0'; cx.fillRect(0, 60, 64, 3); // the splice
    const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; out.beltTex = tex;
    out.belt = new THREE.Mesh(bg, new (mob ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial)({ map: tex, side: THREE.DoubleSide, ...(mob ? {} : { roughness: 0.95 }) })); out.belt.name = 'smithy:belt'; site.add(out.belt);
    const sb = new Bin(); sb.add(box(0.012, 0.05, 0.012, 0, 0.025, 0), C(0xd0c8b0)); out.toggle = sb.mesh(M.iron, 'smithy:switch'); out.toggle.position.set(3.55, g.bench.y - 0.12, -3.535); out.toggle.rotation.x = 0.5; site.add(out.toggle);
    out.aims.push({ id: 'switch', at: V(3.4, 1.05, -3.7), r: 0.4, reach: 2.2, label: 'switch', touch: 'poke' }); }
  // ---- quench water
  { const q = SPOTS.quench; out.waterU = { uTime: time, uSplash: { value: new THREE.Vector3(0, 0, -99) }, uGlow: { value: 0 }, uR: { value: q.r - 0.01 } };
    const wm = new THREE.Mesh(new THREE.CircleGeometry(q.r - 0.008, mob ? 20 : 32), new THREE.ShaderMaterial({ vertexShader: WATER_VS, fragmentShader: WATER_FS, uniforms: out.waterU }));
    wm.rotation.x = -Math.PI / 2; wm.position.set(q.x, q.water, q.z); wm.name = 'smithy:water'; site.add(wm); out.water = wm; }
  // ---- the bell (over the smith's stool) and the hanging bulb
  { const bb = new Bin(); const bell = new THREE.LatheGeometry([[0.0, -0.09], [0.06, -0.085], [0.058, -0.06], [0.045, -0.02], [0.035, 0.02], [0.015, 0.03], [0, 0.03]].map(([r, y]) => new THREE.Vector2(r, y)), mob ? 10 : 16); bell.translate(0, -0.12, 0); bb.add(bell, C(0x8a6a3a)); bb.add(cyl(0.004, 0.004, 0.12, 0, -0.06, 0, 4), C(0x3a3a3a)); bb.add(cyl(0.005, 0.005, 0.55, 0, -0.45, 0.02, 4), C(0xb0a080)); bb.add(cyl(0.012, 0.012, 0.05, 0, -0.74, 0.02, 6), C(0x6a4a2a));
    out.bell = bb.mesh(M.iron, 'smithy:bell'); out.bell.position.set(SPOTS.bell.x, 1.9, SPOTS.bell.z); site.add(out.bell); out.bellA = 0; out.bellV = 0;
    out.aims.push({ id: 'ring', at: V(SPOTS.bell.x, 1.55, SPOTS.bell.z + 0.05), r: 0.3, reach: 2.4, label: 'ring', touch: 'poke' }); }
  { const lb = new Bin(); lb.add(cyl(0.004, 0.004, 0.88, 0, -0.44, 0, 4), C(0x1a1a1a)); lb.add(cyl(0.025, 0.16, 0.1, 0, -0.92, 0, mob ? 10 : 16, 0, 0, 0, true), C(0x5a6a5a));
    out.bulb = lb.mesh(M.tin, 'smithy:lamp'); out.bulb.position.set(SPOTS.bulb.x, 3.45, SPOTS.bulb.z); site.add(out.bulb);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.25, 0.8) })); glass.position.y = -0.96; out.bulb.add(glass);
    out.bulbLight = new THREE.PointLight(0xffd6a6, 6.6, 12, 1.35); out.bulbLight.position.y = -1.0; out.bulb.add(out.bulbLight); out.bulbA = 0; out.bulbV = 0.05; }
  // ---- lights: the fire, and whichever steel is hottest
  out.forgeLight = new THREE.PointLight(0xff9450, 6, 11, 1.7); out.forgeLight.position.set(f.x, 1.15, f.z + 0.35); site.add(out.forgeLight);
  out.hotLight = new THREE.PointLight(0xff6a20, 0, 4, 2); site.add(out.hotLight);
  // a soft warm fill along the bench and the grinder (the glow off the tin over them; always there, the work lights add to it)
  out.fillLight = new THREE.PointLight(0xffc690, mob ? 2.6 : 2.3, 7.5, 1.2); out.fillLight.position.set(4.4, 2.3, -1.6); site.add(out.fillLight);
  // a clamp-on dome work lamp (a spun aluminium reflector on a spring clamp) on the purlin over the maker's wall: it lights the frames
  { const gl = SPOTS.gallery, bin = new Bin(); const lx = gl.x + 1.3, lz = (gl.z0 + gl.z1) / 2, ly = 2.5;
    const dome = new THREE.LatheGeometry([[0.012, 0.0], [0.03, -0.01], [0.075, -0.06], [0.105, -0.13], [0.112, -0.15], [0.108, -0.152]].map(([r, y]) => new THREE.Vector2(r, y)), mob ? 10 : 16);
    dome.rotateZ(0.55); dome.translate(lx, ly, lz); bin.add(dome, C(0x8a8a86));
    bin.add(cyl(0.016, 0.016, 0.05, lx, ly + 0.02, lz, 8, 0, 0, 0.55), C(0x2a2a2a)); // the socket
    bin.add(box(0.018, 0.09, 0.05, lx + 0.05, ly + 0.09, lz, 0, 0, 0.4), C(0x3a3a3c)); bin.add(box(0.06, 0.012, 0.05, lx + 0.06, ly + 0.15, lz), C(0xa03a20)); // the clamp, its red grip
    bin.add(cyl(0.0035, 0.0035, 0.75, lx + 0.12, ly - 0.3, lz + 0.02, 4, 0, 0, 0.15), C(0x111111)); // the cord down the wall
    const m = bin.mesh(M.iron, 'smithy:clamp-lamp'); if (m) site.add(m);
    out.wallLight = new THREE.PointLight(0xffd8a0, mob ? 3.6 : 4.4, 6.5, 1.35); out.wallLight.position.set(lx - 0.1, ly - 0.15, lz); site.add(out.wallLight); }

  // ---- the work lights: two 4-ft single-tube shop lights hung on chains under the purlins (over the anvil and tool
  // table; between the grinder and the bench), one switched pair: a pull chain hangs from each. Off, they are dead
  // tubes; pulled on, they flicker and catch the way a cold fluorescent does. Three draws in all (fixtures, tubes, chains).
  { const FIX = [{ x: -1.15, z: -1.0, y: 2.55, chain: 0.5 }, { x: 4.6, z: -2.5, y: 2.55, chain: -0.5 }], L = 1.22;
    const roofY = (z) => 3.7 + (2.75 - 3.7) * ((z + 4.6) / 9.2);
    const hb = new Bin(), tb = new Bin(), cb = new Bin(), enamel = C(0xb8b2a2), dirty = C(0x8a8478), steel = C(0x3a3836);
    for (const f of FIX) {
      hb.add(box(L, 0.035, 0.06, f.x, f.y + 0.045, f.z), enamel); // the channel (the ballast inside)
      for (const s of [-1, 1]) { hb.add(box(L - 0.02, 0.004, 0.05, f.x, f.y + 0.012, f.z + s * 0.045, s * 0.55, 0, 0), dirty); // the reflector's lips
        hb.add(box(0.012, 0.05, 0.035, f.x + s * (L / 2 - 0.02), f.y + 0.01, f.z), steel); // the tombstones (lamp holders)
        const top = roofY(f.z) - 0.03, cy = (top + f.y + 0.06) / 2; hb.add(cyl(0.003, 0.003, top - f.y - 0.06, f.x + s * 0.45, cy, f.z, 4), steel); } // its two chains up to the purlin
      tb.add(cyl(0.0165, 0.0165, L - 0.06, f.x, f.y - 0.005, f.z, 8, 0, 0, Math.PI / 2), C(0xffffff));
      const cx = f.x + f.chain, top = f.y + 0.02, len = 0.78; cb.add(cyl(0.0022, 0.0022, len, cx, top - len / 2, f.z + 0.03, 4), C(0x9a9488)); // the pull chain
      cb.add(cyl(0.011, 0.008, 0.035, cx, top - len - 0.015, f.z + 0.03, 6), C(0x6a4a2a)); // its wooden pull
    }
    out.workFixtures = hb.mesh(M.iron, 'smithy:shop-lights'); site.add(out.workFixtures);
    out.tubeMat = new THREE.MeshBasicMaterial({ color: 0x4a4844, toneMapped: true }); out.tubes = tb.mesh(out.tubeMat, 'smithy:shop-light-tubes'); site.add(out.tubes);
    out.pullChains = cb.mesh(M.iron, 'smithy:pull-chains'); site.add(out.pullChains);
    out.workLights = (mob ? [{ x: (FIX[0].x + FIX[1].x) / 2, z: (FIX[0].z + FIX[1].z) / 2, y: 2.45, i: 9, d: 10 }] : FIX.map((f) => ({ x: f.x, z: f.z + 0.1, y: f.y - 0.15, i: 6.5, d: 8.5 })))
      .map((s) => { const l = new THREE.PointLight(0xffe6c4, 0, s.d, 1.3); l.position.set(s.x, s.y, s.z); l.userData.full = s.i; site.add(l); return l; });
    out.lightsOn = false; out.lightsT = 99; out.chainTug = 0;
    const OFF = new THREE.Color(0x4a4844), ON = new THREE.Color(1.75, 1.62, 1.38);
    // the flicker as they start: a few short catches, then steady (each tube has its own timing)
    const START = [[0.0, 0], [0.12, 1], [0.17, 0], [0.42, 0.7], [0.48, 0], [0.62, 1], [0.7, 0.35], [0.82, 1]];
    const lvl = (t) => { if (t >= 0.9) return 1; let v = 0; for (const [k, x] of START) if (t >= k) v = x; return v; };
    let lastLvl = 0;
    out.setWorkLights = (on = !out.lightsOn, instant = false) => { out.lightsOn = !!on; out.lightsT = instant ? 99 : 0; };
    out.toggleWorkLights = () => { out.setWorkLights(!out.lightsOn); out.chainTug = 1; sounds.chainClick?.(SM.clone().add(V(FIX[0].x + FIX[0].chain, 1.8, FIX[0].z))); };
    out.updateWorkLights = (dt) => {
      out.lightsT += dt; const k = out.lightsOn ? lvl(out.lightsT) : 0;
      if (out.lightsOn && k > 0 && lastLvl === 0 && out.lightsT < 1) sounds.tubeTick?.(SM.clone().add(V(FIX[0].x, FIX[0].y, FIX[0].z)));
      lastLvl = k; out.tubeMat.color.copy(OFF).lerp(ON, k);
      for (const l of out.workLights) l.intensity = l.userData.full * k;
      out.chainTug = Math.max(0, out.chainTug - dt * 5); out.pullChains.position.y = -0.04 * Math.sin(out.chainTug * Math.PI);
    };
    for (const f of FIX) out.aims.push({ id: 'lights', at: V(f.x + f.chain, f.y - 0.62, f.z + 0.03), r: 0.22, reach: 2.4, label: 'pull', touch: 'poke', run: () => out.toggleWorkLights() });
  }

  const local = (p, o = new THREE.Vector3()) => o.copy(p).sub(SM);
  const _l = new THREE.Vector3(); const NONE = { forge: 0, water: false }, FIRE = { forge: 0, water: false }, WET = { forge: 0, water: true };
  out.intensity = () => Math.min(1, 0.28 + out.boost);
  /** what the fire / the water do to steel at a world point */
  out.env = (i, p) => {
    local(p, _l);
    if (_l.x > b.x0 - 0.04 && _l.x < b.x1 + 0.04 && _l.z > b.z0 - 0.04 && _l.z < b.z1 + 0.04 && _l.y > b.y - 0.06 && _l.y < b.y + 0.3) {
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, d = Math.hypot((_l.x - cx) / 0.4, (_l.z - cz) / 0.35);
      FIRE.forge = out.intensity() * (1 - 0.35 * Math.min(1, d)) * (_l.y < b.y + 0.16 ? 1 : 0.6); return FIRE;
    }
    const q = SPOTS.quench; if (Math.hypot(_l.x - q.x, _l.z - q.z) < q.r - 0.01 && _l.y < q.water + 0.005 && _l.y > q.bottom - 0.05) return WET;
    return NONE;
  };
  /** the belt (1) and the stone (0.3): contact weight at a world point */
  out.grindAt = (p) => { local(p, _l); if (!out.grinderOn) return 0; const g = SPOTS.grinder; return Math.abs(_l.x - g.x) < 0.05 && _l.y > 1.02 && _l.y < 1.32 && _l.z > -3.67 && _l.z < -3.6 ? 1 : 0; };
  out.whetAt = (p) => { local(p, _l); const s = SPOTS.whetstone; return Math.abs(_l.x - s.x) < 0.12 && Math.abs(_l.z - s.z) < 0.045 && _l.y > 0.955 && _l.y < 1.02 ? 1 : 0; };
  out.inWater = (p) => { local(p, _l); const q = SPOTS.quench; return Math.hypot(_l.x - q.x, _l.z - q.z) < q.r && _l.y < q.water; };
  out.splash = (p) => { local(p, _l); const q = SPOTS.quench; out.waterU.uSplash.value.set(_l.x - q.x, -(_l.z - q.z), time.value); sounds.bubble(p); };

  // ---- actions
  out.crankIt = () => { out.boost = Math.min(0.72, out.boost + 0.3); out.crankSpin += Math.PI * 5; sounds.bellows(SM.clone().add(V(SPOTS.bellows.x, 1, SPOTS.bellows.z)), 1); fx.embers(V((b.x0 + b.x1) / 2, b.y + 0.08, (b.z0 + b.z1) / 2), 26, 0.22); fx.smoke(V(f.x, 1.5, f.z), 3); };
  out.toggleGrinder = (on = !out.grinderOn) => { out.grinderOn = on; sounds.switchClick(SM.clone().add(V(3.55, 0.8, -3.53))); };
  out.ringBell = () => { out.bellV += 3.2; sounds.bell(SM.clone().add(V(SPOTS.bell.x, 1.75, SPOTS.bell.z))); };

  const _a = new THREE.Vector3(); let smokeT = 0, emberT = 0;
  out.update = (dt, t) => {
    out.boost = Math.max(0, out.boost - dt * 0.07);
    const k = out.intensity(); out.heatU && (out.heatU.value = k); out.flameMat.uniforms.uHeat.value = k;
    out.flames.scale.y = 0.75 + 0.6 * k; out.flames.position.y = (1 - out.flames.scale.y) * (b.y + 0.04);
    out.forgeLight.intensity = (2.6 + 7 * k) * (0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 5.3 + 1));
    // the crank spins down; the belt runs while the motor does
    const sp = Math.min(out.crankSpin, dt * 14); out.crankSpin -= sp; out.crank.rotation.z -= sp;
    out.beltSpeed = THREE.MathUtils.damp(out.beltSpeed, out.grinderOn ? 1 : 0, out.grinderOn ? 2.2 : 0.9, dt); out.beltTex.offset.y -= out.beltSpeed * dt * 9;
    out.toggle.rotation.x = THREE.MathUtils.damp(out.toggle.rotation.x, out.grinderOn ? -0.5 : 0.5, 20, dt);
    // the bell swings (and rings again a little on the back swing), the bulb sways
    out.bellV += (-out.bellA * 30 - out.bellV * 1.6) * dt; out.bellA += out.bellV * dt; out.bell.rotation.z = out.bellA * 0.4;
    out.bulbV += (-out.bulbA * 2.2 - out.bulbV * 0.15) * dt + Math.sin(t * 0.37) * 0.002; out.bulbA += out.bulbV * dt; out.bulb.rotation.z = out.bulbA * 0.1; out.bulb.rotation.x = Math.sin(t * 0.21) * 0.01;
    out.waterU.uGlow.value = k; out.updateWorkLights(dt);
    // smoke up the hood, a few embers, now and then
    smokeT -= dt; if (smokeT < 0) { smokeT = 0.35 - 0.2 * k; fx.smoke(_a.set(f.x + rnd(0.15), b.y + 0.25, f.z + rnd(0.1)), 1); }
    emberT -= dt; if (emberT < 0) { emberT = 0.4 - 0.3 * k; fx.embers(_a.set((b.x0 + b.x1) / 2, b.y + 0.06, (b.z0 + b.z1) / 2), 1 + Math.round(k * 2), 0.25); }
  };
  return out;
}

function mergePlanes(parts) {
  const pos = [], uv = [], idx = []; let base = 0;
  for (const g of parts) { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); uv.push(u.getX(i), u.getY(i)); } for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base); base += p.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
