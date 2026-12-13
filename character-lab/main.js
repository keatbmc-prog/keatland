import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createHumanoid, poseHumanoid, studies, walkPath } from '../src/characters/rig.js';

const byId = id => document.getElementById(id);
const viewport = byId('viewport');
let renderer;
try {
  renderer = new T.WebGLRenderer({ antialias:false, powerPreference:'low-power' });
} catch {
  byId('error').hidden = false;
}
if(renderer) start();

function start() {
  const canvas=renderer.domElement;
  canvas.setAttribute('aria-label','Interactive 3D character stage');
  canvas.tabIndex=0;
  viewport.prepend(canvas);
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.setClearColor(0x746851);
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.17;

  const scene=new T.Scene();
  scene.fog=new T.FogExp2(0x746851,.059);
  const camera=new T.PerspectiveCamera(35,1,.06,45);
  scene.add(new T.HemisphereLight(0xffedce,0x8c7b71,1.36));
  const key=new T.DirectionalLight(0xffd5a5,2.15);
  key.position.set(-3,7,5);
  scene.add(key);
  const fill=new T.DirectionalLight(0xd3e4dd,1.08);
  fill.position.set(2,4,-5);
  scene.add(fill);

  const floor=new T.Mesh(new T.PlaneGeometry(100,100),new T.MeshLambertMaterial({color:0x74634c}));
  floor.rotation.x=-Math.PI/2;
  scene.add(floor);
  const grid=new T.GridHelper(40,40,0x766752,0x766752);
  grid.position.y=.003;
  grid.material.transparent=true;
  grid.material.opacity=.36;
  scene.add(grid);
  const lineMaterial=new T.LineBasicMaterial({color:0xbca47a,transparent:true,opacity:.65});
  const line=(points,y=.008)=>new T.Line(new T.BufferGeometry().setFromPoints(points.map(([x,z])=>new T.Vector3(x,y,z))),lineMaterial);
  scene.add(line([[-4.65,-1.54],[4.65,-1.54]]),line([[-4.65,1.54],[4.65,1.54]]));

  const shadowCanvas=document.createElement('canvas');
  shadowCanvas.width=shadowCanvas.height=64;
  const ctx=shadowCanvas.getContext('2d');
  const grad=ctx.createRadialGradient(32,32,3,32,32,32);
  grad.addColorStop(0,'rgba(28,21,16,0.57)');
  grad.addColorStop(.52,'rgba(28,21,16,0.29)');
  grad.addColorStop(1,'rgba(28,21,16,0)');
  ctx.fillStyle=grad;
  ctx.fillRect(0,0,64,64);
  const shadow=new T.CanvasTexture(shadowCanvas);
  shadow.colorSpace=T.SRGBColorSpace;
  const shadowMaterial=new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false});
  const shadowGeometry=new T.PlaneGeometry(1.55,1.6);
  const slots=studies.map((study,i)=>{
    const rig=createHumanoid(study);
    const x=(i-(studies.length-1)/2)*1.87;
    rig.root.position.x=x;
    const blob=new T.Mesh(shadowGeometry,shadowMaterial);
    blob.rotation.x=-Math.PI/2;
    blob.position.set(x+.23,.011,-.19);
    scene.add(rig.root,blob);
    for(const side of [-1,1]){
      scene.add(line([[x+side*.79,-1.12],[x+side*.79,1.12]]));
      scene.add(line([[x+side*.79,1.12],[x+side*.61,1.12]]));
    }
    const marker=document.createElement('button');
    marker.textContent=study.name;
    marker.className='marker';
    marker.addEventListener('click',()=>focus(i));
    byId('markers').append(marker);
    return {rig,x,blob,marker};
  });

  const orbit=new OrbitControls(camera,canvas);
  orbit.enableDamping=true;
  orbit.enablePan=false;
  orbit.minDistance=2.1;
  orbit.maxDistance=23;
  orbit.maxPolarAngle=Math.PI*.495;
  let selection=-1, action='walk', walking=false, paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let time=0, previous=performance.now(), yaw=0, pitch=-.05;
  let cameraGoal=null, targetGoal=null;
  const keys=new Set(), cast=byId('cast');
  const buttons=['Lineup',...studies.map(s=>s.name)].map((name,i)=>{
    const button=document.createElement('button');
    if(i){
      const chip=document.createElement('i');
      chip.style.setProperty('--cast',studies[i-1].color);
      chip.setAttribute('aria-hidden','true');
      button.append(chip);
    }
    button.append(name);
    button.addEventListener('click',()=>focus(i-1));
    cast.append(button);
    return button;
  });
  function frameLineup(){
    const horizontal=2*Math.atan(Math.tan(T.MathUtils.degToRad(camera.fov/2))*camera.aspect);
    return Math.max(6.3,Math.min(22,4.78/Math.tan(horizontal/2)));
  }
  function reset(smooth=false){
    const x=selection<0?0:slots[selection].x;
    const z=selection<0?frameLineup():(camera.aspect<1?5.1:4.55);
    const eye=new T.Vector3(x+(selection<0?.38:.65),selection<0?2.12:1.82,z);
    const aim=new T.Vector3(x,1.26,0);
    yaw=0;
    pitch=-.05;
    if(walking){
      camera.position.set(x,1.6,selection<0?4.1:2.5);
      return;
    }
    if(smooth){
      cameraGoal=eye;
      targetGoal=aim;
    }else{
      cameraGoal=null;
      targetGoal=null;
      camera.position.copy(eye);
      orbit.target.copy(aim);
      orbit.update();
    }
  }
  function focus(index){
    selection=index;
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===index+1));
    slots.forEach(({marker},i)=>marker.setAttribute('aria-pressed',i===index));
    byId('note').textContent=index<0?'Choose a character for a closer look.':studies[index].note;
    reset(true);
  }
  function setWalking(value){
    walking=value;
    orbit.enabled=!value;
    keys.clear();
    cameraGoal=null;
    targetGoal=null;
    byId('orbit').setAttribute('aria-pressed',!value);
    byId('roam').setAttribute('aria-pressed',value);
    byId('pad').hidden=!value;
    byId('hint').innerHTML=value?'WASD / arrows to move <span>·</span> Drag to look':'Drag to orbit <span>·</span> Scroll or pinch to zoom';
    reset();
  }
  byId('orbit').onclick=()=>setWalking(false);
  byId('roam').onclick=()=>setWalking(true);
  byId('reset').onclick=()=>{
    cameraGoal=null;
    targetGoal=null;
    reset();
  };
  const pause=byId('pause');
  function updatePause(){
    pause.textContent=paused?'▶︎':'❚❚';
    const label=paused?'Play animation':'Pause animation';
    pause.title=label;
    pause.setAttribute('aria-label',label);
  }
  pause.onclick=()=>{paused=!paused;updatePause();};
  updatePause();
  byId('actions').addEventListener('click',event=>{
    const button=event.target.closest('[data-action]');
    if(!button || button.dataset.action===action)return;
    action=button.dataset.action;
    time=0;
    byId('actions').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b===button));
  });

  const keyMap={ArrowUp:'KeyW',ArrowLeft:'KeyA',ArrowDown:'KeyS',ArrowRight:'KeyD'};
  const movement=['KeyW','KeyA','KeyS','KeyD'];
  window.addEventListener('keydown',e=>{
    const code=keyMap[e.code]??e.code;
    if(walking&&movement.includes(code)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();keys.add(code);}
  });
  window.addEventListener('keyup',e=>keys.delete(keyMap[e.code]??e.code));
  window.addEventListener('blur',()=>keys.clear());
  byId('pad').querySelectorAll('button').forEach(button=>{
    const key=button.dataset.key;
    button.addEventListener('pointerdown',e=>{button.setPointerCapture(e.pointerId);keys.add(key);});
    for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,()=>keys.delete(key));
  });
  let dragging=null;
  let previousX=0,previousY=0;
  canvas.addEventListener('pointerdown',e=>{
    cameraGoal=null;
    targetGoal=null;
    if(!walking||dragging!==null)return;
    dragging=e.pointerId;
    previousX=e.clientX;
    previousY=e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(!walking||e.pointerId!==dragging)return;
    yaw-=(e.clientX-previousX)*.006;
    pitch=T.MathUtils.clamp(pitch-(e.clientY-previousY)*.006,-1.25,1.25);
    previousX=e.clientX;
    previousY=e.clientY;
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(event,e=>{
    if(e.pointerId===dragging)dragging=null;
  });

  new ResizeObserver(()=>{
    const w=viewport.clientWidth,h=viewport.clientHeight;
    if(!w||!h)return;
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.35,Math.sqrt(1150000/(w*h))));
    renderer.setSize(w,h,false);
    if(!walking)reset();
  }).observe(viewport);
  focus(-1);
  reset();
  const projected=new T.Vector3();
  const direction=new T.Vector3();
  function loop(now){
    requestAnimationFrame(loop);
    const dt=Math.min(.05,(now-previous)/1000);
    previous=now;
    if(walking){
      const f=Number(keys.has('KeyW'))-Number(keys.has('KeyS'));
      const r=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
      direction.set(r,0,-f).normalize().applyAxisAngle(T.Object3D.DEFAULT_UP,yaw);
      camera.position.addScaledVector(direction,dt*2.7);
      camera.position.x=T.MathUtils.clamp(camera.position.x,-8,8);
      camera.position.z=T.MathUtils.clamp(camera.position.z,-8,8);
      camera.rotation.set(pitch,yaw,0,'YXZ');
    }else{
      if(cameraGoal){
        const factor=1-Math.exp(-dt*9);
        camera.position.lerp(cameraGoal,factor);
        orbit.target.lerp(targetGoal,factor);
        if(camera.position.distanceToSquared(cameraGoal)<.0001){cameraGoal=null;targetGoal=null;}
      }
      orbit.update();
    }
    if(!paused)time+=dt;
    const stepped=Math.floor(time*20)/20;
    camera.updateMatrixWorld();
    for(let i=0;i<slots.length;i++){
      const {rig,marker,x,blob}=slots[i];
      const t=action==='walk'?time+i*.17:stepped+i*.1;
      const path=action==='walk'?walkPath(rig.study,t):null;
      poseHumanoid(rig,action,t,path?.pace);
      rig.root.position.z=path?.z??0;
      rig.root.rotation.y=path?.yaw??0;
      blob.position.z=rig.root.position.z-.19;
      projected.set(x,.035,rig.root.position.z+.48).project(camera);
      marker.hidden=walking||projected.z>1||Math.abs(projected.x)>.91||Math.abs(projected.y)>.88;
      if(!marker.hidden){
        marker.style.left=((projected.x+1)*50)+'%';
        marker.style.top=((1-projected.y)*50)+'%';
      }
    }
    renderer.render(scene,camera);
  }
  requestAnimationFrame(loop);
}
