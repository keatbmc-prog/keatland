// All save owners keep their existing keys and formats. A URL playtest gets
// one in-memory store for the whole page, including subsequent portal travel.
const temporary = new Map();
let playtest = false;

export function isolatePlayerStorage() {
  playtest = true;
}

export const playerStorage = {
  get length() { return playtest ? temporary.size : globalThis.localStorage.length; },
  key(index) { return playtest ? [...temporary.keys()][index] ?? null : globalThis.localStorage.key(index); },
  getItem(key) { return playtest ? temporary.get(key) ?? null : globalThis.localStorage.getItem(key); },
  setItem(key, value) {
    if (playtest) temporary.set(key, String(value));
    else globalThis.localStorage.setItem(key, value);
  },
  removeItem(key) {
    if (playtest) temporary.delete(key);
    else globalThis.localStorage.removeItem(key);
  },
};
