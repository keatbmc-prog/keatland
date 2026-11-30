// The reveal: Keaten's photo of the critter rises out of it in a dewdrop - a lens bubble that bends the
// photo like water - with its name pressed into a leaf below it in his field hand. Photos load only now
// (small copies on phones); missing ones show a marked placeholder until a file is dropped in.
import * as THREE from 'three';
import { V, textTexture } from './kit.js';

const loader = new THREE.TextureLoader();
const cache = new Map();
export function loadPhoto(url) {
  if (cache.has(url)) return cache.get(url);
  const p = new Promise((res) => loader.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; res(t); }, undefined, () => res(null)));
  cache.set(url, p); return p;
}
export function placeholderTexture(entry) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 110, 10, 128, 128, 160); gr.addColorStop(0, '#6a4a5a'); gr.addColorStop(1, '#2a1a24'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,190,140,0.55)'; g.setLineDash([10, 8]); g.lineWidth = 4; g.strokeRect(34, 34, 188, 188);
  g.fillStyle = '#f0c8a0'; g.textAlign = 'center'; g.font = '34px Caveat, cursive'; g.fillText('PHOTO', 128, 112); g.fillText('TO COME', 128, 148);
  g.font = '22px Caveat, cursive'; g.fillStyle = '#c89aa8'; g.fillText('placeholder', 128, 186);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const bubbleMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
  uniforms: { uMap: { value: null }, uAspect: { value: 1 }, uK: { value: 0 }, uTime: { value: 0 }, uRim: { value: new THREE.Color(0xff8ab8) }, uGain: { value: 0.86 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D uMap; uniform float uAspect, uK, uTime, uGain; uniform vec3 uRim; varying vec2 vUv;
    void main(){
      vec2 p = vUv * 2.0 - 1.0; float r = length(p);
      float wob = 1.0 + 0.025 * sin(atan(p.y, p.x) * 3.0 + uTime * 2.0);
      if (r > wob) discard;
      float rr = r / wob;
      // a water lens: magnified in the middle, squeezed and doubled at the rim
      vec2 q = p * (0.78 + 0.22 * rr * rr) * 0.5;
      vec2 uv = vec2(0.5) + (uAspect > 1.0 ? vec2(q.x / uAspect, q.y) : vec2(q.x, q.y * uAspect));
      vec3 c = texture2D(uMap, uv + vec2(0.0, 0.01 * sin(uTime * 1.3 + rr * 6.0)) * rr).rgb * uGain;
      float fr = pow(rr, 6.0);
      c = mix(c, uRim, fr * 0.42);
      vec2 hl = p - vec2(-0.38, 0.42); c += vec3(1.0, 0.92, 0.85) * smoothstep(0.2, 0.0, length(hl * vec2(1.0, 1.6))) * 0.35;
      c += vec3(1.0, 0.8, 0.6) * smoothstep(0.92, 1.0, rr) * 0.25;
      float a = smoothstep(1.0, 0.94, rr) * uK;
      gl_FragColor = vec4(c, a);
    }`,
});

export class Reveal {
  constructor({ root, mobile }) {
    this.root = root; this.mobile = mobile;
    this.g = new THREE.Group(); this.g.visible = false; root.add(this.g);
    this.mat = bubbleMat();
    this.bubble = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat); this.bubble.renderOrder = 50; this.g.add(this.bubble);
    // the leaf the name is pressed into
    const leaf = new THREE.PlaneGeometry(1, 0.32, 8, 2); { const p = leaf.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) * (1 - Math.pow(Math.abs(x) * 2, 3) * 0.55)); p.setZ(i, -Math.abs(x) * 0.12); } }
    this.leafMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false, color: 0xd8c8b0 });
    this.leaf = new THREE.Mesh(leaf, this.leafMat); this.leaf.renderOrder = 51; this.g.add(this.leaf);
    const lb = new THREE.Mesh(leaf.clone(), new THREE.MeshBasicMaterial({ color: 0x4a5a2a, transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false })); lb.scale.set(1.06, 1.25, 1); lb.position.z = -0.01; lb.renderOrder = 50; this.leafBack = lb; this.g.add(lb);
    this.k = 0; this.life = 0; this.entry = null; this.from = new THREE.Vector3(); this.to = new THREE.Vector3(); this.photos = []; this.pi = 0; this.pt = 0;
  }
  async show(entry, { from, camera, base, onPhoto }) {
    this.entry = entry; this.k = 0; this.life = 0; this.g.visible = true; this.done = false;
    this.from.copy(from);
    // in front of you, between you and the critter, a touch below eye level
    // where you're looking (pitch kept near level), between you and the critter
    const cp = camera.position, d = from.clone().sub(cp); const dist = Math.max(0.7, Math.min(1.25, Math.hypot(d.x, d.z) - 0.2));
    const f = camera.getWorldDirection(new THREE.Vector3()); const pitch = THREE.MathUtils.clamp(Math.asin(f.y), -0.5, 0.15); f.y = 0; f.normalize();
    this.to.copy(cp).addScaledVector(f, dist * Math.cos(pitch)); this.to.y = cp.y + Math.sin(pitch) * dist - 0.04 + (camera.aspect < 1 ? 0.1 : 0); // phones: clear of the hand
    // as big as reads well, but always fully on screen (portrait phones are narrow)
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), D = this.to.distanceTo(cp);
    this.size = Math.min(this.mobile ? 0.62 : 0.56, 2 * D * tv * camera.aspect * 0.62, 2 * D * tv * 0.5);
    const name = entry.label + (entry.placeholder ? '' : '');
    const line2 = [entry.year, entry.place].filter(Boolean).join(' \u00b7 ');
    const line3 = entry.note || (entry.placeholder ? 'photo & ID to come' : '');
    this.leafMat.map?.dispose(); this.leafMat.map = textTexture([name, line2, line3], { w: 640, h: 210, size: 72, color: '#2a1a10', bg: '#cdbf96' }); this.leafMat.needsUpdate = true;
    const files = entry.photos || (entry.photo ? [entry.photo] : []);
    const bases = this.mobile ? [base + 'photos/m/', base + 'photos/'] : [base + 'photos/'];
    this.mat.uniforms.uMap.value = placeholderTexture(entry); this.mat.uniforms.uAspect.value = 1;
    const tryLoad = async (f) => { for (const b of bases) { const t = await loadPhoto(b + f); if (t) return t; } return null; };
    const list = files.length ? files : [entry.id + '.jpg']; // placeholders: a dropped-in photos/<id>.jpg is picked up
    const texs = (await Promise.all(list.map(tryLoad))).filter(Boolean);
    if (this.entry !== entry) return;
    this.photos = texs; this.pi = 0; this.pt = 0;
    if (texs.length) this._use(texs[0]);
    onPhoto?.(texs.length > 0);
  }
  _use(t) { this.mat.uniforms.uMap.value = t; const im = t.image; this.mat.uniforms.uAspect.value = im ? im.width / im.height : 1; }
  hide() { this.done = true; }
  update(dt, t, camera) {
    if (!this.g.visible) return;
    this.life += dt;
    this.k += ((this.done ? 0 : 1) - this.k) * Math.min(1, dt * (this.done ? 5 : 3));
    if (this.done && this.k < 0.02) { this.g.visible = false; this.entry = null; return; }
    if (this.photos.length > 1) { this.pt += dt; if (this.pt > 3.5) { this.pt = 0; this.pi = (this.pi + 1) % this.photos.length; this._use(this.photos[this.pi]); } }
    const rise = Math.min(1, this.life / 0.9), e = 1 - Math.pow(1 - rise, 3);
    const p = this.from.clone().lerp(this.to, e); p.y += Math.sin(e * Math.PI) * 0.25 + Math.sin(t * 1.4) * 0.015;
    this.g.position.copy(p);
    this.g.quaternion.copy(camera.quaternion);
    const s = this.size * (0.2 + 0.8 * e) * (0.98 + 0.02 * Math.sin(t * 2.2));
    this.bubble.scale.setScalar(s); this.bubble.position.set(0, 0.05, 0);
    this.leaf.scale.setScalar(this.size * 0.95 * e); this.leaf.position.set(0, -s * 0.5 - 0.02, 0.01);
    this.leafBack.scale.set(this.size * 0.95 * e * 1.06, this.size * 0.95 * e * 1.25, 1); this.leafBack.position.set(0, -s * 0.5 - 0.02, 0);
    this.mat.uniforms.uK.value = this.k; this.mat.uniforms.uTime.value = t;
    this.leafMat.opacity = this.k * e; this.leafBack.material.opacity = this.k * e * 0.95;
  }
}
