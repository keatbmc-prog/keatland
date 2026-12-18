// Revised Hybrid, pages 20–23. The last beat ends on the closed intake doors.
const beat = (id, steps) => ({ id, attended: true, steps });
const step = (seconds, blocking, id) => ({
  seconds,
  actions: [
    ...(blocking ? [{ type: 'blocking', name: blocking }] : []),
    ...(id ? [{ type: 'dialogue', id: 'works.' + id }] : []),
  ],
});

export const worksBeats = [
  beat('gantry', [
    step(.7), step(3.9, 'reveal'), step(0, 'welcome', 'welcome'),
    step(.65, 'hold-welcome'), step(3, 'descend'),
    step(0, 'source', 'local'), step(.5), step(0, 'question', 'where'),
    step(0, 'floor'), step(0, 'tyrosine', 'tyrosine'),
    step(0, 'notice-dale', 'dont-touch'), step(0, 'grab-wheel', 'aint-touching'),
    step(0, 'show-hand', 'holding'), step(0, 'inspect', 'seeing'),
    step(0, 'protest', 'is-touching'), step(.28),
    step(9, 'manufacture', 'process'),
  ]),
  beat('line', [
    step(8.25, 'products'), step(0, 'question', 'punctuation'),
    step(0, 'agree', 'precisely'), step(.6, 'check-dale'),
    step(0, null, 'dale'), step(0, 'look-back', 'what'),
    step(0, 'show-hand', 'off'), step(0, 'inspect', 'nothing'),
    step(.8, 'machine'), step(.58, 'first-squeak'), step(.35),
    step(1.1, 'quarter-turn'), step(0, 'caught', 'caught'),
    step(0, 'inspect', 'seeing-again'), step(0, 'protest', 'back'),
  ]),
  beat('bypass', [
    step(1.4, 'hesitate'), step(1.3, 'open-bypass'), step(.5, 'alarms'),
    step(0, 'worker', 'worker'), step(0, 'deny', 'denial'),
    step(1.55, 'pressure'), step(0, 'gauge', 'hey'),
    step(0, 'warn', 'dont'), step(.28), step(0, 'gauge', 'hey-again'),
    step(0, 'warn', 'dale-shout'), step(0, 'free-hand', 'something'),
    step(1.75, 'rumble'), step(0, 'confront', 'wonk-ass'),
    step(1.6, 'doors'),
  ]),
];
