// The Big Waters portal: a weathered walnut-and-brass arched RV threshold set over a shallow
// rippling stone basin in the Understory Hub, with a slow-dripping gooseneck spout and a single-draw
// GLSL aperture looking into the sunlit miniature RV canyon of Little Head in Big Waters.
import * as THREE from 'three';

const DRIP_PERIOD = 3.2;

function makeWalnutTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3b2416';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 4219;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 140; i++) {
    const x = rand() * 256;
    const w = 1 + rand() * 4.5;
    const tone = rand() > 0.5 ? 'rgba(24, 13, 7, 0.35)' : 'rgba(92, 58, 34, 0.24)';
    ctx.fillStyle = tone;
    ctx.fillRect(x, 0, w, 256);
  }
  for (let y = 0; y < 256; y += 6) {
    ctx.fillStyle = 'rgba(18, 10, 5, 0.08)';
    ctx.fillRect(0, y + Math.sin(y * 0.11) * 2, 256, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const PORTAL_VS = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const PORTAL_FS = `
varying vec2 vUv;
uniform float uTime;
uniform float uNear;
float h21(vec2 p) { p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.04 + 1.3; a *= 0.5; }
  return s;
}
void main() {
  // Arched doorway SDF in normalized aperture coords
  vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
  float archY = 0.68;
  float dArch = p.y > archY
    ? length(vec2(p.x, (p.y - archY) / (1.0 - archY))) - 1.0
    : abs(p.x) - 1.0;
  dArch = max(dArch, -p.y);
  float inside = smoothstep(0.02, -0.03, dArch);
  if (inside < 0.005) discard;
  float rim = smoothstep(-0.16, -0.01, dArch) * inside;
  float t = uTime;

  // Warm golden-hour RV interior backdrop
  vec3 deepWall = vec3(0.14, 0.09, 0.06);
  vec3 honeyAir = vec3(0.86, 0.56, 0.24);
  vec3 skylight = vec3(1.0, 0.89, 0.68);
  vec3 col = mix(deepWall, honeyAir * 0.42, smoothstep(0.15, 0.92, p.y));

  // Perspective canyon silhouettes (tiny mouse-scale cabinets & counters framing the middle)
  float sideWall = smoothstep(0.32, 0.88, abs(p.x) + p.y * 0.14);
  col = mix(col, vec3(0.09, 0.055, 0.035), sideWall * 0.72);

  // Sunlit dome skylight glow near top-center
  float dome = exp(-length(vec2(p.x * 1.15, (p.y - 0.84) * 2.2)) * 3.1);
  col += skylight * dome * 0.46;

  // Slanting volumetric golden light shafts
  float beamCoord = p.x * 2.6 + p.y * 1.35;
  float shafts = (0.5 + 0.5 * sin(beamCoord * 3.4 + sin(t * 0.35) * 0.4))
               * smoothstep(0.22, 0.86, p.y) * smoothstep(0.95, 0.05, abs(p.x));
  col += vec3(1.0, 0.72, 0.36) * shafts * (0.16 + 0.08 * uNear);

  // Lower Big Waters: stainless sink horizon & rippling teal-amber water
  float waterH = 0.34 + 0.012 * sin(p.x * 7.0 + t * 1.6);
  float inWater = smoothstep(waterH + 0.025, waterH - 0.015, p.y);
  vec2 wp = vec2(p.x, (p.y - 0.17) * 2.9);
  float rDist = length(wp);
  float dripPhase = fract(t / 3.2);
  float ring1 = exp(-abs(rDist - dripPhase * 1.45) * 16.0) * (1.0 - dripPhase);
  float ring2 = exp(-abs(rDist - fract(dripPhase + 0.5) * 1.45) * 18.0) * (1.0 - fract(dripPhase + 0.5)) * 0.6;
  float caust = fbm(vec2(p.x * 5.0, p.y * 9.0 - t * 0.55));
  vec3 waterCol = mix(vec3(0.06, 0.18, 0.22), vec3(0.22, 0.46, 0.48), caust);
  waterCol += vec3(0.95, 0.78, 0.48) * (ring1 * 0.85 + ring2 * 0.55);
  waterCol += vec3(0.95, 0.84, 0.62) * exp(-abs(p.x) * 3.8) * 0.22;
  col = mix(col, waterCol, inWater);
  // Chrome horizon glint
  float glint = exp(-abs(p.y - waterH) * 58.0) * smoothstep(0.9, 0.1, abs(p.x));
  col += vec3(0.95, 0.88, 0.74) * glint * 0.55;

  // Floating dust motes
  float motes = 0.0;
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    vec2 g = p * vec2(7.0, 9.0) + vec2(fk * 3.1 + sin(t * 0.4 + fk) * 0.4, -t * (0.18 + fk * 0.08));
    vec2 id = floor(g), f = fract(g) - 0.5;
    float rn = h21(id + fk * 19.0);
    float d = smoothstep(0.11, 0.0, length(f)) * step(0.84, rn);
    motes += d * (0.55 + 0.45 * sin(t * 3.0 + rn * 20.0));
  }
  col += vec3(1.0, 0.9, 0.65) * motes * (1.0 - inWater) * 0.75;

  // Warm brass-amber rim shimmer, subtly brighter as you step close
  col += vec3(1.0, 0.62, 0.24) * rim * (0.34 + 0.26 * uNear + 0.1 * sin(t * 2.4 + p.y * 8.0));
  col *= 0.78 + 0.16 * uNear;
  gl_FragColor = vec4(col, inside * 0.96);
}`;

const BASIN_VS = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const BASIN_FS = `
varying vec2 vUv;
uniform float uTime;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  if (r > 1.0) discard;
  float dripPhase = fract(uTime / 3.2);
  float ringA = exp(-abs(r - dripPhase * 1.05) * 18.0) * (1.0 - dripPhase);
  float ringB = exp(-abs(r - fract(dripPhase + 0.5) * 1.05) * 20.0) * (1.0 - fract(dripPhase + 0.5)) * 0.55;
  float edge = smoothstep(1.0, 0.72, r);
  vec3 baseCol = mix(vec3(0.05, 0.13, 0.16), vec3(0.16, 0.30, 0.30), 1.0 - r * 0.7);
  vec3 glow = vec3(0.95, 0.72, 0.38) * (ringA * 0.55 + ringB * 0.34 + exp(-r * 2.8) * 0.14);
  gl_FragColor = vec4(baseCol + glow, edge * 0.88);
}`;

export function buildBigWatersPortal({ parent, base, facing, ground, time }) {
  const root = new THREE.Group();
  root.name = 'big-waters-portal';
  root.userData.collisionManaged = true;
  const y0 = ground ? (ground(base.x, base.z) ?? base.y) : base.y;
  root.position.set(base.x, y0, base.z);
  root.rotation.y = facing;
  parent.add(root);

  const walnutTex = makeWalnutTexture();
  const walnutMat = new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.78, metalness: 0.08 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xb98c46, roughness: 0.34, metalness: 0.86 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcfd6dc, roughness: 0.2, metalness: 0.92 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x262425, roughness: 0.92, metalness: 0.05 });

  // 1. Low basalt threshold plinth (sunk 0.08m into floor so it never floats)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.22, 0.74), stoneMat);
  plinth.position.set(0, 0.03, 0);
  plinth.castShadow = plinth.receiveShadow = true;
  root.add(plinth);

  // 2. Shallow dark-stone basin ring + animated ripple water right in front of threshold
  const basinRim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.065, 8, 28), stoneMat);
  basinRim.rotation.x = Math.PI / 2;
  basinRim.scale.set(1.18, 0.86, 1.0);
  basinRim.position.set(0, 0.055, 0.62);
  root.add(basinRim);

  const basinMat = new THREE.ShaderMaterial({
    vertexShader: BASIN_VS, fragmentShader: BASIN_FS,
    transparent: true, depthWrite: false,
    uniforms: { uTime: time },
  });
  const basinWater = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 1.14), basinMat);
  basinWater.rotation.x = -Math.PI / 2;
  basinWater.position.set(0, 0.068, 0.62);
  basinWater.renderOrder = 3;
  root.add(basinWater);

  // 3. Weathered walnut arched doorway frame (left jamb, right jamb, arch crown, brass sill)
  const halfW = 0.64, jambH = 1.44, archR = halfW;
  const jambGeo = new THREE.BoxGeometry(0.18, jambH, 0.30);
  const leftJamb = new THREE.Mesh(jambGeo, walnutMat);
  leftJamb.position.set(-halfW - 0.06, 0.14 + jambH * 0.5, 0);
  const rightJamb = new THREE.Mesh(jambGeo, walnutMat);
  rightJamb.position.set(halfW + 0.06, 0.14 + jambH * 0.5, 0);
  root.add(leftJamb, rightJamb);

  const archGeo = new THREE.TorusGeometry(archR + 0.06, 0.115, 10, 24, Math.PI);
  const arch = new THREE.Mesh(archGeo, walnutMat);
  arch.position.set(0, 0.14 + jambH, 0);
  arch.scale.set(1, 0.94, 1.25);
  root.add(arch);

  const sill = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.055, 0.34), brassMat);
  sill.position.set(0, 0.145, 0.01);
  root.add(sill);

  // 4. Tarnished brass inner porthole bezel + instanced rivets
  const bezelArch = new THREE.Mesh(new THREE.TorusGeometry(archR - 0.02, 0.032, 8, 24, Math.PI), brassMat);
  bezelArch.position.set(0, 0.14 + jambH, 0.11);
  bezelArch.scale.set(1, 0.94, 1);
  root.add(bezelArch);

  const rivetGeo = new THREE.SphereGeometry(0.022, 6, 5);
  const rivets = new THREE.InstancedMesh(rivetGeo, brassMat, 11);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 11; i++) {
    const a = (i / 10) * Math.PI;
    const rx = Math.cos(a) * (archR + 0.06);
    const ry = 0.14 + jambH + Math.sin(a) * (archR + 0.06) * 0.94;
    m4.makeTranslation(rx, ry, 0.145);
    rivets.setMatrixAt(i, m4);
  }
  rivets.instanceMatrix.needsUpdate = true;
  root.add(rivets);

  // 5. Miniature chrome gooseneck spout above the arch crest + falling droplet
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.14 + jambH + archR * 0.98, 0.04),
    new THREE.Vector3(0, 0.14 + jambH + archR * 1.18, 0.18),
    new THREE.Vector3(0, 0.14 + jambH + archR * 1.12, 0.44),
    new THREE.Vector3(0, 0.14 + jambH + archR * 0.96, 0.56),
  ]);
  const spout = new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 14, 0.026, 7, false), chromeMat);
  root.add(spout);

  const dropMat = new THREE.MeshStandardMaterial({
    color: 0xdcf4f8, emissive: 0x6ba8b8, emissiveIntensity: 0.45, roughness: 0.1, metalness: 0.1,
  });
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 6), dropMat);
  const dropTopY = 0.14 + jambH + archR * 0.94;
  drop.position.set(0, dropTopY, 0.56);
  root.add(drop);

  // 6. Portal aperture surface (single plane, custom GLSL window into Big Waters)
  const portalMat = new THREE.ShaderMaterial({
    vertexShader: PORTAL_VS, fragmentShader: PORTAL_FS,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: time, uNear: { value: 0 } },
  });
  const apW = halfW * 2 - 0.04, apH = jambH + archR * 0.92;
  const aperture = new THREE.Mesh(new THREE.PlaneGeometry(apW, apH), portalMat);
  aperture.position.set(0, 0.15 + apH * 0.5, 0.02);
  aperture.renderOrder = 4;
  root.add(aperture);

  // 7. Warm amber point light illuminating the threshold and nearby cave rock
  const light = new THREE.PointLight(0xffaa52, 2.8, 8.5, 2.0);
  light.position.set(0, 1.35, 0.75);
  root.add(light);

  const center = new THREE.Vector3(base.x, y0, base.z);
  const front = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing));
  const right = new THREE.Vector3(front.z, 0, -front.x);
  const stand = center.clone().addScaledVector(front, 3.25);
  stand.y = ground ? (ground(stand.x, stand.z) ?? y0) : y0;
  const standYaw = facing + Math.PI;

  const tmp = new THREE.Vector3();
  const local = (p) => {
    tmp.subVectors(p, center);
    return { side: tmp.dot(right), along: tmp.dot(front) };
  };

  function update(dt, t, playerPos) {
    // Synchronize falling droplet with the 3.2s ripple period
    const phase = (t % DRIP_PERIOD) / DRIP_PERIOD;
    if (phase < 0.76) {
      const swell = phase / 0.76;
      drop.position.y = dropTopY - swell * 0.03;
      drop.scale.set(0.65 + swell * 0.45, 0.8 + swell * 0.65, 0.65 + swell * 0.45);
      drop.visible = true;
    } else {
      const fall = (phase - 0.76) / 0.24;
      drop.position.y = THREE.MathUtils.lerp(dropTopY - 0.03, 0.07, fall * fall);
      drop.scale.set(0.7, 1.45, 0.7);
      drop.visible = fall < 0.96;
    }
    if (playerPos) {
      const d = playerPos.distanceTo(center);
      const target = THREE.MathUtils.clamp(1 - (d - 1.5) / 5.0, 0, 1);
      portalMat.uniforms.uNear.value += (target - portalMat.uniforms.uNear.value) * Math.min(1, dt * 4);
      light.intensity = 2.6 + portalMat.uniforms.uNear.value * 1.1 + Math.sin(t * 2.1) * 0.15;
    }
  }

  return { root, center, front, stand, standYaw, local, update };
}
