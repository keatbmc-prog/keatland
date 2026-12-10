import * as THREE from 'three';
import { noise3 } from '../../core/noise.js';
import { DEPARTURE, trailDistance } from './layout.js';
import { sstep } from './kit.js';

// Slightly wider by the meadow and the arch, pinched where the path rounds the fence.
function halfWidth(x) {
  return 1.42 + 0.22 * sstep(x, 20, 14) - 0.22 * sstep(Math.abs(x - 25), 4, 0)
    + 0.20 * sstep(x, 42, 48);
}

export function trailWear(x, z) {
  const distance = trailDistance(x, z);
  if (distance > 2.3) return 0;
  const scallops = noise3(x * 1.35, 3.5, z * 1.35) * 0.22;
  const edge = sstep(distance + scallops - halfWidth(x), 0.41, -0.40);
  return edge * (0.9 + 0.1 * noise3(x * 2.8, 8.3, z * 2.8));
}

// The wear is sampled per fragment so the shoulders hold up on the phone terrain grid.
export function shadeTrail(material, mobile) {
  const bounds = new THREE.Vector4(10, -10, 44, 32);
  const width = mobile ? 256 : 512, height = mobile ? 192 : 384;
  const data = new Uint8Array(width * height);
  for (let row = 0; row < height; row++) {
    const z = bounds.y + (row + 0.5) * bounds.w / height;
    for (let column = 0; column < width; column++) {
      const x = bounds.x + (column + 0.5) * bounds.z / width;
      data[row * width + column] = Math.round(255 * trailWear(x, z));
    }
  }
  const mask = new THREE.DataTexture(data, width, height, THREE.RedFormat);
  mask.magFilter = THREE.LinearFilter;
  mask.minFilter = THREE.LinearMipmapLinearFilter;
  mask.generateMipmaps = true;
  mask.needsUpdate = true;

  const organic = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'kl-organic-trail';
  material.onBeforeCompile = (shader) => {
    organic(shader);
    Object.assign(shader.uniforms, {
      uTrailMask: { value: mask },
      uTrailBounds: { value: bounds },
      uDryClay: { value: new THREE.Color(0xc4a57d) },
      uDampClay: { value: new THREE.Color(0x977250) },
    });
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uTrailMask;
        uniform vec4 uTrailBounds;
        uniform vec3 uDryClay, uDampClay;`)
      .replace('#include <roughnessmap_fragment>', `
        vec2 trailUV = (vKlObj.xz - uTrailBounds.xy) / uTrailBounds.zw;
        float wear = texture2D(uTrailMask, trailUV).r;
        if (wear > 0.005) {
          vec3 soil = vec3(vKlObj.x, 4.6, vKlObj.z);
          float patches = kl_snoise(soil * 1.1) * 0.23;
          float grit = kl_snoise(soil * 23.0) * 0.12;
          vec3 clay = mix(uDampClay, uDryClay, clamp(0.69 + patches + grit, 0.0, 1.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, clay, wear);
        }
        #include <roughnessmap_fragment>`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (wear > 0.005) normal = normalize(mix(normal, nonPerturbedNormal, wear * 0.67));`);
  };
}

// Uneven pockets open a view along each bend and leave gaps around the specimen habitats.
export const VERGE_PATCHES = [
  [0.023, -1, 4], [0.064, 1, 6], [0.111, 1, 3], [0.183, -1, 4],
  [0.245, 1, 8], [0.292, -1, 5], [0.371, 1, 7], [0.421, 1, 4],
  [0.485, -1, 6], [0.523, 1, 7], [0.602, -1, 5], [0.683, -1, 8],
  [0.731, 1, 6], [0.792, -1, 4], [0.826, 1, 5], [0.918, -1, 7],
  [0.944, 1, 7], [0.976, -1, 4],
];

export function vergePoint(t, offset) {
  const along = THREE.MathUtils.clamp(t, 0, 1);
  const p = DEPARTURE.getPointAt(along);
  const d = DEPARTURE.getTangentAt(along);
  return p.set(p.x + d.z * offset, 0, p.z - d.x * offset);
}
