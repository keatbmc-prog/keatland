// Revised Hybrid Part Three, from the Freedomland announcement through the Works doors.
const beat = (id, steps) => ({ id, attended: true, steps });
const step = (seconds, blocking, id) => ({
  seconds,
  actions: [
    ...(blocking ? [{ type: 'blocking', name: blocking }] : []),
    ...(id ? [{ type: 'dialogue', id: 'sales.' + id }] : []),
  ],
});

export const salesBeats = [
  beat('desk', [
    step(.55, 'notice', 'keaten'), step(2.9, 'unpack'),
    step(1.15, 'chair', 'seat'), step(.45, 'desk-look', 'no-seat'),
    step(0, 'invite', 'seat-moss'), step(0, 'bewildered', 'desk'),
    step(0, 'beckon', 'call-dale'), step(0, 'approach', 'somedat'),
    step(0, null, 'yes-somedat'), step(1.5, 'sit'), step(1.25, 'brochure'),
    step(0, null, 'car'), step(0, 'tie', 'vacation'), step(0, null, 'from-here'),
    step(0, 'listen', 'real'), step(.35, 'pa'), step(0, null, 'eligibility'),
    step(0, 'grip', 'restrictions'), step(0, 'lamp', 'employment'),
    step(0, 'amused', 'doorstep'),
  ]),
  beat('demo', [
    step(0, 'produce-pen', 'magic'), step(0, 'inspect', 'relic'),
    step(0, null, 'star'), step(0, 'lean', 'memory'), step(0, 'raise-pen', 'tsa'),
    step(.6, 'pass-moss'), step(0, 'inspect', 'hate'), step(0, 'reach', 'have'),
    step(0, 'keep-away', 'respect'), step(.65, 'clipboard'),
    step(0, 'inspect', 'sales-101'), step(0, 'prompt', 'sell'),
    step(0, 'pitch', 'pitch'), step(0, 'inspect', 'write'),
    step(.55, 'click'), step(.28), step(.55, 'click'), step(.55),
    step(0, 'grip', 'features'), step(1.35, 'write-prophecy'), step(.36),
    step(0, 'shock', 'how'), step(0, 'prompt', 'future'), step(0, 'keep-away', 'value'),
    step(0, 'tie', 'benefits'), step(.36, 'pa'), step(0, null, 'ethical'),
    step(0, 'pitch', 'needs'), step(0, 'cash', 'twelve'), step(0, 'listen', 'wrong'),
    step(0, 'shush', 'steal'),
  ]),
  beat('sale', [
    step(0, 'take-pen', 'teach'), step(0, 'pass-dale', 'try'),
    step(.7, 'fail-write'), step(.3), step(.7, 'fail-write'),
    step(0, null, 'want-now'), step(.35), step(0, 'prompt', 'useless'),
    step(.65, 'fail-write'), step(0, 'throw-pen', 'drug-money'),
    step(0, 'inspect', 'worth'), step(.48), step(0, null, 'actually'),
    step(0, 'raise-pen', 'billions'), step(0, null, 'offer'), step(0, 'shock', 'fourteen'),
    step(0, 'gum', 'plus-gum'), step(0, 'see-gum', 'refuse'),
    step(0, 'inspect', 'priceless'), step(.32), step(0, 'pocket', 'buyer'),
    step(0, 'lunge', 'give-back'), step(0, 'stand', 'my-pen'),
    step(0, 'back-up', 'cant-afford'), step(0, 'point', 'our-pen'),
  ]),
  beat('pursuit', [
    step(1.15, 'overturn'), step(0, 'chase', 'scarcity'),
    step(0, 'look-back', 'threw'), step(0, null, 'couldnt'), step(0, null, 'lesson'),
    step(0, 'arrival'), step(.7, 'bump'),
  ]),
  beat('freedomland', [
    step(0, 'handle', 'where-keaten'), step(.45, 'pa'), step(0, null, 'seven'),
    step(.7, 'unfold'), step(0, 'call-back', 'dale'), step(0, null, 'yeah'),
    step(0, 'see-gum', 'cigarette'), step(0, 'call-back', 'got-one'), step(0, null, 'no-cigarette'),
    step(.28), step(0, null, 'why-buy'), step(.5), step(0, null, 'goddammit'),
    step(.6), step(0, null, 'too-much'), step(.8, 'works-crash'), step(0, null, 'crash'),
    step(0, 'toward-works', 'making'), step(0, 'threshold'),
    step(0, 'shield', 'jesus'),
  ]),
];
