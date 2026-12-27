'use strict';
const assert=require('node:assert/strict');
globalThis.THREE=require('./vendor/three.min.js');
const {PeopleModels,PEOPLE_LEVELS,peopleAppearance,choosePeopleLevel}=require('./mass-people.js');
const {GRAPHICS_CHECK_CANDIDATES,GRAPHICS_PROFILES}=require('./mass-graphics.js');

const levels=Object.values(PEOPLE_LEVELS);
const app=peopleAppearance({seed:'bishop-test',role:'P',vest:'chasuble',colour:'#884422'});
assert.equal(choosePeopleLevel('auto','low'),PEOPLE_LEVELS.blocks);
assert.equal(choosePeopleLevel('auto','standard'),PEOPLE_LEVELS.natural);
assert.equal(choosePeopleLevel('simple','low'),PEOPLE_LEVELS.simple,'existing explicit choices are preserved');
for(const candidate of GRAPHICS_CHECK_CANDIDATES){
  assert.ok(GRAPHICS_PROFILES[candidate.detail]&&PEOPLE_LEVELS[candidate.people],'every benchmark combination is selectable');
}
let previous=0,blockTriangles=0;
for(const level of levels){
  const {parts,triangles}=PeopleModels.buildParts(app,level);
  assert.ok(triangles>previous,level.id+' should add geometry detail');
  previous=triangles;
  if(level.blocks)blockTriangles=triangles;
  if(level.id==='simple')assert.ok(blockTriangles<triangles/5,'Blocks needs less than one fifth of Simple geometry');
  assert.ok(parts.length>0);
  for(const part of parts){
    const position=part.geometry.attributes.position.array;
    for(const value of position)assert.ok(Number.isFinite(value),level.id+' generated a non-finite position');
    const weights=part.geometry.attributes.skinWeight.array;
    for(let i=0;i<weights.length;i+=4)assert.equal(weights[i]+weights[i+1]+weights[i+2]+weights[i+3],255);
    if(level.blocks){
      for(const value of part.geometry.attributes.normal.array)assert.ok(value===0||Math.abs(value)===127,'Blocks uses flat axis-aligned faces');
      assert.equal(part.geometry.attributes.uv,undefined,'Blocks has no texture coordinates');
    }
    part.geometry.dispose();
  }
  const blocks=PeopleModels.createFigure({app,level:'blocks',crowd:true,castShadow:true});
  for(const mesh of blocks.meshes){
    assert.equal(mesh.material.type,'MeshLambertMaterial','Blocks uses cheaper vertex lighting');
    assert.equal(mesh.castShadow,false);
    assert.equal(mesh.receiveShadow,false);
  }
  blocks.root.userData.gfxHidden=true;
  PeopleModels.schedule(blocks,'natural');
  assert.equal(PeopleModels.pending(),0,'hidden congregants are not rebuilt');
  blocks.root.userData.gfxHidden=false;
  PeopleModels.schedule(blocks,'natural');
  assert.equal(PeopleModels.pump(0),1,'a returning congregation member can regain detail');
  assert.equal(blocks.level,PEOPLE_LEVELS.natural);
  PeopleModels.dispose(blocks);
}

const alb=peopleAppearance({seed:'senior-server',role:'S',vest:'alb'});
const figure=PeopleModels.createFigure({app:alb,level:'natural'});
assert.equal(figure.cincture.visible,true);
figure.cincture.setColour('#b3262d');
figure.cincture.visible=false;
assert.equal(figure.cincture.visible,false);
figure.pectoral.visible=true;
figure.cope.visible=true;
PeopleModels.pose(figure,'stand','',0);
PeopleModels.pose(figure,'sit','',1,false,false,{pew:true});
PeopleModels.pose(figure,'kneel','',2);
PeopleModels.pose(figure,'stand','genuflects',3);
PeopleModels.pose(figure,'stand','',4,false,true,{handCandle:true,peace:1});
// Someone who looks round and waves: half of the way, and then all of it.
{
  const hand=()=>{figure.root.updateMatrixWorld(true);return figure.bones.map(b=>b.matrixWorld.elements.slice(12,15).map(v=>Math.round(v*1000)/1000));};
  const wave=k=>{PeopleModels.pose(figure,'stand','',0,false,false,{look:[.5*k,.4*k,.3*k],hands:{'-1':[[.24,1.86,.12],[.05,1,.1],[0,0,1],.05,k]}});return Math.max(...hand().map(p=>p[1]));};
  PeopleModels.pose(figure,'stand','',0);const still=hand();
  assert.deepStrictEqual((wave(0),hand()),still,'no share of the wave changes nothing');
  assert.ok(wave(.5)<wave(1),'the hand goes up as the share grows');
  assert.deepStrictEqual((PeopleModels.pose(figure,'stand','',0),hand()),still,'and comes down again');
}
for(const [posture,action,phase,target] of [
  ['stand','blesses the people',0,[-.14,.25,.38]],
  ['stand','signs the cross',0,[-.03,.34,.21]],
  ['stand','raises the chalice',2.1],
  ['stand','extends over the altar',2.8]
]){
  PeopleModels.pose(figure,posture,action,phase);
  figure.root.updateMatrixWorld(true);
  for(const bone of figure.bones){
    for(const value of [bone.position.x,bone.position.y,bone.position.z,
      bone.quaternion.x,bone.quaternion.y,bone.quaternion.z,bone.quaternion.w]){
      assert.ok(Number.isFinite(value),action+' produced a non-finite joint transform');
    }
  }
  if(target){
    const hand=figure.bones[PeopleModels.SIDE[-1].hand].getWorldPosition(new THREE.Vector3());
    figure.chest.worldToLocal(hand);
    assert.ok(hand.distanceTo(new THREE.Vector3(...target))<1e-6,action+' wrist must reach its intended target');
  }
}
PeopleModels.schedule(figure,'lifelike');
assert.equal(PeopleModels.pending(),1);
assert.equal(PeopleModels.pump(0),1,'pump must make progress for a zero budget');
assert.equal(figure.level,PEOPLE_LEVELS.lifelike);
PeopleModels.dispose(figure);
assert.equal(PeopleModels.pending(),0);

// Both hands point and turn their palms as the pose tables say: a hand bent back at the wrist, or a right
// palm facing the wrong way, looks broken on every person at once.
const degrees=(a,b)=>a.angleTo(b)*180/Math.PI;
for(const [key,role,vest,posture,action,orans] of [
  ['prayer','S','alb','stand',''],['orans','P','chasuble','stand','',true],['raises','P','chasuble','stand','raises'],
  ['shows','P','chasuble','stand','shows'],['extended','P','chasuble','stand','extended over'],['lap','L','lay','sit','']
]){
  const look=peopleAppearance({seed:'hands-'+key,role,vest});look.joined=false;look.phase=99;
  const person=PeopleModels.createFigure({app:look,level:'simple'});
  PeopleModels.pose(person,posture,action,0,false,!!orans);
  person.root.updateMatrixWorld(true);
  const [,D,N]=PeopleModels.POSES[key],turn=person.chest.getWorldQuaternion(new THREE.Quaternion()).invert();
  for(const m of [1,-1]){
    const q=turn.clone().multiply(person.bones[PeopleModels.SIDE[m].hand].getWorldQuaternion(new THREE.Quaternion()));
    const fingers=new THREE.Vector3(m*D[0],D[1],D[2]).normalize(),palm=new THREE.Vector3(m*N[0],N[1],N[2]);
    palm.addScaledVector(fingers,-palm.dot(fingers)).normalize();
    const side=key+(m>0?' left':' right')+' hand';
    assert.ok(degrees(new THREE.Vector3(0,-1,0).applyQuaternion(q),fingers)<5,side+' points the right way');
    assert.ok(degrees(new THREE.Vector3(-m,0,0).applyQuaternion(q),palm)<5,side+' turns its palm the right way');
  }
  PeopleModels.dispose(person);
}

// Whatever is carried is really in the hands, and in front of the body, at rest, on the move and bowing.
const bearer=PeopleModels.createFigure({app:peopleAppearance({seed:'bearer',role:'S',vest:'alb'}),level:'simple'});
bearer.root.position.set(3,.32,-2);bearer.root.rotation.y=2.1;bearer.root.scale.setScalar(.9);
for(const [name,spec] of Object.entries(PeopleModels.HELD))for(const [posture,action,walking] of [['stand','',false],['stand','',true],['stand','profound bow',false],['sit','',false]]){
  const plan=PeopleModels.holdPlan([name],{action,sitting:posture==='sit'}),object=new THREE.Object3D(),where=[name,posture,action].join(' ').trim();
  PeopleModels.pose(bearer,posture,action,.4,walking,false,{hold:plan});
  assert.ok(PeopleModels.placeHeld(bearer,plan,name,object),where+' can be placed');
  bearer.root.updateMatrixWorld(true);object.updateMatrixWorld(true);
  const height=spec.grip==='pole'?null:spec.grip==='chain'?0:spec.h;
  const gaps=Object.keys(plan.hands).map(m=>{
    const palm=object.worldToLocal(bearer.bones[PeopleModels.SIDE[m].hand].localToWorld(new THREE.Vector3(0,-.09,0)));
    // A book lies tilted back: its thickness is the object's own y.
    return spec.grip==='book'?Math.max(0,Math.abs(palm.x)-spec.w):Math.hypot(palm.x,height===null?0:palm.y-height,palm.z)-(spec.w||0);
  });
  assert.ok(Math.min(...gaps)*bearer.root.scale.y<.12,where+' is held: gap '+Math.min(...gaps).toFixed(2)+' m');
  assert.ok(bearer.chest.worldToLocal(object.getWorldPosition(new THREE.Vector3())).z>.1,where+' is carried in front');
}
// A mitre sits on the head and follows its bow.
const mitre=new THREE.Object3D();
for(const action of ['','profound bow']){
  PeopleModels.pose(bearer,'stand',action,.4);
  PeopleModels.placeWorn(bearer,mitre);
  bearer.root.updateMatrixWorld(true);
  const brow=bearer.headBone.worldToLocal(mitre.position.clone());
  assert.ok(Math.abs(brow.x)<.02&&brow.y>.15&&brow.y<.25&&Math.abs(brow.z)<.05,'the mitre stays on the head');
}
PeopleModels.dispose(bearer);

// From one pose to the next nothing jumps, and the new pose is reached.
const mover=PeopleModels.createFigure({app:peopleAppearance({seed:'mover',role:'P',vest:'chasuble'}),level:'simple'});
const handAt=m=>mover.bones[PeopleModels.SIDE[m].hand].getWorldPosition(new THREE.Vector3());
const show=(posture,action,turn,orans)=>{PeopleModels.pose(mover,posture,action,1,false,orans);mover.root.rotation.y=turn;};
show('stand','',0);PeopleModels.settle(mover,1/60);mover.root.updateMatrixWorld(true);
let before=[handAt(1),handAt(-1)],turned=0;
for(const [posture,action,turn,orans] of [['sit','',Math.PI],['stand','',Math.PI,true],['stand','genuflects',0],['kneel','',0],['stand','raises the host',-3]]){
  let busy=true;
  for(let i=0;i<150;i++){
    show(posture,action,turn,orans);busy=PeopleModels.settle(mover,1/60);mover.root.updateMatrixWorld(true);
    const now=[handAt(1),handAt(-1)],name=posture+' '+action;
    now.forEach((hand,k)=>assert.ok(hand.distanceTo(before[k])<.12,name+' jumps '+hand.distanceTo(before[k]).toFixed(2)+' m in one frame'));
    const swing=mover.root.rotation.y-turned;
    assert.ok(Math.abs(Math.atan2(Math.sin(swing),Math.cos(swing)))<.1,name+' turns gradually');
    before=now;turned=mover.root.rotation.y;
  }
  assert.equal(busy,false,posture+' '+action+' comes to rest');
  const shown=before;
  show(posture,action,turn,orans);mover.root.updateMatrixWorld(true);
  shown.forEach((hand,k)=>assert.ok(hand.distanceTo(handAt(k?-1:1))<1e-4,posture+' '+action+' ends in the pose asked for'));
}
// The Priest's arms open in plain sight: for more than a second.
show('stand','',0);PeopleModels.settle(mover,1/60,true);
{let t=0;do{show('stand','',0,true);t+=1/60;}while(PeopleModels.settle(mover,1/60)&&t<5);assert.ok(t>1.1&&t<1.6,'the arms open in '+t.toFixed(2)+' s');}
// Everybody has a mouth, on every level, which opens to speak and shuts again.
for(const level of Object.keys(PEOPLE_LEVELS)){
  const person=PeopleModels.createFigure({app:peopleAppearance({seed:'speaker',role:'P',vest:'chasuble'}),level});
  const bone=person.bones.findIndex(b=>b.name==='mouth'),size=()=>person.bones[bone].scale.y;
  const used=person.meshes.some(mesh=>{const s=mesh.geometry.attributes.skinIndex;for(let i=0;i<s.count;i++)if(s.getX(i)===bone)return true;return false;});
  assert.ok(used,level+' has a mouth');
  const shut=size();PeopleModels.talk(person,1);PeopleModels.pose(person,'stand','',1);
  assert.ok(size()>4*shut,level+': the mouth opens');PeopleModels.talk(person,0);assert.equal(size(),shut);
  PeopleModels.dispose(person);
}
// Pausing while the arms are still on their way back leaves them where they are.
{
  // The time is up, but the arms still have some way to go.
  show('stand','',0);PeopleModels.settle(mover,1/60,true);
  Object.assign(mover.motion,{arms:mover.bones.slice(0,12).map(()=>new THREE.Quaternion(0,0,.6,.8)),armsLeft:0});
  for(let i=0;i<3;i++){show('stand','',0);PeopleModels.settle(mover,0);PeopleModels.followArms(mover,0,false);}
  for(const bone of mover.bones)assert.ok(bone.quaternion.toArray().every(Number.isFinite),bone.name+' stays a real turn while paused');
  assert.ok(mover.motion.arms.every(q=>Math.abs(q.z-.6)<1e-9),'the arms wait while paused');
}
// After a jump in time the new pose is there at once.
show('sit','',1);assert.equal(PeopleModels.settle(mover,1/60,true),false);assert.equal(mover.root.rotation.y,1);
// Hands go to what they take up, gradually, and let go of it again.
{
  mover.root.rotation.y=0;
  const plan=PeopleModels.holdPlan(['chalice']),table=new THREE.Vector3(-.1,1.25,.62);
  let last=null,nearest=9;
  for(let i=0;i<240;i++){
    show('stand','',0);PeopleModels.settle(mover,1/60);
    const busy=i>=30&&i<150;
    if(busy)PeopleModels.reach(mover,plan,'chalice',table,Math.min(1,(i-30)/30),1/60);
    PeopleModels.followArms(mover,1/60,busy);
    mover.root.updateMatrixWorld(true);
    const now=[handAt(1),handAt(-1)];
    if(last)now.forEach((hand,k)=>assert.ok(hand.distanceTo(last[k])<.08,'a reaching hand jumps '+hand.distanceTo(last[k]).toFixed(2)+' m'));
    if(i===149)nearest=Math.min(...now.map(hand=>hand.distanceTo(table)));
    last=now;
  }
  assert.ok(nearest<.3,'the hand reaches the chalice on the altar: '+nearest.toFixed(2)+' m away');
  show('stand','',0);mover.root.updateMatrixWorld(true);
  last.forEach((hand,k)=>assert.ok(hand.distanceTo(handAt(k?-1:1))<.02,'afterwards the hands are back in their pose'));
}
PeopleModels.dispose(mover);
console.log('Procedural people tiers, skinning, outfit layers and poses passed.');
