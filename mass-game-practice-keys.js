'use strict';
// MG26 Open the church: a bunch of keys in the hand and the doors it opens, one straight walk from the gate through the
// sacristy and the church to the big doors, and a bonus door outside. Which keys there are, what a lock tells and the
// score live in mass-game-logic.js; here are the keys, the locks, the bolts and the bars that move.
Object.assign(PracticeGames,(()=>{
  const {bake}=PracticeGames.tools,TAU=Math.PI*2,AMBER='#ff9d1e';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,k)=>a+(b-a)*k,smooth=k=>{k=clamp(k,0,1);return k*k*(3-2*k);};
  const sound=(name,...args)=>{if(typeof GameAudio!=='undefined')try{GameAudio[name](...args);}catch{}};
  const METAL={brass:['#e0ad3c','gold'],steel:['#cdd5da','silver'],iron:['#383538','matt']};
  const COLOUR={red:'#d0352b',blue:'#2b67c4',green:'#2c8a4b',yellow:'#efb91f'};
  const WOOD='#80512f',DARK='#5a3820',PLASTER='#efe6d2',STONE='#c9b792',IRON='#3a383b';
  // Where everything stands on the way: the gate at 0, the sacristy door, the big doors and the small one outside.
  const DOOR=-9,FRONT=-23,HUT=-33,RING=.05,REACH=.155;
  let level=1;

  // ---------- shapes that a key and its lock share ----------
  function outline(name,r){
    const s=new THREE.Shape(),line=list=>list.forEach(([x,y],i)=>i?s.lineTo(x*r,y*r):s.moveTo(x*r,y*r));
    if(name==='square')line([[-.86,-.86],[.86,-.86],[.86,.86],[-.86,.86]]);
    else if(name==='diamond')line([[0,-1.2],[.95,0],[0,1.2],[-.95,0]]);
    else if(name==='triangle')line([[-1.05,-.75],[1.05,-.75],[0,1.1]]);
    else if(name==='star')line(Array.from({length:10},(_,i)=>{const q=i%2?.5:1.2,a=i*Math.PI/5;return [Math.sin(a)*q,Math.cos(a)*q];}));
    else if(name==='clover')line(Array.from({length:48},(_,i)=>{const a=i/48*TAU,q=.86+.34*Math.cos(3*a);return [Math.sin(a)*q,Math.cos(a)*q];}));
    else if(name==='heart')line(Array.from({length:40},(_,i)=>{const a=i/40*TAU;return [Math.pow(Math.sin(a),3)*1.12,(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))/14];}));
    else s.absarc(0,0,r,0,TAU,false);
    return s;
  }
  function plate(S,parent,shape,depth,material,x=0,y=0,z=0,hole=0,bevel=0){
    if(hole){const h=new THREE.Path();h.absarc(0,0,hole,0,TAU,true);shape.holes.push(h);}
    const m=S.part(parent,new THREE.ExtrudeGeometry(shape,{depth,curveSegments:24,bevelEnabled:!!bevel,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2}),material,x,y,z);
    m.castShadow=false;return m;
  }
  const metal=(S,name)=>S.mat(...METAL[name]);
  // A key: the ring goes through its head at the origin, and it points down. About as long as a real church key.
  function keyModel(S,k){
    const g=S.group();
    if(k.kind==='old'){
      const m=metal(S,k.metal);
      plate(S,g,outline(k.head,.025),.005,m,0,0,-.0025,k.head==='round'?.0165:.0095,.0012);
      const shaft=S.tube(g,.0052,.0052,.127,m,0,-.0865,0);S.tube(g,.0088,.0088,.006,m,0,-.031,0);S.tube(g,.0076,.0076,.004,m,0,-.04,0);
      // The bit: as many teeth as there are studs on the lock.
      S.box(g,.01,.05,.0045,m,.009,-.122,0);
      const h=.05/(k.teeth*2-1);for(let i=0;i<k.teeth;i++)S.box(g,.021,h,.0045,m,.022,-.147+h/2+i*h*2,0);
      shaft.castShadow=false;
    }else{
      const steel=S.mat('#cdd5da','silver'),cap=new THREE.Shape();
      cap.moveTo(-.017,-.034);cap.quadraticCurveTo(-.026,-.016,-.017,.006);cap.quadraticCurveTo(0,.017,.017,.006);cap.quadraticCurveTo(.026,-.016,.017,-.034);
      plate(S,g,cap,.006,S.mat(COLOUR[k.colour]),0,0,-.003,.0048,.001);
      plate(S,g,outline(k.sign,.0098),.0012,S.mat('#ffffff'),0,-.0185,.004);
      const blade=new THREE.Shape(),teeth=[.0042,.001,.0035,0,.0042,.0015,.003];blade.moveTo(-.005,-.034);blade.lineTo(.005,-.034);
      teeth.forEach((t,i)=>blade.lineTo(.0012+t,-.044-i*.006));blade.lineTo(0,-.092);blade.lineTo(-.005,-.087);
      plate(S,g,blade,.0022,steel,0,0,-.0011);
    }
    return g;
  }
  // The face of a lock. Everything on it is a sign of its key.
  function lockModel(S,parent,l,x,y,z,size=1){
    const g=S.group(parent,x,y,z),black=S.mat('#0d0b0b');g.scale.setScalar(size);
    const barrel=S.group(g);
    if(l.kind==='old'){
      const back=new THREE.Shape();back.moveTo(-.062,-.12);back.lineTo(.062,-.12);back.lineTo(.062,.1);back.quadraticCurveTo(.05,.15,0,.155);back.quadraticCurveTo(-.05,.15,-.062,.1);
      const m=metal(S,l.metal),dark=l.metal==='iron',sign=S.mat(dark?'#d8d3c8':'#2c2320');
      plate(S,g,back,.006,m,0,0,0,0,.002);
      for(const [a,b] of [[-.049,-.107],[.049,-.107]])S.ball(g,.006,sign,a,b,.008);
      plate(S,g,outline(l.head,.031),.003,sign,0,.092,.008,l.head==='round'?.02:.0115);
      for(let i=0;i<l.teeth;i++)S.ball(g,.0088,sign,(i-(l.teeth-1)/2)*.026,-.077,.009);
      S.tube(barrel,.024,.026,.006,m,0,0,.01,Math.PI/2);
      S.tube(barrel,.0105,.0105,.002,black,0,.004,.0135,Math.PI/2);S.box(barrel,.0085,.03,.002,black,0,-.013,.0135);
    }else{
      S.tube(g,.05,.052,.008,S.mat(COLOUR[l.colour]),0,0,.004,Math.PI/2);S.tube(g,.031,.033,.012,S.mat('#cdd5da','silver'),0,0,.006,Math.PI/2);
      S.tube(g,.032,.034,.008,S.mat(COLOUR[l.colour]),0,.083,.004,Math.PI/2);plate(S,g,outline(l.sign,.0165),.002,S.mat('#ffffff'),0,.083,.0085);
      S.tube(barrel,.019,.019,.004,S.mat('#aab2b8','silver'),0,0,.0135,Math.PI/2);S.box(barrel,.0045,.024,.002,black,0,-.002,.0158);
    }
    return {g,barrel,l,size,at:()=>g.getWorldPosition(S.V())};
  }

  // ---------- the place ----------
  // A wall with an opening in it.
  function wall(S,g,z,w,h,gap,high,m,deep=.3){
    const s=new THREE.Shape(),a=w/2,b=gap/2;s.moveTo(-a,0);for(const [x,y] of [[-b,0],[-b,high],[b,high],[b,0],[a,0],[a,h],[-a,h]])s.lineTo(x,y);
    S.part(g,new THREE.ExtrudeGeometry(s,{depth:deep,bevelEnabled:false}),m,0,0,z-deep/2);
  }
  function planks(S,g,w,h,x,n,face){
    S.box(g,w,h,.06,S.mat(WOOD,'wood'),x,h/2,0);
    for(let i=1;i<n;i++)S.box(g,.012,h-.04,.004,S.mat(DARK,'wood'),x-w/2+w*i/n,h/2,face*.031);
  }
  function build(S,R){
    const world={},yard=world.yard=S.group(),house=world.house=S.group(),nave=world.nave=S.group(),front=world.front=S.group();
    const night=R.powerCut,flat=(g,w,d,colour,x,z,y=0)=>S.box(g,w,.02,d,S.mat(colour,'stone'),x,y-.01,z);
    // ---- outside: the wall, the gate, the path and the back of the church ----
    {
      const g=S.group(yard);flat(g,40,30,'#8fae6c',0,-6,-.012);flat(g,3.4,22,'#c4b79d',0,-1,0);
      for(const s of [-1,1]){
        S.box(g,9,1.9,.24,S.mat(PLASTER,'stone'),s*6.4,.95,0);S.box(g,9.1,.1,.34,S.mat(STONE,'stone'),s*6.4,1.94,0);
        S.box(g,.42,2.2,.42,S.mat(PLASTER,'stone'),s*1.92,1.1,0);S.box(g,.54,.1,.54,S.mat(STONE,'stone'),s*1.92,2.24,0);
      }
      for(const [x,z,k] of [[-4.6,-5,1],[5,-6.5,1.25],[-6.2,-7.4,1.2]]){
        S.tube(g,.12,.17,1.5*k,S.mat('#6b4a30','wood'),x,.75*k,z);for(const [a,b,r] of [[0,2.1,.85],[-.5,1.75,.6],[.5,1.8,.62]])S.ball(g,r*k,S.mat('#4f7d45'),x+a*k,b*k,z);
      }
      // The hall, with its garage.
      S.box(g,3.4,2.5,2.5,S.mat('#e3d3b4','stone'),3.9,1.25,-4.4);S.box(g,3.7,.14,2.8,S.mat('#9a4b34'),3.9,2.55,-4.4);
      S.box(g,1.75,1.75,.05,S.mat('#2d2a27'),3.35,.9,-3.14);bake(S,g);
      world.garage=S.group(yard,3.35,1.78,-3.1);for(let i=0;i<6;i++)S.box(world.garage,1.75,.28,.04,S.mat(i%2?'#dfe3e4':'#cfd5d7'),0,-.15-i*.29,0);
      // The gate slides behind the wall.
      const gate=world.gate=S.group(yard,0,0,-.3),bar=S.mat('#2f4a42');
      for(const y of [.14,1.62])S.box(gate,3.7,.09,.06,bar,0,y,0);for(let i=0;i<19;i++)S.box(gate,.04,1.5,.04,bar,-1.8+i*.2,.88,0);
      S.box(gate,.13,.5,.05,bar,0,.95,.02);S.box(gate,.42,.12,.05,bar,0,1.03,.02);bake(S,gate);
      const box=S.group(yard,1.18,0,.2);S.box(box,.5,.62,.34,S.mat('#e8ecee'),0,.31,0);S.box(box,.54,.05,.38,S.mat('#8c979d'),0,.645,0);
      world.motor=box;world.led=S.ownMat({color:'#5a2a20'});S.ball(box,.035,world.led,.18,.7,0);
      const lamp=S.group(yard,-1.92,2.29,0);S.tube(lamp,.05,.07,.1,S.mat(IRON),0,.05,0);world.lamp=S.ownMat({color:'#f5f0e2'});S.ball(lamp,.13,world.lamp,0,.21,0);
    }
    // ---- the back wall of the church, with the sacristy door ----
    {
      const g=S.group(house);wall(S,g,DOOR-.15,9.4,3.1,1,2.12,S.mat(PLASTER,'stone'));
      const gable=new THREE.Shape();gable.moveTo(-5,0);gable.lineTo(5,0);gable.lineTo(0,1.75);S.part(g,new THREE.ExtrudeGeometry(gable,{depth:.3,bevelEnabled:false}),S.mat(PLASTER,'stone'),0,3.1,DOOR-.3);
      for(const s of [-1,1])S.box(g,5.5,.12,.7,S.mat('#9a4b34'),s*2.55,4.02,DOOR-.1,0,0,s*-.337);
      S.box(g,.1,.95,.1,S.mat('#6a5836'),0,5.3,DOOR-.1);S.box(g,.56,.1,.1,S.mat('#6a5836'),0,5.42,DOOR-.1);
      for(const s of [-1,1])S.box(g,.12,2.18,.36,S.mat(STONE,'stone'),s*.55,1.09,DOOR-.13);S.box(g,1.24,.14,.36,S.mat(STONE,'stone'),0,2.2,DOOR-.13);
      S.box(g,1.5,.08,.6,S.mat(STONE,'stone'),0,.03,DOOR+.3);
      for(const s of [-1,1]){S.box(g,.85,1.35,.06,S.mat(STONE,'stone'),s*2.7,1.9,DOOR+.02);S.box(g,.65,1.15,.05,S.mat('#4d6f86','glass'),s*2.7,1.9,DOOR+.05);}
      bake(S,g).traverse(o=>{o.castShadow=false;});
      const d=world.sacristy=S.group(house,-.5,0,DOOR-.03);planks(S,d,.98,2.1,.5,5,1);for(const y of [.35,1.75])S.box(d,.7,.06,.02,S.mat(IRON),.38,y,.035);
      world.locks={sacristy:lockModel(S,d,R.locks.sacristy,.78,1.1,.034)};
      const handle=world.handle=S.group(d,.78,1.33,.05);S.tube(handle,.02,.024,.05,metal(S,'steel'),0,0,0,Math.PI/2);S.tube(handle,.011,.012,.17,metal(S,'steel'),-.08,0,.03,0,0,Math.PI/2);
    }
    // ---- the inside of the church, seen from the sacristy towards the big doors ----
    {
      const g=S.group(nave),mid=(DOOR+FRONT)/2,long=DOOR-FRONT;flat(g,9,long,'#cdbfa6',0,mid,0);flat(g,1.5,long,'#a5322c',0,mid,.008);
      for(const s of [-1,1])S.box(g,.3,5,long,S.mat(PLASTER,'stone'),s*4.6,2.5,mid);
      S.box(g,9.4,.2,long,S.mat('#a88560','wood'),0,5,mid);for(let i=0;i<5;i++)S.box(g,9.2,.22,.2,S.mat(DARK,'wood'),0,4.82,DOOR-1.8-i*2.7);
      for(let i=0;i<6;i++)for(const s of [-1,1]){
        const z=DOOR-3.6-i*1.45;S.box(g,2.9,.07,.42,S.mat(WOOD,'wood'),s*2.45,.46,z);S.box(g,2.9,.55,.06,S.mat(WOOD,'wood'),s*2.45,.68,z-.24);S.box(g,.08,.92,.52,S.mat(DARK,'wood'),s*1,.46,z-.03);
      }
      wall(S,g,FRONT-.15,9.4,5,2.1,2.75,S.mat(PLASTER,'stone'));
      for(const s of [-1,1])S.box(g,.16,2.85,.2,S.mat(STONE,'stone'),s*1.13,1.42,FRONT+.02);S.box(g,2.42,.18,.2,S.mat(STONE,'stone'),0,2.84,FRONT+.02);
      bake(S,g).traverse(o=>{o.castShadow=false;});
      world.panes=S.ownMat({color:night?'#26304a':'#9fc6d8'});
      for(const s of [-1,1])for(let i=0;i<3;i++)S.box(nave,.04,1.9,.9,world.panes,s*4.44,2.7,DOOR-3-i*4);
      for(const s of [-1,1])S.box(nave,.8,1.3,.04,world.panes,s*2.7,3,FRONT+.02);
      world.leaves=[-1,1].map(s=>{
        const d=S.group(nave,s*1.05,0,FRONT-.02);planks(S,d,1.045,2.72,-s*.523,5,1);
        for(const y of [.42,2.3])S.box(d,.8,.09,.02,S.mat(IRON),-s*.42,y,.035);for(const y of [.42,2.3])for(let i=0;i<4;i++)S.ball(d,.016,S.mat('#55524f'),-s*(.12+i*.2),y,.045);
        return d;
      });
      world.locks.church=lockModel(S,world.leaves[1],R.locks.church,-.86,1.1,.034,1.1);
      const pull=S.ring(world.leaves[1],.065,.011,S.mat(IRON),-.86,1.62,.05);pull.scale.y=1.15;const pull2=S.ring(world.leaves[0],.065,.011,S.mat(IRON),.86,1.62,.05);pull2.scale.y=1.15;
      // Bolts. `line`: which way it opens. The handle first swings out, then the bolt slides.
      const BOLTS={top:{name:'top bolt',x:.72,y:2.36,line:[0,-1],turn:[1,0]},foot:{name:'foot bolt',x:.72,y:.36,line:[0,1],turn:[1,0]},middle:{name:'big deadbolt',x:.8,y:1.88,line:[-1,0],turn:[0,1]}};
      world.bolts=R.bolts.map(id=>{
        const b=BOLTS[id],g=S.group(world.leaves[0],b.x,b.y,.045),steel=S.mat('#b9c1c6','silver'),iron=S.mat(IRON);
        const lie=S.group(g);lie.rotation.z=Math.atan2(-b.line[1],-b.line[0]);// its own +x is the way it shuts
        S.box(lie,.3,.09,.012,iron,-.06,0,-.006);const slide=S.group(lie);S.tube(slide,.017,.017,.46,steel,.05,0,.022,0,0,Math.PI/2);
        for(const x of [-.14,.03])S.box(lie,.035,.075,.05,iron,x,0,.018);
        const grip=S.group(slide,-.055,0,.022),sign=id==='middle'?-1:id==='top'?-1:1;S.tube(grip,.011,.011,.1,steel,0,0,.05,Math.PI/2);S.ball(grip,.024,steel,0,0,.105);
        const o={id,...b,g,turned:0,slid:0,open:false,at:()=>g.getWorldPosition(S.V())};
        o.draw=()=>{slide.position.x=-.2*o.slid;grip.rotation.x=sign*mix(1.15,0,o.turned);};
        // Where it goes into the lintel, the floor or the other door.
        if(id==='middle')S.box(world.leaves[1],.05,.1,.06,iron,-.97,b.y,.055);else S.box(nave,.1,.05,.09,iron,-1.05+b.x,id==='top'?2.71:.02,FRONT+.03);
        o.draw();return o;
      });
      // The bars lie in brackets on the wall on both sides and hold the doors shut.
      world.bars=(R.bars>1?[1.1,2.05]:[1.1]).map((y,i)=>{
        for(const s of [-1,1]){const iron=S.mat(IRON);S.box(nave,.1,.05,.17,iron,s*1.27,y-.095,FRONT+.15);S.box(nave,.1,.21,.03,iron,s*1.27,y-.02,FRONT+.235);S.box(nave,.1,.26,.03,iron,s*1.27,y-.04,FRONT+.065);}
        const g=S.group(nave,0,y,FRONT+.15);S.box(g,2.84,.14,.1,S.mat('#a8733f','wood'));for(const x of [-1.1,1.1])S.box(g,.05,.15,.11,S.mat(IRON),x,0,0);
        return {id:'bar'+i,name:R.bars>1?(i?'upper bar':'lower bar'):'heavy bar',y,g,ends:[0,0],goal:[0,0],open:false,at:()=>S.V(0,y,FRONT+.22)};
      });
    }
    // ---- in front of the church: people who wait, and the small building ----
    {
      const g=S.group(front);flat(g,30,16,'#d2c5aa',0,FRONT-8,0);flat(g,60,10,'#8fae6c',0,FRONT-20,-.01);
      for(const [x,z,k] of [[-5,-30,1.2],[5.4,-31,1.35],[-7,-35,1.6],[7.4,-36,1.5]]){S.tube(g,.12,.18,1.5*k,S.mat('#6b4a30','wood'),x,.75*k,z);for(const [a,b,r] of [[0,2.1,.9],[-.5,1.7,.6],[.5,1.8,.62]])S.ball(g,r*k,S.mat('#4f7d45'),x+a*k,b*k,z);}
      wall(S,g,HUT-.1,2.6,2.6,.92,2.05,S.mat('#f3ead6','stone'),.2);for(const s of [-1,1])S.box(g,.2,2.6,2,S.mat('#f3ead6','stone'),s*1.2,1.3,HUT-1.1);
      S.box(g,2.6,2.6,.2,S.mat('#dfe9ea','stone'),0,1.3,HUT-2);S.box(g,3,.14,2.6,S.mat('#9a4b34'),0,2.66,HUT-1);
      const white=S.mat('#fbfbf8');S.box(g,.42,.5,.2,white,.42,.75,HUT-1.8);S.tube(g,.2,.13,.38,white,.42,.2,HUT-1.5);S.tube(g,.22,.22,.04,S.mat('#e8e8e2'),.42,.41,HUT-1.5);
      S.tube(g,.06,.06,.11,white,-.2,.85,HUT-1.86,0,0,Math.PI/2);bake(S,g);
      const d=world.toilet=S.group(front,-.45,0,HUT-.03);S.box(d,.9,2.03,.05,S.mat('#4a86a8'),.45,1.015,0);
      const words=S.picture(256,96,(c,w,h)=>{c.fillStyle='#fffaf0';c.fillRect(0,0,w,h);c.strokeStyle='#23495c';c.lineWidth=8;c.strokeRect(6,6,w-12,h-12);c.fillStyle='#23495c';c.font='bold 54px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('TOILET',w/2,h/2+3);});
      S.part(d,new THREE.PlaneGeometry(.46,.172),S.ownMat({map:words}),.45,1.6,.03);
      world.locks.toilet=lockModel(S,d,R.locks.toilet,.77,1.08,.026,.9);
      world.free=S.ownMat({color:'#2f8a50'});S.tube(d,.018,.018,.012,world.free,.77,.93,.03,Math.PI/2);
    }
    return world;
  }

  const game={
    near:true,hints:true,
    how:['Swipe the bunch to turn it. Find the key that looks like the lock, and drag it to the keyhole.','Turn the key round with your finger. Then swing out the bolts, slide them, and lift the heavy bars.','Every level brings more keys, and more that look alike.'],
    note:'An old lock shows the metal, the head and the number of teeth of its key. A small lock shows a colour and a sign.',
    start(c){
      const S=c.S,V=S.V,R=practiceKeysRound(level,c.seed),W=build(S,R),hints=()=>c.hints!==false,box=document.getElementById('practiceTask');
      const lights=S.scene.userData.lights,torch=new THREE.PointLight(S.tint('#ffe6b0'),0,9,1.4);S.scene.add(torch);
      S.orbit.on=false;
      const play={gate:0,sacristy:0,church:0,rattles:0,inTime:false,seconds:0};
      let stage='',busy=true,press=null,clock=0,quiet=0,ended=false,task=['',''],shown='';
      // ---------- movement that keeps its own time, so that nothing jumps when a phone asks for less motion ----------
      let moves=[];
      const move=(ms,step,done)=>{moves.push({at:0,ms,step,done});step(0);};
      function run(dt){const now=moves;moves=[];for(const m of now){m.at+=dt*1000;const k=Math.min(1,m.at/m.ms);m.step(k);if(k<1)moves.push(m);else m.done?.();if(ended)return;}}
      const turnTo=(o,to,ms,done)=>{const from=o.rotation.y;move(ms,k=>{o.rotation.y=mix(from,to,smooth(k));},done);};

      // ---------- words: one card, right above the buttons ----------
      function ask(text,detail=''){task=[text,detail];shown='';c.task(text,detail);box.dataset.tone='';}
      function tell(text,tone=''){shown=text;c.task(task[0],text||task[1]);box.dataset.tone=text?tone:'';}
      const done=n=>c.progress(n,4);

      // ---------- light ----------
      const DAY={hemi:.72,sun:1.2,sky:'#bfe0f1'},IN={hemi:.5,sun:.35,sky:'#bfe0f1'},NIGHT={hemi:.2,sun:.1,sky:'#2c3b68'},NIGHT_IN={hemi:.12,sun:.04,sky:'#2c3b68'};
      const sky=new THREE.Color(),lit={...(R.powerCut?NIGHT:DAY)};
      function light(to,ms=0){const a={...lit},from=S.tint(a.sky),goal=S.tint(to.sky),set=k=>{lit.hemi=mix(a.hemi,to.hemi,k);lit.sun=mix(a.sun,to.sun,k);lights.hemi.intensity=lit.hemi;lights.sun.intensity=lit.sun;S.scene.background.copy(sky.copy(from).lerp(goal,k));};
        if(ms)move(ms,k=>set(smooth(k)),()=>{lit.sky=to.sky;});else{set(1);lit.sky=to.sky;}}
      const sunAt=z=>{lights.sun.position.set(3.5,7,z+5);lights.sun.target.position.set(0,0,z);};
      light(lit);sunAt(-1);W.nave.visible=W.front.visible=false;

      // ---------- the picture ----------
      const area=()=>({w:S.size.w-S.free.l-S.free.r,h:S.size.h-S.free.t-S.free.b}),wide=()=>{const a=area();return a.w>a.h*1.05;};
      let lens=null,wasWide=null;
      function look(make,ms=1100){lens=make;wasWide=wide();S.view(make(wasWide),ms);}
      const lockLook=l=>side=>{const p=l.at();return side?{at:[p.x+.2,p.y+.015,p.z],dir:[.16,.12,1],w:.86,h:.36}:{at:[p.x,p.y-.165,p.z],dir:[.16,.13,1],w:.4,h:.655};};
      const onScreen=(p,to=V())=>{to.copy(p).project(S.cam);return [(to.x+1)/2*S.size.w,(1-to.y)/2*S.size.h];};

      // ---------- the bunch in the hand ----------
      const keys=R.bunch.map(k=>({k,g:keyModel(S,k),tried:{},spin:Math.sin(k.id*2.4)*.35})),n=keys.length;
      // A small red x on every key that was tried in this lock.
      for(const o of keys){
        const g=o.cross=S.group(o.g,0,o.k.kind==='old'?-.057:-.055,.0095);S.tube(g,.0125,.0125,.0015,S.mat('#ffffff'),0,0,0,Math.PI/2);
        for(const a of [-1,1])S.box(g,.0195,.0045,.0015,S.mat('#c62a1c'),0,0,.0014,0,0,a*Math.PI/4);
        g.traverse(m=>{m.castShadow=false;});g.visible=false;o.mark=0;
      }
      const ring=S.ring(S.scene,RING,.0021,metal(S,'steel'),0,0,0);ring.castShadow=false;
      const fob=S.group();S.tube(fob,.013,.013,.004,S.mat('#d9b04a','gold'),0,-.018,0,Math.PI/2);S.box(fob,.0025,.013,.005,S.mat('#7d5a18'),0,-.018,0);S.box(fob,.009,.0025,.005,S.mat('#7d5a18'),0,-.016,0);
      const K={pos:0,goal:0,held:false,off:[0,0],e:0,want:0,depth:0,turn:0,sway:0,speed:0,show:0,showTo:0,lock:null,key:0,state:'rest'};
      const front=()=>((Math.round(K.goal)%n)+n)%n,away=i=>{let d=i-K.pos;d-=Math.round(d/n)*n;return d;};
      const hand={at:V(),s:1,px:1000,x:0,y:0};
      const spare=V(),spare2=V(),qa=new THREE.Quaternion(),qb=new THREE.Quaternion(),turnZ=new THREE.Quaternion(),X=V(1,0,0),Z=V(0,0,1),right=V(),up=V(),ahead=V();
      function hold(){
        const a=area(),side=wide();
        hand.px=side?Math.min(a.w/.86,a.h/.36):Math.min(a.w/.4,a.h/.655);
        const fy=(side?1-.225*hand.px/a.h:1-.222*hand.px/a.h)+(1-smooth(K.show))*1.1,fx=side?.73:.5;
        const p=S.inFront(fx,fy,hand.px,.5);hand.at.copy(p.at);hand.s=p.scale;hand.x=S.free.l+a.w*fx;hand.y=S.free.t+a.h*fy;
      }
      // From the hand (e 0) to the lock (e 1): the key turns to point at the keyhole, and the rest of the bunch hangs from it.
      const angle=d=>1.95*Math.tanh(Math.abs(d)*.27)*Math.sign(d);
      function drawKeys(){
        const vis=K.show>.002;ring.visible=fob.visible=vis;for(const o of keys)o.g.visible=vis;
        if(!vis)return;
        const cam=S.cam.quaternion,e=smooth(K.e),s=hand.s,L=K.lock;
        right.set(1,0,0).applyQuaternion(cam);up.set(0,1,0).applyQuaternion(cam);ahead.set(0,0,-1).applyQuaternion(cam);
        const inHand=(x,y,z,to)=>to.copy(hand.at).addScaledVector(right,x*s).addScaledVector(up,y*s).addScaledVector(ahead,-z*s);
        const big=L?L.size:1,small=L?.l.kind==='small',reach=small?.094:REACH;
        const hole=L?L.at():V();hole.z+=big*(.016+reach-K.depth*(small?.052:.062));
        const chosen=keys[K.key];
        // The chosen key.
        const from=inHand(K.off[0],-RING+K.off[1],.012,V()),bow=from.lerp(hole,e),size=mix(s*1.12,big,e);
        qa.copy(cam);turnZ.setFromAxisAngle(Z,-Math.PI/2-K.turn*TAU);qb.setFromAxisAngle(X,Math.PI/2);qb.premultiply(turnZ);
        const spin=e>0?qa.clone().slerp(qb,e):qa.clone();
        // The middle of the ring: above the key in the hand, below it in the lock.
        const swing=mix(Math.PI/2,-Math.PI/2+K.sway,e),mid=V().copy(bow).addScaledVector(right,Math.cos(swing)*RING*size*(1-e*.0)).addScaledVector(up,Math.sin(swing)*RING*size);
        ring.position.copy(mid);ring.quaternion.copy(cam);ring.scale.setScalar(size);
        for(const [i,o] of [...keys.entries(),[-1,{g:fob,spin:.5}]]){
          if(o===chosen&&K.key===i){o.g.position.copy(bow);o.g.quaternion.copy(spin);o.cross.rotation.z=0;o.g.scale.setScalar(size);continue;}
          const d=i<0?n/2:away(i),a0=K.sway*.6*(1-e)+angle(d),a1=(d/n)*1.7+K.sway*.4,a=mix(a0,a1,e),r=RING*size,tilt=mix(a0,a1*.45+K.sway,e);
          const near=mix(1.12,1,Math.min(1,Math.abs(d)));
          o.g.position.copy(mid).addScaledVector(right,Math.sin(a)*r).addScaledVector(up,-Math.cos(a)*r).addScaledVector(ahead,Math.min(6,Math.abs(d))*.007*size-.004*size*(i%2));
          if(o.cross)o.cross.rotation.z=-tilt; // an x at every angle, never a plus
          turnZ.setFromAxisAngle(Z,tilt);o.g.quaternion.copy(cam).multiply(turnZ);
          qb.setFromAxisAngle(spare.set(0,1,0),o.spin*mix(Math.min(1,Math.abs(d)/2),2.2,e));o.g.quaternion.multiply(qb);
          o.g.scale.setScalar(size*mix(near/1.12,1,e));
        }
      }
      function moveKeys(dt){
        const was=K.pos;
        if(K.state==='browse'&&!K.held)K.pos+=(K.goal-K.pos)*(1-Math.exp(-dt*9));
        const v=(K.pos-was)/Math.max(dt,.001);
        K.speed+=(-K.sway*70-K.speed*6-v*1.1)*dt;K.sway=clamp(K.sway+K.speed*dt,-.6,.6);
        K.e+=(K.want-K.e)*(1-Math.exp(-dt*11));if(Math.abs(K.want-K.e)<.0005)K.e=K.want;
        if(K.state==='browse'&&!press){for(const i of [0,1])K.off[i]*=Math.exp(-dt*9);}
        K.show+=(K.showTo-K.show)*(1-Math.exp(-dt*5));
        // The key in front is the one that is held, unless one is on its way to the lock.
        if(K.state==='browse'&&K.e<.02&&!(press&&press.pull)){const i=((Math.round(K.pos)%n)+n)%n;if(i!==K.key){K.key=i;sound('keys',.35);describe();}}
        for(const o of keys){const to=K.lock&&o.tried[K.lock.l.id]?1:0;if(o.mark===to)continue;o.mark+=(to-o.mark)*(1-Math.exp(-dt*9));if(Math.abs(to-o.mark)<.004)o.mark=to;o.cross.visible=o.mark>0;o.cross.scale.setScalar(Math.max(.001,o.mark));}
        if(K.lock)K.lock.barrel.rotation.z=-K.turn*TAU;
      }
      const tag=S.spot(V(),'',null,{kind:'tag',alone:true});tag.mark('off');
      function describe(){
        const k=keys[K.key];keyName=practiceKeysTell(k.k);
        const tried=K.lock&&k.tried[K.lock.l.id];tag.say(keyName);
        const b=[...document.querySelectorAll('#practiceChoices button')].find(b=>b.dataset.id==='try');if(b)b.setAttribute('aria-label','Try this key: '+keyName+(tried?', tried already':''));
      }
      let keyName='';
      const step=d=>{if(K.state!=='browse'||busy)return;started();K.goal=Math.round(K.goal)+d;quiet=0;};

      // ---------- finding the key for a lock ----------
      let opened=null,limit=0,left=0;
      function atLock(L,text,then){
        K.lock=L;opened=then;K.state='browse';K.want=0;K.depth=0;K.turn=0;K.showTo=1;stage='key';press=null;quiet=0;busy=false;
        const l=L.l;ask(text,hints()?wanted(l):'Look closely at the lock, then turn the bunch.');
        c.dock([{text:'\u25C0',aria:'Key before',act:()=>step(-1)},{text:'Try this key',id:'try',kind:'primary',act:()=>attempt()},{text:'\u25B6',aria:'Next key',act:()=>step(1)}],{columns:3});describe();
      }
      const wanted=l=>l.kind==='old'?'Look for: '+practiceKeysTell(l)+'.':'Look for: '+practiceKeysTell(l)+'.';
      function started(){if(limit&&!left&&!play.over){left=limit;}}
      function attempt(){
        if(stage!=='key'||busy||K.state!=='browse')return;
        started();busy=true;press=null;quiet=0;K.goal=Math.round(K.goal);K.pos=K.key+Math.round((K.pos-K.key)/n)*n;K.goal=K.pos;
        const o=keys[K.key],L=K.lock,r=practiceKeysTry(o.k,L.l);K.state='fly';K.want=1;tell('');
        if(L.l.id in play)play[L.l.id]++;
        const back=()=>{K.state='browse';K.want=0;o.tried[L.l.id]=true;describe();busy=false;
          const of=!hints()||play[L.l.id]!==1?'':o.k.of?' This is the key to '+o.k.of+'.':o.k.opens?'':' '+PRACTICE_KEY_MYSTERY;
          tell(r.said+of,'bad');};
        c.later(520,()=>{
          if(!r.in){move(230,k=>{K.depth=.2*Math.sin(Math.PI*k);},()=>{sound('bolt',.5);c.later(200,back);});return;}
          sound('keys');
          move(420,k=>{K.depth=smooth(k);},()=>{
            sound('tick');
            if(!r.opens){move(620,k=>{K.turn=.035*Math.sin(k*Math.PI*4)*(1-k*.4);},()=>{K.turn=0;sound('bolt',.5);move(300,k=>{K.depth=1-smooth(k);},back);});return;}
            turning();
          });
        });
      }
      function turning(){
        const L=K.lock,l=L.l;K.state='turn';stage='turn';busy=false;press=null;quiet=0;K.auto=false;K.aim=0;K.over=false;
        ask('It fits! Turn the key.',hints()?(l.way>0?'Round to the right':'Round to the left')+(l.turns>1?', two whole turns.':l.turns<1?', half a turn.':', one whole turn.'):'Move your finger round the lock.');
        c.dock([{text:'Turn it to the left',act:()=>push(-1)},{text:'Turn it to the right',act:()=>push(1)}],{columns:2});
      }
      function push(way){if(stage!=='turn'||busy||K.auto)return;if(way!==K.lock.l.way){tell('It does not go that way.','hint');sound('tick');return;}K.auto=true;}
      function turnKey(dt){
        const l=K.lock.l;
        if(K.auto)K.aim=Math.min(l.turns,K.aim+dt*.95);
        const was=Math.abs(K.turn);K.turn+=(K.aim*l.way-K.turn)*(1-Math.exp(-dt*14));
        if(Math.floor(Math.abs(K.turn)*4)!==Math.floor(was*4))sound('tick');
        if(Math.abs(K.turn)>=l.turns-.02&&!K.over){
          K.over=true;busy=true;stage='open';press=null;c.dock([]);sound('bolt');ask('Open!');box.dataset.tone='ok';
          const end=K.turn;move(200,k=>{K.turn=mix(end,l.turns*l.way,smooth(k));},()=>c.later(250,()=>{
            // The key comes out again and the bunch goes into the pocket.
            const full=Math.round(K.turn),part=K.turn-full;
            move(480,k=>{K.turn=full+part*(1-smooth(k));K.depth=1-smooth(k);},()=>{K.turn=0;K.want=0;K.showTo=0;K.state='rest';sound('keys');const then=opened;opened=null;c.later(260,then);});
          }));
        }
      }

      // ---------- a thing that is pulled along: a handle, a bolt, a gate, the doors ----------
      // dir: the way of the finger on the screen; set(k) moves the thing; at: where the finger shows the way.
      let pull=null;
      function pulling(p){pull={k:0,goal:0,auto:false,need:p.need||110,...p};stage='pull';busy=false;press=press&&press.keep?press:null;if(press){press.x=press.lx;press.y=press.ly;press.from=0;}quiet=0;
        if(p.ask)ask(p.ask,p.detail||'');if(p.button)c.dock([{text:p.button,kind:p.plain?'':'primary',act:()=>{if(pull&&!busy){pull.auto=true;tell('');}}},...(p.more||[])],{columns:1});}
      function movePull(dt){
        const p=pull;if(!p)return;
        if(p.auto)p.goal=Math.min(1,p.goal+dt*(p.pace||1.5));
        const was=p.k;p.k+=(p.goal-p.k)*(1-Math.exp(-dt*(p.heavy||12)));
        if(Math.abs(p.k-was)>1e-5)p.set(p.k);
        if(p.goal>=1&&p.k>.985){p.k=1;p.set(1);pull=null;stage='';c.dock([]);p.done();}
      }

      // ---------- 1: the gate ----------
      const remote=S.group(),remoteKeys=[];let remoteShow=0,remoteTo=0,signal=0;
      if(!R.powerCut){
        const face=new THREE.Shape(),w=.034,h=.062,r=.016;face.moveTo(-w+r,-h);face.lineTo(w-r,-h);face.quadraticCurveTo(w,-h,w,-h+r);face.lineTo(w,h-r);face.quadraticCurveTo(w,h,w-r,h);face.lineTo(-w+r,h);face.quadraticCurveTo(-w,h,-w,h-r);face.lineTo(-w,-h+r);face.quadraticCurveTo(-w,-h,-w+r,-h);
        plate(S,remote,face,.012,S.mat('#2b2f36'),0,0,-.006,0,.002);S.ring(remote,.011,.002,metal(S,'steel'),0,.072,0);
        W.dot=S.ownMat({color:'#6b2a22'});S.ball(remote,.0032,W.dot,0,.05,.008);
        R.remote.forEach((b,i)=>{
          const g=S.group(remote,i%2?.0155:-.0155,i<2?.022:-.018,.008);S.tube(g,.0128,.0136,.006,S.mat(COLOUR[b.colour]),0,0,.002,Math.PI/2);plate(S,g,outline(b.sign,.006),.0012,S.mat('#ffffff'),0,0,.0052);
          S.tap(g,()=>signalSent(i));remoteKeys.push(g);S.spot(g,b.colour+', '+b.sign,()=>signalSent(i),{kind:'grip'});
        });
        const b=R.remote.find(b=>b.does==='gate'),s=S.group(W.motor,0,.33,.175);S.tube(s,.17,.17,.012,S.mat(COLOUR[b.colour]),0,0,0,Math.PI/2);plate(S,s,outline(b.sign,.083),.008,S.mat('#ffffff'),0,0,.007);
      }else{
        const chain=S.group(W.yard,1.55,.98,-.18);W.padlock=chain;
        for(let i=0;i<9;i++){const a=i/9*TAU;S.ring(chain,.034,.009,S.mat('#aeb6bb','silver'),Math.cos(a)*.17,Math.sin(a)*.13+.13,.02*(i%2),0,i%2?1.2:0,a);}
        const lockBody=S.group(chain,0,-.12,.09);W.shackle=S.group(lockBody,0,.12,0);const u=S.part(W.shackle,new THREE.TorusGeometry(.055,.012,10,20,Math.PI),S.mat('#cdd5da','silver'),0,.03,0);for(const x of [-.055,.055])S.tube(W.shackle,.012,.012,.07,S.mat('#cdd5da','silver'),x,0,0);u.castShadow=false;
        S.box(lockBody,.17,.26,.06,S.mat('#c79a35','gold'),0,.015,0);W.locks.gate=lockModel(S,lockBody,R.locks.gate,0,-.03,.031,1);
      }
      function gateStage(){
        look(()=>({at:[0,1.3,0],dir:[0,.06,1],w:3.5,h:4.6,d:.2}),1);
        if(!R.powerCut){
          stage='remote';busy=false;remoteTo=1;
          ask('Open the gate with the remote.',hints()?'Look for the same colour and sign on the motor of the gate.':'Which button is it?');
          c.dock(R.remote.map((b,i)=>({text:'',aria:'Press the '+b.colour+' button with the '+b.sign,picture:signPicture(b),act:()=>signalSent(i)})),{columns:4});
          return;
        }
        torch.intensity=1.7;ask('Load-shedding! The gate has no power.','Take the torch, and open it by hand.');busy=true;
        c.later(2600,()=>{look(lockLook(W.locks.gate),1500);c.later(900,()=>atLock(W.locks.gate,'Find the key for the padlock.',()=>{
          const s=W.shackle;move(300,k=>{s.position.y=.12+.05*smooth(k);s.rotation.y=.9*smooth(k);},()=>{
            sound('keys');const p=W.padlock,y=p.position.y;move(650,k=>{p.position.y=y-.93*k*k;p.rotation.z=-.7*smooth(k);},()=>{sound('bolt',.6);
              look(()=>({at:[0,1.3,0],dir:[0,.06,1],w:3.5,h:4.6,d:.2}),1000);
              pulling({ask:'Push the gate open.',detail:hints()?'Drag it to the left. It is heavy.':'',button:'Push the gate',dir:[-1,0],need:170,heavy:4,pace:.9,at:()=>[V(1,1.1,.1),V(-.6,1.1,.1)],set:k=>{W.gate.position.x=-3.75*k;},done:walkIn});sound('creak');});});
        }));});
      }
      function signPicture(b){
        const NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg'),pts=outline(b.sign,8).getPoints(20).map(p=>(p.x+16).toFixed(1)+','+(16-p.y).toFixed(1)).join(' ');
        svg.setAttribute('viewBox','0 0 32 32');svg.setAttribute('width','36');svg.setAttribute('height','36');svg.setAttribute('aria-hidden','true');
        svg.innerHTML='<circle cx="16" cy="16" r="15" fill="'+COLOUR[b.colour]+'"/><polygon points="'+pts+'" fill="#fff"/>';return svg;
      }
      function signalSent(i){
        if(stage!=='remote'||busy)return;
        busy=true;quiet=0;tell('');const b=R.remote[i],g=remoteKeys[i];play.gate++;signal=1;sound('tick');
        move(260,k=>{g.position.z=.008-.004*Math.sin(Math.PI*k);});
        c.later(350,()=>{
          if(b.does==='gate'){
            stage='open';c.dock([]);ask('The gate opens.');box.dataset.tone='ok';c.cue('ok');sound('gateMotor',3.4);W.led.color.copy(S.tint('#ffb020'));remoteTo=0;
            move(3300,k=>{W.gate.position.x=-3.75*smooth(k);W.led.color.copy(S.tint(Math.sin(k*40)>0?'#ffb020':'#5a3a10'));},walkIn);return;
          }
          const over=text=>{busy=false;tell(text,'bad');};
          if(b.does==='lamp'){W.lampOn=!W.lampOn;const on=W.lampOn;W.lamp.color.copy(S.tint(on?'#ffd23c':'#f5f0e2'));sound('lightSwitch');c.later(300,()=>over('That is the garden lamp.'));}
          else if(b.does==='garage'){sound('gateMotor',1.7);const open=W.garageOpen=!W.garageOpen,parts=W.garage.children;move(1700,k=>{const q=open?smooth(k):1-smooth(k);parts.forEach((p,j)=>{p.position.y=Math.min(-.02,-.15-j*.29+q*1.7);});},()=>over('That is the garage of the hall.'));}
          else c.later(300,()=>over('Nothing happens. Whatever it opened is long gone.'));
        });
      }

      // ---------- 2: the sacristy ----------
      function walkIn(){
        done(1);stage='walk';busy=true;ask('Go to the sacristy door.');sunAt(-8);
        look(()=>({at:[0,1.5,DOOR],dir:[0,.05,1],w:2.2,h:3.4}),2600);
        c.later(2700,()=>{look(lockLook(W.locks.sacristy),1300);c.later(900,()=>atLock(W.locks.sacristy,'Find the key for the sacristy.',sacristyOpen));});
      }
      function sacristyOpen(){
        look(side=>{const p=W.locks.sacristy.at();return {at:[p.x-.08,p.y+.1,p.z],dir:[.12,.1,1],w:.75,h:.95};},700);
        pulling({ask:'Press the handle down.',detail:'',button:'Press the handle',dir:[0,1],need:70,at:()=>{const p=W.handle.getWorldPosition(V());return [V(p.x-.14,p.y+.03,p.z+.06),V(p.x-.12,p.y-.12,p.z+.06)];},set:k=>{W.handle.rotation.z=.75*k;},done(){
          sound('bolt',.7);W.nave.visible=true;done(2);busy=true;ask('Good morning, church!');light(R.powerCut?NIGHT_IN:IN,2200);
          look(()=>({at:[0,1.45,DOOR],dir:[0,.04,1],w:1.7,h:2.9}),800);
          c.later(300,()=>{sound('creak');move(400,k=>{W.handle.rotation.z=.75*(1-smooth(k));});turnTo(W.sacristy,1.75,1500,()=>{
            ask('Go through the church to the big doors.');look(doorLook,4200);c.later(2100,()=>{sunAt(-19);W.yard.visible=false;});c.later(4300,doors);});});
        }});
      }

      // ---------- 3: the big doors ----------
      const doorLook=side=>({at:[0,side?1.36:1.4,FRONT],dir:[0,.045,1],w:side?3.4:2.86,h:side?2.95:3.1,d:.25});
      const parts=[...W.bars,...W.bolts],lock={id:'lock',name:'lock',open:false,at:()=>W.locks.church.at()};parts.push(lock);
      const spots=parts.map(p=>{const at=p.at();at.add(p.ends?V(.62,-.17,0):p===lock?V(.24,.24,0):V(.3,0,0));return S.spot(at,p.name[0].toUpperCase()+p.name.slice(1),()=>choose(p),{kind:'place small'}).mark('off');});
      const closed=()=>parts.filter(p=>!p.open);
      function doors(){
        stage='doors';busy=false;press=null;pull=null;quiet=0;K.showTo=0;look(doorLook,900);showSpots();
        const m=closed().length;
        ask(m?'Undo everything that holds the doors.':'Pull the doors open!',m&&hints()?'Still shut: '+closed().map(p=>p.name).join(', ')+'.':'');
        c.dock([{text:'Pull the doors open',kind:hints()&&m?'':'primary',act:pullDoors}]);
      }
      function showSpots(){spots.forEach((s,i)=>s.mark('off',stage!=='doors'||!hints()||parts[i].open));}
      function pullDoors(){
        if(stage!=='doors'||busy)return;
        busy=true;
        if(closed().length){
          play.rattles++;sound('bolt');move(520,k=>{const a=.012*Math.abs(Math.sin(k*Math.PI*3))*(1-k);W.leaves[0].rotation.y=-a;W.leaves[1].rotation.y=a;},()=>{busy=false;
            tell(closed().length===1?'Something still holds the doors.':closed().length+' things still hold the doors.','bad');});return;
        }
        stage='';spots.forEach(s=>s.mark('off'));W.front.visible=true;const first=arrive();
        pulling({ask:'Pull the doors open!',detail:'',button:'Pull',dir:[0,1],need:150,heavy:3.2,pace:.8,at:()=>[V(0,1.6,FRONT+.2),V(0,.7,FRONT+.5)],
          set:k=>{W.leaves[0].rotation.y=-1.75*k;W.leaves[1].rotation.y=1.75*k;if(k>.05&&!W.light){W.light=true;sound('creak');light(DAY,2200);torchOff();}},done(){first();}});
        pull.auto=true;
      }
      function torchOff(){const a=torch.intensity;if(a)move(1500,k=>{torch.intensity=a*(1-k);});if(R.powerCut)W.panes.color.copy(S.tint('#9fc6d8'));}
      function choose(p){
        if(stage!=='doors'||busy||p.open)return;
        tell('');const [low]=W.bars;
        if(p===lock&&!low.open){tell('The bar is in front of the lock. Lift the bar out first.','hint');return;}
        spots.forEach(s=>s.mark('off'));
        if(p===lock){stage='';busy=true;c.dock([]);ask('To the lock.');look(lockLook(W.locks.church),1000);c.later(700,()=>atLock(W.locks.church,'Find the key for the big doors.',()=>{lock.open=true;doors();}));return;}
        if(p.ends){barStage(p);return;}
        boltStage(p);
      }
      function boltStage(b){
        const at=b.at(),middle=b.id==='middle',words=middle?['up','to the left']:['to the right',b.id==='top'?'down':'up'];
        stage='';look(()=>({at:[at.x,at.y,at.z],dir:[.1,.1,1],w:.95,h:1.15}),800);
        const line=(v,far)=>[V(at.x,at.y,at.z+.12),V(at.x+v[0]*far,at.y+v[1]*far,at.z+.12)];
        pulling({ask:'Swing the handle of the '+b.name+' out.',detail:hints()?'Drag it '+words[0]+'.':'',button:'Swing it out',dir:[b.turn[0],-b.turn[1]],need:60,at:()=>line(b.turn,.16),set:k=>{b.turned=k;b.draw();},done(){
          sound('tick');
          // In one go: the same finger may carry on and slide the bolt.
          pulling({ask:'Now slide the bolt.',detail:hints()?'Drag it '+words[1]+'.':'',button:'Slide it',dir:[b.line[0],-b.line[1]],need:100,heavy:7,at:()=>line(b.line,.24),set:k=>{b.slid=k;b.draw();},done(){sound('bolt');b.open=true;busy=true;c.later(380,doors);}});
        }});
      }
      // ---- the heavy bar ----
      let bar=null;
      function barStage(b){
        bar=b;stage='bar';busy=false;quiet=0;look(doorLook,600);
        ask('Lift the '+b.name+' out.',hints()?'Hold it near the middle and lift. Or lift one end, then the other.':'It is heavy.');
        c.dock([{text:'Lift the left end',act:()=>liftEnd(0)},{text:'Lift the right end',act:()=>liftEnd(1)}],{columns:2});
      }
      function liftEnd(i){if(stage!=='bar'||busy)return;press=null;bar.rest[i]=PRACTICE_BAR_CLEAR;bar.goal=bar.rest.slice();checkBar();}
      function checkBar(){
        if(!practiceBarFree(bar.goal))return false;
        const b=bar;bar=null;busy=true;stage='';press=null;c.dock([]);ask('Out it comes!');b.rest=[...b.goal];
        // Lifted clear: it comes towards the player and is stood against the wall.
        c.later(260,()=>{
          const g=b.g,p=g.position.clone(),r=g.rotation.z,left=b===W.bars[0],end=V(left?-1.85:1.85,1.42,FRONT+.42),up=p.y+.12;b.out=true;
          move(1500,k=>{const a=smooth(k/.3),t=smooth((k-.2)/.8);g.position.set(mix(p.x,end.x,t),mix(mix(p.y,up,a),end.y,t),mix(p.z,FRONT+.75,a)+mix(0,end.z-FRONT-.75,smooth((k-.6)/.4)));g.rotation.z=mix(r,(left?1:-1)*1.5,t);},()=>{sound('thud');b.open=true;doors();});
        });return true;
      }
      for(const b of W.bars)b.rest=[0,0];
      function moveBars(dt){
        for(const b of W.bars){
          if(b.out)continue;
          for(const i of [0,1])b.ends[i]+=(b.goal[i]-b.ends[i])*(1-Math.exp(-dt*(b.goal[i]>b.ends[i]?7:9)));
          b.g.position.y=b.y+(b.ends[0]+b.ends[1])/2;b.g.rotation.z=Math.atan2(b.ends[1]-b.ends[0],2.54);
        }
      }

      // ---------- the people outside ----------
      const people=[];let waiting=null;
      function arrive(){
        [[-.92,-3,.35],[1,-2.7,-.4],[-1.5,-3.7,.3],[1.65,-3.9,-.3]].forEach(([x,z,t],i)=>people.push(S.person({seed:c.seed+'p'+i,x,z:FRONT+z,turn:t,child:i===2,scale:i===2?.72:1})));
        waiting=S.person({seed:c.seed+'w',x:-1.15,z:HUT+.55,turn:.5});
        return ()=>{
          done(3);busy=true;c.cue('ok');sound('towerBell',67);for(const x of [-.8,.8])S.burst(V(x,2.2,FRONT-.6),'#ffe27a',12);
          ask('The church is open!',people.length?'\u201CGood morning! You are just in time.\u201D':'');box.dataset.tone='ok';
          look(()=>({at:[0,1.35,FRONT-1.5],dir:[0,.05,1],w:3,h:3.2}),1200);
          c.later(3200,bonus);
        };
      }

      // ---------- bonus: somebody cannot wait ----------
      // A large clock beside the lock: the seconds, and a ring that empties.
      const clockFace=document.createElement('div'),clockLeft=document.createElement('b'),clockWord=document.createElement('span');
      clockFace.className='keysClock';clockFace.setAttribute('role','timer');clockFace.append(clockLeft,clockWord);
      function showClock(){
        const now=left||limit,n=Math.ceil(now-.002);
        clockFace.style.setProperty('--left',(play.over?0:now/limit*100).toFixed(1)+'%');clockFace.classList.toggle('ending',!play.over&&now<=10);clockFace.classList.toggle('over',!!play.over);
        if(clockLeft.textContent!==String(n)){clockLeft.textContent=n;if(left&&now<=10&&n>0)sound('tick');}
        clockWord.textContent=n===1?'second':'seconds';
      }
      function bonus(){
        W.house.visible=false;sunAt(HUT+3);ask('Bonus: somebody needs the toilet!','Quick, it is locked.');look(()=>({at:[-.2,1.25,HUT],dir:[0,.05,1],w:2.5,h:2.9}),3000);
        c.later(3300,()=>{W.nave.visible=false;look(lockLook(W.locks.toilet),1000);c.later(750,()=>{
          limit=R.seconds;left=0;showClock();document.getElementById('practiceRoom').append(clockFace);atLock(W.locks.toilet,'Open the toilet before the time is up!',()=>{
            play.inTime=!play.over;play.seconds=Math.ceil(limit-left);limit=0;clockFace.remove();
            look(()=>({at:[-.2,1.15,HUT],dir:[0,.05,1],w:2.4,h:2.8}),900);sound('creak');
            c.later(500,()=>turnTo(W.toilet,1.5,700,()=>{waiting.hop=false;waiting.root.position.y=0;ask('\u201CThank you, thank you!\u201D');box.dataset.tone='ok';
              waiting.go([[-.25,0,HUT+.35],[0,0,HUT-1.15]],()=>{turnTo(W.toilet,0,600,()=>{sound('bolt',.7);W.free.color.copy(S.tint('#d0352b'));done(4);c.later(1500,finish);});},2);}));
          });});});
      }
      function bonusClock(dt){
        if(!limit||!left||busy&&stage!=='key'||play.over||!(stage==='key'||stage==='turn'))return;
        left=Math.max(.001,left-dt);
        if(left<=.001)play.over=true;
        showClock();if(play.over){tell('Time is up, but they are still hopping. Carry on!','hint');}
      }
      function finish(){
        const r=practiceKeysResult(play),stars=practiceStars(r.correct,r.total),was=level,on=stars>1;if(on)level++;
        const next=practiceKeysLevel(level);
        c.finish({...r,title:'Level '+was+': everything is open!',again:on?'Level '+level:'Level '+was+' again',
          note:(play.inTime?'Bonus: the toilet was open in '+play.seconds+' seconds. ':'')+(on?'Next: '+next.keys+' keys on the bunch'+(next.powerCut?', and the electricity is off!':'.'):'')});
      }

      // ---------- the finger that shows the way ----------
      const tip=S.ownMat({color:'#ffffff',transparent:true,opacity:0,depthTest:false}),rim=S.ownMat({color:'#1e569c',transparent:true,opacity:0,depthTest:false}),finger=S.group();
      const disc=S.part(finger,new THREE.CircleGeometry(.03,26),tip),edge=S.part(finger,new THREE.RingGeometry(.03,.041,30),rim);disc.renderOrder=20;edge.renderOrder=21;
      function guide(dt){
        const wait=hints()&&!busy&&!press&&!(pull&&pull.auto)&&!K.auto;quiet=wait?quiet+dt:0;let path=null;
        if(quiet>1){
          if(stage==='pull'&&pull)path=pull.at();
          else if(stage==='turn'){const p=K.lock.at(),a=k=>Math.PI/2-K.lock.l.way*k*4.2;path=k=>p.clone().add(V(Math.cos(a(k))*.075,Math.sin(a(k))*.075,.1));}
          else if(stage==='bar'&&bar){const y=bar.y;path=[V(0,y,FRONT+.3),V(0,y+.34,FRONT+.3)];}
        }
        const k=(quiet-1)/1.4%1.35,on=path&&k<1?Math.sin(Math.PI*k):0;tip.opacity=on*.75;rim.opacity=on;finger.visible=on>.01;if(!finger.visible)return;
        const e=smooth(k);if(typeof path==='function')finger.position.copy(path(e));else finger.position.copy(path[0]).lerp(path[1],e);
        finger.quaternion.copy(S.cam.quaternion);finger.scale.setScalar(S.cam.position.distanceTo(finger.position)*.4);
      }
      const partAt=(x,y)=>{
        let best=null,near=1e9;for(const p of parts){if(p.open)continue;const [a,b]=onScreen(p.at()),d=p.ends?Math.max(0,Math.abs(a-x)-S.size.w*.36)+Math.abs(b-y)*1.5:Math.hypot(a-x,b-y);if(d<near){near=d;best=p;}}
        return near<64?best:null;
      };
      c.progress(0,4);hold();gateStage();
      const api={
        down(x,y){
          quiet=0;
          if(stage==='remote'){press={x,y};return true;}
          if(stage==='doors'){press={x,y,part:partAt(x,y)};return true;}
          if(busy)return true;
          if(stage==='key'){started();press={x,y,lx:x,ly:y,pos:K.pos,t:clock,v:0,low:wide()?x>S.free.l+area().w*.46:y>S.free.t+area().h*.42};K.held=false;return true;}
          if(stage==='turn'){const [a,b]=onScreen(K.lock.at());press={x,y,a:Math.atan2(y-b,x-a),back:0};K.auto=false;return true;}
          if(stage==='pull'&&pull){press={x,y,lx:x,ly:y,from:pull.goal,keep:true};pull.auto=false;return true;}
          if(stage==='bar'&&bar){const b=bar,[a]=onScreen(V(-1.4,b.y,FRONT+.2)),[z]=onScreen(V(1.4,b.y,FRONT+.2)),h=onScreen(b.at())[1];
            press={x,y,at:clamp((x-a)/(z-a)*2-1,-1,1),px:(z-a)/2.8,near:Math.abs(y-h)<90};return true;}
          return true;
        },
        move(x,y){
          const p=press;if(!p)return;const dx=x-p.x,dy=y-p.y;
          if(stage==='doors'){if(Math.hypot(dx,dy)>12&&p.part){press=null;choose(p.part);}return;}
          if(stage==='key'&&!busy){
            if(!p.pull&&!K.held&&Math.hypot(dx,dy)>9){if(dy<-7&&-dy>Math.abs(dx)*(wide()?.35:.9)&&p.low&&Math.abs(p.x-hand.x)<hand.px*.075){p.pull=true;K.goal=Math.round(K.pos);K.pos=K.goal;tell('');}else K.held=true;}
            if(p.pull){
              K.off=[dx/hand.px,-dy/hand.px];
              // The nearer the point of the key comes to the keyhole, the more it turns towards it.
              const [a,b]=onScreen(K.lock.at()),tx=hand.x+dx,ty=hand.y+hand.px*(RING+.03)+dy,d=Math.hypot(a-tx,b-ty),far=hand.px*.24;
              K.want=smooth(1-(d-hand.px*.05)/far);if(d<hand.px*.065)attempt();
            }else if(K.held){const per=hand.px*.085,was=K.pos;K.pos=p.pos-dx/per;K.goal=K.pos;const dt=Math.max(.008,clock-p.t);p.v=mix(p.v,(K.pos-was)/dt,.4);p.t=clock;}
            p.lx=x;p.ly=y;return;
          }
          if(stage==='turn'&&!busy){
            const [a,b]=onScreen(K.lock.at());if(Math.hypot(x-a,y-b)<16)return;
            const q=Math.atan2(y-b,x-a);let d=q-p.a;d-=Math.round(d/TAU)*TAU;p.a=q;const l=K.lock.l,go=d/TAU*l.way;
            if(go<0&&K.aim<=0){p.back-=go;if(p.back>.12){p.back=-9;tell('It does not go that way.','hint');sound('tick');}}
            K.aim=clamp(K.aim+go,0,l.turns);return;
          }
          if(stage==='pull'&&pull&&!busy){p.lx=x;p.ly=y;pull.goal=clamp(p.from+(dx*pull.dir[0]+dy*pull.dir[1])/pull.need,0,1);return;}
          if(stage==='bar'&&bar&&p.near&&!busy){bar.goal=practiceBarLift(bar.rest,p.at,-dy/p.px*.8);if(!p.heard&&-dy>8){p.heard=true;sound('creak');}checkBar();}
        },
        up(){
          const p=press;press=null;if(!p)return;
          if(stage==='remote'){const hit=S.hitAt(p.x,p.y);hit?.object.userData.tap();return;}
          if(stage==='doors'){if(p.part)choose(p.part);else tell('Tap a bar, a bolt or the lock.','hint');return;}
          if(stage==='key'&&!busy){
            if(p.pull){if(K.want>.3)attempt();else{K.want=0;}return;}
            if(K.held){K.held=false;const v=clock-p.t<.09?p.v:0;// A slow swipe goes key by key; a quick flick runs on.
              K.goal=Math.round(K.pos+Math.sign(v)*clamp((Math.abs(v)-6)*.16,0,4));return;}
            // A tap: on the key in front it is tried, another one comes to the front.
            if(!p.low){tell('Drag the key up to the keyhole, or tap it.','hint');return;}
            const a=Math.atan2(p.x-hand.x,p.y-hand.y);let best=0,near=9;keys.forEach((o,i)=>{const d=away(i),q=Math.abs(angle(d)-a);if(q<near){near=q;best=d;}});
            if(near>.5)return;if(Math.abs(best)<.5)attempt();else K.goal=Math.round(K.pos+best);return;
          }
          if(stage==='pull'&&pull){if(pull.goal>.5)pull.auto=true;else pull.goal=0;return;}
          if(stage==='bar'&&bar){const was=bar.rest.slice();bar.rest=practiceBarRest(bar.goal);bar.goal=bar.rest.slice();if(!checkBar()&&p.near){if(bar.rest[0]+bar.rest[1]>was[0]+was[1])tell('One end is out. Now the other.','ok');else if(p.heard){sound('thud');tell('Higher! It must come over the top of the brackets.','hint');}}}
        },
        cancel(){const p=press;press=null;K.held=false;if(stage==='key'&&!busy){K.want=0;K.goal=Math.round(K.pos);}if(pull&&!pull.auto)pull.goal=0;if(stage==='bar'&&bar&&p)bar.goal=bar.rest.slice();},
        leave(){this.cancel();},
        key(k){
          if(stage==='key'){const d={ArrowLeft:-1,ArrowRight:1}[k];if(d){step(d);return true;}if(k==='ArrowUp'){attempt();return true;}}
          if(stage==='turn'){const d={ArrowLeft:-1,ArrowRight:1}[k];if(d){push(d);return true;}}
          return false;
        },
        hints(on){
          quiet=0;if(stage==='key')task[1]=on?wanted(K.lock.l):'Look closely at the lock, then turn the bunch.';
          if(stage==='key')tell('');else if(stage==='doors')doors();else if(stage==='remote'){task[1]=on?'Look for the same colour and sign on the motor of the gate.':'Which button is it?';tell('');}
          else if(!on){task[1]='';tell('');}
        },
        stop(){ended=true;clockFace.remove();delete box.dataset.tone;},
        update(dt){
          clock+=dt;run(dt);if(ended)return;
          // Turned on its side, the phone shows the lock beside the bunch instead of above it.
          if(lens&&wide()!==wasWide){wasWide=wide();S.view(lens(wasWide),500);}
          if(stage==='turn')turnKey(dt);
          movePull(dt);moveBars(dt);moveKeys(dt);hold();drawKeys();bonusClock(dt);
          remoteShow+=(remoteTo-remoteShow)*(1-Math.exp(-dt*5));remote.visible=remoteShow>.01;
          if(remote.visible){const a=area(),px=Math.min(a.h*.36,a.w*(wide()?.4:.7)),q=S.inFront(wide()?.16:.5,1-(px*.62/a.h)+(1-smooth(remoteShow))*.8,px,.6);remote.position.copy(q.at);remote.quaternion.copy(S.cam.quaternion);remote.scale.setScalar(q.scale/.15);}
          signal=Math.max(0,signal-dt*2.2);if(W.dot)W.dot.color.copy(S.tint(signal>0?'#ff5a3c':'#6b2a22'));
          const on=stage==='key'&&!busy&&K.e<.2&&hints();if(tag.on!==on){tag.on=on;tag.mark('off',!on);}
          if(on){const p=S.inFront((hand.x-S.free.l)/area().w,(hand.y-hand.px*(RING+.026)-S.free.t)/area().h,10,.5);tag.target.copy(p.at);}
          // The torch is held out towards what is looked at.
          if(torch.intensity&&lens){const v=lens(wasWide),far=Math.min(2.3,.75*S.cam.position.z-.75*v.at[2]);spare.set(v.at[0]+.15,v.at[1]+.3,v.at[2]+Math.max(.6,far));if(lit.torch)torch.position.lerp(spare,1-Math.exp(-dt*5));else{torch.position.copy(spare);lit.torch=true;}}
          if(waiting&&waiting.hop!==false&&!waiting.route.length)waiting.root.position.y=Math.abs(Math.sin(clock*6.5))*.045;
          guide(dt);
        }
      };
      return api;
    }
  };
  return {MG26:game};
})());
