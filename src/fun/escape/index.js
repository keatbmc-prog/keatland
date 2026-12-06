// Boundary escapes (Go4, lane 04). Rules: ./logic.js. This file: the places, the look of the outside (a scrap
// of unloaded grid floor, magenta placeholder boxes, an empty bounding box; the cave's single-sided shell does the
// rest: from outside you see straight through it), and the camera/post/sound of the two rides. Unexplained.
// Contract (interfaces.md section 5): addGap, state ('in'|'glitch'), retrieve(reason), safeSpots, triggersOK.
import * as THREE from 'three';
import { makeEscapeLogic, SHAFT_LEDGE } from './logic.js';

const SLAB_VS = `attribute float aMiss; varying vec3 vW; varying float vMiss;
  void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vMiss = aMiss; gl_Position = projectionMatrix * viewMatrix * w; }`;
const SLAB_FS = `varying vec3 vW; varying float vMiss; uniform float uTime;
  void main() {
    vec2 g = vW.xz, f = fract(g), q = fract(g * 4.0);
    float major = max(step(f.x, 0.025), step(f.y, 0.025)), minor = max(step(q.x, 0.05), step(q.y, 0.05));
    vec3 c = vec3(0.11, 0.115, 0.125) * (0.86 + 0.14 * mod(floor(g.x) + floor(g.y), 2.0));
    c = mix(c, c * 0.72, minor * 0.5); c = mix(c, vec3(0.025), major);
    if (vMiss > 0.5) { float k = mod(floor(g.x * 4.0) + floor(g.y * 4.0), 2.0); c = mix(vec3(0.01), vec3(0.42, 0.0, 0.38), k); }
    c *= 1.0 - 0.8 * step(0.985, fract(sin(dot(floor(g), vec2(12.9898, 78.233)) + floor(uTime * 9.0)) * 43758.5453)); // a tile drops out for a frame
    gl_FragColor = vec4(c, 1.0);
  }`;
const MAX_CELLS = 4 * 9 * 9;

export function initEscape(ctx) {
  const { scene, camera, renderer, player, collision, transitions, post, audio } = ctx;
  player.fun ??= {}; player.fun.glitch = false;
  const L = makeEscapeLogic({ collision, player, transitions });
  // the places (scanned from plan.js: air too tight to walk, next to a walkable mouth)
  L.addGap({ id: 'slot', center: { x: 12.55, z: 2.3 }, normal: { x: 0, z: -1 }, crack: { x: 12.65, z: 0.6 } });   // behind the hall's east column
  L.addGap({ id: 'crack', center: { x: -19.2, z: 16.85 }, normal: { x: 0, z: 1 }, crack: { x: -19.2, z: 17.5 } }); // behind the cube pocket's column
  L.addGap({ id: 'shaft', kind: 'climb', center: { x: 0.5, z: 27.4 }, radius: 1.5, outside: { y: 17.5, rise: 1.4 }, edge: [0, -1, 1.5] }); // the daylight shaft
  for (const [x, z, yaw] of [[0.5, 27.4, 0], [0, 25.2, 0], [0, 3, 0]]) L.addSafeSpot(x, z, yaw); // under the shaft, spawn, the hall (nearest wins)
  L.S.onLand = () => { try { if (audio?.ctx) audio.touch('slap', 1.3); } catch { /* optional */ } };

  // a fallen chunk of the shaft rim: one lumpy boulder ~1.4 m high (the standable top). not a marker.
  {
    const g = new THREE.IcosahedronGeometry(1, 1);
    g.scale(0.62, 0.78, 0.58); g.translate(SHAFT_LEDGE.x, SHAFT_LEDGE.top * 0.52, SHAFT_LEDGE.z);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const n = Math.sin(x * 7.1 + 3) * Math.sin(z * 5.3 + 5.1) * 0.07;
      pos.setXYZ(i, x + n * 0.45, y + Math.abs(n) * 0.25, z + n * 0.35);
      const k = 0.16 + 0.05 * Math.sin(x * 3.1 + z * 2.4); col[i * 3] = k * 1.05; col[i * 3 + 1] = k * 0.85; col[i * 3 + 2] = k * 0.7;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true })); mesh.name = 'fun-escape-shaft-ledge';
    scene.add(mesh);
    try { renderer?.compile?.(mesh, camera, scene); } catch { /* compile is an optimisation */ }
  }


  // the outside: <= 3 draw calls, built now and compiled (no first-sight hitch), hidden until needed
  const root = new THREE.Group(); root.name = 'fun-escape-void'; scene.add(root);
  const slabMat = new THREE.ShaderMaterial({ vertexShader: SLAB_VS, fragmentShader: SLAB_FS, uniforms: { uTime: { value: 0 } }, side: THREE.DoubleSide });
  const sg = new THREE.BufferGeometry(), pos = new Float32Array(MAX_CELLS * 12), miss = new Float32Array(MAX_CELLS * 4), idx = new Uint16Array(MAX_CELLS * 6);
  for (let k = 0; k < MAX_CELLS; k++) idx.set([k * 4, k * 4 + 2, k * 4 + 1, k * 4, k * 4 + 3, k * 4 + 2], k * 6);
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('aMiss', new THREE.BufferAttribute(miss, 1)); sg.setIndex(new THREE.BufferAttribute(idx, 1));
  const slab = new THREE.Mesh(sg, slabMat); slab.frustumCulled = false; root.add(slab);
  const chk = new THREE.DataTexture(new Uint8Array([150, 0, 135, 255, 4, 4, 4, 255, 4, 4, 4, 255, 150, 0, 135, 255]), 2, 2);
  chk.magFilter = chk.minFilter = THREE.NearestFilter; chk.wrapS = chk.wrapT = THREE.RepeatWrapping; chk.repeat.set(4, 4); chk.needsUpdate = true;
  const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ map: chk }), 6); boxes.frustumCulled = false; root.add(boxes);
  const wire = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x1f9946 })); wire.frustumCulled = false; root.add(wire);
  try { renderer?.compile?.(root, camera, scene); } catch { /* compile is an optimisation */ }
  root.visible = false;
  let shownFor = -1;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), held = new THREE.Vector3();
  function showVoid() { // once per escape (not per frame)
    const S = L.S, o = S.origin, y = S.slabY, n = Math.min(S.cells.length, MAX_CELLS);
    for (let k = 0; k < n; k++) { const c = S.cells[k], x0 = o.x + c.i, z0 = o.z + c.j; pos.set([x0, y, z0, x0 + 1, y, z0, x0 + 1, y, z0 + 1, x0, y, z0 + 1], k * 12); miss.fill(c.miss, k * 4, k * 4 + 4); }
    sg.attributes.position.needsUpdate = true; sg.attributes.aMiss.needsUpdate = true; sg.setDrawRange(0, n * 6);
    let r = S.count * 7.13; const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    for (let i = 0; i < 6; i++) { // placeholder boxes nobody finished placing: sunk, floating, one far too big
      const a = rnd() * Math.PI * 2, d = 2.5 + rnd() * 6, sz = i === 0 ? 3.2 : 0.4 + rnd() * 1.1;
      pv.set(o.x + Math.cos(a) * d, y + (i % 3 === 0 ? sz * 0.2 : 0.6 + rnd() * 3), o.z + Math.sin(a) * d);
      e.set(rnd() * 0.6, rnd() * 3, rnd() * 0.6); q.setFromEuler(e); sv.setScalar(sz); boxes.setMatrixAt(i, m4.compose(pv, q, sv));
    }
    boxes.instanceMatrix.needsUpdate = true;
    wire.position.set(o.x + 3, y + 1.2, o.z - 2.5); wire.scale.set(1.6, 2.4, 1.6); // a bounding box with nothing in it
    root.visible = true; shownFor = S.count;
  }
  let t = 0, prevState = 'idle', baseFov = camera.fov;
  const busy = () => transitions.busy && !L.ours;
  return {
    logic: L, addGap: L.addGap, safeSpots: L.safeSpots, retrieve: L.retrieve, force: L.force,
    get state() { return L.state; },
    triggersOK: () => L.S.state === 'idle',
    onRealm(r) { if (r !== 'hub') L.abort(); },
    onTeleport: L.onTeleport,
    post(dt) {
      t += dt;
      const S = L.S, fx = L.fx, st = S.state;
      if (st !== 'idle' && busy()) L.abort(); // somebody else's transition: let go
      L.update(dt, ctx.inCavern() && ctx.entered() && player.enabled && !transitions.busy && !globalThis.window?.__keatland?.freeCam);
      if (fx.strain > 0) player.shake = Math.max(player.shake, 0.18 * fx.strain);
      if (S.state !== prevState) {
        if (S.state === 'pop') try { if (audio?.ctx) audio.gulp(); } catch { /* optional */ }
        if (S.state === 'retrieve') try { if (audio?.ctx) audio.whoosh(1.6, false); } catch { /* optional */ }
        if (S.state === 'idle') { root.visible = false; camera.fov = baseFov; camera.updateProjectionMatrix(); const u = post?.uniforms; if (u && !transitions.busy) u.uChroma.value = u.uWarp.value = u.uFade.value = 0; }
        prevState = S.state;
      }
      if (S.state === 'out' && shownFor !== S.count) showVoid();
      if (S.state === 'retrieve' && fx.fade >= 1) root.visible = false;
      if (S.state === 'idle') return;
      slabMat.uniforms.uTime.value = t;
      if (L.ours) { camera.position.set(L.V.x, L.V.y, L.V.z); camera.rotation.order = 'YXZ'; camera.rotation.set(L.V.pitch, L.V.yaw, 0); if (player.shake > 0) { camera.position.y += (Math.random() - 0.5) * player.shake * 0.12; player.shake = Math.max(0, player.shake - dt * 1.5); } }
      if (fx.stutter > 0) { if (Math.floor(t / 0.07) % 2) camera.position.copy(held); else held.copy(camera.position); }
      if (fx.roll) camera.rotation.z += fx.roll;
      const fov = baseFov * fx.fov; if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
      const u = post?.uniforms; if (u) { u.uChroma.value = fx.chroma * 0.006; u.uWarp.value = fx.warp; u.uFade.value = fx.fade; }
    },
  };
}
