'use strict';
// The first eleven mini-games. Each one builds its own small 3D scene on a PracticeStage and talks to the player
// through the context `c` that mass-game-practice.js supplies: c.task (the one line saying what to do), c.say
// (what just happened), c.dock (the thumb buttons), c.progress and c.finish. The rules and answers themselves
// live in mass-game-logic.js.
const PracticeGames=(()=>{
  const {Furniture:F,Props:P}=PracticeStage;
  const GREEN='#2f7a4c',GOLD='#dcae45',GO='#35d07f',WAIT='#ffd35c',BAD='#ff6a4a';
  const CALM_NOTE='A game for coordination only. Never copy it with a real flame, hot charcoal or sacred vessels.';
  const scenarioOption=(ids,value)=>({label:'Which Mass?',value,
    values:[['weekday','Weekday'],['sunday','Sunday'],['incense','Sunday with incense and Deacon'],['lector','Sunday with a lector in the procession']].filter(([id])=>ids.includes(id))});
  // `fast`: the name of the quicker pace, which is only called real time where it is about as quick as in church.
  const paceOption=(fast='Real time')=>({label:'How fast?',value:'slow',levels:['slow','standard'],values:[['slow','Slow'],['standard',fast],['assisted','No timer']]});
  const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
  // A name in the middle of a sentence: small letters, except in the names of books and of the Easter candle.
  const inline=s=>/^The /.test(s)?inline(s.slice(4)):/^(Roman|Book|Easter|Lectionary|Missal)/.test(s)?s:s.charAt(0).toLowerCase()+s.slice(1);
  const cite=ref=>ref?' ('+ref.replace(/^Judgement call \((.*)\)$/,'judgement call: $1')+')':'';
  const quote=title=>/^"/.test(title)?title.replace(/"([^"]*)"/,'\u201C$1\u201D'):'\u201C'+title+'\u201D';
  const vestFor=name=>name==='Priest'?{role:'P',vest:'chasuble',colour:GREEN}:name==='Deacon'?{role:'D',vest:'dalmatic',colour:GREEN}
    :name==='Lector'?{role:'L',vest:'lay'}:{role:'S',vest:'alb'};
  // Objects shaped as the figures expect to hold them (see PeopleModels.HELD).
  const held={cross:S=>P.procCross(S,1.9),cand1:S=>P.candle(S,.3),cand2:S=>P.candle(S,.3),gospels:P.gospels,missal:P.missal,
    chalice:P.chalice,thurible:S=>P.thuribleHang(S,false,.28)};

  // ---------- the sanctuary used by "Set up the church" and "Before Mass" ----------
  function sanctuary(S,front){
    S.scene.userData.crucifix=PracticeStage.church(S,{wall:-2.7}).userData.crucifix;
    const put=(g,x,z,turn=0)=>{g.position.set(x,0,z);g.rotation.y=turn;return g;};
    const altar=put(F.altar(S),.3,.05),ambo=put(F.ambo(S),-1.55,.2,.12),chair=put(F.chair(S),-1.5,-1.75),
      missalStand=put(F.table(S,.5),-.8,-1.7),stand=put(F.crossStand(S),.2,-1.65),credence=put(F.table(S,1.15),1.4,-1.7);
    for(const x of [-.72,1.32]){const k=P.candle(S,.24);k.position.set(x,.99,-.1);S.scene.add(k);(S.scene.userData.candles=S.scene.userData.candles||[]).push(k);}
    const V=S.V,stack={};
    const next=(id,list)=>{const i=stack[id]=(stack[id]??-1)+1;return list[i%list.length];};
    const tableSlots=[[-.42,.05],[-.12,.14],[.1,.14],[.38,.05],[-.12,-.16],[.1,-.16]];
    const places={
      altar:{name:'Altar',model:altar,label:V(.3,1.3,.3),slot:()=>({at:V(.3,1,.12),tilt:0})},
      ambo:{name:'Ambo',model:ambo,label:V(-1.55,1.55,.2),slot:()=>({at:V(-1.55,1.15,.23),tilt:.32,turn:.12})},
      chair:{name:'Chair',model:chair,label:V(-1.5,1.62,-1.75),slot:id=>id==='missal'?{at:V(-.8,.86,-1.7),tilt:0}:{at:V(-1.5,.57,-1.68),tilt:0}},
      crossStand:{name:'Cross stand',model:stand,label:V(.2,.62,-1.65),slot:()=>({at:V(.2,.1,-1.65)})},
      credence:{name:'Credence table',model:credence,label:V(1.4,1.35,-1.7),slot:()=>{const [x,z]=next('credence',tableSlots);return {at:V(1.4+x,.86,-1.7+z),tilt:0};}}
    };
    if(front){
      const sacristy=put(F.vesting(S),-.95,2.05),gifts=put(F.table(S,.95),1.05,2.05);
      places.sacristy={name:'Sacristy (to carry in)',model:sacristy,label:V(-.95,.5,2.4),
        slot:id=>({at:id==='procCross'?V(-.67,0,0).add(sacristy.position):V(next('sacristy',[-.32,.05,.36]),.88,0).add(sacristy.position),tilt:0})};
      places.giftTable={name:'Gifts table (in the nave)',model:gifts,label:V(1.05,.45,2.4),slot:()=>({at:V(next('gifts',[-.2,.2]),.86,0).add(gifts.position),tilt:0})};
      const cupboard=put(F.wallCupboard(S),0,0);
      places.cupboard={name:'Cupboard (not needed)',model:cupboard,label:V(),
        slot:()=>{const [x,y]=next('cupboard',[[-.2,.4],[.2,.4],[-.2,.04],[.2,.04]]);return {at:V(x,y,.03).add(cupboard.position),tilt:0};}};
    }
    places.chair.extra=missalStand;
    return places;
  }

  // ---------- MG01: Know your church ----------
  const church={
    how:['Read what to find.','Tap a numbered marker to fly in for a closer look.','Tap \u201CYes, this is it\u201D when you have found it.'],
    note:'This is the church of the simulator, so what you learn here is what you will see there.',
    option:{label:'Clues',value:'names',values:[['names','By name'],['clues','By description']]},
    usesChurch:true,
    start(c){
      const S=c.S,altar=world([500,170]);
      // Only what stands in or near the sanctuary; the entrance is too far away to share one view.
      const entries=buildSearchIndex([]).filter(e=>{const t=searchTarget(e);return t&&t.position.distanceTo(altar)<10.5;});
      const targets=practiceChurchRound(entries,c.seed),spots=[];
      if(!targets.length){c.task('Nothing to find in this view of the church.');c.dock([{text:'Other games',kind:'primary',act:c.leave}]);return {};}
      const candidates=entries.filter(e=>targets.some(t=>t.id===e.id));
      const at=e=>searchTarget(e).position.clone();
      const box=new THREE.Box3();for(const e of candidates)box.expandByPoint(at(e));
      const size=box.getSize(S.V()),centre=box.getCenter(S.V());
      const wide={at:[centre.x,1.2,centre.z+.4],dir:[0,.62,1],w:size.x+2.4,h:Math.max(4,size.z*.55+3),d:1};
      let index=0,misses=0,missed=false,looking=null;
      S.view(wide,1);
      const details=[];
      function overview(quick){
        looking=null;S.view(wide,quick?1:900);
        for(const s of spots)s.el.hidden=false,s.off=false;
        const t=targets[index];
        c.progress(index,targets.length);
        c.task(c.option==='clues'?'Find: '+t.clue:'Find the '+inline(t.name)+'.','Tap a number to look closer.');
        c.dock([{text:'Hint',act:()=>{if(!missed)misses++;missed=true;c.cue('tick');c.say(c.option==='clues'?'It is the '+inline(t.name)+'.':t.clue,'hint');}}]);
      }
      function look(entry){
        looking=entry;c.cue('tick');c.say('');
        const p=at(entry),close=entry.kind==='object';
        S.view({at:[p.x,close?p.y+.1:Math.max(.9,p.y+.8),p.z],dir:[.35,.6,1],w:close?1.7:3.4,h:close?1.6:3,d:.3},1100);
        for(const s of spots)s.off=true;
        c.task('Is this the '+(c.option==='clues'?'right place':inline(targets[index].name))+'?',c.option==='clues'?targets[index].clue:'');
        c.dock([{text:'Yes, this is it',kind:'primary',act:()=>answer(entry)},{text:'Keep looking',act:()=>overview()}]);
      }
      function answer(entry){
        const t=targets[index];
        if(entry.id!==t.id){
          misses++;missed=true;c.cue('bad');c.say('Not this one. This is the '+inline(entry.name)+'.','bad');
          overview();return;
        }
        c.cue('ok');c.say('Yes! '+t.name+'. '+t.clue+' ('+t.ref+')','ok');
        S.burst(at(entry).add(S.V(0,.5,0)));
        details.push({correct:!missed,text:t.name+': '+t.clue,ref:t.ref});
        const s=spots.find(x=>x.entry===entry);if(s)s.mark('done');
        missed=false;index++;c.progress(index,targets.length);
        c.next(()=>{c.say('');if(index===targets.length)c.finish({correct:targets.length,total:targets.length+misses,details});else overview();});
      }
      candidates.forEach((entry,i)=>{
        const s=S.spot(at(entry).add(S.V(0,.45,0)),String(i+1),()=>look(entry),{kind:'number',aria:'Look closer at place '+(i+1)});
        s.entry=entry;spots.push(s);
      });
      overview(true);
      return {update(){for(const s of spots)s.el.classList.toggle('off',!!s.off);}};
    }
  };

  // ---------- MG02: Set up the church ----------
  const setup={
    how:['An object appears in front of you.','Drag it to the place where it belongs before Mass, or tap the place.','Not needed today? Swipe it aside, into the cupboard.'],
    note:'Look at the line about today\u2019s Mass. It decides some of the answers.',
    option:scenarioOption(['weekday','sunday','incense','lector'],'sunday'),
    start(c){
      const S=c.S,items=practiceSacristyCards(c.option,c.seed),places=sanctuary(S,true),brief=practiceScenarioBrief(c.option);
      const V=S.V,placements={},spots={},inCupboard=[],stands=[];
      let index=0,item=null,show=null,busy=false,tall=null,drag=null,near=null,size=100;
      // Where the object is, compared with where it waits; it glides back when it is let go.
      const away=V();
      // On an upright screen the cupboard stands beside the object, at the front. A wide one has room at both sides.
      const upright={sacristy:[-.95,2.05],giftTable:[1.05,2.05],cupboard:[1.2,3.5]},wide={sacristy:[-2.75,1.35],giftTable:[2.3,1.25],cupboard:[2.9,2.6]};
      function arrange(){
        const now=S.size.w/S.size.h<1.1;if(now===tall)return;
        tall=now;
        for(const [id,[x,z]] of Object.entries(tall?upright:wide)){
          const p=places[id],from=p.model.position.clone();p.model.position.set(x,0,z);p.label.set(x,id==='cupboard'?-.02:.45,z+(id==='cupboard'?.42:.35));
          // What already stands there comes along when the phone is turned.
          for(const [thing,at] of stands)if(at===id)thing.position.add(p.model.position.clone().sub(from));
        }
        const narrow=tall&&S.size.w<360;for(const [id,short] of [['sacristy','Sacristy'],['giftTable','Gifts table']])spots[id].say(narrow?short:places[id].name);
        S.view(tall?{at:[-.05,.4,1.5],dir:[0,.95,1],w:4.35,h:6.7,d:.6}:{at:[.1,.4,.95],dir:[0,.95,1],w:7,h:5.7,d:.6},1);
      }
      const waits=()=>tall?[.32,.83]:[.5,.84];
      for(const [id,p] of Object.entries(places)){
        spots[id]=S.spot(p.label,p.name,()=>choose(id),{kind:'place'});
        S.tap(p.model,()=>choose(id));if(p.extra)S.tap(p.extra,()=>choose(id));
      }
      arrange();
      function deal(){
        const card=items[index];busy=false;
        c.progress(index,items.length);
        for(const s of Object.values(spots))s.mark('right',false).mark('wrong',false).mark('glow',false);
        item=PracticeStage.item(S,P[card.id==='gospelsAltar'?'gospels':card.id==='altarCross'?'procCross':card.id==='procCandles'?'procCandles':card.id](S));
        const long=/Cross/.test(card.id),room=S.size.h-S.free.t-S.free.b,[x,y]=waits();
        size=Math.min(long?170:108,room*(long?.34:.22));away.set(0,0,0);
        show=PracticeStage.present(S,item,x,y-(long?.03:0),size);
        c.task('Where '+(card.id==='ciborium'||card.id==='procCandles'?'do':'does')+' '+shortName(card)+' go?','Today: '+brief);
      }
      const shortName=card=>({chalice:'the chalice, with its linens,',gospels:'the Book of the Gospels',gospelsAltar:'the Book of the Gospels',
        procCross:'the processional cross',altarCross:'the cross',lectionary:'the Lectionary (readings)',missal:'the Missal (prayers)',
        water:'the water',wine:'the wine',ciborium:'the altar breads',procCandles:'the two processional candles',thurible:'the thurible and incense',
        chalice2:'a second chalice',aspersory:'the holy-water vessel'})[card.id]||card.name;
      const placeName=id=>places[id]?.name.replace(/ \(.*/,'').toLowerCase()||'book stand';
      function result(){
        const r=practiceSacristyResult(items,placements);
        return {...r,details:r.details.map((d,i)=>({...d,text:cap(shortName(items[i]).replace(/,$/,''))+': '+(items[i].needed?items[i].places.map(placeName).join(' or '):'leave in the cupboard')}))};
      }
      function choose(id){
        if(busy)return;
        busy=true;show.stop();drag=null;light(null);
        const card=items[index];placements[card.id]=id;
        const ok=practiceSacristyResult([card],placements).correct===1,goal=card.needed?ok?id:card.places[0]:'cupboard';
        const where=goal==='cupboard'?'in the cupboard':'at the '+placeName(goal);
        c.cue(ok?'ok':'bad');
        if(spots[id])spots[id].mark(ok?'right':'wrong');
        if(!ok)spots[goal].mark('right');
        stands.push([item,goal]);
        if(goal==='cupboard'){
          // It stands on a shelf, small enough to fit; the oldest makes room for the fifth.
          const thing=item;inCupboard.push(thing);if(inCupboard.length>4)inCupboard.shift().visible=false;
          S.fly(thing,{...places.cupboard.slot(card.id),scale:.3/thing.userData.big},650,()=>{if(ok)S.burst(thing.position.clone().add(V(0,.2,.1)),undefined,8);});
        }else{
          S.fly(item,{...places[goal].slot(card.id),scale:1},750,()=>{if(ok)S.burst(item.position.clone().add(S.V(0,.2,0)),undefined,12);});
        }
        const why=card.reason||(!card.needed?'It is not used at this Mass.':'');
        c.say((ok?'Yes, ':'No, it belongs ')+where+'. '+why+' ('+card.ref+')',ok?'ok':'bad');
        index++;c.progress(index,items.length);
        const go=()=>{c.say('');if(index===items.length)c.finish(result());else deal();};
        if(ok)c.later(why?2100:1150,go);else c.next(go);
      }
      const screen=(o,v=V())=>{(o.isVector3?v.copy(o):o.getWorldPosition(v)).project(S.cam);return [(v.x+1)/2*S.size.w,(1-v.y)/2*S.size.h];};
      const targets=()=>Object.entries(places).flatMap(([id,p])=>[p.model,p.extra].filter(Boolean).map(o=>[id,o.position.clone().add(V(0,id==='cupboard'?.38:id==='crossStand'?.25:.8,0))]));
      // The place under the finger: its label, or else the thing itself, or else the nearest one.
      function under(x,y){
        for(const [id,s] of Object.entries(spots))if(!s.el.hidden&&Math.abs(s.x-x)<s.w/2+6&&Math.abs(s.y-y)<s.h/2+6)return id;
        const hit=S.hitAt(x,y)?.object,own=hit&&Object.keys(places).find(id=>places[id].model===hit||places[id].extra===hit);if(own)return own;
        const [a]=screen(V(-1,.8,0)),[b]=screen(V(1,.8,0));let best=null,gap=(b-a)*.31;
        for(const [id,v] of targets()){const [px,py]=screen(v),d=Math.hypot(px-x,py-y);if(d<gap){gap=d;best=id;}}
        return best;
      }
      function light(id){if(id===near)return;spots[near]?.mark('glow',false);near=id;spots[near]?.mark('glow');}
      deal();
      return {
        // The object can be dragged to any place, or swiped aside into the cupboard.
        down(x,y){
          if(busy)return false;
          const [fx,fy]=waits(),w=S.size.w-S.free.l-S.free.r,h=S.size.h-S.free.t-S.free.b;
          if(Math.hypot(x-S.free.l-fx*w,y-S.free.t-fy*h)>Math.max(46,size*.62))return false;
          const at=item.position.clone(),plane=new THREE.Plane().setFromNormalAndCoplanarPoint(S.cam.getWorldDirection(V()),at),from=S.onPlane(x,y,plane);
          if(!from)return false;
          drag={x,y,plane,from,moved:false,start:away.clone()};return true;
        },
        move(x,y){
          if(!drag||busy)return;
          if(!drag.moved&&Math.hypot(x-drag.x,y-drag.y)<8)return;
          drag.moved=true;drag.dx=x-drag.x;drag.dy=y-drag.y;
          const at=S.onPlane(x,y,drag.plane);if(at)away.copy(drag.start).add(at.sub(drag.from));
          light(under(x,y));
        },
        up(id,cancelled){
          const d=drag;drag=null;if(!d||busy)return;
          if(cancelled){light(null);return;}
          if(!d.moved){c.say('Drag it to its place, or tap the place.','hint');return;}
          // A swipe towards the cupboard need not reach it: nothing else stands on that side. Speed does not count,
          // because a slow phone would never be quick enough.
          const aside=!near&&d.dx>55&&Math.abs(d.dy)<d.dx*.6;
          if(near||aside)choose(near||'cupboard');
        },
        leave(){drag=null;light(null);},
        update(dt){
          arrange();
          if(!show||busy)return;
          show.frame(dt);item.position.add(away);
          if(!drag)away.multiplyScalar(Math.max(0,1-dt*9));
        }
      };
    }
  };

  // ---------- MG03: Entrance procession ----------
  const KITS={'No carried object in this exercise':'Nothing','Thurible with burning incense':'Thurible with incense','Processional cross and two candles':'Cross and two candles',
    'Two processional candles':'Two candles','Book of the Gospels (slightly elevated)':'Book of the Gospels, slightly raised','The chalice':'Chalice','The Roman Missal':'Roman Missal'};
  const kitItems=kit=>/two candles/.test(kit)&&/cross/.test(kit)?[['cand1'],['cross'],['cand2']]:/Thurible/.test(kit)?[['thurible']]:/Processional cross/.test(kit)?[['cross']]
    :/processional candles/.test(kit)?[['cand1'],['cand2']]:/Gospels/.test(kit)?[['gospels']]:[[]];
  const procession={
    how:['Tap the person who goes next, starting at the front.','Then choose what they carry.','When everyone is in line, the procession sets off.'],
    note:'You keep trying until it is right. Your first try is the one that scores.',
    option:scenarioOption(['weekday','sunday','incense','lector'],'incense'),
    start(c){
      const S=c.S,round=practiceProcessionRound(c.option,c.seed),n=round.ranks.length,GAP=1.08;
      PracticeStage.church(S,{wall:-9.2});
      const altar=F.altar(S);altar.position.z=-6.6;
      const front=-3.1,waitZ=front+(n-1)*GAP+1.75;
      S.part(S.scene,new THREE.PlaneGeometry(1.7,10),S.mat('#a5322c','cloth'),0,.012,1.3,-Math.PI/2);
      for(const side of [-1,1])for(let i=0;i<4;i++){
        const g=S.group(S.scene,side*2.6,0,waitZ-1.6-i*1.35);
        S.box(g,2.6,.07,.44,S.mat('#8a5a34','wood'),0,.45,0);S.box(g,2.6,.6,.07,S.mat('#8a5a34','wood'),0,.72,.24);S.box(g,.08,.95,.5,S.mat('#6a4226','wood'),-side*1.3,.47,.02);
      }
      const numbers=round.ranks.map((r,i)=>{
        const disc=S.group(S.scene,0,.02,front+i*GAP);
        S.part(disc,new THREE.CircleGeometry(.3,30),S.ownMat({color:'#fff3cf',transparent:true,opacity:.92}),0,.005,0,-Math.PI/2);
        const tex=S.picture(96,96,(g,w,h)=>{g.clearRect(0,0,w,h);g.fillStyle='#7a2a22';g.font='bold 74px Georgia, serif';g.textAlign='center';g.textBaseline='middle';g.fillText(i+1,w/2,h/2+4);});
        S.part(disc,new THREE.PlaneGeometry(.42,.42),S.ownMat({map:tex,transparent:true}),0,.012,0,-Math.PI/2);return disc;
      });
      // Several people can make up one place in the line: the cross goes between two candles.
      const widths=round.available.map(r=>kitItems(r.kit).length*.62+.22),total=widths.reduce((a,b)=>a+b,0);
      let x=-total/2;
      const groups=round.available.map((rank,i)=>{
        const size=kitItems(rank.kit).length,centre=x+widths[i]/2;x+=widths[i];
        const people=Array.from({length:size},(_,k)=>S.person({...vestFor(rank.name),seed:c.seed+rank.id+k,x:centre+(k-(size-1)/2)*.6,z:waitZ+Math.abs(k-(size-1)/2)*.12,turn:0}));
        const g={rank,people,size,label:rank.name==='Cross between candles'?'Three servers':rank.name};
        g.spot=S.spot(S.V(centre,2.1,waitZ),g.label,()=>pick(g),{kind:'place'});
        for(const p of people)S.tap(p.root,()=>pick(g));
        return g;
      });
      S.view({at:[0,.45,(front+waitZ)/2+.1],dir:[0,1,1.15],w:Math.max(4.1,total+.5),h:(waitZ-front)*.68+3,d:2},1);
      const details=[];
      let index=0,first=true,stage='who',score=0,misses=0;
      function who(){
        stage='who';first=true;misses=0;
        c.progress(index,n);
        c.task(index===0?'Who leads the procession?':index===n-1?'Who comes last?':'Who goes next?','Tap the person. Place '+(index+1)+' of '+n+'.');
        for(const g of groups)if(!g.done)g.spot.mark('off',false);
        c.dock([{text:'Hint',act:()=>{first=false;hint();}}]);
      }
      function hint(){const g=groups.find(h=>h.rank.id===round.ranks[index].id);g.spot.mark('glow');c.say('Look for the '+g.label.toLowerCase()+'.','hint');}
      function pick(g){
        if(stage!=='who'||g.done)return;
        const rank=round.ranks[index];
        if(g.rank.id!==rank.id){
          first=false;misses++;c.cue('bad');for(const p of g.people)S.shake(p.root);
          c.say('Not yet: the '+g.label.toLowerCase()+' '+(g.size>1?'come':'comes')+' later.','bad');
          if(misses>1)hint();
          return;
        }
        c.cue('ok');if(first)score++;
        const whoFirst=first;first=true;misses=0;stage='kit';g.spot.mark('glow',false).mark('right');
        c.task('What '+(g.size>1?'do they':'does the '+g.label.toLowerCase())+' carry?','Place '+(index+1)+' of '+n+'.');c.say('');
        c.dock(round.kits.map(kit=>({text:KITS[kit]||kit,act:b=>{
          if(stage!=='kit')return;
          if(kit!==rank.kit){first=false;b.disabled=true;b.classList.add('wrong');c.cue('bad');c.say('Not that.','bad');return;}
          stage='walk';c.cue('ok');if(first)score++;
          details.push({correct:whoFirst&&first,text:(index+1)+'. '+rank.name+': '+(KITS[kit]||kit),ref:rank.ref});
          c.say('Yes. ('+rank.ref+')','ok');
          const parts=kitItems(rank.kit);
          g.people.forEach((p,k)=>{
            const items={};for(const name of parts[k])items[name]=held[name](S);
            p.hold(items);p.set('stand',false);
          });
          g.done=true;g.spot.remove();
          const z=front+index*GAP;
          g.people.forEach((p,k)=>{
            const dx=(k-(g.size-1)/2)*.5,from=p.root.position;
            p.go([[from.x,0,waitZ-.75],[dx,0,Math.max(z,waitZ-1.3)],[dx,0,z]],k===0?()=>{for(const q of g.people)q.root.rotation.y=Math.PI,q.dirty=true;}:null,2.6);
          });
          index++;
          c.dock([]);c.later(900,()=>{c.say('');if(index<n)who();else depart();});
        }})),{columns:2});
      }
      function depart(){
        stage='go';c.progress(n,n);c.task('The procession sets off.','');c.cue('fanfare');c.dock([]);
        c.later(900,()=>{
          for(const d of numbers)d.visible=false;
          S.view({at:[0,.9,-2.6],dir:[.55,.75,1],w:4.2,h:4.4,d:1.6},2600);
          for(const g of groups)for(const p of g.people)p.go([[p.root.position.x,0,p.root.position.z-1.7]],null,.62);
        });
        c.later(4200,()=>c.finish({correct:score,total:n*2,details}));
      }
      who();
      let puffAt=0;
      return {update(){
        for(const g of groups)for(const p of g.people){
          const t=p.holding.thurible;if(!t)continue;
          p.dirty=true;
          if(S.clock-puffAt>.13){puffAt=S.clock;S.puff(t.position.clone().add(S.V(0,-.3,0)),S.V(0,.5,.1));}
        }
      }};
    }
  };

  // ---------- MG04: What happens next? ----------
  const sequence={
    how:['Watch the moment of the Mass acted out in front of you.','Tap what happens next.','Some rounds ask you to tap four moments in order.'],
    option:{label:'Which Mass?',value:'sunday',values:PRACTICE_SEQUENCE_SCENARIOS},
    start(c){
      const S=c.S,questions=practiceSequenceRound(c.option,c.seed),options=practiceOptions(c.option);
      PracticeStage.church(S,{wall:-2.7});
      const spot=([x,y])=>{const d=x-500,a=Math.abs(d);return [Math.sign(d)*(.0125*Math.min(a,150)+.0068*Math.max(0,a-150)),Math.max(-2.05,Math.min(3.3,(y-170)*.0135))];};
      F.altar(S);
      for(const [name,at,turn] of [['chair',[500,46]],['ambo',[200,240],.35]]){const g=F[name](S),[x,z]=spot(at);g.position.set(x,0,z);g.rotation.y=turn||0;}
      // On this small plan the reader's place would be inside the ambo: they stand a step behind it, turned the same way.
      const [amboX,amboZ]=spot([200,240]),reader=[amboX-Math.sin(.35)*.45,amboZ-Math.cos(.35)*.45];
      const place=at=>distance(at,AMBO)<1?reader:spot(at);
      const credence=F.table(S,.8);credence.position.set(2.75,0,-.15);
      for(const cx of [-.8,.8]){const k=P.candle(S,.24);k.position.set(cx,.99,-.1);S.scene.add(k);}
      const cross=P.procCross(S,1.9);cross.position.set(1.25,0,-1.7);S.scene.add(cross);
      const cast={P:'Priest',S:'Server',L:'Lector',Ps:'Lector'};if(options.deacon)cast.D='Deacon';if(options.incense)cast.T='Server';
      const people={};
      for(const [who,name] of Object.entries(cast))people[who]=S.person({...vestFor(name),seed:'seq'+who});
      const pews=[];
      for(const z of [3.15,4])for(let i=0;i<4;i++)pews.push(S.person({vest:'lay',seed:'pew'+z+i,x:(i-1.5)*.95+(z>3.5?.3:0),z,turn:Math.PI}));
      for(const z of [3.4,4.25])S.box(S.scene,4.6,.07,.42,S.mat('#8a5a34','wood'),0,.45,z-.02);
      S.view({at:[-.05,.62,.55],dir:[0,.78,1],w:6.5,h:5.2,d:1.5},1);
      const chalice=P.cup(S,true),host=S.group();S.tube(host,.1,.1,.012,S.mat('#fbf3dc'),0,0,0,Math.PI/2);
      chalice.position.set(.16,.99,.05);S.scene.add(chalice);
      let shownKey=null;
      function moment(key,quick){
        if(key===shownKey)return;
        shownKey=key;
        const t=practiceTableau(key);
        // Without a Deacon the Priest proclaims the Gospel himself.
        if(!options.deacon&&(key===12||key===13))t.at.P=t.at.D;
        const eucharist=key>=19&&key<36;
        chalice.visible=eucharist&&t.raise!=='chalice'&&t.raise!=='both';host.visible=/host|both/.test(t.raise);
        if(host.visible){host.position.set(0,t.raise==='host-low'?1.25:1.95,-.42);}
        const goblet=t.raise==='chalice'||t.raise==='both';
        for(const [who,p] of Object.entries(people)){
          const [x,z]=place(t.at[who]),server=who==='S'||who==='T';
          const settle=()=>{
            const seated=t.posture==='sit'&&z<-1&&!t.orans;
            p.root.rotation.y=z>.9&&!(who==='P'||who==='D')?Math.PI:x<-2?.35:0;
            p.set(seated&&who==='P'?'sit':t.posture==='kneel'&&server?'kneel':'stand',who==='P'&&t.orans,who==='P'&&t.raise?'elevates':'');
            if(who==='P'){
              p.hold(goblet&&t.raise!=='both'?{chalice:P.cup(S,true)}:{});
              if(goblet)p.extra={};
            }
            if(who==='T'){if(!p.holding.thurible)p.hold({thurible:held.thurible(S)});}
          };
          if(quick){p.put(x,z);settle();}
          else{p.set('stand');p.go([[x,0,z]],settle,3.2);}
        }
        for(const p of pews)p.set(t.posture);
      }
      const answers=[];
      let index=0;
      function ask(){
        const q=questions[index];c.progress(index,questions.length);c.say('');
        if(q.kind==='next'){
          moment(+q.current.id,index===0);
          c.task('What comes straight after this?','Now: '+q.current.title);
          c.dock(q.options.map(o=>({text:o.title,id:o.id,act:()=>judge(o.id)})),{columns:2});
        }else{
          const chosen=[];
          moment(+q.initialOrder[0],index===0);
          c.task('Tap these four in the order they happen.',q.partLabel.replace(/->/g,'then'));
          const paint=()=>{for(const b of buttons){const i=chosen.indexOf(b.dataset.id);b.dataset.order=i<0?'':i+1;b.classList.toggle('chosen',i>=0);b.setAttribute('aria-pressed',String(i>=0));}};
          const buttons=c.dock(q.initialOrder.map(id=>({text:q.items.find(i=>i.id===id).title,id,act:()=>{
            const i=chosen.indexOf(id);c.cue('tick');
            if(i>=0)chosen.splice(i,1);else{chosen.push(id);moment(+id);}
            paint();if(chosen.length===4)c.later(350,()=>{if(chosen.length===4)judge(chosen);});
          }})),{columns:2});
        }
      }
      function judge(answer){
        const q=questions[index],r=practiceSequenceAnswer(q,answer);
        if(answers.length>index)return;
        answers.push(r);c.cue(r.correct?'ok':'bad');
        c.say((r.correct?'Yes. ':'Not quite. ')+r.text.replace(/ -> /g,', then ')+' ('+r.ref+')',r.correct?'ok':'bad');
        moment(+(q.kind==='next'?q.correctId:q.correctOrder[0]));
        c.task(q.kind==='next'?q.correctTitle:'The four moments in order','');
        index++;c.progress(index,questions.length);
        c.next(()=>{if(index===questions.length)c.finish({correct:answers.filter(a=>a.correct).length,total:answers.length,
          details:answers.map(a=>({correct:a.correct,text:a.text.replace(/ -> /g,', then '),ref:a.ref}))});else ask();});
      }
      ask();
      return {update(){
        const t=people.T?.holding.thurible;
        if(t&&Math.random()<.2)S.puff(t.position.clone().add(S.V(0,-.3,0)),S.V(0,.45,0));
        if(shownKey!==null&&people.P.action)people.P.dirty=true;
      }};
    }
  };

  // ---------- MG05: Mark the book ----------
  const ROWS=5,PAGE_W=1,PAGE_H=1.34;
  const marking={
    how:['Swipe or scroll to turn the pages, and tap the text you are asked for. A ribbon marks it.','Remember which colour marks what!','Then, when a text is called for, tap the ribbon that opens the book there.'],
    option:{label:'Whose book?',value:'P',values:[['P','Priest, Sunday'],['P_WEEKDAY','Priest, weekday'],['D','Deacon'],['PEW','People']]},
    start(c){
      const S=c.S,V=S.V,round=practiceBookRound(c.option,c.seed);
      // The book as a list of pages: even ones lie on the left, odd ones on the right. The first and the last are the
      // insides of the covers. A page with a cross stands only where a new part begins.
      const faces=[{kind:'end'}];let part='';
      for(const p of round.pages){
        if(p.part!==part){part=p.part;faces.push({kind:'part',part});}
        for(let i=0;i<p.sections.length;i+=ROWS)faces.push({kind:'text',part,sections:p.sections.slice(i,i+ROWS)});
      }
      if(faces.length%2===0)faces.push({kind:'blank'});
      faces.push({kind:'end'});
      const LAST=faces.length,FRONT=-1,faceOf=key=>faces.findIndex(f=>f.sections?.some(s=>s.key===key));
      const spreadOf=n=>n<0?-1:n>=LAST?LAST/2:n>>1,title=round.bookName.replace(/ *\(.*\)/,'');
      // Both pages where there is room for them, otherwise one at a time.
      const wide=(S.size.w-S.free.l-S.free.r)/(S.size.h-S.free.t-S.free.b)>1.15;
      S.box(S.scene,12,.1,7,S.mat('#7a5232','wood'),0,-.14,0).receiveShadow=true;
      const book=S.group(),wrap=(g,text,x,y,w,line,max)=>{
        const words=String(text).split(/\s+/),lines=[''];
        for(const word of words){const l=lines[lines.length-1],t=l?l+' '+word:word;if(g.measureText(t).width>w&&l)lines.push(word);else lines[lines.length-1]=t;}
        lines.slice(0,max).forEach((l,i)=>g.fillText(i===max-1&&lines.length>max?l.replace(/\W*$/,'')+'\u2026':l,x,y+i*line));return Math.min(max,lines.length);
      };
      const W=640,H=Math.round(W*PAGE_H/PAGE_W),TOP=118,ROW=(H-TOP-34)/ROWS;
      const cross=(g,x,y,size,colour)=>{g.fillStyle=colour;g.fillRect(x-size*.06,y-size/2,size*.12,size);g.fillRect(x-size*.33,y-size*.24,size*.66,size*.12);};
      function drawFace(g,w,h,f={},found=null){
        const cover=f.kind==='front'||f.kind==='back';
        g.fillStyle=cover?'#7c1f1b':f.kind==='end'?'#efe0bd':'#fdf6e4';g.fillRect(0,0,w,h);g.textAlign='center';
        if(cover){
          g.strokeStyle='#dcae45';g.lineWidth=10;g.strokeRect(46,46,w-92,h-92);g.lineWidth=3;g.strokeRect(66,66,w-132,h-132);
          if(f.kind==='back'){cross(g,w/2,h/2,120,'#dcae45');return;}
          cross(g,w/2,h*.42,300,'#dcae45');g.fillStyle='#f2d58b';g.font='bold 54px Georgia, serif';wrap(g,title,w/2,h*.72,w-190,60,2);return;
        }
        if(f.kind==='end'){
          g.strokeStyle='#d9c08a';g.lineWidth=2;for(let x=-h;x<w;x+=44){g.beginPath();g.moveTo(x,0);g.lineTo(x+h,h);g.stroke();g.beginPath();g.moveTo(x+h,0);g.lineTo(x,h);g.stroke();}
          return;
        }
        if(f.kind==='blank')return;
        if(f.kind==='part'){
          g.strokeStyle='#c79a3a';g.lineWidth=8;g.strokeRect(44,44,w-88,h-88);cross(g,w/2,h*.36,270,'#8c2620');
          g.fillStyle='#8c2620';g.font='bold 52px Georgia, serif';wrap(g,f.part,w/2,h*.66,w-170,60,3);return;
        }
        if(!f.sections)return;
        g.fillStyle='#8c2620';g.font='600 30px Georgia, serif';g.fillText(f.part,w/2,58);
        g.fillRect(w*.18,78,w*.64,3);g.fillStyle='#8a7a5c';g.font='22px Georgia, serif';g.fillText(faces.indexOf(f),w/2,h-14);
        g.textAlign='left';
        f.sections.forEach((s,i)=>{
          const y=TOP+i*ROW;
          if(s.key===found){g.fillStyle='#ffe9a8';g.fillRect(20,y-6,w-40,ROW-8);}
          g.fillStyle='#2c2118';g.font='bold 36px Georgia, serif';
          const n=wrap(g,s.title,40,y+34,w-90,38,2);
          g.fillStyle='#6b5d49';g.font='italic 25px Georgia, serif';
          wrap(g,(s.lines[0]||'').replace(/[\u266A]/g,'').trim(),40,y+34+n*36,w-90,29,Math.max(1,3-n));
          if(i<f.sections.length-1){g.fillStyle='#dccfae';g.fillRect(40,y+ROW-10,w-80,2);}
        });
      }
      // The two halves of the open book. The pile of pages on each side grows and shrinks as the book is turned.
      const sheet=()=>{const map=S.picture(W,H,drawFace);return {map,mat:S.ownMat({map})};};
      const halves=[-1,1].map(side=>{
        const g=S.group(book),pages=sheet(),x=side*PAGE_W/2;
        S.box(g,PAGE_W+.06,.03,PAGE_H+.12,S.mat('#7c1f1b','cloth'),side*(PAGE_W+.06)/2,-.07,0);
        const pile=S.box(g,PAGE_W,1,PAGE_H,S.mat('#efe4c8'),x,0,0),page=S.part(g,new THREE.PlaneGeometry(PAGE_W,PAGE_H),pages.mat,x,0,0,-Math.PI/2);
        const lid=S.group(g);S.box(lid,PAGE_W+.06,.03,PAGE_H+.12,S.mat('#7c1f1b','cloth'),side*(PAGE_W+.06)/2,0,0);
        const art=sheet();S.part(lid,new THREE.PlaneGeometry(PAGE_W,PAGE_H),art.mat,x,.017,0,-Math.PI/2);art.map.redraw({kind:side>0?'front':'back'});
        S.tap(page,()=>{});S.tap(lid.children[1],()=>{});
        return {side,g,pile,page,lid,map:pages.map,top:0};
      });
      const [left,right]=halves;
      const leaf=S.group(book),over=sheet(),under=sheet(),board=S.box(leaf,PAGE_W+.06,.024,PAGE_H+.12,S.mat('#7c1f1b','cloth'),(PAGE_W+.06)/2,0,0);
      S.part(leaf,new THREE.PlaneGeometry(PAGE_W,PAGE_H),over.mat,PAGE_W/2,.014,0,-Math.PI/2);
      const back=S.part(leaf,new THREE.PlaneGeometry(PAGE_W,PAGE_H),under.mat,PAGE_W/2,-.014,0,Math.PI/2);back.rotation.set(Math.PI/2,0,Math.PI);back.scale.set(1,1,1);
      leaf.visible=false;
      S.view({at:[0,0,.03],dir:[0,2.5,1],w:PAGE_W*(wide?2.16:1.1),h:PAGE_H*1.16,d:.08},1);S.orbit.on=false;
      const ribbons={};
      for(const t of round.targets){
        const g=S.group(book),m=S.mat(t.ribbon.hex,'cloth');
        S.box(g,.07,.006,.09,m,0,0,-.02);S.box(g,.07,.006,.17,m,0,-.04,.1,.45);
        g.visible=false;ribbons[t.id]=g;
      }
      let at=FRONT,phase='place',index=0,miss=false,flip=null,busy=false,ghosts=[],marked=null;
      const order=round.targets.slice(),finds=round.targets.slice().sort((a,b)=>(a.key*7919)%31-(b.key*7919)%31),placed={},results=[];
      // ---------- turning ----------
      // Which place of the book lies in the middle of the view: x of that place.
      const middle=n=>n<0?.5:n>=LAST?-.5:wide?0:n%2?.5:-.5;
      const faceAt=(spread,side)=>spread<0?{kind:'front'}:spread>=LAST/2?{kind:'back'}:faces[spread*2+(side>0?1:0)];
      function ribbonPlace(t,n=at){const i=round.targets.indexOf(t),f=faceOf(t.key),side=n<0?1:n>=LAST?-1:f>>1===n>>1?(f%2?1:-1):f>n?1:-1;return V(side*(.16+i*.2),(side>0?right:left).top+.008,PAGE_H/2-.02);}
      // Everything as it lies when no page is moving.
      function rest(){
        const spread=spreadOf(at),share=Math.max(0,Math.min(1,at/LAST));leaf.visible=false;flip=null;
        for(const h of halves){
          const shut=h.side>0?at<0:at>=LAST,thick=.02+.085*(h.side>0?1-share:share);
          h.g.visible=h.side>0?at<LAST:at>=0;h.top=-.055+thick;
          h.pile.scale.y=thick;h.pile.position.y=-.055+thick/2;h.page.position.y=h.top+.002;h.lid.position.y=h.top+.016;h.lid.visible=shut;h.page.visible=!shut;
          if(!shut&&h.g.visible)h.map.redraw(faceAt(spread,h.side),marked);
        }
        book.position.x=-middle(at);
        for(const t of round.targets)if(placed[t.id]){ribbons[t.id].visible=true;ribbons[t.id].position.copy(ribbonPlace(t));}
        labels();buttons();
      }
      // One page at a time leaves out the empty ones: the insides of the covers.
      const step=d=>{
        let n=wide?d>0?(spreadOf(at)+1)*2:at>=LAST?LAST-2:at<2?FRONT:(spreadOf(at)-1)*2:at+d;
        while(!wide&&n>=0&&n<LAST&&['end','blank'].includes(faces[n].kind))n+=d;
        return n<FRONT||n>LAST||n===at?null:n;
      };
      function lift(to){
        const from=at,forward=to>from,a=spreadOf(from),b=spreadOf(to);
        for(const g of ghosts)g.remove();ghosts=[];
        flip={from,to,forward,k:0,leaf:a!==b};c.cue('tick');
        if(flip.leaf){
          over.map.redraw(faceAt(forward?a:b,1),forward?null:marked);under.map.redraw(faceAt(forward?b:a,-1),forward?marked:null);
          board.visible=Math.min(from,to)<0||Math.max(from,to)>=LAST;leaf.visible=true;
          for(const h of halves)h.lid.visible=false;
          if(forward){if(b>=LAST/2)right.g.visible=false;else right.map.redraw(faceAt(b,1),marked);right.page.visible=true;}
          else{if(b<0)left.g.visible=false;else left.map.redraw(faceAt(b,-1),marked);left.page.visible=true;}
        }
        turnTo(0);
      }
      function turnTo(k){
        flip.k=k;const e=flip.forward?k:1-k;
        leaf.rotation.z=e*Math.PI;leaf.position.y=right.top+(left.top-right.top)*e+.018;
        book.position.x=-(middle(flip.from)+(middle(flip.to)-middle(flip.from))*k);
      }
      // Lets the page fall: over, or back to where it was.
      function drop(over,then){
        busy=true;const f=flip,k0=f.k,goal=over?1:0;
        S.tween(Math.max(90,(f.leaf?430:260)*Math.abs(goal-k0)),k=>turnTo(k0+(goal-k0)*k),()=>{busy=false;if(over)at=f.to;rest();then&&then();});
      }
      function show(n,then){if(n===null||busy||flip)return;if(n===at){rest();then&&then();return;}lift(n);drop(true,then);}
      // ---------- finding the texts ----------
      function labels(){
        for(const g of ghosts)g.remove();ghosts=[];
        if(phase!=='place'||at<0||at>=LAST)return;
        for(const n of wide?[at&~1,at|1]:[at])(faces[n].sections||[]).forEach((s,i)=>{
          const p=V((n%2?.5:-.5)+book.position.x,.05,(TOP+(i+.45)*ROW)/H*PAGE_H-PAGE_H/2);
          ghosts.push(S.spot(p,s.title,()=>tapRow(n,i),{kind:'ghost'}));
        });
      }
      function buttons(){
        if(phase!=='place'||placed[order[index]?.id])return;
        c.dock([{text:'\u25C0 Back',act:()=>show(step(-1)),disabled:step(-1)===null},{text:at<0?'Open the book':'Next page \u25B6',kind:'primary',act:()=>show(step(1)),disabled:step(1)===null}],{columns:2});
      }
      function ask(){
        miss=false;marked=null;c.progress(index,8);
        const t=order[index];
        c.task('Find '+quote(t.title)+' and tap it.','It is in the '+t.part+'. Your '+t.ribbon.name.toLowerCase()+' will mark it.');
        rest();
      }
      function tapRow(n,i){
        const s=faces[n]?.sections?.[i],t=order[index];
        if(phase!=='place'||busy||flip||!s||!t||placed[t.id])return;
        if(s.key!==t.key){
          miss=true;c.cue('bad');
          const goal=faceOf(t.key),seen=wide?goal>>1===at>>1:goal===at;
          c.say('That is '+quote(s.title)+'. '+(seen?'Look on this page.':goal>at?'Look further on in the book.':'Look nearer the front.'),'bad');return;
        }
        c.cue('ok');placed[t.id]=t.key;results.push({correct:!miss,text:t.ribbon.name+' marks '+t.title,ref:t.ref});
        marked=t.key;rest();
        const r=ribbons[t.id],goal=r.position.clone();r.position.y=.8;r.position.z+=.5;
        S.tween(480,k=>{r.position.lerp(goal,Math.max(.04,k));},()=>r.position.copy(goal));
        c.say(t.ribbon.name+' placed. Remember it!','ok');
        index++;c.progress(index,8);
        c.later(1300,()=>{c.say('');if(index<order.length)ask();else{phase='find';recall();}});
      }
      function recall(){
        const t=finds[index-4];marked=null;labels();
        c.progress(index,8);
        c.task('Open the book at '+quote(t.title)+'.','Which ribbon marks it?');
        let open=true;
        c.dock(round.targets.map(r=>({text:r.ribbon.name.replace(' ribbon',''),colour:r.ribbon.hex,act:()=>{
          if(!open||busy)return;
          open=false;
          const ok=practiceBookFindAnswer(t,r.key).correct;
          results.push({correct:ok,text:t.title+': '+t.ribbon.name.toLowerCase(),ref:t.ref});
          marked=r.key;
          show(faceOf(r.key),()=>{
            c.cue(ok?'ok':'bad');
            c.say(ok?'Yes, there it is.':'That ribbon marks '+quote(r.title)+'. It was the '+t.ribbon.name.toLowerCase()+'.',ok?'ok':'bad');
            index++;c.progress(index,8);
            const go=()=>{c.say('');if(index<8)recall();else c.finish({correct:results.filter(x=>x.correct).length,total:results.length,details:results});};
            if(ok)c.later(1300,go);else c.next(go);
          });
        }})),{columns:2});
      }
      ask();
      let press=null,rolled=0,rolledAt=-9;
      return {
        // The page follows the finger, and falls to the nearer side when it is let go.
        down(x,y){if(phase!=='place'||busy||flip)return false;press={x,y,at:S.clock,moved:false};return true;},
        move(x,y){
          if(!press)return;
          const dx=x-press.x,dy=y-press.y;
          if(!press.moved){
            if(Math.hypot(dx,dy)<10)return;
            press.moved=true;
            const to=Math.abs(dx)>Math.abs(dy)?step(dx<0?1:-1):null;if(to===null)return;
            press.sign=dx<0?-1:1;press.from=dx;lift(to);
          }
          if(flip&&!busy)turnTo(Math.max(0,Math.min(1,(dx-press.from)*press.sign/Math.min(420,S.size.w*.6))));
        },
        up(id,cancelled){
          const p=press;press=null;if(!p)return;
          if(flip&&!busy){drop(!cancelled&&(flip.k>.3||flip.k>.06&&S.clock-p.at<.35));return;}
          if(p.moved||cancelled)return;
          const hit=S.hitAt(p.x,p.y),h=hit&&halves.find(k=>k.page===hit.object);
          if(h)tapRow((at&~1)+(h.side>0?1:0),Math.floor(((1-hit.hit.uv.y)*H-TOP)/ROW));
          else if(hit)show(step(at<0?1:-1));
        },
        // One page for each notch of the wheel, or for each sweep over a trackpad.
        wheel(dx,dy){
          if(phase!=='place')return;
          if(S.clock-rolledAt>.25)rolled=0;
          rolledAt=S.clock;rolled+=Math.abs(dx)>Math.abs(dy)?dx:dy;
          if(Math.abs(rolled)>45&&!busy&&!flip){show(step(rolled>0?1:-1));rolled=0;}
        },
        leave(){press=null;if(flip&&!busy)drop(false);},
        key(k){if(phase!=='place')return false;if(k==='ArrowRight')show(step(1));else if(k==='ArrowLeft')show(step(-1));else return false;return true;}
      };
    }
  };

  // ---------- MG06: Before Mass begins ----------
  const inspect={
    how:['Look around the sanctuary. Mass is about to begin.','Point at a thing to see its name, and click it if it is wrong. On a touch screen, tap once for the name and again to choose.','Something missing? Choose the place where it should be. Nothing wrong? Tap \u201CAll correct\u201D.'],
    note:'Drag to look from the side. Some scenes are perfectly fine.',
    start(c){
      const S=c.S,V=S.V,scenes=practiceInspectionRound(c.seed),places=sanctuary(S,false),answers=[];
      const wide={at:[-.05,.55,-.65],dir:[0,.72,1],w:4.35,h:3.9,d:.6};
      S.view(wide,1);
      delete places.crossStand;
      const cross=P.procCross(S,1.8);cross.position.set(.2,.1,-1.65);S.scene.add(cross);
      const cruets=P.cruets(S);cruets.position.set(1.72,.875,-1.7);S.scene.add(cruets);
      const books={};for(const id of ['lectionary','missal','chalice','gospels']){books[id]=PracticeStage.item(S,P[id](S));books[id].visible=false;}
      const homes={chalice:'credence',lectionary:'ambo',missal:'chair'};
      const slot=(id,place)=>{
        if(place==='credence')return {at:S.V(1.25,.86,-1.68),tilt:0};
        if(place==='altar')return {at:S.V(id==='gospels'?0:.55,1,.12),tilt:0};
        if(place==='chair'&&id==='lectionary')return {at:S.V(-1.5,.57,-1.68),tilt:0};
        if(place==='ambo'&&id==='missal')return {at:S.V(-1.55,1.24,.24),tilt:.32,turn:.3};
        return places[place].slot(id);
      };
      const cloth=places.altar.model.userData.cloth;
      // Every object shows its name: under the mouse, or at the first tap of a finger.
      const names=PracticeStage.picker(S,x=>choose(x.id)),things={};
      const name=(id,object,text,up)=>{things[id]=names.add(object,text,Array.isArray(up)?V(...up):S.group(object,0,up,0),id);};
      for(const [id,p] of Object.entries(places))name(id,p.model,p.name,[p.label.x,p.label.y-.12,p.label.z]);
      name('stand',places.chair.extra,'Table for the Missal',[-.8,1,-1.5]);
      name('lectionary',books.lectionary,'Lectionary',.25);name('missal',books.missal,'Roman Missal',.25);name('gospels',books.gospels,'Book of the Gospels',.25);
      name('chalice',books.chalice,'Chalice',.42);name('cruets',cruets,'Wine and water',.3);name('cross',cross,'Processional cross',[.2,1.95,-1.65]);
      name('crucifix',S.scene.userData.crucifix,'Crucifix',-.95);
      S.scene.userData.candles.forEach((k,i)=>name('candle'+i,k,'Altar candle',.42));
      // The empty place counts as well as the misplaced object: both show that you saw it.
      const right={chalice:['chalice','altar','credence'],lectionary:['lectionary','chair','ambo'],missal:['missal','lectionary','ambo','chair','stand'],missingBook:['ambo'],cloth:['altar'],ready:['nothing']};
      let index=0,open=false;
      function lay(id,place){
        const b=books[id],s=slot(id,place);b.userData.place=place;b.visible=true;b.scale.setScalar(1);b.position.copy(s.at);b.rotation.set(0,s.turn||0,0);b.userData.tilt.rotation.x=s.tilt||0;
      }
      function scene(){
        const q=scenes[index];open=true;c.progress(index,scenes.length);c.say('');
        for(const x of Object.values(things))x.spot.mark('off',false);
        for(const id of ['lectionary','missal','chalice'])if(q.props[id])lay(id,q.props[id]);else books[id].visible=false;
        if(q.gospels)lay('gospels','altar');else books.gospels.visible=false;
        cloth.visible=q.cloth;cloth.position.y=0;cloth.scale.setScalar(1);
        S.view(wide,700);
        c.task('Is everything ready for Mass?',index?'Choose what is wrong, or \u201CAll correct\u201D.':typeof matchMedia==='function'&&matchMedia('(hover:hover)').matches?'Point at a thing for its name. Click what is wrong.':'Tap a thing for its name. Tap it again if it is wrong.');
        c.dock([{text:'Hint',act:()=>{c.cue('tick');c.say(q.hint,'hint');}},{text:'All correct',kind:'primary',icon:'check',act:()=>choose('nothing')}],{columns:2});
      }
      function choose(place){
        if(!open)return;
        open=false;names.show(null);c.dock([]);
        const q=scenes[index],ok=right[q.fault].includes(place),r=practiceInspectionAnswer(q,ok?practiceInspectionAnswer(q,'').target:'');
        answers.push({correct:ok,text:r.text,ref:r.ref});c.cue(ok?'ok':'bad');
        c.say((ok?'Yes. ':q.fault==='ready'?'Nothing was wrong. ':'Look: ')+(q.fault==='ready'?'Books, chalice and altar cloth were all in place.':r.text)+' ('+r.ref+')',ok?'ok':'bad');
        c.task(ok?'Well spotted!':'Here it is.','');
        for(const x of Object.values(things))x.spot.mark('off');
        if(q.fault!=='ready'){
          const home=q.fault==='cloth'?'altar':q.fault==='missingBook'?'ambo':homes[q.fault],from=books[q.fault]?books[q.fault].userData.place:home;
          const p=places[from].model.position;
          S.view({at:[p.x*.75,.95,p.z*.6],dir:[p.x*.12,.6,1],w:2.8,h:2.4,d:.6},900);
          c.later(950,()=>{
            if(q.fault==='cloth'){cloth.visible=true;S.tween(650,k=>{cloth.position.y=(1-k)*.8;});}
            else{
              const id=q.fault==='missingBook'?'lectionary':q.fault,b=books[id];
              if(q.fault==='missingBook'){lay(id,'ambo');b.position.set(-1.55,2.2,.9);b.scale.setScalar(.3);}
              else S.view({at:[0,.8,-.6],dir:[0,.65,1],w:4,h:3.2,d:.6},900);
              S.fly(b,{...slot(id,home),scale:1},950,()=>S.burst(b.position.clone().add(S.V(0,.25,0)),undefined,12));
            }
          });
        }else S.burst(S.V(.3,1.5,.1));
        index++;c.progress(index,scenes.length);
        c.next(()=>{if(index===scenes.length)c.finish({correct:answers.filter(a=>a.correct).length,total:answers.length,details:answers});else scene();});
      }
      scene();
      return {hover(hit){if(open)names.hover(hit);},tap(hit,pointer){return open&&names.tap(hit,pointer);}};
    }
  };

  // ---------- MG08: After Mass ----------
  const packAway={
    how:['Mass is over. Drag each thing to the place where it belongs. You can also tap a thing, then tap its place.','To see what a thing is, touch it or point at it.','The sacrarium is a stone basin. Its drain runs into the earth, not into the sewer.'],
    option:scenarioOption(['weekday','sunday','incense'],'sunday'),
    start(c){
      const S=c.S,V=S.V,items=practicePackAwayRound(c.option,c.seed),names=Object.fromEntries(PRACTICE_PACK_PLACES),firstTry={},tries={};
      PracticeStage.church(S,{wall:-1.35,step:false,windows:false,crucifix:false});
      const models={holyWater:'aspersory',hosts:S=>P.ciborium(S,true),preciousBlood:S=>P.cup(S,true),charcoal:'hotCoals',firstRinse:'rinseBowl',linens:'linenPile',flowerWater:'vase',
        vestments:'vestments',books:'booksPile',vessels:'vessels',cruets:'cruets',bell:'handBell',boat:'boat',procSet:'procSet',newsletters:'papers'};
      const poured=['holyWater','firstRinse','flowerWater'];
      // hit: the middle of the place. rest: where the n-th thing comes to stand, and how large.
      const make={
        shelf:{build:()=>F.wallShelf(S),hit:[0,.36],rest:()=>[.12,.05,.03,.42]},
        cupboard:{build:()=>F.wallCupboard(S),hit:[0,.38],rest:n=>[-.24+n%2*.42,n<2?.4:.04,.04,.3]},
        rail:{build:()=>F.robeRail(S),hit:[0,.5],rest:()=>[.2,.06,.05,.76]},
        priest:{build:()=>{const g=S.group();g.userData.person=S.person({role:'P',vest:'alb',seed:'after mass'});return g;},hit:[0,1],rest:n=>[-.12+n*.26,1.02,.34,.24]},
        sink:{build:()=>F.sink(S),hit:[0,.78],rest:()=>[0,.76,.05,.3]},
        sacrarium:{build:()=>F.sacrarium(S),hit:[0,.8],rest:()=>[0,.8,.05,.3]},
        garden:{build:()=>F.garden(S),hit:[0,.65],rest:()=>[0,.3,.2,.3]},
        stand:{build:()=>F.crossStand(S),hit:[0,.36],rest:()=>[0,.1,0,.86]},
        basket:{build:()=>F.wicker(S),hit:[0,.3],rest:()=>[0,.27,0,.42]},
        bucket:{build:()=>F.sandBucket(S),hit:[0,.3],rest:()=>[0,.33,0,.2]},
        bin:{build:()=>F.bin(S),hit:[0,.32],rest:()=>[0,.3,0,.36]}
      };
      const places=PRACTICE_PACK_PLACES.map(([id,name])=>{
        const g=make[id].build(),hit=S.group(g,make[id].hit[0],make[id].hit[1],.1),foot=S.group(g,0,0,.1),p={id,name,g,hit,foot,person:g.userData.person,count:0};
        const touch=S.part(g,new THREE.BoxGeometry(.8,id==='garden'||id==='priest'?1.5:.95,.1),S.ownMat({transparent:true,opacity:0,depthWrite:false}),0,id==='garden'||id==='priest'?.75:.45,.2);touch.castShadow=false;
        S.tap(g,()=>choosePlace(id));
        p.spot=S.spot(foot,name,()=>choosePlace(id),{kind:'place small',aria:name});return p;
      });
      const table=F.table(S,3.1);let tall=null,narrow=false;
      const slots=[0,1,2,3,4].map(()=>S.group());
      // An upright screen has three rows of places over the table. A wide one has the walls behind and the floor at the sides.
      const upright={shelf:[-1.14,2.72,-1.15],cupboard:[-.02,2.72,-1.15],rail:[1.14,2.62,-1.12],priest:[-1.22,.55,-.95],sink:[-.42,.55,-1],sacrarium:[.36,.55,-1],garden:[1.2,.55,-1.05],
        stand:[-1.22,0,.05],basket:[-.42,0,.05],bucket:[.42,0,.05],bin:[1.22,0,.05]};
      const wide={shelf:[-2.75,.78,-1.15],cupboard:[-1.75,.78,-1.15],rail:[-.72,.72,-1.12],priest:[.12,0,-.75],sink:[.92,0,-1],sacrarium:[1.75,0,-1],garden:[2.72,0,-1.1],
        stand:[-2.85,0,.75],basket:[-2.1,0,.85],bucket:[2.1,0,.85],bin:[2.85,0,.75]};
      const ledge=S.box(S.scene,3.6,.55,.9,S.mat('#d3c6ab','stone'),0,.275,-.95);
      function arrange(){
        const now=S.size.w/S.size.h<1.1,tight=now&&S.size.w<360;
        if(tight!==narrow){
          // Shorter words where four labels must fit on a narrow phone.
          narrow=tight;const short={rail:'Vestments',stand:'Stand',basket:'Linens',bucket:'Sand',bin:'Bin'};
          for(const p of places)p.spot.say(tight&&short[p.id]||p.name);
        }
        if(now===tall)return;
        tall=now;const at=tall?upright:wide;ledge.visible=tall;
        for(const p of places){
          p.g.position.set(...at[p.id]);
          if(p.person)p.person.root.position.set(...at[p.id]);
        }
        const z=tall?2.05:1.1,y=tall?-.5:-.42;table.position.set(0,y,z);
        slots.forEach((s,i)=>s.position.set((i-2)*.6,y+.86,z+.08));
        S.view(tall?{at:[0,.92,0],dir:[0,.62,1],w:3.3,h:5.1,d:1.4}:{at:[0,.62,0],dir:[0,.5,1],w:6.4,h:2.75,d:.9},1);S.orbit.on=false;
        for(const t of things)if(t.state==='table'){t.holder.position.copy(slots[t.slot].position);}
      }
      let things=[],dealt=0,done=0,chosen=null,drag=null,near=null;
      const name=S.spot(S.group(),'',null,{kind:'place name quiet'});name.loose=true;
      const total=items.length,task=()=>c.task(chosen?'Where does this go?':'Put everything away.',chosen?chosen.item.name:dealt<total?(total-done)+' things to go':'');
      function deal(){
        const batch=items.slice(dealt,dealt+5);dealt+=batch.length;
        things=batch.map((item,i)=>{
          const m=models[item.id],prop=typeof m==='string'?P[m](S):m(S),holder=PracticeStage.item(S,prop),u=holder.userData;
          u.tilt.rotation.x=u.lean?.35:0;
          const size=(['vestments','procSet'].includes(item.id)?.62:.46)/u.big,t={item,holder,size,slot:i,state:'fly'};
          const box=S.part(holder,new THREE.BoxGeometry(.56/size,.62/size,.4/size),S.ownMat({transparent:true,opacity:0,depthWrite:false}),0,.26/size,0);box.castShadow=false;
          t.mid=S.group(holder,0,.24/size,0);t.top=S.group(holder,0,.6/size,0);
          holder.position.copy(slots[i].position).add(V(0,.2,1.6));holder.scale.setScalar(size*.5);
          S.fly(holder,{at:slots[i].position.clone(),scale:size},420+i*70,()=>{t.state='table';});
          S.tap(holder,()=>{});holder.userData.thing=t;
          t.spot=S.spot(t.mid,'',()=>pick(t),{kind:'handle',aria:'Pick up: '+item.name});t.spot.loose=true;
          t.spot.el.onfocus=()=>{if(t.spot.el.matches(':focus-visible')&&!chosen)label(t);};t.spot.el.onblur=()=>{if(!chosen&&!drag)label(null);};
          return t;
        });
        task();
      }
      // On a low screen the message lies over a corner of the floor, so it goes away by itself once it has been read.
      let told=0;
      function tell(text,kind){const n=++told;c.say(text,kind);if(!tall)c.later(2600+text.length*60,()=>{if(n===told)c.say('');});}
      function label(t){name.mark('quiet',!t);if(t){name.target=t.top;name.say(t.item.name);}}
      function pick(t){
        if(chosen===t){chosen=null;label(null);task();return;}
        if(t.state!=='table')return;
        chosen=t;label(t);c.cue('tick');c.say('');task();
      }
      function choosePlace(id){
        if(!chosen){c.say('First choose a thing on the table.','hint');return;}
        const t=chosen;chosen=null;put(t,places.find(p=>p.id===id));
      }
      const screen=(o,v=V())=>{o.getWorldPosition(v).project(S.cam);return [(v.x+1)/2*S.size.w,(1-v.y)/2*S.size.h];};
      // How many pixels one unit is at a thing on the table.
      const scale=()=>{const a=screen(slots[1]),b=screen(slots[3]);return Math.hypot(a[0]-b[0],a[1]-b[1])/1.2;};
      function light(p){if(p===near)return;near?.spot.mark('glow',false);near=p;near?.spot.mark('glow');}
      function home(t){t.state='fly';S.fly(t.holder,{at:slots[t.slot].position.clone(),scale:t.size},380,()=>{t.state='table';});}
      function put(t,p){
        const r=practicePackAwayDrop(t.item,p.id);label(null);light(null);
        if(!Object.hasOwn(firstTry,t.item.id))firstTry[t.item.id]=p.id;
        if(!r.correct){
          tries[t.item.id]=(tries[t.item.id]||0)+1;c.cue(t.item.id==='charcoal'&&p.id==='bin'?'hiss':'bad');tell(r.text,'bad');
          p.spot.mark('wrong');c.later(1100,()=>p.spot.mark('wrong',false));
          // After two wrong tries the right place shows itself.
          if(tries[t.item.id]>1)for(const q of places)if(t.item.places.includes(q.id)){q.spot.mark('right');c.later(3500,()=>q.spot.mark('right',false));}
          t.state='fly';S.shake(t.holder,()=>home(t));task();return;
        }
        t.state='gone';t.spot.remove();done++;c.progress(done,total);c.cue('ok');tell('Yes, '+(p.id==='priest'?'the Priest':'the '+p.name.toLowerCase())+'. '+r.text+cite(t.item.ref),'ok');
        p.spot.mark('right');c.later(900,()=>p.spot.mark('right',false));
        const g=p.g,h=t.holder,[x,y,z,big]=make[p.id].rest(p.count++),goal=V(x,y,z).add(g.position),end=big/h.userData.big;
        if(poured.includes(t.item.id)){
          // Tipped out; then the empty vessel is put aside.
          const over=goal.clone().add(V(-.2,.42,.12));
          S.fly(h,{at:over,scale:t.size*.8,lift:.12},420,()=>{
            c.cue('pour');const tint=t.item.id==='flowerWater'?'#a9bd8d':'#7fc4ea';let n=0;
            S.tween(900,k=>{h.userData.tilt.rotation.z=-1.5*Math.min(1,k*3);if(k*26>n){n++;S.bit(over.clone().add(V(.16,.06,0)),V(.12+Math.random()*.1,-.3,(Math.random()-.5)*.1),{colour:tint,life:.5,size:.022,fall:3.4,opacity:.9});}},()=>{
              if(p.id==='garden')S.burst(goal,'#d879a6',10);S.fly(h,{at:over.clone().add(V(0,.1,.1)),scale:.01},320,()=>{h.visible=false;});
            });
          });
        }else S.fly(h,{at:goal,scale:end,tilt:0},560,()=>{
          g.attach(h);S.burst(goal,undefined,8);
          if(t.item.id==='charcoal'){c.cue('hiss');for(let i=0;i<6;i++)S.puff(goal);}
          if(t.item.id==='newsletters'||t.item.id==='linens')S.fly(h,{at:h.position.clone().add(V(0,-.12,0)),scale:h.scale.x},200);
        });
        const left=things.filter(q=>q.state!=='gone');task();
        if(done===total){c.task('Everything is in its place.','');c.later(3200,()=>c.finish(practicePackAwayResult(items,firstTry)));}
        else if(!left.length)c.later(1500,deal);
      }
      arrange();c.progress(0,total);deal();
      return {
        down(x,y){
          const k=scale();let best=null,gap=Math.max(26,k*.33);
          for(const t of things)if(t.state==='table'){const [a,b]=screen(t.mid),d=Math.hypot(a-x,(b-y)*.85);if(d<gap){gap=d;best=t;}}
          if(!best)return false;
          drag={t:best,x,y,moved:false,was:chosen===best};label(best);c.say('');return true;
        },
        move(x,y){
          if(!drag)return;
          const t=drag.t;
          if(!drag.moved){if(Math.hypot(x-drag.x,y-drag.y)<9)return;drag.moved=true;chosen=t;label(null);t.state='held';drag.plane=new THREE.Plane().setFromNormalAndCoplanarPoint(S.cam.getWorldDirection(V()),slots[t.slot].position.clone().add(V(0,.3,.25)));task();}
          // The thing is held a little above the finger, so that it can be seen.
          const k=scale(),at=S.onPlane(x,y-k*.12,drag.plane);if(!at)return;
          t.holder.position.copy(at);
          const [a,b]=screen(t.mid);let best=null,gap=k*.62;
          for(const p of places){const [px,py]=screen(p.hit),d=Math.min(Math.hypot(px-a,(py-b)*.8),Math.hypot(px-x,(py-y)*.8)+k*.08);if(d<gap){gap=d;best=p;}}
          light(best);
        },
        up(id,cancelled){
          if(!drag)return;
          const d=drag;drag=null;
          if(!d.moved){if(d.was){chosen=null;label(null);task();}else{chosen=null;pick(d.t);}return;}
          chosen=null;const p=near;light(null);
          if(p&&!cancelled)put(d.t,p);else{label(null);home(d.t);task();}
        },
        leave(){if(drag?.moved){home(drag.t);chosen=null;label(null);light(null);task();}drag=null;},
        hover(hit){if(!chosen)label(hit?.object.userData.thing?.state==='table'?hit.object.userData.thing:null);},
        update(){
          arrange();
          for(const t of things){
            if(t.state!=='table')continue;
            const up=t===chosen;t.holder.position.y=slots[t.slot].position.y+(up?.12+Math.sin(S.clock*4)*.02:0);t.holder.rotation.y=up?Math.sin(S.clock*1.6)*.5:Math.sin(S.clock*.9+t.slot)*.12;
          }
        }
      };
    }
  };

  // ---------- MG10: Swing the thurible ----------
  const thurible={
    how:['Tap once: the thurible swings out.','Tap again to pull it back, just when the bowl is in the ring and the ring is green.','Too soon, and the chains only rattle. Too late, and the hot bowl comes back to your hand!'],
    note:CALM_NOTE+' The Book of the Gospels, the altar cross and the Easter candle are each incensed with three swings (GIRM 277). The order here is only for the game.',option:paceOption(),
    start(c){
      const S=c.S,V=S.V,still=c.option==='assisted';
      let hand=practiceHandsOn('MG10',c.option,c.seed);
      PracticeStage.church(S,{wall:-2.7});S.dusk();S.box(S.scene,34,6.4,.3,S.mat('#ece3d0','stone'),0,3.2,-2.9);
      const altar=F.altar(S);altar.position.z=-1.6;
      const lamps=[],lit=o=>{S.scene.add(o);lamps.push(o.userData.flame);return o;};
      for(const x of [-.75,.75])lit(P.candle(S,.3,true,true)).position.set(x,.99,-1.65);
      const cross=P.altarCross(S);cross.position.set(0,.99,-1.6);cross.scale.setScalar(1.15);S.scene.add(cross);
      const ambo=F.ambo(S);ambo.position.set(-3.1,0,-1.25);ambo.rotation.y=.25;
      const gospels=P.gospels(S);gospels.position.set(-3.07,1.15,-1.21);gospels.rotation.set(.32,.25,0);S.scene.add(gospels);
      lit(paschalCandle(S,1.45)).position.set(3.1,0,-1.25);
      // The thurifer stands to the right of each in turn and swings towards it, so that the swing is seen from the side.
      const stand={left:-1.55,centre:1.6,right:4.65},Z=-.6,TURN=-1.68,SIZE=1.12,REST=.05,PEAK=1.2,TOP=[.02,1.4,.31];
      const me=S.person({role:'T',vest:'alb',seed:'thurifer',scale:SIZE}),censer=P.thuribleHang(S,false,.6),bowl=censer.userData.bowl;S.scene.add(censer);
      // The left hand holds the top of the chains, the right hand holds them just over the bowl. The shape of a fist is
      // taken from the way the figures hold a pole.
      const pole=PeopleModels.holdPlan(['cross']).hands[-1],fist=(m,x,y,z)=>[[m*x+pole[0][0]+.12,y+pole[0][1]-1.24,z+pole[0][2]-.3],pole[1],pole[2],pole[3]];
      const wrist={x:-.03,y:1.05,z:.36},plan={hands:{},at:{thurible:{p:TOP,rx:0,ry:0,upright:true,scale:1}}};me.plan=plan;
      const hang=(rx,rz)=>{PeopleModels.placeHeld(me.figure,plan,'thurible',censer,[-rx,rz]);censer.scale.setScalar(SIZE);};
      const angle=p=>REST+(PEAK-REST)*Math.sin(Math.min(2,p)*Math.PI/2);
      // The ring hangs where the bowl is at the far end of its swing.
      const goal=S.group(),aim=()=>{const L=.72*SIZE;goal.position.set(me.root.position.x+Math.sin(TURN)*(TOP[2]*SIZE+Math.sin(PEAK)*L),TOP[1]*SIZE-Math.cos(PEAK)*L+.05,Z+Math.cos(TURN)*(TOP[2]*SIZE+Math.sin(PEAK)*L));};
      const grip=S.group();
      const fixed=S.ownMat({color:WAIT,transparent:true,opacity:.95}),moving=S.ownMat({color:WAIT,transparent:true,opacity:.9});
      S.ring(goal,.27,.026,fixed,0,0,0);const closing=S.ring(goal,.27,.018,moving,0,0,.01);
      const disc=S.part(goal,new THREE.CircleGeometry(.26,32),S.ownMat({color:GO,transparent:true,opacity:0,depthWrite:false}),0,0,-.01);
      const pop=S.spot(goal,'',null,{kind:'pop',dy:.42}),hot=S.spot(grip,'Hot!',null,{kind:'pop poor',dy:.12});pop.loose=hot.loose=true;
      let back=null,busy=false,over=false,puffAt=0,jerk=0,button=null,glowing=0;
      function face(dir,ms,then){
        const x=stand[dir];S.view({at:[x-.72,1.2,-.7],dir:[.03,.09,1],w:2.35,h:1.95,d:.7},ms);
        const there=()=>{me.put(x,Z,TURN);aim();then&&then();};
        if(ms<2)there();else me.go([[x,0,Z]],there,Math.max(3,Math.abs(x-me.root.position.x)/(ms/1000)));
      }
      const say=()=>{
        const i=hand.index,dir=hand.pattern[i];c.progress(i,9);
        c.task('Swing towards '+PRACTICE_INCENSED[dir]+'.','Swing '+(i%3+1)+' of 3');word();
      };
      // One button, whose word changes.
      const word=()=>{if(button){button.querySelector('span').textContent=hand.flying?'Pull back':'Swing';button.classList.toggle('pressed',hand.flying);}};
      function act(){
        if(over||busy)return;
        if(!hand.flying){hand=practiceHandsOnAction(hand,'forward');c.cue('out');c.say('');pop.mark('show',false);hot.mark('show',false);if(still)hand={...hand,phase:0,glide:true};word();return;}
        // An early second tap is remembered until the bowl is at the far end.
        if(hand.glide){hand={...hand,early:true};return;}
        const before=hand;hand=practiceHandsOnAction(hand,'pull');ended(before);
      }
      function ended(before){
        const s=hand.lastSwing,q=s.quality;busy=true;word();
        c.cue({perfect:'clean',good:'clean',early:'slack',late:'clatter',hot:'hot'}[q]);c.say(hand.message,s.clean?'ok':'bad');
        pop.say({perfect:'Perfect!',good:'Good',early:'Too soon',late:'Late',hot:''}[q]);
        pop.mark('best',q==='perfect').mark('poor',!s.clean).mark('show',q!=='hot');
        if(s.clean)S.burst(goal.getWorldPosition(V()),q==='perfect'?'#7dffb4':undefined,q==='perfect'?22:12);
        if(q==='hot'){jerk=1;hot.mark('show');const at=grip.position.clone();for(let i=0;i<8;i++)S.puff(at,V(0,.7,0));}
        back={from:angle(before.flying&&q!=='hot'?before.phase:PRACTICE_SWING.burn),at:0,quality:q};c.progress(hand.index,9);
        const turn=hand.index%3===0;
        if(hand.done){over=true;c.dock([]);button=null;c.later(1500,()=>c.finish({...practiceHandsOnResult(hand),note:hand.bestStreak>2?'Best run: '+hand.bestStreak+' clean swings':''}));return;}
        c.later(q==='hot'?1300:turn?900:620,()=>{
          pop.mark('show',false);hot.mark('show',false);
          if(turn){
            // A bow before turning to the next (GIRM 277).
            me.set('stand',false,'bows');goal.visible=false;
            c.later(700,()=>{me.set('stand');face(hand.pattern[hand.index],1100,()=>{busy=false;say();});});
          }else{busy=false;say();}
        });
      }
      face(hand.pattern[0],1);
      [button]=c.dock([{text:'Swing',kind:'primary hold',once:true,hold:on=>{if(on)act();}}],{columns:1});say();
      return {
        down(){act();return true;},
        key(k,down){if(k!==' '&&k!=='Enter'&&k!=='ArrowUp'&&k!=='ArrowDown')return false;if(down)act();return true;},keyUp:true,
        // Opening the help during a swing takes the thurible back without counting it.
        leave(){if(over||!hand.flying)return;const {glide,early,...rest}=hand;hand={...rest,flying:false,phase:0};word();},
        update(dt){
          for(const f of lamps)f.userData.flicker(S.clock);
          let rx=REST+Math.sin(S.clock*1.6)*.03,rz=Math.sin(S.clock*1.1)*.025;
          if(hand.flying){
            const before=hand;
            // Without timing the bowl swings out and waits at the far end.
            if(hand.glide){const phase=Math.min(1,hand.phase+dt/.7);hand={...hand,phase};if(phase===1){const {glide,early,...rest}=hand;hand=rest;if(early)act();}}
            else hand=practiceHandsOnTick(hand,dt);
            if(hand.flying){rx=angle(hand.phase);rz=0;}else ended(before);
          }
          if(back){
            // Pulled back to the hand: smoothly, with slack chains that shake, or knocking against the hand.
            back.at+=dt/(back.quality==='hot'?.7:.42);const k=Math.min(1,back.at),e=1-(1-k)*(1-k),shaky={early:.12,late:.07,hot:.1}[back.quality]||0;
            rx=back.from+(REST-back.from)*e+(back.quality==='hot'?-Math.sin(k*Math.PI)*.35:0);rz=Math.sin(k*34)*shaky*(1-k);
            if(back.at>=1)back=null;
          }
          // The lower hand lets go as the bowl swings out, waits, and draws the chains in again. A hot bowl makes it jump back.
          jerk=Math.max(0,jerk-dt*1.1);
          const reach=hand.flying?1:back?1-Math.min(1,back.at*1.6):0,j=Math.min(1,jerk*1.6);
          wrist.x+=((-.03-reach*.05-j*.2)-wrist.x)*Math.min(1,dt*14);wrist.y+=((1.05+reach*.08+j*.24)-wrist.y)*Math.min(1,dt*14);wrist.z+=((.36+reach*.08-j*.1)-wrist.z)*Math.min(1,dt*14);
          plan.hands[1]=fist(1,...TOP);plan.hands[-1]=fist(-1,wrist.x,wrist.y,wrist.z);me.dirty=true;hang(rx,rz);
          bowl.getWorldPosition(grip.position).y+=.45;
          goal.quaternion.copy(S.cam.quaternion);
          const gap=hand.flying?Math.abs(hand.phase-1):1,limit=PRACTICE_SWING.limit[c.option],green=hand.flying&&gap<=limit;
          const colour=S.tint(green?GO:hand.flying&&hand.phase>1?BAD:WAIT);fixed.color.copy(colour);moving.color.copy(colour);
          glowing+=((green?1:0)-glowing)*Math.min(1,dt*18);disc.material.opacity=glowing*.28;
          closing.scale.setScalar(hand.flying?1+gap*.9:1.9+Math.sin(S.clock*3)*.04);moving.opacity=hand.flying?.9:.35;
          if(!busy)goal.visible=!over;
          if(S.clock-puffAt>(hand.flying||back?.05:.13)){puffAt=S.clock;S.puff(bowl.getWorldPosition(V()).add(V(0,.2,0)),V(0,.5,-.2));}
        }
      };
    }
  };
  function paschalCandle(S,h){
    const g=S.group(null);
    S.lathe(g,[[0,0],[.2,0],[.18,.05],[.05,.14],[.045,.5],[.12,.55],[.12,.58],[0,.58]],S.mat(GOLD,'gold'));
    const tex=S.picture(256,512,(x,w,h2)=>{
      x.fillStyle='#fbf2d8';x.fillRect(0,0,w,h2);x.fillStyle='#c99a32';x.fillRect(0,28,w,14);x.fillRect(0,456,w,16);
      x.fillStyle='#a82b24';x.fillRect(118,125,20,210);x.fillRect(62,192,132,20);x.font='bold 46px Georgia, serif';x.textAlign='center';x.fillText('\u0391',128,108);x.fillText('\u03A9',128,390);
    });
    const body=S.part(g,new THREE.CylinderGeometry(.075,.078,h-.58,28),S.ownMat({map:tex,roughness:.8},false),0,(h+.58)/2,0);body.rotation.y=-Math.PI/2;
    g.userData.flame=PracticeStage.flame(S,g,h,1.1,true);return g;
  }

  // ---------- MG11: Light the candles ----------
  const candles={
    how:['Drag anywhere to move the flame.','Keep the flame on the wick until the ring is full.','The breeze pushes the flame, so steer against it. If wax hides the wick, trim it first.'],
    note:CALM_NOTE+' The order here runs from easy to hard. It is not a rule for lighting the candles at church.',option:paceOption('Fast'),
    start(c){
      const S=c.S,still=c.option==='assisted';
      let hand=practiceHandsOn('MG11',c.option,c.seed),aim={x:hand.x,y:hand.y},drag=null,windAt=0,over=false;
      const X=x=>(x-50)*.034,Y=y=>2.62-y*.03;
      PracticeStage.church(S,{wall:-1.9,step:false});S.dusk();
      const models=hand.candles.map((t,i)=>{
        const g=S.group(S.scene,X(t.x),0,0),top=Y(t.y),r=[.055,.05,.085][i],stand=[.62,.62,.7][i];
        S.lathe(g,[[0,0],[.17,0],[.15,.04],[.035,.1],[.03,stand-.05],[.1,stand-.01],[.1,stand],[0,stand]],S.mat(GOLD,'gold'));
        if(i<2)S.tube(g,r,r,top-.05-stand,S.mat('#fff7e2'),0,(top-.05+stand)/2,0);
        else{
          const tex=S.picture(256,512,(x,w,h)=>{x.fillStyle='#fbf2d8';x.fillRect(0,0,w,h);x.fillStyle='#c99a32';x.fillRect(0,24,w,14);x.fillRect(0,470,w,14);x.fillStyle='#a82b24';x.fillRect(118,150,20,210);x.fillRect(66,215,124,20);x.font='bold 46px Georgia, serif';x.textAlign='center';x.fillText('\u0391',128,130);x.fillText('\u03A9',128,420);});
          S.part(g,new THREE.CylinderGeometry(r,r,top-.05-stand,28),S.ownMat({map:tex,roughness:.8},false),0,(top-.05+stand)/2,0).rotation.y=-Math.PI/2;
        }
        S.tube(g,.006,.006,.09,S.mat('#3a2c20'),0,top-.01,0);
        const well=S.part(g,new THREE.CylinderGeometry(r+.004,r,.075,24,1,true),S.ownMat({color:'#f3e3b8',roughness:.7,side:THREE.DoubleSide},false),0,top-.012,0);
        well.visible=t.wellDepth>0;
        const fire=PracticeStage.flame(S,g,top+.02,1,true);fire.visible=false;
        const label=S.spot(S.V(X(t.x),.34,.25),t.name,null,{kind:'tag'});
        return {g,well,fire,label};
      });
      const goal=S.group(),zone=S.ownMat({color:WAIT,transparent:true,opacity:.7,side:THREE.DoubleSide,depthWrite:false}),full=S.ownMat({color:GO,transparent:true,opacity:.95,side:THREE.DoubleSide});
      const outer=S.part(goal,new THREE.RingGeometry(.9,1,48,1),zone),fill=S.part(goal,new THREE.RingGeometry(.86,1.02,60,1),full,0,0,.01);
      fill.rotation.z=Math.PI/2;fill.scale.x=-1;
      const taper=S.group(),pole=S.group(taper);taper.position.z=.12;
      const fire=PracticeStage.flame(S,taper,-.03,.9,true);
      const stick=S.tube(pole,.009,.016,1.7,S.mat('#a8743f','wood'),0,-.88,0),wick=S.tube(pole,.006,.006,.06,S.mat('#f7efd8'),0,-.02,0);
      pole.rotation.set(-.5,0,-.32);stick.castShadow=wick.castShadow=false;
      S.view({at:[.02,1.36,0],dir:[0,.1,1],w:2.75,h:2.35,d:.4},1);S.orbit.on=false;
      let armed=false;
      function dock(){
        const t=hand.candles[hand.index],list=[];
        if(t&&t.wellDepth>0&&!t.trimmed)list.push({text:'Trim the wax',kind:'primary',icon:'candle',act:trim});
        if(still)for(const [text,dx,dy] of [['\u25C0',-5,0],['\u25B2',0,-5],['\u25BC',0,5],['\u25B6',5,0]])
          list.push({text,aria:{'\u25C0':'Left','\u25B2':'Up','\u25BC':'Down','\u25B6':'Right'}[text],act:()=>nudge(dx,dy)});
        c.dock(list,{columns:still?4:1});
      }
      function ask(){
        const t=hand.candles[hand.index];c.progress(hand.index,3);
        c.task(t.wellDepth>0&&!t.trimmed?t.name+': the wick is deep in wax.':'Light the '+t.name.toLowerCase()+'.',
          t.wellDepth>0&&!t.trimmed?'Trim it first, or try with a very steady flame.':'Drag to move the flame. Hold it on the wick.');
        dock();
      }
      function trim(){hand=practiceHandsOnAction(hand,'trim');c.cue('tick');c.say(hand.message,'ok');const w=models[hand.index].well;S.tween(350,k=>{w.scale.y=1-k*.9;w.position.y-=.002;});ask();}
      function nudge(dx,dy){aim={x:Math.max(6,Math.min(94,aim.x+dx)),y:Math.max(6,Math.min(94,aim.y+dy))};}
      ask();
      return {
        down(x,y){drag={x,y,ax:aim.x,ay:aim.y};armed=true;return true;},
        move(x,y){
          if(!drag)return;
          // A little finger movement moves the flame a little more, so the finger never covers it.
          const k=128/Math.max(260,S.size.h-S.free.t-S.free.b);
          aim={x:Math.max(6,Math.min(94,drag.ax+(x-drag.x)*k)),y:Math.max(6,Math.min(94,drag.ay+(y-drag.y)*k))};
        },
        up(){drag=null;},
        key(k){const d={ArrowLeft:[-4,0],ArrowRight:[4,0],ArrowUp:[0,-4],ArrowDown:[0,4]}[k];if(d){armed=true;nudge(...d);return true;}if(k==='x'){trim();return true;}return false;},
        update(dt){
          for(const m of models)if(m.fire.visible)m.fire.userData.flicker(S.clock);
          fire.userData.flicker(S.clock);
          if(!over){
            const prev=hand;
            // Nothing blows until the player has taken hold of the flame.
            if(armed||still)hand=practiceHandsOnTick(hand,dt);
            hand=practiceHandsOnAim(hand,aim.x,aim.y,dt);
            const t=hand.candles[hand.index];
            if(still&&t&&hand.index===prev.index&&Math.hypot(hand.x-t.x,hand.y-t.y)<=t.reach*.6&&Math.abs(hand.tilt)<=t.steady)hand=practiceHandsOnAction(hand,'light');
            if(hand.index>prev.index){
              const m=models[prev.index];m.fire.visible=true;m.label.mark('right');c.cue('ok');c.say(hand.message,'ok');
              S.burst(m.fire.getWorldPosition(S.V()),'#ffcf6b',20);
              aim={x:24,y:78};drag=null;
              if(hand.done){over=true;c.progress(3,3);c.dock([]);c.task('All three are lit.','');taper.visible=goal.visible=false;c.later(1500,()=>c.finish(practiceHandsOnResult(hand)));}
              else ask();
            }else if(hand.attempts>prev.attempts){c.cue('bad');c.say(hand.message,'bad');aim={x:24,y:78};drag=null;}
          }
          taper.position.set(X(hand.x),Y(hand.y),.12);
          fire.rotation.z=-(hand.wind||0)*.45;pole.rotation.z=-.32-hand.tilt*.006;
          const t=hand.candles[hand.index];
          if(t){
            goal.position.set(X(t.x),Y(t.y)+.04,.1);
            const on=Math.hypot(hand.x-t.x,hand.y-t.y)<=t.reach;
            outer.scale.setScalar(t.reach*.032);zone.color.copy(S.tint(on?GO:WAIT));zone.opacity=on?.95:.7+Math.sin(S.clock*4)*.2;
            fill.scale.set(-t.reach*.032,t.reach*.032,1);fill.geometry.setDrawRange(0,Math.round(60*Math.min(1,hand.ignite))*6);
          }
          if(armed&&!still&&!over&&S.clock-windAt>.09&&Math.abs(hand.wind)>.25){
            windAt=S.clock;const side=Math.sign(hand.wind);
            S.bit(S.V(-side*1.3+Math.random()*.5,.8+Math.random()*1.3,.2),S.V(side*(1.4+Math.abs(hand.wind)*2),0,0),{colour:'#cfe4ff',life:.8,size:.012,fall:0,opacity:.6});
          }
        }
      };
    }
  };

  // ---------- MG12: Light the charcoal ----------
  const charcoal={
    how:['Drag the coal with the tongs into the candle flame and keep it there. You can also hold the button.','The ring fills as the coal heats up. In the green part it has caught: take it out!','Too short, and it goes out again. Too long, and it crumbles.'],
    note:CALM_NOTE,option:paceOption('Fast'),
    start(c){
      const S=c.S,V=S.V,still=c.option==='assisted';
      let hand=practiceHandsOn('MG12',c.option,c.seed),over=false;
      PracticeStage.church(S,{wall:-3.2,step:false,crucifix:false});S.dusk();
      F.table(S,2.9).position.set(0,0,0);
      const gold=S.mat(GOLD,'gold'),FIRE=V(-.52,1.6,.16),REST=V(.12,1.36,.2),BOWL=V(.62,.857,-.02);
      // A thick candle on a dish.
      const wax=S.group(S.scene,FIRE.x,.857,FIRE.z);
      S.lathe(wax,[[0,0],[.17,0],[.2,.03],[.18,.03],[.14,.012],[0,.012]],gold);const glow=S.ownMat({color:'#fff7e2',roughness:.8},false);glow.emissive=S.tint('#8a6a3a');glow.emissiveIntensity=.55;S.tube(wax,.075,.082,.56,glow,0,.29,0);S.tube(wax,.006,.006,.05,S.mat('#3a2c20','matt'),0,.59,0);
      const fire=PracticeStage.flame(S,wax,.58,1.35,true);
      const bowl=S.group(S.scene,BOWL.x,BOWL.y,BOWL.z);bowl.scale.setScalar(.92);
      S.lathe(bowl,[[0,0],[.17,0],[.15,.03],[.06,.07],[.07,.1],[.3,.2],[.36,.34],[.38,.36],[.34,.35],[.27,.22],[0,.17]],gold);
      S.part(bowl,new THREE.CircleGeometry(.29,32),S.mat('#cdb994'),0,.235,0,-Math.PI/2);S.ring(bowl,.365,.016,gold,0,.355,0,Math.PI/2);
      const coalMat=()=>{const m=S.ownMat({color:'#34302d',roughness:.95},false);m.emissive=S.tint('#ff5a1a');m.emissiveIntensity=0;return m;};
      const lit=[[-.15,.04],[.15,.05],[0,-.13]].map(([x,z])=>{const m=coalMat(),g=P.coal(S,m);g.position.set(x,.28,z);g.scale.setScalar(1.25);g.visible=false;bowl.add(g);return {g,m};});
      // The coals still to come, on a tray.
      const tray=S.group(S.scene,.1,.857,.24);S.box(tray,.52,.02,.24,S.mat('#8d989e','silver'),0,.012,0);
      const waiting=[-.13,.13].map(x=>{const g=P.coal(S,S.mat('#34302d','coal'));g.position.set(x,.05,0);tray.add(g);return g;});
      const light=new THREE.PointLight(S.tint('#ff7a2a'),0,2.4,1.6);light.position.set(BOWL.x,1.5,.3);S.scene.add(light);
      const tool=S.group(S.scene),way=V(.46,-.2,.42),held=coalMat(),coal=P.coal(S,held);tool.add(coal,P.tongs(S,way));
      const fingers=PracticeStage.hand(S,1,'');tool.add(fingers);fingers.position.copy(way.clone().multiplyScalar(1.12));fingers.quaternion.setFromUnitVectors(V(0,0,-1),way.clone().negate().normalize());
      tool.position.copy(REST);
      // The ring round the flame is the gauge: it fills clockwise from the top.
      const gauge=S.group(S.scene,FIRE.x,FIRE.y,FIRE.z),flat=(r,w,colour,from,to)=>{
        const m=S.part(gauge,new THREE.RingGeometry(r-w,r+w,64,1,Math.PI/2-to/100*Math.PI*2,(to-from)/100*Math.PI*2),S.ownMat({color:colour,transparent:true,opacity:.95,side:THREE.DoubleSide,depthTest:false}));m.renderOrder=5;return m;
      };
      flat(.27,.026,'#5a4d3f',0,100);let green=null;
      const heat=S.ownMat({color:'#ff9a3c',transparent:true,side:THREE.DoubleSide,depthTest:false}),fill=S.part(gauge,new THREE.RingGeometry(.258,.282,100,1),heat);
      fill.rotation.z=Math.PI/2;fill.scale.x=-1;fill.renderOrder=7;
      const now=S.spot(gauge,'Take it out!',null,{kind:'pop',dy:.42});now.loose=true;
      S.view({at:[.06,1.4,0],dir:[0,.2,1],w:1.95,h:1.45,d:.35},1);S.orbit.on=false;
      let want=REST.clone(),inFire=false,busy=false,drag=null,pressed=false,crackAt=0,carry=null;
      function enter(){inFire=true;if(!still)hand=practiceHandsOnAction(hand,'hold');c.say('');}
      function out(){
        if(!inFire)return;
        inFire=false;const prev=hand;hand=practiceHandsOnAction(hand,'release');judge(prev);
      }
      function press(on){
        if(over||busy||still||pressed===on)return;
        pressed=on;drag=null;c.pressed(on);
        if(on)want=FIRE.clone();else{want=REST.clone();out();}
      }
      function free(){drag=null;if(pressed){pressed=false;c.pressed(false);}want=REST.clone();}
      function judge(prev){
        if(hand.pulseSeq===prev.pulseSeq)return;
        const {ok,why}=hand.lastPulse;c.say(hand.message,ok?'ok':'bad');
        if(ok){
          // The tongs carry it to the thurible and let go.
          busy=true;free();carry={level:.9};want=V(BOWL.x+lit[prev.index].g.position.x,BOWL.y+.5,BOWL.z+.06);c.cue('ok');
          c.later(620,()=>{
            const x=lit[prev.index];x.g.visible=true;coal.visible=false;c.cue('hiss');const p=x.g.getWorldPosition(V());S.burst(p,'#ff9a3c',20);for(let i=0;i<5;i++)S.puff(p,V(0,.6,0));
            c.later(280,()=>{want=REST.clone();next();});
          });
        }else if(why==='long'){
          busy=true;free();inFire=false;c.cue('hiss');const p=tool.position.clone();
          coal.visible=false;for(let i=0;i<14;i++)S.bit(p,V((Math.random()-.5)*.6,Math.random()*.4,(Math.random()-.5)*.4),{colour:i%3?'#5a504a':'#b9b0a6',life:.8,size:.028,fall:2.6});
          c.later(700,()=>{fresh();busy=false;dock();});
        }else{c.cue('bad');for(let i=0;i<4;i++)S.puff(tool.position,V(0,.4,0));if(still){want=REST.clone();dock();}}
      }
      function fresh(){carry=null;coal.visible=true;coal.scale.setScalar(.01);S.tween(260,k=>coal.scale.setScalar(.01+k*.99));}
      function next(){
        c.progress(hand.index,3);
        if(hand.done){over=true;coal.visible=false;gauge.visible=false;c.task('All three coals are glowing.','');c.dock([]);c.later(1500,()=>c.finish(practiceHandsOnResult(hand)));return;}
        if(waiting[2-hand.index])waiting[2-hand.index].visible=false;
        if(green)gauge.remove(green);
        const g=hand.glows[hand.index];green=flat(.27,.034,GO,g-hand.band,g+hand.band);green.renderOrder=6;
        const kind=g>70?'This one is a little damp. It needs longer.':g<56?'This one is very dry. It catches quickly.':'';
        c.task(still?'Heat the coal, and take it out in the green.':'Hold the coal in the flame until it catches.','Coal '+(hand.index+1)+' of 3'+(kind?'. '+kind:''));
        busy=false;if(hand.index)fresh();dock();
      }
      function dock(){
        if(!still){if(!byId())c.dock([{text:'Hold in the flame',kind:'primary hold',hold:press}],{columns:1});return;}
        const inside=want.distanceTo(FIRE)<.01;
        c.dock(inside?[{text:'Heat it more',act:()=>{if(busy)return;hand=practiceHandsOnAction(hand,'more');c.cue('crackle');}},
          {text:'Take it out',kind:'primary',act:()=>{if(busy)return;if(hand.glow<8){c.say('Heat it first.','hint');return;}inFire=true;out();}}]
          :[{text:'Put it in the flame',kind:'primary',act:()=>{if(busy)return;want=FIRE.clone();c.say('');dock();}}],{columns:inside?2:1});
      }
      let docked=false;function byId(){const was=docked;docked=true;return was;}
      next();
      return {
        down(x,y){if(over||still||busy)return !still;drag={x,y,at:tool.position.clone()};if(pressed){pressed=false;c.pressed(false);}want=tool.position.clone();return true;},
        move(x,y){
          if(!drag||busy)return;
          const k=2.9/Math.max(300,Math.min(S.size.w,S.size.h*1.35));
          want.set(Math.max(-.9,Math.min(.95,drag.at.x+(x-drag.x)*k)),Math.max(1.05,Math.min(2.05,drag.at.y-(y-drag.y)*k)),REST.z);
          // Near the flame the hand is steadied.
          if(Math.hypot(want.x-FIRE.x,want.y-FIRE.y)<.13)want.copy(FIRE);
        },
        up(){if(!drag)return;drag=null;if(busy)return;want=REST.clone();out();},
        key(k,down){if(k!==' '&&k!=='Enter'||still)return false;press(down);return true;},keyUp:true,
        // Opening the help takes the coal out without counting it.
        leave(){if(over||busy||still)return;free();inFire=false;hand={...hand,holding:false};},
        update(dt){
          fire.userData.flicker(S.clock);
          tool.position.lerp(want,1-Math.exp(-dt*(busy?7:13)));
          const d=Math.hypot(tool.position.x-FIRE.x,tool.position.y-FIRE.y);
          if(!busy&&!still&&!over){if(!inFire&&d<.13&&(drag||pressed))enter();else if(inFire&&d>.2)out();}
          const prev=hand;if(!over)hand=practiceHandsOnTick(hand,dt);
          if(hand.pulseSeq!==prev.pulseSeq)judge(prev);
          const goal=hand.glows[hand.index],ready=goal!==undefined&&!busy&&Math.abs(hand.glow-goal)<=hand.band,past=goal!==undefined&&hand.glow>goal+hand.band;
          fill.geometry.setDrawRange(0,Math.round(hand.glow)*6);heat.color.copy(S.tint(ready?'#ffffff':past?BAD:'#ff9a3c'));
          gauge.quaternion.copy(S.cam.quaternion);now.mark('show',ready&&c.option!=='standard');
          const level=carry?carry.level:hand.glow/100;held.emissiveIntensity=level*1.7;
          lit.forEach((x,i)=>{x.m.emissiveIntensity=1.25+Math.sin(S.clock*3+i)*.2;});light.intensity=hand.lit.length*.9;
          if(inFire&&S.clock-crackAt>.34-hand.glow*.0025){
            // Small sparks run over the coal as it catches.
            crackAt=S.clock-Math.random()*.08;c.cue('crackle');
            for(let i=0;i<(ready?5:2);i++)S.bit(tool.position.clone().add(V((Math.random()-.5)*.14,.03,.05)),V((Math.random()-.5)*.6,.5+Math.random()*.5,(Math.random()-.5)*.4),{colour:ready?'#fff0a8':'#ffb04a',life:.5,size:.013});
          }
          if(hand.lit.length&&Math.random()<.05*hand.lit.length)S.puff(lit[hand.lit[0]].g.getWorldPosition(V()),V(0,.45,0));
        }
      };
    }
  };

  // ---------- MG13: At the altar ----------
  const altarGame={
    how:['You see the altar through the Priest\u2019s eyes.','Tap what he needs, then tap where it goes.','Drag things up to lift them. Hold the button to pour.'],
    note:'A gentle practice of the order of things, not a rubric. It uses no real vessels and no consecrated bread, and the prayers are shortened. Where things wait before they are offered, and holding the two halves of the Host together, are customs that differ from place to place.',
    option:{label:'Which part?',value:'prep',levels:['prep','consecration','fraction','full'],values:Object.entries(PRACTICE_ALTAR_MODES)},
    start(c){
      const S=c.S,V=S.V,TOP=1,CLOTH=1.014;let state=practiceAltarRound(c.option);
      // ---------- the church, seen from behind the altar ----------
      PracticeStage.church(S,{wall:-7,step:false,tone:'#a98f6d'});
      const people=[],tall=S.size.h-S.free.t-S.free.b>(S.size.w-S.free.l-S.free.r)*1.15;
      for(const side of [-1,1])for(let i=0;i<2;i++){
        const z=-2.5-i*1.25,wood=S.mat('#8a5a34','wood');S.box(S.scene,2.1,.07,.42,wood,side*1.55,.45,z);S.box(S.scene,2.1,.5,.06,wood,side*1.55,.68,z-.24);
        for(const x of i?[1.05]:[.8,1.5]){const who=S.person({vest:'lay',seed:'altar'+side+x+i,x:side*x,z});people.push(who);}
      }
      const everyone=posture=>{for(const p of people)p.set(posture);};
      S.box(S.scene,1.9,.9,.86,S.mat('#e4dac6','stone'),0,.45,-.05);S.box(S.scene,1.98,.05,.94,S.mat('#ded5c0','cloth'),0,.975,-.05);
      for(const x of [-.86,.86]){const k=P.candle(S,.2);k.position.set(x,TOP,-.42);k.scale.setScalar(.8);S.scene.add(k);}
      const cross=P.altarCross(S);cross.position.set(0,TOP,-.43);cross.scale.setScalar(.6);cross.rotation.y=Math.PI;S.scene.add(cross);
      // What is brought waits on a side table in front of the player.
      const tray=S.group();S.box(tray,1.62,.04,.36,S.mat('#8a5a34','wood'),0,.86,.74);S.box(tray,1.66,.012,.38,S.mat('#cfe0d3','cloth'),0,.886,.74);
      const linen=S.ownMat({roughness:.9,side:THREE.DoubleSide,map:S.picture(256,256,(g,w)=>{
        g.fillStyle='#fffdf7';g.fillRect(0,0,w,w);g.strokeStyle='#cfc4ab';g.lineWidth=4;g.strokeRect(6,6,w-12,w-12);
        g.lineWidth=2;for(const k of [85,171]){g.beginPath();g.moveTo(k,8);g.lineTo(k,248);g.moveTo(8,k);g.lineTo(248,k);g.stroke();}
        g.fillStyle='#a5322c';g.fillRect(122,196,12,36);g.fillRect(110,208,36,12);})},false);
      const make={
        corporal(){const g=S.group();S.box(g,.64,.008,.58,linen,0,0,0);g.scale.set(.3,2.2,.3);return g;},
        missal(){
          const g=S.group(),shut=P.missal(S),open=S.group(g);shut.scale.setScalar(.55);g.add(shut);open.visible=false;
          const pages=S.ownMat({roughness:.9,map:S.picture(256,192,(x,w,h)=>{x.fillStyle='#fdf6e4';x.fillRect(0,0,w,h);x.fillStyle='#cbb98f';x.fillRect(126,0,4,h);
            for(const b of [16,142]){x.fillStyle='#a5322c';x.fillRect(b,18,76,7);x.fillRect(b,96,68,6);x.fillStyle='#4a3f33';for(let r=0;r<10;r++)if(r!==4&&r!==5)x.fillRect(b,34+r*14,92-(r%3)*14,5);}})},false);
          open.rotation.x=.3;S.box(open,.42,.02,.32,S.mat('#6a4226','wood'),0,.05,0);S.box(open,.41,.016,.31,S.mat('#a5322c','cloth'),0,.066,0);S.box(open,.38,.02,.28,pages,0,.084,0);
          g.userData={open,shut};return g;
        },
        purificator(){const g=S.group();S.box(g,.09,.014,.24,S.mat('#fffdf7','cloth'),0,.007,0);S.box(g,.012,.004,.05,S.mat('#a5322c'),0,.016,.06);S.box(g,.05,.004,.012,S.mat('#a5322c'),0,.016,.06);return g;},
        chalice(){const g=S.group(),cup=P.cup(S,false);g.add(cup);g.scale.setScalar(.72);const wine=S.tube(cup,.084,.074,.008,S.mat('#6d1420','matt'),0,.24,0);wine.visible=false;g.userData={wine};return g;},
        paten(){const g=S.group();g.add(P.paten(S,false));g.scale.setScalar(.8);return g;},
        ciborium(){const g=S.group();g.add(P.ciborium(S,true));g.scale.setScalar(.62);return g;},
        wine(){const g=S.group();g.add(P.wine(S));g.scale.setScalar(.56);return g;},
        water(){const g=S.group();g.add(P.water(S));g.scale.setScalar(.56);return g;},
        bowl(){const g=S.group(),jug=P.water(S);S.lathe(g,[[0,0],[.1,.005],[.17,.06],[.185,.065],[.15,.03],[.05,.012],[0,.012]],S.mat('#cfd6da','silver'));S.tube(g,.14,.13,.006,S.mat('#a9d3e6','matt'),0,.03,0);jug.scale.setScalar(.6);jug.position.set(.17,.0,-.16);g.add(jug);g.scale.setScalar(.85);g.userData={jug};return g;}
      };
      const things={},labels={},zoneOf={};
      for(const id of Object.keys(make)){
        const g=things[id]=make[id]();g.visible=false;S.tap(g,()=>touch(id));
        labels[id]=S.spot(g,PRACTICE_ALTAR_THINGS[id],()=>touch(id),{dy:{chalice:.3,ciborium:.24,wine:.22,water:.22,bowl:.2}[id]||.1,kind:'place'}).mark('off');
      }
      const {chalice,paten,ciborium,bowl}=things,wine=chalice.userData.wine;
      const fill=level=>{wine.visible=level>0;wine.position.y=.235+.06*level;const w=.72+.28*level;wine.scale.set(w,1,w);};
      const HOME={corporal:V(0,1.006,.1),missal:V(-.6,TOP,.1),purificator:V(.42,TOP,.27),chalice:V(.12,CLOTH,-.04),paten:V(0,CLOTH,.21),ciborium:V(-.16,CLOTH,-.04),wine:V(.68,TOP,.24),water:V(.84,TOP,.14),bowl:V(.7,TOP,.14)};
      const ASIDE={chalice:{right:V(.52,TOP,.02)},paten:{left:V(-.5,TOP,-.24),right:V(.7,TOP,.2)},ciborium:{left:V(-.74,TOP,-.2),right:V(.74,TOP,-.1)}};
      // ---------- the Host: two halves that part cleanly; the small piece is a corner of the left one ----------
      const R=.085,bread=S.mat('#fff4d9'),host=S.group(),CUT=.5;
      const solid=draw=>{const shape=new THREE.Shape();draw(shape);shape.closePath();return new THREE.ExtrudeGeometry(shape,{depth:.008,bevelEnabled:false,curveSegments:20});};
      const halves=[S.group(host),S.group(host)];
      S.part(halves[0],solid(s=>{s.absarc(0,0,R,Math.PI/2,Math.PI*1.5-CUT,false);s.lineTo(0,-R*.55);}),bread);
      const piece=S.group(host);S.part(piece,solid(s=>{s.absarc(0,0,R,Math.PI*1.5-CUT,Math.PI*1.5,false);s.lineTo(0,-R*.55);}),bread);
      S.part(halves[1],solid(s=>s.absarc(0,0,R,-Math.PI/2,Math.PI/2,false)),bread);
      S.tap(host,()=>touch('host'));
      const halo=S.part(host,new THREE.CircleGeometry(.24,40),S.ownMat({transparent:true,opacity:0,depthWrite:false,map:S.picture(128,128,(g,w)=>{const l=g.createRadialGradient(w/2,w/2,w*.12,w/2,w/2,w/2);l.addColorStop(0,'rgba(255,240,190,.95)');l.addColorStop(1,'rgba(255,240,190,0)');g.clearRect(0,0,w,w);g.fillStyle=l;g.fillRect(0,0,w,w);})}),0,0,-.012);
      let onPaten=true,glow=0;
      const FLAT=-Math.PI/2,UP=-.22;
      // ---------- hands ----------
      const hands=[-1,1].map(side=>{const g=PracticeStage.hand(S,side);g.scale.setScalar(.8);g.userData={side,goal:V(side*.62,1,1.08),turn:[0,0,0]};g.position.copy(g.userData.goal);return g;});
      const each=(where,turn=()=>[0,0,0])=>{for(const h of hands){h.userData.goal=where(h.userData.side);h.userData.turn=turn(h.userData.side);}};
      // `up`: the higher something is held, the more the fingers point upwards.
      const rest=()=>each(s=>V(s*.62,1,1.08)),around=(at,gap=.13,up=0)=>each(s=>at.clone().add(V(s*gap,-.02-.13*up,.15-.07*up)),s=>[1.15*up,-s*.3*up,0]),
        // The Host is held at its edges, with the hands beside it, so that it can be seen.
        pinch=(at,up=.5,wide=0)=>each(s=>at.clone().add(V(s*(.185+wide),-.055-.09*up,.09-.04*up)),s=>[.75*up,0,s*.75]);
      const GESTURES={open:()=>each(s=>V(s*.44,1.3,.42),s=>[.95,-s*.35,0]),over:()=>each(s=>V(s*.13,1.42,.26)),joined:()=>each(s=>V(s*.035,1.2,.58),s=>[1.1,s*1.35,0])};
      const server=PracticeStage.hand(S,-1,null);server.position.set(1.04,TOP+.02,.2);server.rotation.y=Math.PI/2;server.visible=false;
      const plate=S.tube(S.scene,.2,.19,.012,S.mat('#cfd6da','silver'),.76,TOP+.004,.18);plate.visible=false;
      // ---------- where to look ----------
      const VIEWS={
        tray:{at:[0,.99,tall?.02:.31],dir:[0,1.05,1],w:1.76,h:1.42,d:.25},altar:{at:[0,1.03,tall?-.16:.06],dir:[0,.85,1],w:1.76,h:1.15,d:.25},
        near:{at:[0,1.14,.08],dir:[0,.62,1],w:1.08,h:.9,d:.25},hold:{at:[.01,1.205,.2],dir:[0,.6,1],w:.62,h:.5,d:.12},side:{at:[.62,1.1,.08],dir:[-.06,.62,1],w:.82,h:.74,d:.2},
        low:{at:[0,1.2,.1],dir:[0,.5,1],w:1.1,h:.95,d:.3},mid:{at:[0,1.3,.05],dir:[0,.36,1],w:1.2,h:1.1,d:.3},high:{at:[0,1.42,.05],dir:[0,.16,1],w:1.15,h:1.35,d:.35},
        open:{at:[0,1.2,.05],dir:[0,.42,1],w:1.45,h:1.05,d:.3}
      };
      const look=(name,ms=900)=>S.view(VIEWS[name],ms);
      // ---------- rings that show where something goes ----------
      const zones={};
      for(const [id,r,label] of [['left',.19,'Left'],['centre',.27,'Middle'],['right',.19,'Right']]){
        const g=S.group(S.scene,0,1.022,0),m=S.ownMat({color:WAIT,transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false});
        S.part(g,new THREE.RingGeometry(r-.02,r,40),m,0,0,0,-Math.PI/2);S.part(g,new THREE.CircleGeometry(r,32),S.ownMat({color:WAIT,transparent:true,opacity:.18,depthWrite:false}),0,-.002,0,-Math.PI/2);
        g.visible=false;S.tap(g,()=>act('zone:'+id));zones[id]={g,spot:S.spot(g,label,()=>act('zone:'+id),{kind:'place',dy:.06}).mark('off')};
      }
      const showZones=(on,back=false)=>{
        for(const [id,z] of Object.entries(zones)){z.g.visible=on;z.spot.mark('off',!on);}
        zones.left.g.position.set(-.6,1.022,back?-.22:.08);zones.centre.g.position.set(0,1.022,.1);zones.right.g.position.set(.6,1.022,.08);
      };
      const guideMat=S.ownMat({color:WAIT,transparent:true,opacity:.9}),guide=S.ring(S.scene,.2,.009,guideMat,0,1.3,.1,Math.PI/2);guide.visible=false;
      const streamMat=S.ownMat({color:'#8f2036',transparent:true,opacity:.9}),stream=S.tube(S.scene,.006,.005,1,streamMat);stream.visible=false;
      const drop=S.ball(S.scene,.011,S.ownMat({color:'#8fcbe8'}),0,0,0);drop.visible=false;
      const ripple=S.ownMat({color:'#ffe9a8',transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}),wave=S.part(S.scene,new THREE.RingGeometry(.02,.03,28),ripple,0,1.2,0,-Math.PI/2);
      const rings=()=>{wave.position.set(chalice.position.x,chalice.position.y+.72*wine.position.y+.008,chalice.position.z);S.tween(1000,k=>{wave.scale.setScalar(1+k*1.2);ripple.opacity=(1-k)*.8;});};
      // ---------- helpers ----------
      let busy=true,lift=null,pour=null,words=null,laid={},over=false;
      const glide=(object,to,ms=700,arc=.12,then=null,gap=.12)=>{const from=object.position.clone();S.tween(ms,k=>{object.position.lerpVectors(from,to,k);object.position.y+=Math.sin(k*Math.PI)*arc;if(gap)around(object.position,gap);},()=>{if(gap)rest();then&&then();});};
      const label=list=>{for(const [id,l] of Object.entries(labels))l.mark('off',!list.includes(id)).mark('chosen',false);};
      const ends=(at,to,rx,then,ms=700)=>{const from=host.position.clone(),r0=host.rotation.x;onPaten=false;S.tween(ms,k=>{host.position.lerpVectors(from,to,k);host.rotation.x=r0+(rx-r0)*k;pinch(host.position,.5*(rx===FLAT?1-k:1));},then);};
      // Words that are heard and read. The game goes on when they have ended; "Go on" skips them.
      function speak(list,then,ms=1500){
        if(!list?.length){c.later(ms,then);return;}
        const show=text=>c.task('\u201C'+text+'\u201D',(list.find(l=>(l[2]||l[1])===text)||list[0])[0]==='ppl'?'Everyone answers.':'The Priest prays.');
        show(list[0][2]||list[0][1]);
        words={then,left:Math.min(6,1.2+list[0][1].length*.035)};c.voice.say(list,show);
        c.dock([{text:'Go on',act:skip}],{columns:1});
      }
      function skip(){const w=words;if(!w)return;words=null;c.voice.stop();c.dock([]);w.then();}
      // ---------- one step after the other ----------
      const CHOICES={offerBread:['paten','chalice','ciborium'],hosts:['ciborium','chalice'],wine:['wine','water'],water:['wine','water'],offerWine:['paten','chalice','ciborium'],wash:['bowl','missal','chalice'],
        body:['paten','chalice','ciborium'],blood:['paten','chalice','ciborium'],doxology:['paten','chalice','ciborium'],commingle:['paten','chalice','ciborium']};
      const FIRST=['corporal','missal','purificator','chalice'],GIFTS=['paten','ciborium'],onTray=id=>FIRST.includes(id)?FIRST:GIFTS;
      const WAITS={corporal:-.58,missal:-.2,purificator:.15,chalice:.54,paten:-.26,ciborium:.26};
      const step=()=>state.steps[state.index];
      const fromTray=x=>x.kind==='place'&&x.object&&!laid[x.object];
      function bring(list){for(const id of list)if(!laid[id]){const g=things[id];g.visible=true;const to=V(WAITS[id],.9,.74);g.position.copy(to).add(V(0,0,.5));S.tween(520,k=>{g.position.z=to.z+.5*(1-k);});}}
      function paint(){
        const x=step();busy=false;c.progress(state.index,state.steps.length);
        if(fromTray(x)){tray.visible=true;bring(onTray(x.object));look('tray');label(onTray(x.object).filter(id=>!laid[id]));}
        else if(['wine','water','wash'].includes(x.id)){
          const wash=x.id==='wash';for(const id of wash?['bowl']:['wine','water']){if(!things[id].visible)things[id].position.copy(HOME[id]);things[id].visible=true;}server.visible=true;plate.visible=!wash;look('side');label(CHOICES[x.id]);
        }else if(x.kind==='gesture'){look('open');label([]);}
        else if(x.kind==='lift'&&!x.object)raise();
        else{look(['breakHost','particle'].includes(x.id)?'hold':x.phase==='fraction'?'near':'altar');label(CHOICES[x.id]||[]);}
        if(lift)return;
        c.task(x.ask,x.tip||(x.object?'Tap what he needs.':''));
        const tip={text:'Hint',act:hint};
        if(x.kind==='gesture')c.dock([['open','Open hands'],['over','Over the gifts'],['joined','Joined hands']].map(([id,text])=>({text,act:()=>act('gesture:'+id)})),{columns:3});
        else if(x.id==='breakHost'||x.id==='particle')c.dock([{text:x.id==='particle'?'Break off a piece':'Break the Host',kind:'primary',act:()=>act('do')}],{columns:1});
        else c.dock([tip],{columns:1});
      }
      function hint(){c.cue('tick');c.say(step().hint,'hint');}
      function touch(id){
        if(busy||state.done)return;
        const x=step();
        if(['breakHost','particle'].includes(x.id)){if(id==='host')act('do');return;}
        if(id==='host')id='paten';
        if(x.kind==='place'&&!x.object){if(CHOICES[x.id].includes(id))act('zone:'+id);return;}
        if(x.object&&!state.selected&&(fromTray(x)?onTray(x.object).includes(id)&&!laid[id]:CHOICES[x.id]?.includes(id)))act('select:'+id);
      }
      function act(action){
        if(busy||state.done)return;
        const x=step(),prev=state;state=practiceAltarAction(state,action);
        if(state===prev)return;
        if(state.ok===false){
          c.cue('bad');c.say(state.message,'bad');
          if(x.kind==='gesture'){GESTURES[action.slice(8)]?.();c.later(900,()=>{if(!state.done&&step()===x&&!busy)rest();});}
          return;
        }
        if(state.selected&&!prev.selected){c.cue('tick');c.say('');chosen(x,state.selected);return;}
        busy=true;label([]);showZones(false);c.cue('ok');c.dock([]);c.progress(state.index,state.steps.length);c.say(state.message+cite(x.ref),'ok');
        play(x,action);
      }
      function chosen(x,id){
        const g=things[id];labels[id].mark('chosen');
        if(x.kind==='place'){
          for(const [k,l] of Object.entries(labels))l.mark('off',k!==id);
          const y=g.position.y;S.tween(260,k=>{g.position.y=y+k*.1;});around(g.position.clone().add(V(0,.1,0)),.13);
          showZones(true,GIFTS.includes(id));if(id==='ciborium'&&laid.ciborium)look('altar');
          c.task('Where does the '+inline(PRACTICE_ALTAR_THINGS[id]).replace(' with the bread','')+' go?','Tap a place on the altar.');
        }else if(x.kind==='lift')raise();
        else if(x.kind==='do'){busy=false;act('do');}
        else{
          // The jug goes over the chalice, ready to pour.
          label([]);busy=true;const wet=x.id==='water',to=chalice.position.clone().add(V(.1,.3,.02));streamMat.color.copy(S.tint(wet?'#8fcbe8':'#8f2036'));
          const from=g.position.clone();S.tween(520,k=>{g.position.lerpVectors(from,to,k);g.rotation.z=.5*k;hands[1].userData.goal=g.position.clone().add(V(.05,.02,.16));},()=>{
            busy=false;pour={id,g,on:false,level:0,held:0,wet};
            c.task(wet?'Add only a little water.':'Pour the wine.',wet?'One short tap.':'Hold the button, or hold the jug.');
            c.dock([{text:wet?'A little water':'Pour',kind:'primary hold',id:'pour',once:wet,hold:pouring}],{columns:1});
          });
        }
      }
      // ---------- lifting ----------
      const HEIGHT={low:[.13,.24,.36],mid:[.2,.32,.46],high:[.4,.55,.8]};
      function raise(){
        const x=step(),both=x.id==='doxology',id=both?'both':x.object?state.selected:x.id==='showChalice'?'chalice':'host',[low,middle,high]=HEIGHT[x.height];
        label([]);look(x.height);
        // The start: just above the altar, in the hands.
        const base=id==='host'?x.over?V(chalice.position.x,CLOTH+.36,chalice.position.z+.02):V(0,1.2,.2):id==='paten'?V(0,CLOTH+.03,.2):V(0,CLOTH+.02,.1);
        busy=true;lift={id,x,h:0,goal:0,low,middle,high,held:0,base,ready:false,locked:false,said:false};
        const ready=()=>{lift.ready=true;busy=false;};
        if(id==='host'){if(x.over)for(const [i,h] of halves.entries()){const p=h.position.clone(),r=h.rotation.z;S.tween(700,k=>{h.position.copy(p).multiplyScalar(1-k);h.rotation.z=r*(1-k);if(i===0)piece.visible=false;});}ends(null,base,UP,ready);}
        else if(both){const a=paten.position.clone(),b=chalice.position.clone();S.tween(600,k=>{paten.position.lerpVectors(a,V(-.17,CLOTH+.03,.14),k);chalice.position.lerpVectors(b,V(.17,CLOTH+.02,.12),k);},ready);}
        else{const g=things[id],a=g.position.clone();S.tween(600,k=>{g.position.lerpVectors(a,base,k);around(g.position,.15);},ready);}
        guide.visible=true;guide.position.copy(base).add(V(0,middle+(id==='paten'?.01:id==='host'?0:.12),0));guide.scale.setScalar(both?1.75:id==='chalice'?.72:.95);guideMat.color.copy(S.tint(WAIT));
        c.task(x.lift,'Drag up to the ring, or hold the button.');
        c.dock([{text:'Lift',kind:'primary hold',id:'lift',hold:on=>{if(lift){lift.pull=on;c.pressed(on,'lift');}}}],{columns:1});
      }
      function lifting(dt){
        const l=lift;if(!l.ready)return;
        if(l.pull&&!l.locked){const d=l.middle-l.goal;l.goal+=Math.sign(d)*Math.min(Math.abs(d),dt*.42);}
        l.h+=(l.goal-l.h)*Math.min(1,dt*9);
        const y=l.h+(l.locked?Math.sin(S.clock*1.5)*.003:0);
        const up=Math.min(1,.3+l.h*1.5);
        if(l.id==='host'){host.position.set(l.base.x,l.base.y+y,l.base.z);pinch(host.position,Math.min(1.2,up+.3));}
        else if(l.id==='both'){paten.position.y=CLOTH+.03+y;chalice.position.y=CLOTH+.02+y;each(s=>(s<0?paten:chalice).position.clone().add(V(s*.15,s<0?.03-.1*up:.03,.12)),s=>[.6*up,-s*.3,0]);}
        else{const g=things[l.id];g.position.y=l.base.y+y;around(g.position.clone().add(V(0,l.id==='chalice'?.1:0,0)),l.id==='chalice'?.1:.16,l.id==='chalice'?up:up*.7);}
        if(l.locked)return;
        const inside=l.h>=l.low&&l.h<=l.high;guideMat.color.copy(S.tint(inside?GO:WAIT));l.held=inside?l.held+dt:0;
        if(l.h>l.high+.06&&!l.said){l.said=true;c.say(l.x.height==='high'?'That is high enough.':'A little lower. He holds it only a little above the altar.'+cite(l.x.ref),'hint');}
        if(l.held>.35){l.locked=true;l.goal=l.middle;press=null;act('do');}
      }
      // ---------- pouring ----------
      function pouring(on){
        const p=pour;if(!p||p.done||p.on===on)return;
        p.on=on;c.pressed(on,'pour');
        if(on){p.held=0;c.cue('pour');if(p.wet)fallDrop();return;}
        if(p.wet&&p.held<.65){p.done=true;act('do');}
      }
      function fallDrop(){const a=pour.g.position.clone().add(V(-.1,.02,0)),b=chalice.position.y+.72*wine.position.y;drop.visible=true;S.tween(320,k=>{drop.position.set(chalice.position.x,a.y+(b-a.y)*k*k,chalice.position.z);},()=>{drop.visible=false;rings();});}
      function flow(dt){
        const p=pour;p.g.rotation.z+=((p.on?1.25:.5)-p.g.rotation.z)*Math.min(1,dt*10);
        if(p.on)p.held+=dt;
        const runs=p.on&&!p.done&&p.held>(p.wet?.4:.12);stream.visible=runs;
        if(runs){const top=p.g.position.y+.03,bottom=chalice.position.y+.72*wine.position.y;stream.scale.y=top-bottom;stream.position.set(chalice.position.x+.012,(top+bottom)/2,chalice.position.z);}
        if(!p.wet&&runs){p.level=Math.min(1,p.level+dt/1.9);fill(p.level*.92);if(p.level>=1){p.on=false;p.done=true;stream.visible=false;c.pressed(false,'pour');act('do');}}
        if(p.wet&&p.on&&p.held>.9){p.on=false;c.pressed(false,'pour');stream.visible=false;act('slip:That is too much. Only a little water is added.'+cite('GIRM 142'));}
      }
      // ---------- what happens at each step ----------
      function down(then){
        // The camera bends the knee with him.
        const v=VIEWS.low;S.view({...v,at:[0,.98,.1],dir:[0,.2,1]},520);c.later(1050,()=>{look('altar',620);c.later(520,then);});
      }
      const next=()=>{
        c.say('');words=null;
        if(state.done){over=true;c.finish(practiceAltarResult(state));return;}
        const x=step(),before=state.steps[state.index-1];
        if(before&&before.phase!==x.phase)turn(x,()=>open(x));else open(x);
      };
      // From one part of the Mass to the next.
      function turn(x,then){
        const last=x.phase==='fraction';everyone(last?'stand':'kneel');rest();look('mid');c.dock([]);
        c.task(last?'After the Our Father and the sign of peace\u2026':'Then the Eucharistic Prayer begins.',last?'The choir begins the Lamb of God.':'Everyone kneels at the consecration.');c.later(2300,then);
      }
      function open(x){
        if(x.phase==='fraction'&&onPaten&&x.id==='breakHost'){busy=true;c.dock([]);look('hold');ends(null,V(-.02,1.24,.24),UP,()=>{paint();});return;}
        if(x.id==='behold')everyone('kneel');
        if(x.before){busy=true;everyone('stand');look('open');label([]);GESTURES.joined();speak(x.before,()=>{rest();paint();});return;}
        paint();
      }
      function play(x,action){
        const id=x.object&&[].concat(x.object)[0],g=things[id],where=action.slice(5);
        if(x.kind==='place'&&x.object){
          const to=(x.zones.includes('centre')||!ASIDE[id]?HOME[id]:ASIDE[id][where]),spread=id==='corporal';laid[id]=true;
          glide(g,to,spread?500:680,.12,()=>{if(id==='missal'){g.userData.open.visible=true;g.userData.shut.visible=false;g.rotation.y=.18;}
            if(FIRST.every(k=>laid[k])&&!laid.paten||GIFTS.every(k=>laid[k]))tray.visible=false;},id==='missal'?.17:.12);
          if(spread){c.cue('cloth');S.tween(950,k=>{const e=Math.min(1,Math.max(0,k*2-1));g.scale.set(.3+.7*e,2.2-1.2*e,.3+.7*e);});}
          c.later(1350,next);return;
        }
        if(x.kind==='lift'){
          const l=lift;guideMat.color.copy(S.tint(GO));c.later(500,()=>{guide.visible=false;});
          if(x.bell)c.cue('altarBell');
          if(l.id==='host')glow=.8;if(x.id==='showHost')labels.paten.say('Paten with the Host');
          const lower=()=>{
            l.ready=false;glow=0;c.dock([]);
            const settle=()=>{lift=null;rest();if(x.height==='high'||x.id==='behold')c.say('');if(x.bell){c.task('He genuflects.','');down(next);}else c.later(500,next);};
            if(l.id==='host'){if(x.id==='behold'){lift=null;next();return;}ends(null,paten.position.clone().add(V(0,.02,0)),FLAT,()=>{onPaten=true;settle();},800);}
            else if(l.id==='both'){const a=paten.position.clone(),b=chalice.position.clone();S.tween(800,k=>{paten.position.lerpVectors(a,HOME.paten,k);chalice.position.lerpVectors(b,HOME.chalice,k);},settle);}
            else glide(things[l.id],HOME[l.id],800,0,settle,.15);
          };
          speak(x.voice,lower,x.bell?3000:1600);if(x.bell)c.task(l.id==='host'?'He shows the Host.':'He shows the chalice.','The bell rings.');return;
        }
        if(x.kind==='pour'||x.kind==='drop'){
          const p=pour,from=p.g.position.clone(),r=p.g.rotation.z;pour=null;stream.visible=false;
          if(x.kind==='drop')fill(1);
          S.tween(520,k=>{p.g.position.lerpVectors(from,HOME[p.id],k);p.g.rotation.z=r*(1-k);hands[1].userData.goal=p.g.position.clone().add(V(.05,.02,.16));},rest);
          speak(x.voice,()=>{if(x.kind==='drop')for(const k of ['wine','water'])things[k].visible=plate.visible=server.visible=false;next();},1500);return;
        }
        if(x.kind==='gesture'){GESTURES[x.gesture]();speak(x.voice,()=>{if(x.phase==='consecration')c.later(200,next);else c.later(700,next);rest();},1800);if(x.phase==='prep')c.task('He says the Prayer over the Offerings.','');return;}
        if(x.id==='wash'){
          const jug=bowl.userData.jug,at=bowl.position.clone();each(s=>at.clone().add(V(s*.05,.1,.1)));c.cue('pour');
          streamMat.color.copy(S.tint('#8fcbe8'));
          S.tween(500,k=>{jug.position.y=.26*k;jug.position.x=.17-.03*k;jug.rotation.z=1.2*k;},()=>{stream.visible=true;stream.scale.y=.1;stream.position.copy(at).add(V(.0,.15,-.0));S.tween(1100,()=>{},()=>{stream.visible=false;S.tween(400,k=>{jug.position.y=.26*(1-k);jug.rotation.z=1.2*(1-k);});});});
          speak(x.voice,()=>{bowl.visible=server.visible=false;rest();next();},1900);return;
        }
        if(x.id==='body'){look('low');ends(null,V(0,1.2,.2),UP,()=>{});speak(x.voice,next,1800);return;}
        if(x.id==='blood'){look('low');glide(chalice,V(0,CLOTH+.06,.1),700,.03,()=>around(chalice.position.clone().add(V(0,.08,0)),.1),.1);speak(x.voice,next,1800);return;}
        if(x.id==='breakHost'){
          // One clean break over the paten. Nothing falls.
          S.tween(900,k=>{for(const [i,h] of halves.entries()){const s=i?1:-1;h.position.x=s*.032*k;h.rotation.z=-s*.09*k;}piece.position.x=-.032*k;piece.rotation.z=.09*k;pinch(host.position,.5,.03*k);});
          speak(x.voice,next,1600);return;
        }
        if(x.id==='particle'){
          // The right hand takes the small piece and keeps hold of it.
          const a=piece.position.clone(),r=piece.rotation.z,b=V(.09,-.03,.05);
          S.tween(900,k=>{piece.position.lerpVectors(a,b,k);piece.rotation.z=r*(1-k);hands[1].userData.goal=host.position.clone().add(piece.position).add(V(.1,-.13,.09));});
          c.later(1500,next);return;
        }
        // The small piece goes into the chalice, in the hand all the way.
        const follow=()=>{const w=host.localToWorld(piece.position.clone().add(V(-.02,-.07,0)));hands[1].userData.goal=w.add(V(.1,-.02,.09));};
        const a=host.worldToLocal(chalice.position.clone().add(V(0,.3,0))),b=host.worldToLocal(chalice.position.clone().add(V(0,.21,0))),p=piece.position.clone();
        S.tween(900,k=>{piece.position.lerpVectors(p,a,k);follow();},()=>S.tween(450,k=>{piece.position.lerpVectors(a,b,k);follow();},()=>{piece.visible=false;rings();}));
        speak(x.voice,()=>{busy=true;rest();c.say('');c.task('He genuflects.','');const v=VIEWS.low;S.view({...v,at:[0,.98,.1],dir:[0,.2,1]},520);c.later(1050,next);},1800);
      }
      // ---------- the altar as each part finds it ----------
      if(c.option==='prep'||c.option==='full')everyone('sit');
      else{
        tray.visible=false;
        for(const id of [...FIRST,...GIFTS]){const g=things[id];laid[id]=g.visible=true;g.scale.setScalar(id==='corporal'?1:g.scale.x);g.position.copy(HOME[id]);}
        things.missal.userData.open.visible=true;things.missal.userData.shut.visible=false;things.missal.rotation.y=.18;fill(1);if(c.option==='fraction')labels.paten.say('Paten with the Host');
        everyone(c.option==='consecration'?'kneel':'stand');
      }
      S.orbit.maxYaw=.3;S.orbit.maxPitch=.2;
      look(tray.visible?'tray':'altar',1);open(step());
      let press=null;
      const perMetre=()=>{const at=lift.base.clone(),a=at.clone().project(S.cam),b=at.add(V(0,.5,0)).project(S.cam);return Math.max(60,Math.abs(a.y-b.y)*S.size.h);};
      return {
        down(x,y){
          if(lift?.ready&&!lift.locked){press={y,from:lift.goal};return true;}
          if(pour&&!pour.done){pouring(true);press={};return true;}
          return false;
        },
        move(x,y){if(press&&lift&&!lift.locked)lift.goal=Math.max(0,Math.min(1,press.from+(press.y-y)/perMetre()));},
        up(id,cancelled){const p=press;press=null;if(p&&pour)cancelled?pour.on=false:pouring(false);},
        swipe(dx,dy){const x=!busy&&!state.done&&step();if(x&&Math.hypot(dx,dy)>30&&['breakHost','particle'].includes(x.id)){act('do');return true;}return false;},
        key(k){if(!lift?.ready||lift.locked||k!=='ArrowUp'&&k!=='ArrowDown')return false;lift.goal=Math.max(0,Math.min(1,lift.goal+(k==='ArrowUp'?.06:-.06)));return true;},
        leave(){press=null;if(lift)lift.pull=false;if(pour){pour.on=false;c.pressed(false,'pour');}},
        update(dt){
          if(over)return;
          if(words&&(words.left-=dt)<=0&&!c.voice.speaking)skip();
          if(lift)lifting(dt);
          if(pour)flow(dt);
          for(const h of hands){const k=Math.min(1,dt*8),u=h.userData;h.position.lerp(u.goal,k);h.rotation.x+=(u.turn[0]-h.rotation.x)*k;h.rotation.z+=(u.turn[1]-h.rotation.z)*k;h.rotation.y+=(u.turn[2]-h.rotation.y)*k;}
          host.visible=paten.visible;halo.material.opacity+=(glow-halo.material.opacity)*Math.min(1,dt*3);
          if(onPaten){host.position.copy(paten.position).add(V(0,.02,0));host.rotation.x=FLAT;}
        }
      };
    }
  };

  // `tools` is shared with the games in mass-game-practice-bells.js, mass-game-practice-walks.js and mass-game-practice-christmas.js.
  return {cite,tools:{F,P,GOLD,GREEN,GO,WAIT,BAD,CALM_NOTE,paceOption,cap,inline,vestFor,held},MG01:church,MG02:setup,MG03:procession,MG04:sequence,MG05:marking,MG06:inspect,MG08:packAway,MG10:thurible,MG11:candles,MG12:charcoal,MG13:altarGame};
})();
