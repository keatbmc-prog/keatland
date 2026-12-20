import { readSceneProgress, rememberScene, SCENE_IDS } from '../story/live/sceneProgress.js';
import './arrivalMenu.css';

export const LOCATIONS = {
  hub: { name: 'Hub', description: 'Go straight to the lamp-lit cavern.' },
  cemetery: { name: 'Graveyard', description: 'Walk the original route into Keatland.' },
  gallery: { name: 'Gallery', description: 'Return to the photographs inside the cube.' },
  jungle: { name: 'Jungle', description: 'Follow the path beneath the canopy.' },
  story: { name: 'Keatland Motors', description: 'Return to the dealership lot.' },
  works: { name: 'Catecholamine Works', description: 'Enter the factory from the corridor.' },
  encounters: { name: 'Encounters', description: 'Return to the woods and their inhabitants.' },
  smithy: { name: 'Smithy', description: 'Return to the forge and your workbench.' },
  garden: { name: 'Living Sculpture Garden', description: 'Walk the stream through the sculpture garden.' },
};

const SCENES = {
  reception: { name: 'Reception', realm: 'story', image: 'reception' },
  risk: { name: 'Risk Management', realm: 'story', image: 'reception' },
  backrooms: { name: 'Backrooms', realm: 'story', image: 'backrooms' },
  sales: { name: 'Sales Rep 101', realm: 'story', image: 'backrooms' },
  works: { name: 'Gantry Introduction', realm: 'works' },
  accumulation: { name: 'Accumulation', realm: 'works', image: 'accumulation' },
  partFive: { name: 'Part Five A', realm: 'works', image: 'works' },
  jettison: { name: 'Cathartic Jettison Protocol', realm: 'works' },
  rockBottom: { name: 'Rock Bottom', realm: 'works' },
};

function card(action, title, description, image, experience) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'arrival-card';
  button.dataset.arrival = action;
  if (experience) button.dataset.experience = experience;

  const thumbnail = document.createElement('img');
  thumbnail.src = import.meta.env.BASE_URL + `arrival/${image}.webp`;
  thumbnail.alt = '';
  const label = document.createElement('span');
  label.className = 'arrival-card-copy';
  const heading = document.createElement('strong');
  heading.textContent = title;
  const detail = document.createElement('span');
  detail.textContent = description;
  label.append(heading, detail);
  button.append(thumbnail, label);
  return button;
}

function section(container, title, cards) {
  if (!cards.length) return;
  const heading = document.createElement('h3');
  heading.textContent = title;
  const list = document.createElement('div');
  list.className = 'arrival-stack';
  list.append(...cards);
  container.append(heading, list);
}

export function showArrivalMenu(saved, visited) {
  const menu = document.getElementById('arrival-options');
  const archive = document.getElementById('arrival-archive');
  const archiveList = document.getElementById('arrival-archive-list');
  const back = document.getElementById('arrival-back');
  const from = saved?.realm ?? 'hub';
  const revisit = card('revisit', 'Revisit Experiences', 'Return to places and stories you’ve found.', 'archive');
  revisit.setAttribute('aria-controls', archive.id);
  menu.append(
    card('continue', 'Continue', saved ? `Last saved in ${LOCATIONS[from].name}` : 'Return to the Hub', from === 'hub' ? 'archive' : from),
    card('hub', 'Return to Hub', LOCATIONS.hub.description, 'hub'),
    card('cemetery', 'Graveyard', LOCATIONS.cemetery.description, 'cemetery'),
    revisit,
  );

  // A pre-menu session might be the only record of an interrupted first beat.
  const previousScene = Object.hasOwn(SCENES, saved?.encounter) && SCENES[saved.encounter];
  if (previousScene?.realm === from) rememberScene(SCENE_IDS[saved.encounter]);
  const experiences = new Map();
  const storyCards = [];
  for (const [id, scene] of Object.entries(SCENES)) {
    const progress = readSceneProgress(SCENE_IDS[id]);
    if (!progress?.checkpoint && progress?.completed !== true && progress?.discovered !== true) continue;
    visited.add(scene.realm);
    experiences.set(`scene-${id}`, { realm: scene.realm, scene: id });
    const description = progress.checkpoint === 'complete' ? 'Return to the replay point.' : 'Return to your narrative checkpoint.';
    storyCards.push(card('experience', scene.name, description, scene.image ?? scene.realm, `scene-${id}`));
  }
  const placeCards = [];
  for (const [id, realm] of Object.entries(LOCATIONS)) {
    if (!visited.has(id)) continue;
    experiences.set(id, { realm: id });
    placeCards.push(card('experience', realm.name, realm.description, id, id));
  }
  section(archiveList, 'Places', placeCards);
  section(archiveList, 'Story encounters', storyCards);
  if (!experiences.size) {
    const empty = document.createElement('p');
    empty.textContent = 'The places and stories you find will appear here.';
    archiveList.append(empty);
  }

  function openArchive(open) {
    menu.hidden = open;
    archive.hidden = !open;
    document.getElementById('enter').scrollTop = 0;
    (open ? back : revisit).focus({ preventScroll: true });
  }
  revisit.addEventListener('click', () => openArchive(true));
  back.addEventListener('click', () => openArchive(false));
  archive.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); openArchive(false); }
  });
  document.getElementById('arrival-title').hidden = false;
  menu.hidden = false;
  return experiences;
}
