import './reception.css';

const leafTitles = [
  'Released evidence, exhibits 01–04',
  'Released evidence, exhibits 09–12',
  'Released evidence, exhibits 17–20',
  'Assessment of released material',
  'Before Keatland / Continuation',
];

export function renderDossier(container, button) {
  let index = 0;
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Dossier pages');
  const previous = button('Previous', () => show(index - 1));
  const next = button('Next', () => show(index + 1));
  const label = document.createElement('span');
  label.setAttribute('aria-live', 'polite');
  nav.append(previous, label, next);
  const viewport = document.createElement('div');
  viewport.className = 'dossier-leaf';
  const leaf = document.createElement('img');
  leaf.width = 1422;
  leaf.height = 1840;
  viewport.append(leaf);
  const enlarge = button('Enlarge', () => {
    enlarge.textContent = viewport.classList.toggle('enlarged') ? 'Fit to width' : 'Enlarge';
  });
  container.classList.add('dossier-reader');
  container.append(nav, viewport, enlarge);
  function show(page) {
    index = page;
    previous.disabled = index === 0;
    next.disabled = index === leafTitles.length - 1;
    label.textContent = `Leaf ${index + 1} of ${leafTitles.length}`;
    leaf.alt = leafTitles[index];
    leaf.src = `${import.meta.env.BASE_URL}story/dossier/leaf-${index + 1}.webp`;
    viewport.scrollTo(0, 0);
  }
  show(0);
}
