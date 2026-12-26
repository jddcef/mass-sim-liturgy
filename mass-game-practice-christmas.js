'use strict';
// Mini-games for Christmas: building the nativity scene and decorating the Christmas tree. They follow the same
// pattern as mass-game-practice-games.js; the rules and answers live in mass-game-logic.js.
Object.assign(PracticeGames,(()=>{
  const {GOLD}=PracticeGames.tools,{cite}=PracticeGames;
  const sound=(name,...args)=>{if(typeof GameAudio!=='undefined')try{GameAudio[name](...args);}catch{}};
  const at=(x,y,z)=>new THREE.Vector3(x,y,z),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),TURN=Math.PI*2;
  const SKIN=['#e3b994','#c98f63','#a56c45','#6b432c'];

  // ---------- making models ----------
  // A straight limb, pole or string between two points.
  function rod(S,parent,a,b,r0,r1,material){
    const d=b.clone().sub(a),t=S.tube(parent,r1,r0,d.length(),material,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);
    t.quaternion.setFromUnitVectors(at(0,1,0),d.normalize());return t;
  }
  // A flat shape cut out of a board.
  function cut(S,parent,points,depth,material,x=0,y=0,z=0,rz=0){
    const shape=new THREE.Shape();points.forEach(([a,b],i)=>i?shape.lineTo(a,b):shape.moveTo(a,b));
    return S.part(parent,new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false}),material,x,y,z,0,0,rz);
  }
  const starShape=(n,out,within)=>Array.from({length:n*2},(_,i)=>{const r=i%2?within:out,a=i*Math.PI/n;return [Math.sin(a)*r,Math.cos(a)*r];});
  // Joins the parts of a model into one mesh for each kind of surface, so that a scene full of small figures stays
  // quick to draw on a phone. Pictures and see-through parts stay as they are.
  function bake(S,g){
    const shared=S.scene.userData.baked||(S.scene.userData.baked={}),sets={},gone=[];
    const surface={matt:{roughness:.82},cloth:{roughness:.95,side:THREE.DoubleSide},gold:{roughness:.3,metalness:.42,emissive:S.tint(GOLD),emissiveIntensity:.14}};
    g.updateMatrixWorld(true);
    const home=new THREE.Matrix4().copy(g.matrixWorld).invert(),place=new THREE.Matrix4();
    g.traverse(o=>{
      if(!o.isMesh||o.isInstancedMesh||o.material.map||o.material.transparent)return;
      const m=o.material,kind=m.isMeshBasicMaterial?'glow':m.metalness>.2?'gold':m.side===THREE.DoubleSide?'cloth':'matt';
      const set=sets[kind]||(sets[kind]={position:[],normal:[],color:[],index:[]});
      const geometry=o.geometry.clone().applyMatrix4(place.multiplyMatrices(home,o.matrixWorld)),p=geometry.attributes.position,n=geometry.attributes.normal,base=set.position.length/3;
      for(let i=0;i<p.count;i++){
        set.position.push(p.getX(i),p.getY(i),p.getZ(i));set.normal.push(n.getX(i),n.getY(i),n.getZ(i));set.color.push(m.color.r,m.color.g,m.color.b);
      }
      if(geometry.index)for(const i of geometry.index.array)set.index.push(base+i);else for(let i=0;i<p.count;i++)set.index.push(base+i);
      gone.push(o);
    });
    for(const o of gone)o.parent.remove(o);
    for(const [kind,set] of Object.entries(sets)){
      const geometry=new THREE.BufferGeometry();
      for(const name of ['position','normal','color'])geometry.setAttribute(name,new THREE.Float32BufferAttribute(set[name],3));
      geometry.setIndex(set.index);
      if(!shared[kind])shared[kind]=S.ownMat({color:'#ffffff',vertexColors:true,...surface[kind]},kind==='glow');
      S.part(g,geometry,shared[kind]);
    }
    return g;
  }
  function glowPicture(S){
    const u=S.scene.userData;
    return u.glowPicture||(u.glowPicture=S.picture(64,64,(g,w,h)=>{
      const f=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);f.addColorStop(0,'rgba(255,255,255,1)');f.addColorStop(.25,'rgba(255,255,255,.55)');f.addColorStop(1,'rgba(255,255,255,0)');
      g.fillStyle=f;g.fillRect(0,0,w,h);}));
  }
  // A soft light that always faces the player.
  function glow(S,parent,size,colour,opacity,x=0,y=0,z=0){
    const s=new THREE.Sprite(S.own(new THREE.SpriteMaterial({map:glowPicture(S),color:S.tint(colour),transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false})));
    s.scale.setScalar(size);s.position.set(x,y,z);s.raycast=()=>{};parent.add(s);return s;
  }
  // Plays the opening of a carol a note at a time, so that it stops when the game does.
  function carol(id,sections,up=12){
    const tune=PRACTICE_BELL_TUNES[id],notes=bellScore(tune).notes.filter(n=>n.section<sections),beat=60/tune.bpm*1.08;
    let time=-.3,i=0;
    return dt=>{time+=dt;while(i<notes.length&&notes[i].beat*beat<=time)sound('chime',notes[i++].midi+up);};
  }

  // ---------- the figures of the crib: small painted statues, about one unit tall, that look along +z ----------
  function statue(S,o){
    const g=S.group(null),low=o.kneel?.19:0,robe=S.mat(o.robe,'cloth'),skin=S.mat(o.skin||SKIN[1]),dark=S.mat('#2a1d16'),hair=S.mat(o.hair||'#2f2219');
    const open=(parent,points,gap,material)=>S.part(parent,new THREE.LatheGeometry(points.map(([a,b])=>new THREE.Vector2(a,b)),26,gap,TURN-2*gap),material);
    S.lathe(g,o.kneel?[[0,0],[.2,0],[.2,.04],[.155,.2],[.13,.33],[.138,.46],[.12,.55],[.05,.605],[0,.61]]
      :[[0,0],[.205,0],[.2,.03],[.16,.28],[.13,.5],[.138,.65],[.12,.74],[.05,.795],[0,.8]],robe).scale.z=.8;
    if(o.kneel)S.ball(g,.17,robe,0,.07,-.17).scale.set(1,.6,1.25);
    if(o.trim)S.ring(g,.2,.013,S.mat(o.trim,'gold'),0,.022,0,Math.PI/2).scale.y=.8;
    if(o.belt)S.ring(g,.13,.014,S.mat(o.belt),0,.5-low,0,Math.PI/2).scale.y=.8;
    if(o.apron)cut(S,g,[[-.11,.62-low],[.11,.62-low],[.15,.08],[-.15,.08]],.012,S.mat(o.apron,'cloth'),0,0,.135);
    if(o.cloak){
      const m=open(g,[[.24,.012],[.205,.26-low*.4],[.172,.5-low],[.174,.66-low],[.142,.758-low],[.058,.812-low]],.62,S.mat(o.cloak,'cloth'));
      m.scale.z=o.kneel?1.42:.88;if(o.kneel)m.position.z=-.07;
    }
    S.tube(g,.04,.046,.1,skin,0,.81-low,0);
    const head=S.group(g,0,.905-low,.008);head.rotation.x=o.nod||0;
    S.ball(head,.088,skin,0,0,0).scale.set(.95,1.12,1);
    for(const s of [-1,1])S.ball(head,.0095,dark,s*.031,.012,.0835);
    S.ball(head,.013,skin,0,-.014,.089);
    if(o.beard)S.ball(head,.06,S.mat(o.beard),0,-.068,.036).scale.set(1,1.2,.8);
    if(!o.veil)S.part(head,new THREE.SphereGeometry(.0965,20,12,0,TURN,0,1.7),hair,0,.008,-.006,-.5);
    if(o.veil)open(head,[[.006,.119],[.062,.105],[.103,.05],[.108,-.03],[.125,-.11],[.172,-.2]],.78,S.mat(o.veil,'cloth'));
    if(o.band)S.ring(head,.1,.014,S.mat(o.band),0,.045,0,Math.PI/2+.12);
    if(o.wrap){S.ring(head,.082,.036,S.mat(o.wrap,'cloth'),0,.066,-.012,Math.PI/2-.25);S.ball(head,.08,S.mat(o.wrap,'cloth'),0,.088,-.014);}
    if(o.cap){S.tube(head,.092,.092,.035,S.mat(o.cap,'cloth'),0,.082,0);S.ball(head,.1,S.mat(o.cap,'cloth'),0,.13,0).scale.y=.62;}
    if(o.crown){
      const gold=S.mat(GOLD,'gold');S.tube(head,.094,.09,.045,gold,0,.086,-.004);
      for(let i=0;i<7;i++){const a=i*TURN/7;S.part(head,new THREE.ConeGeometry(.024,.065,8),gold,Math.sin(a)*.078,.135,Math.cos(a)*.078-.004);S.ball(head,.0115,S.mat(o.crown),Math.sin(a)*.092,.088,Math.cos(a)*.092-.004);}
    }
    if(o.halo)S.ring(head,.142,.0085,S.mat('#ffd76a','glow'),0,.02,-.075);
    // Two arms, each with a hand where the pose wants it.
    const sleeve=S.mat(o.sleeve||o.robe,'cloth'),hands={pray:[.02,.65,.2],adore:[.19,.62,.21],hold:[.07,.57,.21],low:[.17,.45,.16],drum:[.09,.56,.27],up:[.1,1.02,.02]};
    [-1,1].forEach((s,i)=>{
      const pose=Array.isArray(o.hands)?o.hands[i]:o.hands||'hold',[x,y,z]=hands[pose],h=at(s*x,y-low,z),e=pose==='up'?at(s*.25,.82-low,.02):at(s*.18,.56-low,.05);
      rod(S,g,at(s*.112,.715-low,0),e,.05,.046,sleeve);rod(S,g,e,h,.044,.05,sleeve);
      const tip=h.clone().add(h.clone().sub(e).normalize().multiplyScalar(.024)),hand=S.ball(g,.028,skin,tip.x,tip.y,tip.z);
      if(pose==='pray')hand.scale.set(.6,1.6,.9);
    });
    if(o.staff){
      const wood=S.mat('#7a5230','wood');rod(S,g,at(.235,0,.17),at(.235,1.02-low,.17),.013,.012,wood);
      if(o.staff==='crook')S.part(g,new THREE.TorusGeometry(.055,.012,8,20,Math.PI*1.25),wood,.18,1.02-low,.17);
    }
    return g;
  }
  function wool(S,parent,x,y,z,k=1){
    const g=S.group(parent,x,y,z),fleece=S.mat('#f3ecdc'),face=S.mat('#4b3f38');g.scale.setScalar(k);
    for(const [a,b,c,r] of [[0,.24,0,.13],[.07,.27,.08,.09],[-.07,.27,.08,.09],[.07,.27,-.08,.09],[-.07,.27,-.08,.09],[0,.31,.05,.09],[0,.31,-.07,.09],[0,.24,.14,.09],[0,.25,-.16,.085]])S.ball(g,r,fleece,a,b,c);
    S.ball(g,.062,face,0,.34,.25).scale.set(.85,.9,1.35);S.ball(g,.05,fleece,0,.39,.21);
    for(const s of [-1,1]){S.ball(g,.028,face,s*.066,.355,.2).scale.set(1.5,.6,.8);S.ball(g,.009,S.mat('#ffffff'),s*.036,.36,.306);for(const c of [-.1,.1])S.tube(g,.017,.015,.16,face,s*.065,.08,c);}
    return g;
  }
  const Crib={
    manger(S){
      const g=S.group(null),wood=S.mat('#8a5a34','wood'),dark=S.mat('#6a4226','wood');
      for(const s of [-1,1]){
        S.box(g,.64,.2,.026,wood,0,.29,s*.12,s*.5);S.box(g,.026,.17,.24,dark,s*.3,.28,0);
        for(const t of [-1,1])rod(S,g,at(s*.25,0,t*.17),at(s*.25,.34,-t*.15),.018,.018,dark);
      }
      const hay=S.mat('#e6bf57');S.ball(g,.2,hay,0,.33,0).scale.set(1.42,.36,.78);
      for(let i=0;i<30;i++)S.box(g,.17,.007,.007,S.mat(i%3?'#f0cf70':'#c99b3a'),Math.sin(i*5.1)*.24,.375+(i%4)*.012,Math.cos(i*3.7)*.12,i,i*1.9,(i%5-2)*.16);
      return g;
    },
    // The Child in swaddling clothes, with open arms.
    jesus(S){
      const g=S.group(null),skin=S.mat(SKIN[0]),linen=S.mat('#fffdf4','cloth');g.rotation.x=.42;
      S.ball(g,.075,linen,-.05,.05,0).scale.set(1.75,.72,.95);
      for(let i=0;i<4;i++)S.ring(g,.058-i*.004,.007,S.mat('#e7dcc4','cloth'),-.13+i*.045,.05,0,0,Math.PI/2).scale.set(.95,.98,1);
      S.ball(g,.052,skin,.12,.066,.005);S.ball(g,.0545,S.mat('#7a5433'),.13,.07,-.004).scale.set(.9,.96,.96);
      for(const s of [-1,1]){S.ball(g,.006,S.mat('#2a1d16'),.108,.113,s*.018);rod(S,g,at(.055,.08,s*.05),at(.075,.125,s*.105),.016,.014,linen);S.ball(g,.0165,skin,.078,.135,s*.113);}
      const light=S.mat('#ffe08a','glow');S.ring(g,.085,.006,light,.14,.05,0,Math.PI/2);
      return g;
    },
    mary:S=>statue(S,{robe:'#f6ebdd',cloak:'#2f62ad',veil:'#3a70bd',kneel:true,hands:'pray',halo:true,nod:.24}),
    joseph(S){
      const g=statue(S,{robe:'#8c5a3a',cloak:'#d0a14c',hair:'#4a3526',beard:'#4a3526',belt:'#4a2f1c',halo:true,staff:true,hands:['low','adore'],nod:.16});
      // He holds up a lamp.
      const lamp=S.group(g,-.18,.36,.18);S.tube(lamp,.03,.034,.012,S.mat('#5b4a2a'),0,0,0);S.tube(lamp,.026,.026,.06,S.mat('#ffd77a','glow'),0,.036,0);S.tube(lamp,.008,.034,.026,S.mat('#5b4a2a'),0,.08,0);return g;
    },
    ox(S){
      const g=S.group(null),coat=S.mat('#9a5f3a'),dark=S.mat('#5e3820'),light=S.mat('#e7cba8');
      S.ball(g,.25,coat,0,.2,-.06).scale.set(.86,.8,1.5);S.ball(g,.17,coat,0,.33,.2).scale.set(.85,.95,1);
      const head=S.group(g,0,.47,.4);head.rotation.x=.18;
      S.ball(head,.115,coat,0,0,0).scale.set(.9,.9,1.25);S.ball(head,.078,light,0,-.035,.12).scale.set(1.05,.82,.8);
      for(const s of [-1,1]){
        S.ball(head,.013,S.mat('#1d1512'),s*.07,.03,.085);S.ball(head,.011,dark,s*.03,-.03,.182);S.ball(head,.05,coat,s*.135,.03,-.03).scale.set(1.3,.55,.4);
        rod(S,head,at(s*.055,.085,-.02),at(s*.135,.125,-.01),.024,.018,light);rod(S,head,at(s*.135,.125,-.01),at(s*.155,.205,.01),.018,.004,light);
        S.ball(g,.06,dark,s*.13,.05,.33).scale.set(.8,.75,1.9);S.ball(g,.08,coat,s*.19,.08,-.18).scale.set(.7,.9,1.9);
      }
      rod(S,g,at(0,.26,-.42),at(.13,.05,-.46),.016,.012,coat);S.ball(g,.032,dark,.14,.04,-.46);return g;
    },
    donkey(S){
      const g=S.group(null),coat=S.mat('#8f8a86'),dark=S.mat('#4c4541'),light=S.mat('#e2dcd2');
      S.ball(g,.185,coat,0,.5,-.04).scale.set(.82,.88,1.65);
      for(const s of [-1,1])for(const z of [-.24,.17]){rod(S,g,at(s*.085,.46,z),at(s*.085,.05,z),.045,.03,coat);S.tube(g,.032,.036,.05,dark,s*.085,.025,z);}
      rod(S,g,at(0,.54,.2),at(0,.82,.37),.1,.072,coat);
      const head=S.group(g,0,.84,.42);head.rotation.x=.55;
      S.ball(head,.08,coat,0,0,.02).scale.set(.88,.95,1.55);S.ball(head,.058,light,0,-.012,.125).scale.set(.95,.9,1);
      for(const s of [-1,1]){S.ball(head,.012,S.mat('#1d1512'),s*.062,.028,.05);S.ball(head,.009,dark,s*.02,0,.18);const ear=S.ball(head,.05,coat,s*.055,.135,-.075);ear.scale.set(.42,1.85,.36);ear.rotation.set(-.5,0,-s*.28);}
      // The dark cross that many donkeys have on their backs.
      S.box(g,.03,.012,.5,dark,0,.663,-.08);S.box(g,.17,.012,.03,dark,0,.645,.12);
      for(let i=0;i<5;i++)S.ball(g,.028,dark,0,.62+i*.065,.17+i*.043);
      rod(S,g,at(0,.52,-.33),at(0,.27,-.39),.014,.01,coat);S.ball(g,.03,dark,0,.24,-.39).scale.y=1.6;return g;
    },
    shepherds(S){
      const g=S.group(null),a=statue(S,{robe:'#a08158',cloak:'#ece0c4',veil:'#b04a32',band:'#3b2a1c',beard:'#3b2a1c',skin:SKIN[2],belt:'#5a3a20',staff:'crook',hands:['adore','adore']});
      const b=statue(S,{robe:'#5d8a72',skin:SKIN[1],belt:'#d9c48a',hands:'hold',sleeve:'#e8dcc0'});b.scale.setScalar(.74);b.position.set(.42,0,.12);a.position.x=-.06;
      const lamb=wool(S,b,.0,.4,.2,.62);lamb.rotation.y=1.57;g.add(a,b);return g;
    },
    sheep(S){const g=S.group(null);wool(S,g,0,0,0).rotation.y=.5;wool(S,g,.42,0,-.14,.86).rotation.y=-.7;wool(S,g,.26,0,.24,.62).rotation.y=-1.4;return g;},
    angel(S){
      const g=statue(S,{robe:'#fffaf0',trim:GOLD,belt:'#e2b84a',hair:'#a8703a',skin:SKIN[1],halo:true,hands:'adore'});
      const feather=S.mat('#fff6dc'),tip=S.mat('#f3d58a');
      for(const s of [-1,1])for(let i=0;i<5;i++){const w=S.ball(g,.1,i%2?tip:feather,s*(.17+i*.047),.72-i*.075,-.1-i*.004);w.scale.set(.42,2.15-i*.22,.14);w.rotation.z=-s*(1.02-i*.2);}
      return g;
    },
    star(S){
      const g=S.group(null),light=S.mat('#ffe58a','glow');cut(S,g,starShape(8,.26,.095),.03,light,0,.26,0);cut(S,g,starShape(4,.36,.05),.03,S.mat('#fff6d0','glow'),0,.26,.012);return g;
    },
    // `kneeling`: before the manger, with the gift set down in front.
    king(S,id,kneeling){
      const looks={gold:{robe:'#f4e6c6',cloak:'#9a2b3a',crown:'#c33a3a',beard:'#eeeae2',hair:'#eeeae2',skin:SKIN[0]},
        incense:{robe:'#2f7568',cloak:'#dd9433',crown:'#2f7ac0',beard:'#3a2a1e',skin:SKIN[1]},
        myrrh:{robe:'#efe6d8',cloak:'#5a3f9c',crown:'#38a169',skin:SKIN[3],hair:'#181210'}}[id];
      const g=statue(S,{...looks,trim:GOLD,kneel:kneeling,hands:kneeling?'pray':'hold',nod:kneeling?.28:0});
      const gift=Crib.gift(S,id);gift.position.set(0,kneeling?0:.55,kneeling?.42:.27);g.add(gift);return g;
    },
    gift(S,id){
      const g=S.group(null),gold=S.mat(GOLD,'gold');
      if(id==='gold'){S.box(g,.17,.085,.11,S.mat('#7a4a2a','wood'),0,.0425,0);for(const x of [-.05,.05])S.box(g,.014,.09,.114,gold,x,.045,0);for(let i=0;i<9;i++)S.tube(g,.02,.02,.007,gold,(i%3-1)*.045,.09+(i%2)*.008,(Math.floor(i/3)-1)*.03,.3*(i%2),0,.2);S.box(g,.17,.012,.11,S.mat('#7a4a2a','wood'),0,.14,-.07,-1.1);}
      else if(id==='incense'){S.lathe(g,[[0,0],[.05,0],[.045,.015],[.018,.035],[.06,.075],[.07,.11],[.06,.11]],gold);S.lathe(g,[[.066,0],[.05,.045],[.014,.065],[.012,.09],[0,.095]],gold,0,.112,0);}
      else {S.lathe(g,[[0,0],[.045,0],[.066,.045],[.055,.095],[.028,.115],[.036,.135],[0,.135]],S.mat('#4c8f8a'));S.ring(g,.05,.007,gold,0,.1,0,Math.PI/2);S.ball(g,.017,gold,0,.145,0);}
      return g;
    },
    kings(S){const g=S.group(null);[['incense',-.42,-.1],['gold',0,.08],['myrrh',.42,-.1]].forEach(([id,x,z])=>{const k=Crib.king(S,id,false);k.position.set(x,0,z);g.add(k);});return g;},
    camel(S){
      const g=S.group(null),coat=S.mat('#c79a62'),dark=S.mat('#7a5836'),red=S.mat('#a5322c','cloth'),gold=S.mat(GOLD,'gold');
      S.ball(g,.24,coat,0,.78,0).scale.set(.8,.88,1.5);S.ball(g,.14,coat,0,1.02,-.03).scale.set(.75,1,1);
      for(const s of [-1,1])for(const z of [-.24,.24]){rod(S,g,at(s*.1,.72,z),at(s*.1,.36,z+.02),.055,.035,coat);rod(S,g,at(s*.1,.36,z+.02),at(s*.1,.03,z),.036,.026,coat);S.ball(g,.045,dark,s*.1,.02,z+.015).scale.y=.5;}
      rod(S,g,at(0,.78,.3),at(0,.86,.55),.095,.065,coat);rod(S,g,at(0,.86,.55),at(0,1.26,.62),.066,.05,coat);
      S.ball(g,.075,coat,0,1.3,.68).scale.set(.8,.8,1.5);S.ball(g,.046,S.mat('#e2bf90'),0,1.275,.78);
      for(const s of [-1,1]){S.ball(g,.011,S.mat('#1d1512'),s*.055,1.325,.7);S.ball(g,.025,coat,s*.05,1.375,.6);S.box(g,.02,.34,.36,red,s*.2,.84,-.02,0,0,s*.12);S.box(g,.024,.035,.36,gold,s*.222,.675,-.02);}
      S.box(g,.32,.05,.34,red,0,1.06,-.02);rod(S,g,at(0,.8,-.35),at(0,.5,-.42),.016,.012,coat);return g;
    },
    // ---------- everyone else who comes ----------
    water(S){
      const g=statue(S,{robe:'#d9692f',cloak:'#f2c14b',wrap:'#8a2f6b',skin:SKIN[3],hair:'#181210',hands:['up','low'],trim:GOLD});
      S.lathe(g,[[0,0],[.06,0],[.115,.07],[.12,.12],[.075,.18],[.045,.205],[.06,.225],[.045,.225]],S.mat('#b8603a'),0,1.06,0);S.ring(g,.108,.007,S.mat('#f4e2c0'),0,1.155,0,Math.PI/2);return g;
    },
    baker(S){
      const g=statue(S,{robe:'#5b86b8',apron:'#fffdf6',cap:'#fffdf6',skin:SKIN[0],hair:'#6b4526',beard:'#6b4526',hands:'hold'});
      S.box(g,.36,.018,.2,S.mat('#8a5a34','wood'),0,.58,.27);for(const x of [-.1,0,.1])S.ball(g,.052,S.mat('#d2954a'),x,.615,.27).scale.set(.85,.72,1.4);return g;
    },
    drummer(S){
      const g=statue(S,{robe:'#3f7f5c',belt:'#f2c14b',trim:GOLD,wrap:'#f2c14b',skin:SKIN[3],hair:'#181210',hands:'drum'});
      S.lathe(g,[[.075,0],[.05,.14],[.055,.2],[.115,.34],[.12,.42],[.11,.43],[0,.43]],S.mat('#8a4b2a','wood'),0,.1,.28);S.tube(g,.112,.112,.012,S.mat('#f6ead0'),0,.535,.28);S.ring(g,.118,.009,S.mat('#a5322c'),0,.49,.28,Math.PI/2);return g;
    },
    children(S){
      const g=S.group(null),a=statue(S,{robe:'#e0564a',skin:SKIN[2],hair:'#181210',hands:'adore'}),b=statue(S,{robe:'#4b8fd6',apron:'#fff3d0',skin:SKIN[0],hair:'#9a5a2c',hands:['adore','hold']});
      a.scale.setScalar(.66);b.scale.setScalar(.58);a.position.x=-.16;b.position.set(.17,0,.05);g.add(a,b);return g;
    },
    poor(S){
      const g=statue(S,{robe:'#8f8474',cloak:'#6f6455',skin:SKIN[2],hair:'#8d8880',beard:'#8d8880',kneel:true,hands:'adore',nod:.1});
      for(const [x,y,c] of [[-.07,.2,'#b98a52'],[.08,.12,'#6a86a0']])S.box(g,.07,.07,.012,S.mat(c,'cloth'),x,y,.155,-.2,0,.2);return g;
    }
  };

  // ---------- the stable and the land round Bethlehem ----------
  const MOODS={
    // sky from the top down to the hills, light from the sky and from the sun or moon, and how bright the stars are
    advent:{sky:['#33407a','#8e6d9c','#f2b47e'],hemi:.62,hemiColour:'#dfe0f0',sun:1.05,sunColour:'#ffdcb4',stars:.25,lamp:.5},
    night:{sky:['#070d28','#16275e','#3b5192'],hemi:.42,hemiColour:'#8fa6e6',sun:.5,sunColour:'#bccbff',stars:1,lamp:1.5},
    epiphany:{sky:['#1d2f6e','#6a7fc4','#f7cf98'],hemi:.6,hemiColour:'#d3dcf6',sun:1,sunColour:'#ffe2b4',stars:.7,lamp:.8}
  };
  function bethlehem(S){
    const low=[],mix=(a,b,k)=>S.tint(a).lerp(S.tint(b),k),css=c=>'#'+c.clone().convertLinearToSRGB().getHexString();
    let now=MOODS.advent;
    const colours=m=>m.sky.map(k=>S.tint(k));
    let sky=colours(now);
    const picture=S.picture(8,256,(g,w,h)=>{const f=g.createLinearGradient(0,0,0,h);sky.forEach((k,i)=>f.addColorStop([0,.55,1][i],css(k)));g.fillStyle=f;g.fillRect(0,0,w,h);});
    S.part(S.scene,new THREE.PlaneGeometry(70,15),S.ownMat({map:picture}),0,6,-9.5);
    const points=[];for(let i=0;i<150;i++)points.push(Math.sin(i*12.9898)*11,2.1+Math.abs(Math.sin(i*78.233))*8.5,-9.2);
    const field=S.own(new THREE.BufferGeometry());field.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    const twinkle=S.own(new THREE.PointsMaterial({size:.2,map:glowPicture(S),color:S.tint('#fff3cf'),transparent:true,opacity:now.stars,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));
    S.scene.add(new THREE.Points(field,twinkle));
    // Ground, hills, a village with lamps in its windows, and palm trees.
    const land=S.group(),far=S.group();
    const grass=S.picture(256,256,(g,w,h)=>{const f=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);f.addColorStop(0,'#8f9a58');f.addColorStop(.3,'#949454');f.addColorStop(.75,'#a98f62');f.addColorStop(1,'#a98f62');g.fillStyle=f;g.fillRect(0,0,w,h);
      for(let i=0;i<1500;i++){const a=Math.sin(i*127.1)*43758.5%TURN,d=Math.sqrt(Math.abs(Math.sin(i*311.7)*9631.7%1))*w*.34;g.strokeStyle=i%2?'rgba(112,130,62,.5)':'rgba(176,172,104,.45)';g.beginPath();g.moveTo(w/2+Math.cos(a)*d,h/2+Math.sin(a)*d);g.lineTo(w/2+Math.cos(a)*d+1,h/2+Math.sin(a)*d-3);g.stroke();}});
    S.part(S.scene,new THREE.PlaneGeometry(60,60),S.mat('#a98f62'),0,-.02,0,-Math.PI/2);
    S.part(S.scene,new THREE.PlaneGeometry(16,16),S.ownMat({map:grass,roughness:1},false),0,-.008,.6,-Math.PI/2);
    for(const [x,z,r,h,c] of [[-5.6,-7.4,3.6,1.9,'#7d6f54'],[4.9,-7.6,4.2,2.3,'#75684f'],[-.4,-8.3,4.8,1.5,'#6b6050'],[10,-7.8,4,1.6,'#6b6050'],[-11,-7.8,4.4,1.8,'#6b6050'],[17,-8,5,1.9,'#75684f'],[-17.5,-8,4.6,2.1,'#7d6f54']])S.ball(far,1,S.mat(c),x,-.1,z).scale.set(r,h,1.2);
    for(let i=0;i<11;i++){
      const x=2.4+(i%6)*.62+(i>5?.3:0),y=1.35+Math.sin((x-1)*.62)*.62-(i>5?.42:0),w=.42+(i%3)*.1;
      // On the slope of the hill behind.
      const z=-7.6+1.2*Math.sqrt(Math.max(.02,1-((x-4.9)/4.2)**2-((y+.1)/2.3)**2));
      S.box(far,w,.42+(i%2)*.16,.3,S.mat(['#d9c39a','#cbb48a','#e4d2ac'][i%3]),x,y,z);S.box(far,.07,.11,.02,S.mat('#ffd77a','glow'),x+(i%2?.09:-.08),y+.03,z+.16);
      if(i%4===1)S.ball(far,w*.38,S.mat('#efe1c0'),x,y+.24,z);
    }
    for(const [x,z,h] of [[-2.75,-2.3,2.5],[-3.2,-1.6,1.9],[2.85,-2.5,2.2]]){
      const trunk=S.mat('#7c5a38','wood');rod(S,land,at(x,0,z),at(x+.12,h,z),.1,.06,trunk);
      for(let i=0;i<9;i++){const a=i*TURN/9,mid=at(x+.12+Math.cos(a)*.42,h+.16,z+Math.sin(a)*.42),end=at(x+.12+Math.cos(a)*.82,h-.2,z+Math.sin(a)*.82),leaf=S.mat(i%2?'#4f7a45':'#5f8c4e');rod(S,land,at(x+.12,h,z),mid,.035,.055,leaf);rod(S,land,mid,end,.055,.006,leaf);}
    }
    for(let i=0;i<26;i++){const a=i*2.4,r=2+((i*.37)%1)*1.6;S.part(land,new THREE.DodecahedronGeometry(.05+.035*(i%3),0),S.mat(i%2?'#b3a383':'#8f8367'),Math.cos(a)*r,.02,Math.sin(a)*r*.7+.5);}
    // The stable: posts, planks and a thatched roof with its open end to the front.
    const wood=S.mat('#8a5a34','wood'),dark=S.mat('#6a4226','wood'),W=1.45,EAVE=1.5,RIDGE=2.32,FRONT=.12,BACK=-1.72,DEEP=FRONT-BACK;
    for(const x of [-W,W])for(const z of [FRONT-.04,BACK+.06])S.tube(land,.055,.065,EAVE,dark,x,EAVE/2,z);
    for(let i=0;i<13;i++)S.box(land,.212,1.5+.72*(1-Math.abs(i-6)/6.4),.04,S.mat(['#7b5030','#875936','#704829'][i%3],'wood'),-1.32+i*.22,.75+.36*(1-Math.abs(i-6)/6.4),BACK);
    for(const s of [-1,1])for(let k=0;k<4;k++)S.box(land,.035,.16,DEEP*.96,S.mat(k%2?'#7b5030':'#875936','wood'),s*W,.3+k*.34,(FRONT+BACK)/2);
    S.box(land,W*2+.2,.075,.075,wood,0,EAVE,FRONT-.02);S.box(land,.07,RIDGE-EAVE,.07,wood,0,(RIDGE+EAVE)/2,FRONT-.02);
    for(const s of [-1,1])rod(S,land,at(s*(W+.12),EAVE-.06,FRONT),at(0,RIDGE,FRONT),.04,.04,wood);
    S.part(land,new THREE.CircleGeometry(1.5,36),S.mat('#d4ab55'),0,.004,-.7,-Math.PI/2).scale.y=.72;
    for(let i=0;i<70;i++)S.box(land,.2,.008,.01,S.mat(i%3?'#e9c566':'#b98d3c'),Math.sin(i*4.7)*1.25,.012+(i%3)*.006,-.7+Math.cos(i*2.9)*.95,0,i*1.7,0);
    bake(S,land);bake(S,far).traverse(o=>{o.castShadow=false;});
    const straw=S.picture(256,128,(g,w,h)=>{
      g.fillStyle='#b48a48';g.fillRect(0,0,w,h);
      for(let i=0;i<900;i++){const x=(i*97.3)%w,y=(i*41.7)%h;g.strokeStyle=['#d9b266','#8f6a32','#c79b52','#e6c67e'][i%4];g.lineWidth=1+(i%2);g.beginPath();g.moveTo(x,y);g.lineTo(x+((i%7)-3),y+16+(i%9));g.stroke();}
      g.fillStyle='rgba(70,45,15,.28)';for(let r=1;r<4;r++)g.fillRect(0,r*h/4-3,w,4);});
    const thatch=S.ownMat({map:straw,roughness:1},false),roof=S.group(),run=W+.32,slope=Math.atan2(RIDGE-EAVE+.12,W),long=run/Math.cos(slope);
    for(const s of [-1,1])S.box(roof,long,.1,DEEP+.22,thatch,s*run/2,RIDGE+.06-Math.tan(slope)*run/2,(FRONT+BACK)/2+.03,0,0,-s*slope);
    S.tube(roof,.075,.075,DEEP+.24,thatch,0,RIDGE+.09,(FRONT+BACK)/2+.03,Math.PI/2);
    // A lantern hangs from the beam.
    const lantern=S.group(S.scene,0,EAVE-.24,-.32);S.tube(lantern,.004,.004,.2,dark,0,.15,0);S.tube(lantern,.05,.055,.018,S.mat('#4b3a22'),0,-.06,0);S.tube(lantern,.012,.055,.04,S.mat('#4b3a22'),0,.06,0);S.tube(lantern,.036,.036,.1,S.mat('#ffd77a','glow'),0,0,0);
    const shine=glow(S,lantern,.75,'#ffb457',.35),lamp=new THREE.PointLight(S.tint('#ffbe6a'),now.lamp,4.6,1.5);lamp.position.set(0,-.05,.25);lantern.add(lamp);
    const {hemi,sun}=S.scene.userData.lights;sun.position.set(-3,6.5,6.5);
    function apply(from,to,k){
      const f=(a,b)=>a+(b-a)*k;
      sky=from.sky.map((c,i)=>mix(c,to.sky[i],k));picture.redraw();S.scene.background=sky[0].clone();
      hemi.intensity=f(from.hemi,to.hemi);hemi.color.copy(mix(from.hemiColour,to.hemiColour,k));
      sun.intensity=f(from.sun,to.sun);sun.color.copy(mix(from.sunColour,to.sunColour,k));
      lamp.intensity=f(from.lamp,to.lamp);twinkle.opacity=f(from.stars,to.stars);
    }
    apply(now,now,1);
    return {roof,ridge:RIDGE,
      mood(name,ms=2200){const from=now,to=now=MOODS[name];S.tween(ms,k=>apply(from,to,k));},
      update(){shine.material.opacity=.33+Math.sin(S.clock*7)*.03+Math.sin(S.clock*11.3)*.02;twinkle.size=.2+Math.sin(S.clock*1.7)*.02;}};
  }

  // ---------- MG18: Build the nativity scene ----------
  const crib={
    how:['A figure appears. Drag it to its place in the crib, or tap the place.','Too early for it? Tap \u201CKeep for later\u201D. The scene grows from Advent to Christmas and the Epiphany.','At the end, bring more people and move everything as you like.'],
    note:'When each figure is added is a custom, not a rule. In some homes the Wise Men start far away and come a little closer every day.',
    hints:true,
    start(c){
      const S=c.S,V=S.V,deck=practiceCribRound(c.seed),gifts=practiceCribGifts(c.seed),STEPS=deck.length+4,total=deck.length+gifts.length-1;
      const land=bethlehem(S),details=[],movers=[];
      let index=0,item=null,show=null,busy=true,stage='build',drag=null,correct=0,tune=null,manger=null,starItem=null;
      const wide={at:[0,1.56,.1],dir:[0,.17,1],w:3.95,h:4.85,d:.9};
      S.view(wide,1);S.orbit.maxYaw=.42;S.orbit.maxPitch=.16;
      // The places, each with a ring to aim at. The labels are small and stand clear of the rings, also on a phone.
      const spots={
        above:{name:'Sky',label:V(0,3.68,-.6),rings:[V(0,3.22,-.6)],up:true},
        roof:{name:'Roof',label:V(.66,land.ridge+.2,.2),rings:[V(0,land.ridge+.16,.2)],up:true},
        back:{name:'Back of the stable',label:V(0,1.42,-1.2),rings:[V(-.86,.02,-1.05),V(.86,.02,-1.05)]},
        beside:{name:'Beside the manger',label:V(-.66,.88,-.2),rings:[V(-.62,.02,-.2),V(.62,.02,-.2)]},
        middle:{name:'Middle',label:V(0,.44,-.12),rings:[V(0,.02,-.12)]},
        field:{name:'Field',label:V(-1.2,.34,.9),rings:[V(-1.2,.02,.9),V(1.15,.02,.9)]}
      };
      const ringShape=S.own(new THREE.RingGeometry(.24,.3,36)),ringMat=S.ownMat({color:'#ffe9a8',transparent:true,opacity:.6,depthWrite:false,side:THREE.DoubleSide});
      for(const [id,p] of Object.entries(spots)){
        // At a higher level the names come only with the answer, and then the places do not show either.
        p.spot=S.spot(p.label,c.rules.blind?'?':p.name,()=>choose(id),{kind:'place small',...(c.rules.blind?{aria:p.name}:{})});
        p.marks=p.rings.map(r=>{
          const m=new THREE.Mesh(ringShape,ringMat);m.position.copy(r);if(!p.up)m.rotation.x=-Math.PI/2;S.scene.add(m);
          const pad=S.part(m,new THREE.CircleGeometry(.36,20),S.ownMat({transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}));S.tap(pad,()=>choose(id));return m;
        });
      }
      S.tap(land.roof,()=>choose('roof'));
      const used={};
      const slots={
        manger:()=>[0,0,-.12,0],mary:()=>[-.6,0,-.16,.82],joseph:()=>[.62,0,-.24,-.7],ox:()=>[-.93,0,-1.06,.55],donkey:()=>[1.03,0,-1.14,-.66],
        shepherds:()=>[-1.3,0,.72,.95],sheep:()=>[-1.05,0,1.42,.5],
        angel:p=>p==='above'?[-1.0,2.62,-.4,.25]:used.star==='roof'?[-.62,land.ridge-.28,.2,.1]:[0,land.ridge+.12,.14,0],
        star:p=>p==='above'?[0,used.angel==='above'?3.05:3.2,-.6,0]:used.angel==='roof'?[.62,land.ridge-.3,.24,0]:[0,land.ridge+.14,.2,0]
      };
      const mark=on=>{for(const p of Object.values(spots)){p.spot.mark('off',!on).mark('right',false).mark('wrong',false).mark('unseen',!!c.rules.hidden);if(c.rules.blind)p.spot.say('?');for(const m of p.marks)m.visible=on;}};
      function held(id,px,fy=.83){
        const it=PracticeStage.item(S,bake(S,Crib[id](S)));
        show=PracticeStage.present(S,it,.5,fy,px);show.px=px;return it;
      }
      const roomy=()=>S.size.h-S.free.t-S.free.b;
      function deal(){
        const f=deck[index];busy=false;mark(true);
        c.progress(index,STEPS);
        item=held(f.id,Math.min(f.id==='kings'||f.id==='sheep'||f.id==='shepherds'?128:116,roomy()*.27));
        ask();
        c.dock([{text:'Keep for later',act:()=>choose('later')}]);
      }
      function ask(){
        const f=deck[index];
        c.task('Where '+(/s$/.test(f.name)&&f.id!=='jesus'&&f.id!=='mary'?'do ':/sheep|Men$/.test(f.name)?'do ':'does ')+f.name+' go?',c.hints?f.clue:'It is Advent. Build the crib.');
      }
      function choose(id){
        if(stage==='child'){if(id==='middle')lay();return;}
        if(busy||stage!=='build')return;
        busy=true;drag=null;show.stop();
        const f=deck[index],r=practiceCribAnswer(f,id),it=item;
        if(r.correct)correct++;details.push(r);
        c.cue(r.correct?'ok':'bad');
        if(c.rules.blind)for(const place of [id,r.goal])spots[place]?.spot.mark('unseen',false).say(spots[place].name);
        if(spots[id])spots[id].spot.mark(r.correct?'right':'wrong');
        if(!r.correct&&spots[r.goal])spots[r.goal].spot.mark('right');
        if(r.goal==='later'){const {at:p}=S.inFront(.5,1.35,50);S.fly(it,{at:p,scale:.02,lift:0},520,()=>{it.visible=false;});}
        else{
          const [x,y,z,turn]=slots[f.id](r.goal);used[f.id]=r.goal;
          S.fly(it,{at:V(x,y,z),scale:f.id==='angel'?.78:1,turn},780,()=>{if(r.correct)S.burst(it.position.clone().add(V(0,.4,0)),undefined,12);});
          if(f.id==='manger')manger=it;if(f.id==='star'){starItem=it;glow(S,it,1.7,'#ffd98a',.55,0,.28,-.05);}
          if(y<.1)movers.push({id:f.id,name:f.name.replace(/^the /,''),it});
        }
        const lead=r.correct?'Yes. ':r.goal==='later'?'Not yet. ':id==='later'?'No need to wait: '+PRACTICE_CRIB_PLACES[r.goal]+'. ':'Not there: '+PRACTICE_CRIB_PLACES[r.goal]+'. ';
        c.say(lead+f.why+cite(f.ref),r.correct?'ok':'bad');
        index++;c.progress(index,STEPS);
        const go=()=>{c.say('');if(index<deck.length)deal();else ready();};
        if(r.correct)c.later(2500,go);else c.next(go);
      }
      function ready(){
        stage='wait';mark(false);
        c.task('The stable is ready, and the manger is empty.','Advent is a time of waiting.');c.next(night,'It is Christmas!');
      }
      // ---------- Christmas ----------
      const choir=[[-1.45,3.1,-.9],[1.45,3.15,-.9],[.95,3.75,-1.3]].map(([x,y,z],i)=>{const a=bake(S,Crib.angel(S));a.position.set(x,y,z);a.rotation.set(.12,-x*.3,-x*.09);a.scale.setScalar(.001);a.visible=false;glow(S,a,1.6,'#ffe9b0',.3,0,.55,-.12);S.scene.add(a);return {a,y,i};});
      const holy=glow(S,S.scene,1.5,'#ffd98a',0,0,.5,-.1),warm=new THREE.PointLight(S.tint('#ffdf9e'),0,3.4,1.5);warm.position.set(0,.72,.12);S.scene.add(warm);
      function night(){
        stage='child';busy=false;land.mood('night');S.view({at:[0,.78,-.1],dir:[0,.3,1],w:2.5,h:2.55,d:.5},1500);
        item=held('jesus',Math.min(104,roomy()*.24),.86);
        spots.middle.spot.say('Manger');spots.middle.spot.mark('off',false).mark('unseen',false).mark('glow');
        c.progress(deck.length,STEPS);c.task('It is Christmas night.','Lay the Child Jesus in the manger.');
        c.dock([{text:'Lay him in the manger',kind:'primary',act:lay}]);
      }
      function lay(){
        if(stage!=='child'||busy)return;
        busy=true;stage='gloria';drag=null;show.stop();c.dock([]);spots.middle.spot.mark('off').mark('glow',false);
        const it=item;c.progress(deck.length+1,STEPS);
        S.fly(it,{at:V(0,.37,-.1),scale:1.18,turn:0,lift:.25},1100,()=>{
          manger.attach(it);S.burst(V(0,.55,-.1),'#ffe9a8',26);tune=carol('silent',2);
          S.tween(1500,k=>{holy.material.opacity=k*.6;warm.intensity=k*1.5;});
          c.task('\u201CGlory to God in the highest!\u201D','The angels sang on the night when Jesus was born. (Luke 2:14)');
          c.later(1100,()=>{
            S.view(wide,2400);
            choir.forEach((x,i)=>c.later(500+i*420,()=>{x.a.visible=true;S.tween(1000,k=>x.a.scale.setScalar(Math.max(.001,.5*k)));}));
          });
          c.later(6200,()=>c.next(epiphany,'On to the Epiphany'));
        });
      }
      // ---------- the Epiphany ----------
      const kings={},KINGS=['gold','incense','myrrh'];
      function epiphany(){
        stage='gifts';busy=true;land.mood('epiphany');tune=carol('faithful',2);
        for(const x of choir)S.tween(1200,k=>x.a.scale.setScalar(Math.max(.001,.5*(1-k))),()=>{x.a.visible=false;});
        c.progress(deck.length+2,STEPS);c.task('Wise Men arrive from the East.','They have followed the star. (Matthew 2:1\u201311)');
        const camel=S.group();camel.add(bake(S,Crib.camel(S)));arrive(camel,[1.72,-.55,-.75],0);
        movers.push({id:'camel',name:'camel',it:camel});
        KINGS.forEach((id,i)=>{
          const g=S.group(),up=bake(S,Crib.king(S,id,false)),down=bake(S,Crib.king(S,id,true));down.visible=false;g.add(up,down);
          kings[id]={g,up,down};arrive(g,[[1.5,.3,-1.5],[1.62,.86,-1.7],[1.32,1.36,-1.9]][i],i+1);
          movers.push({id,name:'Wise Man with '+(id==='incense'?'frankincense':id),it:g});
        });
        c.later(3300,()=>askGift(0));
      }
      // Statues have no legs to walk with: they are moved along in little hops, as a child would do it.
      function arrive(g,[x,z,turn],i){
        const from=V(x+3.4+i*.45,0,z+.2);g.rotation.y=-Math.PI/2;g.position.copy(from);
        S.tween(2500+i*180,k=>{const e=1-(1-k)*(1-k);g.position.set(from.x+(x-from.x)*e,Math.abs(Math.sin(k*20))*.045*(1-k*k),from.z+(z-from.z)*e);g.rotation.y=-Math.PI/2+(turn+Math.PI/2)*Math.max(0,k*3-2);});
      }
      function askGift(n){
        const gift=gifts[n];let first=true;busy=false;
        if(n===gifts.length-1){c.task('One Wise Man is left.','He brings '+gift.name.toLowerCase()+'.');give(gift,n,'');return;}
        c.task(gift.asks,'');
        c.dock(PRACTICE_CRIB_GIFTS.map(g=>({text:g.name,disabled:!!kings[g.id].given,act:b=>{
          if(busy)return;
          if(g!==gift){first=false;b.disabled=true;b.classList.add('wrong');c.cue('bad');c.say('Not that one. Think again.','bad');return;}
          busy=true;if(first)correct++;details.push({correct:first,text:gift.name+': '+gift.why,ref:gift.ref});give(gift,n,'Yes. ');
        }})),{columns:3});
      }
      function give(gift,n,lead){
        const k=kings[gift.id],[x,z]=[[.74,.5],[1.24,.26],[1.02,.98]][n],p0=k.g.position.clone(),r0=k.g.rotation.y,r1=Math.atan2(-x,-.12-z)*.92;k.given=true;
        c.cue('ok');c.say(lead+gift.why+cite(gift.ref),'ok');c.dock([]);
        S.tween(1100,e=>{k.g.position.set(p0.x+(x-p0.x)*e,Math.abs(Math.sin(e*13))*.04*(1-e),p0.z+(z-p0.z)*e);k.g.rotation.y=r0+(r1-r0)*e;},()=>{k.up.visible=false;k.down.visible=true;S.burst(V(x,.4,z),undefined,12);});
        c.later(3000,()=>{c.say('');if(n+1<gifts.length)askGift(n+1);else free();});
      }
      // ---------- your own crib ----------
      const GUESTS={water:[-1.74,1.78],baker:[1.62,1.5],drummer:[-.72,2.05],children:[.62,1.95],poor:[-.4,1.12]};
      function free(){
        stage='free';busy=false;c.progress(STEPS-1,STEPS);
        S.view({at:[0,1.42,.35],dir:[0,.36,1],w:4.25,h:5.1,d:1.1},1400);
        for(const m of movers)grip(m);
        invite();
      }
      function invite(){
        c.task('Now make the crib your own.','Everyone may come. Tap a figure to move it, or drag it.');
        c.dock([...PRACTICE_CRIB_VISITORS.map(v=>({text:v.name,disabled:movers.some(m=>m.id===v.id),act:b=>{b.disabled=true;visit(v);}})),{text:'Finish',kind:'primary',act:()=>{stage='done';c.progress(STEPS,STEPS);c.finish({correct,total,details});}}],{columns:3});
      }
      // Moving without dragging: tap a figure, then tap a place or use the buttons.
      let picked=null,aim=null;
      function pickUp(m){
        if(stage!=='free')return;
        picked?.spot.mark('picked',false);picked=m;m.spot.mark('picked');c.cue('tick');c.say('');
        c.task('Moving: '+m.name,'Tap a place on the ground, or use the buttons.');
        const by=(dx,dz)=>()=>move(m,m.it.position.x+dx,m.it.position.z+dz);
        c.dock([{text:'\u25C0 Left',act:by(-.2,0)},{text:'\u25B2 Back',act:by(0,-.2)},{text:'Right \u25B6',act:by(.2,0)},{text:'\u25BC Forward',act:by(0,.2)},{text:'Done',kind:'primary',act:putDown}],{columns:3,focus:true});
      }
      function putDown(){
        const m=picked,byButton=byKeyboard();if(!m)return;
        picked=null;m.spot.mark('picked',false);invite();if(byButton)m.spot.el.focus({preventScroll:true});
      }
      const byKeyboard=()=>!!document.activeElement?.matches(':focus-visible');
      function walk(m,x,z){
        const p=m.it.position,x0=p.x,z0=p.z,trip=m.trip={};c.cue('tick');
        S.tween(450,k=>{if(m.trip===trip){place(m,x0+(x-x0)*k,z0+(z-z0)*k);p.y=Math.abs(Math.sin(k*9.4))*.05;}});
      }
      const faceCrib=(x,z)=>Math.atan2(manger.position.x-x,manger.position.z-z)*.8;
      function visit(v){
        const it=S.group(),[x,z]=GUESTS[v.id],from=V(x*1.5,0,4.2),m={id:v.id,name:v.name,it};it.add(bake(S,Crib[v.id](S)));
        c.cue('tick');c.say('There is room for everyone at the crib. (Admirabile signum 6)','ok');movers.push(m);grip(m);
        m.coming=S.tween(1300,k=>{if(m.held)return;it.position.set(from.x+(x-from.x)*k,Math.abs(Math.sin(k*13))*.05*(1-k),from.z+(z-from.z)*k);it.rotation.y=Math.PI+(faceCrib(x,z)-Math.PI)*Math.max(0,k*2-1);});
      }
      // Each figure can be dragged, or moved with the arrow keys when it has the focus.
      function grip(m){S.tap(m.it,()=>{});m.spot=S.spot(m.it,m.name,()=>{if(m===picked)putDown();else pickUp(m);},{kind:'grip',dy:new THREE.Box3().setFromObject(m.it).max.y-m.it.position.y+.16,alone:true,aria:'Move the figure: '+m.name});}
      function move(m,x,z){m.trip=null;place(m,x,z);}
      function place(m,x,z){
        m.held=true;m.it.position.x=clamp(x,-1.95,1.95);m.it.position.z=clamp(z,-1.5,2.3);m.turning=m.id!=='manger';
        if(m.id==='manger'){holy.position.set(m.it.position.x,.5,m.it.position.z+.02);warm.position.set(m.it.position.x,.72,m.it.position.z+.24);}
      }
      const ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
      const share=(x,y)=>[(x-S.free.l)/Math.max(1,S.size.w-S.free.l-S.free.r),(y-S.free.t)/Math.max(1,S.size.h-S.free.t-S.free.b)];
      const onScreen=p=>{const q=p.clone().project(S.cam);return [(q.x+1)/2*S.size.w,(1-q.y)/2*S.size.h];};
      // Fingers are wide and the figures small: just beside one is near enough.
      function close(x,y){
        let best=null,near=30;
        for(const m of movers){const [a,b]=onScreen(m.it.position.clone().add(V(0,.25,0))),d=Math.hypot(a-x,b-y);if(d<near){near=d;best=m;}}
        return best;
      }
      // Where a dragged figure would go if it were let go here.
      function under(x,y){
        let best=null,near=stage==='child'?120:86;
        for(const [id,p] of Object.entries(spots)){
          if(stage==='child'&&id!=='middle')continue;
          for(const r of [...p.rings,p.label]){const [a,b]=onScreen(r),d=Math.hypot(a-x,b-y);if(d<near){near=d;best=id;}}
        }
        return best;
      }
      deal();
      return {
        hints(){if(stage==='build'&&!busy)ask();},
        down(x,y){
          if(stage==='free'){
            const hit=S.hitAt(x,y),m=hit&&movers.find(o=>o.it===hit.object)||!picked&&close(x,y),p=m&&S.onPlane(x,y,ground);aim=[x,y];if(!p)return false;
            drag={m,x,y,dx:m.it.position.x-p.x,dz:m.it.position.z-p.z,moved:false};c.say('');return true;
          }
          if(busy||!show?.on)return false;
          const [fx,fy]=share(x,y);
          if(Math.hypot((fx-show.fx)*(S.size.w-S.free.l-S.free.r),(fy-show.fy)*roomy())>show.px*.75)return false;
          drag={fx:show.fx-fx,fy:show.fy-fy,home:[show.fx,show.fy]};return true;
        },
        move(x,y){
          if(!drag)return;
          if(drag.m){
            if(Math.hypot(x-drag.x,y-drag.y)>9)drag.moved=true;
            const p=drag.moved&&S.onPlane(x,y,ground);if(p)move(drag.m,p.x+drag.dx,p.z+drag.dz);return;
          }
          const [fx,fy]=share(x,y);show.fx=fx+drag.fx;show.fy=fy+drag.fy;
          const over=under(x,y);for(const [id,p] of Object.entries(spots))p.spot.mark('chosen',id===over);drag.over=over;
        },
        up(){
          const d=drag;if(!d)return;
          this.cancel();
          if(d.m){if(!d.moved){if(d.m===picked)putDown();else pickUp(d.m);}}
          else if(d.over)choose(d.over);
        },
        // The how-to card opened in the middle of a drag, or the phone broke the touch off: the figure goes back
        // to the hand, and nothing is chosen.
        cancel(){
          const d=drag;drag=null;for(const p of Object.values(spots))p.spot.mark('chosen',false);
          if(d&&!d.m&&!busy)[show.fx,show.fy]=d.home;
        },
        leave(){this.cancel();},
        // With a figure picked up, a tap on the ground sends it there.
        tap(){
          const p=stage==='free'&&picked&&aim&&S.onPlane(...aim,ground);if(!p)return false;
          walk(picked,p.x,p.z);return true;
        },
        key(k){
          const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[k],m=d&&stage==='free'&&(movers.find(o=>o.spot?.el===document.activeElement)||picked);if(!m)return false;
          move(m,m.it.position.x+d[0]*.1,m.it.position.z+d[1]*.1);return true;
        },
        update(dt){
          if(show?.on)show.frame(dt);
          tune?.(dt);land.update();ringMat.opacity=c.rules.hidden?0:.5+Math.sin(S.clock*3.5)*.2;
          if(starItem)starItem.rotation.z=Math.sin(S.clock*1.1)*.05;
          for(const {a,y,i} of choir)if(a.visible)a.position.y=y+Math.sin(S.clock*1.3+i*2)*.05;
          for(const m of movers){
            if(m.turning){const p=m.it.position,d=faceCrib(p.x,p.z)-m.it.rotation.y;m.it.rotation.y+=Math.atan2(Math.sin(d),Math.cos(d))*Math.min(1,dt*4);}
            if(stage==='free'&&m.held)m.it.position.y+=((drag?.m===m?.07:0)-m.it.position.y)*Math.min(1,dt*14);
          }
        }
      };
    }
  };

  // ---------- what hangs on the tree ----------
  // The signs of the story are small gold medals, about .3 across, that look along +z.
  const Signs={
    apple(S,g){S.ball(g,.062,S.mat('#d3342c'),-.018,-.012,.035).scale.set(1,1,.7);S.ball(g,.062,S.mat('#d3342c'),.018,-.012,.035).scale.set(1,1,.7);rod(S,g,at(0,.035,.04),at(.012,.085,.04),.007,.006,S.mat('#5b3a20'));const l=S.ball(g,.032,S.mat('#3f8f46'),.042,.075,.042);l.scale.set(1.2,.5,.3);l.rotation.z=.5;},
    ark(S,g){const wood=S.mat('#8a5a34','wood');cut(S,g,[[-.1,.0],[.1,.0],[.07,-.055],[-.07,-.055]],.04,wood,0,0,.015);S.box(g,.09,.05,.03,S.mat('#d9a35c','wood'),0,.025,.033);cut(S,g,[[-.062,.0],[.062,.0],[0,.045]],.04,S.mat('#a5322c'),0,.05,.014);for(let i=0;i<5;i++)S.ball(g,.024,S.mat('#4b9bdc'),-.08+i*.04,-.068,.03).scale.set(1,.55,.6);},
    ram(S,g){for(const [x,y] of [[-.05,.0],[-.02,.025],[.015,.0],[-.02,-.02]])S.ball(g,.042,S.mat('#d8c7a4'),x,y,.03).scale.z=.7;S.ball(g,.03,S.mat('#5e4a3c'),.066,.03,.042).scale.set(1.2,.9,.8);S.ring(g,.024,.0095,S.mat('#e8c25a','gold'),.045,.048,.062);for(const x of [-.055,.015])rod(S,g,at(x,-.03,.03),at(x,-.088,.03),.009,.008,S.mat('#5e4a3c'));},
    ladder(S,g){const m=S.mat('#b7782f','wood');for(const s of [-1,1])S.box(g,.014,.2,.014,m,s*.036,0,.03);for(let i=0;i<5;i++)S.box(g,.078,.011,.012,m,0,-.075+i*.038,.03);},
    coat(S,g){const c=['#d3342c','#f0b429','#2f8a50','#3a78c9','#8a4bb0','#e8772e'];for(let i=0;i<5;i++)cut(S,g,[[-.0145,.075],[.0145,.075],[.0145+(i-2)*.0045,-.088],[-.0145+(i-2)*.0045,-.088]],.018,S.mat(c[i]),(i-2)*.029,0,.015);for(const s of [-1,1])for(let k=0;k<3;k++)S.box(g,.026,.05,.017,S.mat(c[k+2]),s*(.076+k*.018),.045-k*.021,.024,0,0,-s*.75);S.ring(g,.022,.006,S.mat('#e8c25a','gold'),0,.077,.028);},
    tablets(S,g){for(const s of [-1,1]){const m=S.mat('#a9adb3','stone');S.box(g,.072,.11,.02,m,s*.041,-.02,.026);S.tube(g,.036,.036,.02,m,s*.041,.035,.026,Math.PI/2);for(let i=0;i<5;i++)S.box(g,.045,.006,.004,S.mat('#54595f'),s*.041,.032-i*.022,.038);}},
    harp(S,g){const m=S.mat('#e0a92f','gold');rod(S,g,at(-.055,-.08,.03),at(-.055,.085,.03),.009,.009,m);rod(S,g,at(-.055,-.08,.03),at(.07,.03,.03),.012,.01,m);const top=S.part(g,new THREE.TorusGeometry(.065,.009,8,20,Math.PI*.85),m,.008,.06,.03,0,0,-.18);top.scale.y=.62;for(let i=0;i<5;i++)rod(S,g,at(-.035+i*.02,-.055+i*.018,.03),at(-.035+i*.02,.088-Math.abs(i-1.5)*.007,.03),.002,.002,S.mat('#7a5a18'));},
    shoot(S,g){S.tube(g,.046,.062,.06,S.mat('#7a5230','wood'),0,-.066,.03);S.tube(g,.04,.04,.006,S.mat('#e0bd84'),0,-.034,.03);rod(S,g,at(.004,-.035,.035),at(.012,.075,.04),.007,.005,S.mat('#3f8f46'));for(const [x,y,r] of [[.045,.03,.6],[-.028,.05,-.6],[.04,.08,.7],[.0,.1,.0]]){const l=S.ball(g,.03,S.mat('#58b05a'),x,y,.042);l.scale.set(1.15,.5,.3);l.rotation.z=r+(x<0?Math.PI:0);}},
    fish(S,g){const m=S.mat('#3a78a8');S.ball(g,.066,m,.012,.0,.03).scale.set(1.25,.78,.55);cut(S,g,[[0,0],[-.055,.05],[-.042,0],[-.055,-.05]],.014,m,-.058,.004,.022);S.ball(g,.05,S.mat('#d8e8f0'),.03,-.02,.036).scale.set(1.2,.6,.55);S.ball(g,.007,S.mat('#10202c'),.066,.018,.062);for(const x of [0,.014,-.014])S.ball(g,.009,S.mat('#8fd0f0'),.012+x*1.3,.075+Math.abs(x)*1.2,.03);},
    lily(S,g){const green=S.mat('#3f8f46');rod(S,g,at(0,-.1,.028),at(0,.03,.032),.006,.006,green);for(const s of [-1,1]){const l=S.ball(g,.04,green,s*.034,-.05,.03);l.scale.set(.28,1.15,.25);l.rotation.z=-s*.75;}for(let i=0;i<5;i++){const a=(i-2)*.52,p=S.ball(g,.04,S.mat('#ffffff'),Math.sin(a)*.04,.035+Math.cos(a)*.04,.04);p.scale.set(.36,1.05,.3);p.rotation.z=-a;}for(const s of [-1,0,1])rod(S,g,at(0,.035,.05),at(s*.014,.07,.056),.0025,.004,S.mat('#e8a62a'));},
    hammer(S,g){rod(S,g,at(-.055,-.085,.03),at(.035,.045,.03),.012,.01,S.mat('#a8743f','wood'));const h=S.box(g,.11,.042,.036,S.mat('#6d7680','silver'),.036,.05,.032,0,0,-.605);h.castShadow=false;},
    shell(S,g){const m=[S.mat('#f7d6bd'),S.mat('#e9a987')];for(let i=0;i<9;i++){const a=(i-4)*.235,r=.135-Math.abs(i-4)*.007;rod(S,g,at(0,-.065,.022),at(Math.sin(a)*r,-.065+Math.cos(a)*r,.032),.007,.0165,m[i%2]);}S.box(g,.05,.02,.02,m[1],0,-.07,.024);},
    wheat(S,g){const m=S.mat('#dba432'),pale=S.mat('#efc75a');for(let s=-1;s<=1;s++){const top=at(s*.055,.05,.03);rod(S,g,at(s*.012,-.095,.03),top,.0045,.004,m);for(let i=0;i<7;i++){const k=S.ball(g,.0175,i%2?m:pale,top.x*(.86+i*.06)+(i%2?.011:-.011),top.y-.03+i*.0155,.034);k.scale.set(.62,1.05,.6);k.rotation.z=(i%2?-.4:.4)-s*.3;}}S.box(g,.046,.014,.022,S.mat('#a5322c'),0,-.045,.032);},
    candle(S,g){S.lathe(g,[[0,0],[.055,0],[.05,.012],[.018,.02],[0,.02]],S.mat(GOLD,'gold'),0,-.095,.034);S.tube(g,.02,.021,.1,S.mat('#fff7e2'),0,-.028,.034);S.ball(g,.018,S.mat('#ff9f2e','glow'),0,.055,.036).scale.set(.85,1.75,.8);S.ball(g,.009,S.mat('#fff2b8','glow'),0,.048,.05).scale.y=1.7;for(let i=0;i<8;i++){const a=i*TURN/8+.39;S.box(g,.005,.022,.005,S.mat('#f0b429','glow'),Math.sin(a)*.052,.055+Math.cos(a)*.052,.022,0,0,-a);}}
  };
  function medal(S,id){
    const g=S.group(null),gold=S.mat('#e2b13c','gold');
    S.tube(g,.142,.142,.018,S.mat(['fish','lily','shell','tablets'].includes(id)?'#d8e7f3':id==='candle'?'#33406e':'#fff6df'),0,0,0,Math.PI/2);S.ring(g,.145,.0145,gold,0,0,.002);S.ring(g,.022,.0055,gold,0,.177,0);
    Signs[id](S,g);return g;
  }
  const Decor={
    red:S=>bauble(S,'#c0141f'),gold:S=>bauble(S,'#e3a51c'),blue:S=>bauble(S,'#1c4fd0'),
    straw(S){const g=S.group(null);for(let i=0;i<8;i++){const a=i*Math.PI/8;S.box(g,.27-(i%2)*.06,.011,.011,S.mat(i%2?'#f6e2a8':'#e9c977'),0,0,.02+(i%2)*.006,0,0,a);}S.ring(g,.036,.008,S.mat('#c8433a'),0,0,.034);return g;},
    bow(S){const g=S.group(null),m=S.mat('#c8242c','cloth');for(const s of [-1,1]){const l=S.ball(g,.062,m,s*.06,.018,.03);l.scale.set(1.15,.78,.5);l.rotation.z=s*.35;cut(S,g,[[-.018,0],[.018,0],[.026,-.14],[0,-.118],[-.026,-.14]],.01,m,s*.02,.0,.025,s*.32);}S.ball(g,.028,S.mat('#e23a40'),0,.01,.05);return g;},
    bell(S){const g=S.group(null),m=S.mat('#e2b13c','gold');S.lathe(g,[[.092,-.085],[.095,-.078],[.07,-.045],[.058,.02],[.04,.058],[0,.07]],m,0,.0,.05);S.ball(g,.021,S.mat('#a9782a','gold'),0,-.088,.05);S.ring(g,.018,.005,m,0,.085,.05);S.box(g,.07,.024,.02,S.mat('#2f8a50'),0,.062,.085,0,0,.3);S.box(g,.07,.024,.02,S.mat('#2f8a50'),0,.062,.085,0,0,-.3);return g;}
  };
  function bauble(S,colour){
    const g=S.group(null),m=S.ownMat({color:colour,roughness:.32,emissive:S.tint(colour),emissiveIntensity:.22},false);
    S.ball(g,.087,m,0,-.01,.05);S.tube(g,.022,.024,.026,S.mat('#e2b13c','gold'),0,.082,.05);S.ring(g,.014,.004,S.mat('#e2b13c','gold'),0,.105,.05);
    S.part(g,new THREE.CircleGeometry(.02,14),S.ownMat({color:'#ffffff',transparent:true,opacity:.65,depthWrite:false}),-.032,.03,.127);return g;
  }

  // ---------- MG19: Decorate the Christmas tree ----------
  const tree={
    how:['Swipe to turn the tree and wind on the lights.','Hear a part of the Bible story, choose its sign, and hang it where you like.','Decorate the tree all the way round. Then light it.'],
    note:'A Christmas tree is a custom of homes and parishes, not a part of the Mass. Never put real candles on a tree.',
    plain:'free',
    option:{label:'What will you do?',value:'signs',values:[['signs','Signs of the story'],['free','Just decorate']]},
    start(c){
      const S=c.S,V=S.V,{radius,rise,sizes}=PRACTICE_TREE,LOW=.62,round=c.option==='signs'?practiceTreeRound(c.seed,c.rules.count,{met:c.met,choices:c.rules.choices}):[],STEPS=round.length+5;
      const {hemi,sun}=S.scene.userData.lights,hung=[],answers=[],pretty=[];
      let stage='lights',index=0,step=0,yaw=0,speed=0,press=null,turning=false,busy=false,tray=[],item=null,show=null,gift=null,tune=null,lit=-1,chosen='red';
      room();
      const spin=S.group(),R=h=>radius(clamp(h,0,1)),height=h=>LOW+h*rise,on=(a,h,out=0)=>V(Math.sin(a)*(R(h)+out),height(h),Math.cos(a)*(R(h)+out));
      buildTree();
      // The shape that is tapped.
      const shell=S.part(spin,new THREE.CylinderGeometry(.09,R(0)+.06,rise+.1,30,1,true),S.ownMat({transparent:true,opacity:0,depthWrite:false}),0,LOW+rise/2,0);
      S.tap(shell,()=>{});
      const wide={at:[0,1.82,0],dir:[0,.12,1],w:2.75,h:3.85,d:1.15},above={at:[0,1.42,0],dir:[0,.12,1],w:2.75,h:4.75,d:1.15};
      S.view(wide,1);S.orbit.on=false;

      function room(){
        PracticeStage.church(S,{wall:-2.9,step:false,crucifix:false});
        // The wall goes on beyond the pillars, for wide screens.
        S.part(S.scene,new THREE.PlaneGeometry(50,14),S.mat('#ece3d0','stone'),0,7,-2.93);
        S.part(S.scene,new THREE.CircleGeometry(1.75,48),S.mat('#a5322c','cloth'),0,.01,.1,-Math.PI/2);S.part(S.scene,new THREE.RingGeometry(1.6,1.67,48),S.mat('#e4c36d'),0,.014,.1,-Math.PI/2);
        hemi.intensity=.7;sun.intensity=1.2;sun.position.set(2.5,5.5,6);
      }
      function buildTree(){
        const needles=S.picture(256,256,(g,w,h)=>{
          g.fillStyle='#1f5a34';g.fillRect(0,0,w,h);
          for(let i=0;i<2600;i++){const x=(i*61.7)%w,y=(i*i*.137+i*17.3)%h,a=1.57+Math.sin(i*2.1)*.75,l=9+(i%8);g.strokeStyle=['#2f7d47','#174427','#3f9455','#27693b','#57a866'][i%5];g.lineWidth=1.1;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke();}});
        needles.wrapS=needles.wrapT=THREE.RepeatWrapping;needles.repeat.set(5,1);
        const green=S.ownMat({map:needles,roughness:1,side:THREE.DoubleSide,vertexColors:true},false),TIERS=8;
        const sprig=S.own(new THREE.ConeGeometry(.034,.2,5)),sprigs=[];sprig.translate(0,.06,0);
        for(let i=0;i<TIERS;i++){
          const h=i/TIERS,bottom=R(h)*1.03,y=height(h)-.05,tall=rise/TIERS*1.75,n=44,above=i===TIERS-1?.01:i===TIERS-2?.07:Math.min(bottom*.52,R(h+1/TIERS)*.7);
          const geometry=new THREE.CylinderGeometry(above,bottom,tall,n,4,true),p=geometry.attributes.position,shade=[];
          for(let k=0;k<p.count;k++){
            const col=k%(n+1)%n,row=Math.floor(k/(n+1))/4,x=p.getX(k),z=p.getZ(k),jag=1+row*row*(Math.sin(col*2.4+i)*.045+(col%2?.05:-.03));
            p.setXYZ(k,x*jag,p.getY(k)-row*row*(col%2?.035:-.02)-Math.sin(row*Math.PI)*.03,z*jag);
            const lightness=i===TIERS-1?1:.42+.68*Math.min(1,row*1.15);shade.push(lightness,lightness,lightness);
          }
          geometry.setAttribute('color',new THREE.Float32BufferAttribute(shade,3));geometry.computeVertexNormals();S.part(spin,geometry,green,0,y+tall/2,0);
          for(let k=0,m=Math.round(10+bottom*24);k<m;k++){const a=k*TURN/m+i,o=new THREE.Object3D();o.position.set(Math.sin(a)*bottom*.95,y+.02+Math.sin(k*5.3)*.03,Math.cos(a)*bottom*.95);o.rotation.set(0,a,0);o.rotateX(1.95+Math.sin(k*3.1)*.22);o.scale.setScalar(.75+.3*Math.abs(Math.sin(k*1.7)));o.updateMatrix();sprigs.push(o.matrix);}
        }
        const tips=S.own(new THREE.InstancedMesh(sprig,S.mat('#2f7d47'),sprigs.length));sprigs.forEach((m,i)=>tips.setMatrixAt(i,m));tips.castShadow=true;tips.frustumCulled=false;spin.add(tips);
        S.tube(spin,.085,.1,LOW,S.mat('#6a4226','wood'),0,LOW/2,0);
        S.lathe(spin,[[0,0],[.26,0],[.33,.34],[.35,.35],[.35,.4],[.3,.4],[.28,.34],[0,.33]],S.mat('#b8603a'));S.ring(spin,.318,.012,S.mat('#f3ddb0'),0,.25,0,Math.PI/2);
      }

      // ---------- the string of lights ----------
      const TURNS=5.5,GOAL=TURNS*TURN,BULBS=['#ffcf4a','#ff5b4a','#58b7ff','#5fe08a','#ff9ae0'],string={way:0,wound:0};
      const reel=S.group(S.scene,0,0,.55);S.tube(reel,.14,.14,.05,S.mat('#a8743f','wood'),0,.05,0);S.tube(reel,.14,.14,.05,S.mat('#a8743f','wood'),0,.25,0);S.tube(reel,.09,.09,.16,S.mat('#1c4a2c'),0,.15,0);reel.visible=false;
      const lead=S.tube(S.scene,.008,.008,1,S.mat('#1c4a2c'),0,0,0);lead.visible=false;
      function begin(way){
        string.way=way;string.from=yaw;
        const start=-way*Math.PI/2-yaw,path=u=>on(start-way*u*GOAL,.01+.9*u,.02);
        class Winding extends THREE.Curve{getPoint(t,to=new THREE.Vector3()){return to.copy(path(t));}getPointAt(t,to){return this.getPoint(t,to);}getTangentAt(t,to){return this.getTangent(t,to);}}
        string.path=path;string.wire=S.part(spin,new THREE.TubeGeometry(new Winding(),420,.0075,5,false),S.mat('#1c4a2c'));string.wire.geometry.setDrawRange(0,0);
        // Bulbs at even distances along the string.
        const bulbs=[];let gone=0,last=path(0);
        for(let i=1;i<=1600;i++){const p=path(i/1600);gone+=p.distanceTo(last);last=p;if(gone>=.165){gone=0;bulbs.push({u:i/1600,p});}}
        const shape=S.own(new THREE.SphereGeometry(.024,10,8)),m=new THREE.Matrix4();
        string.sets=BULBS.map((colour,k)=>{
          const mine=bulbs.filter((b,i)=>i%BULBS.length===k),material=S.ownMat({color:colour}),mesh=S.own(new THREE.InstancedMesh(shape,material,mine.length));
          material.color.multiplyScalar(.45);mine.forEach((b,i)=>mesh.setMatrixAt(i,m.makeTranslation(b.p.x*1.015,b.p.y-.012,b.p.z*1.015)));mesh.count=0;mesh.frustumCulled=false;spin.add(mesh);
          const g=S.own(new THREE.BufferGeometry());g.setAttribute('position',new THREE.Float32BufferAttribute(mine.flatMap(b=>[b.p.x*1.04,b.p.y,b.p.z*1.04]),3));g.setDrawRange(0,0);
          const halo=S.own(new THREE.PointsMaterial({size:.4,map:glowPicture(S),color:S.tint(colour),transparent:true,opacity:.9,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false})),points=new THREE.Points(g,halo);points.frustumCulled=false;spin.add(points);
          return {colour,mine,mesh,material,halo,g};
        });
        reel.position.x=-way*1.25;reel.visible=lead.visible=true;
      }
      // The tree only turns the way the string is being wound.
      function wind(by){
        if(stage!=='lights'||!by)return 0;
        if(!string.way)begin(Math.sign(by));
        const more=Math.min(GOAL-string.wound,Math.max(0,by*string.way));
        string.wound+=more;const u=string.wound/GOAL;
        string.wire.geometry.setDrawRange(0,Math.floor(u*420)*30);
        for(const s of string.sets)s.mesh.count=s.mine.filter(b=>b.u<=u).length;
        return more*string.way;
      }
      function drawLead(){
        if(!lead.visible)return;
        const p=spin.localToWorld(string.path(string.wound/GOAL)),q=V(reel.position.x,.17,reel.position.z),d=p.clone().sub(q);
        lead.position.copy(p).add(q).multiplyScalar(.5);lead.scale.y=d.length();lead.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());
        reel.rotation.y=string.wound*string.way*2;
      }
      const forward=n=>{step=n===undefined?step+1:n;c.progress(step,STEPS);};
      function lights(){
        forward(0);c.task('Wind the lights round the tree.','Swipe across the tree to turn it.');
        c.dock([{text:'Turn the tree',id:'turn',kind:'primary hold',hold:down=>{turning=down;c.pressed(down,'turn');}}]);
      }
      function wound(){
        stage='pause';turning=false;speed*=.4;reel.visible=lead.visible=false;c.cue('ok');S.burst(V(0,height(.95),.2));forward();
        c.task('The lights are on the tree.','');c.say('They are a sign of Christ, the true light. We switch them on at the end. (John 1:9)','ok');c.dock([]);
        c.next(()=>{c.say('');if(round.length)ask();else decorate();});
      }

      // ---------- the signs of the story ----------
      const pixels=()=>Math.min(92,(S.size.w-S.free.l-S.free.r)*.23,(S.size.h-S.free.t-S.free.b)*.2);
      function ask(){
        const sign=round[index];let first=true;stage='ask';busy=false;S.view(above,700);
        c.met.push(sign.id);c.task('Which sign tells this story?',sign.asks);
        const name=id=>PRACTICE_TREE_SIGNS.find(s=>s.id===id).name;
        const pick=(id,b)=>{
          if(stage!=='ask'||busy)return;
          const t=tray.find(x=>x.id===id);if(t.off)return;
          if(id!==sign.id){first=false;t.off=true;b=b||t.button;b.disabled=true;b.classList.add('wrong');c.cue('bad');c.say('Not the '+name(id).toLowerCase()+'. Try another sign.','bad');t.show.stop();const size=t.it.scale.x;S.tween(300,k=>t.it.scale.setScalar(Math.max(.0001,size*(1-k))),()=>{t.it.visible=false;});return;}
          answers.push({...sign,correct:first});c.cue('ok');c.say('Yes. '+sign.why+cite(sign.ref),'ok');
          for(const x of tray){S.untap(x.it);if(x!==t){x.off=true;x.show.stop();x.it.visible=false;}}
          item=t.it;show=t.show;stage='hang';const from=show.fx;S.tween(350,k=>{show.fx=from+(.5-from)*k;show.fy=.87-.13*k;}); // clear of the message below
          c.task('Hang the '+sign.name.toLowerCase()+' on the tree.','Tap a place, or drag it there. Swipe to turn the tree.');
          c.dock([{text:'Hang it here',kind:'primary',act:()=>hangSign(practiceTreeFree(hung,-yaw,sizes.sign))}]);
        };
        const buttons=c.dock(sign.choices.map(id=>({text:name(id),act:b=>pick(id,b)})),{columns:sign.choices.length>3?2:3});
        tray=sign.choices.map((id,i)=>{
          const it=PracticeStage.item(S,bake(S,medal(S,id))),s=PracticeStage.present(S,it,sign.choices.length>3?.14+i*.24:.17+i*.33,.87,pixels()*(sign.choices.length>3?.78:1)),t={id,it,show:s,button:null};
          S.tap(it,()=>pick(id));return t;
        });
        tray.forEach((t,i)=>{t.button=buttons[i];});
      }
      // Hangs the sign that is in the hand. It flies to its branch, and turns with the tree from then on.
      function hangSign(want){
        if(stage!=='hang'||busy)return;
        busy=true;show.stop();speed=0;c.dock([]);
        const spot=practiceTreeHang(hung,want,sizes.sign),it=item,size=1.12,p=on(spot.a,spot.h,.15);hung.push(spot);
        S.fly(it,{at:spin.localToWorld(p.clone()).add(V(0,-it.userData.tall*size/2,0)),scale:size,turn:spot.a+yaw},620,()=>{
          // Set afresh: read back from the turned tree, the same direction can come out as a half turn about two axes.
          spin.attach(it);it.rotation.set(0,spot.a,0);it.userData.swing=.3;swinging.push(it);c.cue('tick');S.burst(it.position.clone().applyMatrix4(spin.matrixWorld).add(V(0,.15,.1)),undefined,10);
          forward();index++;
          c.later(1500,()=>{c.say('');if(index<round.length)ask();else decorate();});
        });
      }

      // ---------- decorating freely ----------
      const swinging=[],models={},PALETTE=[['red','Red','#c9252d'],['gold','Gold','#e3ac2c'],['blue','Blue','#2b62c0'],['straw','Star','#e9c977'],['bow','Bow','#c8242c'],['bell','Bell','#e2b13c']],MOST=60;
      function add(want){
        if(stage!=='decorate')return;
        const spot=pretty.length<MOST&&practiceTreeHang(hung,want,sizes[chosen]);if(!spot){c.say('The tree is full. Light it, or take something off.','hint');return;}
        const holder=S.group(spin),p=on(spot.a,spot.h,.05);
        const model=models[chosen]||(models[chosen]=bake(S,Decor[chosen](S))),copy=model.clone();
        holder.add(copy);holder.position.copy(p);holder.rotation.y=spot.a;holder.userData.swing=.35;swinging.push(holder);
        hung.push(spot);pretty.push({spot,holder});c.cue('tick');c.say('');S.tween(260,k=>holder.scale.setScalar(Math.max(.01,k*1.25)));tell();
      }
      function undo(){
        const last=pretty.pop();if(!last){c.say('Nothing to take off.','hint');return;}
        hung.splice(hung.indexOf(last.spot),1);swinging.splice(swinging.indexOf(last.holder),1);spin.remove(last.holder);c.cue('tick');tell();
      }
      let full=false;
      function tell(){
        const {done,total}=practiceTreeParts(hung);
        c.task(done===total?'Beautiful, all the way round!':'Now decorate it your way.',done===total?'Add more, or tap \u201CDone\u201D.':done+' of '+total+' parts have something on them. Swipe to turn.');
        if(done===total&&!full){c.cue('ok');S.burst(V(0,height(1),.2),'#ffd35c',26);}full=done===total;
      }
      function decorate(){
        stage='decorate';busy=false;S.view(wide,700);
        // A button both chooses a decoration and hangs one on the side in front; the tree turns on a little for the next.
        c.dock([...PALETTE.map(([id,text,colour])=>({text,colour,id,aria:'Hang: '+text,kind:id===chosen?'chosen':'',act:b=>{
          chosen=id;for(const x of b.parentNode.children)x.classList.toggle('chosen',x===b);add(practiceTreeFree(hung,-yaw,sizes[id]));nudge+=.42;}})),
          {text:'Undo',act:undo},{text:'Done',kind:'primary',act:top}],{columns:4});
        tell();
      }
      let nudge=0,crown=null,crownGlow=null;

      // ---------- the top, the gifts and the light ----------
      function top(){
        if(stage!=='decorate')return;
        stage='top';c.say('');forward();S.view({at:[0,2.6,0],dir:[0,.1,1],w:2.3,h:2.7,d:.8},900);
        c.task('What goes on the top?','A star or an angel: both are right.');
        const put=(id,text)=>{
          if(busy)return;busy=true;c.dock([]);
          const g=S.group(spin);g.add(bake(S,Crib[id](S)));crown=g;const y=height(1)+(id==='star'?-.02:-.08);
          crownGlow=glow(S,g,1.5,'#ffd98a',.1,0,.3,-.06);
          S.tween(900,k=>{g.position.set(0,y+(1-k)*1.1,0);g.scale.setScalar((id==='star'?.92:.62)*(.4+.6*k));},()=>{S.burst(V(0,height(1)+.3,.1),undefined,24);});
          c.cue('ok');c.say(text,'ok');forward();
          c.later(3000,()=>{busy=false;c.say('');askGift();});
        };
        c.dock([{text:'A star',act:()=>put('star','The star led the Wise Men to Jesus. (Matthew 2:9)')},{text:'An angel',act:()=>put('angel','An angel brought the good news to the shepherds. (Luke 2:10)')}],{columns:2});
      }
      const parcels=[['#2f7a4c','#e4c36d',-.95,.62,.34],['#2b62c0','#ffffff',.92,.66,.3],['#c8242c','#ffe08a',.05,1.02,.36]].map(([paper,ribbon,x,z,size],i)=>{
        const g=S.group(S.scene,x,0,z),r=S.mat(ribbon,'cloth');S.box(g,size,size*.7,size,S.mat(paper),0,size*.35,0);S.box(g,size*1.01,size*.71,.05,r,0,size*.35,0);S.box(g,.05,size*.71,size*1.01,r,0,size*.35,0);
        for(const s of [-1,1]){const l=S.ball(g,.055,r,s*.05,size*.7+.035,0);l.scale.set(1.2,.7,.6);l.rotation.z=s*.5;}
        if(i===2){const heart=new THREE.Shape();heart.moveTo(0,-.07);heart.bezierCurveTo(-.11,.01,-.07,.09,0,.045);heart.bezierCurveTo(.07,.09,.11,.01,0,-.07);S.part(g,new THREE.ExtrudeGeometry(heart,{depth:.012,bevelEnabled:false}),S.mat('#ffffff'),0,size*.36,size/2+.02);}
        bake(S,g);g.rotation.y=(i-1)*.35;g.scale.setScalar(.001);g.visible=false;return g;
      });
      const drop=(g,wait)=>c.later(wait,()=>{g.visible=true;S.tween(480,k=>{g.scale.setScalar(Math.max(.001,k));g.position.y=(1-k)*.8;},()=>c.cue('tick'));});
      function askGift(){
        let first=true;stage='gift';S.view({at:[0,1.05,.2],dir:[0,.26,1],w:2.75,h:2.9,d:1},900);drop(parcels[0],400);drop(parcels[1],750);
        c.task(PRACTICE_TREE_GIFT.asks,'Presents go under the tree.');
        const order=[1,0,2];
        c.dock(order.map(i=>PRACTICE_TREE_GIFTS[i]).map(g=>({text:g.name,act:b=>{
          if(busy)return;
          if(!g.right){first=false;b.disabled=true;b.classList.add('wrong');c.cue('bad');c.say('Presents are fun, but someone else must not be forgotten.','bad');return;}
          busy=true;gift={correct:first};c.dock([]);drop(parcels[2],50);c.cue('ok');c.say('Yes. '+PRACTICE_TREE_GIFT.why+cite(PRACTICE_TREE_GIFT.ref),'ok');forward();
          c.next(()=>{c.say('');ready();});
        }})),{columns:1});
      }
      function ready(){
        stage='ready';busy=false;S.view({...wide,at:[0,2.02,0],h:4.45},1100);c.task('Everything is ready.','');c.dock([{text:'Light the tree',kind:'primary big',act:shineOut}]);
      }
      const warm=[[-1.5,1.4,1.9],[1.5,2.3,1.9]].map(([x,y,z])=>{const l=new THREE.PointLight(S.tint('#ffcf8a'),0,6,1.4);l.position.set(x,y,z);S.scene.add(l);return l;});
      function shineOut(){
        if(stage!=='ready')return;
        stage='shine';c.wide({top:false});c.task('','');
        const h0=hemi.intensity,s0=sun.intensity,b0=S.tint('#cfdde2'),b1=S.tint('#141a30'),panes=S.scene.userData.panes||[];
        S.tween(1300,k=>{hemi.intensity=h0+(.16-h0)*k;sun.intensity=s0+(.1-s0)*k;S.scene.background=b0.clone().lerp(b1,k);for(const p of panes)p.color.setRGB(1,1,1).lerp(S.tint('#4d5a86'),k);},()=>{
          lit=0;tune=carol('silent',4);
          S.tween(2300,k=>{lit=k;crownGlow.material.opacity=.1+k*.45;for(const l of warm)l.intensity=k*.7;},()=>S.burst(V(0,height(1)+.3,.1),'#ffe9a8',30));
        });
        c.later(3700,()=>{forward();c.task('Christ is the true light.','The lights of the tree remind us of him. (John 1:9)');});
        c.later(6800,()=>c.next(()=>c.finish(practiceTreeResult({signs:answers,hung,gift})),'Finish'));
      }

      // Where on the tree is this place on the screen?
      function place(x,y){
        const seen=item?.visible;if(seen)item.visible=false;
        const hit=S.hitAt(x,y);if(seen)item.visible=true;
        if(hit?.object!==shell)return null;
        const p=spin.worldToLocal(hit.hit.point.clone());return {a:Math.atan2(p.x,p.z),h:(p.y-LOW)/rise};
      }
      const span=()=>Math.max(240,Math.min(620,S.size.w-S.free.l-S.free.r)),share=(x,y)=>[(x-S.free.l)/Math.max(1,S.size.w-S.free.l-S.free.r),(y-S.free.t)/Math.max(1,S.size.h-S.free.t-S.free.b)];
      lights();
      return {
        down(x,y){
          press={x,y,lastX:x,lastY:y,moved:false};speed=0;nudge=0;
          if(stage==='hang'&&!busy){
            const [fx,fy]=share(x,y),px=pixels();
            if(Math.hypot((fx-show.fx)*(S.size.w-S.free.l-S.free.r),(fy-show.fy)*(S.size.h-S.free.t-S.free.b))<px*.8)press.item={fx:show.fx-fx,fy:show.fy-fy,home:[show.fx,show.fy]};
          }
          return true;
        },
        move(x,y){
          if(!press)return;
          if(Math.hypot(x-press.x,y-press.y)>9)press.moved=true;
          if(press.item){const [fx,fy]=share(x,y);show.fx=fx+press.item.fx;show.fy=fy+press.item.fy;}
          else if(!busy&&stage!=='top'){
            const by=(x-press.lastX)/span()*(stage==='lights'?1.35:.75)*TURN;
            yaw+=stage==='lights'?wind(by):by;press.by=by;press.when=S.clock;
          }
          press.lastX=x;press.lastY=y;
        },
        up(){
          const p=press;press=null;if(!p)return;
          if(p.item&&p.moved){
            const spot=stage==='hang'&&!busy&&place(p.lastX,p.lastY);
            if(spot)hangSign(spot);else if(!busy)[show.fx,show.fy]=p.item.home;
            return;
          }
          if(p.moved){if(p.by&&S.clock-p.when<.08)speed=clamp(p.by*42,-11,11);return;}
          if(stage==='ask'){const hit=S.hitAt(p.x,p.y);if(hit&&hit.object!==shell)hit.object.userData.tap();return;}
          const spot=place(p.x,p.y);if(!spot)return;
          if(stage==='hang')hangSign(spot);else if(stage==='decorate')add(spot);
        },
        key(k){
          const d={ArrowLeft:-1,ArrowRight:1}[k];if(!d||busy||stage==='top')return false;
          speed=clamp(speed+d*(stage==='lights'?3:1.6),-7,7);return true;
        },
        leave(){this.cancel();turning=false;c.pressed(false,'turn');},
        // A touch that the phone breaks off chooses nothing and hangs nothing.
        cancel(){if(press?.item&&!busy)[show.fx,show.fy]=press.item.home;press=null;},
        update(dt){
          for(const t of tray)if(t.show.on)t.show.frame(dt);
          tune?.(dt);
          let by=speed*dt;speed*=Math.exp(-dt*(stage==='lights'?1.1:3));if(Math.abs(speed)<.02)speed=0;
          if(stage==='lights'){if(turning)by=(string.way||1)*4.2*dt;by=wind(by);if(string.wound>=GOAL-1e-6)wound();}
          else if(nudge>0&&!press){const n=Math.min(nudge,dt*(2.4+nudge*2));nudge-=n;by+=n;}
          else if(stage==='shine')by=dt*.42;
          yaw+=by;spin.rotation.y=yaw;if(crown)crown.rotation.y=-yaw;spin.updateMatrixWorld(true);drawLead();
          for(const h of swinging)if(h.userData.swing>.004){h.userData.swing*=Math.exp(-dt*2.2);h.rotation.z=Math.sin(S.clock*8)*h.userData.swing;}
          if(string.sets&&lit>=0)string.sets.forEach((s,i)=>{
            const n=s.mine.filter(b=>b.u<=lit).length,beat=.78+.22*Math.sin(S.clock*2.6+i*1.26);
            s.material.color.copy(S.tint(s.colour)).multiplyScalar(lit>=1?.75+.35*beat:.45+lit*.6);s.g.setDrawRange(0,n);s.halo.opacity=.95*beat;
          });
        }
      };
    }
  };
  // Joining many small parts into few meshes is useful to other games too.
  PracticeGames.tools.bake=bake;
  return {MG18:crib,MG19:tree};
})());
