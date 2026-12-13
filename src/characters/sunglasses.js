import { BoxGeometry, BufferAttribute, ExtrudeGeometry, Group, Matrix4, Mesh, MeshLambertMaterial, MeshStandardMaterial, Shape } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const shadeMaterial = new MeshLambertMaterial({ vertexColors:true });

export function addSunglasses(rig,{ compact = false } = {}) {
  const glasses = new Group();
  glasses.name = 'Sunglasses';
  glasses.position.set(0,rig.study.head[1]*.83,.171);
  rig.head.add(glasses);
  const frame = new MeshStandardMaterial({name:'Charcoal frames',color:0x171819,roughness:.6});
  const lens = new MeshStandardMaterial({name:'Smoke lenses',color:0x222a31,roughness:.29,metalness:.24});
  for(const side of [-1,1]) {
    const shape = new Shape();
    shape.moveTo(-.060,.018);
    shape.lineTo(-.041,.040);
    shape.lineTo(.052,.036);
    shape.lineTo(.065,.021);
    shape.lineTo(.046,-.032);
    shape.lineTo(-.036,-.039);
    shape.closePath();
    const outer = new Mesh(new ExtrudeGeometry(shape,{depth:.014,bevelEnabled:false}),frame);
    outer.name=side<0?'FrameL':'FrameR';
    outer.position.x=side*.084;
    outer.rotation.y=side*.10;
    glasses.add(outer);
    const inner = new Mesh(new ExtrudeGeometry(shape,{depth:.002,bevelEnabled:false}),lens);
    inner.name=side<0?'LensL':'LensR';
    inner.position.z=.014;
    inner.scale.set(.85,.79,1);
    outer.add(inner);
    const arm = new Mesh(new BoxGeometry(.013,.014,.142),frame);
    arm.name=side<0?'TempleL':'TempleR';
    arm.position.set(side*.145,.018,-.063);
    glasses.add(arm);
  }
  const bridge = new Mesh(new BoxGeometry(.054,.015,.015),frame);
  bridge.name='Bridge';
  bridge.position.y=.021;
  glasses.add(bridge);
  if (compact) {
    const parts = [];
    glasses.updateWorldMatrix(true,true);
    const inverse = glasses.matrixWorld.clone().invert();
    glasses.traverse(node=>{
      if (!node.isMesh) return;
      const geometry = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
      geometry.applyMatrix4(new Matrix4().multiplyMatrices(inverse,node.matrixWorld));
      const colors = new Float32Array(geometry.attributes.position.count*3);
      for(let i=0;i<colors.length;i+=3) node.material.color.toArray(colors,i);
      geometry.setAttribute('color',new BufferAttribute(colors,3));
      parts.push(geometry);
      node.geometry.dispose();
    });
    glasses.clear();
    const merged = mergeGeometries(parts);
    parts.forEach(part=>part.dispose());
    frame.dispose();
    lens.dispose();
    glasses.add(new Mesh(merged,shadeMaterial));
  }
  return glasses;
}
