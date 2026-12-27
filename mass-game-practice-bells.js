'use strict';
// Mini-games about bells and music: the tower bells, the altar bell and the sound desk. They follow the same
// pattern as mass-game-practice-games.js; the rules and answers live in mass-game-logic.js.
Object.assign(PracticeGames,(()=>{
  const {F,P,GO,WAIT,paceOption,vestFor}=PracticeGames.tools,{cite}=PracticeGames;
  const sound=(name,...args)=>{if(typeof GameAudio!=='undefined')try{GameAudio[name](...args);}catch{}};

  // ---------- MG14: Ring the tower bells ----------
  const LANES=['#4b9bea','#35c078','#f3b52f','#ee6449'];
  const tower={
    how:['Lights slide down the bell ropes. Each rope rings one bell.','Pull a rope just as its light reaches the ring: tap it, or press 1 to 4.','A long light is a peal: keep holding until it ends.'],
    note:'How bells are rung differs from place to place. The three, three, three and nine of the Angelus is a custom, not a rule. In the hymns each rope plays more than one note, which four real bells could not do.',
    options:[{key:'option',label:'What will you ring?',value:'joyful',values:Object.entries(PRACTICE_BELL_TUNES).map(([id,t])=>[id,t.name])},{key:'pace',...paceOption()}],
    start(c){
      const S=c.S,V=S.V,tune=PRACTICE_BELL_TUNES[c.option],still=c.pace==='assisted',details=[];
      let state=practiceBells(c.option,c.pace,c.rules.quick),phase='wait',seen=0,over=false,droneAt=-9,shownSection=-1,dove=null;
      // A low screen gets a lower tower, so that the bells stay in sight.
      const room=S.size.h-S.free.t-S.free.b,low=room<520||S.size.w>room*1.1,HANG=low?5.15:5.98,TOP=HANG-(low?1.05:1.23);
      const n=state.bells,GAP=.86,HIT=.95,laneX=i=>(i-(n-1)/2)*GAP,FALL=(TOP-HIT)/state.lead;
      sound('prepareBells',state.notes.map(x=>x.midi));
      belfry();
      const bells=Array.from({length:n},(_,i)=>makeBell(i));
      // Lights that slide down the ropes, and the glowing cords of the long ones.
      const bead=new THREE.SphereGeometry(1,20,14),rim=new THREE.TorusGeometry(1,.16,8,28),pool=[];
      for(let i=0;i<26;i++){
        const g=S.group(),core=S.ownMat({color:'#ffffff'}),edge=S.ownMat({color:'#ffffff'});
        S.part(g,i?pool[0].bead:bead,core).scale.set(1,1,.45);S.part(g,i?pool[0].rim:rim,edge,0,0,.1);
        g.visible=false;pool.push({g,core,edge,bead,rim,note:-1});
      }
      const tails=[0,1,2].map(()=>{const m=S.ownMat({color:'#ffffff',transparent:true,opacity:.75}),t=S.tube(S.scene,.075,.075,1,m,0,0,.05);t.visible=false;return {t,m};});
      const falling=[];
      S.view({at:[0,low?2.72:2.78,0],dir:[0,-.2,1],w:n===1?2.6:GAP*3+1.05,h:5.1,d:.2},1);S.orbit.on=false;

      function belfry(){
        const stone=S.mat('#b9a88c','stone'),dark=S.mat('#5b3d25','wood'),wood=S.mat('#8a5a34','wood');
        const sky=S.picture(16,256,(g,w,h)=>{
          const day=c.option==='angelus'?['#3b4a86','#f0a868','#ffd9a0']:c.option==='silent'?['#0e1636','#26346a','#4a5a94']:['#4f93d2','#a9d3ee','#e9f4f8'];
          const f=g.createLinearGradient(0,0,0,h);day.forEach((k,i)=>f.addColorStop(i/2,k));g.fillStyle=f;g.fillRect(0,0,w,h);});
        S.part(S.scene,new THREE.PlaneGeometry(40,26),S.ownMat({map:sky}),0,5,-7);
        if(c.option==='silent')for(let i=0;i<26;i++)S.ball(S.scene,.02+.02*(i%3),S.mat('#fff6d8','glow'),Math.sin(i*7.3)*4.6,2+((i*2.7)%6.5),-6.8);
        // A wall with three tall openings.
        for(const x of [-3.6,-1.15,1.15,3.6])S.box(S.scene,x<-3||x>3?2.6:.62,9,.4,stone,x,3.4,-1.9);
        S.box(S.scene,9.6,1.7,.4,stone,0,.2,-1.9);S.box(S.scene,9.6,2.2,.4,stone,0,HANG+1.22,-1.9);
        for(const x of [-2.3,0,2.3])for(let k=0;k<3;k++)S.box(S.scene,1.75,.05,.26,dark,x,1.35+k*.3,-1.85,.6);
        for(const s of [-1,1])S.box(S.scene,.4,9,8,stone,s*3.6,3.4,1);
        // The frame the bells hang from.
        for(const z of [-.42,.5])S.box(S.scene,7,.24,.2,wood,0,HANG+.04,z);
        for(const s of [-1,1])S.box(S.scene,.22,.22,3,wood,s*(n===1?1.2:laneX(n-1)+.62),HANG+.22,0);
        const {hemi,sun}=S.scene.userData.lights;sun.position.set(2.5,1.5,6);sun.intensity=c.option==='silent'?.75:1.15;hemi.intensity=c.option==='silent'?.42:.7;
        sun.target.position.set(0,4,0);
      }
      function makeBell(i){
        const x=laneX(i),r=n===1?.62:[.4,.36,.325,.29][i],colour=n===1?LANES[2]:LANES[i],gold=S.mat('#c89a3c','gold');
        const swing=S.group(S.scene,x,HANG,.04),bell=S.group(swing);
        S.box(bell,r*1.5,.13,.15,S.mat('#6a4226','wood'),0,-.05,0);
        S.lathe(bell,[[r*.94,-r*2],[r,-r*1.98],[r*.94,-r*1.75],[r*.74,-r*1.3],[r*.62,-r*.8],[r*.52,-r*.42],[r*.3,-r*.27],[0,-r*.24]],gold);
        S.lathe(bell,[[r*.9,-r*1.97],[r*.68,-r*1.3],[r*.55,-r*.8],[0,-r*.5]],S.ownMat({color:'#4a3413',side:THREE.DoubleSide,roughness:.6},false));
        S.ring(bell,r*.8,.012,gold,0,-r*1.42,0,Math.PI/2);
        const clapper=S.group(bell,0,-r*.5,0);S.tube(clapper,.014,.014,r*1.25,S.mat('#4d4438'),0,-r*.62,0);S.ball(clapper,r*.16,S.mat('#4d4438'),0,-r*1.32,0);
        const wheel=S.ring(bell,r*1.05,.022,S.mat('#a8743f','wood'),r*.86,-.06,0,0,Math.PI/2);wheel.castShadow=false;
        // The rope, with the woolly striped grip that ringers hold.
        const rope=S.group(S.scene,x,0,0);
        S.tube(rope,.014,.014,TOP+1,S.mat('#efe2c4'),0,(TOP+1)/2+.5,0);
        const stripes=S.picture(16,128,(g,w,h)=>{for(let k=0;k<8;k++){g.fillStyle=k%2?'#fffaf0':colour;g.fillRect(0,k*h/8,w,h/8);}});
        const grip=S.part(rope,new THREE.CylinderGeometry(.052,.052,.62,16),S.ownMat({map:stripes,roughness:1},false),0,HIT-.42,0);
        S.tube(rope,.014,.014,1.2,S.mat('#efe2c4'),0,HIT-1.3,0);
        const m=S.ownMat({color:colour}),target=S.ring(S.scene,.2,.026,m,x,HIT,.03),fill=S.ownMat({color:colour,transparent:true,opacity:.16,depthWrite:false});
        const disc=S.part(S.scene,new THREE.CircleGeometry(.19,28),fill,x,HIT,.01);
        const waves=[0,1].map(()=>{const w=S.ownMat({color:'#fff1bf',transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}),o=S.part(S.scene,new THREE.RingGeometry(.94,1,40),w,x,HANG-r*1.3,.5);return {o,w,at:9};});
        const spot=S.spot(V(x,HIT-(low?.68:.98),0),n===1?'Pull':String(i+1),()=>{pull(i);release(i);},{kind:'lane',hold:on=>on?pull(i):release(i),aria:n===1?'Pull the rope':'Pull rope '+(i+1)+(i===0?', the lowest bell':i===3?', the highest bell':'')});
        const pop=S.spot(V(x,HIT+.5,.05),'Good',null,{kind:'pop'});
        return {i,x,r,colour,swing,bell,clapper,rope,grip,target,m,disc,fill,waves,pop,popAt:9,spot,angle:0,speed:0,tug:0,flash:0,peal:0};
      }
      function strike(b,midi,gain){
        sound('towerBell',midi,gain);
        b.speed+=b.speed>=0?2.6:-2.6;b.flash=1;
        const w=b.waves.sort((p,q)=>q.at-p.at)[0];w.at=0;
      }
      function say(b,text,kind=''){b.pop.say(text);b.pop.el.classList.remove('best','poor');if(kind)b.pop.el.classList.add(kind);b.pop.mark('show');b.popAt=0;}
      function pull(lane){
        if(phase!=='ring'||over||state.done||lane<0||lane>=n)return;
        const b=bells[lane];state=practiceBellsPull(state,lane);b.tug=1;
        const last=state.last;seen=state.seq;
        if(last.kind==='stray'){sound('thud');say(b,still?'Not this one':'Too soon','poor');return;}
        strike(b,last.midi,last.kind==='perfect'?.24:.2);
        say(b,last.kind==='perfect'?still?'Yes':'Perfect':last.early?'A bit early':'A bit late',last.kind==='perfect'?'best':'');
        S.burst(V(b.x,HIT,.1),b.colour,last.kind==='perfect'?16:9);
        if(state.streak&&state.streak%12===0)flyDove();
        tell();
      }
      function release(lane){
        const was=state.holding;state=practiceBellsRelease(state,lane);
        if(was&&!state.holding&&!over){say(bells[lane],'Let go early','poor');}
      }
      function flyDove(){
        const side=Math.random()<.5?-1:1;
        if(!dove){
          const g=S.group(),white=S.ownMat({color:'#ffffff',side:THREE.DoubleSide});S.ball(g,.07,white,0,0,0).scale.set(1.9,.8,.8);S.ball(g,.04,white,.14,.05,0);
          dove={g,wings:[-1,1].map(s=>{const w=S.group(g);S.part(w,new THREE.PlaneGeometry(.12,.26),white,0,0,s*.15,Math.PI/2);return w;})};
        }
        dove.side=side;dove.at=0;
      }
      function tell(){
        const asked=state.notes.filter(x=>!x.auto),at=asked.filter(x=>state.marks[x.i]).length;
        c.progress(Math.floor(at/asked.length*10+1e-6),10);
        if(c.option!=='angelus'&&!still)c.task(tune.name,state.streak>=4?state.streak+' in a row':'Pull as the light reaches the ring.');
      }
      // Without timing the next rope is also named, for anyone who cannot see it glow.
      let named=-1;
      function name(){
        const w=bellPending(state);if(!w||w.i===named||state.time<w.t-state.lead)return;
        const asked=state.notes.filter(x=>!x.auto);named=w.i;
        c.task(tune.name,'Pull the glowing rope: number '+(w.lane+1)+'. Bell '+(asked.indexOf(w)+1)+' of '+asked.length+'.');
      }
      // The Angelus is prayed between the strokes.
      function pray(){
        const next=state.notes.find(x=>!state.marks[x.i]),section=next?next.section:state.sections;
        const resting=next&&section>0&&next.t-state.time>(still?0:state.lead*.8)&&!still,key=section+(resting?'r':'');
        if(key===shownSection)return;
        shownSection=key;
        if(!next)c.task('Let us pray\u2026','');
        else if(resting)c.task(tune.words[section-1].split(': ')[0]+':',tune.words[section-1].split(': ')[1]);
        else c.task(section<3?'Three slow strokes.':'Now nine strokes.',still&&section?tune.words[section-1]:section===0?'Pull the rope as the light reaches the ring.':'');
      }
      const begin=()=>{
        phase='ring';c.say('');c.wide();if(still)c.task(tune.name,'Pull the glowing rope. The music waits for you.');tell();
        if(c.option!=='angelus'&&c.option!=='call')sound('organ',[tune.root-12,tune.root-5,tune.root],state.lead+.4,.03);
      };
      // Bells are not rung on every day of the year.
      const days=c.option==='call'?practiceBellDays(c.seed):[];
      let day=0,dayPoints=0;
      function askDay(){
        const d=days[day];
        c.progress(0,10);c.task(d.when,'Do you ring the tower bells?');
        c.dock([{text:'Ring them',kind:'do',act:()=>answerDay(true)},{text:'Keep them silent',act:()=>answerDay(false)}],{columns:2});
      }
      function answerDay(ring){
        const d=days[day],ok=ring===d.ring;day++;
        if(ok)dayPoints++;
        details.push({correct:ok,text:d.when.replace(/\.$/,'')+': '+(d.ring?'ring. ':'keep silent. ')+d.why,ref:d.ref});
        c.cue(ok?'ok':'bad');c.say((ok?'Yes. ':'No. ')+d.why+cite(d.ref),ok?'ok':'bad');
        if(ok&&d.ring)strike(bells[0],tune.root,.2);
        c.next(()=>{c.say('');if(day<days.length)askDay();else begin();},day<days.length?'Next':'Now ring for Mass');
      }
      if(days.length)askDay();else begin();

      const nearest=x=>{
        let best=0,gap=Infinity;
        bells.forEach((b,i)=>{const p=V(b.x,HIT,0).project(S.cam),d=Math.abs((p.x+1)/2*S.size.w-x);if(d<gap){gap=d;best=i;}});return best;
      };
      const fingers=new Map(),KEYS={d:0,f:1,j:2,k:3,ArrowLeft:0,ArrowDown:1,ArrowUp:2,ArrowRight:3};
      return {
        multi:true,keyUp:true,
        down(x,y,id){if(phase!=='ring')return;const lane=nearest(x);fingers.set(id,lane);pull(lane);},
        up(id){if(fingers.has(id)){release(fingers.get(id));fingers.delete(id);}},
        leave(){if(state.holding)release(state.holding.lane);},
        key(k,down){
          if(phase!=='ring')return false;
          const lane=n===1&&(k===' '||k==='Enter')?0:/^[1-4]$/.test(k)?Number(k)-1:n===1&&k in KEYS?0:KEYS[k];
          if(lane===undefined||lane>=n)return false;
          if(down)pull(lane);else release(lane);
          return true;
        },
        update(dt){
          if(phase==='ring'&&!over){
            state=practiceBellsTick(state,dt);
            if(state.seq!==seen){
              seen=state.seq;const last=state.last,b=bells[last.lane];
              if(last.kind==='auto')strike(b,last.midi,.13);
              else if(last.kind==='missed'){say(b,'Missed','poor');falling.push({x:b.x,y:HIT-.25,at:0});tell();}
            }
            if(still&&n>1&&!state.done)name();
            if(c.option==='angelus')pray();
            else if(c.option!=='call'&&state.time-droneAt>4.4&&state.time>=0&&state.time<state.notes[state.notes.length-1].t){droneAt=state.time;sound('organ',[tune.root-12,tune.root-5,tune.root],4.6,.028);}
            if(state.done){
              over=true;c.progress(10,10);c.task(state.best===state.notes.filter(x=>!x.auto).length?'Not one bell missed!':'Well rung!','');
              flyDove();for(const b of bells)b.speed+=2;
              const r=practiceBellsResult(state);
              c.later(1700,()=>c.finish({correct:r.correct+dayPoints,total:r.total+days.length,details,note:state.best===state.notes.filter(x=>!x.auto).length?'You rang every bell in time.':'Longest run without a miss: '+state.best}));
            }
          }
          // Lights on the ropes.
          let used=0;for(const t of tails)t.t.visible=false;
          let tail=0;
          if(phase==='ring')for(const note of state.notes){
            const left=note.t-state.time,held=state.holding?.i===note.i;
            if(held||note.hold&&!state.marks[note.i]&&left<state.lead){
              const t=tails[tail++];
              if(t){
                const y0=held?HIT:HIT+Math.max(0,left)*FALL,y1=Math.min(TOP,HIT+(note.t+note.hold-state.time)*FALL);
                if(y1>y0+.02){t.t.visible=true;t.t.position.set(laneX(note.lane),(y0+y1)/2,.05);t.t.scale.y=y1-y0;t.m.color.copy(S.tint(held?'#fff3c4':bells[note.lane].colour));}
              }
            }
            if(state.marks[note.i]||left>state.lead||used>=pool.length)continue;
            const p=pool[used++],y=HIT+left*FALL,size=note.auto?.055:.125,wait=still&&left<=.001;
            p.g.visible=true;p.g.position.set(laneX(note.lane),y,.09);p.g.scale.setScalar(size*Math.min(1,(state.lead-left)*5+.15)*(wait?1.1+Math.sin(S.clock*7)*.12:1));
            p.core.color.copy(S.tint(note.auto?'#f2ead6':bells[note.lane].colour));p.edge.color.copy(S.tint(note.auto?'#cdbf9f':'#ffffff'));
          }
          for(;used<pool.length;used++)pool[used].g.visible=false;
          for(const f of falling.splice(0)){S.bit(V(f.x,f.y,.1),V((Math.random()-.5)*.4,-.4,.2),{colour:'#8d92a3',life:.7,size:.09,fall:4});}
          const wanted=still&&phase==='ring'?bellPending(state):null;
          for(const b of bells){
            // A bell is a heavy pendulum; its clapper lags behind.
            b.speed+=(-15*b.angle-1.15*b.speed)*dt;b.speed=Math.max(-3.6,Math.min(3.6,b.speed));b.angle+=b.speed*dt;
            b.swing.rotation.x=b.angle;b.clapper.rotation.x=-b.angle*.55-b.speed*.07;
            if(state.holding?.lane===b.i&&!over){
              b.peal-=dt;b.tug=.6+Math.sin(S.clock*9)*.3;
              if(b.peal<=0){b.peal=.42;if(state.time>state.notes[state.holding.i].t+.3){strike(b,state.holding.midi,.15);S.burst(V(b.x,HIT,.1),b.colour,6);}}
            }else b.peal=.42;
            b.tug=Math.max(0,b.tug-dt*3.4);b.rope.position.y=-Math.sin(Math.min(1,b.tug)*Math.PI)*.24;
            b.flash=Math.max(0,b.flash-dt*3);
            const glow=wanted&&wanted.lane===b.i&&wanted.t-state.time<.3;
            b.target.scale.setScalar(1+b.flash*.35+(glow?.12+Math.sin(S.clock*7)*.08:0));b.fill.opacity=.16+b.flash*.6+(glow?.3:0);
            b.popAt+=dt;if(b.popAt>.6)b.pop.mark('show',false);
            for(const w of b.waves){w.at+=dt;const k=w.at/.9;w.w.opacity=k<1?(1-k)*.55:0;w.o.scale.setScalar(b.r*(1+k*1.6));}
          }
          if(dove){
            dove.at+=dt;const k=dove.at/2.6;dove.g.visible=k<1;
            dove.g.position.set(dove.side*(-3+6*k),3.1+Math.sin(k*5)*.35+k,-1.1);dove.g.rotation.y=dove.side<0?Math.PI:0;
            dove.wings.forEach((w,i)=>{w.rotation.x=(i?-1:1)*Math.sin(dove.at*16)*.8;});
          }
        }
      };
    }
  };

  // ---------- MG16: Ring the altar bell ----------
  const altarBell={
    how:['Kneel by the altar with the bell. Watch the Priest and listen to the prayer.','Ring when he holds his hands over the gifts, when he shows the Host, and when he shows the chalice.','Not too early: wait until he really does it.'],
    note:'The Missal asks for the bell a little before the consecration \u201Cwhen appropriate\u201D, and at the showing of the Host and the chalice \u201Caccording to local custom\u201D. Your parish may do it a little differently. The prayers are shortened.',
    options:[{key:'option',label:'Which prayer?',value:'ii',values:Object.entries(PRACTICE_BELL_PRAYERS)},{key:'pace',...paceOption()}],
    start(c){
      const S=c.S,V=S.V,still=c.pace==='assisted',helped=c.pace!=='standard'&&!c.rules.quiet;
      let state=practiceAltarBell(c.option,c.pace,c.seed,c.rules.quick),shown=-1,ringing=0,over=false,sayAt=0,started=1.2,raised=0,rise=0;
      PracticeStage.church(S,{wall:-2.7});
      const altar=F.altar(S);altar.position.set(0,0,-.35);
      for(const x of [-.78,.78]){const k=P.candle(S,.24);k.position.set(x,.99,-.5);S.scene.add(k);}
      const chalice=P.cup(S,true),paten=P.paten(S,false),missal=P.missal(S);
      chalice.position.set(.16,.99,-.3);paten.position.set(-.1,.99,-.28);missal.position.set(-.5,1.0,-.42);missal.rotation.y=Math.PI;missal.scale.setScalar(.75);S.scene.add(chalice,paten,missal);
      const host=new THREE.Group();S.tube(host,.1,.1,.012,S.mat('#fbf3dc'));
      const inHand={host,chalice:P.cup(S,true),bread:P.paten(S,true)};
      const priest=S.person({...vestFor('Priest'),seed:'bellP',x:0,z:-1.02});
      // Two other servers kneel at the sides; the player has the bell.
      for(const s of [-1,1]){const p=S.person({...vestFor('Server'),seed:'bellS'+s,x:s*1.02,z:.35,turn:Math.PI-s*.45});p.set('kneel');}
      const halo=S.part(S.scene,new THREE.CircleGeometry(.42,40),S.ownMat({color:'#ffe9a0',transparent:true,opacity:0,depthWrite:false}),0,1.9,-1.15);
      const hold=S.group(S.scene,.0,.38,1.35),bell=P.handBell(S);bell.scale.setScalar(1.35);hold.add(bell);
      const fist=PracticeStage.hand(S,1,'');fist.scale.setScalar(1.15);fist.rotation.set(.25,.95,.5);fist.position.set(.1,.415,.05);hold.add(fist);
      S.tap(hold,()=>ring());
      const waves=[0,1,2].map(()=>{const m=S.ownMat({color:'#ffd35c',transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}),o=S.part(S.scene,new THREE.RingGeometry(.92,1,40),m,0,.55,1.4);return {o,m,at:9};});
      S.view({at:[0,1.17,-.1],dir:[0,.17,1],w:2.3,h:2.35,d:.55},1);S.orbit.maxYaw=.3;S.orbit.maxPitch=.12;
      function pose(beat){
        const p=beat.pose,at=n=>/^(bread|host)/.test(n);
        priest.set('stand',p==='orans',p==='over'?'hands extended over the gifts':p==='genuflect'?'genuflects':p==='breadBow'||p==='cupBow'?'bows':'');
        const cup=/^cup|chalice|both/.test(p),bread=at(p),held=[...(bread?['host']:[]),...(p==='both'?['bread']:[]),...(cup?['chalice']:[])];
        priest.hold(Object.fromEntries(held.map(n=>[n,inHand[n]])));
        chalice.visible=!cup;paten.visible=p!=='both';
        raised=p==='host'?.78:p==='chalice'?.66:p==='both'?.3:.04;
      }
      function ask(){
        const beat=state.beats[state.index];c.progress(state.index,state.beats.length);
        const show=words=>c.task(words?'\u201C'+words+'\u201D':'(Silence)',helped?beat.action:'Do you ring the bell now?');
        show(beat.words);
        // The words are heard, and the next moment waits until they are finished.
        if(started<=0||still)c.voice.say(practiceBellVoices(beat),show);
        if(still)c.dock([{text:'Ring the bell',kind:'primary',icon:'bell',act:ring},{text:'Stay silent',act:()=>{state=practiceAltarBellAct(state,'silent');tell(true);}}],{columns:2});
      }
      function tell(force){
        if(state.ok===false&&(force||state.message)){c.say(state.message,'bad');sayAt=3.2;c.cue('bad');}
        else if(state.ok&&state.message){c.say(state.message,'ok');sayAt=2.6;}
        state={...state,message:'',ok:null};
      }
      function ring(){
        if(over||state.done||started>0)return;
        const beat=state.beats[state.index],was=state.rung[state.index];
        ringing=1;c.cue('altarBell');for(let i=0;i<3;i++)waves[i].at=-i*.16;
        state=practiceAltarBellAct(state,'ring');
        if(!was&&beat.ring===true)S.burst(V(0,.75,1.4),'#ffe27a',14);
        tell();
      }
      if(!still)c.dock([{text:'Ring the bell',kind:'primary hold',icon:'bell',once:true,hold:on=>{c.pressed(on);if(on)ring();}}],{columns:1});
      c.voice.prepare(state.beats.flatMap(practiceBellVoices));
      ask();
      return {
        keyUp:!still,leave(){c.pressed(false);},
        key(k,down){if(still||k!==' '&&k!=='Enter')return false;c.pressed(down);if(down)ring();return true;},
        update(dt){
          if(started>0){started-=dt;if(started<=0&&!still)c.voice.say(practiceBellVoices(state.beats[0]));}
          else if(!over){
            const seq=state.seq,index=state.index;state=practiceAltarBellTick(state,dt,c.voice.speaking);
            if(state.index!==index&&state.seq!==seq)tell();
          }
          if(state.done&&!over){
            over=true;c.progress(state.beats.length,state.beats.length);c.task('\u201CAmen.\u201D','The Eucharistic Prayer has ended.');c.dock([]);c.voice.say([['ppl','Amen.']]);
            c.later(2000,()=>c.finish(practiceAltarBellResult(state)));
          }else if(!over&&state.index!==shown){shown=state.index;pose(state.beats[shown]);if(shown)ask();}
          if(sayAt>0){sayAt-=dt;if(sayAt<=0)c.say('');}
          // The Host and chalice rise slowly, so that the right moment can be seen coming.
          rise+=(raised-rise)*Math.min(1,dt*3);priest.lift(rise);
          halo.material.opacity=Math.max(0,Math.min(.5,(rise-.35)*1.4));halo.position.y=1.2+rise;
          ringing=Math.max(0,ringing-dt*1.1);
          hold.rotation.z=Math.sin(S.clock*34)*.32*Math.min(1,ringing*1.6);hold.position.y=.38+(ringing>0?.05:0);
          for(const w of waves){w.at+=dt;const k=w.at/.7;w.m.opacity=k>0&&k<1?(1-k)*.8:0;w.o.scale.setScalar(.18+Math.max(0,k)*.5);}
        }
      };
    }
  };

  // ---------- MG09: Sound desk ----------
  // The slides look the same on the wall and in the row the player picks from. Hymn words differ in every
  // parish, so a hymn shows a note and plain lines.
  const DESK_SLIDES={
    'Entrance hymn':['#7a4a12','#3d2408'],'Offertory hymn':['#2f6b45','#133420'],'Communion hymn':['#7c2f4a','#3c1222'],'Closing hymn':['#1f5f86','#0d2c42'],
    'Gloria':['#a57a12','#553c04','Glory to God in the highest'],'Psalm response':['#5a3f8c','#2a1b49','The Lord is my shepherd'],
    'Creed':['#28467f','#101f40','I believe in one God'],'The Lord\u2019s Prayer':['#8a2f27','#431310','Our Father\u2026']
  };
  function drawDeskSlide(g,w,h,title=''){
    const [top,bottom,words]=DESK_SLIDES[title]||['#131c2c','#0a0f19'];
    const sky=g.createLinearGradient(0,0,w,h);sky.addColorStop(0,top);sky.addColorStop(1,bottom);
    g.fillStyle=sky;g.fillRect(0,0,w,h);g.textAlign='center';
    if(!title){g.fillStyle='#3a4a66';g.fillRect(w/2-5,h/2-46,10,92);g.fillRect(w/2-30,h/2-22,60,10);return;}
    g.fillStyle='#fff';g.font='bold 44px Georgia, serif';g.fillText(title,w/2,66,w-28);
    g.fillStyle='#ffd97a';g.fillRect(w/2-45,84,90,4);
    if(words){g.font='italic 30px Georgia, serif';g.fillText(words,w/2,132,w-28);}
    else{g.beginPath();g.ellipse(w/2-14,136,10,7.5,-.3,0,7);g.ellipse(w/2+18,131,10,7.5,-.3,0,7);g.fill();g.fillRect(w/2-7,104,3.5,33);g.fillRect(w/2+25,99,3.5,33);g.beginPath();g.moveTo(w/2-7,104);g.lineTo(w/2+28.5,98);g.lineTo(w/2+28.5,106);g.lineTo(w/2-7,112);g.fill();}
    g.fillStyle='#ffffffa6';for(const [i,l] of [270,210].entries())g.fillRect((w-l)/2,166+i*26,l,9);
  }
  function deskSlidePicture(title){
    const canvas=document.createElement('canvas');canvas.width=384;canvas.height=232;canvas.setAttribute('aria-hidden','true');
    drawDeskSlide(canvas.getContext('2d'),384,232,title);return canvas;
  }
  const desk={
    how:['Read what comes next in the Mass.','Slide up only the faders that are needed, and tap the slide for the screen. Leave the rest down.','Tap \u201CReady\u201D before the clock runs out.'],
    note:'Every church has its own sound system. Here one fader is the Priest\u2019s microphone, one is at the ambo, and one is the music.',
    option:paceOption(),
    start(c){
      const S=c.S,V=S.V,still=c.option==='assisted',moments=practiceDeskRound(c.seed,c.rules.count),quick=c.rules.quick||1,limit=(c.option==='standard'?8:15)/quick,squealTime=(c.option==='standard'?4:7)/quick;
      PracticeStage.church(S,{wall:-5.2,windows:false,crucifix:false});
      const cross=P.procCross(S,2);cross.position.set(-1.3,0,-4.5);S.scene.add(cross);
      const altar=F.altar(S);altar.position.set(0,0,-3.5);
      const ambo=F.ambo(S);ambo.position.set(-1.45,0,-3.1);ambo.rotation.y=.2;
      const chair=F.chair(S);chair.position.set(1.45,0,-3.9);
      for(const x of [-.75,.75]){const k=P.candle(S,.24);k.position.set(x,.99,-3.6);S.scene.add(k);}
      const priest=S.person({...vestFor('Priest'),seed:'deskP',x:1.45,z:-3.35}),lector=S.person({vest:'lay',seed:'deskL',x:-2.3,z:-2.2,turn:Math.PI}),pews=[];
      for(const [z,shift] of [[-1.1,.1]]){
        S.box(S.scene,4.6,.07,.42,S.mat('#8a5a34','wood'),0,.45,z);S.box(S.scene,4.6,.5,.06,S.mat('#8a5a34','wood'),0,.68,z+.24);
        for(let i=0;i<4;i++)pews.push(S.person({vest:'lay',seed:'desk'+z+i,x:(i-1.5)*1.05+shift-.15,z,turn:Math.PI}));
      }
      // The screen on the wall.
      const slide=S.picture(384,232,drawDeskSlide);
      S.box(S.scene,2.1,1.3,.06,S.mat('#20242c'),0,2.12,-5.0);S.part(S.scene,new THREE.PlaneGeometry(1.96,1.18),S.ownMat({map:slide}),0,2.12,-4.95);
      // The desk, tilted towards the player.
      // It is larger on a low screen, where the scene is small.
      const low=S.size.h<620,board=S.group(S.scene,0,low?.9:.98,low?1.95:1.75);board.rotation.x=.62;board.scale.setScalar(low?1.45:1);board.updateMatrixWorld(true);
      S.box(board,2.3,.1,1.24,S.mat('#2b313b'),0,-.06,0);S.box(board,2.36,.06,1.3,S.mat('#6a4226','wood'),0,-.12,0);
      S.box(S.scene,2.2,.9,.5,S.mat('#6a4226','wood'),0,.4,1.45);
      const LOW=.36,HIGH=-.3,colours={priest:'#e9edf2',ambo:'#f0b429',music:'#4b9bea'};
      const channels=PRACTICE_DESK_CHANNELS.map((ch,i)=>{
        const x=(i-1)*.7,g=S.group(board,x,0,.05);
        S.box(g,.05,.02,.84,S.mat('#0f1319'),0,0,(LOW+HIGH)/2);
        for(let k=0;k<6;k++)S.box(g,.2,.012,.012,S.mat('#59616e'),0,-.004,LOW+(HIGH-LOW)*k/5);
        const meter=Array.from({length:6},(_,k)=>{const m=S.ownMat({color:'#30363f'});S.box(g,.06,.025,.085,m,.22,0,LOW-.03+(HIGH-LOW)*k/5.6);return m;});
        const knob=S.group(g,0,.03,LOW),face=S.ownMat({color:colours[ch.id],roughness:.5},false);
        S.box(knob,.25,.09,.15,face,0,.03,0);S.box(knob,.25,.012,.02,S.mat('#15181d'),0,.082,0);
        const pad=S.part(g,new THREE.PlaneGeometry(.66,1.1),S.ownMat({transparent:true,opacity:0,depthWrite:false}),0,.05,-.02,-Math.PI/2);
        const c1={...ch,g,knob,face,meter,value:0,goal:0,x};
        S.tap(pad,()=>flip(c1));
        c1.spot=S.spot(board.localToWorld(V(x,.05,low?.69:.66)),ch.name,()=>flip(c1),{kind:low?'place small':'place'});
        return c1;
      });
      S.view({at:[0,low?1.05:1.27,-.6],dir:[0,.46,1],w:2.75,h:low?4.5:4.25,d:1.7},1);S.orbit.on=false;
      let index=0,stage='set',waited=0,left=limit,chosen='',drag=null,correct=0,total=0,music=false,squealAt=0,squealing=null;
      const details=[],up=()=>channels.filter(ch=>ch.goal>=.5).map(ch=>ch.id);
      function flip(ch){
        if(stage==='squeal'){if(ch===squealing)calm(true);else{c.cue('bad');c.say('Not that one. Look for the red fader.','bad');}return;}
        if(stage!=='set')return;
        ch.goal=ch.goal>=.5?0:1;c.cue('tick');paint();
      }
      function paint(){
        for(const ch of channels){const on=ch.goal>=.5;ch.spot.mark('chosen',on);ch.spot.el.setAttribute('aria-pressed',String(on));ch.spot.el.setAttribute('aria-label',ch.name+' fader, '+(ch===squealing?'squealing':on?'up':'down'));}
      }
      function place(m){
        // People go where the moment needs them.
        const at=m.id==='prayer'?[0,-4.15]:m.id==='gospel'?[-1.5,-3.55]:m.id==='blessing'?[1.45,-3.35]:m.id==='father'?[0,-4.15]:[1.45,-3.35];
        priest.set('stand');priest.go([[at[0],0,at[1]]],()=>{priest.root.rotation.y=at[0]<-1?.2:0;priest.set('stand',['collect','prayer','father'].includes(m.id));},2.4);
        const reads=['reading','psalm','prayers'].includes(m.id);
        lector.set('stand');lector.go(reads?[[-1.5,0,-3.6]]:[[-2.3,0,-2.2]],()=>{lector.root.rotation.y=reads?.2:Math.PI;lector.set('stand');},2.4);
        const posture={reading:'sit',psalm:'sit',offertory:'sit',prayer:'kneel',silence:'kneel',communion:'kneel'}[m.id]||'stand';for(const p of pews)p.set(posture);
      }
      function buttons(){
        const m=moments[index];
        const row=c.dock([...m.slides.map(s=>({text:s,picture:deskSlidePicture(s),id:s,kind:'slide',act:()=>{chosen=s;c.cue('tick');slide.redraw(s);show();}})),
          {text:'Ready',kind:'primary wide',act:judge}],{columns:m.slides.length||1}).slice(0,m.slides.length);
        const show=()=>{for(const b of row){const on=b.dataset.id===chosen;b.classList.toggle('chosen',on);b.setAttribute('aria-pressed',String(on));}};
        show();
      }
      function next(){
        const m=moments[index];stage='set';left=limit;waited=0;chosen='';
        c.progress(index,moments.length);c.task(m.name+': which faders go up?',m.cue+(m.slide?' Choose the slide too.':''));
        slide.redraw('');place(m);buttons();paint();
      }
      function judge(){
        if(stage!=='set')return;
        const m=moments[index],r=practiceDeskAnswer(m,up(),chosen),ok=r.correct===r.total;
        stage='live';correct+=r.correct;total+=r.total;details.push({correct:ok,text:r.text,ref:r.ref});
        c.cue(ok?'ok':'bad');
        c.say(ok?'Just right.'+cite(m.ref):[r.say,!r.slide?'The screen should show the '+m.slide.replace(/^The /,'')+'.':''].filter(Boolean).join(' '),ok?'ok':'bad');
        c.task(m.name,ok?'':r.text.replace(/^[^:]*: /,'').replace(/^./,x=>x.toUpperCase())+'.');
        for(const ch of channels){const need=m.live.includes(ch.id);ch.spot.mark('right',need&&!ok).mark('chosen',false);}
        // Heard as it was set, for a moment; then the desk is put right.
        const play=up().includes('music');if(play&&!music)sound('startTrack',m.name);if(!play&&music)sound('stopTrack',.8);music=play;
        c.dock([]);
        const goOn=()=>{
          for(const ch of channels){ch.goal=m.live.includes(ch.id)?1:0;ch.spot.mark('right',false);}
          const want=m.live.includes('music');if(want!==music){sound(want?'startTrack':'stopTrack',want?m.name:.8);music=want;}
          if(m.slide)slide.redraw(m.slide);
          if(m.squeal)c.later(900,()=>squeal(m));else c.later(ok?900:300,advance);
        };
        if(ok)c.later(700,goOn);else c.next(()=>{c.say('');goOn();});
      }
      function squeal(m){
        stage='squeal';squealing=channels.find(ch=>ch.id===m.live[0]);left=still?Infinity:squealTime;squealAt=0;
        c.say('');c.task('The '+squealing.name+' microphone squeals!','Quick: tap its red fader to turn it down a little.');c.dock([]);paint();
      }
      function calm(ok){
        const ch=squealing;squealing=null;stage='live';total++;if(ok)correct++;ch.goal=.7;ch.face.color.copy(S.tint(colours[ch.id]));paint();
        c.cue(ok?'ok':'bad');c.say(ok?'Quiet again. A microphone squeals when it is too loud or too near a loudspeaker.':'Too slow. Turn a squealing microphone down at once.',ok?'ok':'bad');
        details.push({correct:ok,text:'A microphone squeals: turn it down a little at once',ref:''});
        c.later(2300,advance);
      }
      function advance(){
        c.say('');index++;c.progress(index,moments.length);
        if(index<moments.length){next();return;}
        stage='end';c.task('Everything off. Well done!','');for(const ch of channels)ch.goal=0;if(music)sound('stopTrack',1);music=false;paint();
        c.later(1400,()=>c.finish({correct,total,details}));
      }
      // ---------- when something that is needed is still down ----------
      // First those who wait for it look round, up and back to the desk; then they wave and point to their ears.
      const EAR=[[.13,1.63,.07],[-.12,.95,-.1],[-.75,0,.6],.55],SHRUG=[[.44,1.16,.24],[.5,.12,.8],[.1,1,0],.15],WAVE=[[.24,1.86,.12],[.05,1,.1],[0,0,1],.05],REST=[[.2,.93,.04],[.05,-1,.12],[-1,0,.15],.3];
      const crowd=[{p:priest,home:null},{p:lector,home:null},...pews.map((p,i)=>({p,i,home:Math.PI}))].map(x=>({...x,k:0,wave:0}));
      const bubbles={
        priest:S.spot(priest.root,'Is this on?',null,{kind:'place off',dy:2.12}),lector:S.spot(lector.root,'Is this on?',null,{kind:'place off',dy:2.12}),
        people:S.spot(V(0,1.98,-1.1),'We can\u2019t hear!',null,{kind:'place off'})
      };
      function worry(dt){
        const m=moments[Math.min(index,moments.length-1)],wrong=stage==='set'||stage==='live'?m.live.filter(id=>channels.find(ch=>ch.id===id).goal<.5):[];
        const share=stage==='live'?1:still?waited/14:1-left/limit,level=!wrong.length||stage==='end'?0:share>.58?2:share>.3?1:0;
        const speaker=wrong.includes('priest')||wrong.includes('ambo')&&m.id==='gospel'?priest:wrong.includes('ambo')?lector:null,noMusic=wrong.includes('music');
        const busy=[priest,lector].some(p=>p.route.length);
        for(const x of crowd){
          const {p}=x,mine=p===speaker||noMusic&&p===priest,on=level&&!busy&&(x.home!==null||mine);
          // Not everybody turns round at once.
          const goal=on&&(level>1||x.i===undefined||x.i%2===(index%2))?1:0;
          x.k+=(goal-x.k)*Math.min(1,dt*5);x.wave+=((on&&level>1?1:0)-x.wave)*Math.min(1,dt*5);
          if(x.k<.01){if(x.moved){x.moved=false;p.extra={};if(x.home!==null)p.root.rotation.y=x.home;p.dirty=true;}continue;}
          x.moved=true;p.dirty=true;
          const k=x.k,w=x.wave,t=S.clock*7+(x.i||0)*2,swing=[[WAVE[0][0]+Math.sin(t)*.13,WAVE[0][1],WAVE[0][2]],[Math.sin(t)*.45,1,.1],WAVE[2],WAVE[3],k],calmHand=[...SHRUG,k];
          if(x.home===null){
            // The Priest or the lector faces the desk already.
            p.extra={look:[0,Math.sin(S.clock*1.7)*.3*(1-w)*k,.28*k],hands:{1:[...(w>.5?SHRUG:SHRUG),k],'-1':w>.5?swing:calmHand}};
          }else{
            const way=x.i<2?1:-1;p.root.rotation.y=x.home+way*k*.75;
            const kind=x.i%3;
            p.extra={look:[way*k*.75,way*k*.95,.3*k],hands:w>.5?kind===1?{1:[...SHRUG,k],'-1':[...SHRUG,k]}:{[way]:[...EAR,k],[-way]:kind===2?swing:[...REST,0]}:{[way]:noMusic?[...SHRUG,k]:[...EAR,k]}};
          }
        }
        bubbles.priest.mark('off',!(level>1&&speaker===priest&&!busy));bubbles.lector.mark('off',!(level>1&&speaker===lector&&!busy));
        const words=noMusic?'Where is the music?':'We can\u2019t hear!';if(bubbles.people.el.textContent!==words)bubbles.people.say(words);
        bubbles.people.mark('off',!(level>1&&!busy&&!(low&&speaker)));
      }
      next();
      const lit=(m,on,colour)=>m.color.copy(S.tint(on?colour:'#30363f'));
      return {
        // Drag a fader, or just tap it.
        down(x,y){
          const hit=S.hitAt(x,y);if(!hit)return false;
          const ch=channels.find(k=>k.g===hit.object.parent);if(!ch)return false;
          const a=ch.g.localToWorld(V(0,0,LOW)).project(S.cam),b=ch.g.localToWorld(V(0,0,HIGH)).project(S.cam);
          drag={ch,y,from:ch.goal,span:Math.max(30,Math.abs(a.y-b.y)/2*S.size.h),moved:false};return true;
        },
        move(x,y){
          if(!drag||stage!=='set')return;
          if(Math.abs(y-drag.y)>6)drag.moved=true;
          if(drag.moved){drag.ch.goal=drag.ch.value=Math.max(0,Math.min(1,drag.from+(drag.y-y)/drag.span));paint();}
        },
        up(){
          const d=drag;drag=null;if(!d)return;
          if(!d.moved)flip(d.ch);else if(stage==='set'){d.ch.goal=d.ch.goal>=.5?1:0;c.cue('tick');paint();}
        },
        key(k){
          const ch={p:'priest',a:'ambo',m:'music'}[k];
          if(ch){flip(channels.find(x=>x.id===ch));return true;}
          return false;
        },
        leave(){if(music){sound('stopTrack',.3);music=false;}},
        back(){if((stage==='live'||stage==='squeal')&&channels.some(ch=>ch.id==='music'&&ch.goal>=.5)){sound('startTrack',moments[index].name);music=true;}},
        stop(){if(music)sound('stopTrack',.3);},
        update(dt){
          if(stage==='set'){waited+=dt;if(!still){left-=dt;if(left<=0)judge();}}
          worry(dt);
          if(stage==='squeal'){
            squealAt-=dt;if(squealAt<=0){squealAt=1.1;c.cue('squeal');}
            squealing.face.color.copy(S.tint(Math.sin(S.clock*14)>0?'#ff3b2e':'#8f1f18'));
            left-=dt;if(left<=0)calm(false);
          }
          c.timer(stage==='set'&&!still||stage==='squeal'?left:null,stage==='squeal'?squealTime:limit);
          const m=moments[Math.min(index,moments.length-1)],live=stage==='live'||stage==='squeal';
          for(const ch of channels){
            if(drag?.ch!==ch||!drag.moved)ch.value+=(ch.goal-ch.value)*Math.min(1,dt*9);
            ch.knob.position.z=LOW+(HIGH-LOW)*ch.value;
            const loud=stage==='squeal'&&ch===squealing?1:live&&ch.value>.4&&m.live.includes(ch.id)?.55+Math.sin(S.clock*9+ch.x*4)*.3:live&&ch.value>.4?.18+Math.random()*.12:0;
            ch.meter.forEach((k,i)=>lit(k,loud*6>i+.3,i>4?'#ff5a3c':i>3?WAIT:GO));
          }
          if(live&&m.live.length&&Math.random()<dt*5){
            // Sound seen in the church: notes of light from whoever is heard.
            for(const id of m.live){
              const ch=channels.find(k=>k.id===id);if(ch.value<.4)continue;
              const at=id==='music'?V((Math.random()-.5)*3,1.6,-1.2):(id==='ambo'?m.id==='gospel'?priest:lector:priest).root.position.clone().add(V(0,1.75,.15));
              S.bit(at,V((Math.random()-.5)*.5,.7,.5),{colour:colours[id],life:1,size:.045,fall:0});
            }
          }
        }
      };
    }
  };
  return {MG09:desk,MG14:tower,MG16:altarBell};
})());
