'use strict';

// How figures cross the church floor. The rite (mass-rite.js) gives each walk as waypoints on the reference plan.
// Only those waypoints are mapped into the chosen layout; the walk between them is worked out here in metres on the
// floor, around the furniture. Mapping every point of a walk instead would squeeze the distance the chair has moved
// into the narrow strip between two furniture zones, and whoever crossed it would jump.
// No DOM and no Three.js: tested in mass-walks.test.cjs.

const SCALE=.025;       // metres per plan unit
// Nobody goes faster than this, in m/s: a few steps are taken calmly, a long way briskly. The clock of the rite waits for
// whoever would have to go faster (walkClock). The viewer may slow all walks down or speed them up (walkPace).
const PACE_SHORT=1.4,PACE_LONG=2.4; // up to 2 m, and from 10 m
const WALK_PACE=2;                  // the most for people going to Communion; also the pace the leg movement is drawn for
const WALK_PACES={calm:.75,natural:1,brisk:1.3};
let walkPace=1;
const paceFor=metres=>PACE_SHORT+(PACE_LONG-PACE_SHORT)*Math.min(1,Math.max(0,(metres-2)/8));
const crowdPace=metres=>Math.min(WALK_PACE,paceFor(metres));
const WALK_CLEARANCE=.3; // metres a walk keeps from furniture, where there is room
const BODY=[.3,.25];     // half the width and depth of somebody standing in a robe: furniture stays out of that
const SEAT_STEP=.6;     // moves shorter than this along one bench are made without standing out in front of it
const PLACE_DETOUR=2;   // metres somebody will go out of their way so as not to walk through a reader or the Priest

const walkSpace=()=>typeof RealParishShells!=='undefined'?RealParishShells.space():null;
// Metres on the floor, [x,z], for a point of the chosen layout (after layoutPoint).
function floorOf(mapped){
  const space=walkSpace();
  return space?RealParishSpace.planToWorld(mapped,space):[(mapped[0]-500)*SCALE,(mapped[1]-440)*SCALE];
}
// Metres on the floor for a point of the reference plan. Only for places: a walk needs walkSpot or walkRoute.
const floorAt=p=>nearFont(p)||nearCoffin(p)||nearRepose(p)||floorOf(layoutPoint(p));
// The font, its table, the paschal candle and the places round them keep their real distances from each other, also
// where a parish church squeezes the plan: they are one group in the scene (buildFont in mass-3d.js).
const FONT_ZONE=[285,420,740,835];
const besideFont=p=>p.map((n,i)=>(n-BAPTISM_PLACES.font[i])*SCALE);
function nearFont(p){
  const [left,right,top,bottom]=FONT_ZONE;
  if(p[0]<left||p[0]>right||p[1]<top||p[1]>bottom||!walkOptions().baptism||typeof BAPTISM_PLACES==='undefined')return null;
  const font=floorOf(layoutPoint(BAPTISM_PLACES.font)),[dx,dz]=besideFont(p),at=[font[0]+dx,font[1]+dz];
  return insideWalls(at,BODY[1])?at:null;
}
// At a funeral the same holds for the places round the coffin, inside the door and before the altar (FUNERAL_PLACES in
// mass-scenarios.js), and for the candle and the holy-water stand beside it (buildFuneralStands in mass-3d.js).
const besideCoffin=(p,centre=FUNERAL_PLACES.rest)=>p.map((n,i)=>(n-centre[i])*SCALE);
const COFFIN=[.34,1.02]; // half its width and length, under the pall
function nearCoffin(p){
  if(!walkOptions().funeral||typeof FUNERAL_PLACES==='undefined'||!Object.values(FUNERAL_PLACES).some(([x,y])=>x===p[0]&&y===p[1]))return null;
  const {coffin}=floorState(),centre=p[1]>600?'door':'rest';
  if(!coffin.has(centre))coffin.set(centre,roomForCoffin(FUNERAL_PLACES[centre]));
  const [x,z]=coffin.get(centre),[dx,dz]=besideCoffin(p,FUNERAL_PLACES[centre]);
  // Out in the street only the direction matters: straight on from the door, as far as everybody else.
  return [x+dx,p[1]===FUNERAL_PLACES.street[1]?Math.max(z+1.2,floorOf(p)[1]):z+dz];
}
// Where the walls or the front benches leave no room, the coffin and the places round it move together to the nearest
// spot that does.
function roomForCoffin(centre){
  const from=floorOf(layoutPoint(centre)),atDoor=q=>q[1]>600;
  if(!walkSpace())return from;
  const round=Object.values(FUNERAL_PLACES).filter(q=>atDoor(q)===atDoor(centre)&&q!==FUNERAL_PLACES.street).map(q=>besideCoffin(q,centre));
  const foot=floorOf([500,310])[1]+.6;             // one person can stand between the sanctuary step and the coffin
  const front=[HOME.FM,HOME.L,HOME.Ps].map(floorOf),[w,l]=COFFIN; // the family and the readers in the benches on either side
  const fits=([x,z])=>z-l>=foot&&front.every(q=>Math.abs(q[0]-x)>=w+.15||Math.abs(q[1]-z)>=l+.15)&&
    round.every(([dx,dz])=>insideWalls([x+dx,z+dz],BODY[1]))&&
    coffinPasses(atDoor(centre)?[x,z]:besideCoffin(FUNERAL_PLACES.directorRest).map((n,i)=>n+[x,z][i]),[x,z],COFFIN_WAY[1].beside);
  if(fits(from))return from;
  for(let far=.1;far<=4;far+=.1)for(let i=0;i<24;i++){
    const at=[from[0]+far*Math.cos(i*Math.PI/12),from[1]+far*Math.sin(i*Math.PI/12)];
    if(fits(at))return at;
  }
  return from;
}
// The Altar of Repose stands on the side of the ambo, away from the credence and the servers' bench. Where a layout puts
// those on that side, it stands on the other one, with the places round it and the way there (REPOSE_PLACES in
// mass-scenarios.js). Mapped like any other place they would be torn apart, and part of them would end up behind the main
// altar. For the many who gather there on Holy Thursday the places right round it keep their real distances in every layout,
// except between the walls of a parish church, where there may be no room for that.
function nearRepose(p){
  const {holyThursday,goodFriday}=walkOptions();
  if(!holyThursday&&!goodFriday||typeof REPOSE_PLACES==='undefined'||!REPOSE_PLACES.some(([x,y])=>x===p[0]&&y===p[1]))return null;
  if(layoutAt('credence')[0]<500)return fixtureFloor([1000-p[0],p[1]]);
  return holyThursday&&p[1]<=200&&!walkSpace()?fixtureFloor(p):null;
}
// Where a movable fixture stands. Its position is already part of the chosen layout, so it is not mapped again.
const fixtureFloor=q=>floorOf(typeof ChurchProfiles==='undefined'?q:ChurchProfiles.mapNave(q));
const metresApart=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
// Height of the floor: the sanctuary is .32 m up, with a short ramp for the step.
function floorHeight(spot){
  const space=walkSpace(),z=y=>space?RealParishSpace.planToWorld([500,y],space)[1]:(y-440)*SCALE;
  const top=z(295),foot=z(310);
  return spot[1]<top?.32:spot[1]<foot?.32*(foot-spot[1])/(foot-top):0;
}

// Where something is that somebody has with them: at its real distance from the bearer, whatever the plan does there.
const besideBearer=(spot,name)=>PROP_DEF[name].off.map((n,i)=>spot[i]+n*SCALE);

// Where things stand on the altar and the credence: near its edge, within reach of whoever serves there, and at their real
// distance from its middle in every church. The rite only says that they are on it.
const ON_ALTAR={bread:[500,149],chalice:[489,149],corporal:[497,153],missal:[526,150],ciborium:[477,151],ciborium2:[463,152],
  wine:[510,158],gospels:[500,184],monstrance:[500,152],lunette:[500,152]};
const ON_CREDENCE={missal:[836,119],chalice:[849,119],corporal:[862,119],ciborium:[875,119],ciborium2:[875,132],ewer:[887,120],wine:[898,120]};
const onAltar=([x,y])=>Math.abs(x-500)<=100&&y>=150&&y<=180;
const onCredence=([x,y])=>x>=826&&x<=906&&y>=105&&y<=155;
function propSpot(name,at){
  const altar=onAltar(at),place=altar?ON_ALTAR[name]:onCredence(at)?ON_CREDENCE[name]:null;
  if(!place)return floorAt(at);
  const id=altar?'altar':'credence',base=LAYOUT_DEFAULTS[id],size=altar?altarFootprint:[1,1];
  return fixtureFloor(layoutAt(id)).map((n,i)=>n+(place[i]-base[i])*SCALE*size[i]);
}

// ---------- the current church ----------
// What is worked out below is kept: the furniture and the ways round it until the church changes, and the walks and
// clocks of the steps until the church or the celebration changes.
let altarFootprint=[1,1]; // width and depth factors, set by setAltarSize in mass-3d.js
let floorCache=null,stepCache=null;
// From the entrance until it is taken out the coffin stands before the altar, and everybody goes round it. The ways of
// those steps are kept apart from the others.
let coffinInWay=false;
const newWays=()=>({route:null,corners:null,nodes:new Map(),ways:new Map()});
const waysNow=()=>(floorCache||floorState())[coffinInWay?'pastCoffin':'open'];
// Whether it stands there while somebody walks in step i, or is put down before that walk ends at moment `end`.
function coffinStands(i,end=0){
  const coffin=starts[i]?.props.coffin;
  return !!coffin&&!coffin.h&&(!!coffin.at||(STEPS[i].props?.coffin||[]).some(e=>e.at&&e.a<end));
}
const coffinBox=()=>{const [x,z]=floorAt(FUNERAL_PLACES.rest),[w,l]=COFFIN;return {name:'coffin',box:[x-w,x+w,z-l,z+l]};};
function inStep(i,end,work){
  coffinInWay=coffinStands(i,end);
  try{return work();}finally{coffinInWay=false;}
}
const walkOptions=()=>typeof scenario!=='undefined'&&scenario?scenario.options:{};
const naveIsFull=()=>typeof naveStyle!=='undefined'&&naveStyle==='full';
function floorState(){
  const options=walkOptions();
  const key=[walkSpace(),typeof ChurchProfiles==='undefined'?null:ChurchProfiles.active,sanctuaryShape,naveIsFull(),
    !!options.baptism,!!options.nativity,!!options.funeral,!!options.holyThursday,!!options.goodFriday,...altarFootprint];
  for(const name in LAYOUT_DEFAULTS)key.push(churchLayout[name][0],churchLayout[name][1]);
  if(!floorCache||key.some((value,i)=>value!==floorCache.key[i])){
    floorCache={key,obstacles:null,walls:undefined,places:null,stands:new Map(),coffin:new Map(),fits:new Map(),open:newWays(),pastCoffin:newWays()};
  }
  return floorCache;
}
function stepState(){
  const floor=floorState(),seats=walkSpace()?RealParishShells.seats():null;
  if(stepCache?.floor!==floor||stepCache.start!==starts[0]||stepCache.seats!==seats){
    stepCache={floor,start:starts[0],seats,walks:new Map(),clocks:new Map(),crowd:new Map()};
  }
  return stepCache;
}

// ---------- furniture ----------
// The parish churches squeeze the plan together, but this furniture keeps its size. There the ambo takes the nearest
// place with room for the reader behind it, the candle-bearers at its sides and the thurifer in front. The chairs, with
// the book stand, keep clear of the tabernacle, and the servers' bench of both; it is shorter where the church is narrow.
// Room: metres needed to the left, to the right, behind and in front, and how far it stays behind the step.
const AMBO_ROOM=[1.25,1.25,.83,1.2,.6],CHAIR_ROOM=[1.7,1.5,.35,.85,.85],TWO_CHAIRS=[1.7,.55,.35,.4,.6];
function parishFit(name){
  const {fits}=floorState(),p=churchLayout[name],space=walkSpace();
  if(fits.has(name))return fits.get(name);
  const around=(id,[left,right,behind,before])=>{const [x,z]=fixtureFloor(layoutAt(id));return [x-left,x+right,z-behind,z+before];};
  // Each try: room, footprints to keep clear of, how far it may move, size. The last ones are for the smallest churches.
  let tries=[[AMBO_ROOM,[],3,1]];
  if(name!=='ambo'){
    const [w,d]=altarFootprint,altar=around('altar',[2.55*w,2.55*w,.83*d+.6,.83*d]);
    // Seats never stand between the altar and the people.
    const never=[around('tabernacle',[.85,.85,.63,.63]),[-Infinity,Infinity,altar[3],Infinity]];
    if(name==='chair')tries=[[CHAIR_ROOM,[...never,altar],1.6,1],[TWO_CHAIRS,never,3,1]];
    else{
      const bench=size=>[2*size+.02,2*size+.02,.35,.4,.6],all=[...never,altar,around('chair',CHAIR_ROOM),around('credence',[1,1,.75,.75])];
      const few=[...never,around('chair',TWO_CHAIRS)],some=[...few,around('altar',[2.55*w,2.55*w,.83*d,.83*d]),all[4]];
      tries=[...[1,.85,.7,.55].map(size=>[bench(size),all,1.6,size]),...[.7,.55].map(size=>[bench(size),some,3,size]),[bench(.55),few,3,.55]];
    }
  }
  let fit={at:p,size:tries[tries.length-1][3]};
  for(const [room,taken,reach,size] of tries){
    const at=RealParishSpace.fitInside(p,space,room,taken,reach);
    if(at){fit={at,size};break;}
  }
  fits.set(name,fit);
  return fit;
}
const benchSize=()=>walkSpace()?parishFit('ministers').size:1;
// Footprints in metres, [left,right,back,front], measured from the shapes built in mass-3d.js (buildChurch).
// Seats are used from the front; everything else is kept clear of.
function walkObstacles(){
  const state=floorState();
  if(state.obstacles)return state.obstacles;
  const list=[];
  const add=(name,[x,z],w,d,extra={})=>list.push({name,box:[x-w/2,x+w/2,z-d/2,z+d/2],...extra});
  const beside=(name,plan)=>{
    const [x,z]=fixtureFloor(layoutAt(name)),base=LAYOUT_DEFAULTS[name];
    return [x+(plan[0]-base[0])*SCALE,z+(plan[1]-base[1])*SCALE];
  };
  add('altar',beside('altar',[500,170]),5.1*altarFootprint[0],1.66*altarFootprint[1]);
  add('washing stand',beside('altar',[650,142]),.9,.6);
  add('ambo',beside('ambo',[200,245]),1.2,.6); // the desk: its reading board juts out a little above it
  add('credence',beside('credence',[866,130]),2,1.5);
  add('chair',beside('chair',CHAIR),1,.7,{seat:true});
  add('Deacon\'s chair',beside('chair',DCHAIR),.8,.7,{seat:true});
  add('book stand',beside('chair',[545,82]),.65,.4);
  add('bench',beside('ministers',[700,55]),4*benchSize(),.7,{seat:true});
  add('tabernacle',beside('tabernacle',[137,85]),1.7,1.25);
  add('gift table',floorAt([621,770]),1.25,.7);
  const options=walkOptions();
  if(options.baptism&&typeof BAPTISM_PLACES!=='undefined'){
    add('font',floorAt(BAPTISM_PLACES.font),.9,.9);
    add('font table',floorAt(BAPTISM_PLACES.table),.6,.4);
  }
  if(options.nativity)add('crib',floorAt(CRIB),1.3,.95);
  if(!walkSpace()){
    // The blocks of benches only stop walks from outside to outside; people leave their own row by the aisle.
    for(const [left,right] of naveIsFull()?[[59,451],[549,941]]:[[139,451],[549,861]]){
      const [x0,z0]=floorAt([left,361]),[x1,z1]=floorAt([right,718]);
      list.push({name:'benches',box:[x0,x1,z0,z1],block:true});
    }
  }
  return state.obstacles=list;
}
// Where somebody usually stands at the ambo and behind the altar: others pass by rather than through.
function walkPlaces(){
  const state=floorState();
  return state.places||(state.places=[AMBO,ALT_P,ALT_D].map(p=>{const [x,z]=standAt(p);return {box:[x-.25,x+.25,z-.2,z+.2]};}));
}
// How far a spot is from a footprint; 0 inside it.
const clearOf=(p,{box:[l,r,b,f]})=>Math.max(l-p[0],p[0]-r,b-p[1],p[1]-f,0);
// Inside the church, and not behind the seats at the back wall; `room` is what is kept from the walls of a parish church.
function insideWalls(q,room=0){
  const space=walkSpace();
  if(!space)return q[0]>-11.3&&q[0]<11.3&&q[1]>-10.15&&q[1]<10.5;
  return [[0,0],...(room?[[-room,0],[room,0],[0,-room],[0,room]]:[])].every(([x,z])=>RealParishSpace.pointInPolygon(q[0]+x,q[1]+z,space.polygon));
}
// The outside walls of a parish church, and their corners that stick out into it: a walk indoors goes round those.
function parishWalls(){
  // Asked very often while a way is looked for; whoever starts looking has just checked the church with floorState.
  if(floorCache?.walls!==undefined)return floorCache.walls;
  const state=floorState(),space=walkSpace();
  if(!space)return state.walls=null;
  const points=space.polygon,turn=points.map((p,i)=>{
    const a=points.at(i-1),b=points[(i+1)%points.length];
    return (p[0]-a[0])*(b[1]-p[1])-(p[1]-a[1])*(b[0]-p[0]);
  });
  const way=points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1];},0);
  return state.walls={edges:points.map((p,i)=>[p,points[(i+1)%points.length]]),
    corners:points.filter((p,i)=>turn[i]*way<-1e-9).map(([x,z])=>({name:'wall',box:[x-.02,x+.02,z-.02,z+.02]}))};
}
// Whether a straight walk between two spots inside the church leaves it. Whoever comes from outside, from the street or
// the sacristy, passes a wall only once: at the door, where the rite's own waypoints lead.
function leavesChurch(a,b){
  const walls=parishWalls();
  if(!walls)return false;
  const side=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  const crossed=walls.edges.filter(([c,d])=>side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0).length;
  return crossed>(insideWalls(a)&&insideWalls(b)?0:1);
}
const planOf=q=>[q[0]/SCALE+500,q[1]/SCALE+440];
const chancelBars=(a,b)=>sanctuaryShape==='chancel'&&!walkSpace()&&chancelBlocks(planOf(a),planOf(b));
// The nearest spot to p that is `side` metres to the side of all these footprints or `front` metres before or behind
// them; the front when it is as near as another. Null when there is none within reach.
function freeSpot(p,[side,front],obstacles){
  const boxes=obstacles.map(({box:[l,r,b,f],seat})=>[l-side,r+side,seat?-Infinity:b-front,f+front]); // nobody stands behind a seat
  const free=([x,z])=>boxes.every(([l,r,b,f])=>x<=l+1e-6||x>=r-1e-6||z<=b+1e-6||z>=f-1e-6);
  if(free(p))return p;
  // The nearest spot outside a number of boxes lies straight across one side, or where two sides meet.
  const xs=[p[0],...boxes.flatMap(([l,r])=>[l-.001,r+.001])],zs=boxes.flatMap(([,,b,f])=>[f+.001,b-.001]).filter(Number.isFinite);
  let best=null,length=2.5;
  for(const z of [...zs,p[1]])for(const x of xs){
    const d=metresApart(p,[x,z]);
    if(d<length-1e-6&&free([x,z])&&insideWalls([x,z],front)&&!chancelBars(p,[x,z])){best=[x,z];length=d;}
  }
  return best;
}
// Metres on the floor for a place of the reference plan. Next to furniture it keeps its real distance from it: small
// churches squeeze the plan together, but an ambo is as wide there as anywhere, and the servers beside it would stand
// inside it. The altar is made smaller in those churches, and the places round it move in with it.
function placeAt(p){
  const spot=floorAt(p);
  if(!walkSpace())return spot;
  const name=Object.keys(LAYOUT_ZONES).find(id=>{const [l,r,t,b]=LAYOUT_ZONES[id];return p[0]>=l&&p[0]<=r&&p[1]>=t&&p[1]<=b;});
  if(!name||name==='altar'&&p[1]>240)return spot; // the ministers in line before the altar are not beside it
  const [x,z]=fixtureFloor(layoutAt(name)),base=LAYOUT_DEFAULTS[name],size=SCALE*(name==='altar'?altarFootprint[1]:name==='ministers'?benchSize():1);
  // Whoever is up in the sanctuary stays behind the edge of its step.
  const beside=[x+(p[0]-base[0])*size,Math.min(z+(p[1]-base[1])*size,floorOf([500,295])[1])];
  return insideWalls(beside,BODY[1])?beside:spot;
}
// Where somebody sent to a place of the reference plan really stands: never inside a table, whatever the church.
function standAt(p){
  const {stands}=floorState(),key=p.join();
  if(!stands.has(key)){
    if(stands.size>5000)stands.clear();
    const spot=placeAt(p),obstacles=walkObstacles().filter(o=>!o.block),tables=obstacles.filter(o=>!o.seat);
    const seated=obstacles.some(o=>o.seat&&!clearOf(spot,o));
    stands.set(key,seated||freeSpot(spot,BODY,tables)===spot?spot
      :freeSpot(spot,BODY,obstacles)||freeSpot(spot,[.15,.15],tables)||spot);
  }
  return stands.get(key);
}

// The point of the reference plan for a spot [x,z] on the floor where the player clicked. Two places of the plan can lie on
// the same spot when a layout moves the furniture, and some places move as a group. So near a place where the player may
// go (`sent`) the click is measured from that place on the floor, or from where one really stands there: the nearest counts.
const CLICK_NEAR=60; // plan units; more than the most a right answer may be away (MOVE_TOLERANCE in mass-game-logic.js)
function planAt(at,sent=[]){
  const space=walkSpace(),apart=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
  let mapped=space?RealParishSpace.worldToPlan(at[0],at[1],space):[at[0]/SCALE+500,at[1]/SCALE+440];
  if(typeof ChurchProfiles!=='undefined')mapped=ChurchProfiles.mapNave(mapped,ChurchProfiles.active,true);
  const plan=furnitureUnpoint(mapped);
  const beside=sent.flatMap(place=>[floorAt(place),standAt(place)].map(spot=>
    ({far:apart(at,spot)/SCALE,point:place.map((n,i)=>n+(at[i]-spot[i])/SCALE)}))).sort((a,b)=>a.far-b.far);
  if(beside[0]?.far<=CLICK_NEAR)return beside[0].point;
  // A click away from all of them must not be taken for one of them.
  return [plan,...beside.map(b=>b.point)].find(p=>sent.every(place=>apart(p,place)>CLICK_NEAR))||plan;
}

// ---------- the way round ----------
function crossesBox(a,b,[l,r,back,front],margin){
  const x0=l-margin,x1=r+margin,z0=back-margin,z1=front+margin;
  if(a[0]<=x0&&b[0]<=x0||a[0]>=x1&&b[0]>=x1||a[1]<=z0&&b[1]<=z0||a[1]>=z1&&b[1]>=z1)return false;
  // The line reaches into the box unless all four corners lie on one side of it.
  const dx=b[0]-a[0],dz=b[1]-a[1],side=(x,z)=>dx*(z-a[1])-dz*(x-a[0]);
  const s=[side(x0,z0),side(x1,z0),side(x0,z1),side(x1,z1)];
  return Math.min(...s)<-1e-9&&Math.max(...s)>1e-9;
}
// Whether a straight walk is barred. Somebody who already stands closer to a table than the usual clearance may
// leave it (or arrive there) without keeping it.
// A negative clearance goes round nothing but the walls of the church and keeps that far from their corners.
const WALLS_ONLY=[-WALK_CLEARANCE,-.1];
function walkBarred(a,b,clearance){
  if(clearance.beside)return !coffinPasses(a,b,clearance.beside);
  if(leavesChurch(a,b))return true;
  const walls=clearance<0;
  clearance=Math.abs(clearance);
  for(const o of walls?cornersOnly():routeObstacles()){
    if(!crossesBox(a,b,o.box,clearance-.002))continue;
    const near=Math.min(clearOf(a,o),clearOf(b,o));
    if(o.block&&near<=0)continue;
    if(near>=clearance||crossesBox(a,b,o.box,near-.002))return true;
  }
  return chancelBars(a,b);
}
// The coffin needs more room than a walker: its way is looked for with so many metres free on every side of it.
const COFFIN_WAY=[{beside:.15},{beside:.02}];
// Whether the coffin, which always lies along the church, can be wheeled straight from a to b past walls and furniture.
function coffinPasses(a,b,beside){
  if(!insideWalls(a)||!insideWalls(b))return !leavesChurch(a,b); // through the door
  const state=floorState(),w=COFFIN[0]+beside,l=COFFIN[1]+beside,along=[b[1]-a[1],a[0]-b[0]];
  state.coffinEdges??=[...parishWalls()?.edges||[],...walkObstacles().filter(o=>!o.block).flatMap(({box:[x0,x1,z0,z1]})=>
    [[[x0,z0],[x1,z0]],[[x1,z0],[x1,z1]],[[x1,z1],[x0,z1]],[[x0,z1],[x0,z0]]])];
  // Clear of an edge when some direction shows a gap between it and the strip of floor the coffin passes over.
  const [x0,x1]=[Math.min(a[0],b[0])-w,Math.max(a[0],b[0])+w],[z0,z1]=[Math.min(a[1],b[1])-l,Math.max(a[1],b[1])+l];
  return state.coffinEdges.every(([p,q])=>p[0]<=x0&&q[0]<=x0||p[0]>=x1&&q[0]>=x1||p[1]<=z0&&q[1]<=z0||p[1]>=z1&&q[1]>=z1||
    [along,[q[1]-p[1],p[0]-q[0]]].some(([x,z])=>{
      const at=s=>s[0]*x+s[1]*z,half=w*Math.abs(x)+l*Math.abs(z);
      return (x||z)&&(Math.max(at(p),at(q))<=Math.min(at(a),at(b))-half+1e-6||Math.min(at(p),at(q))>=Math.max(at(a),at(b))+half-1e-6);
    }));
}
// Length of a straight walk, with PLACE_DETOUR for each place it goes through; Infinity when furniture bars it.
function walkCost(a,b,clearance){
  if(walkBarred(a,b,clearance))return Infinity;
  const through=(floorCache.places||walkPlaces()).filter(o=>crossesBox(a,b,o.box,.1)&&clearOf(a,o)&&clearOf(b,o)).length;
  return metresApart(a,b)+PLACE_DETOUR*through;
}
const routeObstacles=()=>waysNow().route||(waysNow().route=[...walkObstacles(),...cornersOnly()]);
// What is gone round even where the furniture is not: the corners of the walls, and the coffin.
const cornersOnly=()=>waysNow().corners||(waysNow().corners=[...parishWalls()?.corners||[],...(coffinInWay?[coffinBox()]:[])]);
// Corners a walk may turn at: just outside every footprint, inside the church and not behind the seats at the wall.
function walkNodes(clearance){
  const state=waysNow();
  if(state.nodes.has(clearance))return state.nodes.get(clearance);
  if(clearance.beside){
    const [w,l]=COFFIN.map(n=>n+clearance.beside+.004),turns=[...parishWalls()?.corners||[],...walkObstacles().filter(o=>!o.block)];
    const nodes=turns.flatMap(({box:[x0,x1,z0,z1]})=>[[x0-w,z0-l],[x1+w,z0-l],[x0-w,z1+l],[x1+w,z1+l]])
      .filter(q=>insideWalls(q)&&coffinPasses(q,q,clearance.beside)).map(at=>({at,to:null}));
    state.nodes.set(clearance,nodes);
    return nodes;
  }
  const walls=clearance<0,obstacles=walls?cornersOnly():routeObstacles(),space=walkSpace();
  const gap=Math.abs(clearance)+.004;
  const corners=(list,gap)=>list.flatMap(({box:[l,r,b,f]})=>[[l-gap,b-gap],[r+gap,b-gap],[l-gap,f+gap],[r+gap,f+gap]]);
  const points=[...corners(obstacles,gap),...(walls?[]:corners(walkPlaces(),.11))];
  if(sanctuaryShape==='chancel'&&!space){
    for(const [wall,span] of [[CHANCEL.walls[0],CHANCEL.doors.left],[CHANCEL.walls[1],CHANCEL.doors.right]])
      for(const side of [-14,14])points.push(floorOf([wall+side,(span[0]+span[1])/2]));
    for(const span of Object.values(CHANCEL.archDoors))
      for(const side of [-14,14])points.push(floorOf([(span[0]+span[1])/2,CHANCEL.face+side]));
  }
  const nodes=points.filter(q=>insideWalls(q)&&obstacles.every(o=>clearOf(q,o)>=clearance-1e-6)).map(at=>({at,to:null}));
  state.nodes.set(clearance,nodes);
  return nodes;
}
function nodeNeighbours(node,nodes,clearance){
  return node.to||(node.to=nodes.filter(n=>n!==node).map(n=>[n,walkCost(node.at,n.at,clearance)]).filter(([,cost])=>cost<Infinity));
}
// The shortest way from a to b that keeps clear of the furniture (Dijkstra over the corners); [b] when it is straight.
function wayRound(a,b){
  floorState();
  const {ways}=waysNow(),key=[...a,...b].join();
  if(!ways.has(key)){
    if(ways.size>5000)ways.clear();
    ways.set(key,findWay(a,b));
  }
  return ways.get(key);
}
const USUAL_WAY=[WALK_CLEARANCE,.12,...WALLS_ONLY];
function findWay(a,b,clearances=USUAL_WAY){
  if(walkCost(a,b,clearances[0])<=metresApart(a,b))return [b];
  for(const clearance of clearances){
    const nodes=walkNodes(clearance),dist=new Map(),from=new Map(),open=new Set();
    const last=new Map();
    let best=null,length=walkCost(a,b,clearance);
    for(const n of nodes){
      const first=walkCost(a,n.at,clearance),end=walkCost(n.at,b,clearance);
      if(first<Infinity){dist.set(n,first);open.add(n);}
      if(end<Infinity)last.set(n,end);
    }
    while(open.size){
      let at=null;for(const n of open)if(!at||dist.get(n)<dist.get(at))at=n;
      open.delete(at);
      if(dist.get(at)>=length)break;
      if(last.has(at)&&dist.get(at)+last.get(at)<length){best=at;length=dist.get(at)+last.get(at);}
      for(const [n,cost] of nodeNeighbours(at,nodes,clearance)){
        const total=dist.get(at)+cost;
        if(!(total>=dist.get(n))){dist.set(n,total);from.set(n,at);open.add(n);}
      }
    }
    if(Number.isFinite(length)){
      const way=[b];
      for(let n=best;n;n=from.get(n))way.unshift(n.at);
      return way;
    }
  }
  return [b]; // No way at all: better straight on than not at all.
}
// The walk through points of the reference plan, in metres: {pts, legs, length}. legs[i] is the distance at which
// planned point i is reached; seat is the distance at which somebody turns to step back into a seat.
// `coffin`: the walker brings the coffin along, and goes where that can pass.
function walkRoute(planned,coffin=false){
  const obstacles=walkObstacles(),open=[...obstacles.filter(o=>!o.block),...(coffinInWay?[coffinBox()]:[])];
  const stops=planned.map((p,i)=>i===0||i===planned.length-1?standAt(p):coffin?placeAt(p):freeSpot(placeAt(p),[WALK_CLEARANCE,WALK_CLEARANCE],open));
  const seatOf=q=>obstacles.find(o=>o.seat&&!clearOf(q,o));
  const front=(q,seat)=>[q[0],seat.box[3]+WALK_CLEARANCE+.005];
  const pts=[stops[0]],legs=[0];
  let length=0,seat=Infinity;
  const go=q=>{const d=metresApart(pts[pts.length-1],q);if(d>1e-6){pts.push(q);length+=d;}};
  for(let i=1;i<stops.length;i++){
    let to=stops[i];
    if(to){
      const from=pts[pts.length-1],leaving=seatOf(from),taking=i===stops.length-1?seatOf(to):null;
      if(leaving&&leaving===taking&&metresApart(from,to)<SEAT_STEP)go(to);
      else if(metresApart(from,to)>1e-6){
        const start=leaving?front(from,leaving):from,end=taking?front(to,taking):to;
        go(start);
        for(const q of coffin?findWay(start,end,[...COFFIN_WAY,...USUAL_WAY]):wayRound(start,end))go(q);
        if(taking){seat=length;go(to);}
      }
    }
    legs.push(length);
  }
  return {pts,legs,length,seat};
}
function alongRoute(route,metres){
  let left=Math.max(0,metres);
  for(let i=1;i<route.pts.length;i++){
    const d=metresApart(route.pts[i-1],route.pts[i]);
    if(left<=d)return lerp(route.pts[i-1],route.pts[i],d?left/d:1);
    left-=d;
  }
  return route.pts[route.pts.length-1];
}
// Which way a walker looks: a little ahead, so that corners are rounded; a seat is backed into, facing the people.
function routeHeading(route,metres){
  if(metres>=route.seat-.02)return 0;
  const a=alongRoute(route,metres),b=alongRoute(route,Math.min(route.seat,route.length,metres+.3));
  return Math.atan2(b[0]-a[0],b[1]-a[1]);
}

// ---------- walks of the rite ----------
// Nothing changes place by itself: whoever takes something up, or puts it down, first goes to where it is. The rite
// (mass-rite.js) often leaves its bearer a few steps away. These steps are only seen; the rules know nothing of them.
const ARM_REACH=.95,ERRAND_MOST=8;     // metres from which a hand can reach, and the longest way anybody is sent
const HAND_TO_HAND=1.3;
const HANDS_BUSY=1;                    // seconds for taking something up or putting it down (settleObject in mass-3d.js)
function errandsOf(i,role){
  const list=[];
  for(const [name,events] of Object.entries(STEPS[i].props||{})){
    if(name==='coffin'||name==='drape'||name==='mitre'||name==='thurible')continue;
    let held=starts[i].props[name];
    if(!held)continue;
    for(const e of events){
      if(e.hide!==undefined){held={...held,h:e.hide};continue;}
      const from=held;held={by:e.by,at:e.at,h:held.h};
      if(from.h)continue;
      if(e.by===role&&from.at)list.push({u:e.t,until:e.t,spot:propSpot(name,from.at),altar:onAltar(from.at)});
      else if(e.at&&from.by===role)list.push({u:e.a,until:Math.max(e.b,e.a),spot:propSpot(name,e.at),altar:onAltar(e.at)});
      else if(e.by===role&&from.by&&from.by!==role)list.push({u:e.t,until:e.t,giver:from.by});
    }
  }
  // What is taken up or put down one after the other in the same place needs one errand.
  const errands=[];
  for(const next of list.sort((a,b)=>a.u-b.u)){
    const last=errands[errands.length-1];
    if(last?.spots&&next.spot&&next.u-last.u<.06&&metresApart(last.spots[0],next.spot)<1.9){
      last.spots.push(next.spot);last.until=Math.max(last.until,next.until);
    }else errands.push({...next,spots:next.spot&&[next.spot]});
  }
  for(const e of errands)if(e.spots)e.spot=[0,1].map(k=>e.spots.reduce((sum,p)=>sum+p[k],0)/e.spots.length);
  return errands;
}
const partsSpot=(start,parts,u)=>{
  let spot=start;
  for(const part of parts){
    if(u<=part.a)return spot;
    if(u<part.b)return alongRoute(part,walkDone(part,u));
    spot=part.pts[part.pts.length-1];
  }
  return spot;
};
// Places to stand for reaching a spot, the best first: near it, clear of the furniture and of the others.
function reachFrom(own,{spot,altar},others){
  const tables=walkObstacles().filter(o=>!o.block),tries=[];
  // At the altar straight behind it or before it, where the Priest and the Deacon stand anyway.
  if(altar)for(const dx of [0,-.35,.35,-.65,.65])for(const y of [122,214])tries.push([spot[0]+dx,standAt([500,y])[1]]);
  else for(let k=0;k<16;k++)for(const r of [.55,.7,.85,1])tries.push([spot[0]+r*Math.cos(k*Math.PI/8),spot[1]+r*Math.sin(k*Math.PI/8)]);
  const places=[];
  for(const at of tries){
    if(!insideWalls(at,BODY[1])||!altar&&freeSpot(at,BODY,tables)!==at)continue;
    const crowd=Math.min(9,...others.map(q=>metresApart(q,at)));
    const cost=metresApart(at,spot)*2+metresApart(at,own)*.25+(crowd<.6?3+(.6-crowd)*5:0);
    places.push({at,cost});
  }
  return places.sort((a,b)=>a.cost-b.cost).slice(0,30).map(place=>place.at);
}
// How near a walk comes to the others in part of a step. Whoever comes first in ACTORS chooses first.
const roleOrder=Object.keys(ACTORS);
function elbowRoom(i,role,start,parts,from,to){
  const visible=typeof scenario==='undefined'?null:scenario?.visible;
  const others=roleOrder.filter(other=>other!==role&&(!visible||visible.has(other))).map(other=>
    roleOrder.indexOf(other)<roleOrder.indexOf(role)?walksOf(i,other):ritualWalks(i,other));
  let least=Infinity;
  for(let k=0;k<=60;k++){
    const u=from+(to-from)*k/60,spot=partsSpot(start,parts,u);
    for(const other of others)least=Math.min(least,metresApart(spot,partsSpot(other.from,other.parts,u)));
  }
  return least;
}
// Tries the places one after the other; nobody goes anywhere where they would walk into somebody else.
function goOnErrand(i,role,parts,start,errand){
  const own=partsSpot(start,parts,errand.u),from=Math.max(0,errand.u-.1),to=Math.min(1,errand.until+.1);
  const usual=Math.min(.55,elbowRoom(i,role,start,parts,from,to)-.02);
  for(const place of errandPlaces(i,role,own,errand)){
    if(metresApart(own,place)<.15)return;
    const tried=parts.slice();
    detour(i,tried,own,place,errand);
    const first=tried.find((part,k)=>part!==parts[k]),last=tried.findLast((part,k)=>part!==parts[k-tried.length+parts.length]);
    if(!first)return;
    if(elbowRoom(i,role,start,tried,first.a,last.b)<usual)continue;
    parts.splice(0,parts.length,...tried);
    return;
  }
}
function errandPlaces(i,role,own,errand){
  const {u,giver}=errand;
  // Of those who choose later only the walk of the rite is known.
  const placed=other=>{
    const {from,parts}=roleOrder.indexOf(other)<roleOrder.indexOf(role)?walksOf(i,other):ritualWalks(i,other);
    return partsSpot(from,parts,u);
  };
  if(giver){
    const them=placed(giver),far=metresApart(own,them);
    if(far<=HAND_TO_HAND||far>ERRAND_MOST)return [];
    // Straight up to them, or round them where somebody else stands in between.
    const tables=walkObstacles().filter(o=>!o.block),straight=Math.atan2(own[1]-them[1],own[0]-them[0]);
    return [0,1,-1,2,-2,3,-3,4,-4,5,-5].map(k=>[them[0]+.95*Math.cos(straight+k*.4),them[1]+.95*Math.sin(straight+k*.4)])
      .filter(at=>insideWalls(at,BODY[1])&&freeSpot(at,BODY,tables)===at);
  }
  if(errand.spots.every(spot=>metresApart(own,spot)<=ARM_REACH)||metresApart(own,errand.spot)>ERRAND_MOST)return [];
  const visible=typeof scenario==='undefined'?null:scenario?.visible;
  return reachFrom(own,errand,Object.keys(ACTORS).filter(other=>!visible||visible.has(other)).map(placed).filter(q=>metresApart(q,own)>.05));
}
// Changes the walks of one step so that they lead past `to` at the moment of the errand.
function detour(i,parts,own,to,{u,until}){
  const route=(a,b)=>floorWay(i,until,a,b);
  const SHORT=.003,during=parts.find(part=>part.a<u&&part.b>u);
  if(during){
    // Already on the way: past the place, and then on to where the walk ends.
    const k=parts.indexOf(during),last=during.pts[during.pts.length-1],limit=k+1<parts.length?parts[k+1].a:1;
    const end=Math.max(during.b,Math.min(limit,until+.02));
    if(u-during.a>SHORT&&end-u>SHORT)
      parts.splice(k,1,{a:during.a,b:u,...route(during.pts[0],to)},{a:Math.min(until,end-SHORT),b:end,...route(to,last)});
    return;
  }
  const at=parts.filter(part=>part.b<=u).length,next=parts[at];
  // The clock of the rite waits for walkers, so a short time is no hurry.
  const free=at?parts[at-1].b:0,limit=next?next.a:1,lead=Math.min(.08,(u-free)*.9),back=Math.min(.08,(limit-until)*.9);
  if(lead<SHORT){
    // Only just arrived: the last walk leads there straight away.
    const before=parts[at-1];
    if(!before||back<SHORT&&!next)return;
    parts.splice(at-1,1,{a:before.a,b:before.b,...route(before.pts[0],to)});
  }else{
    if(back<SHORT&&!next)return; // at the end of a step nobody could come back in time
    parts.splice(at,0,{a:u-lead,b:u,...route(own,to)});
  }
  const after=parts.indexOf(next);
  if(next&&(back<.02||next.a-until<.06)){
    // On from there without going back first.
    parts.splice(after,1,{a:Math.max(next.a,Math.min(until,next.b-SHORT)),b:next.b,...route(to,next.pts[next.pts.length-1])});
  }else parts.splice(next?after:parts.length,0,{a:until+back*.15,b:until+back,...route(to,own)});
}
// The walk between two spots on the floor; a seat is left and taken from its front, as in walkRoute.
function floorWay(i,end,a,b){
  const seatOf=q=>walkObstacles().find(o=>o.seat&&!clearOf(q,o)),leaving=seatOf(a),taking=seatOf(b);
  const front=(q,seat)=>[q[0],seat.box[3]+WALK_CLEARANCE+.005],from=leaving?front(a,leaving):a,to=taking?front(b,taking):b;
  const pts=[a,...(leaving?[from]:[]),...inStep(i,end,()=>wayRound(from,to))];
  const length=pts.reduce((sum,q,k)=>k?sum+metresApart(pts[k-1],q):0,0);
  return taking?{pts:[...pts,b],length:length+metresApart(to,b),seat:length,legs:[]}:{pts,length,seat:Infinity,legs:[]};
}
// The walks of one role in one step: like actorAt in mass-rite.js, but on the floor.
function walksOf(i,role){
  const {walks}=stepState(),key=i+role;
  if(walks.has(key))return walks.get(key);
  const {from,parts:ritual,coffin}=ritualWalks(i,role),parts=ritual.slice();
  if(!coffin)for(const errand of errandsOf(i,role)){
    goOnErrand(i,role,parts,from,errand);
    // Nobody walks off before the hands are done.
    const done=errand.u+(HANDS_BUSY+.4*((errand.spots?.length||1)-1))/STEPS[i].dur,k=parts.findIndex(part=>part.a>=errand.u-1e-9);
    if(k<0||parts[k].a>=done)continue;
    const {a,b}=parts[k];
    parts[k]={...parts[k],a:Math.max(a,Math.min(done,b-Math.max(.02,.4*(b-a))))};
  }
  const result={from,parts};
  walks.set(key,result);
  return result;
}
// The same as the rite gives them, without the errands.
function ritualWalks(i,role){
  const {walks}=stepState(),key='rite '+i+role;
  if(walks.has(key))return walks.get(key);
  let p=starts[i].pos[role],end=0;
  const coffin=[starts[i].props.coffin,...STEPS[i].props?.coffin||[]].some(state=>state?.by===role);
  const parts=segs(STEPS[i].mv&&STEPS[i].mv[role]).map(s=>{
    const part={a:Math.max(s.a,end),b:s.b,...inStep(i,s.b,()=>walkRoute([p,...s.p],coffin))};
    p=s.p[s.p.length-1];end=s.b;
    return part;
  });
  const result={from:standAt(starts[i].pos[role]),parts,coffin};
  walks.set(key,result);
  return result;
}
const walkDone=(part,u)=>u<=part.a?0:u>=part.b?part.length:part.length*ease((u-part.a)/(part.b-part.a));
// Where a minister is at moment u of step i, in metres on the floor.
function walkSpot(i,role,u){
  const {from,parts}=walksOf(i,role);
  let spot=from;
  for(const part of parts){
    if(u<=part.a)return spot;
    if(u<part.b)return alongRoute(part,walkDone(part,u));
    spot=part.pts[part.pts.length-1];
  }
  return spot;
}
// Metres walked since the step began.
const walkedBy=(i,role,u)=>walksOf(i,role).parts.reduce((sum,part)=>sum+walkDone(part,u),0);
function walkHeading(i,role,u){
  const part=walksOf(i,role).parts.find(s=>u<s.b);
  return part?routeHeading(part,walkDone(part,u)):0;
}

// Where the coffin on its bier is while `by` brings it: it goes the same way, ahead of its bearer up the aisle and behind
// on the way out, so that it follows every turn between the walls.
function coffinSpot(i,by,u){
  const beside=spot=>besideBearer(spot,'coffin'),part=walksOf(i,by).parts.find(s=>u>s.a&&u<s.b);
  if(!part)return beside(walkSpot(i,by,u));
  const first=part.pts[0],last=part.pts[part.pts.length-1],done=walkDone(part,u);
  if(last[1]>first[1])return alongRoute({pts:[beside(first),...part.pts]},done);
  return alongRoute({pts:[...part.pts,beside(last)]},done+metresApart(last,beside(last)));
}

// ---------- the people coming forward ----------
// Every third person goes to a minister of Communion (or, on Ash Wednesday, for the ashes) and back.
// Returns null, or {a,b: when, there, back: routes}; the way there takes CROWD_THERE of the time.
const CROWD_THERE=.43,CROWD_BACK=.55;
function crowdWalk(step,index,count,home,spot){
  const special=step.special?.type==='communion'||step.special?.type==='ashes'?step.special:null;
  if(!special||index%3)return null;
  const {crowd}=stepState(),key=[STEPS.indexOf(step),index,count].join();
  const known=crowd.get(key);
  if(known&&known.home[0]===home[0]&&known.home[1]===home[1])return known;
  const number=Math.ceil(count/3),span=special.b-special.a,duration=span*.35;
  const a=special.a+(span-duration)*(index/3)/Math.max(1,number-1);
  const side=home[0]<500?-1:1,lanes=special.lanes||[487,513];
  const stations=special.stations||[...(special.bothKinds||special.deaconHosts?[[470,318],[530,318]]:[[500,318]]),...(special.emhc?[[620,318]]:[])];
  const station=stations[(index/3)%stations.length];
  const aisle=side<0?lanes[0]:lanes[1],outer=side<0?112:888;
  const route=(...points)=>{
    // In a church whose walls step in, the straight way to the next point may lead outside or brush past a corner.
    const past=coffinInWay?[coffinBox()]:[],clear=q=>freeSpot(q,[WALK_CLEARANCE,WALK_CLEARANCE],past)||q;
    const pts=points.map(p=>p===home?spot||floorAt(home):clear(floorAt(p))).flatMap((q,i,all)=>i&&walkBarred(all[i-1],q,WALLS_ONLY[0])?findWay(all[i-1],q,WALLS_ONLY):[q]);
    return {pts,length:pts.reduce((sum,q,i)=>i?sum+metresApart(pts[i-1],q):0,0)};
  };
  const walk=inStep(STEPS.indexOf(step),0,()=>({home,a,b:a+duration,there:route(home,[aisle,home[1]],[aisle,340],station),
    back:naveIsFull()?route(station,[aisle,340],[aisle,home[1]],home):route(station,[outer,330],[outer,home[1]],home)}));
  crowd.set(key,walk);
  return walk;
}
// Null while this person is in the bench; otherwise where they are, whether they are receiving, which way they look and
// how many metres they have walked.
function crowdSpot(walk,u){
  const t=walk?(u-walk.a)/(walk.b-walk.a):0;
  if(t<=0||t>=1)return null;
  if(t>=CROWD_THERE&&t<CROWD_BACK)return {spot:walk.back.pts[0],receiving:true,heading:Math.PI,walked:walk.there.length};
  const there=t<CROWD_THERE,route=there?walk.there:walk.back;
  const metres=route.length*(there?t/CROWD_THERE:(t-CROWD_BACK)/(1-CROWD_BACK));
  const spot=alongRoute(route,metres),ahead=alongRoute(route,Math.min(route.length,metres+.3));
  return {spot,receiving:false,walked:metres+(there?0:walk.there.length),
    heading:metresApart(spot,ahead)>1e-6?Math.atan2(ahead[0]-spot[0],ahead[1]-spot[1]):Math.PI};
}

// ---------- the clock ----------
// The rite gives every walk a share of its step, which was chosen for a diagram: a server may have one second for
// eight metres. Instead of letting anybody run, the clock waits, as it does for a spoken line. walkClock(i) lists the
// seconds that whoever has the most to do needs for the walks up to each moment of step i, at the natural pace;
// paceClock lets time go on only as far as that walker gets.
function walkClock(i){
  const {clocks}=stepState();
  if(clocks.has(i))return clocks.get(i);
  const visible=typeof scenario!=='undefined'&&scenario?.visible;
  const parts=Object.keys(ACTORS).filter(role=>!visible||visible.has(role)).map(role=>walksOf(i,role).parts).filter(p=>p.length);
  // Fine enough to follow the shortest walk while it speeds up and slows down.
  const step=STEPS[i],shortest=Math.min(1,...parts.flat().map(s=>s.b-s.a));
  const count=Math.max(1,Math.ceil(step.dur*100),Math.min(24000,Math.ceil(100/shortest))),seconds=new Float64Array(count+1);
  const crowd=(typeof crowdWalks==='function'?crowdWalks(step):[]).map(w=>{
    const span=w.b-w.a;
    return [[w.a,w.a+span*CROWD_THERE,w.there.length],[w.a+span*CROWD_BACK,w.b,w.back.length]].map(([a,b,length])=>[a,b,length/crowdPace(length)]);
  });
  for(let k=0;k<count;k++){
    const from=k/count,to=(k+1)/count;
    let most=0;
    for(const p of parts)most=Math.max(most,p.reduce((sum,s)=>sum+(walkDone(s,to)-walkDone(s,from))/paceFor(s.length),0));
    // Communicants set out at full speed, so a moment of which they walk only a part counts whole.
    for(const w of crowd)most=Math.max(most,w.reduce((sum,[a,b,needs])=>to>a&&from<b?sum+needs*(to-from)/(b-a):sum,0));
    seconds[k+1]=seconds[k]+most;
  }
  clocks.set(i,seconds);
  return seconds;
}
// The time of the rite, not later than `to`, that can be reached from `from` by walking for so many seconds.
function paceClock(from,to,seconds){
  let i=STEPS.length-1,time=from,left=seconds*walkPace;
  while(i>0&&stepStart[i]>from)i--;
  for(;i<STEPS.length&&time<to;i++){
    const clock=walkClock(i),count=clock.length-1,dur=STEPS[i].dur;
    const end=i===STEPS.length-1?Infinity:stepStart[i]+dur;
    const place=Math.min(count,Math.max(0,(time-stepStart[i])/dur*count)),k=Math.min(count-1,Math.floor(place));
    const limit=clock[k]+(clock[k+1]-clock[k])*(place-k)+left;
    if(clock[count]<=limit+1e-9){
      left=limit-clock[count];time=Math.min(to,end);
      continue;
    }
    let low=k,high=count;
    while(high-low>1){const mid=(low+high)>>1;if(clock[mid]<=limit)low=mid;else high=mid;}
    const reached=low+(limit-clock[low])/(clock[low+1]-clock[low]);
    return Math.min(to,Math.max(from,stepStart[i]+reached/count*dur));
  }
  return Math.min(to,time);
}
