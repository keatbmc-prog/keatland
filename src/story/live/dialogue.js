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
      phone: cue.speaker === 'Reception phone', pa: cue.speaker === 'Yesterkeat',
    });
    const duration = audio?.duration ?? cue.seconds;
    lastCue = position;
    const subtitles = cue.subtitles;
    let piece = 0;
    words.textContent = subtitles?.[0].text ?? cue.text;
    placeholder.hidden = !!audio;
    for (const actor of cast) {
      actor.talk(duration);
      actor.talkLevel = audio ? 0 : undefined;
    }
    return {
      duration,
      clock: audio?.clock,
      update(_, elapsed) {
        if (audio) {
          const level = audio.update();
          for (const actor of cast) actor.talkLevel = level;
        }
        while (subtitles?.[piece + 1]?.at <= elapsed) {
          words.textContent = subtitles[++piece].text;
        }
      },
      finish() {
        audio?.stop();
        caption.hidden = true;
        for (const actor of cast) { actor.talkT = 0; actor.talkLevel = undefined; }
        lastCue = null;
      },
    };
  }
  return {
    dialogue,
    clear() { lastCue = null; caption.hidden = true; },
    present(camera, { hidden = false, air = null, distance = 14 } = {}) {
      const position = lastCue?.() ?? air?.at;
      caption.hidden = hidden || !position || camera.position.distanceToSquared(position) > distance * distance;
      if (air && !lastCue) { words.textContent = air.text; placeholder.hidden = true; }
    },
  };
}
