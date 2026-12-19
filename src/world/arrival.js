import { playerStorage } from '../core/playerStorage.js';
// The arrival: you start standing in the foggy cemetery and walk where you like. After fifty or so
// steps (a calm walk: there is no running here) your foot finds an open grave that was not there a moment ago.
// You stumble, fall, tumble onto your back at the bottom and lie there looking up at a rectangle of
// pale sky between dirt walls. Then it goes dark, there is a soft bump, and you are lying on the floor
// of a warm cave under a shaft of daylight, and you get up. (The cave has been growing in slices since
// your first step, so nothing waits on a load.)
// Later visits (localStorage) trip sooner. prefers-reduced-motion: no roll, no shake, gentler moves.
import * as THREE from 'three';
import { L, hubFloor } from './layout.js';

const ease = (t) => t * t * (3 - 2 * t);
const c01 = (t) => Math.min(1, Math.max(0, t));
const lerp = THREE.MathUtils.lerp;
const KEY = 'keatland.fallen';
const STRIDE = 0.72; // m per walking step

export function createArrival({ camera, player, transitions, post, cemetery, cavern, setRealm, engine, sounds, onLanded, onFirstMove }) {
  let visits = 0; try { visits = +(playerStorage.getItem(KEY) || 0); } catch { /* private mode */ }
  const later = visits > 0;
  const WALK_X = 4; // the walk before the grave opens is 4x what it was (about 32-40 m the first time, 14-20 m later; nobody runs up there)
  const threshold = WALK_X * (later ? 5 + Math.floor(Math.random() * 3) : 11 + Math.floor(Math.random() * 4));
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const S = { steps: 0, threshold, later, reduced, state: 'waiting', moved: false, tripAt: null, last: null };
  const lastStep = { n: 0 };

  function trip(dirYaw = player.yaw) {
    if (S.state !== 'waiting' && S.state !== 'walking') return false;
    const P0 = player.position.clone(), fwd = new THREE.Vector3(-Math.sin(dirYaw), 0, -Math.cos(dirYaw));
    const G = P0.clone().addScaledVector(fwd, 1.05);
    const grave = cemetery.openGrave(G.x, G.z, dirYaw);
    S.state = 'falling'; S.tripAt = P0.toArray(); onFirstMove?.();
    sounds?.scuff();
    const eye0 = P0.clone().setY(P0.y + player.eye);
    const yaw0 = player.yaw, pitch0 = player.pitch;
    const bottom = grave.center.clone().addScaledVector(fwd, 0.12).setY(grave.center.y - grave.depth + 0.32);
    const stumbleEnd = P0.clone().addScaledVector(fwd, 0.55).setY(P0.y + 1.35);
    const R = reduced ? 0 : 1;
    let thud1 = false, thud2 = false, swapped = false, whoosh = false;
    // underground: where you come to and where you stand up
    const lie = new THREE.Vector3(0.45, 0, 27.0); lie.y = (hubFloor(lie.x, lie.z) ?? L.spawn.y) + 0.32;
    const stand = L.spawn.clone(); stand.y = (hubFloor(stand.x, stand.z) ?? L.spawn.y) + player.eye;
    const T = reduced ? { st: 0.7, fall: 1.7, look: 4.3, dark: 5.3, swap: 5.3, bump: 5.8, fin: 6.4, upA: 7.4, end: 9.6 }
      : { st: 0.55, fall: 1.5, look: 4.3, dark: 5.3, swap: 5.3, bump: 5.9, fin: 6.3, upA: 7.4, end: 9.6 };
    const cam = camera;
    transitions.ride({
      name: 'arrival', dur: T.end,
      step: (t) => {
        const PU = post.uniforms;
        cam.rotation.order = 'YXZ';
        let pos = new THREE.Vector3(), pitch = 0, yaw = yaw0, roll = 0;
        if (t < T.st) { // the foot catches: a lurch forward and down
          const k = ease(t / T.st);
          pos.lerpVectors(eye0, stumbleEnd, k); pos.y += Math.sin(k * Math.PI) * 0.06;
          pitch = lerp(pitch0, -0.75, k); roll = R * 0.22 * Math.sin(k * Math.PI * 0.8); yaw = lerp(yaw0, dirYaw, k);
        } else if (t < T.fall) { // over and down, turning onto your back
          if (!whoosh) { whoosh = true; engine?.whoosh?.(1.3, true); }
          const u = (t - T.st) / (T.fall - T.st), k = u * u * (3 - 2 * u), g = u * u;
          pos.lerpVectors(stumbleEnd, bottom, k); pos.y = lerp(stumbleEnd.y, bottom.y, g * 0.6 + k * 0.4);
          pitch = lerp(-0.75, 1.5, ease(u)); yaw = dirYaw + R * Math.sin(u * Math.PI) * 0.35;
          roll = R * (Math.sin(u * Math.PI) * 0.9);
        } else if (t < T.swap) { // the bottom: lying still, looking up at the sky between the walls
          if (!thud1) { thud1 = true; sounds?.thud(1); }
          const u = t - T.fall;
          pos.copy(bottom); const settle = R * Math.exp(-u * 7) * Math.sin(u * 30) * 0.05; pos.y += settle;
          pitch = 1.5 - 0.03 * Math.sin(u * 0.9); yaw = dirYaw + 0.02 * Math.sin(u * 0.5); roll = 0;
          PU.uFade.value = c01((t - T.look) / (T.dark - T.look));
        } else { // the cave
          if (!swapped) { swapped = true;
            cavern.finish(); setRealm('hub'); cemetery.dispose();
            try { playerStorage.setItem(KEY, String(visits + 1)); } catch { /* ignore */ }
            S.state = 'underground';
          }
          if (t > T.bump && !thud2) { thud2 = true; sounds?.thud(0.55); }
          const bump = t > T.bump ? R * Math.exp(-(t - T.bump) * 6) * Math.sin((t - T.bump) * 26) * 0.04 : 0;
          PU.uFade.value = 1 - c01((t - T.fin) / (T.upA - T.fin));
          if (t < T.upA) { pos.copy(lie); pos.y += bump; pitch = 1.45; yaw = 0; roll = 0; }
          else { // getting up: sit, then stand, looking down the passage toward the light of the hall
            const u = (t - T.upA) / (T.end - T.upA), k1 = ease(c01(u / 0.45)), k2 = ease(c01((u - 0.35) / 0.65));
            pos.copy(lie); pos.y = lerp(lie.y, lie.y + 0.6, k1); pos.lerp(stand, k2);
            pitch = lerp(1.45, 0.25, k1); pitch = lerp(pitch, 0.04, k2); yaw = 0; roll = R * 0.05 * Math.sin(u * Math.PI);
          }
        }
        cam.position.copy(pos); cam.rotation.set(pitch, yaw, roll);
      },
      end: () => {
        post.uniforms.uFade.value = 0;
        player.teleport(L.spawn.clone(), L.spawnYaw, 0.04);
        S.state = 'done';
        onLanded?.();
      },
    });
    return true;
  }

  return {
    S, trip,
    snapshot: () => ({ steps: S.steps, threshold: S.threshold }),
    restore(saved) {
      if (!Number.isFinite(saved?.steps) || !Number.isInteger(saved.threshold) ||
          saved.threshold < 20 || saved.threshold > 56 || saved.steps < 0) return;
      S.threshold = saved.threshold;
      S.steps = Math.min(saved.steps, S.threshold);
      lastStep.n = Math.floor(S.steps);
    },
    get state() { return S.state; },
    /** per frame while in the cemetery */
    update(dt) {
      if (S.state !== 'waiting' && S.state !== 'walking') return;
      if (transitions.busy || !player.enabled) { S.last = null; return; }
      const p = player.position;
      if (!S.last) { S.last = p.clone(); return; }
      const d = Math.hypot(p.x - S.last.x, p.z - S.last.z); S.last.copy(p);
      if (d < 1e-4 || d > 2) return; // still, or a teleport
      if (!S.moved) { S.moved = true; S.state = 'walking'; onFirstMove?.(); }
      const sp = d / Math.max(1e-4, dt), run = sp > 5.2;
      S.steps += (d / (run ? STRIDE * 1.1 : STRIDE)) * (run ? 1.25 : 1); // running: longer strides, each counts more (about +14% per metre)
      // the very next step after the threshold, where there is room for a grave
      const n = Math.floor(S.steps);
      if (n > lastStep.n) {
        lastStep.n = n;
        if (n > S.threshold) {
          // straight ahead if there is room, otherwise you stumble a little to one side (a stone in the way)
          const v0 = Math.atan2(-player.vel.x, -player.vel.z);
          for (const off of [0, 0.3, -0.3, 0.6, -0.6]) {
            const vy = v0 + off, gx = p.x - Math.sin(vy) * 1.05, gz = p.z - Math.cos(vy) * 1.05;
            if (cemetery.clearAt(gx, gz, vy)) { trip(vy); break; }
          }
        }
      }
    },
  };
}
