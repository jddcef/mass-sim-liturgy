'use strict';
// MG27: Candles and brass. Old wax is cut off a candle with a knife or a little saw, then its candlestick is rubbed with
// polish and with a cloth until it shines. It follows the same pattern as mass-game-practice-candles.js, from which it has
// the skin of the wax. What the tools do is in mass-game-logic.js (practiceTrim..., practiceBrass...); here are the
// models, the hand and the shine.
Object.assign(PracticeGames,(()=>{
  const {F,GOLD,waxSkin,easterPicture}=PracticeGames.tools;
  const TABLE=.86,DISC=.05,TAU=Math.PI*2,LIFT=46;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=k=>k*k*(3-2*k);
  const sound=(name,...args)=>{if(typeof GameAudio!=='undefined')try{GameAudio[name](...args);}catch{}};

  // ---------- the brass ----------
  // What polished brass shows: the sacristy, with its window, the lamp and somebody who looks in.
  function mirror(S){
    const t=S.picture(512,256,(x,w,h)=>{
      let g=x.createLinearGradient(0,0,0,h);
      for(const [at,c] of [[0,'#fff6df'],[.3,'#e8d6b4'],[.5,'#b99a70'],[.56,'#5d3f28'],[.8,'#7a5334'],[1,'#2a1a10']])g.addColorStop(at,c);
      x.fillStyle=g;x.fillRect(0,0,w,h);
      x.fillStyle='#5a3b22';x.fillRect(20,70,60,75);x.fillRect(440,60,50,85);x.fillStyle='#3a2414';x.fillRect(48,74,3,68);
      // The window is in front of the brass, a little to the left.
      x.shadowColor='#ffffff';x.shadowBlur=14;x.fillStyle='#ffffff';x.fillRect(172,34,52,84);x.shadowBlur=0;
      x.fillStyle='#bfe0f5';x.fillRect(177,40,42,72);x.fillStyle='#ffffff';x.fillRect(195,36,5,80);x.fillRect(174,72,48,5);
      x.fillStyle='#fff3c4';x.shadowColor='#ffdf8a';x.shadowBlur=18;x.beginPath();x.arc(352,62,11,0,7);x.fill();x.shadowBlur=0;
      x.fillStyle='#f4ead6';x.beginPath();x.moveTo(262,178);x.quadraticCurveTo(264,120,284,117);x.quadraticCurveTo(306,120,308,178);x.fill();
      x.fillStyle='#a9714b';x.beginPath();x.arc(285,100,15,0,7);x.fill();x.fillStyle='#2f1d12';x.beginPath();x.arc(285,95,16,Math.PI,0);x.fill();
      x.fillStyle='#1d120b';x.fillRect(279,98,3,4);x.fillRect(289,98,3,4);x.strokeStyle='#1d120b';x.lineWidth=2;x.beginPath();x.arc(285,103,6,.3,2.8);x.stroke();
    });
    t.wrapS=THREE.RepeatWrapping;return t;
  }
  // Tarnished, smeared and shining brass in one material: the red of `mask` is the tarnish, its green the film of polish.
  // The colours are worked out as they look on the screen, so there is no tone mapping behind it.
  const VERTEX='varying vec2 at;varying vec3 n;varying vec3 p;void main(){at=uv;n=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
  const FRAGMENT=['uniform sampler2D mask,room;uniform float hint,light;varying vec2 at;varying vec3 n;varying vec3 p;',
    'float rough(vec2 q){return fract(sin(dot(floor(q),vec2(12.98,78.23)))*43758.5);}',
    'void main(){vec3 N=normalize(n),I=normalize(p-cameraPosition),R=reflect(I,N);vec4 m=texture2D(mask,at);',
    'vec2 e=vec2(.5+atan(R.x,-R.z)/6.28318+.5,.5+asin(clamp(R.y,-1.,1.))/3.14159);',
    'vec3 seen=texture2D(room,vec2(fract(e.x),e.y),-8.).rgb;float edge=pow(1.-max(0.,dot(-I,N)),3.);',
    'vec3 shine=seen*mix(vec3(1.,.8,.4),vec3(1.,.95,.78),smoothstep(.75,1.,seen.r*seen.b))+vec3(.1,.07,.01)+edge*.16;',
    'float sun=max(0.,dot(N,normalize(vec3(-.45,.75,.8)))),side=.4+.6*sun;',
    'float grain=rough(at*vec2(190.,240.))*.5+rough(at*vec2(70.,90.))*.5;',
    'vec3 dull=mix(vec3(.42,.31,.15),vec3(.25,.23,.15),clamp(m.r*1.5-.7+grain*.3,0.,1.))*(side+.12)*1.12;',
    'vec3 film=mix(vec3(.86,.83,.76),vec3(.44,.42,.42),clamp(.25+m.g*.75+grain*.2,0.,1.))*(side+.1);',
    'vec3 c=mix(shine,dull,smoothstep(.04,.6,m.r));c=mix(c,film,smoothstep(.03,.75,m.g)*.88);',
    'c=mix(c,vec3(.35,.68,1.),hint*smoothstep(.12,.4,max(m.r,m.g))*.5);gl_FragColor=vec4(c*light,1.);}'].join('\n');
  function brassModel(S,state,room,parent=null){
    const g=S.group(parent),m=state.columns,data=new Uint8Array(state.t.length*4).fill(255);
    const mask=S.own(new THREE.DataTexture(data,m,state.rows,THREE.RGBAFormat));
    mask.wrapS=THREE.RepeatWrapping;mask.minFilter=mask.magFilter=THREE.LinearFilter;
    const mat=S.own(new THREE.ShaderMaterial({uniforms:{mask:{value:mask},room:{value:room},hint:{value:0},light:{value:1}},vertexShader:VERTEX,fragmentShader:FRAGMENT,side:THREE.DoubleSide}));
    mat.toneMapped=false;
    const shape=new THREE.LatheGeometry(state.points.map(([r,y])=>new THREE.Vector2(r,y)),48),body=S.part(g,shape,mat);
    const [r,h]=state.points[state.points.length-1];
    S.lathe(g,[[r,h],[r-.018,h],[r-.03,h-.025],[0,h-.03]],S.mat(GOLD,'gold'));S.tube(g,.018,.02,.03,S.mat(GOLD,'gold'),0,h-.015,0);
    const draw=()=>{for(let k=0;k<state.t.length;k++){data[k*4]=state.t[k]*255;data[k*4+1]=state.g[k]*255;}mask.needsUpdate=true;};draw();
    return {g,body,mat,draw,state,height:h-.03};
  }

  // ---------- the tools; what touches is at the origin ----------
  const TOOLS={
    knife(S){
      const g=S.group(),b=S.group(g);b.rotation.set(.35,-.35,-.2);
      const blade=new THREE.Shape();blade.moveTo(-.1,.0);blade.quadraticCurveTo(-.08,.05,.02,.055);blade.lineTo(.15,.055);blade.lineTo(.15,0);blade.closePath();
      S.part(b,new THREE.ExtrudeGeometry(blade,{depth:.007,bevelEnabled:false}),S.mat('#dfe5ea','silver'),0,0,-.003);
      S.tube(b,.026,.026,.02,S.mat(GOLD,'gold'),.158,.03,0,0,0,Math.PI/2);S.tube(b,.024,.03,.24,S.mat('#7a4a28','wood'),.285,.03,0,0,0,Math.PI/2);S.ball(b,.03,S.mat('#7a4a28','wood'),.405,.03,0);
      return g;
    },
    saw(S){
      const g=S.group(),b=S.group(g);b.rotation.set(.16,-.12,0);
      const teeth=new THREE.Shape();teeth.moveTo(-.32,.05);for(let i=0;i<=40;i++)teeth.lineTo(-.32+i*.016,i%2?.0:.011);teeth.lineTo(.32,.05);teeth.closePath();
      S.part(b,new THREE.ExtrudeGeometry(teeth,{depth:.005,bevelEnabled:false}),S.mat('#d5dce2','silver'),0,0,-.002);
      S.box(b,.66,.022,.02,S.mat('#8d959e','silver'),0,.055,0);S.tube(b,.024,.028,.2,S.mat('#a5322c','wood'),.42,.045,0,0,0,Math.PI/2);S.ball(b,.029,S.mat('#a5322c','wood'),.52,.045,0);
      return g;
    },
    pad(S,colour){
      const g=S.group(),shape=new THREE.SphereGeometry(1,36,24),pos=shape.attributes.position;
      // A crumpled cloth: folds that all run to its middle.
      for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),a=Math.atan2(y,x),k=1+.09*Math.sin(a*7+z*3)+.05*Math.sin(a*13-z*7)-.03*Math.cos(x*9);pos.setXYZ(i,x*k,y*k,z);}
      shape.computeVertexNormals();
      const mat=S.ownMat({color:colour,roughness:.95},false),m=S.part(g,shape,mat,0,0,.03);m.scale.set(.085,.072,.036);
      const tail=S.part(g,shape.clone(),mat,.045,-.05,.055);tail.scale.set(.055,.045,.03);tail.rotation.z=-.7;
      g.userData.mat=mat;return g;
    }
  };

  const clean={
    how:['Turn the candle by dragging beside it, or with the two arrows. Stroke the drips and the rim with the tool to cut them off.',
      'Cold wax is hard: go gently, or a piece breaks out. Light the candle for a while and the wax gets soft. Blow it out before you cut.',
      'Then rub the candlestick: polish loosens the tarnish, the cloth brings out the shine. Turn the cloth over when it is black.'],
    note:'Brass that is lacquered is not polished, because polish can harm the lacquer: it is washed with warm water and soap. Ask your sacristan before you polish anything in church.',
    hints:true,
    start(c){
      const S=c.S,V=S.V,rules=c.rules||{},units=rules.units||1,calm=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const kind=rules.candle||'small',easter=kind==='easter';
      const candles=Array.from({length:units},(_,i)=>practiceTrim(kind,c.seed+i,{drips:rules.drips||4,saw:!!rules.saw}));
      const sticks=Array.from({length:units},(_,i)=>practiceBrass(rules.stick||'plain',c.seed+i,{soil:rules.soil||1}));
      PracticeStage.church(S,{wall:-1.9,step:false,crucifix:false});
      const table=F.table(S,2.75,false);table.position.y=TABLE-table.userData.top;S.scene.add(table);
      const cloth=S.box(S.scene,1.5,.012,.6,S.mat('#e8dcc0','cloth'),0,TABLE+.004,.0);cloth.receiveShadow=true;
      // The sacristy behind the table.
      const cupboard=F.cupboard(S);S.box(S.scene,7,3.4,.04,S.mat('#93a6ad'),0,1.7,-1.86);cupboard.position.set(-1.28,.35,-1.55);cupboard.scale.setScalar(1.15);S.scene.add(cupboard);
      const robes=PracticeStage.Props.vestments(S,'#2f7a4c');robes.position.set(.98,.98,-1.7);robes.scale.setScalar(1.1);robes.traverse(o=>{o.receiveShadow=false;});S.scene.add(robes);
      S.box(S.scene,1.1,.05,.05,S.mat('#6a4226','wood'),.98,2.06,-1.7);
      const room=mirror(S);

      // The turning board, with arrows on its edge.
      const board=S.group(S.scene,0,TABLE,0);
      S.part(board,new THREE.CylinderGeometry(.27,.28,DISC-.012,56),S.mat('#8a5a34','wood'),0,DISC/2+.004,0);
      const arrows=S.picture(256,256,(x,w)=>{
        x.clearRect(0,0,w,w);x.strokeStyle=x.fillStyle='#fff3cf';x.lineWidth=9;
        for(const a of [.5,3.64]){x.beginPath();x.arc(w/2,w/2,108,a,a+1.9);x.stroke();const e=a+1.95,px=w/2+Math.cos(e)*108,py=w/2+Math.sin(e)*108;x.save();x.translate(px,py);x.rotate(e+Math.PI/2);x.beginPath();x.moveTo(16,0);x.lineTo(-8,-15);x.lineTo(-8,15);x.fill();x.restore();}
      });
      S.part(board,new THREE.CircleGeometry(.27,56),S.ownMat({map:arrows,transparent:true,opacity:.8,depthWrite:false}),0,DISC+.001,0,-Math.PI/2);

      // ---------- the models ----------
      const REST=[[-.72,-.24],[.72,-.24]],lights=[];
      const waxModel=candles.map((k,i)=>{
        const g=S.group(S.scene),mat=S.ownMat({color:easter?'#ffffff':'#fff7e2',...(easter?{map:easterPicture(S)}:{}),roughness:.62,vertexColors:true,side:THREE.DoubleSide},false);
        const old=(q,j,y)=>clamp((k.wax.r[q]-k.radius)/(k.radius*.1),0,1)||(y>k.wax.middle+.004?.55:0);
        const skin=waxSkin(S,g,mat,{rows:k.wax.rows,columns:k.wax.columns,old});skin.draw(k.wax);
        const wick=S.tube(g,.0055,.0065,.07,S.mat('#2f241a'),0,k.wax.middle+.03,0);wick.castShadow=false;
        const fire=PracticeStage.flame(S,g,k.wax.middle+.045,.9,false);fire.visible=false;
        g.position.set(REST[0][0]+i*.02,TABLE+.01,REST[0][1]-i*.3);g.visible=i===0;
        // The cut of the saw: a dark groove round the candle that shows more, the deeper it is.
        const m=k.wax.columns,edge=new Float32Array((m+1)*6),deep=new Float32Array((m+1)*8),faces=[];
        for(let j=0;j<m;j++)faces.push(j*2,j*2+1,j*2+2,j*2+2,j*2+1,j*2+3);
        const shape=new THREE.BufferGeometry();shape.setAttribute('position',new THREE.BufferAttribute(edge,3));shape.setAttribute('color',new THREE.BufferAttribute(deep,4));shape.setIndex(faces);
        const groove=S.part(g,shape,S.ownMat({color:'#ffffff',vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide}));groove.frustumCulled=false;
        const cut=()=>{
          const row=Math.min(k.wax.rows-1,Math.round(k.wax.middle/k.wax.step));
          for(let j=0;j<=m;j++){
            const q=j%m,a=q/m*TAU,r=k.wax.r[row*m+q]+.004,left=k.wax.top[q]-k.wax.middle>.001?k.kerf[q]:0;
            for(const e of [0,1]){edge.set([Math.cos(a)*r,k.wax.middle+(e?.004+left*.007:-.004),Math.sin(a)*r],(j*2+e)*3);deep.set([.14,.07,.03,left?.25+left*.7:0],(j*2+e)*4);}
          }
          shape.attributes.position.needsUpdate=shape.attributes.color.needsUpdate=true;
        };cut();groove.visible=k.saw;
        return {g,mat,skin,fire,wick,cut,groove};
      });
      const brass=sticks.map((k,i)=>{const b=brassModel(S,k,room,S.scene);b.g.position.set(REST[1][0],TABLE+.01,REST[1][1]-i*.45);return b;});
      // The number of lights never changes: a new one would stop the picture for a moment on a phone.
      const flameLight=new THREE.PointLight(S.tint('#ffb457'),0,3.5,1.6);S.scene.add(flameLight);
      const tools={knife:TOOLS.knife(S),saw:TOOLS.saw(S),polish:TOOLS.pad(S,'#e9dfc8'),cloth:TOOLS.pad(S,'#f4f1ea')};
      const tin=S.group(S.scene,.47,TABLE+.01,.2);
      S.tube(tin,.075,.075,.05,S.mat('#1f4f8f','silver'),0,.025,0);S.tube(tin,.066,.066,.012,S.mat('#e6dcc2'),0,.052,0);S.ring(tin,.072,.006,S.mat('#d9dde1','silver'),0,.052,0,Math.PI/2);
      for(const t of Object.values(tools)){t.visible=false;t.traverse(o=>{o.castShadow=false;});}

      // Shavings: curls from soft wax and crumbs from cold wax. They fall on the table and lie there.
      const curl=S.own(new THREE.TorusGeometry(.02,.0045,5,14,4.6)),crumb=S.own(new THREE.IcosahedronGeometry(.009,0)),waxMat=S.mat('#f3dfae');
      const scraps=[];
      function scrap(at,soft,out){
        let s=scraps.length<46?null:scraps.find(q=>q.rest>1.5);
        if(!s){if(scraps.length>=60)return;s={m:new THREE.Mesh(crumb,waxMat),v:V(),spin:V()};S.scene.add(s.m);scraps.push(s);}
        s.m.geometry=soft?curl:crumb;s.m.scale.setScalar(.6+Math.random()*.9);s.m.position.copy(at);s.rest=0;
        s.v.set(out.x*.35+(Math.random()-.5)*.4,.15+Math.random()*.4,out.z*.35+.15+Math.random()*.2);s.spin.set(Math.random()*9,Math.random()*9,Math.random()*9);
      }
      function sweep(){for(const s of scraps){const from=s.m.position.clone(),size=s.m.scale.x;S.tween(500,k=>{s.m.position.x=from.x+k*k*.9;s.m.scale.setScalar(Math.max(.001,size*(1-k)));},()=>S.scene.remove(s.m));}scraps.length=0;}

      // ---------- the meter ----------
      const meterAt=V(-.6,0,0),meter=S.spot(meterAt,'',null,{kind:'tag careMeter',alone:true}),label=document.createElement('b'),bar=document.createElement('i'),pin=document.createElement('u');
      bar.append(pin);meter.el.append(label,bar);let shown='';
      function measure(text,value,wax){
        pin.style.left=(clamp(value,0,1)*100).toFixed(1)+'%';
        const now=text+wax;if(now===shown)return;shown=now;label.textContent=text;meter.mark('wax',wax);meter.mark('shine',!wax);meter.w=0;
      }

      // ---------- play ----------
      let unit=0,phase='',busy=true,over=false,tool='knife',turn=0,turnGoal=0,pressing=false,turning=null,keysLeft=0,note=null,docked='',checkAt=0,left=null,heard=0,sparkle=0,stale=false,hoverPoint=null;
      const hand={x:0,y:0,on:false},last={},at=V(),face=V();
      const thing=()=>phase==='wax'?waxModel[unit].g:brass[unit].g,state=()=>phase==='wax'?candles[unit]:sticks[unit];
      const hints=()=>c.hints;
      const doneSteps=()=>unit*2+(phase==='brass'?1:0);
      const base=TABLE+DISC;

      function frameView(ms=800){
        const h=phase==='wax'?candles[unit].height+candles[unit].rim+.16:sticks[unit].points[sticks[unit].rows-1][1]+.12;
        meterAt.y=base+h*.86;
        S.view({at:[0,base+h/2-.01,0],dir:[0,.3,1],w:.7,h:h*1.06,d:.3},ms);
      }
      function begin(next){
        phase=next;busy=true;docked='';left=null;note=null;pressing=false;turning=null;turn=turnGoal=0;last.on=false;checkAt=0;
        tool=next==='wax'?(tool==='saw'&&rules.saw?'saw':'knife'):'polish';
        if(next==='wax'&&rules.saw&&unit===0)tool='saw';
        const g=thing();g.visible=true;g.rotation.y=0;
        S.fly(g,{at:V(0,base,0),lift:.2},700,()=>{busy=false;ask();});
        frameView(unit||next==='brass'?900:1);c.progress(doneSteps(),units*2);ask();
      }
      function direction(){
        // Where the most work is left, seen from the player: 0 in front, positive to the right.
        if(!left)return 0;
        const n=phase==='wax'?TRIM_COLUMNS:BRASS_COLUMNS,local=left.at/n*TAU,a=phase==='wax'?Math.PI/2-(local-turn):local+turn;
        return Math.atan2(Math.sin(a),Math.cos(a));
      }
      function tell(text,seconds=3.2){note={text,left:seconds};ask();}
      function ask(){
        if(over)return;
        let text,hint='';const which=units>1?(unit?'second ':'first '):'';
        if(phase==='wax'){
          const k=candles[unit];
          if(k.lit){text=k.soft<TRIM_COLD?'Let the wax get warm.':k.soft<TRIM_SOFT?'The wax is soft. Blow it out and cut.':'Soft enough! Blow it out.';hint=k.soft>=TRIM_SOFT?'In the red it starts to drip.':'Watch the meter.';}
          else{
            const rim=left&&left.rim>.2&&left.drips<.06;
            const off=left&&left.rim<.05;
            const front=Math.round((Math.PI/2+turnGoal)/TAU*TRIM_COLUMNS),open=[-8,-4,0,4,8].every(d=>k.wax.top[((front+d)%TRIM_COLUMNS+TRIM_COLUMNS)%TRIM_COLUMNS]-k.wax.middle<.002);
            text=tool==='saw'?(!off&&open?'This side is off. Turn the candle.':off?'The rim is off. Take the knife for the drips.':'Saw off the rim: to and fro.'):rim?'Now cut the rim down.':'Trim the old wax off the '+which+k.name+'.';
            if(hints()){
              if(!(tool==='saw'&&off)&&left&&Math.abs(direction())>1.1&&(left.drips<.75||left.rim<.75))hint='Turn it: there is more wax at the back.';
              else if(tool==='saw')hint=off||open?'':k.soft>.45?'Soft wax sticks to the saw. Let it cool, or use the knife.':'Then turn the candle and go on.';
              else hint=k.soft<TRIM_COLD?'Cold wax is hard. Light the candle first to soften it.':'Stroke along the drips and the rim.';
            }
          }
        }else{
          const k=sticks[unit];
          text=tool==='polish'?'Rub the polish on, to and fro.':'Rub with the cloth until it shines.';
          if(k.black&&tool==='cloth')hint='The cloth is black. Turn it over!';
          else if(hints()&&left){
            if(tool==='polish'&&left.tarnish<.06)hint='The tarnish is loose. Take the cloth.';
            else if(tool==='cloth'&&left.film<.05&&left.tarnish>left.film)hint='The dark patches need more polish.';
            else if(Math.abs(direction())>1.3&&left.shine>.12)hint='Turn it: there is more to do at the back.';
            else if(tool==='polish')hint='Go round the whole '+k.name+'.';
          }
        }
        c.task(text,note?note.text:hint);buttons();
      }
      const icons={knife:'<path d="M3 17 L15 5 Q20 3 20 7 L9 17Z" fill="#dfe5ea" stroke="#5b6670"/><path d="M9 17 L4 22" stroke="#7a4a28" stroke-width="4" stroke-linecap="round"/>',
        saw:'<path d="M2 9 H17 V14 L15 12 L13 14 L11 12 L9 14 L7 12 L5 14 L3 12Z" fill="#dfe5ea" stroke="#5b6670"/><path d="M17 11 H22" stroke="#a5322c" stroke-width="5" stroke-linecap="round"/>',
        polish:'<path d="M4 10 H20 V20 H4Z" fill="#1f4f8f"/><ellipse cx="12" cy="10" rx="8" ry="3" fill="#e6dcc2" stroke="#8d959e"/>',
        cloth:'<path d="M4 7 Q9 3 13 7 T21 8 L19 19 Q13 16 11 20 T3 18Z" fill="#f4f1ea" stroke="#8b7f6a" stroke-width="1.500"/>'};
      const picture=id=>{const s=document.createElement('i');s.className='careIcon';s.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">'+icons[id]+'</svg>';return s;};
      function buttons(){
        const k=state(),key=[phase,unit,tool,k.lit,k.saw,phase==='brass'&&k.black].join();if(key===docked)return;docked=key;
        const choose=(id,text)=>({text,id,picture:picture(id),kind:'care'+(tool===id?' chosen':''),act:()=>{tool=id;pressing=false;last.on=false;c.cue('tick');note=null;ask();}});
        const back={text:'\u25C0',aria:'Turn it to the left',act:()=>spin(-1)},on={text:'\u25B6',aria:'Turn it to the right',act:()=>spin(1)};
        const list=phase==='wax'?(k.saw?[back,choose('knife','Knife'),choose('saw','Saw'),on]:[back,on]):[back,choose('polish','Polish'),choose('cloth','Cloth'),on];
        if(phase==='wax')list.push({text:k.lit?'Blow it out':'Light the candle',icon:'candle',id:'light',kind:'wide '+(k.lit?'primary':''),act:light});
        else list.push({text:'Turn the cloth over',id:'fold',kind:'wide '+(k.black?'primary':''),act:()=>{if(practiceBrassTurnCloth(sticks[unit])){tool='cloth';sound('cloth');note=null;S.tween(260,q=>{tools.cloth.rotation.z=q*Math.PI;},()=>{tools.cloth.rotation.z=0;});ask();}else c.cue('tick');}});
        c.dock(list,{columns:list.length===3?2:4});
      }
      function spin(way){if(!busy&&!over){turnGoal+=way*TAU/8;c.cue('tick');ask();}}
      function light(){
        const k=candles[unit];if(busy||phase!=='wax')return;
        practiceTrimLight(k,!k.lit);pressing=false;last.on=false;note=null;
        const tip=waxModel[unit].fire.getWorldPosition(V());
        if(k.lit)sound('match');else{sound('gust',.35);for(let i=0;i<3;i++)S.puff(tip);}
        ask();
      }

      // ---------- where the tool is ----------
      const plane=new THREE.Plane(V(0,0,1),0),ray=new THREE.Raycaster(),spare=V();
      // Finds the place on the wax under a point on the screen: its angle as the player sees it, and its height.
      function onWax(x,y){
        const k=candles[unit];let a=0,p=null;
        for(let i=0;i<4;i++){plane.constant=-k.radius*Math.cos(a);p=S.onPlane(x,y,plane);if(!p)return null;a=Math.asin(clamp(p.x/k.radius,-1,1));}
        const h=p.y-base;
        return {a,h:clamp(h,0,k.wax.middle+k.rim*1.3),inside:Math.abs(p.x)<k.radius*1.5+.03&&h>-.05&&h<k.wax.middle+k.rim+.35,x:p.x};
      }
      function onBrass(x,y){
        ray.setFromCamera({x:x/S.size.w*2-1,y:1-y/S.size.h*2},S.cam);
        const hit=ray.intersectObject(brass[unit].body)[0];
        if(hit){const n=hit.face.normal.clone().transformDirection(brass[unit].body.matrixWorld);if(n.dot(ray.ray.direction)>0)n.negate();return {u:hit.uv.x,v:hit.uv.y,at:hit.point,n,inside:true};}
        // Beside a thin stem the cloth still touches it: go in towards the middle.
        plane.constant=0;const p=S.onPlane(x,y,plane);if(!p)return null;
        const k=sticks[unit],h=p.y-base,top=k.points[k.rows-1][1];if(h<-.03||h>top+.05)return null;
        let row=0;for(let i=1;i<k.rows;i++)if(Math.abs(k.points[i][1]-h)<Math.abs(k.points[row][1]-h))row=i;
        const r=k.points[row][0];if(Math.abs(p.x)>r+.075)return null;
        const side=Math.asin(clamp(p.x/(r+.02),-1,1)),n=V(Math.sin(side),0,Math.cos(side));
        return {u:(((side-turn)/TAU)%1+1)%1,v:row/(k.rows-1),at:V(n.x*r,base+k.points[row][1],n.z*r),n,inside:true};
      }
      const place=(x,y)=>phase==='wax'?onWax(x,y):onBrass(x,y);
      const lift=()=>c.mouse?0:LIFT;

      function chop(piece){
        // The piece of the rim that was sawn off slides away and falls on the table.
        const k=candles[unit],r=k.radius,g=S.group(S.scene),n=piece.columns.length,pos=[],index=[];
        piece.columns.forEach((j,i)=>{const a=j/k.wax.columns*TAU,x=Math.cos(a),z=Math.sin(a),h=piece.tops[i]-k.wax.middle;pos.push(x*r,0,z*r,x*r,h,z*r,x*r*.8,h,z*r*.8,x*r*.8,0,z*r*.8);
          if(i)for(let q=0;q<4;q++){const b=(i-1)*4+q,d=(i-1)*4+(q+1)%4;index.push(b,b+4,d,d,b+4,d+4);}});
        const e=(n-1)*4;index.push(0,1,2,0,2,3,e,e+2,e+1,e,e+3,e+2);
        const shape=new THREE.BufferGeometry();shape.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));shape.setIndex(index);shape.computeVertexNormals();
        S.part(g,shape,S.ownMat({color:'#f6e3b4',roughness:.6,side:THREE.DoubleSide},false));g.rotation.y=turn;g.position.set(0,base+k.wax.middle,0);
        const y0=g.position.y,side=Math.random()<.5?-1:1;
        S.tween(900,q=>{g.position.set(side*.3*q,Math.max(TABLE+.02,y0+.12*q-1.6*q*q),.34*q);g.rotation.z=-side*q*1.4;},()=>S.tween(500,q=>{g.scale.setScalar(Math.max(.001,1-q));},()=>S.scene.remove(g)));
      }

      function workWax(p,dt){
        const k=candles[unit],column=((Math.PI/2-p.a+turn)/TAU*k.wax.columns),front=(Math.PI/2+turn)/TAU*k.wax.columns;
        if(tool==='saw')p.h=clamp(p.h,k.wax.middle-.004,k.wax.middle+.012);
        if(last.on){
          const dx=p.x-last.x,dy=p.h-last.h,move=Math.hypot(dx,dy);
          if(move>.0005){
            const r=practiceTrimCut(k,{tool,column,y:p.h,front,move,across:dx,seconds:dt});
            if(r.taken>1e-4){
              stale=true;heard-=dt;const soft=k.soft>=TRIM_COLD,out=V(Math.sin(p.a),0,Math.cos(p.a));
              if(heard<=0){heard=tool==='saw'?.17:.11;if(tool==='saw')sound('sawing');else sound('shave',soft?1:0);if(S.clock-sparkle>.05){sparkle=S.clock;scrap(V(out.x*k.radius*1.1,base+p.h,out.z*k.radius*1.1),soft&&tool==='knife',out);}}
            }
            if(r.event==='chip'){sound('snap');c.cue('bad');for(let i=0;i<7;i++)scrap(V(Math.sin(p.a)*k.radius,base+p.h,Math.cos(p.a)*k.radius),false,V(Math.sin(p.a),0,1));tell('Crack! A piece broke out. Go gently, or soften the wax.');}
            else if(r.event==='dent'){c.cue('bad');tell('Too soft: the knife dents the candle. Let it cool a little.');}
            else if(r.event==='clog'){c.cue('tick');tell('Soft wax sticks to the saw. Saw it cold.');}
            else if(r.event==='piece'){sound('snap');chop(r.piece);stale=true;checkAt=0;}
          }
        }
        last.x=p.x;last.h=p.h;last.on=true;
      }
      function workBrass(p,dt){
        const k=sticks[unit];
        if(last.on){
          const move=Math.min(.12,p.at.distanceTo(last.at));
          if(move>.0008){
            const r=practiceBrassRub(k,{tool,u:p.u,v:p.v,move});stale=true;heard-=dt;
            if(heard<=0){heard=.13;sound('rub',tool==='cloth'&&left?left.shine:0);}
            if(tool==='cloth'&&!k.black&&r.work>.5&&S.clock-sparkle>.16){sparkle=S.clock;S.bit(p.at.clone().addScaledVector(p.n,.03),V((Math.random()-.5)*.25,.25,.1),{colour:'#fff6d0',size:.012,life:.5,fall:0});}
            if(r.event==='black')tell('The cloth is black. Turn it over!',4);
            else if(r.event==='smear'){c.cue('bad');tell('A black cloth only smears. Turn it over!',4);}
          }
        }
        (last.at=last.at||V()).copy(p.at);last.on=true;
      }
      function finished(){
        busy=true;pressing=false;last.on=false;note=null;const s=state(),from=phase;
        c.cue('ok');c.dock([],{passing:true});docked='';
        c.task(from==='wax'?'Clean and straight!':'You can see the window in it!','');
        const wax=waxModel[unit],b=brass[unit];wax.groove.visible=false;
        // The last crumbs go little by little.
        let before=0;
        S.tween(450,k=>{const step=(k-before)/Math.max(1e-6,1-before);before=k;if(from==='wax'){practiceTrimFinish(s,step);wax.skin.draw(s.wax);}else{practiceBrassFinish(s,step);b.draw();}});
        const g=thing(),r=.2;for(let i=0;i<12;i++)S.bit(V((Math.random()-.5)*r*2,base+Math.random()*.6,.22),V(0,.15,.05),{colour:'#fff3c0',size:.016,life:.9,fall:0});
        c.progress(doneSteps()+1,units*2);turnGoal=turn+TAU*(calm?0:.5);
        c.later(1500,()=>{
          turnGoal=turn;
          if(from==='wax'){sweep();S.fly(g,{at:V(-.62+unit*.02,TABLE+.01,-.36),lift:.15},700);begin('brass');}
          else{
            // The candle goes back into its candlestick, and both stand aside.
            const goal=V(units===1?.62:.62+(unit?0:.36),TABLE+.01,-.36);
            S.fly(g,{at:goal,lift:.15},750);S.fly(wax.g,{at:goal.clone().add(V(0,b.height,0)),lift:.35},900,()=>{sound('thud');wax.set=true;});
            if(unit+1<units){unit++;begin('wax');}else finale();
          }
        });
      }
      function finale(){
        over=true;phase='end';meter.mark('off');for(const t of Object.values(tools))t.visible=false;tin.visible=false;
        const tall=brass[0].height+candles[0].height+.25;
        c.task('Ready for the altar.','');
        c.later(950,()=>{
          board.visible=false;
          for(let i=0;i<units;i++){const x=units===1?0:i?.34:-.34;S.fly(brass[i].g,{at:V(x,TABLE+.01,.05),lift:.1},900);S.fly(waxModel[i].g,{at:V(x,TABLE+.01+brass[i].height,.05),lift:.1},900);}
          S.view({at:[0,TABLE+tall/2-.04,0],dir:[0,.16,1],w:units===1?1.1:1.35,h:tall*1.12,d:.35},1100);
          c.later(1000,()=>{sound('match');for(let i=0;i<units;i++){const m=waxModel[i];m.fire.visible=true;m.final=true;const p=m.fire.getWorldPosition(V());S.burst(p,'#ffcf6b',16);}});
          c.later(2900,()=>{
            const r=practiceCareResult(candles,sticks),s=r.slips,parts=[],n=(count,one,many)=>{if(count)parts.push(count===1?one:count+many);};
            n(s.chips,'One piece broke out of the wax.',' pieces broke out of the wax.');n(s.dents,'One dent in the soft wax.',' dents in the soft wax.');
            n(s.drips,'It burned too long and dripped again.',' times it burned too long and dripped again.');n(s.smears,'One smear from a black cloth.',' smears from a black cloth.');
            c.finish({...r,score:units===1?'One candle trimmed, one candlestick shining':'Two candles trimmed, two candlesticks shining',note:parts.join(' ')||'Not one slip.'});
          });
        });
      }

      S.orbit.on=false;begin('wax');
      return {
        down(x,y){
          if(busy||over)return true;
          hand.x=x;hand.y=y-lift();
          // A finger on the thing, or just below what the tool is to touch, works. Beside it, it turns.
          const p=place(x,hand.y)||null,q=place(x,y);
          if(p&&p.inside||q&&q.inside){
            if(phase==='wax'&&candles[unit].lit){c.cue('tick');tell('Blow the candle out before you cut.');return true;}
            pressing=true;last.on=false;hand.sx=x;hand.sy=hand.y;hand.on=true;
          }else turning={x,from:turnGoal};
          return true;
        },
        move(x,y){
          if(turning){turnGoal=turning.from+(x-turning.x)*.0125;return;}
          hand.x=x;hand.y=y-lift();
        },
        up(){pressing=false;turning=null;last.on=false;hand.on=c.mouse;},
        hover(x,y){
          if(busy||over)return '';
          hand.x=x;hand.y=y;const p=place(x,y);hand.on=!!(p&&p.inside);
          if(!hand.on)return y<S.size.h-S.free.b?'grab':'';
          return phase==='wax'&&candles[unit].lit?'':'none';
        },
        // The arrow keys stroke with the tool; the two arrow buttons turn.
        key(key){
          const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[key];if(!d||busy||over)return false;
          const mid=screen(V(0,base+.3,0)),near=Math.abs(hand.x-mid[0])<S.size.w*.3&&hand.sx!==undefined;
          if(!near){hand.x=hand.sx=mid[0];hand.y=hand.sy=mid[1];}
          const nx=hand.x+d[0]*24,ny=hand.y+d[1]*24,p=place(nx,ny);
          if(p&&p.inside){hand.x=nx;hand.y=ny;}
          if(phase==='wax'&&candles[unit].lit){tell('Blow the candle out before you cut.');return true;}
          hand.on=true;keysLeft=.3;return true;
        },
        leave(){pressing=false;turning=null;last.on=false;keysLeft=0;},
        update(dt){
          const t=S.clock;
          // the turning board
          const step=(turnGoal-turn)*Math.min(1,dt*9);turn+=step;board.rotation.y=turn;
          if(phase!=='end'&&(!busy||state().done))thing().rotation.y=turn;
          if(Math.abs(step)>.0004)last.on=false;
          // the hand follows the finger without a jump
          if(hand.sx===undefined){hand.sx=hand.x;hand.sy=hand.y;}
          const k=Math.min(1,dt*22);hand.sx+=(hand.x-hand.sx)*k;hand.sy+=(hand.y-hand.sy)*k;
          keysLeft=Math.max(0,keysLeft-dt);
          const working=!busy&&!over&&(pressing||keysLeft>0),p=!busy&&!over&&(working||hand.on)?place(hand.sx,hand.sy):null;
          if(!busy&&!over){
            if(working&&p){if(phase==='wax')workWax(p,dt);else workBrass(p,dt);}else last.on=false;
          }
          for(const [id,m] of Object.entries(tools)){
            const mine=id===tool&&p&&!(phase==='wax'&&candles[unit].lit);
            m.userData.grow=clamp((m.userData.grow||0)+(mine?dt:-dt)*8,0,1);m.visible=m.userData.grow>.02;m.scale.setScalar(Math.max(.01,m.userData.grow));
            if(!mine)continue;
            if(phase==='wax'){
              const q=candles[unit],r=q.radius+(id==='saw'?.012:.016)+(working?0:.05);
              if(id==='saw'){m.position.set(p.x*1.0,base+q.wax.middle+(working?0:.03),q.radius+.02+(working?0:.05));}
              else{m.position.set(Math.sin(p.a)*r,base+p.h,Math.cos(p.a)*r);m.rotation.y=p.a*.5;}
            }else{
              m.position.copy(p.at).addScaledVector(p.n,working?.004:.05);face.copy(m.position).add(p.n);
              const z=m.rotation.z;m.lookAt(face);if(id==='cloth'&&z)m.rotateZ(z);
            }
          }
          tools.cloth.userData.mat.color.lerp(S.tint(phase==='brass'?['#f4f1ea','#cfc7b8','#8c8578','#55504a','#2c2a29'][Math.round(sticks[unit].dirt*4)]:'#f4f1ea'),Math.min(1,dt*6));
          tin.visible=phase==='brass';

          // the wax
          candles.forEach((q,i)=>{
            const m=waxModel[i];
            if(i===unit&&phase==='wax'&&!busy){
              const was=q.soft,ran=q.runs.length;for(const e of practiceTrimTick(q,dt,(Math.PI/2+turn)/TAU*q.wax.columns))if(e==='drip'){c.cue(q.drips===1?'bad':'tick');tell('Too hot: it drips!');}
              if(ran||q.runs.length)stale=true;
              for(const edge of [TRIM_COLD,.45,TRIM_SOFT])if((was<edge)!==(q.soft<edge))ask();
              q.wax.soft=q.soft;m.mat.roughness=.66-.36*q.soft;
              if(stale||Math.abs((m.drawn||0)-q.soft)>.02){m.skin.draw(q.wax);if(q.saw)m.cut();m.drawn=q.soft;}
              m.fire.visible=q.lit;
            }
            if(m.fire.visible){m.fire.userData.flicker(t+i);}
          });
          const lit=phase==='wax'&&candles[unit].lit;
          if(lit||phase==='end'&&waxModel[0].final){waxModel[phase==='end'?0:unit].fire.getWorldPosition(flameLight.position);flameLight.position.z+=.25;flameLight.position.y+=.08;}
          flameLight.intensity+=((lit||phase==='end'&&waxModel[0].final?1+Math.sin(t*15)*.07:0)-flameLight.intensity)*Math.min(1,dt*6);
          // the brass
          if(phase==='brass'){
            const b=brass[unit];if(stale&&!busy)b.draw();
            const want=hints()&&left&&!busy&&left.shine>.72?.5+.5*Math.sin(t*4):0;b.mat.uniforms.hint.value+=(want-b.mat.uniforms.hint.value)*Math.min(1,dt*8);
          }
          stale=false;
          // the meter, and whether it is done
          meter.mark('off',busy||over);
          if(!busy&&!over){
            const s=state();
            if(phase==='wax')measure(s.soft<TRIM_COLD?'Cold wax':s.soft<TRIM_SOFT?'Soft wax':'Too soft',s.soft,true);
            else measure('Shine '+Math.round((left?left.shine:0)*100)+'%',left?left.shine:0,false);
            checkAt-=dt;
            if(checkAt<=0){
              checkAt=.25;left=phase==='wax'?practiceTrimLeft(s):practiceBrassLeft(s);
              if(left.clean&&!s.lit)finished();else ask();
            }
          }
          if(note&&(note.left-=dt)<=0){note=null;ask();}
          for(const s of scraps){
            if(s.rest){s.rest+=dt;continue;}
            s.v.y-=3.2*dt;s.m.position.addScaledVector(s.v,dt);s.m.rotation.x+=s.spin.x*dt;s.m.rotation.y+=s.spin.y*dt;
            s.m.position.z=Math.min(s.m.position.z,.29);if(s.m.position.y<TABLE+.016){s.m.position.y=TABLE+.016;s.rest=.01;s.m.rotation.x=Math.PI/2;}
          }
        }
      };
      function screen(p){const q=p.project(S.cam);return [(q.x+1)/2*S.size.w,(1-q.y)/2*S.size.h];}
    }
  };
  return {MG27:clean};
})());
