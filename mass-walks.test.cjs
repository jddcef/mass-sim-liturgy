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
    // With incense a small team walks differently at the blessing of candles and palms and in the transfer on Holy
    // Thursday: one server does both duties.
    ...['candlemas','palmSunday','holyThursday'].flatMap(id=>[{...three,[id]:true},{...three,serverCount:1,deacon:false,[id]:true}]),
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
  // The thurible goes from hand to hand: whoever takes it, hands it over or puts it down is near enough to do so, in
  // every layout, celebration and team. It never crosses the sanctuary by itself.
  const REACH=1.6;
  for(const [name,positions] of Object.entries(LAYOUTS)){
    churchLayout=structuredClone(positions);
    for(const day of ['','bishop','confirmation','nativity','candlemas','ashWednesday','palmSunday','holyThursday','goodFriday','baptism','funeral'])
    for(const serverCount of [1,3,5])for(const deacon of [true,false])for(const [crossStand,crucifix] of [['right','wall'],['right','none'],['left','none'],...(day?[]:[['backRight','none'],['backLeft','none']])]){
      scenario=buildScenario({...three,serverCount,deacon,crossStand,crucifix,gloria:true,...(day&&{[day]:true})});
      const where=[day||'an ordinary Mass',serverCount+(deacon?' servers and a Deacon':' servers'),'cross '+crossStand+', crucifix '+crucifix,name].join(', ');
      STEPS.forEach((step,i)=>{
        let last=starts[i].props.thurible;
        for(const event of step.props?.thurible||[]){
          const at=event.at?event.a:event.t,spot=state=>state.by?walkSpot(i,state.by,at):floorAt(state.at);
          if(!last.h&&!event.h&&!event.hide&&(last.by||last.at)&&(event.by||event.at)){
            const apart=metresApart(spot(last),spot(event));
            assert.ok(apart<REACH,'the thurible goes '+apart.toFixed(1)+' m from '+(last.by||'its resting place')+' to '+(event.by||'its resting place')+' at '+at+' in '+step.title+', '+where);
          }
          last=event;
        }
      });
      // Whoever carries it does not walk into the Priest or the Deacon on the way.
      if(!day||['candlemas','palmSunday','funeral','baptism'].includes(day))for(const key of [day==='candlemas'||day==='baptism'?7:day==='palmSunday'||day==='funeral'?8:3,14,20,30]){
        const i=STEPS.findIndex(step=>step.key===key),bearer=serverCount<5?'S':'T';
        if(bearer==='S'||key===20)for(let k=0;k<=250;k++)for(const role of ['P','D'])if(scenario.visible.has(role)){
          const apart=metresApart(walkSpot(i,bearer,k/250),walkSpot(i,role,k/250));
          assert.ok(apart>.5,bearer+' is '+apart.toFixed(2)+' m from '+role+' at '+k/250+' in '+STEPS[i].title+', '+where);
        }
      }
    }
  }
  // The same holds for everything else: nothing changes place by itself, for whoever takes it up or puts it down goes there.
  // On Good Friday that goes for the Cross and its candles too, in every team.
  const HANDLED=1.7;
  for(const [name,positions] of Object.entries(LAYOUTS)){
    churchLayout=structuredClone(positions);
    for(const request of [five,three,{...five,emhc:true,bothKinds:true},{serverCount:2,deacon:true,lector:true},{serverCount:1,deacon:false,lector:true},{serverCount:0,deacon:false,lector:false},
      ...['nativity','holyThursday','palmSunday'].map(id=>({...five,[id]:true})),
      ...[{...five,emhc:true},three,{...three,deacon:false},{serverCount:2,deacon:true,lector:true},{serverCount:2,deacon:false,lector:true},
        {serverCount:1,deacon:false,lector:true},{serverCount:0,deacon:false,lector:false}].map(team=>({...team,goodFriday:true}))]){
      scenario=buildScenario(request);
      STEPS.forEach((step,i)=>{for(const thing of ['bread','wine','chalice','corporal','missal','ciborium','ciborium2',...(request.goodFriday?['cross','cand1','cand2']:[])]){
        let last=starts[i].props[thing];
        for(const event of step.props?.[thing]||[]){
          if(event.hide!==undefined){last={...last,h:event.hide};continue;}
          const at=event.at?event.a:event.t,spot=state=>state.by?walkSpot(i,state.by,at):propSpot(thing,state.at);
          if(!last.h&&(last.by||event.by)&&last.by!==event.by){
            const apart=metresApart(spot(last),spot(event));
            assert.ok(apart<HANDLED,'the '+thing+' goes '+apart.toFixed(1)+' m from '+(last.by||last.at)+' to '+(event.by||event.at)+' at '+at+' in '+step.title+', '+name+' '+JSON.stringify(request));
          }
          last={...event,h:last.h};
        }
      }});
    }
  }
  // On Holy Thursday the thurifer, or the one server of a small team who does this too, carries the thurible before the Blessed
  // Sacrament. In every layout the thurifer keeps clear of the Priest and the others, and walks behind the cross and before the Priest.
  for(const [name,positions] of Object.entries(LAYOUTS))for(const serverCount of [1,2,3,4,5])for(const deacon of [true,false]){
    churchLayout=structuredClone(positions);
    scenario=buildScenario({...three,serverCount,deacon,holyThursday:true});
    const i=STEPS.findIndex(step=>step.key===38.5),where=serverCount+(deacon?' servers and a Deacon, ':' servers, ')+name,thurifer=serverCount<5?'S':'T';
    for(let k=0;k<=1000;k++){
      for(const role of ['P','D','X','C1','C2'])if(scenario.visible.has(role)){
        const apart=metresApart(walkSpot(i,thurifer,k/1000),walkSpot(i,role,k/1000));
        assert.ok(apart>(role==='P'?.6:.45),'the thurifer is '+apart.toFixed(2)+' m from '+role+' at '+k/1000+', '+where);
      }
      for(const [a,b] of [['X','C1'],['X','C2'],['C1','C2']])if(scenario.visible.has(a)&&scenario.visible.has(b))
        assert.ok(metresApart(walkSpot(i,a,k/1000),walkSpot(i,b,k/1000))>.3,a+' and '+b+' walk into each other at '+k/1000+', '+where);
      if(deacon)assert.ok(metresApart(walkSpot(i,'D',k/1000),walkSpot(i,'P',k/1000))>.6,'the Deacon walks into the Priest at '+k/1000+', '+where);
    }
    const left=(role,u)=>walksOf(i,role).parts.filter(part=>part.b>.23&&part.b<.72).reduce((sum,part)=>sum+part.length-walkDone(part,u),0);
    for(const u of [.42,.45,.48]){
      assert.ok(left(thurifer,u)<left('P',u)+2,'the thurifer walks before the Priest at '+u+', '+where);
      if(scenario.visible.has('X'))assert.ok(left('X',u)<left(thurifer,u)+.3,'the cross goes before the thurifer at '+u+', '+where);
    }
  }
  // In Expert mode the player clicks on the floor. Clicking where somebody stands who was sent there is right in every
  // layout and church, and clicking well away from it is wrong.
  const clicked=(at,to)=>checkAnswer({kind:'move',target:to},planAt(at,[to]));
  function checkClicks(where){
    for(const day of ['','bishop','palmSunday','holyThursday','goodFriday','baptism','funeral']){
      scenario=buildScenario({...five,...(day&&{[day]:true})});
      const places=new Map(Object.keys(ACTORS).flatMap(role=>STEPS.flatMap(step=>segs(step.mv?.[role]).map(walk=>[walk.p.at(-1).join(),walk.p.at(-1)]))));
      for(const [id,to] of places){
        const spots=[floorAt(to),standAt(to)];
        for(const spot of spots)assert.ok(clicked(spot,to),'a click on the right place, '+id+', is refused: '+[day||'ordinary Mass',where]);
        for(let k=0;k<8;k++){
          const at=[spots[0][0]+2*Math.cos(k*Math.PI/4),spots[0][1]+2*Math.sin(k*Math.PI/4)];
          if(metresApart(at,spots[1])>1.5)assert.ok(!clicked(at,to),'a click 2 m from '+id+' is accepted: '+[day||'ordinary Mass',where]);
        }
      }
    }
  }
  // The homily may be given at the ambo or at the chair, also where the two stand close together.
  function checkHomilyClicks(where){
    scenario=buildScenario(five);
    const places=[AMBO,CHAIR],spots=places.flatMap(place=>[floorAt(place),standAt(place)]);
    const right=at=>checkAnswer({kind:'move',target:AMBO,targets:places},planAt(at,places));
    for(const spot of spots){
      assert.ok(right(spot),'a click on the ambo or the chair is refused: '+where);
      for(let far=1.5;far<8;far+=.5)for(let k=0;k<12;k++){
        const at=[spot[0]+far*Math.cos(k*Math.PI/6),spot[1]+far*Math.sin(k*Math.PI/6)];
        if(spots.every(q=>metresApart(at,q)>1.5))assert.ok(!right(at),'a click away from both is accepted: '+where);
      }
    }
  }
  for(const [name,positions] of Object.entries({...LAYOUTS,close:{...LAYOUT_DEFAULTS,ambo:[200,218],chair:[200,145]}})){
    churchLayout=structuredClone(positions);checkClicks(name);checkHomilyClicks(name);
  }
  {
    churchLayout=structuredClone(LAYOUTS.opening);
    const usual=[RealParishShells,altarFootprint];
    ADCT_PARISHES.filter((parish,i)=>i%12===0).forEach(parish=>{
      const space=RealParishSpace.create(parish);
      RealParishShells={space:()=>space,seats:()=>[]};altarFootprint=[space.altarScale,space.altarScale];
      checkClicks(parish.name);checkHomilyClicks(parish.name);
    });
    [RealParishShells,altarFootprint]=usual;
  }
  // Playing Good Friday after Holy Thursday in the same page gives the same places as playing it by itself.
  {
    churchLayout=structuredClone(LAYOUTS.compact);
    const place=day=>{scenario=buildScenario({...five,[day]:true});return standAt([260,150]);};
    floorCache=null;
    const thursday=place('holyThursday'),after=place('goodFriday');
    floorCache=null;
    assert.deepEqual(after,place('goodFriday'),'the days do not share the places at the Altar of Repose');
    assert.notDeepEqual(after,thursday,'a layout in which they differ');
  }
  // The Altar of Repose stands clear of the credence and the servers' bench. The way there is not a long one, and in every
  // layout everybody ends up round it, not behind the main altar; on Good Friday the ciborium is fetched from the same place.
  for(const [name,positions] of Object.entries(LAYOUTS)){
    churchLayout=structuredClone(positions);
    for(const day of ['holyThursday','goodFriday'])for(const deacon of [true,false]){
      scenario=buildScenario({...five,deacon,[day]:true});
      const repose=floorAt(REPOSE),by=deacon?'D':'P',credence=fixtureFloor(layoutAt('credence')),altar=fixtureFloor(layoutAt('altar'));
      assert.ok(repose[0]*credence[0]<0&&Math.abs(repose[0]-altar[0])>4,'the Altar of Repose stands on the free side in '+name);
      for(const key of day==='holyThursday'?[38.5]:[17.5,36]){
        const i=STEPS.findIndex(step=>step.key===key),walks=Object.entries(STEPS[i].mv).flatMap(([role,mv])=>segs(mv).flatMap(walk=>walk.p.map(p=>[role,p])));
        for(const [role,p] of walks)assert.ok(p[0]>360||REPOSE_PLACES.some(q=>q.join()===p.join()),role+' passes '+p+' in '+STEPS[i].title+', which REPOSE_PLACES does not list');
        for(const role of key===38.5?['P','T','X','C1','C2',...(deacon?['D']:[])]:[])
          assert.ok(metresApart(walkSpot(i,role,1),repose)<2.4,role+' is at the Altar of Repose in '+name);
        if(key!==38.5)assert.ok(metresApart(walkSpot(i,by,key===36?.45:.38),repose)<1.1,by+' is at the Altar of Repose in '+STEPS[i].title+', '+name);
        for(const role of ['P','D'])for(const part of walksOf(i,role).parts)assert.ok(part.length<20,role+' walks '+part.length.toFixed(0)+' m in '+STEPS[i].title+', '+name);
      }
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

  // At a funeral the coffin goes with its bearer without a jump, stays inside the walls and comes to rest beside the candle
  // and the holy-water stand; as long as it stands there everybody goes round it.
  function checkCoffin(where,seats=null){
    const F=FUNERAL_PLACES,rest=floorAt(F.rest),door=floorAt(F.door),bearer=standAt(F.directorRest),water=floorAt(F.stand),drawn=besideCoffin(F.stand);
    assert.ok(metresApart(rest,besideBearer(bearer,'coffin'))<1e-9,'the coffin is put down where it was brought '+where);
    assert.ok(metresApart(water,[rest[0]+drawn[0],rest[1]+drawn[1]])<1e-9,'the holy water stands on its stand '+where);
    let last=null,carried=0,passed=0;
    STEPS.forEach((step,i)=>{
      const count=Math.ceil(step.dur*FPS);
      let walked=0;
      for(let k=0;k<=count;k++){
        const u=k/count,positions={FD:actorAt(i,'FD',u)},state=propAt(i,'coffin',u,positions);
        if(state.h||state.by&&positions.FD[1]>=842){last=null;continue;}
        const at=state.by?coffinSpot(i,state.by,u):floorAt(state.at),far=walkedBy(i,'FD',u);
        if(last)assert.ok(metresApart(last,at)<=(k?far-walked:0)*1.5+1e-6,'the coffin jumps '+metresApart(last,at).toFixed(2)+' m in '+step.title+' '+where);
        // All of it, not just its middle, until it goes out by the door.
        if(!last||metresApart(last,at))assert.ok(at[1]>door[1]+1e-6?insideWalls(at):coffinPasses(at,at,0),'the coffin is taken through a wall in '+step.title+' '+where);
        last=at;walked=far;if(state.by&&k)carried++;
      }
      if(!coffinStands(i))return;
      const follow=(way,who)=>{for(let metres=0;metres<=way.length;metres+=.1){
        passed++;assert.ok(clearOf(alongRoute(way,metres),coffinBox())>.1,who+' walks into the coffin in '+step.title+' '+where);
      }};
      for(const role of Object.keys(ACTORS))if(scenario.visible.has(role)&&!(step.props?.coffin||[]).some(e=>e.by===role))
        for(const part of walksOf(i,role).parts)follow(part,role);
      if(step.special?.type!=='communion')return;
      const people=seats?seats.map(({x,z})=>[RealParishSpace.worldToPlan(x,z,walkSpace()),[x,z]]):crowd.map(home=>[home]);
      people.forEach(([home,spot],n)=>{
        if(clearOf(spot||floorAt(home),coffinBox())<WALK_CLEARANCE)return; // a few churches have a bench where it stands
        const walk=crowdWalk(step,n,people.length,home,spot);
        if(walk)for(const way of [walk.there,walk.back])follow(way,'person '+n);
      });
    });
    assert.ok(carried>100&&passed>100,'the coffin is brought and passed '+where);
  }
  for(const [name,positions] of Object.entries(LAYOUTS)){
    churchLayout=structuredClone(positions);
    for(const request of [{...five,funeral:true},{serverCount:0,funeral:true},{rite:'funeral',serverCount:3,deacon:true}]){
      scenario=buildScenario(request);checkCoffin('in '+name+' '+JSON.stringify(request));
    }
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
    const pews=RealParishSpace.generatePews(space).seats;
    checkWalls(space,pews,'in '+parish.name);
    scenario=buildScenario({...five,funeral:true});
    checkCoffin('in '+parish.name,pews);
    checkWalls(space,pews,'at a funeral in '+parish.name);
    scenario=buildScenario(three);
    if(n%41)return;
    play('in '+parish.name);
  });
  console.log('Passed '+walks+' walks past the furniture and '+frames+' frames at '+FPS+' a second in '+Object.keys(LAYOUTS).length+' layouts.');
`,context,{filename:'walk checks'});
