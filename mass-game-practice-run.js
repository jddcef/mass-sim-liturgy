'use strict';
// MG22: Late for Mass! A run through three lanes, from home to the church door. The road moves past; the runner
// stays in the middle of the view. The rules (practiceRun...) live in mass-game-logic.js.
Object.assign(PracticeGames,(()=>{
  const {bake}=PracticeGames.tools;
  const LANE=1.3,SKY='#cfe6f2',CHUNK=13,AHEAD=92,DOOR=10;
  const B=Object.fromEntries(PeopleModels.BONES.map((name,i)=>[name,i]));
  const sound=(name,...args)=>{try{if(typeof GameAudio!=='undefined')GameAudio[name]?.(...args);}catch{}};
  // Kept while the page is open: how quick the next round is.
  let level=1;
  const playedBefore=()=>{try{return !!normalisePracticeRecords(JSON.parse(localStorage.getItem(PRACTICE_STORAGE_KEY))).games.MG22;}catch{return false;}};
  // "When the Saints Go Marching In" (traditional): [note, beats].
  const TUNE=[[72,1],[76,1],[77,1],[79,5],[72,1],[76,1],[77,1],[79,5],[72,1],[76,1],[77,1],[79,2],[76,2],[72,2],[76,2],[74,5],
    [76,1],[76,1],[74,1],[72,3],[72,1],[76,2],[79,2],[79,1],[77,4],[76,1],[77,1],[79,2],[76,2],[72,2],[74,2],[72,5]];

  // ---------- what stands on the road (feet at y=0, facing the runner) ----------
  const Things={
    dog(S){
      const g=S.group(null),fur=S.mat('#e09a4e'),dark=S.mat('#7c5330');
      S.ball(g,.27,fur,.02,.2,0).scale.set(1.45,.72,.85);S.ball(g,.17,fur,-.42,.2,.12);S.ball(g,.09,S.mat('#d9ab78'),-.5,.14,.25);S.ball(g,.035,S.mat('#231a14'),-.52,.17,.33);
      for(const [x,z] of [[-.5,.02],[-.29,.1]])S.ball(g,.075,dark,x,.29,z).scale.set(.8,1.4,.6);
      for(const x of [-.2,.2])S.tube(g,.05,.05,.34,fur,x,.06,.26,Math.PI/2);S.tube(g,.025,.045,.36,dark,.47,.16,.05,0,0,1.2);
      S.ring(g,.15,.022,S.mat('#c8322b'),-.31,.2,.09,0,1.1);return g;
    },
    puddle(S){
      const g=S.group(null);for(const [x,z,r] of [[0,0,.5],[-.28,.1,.33],[.3,-.08,.36]]){S.tube(g,r+.05,r+.05,.014,S.mat('#4e5a63'),x,.012,z);S.tube(g,r,r,.012,S.mat('#8ec9ea'),x,.021,z);}
      for(const [x,z] of [[-.15,.05],[.2,-.1]])S.ring(g,.13,.012,S.mat('#e4f5fd'),x,.03,z,Math.PI/2);
      // The yellow sign that stands beside every wet floor.
      S.box(g,.34,.56,.03,S.mat('#ffd21f'),0,.3,.1,-.22);S.box(g,.34,.56,.03,S.mat('#e8b90f'),0,.3,-.06,.22);S.box(g,.06,.2,.012,S.mat('#23262b'),0,.36,.115,-.22);S.box(g,.06,.05,.012,S.mat('#23262b'),0,.19,.15,-.22);return g;
    },
    naartjies(S){
      const g=S.group(null),wood=S.mat('#c08d50');
      S.box(g,.82,.04,.5,wood,0,.05,0);for(const z of [-.25,.25])for(const y of [.1,.23])S.box(g,.86,.09,.03,wood,0,y,z);for(const x of [-.42,.42])S.box(g,.04,.26,.5,wood,x,.16,0);
      for(let i=0;i<11;i++)S.ball(g,.088,S.mat(i%3?'#f28a1c':'#f7a23a'),-.32+(i%4)*.21,.28+(i>7?.09:0),-.15+Math.floor(i/4)%3*.15);
      S.ball(g,.085,S.mat('#f28a1c'),.36,.085,.42);S.ball(g,.085,S.mat('#f28a1c'),-.3,.085,.45);return g;
    },
    cement(S){
      const g=S.group(null);S.box(g,1.12,.05,.86,S.mat('#a8693a'),0,.02,0);S.box(g,1.02,.03,.76,S.mat('#9ea3a4'),0,.045,0);
      for(const [x,z,r] of [[-.2,.1,.2],[.05,-.12,-.1]])S.box(g,.12,.008,.26,S.mat('#7f8586'),x,.062,z,0,r,0);
      // A low barrier in front, striped as on any road works.
      for(const x of [-.45,.45])S.box(g,.07,.42,.07,S.mat('#54483c'),x,.21,.45);for(let i=0;i<6;i++)S.box(g,.184,.2,.05,S.mat(i%2?'#ffffff':'#ff5a1f'),-.46+i*.184,.36,.47);return g;
    },
    penguin(S){
      const g=S.group(null),black=S.mat('#30353f'),white=S.mat('#ffffff');g.scale.setScalar(1.35);
      S.ball(g,.17,black,0,.3,0).scale.set(1,1.5,.9);S.ball(g,.145,white,0,.28,.045).scale.set(.92,1.45,.85);S.ring(g,.12,.014,black,0,.36,.075,.2);
      S.ball(g,.105,black,0,.6,.01);for(const x of [-.05,.05]){S.ball(g,.04,white,x,.61,.075);S.ball(g,.016,black,x,.62,.112);}
      S.tube(g,.004,.026,.1,S.mat('#3a3a3a'),0,.585,.14,Math.PI/2);for(const s of [-1,1]){S.ball(g,.1,black,s*.18,.33,0).scale.set(.28,1.5,.7);S.box(g,.1,.03,.16,S.mat('#4a3b32'),s*.08,.02,.06);}return g;
    },
    bin(S){
      const g=S.group(null),green=S.mat('#ff7a1f'),dark=S.mat('#c9520c');
      S.box(g,.62,.95,.58,green,0,.6,0);S.box(g,.7,.09,.68,dark,0,1.11,.02);S.box(g,.66,.05,.05,dark,0,1.16,-.36);S.box(g,.3,.2,.01,S.mat('#f4f1e6'),0,.75,.297);
      for(const x of [-.28,.28])S.tube(g,.12,.12,.08,S.mat('#22252a'),x,.12,-.24,0,0,Math.PI/2);S.ball(g,.13,S.mat('#1d2126'),.14,1.2,.1);S.box(g,.05,.26,.03,S.mat('#f2ce3b'),-.15,1.22,.1,.2,.4,.5);return g;
    },
    taxi(S){
      const g=S.group(null),white=S.mat('#f7f7f2'),glass=S.mat('#38505f'),black=S.mat('#202328');
      S.box(g,1.12,.72,4.5,white,0,.72,0);S.box(g,1.04,.66,3.9,white,0,1.38,-.12);S.box(g,1.14,.1,4.52,S.mat('#f1b51c'),0,.86,0);
      S.box(g,.94,.44,.03,glass,0,1.42,1.84);S.box(g,.94,.44,.03,glass,0,1.42,-2.08);for(const x of [-.53,.53])for(const z of [-1.4,-.35,.7])S.box(g,.02,.42,.86,glass,x,1.42,z);
      for(const x of [-.5,.5])for(const z of [-1.45,1.45])S.tube(g,.31,.31,.16,black,x,.31,z,0,0,Math.PI/2);
      for(const x of [-.42,.42]){S.box(g,.2,.15,.03,S.mat('#fff6cf','glow'),x,.7,2.26);S.box(g,.1,.09,.03,S.mat('#ff9d1f','glow'),x,.9,2.265);}
      S.box(g,1.14,.16,.12,black,0,.42,2.24);S.box(g,.62,.2,.05,S.mat('#f1b51c'),0,1.8,1.5);S.box(g,.9,.16,1.5,S.mat('#7a5436'),0,1.82,-.5);S.box(g,.5,.24,.6,S.mat('#b5423a'),-.1,1.98,-.5);return g;
    },
    braai(S){
      const g=S.group(null),black=S.mat('#2b2d31');
      S.lathe(g,[[0,.55],[.2,.57],[.36,.72],[.4,.86],[.36,.86],[0,.76]],S.mat('#d9342b'));for(let i=0;i<3;i++){const a=i*2.094;S.tube(g,.02,.02,.66,black,Math.cos(a)*.2,.32,Math.sin(a)*.2,Math.sin(a)*.2,0,-Math.cos(a)*.2);}
      S.tube(g,.35,.35,.02,S.mat('#e2571f','glow'),0,.83,0);for(let i=-3;i<4;i++)S.box(g,.02,.015,.72,S.mat('#aab0b5'),i*.1,.875,0);
      for(const [x,z] of [[-.15,.1],[.12,.14],[.02,-.12]])S.ball(g,.085,S.mat('#8a4526'),x,.905,z).scale.set(1.3,.4,.9);S.tube(g,.028,.028,.36,S.mat('#a5502e'),-.12,.91,-.14,Math.PI/2,0,1.1);return g;
    },
    baboon(S){
      const g=S.group(null),fur=S.mat('#a8946a'),dark=S.mat('#5a4a35');
      S.box(g,.62,.4,.5,S.mat('#3f78b5'),0,.2,-.05);S.box(g,.66,.08,.54,S.mat('#f7f7f2'),0,.43,-.05);
      S.ball(g,.25,fur,0,.76,-.05).scale.set(1,1.2,.85);S.ball(g,.17,fur,0,1.13,.02);S.ball(g,.1,dark,0,1.08,.17).scale.set(.8,.75,1.5);
      for(const x of [-.06,.06]){S.ball(g,.028,S.mat('#f1d9a2'),x,1.18,.15);S.ball(g,.014,S.mat('#17130f'),x,1.18,.175);}for(const s of [-1,1]){S.ball(g,.05,dark,s*.17,1.15,0);S.tube(g,.06,.08,.42,fur,s*.2,.56,.2,-1.1);S.tube(g,.05,.065,.4,fur,s*.2,.88,.18,-.9,0,s*.35);S.ball(g,.07,dark,s*.21,.42,.38);}
      S.box(g,.26,.05,.2,S.mat('#e9c88d'),0,.94,.36,.4);S.box(g,.27,.02,.21,S.mat('#5da047'),0,.975,.355,.4);S.box(g,.26,.05,.2,S.mat('#e9c88d'),0,1.005,.35,.4);return g;
    },
    ostrich(S){
      const g=S.group(null),skin=S.mat('#c99a8a'),black=S.mat('#2a2829');
      S.ball(g,.38,black,0,1.2,-.1).scale.set(.95,.85,1.25);for(const s of [-1,1]){S.ball(g,.2,S.mat('#f7f3ea'),s*.3,1.14,-.32).scale.set(.5,.8,1);S.tube(g,.045,.035,.85,skin,s*.14,.5,0);S.box(g,.11,.06,.26,skin,s*.14,.03,.08);}
      S.ball(g,.17,S.mat('#f7f3ea'),0,1.25,-.6);S.tube(g,.045,.07,.85,skin,0,1.72,.3,.16);S.ball(g,.11,skin,0,2.17,.4);S.lathe(g,[[.05,0],[.03,.1],[0,.15]],S.mat('#d98a5a'),0,2.14,.47).rotation.x=Math.PI/2;
      for(const x of [-.075,.075]){S.ball(g,.045,S.mat('#ffffff'),x,2.21,.46);S.ball(g,.024,black,x,2.21,.498);}for(const x of [-.06,0,.06])S.tube(g,.006,.006,.14,black,x,2.33,.38,0,0,-x*4);return g;
    },
    // Auntie Doreen's cake tin.
    tin(S){const g=S.group(null);S.tube(g,.19,.19,.13,S.mat('#d6536d'),0,0,0);S.tube(g,.2,.2,.03,S.mat('#f7e3b2'),0,.075,0);S.ball(g,.025,S.mat('#d6536d'),0,.1,0);return g;}
  };

  // ---------- both sides of the road, in pieces of 13 metres ----------
  // Rounder things than these would cost a phone much and show little.
  const blob=(S,g,r,m,x,y,z,fine=11)=>S.part(g,new THREE.SphereGeometry(r,fine,Math.round(fine*.7)),m,x,y,z);
  // The surroundings keep to pale colours, so that what stands on the road is seen first.
  const pale=colour=>'#'+new THREE.Color(colour).lerp(new THREE.Color('#f4efe6'),.5).getHexString();
  function tree(S,g,x,z,size=1){
    S.tube(g,.09*size,.14*size,1.7*size,S.mat('#7a5a3c'),x,.85*size,z);
    for(const [dx,y,dz,r] of [[0,2.3,0,.85],[.45,1.95,.2,.6],[-.4,2,-.25,.62]])blob(S,g,r*size,S.mat(dx>0?'#9dbd93':'#8fb389'),x+dx*size,y*size,z+dz*size,13);
  }
  function house(S,g,side,z,colour,door,gable){
    const x=side*6.1,face=side*4.1;
    S.box(g,4,2.9,5.6,S.mat(pale(colour)),x,1.45,z);S.box(g,4.2,.16,5.8,S.mat('#f7f2e6'),x,2.98,z);
    if(gable){S.box(g,.2,.9,1.9,S.mat('#f7f2e6'),face,3.35,z);S.tube(g,.62,.62,.2,S.mat('#f7f2e6'),face,3.8,z,0,0,Math.PI/2);}
    S.box(g,.06,1.9,.85,S.mat(pale(door)),face-side*.02,.98,z);for(const d of [-1.75,1.75]){S.box(g,.06,1.05,1.05,S.mat('#fdfbf4'),face-side*.02,1.65,z+d);S.box(g,.08,.85,.85,S.mat('#5f8ba3'),face-side*.03,1.65,z+d);}
    S.box(g,.7,.2,2,S.mat('#c9bda6'),face-side*.4,.1,z);
  }
  const Sides=[
    [S=>{const g=S.group(null);house(S,g,-1,-3.4,'#ef8f6b','#2f6f8f',true);house(S,g,-1,-9.9,'#6cb7a7','#b5423a');house(S,g,1,-3.4,'#f2c14e','#3f7f5c');house(S,g,1,-9.9,'#d5779a','#33507f',true);return g;},
      S=>{const g=S.group(null);house(S,g,-1,-3.4,'#7ba7d9','#f2c14e');tree(S,g,-5.2,-9.8,1.15);house(S,g,1,-3.4,'#9ccb7a','#8a4b2a',true);
        // Sunday washing on the line, tugged by the south-easter.
        for(const z of [-7.4,-12.2])S.tube(g,.04,.04,2.2,S.mat('#8a8f94'),4.7,1.1,z);S.box(g,.015,.015,4.8,S.mat('#e9e6dc'),4.7,2.1,-9.8);['#ffffff','#e2574c','#f2c14e','#6fa8dc','#ffffff'].forEach((c,i)=>S.box(g,.03,.72,.6,S.mat(pale(c)),4.62,1.72,-8+i*-.92,0,0,.22));return g;}],
    [S=>{const g=S.group(null);S.box(g,60,.05,CHUNK,S.mat('#4aa5c9'),-38,-.06,-CHUNK/2);S.box(g,.5,.06,CHUNK,S.mat('#f4fbfd'),-8.1,-.04,-CHUNK/2);
        // Bathing boxes on the beach.
        ['#e2453c','#f3c62f','#2f8f57','#2b6fc2'].forEach((c,i)=>{const z=-1.7-i*3.2;S.box(g,1.5,1.7,1.6,S.mat(pale(c)),-5,1.15,z);S.box(g,1.2,.1,1.35,S.mat('#fdfbf4'),-5,2.14,z-.48,.62);S.box(g,1.2,.1,1.35,S.mat('#fdfbf4'),-5,2.14,z+.48,-.62);S.box(g,.04,1.2,.7,S.mat('#fdfbf4'),-4.23,.95,z);for(const d of [-.6,.6])S.box(g,.1,.4,.1,S.mat('#8a5a34'),-4.5,.2,z+d);});
        house(S,g,1,-3.4,'#f3ead6','#2b6fc2');house(S,g,1,-9.9,'#a8d5dc','#d9603b');return g;},
      S=>{const g=S.group(null);S.box(g,60,.05,CHUNK,S.mat('#4aa5c9'),-38,-.06,-CHUNK/2);S.box(g,.5,.06,CHUNK,S.mat('#f4fbfd'),-8.1,-.04,-CHUNK/2);
        S.tube(g,.04,.04,2.3,S.mat('#f7f2e6'),-5.5,1.15,-4);S.lathe(g,[[1.35,0],[.7,.35],[0,.55]],S.mat('#e2574c'),-5.5,2.1,-4);S.box(g,.7,.12,1.7,S.mat('#f2c14e'),-6.3,.14,-6.2);
        for(let i=0;i<4;i++){S.ball(g,.14,S.mat('#fdfdf9'),-4.6-(i%2)*.6,.24,-8.6-i*.8).scale.set(.8,.8,1.4);}
        // An ice cream kiosk, not yet open.
        S.box(g,2.4,2.1,2.8,S.mat('#fdf3f0'),5.6,1.05,-4);S.box(g,2.8,.18,3.2,S.mat('#e88aa4'),5.4,2.2,-4);S.box(g,.05,.8,1.8,S.mat('#e88aa4'),4.38,1.4,-4);S.lathe(g,[[0,0],[.3,.75],[0,.75]],S.mat('#d9a05b'),5.4,2.35,-4);S.ball(g,.33,S.mat('#fff4f7'),5.4,3.2,-4);tree(S,g,5.4,-10,1.05);return g;}],
    [S=>{const g=S.group(null);for(const s of [-1,1]){tree(S,g,s*4.4,-3,1.25);tree(S,g,s*4.7,-9.5,1.4);S.box(g,.28,.85,CHUNK,S.mat('#faf6ea'),s*6.6,.42,-CHUNK/2);S.box(g,.38,.09,CHUNK,S.mat('#e7dfcb'),s*6.6,.88,-CHUNK/2);}return g;},
      S=>{const g=S.group(null);for(const s of [-1,1]){tree(S,g,s*4.5,-6.2,1.35);S.box(g,.28,.85,CHUNK,S.mat('#faf6ea'),s*6.6,.42,-CHUNK/2);S.box(g,.38,.09,CHUNK,S.mat('#e7dfcb'),s*6.6,.88,-CHUNK/2);
          // Roses along the way.
          for(let i=0;i<5;i++){const z=-1-i*2.5,x=s*(3.7+(i%2)*.3);if(i===2)continue;blob(S,g,.36,S.mat('#a3c09a'),x,.3,z);for(let k=0;k<5;k++)blob(S,g,.09,S.mat(['#e0405a','#fff4ea','#f3b63f'][(i+k)%3]),x+Math.cos(k*1.3)*.25,.42+(k%2)*.12,z+Math.sin(k*1.3)*.25,6);}}return g;}]
  ];
  function churchFront(S){
    const g=S.group(),wall=S.mat('#fdfaf1'),trim=S.mat('#e6dcc4'),roof=S.mat('#a8583d'),z=0;
    S.box(g,7,5,9,wall,0,2.5,z-4.5);for(const s of [-1,1])S.box(g,4.5,.2,9.4,roof,s*1.9,5.9,z-4.6,0,0,-s*.5);
    // The gable, with a round window and a cross.
    S.box(g,5.2,1.1,.4,wall,0,5.3,z);S.box(g,3.4,1.1,.4,wall,0,6.2,z);S.tube(g,1.1,1.1,.4,wall,0,6.7,z,Math.PI/2);S.tube(g,.52,.52,.1,S.mat('#3f78b5'),0,5.3,z+.2,Math.PI/2);S.ring(g,.55,.08,trim,0,5.3,z+.24);S.box(g,.07,1,.06,trim,0,5.3,z+.26);S.box(g,1,.07,.06,trim,0,5.3,z+.26);
    S.box(g,.12,1.3,.12,S.mat('#c79a2e'),0,8.4,z);S.box(g,.75,.12,.12,S.mat('#c79a2e'),0,8.6,z);
    for(const s of [-1,1]){S.box(g,.45,5.2,.5,trim,s*3.35,2.6,z+.05);S.box(g,.85,1.9,.08,S.mat('#5f8ba3'),s*2.3,2.6,z+.02);S.tube(g,.425,.425,.08,S.mat('#5f8ba3'),s*2.3,3.55,z+.02,Math.PI/2);}
    // The bell tower.
    S.box(g,2.3,7.4,2.3,wall,-4.9,3.7,z-1.6);S.box(g,2.6,.22,2.6,trim,-4.9,7.45,z-1.6);for(const x of [-5.75,-4.05])for(const d of [-2.45,-.75])S.box(g,.35,1.7,.35,wall,x,8.4,z+d);S.box(g,2.6,.25,2.6,trim,-4.9,9.3,z-1.6);S.lathe(g,[[1.55,0],[.7,.7],[0,1.6]],roof,-4.9,9.4,z-1.6);S.box(g,.09,.9,.09,S.mat('#c79a2e'),-4.9,11.3,z-1.6);S.box(g,.5,.09,.09,S.mat('#c79a2e'),-4.9,11.45,z-1.6);
    // The open door, with light inside.
    S.box(g,2.1,2.9,.06,trim,0,1.45,z+.03);S.tube(g,1.05,1.05,.06,trim,0,2.9,z+.03,Math.PI/2);S.box(g,1.7,2.8,.06,S.mat('#ffe3a3','glow'),0,1.4,z+.07);S.tube(g,.85,.85,.06,S.mat('#ffe3a3','glow'),0,2.8,z+.07,Math.PI/2);
    for(const s of [-1,1])S.box(g,.85,2.8,.08,S.mat('#7a4a2b'),s*1.2,1.4,z+.45,0,s*1.15,0);S.box(g,3.4,.12,1.6,trim,0,.04,z+.7);
    bake(S,g);
    const bell=S.group(g,-4.9,9,z-1.6);S.lathe(bell,[[.46,-.85],[.4,-.7],[.27,-.3],[.18,-.08],[0,0]],S.mat('#c79a2e','gold'));S.ball(bell,.09,S.mat('#7d5d1a'),0,-.85,0);g.userData.bell=bell;
    return g;
  }
  // The sky, and Table Mountain under its cloth of cloud: painted once, and never in the mist.
  function backdrop(S){
    const sky=S.picture(16,256,(c,w,h)=>{const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#5fa8dc');g.addColorStop(.9,SKY);g.addColorStop(1,SKY);c.fillStyle=g;c.fillRect(0,0,w,h);});
    const mountain=S.picture(1024,300,(c,w,h)=>{
      c.clearRect(0,0,w,h);
      const shape=(points,top,bottom)=>{const g=c.createLinearGradient(0,h*.1,0,h);g.addColorStop(0,top);g.addColorStop(1,bottom);c.fillStyle=g;c.beginPath();c.moveTo(0,h);for(const [x,y] of points)c.lineTo(x*w,y*h);c.lineTo(w,h);c.fill();};
      shape([[0,.98],[.06,.9],[.15,.62],[.2,.42],[.235,.36],[.27,.55],[.31,.6],[.35,.34],[.375,.27],[.4,.25],[.68,.25],[.7,.31],[.735,.55],[.77,.62],[.82,.46],[.85,.47],[.92,.75],[1,.98]],'#7d97ab',SKY);
      c.strokeStyle='#6f899e';c.lineWidth=3;c.globalAlpha=.6;for(let i=0;i<13;i++){const x=(.4+i*.0225)*w;c.beginPath();c.moveTo(x,h*.29);c.lineTo(x+(i-6)*2.5,h*(.46+(i%3)*.06));c.stroke();}
      c.globalAlpha=1;c.fillStyle='#ffffff';for(let i=0;i<17;i++){c.beginPath();c.ellipse((.385+i*.0195)*w,h*(.235+Math.sin(i*1.7)*.018),30,13+(i%3)*4,0,0,7);c.fill();}
    });
    const add=(w,h,map,x,y,z)=>{const m=S.part(S.scene,new THREE.PlaneGeometry(w,h),S.ownMat({map,fog:false,transparent:map===mountain,depthWrite:false}),x,y,z);m.renderOrder=-2+Number(map===mountain);return m;};
    add(300,60,sky,0,28,-104);add(47,13.8,mountain,0,6.4,-103);
  }

  // A dark edge round a thing, as in a cartoon: a slightly larger copy of which only the far side is drawn.
  function outline(S,g,width=.03){
    const u=S.scene.userData,ink=u.ink||(u.ink=S.ownMat({color:'#14181d',side:THREE.BackSide}));
    for(const m of g.children.filter(o=>o.isMesh)){
      const from=m.geometry.attributes,geometry=new THREE.BufferGeometry(),p=from.position.array.slice(),sums=new Map(),keys=[];
      // Corners of boxes have several normals: their sum keeps the edge closed.
      for(let i=0;i<from.position.count;i++){
        const key=[0,1,2].map(k=>Math.round(p[i*3+k]*500)).join();keys.push(key);
        let n=sums.get(key);if(!n)sums.set(key,n=new THREE.Vector3());n.add(new THREE.Vector3().fromBufferAttribute(from.normal,i));
      }
      for(const n of sums.values())n.normalize();
      keys.forEach((key,i)=>{const n=sums.get(key);p[i*3]+=n.x*width;p[i*3+1]+=n.y*width;p[i*3+2]+=n.z*width;});
      geometry.setAttribute('position',new THREE.BufferAttribute(p,3));geometry.setIndex(m.geometry.index);
      S.part(g,geometry,ink);
    }
    return g;
  }
  // Green with an arrow up: jump. Red with a cross: go round. Shape and colour both say it.
  const signFace=(S,low)=>S.picture(128,128,(c,w)=>{
    c.clearRect(0,0,w,w);c.fillStyle='#ffffff';c.beginPath();c.arc(64,64,62,0,7);c.fill();c.fillStyle=low?'#12a04a':'#e0261c';c.beginPath();c.arc(64,64,54,0,7);c.fill();
    c.strokeStyle='#ffffff';c.lineWidth=17;c.lineCap=c.lineJoin='round';c.beginPath();
    if(low){c.moveTo(64,96);c.lineTo(64,36);c.moveTo(38,60);c.lineTo(64,34);c.lineTo(90,60);}else{c.moveTo(42,42);c.lineTo(86,86);c.moveTo(86,42);c.lineTo(42,86);}c.stroke();
  });

  // ---------- the runner ----------
  // A step of the run, or the walk at the end. `phase` turns with the metres run, `lift` tucks the legs up.
  function stride(p,phase,lift,lean,walking=0){
    const f=p.figure,b=f.bones,big=1-walking*.6;
    PeopleModels.pose(f,'stand','',1,true);
    for(const m of [1,-1]){
      const side=PeopleModels.SIDE[m],a=phase+(m>0?0:Math.PI),s=Math.sin(a),c=Math.cos(a);
      const thigh=(-.3-s*.95*big)*(1-lift)+(m>0?-1.35:-.5)*lift,shin=(.25+.95*Math.max(0,c)*big+.25*big)*(1-lift)+(m>0?1.5:1.25)*lift;
      b[side.thigh].rotation.set(thigh+walking*.3,0,m*.03);b[side.shin].rotation.set(shin-walking*.3,0,0);b[side.foot].rotation.set(-.15*Math.max(0,c),0,0);
      const arm=(s*.95*big+.1)*(1-lift)-1.6*lift;
      b[side.clav].quaternion.identity();b[side.arm].rotation.set(arm,0,m*(.1+.75*lift));b[side.swing].rotation.copy(b[side.arm].rotation);
      b[side.fore].rotation.set(-1.45*big-.15,0,0);b[side.hand].quaternion.identity();b[side.fing].rotation.set(0,0,-m*.8);
    }
    b[B.hips].position.y=f.rest[B.hips][1]+(Math.abs(Math.cos(phase))*.09-.05)*big*(1-lift);
    b[B.hips].rotation.set(.16*big,Math.sin(phase)*.1*big,0);b[B.spine].rotation.set(.05,-Math.sin(phase)*.14*big,-lean*.12);b[B.head].rotation.set(-.12*big,0,lean*.1);
    p.dirty=false;
  }
  // Somebody in trousers, so that the run can be seen, and in a colour that stands out on the road.
  function dressed(seed){
    const colour=['#d0402f','#2467c4','#e0a21c','#7a3fa3','#1f8f7d'][Number(String(seed).split(':')[1])%5||0];
    for(let i=0;i<60;i++){
      const name='run'+seed+i,a=PeopleModels.appearance({seed:'practice-'+name,vest:'lay',colour});
      if(a.age!=='elder'&&a.outfit.kind!=='suit'&&!a.outfit.hem)return {seed:name,colour};
    }
    return {seed:'runner',colour};
  }

  // Where the sign floats above each thing.
  const HEIGHTS={dog:1,puddle:1,naartjies:1,cement:1,penguin:1.4,bin:1.75,taxi:2.6,auntie:2.25,braai:2.25,baboon:1.8,ostrich:2.85};

  const run={
    how:['You overslept! Reach the church before Mass begins.','Swipe left or right to change lanes, and up to jump. You can also tap that side of the road, or use the buttons.','Green: jump over it. Red: go round it. If you run into anything, you start again.','You run faster and faster, and every round is quicker than the last. Pick up the coins that fell out of your collection envelope.'],
    note:'The light bulb switches the signs above the obstacles on and off.',
    hints:true,clock:true,quick:true,
    start(c){
      const S=c.S,V=S.V,lessons=level===1&&!playedBefore(),R=PRACTICE_RUN;
      let state=practiceRun(level,c.seed,lessons),over=false,shift=0,phase=0,coinRun=0,coinAt=0,note=0,noteIn=.8,asked='',quiet=0,shown='',bellAt=0,arrived=0,strong=0,fade=0,fell=0;
      S.orbit.on=false;S.scene.background=S.tint(SKY);S.scene.fog=new THREE.Fog(new THREE.Color(SKY),38,88); // mixed in on screen, so not converted
      backdrop(S);
      const street=S.group(),road=S.group(street);
      // The road itself: only its marks and slabs move, one length at a time.
      const flat=(w,colour,x,y)=>S.part(street,new THREE.PlaneGeometry(w,120),S.mat(colour),x,y,-48,-Math.PI/2);
      flat(4.3,'#4a5058',0,0);const verge=[-1,1].map(s=>flat(60,'#d8c79d',s*32.6,-.03));
      const PERIOD=4,marks=S.group(road);
      for(let i=-4;i<24;i++){
        for(const x of [-.5,.5])S.box(marks,.07,.012,1.9,S.mat('#f7f4e8'),x*LANE,.004,-i*PERIOD-1);
        for(const s of [-1,1]){S.box(marks,.95,.13,PERIOD-.05,S.mat('#d9d2c2'),s*2.62,.03,-i*PERIOD-PERIOD/2);S.box(marks,.12,.15,PERIOD-.05,S.mat('#efe9da'),s*2.15,.03,-i*PERIOD-PERIOD/2);}
      }
      bake(S,marks);
      const quietly=g=>{g.traverse(o=>{o.castShadow=false;});return g;};
      // Pieces of the way, made once and used again and again.
      const sides=Sides.map(list=>list.map(make=>{const first=quietly(bake(S,make(S)));return Array.from({length:list.length===2?5:9},(_,i)=>{const g=i?first.clone():first;g.visible=false;road.add(g);return g;});}));
      const total=state.length+DOOR,church=quietly(churchFront(S));road.add(church);
      const yard=S.part(road,new THREE.PlaneGeometry(26,16),S.mat('#d8c9a4'),0,.02,0,-Math.PI/2);yard.receiveShadow=false;

      // Obstacles: a copy for each place on the road that can be seen.
      const plateShape=S.own(new THREE.PlaneGeometry(1,1)),greenPlate=S.ownMat({color:'#25c463'}),redPlate=S.ownMat({color:'#f0443a'});
      const badgeShape=S.own(new THREE.PlaneGeometry(.62,.62)),sign=low=>S.ownMat({map:signFace(S,low),transparent:true,depthWrite:false,fog:false}),jumpSign=sign(true),roundSign=sign(false);
      const pool={},people={};
      function take(id){
        const list=pool[id]||(pool[id]=[]);let it=list.find(o=>!o.used);
        if(!it){
          const g=S.group(road);g.add(list[0]?list[0].model.clone():Things[id]?outline(S,bake(S,Things[id](S))):S.group(null));
          const low=R.things[id].kind==='low',half=R.things[id].half,plate=S.part(g,plateShape,low?greenPlate:redPlate,0,.014,0,-Math.PI/2);plate.scale.set(1.16,half*2+.75,1);
          const badge=S.part(g,badgeShape,low?jumpSign:roundSign,0,0,half+.1);badge.renderOrder=3;
          it={g,model:g.children[0],badge,top:HEIGHTS[id]};list.push(it);
        }
        it.used=true;it.g.visible=true;it.g.rotation.set(0,0,0);it.id=id;it.fall=0;return it;
      }
      const neighbour=(id,seed,z)=>{
        const p=S.person({vest:'lay',seed,x:0,z:0,turn:0});p.z=z;p.root.visible=false;people[id]=p;return p;
      };
      const elder=(sex,from)=>{for(let i=0;i<200;i++){const a=PeopleModels.appearance({seed:'practice-'+from+i,vest:'lay'});if(a.sex===sex&&a.age==='elder'&&!a.joined&&a.phase>50)return from+i;}return from;};
      const auntie=neighbour('auntie',elder('female','doreen'),0);auntie.extra={carry:true};const tin=Things.tin(S);bake(S,tin);tin.position.set(0,1.02,.34);auntie.root.add(tin);
      const uncle=neighbour('braai',elder('male','uncle'),-.62);
      const live=new Map(),shownCoins=new Map(),coinShape=S.own(new THREE.CylinderGeometry(.19,.19,.05,18)),coinMat=S.mat('#f3c232','gold'),freeCoins=[];
      const me=S.person({vest:'lay',...dressed(c.seed),x:0,z:0,turn:Math.PI});me.root.position.z=0;
      const envelope=S.group(null);S.box(envelope,.2,.12,.012,S.mat('#fffdf4'),0,-.12,.04);S.box(envelope,.05,.05,.014,S.mat('#b5423a'),0,-.12,.041);me.figure.bones[B.handR].add(envelope);
      const shade=S.part(street,new THREE.CircleGeometry(.36,20),S.ownMat({color:'#1d2226',transparent:true,opacity:.28,depthWrite:false}),0,.03,0,-Math.PI/2);
      let wide=null;
      // A phone on its side sees more of the road's width and less of its height.
      function look(){const now=S.size.w>S.size.h*1.1;if(now!==wide){wide=now;S.view(wide?{at:[0,1.15,-1.2],dir:[0,.3,1],w:4.5,h:4.3,d:0}:{at:[0,1.25,-2.4],dir:[0,.2,1],w:4.5,h:4.1,d:0},1);}}
      look();

      // The clock: what is left before Mass, as minutes and seconds and as a bar that shrinks.
      const clock=document.createElement('div'),time=document.createElement('b'),bar=document.createElement('span'),sand=document.createElement('i');
      clock.className='runClock';clock.setAttribute('aria-hidden','true');bar.append(sand);clock.append(time,bar);
      document.getElementById('practiceTask').append(clock);
      function showTime(){
        const left=Math.ceil(state.left),text=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
        if(text!==shown){shown=text;time.textContent=text;}
        sand.style.transform='scaleX('+(state.left/state.limit).toFixed(4)+')';clock.classList.toggle('ending',state.left<10);
      }
      const PARTS=7;let part=-1;
      function showWay(){const at=Math.min(PARTS,Math.floor(state.me/state.length*PARTS));if(at!==part){part=at;c.progress(at,PARTS);}}
      const tell=(text,detail='')=>{if(text+detail!==asked){asked=text+detail;c.task(text,detail);}};
      const usual=()=>tell('Get to church before Mass begins!');
      function say(text,kind,seconds){c.say(text,kind);quiet=seconds;}

      function go(move){
        if(over)return;
        const before=state;state=practiceRunAct(state,move);
        if(state.jumps!==before.jumps)sound('hop');else if(state.lane!==before.lane)c.cue('tick');
      }
      const button=(text,move,aria)=>({text,aria,hold:on=>{if(on)go(move);},once:true,kind:move==='jump'?'primary':''});
      c.dock([button('\u25C0','left','Go left'),button('Jump','jump','Jump'),button('\u25B6','right','Go right')],{columns:3});
      tell(level>1?'Round '+level+': faster!':'You overslept! Run to church.');showWay();showTime();

      function crash({thing:t,row}){
        const thing=R.things[t.id],at=V(state.x*LANE-shift,.6,-.7);
        over=true;strong=0;c.say(thing.say,'bad');c.dock([]);
        c.task(thing.kind==='low'?'Oh no! That one you jump.':'Oh no! That one you go round.','');
        const colours={puddle:'#a9dcf5',naartjies:'#f28a1c',cement:'#a6abab',bin:'#c9b37a'}[t.id];
        if(colours)for(let i=0;i<18;i++)S.bit(at,V((Math.random()-.5)*4,1.5+Math.random()*2.5,(Math.random()-.5)*3),{colour:colours,size:t.id==='naartjies'?.09:.05,life:.9,fall:7});
        S.burst(at,'#ffe27a',12);
        c.cue('thud');if(t.id==='taxi')sound('hoot');else if(t.id==='puddle')sound('splash');
        const it=live.get(row+':'+t.lane);if(it&&['naartjies','bin'].includes(t.id))it.fall=.001;
        const r=practiceRunResult(state),way=Math.round(state.me/state.length*100);
        c.later(1700,()=>{clock.remove();c.finish({...r,title:'Oh no!',cue:'bad',note:'You were '+way+'% of the way to church.'});});
      }
      function pickUp(e){
        coinRun=S.clock-coinAt<1?coinRun+1:0;coinAt=S.clock;sound('chime',84+[0,2,4,7,9,12,14,16][Math.min(7,coinRun)],.05);
        const m=shownCoins.get(e.coin);if(!m)return;
        const p=m.getWorldPosition(V());for(let i=0;i<4;i++)S.bit(p,V((Math.random()-.5)*2,1+Math.random()*1.5,-1),{colour:'#ffe27a',size:.035,life:.45});
      }

      function place(dt){
        const y=practiceRunHeight(state.air),x=state.x*LANE;
        // The view leans gently after the runner.
        shift+=(x*.3-shift)*Math.min(1,dt*5);street.position.x=-shift;
        marks.position.z=state.me%PERIOD;road.position.z=0;
        for(const list of sides)for(const items of list)for(const g of items)g.used=false;
        const first=Math.max(-1,Math.floor((state.me-16)/CHUNK));
        for(let k=first;k*CHUNK<state.me+AHEAD&&(k+1)*CHUNK<total+4;k++){
          const list=sides[practiceRunStage(Math.max(0,k*CHUNK+4),total)],g=list[((k%2)+2)%2].find(o=>!o.used);
          if(g){g.used=true;g.position.z=state.me-k*CHUNK;}
        }
        for(const list of sides)for(const items of list)for(const g of items)g.visible=g.used;
        const sea=practiceRunStage(Math.min(state.me+22,total-1),total);verge.forEach(m=>{m.material=S.mat(['#dcd3c0','#ecdfbd','#bccfae'][sea]);});
        church.position.z=state.me-total;yard.position.z=church.position.z+6;church.visible=yard.visible=-church.position.z<AHEAD+10;
        // Obstacles come into view, move, and are given back behind the camera.
        for(const [key,it] of live)if(it.at-state.me<-9){it.used=false;it.g.visible=false;if(it.who)it.who.root.visible=false;live.delete(key);}
        for(let i=Math.max(0,state.next-3);i<state.rows.length;i++){
          const row=state.rows[i],gap=row.at-state.me;if(gap>AHEAD-6)break;if(gap<-9)continue;
          for(const t of row.things){
            const key=i+':'+t.lane;let it=live.get(key);
            if(!it){it=take(t.id);it.at=row.at;it.who=people[t.id]||null;if(it.who)it.who.root.visible=true;live.set(key,it);}
            const px=practiceRunX(t,gap)*LANE;it.g.position.set(px,0,-gap);
            if(t.id==='penguin'){const walks=t.from!==undefined&&gap<18&&gap>7;it.g.rotation.set(0,walks?Math.sign(t.lane-t.from)*1.1:0,walks?Math.sin(S.clock*14)*.16:0);}
            else if(t.id==='dog')it.model.scale.y=1+Math.sin(S.clock*2.4)*.035;
            else if(t.id==='ostrich'){it.g.rotation.y=Math.sin(S.clock*1.1+i)*.35;}
            else if(t.id==='baboon')it.g.rotation.z=Math.sin(S.clock*3)*.03;
            if(it.fall){it.fall=Math.min(1,it.fall+dt*3);if(t.id==='bin'){it.g.rotation.x=-1.5*it.fall;it.g.position.y=.25*it.fall;}else it.g.rotation.x=-.5*it.fall;}
            if(it.who){it.who.root.position.set(px-shift,0,-gap+it.who.z);if(gap<30){it.who.dirty=true;it.who.phase=S.clock;}}
            if(it.badge.visible=c.hints&&gap>1&&gap<Math.max(40,state.speed*3.4)){
              const size=1+Math.max(0,Math.min(gap,46)-12)/38;it.badge.scale.setScalar(size);it.badge.position.y=it.top+.31*(size-1)+Math.sin(S.clock*4+i)*.05;it.badge.rotation.y=-it.g.rotation.y;
            }
            if(t.id==='braai'&&gap<45&&gap>-2&&Math.random()<dt*7)S.puff(V(px-shift,1,-gap),V(.25,.9,0),1.5);
          }
        }
        // Coins.
        for(const [i,m] of shownCoins)if(state.coins[i].at-state.me<-6||state.got.includes(i)){m.visible=false;freeCoins.push(m);shownCoins.delete(i);}
        state.coins.forEach((k,i)=>{
          const gap=k.at-state.me;if(gap>55||gap<-6||state.got.includes(i))return;
          let m=shownCoins.get(i);if(!m){m=freeCoins.pop()||new THREE.Mesh(coinShape,coinMat);road.add(m);m.visible=true;m.rotation.x=Math.PI/2;shownCoins.set(i,m);}
          m.position.set(k.lane*LANE,k.y+Math.sin(S.clock*4+i)*.04,-gap);m.rotation.z=S.clock*3.4+i*.5;
        });
        // The runner.
        const moving=state.crash?0:over?arrived<1?2.2:0:state.speed;
        phase+=(over?moving*1.9:5+moving*.95)*dt*(over&&!moving?0:1);
        const lift=state.crash?Math.max(fell*.6,0):state.air<0?0:Math.sin(Math.PI*Math.min(1,state.air/R.air)),lean=state.lane-state.x;
        if(over&&!state.crash)fade=Math.min(1,fade+dt*2.2);
        strong=Math.max(0,strong-dt*2.2);
        if(dt)stride(me,phase,lift,lean,over&&!state.crash?arrived<1?fade:1:0);
        else{PeopleModels.pose(me.figure,'stand','',S.clock,false);me.dirty=false;}
        if(strong>0)me.figure.bones[B.spine].rotation.x+=strong*.55;
        me.root.position.set(x-shift,y,over?-walked:0);me.root.rotation.y=Math.PI-lean*.35;
        if(state.crash){
          // Over a low thing one trips forward; against a tall one one sits down.
          fell=Math.min(1,fell+dt*2.6);const k=fell*fell*(3-2*fell),low=R.things[state.crash.thing.id].kind==='low';
          me.root.rotation.order='YXZ';me.root.rotation.x=(low?1.3:-1.25)*k;me.root.position.y=y*(1-k)+.2*k+Math.sin(Math.PI*fell)*.25;me.root.position.z=k*(low?.1:.9);
        }
        shade.position.set(x,.03,over?-walked:0);shade.scale.setScalar(1-y*.35);
        church.userData.bell.rotation.x=bellAt>S.clock?Math.sin(S.clock*5)*.5*Math.min(1,bellAt-S.clock):0;
      }
      let walked=0,strikes=0;
      function ring(gain){bellAt=S.clock+1.6;sound('towerBell',62,gain);}
      function end(){
        over=true;state={...state,lane:0};c.say('');c.dock([]);c.progress(PARTS,PARTS);clock.remove();
        const r=practiceRunResult(state),before=level,coins=state.got.length+' of '+state.coins.length+' coins saved for the collection.';
        level=practiceRunLevel(state);
        c.task('You made it! Now slow down.','Take a breath, and bless yourself with holy water as you go in.');
        for(const ms of [100,1500,2900])c.later(ms,()=>ring(.2));
        c.later(4600,()=>c.finish({...r,title:'On time for Mass!',again:level>before?'Next round':'Play again',note:coins+(level>before?' Round '+level+' is faster!':' That was the fastest round there is!')}));
      }

      // The street as it is seen before the first tap.
      place(0);
      let touch=null;
      return {
        keyUp:true,
        key(k,down){
          const move={ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right',ArrowUp:'jump',w:'jump',' ':'jump'}[k];if(!move)return false;
          if(down)go(move);return true;
        },
        // A swipe counts as soon as it is clear, not when the finger is lifted; the finger may go on to the next one.
        down(x,y){touch={x,y,used:false};return true;},
        move(x,y){
          if(!touch)return;
          const dx=x-touch.x,dy=y-touch.y,far=24;
          if(touch.last==='left'&&dx<0||touch.last==='right'&&dx>0)touch.x=x;
          if(touch.last==='jump'&&dy<0||dy>0)touch.y=y;
          const move=Math.abs(x-touch.x)>far&&Math.abs(x-touch.x)>=Math.abs(y-touch.y)?x<touch.x?'left':'right':touch.y-y>far?'jump':'';
          if(move){touch={x,y,used:true,last:move};go(move);}
        },
        up(){
          const t=touch;touch=null;if(!t||t.used)return;
          const k=t.x/S.size.w;go(k<.36?'left':k>.64?'right':'jump');
        },
        cancel(){touch=null;},
        leave(){touch=null;},
        update(dt){
          if(!over){
            state=practiceRunTick(state,dt);
            for(const e of state.events){
              if(e.type==='crash')crash(e);
              else if(e.type==='coin')pickUp(e);
              else if(e.type==='land')sound('step');
              else if(e.type==='brush'){strong=1;c.cue('thud');say('Mind the '+(e.thing.id==='taxi'?'taxi':'side')+'!','hint',1.4);}
            }
            if(over){place(dt);return;}
            // The first two obstacles say what to do, while the road runs on.
            const ahead=lessons&&state.next<2&&state.rows[state.next];
            if(ahead&&ahead.at-state.me<20)tell(state.next?'Green: swipe up to jump!':'Red: swipe left or right!',state.next?'Or tap Jump.':'Or tap an arrow.');
            else usual();
            // The tune hurries with the runner.
            {noteIn-=dt;if(noteIn<=0){const [midi,beats]=TUNE[note%TUNE.length];note++;sound('chime',midi,.04);noteIn+=beats*Math.max(.12,.23*7.8/Math.max(7.8,state.speed));}}
            if(quiet>0){quiet-=dt;if(quiet<=0)c.say('');}
            // The bell rings through the last quarter of the way.
            if(state.me>state.length*.75&&S.clock>bellAt+1.2)ring(.08);
            showTime();showWay();
            if(state.done)end();
          }else if(!state.crash){
            const away=state.lane-state.x;state={...state,x:Math.abs(away)<dt*2?state.lane:state.x+Math.sign(away)*dt*2,air:-1};
            walked=Math.min(DOOR-1.1,walked+dt*2.2);if(walked>=DOOR-1.1)arrived=1;
          }
          look();place(dt);
        },
        stop(){clock.remove();}
      };
    }
  };
  return {MG22:run};
})());
