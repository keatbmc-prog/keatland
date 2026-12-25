// Keatland 3D - entry point. Wires the engine, world, inhabitants, player, audio and transitions.
import * as THREE from 'three';
import { pickQuality, PRESETS } from './core/quality.js';
import { installFogChunks } from './render/fog.js';
import { createPost } from './render/post.js';
import { makeMaterials, U, getTextures } from './materials/library.js';
import { texturesReady, setMaxAnisotropy } from './materials/textures.js';
import { CollisionWorld } from './player/collision.js';
import { Player } from './player/player.js';
import { hasVisited, loadSession, REALMS, restorePosition, safePosition, SAVE_INTERVAL, writeSession } from './player/session.js';
import { isolatePlayerStorage } from './core/playerStorage.js';
import { inhabitantSurface } from './player/movingSurface.js';
import { cavernBuilder } from './world/cavern/build.js';
import { SPOTS } from './world/cavern/plan.js';
import { buildCemetery, CEM_WALK } from './world/cemetery.js';
import { createArrival } from './world/arrival.js';
import { CaveAudio } from './audio/caveAudio.js';
import { buildBelow } from './world/below.js';
import { buildWhispers } from './world/whispers.js';
import { createSky } from './world/sky.js';
import { L } from './world/layout.js';
import { Heart } from './entities/heart.js';
import { Congregation } from './entities/creatures.js';
import { buildHubCast } from './characters/hubCast.js';
import { Sword } from './entities/sword.js';
import { buildGate } from './smithy/gate.js';
import { buildSmithy, SM as SMITHY_AT } from './smithy/index.js';
import { smithySounds } from './smithy/sounds.js';
import { heatRide } from './smithy/portal.js';
import { SkyEye } from './entities/skyEye.js';
import { sporeField, playerUniform } from './render/effects.js';
import { AudioEngine } from './audio/audio.js';
import { Music } from './audio/music.js';
import { Transitions } from './transitions/transitions.js';
import { registerSlot, loadManifest, applyOverrides, listSlots } from './assets/modelRegistry.js';
import { mulberry32 } from './core/noise.js';
import { loadPhotos } from './gallery/photos.js';
import { PhotoCube } from './entities/photoCube.js';
import { buildCubeShrine, CUBE_SPOT } from './world/cubeShrine.js';
import { buildGallery, G as GALLERY_CENTER } from './world/gallery.js';
const HUB_PORTAL = { x: SPOTS.leaf.x, z: SPOTS.leaf.z }; // the leaf portal's pocket off the cave's hall
import { hubFloor } from './world/layout.js';
import { buildLeafPortal } from './zones/leafPortal.js';
import { buildBigWatersPortal } from './world/bigWatersPortal.js';
import { buildClockwildPortal } from './world/clockwildPortal.js';
import { buildPortalBleed } from './world/portalBleed.js';
import { buildJungle } from './zones/jungle.js';
import { FOLIAGE, LeafSwarm } from './zones/foliage.js';
import { Stalker } from './entities/stalker.js';
import { JungleAudio } from './audio/jungleAudio.js';
import { Voice } from './audio/voice.js';
import { buildHubEntrance } from './story/hubEntrance.js';
import { buildStory } from './story/story.js';
import { renderDossier } from './story/live/dossier.js';
import { S as STORY_ORIGIN } from './story/layout.js';
import { buildWorks } from './zones/works/works.js';
import { restyleStory } from './story/style/restyle.js';
import { mergeStaticHall } from './zones/works/mergeStatic.js';
import { TouchControls, TOUCH_CSS } from './player/touch.js';
import { FirstPersonBody } from './player/fpBody.js';
import { ToadNav } from './ui/toadNav.js';
import { showArrivalMenu } from './ui/arrivalMenu.js';
import { WORKS as WORKS_ORIGIN } from './zones/works/layout.js';
import { buildMossLog, logRide } from './zones/encounters/mossLog.js';
import { buildEncounters } from './zones/encounters/encounters.js';
import { buildGarden } from './zones/garden/garden.js';
import { FieldNotes, JOURNAL } from './naturalist/fieldNotes.js';
import { Inventory } from './naturalist/inventory.js';
import { FUNGI, placeFungus } from './naturalist/fungi.js';
import { BATCH2 } from './naturalist/batch2.js';
import { BATCH3 } from './naturalist/batch3.js';
import { BATCH4 } from './naturalist/batch4.js';
import { hubFieldGuide } from './naturalist/batch3Habitats.js';
import { specimenAction } from './naturalist/specimens.js';
import { NATIVE_SPECIES } from './naturalist/nativeSpecies.js';
import { diag } from './diagnostics/index.js'; // F3 / corner button: the performance overlay (lazy-loaded chunk)
import { createFun } from './fun/index.js';

const status = document.getElementById('enter-status');
const enterEl = document.getElementById('enter');
const hintEl = document.getElementById('hint');
const hintText = document.getElementById('hint-text');
const sceneButton = document.getElementById('scene-action');
const voiceText = document.getElementById('voice-text');

async function boot() {
  const quality = pickQuality();
  const params = new URLSearchParams(location.search);
  const checkpoint = params.get('checkpoint');
  const playtest = params.has('realm') || params.has('checkpoint');
  if (playtest) isolatePlayerStorage();
  const returnFrom = params.get('return');
  const returningFromBigWaters = returnFrom === 'big-waters';
  const returningFromClockwild = returnFrom === 'clockwild';
  const skipIntro = params.get('intro') === '0' || returningFromBigWaters || returningFromClockwild;
  const saved = playtest || skipIntro ? null : loadSession();
  const returning = !playtest && !skipIntro && (saved || hasVisited());
  const intro = !playtest && !skipIntro && !returning;
  const visited = new Set(saved?.visited);
  if (saved) visited.add(saved.realm);
  let revisits;
  if (intro) enterEl.classList.add('quiet');
  installFogChunks({ cheap: !!quality.cheapShaders });
  const touchMode = !!quality.touch, lazy = !!quality.lazyZones;
  if (touchMode) { const st = document.createElement('style'); st.textContent = TOUCH_CSS + '#enter { z-index: 5; }'; document.head.appendChild(st); document.body.classList.add('touch');
    enterEl.classList.add('touch-note'); } // the controls note keeps both columns; CSS puts the phone one first
  await Promise.all(['92px "Permanent Marker"', '20px "Special Elite"', '40px "Rubik Wet Paint"', '40px "Rye"', '600 40px "Oswald"', '40px "VT323"', '700 40px "Caveat"'].map((f) => document.fonts.load(f).catch(() => {})));

  // --- renderer
  const canvas = document.getElementById('world');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.antialias, powerPreference: 'high-performance', stencil: false });
  const prMax = Math.min(devicePixelRatio, quality.pixelRatio); let pr = prMax; // (phones: adaptive, see frame())
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.info.autoReset = false; // reset once per frame (in frame()) so info covers every pass of the frame
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 2.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  setMaxAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  diag.setContext({ renderer, quality });

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x06070b, 0.015, 0); // near = density, far = time (see render/fog.js)
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.08, quality.farClip ?? 3200);

  // image-based lighting for metals: a tiny dark room with warm and cold panels
  {
    const pm = new THREE.PMREMGenerator(renderer);
    const env = new THREE.Scene();
    env.background = new THREE.Color(0x020203);
    const panel = (c, i, pos, s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s[0], s[1]), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); env.add(m); };
    panel(0xffa060, 3, [0, 8, 0], [6, 6]); panel(0x7fd6c8, 1.4, [-8, 2, -4], [3, 8]); panel(0xff6a8a, 0.8, [8, 0, 3], [3, 6]); panel(0x9fb8ff, 0.6, [0, -6, 8], [12, 2]);
    scene.environment = pm.fromScene(env, 0.04).texture;
    scene.environmentIntensity = 0.5;
    pm.dispose();
  }

  await new Promise((r) => setTimeout(r, 0));

  const mats = makeMaterials();
  const collision = new CollisionWorld();
  const ctx = { player: null, swordShock: 0, audio: null };

  // --- lights: dim cold hemisphere, a cold "eye-light" from above, the heart's warmth
  const hemi = new THREE.HemisphereLight(0x3a4a5e, 0x1c0c12, 0.3); scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xa8c4ff, 0.55);
  moon.position.set(40, 120, -90); moon.target.position.set(0, 0, 0);
  if (quality.shadows) {
    moon.castShadow = true; moon.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    Object.assign(moon.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 20, far: 320 });
    moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.08;
  }
  scene.add(moon, moon.target);
  const rimLight = new THREE.DirectionalLight(0xff8aa0, 0.35); rimLight.position.set(-60, -20, 60); scene.add(rimLight);

  // --- world
  const sky = createSky(); scene.add(sky);
  // the hub is a cave now (src/world/cavern/): its floor is analytic (collision works at once), its stone
  // is built in slices while you walk around the cemetery up top (see the arrival)
  collision.addGround(hubFloor);
  const cavernHolder = new THREE.Group(); cavernHolder.name = 'cavern-holder'; scene.add(cavernHolder);
  const cavern = cavernBuilder({ parent: cavernHolder, quality, collision, onDone: ({ root }) => fun?.physics.registerScenery(root, 'hub') });
  await new Promise((r) => setTimeout(r, 0));
  const below = buildBelow({ scene, mats, quality, collision });
  const heart = new Heart(scene, quality);
  const flock = new Congregation(scene, quality);
  const hubCast = buildHubCast(scene,hubFloor);
  const sword = new Sword(scene, { mats, ctx, collision });
  const eye = new SkyEye(scene, sky);
  const whispers = buildWhispers(scene, (x, z) => collision.groundAt(x, z, 50, 100));
  const rng = mulberry32(5);
  const spores = sporeField(Math.round(quality.particles * 0.4), { center: new THREE.Vector3(-2, 0, 2), radius: 26, height: 14, yMin: -1, rng }); scene.add(spores); // dust motes in the cave's air
  const spores2 = sporeField(Math.round(quality.particles * 0.3), { center: new THREE.Vector3(70, 0, -190), radius: 40, height: 80, yMin: -175, rng }); scene.add(spores2);
  const residentSurfaces = [
    ...hubCast.residents.map(({ rig }) => inhabitantSurface(rig.root, {
      head: rig.head, crown: rig.study.head[1] * 1.5, radius: 0.26, standRadius: 0.18,
    })),
    ...flock.creatures.map(c => inhabitantSurface(c.root, { radius: c.radius, standRadius: c.radius * 0.7 })),
  ];
  collision.addDynamic(() => collision.geometry.realm === 'hub' ? residentSurfaces.map(read => read()).filter(Boolean) : []);

  // --- the Instagram portal: a self-twisting photo cube in the hub, a gallery inside it
  const photos = await loadPhotos('./gallery/', quality.mobile ? { maxEdge: 320, atlasCell: 128 } : { maxEdge: 512, atlasCell: 256 }); // phones: smaller textures (GPU memory)
  const photoCube = new PhotoCube(photos, { size: 0.9, gap: 0.05, seed: 7 });
  photoCube.group.userData.collisionManaged = true;
  const shrine = buildCubeShrine({ scene, mats, collision, cube: photoCube });
  // --- the leaf portal: a ribbed arch on the hub's east rim with a living curtain of leaves
  const LEAF_SPOT = new THREE.Vector3(HUB_PORTAL.x, 0, HUB_PORTAL.z); LEAF_SPOT.y = hubFloor(LEAF_SPOT.x, LEAF_SPOT.z) ?? 0;
  const LEAF_FACING = Math.atan2(SPOTS.leaf.toward[0] - LEAF_SPOT.x, SPOTS.leaf.toward[1] - LEAF_SPOT.z);
  const hubPortal = buildLeafPortal({ parent: scene, mats, collision, base: LEAF_SPOT, facing: LEAF_FACING, ground: hubFloor, glow: 0x3aff9a, seed: 3, detail: quality.detail, leaves: 230 });
  // --- the Big Waters portal: a weathered walnut-and-brass RV threshold over a rippling stone basin
  const BW_SPOT = new THREE.Vector3(SPOTS.bigWaters.x, 0, SPOTS.bigWaters.z); BW_SPOT.y = hubFloor(BW_SPOT.x, BW_SPOT.z) ?? -0.5;
  const BW_FACING = Math.atan2(SPOTS.bigWaters.toward[0] - BW_SPOT.x, SPOTS.bigWaters.toward[1] - BW_SPOT.z);
  const bigWatersPortal = buildBigWatersPortal({ parent: scene, base: BW_SPOT, facing: BW_FACING, ground: hubFloor, time: U.time });
  // --- the Clockwild portal: twisted maple roots knotted into an arch over fractured granite and a shallow alpine tarn
  const CW_SPOT = new THREE.Vector3(SPOTS.clockwild.x, 0, SPOTS.clockwild.z); CW_SPOT.y = hubFloor(CW_SPOT.x, CW_SPOT.z) ?? -0.5;
  const CW_FACING = Math.atan2(SPOTS.clockwild.toward[0] - CW_SPOT.x, SPOTS.clockwild.toward[1] - CW_SPOT.z);
  const clockwildPortal = buildClockwildPortal({ parent: scene, base: CW_SPOT, facing: CW_FACING, ground: hubFloor, time: U.time });
  const portalBleed = buildPortalBleed({ parent: scene, ground: hubFloor, time: U.time, detail: quality.detail });
  // --- the story portal: the stolen maroon sedan under a KEATLAND MOTORS sign
  const entrance = buildHubEntrance({ scene, collision, ground: hubFloor });
  // --- the Encounters portal: a big hollow mossy log on the south-east rim; crawl through it
  const ENC_LOG = new THREE.Vector3(SPOTS.log.x, 0, SPOTS.log.z); ENC_LOG.y = hubFloor(ENC_LOG.x, ENC_LOG.z) ?? 0;
  const LOG_FACING = Math.atan2(SPOTS.log.toward[0] - ENC_LOG.x, SPOTS.log.toward[1] - ENC_LOG.z);
  const hubLog = buildMossLog({ parent: scene, base: ENC_LOG, facing: LOG_FACING, ground: hubFloor, collision, seed: 5, detail: quality.detail });
  const hubLogStand = hubLog.center.clone().addScaledVector(hubLog.front, 2.2); hubLogStand.y = hubFloor(hubLogStand.x, hubLogStand.z) ?? 0;
  const notes = new FieldNotes();
  const hubFungi = new THREE.Group();
  scene.add(hubFungi);
  const hubBolete = hubLogStand.clone().add(new THREE.Vector3(-0.8, 0, -1.95));
  hubBolete.y = hubFloor(hubBolete.x, hubBolete.z) ?? hubLogStand.y;
  const hubSpecimens = [placeFungus(hubFungi, 0, hubBolete, { scale: 0.78 }), ...hubFieldGuide(hubFungi, hubFloor)];
  let encManifest = null; const encManifestP = fetch('./encounters/manifest.json').then((r) => r.json()).then((m) => (encManifest = m)).catch((e) => { console.warn('encounters manifest', e); return null; });
  // --- the Smithy's way in: a lever on the sword's boulder opens a heat portal beside it (src/smithy/gate.js)
  const smSounds = smithySounds(() => ctx.audio);
  const gate = buildGate({ scene, sword, collision, quality, sounds: smSounds, time: U.time, hubFloor, ctx });
  for (const root of [heart.group, eye.group, flock.root]) {
    if (root) root.userData.collisionManaged = true;
  }
  const hubRealm = scene.children.filter((o) => !o.isLight && o !== sky);
  const hubGeometry = hubRealm.filter(o => o !== cavernHolder);
  // --- the cemetery, where you arrive (dropped once you are underground)
  let cemetery = intro ? buildCemetery({ scene, quality, collision }) : null;
  const cemBg = new THREE.Color(0.3, 0.32, 0.32), caveBg = new THREE.Color(0x120c08);
  // the gallery, the jungle and the story realm + Works are built up front on desktop; phones build
  // each one only when you approach its portal (see ensureGallery / ensureJungle / ensureStory)
  let gallery = null, jungle = null, swarm = null, stalker = null, jAudio = null;
  const ensureGallery = () => { if (gallery) return gallery; gallery = buildGallery({ scene, mats, quality, collision, photos }); gallery.root.visible = realm === 'gallery'; return gallery; };
  const ensureJungle = () => {
    if (jungle) return jungle;
    jungle = buildJungle({ scene, mats, quality, collision }); jungle.root.visible = realm === 'jungle';
    swarm = new LeafSwarm(scene, Math.round(260 * quality.detail));
    stalker = new Stalker(scene, jungle);
    if (jAudio) { stalker.sounds = jAudio; stalker.onRush = () => { player.shake = 0.5; }; }
    return jungle;
  };
  let enc = null, smithy = null, garden = null;
  const gardenBg = new THREE.Color(0xe5ddc8), gardenFog = new THREE.Color(0xc4c6b4);
  const smithyBg = new THREE.Color(0x1a1420), smithyFog = new THREE.Color(0x2a2230);
  const ensureEnc = () => {
    if (enc || !encManifest) return enc;
    enc = buildEncounters({ scene, quality, collision, audio: ctx.audio, renderer, post: ctx.post, lights: { moon, hemi, rimLight }, camera, manifest: encManifest, mats, notes });
    fun?.physics.registerScenery(enc.root, 'encounters');
    enc.onExit = () => encOut(); enc.setActive(realm === 'encounters');
    return enc;
  };
  let realm = cemetery ? 'cemetery' : 'hub';
  if (!lazy) { ensureGallery(); await new Promise((r) => setTimeout(r, 0)); ensureJungle(); }
  const hubBg = scene.background, hubFog = scene.fog.color.clone();
  const jungleBg = new THREE.Color(0x020503), jungleFog = new THREE.Color(0x0a160c);
  const moonHome = moon.position.clone();
  // the cave and the cemetery are lit for a fixed exposure (1.5) on every tier; the rest of the world keeps
  // whatever the renderer had (each realm saves/restores its own), so this holds and gives it back
  let expHeld = null; const AREA_EXP = 1.5;
  let gardenShadow = null;
  const holdExp = (on) => {
    if (on && expHeld === null) { expHeld = renderer.toneMappingExposure; renderer.toneMappingExposure = AREA_EXP; }
    else if (!on && expHeld !== null) { renderer.toneMappingExposure = expHeld; expHeld = null; }
  };
  let fun = null; // FUN:core — assigned in the marked block after player/fp/transitions exist
  const setRealm = (r, { build = true } = {}) => {
    diag.noteTransition(realm, r); // (two numbers per realm change, for the leak check)
    holdExp(false); // (before any realm saves the renderer's settings)
    if (gardenShadow !== null && r !== 'garden') { moon.castShadow = gardenShadow; gardenShadow = null; }
    if (r === 'hub' && build && !cavern.done) cavern.finish(); // (normally long since grown, during the cemetery)
    realm = r; collision.setRealm(r); player.noRun = r === 'cemetery'; player.speedCap = r === 'cemetery' ? CEM_WALK : 0; const h = r === 'hub', jg = r === 'jungle', st = r === 'story', wk = r === 'works', cm = r === 'cemetery', sm = r === 'smithy', gd = r === 'garden';
    hubRealm.forEach((o) => (o.visible = h)); if (gallery) gallery.root.visible = r === 'gallery'; if (jungle) jungle.root.visible = jg;
    if (cemetery) cemetery.root.visible = cm;
    sky.visible = !jg && !st && !wk && !cm && !sm && !gd && r !== 'encounters'; scene.background = jg ? jungleBg : cm ? cemBg : sm ? smithyBg : gd ? gardenBg : hubBg; scene.fog.color.copy(jg ? jungleFog : cm ? cemBg : sm ? smithyFog : gd ? gardenFog : hubFog);
    hubAir = null; // (the cave / the below: chosen per frame)
    // in the jungle the "moon" is a green-gold sun far above the canopy; the canopy cuts it into dapples
    if (jg) { moon.position.copy(jungle.center).add(new THREE.Vector3(18, 70, -22)); moon.target.position.copy(jungle.center); moon.color.set(0xd8ffb0); }
    else { moon.position.copy(moonHome); moon.target.position.set(0, 0, 0); moon.color.set(0xa8c4ff); }
    moon.target.updateMatrixWorld();
    moon.intensity = h ? 0.55 : jg ? 1.25 : 0; rimLight.intensity = h ? 0.35 : jg ? 0.0 : 0.05; hemi.intensity = h ? 0.3 : jg ? 0.22 : 0.16;
    hemi.color.set(jg ? 0x4a7a4a : 0x3a4a5e); hemi.groundColor.set(jg ? 0x0a1206 : 0x1c0c12);
    if (cm) { moon.intensity = 0.5; moon.color.set(0xe8eef0); rimLight.intensity = 0; hemi.intensity = 1.15; hemi.color.set(0xc8d2d4); hemi.groundColor.set(0x3a4a2c); }
    if (sm) { moon.intensity = 0.34; moon.color.set(0xa898d8); rimLight.intensity = 0.08; hemi.intensity = 0.98; hemi.color.set(0x9c8ea6); hemi.groundColor.set(0x4a3422); } // dusk in the post oaks (a warmer bounce off the dirt, so the benches read)
    if (gd) {
      moon.position.copy(garden.root.position).add(garden.sunOffset); moon.target.position.copy(garden.root.position);
      moon.target.updateMatrixWorld(); moon.color.set(0xfff0d9); moon.intensity = 1.68;
      gardenShadow ??= moon.castShadow; moon.castShadow = false;
      hemi.color.set(0xf2f4ed); hemi.groundColor.set(0x929897); hemi.intensity = 1.68;
      rimLight.intensity = 0;
    }
    if (h) applyHubAir(true);
    if (!jg) FOLIAGE.uRustle.value.forEach((v) => (v.w = 0));
    // deactivate first, then activate (each realm saves and restores the shared renderer settings)
    if (!st) story?.setActive(false); if (!wk) works?.setActive(false); if (!sm) smithy?.setActive(false);
    if (st) story?.setActive(true); if (wk) works?.setActive(true); if (sm) smithy?.setActive(true);
    enc?.setActive(r === 'encounters');
    garden?.setActive(gd);
    fp?.setRealm(r);
    collision.wallShift = storyStyle?.wallShift?.(r) ?? null; // walls that bulge push you back where they bulge
    holdExp(cm || sm || gd || (h && !inBelowOrOpen()));
    fun?.onRealm?.(r);
  };
  // the hub's air: warm and close in the cave, the old cold dark in the place below the gullet
  let hubAir = null;
  const applyHubAir = (force = false) => {
    const open = inBelowOrOpen();
    const want = open ? 'open' : 'cave';
    if (!force && want === hubAir) return; hubAir = want;
    if (!force) holdExp(!open);
    below.root.visible = open; sky.visible = open; eye.group.visible = open;
    if (open) { scene.background = hubBg; scene.fog.color.copy(hubFog); moon.intensity = 0.55; moon.color.set(0xa8c4ff); rimLight.intensity = 0.35; hemi.intensity = 0.3; hemi.color.set(0x3a4a5e); hemi.groundColor.set(0x1c0c12); moon.castShadow = !!quality.shadows; }
    else { scene.background = caveBg; scene.fog.color.copy(caveBg); moon.intensity = 0.14; moon.color.set(0xffc890); rimLight.intensity = 0; hemi.intensity = 0.5; hemi.color.set(0x8a6a50); hemi.groundColor.set(0x2a1a10); moon.castShadow = false; }
  };
  // the far end of the throat, the swallow and the fold see out into the old dark (and the place below)
  const inBelowOrOpen = () => !!ctx.player && (ctx.player.position.y < -60 || (ctx.player.position.z < -24 && Math.abs(ctx.player.position.x) < 12) || ['swallow', 'fold'].includes(ctx.transitions?.active?.name));
  let story = null, works = null, fp = null;
  const cubeStand = (() => {
    const b = shrine.group.position, d = new THREE.Vector3(SPOTS.cubeStandToward[0] - b.x, 0, SPOTS.cubeStandToward[1] - b.z).normalize();
    const p = b.clone().addScaledVector(d, 5.6); p.y = hubFloor(p.x, p.z) ?? 0; return p;
  })();

  // model registry slots (GLB overrides)
  registerSlot('sword', sword.swordG);
  registerSlot('heart', heart.group, [heart.body, heart.vessels]);
  for (const { rig } of hubCast.residents) registerSlot('character:hub:' + rig.study.name.toLowerCase(), rig.root, [rig.mesh]);
  flock.creatures.forEach((c) => registerSlot('creature:' + c.name, c.body));
  
  // --- player, audio, post, transitions
  const player = new Player(camera, collision, canvas);
  ctx.player = player;
  if (cemetery) player.teleport(cemetery.spawn.clone(), cemetery.spawnYaw, 0.02); else player.teleport(L.spawn.clone(), L.spawnYaw, 0.1);
  // your own body: a sculpted hand in view, the rest of you when you look down (src/player/fpBody.js)
  scene.add(camera); // (the hand rides the camera)
  fp = new FirstPersonBody({ scene, camera, player, quality }); fp.setRealm(realm);
  fp.onImpact = (style, contact) => ctx.audio?.touch(style, contact === 'action' ? 1 : 0.5); // a soft skin hit / a tiny tap (quieter on plain surfaces)
  const audio = new AudioEngine({ voices: quality.voices }); ctx.audio = audio;
  jAudio = new JungleAudio(audio);
  if (stalker) { stalker.sounds = jAudio; stalker.onRush = () => { player.shake = 0.5; }; }
  const voice = new Voice(audio, { textEl: voiceText });
  const music = audio.music = new Music(audio); // the soundtrack, heard everywhere
  const post = createPost(renderer, scene, camera, quality); ctx.post = post;
  post.setSize(innerWidth, innerHeight, pr);
  const transitions = new Transitions({ camera, player, post, audio, sky, below, heart }); ctx.transitions = transitions;
  const caveAudio = new CaveAudio(audio);
  // the arrival: the trip, the fall, the cave (src/world/arrival.js)
  let arrival;
  const startArrival = () => createArrival({
    camera, player, transitions, post, cemetery, cavern, engine: audio, sounds: caveAudio,
    setRealm: (r) => { setRealm(r); cemetery = null; }, // (the arrival disposes of the cemetery itself)
    onFirstMove: () => { growCave = true; },
    onLanded: () => { if (entered) toadNav.show(); },
  });
  if (cemetery) arrival = startArrival();
  let growCave = false;
  // --- the story realm: Keatland Reception (Parts Two and Three), far away in the same scene
  let storyStyle = null;
  const ensureStory = () => {
    if (story) return story;
    story = buildStory({ scene, renderer, post, mats, quality, collision, audio, voice, lights: { moon, hemi, rimLight } });
    story.setActive(false); story.root.visible = false;
    registerSlot('character:moss', story.exterior.moss.group, [story.exterior.moss.body]);
    story.exterior.moss.onFlinch = () => ctx.audio?.grunt(0.9, 1);
    registerSlot('character:keatenReception', story.live.keaten.group, [story.live.keaten.body]);
    registerSlot('character:keatenHR', story.reception.keaten.group, [story.reception.keaten.body]);
    registerSlot('character:keatenBackrooms', story.back.keaten.group, [story.back.keaten.body]);
    registerSlot('character:dale', story.dale.fig.group, [story.dale.fig.body]);
    // --- the Catecholamine Works: through the steel door in the Backrooms (story Parts Four to Six)
    works = buildWorks({ scene, renderer, post, quality, collision, audio, lights: { moon, hemi, rimLight }, captionSurface:story.live.captionSurface });
    works.setActive(false); works.root.visible = false;
    // the story realm's art direction (toon shading, rims, alive props, eyes, speaker critters)
    { const F = works.factory; mergeStaticHall(F?.group, [F?.barricade, F?.wheel, F?.gauge, ...(F?.plates || []).map((p) => p.m)]); }
    storyStyle = restyleStory({ scene, story, works, collision, quality, keep: lazy ? Object.values(mats).filter((m) => m?.isMaterial) : [] });
    mergeStaticHall(story.reception?.group, [], 'story:reception-batch');
    mergeStaticHall(story.back?.group, [], 'story:backrooms-batch');
    fun?.physics.registerScenery(story.root, 'story');
    fun?.physics.registerScenery(works.root, 'works');
    for (const zone of [story, works]) {
      const surfaces = [];
      zone.root.traverse(o => {
        const actor = o.actor;
        if (!actor) return;
        surfaces.push(inhabitantSurface(o, {
          head: actor.head, crown: actor.rig ? actor.rig.study.head[1] * 1.5 : 0.22,
          radius: 0.34, standRadius: 0.22,
          onRide: actor === story.dale.fig ? () => story.dale.ridden() : undefined,
        }));
      });
      const id = zone === story ? 'story' : 'works';
      collision.addDynamic(() => collision.geometry.realm === id ? surfaces.map(read => read()).filter(Boolean) : []);
    }
    registerSlot('character:keatenWorks', works.cast.keaten.fig.group, [works.cast.keaten.fig.body]);
    registerSlot('character:daleWorks', works.cast.dale.fig.group, [works.cast.dale.fig.body]);
    registerSlot('character:worker', works.cast.worker.fig.group, [works.cast.worker.fig.body]);
    registerSlot('prop:drainStopper', works.factory.plug);
    registerSlot('prop:cjpPanel', works.factory.cjp);
    if (lazy) applyOverrides('./');
    return story;
  };
  registerSlot('story:car', entrance.car);
  if (!lazy) { await new Promise((r) => setTimeout(r, 0)); ensureStory(); }
  await encManifestP; if (!lazy) { await new Promise((r) => setTimeout(r, 0)); ensureEnc(); }
  loadManifest('./').then(() => applyOverrides('./'));

  heart.onBeat = () => audio.heartbeat(0.7 + heart.excite);
  ctx.onSwordBurst = (attempts) => {
    audio.swordBurst(); player.shake = 0.9; heart.excite = 1; eye.wake(1); ctx.swordShock = 2.5;
    flock.startle(sword.base.clone().setY(2)); post.uniforms.uFlash.value = 0.12;
  };
  const cubeDist = () => { const c = shrine.center(); return Math.hypot(player.position.x - c.x, player.position.z - c.z); };
  const portalIn = () => { ensureGallery(); transitions.portalIn({ cube: photoCube, gallery, setRealm }); };
  const portalOut = () => transitions.portalOut({ exitCube: gallery.exitCube, cube: photoCube, gallery, standAt: cubeStand, setRealm });
  const jungleIn = () => { ensureJungle(); transitions.jungleIn({ portal: hubPortal, jungle, swarm, setRealm }); };
  const jungleOut = () => transitions.jungleOut({ jungle, portal: hubPortal, swarm, setRealm });
  const storyIn = () => { ensureStory(); transitions.storyIn({ entrance, story, setRealm }); };
  const storyOut = () => transitions.storyOut({ entrance, setRealm });
  const worksIn = () => transitions.worksIn({ story, works, setRealm });
  const worksOut = () => transitions.worksOut({ story, works, setRealm });
  const encIn = () => { if (!ensureEnc()) return; logRide(transitions, { from: hubLog, to: enc.exitLog, toPos: enc.arrival, toYaw: enc.arrivalYaw, setRealm, realm: 'encounters', name: 'encIn' }); };
  const encOut = () => logRide(transitions, { from: enc.exitLog, to: hubLog, toPos: hubLogStand, toYaw: LOG_FACING + Math.PI, setRealm, realm: 'hub', name: 'encOut' });
  const depart = () => transitions.fadeTo({
    setRealm, realm: 'hub', pos: hubLogStand, yaw: LOG_FACING + Math.PI,
  });
  const ensureGarden = () => (garden ??= buildGarden({ scene, collision, quality, camera, audio }));
  const gardenIn = () => {
    if (transitions.busy) return;
    touchUI?.reset();
    transitions.fadeTo({
      prepare: ensureGarden,
      setRealm, realm: 'garden', pos: () => garden.arrival.pos, yaw: () => garden.arrival.yaw,
    });
  };
  const gardenOut = () => {
    touchUI?.reset();
    transitions.fadeTo({ setRealm, realm: 'hub', pos: L.spawn, yaw: L.spawnYaw });
  };
  const inLogMouth = (P) => { const l = P.local(player.position); return Math.abs(l.side) < 0.9 && l.along < 0.6 && l.along > -1.2; };
  const nearPortal = (P, d) => { const l = P.local(player.position); return Math.abs(l.side) < 3 && l.along > -1 && l.along < d; };
  const throughPortal = (P) => { const l = P.local(player.position); return Math.abs(l.side) < 1.6 && l.along < 0.9 && l.along > -0.6; };
  const throughBigWaters = (P) => { const l = P.local(player.position); return Math.abs(l.side) < 0.85 && l.along < 0.55 && l.along > -0.6; };
  let leavingToBigWaters = false;
  const bigWatersIn = () => {
    if (transitions.busy || leavingToBigWaters) return;
    leavingToBigWaters = true;
    touchUI?.reset();
    if (document.pointerLockElement) document.exitPointerLock?.();
    if (!playtest) {
      writeSession({ realm: 'hub', pos: { x: bigWatersPortal.stand.x, y: bigWatersPortal.stand.y, z: bigWatersPortal.stand.z }, yaw: bigWatersPortal.standYaw, pitch: 0, visited: [...new Set([...(loadSession()?.visited ?? []), ...visited, 'hub'])] });
    }
    const cam = camera, start = cam.position.clone(), startQ = cam.quaternion.clone();
    const target = bigWatersPortal.center.clone().add(new THREE.Vector3(0, 1.05, 0));
    const lookM = new THREE.Matrix4().lookAt(start, target, new THREE.Vector3(0, 1, 0));
    const lookQ = new THREE.Quaternion().setFromRotationMatrix(lookM);
    const fov0 = transitions.baseFov;
    player.enabled = false;
    audio?.whoosh?.(1.4, false);
    const fade = document.createElement('div');
    fade.style.cssText = 'position:fixed;inset:0;background:#14110e;opacity:0;pointer-events:none;z-index:9999;transition:opacity 0.25s ease;';
    document.body.appendChild(fade);
    transitions.active = {
      name: 'bigWatersIn', dur: 0.58,
      step: (t) => {
        const u = Math.min(1, t / 0.58), k = u * u * (3 - 2 * u);
        cam.position.lerpVectors(start, target, k * 0.85);
        cam.quaternion.slerpQuaternions(startQ, lookQ, Math.min(1, k * 1.4));
        cam.fov = fov0 + 14 * k; cam.updateProjectionMatrix();
        const P = post.uniforms;
        P.uWarp.value = 0.28 * k; P.uChroma.value = 0.008 * k; P.uFlash.value = Math.max(0, (u - 0.5) / 0.5) * 0.45;
        fade.style.opacity = String(Math.max(0, (u - 0.45) / 0.55));
      },
      end: () => { window.location.href = './big-waters/?from=hub'; },
    };
    transitions.t = 0;
  };
  const throughClockwild = (P) => { const l = P.local(player.position); return Math.abs(l.side) < 0.85 && l.along < 0.55 && l.along > -0.6; };
  let leavingToClockwild = false;
  const clockwildIn = () => {
    if (transitions.busy || leavingToClockwild) return;
    leavingToClockwild = true;
    touchUI?.reset();
    if (document.pointerLockElement) document.exitPointerLock?.();
    if (!playtest) {
      writeSession({ realm: 'hub', pos: { x: clockwildPortal.stand.x, y: clockwildPortal.stand.y, z: clockwildPortal.stand.z }, yaw: clockwildPortal.standYaw, pitch: 0, visited: [...new Set([...(loadSession()?.visited ?? []), ...visited, 'hub'])] });
    }
    const cam = camera, start = cam.position.clone(), startQ = cam.quaternion.clone();
    const target = clockwildPortal.center.clone().add(new THREE.Vector3(0, 1.05, 0));
    const lookM = new THREE.Matrix4().lookAt(start, target, new THREE.Vector3(0, 1, 0));
    const lookQ = new THREE.Quaternion().setFromRotationMatrix(lookM);
    const fov0 = transitions.baseFov;
    player.enabled = false;
    audio?.whoosh?.(1.4, false);
    const fade = document.createElement('div');
    fade.style.cssText = 'position:fixed;inset:0;background:#14110e;opacity:0;pointer-events:none;z-index:9999;transition:opacity 0.25s ease;';
    document.body.appendChild(fade);
    transitions.active = {
      name: 'clockwildIn', dur: 0.58,
      step: (t) => {
        const u = Math.min(1, t / 0.58), k = u * u * (3 - 2 * u);
        cam.position.lerpVectors(start, target, k * 0.85);
        cam.quaternion.slerpQuaternions(startQ, lookQ, Math.min(1, k * 1.4));
        cam.fov = fov0 + 14 * k; cam.updateProjectionMatrix();
        const P = post.uniforms;
        P.uWarp.value = 0.28 * k; P.uChroma.value = 0.008 * k; P.uFlash.value = Math.max(0, (u - 0.5) / 0.5) * 0.45;
        fade.style.opacity = String(Math.max(0, (u - 0.45) / 0.55));
      },
      end: () => { window.location.href = './clockwild/?from=hub'; },
    };
    transitions.t = 0;
  };
  let aimed = null;
  const openPost = (f) => {
    if (document.pointerLockElement) document.exitPointerLock();
    window.open(f.postUrl, '_blank', 'noopener,noreferrer');
  };
  photoCube.onTwist = (dur) => {
    if (realm !== 'hub') return;
    const c = shrine.center(), d = camera.position.distanceTo(c);
    audio.cubeTwist(c, dur, Math.min(1, 6 / Math.max(1, d)));
  };
  // One source of truth for "what would E do here": the hint text, the E key and the touch ring all use
  // it, so the word on screen always matches the action that runs.
  const STORY_TOUCH = { valet: 'poke', exit: 'poke', 'try door': 'poke', enter: 'poke' }; // the lectern bell and the doors
  const currentAction = () => {
    if (inventory.open || transitions.busy || !player.enabled || (fun && !fun.triggersOK())) return null; // FUN:escape (no E-portals from outside the map)
    const p = player.position;
    if (realm === 'garden') return garden.action(gardenOut);
    // touchStyle: how the hand touches it (fpBody.reach): 'poke' small things, 'slap' big things and
    // creatures, null = either, at random
    if (realm === 'encounters' && nearPortal(enc.departure.portal, 3.1)) return { label: 'return', travel: true, touchStyle: 'poke', run: depart };
    if (notes.has(JOURNAL)) {
      const specimens = realm === 'smithy'
        ? (fun.physics.world.holding ? [] : smithy.sightings()) : specimensHere();
      if (specimens.length) {
        const observation = specimenAction(specimens, camera, collision, (entry, fieldNote) => inventory.show('specimen', entry, fieldNote));
        if (observation) return observation;
      }
    }
    if (realm === 'gallery') { if (aimed) { const f = aimed; return { label: 'open', touchStyle: 'poke', run: () => openPost(f) }; } return gallery.nearExit(p) ? { label: 'return', travel: true, touchStyle: 'slap', run: portalOut } : null; }
    if (realm === 'story') {
      const label = story.hint(player);
      if (!label) return null;
      const travel = label === 'valet' || label === 'exit' || label === 'enter';
      if (!travel && label !== 'read dossier' && fun.physics.canGrab?.()) return null;
      const scene = /^(watch|resume|replay) /.test(label);
      return { label, travel, scene, touchStyle: STORY_TOUCH[label] ?? 'poke', run: () => {
        const result = story.interact(player, simTime);
        if (result === 'out') storyOut();
        else if (result === 'works') worksIn();
        else if (result === 'dossier') inventory.show('dossier', renderDossier);
      } };
    }
    if (realm === 'jungle') return nearPortal(jungle.exitPortal, 5) ? { label: 'return', travel: true, touchStyle: 'slap', run: jungleOut } : null;
    if (realm === 'encounters') return enc.action(player);
    if (realm === 'works') {
      const label = works.hint(player);
      if (!label) return null;
      const scene = /^(watch|resume|replay|continue) /.test(label);
      if (scene && fun.physics.canGrab?.()) return null;
      return { label, scene, travel:!scene, touchStyle:'poke', run:() => { if (works.interact(player,camera) === 'out') worksOut(); } };
    }
    if (realm === 'smithy') return smithy?.action(smithyOut) ?? null; // the crank, the grinder switch, the bell, the stock drum, the way back
    if (realm === 'cemetery') return null; // nothing to use up there (the hand still reaches: a slap, a poke)
    if (p.distanceTo(L.below.door) < 3.5) return { label: 'enter the garden', travel: true, touchStyle: 'poke', run: gardenIn };
    if (gate.near(p, 2.4)) return { label: 'enter', travel: true, touchStyle: 'slap', run: smithyIn }; // the heat portal, when it is open
    if (gate.aimed(camera)) return { label: 'pull', touchStyle: 'slap', run: () => { if (gate.pull() && gate.state.phase === 'pulling') ensureSmithy(); } }; // the lever
    if (sword.near) return { label: 'pull', touchStyle: 'poke', run: () => sword.interact() };
    if (entrance.near(p)) return { label: 'get in', travel: true, touchStyle: 'slap', run: storyIn }; // the stolen car
    if (cubeDist() < 6.5) return { label: 'enter', travel: true, touchStyle: 'slap', run: portalIn }; // the photo cube
    if (nearPortal(hubPortal, 5)) return { label: 'enter', travel: true, touchStyle: 'slap', run: jungleIn }; // the leaf portal
    if (nearPortal(bigWatersPortal, 3.0)) return { label: 'enter', travel: true, touchStyle: 'slap', run: bigWatersIn }; // Big Waters RV portal
    if (nearPortal(clockwildPortal, 3.0)) return { label: 'enter', travel: true, touchStyle: 'slap', run: clockwildIn }; // Clockwild alpine-lake portal
    if (nearPortal(hubLog, 3.2)) return { label: 'crawl in', travel: true, touchStyle: 'slap', run: encIn }; // the mossy log
    return null;
  };
  let lastAction = null, lastActionT = -9, actionsFired = 0;
  let sceneButtonLabel = '';
  const mobileSceneLabel = () => {
    if (!touchMode || !entered || !player.enabled || inventory.open || transitions.busy || !fun.triggersOK()) return '';
    if (realm === 'story') return story.sceneHint(player);
    return realm === 'works' ? works.sceneHint(player) : '';
  };
  if (touchMode) sceneButton.addEventListener('click', () => {
    if (!sceneButtonLabel || mobileSceneLabel() !== sceneButtonLabel) return;
    if (!(realm === 'works' ? works.startScene(player,sceneButtonLabel,camera) : story.startScene(player,sceneButtonLabel))) return;
    actionsFired++;
    sceneButtonLabel = '';
    sceneButton.hidden = true;
  });
  // you can slap (or poke) anything: with nothing usable in reach the hand still goes out, at whatever is
  // in front of you - a slap at a wall or the floor, a poke at something small, either at thin air
  const gestureAt = () => {
    const hit = collision.probe(camera.position, camera.getWorldDirection(new THREE.Vector3()), 2.0); // about arm's length, plus the floor at your feet
    if (!hit) return { style: null, contact: null };
    return { style: hit.kind === 'obstacle' && hit.r < 0.45 ? 'poke' : 'slap', contact: hit.kind };
  };
  // cosmetic reactions to a slap: what is in front of the hand? Moss (outside the curb, in the story) grunts, hard-blinks and
  // grimaces; a hooded congregant in the cavern gets one slow, tender rest on the hood instead of the slap. Nothing else changes.
  const _rv = new THREE.Vector3(), _rd = new THREE.Vector3(), _rh = new THREE.Vector3();
  const rayNear = (p, r, reach) => { const o = camera.position; _rv.copy(p).sub(o); const t = _rv.dot(_rd); if (t < 0.15 || t > reach) return false; return _rv.addScaledVector(_rd, -t).length() < r; };
  const reactionAt = () => {
    if (!player.enabled) return null;
    camera.getWorldDirection(_rd);
    const moss = realm === 'story' ? story?.exterior?.moss : null;
    if (moss && rayNear(moss.head.getWorldPosition(_rh), 0.3, 2.4)) {
      return { kind: 'moss', pat: false, onSlap: () => { // he turns his face away from the hand: the head snaps to the side the hand came from
        const R = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), X = new THREE.Vector3(1, 0, 0).transformDirection(moss.group.matrixWorld);
        moss.flinch(Math.sign(-R.dot(X)) || 1); } };
    }
    { const b = fun.physics.reactionAt?.(_rd); if (b) return b; } // FUN:physics (a loose prop: poke / slap pushes it)
    if (realm === 'hub') {
      const { rig } = hubCast.photon;
      if (rayNear(rig.head.getWorldPosition(_rh),.31,2.4)) {
        return { kind:'photonlight', style:'poke', onHit:()=>hubCast.greetPhoton(player.position) };
      }
    }
    if (realm === 'hub') for (const c of flock.creatures) if (rayNear(c.headPos(_rh), 0.25 + 0.5 * c.spec.h, 2.5)) return { kind: 'gnome', pat: true, onSlap: () => c.pat(), at: (out) => { c.headPos(out); out.y += 0.16 * c.spec.h; return out; } }; // a forgiving cone: the hoods are small and low; at = the crown, so the palm can sit on it
    return null;
  };
  player.onInteract = () => {
    if (inventory.open || transitions.busy || !player.enabled) return;
    let a = currentAction();
    if (touchMode && a?.scene) { actionsFired++; a.run(); return; }
    const recentAction = lastAction && !lastAction.freshOnly && !(touchMode && lastAction.scene) && simTime - lastActionT < 0.45 ? lastAction : null;
    // FUN:physics: the main hand empty, the other hand holding (the tongs), nothing to use here: the other hand lets go of its work
    if (!a && !recentAction && !fun.physics.world.holding && fun.physics.letGo()) return;
    if (fp.busyReaching) return; // a second press while the hand is still going out: ignored (no double fire)
    // touch: the ring stays lit for a short grace after the action goes out of range; honour a tap in it
    a ??= recentAction;
    if (a) { fp.reach(a.label, a.touchStyle); actionsFired++; a.run(); return; }
    const g = gestureAt(), rt = reactionAt();
    // a reactive thing in front of you (Moss's face, a hooded congregant) is a slap by intent; nothing it does changes the world
    fp.reach('', rt ? rt.style ?? 'slap' : g.style, { contact: g.contact ?? (rt ? 'obstacle' : null), target: rt }); // a gesture, no action
  };
  let keyEHeld = false, keyERep = 0.4; // (a press that the hand's grab took is not seen here: physics stops it)
  addEventListener('keydown', (e) => { if (e.code === 'KeyE' && !e.repeat) keyEHeld = true; });
  addEventListener('keyup', (e) => { if (e.code === 'KeyE') keyEHeld = false; });
  addEventListener('blur', () => { keyEHeld = false; });
  canvas.addEventListener('mousedown', () => {
    if (!player.locked || transitions.busy) return;
    player.onInteract(); // a click is the same as E
  });

  const toadGo = (id) => {
    if (transitions.busy) return;
    const fade = (realm, prepare, pos, yaw, pitch = 0, after = null) => {
      touchUI?.reset();
      transitions.fadeTo({ prepare, after, setRealm, realm, pos, yaw, pitch });
    };
    if (id === 'hub') fade('hub', null, L.spawn, L.spawnYaw, 0.1);
    else if (id === 'gallery') fade('gallery', () => ensureGallery(), () => gallery.arrival.pos, () => gallery.arrival.yaw);
    else if (id === 'jungle') fade('jungle', () => ensureJungle(), () => jungle.arrival.pos, () => jungle.arrival.yaw);
    else if (id === 'story') fade('story', () => ensureStory(), () => story.arrival.pos, () => story.arrival.yaw, 0, () => story.reset());
    else if (id === 'encounters') fade('encounters', () => ensureEnc(), () => enc.arrival, () => enc.arrivalYaw);
  };
  const toadNav = new ToadNav({ quality, onTravel: toadGo });

  // --- enter
  let entered = false;
  let lastMossReaction = -10;
  const contactFigure = new THREE.Vector3();

  // --- FUN:core (We Have Fun Here). Lanes: src/fun/<move|physics|discover|escape>/index.js. Do not grow this block.
  fun = createFun({
    THREE, scene, camera, renderer, quality, player, collision, fp, transitions, post, audio, diag,
    realm: () => realm, inCavern: () => realm === 'hub' && hubAir === 'cave', entered: () => entered,
    spots: SPOTS,
    uiOpen: () => inventory.open,
    onDisturbance: (pos, force, zone) => {
      if (zone === 'hub') hubCast.disturb(pos, force);
      if (zone === 'story') {
        const moss = story?.exterior?.moss;
        if (moss && moss.group.getWorldPosition(contactFigure).distanceToSquared(pos) < Math.min(2.5, force * .23) ** 2
          && simTime - lastMossReaction > 1.35) {
          lastMossReaction = simTime;
          moss.flinch(Math.sign(pos.x - contactFigure.x) || 1);
        }
      }
    },
    buildScenery: (origin) => ({ hub: () => cavern.finish(), story: ensureStory, works: ensureStory, encounters: ensureEnc })[origin]?.(),
    travelHeld: () => {
      if (!currentAction()?.travel) return false;
      player.onInteract();
      return true;
    },
  });
  player.onTeleport = () => { lastAction = null; fun.onTeleport(); };
  fun.physics.registerScenery(story?.root, 'story');
  fun.physics.registerScenery(works?.root, 'works');
  fun.physics.registerScenery(enc?.root, 'encounters');
  // --- the Smithy (src/smithy/): built the first time the lever at the sword is pulled; in and out through the heat
  const ensureSmithy = () => {
    if (smithy) return smithy;
    smithy = buildSmithy({ scene, quality, collision, physics: fun.physics, camera, player, fp, audio: ctx.audio, sounds: smSounds, time: U.time });
    smithy.setActive(realm === 'smithy'); return smithy;
  };
  const smithyIn = () => {
    if (transitions.busy) return; ensureSmithy(); touchUI?.reset(); lastAction = null;
    heatRide(transitions, { name: 'smithyIn', from: { pos: gate.pos, normal: gate.normal }, to: { pos: smithy.portalPos }, toPos: smithy.arrival.pos, toYaw: smithy.arrival.yaw, setRealm, realm: 'smithy', sounds: smSounds });
  };
  const smithyOut = () => {
    if (transitions.busy || !smithy) return; touchUI?.reset(); lastAction = null;
    gate.forceOpen(); gate.state.t = gate.state.openFor - 6; // you come out of the stone's portal, and it closes behind you
    heatRide(transitions, { name: 'smithyOut', from: { pos: smithy.portalPos, normal: smithy.returnNormal }, to: { pos: gate.pos }, toPos: gate.standAt(), toYaw: gate.arrivalYaw, setRealm, realm: 'hub', sounds: smSounds });
  };

  const touchUI = touchMode ? new TouchControls({
    player,
    onInteract: () => player.onInteract(),
    canTravel: () => fun.physics.portable() && !!currentAction()?.travel,
    // FUN:physics: the X button grabs a prop at once (canGrab: nothing else is usable here), lifting the thumb drops it, a later tap on X while carrying also drops, the throw button tosses it
    onHold: () => !!fun.physics.holdStart?.(), onRelease: () => fun.physics.holdEnd?.(), holding: () => !!fun.physics.world.holding, offHolding: () => !!fun.physics.holdingOff?.(),
    canGrab: () => !!fun.physics.canGrab?.() && !currentAction(),
    toolAction: () => fun.physics.tools.action('right'),
    canThrow: () => {
      const world = fun.physics.world, body = world.holding;
      return !!body && !body.tool && !body.pinned && !world.braced(body);
    },
    onThrowStart: () => fun.physics.beginThrow(),
    onThrow: (charged) => charged ? fun.physics.finishThrow() : fun.physics.holdingTool() && fun.physics.useHeld(),
    onThrowCancel: () => fun.physics.cancelThrow(),
    canStrike: () => !!fun.physics.world.holding && !fun.physics.holdingTool() && !fun.physics.world.holding.pinned,
    onStrike: (mode) => fun.physics.useHeld(mode),
    onTurn: () => fun.physics.turnHeld?.('flip'), onAnchor: () => fun.physics.anchor(), canAnchor: () => fun.physics.canAnchor(), canTurn: () => !!fun.physics.canTurn?.(), // turn over what you carry (the tongs: roll the bar)
    onTap: (x, y) => { // tap a gallery photo to open it (in the smithy, with a tool in hand: use it)
      if (realm === 'smithy' && fun.physics.holdingTool?.() && !transitions.busy) { fun.physics.useHeld(); return; }
      if (realm !== 'gallery' || transitions.busy || !entered) return;
      const f = gallery.pickAt(camera, new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1));
      if (f) { fp.reach('open', 'poke'); openPost(f); }
    },
  }) : null;
  const specimensHere = () => {
    if (realm === 'encounters') return enc.specimens;
    if (realm === 'hub') return hubSpecimens;
    if (realm === 'jungle') return jungle.specimens;
    if (realm === 'gallery') return gallery.specimens;
    if (realm === 'story') return story.specimens;
    if (realm === 'works') return works.specimens;
    return []; // Living sightings are supplied by their realm without changing actor visibility.
  };
  const inventory = new Inventory({
    notes, backpack: fun.physics.backpack,
    canOpen: () => entered && player.enabled && !transitions.busy,
    suspend: () => {
      const relock = player.locked;
      if (relock) document.exitPointerLock();
      fun.physics.cancelThrow();
      player.keys.clear();
      if (touchUI) { touchUI.reset(); touchUI.enabled = false; }
      lastAction = null;
      return relock;
    },
    resume: (relock) => {
      player.keys.clear();
      if (touchUI) touchUI.enabled = entered;
      if (relock) canvas.requestPointerLock?.()?.catch?.(() => {});
    },
  });
  inventory.entries = [...(encManifest?.entries ?? []), ...FUNGI, ...BATCH2, ...BATCH3, ...BATCH4, ...NATIVE_SPECIES];

  const hubArrival = { pos: L.spawn, yaw: L.spawnYaw, pitch: .1 };
  const destination = {
    hub: () => hubArrival,
    cemetery: () => {
      if (!cemetery) {
        cemetery = buildCemetery({ scene, quality, collision });
        arrival = startArrival();
      }
      return { pos: cemetery.spawn, yaw: cemetery.spawnYaw, pitch: .02 };
    },
    gallery: () => ensureGallery().arrival,
    jungle: () => ensureJungle().arrival,
    story: () => ensureStory().arrival,
    works: () => { ensureStory(); return works.arrival; },
    encounters: () => ensureEnc() && { pos: enc.arrival, yaw: enc.arrivalYaw },
    smithy: () => ensureSmithy().arrival,
    garden: () => ensureGarden().arrival,
  };
  function loadRealmGeometry() {
    const roots = realm === 'hub' ? hubGeometry : [({ cemetery, gallery, jungle, story, works, encounters: enc, smithy })[realm]?.root];
    for (const root of roots) collision.addGeometry(root, realm);
    if (realm === 'hub' && cavern.done) collision.addGeometry(cavern.result.root, realm);
  }
  function arrive(id, restore = null, revisit = null) {
    const base = destination[id]();
    if (!base) {
      arrive('hub');
      return false;
    }
    setRealm(id);
    loadRealmGeometry();
    const encounter = restore?.encounter;
    const narrative = id === 'works' ? works : id === 'story' ? story : null;
    const staged = playtest && checkpoint && narrative?.seekCheckpoint(
      ...(id === 'story' ? checkpoint.split('.', 2) : [checkpoint]));
    if (id === 'works') {
      const shortcut = playtest && checkpoint?.split('.')[0];
      const arrivingScene = revisit ?? ({ accumulation:'accumulation', 'part-five-a':'partFive', jettison:'jettison', 'rock-bottom':'rockBottom' })[shortcut]
        ?? (['partFive','jettison','rockBottom'].includes(encounter) ? encounter : undefined);
      works.start({ scene:arrivingScene, playtest });
    }
    const targetScene = revisit ?? encounter;
    const mark = staged || (targetScene && narrative?.checkpointArrival(targetScene, { revisit: !!revisit }));
    const savedPos = restore?.pos;
    const inRealm = savedPos && Math.hypot(savedPos.x - base.pos.x, savedPos.z - base.pos.z) < REALMS[id];
    // Preserve a pose close enough to resume the interrupted beat in place.
    // A player who wandered away during dialogue resumes at its staging mark.
    const exact = inRealm && (!encounter || (mark && savedPos.distanceTo(mark.pos) < (id === 'works' ? 6 : 1.8))) ? savedPos : null;
    const aim = mark || base;
    const pos = restorePosition(collision, exact, aim.pos) ??
      (mark && restorePosition(collision, null, base.pos));
    if (!pos && id !== 'hub') {
      arrive('hub');
      return false;
    }
    if (id === 'cemetery' && restore) arrival.restore(restore.arrival);
    player.teleport(pos ?? base.pos, exact ? restore.yaw : aim.yaw, exact ? restore.pitch : aim.pitch ?? 0, { grounded: !!pos });
    return !playtest || !checkpoint || !!staged;
  }

  let lastSession;
  function savePlayer() {
    if (playtest || !entered || window.__keatland?.freeCam || (transitions.busy && transitions.t > 0)) return;
    visited.add(realm);
    const pos = safePosition(collision, player.position);
    if (!pos) return;
    const encounter = realm === 'story' ? story.runningScene : realm === 'works' ? works.savedScene : undefined;
    const record = {
      realm, pos, yaw: player.yaw, pitch: player.pitch, encounter,
      visited: [...new Set([...(loadSession()?.visited ?? []), ...visited])],
      arrival: realm === 'cemetery' ? arrival.snapshot() : undefined,
    };
    const serialized = JSON.stringify(record);
    if (serialized !== lastSession) {
      writeSession(record);
      lastSession = serialized;
    }
  }

  const enter = (event) => {
    if (entered || enterEl.classList.contains('loading')) return;
    const selection = returning ? event.target.closest('button[data-arrival]')?.dataset : null;
    const choice = selection?.arrival;
    if (returning && !choice) return;
    if (choice === 'revisit') return;
    const experience = choice === 'experience' && revisits.get(selection.experience);
    if (choice === 'experience' && !experience) return;
    audio.start(); // inside the gesture: unlocks audio on iOS
    music.start(); // the soundtrack fades in (play() must start inside the gesture on iOS)
    if (touchMode) {
      if (touchUI) touchUI.enabled = true;
      const de = document.documentElement; (de.requestFullscreen || de.webkitRequestFullscreen)?.call(de, { navigationUI: 'hide' })?.catch?.(() => {});
    } else canvas.requestPointerLock?.()?.catch?.(() => {});
    if (choice === 'continue') {
      const latest = loadSession() ?? saved;
      arrive(latest?.realm ?? 'hub', latest);
    } else if (experience) arrive(experience.realm, null, experience.scene);
    else if (choice) arrive(choice);
    entered = true;
    enterEl.classList.add('gone');
    enterEl.inert = true;
    player.enabled = true;
    if (realm !== 'cemetery') toadNav.show();
    if (playtest && realm === 'works' && /^(accumulation|part-five-a|jettison|rock-bottom)(?:\.|$)/.test(checkpoint) && !checkpoint.endsWith('.complete')) {
      works.startScene(player, works.sceneHint(player), camera);
    }
    savePlayer();
  };
  enterEl.addEventListener('click', enter);
  if (touchMode) document.addEventListener('touchend', () => { if (audio.started) { audio.start(); music.start(); } }, { passive: true }); // re-resume after iOS interruptions
  canvas.addEventListener('click', () => { if (entered) { if (!audio.started) { audio.start(); music.start(); } if (!touchMode && !player.locked) canvas.requestPointerLock?.(); } });

  const onResize = () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); post.setSize(innerWidth, innerHeight, pr);
    toadNav.resize();
  };
  // do not touchUI.reset() here: iPhone Safari fires visualViewport resize when its toolbar shows or hides,
  // which used to wipe the grab press and leave the prop stuck in your hand. Only a real orientation change
  // (and hiding the tab) should drop every touch.
  addEventListener('resize', onResize);
  addEventListener('orientationchange', () => { onResize(); setTimeout(() => touchUI?.reset(), 120); });
  window.visualViewport?.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { touchUI?.reset(); player.keys.clear(); savePlayer(); }
  });
  addEventListener('pagehide', savePlayer);
  if (!playtest) setInterval(() => {
    if (!document.hidden) savePlayer();
  }, SAVE_INTERVAL * 1000);

  await texturesReady();
  // compile shaders up front (for both realms) to avoid hitches when looking around or crossing over
  if (gallery) { setRealm('gallery'); renderer.compile(scene, camera); }
  if (jungle) { setRealm('jungle'); swarm.mesh.visible = true; renderer.compile(scene, camera); swarm.mesh.visible = false; }
  if (story) { setRealm('story'); renderer.compile(scene, camera); }
  if (enc) { setRealm('encounters'); renderer.compile(scene, camera); }
  if (works) { setRealm('works'); renderer.compile(scene, camera); }
  if (cemetery) {
    // compile the cave's programs with what exists of it now (the stone is grown later, same materials);
    // the cemetery is the starting realm
    setRealm('hub', { build: false }); renderer.compile(scene, camera);
    setRealm('cemetery'); renderer.compile(scene, camera);
  } else { setRealm('hub'); renderer.compile(scene, camera); }
  let targetAvailable = true;
  if (playtest) {
    const id = params.get('realm') ?? (/^(reception|risk|backrooms|sales)\./.test(checkpoint) ? 'story' : 'works');
    targetAvailable = Object.hasOwn(destination, id) && arrive(id);
  }
  enterEl.classList.remove('loading');
  if (returningFromBigWaters) {
    loadRealmGeometry();
    player.teleport(bigWatersPortal.stand.clone(), bigWatersPortal.standYaw, 0, { grounded: true });
    entered = true;
    enterEl.classList.add('gone');
    enterEl.inert = true;
    player.enabled = true;
    toadNav.show();
    if (touchUI) touchUI.enabled = true;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (_) {}
    savePlayer();
  } else if (returningFromClockwild) {
    loadRealmGeometry();
    player.teleport(clockwildPortal.stand.clone(), clockwildPortal.standYaw, 0, { grounded: true });
    entered = true;
    enterEl.classList.add('gone');
    enterEl.inert = true;
    player.enabled = true;
    toadNav.show();
    if (touchUI) touchUI.enabled = true;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (_) {}
    savePlayer();
  } else if (returning) {
    enterEl.classList.add('returning');
    revisits = showArrivalMenu(saved, visited);
    status.hidden = true;
  } else {
    const prompt = touchMode ? 'tap to enter' : 'click to enter';
    status.textContent = playtest ? (targetAvailable ? `temporary playtest · ${prompt}` : `destination unavailable · ${prompt}`) : prompt;
  }

  // --- simulation
  let simTime = 0;
  const fpsS = { frames: 0, acc: 0, fps: 0 };
  const inBelow = () => player.position.y < -60;
  function simulate(dt) {
    simTime += dt;
    const t = simTime;
    U.time.value = t;
    scene.fog.far = t;
    // thinner, darker air in the depths below the hub (camera-height driven)
    if (realm === 'jungle') scene.fog.near = 0.034;
    else if (realm === 'story') scene.fog.near = story.fogDensity;
    else if (realm === 'works') scene.fog.near = works.fogDensity;
    else if (realm === 'encounters') scene.fog.near = enc.fogDensity;
    else if (realm === 'cemetery') scene.fog.near = -0.085;
    else if (realm === 'smithy') scene.fog.near = 0.03;
    else if (realm === 'garden') scene.fog.near = -0.017;
    else if (hubAir === 'cave') scene.fog.near = 0.028;
    else { const b = THREE.MathUtils.smoothstep(-camera.position.y, 50, 110); scene.fog.near = THREE.MathUtils.lerp(0.015, 0.006, b); }
    if (quality.fogMul !== 1) scene.fog.near *= quality.fogMul; // phones: thicker air hides the shorter detail
    // phones: zones are no longer prebuilt while you are in the hub (the old trigger radii reached hub spawn,
    // so landing there built the Gallery, Story + Works and Encounters on the main thread and froze the hub).
    // Every portal transition builds its zone on demand behind its own fade / ride (portalIn, jungleIn, storyIn, encIn).
    if (realm === 'hub') applyHubAir();
    if (realm === 'cemetery') { arrival?.update(dt); cemetery?.update(camera); }
    if (growCave && !cavern.done) cavern.step(quality.mobile ? 4 : 6); // the cave grows a few ms a frame while you walk (and fall)
    playerUniform.value.copy(player.position);
    FOLIAGE.uPlayer.value.copy(player.position);
    if (entered) loadRealmGeometry();
    fun?.pre?.(dt);
    if (transitions.busy && transitions.t === 0) savePlayer();
    const travelled = transitions.update(dt);
    if (travelled && !transitions.busy) {
      loadRealmGeometry();
      savePlayer();
    }
    if (!travelled && !inventory.open && !window.__keatland?.freeCam) player.update(dt);
    inventory.refreshButton(entered);
    for (const specimen of specimensHere()) specimen.mesh.visible = notes.has(JOURNAL);
    heart.update(dt, t);
    if (cavern.done && realm === 'hub') cavern.result.update(dt, t);
    below.update(dt, t);
    photoCube.update(dt, t); shrine.update(dt, t); gallery?.update(dt, t);
    hubPortal.update(dt, t);
    entrance.update(dt, t);
    if (realm === 'story') story.update(dt, t, player, camera, { entered, busy: transitions.busy, reading: inventory.open });
    if (realm === 'works') works.update(dt, t, player, camera, { busy: !entered || transitions.busy, reading: inventory.open });
    enc?.update(dt, t, player, camera, { busy: transitions.busy });
    hubLog.update(dt, t);
    storyStyle?.update(dt, t, camera, realm);
    { const free = !entered || !!window.__keatland?.freeCam; fp.update(dt, { show: !free && (!transitions.busy || fp.reaching) && !inventory.open, bodyShow: !free && !transitions.busy }); } // the reach plays out, then the rig tucks away for the ride
    fun?.post?.(dt);
    cullStory(dt);
    let snap = null;
    if (realm === 'jungle') { jungle.update(dt, t, player.position); if (entered) snap = stalker.update(dt, t, player, camera); }
    { const v = player.vel ? Math.hypot(player.vel.x, player.vel.z) : 0; const inLeaves = realm === 'jungle' ? Math.min(1, jungle.coverAt(player.position.x, player.position.z)) : 0; jAudio.update(camera, { inJungle: realm === 'jungle', s: snap, playerRustle: Math.min(1, v / 4) * (0.3 + 0.7 * inLeaves) }); }
    if (entered && !transitions.busy && realm !== 'encounters' && realm !== 'cemetery' && realm !== 'smithy' && realm !== 'garden') {
      voice.update(t, realm, camera, { ambient: realm === 'works' ? !works.runningScene && !works.factory.alarm : realm !== 'story' || !(story?.live.riskDirector.running || story?.part3.running) });
    }
    flock.update(dt, t, ctx);
    if (realm === 'hub') { hubCast.update(dt); bigWatersPortal.update(dt, t, player.position); clockwildPortal.update(dt, t, player.position); }
    sword.update(dt, t, player.position);
    gate.update(dt); // (after the sword: it warms the stone's veins the sword has just set)
    if (realm === 'smithy') smithy?.update(dt, t);
    if (realm === 'garden') garden.update(dt, player);
    eye.update(dt, t, camera);
    whispers.update(dt, transitions.busy ? null : player.position);
    ctx.swordShock = Math.max(0, ctx.swordShock - dt);
    post.uniforms.uFlash.value = transitions.busy ? post.uniforms.uFlash.value : Math.max(0, post.uniforms.uFlash.value - dt * 0.3);
    sky.position.copy(camera.position);
    // triggers
    if (!inventory.open && !transitions.busy && player.enabled && fun.triggersOK()) {
      const p = player.position;
      if (realm === 'gallery') { if (gallery.touchingExit(p)) portalOut(); }
      else if (realm === 'jungle') { if (throughPortal(jungle.exitPortal)) jungleOut(); }
      else if (realm === 'story') { /* the way out is the lectern or the EXIT door (interact) */ }
      else if (realm === 'works') { /* return through the floor-level entrance */ }
      else if (realm === 'encounters') {
        if (throughPortal(enc.departure.portal)) depart();
        else if (enc.throughExit(p)) encOut();
      }
      else if (realm === 'cemetery') { /* the grave finds you (arrival.update) */ }
      else if (realm === 'smithy') { if (smithy.atReturn(p)) smithyOut(); }
      else if (realm === 'hub' && below.doorTrigger(p)) gardenIn();
      else if (realm === 'garden') { /* return through the marker at the arrival */ }
      else if (gate.inPortal(p)) smithyIn();
      else if (throughPortal(hubPortal)) jungleIn();
      else if (throughBigWaters(bigWatersPortal)) bigWatersIn();
      else if (throughClockwild(clockwildPortal)) clockwildIn();
      else if (inLogMouth(hubLog)) encIn();
      else if (entrance.near(p, 0.8)) storyIn();
      else if (p.z < L.mawTrigger && Math.abs(p.x) < 3.6 && p.y > -10) transitions.swallow();
      else if (cubeDist() < 1.9) portalIn();
    }
    aimed = realm === 'gallery' && !transitions.busy ? gallery.pick(camera) : null;
    const act = entered ? currentAction() : null;
    if (act) { lastAction = act; lastActionT = simTime; }
    const playLabel = mobileSceneLabel();
    if (playLabel !== sceneButtonLabel) {
      sceneButtonLabel = playLabel;
      sceneButton.hidden = !playLabel;
      if (playLabel) sceneButton.textContent = playLabel[0].toUpperCase() + playLabel.slice(1);
    }
    const actionHint = act?.label || (entered && fun.physics.hint?.()) || '';
    const storyGuide = !actionHint && entered && !inventory.open && !transitions.busy &&
      (realm === 'story' ? story.guide(player) : realm === 'works' && works.guide(player));
    const hint = actionHint || storyGuide;
    if (hint) hintText.textContent = hint;
    hintEl.classList.toggle('on', !!hint);
    hintEl.classList.toggle('story-guide', !!storyGuide);
    touchUI?.setAction(actionHint, dt, !!act?.repeat, fun.physics.charging(), fun.physics.chargeProgress());
    // hold E on something that keeps working while you hold it (the blower's crank): a stroke every 0.4 s (the phone's X does the same in touch.js)
    if (keyEHeld && act?.repeat && !touchMode) { keyERep -= dt; if (keyERep <= 0) { keyERep = 0.4; actionsFired++; act.run(); } } else keyERep = 0.4;
    const inStory = realm === 'story' || realm === 'works';
    const inWoods = realm === 'encounters' || realm === 'smithy' || realm === 'garden', inCem = realm === 'cemetery';
    const arriving = transitions.active?.name === 'arrival';
    music.update({ busy: transitions.busy && !arriving, soft: inCem });
    audio.update(camera, { ritual: inStory || inWoods || inCem ? 0 : U.ritual.value, below: inBelow() || realm === 'gallery', quiet: inStory || inWoods || inCem });
    caveAudio.update(camera, inCem ? 'cemetery' : realm === 'hub' && hubAir === 'cave' ? 'cave' : null);
    if (realm !== 'story') story?.sAudio.update(dt, { on: false });
    if (realm !== 'works') works?.wAudio.update(dt, { on: false });
    toadNav.update(dt, { realm, busy: transitions.busy });
  }

  // phones: distance culling in the story realm (the whole Reception / Backrooms / lot dressing is
  // otherwise drawn at once; fog hides the cut). Culled meshes move to layer 1, which the camera does
  // not render, so story code that toggles .visible is never fought.
  const cull = { list: null, t: 0, refresh: 0, v: new THREE.Vector3() };
  function cullStory(dt) {
    if (!quality.mobile || realm !== 'story' || !story) return;
    cull.t -= dt; cull.refresh -= dt; if (cull.t > 0) return; cull.t = 0.25;
    if (!cull.list || cull.refresh <= 0) {
      cull.refresh = 5; cull.list = [];
      story.root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.geometry) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); cull.list.push(o); } });
    }
    const c = camera.position, D2 = story.state?.zone === 'backrooms' ? 30 : 48;
    for (const o of cull.list) {
      const bs = o.geometry.boundingSphere; if (!bs) continue;
      cull.v.copy(bs.center).applyMatrix4(o.matrixWorld);
      const far = cull.v.distanceTo(c) - bs.radius * o.matrixWorld.getMaxScaleOnAxis() > D2;
      if (far) o.layers.set(1); else o.layers.set(0);
    }
  }

  // adaptive resolution (phones): step the render scale down while frames stay slower than ~33 ms,
  // and back up when there is headroom
  const ad = { acc: 0, n: 0, good: 0 };
  let prLock = false; // the diagnostics resolution slider holds the render scale while it is in use
  function adapt(rawDt) {
    if (!quality.adaptive || prLock || document.hidden || rawDt > 0.25) return;
    ad.acc += rawDt; ad.n++;
    if (ad.acc < 1.5) return;
    const avg = ad.acc / ad.n; ad.acc = 0; ad.n = 0;
    let next = pr;
    if (avg > 0.034) { next = Math.max(quality.minPixelRatio ?? 0.6, pr - 0.15); ad.good = 0; }
    else if (avg < 0.022) { if (++ad.good >= 3) { next = Math.min(prMax, pr + 0.1); ad.good = 0; } }
    else ad.good = 0;
    if (Math.abs(next - pr) > 1e-3) { pr = next; renderer.setPixelRatio(pr); post.setSize(innerWidth, innerHeight, pr); }
  }

  const clock = new THREE.Timer();
  let paused = false;
  function frame() {
    requestAnimationFrame(frame);
    clock.update(); const raw = clock.getDelta(), dt = Math.min(0.05, raw);
    if (paused) return;
    if (diag.on) diag.impl.frameStart(raw);
    simulate(dt);
    if (diag.on) diag.impl.preRender();
    renderer.info.reset();
    post.render(simTime);
    toadNav.render();
    if (diag.on) diag.impl.postRender();
    adapt(raw);
    fpsS.frames++; const now = performance.now(); if (!fpsS.t0) fpsS.t0 = now; if (now - fpsS.t0 > 1000) { fpsS.fps = fpsS.frames * 1000 / (now - fpsS.t0); fpsS.frames = 0; fpsS.t0 = now; }
  }
  // --- performance diagnostics (src/diagnostics/): what each environment holds, what ticks every frame,
  // and the systems its test toggles can pause. Nothing here runs per frame until the overlay is opened.
  {
    const rootOf = (o) => o?.root ?? o?.group ?? o?.mesh ?? null;
    diag.setContext({
      scene, camera, post, collision, realm: () => realm, navRenderer: toadNav.renderer,
      resolution: { get: () => pr, max: () => prMax, set: (v) => { pr = v; renderer.setPixelRatio(pr); post.setSize(innerWidth, innerHeight, pr); }, lock: (b) => { prLock = b; }, adaptive: !!quality.adaptive },
    });
    const env = (id, roots, loaded, label) => diag.registerEnvironment({ id, label: label ?? id, roots, loaded, active: () => realm === id });
    env('cemetery', () => [cemetery?.root], () => !!cemetery);
    env('hub', () => hubRealm, () => true, 'hub (the cave + the place below)');
    env('gallery', () => [gallery?.root], () => !!gallery);
    env('jungle', () => [jungle?.root, swarm?.mesh], () => !!jungle);
    env('story', () => [story?.root], () => !!story);
    env('works', () => [works?.root], () => !!works);
    env('encounters', () => [enc?.root], () => !!enc);
    env('smithy', () => [smithy?.root], () => !!smithy);
    env('garden', () => [garden?.root], () => !!garden);
    const sys = (id, envId, category, target, root = () => rootOf(target())) => diag.registerSystem({ id, env: envId, category, target, root });
    // the world's own animation (pausing these freezes the scenery, not you)
    sys('heart', 'hub', 'environment', () => heart, () => heart.group);
    sys('cavern', 'hub', 'environment', () => (cavern.done ? cavern.result : null), () => cavernHolder);
    sys('below', 'hub', 'environment', () => below);
    sys('photoCube', 'hub', 'environment', () => photoCube);
    sys('cubeShrine', 'hub', 'environment', () => shrine);
    sys('leafPortal', 'hub', 'environment', () => hubPortal);
    sys('motorsEntrance', 'hub', 'environment', () => entrance);
    sys('mossLog', 'hub', 'environment', () => hubLog);
    sys('sword', 'hub', 'environment', () => sword, () => sword.group);
    sys('skyEye', 'hub', 'environment', () => eye, () => eye.group);
    sys('whispers', 'hub', 'environment', () => whispers);
    sys('cemetery', 'cemetery', 'environment', () => cemetery);
    sys('gallery', 'gallery', 'environment', () => gallery);
    sys('jungle', 'jungle', 'environment', () => jungle);
    sys('story', 'story', 'environment', () => story);
    sys('storyStyle', 'story', 'environment', () => storyStyle, () => story?.root);
    sys('works', 'works', 'environment', () => works);
    sys('encounters', 'encounters', 'environment', () => enc);
    sys('smithy', 'smithy', 'environment', () => smithy);
    sys('smithyGate', 'hub', 'environment', () => gate, () => gate.lever);
    // characters (procedural rigs: Keatland has no AnimationMixers)
    sys('hubCast', 'hub', 'character', () => hubCast);
    sys('congregation', 'hub', 'character', () => flock, () => flock.creatures[0]?.root.parent ?? null);
    sys('stalker', 'jungle', 'character', () => stalker, () => stalker?.group);
    sys('moss', 'story', 'character', () => story?.exterior.moss, () => story?.exterior.moss.group);
    sys('keatenReception', 'story', 'character', () => story?.reception.keaten, () => story?.reception.keaten.group);
    sys('keatenBackrooms', 'story', 'character', () => story?.back.keaten, () => story?.back.keaten.group);
    sys('dale', 'story', 'character', () => story?.dale.fig, () => story?.dale.fig.group);
    for (const who of ['keaten', 'dale', 'worker']) sys('works:' + who, 'works', 'character', () => works?.cast?.[who]?.fig ?? null, () => works?.cast?.[who]?.fig?.group ?? null);
    // you, the sound and the nav row (never paused by the test toggles; timed only)
    sys('player', null, 'core', () => player, () => null); sys('fpBody', null, 'core', () => fp, () => null); sys('transitions', null, 'core', () => transitions, () => null);
    sys('audio', null, 'audio', () => audio, () => null); sys('music', null, 'audio', () => music, () => null); sys('caveAudio', null, 'audio', () => caveAudio, () => null);
    sys('jungleAudio', null, 'audio', () => jAudio, () => null); sys('voice', null, 'audio', () => voice, () => null); sys('toadNav', null, 'ui', () => toadNav, () => null);
    const figs = (list) => list.filter((c) => c && c.obj);
    diag.registerCharacters('hub', () => [...flock.creatures.map((c) => ({ name: c.name, obj: c.root })), ...hubCast.residents.map(({rig}) => ({ name: rig.study.displayName ?? rig.study.name, obj: rig.root }))]);
    diag.registerCharacters('jungle', () => figs([{ name: 'stalker', obj: stalker?.group }]));
    diag.registerCharacters('story', () => (story ? figs([{ name: 'moss', obj: story.exterior.moss.group }, { name: 'keaten (reception)', obj: story.live.keaten.group }, { name: 'keaten (HR)', obj: story.reception.keaten.group }, { name: 'keaten (backrooms)', obj: story.back.keaten.group }, { name: 'dale', obj: story.dale.fig.group }]) : []));
    diag.registerCharacters('works', () => (works?.cast ? figs(['keaten', 'dale', 'worker'].map((w) => ({ name: w, obj: works.cast[w]?.fig?.group }))) : []));
    diag.registerCharacters('encounters', () => (enc?.crits ?? []).map((c, i) => ({ name: c.e?.name ?? c.e?.id ?? 'critter ' + i, obj: c.mesh })));
    diag.registerParticles(() => [swarm?.mesh]);
    diag.registerAtmosphere(() => [sky, story?.sky, cemetery?.sky]);
    diag.registerTimeUniform(U.time);
    diag.registerToggle({ id: 'physics', label: 'physics / collision updates', available: () => true,
      note: 'moving colliders (the congregation) stop being collided with; static floors and walls stay, or you would fall out of the world',
      snapshot: () => collision.dynamic, apply: () => { collision.dynamic = []; }, restore: (s) => { collision.dynamic = s; } });
    diag.registerCounter('collision', () => ({ grounds: collision.grounds.length, obstacles: collision.obstacles.length, walls: collision.walls.length, dynamicProviders: collision.dynamic.length, dynamicBodies: collision.dynamic.reduce((n, d) => n + (d()?.length ?? 0), 0) }));
    diag.install({ touch: touchMode });
  }
  frame();

  // --- debug / automation hook (used by tools/shoot.mjs)
  window.__keatland = {
    music,
    get storyStyle() { return storyStyle; },
    ready: true, quality, slots: listSlots(),
    get fps() { return fpsS.fps; },
    get state() { return { pos: player.position.toArray(), yaw: player.yaw, pitch: player.pitch, phase: flock.phase, eye: eye.state, swordAttempts: sword.attempts, transition: transitions.active?.name ?? null, t: simTime, realm }; },
    enter() { if (!entered) { entered = true; enterEl.classList.add('gone'); player.enabled = true; if (realm !== 'cemetery') toadNav.show(); } if (touchUI) touchUI.enabled = true; },
    /** the arrival: { steps, threshold, later, state, tripAt } */
    get cemetery() { return arrival ? { ...arrival.S, built: cavern.done, present: !!cemetery } : null; },
    get cemeteryScene() { return cemetery; },
    trip() { return arrival?.trip(); },
    /** jump past the arrival: straight to standing up in the cave */
    skipCemetery() { if (realm !== 'cemetery') return false; cavern.finish(); const c = cemetery; setRealm('hub'); c?.dispose(); cemetery = null; arrival.S.state = 'done'; player.teleport(L.spawn.clone(), L.spawnYaw, 0.04); if (entered) toadNav.show(); return true; },
    get cavern() { return cavern.done ? cavern.result : null; }, get cavernDone() { return cavern.done; },
    /** viewpoints for tools/perf-hub.mjs: [x, z, yaw] */
    perfViews() { return [[0, 24, 0], [0, 10, 0], [-6, 0, 2.2], [-10, -7, 2.4], [12, 12, -2.4], [-13, 18, 0.9], [11, -6, -2.5], [0, -20, 0]]; },
    get hubCast() { return hubCast; },
    get flock() { return flock; }, reactionAt() { return reactionAt()?.kind ?? null; }, player, caveAudio, LSPAWN: L.spawn,
    // (a teleport also forgets the last action, so the interact grace can't fire a portal you just left)
    teleport(x, y, z, yaw = player.yaw, pitch = 0) { lastAction = null; player.teleport(new THREE.Vector3(x, y, z), yaw, pitch); },
    hubNow() { if (realm !== 'hub' && !transitions.active) setRealm('hub'); return realm; },
    look(yaw, pitch) { player.yaw = yaw; player.pitch = pitch; player.applyCamera(0); },
    advance(seconds, step = 1 / 30) { for (let s = 0; s < seconds; s += step) simulate(step); },
    setPhase(p) { flock.setPhase(p); },
    swordPull() { return sword.interact(); },
    get garden() { return garden; },
    swallow() { transitions.swallow(); }, fold() { transitions.fold(); },
    eyeWake() { eye.wake(1); },
    portal() { portalIn(); }, portalBack() { portalOut(); }, bigWatersPortal, bigWatersIn, clockwildPortal, clockwildIn,
    get story() { return story; }, entrance, storyIn() { storyIn(); }, storyOut() { storyOut(); },
    ensureZones() { ensureGallery(); ensureJungle(); ensureStory(); ensureEnc(); }, get built() { return { gallery: !!gallery, jungle: !!jungle, story: !!story, works: !!works, encounters: !!enc }; },
    get pixelRatio() { return pr; }, touchUI, get actionsFired() { return actionsFired; }, interact() { player.onInteract(); }, get action() { return currentAction()?.label ?? ''; },
    /** teleport inside the story realm, in its local coordinates (see src/story/layout.js) */
    get works() { return works; }, worksIn() { worksIn(); }, worksOut() { worksOut(); },
    inventory, notes, specimensHere,
    get enc() { return ensureEnc(); }, encIn() { encIn(); }, encOut() { encOut(); }, hubLog, hubLogStand,
    /** the Smithy: the lever + heat portal at the sword (gate), the realm (smithy), and a teleport in its local coords (src/smithy/layout.js) */
    gate, get smithy() { return smithy; }, ensureSmithy() { return ensureSmithy(); }, smithyIn() { smithyIn(); }, smithyOut() { smithyOut(); },
    leverPull() { if (gate.pull() && gate.state.phase === 'pulling') ensureSmithy(); return gate.state.phase; },
    smithyGo(x, z, yaw = 0, pitch = 0) { ensureSmithy(); if (realm !== 'smithy') setRealm('smithy'); lastAction = null; player.teleport(new THREE.Vector3(SMITHY_AT.x + x, SMITHY_AT.y, SMITHY_AT.z + z), yaw, pitch); },
    /** teleport inside the Encounters woods, local coords (src/zones/encounters/layout.js) */
    encGo(x, z, yaw = 0, pitch = 0) { ensureEnc(); if (realm !== 'encounters') setRealm('encounters'); player.teleport(new THREE.Vector3(900 + x, -300 + 4, z), yaw, pitch); },
    /** Teleport inside the Works in factory-local coordinates. */
    worksGo(x, z, yaw = 0, pitch = 0) { ensureStory(); if (realm !== 'works') { setRealm('works'); works.start(); } player.teleport(new THREE.Vector3(x, 0, z).add(WORKS_ORIGIN).setY(WORKS_ORIGIN.y + 4), yaw, pitch); },
    storyGo(x, z, yaw = 0, pitch = 0) { ensureStory(); if (realm !== 'story') { setRealm('story'); story.reset(); } player.teleport(new THREE.Vector3(x, 0, z).add(STORY_ORIGIN).setY(STORY_ORIGIN.y + 5), yaw, pitch); },
    get jungle() { return ensureJungle(); }, get stalker() { ensureJungle(); return stalker; }, voice, hubPortal, jungleIn() { jungleIn(); }, jungleOut() { jungleOut(); },
    voiceSay(say) { const l = say ? voice.lines.find((x) => x.say === say) : voice._pick(realm); voice.speak(l, camera); return l?.text; },
    stalkerState(s, dur) { stalker.setState(s, dur); },
    get realm() { return realm; }, setRealm, photoCube, get gallery() { return ensureGallery(); }, cubeStand, photos: photos.map((p) => ({ caption: p.caption, postUrl: p.postUrl, placeholder: p.placeholder })),
    cubeCenter() { return shrine.center().toArray(); },
    aimed() { return aimed ? { index: aimed.index, postUrl: aimed.postUrl } : null; },
    pause(v = true) { paused = v; clock.update(); },
    renderOnce() { renderer.info.reset(); post.render(simTime); toadNav.render(true); },
    setQuality(q) { if (PRESETS[q]) { const u = new URL(location.href); u.searchParams.set('q', q); location.href = u.toString(); } },
    info() { return renderer.info.render; },
    revealWhispers() { whispers.revealAll(); },
    swordBase() { return sword.base.toArray(); },
    get fp() { return fp; }, get fun() { return fun; },
    toadNav, toadGo,
    get collision() { return collision; },
    post,
    scene, camera, renderer, diag,
  };
}

boot().catch((e) => {
  console.error(e);
  status.textContent = 'something in the dark went wrong';
  enterEl.classList.remove('loading');
});
