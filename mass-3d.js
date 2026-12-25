'use strict';

const $=id=>document.getElementById(id);
let cur3d=0, progress3d=0, playing3d=false, scenario;
let scene, camera3d, renderer, controls, cameraMode='overview', followPosition=null;
const figures={}, objects={}, congregation=[], smokeParticles=[];
const sceneLabels=[];
const materials=new Map();
// Servers are often of different ages; candle-bearers are drawn as younger children.
// Relative figure heights: the Priest and Deacon are full-grown adults, servers vary in age.
const SERVER_HEIGHTS={P:1.1,D:1.06,S:.95,X:1,C1:.84,C2:.86,T:.92,MB:.95,CB:.93,K:.86,SP:1,BP:.84,GP:.8,FD:1.02,FM:.9};
// Altar servers and the Bishop's bearers share the server's alb (or cassock and surplice).
const ALB_ROLES=[...SERVER_ROLES,...BEARER_ROLES];
const groundAt=p=>{const y=layoutPoint(p)[1];return y<295?.32:y<310?.32*(310-y)/15:0;};
const genericWorld=(p,height=0)=>new THREE.Vector3((p[0]-500)*SCALE,groundAt(p)+height,(p[1]-440)*SCALE);
// The place in the scene for a point of the reference plan. Figures on the move use walkSpot (mass-walks.js) instead.
const world=(p,height=0)=>{
  const [x,z]=floorAt(p);
  return new THREE.Vector3(x,groundAt(p)+height,z);
};
// The same for metres on the floor, [x,z], and for something whose place is already given in the chosen layout.
const onFloor=(spot,height=0)=>new THREE.Vector3(spot[0],floorHeight(spot)+height,spot[1]);
const laidOut=(q,height=0)=>onFloor(fixtureFloor(q),height);
const material=color=>{
  if(!materials.has(color))materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.78}));
  return materials.get(color);
};

function mesh(geometry,color,parent,x=0,y=0,z=0,shadow=true,surface=null){
  const m=new THREE.Mesh(geometry,material(color));
  m.position.set(x,y,z);
  m.castShadow=shadow;
  m.receiveShadow=true;
  parent.add(m);
  if(surface)finishSurface(m,surface);
  return m;
}
function box(parent,x,y,z,w,h,d,color,shadow=true,surface=null){
  return mesh(new THREE.BoxGeometry(w,h,d),color,parent,x,y,z,shadow,surface);
}
function sphere(parent,x,y,z,r,color,shadow=true){
  return mesh(new THREE.SphereGeometry(r,10,8),color,parent,x,y,z,shadow);
}
function cylinder(parent,x,y,z,top,bottom,height,color,surface=null){
  return mesh(new THREE.CylinderGeometry(top,bottom,height,12),color,parent,x,y,z,true,surface);
}
// Boxes that keep still together and look alike are drawn as one mesh: a browser spends far longer
// starting each draw than on the few triangles in it. Boxes tagged with anything beyond a surface or a
// glow (walls that fade, for example) are left alone, as is a lone box.
const JOINABLE=new Set(['surfaceType','glow','parishBase']);
function joinGeometry(parts,root,geometry=new THREE.BufferGeometry()){
  const position=[],normal=[],uv=[],index=[],point=new THREE.Vector3(),turn=new THREE.Matrix3();
  geometry.dispose(); // frees the old copy on the graphics card when the boxes are joined again
  for(const part of parts){
    part.updateMatrix();
    const place=part.matrix.clone(),{attributes:a,index:order}=part.geometry,first=position.length/3;
    for(let node=part.parent;node&&node!==root;node=node.parent){node.updateMatrix();place.premultiply(node.matrix);}
    turn.getNormalMatrix(place);
    for(let i=0;i<a.position.count;i++){
      point.fromBufferAttribute(a.position,i).applyMatrix4(place);position.push(point.x,point.y,point.z);
      point.fromBufferAttribute(a.normal,i).applyMatrix3(turn).normalize();normal.push(point.x,point.y,point.z);
      uv.push(a.uv.getX(i),a.uv.getY(i));
    }
    for(let i=0;i<order.count;i++)index.push(first+order.getX(i));
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normal,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();geometry.computeBoundingBox();
  // The boxes' texture coordinates are already laid out for their surface (see ChurchMaterials.mapGeometry).
  geometry.userData.surfaceUV=true;
  return geometry;
}
function joinBoxes(root,boxes=null){
  const alike=new Map();
  if(!boxes){boxes=[];root.traverse(o=>{if(o.isMesh)boxes.push(o);});}
  for(const o of boxes){
    if(o.geometry.type!=='BoxGeometry'||o.children.length||Object.keys(o.userData).some(k=>!JOINABLE.has(k)))continue;
    const base=ChurchMaterials.bases.get(o)||o.material;
    const key=[base.uuid,o.userData.surfaceType,o.userData.glow,o.castShadow,o.receiveShadow].join();
    if(!alike.has(key))alike.set(key,{base,parts:[]});
    alike.get(key).parts.push(o);
  }
  const joined=[];
  for(const {base,parts} of alike.values()){
    if(parts.length<2)continue;
    const [{userData:{surfaceType,glow},castShadow,receiveShadow}]=parts;
    const m=new THREE.Mesh(joinGeometry(parts,root),base);
    m.castShadow=castShadow;m.receiveShadow=receiveShadow;
    if(glow)markGlow(m,glow);
    if(surfaceType)finishSurface(m,surfaceType,base);
    for(const part of parts){part.parent.remove(part);part.geometry.dispose();}
    root.add(m);joined.push({mesh:m,parts});
  }
  return joined;
}
// Everything inside a hidden figure or put-away object can wait: three.js would otherwise still work out
// where each hidden bone and part is, every frame. They are placed again in the frame they reappear.
function restWhenHidden(root){
  root.updateMatrixWorld=function(force){
    if(this.visible)THREE.Object3D.prototype.updateMatrixWorld.call(this,force);
  };
  return root;
}
// Tags a light source (flame, lamp, star or window glass) so Ultra and above can make it glow.
function markGlow(object,kind){
  object.userData.glow=kind;
  return object;
}
function label(text,position){
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  ctx.font='28px sans-serif';
  canvas.width=Math.ceil(ctx.measureText(text).width+30);canvas.height=56;
  ctx.fillStyle='rgba(30,39,43,.85)';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#fff4d8';
  ctx.textAlign='center';ctx.font='28px sans-serif';
  ctx.fillText(text,canvas.width/2,38);
  const texture=new THREE.CanvasTexture(canvas);
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:false,transparent:true}));
  sprite.scale.set(canvas.width*.006,canvas.height*.006,1);
  sprite.position.copy(position);
  sprite.renderOrder=5;
  sceneLabels.push(sprite);
  return sprite;
}

function makeFigureLegacy(color,skin,role){
  const root=new THREE.Group();
  const torso=new THREE.Group();
  torso.position.y=.68;
  root.add(torso);
  const cleric=role==='P'||role==='D'||ALB_ROLES.includes(role);
  const body=mesh(new THREE.CylinderGeometry(cleric?.22:.19,role==='P'?.4:cleric?.36:.23,role==='P'?1.4:.82,12),color,torso,0,role==='P'?.14:.4,0,Boolean(role));
  if(role==='P'){
    box(torso,0,.15,.285,.055,1.2,.022,'#d7b565');
    box(torso,0,.58,.24,.27,.04,.025,'#d7b565');
  }
  if(role==='D'){
    const stole=box(torso,0,.4,.245,.055,.78,.018,'#e5ca83');
    stole.rotation.z=-.55;
    // The alb reaches the ankles below the knee-length dalmatic.
    mesh(new THREE.CylinderGeometry(.3,.36,.6,12),'#f4f1e8',torso,0,-.27,0,true);
  }
  let cope=null,veil=null;
  if(role==='P'||role==='D'){
    // Cope (open at the front, with gold orphreys and morse) and humeral veil, for Exposition (HCWEOM 92).
    cope=new THREE.Group();
    const gap=.42;
    const cape=new THREE.Mesh(new THREE.CylinderGeometry(.27,.45,1.42,16,1,true,gap,Math.PI*2-gap*2),material('#f6f2e6'));
    cape.position.y=.12;cape.castShadow=true;cope.add(cape);
    for(const side of [-1,1]){
      const band=box(cope,side*.18,.12,.37,.06,1.4,.02,'#d7b565',false,'gold');
      band.rotation.x=-.12;band.rotation.z=side*-.1;
    }
    box(cope,0,.72,.25,.32,.2,.04,'#d7b565',false,'gold');
    box(cope,0,.66,.29,.09,.07,.02,'#b8923e',false,'gold');
    cope.visible=false;torso.add(cope);
    veil=new THREE.Group();
    box(veil,0,.62,0,.78,.08,.56,'#fbf8ef',false);
    for(const side of [-1,1])box(veil,side*.36,.42,.08,.1,.42,.42,'#fbf8ef',false);
    box(veil,0,.6,.29,.06,.06,.02,'#d7b565',false,'gold');
    veil.visible=false;torso.add(veil);
  }
  const head=new THREE.Group();
  torso.add(head);
  sphere(head,0,1.02,0,.18,skin,Boolean(role));
  if(!ALB_ROLES.includes(role))sphere(head,0,1.105,-.015,.15,'#4b3628',false).scale.set(1,.45,1);
  for(const side of [-1,1]){
    sphere(head,side*.062,1.045,.155,.034,'#fbfaf5',false).scale.set(1,.8,.5);
    sphere(head,side*.062,1.045,.17,.019,'#2a2019',false);
  }
  const arms=[];
  for(const side of [-1,1]){
    const arm=new THREE.Group();
    arm.position.set(side*.245,.74,0);
    mesh(new THREE.CylinderGeometry(.075,.065,.5,8),color,arm,0,-.22,0,Boolean(role));
    sphere(arm,0,-.49,0,.075,skin,Boolean(role));
    torso.add(arm);arms.push(arm);
  }
  let handCandle=null,handPalm=null;
  if(!role||role==='C1'||role==='C2'){
    // Candlemas: a lighted candle in the right hand, kept upright while the arm is raised.
    handCandle=new THREE.Group();
    handCandle.position.set(0,-.5,.03);
    handCandle.rotation.x=1.15;
    mesh(new THREE.CylinderGeometry(.026,.026,.26,8),'#f7f1df',handCandle,0,.13,0,false);
    markGlow(sphere(handCandle,0,.3,0,.036,'#ffc84a',false),'flame').scale.set(1,1.6,1);
    handCandle.visible=false;
    arms[1].add(handCandle);
  }
  if(!role){
    // Palm Sunday: a green palm branch in the right hand.
    handPalm=new THREE.Group();
    handPalm.position.set(0,-.5,.03);
    handPalm.rotation.x=1.15;
    cylinder(handPalm,0,.18,0,.012,.014,.36,'#3d7137');
    mesh(new THREE.ConeGeometry(.07,.3,4),'#4e8a47',handPalm,0,.3,0,false).scale.set(1,1,.3);
    handPalm.visible=false;
    arms[1].add(handPalm);
  }
  const legs=[];
  for(const side of [-1,1]){
    const leg=new THREE.Group();
    leg.position.set(side*.115,.66,0);
    mesh(new THREE.CylinderGeometry(.065,.06,.57,8),cleric?'#e7e1d4':'#35434c',leg,0,-.27,0,Boolean(role));
    box(leg,0,-.56,.045,.13,.1,.24,'#322c26',Boolean(role));
    root.add(leg);legs.push(leg);
  }
  let cincture=null,pectoral=null,vimp=null,bishop=null;
  if(BEARER_ROLES.includes(role)){
    // The vimp: a long white veil over the shoulders, its ends covering the hands.
    vimp=new THREE.Group();
    box(vimp,0,.66,-.02,.6,.06,.4,'#fbf8ef',false);
    for(const side of [-1,1])box(vimp,side*.27,.4,.06,.08,.5,.3,'#fbf8ef',false);
    torso.add(vimp);
  }
  if(role==='P'){
    // The Bishop's zucchetto and pectoral cross, shown only when the Bishop presides.
    bishop=new THREE.Group();
    sphere(bishop,0,1.17,-.02,.12,'#7b2a6e',false).scale.set(1,.35,1);
    box(bishop,0,.44,.3,.03,.13,.02,'#d7b565',false,'gold');
    box(bishop,0,.47,.3,.09,.03,.02,'#d7b565',false,'gold');
    box(bishop,0,.6,.27,.012,.24,.012,'#d7b565',false);
    bishop.visible=false;torso.add(bishop);
  }
  if(ALB_ROLES.includes(role)){
    cincture=new THREE.Group();
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.3,.024,6,18),material('#ffffff'));
    ring.rotation.x=Math.PI/2;ring.position.set(0,.36,0);
    cincture.add(ring);
    for(const dx of [.03,.085])box(cincture,dx,.2,.3,.026,.3,.026,'#ffffff',false);
    torso.add(cincture);
    pectoral=new THREE.Group();
    box(pectoral,0,0,0,.035,.15,.02,'#d7b565',false);
    box(pectoral,0,.03,0,.1,.032,.02,'#d7b565',false);
    box(pectoral,0,.12,-.01,.2,.02,.02,'#d7b565',false);
    pectoral.position.set(0,.6,.275);
    torso.add(pectoral);
  }
  const name=role?label(ROLE_NAMES[role],new THREE.Vector3(0,2,0)):null;
  if(name)root.add(name);
  root.userData.role=role;
  scene.add(root);
  return {root,torso,body,head,arms,legs,label:name,cincture,pectoral,cope,veil,vimp,bishop,handCandle,handPalm};
}

function poseLegacy(figure,posture,action,phase,walking=false,orans=false){
  const {root,torso,arms,legs}=figure;
  const baseScale=root.userData.baseScale||1;
  root.scale.y=baseScale;
  torso.rotation.set(0,0,0);
  torso.position.set(0,.68,0);
  for(const arm of arms)arm.rotation.set(0,0,0);
  for(const leg of legs)leg.rotation.set(0,0,0);
  if(posture==='sit'){
    torso.position.y=.25;
    root.scale.y=baseScale*.84;
    legs.forEach(leg=>{leg.rotation.x=-1.25;});
  }else if(/genuflects/.test(action)){
    root.scale.y=baseScale*.72;
    torso.rotation.x=.12;
    legs.forEach((leg,i)=>{leg.rotation.x=i===0?.85:-.45;});
  }else if(posture==='kneel'||/kneels/.test(action)){
    root.scale.y=baseScale*.72;
    torso.position.y=.4;
    legs.forEach(leg=>{leg.rotation.x=.85;});
  }
  if(/bow|kisses/.test(action))torso.rotation.x=action.includes('slightly')?.22:.6;
  if(orans){
    arms[0].rotation.z=-.85;arms[1].rotation.z=.85;
    arms.forEach(arm=>arm.rotation.x=-.6);
  }else if(/raises|shows/.test(action)){
    arms.forEach(arm=>arm.rotation.x=-2.4);
  }else if(/extended over|pours|purifies|arranges|prepares|breaks|incenses/.test(action)){
    arms.forEach(arm=>arm.rotation.x=-1.1);
  }else if(/blesses|signs|Cross/.test(action)){
    arms[1].rotation.x=-1.2;arms[1].rotation.z=.2*Math.sin(phase*8);
  }else if(walking){
    legs[0].rotation.x=Math.sin(phase*9)*.35;
    legs[1].rotation.x=-legs[0].rotation.x;
    arms[0].rotation.x=-legs[0].rotation.x*.6;
    arms[1].rotation.x=-arms[0].rotation.x;
  }else{
    arms[0].rotation.z=-.18;arms[1].rotation.z=.18;
    arms.forEach(arm=>arm.rotation.x=-.4);
  }
}

let peopleLevel=null,peopleBuildLevel=null,peopleSerial=0;
function makeFigure(color,skin,role,level=peopleBuildLevel||peopleLevel||PeopleDetail.level()){
  const vest=role==='P'?'chasuble':role==='D'?'dalmatic':ALB_ROLES.includes(role)?'alb':'lay';
  const app=PeopleModels.appearance({seed:'scene-'+(peopleSerial++),role:role||'L',vest,colour:color});
  const figure=PeopleModels.createFigure({app,level,crowd:!role,castShadow:true});
  const name=role?label(ROLE_NAMES[role],new THREE.Vector3(0,2,0)):null;
  if(name)figure.root.add(name);
  figure.label=name;
  figure.root.userData.role=role;
  scene.add(restWhenHidden(figure.root));
  return figure;
}
function pose(figure,posture,action,phase,walking=false,orans=false,extra={}){
  PeopleModels.pose(figure,posture,action,phase,walking,orans,extra);
}

// Walls fade to see-through while they stand between the camera and what it looks at.
const fadingWalls=[];
function markWall(mesh){
  mesh.material=mesh.material.clone();
  mesh.material.transparent=true;
  fadingWalls.push({mesh,box:null});
  return mesh;
}
function isObjectVisible(obj){
  for(let cur=obj;cur;cur=cur.parent)if(!cur.visible)return false;
  return true;
}
function updateWallFade(dt=1/60,snap=false){
  if(!fadingWalls.length)return;
  const from=camera3d.position,to=controls.target;
  const length=from.distanceTo(to);
  const ray=new THREE.Ray(from.clone(),to.clone().sub(from).normalize());
  const hit=new THREE.Vector3();
  for(const wall of fadingWalls){
    if(!isObjectVisible(wall.mesh))continue;
    if(!wall.box)wall.box=new THREE.Box3().setFromObject(wall.mesh);
    const blocking=wall.box.containsPoint(from)||(!!ray.intersectBox(wall.box,hit)&&hit.distanceTo(from)<length-.05);
    const goal=blocking?.14:1,m=wall.mesh.material;
    if(m.opacity===goal)continue;
    const opacity=m.opacity+(goal-m.opacity)*(snap?1:1-Math.exp(-9*dt));
    m.opacity=Math.abs(goal-opacity)<.01?goal:opacity;
    m.depthWrite=m.opacity===1;
  }
}
const pewGroups=[];
let genericChurchGroup=null;
let parishExterior=null;
let naveStyle='aisles';
function setNaveStyle(style){
  naveStyle=style==='full'?'full':'aisles';
  const realActive=typeof RealParishShells!=='undefined'&&!!RealParishShells.active();
  pewGroups.forEach(g=>{g.visible=!realActive&&g.userData.nave===naveStyle;});
  if(realActive)RealParishShells.rebuildPews(naveStyle);
  if(typeof setPewLayout==='function')setPewLayout(naveStyle);
}
let crucifixGroup, cribGroup, fontGroup, funeralGroup, nicheGroup, corpusGroup, sanctuaryFloor, windowsGroup, tabernacleDoor, tabernacleBody=[], tabernacleMount=null, altarParts=[];
const ALTAR_SIZES={small:.8,standard:1,large:1.3};
function setAltarSize(size){
  const scale=(typeof RealParishShells!=='undefined'&&RealParishShells.space()?.altarScale)||1;
  const factor=(ALTAR_SIZES[size]||1)*scale;
  altarParts.forEach(part=>{
    part.scale.x=factor;part.scale.z=scale;
    const {front,z}=part.userData; // the cloth hangs down the front of the altar, however deep that is
    if(front)part.position.z=z+front*(scale-1);
  });
  altarFootprint=[factor,scale];
  if(walkSpace())refreshFurniture(); // in the parish churches the chairs and the bench keep clear of the altar
}
function setTabernacleStyle(style){
  if(!tabernacleMount)return;
  const mounting={projecting:'plinth',pillar:'pillar',ledge:'ledge',recessed:'recess'}[style]||'plinth';
  for(const [name,group] of Object.entries(tabernacleMount))group.visible=name===mounting;
  const back=mounting==='recess'?.75:0;
  tabernacleBody.forEach(o=>{o.position.z=o.userData.z-back;});
}
// A rod between two points (lamp chains, brackets and stand shafts).
function rod(parent,from,to,radius,color){
  const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),dir=b.clone().sub(a);
  const m=mesh(new THREE.CylinderGeometry(radius,radius,dir.length(),6),color,parent,0,0,0,false);
  m.position.copy(a).add(b).multiplyScalar(.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());
  return m;
}
// The lamp itself, centred on its glass; returns the heights of its top and bottom attachment points.
function lampHead(parent,style,lit,y){
  const g=new THREE.Group();g.position.y=y;parent.add(g);
  const glass=lit?'#df4735':'#5a2a26',glow=o=>lit?markGlow(o,'lamp'):o;
  if(style==='ornate'){
    const bowl=sphere(g,0,-.05,0,.2,'#c59a3f');bowl.scale.set(1,.55,1);
    glow(sphere(g,0,.05,0,.1,glass));
    cylinder(g,0,.06,0,.21,.21,.03,'#c59a3f','gold');
    for(let i=0;i<10;i++){const t=i/10*Math.PI*2;box(g,Math.cos(t)*.175,-.05,Math.sin(t)*.175,.025,.13,.025,'#e3bc62',false);}
    cylinder(g,0,-.19,0,.02,.06,.08,'#c59a3f','gold');
    sphere(g,0,-.25,0,.03,'#c59a3f',false);
    return {group:g,top:.08,bottom:-.28,spread:.19};
  }
  if(style==='modern'){
    glow(cylinder(g,0,0,0,.065,.065,.3,glass));
    cylinder(g,0,-.165,0,.085,.085,.03,'#8f9496','silver');
    cylinder(g,0,.158,0,.07,.07,.015,'#8f9496','silver');
    return {group:g,top:.17,bottom:-.18,spread:0};
  }
  if(style==='lantern'){
    glow(box(g,0,0,0,.14,.22,.14,glass,false));
    for(const dx of [-.085,.085])for(const dz of [-.085,.085])box(g,dx,0,dz,.022,.26,.022,'#2b2a28');
    box(g,0,-.14,0,.22,.03,.22,'#2b2a28');
    const roof=mesh(new THREE.ConeGeometry(.17,.12,4),'#2b2a28',g,0,.19,0);roof.rotation.y=Math.PI/4;
    sphere(g,0,.26,0,.025,'#2b2a28',false);
    return {group:g,top:.28,bottom:-.16,spread:0};
  }
  cylinder(g,0,-.1,0,.1,.05,.07,'#c59a3f','gold');
  glow(cylinder(g,0,0,0,.075,.07,.15,glass));
  cylinder(g,0,.085,0,.095,.095,.025,'#c59a3f','gold');
  sphere(g,0,-.155,0,.025,'#c59a3f',false);
  return {group:g,top:.09,bottom:-.17,spread:.095};
}
// Sanctuary lamp (GIRM 316; can. 940): hanging, on a wall bracket, on a floor stand or on the
// tabernacle's own mounting. It is unlit on Holy Thursday and Good Friday, when the tabernacle is empty.
let lampGroup=null,lampSeed=Math.floor(Math.random()*1e6);
function updateSanctuaryLamp(a=readAppearance()){
  if(typeof scene==='undefined'||!scene||!tabernacleMount)return;
  if(lampGroup){scene.remove(lampGroup);lampGroup.traverse(o=>{if(o.geometry)o.geometry.dispose();});}
  const style=lampStyleFor(a.lampStyle,lampSeed),mount=LAMP_MOUNTS.includes(a.lampMount)?a.lampMount:'hanging';
  const lit=!(scenario?.options?.holyThursday||scenario?.options?.goodFriday);
  lampGroup=new THREE.Group();lampGroup.name='Sanctuary lamp';
  let p=lampPlan(a);
  if(mount==='wall'){
    const wall=lampWall(p);p=wall.at;
    lampGroup.rotation.y=Math.atan2(wall.normal[0],wall.normal[1]);
  }
  lampGroup.position.copy(laidOut(p));
  const metal=lampMetal(style),head=lampHead(lampGroup,style,lit,0);
  if(mount==='tabernacle'){
    const back=tabernacleBody[0]?tabernacleBody[0].userData.z-tabernacleBody[0].position.z:0;
    lampGroup.position.z-=back;
    head.group.position.y=1.64-head.bottom;
    rod(lampGroup,[0,1.28,0],[0,1.66,0],.025,'#c59a3f');
  }else if(mount==='stand'){
    cylinder(lampGroup,0,.03,0,.18,.24,.06,metal);
    rod(lampGroup,[0,.06,0],[0,1.32,0],.025,metal);
    cylinder(lampGroup,0,1.33,0,.13,.06,.05,metal);
    head.group.position.y=1.36-head.bottom;
  }else if(mount==='wall'){
    box(lampGroup,0,2.35,.02,.16,.34,.04,metal);
    rod(lampGroup,[0,2.45,.02],[0,2.45,.6],.018,metal);
    rod(lampGroup,[0,2.2,.02],[0,2.45,.4],.014,metal);
    sphere(lampGroup,0,2.45,.6,.025,metal,false);
    head.group.position.set(0,2.2-head.top,.6);
    rod(lampGroup,[0,2.45,.6],[0,2.2,.6],.007,metal);
  }else{
    // Hanging well above head height, so it never troubles ministers or processional crosses.
    head.group.position.y=2.75;
    const top=2.75+head.top;
    if(head.spread){
      const apex=top+.45;
      for(let i=0;i<3;i++){const t=i/3*Math.PI*2;rod(lampGroup,[Math.cos(t)*head.spread,top,Math.sin(t)*head.spread],[0,apex,0],.006,metal);}
      rod(lampGroup,[0,apex,0],[0,6.2,0],.008,metal);
    }else rod(lampGroup,[0,top,0],[0,6.2,0],.008,metal);
    cylinder(lampGroup,0,6.2,0,.12,.06,.06,metal);
  }
  scene.add(lampGroup);
  if(typeof SceneRealism!=='undefined')SceneRealism.refresh();
}
function lampMetal(style){
  return {lantern:'#2b2a28',modern:'#8f9496'}[style]||'#b8913c';
}
// Optional chancel: an arch across the sanctuary front and side walls with doorways (see CHANCEL).
let chancelGroup=null;
function buildChancel(){
  chancelGroup=new THREE.Group();
  const wallColour='#c4b69d',trim='#a39172',z=y=>(y-440)*SCALE,x=px=>(px-500)*SCALE;
  const [left,right]=CHANCEL.walls.map(x),height=5.2,top=6.2,face=z(CHANCEL.face);
  const sideWall=(wx,span)=>{
    const parts=[[12,span[0],0,height],[span[1],CHANCEL.face,0,height],[span[0],span[1],2.5,height]];
    for(const [a,b,low,high] of parts.filter(([a,b])=>b>a)){
      markWall(box(chancelGroup,wx,(low+high)/2,(z(a)+z(b))/2,.24,high-low,(b-a)*SCALE,wallColour));
    }
    for(const y of span)box(chancelGroup,wx,1.25,z(y),.3,2.5,.08,trim,false);
    box(chancelGroup,wx,2.52,(z(span[0])+z(span[1]))/2,.3,.08,(span[1]-span[0])*SCALE,trim,false);
  };
  sideWall(left,CHANCEL.doors.left);
  sideWall(right,CHANCEL.doors.right);
  // Both front corners open to the nave: readers pass on the left, and the right side leads to the sacristy.
  const extrude=(points,colour)=>{
    const shape=new THREE.Shape(points.map(([u,v])=>new THREE.Vector2(u,v)));
    const geometry=new THREE.ExtrudeGeometry(shape,{depth:.3,bevelEnabled:false,curveSegments:1});
    return markWall(mesh(geometry,colour,chancelGroup,0,0,face-.15,true));
  };
  const outer=11.75;
  for(const side of [-1,1]){
    const door=(side<0?CHANCEL.archDoors.left:CHANCEL.archDoors.right).map(x).sort((a,b)=>Math.abs(b)-Math.abs(a));
    const inner=Math.abs(side<0?left:right)-.12;
    const near=Math.abs(door[1])>inner+.05?Math.abs(door[1]):inner;
    const points=[[outer,0],[Math.abs(door[0]),0],[Math.abs(door[0]),2.5],[near,2.5],...(near>inner?[[near,0],[inner,0]]:[]),[inner,top],[outer,top]];
    extrude(side<0?points.map(([u,v])=>[-u,v]).reverse():points,wallColour);
  }
  // Segmental arch header between the side walls.
  const span=Math.abs(left)-.12,spring=3.6,rise=1.6,arch=[];
  for(let i=0;i<=24;i++){const u=-span+2*span*i/24;arch.push([u,spring+rise*Math.sqrt(Math.max(0,1-(u/span)**2))]);}
  extrude([[-span,top],...arch,[span,top]].reverse(),wallColour);
  for(const side of [-1,1])box(chancelGroup,side*span,spring,face,.5,.18,.42,trim,false);
  chancelGroup.visible=false;
  scene.add(chancelGroup);
}
function setSanctuaryShape(shape){
  sanctuaryShape=shape==='chancel'?'chancel':'open';
  if(chancelGroup)chancelGroup.visible=sanctuaryShape==='chancel';
}
function buildCrucifix(){
  crucifixGroup=new THREE.Group();
  box(crucifixGroup,0,0,0,.16,1.8,.12,'#5e432d',true,'wood');
  box(crucifixGroup,0,.35,.02,1.1,.13,.16,'#5e432d',true,'wood');
  box(crucifixGroup,0,.9,.02,.2,.05,.13,'#d7b565',false);
  // The corpus: head with crown, outstretched arms, torso, loincloth and legs.
  corpusGroup=new THREE.Group();
  const ivory='#d9b982';
  box(corpusGroup,0,.1,.11,.2,.52,.07,ivory);
  box(corpusGroup,-.27,.34,.11,.42,.07,.06,ivory).rotation.z=.12;
  box(corpusGroup,.27,.34,.11,.42,.07,.06,ivory).rotation.z=-.12;
  sphere(corpusGroup,0,.5,.12,.095,ivory);
  sphere(corpusGroup,0,.55,.115,.085,'#5b4630',false).scale.set(1,.5,1);
  box(corpusGroup,0,-.2,.12,.26,.2,.09,'#f6f1e4');
  box(corpusGroup,0,.1,.145,.015,.4,.01,'#a98456',false);
  box(corpusGroup,-.04,-.5,.11,.08,.5,.06,ivory);
  box(corpusGroup,.04,-.5,.11,.08,.5,.06,ivory);
  crucifixGroup.add(corpusGroup);
  crucifixGroup.position.set(0,3.8,-10.49);
  scene.add(crucifixGroup);
  nicheGroup=new THREE.Group();
  box(nicheGroup,0,2.4,0,3.4,4.6,.04,'#8c7c62',false);
  for(const dx of [-1.85,1.85])box(nicheGroup,dx,2.4,.18,.32,4.8,.36,'#d8ccb4');
  box(nicheGroup,0,4.9,.18,4.05,.34,.4,'#d8ccb4');
  box(nicheGroup,0,.08,.18,3.4,.16,.36,'#cbbd9f',false);
  nicheGroup.position.set(0,0,-10.54);
  nicheGroup.visible=false;
  scene.add(nicheGroup);
}
function setCorpus(on){if(corpusGroup)corpusGroup.visible=on;}
const WINDOW_GLASS=['#b3262d','#2f5fa8','#e0b43a','#2e7d4f','#6a3d8f','#d9822b'];
const FLOOR_COLOURS={sandstone:'#c2a27a',terracotta:'#b5694a',slate:'#7a8288',marble:'#e5d7bc'};
// Back-wall windows: a fine leaded grid, stained glass, or plain glass (never a four-pane cross).
function setWindowStyle(style){
  if(windowsGroup){scene.remove(windowsGroup);windowsGroup.traverse(o=>{if(o.geometry)o.geometry.dispose();});}
  windowsGroup=new THREE.Group();
  const W=1.1,H=2.3;
  [-8,-4,4,8].forEach((x,n)=>{
    const win=new THREE.Group();
    win.position.set(x,3.1,-10.5);
    if(style==='plain')markGlow(box(win,0,0,0,W,H,.06,'#9fc3c8',false),'window');
    else if(style==='stained'){
      const cols=3,rows=7,pw=W/cols,ph=H/rows;
      for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
        const colour=r===3&&c===1?'#f4e6a8':WINDOW_GLASS[(r*2+c*3+n)%WINDOW_GLASS.length];
        markGlow(box(win,(c-1)*pw,(r-3)*ph,0,pw-.025,ph-.025,.06,colour,false),'window');
      }
    }else{
      const cols=4,rows=9;
      markGlow(box(win,0,0,0,W,H,.06,'#8fb4bb',false),'window');
      for(let c=1;c<cols;c++)box(win,(c/cols-.5)*W,0,.04,.022,H,.03,'#4f4b40',false);
      for(let r=1;r<rows;r++)box(win,0,(r/rows-.5)*H,.04,W,.022,.03,'#4f4b40',false);
    }
    box(win,0,H/2+.03,.04,W+.1,.07,.05,'#caa96e',false);
    box(win,0,-H/2-.03,.04,W+.1,.07,.05,'#caa96e',false);
    for(const dx of [-W/2-.03,W/2+.03])box(win,dx,0,.04,.07,H+.14,.05,'#caa96e',false);
    windowsGroup.add(win);
  });
  joinBoxes(windowsGroup);
  scene.add(windowsGroup);
  if(typeof SceneRealism!=='undefined')SceneRealism.refresh({probe:true});
}
function setSanctuaryFloor(name){
  if(!sanctuaryFloor)return;
  const kind=Object.hasOwn(FLOOR_COLOURS,name)?name:'sandstone';
  finishSurface(sanctuaryFloor,kind,material(FLOOR_COLOURS[kind]));
}
const APPEARANCE_DEFAULTS={corpus:'yes',windows:'stained',floor:'sandstone',vestment:'season',serverRobe:'#fbfbf6',cincture:'#ffffff',seniorCross:'yes',tabernacle:'behind',tabernacleStyle:'projecting',altarSize:'standard',nave:'aisles',sanctuary:'open',lampMount:'hanging',lampStyle:'auto',lampPlace:'tabernacle'};
const WALK_PACE_KEY='mass-walk-pace-v1';
function readAppearance(){
  const a={...APPEARANCE_DEFAULTS};
  for(const key of Object.keys(a))if($('app_'+key))a[key]=$('app_'+key).value;
  return a;
}
function recolour(figure,colour){
  if(figure)PeopleModels.recolour(figure,colour);
}
// Vesture for rites outside Mass: the minister in a white cope instead of the Mass vestments, or
// (recolour) simply in white, as for the alb and white stole of a baptism outside Mass. vesture.roles lets
// several ministers share the colour, as the Priest and Deacon in violet at a Funeral Mass or in red on Good Friday.
function dressForRite(vesture){
  for(const role of ['P','D']){
    const figure=figures[role];
    if(!figure?.cope)continue;
    const mine=vesture?.role===role||!!vesture?.roles?.includes(role);
    const dressed=mine&&!!vesture.cope;
    figure.cope.visible=dressed;
    if(!dressed)figure.veil.visible=false;
    if(mine&&(dressed||vesture.recolour))recolour(figure,vesture.colour);
  }
}
function applyAppearance(a){
  setCorpus(a.corpus!=='no');
  setWindowStyle(a.windows);
  setSanctuaryFloor(a.floor);
  setAltarSize(a.altarSize);
  setNaveStyle(a.nave);
  setSanctuaryShape(a.sanctuary);
  setTabernacleStyle(a.tabernacleStyle);
  if(a.tabernacle!=='custom'){
    churchLayout.tabernacle=({behind:[500,32],left:[137,32],right:[863,32]})[a.tabernacle]?.slice()||[500,32];
    if(a.tabernacle==='behind'&&Math.hypot(churchLayout.chair[0]-500,churchLayout.chair[1]-32)<100)churchLayout.chair=[320,65];
    refreshFurniture();
    if(featuresReady)refreshLayoutFields();
  }
  const day=vestmentDay(scenario?.options);
  const colour=a.vestment==='season'?day.hex:(VESTMENT_COLOURS[a.vestment]||VESTMENT_COLOURS.green).hex;
  recolour(figures.P,colour);
  recolour(figures.D,colour);
  dressForRite(scenario?.vesture);
  figures.P.bishop.visible=!!scenario?.options?.bishop;
  if(cribGroup)cribGroup.visible=!!scenario?.options?.nativity;
  if(fontGroup)fontGroup.visible=!!scenario?.options?.baptism;
  if(funeralGroup)funeralGroup.visible=!!scenario?.options?.funeral;
  const note=$('vestmentNote');
  if(note){
    const date=nextSunday(new Date()).toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long'}),sunday=liturgicalDay(nextSunday(new Date()));
    note.textContent='Next Sunday ('+date+'): '+sunday.name+', '+sunday.colourName.toLowerCase()+'. A weekday Mass follows today\u2019s season, and days such as Palm Sunday or Christmas have their own colour. '+
      'Simplified calendar; override for local feasts. Rose is optional.';
  }
  for(const role of ALB_ROLES){
    const figure=figures[role];
    recolour(figure,a.serverRobe);
    figure.cincture.visible=a.cincture!=='none';
    if(a.cincture!=='none')figure.cincture.setColour(a.cincture);
    figure.pectoral.visible=role==='S'&&a.seniorCross!=='no';
  }
  updateSanctuaryLamp(a);
  if(typeof refreshParishScene==='function')refreshParishScene();
  if(typeof SceneRealism!=='undefined')SceneRealism.refresh({probe:true});
}
// Moves the fixed crucifix (and its recess, if any) to the chosen place; 'none' hides it.
function placeCrucifix(id){
  if(!crucifixGroup)return;
  const place=(typeof CRUCIFIX_PLACES!=='undefined'&&CRUCIFIX_PLACES[id])||{x:0,face:[500,14]};
  crucifixGroup.visible=!!place.face;
  nicheGroup.visible=!!(place.face&&place.recess);
  if(!place.face)return;
  const x=laidOut(place.face).x;
  const realSpace=typeof RealParishShells!=='undefined'?RealParishShells.space():null;
  const backZ=realSpace?realSpace.zBack+(place.recess?.25:.21):(place.recess?-10.44:-10.49);
  crucifixGroup.position.set(x,place.recess?2.9:3.8,backZ);
  nicheGroup.position.set(x,0,realSpace?realSpace.zBack+.16:-10.54);
}

// The Christmas crib stands in the nave, outside the sanctuary (Book of Blessings 1544), facing the people.
function buildCrib(){
  cribGroup=new THREE.Group();
  const at=world(CRIB);
  cribGroup.position.set(at.x,0,at.z);
  box(cribGroup,0,.06,0,1.3,.12,.95,'#7b5a3a',true,'wood');
  box(cribGroup,0,.75,-.42,1.3,1.3,.08,'#8a6a45',true,'wood');
  for(const side of [-1,1]){
    box(cribGroup,side*.62,.75,-.05,.08,1.3,.08,'#6e5032',true,'wood');
    const roof=box(cribGroup,side*.34,1.5,-.12,.78,.07,.78,'#6b4a2c',true,'wood');
    roof.rotation.z=-side*.42;
  }
  box(cribGroup,0,1.2,-.36,.9,.04,.02,'#d9c48f',false);
  markGlow(sphere(cribGroup,0,1.68,-.1,.07,'#ffe17a',false),'star');
  box(cribGroup,0,.24,.08,.36,.16,.22,'#b58d4f',true,'wood');
  box(cribGroup,0,.33,.08,.3,.03,.18,'#e0c56a',false);
  sphere(cribGroup,0,.38,.08,.07,'#f1d3b5',false);
  const figure=(x,robe,mantle,kneel)=>{
    const h=kneel?.32:.5;
    cylinder(cribGroup,x,.12+h/2,0,.09,.16,h,robe);
    cylinder(cribGroup,x,.12+h*.7,-.02,.1,.13,h*.55,mantle);
    sphere(cribGroup,x,.2+h,0,.08,'#e2b892',false);
  };
  figure(-.38,'#e9e4d6','#3d64a8',true);
  figure(.38,'#8b6a43','#5c4a2f',false);
  cylinder(cribGroup,.52,.45,.05,.012,.012,.7,'#6e5032');
  cribGroup.visible=false;
  scene.add(anchorParishObject(cribGroup,CRIB));
}

// The baptismal font by the door, with the paschal candle beside it and a small table for the chrism,
// the white garment and the baptismal candle (OBP 25, 64). Shown only at a baptism.
function buildFont(){
  fontGroup=new THREE.Group();
  const origin=world(BAPTISM_PLACES.font);
  fontGroup.position.set(origin.x,0,origin.z);
  const local=besideFont; // the same distances as the walks and the objects use (mass-walks.js)
  cylinder(fontGroup,0,.05,0,.38,.42,.1,'#cfc6b4','stone');
  cylinder(fontGroup,0,.45,0,.16,.2,.7,'#d8d0bf','stone');
  cylinder(fontGroup,0,.88,0,.45,.3,.22,'#e2dacb','stone');
  cylinder(fontGroup,0,.98,0,.4,.4,.02,'#7fb2c9');
  const [cx,cz]=local(BAPTISM_PLACES.paschal);
  cylinder(fontGroup,cx,.06,cz,.16,.18,.12,'#b58d40','gold');
  cylinder(fontGroup,cx,.6,cz,.035,.035,1,'#b58d40','gold');
  cylinder(fontGroup,cx,1.1,cz,.07,.05,.04,'#b58d40','gold');
  cylinder(fontGroup,cx,1.42,cz,.05,.05,.6,'#fff6df');
  box(fontGroup,cx,1.48,cz+.051,.012,.16,.004,'#c0392b',false);
  box(fontGroup,cx,1.5,cz+.051,.1,.012,.004,'#c0392b',false);
  markGlow(sphere(fontGroup,cx,1.77,cz,.04,'#ffbf50',false),'flame');
  const [tx,tz]=local(BAPTISM_PLACES.table);
  box(fontGroup,tx,.92,tz,.6,.05,.4,'#ab8b60',true,'wood');
  box(fontGroup,tx,.45,tz,.08,.9,.3,'#80623e',true,'wood');
  box(fontGroup,tx,.95,tz,.56,.01,.36,'#fbf8ef',false);
  fontGroup.visible=false;
  scene.add(anchorParishObject(fontGroup,BAPTISM_PLACES.font));
}

// At a funeral the lighted paschal candle stands at the head of the coffin, before the altar (OCF 35),
// with the holy-water stand on the other side. Shown only at a funeral.
function buildFuneralStands(){
  funeralGroup=new THREE.Group();
  const origin=world(FUNERAL_PLACES.rest);
  funeralGroup.position.set(origin.x,0,origin.z);
  const [cx,cz]=besideCoffin(FUNERAL_PLACES.paschal); // the distances the walks and the objects use (mass-walks.js)
  cylinder(funeralGroup,cx,.06,cz,.16,.18,.12,'#b58d40','gold');
  cylinder(funeralGroup,cx,.6,cz,.035,.035,1,'#b58d40','gold');
  cylinder(funeralGroup,cx,1.1,cz,.07,.05,.04,'#b58d40','gold');
  cylinder(funeralGroup,cx,1.42,cz,.05,.05,.6,'#fff6df');
  box(funeralGroup,cx,1.48,cz+.051,.012,.16,.004,'#c0392b',false);
  box(funeralGroup,cx,1.5,cz+.051,.1,.012,.004,'#c0392b',false);
  markGlow(sphere(funeralGroup,cx,1.77,cz,.04,'#ffbf50',false),'flame');
  const [sx,sz]=besideCoffin(FUNERAL_PLACES.stand);
  cylinder(funeralGroup,sx,.04,sz,.14,.16,.08,'#9a9a9a','silver');
  cylinder(funeralGroup,sx,.45,sz,.025,.025,.8,'#9a9a9a','silver');
  cylinder(funeralGroup,sx,.87,sz,.13,.08,.06,'#9a9a9a','silver');
  funeralGroup.visible=false;
  scene.add(anchorParishObject(funeralGroup,FUNERAL_PLACES.rest));
}

function buildChurch(){
  genericChurchGroup=new THREE.Group();
  scene.add(genericChurchGroup);
  box(genericChurchGroup,0,-.16,0,25,.3,22,'#ded4c0',false,'stone');
  sanctuaryFloor=box(genericChurchGroup,0,.14,-7.1,22,.34,7.5,'#c2a27a',false,'sandstone');
  box(genericChurchGroup,0,.07,-3.3,21,.16,.22,'#c6b99e',false,'stone');
  box(genericChurchGroup,0,.025,3.65,1.18,.04,14.3,'#923f38',false);
  const joints=[];
  for(let x=-12;x<=12;x+=1.5)joints.push(box(genericChurchGroup,x,.008,3.5,.012,.014,13,'#cbc1af',false));
  for(let z=-2.5;z<=10.5;z+=1.5)joints.push(box(genericChurchGroup,0,.009,z,24,.015,.012,'#cbc1af',false));
  joinBoxes(genericChurchGroup,joints);
  // Cutaway walls leave the nave open to inspection from every camera.
  markWall(box(genericChurchGroup,0,2.6,-10.7,23,5.2,.28,'#c4b69d')).userData.parishBack=true;
  parishExterior=new THREE.Group();
  for(const side of [-1,1]){
    const spans=side<0?[[12,868]]:[[12,180],[250,868]];
    for(const [front,back] of spans){
      const wall=markWall(box(parishExterior,side*11.6,2.6,((front+back)/2-440)*SCALE,.22,5.2,(back-front)*SCALE,'#c4b69d'));
      wall.userData.parishColour='wall';
    }
    const roof=markWall(box(parishExterior,side*5.8,6.65,0,12,.18,21.8,'#70564c'));
    roof.rotation.z=-side*.245;
    roof.userData.parishColour='roof';
  }
  for(const side of [-1,1]){
    const front=markWall(box(parishExterior,side*6.65,2.6,10.7,9.7,5.2,.22,'#c4b69d'));
    front.userData.parishColour='wall';
  }
  const lintel=markWall(box(parishExterior,0,4,10.7,3.6,2.4,.22,'#c4b69d'));
  lintel.userData.parishColour='wall';
  parishExterior.visible=false;
  genericChurchGroup.add(parishExterior);
  box(genericChurchGroup,0,4.6,-10.52,5,.2,.1,'#967749');
  buildCrucifix();
  const blocks=[];
  for(const side of [-1,1]){
    for(const z of [-8,-3.5,2,7]){
      cylinder(genericChurchGroup,side*11.6,1.8,z,.23,.3,3.6,'#e7ddca');
      blocks.push(box(genericChurchGroup,side*11.6,3.63,z,.8,.18,.8,'#a39172'),
        box(genericChurchGroup,side*11.6,.08,z,.7,.16,.7,'#a39172'));
    }
  }
  joinBoxes(genericChurchGroup,blocks);
  buildChancel();
  let fixtureStart=scene.children.length;
  const altar=world([500,170]);
  altarParts=[
    box(scene,altar.x,altar.y+.63,altar.z,3.5,1.15,1.1,'#bdab8f',true,'stone'),
    box(scene,altar.x,altar.y+1.26,altar.z,5.1,.16,1.6,'#fffae9'),
    box(scene,altar.x,altar.y+1.03,altar.z+.83,5.1,.4,.035,'#f5f0e4')
  ];
  Object.assign(altarParts[2].userData,{front:.83,z:altarParts[2].position.z});
  collectFurniture('altar',fixtureStart);
  fixtureStart=scene.children.length;
  const ambo=world([200,245]);
  box(scene,ambo.x,ambo.y+.63,ambo.z,1.2,1.25,.6,'#94714a',true,'wood');
  const lectern=box(scene,ambo.x,ambo.y+1.3,ambo.z,.95,.09,.8,'#b18a5c',true,'wood');
  lectern.rotation.x=-.22;
  collectFurniture('ambo',fixtureStart);
  fixtureStart=scene.children.length;
  const credence=world([866,130]);
  box(scene,credence.x,credence.y+1,credence.z,2,.1,1.5,'#f3e7ce');
  for(const dx of [-.8,.8])box(scene,credence.x+dx,credence.y+.5,credence.z,.1,1,.9,'#80623e',true,'wood');
  collectFurniture('credence',fixtureStart);
  fixtureStart=scene.children.length;
  const wash=world([650,142]);
  box(scene,wash.x,wash.y+.85,wash.z,.9,.06,.6,'#ab8b60',true,'wood');
  cylinder(scene,wash.x,wash.y+.4,wash.z,.07,.07,.85,'#80623e','wood');
  cylinder(scene,wash.x,wash.y+.9,wash.z,.18,.11,.1,'#c8d9d9','silver');
  const washingStand=scene.children.slice(fixtureStart);
  washingStand.forEach(child=>furnitureGroups.altar.add(child));
  for(const [p,width] of [[CHAIR,1],[DCHAIR,.8],[[700,55],4]]){
    fixtureStart=scene.children.length;
    const w=world(p);
    box(scene,w.x,w.y+.45,w.z,width,.18,.7,'#795738',true,'wood');
    box(scene,w.x,w.y+1,w.z-.25,width,1.2,.1,'#795738',true,'wood');
    for(const dx of [-width*.4,width*.4])box(scene,w.x+dx,w.y+.2,w.z,.1,.4,.65,'#5e432d',true,'wood');
    if(width===4)collectFurniture('ministers',fixtureStart);
    else if(width===1)collectFurniture('chair',fixtureStart);
    else scene.children.slice(fixtureStart).forEach(child=>furnitureGroups.chair.add(child));
  }
  fixtureStart=scene.children.length;
  const stand=world([545,82]);
  cylinder(scene,stand.x,stand.y+.62,stand.z,.03,.03,1.24,'#665544');
  box(scene,stand.x,stand.y+1.26,stand.z,.65,.04,.4,'#795738',true,'wood');
  scene.children.slice(fixtureStart).forEach(child=>furnitureGroups.chair.add(child));
  // Two bench sets: with side aisles (default), or full-width benches reaching the side walls.
  for(const [style,centres,width] of [['aisles',[295,705],7.8],['full',[255,745],9.8]]){
    const group=new THREE.Group();
    for(let y=356;y<=700;y+=34){
      for(const x of centres){
        const w=world([x,y+12]);
        box(group,w.x,.48,w.z,width,.11,.38,'#8f6842',false,'wood');
        box(group,w.x,.72,w.z+.18,width,.48,.08,'#9f784e',false,'wood');
        for(const dx of [-width/2+.4,width/2-.4])box(group,w.x+dx,.23,w.z,.1,.46,.3,'#795638',false,'wood');
      }
    }
    group.userData.nave=style;
    group.userData.joined=joinBoxes(group);
    scene.add(group);
    pewGroups.push(group);
  }
  fixtureStart=scene.children.length;
  const tab=world([137,85]);
  // Mountings: a projecting plinth, a wall recess, a wall ledge or a pillar; see setTabernacleStyle.
  const mount={plinth:new THREE.Group(),pillar:new THREE.Group(),ledge:new THREE.Group(),recess:new THREE.Group()};
  box(mount.plinth,tab.x,tab.y+.6,tab.z,1.4,1.2,1,'#7f3433');
  box(mount.plinth,tab.x,tab.y+1.23,tab.z,1.7,.14,1.25,'#e5d7bc');
  cylinder(mount.pillar,tab.x,tab.y+.62,tab.z,.3,.36,1.1,'#e5d7bc');
  box(mount.pillar,tab.x,tab.y+.06,tab.z,.9,.12,.9,'#cbbd9f');
  box(mount.pillar,tab.x,tab.y+1.23,tab.z,1.15,.14,.95,'#e5d7bc');
  box(mount.ledge,tab.x,tab.y+1.23,tab.z-.12,1.5,.12,.8,'#e5d7bc');
  for(const dx of [-.5,.5])box(mount.ledge,tab.x+dx,tab.y+.98,tab.z-.36,.14,.4,.3,'#cbbd9f');
  box(mount.recess,tab.x,tab.y+1.29,tab.z-.42,1.5,.1,.3,'#e5d7bc');
  for(const dx of [-.72,.72])box(mount.recess,tab.x+dx,tab.y+1.8,tab.z-.45,.16,1.2,.14,'#e5d7bc');
  box(mount.recess,tab.x,tab.y+2.45,tab.z-.45,1.6,.18,.16,'#e5d7bc');
  sphere(mount.recess,tab.x,tab.y+2.62,tab.z-.45,.08,'#d4af37');
  for(const group of Object.values(mount))scene.add(group);
  const body=scene.children.length;
  box(scene,tab.x,tab.y+1.7,tab.z,.95,.8,.7,'#c59a3f',true,'gold');
  tabernacleDoor=new THREE.Group();
  tabernacleDoor.position.set(tab.x-.38,tab.y+1.7,tab.z+.37);
  box(tabernacleDoor,.38,0,0,.76,.65,.04,'#e3bc62',true,'gold');
  box(tabernacleDoor,.38,.05,.04,.03,.35,.02,'#fff1ba');
  box(tabernacleDoor,.38,.12,.04,.22,.03,.02,'#fff1ba');
  sphere(tabernacleDoor,.66,0,.04,.025,'#7f3433',false);
  scene.add(tabernacleDoor);
  for(const side of [-1,1])cylinder(scene,tab.x+side*.48,tab.y+1.7,tab.z+.38,.04,.05,.87,'#e3bc62','gold');
  cylinder(scene,tab.x,tab.y+2.16,tab.z,.27,.52,.18,'#c59a3f','gold');
  sphere(scene,tab.x,tab.y+2.31,tab.z,.055,'#fff1ba');
  tabernacleBody=scene.children.slice(body);
  tabernacleBody.forEach(o=>{o.userData.z=o.position.z;});
  tabernacleMount=mount;
  collectFurniture('tabernacle',fixtureStart);
  const gifts=world([621,770]);
  anchorParishObject(box(scene,gifts.x,.9,gifts.z,1.25,.1,.7,'#ab8b60',true,'wood'),[621,770]);
  anchorParishObject(box(scene,gifts.x,.45,gifts.z,.12,.9,.6,'#80623e',true,'wood'),[621,770]);
  buildCrib();
  buildFont();
  buildFuneralStands();
  for(const [name,p] of [['Altar',[500,180]],['Ambo',[200,250]],['Chair',[500,55]],['Credence',[866,150]],['Tabernacle',[137,85]]]){
    const sprite=label(name,world(p,1.95));
    sprite.userData.fixture=name.toLowerCase();
    sprite.userData.canonical=p;
    scene.add(sprite);
  }
}

const CORPUS_SCENE_ROUTE=typeof CORPUS_ROUTE==='undefined'?[]:CORPUS_ROUTE;
const CORPUS_SCENE_STATIONS=typeof CORPUS_STATIONS==='undefined'?[]:CORPUS_STATIONS.map(station=>station.at);
function buildCorpusOutdoor(){
  const ground=new THREE.Group();
  const centre=world([500,1080]);
  box(ground,0,-.14,centre.z+3,30,.22,27,'#80906a',false);
  const route=CORPUS_SCENE_ROUTE;
  for(let i=0;i<route.length-1;i++){
    const a=world(route[i]),b=world(route[i+1]);
    const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
    const paving=box(ground,(a.x+b.x)/2,-.015,(a.z+b.z)/2,length,.035,1.8,'#c9b99a',false,'stone');
    paving.rotation.y=Math.atan2(dz,dx);
  }
  for(let i=0;route.length>1&&i<48;i++){
    const a=world(route[(i*7)%(route.length-1)]),b=world(route[(i*7+1)%(route.length-1)]);
    const t=((i*37)%47)/47;
    const petal=sphere(ground,a.x+(b.x-a.x)*t+((i%5)-2)*.13,-.002,a.z+(b.z-a.z)*t+((i%7)-3)*.1,.045,i%3?'#f4e4bd':'#d9b3ad',false);
    petal.scale.set(1,.22,.7);
  }
  ground.visible=false;
  scene.add(ground);
  objects.corpusGround=ground;

  const stations=new THREE.Group();
  for(const [i,point] of CORPUS_SCENE_STATIONS.entries()){
    const p=world(point);
    box(stations,p.x,p.y+.62,p.z,1.7,.12,.86,'#f2ead8',false,'wood');
    for(const dx of [-.68,.68])box(stations,p.x+dx,p.y+.3,p.z,.08,.6,.76,'#7d6548',false,'wood');
    box(stations,p.x,p.y+1.1,p.z-.1,.07,.65,.07,'#805d37',false,'wood');
    box(stations,p.x,p.y+1.25,p.z-.1,.42,.07,.07,'#805d37',false,'wood');
    for(let n=0;n<6;n++)sphere(stations,p.x+(n%3-.9)*.3,p.y+.78,p.z+(Math.floor(n/3)-.5)*.34,.08,['#bd5555','#e0bd65','#788d58'][(n+i)%3],false);
  }
  stations.visible=false;
  scene.add(stations);
  objects.corpusStations=stations;

  const canopy=new THREE.Group();
  box(canopy,0,2.75,0,2.7,.14,2.25,'#f8f3e6',false);
  for(const x of [-1.2,1.2])for(const z of [-.95,.95])box(canopy,x,1.34,z,.065,2.65,.065,'#b89143',false,'gold');
  box(canopy,0,2.66,0,2.82,.035,2.38,'#d2ad60',false,'gold');
  canopy.visible=false;
  scene.add(canopy);
  objects.corpusCanopy=canopy;
}
function refreshCorpusOutdoor(){
  const delta=world([500,868]).sub(genericWorld([500,868]));
  if(objects.corpusGround)objects.corpusGround.position.set(delta.x,0,delta.z);
  if(objects.corpusStations)objects.corpusStations.position.set(delta.x,0,delta.z);
}

let crossVeil=[];
function makeObjects(){
  for(const name of Object.keys(PROP_DEF)){
    const g=new THREE.Group();
    objects[name]=g;
    scene.add(g);
    if(name==='cross'){
      box(g,0,1,0,.055,2.1,.055,'#b58d40',true,'gold');
      box(g,0,1.75,0,.65,.055,.055,'#b58d40',true,'gold');
      sphere(g,0,1.82,.045,.055,'#bba583');
      box(g,0,1.64,.045,.04,.24,.04,'#bba583');
      box(g,0,1.72,.045,.36,.035,.04,'#bba583');
      // Good Friday: the violet veil in three pieces, each on the point it is drawn back to. The right arm of the Cross
      // is on the left of whoever looks at it.
      const cloth=(x,y,points)=>{
        const piece=new THREE.Group();piece.position.set(x,y,-.06);
        const shape=new THREE.Shape(points.map(([px,py])=>new THREE.Vector2(px-x,py-y)));
        mesh(new THREE.ExtrudeGeometry(shape,{depth:.155,bevelEnabled:false}),'#45206b',piece);
        piece.visible=false;g.add(piece);return piece;
      };
      crossVeil=[
        cloth(0,1.8,[[-.07,1.8],[.07,1.8],[.05,2.08],[-.05,2.08]]),
        cloth(-.07,1.8,[[-.36,1.8],[-.36,1.56],[-.07,1.4],[-.07,1.8]]),
        cloth(0,1.36,[[-.07,1.8],[-.07,1.4],[0,1.36],[.07,1.4],[.36,1.56],[.36,1.8]])
      ];
    }else if(name==='mitre'){
      // Two peaks (front and back) of white cloth with gold bands; origin at the brow.
      const outline=new THREE.Shape();
      outline.moveTo(-.15,0);outline.lineTo(.15,0);outline.lineTo(.175,.17);outline.lineTo(0,.38);outline.lineTo(-.175,.17);
      const panel=new THREE.ExtrudeGeometry(outline,{depth:.02,bevelEnabled:false});
      for(const side of [-1,1]){
        const peak=mesh(panel,'#f7f3e6',g,0,0,side*.13-.01,true);
        peak.rotation.x=side*-.24;
        const band=box(g,0,.17,side*(.146-.17*.24),.045,.33,.012,'#d7b565',false,'gold');
        band.rotation.x=side*-.24;
      }
      cylinder(g,0,.03,0,.16,.16,.06,'#d7b565','gold');
      for(const side of [-1,1])box(g,side*.08,-.12,-.12,.04,.26,.01,'#d7b565',false,'gold');
    }else if(name==='staff'){
      // The pastoral staff: a tall pole with a gilt crook; origin at the foot.
      cylinder(g,0,.95,0,.022,.022,1.9,'#b58d40','gold');
      cylinder(g,0,1.92,0,.04,.04,.1,'#c9a24e','gold');
      const crook=mesh(new THREE.TorusGeometry(.12,.022,8,20,Math.PI*1.4),'#c9a24e',g,.12,2.06,0,true,'gold');
      crook.rotation.z=-.2;
    }else if(name.startsWith('cand')){
      cylinder(g,0,.17,0,.025,.05,.34,'#c6a15c','gold');
      cylinder(g,0,.46,0,.045,.045,.28,'#fff5dc');
      markGlow(sphere(g,0,.63,0,.04,'#ffbf50'),'flame');
    }else if(name==='chalice'){
      cylinder(g,0,.01,0,.12,.12,.025,'#caa347','gold');
      cylinder(g,0,.12,0,.025,.025,.22,'#caa347','gold');
      cylinder(g,0,.26,0,.115,.035,.19,'#d4b563','gold');
    }else if(name==='collection'){
      cylinder(g,0,.1,0,.2,.16,.2,'#8a6540');
      const handle=mesh(new THREE.TorusGeometry(.2,.025,6,16,Math.PI),'#8a6540',g,0,.15,0);
      handle.rotation.z=0;
      box(g,0,.22,0,.16,.015,.12,'#d4af37',false);
    }else if(name.startsWith('ciborium')){
      cylinder(g,0,.025,0,.12,.12,.04,'#c59a3f','gold');
      cylinder(g,0,.13,0,.03,.03,.2,'#c59a3f','gold');
      cylinder(g,0,.29,0,.18,.08,.18,'#e3bc62','gold');
      cylinder(g,0,.4,0,.05,.19,.08,'#e3bc62','gold');
      box(g,0,.49,0,.018,.12,.018,'#c59a3f',true,'gold');
      box(g,0,.51,0,.07,.018,.018,'#c59a3f',true,'gold');
    }else if(name==='bread'){
      cylinder(g,0,.025,0,.18,.18,.025,'#cfb464','gold');
      const host=cylinder(g,0,.055,0,.105,.105,.025,'#fffdf0');
      g.remove(host);
      scene.add(host);objects.host=host;
    }else if(name==='wine'){
      for(const dx of [-.09,.09]){
        cylinder(g,dx,.09,0,.045,.065,.18,dx<0?'#7e2940':'#bad3de');
        cylinder(g,dx,.2,0,.025,.025,.08,'#d7d9d3');
      }
    }else if(name==='ewer'){
      cylinder(g,0,.1,0,.08,.1,.2,'#c2d5df','silver');
    }else if(name==='ashes'){
      // The vessel of blessed ashes: a shallow metal bowl with grey ash heaped inside.
      cylinder(g,0,.04,0,.09,.06,.08,'#b9a46a','gold');
      cylinder(g,0,.075,0,.075,.075,.02,'#77736d');
    }else if(name==='palms'){
      // Palm branches: green fronds bundled together.
      cylinder(g,0,.08,0,.02,.02,.2,'#3d7137');
      mesh(new THREE.ConeGeometry(.09,.32,5),'#4e8a47',g,0,.22,0,false).scale.set(1,1,.3);
    }else if(name==='oilCat'){
      // The oil of catechumens: a silver stock like the chrism vessel, with a violet band.
      cylinder(g,0,.06,0,.05,.045,.12,'#cfd2d4','silver');
      cylinder(g,0,.09,0,.052,.052,.025,'#6b4b8c');
      finishSurface(sphere(g,0,.13,0,.045,'#cfd2d4'),'silver');
    }else if(name==='infant'){
      // The child, wrapped in a shawl and carried in the arms.
      const body=sphere(g,0,0,0,.11,'#f3efe6',false);body.scale.set(1,.75,1.9);
      sphere(g,0,.04,.2,.065,'#efc9a8',false);
    }else if(name==='garment'){
      box(g,0,.02,0,.3,.04,.22,'#fbfbf6',false);
      box(g,0,.045,0,.08,.01,.2,'#e8d9a8',false);
    }else if(name==='bcandle'){
      cylinder(g,0,.18,0,.022,.022,.36,'#fffdf4');
      box(g,0,.04,0,.08,.01,.08,'#e8d9a8',false);
      g.userData.flame=markGlow(sphere(g,0,.39,0,.03,'#ffbf50',false),'flame');
    }else if(name==='coffin'){
      // The coffin on its wheeled bier, lying along the aisle; origin on the floor.
      box(g,0,.5,0,.62,.04,1.9,'#55524d',true,'slate');
      for(const z of [-.8,.8])for(const x of [-.25,.25])box(g,x,.25,z,.04,.5,.04,'#55524d',true,'slate');
      box(g,0,.76,0,.56,.46,1.96,'#7a5233',true,'wood');
      box(g,0,1.0,0,.5,.03,1.9,'#8d6240',true,'wood');
      for(const side of [-1,1])box(g,side*.29,.76,0,.02,.04,1.5,'#c9a24e',false,'gold');
    }else if(name==='drape'){
      // The white funeral pall spread over the coffin, recalling the baptismal garment, with a gold cross.
      box(g,0,1.03,0,.68,.03,2.04,'#f7f4ec',true);
      for(const side of [-1,1])box(g,side*.34,.8,0,.015,.46,2.04,'#f7f4ec',true);
      for(const end of [-1,1])box(g,0,.8,end*1.02,.68,.46,.015,'#f7f4ec',true);
      box(g,0,1.05,0,.07,.01,.9,'#d7b565',false,'gold');
      box(g,0,1.05,-.18,.42,.01,.07,'#d7b565',false,'gold');
    }else if(name==='pall'){
      // The pall folded in the arms before it is spread over the coffin.
      box(g,0,0,0,.36,.12,.26,'#f7f4ec',true);
      box(g,0,.065,0,.1,.01,.2,'#d7b565',false,'gold');
    }else if(name==='holyWater'){
      // The holy-water vessel with its sprinkler (aspergillum).
      cylinder(g,0,.07,0,.08,.065,.14,'#cfd2d4','silver');
      cylinder(g,.04,.2,0,.012,.012,.22,'#cfd2d4','silver');
      finishSurface(sphere(g,.04,.31,0,.03,'#cfd2d4'),'silver');

    }else if(name==='chrism'){
      // The vessel of holy chrism: a small silver jar with a domed lid and a cross knob.
      cylinder(g,0,.06,0,.055,.045,.12,'#cfd2d4','silver');
      finishSurface(sphere(g,0,.13,0,.05,'#cfd2d4'),'silver');
      box(g,0,.2,0,.012,.05,.012,'#d9b44a');
      box(g,0,.205,0,.035,.012,.012,'#d9b44a');
    }else if(name==='basin'){
      // Pitcher and basin for the Mandatum (Washing of the Feet): a wide silver basin and a graceful pitcher.
      cylinder(g,0,.04,0,.15,.18,.07,'#cfd2d4','silver');
      cylinder(g,0,.015,0,.1,.1,.03,'#b8babd','silver');
      cylinder(g,.08,.12,0,.045,.065,.16,'#d8dadc','silver');
      cylinder(g,.08,.22,0,.03,.035,.07,'#d8dadc','silver');
    }else if(name==='thurible'){
      cylinder(g,0,-.18,0,.008,.008,.36,'#5c5c5c','silver');
      finishSurface(sphere(g,0,-.4,0,.09,'#a9a6a0'),'silver');
    }else if(name==='corporal'){
      box(g,.5,.006,0,1.5,.012,1.5,'#ffffff',false);
      for(const z of [-.7,.7])box(g,.5,.014,z,1.4,.004,.018,'#a6a195',false);
      for(const x of [-.2,1.2])box(g,x,.014,0,.018,.004,1.4,'#a6a195',false);
      for(const x of [.25,.75])box(g,x,.013,0,.009,.002,1.38,'#dedbd3',false);
      for(const z of [-.25,.25])box(g,.5,.013,z,1.38,.002,.009,'#dedbd3',false);
    }else if(name==='gospels'){
      box(g,0,.035,0,.4,.07,.52,'#e8dcc0');
      box(g,0,.006,0,.42,.012,.54,'#c9a13e');
      box(g,0,.068,0,.42,.012,.54,'#d9b44a');
      box(g,0,.08,0,.05,.012,.34,'#b8861f');
      box(g,0,.08,-.04,.24,.012,.05,'#b8861f');
      for(const [x,z] of [[-.13,-.18],[.13,-.18],[-.13,.18],[.13,.18]])sphere(g,x,.078,z,.022,'#b3262d',false);
      sphere(g,0,.085,-.04,.026,'#2f5fa8',false);
    }else if(name==='monstrance'){
      // Monstrance: foot, stem and knop under a sunburst with rays and a small cross; the lunette sits at its centre.
      cylinder(g,0,.02,0,.13,.16,.04,'#e3bc62','gold');
      cylinder(g,0,.2,0,.025,.04,.34,'#e3bc62','gold');
      finishSurface(sphere(g,0,.24,0,.05,'#e3bc62'),'gold');
      const ring=mesh(new THREE.TorusGeometry(.14,.025,10,28),'#e3bc62',g,0,.52,0);finishSurface(ring,'gold');
      for(let i=0;i<16;i++){
        const ray=box(g,0,.52,0,.018,i%2?.12:.2,.012,'#f0cf72',false,'gold');
        const angle=i*Math.PI/8;ray.rotation.z=angle;
        ray.position.set(Math.sin(-angle)*(.2+(i%2?.06:.1)),.52+Math.cos(angle)*(.2+(i%2?.06:.1)),0);
      }
      box(g,0,.86,0,.02,.12,.02,'#e3bc62',false,'gold');
      box(g,0,.88,0,.08,.02,.02,'#e3bc62',false,'gold');
    }else if(name==='lunette'){
      // The Sacred Host in its lunette; it is placed in the centre of the monstrance's sunburst.
      const host=mesh(new THREE.CylinderGeometry(.11,.11,.012,28),'#f7f1df',g,0,.52,.02);host.rotation.x=Math.PI/2;
      const rim=mesh(new THREE.TorusGeometry(.115,.012,8,28),'#e3bc62',g,0,.52,.02);finishSurface(rim,'gold');
    }else{
      // Roman Missal: deep red binding, gilt page edges and coloured ribbons; it lies open while in use at the altar.
      const closed=new THREE.Group();g.add(closed);
      box(closed,0,.035,0,.38,.07,.5,'#efe5c8');
      box(closed,0,.006,0,.4,.012,.52,'#7e1d27');
      box(closed,0,.066,0,.4,.012,.52,'#8e2430');
      box(closed,-.19,.035,0,.02,.07,.52,'#6d1820');
      box(closed,0,.075,0,.03,.006,.18,'#d4af37');
      box(closed,0,.075,-.02,.12,.006,.03,'#d4af37');
      for(const [x,c] of [[-.06,'#2e7d4f'],[0,'#b3262d'],[.06,'#e0b43a']])box(closed,x,.02,.27,.018,.01,.12,c,false);
      const open=new THREE.Group();open.visible=false;g.add(open);
      box(open,0,.05,0,.62,.1,.36,'#6b4a2f',true,'wood');
      for(const side of [-1,1]){
        const leaf=new THREE.Group();leaf.position.set(0,.12,0);leaf.rotation.z=side*-.08;open.add(leaf);
        box(leaf,side*.19,0,0,.38,.012,.5,'#8e2430');
        box(leaf,side*.18,.018,0,.35,.025,.47,'#f7f0dc');
        for(let i=0;i<7;i++)box(leaf,side*.18,.032,-.17+i*.055,.27,.003,.012,i===0?'#b3262d':'#6c6658',false);
      }
      for(const [x,c] of [[-.04,'#2e7d4f'],[.02,'#b3262d']])box(open,x,.14,.27,.016,.008,.12,c,false);
      g.userData.closed=closed;g.userData.open=open;
    }
  }
  // The Missal's closed book and open pages take turns, so each is joined on its own.
  for(const [name,g] of Object.entries(objects)){
    if(!Object.hasOwn(PROP_DEF,name))continue;
    if(g.userData.open){joinBoxes(g.userData.closed);joinBoxes(g.userData.open);}
    else joinBoxes(g);
    restWhenHidden(g);
  }
  const smokeMaterial=new THREE.MeshBasicMaterial({color:'#ddd9d0',transparent:true,opacity:.18,depthWrite:false});
  for(let i=0;i<12;i++){
    const particle=new THREE.Mesh(new THREE.SphereGeometry(.09,8,6),smokeMaterial.clone());
    scene.add(particle);smokeParticles.push(particle);
  }
  const bell=new THREE.Group();
  cylinder(bell,0,.11,0,.03,.13,.2,'#caa347','gold');
  cylinder(bell,0,.24,0,.025,.025,.08,'#795b34','wood');
  bell.position.copy(world([660,245]));
  scene.add(bell);objects.bell=bell;
}

function applyParishCameraAndShadows(){
  const realSpace=typeof RealParishShells!=='undefined'?RealParishShells.space():null;
  const maxDim=realSpace?Math.max(realSpace.bounds.width,realSpace.bounds.length):25;
  const extent=realSpace?realSpace.shadowExtent:15;
  if(controls)controls.maxDistance=Math.max(55,maxDim*2.4);
  if(camera3d){
    camera3d.far=Math.max(120,maxDim*5);
    camera3d.updateProjectionMatrix();
  }
  if(sunLight){
    Object.assign(sunLight.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:1,far:Math.max(50,maxDim*2.2)});
    sunLight.shadow.camera.updateProjectionMatrix();
  }
}

// ---------- camera moves ----------
// Where the picture was last taken from, so that a new camera glides there instead of cutting. While it glides, the
// place it is going to is kept in `to` and put back before anything works out the next frame.
let cameraShown=null,cameraGlide=null,cameraSpeed=null;
// Whoever asked their device for less motion gets no camera flights. People and things still move as they always do:
// a movement that is left out is a jump, and phones set this wish when they save power.
const calmMotion=()=>typeof window!=='undefined'&&!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const cameraPose=()=>({position:camera3d.position.clone(),target:controls.target.clone()});
// Where the camera is going, or where it is: this is the view to come back to later.
const cameraGoal=()=>cameraGlide?.to?{position:cameraGlide.to.position.clone(),target:cameraGlide.to.target.clone()}:cameraPose();
function releaseCamera(){
  const glide=cameraGlide;
  if(!glide?.to)return;
  const moved=camera3d.position.distanceTo(cameraShown.position)+controls.target.distanceTo(cameraShown.target);
  if(moved<1e-9){camera3d.position.copy(glide.to.position);controls.target.copy(glide.to.target);}
  else Object.assign(glide,{from:cameraShown,at:0}); // it was sent somewhere else
  glide.to=null;
}
// The viewer took hold of the camera: it stays where it is seen.
function holdCamera(){cameraGlide=null;cameraSpeed=null;}
// Call this before moving the camera: the next frames lead over from the last picture.
function glideCamera(seconds=.9){
  if(!cameraShown||calmMotion())return;
  releaseCamera();
  cameraGlide={from:cameraShown,at:0,seconds,to:null};
}
function showCamera(dt,fixed){
  if(fixed)cameraGlide=null;
  const glide=cameraGlide;
  if(glide){
    // A long way takes longer.
    glide.at+=dt/(1+Math.min(1,glide.from.position.distanceTo(camera3d.position)/20));
    const u=Math.min(1,glide.at/glide.seconds),e=u*u*(3-2*u);
    if(u>=1)cameraGlide=null;
    else{
      glide.to=cameraPose();
      camera3d.position.lerpVectors(glide.from.position,glide.to.position,e);
      controls.target.lerpVectors(glide.from.target,glide.to.target,e);
      camera3d.lookAt(controls.target);
    }
  }
  cameraShown=cameraPose();
}

function setCamera(mode){
  glideCamera();
  cameraSpeed=null;
  cameraMode=mode;
  $('camera').value=mode;
  followPosition=null;
  const realSpace=typeof RealParishShells!=='undefined'?RealParishShells.space():null;
  const cs=realSpace?realSpace.cameraScale:1;
  const cx=realSpace?realSpace.naveCenterX:0;
  const presets={
    overview:[[cx+18*cs,17*cs,23*cs],[cx,1,-1]],
    altar:[[6,5,-1],[0,1.2,-7]],
    ambo:[[-2,4,-1],[-7.5,1.2,-5]],
    chair:[[4,3,-5],[0,1.2,-9.5]],
    nave:[[cx,1.65,realSpace?realSpace.zNaveEnd-2.2:5],[cx,1.4,-7]],
    overhead:[[cx,30*cs,.01],[cx,0,0]]
  };
  if(mode==='action'){
    const view=activityView();
    camera3d.position.copy(view.position);
    controls.target.copy(view.target);
  }else if(presets[mode]){
    camera3d.position.fromArray(presets[mode][0]);
    controls.target.fromArray(presets[mode][1]);
    if(['altar','ambo','chair','nave'].includes(mode)){
      const target=world(mode==='ambo'?[200,245]:mode==='chair'?CHAIR:[500,170],1.2);
      const offset=camera3d.position.clone().sub(controls.target);
      if(mode==='nave'){
        camera3d.position.copy(world([500,660],1.65));
        controls.target.copy(target);
      }else{
        controls.target.copy(target);camera3d.position.copy(target).add(offset);
      }
    }
  }else{
    const target=figures[mode].root.position.clone().add(new THREE.Vector3(0,1,0));
    camera3d.position.copy(target).add(new THREE.Vector3(3,2.2,4));
    controls.target.copy(target);
    followPosition=target;
  }
  controls.update();
}

function activityView(){
  const step=STEPS[cur3d];
  const available=role=>scenario.visible.has(role)&&figures[role].root.visible;
  let point,wide=false;
  const raised=(step.raise||[]).some(([,a,b])=>progress3d>=a&&progress3d<=b);
  const active=Object.keys(ACTORS).filter(role=>available(role)&&
    (step.acts?.[role]||[]).some(([text,a,b])=>
      progress3d>=a&&progress3d<=b&&text&&!/^(kneels$|turns toward)/.test(text)));
  const speakers=(step.say||[]).filter(([role,,a,b])=>
    role!=='ppl'&&available(role)&&progress3d>=a&&progress3d<=b);
  if(step.key===0||step.key===40){
    const procession=['P','D',...SERVER_ROLES,...BEARER_ROLES,'L'].filter(available);
    point=new THREE.Vector3();
    procession.forEach(role=>point.add(figures[role].root.position));
    point.divideScalar(Math.max(1,procession.length)).add(new THREE.Vector3(0,1,0));
    wide=true;
  }else if(step.key===35&&progress3d>=.22&&progress3d<=.92){
    point=world([500,330],1);
    wide=true;
  }else if(raised){
    point=world([500,160],1.5);
  }else if(active.length||speakers.length){
    // A concrete gesture takes priority over a concurrent chant or response.
    const role=active[0]||speakers[0][0];
    point=figures[role].root.position.clone().add(new THREE.Vector3(0,1,0));
  }else{
    const mover=Object.keys(ACTORS).find(role=>{
      if(!available(role))return false;
      return walkedBy(cur3d,role,Math.min(1,progress3d+.01))-walkedBy(cur3d,role,progress3d)>.002;
    });
    if(mover){
      point=figures[mover].root.position.clone().add(new THREE.Vector3(0,1,0));
    }else if([5,6,7,15,32].includes(step.key)){
      point=world([500,370],1);wide=true;
    }else{
      point=figures.P.root.position.clone().add(new THREE.Vector3(0,1,0));
    }
  }
  return {
    target:point,
    position:point.clone().add(wide?new THREE.Vector3(10,8,12):new THREE.Vector3(4.5,3.2,5.5))
  };
}

function updateFollow(dt,snap){
  if(cameraMode==='action'){
    const view=activityView();
    if(snap){
      camera3d.position.copy(view.position);controls.target.copy(view.target);cameraSpeed=null;
      return;
    }
    // A critically damped spring: the camera sets off and arrives gently.
    cameraSpeed=cameraSpeed||{position:new THREE.Vector3(),target:new THREE.Vector3()};
    const pull=3.6,fade=Math.exp(-pull*dt);
    for(const [at,goal,speed] of [[camera3d.position,view.position,cameraSpeed.position],[controls.target,view.target,cameraSpeed.target]]){
      const away=at.clone().sub(goal),push=speed.clone().addScaledVector(away,pull);
      at.copy(goal).addScaledVector(away.addScaledVector(push,dt),fade);
      speed.addScaledVector(push,-pull*dt).multiplyScalar(fade);
    }
    return;
  }
  cameraSpeed=null;
  if(!figures[cameraMode])return;
  const target=figures[cameraMode].root.position.clone().add(new THREE.Vector3(0,1,0));
  if(followPosition){
    const delta=target.clone().sub(followPosition);
    camera3d.position.add(delta);
    controls.target.add(delta);
  }
  followPosition=target;
}

function reservedPew(point){
  return ['L','L2','Ps','U','E','K','SP','BP','GP','FM'].some(role=>scenario.visible.has(role)&&Math.hypot(point[0]-HOME[role][0],point[1]-HOME[role][1])<25);
}

// The way each communicant goes in this step (mass-walks.js); every third person, or none outside Communion.
function crowdWalkOf(step,person,i){
  if(!step.special||i%3)return null;
  const space=RealParishShells.space(),seats=space?RealParishShells.seats():null,seat=seats?.[i];
  if(seats?!seat:person.outer&&naveStyle!=='full')return null;
  const count=seats?Math.min(congregation.length,seats.length):congregation.length;
  return seat?crowdWalk(step,i,count,RealParishSpace.worldToPlan(seat.x,seat.z,space),[seat.x,seat.z]):crowdWalk(step,i,count,person.home);
}
const crowdWalks=step=>congregation.map((person,i)=>crowdWalkOf(step,person,i)).filter(Boolean);

// The veil on the Cross (Good Friday): each piece is drawn back in its own part of the step, given by `unveil`.
function updateCrossVeil(step){
  crossVeil.forEach((piece,k)=>{
    const stage=step.unveil?.[k],left=stage?1-softly((progress3d-stage[0])/(stage[1]-stage[0])):0;
    piece.visible=left>0;
    if(k===1)piece.scale.x=Math.max(left,.01);else piece.scale.y=Math.max(left,.01);
  });
}
function updatePeople(step,phase){
  const posture=postureAt(cur3d,progress3d).name;
  const bow=(step.pplBow||[]).some(([a,b])=>progress3d>=a&&progress3d<=b);
  const genuflect=(step.pplGenuflect||[]).some(([a,b])=>progress3d>=a&&progress3d<=b);
  const candles=(step.pplCandles||[]).some(([a,b])=>progress3d>=a&&progress3d<=b);
  const palms=(step.pplPalms||[]).some(([a,b])=>progress3d>=a&&progress3d<=b);
  const realSpace=typeof RealParishShells!=='undefined'?RealParishShells.space():null;
  const realSeats=realSpace&&typeof RealParishShells!=='undefined'?RealParishShells.seats():null;
  congregation.forEach((person,i)=>{
    const realSeat=realSeats?realSeats[i]:null;
    const fitsReal=!realSeats||!!realSeat;
    person.figure.root.visible=fitsReal&&!reservedPew(person.home)&&!person.figure.root.userData.gfxHidden&&(realSeats||!person.outer||naveStyle==='full');
    if(!person.figure.root.visible)return;
    // People come forward in a line for Communion and, on Ash Wednesday, for the ashes.
    const forward=crowdSpot(crowdWalkOf(step,person,i),progress3d);
    const receiving=!!forward?.receiving,walking=!!forward&&!receiving;
    if(forward)person.figure.root.position.copy(onFloor(forward.spot));
    else if(realSeat)person.figure.root.position.set(realSeat.x,0,realSeat.z);
    else person.figure.root.position.copy(world(person.home));
    person.figure.root.rotation.y=forward?forward.heading:Math.PI;
    const peace=step.special?.type==='peace'&&progress3d>=step.special.a&&progress3d<=step.special.b;
    pose(person.figure,walking||receiving?'stand':posture,receiving||bow?'bows':genuflect&&!walking?'genuflects':'',
      walking&&!standingStill?forward.walked/WALK_PACE+i:phase+i,walking&&!standingStill,false,
      {pew:true,handCandle:candles,handPalm:palms,peace:peace?(i%2?1:-1):0});
    if(peace){
      person.figure.root.rotation.y=Math.PI+(i%2?-.7:.7);
    }
  });
}

// ---------- carried objects ----------
// Who holds what in this frame (plans from PeopleModels.holdPlan), so that the game can move a minister and keep the
// objects in the hands.
let heldPlans={},heldSwing=null;
const inHands=(name,by)=>name!=='coffin'&&name!=='drape'&&!(name==='mitre'&&by==='P');
function planHeld(step,propStates){
  const names={},lifts={};
  for(const [name,state] of Object.entries(propStates))
    if(state.by&&!state.h&&inHands(name,state.by)&&figures[state.by])(names[state.by]=names[state.by]||[]).push(name);
  // The elevations: the vessels rise from the altar in the hands and come down again.
  const raised=(step.raise||[]).find(([,a,b])=>progress3d>=a&&progress3d<=b);
  if(raised){
    const [type,a,b]=raised,high=!type.endsWith('-low');
    const lift=[0,.21+Math.sin(Math.PI*(progress3d-a)/(b-a))*(high?.6:.16),0];
    const raise=(role,name)=>{(names[role]=names[role]||[]).push(name);lifts[role]=lift;};
    if(type.startsWith('host'))raise('P',high?'host':'bread');
    if(type.startsWith('chalice'))raise('P','chalice');
    if(type==='both'){raise('P','bread');raise(scenario.options.deacon?'D':'P','chalice');}
  }
  const blessing=(step.blessWith||[]).find(([a,b])=>progress3d>=a&&progress3d<=b);
  if(blessing){
    // Benediction: the monstrance is raised, traces the Sign of the Cross, up and down then left and right, and is
    // lowered again.
    const k=(progress3d-blessing[0])/(blessing[1]-blessing[0]);
    const soft=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);},held=soft(k/.12)*soft((1-k)/.12);
    const height=.12+.2*(k<.48?Math.cos(Math.PI*soft((k-.1)/.38)):soft((k-.48)/.1)-1);
    const across=k<.58?0:.18*Math.sin(Math.PI*2*soft((k-.58)/.32));
    for(const name of ['monstrance','lunette'])if(propStates[name].by)
      lifts[propStates[name].by]=[across*held,height*held,0];
  }
  return {names,lifts};
}
const ownView=new THREE.Vector3();
function placeHeldObjects(role){
  const plan=heldPlans[role];if(!plan)return;
  const figure=figures[role];
  for(const [name,spot] of Object.entries(plan.at)){
    PeopleModels.placeHeld(figure,plan,name,objects[name],name==='thurible'?heldSwing:null);
    // Seen through the bearer's own eyes (their head and body hidden), a cross or candle held at the chest
    // would fill the view, so it is carried lower, further out and to the side.
    if(figure.head&&!figure.head.visible){
      ownView.set(Math.sign(spot.p[0]||1)*.14,-.24,.4).multiplyScalar(figure.root.scale.y).applyQuaternion(figure.root.quaternion);
      objects[name].position.add(ownView);
    }
  }
}

function objectHeight(name,state,p){
  if(name==='coffin'||name==='drape')return groundAt(p);
  if(name==='cross'||name==='staff')return groundAt(p)+(name==='staff'?.05:0);
  if(name==='holyWater')return groundAt(p)+.9;
  // On Good Friday the candles stand on the floor of the sanctuary, beside the Cross and beside the altar.
  if(name.startsWith('cand'))return groundAt(p)+(state.at&&p[1]>190&&p[0]<700?0:1.35);
  if(name==='gospels'&&p[0]<260)return groundAt(p)+1.38;
  if(name==='missal'&&p[1]<100)return groundAt(p)+1.29;
  if(p[1]>700)return .97;
  if(p[0]>800)return groundAt(p)+1.05;
  if(p[0]>615)return groundAt(p)+.94;
  return groundAt(p)+1.35;
}

// Puts down or carries along an object: with its bearer, sliding between two places, or where it stands.
function placeObject(name,state,p,positions,spots){
  const where=({by,at})=>!by?propSpot(name,at):name==='coffin'||name==='drape'?coffinSpot(cur3d,by,progress3d):besideBearer(spots[by],name);
  const {slide}=state,object=objects[name];
  // Put down out of the hands: the hands take it all the way (moveObject), so it is meant to be there already.
  const put=slide&&inHands(name,slide.from.by)&&slide.from.by&&name!=='coffin'&&name!=='drape';
  object.position.copy(onFloor(!slide?where(state):put?propSpot(name,slide.to):lerp(where(slide.from),propSpot(name,slide.to),slide.k)));
  if(!slide){object.position.y=objectHeight(name,state,p);return;}
  const high=objectHeight(name,state,slide.to);
  if(put){object.position.y=high;return;}
  const low=objectHeight(name,state,resolveProp(slide.from,positions,name));
  object.position.y=low+(high-low)*slide.k;
}
// Seconds of movement shown so far, for swinging, breathing and smoke; swayAt is the moment last drawn.
let swayTime=0,swayAt=0;
// While the clock of the rite waits for a spoken line, whoever was walking stands instead of freezing in mid-step.
// When the viewer pauses or a question is open, the picture stays as it is (R310).
let heldTime=0,standingStill=false;

// ---------- from one frame to the next ----------
// After a jump in time everything is shown at its new place at once; otherwise figures and objects lead over from where
// they were seen last.
let snapScene=true;
const objectMotion=new Map();
// How long a hand takes to get there, to lift or lower something, and to let go, in seconds.
const REACH_TIME=.5,MOVE_TIME=.75,RELEASE_TIME=.5;
const GONE_TIME=.35;
const softly=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
// Objects stand where the rite puts them (their goal); this shows them on the way there. held: the plan of the hands
// that hold it now, by whom.
function restObject(name,holder,held){
  const object=objects[name],m={holder,held:held||null,by:held?.role,position:object.position.clone(),turn:object.quaternion.clone(),scale:object.scale.x,
    from:new THREE.Vector3(),fromTurn:new THREE.Quaternion(),fromScale:0,left:0,at:0,wait:0,taker:null,giver:null};
  objectMotion.set(name,m);
  return m;
}
function settleObject(name,holder,held,dt,snap){
  const object=objects[name],m=objectMotion.get(name);
  if(!object.visible){
    // Put away or brought out: it shrinks and grows in a moment instead of blinking.
    if(m&&!snap&&(m.gone=(m.gone??GONE_TIME)-dt)>0){
      object.visible=true;object.position.copy(m.position);object.quaternion.copy(m.turn);object.scale.setScalar(m.scale*m.gone/GONE_TIME);
    }else{if(m)object.scale.setScalar(m.scale);objectMotion.delete(name);}
    return;
  }
  if(!m||snap||m.gone!==undefined){
    const fresh=restObject(name,holder,held);
    if(!snap){fresh.fromScale=-.98*object.scale.x;fresh.left=1;object.scale.setScalar(.02*object.scale.x);}
    return;
  }
  if(m.holder!==holder){
    m.holder=holder;
    const changed=m.by!==held?.role;
    m.from.subVectors(m.position,object.position);
    m.fromTurn.copy(object.quaternion).invert().multiply(m.turn);
    m.fromScale=m.scale-object.scale.x;
    m.left=1;m.at=0;
    if(changed){m.giver=m.held;m.taker=held||null;m.start=m.position.clone();m.lifted=false;}
    // Straight from the table it is taken up once the hand is there; one thing after another.
    m.wait=changed&&held&&!m.giver?REACH_TIME+.4*[...objectMotion.values()].filter(o=>o!==m&&o.taker&&o.taker.role===held.role&&o.at<o.wait&&!o.giver).length:0;
    // From much further away nobody can have handed it over: it grows at its new place rather than fly through the church.
    if(m.from.length()>1.9){m.from.set(0,0,0);m.fromTurn.identity();m.fromScale=-.98*object.scale.x;m.giver=m.taker=null;m.wait=0;}
  }
  m.by=held?.role;m.held=held||null;
  if(m.left>0||m.giver||m.taker){
    m.at+=dt;
    m.left=1-Math.max(0,Math.min(1,(m.at-m.wait)/MOVE_TIME));
    const rest=softly(m.left);
    // On the table until the hand has it, even if whoever takes it is still moving.
    if(m.wait&&m.at<m.wait&&m.start)object.position.copy(m.start);
    else{
      if(m.wait&&m.start&&!m.lifted){m.from.subVectors(m.start,object.position);m.lifted=true;}
      // Lifted over the edge of the table, never through it: up first when put down, down last when taken up.
      const [x,y]=m.from.y<-.02?[softly((m.left-.05)/.65),softly((m.left-.4)/.6)]:m.from.y>.02?[softly((m.left-.35)/.65),softly(m.left/.6)]:[rest,rest];
      object.position.x+=m.from.x*x;object.position.z+=m.from.z*x;
      object.position.y+=m.from.y*y+(m.giver||m.taker?.05*Math.sin(Math.PI*rest):0);
    }
    object.quaternion.multiply(new THREE.Quaternion().slerp(m.fromTurn,rest));
    object.scale.setScalar(object.scale.x+m.fromScale*rest);
    if(m.at>m.wait+MOVE_TIME+RELEASE_TIME)m.giver=m.taker=null;
    if(!m.left)m.lifted=false;
  }
  m.position.copy(object.position);m.turn.copy(object.quaternion);m.scale=object.scale.x;
}
// In the game `figures.player` is a second name for a figure that is already there under its own role or in the pews.
const sameAsRole=role=>role==='player';
// The hands go with what they take up or put down.
function reachForObjects(dt){
  const best=new Map();
  // onTable: 1 while it stands on something, 0 in the hands.
  const want=(held,name,weight,onTable)=>{
    if(!held||weight<=0||!figures[held.role]?.root.visible)return;
    const known=best.get(held.role);
    if(!known||weight>known.weight+.001)best.set(held.role,{name,weight,plan:held.plan,onTable});
  };
  for(const [name,m] of objectMotion){
    if(m.taker&&m.left>0)want(m.taker,name,softly(m.at/Math.max(.2,m.wait||MOVE_TIME)),m.giver?0:softly(m.left));
    if(m.giver)want(m.giver,name,m.taker?softly(m.left):softly((m.wait+MOVE_TIME+RELEASE_TIME-m.at)/RELEASE_TIME),m.taker?0:1-softly(m.left));
  }
  for(const [role,figure] of Object.entries(figures)){
    if(!figure.root.visible||sameAsRole(role))continue;
    const to=best.get(role);
    if(to)PeopleModels.reach(figure,to.plan,to.name,objects[to.name].getWorldPosition(new THREE.Vector3()),to.weight,dt,to.onTable);
    PeopleModels.followArms(figure,dt,!!to);
  }
}
// Mouths move while their owners speak or sing: the voice that is heard, otherwise whoever's line it is.
const mouthOpen=new WeakMap();
function moveMouths(dt,step,speaking){
  const lines=speaking.filter(([role,text,,b])=>(spokenBy?role===spokenBy:progress3d<b)&&!/silen/i.test(text));
  const people=lines.find(([role])=>role==='ppl'),song=line=>/♪/.test(line[1]);
  const voice=(figure,line)=>{
    let open=0;
    if(line&&figure.root.visible){
      // Syllables of uneven length; sung ones are longer. No two people move alike.
      const t=swayTime*(song(line)?.45:1),own=figure.app.seed%97;
      open=Math.max(0,.3+.45*Math.sin(t*12.5+own)+.35*Math.sin(t*7.7+own*2));
    }
    const was=mouthOpen.get(figure)||0;
    if(!open&&!was)return;
    const now=was+(open-was)*(1-Math.exp(-22*dt));
    mouthOpen.set(figure,now<.01&&!open?0:now);
    PeopleModels.talk(figure,now<.01&&!open?0:now);
  };
  for(const [role,figure] of Object.entries(figures)){
    if(sameAsRole(role))continue;
    // The Priest sings along, but does not answer himself.
    voice(figure,lines.find(line=>line[0]===role)||people&&(role!=='P'||song(people))&&people);
  }
  for(const person of congregation)voice(person.figure,people);
}
function settleScene(dt,propStates,hostRaised){
  const snap=snapScene||!!performanceCheck,seconds=dt*Math.max(1,Number($('rate').value)||1);
  snapScene=false;
  // In the game the player can be one of the congregation, and must not be led over twice.
  // While the Mass is paused only those go on whom the game itself is moving, such as the player on the way to a place.
  const inGame=typeof game!=='undefined'&&game,paused=!playing3d&&(!inGame||game.phase==='mass');
  const moved=role=>!!inGame&&!!game.overrides?.[role];
  const live=new Set(Object.keys(figures).filter(moved).map(role=>figures[role]));
  for(const figure of new Set([...Object.values(figures),...congregation.map(person=>person.figure)])){
    if(figure.root.visible)PeopleModels.settle(figure,paused&&!live.has(figure)?0:seconds,snap);
    else PeopleModels.unsettle(figure);
  }
  // The hands may be on their way: what they hold goes with them.
  for(const role of Object.keys(heldPlans))placeHeldObjects(role);
  if(propStates.mitre.by==='P'&&objects.mitre.visible)PeopleModels.placeWorn(figures.P,objects.mitre);
  // Led over whenever it comes into other hands, or is held in another way.
  const inHand={};
  for(const [role,plan] of Object.entries(heldPlans))for(const name of Object.keys(plan.at))inHand[name]={role,plan};
  const holderOf=name=>{const {by,at,slide}=propStates[name],hand=inHand[name];return hand?hand.role+figures[hand.role].gesture:by||String(slide?slide.from.by?slide.to:'slide':at);};
  for(const name of Object.keys(PROP_DEF))settleObject(name,holderOf(name),inHand[name],paused&&!moved(propStates[name].by)?0:seconds,snap);
  // The host lies on the paten, unless the Priest holds it up by itself.
  if(!hostRaised){
    objects.host.visible=objects.bread.visible;
    objects.host.position.copy(objects.bread.position).add(new THREE.Vector3(0,.055*objects.bread.scale.x,0));
    objects.host.scale.copy(objects.bread.scale);
  }
  const hostMotion=objectMotion.get('host');
  if(hostRaised||hostMotion&&(hostMotion.holder!=='paten'||hostMotion.left||hostMotion.giver))settleObject('host',hostRaised?'P'+figures.P.gesture:'paten',hostRaised?inHand.host:null,paused&&!moved('P')?0:seconds,snap);
  else if(objects.host.visible)restObject('host','paten',null);
  reachForObjects(paused?0:seconds);
  if(objects.corpusCanopy?.visible)objects.corpusCanopy.rotation.y=figures.P.root.rotation.y;
}
function setText(id,text){if($(id).textContent!==text)$(id).textContent=text;}
function renderFrame(dt=1/60){
  if(!performanceCheck&&typeof PracticeRoom!=='undefined'&&PracticeRoom.takeover(dt))return;
  releaseCamera();
  PeopleModels.pump(8,6);
  const step=STEPS[cur3d];
  const corpus=scenario.options.rite==='corpus';
  const doorTurn=(step.tabernacle||[]).some(([a,b])=>progress3d>=a&&progress3d<=b)?-1.2:0;
  if(tabernacleDoor)tabernacleDoor.rotation.y+=(doorTurn-tabernacleDoor.rotation.y)*(snapScene?1:1-Math.exp(-6*dt));
  const elapsed=stepStart[cur3d]+step.dur*progress3d;
  // The clock of the rite slows down while it waits for somebody walking, and stops while a line is spoken; swinging,
  // breathing and smoke go on. When the viewer pauses they stop too.
  if(elapsed!==swayAt||playing3d&&speechBusy)swayTime+=dt*(playing3d?Number($('rate').value)||1:1);
  heldTime=elapsed!==swayAt?0:playing3d?heldTime+dt:heldTime;
  standingStill=heldTime>.1;
  swayAt=elapsed;
  const positions={},spots={},propStates={};
  const actionTexts=[];
  // positions: places on the reference plan, for the rules of the rite; spots: metres on the floor, where they are seen.
  for(const role of Object.keys(ACTORS)){
    positions[role]=actorAt(cur3d,role,progress3d);
    spots[role]=walkSpot(cur3d,role,progress3d);
  }
  for(const name of Object.keys(PROP_DEF))propStates[name]=propAt(cur3d,name,progress3d,positions);
  const held=planHeld(step,propStates);
  heldPlans={};
  for(const role of Object.keys(ACTORS)){
    const figure=figures[role];
    const p=positions[role];
    figure.root.visible=scenario.visible.has(role)&&(p[1]<842||corpus);
    if(!figure.root.visible)continue;
    const spot=spots[role];
    figure.root.position.copy(onFloor(spot));
    const action=(step.acts?.[role]||[]).find(([,a,b])=>progress3d>=a&&progress3d<=b)?.[0]||'';
    const towards=plan=>{const at=floorAt(plan);return Math.atan2(at[0]-spot[0],at[1]-spot[1]);};
    const walked=walkedBy(cur3d,role,progress3d);
    const walking=walkedBy(cur3d,role,Math.min(1,progress3d+.008))-walked>.00075;
    if(walking)figure.root.rotation.y=walkHeading(cur3d,role,progress3d);
    else if(p[1]>300)figure.root.rotation.y=Math.PI;
    else figure.root.rotation.y=0;
    if(/profound bow|kisses|genuflects/.test(action))figure.root.rotation.y=towards([500,170]);
    const facing=!walking&&(step.face?.[role]||[]).find(([,a,b])=>progress3d>=a&&progress3d<=b);
    if(facing)figure.root.rotation.y=towards(facing[0]);
    if(role==='P'&&step.title==='The Gospel'&&scenario.options.deacon)figure.root.rotation.y=towards(AMBO);
    const orans=(step.orans?.[role]||[]).some(([a,b])=>progress3d>=a&&progress3d<=b);
    const atSeat=Math.hypot(p[0]-HOME[role][0],p[1]-HOME[role][1])<15;
    const posture=postureAt(cur3d,progress3d).name;
    const layInPew=['L','L2','Ps','U','E'].includes(role)&&p[1]>310&&!walking;
    const seated=posture==='sit'&&atSeat&&!walking&&!(role==='P'&&step.key===14&&!scenario.options.bishop);
    const kneelingServer=ALB_ROLES.includes(role)&&posture==='kneel'&&!walking;
    const kneeling=!walking&&(step.kneel?.[role]||[]).some(([a,b])=>progress3d>=a&&progress3d<=b);
    const carryingLight=corpus&&scenario.options.corpusTorches&&(role==='C1'||role==='C2');
    const hold=held.names[role]&&PeopleModels.holdPlan(held.names[role],
      {action,sitting:seated||layInPew&&posture==='sit',lift:held.lifts[role],pastor:role==='P'});
    if(hold)heldPlans[role]=hold;
    pose(figure,layInPew?posture:seated?'sit':kneelingServer||kneeling?'kneel':'stand',action,walking&&!standingStill?walked/WALK_PACE:swayTime,walking&&!standingStill,orans,
      {pew:layInPew,handCandle:carryingLight,hold});
    if(figure.veil)figure.veil.visible=(step.veil?.[role]||[]).some(([a,b])=>progress3d>=a&&progress3d<=b);
    if(action)actionTexts.push(ROLE_NAMES[role]+': '+action);
  }
  if(objects.corpusCanopy){
    const canopy=objects.corpusCanopy;
    canopy.visible=corpus&&scenario.options.corpusCanopy&&figures.P.root.visible;
    if(canopy.visible){
      canopy.position.copy(figures.P.root.position);
      canopy.rotation.y=figures.P.root.rotation.y;
    }
  }
  updateCrossVeil(step);
  updatePeople(step,swayTime);
  for(const name of Object.keys(PROP_DEF)){
    const state=propStates[name];
    const p=resolveProp(state,positions,name);
    const object=objects[name];
    object.visible=!state.h&&(!state.by||scenario.visible.has(state.by)&&figures[state.by].root.visible)&&(p[1]<842||corpus);
    placeObject(name,state,p,positions,spots);
    object.rotation.set(0,0,0);
    if(name==='missal'){
      const open=!state.by&&Math.abs(p[0]-500)<110&&p[1]>130&&p[1]<210;
      object.userData.open.visible=open;object.userData.closed.visible=!open;
    }
    if(name==='bcandle')object.userData.flame.visible=state.by==='GP';
    // The corporal is unfolded only on the altar.
    object.scale.setScalar(name==='corporal'&&Math.abs(p[0]-500)>120?PeopleModels.CORPORAL_FOLDED:PeopleModels.HELD[name]?.scale||1);
    if(name==='mitre'&&state.by==='P'&&object.visible)PeopleModels.placeWorn(figures.P,object);
  }
  // Carried objects swing, turn and rise with the hands that hold them. The thurible swings forwards while incensing.
  const incensing=(step.acts?.[propStates.thurible.by]||[]).some(([text,a,b])=>progress3d>=a&&progress3d<=b&&/incenses/i.test(text));
  heldSwing=incensing?[-.35+Math.sin(swayTime*5)*.45,0]:[0,Math.sin(swayTime*5)*.18];
  for(const role of Object.keys(heldPlans))placeHeldObjects(role);
  const hostRaised=!!heldPlans.P?.at.host;
  // On Good Friday there is no paten: the Host shown to the people comes from the ciborium.
  objects.host.visible=hostRaised||objects.bread.visible;
  if(!hostRaised){
    objects.host.position.copy(objects.bread.position).add(new THREE.Vector3(0,.055,0));
    objects.host.rotation.set(0,0,0);
  }
  const smoking=scenario.options.incense&&(step.smoke||[]).some(([,a,b])=>progress3d>=a&&progress3d<=b);
  objects.bell.visible=scenario.options.servers;
  objects.bell.rotation.z=(step.bell||[]).some(([a,b])=>progress3d>=a&&progress3d<=b)?Math.sin(swayTime*50)*.35:0;
  const speaking=(step.say||[]).filter(([, ,a,b])=>progress3d>=a&&progress3d<=b);
  moveMouths(dt,step,speaking);
  const caption=speechCaption(speaking);
  if($('caption').textContent!==caption)$('caption').textContent=caption;
  const posture=postureAt(cur3d,progress3d).name;
  // The page is only touched where something changed; otherwise the browser would lay it out again for every frame.
  setText('posture3d',{stand:'Standing',sit:'Seated',kneel:'Kneeling'}[posture]+(step.special?.type==='communion'?'; communicants approach standing.':step.special?.type==='ashes'?'; the faithful come forward for the ashes.':'.'));
  setText('actions3d',actionTexts.join(' / '));
  const place=String(Math.round(elapsed/TOTAL*10000));
  if($('timeline').value!==place)$('timeline').value=place;
  const format=seconds=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
  setText('time',`${format(elapsed)} / ${format(TOTAL)}`);
  $('previous').disabled=cur3d===0&&progress3d===0;
  const showLabels=$('labels').checked&&!(typeof MassTrailer!=='undefined'&&MassTrailer.isActive());
  sceneLabels.forEach(l=>{l.visible=showLabels;});
  objects.bell.position.copy(world([660,245]));
  if(typeof gameBeforeRender==='function')gameBeforeRender(dt,positions,spots);
  const snapped=snapScene,atOnce=snapped||calmMotion();
  settleScene(dt,propStates,hostRaised);
  // The smoke rises from where the thurible is seen.
  smokeParticles.forEach((particle,i)=>{
    particle.visible=smoking;
    if(!smoking)return;
    const t=(swayTime*.65+i/smokeParticles.length)%1;
    particle.position.copy(objects.thurible.position);
    particle.position.add(new THREE.Vector3(Math.sin(i+swayTime)*t*.22,t*1.2-.4,Math.cos(i)*t*.2));
    particle.scale.setScalar(1+t*2.5);
    particle.material.opacity=(1-t)*.22;
  });
  updateTraining();
  const trailerActive=typeof MassTrailer!=='undefined'&&MassTrailer.isActive();
  if(!performanceCheck&&!trailerActive)updateFollow(dt,atOnce);
  if(!trailerActive)controls.update();
  if(performanceCheck){
    camera3d.position.set(18,17,23);controls.target.set(0,1,-1);camera3d.fov=45;
    camera3d.updateProjectionMatrix();camera3d.lookAt(controls.target);
    for(const figure of Object.values(figures)){figure.head.visible=true;figure.body.visible=true;}
  }else if(trailerActive){
    MassTrailer.overrideCamera(dt);
  }else if(typeof gameCameraOverride==='function')gameCameraOverride(dt);
  showCamera(dt,snapped||!!performanceCheck||trailerActive||typeof PracticeRoom!=='undefined'&&PracticeRoom.isOpen());
  updateWallFade(dt,snapped);
  updateSanctuaryRipples(performance.now());
  if(typeof updateParishPreview==='function')updateParishPreview(dt);
  // Returns how much of the church the frame left visible (1 unless highlight mode faded it).
  const draw=()=>{
    if(performanceCheck){renderer.render(scene,camera3d);return 1;}
    const shown=typeof gameRender==='function'&&gameRender();
    if(!shown){renderer.render(scene,camera3d);return 1;}
    return shown;
  };
  if(typeof SceneRealism!=='undefined'&&SceneRealism.active())SceneRealism.render(draw,dt);
  else draw();
}

const sanctuaryRipples=[];
function spawnSanctuaryRipple(pos,color=0xffd54f,scaleMax=5){
  if(typeof scene==='undefined'||!scene||!pos)return;
  const geom=new THREE.RingGeometry(.14,.34,28);
  const mat=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false});
  const mesh=new THREE.Mesh(geom,mat);
  mesh.rotation.x=-Math.PI/2;
  mesh.position.set(pos.x,(pos.y||0)+.06,pos.z);
  mesh.renderOrder=6;
  scene.add(mesh);
  sanctuaryRipples.push({mesh,birth:performance.now(),duration:1400,scaleMax});
}
function updateSanctuaryRipples(now){
  for(let i=sanctuaryRipples.length-1;i>=0;i--){
    const r=sanctuaryRipples[i];
    const age=now-r.birth;
    if(age>=r.duration){
      scene.remove(r.mesh);
      r.mesh.geometry.dispose();
      r.mesh.material.dispose();
      sanctuaryRipples.splice(i,1);
    }else{
      const p=age/r.duration;
      const s=1+p*(r.scaleMax-1);
      r.mesh.scale.set(s,s,s);
      r.mesh.material.opacity=(1-p)*.9;
    }
  }
}

function showStep(){
  const step=STEPS[cur3d];
  $('part3d').textContent=step.part;
  $('title3d').textContent=step.title;
  $('rubric3d').textContent=step.text;
  $('reference3d').textContent=step.ref;
  [...$('stepList').querySelectorAll('button')].forEach((button,i)=>button.classList.toggle('active',i===cur3d));
  $('previous').disabled=cur3d===0&&progress3d===0;
  $('next3d').disabled=cur3d===STEPS.length-1;
}
function jump(index,u=0){
  resetSpeech();
  snapScene=true;
  cur3d=Math.max(0,Math.min(STEPS.length-1,index));
  progress3d=Math.max(0,Math.min(1,u));
  showStep();
  renderFrame();
}
function setPlaying(value){
  if(value&&typeof parishEditorOpen==='function'&&parishEditorOpen())return;
  if(!value)resetSpeech();
  else if((speechUtterance||recording)&&!speechBusy)resetSpeech();
  playing3d=value;
  $('play3d').textContent=value?'Pause':'Play';
}
function applySetup(){
  if(typeof MassTrailer!=='undefined'&&MassTrailer.isFull())return;
  const key=STEPS[cur3d]?.key??0;
  setPlaying(false);
  const requested=Object.fromEntries(['deacon','lector','incense','bothKinds'].map(id=>[id,$(id).checked]));
  requested.serverCount=Number($('serverCount').value);
  if($('readerCount'))requested.readerCount=Number($('readerCount').value);
  for(const id of ['lectorProcession','collection','emhc','reservedCommunion'])if($(id))requested[id]=$(id).checked;
  for(const id of ['crucifix','crossStand'])if($(id))requested[id]=$(id).value;
  if(typeof gameScenarioOptions==='function')Object.assign(requested,gameScenarioOptions());
  scenario=buildScenario(requested);
  const corpus=scenario.options.rite==='corpus';
  if(objects.corpusGround)objects.corpusGround.visible=corpus;
  if(objects.corpusStations)objects.corpusStations.visible=corpus&&scenario.options.corpusStations;
  if(objects.corpusCanopy)objects.corpusCanopy.visible=false;
  for(const id of ['incense','bothKinds'])$(id).checked=scenario.options[id];
  $('incense').disabled=!scenario.options.servers;
  $('bothKinds').disabled=!scenario.options.deacon;
  placeCrucifix(scenario.options.crucifix);
  if(figures.P)applyAppearance(readAppearance());
  for(const option of $('camera').options){
    if(figures[option.value])option.disabled=!scenario.visible.has(option.value);
  }
  if(figures[cameraMode]&&!scenario.visible.has(cameraMode))setCamera('P');
  const notes=[];
  if(scenario.note)notes.push(scenario.note);
  else if(!scenario.options.deacon)notes.push('Priest proclaims the Gospel, raises both vessels and dismisses the people.');
  if(!scenario.options.servers)notes.push('Priest or Deacon prepares the altar; fixtures stay in place. No incense or bell.');
  if(!scenario.options.lector)notes.push('Priest proclaims the readings and leads the Psalm.');
  if(scenario.options.rite!=='mass'){notes.length=0;notes.push(scenario.note);}
  if(!notes.length)notes.push('Priest, Deacon, lay readers and altar servers share their proper duties.');
  $('scenarioNote').textContent=notes.join(' ');
  $('serverAssignments').textContent=scenario.assignments.length
    ?scenario.assignments.join(' ')
    :'No altar servers: the Priest or Deacon handles the preparation.';
  for(const role of ['P',...SERVER_ROLES]){
    const text=role==='T'&&!scenario.options.incense?'Assistant':ROLE_NAMES[role];
    // Labels are rebuilt only when the displayed duty changes.
    const figure=figures[role];
    if(figure.root.userData.labelText!==text){
      figure.root.remove(figure.label);
      sceneLabels.splice(sceneLabels.indexOf(figure.label),1);
      figure.label.material.map.dispose();
      figure.label.material.dispose();
      figure.label=label(text,new THREE.Vector3(0,2,0));
      figure.root.add(figure.label);
      figure.root.userData.labelText=text;
    }
  }
  $('stepList').replaceChildren();
  let part='';
  STEPS.forEach((step,i)=>{
    if(step.part!==part){
      const heading=document.createElement('h3');heading.textContent=step.part;
      $('stepList').appendChild(heading);part=step.part;
    }
    const button=document.createElement('button');
    button.type='button';button.textContent=step.title;
    button.onclick=()=>jump(i);
    $('stepList').appendChild(button);
  });
  // Rites use different key types (numbers for Mass, strings for others); fall back to the first step.
  let index=STEPS.findIndex(step=>step.key===key);
  if(index<0&&typeof key==='number'&&typeof STEPS[0]?.key==='number')index=STEPS.findIndex(step=>step.key>=key);
  jump(index<0?(typeof key==='number'&&typeof STEPS[0]?.key==='number'?STEPS.length-1:0):index);
  if(featuresReady){refreshTraining();refreshSpeechStatus();}
  if(typeof MassTrailer!=='undefined'&&MassTrailer.isAttract())MassTrailer.resyncAttract();
}

let sunLight=null, skyLight=null, graphicsProfile=null;
let performanceCheck=null,performanceRecommendation=null;
function performanceStatus(text){
  $('performanceStatus').textContent=text;
}
function performanceBusy(busy){
  $('graphicsDetail').disabled=busy;$('peopleDetail').disabled=busy;
  $('checkPerformance').disabled=busy;$('cancelPerformance').hidden=!busy;
}
function finishPerformanceCheck(text,recommendation=null){
  const saved=performanceCheck.saved;
  performanceCheck=null;
  applyGraphics(saved.profile,saved.people);
  camera3d.position.copy(saved.position);controls.target.copy(saved.target);
  camera3d.fov=saved.fov;camera3d.updateProjectionMatrix();
  controls.enabled=saved.enabled;controls.enableDamping=saved.damping;controls.update();
  for(const [element,inert] of saved.inert)element.inert=inert;
  if(saved.resumeGame)saved.resumeGame();
  if(saved.playing)setPlaying(true);
  if(saved.wasAttract&&typeof MassTrailer!=='undefined')MassTrailer.startAttract();
  performanceRecommendation=recommendation;
  performanceBusy(false);
  $('applyPerformance').hidden=!recommendation;
  performanceStatus(text);
}
function cancelPerformanceCheck(message='Check cancelled. Your original settings are restored.'){
  if(performanceCheck)finishPerformanceCheck(message);
}
function startPerformanceCheck(){
  if(performanceCheck||document.hidden)return;
  const wasAttract=typeof MassTrailer!=='undefined'&&MassTrailer.isAttract();
  if(typeof MassTrailer!=='undefined'){
    if(MassTrailer.isFull())MassTrailer.close();
    MassTrailer.stopAttract();
  }
  const post=renderer.capabilities.isWebGL2&&renderer.extensions.has('EXT_color_buffer_float');
  const candidates=GRAPHICS_CHECK_CANDIDATES.filter(candidate=>post||!GRAPHICS_PROFILES[candidate.detail].post);
  const saved={profile:graphicsProfile,people:peopleLevel.id,playing:playing3d,wasAttract,
    ...cameraGoal(),fov:camera3d.fov,
    enabled:controls.enabled,damping:controls.enableDamping,inert:[]};
  if(typeof pauseGameForPerformance==='function')saved.resumeGame=pauseGameForPerformance();
  setPlaying(false);controls.enabled=false;controls.enableDamping=false;
  let branch=$('checkPerformance').closest('.performance-options');
  while(branch.parentElement){
    for(const sibling of branch.parentElement.children){
      if(sibling===branch||['SCRIPT','STYLE','LINK'].includes(sibling.tagName))continue;
      saved.inert.push([sibling,sibling.inert]);sibling.inert=true;
    }
    branch=branch.parentElement;
    if(branch===document.body)break;
  }
  performanceCheck={run:new GraphicsPerformanceCheck(candidates),saved};
  performanceRecommendation=null;$('applyPerformance').hidden=true;
  performanceBusy(true);
  performanceStatus('Preparing a populated whole-church view. Playback and timers are paused. Keep this tab visible.');
}
function samplePerformanceCheck(now){
  if(!performanceCheck)return;
  if(document.hidden){cancelPerformanceCheck('Check cancelled because the tab was hidden. Your original settings are restored.');return;}
  const run=performanceCheck.run;
  const unsupported=run.stage!=='next'&&graphicsProfile.post&&!SceneRealism.postActive();
  const event=unsupported?run.finish('unsupported'):run.update(now,PeopleModels.pending()===0);
  if(!event)return;
  if(event.type==='candidate'){
    const candidate=event.candidate;
    performanceStatus(`Checking ${run.index+1}/${run.candidates.length}: Detail ${candidate.detail}, People ${candidate.people}...`);
    applyGraphics(GRAPHICS_PROFILES[candidate.detail],candidate.people);
  }else if(event.type==='error'){
    finishPerformanceCheck(event.message+' Your original settings are restored.');
  }else{
    const result=event.recommendation;
    if(!result){finishPerformanceCheck('The check could not measure a supported combination. Your original settings are restored.');return;}
    const detail=GRAPHICS_PROFILES[result.detail].name.split(' (')[0],people=PEOPLE_LEVELS[result.people].name.split(' (')[0];
    const timing=`about ${Math.round(result.fps)} fps here; 90% of frames within ${result.p90.toFixed(1)} ms`;
    const warning=result.smooth?'Other views may be slower.':'The minimum did not reach 40 fps; display frame-rate caps can affect this result.';
    finishPerformanceCheck(`Recommend Detail ${detail}, People ${people} (${timing}). ${warning} Original settings and view restored; use the recommendation to keep it.`,result);
  }
}
function usePerformanceRecommendation(){
  if(!performanceRecommendation||performanceCheck)return;
  const {detail,people}=performanceRecommendation;
  GraphicsDetail.store(detail);PeopleDetail.store(people);
  $('graphicsDetail').value=detail;$('peopleDetail').value=people;
  applyGraphics(GRAPHICS_PROFILES[detail],people);
  startAutoDetail(detail);
  $('applyPerformance').hidden=true;
  performanceStatus('Recommendation applied and saved. Antialiasing changes take effect after a reload.');
}
// Detail on Auto: measure real frames in use and adjust (AutoDetailTuner in mass-graphics.js).
let autoTuner=null;
function showAutoDetail(){
  const option=$('graphicsDetail')?.querySelector('option[value="auto"]');
  if(option)option.textContent=autoTuner?`Auto (${AUTO_STEPS[autoTuner.step].label})`:'Auto';
}
function startAutoDetail(choice){
  autoTuner=choice==='auto'?GraphicsDetail.autoTuner():null;
  showAutoDetail();
}
function tuneAutoDetail(dt){
  if(!autoTuner)return;
  const ready=!performanceCheck&&!document.hidden&&PeopleModels.pending()===0&&
    !(typeof PracticeRoom!=='undefined'&&PracticeRoom.isOpen());
  const saved=autoTuner.saved,step=autoTuner.update(dt,ready,!(typeof game!=='undefined'&&game.active));
  if(autoTuner.saved!==saved)GraphicsDetail.storeAutoResult(autoTuner.saved);
  if(step===null)return;
  applyGraphics(AUTO_STEPS[step]);
  showAutoDetail();
}
function applyPeopleLevel(choice){
  if(typeof PeopleModels==='undefined')return;
  peopleLevel=PeopleDetail.level(choice,graphicsProfile);
  for(const figure of [...Object.values(figures),...congregation.map(person=>person.figure)])PeopleModels.schedule(figure,peopleLevel);
}
// Detail level: pixel ratio, shadows, crowd size, materials and (Ultra and above) mass-realism.js.
// Antialiasing is fixed when the page loads.
function applyGraphics(profile,peopleChoice=PeopleDetail.storedChoice()){
  graphicsProfile=profile;
  if(skyLight)skyLight.intensity=profile.textures?.72:.85;
  if(sunLight)sunLight.intensity=profile.textures?1.02:.9;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,profile.pixelRatio));
  if(renderer.shadowMap.enabled!==profile.shadows){
    renderer.shadowMap.enabled=profile.shadows;
    scene.traverse(object=>{
      if(!object.material)return;
      for(const m of [].concat(object.material))m.needsUpdate=true;
    });
  }
  if(sunLight&&sunLight.shadow.mapSize.x!==profile.shadowSize){
    sunLight.shadow.mapSize.set(profile.shadowSize,profile.shadowSize);
    if(sunLight.shadow.map){sunLight.shadow.map.dispose();sunLight.shadow.map=null;}
  }
  congregation.forEach((person,i)=>{
    const hidden=person.figure!==figures.player&&typeof crowdVisible==='function'?!crowdVisible(i,profile.crowd):false;
    person.figure.root.userData.gfxHidden=hidden;
    if(hidden){person.figure.root.visible=false;scene.remove(person.figure.root);}
    else if(!person.figure.root.parent)scene.add(person.figure.root);
  });
  applyPeopleLevel(peopleChoice);
  ChurchMaterials.configure(scene,renderer,profile);
  if(typeof RealParishShells!=='undefined')RealParishShells.setTextureQuality(profile);
  if(typeof SceneRealism!=='undefined')SceneRealism.configure({scene,renderer,camera:camera3d,THREE,overlay:sceneLabels,
    windows:()=>windowsGroup,walls:()=>fadingWalls.map(w=>w.mesh),
    dynamic:()=>[...Object.values(figures).map(f=>f.root),...congregation.map(p=>p.figure.root)]},profile);
  if(typeof GraphicsDetail!=='undefined')GraphicsDetail.applyTextureProviders({scene,renderer,THREE},(profile.rank||0)>=2);
  if(renderer.domElement.parentNode){
    const {width,height}=$('viewport').getBoundingClientRect();
    renderer.setSize(width,height);
  }
}

function initialise(){
  if(!THREE.OrbitControls)throw new Error('OrbitControls did not load. Keep the vendor folder beside this page.');
  scene=new THREE.Scene();
  scene.background=new THREE.Color('#ccd9de');
  const gfx=typeof GraphicsDetail!=='undefined'?GraphicsDetail.profile():{pixelRatio:2,shadows:true,shadowSize:1024,crowd:1,antialias:true};
  peopleLevel=PeopleDetail.level(PeopleDetail.storedChoice(),gfx);
  peopleBuildLevel=peopleLevel.rank>=2?PEOPLE_LEVELS.blocks:peopleLevel;
  renderer=new THREE.WebGLRenderer({antialias:gfx.antialias,alpha:false});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,gfx.pixelRatio));
  renderer.outputEncoding=THREE.sRGBEncoding;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.9;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  $('viewport').appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-label','Interactive 3D church scene');
  renderer.domElement.setAttribute('role','img');
  renderer.domElement.addEventListener('webglcontextlost',event=>{
    event.preventDefault();cancelPerformanceCheck();setPlaying(false);
    $('sceneStatus').hidden=false;
    $('sceneStatus').textContent='The browser lost its 3D graphics context. Reload this page to restore the scene.';
  });
  camera3d=new THREE.PerspectiveCamera(45,1,.1,120);
  controls=new THREE.OrbitControls(camera3d,renderer.domElement);
  controls.addEventListener('start',holdCamera);
  controls.enableDamping=true;
  controls.dampingFactor=.08;
  controls.minDistance=1.2;controls.maxDistance=55;
  controls.maxPolarAngle=Math.PI/2-.035;
  skyLight=new THREE.HemisphereLight('#fff7e9','#8b8170',.85);
  scene.add(skyLight);
  const sun=new THREE.DirectionalLight('#fff1d1',.9);
  sun.position.set(-8,18,8);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  sunLight=sun;
  Object.assign(sun.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:1,far:50});
  sun.shadow.bias=-.001;
  scene.add(sun);
  buildChurch();
  for(const role of Object.keys(ACTORS)){
    figures[role]=makeFigure(ACTORS[role].fill,role==='P'?'#d2aa86':'#b78866',role);
    const height=SERVER_HEIGHTS[role];
    if(height){figures[role].root.scale.set(height,height,height);figures[role].root.userData.baseScale=height;}
  }
  for(let y=356;y<=700;y+=34){
    for(const x of [185,255,325,395,605,675,745,815]){
      const i=congregation.length;
      const colors=['#6d899a','#997656','#767e59','#785961','#c6ac86'];
      const figure=makeFigure(colors[i%colors.length],['#c99970','#8a5538','#deb28c'][i%3],null,crowdVisible(i,gfx.crowd)?peopleBuildLevel:PEOPLE_LEVELS.blocks);
      // Deterministic mix of adults and children so every load looks the same.
      const child=i%6===3;
      const height=child?.5+(i*7%9)/100:.72+(i*13%15)/100;
      figure.root.scale.set(height,height,height);
      figure.root.userData.baseScale=height;
      congregation.push({home:[x,y],figure});
    }
  }
  // Extra people at the wall ends of full-width benches; shown only in that nave style.
  for(let y=356;y<=700;y+=68){
    for(const x of [110,890]){
      const i=congregation.length;
      const figure=makeFigure(['#7b6d8f','#5f7d6a','#a0805f'][i%3],['#c99970','#8a5538','#deb28c'][i%3],null,crowdVisible(i,gfx.crowd)?peopleBuildLevel:PEOPLE_LEVELS.blocks);
      const height=i%4===1?.55:.74+(i*11%13)/100;
      figure.root.scale.set(height,height,height);
      figure.root.userData.baseScale=height;
      congregation.push({home:[x,y],figure,outer:true});
    }
  }
  makeObjects();
  buildCorpusOutdoor();
  applyGraphics(gfx);
  if($('graphicsDetail')){
    $('graphicsDetail').value=GraphicsDetail.storedChoice();
    $('graphicsDetail').onchange=event=>{GraphicsDetail.store(event.target.value);applyGraphics(GraphicsDetail.profile(event.target.value));startAutoDetail(event.target.value);};
    startAutoDetail(GraphicsDetail.storedChoice());
  }
  if($('peopleDetail')){
    $('peopleDetail').value=PeopleDetail.storedChoice();
    $('peopleDetail').onchange=event=>{PeopleDetail.store(event.target.value);applyPeopleLevel(event.target.value);};
  }
  $('checkPerformance').onclick=startPerformanceCheck;
  $('cancelPerformance').onclick=()=>cancelPerformanceCheck();
  $('applyPerformance').onclick=usePerformanceRecommendation;
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)cancelPerformanceCheck('Check cancelled because the tab was hidden. Your original settings are restored.');
  });
  const resize=()=>{
    if(performanceCheck)cancelPerformanceCheck('Check cancelled because the viewport changed size. Your original settings are restored.');
    else if(performanceRecommendation){
      performanceRecommendation=null;$('applyPerformance').hidden=true;
      performanceStatus('The viewport changed size. Run the check again for this size.');
    }
    const {width,height}=$('viewport').getBoundingClientRect();
    camera3d.aspect=width/height;
    camera3d.updateProjectionMatrix();
    renderer.setSize(width,height);
  };
  new ResizeObserver(resize).observe($('viewport'));
  resize();
  setCamera('overview');
  applySetup();
  initialiseFeatures();
  applyAppearance(readAppearance());
  if(typeof initialiseParishEditor==='function')initialiseParishEditor();
  applyParishCameraAndShadows();
  setCamera('overview');
  for(const id of ['deacon','serverCount','lector','incense','bothKinds','crucifix','crossStand','readerCount','lectorProcession','collection','emhc','reservedCommunion',...Object.keys(APPEARANCE_DEFAULTS).map(k=>'app_'+k)])if($(id))$(id).onchange=applySetup;
  $('camera').onchange=event=>setCamera(event.target.value);
  const chooseWalking=name=>{const known=Object.hasOwn(WALK_PACES,name)?name:'natural';walkPace=WALK_PACES[known];$('walkPace').value=known;};
  try{chooseWalking(localStorage.getItem(WALK_PACE_KEY));}catch{chooseWalking('natural');}
  $('walkPace').onchange=event=>{chooseWalking(event.target.value);try{localStorage.setItem(WALK_PACE_KEY,event.target.value);}catch{}};
  $('resetCamera').onclick=()=>setCamera($('camera').value);
  $('play3d').onclick=()=>{
    if(!playing3d&&cur3d===STEPS.length-1&&progress3d>=1)jump(0);
    setPlaying(!playing3d);
  };
  $('previous').onclick=()=>jump(progress3d>.15?cur3d:cur3d-1);
  $('next3d').onclick=()=>jump(cur3d+1);
  $('timeline').oninput=()=>{
    const elapsed=Number($('timeline').value)/10000*TOTAL;
    let index=0;
    while(index<STEPS.length-1&&stepStart[index+1]<=elapsed)index++;
    jump(index,(elapsed-stepStart[index])/STEPS[index].dur);
  };
  document.addEventListener('keydown',event=>{
    if(typeof MassTrailer!=='undefined'&&MassTrailer.isFull())return;
    if(['INPUT','SELECT','BUTTON','TEXTAREA','A'].includes(event.target.tagName))return;
    if(event.code==='Space'){event.preventDefault();$('play3d').click();}
    if(event.code==='ArrowRight'){event.preventDefault();jump(cur3d+1);}
    if(event.code==='ArrowLeft'){event.preventDefault();jump(progress3d>.15?cur3d:cur3d-1);}
  });
  const raycaster=new THREE.Raycaster();
  let down=null;
  renderer.domElement.addEventListener('pointerdown',event=>{down=[event.clientX,event.clientY];});
  renderer.domElement.addEventListener('pointerup',event=>{
    if(!down||Math.hypot(event.clientX-down[0],event.clientY-down[1])>5||event.button!==0)return;
    const rect=renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1),camera3d);
    if(typeof gamePick==='function'&&gamePick(raycaster,event))return;
    const hits=raycaster.intersectObjects(Object.values(figures).filter(f=>f.root.visible).map(f=>f.root),true);
    for(const hit of hits){
      let root=hit.object;
      while(root&&!root.userData.role)root=root.parent;
      if(root){
        const role=root.userData.role;
        if(!$('camera').querySelector(`option[value="${role}"]`)){
          const option=document.createElement('option');option.value=role;option.textContent='Follow '+ROLE_NAMES[role].toLowerCase();
          $('camera').appendChild(option);
        }
        setCamera(role);break;
      }
    }
  });
  $('sceneStatus').hidden=true;
  let previousTime=performance.now();
  function frame(now){
    const frameMs=now-previousTime,dt=Math.min(.1,frameMs/1000);
    previousTime=now;
    // Asked for first, so that an error in one frame cannot stop the picture for good.
    requestAnimationFrame(frame);
    if(!performanceCheck&&!(typeof PracticeRoom!=='undefined'&&PracticeRoom.isOpen())&&typeof MassTrailer!=='undefined'&&MassTrailer.isActive()){
      MassTrailer.update(dt);
    }else if(playing3d&&!speechBusy){
      const from=stepStart[cur3d]+progress3d*STEPS[cur3d].dur,seconds=dt*Number($('rate').value);
      // Time only goes on as far as the figures get at a walking pace.
      const pace=time=>paceClock(from,time,seconds);
      let elapsed=pace(from+seconds);
      elapsed=Math.min(elapsed,TOTAL);
      if(typeof gameTimeLimit==='function')elapsed=Math.min(elapsed,gameTimeLimit(elapsed));
      const old=cur3d;
      elapsed=interceptSpeech(elapsed,pace);
      while(cur3d<STEPS.length-1&&elapsed>=stepStart[cur3d+1])cur3d++;
      progress3d=(elapsed-stepStart[cur3d])/STEPS[cur3d].dur;
      if(old!==cur3d)showStep();
      if(elapsed>=TOTAL&&!speechBusy)setPlaying(false);
    }
    renderFrame(dt);
    samplePerformanceCheck(now);
    tuneAutoDetail(frameMs);
  }
  requestAnimationFrame(frame);
}

try{
  initialise();
}catch(error){
  console.error('3D Mass could not start:',error);
  // Leave no half-built scene behind, so pages that check `scene` know the 3D view is unavailable.
  scene=null;
  renderer=undefined;
  const status=$('sceneStatus');
  status.hidden=false;
  status.textContent='Unable to start the 3D scene: '+error.message+' ';
  const floorPlan=document.createElement('a');
  floorPlan.href='mass-animation.html';
  floorPlan.textContent='Open the original floor-plan view';
  status.append(floorPlan,document.createTextNode(', or try a browser with WebGL (3D graphics) enabled.'));
  $('play3d').disabled=true;
}
