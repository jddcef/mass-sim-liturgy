'use strict';
// MG21 Fold a palm cross: one strip of palm that bends under the finger, fold by fold, as palm crosses are really
// made. It follows the same pattern as mass-game-practice-games.js; the steps, the scoring and the shape of the strip
// live in mass-game-logic.js.
Object.assign(PracticeGames,(()=>{
  const {cite}=PracticeGames;
  const W=.12,BASE=5.5; // the width of the strip in the scene, and how far below the middle its foot is, in widths
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=k=>k*k*(3-2*k);
  const STEP=Object.fromEntries(PRACTICE_PALM_STEPS.map(s=>[s.id,s]));
  // Which way the finger goes on the screen, and how the shape moves with it.
  const DRAG={split:[0,1],top:[0,1],corner:[1,0],flip:[1,0],arm1:[-1,0],arm2:[1,0],up:[0,-1],tuck:[0,1],over:[0,-1],tuck2:[0,1],tight:[0,1]};
  const CREASE={top:'height',corner:'head',arm1:'right',arm2:'left'};
  const GAPS=['nothing yet','\u00BD','1','1\u00BD','2','2\u00BD'];

  const palm={
    hints:true,
    how:['Take the leaf with your finger and pull it over. It bends as you drag.','Where you see a mark, move it first. Then tap \u201CFold here\u201D, or drag the leaf over.','Hints show each step. Switch them off, and you say what comes next.'],
    note:'This is one common way to fold a palm cross. Your parish may have its own. Try it afterwards with a real strip of palm, or of paper.',
    start(c){
      const S=c.S,V=S.V,size={...PRACTICE_PALM.best},motion={wrap:0,loose:1,back:0},marks=[];
      let index=0,stage='do',at=0,goal=0,auto=0,busy=false,press=null,turn=0,dirty=true,slipped=false,clock=0,swing=0,quiet=0;
      const step=()=>PRACTICE_PALM_STEPS[index],hints=()=>c.hints!==false;

      // ---------- the table underneath ----------
      const {hemi,sun}=S.scene.userData.lights;sun.position.set(-1.6,3.2,6);hemi.intensity=.78;sun.intensity=1.12;
      S.scene.background=S.tint('#6b4528');
      const table=S.picture(1024,1024,(g,w,h)=>{
        const rnd=seededRandom('palm table');
        for(let i=0;i<8;i++){
          g.fillStyle=['#7a5030','#714a2c','#82583a','#6c4629'][i%4];g.fillRect(i*w/8,0,w/8,h);
          for(let k=0;k<26;k++){g.strokeStyle='rgba(45,24,10,'+(.05+rnd()*.12)+')';g.lineWidth=1+rnd()*2;const x=i*w/8+rnd()*w/8;g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+rnd()*10-5,h*.3,x+rnd()*10-5,h*.7,x+rnd()*8-4,h);g.stroke();}
          g.fillStyle='#3a2212';g.fillRect(i*w/8-1.5,0,3,h);
        }
      });
      table.wrapS=table.wrapT=THREE.MirroredRepeatWrapping;table.repeat.set(3,3);
      S.part(S.scene,new THREE.PlaneGeometry(27,27),S.ownMat({map:table,roughness:.8},false),0,0,-1.9);

      // ---------- the leaf ----------
      const leafPicture=(edge,mid,pale)=>{
        const t=S.picture(128,512,(g,w,h)=>{
          const rnd=seededRandom('palm'+mid),grad=g.createLinearGradient(0,0,w,0);
          grad.addColorStop(0,edge);grad.addColorStop(.13,mid);grad.addColorStop(.5,pale);grad.addColorStop(.86,mid);grad.addColorStop(1,edge);
          g.fillStyle=grad;g.fillRect(0,0,w,h);
          for(let i=0;i<34;i++){const x=6+i*(w-12)/33;g.strokeStyle=i%4?'rgba(96,116,34,'+(.1+rnd()*.12)+')':'rgba(255,255,214,.34)';g.lineWidth=i%4?1:2;g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();}
          g.fillStyle='rgba(52,74,18,.85)';g.fillRect(0,0,6,h);g.fillRect(w-6,0,6,h);
        });
        t.wrapS=THREE.ClampToEdgeWrapping;t.wrapT=THREE.RepeatWrapping;return t;
      };
      const faces=[[leafPicture('#5f8226','#97b140','#bccb68'),THREE.FrontSide],[leafPicture('#86a043','#c9d07c','#ebe8b2'),THREE.BackSide]]
        .map(([map,side])=>S.ownMat({map,side,roughness:.62},false));
      const MOST=620,ACROSS=5;
      function leaf(parent){
        const g=S.own(new THREE.BufferGeometry()),place=new Float32Array(MOST*ACROSS*3),uv=new Float32Array(MOST*ACROSS*2),order=[];
        for(let r=0;r<MOST-1;r++)for(let i=0;i<ACROSS-1;i++){const a=r*ACROSS+i,b=a+ACROSS;order.push(a,a+1,b,a+1,b+1,b);}
        g.setAttribute('position',new THREE.BufferAttribute(place,3));g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(MOST*ACROSS*3),3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setIndex(order);
        const holder=S.group(parent);
        for(const m of faces){const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.castShadow=true;mesh.receiveShadow=false;holder.add(mesh);}
        return {holder,draw(shape){
          const n=shape.points.length;
          for(let i=0;i<n;i++){const p=shape.points[i],[v,s]=shape.where[i];place[i*3]=p[0]*W;place[i*3+1]=p[1]*W;place[i*3+2]=p[2]*W;uv[i*2]=(v+1)/2;uv[i*2+1]=s/9;}
          g.setDrawRange(0,(shape.rows-1)*(ACROSS-1)*6);g.attributes.position.needsUpdate=g.attributes.uv.needsUpdate=true;normals(g,shape.rows);
        }};
      }
      // Smooth where the leaf bends; the rows along the strip give both directions.
      const a=V(),b=V(),e=V();
      function normals(g,rows){
        const p=g.attributes.position,n=g.attributes.normal;
        for(let r=0;r<rows;r++)for(let i=0;i<ACROSS;i++){
          const k=r*ACROSS+i,up=Math.min(rows-1,r+1)*ACROSS+i,down=Math.max(0,r-1)*ACROSS+i,l=r*ACROSS+Math.max(0,i-1),q=r*ACROSS+Math.min(ACROSS-1,i+1);
          a.fromBufferAttribute(p,q).sub(e.fromBufferAttribute(p,l));b.fromBufferAttribute(p,up).sub(e.fromBufferAttribute(p,down));a.cross(b);
          if(a.lengthSq()<1e-16)a.set(0,0,1);else a.normalize();
          n.setXYZ(k,a.x,a.y,a.z);
        }
        n.needsUpdate=true;
      }
      const cross=S.group(),body=S.group(cross),strip=leaf(body),other=leaf(body);
      const draw=()=>{strip.draw(practicePalmShape(size,motion,ACROSS));body.position.y=-BASE*W;};
      const arms=()=>size.height-size.head;

      // ---------- the mark where the leaf will fold ----------
      const amber=S.ownMat({color:'#ff9d1e'}),mark=S.group(),bar=S.group(mark);
      S.box(bar,W*2.1,W*.13,W*.05,amber);for(const x of [-1,1])S.ball(bar,W*.3,amber,x*W*1.25,0,0);mark.visible=false;
      const beside=S.group(mark);
      const here=S.spot(beside,'Fold here',()=>{if(pulled)pulled=false;else run();},{kind:'place glow',alone:true}).el;let pulled=false;
      const zone=S.part(S.scene,new THREE.PlaneGeometry(W*1.5,W*1.5),S.ownMat({color:'#3ce882',transparent:true,opacity:.42,depthWrite:false}),0,0,0);zone.visible=false;
      // The place of the mark in the picture as the player sees it, in widths from the middle of the cross.
      function markAt(key,value){
        if(key==='height')return [0,value-BASE];
        if(key==='head')return [0,size.height-value-BASE];
        return [key==='right'?value:-value,arms()-BASE];
      }
      function showMark(){
        const key=stage==='do'&&CREASE[step().id],on=!!key&&at<.02&&!busy;
        mark.visible=on;zone.visible=on&&hints()&&key!=='left';
        if(!on)return;
        const [x,y]=markAt(key,size[key]);mark.position.set(x*W,y*W,.3*W);
        if(key==='height'||key==='head')beside.position.set(W*(key==='head'?-4.6:5.4),0,0);else beside.position.set(0,W*2.7,0);
        bar.rotation.z=key==='head'?-Math.PI/4:key==='height'?0:Math.PI/2;
        if(zone.visible){
          const [zx,zy]=markAt(key,practicePalmBest(key,size)),wide=key==='height'?1.6*2:1.5;
          zone.position.set(zx*W,zy*W,.12*W);zone.scale.set(key==='right'?1:1.3,wide/1.5,1);
        }
      }
      // What has not been chosen yet follows from what has.
      function follow(key){if(key==='height')size.head=size.height*.27;if(key==='right')size.left=size.right;dirty=true;}
      function setMark(value){
        const key=CREASE[step().id];if(!key||stage!=='do'||busy||at>.02)return;
        const [low,high]=PRACTICE_PALM.range[key];
        size[key]=clamp(value,low,high);
        follow(key);c.say('');
      }

      // ---------- the finger that shows the way ----------
      const finger=S.group(),tip=S.ownMat({color:'#ffffff',transparent:true,opacity:0,depthTest:false}),rim=S.ownMat({color:'#1e569c',transparent:true,opacity:0,depthTest:false});
      const disc=S.part(finger,new THREE.CircleGeometry(.075,28),tip),edge=S.part(finger,new THREE.RingGeometry(.075,.1,32),rim);disc.renderOrder=20;edge.renderOrder=21;
      function way(){
        const s=step().id,mid=arms()-BASE,top=size.height-BASE;
        if(s==='wrap')return motion.wrap%2?[[-3.6,mid-.9],[3.6,mid-.9]]:[[3.6,mid-.9],[-3.6,mid-.9]];
        return {split:[[1.2,18],[1.2,2]],top:[[1.6,top+2],[1.6,-1]],corner:[[.6,mid-3],[4,mid-1.6]],flip:[[-3,mid-1.6],[3,mid-1.6]],
          arm1:[[4.4,mid-1.4],[-.5,mid-1.4]],arm2:[[-4.4,mid-1.4],[.5,mid-1.4]],up:[[1.8,mid-1],[1.8,mid+3]],tuck:[[1.6,mid+3.5],[1.6,mid-3]],
          over:[[1.6,mid-3.6],[1.6,mid+2.4]],tuck2:[[1.6,mid+3.5],[1.6,mid-3]],tight:[[1.3,mid-2],[1.3,mid-5]]}[s];
      }
      function guide(dt){
        quiet=press||busy||auto||at>.02||stage!=='do'||!hints()?0:quiet+dt;
        const k=(quiet-.5)/1.5%1.35,on=quiet>.5&&k<1?Math.sin(Math.PI*k):0;
        tip.opacity=on*.75;rim.opacity=on;finger.visible=on>.01;
        if(!finger.visible)return;
        const [p,q]=way(),t=smooth(k);finger.position.set((p[0]+(q[0]-p[0])*t)*W,(p[1]+(q[1]-p[1])*t)*W,.45);
      }

      // ---------- the view ----------
      function look(ms=900){
        const s=stage==='show'?'end':step().id,h=size.height,mid=arms()-BASE,centre=(h/2-BASE)*W;
        if(s==='split')return S.view({at:[0,(practicePalmLength(size)/2-BASE)*W,0],dir:[0,0,1],w:9*W,h:(practicePalmLength(size)+4)*W},ms);
        if(s==='top')return S.view({at:[0,1.5*W,0],dir:[.22,-.1,1],w:9*W,h:21*W,d:.12},ms);
        if(s==='tuck'||s==='tuck2')return S.view({at:[0,(mid+.7)*W,-.6*W],dir:[.85,.42,1],w:9.5*W,h:14.5*W,d:.3},ms);
        if(s==='over')return S.view({at:[0,(mid-1.2)*W,0],dir:[.6,.1,1],w:9.5*W,h:14*W,d:.2},ms);
        if(s==='wrap'||s==='flip')return S.view({at:[0,centre,0],dir:[0,.42,1],w:10*W,h:(h+3)*W,d:.15},ms);
        return S.view({at:[0,centre,0],dir:[.12,.1,1],w:(s==='arm1'||s==='arm2'?13:10.5)*W,h:(h+3)*W,d:.1},ms);
      }

      // ---------- step by step ----------
      const rustle=()=>{if(typeof GameAudio!=='undefined')try{GameAudio.leaf();}catch{}};
      const TOTAL=PRACTICE_PALM_STEPS.length+1;
      function begin(){
        const s=step();at=goal=auto=0;press=null;busy=false;slipped=false;quiet=0;c.progress(index,TOTAL);look();
        const key=CREASE[s.id];if(key){size[key]=practicePalmStart(key,size,c.seed);follow(key);}
        // The turn comes with the winding; the player says when it is enough.
        stage=s.choice&&!hints()?'ask':'do';
        if(stage==='ask')ask();else tell();
      }
      function ask(){
        const s=step();let tries=0;
        c.task('What comes next?',index>1?'Look at the cross and choose.':'You have one long strip.');
        c.dock(practicePalmChoices(s.id,c.seed).map(id=>({text:STEP[id].move,act:b=>{
          if(stage!=='ask')return;
          if(id!==s.id){tries++;b.disabled=true;b.classList.add('wrong');c.cue('bad');c.say('Not yet.','bad');return;}
          marks.push({points:tries?0:1,of:1,text:'After \u201C'+PRACTICE_PALM_STEPS[index-1].move.toLowerCase()+'\u201D comes \u201C'+s.move.toLowerCase()+'\u201D.'});
          c.cue('tick');c.say('');stage='do';tell();
        }})),{columns:1});
      }
      const counted=()=>motion.wrap?GAPS[motion.wrap]+(motion.wrap===2?' turn':motion.wrap===1?' a turn':' turns')+' so far.':'';
      function tell(){
        const s=step(),on=hints();
        if(s.id==='wrap'){
          c.task(on?s.task:'Wind the long end round the middle.',on?counted()||s.detail:'Turn the cross over when it is round often enough.');
          c.dock([{text:'Half a turn more',act:()=>run()},{text:'Turn it over',act:enough}],{columns:2});return;
        }
        const key=CREASE[s.id];
        c.task(on||!s.choice?s.task:s.move+'.',on?s.detail:key?'Move the mark to the right place first.':'');
        const moves=key?[key==='height'||key==='head'?['\u25B2','Move the mark up',key==='height'?1:-1]:['\u25C0','Move the mark left',key==='left'?1:-1],
          key==='height'||key==='head'?['\u25BC','Move the mark down',key==='height'?-1:1]:['\u25B6','Move the mark right',key==='left'?-1:1]]:[];
        c.dock([...moves.map(([text,aria,by])=>({text,aria,act:()=>setMark(size[key]+by*(key==='height'?.5:.25))})),{text:s.move,kind:'primary',act:()=>run()}],{columns:moves.length?3:1});
      }
      // A button folds by itself, at an even pace.
      function run(){
        if(stage!=='do'||busy||press||auto)return;
        if(step().id==='wrap'&&motion.wrap>=PRACTICE_PALM.half){c.cue('bad');slipped=true;c.say('That is enough. More turns leave too little palm for the arms.','hint');return;}
        auto=1;c.say('');
      }
      function enough(){
        if(stage!=='do'||busy||auto||at>.02)return;
        if(motion.wrap!==PRACTICE_PALM.half){slipped=true;c.cue('bad');c.say(motion.wrap%2?'Not yet. With so few turns the cross comes loose.':'Not yet. The long end must point to the left.','bad');return;}
        marks.push({points:slipped?0:1,of:1,text:'Wind the long end round 2\u00BD times: fewer and it comes loose, more and there is too little left for the arms.'});
        index++;begin();run();
      }
      function done(){
        const s=step(),key=CREASE[s.id];rustle();
        if(s.id==='wrap'){
          motion.wrap=Math.round(motion.wrap);at=goal=auto=0;
          if(hints()&&motion.wrap===PRACTICE_PALM.half){marks.push({points:slipped?0:1,of:1,text:'Wind the long end round 2\u00BD times.'});c.cue('ok');index++;begin();}
          else tell();
          return;
        }
        busy=true;c.dock([]);let wait=350;
        if(key){const r=practicePalmPlace(key,size[key],size,c.rules.strict);marks.push(r);c.cue(r.points===2?'ok':'tick');c.say(r.said,r.points===2?'ok':'hint');wait=1500;}
        else c.cue('tick');
        if(s.id==='tight'){finale();return;}
        c.later(wait,()=>{c.say('');index++;begin();});
      }
      function finale(){
        stage='show';c.progress(index+1,TOTAL);c.cue('ok');look(1100);S.burst(V(0,.1,.2),'#ffe27a',26);
        c.task('Your palm cross is ready.','');swing=.001;
        c.later(1700,()=>{
          let first=true,answered=false;c.task(PRACTICE_PALM_WHY.asks,'The palms are blessed on Palm Sunday.');
          c.dock(shuffled(PRACTICE_PALM_WHY.options,seededRandom(c.seed+'|why')).map(o=>({text:o.name,act:n=>{
            if(answered)return;
            if(!o.right){first=false;n.disabled=true;n.classList.add('wrong');c.cue('bad');c.say('No. A blessed cross is not magic.','bad');return;}
            answered=true;marks.push({points:first?1:0,of:1,text:PRACTICE_PALM_WHY.why,ref:PRACTICE_PALM_WHY.ref});
            c.cue('ok');c.say('Yes. '+PRACTICE_PALM_WHY.why+cite(PRACTICE_PALM_WHY.ref),'ok');c.progress(TOTAL,TOTAL);
            c.next(()=>c.finish(practicePalmResult(marks)),'Finish');
          }})),{columns:1});
        });
      }
      // Puts the leaf where the fold has got to.
      function bend(){
        const s=step().id,p=at;dirty=true;
        if(s==='split'){
          other.holder.visible=p<.999;
          if(p<.999)other.draw(practicePalmPeel(practicePalmLength(size),p,ACROSS));
          strip.holder.position.x=-.5*W*(1-smooth(p));other.holder.position.set(W*(.5+smooth(p)*.6),-W*6*Math.max(0,p-.8)*5,0);
        }else if(s==='wrap')motion.wrap=motion.wrap0+p;
        else if(s==='flip')turn=p*Math.PI;
        else if(s==='tight')motion.loose=1-smooth(p);
        else{
          motion[s]=p;
          motion.back=s==='tuck'||s==='tuck2'?smooth(clamp(p/.22,0,1))*(1-smooth(clamp((p-.86)/.14,0,1))):0;
        }
      }
      const need=()=>{const w=S.size.w-S.free.l-S.free.r,h=S.size.h-S.free.t-S.free.b;return clamp(Math.min(w,h)*.5,110,330);};
      const flat=new THREE.Plane(new THREE.Vector3(0,0,1),0);
      other.holder.visible=true;motion.wrap0=0;
      draw();bend();begin();look(1);
      const play={
        down(x,y,onMark){
          if(stage==='ask'){c.say('Choose what comes next.','hint');return true;}
          if(stage!=='do'||busy||auto)return true;
          press={x,y,from:at,moved:false};
          const key=CREASE[step().id];
          if(key&&at<.02){
            const p=S.onPlane(x,y,flat),[mx,my]=markAt(key,size[key]);
            const far=p?Math.hypot(p.x/W-mx,p.y/W-my):99;
            if(p&&(onMark||far<2.1))press.mark={value:size[key],x:p.x/W,y:p.y/W};
          }
          return true;
        },
        move(x,y){
          if(!press)return;
          const dx=x-press.x,dy=y-press.y;if(Math.hypot(dx,dy)>8)press.moved=true;
          if(press.mark){
            const p=S.onPlane(x,y,flat);if(!p||!press.moved)return;
            const key=CREASE[step().id],m=press.mark;
            const by={height:p.y/W-m.y,head:m.y-p.y/W,right:p.x/W-m.x,left:m.x-p.x/W}[key];
            setMark(m.value+by);return;
          }
          const s=step().id;
          if(s==='wrap'&&motion.wrap0>=PRACTICE_PALM.half){if(press.moved&&!press.told){press.told=true;c.say('Is it round often enough? Then turn it over.','hint');}return;}
          const [ux,uy]=s==='wrap'?[motion.wrap0%2?1:-1,0]:DRAG[s],along=dx*ux+dy*uy;
          goal=clamp(press.from+along/need(),0,1);
          if(along<-50&&!press.told){press.told=true;c.say('The other way.','hint');}
          else if(along>30&&!press.quiet){press.quiet=true;c.say('');rustle();}
        },
        // Let go past the middle, the fold closes by itself; before that the leaf springs back.
        up(){const p=press;press=null;if(!p||p.mark)return;if(goal>.42)auto=1;else goal=0;},
        cancel(){const p=press;press=null;if(p&&!p.mark)goal=0;},
        leave(){this.cancel();},
        key(k){
          const d={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[k];if(!d||stage!=='do'||busy)return false;
          const key=CREASE[step().id];if(!key)return false;
          const by={height:-d[1],head:d[1],right:d[0],left:-d[0]}[key];if(!by)return false;
          setMark(size[key]+by*.25);return true;
        },
        hints(on){
          quiet=0;
          if(stage==='ask'&&on){stage='do';c.say('');tell();}
          else if(stage==='do'&&!busy)tell();
        },
        update(dt){
          clock+=dt;
          if(stage==='do'&&!busy){
            if(auto)goal=Math.min(1,goal+dt*(step().id==='wrap'?1.5:step().id==='tuck'||step().id==='tuck2'||step().id==='split'?.62:.95));
            const was=at;at+=(goal-at)*(1-Math.exp(-dt*(auto?16:13)));
            if(auto&&goal===1&&at>.995)at=1;if(goal===0&&at<.002)at=0;
            if(at!==was){bend();if(at===1){const wrap=step().id==='wrap';if(wrap)motion.wrap0=Math.round(motion.wrap);done();}}
          }
          if(swing)swing=Math.min(1,swing+dt*.6);
          cross.rotation.y=-turn+(swing?Math.sin(clock*1.1)*.34*swing:0);
          showMark();guide(dt);
          if(dirty){dirty=false;draw();}
        }
      };
      // A tap on the words folds the leaf there. Dragging them moves the mark, like dragging the mark itself.
      const spots=here.parentNode,point=event=>{const r=spots.getBoundingClientRect();return [event.clientX-r.left,event.clientY-r.top];};
      let held=null;here.style.touchAction='none';
      here.onpointerdown=event=>{if(held!==null)return;held=event.pointerId;pulled=false;try{here.setPointerCapture(held);}catch{}play.down(...point(event),true);};
      here.onpointermove=event=>{if(event.pointerId!==held)return;play.move(...point(event));if(press?.moved)pulled=true;};
      here.onpointerup=event=>{if(event.pointerId!==held)return;held=null;play.up();};
      here.onpointercancel=here.onlostpointercapture=event=>{if(event.pointerId!==held)return;held=null;play.cancel();};
      return play;
    }
  };
  return {MG21:palm};
})());
