'use strict';
// MG11: Light the candles, with a choice of lighters that lie ready in front of the table. It follows the same pattern
// as mass-game-practice-games.js. How each lighter behaves, the melting of the wax and the scoring live in
// mass-game-logic.js; here are the models, the finger and the wax as it looks.
Object.assign(PracticeGames,(()=>{
  const {F,GOLD,CALM_NOTE,paceOption}=PracticeGames.tools;
  const TABLE=.86,GO='#35d07f',WAIT='#ffd35c',BENCH=.36,BENCH_Z=.68;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const sound=(name,...args)=>{if(typeof GameAudio!=='undefined')try{GameAudio[name](...args);}catch{}};

  // ---------- the lighters; the hot end is at the origin ----------
  const TOOLS={
    gas(S){
      const g=S.group(null),body=S.group(g);body.rotation.set(-.75,0,-.34);
      S.tube(body,.013,.016,.42,S.mat('#c9ced4','silver'),0,-.23,0).castShadow=false;S.tube(body,.02,.02,.03,S.mat('#8d959e','silver'),0,-.03,0);
      S.tube(body,.036,.044,.34,S.mat('#c8322b'),0,-.6,0);S.box(body,.03,.09,.05,S.mat('#22262c'),0,-.5,.045);
      g.userData.flame=PracticeStage.flame(S,g,-.05,.75,false);return g;
    },
    match(S){
      const g=S.group(null),body=S.group(g);body.rotation.set(-.6,0,-.5);
      const stick=S.box(body,.021,1,.021,S.mat('#dcb983','wood'),0,-.5,0),burnt=S.box(body,.018,.05,.018,S.mat('#231d19','coal'),0,-.02,0);
      const head=S.ball(body,.024,S.ownMat({color:'#a8322a',roughness:.8},false),0,0,0);head.scale.y=1.35;
      stick.castShadow=burnt.castShadow=head.castShadow=false;
      const length=l=>{stick.scale.y=l;stick.position.y=-l/2;};length(.5);
      Object.assign(g.userData,{flame:PracticeStage.flame(S,g,-.05,.72,false),head,burnt,length,body});burnt.visible=false;return g;
    },
    taper(S){
      const g=S.group(null),body=S.group(g);body.rotation.set(-.75,0,-.42);
      S.tube(body,.005,.005,.05,S.mat('#3a2c20'),0,-.015,0);S.tube(body,.013,.015,.62,S.mat('#fbf0cd'),0,-.35,0).castShadow=false;
      S.tube(body,.024,.02,.06,S.mat(GOLD,'gold'),0,-.66,0);S.tube(body,.016,.02,.4,S.mat('#7a4a28','wood'),0,-.88,0);
      g.userData.flame=PracticeStage.flame(S,g,-.045,.8,false);return g;
    },
    arc(S){
      const g=S.group(null),body=S.group(g);body.rotation.set(-.62,0,-.16);
      for(const x of [-1,1]){
        S.tube(body,.006,.009,.085,S.mat('#e8ecef','silver'),x*.045,-.035,0).castShadow=false;
        S.ball(body,.0095,S.mat('#fff4d8','silver'),x*.045,.008,0);
      }
      S.box(body,.12,.05,.05,S.mat('#23272e'),0,-.1,0);S.tube(body,.02,.022,.26,S.mat('#aeb5bd','silver'),0,-.24,0);
      S.box(body,.085,.36,.06,S.mat('#2b3140'),0,-.54,0);S.box(body,.04,.05,.02,S.mat('#4a86d8'),0,-.45,.035);
      // The spark: short bits of light between the prongs, set anew all the time.
      const spark=S.group(g),light=S.ownMat({color:'#e6d4ff'}),halo=S.ownMat({color:'#8d5cff',transparent:true,opacity:.55,depthWrite:false});
      const bits=Array.from({length:6},()=>[S.box(spark,1,.007,.007,light),S.box(spark,1,.024,.02,halo)]);
      const glow=S.ball(spark,.1,S.ownMat({color:'#8d5cff',transparent:true,opacity:.22,depthWrite:false}),0,0,0);spark.visible=false;
      let at=0;
      g.userData.spark=(on,t)=>{
        spark.visible=on;if(!on||t-at<.035)return;at=t;
        const p=Array.from({length:7},(_,i)=>[-.045+i*.015,i&&i<6?(Math.random()-.5)*.036+.012:.008]);
        bits.forEach((pair,i)=>{const [a,b]=[p[i],p[i+1]],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
          for(const m of pair){m.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,.012);m.rotation.z=Math.atan2(b[1]-a[1],b[0]-a[0]);m.scale.x=l*1.1;}});
        glow.scale.setScalar(.8+Math.random()*.4);
      };
      return g;
    },
    torch(S){
      const g=S.group(null),brass=S.mat(GOLD,'gold');
      const nozzle=S.group(g,-.25,0,0);nozzle.rotation.x=-.68;
      S.tube(nozzle,.036,.026,.13,brass,-.04,0,0,0,0,-Math.PI/2);S.tube(nozzle,.02,.02,.16,brass,-.17,-.045,0,0,0,-.95);
      S.tube(nozzle,.028,.028,.1,brass,-.24,-.13,0);S.tube(nozzle,.05,.05,.03,S.mat('#22262c'),-.24,-.18,0);
      S.lathe(nozzle,[[0,-.72],[.115,-.72],[.12,-.7],[.12,-.32],[.1,-.25],[.045,-.2],[0,-.2]],S.mat('#1f6fc4'),-.24,0,0);
      S.tube(nozzle,.127,.127,.13,S.mat('#ffd23f'),-.24,-.5,0);
      S.ring(nozzle,.03,.008,S.mat('#c8322b'),-.31,-.13,0,0,Math.PI/2);
      // The jet: a blue core, and around it a long flame that flutters.
      const jet=S.group(g,-.22,0,0),cone=(r,l,colour,opacity)=>{
        const m=S.part(jet,new THREE.ConeGeometry(r,l,18,1,true),S.ownMat({color:colour,transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide}),l/2,0,0,0,0,-Math.PI/2);return m;
      };
      const outer=cone(.062,.72,'#ff8a2e',.34),mid=cone(.044,.42,'#5aa2ff',.6),core=cone(.02,.24,'#eaf6ff',.95);jet.visible=false;
      const guide=S.group(g),dot=S.ownMat({color:'#ffffff',transparent:true,opacity:.75,depthWrite:false});
      for(let i=0;i<4;i++)S.ball(guide,.0085,dot,-.18+i*.06,0,0);
      g.userData.jet=(power,t,aiming)=>{
        jet.visible=power>.02;guide.visible=aiming&&!jet.visible;
        const f=1+Math.sin(t*47)*.07+Math.sin(t*31)*.06;outer.scale.set(power,power*f,power);mid.scale.set(1,power*(2-f),1);core.scale.set(1,power,1);
        outer.position.x=.36*power*f;mid.position.x=.21*power*(2-f);core.position.x=.12*power;
      };
      return g;
    }
  };
  // How each one stands ready on the bench: size, and where its hot end is.
  const REST={gas:[.5,.065,.33],match:[.72,.085,.25],taper:[.42,.09,.38],arc:[.54,.03,.33],torch:[.5,.18,.31]};
  // In the hand: how high the hot end waits at first, so that nothing hangs in front of the bench, and where its
  // other end is.
  const HOLD={gas:[.6,-.26,-.53,.49],match:[.45,-.24,-.36,.25],taper:[.76,-.44,-.72,.67],arc:[.6,-.11,-.58,.41],torch:[.66,-.49,-.56,.45]};

  // ---------- the wax ----------
  // One skin over the grid of the rules: the side, the rim, the inside of the rim and the pool round the wick.
  // `old(cell)`: how much wax there does not belong to the candle, from 0 to 1; it is shown a little darker.
  function waxSkin(S,parent,material,{rows:high=WAX_ROWS,columns:round=WAX_COLUMNS,old=null}={}){
    const rows=high+4,cols=round+1,n=rows*cols;
    const place=new Float32Array(n*3),shade=new Float32Array(n*3).fill(1),uv=new Float32Array(n*2),index=[];
    for(let i=0;i<rows-1;i++)for(let j=0;j<cols-1;j++){const a=i*cols+j,b=a+cols;index.push(a,b,a+1,b,b+1,a+1);}
    const g=new THREE.BufferGeometry(),pos=new THREE.BufferAttribute(place,3),col=new THREE.BufferAttribute(shade,3),map=new THREE.BufferAttribute(uv,2);
    pos.setUsage(THREE.DynamicDrawUsage);g.setAttribute('position',pos);g.setAttribute('color',col);g.setAttribute('uv',map);g.setIndex(index);
    const mesh=S.part(parent,g,material);mesh.frustumCulled=false;
    const cos=[],sin=[];for(let j=0;j<cols;j++){cos.push(Math.cos(j/round*Math.PI*2));sin.push(Math.sin(j/round*Math.PI*2));}
    const line=[];
    function draw(wax){
      const m=wax.columns,most=wax.step*(wax.rows-1);
      for(let i=0;i<=wax.rows;i++)line[i]=waxLine(wax,i*wax.step);
      for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
        const c=j%m,k=i*cols+j,top=wax.top[c],at=Math.min(wax.rows-1,Math.floor(top/wax.step+1e-4));
        const row=Math.min(i,at),q=row*m+c,wet=wax.liquid[q];
        let y=i<wax.rows?Math.min(i*wax.step,top):i===wax.rows?top:Math.min(top,wax.middle),r=wax.r[q]+wet*.8;
        if(i<wax.rows&&i*wax.step>=top-.012)r*=.97;
        if(i===wax.rows)r*=.86;else if(i===wax.rows+1)r*=.8;else if(i===wax.rows+2)r*=.4;else if(i===wax.rows+3)r=0;
        const f=y/wax.step,lo=Math.min(wax.rows-1,Math.floor(f)),mix=f-lo,A=line[lo],B=line[lo+1];
        const turn=A.turn+(B.turn-A.turn)*mix,x=cos[j]*r;
        place[k*3]=A.x+(B.x-A.x)*mix+x*Math.cos(turn);place[k*3+1]=A.y+(B.y-A.y)*mix+x*Math.sin(turn);place[k*3+2]=sin[j]*r;
        const warm=Math.min(1,wet*70+(i>wax.rows+1?wax.soft:0));const aged=old&&i<=wax.rows?old(q,c,y):0;
        shade[k*3]=1-aged*.16;shade[k*3+1]=1-warm*.14-aged*.36*(1-warm);shade[k*3+2]=1-warm*.46-aged*.68*(1-warm);
        uv[k*2]=.75-j/m;uv[k*2+1]=y/most;
      }
      pos.needsUpdate=col.needsUpdate=map.needsUpdate=true;g.computeVertexNormals();
      // The seam at the back has the same light on both of its edges.
      const normal=g.attributes.normal;
      for(let i=0;i<rows;i++){
        const a=i*cols,b=a+cols-1,x=normal.getX(a)+normal.getX(b),y=normal.getY(a)+normal.getY(b),z=normal.getZ(a)+normal.getZ(b),l=Math.hypot(x,y,z)||1;
        normal.setXYZ(a,x/l,y/l,z/l);normal.setXYZ(b,x/l,y/l,z/l);
      }
    }
    return {mesh,draw};
  }
  function easterPicture(S){
    const t=S.picture(256,512,(x,w,h)=>{
      x.fillStyle='#fbf2d8';x.fillRect(0,0,w,h);x.fillStyle='#c99a32';x.fillRect(0,24,w,14);x.fillRect(0,470,w,14);
      x.fillStyle='#a82b24';x.fillRect(118,150,20,210);x.fillRect(66,215,124,20);
      x.font='bold 46px Georgia, serif';x.textAlign='center';x.fillText('\u0391',128,130);x.fillText('\u03A9',128,420);
    });
    t.wrapS=THREE.RepeatWrapping;return t;
  }

  const HINT={
    gas:'Drag to move the flame. Hold it on the wick.',
    taper:'Drag it calmly: a rushed taper goes out.',
    arc:'Prongs round the wick, then hold the button.',
    torch:'Dots on the wick, short bursts: wax melts!'
  };
  // With a mouse the lighter follows the pointer, and the button of the mouse does what the lighter can do.
  const MOUSE_HINT={
    gas:'Point at a wick and stay there.',
    taper:'Move it calmly: a rushed taper goes out.',
    arc:'Prongs round the wick, then click and hold.',
    torch:'Dots on the wick, then short clicks: wax melts!'
  };
  const MISS={hard:'Too hard! The match snapped.',crooked:'The match snapped. Keep the stroke level.',slow:'Only a scrape. Strike a little faster.',short:'Too short. Go right along the box.'};

  const candles={
    how:['Slide over the bench and let go to pick up a lighter. You can change it at any time.','Matches: swipe along the box in one quick, level stroke. Too hard and the match snaps.',
      'Taper: light it at the little lamp first, then move it calmly.','Arc lighter: the wick has to be right between the prongs. The charge is short.',
      'Blow torch: aim at the wick, never at the wax. Short bursts!','If a wick is deep in wax, trim it first.','With a mouse: the lighter follows the pointer, and a click sparks, fires or trims.'],
    caution:CALM_NOTE,note:CALM_NOTE+' Light the candles in any order here; at church, do it as your parish does.',option:paceOption(),
    start(c){
      const S=c.S,still=c.option==='assisted',rules=c.rules||{};
      const state=practiceLighting(c.option,c.seed,rules),V=S.V;
      let aim={x:state.x,y:state.y},drag=null,choice=null,hovered=null,fire=false,stroke=null,over=false,armed=still,docked='',note=null,power=0,windAt=0,dripAt=0,strokeKey=0,boxOut=0;
      PracticeStage.church(S,{wall:-1.9,step:false,crucifix:false});S.dusk();
      const table=F.table(S,2.75);table.position.y=TABLE-table.userData.top;table.scale.z=.62;S.scene.add(table);
      const bench=S.group(S.scene,0,0,BENCH_Z);
      S.box(bench,2.6,.05,.42,S.mat('#7a4f2c','wood'),0,BENCH-.025,0);for(const x of [-1.15,1.15])S.box(bench,.07,BENCH-.05,.34,S.mat('#54361d','wood'),x,(BENCH-.05)/2,0);
      const world=S.group(S.scene,0,TABLE,0);

      // The little lamp that a taper is lit from.
      const lamp=S.group(world,LAMP_FLAME.x,0,0);
      S.lathe(lamp,[[0,0],[.075,0],[.08,.02],[.03,.035],[.03,.05],[.07,.065],[0,.065]],S.mat(GOLD,'gold'));S.tube(lamp,.05,.045,.05,S.mat('#fff3d2'),0,.09,0);
      const lampFire=PracticeStage.flame(S,lamp,LAMP_FLAME.y-.09,.62,false);
      // The number of lights never changes: a new one would stop the picture for a moment on a phone.
      const lights=[[LAMP_FLAME.x,.35,.5],[.2,1.3,.5]].map(([x,y,d])=>{const l=new THREE.PointLight(S.tint('#ffb457'),1.1,4.5,1.6);l.position.set(x,y,d);world.add(l);return l;});
      const handLight=new THREE.PointLight(S.tint('#ffb457'),0,3.6,1.6);world.add(handLight);

      const plain=S.ownMat({color:'#fff7e2',roughness:.62,vertexColors:true,side:THREE.DoubleSide},false);
      const wickMat=S.mat('#2f241a');
      const models=state.candles.map((t,i)=>{
        const g=S.group(world,t.x,0,0),r=t.radius,easter=t.name==='Easter Candle';
        S.lathe(g,[[0,0],[.13,0],[.12,.025],[.03,.04],[.027,t.base-.045],[r+.05,t.base-.02],[r+.055,t.base],[0,t.base]],S.mat(GOLD,'gold'));
        const stand=S.group(g,0,t.base,0);
        const skin=waxSkin(S,stand,easter?S.ownMat({map:easterPicture(S),roughness:.62,vertexColors:true,side:THREE.DoubleSide},false):plain);skin.draw(t.wax);
        const wick=S.tube(stand,.0055,.0065,.09,wickMat,0,0,0);wick.castShadow=false;
        const pool=S.ball(stand,1,S.mat('#fbefd0'),0,.002,0);pool.visible=false;
        const fire=PracticeStage.flame(S,stand,0,1,false);fire.visible=false;
        const ring=S.group(world),zone=S.ownMat({color:WAIT,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false}),full=S.ownMat({color:GO,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false});
        S.part(ring,new THREE.RingGeometry(.9,1,44,1),zone);const fill=S.part(ring,new THREE.RingGeometry(.84,1.05,60,1),full,0,0,.01);fill.rotation.z=Math.PI/2;fill.scale.x=-1;
        return {g,stand,skin,wick,pool,fire,ring,zone,full,fill,grow:0,seen:0,wax:t.wax,trim:null};
      });
      // While the taper needs a flame: a bright ring that beats, waves that run outwards from it, and a label. Blue is the
      // one colour that nothing else on the table has.
      const lampRing=S.group(world,LAMP_FLAME.x,LAMP_FLAME.y,.08),ringMat=colour=>S.ownMat({color:colour,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false});
      const lampZone=ringMat('#1f7bff'),lampEdge=ringMat('#ffffff');
      const beat=S.group(lampRing);S.part(beat,new THREE.RingGeometry(.112,.15,48,1),lampEdge);S.part(beat,new THREE.RingGeometry(.118,.144,48,1),lampZone,0,0,.004);
      const waves=[0,.5].map(at=>{const mat=ringMat('#1f7bff');return {at,mat,mesh:S.part(lampRing,new THREE.RingGeometry(.122,.14,48,1),mat,0,0,-.004)};});
      const lampLabel=S.spot(V(LAMP_FLAME.x,TABLE+LAMP_FLAME.y+.26,.08),'Light it here',null,{kind:'tag call off',alone:true});let lampShown=0;

      // ---------- the lighters on the bench ----------
      const ready=state.lighters.slice(),wide=2.42/ready.length,tools={};
      ready.forEach((id,i)=>{
        const info=LIGHTERS.find(l=>l.id===id),g=TOOLS[id](S),[size,dx,h]=REST[id];S.scene.add(g);
        const home=V((i-(ready.length-1)/2)*wide+dx,BENCH+h,BENCH_Z);
        const box=S.part(S.scene,new THREE.BoxGeometry(wide,.5,.1),S.ownMat({transparent:true,opacity:0,depthWrite:false}),home.x-dx,BENCH+.07,BENCH_Z+.12);
        S.tap(box,()=>take(id));
        // Lights up behind the lighter that the finger is on.
        const shine=S.part(S.scene,new THREE.CircleGeometry(.21,32),S.ownMat({color:'#ffd35c',transparent:true,opacity:0,depthWrite:false}),home.x-dx,BENCH+.235,BENCH_Z-.03);
        const label=ready.length>1?S.spot(V(home.x-dx,BENCH-.075,BENCH_Z+.22),info.short,()=>take(id),{kind:'place small through',aria:'Take: '+info.name}):null;
        g.position.copy(home);g.scale.setScalar(size);
        tools[id]={id,info,g,home,size,box,shine,label,held:0,over:0,flame:g.userData.flame,lit:0};
        if(id==='match')g.userData.length(.42);
      });
      // The match box that comes forward to be struck.
      const box=S.group(S.scene,0,0,.5);
      const side=S.picture(256,64,(x,w,h)=>{x.fillStyle='#e9dfc6';x.fillRect(0,0,w,h);x.fillStyle='#4a2c22';x.fillRect(0,10,w,h-20);x.fillStyle='#6d4534';for(let i=0;i<420;i++)x.fillRect((i*73)%w,10+(i*37)%(h-20),2,2);});
      S.box(box,.96,.17,.34,S.mat('#c23a2c'),0,0,0);S.part(box,new THREE.PlaneGeometry(.95,.16),S.ownMat({map:side,roughness:.9},false),0,0,.172);
      const boxTop=S.picture(256,96,(x,w,h)=>{x.fillStyle='#d9a93c';x.fillRect(0,0,w,h);x.fillStyle='#8e241b';x.font='bold 44px Georgia, serif';x.textAlign='center';x.fillText('MATCHES',w/2,h*.64);});
      S.part(box,new THREE.PlaneGeometry(.9,.31),S.ownMat({map:boxTop,roughness:.9},false),0,.087,0,-Math.PI/2);
      const BOX={y:TABLE+.02,z:.78};box.visible=false;
      const count=rules.box?S.spot(V(0,TABLE+.2,.6),'',null,{kind:'tag'}):null;
      const strikeKey=ready.includes('match')&&!still?S.spot(V(0,TABLE+.02,.8),'Strike a match: hold briefly, then let go',()=>{},{kind:'ghost',alone:true,hold:on=>keyStroke(on)}):null;

      S.view({at:[.02,1.3,.2],dir:[0,.17,1],w:2.62,h:2.2,d:.55},1);S.orbit.on=false;

      // ---------- what the player reads and presses ----------
      const buried=()=>state.candles.findIndex(k=>!k.lit&&!k.gone&&waxBuried(k.wax));
      // With a mouse, a click trims the candle at the lighter, so that the pointer need not leave it.
      const deepNear=()=>{
        const k=state.candles[state.at],p=state.tip;if(!k||!p||!state.tool||state.tool==='torch'||over||models[state.at].trim||k.lit||k.gone||!waxBuried(k.wax))return -1;
        const w=practiceWick(k);return Math.hypot(w.tipX-p.x,w.tipY-p.y)<.3?state.at:-1;
      };
      let deepShown=-1;
      const waiting=()=>state.candles.filter(k=>!k.lit).length;
      function ask(){
        if(over)return;
        const left=waiting(),t=state.tool;let text,hint;
        deepShown=c.mouse?deepNear():-1;
        if(under()){c.task(tools[under()].info.name,choice?'Let go to pick it up.':'Click to pick it up.');return;}
        if(!t){text=state.used.length?'Now take a different lighter.':'Take a lighter from the bench.';hint=rules.once?'Each one lights only one candle.':'Each one handles in its own way.';}
        else if(t==='match'&&!state.alight){text=still?'Strike a match.':'Swipe along the match box.';hint=still?'':c.mouse?'Hold the mouse button for one quick, level stroke.':'One quick, level stroke. Too hard and it snaps.';}
        else if(t==='taper'&&!state.alight){text='Light the taper at the little lamp.';hint=state.candles.some(k=>k.lit)?'Or at a candle that is burning.':'Hold its tip in the flame on the left.';}
        else{
          const deep=t!=='torch'&&left===state.candles.filter(k=>!k.lit&&waxBuried(k.wax)).length;
          text=left===1?'Light the last candle.':'Light the '+(left===state.candles.length?'':'other ')+['','','two','three','four','five'][left]+' candles.';
          hint=c.mouse&&deepShown>=0?'This wick is deep in wax. Click to trim it.':deep?'The wick is deep in wax. Trim it first.':t==='match'?(c.mouse?'Take':'Drag')+' it to a wick before it burns down.':(c.mouse?MOUSE_HINT:HINT)[t];
        }
        c.task(text,note&&deepShown<0?note.text:hint);buttons();
      }
      function tell(text,seconds=2.8){note={text,left:seconds};ask();}
      function buttons(){
        const t=state.tool,deep=t&&t!=='torch'?buried():-1,list=[];
        const trigger=t==='torch'?'Hold to fire':t==='arc'?'Hold to spark':'';
        const key=[t,deep,still&&t==='match'&&!state.alight].join();if(key===docked)return;docked=key;
        if(still&&t==='match'&&!state.alight)list.push({text:'Strike a match',kind:'primary wide',act:()=>struckOnce(practiceStrike(state,{length:1,seconds:.3}))});
        if(still&&t)for(const [text,aria,dx,dy] of [['\u25C0','Left',-.09,0],['\u25B2','Up',0,.09],['\u25BC','Down',0,-.09],['\u25B6','Right',.09,0]])list.push({text,aria,act:()=>nudge(dx,dy)});
        if(deep>=0)list.push({text:'Trim the wax',kind:still?'wide':'',icon:'candle',act:()=>trim(buried())});
        if(trigger)list.push({text:trigger,id:'fire',kind:'primary hold'+(still?' wide':''),hold:press});
        fire=false;c.dock(list,{columns:still?4:Math.max(1,list.length),passing:true});
      }
      function take(id){
        if(over||!state.lighters.includes(id)||!practiceTakeLighter(state,id))return;
        armed=true;drag=stroke=null;press(false);
        aim={x:state.x,y:clamp(state.y,HOLD[id][0],1.45)};
        if(id==='torch')aim.x=Math.max(aim.x,-.6);
        sound(id==='gas'?'flick':'tick');note=null;docked='';ask();
      }
      // ---------- choosing with the finger ----------
      // The lighter under the finger grows and lights up; letting go takes it. A finger that leaves the bench upwards
      // moves the lighter that is in the hand, and pulls a new one out only when the hand is empty.
      const benchAt=(x,y)=>{const hit=S.hitAt(x,y);return hit?Object.values(tools).find(q=>q.box===hit.object)?.id||null:null;};
      const spotOf=p=>{const q=p.project(S.cam);return [(q.x+1)/2*S.size.w,(1-q.y)/2*S.size.h];};
      function onHeld(x,y){
        const id=state.tool;if(!id||striking())return false;
        const [,dx,dy,dz]=HOLD[id],p=tools[id].g.position;
        const [ax,ay]=spotOf(p.clone()),[bx,by]=spotOf(V(p.x+dx,p.y+dy,p.z+dz));
        const l=(bx-ax)**2+(by-ay)**2,k=l?clamp(((x-ax)*(bx-ax)+(y-ay)*(by-ay))/l,0,1):0;
        return Math.hypot(x-ax-(bx-ax)*k,y-ay-(by-ay)*k)<(id==='torch'?34:24);
      }
      const under=()=>choice?choice.id:hovered;
      // The hot end goes to the pointer. Over the bench it stays where it was, clear of the other lighters.
      function follow(x,y){
        if(!state.tool||striking()||!aboveBench(y))return;
        const p=S.onPlane(x,y,HAND);if(!p)return;
        aim={x:clamp(p.x,-1.25,1.3),y:clamp(p.y-TABLE,-.05,1.5)};armed=true;
      }
      const HAND=new THREE.Plane(V(0,0,1),-.03),aboveBench=y=>y<spotOf(V(0,BENCH+.32,BENCH_Z+.12))[1];
      function hoverOver(id){if(id===hovered)return;hovered=id;if(id)c.cue('tick');ask();}
      function choose(x,y){
        const id=benchAt(x,y);
        if(!id&&aboveBench(y)){
          const last=choice.last;choice=null;
          if(!state.tool&&last)take(last);else ask();
          grip(x,y);return;
        }
        if(id===choice.id)return;
        choice.id=id;if(id){choice.last=id;c.cue('tick');}ask();
      }
      function grip(x,y){
        if(!state.tool)return;
        if(striking()&&boxOut>.6)stroke={x,y,t:performance.now(),last:performance.now(),started:0,strip:strip(),far:0,off:0};
        else{drag={x,y,ax:aim.x,ay:aim.y};armed=true;}
      }
      function press(on){
        if(on&&(over||!state.tool))return;
        if(fire===on)return;fire=on;if(on)armed=true;c.pressed(on,'fire');
      }
      function trim(i){
        const k=state.candles[i];if(!k||models[i].trim)return;
        const from=Array.from(k.wax.top),wax=k.wax;models[i].trim=true;c.cue('tick');
        S.tween(420,e=>{for(let j=0;j<from.length;j++)wax.top[j]=from[j]+(wax.middle-from[j])*e;models[i].stale=true;if(e<1&&Math.random()<.5)S.bit(wickAt(k),V((Math.random()-.5)*.7,.5,.4),{colour:'#fbefd0',size:.014,life:.6});},
          ()=>{models[i].trim=null;practiceTrimWick(state,i);docked='';if(!over){ask();}});
      }
      const wickAt=k=>{const w=practiceWick(k);return V(w.tipX,TABLE+w.tipY,.02);};
      function nudge(dx,dy){
        aim={x:clamp(aim.x+dx,-1.25,1.3),y:clamp(aim.y+dy,-.05,1.5)};armed=true;
        if(!still)return;
        // Without a clock the lighter settles on a wick that is close.
        for(const goal of goals())if(Math.hypot(goal.x-aim.x,goal.y-aim.y)<.075){aim=goal;return;}
      }
      function goals(){
        const list=state.candles.filter(k=>!k.lit&&!k.gone).map(k=>{const w=practiceWick(k);return state.tool==='arc'||state.tool==='torch'?{x:w.x,y:w.y}:{x:w.tipX,y:w.tipY};});
        if(state.tool==='taper'&&!state.alight)list.push({...LAMP_FLAME});return list;
      }

      // ---------- striking a match ----------
      const striking=()=>state.tool==='match'&&!state.alight&&!still&&!over;
      const onScreen=p=>{const q=p.project(S.cam);return (q.x+1)/2*S.size.w;};
      const strip=()=>Math.max(80,onScreen(V(.42,BOX.y,BOX.z))-onScreen(V(-.42,BOX.y,BOX.z)));
      function struckOnce(how){
        stroke=null;if(!how)return;
        const g=tools.match.g;
        if(how==='lit'){
          sound('match');state.x=aim.x=.36;state.y=.12;aim.y=HOLD.match[0];
          const p=g.position.clone();for(let i=0;i<14;i++)S.bit(p,V((Math.random()-.3)*1.6,Math.random()*1.4,.4+Math.random()*.5),{colour:i%3?'#ffd98a':'#fff6d8',life:.45,size:.013});
          note=null;
        }else if(how==='slow'||how==='short'){sound('scrape');tell(MISS[how]);}
        else{
          sound('snap');
          // The head breaks off and tumbles down.
          const half=S.group(S.scene);half.position.copy(g.position);S.box(half,.12,.021,.021,S.mat('#dcb983','wood'),-.06,0,0);S.ball(half,.024,S.mat('#a8322a'),.0,0,0);
          const from=half.position.clone();S.tween(750,k=>{half.position.set(from.x+k*.35,from.y+k*.35-k*k*1.5,from.z+k*.2);half.rotation.z=-k*9;},()=>S.scene.remove(half));
          tools.match.fresh=0;tell(MISS[how]+(state.boxes&&rules.box&&state.box===rules.box?' That was the last one; here is another box.':''));
        }
        docked='';ask();
      }
      function strokeMove(x,y){
        const s=stroke,now=performance.now();
        if(!s.started&&Math.hypot(x-s.x,y-s.y)>7)s.started=s.last;
        s.last=now;s.far=Math.max(0,(x-s.x)/s.strip);s.off=Math.max(s.off,Math.abs(y-s.y)/s.strip);
        if(s.far>=.78)struckOnce(practiceStrike(state,{length:s.far,seconds:Math.max(.001,(now-(s.started||s.t))/1000),slant:s.off/s.far}));
      }
      // With the keyboard, the time for which the key is held is the time of the stroke.
      function keyStroke(on){
        if(!striking())return;
        if(on){strokeKey=performance.now();return;}
        if(strokeKey){const seconds=(performance.now()-strokeKey)/1000;strokeKey=0;struckOnce(practiceStrike(state,{length:1,seconds}));}
      }

      function heard(e){
        const k=state.candles[e.index],m=models[e.index];
        if(e.kind==='lit'){
          m.fire.visible=true;m.grow=0;c.cue('ok');S.burst(wickAt(k),'#ffcf6b',18);
          c.progress(state.candles.filter(q=>q.lit).length,state.candles.length);
          press(false);docked='';if(!state.candles.every(q=>q.lit))tell(waxLeft(k.wax)<.72?k.name+' is lit, what is left of it!':k.name+' is lit.',1.8);
        }else if(e.kind==='burnt'){sound('snap');S.puff(tools.match.g.position.clone());tell('That match burned right down. Strike another.');}
        else if(e.kind==='out'){c.cue('bad');for(let i=0;i<4;i++)S.puff(tools.taper.g.position.clone());tell('Too fast: the taper went out. Light it again.');}
        else if(e.kind==='taken'){sound('flick');note=null;ask();}
        else if(e.kind==='flat'){c.cue('tick');tell('The charge is empty. Let go to fill it again.');}
        else if(e.kind==='buried')tell('The prongs cannot reach this wick. Trim the wax.');
        else if(e.kind==='melting')tell('Careful, you are melting the candle!');
        else if(e.kind==='melted'){
          c.cue('bad');sound('thud');m.fire.visible=false;press(false);const wax=k.wax,from=wax.bend;
          S.tween(650,q=>{wax.bend=from+(1.95-from)*q*q;m.stale=true;});
          c.progress(state.candles.filter(q=>q.lit).length,state.candles.length);tell('Oh dear, it melted! Here comes a new candle.',3.4);
        }else if(e.kind==='fresh'){m.pool.visible=false;m.stale=true;S.tween(520,q=>{m.stand.position.y=k.base+(1-q)*(1-q)*.5;});}
        else if(e.kind==='done'){
          over=true;press(false);sound('burner',null);c.progress(state.candles.length,state.candles.length);c.dock([]);
          c.task(state.candles.length===3?'All three are lit.':'All the candles are lit.','');
          for(const t of Object.values(tools))t.label?.mark('off');count?.mark('off');strikeKey?.mark('off');
          c.later(1900,()=>{
            const r=practiceLightingResult(state),parts=[];
            if(state.ruined)parts.push(state.ruined===1?'One candle melted away.':state.ruined+' candles melted away.');
            if(state.used.includes('torch')||r.wax<98)parts.push(r.wax+'% of the wax is left.');
            const free=state.slips?(state.slips===1?'One small slip.':state.slips+' small slips.'):'';if(free)parts.push(free);
            c.finish({...r,score:state.candles.length+' candles lit',note:parts.join(' ')||'Not one slip.'});
          });
        }
      }

      c.progress(0,state.candles.length);ask();
      return {
        down(x,y){
          if(over)return true;
          if(c.mouse){
            const id=benchAt(x,y);if(id){hovered=null;take(id);return true;}
            if(striking())grip(x,y);else{follow(x,y);if(deepNear()>=0&&(state.tool!=='match'||state.alight)&&(state.tool!=='taper'||state.alight))trim(deepNear());else if(state.tool==='arc'||state.tool==='torch')press(true);}
            return true;
          }
          if(hovered)hoverOver(null);
          if(!onHeld(x,y)){const id=benchAt(x,y);if(id){choice={id,last:id};c.cue('tick');ask();return true;}}
          grip(x,y);return true;
        },
        move(x,y){
          if(choice){choose(x,y);return;}
          if(c.mouse&&!stroke){follow(x,y);return;}
          if(stroke){strokeMove(x,y);if(state.alight)drag={x,y,ax:aim.x,ay:aim.y};return;}
          if(!drag||!state.tool)return;
          // A little finger movement moves the flame a little more, so the finger never covers it.
          const k=1.15*2*Math.tan(S.cam.fov*Math.PI/360)*S.cam.position.distanceTo(V(0,TABLE+.5,0))/S.size.h;
          aim={x:clamp(drag.ax+(x-drag.x)*k,-1.25,1.3),y:clamp(drag.ay-(y-drag.y)*k,-.05,1.5)};
        },
        hover(x,y){
          if(over)return '';
          const id=benchAt(x,y);hoverOver(id);if(id)return 'pointer';
          follow(x,y);return state.tool&&!striking()&&aboveBench(y)?'none':'';
        },
        up(){
          if(c.mouse)press(false);
          if(choice){const {id}=choice;choice=null;if(id)take(id);else ask();return;}
          if(stroke){const s=stroke;stroke=null;if(s.far>.12)struckOnce(practiceStrike(state,{length:Math.min(.5,s.far),seconds:.2}));}drag=null;
        },
        cancel(){const was=choice;press(false);stroke=drag=choice=null;if(was)ask();},
        key(k,down){
          if(k===' '||k==='Enter'){if(state.tool==='arc'||state.tool==='torch'){press(down);return true;}if(striking()){keyStroke(down);return true;}return false;}
          if(!down)return false;
          const d={ArrowLeft:[-.04,0],ArrowRight:[.04,0],ArrowUp:[0,.04],ArrowDown:[0,-.04]}[k];if(d){nudge(...d);return true;}
          if(k==='x'&&state.tool!=='torch'&&buried()>=0){trim(buried());return true;}
          return false;
        },keyUp:true,
        leave(){press(false);stroke=drag=choice=hovered=null;ask();sound('burner',null);},
        stop(){sound('burner',null);},
        update(dt){
          const t=S.clock,had=state.alight,tool=state.tool;
          // Nothing blows or burns down until the player has taken hold of something.
          if(!over&&armed)for(const e of practiceLightingTick(state,dt,{x:aim.x,y:aim.y,fire,haste:c.mouse?1.4:1}))heard(e);
          if(c.mouse&&!under()&&deepNear()!==deepShown)ask();
          if(had!==state.alight||tool!==state.tool)ask();
          if(note&&(note.left-=dt)<=0){note=null;ask();}
          power+=((state.firing&&!over?1:0)-power)*Math.min(1,dt*14);
          sound('burner',state.firing&&!over?state.tool:null);
          const tip=state.tip||{x:state.x,y:state.y},gust=over?0:state.wind||0;

          // the lighters: each glides between the bench and the hand
          for(const q of Object.values(tools)){
            const mine=state.tool===q.id&&!over,gone=!state.lighters.includes(q.id);
            q.held=clamp(q.held+(mine?dt:-dt)/.38,0,1);const e=q.held*q.held*(3-2*q.held);
            let x=tip.x,y=TABLE+tip.y,z=.03,size=1,turn=0;
            if(q.id==='match'){
              q.fresh=Math.min(1,(q.fresh??1)+dt*3);
              if(!state.alight&&mine){x=-.42+clamp(stroke?stroke.far:0,0,1)*.84;y=BOX.y+(1-q.fresh)*-.2;z=BOX.z-.09;q.follow=1;}
              // From the box to the hand in one movement.
              else if(mine){q.follow=Math.max(0,(q.follow||0)-dt*5);z+=(BOX.z-.12)*q.follow;y+=(BOX.y-TABLE-tip.y)*q.follow;}
              const u=q.g.userData;u.burnt.visible=state.alight&&mine;u.length((.5-.36*state.burn*(mine?1:0))*(mine?.35+.65*q.fresh:.84));
              u.head.material.color.copy(S.tint(state.alight&&mine?'#241c18':'#a8322a'));
            }
            q.g.position.set(q.home.x+(x-q.home.x)*e,q.home.y+(y-q.home.y)*e+Math.sin(Math.PI*e)*.12,q.home.z+(z-q.home.z)*e);
            q.over+=((under()===q.id?1:0)-q.over)*Math.min(1,dt*14);
            size=q.size*(1+.7*q.over*(1-e))+(1-q.size)*e;q.g.position.y+=q.over*(1-e)*.2;q.g.position.z+=q.over*(1-e)*.1;
            q.shine.material.opacity=q.over*(1-e)*.5;q.shine.visible=q.shine.material.opacity>.01;
            if(gone&&!q.held)q.away=Math.min(1,(q.away||0)+dt*2.5);
            q.g.scale.setScalar(size*(gone&&!q.held?Math.max(.001,1-q.away):1));q.g.visible=!(gone&&!q.held&&q.away>=1);
            q.box.visible=!gone&&!mine&&!over;
            if(q.label){q.label.mark('chosen',mine||under()===q.id);const big=under()===q.id;if(big!==!!q.big){q.big=big;q.label.mark('large',big);q.label.w=0;}q.label.mark('off',gone||over);}
            if(q.flame){
              q.lit+=((mine&&state.alight?1:0)-q.lit)*Math.min(1,dt*10);q.flame.visible=q.lit>.03;
              q.flame.userData.flicker(t);q.flame.scale.setScalar(Math.max(.01,q.lit)*(q.id==='match'?1+Math.max(0,.6-state.burn*9):q.id==='taper'?1-Math.min(.6,state.rush*4.5):1));
              q.flame.rotation.z+=(-gust*.75-q.flame.rotation.z)*Math.min(1,dt*9);
            }
            if(q.id==='arc'){q.g.userData.spark(mine&&state.firing,t);}
            if(q.id==='torch'){q.g.userData.jet(mine?power:0,t,mine&&!over);}
          }
          // the match box
          boxOut+=((state.tool==='match'&&!state.alight&&!over?1:0)-boxOut)*Math.min(1,dt*9);
          box.visible=boxOut>.03;box.scale.setScalar(Math.max(.01,boxOut));box.position.set(0,BOX.y-(1-boxOut)*.35,.5);
          if(count){count.mark('off',over||boxOut<.6);const left=state.box+(state.box===1?' match left':' matches left');if(count.el.textContent!==left)count.say(left);}
          if(strikeKey)strikeKey.el.hidden=!striking();

          // the light in the hand
          const burning=state.alight&&state.tool!=='arc';
          handLight.position.set(tip.x,tip.y+.1,.25);handLight.color.copy(S.tint(state.tool==='arc'?'#a98bff':state.tool==='torch'?'#9cc4ff':'#ffb457'));
          const bright=over?0:burning?1.2+Math.sin(t*17)*.1:state.firing?(state.tool==='arc'?.7+Math.random()*.5:1.1):0;
          handLight.intensity+=(bright-handLight.intensity)*Math.min(1,dt*12);
          lampFire.userData.flicker(t);lights[0].intensity=.7+Math.sin(t*11)*.05;
          const lit=state.candles.filter(k=>k.lit).length;lights[1].intensity+=((.35+lit*.55)*(1+Math.sin(t*9)*.03)-lights[1].intensity)*Math.min(1,dt*3);

          // the candles
          state.candles.forEach((k,i)=>{
            const m=models[i],wax=k.wax;
            if(m.stale||m.wax!==wax||wax.wet||wax.soft>0){m.skin.draw(wax);m.stale=false;m.wax=wax;
              const spread=Math.min(1,Math.sqrt(wax.pool/2.2));m.pool.visible=spread>.05;m.pool.scale.set(k.radius+spread*.1,.012+spread*.02,k.radius+spread*.09);}
            const w=practiceWick(k),tipX=w.tipX-k.x,tipY=w.tipY-k.base,turn=w.turn;
            m.wick.position.set(tipX+Math.sin(turn)*.045,tipY-Math.cos(turn)*.045,0);m.wick.rotation.z=turn;
            if(m.fire.visible){
              m.grow=Math.min(1,m.grow+dt*3.5);m.fire.scale.setScalar(.2+.8*m.grow);m.fire.position.set(tipX,tipY-.045,0);m.fire.userData.flicker(t+i);
              m.fire.rotation.z+=(-gust*.28-m.fire.rotation.z)*Math.min(1,dt*6);
            }
            // The ring: yellow on the wick that is nearest, green while the lighter is where it has to be.
            const mark=!over&&state.tool&&!k.lit&&!k.gone&&i===state.at&&!(state.tool==='match'&&!state.alight)&&!(state.tool==='taper'&&!state.alight);
            m.seen+=((mark?1:0)-m.seen)*Math.min(1,dt*9);m.ring.visible=m.seen>.02;
            if(m.ring.visible){
              const fine=state.tool==='arc'||state.tool==='torch',near=mark&&state.near,size=(fine?.085:.125);
              m.ring.position.set(fine?w.x:w.tipX,fine?w.y:w.tipY+.01,.09);m.ring.scale.setScalar(size);
              m.zone.color.copy(S.tint(near?GO:WAIT));m.zone.opacity=m.seen*(near?.95:.62+Math.sin(t*4)*.15);
              m.full.opacity=m.seen;m.fill.geometry.setDrawRange(0,Math.round(60*Math.min(1,mark?state.heat:0))*6);
            }
          });
          const wants=!over&&state.tool==='taper'&&!state.alight?1:0;lampShown+=(wants-lampShown)*Math.min(1,dt*9);
          lampRing.visible=lampShown>.02;lampLabel.mark('off',!wants);
          if(lampRing.visible){
            const pulse=.5+.5*Math.sin(t*6);
            lampZone.color.copy(S.tint(state.relight>0?GO:'#1f7bff'));lampZone.opacity=lampEdge.opacity=lampShown;beat.scale.setScalar(.94+pulse*.18);
            for(const w of waves){const k=(t*.75+w.at)%1;w.mesh.scale.setScalar(1+k*1.1);w.mat.opacity=lampShown*(1-k)*.8;}
          }
          lampFire.scale.setScalar(1+lampShown*(.35+.15*Math.sin(t*6)));

          // drops of wax, and the breeze that can be seen
          if(state.firing&&state.tool==='torch'&&t-dripAt>.07){
            for(const k of state.candles)if(k.wax.wet&&k.wax.soft>.3&&!k.gone&&Math.abs(k.x-tip.x)<.3){
              dripAt=t;S.bit(V(k.x-k.radius,TABLE+Math.min(tip.y,k.base+k.wax.middle),.05),V(-.15+Math.random()*.7,.25*Math.random(),.25),{colour:'#ffeebf',size:.013,life:.75,fall:3.2});break;
            }
          }
          if(armed&&!still&&!over&&t-windAt>.1&&Math.abs(gust)>.3&&state.tool&&state.tool!=='arc'&&state.tool!=='torch'){
            windAt=t;const s=Math.sign(gust);
            S.bit(V(-s*1.3+Math.random()*.5,TABLE+.2+Math.random()*1.2,.2),V(s*(1.2+Math.abs(gust)*1.6),0,0),{colour:'#cfe4ff',life:.8,size:.011,fall:0,opacity:.5});
          }
        }
      };
    }
  };
  // Shared with mass-game-practice-clean.js.
  Object.assign(PracticeGames.tools,{waxSkin,easterPicture});
  return {MG11:candles};
})());
