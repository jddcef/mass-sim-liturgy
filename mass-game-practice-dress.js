'use strict';
// MG25 Dress the altar servers: a group of servers in the sacristy, each looked over and put right with the finger. It
// follows the same pattern as mass-game-practice-games.js. What can be out of order, the measures, the scoring and the
// path of the cincture live in mass-game-logic.js; here are the cloth, the cord and the hair that move.
Object.assign(PracticeGames,(()=>{
  const {cite}=PracticeGames,{Props:P}=PracticeStage;
  const TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,k)=>a+(b-a)*k;
  const smooth=k=>{k=clamp(k,0,1);return k*k*(3-2*k);},bell=(d,s)=>Math.exp(-d*d/(2*s*s));
  const WAIST=1.07,HEM=.08,NECK=1.53,AMBER='#ff9d1e';
  // Where each place is on a server, in the figure's own space.
  const PLACE={hair:[0,1.83,.05],neck:[0,1.53,.1],alb:[0,1.27,.18],sleeves:[.24,1.06,.1],cincture:[0,1.05,.2],hem:[0,.16,.24]};
  // Where the hands go, written for the left hand like the poses in mass-people.js.
  const HANDS={easy:[[.29,.95,.07],[.1,-1,.12],[-1,0,.15],.3],prayer:[[.028,1.2,.2],[-.05,.8,.6],[-1,0,0],.05],
    cord:[[.3,1.57,.27],[.05,.5,.85],[-1,0,0],1.1],sleeve:[[.34,1.06,.16],[.1,-.9,.45],[-1,0,.15],.3]};

  // ---------- tubes that bend: the cincture and the locks of hair ----------
  function tubes(S,parent,count,points,sides,material,shades){
    const g=S.own(new THREE.BufferGeometry()),n=count*points*sides,at=new Float32Array(n*3),nor=new Float32Array(n*3),uv=new Float32Array(n*2),index=[];
    for(let c=0;c<count;c++)for(let i=0;i<points-1;i++)for(let k=0;k<sides;k++){
      const o=(c*points+i)*sides,a=o+k,b=o+(k+1)%sides;index.push(a,b,a+sides,b,b+sides,a+sides);
    }
    for(let c=0;c<count;c++)for(let i=0;i<points;i++)for(let k=0;k<sides;k++){const o=((c*points+i)*sides+k)*2;uv[o]=k/sides;uv[o+1]=i/points;}
    g.setAttribute('position',new THREE.BufferAttribute(at,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    if(shades){const c=new Float32Array(n*3);for(let i=0;i<n;i++)c.fill(shades[Math.floor(i/points/sides)],i*3,i*3+3);g.setAttribute('color',new THREE.BufferAttribute(c,3));}
    g.setIndex(index);
    const mesh=new THREE.Mesh(g,material);mesh.frustumCulled=false;mesh.castShadow=true;parent.add(mesh);
    const t=S.V(),x=S.V(),y=S.V(),last=S.V();
    return {mesh,set(c,line,radius){
      last.set(0,0,1);
      for(let i=0;i<points;i++){
        const p=line[i],q=line[Math.min(points-1,i+1)],o=line[Math.max(0,i-1)];
        t.set(q[0]-o[0],q[1]-o[1],q[2]-o[2]);if(t.lengthSq()<1e-12)t.set(0,-1,0);t.normalize();
        x.copy(last).addScaledVector(t,-last.dot(t));if(x.lengthSq()<1e-6)x.set(1,0,0).addScaledVector(t,-t.x);
        x.normalize();last.copy(x);y.crossVectors(t,x);
        const r=radius(i/(points-1));
        for(let k=0;k<sides;k++){
          const a=TAU*k/sides,u=Math.cos(a),v=Math.sin(a),j=((c*points+i)*sides+k)*3;
          for(const [e,axis] of [[0,'x'],[1,'y'],[2,'z']]){nor[j+e]=x[axis]*u+y[axis]*v;at[j+e]=p[e]+nor[j+e]*r;}
        }
      }
    },done(){g.attributes.position.needsUpdate=g.attributes.normal.needsUpdate=true;}};
  }

  // ---------- one server: the figure with an alb, a cincture and hair that can be put right ----------
  function makeServer(S,data,x,seed,dye){
    const scale=data.size,look=PeopleModels.appearance({seed:'dress-'+seed+data.name,vest:'lay',child:true,sex:data.sex});
    if(data.long)look.hair.style='short';
    else if(!['short','sidePart','buzz','curly','pixie','afro'].includes(look.hair.style))look.hair.style='pixie';
    const robed={...look,vest:'alb',outfit:{kind:'alb',main:'#f7f5ee',second:'#2a2a2e',shoes:look.outfit.shoes}};
    const p=S.person({app:robed,x,scale});p.figure.cincture.visible=false;
    // Underneath: the same person in everyday clothes, seen while the alb is not on and where a sleeve is pushed up.
    const lay=data.faults.includes('alb')||data.faults.includes('sleeve')?S.person({app:look,x,scale}):null;
    // Of a pushed-up sleeve only the lower arm shows.
    if(lay&&!data.faults.includes('alb'))for(const mesh of lay.figure.meshes){
      const part=mesh.userData.peoplePart,a=part.geometry?.attributes.position;if(part.region!=='limbs'||!a)continue;
      // The arms are the pieces that reach up to the shoulder; the legs stay under the alb.
      const top=Float32Array.from({length:a.count},(_,i)=>a.getY(i)),index=part.geometry.index.array;
      for(let more=true;more;){more=false;for(let t=0;t<index.length;t+=3){const h=Math.max(top[index[t]],top[index[t+1]],top[index[t+2]]);for(let e=0;e<3;e++)if(top[index[t+e]]<h){top[index[t+e]]=h;more=true;}}}
      for(let i=0;i<a.count;i++)if(top[i]<1.3||a.getY(i)>1.17||a.getY(i)<.7||Math.sign(a.getX(i))!==data.arm||Math.abs(a.getX(i))<.1)a.setXYZ(i,data.arm*lay.figure._rig.sx,1.17,0);
    }
    const body=S.group(p.root),faults=data.faults.slice();
    const m={put:faults.includes('alb')?-1:1,twist:faults.includes('twist')?data.start.twist:0,long:faults.includes('long')?data.start.long:1,
      neck:faults.includes('neck')?0:1,sleeve:faults.includes('sleeve')?0:1,gather:faults.includes('hair')?0:1,band:faults.includes('hair')?0:1,
      off:0,fold:1,at:1,round:1,thread:1,snug:.96,side:.62,cord:0,height:0,drop:1};
    if(faults.includes('tie'))Object.assign(m,{off:data.start.middle,fold:0,at:0,round:0,thread:0,snug:.3,side:0,height:data.start.height,drop:0});
    if(faults.includes('loose'))m.snug=data.start.snug;
    if(faults.includes('height'))m.height=data.start.height;
    if(faults.includes('side'))m.side=data.start.side;
    const me={data,p,lay,m,faults,name:data.name,x,scale,checked:false,hands:{'1':'easy','-1':'easy'},turn:0};

    // ---- the alb: the cloth of the figure, moved point by point ----
    const cloth=[];
    for(const mesh of p.figure.meshes){
      const part=mesh.userData.peoplePart;if(part.layer!=='base'||part.region==='head'||!part.geometry)continue;
      const a=part.geometry.attributes.position;
      const from=a.array.slice(),mine=new Set(part.main);
      // The lining behind the hem stays well inside the cloth.
      part.main.forEach((i,n)=>{if(part.region==='body'&&part.shade[n]<.6&&from[i*3+1]<.3){const l=Math.hypot(from[i*3],from[i*3+2]),k=(l-.035)/l;from[i*3]*=k;from[i*3+2]*=k;}});
      cloth.push({limb:part.region==='limbs',a,from,index:part.geometry.index.array,main:part.main,skin:Array.from({length:a.count},(_,i)=>i).filter(i=>!mine.has(i))});
    }
    // How far out the alb is at each angle and height, measured once.
    const ANGLES=36,LEVELS=13,far=new Float32Array(ANGLES*LEVELS),levelY=i=>.06+i*.12;
    {
      const best=far;
      for(const c of cloth){
        if(c.limb)continue;
        const ring=Array.from({length:ANGLES},()=>[]);
        for(const i of c.main){
          const px=c.from[i*3],py=c.from[i*3+1],pz=c.from[i*3+2],r=Math.hypot(px,pz);if(r<.02)continue;
          const a=(Math.atan2(px,pz)/TAU*ANGLES+ANGLES)%ANGLES;
          for(const d of [-1,0,1,2]){const k=(Math.floor(a)+d+ANGLES)%ANGLES;ring[k].push([py,r]);}
        }
        ring.forEach((list,k)=>{for(let l=0;l<LEVELS;l++){
          // The widest point nearby; with none at this height, the nearest above and below.
          const y=levelY(l);let r=0,up=null,down=null;
          for(const q of list){const d=q[0]-y;if(Math.abs(d)<.035)r=Math.max(r,q[1]);if(d>=0&&(!up||q[0]<up[0]||q[0]===up[0]&&q[1]>up[1]))up=q;if(d<=0&&(!down||q[0]>down[0]||q[0]===down[0]&&q[1]>down[1]))down=q;}
          if(!r&&up&&down)r=mix(down[1],up[1],(y-down[0])/((up[0]-down[0])||1));
          best[k*LEVELS+l]=Math.max(best[k*LEVELS+l],r||up?.[1]||down?.[1]||.15);
        }});
      }
    }
    // Round the waist it is measured finely, on the cloth itself, because the cincture and the folds lie there.
    const AROUND=112,ROWS=48,LOW=.8,HIGH=1.35,closeBy=new Float32Array(AROUND*ROWS);
    for(const c of cloth){
      if(c.limb)continue;
      const mine=new Set(c.main),index=c.index,at=c.from;
      for(let t=0;t<index.length;t+=3){
        const v=[index[t],index[t+1],index[t+2]];if(!v.every(i=>mine.has(i)))continue;
        const p=v.map(i=>[at[i*3],at[i*3+1],at[i*3+2]]);
        const y0=Math.min(...p.map(q=>q[1])),y1=Math.max(...p.map(q=>q[1]));
        for(let j=Math.max(0,Math.ceil((y0-LOW)/(HIGH-LOW)*(ROWS-1)));j<ROWS;j++){
          const y=LOW+(HIGH-LOW)*j/(ROWS-1);if(y>y1)break;
          // Where this height cuts the triangle: a short line, seen from the middle of the body.
          const ends=[];for(let e=0;e<3;e++){const a=p[e],b=p[(e+1)%3];if((a[1]-y)*(b[1]-y)>0||a[1]===b[1])continue;const f=(y-a[1])/(b[1]-a[1]);ends.push([mix(a[0],b[0],f),mix(a[2],b[2],f)]);}
          if(ends.length<2)continue;
          const [a,b]=[ends[0],ends[ends.length-1]],from=Math.atan2(a[0],a[1]);let turn=Math.atan2(b[0],b[1])-from;turn-=TAU*Math.round(turn/TAU);
          const lo=Math.min(from,from+turn),hi=Math.max(from,from+turn);
          for(let i=Math.ceil(lo/TAU*AROUND);i<=hi/TAU*AROUND;i++){
            const w=i/AROUND*TAU,dx=Math.sin(w),dz=Math.cos(w),ex=b[0]-a[0],ez=b[1]-a[1],det=dx*ez-dz*ex;if(Math.abs(det)<1e-9)continue;
            const l=(a[0]*ez-a[1]*ex)/det,o=j*AROUND+(i%AROUND+AROUND)%AROUND;if(l>closeBy[o])closeBy[o]=l;
          }
        }
      }
    }
    for(let pass=0;pass<3;pass++){
      const old=closeBy.slice(),q=(i,j)=>old[clamp(j,0,ROWS-1)*AROUND+(i+AROUND)%AROUND];
      for(let j=0;j<ROWS;j++)for(let i=0;i<AROUND;i++){
        let sum=0,n=0;for(const [di,dj,w] of [[0,0,2],[1,0,1],[-1,0,1],[2,0,.6],[-2,0,.6],[0,1,1],[0,-1,1]]){const l=q(i+di,j+dj);if(l>.03){sum+=l*w;n+=w;}}
        if(n)closeBy[j*AROUND+i]=sum/n;
      }
    }
    const cut=(a,y)=>{
      const k=smooth((y-LOW)/.05)*smooth((HIGH-y)/.05);if(k<=0)return roughly(a,y);
      const u=((a/TAU*AROUND)%AROUND+AROUND)%AROUND,i=Math.floor(u),f=u-i,v=clamp((y-LOW)/(HIGH-LOW)*(ROWS-1),0,ROWS-1.001),j=Math.floor(v),q=(n,o)=>closeBy[o*AROUND+n%AROUND];
      const l=mix(mix(q(i,j),q(i+1,j),f),mix(q(i,j+1),q(i+1,j+1),f),v-j);return k>=1?l:mix(roughly(a,y),l,k);
    };
    const roughly=(a,y)=>{
      const u=((a/TAU*ANGLES)%ANGLES+ANGLES)%ANGLES,i=Math.floor(u),f=u-i,v=clamp((y-.06)/.12,0,LEVELS-1.001),l=Math.floor(v),g=v-l,q=(n,o)=>far[(n%ANGLES)*LEVELS+o];
      return mix(mix(q(i,l),q(i+1,l),f),mix(q(i,l+1),q(i+1,l+1),f),g);
    };
    // Without the cincture the alb hangs straight. The cincture draws it in where it lies, with some cloth falling over
    // it. Too tight, it cuts in: the cloth is squeezed into sharp folds and swells above and below.
    const tied=()=>smooth(m.round*4-3)*(.35+.65*Math.min(1,m.snug)),squeeze=()=>clamp((m.snug-1)/.27,0,1)*smooth(m.round*4-3);
    const wideAt=(y,a)=>{
      const g=tied(),p=squeeze(),d=y-practiceDressLevel(m,WAIST,a);
      return .045*(1-g)*bell(y-WAIST+.03,.15)-(.006*g+.036*p)*bell(d,.03+.012*p)+.012*g*bell(d-.055,.035)
        +.019*p*(bell(d-.08,.034)+bell(d+.085,.04))
        +(.0022*g+.0125*p)*Math.cos(13*a+1.3*Math.sin(2*a))*bell(d,.055+.04*p)*(1-.8*bell(d,.012))
        +(g>.4&&m.long>0?.02*Math.min(1.4,m.long)*bell(d-.065,.04)*(.8+.2*Math.sin(a*7)):0);
    };
    const robeAt=(a,y)=>cut(a,y)+wideAt(y,a);
    const sx=p.figure._rig.sx,spare=[0,0,0];let sunk=0;
    function warp(px,py,pz,limb){
      let x1=px,y1=py,z1=pz;
      if(limb){
        const s=px<0?-1:1,push=s===data.arm?1-m.sleeve:0,d=1.465-py;
        if(d>0){
          y1=1.465-d*(1-.47*push);
          const k=1+push*smooth(d/.3)*(.1+.12*Math.sin(d*75));x1=s*sx+(px-s*sx)*k;z1=pz*k;
        }
      }else{
        const a=Math.atan2(px,pz),r=Math.hypot(px,pz);let q=r;
        q+=wideAt(py,a)*(r>.03?1:0);
        if(py<1){
          const long=(1-m.long)*.085+(Math.min(0,1-m.long))*.06,k=(1-py)/(1-HEM);
          y1=py-long*k+.05*Math.sin(a)*m.twist*k;q+=Math.max(0,long)*k*(.1+.25*Math.sin(a*9));y1=Math.max(.012,y1);
        }
        q-=sunk*smooth((py-LOW)/.06)*smooth((HIGH-py)/.06);x1=Math.sin(a)*q;z1=Math.cos(a)*q;
      }
      if(m.put<.9999){
        // From the stand (-1) over the head (0) down to the feet (1).
        const D=Math.max(0,m.put),over=smooth(D/.42),fall=smooth((D-.36)/.64),widen=1-smooth((D-.3)/.3);
        let hx,hy,hz;const top=mix(2.1,NECK,over);
        if(limb){
          const s=px<0?-1:1,len=mix(.1,1,smooth((D-.42)/.5)),thin=mix(.25,1,smooth((D-.34)/.3));
          hx=s*mix(.09,sx,smooth((D-.3)/.3))+(x1-s*sx)*thin;hy=top-(NECK-1.465)-(1.465-y1)*len;hz=z1*thin;
        }else{
          const a=Math.atan2(x1,z1),q=Math.hypot(x1,z1),tall=mix(.3,1.45,fall),e=(NECK-y1)/1.45;
          const bunch=.135+.012*Math.sin(e*40)+.01*Math.sin(a*6+e*9),r=mix(q,Math.max(Math.min(q,.17),bunch),widen);
          const low=1-fall,s=r+low*(1-widen)*.012*Math.sin(e*34);
          hx=Math.sin(a)*s;hz=Math.cos(a)*s-.01*widen;hy=top-e*tall;
        }
        if(m.put<0){
          const k=smooth(m.put+1),lift=Math.sin(Math.PI*k)*.18;
          x1=mix(x1*.9+STAND[0],hx,k);y1=mix(y1+STAND[1],hy,k)+lift;z1=mix(z1*.45+STAND[2],hz,k);
        }else{x1=hx;y1=hy;z1=hz;}
      }
      spare[0]=x1;spare[1]=y1;spare[2]=z1;return spare;
    }
    // Round the waist the cloth is woven finer, so that its folds can be seen. The figure's own cloth lies just under it.
    const fine=S.own(new THREE.BufferGeometry()),fineAt=new Float32Array((AROUND+1)*ROWS*3);
    {
      const index=[];
      for(let j=0;j<ROWS-1;j++)for(let i=0;i<AROUND;i++){const o=j*(AROUND+1)+i;index.push(o,o+1,o+AROUND+1,o+1,o+AROUND+2,o+AROUND+1);}
      fine.setAttribute('position',new THREE.BufferAttribute(fineAt,3));fine.setIndex(index);
    }
    const fineMesh=new THREE.Mesh(fine,S.ownMat({color:'#f7f5ee',roughness:.85,side:THREE.DoubleSide},false));
    fineMesh.frustumCulled=false;fineMesh.castShadow=fineMesh.receiveShadow=true;body.add(fineMesh);
    function drawFine(){
      let o=0;
      for(let j=0;j<ROWS;j++){
        const y=mix(LOW,HIGH,j/(ROWS-1)),edge=.0015;
        for(let i=0;i<=AROUND;i++){const a=i%AROUND/AROUND*TAU,l=closeBy[j*AROUND+i%AROUND]+edge,q=warp(Math.sin(a)*l,y,Math.cos(a)*l,false);fineAt[o++]=q[0];fineAt[o++]=q[1];fineAt[o++]=q[2];}
      }
      fine.attributes.position.needsUpdate=true;fine.computeVertexNormals();
      const n=fine.attributes.normal;
      for(let j=0;j<ROWS;j++){const a=j*(AROUND+1),b=a+AROUND,x=n.getX(a)+n.getX(b),y=n.getY(a)+n.getY(b),z=n.getZ(a)+n.getZ(b),l=Math.hypot(x,y,z)||1;n.setXYZ(a,x/l,y/l,z/l);n.setXYZ(b,x/l,y/l,z/l);}
      // Its edges slip just under the cloth above and below.
      for(let i=0;i<=AROUND;i++)for(const j of [0,1,ROWS-2,ROWS-1]){const o=j*(AROUND+1)+i,d=j%(ROWS-1)?.0015:.004;fineAt[o*3]-=n.getX(o)*d;fineAt[o*3+2]-=n.getZ(o)*d;}
    }
    // The middle seam of the alb with a small cross on the chest: they show whether it sits straight.
    const seamRows=70,seam=S.own(new THREE.BufferGeometry()),seamAt=new Float32Array(seamRows*2*3),seamIndex=[];
    for(let i=0;i<seamRows-1;i++){const a=i*2;seamIndex.push(a,a+2,a+1,a+1,a+2,a+3);}
    seam.setAttribute('position',new THREE.BufferAttribute(seamAt,3));seam.setIndex(seamIndex);
    const seamMesh=new THREE.Mesh(seam,S.ownMat({color:'#b9a67e',side:THREE.DoubleSide}));seamMesh.frustumCulled=false;body.add(seamMesh);
    const badge=S.group(body);S.box(badge,.014,.07,.006,S.mat('#b3862c','matt'));S.box(badge,.046,.014,.006,S.mat('#b3862c','matt'),0,.012,0);
    function drawSeam(){
      const on=(a,y)=>{const r=cut(a,y);return warp(Math.sin(a)*r,y,Math.cos(a)*r,false);};
      for(let i=0;i<seamRows;i++){
        const y=mix(1.475,HEM+.01,i/(seamRows-1));
        for(const k of [0,1]){
          const a=m.twist+(k-.5)*.034/Math.max(.09,cut(m.twist,y))*.3,q=on(a,y),l=1+(y>1.36?.013:.006)/Math.max(.05,Math.hypot(q[0],q[2])),o=(i*2+k)*3;
          const away=m.put<0?1:l;seamAt[o]=q[0]*away;seamAt[o+1]=q[1];seamAt[o+2]=q[2]*away+(m.put<0?.006:0);
        }
      }
      seam.attributes.position.needsUpdate=true;
      const q=on(m.twist,1.33);badge.position.set(q[0]+Math.sin(m.twist)*.008,q[1],q[2]+Math.cos(m.twist)*.008);badge.rotation.set(-.08,m.twist,0);
    }
    // The collar of the everyday clothes.
    const colour=look.outfit.main==='#f0f0f0'?'#3a7ac8':look.outfit.main,shirt=S.group(body),collar=[];
    {
      const cm=S.mat(colour,'cloth');
      for(const s of [-1,1]){
        const g=S.own(new THREE.BufferGeometry()),pts=[],index=[],n=12;
        for(let i=0;i<=n;i++){const a=s*mix(.12,Math.PI,i/n),front=1-smooth(i/n*2.4);
          pts.push(Math.sin(a)*.071,1.575-front*.012,Math.cos(a)*.064-.004, Math.sin(a)*(.098+.012*front),1.528-front*.052,Math.cos(a)*(.088+.02*front)-.004);
          if(i<n){const o=i*2;index.push(o,o+1,o+2,o+1,o+3,o+2);}}
        g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));g.setIndex(index);g.computeVertexNormals();
        const piece=new THREE.Mesh(g,cm);piece.castShadow=true;shirt.add(piece);collar.push(piece);
      }
    }
    function drawCloth(){
      const on=m.put>=.9999;sunk=on?.02:0;
      for(const c of cloth){
        for(const i of c.main){const q=warp(c.from[i*3],c.from[i*3+1],c.from[i*3+2],c.limb);c.a.array[i*3]=q[0];c.a.array[i*3+1]=q[1];c.a.array[i*3+2]=q[2];}
        // Until the alb is on, neck, hands and shoes are those of the figure underneath: these fold away into the cloth.
        if(!on||c.away!==!on)for(const i of c.skin){
          let q=c.from,o=i*3;
          if(!on){o=0;const x=q[i*3],y=q[i*3+1];q=!c.limb?warp(x*.8,1.5,q[i*3+2]*.8,false):Math.abs(x)>sx-.06&&y>.7?warp(Math.sign(x)*sx,.95,0,true):[0,-9,0];}
          for(let e=0;e<3;e++)c.a.array[i*3+e]=q[o+e];
        }
        c.away=!on;
        c.a.needsUpdate=true;
      }
      p.figure.head.visible=on;
      if(lay){lay.figure.head.visible=!on;lay.figure.body.visible=!on;lay.figure.limbs.visible=!on||m.sleeve<.999;}
      sunk=0;fineMesh.visible=on;if(on)drawFine();
      drawSeam();
      const t=smooth(m.neck);shirt.visible=on&&t<.995;shirt.position.y=-.075*t;shirt.scale.set(1-.3*t,1,1-.3*t);
    }

    // ---- the cincture ----
    const cordCloth=S.picture(32,512,(g,w,h)=>{
      g.fillStyle='#ffffff';g.fillRect(0,0,w,h);g.strokeStyle='#858585';g.lineWidth=2.2;
      for(let y=-w;y<h+w;y+=8){g.beginPath();g.moveTo(0,y);g.lineTo(w,y+w*.6);g.stroke();}
    });
    cordCloth.wrapS=cordCloth.wrapT=THREE.RepeatWrapping;cordCloth.repeat.set(1,2.2);
    const cordMat=S.ownMat({map:cordCloth,color:dye,roughness:.9},false),POINTS=PRACTICE_DRESS_POINTS,cord=tubes(S,body,2,POINTS,7,cordMat);
    const tassels=[0,1].map(()=>{
      const g=S.group(body),c=S.mat(dye,'cloth');
      S.ball(g,.0145,c,0,0,0);S.tube(g,.009,.02,.07,c,0,-.042,0);S.tube(g,.0115,.0115,.008,S.mat('#d9c48a','matt'),0,-.014,0);return g;
    });
    const down=S.V(0,-1,0),way=S.V();
    let round=0;for(let i=0;i<48;i++)round+=cut(i/48*TAU,WAIST)*TAU/48;
    const shape={y:WAIST,half:round+.95,hold:[-.3,1.69,.33],robe:(a,y)=>robeAt(a,Math.max(.06,y))};
    const holdAt=()=>{const k=smooth(m.cord);return faults.includes('alb')||m.cord<1&&me.stand?[mix(STAND[0],-.3,k),mix(1.72,1.69,k)+.1*Math.sin(Math.PI*k),mix(STAND[2]+.12,.33,k)]:[-.3,1.69,.33];};
    me.stand=faults.includes('alb');
    function drawCord(){
      shape.hold=holdAt();
      practiceDressCord(m,shape).forEach((line,i)=>{
        cord.set(i,line,()=>PRACTICE_DRESS_ROPE);
        const e=line[POINTS-1],b=line[POINTS-13];way.set(e[0]-b[0],e[1]-b[1],e[2]-b[2]);if(way.lengthSq()<1e-10)way.copy(down);
        way.normalize();if(e[1]>.09&&m.thread>=.999)way.lerp(down,.7).normalize();
        tassels[i].position.set(...e);tassels[i].quaternion.setFromUnitVectors(down,way);
      });
      cord.done();me.ends=tassels.map(t=>t.position);
    }

    // ---- long hair ----
    let hair=null;
    if(data.long){
      // The head turns with its bone, so the hair hangs from it too.
      const bone=S.group(p.figure.headBone,0,-1.6,0),n=34,N=18,random=seededRandom(seed+data.name+'hair'),shades=Array.from({length:n},()=>.72+random()*.5);
      const locks=tubes(S,bone,n,N,6,S.ownMat({color:look.hair.colour,vertexColors:true,roughness:.6},false),shades);
      const kin=S.V(),HEAD=[0,1.765,-.012],R=[.092,.122,.112],TIE=[0,1.775,-.136];
      const plan=Array.from({length:n},(_,i)=>{
        const u=(i+.5)/n,a=mix(1.12,TAU-1.12,u),s=a<Math.PI?1:-1,back=1-Math.abs(a-Math.PI)/2.02;
        return {a,s,back,end:1.33+random()*.05+.04*(1-back),wave:random()*TAU,spin:random()*TAU,far:Math.sqrt(random())*.021,late:random()*.25};
      });
      const onHead=(a,v,more)=>{const c=Math.cos(v);return [HEAD[0]+Math.sin(a)*(R[0]+more)*c,HEAD[1]+Math.sin(v)*(R[1]+more),HEAD[2]+Math.cos(a)*(R[2]+more)*c];};
      const loose=(q,s)=>{
        if(s<.42){const v=mix(1.25,-.2,s/.42);return onHead(q.a,v,.002);}
        const k=(s-.42)/.58,y=mix(HEAD[1]-.024,q.end,k),b=onHead(q.a,-.2,.002);
        // It falls over the shoulders and the back.
        const out=smooth((1.6-y)/.14),ax=.115+.045*(1-q.back),az=q.back>.45?-.125:mix(.075,-.1,q.back/.45);
        return [mix(b[0],clamp(Math.sin(q.a)*ax*1.25,-.15,.15),out)+.006*Math.sin(k*8+q.wave),y,mix(b[2]*(1-.12*k),az,out)+.006*Math.cos(k*7+q.wave)];
      };
      const gathered=(q,s)=>{
        if(s<.42){
          const k=s/.42,b=onHead(q.a,mix(1.25,.1,smooth(k)),.003),e=smooth((k-.35)/.65);
          let r=[mix(b[0],TIE[0]+Math.cos(q.spin)*.014,e),mix(b[1],TIE[1]+Math.sin(q.spin)*.014,e),mix(b[2],TIE[2],e)];
          return outside(r);
        }
        const k=(s-.42)/.58,fat=.35+.9*Math.sin(Math.PI*Math.min(1,k*1.15+.08)),y=TIE[1]-.4*k*k-.06*k+.018*Math.sin(Math.PI*Math.min(1,k*3));
        return [TIE[0]+Math.cos(q.spin)*q.far*fat+.004*Math.sin(k*6),y+Math.sin(q.spin)*q.far*fat*.4,TIE[2]-.045*Math.sin(Math.PI*Math.min(1,.12+k*.8))-.004+Math.sin(q.spin)*q.far*fat*.8];
      };
      // Hair passes over the head, never through it.
      function outside(r){
        kin.set((r[0]-HEAD[0])/R[0],(r[1]-HEAD[1])/R[1],(r[2]-HEAD[2])/R[2]);const l=kin.length();
        return l<1.03&&l>.01?r.map((v,i)=>HEAD[i]+(v-HEAD[i])*1.03/l):r;
      }
      const band=S.group(bone),bm=S.mat('#2f5fa8','cloth');const rings=[0,1].map(i=>S.ring(band,.025,.0075,bm,0,0,i*-.013));
      hair={draw(){
        plan.forEach((q,c)=>{
          const k=smooth((m.gather-q.late)/(1-.25)),line=[];
          for(let i=0;i<N;i++){const s=i/(N-1),a=loose(q,s);if(k<=0){line.push(a);continue;}const b=gathered(q,s);line.push(k>=1?b:outside([mix(a[0],b[0],k),mix(a[1],b[1],k),mix(a[2],b[2],k)-.07*Math.sin(Math.PI*k)]));}
          locks.set(c,line,s=>s<.42?.0145:mix(.0145,.0035,Math.pow((s-.42)/.58,1.6))*(1-.12*m.gather));
        });
        locks.done();
        // The band slides up the tail and goes round twice.
        band.visible=m.band>.001;const b=smooth(m.band*1.5),y=mix(TIE[1]-.42,TIE[1]-.004,b);
        band.position.set(0,y,mix(TIE[2]-.04,TIE[2]-.024,b));band.scale.setScalar(mix(1.9,1,b));band.rotation.set(mix(Math.PI/2,.5,b),0,0);
        rings[1].scale.setScalar(mix(1.5,1,smooth(m.band*3-2)));rings[1].visible=m.band>.6;
      }};
    }

    // ---- hands, and what has changed since the last frame ----
    const now={'1':HANDS.easy.map(v=>Array.isArray(v)?v.slice():v),'-1':HANDS.easy.map(v=>Array.isArray(v)?v.slice():v)};
    let moving=true;
    Object.assign(me,{stale:{cloth:true,cord:true,hair:true},
      touch(...what){for(const w of what)me.stale[w]=true;},
      // The place in the scene of a point of the figure.
      point:(q,to=S.V())=>p.root.localToWorld(to.set(...q)),
      update(dt){
        let left=0;const k=1-Math.exp(-dt*5);
        for(const s of [1,-1]){
          const goal=HANDS[me.hands[s]],h=now[s];
          for(let i=0;i<4;i++){if(i===3){h[3]+=(goal[3]-h[3])*k;continue;}for(let e=0;e<3;e++){const d=goal[i][e]-h[i][e];h[i][e]+=d*k;left+=Math.abs(d);}}
        }
        const turn=me.turn-p.root.rotation.y;
        if(Math.abs(turn)>.001){p.root.rotation.y+=turn*(1-Math.exp(-dt*4.5));if(lay)lay.root.rotation.y=p.root.rotation.y;}
        if(left>.002||moving){moving=left>.002;for(const who of [p,lay])if(who){who.plan={hands:now,at:{}};who.dirty=true;}}
        if(me.stale.cloth)drawCloth();
        if(me.stale.cord||me.stale.cloth)drawCord();
        if(me.stale.hair&&hair)hair.draw();
        me.stale={};
      }
    });
    if(faults.includes('tie')&&!faults.includes('alb')){me.hands['-1']='cord';now['-1']=HANDS.cord.map(v=>Array.isArray(v)?v.slice():v);m.cord=1;}
    if(!me.stand)m.cord=1;
    if(faults.includes('sleeve'))me.hands[data.arm]='sleeve';
    return me;
  }
  // Clear colours against white cloth.
  const PRACTICE_DRESS_DYES=['#b3262d','#6a3d8f','#1f7a4a'];
  // The stand beside the last server, where the alb hangs before it is put on.
  const STAND=[.62,.2,-.1];

  // ---------- the steps: which way the finger goes, and what it moves ----------
  // key: what moves; free steps close by themselves, the others have a right measure (PRACTICE_DRESS_MEASURE).
  const STEPS={
    alb:{key:'put',from:0,to:1,dir:[0,1],what:['cloth','cord'],task:'Pull the alb down over the head.',detail:'It goes on over everyday clothes.',move:'Pull it down'},
    neck:{key:'neck',from:0,to:1,dir:[0,1],what:['cloth'],task:'Tuck the everyday collar in.',detail:'Pull it down, under the neck of the alb.',move:'Tuck it in'},
    sleeve:{key:'sleeve',from:0,to:1,dir:[0,1],what:['cloth'],task:'Pull the sleeve down to the wrist.',detail:'',move:'Pull it down'},
    gather:{key:'gather',from:0,to:1,dir:[0,-1],what:['hair'],back:true,task:'Gather the hair at the back.',detail:'Start low and draw it up into one tail.',move:'Gather the hair'},
    band:{key:'band',from:0,to:1,dir:[0,-1],what:['hair'],back:true,task:'Slide the band up, and go round twice.',detail:'',move:'Put the band on'},
    fold:{key:'fold',from:0,to:1,dir:[0,1],what:['cord']},
    round:{key:'round',from:0,to:1,dir:[-1,0],what:['cloth','cord'],slow:true},
    thread:{key:'thread',from:0,to:1,dir:[-1,1],what:['cord'],slow:true},
    middle:{key:'off',dir:[0,1],what:['cord'],span:1},
    twist:{key:'twist',dir:[1,0],what:['cloth','cord'],span:2.6,task:'Turn the alb until it sits straight.',detail:'The middle seam goes straight down from under the chin.'},
    height:{key:'height',dir:[0,-1],what:['cloth','cord'],span:.8},
    snug:{key:'snug',dir:[0,1],what:['cloth','cord'],span:1.5},
    side:{key:'side',dir:[1,0],what:['cord'],span:2.6},
    long:{key:'long',dir:[0,-1],what:['cloth','cord'],span:2.4,task:'Pull some cloth up over the cincture.',detail:'The hem comes up with it, until it is just above the shoes.'}
  };
  for(const s of PRACTICE_DRESS_TIE)Object.assign(STEPS[s.id],{task:s.task,detail:s.detail,move:s.move});

  const dress={
    hints:true,slim:true,
    how:['Tap a server to look closely. Two quick taps look closer at that place, and two more go back.','Swipe left or right to go to the next server.','Drag what is not right with your finger: the alb, the cincture, the hair.','Look at the whole group, until everyone is ready.'],
    note:'The cincture (girdle) is tied with a girth hitch, as servers commonly do. It may be white or coloured. Try it afterwards with a real one. Some parishes tie it at the right side, use another knot, or wear cassock and surplice.',
    start(c){
      const S=c.S,V=S.V,list=practiceDressRound(c.seed,c.rules),marks=[],hints=()=>c.hints!==false;
      const GAP=.66,X=i=>(i-(list.length-1)/2)*GAP-.2;
      // ---------- the sacristy ----------
      const wood=S.mat('#7a5433','wood'),dark=S.mat('#5b3d25','wood');
      PracticeStage.church(S,{wall:-1.9,step:false,windows:false,crucifix:false});
      S.box(S.scene,2.5,2.15,.06,dark,-.55,1.08,-1.84);for(const x of [-1.8,.7])S.box(S.scene,.08,2.2,.5,wood,x,1.1,-1.62);
      for(const y of [.05,2.2])S.box(S.scene,2.62,.09,.54,wood,-.55,y,-1.62);
      S.tube(S.scene,.018,.018,2.44,S.mat('#b9bec4','silver'),-.55,1.98,-1.6,0,0,Math.PI/2);
      // Vestments on the rail, seen from the side.
      ['#2f7a4c','#6a3d8f','#efe6cf','#b3262d','#efe6cf','#2f7a4c','#6a3d8f'].forEach((colour,i)=>{
        const g=S.group(S.scene,-1.5+i*.31,.62,-1.6);S.tube(g,.012,.012,.42,S.mat('#7b7f84','silver'),0,1.08,0);
        S.lathe(g,[[.03,.9],[.1,.86],[.2,.74],[.27,.2],[.28,.05]],S.mat(colour,'cloth')).scale.z=.3;g.rotation.y=1.35;
      });
      S.box(S.scene,.95,.8,.5,wood,1.55,.4,-1.6);S.box(S.scene,1.02,.05,.56,dark,1.55,.82,-1.6);
      const cross=P.altarCross(S);cross.position.set(1.55,.845,-1.6);cross.scale.setScalar(1.25);S.scene.add(cross);
      // A coloured cincture stands out from the white alb. Everyone in the group wears the same.
      const dye=PRACTICE_DRESS_DYES[Math.floor(seededRandom(c.seed+'|dye')()*PRACTICE_DRESS_DYES.length)];
      const servers=list.map((d,i)=>makeServer(S,d,X(i),c.seed,dye));
      const last=servers.find(s=>s.stand);
      {
        // A clothes stand for the alb that is not on yet.
        const g=S.group(S.scene,last.x+STAND[0]*last.scale,0,(STAND[2]-.02)*last.scale);
        S.tube(g,.14,.17,.03,dark,0,.015,0);S.tube(g,.014,.014,1.5,wood,0,.75,-.03);S.tube(g,.01,.01,.24,wood,0,1.46,0,0,0,Math.PI/2);S.ball(g,.025,wood,0,1.52,-.02);
      }
      S.orbit.maxYaw=.7;S.orbit.maxPitch=.16;
      // While one server is dressed, a plain cloth of light hangs behind, so that what is worked on stands out: light
      // behind the hair and the cord in the hand, darker behind the white alb.
      const veilMat=S.ownMat({map:S.picture(64,256,(g,w,h)=>{
        const paint=(x1,y1,x2,y2,stops)=>{const f=g.createLinearGradient(x1,y1,x2,y2);for(const [k,o] of stops)f.addColorStop(k,'rgba(255,255,255,'+o+')');return f;};
        g.fillStyle=paint(0,0,0,h,[[0,0],[.12,1],[.93,1],[1,0]]);g.fillRect(0,0,w,h);
        g.globalCompositeOperation='destination-in';g.fillStyle=paint(0,0,w,0,[[0,0],[.2,1],[.8,1],[1,0]]);g.fillRect(0,0,w,h);
      }),transparent:true,opacity:0,depthWrite:false}),veil=S.part(S.scene,new THREE.PlaneGeometry(3.4,2.7),veilMat,0,1.35,-.5);
      veil.castShadow=veil.receiveShadow=false;veil.visible=false;
      const LIGHT=S.tint('#e4e6e2'),DARK=S.tint('#566472'),MIDDLE=S.tint('#8a97a2');
      function hang(dt){
        const id=step?.id||steps[at],bright=stage==='look'?MIDDLE:['gather','band','middle','fold'].includes(id)?LIGHT:DARK,k=1-Math.exp(-dt*4);
        const goal=me?.9:0;if(me&&veilMat.opacity<.02){veil.position.x=me.x;veilMat.color.copy(bright);}
        if(me)veil.position.x+=(me.x-veil.position.x)*k;veilMat.color.lerp(bright,k);veilMat.opacity+=(goal-veilMat.opacity)*k;veil.visible=veilMat.opacity>.01;
      }

      // ---------- where we are ----------
      let me=null,stage='group',steps=[],at=0,step=null,busy=false,press=null,goal=0,auto=false,tries=0,clock=0,quiet=0,tellTag=null,finished=false,early=false,told=false;
      const total=servers.length,tags=servers.map(s=>{
        const spot=S.spot(V(s.x,2.06*s.scale,0),s.name,()=>open(s),{kind:'place'});return spot;
      });
      const names=l=>l.map(s=>s.name).join(', ').replace(/, ([^,]*)$/,' and $1');
      const ready=s=>!s.faults.length;
      const progress=()=>c.progress(servers.filter(s=>s.checked&&ready(s)).length,total);

      // ---------- the group ----------
      function group(ms=900){
        stage='group';me=null;step=null;press=null;busy=false;dropTag();c.say('');
        S.view({at:[.02,.93,0],dir:[0,.1,1],w:list.length*GAP+.62,h:2.1,d:.45},ms);
        servers.forEach((s,i)=>{s.turn=0;tags[i].mark('off',false);tags[i].mark('right',s.checked&&ready(s));tags[i].say(s.name+(s.checked&&ready(s)?' \u2713':''));});
        const left=servers.filter(s=>!s.checked).length;
        c.task(left===total?'Mass begins soon. Is every server ready?':left?'Who is next?':'Is everyone ready?','Tap a server to look closely.');
        c.dock([{text:'Everyone is ready',kind:left?'':'primary',act:everyone}]);progress();
      }
      function everyone(){
        if(stage!=='group'||finished)return;
        const wait=servers.filter(s=>!ready(s)),unseen=servers.filter(s=>!s.checked);
        if(wait.length){
          c.cue('bad');early=true;
          c.say('Not yet. '+(hints()?names(wait)+(wait.length===1?' still needs':' still need')+' your help.':wait.length===1?'One server still needs your help.':wait.length+' servers still need your help.'),'bad');return;
        }
        if(unseen.length){c.say('Look at '+names(unseen)+' too before you say so.','hint');return;}
        finale();
      }
      function finale(){
        finished=true;stage='end';marks.push({correct:!early,text:'Say that everyone is ready only when you have looked at everyone.'});for(const t of tags)t.mark('off');c.progress(total,total);c.cue('ok');
        servers.forEach((s,i)=>{s.hands={'1':'prayer','-1':'prayer'};c.later(250+i*160,()=>S.burst(V(s.x,1.9*s.scale,.2),'#ffe27a',10));});
        c.task('Everyone is ready to serve.','');c.say('Well done. Neat vesture helps everyone to pray.','ok');
        S.view({at:[-.2,.9,0],dir:[0,.08,1],w:list.length*GAP+.1,h:2,d:.4},1300);
        c.later(1500,()=>c.next(()=>c.finish(practiceDressResult(marks)),'Finish'));
      }

      // ---------- one server ----------
      function open(s){
        if(stage!=='group'||finished)return;
        c.say('');for(const t of tags)t.mark('off');turnTo(s);
        if(!told){told=true;c.say('Tap twice to zoom in. Swipe to go to the next server.','hint');}
      }
      function turnTo(s){me=s;s.wrong=s.wrong||0;inspect();}
      // A swipe brings the next server in that direction; at the end of the row the picture springs back.
      function swipe(by){
        const next=servers[servers.indexOf(me)+by];if(!next){lookAt(350);return;}
        c.say('');c.cue('tick');turnTo(next);lookAt(520);
      }
      function lookAt(ms=900,aside=0){
        const k=me.scale;S.view({at:[me.x+aside+(me.faults.includes('alb')?.2:0),.97*k,0],dir:[0,.06,1],w:(me.faults.includes('alb')?1.15:.8)*k,h:2.02*k,d:.3},ms);
      }
      function inspect(){
        stage='look';step=null;busy=false;press=null;dropTag();me.turn=0;lookAt();
        const n=me.faults.length;
        c.task(me.name,!n&&me.fixed?'Look once more from top to bottom.':hints()?n?(n===1?'One thing':['','','Two','Three','Four'][n]+' things')+' to put right.':'Look from top to bottom.':'What needs to be put right?',{line:true});
        const here=new Set(hints()?me.faults.filter(f=>practiceDressAt(me.faults,PRACTICE_DRESS_FAULTS[f].place).fault===f).map(f=>PRACTICE_DRESS_FAULTS[f].place):[]);
        c.dock([...PRACTICE_DRESS_PLACES.map(([id,name])=>({text:name,kind:here.has(id)?'chosen':'',act:()=>touch(id)})),
          {text:me.name+' is ready',kind:'wide'+(hints()&&n?'':' primary'),act:done}],{columns:'row'});
      }
      // Returns true when there is something to do there.
      function touch(place){
        if(stage!=='look')return false;
        const r=practiceDressAt(me.faults,place);
        if(r.wait){c.say(r.wait,'hint');return false;}
        if(!r.fault){
          me.wrong++;const [,name,word]=PRACTICE_DRESS_PLACES.find(p=>p[0]===place);
          c.cue('tick');c.say(place==='cincture'?'The cincture is well tied.':place==='sleeves'?'The sleeves are even.':'The '+name.toLowerCase()+' is '+word+'.','ok');return false;
        }
        me.fault=r.fault;steps=PRACTICE_DRESS_FAULTS[r.fault].steps;at=0;me.fixed=true;c.say('');begin();return true;
      }
      function done(){
        if(stage!=='look')return;
        if(!ready(me)){
          me.asked=true;c.cue('bad');
          c.say('Look again. '+(hints()?PRACTICE_DRESS_FAULTS[me.faults[0]].name+'.':'Something is not quite right yet.'),'bad');return;
        }
        if(!me.checked){me.checked=true;marks.push({correct:!me.asked&&me.wrong<3,text:me.asked?'Look from top to bottom before you say that someone is ready.':'Look first, and leave alone what is already right.'});}
        c.cue('ok');me.hands={'1':'easy','-1':'easy'};group();
      }

      // ---------- step by step ----------
      function view(ms=950){
        const k=me.scale,x=me.x,s=steps[at],up=me.m.height,v=(y,w,h,dx=0,dir=[0,.12,1])=>S.view({at:[x+dx*k,y*k,0],dir,w:w*k,h:h*k,d:.2},ms);
        if(s==='alb')return v(1.12,1.15,2.35,.15,[0,.05,1]);
        if(s==='neck')return v(1.52,.5,.62);
        if(s==='sleeve')return v(1.12,.75,.95,me.data.arm*.12);
        if(s==='gather'||s==='band')return v(1.62,.55,.8);
        if(s==='middle')return v(.84,.75,1.8,-.14,[-.12,.05,1]);
        if(s==='fold')return v(1.7,.3,.42,-.29,[.1,.12,1]);
        if(s==='round')return v(1.0+up*.5,.75,1.15,0,[.15,.28,1]);
        if(s==='thread')return v(1.05+up,.34,.5,.05,[.12,.75,1]);
        if(s==='height')return v(1.02,.7,1,0,[.1,.12,1]);
        if(s==='snug')return v(.99,.5,.66,0,[.12,.2,1]);
        if(s==='side')return v(.9,.6,.95,.04,[.25,.16,1]);
        if(s==='long')return v(.62,.8,1.35,0,[.1,.12,1]);
        return v(.97,.8,2.02);
      }
      function begin(){
        const id=steps[at];step=null;press=null;auto=false;goal=0;tries=0;quiet=0;busy=true;stage='step';dropTag();c.dock([]);
        const d=STEPS[id];me.turn=d.back?Math.PI-.3:0;view();
        const tie=me.fault==='tie';
        me.hands={'1':'easy','-1':tie&&at<2?'cord':'easy'};
        const go=()=>{busy=false;if(tie&&at&&!hints())ask();else tell();};
        // What has to come first moves there by itself.
        const lead=(key,from,to,ms,what,after=go)=>S.tween(ms,k=>{me.m[key]=mix(from,to,smooth(k));me.touch(...what);},after);
        if(id==='alb')lead('put',-1,0,1500,['cloth','cord']);
        else if(id==='middle'&&me.m.cord<1)lead('cord',0,1,1100,['cord']);
        else if(id==='snug'&&tie)lead('drop',0,1,1000,['cloth','cord'],()=>{if(hints())c.say('Loose, it slides down.','hint');go();});
        else if(id==='round')lead('at',0,1,1100,['cord']);
        else go();
      }
      function ask(){
        const id=steps[at];let miss=false;stage='ask';
        c.task('What comes next?','Look at the cord and choose.');
        c.dock(practiceDressChoices(id,c.seed+me.name).map(o=>({text:STEPS[o].move,act:b=>{
          if(stage!=='ask')return;
          if(o!==id){miss=true;b.disabled=true;b.classList.add('wrong');c.cue('bad');c.say('Not yet.','bad');return;}
          marks.push({correct:!miss,text:'After \u201C'+STEPS[steps[at-1]].move.toLowerCase()+'\u201D comes \u201C'+STEPS[id].move.toLowerCase()+'\u201D.'});
          c.cue('tick');c.say('');stage='step';tell();
        }})),{columns:1});
      }
      function tell(){
        const id=steps[at];step={id,...STEPS[id]};const measured=!step.to;goal=measured?me.m[step.key]:0;if(measured)step.first=practiceDressJudge(id,goal).at;
        c.task(step.task,hints()?step.detail:'');
        if(measured){
          if(hints()){tellTag=S.spot(V(),'',null,{kind:'tag',alone:true});show();}
          const signs=step.dir[0]?['\u25C0','\u25B6','to the left','to the right']:['\u25B2','\u25BC','up','down'],by=step.dir[0]||step.dir[1];
          const move=k=>{if(!busy&&step){const m=PRACTICE_DRESS_MEASURE[id];goal=clamp(goal+k*(m.right[1]-m.right[0])*.55,...m.range);quiet=0;}};
          c.dock([{text:signs[0],aria:'Move it '+signs[2],act:()=>move(-by)},{text:'Leave it so',kind:'primary',act:()=>judge(true)},{text:signs[1],aria:'Move it '+signs[3],act:()=>move(by)}],{columns:3});
        }else c.dock([{text:step.move,act:()=>{if(!busy&&!press&&step){auto=true;c.say('');rustle();}}}]);
      }
      const rustle=()=>{if(typeof GameAudio!=='undefined')try{GameAudio.cloth();}catch{}};
      function dropTag(){if(tellTag)tellTag.remove();tellTag=null;}
      // While hints are on, a small word beside the thing says how it is.
      const TAG={middle:()=>[-.3,.95,.36],twist:()=>[.27,1.56,.1],height:()=>[-.13,1.24,.2],snug:()=>[-.12,1.21,.2],side:()=>[-.05,1.21,.22],long:()=>[0,.32,.36]};
      function show(){
        if(!tellTag||!step)return;
        const j=practiceDressJudge(step.id,me.m[step.key]);
        if(tellTag.word!==j.word){tellTag.word=j.word;tellTag.say(j.word);tellTag.mark('right',j.right);}
        me.point(TAG[step.id](),tellTag.target);
      }
      // Several small pulls are fine: only going too far, or leaving it while it is not right, counts as a miss.
      function judge(leave){
        if(busy||!step||step.to)return;
        const j=practiceDressJudge(step.id,goal);
        if(!j.right){if(leave||j.at!==step.first)tries++;c.cue('tick');c.say(j.said,'hint');return;}
        close(j.said);
      }
      function close(said){
        const f=PRACTICE_DRESS_FAULTS[me.fault],id=step.id;busy=true;press=null;c.dock([]);
        if(!step.to)marks.push({correct:tries<2,text:PRACTICE_DRESS_TIE.find(s=>s.id===id)?.task||step.task});
        c.cue('ok');at++;
        const over=at>=steps.length;
        if(over){me.faults.splice(me.faults.indexOf(me.fault),1);c.say((said&&said!==f.why?said+' ':'')+f.why+cite(f.ref),'ok');}
        else if(said)c.say(said,'ok');
        c.later(over?2100:said?1100:450,()=>{step=null;if(!over){c.say('');begin();}else{me.hands={'1':'easy','-1':'easy'};inspect();}});
      }

      // ---------- the finger that shows the way, and the rings round what is not right ----------
      const ringMat=S.ownMat({color:AMBER,transparent:true,opacity:0,depthTest:false,side:THREE.DoubleSide}),rings=Object.keys(PLACE).map(id=>{
        const r=S.part(S.scene,new THREE.RingGeometry(.086,.102,36),ringMat,0,0,0);r.renderOrder=18;r.visible=false;return {id,r};
      });
      const finger=S.group(),tip=S.ownMat({color:'#ffffff',transparent:true,opacity:0,depthTest:false}),rim=S.ownMat({color:'#1e569c',transparent:true,opacity:0,depthTest:false});
      const disc=S.part(finger,new THREE.CircleGeometry(.03,26),tip),edge=S.part(finger,new THREE.RingGeometry(.03,.041,30),rim);disc.renderOrder=20;edge.renderOrder=21;
      const WAY={alb:[[.12,2],[.12,1.2]],neck:[[.03,1.58],[.03,1.44]],sleeve:[0,0],gather:[[.1,1.38],[.02,1.72]],band:[[.06,1.4],[.06,1.75]],middle:0,twist:0,
        fold:[[-.26,1.88],[-.26,1.66]],round:[[.18,1.0],[-.24,1.0]],thread:[[.15,1.1],[.03,.92]],height:0,snug:[[.05,.95],[.05,.8]],side:0,long:[[.06,1.02],[.06,1.18]]};
      const spare=V(),cordAt=()=>me.m.cord<.5?[STAND[0],1.72,STAND[2]+.12]:[-.3,1.69,.33];
      function guide(dt){
        ringMat.opacity=.55+.4*Math.sin(clock*4);
        for(const {id,r} of rings){
          const f=stage==='look'&&hints()&&!busy?practiceDressAt(me.faults,id).fault:null;r.visible=!!f;
          if(!f)continue;
          const q=PLACE[id].slice();if(id==='sleeves')q[0]*=me.data.arm;if(f==='alb'){q[0]=STAND[0];q[1]+=STAND[1];}if(f==='tie'){const [a,b,z]=cordAt();q[0]=a;q[1]=b-.09;q[2]=z+.03;}
          me.point(q,r.position);r.quaternion.copy(S.cam.quaternion);r.scale.setScalar(me.scale*(1+.06*Math.sin(clock*4)));
        }
        quiet=stage==='step'&&step&&!busy&&!press&&!auto&&hints()&&Math.abs(goal-(step.to?0:me.m[step.key]))<.01?quiet+dt:0;
        const k=(quiet-.5)/1.5%1.35,on=quiet>.5&&k<1?Math.sin(Math.PI*k):0;tip.opacity=on*.75;rim.opacity=on;finger.visible=on>.01;
        if(!finger.visible)return;
        if(!step.to&&practiceDressJudge(step.id,me.m[step.key]).right){finger.visible=false;return;}
        let w=WAY[step.id];const e=smooth(k);
        if(step.id==='sleeve'){const s=me.data.arm;w=[[s*.3,1.3],[s*.34,1.04]];}
        if(!w){
          // Towards the right measure.
          const j=practiceDressJudge(step.id,me.m[step.key]);
          const d=-j.at*.14;
          if(step.id==='middle'){const t=j.at<0?1:0;w=[[t?-.25:-.35,.7],[t?-.25:-.35,.7-.16]];}
          else if(step.id==='twist')w=[[-d,1.25],[d,1.25]];
          else if(step.id==='height')w=[[.1,1.0-d*.7],[.1,1.0+d*.7]];
          else w=[[.05-d,.98],[.05+d,.98]];
        }
        if(step.id==='snug'&&me.m.snug>1.04||step.id==='long'&&me.m.long>1.16)w=[w[1],w[0]];
        // On the back the picture is the other way round.
        const px=mix(w[0][0],w[1][0],e),py=mix(w[0][1],w[1][1],e);
        finger.position.set(me.x+px*me.scale,py*me.scale,.4);finger.quaternion.copy(S.cam.quaternion);finger.scale.setScalar(S.cam.position.distanceTo(finger.position)*.36/S.zoom);
      }

      // ---------- the finger of the player ----------
      const onScreen=q=>{me.point(q,spare).project(S.cam);return [(spare.x+1)/2*S.size.w,(1-spare.y)/2*S.size.h];};
      function placeAt(x,y){
        let best=null,near=1e9;
        for(const [id,q] of Object.entries(PLACE)){
          const many=id==='sleeves'?[q,[-q[0],q[1],q[2]]]:id==='cincture'&&me.faults.includes('tie')&&!me.faults.includes('alb')?[q,...[.1,.9].map(d=>{const [a,b,z]=cordAt();return [a,b-d,z];})]:id==='alb'&&me.faults.includes('alb')?[[STAND[0],1.4,0],[STAND[0],.8,0],q]:[q];
          for(const p of many){const [a,b]=onScreen(p),d=Math.hypot(a-x,b-y);if(d<near){near=d;best=id;}}
        }
        return near<Math.min(S.size.h*.16,120)?best:null;
      }
      // Two quick taps look closer at that place, and two more go back. A single tap waits a moment to see which it is.
      let tapped=null;
      function tapAt(x,y,once){
        const now=performance.now(),two=tapped&&now-tapped.at<330&&Math.hypot(x-tapped.x,y-tapped.y)<34;
        if(two){const opened=tapped.open;tapped=null;if(opened)return;S.zoomAt(x,y,stage==='look'?2.8:2);c.cue('tick');return;}
        const mine=tapped={at:now,x,y};c.later(340,()=>{if(tapped===mine){tapped=null;once?.();}});
      }
      const need=()=>{const w=S.size.w-S.free.l-S.free.r,h=S.size.h-S.free.t-S.free.b;return clamp(Math.min(w,h)*.5,110,300);};
      group(1);
      return {
        down(x,y){
          if(stage==='group'){
            let best=null,near=1e9;
            for(const s of servers){spare.set(s.x,.95*s.scale,0).project(S.cam);const d=Math.abs((spare.x+1)/2*S.size.w-x);if(d<near){near=d;best=s;}}
            if(best===last){spare.set(best.x+STAND[0]*best.scale,.95,0).project(S.cam);near=Math.min(near,Math.abs((spare.x+1)/2*S.size.w-x));}
            press={x,y,pick:near<S.size.w*.16?best:null};return true;
          }
          if(stage==='look'){press={x,y,place:placeAt(x,y)};return true;}
          if(stage==='ask'||stage==='step'&&(busy||!step||auto)){press={x,y,still:true};return true;}
          if(stage!=='step')return true;
          press={x,y,from:goal,moved:false,sign:1};
          if(step.id==='middle'){
            // The tail under the finger is the one that is pulled.
            const ends=[-1,1].map(k=>onScreen([-.3+k*.05,.9,.33])[0]);press.sign=Math.abs(ends[0]-x)<Math.abs(ends[1]-x)?-1:1;
          }
          return true;
        },
        move(x,y){
          if(!press)return;
          const dx=x-press.x,dy=y-press.y,far=Math.hypot(dx,dy);
          if(press.still){if(far>10)press.far=true;return;}
          if(stage==='look'&&S.zoom>1.05&&!press.starts){
            // Seen from close by, a drag moves the picture, unless it begins on something to be put right.
            if(far>10&&press.place&&practiceDressAt(me.faults,press.place).fault)press.starts=true;
            else{if(far>10)press.far=true;if(press.far){S.zoomPan(x-(press.lx??press.x),y-(press.ly??press.y));}press.lx=x;press.ly=y;return;}
          }
          if(stage==='look'){
            // Sideways it goes to the next server, and the picture follows the finger. Up or down on something to be put
            // right leads straight to that.
            if(!press.starts&&(press.swipe||far>10&&Math.abs(dx)>Math.abs(dy)*1.2)){
              if(!press.swipe)press.swipe=onScreen([1,1,0])[0]-onScreen([0,1,0])[0];
              press.dx=dx;const i=servers.indexOf(me),end=dx<0?i===servers.length-1:!i;
              lookAt(1,-dx/press.swipe*me.scale*(end?.25:1));return;
            }
            if(far>10&&press.place){const place=press.place;press=null;touch(place);}
            return;
          }
          if(stage!=='step'||busy||!step)return;
          if(far>7&&!press.moved){press.moved=true;c.say('');rustle();}
          if(!press.moved)return;
          const [ux,uy]=step.dir,l=Math.hypot(ux,uy),along=(dx*ux+dy*uy)/l;
          if(step.to){
            // Hair may be gathered upwards or from the side.
            const pull=step.id==='gather'?Math.max(along,Math.abs(dx)):along;
            goal=clamp(press.from+pull/need(),0,1);
            if(pull<-50&&!press.told){press.told=true;c.say('The other way.','hint');}
          }else goal=clamp(press.from+press.sign*along/need()/S.zoom*step.span*.42,...PRACTICE_DRESS_MEASURE[step.id].range);
        },
        up(){
          const p=press;press=null;if(!p)return;
          if(stage==='group'){if(p.pick){tapped={at:performance.now(),x:p.x,y:p.y,open:true};open(p.pick);}return;}
          if(stage==='look'&&p.swipe){if(Math.abs(p.dx)>45)swipe(p.dx<0?1:-1);else lookAt(300);return;}
          if(stage==='look'){if(!p.far)tapAt(p.x,p.y,p.place&&(()=>touch(p.place)));return;}
          if(p.still||!p.moved){if(!p.far)tapAt(p.x,p.y,stage==='ask'&&(()=>c.say('Choose what comes next.','hint')));return;}
          if(!step||busy)return;
          if(step.to){if(goal>.42)auto=true;else goal=0;}else judge();
        },
        cancel(){const p=press;press=null;if(p?.swipe&&stage==='look')lookAt(300);if(p&&step?.to&&stage==='step')goal=0;},
        leave(){this.cancel();},
        key(k){
          const d={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[k];
          if(d&&d[0]&&stage==='look'&&!press){swipe(d[0]);return true;}
          if(!d||stage!=='step'||busy||!step||step.to)return false;
          const by=d[0]*step.dir[0]+d[1]*step.dir[1];if(!by)return false;
          const m=PRACTICE_DRESS_MEASURE[step.id];goal=clamp(goal+by*(m.right[1]-m.right[0])*.4,...m.range);return true;
        },
        hints(on){
          quiet=0;
          if(stage==='look'&&!busy)inspect();
          else if(stage==='ask'&&on){stage='step';c.say('');tell();}
          else if(stage==='step'&&step&&!busy){dropTag();tell();}
        },
        update(dt){
          clock+=dt;
          if(stage==='step'&&step){
            const m=me.m,key=step.key,was=m[key];
            if(auto)goal=Math.min(1,goal+dt*(step.slow?.5:.85));
            m[key]+=(goal-m[key])*(1-Math.exp(-dt*(auto?16:12)));
            if(step.to&&auto&&goal>=1&&m[key]>.995){m[key]=1;auto=false;me.touch(...step.what);close('');}
            else if(Math.abs(m[key]-was)>1e-5)me.touch(...step.what);
            show();
          }
          for(const s of servers)s.update(dt);
          hang(dt);guide(dt);
        }
      };
    }
  };
  return {MG25:dress};
})());
