// Walks and places in every church: nobody jumps, runs, passes through the furniture or stands in it (mass-walks.js).
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const context=vm.createContext({assert,console,structuredClone,$:()=>({value:'',checked:false}),window:{}});
for(const file of ['mass-rite.js','mass-scenarios.js','mass-rite-exposition.js','mass-rite-baptism.js','mass-rite-funeral.js','mass-rite-corpus.js',
  'mass-parishes.js','parishes-adct.js','mass-parish-space.js','mass-features.js','mass-walks.js','mass-game-logic.js']){
  vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
}
vm.runInContext(`
  // One frame's walk, with a little room for the steps in which walkClock measures.
  const FPS=20,FRAME=1/FPS,ROOM=1.02;
  let sceneLabels=[],scenario,naveStyle='aisles',RealParishShells={space:()=>null,seats:()=>null};
  const LAYOUTS=Object.fromEntries(Object.entries(LAYOUT_PRESETS).map(([id,preset])=>[id,preset.positions]));
  // What the pages open with (applyAppearance in mass-3d.js): the tabernacle behind the altar, the chair at the side.
  LAYOUTS.opening={...LAYOUT_DEFAULTS,chair:[320,65],tabernacle:[500,32]};
  const full={serverCount:5,deacon:true,lector:true,incense:true,emhc:true,bothKinds:true,collection:true,lectorProcession:true,readerCount:3};
  const three={serverCount:3,deacon:true,lector:true,incense:true},five={...three,serverCount:5};
  const REQUESTS=[full,three,{serverCount:0,deacon:false,lector:false},{serverCount:1,deacon:false,lector:true},
    ...['bishop','confirmation','nativity','candlemas','ashWednesday','palmSunday','holyThursday','goodFriday','baptism','funeral'].map(id=>({...five,[id]:true})),
    ...['exposition','baptism','funeral','corpus'].map(rite=>({rite,serverCount:3,deacon:true}))];
  // People in the benches, as in mass-3d.js, for the way to Communion.
  const crowd=[];for(let y=356;y<=700;y+=34)for(const x of [185,255,325,395,605,675,745,815])crowd.push([x,y]);
  const crowdWalks=step=>crowd.map((home,i)=>crowdWalk(step,i,crowd.length,home)).filter(Boolean);
  let walks=0,frames=0;

  // Plays the whole celebration at 20 frames a second, exactly as the page does, and measures every step taken.
  // Returns the seconds it takes. A step already played in this church, with the same walks, is not played again.
  function play(where,advance=(time)=>paceClock(time,time+FRAME,FRAME),known=new Map(),rate=1){
    const roles=Object.keys(ACTORS).filter(role=>scenario.visible.has(role));
    // Those who walk in one step, and how fast they may: the longer the way, the faster. Everybody else is where the step
    // before left them.
    const moving=i=>new Map([...roles.filter(role=>walksOf(i,role).parts.length).map(role=>[role,{at:u=>walkSpot(i,role,u),
        pace:(from,to)=>Math.max(PACE_SHORT,...walksOf(i,role).parts.filter(s=>s.a<=to&&s.b>=from).map(s=>paceFor(s.length)))}]),
      ...crowdWalks(STEPS[i]).map((walk,n)=>['person '+n,{at:u=>crowdSpot(walk,u)?.spot||walk.there.pts[0],pace:()=>WALK_PACE}])]);
    const shown=new Map(roles.map(role=>[role,walkSpot(0,role,0)]));
    let time=0,i=0,count=0,walkers=moving(0),seconds=0,began=0,last=0;
    const same=()=>JSON.stringify([STEPS[i].dur,STEPS[i].special,roles.flatMap(role=>walksOf(i,role).parts)]);
    const check=u=>{for(const [who,{at,pace}] of walkers){
      const spot=at(u),step=shown.has(who)?metresApart(shown.get(who),spot):0;
      // The frame in which a step begins also holds what was left of the step before, so it is measured by the fastest pace.
      assert.ok(step<=(last?pace(last,u):PACE_LONG)*walkPace*rate*FRAME*ROOM,who+' moves '+step.toFixed(2)+' m in one frame in '+STEPS[i].title+', '+where);
      shown.set(who,spot);
    }last=u;};
    for(;;){
      while(i<STEPS.length-1&&time>=stepStart[i+1]){
        check(1);
        for(const role of roles)assert.ok(metresApart(walkSpot(i,role,1),walkSpot(i+1,role,0))<1e-9,role+' begins '+STEPS[i+1].title+' where the last step ended, '+where);
        known.set(same(),(count-began)*FRAME);
        i++;began=count;
        while(i<STEPS.length-1&&known.has(same())){seconds+=known.get(same());time=stepStart[++i];}
        for(const role of roles)shown.set(role,walkSpot(i,role,0));
        walkers=moving(i);last=0;
      }
      check(Math.min(1,(time-stepStart[i])/STEPS[i].dur));
      count++;
      if(time>=TOTAL-1e-9)break;
      const next=advance(time);
      assert.ok(next>time,'the clock goes on in '+STEPS[i].title+', '+where);
      time=next;
    }
    frames+=count;
    return seconds+count*FRAME;
  }
  // Follows every planned walk closely past the furniture; one that has been followed in this church is not repeated.
  function checkFurniture(where,known){
    STEPS.forEach((step,i)=>{for(const role of Object.keys(ACTORS)){
      if(!scenario.visible.has(role))continue;
      for(const part of walksOf(i,role).parts){
        walks++;
        const way=JSON.stringify(part.pts)+walkObstacles().length;
        if(known.has(way))continue;
        known.add(way);
        for(let metres=0;metres<=part.length;metres+=.1){
          const spot=alongRoute(part,metres),what=role+' in '+step.title+', '+where;
          for(const o of walkObstacles()){
            const clear=clearOf(spot,o);
            // A seat is entered and left within its own depth; people in the benches use their own row.
            if(o.seat)assert.ok(clear>0||metres<.8||metres>part.length-.8,'through the '+o.name+': '+what);
            else if(o.block)assert.ok(clear>0||part.pts.some(q=>q!==spot&&!clearOf(q,o)),'across the '+o.name+': '+what);
            else assert.ok(clear>.1,'too near the '+o.name+': '+what);
          }
          if(sanctuaryShape==='chancel'&&metres){
            const plan=q=>[q[0]/SCALE+500,q[1]/SCALE+440];
            assert.ok(!chancelBlocks(plan(alongRoute(part,metres-.1)),plan(spot)),'through a chancel wall: '+what);
          }
        }
      }
    }});
  }

  for(const [name,positions] of Object.entries(LAYOUTS)){
    churchLayout=structuredClone(positions);
    const followed={open:new Set(),chancel:new Set()},played=new Map();
    for(const request of REQUESTS){
      scenario=buildScenario(request);
      for(sanctuaryShape of ['open','chancel'])checkFurniture(name+' '+sanctuaryShape+' '+JSON.stringify(request),followed[sanctuaryShape]);
      sanctuaryShape='open';
      const seconds=play(name+' '+JSON.stringify(request),undefined,played);
      assert.ok(seconds<TOTAL*1.75,'waiting for walkers stays within reason in '+name+': '+seconds.toFixed(0)+' s instead of '+TOTAL);
    }
  }
  churchLayout=structuredClone(LAYOUTS.opening);
  // The test does see the fault it is for: mapping every point of a walk made the Priest jump by metres.
  scenario=buildScenario(three);
  {
    const i=STEPS.findIndex(step=>step.title==='Sign of the Cross');
    let most=0;
    for(let k=1;k<=STEPS[i].dur*FPS;k++)most=Math.max(most,metresApart(floorAt(actorAt(i,'P',(k-1)/STEPS[i].dur/FPS)),floorAt(actorAt(i,'P',k/STEPS[i].dur/FPS))));
    assert.ok(most>1.5,'the old way jumps');
    // After incensing the altar he goes from it to the chair at the side by the shortest way, round the corner of the altar.
    const [walk]=walksOf(i,'P').parts;
    assert.ok(metresApart(walk.pts[0],floorAt([625,232]))<.01&&walk.length<11.5,'no detours to the chair: '+walk.length);
    assert.deepEqual(walkSpot(i,'P',1),floorAt(CHAIR));
    assert.equal(walkHeading(i,'P',.3499),0,'he takes the chair facing the people');
  }
  // Faster playback moves people faster in proportion, and catching up after a spoken line does not make them jump.
  {
    const once=play('at the usual speed'),thrice=play('at three times the speed',time=>paceClock(time,time+3*FRAME,3*FRAME),undefined,3);
    assert.ok(Math.abs(thrice*3-once)<once*.03,'three times the speed takes a third of the time: '+once.toFixed(0)+' and '+thrice.toFixed(0)+' s');
  }
  play('after spoken lines',time=>paceClock(time,Math.min(TOTAL,time+4),FRAME));
  // The viewer's choice of pace holds for everybody, and changes how long the Mass takes.
  {
    const lengths=Object.entries(WALK_PACES).map(([name,pace])=>{walkPace=pace;return play('walking '+name);});
    walkPace=WALK_PACES.natural;
    assert.ok(lengths[0]>lengths[1]+60&&lengths[1]>lengths[2]+30,'a calm Mass takes longer, a brisk one less: '+lengths.map(Math.round));
    assert.equal(paceFor(1),PACE_SHORT);assert.equal(paceFor(20),PACE_LONG);
    assert.ok(paceFor(4)>PACE_SHORT&&paceFor(4)<paceFor(8),'the longer the way, the faster');
  }
  {
    const still=STEPS.findIndex(step=>step.title==='Greeting');
    assert.ok(!Object.keys(ACTORS).some(role=>walksOf(still,role).parts.length));
    assert.equal(paceClock(stepStart[still]+1,stepStart[still]+5,.001),stepStart[still]+5,'time does not wait when nobody walks');
  }

  // A fixture stands where the layout puts it, once; the ministers' places move with it.
  for(const [name,positions] of Object.entries(LAYOUTS)){
    churchLayout=structuredClone(positions);
    for(const id of Object.keys(LAYOUT_DEFAULTS)){
      let placed;
      furnitureGroups[id]={position:{set:(...at)=>{placed=at;}}};
      refreshFurniture();
      delete furnitureGroups[id];
      const expected=positions[id].map((n,k)=>(n-LAYOUT_DEFAULTS[id][k])*SCALE);
      assert.ok(Math.hypot(placed[0]-expected[0],placed[1],placed[2]-expected[1])<1e-9,id+' stands at its place in '+name);
    }
    const altar=walkObstacles().find(o=>o.name==='altar').box,priest=floorAt(ALT_P);
    assert.ok(altar[2]-priest[1]>.3&&altar[2]-priest[1]<.5,'the Priest stands close behind the altar in '+name);
  }

  // Wherever somebody stands still, there is room for the body: nobody's head sticks out of an ambo or a table.
  const standing=new Map();
  for(const request of REQUESTS){
    scenario=buildScenario(request);
    const {baptism,nativity}=scenario.options;
    STEPS.forEach((step,i)=>{for(const role of Object.keys(ACTORS)){
      if(!scenario.visible.has(role))continue;
      for(const at of [starts[i].pos[role],...segs(step.mv&&step.mv[role]).map(s=>s.p[s.p.length-1])])
        standing.set(JSON.stringify([at,!!baptism,!!nativity]),{at,options:{baptism,nativity},who:role+' in '+step.title});
    }});
  }
  function checkStanding(where){
    for(const {at,options,who} of standing.values()){
      scenario={options};
      const spot=standAt(at),obstacles=walkObstacles();
      if(obstacles.some(o=>o.seat&&!clearOf(spot,o)))continue;
      for(const {name,seat,block,box:[l,r,b,f]} of obstacles)if(!seat&&!block)
        assert.ok(Math.max(l-spot[0],spot[0]-r)>.29||Math.max(b-spot[1],spot[1]-f)>.24,who+' stands in the '+name+', '+where);
    }
    // The candle-bearers and the thurifer stand round whoever reads the Gospel, not in one another.
    scenario={options:{}};
    const round=[AMBO,[160,240],[240,248],[200,282]].map(standAt);
    round.forEach((a,i)=>round.slice(0,i).forEach(b=>assert.ok(metresApart(a,b)>.7,'room for each server at the ambo, '+where)));
    assert.ok(round.every(q=>metresApart(q,round[0])<1.8),'they all stand at the ambo, '+where);
  }
  for(const [name,positions] of Object.entries(LAYOUTS))for(sanctuaryShape of ['open','chancel']){
    churchLayout=structuredClone(positions);
    checkStanding(name+' '+sanctuaryShape);
  }
  sanctuaryShape='open';

  // The game's own errands between places use the same ways (walkTo in mass-game.js).
  for(const [name,positions] of Object.entries(LAYOUTS)){
    churchLayout=structuredClone(positions);
    for(const from of GAME_PLACES)for(const to of GAME_PLACES){
      if(from===to||[from,to].some(place=>place.at[0]>1000||place.at[1]>870))continue;
      const planned=[from.at,...routeBetween(from.at,to.at)],route=walkRoute(planned);walks++;
      assert.equal(route.legs.length,planned.length);
      assert.ok(route.legs.every((metres,k)=>!k||metres>=route.legs[k-1])&&route.legs[planned.length-1]===route.length);
      for(let metres=0;metres<=route.length;metres+=.1)for(const o of walkObstacles())if(!o.seat&&!o.block)
        assert.ok(clearOf(alongRoute(route,metres),o)>.1,'too near the '+o.name+' from '+from.id+' to '+to.id+' in '+name);
    }
  }

  // Follows the walks indoors, of ministers and communicants, and finds nobody outside the walls on the way.
  function checkWalls(space,seats,where){
    const inside=q=>RealParishSpace.pointInPolygon(q[0],q[1],space.polygon),followed=new Set();
    const follow=(pts,who)=>{
      const way=JSON.stringify(pts);
      if(followed.has(way))return;
      followed.add(way);walks++;
      for(let i=1;i<pts.length;i++){
        const [a,b]=[pts[i-1],pts[i]],n=Math.ceil(metresApart(a,b)/.1);
        if(inside(a)&&inside(b))for(let k=1;k<n;k++)assert.ok(inside(lerp(a,b,k/n)),who+' walks through a wall '+where);
      }
    };
    STEPS.forEach((step,i)=>{
      for(const role of Object.keys(ACTORS))if(scenario.visible.has(role))for(const part of walksOf(i,role).parts)follow(part.pts,role+' in '+step.title);
      if(step.special?.type==='communion')seats.forEach(({x,z},n)=>{
        const walk=crowdWalk(step,n,seats.length,RealParishSpace.worldToPlan(x,z,space),[x,z]);
        if(walk)for(const way of [walk.there,walk.back])follow(way.pts,'person '+n+' in '+step.title);
      });
    });
  }

  // The parish churches have their own shapes and scales: there, too, nobody jumps, runs, stands in the furniture or walks
  // through a wall.
  churchLayout=structuredClone(LAYOUTS.opening);
  ADCT_PARISHES.forEach((parish,n)=>{
    const space=RealParishSpace.create(parish),seats=[];
    RealParishShells={space:()=>space,seats:()=>seats};
    altarFootprint=[space.altarScale,space.altarScale];
    checkStanding('in '+parish.name);
    // The chairs and the servers' bench keep clear of the tabernacle, and leave the space before the altar free.
    const box=name=>walkObstacles().find(o=>o.name===name).box,tabernacle=box('tabernacle');
    for(const seat of ['chair',"Deacon's chair",'bench']){
      const [l,r,b,f]=box(seat);
      assert.ok(l>=tabernacle[1]||r<=tabernacle[0]||b>=tabernacle[3]||f<=tabernacle[2],'the '+seat+' stands in the tabernacle in '+parish.name);
      assert.ok(f<=box('altar')[3]+1e-6,'the '+seat+' stands before the altar in '+parish.name);
    }
    const bench=[640,680,720,760].map(x=>standAt([x,55]));
    bench.forEach((q,i)=>assert.ok(!i||q[0]-bench[i-1][0]>.5,'room for each server on the bench in '+parish.name));
    // The table by the font stands where the scene draws it: at its real distance from the font.
    scenario={options:{baptism:true}};
    const middle=name=>{const [l,r,b,f]=box(name);return [(l+r)/2,(b+f)/2];};
    const [font,table]=[middle('font'),middle('font table')],drawn=besideFont(BAPTISM_PLACES.table);
    assert.ok(metresApart(table,[font[0]+drawn[0],font[1]+drawn[1]])<1e-9&&metresApart(table,floorAt(BAPTISM_PLACES.garment))<1e-9,'the font table in '+parish.name);
    scenario=buildScenario(three);
    checkWalls(space,RealParishSpace.generatePews(space).seats,'in '+parish.name);
    if(n%41)return;
    play('in '+parish.name);
  });
  console.log('Passed '+walks+' walks past the furniture and '+frames+' frames at '+FPS+' a second in '+Object.keys(LAYOUTS).length+' layouts.');
`,context,{filename:'walk checks'});
