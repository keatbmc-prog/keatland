import * as T from 'three';
import { batch, surface, tau, smooth } from './forms.js';
import { floor, channel, WATER, SQUID } from './layout.js';
import { mulberry32 } from '../../core/noise.js';

function terrain(b, rng, mobile) {
  const pts = [],
    idx = [],
    cols = [],
    n = mobile ? 86 : 136;
  const dry = new T.Color(0xbcbaaa),
    wet = new T.Color(0x727f79),
    underRock = new T.Color(0x444f49);
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const x = (i / n - 0.5) * 64,
        z = (j / n - 0.5) * 65,
        y = floor(x, z);
      pts.push(x, y, z);
      const c = wet
        .clone()
        .lerp(dry, smooth(y, -0.22, 0.46))
        .multiplyScalar(0.96 + 0.04 * Math.sin(x * 0.9 + 2 * Math.sin(z * 0.43)) + 0.025 * rng());
      const roof =
        (1 - smooth(Math.abs(x + 0.1), 3.7, 6)) * smooth(z, -5.4, -3.8) * (1 - smooth(z, 1.65, 3.1));
      c.lerp(underRock, roof * 0.81);
      cols.push(c.r, c.g, c.b);
      if (i < n && j < n) {
        const a = i + (n + 1) * j;
        idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
      }
    }
  b.add(surface(pts, idx, cols));
  // Pen lines parallel the shore, like the two trailing strokes on the squid sheet.
  for (let i = 0; i < (mobile ? 125 : 220); i++) {
    const z = rng() * 49 - 23,
      side = rng() < 0.5 ? -1 : 1,
      dist = 2.55 + rng() * 4.5,
      len = 0.45 + rng() * 2.7;
    const p = Array.from({ length: 7 }, (_, j) => {
      const zz = z + (j * len) / 6,
        x = channel(zz) + side * (dist + 0.05 * Math.sin(j * 0.6));
      return [x, floor(x, zz) + 0.014, zz];
    });
    b.stroke(p, [0.002, 0.012 + rng() * 0.014, 0.001], i % 3 ? 0x858976 : 0xd0c7aa, 4, 8);
  }
}
function cliff(b, x, z, r, h, color, rng) {
  const n = 17,
    pts = [],
    idx = [],
    cols = [],
    c = new T.Color(color);
  const outline = Array.from({ length: n }, () => 0.76 + rng() * 0.37);
  for (let k = 0; k <= 5; k++)
    for (let j = 0; j < n; j++) {
      const a = (j * tau) / n,
        ring = [1.14, 1, 0.91, 0.85, 0.57, 0.01][k] * r * outline[j];
      const high = [-0.3, 0.18, 0.65, 0.88, 0.97, 1][k] * h + (k > 1 ? 0.07 * h * Math.sin(a * 3) : 0);
      pts.push(x + ring * Math.cos(a), high, z + ring * Math.sin(a));
      const shade = 0.83 + 0.12 * Math.sin(a * 2) + (0.1 * k) / 5;
      cols.push(c.r * shade, c.g * shade, c.b * shade);
      if (k < 5) {
        const l = k * n + j,
          m = k * n + ((j + 1) % n);
        idx.push(l, l + n, m, m, l + n, m + n);
      }
    }
  b.add(surface(pts, idx, cols));
}
function paperFan(b, x, z, size, rng) {
  const y = floor(x, z),
    a = rng() * tau;
  for (let k = 0; k < 5; k++) {
    const phi = a + k * 1.55,
      dx = Math.cos(phi),
      dz = Math.sin(phi),
      h = size * (0.35 + rng() * 0.7);
    const base = [x, y, z],
      tip = [x + dx * h * 0.7, y + h, z + dz * h * 0.7],
      mx = (x + tip[0]) / 2,
      mz = (z + tip[2]) / 2;
    const pts = [],
      faces = [];
    for (let j = 0; j <= 8; j++) {
      const t = j / 8,
        bulge = Math.sin(t * Math.PI * 0.85) ** 0.8 * h * 0.22 * (j % 2 ? 0.76 : 1);
      const axis = [x + dx * h * t * 0.7, y + h * t, z + dz * h * t * 0.7];
      pts.push(
        axis[0] - dz * bulge,
        axis[1] - bulge * 0.32,
        axis[2] + dx * bulge,
        ...axis,
        axis[0] + dz * bulge,
        axis[1] - bulge * 0.42,
        axis[2] - dx * bulge,
      );
      if (j < 8) {
        const q = j * 3;
        faces.push(q, q + 3, q + 1, q + 1, q + 3, q + 4, q + 1, q + 4, q + 2, q + 2, q + 4, q + 5);
      }
    }
    b.add(surface(pts, faces), k % 2 ? 0x727f70 : 0x9caa93);
    b.stroke([base, [mx, y + h * 0.51, mz], tip], [0.007, 0.012, 0.002], 0x4f5e54, 4, 5);
  }
}
function waterMaterial(offset, falls = false) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    fog: true,
    uniforms: T.UniformsUtils.merge([
      T.UniformsLib.fog,
      { offset: { value: offset } },
      { clock: { value: 0 }, pulse: { value: 99 }, origin: { value: new T.Vector2(SQUID[0], SQUID[2]) } },
    ]),
    vertexShader: `varying vec3 P; uniform vec3 offset;
#include <fog_pars_vertex>
void main(){vec3 transformed=position;vec4 world=modelMatrix*vec4(position,1.);P=world.xyz-offset;vec4 mvPosition=viewMatrix*world;gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
    fragmentShader:
      `varying vec3 P;uniform float clock,pulse;uniform vec2 origin;
#include <fog_pars_fragment>
float band(float x,float w){float f=abs(fract(x)-.5);return 1.-smoothstep(w,w+.035+fwidth(x)*.55,f);}
void main(){
float t=clock;vec2 p=P.xz;
` +
      (falls
        ? `
float s=sin(P.x*28.+sin(P.y*2.+t)*.35)+sin(P.z*48.+P.y*1.2+t*2.);
vec3 c=mix(vec3(.19,.30,.27),vec3(.77,.79,.65),smoothstep(-.8,1.3,s));
c+=.14*band(P.y*1.5+t*1.7+.16*sin(P.x*14.),.05);
`
        : `
float bend=4.6+2.1*sin(p.y*.25)-2.4*exp(-pow(abs(p.y-2.7),2.)/6.8),edge=smoothstep(1.1,2.95,abs(p.x-bend));
vec3 c=mix(vec3(.075,.19,.185),vec3(.32,.44,.37),edge);
float drift=p.y*1.45+.7*sin(p.x*.9+p.y*.43)+.14*sin(p.x*5.+t*.67)-t*.52;
float broken=smoothstep(.22,.91,sin(p.x*3.1+p.y*.82+sin(p.y*1.2)));
c+=vec3(.23,.26,.21)*band(drift,.025)*broken;
float d=length(p-vec2(3.48,2.65));c+=vec3(.24)*exp(-d*1.7)*band(d*2.6-t*1.35,.07);
float wake=length(p-origin)-pulse*1.65;
c+=vec3(.4)*exp(-abs(wake)*9.)*exp(-pulse*.64);
`) +
      `
gl_FragColor=vec4(c,1.);
#include <fog_fragment>
#include <colorspace_fragment>
}`,
  });
}
export function buildBend(parent, mobile) {
  const rng = mulberry32(1931),
    b = batch();
  terrain(b, rng, mobile);
  // Distant banks repeat the stepped geological contour of the frog at decreasing contrast.
  for (let i = 0; i < 76; i++) {
    const a = (tau * i) / 76,
      d = 38 + rng() * 20;
    cliff(b, Math.cos(a) * d, Math.sin(a) * d, 4 + rng() * 6, 3 + rng() * 9, 0x929a89, rng);
  }
  for (let i = 0; i < 46; i++) {
    const a = (tau * i) / 46,
      d = 22 + rng() * 7;
    cliff(b, Math.cos(a) * d, Math.sin(a) * d, 2 + rng() * 3, 1 + rng() * 4.4, 0x899281, rng);
  }
  for (let i = 0; i < (mobile ? 150 : 260); i++) {
    const z = rng() * 40 - 18,
      x = channel(z) + (rng() < 0.5 ? -1 : 1) * (1.65 + rng() * 4.6);
    const r = 0.035 + rng() ** 3 * 0.29,
      y = floor(x, z);
    b.oval([x, y, z], [r * 1.8, r * 0.68, r], i % 3 ? 0x929581 : 0xd0c9ae, [0, rng() * tau, 0], 7);
  }
  for (let i = 0; i < (mobile ? 34 : 58); i++) {
    const z = rng() * 43 - 19,
      x = channel(z) + (rng() < 0.5 ? -1 : 1) * (2.95 + rng() * 5);
    if (z < 2 && z > -5 && Math.abs(x) < 5) continue;
    paperFan(b, x, z, 0.3 + rng() * 0.95, rng);
  }
  // A narrow stone lip carries one watercourse out of the rock.
  b.stroke(
    [
      [3.55, 2.04, 0.95],
      [3.66, 2.16, 1.68],
      [3.57, 2.12, 2.16],
      [3.49, 1.96, 2.53],
    ],
    [0.42, 0.4, 0.35, 0.29],
    0x8b9281,
    11,
  );
  // The hooked foot just clears the low, scalloped ledge when the squid lets go.
  cliff(b, 4.56, 6.08, 0.52, 0.265, 0x969d8d, rng);
  b.finish(parent);
  const water = waterMaterial(parent.position),
    sheet = waterMaterial(parent.position, true);
  const plane = new T.Mesh(new T.PlaneGeometry(62, 64), water);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = WATER;
  parent.add(plane);
  const waterfall = batch();
  for (let i = 0; i < 25; i++) {
    const u = (i / 24 - 0.5) * 0.86,
      dx = 0.03 * Math.sin(i * 1.6);
    waterfall.stroke(
      [
        [3.55 + u, 2.38, 1.2],
        [3.62 + u, 2.54, 1.73],
        [3.54 + u, 2.47, 2.17],
        [3.49 + u, 2.22, 2.48],
        [3.48 + u + dx, 1.6, 2.58],
        [3.48 + u + dx, 0.09, 2.65],
      ],
      [0.02, 0.032, 0.031, 0.027, 0.018, 0.008],
      0xffffff,
      5,
      22,
    );
  }
  waterfall.finish(parent).material = sheet;
  let time = 0,
    pulse = 99;
  return {
    ripple(x, z) {
      pulse = 0;
      water.uniforms.origin.value.set(x, z);
    },
    update(dt) {
      time += dt;
      pulse += dt;
      water.uniforms.clock.value = sheet.uniforms.clock.value = time;
      water.uniforms.pulse.value = pulse;
    },
  };
}
