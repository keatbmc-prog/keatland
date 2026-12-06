// fun/discover (Yardhand, mission section 03): the cavern's incidental oddities. The code lives in src/oddities/
// (registry + config + one small factory per oddity); this is only the wiring into the fun skeleton.
//  - post(dt): ticks them (only in the hub, only the ones within 18 m of the camera)
//  - onRealm(r): shows / hides them with the cave
//  - the hand: wraps player.onInteract so that, when no real action (portal, sword...) is on the hint and the view
//    ray passes an oddity within reach, the oddity picks poke / slap / pat and reacts; everything else falls
//    through to the original handler untouched.
//  - dispensed stools: ctx physics (fun.physics: defineKind / spawn) when that lane is merged, else a tiny fallback.
import { buildOddities } from '../../oddities/index.js';

export function initDiscover(ctx) {
  const { scene, camera, quality, collision, player, fp, transitions, audio } = ctx;
  if (!scene || !player || !fp) return {}; // (headless / partial ctx)
  const physics = () => ctx.getPhysics?.() ?? ctx.fun?.physics ?? globalThis.__keatland?.fun?.physics ?? null;
  const odd = buildOddities({ scene, quality, collision, getAudio: () => audio, physics });
  let t = 0;
  const hintEl = typeof document !== 'undefined' ? document.getElementById('hint') : null;
  const prev = player.onInteract;
  player.onInteract = (...a) => {
    if (ctx.realm?.() === 'hub' && !transitions?.busy && player.enabled && !fp.busyReaching && !hintEl?.classList.contains('on')) {
      const g = odd.aim(camera);
      if (g) { fp.reach('', g.style, { contact: 'obstacle', target: g.target }); return; }
    }
    return prev?.apply(player, a);
  };
  odd.root.visible = ctx.realm?.() === 'hub';
  return {
    oddities: odd,
    post(dt) { if (ctx.realm?.() !== 'hub') return; t += dt; odd.update(dt, t, camera); },
    onRealm(r) { odd.root.visible = r === 'hub'; },
  };
}
