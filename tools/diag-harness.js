// A tiny stand-in world around the REAL diagnostics module, the REAL touch overlay and the REAL nav-row CSS.
// ?toolbar=N adds a fake N px bottom toolbar. ?touch=1 makes it a phone (body.touch, the touch overlay, the corner button); otherwise desktop.
import * as THREE from 'three';
import { diag } from '../src/diagnostics/index.js';
import { TouchControls, TOUCH_CSS } from '../src/player/touch.js';
import { TOAD_CSS } from '../src/ui/toadNav.js';
const touch = new URLSearchParams(location.search).get('touch') === '1';
// ?toolbar=115 stands in for Safari's floating bottom toolbar: an opaque bar over the bottom N px that swallows taps (iOS lets it cover fixed bottom elements)
const bar = +(new URLSearchParams(location.search).get('toolbar') || 0);
if (bar) { const d = document.createElement('div'); d.id = 'fake-toolbar'; d.style.cssText = `position:fixed;left:0;right:0;bottom:0;height:${bar}px;background:#445;z-index:9999;color:#fff;font:14px sans-serif;text-align:center;line-height:${bar}px`; d.textContent = 'Safari toolbar'; document.body.appendChild(d); }
if (touch) { const st = document.createElement('style'); st.textContent = TOUCH_CSS; document.head.appendChild(st); document.body.classList.add('touch'); }
const st = document.createElement('style'); st.textContent = TOAD_CSS; document.head.appendChild(st);
const nav = document.createElement('div'); nav.id = 'toad-nav'; nav.className = 'on'; nav.innerHTML = '<div class="row"></div>'; nav.firstChild.style.cssText = 'background:rgba(120,60,30,.6)'; document.body.appendChild(nav);
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('world'), antialias: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25)); renderer.setSize(innerWidth, innerHeight); renderer.info.autoReset = false;
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x06070b, 0.015, 0);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.08, 400); camera.position.set(0, 1.6, 5);
const m = new THREE.Mesh(new THREE.TorusKnotGeometry(1, 0.3, 120, 16), new THREE.MeshStandardMaterial({ color: 0xcc8866 })); m.position.set(0, 1.6, 0); scene.add(m);
scene.add(new THREE.HemisphereLight(0xffffff, 0x222222, 1.5));
const player = { keys: new Set(), touch: { mv: new THREE.Vector2(), run: false }, lookSmooth: new THREE.Vector2() };
let ui = null; if (touch) { ui = new TouchControls({ player, onInteract() { window.__interacts = (window.__interacts || 0) + 1; }, onTap() { window.__taps = (window.__taps || 0) + 1; } }); ui.enabled = true; }
diag.setContext({ renderer, scene, camera, quality: { name: touch ? 'mobile' : 'high', touch }, realm: () => 'harness', resolution: { get: () => renderer.getPixelRatio(), max: () => 1.25, set: (v) => { renderer.setPixelRatio(v); renderer.setSize(innerWidth, innerHeight); }, lock() {}, adaptive: touch } });
diag.registerEnvironment({ id: 'harness', roots: () => [m], loaded: () => true, active: () => true });
diag.install({ touch });
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
const clock = new THREE.Timer();
function frame() {
  requestAnimationFrame(frame); clock.update(); const raw = clock.getDelta();
  if (diag.on) diag.impl.frameStart(raw);
  m.rotation.y += raw * 0.5;
  if (diag.on) diag.impl.preRender();
  renderer.info.reset(); renderer.render(scene, camera);
  if (diag.on) diag.impl.postRender();
}
frame();
window.__harness = { renderer, camera, diag, touch };
window.__keatland = { ready: true, diag, renderer, camera };
