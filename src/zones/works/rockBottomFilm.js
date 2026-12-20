import * as THREE from 'three';
import { mulberry32 } from '../../core/noise.js';

const labels={
  title:'ROCK BOTTOM IS A QUARRY', mess:'FROM SLOP TO THE TOP',
  depth:'FIG. 1 / ROCK BOTTOM', deeper:'FIG. 2 / DOWN IS A DIRECTION',
  spiral:'FIG. 3 / THROUGH THE BOTTOM', stairs:'FIG. 4 / USE THE MATERIAL',
  end:'PLEASE EXCAVATE RESPONSIBLY',
};

export function buildRockBottomFilm(parent,mobile) {
  const group=new THREE.Group(); group.name='works:rock-bottom-film'; parent.add(group);
  group.userData.collisionManaged=true;
  const screenAt=new THREE.Vector3(-5.4,4.3,-10), lens=new THREE.Vector3(-5.4,2.8,.3);
  const canvas=document.createElement('canvas');
  canvas.width=mobile?512:768; canvas.height=canvas.width*9/16;
  const ink=canvas.getContext('2d');
  const tex=new THREE.CanvasTexture(canvas); tex.colorSpace=THREE.SRGBColorSpace;
  tex.generateMipmaps=false; tex.minFilter=THREE.LinearFilter;
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(10,5.625),new THREE.MeshBasicMaterial({map:tex,toneMapped:false,fog:false}));
  screen.position.copy(screenAt); group.add(screen);
  const housing=new THREE.Mesh(new THREE.BoxGeometry(.65,.42,.52),new THREE.MeshStandardMaterial({color:0x272522}));
  housing.position.copy(lens).z+=.38; group.add(housing);
  const points=[], end=screenAt;
  const bounds=[[-5,-2.812],[5,-2.812],[5,2.812],[-5,2.812]];
  for(let i=0;i<4;i++) {
    const [x,y]=bounds[i], [u,v]=bounds[(i+1)%4];
    points.push(lens.x,lens.y,lens.z,end.x+x,end.y+y,end.z,end.x+u,end.y+v,end.z);
  }
  const beamGeo=new THREE.BufferGeometry();
  beamGeo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  const beam=new THREE.Mesh(beamGeo,new THREE.MeshBasicMaterial({
    color:0xeee8d5,transparent:true,opacity:.055,side:THREE.DoubleSide,depthWrite:false,
  }));
  group.add(beam); group.visible=false;
  let last=-1;
  function draw(t,panel,caption) {
    const frame=Math.floor(t*12);
    if (frame===last && panel===draw.panel && caption===draw.caption) return;
    last=frame; draw.panel=panel; draw.caption=caption;
    const w=canvas.width,h=canvas.height,random=mulberry32(frame+12);
    ink.fillStyle='#171717'; ink.fillRect(0,0,w,h);
    ink.save(); ink.scale(w/640,h/360); ink.translate((random()-.5)*3,(random()-.5)*3);
    ink.fillStyle='#dfdfd9'; ink.fillRect(16,12,608,336);
    ink.strokeStyle='#2a2a29'; ink.lineWidth=1.5; ink.strokeRect(24,20,592,320);
    ink.fillStyle='#282828'; ink.textAlign='center';
    ink.font='bold 14px Georgia'; ink.fillText('KEATLAND EXCAVATION & PERSONAL DEVELOPMENT',320,47);
    ink.font='bold 27px Georgia'; ink.fillText(labels[panel]??labels.title,320,85);
    ink.strokeStyle='#252525'; ink.lineWidth=3;
    if (panel==='spiral') {
      ink.beginPath();
      for(let i=0;i<170;i++) {
        const a=i*.1+t*.9,r=i*.47;
        ink.lineTo(320+Math.cos(a)*r,185+Math.sin(a)*r);
      }
      ink.stroke();
    } else if(panel==='title'||panel==='end') {
      ink.font='bold 72px Georgia'; ink.fillText(panel==='title'?'06':'END',320,216);
      ink.font='italic 19px Georgia'; ink.fillText('A WORKS INSTRUCTIONAL PICTURE',320,250);
    } else {
      const depth=panel==='depth'?34:73;
      ink.beginPath(); ink.moveTo(88,132); ink.lineTo(210,132); ink.lineTo(254,132+depth);
      ink.lineTo(405,132+depth); ink.lineTo(456,132); ink.lineTo(553,132); ink.stroke();
      ink.fillStyle='#878783'; ink.fillRect(106,142,81,7); ink.fillRect(469,142,63,7);
      if(panel==='stairs') {
        ink.fillStyle='#333';
        for(let i=0;i<6;i++) if(i<1+Math.floor(t*2)%7) ink.fillRect(350+i*13,196-i*11,18,9+i*11);
      }
      const x=284+(panel==='stairs'?Math.floor(t*2)%7*12:0);
      const y=130+depth-(panel==='stairs'?Math.floor(t*2)%7*8:0), a=Math.sin(t*6)*12;
      ink.fillStyle='#252525'; ink.beginPath(); ink.arc(x,y-49,7,0,Math.PI*2); ink.fill();
      ink.beginPath(); ink.moveTo(x,y-42); ink.lineTo(x,y-17); ink.lineTo(x-9,y);
      ink.moveTo(x,y-17); ink.lineTo(x+9,y); ink.moveTo(x,y-35); ink.lineTo(x+21,y-35+a);
      ink.lineTo(x+35,y-7+a); ink.stroke();
      ink.fillRect(x+33,y-9+a,11,5);
    }
    const words=caption?.split(/\s+/)??[];
    const rows=[];
    let row='';
    for (const word of words) {
      if (row.length+word.length>63) { rows.push(row); row=word; } else row+=(row?' ':'')+word;
    }
    if(row) rows.push(row);
    ink.font='bold 15px Georgia'; ink.fillStyle='#1a1a1a';
    rows.slice(0,4).forEach((line,i)=>ink.fillText(line,320,265+i*17));
    ink.restore();
    ink.globalAlpha=.05+random()*.09;
    for(let i=0;i<230;i++) {
      ink.fillStyle=random()<.5?'black':'white'; ink.fillRect(random()*w,random()*h,1+random()*2,1+random()*2);
    }
    ink.globalAlpha=.13;
    if (frame%7<3) ink.fillRect(random()*w,0,1.5,h);
    ink.globalAlpha=.035+random()*.08; ink.fillStyle=frame%13===0?'white':'black'; ink.fillRect(0,0,w,h);
    ink.globalAlpha=1; beam.material.opacity=.045+random()*.018; tex.needsUpdate=true;
  }
  return {group,lens,screen,beam,draw};
}
