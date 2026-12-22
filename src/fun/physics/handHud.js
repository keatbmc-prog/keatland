const css = `
.manipulation-note {
  position: fixed; left: 50%; bottom: max(7%, 55px); transform: translateX(-50%); z-index: 3;
  max-width: 85vw; width: max-content; padding: 5px 9px; border-radius: 5px;
  color: #f2e7d1; font: 12px/1.35 system-ui, sans-serif; text-align: center;
  background: #1b1714b8; pointer-events: none;
}
body.touch .manipulation-note { bottom: auto; top: 53%; }
#hand-controls {
  position: fixed; z-index: 4; left: calc(env(safe-area-inset-left, 0px) + 48px); top: max(57px, calc(env(safe-area-inset-top) + 48px));
  max-width: min(280px, calc(100vw - 115px)); display: flex; flex-wrap: wrap; justify-content: flex-start; gap: 4px;
  color: #f3eadb; font: 12px/1.15 system-ui, sans-serif; pointer-events: none;
}
#hand-controls[hidden], #hand-controls [hidden] { display: none; }
#hand-controls button {
  min-height: 44px; min-width: 44px; padding: 5px 8px; border: 1px solid #eee0ba76; border-radius: 7px;
  background: #211b18da; color: inherit; touch-action: none; pointer-events: auto; font: inherit;
}
#hand-controls button[aria-pressed="true"] { border-color: #f1cd8b; background: #483827; }
#hand-controls .position-pads { flex-basis: 100%; display: flex; gap: 4px; justify-content: start; }
#hand-controls .position-pads button { min-height: 48px; }
body.aligning-held #touch-ui :is(.t-throw, .t-strike, .t-turn) { visibility: hidden; }
@media (orientation: landscape) and (max-height: 520px) {
  #hand-controls { max-width: min(310px, 51vw); }
}
`;

export function installHandStyles() {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
}

export function createHandHud({ world, canHandle, toggleLeft, swap, brace, useHeld, canAlign, select, selected, aligning, turn, adjust, pin }) {
  const el = document.createElement('div');
  el.id = 'hand-controls';
  el.hidden = true;
  el.setAttribute('aria-label', 'Hands');
  document.body.appendChild(el);
  const button = (label, action, parent = el) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label;
    b.addEventListener('click', action);
    parent.appendChild(b);
    return b;
  };
  const left = button('Grab L', toggleLeft);
  const useL = button('Use L', () => useHeld('swing', 'left'));
  const useR = button('Use R', () => useHeld('swing', 'right'));
  const transfer = button('Swap', swap);
  const support = button('Brace', brace);
  const alignL = button('Align L', () => select('left'));
  const alignR = button('Align R', () => select('right'));
  const pads = document.createElement('div');
  pads.className = 'position-pads';
  el.appendChild(pads);
  const steady = button('Steady', () => pin(selected()), pads);
  function drag(label, action) {
    const b = button(label, () => {}, pads);
    let active = null, x = 0, y = 0, side;
    b.addEventListener('pointerdown', e => {
      if (active !== null || !canHandle()) return;
      active = e.pointerId; x = e.clientX; y = e.clientY; side = selected();
      b.setPointerCapture(active);
    });
    b.addEventListener('pointermove', e => {
      if (e.pointerId !== active || !canHandle() || !aligning()) return;
      action(e.clientX - x, e.clientY - y, side);
      x = e.clientX; y = e.clientY;
    });
    b.addEventListener('lostpointercapture', () => { active = null; });
  }
  drag('Move ↔↕', (x, y, side) => adjust(side, x * 0.004, -y * 0.004, 0));
  drag('Depth / roll', (x, y, side) => {
    if (y) adjust(side, 0, 0, -y * 0.004);
    if (x) turn('tilt', x * 0.012, side);
  });
  drag('Yaw / pitch', (x, y, side) => {
    if (x) turn('yaw', x * 0.012, side);
    if (y) turn('pitch', y * 0.012, side);
  });
  return {
    update(candidate) {
      const right = world.holding, off = world.offhand;
      const on = canHandle();
      const target = on && !off ? candidate : null;
      const shared = world.braced(right);
      el.hidden = !on || !(right || off || target);
      left.hidden = !(off || world.canLift(target));
      const label = off ? 'Set L' : 'Grab L';
      if (left.textContent !== label) left.textContent = label;
      useL.hidden = !off || shared || !!off.pinned;
      useR.hidden = !right?.tool || (!aligning() && !['claw hammer', 'adhesive', 'scraper'].includes(right.tool));
      transfer.hidden = shared || !(right || off);
      support.hidden = !(shared || (right || off ? !(right && off) && !(right ?? off).tool : world.canLift(target, true)));
      const supportLabel = shared ? 'Unbrace' : 'Brace';
      if (support.textContent !== supportLabel) support.textContent = supportLabel;
      alignL.hidden = !canAlign('left') || shared;
      alignR.hidden = !canAlign('right');
      const side = selected();
      alignL.setAttribute('aria-pressed', String(aligning() && side === 'left'));
      alignR.setAttribute('aria-pressed', String(aligning() && side === 'right'));
      pads.hidden = !aligning() || !canAlign(side);
      document.body.classList.toggle('aligning-held', on && !pads.hidden);
      const pinLabel = world.hand(side)?.pinned ? 'Unsteady' : 'Steady';
      if (steady.textContent !== pinLabel) steady.textContent = pinLabel;
    },
  };
}
