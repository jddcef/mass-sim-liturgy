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
  const paceOption=(value='slow')=>({pace:true,label:'Pace',value,values:[['slow','Easy'],['standard','Full speed'],['assisted','No timing']]});
  const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
  // A name in the middle of a sentence: small letters, except in the names of books and of the Easter candle.
  const inline=s=>/^The /.test(s)?inline(s.slice(4)):/^(Roman|Book|Easter|Lectionary|Missal)/.test(s)?s:s.charAt(0).toLowerCase()+s.slice(1);
  const cite=ref=>ref&&Sources.shown()?' ('+ref.replace(/^Judgement call \((.*)\)$/,'judgement call: $1')+')':'';
  const quote=title=>/^"/.test(title)?title.replace(/"([^"]*)"/,'\u201C$1\u201D'):'\u201C'+title+'\u201D';
  const vestFor=name=>name==='Priest'?{role:'P',vest:'chasuble',colour:GREEN}:name==='Deacon'?{role:'D',vest:'dalmatic',colour:GREEN}
    :name==='Lector'?{role:'L',vest:'lay'}:{role:'S',vest:'alb'};
  // Objects shaped as the figures expect to hold them (see PeopleModels.HELD).
  const held={cross:S=>P.procCross(S,1.9),cand1:S=>P.candle(S,.3),cand2:S=>P.candle(S,.3),gospels:P.gospels,missal:P.missal,
    chalice:P.chalice,thurible:S=>P.thuribleHang(S,false,.28)};

  // ---------- the sanctuary used by "Set up the church" and "Before Mass" ----------
  function sanctuary(S,front){
    PracticeStage.church(S,{wall:-2.7});
    const put=(g,x,z,turn=0)=>{g.position.set(x,0,z);g.rotation.y=turn;return g;};
    const altar=put(F.altar(S),.3,.05),ambo=put(F.ambo(S),-1.55,.2,.12),chair=put(F.chair(S),-1.5,-1.75),
      missalStand=put(F.table(S,.5),-.8,-1.7),stand=put(F.crossStand(S),.2,-1.65),credence=put(F.table(S,1.15),1.4,-1.7);
    altar.userData.candles=[-.72,1.32].map(x=>{const k=P.candle(S,.24);k.position.set(x,.99,-.1);S.scene.add(k);return k;});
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
        slot:id=>id==='procCross'?{at:V(-1.62,0,2.05)}:{at:V(-.95+next('sacristy',[-.32,.05,.36]),.88,2.05),tilt:0}};
      places.giftTable={name:'Gifts table (in the nave)',model:gifts,label:V(1.05,.45,2.4),slot:()=>({at:V(1.05+next('gifts',[-.2,.2]),.86,2.05),tilt:0})};
    }
    places.chair.extra=missalStand;
    return places;
  }

  // ---------- MG01: Know your church ----------
  const church={
    how:['Read what to find.','Tap a numbered marker to fly in for a closer look.','Tap \u201CYes, this is it\u201D when you have found it.'],
    note:'This is the church of the simulator, so what you learn here is what you will see there.',
    hints:true,
    usesChurch:true,
    start(c){
      const S=c.S,altar=world([500,170]);
      // Only what stands in or near the sanctuary; the entrance is too far away to share one view.
      const entries=buildSearchIndex([]).filter(e=>{const t=searchTarget(e);return t&&t.position.distanceTo(altar)<10.5;});
      const targets=practiceChurchRound(entries,c.seed,c.rules.count,c.met),spots=[];
      if(!targets.length){c.task('Nothing to find in this view of the church.');c.dock([{text:'Other games',kind:'primary',act:c.leave}]);return {};}
      const candidates=entries.filter(e=>targets.some(t=>t.id===e.id));
      const at=e=>searchTarget(e).position.clone();
      const box=new THREE.Box3();for(const e of candidates)box.expandByPoint(at(e));
      const size=box.getSize(S.V()),centre=box.getCenter(S.V());
      const wide={at:[centre.x,1.2,centre.z+.4],dir:[0,.62,1],w:size.x+2.4,h:Math.max(4,size.z*.55+3),d:1};
      let index=0,misses=0,missed=false,looking=null,asking=false;
      S.view(wide,1);
      const details=[];
      function overview(quick){
        looking=null;S.view(wide,quick?1:900);
        for(const s of spots)s.el.hidden=false,s.off=false;
        c.progress(index,targets.length);asking=true;ask();c.dock([]);
      }
      // With hints: the name and what it looks like. Without: only the description.
      function ask(){
        const t=targets[index],name=inline(t.name);
        if(looking)c.task('Is this the '+(c.hints?name:'right place')+'?',t.clue);
        else if(c.hints)c.task('Find the '+name+'.',t.clue);
        else c.task('Find: '+t.clue,'Tap a number to look closer.');
      }
      function look(entry){
        looking=entry;c.cue('tick');c.say('');
        const p=at(entry),close=entry.kind==='object';
        S.view({at:[p.x,close?p.y+.1:Math.max(.9,p.y+.8),p.z],dir:[.35,.6,1],w:close?1.7:3.4,h:close?1.6:3,d:.3},1100);
        for(const s of spots)s.off=true;
        ask();
        c.dock([{text:'Yes, this is it',kind:'primary',act:()=>answer(entry)},{text:'Keep looking',act:()=>overview()}]);
      }
      function answer(entry){
        const t=targets[index];
        if(entry.id!==t.id){
          misses++;missed=true;c.cue('bad');c.say('Not this one. This is the '+inline(entry.name)+'.','bad');
          overview();return;
        }
        c.met.push(t.key);asking=false;c.cue('ok');c.say('Yes! '+t.name+'. '+t.clue+cite(t.ref),'ok');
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
      return {hints(){if(asking)ask();},update(){for(const s of spots)s.el.classList.toggle('off',!!s.off);}};
    }
  };

  // ---------- MG02: Set up the church ----------
  const setup={
    how:['An object appears in front of you.','Tap the place in the church where it belongs before Mass.','Not needed today? Tap \u201CLeave in the cupboard\u201D.'],
    note:'Look at the line about today\u2019s Mass. It decides some of the answers.',
    option:scenarioOption(['weekday','sunday','incense','lector'],'sunday'),
    start(c){
      const S=c.S,items=practiceSacristyCards(c.option,c.seed),places=sanctuary(S,true),brief=practiceScenarioBrief(c.option);
      S.view({at:[-.05,.4,1.05],dir:[0,.95,1],w:4.35,h:6.1,d:.6},1);
      const placements={},spots={};
      let index=0,item=null,show=null,busy=false;
      for(const [id,p] of Object.entries(places)){
        // At a higher level the names come only with the answer.
        spots[id]=S.spot(p.label,c.rules.blind?'?':p.name,()=>choose(id),{kind:'place',...(c.rules.blind?{aria:p.name}:{})});
        S.tap(p.model,()=>choose(id));if(p.extra)S.tap(p.extra,()=>choose(id));
      }
      function deal(){
        const card=items[index];busy=false;
        c.progress(index,items.length);
        for(const s of Object.values(spots)){s.mark('right',false).mark('wrong',false);if(c.rules.blind)s.say('?');}
        item=PracticeStage.item(S,P[card.id==='gospelsAltar'?'gospels':card.id==='altarCross'?'procCross':card.id==='procCandles'?'procCandles':card.id](S));
        const tall=/Cross/.test(card.id),room=S.size.h-S.free.t-S.free.b;
        show=PracticeStage.present(S,item,.5,tall?.78:.8,Math.min(tall?170:108,room*(tall?.36:.23)));
        c.task('Where '+(card.id==='ciborium'||card.id==='procCandles'?'do':'does')+' '+shortName(card)+' go?','Today: '+brief);
        c.dock([{text:'Leave in the cupboard',act:()=>choose('cupboard'),icon:'sacristy'}]);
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
        busy=true;show.stop();
        const card=items[index];placements[card.id]=id;
        const ok=practiceSacristyResult([card],placements).correct===1,goal=card.needed?ok?id:card.places[0]:'cupboard';
        const where=goal==='cupboard'?'in the cupboard':'at the '+placeName(goal);
        c.cue(ok?'ok':'bad');
        if(c.rules.blind)for(const place of [id,goal])spots[place]?.say(places[place].name);
        if(spots[id])spots[id].mark(ok?'right':'wrong');
        if(goal==='cupboard'){
          const {at}=S.inFront(.5,1.3,50);
          S.fly(item,{at,scale:.02,lift:0},500,()=>{item.visible=false;});
        }else{
          if(!ok)spots[goal].mark('right');
          S.fly(item,{...places[goal].slot(card.id),scale:1},750,()=>{if(ok)S.burst(item.position.clone().add(S.V(0,.2,0)),undefined,12);});
        }
        const why=card.reason||(!card.needed?'It is not used at this Mass.':'');
        c.say((ok?'Yes, ':'No, it belongs ')+where+'. '+why+cite(card.ref),ok?'ok':'bad');
        index++;c.progress(index,items.length);
        const go=()=>{c.say('');if(index===items.length)c.finish(result());else deal();};
        if(ok)c.later(why?2100:1150,go);else c.next(go);
      }
      deal();
      return {update(dt){if(show&&!busy)show.frame(dt);}};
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
    option:scenarioOption(['weekday','sunday','incense','lector'],'sunday'),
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
        c.dock(c.rules.bare?[]:[{text:'Hint',act:()=>{first=false;hint();}}]);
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
          c.say('Yes.'+cite(rank.ref),'ok');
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
      const S=c.S,questions=practiceSequenceRound(c.option,c.seed,c.rules),options=practiceOptions(c.option);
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
          c.dock(q.options.map(o=>({text:o.title,id:o.id,act:()=>judge(q,o.id)})),{columns:2});
        }else{
          const chosen=[];
          moment(+q.initialOrder[0],index===0);
          c.task('Tap these four in the order they happen.',q.partLabel.replace(/->/g,'then'));
          const paint=()=>{for(const b of buttons){const i=chosen.indexOf(b.dataset.id);b.dataset.order=i<0?'':i+1;b.classList.toggle('chosen',i>=0);b.setAttribute('aria-pressed',String(i>=0));}};
          const buttons=c.dock(q.initialOrder.map(id=>({text:q.items.find(i=>i.id===id).title,id,act:()=>{
            const i=chosen.indexOf(id);c.cue('tick');
            if(i>=0)chosen.splice(i,1);else{chosen.push(id);moment(+id);}
            paint();if(chosen.length===4)c.later(350,()=>{if(chosen.length===4)judge(q,chosen);});
          }})),{columns:2});
        }
      }
      // Quick taps can ask for the same question to be judged more than once: only the first counts.
      function judge(q,answer){
        if(q!==questions[index])return;
        const r=practiceSequenceAnswer(q,answer);
        answers.push(r);c.cue(r.correct?'ok':'bad');
        c.say((r.correct?'Yes. ':'Not quite. ')+r.text.replace(/ -> /g,', then ')+cite(r.ref),r.correct?'ok':'bad');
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
    how:['Turn the pages and tap the text you are asked for. A ribbon marks it.','Remember which colour marks what!','Then, when a text is called for, tap the ribbon that opens the book there.'],
    option:{label:'Whose book?',value:'P',values:[['P','Priest, Sunday'],['P_WEEKDAY','Priest, weekday'],['D','Deacon'],['PEW','People']]},
    start(c){
      const S=c.S,round=practiceBookRound(c.option,c.seed,c.rules.ribbons),COUNT=round.targets.length,leaves=[];
      round.pages.forEach(p=>{for(let i=0;i<p.sections.length;i+=ROWS)leaves.push({part:p.part,sections:p.sections.slice(i,i+ROWS)});});
      const pageOf=key=>leaves.findIndex(l=>l.sections.some(s=>s.key===key));
      const table=S.box(S.scene,9,.1,6,S.mat('#7a5232','wood'),0,-.14,0),book=S.group();
      table.receiveShadow=true;
      S.box(book,PAGE_W*2+.12,.05,PAGE_H+.12,S.mat('#8c2620','cloth'),0,-.06,0);
      for(const s of [-1,1])S.box(book,PAGE_W,.07,PAGE_H,S.mat('#efe4c8'),s*PAGE_W/2,-.005,0);
      const wrap=(g,text,x,y,w,line,max)=>{
        const words=String(text).split(/\s+/),lines=[''];
        for(const word of words){const l=lines[lines.length-1],t=l?l+' '+word:word;if(g.measureText(t).width>w&&l)lines.push(word);else lines[lines.length-1]=t;}
        lines.slice(0,max).forEach((l,i)=>g.fillText(i===max-1&&lines.length>max?l.replace(/\W*$/,'')+'\u2026':l,x,y+i*line));return Math.min(max,lines.length);
      };
      const W=640,H=Math.round(W*PAGE_H/PAGE_W),TOP=118,ROW=(H-TOP-34)/ROWS;
      function drawPage(g,w,h,n,found=null){
        g.fillStyle='#fdf6e4';g.fillRect(0,0,w,h);
        const leaf=leaves[n];if(!leaf)return;
        g.fillStyle='#8c2620';g.font='600 30px Georgia, serif';g.textAlign='center';g.fillText(leaf.part,w/2,58);
        g.fillRect(w*.18,78,w*.64,3);g.fillStyle='#8a7a5c';g.font='22px Georgia, serif';g.fillText(n+1,w/2,h-14);
        g.textAlign='left';
        leaf.sections.forEach((s,i)=>{
          const y=TOP+i*ROW;
          if(s.key===found){g.fillStyle='#ffe9a8';g.fillRect(20,y-6,w-40,ROW-8);}
          g.fillStyle='#2c2118';g.font='bold 36px Georgia, serif';
          const n=wrap(g,s.title,40,y+34,w-90,38,2);
          g.fillStyle='#6b5d49';g.font='italic 25px Georgia, serif';
          wrap(g,(s.lines[0]||'').replace(/[\u266A]/g,'').trim(),40,y+34+n*36,w-90,29,Math.max(1,3-n));
          if(i<leaf.sections.length-1){g.fillStyle='#dccfae';g.fillRect(40,y+ROW-10,w-80,2);}
        });
      }
      function drawPlate(g,w,h){
        g.fillStyle='#fdf6e4';g.fillRect(0,0,w,h);g.strokeStyle='#c79a3a';g.lineWidth=8;g.strokeRect(40,40,w-80,h-80);
        g.fillStyle='#8c2620';g.fillRect(w/2-14,h*.24,28,h*.46);g.fillRect(w/2-110,h*.36,220,28);
      }
      const plate=S.ownMat({map:S.picture(W,H,drawPlate)});
      const pageTex=S.picture(W,H,(g,w,h,n=0,f)=>drawPage(g,w,h,n,f)),turnTex=S.picture(W,H,(g,w,h,n=0,f)=>drawPage(g,w,h,n,f));
      S.part(book,new THREE.PlaneGeometry(PAGE_W,PAGE_H),plate,-PAGE_W/2,.034,0,-Math.PI/2);
      const page=S.part(book,new THREE.PlaneGeometry(PAGE_W,PAGE_H),S.ownMat({map:pageTex}),PAGE_W/2,.034,0,-Math.PI/2);
      const leafTurn=S.group(book,0,.038,0);leafTurn.visible=false;
      S.part(leafTurn,new THREE.PlaneGeometry(PAGE_W,PAGE_H),S.ownMat({map:turnTex}),PAGE_W/2,0,0,-Math.PI/2);
      S.part(leafTurn,new THREE.PlaneGeometry(PAGE_W,PAGE_H),plate,PAGE_W/2,-.002,0,Math.PI/2);
      S.view({at:[PAGE_W*.44,0,.1],dir:[0,2.3,1],w:PAGE_W*1.1,h:PAGE_H*1.17,d:.08},1);
      S.orbit.on=false;
      const ribbons={};
      for(const [i,t] of round.targets.entries()){
        const g=S.group(book),m=S.mat(t.ribbon.hex,'cloth');
        S.box(g,.07,.006,.09,m,0,0,-.02);S.box(g,.07,.006,.17,m,0,-.04,.1,.45);
        g.visible=false;g.position.set(.2+i*Math.min(.2,.7/(COUNT-1)),.045,PAGE_H/2-.02);ribbons[t.id]=g;
      }
      let at=0,phase='place',index=0,miss=false,misses=0,turning=false,ghosts=[];
      const order=round.targets.slice(),finds=round.targets.slice().sort((a,b)=>(a.key*7919)%31-(b.key*7919)%31),placed={},results=[];
      const flat=()=>{for(const t of round.targets)ribbons[t.id].visible=!!placed[t.id];};
      function labels(){
        for(const g of ghosts)g.remove();ghosts=[];
        if(phase!=='place')return;
        leaves[at].sections.forEach((s,i)=>{
          const p=S.V(PAGE_W/2,.05,(TOP+(i+.45)*ROW)/H*PAGE_H-PAGE_H/2);
          ghosts.push(S.spot(p,s.title,()=>tapRow(i),{kind:'ghost'}));
        });
      }
      function show(n,found,then){
        n=Math.max(0,Math.min(leaves.length-1,n));
        if(n===at||turning){pageTex.redraw(at,found);then&&then();return;}
        turning=true;c.cue('tick');
        const forward=n>at,old=at;at=n;for(const g of ghosts)g.remove();ghosts=[];
        turnTex.redraw(forward?old:n,forward?undefined:found);
        if(forward)pageTex.redraw(n,found);
        leafTurn.visible=true;
        S.tween(420,k=>{leafTurn.rotation.z=(forward?k:1-k)*Math.PI;},()=>{
          leafTurn.visible=false;turning=false;pageTex.redraw(n,found);labels();dock();then&&then();
        });
      }
      function dock(){
        if(phase!=='place')return;
        c.dock([{text:'\u25C0 Back',act:()=>show(at-1),disabled:at===0},{text:'Next page \u25B6',kind:'primary',act:()=>show(at+1),disabled:at===leaves.length-1}],{columns:2});
      }
      function ask(){
        miss=false;misses=0;c.progress(index,COUNT*2);
        const t=order[index];
        c.task('Find '+quote(t.title)+' and tap it.','It is in the '+t.part+'. Your '+t.ribbon.name.toLowerCase()+' will mark it.');
        pageTex.redraw(at);labels();dock();
      }
      function tapRow(i){
        const s=leaves[at].sections[i],t=order[index];
        if(phase!=='place'||turning||!s||!t||placed[t.id])return;
        if(s.key!==t.key){
          miss=true;misses++;c.cue('bad');
          const goal=pageOf(t.key);
          c.say('That is '+quote(s.title)+'. '+(goal===at?'Look on this page.':goal>at?'Look further on in the book.':'Look nearer the front.'),'bad');return;
        }
        c.cue('ok');placed[t.id]=t.key;results.push({correct:!miss,text:t.ribbon.name+' marks '+t.title,ref:t.ref});
        const r=ribbons[t.id],goal=r.position.clone();r.visible=true;r.position.y=.8;r.position.z+=.5;
        S.tween(480,k=>{r.position.lerp(goal,Math.max(.04,k));},()=>{r.position.copy(goal);S.burst(goal,t.ribbon.hex,12);});
        pageTex.redraw(at,t.key);c.say(t.ribbon.name+' placed. Remember it!','ok');
        index++;c.progress(index,COUNT*2);
        c.later(1300,()=>{c.say('');if(index<order.length)ask();else{phase='find';recall();}});
      }
      function recall(){
        const t=finds[index-COUNT];labels();
        c.progress(index,COUNT*2);
        c.task('Which ribbon marks '+quote(t.title)+'?','Tap it to open the book there.');
        let open=true;
        c.dock(round.targets.map(r=>({text:r.ribbon.name.replace(' ribbon',''),colour:r.ribbon.hex,act:()=>{
          if(!open||turning)return;
          open=false;
          const ok=practiceBookFindAnswer(t,r.key).correct;
          results.push({correct:ok,text:t.title+': '+t.ribbon.name.toLowerCase(),ref:t.ref});
          show(pageOf(r.key),r.key,()=>{
            c.cue(ok?'ok':'bad');
            c.say(ok?'Yes, there it is.':'That ribbon marks '+quote(r.title)+'. It was the '+t.ribbon.name.toLowerCase()+'.',ok?'ok':'bad');
            index++;c.progress(index,COUNT*2);
            const go=()=>{c.say('');if(index<COUNT*2)recall();else c.finish({correct:results.filter(x=>x.correct).length,total:results.length,details:results});};
            if(ok)c.later(1300,go);else c.next(go);
          });
        }})),{columns:COUNT>4?3:2});
      }
      S.tap(page,()=>{});
      ask();flat();
      return {
        tap(hit){if(hit&&hit.object===page){tapRow(Math.floor(((1-hit.hit.uv.y)*H-TOP)/ROW));return true;}return false;},
        swipe(dx,dy){if(phase==='place'&&Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)){show(at+(dx<0?1:-1));return true;}return false;},
        key(k){if(phase!=='place')return false;if(k==='ArrowRight')show(at+1);else if(k==='ArrowLeft')show(at-1);else return false;return true;}
      };
    }
  };

  // ---------- MG06: Before Mass begins ----------
  const inspect={
    how:['Look around the sanctuary. Mass is about to begin.','Tap whatever is wrong: out of place, or missing.','Nothing wrong? Tap \u201CAll correct\u201D.'],
    note:'Drag to look from the side. Some scenes are perfectly fine.',
    start(c){
      const S=c.S,more=!!c.rules.more,scenes=practiceInspectionRound(c.seed,c.rules),places=sanctuary(S,false),answers=[];
      const wide={at:[-.05,.55,-.65],dir:[0,.72,1],w:4.35,h:3.9,d:.6};
      S.view(wide,1);
      if(more)places.crossStand.label.set(.2,2.02,-1.65);else delete places.crossStand;
      const cross=P.procCross(S,1.8);cross.position.set(.2,.1,-1.65);S.scene.add(cross);
      const cruets=P.cruets(S);cruets.position.set(1.72,.875,-1.7);S.scene.add(cruets);
      const books={};for(const id of ['lectionary','missal','chalice','gospels']){books[id]=PracticeStage.item(S,P[id](S));books[id].visible=false;}
      const homes={chalice:'credence',lectionary:'ambo',missal:'chair'};
      if(more)S.tap(cross,()=>choose('crossStand'));
      const slot=(id,place)=>{
        if(place==='credence')return {at:S.V(1.25,.86,-1.68),tilt:0};
        if(place==='altar')return {at:S.V(id==='gospels'?0:.55,1,.12),tilt:0};
        if(place==='chair'&&id==='lectionary')return {at:S.V(-1.5,.57,-1.68),tilt:0};
        if(place==='ambo'&&id==='missal')return {at:S.V(-1.55,1.24,.24),tilt:.32,turn:.3};
        return places[place].slot(id);
      };
      const cloth=places.altar.model.userData.cloth;
      const spots={};
      for(const [id,p] of Object.entries(places)){spots[id]=S.spot(p.label,p.name,()=>choose(id),{kind:'place'});S.tap(p.model,()=>choose(id));if(p.extra)S.tap(p.extra,()=>choose(id));}
      for(const id of ['lectionary','missal','chalice'])S.tap(books[id],()=>choose(books[id].userData.place));
      S.tap(books.gospels,()=>choose('altar'));
      // The empty place counts as well as the misplaced object: both show that you saw it.
      const right={chalice:['altar','credence'],lectionary:['chair','ambo'],missal:['ambo','chair'],missingBook:['ambo'],cloth:['altar'],cross:['crossStand'],candles:['altar'],cruets:['credence'],ready:['nothing']};
      // What can be missing altogether, and how high it comes in from.
      const absent={cross:[cross],candles:places.altar.model.userData.candles,cruets:[cruets]},rest=new Map(Object.values(absent).flat().map(o=>[o,o.position.y]));
      let index=0,open=false;
      function lay(id,place){
        const b=books[id],s=slot(id,place);b.userData.place=place;b.visible=true;b.scale.setScalar(1);b.position.copy(s.at);b.rotation.set(0,s.turn||0,0);b.userData.tilt.rotation.x=s.tilt||0;
      }
      function scene(){
        const q=scenes[index];open=true;c.progress(index,scenes.length);c.say('');
        for(const s of Object.values(spots))s.mark('right',false).mark('wrong',false).mark('off',false);
        for(const id of ['lectionary','missal','chalice'])if(q.props[id])lay(id,q.props[id]);else books[id].visible=false;
        if(q.gospels)lay('gospels','altar');else books.gospels.visible=false;
        cloth.visible=q.cloth;cloth.position.y=0;cloth.scale.setScalar(1);
        for(const [id,list] of Object.entries(absent))for(const o of list){o.visible=q[id];o.position.y=rest.get(o);}
        S.view(wide,700);
        c.task('Is everything ready for Mass?',(more?'Today nothing is carried in, and nobody brings up the gifts. ':'')+'Tap what is wrong, or \u201CAll correct\u201D.');
        c.dock([...(c.rules.bare?[]:[{text:'Hint',act:()=>{c.cue('tick');c.say(q.hint,'hint');}}]),{text:'All correct',kind:'primary',icon:'check',act:()=>choose('nothing')}]);
      }
      function choose(place){
        if(!open)return;
        open=false;
        const q=scenes[index],ok=right[q.fault].includes(place),r=practiceInspectionAnswer(q,ok?practiceInspectionAnswer(q,'').target:'');
        answers.push({correct:ok,text:r.text,ref:r.ref});c.cue(ok?'ok':'bad');
        c.say((ok?'Yes. ':q.fault==='ready'?'Nothing was wrong. ':'Look: ')+(q.fault==='ready'?'Books, chalice'+(more?', cross, candles, cruets':'')+' and altar cloth were all in place.':r.text)+cite(r.ref),ok?'ok':'bad');
        c.task(ok?'Well spotted!':'Here it is.','');
        for(const s of Object.values(spots))s.mark('off');
        if(q.fault!=='ready'){
          const home=q.fault==='missingBook'?'ambo':homes[q.fault],from=right[q.fault][0];
          const p=places[from].model.position;
          S.view({at:[p.x*.75,.95,p.z*.6],dir:[p.x*.12,.6,1],w:2.8,h:2.4,d:.6},900);
          c.later(950,()=>{
            if(absent[q.fault])for(const o of absent[q.fault]){o.visible=true;S.tween(650,k=>{o.position.y=rest.get(o)+(1-k)*.8;});}
            else if(q.fault==='cloth'){cloth.visible=true;S.tween(650,k=>{cloth.position.y=(1-k)*.8;});}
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
      return {};
    }
  };

  // ---------- MG08: After Mass ----------
  const packAway={
    how:['Mass is over. One job at a time comes up.','Do it, leave it because it was not used today, or never do it at all.','Some jobs would be wrong at any Mass. Watch for them!'],
    option:scenarioOption(['weekday','sunday','incense'],'sunday'),
    start(c){
      const S=c.S,items=practicePackAwayRound(c.option,c.seed,c.rules.jobs),choices={},brief=practiceScenarioBrief(c.option);
      PracticeStage.church(S,{wall:-1.5,step:false,windows:false});
      const table=F.vesting(S);table.position.set(0,0,0);table.scale.x=1.25;
      const cupboard=F.cupboard(S);cupboard.position.set(-1.35,0,-.95);cupboard.rotation.y=.3;
      const lit=P.vestments(S);lit.position.set(1.35,.75,-1.2);S.scene.add(lit);
      S.view({at:[0,1.18,0],dir:[0,.3,1],w:2.1,h:1.7,d:.6},1);
      const models={dustCover:'dustCover',cruets:'cruets',vessels:'vessels',booksBack:'booksPile',procBack:'procSet',aspersoryBack:'aspersory',candlesOut:'snuffer',
        lampOut:'lamp',charcoalBin:'coalBin',pourAway:'pourAway',vestments:'vestments',linens:'linens',thuribleOut:'ashes',hostsAway:'toTabernacle',giftTable:'giftTable'};
      const names={do:'Do it',skip:'Not used today',refuse:'Never do this'};
      const mark=S.group();for(const r of [-1,1])S.box(mark,.13,1.05,.05,S.ownMat({color:'#e2392b'}),0,0,0,0,0,r*Math.PI/4);
      mark.visible=false;
      let index=0,item=null,open=false,shelf=0;
      function deal(){
        const job=items[index];open=true;c.progress(index,items.length);c.say('');mark.visible=false;
        item=PracticeStage.item(S,P[models[job.id]](S));
        const big=.82/item.userData.big;
        item.userData.tilt.rotation.x=item.userData.lean?.5:0;
        item.position.set(1.8,.9,.05);item.scale.setScalar(big*.3);
        S.fly(item,{at:S.V(0,.9+(item.userData.lean?.12:0),.05),scale:big},520);
        c.task(job.name+'?','Today: '+brief);
        c.dock(PRACTICE_PACK_BINS.map(([id])=>({text:names[id],id,kind:id,act:()=>choose(id)})),{columns:3});
      }
      function choose(id){
        if(!open)return;
        open=false;
        const job=items[index],ok=id===job.expected,thing=item;choices[job.id]=id;
        c.cue(ok?'ok':'bad');
        const why=job.reason||(job.expected==='skip'?ok?'It was not used at this Mass.':'':job.expected==='do'?'This is part of tidying up after Mass.':'');
        c.say((ok?'Yes. ':'No: '+names[job.expected].toLowerCase()+'. ')+why+cite(job.ref),ok?'ok':'bad');
        if(job.expected==='refuse'){
          mark.visible=true;mark.position.set(0,1.3,.6);mark.scale.setScalar(.01);S.tween(260,k=>mark.scale.setScalar(.01+k*.75));S.shake(thing);
        }else c.later(ok?450:900,()=>{
          if(job.expected==='do'){
            const i=shelf++,at=S.V(-1.65+(i%3)*.28,.62+Math.floor(i/3)%2*.54,-.72);
            S.fly(thing,{at,scale:.24/thing.userData.big},700,()=>S.burst(at,undefined,8));
          }else S.fly(thing,{at:S.V(2.4,.9,.2),scale:thing.scale.x*.6,lift:.1},550,()=>{thing.visible=false;});
        });
        index++;c.progress(index,items.length);
        const go=()=>{
          if(job.expected==='refuse')thing.visible=false;
          if(index===items.length)c.finish(practicePackAwayResult(items,choices));else deal();
        };
        if(ok&&job.expected!=='refuse')c.later(1700,go);else c.next(go);
      }
      deal();
      return {update(){if(item&&open)item.rotation.y=Math.sin(S.clock*1.2)*.4;}};
    }
  };

  // ---------- MG10: Swing the thurible ----------
  const thurible={
    how:['A ring closes on the left, in the centre or on the right.','When it turns green, swing that way: tap the ring, swipe, or use the buttons.','A steady rhythm scores best.'],
    caution:CALM_NOTE,note:CALM_NOTE+' It is not a guide to how incense is used at Mass.',option:paceOption(),
    start(c){
      const S=c.S,dirs=['left','centre','right'],hard=c.option==='standard',still=c.option==='assisted';
      let hand=practiceHandsOn('MG10',c.option,c.seed,c.rules);
      PracticeStage.church(S,{wall:-2.7});S.dusk();
      const altar=F.altar(S);altar.position.z=-1.5;
      for(const x of [-.75,.75]){const k=P.candle(S,.3,true,true);k.position.set(x,.99,-1.55);S.scene.add(k);flames(k);}
      const ambo=F.ambo(S);ambo.position.set(-1.75,0,-1.2);ambo.rotation.y=.25;
      const gospels=P.gospels(S);gospels.position.set(-1.72,1.15,-1.16);gospels.rotation.set(.32,.25,0);S.scene.add(gospels);
      const paschal=paschalCandle(S,1.35);paschal.position.set(1.7,0,-1.2);S.scene.add(paschal);flames(paschal);
      function flames(o){(flames.all=flames.all||[]).push(o.userData.flame);}
      const lamps=flames.all.slice();flames.all=null;
      const spots={left:S.V(-1.45,1.42,-.75),centre:S.V(0,1.42,-.75),right:S.V(1.45,1.42,-.75)};
      const goal=S.group(),fixed=S.ownMat({color:WAIT,transparent:true,opacity:.95}),moving=S.ownMat({color:WAIT,transparent:true,opacity:.95});
      S.ring(goal,.34,.034,fixed,0,0,0);const closing=S.ring(goal,.34,.024,moving,0,0,.01);
      const disc=S.part(goal,new THREE.CircleGeometry(.33,32),S.ownMat({color:GO,transparent:true,opacity:.0,depthWrite:false}),0,0,-.01);
      const pads=dirs.map(d=>{const m=S.part(S.scene,new THREE.PlaneGeometry(1.4,2.4),S.ownMat({transparent:true,opacity:0,depthWrite:false}),spots[d].x,1.35,-.7);S.tap(m,()=>swing(d));return m;});
      const pivot=S.group(S.scene,0,2.28,.55),censer=P.thuribleHang(S,false,.78);pivot.add(censer);
      const fist=PracticeStage.hand(S,1,'');fist.position.set(.03,2.33,.62);fist.rotation.set(-.75,.75,0);
      S.view({at:[0,1.42,-.2],dir:[0,.13,1],w:4.3,h:2.45,d:.8},1);
      let rest=0,swingAt=null,puffAt=0,over=false;
      const limit=hard?.2:.28;
      const task=()=>{
        c.progress(hand.index,hand.goals);
        c.task(still?'Swing towards the ring.':'Swing when the ring turns green.','');
      };
      function swing(dir){
        if(over||rest>0||hand.done)return;
        const before=hand;hand=practiceHandsOnAction(still?{...hand,phase:.5}:hand,dir);
        const s=hand.lastSwing;c.cue(s.quality==='perfect'||s.quality==='good'?'thurible':'bad');
        c.say(hand.message,s.quality==='perfect'||s.quality==='good'?'ok':'bad');
        swingAt={dir,at:0,ok:s.timing&&s.direction};rest=still?.7:.55;
        if(swingAt.ok)S.burst(spots[before.pattern[before.index]],s.quality==='perfect'?'#7dffb4':undefined,s.quality==='perfect'?22:12);
        else goal.visible=false;
        c.progress(hand.index,hand.goals);
        if(hand.done){over=true;c.dock([]);c.later(1100,()=>c.finish(practiceHandsOnResult(hand)));}
      }
      c.dock([{text:'\u25C0 Left',act:()=>swing('left')},{text:'\u25B2 Centre',act:()=>swing('centre')},{text:'Right \u25B6',act:()=>swing('right')}],{columns:3});
      task();
      return {
        update(dt){
          for(const f of lamps)f.userData.flicker(S.clock);
          if(rest>0){rest-=dt;if(rest<=0&&!hand.done){hand={...hand,elapsed:0,phase:0};goal.visible=true;}}
          else if(!over)hand=practiceHandsOnTick(hand,dt);
          const dir=hand.pattern[Math.min(hand.goals-1,hand.index)];
          if(rest<=0){
            const gap=still?0:Math.abs(hand.phase-.5),green=gap<=limit;
            goal.position.copy(spots[dir]);closing.scale.setScalar(1+gap*2.6);
            const colour=S.tint(green?GO:WAIT);fixed.color.copy(colour);moving.color.copy(colour);disc.material.opacity=green?.22:0;
          }else if(swingAt&&!swingAt.ok)goal.visible=false;
          let rx=Math.sin(S.clock*1.6)*.05,rz=Math.sin(S.clock*1.1)*.04;
          if(swingAt){
            swingAt.at+=dt/(still?.9:.75);const k=Math.sin(Math.min(1,swingAt.at)*Math.PI);
            rx+=.95*k;rz+=(swingAt.dir==='left'?-1:swingAt.dir==='right'?1:0)*.85*k;
            if(swingAt.at>=1)swingAt=null;
          }
          pivot.rotation.set(rx,0,rz);
          if(S.clock-puffAt>(swingAt?.045:.13)){puffAt=S.clock;S.puff(censer.userData.bowl.getWorldPosition(S.V()).add(S.V(0,.2,0)),S.V(0,.5,-.2));}
        },
        swipe(dx,dy){
          if(Math.hypot(dx,dy)<26)return false;
          swing(Math.abs(dx)<Math.abs(dy)*.6?'centre':dx<0?'left':'right');return true;
        },
        key(k){
          const d={ArrowLeft:'left',a:'left',ArrowUp:'centre',w:'centre',' ':'centre',ArrowRight:'right',d:'right'}[k];
          if(d)swing(d);return !!d;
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
    caution:CALM_NOTE,note:CALM_NOTE+' The order here runs from easy to hard. It is not a rule for lighting the candles at church.',option:paceOption(),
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
    how:['Press and hold: the coal glows brighter and the marker climbs.','Let go when the marker is in the green.','Light all the coals.'],
    caution:CALM_NOTE,note:CALM_NOTE,option:paceOption(),
    start(c){
      const S=c.S,still=c.option==='assisted';
      let hand=practiceHandsOn('MG12',c.option,c.seed,c.rules),over=false;
      PracticeStage.church(S,{wall:-3.2,step:false});S.dusk();
      const altar=F.table(S,2.6);altar.position.set(0,0,0);
      const bowl=S.group(S.scene,0,.87,.02),gold=S.mat(GOLD,'gold');
      S.lathe(bowl,[[0,0],[.17,0],[.15,.03],[.06,.07],[.07,.1],[.3,.2],[.36,.34],[.38,.36],[.34,.35],[.27,.22],[0,.17]],gold);
      S.part(bowl,new THREE.CircleGeometry(.29,32),S.mat('#cdb994'),0,.235,0,-Math.PI/2);
      S.ring(bowl,.365,.016,gold,0,.355,0,Math.PI/2);
      const many={3:[[-.17,-.05],[0,.09],[.17,-.05]],4:[[-.12,-.08],[.12,-.08],[-.12,.12],[.12,.12]],5:[[-.17,-.09],[0,-.13],[.17,-.09],[-.11,.11],[.11,.11]]}[hand.goals];
      const coals=many.map(([x,z],i)=>{
        const m=S.ownMat({color:'#34302d',roughness:.95},false);m.emissive=S.tint('#ff5a1a');m.emissiveIntensity=0;
        const g=S.group(bowl,x,.29,z);
        S.part(g,new THREE.CylinderGeometry(.092,.098,.07,24),m);S.ring(g,.058,.012,m,0,.036,0,Math.PI/2);
        const glow=S.part(g,new THREE.SphereGeometry(.15,16,12),S.ownMat({color:'#ff7a2a',transparent:true,opacity:0,depthWrite:false,toneMapped:false}),0,.02,0);
        glow.castShadow=false;return {m,g,glow};
      });
      const light=new THREE.PointLight(S.tint('#ff7a2a'),0,3,1.6);light.position.set(0,1.55,.3);S.scene.add(light);
      // The gauge is an arch over the bowl: a marker climbs it from left to right.
      const gauge=S.group(S.scene,0,1.3,-.12),R=.62,arc=(from,to,r,colour)=>{
        const a=Math.PI*(1-to/100),l=Math.PI*(to-from)/100;return S.part(gauge,new THREE.TorusGeometry(R,r,10,48,l),S.ownMat({color:colour}),0,0,0,0,0,a);
      };
      arc(0,100,.03,'#efe5cf');let green=null;
      const bead=S.group(gauge);S.ball(bead,.062,S.ownMat({color:'#ffffff'}),0,0,.04);const core=S.ball(bead,.045,S.ownMat({color:'#ff8a2a'}),0,0,.075);
      S.view({at:[0,1.45,0],dir:[0,.42,1],w:1.75,h:1.45,d:.3},1);S.orbit.on=false;
      const ends=[S.spot(S.V(-R,1.17,-.1),'Dim',null,{kind:'tag'}),S.spot(S.V(R,1.17,-.1),'Too bright',null,{kind:'tag'})];
      function press(on){
        if(over||still||hand.done||hand.holding===on)return;
        const prev=hand;hand=practiceHandsOnAction(hand,on?'hold':'release');
        c.pressed(hand.holding);if(!on)judge(prev);
      }
      function judge(prev){
        if(hand.pulseSeq===prev.pulseSeq)return;
        const ok=hand.lastPulse.ok;c.cue(ok?'ok':'bad');c.say(hand.message,ok?'ok':'bad');
        c.pressed(false);
        if(ok){const p=coals[prev.index].g.getWorldPosition(S.V());S.burst(p,'#ff9a3c',24);for(let i=0;i<6;i++)S.puff(p,S.V(0,.6,0));ask();}
      }
      function ask(){
        c.progress(hand.index,hand.goals);
        if(green){gauge.remove(green);green=null;}
        if(hand.done){over=true;c.task('All '+{3:'three',4:'four',5:'five'}[hand.goals]+' coals are glowing.','');c.dock([]);c.later(1500,()=>c.finish(practiceHandsOnResult(hand)));return;}
        const g=hand.glows[hand.index];green=arc(g-hand.band,g+hand.band,.045,GO);
        c.task(still?'Bring the marker into the green, then tap \u201CLight it\u201D.':'Hold to glow. Let go in the green.','Coal '+(hand.index+1)+' of '+hand.goals);
        if(still)c.dock([{text:'Dimmer',act:()=>{hand=practiceHandsOnAction(hand,'less');}},
          {text:'Light it',kind:'primary',act:()=>{const prev=hand;hand=practiceHandsOnAction(hand,'release');if(hand.pulseSeq===prev.pulseSeq)c.say('Make it brighter first.','hint');judge(prev);}},
          {text:'Brighter',act:()=>{hand=practiceHandsOnAction(hand,'more');}}],{columns:3});
        else if(!hand.index)c.dock([{text:'Hold',kind:'primary hold',hold:press}],{columns:1});
      }
      ask();
      return {
        down(){press(true);return !still;},up(){press(false);},
        key(k,down){if(k!==' '&&k!=='Enter'||still)return false;press(down);return true;},keyUp:true,
        leave(){press(false);},
        update(dt){
          const prev=hand;if(!over)hand=practiceHandsOnTick(hand,dt);
          if(hand.pulseSeq!==prev.pulseSeq)judge(prev);
          const a=Math.PI*(1-hand.glow/100);bead.position.set(Math.cos(a)*R,Math.sin(a)*R,0);
          bead.scale.setScalar(hand.holding?1.2:1);
          let sum=0;
          coals.forEach((k,i)=>{
            const level=hand.lit.includes(i)?.8+Math.sin(S.clock*3+i)*.1:i===hand.index?hand.glow/100:0;
            sum+=level;k.m.emissiveIntensity=level*1.5;k.glow.material.opacity=level*.35;
            k.g.position.y=.29+(i===hand.index&&!over?Math.abs(Math.sin(S.clock*3))*.015:0);
          });
          light.intensity=sum*1.2;
          if(hand.lit.length&&Math.random()<.12*hand.lit.length)S.puff(coals[hand.lit[0]].g.getWorldPosition(S.V()),S.V(0,.45,0));
          if(hand.holding&&Math.random()<.3)S.bit(coals[hand.index].g.getWorldPosition(S.V()),S.V((Math.random()-.5)*.4,.7,(Math.random()-.5)*.4),{colour:'#ffb04a',life:.6,size:.012});
          for(const e of ends)e.mark('off',over);
        }
      };
    }
  };

  // ---------- MG13: At the altar ----------
  const altarGame={
    how:['You see the altar through the Priest\u2019s eyes.','Tap the thing you need next, then tap where it goes.','At the Lamb of God, tap or swipe the Host to break it.'],
    note:'A gentle practice of the order of things, not a rubric. It uses no real vessels and no consecrated bread.',
    option:{label:'Which part?',value:'full',values:[['full','Both parts'],['prep','Preparing the altar'],['fraction','Breaking the Host']]},
    start(c){
      const S=c.S,V=S.V;let state=practiceAltarRound(c.option);
      PracticeStage.church(S,{wall:-7,step:false});
      for(const side of [-1,1])for(let i=0;i<3;i++)S.box(S.scene,2.6,.9,.35,S.mat('#8a5a34','wood'),side*2,.45,-2.6-i*1.2);
      S.box(S.scene,1.9,.9,.86,S.mat('#e4dac6','stone'),0,.45,-.05);S.box(S.scene,1.98,.05,.94,S.mat('#ded5c0','cloth'),0,.975,-.05);
      for(const x of [-.82,.82]){const k=P.candle(S,.2);k.position.set(x,1,-.36);k.scale.setScalar(.85);S.scene.add(k);}
      const cross=P.altarCross(S);cross.position.set(0,1,-.4);cross.scale.setScalar(.6);cross.rotation.y=Math.PI;S.scene.add(cross);
      // The things wait on a side table in front of the player.
      S.box(S.scene,1.62,.04,.36,S.mat('#8a5a34','wood'),0,.86,.72);S.box(S.scene,1.66,.012,.38,S.mat('#cfe0d3','cloth'),0,.886,.72);
      const corporal=S.ownMat({roughness:.9,side:THREE.DoubleSide,map:S.picture(256,256,(g,w)=>{
        g.fillStyle='#fffdf7';g.fillRect(0,0,w,w);g.strokeStyle='#cfc4ab';g.lineWidth=4;g.strokeRect(6,6,w-12,w-12);
        g.lineWidth=2;for(const k of [85,171]){g.beginPath();g.moveTo(k,8);g.lineTo(k,248);g.moveTo(8,k);g.lineTo(248,k);g.stroke();}
        g.fillStyle='#a5322c';g.fillRect(122,190,12,40);g.fillRect(108,204,40,12);})},false);
      const make={
        corporal(){const g=S.group();g.userData.sheet=S.box(g,.52,.008,.5,corporal,0,0,0);g.scale.set(.34,2.2,.34);return g;},
        missal(){
          const g=S.group(),shut=P.missal(S),open=S.group(g);shut.scale.setScalar(.55);g.add(shut);open.visible=false;
          const pages=S.ownMat({roughness:.9,map:S.picture(256,192,(x,w,h)=>{x.fillStyle='#fdf6e4';x.fillRect(0,0,w,h);x.fillStyle='#cbb98f';x.fillRect(126,0,4,h);
            for(const b of [16,142]){x.fillStyle='#a5322c';x.fillRect(b,18,76,7);x.fillRect(b,96,68,6);x.fillStyle='#4a3f33';for(let r=0;r<10;r++)if(r!==4&&r!==5)x.fillRect(b,34+r*14,92-(r%3)*14,5);}})},false);
          open.rotation.x=.3;S.box(open,.44,.02,.32,S.mat('#6a4226','wood'),0,.05,0);S.box(open,.43,.016,.31,S.mat('#a5322c','cloth'),0,.066,0);S.box(open,.4,.02,.28,pages,0,.084,0);
          g.userData={open,shut};return g;
        },
        purificator(){const g=S.group();S.box(g,.1,.014,.26,S.mat('#fffdf7','cloth'),0,.007,0);S.box(g,.012,.004,.05,S.mat('#a5322c'),0,.016,.07);S.box(g,.05,.004,.012,S.mat('#a5322c'),0,.016,.07);return g;},
        vessels(){
          const g=S.group(),cup=P.cup(S,true),paten=P.paten(S,false);cup.scale.setScalar(.72);cup.position.set(.13,0,-.05);paten.position.set(-.09,0,.06);
          g.add(cup,paten);g.userData={cup,paten};return g;
        }
      };
      const names={corporal:'Corporal',missal:'Missal',purificator:'Purificator',vessels:'Paten and chalice'};
      const homes={corporal:V(0,1.006,.1),missal:V(-.52,1.0,.06),purificator:V(.45,1.0,.12),vessels:V(0,1.013,.08)};
      const {memory,blind}=c.rules,misses={at:-1,count:0},wait={corporal:-.58,missal:-.2,purificator:.14,vessels:.52},things={},labels={};
      // At the highest level the things on the side table stand in another order each time.
      if(blind){const places=shuffled(Object.values(wait),seededRandom(c.seed));Object.keys(wait).forEach((id,i)=>{wait[id]=places[i];});}
      for(const id of Object.keys(make)){
        const g=things[id]=make[id]();g.position.set(wait[id],.9,.72);S.tap(g,()=>act('select:'+id));
        labels[id]=S.spot(g,blind?'?':names[id],()=>act('select:'+id),{dy:id==='vessels'?.33:.12,kind:'place',...(blind?{aria:names[id]}:{})});
      }
      const zones={};
      for(const [id,x,z,r,label] of [['left',-.52,.06,.2,'Left'],['centre',0,.1,.24,'Centre'],['right',.45,.12,.15,'Right']]){
        const g=S.group(S.scene,x,1.02,z),m=S.ownMat({color:WAIT,transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false});
        S.part(g,new THREE.RingGeometry(r-.02,r,40),m,0,0,0,-Math.PI/2);S.part(g,new THREE.CircleGeometry(r,32),S.ownMat({color:WAIT,transparent:true,opacity:.18,depthWrite:false}),0,-.002,0,-Math.PI/2);
        S.tap(g,()=>act('zone:'+id));zones[id]={g,spot:S.spot(V(x,1.1,z),label,()=>act('zone:'+id),{kind:'place'})};
      }
      // The Host: two halves that part cleanly, and a small particle.
      const host=S.group(),bread=S.mat('#f3dfb2'),halves=[-1,1].map(side=>{
        const shape=new THREE.Shape();shape.absarc(0,0,.105,side<0?Math.PI/2:-Math.PI/2,side<0?Math.PI*1.5:Math.PI/2,false);shape.closePath();
        const g=S.group(host);S.part(g,new THREE.ExtrudeGeometry(shape,{depth:.01,bevelEnabled:false,curveSegments:20}),bread);S.tap(g,()=>gesture());return g;
      });
      const particle=S.part(S.scene,new THREE.DodecahedronGeometry(.018,0),bread);particle.visible=false;
      host.position.set(-.05,1.27,.3);host.rotation.x=-.5;host.visible=false;
      const ripple=S.ownMat({color:'#ffe9a8',transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false});
      const wave=S.part(S.scene,new THREE.RingGeometry(.02,.03,28),ripple,.13,1.235,.03,-Math.PI/2);
      const cupZone=S.ring(S.scene,.1,.008,S.ownMat({color:WAIT}),.13,1.29,.03,Math.PI/2);cupZone.visible=false;
      const hands=[-1,1].map(side=>{const g=PracticeStage.hand(S,side);g.scale.setScalar(.8);g.userData={side,goal:V(side*.62,1.0,1.08)};g.position.copy(g.userData.goal);return g;});
      const reach=(at=null,gap=.13)=>{for(const h of hands)h.userData.goal=at?at.clone().add(V(h.userData.side*gap,-.02,.15)):V(h.userData.side*.62,1.0,1.08);};
      const prepView={at:[0,.99,.3],dir:[0,1.05,1],w:1.72,h:1.42,d:.25},breakView={at:[0,1.14,.2],dir:[0,.72,1],w:.86,h:.76,d:.2};
      S.view(state.steps[0].phase==='prep'?prepView:breakView,1);
      let busy=false;
      function settle(id,quick){
        const g=things[id],goal=homes[id],from=g.scale.clone();labels[id]&&labels[id].remove();delete labels[id];
        const land=()=>{
          if(id==='missal'){g.userData.open.visible=true;g.userData.shut.visible=false;g.rotation.y=.22;}
          reach();
        };
        if(id==='corporal')S.tween(quick?1:900,k=>{const e=Math.min(1,Math.max(0,k*2-1));g.scale.set(.34+(1-.34)*e,2.2+(1-2.2)*e,.34+(1-.34)*e);});
        if(quick){g.position.copy(goal);land();}
        else{const p=g.position.clone();S.tween(id==='corporal'?480:650,k=>{g.position.lerpVectors(p,goal,k);g.position.y+=Math.sin(k*Math.PI)*.12;reach(g.position,id==='missal'?.17:.12);},()=>{land();S.burst(goal.clone().add(V(0,.05,0)),undefined,10);});}
        void from;
      }
      for(const id of state.placed)settle(id,true);
      function paint(){
        const step=state.steps[state.index];c.progress(state.index,state.steps.length);
        const prep=!state.done&&step.phase==='prep',fraction=state.done?state.steps[state.steps.length-1].phase==='fraction':!prep;
        for(const z of Object.values(zones)){z.g.visible=prep&&!!state.selectedItem;z.spot.mark('off',!z.g.visible);}
        for(const [id,l] of Object.entries(labels))l.mark('off',!prep||!!state.selectedItem).mark('chosen',state.selectedItem===id);
        cupZone.visible=!state.done&&!memory&&step.id==='commingle';
        if(fraction&&!host.visible&&!state.hostBroken){host.visible=true;S.view(breakView,1100);reach(host.position,.19);}
        if(state.done)return;
        if(prep){
          if(memory)c.task(state.selectedItem?'Where does it go?':'What does the altar need '+(state.index?'next':'first')+'?',state.selectedItem?'Tap a place on the altar.':'Tap it.');
          else c.task(state.selectedItem?(step.object==='vessels'?'Where do the ':'Where does the ')+inline(names[step.object])+' go?':({corporal:'Spread the corporal.',missal:'Bring the Roman Missal.',purificator:'Lay the purificator.',vessels:'Bring the paten and chalice.'})[step.id],
            state.selectedItem?'Tap a place on the altar.':'Tap what you need.');
          c.dock(blind?[]:[{text:'Hint',act:hint}]);
        }else if(memory){
          c.task('Lamb of God\u2026','What does the Priest do '+(step.id==='breakHost'?'now':'next')+'?');
          c.dock([{text:'Break off a particle',act:()=>act('action:breakParticle')},{text:'Put it into the chalice',act:()=>act('zone:chalice')},{text:'Break the Host',act:()=>act('action:breakHost')}],{columns:1});
        }else{
          c.task({breakHost:'Lamb of God\u2026 Break the Host.',breakParticle:'Break off a small particle.',commingle:'Put the particle into the chalice.'}[step.id],
            {breakHost:'Tap or swipe the Host.',breakParticle:'Tap the left half of the Host.',commingle:'Tap the chalice.'}[step.id]);
          c.dock([{text:{breakHost:'Break the Host',breakParticle:'Break off a particle',commingle:'Into the chalice'}[step.id],kind:'primary',act:()=>act(step.target)}],{columns:1});
        }
      }
      function hint(){state=practiceAltarAction(state,'hint');c.cue('tick');c.say(state.message.replace(/^Hint: /,''),'hint');}
      const gesture=()=>{if(memory)return;const id=state.steps[state.index]?.id;if(id==='breakHost'||id==='breakParticle')act('action:'+id);};
      function act(action){
        if(busy||state.done)return;
        const step=state.steps[state.index],prev=state;
        if(action.startsWith('select:')&&(step.phase!=='prep'||state.placed.includes(action.slice(7))||state.selectedItem))return;
        if(action.startsWith('zone:')&&action!=='zone:chalice'&&!state.selectedItem)return;
        state=practiceAltarAction(state,action);
        if(state.lastFeedback==='selected'){
          c.cue('tick');c.say('');const g=things[step.object];S.tween(260,k=>{g.position.y=.9+k*.1;});reach(g.position.clone().add(V(0,.1,0)),.12);paint();return;
        }
        if(state.index===prev.index){
          // From memory, the answer comes only after a second mistake at the same step.
          if(misses.at!==state.index)Object.assign(misses,{at:state.index,count:0});
          misses.count++;c.cue('bad');c.say(memory&&misses.count<2?'Not that one now. Think what comes first.':state.message,'bad');return;
        }
        busy=true;c.cue('ok');c.say(step.phase==='prep'?'Yes.'+cite(step.cite):step.prayer+cite(step.cite),'ok');
        for(const z of Object.values(zones)){z.g.visible=false;z.spot.mark('off');}
        if(step.phase==='prep')settle(step.object);
        else if(step.id==='breakHost'){
          const mid=host.position.clone();
          S.tween(520,k=>{halves[0].position.x=-.045*k;halves[1].position.x=.045*k;halves[0].rotation.z=.1*k;halves[1].rotation.z=-.1*k;reach(host.position,.19+.05*k);});
          S.burst(mid,'#fff6d8',14);
        }else if(step.id==='breakParticle'){
          particle.visible=true;const a=host.position.clone().add(V(-.1,-.07,.05)),b=V(.02,1.36,.22);
          S.tween(650,k=>{particle.position.lerpVectors(a,b,k);hands[1].userData.goal=particle.position.clone().add(V(.05,-.01,.17));});
        }else{
          const a=particle.position.clone(),b=V(.13,1.23,.03);
          S.tween(800,k=>{particle.position.lerpVectors(a,b,k);particle.position.y+=Math.sin(k*Math.PI)*.12;hands[1].userData.goal=particle.position.clone().add(V(.05,0,.17));},()=>{
            particle.visible=false;reach();S.tween(1100,k=>{wave.scale.setScalar(1+k*1.7);ripple.opacity=(1-k)*.9;});
          });
        }
        c.progress(state.index,state.steps.length);c.dock([]);
        const pause=step.phase==='prep'?1150:2100;
        c.later(pause,()=>{busy=false;if(state.done)c.finish(practiceAltarResult(state));else{c.say('');paint();}});
      }
      S.tap(cupZone,()=>act('zone:chalice'));S.tap(things.vessels.userData.cup,()=>state.steps[state.index]?.id==='commingle'?act('zone:chalice'):act('select:vessels'));
      S.orbit.maxYaw=.3;S.orbit.maxPitch=.2;
      paint();
      return {
        swipe(dx,dy){if(Math.hypot(dx,dy)>30&&state.steps[state.index]?.phase==='fraction'&&state.steps[state.index].id!=='commingle'){gesture();return true;}return false;},
        update(dt){
          for(const h of hands){h.position.lerp(h.userData.goal,Math.min(1,dt*9));}
          if(host.visible)host.position.y=1.27+Math.sin(S.clock*1.4)*.004;
          cupZone.scale.setScalar(1+Math.sin(S.clock*5)*.08);
        }
      };
    }
  };

  // `tools` is shared with the games in mass-game-practice-bells.js, mass-game-practice-walks.js, mass-game-practice-christmas.js and mass-game-practice-trivia.js.
  return {cite,tools:{F,P,GOLD,GREEN,GO,WAIT,BAD,CALM_NOTE,paceOption,cap,inline,vestFor,held},MG01:church,MG02:setup,MG03:procession,MG04:sequence,MG05:marking,MG06:inspect,MG08:packAway,MG10:thurible,MG11:candles,MG12:charcoal,MG13:altarGame};
})();
