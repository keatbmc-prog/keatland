// The story realm: Keatland Reception (Parts Two and Three of the Keatland story). Combines the
// sunlit lot, the reception building and the Backrooms annex behind it, Dale, Yesterkeat's PA, the
// world-space speech layer, the zone lighting (sun outside, sun through the windows in Reception,
// no sun and yellow fluorescent haze in the back) and the interactions. main.js toggles it as the
// realm 'story'; transitions.js carries the player in from the stolen car in the hub and back out.
import * as THREE from 'three';
import { receptionFieldGuide } from '../naturalist/batch3Habitats.js';
import { S, SL, FLOOR } from './layout.js';
import { V } from './kit.js';
import { storySky, storyEnvironment, SUN_DIR } from './sky.js';
import { buildExterior } from './exterior.js';
import { buildReception } from './reception.js';
import { buildBackrooms } from './backrooms.js';
import { Dale } from './dale.js';
import { Yesterkeat } from './yesterkeat.js';
import { SpeechLayer } from './speech.js';
import { StoryAudio } from '../audio/storyAudio.js';
import { buildReceptionStage } from './live/receptionStage.js';
import { buildBackroomsStage } from './live/backroomsStage.js';
import { SIGNS } from '../data/storyLines.js';

const lerp = THREE.MathUtils.lerp;

export function buildStory({ scene, renderer, post, mats, quality, collision, audio, voice, lights }) {
  const root = new THREE.Group(); root.name = 'story'; root.position.copy(S); scene.add(root);
  const sky = storySky(); sky.visible = false; scene.add(sky);
  const env = storyEnvironment(renderer);

  const exterior = buildExterior({ root, mats, quality, collision });
  const specimens = receptionFieldGuide(root, exterior.trees);
  const reception = buildReception({ root, collision, quality });
  const back = buildBackrooms({ root, collision, quality });
  const speech = new SpeechLayer(root);
  const dale = new Dale({ root, collision, speech });
  const sAudio = new StoryAudio(audio);
  const W = (v) => v.clone().add(S);
  const live = buildReceptionStage(reception.group, exterior.moss, sAudio, reception, {
    trees: () => exterior.treePoint(),
    wind(word, p) {
      const line = voice.lines.find(entry => entry.say === word);
      if (line && cameraRef) voice.speak(line, cameraRef, W(p), { caption: false });
    },
    grind() { exterior.grind(2.1); sAudio.grind(W(exterior.grinderAt), 2.1); },
    crash: p => sAudio.chairCrash(W(p)),
  });
  const yk = new Yesterkeat({ ticker: back.ticker, audio: sAudio, speakersWorld: back.speakerPos.map(W) });
  const backroomsUnlocked = () => (live.riskDirector.hasCompleted || part3.director.hasCompleted) &&
    !live.riskDirector.running && !live.director.running;
  const part3 = buildBackroomsStage({
    back, dale, moss: exterior.moss, keaten: live.keaten, sound: sAudio, captionSurface: live.captionSurface, collision,
    unlocked: backroomsUnlocked,
    wind(p) {
      const line = voice.lines.find(entry => entry.say === 'projects');
      if (line && cameraRef) voice.speak(line, cameraRef, W(p), { caption: false });
    },
  });

  // the light pool: a fixed number of point lights that hop to the fixtures nearest the camera
  // (fixed count = no shader recompiles while you walk around)
  const POOL = quality.mobile ? 3 : quality.detail >= 1 ? 6 : 4;
  const pool = []; for (let i = 0; i < POOL; i++) { const l = new THREE.PointLight(0xfff0cc, 0, 7.5, 1.6); root.add(l); pool.push(l); }
  const allFixtures = [...reception.fixtures.map((p) => ({ p, kind: 'rec' })), ...back.fixtures.map((p) => ({ p, kind: 'back', fl: back.flicker.find((f) => f.p === p) }))];
  let poolT = 0, poolAssign = [];

  // sounds that belong to world events
  dale.onLine = (text, pos, mood) => sAudio.babble(text, W(pos), { shout: mood !== 'caught' && mood !== 'giveup' && mood !== 'idle' });
  reception.onCollapse = (pos) => { sAudio.chairCrash(W(pos || SL.hrDesk)); setTimeout(() => { const l = voice.lines.find((x) => x.say === 'growth'); if (l && realmOn) voice.speak(l, cameraRef, W(exterior.treePoint())); }, 1800); };
  back.onTileFall = (pos) => sAudio.tileFall(W(pos).setY(S.y + FLOOR + 2.8), W(pos));
  // Outside the voice comes from the cottonwoods. In the Backrooms it comes from the intruding tree.
  voice.placer = (zone) => {
    if (zone !== 'story') return null;
    if (state.zone === 'backrooms') return W(V(16.6, 3.5, SL.branchZ + (Math.random() - 0.5) * 6));
    return W(exterior.treePoint());
  };

  // ------------------------------------------------------------- zones + lighting
  const state = { zone: 'outdoor', w: { outdoor: 1, inside: 0, backrooms: 0 }, pl: V(), worksT: 0 };
  const inReception = (p) => p.x > SL.rx0 && p.x < SL.rx1 && p.z > SL.rz0 && p.z < SL.rz1 + 0.2;
  const inLobby = (p) => inReception(p) && p.y < FLOOR + SL.ceil;
  const zoneOf = (p) => {
    if (back.inBackrooms(p)) return 'backrooms';
    const coveredThreshold = p.z >= -37 && p.z <= SL.rz0 && p.x >= SL.corridor[0] && p.x <= SL.corridor[1];
    return inReception(p) || coveredThreshold ? 'inside' : 'outdoor';
  };
  let realmOn = false, cameraRef = null;
  const saved = {};
  const L = lights;
  // art direction (High-on-Life-ish): teal sky fill, pink ground bounce, a warm orange sun, candy haze;
  // the Backrooms go acid yellow-green with a violet bounce
  const sky0 = new THREE.Color(0x6fe8ff), gnd0 = new THREE.Color(0xff6aa8), skyIn = new THREE.Color(0xffc8a0), skyB = new THREE.Color(0xe0ff6a), gndB = new THREE.Color(0x8a3aa0);
  const fogOut = new THREE.Color(0xf09ac0), fogIn = new THREE.Color(0xffb890), fogBack = new THREE.Color(0x9ab83a);
  const sunCol = new THREE.Color(0xffc890);

  function setActive(on) {
    const was = realmOn;
    realmOn = on; sky.visible = on; root.visible = on;
    if (on && !was) {
      Object.assign(saved, { env: scene.environment, envI: scene.environmentIntensity, exp: renderer.toneMappingExposure, bs: post.bloom?.strength, bt: post.bloom?.threshold, br: post.bloom?.radius, bg: scene.background, vig: post.uniforms.uVignette.value });
      scene.environment = env; scene.environmentIntensity = 1; scene.background = null;
      if (post.bloom) { post.bloom.strength = 0.42; post.bloom.threshold = 0.82; post.bloom.radius = 0.55; } // glow on the emissive goop
      post.uniforms.uVignette.value = 0.55;
      L.moon.color.copy(sunCol); L.moon.position.copy(S).add(new THREE.Vector3(0, 0, -20)).addScaledVector(SUN_DIR, 160); L.moon.target.position.copy(S).add(new THREE.Vector3(2, 0, -24)); L.moon.target.updateMatrixWorld();
      if (L.moon.castShadow) { Object.assign(L.moon.shadow.camera, { left: -72, right: 72, top: 72, bottom: -72, near: 10, far: 360 }); L.moon.shadow.camera.updateProjectionMatrix(); }
      L.rimLight.intensity = 0;
    } else if (!on && was) {
      scene.environment = saved.env; scene.environmentIntensity = saved.envI; renderer.toneMappingExposure = saved.exp; scene.background = saved.bg; post.uniforms.uVignette.value = saved.vig;
      if (post.bloom) { post.bloom.strength = saved.bs; post.bloom.threshold = saved.bt; post.bloom.radius = saved.br; }
      if (L.moon.castShadow) { Object.assign(L.moon.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 20, far: 320 }); L.moon.shadow.camera.updateProjectionMatrix(); }
      part3.leave();
      live.leave();
      sAudio.update(0, { on: false });
    }
  }
  function lighting(dt) {
    const w = state.w, k = Math.min(1, dt * 2.5), z = state.zone;
    for (const key of ['outdoor', 'inside', 'backrooms']) w[key] += ((z === key ? 1 : 0) - w[key]) * k;
    L.moon.intensity = 3.3 * (1 - w.backrooms);
    L.hemi.intensity = 1.0 * w.outdoor + 0.6 * w.inside + 0.55 * w.backrooms;
    L.hemi.color.copy(sky0).lerp(skyIn, w.inside).lerp(skyB, w.backrooms); L.hemi.groundColor.copy(gnd0).lerp(gndB, w.backrooms);
    scene.environmentIntensity = 1.0 * w.outdoor + 0.6 * w.inside + 0.3 * w.backrooms;
    renderer.toneMappingExposure = 0.9 * w.outdoor + 0.95 * w.inside + 1.05 * w.backrooms;
    scene.fog.color.copy(fogOut).lerp(fogIn, w.inside).lerp(fogBack, w.backrooms);
    state.fog = -(0.0007 * w.outdoor + 0.003 * w.inside + 0.011 * w.backrooms);
  }
  function lightPool(dt, camLocal) {
    poolT -= dt;
    if (poolT <= 0) {
      poolT = 0.2;
      const cand = allFixtures.filter((f) => (state.zone === 'outdoor' ? f.kind === 'rec' : true)).map((f) => ({ f, d: f.p.distanceToSquared(camLocal) })).sort((a, b) => a.d - b.d).slice(0, POOL);
      poolAssign = cand.map((c) => c.f);
    }
    pool.forEach((l, i) => {
      const f = poolAssign[i]; if (!f) { l.intensity = 0; return; }
      l.position.copy(f.p); l.position.y -= 0.35;
      const base = f.kind === 'rec' ? 2.2 * (0.35 + 0.65 * state.w.inside) : 3.0;
      l.intensity = f.fl ? (f.fl.on ? base : 0.15) : base;
      l.color.set(f.kind === 'rec' ? 0xf5f0e0 : 0xfff0c0);
    });
  }

  // ------------------------------------------------------------- interactions
  const near = (pl, p, r) => Math.hypot(pl.x - p.x, pl.z - p.z) < r;
  const sceneHintFor = pl => part3.hint(pl) || (!part3.running && live.sceneHint(pl, inLobby(pl))) || '';
  function startScene(pl, label) {
    if (!label || label !== sceneHintFor(pl)) return false;
    if ((label.endsWith('Backrooms') || label.endsWith('Sales Rep 101'))) return part3.start(label, { player: pl, camera: cameraRef });
    part3.leave();
    return live.start(label, inLobby(pl));
  }
  function hintFor(pl) {
    const lobby = inLobby(pl);
    const stageAction = part3.hint(pl) || (!part3.running && live.hint(pl, cameraRef, lobby));
    if (stageAction) return stageAction;
    if (near(pl, SL.lectern, 2.2) && !reception.sealed) return 'valet';
    if (near(pl, back.exitDoor, 1.8)) return 'exit';
    if (near(pl, back.freedomDoor, 1.9)) return 'try door';
    if (near(pl, back.worksDoor, 1.8)) return 'enter';
    return '';
  }
  function interact(pl, simTime) {
    const h = hintFor(pl);
    if (h === 'read dossier') return 'dossier';
    if (/^(watch|resume|replay) /.test(h) && startScene(pl, h)) return 'scene';
    if (h === 'valet' || h === 'exit') return 'out';
    if (h === 'try door') {
      sAudio.rattle(W(back.freedomDoor).setY(S.y + 1.1));
      speech.say(SIGNS.locked, V(SL.freedomDoorX - 0.4, FLOOR + 1.2, (SL.loop.z0 + SL.loop.z1) / 2), { style: { color: '#f2efe6' } });
      yk.countdown(simTime);
      return 'door';
    }
    if (h === 'enter') return 'works'; // the Catecholamine Works: through the steel door (transitions.worksIn)
    return null;
  }

  // The director records are authoritative. Session saves only reference
  // the interrupted scene; its current beat determines the re-entry mark.
  const scenes = {
    reception: { director: live.director, anchor: live.anchor },
    risk: { director: live.riskDirector, anchor: live.riskAnchor },
    backrooms: { director: part3.director, anchor: part3.anchor },
    sales: { director: part3.salesDirector, anchor: part3.salesAnchor },
  };
  function checkpointArrival(id, { revisit = false } = {}) {
    if (!Object.hasOwn(scenes, id)) return null;
    if (id === 'risk' && !live.director.hasCompleted) return null;
    if ((id === 'backrooms' || id === 'sales') && !backroomsUnlocked()) return null;
    if (id === 'sales' && !part3.director.hasCompleted) return null;
    if (revisit && id === 'reception') return { pos: W(live.revisitAnchor()), yaw: live.director.hasCompleted ? .95 : 0 };
    return { pos: W(scenes[id].anchor()), yaw: 0 };
  }
  function seekCheckpoint(id, beat) {
    if (!Object.hasOwn(scenes, id) || !scenes[id].director.seek(beat)) return null;
    for (const [name, scene] of Object.entries(scenes)) {
      if (name === id) break;
      scene.director.seek('complete');
    }
    return checkpointArrival(id);
  }

  // ------------------------------------------------------------- api
  const api = {
    root, specimens, sky, env, exterior, live, part3, reception, back, dale, yk, speech, sAudio, state,
    arrival: { pos: W(SL.arrival), yaw: SL.arrivalYaw },
    emptySpot: W(SL.emptySpot), lectern: W(SL.lectern),
    setActive, checkpointArrival, seekCheckpoint,
    get runningScene() { return Object.keys(scenes).find(id => scenes[id].director.running); },
    get fogDensity() { return state.fog ?? -0.0016; },
    reset() {
      part3.leave();
      live.leave();
      live.keaten.group.visible = true;
      reception.reset(); back.reset(); dale.reset(); yk.reset(); speech.clear();
      state.zone = 'outdoor'; state.w = { outdoor: 1, inside: 0, backrooms: 0 };
    },
    hint(player) { return realmOn ? hintFor(player.position.clone().sub(S)) : ''; },
    sceneHint(player) { return realmOn ? sceneHintFor(player.position.clone().sub(S)) : ''; },
    startScene(player, label) { return realmOn && startScene(player.position.clone().sub(S), label); },
    guide(player) {
      const local = player.position.clone().sub(S);
      const inThreshold = local.z <= SL.rz0 + .8 && local.z > -37 &&
        local.x >= SL.corridor[0] && local.x <= SL.corridor[1];
      if (!realmOn || (!inThreshold && !back.inBackrooms(local))) return '';
      if (backroomsUnlocked()) return part3.guide(local);
      if (live.director.running || live.riskDirector.running) return '';
      return live.director.hasCompleted ? 'Finish Risk Management in Reception' : 'Start Reception at the front counter';
    },
    interact(player, simTime) { return interact(player.position.clone().sub(S), simTime); },
    /** per frame while the realm is on */
    update(dt, t, player, camera, { entered = true, busy = false, reading = false } = {}) {
      cameraRef = camera;
      const pl = player.position.clone().sub(S); state.pl.copy(pl);
      const camLocal = camera.position.clone().sub(S);
      state.zone = zoneOf(pl);
      sky.position.copy(camera.position);
      lighting(dt);
      exterior.update(dt, t, camLocal);
      reception.keaten.group.visible = false;
      if (!part3.ownsCast) live.update(dt, { player: pl, camera, inLobby: inLobby(pl), reading, entered: entered && !busy });
      part3.update(dt, { player: pl, camera, reading, entered: entered && !busy });
      if (!part3.ownsCast) dale.group.visible = false;
      back.keaten.group.visible = false;
      const movers = part3.ownsCast ? [dale.p, live.keaten.group.position, exterior.moss.group.position] : [];
      const shift = back.update(dt, t, pl, camLocal, movers, true);
      if (shift && !busy) { player.position.x += shift; player.applyCamera(0); }
      speech.update(dt);
      // The live director owns the unsolicited PA. The lock can still request its countdown.
      yk.update(dt, t, { active: false, nearestSpeakers: () => back.speakerPos.map((p) => ({ p, d: p.distanceToSquared(camLocal) })).sort((a, b) => a.d - b.d).slice(0, 3).map((o) => W(o.p)) });
      lightPool(dt, camLocal);
      // the angle grinder in the cottonwoods: now and then, when you are outside
      if (!live.riskDirector.running) {
        state.grindNext = (state.grindNext ?? 8) - dt;
        if (state.grindNext <= 0) { const dur = 1.5 + Math.random() * 3; exterior.grind(dur); sAudio.grind(W(exterior.grinderAt), dur); state.grindNext = 14 + Math.random() * 22; }
      }
      // flickering tube nearby -> stutter in the hum
      let flick = 0; for (const f of back.flicker) { const d = f.p.distanceTo(camLocal); if (d < 5 && !f.on) flick = Math.max(flick, 1 - d / 5); }
      sAudio.update(dt, { on: true, ...state.w, phone: live.phone ? W(reception.phonePos) : null, flicker: flick, camera });
    },
  };
  return api;
}
