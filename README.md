# Keatland 3D: the Hub (vertical slice)

A first-person, browser-based Three.js/WebGL slice of Keatland's central hub: a vast, ominous structure
hanging in the dark that is also alive. It breathes, has a heartbeat, a congregation, a sword
that does not want to come out of its stone, and a mouth that eats you.

```
npm install
npm run dev        # http://localhost:5173
npm run build      # static build in dist/ (relative base, so it works from any folder or file host)
npm run preview    # serve dist/
```

`dist/` is fully static (no server code). Open it through any static server, for example
`cd dist && python3 -m http.server 4180`. It cannot run from `file://` because textures and the model
manifest are fetched.

## Controls

| Input | Action |
| --- | --- |
| Click | enter (pointer lock, starts the audio) |
| Mouse | look |
| W A S D / arrows | move |
| Shift | run |
| Space | jump (hold: jump again on landing) |
| C (hold) | crouch (low rock crouches you, and lower rock drops you to a crawl, by itself) |
| push into it | climb onto anything whose top you can reach (mantle); squeeze through a gap a little too narrow |
| E | pull the sword; enter the photo cube; in the gallery, open the photo you are looking at (also left click) or return through the small cube; get into the stolen car; in the story realm: the valet lectern or the EXIT door (back to the hub), try the FREEDOMLAND door, knock on the Catecholamine Works |
| Esc | release the pointer |
| Touch (basic) | drag on the left half of the screen to move, on the right half to look; on the look side a quick flick up jumps (or stands you up), a flick down toggles crouch |

Things to try: walk a dozen steps across the cemetery; once underground, walk into the little
amphitheater while they chant; pull the sword on its ledge; walk over the bridge into the throat; at the
bottom of the stairs, go through the door; walk into the twisting photo cube in its pocket; get into the
maroon sedan in its stone alcove; crawl into the mossy log; step through the leaf curtain.

Once you have entered and are underground, a **directory of framed objects** sits along the top
of the screen (`src/ui/toadNav.js`): six small sculptures in weathered wooden frames, one per
place — a warm oil lamp for the cavern hub, the maroon sedan for Keatland Motors, a photo cube
for the gallery, a broad leaf for the jungle, a hollow mossy log for Encounters, and a folded letter for Letters. Hover, focus or
a first tap presents the object; a second tap travels there. The frames themselves have no
captions; a warm glow on the backing marks the place you are in. Opening the letter shows a
random Section I quote (on the letter itself, and also as a line of text) and does not travel; a
second tap draws a new one. In the Catecholamine Works, the Motors frame stays marked as "here"
(same arrival as the lot). In the Encounters woods, the log is marked as "here".
The directory is hidden in the cemetery and appears once you get up underground.

The door at the end of the floating stairs below the throat leads to the **Living Sculpture Garden**.
Step through it, or use the interaction control from the landing. In the garden, face the pale ring
behind the arrival point and interact to return to the hub landing.

## Arrival: the cemetery, the fall, and the cavern hub

You no longer start in the open-air hub. You arrive in a **small foggy country cemetery** (`src/world/cemetery.js`,
built at world x = -700): a wet, mown-ish lawn of instanced grass tufts with longer grass round the stones and
trees, sculpted weathered headstones (tablets, rounded and gothic tops, old slabs and flat markers, some with
flowers), a black iron bench with a wooden cross, an old plot of three stones under tall mossy firs, broad trees
further out, all fading to grey in dense pale fog. There is nothing to use up there: no directory, no portals, no
title (the dark entry card still unlocks audio and the pointer, it just has no "Keatland" on it any more).

**The trip.** Walk around freely; after a number of steps (first visit 11-14, chosen at random; later visits
5-7, remembered in `localStorage` key `keatland.fallen`) you trip on the next step that has room for a grave in
front of you (straight ahead, or up to about 35 degrees to the side if a stone is in the way). Running counts
a little more per metre. The ground opens (a 2.1 x 0.95 m grave, 1.9 m deep), you stumble, tumble in and land on
your back looking up past rough dirt walls and a green grass rim at blue sky and soft clouds; the light fades,
a thud in the dark, and you are lying on cold stone underground; you get up and the framed directory appears. The whole
ride is `src/world/arrival.js` (9.6 s; gentler, without roll or shake, under `prefers-reduced-motion`).

**The cavern hub** (`src/world/cavern/plan.js` + `build.js`) replaces the open-air hub at the origin, with the
same mechanics. It is one closed cave shell (surface nets over an analytic SDF: rooms, passages, shafts, columns,
proud strata shelves and flowstone curtains above head height), the walkable floor that matches collision,
carved stairs, a ribbed amphitheater, the bridge and the throat. All static stone is one mesh with the lamps,
daylight shafts and occlusion baked into vertex colours, plus a triplanar grain/strata/relief shader, so it is a
single draw call and no real-time lights. Dripstone (irregular lathed stalactites and stalagmites in clusters)
and fallen rock are instanced; small warm oil-lamp flames and candles in wall niches recede into the haze; thin
god-ray shafts fall through cracks in the roof. It is grown in small slices while you walk in the cemetery
(`cavern.step()`), finished at the moment of darkness if it is not done, and the cemetery is disposed of then.

| Portal / feature | Old hub (x, z) | Cavern (x, z) |
| --- | --- | --- |
| Where you get up (the garden returns here) | spawn (0, 25) | landing grotto (0, 25.2), shaft of daylight above |
| The ceremony (hooded figures, altar, heart) | ritual bowl (0, -3), heart overhead | small amphitheater (-14, -11), heart in the chimney above |
| Sword in the stone | (16.5, 9.5) | raised ledge up six steps (18.6, 8.6) |
| Photo cube (gallery) | (-14.5, 11) | cube pocket (-16.6, 13.6) |
| Stolen car (story) + KEATLAND MOTORS pylon | (-18.5, -13.5) | stone alcove (15.8, 20.9) |
| Leaf portal (jungle) | (21, -10) | leaf pocket (15.4, -13.1) |
| Mossy log (encounters) | (12, 19.5) | log pocket (-9.6, 22.3) |
| Bridge, throat / maw, gullet, below, door | z -27 to -55 | unchanged, reached by the north passage |
| The abyss (west balcony) | over the platform edge | open drop beyond the balcony (west, -44, 6) |

Every portal returns you to its own entrance underground. **The congregation** (`src/entities/creatures.js`) are
now five small hooded figures, 0.42-0.6 m tall (to the hood's point about 0.5-0.75 m): deep cowls with nothing
but black inside, toad hands out of the sleeves, toad feet under the hem. They potter about the tiers, gather,
chant with hands raised round the altar, process and bow; they never look at you. **Audio**
(`src/audio/caveAudio.js`): up top a low wind, wind in the fir needles and birds muffled by the fog (the song quieter); below,
a low cave resonance and dripping water; the chant comes from the amphitheater.

Tests: `node tools/test-cemetery.mjs [url] [shots dir] [desktop|mobile|all]` (arrival, trip in several
directions, running, later visits, reduced motion, landing, reachability of every entrance on foot, every
portal and its return, swallow/fold, the figures, underground shots on desktop and iPhone 13).
`node tools/perf-hub.mjs [url] both` reports draw calls/triangles for the cemetery and the cavern.
Add `?intro=0` to skip the cemetery (start underground, as the older tests do).

## Saved sessions and playtest links

The first visit opens in the graveyard. Returning visitors can continue from the named saved realm,
return to the hub, walk through the graveyard, or open Revisit Experiences. Revisit lists saved realm
visits and scenes the player has started. Its scene cards place the player at the current checkpoint
or replay point, where the usual scene interaction is available. Older saves contribute their last
realm and existing scene records. All options share the same inventory, journal and world progress.

Location and view save every four seconds, on portal travel, and on browser backgrounding or page exit
where supported. If the saved footing is blocked or missing, Continue searches nearby and then uses a
scene checkpoint or realm arrival.

Add these query strings to the Keatland URL for temporary playtests. Each page load starts with clean
playtest progress. Portal travel, discoveries and inventories work within that page until reload or close.

| Destination | Query |
| --- | --- |
| Catecholamine Works | `?realm=works` |
| Gantry introduction | `?realm=works&checkpoint=gantry` |
| Accumulation event | `?realm=works&checkpoint=accumulation` |
| Part Five A | `?realm=works&checkpoint=part-five-a` |
| Cathartic Jettison Protocol | `?realm=works&checkpoint=jettison` |
| Rock Bottom | `?realm=works&checkpoint=rock-bottom` |

Realm IDs are `cemetery`, `hub`, `gallery`, `jungle`, `story`, `works`, `encounters`, `smithy`, and `garden`.
For named story beats, use the scene and beat IDs together, such as
`?realm=story&checkpoint=backrooms.building-c`. The story scene IDs are `reception`, `risk`, `backrooms`,
and `sales`. For the Works, use `checkpoint=opening.line` or `checkpoint=accumulation.swimming`
to stage later beats. Story checkpoints can be started with the scene interaction.

Run `node tools/test-player-session.mjs [url]` with Playwright and Chromium installed to exercise the
session lifecycle in a mobile-sized browser. Run `node tools/test-arrival-menu.mjs [url]` to exercise the
arrival cards and discovery gating on desktop and touch.

## Boundary escapes (We Have Fun Here, 04)

A few places in the cavern give way if you work at them (`src/fun/escape/`: `logic.js` the rules, `index.js` the
places, the look and the rides; plugged in through the FUN:core block). Nothing on screen explains it.

| Where | How |
| --- | --- |
| The slot behind the hall's east column (column 10.9, 0.6; mouth 12.55, 2.3) | squeeze/crawl into it (movement lane, 0.35 s), or push straight in, blocked and unbroken, for 2.4 s |
| The crack behind the column in the cube pocket (column -17.5, 18.5; mouth -19.2, 16.85) | the same |
| The daylight shaft over the landing (0.5, 27.4); a 1.4 m rocky shelf at (0.5, 28.4) | get your feet 1.4 m up (jump + mantle onto the shelf, or a stack). Ordinary step-up cannot reach it |

A faint shudder starts after 0.6 s. Then a short ride shoves you through and you come out under the world (the
gaps) or over it (the shaft), on a scrap of grey grid floor with a ragged unloaded edge, magenta "missing texture"
tiles and placeholder boxes. The cave shell is single-sided, so from outside you see straight through it. After 14 s,
or a 6 m fall off the edge, or 30 m of wandering (also the contract watchdog: y < -40, 300 m, 25 s, NaN), the
retrieval ride (3.7 s) freezes and tears the picture, reels you up and backwards spinning into the dark, then drops
you from the roof onto the nearest safe floor (under the shaft, the spawn or the hall). Its `end` always teleports
you there. Portals are inert meanwhile (`fun.triggersOK()`); a portal, the directory or a realm change mid-escape
just drops it. Ordinary walking never gets out.

API (interfaces.md section 5): `fun.escape.addGap(...)`, `.state` ('in' | 'glitch'), `.retrieve(reason)`,
`.safeSpots`, `.force('slot' | 'crack' | 'shaft')`; `player.fun.glitch`.
Tests: `node tools/test-fun-escape.mjs` (node, no browser). Shots and an in-browser run (escape, fall catch,
timer, portal after): `PW_DIR=/tmp/pw node tools/shoot-escapes.mjs <url>?intro=0 <out dir> [desktop|mobile|both]`.

## Architecture

```
src/
  main.js                 bootstrap: renderer, lights, world assembly, simulation loop, triggers, debug hook
  core/
    noise.js              seeded simplex / fbm / ridged noise (JS) and GLSL_NOISE (kl_snoise, kl_fbm)
    quality.js            low / medium / high presets
  render/
    fog.js                replaces three's fog chunks: distance + analytic height fog + drifting banks
    post.js               EffectComposer: render -> NaN scrub -> UnrealBloom -> output -> finish pass
                          (warp, swirl, chromatic split, grade, vignette, film grain, flash, fade)
    effects.js            instanced cilia field shader, spore particles, distant blinking eyes
  materials/
    svgArt.js             SVG artwork generators (honeycomb, iris, sclera, sigils, rune bands, relief panels,
                          serpent silhouettes, checker)
    textures.js           SVG -> canvas -> texture, SVG -> normal map, tileable height/normal maps, text textures
    library.js            organicMaterial (MeshStandardMaterial + onBeforeCompile: breathing, sway,
                          pulsing world-space veins, fresnel rim, colour noise) and the shared material set
  geometry/
    sweep.js              sweep tubes along curves, displaced blobs
    generators.js         recursive tendril trees, vertebrae (+ instanced chains), helical pillars, teeth rings,
                          scattering on surfaces
    surfaces.js           radial platform surfaces, decals that conform to the floor, spherical shell patches
  world/
    layout.js             every important coordinate + analytic floor height functions (used for collision)
    cemetery.js           the arrival cemetery (lawn, sculpted stones, trees, bench, fog, the grave that opens)
    arrival.js            step counting, the trip, the fall, the look-up, waking underground
    cavern/plan.js        the cavern hub's plan: SDF of rock and air, floor/collision, where everything is
    cavern/build.js       the cavern hub's meshes (shell, floor, stairs, tiers, dripstone, lights), built in slices
    hub.js                (the old open-air hub; no longer built) platform, ribs, pillars, honeycomb lattice, crown, hanging spines, tendril forests,
                          colonnade relief slabs, bridge, the Dreamer's face/mouth, floor detail, debris
    below.js              gullet tunnel, floating stairs, landing, door
    distant.js            depth layers: far pillars, arches, vertebrae, hanging masses, drifting silhouettes
    sky.js                abyss shader (veils, glow from below, eye halo, stars)
    whispers.js           lines of text written into the world that write themselves in as you approach
    cubeShrine.js         the photo cube's cradle, rune ring, motes and light in the hub
    gallery.js            the gallery chamber inside the cube (frames, per-piece lighting, exit cube)
  entities/
    heart.js              the heart: lub-dub drives U.heartbeat (veins, light, audio)
    creatures.js          the congregation: wander / gather / chant / procession / bow, startle, shyness
    sword.js              sword in stone: proximity tremble, resisting pull, light burst, sparks
    skyEye.js             the eye in the sky: sleep / opening / wander / stare
    photoCube.js          self-twisting 3x3x3 photo cube (layer turns, unwind-to-solved, photo wipes)
  player/                 pointer-lock FPS controller, collision world (ground providers + cylinders)
  audio/audio.js          procedural WebAudio: drone, wind, spatial formant chant, heartbeat,
                          groans, sword strain/burst, whoosh, gulp. Starts on the first click.
  transitions/            swallow(): mouth -> gullet ride -> spat out above the stairs.
                          fadeTo(): the door at the foot of the floating stairs takes you into the garden.
                          storyIn()/storyOut(): the stolen car <-> the empty valet curb (story realm).
  audio/caveAudio.js      cemetery and cave ambience beds
  audio/music.js          the soundtrack: a small streamed playlist on the master (ducks under voices)
  audio/storyAudio.js     story realm sound: desert wind, fluorescent hum, hold music, grinder, crashes,
                          doors, Dale's babble, Yesterkeat's PA
  story/                  the Keatland Reception story realm (see "The story portal" below)
  data/storyLines.js      every word the story realm says (signs, Yesterkeat, Dale): edit freely
  assets/modelRegistry.js GLB/glTF slot registry
tools/
  shoot.mjs               headless verification + screenshots (19 named views) -> screenshots/
  walk.mjs                scripted walkthrough -> screenshots/walkthrough.mp4
  shoot-portal.mjs        portal verification shots (cube, transitions, gallery) -> screenshots/p*.png
  shoot-story.mjs         story portal shots (car, transition, lot, reception, backrooms, Dale) -> screenshots/s*.png
  fetch-instagram.mjs     refresh public/gallery/ from the public Instagram profile (no login)
  test-music.mjs          soundtrack: gesture start, playlist advance, ducking, survives portals, levels (RMS)
  test-cemetery.mjs       the arrival, the fall and the cavern hub end to end (+ screenshots)
  perf-hub.mjs            draw calls / triangles, cemetery and cavern, desktop and iPhone 13
  test-photos.mjs         photo uniqueness (cube stickers, gallery frames) + click/tap opens the post
  still.mjs, smoke.mjs    one-off render / smoke test helpers
```

Everything is procedural: no binary art ships with the slice except the fonts (Apache/OFL licences
in `public/fonts`). Shared uniforms in `library.js` (`U.time`, `U.heartbeat`, `U.ritual`, `U.ritualPos`)
let every material respond to the heart and the ritual.

Performance: repeated parts are `InstancedMesh` (vertebrae, ribs, hex lattice, cilia, teeth, shards,
fungus, debris) or merged into one geometry per material. Animation is in the shaders where possible.

## The soundtrack

A three-song playlist plays everywhere in the world: the hub, the gallery, the jungle, the story realm and
the Works (`src/audio/music.js`). `public/audio/keaten-01.mp3` (about 2:09, 192 kbps) is first, then
`public/audio/soundtrack.mp3` (about 1:57, 192 kbps), then `public/audio/keaten-02.mp3` (about 2:55,
176 kbps), then back to the start. It is not positional. It is
streamed through one `<audio>` element (nothing is decoded up front) into the WebAudio master gain, so it
follows the master level. It skips the shared reverb and compressor. It starts with the first click or tap
(the same gesture that unlocks audio) and fades in over 2.5 s. Portals never restart it: it dips 2.5 dB
during a transition, drops 6 dB under spoken lines (the forest voice, the PA), and pauses while the tab is
hidden. A failed load skips to the next track. To change the list, edit `TRACKS` in `music.js`. To change
how loud it sits, change `level` in `Music` (0.6 now; the song averages about 5 dB above the hub and gallery
ambience and about 17 dB above the quiet story realm).
`PW_DIR=<folder with playwright> node tools/test-music.mjs [desktop|mobile]` checks it.

## The Instagram portal (photo cube and gallery)

To the left of the entrance, a 3x3x3 twisty cube floats in a cradle of sinew fingers
(`entities/photoCube.js`, `world/cubeShrine.js`). Its stickers are photos from Instagram
@keaten.blank: all 54 stickers show 54 different photos (centre square crops packed into one atlas
texture, so the whole cube costs a single photo texture). It twists by itself: calm single turns,
frantic bursts, and every so often it unwinds its own history back to solved and wipes a batch of
stickers to new photos. One or two stickers also wipe every few seconds, always to a photo that is not
already on the cube, so the stickers stay distinct. Each turn makes a spatial clack.

Walk into the cube (or press E near it). It swells around you until one photo fills your sight. You
come out of that same photo, hanging on the wall of the gallery (`world/gallery.js`), as the room
grows to full size around you (you shrank). The gallery is a ribbed, breathing chamber. With more
than 18 photos it hangs them in two tiers round the wall (64 frames, each a different post). Each photo
hangs in a knotted frame (gilded, bone or chitin) in its own alcove, with its own lamp-pod, light cone
and warm wash. Look at a photo and press E (or click) to open its Instagram post in a new tab. The
pointer is released first. To go back, walk into the small cube on the spine in the centre (or press
E near it). You dive into it and are pushed back out of the big cube in the hub while it shrinks back
to size.

### Swapping photos

The photos are local files in `public/gallery/`, listed in `public/gallery/manifest.json`:

```json
{
  "account": "keaten.blank",
  "profileUrl": "https://www.instagram.com/keaten.blank/",
  "photos": [
    { "file": "ig-01.jpg", "caption": "November 12, 2026", "postUrl": "https://www.instagram.com/keaten.blank/p/Dfp_p9QGgwG/" }
  ]
}
```

Add, remove or reorder entries. Only `file` is required. `postUrl` defaults to the profile, and any
extra fields are ignored. The gallery widens and hangs as many frames as there are photos (54 or more
keeps every cube sticker distinct; 64 ship now, 640 px on the long edge, about 4.3 MB in total), and
the cube cycles through all of them. Any size or aspect ratio works: the cube uses a
centre square crop, the frames use the full photo, and large files are downscaled at load time. If a
file is missing, a painted stand-in clearly labelled PLACEHOLDER is shown instead.

`tools/fetch-instagram.mjs` refreshes the folder from the public, logged-out profile page. It opens
the page in headless Chromium with no login or credentials, then visits each post for the full-size
image and carousel slides. Run it with `node tools/fetch-instagram.mjs keaten.blank 30`. Logged out,
Instagram only shows the latest 12 posts, so anything older has to be added by hand.
The current set is 64 posts spread evenly across the 84 collected from the public profile, resized
and de-duplicated (exact and perceptual hashes). `tools/test-photos.mjs [desktop|mobile]` checks that
the stickers and frames are all distinct and that clicking or tapping a frame opens its post.

## The leaf portal and the jungle

On the hub's east rim, at about (21, 0, -10), there's a **ribbed archway of fused vertebrae** with sinew cables and splayed roots. A **living curtain of leaves** hangs from it and glows faintly green from behind. Walk into it, or press **E** within about 5 m:
- The leaves close over the camera as a streaming swarm, until there is nothing but leaves.
- They thin out and you're standing at the south end of the jungle.

At the north end of the jungle's path there's a paler, gold-lit arch. Walk through it, or press E, to come back out of the hub's curtain, facing away from it.

**The jungle** (`src/zones/jungle.js`) is a bounded pocket of about 31 m radius at (-400, -400, 400):
- **Plants:** huge layered leaves in three kinds: broad, monstera with torn fenestrations, and fern frond. The leaf textures are painted on canvas at boot (alpha-cut, chewed edges, emissive vein maps). Some broad leaves carry an eye-spot.
- **Trees and dressing:** buttressed trunks (solid) with bone knuckles, old vertebra ribs arching over a loose path, and hanging and slung vines.
- **Light and air:** a shadow-casting canopy that breaks the light into dapples, light shafts, spores, fireflies and dense green fog.
- **Edges:** the world ends in a wall of growth.
- **Leaves never trap you.** They have no collision; only trunks and rib feet do. The foliage vertex shader (`src/zones/foliage.js`) handles them:
  - it sways them in the wind
  - it pushes them out of the way in a body-height band around you, so they block your view but part as you walk
  - it shakes them wherever something is moving

**The stalker** (`src/entities/stalker.js`) is a tall, thin, hunched thing with three small wet eyes. It runs its own state machine:

| State | Behaviour |
|---|---|
| `stalk` | Moves between leaf-dense cover cells 8–13 m away, preferring behind you. |
| `peek` | Settles at the edge of your view 7–11 m out, tilts its head and lets its eyes catch the light, with clicks. |
| `circle` | A 7.5 m orbit with breathing. |
| `rush` | From behind, to about 2 m, with a thump and a growl. Then it's gone. |
| `retreat` | Look straight at it for about half a second, or get within 3.5 m, and it bolts with a crash of leaves. |

It also shakes decoy bushes where it isn't. Its position drives the leaf-rustle shader and the spatial sound.

**Sound** (`src/audio/jungleAudio.js`) is all procedural WebAudio with HRTF panning:
- **Ambience:** an insect chorus, leaf wind and drips.
- **The stalker:** breathing, rustle, growls, clicks and low thumps, all at its position.
- **Your own rustle** when you push through leaves.

The hub drone is ducked while you're in the jungle.

### The voice

Every 45–120 s in the jungle, and every 150–320 s in the hub, a disembodied voice moans one long, drawn-out word. It comes from somewhere among the trees: a random bearing 9–20 m away, drifting as it speaks, wind-carried (a wandering low-pass, tremolo and a trunk echo).

The lines live in **`src/data/voiceLines.js`**, which you can edit:
- Mostly *"proooojects…"*.
- Rarely *"groooowth…"*.
- Sparingly *"tomorroooow…"*, *"jettisoooon…"* and *"somedaaaay…"*.
- Each line has `weight`, `stretch` (how long the vowel is held) and `zones`.
- `VOICE_SCHEDULE` sets the cadence for each zone.

The voice is synthesised in `src/audio/voice.js` as a formant vocoder: a glottal sawtooth plus a sub-octave, breathy aspiration, three gliding formant bands, and fricative and burst noise. The pitch is a falling moan. An offline render is in `screenshots/voice-sample-projects-growth-someday.wav`.

Only very faint text appears: the word surfaces blurred at about 15% opacity and dissolves (`#voice-text`).

**To use a recorded voice instead:** drop a file in `public/voice/` (e.g. `projects.mp3`) and add `audio: 'voice/projects.mp3'` to the line. The file is played through the same spatial, wind and echo chain. To add a new synthesised word, add a phoneme list to `PHONEMES` (mark the held vowel with `'L'`).

### Quality

Foliage counts, trunks, vines, canopy, litter, fireflies and the transition swarm all scale with `quality.detail` (low 0.55, med 0.8, high 1.0). The spores scale with `quality.particles`. The canopy shadows follow `quality.shadows`.

## The story portal: Keatland Reception (Parts Two and Three)

On the hub's north-west rim a sun-faded maroon sedan sits on a patch of cracked desert asphalt that
should not be there, under a buzzing **KEATLAND MOTORS** pylon ("PRE-OWNED · PRE-JACKED ·
POST-CATALYTIC"). Its catalytic converter has been sawn off (the cut exhaust hangs under the sills) and the
driver's door is open. Walk into the door (or press E): the camera climbs into the driver's seat, the door
shuts, the sign flares warm white, and you come out sitting where the car used to be: the empty valet
curb in front of Keatland Reception, in the desert sun. You stand up facing the lonely lectern.

What is there (all from Part Two "Welcome to Keatland" and Part Three "Backrooms and Sales Rep 101"):

- **The lot**: big sky with drifting clouds, mesas in a ring, a sun-bleached lot of cracked asphalt with faded
  stall lines, valet hatching and VALET PARKING ONLY, oil stains, broken glass where the car was, sand drifts,
  tumbleweeds, scrub, rusted lamp posts, power lines, the pylon with its letter board (KEATLAND OPERATIONS
  DEPT. / WE FUCK THINGS UP.) and a bird's nest. The lectern has a VALET placard, a sticky note ("we ain't got
  one") and an empty key board. Moss stands at the empty curb holding the catalytic converter. To the west a
  line of cottonwoods, where an angle grinder starts up now and then (sparks in the trees) and where the
  voice comes from ("proooojects…", rarely "groooowth…").
- **Reception**: the counter with the WE FUCK THINGS UP stickers, KEATLAND OPERATIONS lanyards, Keaten's
  business card (Head of Managed Risks), the validation tent card, the polished dorodango with its appraisal
  (~~DIRT~~ EVIDENCE, 94%), the converter tagged "…Why is it lighter?", the mini fridge with the Human Pretzel
  magnet, hold music leaking out of the phone. The cardboard-box CEO desk: walk up to it and the plaque
  turns from **CEO** to **HUMANE REALIZATIONS**, the chair comes apart under Keaten (in the mop-head wig), the
  front door is gone behind you (drywall where it was: there are no doors out), and Keaten gets up and leaves
  through the back. Posters: Humane Realizations, Error Correction, The Human Pretzel, Fewer Motivational
  Posters, the facilities map (PLANET BULLSHIT / NEAREST EXIT: TOMORROW), the career ladder, FEELINGS GO HERE,
  COMPLAINTS with a mop, a queue to be humanely realized.
- **The Backrooms** ("Building C", a windowless annex behind Reception): yellowed wallpaper, damp carpet,
  drop ceilings and buzzing fluorescent panels (some flicker, some are dead). The hallway doglegs so no
  daylight follows you. A ceiling tile falls as you pass and shows an office room above, its fluorescent
  tubes standing on end and a desk hanging half over the edge. Branches push through the drywall (WHY ARE
  THE TREES IN HERE NOW?!). Accounting is off to the left. The sales office has the Keatland Motors brochure
  desk (the 2026 brochure, the clipboard prophecy DALE WILL HAVE $11 AT 3:17 A.M., the pen, the chair pulled
  out with HAVE A SEAT, MOSS., Keaten without the wig pulling it out), the FREEDOMLAND poster and diorama,
  BENEFITS INCLUDE, CRTs, filing cabinets, a compass rose. Beyond it a corridor of AUTHORIZED PERSONNEL ONLY
  doors **loops back on itself**: the third door puts you back at the second, twice (watch the wet floor sign),
  and then lets you reach the end: the locked **FREEDOMLAND** door (its doormat: "Everything I do brings me back
  to the same fucking doorstep."), the **EXIT** door marked NEAREST EXIT: TOMORROW (back to the hub), and the
  steel doors of the **Catecholamine Works**, white light bleeding round them (press E to go in: see below).
- **Dale from Building C** roams the back on his own routine (unscrewing the bulb from the brochure-desk lamp,
  staring at the Freedomland door, listening at the Works, pacing Accounting, smoking). When he sees you he
  power-walks after you, never quite running, asking for smokes and "somedat"; his words are hand-lettered in
  the air beside him and spoken by a little formant synthesiser. Catch-up gets you "…is it somedat?" and a
  cooldown. He hears the voice in the trees too ("SEE? THEY HEAR IT TOO.").
- **Yesterkeat** speaks over the ceiling speakers: a chime, crackle, then the line, scrolled on amber LED boards
  under the speakers (ATTENTION KEATLAND EMPLOYEES… FREEDOMLAND!, the eligibility small print at the brochure
  desk, the ethics reminder, and at the FREEDOMLAND door a countdown in real minutes from "Seven minutes
  remaining." that ends in "Linear time is a myth."). The voice is the browser's speech synthesiser (pitched
  down) when it has one, a recorded file if a line has `audio`, otherwise a low synthesised mumble.

Nothing is shown in a UI panel: every word is a sign, sticker, brochure, sticky note, plaque, doormat, LED
board or hand-lettered shout. **All of it is editable in `src/data/storyLines.js`** (Yesterkeat lines and
timing, Dale's lines by mood, and every sign). The voice in the trees uses `src/data/voiceLines.js` (zone
`story`, schedule `story`/`storyFirst`).

Leaving: E at the valet lectern (before Reception seals) or at the EXIT door. The sun flares white and you
climb out of the car in the hub.

**Characters are stand-ins.** They are simple procedural figures (lathe and capsule parts with jointed
limbs, a few poses) registered as GLB slots, so real models can replace them (see below):
`character:moss`, `character:keatenHR`, `character:keatenBackrooms`, `character:dale`, plus `story:car`.
Assumption from the art references, not confirmed: the lanky curly-haired man with mechanical arms is
**Moss** and the bald bearded man is **Keaten**; the HR person in the mop-head wig and pink cardigan is Keaten
wearing a mop as a wig. Swap or re-dress them by editing `src/story/figures.js` or by dropping in GLBs.

Code: `src/story/` (`layout.js` coordinates, `exterior.js`, `reception.js`, `backrooms.js`, `rooms.js` (a
1 m cell planner that builds walls, floors, ceilings and collision from room rectangles), `dale.js`,
`yesterkeat.js`, `speech.js` (world-space words), `figures.js`, `paint.js` (canvas textures: asphalt,
stucco, wallpaper, carpet, signs), `sky.js` (daylight sky dome, environment, mesas), `kit.js`,
`hubEntrance.js` (the car and pylon), `story.js` (assembles it: zones, sun/fluorescent lighting, light pool,
interactions)), `src/audio/storyAudio.js` (wind, hum, hold music, grinder, crashes, doors, Dale's babble,
the PA), `storyIn`/`storyOut` in `src/transitions/transitions.js`. The realm lives far from the hub in the
same scene (offset `S` in `layout.js`) and main.js switches it as realm `'story'` (its own sky dome,
daylight environment map, exposure, bloom, warm fog, the hub's moon light reused as the sun).

Shots: `node tools/shoot-story.mjs [filter]` → `screenshots/s01…s19`.

## The Catecholamine Works (Parts Four to Six)

At the end of the Backrooms loop, the steel double doors marked **CATECHOLAMINE WORKS** now open. Press E
at them: the leaves swing in, the light whites out, and you are standing on a landing high up in the
north wall of a huge brick-and-steel hall at 3:16 AM. Keaten (cane, later the tiny top hat) and Dale go
down the spiral stair ahead of you, the cane going *tch* on every step, and you arrive on the factory
floor. The scene then plays itself as world events, sound and voice; you are free to walk between the
beats, and at a few moments (the knock-down, the drain pull, the look into the hold) the camera is taken
for a short ride.

What is there:

- **The hall**: 64 × 88 m, 28 m to the roof trusses. Rows of tall windows with mullions and light shafts,
  skylights, a ring catwalk and a cross gantry (grating), a spiral stair, 28 hanging lamps with light
  cones, dust in the air, warm fog. Six riveted vats with domes, ladders, sight glasses and labels
  (TYROSINE, L-DOPA, DOPAMINE, NOREPINEPHRINE, EPINEPHRINE, DOPAMINE β-HYDROXYLASE), eight lit glass
  columns, colour-coded pipe runs (instanced), the bottling line (FILLER 1, CAPPER 2, a moving belt of
  bottles) under the three stage boards: DOPAMINE "Want." / NOREPINEPHRINE "PAY ATTENTION TO THAT FUCKING
  THING." / EPINEPHRINE "THE FUCKING THING IS NOW CHASING YOU.", the red **NOREPINEPHRINE: EMERGENCY
  DISTRIBUTION ONLY** pipe with its valve wheel and the NORMAL / ALERT / FUCK gauge, the big intake doors in
  the west wall, the FREEDOMLAND door in the east wall, a ring of floor plates round the drain (KEEP CLEAR
  OF DRAIN), the CJP pier and three CRT monitors with the clock (3:16 AM).
- **The flood** (Part Four and Five): Dale opens the valve, the gauge swings into FUCK, sirens and red
  beacons, the intake doors burst and a tide front runs the length of the hall (a displaced, foaming liquid
  surface carrying sand, lumber, PVC, buckets, glass, scrap and boxes, with named pieces from the story:
  the greenhouse hoop and clothesline, the half-painted tin, the whiteboard, the HUMAN RESOURCES desk that
  Dale rides, the guitar, the "but what if" that circles). The level rises, Keaten swims (and does the
  ballet), Moss is swept to the dopamine pipe, everyone climbs out onto the bolted-down vat.
- **The drain** (Part Five): the chain, three heaves on the stopper (press E at each "pull", or it passes
  on its own after 40 s), the whoosh, the vortex funnel and the flood draining out of the hall in about
  16 s, the debris settling on the floor, the complaint filed on the monitors.
- **The Cathartic Jettison Protocol** (Part Six): the panel with its three valves, key slot and red button
  under the brass plaque (CATHARTIC JETTISON PROTOCOL / … / WARNING: RELEASE IS IRREVERSIBLE) and the
  Sharpie note; Yesterkeat on the PA; the floor plates draw back and the **Jettison Hold** opens: a deep
  shaft with ledges of stored cargo (boxes, doors with no building, chairs, stacked headquarters with lit
  windows, filing cabinets, a hospital bed with a chair) and unfinished sentences floating in it, down to a
  floor stamped JETTISON HOLD. Then the executive chair and desk come through the ceiling with Keaten in
  it, the drawer (the carton, the keys, the cash, the stickers, the pink slip), the cookie, the dollar,
  the onboarding screen (APPLICANT: DALE / STATUS: HIRED / PREREQUISITE: MUST FIRST BE FIRED), and the
  clock turning to 3:17 and PROCEDURAL ERROR.

Every line from Parts Four to Six is in **`src/data/worksScript.js`** in order, unchanged from the story
text, with the staging steps between them (`{do}`, `{wait}`, `{gate}`, `{label}`). Moss's lines appear
hand-lettered just in front of you; Keaten's, Dale's and the worker's appear beside their heads with a
babble voice; Yesterkeat and the PA come out of the nearest ceiling horns (speech synthesiser when the
browser has one). Nothing is in a UI panel.

Audio (positional WebAudio, `src/audio/worksAudio.js`): a hum per vat, the conveyor clink, the siren and
beacons, the flood roar that follows the front, churn, the drain gurgle, and the one-shots (valve squeak,
krang of the doors, chain clank, plates, ceiling crash, drawer, lighter, cookie, the guitar).

Leaving: walk back to the foot of the spiral stair and press E. You climb out and come back through the
steel doors into the Backrooms corridor.

Code: `src/zones/works/` (`layout.js` coordinates, `factory.js` the hall and all machinery, `paint.js` canvas
textures, `shaders.js` the flood surface, glass columns and light shafts, `flood.js` the liquid and its
debris, `hold.js` the Jettison Hold, `cast.js` the people and props, `director.js` runs the script,
`works.js` assembles it: lighting, environment, collision cages, camera rides), `src/data/worksScript.js`,
`src/audio/worksAudio.js`, `worksIn` / `worksOut` / `ride` in `src/transitions/transitions.js`. It is realm
`'works'` in main.js, placed far from the others in the same scene (offset `WORKS`).

GLB slots: `character:keatenWorks`, `character:daleWorks`, `character:worker`, `prop:drainStopper`,
`prop:execChair` (the chair and desk), `prop:cjpPanel`.

Shots: `node tools/shoot-works.mjs [filter]` → `screenshots/f01…f25`. Debug: `__keatland.worksIn()`,
`worksOut()`, `worksGo(x, z, yaw, pitch, label)` (stand at works-local x, z and jump the scene to a script
label: arrive, valve, alarm, flood, hoop, raft, swim, ballet, future, chain, drain, drained, complaint, cjp,
button, konk, plates, hold, chair, cookie, onboarding, end), `works.director`.

Not built: the quarry and the rest of Part Six after the Works.

## Story realm art direction (stylized pass)

The story realm (the lot, Keatland Motors, Reception, the Backrooms and the Catecholamine Works) has a
stylized, saturated, "alive" look; the hub, gallery and jungle are unchanged.

- `src/story/style/toon.js`: the shading kit. `toonify(material, opts)` patches a MeshStandardMaterial
  (maps, shadows, fog and instancing keep working, and any existing shader patch is chained): soft toon
  light bands, shadows tinted violet / teal instead of grey, extra saturation, a coloured fresnel rim, and
  an optional goopy vertex wobble + breathing (`wobble`, `wobbleF`, `breathe`). `TOON.time` drives it;
  `PA.talk` tells the speaker critters Yesterkeat is talking.
- `src/story/style/goop.js`: organic pieces: `blobGeo`, `alienPlant`, `Eyeball` (blinks, follows you),
  `SpeakerCritter` (Yesterkeat's presence: a bulbous horn with an eye and a mouth that flaps on the PA).
- `src/story/style/restyle.js`: runs once after the realm is built. It sweeps every material under the
  story and Works roots into the kit with per-zone rim and shadow colours (materials shared with the hub
  are cloned first), and dresses the zones: alien plants and goop boulders round the lot, eyes on the
  pylon and over the Reception door, eyes and glowing growths in the Backrooms walls, eyes on the Works
  vats, speaker critters in the Backrooms and the Works.
- The sky (`src/story/sky.js`): a teal-to-magenta-to-orange gradient, toon clouds, a ringed planet and a
  small moon; candy-striped mesas. Zone lighting, fog and bloom colours were retuned in `story.js` and
  `works.js`; the flood is a glossy teal / acid / magenta goo (`src/zones/works/shaders.js`).
- Characters (`src/story/figures.js`): big heads (`headScale`), cartoon eyes that blink and follow you,
  a mouth that flaps while they talk (the speech layer calls `figure.talk()` for every line), eyebrows
  that pop on shouted lines, squash-and-stretch breathing and steps, rounder hands, a saturated palette.
  The GLB slots are unchanged.

Before/after shots: `screenshots/r01…r15-*-compare.jpg` (with `-before.png` / `-after.png`).

### Second pass: remodelled architecture and sculpted characters

- **Warp field** (`toon.js`, `warp` option; `warpField()` / `warpAt()`): a continuous world-space field
  that bends every static mesh of a realm. It is zero at the floor (so the collision floors stay true),
  bellies out mid-wall, sways and melts the tops, breathes slowly, and is periodic in x (15 m, the
  Backrooms loop jump) so the loop stays seamless. Because it is a field of world position, meshes that
  share an edge move together (no cracks); the shader also bends the normals (finite-difference
  Jacobian) so the bulges shade. A hot-spot makes the Keatland Motors pylon extra goopy. Props pinned to
  walls (eyes, rings, growths) ride the same field on the CPU (`warpAt`).
- **Tessellation** (`restyle.js`): flat walls are subdivided with `TessellateModifier` (multi-material
  boxes per group) so they have vertices to bend. Edge length and the triangle budget scale with the
  quality tier (0.6 m / ~1.4 M tris on high, 0.85 m on medium, 1.3 m / ~0.8 M on low).
- **Reception**: fat rolls on every top edge, settling lathe columns on the corners (with collision), a
  pillowy rounded roof, a puffy lip over the door, sills on the windows, a vertical colour gradient, and
  the breathing warp. **Pylon**: hot-spot warp, goo drips off the sign and a pool at its feet.
  **Backrooms**: warped / bulging / sagging walls, doorways and ceilings, ceiling drips.
- **Works**: the vats are veined coral organs (`organSkin()` in `paint.js`) that swell (`organ`), the
  pipes peristalt (`peri`, a lump travelling along the runs), fleshy rib arches vault the roof, flesh
  collars on the vats, a large slow sag on the whole hall; the goo is deeper and more saturated.
- **Characters**: spline-smoothed torsos, knee and elbow joints, four-finger hands with a thumb, the mop
  wig as merged wavy tube strands, Moss's curls as merged torus ringlets, Dale's hair as spiky clumps,
  and Moss's forearms rebuilt (shell, piston pair, hoses, glowing collars, two-segment steel fingers).
- Colour: the lot asphalt is slate blue-grey (not lavender); Reception gets a gradient; the vats are no
  longer navy. Known limitation: shadow maps use the un-warped shapes (bulges are a few dozen cm).

Second-pass shots: `screenshots/v01…v15-*-compare.jpg` (first-pass result vs second pass).

## Encounters (the mossy log)

A big hollow mossy log lies on the hub's south-east rim. Walk into its mouth, or touch it ("crawl in"),
and you crawl through the dark bark and come out of a twin log in dusky central-Texas woods: juniper
brakes, live oaks, a farm pond with a snag, a creek, a limestone outcrop, a meadow and a pasture fence.
Keaten's photographed critters live where they were found. They hop, slither, swim, cling and perch.
Small ones are scaled up so you can see them at arm's length.

- **Touch a critter** (poke or slap, E or the touch ring) and its photo rises out of it in a dewdrop.
  Under the photo, a leaf carries the name, year and place (and a note for a few). Walk away, or wait
  about 20 s, and it fades. Photos load only at that moment, and phones get the small copies.
- **Toads** have the place of honour: a grotto ringed with glowing caps on the pond's west shore, the
  toad king on his stone at the water, and a carved stone idol for the 2018 Colorado river toad.
- **Little Bit** (the world's most interesting puppy, in his diplomatic sash) trots off just out of
  reach. Now and then he sits, and you can also corner him. When you get close, boop him.
- **Keaten** sometimes peeks out from behind a juniper. Slap him while he's out.
- **The rattlesnake** lies coiled by the outcrop and buzzes when you come within a few metres.
- **Plants and mushrooms** are placeholders: food plants near the arrival, useful plants by the
  creek, medicinal plants by the oaks, plus four mushroom patches.
- **Backpack and observation journal** sit by the stump near the arrival log. Take the backpack,
  then take the journal. Tap Backpack or press **I** to see what you carry. **J** opens the journal
  directly. Both items and existing animal observations persist in the same browser.
  Open the backpack while holding a movable prop to stow it. Select its picture with an empty
  hand to take it out. The backpack checks the object's dimensions and the combined volume of
  its contents. Packed props stay with you through portals and reloads.
- **Departure trail** starts at the east edge of the meadow and loops around the end of the
  pasture fence. Look closely at fungi to observe them, then record them with their reference
  photos in the journal. With the journal in your backpack, fungi also become visible in the
  hub and jungle. The identifications are provisional.
- **Ways back**: follow the departure trail to the leaf arch or crawl back through the arrival log.

### Data and photos

The original encounters come from `public/encounters/manifest.json`. There is one entry per
encounter, with id, category, kind, label, year, place, photo, habitat, behaviour and an optional
note. Photos live in `public/encounters/photos/` (640 px) and `photos/m/` (360 px, phones), EXIF
stripped. No GPS is published.

**Attaching a photo to a placeholder** (the rattlesnake, `plant-*`, `mushroom-*`, `toad-2018`):
drop a JPEG named `<id>.jpg` into `public/encounters/photos/`, e.g. `photos/rattlesnake.jpg` (and
optionally a smaller copy at `photos/m/rattlesnake.jpg`). An entry whose `photo` is null tries
`photos/<id>.jpg` first, and shows the marked "photo to come" placeholder if that file is missing.
You can also set `"photo": "rattlesnake.jpg"` and give it a real `label` / `year` / `note`, and
set `"placeholder": false`. Strip EXIF/GPS first (e.g.
`exiftool -all= file.jpg`).

Code: `src/zones/encounters/` contains these modules:

- `layout`: the map.
- `biome`: terrain, water, trees, stone, sky.
- `mossLog`: the log and the crawl ride.
- `critters`: procedural body plans.
- `encounters`: placement, behaviours, Little Bit, Keaten and actions.
- `reveal`: the dewdrop.
- `departure`: trail details, backpack, fungal habitats and return arch.
- `encAudio`: crickets, frogs, birds and the rattle.

Shared inventory, journal UI and fungal models live in `src/naturalist/`. Add carryable item IDs to
the inventory catalog and use the field notes store for ownership. New field notes use stable
observation IDs. The four fungal references live in `public/encounters/photos/fungi/` at their
original resolution with EXIF removed.

Test: `node tools/test-encounters.mjs [desktop|mobile|both] [--shots]`.

## Your own body (first person)

Look down and you are there: `src/player/fpBody.js` gives Keaten a sculpted, rounded right hand and forearm
in the lower right of the view (rolled green sleeve, tapered forearm, domed back of the hand, jointed
fingers with knuckles and nails, a thumb), and below the camera a torso, belt, trousers, legs and shoes that
follow your yaw and stride with the walk / run cycle. No boxes anywhere; the shading is the same toon pass the
story realm uses, with a realm-tinted rim.

- Motion: breathing sway, walk bob, a looser run swing, and a lag when you turn. The rig tucks away for
  transitions, rides and the car.
- Interact (E, a click or tap on a photo, or the touch ring) is a **poke** or a **slap**. A poke is the index
  finger out, the other fingers curled and the thumb folded over them, in a quick jab (0.32 s). A slap is an
  open, flat hand that winds up to the side and swats across with a follow-through (0.38 s). On contact the
  view nudges slightly and a quiet tap or skin-slap plays. Each action in `currentAction()` (`main.js`)
  carries a `touchStyle`: photos, the sword, the valet lectern and the story doors are poked; the photo
  cube, the gallery's exit cube, the leaf portal, the jungle's way back and the stolen car are slapped;
  the Works gate and stair (null) pick one at random. A second press while the hand is still on its way out
  is ignored. `node tools/test-fp-body.mjs desktop|mobile <out> <url> gesture` shoots mid-poke and mid-slap.
- You can slap or poke anything. E, a click or the touch ring always plays a gesture; only the portals and
  interactables above actually do something. With nothing usable in reach, `gestureAt()` (`main.js`) probes
  the collision world along your view (`CollisionWorld.probe`, about 2 m): a wall or the floor gets a slap,
  a small obstacle (radius under 0.45 m) a poke, and thin air a random one. Touching a surface nudges the
  view and plays the contact sound at half volume; air gets neither. On phones the ring stays faintly
  visible with no word so it can always be tapped; a drag that starts on it turns into a look.
  `node tools/test-fp-body.mjs desktop|mobile <out> <url> anywhere` checks air, floor and a wall (no action)
  and that all eight interactables fire exactly once, and shoots mid-slap/mid-poke in the air and at a wall.
- Cost: two draw calls total (each half is one rigidly skinned, vertex-coloured mesh), about 10k triangles.
  The hand renders last over a cleared depth buffer, so walls never cut into it.
- Phones: in portrait the forearm rises from below centre and in landscape it sits left of the interact
  ring, so the ring is never covered.
- Test: `node tools/test-fp-body.mjs [desktop|mobile|land] [outDir] [url]` (fp01 to fp06 screenshots).

## Physical freedom (FUN:move)

`src/fun/move/controller.js` (delegated to by `src/player/player.js`): jump, crouch, automatic crouch and
crawl under low rock (`caveCeiling` in `src/world/cavern/plan.js`), mantle (push within 45 degrees of the
view into a top 0.3-1.3 m above your feet, 1.9 m mid-air), squeeze (keep pushing into a gap: radius 0.45 ->
0.28). The cave's ground for a moving body (`caveGround`) adds the floor tucked under the walls wherever the
body fits, and flat tops of the rock itself. Anything in the CollisionWorld with `top` (and optional `bottom`,
`standR`, `id`) can be stood on: stalagmites, rubble, the landing bench, the altar, the standing stones, the
car, the mossy log, and any dynamic body. `Player.state` / `onStateChange` / `onLand` / `onTeleport` and
`collision.clearanceAbove / getSurfaceUnder / canStandAt` are the shared hooks. Test:
`node tools/test-fun-move.mjs` (headless, ~1 s). Screenshots: `node tools/shoot-movement.mjs desktop|mobile <dir> <url>`.

## Phones and tablets

Phones, tablets and weak devices (coarse pointer, small touch screen, mobile user agent, or 2 cores /
2 GB) get the `mobile` tier by default (`src/core/quality.js`; override with `?q=high` etc., and
`?q=mobile` on desktop to preview it):

- render scale capped at 1.25 with adaptive resolution (steps down to 0.6 while frames stay over
  ~33 ms, back up when there is headroom); no shadows, no bloom, no NaN-scrub pass, no film grain;
- `detail` 0.42 (thinner foliage, plants, props, particles, crowds), 3 pooled point lights in the story
  realm and the Works, fewer chant voices;
- cheaper shaders: fog without the 3D value-noise banks, the flood without the second cellular pass,
  and no per-vertex architecture warp / tessellation in the story realm; 35 % thicker fog;
- distance culling in the story realm (meshes beyond ~48 m, ~30 m in the Backrooms, move to a layer
  the camera skips);
- the gallery, the jungle and the story realm + Works are built only when you walk towards their
  portal (or step through it), so startup builds just the hub.

Touch controls (`src/player/touch.js`): a floating joystick on the left (appears under the thumb,
analog, push past the ring to run), drag-to-look on the right (pitch clamped), and a thin interact ring
at the bottom right that lights up with the action word whenever E would do something. The ring, the
hint and the E key all share one `currentAction()` in `main.js`. Tap a gallery photo to open it. No
pointer lock on touch; tap to begin (unlocks audio on iOS and asks for fullscreen where available).

Checks: `node tools/test-mobile.mjs mobile|desktop` (zones, renderer.info, touch move / look /
interact; iPhone 13 emulation) and `node tools/test-touch-interact.mjs` (every interactable via the
ring). Screenshots: `screenshots/m01…m06-*.png`.

## Adding GLB / glTF models

Hero objects are registered as slots: `sword`, `creature:Gloria`, `creature:Mortimer`, `creature:Dot`,
`creature:Big Rhonda`, `creature:Wendell`, `heart`.

1. Put the file in `public/models/`, for example `public/models/sword.glb`.
2. Add an entry to `public/models/manifest.json`:

```json
{
  "sword": { "url": "models/sword.glb", "scale": 1, "position": [0, 0, 0], "rotation": [0, 0, 0], "hideProcedural": true }
}
```

The model is put into the slot's group, so the same behaviour code keeps moving it (the sword
still trembles and the creatures still walk). Set `hideProcedural: false` to keep the procedural mesh too.
To make a new object swappable, call `registerSlot('my-id', group)` after you build its group.
For one-off props, use `loadModel(url)` from `src/assets/modelRegistry.js`.

## Adding procedural structures

1. Pick a place in `world/layout.js` (`L`). If people can walk on it, add a floor function and register it
   with `collision.addGround(fn)` (`fn(x, z)` returns a height, or `null` where there is no floor). Add solid
   columns with `collision.addObstacle({ x, z, r })`.
2. Build geometry with the generators, then merge or instance it:

```js
import { sweepGeometry, blobGeometry } from '../geometry/sweep.js';
import { merge, tendrilTree, vertebraGeometry, vertebraeAlong } from '../geometry/generators.js';

// a spine arching over the path, made of instanced vertebrae
const curve = new THREE.CatmullRomCurve3([V(-10, 0, 0), V(0, 14, 0), V(10, 0, 0)]);
const mats4 = vertebraeAlong(curve, 0.9, (t) => 0.6 + 0.3 * Math.sin(t * Math.PI));
const spine = new THREE.InstancedMesh(vertebraGeometry(3, quality.detail), mats.bone, mats4.length);
mats4.forEach((m, i) => spine.setMatrixAt(i, m));

// branching growth (recursion depth follows the quality preset)
const growth = tendrilTree({ start: V(0, 20, 0), dir: V(0, -1, 0), length: 16, radius: 0.4,
                             depth: quality.tendrilDepth, gravity: 0.7, curl: 0.4, podChance: 0.5,
                             seed: 7, detail: quality.detail });
scene.add(new THREE.Mesh(growth.body, mats.sinew));          // branches
if (growth.pods) scene.add(new THREE.Mesh(growth.pods, podMaterial)); // glowing seed pods
```

3. Use `organicMaterial({...})` (or a material from `makeMaterials()`) so the structure breathes, carries
   pulsing veins and receives the height fog. Geometry attributes `aSway` and `aPhase` (see `ensureAttrs`)
   make hanging parts sway.
4. If it moves, push an `(dt, t) => {}` function into the module's `updaters` list.
5. Scale counts by `quality.detail` so the low preset stays fast.

## Quality settings

Pick a preset with `?q=low`, `?q=medium` or `?q=high` (for example `dist/index.html?q=medium`). Desktop
defaults to high. Touch devices and small screens default to low.

| | low | medium | high |
| --- | --- | --- | --- |
| pixel ratio | 0.75 | 1.0 | 1.5 |
| shadows | off | 1024 | 2048 |
| bloom resolution | 0.35 | 0.5 | 0.5 |
| geometry detail | 0.55 | 0.8 | 1.0 |
| particles | 600 | 1600 | 3200 |
| tendril recursion | 2 | 3 | 3 |
| distant structures | 6 | 12 | 18 |

Presets live in `src/core/quality.js`.

## Debug / automation

`window.__keatland` offers `teleport(x,y,z,yaw,pitch)`, `look`, `advance(seconds)` (deterministic
fast-forward), `pause`, `renderOnce`, `setPhase('gather'|'chant'|'procession'|'bow'|'wander')`,
`swordPull`, `swallow`, `fold`, `eyeWake`, `portal()`, `portalBack()`, `realm`, `photoCube`,
`gallery`, `aimed()`, `freeCam`, `state`, `fps`, `info()`.

To take verification screenshots, run a static server on `dist/` (port 4180), then
`node tools/shoot.mjs [filter] [--w=1280 --h=720 --q=high]`. This uses headless Chromium with SwiftShader
and writes `screenshots/*.png` and `screenshots/_verify.json` (console errors, load time, FPS).

Story: `K.storyIn()`, `K.storyOut()`, `K.storyGo(x, z, yaw, pitch)` (story-local coordinates, see `src/story/layout.js`), `K.story` (`exterior`, `reception`, `back`, `dale`, `yk`), `K.entrance`.
Works: `K.worksIn()`, `K.worksOut()`, `K.worksGo(x, z, yaw, pitch, label)` (works-local coordinates, see `src/zones/works/layout.js`; `label` jumps the script there), `K.works` (`factory`, `flood`, `hold`, `cast`, `director`, `wAudio`).

Jungle: `K.jungleIn()`, `K.jungleOut()`, `K.jungle`, `K.stalker`, `K.stalkerState('peek'|'circle'|'rush'|'stalk'|'retreat'|'hidden', seconds)`, `K.voiceSay('projects')` (audio must be started by clicking in). Shots: `node tools/shoot-jungle.mjs [filter]` → `screenshots/j01…j12`.

## Notes

- The text lines in `world/whispers.js` are SAMPLE copy that riffs on the 2D prototype. Replace them with
  your own words.
- Gallery photos are Keaten's own Instagram posts (@keaten.blank). They were downloaded from the
  public profile so they can be served locally, because Instagram blocks hotlinking.
- Fonts: Permanent Marker, Special Elite (Apache 2.0), Rubik Wet Paint, Rye, Oswald, VT323, Caveat (OFL). See
  `public/fonts/FONTS-LICENSE.txt`. The four story fonts ship as Latin-subset .ttf.

## Movable scenery

Hold E or the mouse button while aiming at an object in reach to grab it. On touch, tap the action
ring. Press again to let go. Let go mid-swing to throw, or use the throw button on touch. Turn what
you are carrying with R, the mouse wheel, or the touch turn button. Move through a portal or use the
framed directory while carrying scenery to take it with you. When the action ring or hint shows a
portal action, that action takes precedence over release.

Walk into a reachable surface to pull yourself up. Jump and push forward for a higher ledge.
Walking up to a pile leaves it in place. Sprint into a loose object to kick it. Aim at a surface
while releasing a prop to set it down there, or use the throw input to send it flying.

Hold **R** or hold the touch turn button to anchor the object in your hand or the one you are
aiming at. Hold it again while aiming at an anchored object to release it. A quick press still
turns the object in your hand. Anchored objects and dispensed stools save their poses in this
browser, including when you leave a realm and return. Run `node tools/test-traversal.mjs` for
the mantle, ladder, stacking, anchoring, and moving-support checks.

The cave props and selected scenery in the Motors lot, Reception, and the Encounters woods keep
their position and orientation in this browser. A reload places anything you were still carrying in
the realm where you last had it. Carrying, pushing, and hitting objects gradually build strength
and make heavier scenery liftable. The Smithy's tools and steel stay with its workstations.

Scenery uses the same bodies as the cavern props. To make an existing scene object movable, tag the
mesh or group with `movableScenery` in its builder, give it a stable ID and mass, and set its optional
lift threshold. Remove its static collider so the body supplies collision wherever it moves.
Run `node tools/test-grabbable.mjs` for the physics checks and `node tools/test-prop-travel.mjs [url]`
for desktop and emulated mobile portal and reload checks.

## The Art of Doinking

With ordinary scenery in hand, **F** swings and **Shift+F** or right-click thrusts. On touch,
tap the strike button to swing or hold it briefly for a thrust. Turn the object first to put its
broad face or long end into the path. **E**, left-click, and the touch action ring still release
the object. Smithy tools use the existing tool controls.

Tap **G** or the throw button for a short toss. Hold it to build effort over 1.25 seconds, and
release when ready. You can move and aim while holding the charge, or drag the thumb on the
throw button to adjust aim. The same effort moves smaller objects farther. Heavy objects can
pass more momentum into what they hit. The existing strength total improves leverage.

The cavern rubble, Motors signs, Reception furniture and cartons, Backrooms chair pieces and
filing cabinet, and more pond-edge and grotto rocks use the same movable bodies. Existing
thresholds stay at their original values. The heavier additions include the brochure table (31),
grotto stones (34), filing cabinet (54), mini-fridge (68), and vending machine (96).

The Career Ladder sign swings on its wires. A hit spins the floor fan faster and its brief gust
can shift light objects. Boxes can collapse into neighboring props, tipped barrels and round
rocks roll, and sufficiently hard hits leave dents or chips that persist even in the backpack.
Characters nearby sometimes turn, reach, or duck.

Run `node tools/test-doinking-physics.mjs` for collision, persistence, and reaction tests.
Use `tools/test-doinking-browser.mjs URL controls` for desktop and mobile input tests, or
`tools/test-doinking-browser.mjs URL graphics` for a full WebGL hub smoke test. Controls mode
uses manual frames and skips graphics startup when the dev server is on port 4174.

## Incidental oddities (`src/oddities/`)

A few peculiar things are tucked into the cave's walls. They react to the hand (poke, slap, pat) and
explain nothing, give nothing, open nothing. Each is a small factory registered in `src/oddities/index.js`
and placed by config in `src/oddities/config.js` (a floor point, a direction to the wall, a height; the
piece snaps to the rock with the cave's own distance field, `anchor.js`).

| Oddity | Where | Poke | Slap | Pat |
| --- | --- | --- | --- | --- |
| eye | stair passage landing -> hall, west wall | squeezes shut, withdraws, sulks; poke the closed socket and it opens on you | slams shut, shudders, comes straight back with a tiny pupil | - |
| hole | a rock against the landing grotto's back wall | usually holds the finger a moment (the hand tugs), then a pop | - | breathes out, slowly |
| knocker | north passage toward the bridge, east wall | one tiny tick back | knocks back as many times (give or take one; sometimes much later) | - |
| stool button | landing grotto, east wall | a stool drops out of the slot above | barely moves | - |

Wiring: `src/fun/discover/index.js` (the fun skeleton's discover slot; no main.js edits). Dispensed stools go through
`grabbable.js`, a thin adapter to `fun.physics` (`defineKind('stool')` + `spawn(kind, pos, impulse)`; physics owns the
awake/total caps, the button adds a hard total of its own); without it a small fallback lets them fall, land, stack, stay
for the session and be stood on, capped at 8 (4 on phones). Held pokes are a small, backward-compatible
addition to `fpBody.reach()` targets (`onPoke`, `hold`, `onRelease`). Test: `node tools/test-oddities.mjs [url] [mobile]`;
stills: `node tools/shoot-oddities.mjs [url] [outDir]`.

## Cinder Smith workshop

Pull the lever beside the sword and step into the heat portal. The split stone outside
the workshop takes you back. Workshop saves are local to the browser and are shared
between visits to the forge in the regular game. The `?realm=smithy` playtest route
starts in the workshop with a temporary save that lasts until reload.

- **Pick up and place.** Aim at a piece or tool and press **E** (phone **X**). Press
  again to set it down. **R** or the phone turn button rolls the piece in your hand.
  Use a held tool with **F** or a mouse click (phone tool/throw button). Using tongs
  on stock transfers them to your off hand so your main hand is free.
- **Forge and finish.** Work hot steel on the anvil face, with the end toward the
  hammer for a taper. Aim over the horn to bend it. Take the punch and hot cut
  from the ledge above the side bench. Use the punch on hot steel and work the hot cut over the same spot to split a piece. Keep both fragments. Quench
  steel in the drum and use the running belt or the whetstone to clean up a surface.
- **Build at the side bench.** Take a handle blank from the front end of the bench.
  Set work on the dark steel plate. The drawknife takes wood off around your aim
  point. The brace drills wood and cold steel. Place two drilled parts near each
  other and aim the rivet set at a hole to join them. The same tool links two loops
  shaped on the horn when their rims are close. A shaved wooden handle riveted to
  a short steel head can swing as a hammer. A pair of long, straight steel arms
  riveted together can grip stock. Harden and polish a tapered steel end to make
  a working chisel.
- **Store and reclaim.** Set cooled work on the shelves and bench. For the display
  board, put a piece on the small front bench pad and interact with a display
  ledge. Interact with an occupied ledge to unpin it. Put unwanted pieces in the
  freestanding scrap tray, pull its lever, then aim at the tray's front lip to take
  reclaimed stock. The steel drum and blank rack both replenish loose stock.
  A full shop recycles untouched stock first. If every piece has been worked,
  reclaim one to make room.
- **Developer shortcuts.** Run `npm run dev`. In the browser console, use
  `__keatland.smithyGo(4, -2)` and `const dev = __keatland.smithy.dev`. Use
  `dev.cinderpeed.stage(0)` through `stage(8)` to see a stage immediately.
  `dev.cinderpeed.qualify(50)` makes it possible to repeat a maximum-stage pass.
  Use `dev.stock('bar')`, `dev.stock('wood')`, `dev.heat(piece)`, and
  `dev.operate('cut', piece, ring)` to set up a crafting check. Bench operations
  still require a piece on the plate. Call `dev.save()` in the regular game URL
  to test browser reloads. Shortcuts are available in Vite development builds.

## Hands and construction

The supply pile is in the hub cavern, a few steps down the hall from the starting landing. It has boards, scrap plate, a nail box, a claw hammer, adhesive and a scraper. Bring the tools and materials through portals to build elsewhere. Movable scenery such as crates and stools can also be joined.

| Action | Desktop | Phone |
| --- | --- | --- |
| Grab or set down | **E** right, **Q** left | **X** right, **Grab L / Set L** left |
| Transfer, swap, or use both hands | **Z** swaps, **X** braces or unbraces | **Hands**, then **Swap** or **Brace / Unbrace** |
| Operate the held tool | **F** right, **T** left | **Use**, **Grip** or **Open** for the right hand. Use the matching **L** button for a left-hand tool. |
| Align a held object | **V** right, **Y** left. Arrows shift, Page Up/Down change depth, Shift makes nudges finer. Wheel turns, Shift+wheel rolls, Ctrl+wheel pitches. | **Hands**, then **Align L / Align R**, shows drag controls for movement, depth, roll, yaw and pitch |
| Hold a workpiece steady | **B** for the aligned hand or right hand, **Alt+B** for left | **Steady** in the alignment controls |

Bring two surfaces together and aim at the seam. Use the claw hammer with the nail box nearby to join wood to wood or metal, or use the adhesive tube on compatible movable props. A small dot marks the joint before you commit. Aim at the seam again with the claw hammer to pull a nail or the scraper to pry an adhesive bond. The game keeps the parts where you positioned them.

Two hands extend your current strength by 30%. Constructions combine their components' mass and need more strength as they get heavier. Each construction can have up to 12 components and span up to 4 metres on an axis. The backpack checks the full dimensions and volume of a stowed construction. Nails and adhesive have 48 uses per supply, and your constructions save in the browser profile. Realm and checkpoint playtest URLs start a temporary profile. To resume Smithy and Cinderpeed progress, open the regular game in the same browser profile and at the same site address. The Smithy retains the previous valid checkpoint when it replaces a save.

From a Vite development build, use `window.__keatland.fun.physics.constructionDev` to inspect components and supplies, aim at a body by ID, or checkpoint a save during testing.
