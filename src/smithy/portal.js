// The heat portal: one plane, one draw. An oval of molten air that opens from a hairline crack, with
// the forge's dusk inside it (a tin-roof glow over coals, wavering like air over a fire) and embers
// climbing off its rim. Used at the sword stone (opens when the lever is pulled) and in the split
// stone outside the smithy (always open, the way home). heatRide() carries the camera through it.
import * as THREE from 'three';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FS = `varying vec2 vUv; uniform float uTime; uniform float uOpen; uniform vec2 uSize; uniform float uSeed;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * vn(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
void main(){
  vec2 p = (vUv - vec2(0.5, 0.0)) * uSize;          // metres, origin at the foot
  float t = uTime;
  float H = uSize.y * 0.78, cy = H * 0.5 + 0.05;
  float o = smoothstep(0.0, 1.0, uOpen);
  float rx = mix(0.012, uSize.x * 0.3, smoothstep(0.15, 1.0, o)), ry = H * 0.5 * smoothstep(0.0, 0.35, o);
  // the air wavers: the edge and the inside are pushed around by rising noise
  vec2 w = vec2(fbm(p * 3.0 + vec2(0.0, -t * 1.3) + uSeed), fbm(p * 3.0 + vec2(5.2, -t * 1.1))) - 0.5;
  vec2 q = (p - vec2(0.0, cy)) + w * 0.12 * o;
  float e = length(vec2(q.x / max(rx, 1e-3), q.y / max(ry, 1e-3)));
  float body = smoothstep(1.0, 0.9, e);
  float rim = smoothstep(0.72, 0.98, e) * smoothstep(1.12, 0.98, e);
  // inside: the dusk over the smithy, coals glowing low, wavering
  vec2 iq = q / max(vec2(rx, ry), 1e-3);
  float sky = smoothstep(-0.9, 0.9, iq.y);
  vec3 col = mix(vec3(0.9, 0.28, 0.05), vec3(0.12, 0.08, 0.2), sky);
  col = mix(col, vec3(0.32, 0.12, 0.22), smoothstep(0.2, 0.6, iq.y) * 0.5);
  float roof = smoothstep(0.02, 0.0, abs(iq.y - 0.28 + iq.x * 0.18 + w.x * 0.05)) * step(abs(iq.x), 0.75);
  col = mix(col, vec3(0.05, 0.03, 0.03), roof * 0.8);
  float coals = smoothstep(-0.55, -0.95, iq.y) * (0.6 + 0.6 * fbm(iq * 6.0 + vec2(t * 0.3, 0.0)));
  col += vec3(1.0, 0.45, 0.08) * coals * 1.4;
  float shimmer = fbm(iq * 4.0 + vec2(0.0, -t * 2.0));
  col *= 0.75 + 0.5 * shimmer;
  col += vec3(1.0, 0.55, 0.18) * rim * (1.1 + 0.5 * sin(t * 6.0 + q.y * 9.0)) + vec3(1.0, 0.85, 0.55) * smoothstep(0.9, 1.0, e) * smoothstep(1.06, 1.0, e) * 0.9;
  // the hairline crack before it opens
  float crack = smoothstep(0.03, 0.0, abs(q.x + 0.04 * sin(q.y * 9.0 + 1.3))) * step(abs(q.y - 0.0), H * 0.55) * (1.0 - smoothstep(0.3, 0.7, o)) * step(0.01, uOpen);
  // embers climbing off the rim
  float emb = 0.0;
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    vec2 g = p * vec2(9.0, 5.0) + vec2(fk * 3.7 + uSeed, -t * (1.1 + fk * 0.35));
    vec2 id = floor(g), f = fract(g) - 0.5;
    float r = h21(id + fk * 11.0);
    vec2 jitter = vec2(h21(id * 1.7) - 0.5, h21(id * 2.3) - 0.5) * 0.6;
    float dd = smoothstep(0.12, 0.0, length(f - jitter)) * step(0.83, r);
    emb += dd * (0.6 + 0.4 * sin(t * 9.0 + r * 40.0));
  }
  float around = smoothstep(1.7, 0.95, e) * smoothstep(0.55, 1.0, e + (p.y - cy) / H * 0.4) * o;
  vec3 c = col * body * o * 0.62 + vec3(1.0, 0.55, 0.15) * emb * around * 1.3 + vec3(1.0, 0.7, 0.3) * crack * 1.8;
  float a = clamp(body * o * 0.96 + emb * around + crack, 0.0, 1.0);
  if (a < 0.003) discard;
  gl_FragColor = vec4(c, a);
}`;

export function makePortal({ time, width = 1.7, height = 2.6, seed = 0 }) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: time, uOpen: { value: 0 }, uSize: { value: new THREE.Vector2(width, height) }, uSeed: { value: seed } },
  });
  const g = new THREE.PlaneGeometry(width, height); g.translate(0, height / 2, 0);
  const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 4; mesh.name = 'heat-portal';
  return { mesh, mat, set open(k) { mat.uniforms.uOpen.value = k; mesh.visible = k > 0.001; }, get open() { return mat.uniforms.uOpen.value; } };
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** through the heat: walk into the shimmer, the world goes white-hot and wavers, out the other side */
export function heatRide(T, { name, from, to, toPos, toYaw, setRealm, realm, sounds, onSwap }) {
  if (T.active) return;
  const cam = T.camera; T.player.enabled = false; T.audio?.whoosh?.(3, false);
  const start = cam.position.clone(), startQ = cam.quaternion.clone();
  const A = 1.35, DUR = 3.0, up = V(0, 1, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), fov0 = T.baseFov;
  const look = (p, dir) => { m.lookAt(p, p.clone().add(dir), up); q.setFromRotationMatrix(m); return q; };
  let swapped = false;
  const fromC = from.pos.clone().setY(from.pos.y + 1.45), into = fromC.clone().addScaledVector(from.normal, -0.6);
  T.active = {
    name, dur: DUR,
    step: (t) => {
      const P = T.post.uniforms;
      if (t < A) {
        const u = t / A, k = u * u * (3 - 2 * u);
        const p = start.clone().lerp(into, k); p.y = THREE.MathUtils.lerp(start.y, fromC.y, k);
        cam.position.copy(p); cam.quaternion.copy(startQ).slerp(look(p, from.normal.clone().negate()), Math.min(1, k * 1.6));
        P.uWarp.value = 0.32 * k; P.uSwirl && (P.uSwirl.value = 0.25 * k * k); P.uChroma.value = 0.009 * k; P.uFlash.value = Math.max(0, (u - 0.45) / 0.55) * 0.75;
        cam.fov = fov0 + 16 * k; cam.updateProjectionMatrix();
        return;
      }
      if (!swapped) { swapped = true; setRealm(realm); onSwap?.(); T.audio?.whoosh?.(2, true); sounds?.open?.(to.pos); }
      const v = Math.min(1, (t - A) / (DUR - A)), k = v * v * (3 - 2 * v);
      const fwd = V(-Math.sin(toYaw), 0, -Math.cos(toYaw)), eye = toPos.clone().setY(toPos.y + 1.7);
      const p = eye.clone().addScaledVector(fwd, -0.9 * (1 - k)); cam.position.copy(p); cam.quaternion.copy(look(p, fwd.clone().setY(-0.04 * (1 - k))));
      P.uWarp.value = 0.32 * (1 - k); P.uSwirl && (P.uSwirl.value = 0.25 * (1 - k)); P.uChroma.value = 0.009 * (1 - k); P.uFlash.value = 0.75 * Math.max(0, 1 - v * 1.6);
      cam.fov = fov0 + 16 * (1 - k); cam.updateProjectionMatrix();
    },
    end: () => { const P = T.post.uniforms; P.uWarp.value = 0; P.uSwirl && (P.uSwirl.value = 0); P.uChroma.value = 0; P.uFlash.value = 0; cam.fov = fov0; cam.updateProjectionMatrix(); T.player.teleport(toPos.clone(), toYaw, 0); },
  };
  T.t = 0;
}
