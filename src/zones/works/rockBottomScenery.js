import * as THREE from 'three';
import { mulberry32 } from '../../core/noise.js';
import { signPlane, signTexture } from '../../story/paint.js';
import { WL } from './layout.js';
import { corrugated, steelPlate } from './paint.js';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const box=new THREE.BoxGeometry(1,1,1);
const lane=WL.freedom.z;
export const QUARRY_X=96;
export const quarryMarks=[V(-7,0,-10.9),V(-10.2,0,-8.2),V(-3.5,0,-10.6)];
export const quarryArrival=V(-7.8,0,-2.9);
export const roadArrival=V(27,0,WL.freedom.z+1.5);
const surface = (color,extra={})=>new THREE.MeshStandardMaterial({color,roughness:.92,...extra});
export function slab(parent,position,dimensions,material) {
  const mesh=new THREE.Mesh(box,material);
  mesh.position.copy(position); mesh.scale.copy(dimensions); parent.add(mesh);
  return mesh;
}
export function placard(parent,position,size,lines,options={}) {
  const tex=signTexture(lines,{w:1024,h:440,font:'Oswald',bg:'#b8ab85',fg:'#2a261b',weather:.14,...options});
  const plate=signPlane(tex,size,size*.43,{emissive:.18}); plate.position.copy(position); parent.add(plate);
  return plate;
}
function stones(parent,geometry,entries,material) {
  const pile=new THREE.InstancedMesh(geometry,material,entries.length), dummy=new THREE.Object3D();
  entries.forEach(({p,s,yaw,color},i)=>{
    dummy.position.copy(p); dummy.scale.copy(s); dummy.rotation.y=yaw;
    dummy.updateMatrix(); pile.setMatrixAt(i,dummy.matrix); pile.setColorAt(i,new THREE.Color(color));
  });
  parent.add(pile); return pile;
}

export function buildRockBottomScenery(root,quality) {
  const quarry=new THREE.Group(); quarry.name='works:quarry'; quarry.position.x=QUARRY_X; root.add(quarry);
  const road=new THREE.Group(); road.name='works:freedom-road'; root.add(road);
  quarry.userData.collisionManaged=road.userData.collisionManaged=true;
  const rand=mulberry32(182);
  const gravel=surface(0x7a664c), rust=surface(0x584b3d), steel=surface(0x79766a,{metalness:.58});
  slab(quarry,V(0,-.26,0),V(40,.51,45),gravel);
  const banks=new THREE.Group(); quarry.add(banks);
  const cuts=[];
  for(let course=0;course<7;course++) {
    for(let i=0;i<16;i++) {
      const x=-21+i*2.85, y=.92+course*1.63;
      cuts.push({p:V(x,y,-15.0-course*.65+rand()*.42),s:V(3.3,1.7,5.8+rand()),yaw:(rand()-.5)*.16,
        color:[0x8d785b,0xa4916d,0x665846,0x7c6853][(course+i%2)%4]});
    }
    for(const side of [-1,1]) for(let i=0;i<10;i++){
      cuts.push({p:V(side*(20+course*.68),.86+course*1.55,-16+i*4.6),
        s:V(4.1,1.7,5),yaw:rand()*.18,color:course%3===1?0x746656:0x917d61});
    }
  }
  stones(banks,box,cuts,surface(0xffffff));
  const stone=new THREE.IcosahedronGeometry(1,0);
  const chips=Array.from({length:quality.mobile?105:210},()=>{
    const x=(rand()-.5)*38,z=(rand()-.5)*42,s=.08+rand()*.51;
    return {p:V(x,s*.15,z),s:V(s,s*.5,s*.76),yaw:rand()*5,color:rand()<.5?0x97826a:0x564b3d};
  });
  stones(quarry,stone,chips,surface(0xffffff));
  const stairs=new THREE.Group(); quarry.add(stairs);
  for(let i=0;i<5;i++) slab(stairs,V(-7+i*.62,.09+i*.105,-11.85),V(.73,.19+i*.21,1.52),rust);
  const sign=placard(quarry,V(-11.75,3.25,-12.4),5.4,[
    'KEATLAND EXCAVATION & PERSONAL DEVELOPMENT','ROCK BOTTOM IS A QUARRY.',
    'PLEASE EXCAVATE RESPONSIBLY.','KEATLAND IS NOT RESPONSIBLE FOR EMPLOYEES',
    'WHO FORGET TO BUILD THE FUCKING STAIRS.',
  ],{sizes:[.64,1,.78,.52,.57]});
  for (const x of [-13,-10.55]) slab(quarry,V(x,1.35,-12.49),V(.11,2.7,.12),rust);
  slab(quarry,V(-2,.005,-11.32),V(4.35,.017,3.5),surface(0x342922));
  const fissure=new THREE.Line(new THREE.BufferGeometry().setFromPoints([
    V(-6,3,-11.96),V(-4,2.7,-11.94),V(-3.7,2,-11.94),V(-.6,1.7,-11.94),V(.5,1,-11.94),
  ]),new THREE.LineBasicMaterial({color:0x282015}));
  quarry.add(fissure);
  const rubble=new THREE.Group();quarry.add(rubble);
  const chunks=Array.from({length:14},()=> {
    const m=new THREE.Mesh(stone,rust); rubble.add(m);
    return {m,x:-4+rand()*5,y:2+rand()*6,z:-11.8+rand()*.7,spin:rand()*6,scale:.2+rand()*.53};
  });
  const scrap=new THREE.Group(); quarry.add(scrap);
  const crate=surface(0x766a4a), yellow=surface(0xb59a48), fabric=surface(0x596754);
  const trash=Array.from({length:19},(_,i)=>{
    const obj=new THREE.Group(); scrap.add(obj);
    slab(obj,V(0,.04,0),V(.24+rand()*.87,.11+rand()*.41,.13+rand()*.6),[crate,rust,steel,fabric][i%4]);
    if(i===3) { // Broken chair.
      slab(obj,V(0,.42,-.23),V(.61,.7,.07),crate);
      for(const sign of [-1,1]) slab(obj,V(sign*.25,-.18,.18),V(.07,.35,.07),crate);
    }
    if(i===6) slab(obj,V(0,.36,0),V(1.2,.1,.63),crate); // HR desk.
    return {obj,to:V(-3.8+rand()*3.3,.16+rand()*.62,-12.2+rand()*2),yaw:rand()*6};
  });
  const cords=placard(quarry,V(-8,1,-9.7),1.55,['CORDS THAT GO','TO SOMETHING'],{bg:'#6b604d',fg:'#eee1c0'});
  const bubble=new THREE.Mesh(new THREE.SphereGeometry(.31,10,6),surface(0xb5ad63,{transparent:true,opacity:.6}));
  bubble.position.set(-1,.44,-10.2); quarry.add(bubble);
  const booth=new THREE.Group(); booth.position.set(2,0,-8.9); quarry.add(booth);
  slab(booth,V(0,1.58,-.35),V(3.5,3.16,.18),surface(0x6d6150,{map:steelPlate(16,'#73705e')}));
  placard(booth,V(0,2.72,-.23),2.8,['QUARRY SERVICE STATION']);
  const detector=new THREE.Mesh(new THREE.CylinderGeometry(.24,.23,.089,12),surface(0xd6cfb7));
  detector.rotation.x=Math.PI/2; detector.position.set(.7,1.5,-.18); booth.add(detector);
  const trade=placard(booth,V(0,1.05,-.22),2.85,['KEATLAND INTERNATIONAL','AMERICA ROCKS → ??? → PLATTY','NO FEDS']);
  const desk=new THREE.Group(); desk.position.set(-6.6,0,-8.8); quarry.add(desk);
  slab(desk,V(0,.94,0),V(3,.13,.95),crate);
  for (const x of [-1.23,1.23]) slab(desk,V(x,.46,0),V(.18,.9,.81),crate);
  placard(desk,V(0,.59,.5),2.8,['HUMANE REALIZATIONS','TEMPORARY OFFICE'],{bg:'#6a5742',fg:'#f0e2be'});
  const ladder=placard(desk,V(0,2.74,-.09),4.5,[
    'LATERAL ADVANCEMENT','EMPLOYEE  →  SPECIALIST  →  SENIOR SPECIALIST',
    '↑                                                           ↓',
    'OPERATIONS  ←  EXECUTIVE  ←  DIRECTOR  ←  SUPERVISOR',
  ],{sizes:[1,.63,.58,.59]});
  const handbook=placard(desk,V(-.4,1.35,.25),2.25,[
    'EMPLOYEE HANDBOOK','ENTRY LEVEL  /  SUFFERING','CHARACTER DEVELOPMENT',
    'ADDITIONAL RESPONSIBILITIES','SAME PAY  /  SUFFERING II',
  ],{sizes:[1,.64,.61,.61,.65]});
  const highway=slab(quarry,V(1,.04,16),V(36,.075,3.2),surface(0x55524b));
  const trucks=Array.from({length:2},(_,i)=>slab(quarry,V(-18,.5,15+i),V(2.8,1,1.2),i?steel:yellow));

  // The street meets the existing Works doorway at grade.
  const weeds=surface(0x797957), paving=surface(0x514e48);
  slab(road,V(37,-.3,WL.freedom.z),V(39,.58,30),weeds);
  slab(road,V(39,.008,WL.freedom.z),V(40,.05,6.2),paving);
  for(let i=0;i<11;i++) slab(road,V(22+i*3,.047,WL.freedom.z),V(1.04,.01,.09),yellow);
  for(let i=0;i<7;i++) {
    const x=22+i*4.8;
    slab(road,V(x,2.9,WL.freedom.z-6),V(.19,5.8,.19),rust);
    slab(road,V(x,4.9,WL.freedom.z-6),V(.16,.16,1.4),rust);
  }
  stones(road,stone,Array.from({length:56},()=> {
    const p=V(20+rand()*36, .23,WL.freedom.z+(rand()<.5?-1:1)*(4+rand()*9));
    return {p,s:V(.42,.21+rand()*.39,.52),yaw:rand()*7,color:rand()<.4?0x626448:0x80765a};
  }),surface(0xffffff));
  const headquarters=new THREE.Group(); headquarters.position.set(15,9,WL.freedom.z); road.add(headquarters);
  slab(headquarters,V(0,5.2,0),V(8,10.5,15),surface(0x454741));
  const siding=corrugated(16); siding.repeat.set(12,6);
  const facade=surface(0x77776b,{map:siding});
  const wallX=WL.hx+.17-headquarters.position.x;
  const north=lane-1.15+WL.hz,south=WL.hz-lane-1.15;
  slab(headquarters,V(wallX,-.8,-1.15-north*.5),V(.25,16.4,north),facade);
  slab(headquarters,V(wallX,-.8,1.15+south*.5),V(.25,16.4,south),facade);
  slab(headquarters,V(wallX,.76,0),V(.25,13.5,2.3),facade);
  const wreckage=stones(road,stone,Array.from({length:24},(_,i)=>({
    p:V(18.8+rand()*4,.35+rand()*1.8,lane+(i%2?-1:1)*(2.2+rand()*12)),
    s:V(.55+rand()*1.3,.55+rand(),.38+rand()*.92),yaw:rand()*5,color:i%2?0x3e3b34:0x62543f,
  })),surface(0xffffff));
  const logo=placard(headquarters,V(4.55,6.9,0),7.5,['KEATLAND','HEADQUARTERS'],{fg:'#fff1c7',bg:'#3e4540'});
  logo.rotation.y=Math.PI/2;
  const fragments=Array.from({length:quality.mobile?16:30},(_,i)=> {
    const m=new THREE.Mesh(i%3?stone:box,surface(i%3?0x3d3430:0xc85629));road.add(m);
    return {m,vel:V(2+rand()*8,3+rand()*16,(rand()-.5)*14),size:.25+rand()*.83};
  });
  const cloud=new THREE.Group(); cloud.position.copy(headquarters.position); road.add(cloud);
  for(let i=0;i<12;i++) {
    const m=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),surface(i<4?0x7b5142:0x393836,{flatShading:true}));
        if(i<6) {
      m.position.set(rand()*2,i*.9,(rand()-.5)*2.5); m.scale.set(1.5,1.5,1.65);
    } else {
      const angle=i*Math.PI/3;
      m.position.set(Math.cos(angle)*2.5,5.8+rand(),Math.sin(angle)*3.4);
      m.scale.set(2.6,1.65,2.5);
    }
    cloud.add(m);
  }
  const flash=new THREE.PointLight(0xff9b50,0,50,1.25);flash.position.copy(headquarters.position);road.add(flash);
  const end=placard(road,V(47,4,WL.freedom.z),9,['KEATLAND™','WE FUNKT TONNE SHIT UP.','It’s doing jobs.'],
    {bg:'#191817',fg:'#e5d7b5',sizes:[.7,1,.72]});
  end.rotation.y=-Math.PI/2;
  quarry.visible=road.visible=false;
  return {quarry,road,banks,stairs,sign,fissure,rubble,chunks,scrap,trash,cords,bubble,detector,booth,trade,desk,ladder,handbook,highway,trucks,headquarters,wreckage,fragments,cloud,flash,end};
}
