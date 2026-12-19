# Catecholamine Works accumulation

After the bypass alarm, use **Watch Accumulation** from the main factory floor. The intake opens into an advancing mound of tumbling, instanced debris over a rough accumulation surface. Keep moving, ride the rise, or use the existing spiral to observe from the gantry. The corridor threshold stays clear.

The live performances follow Revised Hybrid pages 24–28. The intake and running machinery anchor the blocking, and the pipe, rafts and pen give the performers physical contact points. The scene ends with the flooded factory, Keaten holding the recovered pen, and Moss still at the pipe.

Leaving the Works saves the current beat. **Resume Accumulation** reconstructs props and actor positions at that beat. **Replay Accumulation** starts at the intake again. The factory introduction has its own replay at the entrance.

## Audio production workflow

All 44 cues use recorded performances. Eighteen Moss cues and two earlier Dale cues are carried
forward. The new takes supply 17 Keaten cues, six Dale cues, and Yesterkeat’s corporate training
announcement. The [cue manifest](../src/zones/works/accumulationDialogue.json) records the source files,
cut points, playback durations, and timed captions.

1. Keep the original takes as source masters. Align each recording against the scene text, then
   check the boundaries against the waveform. Leave enough room for the first and last consonants
   and for the dialogue player’s short fades. Update cue durations, internal caption splits, and
   blocking together.
2. For a dry Yesterkeat take, run the [intercom preset](../tools/yesterkeat-intercom.py) with Python 3.9+
   and FFmpeg/FFprobe.

   ```sh
   python tools/yesterkeat-intercom.py path/to/dry-take.mp3 path/to/intercom-master.mp3
   ```

   The preset matches the Backrooms and Sales Rep 101 intercom cues with bandpass EQ, gentle saturation,
   and low-mix radio distortion. It rejects tagged exports and protects existing output files.
   Keep the MP3’s preset tag and use the dry original for revisions. For older exports whose tags are
   missing, check the source provenance before processing.
3. In the cue manifest, set `speaker` to `Yesterkeat` and set `media.intercomProcessed` to `true` for
   an offline intercom master. Keatland keeps the positional PA and room sound and bypasses the live
   PA bandpass for that asset. Existing dry Yesterkeat cues still use the live PA bandpass.
4. Play through the sequence with Web Audio enabled and check the word boundaries, captions,
   speaker positions, and physical beats. Open the training checkpoint directly to audition
   the intercom after a cold load.

[Play Accumulation](https://keatbmc-prog.github.io/keatland/?realm=works&checkpoint=accumulation) ·
[Play the training announcement beat](https://keatbmc-prog.github.io/keatland/?realm=works&checkpoint=accumulation.training)
