# Catecholamine Works · Part Five A

[Play Part Five A](https://keatbmc-prog.github.io/keatland/?realm=works&checkpoint=part-five-a)

The sequence continues from Accumulation at Keaten’s “NERD!” and ends at Dale’s “…man, fuck this
job.” The [compiled Revised Hybrid](https://drive.google.com/file/d/1lDDA3SEVDgvK3Pk0y_Wog2MD5ieJUIdR/view)
supplies the dialogue and blocking. The original Sleep Teachings messages 0091–0096 were unavailable
for this pass. The whiteboard, pen catch, wait below the surface, three-person
haul, and delay before the intercom names the department are staged in world space. The player keeps
the usual movement, camera and portal controls.

A completed Accumulation save has a Part Five A interaction on the factory floor. Revisit Experiences
offers Part Five A after its first scene starts. Continue restores the saved pose or the current marked
checkpoint. This installment leaves the drain plates, the Cathartic Jettison Protocol and the chair
arrival for the later sequence.

## Playtest checkpoints

Add a beat name after `checkpoint=part-five-a.` to start a temporary playtest at that beat.

- `future-keat` — Yesterkeat answers Keaten.
- `freedomland` — the cast approaches the obstruction.
- `chain` — Keaten comes up with the chain.
- `drain` — the stopper is out and the drain opens.
- `human-resources` — the factory is drained and the cast climbs down.

## Recorded dialogue

All 69 cues have recorded audio. The supplied Part Five A performances provide 22 Keaten,
19 Moss, 17 Dale and seven Yesterkeat cues. Four earlier Moss pickups carry forward for
“Don’t.” (two distinct cuts), “Keaten.” and “No.”

The [recording manifest](../src/zones/works/partFiveRecordings.json) records the filenames and cut
times. The cuts use word alignment checked against the waveform, with buffers at the ends for
the player’s short fades. The two longer speeches advance their captions at phrase boundaries.
Clip lengths drive the dialogue clock. The looks, pre-dive hesitation and other physical pauses
remain staged in-world, and the drain finishes in time for the last circling scrap.

Yesterkeat’s master was rendered with the [intercom preset](../tools/yesterkeat-intercom.py).
His clips keep positional PA and room sound through `media.intercomProcessed` and bypass
the live PA bandpass.
