// FUN:move (mission 01): wiring for the movement lane. initMove(ctx) registers the cave's rock ceiling with
// the collision world and the lane's diagnostics; the controller itself is owned by the Player
// (src/player/player.js -> src/fun/move/controller.js). Returns the createFun lane hooks.
import { caveCeiling } from '../../world/cavern/plan.js';
import { diag } from '../../diagnostics/index.js';
export { CAPSULE, MOVE } from './controller.js';

export function initMove({ collision, player, spots, realm }) {
  collision.addCeiling(caveCeiling); // low rock: auto-crouch, crawl, head bonks, room over a ledge (caveSDF)
  diag.registerCounter?.('funMove', () => {
    const P = player.position;
    return { state: player.state, clearance: +collision.clearanceAbove(P.x, P.y, P.z).toFixed(2), height: +player.ctl.height.toFixed(2), radius: +player.radius.toFixed(2) };
  });
  return {
    onTeleport() {}, // (Player.teleport already resets the controller)
    onRealm() { player.ctl.reset(); },
    // portals stay inert while jumping, pulling up, perched on a prop, or outside the cave bounds
    triggersOK() {
      // only the hub realm's cave-side portals need guarding: every other realm (gallery, jungle, story, works, woods, the
      // place below the gullet, y < -60) lives far outside the cave bounds and must keep its own triggers and E actions
      if (realm && realm() !== 'hub') return true;
      if (player.position.y < -60) return true;
      const s = player.state;
      if (s === 'airborne' || s === 'mantle' || !player.grounded) return false;
      const P = player.position;
      const surf = collision.getSurfaceUnder(P.x, P.z, P.y, 0.8, player.ctl.body());
      if (surf.kind !== 'ground') return false; // 'body' = car, log, stool...; 'none' = no floor
      const b = spots?.bounds;
      if (b && (P.x < b.x0 || P.x > b.x1 || P.y < b.y0 || P.y > b.y1 || P.z < b.z0 || P.z > b.z1)) return false;
      return true;
    },
  };
}
