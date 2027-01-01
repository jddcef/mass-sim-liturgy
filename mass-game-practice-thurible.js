'use strict';
// MG30: Handle the thurible. Two hands, a thurible with real links in its chains, and the Priest who puts in the incense.
// The player drags a hand to a part, or taps the part; a hand that holds something goes on moving it. The parts, the order
// of the steps and the score are in mass-game-logic.js (PRACTICE_THURIBLE..., practiceThurible...).
Object.assign(PracticeGames,(()=>{
  const {cite,tools:{P,F,vestFor}}=PracticeGames,T=PRACTICE_THURIBLE,PARTS=PRACTICE_THURIBLE_PARTS;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=k=>k*k*(3-2*k),mix=(a,b,k)=>a+(b-a)*k;
  const GOLD='#e2b44c',LIDCHAIN='#dfeaf6',BLUE='#4cc3ff';
  const RIM=.118,EYE=.108,DISC=.03,LINKS=44;
  // Where the three chains are fastened round the bowl, so that none hides another from the front.
  const AROUND=[.35,2.44,4.54].map(a=>[Math.cos(a),Math.sin(a)]);

  // ---------- a hand that can close ----------
  // Modelled as a right hand: the fingers point to -z, the back is up (+y) and the thumb is on the left (-x). `hold` is the
  // place in the hand where a chain goes through, `turn` brings that chain upright, `curl` bends each finger.
  const POSES=(()=>{
    const e=(x,y,z)=>new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z)),axes=(x,y,z)=>new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
    const V=(x,y,z)=>new THREE.Vector3(x,y,z);
    // From the right, with the palm down; and a fist with the thumb on top, the arm to the right and towards the player.
    const flat=e(0,0,-.3).multiply(axes(V(0,0,-1),V(0,1,0),V(1,0,0)));
    const fist=e(0,0,-.28).multiply(e(0,.95,0)).multiply(axes(V(0,-1,0),V(1,0,0),V(0,0,1)));
    return {
      open:{turn:flat,hold:[-.02,-.03,-.085],curl:[.14,.18,.22,.28],thumb:.15},
      fist:{turn:fist,hold:[0,-.03,-.06],curl:[1.5,1.5,1.5,1.5],thumb:1},
      pinch:{turn:flat,hold:[-.035,-.046,-.068],curl:[.82,.95,1.15,1.3],thumb:.75},
      between:{turn:flat,hold:[-.022,-.012,-.06],curl:[.62,1.05,1.2,1.3],thumb:.55}
    };
  })();
  function handModel(S,side){
    const root=S.group(),body=S.group(root),skin=S.mat('#e0ae8b'),nail=S.mat('#f0c9b0'),linen=S.mat('#fbf8ef','cloth');
    if(side==='left')root.scale.x=-1;
    const bone=(parent,r,len)=>{S.ball(parent,r,skin,0,0,0);S.tube(parent,r*.94,r,len,skin,0,0,-len/2,-Math.PI/2);const g=S.group(parent,0,0,-len);S.ball(g,r*.94,skin,0,0,0);return g;};
    // The palm, rounded by balls at the knuckles and at the root of the thumb.
    const palm=S.ball(body,1,skin,0,-.002,-.002);palm.scale.set(.043,.0165,.05);S.box(body,.07,.022,.06,skin,0,0,-.01);
    for(let i=0;i<4;i++)S.ball(body,.0125,skin,-.033+i*.022,.001,-.04);
    S.ball(body,1,skin,-.03,-.008,.005).scale.set(.017,.015,.03);
    const fingers=[0,1,2,3].map(i=>{
      const k=[.95,1.05,1,.8][i],joints=[S.group(body,-.033+i*.022,0,-.042)];
      joints[0].rotation.order='YXZ';joints[0].rotation.y=(1.5-i)*.05;
      const a=bone(joints[0],.0102,.04*k),b=bone(a,.0095,.027*k),c=bone(b,.0088,.019*k);joints.push(a,b);
      S.ball(c,1,nail,0,.006,.006).scale.set(.0062,.003,.0085);return joints;
    });
    const thumb=[S.group(body,-.036,-.008,-.004)];{const a=bone(thumb[0],.0122,.036),b=bone(a,.0112,.028);thumb.push(a);S.ball(b,1,nail,0,.008,.006).scale.set(.0075,.003,.0095);}
    S.ball(body,1,skin,0,-.002,.038).scale.set(.031,.0185,.03);S.tube(body,.021,.0255,.09,skin,0,-.003,.075,Math.PI/2).scale.x=1.25;
    S.lathe(body,[[.036,0],[.047,0],[.052,.09],[.07,.46],[.1,1.9],[.05,1.9]],linen,0,-.004,.085).rotation.x=Math.PI/2;
    S.ring(body,.0475,.0035,S.mat('#e3dcc8','cloth'),0,-.004,.094);
    const now={q:POSES.open.turn.clone(),hold:new THREE.Vector3(...POSES.open.hold),curl:POSES.open.curl.slice(),thumb:.15};
    const aim=new THREE.Vector3(),at=new THREE.Vector3();
    return {root,side,pose:'open',update(dt){
      const p=POSES[this.pose],k=1-Math.exp(-dt*11);
      now.q.slerp(p.turn,k);now.hold.lerp(aim.set(...p.hold),k);now.thumb+=(p.thumb-now.thumb)*k;
      now.curl.forEach((v,i)=>{now.curl[i]=v+(p.curl[i]-v)*k;const c=now.curl[i];fingers[i][0].rotation.x=-c*.95;fingers[i][1].rotation.x=-c*1.05;fingers[i][2].rotation.x=-c*.7;});
      thumb[0].rotation.set(-.25-now.thumb*.75,.75-now.thumb*.95,0);thumb[1].rotation.x=-now.thumb*.55;
      body.quaternion.copy(now.q);body.position.copy(at.copy(now.hold).applyQuaternion(now.q)).negate();
    }};
  }

  // ---------- the chains ----------
  function chainModel(S,colour){
    const shape=S.own(new THREE.TorusGeometry(.0074,.0024,6,10));shape.scale(.82,1.45,1);
    const mesh=new THREE.InstancedMesh(shape,S.mat(colour,colour===GOLD?'gold':'silver'),LINKS);
    mesh.frustumCulled=false;mesh.castShadow=true;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);S.scene.add(mesh);
    const m=new THREE.Matrix4(),q=new THREE.Quaternion(),half=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI/2),up=new THREE.Vector3(0,1,0),one=new THREE.Vector3(1,1,1),at=new THREE.Vector3(),dir=new THREE.Vector3();
    // Lays the links evenly along a line through these points.
    return points=>{
      const ends=[0];for(let i=1;i<points.length;i++)ends.push(ends[i-1]+points[i].distanceTo(points[i-1]));
      const total=ends[ends.length-1],size=total/LINKS/.0165;let leg=1;
      for(let i=0;i<LINKS;i++){
        const d=(i+.5)/LINKS*total;while(leg<points.length-1&&ends[leg]<d)leg++;
        const a=points[leg-1],b=points[leg],k=(d-ends[leg-1])/Math.max(1e-6,ends[leg]-ends[leg-1]);
        dir.subVectors(b,a).normalize();q.setFromUnitVectors(up,dir);if(i%2)q.multiply(half);
        m.compose(at.lerpVectors(a,b,k),q,one.set(1,clamp(size,.7,1.5),1));mesh.setMatrixAt(i,m);
      }
      mesh.instanceMatrix.needsUpdate=true;
    };
  }

  const handling={
    how:['Drag a hand to the part that it should hold, or tap the part. Then drag on to move it. The buttons do the same.',
      'Left hand: at the top, just under the disc. Right hand: everything else. The bowl and the lid are hot!',
      'Slide the ring up, raise the lid with the middle chain, and hold the thurible up until the Priest has put in the incense.',
      'Then close it, take the chains near the lid, and swing.'],
    note:'The Ceremonial of Bishops says where the two hands go for incensing. The ring, the open lid and the height are common practice, and thuribles differ: some have only one chain. Here the middle chain is silver so that you can see it well. Ask your Priest or M.C. how your parish does it. Practise first with a cold, empty thurible.',
    hints:true,slim:true,
    start(c){
      const S=c.S,V=S.V,rules=c.rules||{},memory=!!rules.memory,sound=(name,...a)=>{if(typeof GameAudio!=='undefined')try{GameAudio[name](...a);}catch{}};
      let state=practiceThurible(rules),busy=false,over=false,drag=null,press=0;
      const step=()=>practiceThuribleStep(state)||{};

      // ---------- the sacristy: a plain dark wall, so that the thin chains stand out ----------
      S.scene.background=S.tint('#2c3a4c');S.orbit.on=false;
      S.part(S.scene,new THREE.PlaneGeometry(40,20),S.mat('#39495d'),0,4,-2.4);S.part(S.scene,new THREE.PlaneGeometry(40,12),S.mat('#6d6252','stone'),0,0,3,-Math.PI/2);
      {const {hemi,sun}=S.scene.userData.lights;hemi.intensity=.72;sun.position.set(-2.4,4.2,4.5);sun.intensity=1.25;Object.assign(sun.shadow.camera,{left:-2,right:2,top:2.4,bottom:-2});sun.shadow.camera.updateProjectionMatrix();}
      const stand=S.group(),wood=S.mat('#4a3424','wood');
      S.tube(stand,.15,.19,.05,wood,0,.025,-.2);S.tube(stand,.017,.02,1.52,wood,0,.78,-.2);S.box(stand,.03,.022,.19,wood,0,1.478,-.115);
      for(const x of [-.021,.021])S.box(stand,.009,.014,.08,S.mat(GOLD,'gold'),x,1.478,0);

      // ---------- the thurible ----------
      const gold=S.mat(GOLD,'gold'),top=S.group(S.scene,0,1.5,0);
      S.lathe(top,[[.006,-.006],[.036,-.006],[.04,0],[.032,.009],[.016,.016],[.007,.018]],gold);
      const bowl=S.group(),lid=S.group(bowl);bowl.rotation.order='ZYX';
      S.lathe(bowl,[[0,-.125],[.066,-.125],[.064,-.113],[.03,-.092],[.034,-.082],[.082,-.058],[.108,-.02],[.11,0],[.1,0],[.096,-.02],[.07,-.05],[0,-.06]],gold);
      S.ring(bowl,.109,.006,gold,0,0,0,Math.PI/2);
      S.lathe(lid,[[.108,.004],[.11,.012],[.1,.04],[.083,.066],[.06,.084],[.056,.1],[.036,.122],[.012,.138],[.009,T.lidTop],[0,T.lidTop]],gold);
      S.ring(lid,.108,.0055,gold,0,.007,0,Math.PI/2);
      // The glow behind the holes in the lid, and the coals in the bowl.
      const fire=S.ownMat({color:'#ff7a2a'});
      for(let i=0;i<9;i++){const a=i/9*Math.PI*2+.17,h=S.part(lid,new THREE.CircleGeometry(.0105,10),fire,Math.cos(a)*.0945,.053,Math.sin(a)*.0945);h.rotation.order='YXZ';h.rotation.set(-.62,Math.PI/2-a,0);h.castShadow=false;}
      for(let i=0;i<6;i++){const a=i/6*Math.PI*2+.4,h=S.part(lid,new THREE.CircleGeometry(.006,8),fire,Math.cos(a)*.0595,.092,Math.sin(a)*.0595);h.rotation.order='YXZ';h.rotation.set(-.1,Math.PI/2-a,0);h.castShadow=false;}
      const coals=[[-.035,.015],[.035,.02],[0,-.035]].map(([x,z])=>{const g=P.ember(S);g.scale.setScalar(.4);g.position.set(x,-.032,z);bowl.add(g);return g;});
      const grains=S.group(bowl);grains.visible=false;for(let i=0;i<14;i++)S.ball(grains,.0045,S.mat('#f0d592'),(i*37%11-5)*.0075,-.012+(i%3)*.002,(i*53%9-4)*.0075);
      const warm=new THREE.PointLight(S.tint('#ff7a2a'),.5,.7,1.5);bowl.add(warm);warm.position.y=.05;
      for(const [x,z] of AROUND){S.ball(bowl,.0085,gold,x*RIM,0,z*RIM);S.ring(lid,.0075,.003,gold,x*(EYE+.008),.007,z*(EYE+.008),Math.PI/2);}
      const halo=S.part(bowl,new THREE.SphereGeometry(1,24,16),S.ownMat({color:'#ff5a2a',transparent:true,opacity:0,depthWrite:false}),0,.02,0);halo.castShadow=false;
      const slide=S.group();S.ring(slide,.0185,.0052,gold,0,0,0,Math.PI/2);S.ring(slide,.0185,.0036,S.mat('#fff0c0','gold'),0,.0075,0,Math.PI/2);
      const pull=S.group();S.ring(pull,.019,.0038,S.mat(LIDCHAIN,'silver'),0,.019,0);
      const chains=AROUND.map(()=>chainModel(S,GOLD)),middle=chainModel(S,LIDCHAIN);

      // ---------- what moves ----------
      // D: the disc. lift and ring: how far the lid and the sliding ring are up (`to` is where the hand wants them).
      // swing.k: 0 while it hangs straight down from the left hand, 1 when the right hand carries the bowl.
      const D=V(0,1.5,0),goal=V(0,1.5,0),lift={at:0,to:0,v:0},ring={at:0,to:0},swing={k:0,to:0,a:0,v:0,hold:null,peak:0},extra={lid:0,slip:0,tremble:0};
      let gap=.1,wanted=null;const axis=V(),H=V(),Q=V(),rim=V();
      // A point `y` above the rim on the way up along the chains.
      const along=(y,out=V())=>out.copy(rim).addScaledVector(axis,y);
      const lidTop=()=>T.lidTop+lift.at*T.lift,ringY=()=>mix(T.lidTop+.014,T.ring,ring.at),chainY=()=>state.at>=8?T.lidTop+gap:Math.max(mix(.27,.4,clamp(lift.at*1.3,0,1)),lidTop()+.06);
      const partAt={
        disc:out=>out.copy(D).add(Q.set(0,-.045,0)),pull:out=>out.copy(D).add(Q.set(0,.062+lift.at*T.lift+extra.lid*T.lift,0)),
        slide:out=>along(ringY(),out),chains:out=>along(chainY(),out),lid:out=>along(.07+lift.at*T.lift,out),bowl:out=>along(-.05,out)
      };
      const hands={left:handModel(S,'left'),right:handModel(S,'right')};
      for(const h of Object.values(hands)){Object.assign(h,{at:V(h.side==='left'?-.3:.3,.6,.04),want:V(),on:null,fly:null});}
      const grips={disc:'fist',pull:'pinch',slide:'pinch',chains:'fist'};
      function place(dt){
        const k=smooth(swing.k);
        axis.set(-Math.sin(swing.a),Math.cos(swing.a),0);
        H.set(.1+swing.a*.07,1.2-extra.slip*.05,0);
        // Hanging: straight below the disc. Swinging: below the right hand, with the chains slack up to the disc.
        const hang=T.lidTop+gap-extra.slip*.05;
        rim.set(D.x,D.y-T.chain,0);Q.copy(H).addScaledVector(axis,-hang);rim.lerp(Q,k);if(!k)axis.set(0,1,0);
        bowl.position.copy(rim);bowl.rotation.z=swing.a*k;top.position.copy(D);top.rotation.z=k*-.5;
        const open=clamp(lift.at+extra.lid,0,1),up=open*T.lift;lid.position.y=up;
        const low=Math.max(ringY(),T.lidTop+up+.014),sag=k*Math.max(0,T.chain-hang),joints=[];
        slide.position.copy(along(low));slide.rotation.z=bowl.rotation.z;
        const held=along(hang),above=D.clone().add(V(0,-.045,0));
        // The slack part hangs in a bow as long as the chain that is left over.
        const bow=(a,b,out,dx,dz)=>{const far=a.distanceTo(b),s=Math.sqrt(Math.max(0,sag*(sag-far))*.375);for(let i=1;i<9;i++){const t=i/9;out.push(a.clone().lerp(b,t).add(V(dx,-4*s*t*(1-t)*k,dz)));}};
        AROUND.forEach(([x,z],i)=>{
          const cos=Math.cos(bowl.rotation.z),sin=Math.sin(bowl.rotation.z),out=(r,y)=>{const p=along(y);p.x+=x*r*cos;p.y+=x*r*sin;p.z+=z*r;return p;};
          const line=[out(RIM,0),out(EYE+.008,.007+up),out(.012,low)];
          const fist=V(x*.007,0,z*.007);
          if(k>.001){line.push(held.clone().add(fist));bow(held,above,line,x*.005,z*.005);}
          line.push(above.clone().add(fist),D.clone().add(V(x*DISC,-.004,z*DISC)));chains[i](line);
        });
        const line=[along(up+T.lidTop-.004),along(Math.max(low,up+T.lidTop+.004))];if(k>.001){line.push(held.clone());bow(held,above,line,0,0);}
        line.push(above.clone(),D.clone().add(V(0,.008,0)),partAt.pull(V()).add(V(0,-.002,0)));middle(line);
        partAt.pull(pull.position);
      }

      // ---------- the Priest ----------
      const priest=S.person({...vestFor('Priest'),colour:'#5c2f7d',seed:'thurible-priest',x:3.6,z:-.62,turn:-Math.PI/2,scale:state.tall});
      const boat=P.boat(S),spoon=S.group();boat.scale.setScalar(.8);S.scene.add(boat);
      {const silver=S.mat('#e6edf3','silver');S.tube(spoon,.0038,.0038,.15,silver,0,0,-.075,Math.PI/2);S.ball(spoon,1,silver,0,0,.008).scale.set(.014,.005,.02);}
      const load=S.ball(spoon,1,S.mat('#f0d592'),0,.006,.008);load.scale.set(.011,.006,.015);
      const pole=PeopleModels.holdPlan(['cross']).hands[-1],fist=(m,x,y,z)=>[[m*x+pole[0][0]+.12,y+pole[0][1]-1.24,z+pole[0][2]-.3],pole[1],pole[2],pole[3]];
      const his={at:V(-.2,1.1,.3),want:V(-.2,1.1,.3),here:false,plan:{hands:{},at:{}},bless:0};
      const world=(x,y,z,out=V())=>priest.root.localToWorld(out.set(x,y,z));
      function posePriest(dt){
        if(his.bless){priest.phase=his.bless;priest.dirty=true;}
        his.at.lerp(his.want,1-Math.exp(-dt*7));
        his.plan.hands[1]=fist(1,.17,1.02,.3);if(his.bless)delete his.plan.hands[-1];else his.plan.hands[-1]=fist(-1,his.at.x,his.at.y,his.at.z);
        priest.plan=his.plan;priest.dirty=true;
        world(.17,1.0,.33,boat.position);boat.rotation.y=priest.root.rotation.y+.4;
        // The spoon sticks out of his fist towards the bowl; while he blesses the incense it lies in the boat.
        const from=world(his.at.x,his.at.y,his.at.z),tip=his.bless||!his.here?world(.2,1.1,.35):V(his.tip.x,his.tip.y,his.tip.z);
        his.spoon=his.spoon||tip.clone();his.spoon.lerp(tip,1-Math.exp(-dt*9));spoon.position.copy(his.spoon);
        spoon.lookAt(Q.copy(his.spoon).multiplyScalar(2).sub(from));
        load.visible=state.spoon>.12&&state.spoon<.62&&!his.bless;
      }
      his.tip=V(-.2,1.1,-.3);
      // One spoonful: out of the boat, over the bowl, and back.
      function spoonful(){
        if(state.at>5){his.want.set(0,1.1,.36);world(.13,1.11,.35,his.tip);return;}
        const y=practiceThuribleHeight(state)+.075,s=state.spoon,k=step().id!=='height'?0:smooth(clamp(s<.62?(s-.1)/.32:1-(s-.66)/.3,0,1));
        const waits=world(-.1,1.1,.34),over=V(D.x+.01,y,-.02);
        his.tip.lerpVectors(waits,over,k);his.tip.y+=Math.sin(k*Math.PI)*.05;
        // The forearm shows the right height also while he waits.
        const hand=his.tip.clone().add(V(.085,.05,-.1));priest.root.worldToLocal(hand);his.want.copy(hand);
      }

      // ---------- where to look ----------
      const CLOSE={at:[0,1.13,0],dir:[0,.06,1],w:.74,h:1.02,d:.1},OPEN={at:[.05,1.28,0],dir:[0,.05,1],w:.84,h:1.18,d:.1};
      const WIDE=()=>({at:[.11,1.41+(state.tall-1)*1.06,-.2],dir:[0,.05,1],w:1,h:1.34,d:.2}),SWING={at:[.08,1.13,0],dir:[0,.05,1],w:.98,h:.92,d:.1};
      S.view(CLOSE,1);

      // ---------- names, and the ring that shows where to go ----------
      const SIDE={disc:-1,chains:-1,bowl:-1,pull:1,slide:1,lid:1},tags={},lineMat=S.ownMat({color:'#ffffff',transparent:true,opacity:.65});
      for(const id of Object.keys(PARTS)){
        const at=V(),line=S.part(S.scene,new THREE.BoxGeometry(1,.0022,.0022),lineMat);line.castShadow=false;
        tags[id]={at,line,spot:S.spot(at,PARTS[id].name,()=>tapPart(id),{kind:'place small off'+(PARTS[id].hot?' poor':''),alone:true,aria:PARTS[id].name}),on:false};
      }
      const mark=S.group(),markMat=S.ownMat({color:BLUE,transparent:true,opacity:0,depthTest:false});S.ring(mark,.05,.0045,markMat).renderOrder=8;
      // The level at which the Priest can reach the bowl, as a bar on either side of it.
      const level=S.group(),levelMat=S.ownMat({color:BLUE,transparent:true,opacity:0,depthTest:false});for(const x of [-.215,.215])S.box(level,.1,.006,.006,levelMat,x,0,0).renderOrder=8;
      for(const x of [-.215,.215])S.box(level,.1,state.room*2,.002,S.ownMat({color:BLUE,transparent:true,opacity:0}),x,0,0);
      const bands=level.children.slice(2).map(m=>m.material);
      const pop=S.spot(V(),'',null,{kind:'pop poor'});pop.loose=true;let popLeft=0;
      function shout(text,at,good=false){pop.target.copy(at);pop.target.y+=.09;pop.say(text);pop.mark('poor',!good).mark('show');popLeft=1.1;}
      function names(){
        const s=step(),first=state.at<2;
        for(const [id,t] of Object.entries(tags)){
          const needed=s.hand&&id===s.part||state.at===0&&id==='chains';
          // Once it is in the hand, the name would only be in the way.
          t.on=!over&&!busy&&c.hints&&(first&&!(id==='disc'&&hands.left.on)||needed&&!holds(s))&&!(state.ahead&&id==='chains');
          t.spot.mark('off',!t.on).mark('glow',!!needed);
        }
      }
      const holds=s=>s.part&&hands[s.hand]?.on===s.part&&(s.move||false);

      // ---------- the steps ----------
      const buttons=()=>{
        const s=step(),live=!!s.move&&!busy;
        if(s.id==='fingers'){c.dock(PRACTICE_THURIBLE_FINGERS.map(f=>f).sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id)).map(f=>({text:f.text,id:f.id,disabled:busy||tried.has(f.id),act:()=>fingers(f.id)})),{columns:3});return;}
        if(s.id==='swing'){c.dock([{text:'Swing',id:'swing',kind:'primary',disabled:busy,act:()=>push()}],{columns:1});return;}
        c.dock([{text:'\u25BC Down',id:'down',disabled:!live,hold:on=>nudge(on?-1:0)},{text:'\u25B2 Up',id:'up',disabled:!live,hold:on=>nudge(on?1:0)}],{columns:2});
      };
      const order=shuffled(PRACTICE_THURIBLE_FINGERS.map(f=>f.id),seededRandom('fingers|'+c.seed)),tried=new Set();
      // Without hints the words still say what to do, but not where; in the last level only what is happening.
      function tell(){
        const s=step();if(!s.id)return;
        if(s.id==='height'){tellHeight(true);return;}
        const second=state.at===0&&state.ahead;
        c.task(memory?s.cue:second?'Now the other hand.':s.ask,s.id==='swing'?'Swing '+(state.swings+1)+' of '+T.swings+(c.hints?'. '+s.hint:''):!memory&&c.hints?s.hint:'');
      }
      let told='';
      function tellHeight(again=false){
        const near=!state.side,text=near&&hands.right.on==='chains'?'Good. Hold it there.':state.side==='high'?'Too high. He would have to reach up.':'Higher. He would have to bend down.';
        const detail='Spoonful '+Math.min(state.spoons,state.given+1)+' of '+state.spoons+(near?state.tire?'. Your arms sink: keep raising it a little.':'':c.hints?'. '+step().hint:'');
        if(again||told!==text+detail){told=text+detail;c.task(memory&&!state.given&&state.side==='low'?step().cue:text,detail);}
      }
      // The same place for every answer: what was wrong stands right above the buttons until the next good move.
      let noteLeft=0;const note=(text,kind='bad',seconds=3)=>{c.say(text,kind);noteLeft=seconds;};
      function setup(){told='';c.progress(state.at,PRACTICE_THURIBLE_STEPS.length);tell();buttons();names();}
      function advance(){
        const s=step();c.cue('tick');if(state.event!=='bang'){c.say('');noteLeft=0;}
        press=0;
        if(state.at===2&&stand.visible&&!stand.userData.off)return takeOff();
        if(s.id==='under'){arrive();S.view(OPEN,700);}
        if(s.id==='height'){state={...state,side:'low'};S.view(WIDE(),900);}
        if(s.id==='close')return blessing();
        if(s.id==='near')leave();
        if(s.id==='fingers'){hands.right.pose='open';}
        if(s.id==='swing')return toBreast();
        if(!s.id)return end();
        setup();
      }
      function takeOff(){
        busy=true;stand.userData.off=true;setup();goal.set(0,1.54,.0);sound('chain','out');
        S.tween(900,k=>{stand.position.set(-1.5*smooth(k),0,-.5*smooth(Math.min(1,k*3)));},()=>{stand.visible=false;});
        c.later(650,()=>{busy=false;setup();});
      }
      function arrive(){if(his.here)return;his.here=true;priest.go([[.34,0,-.6]],()=>{priest.root.rotation.y=0;priest.dirty=true;},2);}
      function leave(){if(!his.here)return;his.here=false;priest.go([[3.8,0,-.9]],null,1.7);his.want.set(-.2,1.1,.3);}
      function blessing(){
        busy=true;drag=null;setup();c.task('The Priest blesses the incense.','With the Sign of the Cross, saying nothing'+cite('GIRM 277'));
        let sent=0;S.tween(2300,k=>{his.bless=Math.max(.001,k*2.95);if(!his.sent){his.sent=true;priest.set('stand',false,'blesses the incense');}},()=>{his.bless=0;priest.set('stand');});
        c.later(2500,()=>{busy=false;goal.y=1.56;S.view(OPEN,800);setup();});
      }
      function toBreast(){
        busy=true;hands.right.pose='between';names();c.cue('ok');note(PRACTICE_THURIBLE_FINGERS[0].why,'ok',3);
        goal.set(-.2,1.44,0);swing.to=1;S.view(SWING,900);
        c.later(1000,()=>{busy=false;setup();});setup();
      }
      function end(){
        over=true;drag=null;swing.hold=null;c.dock([],{passing:true});names();c.cue('ok');
        c.task('Well done. That is how it is held.','');
        c.later(1700,()=>c.finish({...practiceThuribleResult(state),then:{id:'MG10',text:'Swing the thurible'},
          note:state.hot?'The bowl and the lid are hot: '+state.hot+(state.hot===1?' touch.':' touches.'):'You never touched the hot bowl or lid.'}));
      }

      // ---------- a hand takes hold ----------
      function home(h){h.on=null;h.fly=null;h.pose='open';}
      function touch(h,part){
        const before=state;state=practiceThuribleTouch(state,h.side,part);
        if(state===before)return false;
        if(state.event==='hot'){burn(h);return false;}
        if(state.event==='wrong'){drag=null;home(h);c.cue('bad');note(state.text);extra.tremble=1;names();return false;}
        h.on=part;h.fly=null;h.pose=grips[part];sound('chain','slack');
        if(state.event==='hold'){c.say('');noteLeft=0;names();return true;}
        drag=null;
        if(state.event==='ahead'){tell();names();return true;}
        if(before.ahead){hands.right.on='chains';}
        advance();return true;
      }
      function burn(h){
        drag=null;c.cue('hot');note(state.text,'bad',3.5);shout('Hot!',h.at);
        for(let i=0;i<5;i++)S.bit(h.at,V((Math.random()-.5)*.1,.3,.05),{colour:'#f4f1ea',life:.9,size:.01,grow:.04,fall:-.05,opacity:.3});home(h);h.hurt=.5;names();
      }
      function near(h){
        // Where along the chains the hand closed.
        const y=h.at.y-rim.y-T.lidTop;state=practiceThuribleNear(state,y);drag=null;
        if(state.event==='wrong'){home(h);c.cue('bad');note(state.text);names();return;}
        gap=y;h.on='chains';h.pose='open';sound('chain','slack');advance();
      }
      const hotAt=p=>{const y=p.y-rim.y,x=Math.abs(p.x-rim.x);return y>-.14&&y<lidTop()-.005&&x<(y<.05+lift.at*T.lift?.125:.09)?(y<.005?'bowl':'lid'):'';};
      // The part that a hand at this place would take.
      function partNear(p){
        const need=step().part,y=p.y-rim.y;let best='',least=1;
        for(const id of ['pull','disc','slide']){
          const q=partAt[id](V()),off=Math.hypot((p.x-q.x)/.085,(p.y-q.y)/.05)*(id===need?.7:1);if(off<least){least=off;best=id;}
        }
        if(Math.abs(p.x-rim.x)<.075&&y>lidTop()&&y<T.chain-.05){const off=Math.abs(p.x-rim.x)/.075*.6+.3;if(off*(need==='chains'?.6:1)<least)best='chains';}
        return best;
      }
      const planePoint=(x,y)=>S.onPlane(x,y,ground)||V();const ground=new THREE.Plane(V(0,0,1),-.02);
      const onScreen=p=>{const q=p.clone().project(S.cam);return [(q.x+1)/2*S.size.w,(1-q.y)/2*S.size.h];};
      const offScreen=(p,x,y)=>{const [a,b]=onScreen(p);return Math.hypot(a-x,b-y);};
      const freeHand=h=>h.side==='left'?!h.on:!(h.on&&h.on===step().part&&step().move)&&step().hand==='right'||!h.on&&state.at===0;
      function send(h,id,y=null){
        // The hand comes from its own side and goes round the hot bowl.
        h.on=null;h.pose='open';h.fly={id,y,at:0,from:h.at.clone()};
      }
      function tapPart(id,y=.1){
        if(busy||over||!step().hand)return;
        const h=state.at===0&&id==='disc'?hands.left:state.at===0&&hands.left.on===null&&id!=='chains'&&!PARTS[id].hot?hands.left:hands.right;
        if(h.on===id&&step().move)return;
        send(h,id,step().id==='near'&&id==='chains'?y:null);
      }

      // ---------- moving what is held ----------
      function nudge(way){press=busy||over?0:way;if(press&&step().move&&!holds(step())&&!hands[step().hand].fly)send(hands[step().hand],step().part);c.pressed(way===1,'up');c.pressed(way===-1,'down');}
      function shift(dy){
        const s=step();if(!holds(s)||busy)return;
        if(s.id==='height')goal.y=clamp(goal.y+dy,1.45,2.02);
        else if(s.part==='pull')lift.to=clamp(lift.to+dy/T.lift,0,1);
        else if(s.part==='slide')ring.to=clamp(ring.to+dy/(T.ring-T.lidTop-.014),0,1);
      }
      function settle(){
        const s=step();if(busy||over||!holds(s)||s.id==='height')return;
        const k=s.part==='pull'?lift.at:ring.at,before=state.at;state=practiceThuribleMove(state,k,lift.v);
        if(state.at===before)return;
        if(s.part==='pull'){lift.to=s.move>0?Math.max(lift.to,T.open):0;}else ring.to=s.move>0?1:0;
        drag=null;if(s.part==='pull'&&s.move<0){if(state.event==='bang'){c.cue('thud');c.cue('clatter');note(state.text);}else c.cue('clean');}else c.cue('clean');
        advance();
      }

      // ---------- fingers and swing ----------
      function fingers(id){
        if(busy||over||step().id!=='fingers')return;
        const before=state.at;state=practiceThuribleFingers(state,id);
        if(state.at!==before){advance();return;}
        // The wrong grip shows at once what is wrong with it.
        busy=true;tried.add(id);c.cue('bad');note(state.text,'bad',3.2);hands.right.pose='pinch';sound('chain',id==='tips'?'slack':'clatter');
        S.tween(1500,k=>{const w=Math.sin(Math.min(1,k*1.15)*Math.PI);if(id==='middle')extra.lid=w*.34;else extra.slip=w;extra.tremble=Math.max(extra.tremble,w*.6);},()=>{extra.lid=extra.slip=0;hands.right.pose='open';busy=false;buttons();});
        buttons();
      }
      const LONG=()=>T.lidTop+gap;
      function push(){if(busy||over||swing.hold||Math.abs(swing.a)>.12)return;swing.v=3.9;swing.out=true;swing.peak=0;sound('chain','out');}
      function judge(){
        const a=swing.peak;swing.peak=0;if(busy||over||step().id!=='swing')return;
        state=practiceThuribleSwing(state,a);const at=rim.clone();
        if(state.event==='small'){if(a>.12)note(state.text,'hint',2);return;}
        if(state.event==='wild'){c.cue('clatter');note(state.text);shout('Too far!',at);for(let i=0;i<8;i++)S.bit(at,V(.4+Math.random(),.5+Math.random()*.6,(Math.random()-.5)*.6),{colour:'#ff8a3c',size:.012,life:.7});return;}
        c.cue('clean');shout(state.done?'Three!':state.swings===1?'One':'Two',at,true);c.say('');noteLeft=0;
        if(state.done){c.progress(PRACTICE_THURIBLE_STEPS.length,PRACTICE_THURIBLE_STEPS.length);advance();}else tell();
      }

      place(0);setup();let puffAt=0,caught=0;
      return {
        down(x,y){
          if(busy||over)return true;
          const s=step(),p=planePoint(x,y);
          if(s.id==='swing'){swing.hold={x,from:swing.a};swing.peak=0;return true;}
          if(s.id==='fingers')return true;
          if(holds(s)){drag={x,y};return true;}
          let best=null,least=74;
          for(const h of Object.values(hands)){if(!freeHand(h))continue;const off=Math.min(offScreen(h.at,x,y),offScreen(h.palm||h.at,x,y));if(off<least){least=off;best=h;}}
          const id=hotAt(p)||partNear(p);
          if(id&&(!best||least>34)){tapPart(id,p.y-rim.y-T.lidTop);drag={x,y};return true;}
          if(best){drag={x,y,hand:best,off:best.at.clone().sub(p)};best.on=null;best.fly=null;best.pose='open';best.want.copy(best.at);c.cue('tick');names();}
          return true;
        },
        move(x,y){
          if(busy||over)return;
          if(swing.hold){swing.hold.now=x;return;}
          if(!drag)return;
          if(drag.hand){drag.now=[x,y];return;}
          const a=planePoint(x,drag.y),b=planePoint(x,y);shift(b.y-a.y);drag.x=x;drag.y=y;
        },
        up(){
          if(swing.hold){swing.hold=null;if(swing.peak)judge();return;}
          const d=drag;drag=null;if(!d?.hand||busy||over)return;
          const h=d.hand,id=partNear(h.at);
          if(!id){home(h);names();return;}
          if(id==='chains'&&step().id==='near')near(h);else touch(h,id);
        },
        cancel(){swing.hold=null;swing.peak=0;if(drag?.hand)home(drag.hand);drag=null;},
        hover(x,y){if(busy||over)return '';if(holds(step())||step().id==='swing')return 'grab';const p=planePoint(x,y);return partNear(p)||Object.values(hands).some(h=>freeHand(h)&&offScreen(h.at,x,y)<60)?'pointer':'';},
        key(k,down){if(k!=='ArrowUp'&&k!=='ArrowDown'||!step().move)return false;nudge(down?(k==='ArrowUp'?1:-1):0);return true;},keyUp:true,
        hints(){tell();names();},
        leave(){press=0;swing.hold=null;swing.peak=0;if(drag?.hand)home(drag.hand);drag=null;},
        update(dt){
          const s=step(),f=S.free,ease=r=>1-Math.exp(-dt*r);
          if(noteLeft>0&&(noteLeft-=dt)<=0&&!over)c.say('');
          if(popLeft>0&&(popLeft-=dt)<=0)pop.mark('show',false);
          // ---------- the thurible ----------
          if(press&&holds(s)){shift(press*dt*(s.id==='height'?.16:s.part==='pull'?.2:.42));}
          if(s.id==='height'&&!busy){
            // Arms that hold something up sink slowly.
            if(hands.right.on==='chains'&&!press)goal.y-=state.tire*dt;
            const before=state,asked=hands.right.on==='chains';
            if(asked&&Math.abs(priest.root.position.x-.34)<.02)state=practiceThuribleHold(state,rim.y,dt);
            if(state.event==='incense'){grains.visible=true;const at=along(0);S.burst(at,'#f0d592',5);c.cue('hiss');for(let i=0;i<9;i++)S.bit(at,V((Math.random()-.5)*.16,.2+Math.random()*.25,.05),{colour:'#f4f1ea',life:1.5,size:.01,grow:.06,fall:-.06,opacity:.22});}
            if(state.event==='spilled'){c.cue('bad');note(state.text);shout('Oh!',along(.1));for(let i=0;i<9;i++)S.bit(along(.08),V((Math.random()-.5)*.4,.1,.3*Math.random()),{colour:'#f0d592',size:.008,life:.7});}
            if(state.at!==before.at){drag=null;c.cue('ok');advance();}
            else if(asked||state.side!==before.side)tellHeight();
          }
          D.lerp(goal,ease(13));
          const was=lift.at;lift.at+=(lift.to-lift.at)*ease(22);if(Math.abs(lift.to-lift.at)<.002)lift.at=lift.to;
          // How fast the hand lets the lid down, over the last moments.
          lift.v=Math.max(lift.v*Math.exp(-dt*4),(was-lift.at)/Math.max(.001,dt));
          ring.at+=(ring.to-ring.at)*ease(22);if(Math.abs(ring.to-ring.at)<.002)ring.at=ring.to;
          settle();
          swing.k+=(swing.to-swing.k)*ease(5);if(swing.to-swing.k<.002)swing.k=swing.to;
          if(swing.hold){
            const to=swing.hold.now===undefined?swing.a:clamp(swing.hold.from+(planePoint(swing.hold.now,S.size.h/2).x-planePoint(swing.hold.x,S.size.h/2).x)/LONG()*.9,-.3,1.25);
            swing.v=(to-swing.a)*14;swing.a+=swing.v*dt;swing.v=clamp(swing.v,-2,2);swing.peak=Math.max(swing.peak,swing.a);
          }else{
            swing.v-=(Math.sin(swing.a)*30+swing.v*(swing.out?.6:2.6))*dt;swing.a+=swing.v*dt;
            if(swing.out){swing.peak=Math.max(swing.peak,swing.a);if(swing.v<0){swing.out=false;judge();}}
          }
          extra.tremble=Math.max(0,extra.tremble-dt*2);const shiver=Math.sin(S.clock*38)*extra.tremble*.03;swing.a+=swing.k<.5?0:shiver*.2;
          place(dt);if(swing.k<.5){bowl.rotation.z+=shiver;bowl.rotation.y=Math.sin(S.clock*1.3)*.02;}
          posePriest(dt);if(his.here)spoonful();
          // ---------- the hands ----------
          for(const h of Object.values(hands)){
            const out=h.side==='left'?-1:1,idle=planePoint(f.l+(S.size.w-f.l-f.r)*(.5+out*.35),S.size.h-f.b-(S.size.h-f.t-f.b)*.1);
            let rate=9;
            if(drag?.hand===h){
              if(drag.now){h.want.copy(planePoint(...drag.now)).add(drag.off);rate=32;}
            }else if(h.fly){
              const g=h.fly;g.at=Math.min(1,g.at+dt/.42);const e=smooth(g.at),goalAt=g.y!==null?along(T.lidTop+g.y):partAt[g.id](V());
              h.want.lerpVectors(g.from,goalAt,e);h.want.x+=Math.sin(e*Math.PI)*out*.13;rate=60;
              if(g.at>=1){h.at.copy(goalAt);h.fly=null;const mine=drag;if(g.y!==null)near(h);else if(touch(h,g.id)&&holds(step())&&mine&&!mine.hand)drag=mine;}
            }else if(h.on){partAt[h.on](h.want);if(h.on==='disc')h.want.z=0;rate=40;if(swing.k>.5&&h.side==='right')h.want.copy(H);}
            else h.want.copy(idle);
            if(h.hurt>0){h.hurt-=dt;rate=12;h.want.y+=Math.sin(h.hurt*40)*.012;}
            h.at.lerp(h.want,ease(rate));h.root.position.copy(h.at);h.update(dt);
            h.palm=(h.palm||V()).copy(h.at);h.palm.x+=out*.09;h.palm.y-=.02;
          }
          if(drag?.hand&&!busy){
            const h=drag.hand,hot=hotAt(h.at);
            if(hot)touch(h,hot);
            // Close enough to the right part: the hand closes round it, and the same pull goes on moving it.
            else if(h.side===s.hand&&s.id!=='near'&&partNear(h.at)===s.part&&offScreen(partAt[s.part](V()),...onScreen(h.at))<26&&drag.now){
              const [x,y]=drag.now;if(touch(h,s.part)&&holds(step()))drag={x,y};
            }else if(state.at===0&&h.side==='right'&&partNear(h.at)==='chains'&&Math.abs(h.at.x-rim.x)<.03&&Math.abs(h.at.y-partAt.chains(V()).y)<.05)touch(h,'chains');
          }
          // ---------- what the player is shown ----------
          let danger=0;for(const h of Object.values(hands))if(drag?.hand===h||h.hurt>0){const d=Math.hypot(h.at.x-rim.x,h.at.y-rim.y-.03);danger=Math.max(danger,clamp((.27-d)/.1,0,1));}
          halo.material.opacity+=(danger*.34-halo.material.opacity)*ease(12);halo.visible=halo.material.opacity>.01;halo.scale.set(.15,.17+lift.at*.07,.15).multiplyScalar(1+Math.sin(S.clock*9)*.03);halo.position.y=.02+lift.at*.06;
          if(busy!==caught){caught=busy;names();}
          const need=c.hints&&!busy&&!over&&s.hand&&!holds(s)?state.at===0&&state.ahead?'disc':s.part:'';
          markMat.opacity+=((need?.95:0)-markMat.opacity)*ease(10);mark.visible=markMat.opacity>.02;
          if(need){const q=need==='chains'&&s.id==='near'?along(T.lidTop+.1):partAt[need](V());if(wanted!==need+s.id){wanted=need+s.id;if(markMat.opacity<.1)mark.position.copy(q);}mark.position.lerp(q,ease(14));}
          mark.scale.setScalar(1+Math.sin(S.clock*5)*.13);mark.quaternion.copy(S.cam.quaternion);
          const showLevel=s.id==='height'&&c.hints&&!busy,good=!state.side;
          levelMat.opacity+=((showLevel?.95:0)-levelMat.opacity)*ease(9);for(const m of bands)m.opacity=levelMat.opacity*.3;level.visible=levelMat.opacity>.02;
          level.position.set(D.x,practiceThuribleHeight(state),0);for(const m of [levelMat,...bands])m.color.copy(S.tint(good?'#5fe39a':BLUE));
          for(const [id,t] of Object.entries(tags)){
            const q=id==='chains'&&state.at<2?along(.42):partAt[id](V()),edge=id==='lid'?.085:id==='bowl'?.1:id==='chains'?.03:.022,side=SIDE[id];
            const reach=side*(state.at<2?.235:.2);t.at.set(q.x+reach,q.y+(state.at<2&&id==='pull'?.02:0),0);
            t.line.visible=t.on;const a=q.x+side*edge,b=t.at.x-side*.03;t.line.position.set((a+b)/2,q.y,.0);t.line.scale.x=Math.max(.001,Math.abs(b-a));
          }
          // ---------- fire and smoke ----------
          const breath=.8+.2*Math.sin(S.clock*2.3);fire.color.copy(S.tint('#ff7a2a')).multiplyScalar(breath);warm.intensity=(.35+lift.at*.5)*breath;
          coals.forEach((g,i)=>g.userData.heat(1.02,S.clock+i));
          if(S.clock-puffAt>(grains.visible?.11:.3)){puffAt=S.clock;S.bit(along(lidTop()*.75+.02),V((Math.random()-.5)*.05,.24+Math.random()*.1,-.05),{colour:'#e9edf2',life:1.6,size:.006,grow:.036,fall:-.03,opacity:grains.visible?.2:.12});}
        }
      };
    }
  };
  return {MG30:handling};
})());
