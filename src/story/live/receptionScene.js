// Revised Hybrid, dossier leaf 05 and the opening of Part Two, p. 1.
const step = (seconds, ...actions) => ({ seconds, actions });
const cue = id => ({ type: 'dialogue', id });
const play = name => ({ type: 'blocking', name });
const beat = (id, steps) => ({ id, attended: true, steps });

export const receptionBeats = [
  beat('merchandise', [
    step(1.1, play('sorting')),
    step(0, cue('reception.stickers'), play('look-up')),
    step(.65, play('file-assessment')),
    step(0, cue('reception.order')),
    step(2.9, play('exchange')),
  ]),
  beat('parking', [
    step(0, cue('reception.parking'), play('validation')),
    step(.7, play('smile')),
    step(0, cue('reception.valet')),
    step(.45),
    step(0, cue('reception.no-validation')),
    step(.40),
    step(0, cue('reception.no-valet')),
    step(.38),
    step(0, cue('reception.jacked')),
  ]),
  beat('curb', [
    step(2.75, play('walk-to-window')),
    step(1.15, play('empty-curb')),
    step(0, cue('reception.okay')),
    step(.82, play('lectern')),
    step(0, cue('reception.lectern')),
  ]),
  beat('risk-handoff', [
    step(3.0, play('back-to-counter')),
    step(1.52, play('remove-lanyard')),
    step(0, cue('risk.request')),
    step(.75),
    step(0, cue('risk.reconsider'), play('check-curb')),
    step(1.8, play('business-card')),
    step(0, cue('risk.wrong-department')),
    step(.55, play('hold-on-card')),
  ]),
];
