'use strict';
// Dedicated Three.js r128 stage for 3D hands-on mini-games (MG10, MG11).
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

  return {mount,unmount,isActive:()=>!!ctx,update,render,pickTarget,pickZone,pointerToWorkPlane};
})();
