const css = `
.manipulation-note {
  position: fixed; left: 50%; bottom: max(7%, 55px); transform: translateX(-50%); z-index: 3;
  max-width: 85vw; width: max-content; padding: 5px 9px; border-radius: 5px;
  color: #f2e7d1; font: 12px/1.35 system-ui, sans-serif; text-align: center;
  background: #1b1714b8; pointer-events: none;
}
body.touch .manipulation-note { bottom: calc(var(--play-bottom) + 122px); }
#hand-controls {
  position: fixed; z-index: 4; left: calc(var(--view-left, 0px) + var(--play-left));
  bottom: calc(var(--play-bottom) + 96px);
  display: grid; gap: 6px; color: #f3eadb; font: 12px/1.15 system-ui, sans-serif;
  pointer-events: none;
}
#hand-controls[hidden], #hand-controls [hidden] { display: none; }
#hand-controls .hand-row, #hand-controls .hand-actions { display: flex; flex-wrap: wrap; gap: 6px; width: 146px; }
#hand-controls .hand-actions { grid-row: 1; }
#hand-controls .position-pads { display: grid; grid-template-columns: repeat(2, 70px); gap: 6px; grid-row: 1; }
#hand-controls button {
  min-height: 48px; min-width: 48px; padding: 4px 7px; border: 1px solid #eee0ba76; border-radius: 7px;
  background: #211b18da; color: inherit; touch-action: none; pointer-events: auto; font: inherit;
}
#hand-controls button[aria-expanded="true"] { border-color: #f1cd8b; background: #483827; }
@media (orientation: landscape) and (max-height: 520px) {
  #hand-controls { bottom: var(--play-bottom); }
  #hand-controls .hand-row, #hand-controls .hand-actions, #hand-controls .position-pads { margin-inline-start: 96px; }
  #hand-controls .hand-row { width: auto; }
  #hand-controls .hand-actions, #hand-controls .position-pads { display: flex; flex-wrap: wrap; width: min(320px, calc(100vw - 295px)); }
  #hand-controls .hand-actions[hidden], #hand-controls .position-pads[hidden] { display: none; }
}
`;

export function installHandStyles() {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
}

export function createHandHud({ world, canHandle, toggleLeft, swap, brace, useHeld, toolAction, canAlign, select, selected, aligning, turn, adjust, pin }) {
  const el = document.createElement('div');
  el.id = 'hand-controls';
  el.hidden = true;
  el.setAttribute('aria-label', 'Hands');
  document.body.appendChild(el);
  const section = (name) => {
    const row = document.createElement('div');
    row.className = name;
    el.appendChild(row);
    return row;
  };
  const row = section('hand-row'), actions = section('hand-actions'), pads = section('position-pads');
  let open = false, candidate;
  const label = (button, name) => { if (button.textContent !== name) button.textContent = name; };
  const button = (name, action, parent) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = name;
    if (action) {
      const run = () => {
        if (!canHandle()) return;
        action();
        update(candidate?.held ? null : candidate);
      };
      let press = null;
      b.addEventListener('pointerdown', e => {
        if (e.button !== 0 || press || !canHandle()) return;
        press = { id: e.pointerId, x: e.clientX, y: e.clientY };
        b.setPointerCapture(e.pointerId);
      });
      b.addEventListener('pointerup', e => {
        if (e.pointerId !== press?.id) return;
        const start = press;
        press = null;
        const r = b.getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom &&
            Math.hypot(e.clientX - start.x, e.clientY - start.y) < 15) run();
      });
      b.addEventListener('lostpointercapture', e => { if (e.pointerId === press?.id) press = null; });
      // Keyboard activation retains native button semantics. The pointer path
      // has already handled a physical tap, even if Safari sends a late click.
      b.addEventListener('click', e => { if (e.detail === 0 && !e.pointerType) run(); });
    }
    parent.appendChild(b);
    return b;
  };
  const left = button('Grab L', () => {
    if (toolAction('left')) useHeld('swing', 'left');
    else toggleLeft();
  }, row);
  const menu = button('Hands', () => {
    if (aligning() && canAlign(selected())) select(selected());
    else open = !open;
  }, row);
  menu.setAttribute('aria-expanded', 'false');
  const perform = (action) => () => { action(); open = false; };
  const release = button('Set L', perform(toggleLeft), actions);
  const strike = button('Use L', perform(() => useHeld('swing', 'left')), actions);
  const transfer = button('Swap', perform(swap), actions);
  const support = button('Brace', perform(brace), actions);
  const alignL = button('Align L', () => { select('left'); open = false; }, actions);
  const alignR = button('Align R', () => { select('right'); open = false; }, actions);
  const steady = button('Steady', () => pin(selected()), pads);
  function drag(name, action) {
    const b = button(name, null, pads);
    let active = null, x = 0, y = 0, side;
    b.addEventListener('pointerdown', e => {
      if (active !== null || !canHandle()) return;
      active = e.pointerId; x = e.clientX; y = e.clientY; side = selected();
      b.setPointerCapture(active);
    });
    b.addEventListener('pointermove', e => {
      if (e.pointerId !== active || !canHandle() || !aligning() || side !== selected()) return;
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

  function update(aimed) {
    candidate = aimed;
    const right = world.holding, off = world.offhand, shared = world.braced(right);
    const side = selected(), alignment = aligning() && canAlign(side);
    const tool = toolAction('left');
    const leftGrab = !off && world.canLift(candidate);
    left.hidden = shared || (!off && !leftGrab);
    label(left, tool ? tool.label + ' L' : off ? 'Set L' : 'Grab L');
    release.hidden = !tool;
    strike.hidden = !off || !!tool || shared || !!off.pinned;
    transfer.hidden = shared || !(right || off);
    support.hidden = !(shared || (right || off ? !(right && off) && !(right ?? off).tool : world.canLift(candidate, true)));
    label(support, shared ? 'Unbrace' : 'Brace');
    alignL.hidden = !canAlign('left') || shared;
    alignR.hidden = !canAlign('right');
    menu.hidden = !alignment && [release, strike, transfer, support, alignL, alignR].every(b => b.hidden);
    if (!canHandle() || menu.hidden) open = false;
    label(menu, alignment ? 'Done' : 'Hands');
    const expanded = String(open || alignment);
    if (menu.getAttribute('aria-expanded') !== expanded) menu.setAttribute('aria-expanded', expanded);
    actions.hidden = !open || alignment;
    pads.hidden = !alignment;
    label(steady, world.hand(side)?.pinned ? 'Unsteady' : 'Steady');
    el.hidden = !canHandle() || (left.hidden && menu.hidden);
  }
  return { update };
}
