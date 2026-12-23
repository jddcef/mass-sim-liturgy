'use strict';
// Mini-games about moving and dressing: finding the way through the church, the colour of the day and carrying
// a candle in procession. They follow the same pattern as mass-game-practice-games.js; the rules and answers
// live in mass-game-logic.js.
Object.assign(PracticeGames,(()=>{
  const {F,P,GOLD,GO,BAD,CALM_NOTE,paceOption,vestFor}=PracticeGames.tools,{cite}=PracticeGames;
  const TINTS={green:'#2f7a4c',purple:'#633a8c',white:'#f6f1e2',red:'#b0262c',rose:'#dc8fa6'};
  const COLOUR_NAMES={green:'Green',purple:'Violet',white:'White',red:'Red',rose:'Rose'};

  // ---------- MG07: Route rehearsal ----------
  const routes={
    how:['Read where to go. A flag marks the place.','Put your finger on the person and draw the way along the floor.','Keep to the aisles. Go round the benches, the furniture and anyone in the way.'],
    note:'This is a training church. Learn the ways through your own church by walking them before Mass.',
    option:{label:'How do you want to steer?',value:'draw',values:[['draw','Draw the way'],['steps','Arrow buttons']]},
    start(c){
      const S=c.S,V=S.V,errands=practiceRouteRound(c.seed),steps=c.option==='steps',tall=S.size.h-S.free.t-S.free.b>S.size.w-S.free.l-S.free.r;
      // The floor is drawn longer on an upright phone, so that it fills the screen.
      const K=.0125,D=tall?.0195:.0125;
      const X=x=>(x-500)*K,Z=y=>(y-455)*D,plan=p=>[p.x/K+500,p.z/D+455],at=p=>V(X(p[0]),0,Z(p[1]));
      S.scene.background=S.tint('#a99f8b');
      const [L,T,R,B]=PRACTICE_FLOOR.bounds,wood=S.mat('#8a5a34','wood'),dark=S.mat('#6a4226','wood');
      // The floor, low walls, and the furniture where the plan has it.
      S.part(S.scene,new THREE.PlaneGeometry(40,40),S.mat('#a99f8b'),0,-.02,0,-Math.PI/2);
      S.part(S.scene,new THREE.PlaneGeometry((R-L)*K,(B-T)*D),S.mat('#e2d8c2','stone'),0,0,Z((T+B)/2),-Math.PI/2);
      S.box(S.scene,(R-L)*K,.05,(300-T)*D,S.mat('#f0e8d6','stone'),0,.0,Z((T+300)/2));
      S.part(S.scene,new THREE.PlaneGeometry(.75,(B-300)*D),S.mat('#b8564e','cloth'),0,.012,Z((B+300)/2),-Math.PI/2);
      const wall=S.mat('#cdbf9f','stone');
      S.box(S.scene,(R-L)*K+.3,.5,.14,wall,0,.25,Z(T)-.07);
      S.box(S.scene,.14,.34,(B-T)*D,wall,X(L)-.07,.17,Z((T+B)/2));S.box(S.scene,.14,.34,(B-230)*D,wall,X(R)+.07,.17,Z((230+B)/2));S.box(S.scene,.14,.34,(185-T)*D,wall,X(R)+.07,.17,Z((185+T)/2));
      for(const s of [-1,1])S.box(S.scene,(R-L)*K/2-.7,.34,.14,wall,s*((R-L)*K/4+.35),.17,Z(B)+.07);
      const put=(g,x,y,size,turn=0)=>{g.position.set(X(x),.02,Z(y));g.scale.setScalar(size);g.rotation.y=turn;return g;};
      put(F.altar(S),500,170,1.08);put(F.ambo(S),200,222,1.05,.3);put(F.chair(S),500,56,1);put(F.table(S,1.15),858,120,.95);put(F.table(S,.9),621,772,.9);
      for(const x of [630,692,755])S.box(S.scene,.6,.34,.32,wood,X(x),.17,Z(50));
      const font=put(S.group(),330,792,1);S.lathe(font,[[0,0],[.22,0],[.2,.08],[.1,.16],[.1,.5],[.3,.66],[.34,.8],[.28,.8],[.2,.68],[0,.66]],S.mat('#e4dac6','stone'));S.tube(font,.26,.24,.02,S.mat('#79b8dc'),0,.74,0);
      for(const [l,t,r,b] of PRACTICE_FLOOR.blocks.slice(0,2).map(o=>o.box))for(let i=0;i<7;i++){
        const y=t+22+i*(b-t-44)/6,w=(r-l)*K;
        S.box(S.scene,w,.06,.3,wood,X((l+r)/2),.28,Z(y));S.box(S.scene,w,.3,.05,wood,X((l+r)/2),.46,Z(y)+.17);
        for(const s of [-1,1])S.box(S.scene,.06,.62,.38,dark,X((l+r)/2)+s*w/2,.3,Z(y)+.03);
      }
      // People sitting in some of the benches, a little smaller than the furniture so that the floor stays visible.
      const SIZE=tall?1:.85;
      [[230,1],[400,2],[330,4],[620,0],[720,2],[800,3],[600,5]].forEach(([x,row],i)=>{const p=S.person({vest:'lay',seed:'pew'+i,x:X(x),z:Z(372+row*53.5)-.02,turn:Math.PI,scale:SIZE});p.extra={seat:.32};p.set('sit');});
      const extras=S.group(),built={};
      function obstacle(e){
        for(const o of Object.values(built))o.visible=false;
        for(const q of queue)q.root.visible=e?.id==='queue';
        if(!e||e.id==='queue')return;
        if(!built[e.id]){
          const [l,t,r,b]=e.box,g=built[e.id]=S.group(extras,X((l+r)/2),0,Z((t+b)/2));
          if(e.id==='pram'){
            S.box(g,.5,.3,.72,S.mat('#3f6fa8','cloth'),0,.42,0);S.box(g,.52,.24,.3,S.mat('#2f547f','cloth'),0,.66,-.2,-.3);
            for(const x of [-.24,.24])for(const z of [-.26,.26])S.ring(g,.12,.025,S.mat('#23262b'),x,.13,z,0,Math.PI/2);S.tube(g,.02,.02,.5,S.mat('#23262b'),0,.8,.5,0,0,Math.PI/2);
          }else for(let i=0;i<3;i++){
            const v=S.group(g,(i-1)*.33,0,(i%2)*.24-.1);S.lathe(v,[[0,0],[.12,0],[.16,.2],[.12,.36],[.14,.4],[0,.4]],S.mat('#d9d0bd','stone'));
            for(let k=0;k<7;k++)S.ball(v,.085,S.mat(['#d8475a','#f3c54a','#f7f2e6','#c25fa0'][(k+i)%4]),Math.cos(k*.9)*.13,.52+(k%3)*.09,Math.sin(k*.9)*.13);
          }
        }
        built[e.id].visible=true;
      }
      const queue=[[-.12,455],[.1,505],[-.1,560],[.14,612]].map(([dx,y],i)=>{const p=S.person({vest:'lay',seed:'queue'+i,x:dx,z:Z(y),turn:Math.PI,scale:SIZE});p.root.visible=false;return p;});
      // The flag, the ring round the walker and the drawn way.
      const flag=S.group(),mark=S.ownMat({color:'#1e569c'});S.tube(flag,.022,.022,1.25,S.mat('#4a3a26','wood'),0,.62,0);S.part(flag,new THREE.PlaneGeometry(.5,.32),S.ownMat({color:'#d8342b',side:THREE.DoubleSide}),.25,1.08,0);
      const goalRing=S.part(flag,new THREE.RingGeometry(.4,.5,36),S.ownMat({color:'#d8342b',transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false}),0,.045,0,-Math.PI/2);
      const startRing=S.part(S.scene,new THREE.RingGeometry(.34,.45,36),S.ownMat({color:'#1e569c',transparent:true,opacity:.95,side:THREE.DoubleSide,depthWrite:false}),0,.05,0,-Math.PI/2);
      const dotShape=new THREE.CircleGeometry(.085,14),dots=[];
      function drawWay(path,colour){
        let used=0,left=0;
        for(let i=1;i<path.length;i++){
          const a=path[i-1],b=path[i],d=distance(a,b);
          for(let k=left;k<d&&used<150;k+=17){
            if(!dots[used])dots[used]=S.part(S.scene,used?dots[0].geometry:dotShape,mark,0,.055,0,-Math.PI/2);
            dots[used].visible=true;dots[used].position.set(X(a[0]+(b[0]-a[0])*k/d),.055,Z(a[1]+(b[1]-a[1])*k/d));used++;
            if(k+17>=d)left=k+17-d;
          }
          if(d<=left&&left-d>0&&d<17)left=Math.max(0,left-d);
        }
        for(let i=used;i<dots.length;i++)dots[i].visible=false;
        mark.color.copy(S.tint(colour));
      }
      const cross=S.group();for(const a of [.785,-.785])S.box(cross,.62,.05,.12,S.ownMat({color:'#e0301e'}),0,.09,0,0,a);cross.visible=false;
      const walkers={server:S.person({...vestFor('Server'),seed:'walkS',scale:SIZE}),usher:S.person({vest:'lay',seed:'usher3',scale:SIZE}),reader:S.person({vest:'lay',seed:'reader2',scale:SIZE})};
      let index=0,tries=0,path=null,stage='draw',me=null,here=null,bumps=0,bumpAt='';
      const results=[],goalSpot=S.spot(V(),'',null,{kind:'tag',dy:.2});
      S.view({at:[0,.1,Z(tall?455:470)+.05],dir:[0,1.45,1],w:(R-L)*K+.4,h:(B-T)*D*(tall?.87:.97),d:.4},1);S.orbit.on=false;
      // Back to the blue ring, whatever the arrows did before.
      function home(){
        const [x,y]=errands[index].from;me.route=[];me.then=null;me.put(X(x),Z(y),Math.PI);me.set('stand');here=[x,y];
      }
      function next(){
        const e=errands[index];stage='draw';tries=0;bumps=0;bumpAt='';path=null;
        for(const [id,w] of Object.entries(walkers))w.root.visible=id===e.who;
        me=walkers[e.who];home();
        obstacle(e.extra);flag.position.copy(at(e.to));goalSpot.target.copy(at(e.to)).setY(1.75);goalSpot.say(e.place);
        startRing.position.copy(at(e.from)).setY(.05);startRing.visible=!steps;cross.visible=false;drawWay([],'#1e569c');
        c.progress(index,errands.length);ask();
      }
      function ask(){
        const e=errands[index];
        c.task(e.task,e.extra?e.extra.note:steps?'Use the arrows to walk there.':'Draw the way to the flag.');
        if(steps)c.dock([['\u25C0','Left',-1,0],['\u25B2','Up',0,-1],['\u25BC','Down',0,1],['\u25B6','Right',1,0]].map(([text,aria,dx,dy])=>({text,aria,act:()=>step(dx,dy)})),{columns:4});
        else c.dock([{text:'Show me the way',act:()=>showWay(true)}]);
      }
      function walk(way,then){
        me.go(way.slice(1).map(p=>[X(p[0]),0,Z(p[1])]),()=>{me.set('stand');then();},3.1);
      }
      function arrive(points){
        const e=errands[index];stage='done';results[index]=points;c.cue('ok');S.burst(at(e.to).setY(.9));
        c.say(points===1?'There. A good way through.':'There. That way works.','ok');index++;c.progress(index,errands.length);c.dock([]);
        c.later(1300,()=>{c.say('');if(index<errands.length)next();else{c.task('You know your way about.','');c.finish(practiceRouteResult(errands,results));}});
      }
      function showWay(asked){
        if(stage!=='draw')return;
        const e=errands[index],way=practiceRouteBest(e);stage='show';cross.visible=false;home();
        drawWay(way,GO);c.say(asked?'This way. Watch.':'Watch: this way keeps clear of everything.','hint');c.dock([]);
        walk(way,()=>{results[index]=0;index++;c.progress(index,errands.length);c.next(()=>{c.say('');if(index<errands.length)next();else c.finish(practiceRouteResult(errands,results));});});
      }
      function judge(){
        const e=errands[index],r=practiceRouteCheck(e,path);
        if(r.reason==='start'){c.say('Start on the person in the blue ring.','hint');path=null;drawWay([],'#1e569c');return;}
        if(r.reason==='short'){c.say('Carry on to the flag. Start again from the blue ring.','hint');path=null;drawWay([],'#1e569c');return;}
        tries++;
        if(!r.ok){
          stage='bump';c.cue('bad');drawWay(path,BAD);cross.visible=true;cross.position.copy(at(r.at));
          c.say('That way goes through '+r.hit.name+'.','bad');
          c.later(1500,()=>{stage='draw';if(tries>=2)showWay(false);else{path=null;drawWay([],'#1e569c');cross.visible=false;c.say('Try another way.','hint');}});
          return;
        }
        stage='walk';c.say('');drawWay([e.from,...path],GO);c.dock([]);walk([e.from,...path,e.to],()=>arrive(tries));
      }
      // Arrow steps: a bump costs a point. Every step is walked to its end, with at most one more waiting, so that
      // a held arrow key cannot make the walker cut a corner.
      function step(dx,dy){
        if(stage!=='draw'||me.route.length>1)return;
        const e=errands[index],STEP=34,to=[here[0]+dx*STEP,here[1]+dy*STEP],hit=routeBlock(e,to);
        if(hit&&distance(to,e.to)>26){
          // Pushing on against the same thing is one bump.
          if(bumpAt!==to.join()){bumpAt=to.join();bumps++;c.cue('bad');c.say('Not through '+hit.name+'.','bad');cross.visible=true;cross.position.copy(at(to));}
          return;
        }
        const way=[...me.route.map(p=>p.toArray()),[X(to[0]),0,Z(to[1])]],there=distance(to,e.to)<=46;
        c.say('');cross.visible=false;here=to;bumpAt='';
        if(there){stage='walk';way.push([X(e.to[0]),0,Z(e.to[1])]);}
        me.go(way,()=>{me.set('stand');if(there)arrive(bumps?bumps<3?2:3:1);},4);
      }
      const ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
      next();
      return {
        down(x,y){
          if(steps||stage!=='draw')return false;
          const p=S.onPlane(x,y,ground);if(!p)return true;
          const q=plan(p),e=errands[index];
          if(distance(q,e.from)>70){c.say('Start on the person in the blue ring.','hint');return true;}
          home();path=[e.from.slice()];c.say('');cross.visible=false;return true;
        },
        move(x,y){
          if(!path||stage!=='draw')return;
          const p=S.onPlane(x,y,ground);if(!p)return;
          const q=plan(p);q[0]=Math.max(L+14,Math.min(R-14,q[0]));q[1]=Math.max(T+14,Math.min(B-14,q[1]));
          if(distance(q,path[path.length-1])>9){path.push(q);drawWay(path,'#1e569c');}
        },
        up(){
          if(!path||stage!=='draw')return;
          if(path.length<2){path=null;return;}
          judge();if(stage==='draw')path=null;
        },
        key(k){
          const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[k];if(!d)return false;
          // The arrow keys work whichever way of steering was chosen.
          step(...d);return true;
        },
        update(){
          const k=1+Math.sin(S.clock*4)*.09;goalRing.scale.setScalar(k);startRing.scale.setScalar(path?1:k);
          flag.rotation.y=Math.sin(S.clock*1.6)*.18;
        }
      };
    }
  };

  // ---------- MG15: Colour of the day ----------
  const colours={
    how:['The vestments hang in the wardrobe. Find the one the Priest puts on next.','Point at a thing to see its name and click to choose it. On a touch screen, tap once for the name and again to choose.','Then read which day it is, and choose the colour of that day.'],
    note:'Colours follow the General Instruction of the Roman Missal, n. 346. Your diocese may have its own feasts and customs, so check the calendar in the sacristy.',
    start(c){
      const S=c.S,V=S.V,days=practiceColourRound(c.seed),wood=S.mat('#7a5433','wood');
      PracticeStage.church(S,{wall:-1.75,step:false,windows:false,crucifix:4.55});
      // A long wardrobe with the five colours on a rail.
      const GAP=.66,X=i=>(i-2)*GAP,RAIL=2.98;
      S.box(S.scene,3.7,2.1,.08,S.mat('#5b3d25','wood'),0,2.35,-1.62);
      for(const s of [-1,1])S.box(S.scene,.1,2.2,.62,wood,s*1.85,2.35,-1.34);
      for(const y of [1.27,3.42])S.box(S.scene,3.84,.1,.66,wood,0,y,-1.34);
      S.tube(S.scene,.022,.022,3.66,S.mat('#b9bec4','silver'),0,RAIL,-1.25,0,0,Math.PI/2);
      S.box(S.scene,3.84,1.2,.6,wood,0,.6,-1.36);
      for(const s of [-1,0,1]){S.box(S.scene,1.14,.94,.02,S.mat('#9c6a40','wood'),s*1.24,.62,-1.05);S.ball(S.scene,.03,S.mat(GOLD,'gold'),s*1.24+.42,.62,-1.03);}
      const hanging=(prop,i,id,name)=>{
        const g=S.group(S.scene,X(i),RAIL-1.42,-1.22);prop.scale.setScalar(1.42);g.add(prop);g.rotation.y=(i-2)*-.05;
        const box=S.part(g,new THREE.BoxGeometry(.62,1.5,.3),S.ownMat({transparent:true,opacity:0,depthWrite:false}),0,.72,0);box.castShadow=false;
        return Object.assign(names.add(g,name,S.group(g,0,.42,.3),id),{g,i,home:g.position.clone(),out:0});
      };
      const names=PracticeStage.picker(S,x=>worn<PRACTICE_VESTING.length?dress(x):choose(x.id));
      const clothes=practiceVestingRail(c.seed).map((v,i)=>hanging(P[v.id==='chasuble'?'vestments':v.id](S),i,v.id,v.name));
      const robes=PRACTICE_VEST_COLOURS.map((id,i)=>{const r=hanging(P.vestments(S,TINTS[id]),i,id,COLOUR_NAMES[id]);r.g.visible=false;return r;});
      const priest=S.person({role:'P',vest:'lay',colour:'#26262b',seed:'vesting',x:0,z:.95}),looks={lay:priest};
      const vested=S.person({...vestFor('Priest'),seed:'vesting',x:0,z:.95}),albed=S.person({role:'P',vest:'alb',seed:'vesting',x:0,z:.95});
      looks.alb=albed;looks.chasuble=vested;
      // The stole, over the alb.
      const stole=S.group(S.scene,0,0,.95),stoleCloth=S.ownMat({color:TINTS.green,roughness:.9},false);
      for(const s of [-1,1]){S.box(stole,.085,.98,.012,stoleCloth,s*.085,.98,.2,-.05,0,s*.02);S.box(stole,.085,.05,.016,S.mat('#e4c36d','gold'),s*.095,.55,.225);S.box(stole,.03,.12,.016,S.mat('#e4c36d','gold'),s*.095,.68,.219);}
      S.ring(stole,.105,.028,stoleCloth,0,1.475,.05,1.2,0,0);
      function wear(name){const body=name==='stole'||name==='cincture'?'alb':name;for(const [id,p] of Object.entries(looks))p.root.visible=id===body;stole.visible=name==='stole';if(albed.figure.cincture)albed.figure.cincture.visible=name!=='alb';}
      wear('lay');for(const p of Object.values(looks))p.turn=0;
      S.view({at:[0,1.72,-.35],dir:[0,.17,1],w:3.75,h:4.1,d:.75},1);S.orbit.maxYaw=.35;S.orbit.maxPitch=.12;
      let index=-1,worn=0,first=true,busy=false,correct=0;
      const details=[],total=days.length+PRACTICE_VESTING.length;
      const mouse=typeof matchMedia==='function'&&matchMedia('(hover:hover)').matches;
      function ask(){
        first=true;busy=false;c.progress(worn,total);
        c.task(worn===0?'What does the Priest put on first?':'And next?',worn===0?mouse?'Point to see a name. Click to choose.':'Tap to see a name. Tap again to choose.':'');
      }
      // Shows a name in colour for a moment.
      function flash(x,kind,ms){
        x.spot.mark('quiet',false).mark('glow',false).mark(kind);if(ms)c.later(ms,()=>x.spot.mark(kind,false).mark('quiet',names.on!==x));
      }
      function dress(x){
        if(busy)return;
        const right=PRACTICE_VESTING[worn];
        if(x.id!==right.id){
          first=false;c.cue('bad');flash(x,'wrong',1200);S.shake(x.g);
          c.say(x.id===PRACTICE_VEST_OTHER.id?PRACTICE_VEST_OTHER.why+cite(PRACTICE_VEST_OTHER.ref):'Not yet. Something else goes on before the '+x.name.toLowerCase()+'.','bad');return;
        }
        busy=true;if(first)correct++;details.push({correct:first,text:right.why.replace(/\.$/,''),ref:right.ref});
        c.cue('ok');c.say(right.why+cite(right.ref),'ok');worn++;c.progress(worn,total);
        S.fly(x.g,{at:V(0,.35,1.1),scale:.85,lift:.25},620,()=>{x.g.visible=false;spin(()=>wear(right.id));});
        c.later(2300,()=>{c.say('');if(worn<PRACTICE_VESTING.length)ask();else{for(const r of clothes)r.g.visible=false;for(const r of robes)r.g.visible=true;next();}});
      }
      // He turns round once, and comes back wearing it.
      function spin(change){
        let done=false;const base=0;
        S.tween(760,k=>{const a=base+k*Math.PI*2;for(const p of Object.values(looks)){p.root.rotation.y=a;p.dirty=true;}stole.rotation.y=a;if(k>.5&&!done){done=true;change();S.burst(V(0,1.2,1.1),undefined,14);}});
      }
      function next(){
        index++;first=true;busy=false;
        c.progress(PRACTICE_VESTING.length+index,total);
        c.task(days[index].name,'Which colour does the Priest wear?');
      }
      function choose(id){
        if(index<0||busy||index>=days.length)return;
        busy=true;
        const day=days[index],r=practiceColourAnswer(day,id),wearing=r.correct?id:day.colour;
        const mine=robes.find(x=>x.id===id),right=robes.find(x=>x.id===wearing);
        if(r.correct)correct++;details.push({correct:r.correct,text:r.text,ref:r.ref});
        c.cue(r.correct?'ok':'bad');flash(right,'right');if(mine!==right)flash(mine,'wrong');right.away=true;
        c.say((r.correct?'Yes, '+COLOUR_NAMES[id].toLowerCase()+'. ':'It is '+COLOUR_NAMES[day.colour].toLowerCase()+'. ')+day.why+cite(day.ref),r.correct?'ok':'bad');
        // The vestment leaves the rail and he puts it on.
        S.fly(right.g,{at:V(0,.35,1.1),scale:.85,lift:.25},620,()=>{right.g.visible=false;PeopleModels.setColour(vested.figure,TINTS[wearing]);spin(()=>wear('chasuble'));});
        c.progress(PRACTICE_VESTING.length+index+1,total);
        const go=()=>{
          c.say('');for(const x of robes)x.spot.mark('right',false).mark('wrong',false).mark('quiet');
          right.g.visible=true;right.g.position.copy(right.home);right.g.scale.setScalar(1);right.away=false;right.out=0;
          if(index+1<days.length)next();else c.finish({correct,total,details});
        };
        // Next comes when he is wearing it.
        if(r.correct)c.later(3000,go);else c.later(1450,()=>c.next(go));
      }
      ask();
      return {
        hover(hit){if(!busy)names.hover(hit);},
        tap(hit,pointer){if(busy)return true;const was=names.on;names.tap(hit,pointer);if(names.on&&names.on!==was)c.cue('tick');return true;},
        update(dt){
          // The one being looked at comes forward on the rail.
          for(const r of worn<PRACTICE_VESTING.length||clothes[0].g.visible?clothes:robes){
            if(!r.g.visible||busy)continue;
            r.out+=((names.on===r?1:0)-r.out)*Math.min(1,dt*10);r.g.position.z=r.home.z+r.out*.28;r.g.scale.setScalar(1+r.out*.07);r.g.rotation.z=Math.sin(S.clock*1.1+r.i)*.012;
          }
        }
      };
    }
  };

  // ---------- MG17: Carry the candle ----------
  const candle={
    how:['You carry the candle on the left of the cross. Hold \u201CWalk\u201D to walk, and let go to slow down.','Stay on the green carpet, level with the cross.','When a draught blows, hold \u201CShield\u201D to cup your hand round the flame.'],
    note:CALM_NOTE+' In the procession the cross goes between two lighted candles (GIRM 120b).',
    option:paceOption(),
    start(c){
      const S=c.S,V=S.V,still=c.option==='assisted';
      let state=practiceCandleWalk(c.option,c.seed),over=false,walk=false,shield=false,wait=1.6,gustAt=0,moved=0,showing=null,busy=false;
      // The church moves past; the three who walk stay in the middle of the view.
      const world=S.group(),church=PracticeStage.church(S,{wall:-CANDLE_AISLE-5.2});world.add(church);
      const END=-CANDLE_AISLE-2.6,altar=F.altar(S);altar.position.set(0,0,END-.5);world.add(altar);
      for(const x of [-.75,.75]){const k=P.candle(S,.24);k.position.set(x,.99,END-.55);world.add(k);}
      const ambo=F.ambo(S);ambo.position.set(-1.9,0,END);world.add(ambo);
      S.part(world,new THREE.PlaneGeometry(2.3,CANDLE_AISLE+5),S.mat('#8e3a33','cloth'),0,.012,-CANDLE_AISLE/2+1.4,-Math.PI/2);
      for(const s of [-1,1])S.part(world,new THREE.PlaneGeometry(.05,CANDLE_AISLE+5),S.mat('#dcae45'),s*1.08,.016,-CANDLE_AISLE/2+1.4,-Math.PI/2);
      const ROW=1.75,rows=Array.from({length:7},(_,i)=>{
        const g=S.group(world),wood=S.mat('#8a5a34','wood');
        for(const s of [-1,1]){
          S.box(g,2.3,.07,.44,wood,s*2.5,.45,0);S.box(g,2.3,.55,.07,wood,s*2.5,.72,.24);S.box(g,.08,.95,.54,S.mat('#6a4226','wood'),s*1.36,.47,.04);
        }
        const people=[-1,1].map(s=>{const p=S.person({vest:'lay',seed:'aisle'+i+s,x:0,z:0,turn:Math.PI});p.side=s*(1.85+(i*.37)%.9);return p;});
        return {g,people};
      });
      const lane=-.72,cross=S.person({...vestFor('Server'),seed:'crossbearer',x:0,z:0,turn:Math.PI}),mate=S.person({...vestFor('Server'),seed:'mate',x:-lane,z:0,turn:Math.PI}),me=S.person({...vestFor('Server'),seed:'me',x:lane,z:0,turn:Math.PI});
      cross.hold({cross:P.procCross(S,1.9)});const mine=P.candle(S,.66,true,false),other=P.candle(S,.66);me.hold({cand1:mine});mate.hold({cand1:other});
      const zoneMat=S.ownMat({color:GO,transparent:true,opacity:.75,depthWrite:false}),edge=S.ownMat({color:'#ffffff'});
      const zone=S.group(S.scene,lane,.03,0);S.part(zone,new THREE.PlaneGeometry(.66,state.zone*2),zoneMat,0,0,0,-Math.PI/2);
      for(const s of [-1,1])S.part(zone,new THREE.PlaneGeometry(.66,.045),edge,0,.004,s*state.zone,-Math.PI/2);
      // A cupped hand that comes up beside the flame.
      const cup=PracticeStage.hand(S,-1,'');cup.scale.setScalar(1.25);cup.visible=false;
      const smoke=()=>mine.userData.flame.getWorldPosition(V());
      S.view({at:[-.12,1.12,-.75],dir:[-.16,.5,1],w:2.75,h:3.7,d:1},1);S.orbit.maxYaw=.4;S.orbit.maxPitch=.15;
      const steer=(name,on)=>{if(name==='walk')walk=on;else shield=on;c.pressed(on,name);};
      if(!still)c.dock([{text:'Shield',id:'shield',kind:'hold',icon:'candle',hold:on=>steer('shield',on)},{text:'Walk',id:'walk',kind:'primary hold',icon:'walk',hold:on=>steer('walk',on)}],{columns:2});
      c.progress(0,CANDLE_STRETCHES);c.task('The procession is about to set off.','Walk level with the cross.');
      function turn(){
        const want=state.turns[state.turn];busy=false;c.progress(state.turn,state.turns.length);
        if(want==='draught'){gustAt=1.6;c.cue('gust');c.task('A draught! What do you do?','The flame is flickering.');}
        else c.task(want===0?'The cross stops.':want===1?'The cross takes one step.':'The cross takes two steps.','What do you do?');
        c.dock([{text:'Stand still',act:()=>answer(0)},{text:'One step',act:()=>answer(1)},{text:'Two steps',act:()=>answer(2)},{text:'Shield the flame',icon:'candle',act:()=>answer('shield')}],{columns:2});
      }
      function answer(choice){
        if(busy||state.done)return;
        busy=true;const want=state.turns[state.turn],before=state.cross;state=practiceCandleTurn(state,choice);
        const ok=state.marks[state.marks.length-1];c.cue(ok?'ok':'bad');
        c.say(ok?'Level with the cross.':want==='draught'?'The flame went out. Shield it in a draught.':'You are not level with the cross any more. '+(want?want===1?'Take one step.':'Take two steps.':'Stand still.'),ok?'ok':'bad');
        if(want==='draught'){showing=ok?'shield':'out';if(ok)c.say('Well shielded.','ok');}
        const off=ok||want==='draught'?0:(typeof choice==='number'?choice:0)-want;
        S.tween(900,k=>{moved=(before+(state.cross-before)*k)*1.3;me.root.position.z=-off*.6*Math.sin(Math.min(1,k*1.2)*Math.PI/2);me.stride(want?dtStep*1.2:0);cross.stride(want?dtStep*1.2:0);mate.stride(want?dtStep*1.2:0);});
        c.later(ok?1250:2100,()=>{showing=null;me.root.position.z=0;me.dirty=true;for(const p of [me,cross,mate])p.stride(0);c.say('');if(state.done)end();else turn();});
      }
      let dtStep=0,wasOut=false,lastMark=0;
      function end(){
        over=true;c.dock([]);c.say('');c.task('You have reached the altar.','');c.cue('fanfare');for(const p of [cross,mate,me])p.stride(0);
        const r=practiceCandleResult(state);c.later(1500,()=>c.finish({...r,note:state.outs?'':'Your flame never went out.'}));
      }
      if(still)c.later(900,turn);
      return {
        multi:false,keyUp:!still,
        key(k,down){
          if(still)return false;
          const name={' ':'walk',ArrowUp:'walk',w:'walk',ArrowDown:'shield',s:'shield',Shift:'shield'}[k];if(!name)return false;
          steer(name,down);return true;
        },
        leave(){steer('walk',false);steer('shield',false);},
        update(dt){
          dtStep=dt;
          if(!still&&!over){
            if(wait>0){wait-=dt;if(wait<=0)c.task('Walk level with the cross.','Hold \u201CWalk\u201D. Let go to slow down.');}
            else{
              const before=state;state=practiceCandleTick(state,dt,{walk,shield});
              cross.stride(state.cross-before.cross);mate.stride(state.cross-before.cross);me.stride(Math.max(0,state.me-before.me));
              if(state.draught&&!before.draught){c.cue('gust');c.task('A draught!','Hold \u201CShield\u201D now.');}
              if(!state.draught&&before.draught&&!state.out)c.task('Walk level with the cross.','');
              if(state.out&&!wasOut){c.cue('bad');for(let i=0;i<7;i++)S.puff(smoke(),V(0,.5,0));c.say('Your flame went out. It is lit again from the other candle.','bad');}
              if(!state.out&&wasOut){c.say('');S.burst(smoke(),'#ffcf6b',10);}
              wasOut=!!state.out;
              if(state.marks.length!==lastMark){lastMark=state.marks.length;c.progress(lastMark,CANDLE_STRETCHES);if(!state.marks[lastMark-1]&&!state.out)c.say(state.me>state.cross?'Too far ahead: let go to slow down.':'Too far behind: hold Walk.','hint');else if(!state.out)c.say('');}
              moved=state.cross;me.root.position.z=-Math.max(-2.2,Math.min(1.5,state.me-state.cross));me.dirty=true;
              if(state.done)end();
            }
          }
          world.position.z=moved;
          // The same few benches come round again until the end of the aisle.
          const first=Math.max(0,Math.floor((moved-3.2)/ROW));
          rows.forEach((r,i)=>{
            const k=first+((i-first)%rows.length+rows.length)%rows.length,z=-k*ROW-.6,show=-z<CANDLE_AISLE-.6;
            r.g.position.z=z;r.g.visible=show;
            for(const p of r.people){p.root.visible=show;p.root.position.set(p.side,0,z+moved-.45);}
          });
          const level=Math.abs(me.root.position.z)<=state.zone+.001;
          zoneMat.color.copy(S.tint(level?GO:'#ffb03a'));zoneMat.opacity=level?.7:.55+Math.sin(S.clock*9)*.25;
          // The flame leans in the draught and shrinks when nothing shields it.
          const blowing=still?gustAt>0||state.turns[state.turn]==='draught'&&!busy:state.draught&&state.draught.warn<=0,side=state.draught?.side||1;
          gustAt=Math.max(0,gustAt-dt);
          const size=still?showing==='out'?0:1:state.out?0:.25+.75*state.flame,cover=still?showing==='shield':shield;
          const fl=mine.userData.flame;fl.visible=size>0;fl.scale.setScalar(size*1.5);fl.userData.flicker(S.clock*(blowing?2.2:1));fl.rotation.z=blowing&&!cover?-side*(.75+Math.sin(S.clock*17)*.2):0;
          other.userData.flame.userData.flicker(S.clock);
          cup.visible=cover;
          if(cover){const p=smoke();cup.position.set(p.x-side*.13,p.y+.02,p.z+.1);cup.rotation.set(1.25,0,side*.5);}
          if((state.draught||blowing)&&Math.random()<dt*34){
            S.bit(V(-side*1.7,.7+Math.random()*1.3,(Math.random()-.5)*1.4),V(side*(2.6+Math.random()*1.5),0,0),{colour:'#dcebff',life:1.1,size:.016,fall:0,opacity:.85});
          }
        }
      };
    }
  };
  return {MG07:routes,MG15:colours,MG17:candle};
})());
