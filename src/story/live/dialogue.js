import { V } from '../kit.js';

export function buildCaptionSurface() {
  const caption = document.createElement('div');
  caption.className = 'reception-caption';
  caption.hidden = true;
  const words = document.createElement('span');
  const placeholder = document.createElement('small');
  placeholder.className = 'placeholder';
  placeholder.textContent = 'Subtitle placeholder';
  caption.append(words, placeholder);
  document.body.append(caption);
  return { caption, words, placeholder };
}

export function buildLiveDialogue({ sound, cues, actors, actorFor, sourceFor, surface }) {
  const { caption, words, placeholder } = surface;
  let lastCue = null;
  function dialogue({ id }, context) {
    const cue = cues[id];
    const cast = (actorFor ? actorFor(cue) : [actors[cue.speaker]]).filter(Boolean);
    const position = () => cast.length ? cast[0].head.getWorldPosition(V()) : sourceFor(cue, context);
    const audio = sound.dialogue(cue, position, {
      phone: cue.speaker === 'Reception phone', pa: cue.pa ?? cue.speaker === 'Yesterkeat',
    });
    // Shared lines keep a single caption, with each take placed at its own actor.
    const voices = [audio, ...(cue.additionalVoices ?? []).map((take, index) =>
      sound.dialogue(take, () => cast[index + 1].head.getWorldPosition(V())))];
    const duration = Math.max(audio?.duration ?? cue.seconds, ...voices.slice(1).map(voice => voice?.duration ?? 0));
    lastCue = position;
    const subtitles = cue.subtitles;
    let piece = 0;
    const captionText = text => cue.identifySpeaker ? `${cue.speaker} · ${text}` : text;
    words.textContent = captionText(subtitles?.[0].text ?? cue.text);
    placeholder.hidden = voices.some(Boolean);
    for (const [index, actor] of cast.entries()) {
      actor.talk(duration);
      actor.talkLevel = (voices.length === 1 ? audio : voices[index]) ? 0 : undefined;
    }
    return {
      duration,
      clock: voices.find(Boolean)?.clock,
      update(_, elapsed) {
        if (voices.length === 1) {
          const level = audio?.update();
          for (const actor of cast) actor.talkLevel = level;
        } else {
          for (const [index, actor] of cast.entries()) actor.talkLevel = voices[index]?.update();
        }
        while (subtitles?.[piece + 1]?.at <= elapsed) {
          words.textContent = captionText(subtitles[++piece].text);
        }
      },
      finish() {
        for (const voice of voices) voice?.stop();
        caption.hidden = true;
        for (const actor of cast) { actor.talkT = 0; actor.talkLevel = undefined; }
        lastCue = null;
      },
    };
  }
  return {
    dialogue,
    get speaking() { return lastCue !== null; },
    clear() { lastCue = null; caption.hidden = true; },
    present(camera, { hidden = false, air = null, distance = 14 } = {}) {
      const position = lastCue?.() ?? air?.at;
      caption.hidden = hidden || !position || camera.position.distanceToSquared(position) > distance * distance;
      if (air && !lastCue) { words.textContent = air.text; placeholder.hidden = true; }
    },
  };
}
