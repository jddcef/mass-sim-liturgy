'use strict';
// Side quests: a mini-game offered just before or after Mass, and, for the altar server, watching for the Priest's
// signs during the Liturgy of the Word. All of it can be left alone, and none of it touches the score of the Mass.
// Which game suits whom, and when he may give a sign, is decided in mass-game-logic.js.
const SideQuests=(()=>{
  const box=()=>$('sideQuest');
  let asking=null,watch=null,offered=false;
  const cue=kind=>{try{GameAudio[kind]();}catch{}};
  function button(text,action,primary=false,icon=''){
    const b=el('button',{type:'button',className:primary?'primary':''},[...(icon?[iconNode(icon)]:[]),el('span',{textContent:text})]);
    b.onclick=action;return b;
  }
  function show(kind,title,text,buttons){
    const b=box();b.className=kind;
    b.replaceChildren(el('small',{textContent:title}),el('p',{textContent:text}),el('div',{},buttons));b.hidden=false;
  }
  function hide(){box().hidden=true;box().replaceChildren();}
  // A card with one question; "Not now" is as easy as "Play".
  function askCard(title,text,yes='Play'){
    return new Promise(resolve=>{
      const done=value=>{if(!asking)return;asking=null;hide();resolve(value);};
      asking={done};
      show('card',title,text,[button(yes,()=>done(true),true),button('Not now',()=>done(false))]);
    });
  }

  // ---------- before and after Mass ----------
  async function offer(when,gen){
    if(!game.questions)return;
    const pick=pickSideQuest(sideQuestChoices(game.role,game.options,game.level,when),PracticeRoom.records());
    if(!pick)return;
    const yes=await askCard('Side quest \u00B7 '+(when==='before'?'a few minutes to spare':'before you go'),pick.ask);
    if(gen!==game.gen||!yes)return;
    const name=PRACTICE_GAMES.find(g=>g[0]===pick.id)[1],before=PracticeRoom.records().games[pick.id]?.completed||0;
    await new Promise(done=>PracticeRoom.playQuest({id:pick.id,option:pick.option,back:when==='before'?'Back to Mass':'Back to the church',done}));
    if(gen!==game.gen)return;
    const now=PracticeRoom.records().games[pick.id];
    if((now?.completed||0)>before)logLine('Side quest: '+name+', best so far '+now.stars+' of 3 stars.','note');
  }

  // ---------- Watch the Priest, inside the Mass ----------
  const stepOf=key=>STEPS.findIndex(s=>s.key===key);
  function signsAhead(){
    const busy=game.stops.filter(s=>!s.done).map(s=>s.time);
    return sideWatchPlan(STEPS,stepStart,busy,game.seed+'|'+Date.now(),game.options).filter(s=>s.time>currentElapsed());
  }
  function begin(){
    const signs=signsAhead();
    if(!signs.length)return;
    watch={gen:game.gen,signs,at:0,signal:null,busy:false,seen:0,calm:0,problem:'',mime:mimic(),view:null};
    watchPanel();
  }
  function watchPanel(note=''){
    show('watch','Watch the Priest',note||'Keep an eye on him. Tap when he signals to you.',
      [button('He needs me',notice,true,'eye'),button('Stop watching',()=>end(false))]);
  }
  function end(finished=true){
    if(!watch)return;
    const w=watch;watch=null;hide();trouble('');freeView(w);
    delete game.overrides.S;delete game.facing?.S;
    if(finished){
      const text='You saw '+w.seen+' of the Priest\u2019s '+w.signs.length+(w.signs.length===1?' sign.':' signs.');
      toast(text,false,4200);logLine('Side quest: Watch the Priest. '+text,'note');
    }
  }
  // What is wrong is seen or heard in the church: it grows dark, or the microphone hums.
  function trouble(kind){
    if(watch)watch.problem=kind;
    renderer.domElement.classList.toggle('lightsOut',kind==='light');
    GameAudio.micHum(kind==='sound');
  }
  const windowFor=()=>['timed','expert'].includes(game.level)?WATCH_WINDOW.standard:WATCH_WINDOW.slow;
  function notice(){
    const w=watch;if(!w||w.busy||!playing3d)return;
    if(!w.signal){
      if(w.calm>0)return;
      w.calm=WATCH_CALM;cue('wrong');toast('He gave no sign. Wait until he looks at you.',true,2200);return;
    }
    cue('tick');w.busy=true;
    const s=w.signs[w.at];
    show('watch','You saw it','What does he need?',SIDE_WATCH_NEEDS.map(id=>button(PRACTICE_WATCH_NEEDS[id].name,()=>answer(s,id),false,{come:'walk',light:'lamp',sound:'speaker'}[id])));
  }
  async function answer(s,id){
    const w=watch;if(!w||!w.busy||w.answered)return;
    w.answered=true;
    if(id!==s.sign.need){
      settle(false,s.sign.text+'. '+({come:'He wanted you to come to him.',light:'He meant the light.',sound:'He meant the microphone.'})[s.sign.need]);return;
    }
    if(id!=='come'){settle(true,PRACTICE_WATCH_NEEDS[id].done);return;}
    show('watch','You go to him','Quietly, and without running.',[]);
    const home=actorAt(cur3d,'S',progress3d).slice();
    game.overrides.S=home.slice();
    await walk('S',home,besidePriest(),260);
    if(watch!==w||w.gen!==game.gen)return;
    show('watch','He whispers to you','\u201C'+s.message.text+'\u201D',s.message.options.map(to=>button(PRACTICE_WATCH_PLACES[to],()=>{
      if(watch!==w||w.told)return;
      w.told=true;const right=to===s.message.to;
      settle(right,right?'Quick and quiet. Well done.':'He asked: \u201C'+s.message.text+'\u201D',home);
    })));
  }
  async function settle(right,text,home=null){
    const w=watch;cue(right?'correct':'wrong');
    if(right)w.seen++;
    if(w.problem==='light')try{GameAudio.lightSwitch();}catch{}
    trouble('');w.signal=null;
    show('watch '+(right?'ok':'bad'),right?'Well done':'Not quite',text,[]);
    await Promise.all([wait(right?1700:3000),home?walk('S',game.overrides.S,home,260):null]);
    if(watch!==w||w.gen!==game.gen)return;
    delete game.overrides.S;delete game.facing.S;
    next();
  }
  function next(){
    const w=watch;Object.assign(w,{at:w.at+1,signal:null,busy:false,answered:false,told:false});
    if(w.at>=w.signs.length)end();else watchPanel();
  }
  // Beside the Priest, on the side from which the server comes.
  function besidePriest(){
    const p=actorAt(cur3d,'P',progress3d),s=actorAt(cur3d,'S',progress3d);
    return [p[0]+(s[0]>p[0]?38:-38),p[1]+18];
  }
  // Which side of him the player is on: 1 for his left hand.
  function side(){
    const p=figures.P.root,s=figures.S.root,dx=s.position.x-p.position.x,dz=s.position.z-p.position.z,yaw=p.rotation.y;
    return dx*Math.cos(yaw)-dz*Math.sin(yaw)>=0?1:-1;
  }

  // The view: on the Priest while watching, and given back for every question of the Mass itself.
  function takeView(w){
    if(gameView.speaker)endSpeakerView();
    w.view={mode:cameraMode,first:gameView.firstPerson,side:side(),position:camera3d.position.clone(),target:controls.target.clone()};
    if(w.view.first)setFirstPerson(false);
    document.body.classList.add('watchingPriest');
    gameView.tween=null;cameraMode='free';followPosition=null;controls.enabled=false;
  }
  function freeView(w){
    const v=w.view;if(!v)return;
    w.view=null;controls.enabled=true;document.body.classList.remove('watchingPriest');
    glideCamera(.6);
    camera3d.position.copy(v.position);controls.target.copy(v.target);cameraMode=v.mode;followPosition=null;
    if(v.first)setFirstPerson(true);
    controls.update();
  }
  function holdView(w,dt){
    for(const l of sceneLabels)l.visible=false;
    const p=figures.P.root,yaw=p.rotation.y,low=seated()?.32:0,out=camera3d.aspect<1?3.1:2.5,turn=yaw+w.view.side*.62;
    const target=p.position.clone().add(new THREE.Vector3(0,1.32-low,0));
    const at=target.clone().add(new THREE.Vector3(Math.sin(turn)*out,.12,Math.cos(turn)*out));
    // On a phone the panel covers the lower part, so he is shown a little higher.
    if(camera3d.aspect<1){target.y-=.12;at.y-=.12;}else{target.y+=.1;at.y+=.1;}
    const k=1-Math.exp(-4*dt);
    controls.target.lerp(target,k);camera3d.position.lerp(at,k);camera3d.lookAt(controls.target);
  }
  function seated(){
    const p=actorAt(cur3d,'P',progress3d);
    return postureAt(cur3d,progress3d).name==='sit'&&distance(p,HOME.P)<15&&!(STEPS[cur3d].key===14&&!game.options.bishop);
  }

  // His signs are laid over whatever he is doing in the Mass, and every joint swings to its goal and back.
  function mimic(){
    const {ARMS,ANGLES,SIGNS,rest}=PracticeGames.tools.watch,{BONES}=PeopleModels,at=Object.fromEntries(BONES.map((n,i)=>[n,i]));
    const now={...rest(),arms:0,left:ARMS.prayer.slice(),right:ARMS.prayer.slice()},speed={arms:0,left:Array(10).fill(0),right:Array(10).fill(0)};
    for(const k of ANGLES)speed[k]=0;
    const extra=new THREE.Quaternion(),euler=new THREE.Euler();
    return (sign,time,mirror,strong,dt)=>{
      const goal=rest(),lap=seated()?ARMS.lap:ARMS.prayer;goal.left=goal.right=lap;
      if(sign){
        SIGNS[sign](goal,time%3);
        if(strong){goal.turn=-.4;goal.headYaw=goal.headYaw>0?goal.headYaw+.4:goal.headYaw*.85;}
      }
      const moving=sign&&(goal.left!==lap||goal.right!==lap)?1:0;
      for(let left=dt;left>0;left-=1/60){
        const h=Math.min(left,1/60),pull=(v,g,s,w)=>s+(w*w*(g-v)-2*w*s)*h;
        for(const k of ANGLES){speed[k]=pull(now[k],goal[k],speed[k],8);now[k]+=speed[k]*h;}
        speed.arms=pull(now.arms,moving,speed.arms,moving?8:4);now.arms+=speed.arms*h;
        for(const s of ['left','right'])for(let i=0;i<10;i++){speed[s][i]=pull(now[s][i],goal[s][i],speed[s][i],7.5);now[s][i]+=speed[s][i]*h;}
      }
      if(!sign&&now.arms<.004&&Math.abs(now.headYaw)<.004&&Math.abs(now.turn)<.004)return;
      const figure=figures.P,b=figure.bones,weight=Math.max(0,Math.min(1,now.arms));
      if(weight>.004){
        const was=b.map(bone=>bone.quaternion.clone()),hips=b[at.hips].position.clone();
        const grip=v=>[v.slice(0,3),v.slice(3,6),v.slice(6,9),v[9]],[l,r]=mirror>0?[now.right,now.left]:[now.left,now.right];
        PeopleModels.pose(figure,seated()?'sit':'stand','',0,false,false,{hold:{hands:{1:grip(l),[-1]:grip(r)},at:{}}});
        b.forEach((bone,i)=>{extra.copy(bone.quaternion);bone.quaternion.copy(was[i]).slerp(extra,weight);});b[at.hips].position.copy(hips);
      }
      // The signs were made for a player at his right hand; from the other side they are mirrored.
      const add=(name,x,y,z=0)=>b[at[name]].quaternion.multiply(extra.setFromEuler(euler.set(x,y*-mirror,z*-mirror,'YXZ')));
      add('spine',0,now.turn*.5);add('chest',0,now.turn*.5);
      add('neck',now.headPitch*.4,now.headYaw*.4,now.headRoll*.4);add('head',now.headPitch*.6,now.headYaw*.6,now.headRoll*.6);
    };
  }

  // ---------- every frame of the Mass ----------
  function frame(dt,elapsed){
    if(watch&&watch.gen!==game.gen){const w=watch;watch=null;hide();renderer.domElement.classList.remove('lightsOut');GameAudio.micHum(false);freeView(w);}
    if(!watch){
      if(offered||asking||game.busy||game.active||!game.questions||!sideWatchFits(game.role,game.options,game.level))return;
      const from=stepOf(9);
      if(from<0||elapsed<stepStart[from]+.05)return;
      offered=true;
      // Someone who has moved on past the readings is not asked.
      if(elapsed>=stepStart[from+1]||signsAhead().length<2)return;
      const gen=game.gen;
      askCard('Side quest \u00B7 during the readings','The Priest may need you. Watch for his signs?','Watch').then(yes=>{if(yes&&gen===game.gen)begin();});
      return;
    }
    const w=watch,s=w.signs[w.at],own=game.active||game.busy;
    if(own&&w.view)freeView(w);
    if(!own&&!w.view)takeView(w);
    box().hidden=!!own;
    if(w.view)holdView(w,dt);
    const run=playing3d&&!own?dt:0;
    w.calm=Math.max(0,w.calm-run);
    if(run&&!w.busy){
      if(!w.signal&&elapsed>=s.until){w.at++;if(w.at>=w.signs.length){end();return;}}
      else if(!w.signal&&elapsed>=s.time){w.signal={stage:1,left:windowFor(),time:0};if(s.sign.need!=='come')trouble(s.sign.need);}
      else if(w.signal){
        w.signal.left-=run;w.signal.time+=run;
        if(w.signal.left<=0){
          // Not seen: he waits a moment and signals once more, more clearly.
          if(w.signal.stage===1)w.signal={stage:2,left:windowFor()+WATCH_REST,time:-WATCH_REST};
          else{w.busy=true;miss(s);}
        }
      }
    }else if(w.signal)w.signal.time+=dt;
    const signing=w.signal&&w.signal.time>=0?s.sign.id:'';
    w.mime(signing,signing?w.signal.time:0,w.view?.side??side(),w.signal?.stage===2||w.busy,dt);
  }
  function miss(s){settle(false,s.sign.text+', and you missed it. '+PRACTICE_WATCH_NEEDS[s.sign.need].missed);}
  // The Mass waits during a question, and does not leave the moment in which he is giving a sign.
  function limit(elapsed){
    if(game.phase!=='mass'||!asking&&!watch)return elapsed;
    const now=currentElapsed();
    if(asking||watch.busy)return Math.min(elapsed,now);
    return watch.signal?Math.min(elapsed,Math.max(now,watch.signs[watch.at].until)):elapsed;
  }
  const holds=time=>!!asking||!!watch&&(watch.busy||!!watch.signal&&time>=watch.signs[watch.at].until);
  function reset(){
    offered=false;
    if(watch){delete game.overrides.S;end(false);}
    if(asking){const a=asking;a.done(false);}
    if(box())hide();
  }
  return {offer,frame,limit,holds,reset,viewing:()=>!!watch?.view};
})();
