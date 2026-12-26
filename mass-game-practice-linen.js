'use strict';
// MG28: Care for the altar linens. The linens of a Mass are sorted, rinsed, washed, ironed and folded, each in its own way.
// It follows the same pattern as mass-game-practice-palm.js. The linens, their rules, the shape of the folded cloth and what
// the iron and the soap do are in mass-game-logic.js (PRACTICE_LINENS, practiceLinen..., practiceIron..., practiceStain...).
Object.assign(PracticeGames,(()=>{
  const {cite}=PracticeGames,TAU=Math.PI*2,CELLS=48,LIFT=44;
  const WASH=-5,POUR=-11; // where the washing corner and the places to pour out are, beside the folding table at 0
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=k=>k*k*(3-2*k);
  const sound=(name,...args)=>{if(typeof GameAudio!=='undefined')try{GameAudio[name](...args);}catch{}};
  const The=s=>'The '+s;
  // Which way an edge moves on the screen, and its button.
  const SIDES={bottom:{go:[0,1],arrow:'\u25B2',aria:'Fold the near edge up',edge:'near edge'},top:{go:[0,-1],arrow:'\u25BC',aria:'Fold the far edge down',edge:'far edge'},
    left:{go:[1,0],arrow:'\u25B6',aria:'Fold the left side over',edge:'left side'},right:{go:[-1,0],arrow:'\u25C0',aria:'Fold the right side over',edge:'right side'}};

  // ---------- the linen ----------
  // The weave, the hem and the cross. On the wrong side the cross only shows through.
  function linenPicture(S,kind,back){
    const l=PRACTICE_LINENS[kind],W=768,H=Math.round(W*l.h/l.w);
    return S.picture(W,H,(g,w,h)=>{
      const rnd=seededRandom('linen'+kind+back),u=w/l.w;
      g.fillStyle=back?'#efece3':'#fbf9f2';g.fillRect(0,0,w,h);
      for(let i=0;i<w;i+=4){g.fillStyle='rgba(120,112,92,'+(.02+rnd()*.05)+')';g.fillRect(i,0,1,h);}
      for(let i=0;i<h;i+=4){g.fillStyle='rgba(120,112,92,'+(.02+rnd()*.05)+')';g.fillRect(0,i,w,1);}
      const hem=.022*u;g.strokeStyle='rgba(122,112,90,.75)';g.lineWidth=2;g.strokeRect(1,1,w-2,h-2);
      g.strokeStyle='rgba(122,112,90,.6)';g.lineWidth=2;g.setLineDash([7,4]);g.strokeRect(hem,hem,w-2*hem,h-2*hem);g.setLineDash([]);
      const cross=(x,y,size)=>{
        const s=size*u;g.save();g.translate(x*w,y*h);g.globalAlpha=back?.2:1;g.strokeStyle=back?'#a8555a':'#b3262d';g.lineCap='round';g.lineWidth=s*.17;
        g.beginPath();g.moveTo(0,-s);g.lineTo(0,s);g.moveTo(-s*.72,-s*.25);g.lineTo(s*.72,-s*.25);g.stroke();g.lineWidth=s*.1;
        for(const [a,b,c,d] of [[-.2,-s,.2,-s],[-.2,s,.2,s]]){g.beginPath();g.moveTo(a*s,b);g.lineTo(c*s,d);g.stroke();}
        for(const x1 of [-.72,.72]){g.beginPath();g.moveTo(x1*s,-s*.42);g.lineTo(x1*s,-s*.08);g.stroke();}g.restore();
      };
      if(l.cross==='front')cross(.5,.86,.05);
      if(l.cross==='middle')cross(.5,.5,.045);
      if(l.cross==='large')cross(.5,.5,.085);
      if(l.cross==='five')for(const [x,y] of [[.5,.5],[.1,.2],[.9,.2],[.1,.8],[.9,.8]])cross(x,y,.035);
    });
  }
  // One cloth: a fine net that is laid out again whenever something about it changes.
  function clothModel(S,kind,seed){
    const l=PRACTICE_LINENS[kind],state=practiceLinen(kind),N=CELLS+1,place=new Float32Array(N*N*3),uv=new Float32Array(N*N*2),order=[];
    for(let i=0;i<CELLS;i++)for(let j=0;j<CELLS;j++){const a=i*N+j,b=a+N;order.push(a,a+1,b,a+1,b+1,b);}
    const shape=S.own(new THREE.BufferGeometry()),pos=new THREE.BufferAttribute(place,3),map=new THREE.BufferAttribute(uv,2);
    pos.setUsage(THREE.DynamicDrawUsage);shape.setAttribute('position',pos);shape.setAttribute('uv',map);shape.setIndex(order);
    const g=S.group(S.scene),body=S.group(g);
    for(const back of [false,true]){
      const m=new THREE.Mesh(shape,S.ownMat({map:linenPicture(S,kind,back),side:back?THREE.BackSide:THREE.FrontSide,roughness:.95},false));
      m.frustumCulled=false;m.castShadow=m.receiveShadow=true;body.add(m);
    }
    const random=seededRandom(seed+'|crease|'+kind),waves=Array.from({length:9},()=>[(random()-.5)*46,(random()-.5)*46,random()*6]);
    const crease=(x,y)=>{let s=0;for(const [a,b,c] of waves){const v=Math.sin(x*a+y*b+c);s+=1-Math.abs(v)*2;}return .02+s*.0062;};
    const model={kind,l,g,body,state,active:null,iron:null,roll:null,stains:[]};
    model.draw=()=>{
      const s=state,folds=model.active?[...s.folds,model.active]:s.folds,iron=model.iron,rough=(i,j)=>iron.r[i*iron.columns+j];
      for(let i=0;i<N;i++)for(let j=0;j<N;j++){
        const x=(j/CELLS-.5)*l.w,y=(i/CELLS-.5)*l.h,k=i*N+j;let z=0;
        if(iron){
          const a=clamp(i/CELLS*iron.rows-.5,0,iron.rows-1.001),b=clamp(j/CELLS*iron.columns-.5,0,iron.columns-1.001),p=Math.floor(a),q=Math.floor(b),u=a-p,v=b-q;
          z=Math.max(0,crease(x,y))*((rough(p,q)*(1-v)+rough(p,q+1)*v)*(1-u)+(rough(p+1,q)*(1-v)+rough(p+1,q+1)*v)*u);
        }
        const at=model.roll===null?practiceLinenPoint(folds,x,y,0):practiceLinenRoll(s,model.roll,x,y);
        place[k*3]=at[0];place[k*3+1]=at[2]+z;place[k*3+2]=-at[1];uv[k*2]=s.up?j/CELLS:1-j/CELLS;uv[k*2+1]=i/CELLS;
      }
      pos.needsUpdate=map.needsUpdate=true;shape.computeVertexNormals();
    };
    // Which picture is on top is a matter of the way round of the triangles.
    model.face=up=>{
      state.up=up;const index=[];for(let i=0;i<order.length;i+=3)index.push(order[i],order[i+(up?1:2)],order[i+(up?2:1)]);
      shape.setIndex(index);model.draw();
    };
    model.face(true);return model;
  }
  // A wet cloth in a heap.
  function heap(S,parent,size,colour='#f6f3ea'){
    const shape=new THREE.SphereGeometry(1,34,22),p=shape.attributes.position;
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x),k=1+.1*Math.sin(a*6+y*4)+.06*Math.sin(a*11-y*7);p.setXYZ(i,x*k,y*k*(.8+.2*Math.sin(x*6+z*5)),z*k);}
    shape.computeVertexNormals();const m=S.part(parent,shape,S.mat(colour,'cloth'));m.scale.set(size,size*.42,size*.8);return m;
  }
  function ironModel(S){
    const g=S.group(),sole=k=>{const s=new THREE.Shape();s.moveTo(0,.17*k);s.bezierCurveTo(.07*k,.1*k,.085*k,.02*k,.085*k,-.12*k);s.lineTo(-.085*k,-.12*k);s.bezierCurveTo(-.085*k,.02*k,-.07*k,.1*k,0,.17*k);return s;};
    S.part(g,new THREE.ExtrudeGeometry(sole(1),{depth:.014,bevelEnabled:false}),S.mat('#cfd6da','silver'),0,.002,0,-Math.PI/2);
    S.part(g,new THREE.ExtrudeGeometry(sole(.92),{depth:.045,bevelEnabled:true,bevelSize:.006,bevelThickness:.012,bevelSegments:3}),S.mat('#2a5d9c'),0,.026,0,-Math.PI/2);
    const grip=new THREE.CatmullRomCurve3([S.V(0,.08,.1),S.V(0,.15,.1),S.V(0,.165,.02),S.V(0,.15,-.06),S.V(0,.08,-.08)]);
    S.part(g,new THREE.TubeGeometry(grip,24,.019,10),S.mat('#1c2c44'));
    g.traverse(o=>{o.receiveShadow=false;});return g;
  }
  function basin(S){
    const g=S.group();S.lathe(g,[[0,.0],[.3,0],[.44,.2],[.47,.2],[.47,.215],[.42,.215],[.285,.02],[0,.02]],S.mat('#c9d3da','silver'));
    const mat=S.ownMat({color:'#a9d3e6',transparent:true,opacity:.72,roughness:.12},false),water=S.part(g,new THREE.CircleGeometry(.385,48),mat,0,.15,0,-Math.PI/2);
    return {g,mat,water};
  }

  const linen={
    how:['First sort the linens, rinse those that touched the Blessed Sacrament, and pour that water out in the right place. Then wash out the stains.',
      'Iron every cloth: move the iron over all of it, and do not let it rest on one spot.',
      'Fold with your finger or the mouse: take an edge, pull it over and let go in the right place. The arrow buttons fold too. Look first which side is up.'],
    note:'The Church asks for clean linens and praises the first washing by hand (Redemptionis Sacramentum 120). How to iron and fold is not laid down: these folds are common ones. Ask your sacristan how your parish does it, and follow that.',
    hints:true,
    start(c){
      const S=c.S,V=S.V,rules=c.rules||{},kinds=rules.linens||['corporal','purificator','towel'],spilled=!!rules.spilled,marks=[];
      const calm=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,hints=()=>c.hints!==false,strict=!!rules.strict;
      const TOTAL=3+kinds.length*2,ground=new THREE.Plane(V(0,1,0),0);
      let stage='',busy=true,index=0,cloth=null,press=null,over=false;

      // ---------- the room, seen from above ----------
      const {hemi,sun}=S.scene.userData.lights;hemi.intensity=.5;sun.intensity=1.5;
      Object.assign(sun.shadow.camera,{left:-2.4,right:2.4,top:2.4,bottom:-2.4,near:.5,far:14});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.004;sun.shadow.bias=-.0008;
      const lightAt=x=>{sun.position.set(x-3.4,3.3,-1.5);sun.target.position.set(x,0,0);};
      S.scene.background=S.tint('#6b4528');
      const wood=S.picture(512,512,(g,w,h)=>{
        const rnd=seededRandom('linen table');
        for(let i=0;i<4;i++){
          g.fillStyle=['#80563a','#785034','#875d40','#7c5337'][i];g.fillRect(0,i*h/4,w,h/4);
          for(let k=0;k<22;k++){g.strokeStyle='rgba(45,24,10,'+(.05+rnd()*.1)+')';g.lineWidth=1+rnd()*2;const y=(i+rnd())*h/4;g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();}
          g.fillStyle='#4a2f1c';g.fillRect(0,i*h/4,w,2);
        }
      });
      wood.wrapS=wood.wrapT=THREE.RepeatWrapping;wood.repeat.set(9,7);
      S.part(S.scene,new THREE.PlaneGeometry(26,14),S.ownMat({map:wood,roughness:.8},false),POUR/2+1,-.03,0,-Math.PI/2);

      // The ironing table: a pad under a blue-grey cover, so that the white linen stands out.
      const pad=S.box(S.scene,2.1,.03,1.3,S.mat('#5d7f93','cloth'),0,-.0175,0);pad.receiveShadow=true;
      const iron=ironModel(S);S.scene.add(iron);
      const stand=S.box(S.scene,.26,.012,.36,S.mat('#4f5a63'),0,.004,0);
      const tube=S.tube(S.scene,LINEN_TUBE-.004,LINEN_TUBE-.004,.72,S.mat('#c9a578'),0,LINEN_TUBE,0,Math.PI/2);tube.visible=false;
      const stiff=S.box(S.scene,.4,.014,.4,S.mat('#d9c9a4'),0,.01,0);stiff.visible=false;

      // The washing corner: the basin for the first rinse, and the basket for the wash.
      const bowl=basin(S);bowl.g.position.set(WASH-.52,-.03,-.5);S.scene.add(bowl.g);
      const basket=S.group(S.scene,WASH+.52,-.03,-.5);
      S.lathe(basket,[[0,0],[.3,0],[.4,.26],[.43,.26],[.43,.28],[.38,.28],[.28,.02],[0,.02]],S.mat('#b98a52'));for(const y of [.06,.12,.18,.24])S.ring(basket,.3+y*.4,.012,S.mat('#94693a'),0,y,0,Math.PI/2);
      const wet=[],dry=[],soap=S.group(S.scene);S.part(soap,new THREE.SphereGeometry(1,24,16),S.mat('#f1e3a2'),0,.035,0).scale.set(.1,.035,.065);soap.visible=false;

      // Where the water may go: standing on tiles.
      const tiles=S.picture(256,256,(g,w)=>{g.fillStyle='#b9ae9b';g.fillRect(0,0,w,w);g.fillStyle='#c6bcaa';for(const [x,y] of [[0,0],[1,1]])g.fillRect(x*w/2+2,y*w/2+2,w/2-4,w/2-4);g.fillStyle='#bfb4a1';for(const [x,y] of [[1,0],[0,1]])g.fillRect(x*w/2+2,y*w/2+2,w/2-4,w/2-4);});
      tiles.wrapS=tiles.wrapT=THREE.RepeatWrapping;tiles.repeat.set(7,6);
      S.part(S.scene,new THREE.PlaneGeometry(7,6),S.ownMat({map:tiles,roughness:.85},false),POUR,-.02,0,-Math.PI/2);
      const places=rules.pour||['sacrarium','sink'],spots3d={},tags=[];
      const build={
        sacrarium(g){
          const stone=S.mat('#e9dfcb','stone');S.lathe(g,[[0,0],[.3,0],[.3,.06],[.16,.1],[.13,.4],[.2,.52],[.36,.62],[.38,.7],[.33,.7],[.12,.56],[0,.55]],stone);
          S.tube(g,.035,.035,.012,S.mat('#3a352d'),0,.557,0);const lid=S.group(g,.3,.35,-.32);lid.rotation.x=-.25;S.tube(lid,.3,.3,.03,S.mat('#a87b3f','gold'),0,0,0,Math.PI/2);
          S.box(lid,.04,.3,.03,S.mat('#e9c667','gold'),0,0,.03);S.box(lid,.2,.04,.03,S.mat('#e9c667','gold'),0,.05,.03);return .62;
        },
        sink(g){
          S.box(g,.86,.5,.6,S.mat('#dcdfe2'),0,.25,0);S.box(g,.92,.05,.66,S.mat('#aeb8bf','silver'),0,.52,0);S.box(g,.66,.012,.42,S.mat('#79858d','silver'),0,.55,.03);S.tube(g,.035,.035,.014,S.mat('#22282c'),0,.555,.03);
          S.tube(g,.022,.022,.26,S.mat('#d5dce2','silver'),0,.67,-.24);S.tube(g,.02,.02,.2,S.mat('#d5dce2','silver'),0,.79,-.15,Math.PI/2);return .56;
        },
        garden(g){
          S.box(g,1,.16,.8,S.mat('#a56a45','stone'),0,.08,0);S.box(g,.88,.05,.68,S.mat('#4f3420'),0,.16,0);
          const leaf=S.mat('#3f8a4a'),bloom=['#f3f0e4','#e2b03c','#e8e2f4'];
          for(let i=0;i<9;i++){const a=i/9*TAU,x=Math.cos(a)*.35,z=Math.sin(a)*.25;S.tube(g,.006,.008,.2,leaf,x,.27,z);S.ball(g,.05,leaf,x+.02,.22,z);S.ball(g,.042,S.mat(bloom[i%3]),x,.38,z);}return .2;
        },
        drain(g){
          S.box(g,.8,.03,.62,S.mat('#4b5054'),0,.01,0);for(let i=0;i<7;i++)S.box(g,.05,.012,.5,S.mat('#15181a'),-.3+i*.1,.028,0);return .04;
        }
      };
      places.forEach((id,i)=>{
        const g=S.group(S.scene,POUR+(i-(places.length-1)/2)*1.12,0,.1);const top=build[id](g);
        tags.push(S.spot(g,PRACTICE_LINEN_POUR[id].name,null,{dy:-.02,kind:'tag off'}));S.tap(g,()=>{if(stage==='pour')empty(id);});spots3d[id]={g,top};
      });

      // ---------- the linens ----------
      const cloths=kinds.map((kind,i)=>{
        const m=clothModel(S,kind,c.seed);m.iron=practiceIron(kind,c.seed);m.draw();m.g.visible=false;m.rinse=linenRinse(kind,spilled);
        const dirty=kind==='altar'?spilled:kind==='purificator';
        if(dirty){
          m.stains=practiceStains(kind,c.seed);
          for(const s of m.stains){
            const blot=S.picture(128,128,(g,w)=>{const rnd=seededRandom(c.seed+s.x);g.clearRect(0,0,w,w);for(let k=0;k<11;k++){const a=rnd()*7,d=rnd()*w*.2,r=w*(.12+rnd()*.13),x=w/2+Math.cos(a)*d,y=w/2+Math.sin(a)*d*(s.lipstick?.5:1),f=g.createRadialGradient(x,y,0,x,y,r),rgb=s.lipstick?'214,84,110':'126,22,44';f.addColorStop(0,'rgba('+rgb+',.6)');f.addColorStop(.75,'rgba('+rgb+',.42)');f.addColorStop(1,'rgba('+rgb+',0)');g.fillStyle=f;g.fillRect(0,0,w,w);}});
            s.mat=S.ownMat({map:blot,transparent:true,depthWrite:false,roughness:.9},false);
            s.mesh=S.part(m.g,new THREE.PlaneGeometry(s.r*3.1,s.r*3.1),s.mat,s.x,.034,-s.y,-Math.PI/2);s.mesh.castShadow=false;s.mesh.receiveShadow=true;
          }
        }
        return m;
      });
      const meterAt=V(),meter=S.spot(meterAt,'',null,{kind:'tag careMeter shine off',alone:true}),label=document.createElement('b'),bar=document.createElement('i'),pin=document.createElement('u');
      bar.append(pin);meter.el.append(label,bar);let shown='';
      function measure(text,value){pin.style.left=(clamp(value,0,1)*100).toFixed(1)+'%';const now=text+Math.round(value*100)+'%';if(now!==shown){shown=now;label.textContent=now;meter.w=0;}}

      // ---------- questions ----------
      function ask(options,right,then){
        let first=true,used=false;
        c.dock(options.map(([id,text])=>({text,id,act:b=>answer(id,b)})),{columns:options.length>2?1:options.length});
        function answer(id,b){
          if(used)return;
          b=b||document.querySelector('#practiceChoices [data-id="'+id+'"]');
          if(!right(id)){if(b?.disabled)return;first=false;if(b){b.disabled=true;b.classList.add('wrong');}c.cue('bad');then(id,false,false);return;}
          used=true;c.cue('ok');then(id,true,first);
        }
        return answer;
      }
      const go=(ms,action)=>c.later(ms,()=>{if(!over)action();});

      // ---------- 1: sorting ----------
      function washView(ms=900){lightAt(WASH);S.view({at:[WASH,0,-.02],dir:[0,1,.62],w:2.05,h:1.95,d:.2},ms);}
      function sort(){
        stage='sort';busy=false;c.progress(0,TOTAL);
        const m=cloths[index],l=m.l,stained=m.kind==='altar'&&spilled;
        m.g.visible=true;m.g.scale.setScalar(.01);m.g.position.set(WASH,.02,.95);
        S.fly(m.g,{at:V(WASH,.004,.42),scale:Math.min(1,1.35/l.w),lift:.1},550);sound('linen');
        const name=stained?'The altar cloth: the Precious Blood was spilled on it.':hints()?The(l.name)+'.':'This cloth.';
        c.task(name+' What comes first?',hints()&&!stained?l.use:index?'':'The linens after Mass.');
        ask([['rinse','Rinse it by hand first'],['wash','Straight to the wash']],id=>(id==='rinse')===m.rinse,(id,right,first)=>{
          const why=stained?l.spilled:l.sort;
          if(!right){c.say(m.rinse?'Not yet. The Sacred Species may still be on it.':'It needs no rinse of its own. The Sacred Species did not touch it.','bad');return;}
          marks.push({points:first?1:0,of:1,text:why,ref:m.rinse?LINEN_WASH:l.ref});
          c.say(why+cite(m.rinse?LINEN_WASH:l.ref),'ok');c.task('','');c.dock([],{passing:true});
          const goal=(m.rinse?bowl.g:basket).position,list=m.rinse?wet:dry;
          S.fly(m.g,{at:V(goal.x,.24,goal.z),scale:.16,lift:.4},750,()=>{
            m.g.visible=false;const h=heap(S,m.rinse?bowl.g:basket,.17);h.position.set((list.length%2-.5)*.24,(m.rinse?.13:.2)+list.length*.018,(list.length>1?.5:-.5)*.16);h.rotation.y=list.length*1.7;list.push(h);sound(m.rinse?'swish':'linen');
          });
          c.next(()=>{c.say('');index++;if(index<cloths.length)sort();else rinse();});
        });
      }

      // ---------- 2: the first rinse, and where its water goes ----------
      let rinsed=0,ripple=0;const rings=[],hand=V();
      function rinse(){
        stage='rinse';c.progress(1,TOTAL);press=null;hand.copy(bowl.g.position);
        S.view({at:[bowl.g.position.x,.05,bowl.g.position.z],dir:[0,1,.6],w:1.35,h:1.25,d:.2},800);
        meterAt.set(bowl.g.position.x,.1,bowl.g.position.z-.66);shown='';
        c.task('Move the linens about in the water.','Only clean water now. The soap comes later.');
        c.dock([{text:'Move them about',kind:'primary',act:()=>{stir(.24);sound('swish');}}],{columns:1});
      }
      function stir(by){
        if(stage!=='rinse'||busy)return;
        rinsed=Math.min(1,rinsed+by);
        if(S.clock-ripple>.28){ripple=S.clock;const m=S.part(bowl.g,new THREE.RingGeometry(.9,1,40),S.ownMat({color:'#ffffff',transparent:true,opacity:.6,depthWrite:false}),clamp(hand.x-bowl.g.position.x,-.22,.22),.156,clamp(hand.z-bowl.g.position.z,-.22,.22),-Math.PI/2);rings.push({m,at:0});}
        if(rinsed>=1){busy=true;press=null;c.cue('ok');c.say('What was left of the Sacred Species is dissolved in the water.','ok');c.dock([],{passing:true});c.task('','');go(1700,()=>{c.say('');pourOut();});}
      }
      let answerPour=null;
      function empty(id){if(answerPour)answerPour(id);}
      function pourOut(){
        // The linens go over to the wash; the basin with its water goes to be emptied.
        wet.forEach((h,i)=>{basket.attach(h);const p=h.position.clone(),q=V((i%2-.5)*.2,.25+i*.02,(i-1)*.1);S.tween(600,k=>{h.position.lerpVectors(p,q,smooth(k));h.position.y+=Math.sin(k*Math.PI)*.2;});});
        meter.mark('off');stage='pour';
        go(650,()=>{
          lightAt(POUR);for(const t of tags)t.mark('off',false);bowl.g.position.set(POUR,0,1.25);S.view({at:[POUR,.2,.6],dir:[0,.85,1],w:places.length>2?3.5:2.7,h:2.3,d:.3},1);busy=false;
          c.task('Where do you pour this first water?',hints()?'It must go straight into the earth.':'');
          answerPour=ask(places.map(id=>[id,PRACTICE_LINEN_POUR[id].name]),id=>PRACTICE_LINEN_POUR[id].right,(id,right,first)=>{
            const p=PRACTICE_LINEN_POUR[id];if(!right){c.say(p.why,'bad');return;}
            answerPour=null;busy=true;marks.push({points:first?2:0,of:2,text:'The first water goes into the sacrarium, or on the earth in a suitable place. Never into an ordinary drain.',ref:LINEN_WASH});
            c.say(p.why+cite(LINEN_WASH),'ok');c.task('','');c.dock([],{passing:true});
            const target=spots3d[id],goal=target.g.position,from=bowl.g.position.clone(),to=V(goal.x+.5,target.top+.42,goal.z+.05);
            S.tween(800,k=>{bowl.g.position.lerpVectors(from,to,smooth(k));},()=>{
              sound('pour');let drops=0;
              S.tween(1500,k=>{
                const tip=Math.sin(Math.min(1,k*1.6)*Math.PI/2);bowl.g.rotation.z=tip*1.15;bowl.water.visible=k<.72;bowl.water.scale.setScalar(Math.max(.05,1-k));
                if(k>.12&&k<.85&&k*46>drops){drops++;for(let i=0;i<2;i++)S.bit(V(to.x-.42+Math.random()*.03,to.y+.02,to.z+(Math.random()-.5)*.1),V(-.35,-.2,0),{colour:'#bfe3f2',size:.024,life:.5,fall:3.4});}
              },()=>c.next(()=>{c.say('');wash();}));
            });
          });
        });
      }

      // ---------- 3: soap and stains ----------
      const spotted=cloths.filter(m=>m.stains.length);let stained=null;
      function wash(){
        stage='wash';busy=false;for(const t of tags)t.mark('off');press=null;c.progress(2,TOTAL);bowl.g.visible=false;basket.visible=false;
        const m=stained=spotted.shift();m.g.visible=true;m.g.position.set(WASH,.004,0);m.g.scale.setScalar(1);
        lightAt(WASH);S.view({at:[WASH,0,0],dir:[0,1,.45],w:m.l.w+.24,h:m.l.h+.34,d:.1},1);meterAt.set(WASH,.05,-m.l.h/2-.12);shown='';
        soap.visible=true;soap.position.set(WASH+m.l.w*.32,.03,m.l.h*.3);hand.copy(soap.position);
        c.task('Now the soap: rub the stains out.','Cold water and mild soap. Heat can make a wine stain stay.');
        c.dock([{text:'Rub a stain',kind:'primary',act:()=>{const s=m.stains.reduce((a,b)=>b.left>a.left?b:a);hand.set(WASH+s.x,.03,-s.y);rub(s.x,s.y,.3);}}],{columns:1});
      }
      let foam=0;
      function rub(x,y,move){
        if(stage!=='wash'||busy)return;
        const taken=practiceStainRub(stained.stains,x,y,move);
        if(S.clock-foam>.09){foam=S.clock;S.bit(V(WASH+x+(Math.random()-.5)*.12,.05,-y+(Math.random()-.5)*.12),V((Math.random()-.5)*.12,.12,(Math.random()-.5)*.12),{colour:'#ffffff',size:.016+Math.random()*.012,life:.9,fall:0,opacity:.85});}
        if(taken&&S.clock-heard>.3){heard=S.clock;sound('swish');}
        for(const s of stained.stains){s.mat.opacity=s.left;s.mesh.visible=s.left>.02;}
        if(stained.stains.every(s=>s.left<.06)){
          busy=true;press=null;for(const s of stained.stains)s.mesh.visible=false;c.cue('ok');c.dock([],{passing:true});c.task('','');
          const more=spotted.length;c.say(more?'Clean! Now the next one.':'Clean! The other linens are washed too, by themselves and not with other laundry.','ok');meter.mark('off');
          go(more?1300:2300,()=>{c.say('');if(more){stained.g.visible=false;wash();return;}soap.visible=false;for(const m of cloths)m.g.visible=false;index=0;ironing();});
        }
      }

      // ---------- 4: ironing ----------
      let heard=0,steam=0,row=0,scorched=0,auto=null;const ironAt=V(),last={x:0,y:0,on:false};
      function tableView(m,ms){lightAt(0);const w=Math.max(m.l.w,.6),h=Math.max(m.l.h,.56);S.view({at:[0,0,stage==='iron'?.12:0],dir:[0,1,.5],w:w+.2,h:h+(stage==='iron'?.62:.3),d:.1},ms);}
      const rest=()=>V(cloth.l.w/2-.12,.012,cloth.l.h/2+.25);
      function ironing(){
        cloth=cloths[index];const m=cloth,l=m.l;stage='iron';busy=true;press=null;auto=null;row=0;last.on=false;c.progress(3+index*2,TOTAL);
        m.face(false);m.g.visible=true;m.g.position.set(.1,.3,1.3);m.g.scale.setScalar(.2);iron.visible=stand.visible=true;
        ironAt.copy(rest());iron.position.copy(ironAt);stand.position.set(ironAt.x,.002,ironAt.z);
        S.fly(m.g,{at:V(0,.002,0),scale:1,lift:.15},750,()=>{busy=false;});sound('linen');
        tableView(m,index?900:1);meterAt.set(0,.05,-l.h/2-.13);shown='';
        tellIron();
      }
      function tellIron(){
        const l=cloth.l;c.task('Iron the '+l.name+', still a little damp.',l.cross&&cloth.kind==='corporal'?'Cross side down. '+l.iron:l.iron);
        c.dock([{text:'Iron one strip',act:strip}],{columns:1});
      }
      // The button draws one strip across the cloth, from one side to the other.
      function strip(){
        if(stage!=='iron'||busy||auto||press)return;
        const l=cloth.l,n=Math.max(1,Math.ceil(l.h/.16)),y=l.h/2-(row%n+.5)*l.h/n;row++;auto={x:-l.w/2-.03,y,to:l.w/2+.03};
      }
      function workIron(x,y,dt){
        const m=cloth,move=last.on?Math.hypot(x-last.x,y-last.y):0,r=practiceIronStroke(m.iron,{x,y,move,seconds:dt});
        last.x=x;last.y=y;last.on=true;
        if(r.taken>1e-4){m.draw();if(S.clock-heard>.26){heard=S.clock;sound('ironing');}if(S.clock-steam>.16&&!calm){steam=S.clock;S.bit(V(x+(Math.random()-.5)*.16,.05,-y+(Math.random()-.5)*.16),V((Math.random()-.5)*.1,.3,-.05),{colour:'#ffffff',size:.012,grow:.05,life:.8,fall:0,opacity:.3});}}
        if(r.event==='warn'){c.cue('tick');c.say('Keep the iron moving!','hint');}
        if(r.event==='scorch'){
          c.cue('bad');c.say('The iron rested too long: a brown mark.','bad');
          const t=S.picture(96,96,(g,w)=>{const f=g.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);f.addColorStop(0,'rgba(150,92,38,.62)');f.addColorStop(.7,'rgba(170,112,52,.4)');f.addColorStop(1,'rgba(170,112,52,0)');g.fillStyle=f;g.fillRect(0,0,w,w);});
          const p=S.part(m.g,new THREE.PlaneGeometry(.2,.27),S.ownMat({map:t,transparent:true,depthWrite:false},false),x,.02,-y,-Math.PI/2);p.castShadow=false;(m.marks=m.marks||[]).push(p);
        }
        const left=practiceIronLeft(m.iron);measure('Smooth ',left.smooth);if(left.clean)ironed();
      }
      function ironed(){
        const m=cloth,burnt=m.iron.scorch.length;busy=true;press=null;auto=null;last.on=false;m.iron.done=true;c.cue('ok');meter.mark('off');
        if(burnt)scorched++;
        c.dock([],{passing:true});c.task('','');c.say(burnt?'Smooth. This time the brown mark comes off.':'Smooth.','ok');
        const before=m.iron.r.slice(),bits=m.marks||[];
        S.tween(420,k=>{for(let i=0;i<before.length;i++)m.iron.r[i]=before[i]*(1-k);for(const p of bits)p.material.opacity=1-k;m.draw();},()=>{m.iron=null;for(const p of bits)p.visible=false;m.draw();});
        const from=iron.position.clone(),to=V(1.7,.4,-1.2);S.tween(700,k=>{iron.position.lerpVectors(from,to,smooth(k));},()=>{iron.visible=stand.visible=false;});
        go(900,()=>{c.say('');if(m.l.folds.length)folding();else keep();});
      }

      // ---------- 5: folding ----------
      let side='',off=0,goal=0,moving='',slips={side:0,order:0,place:0},quiet=0,turning=false;
      const amber=S.ownMat({color:'#ff9d1e',transparent:true,opacity:.95}),green=S.ownMat({color:'#22b866',transparent:true,opacity:.8,depthWrite:false});
      const edgeBar=S.box(S.scene,1,.008,.016,amber,0,.02,0),line=S.box(S.scene,1,.004,.02,green,0,.02,0);edgeBar.visible=line.visible=false;edgeBar.castShadow=line.castShadow=false;
      const finger=S.group(),tip=S.ownMat({color:'#ffffff',transparent:true,opacity:0,depthTest:false}),rim=S.ownMat({color:'#1e569c',transparent:true,opacity:0,depthTest:false});
      for(const [shape,mat,n] of [[new THREE.CircleGeometry(.04,28),tip,20],[new THREE.RingGeometry(.04,.054,32),rim,21]])S.part(finger,shape,mat,0,0,0,-Math.PI/2).renderOrder=n;
      const next=()=>practiceLinenNext(cloth.state),folded=()=>!next().length;
      function folding(){
        stage='fold';busy=false;side=moving='';off=goal=0;slips={side:0,order:0,place:0};quiet=0;turning=false;press=null;c.progress(4+index*2,TOTAL);tableView(cloth,700);tellFold();
      }
      function tellFold(){
        const s=cloth.state,l=cloth.l,n=s.used.length,done=folded();let text='Fold the '+l.name+'.',detail='';
        if(hints()){
          if(done){text='Now turn it over.';detail='Then the cross is on top.';}
          else if(!practiceLinenSideOk(s)){text='Turn the '+l.name+' over first.';detail=l.side;}
          else{
            const list=next(),third=!(l.half&&list.includes('left'));
            text=(list.length>1?'Fold one '+(list[0]==='left'?'side':'long edge')+' over':'Fold the '+SIDES[list[0]].edge+' over')+(third?', to a third.':', to the other end.');
            detail=n?'Pull the orange edge to the green line.':l.up===null?'Pull the orange edge to the green line.':l.up?'The cross side is up. Pull the orange edge to the green line.':'The cross side is down. Pull the orange edge to the green line.';
          }
        }else detail=n?'What comes next?':'Which side must be up? Which edge goes first?';
        c.task(text,detail);
        c.dock([...['right','bottom','top','left'].map(id=>({text:SIDES[id].arrow,aria:SIDES[id].aria,id,act:()=>run(id)})),{text:'Turn it over',id:'turn',kind:'wide'+(hints()&&(done||!practiceLinenSideOk(s))?' primary':''),act:turn}],{columns:4});
      }
      // Whether this edge may go over now. If not, it says why.
      function may(id){
        const s=cloth.state,l=cloth.l;
        if(folded()){c.cue('bad');c.say('All the folds are there. Look which side should be up.','hint');return false;}
        if(!s.used.length&&!practiceLinenSideOk(s)){slips.side++;c.cue('bad');c.say(l.side,'bad');return false;}
        if(!next().includes(id)){slips.order++;c.cue('bad');c.say(s.used.includes(id)?'That edge is folded already.':l.order,'bad');return false;}
        c.say('');return true;
      }
      function run(id){
        if(stage!=='fold'||busy||moving||press)return;
        if(!may(id))return;
        side=id;off=0;goal=practiceLinenWay(cloth.state,id);moving='auto';sound('linen');
      }
      function turn(){
        if(stage!=='fold'||busy||moving||press)return;
        const m=cloth,s=m.state,done=folded();
        if(!done&&s.used.length){c.cue('bad');slips.side++;c.say('Not now: first the folds.','bad');return;}
        busy=true;c.say('');sound('linen');turning=true;
        const y0=m.g.position.y,lift=Math.max(.2,(s.box.right-s.box.left)/2),mid=(s.box.right+s.box.left)/2,high=done?s.high+.004:0;
        S.tween(850,k=>{const a=smooth(k)*Math.PI;m.body.rotation.z=a;m.body.position.x=mid-mid*Math.cos(a);m.body.position.y=Math.sin(a)*lift+high*smooth(k);},()=>{
          turning=false;busy=false;
          if(done){m.turned=true;finishFold();return;}
          m.body.rotation.z=0;m.body.position.set(0,0,0);m.g.position.y=y0;m.face(!s.up);tellFold();
        });
      }
      function settle(){
        const s=cloth.state;practiceLinenAdd(s,side);cloth.active=null;cloth.draw();side=moving='';off=goal=0;c.cue('tick');quiet=0;
        // The view comes closer as the cloth gets smaller, but keeps room for the line and the fingers.
        const b=s.box,w=b.right-b.left,h=b.top-b.bottom;S.view({at:[(b.left+b.right)/2,0,-(b.top+b.bottom)/2],dir:[0,1,.5],w:Math.max(.62,w+.26),h:Math.max(.5,h+.3),d:.1},700);
        if(!folded()){tellFold();return;}
        if(cloth.l.turn){
          if(hints()){busy=true;c.dock([],{passing:true});go(350,()=>{busy=false;tellFold();});}else tellFold();
        }else finishFold();
      }
      function finishFold(){
        const m=cloth,l=m.l;busy=true;c.cue('ok');sound('linen');
        if(l.side)marks.push({points:slips.side?0:1,of:1,text:The(l.name)+': '+l.side.charAt(0).toLowerCase()+l.side.slice(1)});
        marks.push({points:slips.order?0:1,of:1,text:The(l.name)+': '+l.order.charAt(0).toLowerCase()+l.order.slice(1)});
        marks.push({points:slips.place>1?0:1,of:1,text:The(l.name)+': '+l.folded.charAt(0).toLowerCase()+l.folded.slice(1),ref:m.kind==='corporal'?LINEN_CARE:''});
        const b=m.state.box;S.burst(V((b.left+b.right)/2,.1,-(b.top+b.bottom)/2),'#fff3c0',14);
        S.view({at:[(b.left+b.right)/2,0,-(b.top+b.bottom)/2],dir:[0,1,.6],w:.62,h:.6,d:.1},800);
        c.task(The(l.name)+' is ready.','');c.say(l.folded,'ok');c.next(()=>{c.say('');away();},index+1<cloths.length?'Next linen':'Put them away');
      }

      // ---------- the linens that are not folded ----------
      function keep(){
        const m=cloth,store=m.l.store;stage='keep';busy=false;c.progress(4+index*2,TOTAL);
        m.face(true);
        c.task(store.ask,'');
        ask(store.options,id=>id===store.right,(id,right,first)=>{
          if(!right){c.say('That makes creases. Think of what it is used for.','bad');return;}
          busy=true;marks.push({points:first?1:0,of:1,text:store.why});c.say(store.why,'ok');c.task('','');c.dock([],{passing:true});sound('linen');
          if(store.right==='roll'){
            const l=m.l;tube.visible=true;m.roll=0;
            S.tween(1900,k=>{m.roll=smooth(k)*.93;m.draw();tube.position.set(l.w/2-m.roll*l.w,LINEN_TUBE+l.w*.006,0);},()=>c.next(()=>{c.say('');away();},index+1<cloths.length?'Next linen':'Put them away'));
          }else{
            stiff.visible=true;const from=V(-.8,.02,0);
            S.tween(1100,k=>{m.g.position.y=.002+Math.sin(Math.min(1,k*1.4)*Math.PI/2)*.13*(k<.7?1:1-(k-.7)/.3);stiff.position.lerpVectors(from,V(0,.012,0),smooth(clamp(k/.7,0,1)));},()=>{m.g.position.y=.021;c.next(()=>{c.say('');away();},index+1<cloths.length?'Next linen':'Put them away');});
          }
        });
      }

      // ---------- the shelf ----------
      const SHELF=5,shelf=S.group(S.scene,SHELF,0,0);S.box(shelf,2.3,.03,1.5,S.mat('#4f7a63','cloth'),0,-.017,0).receiveShadow=true;
      function away(){
        const m=cloth;busy=true;const n=cloths.length,b=m.state.box,x=SHELF+(n>3?[-.36,.36,-.36,.36][index]:(index-(n-1)/2)*.62),z=n>3?(index<2?-.36:.42):0;
        const mid=V((b.left+b.right)/2,0,-(b.top+b.bottom)/2);let extra=null;
        if(m.kind==='pall')extra=stiff;if(m.kind==='altar')extra=tube;
        if(extra)m.g.attach(extra);
        if(m.kind==='altar'){mid.set(-m.l.w/2+.1,0,0);m.g.rotation.y=0;}
        S.fly(m.g,{at:V(1.9,.5,-.9),scale:.6,lift:.1},550,()=>{
          const k=m.kind==='altar'?.78:1.12;m.g.scale.setScalar(k);m.g.position.set(x-mid.x*k,.006,z-mid.z*k);
          index++;if(index<cloths.length)ironing();else finale();
        });
      }
      function finale(){
        over=true;stage='end';marks.push({points:cloths.length-scorched,of:cloths.length,text:'Keep the iron moving, or it leaves a brown mark on the linen.'});c.progress(TOTAL,TOTAL);lightAt(SHELF);const n=cloths.length;
        S.view({at:[SHELF,0,0],dir:[0,1,.7],w:n>3?1.6:2.05,h:n>3?1.75:1,d:.15},1);c.task('Ready for the next Mass.','');c.cue('ok');
        cloths.forEach((m,i)=>S.spot(V(SHELF+(n>3?[-.36,.36,-.36,.36][i]:(i-(n-1)/2)*.62),.02,(n>3?(i<2?-.36:.42):0)+.3),m.l.name.charAt(0).toUpperCase()+m.l.name.slice(1),null,{kind:'tag'}));
        S.burst(V(SHELF,.2,0),'#ffe27a',26);
        c.later(2600,()=>c.finish({...practicePalmResult(marks),note:'These folds are common ones, not a law. Ask how your own parish does it.'}));
      }

      // ---------- every frame ----------
      function foldHelp(dt){
        const s=cloth?.state,show=stage==='fold'&&!busy&&hints()&&!folded()&&practiceLinenSideOk(s),list=show?next():[];
        edgeBar.visible=show&&!side;line.visible=show;
        if(!show){tip.opacity=rim.opacity=0;finger.visible=false;return;}
        const id=side||list[0],flat=id==='left'||id==='right',b=s.box,sign=id==='right'||id==='top'?1:-1,at=b[id]-sign*practiceLinenWay(s,id),up=s.high+.012;
        const cx=(b.left+b.right)/2,cy=(b.top+b.bottom)/2,long=flat?b.top-b.bottom:b.right-b.left;
        // The edge that comes over covers the line, so the line reaches out on both sides.
        for(const [m,p,more] of [[edgeBar,b[id],0],[line,at,.12]]){m.position.set(flat?p:cx,up,flat?-cy:-p);m.rotation.y=flat?Math.PI/2:0;m.scale.x=long+more;}
        amber.opacity=.7+.3*Math.sin(S.clock*5);
        quiet=side||press?0:quiet+dt;const k=(quiet-.6)/1.5%1.35,on=quiet>.6&&k<1?Math.sin(Math.PI*k):0;tip.opacity=on*.75;rim.opacity=on;finger.visible=on>.01;
        const p=b[id]+(at-b[id])*smooth(clamp(k,0,1));finger.position.set(flat?p:cx,up+.05,flat?-cy:-p);
      }
      const loft=()=>Math.min(.15,(side==='left'||side==='right'?cloth.l.w:cloth.l.h)*.26);
      let bend=0;
      function moveFold(dt){
        if(stage!=='fold'||!side)return;
        const way=practiceLinenWay(cloth.state,side);
        if(moving==='auto'){off=Math.min(way,off+dt*Math.max(.7,way*1.25));bend+=(loft()-bend)*Math.min(1,dt*9);if(off>=way)moving='settle';}
        else if(moving==='settle'){off+=(way-off)*Math.min(1,dt*10);bend*=Math.exp(-dt*11);if(Math.abs(off-way)<.002&&bend<LINEN_FLAT*1.15){settle();return;}}
        else if(moving==='back'){off*=Math.exp(-dt*9);if(off<.004){side=moving='';off=0;cloth.active=null;cloth.draw();return;}}
        else{off+=(goal-off)*Math.min(1,dt*18);bend+=(loft()-bend)*Math.min(1,dt*9);}
        cloth.active=practiceLinenFold(cloth.state,side,off,bend);cloth.draw();
      }
      const spotAt=(x,y)=>{const p=S.onPlane(x,y,ground);return p?[p.x,-p.z]:null;};
      const lift=()=>c.mouse?0:LIFT;
      const point={x:0,y:0};

      washView(1);sort();
      return {
        down(x,y){
          point.x=x;point.y=y;
          // While a question stands, a touch is a tap on a thing in the scene.
          if(over||stage==='pour'||stage==='sort'||stage==='keep')return false;
          if(busy)return true;
          if(stage==='fold'){if(!moving){const p=spotAt(x,y);if(p)press={x,y,from:p,side:''};}return true;}
          press={x,y};if(stage==='iron'){auto=null;last.on=false;}
          if(stage==='rinse'||stage==='wash')press.at=spotAt(x,y);
          return true;
        },
        move(x,y){
          point.x=x;point.y=y;if(!press||busy)return;
          const p=spotAt(x,y);if(!p)return;
          if(stage==='rinse'){hand.set(p[0],0,-p[1]);const m=Math.hypot(p[0]-press.at[0],p[1]-press.at[1]);press.at=p;press.far=(press.far||0)+m;if(press.far>.35){press.far=0;sound('swish');}stir(Math.min(.05,m*.17));}
          else if(stage==='wash'){hand.set(p[0],.03,-p[1]);const m=Math.min(.12,Math.hypot(p[0]-press.at[0],p[1]-press.at[1]));press.at=p;if(m>0)rub(p[0]-WASH,p[1],m);}
          else if(stage==='fold'&&!moving){
            const dx=p[0]-press.from[0],dy=p[1]-press.from[1];
            if(!press.side){
              if(Math.hypot(x-press.x,y-press.y)<9)return;
              const id=Math.abs(dx)>Math.abs(dy)?(dx>0?'left':'right'):dy>0?'bottom':'top',b=cloth.state.box;
              const flat=id==='left'||id==='right',mid=flat?(b.left+b.right)/2:(b.top+b.bottom)/2,part=(press.from[flat?0:1]-mid)*(id==='right'||id==='top'?1:-1),half=(flat?b.right-b.left:b.top-b.bottom)/2;
              if(part<-half*.15){c.say('Take hold of an edge and pull it over the cloth.','hint');press=null;return;}
              if(!may(id)){press=null;return;}
              press.side=side=id;off=goal=0;bend=0;press.from=p;sound('linen');return;
            }
            const [gx,gy]=SIDES[press.side].go,way=practiceLinenWay(cloth.state,press.side);
            goal=clamp(dx*gx+dy*gy,0,way*1.3);
          }
        },
        up(){
          const p=press;press=null;last.on=false;if(!p||stage!=='fold'||!p.side||moving)return;
          const s=cloth.state,way=practiceLinenWay(s,side),fit=practiceLinenPlace(s,side,goal,strict);
          if(fit==='ok'){moving='settle';return;}
          moving='back';
          if(goal>way*.2){slips.place++;c.cue('tick');c.say((fit==='short'?'Not far enough: ':'Too far: ')+(cloth.l.half&&(side==='left'||side==='right')?'the ends must meet.':'all three parts must be the same size.'),'hint');}
        },
        cancel(){press=null;last.on=false;if(stage==='fold'&&side&&!moving)moving='back';},
        leave(){this.cancel();auto=null;},
        hover(x,y){
          point.x=x;point.y=y;if(busy||over)return '';
          if(stage==='pour')return S.hitAt(x,y)?'pointer':'';
          if(stage==='iron')return 'none';
          return stage==='fold'||stage==='rinse'||stage==='wash'?'grab':'';
        },
        key(k){
          const id={ArrowUp:'bottom',ArrowDown:'top',ArrowLeft:'right',ArrowRight:'left'}[k];if(!id||stage!=='fold')return false;
          run(id);return true;
        },
        hints(){quiet=0;if(stage==='fold'&&!busy&&!moving)tellFold();},
        update(dt){
          if(stage==='rinse'){
            measure('Rinsed ',rinsed);meter.mark('off',busy);
            wet.forEach((h,i)=>{const a=S.clock*(press?2.4:.5)+i*2.2,r=.11+.03*Math.sin(S.clock+i),x=Math.cos(a)*r+clamp(hand.x-bowl.g.position.x,-.16,.16)*.5,z=Math.sin(a)*r+clamp(hand.z-bowl.g.position.z,-.16,.16)*.5,k=Math.min(1,dt*3);h.position.x+=(x-h.position.x)*k;h.position.z+=(z-h.position.z)*k;h.rotation.y+=dt*(press?1.6:.2);});
            bowl.mat.color.copy(S.tint('#a9d3e6')).lerp(S.tint('#d9b3bd'),rinsed*.6);
          }
          for(const r of rings){r.at+=dt;r.m.scale.setScalar(.03+r.at*.16);r.m.material.opacity=Math.max(0,.55-r.at*.55);if(r.at>1)bowl.g.remove(r.m);}
          while(rings.length&&rings[0].at>1)rings.shift();
          if(stage==='wash'){
            measure('Clean ',1-stained.stains.reduce((n,s)=>n+s.left,0)/stained.stains.length);meter.mark('off',busy);
            const k=Math.min(1,dt*18);soap.position.x+=(hand.x-soap.position.x)*k;soap.position.z+=(hand.z-soap.position.z)*k;
          }
          if(stage==='iron'){
            meter.mark('off',busy);
            if(!busy){
              measure('Smooth ',practiceIronLeft(cloth.iron).smooth);
              const p=auto?null:spotAt(point.x,point.y-lift()),held=press&&p,reach=cloth.l;let aim=rest(),down=false;
              if(auto){auto.x=Math.min(auto.to,auto.x+dt*1.15);aim=V(auto.x,.004,-auto.y);down=true;}
              else if(held){aim=V(clamp(p[0],-reach.w/2-.06,reach.w/2+.06),.004,-clamp(p[1],-reach.h/2-.06,reach.h/2+.06));down=true;}
              else if(c.mouse&&p&&Math.abs(p[0])<reach.w/2+.1&&Math.abs(p[1])<reach.h/2+.1)aim=V(p[0],.07,-p[1]);
              ironAt.lerp(aim,Math.min(1,dt*20));iron.position.copy(ironAt);
              // It only irons once it has come down on the cloth.
              if(down&&ironAt.y<.016)workIron(ironAt.x,-ironAt.z,dt);else last.on=false;
              if(auto&&auto.x>=auto.to&&Math.abs(ironAt.x-auto.to)<.03){auto=null;last.on=false;}
            }
          }
          moveFold(dt);foldHelp(dt);
        }
      };
    }
  };
  return {MG28:linen};
})());
