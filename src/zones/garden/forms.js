import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const v = (x, y, z) => new T.Vector3(x, y, z);
export const tau = Math.PI * 2;
export const smooth = T.MathUtils.smoothstep;
export const ink = new T.MeshStandardMaterial({
  color: 0xffffff,
  vertexColors: true,
  roughness: 0.95,
  side: T.DoubleSide,
});

// Graphite on warm paper: broken parallel strokes are strongest on oblique surfaces.
// Sample in object space so these marks stay attached to a moving limb.
ink.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'varying vec3 sheetPos; varying vec3 sheetNormal;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n sheetPos=position; sheetNormal=normal;',
    );
  shader.fragmentShader =
    `varying vec3 sheetPos; varying vec3 sheetNormal;
    float hashSheet(vec2 p){return fract(sin(dot(p,vec2(27.13,179.41)))*4375.21);}
    float sheetNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hashSheet(i),hashSheet(i+vec2(1.,0.)),f.x),mix(hashSheet(i+vec2(0.,1.)),hashSheet(i+1.),f.x),f.y);}
    float strokeBand(float t,float width){float aa=max(.014,fwidth(t)*.7);return (1.-smoothstep(width,width+aa,abs(fract(t)-.5)))*(1.-smoothstep(.33,.75,aa));}
  ` +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
    vec3 sp=sheetPos,sn=normalize(sheetNormal); float wall=1.-smoothstep(.45,.92,abs(sn.y));
    vec2 paper=vec2(sp.x+.43*sp.z,sp.y+.48*sp.z);
    float grain=sheetNoise(paper*3.)+.5*sheetNoise(paper*10.);
    float mineral=sin(sp.y*5.+sin(sp.x*1.4+sp.z)+grain*.65);
    float hatch=strokeBand(paper.x*21.+paper.y*4.+grain*.92,.052);
    float ledge=strokeBand(sp.y*2.35+sin(sp.x*.75+sp.z*.9)*.46+grain*.21,.023);
    float shade=.45+.55*clamp(dot(sn,normalize(vec3(.67,-.3,-.58))),0.,1.);
    diffuseColor.rgb *= .92+.11*grain+.055*mineral*wall;
    diffuseColor.rgb *= 1.-hatch*wall*shade*.44*smoothstep(.65,1.05,grain)-ledge*wall*smoothstep(.64,1.05,grain)*.34;
  `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
    float edgeInk=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),5.);
    outgoingLight *= 1.-.48*edgeInk;
    #include <opaque_fragment>`,
      );
};
// Bake the little marks and stones into a single draw per moving part.
export function batch() {
  const pieces = [];
  function add(geometry, color, matrix) {
    if (matrix) geometry.applyMatrix4(matrix);
    geometry.deleteAttribute('uv');
    if (!geometry.attributes.color) {
      const c = new T.Color(color),
        a = [];
      for (let i = 0; i < geometry.attributes.position.count; i++) a.push(c.r, c.g, c.b);
      geometry.setAttribute('color', new T.Float32BufferAttribute(a, 3));
    }
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    pieces.push(flat);
    if (flat !== geometry) geometry.dispose();
  }
  function oval(at, size, color, rotation = [0, 0, 0], segments = 16) {
    const g = new T.SphereGeometry(1, segments, Math.ceil(segments * 0.65));
    g.scale(...size);
    g.rotateX(rotation[0]);
    g.rotateY(rotation[1]);
    g.rotateZ(rotation[2]);
    g.translate(...at);
    add(g, color);
  }
  function stroke(points, radii, color, sides = 7, steps = 0) {
    const curve = new T.CatmullRomCurve3(points.map((p) => v(...p)));
    const n = steps || Math.max(8, (points.length - 1) * 4);
    const frames = curve.computeFrenetFrames(n, false),
      verts = [],
      indices = [];
    const pos = v(),
      offset = v();
    for (let i = 0; i <= n; i++) {
      const t = curve.getUtoTmapping(i / n),
        f = t * (radii.length - 1),
        k = Math.floor(f);
      const r = T.MathUtils.lerp(radii[k], radii[Math.min(k + 1, radii.length - 1)], f - k);
      curve.getPoint(t, pos);
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * tau;
        offset
          .copy(frames.normals[i])
          .multiplyScalar(r * Math.cos(a))
          .addScaledVector(frames.binormals[i], r * Math.sin(a))
          .add(pos);
        verts.push(offset.x, offset.y, offset.z);
        if (i < n) {
          const a0 = i * sides + j,
            b = i * sides + ((j + 1) % sides);
          indices.push(a0, b, a0 + sides, b, b + sides, a0 + sides);
        }
      }
    }
    add(surface(verts, indices), color);
  }
  function finish(parent) {
    if (!pieces.length) return;
    const g = mergeGeometries(pieces);
    const m = new T.Mesh(g, ink);
    parent.add(m);
    for (const p of pieces) p.dispose();
    pieces.length = 0;
    return m;
  }
  return { add, oval, stroke, finish };
}
export function surface(points, indices, colors) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(indices);
  if (colors) g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}
