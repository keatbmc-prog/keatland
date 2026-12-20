import opening from './openingDialogue.json';
import accumulation from './accumulationDialogue.json';
import sales from '../../story/live/salesDialogue.json';

// Revised Hybrid, Part Five A. Durations leave the quiet beats playable while the
// cast waits on the remaining takes. Recorded clips can take over the cue clock.
export const partFiveCues = {};
const action = name => ({ type: 'blocking', name });
const beat = (id, steps) => ({ id, steps });
const hold = (seconds, name) => ({ seconds, actions: name ? [action(name)] : [] });
function line(id, speaker, text, seconds, name) {
  partFiveCues[id] = { speaker, text, seconds, identifySpeaker: true, status: 'recording-unavailable' };
  return { seconds: 0, actions: [...(name ? [action(name)] : []), { type: 'dialogue', id }] };
}
const k = (id, text, seconds, name) => line(id, 'Keaten', text, seconds, name);
const m = (id, text, seconds, name) => line(id, 'Moss', text, seconds, name);
const d = (id, text, seconds, name) => line(id, 'Dale', text, seconds, name);
const y = (id, text, seconds, name) => line(id, 'Yesterkeat', text, seconds, name ?? 'pa');

export const partFiveBeats = [
  beat('future-keat', [
    y('nerd-response', 'Nerd? That’s something I’d expect you to say, Present You. But to me, you’re Future You. Think on that for a little bit, fucking square.', 8.4),
    hold(1.1),
    k('wait', '…wait.', 1.05, 'study-horn'),
    m('dont-first', 'Don’t.', .8),
    k('where-future', 'Where the fuck do I find future me?', 2.6, 'face-moss'),
    m('future-you', 'You’re future you.', 1.4, 'point-keaten'),
    k('no-aint', '…no the fuck I ain’t.', 1.9, 'look-down'),
    m('to-yesterkeat', 'To Yesterkeat you are.', 1.6),
    k('future-him', 'If I’m future him…', 1.75, 'study-horn'),
    m('dont-second', 'Don’t.', .8),
    k('past-me', '…and he’s past me…', 1.75, 'face-moss'),
    m('keaten', 'Keaten.', .9),
    k('present-me', '…but I’m present me…', 1.9),
    m('time-machine', 'DO NOT BUILD A TIME MACHINE OUT OF THIS.', 2.65),
    k('somewhere', 'Then somewhere there’s gotta be a motherfucker who’s future me to me.', 4.15, 'swim-board'),
    m('how-it-works', 'THAT IS NOT HOW IT WORKS.', 2.1, 'catch-board'),
    k('where-is-he', 'Then where is he?', 1.45),
    m('nowhere', 'NOWHERE YET.', 1.25),
    hold(3.4),
    k('from-ahead', '…so nobody’s running Keatland from up ahead?', 3.1),
    m('no', 'No.', .8),
    k('like-nobody', 'Like, nobody?', 1.35),
    m('headquarters', 'Nobody. Every Keaten who’s ever answered the phone thought he was Present Keaten. Yesterkeat wasn’t walking around thinking, ‘I’m Yesterkeat.’ That poor bastard thought he was headquarters.', 11.1),
    y('hear-you', 'I can fucking hear you.', 1.65),
    m('see', 'See?', .8),
    hold(2.1, 'try-pen'),
    hold(1.25, 'return-pen'),
    k('future-just', 'So Future Keat is just…', 2.0),
    m('employee', 'An employee who hasn’t clocked in yet.', 2.6, 'pedal'),
    hold(1.6, 'desk'),
    d('fucked-up', 'That’s fucked up.', 1.5),
    k('thank-dale', 'THANK YOU, DALE.', 1.5, 'point-dale'),
    d('clock-in', 'So like… when he clocks in, you get fired?', 3.0, 'release-paddle'),
    hold(2.1, 'still'),
    y('every-morning', 'Every fucking morning.', 1.7),
    hold(1.6),
    k('everybody-go', '…where the fuck does everybody go?', 2.85, 'see-door'),
  ]),
  beat('freedomland', [
    hold(7, 'approach-door'),
    d('opening', 'Y’all got an opening over there?', 2.4),
    m('three-inches', 'Not unless you’re three inches wide.', 2.2),
    hold(1.8, 'hang-ten'),
    hold(1.2, 'dive'),
    d('goin-under', '…he goin under?', 1.45),
    m('going-under', 'Yes, Dale. He’s going under.', 2.0),
    hold(2.4, 'wet-cigarette'),
    d('son-of', '…son of a bitch.', 1.7),
    hold(5.0, 'under'),
  ]),
  beat('chain', [
    hold(1.6, 'surface-chain'),
    k('got-something', 'GOT SOMETHING.', 1.4),
    m('what-is-it', 'What is it?', 1.2),
    hold(1.5, 'knock'),
    k('help', 'Help me pull.', 1.25),
    hold(7.2, 'climb-vat'),
    hold(3.0, 'gather-chain'),
    hold(1.15, 'tink'),
    d('important', '…that sound important?', 1.85),
    k('keep-pulling', 'KEEP PULLING.', 1.35),
    hold(2.15, 'heave'),
    hold(3.1, 'lift-stopper'),
  ]),
  beat('drain', [
    hold(.55),
    m('oh-fuck', 'OH FUCK.', 1.12, 'open-drain'),
    hold(2.25),
    m('drain-whole-time', 'YOU HAD A FUCKING DRAIN THIS WHOLE TIME?!', 2.8),
    k('forgot', 'Forgot.', .95, 'shrug'),
    m('endurance', 'YOU BUILT AN ENTIRE PHILOSOPHY OF ENDURANCE AROUND NOT REMEMBERING THE DRAIN?!', 4.55),
    d('deep', 'That’s kinda deep.', 1.45),
    m('shut-up', 'SHUT UP, DALE.', 1.3),
    hold(2.65, 'last-scrap'),
    k('go-on', 'Go on.', 1.25, 'shoo'),
    hold(2.0),
    k('git', 'Git.', .9, 'shoo'),
    hold(1.45, 'slurp'),
    hold(2.65, 'settle'),
  ]),
  beat('human-resources', [
    hold(2.9, 'climb-down'),
    hold(6.3, 'walk-door'),
    hold(2.25, 'try-handle'),
    m('locked', 'Still locked.', 1.3),
    d('stopper-goes', '…hey, anybody know where the stopper goes?', 2.9, 'see-drain'),
    hold(1.0),
    k('department', 'Somebody else’s department.', 1.85, 'hang-ten'),
    y('isnt', 'NO THE FUCK IT ISN’T.', 1.8),
    hold(1.0),
    d('am-i-fired', '…so am I fired, or are you fired?', 2.5, 'dale-asks'),
    hold(1.7),
    d('is-he-fired', 'Or is he fired?', 1.45, 'dale-horn'),
    y('technically', 'I’M NOT EVEN CURRENTLY EMPLOYED, TECHNICALLY,', 2.8),
    hold(.55),
    d('vacation', '…so we goin on vacation?', 2.0),
    hold(1.1),
    d('cigarettes', '…y’all got any cigarettes?', 2.0, 'check-pocket'),
    m('goddammit', 'GODDAMMIT, DALE.', 1.3),
    d('four-questions', 'What?! I asked four questions. Nobody answered shit.', 3.2),
    k('legitimate', 'Actually, that is a legitimate complaint against management.', 3.8),
    d('thank-you', 'Thank you.', 1.15),
    m('validate', 'DO NOT VALIDATE DALE.', 1.7),
    hold(2.45, 'complaint'),
    k('holy-shit', '…holy shit.', 1.35),
    m('first-process', 'Dale just created the first functioning administrative process in Keatland.', 4.25),
    d('get-cigarette', 'So I get a cigarette?', 1.8, 'check-pocket'),
    y('forwarded', 'Your complaint has been forwarded to the appropriate department.', 3.9),
    d('who', 'Who?', .8, 'dale-horn'),
    hold(.55),
    y('pa-dale', 'Dale.', .95, 'all-horns'),
    hold(1.35, 'shoulders'),
    d('fuck-this-job', '…man, fuck this job.', 1.95),
  ]),
];

partFiveCues['nerd-response'].subtitles = [
  { at: 0, text: 'Nerd? That’s something I’d expect you to say, Present You.' },
  { at: 3.35, text: 'But to me, you’re Future You.' },
  { at: 5.5, text: 'Think on that for a little bit, fucking square.' },
];
partFiveCues.headquarters.subtitles = [
  { at: 0, text: 'Nobody. Every Keaten who’s ever answered the phone thought he was Present Keaten.' },
  { at: 4.75, text: 'Yesterkeat wasn’t walking around thinking, ‘I’m Yesterkeat.’' },
  { at: 7.95, text: 'That poor bastard thought he was headquarters.' },
];

for (const [id, take] of Object.entries({
  'dont-first': opening['works.dont'],
  'dont-second': accumulation['accumulation.dont'],
  keaten: sales['sales.keaten'],
  no: sales['sales.no-seat'],
})) {
  const { media, source } = take;
  Object.assign(partFiveCues[id], { media, source, status: 'reused-pickup' });
}
