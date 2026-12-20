// Revised Hybrid Part Three, pages 10–13. The desk scene begins after this handoff.
const beat = (id, steps) => ({ id, attended: true, steps });
const step = (seconds, blocking, id) => ({
  seconds,
  actions: [
    ...(blocking ? [{ type: 'blocking', name: blocking }] : []),
    ...(id ? [{ type: 'dialogue', id: 'backrooms.' + id }] : []),
  ],
});

export const backroomsBeats = [
  beat('middle-rooms', [
    step(.52, 'listen'), step(0, 'keaten-stops', 'start'), step(8.5, 'dogleg'),
    step(0, 'study-hall', 'fever'), step(.42), step(0, 'moss-stops', 'wait'),
    step(0, 'moss-objects', 'front-back'), step(0, 'look-at-moss', 'moss'),
    step(0, 'point-wall', 'middle'), step(.7), step(0, 'point-wall', 'relative'),
    step(1.65, 'fall-tile'), step(0, 'look-up', 'motherfucker'), step(1.2),
  ]),
  beat('building-c', [
    step(4.3, 'approach-branches'), step(1.2, 'branch-movement'),
    step(0, 'see-branches', 'trees'), step(1.35, 'suspense'),
    step(0, 'near-voice', 'smokes'), step(0, 'dale-emerges', 'absolutely'),
    step(0, 'near-voice', 'entity'), step(0, 'moss-objects', 'dale'), step(.48),
    step(0, 'near-voice', 'drill'), step(0, 'back-away', 'actual-humans'),
    step(2.3, 'meet-dale'), step(0, 'badge', 'where'), step(0, 'shrug', 'found'),
    step(0, 'badge', 'wearing'), step(0, null, 'yeah'),
    step(3.35, 'projects'), step(0, null, 'hear'), step(0, 'listen', 'drugs'),
    step(.45), step(0, 'study-us', 'on-drugs'), step(0, null, 'no-dale'),
    step(0, 'brighten', 'borrow'), step(.2), step(0, 'grab-keaten', 'run'),
  ]),
  beat('pursuit', [
    step(4.4, 'start-chase'), step(0, null, 'wait-borrow'), step(0, 'look-back', 'what'),
    step(0, null, 'somedat'), step(0, 'look-back', 'what-somedat'),
    step(0, null, 'some-dat'), step(1.1, 'shove'), step(0, null, 'quantity'),
    step(.45), step(0, 'dale-points', 'they-hear'), step(0, 'look-back', 'keaten'),
    step(0, null, 'what-keaten'), step(0, 'look-back', 'works-here'),
    step(0, 'at-door'), step(.48, 'pa-crackle'), step(0, null, 'announcement'),
    step(0, null, 'announcement-sale'), step(0, null, 'announcement-vacation'),
    step(.64, 'pa-crackle'), step(0, 'stop-chase', 'freedomland'), step(2.15, 'dale-overshoots'), step(0, 'end'),
  ]),
];
