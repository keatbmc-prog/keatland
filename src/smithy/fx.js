// The Smithy's particles, two draw calls in all:
//   sparks(): one additive Points pool for sparks off the hammer (scale flakes), grinder streams, the forge's
//             embers, fireflies outside and the portal's rising cinders (kinds share one program, colour by kind)
//   vapour(): one soft Points pool for smoke out of the forge and steam off the quench
// Positions are in the parent's (the bay's) local space.
import * as THREE from 'three';

const SPARK_VS = `attribute float aLife; attribute float aKind; attribute float aSize; varying float vL; varying float vK;
  void main() { vL = aLife; vK = aKind; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * (0.4 + 0.6 * aLife) * (300.0 / max(0.2, -mv.z)) * (aLife > 0.0 ? 1.0 : 0.0); }`;
const SPARK_FS = `varying float vL; varying float vK;
  void main() { if (vL <= 0.0) discard; float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, r);
    vec3 hot = vec3(1.0, 0.85, 0.5), mid = vec3(1.0, 0.42, 0.08), cool = vec3(0.7, 0.08, 0.01);
    vec3 c = vL > 0.5 ? mix(mid, hot, (vL - 0.5) * 2.0) : mix(cool, mid, vL * 2.0);
    if (vK > 2.5) c = vec3(0.75, 1.0, 0.35) * (0.6 + 0.4 * sin(vL * 40.0)); // a firefly
    gl_FragColor = vec4(c * a * (0.6 + vL * 1.6), 1.0); }`;
const VAP_VS = `attribute float aLife; attribute float aKind; attribute float aSize; varying float vL; varying float vK;
  void main() { vL = aLife; vK = aKind; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * (1.6 - aLife) * (300.0 / max(0.2, -mv.z)) * (aLife > 0.0 ? 1.0 : 0.0); }`;
const VAP_FS = `varying float vL; varying float vK; uniform vec3 uTint;
  void main() { if (vL <= 0.0) discard; vec2 q = gl_PointCoord - 0.5; float r = length(q);
    float a = smoothstep(0.5, 0.0, r) * (0.55 + 0.45 * sin(atan(q.y, q.x) * 3.0 + vL * 7.0) * r);
    vec3 c = vK > 0.5 ? vec3(0.86, 0.88, 0.9) : vec3(0.22, 0.2, 0.19); c *= uTint;
    gl_FragColor = vec4(c, a * vL * (vK > 0.5 ? 0.42 : 0.34)); }`;

function pool(n, vs, fs, blending, uniforms = {}) {
  const pos = new Float32Array(n * 3), life = new Float32Array(n), kind = new Float32Array(n), size = new Float32Array(n), vel = new Float32Array(n * 3), decay = new Float32Array(n);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
  g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, blending, uniforms });
  const points = new THREE.Points(g, m); points.frustumCulled = false;
  let cursor = 0;
  const P = {
    points, n, pos, life, kind, size, vel, decay, alive: 0,
    emit(p, v, k, s, d) { // one particle: position, velocity, kind, size, decay per second
      for (let tries = 0; tries < n; tries++) { cursor = (cursor + 1) % n; if (life[cursor] <= 0 || tries === n - 1) break; }
      const i = cursor; pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; vel[i * 3] = v.x; vel[i * 3 + 1] = v.y; vel[i * 3 + 2] = v.z;
      life[i] = 1; kind[i] = k; size[i] = s; decay[i] = d; return i;
    },
  };
  return P;
}

export function makeFx(quality) {
  const mob = !!quality?.mobile;
  const S = pool(mob ? 320 : 900, SPARK_VS, SPARK_FS, THREE.AdditiveBlending);
  const Vp = pool(mob ? 90 : 220, VAP_VS, VAP_FS, THREE.NormalBlending, { uTint: { value: new THREE.Color(1, 1, 1) } });
  S.points.renderOrder = 6; Vp.points.renderOrder = 5;
  const _p = new THREE.Vector3(), _v = new THREE.Vector3();
  const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
  return {
    sparks: S, vapour: Vp, group: [S.points, Vp.points],
    /** hammer on hot steel: flakes of scale thrown out flat and low (count ~ heat) */
    scale(at, n, up = 1) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 1.2 + Math.random() * 3.5; S.emit(at, _v.set(Math.cos(a) * s, (0.6 + Math.random() * 2.4) * up, Math.sin(a) * s), 0, 0.012 + Math.random() * 0.016, 1.1 + Math.random() * 1.4); } },
    /** the belt: a stream along `dir` (local), fanning */
    grind(at, dir, n) { for (let i = 0; i < n; i++) { const s = 3 + Math.random() * 5; S.emit(at, _v.set(dir.x * s + rnd(0.9), dir.y * s + rnd(0.6), dir.z * s + rnd(0.9)), 1, 0.008 + Math.random() * 0.01, 1.6 + Math.random() * 1.6); } },
    /** cinders up out of the coals (or the portal): slow, drifting, long-lived */
    embers(at, n, spread = 0.25, k = 2) { for (let i = 0; i < n; i++) { _p.set(at.x + rnd(spread), at.y + rnd(0.05), at.z + rnd(spread)); S.emit(_p, _v.set(rnd(0.15), 0.4 + Math.random() * 0.9, rnd(0.15)), k, 0.012 + Math.random() * 0.012, 0.35 + Math.random() * 0.5); } },
    firefly(at) { S.emit(at, _v.set(rnd(0.2), rnd(0.08), rnd(0.2)), 3, 0.03, 0.12 + Math.random() * 0.1); },
    smoke(at, n = 1) { for (let i = 0; i < n; i++) { _p.set(at.x + rnd(0.12), at.y, at.z + rnd(0.12)); Vp.emit(_p, _v.set(rnd(0.06), 0.35 + Math.random() * 0.3, rnd(0.06)), 0, 0.22 + Math.random() * 0.2, 0.18 + Math.random() * 0.1); } },
    steam(at, n = 1, spread = 0.18) { for (let i = 0; i < n; i++) { _p.set(at.x + rnd(spread), at.y, at.z + rnd(spread)); Vp.emit(_p, _v.set(rnd(0.15), 0.6 + Math.random() * 0.6, rnd(0.15)), 1, 0.2 + Math.random() * 0.22, 0.55 + Math.random() * 0.4); } },
    /** floor (local y) for the sparks: they bounce once and die on the dirt */
    update(dt, floorY = 0.005) {
      for (const P of [S, Vp]) {
        const { pos, vel, life, kind, decay } = P; let alive = 0;
        for (let i = 0; i < P.n; i++) {
          if (life[i] <= 0) continue; alive++;
          const k = kind[i], o = i * 3;
          if (P === S) {
            if (k < 1.5) { vel[o + 1] -= 9.8 * dt; vel[o] *= 1 - dt * 0.6; vel[o + 2] *= 1 - dt * 0.6; } // sparks fall
            else if (k < 2.5) { vel[o] += rnd(0.6) * dt; vel[o + 2] += rnd(0.6) * dt; vel[o + 1] = Math.max(0.15, vel[o + 1] - dt * 0.2); } // embers drift up
            else { vel[o] += rnd(0.5) * dt; vel[o + 1] += rnd(0.3) * dt; vel[o + 2] += rnd(0.5) * dt; } // fireflies wander
          } else { vel[o] += rnd(0.25) * dt; vel[o + 2] += rnd(0.25) * dt; vel[o + 1] *= 1 - dt * 0.15; }
          pos[o] += vel[o] * dt; pos[o + 1] += vel[o + 1] * dt; pos[o + 2] += vel[o + 2] * dt;
          if (P === S && k < 1.5 && pos[o + 1] < floorY) { pos[o + 1] = floorY; vel[o + 1] *= -0.25; vel[o] *= 0.4; vel[o + 2] *= 0.4; life[i] -= 0.25; }
          life[i] -= decay[i] * dt;
        }
        P.alive = alive;
        const a = P.points.geometry.attributes; a.position.needsUpdate = true; a.aLife.needsUpdate = true; a.aKind.needsUpdate = true; a.aSize.needsUpdate = true;
      }
    },
  };
}
