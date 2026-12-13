import * as THREE from 'three';

const colors = { metal: 0xffc579, ceramic: 0xe8bb8b, glass: 0xbde8f2, stone: 0xaa947c, wood: 0xb18057, paper: 0xb49a73, plastic: 0xdac893 };

export function contactEffects({ scene, world, camera, quality, audio, onDisturbance }) {
  const limit = quality.mobile ? 32 : 76;
  const positions = new Float32Array(limit * 3), colorsArray = new Float32Array(limit * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(colorsArray, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setDrawRange(0, 0);
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size: .055, vertexColors: true, transparent: true, opacity: .72, depthWrite: false }));
  points.name = 'Prop contact debris'; points.frustumCulled = false;
  scene.add(points);
  const particles = Array.from({ length: limit }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), c: new THREE.Color(), t: 0 }));
  let cursor = 0, realm = world.realm, lastVoice = -1, soundWindow = -1, sounds = 0;
  const at = new THREE.Vector3();
  world.on('impact', (b, info) => {
    if (!world.inRealm(b)) return;
    const { speed = 3, source, changed } = info;
    const surface = b.opts.surface ?? 'stone';
    const struck = info.surface ?? source?.opts.surface;
    at.copy(info.point ?? b.center);
    if (!info.point) at.y -= b.ext.y * 0.8;
    if (at.distanceToSquared(camera.position) > 36 ** 2) return;
    if (world.t - soundWindow > .12) { soundWindow = world.t; sounds = 0; }
    if (sounds < (quality.mobile ? 3 : 5) && world.t - (b.lastSound ?? -10) > 0.085) {
      sounds++;
      b.lastSound = world.t;
      if (b.opts.surface) audio?.propContact?.(surface, at, Math.min(1, speed / 7), b.mass, changed);
      else audio?.thud(Math.min(1, speed / 7) * Math.min(1, 4 / Math.max(1, camera.position.distanceTo(at))), b.mass);
    }
    // Metal stays clean unless a hard pair cuts a spark. Wood, stone and paper throw dust.
    const spark = surface === 'metal' && ['metal', 'stone'].includes(struck) && speed > 6.4;
    if (changed || spark || (surface !== 'metal' && surface !== 'plastic' && speed > 2.7)) {
      for (let i = 0, n = Math.min(12, Math.ceil(speed * (changed ? 1.5 : .65))); i < n; i++) {
        const p = particles[cursor++ % limit];
        p.p.copy(at);
        p.t = spark ? .13 + Math.random() * .25 : .25 + Math.random() * .35;
        p.v.set(Math.random() - .5, .28 + Math.random() * .65, Math.random() - .5).multiplyScalar(spark ? 5 : 1.8);
        p.c.setHex(colors[surface] ?? colors.stone);
        p.spark = spark;
      }
    }
    if (speed > 2.5) onDisturbance?.(at, Math.min(12, speed * Math.sqrt(b.mass)), world.realm);
  });
  world.on('pass', (b, { point, speed }) => onDisturbance?.(point, Math.min(6, speed * .46), b.realm));
  world.on('playerImpact', (b, { force, point }) => {
    audio?.propContact?.(b?.opts.surface ?? 'stone', point, Math.min(1, force), b?.mass ?? 1);
    if (force > .32 && world.t - lastVoice > .45) {
      lastVoice = world.t;
      audio?.grunt(Math.min(.65, force * .7), force > 1.1 ? 1.32 : 0.91);
    }
  });
  return {
    update(dt) {
      if (realm !== world.realm) { realm = world.realm; particles.forEach((p) => { p.t = 0; }); }
      let count = 0;
      for (const p of particles) {
        if (p.t <= 0) continue;
        p.t -= dt;
        p.v.y -= dt * (p.spark ? 7.5 : 1.9);
        p.p.addScaledVector(p.v, dt);
        p.p.toArray(positions, count * 3);
        const fade = Math.min(1, Math.max(0, p.t) * 8);
        colorsArray.set([p.c.r * fade, p.c.g * fade, p.c.b * fade], count * 3);
        count++;
      }
      points.visible = count > 0;
      geometry.setDrawRange(0, count);
      if (count) geometry.attributes.position.needsUpdate = geometry.attributes.color.needsUpdate = true;
    },
  };
}
