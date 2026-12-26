'use strict';
// MG20 Watch the Priest: the player is a server who sees him from the side and must notice his small signs. It
// follows the same pattern as mass-game-practice-games.js; moments, signs and scoring live in mass-game-logic.js.
Object.assign(PracticeGames,(()=>{
  const {F,P,GOLD,GO,BAD,paceOption,vestFor}=PracticeGames.tools;
  const {BONES}=PeopleModels,BONE=Object.fromEntries(BONES.map((name,i)=>[name,i]));

  // ---------- a figure whose movements always flow ----------
  // The Mass figures change from one pose to the next. Here every joint has a goal and swings towards it like a
  // body with weight, so a sign can begin, change or break off at any time without a jump.
  // Arms: wrist, finger direction, palm direction and curl, written for the left hand as in PeopleModels.POSES.
  const arm=([w,d,n,curl])=>[...w,...d,...n,curl];
  const ARMS=Object.fromEntries(Object.entries({...PeopleModels.POSES,
    beckon:[[.3,1.2,.3],[.45,.35,.8],[-.15,1,-.2],.15],beckonIn:[[.27,1.24,.27],[.3,.75,.55],[-.15,.7,-.7],1.35],
    upward:[[.31,1.5,.24],[.3,1,.25],[-.2,.1,1],.1],ear:[[.25,1.6,-.01],[-.32,1,-.02],[-.75,-.1,.65],.25],
    bookShut:[[.035,1.16,.31],[-.05,.1,1],[-1,.15,0],.05],bookOpen:[[.13,1.16,.31],[-.1,.1,1],[-.25,1,0],.1],
    page:[[.06,1.08,.46],[-.2,-.3,.9],[-.3,-.9,0],.3],pageOver:[[-.12,1.14,.44],[-.4,-.1,.9],[-.6,-.7,0],.3],
    wave:[[.27,1.42,.24],[.35,1,.2],[-.1,0,1],.1],waveIn:[[.2,1.44,.24],[-.25,1,.2],[-.1,0,1],.1],
    blessUp:[[.1,1.55,.38],[0,.95,.3],[-.7,0,.7],.1],blessDown:[[.1,1.2,.38],[0,.95,.3],[-.7,0,.7],.1],
    blessLeft:[[-.03,1.37,.38],[0,.95,.3],[-.7,0,.7],.1],blessRight:[[.26,1.37,.38],[0,.95,.3],[-.7,0,.7],.1]
  }).map(([name,pose])=>[name,arm(pose)]));
  const ANGLES=['headYaw','headPitch','headRoll','turn','bend','eyeYaw','eyePitch','sit','walk'];
  const rest=()=>({left:ARMS.prayer,right:ARMS.prayer,...Object.fromEntries(ANGLES.map(k=>[k,0]))});
  function actor(S,{look,level,x=0,z=0,yaw=0,eyes=false,seat=.535,back=.42}){
    const figure=PeopleModels.createFigure({app:PeopleModels.appearance(look),level,castShadow:true}),b=figure.bones,root=figure.root;
    root.position.set(x,0,z);root.rotation.y=yaw;S.scene.add(root);
    const now={...rest(),left:ARMS.prayer.slice(),right:ARMS.prayer.slice()},speed={left:Array(10).fill(0),right:Array(10).fill(0),...Object.fromEntries(ANGLES.map(k=>[k,0]))};
    const from=b.map(()=>new THREE.Quaternion()),hips=S.V(),extra=new THREE.Quaternion(),euler=new THREE.Euler();
    const balls=eyes?eyeballs(S,figure):[];
    let fresh=true,pace=0;
    const a={figure,root,x,z,goal:rest(),
      go(to,then){a.x=to;a.then=then;},
      dispose(){S.scene.remove(root);PeopleModels.dispose(figure);},
      update(dt){
        // Along the way he walks; elsewhere he stands or sits a little further back.
        const gap=a.x-root.userData.walked;
        const step=Math.sign(gap)*Math.min(Math.abs(gap),.85*dt*Math.min(1,now.walk*1.4+.05));
        root.userData.walked+=step;pace+=Math.abs(step)/1.35;a.goal.walk=Math.abs(gap)>.05?1:0;
        if(a.then&&Math.abs(gap)<.05){const then=a.then;a.then=null;then();}
        if(fresh){for(const k of ANGLES)now[k]=a.goal[k];now.left=a.goal.left.slice();now.right=a.goal.right.slice();fresh=false;}
        for(let left=dt;left>0;left-=1/60){
          const h=Math.min(left,1/60),pull=(value,goal,v,w)=>v+(w*w*(goal-value)-2*w*v)*h;
          for(const k of ANGLES){speed[k]=pull(now[k],a.goal[k],speed[k],/^eye/.test(k)?14:k==='sit'?4:k==='bend'?5:8);now[k]+=speed[k]*h;}
          for(const side of ['left','right'])for(let i=0;i<10;i++){speed[side][i]=pull(now[side][i],a.goal[side][i],speed[side][i],7.5);now[side][i]+=speed[side][i]*h;}
        }
        const sit=Math.max(0,Math.min(1,now.sit)),walk=Math.max(0,Math.min(1,now.walk));
        const grip=v=>[v.slice(0,3),v.slice(3,6),v.slice(6,9),v[9]],opts={seat,hold:{hands:{1:grip(now.left),[-1]:grip(now.right)},at:{}}};
        const other=sit>.002?['sit',false,sit]:walk>.002?['stand',true,walk]:null;
        if(other&&other[2]<.998){
          PeopleModels.pose(figure,'stand','',1,false,false,opts);
          b.forEach((bone,i)=>from[i].copy(bone.quaternion));hips.copy(b[BONE.hips].position);
          PeopleModels.pose(figure,other[0],'',pace,other[1],false,opts);
          b.forEach((bone,i)=>{extra.copy(bone.quaternion);bone.quaternion.copy(from[i]).slerp(extra,other[2]);});
          b[BONE.hips].position.lerpVectors(hips,b[BONE.hips].position.clone(),other[2]);
        }else PeopleModels.pose(figure,other?other[0]:'stand','',pace,!!other&&other[1],false,opts);
        const add=(name,x,y,zz=0)=>b[BONE[name]].quaternion.multiply(extra.setFromEuler(euler.set(x,y,zz,'YXZ')));
        add('spine',now.bend*.5,now.turn*.5);add('chest',now.bend*.5+Math.sin(S.clock*1.5+x)*.008,now.turn*.5);
        add('neck',now.headPitch*.4,now.headYaw*.4,now.headRoll*.4);add('head',now.headPitch*.6,now.headYaw*.6,now.headRoll*.6);
        root.position.x=root.userData.walked-Math.sin(root.rotation.y)*back*sit;root.position.z=z-Math.cos(root.rotation.y)*back*sit;
        for(const ball of balls)ball.rotation.set(now.eyePitch,now.eyeYaw,0,'YXZ');
      }};
    root.userData.walked=x;
    return a;
  }
  // Eyes that can move. The figures' own eyes are painted on, so eyeballs a hair larger are laid over them; their
  // place is found from the pupils, which are the darkest points in the middle of each eye.
  function eyeballs(S,figure){
    const spots=[];
    for(const m of [1,-1]){
      let best=null;
      for(const mesh of figure.meshes){
        const part=mesh.userData.peoplePart,p=part.geometry.attributes.position,c=part.geometry.attributes.color;
        if(part.region!=='head')continue;
        for(let i=0;i<p.count;i++){
          if(Math.abs(p.getY(i)-1.76)>.004||p.getX(i)*m<.02||p.getX(i)*m>.045||p.getZ(i)<.03)continue;
          // This version of three.js gives the stored whole numbers of a normalised attribute.
          if((c.getX(i)+c.getY(i)+c.getZ(i))/(c.normalized?65535:1)>.02)continue;
          if(!best||p.getZ(i)>best.z)best=S.V(p.getX(i),p.getY(i),p.getZ(i));
        }
      }
      if(best)spots.push(best);
    }
    const white=S.mat('#f4f0e8'),iris=S.mat(figure.app.eyes||'#4a3524'),pupil=S.mat('#0c0a09');
    return spots.map(p=>{
      // The head bone starts at the top of the neck.
      const g=S.group(figure.headBone,p.x,p.y-1.6,p.z-.012);
      S.part(g,new THREE.SphereGeometry(.0123,18,14),white);
      S.part(g,new THREE.SphereGeometry(.01245,18,6,0,Math.PI*2,0,.56),iris,0,0,0,Math.PI/2);
      S.part(g,new THREE.SphereGeometry(.0126,14,4,0,Math.PI*2,0,.27),pupil,0,0,0,Math.PI/2);
      g.children.forEach(o=>{o.castShadow=false;});return g;
    });
  }

  // ---------- what he does ----------
  // Each movement sets goals from the seconds since it began. The player is on his right-hand side, so a negative
  // turn is towards the player. His eyes and head keep to the front in every gesture of the Mass.
  const both=(g,a)=>{g.left=g.right=ARMS[a];};
  const GESTURES={
    open:{len:3.4,play(g,t){if(t<2.9)both(g,'orans');}},
    bowHead:{len:1.9,play(g,t){if(t<1.4){g.headPitch=.42;g.bend=.06;}}},
    bow:{len:2.6,play(g,t){if(t<2){g.bend=.62;g.headPitch=.2;}}},
    ambo:{len:3.4,play(g,t){if(t<2.9){g.headYaw=.75;g.eyeYaw=.15;}}},
    people:{len:4,play(g,t){g.headYaw=t<1.4?.34:t<3?-.24:0;g.eyeYaw=t<1.4?.15:0;}},
    page:{len:3,play(g,t){if(t<2.4){g.headPitch=.4;g.right=ARMS[t<1.1?'page':'pageOver'];}}},
    cleanse:{len:4,play(g,t){g.headPitch=.42;both(g,'altar');g.right=ARMS[t%1.2<.6?'altar':'page'];}},
    bless:{len:3.8,play(g,t){g.left=ARMS.breast;g.right=ARMS[t<.8?'blessUp':t<1.6?'blessDown':t<2.3?'blessLeft':t<3?'blessRight':'prayer'];}}
  };
  // Every sign first meets the player's eyes. `k`: seconds in the round of 3 s, which repeats while he waits.
  const meet=(g,far)=>{g.headYaw=far?-.92:-.42;g.eyeYaw=far?-.14:-.62;};
  const SIGNS={
    nod(g,k){meet(g,true);g.headPitch=k>.8&&k<1.12||k>1.5&&k<1.82?.4:0;},
    beckon(g,k){meet(g,true);if(k>.45&&k<2.7)g.right=ARMS[k<.9||k>1.3&&k<1.7||k>2.1&&k<2.4?'beckon':'beckonIn'];},
    tilt(g,k){meet(g,true);if(k>.8&&k<1.5||k>1.9&&k<2.5){g.headRoll=-.42;g.headYaw=-.7;}},
    bookEyes(g,k){meet(g);if(k>1&&k<2.3){g.headYaw=-.3;g.headPitch=.1;g.eyeYaw=-.25;g.eyePitch=.62;}},
    bookHead(g,k){meet(g,true);if(k>1&&k<2.3){g.headYaw=-.5;g.headPitch=.5;g.eyeYaw=0;g.eyePitch=.2;}},
    bookHands(g,k){meet(g,true);if(k>.35&&k<2.8)both(g,k<.85||k>1.7&&k<2.1?'bookShut':'bookOpen');},
    lightEyes(g,k){meet(g);if(k>1&&k<2.3){g.headYaw=.14;g.headPitch=-.2;g.eyeYaw=.3;g.eyePitch=-.4;}},
    lightHead(g,k){meet(g,true);if(k>1&&k<2.3){g.headYaw=.4;g.headPitch=-.5;g.eyeYaw=.1;g.eyePitch=-.3;}},
    lightHand(g,k){meet(g,true);if(k>.5&&k<2.6)g.right=ARMS.upward;if(k>1.1&&k<1.9){g.headYaw=.35;g.headPitch=-.4;g.eyeYaw=.1;g.eyePitch=-.3;}},
    ear(g,k){meet(g,true);g.headYaw=-.62;g.eyeYaw=-.42;if(k>.4&&k<2.7)g.right=ARMS.ear;},
    mic(g,k){meet(g,true);if(k>.9&&k<1.6){g.headYaw=.3;g.headPitch=.22;g.eyeYaw=.2;}else if(k>=1.6)g.headYaw=k%.5<.25?-.98:-.68;}
  };
  const DISTRACTIONS={
    friend:{call:'Psst!',told:'Another server wants to chat. After Mass!'},
    child:{call:'Hello!',told:'A child waves at you. How kind. Now back to the Priest.'},
    bird:{call:'A bird!',told:'A bird has flown in. The Priest does not mind it.'}
  };

  const sound=(name,...args)=>{if(typeof GameAudio!=='undefined')try{GameAudio[name](...args);}catch{}};

  // What went wrong, and when, in the round just played: the next one is different.
  let last=null;
  const watch={
    how:['You serve at Mass and see the Priest from the side. Keep your eyes on him.','When he looks at you and makes a small sign, tap \u201CHe needs me\u201D. Opening his hands or bowing is not a sign.','Then do what he asks: go to him, or see to the book, the light or the sound.'],
    note:'Servers go to the Priest whenever he needs them, and stand where they can do it easily (GIRM 189). The signs in this game are not rules: ask your own Priest which ones he uses.',
    option:paceOption(),
    start(c){
      const S=c.S,V=S.V,still=c.option==='assisted';
      let state=practiceWatch(c.option,c.seed,last,c.rules),shown=-1,shownPart='',over=false,busy=false,since=9,gesture='',signAt=-1,signId='',strong=false,told='',humming=false,buzz=null,turning=false,near=true,bird=0,sayFor=0,call=null;
      // He looks along the church, to the right. The player's place is in front of the screen.
      const SPOTS={chair:-1.75,altar:-.22};
      PracticeStage.church(S,{wall:-3.3,crucifix:false});
      S.box(S.scene,.3,6.4,12,S.mat('#e6dcc8','stone'),-5.3,3.2,2.5);
      const flames=[],chair=F.chair(S);chair.position.set(SPOTS.chair-.44,0,0);chair.rotation.y=Math.PI/2;
      const altar=F.altar(S);altar.position.set(SPOTS.altar+.86,0,-.1);altar.rotation.y=Math.PI/2;
      for(const dx of [.72,1.12]){const k=P.candle(S,.24);k.position.set(SPOTS.altar+dx,.99,-.82);S.scene.add(k);flames.push(k.userData.flame);}
      const chalice=P.cup(S);chalice.position.set(SPOTS.altar+.62,.99,-.32);S.scene.add(chalice);
      // Beside each place: a book, a microphone and a lamp. His looks and hands in SIGNS point to where they stand.
      const things={};
      for(const [place,x] of Object.entries(SPOTS)){
        const t=things[place]={bookAt:V(x+.56,place==='altar'?1.05:1.02,.36),light:1,sound:1,lightTo:1,soundTo:1,dark:'#5a5348'};
        if(place==='chair'){
          S.tube(S.scene,.14,.17,.04,S.mat('#6a4226','wood'),x+.56,.06,.36);S.tube(S.scene,.022,.022,.92,S.mat(GOLD,'gold'),x+.56,.5,.36);
        }else S.box(S.scene,.3,.04,.3,S.mat('#8a5a34','wood'),x+.56,1.0,.36);
        S.box(S.scene,.38,.025,.46,S.mat('#8a5a34','wood'),x+.56,place==='altar'?1.03:.985,.36,0,0,.3);
        t.book=P.missal(S);t.book.scale.setScalar(.8);t.book.rotation.set(0,-Math.PI/2,.3,'ZYX');t.book.position.copy(t.bookAt);S.scene.add(t.book);
        const low=place==='altar'?1:0,mz=-.34;
        S.tube(S.scene,low?.07:.13,low?.08:.15,.03,S.mat('#23262b'),x+.37,low+.015,mz);S.tube(S.scene,.009,.011,1.32-low,S.mat('#3a3f47'),x+.37,low+(1.32-low)/2,mz);
        S.tube(S.scene,.024,.02,.13,S.mat('#23262b'),x+.33,1.36,mz,0,0,.7);
        t.led=S.ownMat({color:GO});S.ball(S.scene,.017,t.led,x+.37,1.28,mz+.015);t.mic=S.group(S.scene,x+.35,1.38,mz);
        const lamp=S.group(S.scene,x+.34,2.02,-.16);S.tube(lamp,.008,.008,3,S.mat('#4a3a26'),0,1.6,0);S.lathe(lamp,[[.02,.14],[.06,.12],[.15,0],[.14,0],[.05,.11],[0,.12]],S.mat(GOLD,'gold'));
        t.bulb=S.ownMat({color:'#ffffff'});S.ball(lamp,.062,t.bulb,0,.01,0);t.halo=S.ownMat({color:'#ffd98a',transparent:true,opacity:.3,depthWrite:false});S.ball(lamp,.17,t.halo,0,.01,0);
      }
      for(const b of state.beats)if(b.sign?.need==='book')things[b.place].book.visible=false;
      // On the far side: benches that look this way, with a child and another server.
      const wood=S.mat('#8a5a34','wood');
      S.box(S.scene,5.4,.07,.42,wood,-.6,.45,-2.3);S.box(S.scene,5.4,.5,.06,wood,-.6,.7,-2.53);
      const usual=PeopleDetail.level(),plain=usual.blocks?PEOPLE_LEVELS.simple:usual,cast=[];
      const priest=actor(S,{look:{seed:'practice-watchP',...vestFor('Priest')},level:usual.rank>=2?usual:PEOPLE_LEVELS.detailed,x:SPOTS.chair,yaw:Math.PI/2,eyes:true});
      [-2.9,-1.5,.1,1.3].forEach((x,i)=>{const p=S.person({vest:'lay',seed:'watch'+i,x,z:-2.32});p.set('sit');});
      const friend=actor(S,{look:{seed:'practice-watchF',...vestFor('Server')},level:plain,x:-2.1,z:-2.28,back:.04});
      const child=actor(S,{look:{seed:'practice-watchC',vest:'lay',colour:'#d8843a',child:true},level:plain,x:-.85,z:-2.28,seat:.52,back:.04});
      child.root.scale.setScalar(.8);cast.push(friend,child);for(const p of cast){p.goal.sit=1;both(p.goal,'lap');}
      const dove=S.group(S.scene,-9,2,-1.7),feather=S.mat('#fbfaf5');S.ball(dove,.07,feather,0,0,0).scale.set(1.7,.8,.8);S.ball(dove,.04,feather,.12,.04,0);
      const wings=[-1,1].map(s=>{const w=S.group(dove,0,.02,0);S.box(w,.11,.012,.24,feather,0,0,s*.12);return {w,s};});dove.visible=false;
      const me=S.person({...vestFor('Server'),seed:'watchMe',turn:Math.PI});
      const homeX=()=>SPOTS[place()]-1.15;
      // The light in the whole church follows the lamps.
      const {hemi,sun}=S.scene.userData.lights,bright={hemi:hemi.intensity,sun:sun.intensity,tint:hemi.color.clone(),air:S.scene.background.clone()};
      function lighten(k){
        hemi.intensity=bright.hemi*(.52+.48*k);sun.intensity=bright.sun*(.16+.84*k);
        hemi.color.copy(S.tint('#8fa0cc')).lerp(bright.tint,k);S.scene.background.copy(S.tint('#1d2334')).lerp(bright.air,k);
        for(const pane of S.scene.userData.panes||[])pane.color.copy(S.tint('#6a76a0')).lerp(S.tint('#ffffff'),k);
      }
      // The hum of the microphone, and the same to see for those who play without sound.
      function hum(on){
        if(on===humming)return;
        humming=on;sound('micHum',on);
        if(on)buzz=S.spot(things[place()].mic,'Bzzz\u2026',null,{kind:'tag',dy:.2});else buzz.remove();
      }
      const place=()=>state.beats[state.index].place;
      const home=()=>{me.hold({});me.route=[];me.then=null;me.put(homeX(),1.55,Math.PI);me.set('stand');};home();
      // Back to his own place: walking if the player can see him, and never by a jump.
      function homeward(){
        const seen=[me.root.position,V(homeX(),0,1.55)].some(at=>[.2,1,1.7].some(y=>{const p=at.clone().setY(y).project(S.cam);return Math.abs(p.x)<1.15&&Math.abs(p.y)<1.15&&Math.abs(p.z)<1;}));
        if(seen)me.go([[homeX(),0,1.55]],()=>{me.root.rotation.y=Math.PI;me.dirty=true;},1.6);else home();
      }
      const you=S.spot(me.root,'You',null,{kind:'tag',dy:1.95});you.mark('off');
      // Tapping him is the same as the button.
      const body=S.box(S.scene,.7,1.8,.6,S.ownMat({transparent:true,opacity:0,depthWrite:false}),0,.95,0);S.tap(body,()=>notice());

      function close(ms=1100){
        near=true;const b=state.beats[state.index];
        S.view({at:[SPOTS[b.place]+(b.sit?-.24:.1),b.sit?1.12:1.4,0],dir:[.55,.07,1],w:.84,h:1.06,d:.3},ms);
      }
      function wide(){near=false;S.view({at:[SPOTS[place()]-.02,1.12,.15],dir:[.3,.16,1],w:2.15,h:2.3,d:.7},1300);}
      const watchDock=()=>c.dock(still
        ?[{text:'Part of the Mass',act:()=>{if(!busy)settle('part');}},{text:'He needs me',kind:'primary',icon:'eye',act:()=>notice()}]
        :[{text:'He needs me',kind:'primary',icon:'eye',act:()=>notice()}],{columns:still?2:1});
      function moment(){
        const b=state.beats[state.index];
        if(shownPart!==b.id){
          if(b.place!==shown){shown=b.place;priest.go(SPOTS[b.place]);close(shownPart?2600:1);homeward();}
          else close(1500);
          shownPart=b.id;
        }
        c.progress(still?state.turn:state.index,still?state.turns.length:state.beats.length);
        c.task(b.words,b.part+'. '+(still?'Is he making a sign to you?':'Does he need you?'));
      }
      const hush=()=>{sayFor=0;c.say('');};
      const tell=(text,kind,time)=>{c.say(text,kind);sayFor=time;};
      // Nothing can be tapped while the view turns, so that a quick second tap never answers the next question.
      function notice(){
        if(over||busy||turning||state.phase!=='watch'||state.away>0)return;
        const before=state;state=practiceWatchAct(state,'notice');
        if(state===before)return;
        if(state.phase==='watch'){c.cue('bad');tell(state.message,'bad',3.4);return;}
        if(state.phase==='resolved'){settle(null);return;}
        busy=true;c.cue('tick');hush();endCall();c.dock([]);S.burst(V(SPOTS[place()],1.95,.25),'#ffe27a',10);
        c.task('You saw it. What does he need?',state.beats[state.index].part);wide();
        c.later(1200,()=>{busy=false;
          c.dock(Object.entries(PRACTICE_WATCH_NEEDS).map(([id,n])=>({text:n.name,icon:{come:'walk',book:'book',light:'lamp',sound:'speaker'}[id],act:()=>answer(id)})),{columns:2});});
      }
      function answer(id){
        if(busy||state.phase!=='answer')return;
        state=practiceWatchAct(state,'need:'+id);
        if(state.phase!=='message'){settle(null);return;}
        busy=true;c.dock([]);c.cue('ok');c.task('You go to him.','');
        const b=state.beats[state.index];
        you.mark('off',false);
        // Seen from the front, so that nobody hides him.
        S.view({at:[SPOTS[b.place]-(b.sit?.2:0),b.sit?1.08:1.2,.3],dir:[1,.14,.62],w:1.75,h:1.7,d:.5},1900);
        me.go([[SPOTS[b.place]-(b.sit?.35:.1),0,1],[SPOTS[b.place]-(b.sit?.32:.04),0,.72]],()=>{
          c.task('\u201C'+b.message.text+'\u201D','He whispers to you.');
          // What he speaks of can be heard or seen.
          told=b.message.to;if(told==='desk')sound('squeal',3.5);if(told==='switch')things[b.place].lightTo=.4;
          // At full speed the player has to remember what he said.
          c.later(c.option==='standard'?3400:1500,()=>{
            busy=false;if(c.option==='standard')c.task('What do you do now?','');
            c.dock(b.message.options.map(to=>({text:PRACTICE_WATCH_PLACES[to],act:()=>{if(!busy&&state.phase==='message'){state=practiceWatchAct(state,'errand:'+to);settle(null);}}})),{columns:1});
          });
        },1.5);
      }
      // After an answer: what happens in the church, and back to watching.
      function settle(action){
        if(action){const before=state;state=practiceWatchAct(state,action);if(state===before)return;}
        busy=true;hush();endCall();c.dock([]);
        const b=state.beats[state.index],ok=state.ok,turn=still&&!state.turns[state.turn].sign,missed=state.phase==='missed';
        c.cue(ok?'ok':'bad');
        if(!turn&&near)wide();
        if(!turn){
          c.task(ok?b.part:missed?'He was waiting for you.':'Not quite.',missed?'He gave you a sign.':'');
          fix(b);
        }
        c.say(state.message,ok?'ok':'bad');
        const go=()=>{
          hush();state=practiceWatchAct(state,'resume');signId='';you.mark('off');
          if(state.done){end();return;}
          // The next moment begins once the view is back on him.
          c.dock([]);const from=b.place;if(!near)close(1300);if(still)moment();else c.task(b.words,b.part+'. Does he need you?');
          // On the way to the altar he arrives first.
          c.later(place()===from?1350:2700,()=>{busy=false;if(!turn&&!near)close(1);homeward();if(still)play();watchDock();});
        };
        const book=!turn&&b.sign.need==='book';
        if(ok)c.later(turn?2100:book?3700:2700,go);else c.later(book?2600:900,()=>c.next(go,'Back to the Priest'));
      }
      // Whoever sees to it, it is put right.
      function fix(b){
        const t=things[b.place],need=b.sign.need,x=SPOTS[b.place];
        you.mark('off',false);
        if(need==='book'){
          const book=P.missal(S);book.scale.setScalar(.8);me.hold({missal:book});
          me.go([[t.bookAt.x-.5,0,1.35],[t.bookAt.x+.22,0,1.02]],()=>{
            const at=me.holding.missal.position.clone(),turn=me.holding.missal.quaternion.clone(),goal=t.book.quaternion.clone();
            me.hold({});t.book.visible=true;sound('pages');
            S.tween(650,k=>{const e=k*k*(3-2*k);t.book.position.lerpVectors(at,t.bookAt,e);t.book.position.y+=Math.sin(k*Math.PI)*.08;t.book.quaternion.copy(turn).slerp(goal,e);},
              ()=>me.go([[x+.1,0,1.4],[homeX(),0,1.55]],null,1.8));
          },1.7);
        }else{
          me.go([[x-1.5,0,1.1],[x-3.4,0,1.0]],null,1.6);
          if(need==='light')c.later(1100,()=>{t.lightTo=1;sound('lightSwitch');});
          if(need==='sound')c.later(1100,()=>{t.soundTo=1;});
          const errand=told;told='';
          if(errand==='switch')c.later(1100,()=>{t.lightTo=1;sound('lightSwitch');});
          if(errand==='door')c.later(1100,()=>sound('gust',6));
          if(errand==='choir')c.later(1100,()=>sound('organ',[67,72,76],1.6,.12));
        }
      }
      function play(){
        const turn=state.turns[state.turn],b=state.beats[turn.beat];since=0;gesture='';signId='';
        if(turn.sign)begin(b);else gesture=b.gesture;
        // For those who listen: what he does, but not whether it is a sign.
        spoken.textContent=turn.sign?b.sign.text+'.':PRACTICE_WATCH_GESTURES[b.gesture].split('. ')[0].replace(/\.$/,'')+'.';
      }
      function begin(b){
        last=state.plan;signId=b.sign.id;signAt=S.clock;strong=false;gesture='';
        const t=things[b.place];if(b.sign.need==='light')t.lightTo=0;if(b.sign.need==='sound')t.soundTo=0;
      }
      function startCall(kind){
        endCall();const d=DISTRACTIONS[kind],who=kind==='friend'?friend:kind==='child'?child:null;
        if(!who){bird=.001;dove.visible=true;}
        call={kind,spot:S.spot(who?who.root:dove,d.call,()=>lookAway(kind),{kind:'place',dy:who?(kind==='child'?1.12:1.45):.22,aria:d.call+' Look that way'})};
      }
      function endCall(){if(call){call.spot.remove();call=null;}}
      function lookAway(kind){
        if(busy||over)return;
        const before=state;state=practiceWatchAct(state,'look');if(state===before)return;
        endCall();const at=kind==='friend'?[-2.1,1.1,-2.2]:kind==='child'?[-.85,.95,-2.2]:[Math.max(-3,Math.min(2,dove.position.x)),1.9,-1.7];
        // The player turns his head: from the same spot, past the Priest.
        near=false;S.view({at,dir:[.55,kind==='bird'?-.06:.09,1],w:.95,h:.95,d:2.7},800);
        c.task('You are not watching the Priest!','');tell(DISTRACTIONS[kind].told,'hint',3);
        c.dock([{text:'Look back at the Priest',kind:'primary',icon:'eye',act:()=>{if(!busy&&state.away>0){state=practiceWatchAct(state,'back');lookBack();}}}],{columns:1});
      }
      function lookBack(){
        const b=state.beats[state.index];hush();c.dock([]);close(700);c.task(b.words,b.part+'. Does he need you?');turning=true;
        // The button returns when he is in view again.
        c.later(750,()=>{turning=false;if(!over&&!busy&&state.phase==='watch'&&!state.away)watchDock();});
      }
      function end(){
        over=true;c.dock([]);endCall();c.progress(1,1);c.task('\u201CGo in peace.\u201D \u201CThanks be to God.\u201D','');close(900);
        const r=practiceWatchResult(state),seen=state.marks.filter(m=>!m.missed).length;
        c.later(1500,()=>c.finish({...r,note:'You saw '+seen+' of his '+state.marks.length+' signs'+(state.looks?', and looked away '+(state.looks===1?'once':state.looks+' times'):'')+'.'}));
      }
      const spoken=document.createElement('p');spoken.className='practiceSpoken';spoken.setAttribute('aria-live','polite');
      document.getElementById('practiceRoom').append(spoken);
      // How long this moment lasts, under its words. It stands still while the Mass waits for the player.
      const clock=document.createElement('div'),sand=document.createElement('i');clock.className='practiceClock';clock.setAttribute('aria-hidden','true');clock.append(sand);
      let left=1;if(!still)document.getElementById('practiceTask').append(clock);
      const wake=()=>{if(typeof GameAudio!=='undefined'&&GameAudio.enabled)sound('ensure');};
      const quiet=()=>{if(document.hidden)hum(false);};document.addEventListener('visibilitychange',quiet);
      // A browser lets sound begin only with a touch, and the first hum comes without one.
      document.addEventListener('click',wake,{once:true});
      moment();watchDock();S.orbit.on=false;
      if(still){busy=true;c.later(700,()=>{busy=false;play();});}
      return {
        leave(){hum(false);},
        stop(){document.removeEventListener('visibilitychange',quiet);document.removeEventListener('click',wake);hum(false);spoken.remove();clock.remove();for(const a of [priest,...cast])a.dispose();},
        key(k,down){if(!down||k!==' '||still)return false;notice();return true;},
        update(dt){
          if(!still&&!over&&!busy){
            const was=state;state=practiceWatchTick(state,dt);
            if(state.done){end();}
            else{
              const b=state.beats[state.index];
              if(state.index!==was.index)moment();
              if(state.gesture!==was.gesture&&state.gesture>=0){gesture=b.gesture;since=0;}
              if(state.signal&&!was.signal)begin(b);
              if(state.signal?.stage===2&&was.signal?.stage===1){signAt=S.clock+WATCH_REST;strong=true;}
              if(state.distraction&&call?.kind!==state.distraction.kind)startCall(state.distraction.kind);
              if(!state.distraction&&call)endCall();
              if(was.away>0&&!state.away&&state.phase==='watch')lookBack();
              if(state.phase==='missed'){settle(null);}
            }
          }
          // It fills up again smoothly for the next moment.
          left+=(practiceWatchLeft(state)-left)*Math.min(1,dt*9);
          sand.style.transform='scaleX('+left.toFixed(4)+')';clock.classList.toggle('ending',left<.25);clock.classList.toggle('waiting',over||state.phase!=='watch');
          if(sayFor>0){sayFor-=dt;if(sayFor<=0)c.say('');}
          since+=dt;
          // His goals for this moment: how he stands or sits, then what he is doing.
          const b=state.beats[state.index],g=priest.goal=rest();
          g.sit=b.sit?1:0;if(b.sit)both(g,'lap');
          const done=GESTURES[gesture];
          // Without timing a movement comes round again until the player has answered.
          if(done){const t=still&&state.phase==='watch'?since%(done.len+1.1):since;if(t<done.len)done.play(g,t);}
          if(signId&&S.clock>=signAt&&state.phase!=='resolved'){
            const k=(S.clock-signAt)%3;
            if(state.phase==='missed')meet(g,true);
            else{SIGNS[signId](g,k);if(strong||state.phase==='answer'){g.turn=-.4;g.headYaw=g.headYaw>0?g.headYaw+.4:g.headYaw*.85;}}
          }
          if(state.phase==='message'){g.headYaw=-.85;g.turn=-.4;g.headPitch=.18;g.bend=.12;}
          priest.update(dt);body.position.set(priest.root.position.x,b.sit?.8:.95,0);
          // The others.
          const now=state.distraction?.kind||(state.away>0?'both':'');
          for(const [p,name] of [[friend,'friend'],[child,'child']]){
            const calling=call?.kind===name||now==='both';p.goal=rest();p.goal.sit=1;both(p.goal,'lap');
            if(calling){p.goal.right=ARMS[S.clock%.8<.4?'wave':'waveIn'];p.goal.headRoll=.12;p.goal.headPitch=-.06;}
            p.update(dt);
          }
          if(bird>0){
            bird+=dt/(b.quiet?1.8:4.8);if(bird>=1){bird=0;dove.visible=false;}
            else{dove.position.set(-3.6+bird*7,1.95+Math.sin(bird*9)*.16,-1.7);for(const {w,s} of wings)w.rotation.x=s*Math.sin(S.clock*17)*.75;}
          }
          for(const f of flames)f.userData.flicker(S.clock);
          const here=things[place()];hum(!over&&here.soundTo<1&&document.hasFocus());lighten(Math.min(things.chair.light,things.altar.light));
          for(const t of Object.values(things)){
            const ease=Math.min(1,dt*3);t.light+=(t.lightTo-t.light)*ease;t.sound+=(t.soundTo-t.sound)*ease;
            t.bulb.color.copy(S.tint(t.dark)).lerp(S.tint('#fff3cf'),t.light);t.halo.opacity=.34*t.light;
            t.led.color.copy(S.tint(BAD)).lerp(S.tint(GO),t.sound);
          }
        }
      };
    }
  };
  // The same signs are given inside the Mass (mass-game-quests.js).
  PracticeGames.tools.watch={ARMS,ANGLES,SIGNS,rest,both};
  return {MG20:watch};
})());
