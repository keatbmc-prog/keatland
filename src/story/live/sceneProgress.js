import { playerStorage } from '../../core/playerStorage.js';

export const SCENE_IDS = {
  reception: 'motors-reception-v1',
  risk: 'motors-risk-management-v1',
  backrooms: 'motors-backrooms-a-v1',
  sales: 'motors-sales-rep-101-v1',
  works: 'motors-works-opening-v1',
  accumulation: 'motors-works-accumulation-v1',
  partFive: 'motors-works-part-five-a-v1',
  jettison: 'motors-works-jettison-v1',
  rockBottom: 'motors-works-rock-bottom-v1',
};

export const sceneKey = id => `keatland:scene:${id}`;

export function readSceneProgress(id) {
  try { return JSON.parse(playerStorage.getItem(sceneKey(id))); }
  catch { return null; }
}

export function rememberScene(id) {
  if (readSceneProgress(id)) return;
  try { playerStorage.setItem(sceneKey(id), JSON.stringify({ discovered: true })); }
  catch { /* The existing session can still resume the scene. */ }
}
