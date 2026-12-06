// Intentional boundary escapes, the part you see: the scrap of unloaded floor outside the world, a few
// placeholder boxes, and the camera/post/sound for popping out and being fetched back. The rules live in
// escapeLogic.js. Nothing here is built until the first time somebody gets out.
import * as THREE from 'three';
import { makeEscapeLogic } from './escapeLogic.js';

const SLAB_VS = `
  attribute float aMiss; varying vec3 vW; varying float vMiss;
  void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vMiss = aMiss; gl_Position = projectionMatrix * viewMatrix * w; }`;
const SLAB_FS = `
  varying vec3 vW; varying float vMiss; uniform float uTime;
  void main() {
    vec2 g = vW.xz, f = fract(g), q = fract(g * 4.0);
    float major = max(step(f.x, 0.025), step(f.y, 0.025)), minor = max(step(q.x, 0.05), step(q.y, 0.05));
    vec3 c = vec3(0.11, 0.115, 0.125) * (0.86 + 0.14 * mod(floor(g.x) + floor(g.y), 2.0));
    c = mix(c, c * 0.72, minor * 0.5); c = mix(c, vec3(0.025), major);
    if (vMiss > 0.5) { float k = mod(floor(g.x * 4.0) + floor(g.y * 4.0), 2.0); c = mix(vec3(0.01), vec3(0.42, 0.0, 0.38), k); }
    float flick = step(0.985, fract(sin(dot(floor(g), vec2(12.9898, 78.233)) + floor(uTime * 9.0)) * 43758.5453));
    c *= 1.0 - 0.8 * flick;                                   // a tile drops out for a frame now and then
    gl_FragColor = vec4(c, 1.0);
  }`;

export function createEscapes({ scene, camera, player, collision, post, audio }) {
  const logic = makeEscapeLogic({ collision, player });
  const S = logic.S;
  let vis = null, shownFor = -1, baseFov = camera.fov, held = new THREE.Vector3(), lastPhase = null, lastState = 'idle';

  function build() {
    const root = new THREE.Group(); root.name = 'escape-void'; root.visible = false; scene.add(root);
    const slabMat = new THREE.ShaderMaterial({ vertexShader: SLAB_VS, fragmentShader: SLAB_FS, uniforms: { uTime: { value: 0 } }, side: THREE.DoubleSide });
    const slab = new THREE.Mesh(new THREE.BufferGeometry(), slabMat); slab.frustumCulled = false; root.add(slab);
    const chk = new THREE.DataTexture(new Uint8Array([150, 0, 135, 255, 4, 4, 4, 255, 4, 4, 4, 255, 150, 0, 135, 255]), 2, 2);
    chk.magFilter = chk.minFilter = THREE.NearestFilter; chk.wrapS = chk.wrapT = THREE.RepeatWrapping; chk.repeat.set(4, 4); chk.needsUpdate = true;
    const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ map: chk }), 6); boxes.frustumCulled = false; root.add(boxes);
    const wire = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x1f9946 })); root.add(wire);
    return { root, slab, slabMat, boxes, wire };
  }
  function showVoid() {
    vis ??= build();
    const { origin: o, slabY: y, cells } = S, n = cells.length;
    const pos = new Float32Array(n * 12), miss = new Float32Array(n * 4), idx = [];
    cells.forEach((c, k) => {
      const x0 = o.x + c.i, z0 = o.z + c.j;
      pos.set([x0, y, z0, x0 + 1, y, z0, x0 + 1, y, z0 + 1, x0, y, z0 + 1], k * 12);
      miss.fill(c.miss, k * 4, k * 4 + 4);
      idx.push(k * 4, k * 4 + 2, k * 4 + 1, k * 4, k * 4 + 3, k * 4 + 2);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aMiss', new THREE.BufferAttribute(miss, 1)); g.setIndex(idx);
    vis.slab.geometry.dispose(); vis.slab.geometry = g;
    // placeholder boxes nobody finished placing: some sunk into the floor, some floating, one far too big
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    let r = S.count * 7.13;
    const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    for (let i = 0; i < 6; i++) {
      const a = rnd() * Math.PI * 2, d = 2.5 + rnd() * 6, sz = i === 0 ? 3.2 : 0.4 + rnd() * 1.1;
      p.set(o.x + Math.cos(a) * d, y + (i % 3 === 0 ? sz * 0.2 : 0.6 + rnd() * 3), o.z + Math.sin(a) * d);
      e.set(rnd() * 0.6, rnd() * 3, rnd() * 0.6); q.setFromEuler(e); s.setScalar(sz);
      vis.boxes.setMatrixAt(i, m.compose(p, q, s));
    }
    vis.boxes.instanceMatrix.needsUpdate = true;
    vis.wire.position.set(o.x + 3, y + 1.2, o.z - 2.5); vis.wire.scale.set(1.6, 2.4, 1.6); // a bounding box with nothing in it
    vis.root.visible = true; shownFor = S.count;
  }
  const hideVoid = () => { if (vis) vis.root.visible = false; };
  const fxPost = (on) => {
    const u = post?.uniforms; if (!u) return;
    if (on) { u.uChroma.value = S.fx.chroma * 0.006; u.uWarp.value = S.fx.warp; u.uFade.value = S.fx.fade; }
    else { u.uChroma.value = 0; u.uWarp.value = 0; u.uFade.value = 0; }
  };
  const sound = (f) => { try { if (audio?.ctx) f(audio); } catch { /* sound is optional */ } };

  /** before player.update: true = escapes are driving the player this frame */
  function drive(dt, { realm, busy }) {
    if (!logic.out) return false;
    if (realm !== 'hub' || busy) { logic.abort(); hideVoid(); fxPost(false); camera.fov = baseFov; camera.updateProjectionMatrix(); return false; }
    return logic.drive(dt);
  }
  /** after player.update: detection, catches, the look of it */
  function after(dt, { realm, busy, enabled, t = 0 }) {
    if (realm !== 'hub' || busy) { if (logic.out) logic.abort(); return; }
    logic.watch(dt, { enabled });
    const st = S.state, ph = S.phase;
    if (st !== lastState || ph !== lastPhase) { // edges: sounds and showing/hiding the void
      if (st === 'pop' && lastState === 'idle') sound((a) => a.gulp());
      if (st === 'out' && shownFor !== S.count) showVoid();
      if (st === 'retrieve' && ph === 'yank' && lastPhase !== 'yank') sound((a) => a.whoosh(1.6, false));
      if (st === 'retrieve' && ph === 'fall') hideVoid();
      if (st === 'retrieve' && ph === 'settle') sound((a) => a.touch('slap', 1.3));
      if (st === 'idle' && lastState !== 'idle') { hideVoid(); fxPost(false); camera.fov = baseFov; camera.updateProjectionMatrix(); player.applyCamera(0); }
      lastState = st; lastPhase = ph;
    }
    if (S.fx.strain > 0) player.shake = Math.max(player.shake, 0.18 * S.fx.strain);
    if (st === 'idle') return;
    if (vis) vis.slabMat.uniforms.uTime.value = t;
    if (logic.driving) player.applyCamera(0);
    // the look: chromatic tearing, a stuttering frame, a roll, a stretched lens
    const fx = S.fx;
    if (fx.stutter > 0) { if (Math.floor(t / 0.07) % 2) camera.position.copy(held); else held.copy(camera.position); camera.position.x += (Math.random() - 0.5) * 0.04 * fx.stutter; }
    if (fx.roll) camera.rotation.z += fx.roll;
    const fov = baseFov * fx.fov; if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
    fxPost(true);
  }
  return { logic, drive, after, get out() { return logic.out; }, get state() { return { state: S.state, phase: S.phase, id: S.esc?.id ?? null, count: S.count, press: S.press, why: S.why ?? null, last: S.last }; }, notify: logic.notify, force: logic.force, fetch: logic.fetch };
}
