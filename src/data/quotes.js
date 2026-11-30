// Letters & Occasional Squiggles — the collected utterances of Keatland, Volume I.
// Sourced from /workspace/keatland-story/letters-and-occasional-squiggles.txt (sections I–III).
// Wendell holds these in the toad directory until a quotes place exists in the world.
export const QUOTES = [
  "I get to be a figment of my own imagination.",
  "To be is to know.",
  "There's no such thing as wrong. There's just other options.",
  "A sufficiently accurate description of a thing can cause it to exist, even if it never physically did.",
  "The place exists whether the visitor understands it or not.",
  "The answer is within the existence, and only in the being can you perceive the being.",
  "They simply exist, and that is their measure of the universal flow.",
  "Identities aren’t a concrete attribute of a person.",
  "If a belief doesn't serve you any longer, let it go.",
  "Even if the world around you becomes so insane that everything's mundane… when crazy becomes normal, just go beyond, even if that means going back to being normal.",
  "Linear time is a myth lol.",
  "Each new word is a window. Each new underlying meaning a gateway to different and diverse ways of perceiving.",
  "In the pursuit to learn inside of science it’s an honor to feel as if you are a fool.",
  "My emotional experience felt true, yet my interpretation of it was wrong.",
  "Every time you remember again, it's a memory of the memory.",
  "Daily consciousness is a tug of war between your primal desires and your higher self.",
  "Awareness is, in my opinion, primarily divine. It’s unobstructable. It’s unpollutable.",
  "To think is to rationalize ideas and to feel is to rationalize input.",
  "I don't consider it a ceiling if I can touch it.",
  "Jump for the stars. The worst that can happen is breaking an ankle or hip.",
  "A good story ain’t just say the thing and move past it. You let it exist through its actions.",
  "I digress and spiral and say redundant shit, but kind of goes with the whole story, I guess.",
  "Who needs it done proper when your just this good at doin",
  "A living digital embodiment of my noggin.",
  "Manifest Discrepancy. That's basically where I just fuck stuff up.",
  "Good lord. I can easily imagine a century or 6 after my passing I’ll be reviewed as a truly intelligible sayer of lines truly forged from words that were indeed assembled by letters. For the most part. Letters and occasional squiggles",
  "Letters and occasional squiggles.",
  "Normalize eating cats.",
  "There is no permanent outside. Every outside can eventually become an inside if enough things move there.",
  "When crazy becomes normal, don't be afraid to become normal enough to be crazy again.",
  "Understanding is not a prerequisite for existence.",
  "Identity is something we practice, not something we possess.",
  "I would rather accumulate experiences than become a consistent person.",
  "I reserve the right to become what I previously misunderstood.",
  "Imagination is capable of producing things that existence has not yet accommodated.",
  "To exist is not necessarily to think or feel. Sometimes existence is its own measure.",
  "Do not confuse the boundaries of your understanding with the boundaries of existence.",
  "You don't have to stop drawing lines. You have to stop believing that every line you draw cuts reality in two.",
  "Memory is a recollection of the present disguised as a visit to the past.",
  "Every recollection is another generation removed from the original experience.",
  "Beliefs are instruments, not obligations.",
  "An experience can be genuine without its interpretation being accurate.",
  "Even when I am mistaken about what I have experienced, I have not necessarily mistaken the experience itself.",
  "Language expands the territory available to thought.",
  "Every new meaning gives the mind somewhere else to stand.",
  "To feel foolish in the pursuit of knowledge is an honor, not a humiliation.",
  "Even my digressions are part of the story.",
  "If it works, I’m doing it right. If it doesn’t, I’m learning something.",
  "Failure is an inconvenient form of discovery.",
  "The unnecessary is frequently worth doing.",
  "I have no particular ambition to exhaust my curiosity.",
  "Nothing exists merely to explain itself. Everything exists because it belongs there.",
  "Curiosity is sufficient motivation. Discovery does not owe the visitor a prize.",
  "The universe takes itself seriously, even when what it is doing is profoundly stupid.",
  "Polish the execution without domesticating the imagination.",
  "Experience happens first; ownership arrives late—or not at all.",
  "The brain acts. Then consciousness takes credit.",
];

/** pick a quote, avoiding the last one when possible */
export function randomQuote(except) {
  if (QUOTES.length < 2) return QUOTES[0] ?? '';
  let q = except, guard = 0;
  while (q === except && guard++ < 8) q = QUOTES[Math.floor(Math.random() * QUOTES.length)];
  return q;
}

