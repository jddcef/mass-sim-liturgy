'use strict';

// How figures cross the church floor. The rite (mass-rite.js) gives each walk as waypoints on the reference plan.
// Only those waypoints are mapped into the chosen layout; the walk between them is worked out here in metres on the
// floor, around the furniture. Mapping every point of a walk instead would squeeze the distance the chair has moved
// into the narrow strip between two furniture zones, and whoever crossed it would jump.
// No DOM and no Three.js: tested in mass-walks.test.cjs.

const SCALE=.025;       // metres per plan unit
// Above about 2 m/s people run. The clock of the rite waits for whoever would have to go faster (walkClock).
const WALK_PACE=2;
const WALK_CLEARANCE=.3; // metres a walk keeps from furniture, where there is room
const STAND_CLEARANCE=.15;
const SEAT_STEP=.6;     // moves shorter than this along one bench are made without standing out in front of it
const PLACE_DETOUR=2;   // metres somebody will go out of their way so as not to walk through a reader or the Priest

const walkSpace=()=>typeof RealParishShells!=='undefined'?RealParishShells.space():null;
// Metres on the floor, [x,z], for a point of the chosen layout (after layoutPoint).
function floorOf(mapped){
  const space=walkSpace();
  return space?RealParishSpace.planToWorld(mapped,space):[(mapped[0]-500)*SCALE,(mapped[1]-440)*SCALE];
}
// Metres on the floor for a point of the reference plan. Only for places: a walk needs walkSpot or walkRoute.
const floorAt=p=>floorOf(layoutPoint(p));
// Where a movable fixture stands. Its position is already part of the chosen layout, so it is not mapped again.
const fixtureFloor=q=>floorOf(typeof ChurchProfiles==='undefined'?q:ChurchProfiles.mapNave(q));
const metresApart=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
// Height of the floor: the sanctuary is .32 m up, with a short ramp for the step.
function floorHeight(spot){
  const space=walkSpace(),z=y=>space?RealParishSpace.planToWorld([500,y],space)[1]:(y-440)*SCALE;
  const top=z(295),foot=z(310);
  return spot[1]<top?.32:spot[1]<foot?.32*(foot-spot[1])/(foot-top):0;
}

// ---------- the current church ----------
// What is worked out below is kept: the furniture and the ways round it until the church changes, and the walks and
// clocks of the steps until the church or the celebration changes.
let altarFootprint=[1,1]; // width and depth factors, set by setAltarSize in mass-3d.js
let floorCache=null,stepCache=null;
const walkOptions=()=>typeof scenario!=='undefined'&&scenario?scenario.options:{};
const naveIsFull=()=>typeof naveStyle!=='undefined'&&naveStyle==='full';
function floorState(){
  const options=walkOptions();
  const key=[walkSpace(),typeof ChurchProfiles==='undefined'?null:ChurchProfiles.active,sanctuaryShape,naveIsFull(),
    !!options.baptism,!!options.nativity,...altarFootprint];
  for(const name in LAYOUT_DEFAULTS)key.push(churchLayout[name][0],churchLayout[name][1]);
  if(!floorCache||key.some((value,i)=>value!==floorCache.key[i])){
    floorCache={key,obstacles:null,places:null,nodes:new Map(),ways:new Map()};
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
  add('ambo',beside('ambo',[200,245]),1.2,.8);
  add('credence',beside('credence',[866,130]),2,1.5);
  add('chair',beside('chair',CHAIR),1,.7,{seat:true});
  add('Deacon\'s chair',beside('chair',DCHAIR),.8,.7,{seat:true});
  add('book stand',beside('chair',[545,82]),.65,.4);
  add('bench',beside('ministers',[700,55]),4,.7,{seat:true});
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
  return state.places||(state.places=[AMBO,ALT_P,ALT_D].map(p=>{const [x,z]=floorAt(p);return {box:[x-.25,x+.25,z-.2,z+.2]};}));
}
// How far a spot is from a footprint; 0 inside it.
const clearOf=(p,{box:[l,r,b,f]})=>Math.max(l-p[0],p[0]-r,b-p[1],p[1]-f,0);
function stepOut(p,clearance,obstacles){
  let q=p;
  for(let i=0;i<4;i++){
    const hit=obstacles.find(o=>clearOf(q,o)<clearance-1e-6);
    if(!hit)return q;
    const [l,r,b,f]=hit.box,gap=clearance+.001;
    // The nearest side; the front when it is as near as another. A seat is only left by the front.
    const sides=[[f+gap-q[1],[q[0],f+gap]],...(hit.seat?[]:[[q[1]-b+gap,[q[0],b-gap]],[q[0]-l+gap,[l-gap,q[1]]],[r+gap-q[0],[r+gap,q[1]]]])];
    q=sides.reduce((best,side)=>side[0]<best[0]-1e-6?side:best)[1];
  }
  return null;
}
// Where somebody sent to a place of the reference plan really stands: never inside a table, whatever the layout.
function standAt(p){
  const spot=floorAt(p),obstacles=walkObstacles();
  if(obstacles.some(o=>o.seat&&!clearOf(spot,o)))return spot;
  return stepOut(spot,STAND_CLEARANCE,obstacles.filter(o=>!o.block&&!o.seat))||spot;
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
function walkBarred(a,b,clearance){
  for(const o of floorCache.obstacles||walkObstacles()){
    if(!crossesBox(a,b,o.box,clearance-.002))continue;
    const near=Math.min(clearOf(a,o),clearOf(b,o));
    if(o.block&&near<=0)continue;
    if(near>=clearance||crossesBox(a,b,o.box,near-.002))return true;
  }
  if(sanctuaryShape!=='chancel'||walkSpace())return false;
  const plan=q=>[q[0]/SCALE+500,q[1]/SCALE+440];
  return chancelBlocks(plan(a),plan(b));
}
// Length of a straight walk, with PLACE_DETOUR for each place it goes through; Infinity when furniture bars it.
function walkCost(a,b,clearance){
  if(walkBarred(a,b,clearance))return Infinity;
  const through=(floorCache.places||walkPlaces()).filter(o=>crossesBox(a,b,o.box,.1)&&clearOf(a,o)&&clearOf(b,o)).length;
  return metresApart(a,b)+PLACE_DETOUR*through;
}
// Corners a walk may turn at: just outside every footprint, inside the church and not behind the seats at the wall.
function walkNodes(clearance){
  const state=floorState();
  if(state.nodes.has(clearance))return state.nodes.get(clearance);
  const obstacles=walkObstacles(),space=walkSpace(),gap=clearance+.004;
  const corners=(list,gap)=>list.flatMap(({box:[l,r,b,f]})=>[[l-gap,b-gap],[r+gap,b-gap],[l-gap,f+gap],[r+gap,f+gap]]);
  const points=[...corners(obstacles,gap),...corners(walkPlaces(),.11)];
  if(sanctuaryShape==='chancel'&&!space){
    for(const [wall,span] of [[CHANCEL.walls[0],CHANCEL.doors.left],[CHANCEL.walls[1],CHANCEL.doors.right]])
      for(const side of [-14,14])points.push(floorOf([wall+side,(span[0]+span[1])/2]));
    for(const span of Object.values(CHANCEL.archDoors))
      for(const side of [-14,14])points.push(floorOf([(span[0]+span[1])/2,CHANCEL.face+side]));
  }
  const within=q=>space?RealParishSpace.pointInPolygon(q[0],q[1],space.polygon)
    :q[0]>-11.3&&q[0]<11.3&&q[1]>-10.15&&q[1]<10.5;
  const nodes=points.filter(q=>within(q)&&obstacles.every(o=>clearOf(q,o)>=clearance-1e-6)).map(at=>({at,to:null}));
  state.nodes.set(clearance,nodes);
  return nodes;
}
function nodeNeighbours(node,nodes,clearance){
  return node.to||(node.to=nodes.filter(n=>n!==node).map(n=>[n,walkCost(node.at,n.at,clearance)]).filter(([,cost])=>cost<Infinity));
}
// The shortest way from a to b that keeps clear of the furniture (Dijkstra over the corners); [b] when it is straight.
function wayRound(a,b){
  const {ways}=floorState(),key=[...a,...b].join();
  if(!ways.has(key)){
    if(ways.size>5000)ways.clear();
    ways.set(key,findWay(a,b));
  }
  return ways.get(key);
}
function findWay(a,b){
  if(walkCost(a,b,WALK_CLEARANCE)<=metresApart(a,b))return [b];
  for(const clearance of [WALK_CLEARANCE,.12]){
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
  return [b]; // No way round, as in the smallest churches: better straight on than not at all.
}
// The walk through points of the reference plan, in metres: {pts, legs, length}. legs[i] is the distance at which
// planned point i is reached; seat is the distance at which somebody turns to step back into a seat.
function walkRoute(planned){
  const obstacles=walkObstacles(),open=obstacles.filter(o=>!o.block);
  const stops=planned.map((p,i)=>i===0||i===planned.length-1?standAt(p):stepOut(floorAt(p),WALK_CLEARANCE,open));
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
        for(const q of wayRound(start,end))go(q);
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
// The walks of one role in one step: like actorAt in mass-rite.js, but on the floor.
function walksOf(i,role){
  const {walks}=stepState(),key=i+role;
  if(walks.has(key))return walks.get(key);
  let p=starts[i].pos[role],end=0;
  const parts=segs(STEPS[i].mv&&STEPS[i].mv[role]).map(s=>{
    const part={a:Math.max(s.a,end),b:s.b,...walkRoute([p,...s.p])};
    p=s.p[s.p.length-1];end=s.b;
    return part;
  });
  const result={from:standAt(starts[i].pos[role]),parts};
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
    const pts=points.map(p=>p===home?spot||floorAt(home):floorAt(p));
    return {pts,length:pts.reduce((sum,q,i)=>i?sum+metresApart(pts[i-1],q):0,0)};
  };
  const walk={home,a,b:a+duration,there:route(home,[aisle,home[1]],[aisle,340],station),
    back:naveIsFull()?route(station,[aisle,340],[aisle,home[1]],home):route(station,[outer,330],[outer,home[1]],home)};
  crowd.set(key,walk);
  return walk;
}
// Null while this person is in the bench; otherwise where they are and whether they are receiving.
function crowdSpot(walk,u){
  const t=walk?(u-walk.a)/(walk.b-walk.a):0;
  if(t<=0||t>=1)return null;
  if(t<CROWD_THERE)return {spot:alongRoute(walk.there,walk.there.length*t/CROWD_THERE),receiving:false};
  if(t<CROWD_BACK)return {spot:walk.back.pts[0],receiving:true};
  return {spot:alongRoute(walk.back,walk.back.length*(t-CROWD_BACK)/(1-CROWD_BACK)),receiving:false};
}

// ---------- the clock ----------
// The rite gives every walk a share of its step, which was chosen for a diagram: a server may have one second for
// eight metres. Instead of letting anybody run, the clock waits, as it does for a spoken line. walkClock(i) lists the
// metres covered by the fastest walker up to each moment of step i; paceClock lets time go on only as far as that
// walker gets.
function walkClock(i){
  const {clocks}=stepState();
  if(clocks.has(i))return clocks.get(i);
  const step=STEPS[i],count=Math.max(1,Math.ceil(step.dur*100)),metres=new Float64Array(count+1);
  const visible=typeof scenario!=='undefined'&&scenario?.visible;
  const parts=Object.keys(ACTORS).filter(role=>!visible||visible.has(role)).map(role=>walksOf(i,role).parts).filter(p=>p.length);
  const crowd=(typeof crowdWalks==='function'?crowdWalks(step):[]).map(w=>{
    const span=w.b-w.a;
    return [[w.a,w.a+span*CROWD_THERE,w.there.length],[w.a+span*CROWD_BACK,w.b,w.back.length]];
  });
  for(let k=0;k<count;k++){
    const from=k/count,to=(k+1)/count;
    let most=0;
    for(const p of parts)most=Math.max(most,p.reduce((sum,s)=>sum+walkDone(s,to)-walkDone(s,from),0));
    // Communicants set out at full speed, so a moment of which they walk only a part counts whole.
    for(const w of crowd)most=Math.max(most,w.reduce((sum,[a,b,length])=>to>a&&from<b?sum+length*(to-from)/(b-a):sum,0));
    metres[k+1]=metres[k]+most;
  }
  clocks.set(i,metres);
  return metres;
}
// The time of the rite, not later than `to`, that can be reached from `from` while nobody walks further than `metres`.
function paceClock(from,to,metres){
  let i=STEPS.length-1,time=from,left=metres;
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
