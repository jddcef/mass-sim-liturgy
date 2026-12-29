'use strict';
// MG29: Catechism class. The children sit on benches that rise towards the back. They stand up one after the other, each
// with a part of the lesson; then the player taps them in the same order. The lessons, the order and the score are in
// mass-game-logic.js (PRACTICE_CLASS_LESSONS, practiceClass...).
Object.assign(PracticeGames,(()=>{
  const {cite}=PracticeGames;
  // How many children sit in each row, from the front: on an upright screen, and on a wide one.
  const ROWS={tall:{4:[2,2],5:[3,2],6:[3,3],7:[2,3,2],8:[3,2,3],10:[3,4,3]},wide:{4:[4],5:[5],6:[3,3],7:[4,3],8:[4,4],10:[5,5]}};
  const GAP=.86,DEEP=1.05,RISE=.46,SIZE=.72,SEAT=.36;
  const GIRLS=['Thandi','Grace','Mia','Anna','Zanele'],CLOTHES=['#3f7fc1','#c8433a','#e2b03c','#3b8f5a','#8a5bb0','#e07f3a','#2f9a9a','#d0698f','#5468b8','#8aa33a'];
  // The same child always looks the same. Hair and skin are picked so that the children are easy to tell apart.
  const DARK=['Thandi','Sipho','Themba','Zanele','Grace'],STYLES={Thandi:'afro',Sipho:'buzz',Themba:'short',Zanele:'bun',Grace:'bob',Luke:'sidePart',Mia:'ponytail',Anna:'long',Daniel:'curly',Joseph:'short'};
  const HAIR={Luke:'#8a5a30',Mia:'#d1a860',Anna:'#5a3a22',Daniel:'#2a1c14',Joseph:'#a8462a'};
  function looks(name){
    const options={vest:'lay',child:true,sex:GIRLS.includes(name)?'female':'male',colour:CLOTHES[PRACTICE_CLASS_NAMES.indexOf(name)]};
    let app,i=0;do app=PeopleModels.appearance({...options,seed:'class-'+name+i++});while(app.dark!==DARK.includes(name));
    return {...app,hair:{style:STYLES[name],colour:HAIR[name]||'#1d1512'}};
  }
  const NOTES=[60,62,64,65,67,69,71,72,74,76];

  function room(S,rows,widest,state){
    const wall=-(rows-1)*DEEP-1.35,top=(rows-1)*RISE,wood=S.mat('#a5713f','wood'),dark=S.mat('#7a5030','wood');
    S.scene.background=S.tint('#efe4cd');
    S.part(S.scene,new THREE.PlaneGeometry(30,16),S.mat('#cdb48c','wood'),0,0,4,-Math.PI/2);
    S.box(S.scene,30,9,.2,S.mat('#efe4cd'),0,4.5,wall-.1);S.box(S.scene,30,1.1+top,.04,S.mat('#a9c4bd'),0,(1.1+top)/2,wall+.02);S.box(S.scene,30,.05,.07,S.mat('#8a6a42','wood'),0,1.1+top,wall+.03);
    const width=widest*GAP+.5;
    for(let r=0;r<rows;r++){
      const z=-r*DEEP,y=r*RISE;
      if(r)S.box(S.scene,width,y,DEEP,S.mat(r%2?'#b98f5c':'#c49b68','wood'),0,y/2,z+.12);
      S.box(S.scene,width-.2,.05,.36,wood,0,y+SEAT-.03,z-.06);
      for(const x of [-1,0,1])S.box(S.scene,.05,SEAT-.05,.3,dark,x*(width/2-.25),y+(SEAT-.05)/2,z-.06);
    }
    // The blackboard: the name of the lesson, and a chalk mark for each child that stands up in this round.
    const lesson=PRACTICE_CLASS_LESSONS[state.id],bw=widest<4?1.6:1.95,bh=bw*.488,by=top+1.95;
    const board=S.picture(1024,500,(g,w,h,lit=0)=>{
      g.fillStyle='#2c5745';g.fillRect(0,0,w,h);
      g.fillStyle='rgba(255,255,255,.035)';for(let i=0;i<14;i++)g.fillRect(i*83%w,(i*131)%h,260,46);
      g.fillStyle=g.strokeStyle='#f5f2e4';g.textAlign='center';g.textBaseline='middle';
      let size=104;const words=lesson.title.split(' ');let lines;
      for(;;size-=4){
        g.font='700 '+size+'px Georgia, serif';lines=[''];
        for(const word of words){const now=lines[lines.length-1],more=now?now+' '+word:word;if(now&&g.measureText(more).width>w-110)lines.push(word);else lines[lines.length-1]=more;}
        if(lines.length<3&&lines.every(l=>g.measureText(l).width<w-100))break;
      }
      lines.forEach((l,i)=>g.fillText(l,w/2,h*.4+(i-(lines.length-1)/2)*size*1.12));
      const n=state.order.length,step=Math.min(78,(w-140)/n);g.lineWidth=6;
      for(let i=0;i<n;i++){g.beginPath();g.arc(w/2+(i-(n-1)/2)*step,h*.83,17,0,7);if(i<lit)g.fill();else g.stroke();}
    });
    const bx=.26;
    S.box(S.scene,bw+.12,bh+.12,.05,dark,bx,by,wall+.04);S.part(S.scene,new THREE.PlaneGeometry(bw,bh),S.ownMat({map:board}),bx,by,wall+.07);
    // The catechist stands on the last step, beside the board.
    S.box(S.scene,width,top+.02,.8,S.mat('#b98f5c','wood'),0,(top+.02)/2,wall+.42);
    const teacher=S.person({seed:'catechist',x:-bw/2-.1,z:wall+.36,turn:.3,scale:.94,look:{outfit:{kind:'blouseSkirt',main:'#7c3f58',second:'#38405c',skirt:true,shirt:'#7c3f58',tie:'',shoes:'#2a211b',hem:.4,sleeves:'long'},sex:'female',age:'adult',beard:'',hair:{style:'bun',colour:'#3a2618'}}});
    teacher.root.position.y=top+.02;
    return {board,width:Math.max(width,bw+1.1),top:by+bh/2+.08,wall};
  }

  const lesson={
    how:['The children stand up one after the other, and each says a part of the lesson. Watch who stands up, and when.',
      'Then tap the same children in the same order. You may begin as soon as the last one stands up. In every round more of them stand up.',
      'Every round is quicker than the one before. With hints on, you see the words that come next. After a mistake you keep your place and try another child. \u201CShow me again\u201D shows the round from the beginning. Either costs a point.'],
    note:'Each lesson has an order of its own. If you know it by heart, you only have to remember who says what.',
    hints:true,clock:true,quick:true,
    start(c){
      const S=c.S,V=S.V,rules=c.rules||{},pace=rules.pace||1;
      let state=practiceClass(c.seed,rules,c.met),mode='wait',shown=0,now=null,known=0;
      const words=PRACTICE_CLASS_LESSONS[state.id],n=state.children.length,tall=S.size.h>S.size.w;
      const rows=ROWS[tall?'tall':'wide'][n],widest=Math.max(...rows)+(rows.some((k,r)=>r&&k===rows[r-1])?.5:0),place=room(S,rows.length,widest,state);
      S.orbit.on=false;
      S.view({at:[0,place.top/2-.02,-(rows.length-1)*DEEP/2],dir:[0,.3,1],w:place.width+.1,h:place.top+.5,d:(rows.length-1)*DEEP/2},1);

      // ---------- the children ----------
      const bubbleAt=V(),bubble=S.spot(bubbleAt,'',null,{kind:'bubble off',alone:true}),spoken=document.createElement('div');
      spoken.className='practiceSpoken';spoken.setAttribute('aria-live','polite');document.getElementById('practiceRoom').append(spoken);
      const children=[];
      rows.forEach((count,r)=>{
        // Two rows of the same length are set half a place apart, so that nobody sits right behind another.
        const aside=rows.some((k,i)=>i&&k===rows[i-1])?(r%2?.25:-.25)*GAP:0;
        for(let i=0;i<count;i++){
          const seat=children.length,{name}=state.children[seat],x=(i-(count-1)/2)*GAP+aside,y=r*RISE,z=-r*DEEP;
          const p=S.person({seed:'class'+name,x,z,scale:SIZE,app:looks(name)});
          p.root.position.y=y;p.extra={seat:SEAT,back:.04};p.set('sit');
          const child={seat,name,p,x,y,z,left:0};
          child.tag=S.spot(V(x,y+.06,z+.4),name,()=>choose(seat),{kind:'place small',alone:true});
          children.push(child);
        }
      });
      // The button keeps its place while the class is busy, so that the picture stays still.
      const rest=()=>c.dock([{text:'Show me again',disabled:true}],{columns:1});
      // The child nearest to the finger, measured on the screen from the knees to the head: the children behind look out
      // between those in front.
      function childAt(x,y){
        const flat=(child,h)=>{const q=V(child.x,child.y+h,child.z+.1).project(S.cam);return [(q.x+1)/2*S.size.w,(1-q.y)/2*S.size.h];};
        let best=null,least=1;
        for(const child of children){
          const [ax,ay]=flat(child,.3),[bx,by]=flat(child,child===now?1.2:.9),tall=Math.hypot(bx-ax,by-ay);
          const k=Math.max(0,Math.min(1,((x-ax)*(bx-ax)+(y-ay)*(by-ay))/(tall*tall))),off=Math.hypot(x-ax-k*(bx-ax),y-ay-k*(by-ay))/Math.max(26,tall*.6);
          if(off<least){least=off;best=child;}
        }
        return best;
      }
      const speed=()=>practiceClassSpeed(state,pace);
      const part=seat=>practiceClassPart(state,seat);
      function sit(child){
        if(!child)return;
        child.left=0;child.p.set('sit');child.tag.mark('chosen',false);PeopleModels.talk(child.p.figure,0);
        if(now===child){now=null;bubble.mark('off');}
      }
      function stand(seat,seconds,text=part(seat),bad=false){
        const child=children[seat];if(now!==child)sit(now);
        now=child;child.left=seconds;child.tag.mark('chosen',!bad);
        if(!bad){child.p.set('stand');if(typeof GameAudio!=='undefined')try{GameAudio.chime(NOTES[state.children[seat].part]);}catch{}}
        bubbleAt.set(child.x,child.y+(child.p.posture==='sit'?1.25:1.62),child.z);bubble.say(text);bubble.mark('off',false).mark('no',bad);
        spoken.textContent=child.name+': '+text;
      }

      // ---------- the class shows it ----------
      function show(){
        mode='show';shown=0;for(const child of children)child.p.brisk=1.1*speed();
        c.progress(state.round,state.steps.length);place.board.redraw(practiceClassAsked(state).length);
        for(const child of children)child.tag.mark('glow',false);
        c.task('Watch: who stands up, and when?',words.title+(state.round?', with '+practiceClassAsked(state).length+' children':''));rest();
        c.later(state.round||state.slips?500:350,showNext);
      }
      function showNext(){
        const asked=practiceClassAsked(state);
        const seat=asked[shown],text=part(seat);
        // What is new, or shown again, stays long enough to be read.
        const seconds=practiceClassSeconds(text,speed(),shown>=known||state.slips>0);
        stand(seat,seconds+.4);shown++;
        // The player may begin while the last child is still getting up.
        if(shown===asked.length)ask();else c.later(seconds*1000,showNext);
      }

      // ---------- the player repeats it ----------
      function ask(){
        mode='ask';known=practiceClassAsked(state).length;tell();
        c.dock([{text:'Show me again',act:()=>{if(mode!=='ask')return;sit(now);state=practiceClassAgain(state);c.cue('tick');show();}}],{columns:1});
      }
      // `wrong`: the child that was tapped by mistake. It is said here, where the player looks, and covers nobody.
      function tell(wrong=null){
        const asked=practiceClassAsked(state),seat=asked[state.at];
        c.task(wrong?'Not '+wrong.name+' yet. Try again.':state.at?'Who is next?':'Tap the children in the same order.',
          c.hints?(state.at?'Next: ':'First: ')+'\u201C'+part(seat)+'\u201D':(state.at+1)+' of '+asked.length);
        // Nobody gets stuck: after a second mistake for the same place the right name lights up.
        for(const child of children)child.tag.mark('glow',state.misses>1&&child.seat===seat);
      }
      function choose(seat){
        if(mode!=='ask')return;
        const before=state;state=practiceClassTap(state,seat);
        if(state.event==='wrong'){
          const child=children[seat];
          c.cue('bad');stand(seat,1.1,'Not me yet!',true);tell(child);
          // Tapped twice quickly, it must not end up beside its place.
          child.p.root.position.x=child.x;S.shake(child.p.root);
          child.tag.mark('wrong');const id=child.miss=(child.miss||0)+1;c.later(900,()=>{if(child.miss===id)child.tag.mark('wrong',false);});
          return;
        }
        const last=state.event!=='right';
        stand(seat,last?1.1:.9,PRACTICE_CLASS_LESSONS[before.id].parts[before.children[seat].part]);
        if(!last){tell();return;}
        mode='told';for(const child of children)child.tag.mark('glow',false);
        c.progress(state.round,state.steps.length);rest();
        c.task(state.done?'Now everyone together!':'Well done!',state.done?words.title:'Now some more children join in.');
        c.later(700,()=>c.cue('ok'));
        c.later(1300,state.done?together:show);
      }
      function together(){
        mode='end';sit(now);place.board.redraw(state.order.length);
        for(const child of children){child.p.set('stand');S.burst(V(child.x,child.y+1.35,child.z),CLOTHES[PRACTICE_CLASS_NAMES.indexOf(child.name)],5);}
        if(typeof GameAudio!=='undefined')try{GameAudio.organ([60,64,67,72],2.2);}catch{}
        if(!c.met.includes(state.id))c.met.push(state.id);
        c.later(2300,()=>{for(const child of children)PeopleModels.talk(child.p.figure,0);c.finish({...practiceClassResult(state),note:words.title+': '+practiceClassText(state.id)+cite(words.ref)});});
      }

      c.progress(0,state.steps.length);c.task('Watch: who stands up, and when?',words.title);rest();
      c.later(1,show);
      return {
        down(x,y){const child=childAt(x,y);if(child)choose(child.seat);return !!child;},
        hover:(x,y)=>mode==='ask'&&childAt(x,y)?'pointer':'',
        hints(){if(mode==='ask')tell();},
        stop(){spoken.remove();},
        update(dt){
          for(const child of children){
            if(child.left>0&&(child.left-=dt)<=0)sit(child);
            else if(mode==='end'||child===now)PeopleModels.talk(child.p.figure,Math.max(0,Math.sin(S.clock*15+child.seat))*.75);
          }
        }
      };
    }
  };
  return {MG29:lesson};
})());
