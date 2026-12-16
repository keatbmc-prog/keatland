import * as T from 'three';

export const studies = [
  { name:'Keat', color:'#d99060', note:'Rolled cuffs and a long, easy stride.', width:1.06, hip:1.29, knee:.69, chest:.71, arm:.40, fore:.38, head:[.175,.255,.155], skin:0xc48256, shirt:0x37343b, pants:0x666348, boot:0x49362d, hair:0x503227, tempo:1.03 },
  { name:'Moss', color:'#8dc7c0', note:'A narrow silhouette, exposed actuators and a precise, measured reach.', width:.85, hip:1.43, knee:.78, chest:.74, arm:.43, fore:.42, head:[.155,.23,.151], skin:0xc99a72, shirt:0xc3ad86, pants:0x53483b, boot:0x39312b, hair:0x292525, tempo:.92 },
  { name:'Dale', color:'#cbaf6d', note:'A clean olive shirt and an easy shoulder sway.', width:1.13, hip:1.18, knee:.62, chest:.66, arm:.38, fore:.37, head:[.176,.212,.157], skin:0xbc845d, shirt:0x66684b, pants:0x594336, boot:0x55402c, hair:0x513728, tempo:1.13 },
];
studies.push({
  ...studies[0], name:'HR Keat', motion:'Keat', color:'#e3acc2',
  note:'A floral blouse and a cotton mop head tied up like a wig.',
  shirt:0x803e64, pants:0x514259, boot:0x52414c,
});

studies.push({
  ...studies[0], name:'Factory Keat', motion:'Keat', outfit:'factory', color:'#b68bd7',
  note:'A small plum top hat, a purple jacket, and a brass-tipped cane.',
  shirt:0x72448a, pants:0x42343e, boot:0x3c2937,
});

export const photonliteStudy = {
  ...studies[0], name:'Photonlite', displayName:'Photon Light', motion:'Keat', outfit:'photonlite',
  width:1.13, head:[.154,.232,.149], skin:0xb87950, hair:0x27201c,
  shirt:0x292a29, pants:0x2a2c34, boot:0x35312c,
};

export const workerStudy = {
  ...studies[0], name:'Factory Worker', motion:'Keat', outfit:'worker',
  width:1.12, head:[.157,.218,.143], skin:0xc98a60, hair:0x3b2921,
  shirt:0x1f8294, pants:0x3a3459, boot:0x272233,
};

const material = new T.MeshLambertMaterial({ vertexColors:true });
const ankle = .16;
const clamp = T.MathUtils.clamp;

export function createHumanoid(s, { sceneProps = false } = {}) {
  const {hip,knee,chest,arm,fore,width:w,skin,shirt,pants,boot,hair} = s;
  const moss = s.name === 'Moss', dale = s.name === 'Dale', keat = !moss && !dale;
  const hr = s.name === 'HR Keat', factory = s.outfit === 'factory';
  const photon = s.outfit === 'photonlite', worker = s.outfit === 'worker', player = s.outfit === 'player';
  const root = new T.Group();
  const bones = [], positions = [], colors = [], indices = [], weights = [];
  const shoulder = (moss ? .277 : .248)*w, leg = .135*w, neckY = hip+chest;
  const headY = neckY+.11;
  const bone = (name,parent,x,y,z=0) => {
    const b = new T.Bone();
    b.name=name;
    b.position.set(x,y,z);
    b.userData.index=bones.length;
    bones.push(b);
    parent.add(b);
    return b;
  };
  const pelvis = bone('hips',root,0,hip,0);
  const spine = bone('spine',pelvis,0,.19,0);
  const head = bone('head',spine,0,headY-hip-.19,0);
  const limbs = [-1,1].map(side => {
    const tag = side<0?'L':'R';
    const collar = bone('clavicle'+tag,spine,side*.09,neckY-hip-.28);
    const upper = bone('upperArm'+tag,collar,side*(shoulder-.09),0);
    const elbow = bone('forearm'+tag,upper,0,-arm);
    const hand = bone('hand'+tag,elbow,0,-fore);
    const thigh = bone('thigh'+tag,pelvis,side*leg,0);
    const shin = bone('shin'+tag,thigh,0,knee-hip);
    const foot = bone('foot'+tag,shin,0,ankle-knee);
    return {side,collar,upper,elbow,hand,thigh,shin,foot};
  });
  const v = (x,y,z,b,other=b,mix=0) => ({xyz:[x,y,z], b:b.userData.index, other:other.userData.index,mix});
  const tint = (hex,k) => new T.Color(hex).multiplyScalar(k);
  function tri(a,b,c,color) {
    for (const p of [a,b,c]) {
      positions.push(...p.xyz);
      colors.push(color.r,color.g,color.b);
      indices.push(p.b,p.other,0,0);
      weights.push(1-p.mix,p.mix,0,0);
    }
  }
  // Cross sections share their vertices and weights across garment seams and joints.
  function loft(rows,n=8) {
    const loops = rows.map(([y,rx,rz,x,z,b,color,other=b,mix=0,skew=0]) =>
      Array.from({length:n},(_,i)=>{
        const a=(i+.5)*Math.PI*2/n;
        return v(x+Math.sin(a)*rx,y+Math.sin(a)*skew,z+Math.cos(a)*rz,b,other,mix);
      }));
    for(let j=0;j<loops.length-1;j++) {
      for(let i=0;i<n;i++) {
        const k=(i+1)%n;
        const a=loops[j][i], b=loops[j][k], c=loops[j+1][k], d=loops[j+1][i];
        const shade = [1,.89,1.04,.84,.96,.92,1.08,.94][i%8];
        tri(a,b,d,tint(rows[j][6],shade));
        tri(b,c,d,tint(rows[j][6],shade*(i%3===0?.91:1.02)));
      }
    }
    for(const end of [0,loops.length-1]) {
      const ring=loops[end], color=tint(rows[end][6],.9);
      for(let i=1;i<n-1;i++) {
        if(end===0) tri(ring[0],ring[i+1],ring[i],color);
        else tri(ring[0],ring[i],ring[i+1],color);
      }
    }
  }
  function patch(b,color,points) {
    const face=points.map(p=>v(...p,b));
    for(let i=1;i<face.length-1;i++) {
      tri(face[0],face[i],face[i+1],tint(color,1));
      tri(face[0],face[i+1],face[i],tint(color,1));
    }
  }
  function ribbon(b,color,x,y,z,dx,dy,dz,gauge) {
    patch(b,color,[[x-gauge,y,z],[x+gauge,y,z],[x+dx+gauge,y+dy,z+dz],[x+dx-gauge,y+dy,z+dz]]);
  }

  loft([
    [hip-.135,.23*w,.138,0,-.015,pelvis,pants],
    [hip+.052,.256*w,.167,0,0,pelvis,0x352c27],
    [hip+.092,.239*w,.167,0,0,pelvis,shirt],
    [hip+.18,.226*w,.151,0,0,pelvis,shirt,spine,.55,dale?.028:0],
    [neckY-.22,.278*w,.176,0,-.015,spine,shirt],
    [neckY-.085,(moss?.324:.284)*w,.163,0,-.024,spine,shirt],
    [neckY+.018,.119,.109,0,-.009,spine,shirt],
  ]);
  if (hr) {
    const shell = positions.slice();
    const ray = new T.Ray();
    const hit = new T.Vector3();
    function print(color, side, points) {
      const surface = points.map(([x,y]) => {
        ray.origin.set(x,y,side);
        ray.direction.set(0,0,-side);
        for (let i=0;i<shell.length;i+=9) {
          const a = new T.Vector3().fromArray(shell,i);
          const b = new T.Vector3().fromArray(shell,i+3);
          const c = new T.Vector3().fromArray(shell,i+6);
          if (ray.intersectTriangle(a,b,c,true,hit)) return [x,y,hit.z+side*.003];
        }
        return null;
      });
      if (surface.every(Boolean)) patch(spine,color,surface);
    }
    print(skin,1,[[-.093,neckY-.012],[.093,neckY-.012],[.073,neckY-.073],[.025,neckY-.112],[-.035,neckY-.11],[-.077,neckY-.067]]);
    for (const side of [-1,1]) {
      for (const [i,[x,y]] of [[-.11,.225],[.07,.225],[-.035,.324],[.128,.35],[-.141,.412],[.023,.437],[-.072,.525],[.125,.505]].entries()) {
        for (let petal=0;petal<5;petal++) {
          const a = (petal+.24*i)*Math.PI*2/5;
          const point = (r,angle) => [x+Math.cos(angle)*r,hip+y+Math.sin(angle)*r];
          print(i%2?0xe0ae97:0xe6adbf,side,[point(.008,a-.73),point(.030,a-.38),point(.034,a+.15),point(.023,a+.72)]);
        }
        print(0xe3b95f,side,[[x-.01,hip+y],[x,hip+y-.01],[x+.01,hip+y],[x,hip+y+.01]]);
        print(0x9aab79,side,[[x+.021,hip+y-.019],[x+.049,hip+y-.014],[x+.052,hip+y-.031],[x+.032,hip+y-.039]]);
      }
    }
  } else if (photon) {
    loft([[neckY-.085,.146,.128,0,-.005,spine,0x181918],
      [neckY+.072,.127,.114,0,-.025,spine,0x353633]],8);
    patch(spine,0x17191a,[[-.105,neckY+.02,.13],[.105,neckY+.02,.13],[0,neckY-.235,.172]]);
    for (const side of [-1,1]) {
      patch(spine,0x454540,[[side*.122,neckY+.052,.106],[side*.142,neckY-.005,.127],
        [side*.024,neckY-.23,.156],[side*.006,neckY-.24,.168]]);
      ribbon(spine,0x161819,side*.165,hip+.215,.152,side*-.044,.143,.009,.015);
    }
    ribbon(spine,0x605c55,0,hip+.168,.151,0,chest-.40,.021,.008);
    ribbon(spine,0x77736a,0,neckY-.278,.175,0,.042,0,.015);
  } else {
    const placket = player ? 0x254b48 : factory?0xb383b9:keat?0x23252b:dale?0x484936:0xa28b6c;
    ribbon(spine,placket,0,hip+.16,.149,dale?.038:0,chest-.18,-.027,.012);
    for(const side of [-1,1]) {
      patch(spine,placket,[[side*.027,neckY-.19,.175],[side*.126,neckY-.103,.151],[side*.096,neckY+.015,.094],[side*.048,neckY-.047,.144]]);
      if (!moss || side===1) {
        const x=side*.128*w;
        patch(spine,placket,[[x-.062,neckY-.28,.158],[x+.046,neckY-.28,.157],[x+.053,neckY-.39,.155],[x-.034,neckY-.41,.159]]);
        ribbon(spine,shirt,x-.059,neckY-.287,.162,.105,-.011,-.001,.009);
      }
    }
    for(let i=0;i<4;i++) {
      const x=dale?.011+i*.006:0, y=hip+.2+i*.095;
      patch(spine,factory?0xddb767:0xa8835a,[[x-.009,y,.163],[x,y-.009,.165],[x+.009,y,.165],[x,y+.009,.165]]);
    }
  }
  if(dale) {
    patch(pelvis,0x9c8d72,[[-.19,hip+.03,.157],[-.11,hip+.015,.169],[-.105,hip-.108,.155],[-.182,hip-.102,.155]]);
    ribbon(pelvis,0x49433a,-.155,hip-.061,.17,0,.045,0,.022);
  }
  if(moss) ribbon(pelvis,0xb2a081,0,hip+.046,.164,.001,.039,0,.044);

  if (player) {
    patch(spine,0xcba765,[[-.182,neckY-.23,.170],[-.079,neckY-.23,.177],
      [-.081,neckY-.27,.177],[-.179,neckY-.27,.170]]);
    ribbon(spine,0x9d7351,0,hip+.21,.165,0,.035,0,.012);
  }

  const headStart = positions.length / 3;
  const [hw,hh,hd]=s.head;
  loft([[neckY-.04,.105,.089,0,0,spine,moss?0x454845:skin],[headY+.04,.082,.085,0,0,head,moss?0x7e8277:skin]],6);
  loft([
    [headY+.025,hw*.47,hd*.61,dale?.016:0,.03,head,skin],
    [headY+hh*.33,hw*.82,hd*.88,0,.016,head,skin],
    [headY+hh*.64,hw,hd,0,0,head,skin],
    [headY+hh*1.13,hw*.89,hd*.96,0,-.014,head,skin],
    [headY+hh*1.52,hw*.53,hd*.66,keat?-.022:.004,-.03,head,skin],
  ]);
  for(const side of [-1,1]) {
    loft([[headY+hh*.45,.026,.036,side*hw*.88,0,head,skin],[headY+hh*.83,.044,.038,side*hw*.88,-.014,head,skin],[headY+hh*.96,.023,.024,side*hw*.87,-.01,head,skin]],5);
    const x=side*hw*.40, y=headY+hh*.83+(side===1&&keat?.013:0);
    patch(head,0x382a27,[[x-.048,y+.015,.14],[x+.049,y+.004,.14],[x+.049,y-.017,.146],[x-.045,y-.011,.147]]);
    patch(head,moss?0xa6d6c5:0xe1bd93,[[x-.034,y-.003,.148],[x+.033,y-.005,.149],[x+.027,y-.017,.15],[x-.029,y-.017,.15]]);
    ribbon(head,0x242220,x+.006,y-.016,.153,0,.015,0,.013);
    patch(head,hair,[[x-.05,y+.029,.143],[x+.044,y+.043+side*(dale?.023:.007),.14],[x+.048,y+.022,.144],[x-.044,y+.016,.145]]);
    if(keat && !photon && !player) loft([[headY+.092,.016,.015,side*hw,.017,head,0x9d7450],[headY+.14,.02,.017,side*hw,.017,head,0xb89160]],5);
  }
  const noseY=headY+hh*.67;
  const nose=[[-.026,noseY-.026,.142],[.033,noseY-.031,.142],[.009,noseY+.054,.142],[.016,noseY-.018,.205]];
  patch(head,skin,[nose[0],nose[2],nose[3]]);
  patch(head,tint(skin,.72).getHex(),[nose[2],nose[1],nose[3]]);
  patch(head,tint(skin,.60).getHex(),[nose[1],nose[0],nose[3]]);
  const mouthStart = positions.length;
  const mouthY = headY+hh*.36;
  ribbon(head,worker?0x472720:0x643d32,-.043,mouthY,worker?.153:.146,.09,dale?.021:.004,.001,.009);
  const mouthEnd = positions.length;
  if (worker) {
    const brim = headY+hh*1.34;
    loft([
      [brim,.169,.146,0,.027,head,0xc89822],
      [brim+.021,.171,.146,0,.027,head,0xf2c12a],
      [brim+.034,.146,.132,0,-.006,head,0xd9a622],
      [brim+.103,.115,.103,0,-.008,head,0xf2c12a],
      [brim+.135,.064,.068,0,-.010,head,0xf8d34c],
    ]);
    patch(head,0x7f573e,[[-.078,headY+.087,.13],[-.024,headY+.036,.126],
      [.048,headY+.038,.123],[.085,headY+.082,.13],[.063,headY+.014,.091],[-.050,headY+.014,.091]]);
  }
  if (hr) {
    const cord = [0xd6c4a2,0xe7d8b2,0xbcaa8b,0xdacdaf];
    const crown = headY + hh*1.51;
    for (let i=0;i<19;i++) {
      const a = .60+i*(Math.PI*2-1.20)/18;
      const x = Math.sin(a), z = Math.cos(a);
      const tip = headY + (z>.40 ? -.13 : -.31) + (i%4)*.025;
      loft([
        [tip,.011,.016,x*.215,z*.184-.025,head,cord[i%4]],
        [tip+.095,.023,.020,x*.207,z*.188-.023,head,cord[(i+1)%4]],
        [crown-.080,.026,.024,x*.174,z*.161-.017,head,cord[i%4]],
        [crown+.055,.024,.022,x*.082,z*.074-.023,head,cord[i%4]],
      ],5);
    }
    loft([
      [crown-.064,.108,.087,0,-.018,head,0xd0bf9b],
      [crown+.048,.086,.070,0,-.023,head,0xa24a49],
      [crown+.079,.068,.056,0,-.027,head,0xdfcfab],
      [crown+.126,.045,.039,-.014,-.029,head,0xe7d8b2],
    ],8);
  }
  if (factory && !sceneProps) {
    const brim = headY + hh*1.42;
    loft([
      [brim,.184,.133,-.029,-.024,head,0x432648],
      [brim+.023,.188,.134,-.031,-.025,head,0x70457c],
      [brim+.037,.106,.091,-.037,-.024,head,0xb58b49],
      [brim+.070,.104,.090,-.042,-.023,head,0x552e61],
      [brim+.171,.092,.082,-.066,-.019,head,0x774680],
    ]);
  }
  if (photon) {
    loft([
      [headY+hh*.97,hw*.97,hd*.92,0,-.032,head,0x352b24],
      [headY+hh*1.25,hw*.99,hd*1.03,-.006,-.018,head,hair],
      [headY+hh*1.56,hw*.76,hd*.84,.013,-.018,head,hair],
    ]);
    for (let i=0;i<7;i++) {
      const x = (i-3)*.037;
      loft([[headY+hh*1.28,.031,.054,x,.053,head,hair],
        [headY+hh*1.56,.029,.045,x+.027,.040,head,0x302722],
        [headY+hh*(1.72+.09*Math.sin(i*.64)),.004,.008,x+.073,-.003,head,0x382e27]],5);
    }
    for (const side of [-1,1]) {
      patch(head,0x614331,[[side*.139,headY+.143,.093],[side*.102,headY+.107,.135],
        [side*.052,headY+.099,.146],[side*.040,headY+.045,.139],[side*.019,headY+.023,.102],
        [side*.082,headY+.044,.112],[side*.128,headY+.086,.108]]);
    }
    patch(head,0x583b2b,[[-.047,headY+.058,.147],[.047,headY+.058,.147],
      [.030,headY+.022,.129],[-.031,headY+.022,.129]]);
    ribbon(head,0x634332,-.066,headY+.098,.151,.132,.003,.001,.009);
  } else if(keat && !worker && !player) {
    patch(head,hair,[[-.11,headY+.106,.141],[-.012,headY+.122,.164],[.105,headY+.101,.142],[.033,headY+.092,.165],[-.007,headY+.105,.166]]);
    loft([[headY-.026,.016,.029,.01,.104,head,hair],[headY+.028,.058,.053,.008,.123,head,hair],[headY+.072,.086,.033,0,.117,head,hair]],6);
  } else if (!worker) {
    loft([
      [headY+hh*.87,hw*.98,hd*.98,-.015,-.045,head,hair,head,0,.055],
      [headY+hh*1.22,hw*1.09,hd*1.08,-.019,-.026,head,hair,head,0,.058],
      [headY+hh*1.60,hw*.72,hd*.78,-.03,-.033,head,hair,head,0,.049],
      [headY+hh*1.70,hw*.24,hd*.52,-.072,-.052,head,hair],
    ],7);
    for(let i=0;i<5;i++){
      const x=(i-2)*hw*.37;
      patch(head,tint(hair,.85+i*.07).getHex(),[[x-.055,headY+hh*1.39,.106],[x+.089,headY+hh*1.28,.127],[x+.034-(dale?.049:0),headY+hh*(.93+(i%2)*.23),.167]]);
    }
    if(dale) {
      patch(head,0x78543b,[[-.126,headY+.104,.12],[-.049,headY+.046,.153],[.064,headY+.046,.15],[.134,headY+.123,.106],[.081,headY+.063,.122],[.01,headY+.018,.098],[-.079,headY+.057,.12]]);
      if (!sceneProps) patch(head,0xcbb995,[[.041,headY+.09,.15],[.056,headY+.114,.15],[.124,headY+.082,.205],[.115,headY+.061,.205]]);
    } else if (moss) {
      ribbon(head,0x7b8b85,hw*.9,headY+.14,.032,.006,.057,.012,.023);
    }
  }

  const headEnd = positions.length / 3;
  const armRanges = [];
  for(const l of limbs) {
    const armStart = positions.length / 3;
    const {side,upper,elbow,hand,thigh,shin,foot}=l;
    const x=side*shoulder, y=neckY-.09, e=y-arm, h=e-fore;
    const handWidth=keat?.068:dale?.064:.049;
    const metal=0x606963;
    loft([
      [h-.147,handWidth*.55,.031,x-side*.009,.016,hand,moss?metal:skin],
      [h-.092,handWidth,.044,x,.01,hand,moss?metal:skin],
      [h-.026,handWidth*.81,.046,x,0,hand,moss?metal:skin],
      [h+.026,photon?.062:.047,photon?.057:.046,x,0,elbow,photon?0x1e201f:moss?0x303938:skin,hand,.50],
      [e-.14,(photon?.083:.065)*w,photon?.078:.061,x,0,elbow,photon?shirt:moss?metal:skin],
      [e-.038,.083*w,.079,x,-.005,elbow,photon?shirt:moss?0x444d48:skin,upper,.20],
      [e+.025,.085*w,.082,x,-.007,upper,shirt,elbow,.48],
      [e+.087,.104*w,.090,x,-.006,upper,shirt],
      [y-.142,(moss?.107:.093)*w,moss?.105:.094,x,-.014,upper,shirt],
      [y-.018,(moss?.132:.109)*w,moss?.125:.105,x-side*.017,-.019,upper,shirt],
      [y+(moss?.06:.042),(moss?.092:.072)*w,moss?.099:.079,x-side*.037,-.018,upper,shirt],
    ]);
    loft([[h-.108,.019,.025,x-side*.059,.025,hand,moss?metal:skin],[h-.050,.031,.030,x-side*.042,.021,hand,moss?metal:skin]],5);
    if(moss) {
      for(const z of [-.04,.041]){
        loft([[h+.048,.016,.017,x+side*.043,z,elbow,0xc0b19c],[e-.05,.021,.017,x+side*.049,z,elbow,0xc0b19c]],5);
      }
      ribbon(elbow,0x85bdb4,x,e-.103,.064,0,-.082,-.015,.016);
      for(let j=-1;j<2;j++) ribbon(hand,0x2d3936,x+j*.026,h-.14,.041,0,.048,.008,.004);
    } else if (dale && side===1) {
      loft([[h+.018,.054,.05,x,0,elbow,0x332722],[h+.072,.056,.053,x,0,elbow,0x443831]],6);
    }

    if (factory && !sceneProps && side<0) {
      const grip = h-.093, shaftX = x+.027;
      loft([
        [grip-.49,.015,.015,shaftX-.028,.056,hand,0xb68748],
        [grip-.452,.014,.014,shaftX-.026,.055,hand,0x493224],
        [grip+.018,.018,.018,shaftX,.061,hand,0xc69b57],
        [grip+.064,.035,.030,shaftX+.008,.065,hand,0xe2bf76],
        [grip+.084,.025,.023,shaftX+.012,.065,hand,0xc49854],
      ],6);
    }

    if (player) {
      loft([[e+.016,.086*w,.083,x,-.006,upper,0x254b48,elbow,.32],
        [e+.075,.102*w,.090,x,-.006,upper,0x487d71]],8);
    }
    armRanges.push([armStart, positions.length / 3]);

    const lx=side*leg, flare=dale?.129:moss?.093:.103;
    loft([
      [ankle-.150,flare,.179,lx+side*.023,.066,foot,0x302722],
      [ankle-.111,flare,.178,lx+side*.023,.067,foot,boot],
      [ankle-.055,flare*.94,.173,lx+side*.022,.061,foot,boot],
      [ankle+.064,flare*.76,.089,lx,0,foot,boot,shin,.31],
      [ankle+.105,flare*.85,.09,lx,0,shin,photon?boot:pants],
      ...(photon?[[ankle+.255,flare*.89,.092,lx,0,shin,boot],[ankle+.29,flare*.96,.10,lx,0,shin,pants]]:[]),
      [knee-.204,flare*.90,.092,lx,0,shin,pants],
      [knee-.072,flare,.105,lx,0,shin,pants,thigh,.18],
      [knee+.04,flare*1.02,.11,lx,0,thigh,pants,shin,.45],
      [hip-.26,.117*w,.127,lx,0,thigh,pants],
      [hip-.07,.138*w,.140,lx,0,thigh,pants,pelvis,.55],
      [hip+.037,.121*w,.127,lx,0,pelvis,pants],
    ]);
    if(!moss && (!photon || side===1)) {
      const px=lx+side*.043;
      patch(thigh,tint(pants,.83).getHex(),[[px-.062,hip-.22,.123],[px+.064,hip-.241,.123],[px+.052,hip-.397,.109],[px-.052,hip-.373,.113]]);
      ribbon(thigh,tint(pants,1.2).getHex(),px-.062,hip-.236,.13,.117,-.019,-.003,.009);
    }
    if (photon) {
      for(let i=0;i<5;i++) {
        const laceY=ankle+.095+i*.028;
        ribbon(shin,0x625951,lx-.041,laceY,.092,.082,.025,0,.004);
        ribbon(shin,0x544b44,lx+.041,laceY,.093,-.082,.025,0,.004);
      }
    } else {
      for(let i=0;i<3;i++) ribbon(foot,0x8d7157,lx-.04,ankle+i*.015-.039,.169-i*.027,.08,.006,0,.004);
    }
  }

  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  geometry.computeVertexNormals();
  if (worker) {
    const delta = new Float32Array(positions.length);
    for (let i=mouthStart+1;i<mouthEnd;i+=3) delta[i] = (positions[i]-mouthY)*1.75;
    const mouth = new T.Float32BufferAttribute(delta,3);
    mouth.name = 'speak';
    geometry.morphAttributes.position = [mouth];
    geometry.morphTargetsRelative = true;
  }
  const mesh=new T.SkinnedMesh(geometry,material);
  mesh.castShadow=true;
  mesh.name=s.name+' low-poly mesh';
  mesh.frustumCulled=false;
  root.remove(pelvis);
  mesh.add(pelvis);
  root.add(mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton(bones));
  root.name=s.name;
  return {root,mesh,bones,pelvis,spine,head,limbs,study:s,headRange:[headStart,headEnd],armRanges};
}

const tau = Math.PI * 2;
const mix = T.MathUtils.lerp;
const ease = (p, start, end) => T.MathUtils.smoothstep(p, start, end);
const vector = (x, y, z) => new T.Vector3(x, y, z);
const forward = vector(0, 0, 1);
const up = vector(0, 1, 0);
const down = vector(0, -1, 0);

const gait = {
  Keat: { step: 1.09, swing: 1.35, stride: [.51,.51], stance: [.64,.64], clearance: [.106,.106], lean: -.083, sway: .021, bounce: .012, twist: .115, arms: .29, turn: .83, travel: 1.16 },
  Moss: { step: 1.25, swing: .78, stride: [.27,.27], stance: [.67,.67], clearance: [.095,.095], lean: .049, sway: .013, bounce: .010, twist: .055, arms: .17, turn: .82, travel: .88 },
  Dale: { step: 1.18, swing: 1.05, stride: [.38,.38], stance: [.64,.64], clearance: [.093,.093], lean: .063, sway: .053, bounce: .013, twist: .165, arms: .26, turn: .84, travel: 1.02 },
};

export function motionDuration(study, action) {
  if (action === 'walk') return gait[study.motion ?? study.name].step;
  if (action === 'reach') return { Keat:3.65, Moss:4.15, Dale:3.9 }[study.motion ?? study.name];
  if (action === 'shrug') return { Keat:3.25, Moss:3.85, Dale:3.6 }[study.motion ?? study.name];
  return { Keat:4.25, Moss:4.05, Dale:3.75 }[study.motion ?? study.name];
}

export function walkPathDuration(study) {
  return tau / gait[study.motion ?? study.name].turn;
}

export function walkPath(study, time) {
  const walk = gait[study.motion ?? study.name];
  const angle = time * walk.turn;
  const heading = Math.cos(angle);
  return {
    z: Math.sin(angle) * walk.travel,
    yaw: Math.PI * (1 - ease(heading, -.34, .34)),
    pace: mix(.44, 1, ease(Math.abs(heading), .05, .8)),
  };
}

// The two joint directions are solved in the upper joint's parent space.
function solveLimb(first, second, end, target, pole, endOrientation) {
  const a = Math.abs(second.position.y), b = Math.abs(end.position.y);
  const distance = clamp(target.length(), Math.abs(a-b)+.001, a+b-.001);
  const axis = target.clone().normalize();
  const plane = pole.clone().addScaledVector(axis, -pole.dot(axis)).normalize();
  const along = (a*a + distance*distance - b*b) / (2*distance);
  const joint = axis.clone().multiplyScalar(along)
    .addScaledVector(plane, Math.sqrt(Math.max(0, a*a - along*along)));
  const lower = axis.multiplyScalar(distance).sub(joint).normalize();
  first.quaternion.setFromUnitVectors(down, joint.normalize());
  const lowerOrientation = new T.Quaternion().setFromUnitVectors(down, lower);
  second.quaternion.copy(first.quaternion).invert().multiply(lowerOrientation);
  end.quaternion.copy(lowerOrientation).invert().multiply(endOrientation(lower));
}

function palmOrientation(direction, palm) {
  const y = direction.clone().negate();
  const x = y.clone().cross(palm).normalize();
  const z = x.clone().cross(y);
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
}

function aimArm(limb, target, elbowPole, palm, fingers) {
  solveLimb(limb.upper, limb.elbow, limb.hand, target, elbowPole,
    direction => palmOrientation(fingers ?? direction, palm));
}

// Blend a stage wrist mark with the underlying character animation.
export function directHand(rig, index, mark, weight) {
  const limb = rig.limbs[index];
  const joints = [limb.upper, limb.elbow, limb.hand];
  const from = joints.map(joint => joint.quaternion.clone());
  const target = limb.collar.worldToLocal(mark.clone()).sub(limb.upper.position);
  aimArm(limb, target, vector(limb.side * .65, -1, .12), vector(0, 1, .35));
  joints.forEach((joint, i) => joint.quaternion.slerp(from[i], 1 - weight));
}

export function plantLeg(limb, pelvis, x, z, turnout, lift = 0) {
  const target = vector(x - pelvis.position.x, ankle + lift - pelvis.position.y, z - pelvis.position.z);
  const kneePole = vector(limb.side * turnout, 0, 1);
  const foot = new T.Quaternion().setFromAxisAngle(up, limb.side * turnout * .58);
  solveLimb(limb.thigh, limb.shin, limb.foot, target, kneePole, () => foot);
}

function walkPose(rig, phase, pace) {
  const { study:s, pelvis, spine, head, limbs } = rig;
  const profile = gait[s.motion ?? s.name];
  const dale = s.name === 'Dale', moss = s.name === 'Moss';
  const cycle = phase * tau;
  const shift = Math.sin(cycle);
  pelvis.position.x = profile.sway * shift;
  pelvis.position.y -= (dale ? .048 : moss ? .035 : .094)
    + profile.bounce * Math.cos(2*cycle);
  pelvis.position.z = (dale ? .018 : moss ? .015 : .021) * pace;
  const shoulderRock = dale ? Math.sin(cycle-.44) : shift;
  spine.rotation.set(profile.lean, profile.twist * shoulderRock, -profile.sway * 1.5 * shoulderRock);
  head.rotation.x = -profile.lean * .53;
  head.rotation.y = -spine.rotation.y * .82 + (dale ? .055 : .018) * Math.sin(cycle + .7);
  head.rotation.z = dale ? -.069 + .042*shoulderRock : head.rotation.z - profile.sway * shift;

  for (const [i,l] of limbs.entries()) {
    const stepPhase = (phase + i*.5) % 1;
    const stance = profile.stance[i];
    const air = clamp((stepPhase - stance) / (1 - stance), 0, 1);
    const stride = profile.stride[i] * pace;
    const footZ = stepPhase < stance
      ? mix(stride*.55, -stride*.45, stepPhase / stance)
      : mix(-stride*.45, stride*.55, ease(air,0,1));
    const lift = profile.clearance[i] * Math.pow(Math.sin(Math.PI * air), profile.swing);
    const pitch = Math.sin(tau * air) * (moss ? .15 : dale ? .17 : .18);
    const footX = l.side * (dale ? .027 : .016);
    const foot = new T.Quaternion().setFromEuler(new T.Euler(pitch,l.side*(dale?.13:.065),0,'YXZ'));
    solveLimb(l.thigh, l.shin, l.foot,
      vector(footX - pelvis.position.x, ankle + lift - pelvis.position.y, footZ - pelvis.position.z),
      vector(l.side * .14, 0, 1), () => foot);

    const swing = Math.cos(tau * stepPhase);
    l.upper.rotation.x = profile.arms * (dale ? Math.cos(tau*stepPhase-.24) : swing);
    l.upper.rotation.z = l.side * (dale ? .145 : moss ? .092 : .13);
    l.elbow.rotation.x = -.16 - Math.max(0,-swing) * (moss ? .11 : .21);
    l.hand.rotation.z = l.side * swing * .061;
  }
}

function stoopPose(rig, phase) {
  const {study:s, pelvis, spine, head, limbs} = rig;
  const dale = s.name === 'Dale';
  const front = dale ? 1 : -1;
  const drop = ease(phase,.10,.44) * (1-ease(phase,.66,.94));
  const heel = ease(phase,.10,.37) * (1-ease(phase,.68,.94));
  const step = ease(phase,.13,.36) * (1-ease(phase,.72,.94));
  const stepLift = .059*Math.sin(Math.PI*step);
  pelvis.position.set(front*.087*drop, s.hip-.041-(dale?.53:.70)*drop, .053*drop);
  spine.rotation.x += (dale?.38:.54)*drop;
  spine.rotation.z = -front*.105*drop;
  spine.rotation.y = front*.13*drop;
  head.rotation.x = -.12*drop;
  head.rotation.y *= 1-.62*drop;

  for (const l of limbs) {
    const length = s.arm+s.fore;
    if (l.side === front) {
      plantLeg(l,pelvis,l.side*.025,mix(.12,dale?.48:.54,step),.12,stepLift);
      aimArm(l,vector(l.side*mix(.075,-.015,drop),mix(-length+.04,-.48,drop),mix(.04,.24,drop)),
        vector(l.side*.21,-1,-.16),forward);
    } else {
      // Rotate around the ball of the rear boot so the toe stays down as the heel lifts.
      const pitch = .91*heel;
      const yaw = l.side*.105;
      const foot = new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,0,'YXZ'));
      const toe = vector(0,-.15,.216);
      const offset = toe.clone().applyQuaternion(foot);
      const target = vector(l.side*.043-pelvis.position.x-offset.x,
        ankle+toe.y-offset.y-pelvis.position.y, mix(-.19,dale?-.43:-.50,heel)+toe.z-offset.z-pelvis.position.z);
      solveLimb(l.thigh,l.shin,l.foot,target,vector(l.side*.13,-.35,1),()=>foot);
      l.upper.rotation.x = -.26*drop;
      l.upper.rotation.z += l.side*.085*drop;
      l.elbow.rotation.x -= .39*drop;
    }
  }
}

function crouchPose(rig, phase) {
  const {study:s, pelvis, spine, head, limbs} = rig;
  if ((s.motion ?? s.name) !== 'Keat') {
    stoopPose(rig,phase);
    return;
  }

  // He starts in a broad stance and keeps both soles flat for the entire squat.
  const drop = ease(phase,.08,.39) * (1 - ease(phase,.64,.92));
  const settle = ease(phase,.35,.44) * (1 - ease(phase,.46,.58));
  pelvis.position.y -= .018 + .81 * drop + .023 * settle;
  pelvis.position.z = -.39 * drop;
  spine.rotation.x += .80 * drop;
  head.rotation.x = -.65 * drop;
  head.rotation.y *= 1 - .84 * drop;
  for (const l of limbs) {
    plantLeg(l,pelvis,l.side*.172,.035,.65);
    const easeIn = ease(drop,.05,.98);
    const upper = vector(l.side*.35,-.19,.91).normalize();
    const lower = vector(-l.side*.88,.32,.21).normalize();
    const braced = upper.clone().multiplyScalar(s.arm).addScaledVector(lower,s.fore);
    const wrist = vector(l.side*.09,-.745,.028).lerp(braced,easeIn);
    const elbowPole = vector(l.side*.45,-.25,-1).lerp(upper,easeIn);
    aimArm(l,wrist,elbowPole,forward);
  }
}

function reachPose(rig, phase) {
  const {study:s, pelvis, spine, head, limbs} = rig;
  const moss = s.name === 'Moss', dale = s.name === 'Dale';
  const delay = moss ? .045 : dale ? -.015 : 0;
  const withdraw = 1 - ease(phase,.76,.95);
  const recoil = ease(phase,.085,.31) * withdraw;
  const advance = ease(phase,.23,.47) * withdraw;
  const finish = ease(phase,.57+delay,.67+delay) * withdraw;
  const flinch = ease(phase,.68+delay,.72+delay) * (1-ease(phase,.73+delay,.82+delay));
  pelvis.position.set(-.037*recoil, s.hip-.023-.074*recoil, -(moss?.155:.197)*recoil);
  spine.rotation.x -= (dale ? .43 : .39)*recoil + .022*flinch;
  spine.rotation.y = -.13*advance;
  spine.rotation.z = .05*recoil;
  head.rotation.x = .30*recoil + .052*flinch;
  head.position.z = -.029*recoil;
  head.rotation.y = .095*advance;
  head.rotation.z -= .035*recoil;

  for (const l of limbs) {
    plantLeg(l,pelvis,0,l.side === 1 ? .105 : -.155,.15);
    if (l.side === 1) {
      const reach = advance * .84 + finish * .16;
      const length = s.arm+s.fore;
      aimArm(l,vector(.07-.093*advance,mix(-length+.04,-.113,reach),
        mix(.02,length-.024,reach)-.028*flinch),
      vector(.27,-1,.14),vector(.4,.06,.92));
    } else {
      l.upper.rotation.x = .20 * recoil;
      l.upper.rotation.z += l.side*.093*recoil;
      l.elbow.rotation.x -= .20*recoil;
    }
  }
}

function shrugPose(rig, phase) {
  const {study:s, pelvis, spine, head, limbs} = rig;
  const moss = s.name === 'Moss', dale = s.name === 'Dale';
  const release = 1 - ease(phase,.66,.93);
  const lift = ease(phase,.16,.39) * release;
  pelvis.position.x = (dale ? -.045 : .019)*lift;
  pelvis.position.y -= .026+.027*lift;
  spine.rotation.z = (dale ? .048 : .029)*lift;
  head.rotation.z += (moss ? .069 : dale ? -.055 : -.072)*lift;
  head.rotation.x = (moss ? .14 : -.055)*lift;
  head.rotation.y *= .44;

  for (const l of limbs) {
    const side = l.side;
    const lag = dale && side === 1 ? .052 : 0;
    const gesture = ease(phase,.17+lag,.43+lag) * (1-ease(phase,.63+lag,.94));
    const length = s.arm+s.fore;
    l.collar.position.y += (moss?(side>0?.043:.009):dale?.056:.046)*lift;
    const raise = moss && side < 0 ? 0 : gesture;
    const x = side*(moss ? .27 : dale ? .36 : length*.835);
    const y = moss ? -.033 : dale ? .012 : -.082;
    const z = moss ? .34 : dale ? .26 : .09;
    const palm = vector(0,0,1).lerp(up,ease(raise,.27,1));
    aimArm(l,vector(mix(side*.08,x,raise),mix(-length+.035,y,raise),mix(.045,z,raise)),
      vector(side*.19,-1,0),palm);
    plantLeg(l,pelvis,0,0,.12);
  }
}

export function poseHumanoid(rig, action, t, pace = 1) {
  const {bones,pelvis,spine,head,limbs,study:s}=rig;
  const dale=s.name==='Dale', moss=s.name==='Moss';
  const phase = (t / motionDuration(s,action)) % 1;
  for(const bone of bones) bone.rotation.set(0,0,0);
  pelvis.position.set(0,s.hip,0);
  spine.rotation.x=dale?.14:moss?.025:.045;
  head.rotation.z=dale?-.13:moss?.035:.065;
  head.rotation.y=Math.sin(phase*tau)*.12;
  head.position.z=0;
  for(const l of limbs) {
    l.collar.position.y=s.chest-.28;
    l.upper.rotation.z=l.side*(dale?.16:.11);
    l.elbow.rotation.x=-.15;
  }
  if (action === 'walk') walkPose(rig, phase, pace);
  else if (action === 'crouch') crouchPose(rig, phase);
  else if (action === 'reach') reachPose(rig, phase);
  else if (action === 'shrug') shrugPose(rig, phase);
}

// The glasses stay parented to the head for glTF compatibility. During the
// pull, their local transform counteracts the head and keeps the frame in hand.
export function poseShadesOff(rig, glasses, seconds) {
  poseHumanoid(rig,'stand',0);
  const acquire = ease(seconds,.16,.77);
  const pull = ease(seconds,.87,1.22);
  const lower = ease(seconds,1.22,2.12);
  rig.head.rotation.x = -.11*acquire + .11*lower;
  rig.head.rotation.y = .09*acquire - .09*lower;
  rig.head.rotation.z = .065 - .087*acquire + .047*lower;
  rig.root.updateWorldMatrix(true,true);

  const l = rig.limbs[1];
  const face = vector(0,rig.study.head[1]*.83,.171);
  const grip = vector(.14,.025,0);
  const tip = vector(-1,-.18,.06).lerp(vector(-.1,-1,.02),lower).normalize();
  const handOrientation = palmOrientation(tip,forward);
  glasses.position.copy(face);
  glasses.position.z += .178*pull + .043*Math.sin(Math.PI*lower);
  glasses.position.y -= .84*lower;
  glasses.position.x += .23*lower;
  glasses.rotation.set(.80*lower,-.29*lower,.47*lower);
  const gripPoint = grip.applyQuaternion(glasses.quaternion).add(glasses.position);
  const wristTarget = rig.spine.worldToLocal(rig.head.localToWorld(gripPoint))
    .addScaledVector(tip,-.105).sub(l.collar.position).sub(l.upper.position);
  const wrist = vector(.08,-rig.study.arm-rig.study.fore+.034,.033).lerp(wristTarget,acquire);
  solveLimb(l.upper,l.elbow,l.hand,wrist,vector(.81,-.72,.17),direction=>
    palmOrientation(direction,forward).slerp(handOrientation,acquire));

  if (seconds >= .87) {
    // Match the actual wrist even when the IK target reaches the arm's limit.
    rig.root.updateWorldMatrix(true,true);
    const wristInSpine = rig.spine.worldToLocal(l.hand.getWorldPosition(new T.Vector3()));
    const held = rig.head.worldToLocal(rig.spine.localToWorld(wristInSpine.addScaledVector(tip,.105)));
    glasses.position.copy(held.sub(vector(.14,.025,0).applyQuaternion(glasses.quaternion)));
  }
}
