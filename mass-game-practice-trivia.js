'use strict';
// MG23 Did you know?: a quiz for one player, or for up to six who pass one phone round. Questions, rounds and
// scoring live in mass-game-logic.js. Every right answer lights a candle on a stand; together, each player has a
// column of candles in a colour of their own.
Object.assign(PracticeGames,(()=>{
  const {GOLD}=PracticeGames.tools;
  // Sources stay hidden unless "Show sources" is on, an option that comes with PR #46. Until then nothing shows them.
  const sourcesShown=()=>typeof Sources!=='undefined'&&Sources.shown();
  const cite=ref=>sourcesShown()?PracticeGames.cite(ref):'';
  const SEEN_KEY='massTriviaSeen';
  // Kept while the page is open: whether the clock runs, and how many played last.
  let clockOn=true,lastPlayers=1,seen=null;
  function loadSeen(){
    if(!seen)try{seen=practiceTriviaSeen(JSON.parse(localStorage.getItem(SEEN_KEY)),[]);}catch{seen=[];}
    return seen;
  }
  function saveSeen(id){
    seen=practiceTriviaSeen(loadSeen(),[id]);
    // Without storage the questions are only remembered until the page is closed.
    try{localStorage.setItem(SEEN_KEY,JSON.stringify(seen));}catch{}
  }

  // ---------- the clock over the question ----------
  function makeClock(onSwitch,seconds){
    const el=document.createElement('div'),bar=document.createElement('i'),fill=document.createElement('b'),button=document.createElement('button'),text=document.createElement('span');
    el.id='practiceClock';button.type='button';bar.append(fill);button.append(text);el.append(bar,button);
    button.onclick=onSwitch;
    // Above the question, so that the question stands right over its answers.
    document.getElementById('practiceTask').before(el);
    let shown='';
    return {
      remove(){el.remove();},
      // It keeps its place while it is not needed, so that the scene stays still.
      show(on){el.classList.toggle('idle',!on);button.disabled=!on;},
      set(left,on){
        fill.style.transform='scaleX('+(on?Math.max(0,left/seconds):1).toFixed(4)+')';
        const say=on?String(Math.ceil(left)):'Off';
        if(say===shown)return;
        shown=say;text.textContent=say;el.classList.toggle('off',!on);el.classList.toggle('hurry',on&&left<=8);
        button.setAttribute('aria-pressed',String(on));button.setAttribute('aria-label',on?'Clock on. Tap to answer without a clock.':'Clock off. Tap to switch it on.');
      }
    };
  }

  // ---------- the window behind the stand: twelve petals of coloured glass ----------
  function roseWindow(S,y,z){
    const glass=S.picture(512,512,(x,w)=>{
      const hues=['#2c6fb0','#c8433a','#e2b03c','#3b8f5a','#7a4c9c','#3a9db8'],mid=w/2;
      x.fillStyle='#3b3226';x.fillRect(0,0,w,w);x.lineWidth=7;x.strokeStyle='#3b3226';
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        x.fillStyle=hues[i%6];x.beginPath();x.moveTo(mid+Math.cos(a-.22)*62,mid+Math.sin(a-.22)*62);x.lineTo(mid+Math.cos(a-.24)*180,mid+Math.sin(a-.24)*180);
        x.arc(mid+Math.cos(a)*180,mid+Math.sin(a)*180,44,a-Math.PI/2,a+Math.PI/2);x.lineTo(mid+Math.cos(a+.22)*62,mid+Math.sin(a+.22)*62);x.closePath();x.fill();x.stroke();
        x.fillStyle=hues[(i+3)%6];x.beginPath();x.arc(mid+Math.cos(a+Math.PI/12)*226,mid+Math.sin(a+Math.PI/12)*226,18,0,7);x.fill();
      }
      x.fillStyle='#fff3c9';x.beginPath();x.arc(mid,mid,50,0,7);x.fill();x.stroke();
    });
    S.part(S.scene,new THREE.CircleGeometry(.62,48),S.ownMat({map:glass,color:'#a9b0d6'}),0,y,z);
    S.ring(S.scene,.64,.05,S.mat('#c9b792','stone'),0,y,z);
  }

  // ---------- the candle stand ----------
  // One column for each player and one step for each turn. Alone: two rows of five.
  function candleStand(S,players,turns){
    const alone=players===1,cols=alone?5:players,rows=alone?turns/5:turns;
    const gap=alone?.3:Math.max(.27,.5-players*.04),rise=.2,deep=.2,g=S.group(S.scene,0,0,0),width=cols*gap+.16;
    for(let r=0;r<rows;r++)S.box(g,width,.05,deep,S.mat('#6a4226','wood'),0,.62+r*rise,-r*deep);
    for(const x of [-1,1]){
      S.box(g,.05,.62+(rows-1)*rise,.05,S.mat('#4f301b','wood'),x*(width/2-.04),(.62+(rows-1)*rise)/2,-(rows-1)*deep-.06);
      S.box(g,.05,.6,.05,S.mat('#4f301b','wood'),x*(width/2-.04),.3,.04);
    }
    const candles=[],white=S.mat('#fff7e2'),wick=S.mat('#3a2c20'),brass=S.mat(GOLD,'gold');
    for(let p=0;p<cols;p++)for(let r=0;r<rows;r++){
      const c=S.group(g,(p-(cols-1)/2)*gap,.645+r*rise,-r*deep);
      S.tube(c,.062,.05,.035,brass,0,.018,0);
      S.tube(c,.034,.036,.13,alone?white:S.mat(PRACTICE_TRIVIA_PLAYERS[p][1]),0,.095,0);S.tube(c,.004,.004,.025,wick,0,.17,0);
      const fire=PracticeStage.flame(S,c,.165,.8,false);fire.visible=false;fire.scale.setScalar(.01);
      candles.push({player:alone?0:p,turn:alone?r*5+p:r,fire,size:0});
    }
    const glow=new THREE.PointLight(S.tint('#ffb457'),0,5,1.5);glow.position.set(0,1.1+rows*rise,.7);S.scene.add(glow);
    let light=.55;
    return {width,remove(){S.scene.remove(g,glow);},top:.62+(rows-1)*rise+.36,
      column:p=>S.V((p-(cols-1)/2)*gap,.5,.12),
      place:(player,turn)=>candles.find(c=>c.player===player&&c.turn===turn).fire.getWorldPosition(S.V()),
      // A small flame stands for a right answer with a hint.
      kindle(player,turn,size){
        const c=candles.find(k=>k.player===player&&k.turn===turn);c.fire.visible=true;c.size=size;
        S.tween(650,k=>c.fire.scale.setScalar(Math.max(.01,size*(1-Math.pow(1-k,3)))));
      },
      update(dt){
        const lit=candles.filter(c=>c.size);
        for(const c of lit)c.fire.userData.flicker(S.clock);
        light+=(Math.min(1.9,.55+lit.length*.2)-light)*Math.min(1,dt*3);
        glow.intensity=light*(1+Math.sin(S.clock*9)*.03);
      }
    };
  }

  // ---------- MG23: Did you know? ----------
  const trivia={
    how:['Read the question and tap your answer. The light bulb takes two wrong answers away.',
      'Together: answer in turn and pass the phone on. A right answer earns 2 points, or 1 with a hint.',
      'Every answer comes with something to remember. Tap the clock to switch it off.'],
    note:'The questions come from the Bible, the Catechism, the Missal and other Church sources.',
    hints:false,
    start(c){
      const S=c.S;
      PracticeStage.church(S,{wall:-2.4,step:false,crucifix:false,windows:false});S.dusk();
      roseWindow(S,2.2,-2.33);
      const SECONDS=c.rules.seconds||PRACTICE_TRIVIA_SECONDS;
      let players=lastPlayers,round=[],answers=[],index=-1,state='players',left=0,hinted=false,stand=null,tags=[],ticked=0,times=0;
      const clock=makeClock(()=>{
        if(state!=='ask')return;
        clockOn=!clockOn;ticked=0;clock.set(left,clockOn);c.cue('tick');
      },SECONDS);
      clock.set(SECONDS,clockOn);clock.show(false);
      const names=PRACTICE_TRIVIA_PLAYERS;
      // The candles stay in the upper two thirds, clear of the box in which the answer is explained.
      function see(target,ms){
        const w=target.width+.2,h=Math.max((target.top-.5)/.66,w*1.12);
        S.view({at:[0,.55+h*.2,-.2],dir:[0,.24,1],w,h,d:.4},ms);
      }

      function askPlayers(){
        see({width:1.66,top:1.18},1);
        c.task('How many are playing?','Alone, or together with one phone.');
        c.dock(names.map((_,i)=>({text:i?String(i+1):'Just me',aria:i?i+1+' players':'Just me',kind:i+1===lastPlayers?'chosen':'',act:()=>begin(i+1)})),{columns:3});
      }
      function begin(n){
        players=lastPlayers=n;state='begin';c.cue('tick');
        round=practiceTriviaRound(c.seed+'|'+times++,n,loadSeen());answers=[];index=-1;
        stand?.remove();for(const t of tags)t.remove();tags=[];
        stand=candleStand(S,n,practiceTriviaTurns(n));
        if(n>1)tags=names.slice(0,n).map(([name,colour],p)=>{const t=S.spot(stand.column(p),name,null,{kind:'tag player'});t.el.style.background=colour;return t;});
        see(stand,900);
        next();
      }
      const item=()=>round[index];
      function next(){
        index++;c.say('');c.progress(index,round.length);
        if(index===round.length){finish();return;}
        if(players>1)pass();else ask();
      }
      // Nobody sees the next question before the phone has changed hands.
      function pass(){
        const [name,colour]=names[item().player];
        state='pass';clock.show(false);
        tags.forEach((t,p)=>t.mark('now',p===item().player));
        c.task(name+(index?', it is your turn!':' goes first!'),'Question '+(item().turn+1)+' of '+practiceTriviaTurns(players)+'. '+(index?'Pass the phone to '+name+'.':'Who takes this colour?'));
        c.dock([{text:'I am '+name+': show my question',colour,kind:'primary',act:ask}],{columns:1,focus:true});
      }
      function ask(){
        state='ask';left=SECONDS;ticked=0;hinted=false;
        // Together, everyone starts without a hint.
        if(players>1&&c.hints)c.setHints(false);
        if(c.hints)hinted=true;
        saveSeen(item().id);
        clock.show(true);clock.set(left,clockOn);
        c.say('');c.task(item().q,(players>1?names[item().player][0]+' \u00B7 ':'')+PRACTICE_TRIVIA_TOPICS[item().topic]);
        choices();
      }
      function choices(){
        c.dock(item().choices.map(text=>({text,kind:'answer',disabled:hinted&&!item().hint.includes(text),act:()=>answer(text)})),{columns:2,focus:true});
      }
      function answer(choice){
        if(state!=='ask')return;
        state='told';clock.show(false);
        const q=item(),ok=choice===q.a;answers[index]={choice,hinted};
        c.cue(ok?'ok':'bad');
        if(ok){
          stand.kindle(q.player,q.turn,players>1&&hinted?.62:1);
          S.burst(stand.place(q.player,q.turn),players>1?names[q.player][1]:'#ffd35c',14);
        }
        c.progress(index+1,round.length);
        c.say((ok?'Yes! ':choice?'Not quite. ':'Time is up. ')+'Did you know? '+q.fact+cite(q.ref),ok?'ok':'bad');
        // The answers stay in one row, so that nothing below the thumb jumps.
        const shown=[{text:'\u2713 '+q.a,kind:'right'+(ok||!choice?' wide':''),aria:'Right answer: '+q.a,disabled:true}];
        if(choice&&!ok)shown.unshift({text:choice,kind:'wrong',aria:'Your answer: '+choice,disabled:true});
        const at=S.clock;
        // A second tap of an eager thumb does not skip the fact.
        shown.push({text:index+1===round.length?'See the result':'Next',kind:'primary wide',act:()=>{if(state==='told'&&S.clock-at>.6)next();}});
        c.dock(shown,{columns:2,focus:true});
      }
      function finish(){
        state='done';clock.show(false);
        const result=practiceTriviaResult(round,answers,players);
        if(players===1)c.finish({correct:result.correct,total:result.total,details:result.details.map(d=>({...d,ref:sourcesShown()?d.ref:''}))});
        else c.finish({correct:result.correct,total:result.total,title:result.title,
          score:'Together you knew '+result.correct+' of '+result.total+' answers.',board:result.board});
      }
      // The same players go straight on to the next level.
      if(c.goesOn)begin(lastPlayers);else askPlayers();
      return {
        hints(on){
          if(state!=='ask'||!on||hinted)return;
          hinted=true;choices();
        },
        // The same players start over at once; before the first question there is nothing to start over.
        restart(){if(state!=='players')begin(players);},
        stop(){clock.remove();},
        update(dt){
          stand?.update(dt);
          if(state!=='ask'||!clockOn)return;
          left=Math.max(0,left-dt);clock.set(left,true);
          const second=Math.ceil(left);
          if(second<=5&&second>0&&second!==ticked){ticked=second;c.cue('tick');}
          if(!left)answer('');
        }
      };
    }
  };
  return {MG23:trivia};
})());
