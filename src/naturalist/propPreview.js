import { Matrix4, Vector3 } from 'three';

const names = {
  crate: 'Wooden crate', slab: 'Stone slab', pebble: 'Pebble', jar: 'Clay jar',
  plank: 'Wooden plank', menhir: 'Standing stone', 'motors-barrel': 'Blue barrel',
  'motors-barrel-1': 'Rusty barrel', 'motors-dumpster': 'Dumpster',
  'reception-stool': 'Reception stool', 'reception-chair': 'Waiting chair',
  'reception-plant': 'Potted plant', 'reception-bucket': 'Mop bucket',
  'woods-rock': 'Pond rock', 'woods-grotto-stone': 'Grotto stone',
  'cavern-rubble': 'Cavern rock', 'reception-complaints-box': 'Complaints box',
  'reception-mop': 'Mop', 'reception-carton': 'Cardboard box', 'reception-floor-fan': 'Floor fan',
  'reception-water-jug': 'Water jug', 'reception-ladder-sign': 'Career ladder sign',
  'reception-brochure-table': 'Brochure table', 'reception-fridge': 'Mini-fridge',
  'reception-vending-machine': 'Vending machine', 'backrooms-filing-cabinet': 'Filing cabinet',
  'motors-lot-sign': 'Motors lot sign', 'motors-risk-sign': 'Risk sign',
  'backrooms-chair-seat': 'Chair seat', 'backrooms-chair-back': 'Chair back', 'backrooms-chair-leg': 'Chair leg',
};

export function propName(body) {
  if (body.parts || body.id?.startsWith('construction:')) return body.opts.kind;
  return names[body.id] ?? names[body.id?.replace(/-[a-z0-9]$/, '')] ?? 'Held object';
}

const previews = new WeakMap();
const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

function outline(points) {
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  const chain = (list) => {
    const hull = [];
    for (const p of list) {
      while (hull.length > 1 && cross(hull.at(-2), hull.at(-1), p) <= 0) hull.pop();
      hull.push(p);
    }
    return hull.slice(0, -1);
  };
  return chain(points).concat(chain(points.reverse()));
}

// Project the real prop's mesh silhouettes onto a small canvas. This uses the mesh
// colors and shapes without a second WebGL context or a duplicate scene object.
export function propPreview(body) {
  const cached = previews.get(body);
  if (cached?.condition === (body.condition ?? 0) && cached.url) return cached.url;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 112;
  const pen = canvas.getContext('2d');
  const root = body.object;
  root.updateWorldMatrix(true, !body.parts);
  const local = root.matrixWorld.clone().invert();
  const transform = new Matrix4(), vertex = new Vector3();
  const parts = [];
  const project = (mesh) => {
    const vertices = mesh.geometry?.attributes.position;
    if (!mesh.isMesh || !vertices) return;
    transform.multiplyMatrices(local, mesh.matrixWorld);
    const points = [];
    let depth = 0;
    for (let i = 0; i < vertices.count; i++) {
      vertex.fromBufferAttribute(vertices, i).applyMatrix4(transform);
      const { x, y, z } = vertex;
      points.push({ x: x * 0.85 - z * 0.53, y: -y * 0.92 + x * 0.20 + z * 0.32 });
      depth += x * 0.53 + z * 0.85 + y * 0.4;
    }
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const color = mesh.geometry.attributes.color;
    const fill = color ? '#' + (material?.color?.clone().setRGB(color.getX(0), color.getY(0), color.getZ(0)).getHexString() ?? '92867a')
      : '#' + (material?.color?.getHexString() ?? '92867a');
    parts.push({ points: outline(points), depth: depth / vertices.count, fill });
  };
  if (body.parts) for (const { body: component } of body.parts) {
    component.object.updateWorldMatrix(true, true);
    component.object.traverse(project);
  }
  else root.traverse(project);
  const points = parts.flatMap((part) => part.points);
  if (points.length) {
    const minX = Math.min(...points.map((p) => p.x)), maxX = Math.max(...points.map((p) => p.x));
    const minY = Math.min(...points.map((p) => p.y)), maxY = Math.max(...points.map((p) => p.y));
    const scale = 88 / Math.max(maxX - minX, maxY - minY, 0.01);
    pen.translate(56 - (minX + maxX) * scale / 2, 56 - (minY + maxY) * scale / 2);
    for (const part of parts.sort((a, b) => a.depth - b.depth)) {
      if (part.points.length < 2) continue;
      pen.beginPath();
      part.points.forEach(({ x, y }, i) => i ? pen.lineTo(x * scale, y * scale) : pen.moveTo(x * scale, y * scale));
      pen.closePath();
      pen.fillStyle = part.fill;
      pen.fill();
      pen.strokeStyle = '#463228';
      pen.lineWidth = 2;
      pen.lineJoin = 'round';
      pen.stroke();
    }
  }
  const url = canvas.toDataURL();
  previews.set(body, { condition: body.condition ?? 0, url });
  return url;
}
