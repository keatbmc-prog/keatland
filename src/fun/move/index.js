// FUN:move (mission 01): wiring for the movement lane. initMove(ctx) registers the cave's rock ceiling with
// the collision world and the lane's diagnostics; the controller itself is owned by the Player
// (src/player/player.js -> src/fun/move/controller.js). Returns the createFun lane hooks.
import { caveCeiling } from '../../world/cavern/plan.js';
import { diag } from '../../diagnostics/index.js';
export { CAPSULE, MOVE } from './controller.js';

export function initMove({ collision, player }) {
  collision.addCeiling(caveCeiling); // low rock: auto-crouch, crawl, head bonks, room over a ledge
  diag.registerCounter?.('funMove', () => {
    const P = player.position;
    return { state: player.state, clearance: +collision.clearanceAbove(P.x, P.y, P.z).toFixed(2), height: +player.ctl.height.toFixed(2), radius: +player.radius.toFixed(2) };
  });
  return {
    onTeleport() {}, // (Player.teleport already resets the controller)
    onRealm() { player.ctl.reset(); },
  };
}
