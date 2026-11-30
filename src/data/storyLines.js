// Everything the story realm SAYS lives here, so it can be edited without touching the builders.
// The words come straight from the Keatland story, Part Two ("Welcome to Keatland") and Part
// Three ("Backrooms and Sales Rep 101"). Nothing is shown in a UI panel: these strings are painted
// onto signs, brochures, sticky notes and plaques, scrolled on the announcement boards under
// Yesterkeat's ceiling speakers, or shouted by Dale (hand-lettered in the air beside him).
//
// Optional `audio` on a Yesterkeat line: a recorded file in public/voice/ (e.g. 'voice/yk-attention.mp3').
// When present it plays through the ceiling-speaker (PA) chain instead of the browser's speech
// synthesiser. Leave it undefined to use speech synthesis (when the browser has a voice).

/** Yesterkeat over the ceiling speakers. `id` is used by triggers in the backrooms/reception. */
export const YESTERKEAT = [
  { id: 'attention', text: 'ATTENTION KEATLAND EMPLOYEES. Any employee who successfully makes a sale this week will be entered for a chance to win an ALL-EXPENSES-PAID, LUXURIOUS vacation to… FREEDOMLAND!' },
  { id: 'eligibility', text: 'Eligibility restrictions apply.' },
  { id: 'employed', text: 'Employees must remain employed through date of travel.' },
  { id: 'ethics', text: 'Keatland reminds employees that ethical sales practices are strongly suggested wherever economically feasible.' },
  { id: 'remaining', text: '{n} minutes remaining.' }, // n starts at Seven and counts down in real minutes
  { id: 'remaining1', text: 'One minute remaining.' },
  { id: 'myth', text: 'Linear time is a myth.' },
];
/** Spoken numbers for the countdown. */
export const NUMBER_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
/** Seconds between unprompted announcements in the backrooms (min, max). */
export const YESTERKEAT_SCHEDULE = [55, 110];

/** Dale from Building C. `mood` picks when he says it. */
export const DALE = {
  notice: ['HEYHEYHEYHEYHEY. YOU. YOU YOU. YOU GOT ANY SMOKES?', 'Hey man, you got like… a cigarette? Or five dollars? Or a cordless drill you ain’t using?'],
  chase: ['HEY, CAN I BORROW SOMEDAT?', 'WAIT WAIT WAIT! I JUST NEEDA BORROW IT!', 'SOMEDAT!', 'YOU KNOW. SOME. DAT.', 'Or five dollars?', 'YOU GOT ANY SMOKES?'],
  caught: ['…is it somedat?', 'I GOT TWELVE DOLLARS.', 'Are y’all on drugs too?'],
  badge: ['Found it.', 'Yeah.'],
  hearsVoice: ['SEE? THEY HEAR IT TOO.', 'I NEVER NOT HEAR IT. Prolly the drugs.'],
  idle: ['…he makin somedat.', 'I GOT TWELVE DOLLARS AND THIS!'],
  giveUp: ['…you got one?', 'Then why the fuck would I buy it?'],
};

/** Signs and printed matter. Arrays are lines. */
export const SIGNS = {
  // exterior
  motorsPylon: ['KEATLAND', 'MOTORS'],
  motorsLetterBoard: ['KEATLAND OPERATIONS DEPT.', 'Manifest Discrepancy.', "That's basically where I just fuck stuff up."],
  reception: 'KEATLAND RECEPTION',
  facadeServices: ['SALES', 'SERVICE', 'PARTS', 'WHATEVER'],
  valetPlacard: 'VALET',
  valetSticky: ['To be is to know.'],
  curbPaint: 'VALET PARKING ONLY',
  lotSign: ['VISITOR PARKING', 'Who needs it done proper', "when you're just this good", 'at doing'],
  riskSign: ["There's no such thing as wrong.", "There's just other options."],
  // reception
  banner: ['KEATLAND OPERATIONS DEPARTMENT', 'A living digital embodiment', 'of my noggin.'],
  stickers: ['Every time you remember again,', "it's a memory of the memory."],
  lanyard: 'KEATLAND OPERATIONS',
  pretzel: 'HUMAN PRETZEL',
  businessCard: ['KEATEN', 'HEAD OF MANAGED RISKS', 'Keatland Operations Department'],
  validate: ['Even if the world around you', "becomes so insane that everything's mundane…", 'when crazy becomes normal, just go beyond,', 'even if that means going back', 'to being normal.'],
  converterTag: ['…Why is it lighter?'],
  dorodango: ['A sufficiently accurate', 'description of a thing', 'can cause it to exist,', 'even if it never physically did.'],
  plaqueFront: 'CEO',
  plaqueBack: 'HUMANE REALIZATIONS',
  hrBox: ['HR', 'Humane Realizations', '(We’re People Too)'],
  feelings: ['FEELINGS', 'GO', 'HERE'],
  complaints: 'COMPLAINTS',
  careerLadder: ['Good lord. I can easily imagine', 'a century or 6 after my passing', 'I’ll be reviewed as a truly', 'intelligible sayer of lines truly', 'forged from words that were indeed', 'assembled by letters.', 'For the most part.', 'Letters and occasional squiggles'],
  hrPoster: ['Each new word is a window.', 'Each new underlying meaning', 'a gateway to different and', 'diverse ways of perceiving.'],
  pretzelPoster: ['A good story ain’t just say', 'the thing and move past it.', 'You let it exist', 'through its actions.'],
  errorPoster: ['My emotional experience felt true,', 'yet my interpretation of it', 'was wrong.'],
  specsPoster: ["I don't consider it a ceiling", 'if I can touch it.'],
  metaphor: ['The place exists whether', 'the visitor understands it or not.'],
  map: ['KEATLAND FACILITIES', 'YOU ARE HERE:', 'They simply exist, and that is', 'their measure of the', 'universal flow.', 'NEAREST EXIT:', 'TOMORROW', '*Linear time is a myth lol.'],
  holdMusic: 'We fuck things up…',
  // backrooms
  graffitiMiddle: ['The answer is within', 'the existence, and only', 'in the being can you', 'perceive the being.'],
  graffitiRelative: ['Identities aren’t a concrete', 'attribute of a person.'],
  graffitiStart: ["If a belief doesn't serve you", "any longer, let it go."],
  graffitiBeliefs: ['Beliefs are instruments,', 'not obligations.'],
  treesGraffiti: ['I get to be a figment', 'of my own imagination.'],
  doormat: ['Understanding is not a', 'prerequisite for existence.'],
  locked: 'Locked.',
  wetFloor: ['CAUTION', 'WET FLOOR'],
  feverDream: ['In the pursuit to learn inside of science', 'it’s an honor to feel as if you are a fool.'],
  accounting: 'ACCOUNTING',
  authorized: ['AUTHORIZED', 'PERSONNEL ONLY'],
  brochureFront: ['2026', 'KEATLAND MOTORS', 'PRE-OWNED · PRE-JACKED · POST-CATALYTIC'],
  brochureBack: ['You’re going to make me', 'sell my own stolen car.'],
  clipboard: ['DALE WILL HAVE $11', 'AT 3:17 A.M.'],
  penTag: ['Moss v3.5', 'RIP, good bot.', 'heart of a dying star', 'TSA cannot detect it'],
  haveASeat: ['Have a seat, Moss.'],
  salesPoster: ['I digress and spiral and say', 'redundant shit, but kind of goes', 'with the whole story, I guess.'],
  freedomland: 'FREEDOMLAND',
  freedomTag: ['LET GO.', 'MOVE FORWARD.', 'BE FREE.'],
  benefits: ['To think is to rationalize ideas', 'and to feel is to', 'rationalize input.'],
  everything: ['Everything I do brings me back', 'to the same fucking doorstep.'],
  exitTomorrow: ['EXIT'],
  exitSub: ['NEAREST EXIT: TOMORROW'],
  works: ['CATECHOLAMINE WORKS'],
  worksSub: ['DO NOT LICK THE EQUIPMENT'],
  buildingC: ['BUILDING C →'],
  failurePoster: ['Failure is an inconvenient', 'form of discovery.'],
  polishPoster: ['Polish the execution', 'without domesticating', 'the imagination.'],
};

