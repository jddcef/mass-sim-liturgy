'use strict';

const LAYOUT_DEFAULTS={
  altar:[500,170],ambo:[200,245],chair:[500,58],
  credence:[866,130],ministers:[700,55],tabernacle:[137,85]
};
const LAYOUT_ZONES={
  altar:[350,690,100,275],ambo:[140,280,175,285],
  chair:[425,580,25,95],credence:[810,930,100,185],
  ministers:[615,805,25,90],tabernacle:[110,165,60,115]
};
const LAYOUT_NAMES={altar:'Altar',ambo:'Ambo',chair:'Celebrant and deacon chairs',credence:'Credence table',ministers:"Altar servers' bench",tabernacle:'Tabernacle',lamp:'Sanctuary lamp'};
const LAYOUT_PRESETS={
  standard:{name:'Central altar / left ambo',positions:LAYOUT_DEFAULTS},
  mirrored:{name:'Central altar / right ambo',positions:{
    altar:[500,170],ambo:[800,245],chair:[500,58],
    credence:[200,130],ministers:[300,55],tabernacle:[863,85]
  }},
  compact:{name:'Compact chapel sanctuary',positions:{
    altar:[500,190],ambo:[320,235],chair:[500,65],
    credence:[740,180],ministers:[685,65],tabernacle:[180,85]
  }},
  broad:{name:'Broad sanctuary / side chair',positions:{
    altar:[500,185],ambo:[220,225],chair:[320,65],
    credence:[830,160],ministers:[700,55],tabernacle:[150,85]
  }},
  axial:{name:'Central tabernacle / side chair',positions:{
    altar:[500,205],ambo:[200,245],chair:[320,65],
    credence:[866,130],ministers:[700,55],tabernacle:[500,55]
  }}
};
let churchLayout=structuredClone(LAYOUT_DEFAULTS);
const furnitureGroups={};
let trainingRole=null;
let featuresReady=false;

// Optional chancel: side walls at X 120 and 880 behind an arch at depth 300, with doorways to the
// sacristy passage (right) and a side chapel (left). Fixtures stay inside it, so they are kept
// between X 165 and 835 without changing the saved layout. Openings follow the measured routes.
const CHANCEL={walls:[120,880],face:300,furniture:[165,835],
  doors:{left:[225,300],right:[170,300]},archDoors:{left:[50,124],right:[876,950]}};
let sanctuaryShape='open';
// The sanctuary lamp may stand anywhere in the sanctuary; without a saved position it follows the tabernacle.
const LAMP_LIMITS=[100,900,12,300];
function layoutAt(name){
  const p=churchLayout[name];
  if((name==='ambo'||name==='chair'||name==='ministers')&&typeof walkSpace==='function'&&walkSpace())return parishFit(name).at;
  if(sanctuaryShape!=='chancel'||!p||name==='lamp')return p;
  return [Math.min(CHANCEL.furniture[1],Math.max(CHANCEL.furniture[0],p[0])),p[1]];
}
// True when a straight walk between two plan points passes through a chancel wall outside its openings.
function chancelBlocks(a,b){
  const crossesX=(x,span)=>{
    if((a[0]-x)*(b[0]-x)>=0)return false;
    const y=a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
    return y>=12&&y<CHANCEL.face&&!(y>=span[0]&&y<=span[1]);
  };
  const crossesFace=()=>{
    if((a[1]-CHANCEL.face)*(b[1]-CHANCEL.face)>=0)return false;
    const x=a[0]+(b[0]-a[0])*(CHANCEL.face-a[1])/(b[1]-a[1]);
    const [left,right]=CHANCEL.walls;
    if(x<36||x>964)return false;
    if(x<left)return !(x>=CHANCEL.archDoors.left[0]&&x<=CHANCEL.archDoors.left[1]);
    if(x>right)return !(x>=CHANCEL.archDoors.right[0]&&x<=CHANCEL.archDoors.right[1]);
    return false;
  };
  return crossesX(CHANCEL.walls[0],CHANCEL.doors.left)||crossesX(CHANCEL.walls[1],CHANCEL.doors.right)||crossesFace();
}
const LAMP_STYLES=['brass','ornate','modern','lantern'],LAMP_MOUNTS=['hanging','wall','stand','tabernacle'];
// Auto chooses one style per game from its seed, so each celebration may show a different lamp.
function lampStyleFor(style,seed){
  if(LAMP_STYLES.includes(style))return style;
  // Game seeds share low bits, so mix them and take the high bits.
  const mixed=Math.imul(Math.abs(Math.floor(seed))||0,2654435761)>>>0;
  return LAMP_STYLES[Math.floor(mixed/2**32*LAMP_STYLES.length)];
}
// Plan point for the lamp: the saved custom spot, otherwise near the tabernacle for the chosen mounting.
function lampPlan(a){
  if(a.lampPlace==='custom'&&churchLayout.lamp)return churchLayout.lamp.slice();
  const t=layoutAt('tabernacle'),side=t[0]>500?-1:1;
  const offset={hanging:[side*20,45],wall:[side*45,0],stand:[side*42,14],tabernacle:[30,6]}[a.lampMount]||[side*20,45];
  return [t[0]+offset[0],t[1]+offset[1]];
}
// Snaps a wall lamp to the nearest wall: the back wall, the chancel side walls (clear of their doorways),
// or, in an open sanctuary, the nearest side pillar. Returns the plan point on the wall face and its normal.
function lampWall(p){
  const chancel=sanctuaryShape==='chancel';
  const sides=chancel?[CHANCEL.walls[0]+5,CHANCEL.walls[1]-5]:[47,953];
  const options=[
    {d:p[1]-12,at:[Math.min(sides[1]-25,Math.max(sides[0]+25,p[0])),18],normal:[0,1]},
    {d:Math.abs(p[0]-sides[0]),at:[sides[0],p[1]],normal:[1,0]},
    {d:Math.abs(sides[1]-p[0]),at:[sides[1],p[1]],normal:[-1,0]}
  ].sort((a,b)=>a.d-b.d);
  const wall=options[0];
  if(wall.normal[1]===0){
    let y=Math.min(290,Math.max(35,wall.at[1]));
    if(chancel){
      const [a,b]=wall.normal[0]>0?CHANCEL.doors.left:CHANCEL.doors.right;
      if(y>a-18&&y<b+18)y=(y-a<b-y||b+18>290)?a-18:b+18;
    }else y=Math.abs(y-120)<Math.abs(y-300)?120:300;
    wall.at[1]=y;
  }
  return wall;
}

function validateLayout(value){
  if(!value||typeof value!=='object')throw new Error('A layout must contain furniture positions.');
  const result={};
  for(const name of Object.keys(LAYOUT_DEFAULTS)){
    const p=value[name];
    if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))throw new Error('Invalid position for '+name+'.');
    // The tabernacle may stand against the back wall, as the Tabernacle option places it.
    const top=name==='tabernacle'?30:35;
    if(p[0]<100||p[0]>900||p[1]<top||p[1]>260)throw new Error('Keep '+name+' within the sanctuary (X 100-900, depth '+top+'-260).');
    result[name]=p.slice();
  }
  if(value.lamp!==undefined){
    const p=value.lamp,[left,right,top,bottom]=LAMP_LIMITS;
    if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))throw new Error('Invalid position for the sanctuary lamp.');
    if(p[0]<left||p[0]>right||p[1]<top||p[1]>bottom)throw new Error('Keep the sanctuary lamp within the sanctuary (X 100-900, depth 12-300).');
    result.lamp=p.slice();
  }
  for(const name of ['ambo','chair','credence','ministers','tabernacle']){
    if(Math.hypot(result[name][0]-result.altar[0],result[name][1]-result.altar[1])<100){
      throw new Error('Keep '+name+' at least 100 layout units from the altar for clearance.');
    }
  }
  return result;
}

function furniturePoint(point){
  let weightSum=0,dx=0,dy=0;
  const full=[];
  for(const [name,[left,right,top,bottom]] of Object.entries(LAYOUT_ZONES)){
    const distance=Math.hypot(Math.max(left-point[0],0,point[0]-right),Math.max(top-point[1],0,point[1]-bottom));
    const weight=1-ease(distance/45);
    if(weight===1)full.push(name);
    if(weight>0){
      weightSum+=weight;
      dx+=weight*(layoutAt(name)[0]-LAYOUT_DEFAULTS[name][0]);
      dy+=weight*(layoutAt(name)[1]-LAYOUT_DEFAULTS[name][1]);
    }
  }
  if(full.length){
    const name=full[0],at=layoutAt(name);
    return [point[0]+at[0]-LAYOUT_DEFAULTS[name][0],point[1]+at[1]-LAYOUT_DEFAULTS[name][1]];
  }
  const divisor=Math.max(1,weightSum);
  return [point[0]+dx/divisor,point[1]+dy/divisor];
}

function layoutPoint(point){
  const p=furniturePoint(point);
  return typeof ChurchProfiles==='undefined'?p:ChurchProfiles.mapNave(p);
}

function furnitureUnpoint(mapped){
  // A moved fixture can overlap an unchanged part of the reference plan.
  // Prefer its translated source zone before attempting the blended inverse.
  const matches=[];
  for(const [name,[left,right,top,bottom]] of Object.entries(LAYOUT_ZONES)){
    const delta=layoutAt(name).map((n,i)=>n-LAYOUT_DEFAULTS[name][i]);
    const p=mapped.map((n,i)=>n-delta[i]);
    if(p[0]>=left&&p[0]<=right&&p[1]>=top&&p[1]<=bottom){
      const result=furniturePoint(p);
      if(Math.hypot(result[0]-mapped[0],result[1]-mapped[1])<.01){
        matches.push({p,d:Math.hypot(mapped[0]-layoutAt(name)[0],mapped[1]-layoutAt(name)[1])});
      }
    }
  }
  if(matches.length)return matches.sort((a,b)=>a.d-b.d)[0].p;
  let p=mapped.slice();
  for(let i=0;i<10;i++){
    const result=furniturePoint(p);
    p=mapped.map((n,j)=>n-(result[j]-p[j]));
  }
  return p;
}

function collectFurniture(name,firstIndex){
  const group=new THREE.Group();
  const children=scene.children.slice(firstIndex);
  children.forEach(child=>group.add(child));
  scene.add(group);
  furnitureGroups[name]=group;
}

function refreshFurniture(){
  for(const [name,group] of Object.entries(furnitureGroups)){
    // layoutAt is already a place in the chosen layout: world() would move the fixture a second time.
    const at=fixtureFloor(layoutAt(name)),base=LAYOUT_DEFAULTS[name],size=name==='ministers'?benchSize():1;
    if(group.scale)group.scale.x=size; // the servers' bench is shorter in the narrowest churches
    group.position.set(at[0]-(base[0]-500)*SCALE*size,0,at[1]-(base[1]-440)*SCALE);
  }
  if(typeof updateSanctuaryLamp==='function')updateSanctuaryLamp();
  for(const sprite of sceneLabels){
    if(sprite.userData.fixture){
      sprite.position.copy(world(sprite.userData.canonical,1.95));
    }
    if($('layoutPreset')){
      const match=Object.entries(LAYOUT_PRESETS).find(([,preset])=>
        Object.keys(LAYOUT_DEFAULTS).every(key=>preset.positions[key].every((n,i)=>n===churchLayout[key][i])));
      $('layoutPreset').value=match?match[0]:'custom';
    }
  }
}

function reportFeature(id,error){
  console.error(id,error);
  $(id).textContent=error.message;
}

function downloadJSON(filename,data){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;link.download=filename;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function refreshLayoutFields(){
  const item=$('layoutItem').value;
  let p=churchLayout[item];
  if(!p&&item==='lamp')p=typeof lampPlan==='function'?lampPlan(readAppearance()).map(Math.round):[170,90];
  $('layoutX').value=p[0];$('layoutY').value=p[1];
  const depth=item==='lamp'?LAMP_LIMITS.slice(2):[item==='tabernacle'?30:35,260];
  if('min' in $('layoutY')){$('layoutY').min=depth[0];$('layoutY').max=depth[1];}
}

function commitLayout(candidate){
  if(typeof ChurchProfiles!=='undefined'&&ChurchProfiles.active)throw new Error('Use the parish preparation editor to change this profile, or select Legacy layout first.');
  const validated=validateLayout(candidate);
  const lampMoved=!!validated.lamp&&JSON.stringify(validated.lamp)!==JSON.stringify(churchLayout.lamp);
  const lampOnly=Object.keys(LAYOUT_DEFAULTS).every(key=>validated[key].every((n,i)=>n===churchLayout[key][i]));
  setPlaying(false);
  churchLayout=validated;
  if(lampMoved&&$('app_lampPlace'))$('app_lampPlace').value='custom';
  if(!(lampOnly&&lampMoved)&&$('app_tabernacle'))$('app_tabernacle').value='custom';
  refreshFurniture();
  refreshLayoutFields();
  renderFrame();
  setCamera(cameraMode);
  try{
    localStorage.setItem('mass-church-layout-v1',JSON.stringify(churchLayout));
    $('layoutStatus').textContent='Layout saved in this browser.';
  }catch(error){
    reportFeature('layoutStatus',new Error('Layout applied, but browser storage is unavailable. Export it to keep a copy. '+error.message));
  }
}

function serverDuties(role){
  const duties=[];
  STEPS.forEach((step,index)=>{
    for(const [text,a,b] of step.acts?.[role]||[]){
      if(text)duties.push({text,index,a,b,type:'gesture'});
    }
    for(const movement of segs(step.mv?.[role])){
      const end=movement.p[movement.p.length-1];
      duties.push({text:'Move to '+destinationName(end)+'.',index,a:movement.a,b:movement.b,type:'movement'});
    }
    for(const [name,events] of Object.entries(step.props||{})){
      for(const event of events){
        if(event.by===role)duties.push({text:'Take or carry '+name.replace('cand','candle ')+'.',index,a:event.t,b:Math.min(1,event.t+.08),type:'object'});
      }
    }
    if(role==='S'){
      for(const [a,b] of step.bell||[])duties.push({text:'Ring the bell.',index,a,b,type:'gesture'});
    }
  });
  return duties.sort((a,b)=>a.index-b.index||a.a-b.a||a.text.localeCompare(b.text));
}

function destinationName(p){
  if(p[1]>830)return 'the exit';
  if(p[1]>300)return 'the aisle or nave';
  if(p[0]<280)return 'the ambo';
  if(p[0]>800)return 'the credence table';
  if(p[1]<95)return 'the seats in the sanctuary';
  return 'the altar area';
}

let trainingDuties=[];
function refreshTraining(){
  const previous=$('trainingServer').value;
  const team=scenario.team;
  $('trainingServer').replaceChildren();
  team.forEach((role,i)=>{
    const option=document.createElement('option');
    option.value=role;
    option.textContent='Altar server '+(i+1)+' - '+(role==='T'&&!scenario.options.incense?'Assistant':ROLE_NAMES[role]);
    $('trainingServer').appendChild(option);
  });
  if(team.includes(previous))$('trainingServer').value=previous;
  $('trainingEnabled').disabled=!team.length;
  $('trainingServer').disabled=!team.length;
  if(!team.length)$('trainingEnabled').checked=false;
  chooseTrainingServer();
}

function chooseTrainingServer(){
  trainingRole=$('trainingEnabled').checked?$('trainingServer').value:null;
  trainingDuties=trainingRole?serverDuties(trainingRole):[];
  if(trainingRole){
    if(!$('camera').querySelector(`option[value="${trainingRole}"]`)){
      const option=document.createElement('option');
      option.value=trainingRole;option.textContent='Follow '+ROLE_NAMES[trainingRole].toLowerCase();
      $('camera').appendChild(option);
    }
    setCamera(trainingRole);
  }
  updateTraining();
}

function updateTraining(){
  if(!featuresReady)return;
  const panel=$('trainingOverlay');
  panel.hidden=!trainingRole;
  if(!trainingRole){
    $('trainingNow').textContent=scenario.options.servers?'Enable training to follow an altar server and see their duties.':'Add an altar server to use training mode.';
    $('trainingNext').textContent='';
    $('nextDuty').disabled=true;
    return;
  }
  const now=trainingDuties.filter(d=>d.index===cur3d&&progress3d>=d.a&&progress3d<=d.b);
  const next=trainingDuties.find(d=>d.index>cur3d||(d.index===cur3d&&d.a>progress3d+.0001));
  const current=now.map(d=>d.text).join(' / ')||'Wait in place and attend to the rite.';
  const upcoming=next?STEPS[next.index].title+': '+next.text:'No further duties in this celebration.';
  $('trainingNow').textContent=current;
  $('trainingNext').textContent=upcoming;
  panel.textContent=$('trainingServer').selectedOptions[0].textContent+' | Now: '+current+' | Next: '+upcoming;
  $('nextDuty').disabled=!next;
}

function initialiseFeatures(){
  featuresReady=true;
  for(const [key,preset] of Object.entries(LAYOUT_PRESETS)){
    const option=document.createElement('option');option.value=key;option.textContent=preset.name;
    $('layoutPreset').appendChild(option);
  }
  const custom=document.createElement('option');custom.value='custom';custom.textContent='Custom arrangement';custom.disabled=true;
  $('layoutPreset').appendChild(custom);
  $('applyPreset').onclick=()=>{
    const preset=LAYOUT_PRESETS[$('layoutPreset').value];
    if(!preset)return;
    try{commitLayout({...structuredClone(preset.positions),...(churchLayout.lamp?{lamp:churchLayout.lamp.slice()}:{})});}catch(error){reportFeature('layoutStatus',error);}
  };
  try{
    const saved=localStorage.getItem('mass-church-layout-v1');
    if(saved){churchLayout=validateLayout(JSON.parse(saved));refreshFurniture();}
  }catch(error){reportFeature('layoutStatus',new Error('Saved layout could not be loaded: '+error.message));}
  for(const [name,title] of Object.entries(LAYOUT_NAMES)){
    const option=document.createElement('option');option.value=name;option.textContent=title;
    $('layoutItem').appendChild(option);
  }
  refreshLayoutFields();
  refreshFurniture();
  $('layoutItem').onchange=refreshLayoutFields;
  $('applyLayout').onclick=()=>{
    const candidate=structuredClone(churchLayout);
    candidate[$('layoutItem').value]=[Number($('layoutX').value),Number($('layoutY').value)];
    try{commitLayout(candidate);}catch(error){reportFeature('layoutStatus',error);}
  };
  $('resetLayout').onclick=()=>commitLayout(structuredClone(LAYOUT_DEFAULTS));
  $('exportLayout').onclick=()=>downloadJSON('church-layout.json',churchLayout);
  $('importLayout').onchange=async event=>{
    const file=event.target.files[0];
    if(!file)return;
    try{
      if(file.size>20000)throw new Error('Layout files must be smaller than 20 KB.');
      commitLayout(JSON.parse(await file.text()));
    }catch(error){reportFeature('layoutStatus',error);}
    event.target.value='';
  };
  $('trainingEnabled').onchange=chooseTrainingServer;
  $('trainingServer').onchange=chooseTrainingServer;
  $('nextDuty').onclick=()=>{
    const next=trainingDuties.find(d=>d.index>cur3d||(d.index===cur3d&&d.a>progress3d+.0001));
    if(next){setPlaying(false);jump(next.index,next.a);}
  };
  refreshTraining();
  initialiseSpeech();
}
