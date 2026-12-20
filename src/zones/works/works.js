import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { worksFieldGuide } from '../../naturalist/batch3Habitats.js';
import { WorksAudio } from '../../audio/worksAudio.js';
import { WORKS, WL } from './layout.js';
import { buildFactory } from './factory.js';
import { buildWorksOpening } from './openingStage.js';
import { buildAccumulation } from './accumulationStage.js';

const V = (x,y,z) => new THREE.Vector3(x,y,z);
const W = v => v.clone().add(WORKS);

export function buildWorks({ scene, renderer, post, quality, collision, audio, lights, captionSurface }) {
  const root = new THREE.Group(); root.name = 'works'; root.position.copy(WORKS); scene.add(root);
  const factory = buildFactory({ root, quality, collision, WORKS });
  const specimens = worksFieldGuide(root);
  const wAudio = new WorksAudio(audio,{
    vats:factory.vats.map(v => V(v.x,3.5,v.z)), conveyor:V(0,1,WL.conveyor.z),
    beacons:factory.beaconsAt, drain:WL.drain, toWorld:W,
  });
  const opening = buildWorksOpening({root,factory,audio:wAudio,surface:captionSurface});
  const accumulation = buildAccumulation({root,quality,collision,factory,cast:opening.cast,audio:wAudio,surface:captionSurface});
  const partFive = accumulation.continuation;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room,.05).texture;
  room.dispose(); pmrem.dispose();

  const saved = {};
  const { moon, hemi, rimLight } = lights;
  const pool = Array.from({length:quality.mobile ? 3 : 5},() => {
    const lamp = new THREE.PointLight(0xffe0ac,0,21,1.5);
    root.add(lamp);
    return lamp;
  });
  const bg = new THREE.Color(0x202729), fogCol = new THREE.Color(0x596763), alarmCol = new THREE.Color(0x6f2520);
  let realmOn = false, nextLights = 0, nearby = [], preferredScene;

  function setActive(on) {
    const was = realmOn;
    root.visible = realmOn = on;
    if (on && !was) {
      Object.assign(saved,{
        env:scene.environment, envI:scene.environmentIntensity, exposure:renderer.toneMappingExposure,
        bloom:post.bloom?.strength, threshold:post.bloom?.threshold, radius:post.bloom?.radius,
        bg:scene.background, vignette:post.uniforms.uVignette.value,
      });
      scene.environment = env;
      scene.background = bg;
      scene.environmentIntensity = .68;
      renderer.toneMappingExposure = 1.11;
      if (post.bloom) Object.assign(post.bloom,{ strength:.32, threshold:.91, radius:.45 });
      post.uniforms.uVignette.value = .55;
      moon.color.set(0xffe7c4);
      moon.position.copy(WORKS).addScaledVector(factory.SUN,-74);
      moon.target.position.copy(WORKS);
      moon.target.updateMatrixWorld();
      if (moon.castShadow) {
        Object.assign(moon.shadow.camera,{ left:-31,right:31,top:31,bottom:-31,near:10,far:130 });
        moon.shadow.camera.updateProjectionMatrix();
      }
      rimLight.intensity = 0;
      nextLights = 0;
    } else if (!on && was) {
      scene.environment = saved.env; scene.environmentIntensity = saved.envI; scene.background = saved.bg;
      renderer.toneMappingExposure = saved.exposure; post.uniforms.uVignette.value = saved.vignette;
      if (post.bloom) Object.assign(post.bloom,{ strength:saved.bloom,threshold:saved.threshold,radius:saved.radius });
      if (moon.castShadow) {
        Object.assign(moon.shadow.camera,{ left:-60,right:60,top:60,bottom:-60,near:20,far:320 });
        moon.shadow.camera.updateProjectionMatrix();
      }
      preferredScene = null;
      accumulation.leave();
      opening.leave();
      wAudio.update(0,{on:false});
    }
  }
  function lighting(dt,t,camera) {
    moon.intensity = 2.65; hemi.intensity = .88;
    hemi.color.set(0xc3dedb); hemi.groundColor.set(0x675343);
    scene.fog.color.copy(fogCol).lerp(alarmCol,factory.alarm*(.18+.12*Math.sin(t*5.2)));
    nextLights -= dt;
    if (nextLights <= 0) {
      nextLights = .27;
      const pl = camera.position.clone().sub(WORKS);
      nearby = factory.lampPos.slice().sort((a,b) => a.distanceToSquared(pl)-b.distanceToSquared(pl));
    }
    for (const [i, lamp] of pool.entries()) {
      const at = nearby[i];
      if (!at) continue;
      lamp.position.copy(at); lamp.position.y -= .52;
      lamp.intensity = (at.y < 5 ? 66 : 112) * factory.power;
    }
  }

  const local = player => player.position.clone().sub(WORKS);
  const atExit = p => p.y < 2.3 && Math.hypot(p.x-WL.door.x,p.z-WL.door.z) < 2.1;
  const atFloodStage = p => Math.hypot(p.x-4,p.z-5.5) < 13;
  function floodHint(p) {
    if (!opening.director.hasCompleted || accumulation.playing || !atFloodStage(p)) return '';
    if (accumulation.director.complete) return 'replay Accumulation';
    return (accumulation.director.checkpoint === 'intake' ? 'watch' : 'resume') + ' Accumulation';
  }
  function partFiveHint(player) {
    if (!accumulation.director.hasCompleted || partFive.playing) return '';
    const at = partFive.arrival().pos;
    if (Math.hypot(player.position.x-at.x, player.position.z-at.z) > 7.4) return '';
    if (partFive.director.complete) return 'replay Part Five A';
    return (partFive.director.index ? 'resume' : 'continue') + ' Part Five A';
  }
  const sceneHint = player => {
    if (!realmOn || opening.director.running || accumulation.playing || partFive.playing) return '';
    const p = local(player);
    if (preferredScene === 'accumulation') return floodHint(p) || opening.hint(p);
    return partFiveHint(player) || opening.hint(p) || floodHint(p);
  };
  function checkpointArrival(id) {
    if (id === 'works') return { pos: W(opening.anchor()), yaw: opening.director.checkpoint === 'gantry' ? WL.arrivalYaw : 0 };
    if (id === 'partFive' && accumulation.director.hasCompleted) return partFive.arrival();
    if (id !== 'accumulation' || !opening.director.hasCompleted) return null;
    // Clear of the cast and conveyor, with a view to the west intake.
    const y = accumulation.director.checkpoint === 'intake' ? 0 : 2;
    return { pos: W(V(3,y,5.5)), yaw: Math.PI / 2 };
  }
  function seekCheckpoint(name) {
    if (name === 'part-five-a' || name.startsWith('part-five-a.')) {
      const beat = name === 'part-five-a' ? 'future-keat' : name.slice('part-five-a.'.length);
      if (!partFive.director.seek(beat)) return null;
      opening.director.seek('complete');
      accumulation.director.seek('complete');
      accumulation.activate();
      partFive.activate();
      return partFive.arrival();
    }
    const openingBeat = name.replace(/^opening\./, '');
    if (openingBeat === 'complete' || opening.director.beats.some(beat => beat.id === openingBeat)) {
      opening.director.seek(openingBeat);
      return checkpointArrival('works');
    }
    const beat = name === 'accumulation' ? 'intake' : name.replace(/^accumulation\./, '');
    if (!accumulation.director.seek(beat)) return null;
    opening.director.seek('complete');
    accumulation.activate();
    return checkpointArrival('accumulation');
  }
  const api = {
    root, specimens, factory, cast:opening.cast, director:opening.director,
    accumulationDirector:accumulation.director, partFiveDirector:partFive.director, wAudio, env, setActive, checkpointArrival, seekCheckpoint,
    get runningScene() {
      if (partFive.playing) return 'partFive';
      if (accumulation.playing) return 'accumulation';
      if (opening.director.running) return 'works';
    },
    arrival:{pos:W(WL.arrival),yaw:WL.arrivalYaw},
    get flood() { return accumulation.flood; },
    get fogDensity() { return -.023; },
    get on() { return realmOn; },
    start({ scene } = {}) {
      preferredScene = scene;
      opening.enter({ autoWelcome: !scene });
      accumulation.prepare();
      partFive.prepare();
      if (scene === 'works' || !opening.director.hasCompleted) return;
      const stagedPartFive = partFive.active;
      if (scene === 'accumulation' || accumulation.active || accumulation.director.checkpoint !== 'intake') accumulation.activate();
      if (accumulation.director.hasCompleted && scene !== 'accumulation' &&
          (scene === 'partFive' || stagedPartFive || partFive.director.checkpoint !== 'future-keat')) partFive.activate();
    },
    sceneHint,
    guide(player) {
      if (!realmOn || opening.director.running || accumulation.playing || partFive.playing || sceneHint(player)) return '';
      if (opening.director.checkpoint === 'line') return 'Follow the tour to the bottling line';
      if (opening.director.checkpoint === 'bypass') return 'Rejoin Moss and Dale at the bypass';
      if (opening.director.complete && !accumulation.director.complete) return 'Watch the intake from the factory floor';
      if (accumulation.director.hasCompleted && !partFive.director.complete) {
        if (partFive.director.checkpoint === 'human-resources') return 'Rejoin the cast by Freedomland';
        return 'Rejoin the cast on the factory floor';
      }
      return '';
    },
    startScene(player,label,camera) {
      if (!realmOn || !label || label!==sceneHint(player)) return false;
      const p=local(player);
      if (label.endsWith('Part Five A')) {
        if (!accumulation.active) accumulation.activate();
        return partFive.start();
      }
      if (label===floodHint(p)) return accumulation.start(accumulation.director.complete);
      accumulation.leave();
      return opening.start(label,{player:p,camera});
    },
    hint(player) {
      if (!realmOn) return '';
      return atExit(local(player)) ? 'back to the corridor' : sceneHint(player);
    },
    interact(player,camera) {
      if (atExit(local(player))) return 'out';
      if (this.startScene(player,sceneHint(player),camera)) return 'scene';
      return null;
    },
    update(dt,t,player,camera,{busy = false, reading = false} = {}) {
      lighting(dt,t,camera);
      const flood = accumulation.flood;
      const front = flood?.FLOOD.uFront.value;
      wAudio.update(dt,{on:true,camera,power:factory.power,alarm:factory.alarm,
        speaking:accumulation.active ? accumulation.speaking : opening.speaking,
        flood:flood?.S.running ? .72 : 0,
        front:front===undefined ? null : W(V(THREE.MathUtils.clamp(front-1,-WL.hx,WL.hx),1.5,0)),
        vortex:flood?.FLOOD.uVortex.value ?? 0, frontRun:flood?.S.frontSpeed ? .83 : 0});
      if (accumulation.active) accumulation.update(dt,t,{camera,player,busy,reading});
      else {
        opening.update(dt,t,{camera,player:local(player),busy,reading});
        accumulation.prepare();
        partFive.prepare();
      }
      factory.update(dt,t);
    },
  };
  return api;
}
