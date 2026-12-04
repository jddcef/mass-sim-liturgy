'use strict';
// Dedicated Three.js r128 stage for 3D hands-on mini-games (MG10, MG11, MG12, MG13).
// Uses its own isolated Scene/Camera and disposes all GPU assets on unmount.
const Practice3D=(()=>{
  let activeId=null,miniScene=null,miniCam=null,ctx=null;
  let disposables=[];
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();

  function track(obj){if(obj)disposables.push(obj);return obj;}
  function mat(opts){return track(new THREE.MeshStandardMaterial(opts));}
  function basicMat(opts){return track(new THREE.MeshBasicMaterial(opts));}
  function geom(g){return track(g);}

  function unmount(){
    activeId=null;ctx=null;
    if(miniScene){
      miniScene.traverse(n=>{
        if(n.geometry&&!disposables.includes(n.geometry))n.geometry.dispose();
        if(n.material){
          const list=Array.isArray(n.material)?n.material:[n.material];
          for(const m of list)if(m&&!disposables.includes(m))m.dispose();
        }
      });
    }
    for(const d of disposables){
      try{if(d.dispose)d.dispose();}catch{}
    }
    disposables=[];miniScene=null;miniCam=null;
  }

  function addPart(parent,g,m,x=0,y=0,z=0){
    const mesh=new THREE.Mesh(geom(g),m);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }

  function makeCandleFlame(parent,y,scale=1){
    const group=new THREE.Group();
    group.position.set(0,y,0);
    const outer=addPart(group,new THREE.ConeGeometry(.045*scale,.16*scale,10),
      basicMat({color:0xff9a28,transparent:true,opacity:.9}),0,.08*scale,0);
    const inner=addPart(group,new THREE.ConeGeometry(.024*scale,.10*scale,8),
      basicMat({color:0xfff6be,transparent:true,opacity:.96}),0,.06*scale,0);
    const halo=addPart(group,new THREE.SphereGeometry(.095*scale,10,8),
      basicMat({color:0xffb84d,transparent:true,opacity:.22,depthWrite:false}),0,.07*scale,0);
    const light=new THREE.PointLight(0xffad42,1.1*scale,5.5);
    light.position.set(0,.12*scale,0);
    group.add(light);
    parent.add(group);
    return {group,outer,inner,halo,light,baseIntensity:1.1*scale};
  }

  function buildPaschalTexture(){
    const c=document.createElement('canvas');c.width=256;c.height=512;
    const g=c.getContext('2d');
    g.fillStyle='#fbf2d8';g.fillRect(0,0,256,512);
    // Gold ornamental bands
    g.fillStyle='#c99a32';
    g.fillRect(0,28,256,14);g.fillRect(0,456,256,16);
    g.fillStyle='#8c2620';
    g.fillRect(0,44,256,6);g.fillRect(0,448,256,6);
    // Crimson cross on the front face (around u = 0.25 -> x = 128)
    g.fillStyle='#a82b24';
    g.fillRect(118,125,20,210);
    g.fillRect(62,192,132,20);
    g.strokeStyle='#d6ad4a';g.lineWidth=4;
    g.strokeRect(118,125,20,210);
    // Alpha & Omega
    g.fillStyle='#8c2620';g.font='bold 42px Georgia, serif';g.textAlign='center';
    g.fillText('A',128,108);
    g.fillText('\u03A9',128,386);
    // Subtle year band
    g.fillStyle='#6d5329';g.font='bold 22px Georgia, serif';
    g.fillText('CHRISTUS',128,424);
    const tex=new THREE.CanvasTexture(c);
    track(tex);
    return tex;
  }

  function buildSanctuaryBase(scene,darkMood){
    const bg=darkMood?0x111622:0x1b1713;
    scene.background=new THREE.Color(bg);
    scene.fog=new THREE.FogExp2(bg,darkMood?.075:.068);

    const amb=new THREE.AmbientLight(darkMood?0x5c6882:0x8e7c64,darkMood?.65:.85);
    scene.add(amb);
    const key=new THREE.DirectionalLight(0xffe6c2,darkMood?.55:.75);
    key.position.set(3.5,6.5,4.5);
    scene.add(key);

    const stoneMat=mat({color:darkMood?0x3a3734:0x635749,roughness:.92});
    const floorMat=mat({color:darkMood?0x2b2520:0x4a3d31,roughness:.85});
    const altarMat=mat({color:0xd8ccb8,roughness:.65});
    const clothMat=mat({color:0xf7f2e7,roughness:.88});
    const goldMat=mat({color:0xd4a946,metalness:.75,roughness:.28});

    // Sanctuary floor & step
    addPart(scene,new THREE.PlaneGeometry(16,14),floorMat,0,0,-1).rotation.x=-Math.PI/2;
    addPart(scene,new THREE.BoxGeometry(8.5,.18,4.6),stoneMat,0,.09,-1.8);
    // Back apse wall & arch pillars
    addPart(scene,new THREE.BoxGeometry(11,6.5,.4),stoneMat,0,3.25,-4.4);
    addPart(scene,new THREE.BoxGeometry(.7,6.5,.7),stoneMat,-3.4,3.25,-4.0);
    addPart(scene,new THREE.BoxGeometry(.7,6.5,.7),stoneMat,3.4,3.25,-4.0);

    // Altar
    const altarY=darkMood?0.52:0.55;
    addPart(scene,new THREE.BoxGeometry(3.4,altarY*1.8,.95),altarMat,0,altarY*.9,-2.2);
    addPart(scene,new THREE.BoxGeometry(3.55,.12,1.06),clothMat,0,altarY*1.82,-2.2);
    addPart(scene,new THREE.BoxGeometry(3.55,.26,.04),clothMat,0,altarY*1.68,-1.68);
    // Altar crucifix in centre back
    if(!darkMood){
      addPart(scene,new THREE.CylinderGeometry(.12,.16,.06,16),goldMat,0,altarY*1.9,-2.48);
      addPart(scene,new THREE.BoxGeometry(.07,.88,.04),goldMat,0,altarY*1.9+.45,-2.48);
      addPart(scene,new THREE.BoxGeometry(.44,.07,.04),goldMat,0,altarY*1.9+.66,-2.48);
    }
    return {stoneMat,altarMat,goldMat};
  }

  function buildThuribleScene(){
    miniScene=new THREE.Scene();
    miniCam=new THREE.PerspectiveCamera(46,1.4,.1,40);
    miniCam.position.set(0,1.95,4.15);
    miniCam.lookAt(0,1.35,-1.1);

    const {goldMat}=buildSanctuaryBase(miniScene,false);
    const waxMat=mat({color:0xf8eed4,roughness:.75});
    // Flanking decorative altar candles
    for(const sx of [-1.25,1.25]){
      addPart(miniScene,new THREE.CylinderGeometry(.08,.11,.06,14),goldMat,sx,1.03,-2.35);
      addPart(miniScene,new THREE.CylinderGeometry(.035,.038,.44,12),waxMat,sx,1.28,-2.35);
      makeCandleFlame(miniScene,1.52,.85).group.position.set(sx,1.52,-2.35);
    }

    // Three glowing interactive sanctuary targets (left, centre, right)
    const targetDefs=[
      {dir:'left',x:-1.55,y:1.45,z:-1.55},
      {dir:'centre',x:0,y:1.68,z:-2.05},
      {dir:'right',x:1.55,y:1.45,z:-1.55}
    ];
    const targets={},hitMeshes=[];
    for(const def of targetDefs){
      const group=new THREE.Group();group.position.set(def.x,def.y,def.z);
      const ringMat=basicMat({color:0xc9a34c,transparent:true,opacity:.35});
      const ring=addPart(group,new THREE.TorusGeometry(.36,.028,10,28),ringMat,0,0,0);
      const discMat=basicMat({color:0xffd56b,transparent:true,opacity:.08,side:THREE.DoubleSide,depthWrite:false});
      const disc=addPart(group,new THREE.CircleGeometry(.34,24),discMat,0,0,0);
      const hitMat=basicMat({transparent:true,opacity:0,depthWrite:false});
      const hit=addPart(group,new THREE.SphereGeometry(.56,10,8),hitMat,0,0,0);
      hit.userData.targetDir=def.dir;
      hitMeshes.push(hit);
      const beacon=new THREE.PointLight(0xffcf5c,0,2.8);
      group.add(beacon);
      miniScene.add(group);
      targets[def.dir]={group,ring,ringMat,disc,discMat,beacon,flash:0,pos:new THREE.Vector3(def.x,def.y,def.z)};
    }
    const approachMat=basicMat({color:0x3ce882,transparent:true,opacity:.9,depthWrite:false});
    const approachRing=addPart(miniScene,new THREE.TorusGeometry(.42,.024,10,32),approachMat,0,1.68,-2.03);

    // Foreground 3D Thurible on pendulum pivot
    const pivot=new THREE.Group();
    pivot.position.set(0,2.78,1.55);
    miniScene.add(pivot);
    const chainMat=mat({color:0xa8915b,metalness:.8,roughness:.3});
    // Hand ring
    addPart(pivot,new THREE.TorusGeometry(.055,.011,8,18),goldMat,0,0,0);
    // 3 chains down to censer rim (length ~ 1.15)
    const bowlY=-1.18;
    for(let i=0;i<3;i++){
      const ang=i*Math.PI*2/3;
      const rx=Math.cos(ang)*.12,rz=Math.sin(ang)*.12;
      const len=Math.hypot(rx,bowlY+.12,rz);
      const ch=addPart(pivot,new THREE.CylinderGeometry(.007,.007,len,6),chainMat,rx*.5,(bowlY+.12)*.5,rz*.5);
      ch.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(rx,bowlY+.12,rz).normalize());
    }
    const censer=new THREE.Group();censer.position.set(0,bowlY,0);
    pivot.add(censer);
    // Brass foot & bowl
    addPart(censer,new THREE.CylinderGeometry(.09,.12,.09,16),goldMat,0,-.15,0);
    addPart(censer,new THREE.CylinderGeometry(.14,.08,.14,18),goldMat,0,-.04,0);
    addPart(censer,new THREE.TorusGeometry(.145,.014,8,20),goldMat,0,.03,0).rotation.x=Math.PI/2;
    // Glowing coal core
    const emberMat=basicMat({color:0xff6622});
    const ember=addPart(censer,new THREE.SphereGeometry(.095,12,10),emberMat,0,.04,0);
    const emberLight=new THREE.PointLight(0xff6b24,1.2,2.2);emberLight.position.set(0,.08,0);
    censer.add(emberLight);
    // Perforated lid dome
    addPart(censer,new THREE.ConeGeometry(.14,.18,14,1,true),goldMat,0,.15,0);
    addPart(censer,new THREE.SphereGeometry(.025,8,8),goldMat,0,.25,0);

    // Volumetric 3D smoke puff pool
    const smokeGeom=geom(new THREE.SphereGeometry(.08,8,6));
    const smokePool=[];
    for(let i=0;i<38;i++){
      const smMat=basicMat({color:0xe8e4dc,transparent:true,opacity:0,depthWrite:false});
      const mesh=new THREE.Mesh(smokeGeom,smMat);
      mesh.visible=false;
      miniScene.add(mesh);
      smokePool.push({mesh,mat:smMat,life:0,maxLife:1,vel:new THREE.Vector3(),active:false});
    }

    ctx={
      id:'MG10',pivot,censer,ember,emberLight,targets,hitMeshes,approachRing,approachMat,smokePool,
      lastSeq:0,thrust:null,ambientTimer:0
    };
  }

  function spawnSmoke(pool,pos,vel,maxLife=1.35){
    const p=pool.find(s=>!s.active);
    if(!p)return;
    p.active=true;p.life=0;p.maxLife=maxLife;
    p.vel.copy(vel);
    p.mesh.position.copy(pos);
    p.mesh.scale.setScalar(.55);
    p.mesh.visible=true;
    p.mat.opacity=.42;
  }

  function buildCandleScene(){
    miniScene=new THREE.Scene();
    miniCam=new THREE.PerspectiveCamera(44,1.4,.1,40);
    miniCam.position.set(-1.35,1.65,2.95);
    miniCam.lookAt(-1.55,1.20,-0.4);

    const {goldMat}=buildSanctuaryBase(miniScene,true);
    const waxMat=mat({color:0xf9f1da,roughness:.72});
    const wickMat=mat({color:0x1b1612,roughness:.9});
    const paschalTex=buildPaschalTexture();
    const paschalMat=mat({map:paschalTex,roughness:.65});

    // Bring altar closer & add Easter Candle pedestal on the right
    const altarTopY=1.02;
    addPart(miniScene,new THREE.BoxGeometry(2.6,.96,.85),mat({color:0xd8ccb8,roughness:.65}),-.75,.48,-.45);
    addPart(miniScene,new THREE.BoxGeometry(2.74,.08,.94),mat({color:0xf7f2e7,roughness:.88}),-.75,.98,-.45);
    // Brass pedestal on right for Easter Candle
    addPart(miniScene,new THREE.CylinderGeometry(.24,.30,.08,18),goldMat,1.55,.04,-.4);
    addPart(miniScene,new THREE.CylinderGeometry(.065,.085,1.04,14),goldMat,1.55,.60,-.4);
    addPart(miniScene,new THREE.CylinderGeometry(.24,.18,.08,18),goldMat,1.55,1.14,-.4);

    const candles=[];
    // 0: Small candle (x = -1.55)
    {
      const g=new THREE.Group();g.position.set(-1.55,altarTopY,-.4);
      addPart(g,new THREE.CylinderGeometry(.17,.19,.045,18),goldMat,0,.02,0);
      addPart(g,new THREE.CylinderGeometry(.10,.105,.24,18),waxMat,0,.16,0);
      addPart(g,new THREE.CylinderGeometry(.009,.009,.06,6),wickMat,0,.30,0);
      const fl=makeCandleFlame(g,.32,.95);fl.group.visible=false;
      miniScene.add(g);
      candles.push({group:g,flame:fl,waxRim:null,trimmed:false,wickPos:new THREE.Vector3(-1.55,altarTopY+.33,-.4),lit:false});
    }
    // 1: Tall candle (x = 0.0) with medium untrimmed wax well
    {
      const g=new THREE.Group();g.position.set(0,altarTopY,-.4);
      addPart(g,new THREE.CylinderGeometry(.14,.17,.05,16),goldMat,0,.025,0);
      addPart(g,new THREE.CylinderGeometry(.035,.05,.38,14),goldMat,0,.24,0);
      addPart(g,new THREE.CylinderGeometry(.11,.08,.05,16),goldMat,0,.44,0);
      addPart(g,new THREE.CylinderGeometry(.055,.058,.42,16),waxMat,0,.67,0);
      const rimMat=mat({color:0xfbf4df,roughness:.72,side:THREE.DoubleSide});
      const waxRim=new THREE.Group();waxRim.position.set(0,.91,0);
      addPart(waxRim,new THREE.CylinderGeometry(.056,.056,.08,16,1,true),rimMat,0,0,0);
      addPart(waxRim,new THREE.TorusGeometry(.052,.008,8,16),rimMat,0,.04,0).rotation.x=Math.PI/2;
      g.add(waxRim);
      addPart(g,new THREE.CylinderGeometry(.008,.008,.06,6),wickMat,0,.90,0);
      const fl=makeCandleFlame(g,.92,1.05);fl.group.visible=false;
      miniScene.add(g);
      candles.push({group:g,flame:fl,waxRim,trimmed:false,wickPos:new THREE.Vector3(0,altarTopY+.93,-.4),lit:false});
    }
    // 2: Easter Candle (x = +1.55) with deep untrimmed wax crater
    {
      const g=new THREE.Group();g.position.set(1.55,1.18,-.4);
      addPart(g,new THREE.CylinderGeometry(.13,.135,1.10,24),paschalMat,0,.55,0).rotation.y=-Math.PI/2;
      for(const [sx,sy] of [[0,.65],[0,.80],[0,.50],[-.08,.65],[.08,.65]]){
        addPart(g,new THREE.SphereGeometry(.018,8,8),goldMat,sx,sy,.132);
      }
      const rimMat=mat({color:0xfbf4df,roughness:.72,side:THREE.DoubleSide});
      const waxRim=new THREE.Group();waxRim.position.set(0,1.16,0);
      addPart(waxRim,new THREE.CylinderGeometry(.13,.13,.13,22,1,true),rimMat,0,0,0);
      addPart(waxRim,new THREE.TorusGeometry(.125,.012,8,22),rimMat,0,.065,0).rotation.x=Math.PI/2;
      g.add(waxRim);
      addPart(g,new THREE.CylinderGeometry(.01,.01,.06,6),wickMat,0,1.13,0);
      const fl=makeCandleFlame(g,1.15,1.28);fl.group.visible=false;
      miniScene.add(g);
      candles.push({group:g,flame:fl,waxRim,trimmed:false,wickPos:new THREE.Vector3(1.55,1.18+1.16,-.4),lit:false});
    }

    // Active wick 3D target halo + ignite fill ring
    const haloMat=basicMat({color:0xffd56b,transparent:true,opacity:.65,side:THREE.DoubleSide,depthWrite:false});
    const haloRing=addPart(miniScene,new THREE.RingGeometry(.11,.145,28),haloMat,0,0,0);
    const fillMat=basicMat({color:0x4ee08a,transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false});
    const fillDisc=addPart(miniScene,new THREE.CircleGeometry(.10,24),fillMat,0,0,0);

    // Foreground 3D Brass Taper / Lighter
    const taper=new THREE.Group();
    miniScene.add(taper);
    // Taper flame sits at local (0,0,0) so taper.position === flame tip!
    const taperFlame=makeCandleFlame(taper,-.08,.95);
    addPart(taper,new THREE.CylinderGeometry(.012,.015,.46,10),waxMat,0,-.29,0);
    addPart(taper,new THREE.CylinderGeometry(.022,.024,.32,12),goldMat,0,-.62,0);
    addPart(taper,new THREE.CylinderGeometry(.038,.044,.04,14),goldMat,0,-.46,0);

    // 3D golden spark particle pool for candle ignition celebration
    const sparkGeom=geom(new THREE.SphereGeometry(.024,6,6));
    const sparkPool=[];
    for(let i=0;i<36;i++){
      const spMat=basicMat({color:0xffe27a,transparent:true,opacity:0,depthWrite:false});
      const mesh=new THREE.Mesh(sparkGeom,spMat);
      mesh.visible=false;
      miniScene.add(mesh);
      sparkPool.push({mesh,mat:spMat,life:0,maxLife:.7,vel:new THREE.Vector3(),active:false});
    }

    ctx={
      id:'MG11',candles,haloRing,haloMat,fillDisc,fillMat,taper,taperFlame,sparkPool,
      camPos:new THREE.Vector3(-1.35,1.65,2.95),
      camLook:new THREE.Vector3(-1.55,1.20,-.4),
      litCount:0
    };
  }

  function buildCharcoalScene(){
    miniScene=new THREE.Scene();
    miniCam=new THREE.PerspectiveCamera(42,1.4,.1,40);
    miniCam.position.set(0,2.38,2.15);
    miniCam.lookAt(0,1.12,-.25);

    const {goldMat}=buildSanctuaryBase(miniScene,true);
    // Sacristy marble/wood preparation counter in foreground
    const woodMat=mat({color:0x6b4b2e,roughness:.68});
    const topMat=mat({color:0xd8ccb8,roughness:.55});
    addPart(miniScene,new THREE.BoxGeometry(3.2,.86,1.35),woodMat,0,.43,-.35);
    addPart(miniScene,new THREE.BoxGeometry(3.32,.08,1.44),topMat,0,.90,-.35);

    // Ornate open 3D Brass Thurible Bowl
    const bowl=new THREE.Group();bowl.position.set(-.1,1.02,-.28);
    miniScene.add(bowl);
    addPart(bowl,new THREE.CylinderGeometry(.24,.30,.08,20),goldMat,0,-.04,0);
    addPart(bowl,new THREE.CylinderGeometry(.56,.34,.34,24),goldMat,0,.17,0);
    addPart(bowl,new THREE.TorusGeometry(.57,.038,12,32),goldMat,0,.34,0).rotation.x=Math.PI/2;
    // Ash bed inside bowl
    const ashMat=mat({color:0x2b2928,roughness:.95});
    addPart(bowl,new THREE.CylinderGeometry(.49,.49,.04,22),ashMat,0,.28,0);

    // Incense boat beside the censer
    const boat=new THREE.Group();boat.position.set(.95,.98,-.15);boat.rotation.y=-.35;
    miniScene.add(boat);
    addPart(boat,new THREE.CylinderGeometry(.10,.13,.04,14),goldMat,0,.02,0);
    addPart(boat,new THREE.CylinderGeometry(.04,.04,.10,10),goldMat,0,.09,0);
    const hull=addPart(boat,new THREE.SphereGeometry(.18,14,10),goldMat,0,.18,0);
    hull.scale.set(1.45,.45,.75);

    // 3 Sculpted 3D Charcoal Briquettes inside the ash bed
    const coals=[];
    const coalPositions=[[-.27,.33,.03],[0,.34,-.08],[.27,.33,.04]];
    for(const [cx,cy,cz] of coalPositions){
      const cMat=mat({color:0x2a2c32,roughness:.85,emissive:new THREE.Color(0x000000),emissiveIntensity:1});
      const mesh=addPart(bowl,new THREE.DodecahedronGeometry(.115,1),cMat,cx,cy,cz);
      mesh.scale.set(1.1,.72,1.05);
      const light=new THREE.PointLight(0xff6b22,0,1.8);
      light.position.set(cx,cy+.12,cz);
      bowl.add(light);
      coals.push({mesh,mat:cMat,light,pos:new THREE.Vector3(-.1+cx,1.02+cy,-.28+cz)});
    }

    // Active charcoal 3D selector ring & expanding pulse ring
    const selMat=basicMat({color:0xffd35c,transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false});
    const selRing=addPart(miniScene,new THREE.TorusGeometry(.16,.016,10,24),selMat,0,1.38,-.28);
    selRing.rotation.x=Math.PI/2;
    const pulseMat=basicMat({color:0xff9f2e,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false});
    const pulseRing=addPart(miniScene,new THREE.TorusGeometry(.18,.02,10,24),pulseMat,0,1.38,-.28);
    pulseRing.rotation.x=Math.PI/2;
    pulseRing.visible=false;

    // Smoke & Ember spark pools
    const smokeGeom=geom(new THREE.SphereGeometry(.055,8,6));
    const smokePool=[];
    for(let i=0;i<24;i++){
      const smMat=basicMat({color:0xe5e0d8,transparent:true,opacity:0,depthWrite:false});
      const mesh=new THREE.Mesh(smokeGeom,smMat);
      mesh.visible=false;miniScene.add(mesh);
      smokePool.push({mesh,mat:smMat,life:0,maxLife:1.2,vel:new THREE.Vector3(),active:false});
    }
    const sparkGeom=geom(new THREE.SphereGeometry(.02,6,6));
    const sparkPool=[];
    for(let i=0;i<30;i++){
      const spMat=basicMat({color:0xffb84d,transparent:true,opacity:0,depthWrite:false});
      const mesh=new THREE.Mesh(sparkGeom,spMat);
      mesh.visible=false;miniScene.add(mesh);
      sparkPool.push({mesh,mat:spMat,life:0,maxLife:.6,vel:new THREE.Vector3(),active:false});
    }

    ctx={
      id:'MG12',coals,selRing,selMat,pulseRing,pulseMat,smokePool,sparkPool,
      lastPulseSeq:0,pulseAnim:0,smokeTimer:0
    };
  }

  function buildCorporalTexture(){
    const c=document.createElement('canvas');c.width=256;c.height=256;
    const g=c.getContext('2d');
    g.fillStyle='#faf6ee';g.fillRect(0,0,256,256);
    g.strokeStyle='#ded5c3';g.lineWidth=3;
    g.strokeRect(8,8,240,240);
    // Subtle ninefold linen creases
    g.strokeStyle='#e4dccb';g.lineWidth=2;
    for(const k of [85,171]){
      g.beginPath();g.moveTo(k,12);g.lineTo(k,244);g.stroke();
      g.beginPath();g.moveTo(12,k);g.lineTo(244,k);g.stroke();
    }
    // Embroidered crimson cross near front edge
    g.fillStyle='#9b2c25';
    g.fillRect(123,196,10,36);
    g.fillRect(110,209,36,10);
    g.strokeStyle='#caa13e';g.lineWidth=2;
    g.strokeRect(123,196,10,36);
    const tex=new THREE.CanvasTexture(c);
    track(tex);
    return tex;
  }

  function buildMissalTexture(){
    const c=document.createElement('canvas');c.width=256;c.height=192;
    const g=c.getContext('2d');
    g.fillStyle='#fbf4e4';g.fillRect(0,0,256,192);
    g.fillStyle='#b8a88b';g.fillRect(126,0,4,192);
    // Two-column printed red rubrics & dark chant/text lines
    for(const bx of [16,142]){
      g.fillStyle='#9e2822';
      g.fillRect(bx,18,76,6);
      g.fillRect(bx,88,68,5);
      g.fillStyle='#3d342a';
      for(let r=0;r<10;r++){
        const y=32+r*14;
        if(r===4||r===5)continue;
        g.fillRect(bx,y,90-((r%3)*12),4);
      }
    }
    const tex=new THREE.CanvasTexture(c);
    track(tex);
    return tex;
  }

  function buildPriestlyHand(side,skinMat,albMat,chasubleMat,goldMat){
    // side = -1 (left hand) or +1 (right hand)
    const root=new THREE.Group();
    // Chasuble sleeve cuff & gold trim in foreground
    const sleeve=addPart(root,new THREE.CylinderGeometry(.078,.095,.26,14),chasubleMat,0,-.02,.24);
    sleeve.rotation.x=Math.PI/2;
    const trim=addPart(root,new THREE.CylinderGeometry(.081,.081,.028,14),goldMat,0,-.02,.12);
    trim.rotation.x=Math.PI/2;
    // Pleated white alb cuff
    const alb=addPart(root,new THREE.CylinderGeometry(.062,.072,.13,14),albMat,0,-.01,.05);
    alb.rotation.x=Math.PI/2;
    // Wrist & palm
    const handGroup=new THREE.Group();
    handGroup.position.set(0,0,-.04);
    root.add(handGroup);
    addPart(handGroup,new THREE.BoxGeometry(.095,.034,.105),skinMat,0,0,-.045);
    // Four fingers angled softly forward
    const fingerGroup=new THREE.Group();
    fingerGroup.position.set(0,.003,-.095);
    handGroup.add(fingerGroup);
    for(let i=0;i<4;i++){
      const fx=(-0.033+i*0.022)*side;
      const len=.078-(i===3?.018:i===0?.006:0);
      const f=addPart(fingerGroup,new THREE.CylinderGeometry(.0095,.011,len,8),skinMat,fx,-0.008,-len/2);
      f.rotation.x=Math.PI/2+.16;
    }
    // Opposable thumb on inner edge
    const thumb=new THREE.Group();
    thumb.position.set(-.048*side,-.004,-.04);
    thumb.rotation.set(.18,.48*side,.22*side);
    addPart(thumb,new THREE.CylinderGeometry(.011,.013,.068,8),skinMat,0,0,-.03).rotation.x=Math.PI/2;
    handGroup.add(thumb);
    return {root,handGroup,fingerGroup,thumb};
  }

  function buildAltarScene(){
    miniScene=new THREE.Scene();
    miniCam=new THREE.PerspectiveCamera(42,16/10,.1,35);
    miniCam.position.set(0,1.86,1.46);
    miniCam.lookAt(0,1.02,.04);

    const bg=0x1e1915;
    miniScene.background=new THREE.Color(bg);
    miniScene.fog=new THREE.FogExp2(bg,.065);

    const amb=new THREE.AmbientLight(0x9a8973,.9);
    miniScene.add(amb);
    const key=new THREE.DirectionalLight(0xffebc8,.88);
    key.position.set(2.2,5.0,3.2);
    miniScene.add(key);
    const overhead=new THREE.SpotLight(0xffe1ae,.9,7,Math.PI/3,.45);
    overhead.position.set(0,3.1,.2);
    overhead.target.position.set(0,1.0,.1);
    miniScene.add(overhead);
    miniScene.add(overhead.target);

    const stoneMat=mat({color:0x665a4c,roughness:.9});
    const floorMat=mat({color:0x463a2e,roughness:.88});
    const altarMat=mat({color:0xd8ccb8,roughness:.62});
    const clothMat=mat({color:0xf7f2e7,roughness:.88});
    const goldMat=mat({color:0xd8ae48,metalness:.78,roughness:.24});
    const wineMat=mat({color:0x5e1018,metalness:.18,roughness:.22,transparent:true,opacity:.94});
    const hostMat=mat({color:0xfaf0d8,roughness:.85});
    const skinMat=mat({color:0xe2b696,roughness:.7});
    const albMat=mat({color:0xf7f3ea,roughness:.86});
    const chasubleMat=mat({color:0x275b35,roughness:.82});
    const redLeatherMat=mat({color:0x86211c,roughness:.68});

    // Sanctuary floor, back reredos wall silhouette, altar candles & crucifix
    addPart(miniScene,new THREE.PlaneGeometry(14,12),floorMat,0,0,-1).rotation.x=-Math.PI/2;
    addPart(miniScene,new THREE.BoxGeometry(10,5,.3),stoneMat,0,2.5,-3.6);
    addPart(miniScene,new THREE.BoxGeometry(2.85,1.0,1.35),altarMat,0,.5,0);
    // Crisp linen mensa cloth draping slightly over front & sides
    addPart(miniScene,new THREE.BoxGeometry(2.94,.04,1.42),clothMat,0,1.005,0);
    addPart(miniScene,new THREE.BoxGeometry(2.94,.32,.03),clothMat,0,.84,.71);

    // Subtle flanking altar candlesticks & flames + centre cross at back edge
    const candleFlames=[];
    for(const cx of [-1.18,1.18]){
      addPart(miniScene,new THREE.CylinderGeometry(.07,.10,.16,12),goldMat,cx,1.09,-.44);
      addPart(miniScene,new THREE.CylinderGeometry(.032,.035,.32,10),clothMat,cx,1.32,-.44);
      candleFlames.push(makeCandleFlame(miniScene,1.49,0.58));
      candleFlames[candleFlames.length-1].group.position.set(cx,1.49,-.44);
    }
    const crossMat=mat({color:0x5c3c22,roughness:.72});
    addPart(miniScene,new THREE.CylinderGeometry(.06,.08,.12,10),goldMat,0,1.08,-.56);
    addPart(miniScene,new THREE.BoxGeometry(.035,.46,.035),crossMat,0,1.34,-.56);
    addPart(miniScene,new THREE.BoxGeometry(.24,.035,.035),crossMat,0,1.42,-.56);

    // Side staging tray (right foreground/side edge) for unplaced items
    const trayMat=mat({color:0xebe2d1,roughness:.75});
    addPart(miniScene,new THREE.BoxGeometry(.52,.02,.96),trayMat,1.16,1.03,.12);

    const corpTex=buildCorporalTexture();
    const corpMat=mat({map:corpTex,roughness:.88});
    const missalTex=buildMissalTexture();
    const missalPageMat=mat({map:missalTex,roughness:.85});

    // Staged (unplaced) items visible before they are placed on the altar
    const stagedCorporal=new THREE.Group();
    stagedCorporal.position.set(1.14,1.052,.42);
    addPart(stagedCorporal,new THREE.BoxGeometry(.18,.024,.18),corpMat,0,0,0);
    stagedCorporal.userData={altarAction:'select:corporal'};
    miniScene.add(stagedCorporal);

    const stagedMissal=new THREE.Group();
    stagedMissal.position.set(-1.12,1.06,.34);
    addPart(stagedMissal,new THREE.BoxGeometry(.26,.048,.32),redLeatherMat,0,0,0);
    addPart(stagedMissal,new THREE.BoxGeometry(.23,.036,.29),albMat,.008,.004,0);
    stagedMissal.userData={altarAction:'select:missal'};
    miniScene.add(stagedMissal);

    const stagedPurificator=new THREE.Group();
    stagedPurificator.position.set(1.16,1.048,.16);
    addPart(stagedPurificator,new THREE.BoxGeometry(.11,.018,.26),clothMat,0,0,0);
    addPart(stagedPurificator,new THREE.BoxGeometry(.03,.019,.03),redLeatherMat,0,0,.07);
    stagedPurificator.userData={altarAction:'select:purificator'};
    miniScene.add(stagedPurificator);

    const stagedVessels=new THREE.Group();
    stagedVessels.position.set(1.16,1.04,-.16);
    addPart(stagedVessels,new THREE.CylinderGeometry(.09,.06,.02,16),goldMat,-.02,.01,.16);
    addPart(stagedVessels,new THREE.CylinderGeometry(.065,.065,.01,16),hostMat,-.02,.024,.16);
    addPart(stagedVessels,new THREE.CylinderGeometry(.055,.075,.06,14),goldMat,.02,.03,-.06);
    addPart(stagedVessels,new THREE.CylinderGeometry(.022,.026,.11,12),goldMat,.02,.10,-.06);
    addPart(stagedVessels,new THREE.CylinderGeometry(.068,.045,.095,16),goldMat,.02,.18,-.06);
    stagedVessels.userData={altarAction:'select:vessels'};
    miniScene.add(stagedVessels);

    // Placed items on the altar mensa
    const placedCorporal=new THREE.Group();
    placedCorporal.position.set(0,1.028,.12);
    const flatCorp=addPart(placedCorporal,new THREE.PlaneGeometry(.72,.62),corpMat,0,0,0);
    flatCorp.rotation.x=-Math.PI/2;
    placedCorporal.visible=false;
    miniScene.add(placedCorporal);

    const placedMissal=new THREE.Group();
    placedMissal.position.set(-.72,1.03,.04);
    placedMissal.rotation.y=.24;
    // Cushioned wooden/brass missal stand + open crimson Roman Missal with ribbon
    const standSlope=addPart(placedMissal,new THREE.BoxGeometry(.44,.02,.32),crossMat,0,.07,0);
    standSlope.rotation.x=.32;
    const cover=addPart(placedMissal,new THREE.BoxGeometry(.42,.018,.30),redLeatherMat,0,.085,0);
    cover.rotation.x=.32;
    const pages=addPart(placedMissal,new THREE.BoxGeometry(.39,.022,.27),missalPageMat,0,.097,0);
    pages.rotation.x=.32;
    addPart(placedMissal,new THREE.BoxGeometry(.012,.005,.18),goldMat,-.05,.11,.14).rotation.x=.38;
    placedMissal.visible=false;
    miniScene.add(placedMissal);

    const placedPurificator=new THREE.Group();
    placedPurificator.position.set(.50,1.032,.14);
    addPart(placedPurificator,new THREE.BoxGeometry(.12,.014,.34),clothMat,0,0,0);
    addPart(placedPurificator,new THREE.BoxGeometry(.024,.016,.007),redLeatherMat,0,0,.11);
    addPart(placedPurificator,new THREE.BoxGeometry(.007,.016,.024),redLeatherMat,0,0,.11);
    placedPurificator.visible=false;
    miniScene.add(placedPurificator);

    const placedVessels=new THREE.Group();
    placedVessels.position.set(0,1.028,.12);
    // Gold paten
    addPart(placedVessels,new THREE.CylinderGeometry(.115,.08,.018,22),goldMat,-.06,.009,.06);
    // Gold chalice via LatheGeometry
    const lathePts=[
      new THREE.Vector2(0,0),new THREE.Vector2(.072,0),new THREE.Vector2(.062,.025),
      new THREE.Vector2(.022,.055),new THREE.Vector2(.035,.105),new THREE.Vector2(.021,.145),
      new THREE.Vector2(.068,.21),new THREE.Vector2(.075,.275),new THREE.Vector2(.068,.275),
      new THREE.Vector2(.052,.205),new THREE.Vector2(0,.19)
    ];
    const chalice=addPart(placedVessels,new THREE.LatheGeometry(lathePts,22),goldMat,.18,0,-.10);
    chalice.castShadow=false;
    // Deep ruby wine surface inside chalice cup
    const wineDisc=addPart(placedVessels,new THREE.CylinderGeometry(.064,.064,.006,20),wineMat,.18,.245,-.10);
    // Commingling ripple ring inside wine
    const rippleMat=basicMat({color:0xfbe6a2,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false});
    const rippleRing=addPart(placedVessels,new THREE.RingGeometry(.016,.026,20),rippleMat,.18,.250,-.10);
    rippleRing.rotation.x=-Math.PI/2;
    placedVessels.visible=false;
    miniScene.add(placedVessels);

    // Breakable two-piece solid Host (ExtrudeGeometry semicircles so no open inner gap)
    const hostRadius=.072;
    const leftShape=new THREE.Shape();
    leftShape.absarc(0,0,hostRadius,Math.PI/2,Math.PI*1.5,false);
    leftShape.closePath();
    const rightShape=new THREE.Shape();
    rightShape.absarc(0,0,hostRadius,-Math.PI/2,Math.PI/2,false);
    rightShape.closePath();
    const extrudeOpts={depth:.009,bevelEnabled:false,curveSegments:18};

    const hostRoot=new THREE.Group();
    hostRoot.position.set(-.06,1.046,.18);
    hostRoot.visible=false;
    miniScene.add(hostRoot);

    const hostLeftGroup=new THREE.Group();
    const leftHalfMesh=addPart(hostLeftGroup,new THREE.ExtrudeGeometry(leftShape,extrudeOpts),hostMat,0,0,0);
    leftHalfMesh.rotation.x=-Math.PI/2;
    hostLeftGroup.userData={altarAction:'action:breakHost'};
    hostRoot.add(hostLeftGroup);

    const hostRightGroup=new THREE.Group();
    const rightHalfMesh=addPart(hostRightGroup,new THREE.ExtrudeGeometry(rightShape,extrudeOpts),hostMat,0,0,0);
    rightHalfMesh.rotation.x=-Math.PI/2;
    hostRightGroup.userData={altarAction:'action:breakHost'};
    hostRoot.add(hostRightGroup);

    // Small Host particle for commingling
    const particleMesh=addPart(miniScene,new THREE.CylinderGeometry(.016,.014,.008,10),hostMat,-.05,1.24,.16);
    particleMesh.visible=false;

    // Interactive Zone Halos & Hit Meshes
    const zones={};
    const hitMeshes=[];
    function makeZone(key,x,y,z,radius,hitW,hitH,hitD,action){
      const ringMat=basicMat({color:0xffd35c,transparent:true,opacity:.26,side:THREE.DoubleSide,depthWrite:false});
      const ring=addPart(miniScene,new THREE.RingGeometry(radius-.022,radius,26),ringMat,x,y,z);
      ring.rotation.x=-Math.PI/2;
      const fillMat=basicMat({color:0xffd35c,transparent:true,opacity:.04,side:THREE.DoubleSide,depthWrite:false});
      const fill=addPart(miniScene,new THREE.CircleGeometry(radius-.022,26),fillMat,x,y-.001,z);
      fill.rotation.x=-Math.PI/2;
      const hitMat=basicMat({transparent:true,opacity:0,depthWrite:false});
      const hit=addPart(miniScene,new THREE.BoxGeometry(hitW,hitH,hitD),hitMat,x,y+hitH*.4,z);
      hit.userData={altarAction:action,zoneKey:key};
      hitMeshes.push(hit);
      zones[key]={ring,ringMat,fill,fillMat,hit,action,pos:new THREE.Vector3(x,y,z)};
    }
    makeZone('centre',0,1.033,.12,.30,.64,.14,.56,'zone:centre');
    makeZone('left',-.72,1.033,.04,.24,.44,.22,.36,'zone:left');
    makeZone('right',.50,1.033,.14,.20,.26,.14,.38,'zone:right');
    makeZone('chalice',.18,1.295,.02,.12,.22,.22,.22,'zone:chalice');

    // Add hit proxies on staged items & host halves
    for(const [grp,act] of [[stagedCorporal,'select:corporal'],[stagedMissal,'select:missal'],[stagedPurificator,'select:purificator'],[stagedVessels,'select:vessels'],[leftHalfMesh,'action:breakHost'],[rightHalfMesh,'action:breakHost']]){
      if(grp===leftHalfMesh||grp===rightHalfMesh){
        grp.userData={altarAction:act};
        hitMeshes.push(grp);
      }else{
        const box=addPart(grp,new THREE.BoxGeometry(.26,.16,.30),basicMat({transparent:true,opacity:0,depthWrite:false}),0,.06,0);
        box.userData={altarAction:act};
        hitMeshes.push(box);
      }
    }

    // Two first-person animated priestly hands in foreground
    const leftHand=buildPriestlyHand(-1,skinMat,albMat,chasubleMat,goldMat);
    const rightHand=buildPriestlyHand(1,skinMat,albMat,chasubleMat,goldMat);
    leftHand.root.position.set(-.34,1.24,.76);
    rightHand.root.position.set(.34,1.24,.76);
    miniScene.add(leftHand.root);
    miniScene.add(rightHand.root);

    const sparkGeom=geom(new THREE.SphereGeometry(.016,6,6));
    const sparkPool=[];
    for(let i=0;i<24;i++){
      const spMat=basicMat({color:0xffe27a,transparent:true,opacity:0,depthWrite:false});
      const mesh=new THREE.Mesh(sparkGeom,spMat);
      mesh.visible=false;miniScene.add(mesh);
      sparkPool.push({mesh,mat:spMat,life:0,maxLife:.55,vel:new THREE.Vector3(),active:false});
    }

    ctx={
      id:'MG13',candleFlames,
      staged:{corporal:stagedCorporal,missal:stagedMissal,purificator:stagedPurificator,vessels:stagedVessels},
      placed:{corporal:placedCorporal,missal:placedMissal,purificator:placedPurificator,vessels:placedVessels},
      hostRoot,hostLeftGroup,hostRightGroup,leftHalfMesh,rightHalfMesh,particleMesh,
      wineDisc,rippleRing,rippleMat,rippleTimer:0,
      zones,hitMeshes,leftHand,rightHand,sparkPool,
      pointerWorld:new THREE.Vector3(.24,1.16,.32),
      hoveredAction:null,
      lastIndex:-1,
      lastDone:false,
      anim:null,
      handLeftPos:new THREE.Vector3(-.34,1.24,.76),
      handRightPos:new THREE.Vector3(.34,1.24,.76),
      handLeftRot:new THREE.Euler(-.06,.16,0),
      handRightRot:new THREE.Euler(-.06,-.16,0)
    };
  }

  function spawnSparkBurst(pool,origin,colorHex=0xffe27a){
    for(let i=0;i<18;i++){
      const p=pool.find(s=>!s.active);
      if(!p)break;
      p.active=true;p.life=0;p.maxLife=.5+Math.random()*.35;
      p.mat.color.setHex(colorHex);
      const a=Math.random()*Math.PI*2,sp=.35+Math.random()*1.05;
      p.vel.set(Math.cos(a)*sp,.7+Math.random()*1.3,Math.sin(a)*sp);
      p.mesh.position.copy(origin);
      p.mesh.scale.setScalar(.7+Math.random()*.6);
      p.mesh.visible=true;p.mat.opacity=1;
    }
  }

  function mount(id){
    unmount();
    if(id==='MG10')buildThuribleScene();
    else if(id==='MG11')buildCandleScene();
    else if(id==='MG12')buildCharcoalScene();
    else if(id==='MG13')buildAltarScene();
  }

  function update(state,dt,now){
    if(!ctx||!state)return;
    const tSec=now*.001;
    if(ctx.id==='MG10'){
      const activeDir=state.done?null:state.pattern[state.index];
      // Trigger 3D forward swing animation on new swing
      if(state.swingSeq&&state.swingSeq!==ctx.lastSeq&&state.lastSwing){
        ctx.lastSeq=state.swingSeq;
        ctx.thrust={dir:state.lastSwing.dir,quality:state.lastSwing.quality,t:0,dur:.62};
        const target=ctx.targets[state.lastSwing.dir];
        if(state.lastSwing.timing&&state.lastSwing.direction){
          if(target)target.flash=1;
          const censerPos=new THREE.Vector3();
          ctx.censer.getWorldPosition(censerPos);
          const goal=target?target.pos:new THREE.Vector3(0,1.6,-2);
          for(let i=0;i<22;i++){
            const v=goal.clone().sub(censerPos).normalize().multiplyScalar(2.8+Math.random()*1.2);
            v.x+=(Math.random()-.5)*.6;v.y+=.35+Math.random()*.45;v.z+=(Math.random()-.5)*.45;
            spawnSmoke(ctx.smokePool,censerPos,v,1.15+Math.random()*.4);
          }
        }
      }
      // Pendulum + dramatic forward thrust rotation
      const swingAngle=(state.phase-.5)*2*.56;
      let pitch=0,yawTarget=0,forwardZ=1.60;
      if(ctx.thrust){
        ctx.thrust.t+=dt;
        const p=ctx.thrust.t/ctx.thrust.dur;
        if(p>=1){ctx.thrust=null;}
        else{
          const arc=Math.sin(p*Math.PI);
          const dirX=ctx.thrust.dir==='left'?-0.62:ctx.thrust.dir==='right'?0.62:0;
          const power=ctx.thrust.quality==='wrong'||ctx.thrust.quality==='timing'?.65:1;
          pitch=-arc*1.25*power;
          yawTarget=arc*dirX;
          forwardZ=1.60-arc*.95*power;
        }
      }
      ctx.pivot.position.z=forwardZ;
      ctx.pivot.rotation.set(pitch,0,swingAngle*(ctx.thrust?.2:1)+yawTarget);
      ctx.emberLight.intensity=1.0+Math.sin(tSec*9)*.22;

      // Ambient continuous censer smoke
      ctx.ambientTimer+=dt;
      if(ctx.ambientTimer>=.08){
        ctx.ambientTimer=0;
        const censerPos=new THREE.Vector3();
        ctx.censer.getWorldPosition(censerPos);
        spawnSmoke(ctx.smokePool,censerPos,new THREE.Vector3((Math.random()-.5)*.18,.65+Math.random()*.25,(Math.random()-.5)*.18),1.4);
      }
      for(const s of ctx.smokePool){
        if(!s.active)continue;
        s.life+=dt;
        const k=s.life/s.maxLife;
        if(k>=1){s.active=false;s.mesh.visible=false;continue;}
        s.mesh.position.addScaledVector(s.vel,dt);
        s.vel.y+=dt*.18;
        s.mesh.scale.setScalar(.55+k*2.4);
        s.mat.opacity=(1-k)*.36;
      }

      // Target beacon animations + shrinking approach ring
      for(const [dir,tg] of Object.entries(ctx.targets)){
        const isActive=dir===activeDir;
        if(tg.flash>0)tg.flash=Math.max(0,tg.flash-dt*1.9);
        const pulse=isActive?(1+.12*Math.sin(tSec*5.5)):.82;
        tg.group.scale.setScalar(pulse+tg.flash*.38);
        tg.ringMat.color.setHex(tg.flash>.1?0x5fe89a:isActive?0xffd35c:0x8e7c5a);
        tg.ringMat.opacity=tg.flash>.1?.95:isActive?.92:.24;
        tg.discMat.opacity=tg.flash>.1?.35:isActive?.20:.03;
        tg.beacon.intensity=tg.flash*2.2+(isActive?.95:0);
      }
      const activeTg=activeDir?ctx.targets[activeDir]:null;
      ctx.approachRing.visible=!!activeTg&&!state.done;
      if(activeTg){
        const dist=Math.abs(state.phase-.5);
        const limit=state.mode==='slow'?.28:.20;
        const inZone=dist<=limit+1e-9;
        ctx.approachRing.position.copy(activeTg.pos);
        ctx.approachRing.position.z+=.03;
        ctx.approachRing.scale.setScalar(.86+dist*2.1);
        ctx.approachMat.color.setHex(inZone?0x3ce882:0xffc64d);
        ctx.approachMat.opacity=inZone?.98:.65;
      }
    }else if(ctx.id==='MG11'){
      // Update lit candles, wax trim, & ignite spark burst
      for(let i=0;i<ctx.candles.length;i++){
        const c=ctx.candles[i];
        const cState=state.candles[i];
        if(c.waxRim&&cState?.trimmed&&!c.trimmed){
          c.trimmed=true;
          c.waxRim.visible=false;
          spawnSparkBurst(ctx.sparkPool,c.wickPos,0xfef3c7);
        }else if(c.waxRim&&cState&&!cState.trimmed&&c.trimmed){
          c.trimmed=false;c.waxRim.visible=true;
        }
        const shouldLit=state.lit.includes(i);
        if(shouldLit&&!c.lit){
          c.lit=true;
          c.flame.group.visible=true;
          spawnSparkBurst(ctx.sparkPool,c.wickPos,0xffe27a);
        }else if(!shouldLit&&c.lit){
          c.lit=false;c.flame.group.visible=false;
        }
        if(c.lit){
          const fl=c.flame;
          const flick=1+Math.sin(tSec*14+i*2.1)*.08+Math.cos(tSec*21+i)*.05;
          fl.outer.scale.set(1,flick,1);
          fl.inner.scale.set(1,flick*1.04,1);
          fl.light.intensity=fl.baseIntensity*(.9+Math.sin(tSec*11+i)*.12);
        }
      }

      // Smooth camera glide to active candle
      const idx=Math.min(state.index,2);
      const targetCandle=state.candles[idx];
      const wickPos=ctx.candles[idx].wickPos;
      const desiredCam=new THREE.Vector3(wickPos.x*.85,wickPos.y+.18,2.65);
      const desiredLook=new THREE.Vector3(wickPos.x,wickPos.y-.16,wickPos.z);
      ctx.camPos.lerp(desiredCam,Math.min(1,dt*4.5));
      ctx.camLook.lerp(desiredLook,Math.min(1,dt*5.0));
      miniCam.position.copy(ctx.camPos);
      miniCam.lookAt(ctx.camLook);

      // Map (state.x, state.y) directly onto active candle's 3D work-plane
      const wx=wickPos.x+(state.x-targetCandle.x)*.026;
      const wy=wickPos.y+(targetCandle.y-state.y)*.024;
      const wz=wickPos.z+.10;
      ctx.taper.position.set(wx,wy,wz);
      ctx.taper.rotation.set(0,0,-(state.tilt*Math.PI/180)*.75);
      ctx.taper.visible=!state.done;

      const tFl=ctx.taperFlame;
      const flick=1+Math.sin(tSec*16)*.09;
      tFl.outer.scale.set(1,flick,1);
      tFl.outer.rotation.z=-(state.wind||0)*.18;
      tFl.light.intensity=1.05+Math.sin(tSec*13)*.12;

      // Active wick halo & ignition progress fill (scaled by reach!)
      const reach=targetCandle.reach||9;
      const steady=targetCandle.steady||24;
      const reached=Math.hypot(state.x-targetCandle.x,state.y-targetCandle.y)<=reach;
      const balanced=Math.abs(state.tilt)<=steady;
      ctx.haloRing.position.set(wickPos.x,wickPos.y,wickPos.z+.02);
      ctx.fillDisc.position.set(wickPos.x,wickPos.y,wickPos.z+.015);
      ctx.haloRing.visible=!state.done;
      ctx.fillDisc.visible=!state.done&&(state.ignite||0)>.01;
      ctx.haloMat.color.setHex(reached&&balanced?0x4ee08a:reached?0xffaa33:0xffd56b);
      ctx.haloMat.opacity=reached&&balanced?.92:.58;
      ctx.haloRing.scale.setScalar((reach/9)*(1+.08*Math.sin(tSec*5)));
      const prog=Math.max(.01,state.ignite||0);
      ctx.fillDisc.scale.setScalar(prog*(reach/9));

      // Update ignition & wax particles
      for(const s of ctx.sparkPool){
        if(!s.active)continue;
        s.life+=dt;
        const k=s.life/s.maxLife;
        if(k>=1){s.active=false;s.mesh.visible=false;continue;}
        s.mesh.position.addScaledVector(s.vel,dt);
        s.vel.y-=dt*2.4;
        s.mesh.scale.setScalar(Math.max(.1,1-k));
        s.mat.opacity=1-k;
      }
    }else if(ctx.id==='MG12'){
      const idx=Math.min(state.index,2);
      const targetGlow=state.glows[idx];
      if(state.pulseSeq&&state.pulseSeq!==ctx.lastPulseSeq&&state.lastPulse){
        ctx.lastPulseSeq=state.pulseSeq;
        ctx.pulseAnim=1;
        const c=ctx.coals[Math.min(state.lastPulse.index,2)];
        ctx.pulseRing.position.copy(c.pos);ctx.pulseRing.position.y+=.03;
        ctx.pulseMat.color.setHex(state.lastPulse.ok?0x4ee08a:0xff763b);
        spawnSparkBurst(ctx.sparkPool,c.pos,state.lastPulse.ok?0xffe07d:0xff6633);
      }
      if(ctx.pulseAnim>0){
        ctx.pulseAnim=Math.max(0,ctx.pulseAnim-dt*2.4);
        ctx.pulseRing.visible=true;
        ctx.pulseRing.scale.setScalar(1+(1-ctx.pulseAnim)*2.2);
        ctx.pulseMat.opacity=ctx.pulseAnim*.9;
      }else ctx.pulseRing.visible=false;

      for(let i=0;i<ctx.coals.length;i++){
        const c=ctx.coals[i];
        const isLit=state.lit.includes(i),isActive=i===state.index&&!state.done;
        const lv=isLit?100:isActive?state.glow:0;
        const frac=lv/100;
        const col=new THREE.Color(0x161414).lerp(new THREE.Color(isLit?0xff9426:0xd93814),frac);
        c.mat.emissive.copy(col);
        c.mat.emissiveIntensity=isLit?(1.4+Math.sin(tSec*7+i)*.2):(frac*1.3);
        c.light.intensity=isLit?(1.3+Math.sin(tSec*9+i)*.18):(frac*.9);
      }

      const activeCoal=ctx.coals[idx];
      ctx.selRing.visible=!state.done;
      if(!state.done){
        ctx.selRing.position.copy(activeCoal.pos);ctx.selRing.position.y+=.04;
        const glowOk=Math.abs(state.glow-targetGlow)<=10;
        const timingOk=Math.abs(state.phase-.5)<=(state.mode==='slow'?.18:.12)+1e-9;
        ctx.selMat.color.setHex(glowOk&&timingOk?0x4ee08a:glowOk?0xffe26a:0xc9a34c);
        ctx.selRing.scale.setScalar(1+.08*Math.sin(tSec*5));
      }

      ctx.smokeTimer+=dt;
      if(ctx.smokeTimer>=.12){
        ctx.smokeTimer=0;
        for(const i of state.lit){
          const c=ctx.coals[i];
          spawnSmoke(ctx.smokePool,c.pos,new THREE.Vector3((Math.random()-.5)*.14,.48+Math.random()*.2,(Math.random()-.5)*.14),1.15);
        }
      }
      for(const s of ctx.smokePool){
        if(!s.active)continue;
        s.life+=dt;const k=s.life/s.maxLife;
        if(k>=1){s.active=false;s.mesh.visible=false;continue;}
        s.mesh.position.addScaledVector(s.vel,dt);
        s.mesh.scale.setScalar(.45+k*1.6);s.mat.opacity=(1-k)*.32;
      }
      for(const s of ctx.sparkPool){
        if(!s.active)continue;
        s.life+=dt;const k=s.life/s.maxLife;
        if(k>=1){s.active=false;s.mesh.visible=false;continue;}
        s.mesh.position.addScaledVector(s.vel,dt);s.vel.y-=dt*2.4;
        s.mesh.scale.setScalar(Math.max(.1,1-k));s.mat.opacity=1-k;
      }
    }else if(ctx.id==='MG13'){
      // Ambient altar candle flame flicker
      for(let i=0;i<ctx.candleFlames.length;i++){
        const fl=ctx.candleFlames[i];
        const flick=1+Math.sin(tSec*12+i*2.3)*.07+Math.cos(tSec*19+i)*.04;
        fl.outer.scale.set(1,flick,1);
        fl.inner.scale.set(1,1+(flick-1)*.7,1);
        fl.light.intensity=fl.baseIntensity*(.94+Math.sin(tSec*15+i)*.06);
      }

      // Trigger one-shot step animation whenever state.index advances
      if(ctx.lastIndex>=0&&state.index>ctx.lastIndex){
        const prevStep=state.steps[ctx.lastIndex];
        if(prevStep){
          ctx.anim={id:prevStep.id,t:0,dur:prevStep.id==='commingle'?.85:.62};
          const burstPos=prevStep.id==='missal'?new THREE.Vector3(-.72,1.12,.04)
            :prevStep.id==='purificator'?new THREE.Vector3(.50,1.08,.14)
            :prevStep.id==='commingle'?new THREE.Vector3(.18,1.30,.02)
            :new THREE.Vector3(-.04,1.18,.18);
          spawnSparkBurst(ctx.sparkPool,burstPos,prevStep.phase==='fraction'?0xfff1b8:0xffd35c);
          if(prevStep.id==='commingle')ctx.rippleTimer=1.2;
        }
      }
      ctx.lastIndex=state.index;

      // Placed & staged visibility
      for(const key of ['corporal','missal','purificator','vessels']){
        const isPlaced=state.placed.includes(key);
        ctx.staged[key].visible=!isPlaced;
        ctx.placed[key].visible=isPlaced;
      }

      // Host & fraction visibility
      const showHost=state.placed.includes('vessels');
      ctx.hostRoot.visible=showHost;
      const curStep=state.done?null:state.steps[state.index];
      const inFraction=(curStep&&curStep.phase==='fraction')||state.done;
      const splitOffset=state.hostBroken?.055:0;
      const hostLiftY=inFraction?1.245:1.046;
      const hostLiftZ=inFraction?.30:.18;
      ctx.hostRoot.position.lerp(new THREE.Vector3(-.06,hostLiftY,hostLiftZ),Math.min(1,dt*8));
      ctx.hostLeftGroup.position.lerp(new THREE.Vector3(-splitOffset,0,0),Math.min(1,dt*10));
      ctx.hostRightGroup.position.lerp(new THREE.Vector3(splitOffset,0,0),Math.min(1,dt*10));
      ctx.hostLeftGroup.rotation.z=THREE.MathUtils.lerp(ctx.hostLeftGroup.rotation.z,state.hostBroken?.12:0,Math.min(1,dt*8));
      ctx.hostRightGroup.rotation.z=THREE.MathUtils.lerp(ctx.hostRightGroup.rotation.z,state.hostBroken?-.12:0,Math.min(1,dt*8));

      // Dynamic raycast target for Host halves during fraction steps
      const hostAct=state.hostBroken&&!state.particleBroken?'action:breakParticle':'action:breakHost';
      ctx.leftHalfMesh.userData.altarAction=hostAct;
      ctx.rightHalfMesh.userData.altarAction=hostAct;

      // Detachable particle positioning
      ctx.particleMesh.visible=showHost&&state.particleBroken&&!state.commingled;
      if(ctx.particleMesh.visible){
        const pGoal=new THREE.Vector3(.08,1.33,.22);
        if(ctx.anim&&ctx.anim.id==='breakParticle'){
          const p=Math.min(1,ctx.anim.t/ctx.anim.dur);
          pGoal.set(THREE.MathUtils.lerp(-.08,.08,p),1.26+Math.sin(p*Math.PI)*.09,THREE.MathUtils.lerp(.30,.22,p));
        }
        ctx.particleMesh.position.lerp(pGoal,Math.min(1,dt*12));
      }

      // Commingling ripple animation inside chalice wine
      if(ctx.rippleTimer>0){
        ctx.rippleTimer=Math.max(0,ctx.rippleTimer-dt);
        const k=1-ctx.rippleTimer/1.2;
        ctx.rippleRing.visible=true;
        ctx.rippleRing.scale.setScalar(.8+k*2.4);
        ctx.rippleMat.opacity=(1-k)*.85;
      }else{
        ctx.rippleRing.visible=false;
      }

      // Interactive zone rings: subtle baseline, bright when hovered or hint-active
      const showHint=state.lastFeedback==='hint'||state.hintsUsed>0;
      const targetAct=curStep?curStep.target:null;
      for(const [k,z] of Object.entries(ctx.zones)){
        const isPrepZone=k!=='chalice';
        const visibleZone=!state.done&&(curStep&&(curStep.phase==='prep'?isPrepZone:(curStep.id==='commingle'&&!isPrepZone)));
        z.ring.visible=visibleZone;
        z.fill.visible=visibleZone;
        z.hit.visible=visibleZone;
        if(!visibleZone)continue;
        const hovered=ctx.hoveredAction===z.action;
        const hinted=showHint&&targetAct===z.action;
        const pulse=1+.05*Math.sin(tSec*5);
        z.ring.scale.setScalar(hovered?1.08:pulse);
        const hex=hovered?0x5fe89a:hinted?0x66e89a:0xffd35c;
        z.ringMat.color.setHex(hex);
        z.fillMat.color.setHex(hex);
        z.ringMat.opacity=hovered?.95:hinted?.88:.34;
        z.fillMat.opacity=hovered?.20:hinted?.16:.05;
      }

      // First-person animated priestly hands pose & gesture animation
      let lTarget=new THREE.Vector3(-.30,1.22,.64);
      let rTarget=new THREE.Vector3(.30,1.22,.64);
      let lRot=new THREE.Euler(-.06,.16,0);
      let rRot=new THREE.Euler(-.06,-.16,0);

      if(ctx.anim){
        ctx.anim.t+=dt;
        const p=Math.min(1,ctx.anim.t/ctx.anim.dur);
        const arc=Math.sin(p*Math.PI);
        if(ctx.anim.id==='corporal'){
          lTarget.set(-0.08-p*0.26,1.14+arc*.06,.24);
          rTarget.set(0.08+p*0.26,1.14+arc*.06,.24);
        }else if(ctx.anim.id==='missal'){
          lTarget.set(-.58,1.18+arc*.08,.22);
          rTarget.set(-.34,1.20+arc*.06,.30);
        }else if(ctx.anim.id==='purificator'){
          rTarget.set(.48,1.14+arc*.08,.26);
          lTarget.set(-.22,1.20,.58);
        }else if(ctx.anim.id==='vessels'){
          lTarget.set(-.12,1.18+arc*.08,.28);
          rTarget.set(.20,1.22+arc*.08,.18);
        }else if(ctx.anim.id==='breakHost'){
          lTarget.set(-.14-p*.05,1.27+arc*.04,.38);
          rTarget.set(.04+p*.05,1.27+arc*.04,.38);
          lRot.set(.10,.30,.12*p);rRot.set(.10,-.30,-.12*p);
        }else if(ctx.anim.id==='breakParticle'){
          lTarget.set(-.17,1.26,.38);
          rTarget.set(.04+p*.08,1.28+arc*.05,.32);
        }else if(ctx.anim.id==='commingle'){
          lTarget.set(-.17,1.26,.38);
          rTarget.set(THREE.MathUtils.lerp(.04,.18,p),1.36+arc*.09,THREE.MathUtils.lerp(.30,.12,p));
        }
        if(p>=1)ctx.anim=null;
      }else if(!state.done&&curStep){
        if(curStep.phase==='fraction'){
          // Both hands naturally raised in prayer/fraction posture over the paten
          const breath=Math.sin(tSec*2.4)*.008;
          if(curStep.id==='commingle'){
            lTarget.set(-.17,1.25+breath,.38);
            rTarget.set(.12,1.35+breath,.26);
            lRot.set(.08,.34,.08);rRot.set(-.08,-.18,-.10);
          }else{
            lTarget.set(-.16,1.24+breath,.38);
            rTarget.set(.05,1.24+breath,.38);
            lRot.set(.08,.36,.06);rRot.set(.08,-.36,-.06);
          }
        }else{
          // Prep phase: right hand gently tracks pointer above the altar while left rests respectfully
          const px=THREE.MathUtils.clamp(ctx.pointerWorld.x,-.85,.95);
          const pz=THREE.MathUtils.clamp(ctx.pointerWorld.z,-.25,.65);
          rTarget.set(px*.68+.16,1.19+Math.sin(tSec*2.1)*.008,Math.max(.26,pz*.55+.36));
          lTarget.set(-.34,1.20+Math.sin(tSec*2.1+.8)*.008,.60);
          rRot.set(-.10,-px*.22,-.08);
        }
      }

      const blend=Math.min(1,dt*10);
      ctx.handLeftPos.lerp(lTarget,blend);
      ctx.handRightPos.lerp(rTarget,blend);
      ctx.leftHand.root.position.copy(ctx.handLeftPos);
      ctx.rightHand.root.position.copy(ctx.handRightPos);
      ctx.leftHand.root.rotation.set(
        THREE.MathUtils.lerp(ctx.leftHand.root.rotation.x,lRot.x,blend),
        THREE.MathUtils.lerp(ctx.leftHand.root.rotation.y,lRot.y,blend),
        THREE.MathUtils.lerp(ctx.leftHand.root.rotation.z,lRot.z,blend)
      );
      ctx.rightHand.root.rotation.set(
        THREE.MathUtils.lerp(ctx.rightHand.root.rotation.x,rRot.x,blend),
        THREE.MathUtils.lerp(ctx.rightHand.root.rotation.y,rRot.y,blend),
        THREE.MathUtils.lerp(ctx.rightHand.root.rotation.z,rRot.z,blend)
      );

      for(const s of ctx.sparkPool){
        if(!s.active)continue;
        s.life+=dt;const k=s.life/s.maxLife;
        if(k>=1){s.active=false;s.mesh.visible=false;continue;}
        s.mesh.position.addScaledVector(s.vel,dt);s.vel.y-=dt*2.4;
        s.mesh.scale.setScalar(Math.max(.1,1-k));s.mat.opacity=1-k;
      }
    }
  }

  function render(renderer,width,height){
    if(!ctx||!miniScene||!miniCam)return false;
    if(width>0&&height>0){
      const aspect=width/height;
      if(Math.abs(miniCam.aspect-aspect)>.001){
        miniCam.aspect=aspect;
        miniCam.updateProjectionMatrix();
      }
    }
    renderer.render(miniScene,miniCam);
    return true;
  }

  function pickTarget(clientX,clientY,rect){
    if(!ctx||ctx.id!=='MG10'||!miniCam||!rect||rect.width<=0||rect.height<=0)return null;
    pointer.x=((clientX-rect.left)/rect.width)*2-1;
    pointer.y=-((clientY-rect.top)/rect.height)*2+1;
    raycaster.setFromCamera(pointer,miniCam);
    const hits=raycaster.intersectObjects(ctx.hitMeshes,false);
    return hits.length?hits[0].object.userData.targetDir:null;
  }

  function pointerToWorkPlane(clientX,clientY,rect,state){
    if(!ctx||ctx.id!=='MG11'||!miniCam||!rect||rect.width<=0||rect.height<=0||!state)return null;
    const idx=Math.min(state.index,2);
    const wickPos=ctx.candles[idx].wickPos;
    const targetCandle=state.candles[idx];
    pointer.x=((clientX-rect.left)/rect.width)*2-1;
    pointer.y=-((clientY-rect.top)/rect.height)*2+1;
    raycaster.setFromCamera(pointer,miniCam);
    const plane=new THREE.Plane(new THREE.Vector3(0,0,1),-(wickPos.z+.10));
    const hit=new THREE.Vector3();
    if(!raycaster.ray.intersectPlane(plane,hit))return null;
    const tx=targetCandle.x+(hit.x-wickPos.x)/.026;
    const ty=targetCandle.y-(hit.y-wickPos.y)/.024;
    return {x:Math.max(6,Math.min(94,tx)),y:Math.max(6,Math.min(94,ty))};
  }

  function pickZone(clientX,clientY,rect){
    if(!ctx||ctx.id!=='MG10'||!rect||rect.width<=0||rect.height<=0)return null;
    const hit=pickTarget(clientX,clientY,rect);
    if(hit)return hit;
    const nx=(clientX-rect.left)/rect.width;
    return nx<.35?'left':nx>.65?'right':'centre';
  }

  function isVisibleTree(obj){
    for(let cur=obj;cur;cur=cur.parent)if(cur.visible===false)return false;
    return true;
  }

  function pickAltar(clientX,clientY,rect){
    if(!ctx||ctx.id!=='MG13'||!miniCam||!rect||rect.width<=0||rect.height<=0)return null;
    pointer.x=((clientX-rect.left)/rect.width)*2-1;
    pointer.y=-((clientY-rect.top)/rect.height)*2+1;
    raycaster.setFromCamera(pointer,miniCam);
    const hits=raycaster.intersectObjects(ctx.hitMeshes,false);
    for(const h of hits){
      if(!isVisibleTree(h.object))continue;
      if(h.object.userData&&h.object.userData.altarAction)return h.object.userData.altarAction;
    }
    return null;
  }

  function setAltarPointer(clientX,clientY,rect){
    if(!ctx||ctx.id!=='MG13'||!miniCam||!rect||rect.width<=0||rect.height<=0)return;
    pointer.x=((clientX-rect.left)/rect.width)*2-1;
    pointer.y=-((clientY-rect.top)/rect.height)*2+1;
    raycaster.setFromCamera(pointer,miniCam);
    const mensaPlane=new THREE.Plane(new THREE.Vector3(0,1,0),-1.10);
    const pt=new THREE.Vector3();
    if(raycaster.ray.intersectPlane(mensaPlane,pt))ctx.pointerWorld.copy(pt);
    ctx.hoveredAction=pickAltar(clientX,clientY,rect);
  }

  return {mount,unmount,isActive:()=>!!ctx,update,render,pickTarget,pickZone,pointerToWorkPlane,pickAltar,setAltarPointer};
})();
