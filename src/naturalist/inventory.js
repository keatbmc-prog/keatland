import { BACKPACK, JOURNAL } from './fieldNotes.js';
import './inventory.css';
import { propName, propPreview } from './propPreview.js';

const SECTIONS = { mushroom: 'Fungi', plant: 'Plants' };
const sectionFor = (entry) => SECTIONS[entry.category] ||
  (['bones', 'nest', 'galleries', 'person'].includes(entry.category) ? 'Other' : 'Animals');
const ITEMS = {
  [JOURNAL]: { label: 'Observation journal', view: 'journal' },
};

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

export class Inventory {
  constructor({ notes, backpack, canOpen, suspend, resume }) {
    Object.assign(this, { notes, backpack, canOpen, suspend, resume });
    this.entries = [];
    this.tab = 'Animals';
    this.button = node('button', null, 'field-pack');
    this.button.type = 'button';
    this.button.hidden = true;
    this.button.setAttribute('aria-label', 'Backpack');
    this.button.setAttribute('aria-keyshortcuts', 'I');
    const mark = node('span', null, 'field-pack-mark');
    mark.setAttribute('aria-hidden', 'true');
    this.button.append(mark);
    this.button.addEventListener('click', () => this.show('pack'));
    this.dialog = node('dialog', null, 'field-dialog');
    this.dialog.setAttribute('aria-labelledby', 'field-title');
    this.dialog.addEventListener('close', () => {
      const relock = this.relock;
      this.relock = false;
      this.resume(relock);
    });
    document.body.append(this.button, this.dialog);
    addEventListener('keydown', (e) => {
      if (e.repeat || !['KeyI', 'KeyJ'].includes(e.code) || document.activeElement?.matches('input, textarea, select, [contenteditable]')) return;
      const view = e.code === 'KeyI' ? 'pack' : 'journal';
      if (this.open && this.view === view) this.dialog.close();
      else this.show(view);
    });
  }

  get open() { return this.dialog.open; }

  refreshButton(entered) { this.button.hidden = !entered || !this.notes.has(BACKPACK); }

  show(view, entry, observation) {
    if (view === 'pack' && !this.notes.has(BACKPACK)) return;
    if ((view === 'journal' || view === 'specimen') && !this.notes.has(JOURNAL)) return;
    if (!this.open) {
      if (!this.canOpen()) return;
      this.relock = this.suspend();
      this.dialog.showModal();
    }
    this.view = view;
    this.dialog.dataset.view = view;
    const header = node('header');
    if (view !== 'pack' && view !== 'dossier') header.append(this.control('Backpack', () => this.show('pack')));
    const title = node('h2', { pack: 'Backpack', journal: 'Observation journal', specimen: 'Field observation', dossier: 'Office of Records / K-001' }[view]);
    title.id = 'field-title';
    header.append(title, this.control('Close', () => this.dialog.close()));
    const body = node('div', null, 'field-pages');
    this.dialog.replaceChildren(header, body);
    header.lastElementChild.focus({ preventScroll: true });
    if (view === 'pack') {
      const held = Object.entries(ITEMS).filter(([id]) => this.notes.has(id));
      for (const [, item] of held) body.append(this.control(item.label, () => this.show(item.view), 'field-item'));
      this.packObjects(body);
    } else if (view === 'journal') {
      this.pages(body);
    } else if (view === 'dossier') {
      entry(body, this.control.bind(this));
    } else {
      this.card(body, entry, observation ? [observation] : []);
      const recorded = this.notes.hasObservation(entry.id, observation?.id);
      body.append(this.control(recorded ? 'Open journal' : 'Record in journal', () => {
        if (!recorded) this.notes.record(entry.id, observation);
        this.tab = sectionFor(entry);
        this.show('journal');
      }));
    }
  }

  packObjects(body) {
    const pack = this.backpack;
    pack.load();
    const stored = pack.items(), inHand = pack.held();
    const usage = node('label', 'Space used', 'pack-capacity');
    const meter = node('meter');
    meter.max = pack.capacity;
    meter.value = pack.used();
    usage.append(meter);
    body.append(usage);

    const status = node('p', '', 'pack-status');
    status.setAttribute('role', 'status');
    if (inHand) {
      const issue = pack.stowIssue();
      const stow = this.control('Stow ' + propName(inHand).toLowerCase(), () => {
        const error = pack.stow();
        if (error) status.textContent = error;
        else this.show('pack');
      }, 'pack-stow');
      stow.disabled = !!issue;
      body.append(stow);
      if (issue) status.textContent = issue;
    }
    if (stored.length && inHand && !status.textContent) status.textContent = 'Free your hand to take an object out.';
    body.append(status);

    if (!stored.length) {
      if (!this.notes.has(JOURNAL)) body.append(node('p', 'The backpack is empty.'));
      return;
    }
    const grid = node('div', null, 'pack-objects');
    for (const b of stored) {
      const name = propName(b);
      const take = this.control('', () => {
        const error = pack.take(b);
        if (error) status.textContent = error;
        else this.dialog.close();
      }, 'pack-object');
      take.setAttribute('aria-label', 'Take out ' + name.toLowerCase());
      take.disabled = !!inHand;
      const img = node('img');
      img.alt = '';
      img.src = propPreview(b);
      take.append(img, node('span', name));
      grid.append(take);
    }
    body.append(grid);
  }

  control(label, action, className) {
    const button = node('button', label, className);
    button.addEventListener('click', action);
    return button;
  }

  pages(body) {
    const groups = new Map([['Animals', []], ['Fungi', []], ['Plants', []]]);
    for (const entry of this.entries) {
      const name = sectionFor(entry);
      if (!groups.has(name)) groups.set(name, []);
      if (this.notes.hasObservation(entry.id)) groups.get(name).push(entry);
    }
    const nav = node('nav');
    nav.setAttribute('aria-label', 'Observation categories');
    for (const name of groups.keys()) {
      const button = this.control(name, () => {
        this.tab = name;
        body.replaceChildren();
        this.pages(body);
        body.querySelector('[aria-pressed="true"]').focus();
      });
      button.setAttribute('aria-pressed', String(name === this.tab));
      nav.append(button);
    }
    body.append(nav);
    const grid = node('div', null, 'field-entries');
    body.append(grid);
    const records = groups.get(this.tab) ?? [];
    if (!records.length) grid.append(node('p', 'No observations yet.'));
    for (const entry of records) this.card(grid, entry, this.notes.observations(entry.id));
  }

  card(parent, entry, observations = []) {
    const card = node('article');
    if (entry.photo || (!entry.placeholder && !entry.noPhoto)) {
      const img = node('img');
      img.alt = entry.imageAlt ?? entry.label;
      img.loading = 'lazy';
      img.src = './encounters/photos/' + (entry.photo || entry.id + '.jpg');
      img.addEventListener('error', () => img.remove());
      card.append(img);
    }
    const name = node('h3', entry.label);
    if (entry.scientificName) name.style.fontStyle = 'italic';
    card.append(name);
    if (entry.binomial) {
      const latin = node('small', entry.binomial, 'field-binomial');
      latin.style.fontStyle = 'italic';
      latin.style.display = 'block';
      card.append(latin);
    }
    if (entry.status) {
      const status = node('small', entry.status, 'field-status');
      status.style.display = 'block';
      card.append(status);
    }
    if (entry.provisional) card.append(node('small', 'Provisional identification'));
    if (entry.note) card.append(node('p', entry.note));
    if (entry.place || entry.year) card.append(node('small', [entry.place, entry.year].filter(Boolean).join(' · ')));
    if (entry.observed) card.append(node('small', entry.observed, 'field-observed'));
    for (const observation of observations) {
      const note = node('section', null, 'field-note');
      const facts = node('dl');
      for (const [key, label] of [['appearance', 'Appearance'], ['size', 'Estimated size'], ['habitat', 'Habitat'], ['behavior', 'Behavior']]) {
        facts.append(node('dt', label), node('dd', observation[key]));
      }
      note.append(facts, node('p', observation.note));
      card.append(note);
    }
    parent.append(card);
  }
}
