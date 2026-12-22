import { throwRing, drawThrowCharge } from '../fun/physics/throwControl.js';
// Touch controls for phones and tablets (used instead of pointer lock when the device is touch-first).
// A Call-of-Duty-Mobile-style layout, drawn as thin hand-drawn strokes (no text, no panels):
//  - left side: a floating analog joystick. It appears where the thumb lands (a faint glyph rests at bottom-left);
//    speed follows how far you push; pushing past the ring's edge runs.
//  - the rest of the screen (right half): swipe anywhere to look (yaw/pitch; pitch is clamped by the player). No flicks.
//    A quick tap there is a "tap" (the gallery photos, the woods' double-tap).
//  - X (the interact button, right thumb): the touch version of E. With a prop in reach or near the crosshair, pressing it
//    grabs it at once and it stays in your hand (a toggle: lifting the thumb keeps it; sliding the same thumb still looks
//    around); the next tap on X puts it down. With nothing to grab, a tap still pokes / slaps / pats / uses whatever is in
//    front of you; on something that keeps working (the blower's crank), keeping the thumb on X keeps it working.
//    It brightens when something can be used (the action word stays in the DOM for tests, it is not drawn).
//  - jump (up arrow): a tap is a hop of about half a person's height; crouched or prone, it brings you up one level instead.
//  - crouch (down arrow): a tap toggles crouch and stays crouched; hold about 2 s for prone (a ring fills while you hold);
//    a tap while prone or crouched brings you up one level.
//  - throw (arced arrow): shown only while a prop is in your hand; a tap tosses it toward the screen centre (a tool: uses it).
//  - turn (a curled arrow): just under throw, only while what you carry (or the tongs in your other hand) can be turned.
//  A touch that lands on a button and then slides becomes a look drag, so a swipe that starts anywhere on the right still turns you.
// One overlay owns every touch (multi-touch by identifier), with touch-action none + preventDefault so the page never
// scrolls, zooms or refreshes. Desktop is untouched (Space, hold C, E / click).
const R = 58;           // joystick radius (px)
const LOOK = 3.25;      // look sensitivity (px -> player look units; the player turns 0.0022 rad per unit). +25% on the first phone build (2.6)
const LOOK_HOLD = 1.15; // a little quicker still while carrying something (nothing damps the look while you hold)
const LOOK_ACCEL = 1.2; // fast swipes turn further (px/ms above ~0.4 adds gain, up to x2.2 at 1.4), so a full turn is one or two swipes; slow aiming is unchanged
const TAP_MS = 280, TAP_PX = 12;
const PRONE_MS = 2000;  // hold the crouch button this long for prone

const stroke = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
// slightly wobbly, hand-drawn-looking paths (36 x 36 boxes)
const ICON = {
  x: `<svg viewBox="0 0 36 36" ${stroke}><path d="M10.5 10 C16 15.5 21 21.5 26.5 26.5"/><path d="M26.5 9.5 C21 15 15.5 21 9.5 26.5"/></svg>`,
  up: `<svg viewBox="0 0 36 36" ${stroke}><path d="M18 28.5 C18.3 22 17.8 15 18 8.5"/><path d="M9.5 17 C12.5 13.5 15.5 11 18 8.2 C20.5 11 24 14 26.8 17.2"/></svg>`,
  down: `<svg viewBox="0 0 36 36" ${stroke}><path d="M18 7.5 C17.7 14 18.2 21 18 27.5"/><path d="M9.5 19 C12.5 22.5 15.5 25 18 27.8 C20.5 25 24 22 26.8 18.8"/></svg>`,
  // an arced arrow whose shaft is cut into dotted bars
  throw: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 29 C6.5 15 18 6 28.5 9.5" stroke-width="6.4" stroke-dasharray="3.4 2.8" stroke-linecap="butt"/><path d="M22.5 2.8 L31 9.6 L22 16.2" stroke-width="2.6"/></svg>`,
  turn: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M27.5 13.5 C25 7.5 17.5 5.5 11.8 9 C6.5 12.4 5.6 19.6 9.6 24.4 C13.4 29 20.6 29.6 25.4 25.6"/><path d="M28.6 6.2 L28 14 L20.4 12.6"/></svg>`,
  stick: `<svg viewBox="0 0 64 64" ${stroke}><circle cx="32" cy="32" r="29" stroke-width="1.4"/><path d="M32 9 L32 21 M27 14 L32 8.6 L37 14"/><path d="M32 55 L32 43 M27 50 L32 55.4 L37 50"/><path d="M9 32 L21 32 M14 27 L8.6 32 L14 37"/><path d="M55 32 L43 32 M50 27 L55.4 32 L50 37"/></svg>`,
};

export class TouchControls {
  constructor({ player, onInteract, onTap, canTravel = null, onHold = null, onRelease = null, toolAction = null, canThrow = null, holding = null, offHolding = null, canGrab = null, onThrow = null, onThrowStart = null, onThrowCancel = null, onStrike = null, canStrike = null, onTurn = null, canTurn = null, onAnchor = null, canAnchor = null }) {
    this.offHolding = offHolding; // offHolding() is true while the other hand holds something (the tongs)
    this.onAnchor = onAnchor; this.canAnchor = canAnchor;
    this.onTurn = onTurn; this.canTurn = canTurn; // canTurn() is true while what you carry can be turned (the turn button shows)
    this.onHold = onHold; this.onRelease = onRelease; this.holding = holding; this.canGrab = canGrab; this.onThrow = onThrow; // holding() is true while a prop is in the hand
    Object.assign(this, { onThrowStart, onThrowCancel, onStrike, canStrike, toolAction, canThrow });
    this.canTravel = canTravel;
    this.player = player; this.onInteract = onInteract; this.onTap = onTap;
    this.move = null; this.look = null; this.press = null; this.taps = new Map(); this.enabled = false;
    this.label = ''; this.labelT = 0; this.lastFire = 0;
    const el = this.el = document.createElement('div'); el.id = 'touch-ui';
    el.innerHTML = `<div class="t-stick">${ICON.stick}</div><div class="tj-base"><div class="tj-knob"></div></div><div class="t-cross"></div>`
      + `<div class="t-act t-btn"><span></span>${ICON.x}<b class="t-set"></b></div>`
      + `<div class="t-jump t-btn">${ICON.up}</div>`
      + `<div class="t-crouch t-btn">${ICON.down}<svg class="t-prog" viewBox="0 0 70 70"><circle cx="35" cy="35" r="33.5" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg></div>`
      + `<div class="t-throw t-btn">${ICON.throw}${throwRing}<b class="t-use"></b></div>`
      + `<div class="t-strike t-btn" aria-label="Strike"><svg viewBox="0 0 36 36" ${stroke}><path d="M7 29 28 8M7 21l8-8m7 15 7-7M25 7l5-1-1 5"/></svg></div>`
      + `<div class="t-turn t-btn">${ICON.turn}</div>`;
    document.body.appendChild(el);
    this.base = el.querySelector('.tj-base'); this.knob = el.querySelector('.tj-knob');
    this.act = el.querySelector('.t-act'); this.actText = el.querySelector('.t-act span');
    this.btn = { act: this.act, jump: el.querySelector('.t-jump'), crouch: el.querySelector('.t-crouch'), throw: el.querySelector('.t-throw'), strike: el.querySelector('.t-strike'), turn: el.querySelector('.t-turn') };
    this.prog = el.querySelector('.t-prog circle');
    this.setText = el.querySelector('.t-set');
    this.useText = el.querySelector('.t-use');
    const viewport = window.visualViewport;
    const fitViewport = () => {
      // Fixed positioning can still use the larger layout viewport while
      // Safari reports the smaller visible height through window.innerHeight.
      const frame = el.getBoundingClientRect();
      const left = viewport?.offsetLeft ?? 0, top = viewport?.offsetTop ?? 0;
      const right = left + (viewport?.width || innerWidth);
      const bottom = top + (viewport?.height || innerHeight);
      document.body.style.setProperty('--view-left', Math.max(0, left - frame.left) + 'px');
      document.body.style.setProperty('--view-right', Math.max(0, frame.right - right) + 'px');
      document.body.style.setProperty('--view-bottom', Math.max(0, frame.bottom - bottom) + 'px');
    };
    let fitFrame = 0;
    const scheduleFit = () => {
      if (!fitFrame) fitFrame = requestAnimationFrame(() => { fitFrame = 0; fitViewport(); });
    };
    fitViewport();
    window.addEventListener('resize', scheduleFit);
    window.addEventListener('pageshow', scheduleFit);
    viewport?.addEventListener('resize', scheduleFit);
    viewport?.addEventListener('scroll', scheduleFit);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(scheduleFit).observe(el);
    const opt = { passive: false };
    el.addEventListener('touchstart', (e) => this.start(e), opt);
    el.addEventListener('touchmove', (e) => this.moveEv(e), opt);
    el.addEventListener('touchend', (e) => this.end(e), opt);
    el.addEventListener('touchcancel', (e) => this.end(e, true), opt);
    // no context menus / magnifier / iOS pinch gestures on long press
    for (const ev of ['contextmenu', 'gesturestart', 'gesturechange', 'gestureend']) el.addEventListener(ev, (e) => { if (e.cancelable) e.preventDefault(); });
    this.layout();
  }

  layout() { this.reset(); }

  /** drop every touch (orientation change, pause, transitions) */
  reset() {
    this.onThrowCancel?.();
    drawThrowCharge(this.btn.throw, false, 0);
    this.move = null; // (what you hold stays held: a grab is a toggle, and the next tap on X puts it down)
    this.look = null; this.press = null; this.taps.clear();
    this.player.touch.mv.set(0, 0); this.player.touch.run = false;
    this.base.classList.remove('on', 'run');
    for (const k in this.btn) this.btn[k].classList.remove('down');
    this.prog.style.strokeDashoffset = 100;
  }

  inButton(button, t) {
    const r = button.getBoundingClientRect();
    return t.clientX >= r.left && t.clientX < r.right && t.clientY >= r.top && t.clientY < r.bottom;
  }

  /** The visible targets own their bounds. A neighboring button never claims extra hit slop. */
  hitBtn(t) {
    for (const [key, button] of Object.entries(this.btn)) {
      if (key === 'strike' && !this.canStrike?.()) continue;
      if (key === 'throw' && !this.toolAction?.() && !this.canThrow?.()) continue;
      if (key === 'turn' && !(this.canTurn?.() || this.canAnchor?.())) continue;
      if (this.inButton(button, t)) return key;
    }
    return null;
  }
  actCenter() { const r = this.act.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; }

  lookBy(dx, dy, ms = 16) {
    const v = Math.hypot(dx, dy) / Math.max(4, ms), acc = 1 + Math.min(1, Math.max(0, v - 0.4)) * LOOK_ACCEL;
    const k = LOOK * (this.holding?.() || this.offHolding?.() ? LOOK_HOLD : 1) * acc; this.player.lookSmooth.x += dx * k; this.player.lookSmooth.y += dy * k;
  }

  start(e) {
    if (e.cancelable) e.preventDefault();
    if (!this.enabled) return;
    for (const t of e.changedTouches) {
      const b = this.hitBtn(t);
      if (b === 'act' && !this.press) {
        this.press = { id: t.identifier, x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, t0: performance.now() }; this.act.classList.add('down');
        // a prop in reach (or near the crosshair) is grabbed on the press itself; the thumb then stays a press until it lifts
        if (!this.holding?.() && this.canGrab?.() && this.onHold) this.press.held = !!this.onHold();
        continue;
      }
      if (b && b !== 'act' && ![...this.taps.values()].some((x) => x.name === b)) {
        this.taps.set(t.identifier, { name: b, t0: performance.now(), fired: false, x0: t.clientX, y0: t.clientY }); this.btn[b].classList.add('down');
        if (b === 'throw') {
          const press = this.taps.get(t.identifier);
          press.tool = this.toolAction?.()?.body ?? null;
          press.charge = !press.tool && !!this.onThrowStart?.();
          press.x = t.clientX; press.y = t.clientY;
        }
        if (b === 'jump') this.player.touch.jump = true;           // hop on the press
        continue;                                                  // (throw and turn go on the lift, unless the thumb slid into a look)
      }
      if (b) continue; // a second finger on a button that is already pressed: ignored
      if (!this.move && t.clientX < innerWidth * 0.45) {
        this.move = { id: t.identifier, x: t.clientX, y: t.clientY };
        this.base.style.transform = `translate(${t.clientX - R}px, ${t.clientY - R}px)`; this.knob.style.transform = 'translate(0px, 0px)';
        this.base.classList.add('on'); continue;
      }
      if (!this.look) { this.look = { id: t.identifier, x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, t0: performance.now(), moved: 0 }; continue; }
      // a third finger: ignored
    }
  }

  moveEv(e) {
    if (e.cancelable) e.preventDefault();
    if (!this.enabled) return;
    for (const t of e.changedTouches) {
      const P = this.press;
      if (P?.id === t.identifier) {
        if (P.held) { const now = performance.now(); this.lookBy(t.clientX - P.x, t.clientY - P.y, now - (P.tm ?? P.t0)); P.tm = now; P.x = t.clientX; P.y = t.clientY; continue; } // carrying: the same thumb still looks around
        if (Math.hypot(t.clientX - P.x0, t.clientY - P.y0) > TAP_PX) {
          // nothing was grabbed: a drag that started on X is a look (not a tap)
          this.press = null; this.act.classList.remove('down');
          if (!this.look) this.look = { id: t.identifier, x: P.x0, y: P.y0, x0: P.x0, y0: P.y0, t0: P.t0, moved: TAP_PX + 1 };
        }
      }
      const B = this.taps.get(t.identifier);
      if (B?.charge) {
        const now = performance.now();
        this.lookBy(t.clientX - B.x, t.clientY - B.y, now - (B.tm ?? B.t0));
        B.x = t.clientX; B.y = t.clientY; B.tm = now;
        continue;
      }
      if (B && Math.hypot(t.clientX - B.x0, t.clientY - B.y0) > TAP_PX) { // a thumb that slid off a button: it is a look now
        this.taps.delete(t.identifier); this.btn[B.name].classList.remove('down'); if (B.name === 'crouch') this.prog.style.strokeDashoffset = 100;
        if (!this.look) this.look = { id: t.identifier, x: B.x0, y: B.y0, x0: B.x0, y0: B.y0, t0: B.t0, moved: TAP_PX + 1 };
      }
      if (this.move?.id === t.identifier) {
        const dx = t.clientX - this.move.x, dy = t.clientY - this.move.y, d = Math.hypot(dx, dy);
        const k = d > R ? R / d : 1;
        this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
        const dead = 6, m = d < dead ? 0 : Math.min(1, (d - dead) / (R - dead));
        this.player.touch.mv.set(d ? (dx / d) * m : 0, d ? (dy / d) * m : 0);
        this.player.touch.run = d > R * 1.05;
        this.base.classList.toggle('run', this.player.touch.run);
      } else if (this.look?.id === t.identifier) {
        const now = performance.now(); this.lookBy(t.clientX - this.look.x, t.clientY - this.look.y, now - (this.look.tm ?? this.look.t0));
        this.look.tm = now; this.look.x = t.clientX; this.look.y = t.clientY;
        this.look.moved = Math.max(this.look.moved, Math.hypot(t.clientX - this.look.x0, t.clientY - this.look.y0));
      }
    }
  }

  end(e, cancel = false) {
    if (e.cancelable) e.preventDefault();
    for (const t of e.changedTouches) {
      if (this.press?.id === t.identifier) {
        const { held, rep } = this.press; this.press = null; this.act.classList.remove('down');
        if (held || rep) continue; // a grab stays in your hand when the thumb lifts (the next tap puts it down); a held crank already worked
        // fire if the finger is still (roughly) on the button
        if (!cancel && this.inButton(this.act, t)) this.fire();
      } else if (this.taps.has(t.identifier)) {
        const B = this.taps.get(t.identifier); this.taps.delete(t.identifier); this.btn[B.name].classList.remove('down');
        if (B.name === 'crouch') { this.prog.style.strokeDashoffset = 100; if (!cancel && !B.fired && this.enabled) this.player.touch.crouch = true; } // a tap (before the prone hold completes)
        else if (B.name === 'throw') {
          const sameTool = B.tool && this.toolAction?.()?.body === B.tool;
          if (!cancel && this.enabled && (B.charge || (sameTool && this.inButton(this.btn.throw, t)))) this.onThrow?.(B.charge);
          else this.onThrowCancel?.();
        }
        else if (B.name === 'strike' && !cancel && this.enabled) this.onStrike?.(performance.now() - B.t0 >= 255 ? 'thrust' : 'swing'); // toss (or use the tool) on the lift
        else if (B.name === 'turn' && !cancel && this.enabled) {
          if (performance.now() - B.t0 >= 450 && this.canAnchor?.()) this.onAnchor?.();
          else this.onTurn?.();
        }
      } else if (this.move?.id === t.identifier) {
        this.move = null; this.player.touch.mv.set(0, 0); this.player.touch.run = false; this.base.classList.remove('on', 'run');
      } else if (this.look?.id === t.identifier) {
        const L = this.look; this.look = null;
        if (!cancel && this.enabled && L.moved < TAP_PX && performance.now() - L.t0 < TAP_MS) this.onTap?.(t.clientX, t.clientY);
      }
    }
  }

  fire() {
    const now = performance.now(); if (now - this.lastFire < 250) return; // one action per tap
    this.lastFire = now;
    if (this.canTravel?.()) { this.onInteract?.(); return; }
    if (this.holding?.() || this.label === 'release') { this.onRelease?.(); return; } // a tap on X while carrying drops, even if the original press was lost
    this.onInteract?.();
  }

  /** called every frame with the current action word ('' when nothing is usable) */
  setAction(label, dt, repeat = false, charging = false, charge = 0) {
    drawThrowCharge(this.btn.throw, charging, charge);
    const now = performance.now();
    // a thumb kept on X on something that keeps working (the crank): a stroke now and every 0.4 s while it stays
    if (this.press && !this.press.held && repeat && this.enabled && now - this.press.t0 >= 260 && now - (this.press.repT ?? 0) >= 400) { this.press.repT = now; this.press.rep = true; this.onInteract?.(); }
    // a thumb resting on X when a prop comes under the crosshair grabs it (a press that found nothing at first); 220 ms so a tap stays a poke
    if (this.press && !this.press.held && !this.press.rep && this.onHold && !this.holding?.() && this.canGrab?.() && now - this.press.t0 >= 220) this.press.held = !!this.onHold(); // FUN:physics (never while the hand is full: the tap puts it down)
    // crouch held ~2 s: prone, once; the ring fills while you hold
    for (const B of this.taps.values()) if (B.name === 'crouch' && !B.fired) {
      const p = Math.min(1, (now - B.t0) / PRONE_MS); this.prog.style.strokeDashoffset = 100 * (1 - p);
      if (p >= 1) { B.fired = true; this.player.touch.prone = true; this.prog.style.strokeDashoffset = 0; }
    }

    if (label) { this.labelT = 0.4; if (label !== this.label) { this.label = label; this.actText.textContent = label; } }
    else if (this.label) { this.labelT -= dt; if (this.labelT <= 0) { this.label = ''; this.actText.textContent = ''; } } // a short grace so it never flickers at a range edge
    this.act.classList.toggle('on', !!this.label); this.act.classList.toggle('idle', !this.label && this.enabled);
    const st = this.player.ctl?.stance ?? 0, hold = !!this.holding?.();
    this.el.classList.toggle('ready', this.enabled);
    this.btn.crouch.classList.toggle('crouched', st === 1); this.btn.crouch.classList.toggle('prone', st === 2);
    this.btn.strike.classList.toggle('show', !!this.canStrike?.());
    const tool = hold ? this.toolAction?.() : null;
    this.btn.throw.classList.toggle('show', !!tool || !!this.canThrow?.());
    const labelText = tool?.label ?? '';
    if (this.useText.textContent !== labelText) this.useText.textContent = labelText;
    if (this.setText.textContent !== (tool ? 'Set R' : '')) this.setText.textContent = tool ? 'Set R' : '';
    this.btn.throw.classList.toggle('tool', !!tool);
    this.act.classList.toggle('tool', !!tool);
    const anchor = !!this.canAnchor?.();
    this.btn.turn.classList.toggle('show', !!this.canTurn?.() || anchor);
    if (anchor !== this.anchorAvailable) {
      this.anchorAvailable = anchor;
      this.btn.turn.setAttribute('aria-label', anchor ? 'Turn. Hold to anchor or release.' : 'Turn');
    }
    this.btn.jump.classList.toggle('on', true);
  }
}

export const TOUCH_CSS = `
  html, body { touch-action: none; overscroll-behavior: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
  body.touch {
    --play-left: max(12px, calc(env(safe-area-inset-left, 0px) + 8px));
    --play-right: max(12px, calc(env(safe-area-inset-right, 0px) + 8px));
    --bottom-inset: var(--view-bottom, 0px);
    --play-bottom: calc(var(--bottom-inset) + max(12px, calc(env(safe-area-inset-bottom, 0px) + 8px)));
    --touch-size: 52px; --touch-step: 58px;
  }
  @supports (height: 100svh) {
    /* Keep the lowest targets above browser chrome even during a toolbar
       animation, when VisualViewport measurements can still be stale. */
    body.touch { --bottom-inset: max(var(--view-bottom, 0px), calc(100% - 100svh)); }
  }
  #touch-ui { position: fixed; inset: 0; z-index: 3; touch-action: none; color: rgba(232,226,208,.9); }
  #touch-ui .tj-base { position: absolute; left: 0; top: 0; width: ${R * 2}px; height: ${R * 2}px; border-radius: 50%; border: 1px solid rgba(225,220,205,.32); opacity: 0; transition: opacity .25s; pointer-events: none; }
  #touch-ui .tj-base.on { opacity: 1; }
  #touch-ui .tj-base.run { border-color: rgba(225,220,205,.6); }
  #touch-ui .tj-knob { position: absolute; left: ${R - 18}px; top: ${R - 18}px; width: 36px; height: 36px; border-radius: 50%; border: 1px solid rgba(225,220,205,.55); }
  #touch-ui .t-stick { position: absolute; left: calc(var(--view-left, 0px) + var(--play-left)); bottom: var(--play-bottom); width: 84px; height: 84px; opacity: 0; transition: opacity .3s; pointer-events: none; }
  #touch-ui.ready .t-stick { opacity: .3; }
  #touch-ui .t-cross { position: absolute; left: 50%; top: 50%; width: 14px; height: 14px; margin: -7px 0 0 -7px; opacity: 0; pointer-events: none; }
  #touch-ui.ready .t-cross { opacity: .5; }
  #touch-ui .t-cross::before, #touch-ui .t-cross::after { content: ''; position: absolute; background: rgba(232,226,208,.9); border-radius: 1px; }
  #touch-ui .t-cross::before { left: 6.5px; top: 0; width: 1px; height: 14px; } #touch-ui .t-cross::after { left: 0; top: 6.5px; width: 14px; height: 1px; }
  /* Each button is one fixed grid cell. Neither animation nor the hit test changes its footprint. */
  #touch-ui .t-btn {
    --row: 0px; --col: 0px; position: absolute;
    bottom: calc(var(--play-bottom) + var(--row));
    right: calc(var(--view-right, 0px) + var(--play-right) + var(--col));
    width: var(--touch-size); height: var(--touch-size); border-radius: 50%;
    border: 1px solid rgba(225,220,205,.5); box-sizing: border-box;
    display: grid; place-items: center; opacity: 0; pointer-events: none;
    transition: opacity .15s, background .1s;
  }
  #touch-ui .t-btn svg { width: 28px; height: 28px; }
  #touch-ui.ready .t-btn { opacity: .4; }
  #touch-ui.ready .t-btn.down { background: rgba(225,220,205,.16); opacity: .95; }
  #touch-ui .t-act { --col: calc(2 * var(--touch-step)); }
  #touch-ui .t-act span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  #touch-ui.ready .t-act.on { opacity: .95; border-color: rgba(235,230,215,.8); }
  #touch-ui .t-jump { --row: var(--touch-step); }
  #touch-ui .t-crouch.crouched, #touch-ui .t-crouch.prone { background: rgba(225,220,205,.14); }
  #touch-ui .t-prog { position: absolute; inset: 0; width: 100% !important; height: 100% !important; transform: rotate(-90deg); }
  #touch-ui .t-prog circle { fill: none; stroke: rgba(235,230,215,.85); stroke-width: 1.8; stroke-linecap: round; }
  #touch-ui .t-throw { --row: var(--touch-step); --col: var(--touch-step); }
  #touch-ui .t-turn { --col: var(--touch-step); }
  #touch-ui .t-strike { --row: var(--touch-step); --col: calc(2 * var(--touch-step)); }
  #touch-ui :is(.t-throw, .t-turn, .t-strike) { visibility: hidden; }
  #touch-ui.ready :is(.t-throw, .t-turn, .t-strike).show { visibility: visible; opacity: .88; }
  #touch-ui .t-btn b { display: none; font: 600 11px/1 system-ui, sans-serif; }
  #touch-ui .t-btn.tool b { display: block; }
  #touch-ui .t-btn.tool svg { display: none; }
  #touch-ui.ready .t-btn.tool { background-color: #211b18da; opacity: .95; }
  body.touch #scene-action:not([hidden]) { bottom: calc(var(--play-bottom) + 116px); }
  body.touch:has(#scene-action:not([hidden])) #hand-controls { display: none; }
  @media (orientation: landscape) and (max-height: 520px) {
    body.touch #scene-action:not([hidden]) { bottom: calc(var(--play-bottom) + 58px); max-width: 27vw; }
    body.touch .field-pack {
      top: auto; bottom: var(--play-bottom);
      right: calc(var(--view-right, 0px) + var(--play-right) + 3 * var(--touch-step));
    }
  }
  body.touch #hint { display: none; }
`;
