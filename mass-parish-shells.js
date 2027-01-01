'use strict';

// Hybrid real-church 3D shell renderer:
// 1) Builds an instant offline procedural shell from ADCT_PARISHES polygon + arch specs,
// 2) Progressively upgrades to multi-node assets/parishes/glb/<slug>.glb over HTTP/HTTPS,
// 3) Supports Cutaway vs Full Exterior view toggle, per-wall fading, and local .glb preview.
const RealParishShells=(()=>{
  let activeParish=null;
  let activeSpace=null;
  let viewMode='cutaway';
  let rootGroup=null;
  let pewGroup=null;
  let realSeats=[];
  let realWalls=[];
  let modelSource='none';
  let loadEpoch=0;
  let statusListeners=[];
  let currentTexQuality='medium';
  const glbCache=new Map();
  const sharedTexCache=new Map();
  // The textures a material came with. Kept beside it, not in its userData: three.js copies that as JSON when a material
  // is cloned (for glowing or faded surfaces), which would leave broken textures in the copy.
  const originalTextures=new WeakMap();
  const bySlug=new Map((typeof ADCT_PARISHES!=='undefined'?ADCT_PARISHES:[]).map(p=>[p.slug,p]));

  function resolveTexQuality(profile){
    if(typeof profile==='string')return ['flat','medium','high'].includes(profile)?profile:'medium';
    if(!profile||!profile.textures)return 'flat';
    return ((profile.rank||0)>=2||profile.normalMaps)?'high':'medium';
  }

  function loadSharedTexture(file,isSRGB=true){
    if(!file||typeof window==='undefined'||!/^https?:$/i.test(window.location.protocol))return null;
    if(typeof THREE==='undefined')return null;
    const key=file+':'+(isSRGB?1:0);
    if(sharedTexCache.has(key))return sharedTexCache.get(key);
    const img=new Image();
    const tex=new THREE.Texture(img);
    tex.flipY=false;
    tex.wrapS=THREE.RepeatWrapping;
    tex.wrapT=THREE.RepeatWrapping;
    tex.encoding=isSRGB?THREE.sRGBEncoding:THREE.LinearEncoding;
    img.onload=()=>{
      tex.needsUpdate=true;
      if(typeof renderFrame==='function')renderFrame();
    };
    img.src='assets/parishes/textures/'+file;
    sharedTexCache.set(key,tex);
    return tex;
  }

  function materialTextureSpec(matName,parish){
    const wall=parish?.tex?.wall||'wall_stucco';
    const roof=parish?.tex?.roof||'roof_tiles';
    const seen=parish?.tex?.inside||{};  // finishes known from pictures of the inside; null is a plain colour
    const finish=(...keys)=>{const key=keys.find(k=>k in seen);return key?seen[key]:undefined;};
    const own={Mat_Inside:finish('wall'),Mat_SanctuaryWall:finish('sanctuaryWall','wall'),Mat_Floor:finish('floor')}[matName];
    if(own!==undefined)return own&&{base:own,normalScale:0.75};
    const map={
      Mat_Inside:{base:wall,normalScale:0.55},
      Mat_SanctuaryWall:{base:wall,normalScale:0.55},
      Mat_Walls:{base:wall,normalScale:0.8},
      Mat_Tower:{base:wall,normalScale:0.8},
      Mat_Trim:{base:wall,normalScale:0.55},
      Mat_Roof:{base:roof,normalScale:0.95},
      Mat_Foundation:{base:'foundation_stone',normalScale:0.9},
      Mat_Floor:{base:'floor_tile',normalScale:0.75},
      Mat_Glass:{base:'glass_leaded',normalScale:0.65},
      Mat_StainedGlass:{base:'stained_glass_default',normalScale:0.8},
      Mat_Entrance:{base:'wood_grain',normalScale:0.75}
    };
    return map[matName]||null;
  }

  function applyTextureQualityToMaterial(mat,quality,parish){
    if(!mat)return;
    if(!originalTextures.has(mat)){
      const spec=materialTextureSpec(mat.name,parish);
      if(spec){
        originalTextures.set(mat,{
          map:mat.map||loadSharedTexture(spec.base+'_diffuse.jpg',true),
          normalMap:mat.normalMap||loadSharedTexture(spec.base+'_normal.png',false),
          normalScale:spec.normalScale
        });
      }else if(mat.map||mat.normalMap){
        originalTextures.set(mat,{
          map:mat.map||null,
          normalMap:mat.normalMap||null,
          normalScale:mat.normalScale?mat.normalScale.x:1
        });
      }else return;
    }
    const orig=originalTextures.get(mat);
    const nextMap=quality==='flat'?null:orig.map;
    const nextNorm=quality==='high'?orig.normalMap:null;
    let changed=mat.map!==nextMap||mat.normalMap!==nextNorm;
    mat.map=nextMap;
    mat.normalMap=nextNorm;
    if(nextNorm&&typeof THREE!=='undefined'&&THREE.Vector2){
      const s=orig.normalScale??0.8;
      if(!mat.normalScale)mat.normalScale=new THREE.Vector2(s,s);
      else mat.normalScale.set(s,s);
    }
    if(changed)mat.needsUpdate=true;
  }

  function applyTextureQualityToGroup(group,quality=currentTexQuality,parish=activeParish){
    if(!group)return;
    group.traverse(obj=>{
      if(!obj.isMesh||!obj.material)return;
      // While a surface glows (mass-realism.js) or is faded, its own material waits in userData.
      const {glowBase,solidMaterial}=obj.userData;
      for(const m of new Set([].concat(obj.material,glowBase||[],solidMaterial||[])))applyTextureQualityToMaterial(m,quality,parish);
    });
  }

  function setTextureQuality(profileOrLevel){
    const next=resolveTexQuality(profileOrLevel);
    if(next===currentTexQuality&&!rootGroup)return;
    currentTexQuality=next;
    if(!rootGroup)return;
    applyTextureQualityToGroup(rootGroup,next,activeParish);
    if(typeof renderFrame==='function')renderFrame();
  }

  function notifyStatus(){
    for(const fn of statusListeners){
      try{fn(statusInfo());}catch{}
    }
  }

  function statusInfo(){
    return {
      slug:activeParish?.slug||null,
      parish:activeParish,
      space:activeSpace,
      viewMode,
      modelSource,
      seatCount:realSeats.length
    };
  }

  function clearWalls(){
    if(typeof fadingWalls!=='undefined'&&realWalls.length){
      const set=new Set(realWalls);
      for(let i=fadingWalls.length-1;i>=0;i--){
        if(set.has(fadingWalls[i].mesh))fadingWalls.splice(i,1);
      }
    }
    realWalls=[];
  }

  function registerWall(mesh){
    if(typeof markWall==='function')markWall(mesh);
    realWalls.push(mesh);
    return mesh;
  }

  function disposeGroup(group){
    if(!group)return;
    if(group.parent)group.parent.remove(group);
    group.traverse(obj=>{
      if(obj.geometry)obj.geometry.dispose();
      if(obj.material){
        for(const m of [].concat(obj.material))if(m&&typeof m.dispose==='function')m.dispose();
      }
    });
  }

  function makeMat(color,roughness=0.78,metalness=0.0,extra={}){
    return new THREE.MeshStandardMaterial({color,roughness,metalness,...extra});
  }

  function polygonShape(poly){
    const shape=new THREE.Shape();
    poly.forEach(([x,z],i)=>{
      if(i===0)shape.moveTo(x,-z);
      else shape.lineTo(x,-z);
    });
    shape.closePath();
    return shape;
  }

  // Surface of the raised sanctuary floor for each finish known from pictures of the church; anything else is sandstone.
  const DAIS_SURFACE={wood_grain:'wood',marble_vein:'marble',floor_tile:'stone'};

  function buildSanctuaryDais(space,parish=activeParish){
    const colour=parish?.colors?.sanctuary,seen=parish?.tex?.inside?.sanctuaryFloor;
    // A plain floor (a carpet) gets no surface finish, which is where colours are turned into light values. Without that
    // the renderer pales them, and a dark red carpet comes out pink.
    const plain=!!colour&&seen===null;
    const dais=new THREE.Group();
    dais.name='Real_SanctuaryDais';
    const d=Math.max(2.0,space.zStep-space.zBack);
    const w=Math.max(3.2,space.sancWidth);
    const gTop=new THREE.BoxGeometry(w,0.32,d);
    const mTop=makeMat(colour||'#c2a27a',0.72);
    const topMesh=new THREE.Mesh(gTop,mTop);
    topMesh.position.set(space.sancCenterX,0.16,space.zBack+d*0.5);
    topMesh.receiveShadow=true;
    if(typeof finishSurface==='function'&&seen!==null)finishSurface(topMesh,DAIS_SURFACE[seen]||'sandstone',mTop);
    dais.add(topMesh);

    const stepMesh=new THREE.Mesh(new THREE.BoxGeometry(w,0.16,0.38),makeMat(colour||'#c6b99e',0.76));
    if(plain)for(const mesh of [topMesh,stepMesh])mesh.material.color.convertSRGBToLinear();
    stepMesh.position.set(space.sancCenterX,0.08,space.zStep+0.19);
    stepMesh.receiveShadow=true;
    dais.add(stepMesh);
    return dais;
  }

  function addWallSegment(parent,x0,z0,x1,z1,yBot,yTop,thick,color,registerFade=true){
    const len=Math.hypot(x1-x0,z1-z0);
    const h=yTop-yBot;
    if(len<0.15||h<0.05)return null;
    const geom=new THREE.BoxGeometry(len,h,thick);
    const mat=makeMat(color,0.82);
    const m=new THREE.Mesh(geom,mat);
    m.position.set((x0+x1)*0.5,yBot+h*0.5,(z0+z1)*0.5);
    m.rotation.y=-Math.atan2(z1-z0,x1-x0);
    m.castShadow=true;
    m.receiveShadow=true;
    parent.add(m);
    if(registerFade)registerWall(m);
    return m;
  }

  function addTower(parent,parish,space){
    const s=parish.specs;
    if(!s.tower)return;
    const b=space.bounds;
    const eaveH=Math.max(4.0,s.eaveH||5.0);
    const tH=Math.max(eaveH+3.5,s.towerH||eaveH+6.0);
    let tx=space.naveCenterX,tz=b.zmax-1.8;
    // Left and right as seen from the street, facing the front.
    if(s.towerPos.endsWith('_left'))tx=Math.max(b.xmin+2.0,space.naveCenterX-space.sancUsableHalf*0.65);
    else if(s.towerPos.endsWith('_right'))tx=Math.min(b.xmax-2.0,space.naveCenterX+space.sancUsableHalf*0.65);
    if(s.towerPos==='ridge_center')tz=(b.zmin+b.zmax)*0.5;
    else if(s.towerPos.startsWith('rear_'))tz=b.zmin+2.4;

    if(s.towerShape==='bellcote'){
      const base=eaveH+1.2;
      const bz=s.towerPos==='ridge_center'?tz:s.towerPos.startsWith('rear_')?b.zmin+0.35:b.zmax-0.35;
      const body=new THREE.Mesh(new THREE.BoxGeometry(2.4,2.6,0.65),makeMat(s.wall,0.8));
      body.position.set(tx,base+1.3,bz);
      parent.add(body);
      const crossV=new THREE.Mesh(new THREE.BoxGeometry(0.14,1.3,0.14),makeMat('#d4af37',0.35,0.8));
      crossV.position.set(tx,base+3.2,bz);
      const crossH=new THREE.Mesh(new THREE.BoxGeometry(0.85,0.14,0.14),makeMat('#d4af37',0.35,0.8));
      crossH.position.set(tx,base+3.45,bz);
      parent.add(crossV,crossH);
      return;
    }

    const twin=s.towerPos==='front_twin'?twinTowers(space):null;
    if(twin)twin.x.forEach(x=>addOneTower(parent,s,twin.width,tH,x,b.zmax-twin.width*0.5));
    else addOneTower(parent,s,Math.min(4.8,Math.max(3.0,b.width*0.24)),tH,tx,tz);
  }

  // A pair closing the two front corners, or null where the front is too narrow for two with some gable between them.
  function twinTowers(space){
    const spans=RealParishSpace.horizontalSpans(space.polygon,space.bounds.zmax-0.5);
    if(!spans.length)return null;
    const left=spans[0][0],right=spans[spans.length-1][1];
    const width=Math.min(4.8,Math.max(3.0,space.bounds.width*0.24),(right-left-1.5)*0.5);
    return width>=2.4?{width,x:[left+width*0.5,right-width*0.5]}:null;
  }

  function addOneTower(parent,s,tw,tH,tx,tz){
    const body=new THREE.Mesh(new THREE.BoxGeometry(tw,tH,tw),makeMat(s.wall,0.8));
    body.position.set(tx,tH*0.5,tz);
    body.castShadow=true;
    parent.add(body);
    if(s.towerShape!=='square_crenellated'){
      const capH=s.towerShape==='spire_fleche'||s.towerShape==='octagonal_spire'?4.5:Math.max(2.0,tw*0.65);
      const cone=new THREE.Mesh(new THREE.ConeGeometry(tw*0.72,capH,{octagonal_spire:8,round_conical:16}[s.towerShape]||4),makeMat(s.roof,0.68));
      cone.position.set(tx,tH+capH*0.5,tz);
      cone.rotation.y=Math.PI/4;
      cone.castShadow=true;
      parent.add(cone);
      const crossV=new THREE.Mesh(new THREE.BoxGeometry(0.14,1.5,0.14),makeMat('#d4af37',0.35,0.8));
      crossV.position.set(tx,tH+capH+0.7,tz);
      const crossH=new THREE.Mesh(new THREE.BoxGeometry(0.9,0.14,0.14),makeMat('#d4af37',0.35,0.8));
      crossH.position.set(tx,tH+capH+0.95,tz);
      parent.add(crossV,crossH);
    }
  }

  function buildProceduralShell(parish,space){
    const shell=new THREE.Group();
    shell.name='Real_ProceduralShell';
    const s=parish.specs;
    const c=parish.colors||{};
    const poly=parish.polygon;
    const shape=polygonShape(poly);

    // Foundation plinth below floor Y=0
    const plinthGeom=new THREE.ExtrudeGeometry(shape,{depth:0.45,bevelEnabled:false});
    const plinthMesh=new THREE.Mesh(plinthGeom,makeMat('#3c3e42',0.86));
    plinthMesh.rotation.x=-Math.PI/2;
    plinthMesh.position.y=-0.45;
    plinthMesh.receiveShadow=true;
    shell.add(plinthMesh);

    // Interior floor at Y=0.005
    const floorGeom=new THREE.ShapeGeometry(shape);
    const floorMat=makeMat(c.floor||'#d2c7b4',0.72);
    const floorMesh=new THREE.Mesh(floorGeom,floorMat);
    floorMesh.rotation.x=-Math.PI/2;
    floorMesh.position.y=0.005;
    floorMesh.receiveShadow=true;
    if(typeof finishSurface==='function')finishSurface(floorMesh,'stone',floorMat);
    shell.add(floorMesh);

    shell.add(buildSanctuaryDais(space));

    const cutGroup=new THREE.Group();
    cutGroup.name='Procedural_Cutaway';
    const extGroup=new THREE.Group();
    extGroup.name='Procedural_Exterior';

    const eaveH=Math.max(3.6,s.eaveH||5.0);
    const ridgeH=Math.max(eaveH+1.2,s.ridgeH||eaveH+3.0);
    const cutLowH=Math.max(1.75,eaveH*0.36);
    const thick=0.28;

    for(let i=0;i<poly.length;i++){
      const [x0,z0]=poly[i];
      const [x1,z1]=poly[(i+1)%poly.length];
      const segLen=Math.hypot(x1-x0,z1-z0);
      if(segLen<0.25)continue;
      const mx=(x0+x1)*0.5,mz=(z0+z1)*0.5;
      const isBack=mz<=space.zStep+0.35;
      const hCut=isBack?eaveH:cutLowH;

      const isFrontDoorEdge=mz>space.zFront-1.2&&Math.abs(z1-z0)<Math.abs(x1-x0)*0.7&&
        Math.min(x0,x1)<space.naveCenterX-0.5&&Math.max(x0,x1)>space.naveCenterX+0.5;
      if(isFrontDoorEdge){
        const tMid=(space.naveCenterX-x0)/((x1-x0)||1e-6);
        const doorHalf=Math.min(1.35,segLen*0.28);
        const tA=Math.max(0.05,tMid-doorHalf/segLen);
        const tB=Math.min(0.95,tMid+doorHalf/segLen);
        const ax=x0+(x1-x0)*tA,az=z0+(z1-z0)*tA;
        const bx=x0+(x1-x0)*tB,bz=z0+(z1-z0)*tB;
        addWallSegment(cutGroup,x0,z0,ax,az,0,hCut,thick,s.wall);
        addWallSegment(cutGroup,bx,bz,x1,z1,0,hCut,thick,s.wall);
        addWallSegment(extGroup,x0,z0,ax,az,0,eaveH,thick,s.wall);
        addWallSegment(extGroup,bx,bz,x1,z1,0,eaveH,thick,s.wall);
        addWallSegment(extGroup,ax,az,bx,bz,2.85,eaveH,thick,s.wall);
      }else{
        addWallSegment(cutGroup,x0,z0,x1,z1,0,hCut,thick,s.wall);
        addWallSegment(extGroup,x0,z0,x1,z1,0,eaveH,thick,s.wall);
      }
    }

    // Sanctuary back stained glass accent
    const glassMat=makeMat(c.glass||'#3a7bc8',0.25,0.0,{transparent:true,opacity:0.88});
    const glass=new THREE.Mesh(new THREE.BoxGeometry(Math.min(2.8,space.sancWidth*0.42),Math.min(2.6,eaveH*0.52),0.14),glassMat);
    glass.position.set(space.sancCenterX,Math.min(3.1,eaveH*0.58),space.zBack+0.05);
    if(typeof markGlow==='function')markGlow(glass,'window');
    cutGroup.add(glass);

    // Pitched/hip roof cap for exterior mode
    const b=space.bounds;
    const roofRise=Math.max(1.2,ridgeH-eaveH);
    const roofOver=0.35;
    if(s.roofType==='hip'||s.roofType==='octagonal_dome'){
      const cone=new THREE.Mesh(new THREE.ConeGeometry(Math.max(b.width,b.length)*0.66,roofRise,4),makeMat(s.roof,0.68));
      cone.position.set((b.xmin+b.xmax)*0.5,eaveH+roofRise*0.5,(b.zmin+b.zmax)*0.5);
      cone.rotation.y=Math.PI/4;
      cone.scale.set(b.width/Math.max(1,b.length),1,1);
      registerWall(cone);
      extGroup.add(cone);
    }else{
      const slopeHalf=b.width*0.5+roofOver;
      const slopeLen=Math.hypot(slopeHalf,roofRise);
      const tilt=Math.atan2(roofRise,slopeHalf);
      const cx=(b.xmin+b.xmax)*0.5,cz=(b.zmin+b.zmax)*0.5;
      for(const side of [-1,1]){
        const slab=new THREE.Mesh(new THREE.BoxGeometry(slopeLen,0.20,b.length+roofOver*2),makeMat(s.roof,0.68));
        slab.position.set(cx+side*slopeHalf*0.5,eaveH+roofRise*0.5,cz);
        slab.rotation.z=-side*tilt;
        slab.castShadow=true;
        registerWall(slab);
        extGroup.add(slab);
      }
      // Gable end triangles
      const gableShape=new THREE.Shape();
      gableShape.moveTo(-b.width*0.5,eaveH);
      gableShape.lineTo(b.width*0.5,eaveH);
      gableShape.lineTo(0,eaveH+roofRise);
      gableShape.closePath();
      const gableGeom=new THREE.ExtrudeGeometry(gableShape,{depth:0.24,bevelEnabled:false});
      for(const gz of [b.zmin-0.02,b.zmax-0.22]){
        const gm=new THREE.Mesh(gableGeom,makeMat(s.wall,0.82));
        gm.position.set(cx,0,gz);
        registerWall(gm);
        extGroup.add(gm);
      }
    }

    if(s.porch&&!(s.tower&&s.towerPos==='front_center')){
      const porch=new THREE.Mesh(new THREE.BoxGeometry(Math.min(4.8,space.sancWidth*0.65),Math.min(3.2,eaveH*0.65),2.2),makeMat(s.wall,0.82));
      porch.position.set(space.naveCenterX,Math.min(1.6,eaveH*0.32),b.zmax+1.0);
      registerWall(porch);
      extGroup.add(porch);
    }
    addTower(extGroup,parish,space);

    shell.add(cutGroup,extGroup);
    shell.userData={cutGroup,extGroup};
    applyViewModeToGroup(shell,viewMode);
    return shell;
  }

  function applyViewModeToGroup(group,mode){
    if(!group)return;
    const isExt=mode==='exterior';
    if(group.userData?.cutGroup&&group.userData?.extGroup){
      group.userData.cutGroup.visible=!isExt;
      group.userData.extGroup.visible=isExt;
      return;
    }
    group.traverse(obj=>{
      if(!obj.name)return;
      if(obj.name==='Cutaway_Floor'||obj.name==='Real_SanctuaryDais')obj.visible=true;
      else if(obj.name==='Cutaway_StainedGlass')obj.visible=true;
      else if(obj.name.startsWith('Cutaway_'))obj.visible=!isExt;
      else if(obj.name.startsWith('Exterior_'))obj.visible=isExt;
    });
  }

  function cloneGlbScene(sourceScene){
    const cloned=sourceScene.clone(true);
    cloned.traverse(obj=>{
      if(obj.isMesh){
        if(obj.geometry)obj.geometry=obj.geometry.clone();
        if(obj.material){
          const cloneMat=m=>{
            const c=m.clone();
            c.userData=Object.assign({},m.userData);
            return c;
          };
          obj.material=Array.isArray(obj.material)?obj.material.map(cloneMat):cloneMat(obj.material);
        }
      }
    });
    return cloned;
  }

  function mountGlbScene(glbScene,space,parish=activeParish){
    const wrapper=new THREE.Group();
    wrapper.name='Real_GlbShell';
    const cloned=cloneGlbScene(glbScene);
    wrapper.add(cloned);
    wrapper.add(buildSanctuaryDais(space));
    clearWalls();
    cloned.traverse(obj=>{
      if(!obj.isMesh)return;
      const n=obj.name||'';
      if(n.includes('_Wall_')||n==='Exterior_Roof'){
        registerWall(obj);
      }
      if(n==='Cutaway_StainedGlass'||obj.userData.gltfMaterial==='Mat_StainedGlass'){
        if(typeof markGlow==='function')markGlow(obj,'window');
      }
    });
    applyTextureQualityToGroup(cloned,currentTexQuality,parish);
    applyViewModeToGroup(wrapper,viewMode);
    return wrapper;
  }

  function tryLoadGlb(parish,space,epoch){
    if(typeof window==='undefined'||!/^https?:$/i.test(window.location.protocol))return;
    if(typeof THREE==='undefined'||!THREE.GLTFLoader)return;

    const finishMount=rawScene=>{
      if(epoch!==loadEpoch||!activeParish||activeParish.slug!==parish.slug)return;
      const glbWrapper=mountGlbScene(rawScene,space);
      if(rootGroup)disposeGroup(rootGroup);
      rootGroup=glbWrapper;
      if(typeof scene!=='undefined'&&scene)scene.add(rootGroup);
      modelSource='glb';
      if(typeof SceneRealism!=='undefined')SceneRealism.refresh({probe:true});
      if(typeof renderFrame==='function')renderFrame();
      notifyStatus();
    };

    if(glbCache.has(parish.slug)){
      finishMount(glbCache.get(parish.slug));
      return;
    }

    const loader=new THREE.GLTFLoader();
    loader.load(parish.glb,gltf=>{
      glbCache.set(parish.slug,gltf.scene);
      finishMount(gltf.scene);
    },undefined,()=>{
      // Offline or missing file: retain procedural shell silently.
    });
  }

  function rebuildPews(naveStyle='aisles'){
    if(pewGroup){disposeGroup(pewGroup);pewGroup=null;}
    realSeats=[];
    if(!activeParish||!activeSpace||typeof scene==='undefined'||!scene)return [];
    const {pews,seats}=RealParishSpace.generatePews(activeSpace,naveStyle);
    realSeats=seats;
    pewGroup=new THREE.Group();
    pewGroup.name='Real_Pews';
    const woodHex=activeParish.colors?.wood||'#8f6842';
    const woodBackHex=activeParish.colors?.wood||'#9f784e';
    const seatMat=makeMat(woodHex,0.72);
    const backMat=makeMat(woodBackHex,0.72);
    for(const pew of pews){
      const seat=new THREE.Mesh(new THREE.BoxGeometry(pew.width,0.10,0.38),seatMat);
      seat.position.set(pew.x,0.48,pew.z);
      seat.castShadow=true;seat.receiveShadow=true;
      if(typeof finishSurface==='function')finishSurface(seat,'wood',seatMat);
      const back=new THREE.Mesh(new THREE.BoxGeometry(pew.width,0.46,0.08),backMat);
      back.position.set(pew.x,0.71,pew.z+0.18);
      back.castShadow=true;back.receiveShadow=true;
      pewGroup.add(seat,back);
    }
    if(typeof joinBoxes==='function')joinBoxes(pewGroup);
    scene.add(pewGroup);
    return realSeats;
  }

  function select(slug,mode){
    if(mode==='cutaway'||mode==='exterior')viewMode=mode;
    const parish=bySlug.get(slug);
    if(!parish)throw new Error('Unknown ADCT parish: '+slug);
    loadEpoch++;
    const epoch=loadEpoch;
    clearWalls();
    if(rootGroup){disposeGroup(rootGroup);rootGroup=null;}
    if(pewGroup){disposeGroup(pewGroup);pewGroup=null;}
    activeParish=parish;
    activeSpace=RealParishSpace.create(parish);
    if(typeof scene!=='undefined'&&scene){
      rootGroup=buildProceduralShell(parish,activeSpace);
      scene.add(rootGroup);
      modelSource='procedural';
      rebuildPews(typeof naveStyle!=='undefined'?naveStyle:'aisles');
      tryLoadGlb(parish,activeSpace,epoch);
    }
    notifyStatus();
    return activeSpace;
  }

  function setViewMode(mode){
    viewMode=mode==='exterior'?'exterior':'cutaway';
    if(rootGroup)applyViewModeToGroup(rootGroup,viewMode);
    if(typeof fadingWalls!=='undefined')fadingWalls.forEach(w=>{w.box=null;});
    if(typeof SceneRealism!=='undefined')SceneRealism.refresh({probe:true});
    if(typeof renderFrame==='function')renderFrame();
    notifyStatus();
  }

  async function loadLocalGlb(file){
    if(!file)return;
    if(typeof THREE==='undefined'||!THREE.GLTFLoader)throw new Error('GLB loader is unavailable.');
    const buf=await file.arrayBuffer();
    const loader=new THREE.GLTFLoader();
    await new Promise((resolve,reject)=>{
      loader.parse(buf,file.name,gltf=>{
        const box=new THREE.Box3().setFromObject(gltf.scene);
        const center=box.getCenter(new THREE.Vector3());
        gltf.scene.position.set(-center.x,-box.min.y,-center.z);
        clearWalls();
        if(rootGroup)disposeGroup(rootGroup);
        const wrapper=new THREE.Group();
        wrapper.name='Real_LocalGlb';
        wrapper.add(gltf.scene);
        if(activeSpace)wrapper.add(buildSanctuaryDais(activeSpace));
        gltf.scene.traverse(obj=>{
          if(obj.isMesh){
            obj.material=Array.isArray(obj.material)?obj.material.map(m=>m.clone()):obj.material.clone();
            registerWall(obj);
          }
        });
        applyTextureQualityToGroup(gltf.scene,currentTexQuality,activeParish);
        rootGroup=wrapper;
        if(typeof scene!=='undefined'&&scene)scene.add(rootGroup);
        modelSource='local-glb';
        if(typeof SceneRealism!=='undefined')SceneRealism.refresh({probe:true});
        if(typeof renderFrame==='function')renderFrame();
        notifyStatus();
        resolve();
      },reject);
    });
  }

  function clear(){
    loadEpoch++;
    clearWalls();
    if(rootGroup){disposeGroup(rootGroup);rootGroup=null;}
    if(pewGroup){disposeGroup(pewGroup);pewGroup=null;}
    activeParish=null;
    activeSpace=null;
    realSeats=[];
    modelSource='none';
    notifyStatus();
  }

  return {
    list:()=>typeof ADCT_PARISHES!=='undefined'?ADCT_PARISHES:[],
    get:slug=>bySlug.get(slug)||null,
    active:()=>activeParish,
    space:()=>activeSpace,
    viewMode:()=>viewMode,
    textureQuality:()=>currentTexQuality,
    modelSource:()=>modelSource,
    seats:()=>realSeats,
    statusInfo,
    onStatus:fn=>{statusListeners.push(fn);},
    select,
    setViewMode,
    setTextureQuality,
    rebuildPews,
    loadLocalGlb,
    clear
  };
})();
