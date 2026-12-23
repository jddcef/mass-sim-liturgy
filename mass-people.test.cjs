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

// Given the time since the last frame, a figure moves into a new pose and arrives exactly there. Without it, it is
// simply in the new pose, as after a jump to another moment.
const palmsOf=person=>{
  person.root.updateMatrixWorld(true);
  return [1,-1].map(m=>person.bones[PeopleModels.SIDE[m].hand].localToWorld(new THREE.Vector3(0,-.09,0)));
};
const celebrant=seed=>{const look=peopleAppearance({seed,role:'P',vest:'chasuble'});look.phase=0;return PeopleModels.createFigure({app:look,level:'simple'});};
{
  const mover=celebrant('mover'),still=celebrant('mover');
  PeopleModels.pose(mover,'stand','',0,false,false);
  for(const [name,args] of [['opens his arms',['stand','',0,false,true]],['joins his hands',['stand','',0,false,false]],['bows',['stand','profound bow',0,false,false]],['kneels',['kneel','',0,false,false]]]){
    const from=palmsOf(mover);
    PeopleModels.pose(still,...args);
    const goal=palmsOf(still);
    let before=from,fastest=0,frames=0,moving=true;
    while(moving&&frames<90){
      moving=PeopleModels.pose(mover,...args,{dt:1/30});frames++;
      const now=palmsOf(mover);
      fastest=Math.max(fastest,...now.map((p,i)=>p.distanceTo(before[i])));before=now;
    }
    const seconds=frames/30,far=Math.max(...from.map((p,i)=>p.distanceTo(goal[i])));
    assert.ok(seconds>.4&&seconds<1.4,'the Priest '+name+' in about a second, not '+seconds.toFixed(2)+' s');
    assert.ok(fastest<Math.max(.03,far*.2),'the Priest '+name+' gradually: '+fastest.toFixed(3)+' m in one frame of '+far.toFixed(2)+' m');
    assert.ok(Math.max(...before.map((p,i)=>p.distanceTo(goal[i])))<.002,'the Priest '+name+' completely');
  }
  assert.equal(PeopleModels.pose(mover,'stand','',0,false,true),false,'without a time the pose is taken at once');
  PeopleModels.pose(still,'stand','',0,false,true);
  assert.ok(Math.max(...palmsOf(mover).map((p,i)=>p.distanceTo(palmsOf(still)[i])))<.002,'without a time the pose is complete');
  PeopleModels.dispose(mover);PeopleModels.dispose(still);
}
// A vessel on its way between the altar and the hands starts exactly where it stands, ends in the hands, and is held
// all the way, however far he has to lean for it.
for(const name of ['chalice','ciborium','bread','host'])for(const x of [-.45,0,.45]){
  const priest=celebrant('altar'),object=new THREE.Object3D(),table=new THREE.Vector3(x,1.03,.72),flat=new THREE.Quaternion();
  let last=null;
  for(let i=0;i<=20;i++){
    const plan=PeopleModels.holdPlan([name]);plan.travel={[name]:{p:table,q:flat,scale:1,k:i/20}};
    PeopleModels.pose(priest,'stand','',0,false,false,{hold:plan});PeopleModels.placeHeld(priest,plan,name,object);
    const palms=palmsOf(priest),where=name+' from '+x+' at '+i/20;
    if(!i)assert.ok(object.position.distanceTo(table)<1e-6,where+' still stands on the altar');
    object.updateMatrixWorld(true);
    if(last)assert.ok(object.position.distanceTo(last)<.15,where+' does not jump');
    last=object.position.clone();
    const grip=object.localToWorld(new THREE.Vector3(0,PeopleModels.HELD[name].h,0));
    assert.ok(Math.min(...palms.map(p=>p.distanceTo(grip)))<.2,where+' is held: '+Math.min(...palms.map(p=>p.distanceTo(grip))).toFixed(2)+' m');
  }
  const plan=PeopleModels.holdPlan([name]),usual=new THREE.Object3D();
  PeopleModels.pose(priest,'stand','',0,false,false,{hold:plan});PeopleModels.placeHeld(priest,plan,name,usual);
  assert.ok(usual.position.distanceTo(last)<.002,name+' ends in the usual place in the hands');
  PeopleModels.dispose(priest);
}
console.log('Procedural people tiers, skinning, outfit layers and poses passed.');
