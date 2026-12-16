// Revised Hybrid Part Two, following the business card at the reception handoff.
const beat = (id, steps) => ({ id, attended: true, steps });
const at = (seconds, name, id) => ({
  seconds,
  actions: [
    ...(name ? [{ type: 'blocking', name }] : []),
    ...(id ? [{ type: 'dialogue', id: 'risk2.' + id }] : []),
  ],
});

export const riskBeats = [
  beat('converter', [
    at(0, 'curb', 'possess'), at(.45, 'to-keaten'), at(0, null, 'who'),
    at(1.55, 'hold-music', 'hold'), at(0, 'phone', 'phone'),
    at(6.1, 'attendant-enters'), at(2.1, 'return-converter'),
    at(0, 'weigh', 'lighter'), at(2.15, 'projects'), at(0, 'platinum', 'platinum'),
    at(.7, 'grinder'), at(0, 'to-keaten', 'operations'),
  ]),
  beat('evidence', [
    at(0, 'question', 'clay'), at(0, 'shape', 'dorodango'), at(0, 'burnish', 'burnish'),
    at(2.25, 'projects'), at(0, 'window-point', 'that'),
    at(0, 'offer-sphere', 'gift'), at(1.35, 'take-sphere'), at(0, 'inspect-sphere', 'thanks'),
    at(0, null, 'office'), at(0, null, 'dirt'), at(0, null, 'value'),
    at(0, null, 'priceless'), at(0, null, 'likelihood'),
    at(.36, 'watch-sphere'), at(0, null, 'feces'), at(.48, 'freeze-sphere'),
    at(0, 'to-keaten', 'keaten'), at(0, 'inspect-sphere', 'watched'),
    at(0, 'to-keaten', 'appraise'), at(0, 'inspect-sphere', 'called'),
    at(.75, 'put-sphere-down'), at(0, null, 'evidence'), at(1.35, 'second-card'),
  ]),
  beat('humane-realizations', [
    at(6.2, 'to-desk'), at(1.13, 'sit'), at(.55), at(1.4, 'turn-plaque'),
    at(.72), at(0, 'read-plaque', 'hr'), at(0, 'gesture-desk', 'development'),
    at(0, 'survey', 'metaphor'), at(.72, 'collapse'), at(2.08, 'growth'),
    at(0, 'window-point', 'shout'), at(.65, 'stand'), at(.65, 'try-leaving', 'out'),
    at(0, 'stop-keaten', 'your-office'),
  ]),
  beat('tomorrow', [
    at(0, 'seal', 'prison'), at(.6, 'scan-room'), at(0, 'to-moss', 'exit'),
    at(1, 'unfold-map'), at(0, 'read-map', 'tomorrow'),
    at(0, 'to-moss', 'time'), at(.32), at(0, 'fold-map', 'fuck'),
    at(.38), at(8.3, 'to-corridor'), at(2.45, 'corridor-projects'), at(0, 'end'),
  ]),
];
