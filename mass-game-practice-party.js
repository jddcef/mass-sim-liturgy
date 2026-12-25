'use strict';
// MG24, Parish charades: a party game for one phone. One player holds the phone on the forehead, the others explain
// or act the word on it, and the holder guesses until the time is up. Nodding the phone down is "got it" and tilting
// it up is "pass"; where the browser gives no tilt, the two buttons do the same. The cards, the rules of the tilt and
// the score live in mass-game-logic.js.
Object.assign(PracticeGames,(()=>{
  const byId=id=>document.getElementById(id);
  const icon=(name,size)=>typeof GameIcons!=='undefined'&&GameIcons.svg?GameIcons.svg(name,size):'';
  const sound=(name,...args)=>{if(typeof GameAudio!=='undefined')try{GameAudio[name](...args);}catch{}};
  const buzz=ms=>{try{navigator.vibrate?.(ms);}catch{}};
  // Kept for the next game: the choices, and the words already seen today.
  const prefs={teams:1,seconds:60,tilt:true},seen=new Set();
  const teamName=i=>'Team '+PRACTICE_PARTY_TEAMS[i];
  const words=n=>n+(n===1?' word':' words');

  function make(tag,className,text){
    const n=document.createElement(tag);if(className)n.className=className;if(text!==undefined)n.textContent=text;return n;
  }
  function press(text,act,className=''){
    const b=make('button',className,text);b.type='button';b.onclick=act;return b;
  }

  const party={
    how:['One player holds the phone sideways on the forehead, with the screen towards the others.',
      'The others explain the word without saying it, or any part of it. With \u201CAct it out\u201D they may not speak at all.',
      'Guessed it? Nod the phone down. Too hard? Tilt it up to pass. The two buttons on the screen do the same.'],
    note:'Act with respect: these cards leave out the sacraments and the most sacred moments of the Mass. Hold the phone with both hands, and keep some room around you.',
    hints:true,
    start(c){
      const room=byId('practiceRoom'),host=make('div','party');byId('practiceSpots').append(host);
      const turns=[];
      let shownSecond=0,stage='packs',pack=null,deck=[],turn=null,left=0,count=0,raised=0,cover=0,covering=null;
      let pose=null,live=false,ready=false,turnSide=1,size='',card=null,lock=null,over=false;

      // ---------- screens in the hand: the packs, getting ready, the words of the turn ----------
      function screen(name,...children){
        stage=name;card=null;size='';delete room.dataset.party;
        const page=make('div','partyPage '+name);page.append(...children);host.replaceChildren(page);
        return page;
      }
      function choice(label,values,current,pick){
        const row=make('div','partyChoice'),group=make('div','practiceSegments');
        group.setAttribute('role','group');group.setAttribute('aria-label',label);
        for(const [value,text] of values){
          const b=press(text,()=>{for(const other of group.children)other.setAttribute('aria-pressed',String(other===b));c.cue('tick');pick(value);});
          b.setAttribute('aria-pressed',String(value===current));group.append(b);
        }
        row.append(make('span','',label),group);return row;
      }
      const team=()=>turns.length%prefs.teams,round=()=>Math.floor(turns.length/prefs.teams);
      function packs(){
        const grid=make('div','partyPacks');
        for(const p of PRACTICE_PARTY_PACKS){
          const b=press('',()=>{
            pack=p;askForTilt();getReady();
          },'partyPack');
          b.dataset.pack=p.id;b.style.background=p.colour;b.innerHTML=icon(p.icon,30);
          b.append(make('strong','',p.name),make('span','',p.about));grid.append(b);
        }
        const parts=[make('h3','','Parish charades'),grid];
        if(turns.length&&prefs.teams>1)parts.splice(1,0,make('p','partyTotals','Next: '+teamName(team())));
        // The teams and the time are fixed once somebody has played.
        if(!turns.length)parts.push(
          choice('Teams',[[1,'None'],[2,'2'],[3,'3'],[4,'4']],prefs.teams,v=>{prefs.teams=v;}),
          choice('Time',[[60,'60 seconds'],[90,'90 seconds']],prefs.seconds,v=>{prefs.seconds=v;}));
        screen('packs',...parts);room.dataset.party='title';
      }
      // iPhones ask the player first, and only after a tap. Android gives the tilt without asking.
      function askForTilt(){
        try{if(typeof DeviceOrientationEvent!=='undefined')DeviceOrientationEvent.requestPermission?.().catch(()=>{});}catch{}
      }
      // The big card itself waits for the first tap. With tilt it also starts by itself on the forehead.
      function getReady(){
        raised=0;count=3;left=prefs.seconds;cover=0;covering=null;ready=false;over=false;turn=null;letSleep();
        bigCard();tellReady();clock();card.got.focus({preventScroll:true});
      }
      function tellReady(){
        const tilting=live&&prefs.tilt;
        card.root.classList.toggle('tilts',live);card.tilt.setAttribute('aria-pressed',String(prefs.tilt));
        if(stage!=='wait')return;
        card.cover.className='partyCover on';
        card.cover.replaceChildren(make('strong','partyWho',prefs.teams>1?teamName(team()):pack.name),
          make('span','',(pack.act?'Act it, no talking! ':'')+(tilting?'Phone on your forehead':'Phone on your forehead, then tap')),
          make('span','partyKeys',tilting?'Nod down: got it. Tilt up: pass.':''));
      }
      function review(){
        const list=make('ul','partyWords'),head=make('h3'),totals=make('p','partyTotals'),row=make('div','partyRow');
        const tell=()=>{
          turn.got=turn.words.filter(w=>w.got).length;
          head.textContent=(prefs.teams>1?teamName(turn.team)+': ':'')+words(turn.got);
          const score=practicePartyScore(turns,prefs.teams,prefs.seconds);
          totals.hidden=prefs.teams===1;totals.textContent=score.totals.map((n,i)=>PRACTICE_PARTY_TEAMS[i]+' '+n).join(' \u00B7 ');
        };
        for(const w of turn.words){
          const b=press('',()=>{w.got=!w.got;paint();c.cue('tick');tell();}),li=make('li');
          const mark=make('i'),text=make('span');text.append(make('strong','',w.word),make('small','',w.hint));b.append(mark,text);
          const paint=()=>{b.setAttribute('aria-pressed',String(w.got));mark.textContent=w.got?'\u2713':'';};
          paint();li.append(b);list.append(li);
        }
        tell();
        const next=press(prefs.teams>1?'Next: '+teamName(team()):'Another round',getReady,'partyGo');
        row.append(next,press('Other words',packs));
        if(practicePartyScore(turns,prefs.teams,prefs.seconds).even)row.append(press('Finish',finish));
        screen('review',head,totals,make('p','partySmall','Counted wrong? Tap a word to change it.'),list,row);next.focus({preventScroll:true});
      }
      function finish(){
        const s=practicePartyScore(turns,prefs.teams,prefs.seconds);
        c.finish({correct:s.correct,total:s.total,
          title:prefs.teams===1?'Well played!':s.leaders.length===1?teamName(s.leaders[0])+' wins!':'It is a draw!',
          score:prefs.teams===1?'Best turn: '+words(s.best):s.totals.map((n,i)=>PRACTICE_PARTY_TEAMS[i]+' '+n).join(' \u00B7 '),
          note:'The stars are for the best turn. '+words(s.total)+' in '+prefs.seconds+' seconds earns all three.'});
      }

      // ---------- the big card on the forehead ----------
      function bigCard(){
        stage='wait';size='';shownSecond=0;room.dataset.party='card';
        card={root:make('div','partyCard'),word:make('div','partyWord'),hint:make('p','partyHint'),cover:make('div','partyCover'),
          bar:make('i'),seconds:make('b','partySeconds')};
        card.root.style.setProperty('--pack',pack.colour);
        const clock=make('div','partyClock'),track=make('span','partyTrack'),tools=make('div','partyTools'),marks=make('div','partyMarks');
        track.append(card.bar);clock.append(track,card.seconds,tools);
        // The same light bulb as at the top of the other games, which is out of sight here.
        const bulb=press('',()=>byId('practiceHints').click(),'partyBulb');bulb.innerHTML=byId('practiceHints').innerHTML;
        card.tilt=press('',()=>{prefs.tilt=!prefs.tilt;raised=0;ready=false;c.cue('tick');tellReady();},'partyBulb partyTilt');
        card.tilt.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><path class="glass" d="M3 8.500h18v7H3z"/><path d="M8 4.500q4-3 8 0 M8 19.500q4 3 8 0"/></svg>';
        card.tilt.append(make('span','','Tilt'));
        const again=press('',getReady,'partyAgain');again.setAttribute('aria-label','Start this turn again');
        again.innerHTML=byId('practiceRestart').innerHTML;
        const stop=press('\u2715',()=>{if(stage==='wait')packs();else if(stage==='count')getReady();else if(stage==='play')timeUp();});stop.setAttribute('aria-label','Stop this turn');
        again.hidden=true;card.again=again;card.bulb=bulb;tools.append(bulb,card.tilt,again,stop);
        const middle=make('div','partyMiddle');middle.append(card.word,card.hint);
        card.got=press('Got it',()=>mark('got'),'got');marks.append(press('Pass',()=>mark('pass'),'pass'),card.got);
        card.root.append(clock,middle,marks,card.cover);
        const page=make('div','partyStage');page.append(card.root);host.replaceChildren(page);
        // The first tap anywhere starts the turn.
        card.root.addEventListener('click',event=>{
          if(stage!=='wait'||event.target.closest('.partyTools'))return;
          event.stopPropagation();countdown();
        },true);
        showHints();lay();
      }
      function showHints(){
        if(!card)return;
        card.bulb.setAttribute('aria-pressed',String(c.hints));card.hint.classList.toggle('off',!c.hints);size='';
      }
      // On an upright page the card is turned, so that the word fills the long side of a phone held sideways.
      function lay(){
        const w=host.clientWidth,h=host.clientHeight,now=w+'x'+h+':'+turnSide+c.hints+card.word.textContent;
        if(!w||now===size)return;
        size=now;
        const upright=h>w,long=upright?h:w,short=upright?w:h,s=card.root.style;
        s.width=long+'px';s.height=short+'px';s.left=(w-long)/2+'px';s.top=(h-short)/2+'px';
        s.transform=upright?'rotate('+90*turnSide+'deg)':'none';
        s.setProperty('--short',short+'px');
        let px=Math.min(short*.34,long*.17,190);const box=card.word;
        const room=()=>card.root.querySelector('.partyMiddle').clientHeight-(c.hints?card.hint.offsetHeight+8:0);
        for(box.style.fontSize=px+'px';px>22&&(box.scrollWidth>box.clientWidth+1||box.offsetHeight>room());)box.style.fontSize=(px*=.94)+'px';
      }
      function countdown(){
        stage='count';card.again.hidden=false;turn={team:team(),words:[],got:0};
        deck=practicePartyDraw(pack.id,seen,c.seed+turns.length,round());
        card.root.classList.add('counting');tellCount();keepAwake();sound('ensure');
      }
      function tellCount(){
        card.cover.className='partyCover on';card.cover.replaceChildren(make('strong','',String(Math.ceil(count))),make('span','','Phone on your forehead!'));c.cue('tick');
      }
      function deal(){
        // A pack that runs out during a long turn starts again.
        if(!deck.length)deck=practicePartyDraw(pack.id,seen,c.seed+turns.length+'|again'+turn.words.length,round());
        const next=deck.shift();seen.add(next.word);
        turn.words.push({...next,got:false});
        card.word.textContent=next.word;card.hint.textContent=next.hint;size='';lay();
      }
      function clock(){
        const s=Math.ceil(left);
        card.bar.style.transform='scaleX('+Math.max(0,left/prefs.seconds)+')';
        if(s===shownSecond)return;
        shownSecond=s;card.seconds.textContent=s;card.root.classList.toggle('late',s<=10);
        if(stage==='play'&&s<=5&&s>0)c.cue('tick');
      }
      function mark(kind,byTilt=false){
        if(stage!=='play'||covering)return;
        turn.words[turn.words.length-1].got=kind==='got';
        covering={kind,byTilt};cover=.55;
        card.cover.className='partyCover on '+kind;
        card.cover.replaceChildren(make('strong','',kind==='got'?'Got it!':'Pass'),make('span','',byTilt?'Phone upright again for the next word':''));
        if(kind==='got')c.cue('ok');else c.cue('thud');
        buzz(kind==='got'?70:[40,50,40]);
      }
      function timeUp(){
        if(stage!=='play')return;
        stage='over';over=true;letSleep();buzz([180,90,180]);sound('towerBell',79,.3);
        card.cover.className='partyCover on time';card.cover.replaceChildren(make('strong','','Time!'),make('span','','Take the phone down'));
        turn.got=turn.words.filter(w=>w.got).length;turns.push(turn);
        c.later(1500,review);
      }

      // ---------- the phone itself ----------
      function feel(event){
        if(event.beta===null||event.gamma===null||event.beta===undefined)return;
        pose=practicePartyPose(event.beta,event.gamma);
        if(!live){live=true;if(card)tellReady();}
      }
      async function keepAwake(){
        // The screen would go dark during a turn, because tilting does not count as touching.
        try{
          const got=await navigator.wakeLock?.request('screen');
          if(!got)return;
          if(over||lock||!host.isConnected)got.release();else lock=got;
        }catch{}
      }
      function letSleep(){try{lock?.release();}catch{}lock=null;}
      window.addEventListener('deviceorientation',feel);

      packs();
      return {
        hints:showHints,
        // The restart arrow plays the last turn again and keeps the scores of the others.
        // On the choice of words it starts the whole game again.
        restart(){
          if(stage==='packs'){turns.length=0;packs();return;}
          if(stage==='review')turns.pop();
          getReady();
        },
        key(key,down){
          if(!down||stage!=='play')return false;
          if(key==='ArrowDown'){mark('got');return true;}
          if(key==='ArrowUp'){mark('pass');return true;}
          return false;
        },
        update(dt){
          const tilting=live&&prefs.tilt&&pose;
          if(!card)return;
          if(live&&Math.abs(pose.side)>.6)turnSide=Math.sign(pose.side);
          lay();
          if(stage==='wait'){
            raised=tilting&&practicePartyRaised(pose)?raised+dt:0;
            if(raised>.7)countdown();
            return;
          }
          if(stage==='count'){
            const was=Math.ceil(count);count-=dt;
            if(count<=0){stage='play';card.root.classList.remove('counting');deal();card.cover.className='partyCover';}
            else if(Math.ceil(count)!==was)tellCount();
            return;
          }
          if(stage!=='play')return;
          left-=dt;clock();
          if(tilting){
            const t=practicePartyTilt(ready,pose);ready=t.ready;
            if(t.mark)mark(t.mark,true);
          }
          if(covering){
            cover-=dt;
            if(cover<=0&&(!covering.byTilt||ready||!tilting)&&left>0){
              covering=null;deal();card.cover.className='partyCover';
            }
          }
          if(left<=0)timeUp();
        },
        stop(){window.removeEventListener('deviceorientation',feel);over=true;letSleep();delete room.dataset.party;}
      };
    }
  };
  return {MG24:party};
})());
