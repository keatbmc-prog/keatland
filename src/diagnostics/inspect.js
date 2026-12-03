// The resource inspector: walks every registered environment (plus whatever in the scene belongs to none)
// and breaks it down environment -> category -> asset, with geometry / texture sizes. Byte sizes are
// ESTIMATES (CPU-side array sizes for geometry; width x height x bytes-per-texel (+1/3 for mipmaps) for
// textures) since WebGL never reports real GPU memory. Run on demand, never per frame.
import * as THREE from 'three';

const MB = 1048576;
const texBytes = (t) => {
  if (!t) return 0;
  if (t.isRenderTargetTexture) return 0; // counted with the render targets
  const img = t.image ?? t.source?.data;
  let w = 0, h = 0, d = 1;
  if (t.isCubeTexture && Array.isArray(img)) { const f = img[0]; w = f?.width ?? 0; h = f?.height ?? 0; d = 6; }
  else if (img) { w = img.width ?? img.videoWidth ?? 0; h = img.height ?? img.videoHeight ?? 0; d = img.depth ?? 1; }
  if (t.isCompressedTexture && t.mipmaps?.length) return t.mipmaps.reduce((n, m) => n + (m.data?.byteLength ?? 0), 0) * (t.isCubeTexture ? 6 : 1);
  let bpp = 4;
  if (t.type === THREE.FloatType) bpp = 16; else if (t.type === THREE.HalfFloatType) bpp = 8;
  if (t.format === THREE.RedFormat || t.format === THREE.AlphaFormat) bpp /= 4;
  else if (t.format === THREE.RGFormat) bpp /= 2;
  const mip = t.generateMipmaps && t.minFilter !== THREE.NearestFilter && t.minFilter !== THREE.LinearFilter ? 4 / 3 : 1;
  return w * h * d * bpp * mip;
};
const geoBytes = (g, seen) => {
  let n = 0; const add = (a) => { if (!a) return; const arr = a.isInterleavedBufferAttribute ? a.data.array : a.array; if (!arr || seen.has(arr)) return; seen.add(arr); n += arr.byteLength; };
  for (const k in g.attributes) add(g.attributes[k]);
  for (const k in g.morphAttributes) g.morphAttributes[k].forEach(add);
  add(g.index); return n;
};
const triCount = (o) => {
  const g = o.geometry; if (!g) return 0;
  const n = g.index ? g.index.count : g.attributes.position?.count ?? 0;
  const dr = g.drawRange, used = Math.min(n, dr.count === Infinity ? n : dr.count);
  const inst = o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? (g.instanceCount === Infinity ? 1 : g.instanceCount) : 1;
  if (o.isMesh) return Math.floor(used / 3) * inst;
  return 0;
};
const materialsOf = (o) => (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []);
export const texturesOf = (m) => {
  const out = [];
  for (const k in m) { const v = m[k]; if (v && v.isTexture) out.push(v); }
  if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k]?.value; if (v && v.isTexture) out.push(v); else if (Array.isArray(v)) v.forEach((x) => x?.isTexture && out.push(x)); }
  return out;
};
const nameOf = (o) => { let p = o; while (p && !p.name) p = p.parent; const base = p ? p.name : '(unnamed)'; return o.name && p === o ? o.name : `${base}/${o.type}`; };

/** hash a geometry by layout + a sample of its positions (cheap; collisions are possible: duplicates are "suspected") */
function geoKey(g) {
  const a = g.attributes.position; if (!a) return null;
  let k = Object.keys(g.attributes).sort().map((n) => `${n}:${g.attributes[n].count}x${g.attributes[n].itemSize}`).join(',') + '|i' + (g.index?.count ?? 0);
  const arr = a.isInterleavedBufferAttribute ? null : a.array; let h = 0;
  if (arr) { const step = Math.max(1, Math.floor(arr.length / 64)); for (let i = 0; i < arr.length; i += step) h = (h * 31 + Math.round(arr[i] * 1000)) | 0; }
  else for (let i = 0; i < Math.min(a.count, 32); i++) h = (h * 31 + Math.round(a.getX(i) * 1000)) | 0;
  return k + '|' + h;
}
function texKey(t) {
  const img = t.image; if (!img) return null;
  const src = img.currentSrc || img.src;
  if (src && !src.startsWith('data:')) return 'url:' + src + '|' + t.flipY + t.colorSpace;
  if (t.isDataTexture && img.data) { let h = 0; const d = img.data, step = Math.max(1, Math.floor(d.length / 64)); for (let i = 0; i < d.length; i += step) h = (h * 31 + d[i]) | 0; return `data:${img.width}x${img.height}|${t.type}|${h}`; }
  return null; // canvases: not hashed (reading pixels back would itself be expensive)
}
const KEYS = ['type', 'transparent', 'opacity', 'side', 'blending', 'depthWrite', 'depthTest', 'vertexColors', 'flatShading', 'roughness', 'metalness', 'wireframe', 'alphaTest', 'size', 'sizeAttenuation', 'fog', 'toneMapped'];
function matKey(m) {
  if (m.isShaderMaterial || m.onBeforeCompile?.toString() !== THREE.Material.prototype.onBeforeCompile.toString()) return null; // custom shaders: uniforms differ in ways a key can't see
  const parts = KEYS.map((k) => m[k]);
  for (const k of ['color', 'emissive', 'specular', 'sheenColor']) if (m[k]?.isColor) parts.push(m[k].getHex());
  for (const t of texturesOf(m)) parts.push(t.source?.uuid);
  return parts.join('|');
}

/** full scan; `diag` gives the registries and ctx */
export function scan(diag) {
  const t0 = performance.now();
  const { scene, renderer, post } = diag.ctx;
  const reg = diag.reg;
  const envOf = new Map(); // root object -> env id
  const envs = [];
  for (const e of reg.envs) {
    const loaded = e.loaded ? !!e.loaded() : true;
    const roots = loaded ? (e.roots() || []).filter((r) => r && r.isObject3D) : [];
    roots.forEach((r) => envOf.set(r, e.id));
    envs.push({ id: e.id, label: e.label ?? e.id, loaded, active: e.active ? !!e.active() : false, roots });
  }
  const charRoots = new Map(); // obj -> name
  for (const c of reg.characters) { try { for (const x of c.fn() || []) if (x?.obj) charRoots.set(x.obj, x.name); } catch { /* not built */ } }
  const particleSet = new Set(); for (const f of reg.particles) { try { (f() || []).forEach((o) => o && particleSet.add(o)); } catch { /* */ } }

  const out = new Map(); // env -> record
  const rec = (id) => {
    if (!out.has(id)) { const e = envs.find((x) => x.id === id); out.set(id, { id, label: e?.label ?? id, loaded: e ? e.loaded : true, active: e ? e.active : true, objects: 0, drawables: 0, tris: 0, geoBytes: 0, texBytes: 0, texUpBytes: 0, geometries: new Set(), textures: new Set(), materials: new Set(), cats: new Map() }); }
    return out.get(id);
  };
  const uploaded = (t) => renderer.properties.has(t) && !!renderer.properties.get(t).__webglTexture;
  const seenArr = new Set(), geoSeen = new Map(), texSeen = new Map(); // global: count each resource once (first env that uses it)
  const pairs = new Map(); // geometry+material -> count (instancing candidates)
  const assetsAll = [];
  const lights = [];
  const visit = (o, env, cat, charName) => {
    if (envOf.has(o)) env = envOf.get(o);
    if (charRoots.has(o)) { cat = 'characters'; charName = charRoots.get(o); }
    const R = rec(env); R.objects++;
    let c = cat;
    if (!c) c = o.isPoints || particleSet.has(o) ? 'particles' : o.isInstancedMesh ? 'instanced meshes' : o.isLight ? 'lights' : o.isLine ? 'lines' : o.isSprite ? 'sprites' : o.isMesh ? 'meshes' : null;
    if (o.isLight) lights.push({ o, env });
    if (o.geometry || o.isSprite) {
      const C = R.cats.get(c) ?? { name: c, drawables: 0, tris: 0, geoBytes: 0, texBytes: 0, assets: [] }; R.cats.set(c, C);
      const g = o.geometry, mats = materialsOf(o);
      let gb = 0, tb = 0, tu = 0;
      if (g && !geoSeen.has(g)) { gb = geoBytes(g, seenArr); geoSeen.set(g, env); R.geometries.add(g); }
      for (const m of mats) { R.materials.add(m); for (const t of texturesOf(m)) { if (texSeen.has(t.source ?? t)) continue; texSeen.set(t.source ?? t, { env, t }); R.textures.add(t); const b = texBytes(t); tb += b; if (uploaded(t)) tu += b; } }
      const tris = triCount(o);
      R.drawables++; R.tris += tris; R.geoBytes += gb; R.texBytes += tb; R.texUpBytes += tu;
      C.drawables++; C.tris += tris; C.geoBytes += gb; C.texBytes += tb;
      const a = { name: (charName ? charName + ': ' : '') + nameOf(o), env, cat: c, tris, geoBytes: gb, texBytes: tb, materials: mats.length, instanced: o.isInstancedMesh ? o.count : 0, castShadow: !!o.castShadow, obj: o };
      C.assets.push(a); assetsAll.push(a);
      if (o.isMesh && !o.isInstancedMesh && g && mats.length === 1) { const k = g.uuid + '|' + mats[0].uuid; const p = pairs.get(k) ?? { n: 0, name: nameOf(o), env, tris: tris }; p.n++; pairs.set(k, p); }
    }
    for (const ch of o.children) visit(ch, env, c === 'characters' ? 'characters' : cat, charName);
  };
  for (const ch of scene.children) visit(ch, 'shared', null, null);

  // --- duplicates (suspected: hashes are sampled)
  const dupe = (items, keyFn, bytesFn) => {
    const groups = new Map();
    for (const it of items) { const k = keyFn(it); if (!k) continue; const g = groups.get(k) ?? []; g.push(it); groups.set(k, g); }
    return [...groups.values()].filter((g) => g.length > 1).map((g) => ({ count: g.length, wastedBytes: (g.length - 1) * bytesFn(g[0]), sample: g[0] }));
  };
  const allGeos = [...geoSeen.keys()], allTex = [...texSeen.values()].map((v) => v.t);
  const allMats = new Set(); for (const r of out.values()) r.materials.forEach((m) => allMats.add(m));
  const dupGeo = dupe(allGeos, geoKey, (g) => geoBytes(g, new Set())).map((d) => ({ ...d, name: d.sample.name || d.sample.type, env: geoSeen.get(d.sample) })).sort((a, b) => b.wastedBytes - a.wastedBytes);
  const dupTex = dupe(allTex, texKey, texBytes).map((d) => ({ ...d, name: d.sample.name || (d.sample.image?.src ?? '').split('/').pop() || 'texture' })).sort((a, b) => b.wastedBytes - a.wastedBytes);
  const dupMat = dupe([...allMats], matKey, () => 0).map((d) => ({ ...d, name: d.sample.name || d.sample.type })).sort((a, b) => b.count - a.count);
  const instancing = [...pairs.values()].filter((p) => p.n >= 8).sort((a, b) => b.n - a.n);

  // --- render targets and shadow maps (GPU-only allocations; estimated)
  const rts = [];
  const rtBytes = (rt, label) => { if (!rt) return; const t = rt.texture ?? rt.textures?.[0]; const bpp = t?.type === THREE.HalfFloatType ? 8 : t?.type === THREE.FloatType ? 16 : 4; const depth = rt.depthBuffer ? 4 : 0; rts.push({ label, w: rt.width, h: rt.height, bytes: rt.width * rt.height * (bpp + depth) * (rt.isWebGLCubeRenderTarget ? 6 : 1) }); };
  if (post?.composer) { rtBytes(post.composer.renderTarget1, 'composer A'); rtBytes(post.composer.renderTarget2, 'composer B'); }
  if (post?.bloom) { (post.bloom.renderTargetsHorizontal || []).forEach((r, i) => rtBytes(r, 'bloom H' + i)); (post.bloom.renderTargetsVertical || []).forEach((r, i) => rtBytes(r, 'bloom V' + i)); rtBytes(post.bloom.renderTargetBright, 'bloom bright'); }
  for (const { o } of lights) if (o.shadow?.map) rtBytes(o.shadow.map, `shadow map: ${o.name || o.type}`);

  // --- lights
  const visChain = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const lightRows = lights.map(({ o, env }) => ({ name: o.name || o.type, type: o.type, env, visible: visChain(o), intensity: +o.intensity.toFixed(3), castShadow: !!o.castShadow && renderer.shadowMap.enabled, mapSize: o.castShadow ? o.shadow.mapSize.x : 0, passes: o.castShadow ? (o.isPointLight ? 6 : 1) : 0 }));
  const shadowCasters = assetsAll.filter((a) => a.castShadow && visChain(a.obj)).length;

  // --- post
  const passes = post?.composer ? post.composer.passes.map((p) => ({ name: p.constructor.name, enabled: p.enabled })) : [];

  // --- flags
  const flags = [];
  const totGeo = assetsAll.reduce((n, a) => n + a.geoBytes, 0), totTex = assetsAll.reduce((n, a) => n + a.texBytes, 0);
  for (const a of assetsAll) {
    if (a.geoBytes > Math.max(1.5 * MB, totGeo * 0.08)) flags.push({ kind: 'estimated', area: 'geometry', text: `${a.name} [${a.env}] holds ~${(a.geoBytes / MB).toFixed(1)} MB of geometry (${a.tris.toLocaleString()} tris)` });
    else if (a.tris > 150000) flags.push({ kind: 'measured', area: 'geometry', text: `${a.name} [${a.env}] is ${a.tris.toLocaleString()} triangles in one draw${a.instanced ? ` (instanced x${a.instanced})` : ''}` });
    if (a.texBytes > Math.max(4 * MB, totTex * 0.12)) flags.push({ kind: 'estimated', area: 'textures', text: `${a.name} [${a.env}] uses ~${(a.texBytes / MB).toFixed(1)} MB of textures` });
  }
  for (const r of out.values()) if (r.id !== 'shared' && r.loaded && !r.active) flags.push({ kind: 'measured', area: 'environments', text: `${r.label} is loaded but hidden: ${r.drawables} drawables, ~${((r.geoBytes + r.texBytes) / MB).toFixed(1)} MB (est.) kept in memory (textures uploaded to the GPU so far: ~${(r.texUpBytes / MB).toFixed(1)} MB)` });
  for (const d of dupGeo.slice(0, 6)) flags.push({ kind: 'suspected', area: 'duplicates', text: `${d.count} identical-looking geometries "${d.name}" [${d.env}] (~${(d.wastedBytes / MB).toFixed(2)} MB could be shared)` });
  for (const d of dupTex.slice(0, 6)) flags.push({ kind: 'suspected', area: 'duplicates', text: `${d.count} textures from the same source "${d.name}" (~${(d.wastedBytes / MB).toFixed(2)} MB could be shared)` });
  for (const d of dupMat.slice(0, 6)) flags.push({ kind: 'suspected', area: 'duplicates', text: `${d.count} materials with identical settings (${d.name}) could be one` });
  for (const p of instancing.slice(0, 6)) flags.push({ kind: 'suspected', area: 'draw calls', text: `"${p.name}" [${p.env}] is drawn ${p.n} times with the same geometry + material: one InstancedMesh would be 1 draw (no visual change)` });
  for (const l of lightRows) {
    if (l.castShadow && l.visible && l.intensity === 0) flags.push({ kind: 'measured', area: 'lights', text: `${l.name} casts shadows at intensity 0: its shadow map is rendered every frame for no light` });
    if (l.castShadow && l.mapSize >= 2048) flags.push({ kind: 'estimated', area: 'lights', text: `${l.name} shadow map ${l.mapSize}² x${l.passes} pass(es) re-renders ${shadowCasters} casters each frame` });
  }
  if (post?.bloom?.enabled) flags.push({ kind: 'estimated', area: 'post', text: `bloom: ~${2 * (post.bloom.nMips ?? 5) + 3} full/partial-screen passes per frame at ${post.bloom.resolution?.x ?? '?'}x${post.bloom.resolution?.y ?? '?'}` });
  const progs = renderer.info.programs?.length ?? 0;
  if (progs > 200) flags.push({ kind: 'measured', area: 'shaders', text: `${progs} shader programs compiled (each distinct material/define combination is its own program: compile hitches on first view, driver memory)` });
  // leaks: revisits of an environment that come back with more GPU resources than the last visit
  const lastAt = new Map();
  for (const tr of diag.transitions) {
    if (!tr.after) continue;
    const prev = lastAt.get(tr.to);
    if (prev && (tr.after.geometries > prev.geometries + 2 || tr.after.textures > prev.textures + 2)) flags.push({ kind: 'suspected', area: 'leaks', text: `back in ${tr.to}: geometries ${prev.geometries}→${tr.after.geometries}, textures ${prev.textures}→${tr.after.textures} since the last visit (not released)` });
    lastAt.set(tr.to, tr.after);
  }

  const envList = [...out.values()].map((r) => ({
    id: r.id, label: r.label, loaded: r.loaded, active: r.active, objects: r.objects, drawables: r.drawables, tris: r.tris,
    geoBytes: r.geoBytes, texBytes: r.texBytes, texUpBytes: r.texUpBytes, geometries: r.geometries.size, textures: r.textures.size, materials: r.materials.size,
    cats: [...r.cats.values()].map((c) => ({ ...c, assets: c.assets.sort((a, b) => b.geoBytes + b.texBytes - a.geoBytes - a.texBytes || b.tris - a.tris).map(({ obj, ...rest }) => rest) })).sort((a, b) => b.geoBytes + b.texBytes - a.geoBytes - a.texBytes),
  })).sort((a, b) => (b.active - a.active) || b.geoBytes + b.texBytes - a.geoBytes - a.texBytes);
  return {
    scanMs: performance.now() - t0,
    totals: { geoBytes: totGeo, texBytes: totTex, texUpBytes: [...out.values()].reduce((n, r) => n + r.texUpBytes, 0), rtBytes: rts.reduce((n, r) => n + r.bytes, 0), drawables: assetsAll.length, tris: assetsAll.reduce((n, a) => n + a.tris, 0), shadowCasters },
    envs: envList, renderTargets: rts, lights: lightRows, passes,
    duplicates: { geometries: dupGeo.map(({ sample, ...d }) => d), textures: dupTex.map(({ sample, ...d }) => d), materials: dupMat.map(({ sample, ...d }) => d), instancing },
    flags,
  };
}
