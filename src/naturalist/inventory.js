import { BACKPACK, JOURNAL } from './fieldNotes.js';
import './inventory.css';

const SECTIONS = { mushroom: 'Fungi', plant: 'Plants' };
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
  constructor({ notes, canOpen, suspend, resume }) {
    Object.assign(this, { notes, canOpen, suspend, resume });
    this.entries = [];
    this.tab = 'Animals';
    this.button = node('button', 'Backpack', 'field-pack');
    this.button.hidden = true;
    this.button.title = 'Backpack (I)';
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

  show(view, entry) {
    if (view === 'pack' && !this.notes.has(BACKPACK)) return;
    if (view !== 'pack' && !this.notes.has(JOURNAL)) return;
    if (!this.open) {
      if (!this.canOpen()) return;
      this.relock = this.suspend();
      this.dialog.showModal();
    }
    this.view = view;
    this.dialog.dataset.view = view;
    const header = node('header');
    if (view !== 'pack') header.append(this.control('Backpack', () => this.show('pack')));
    const title = node('h2', { pack: 'Backpack', journal: 'Observation journal', specimen: 'Field observation' }[view]);
    title.id = 'field-title';
    header.append(title, this.control('Close', () => this.dialog.close()));
    const body = node('div', null, 'field-pages');
    this.dialog.replaceChildren(header, body);
    header.lastElementChild.focus({ preventScroll: true });
    if (view === 'pack') {
      const held = Object.entries(ITEMS).filter(([id]) => this.notes.has(id));
      for (const [, item] of held) body.append(this.control(item.label, () => this.show(item.view), 'field-item'));
      if (!held.length) body.append(node('p', 'The backpack is empty.'));
    } else if (view === 'journal') {
      this.pages(body);
    } else {
      this.card(body, entry);
      const recorded = this.notes.found.has(entry.id);
      body.append(this.control(recorded ? 'Open journal' : 'Record in journal', () => {
        this.notes.record(entry.id);
        this.tab = SECTIONS[entry.category] || 'Other';
        this.show('journal');
      }));
    }
  }

  control(label, action, className) {
    const button = node('button', label, className);
    button.addEventListener('click', action);
    return button;
  }

  pages(body) {
    const groups = new Map([['Animals', []], ['Fungi', []], ['Plants', []]]);
    for (const entry of this.entries) {
      const name = SECTIONS[entry.category] ||
        (['bones', 'nest', 'galleries', 'person'].includes(entry.category) ? 'Other' : 'Animals');
      if (!groups.has(name)) groups.set(name, []);
      if (this.notes.found.has(entry.id)) groups.get(name).push(entry);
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
    for (const entry of records) this.card(grid, entry);
  }

  card(parent, entry) {
    const card = node('article');
    if (entry.photo || !entry.placeholder) {
      const img = node('img');
      img.alt = entry.label;
      img.loading = 'lazy';
      img.src = './encounters/photos/' + (entry.photo || entry.id + '.jpg');
      img.addEventListener('error', () => img.remove());
      card.append(img);
    }
    const name = node('h3', entry.label);
    if (entry.scientificName) name.style.fontStyle = 'italic';
    card.append(name);
    if (entry.provisional) card.append(node('small', 'Provisional identification'));
    if (entry.note) card.append(node('p', entry.note));
    if (entry.place || entry.year) card.append(node('small', [entry.place, entry.year].filter(Boolean).join(' · ')));
    parent.append(card);
  }
}
