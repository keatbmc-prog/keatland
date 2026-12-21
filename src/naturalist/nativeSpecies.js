// A native species has one catalogue card. A living specimen supplies a field
// note only for the form and conditions the player can actually see.
export const CINDERPEED = {
  id: 'cinderpeed',
  category: 'animal',
  label: 'Cinderpeed',
  status: 'Native to Keatland',
  photo: 'cinderpeed-field-study.webp',
  imageAlt: 'Ink study of the Cinderpeed’s jointed legs and ember-lit charcoal plates.',
};

export const NATIVE_SPECIES = [CINDERPEED];

const cinderpeedForms = [
  {
    id: 'cinder', size: 'About a handspan.',
    appearance: 'A short run of charcoal-black plates with orange light at the seams. Paired legs and two fine feelers.',
    note: 'I mistook it for a coal until the legs moved. The light stays between the plates even when it crosses cold dirt.',
  },
  {
    id: 'hand-length', size: 'About 30 centimetres.',
    appearance: 'Rounded, overlapping plates. The legs are fine at the tips and thickest where they meet the body.',
    note: 'The front feet set the pace. I could follow the ripple of the step almost to the tail.',
  },
  {
    id: 'arm-length', size: 'Roughly half a metre.',
    appearance: 'A low, flexible body with a broad head and a longer train of red seams.',
    note: 'At a turn the plates slide past one another. The light keeps its place in the seams, as far as I can tell.',
  },
  {
    id: 'long-bodied', size: 'Between one and two metres.',
    appearance: 'Heavy plates over slender, jointed legs. The tail tapers, and each bend opens a little red along one edge.',
    note: 'I used the anvil as a rule. I checked the length of the anvil afterward.',
  },
  {
    id: 'bay-length', size: 'Four or five metres.',
    appearance: 'Broad, overlapping armour. There is enough space between the feet to see each wave of steps travel along the body.',
    note: 'I could keep track of the head or the tail. Each time I looked back for the other, it had rounded something.',
  },
  {
    id: 'shop-length', size: 'About ten metres, with much of the body bent out of sight.',
    appearance: 'The plates are about as broad as a boot is long. The feet still touch down in the same staggered rhythm.',
    note: 'I drew the bend around the anvil and ran out of paper before the legs did.',
  },
  {
    id: 'tree-length', size: 'Several tens of metres.',
    appearance: 'A thick chain of dark plates with red showing through the joints. The legs are now tall enough to read against the trees.',
    note: 'I took a tree as a reference. The tree was useful until the body went behind the next three.',
  },
  {
    id: 'woodland-length', size: 'On the order of a hundred metres or more.',
    appearance: 'Wide-set legs under a long ridge of charcoal plates. The gaps still show orange when the body bends.',
    note: 'I measured its crossing by the gaps in the trees. I have a good measurement for the gaps.',
  },
  {
    id: 'sky-spanning', size: 'At least hundreds of metres in view. Total length could not be established.',
    appearance: 'Dark masses separated by orange bands, moving in sequence high beyond the roofline.',
    note: 'The roof was a poor ruler. The treeline was worse. I put down the pencil to steady the page and the bands were still passing.',
  },
];

const sightings = {
  floor: { habitat: 'Dirt floor of the Cinder Smith’s lean-to.', behavior: 'Crawling with successive pairs of legs stepping in waves.' },
  anvil: { habitat: 'Packed dirt beside the anvil, in the Cinder Smith’s lean-to.', behavior: 'Following a low, curving path around the anvil.' },
  scale: { habitat: 'Forge scale on the workshop floor.', behavior: 'Passing low across the scattered scale.' },
  warmth: { habitat: 'The work area near heated stock.', behavior: 'Passing close to the hot work.' },
  wall: { habitat: 'Inside face of the workshop wall.', behavior: 'Climbing with the body held close to the wall.' },
  rafters: { habitat: 'Underside of the workshop roof.', behavior: 'Crossing the rafters with the legs above the body.' },
  woods: { habitat: 'Ground beyond the open front of the workshop, among the post oaks.', behavior: 'Crossing the woodland in a continuous, undulating line.' },
  sky: { habitat: 'Open sky beyond the workshop clearing.', behavior: 'Passing rapidly across the skyline. A low rumble rose to a clatter as the bands crossed.' },
};

export function cinderpeedNote(form, setting) {
  return { ...cinderpeedForms[form], ...sightings[setting] };
}
