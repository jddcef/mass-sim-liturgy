'use strict';
// MG15 Dress the Priest: vestments that are cut, folded and decorated like real ones, hang on a rail, are put on over his
// head, can hang crooked and be pulled straight, and can be designed. The rules are in mass-game-logic.js.
const Vestments=(()=>{
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
  const COLOURS={green:'#2f7a4c',purple:'#673a8c',white:'#f2ecdc',red:'#b32a28',rose:'#d98ba0',gold:'#c79a3a',black:'#26242b'};
  const GOLD=['#f0d88f','#c4973f'],TURN=.55,LEVEL=.15,ENDS=.17;
  // Smooth interpolation through rows [height, half-width, half-depth], from the hem up.
  function profile(rows){
    const slope=rows.map((r,k)=>{const a=rows[Math.max(0,k-1)],b=rows[Math.min(rows.length-1,k+1)];return [1,2].map(c=>(b[c]-a[c])/(b[0]-a[0]));});
    return y=>{
      y=clamp(y,rows[0][0],rows[rows.length-1][0]);let k=0;while(k<rows.length-2&&rows[k+1][0]<y)k++;
      const a=rows[k],b=rows[k+1],h=b[0]-a[0],t=(y-a[0])/h,t2=t*t,t3=t2*t;
      return [0,1].map(c=>(2*t3-3*t2+1)*a[c+1]+(t3-2*t2+t)*h*slope[k][c]+(3*t2-2*t3)*b[c+1]+(t3-t2)*h*slope[k+1][c]);
    };
  }
  // Neck and shoulders are the same for everything that is worn over them.
  const LOOSE=profile([[.07,.325,.262],[.4,.292,.226],[.8,.255,.19],[1,.238,.172],[1.2,.228,.16],[1.35,.25,.148],[1.42,.262,.128],[1.47,.258,.112],[1.505,.232,.098],[1.53,.165,.088],[1.545,.1,.08],[1.555,.078,.076]]);
  const TIED=profile([[.07,.325,.262],[.4,.292,.226],[.8,.245,.182],[.95,.205,.152],[1,.188,.138],[1.05,.208,.156],[1.2,.226,.16],[1.35,.25,.148],[1.42,.262,.128],[1.47,.258,.112],[1.505,.232,.098],[1.53,.165,.088],[1.545,.1,.08],[1.555,.078,.076]]);
  const SHAPES={
    gothic:{at:profile([[.4,.45,.285],[.8,.45,.25],[1,.436,.226],[1.15,.402,.214],[1.3,.352,.206],[1.4,.306,.184],[1.47,.278,.152],[1.51,.246,.124],[1.538,.172,.098],[1.553,.108,.088],[1.563,.086,.082]]),hem:s=>.4+.42*s*s,fold:.02},
    bell:{at:profile([[.4,.52,.325],[.8,.482,.272],[1,.452,.236],[1.15,.41,.222],[1.3,.356,.21],[1.4,.308,.186],[1.47,.278,.152],[1.51,.246,.124],[1.538,.172,.098],[1.553,.108,.088],[1.563,.086,.082]]),hem:s=>.46+.1*s*s,fold:.034}
  };
  const ROMAN=profile([[.45,.35,.272],[.8,.305,.226],[1,.282,.208],[1.2,.27,.2],[1.35,.27,.198],[1.42,.274,.176],[1.47,.27,.15],[1.51,.244,.122],[1.538,.172,.098],[1.553,.108,.088],[1.563,.086,.082]]);
  // Half the width of the Roman chasuble's front and back.
  const romanWidth=(y,back)=>back?lerp(.27,.25,smooth(.5,1.2,y)):y>1.2?lerp(.228,.245,smooth(1.2,1.42,y)):lerp(.262,.228,smooth(.6,1.15,y));
  const ROMAN_HEM={front:.62,back:.5};
  // The point on an oval (slightly squared) at the angle phi: 0 is the front, a quarter turn is the side to the right as seen.
  function oval(rx,rz,phi,n=2.3){
    const s=Math.sin(phi),c=Math.cos(phi),r=Math.pow(Math.pow(Math.abs(s)/rx,n)+Math.pow(Math.abs(c)/rz,n),-1/n);
    return [r*s,r*c,r];
  }

  // ---------- cloth ----------
  // A sheet of cloth. draw(at) shapes it: at(u, t, o) sets o.x, o.y, o.z and the place in the picture, o.u and o.v.
  function sheet(S,parent,cols,rows,material,closed=false,mirrored=false){
    const n=(cols+1)*(rows+1),position=new THREE.BufferAttribute(new Float32Array(n*3),3),uv=new THREE.BufferAttribute(new Float32Array(n*2),2),index=[];
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+cols+1;if(mirrored)index.push(a,a+1,b,a+1,b+1,b);else index.push(a,b,a+1,a+1,b,b+1);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',position);g.setAttribute('uv',uv);g.setIndex(index);
    const mesh=S.part(parent,g,material),o={x:0,y:0,z:0,u:0,v:0};mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;
    // Fingers are found by a simple box round the whole thing.
    mesh.raycast=()=>{};
    mesh.draw=at=>{
      for(let r=0,i=0;r<=rows;r++)for(let c=0;c<=cols;c++,i++){at(c/cols,r/rows,o);position.setXYZ(i,o.x,o.y,o.z);uv.setXY(i,o.u,o.v);}
      position.needsUpdate=uv.needsUpdate=true;g.computeVertexNormals();
      if(closed){
        const m=g.attributes.normal;
        for(let r=0;r<=rows;r++){const a=r*(cols+1),b=a+cols,x=m.getX(a)+m.getX(b),y=m.getY(a)+m.getY(b),z=m.getZ(a)+m.getZ(b),l=Math.hypot(x,y,z)||1;m.setXYZ(a,x/l,y/l,z/l);m.setXYZ(b,x/l,y/l,z/l);}
      }
      return mesh;
    };
    return mesh;
  }

  // ---------- pictures: what is woven or sewn on ----------
  const shade=(hex,k)=>{const n=parseInt(hex.slice(1),16);return '#'+[16,8,0].map(b=>Math.round(clamp((n>>b&255)*k,0,255)).toString(16).padStart(2,'0')).join('');};
  function goldFill(c,x0,y0,x1,y1){const g=c.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,GOLD[1]);g.addColorStop(.3,GOLD[0]);g.addColorStop(.7,GOLD[0]);g.addColorStop(1,GOLD[1]);return g;}
  // A cross with widened ends, centred on x, y.
  function crossOn(c,x,y,r,fill,stroke){
    const w=r*.16,e=r*.36;c.beginPath();
    for(let i=0;i<4;i++){
      // Up, right, down (longer), left.
      const a=i*Math.PI/2,k=i===2?1.35:1;
      for(const [u,v] of [[-w,-w],[-e,-r*k],[e,-r*k],[w,-w]]){const X=x+u*Math.cos(a)-v*Math.sin(a),Y=y+u*Math.sin(a)+v*Math.cos(a);if(i||u!==-w||v!==-w)c.lineTo(X,Y);else c.moveTo(X,Y);}
    }
    c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=Math.max(1,r*.06);c.stroke();}
  }
  function wheat(c,x,y,r,fill){
    c.strokeStyle=c.fillStyle=fill;c.lineWidth=r*.07;
    for(const [lean,h] of [[-.42,.86],[0,1],[.42,.86]]){
      const tx=x+lean*r*1.1,ty=y-r*h;c.beginPath();c.moveTo(x+lean*r*.25,y+r);c.quadraticCurveTo(x+lean*r*.4,y,tx,ty);c.stroke();
      for(let i=0;i<5;i++)for(const s of [-1,1]){c.beginPath();c.ellipse(tx-lean*r*.13*i+s*r*.09,ty+i*r*.16,r*.06,r*.13,s*.5+lean*.6,0,7);c.fill();}
      c.beginPath();c.ellipse(tx,ty-r*.1,r*.06,r*.14,lean*.6,0,7);c.fill();
    }
  }
  function grapes(c,x,y,r){c.fillStyle='#6d2f7f';for(const [a,b] of [[-1,0],[0,0],[1,0],[-.5,.85],[.5,.85],[0,1.7]]){c.beginPath();c.arc(x+a*r*.2,y+b*r*.2,r*.115,0,7);c.fill();}c.fillStyle='#5f8f4a';c.beginPath();c.ellipse(x+r*.12,y-r*.17,r*.17,r*.08,-.4,0,7);c.fill();}
  // A symbol about 2r tall; ink is the thread, cloth is what lies behind it.
  function symbolOn(c,id,x,y,r,ink,dark){
    const word=(text,size,dy=0)=>{c.font='bold '+Math.round(size)+'px Georgia, "Times New Roman", serif';c.textAlign='center';c.textBaseline='middle';c.lineWidth=size*.05;c.strokeStyle=dark;c.fillStyle=ink;c.strokeText(text,x,y+dy);c.fillText(text,x,y+dy);};
    c.save();c.lineJoin='round';
    if(id==='cross')crossOn(c,x,y-r*.12,r*.8,ink,dark);
    else if(id==='ihs'){word('IHS',r*1.12,r*.22);crossOn(c,x,y-r*.58,r*.27,ink,dark);}
    else if(id==='chirho'){
      c.lineCap='round';for(const [col,w] of [[dark,.22],[ink,.15]]){c.strokeStyle=col;c.lineWidth=r*w;c.beginPath();c.moveTo(x,y+r*.92);c.lineTo(x,y-r*.88);c.moveTo(x-r*.55,y-r*.2);c.lineTo(x+r*.55,y+r*.75);c.moveTo(x+r*.55,y-r*.2);c.lineTo(x-r*.55,y+r*.75);c.stroke();c.beginPath();c.arc(x+r*.04,y-r*.55,r*.33,-Math.PI/2,Math.PI/2);c.stroke();}
    }else if(id==='alpha'){word('\u0391',r*.95,-r*.32);c.translate(0,0);word('\u03A9',r*.95,r*.55);}
    else if(id==='grain'){wheat(c,x-r*.12,y,r*.88,ink);grapes(c,x+r*.4,y+r*.3,r*.95);}
    else if(id==='dove'){
      c.fillStyle='#fdfaf0';c.strokeStyle=dark;c.lineWidth=r*.045;c.beginPath();
      c.moveTo(x,y+r*.55);c.quadraticCurveTo(x-r*.2,y+r*.25,x-r*.16,y);c.quadraticCurveTo(x-r*.6,y+r*.12,x-r*.95,y-r*.42);c.quadraticCurveTo(x-r*.5,y-r*.36,x-r*.13,y-r*.38);
      c.quadraticCurveTo(x,y-r*.78,x+r*.13,y-r*.38);c.quadraticCurveTo(x+r*.5,y-r*.36,x+r*.95,y-r*.42);c.quadraticCurveTo(x+r*.6,y+r*.12,x+r*.16,y);c.quadraticCurveTo(x+r*.2,y+r*.25,x,y+r*.55);c.closePath();c.fill();c.stroke();
      c.strokeStyle=ink;c.lineWidth=r*.05;for(let i=-2;i<3;i++){c.beginPath();c.moveTo(x+i*r*.1,y+r*.62);c.lineTo(x+i*r*.22,y+r*.95);c.stroke();}
    }else if(id==='marian'){
      word('M',r*1.25,r*.2);c.strokeStyle=ink;c.lineWidth=r*.09;c.beginPath();c.moveTo(x-r*.3,y-r*.58);c.lineTo(x-r*.34,y-r*.9);c.lineTo(x-r*.13,y-r*.72);c.lineTo(x,y-r*.98);c.lineTo(x+r*.13,y-r*.72);c.lineTo(x+r*.34,y-r*.9);c.lineTo(x+r*.3,y-r*.58);c.closePath();c.stroke();
    }
    c.restore();
  }
  // Pictures are shared by things that look the same, and the oldest unused ones are let go.
  function atlas(){
    const made=new Map();
    function get(key,w,h,draw){
      let e=made.get(key);
      if(!e){
        const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const c=canvas.getContext('2d');draw(c,w,h);
        const t=new THREE.CanvasTexture(canvas);t.encoding=THREE.sRGBEncoding;t.anisotropy=8;t.wrapS=THREE.RepeatWrapping;e={t,uses:0};
        made.set(key,e);
      }else{made.delete(key);made.set(key,e);}
      e.uses++;
      for(const [k,old] of made){if(made.size<=26)break;if(!old.uses){old.t.dispose();made.delete(k);}}
      return e;
    }
    return {get,done(e){if(e)e.uses--;},dispose(){for(const e of made.values())e.t.dispose();made.clear();}};
  }
  const weave=(c,w,h,colour)=>{
    c.fillStyle=colour;c.fillRect(0,0,w,h);c.globalAlpha=.05;for(let y=0;y<h;y+=4){c.fillStyle=y%8?'#fff':'#000';c.fillRect(0,y,w,1);}c.globalAlpha=1;
  };
  // The chasuble's picture is flat: x from -.55 to .55 across, y from .35 to 1.55.
  function chasublePicture(v){
    return (c,w,h)=>{
      const X=x=>(x+.55)/1.1*w,Y=y=>(1.55-y)/1.2*h,L=l=>l/1.1*w,base=COLOURS[v.colour],roman=v.cut==='roman',light=v.colour==='white',gold=v.colour==='gold';
      const dark=light||gold?'#8a6420':shade(base,.45),inner=gold?'#fbf3dc':light?'#e8cf8f':shade(base,v.colour==='black'?2:1.28);
      weave(c,w,h,base);
      // A pattern in the weave.
      c.globalAlpha=light?.35:.16;for(let r=0,y=.4;y<1.5;y+=.085,r++)for(let x=-.33+(r%2)*.055;x<.34;x+=.11)crossOn(c,X(x),Y(y),L(.017),light?'#fffdf6':'#ffffff');c.globalAlpha=1;
      const strip=(pts,wide=.105)=>{
        const line=(width,style)=>{c.strokeStyle=style;c.lineWidth=L(width);c.lineJoin='miter';c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(X(x),Y(y)):c.moveTo(X(x),Y(y)));c.stroke();};
        line(wide+.012,dark);line(wide,goldFill(c,X(-.06),0,X(.06),0));line(wide-.026,inner);
        // Small lozenges run along the middle of the band.
        c.fillStyle=GOLD[1];for(let i=1;i<pts.length;i++){const [x0,y0]=pts[i-1],[x1,y1]=pts[i],n=Math.max(1,Math.round(Math.hypot(x1-x0,y1-y0)/.052));for(let k=0;k<n;k++){const px=X(lerp(x0,x1,(k+.5)/n)),py=Y(lerp(y0,y1,(k+.5)/n)),q=L(.013);c.beginPath();c.moveTo(px,py-q*1.4);c.lineTo(px+q,py);c.lineTo(px,py+q*1.4);c.lineTo(px-q,py);c.fill();}}
      };
      const arm=roman?.19:.24;
      if(v.bands==='column')strip([[0,.3],[0,1.56]]);
      if(v.bands==='cross'){strip([[-arm,1.17],[arm,1.17]]);strip([[0,.3],[0,1.56]]);}
      if(v.bands==='y'){strip([[-.2,1.56],[0,1.17]]);strip([[.2,1.56],[0,1.17]]);strip([[0,.3],[0,1.19]]);}
      if(v.bands==='twin')for(const s of [-1,1])strip([[s*.1,.3],[s*.1,1.56]],.05);
      // Gold along the edge.
      c.strokeStyle=goldFill(c,0,0,0,h);c.lineWidth=L(.018);c.beginPath();
      if(roman){for(const s of [-1,1])for(let y=.35,i=0;y<1.5;y+=.02,i++){const x=s*(romanWidth(y,false)-.012);i?c.lineTo(X(x),Y(y)):c.moveTo(X(x),Y(y));}c.moveTo(0,Y(ROMAN_HEM.front+.012));c.lineTo(w,Y(ROMAN_HEM.front+.012));}
      else{const q=SHAPES[v.cut];for(let i=0;i<=60;i++){const x=lerp(-.55,.55,i/60),y=q.hem(clamp(x/q.at(.6)[0],-1,1))+.02;i?c.lineTo(X(x),Y(y)):c.moveTo(X(x),Y(y));}}
      c.stroke();
      if(v.symbol&&v.symbol!=='none'){
        // Sewn on a round cream patch, so that it shows on every colour. On the rail it can be larger, to be seen.
        const x=X(0),y=Y(v.big?1.1:1.165),r=L(v.big?.14:.082),dove=v.symbol==='dove';
        c.beginPath();c.arc(x,y,r*1.28,0,7);c.fillStyle=dove?'#a52a22':'#fbf3dc';c.fill();c.lineWidth=r*.16;c.strokeStyle='#7d5716';c.stroke();c.lineWidth=r*.1;c.strokeStyle=GOLD[0];c.stroke();
        symbolOn(c,v.symbol,x,y,r,dove?GOLD[0]:{grain:'#a8761a',marian:'#27477c'}[v.symbol]||'#8a2318',dove?'#6d1712':'#fbf3dc');
      }
    };
  }
  // Pictures of things that go all the way round: the front is in the middle, y from 0 to 1.55.
  function robePicture(v){
    return (c,w,h)=>{
      const Y=y=>(1.55-y)/1.55*h,X=a=>(a/(2*Math.PI)+.5)*w,L=l=>l/1.55*h;
      if(v.kind==='dalmatic'){
        const base=COLOURS[v.colour];weave(c,w,h,base);c.fillStyle=v.colour==='white'||v.colour==='gold'?'#b98a2e':GOLD[0];
        for(const m of [0,Math.PI,-Math.PI])for(const s of [-1,1])c.fillRect(X(m+s*.62)-L(.028),0,L(.056),h);
        for(const y of [.66,1.2])for(const m of [0,Math.PI,-Math.PI])c.fillRect(X(m-.62),Y(y),X(.62)-X(-.62),L(.05));
        c.fillRect(0,Y(.585),w,L(.022));return;
      }
      weave(c,w,h,'#f8f5ec');
      if(v.style==='plain'){c.fillStyle='#e6e0cf';c.fillRect(0,Y(.115),w,L(.008));c.fillRect(0,Y(.098),w,L(.005));}
      if(v.style==='crosses'){
        c.fillStyle='#b5322b';for(const y of [.335,.13])c.fillRect(0,Y(y),w,L(.007));
        for(let i=0;i<16;i++)crossOn(c,(i+.5)/16*w,Y(.232),L(i%2?.045:.062),i%2?'#c79a3a':'#b5322b');
      }
      if(v.style==='band'){
        c.fillStyle='#8a6420';c.fillRect(0,Y(.305),w,L(.15));c.fillStyle=goldFill(c,0,Y(.3),0,Y(.16));c.fillRect(0,Y(.3),w,L(.14));c.fillStyle='#27477c';c.fillRect(0,Y(.275),w,L(.09));
        for(let i=0;i<20;i++){const x=(i+.5)/20*w,y=Y(.23),q=L(.036);c.fillStyle=i%2?GOLD[0]:'#c8433a';c.beginPath();c.moveTo(x,y-q);c.lineTo(x+q,y);c.lineTo(x,y+q);c.lineTo(x-q,y);c.fill();c.fillStyle='#fff8e2';c.beginPath();c.arc(x,y,q*.3,0,7);c.fill();}
      }
      if(v.style==='lace'){
        // The dark cassock shows through the holes.
        const hole='#77736f';c.fillStyle='#e6e0cf';c.fillRect(0,Y(.56),w,L(.008));
        for(let r=0,y=.52;y>.13;y-=.048,r++)for(let i=0;i<44;i++){const x=(i+(r%2)/2)/44*w,q=L(.0175);c.fillStyle=hole;c.beginPath();c.moveTo(x,Y(y)-q);c.lineTo(x+q*.85,Y(y));c.lineTo(x,Y(y)+q);c.lineTo(x-q*.85,Y(y));c.fill();}
        for(let i=0;i<12;i++){const x=(i+.5)/12*w;c.fillStyle='#fbf9f2';c.beginPath();c.arc(x,Y(.33),L(.066),0,7);c.fill();c.strokeStyle='#cfc8b6';c.lineWidth=L(.006);c.stroke();crossOn(c,x,Y(.33),L(.042),hole);}
        for(let i=0;i<36;i++){const x=(i+.5)/36*w;c.fillStyle='#fbf9f2';c.beginPath();c.arc(x,Y(.115),L(.03),0,7);c.fill();c.fillStyle=hole;c.beginPath();c.arc(x,Y(.115),L(.011),0,7);c.fill();}
      }
    };
  }
  // One side of a stole: x across, y from the end (bottom) upwards, 1.3 long.
  function stolePicture(v){
    return (c,w,h)=>{
      const L=l=>l/1.3*h,base=COLOURS[v.colour],light=v.colour==='white'||v.colour==='gold',thread=v.colour==='gold'?'#a5321f':light?'#b98a2e':GOLD[0];
      weave(c,w,h,base);c.fillStyle=thread;c.fillRect(0,0,w*.05,h);c.fillRect(w*.95,0,w*.05,h);
      const end=(y,tall)=>{c.fillStyle=goldFill(c,0,h-L(y+tall),0,h-L(y));c.fillRect(0,h-L(y+tall),w,L(tall));};
      if(v.style==='ends'){end(0,.13);crossOn(c,w/2,h-L(.075),L(.036),'#a5321f');c.fillStyle=thread;c.fillRect(0,h-L(.155),w,L(.012));}
      if(v.style==='crosses'){end(0,.035);for(const [y,r] of [[.14,.042],[.4,.034],[.66,.034]])crossOn(c,w/2,h-L(y),L(r),thread);}
      if(v.style==='grain'){end(0,.03);wheat(c,w*.44,h-L(.15),L(.09),thread);grapes(c,w*.66,h-L(.12),L(.1));crossOn(c,w/2,h-L(.33),L(.03),thread);}
      if(v.style==='fringe'){end(.09,.035);crossOn(c,w/2,h-L(.2),L(.042),thread);for(let i=0;i<16;i++){c.fillStyle=i%2?GOLD[0]:GOLD[1];c.fillRect(i/16*w,h-L(.09),w/16,L(.09));}}
    };
  }

  // ---------- the vestments, as they are worn (feet at y = 0) or hang on a hanger ----------
  function maker(S){
    const pictures=atlas(),SIZE=768;
    const cloth=()=>S.ownMat({roughness:.92,side:THREE.DoubleSide},false);
    // A sleeve along the arm that hangs a little away from the body.
    function sleeve(g,m,material,long,wide){
      const A=[.19,1.462,0],B=[.29,1.19,-.02],C=[.327,.965,.045],mesh=sheet(S,g,14,12,material,true,m>0);
      return ()=>mesh.draw((u,t,o)=>{
        const s=t*long,p=s<.5?A.map((a,i)=>lerp(a,B[i],s*2)):B.map((b,i)=>lerp(b,C[i],s*2-1)),a=u*Math.PI*2,r=lerp(.074,wide,smooth(0,1,s))*(1+.05*Math.sin(a*5+m));
        o.x=m*(p[0]+r*Math.cos(a)*.93);o.y=p[1]+r*Math.cos(a)*.36;o.z=p[2]+r*Math.sin(a);o.u=.5+u*.4;o.v=(.1+(1-t)*long*.62)/1.55;
      });
    }
    // Everything has set(style) to change what it is, hang(value, tie) to say how it hangs, and way for what hangs crooked.
    function robe(v){
      const g=new THREE.Group(),material=cloth(),deacon=v.kind==='dalmatic',low=deacon?.56:.07,trunk=sheet(S,g,64,26,material,true),sleeves=[1,-1].map(m=>sleeve(g,m,material,deacon?.8:1,deacon?.115:.082));
      let picture=null,crooked=0,tied=0;
      const shape=()=>trunk.draw((u,t,o)=>{
        const phi=(u-.5)*Math.PI*2,front=Math.max(0,Math.cos(phi)),top=1.555-.06*front*front,y=t<.32?lerp(top,1.36,Math.pow(t/.32,1.5)):lerp(1.36,low,(t-.32)/.68);
        const a=LOOSE(y),b=tied?TIED(y):a,k=deacon?1.06:1,[x,z,r]=oval(lerp(a[0],b[0],tied)*k,lerp(a[1],b[1],tied)*k,phi);
        const down=smooth(1.36,.2,y),gather=tied*Math.exp(-(((y-1)/.16)**2)),wave=Math.sin(phi*9+.6)*.014*down+Math.sin(phi*17+2)*.004*(.3+down)+Math.sin(phi*26)*.004*gather,q=1+wave/r;
        o.x=x*q;o.z=z*q;o.u=u;o.v=y/1.55;
        // Pulled up on one side; the other side stays just above the floor.
        o.y=y+(Math.abs(crooked)*.85-crooked*o.x/.3)*LEVEL*.8*smooth(1.45,.5,y);
      });
      const me={kind:v.kind,g,way:'level',
        set(style){pictures.done(picture);picture=pictures.get(deacon?'dalmatic:'+style.colour:'alb:'+style.style,SIZE,SIZE,robePicture(style));material.map=picture.t;material.needsUpdate=true;return me;},
        hang(value=0,tie=tied){crooked=value;tied=tie;shape();return me;},
        free(){pictures.done(picture);picture=null;}};
      for(const s of sleeves)s();
      return me.set(v).hang(0,0);
    }
    function chasuble(v){
      const g=new THREE.Group(),material=cloth(),whole=sheet(S,g,72,26,material,true),panels=[false,true].map(back=>sheet(S,g,20,26,material,false,back));
      let picture=null,cut=v.cut,way='turn',crooked=0;
      const side=(o,x)=>way==='level'?crooked*LEVEL*x/.32:0;
      function shape(){
        const turn=way==='turn'?crooked*TURN:0,shift=way==='level'?crooked*.03:0,q=SHAPES[cut];
        whole.visible=!!q;for(const p of panels)p.visible=!q;
        if(q)whole.draw((u,t,o)=>{
          const own=(u-.5)*Math.PI*2,phi=own+turn,s=Math.sin(own),front=Math.max(0,Math.cos(own)),top=1.563-.07*front*front,low=q.hem(s),y=t<.34?lerp(top,1.38,Math.pow(t/.34,1.5)):lerp(1.38,low,(t-.34)/.66);
          const [rx,rz]=q.at(y),[x,z,r]=oval(rx,rz,phi,2.35),[ox]=oval(rx,rz,own,2.35);
          // It hangs flat in the middle, and in folds from the shoulders.
          const flat=smooth(.28,.75,Math.abs(own))*smooth(.28,.75,Math.PI-Math.abs(own)),down=smooth(1.36,low+.05,y),wave=(Math.sin(own*11+1)*.7+Math.sin(own*19)*.3)*q.fold*down*(.12+.88*flat),k=1+wave/r;
          o.x=x*k+shift*smooth(1.56,1.45,y);o.z=z*k;o.y=y-side(o,o.x)*smooth(1.56,1.2,y);o.u=ox/1.1+.5;o.v=(y-.35)/1.2;
        });
        else panels.forEach((p,back)=>p.draw((u,t,o)=>{
          const a=u*2-1,low=back?ROMAN_HEM.back:ROMAN_HEM.front,xt=Math.abs(a)*.2;
          // The upper edge follows the neck and the shoulders.
          const top=xt<.086?1.563-(back?.014:.07)*Math.cos(xt/.086*Math.PI/2):xt<.17?lerp(1.563,1.538,(xt-.086)/.084):lerp(1.538,1.526,(xt-.17)/.03);
          const y=lerp(top,low,Math.pow(t,1.12)),[rx,rz]=ROMAN(y),x0=a*lerp(.2,romanWidth(y,back),smooth(0,.06,top-y)),phi=Math.asin(clamp(x0/rx,-1,1))+(back?-turn:turn);
          o.x=rx*Math.sin(phi)+shift*smooth(1.56,1.45,y);o.z=(back?-1:1)*rz*Math.cos(phi);o.y=y-side(o,o.x)*smooth(1.56,1.2,y);o.u=x0/1.1+.5;o.v=(y+(back?ROMAN_HEM.front-ROMAN_HEM.back:0)*smooth(1.2,.5,y)-.35)/1.2;
        }));
      }
      const me={kind:'chasuble',g,get way(){return way;},set way(w){way=w;},
        set(style){cut=style.cut;pictures.done(picture);picture=pictures.get(['chasuble',cut,style.colour,style.bands,style.symbol,style.big].join(':'),SIZE,SIZE,chasublePicture(style));material.map=picture.t;material.needsUpdate=true;shape();return me;},
        hang(value=0){crooked=value;shape();return me;},free(){pictures.done(picture);picture=null;}};
      return me.set(v);
    }
    function stole(v){
      const g=new THREE.Group(),material=cloth(),sides=[1,-1].map(m=>({m,mesh:sheet(S,g,3,44,material,false,m<0)})),LONG=1.18;
      let picture=null,crooked=0;
      // The way from the back of the neck over the shoulder and down the front, by length.
      const front=y=>{const [rx,rz]=TIED(y),[,z]=oval(rx,rz,Math.asin(Math.min(1,.09/rx)));return Math.max(z,y<1.2?TIED(1.2)[1]*.93:0)+lerp(.012,.02,smooth(.7,1,y));};
      const track=[[0,1.572,-.092],[.052,1.572,-.07],[.09,1.568,-.022],[.1,1.553,.03],[.096,1.51,.092],[.092,1.455,.128]];for(let y=1.4;y>.25;y-=.05)track.push([lerp(.088,.1,smooth(1.4,.6,y)),y,front(y)]);
      const along=[0];for(let i=1;i<track.length;i++)along.push(along[i-1]+Math.hypot(...track[i].map((a,k)=>a-track[i-1][k])));
      const at=s=>{let i=1;while(i<track.length-1&&along[i]<s)i++;const t=clamp((s-along[i-1])/(along[i]-along[i-1]),0,1);return track[i].map((a,k)=>lerp(track[i-1][k],a,t));};
      const shape=()=>{for(const {m,mesh} of sides){
        // What one side loses the other side gains, round the back of the neck.
        const long=LONG+m*crooked*ENDS;
        mesh.draw((u,t,o)=>{
          const s=t*long,p=at(s),q=at(s+.02),back=at(Math.max(0,s-.02)),d=q.map((a,k)=>a-back[k]),up=smooth(1.43,1.55,p[1]),n=[p[0]*(1-.2*up),up*.5,p[2]];
          let w=[d[1]*n[2]-d[2]*n[1],d[2]*n[0]-d[0]*n[2],d[0]*n[1]-d[1]*n[0]];const l=Math.hypot(...w)||1,wide=lerp(.066,.105,smooth(.1,.55,s))*(u-.5);w=w.map(a=>a/l*wide);
          o.x=m*(p[0]-w[0]);o.y=p[1]-w[1];o.z=p[2]-w[2];o.u=m>0?u:1-u;o.v=(long-s)/1.3;
        });
      }};
      const me={kind:'stole',g,way:'ends',
        set(style){pictures.done(picture);picture=pictures.get('stole:'+style.colour+':'+style.style,128,1024,stolePicture(style));material.map=picture.t;material.needsUpdate=true;return me;},
        hang(value=0){crooked=value;shape();return me;},free(){pictures.done(picture);picture=null;}};
      return me.set(v).hang(0);
    }
    function cincture(v){
      const g=new THREE.Group(),inks={white:['#f6f1e2','#e9e1cb'],gold:['#d9ab46','#c2933a'],both:['#f6f1e2','#d0a03f']},ropes=[0,1].map(()=>S.ownMat({roughness:.9},false));
      const ring=k=>{const pts=[];for(let i=0;i<48;i++){const phi=i/48*Math.PI*2,[rx,rz]=TIED(1),[x,z]=oval(rx+.012,rz+.012,phi);pts.push(new THREE.Vector3(x,1+(k?-.024:0)+.004*Math.sin(phi*3),z));}return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts,true),72,.0115,7,true);};
      for(const k of [0,1])S.part(g,ring(k),ropes[k]);
      const z=TIED(1)[1]+.022;S.ball(g,.03,ropes[0],0,.99,z).scale.set(1,1.15,.8);
      const ends=[1,-1].map(m=>{const h=new THREE.Group();h.position.set(m*.03,.985,z+.004);g.add(h);const rope=S.tube(h,.0115,.0115,1,ropes[m>0?0:1],0,-.5,0),tassel=new THREE.Group();h.add(tassel);S.ball(tassel,.021,ropes[1],0,0,0);S.part(tassel,new THREE.ConeGeometry(.03,.1,14),ropes[0],0,-.055,0);return {m,h,rope,tassel};});
      const me={kind:'cincture',g,way:'ends',
        set(style){inks[style.style].forEach((c,i)=>ropes[i].color.copy(S.tint(c)));return me;},
        hang(value=0){for(const e of ends){const l=.42+e.m*value*ENDS;e.rope.scale.y=l;e.rope.position.y=-l/2;e.tassel.position.y=-l;e.h.rotation.set(-.12,0,e.m*.035);}return me;},free(){}};
      return me.set(v).hang(0);
    }
    const make=v=>v.kind==='chasuble'?chasuble(v):v.kind==='stole'?stole(v):v.kind==='cincture'?cincture(v):robe(v);
    // On a hanger: the same thing, flatter, with its shoulders at the height of the rail.
    function hung(v,size){
      const g=new THREE.Group(),steel=S.mat('#8a8f95','silver'),item=make(v);item.g.scale.z=.5;g.add(item.g);item.g.position.y=-1.535;g.scale.setScalar(size);
      const hook=new THREE.Group();g.add(hook);S.tube(hook,.006,.006,.12,steel,0,.085,0);S.box(hook,v.kind==='stole'||v.kind==='cincture'?.24:.36,.018,.022,S.mat('#8a5a34','wood'),0,.012,0);
      // The cincture has nobody to go round: it hangs over the hanger.
      if(v.kind==='cincture'){item.g.position.y=-.985;item.g.children[0].visible=item.g.children[1].visible=false;}
      return Object.assign(g,{item,hook});
    }
    return {make,hung,dispose:()=>pictures.dispose()};
  }
  return {maker,COLOURS};
})();
Object.assign(PracticeGames,(()=>{
  const {GOLD}=PracticeGames.tools,{cite}=PracticeGames,ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
  const mouse=()=>typeof matchMedia==='function'&&matchMedia('(hover:hover)').matches;

  // The sacristy: a wardrobe with two rails, and the Priest, who can put on and take off everything.
  function sacristy(c,choose){
    const S=c.S,V=S.V,M=Vestments.maker(S),wood=S.mat('#7a5433','wood'),tall=S.size.h-S.free.t>(S.size.w-S.free.l-S.free.r)*1.05;
    const GAP=tall?.7:.82,K=tall?.76:.84,X0=tall?0:.98,RAILS=tall?[2.76,1.38]:[3.2,1.76],BACK=-1.62,DAIS=3.06,at=V(tall?0:-1.72,tall?DAIS:0,tall?-1.36:-.35);
    PracticeStage.church(S,{wall:-1.95,step:false,windows:false,crucifix:false});S.scene.background=S.tint('#ddd6c7');
    const W=GAP*4+.2,top=RAILS[0]+.24,low=RAILS[1]-1.2,H=top-low;
    S.box(S.scene,W,H,.06,S.mat('#5b3d25','wood'),X0,low+H/2,BACK-.1);for(const s of [-1,1])S.box(S.scene,.09,H,.6,wood,X0+s*(W/2+.02),low+H/2,BACK+.16);
    for(const y of [low,RAILS[1]+.16,top])S.box(S.scene,W+.12,.07,.64,wood,X0,y,BACK+.16);
    for(const y of RAILS)S.tube(S.scene,.018,.018,W,S.mat('#b9bec4','silver'),X0,y,BACK+.2,0,0,Math.PI/2);
    if(low>.3){S.box(S.scene,W+.12,low,.58,wood,X0,low/2,BACK+.14);for(let i=0;i<3;i++){const x=X0+(i-1)*W/3;S.box(S.scene,W/3-.08,low-.22,.02,S.mat('#9c6a40','wood'),x,low/2,BACK+.44);S.ball(S.scene,.028,S.mat(GOLD,'gold'),x+W/6-.12,low/2,BACK+.46);}}
    if(!tall){S.box(S.scene,.07,.8,.05,S.mat('#6a4226','wood'),at.x,2.55,-1.9);S.box(S.scene,.46,.07,.05,S.mat('#6a4226','wood'),at.x,2.68,-1.9);}
    // On an upright screen he stands above the wardrobe, which is built into the front of a step: the choices are below.
    if(tall){S.box(S.scene,W+4,.09,.95,S.mat('#8a5a34','wood'),X0,DAIS-.045,BACK+.03);S.box(S.scene,W+4,DAIS-.09,.5,S.mat('#d3c6ab','stone'),X0,(DAIS-.09)/2,BACK-.35);}
    const rug=S.part(S.scene,new THREE.CircleGeometry(.72,40),S.mat('#a5423a','cloth'),at.x,at.y+.008,at.z,-Math.PI/2);if(tall)rug.scale.set(.8,.52,1);else rug.scale.y=.8;
    // He holds his arms a little away from his sides, as one does while being dressed.
    const man=S.person({role:'P',seed:'vest'+c.seed,x:at.x,z:at.z,look:{sex:'male',build:{name:'average',w:1,d:1,shoulder:1,belly:0},outfit:{kind:'cassock',main:'#1f1f25',second:'#2a2a2e',shoes:'#1a1614'}}});
    man.root.position.y=at.y;man.plan={hands:{},at:{}};for(const m of [1,-1])man.plan.hands[m]=[[.33,.95,.05],[.25,-1,.1],[-1,0,.1],.3];man.dirty=true;
    S.box(man.root,.05,.03,.012,S.mat('#ffffff'),0,1.522,.078,-.25);

    // ---------- what he wears ----------
    const worn={};
    const layer=v=>{const w=worn[v.kind]||(worn[v.kind]=M.make(v));if(w.g.parent!==man.root){man.root.add(w.g);w.g.visible=false;}return w;};
    const wide={cincture:.55,stole:.12,alb:.1,chasuble:.12},drop={cincture:0,stole:.4,alb:.72,chasuble:.72};
    // It comes down over his head (or round his waist) and falls into place.
    function putOn(v,{way,skew=0,quick=false}={},done){
      const w=layer(v);w.set(v);if(way&&v.kind==='chasuble')w.way=way;w.hang(skew);w.g.visible=true;c.cue('cloth');
      const from=drop[v.kind],more=wide[v.kind];
      S.tween(quick?300:760,k=>{const e=ease(k);w.g.position.y=from*(quick?.3:1)*(1-e);w.g.scale.set(1+more*(1-e),1,1+more*(1-e));},()=>{
        if(v.kind==='cincture'&&worn.alb)S.tween(420,k=>worn.alb.hang(0,ease(k)));
        done&&done(w);
      });
    }
    function takeOff(kind,done){
      const w=worn[kind];if(!w||!w.g.visible){done&&done();return;}
      c.cue('cloth');S.tween(520,k=>{const e=ease(k);w.g.position.y=.8*e;w.g.scale.setScalar(1+.1*e);},()=>{w.g.visible=false;w.g.position.y=0;done&&done();});
    }
    function turnRound(ms,done){S.tween(ms,k=>{man.root.rotation.y=ease(k)*Math.PI*2;},()=>{man.root.rotation.y=0;done&&done();});}

    // ---------- what hangs on the rails ----------
    const names=PracticeStage.picker(S,x=>choose(x)),spare={},hanging=[];
    function hang(list){
      for(const x of hanging.splice(0)){x.object.visible=x.place.visible=false;x.object.item.free();(spare[x.v.kind]=spare[x.v.kind]||[]).push(x);}
      const rows=list.length>4?2:1;
      list.forEach((v,i)=>{
        let x=(spare[v.kind]||[]).pop();
        if(!x){
          const g=M.hung(v,K),// Fingers and the mouse find its place on the rail, which stays where it is while the thing itself comes forward.
          place=S.group(),hit=S.part(place,new THREE.BoxGeometry(.82,1.55,.34),S.ownMat({transparent:true,opacity:0,depthWrite:false}),0,-.72,0);hit.castShadow=false;
          S.scene.add(g);x=names.add(place,v.name,S.group(g,0,-1.5,.3),v.id);x.place=place;x.object=g;
        }
        const row=rows===1?1:i<Math.ceil(list.length/2)?0:1,n=rows===1?list.length:row?list.length-Math.ceil(list.length/2):Math.ceil(list.length/2),j=row&&rows>1?i-Math.ceil(list.length/2):i;
        Object.assign(x,{v,id:v.id,name:v.name,home:V(X0+(j-(n-1)/2)*GAP,RAILS[row]-.03,BACK+.2),out:0,state:'rail',i});
        x.object.item.set(v);if(v.kind==='chasuble')x.object.item.hang(0);x.object.visible=x.object.hook.visible=true;x.object.position.copy(x.home);x.object.scale.setScalar(K);x.object.rotation.set(0,0,0);x.place.visible=true;x.place.position.copy(x.home);x.place.scale.setScalar(K);
        x.spot.mark('quiet').mark('chosen',false).mark('right',false).mark('wrong',false).mark('glow',false).say(v.name);x.spot.el.setAttribute('aria-label',v.name);
        hanging.push(x);
      });
    }
    const home=x=>{x.state='fly';S.fly(x.object,{at:x.home.clone(),scale:K,lift:.05},380,()=>{x.state='rail';x.out=0;x.object.hook.visible=true;});};
    const all=()=>S.view({at:[tall?0:.18,tall?2.44:1.42,tall?-1:-.5],dir:[0,tall?.05:.07,1],w:tall?3.02:5.5,h:tall?5.1:3.65,d:tall?.5:.9},1100);
    const close=()=>S.view({at:[at.x,at.y+(tall?.8:.88),at.z],dir:[0,.07,1],w:1.35,h:tall?2.42:2.12,d:.35},900);
    all();S.orbit.maxYaw=.3;S.orbit.maxPitch=.1;
    return {S,V,M,man,at,worn,layer,putOn,takeOff,turnRound,names,hanging,hang,home,all,close,K,tall,
      // Things sway a little on the rail, and the one that is looked at comes forward and is half as large again.
      sway(dt){for(const x of hanging){if(x.state!=='rail')continue;x.out+=((names.on===x?1:0)-x.out)*Math.min(1,dt*10);const g=x.object,size=K*(1+x.out*.55);
        g.scale.setScalar(size);g.position.set(x.home.x-(x.home.x-X0)*.2*x.out,Math.max(x.home.y+(tall?.7:.1)*(size-K),x.out*(1.5*size+.12)),x.home.z+x.out*.75);g.rotation.z=Math.sin(S.clock*1.1+x.i*1.7)*.012;}}};
  }

  // ---------- dressing him: what comes next, pulled straight, for the day ----------
  function dress(c){
    const round=practiceVestingRound(c.rules.mode||'easy',c.seed,{days:c.rules.days,more:c.rules.more,met:c.met}),{steps,days}=round,tries=steps.map(()=>({pick:0,fix:0}));
    const room=sacristy(c,attempt),{S,V,man,at,worn,names}=room;
    let index=0,phase='pick',press=null,near=false,value=0,guide=null,told=0;
    const target=S.spot(V(at.x,at.y+2.06,at.z),'Put it on',null,{kind:'place off'});target.loose=true;
    // A message goes away by itself, because it lies over the scene on a phone.
    function tell(text,kind,ms=0){const n=++told;c.say(text,kind);if(ms)c.later(ms,()=>{if(n===told)c.say('');});}
    function ask(){
      const x=steps[index],day=days[x.day],how=mouse()?'Drag it onto him, or click it.':'Drag it onto him, or tap it twice.';
      phase='pick';c.dock([]);c.progress(index,steps.length);
      const what=index===0?'What does the Priest put on first?':index<4?'And next?':'Which chasuble today?';
      if(day)c.task(day.name,what+(index<2||index===4?' '+how:''));else c.task(what,index<2?how:'');
    }
    function attempt(x){
      if(phase!=='pick'||x.state==='gone')return;
      const step=steps[index],r=practiceVestingPick(round,index,x.v),t=tries[index];t.pick++;names.show(null);
      if(!r.ok){
        c.cue('bad');tell(r.say+cite(r.ref),'bad',4200+r.say.length*30);x.spot.mark('quiet',false).mark('wrong');c.later(1200,()=>x.spot.mark('wrong',false).mark('quiet',names.on!==x));
        x.state='fly';S.shake(x.object,()=>room.home(x));
        // After two wrong tries the right things show themselves.
        if(t.pick>1)for(const y of room.hanging)if(y.state!=='gone'&&practiceVestingPick(round,index,y.v).ok){y.spot.mark('quiet',false).mark('right');c.later(3600,()=>y.spot.mark('right',false).mark('quiet',names.on!==y));}
        return;
      }
      phase='wear';x.state='gone';x.object.hook.visible=false;c.cue('ok');tell(r.say+cite(r.ref),'ok',step.way?0:3400+r.say.length*35);
      if(step.way)c.later(450,room.close);
      S.fly(x.object,{at:V(at.x,at.y+1.535+(x.v.kind==='cincture'?-.5:.72),at.z+(x.v.kind==='cincture'?.35:0)),scale:1,lift:.1},620,()=>{
        x.object.visible=false;
        room.putOn(x.v,{way:step.way,skew:step.skew||0},()=>{
          S.burst(V(at.x,at.y+1.3,at.z+.4),undefined,10);c.progress(index+1,steps.length);
          if(step.way)c.later(700,fix);else c.later(index+1<steps.length?120:1500,next);
        });
      });
    }
    // ---------- pulling it straight ----------
    // The words on the two buttons, and which way each one moves the cloth.
    const SIDES={turn:['\u2190 Turn','Turn \u2192',1],level:['Lift left','Lift right',-1],ends:['Left down','Right down',1]};
    function fix(){
      const x=steps[index];phase='fix';value=x.skew;c.say('');told++;
      c.task('Is the '+x.kind+' straight?',{turn:'Pull it round until the middle is in front.',level:'Pull the low side up.',ends:'Pull one end until both hang equally low.'}[x.way]);
      c.dock([{text:SIDES[x.way][0],act:()=>nudge(-1)},{text:'It is straight',kind:'primary',act:judge},{text:SIDES[x.way][1],act:()=>nudge(1)}],{columns:3,focus:true});
    }
    function set(v){value=Math.max(-1,Math.min(1,v));worn[steps[index].kind].hang(value);}
    function nudge(m){if(phase!=='fix')return;c.cue('tick');const from=value,to=Math.max(-1,Math.min(1,value+m*SIDES[steps[index].way][2]*.16));S.tween(140,k=>{if(phase==='fix'&&!press)set(from+(to-from)*k);});}
    function judge(){
      if(phase!=='fix')return;
      const x=steps[index],t=tries[index],w=worn[x.kind];t.fix++;
      if(!practiceStraight(value)){
        const side=value>0?'right':'left',other=value>0?'left':'right';c.cue('bad');
        tell({turn:'Not yet. Turn it a little to the '+other+'.',level:'Not yet. The '+side+' side hangs too low.',ends:'Not yet. The '+side+' end is too long.'}[x.way],'bad',3600);
        // A thread to measure by.
        if(!guide){const y={alb:.2,cincture:.565,stole:.42,chasuble:.62}[x.kind];guide=x.way==='turn'?S.box(S.scene,.007,1.35,.004,S.ownMat({color:'#1e569c',transparent:true,opacity:.75}),at.x,at.y+.95,at.z+.42):S.box(S.scene,1.1,.007,.004,S.ownMat({color:'#1e569c',transparent:true,opacity:.75}),at.x,at.y+y,at.z+.42);}
        return;
      }
      phase='wear';c.cue('ok');tell(t.fix===1&&x.skew===0?'Yes, it was straight already.':'Straight and neat.','ok',2600);c.dock([]);
      const from=value;S.tween(260,k=>w.hang(from*(1-k)));S.burst(V(at.x,at.y+1.2,at.z+.45),undefined,12);
      if(guide){guide.visible=false;guide=null;}
      c.later(500,()=>{if(index+1<steps.length)room.all();next();});
    }
    function next(){
      index++;
      if(index>=steps.length){
        phase='end';c.say('');c.dock([]);room.close();c.progress(steps.length,steps.length);c.task('Ready for Mass!','');
        c.later(700,()=>room.turnRound(2600,()=>c.finish(practiceVestingResult(round,tries))));return;
      }
      if(steps[index].day===steps[index-1].day){ask();return;}
      // Another day: the chasuble comes off, and other ones hang on the rail.
      const day=days[steps[index].day];phase='wear';c.task('Another day\u2026','');
      room.takeOff('chasuble',()=>{room.hang(round.rails[steps[index].day]);if(worn.stole)worn.stole.set({kind:'stole',colour:day.colour,style:'ends'});ask();});
    }
    c.met.push(...days.map(d=>d.id));
    room.hang(round.rails[0]);ask();
    const screen=v=>{v=v.clone().project(S.cam);return [(v.x+1)/2*S.size.w,(1-v.y)/2*S.size.h];};
    const perMetre=()=>{const a=screen(V(at.x,at.y+.5,at.z)),b=screen(V(at.x,at.y+1.5,at.z));return Math.abs(a[1]-b[1]);};
    return {
      hover(x,y){if(phase==='fix')return 'grab';const hit=phase==='pick'&&S.hitAt(x,y);if(phase==='pick')names.hover(hit);return hit?'grab':'';},
      down(x,y,id,type){
        if(phase==='fix'){press={x,y,from:value,side:x<screen(V(at.x,1,at.z))[0]?-1:1};return true;}
        if(phase!=='pick')return false;
        const item=S.hitAt(x,y)?.object.userData.choice;
        if(!item||item.state!=='rail'){names.show(null);return false;}
        press={x,y,item,type,moved:false,again:names.on===item};if(type!=='mouse'){if(!press.again)c.cue('tick');names.show(item,true);}return true;
      },
      move(x,y){
        if(!press)return;
        const p=press,m=perMetre();
        if(!p.item){
          // The cloth follows the finger: round him, or up and down on the side that is held.
          if(steps[index].way==='turn')set(p.from+(x-p.x)/m/.13);else set(p.from+p.side*(y-p.y)/m/(steps[index].way==='ends'?.17:.15));
          return;
        }
        if(!p.moved){if(Math.hypot(x-p.x,y-p.y)<9)return;p.moved=true;names.show(null);p.item.state='held';p.item.object.hook.visible=false;target.mark('off',false);c.say('');told++;
          p.plane=new THREE.Plane().setFromNormalAndCoplanarPoint(S.cam.getWorldDirection(V()),V(at.x,1,at.z+.75));}
        const g=p.item.object,spot=S.onPlane(x,y,p.plane);if(!spot)return;
        const [mx,my]=screen(V(at.x,at.y+1.05,at.z)),was=near;near=Math.abs(x-mx)<m*.55&&Math.abs(y-my)<m*1.15;
        g.position.set(spot.x,spot.y+.42,spot.z);g.scale.setScalar(near?1:room.K*1.3);if(near!==was){target.mark('glow',near);if(near)c.cue('tick');}
      },
      up(id,cancelled){
        const p=press;press=null;if(!p||!p.item)return;
        target.mark('off').mark('glow',false);const drop=near;near=false;
        if(!p.moved){if(!cancelled&&(p.type==='mouse'||p.again)){names.show(null);attempt(p.item);}return;}
        if(drop&&!cancelled&&phase==='pick'){p.item.state='rail';attempt(p.item);}else room.home(p.item);
      },
      key(k){if(phase!=='fix'||k!=='ArrowLeft'&&k!=='ArrowRight')return false;nudge(k==='ArrowLeft'?-1:1);return true;},
      leave(){const p=press;press=null;near=false;target.mark('off').mark('glow',false);if(p?.item&&p.moved)room.home(p.item);},
      update(dt){room.sway(dt);},
      stop(){room.M.dispose();}
    };
  }

  // ---------- design your own ----------
  function design(c){
    const room=sacristy(c,wear),{S,V,at,names}=room,d={...PRACTICE_DESIGN_START},steps=PRACTICE_DESIGN_STEPS;
    let index=0,over=false,shown=0;
    const chasuble=()=>({kind:'chasuble',colour:d.colour,cut:d.cut,bands:d.bands,symbol:d.symbol}),stole=()=>({kind:'stole',colour:d.colour,style:d.stole});
    // The thing that a choice changes, as it would look.
    const thing=(id,value)=>{const was=d[id];d[id]=value;const v=id==='alb'?{kind:'alb',style:value}:id==='cincture'?{kind:'cincture',style:value}:id==='colour'||id==='stole'?stole():chasuble();d[id]=was;return v;};
    function mark(){for(const x of room.hanging){const on=x.id===d[steps[index].id];x.spot.mark('chosen',on).mark('quiet',!on&&names.on!==x);x.spot.el.setAttribute('aria-pressed',String(on));}}
    function show(first){
      const s=steps[index];c.progress(index,steps.length);
      c.task(s.ask,index===0?(mouse()?'Click':'Tap')+' what you like. He wears it at once.':'');
      room.hang(s.choices.map(([id,name])=>({...thing(s.id,id),id,name,big:s.id==='symbol'})));
      // Going back takes off what covers the thing being chosen.
      const kinds=['alb',...(index>0?['cincture']:[]),...(index>1?['stole']:[]),...(index>3?['chasuble']:[])];
      for(const kind of ['alb','cincture','stole','chasuble']){
        const on=room.worn[kind]?.g.visible,want=kinds.includes(kind);
        if(want&&!on)room.putOn(kind==='alb'?thing('alb',d.alb):kind==='cincture'?thing('cincture',d.cincture):kind==='stole'?stole():chasuble());
        else if(!want&&on){room.worn[kind].g.visible=false;if(kind==='cincture')room.worn.alb.hang(0,0);}
      }
      mark();told();
      c.dock([...(index?[{text:'Back',act:()=>{index--;show();}}]:[]),{text:index<steps.length-1?'Next':'Finished',kind:'primary',act:()=>{if(index<steps.length-1){index++;show();}else done();}}],{columns:index?2:1,focus:!first});
    }
    // When a colour is chosen: the days it is for.
    function told(){const u=PRACTICE_CLOTHS[d.colour];c.say(steps[index].id==='colour'?u.use+cite(u.ref):'','hint');}
    function wear(x){
      if(over)return;
      const id=steps[index].id;d[id]=x.id;names.show(null);mark();told();
      const v=id==='alb'||id==='cincture'?{kind:id,style:x.id}:id==='colour'||id==='stole'?stole():chasuble();
      room.putOn(v,{quick:true});
    }
    function done(){
      over=true;c.say('');c.dock([]);for(const x of room.hanging)x.object.visible=false;c.progress(steps.length,steps.length);c.task('Ready for Mass!','');room.close();
      const u=PRACTICE_CLOTHS[d.colour];
      c.later(900,()=>room.turnRound(3600,()=>{S.burst(V(at.x,at.y+1.4,at.z+.4),undefined,16);c.later(500,()=>c.finish({free:true,title:'Ready for Mass!',text:u.use+cite(u.ref),again:'Design another',picture:'The Priest in the vestments you chose',file:'vestments.jpg'}));}));
    }
    show(true);
    return {
      hover(x,y){if(over)return '';const hit=S.hitAt(x,y);names.hover(hit);mark();return hit?'pointer':'';},
      tap(hit,type){if(over)return true;const x=hit?.object.userData.choice;if(!x)return false;wear(x);if(type!=='mouse'){names.show(x,true);x.spot.say(x.name);const n=++shown;c.later(1300,()=>{if(n===shown&&!over){names.show(null);mark();}});}return true;},
      update(dt){room.sway(dt);},
      stop(){room.M.dispose();}
    };
  }

  const vesting={
    how({chosen,rules}){
      const mode=rules.mode||'easy';
      if(chosen.option==='design')return ['Tap what you like on the rail. He wears it at once.','Go from the alb to the last symbol. You can go back at any time.','At the end he turns round, and you can keep a picture.'];
      const find=mouse()?'Point at a thing to see its name.':'Tap a thing once to see its name.';
      return mode==='day'?['Read which day it is. The stole and the chasuble must have the colour of that day.',find+' Drag it onto the Priest.','If it hangs crooked, pull it straight.']
        :['Find what the Priest puts on next. '+find,'Drag it onto him, and he puts it on.',mode==='straight'?'It is often crooked. Pull it straight, then tap \u201CIt is straight\u201D.':'Choose any style you like. Only the order matters.'];
    },
    note:'Many shapes and decorations are allowed. Their beauty should come from good material and design more than from much decoration, and the symbols should be sacred ones. Your diocese may have its own feasts and colours.',
    option:{label:'What would you like to do?',value:'dress',values:PRACTICE_VEST_MODES},plain:'design',
    start:c=>c.option==='design'?design(c):dress(c)
  };
  return {MG15:vesting};
})());
