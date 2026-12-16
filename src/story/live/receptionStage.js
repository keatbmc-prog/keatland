import * as THREE from 'three';
import { Figure } from '../figures.js';
import { FLOOR, S, SL } from '../layout.js';
import { V, box, std } from '../kit.js';
import { signPlane, signTexture } from '../paint.js';
import { directHand } from '../../characters/rig.js';
import { SceneDirector } from './director.js';
import { receptionBeats } from './receptionScene.js';
import { riskBeats } from './riskScene.js';
import { buildRiskBlocking } from './riskStage.js';
import manifest from './dialogueManifest.json';
import riskCues from './riskDialogue.json';

const C = SL.counter;
const top = FLOOR + 1.065;
const point = (x, y, z) => V(C.x + x, y, C.z + z);
const mossMark = point(.16, FLOOR, .88);
const keatenMark = point(-.52, FLOOR, -.82);
const windowMark = V(-6.75, FLOOR, -15.45);
const windowPath = [V(-6.75, FLOOR, -18.85), windowMark];
const dossierMark = point(2.6, top, .19);
const welcomeMark = point(.7, FLOOR, .72);
const handoff = point(.01, top + .05, .12);
const gaze = (actor, target) => { actor.lookAt = target.isVector3 ? target.clone().add(S) : target.head.getWorldPosition(V()); };
const smooth = (t, start, end) => THREE.MathUtils.smoothstep(t, start, end);
const gesture = (t, start, end) => Math.sin(Math.PI * smooth(t, start, end));

function paper(text, width, height, color, ink) {
  const mesh = signPlane(signTexture(text, {
    w: 512, h: Math.round(512 * height / width), bg: color, fg: ink, font: 'Special Elite', weather: .12, border: 12,
  }), width, height, { side: THREE.DoubleSide });
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export function buildReceptionStage(parent, moss, sound, reception, effects) {
  const stage = new THREE.Group();
  stage.name = 'live-reception';
  // Props and rig attachments must stay independent of the static architecture batches.
  stage.userData.noWarp = stage.userData.collisionManaged = true;
  parent.add(stage);
  const keaten = new Figure('keaten', { seed: 11 });
  stage.add(keaten.group);

  const folder = box(.32, .022, .40, std({ color: 0xe2cb92 }), dossierMark.x, top, dossierMark.z, { parent: stage });
  const cover = paper(['OFFICE OF RECORDS', 'K / 001', 'DECLASSIFIED'], .30, .37, '#dbcbab', '#762b24');
  cover.position.y = .012;
  folder.add(cover);
  const tab = paper(['K / 001', 'RELEASED EVIDENCE'], .49, .20, '#dfceb0', '#672921');
  tab.position.copy(dossierMark).add(V(0, .12, -.25));
  tab.rotation.x = -.18;
  stage.add(tab);

  const assessment = paper(['ASSESSMENT OF', 'RELEASED MATERIAL'], .27, .34, '#e1dcc9', '#362922');
  const card = paper(['HEAD OF', 'MANAGED RISKS'], .24, .135, '#fff1d1', '#242845');
  const merch = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const sticker = paper(['WE FUCK THINGS UP'], .14, .068, '#942b20', '#fff3d8');
    sticker.position.set(.017 * i, .003 * i, .020 * i);
    sticker.rotation.z = i * .075;
    merch.add(sticker);
  }
  const magnet = new THREE.Mesh(new THREE.TorusKnotGeometry(.039, .011, 36, 6, 2, 3), std({ color: 0xc68249 }));
  magnet.rotation.x = -Math.PI / 2;
  magnet.position.set(.14, .012, -.018);
  merch.add(magnet);
  const strap = new THREE.Group();
  const ribbon = new THREE.Mesh(new THREE.TorusGeometry(.11, .008, 8, 32), std({ color: 0x9f241b }));
  ribbon.scale.y = 1.5;
  strap.add(ribbon);
  box(.071, .093, .009, std({ color: 0xf5e7c2 }), 0, -.185, 0, { parent: strap });
  stage.add(assessment, merch, strap, card);

  const strapHome = point(.11, top + .014, -.23);
  const cardHome = point(-.34, top + .006, -.19);
  const strapWorn = V(0, -.25, .142);
  const strapOnDesk = point(.36, top + .012, .24);
  const paperHome = point(.28, top + .009, .24);
  const merchHome = point(-.29, top + .019, -.19);
  const merchDelivered = point(-.29, top + .019, .22);
  const cardDelivered = point(-.21, top + .014, .26);
  const actors = { Moss: moss, Keaten: keaten };
  const hands = new Map();
  const cues = Object.values(manifest.cues);
  const riskAudio = Object.values(riskCues);
  let attention, elapsedIdle = 0, lastCue = null, riskMode = false;

  function setProp(prop, mark, angle = -Math.PI / 2) {
    stage.add(prop);
    prop.position.copy(mark);
    prop.rotation.set(angle, 0, 0);
  }
  function wearStrap() {
    moss.head.add(strap);
    strap.position.copy(strapWorn).divideScalar(moss.unit);
    strap.rotation.set(-.17, 0, 0);
    strap.scale.setScalar(1 / moss.unit);
  }
  function flatStrap(mark) {
    setProp(strap, mark);
    strap.scale.setScalar(1);
  }
  function restore(checkpoint) {
    const first = checkpoint === 'merchandise';
    const atWindow = checkpoint === 'risk-handoff';
    const complete = checkpoint === 'complete';
    hands.clear();
    lastCue = null;
    for (const actor of Object.values(actors)) {
      actor.pose = 'stand';
      actor.talkT = 0;
    }
    moss.group.position.copy(atWindow ? windowMark : mossMark);
    moss.group.rotation.y = atWindow ? 0 : Math.PI;
    keaten.group.position.copy(keatenMark);
    keaten.group.rotation.y = 0;
    setProp(assessment, paperHome);
    assessment.visible = first;
    setProp(merch, first ? merchHome : merchDelivered, 0);
    setProp(card, complete ? cardDelivered : cardHome);
    if (first) flatStrap(strapHome);
    else if (complete) flatStrap(strapOnDesk);
    else wearStrap();
    attention = first ? 'sorting' : atWindow ? 'lectern' : complete ? 'card' : 'talk';
  }
  function face(actor, target, dt) {
    const p = actor.group.position;
    const delta = Math.atan2(target.x - p.x, target.z - p.z) - actor.group.rotation.y;
    actor.group.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 8));
  }
  function wrist(actor, mark, weight) {
    hands.set(actor, { mark: mark.clone().add(S), weight });
  }
  function walk(path, duration) {
    const way = [moss.group.position.clone(), ...path];
    const curve = new THREE.CurvePath();
    for (let i = 1; i < way.length; i++) curve.add(new THREE.LineCurve3(way[i - 1], way[i]));
    moss.pose = 'walk';
    moss.speed = curve.getLength() / duration;
    return {
      update(dt, t, { player }) {
        const u = Math.min(t / duration, 1);
        const aim = curve.getPoint(Math.min(u + .07, 1));
        if (aim.distanceToSquared(moss.group.position) > .003) face(moss, aim, dt);
        const position = curve.getPoint(u);
        const gap = position.x - player.x;
        if (Math.abs(player.y - FLOOR) < .9 && Math.abs(position.z - player.z) < .7 && Math.abs(gap) < .7) {
          position.x += (gap >= 0 ? 1 : -1) * (.7 - Math.abs(gap)) * Math.sin(Math.PI * u);
        }
        const p = moss.group.position;
        p.x += (position.x - p.x) * Math.min(1, dt * 12);
        p.z = position.z;
      },
      finish() {
        moss.group.position.copy(path.at(-1));
        moss.pose = 'stand';
      },
    };
  }

  const block = {
    sorting() {
      attention = 'sorting';
      return { update(_, t) {
        merch.position.x = merchHome.x + .12 * smooth(t, .05, .6);
        wrist(keaten, merch.position.clone().add(V(0, .04, -.1)), gesture(t, .05, .6));
      } };
    },
    'look-up'() { attention = 'talk'; },
    'file-assessment'() {
      attention = 'paper';
      return {
        update(_, t) {
          const u = smooth(t, .05, .65);
          assessment.position.copy(paperHome).add(V(.23 * u, -.36 * u ** 3, -.19 * u));
          wrist(moss, assessment.position, .82 * gesture(t, .05, .65));
        },
        finish() { assessment.visible = false; attention = 'talk'; },
      };
    },
    exchange() {
      attention = 'handoff';
      const pickup = V();
      return {
        update(_, t) {
          const push = smooth(t, .22, 1.22);
          if (t < 1.25) {
            strap.position.lerpVectors(strapHome, handoff, push);
            wrist(keaten, strap.position.clone().add(V(0, .04, -.08)), gesture(t, 0, 1.6));
          } else {
            const chest = moss.head.localToWorld(strapWorn.clone().divideScalar(moss.unit)).sub(S);
            const take = smooth(t, 1.5, 2.62);
            pickup.lerpVectors(handoff, chest, take);
            strap.position.copy(pickup);
            strap.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, -.17, take);
            wrist(moss, pickup, gesture(t, 1.19, 2.9) * .95);
          }
          merch.position.lerpVectors(merchHome.clone().add(V(.12, 0, 0)), merchDelivered, push);
        },
        finish() { wearStrap(); attention = 'talk'; },
      };
    },
    validation() { attention = 'phone'; },
    smile() { attention = 'talk'; },
    'walk-to-window'() { attention = 'curb'; return walk(windowPath, 2.75); },
    'empty-curb'() { attention = 'curb'; },
    lectern() { attention = 'lectern'; },
    'back-to-counter'() { attention = 'talk'; return walk([windowPath[0], mossMark], 3); },
    'remove-lanyard'() {
      const chest = strap.getWorldPosition(V()).sub(S);
      flatStrap(chest);
      return { update(_, t) {
        const u = smooth(t, .14, 1.25);
        strap.position.lerpVectors(chest, strapOnDesk, u);
        strap.rotation.x = -.17 - u * 1.4;
        wrist(moss, strap.position, gesture(t, 0, 1.52) * .92);
      } };
    },
    'check-curb'() { attention = 'recall'; },
    'business-card'() {
      attention = 'card';
      return { update(_, t) {
        const give = smooth(t, .15, 1.25);
        card.position.lerpVectors(cardHome, cardDelivered, give);
        card.position.y += Math.sin(give * Math.PI) * .13;
        wrist(keaten, card.position, gesture(t, 0, 1.75));
      } };
    },
    'hold-on-card'() { attention = 'card'; },
  };

  const caption = document.createElement('div');
  caption.className = 'reception-caption';
  caption.hidden = true;
  const words = document.createElement('span');
  const placeholder = document.createElement('small');
  placeholder.className = 'placeholder';
  placeholder.textContent = 'Subtitle placeholder';
  caption.append(words, placeholder);
  document.body.append(caption);

  function dialogue({ id }) {
    const cue = manifest.cues[id] ?? riskCues[id];
    const actor = actors[cue.speaker];
    const position = () => actor ? actor.head.getWorldPosition(V()) : reception.phonePos.clone().add(S);
    const audio = sound.dialogue(cue, position, { phone: !actor });
    const duration = audio?.duration ?? cue.seconds;
    lastCue = position;
    const subtitles = cue.subtitles;
    let piece = 0;
    words.textContent = subtitles?.[0].text ?? cue.text;
    placeholder.hidden = !!audio;
    if (actor) {
      actor.talk(duration);
      actor.talkLevel = audio ? 0 : undefined;
    }
    return {
      duration,
      clock: audio?.clock,
      update(_, elapsed) {
        if (audio && actor) actor.talkLevel = audio.update();
        while (subtitles?.[piece + 1]?.at <= elapsed) {
          words.textContent = subtitles[++piece].text;
        }
      },
      finish() {
        audio?.stop();
        caption.hidden = true;
        if (actor) { actor.talkT = 0; actor.talkLevel = undefined; }
        lastCue = null;
      },
    };
  }
  const director = new SceneDirector({
    id: 'motors-reception-v1',
    beats: receptionBeats,
    eligible: ({ inLobby }) => inLobby,
    restore,
    actions: { blocking: ({ name }) => block[name](), dialogue },
  });
  const risk = buildRiskBlocking({ parent: stage, actors, reception, effects, mossMark, keatenMark, face });
  const riskDirector = new SceneDirector({
    id: 'motors-risk-management-v1',
    beats: riskBeats,
    eligible: ({ inLobby }) => inLobby && director.hasCompleted,
    restore(checkpoint) {
      if (!riskMode) return;
      restore('complete');
      risk.reset(checkpoint);
    },
    actions: { blocking: ({ name }) => risk.blocking[name](), dialogue },
  });

  function update(dt, { player, camera, inLobby, reading, entered }) {
    if (entered && inLobby && director.hasCompleted &&
        (riskMode || player.distanceToSquared(welcomeMark) < 55 || player.distanceToSquared(SL.hrDesk) < 36)) {
      sound.prepareDialogue(riskAudio);
    }
    if (riskMode) {
      riskDirector.update(dt, { player, inLobby: inLobby && !reading });
      const atThreshold = Math.abs(player.x - 9.5) < 4 && player.z > -42 && player.z <= SL.rz0;
      if (!inLobby && !atThreshold && !riskDirector.running) {
        caption.hidden = true;
        return;
      }
      risk.update(dt, { player, camera });
      const air = risk.airCaption;
      caption.hidden = reading || (!lastCue && !air) || (lastCue
        ? camera.position.distanceTo(lastCue()) > 14
        : (!inLobby && camera.position.distanceTo(air.at.clone().add(S)) > 14));
      if (air && !lastCue) {
        words.textContent = air.text;
        placeholder.hidden = true;
      }
      return;
    }
    if (reading) director.suspend();
    hands.clear();
    director.update(dt, { player, inLobby });
    caption.hidden = !lastCue || !inLobby || reading || camera.position.distanceTo(lastCue()) > 13;
    if (!inLobby && !director.running) return;
    elapsedIdle += dt;
    const lookAside = moss.flinchT >= 0 || (moss.pose === 'stand' && !director.running && player.distanceToSquared(moss.group.position) < 2.25);
    gaze(moss, lookAside ? camera.position.clone().sub(S) :
      ({ curb: SL.emptySpot, lectern: SL.lectern, paper: paperHome, handoff, phone: point(1.6, top, 0), card: cardDelivered, recall: SL.emptySpot })[attention] ?? keaten);
    gaze(keaten, ({ sorting: merchHome, handoff, card: cardDelivered })[attention] ?? (!director.running && elapsedIdle % 6 > 4.2 ? merchHome : moss));
    if (moss.pose === 'stand') face(moss, ['curb', 'lectern'].includes(attention) ? SL.emptySpot : keatenMark, dt);
    moss.update(dt);
    if (keaten.group.visible) keaten.update(dt);
    for (const [actor, { mark, weight }] of hands) {
      actor.spine.rotation.x += .21 * weight;
      directHand(actor.rig, 1, mark, weight);
    }
    if (entered && player.distanceToSquared(welcomeMark) < 55) sound.prepareDialogue(cues);
  }

  const to = V(), look = V();
  function hint(player, camera, inLobby) {
    if (!inLobby || !camera) return '';
    camera.getWorldDirection(look);
    to.copy(dossierMark).add(S).sub(camera.position);
    if (to.lengthSq() < 7 && to.normalize().dot(look) > .7) return 'read dossier';
    if (director.running || riskDirector.running) return '';
    if (director.hasCompleted) {
      if (player.distanceToSquared(dossierMark) < 2) return 'replay reception';
      const anchor = riskDirector.checkpoint === 'tomorrow' || riskDirector.checkpoint === 'humane-realizations'
        ? SL.hrDesk : welcomeMark;
      if (anchor.distanceToSquared(player) < 10) {
        return riskDirector.complete ? 'replay Risk Management'
          : riskDirector.checkpoint === 'converter' ? 'watch Risk Management' : 'resume Risk Management';
      }
    }
    if (player.distanceToSquared(welcomeMark) > 12 && player.distanceToSquared(moss.group.position) > 6) return '';
    return director.complete ? 'replay reception' : director.checkpoint === 'merchandise' ? 'watch reception' : 'resume reception';
  }

  function start(label, inLobby) {
    if (label.endsWith('Risk Management')) {
      riskMode = true;
      return riskDirector.start({ inLobby }, { replay: label.startsWith('replay') });
    }
    riskMode = false;
    risk.deactivate();
    return director.start({ inLobby }, { replay: label === 'replay reception' });
  }
  function leave() {
    director.suspend();
    riskDirector.suspend();
    if (riskMode) {
      risk.deactivate();
      riskMode = false;
      restore(director.checkpoint);
    }
    caption.hidden = true;
  }
  return { director, riskDirector, keaten, hint, update, start, leave, get phone() { return riskMode && risk.phone; } };
}
