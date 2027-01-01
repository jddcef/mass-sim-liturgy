'use strict';
// The 3D stage for the mini-games: an isolated scene with a camera that always fits the action into the
// part of the screen left free by the instruction and the buttons, labels that can be tapped, and small
// models of the furniture and vessels. Everything made here is freed by dispose().
const PracticeStage=(()=>{
  const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
  const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const calm=()=>!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const FOV=38;

  // `church`: use the simulator's own church, camera and controls instead of a new scene (Know your church).
  function create({spots,church=null}){
    const owned=[],materials=new Map(),people=[],spotList=[],tappable=[],particles=[];
    const scene=church?church.scene:new THREE.Scene();
    const cam=church?church.camera:new THREE.PerspectiveCamera(FOV,1,.05,120);
    const raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2();
    let tweens=[],size={w:1,h:1},free={l:0,t:0,r:0,b:0},freeTo=free,clock=0,disposed=false;
    let from=null,to=null,glide=1,glideMs=1;
    const orbit={yaw:0,pitch:0,maxYaw:church?1.4:.55,maxPitch:.28,on:true};
    if(church){cam.fov=FOV;cam.updateProjectionMatrix();}

    // ---------- making things ----------
    const own=x=>{owned.push(x);return x;};
    const KINDS={matt:{roughness:.85},wood:{roughness:.68},stone:{roughness:.9},cloth:{roughness:.95,side:THREE.DoubleSide},
      gold:{roughness:.3,metalness:.42},silver:{roughness:.28,metalness:.4},glass:{roughness:.08,transparent:true,opacity:.5},
      coal:{roughness:.95}};
    // Colours are given as they should look on screen.
    const tint=c=>new THREE.Color(c).convertSRGBToLinear();
    function mat(colour,kind='matt'){
      const key=kind+colour;
      if(!materials.has(key)){
        const m=kind==='glow'?new THREE.MeshBasicMaterial({color:tint(colour),toneMapped:false})
          :new THREE.MeshStandardMaterial({color:tint(colour),...KINDS[kind]});
        if(kind==='gold'||kind==='silver'){m.emissive=tint(colour);m.emissiveIntensity=.16;}
        materials.set(key,own(m));
      }
      return materials.get(key);
    }
    // A material of its own, for things whose colour or opacity changes during play.
    function ownMat(opts,basic=true){
      const {color,...rest}=opts;
      return own(new (basic?THREE.MeshBasicMaterial:THREE.MeshStandardMaterial)({color:tint(color??'#ffffff'),...(basic?{toneMapped:false}:{}),...rest}));
    }
    function part(parent,geometry,material,x=0,y=0,z=0,rx=0,ry=0,rz=0){
      const m=new THREE.Mesh(own(geometry),typeof material==='string'?mat(material):material);
      m.position.set(x,y,z);m.rotation.set(rx,ry,rz);
      m.castShadow=!m.material.transparent&&!m.material.isMeshBasicMaterial;m.receiveShadow=m.castShadow;
      parent.add(m);return m;
    }
    const box=(p,w,h,d,m,x,y,z,rx,ry,rz)=>part(p,new THREE.BoxGeometry(w,h,d),m,x,y,z,rx,ry,rz);
    const tube=(p,top,bottom,h,m,x,y,z,rx,ry,rz)=>part(p,new THREE.CylinderGeometry(top,bottom,h,20),m,x,y,z,rx,ry,rz);
    const ball=(p,r,m,x,y,z)=>part(p,new THREE.SphereGeometry(r,18,14),m,x,y,z);
    const ring=(p,r,t,m,x,y,z,rx,ry,rz)=>part(p,new THREE.TorusGeometry(r,t,10,36),m,x,y,z,rx,ry,rz);
    const lathe=(p,points,m,x,y,z)=>part(p,new THREE.LatheGeometry(points.map(([a,b])=>new THREE.Vector2(a,b)),26),m,x,y,z);
    const group=(parent=scene,x=0,y=0,z=0)=>{const g=new THREE.Group();g.position.set(x,y,z);parent&&parent.add(g);return g;};
    function picture(w,h,draw){
      const c=document.createElement('canvas');c.width=w;c.height=h;
      const t=own(new THREE.CanvasTexture(c));t.encoding=THREE.sRGBEncoding;t.anisotropy=4;
      t.redraw=(...args)=>{draw(c.getContext('2d'),w,h,...args);t.needsUpdate=true;return t;};
      return t.redraw();
    }

    // ---------- movement ----------
    function tween(ms,step,done){
      const t={at:0,ms:Math.max(1,calm()?ms*.35:ms),step,done};
      tweens.push(t);step(0);return t;
    }
    // Moves an object to a place (and size and turn) along a gentle arc.
    function fly(object,goal,ms=650,done=null){
      const p0=object.position.clone(),s0=object.scale.x,q0=object.quaternion.clone();
      const p1=goal.at||p0.clone(),s1=goal.scale??s0,q1=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,goal.turn||0,0));
      const lift=goal.lift??Math.min(.8,p0.distanceTo(p1)*.22);
      if(object.userData.tilt&&goal.tilt!==undefined){
        const tilt=object.userData.tilt,r0=tilt.rotation.x;
        tween(ms,k=>{tilt.rotation.x=r0+(goal.tilt-r0)*ease(k);});
      }
      return tween(ms,k=>{
        const e=ease(k);
        object.position.lerpVectors(p0,p1,e);object.position.y+=Math.sin(Math.PI*k)*lift;
        object.scale.setScalar(s0+(s1-s0)*e);object.quaternion.copy(q0).slerp(q1,e);
      },done);
    }
    function shake(object,done){
      const x=object.position.x;
      tween(380,k=>{object.position.x=x+Math.sin(k*Math.PI*6)*.05*(1-k);},()=>{object.position.x=x;done&&done();});
    }

    // ---------- camera ----------
    // v: {at: point looked at, dir: direction from there to the camera, w, h: what must be visible, d: depth in front}
    function view(v,ms=900){
      const next={at:V(...v.at),dir:V(...v.dir).normalize(),w:v.w,h:v.h,d:v.d||0};
      from=to?current():next;to=next;glide=0;glideMs=calm()?1:Math.max(1,ms);
      orbit.yaw=orbit.pitch=0;zoomOut();
    }
    // Looking closer at a place on the screen: the picture itself grows round that place until it is in the middle.
    // It is drawn afresh at that size, and labels, taps and drags stay where things are seen.
    const near={k:0,to:0,x:0,y:0,by:1};
    function zoomAt(x,y,by=2.4){
      if(near.k>.001){zoomOut();return;}
      Object.assign(near,{x,y,by,to:1});
    }
    function zoomOut(){near.to=0;}
    const zoomNow=()=>1+(near.by-1)*ease(near.k);
    function zoomPan(dx,dy){
      const z=zoomNow();near.x=clamp(near.x-dx/z,0,size.w);near.y=clamp(near.y-dy/z,0,size.h);
    }
    function current(){
      const e=ease(clamp(glide,0,1)),mix=(a,b)=>a+(b-a)*e;
      return {at:from.at.clone().lerp(to.at,e),dir:from.dir.clone().lerp(to.dir,e).normalize(),
        w:mix(from.w,to.w),h:mix(from.h,to.h),d:mix(from.d,to.d)};
    }
    function aim(){
      if(!to)return;
      const v=current(),W=size.w,H=size.h,fw=Math.max(90,W-free.l-free.r),fh=Math.max(90,H-free.t-free.b);
      const tan=Math.tan(FOV*Math.PI/360),need=Math.max(v.h/2/tan*(H/fh),v.w/2/(tan*W/H)*(W/fw))+v.d;
      const s=new THREE.Spherical().setFromVector3(v.dir);
      s.theta+=orbit.yaw;
      // Normally the camera stays above the floor; a scene that looks up may start below that.
      s.phi=clamp(s.phi+orbit.pitch,.12,Math.max(1.52,s.phi));
      cam.position.copy(v.at).add(V().setFromSpherical(s).multiplyScalar(need));
      cam.aspect=W/H;cam.lookAt(v.at);
      const z=zoomNow(),e=ease(near.k),part=(at,middle)=>z>1?at-(at+(middle-at)*e)/z:0;
      cam.setViewOffset(W,H,-(free.l-free.r)/2+part(near.x,free.l+fw/2),-(free.t-free.b)/2+part(near.y,free.t+fh/2),W/z,H/z);
      cam.updateMatrixWorld(true);
      if(church)church.target.copy(v.at);
    }
    const toNdc=(x,y)=>ndc.set(x/size.w*2-1,1-y/size.h*2);
    // A point in front of the camera under a place on the screen (fractions of the free area), and the size
    // there of something meant to look `px` pixels tall.
    function inFront(fx,fy,px,depth=1.4){
      const x=free.l+(size.w-free.l-free.r)*fx,y=free.t+(size.h-free.t-free.b)*fy;
      raycaster.setFromCamera(toNdc(x,y),cam);
      const forward=cam.getWorldDirection(V()),along=depth/raycaster.ray.direction.dot(forward);
      return {at:raycaster.ray.at(along,V()),scale:px*2*depth*Math.tan(FOV*Math.PI/360)/size.h};
    }
    function onPlane(x,y,plane){
      raycaster.setFromCamera(toNdc(x,y),cam);
      return raycaster.ray.intersectPlane(plane,V());
    }

    // ---------- tapping ----------
    function tap(object,action){object.userData.tap=action;tappable.push(object);return object;}
    function untap(object){const i=tappable.indexOf(object);if(i>=0)tappable.splice(i,1);delete object.userData.tap;}
    function shown(o){for(;o;o=o.parent)if(!o.visible)return false;return true;}
    function hitAt(x,y){
      raycaster.setFromCamera(toNdc(x,y),cam);
      for(const hit of raycaster.intersectObjects(tappable.filter(shown),true)){
        let o=hit.object;while(o&&!o.userData.tap)o=o.parent;
        if(o)return {object:o,hit};
      }
      return null;
    }
    // A label that stays with a thing in the scene. With an action it is a real button, so every game can
    // also be played with the keyboard or a screen reader.
    function spot(target,text,action=null,{dy=0,kind='',aria='',hold=null,alone=false}={}){
      const el=document.createElement(action?'button':'span');
      if(action){el.type='button';el.onclick=()=>action();el.holdAction=hold;}
      el.className='practiceSpot '+kind;el.textContent=text;
      if(aria)el.setAttribute('aria-label',aria);
      spots.append(el);
      const s={el,target,dy,alone,w:0,h:0,remove(){el.remove();const i=spotList.indexOf(s);if(i>=0)spotList.splice(i,1);},
        quiet:/\bquiet\b/.test(kind),
        mark(name,on=true){el.classList.toggle(name,on);if(name==='quiet')s.quiet=on;return s;},say(t){el.textContent=t;s.w=0;return s;}};
      spotList.push(s);return s;
    }
    function clearSpots(){for(const s of spotList.slice())s.remove();}
    function placeSpots(){
      const live=[],point=V();
      for(const s of spotList){
        if(s.target.isVector3)point.copy(s.target);else s.target.getWorldPosition(point);
        point.y+=s.dy;point.project(cam);
        const hidden=point.z>1||point.z<-1||(!s.target.isVector3&&!shown(s.target));
        if(s.el.hidden!==hidden)s.el.hidden=hidden;
        if(hidden)continue;
        if(!s.w){s.w=s.el.offsetWidth;s.h=s.el.offsetHeight;}
        s.x=(point.x+1)/2*size.w;s.y=(1-point.y)/2*size.h;live.push(s);
      }
      // Push overlapping labels apart, then keep them inside the free part of the screen. A label that is shown
      // `alone` stays with its thing.
      for(let round=0;round<8;round++){
        for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++){
          const a=live[i],b=live[j];if(a.quiet||b.quiet||a.loose||b.loose||a.alone||b.alone)continue;
          const ox=(a.w+b.w)/2+4-Math.abs(a.x-b.x),oy=(a.h+b.h)/2+4-Math.abs(a.y-b.y);
          if(ox<=0||oy<=0)continue;
          if(oy<ox){const m=(a.y<=b.y?1:-1)*oy/2;a.y-=m;b.y+=m;}else{const m=(a.x<=b.x?1:-1)*ox/2;a.x-=m;b.x+=m;}
        }
        for(const s of live){
          s.x=clamp(s.x,free.l+s.w/2+6,Math.max(free.l+s.w/2+6,size.w-free.r-s.w/2-6));
          s.y=clamp(s.y,free.t+s.h/2+4,Math.max(free.t+s.h/2+4,size.h-free.b-s.h/2-4));
        }
      }
      for(const s of live)s.el.style.transform='translate('+Math.round(s.x-s.w/2)+'px,'+Math.round(s.y-s.h/2)+'px)';
    }

    // ---------- sparks and smoke ----------
    const bitShape=own(new THREE.SphereGeometry(1,8,6));
    function bit(at,velocity,{colour='#ffe27a',life=.7,size:s=.025,grow=0,fall=2.4,opacity=1}={}){
      let p=particles.find(q=>q.life<=0);
      if(!p){
        if(particles.length>=90)return;
        p={mesh:new THREE.Mesh(bitShape,ownMat({transparent:true,depthWrite:false,toneMapped:false})),velocity:V()};
        particles.push(p);scene.add(p.mesh);
      }
      p.mesh.material.color.copy(tint(colour));p.mesh.position.copy(at);p.velocity.copy(velocity);
      Object.assign(p,{life,total:life,size:s,grow,fall,opacity});p.mesh.visible=true;
    }
    function burst(at,colour='#ffd35c',n=18){
      for(let i=0;i<n;i++){const a=Math.random()*6.28,v=.4+Math.random();bit(at,V(Math.cos(a)*v,.8+Math.random()*1.3,Math.sin(a)*v),{colour});}
    }
    function puff(at,velocity=V(0,.5,0),life=1.4){
      bit(at,velocity.clone().add(V((Math.random()-.5)*.2,Math.random()*.2,(Math.random()-.5)*.2)),{colour:'#f4f1ea',life,size:.05,grow:.17,fall:-.1,opacity:.3});
    }

    // ---------- people ----------
    // `app`: a whole appearance. `look`: changes to the usual one, such as other clothes or an average build.
    function person({role='',vest='lay',colour,seed='x',x=0,z=0,turn=0,scale=1,child=false,app=null,look={}}){
      const level=peopleLevel||PeopleDetail.level();
      const figure=PeopleModels.createFigure({app:app||{...PeopleModels.appearance({seed:'practice-'+seed,role,vest,colour,child}),...look},
        level:level.blocks?PeopleModels.levels.simple:level,castShadow:true});
      const p={figure,root:figure.root,posture:'stand',action:'',orans:false,extra:{},holding:{},plan:null,dirty:true,route:[],speed:1.5,pace:0,striding:false,
        // How much quicker than usual it moves from one posture to the next.
        brisk:1,
        hold(items){
          for(const o of Object.values(p.holding))scene.remove(o);
          p.holding=items;for(const o of Object.values(items))scene.add(o);
          p.lift(0);
        },
        // Raises what is held; the hands stay on it.
        lift(height){p.plan=PeopleModels.holdPlan(Object.keys(p.holding),{lift:[0,height,0]});p.dirty=true;},
        set(posture,orans=false,action=''){p.posture=posture;p.orans=orans;p.action=action;p.dirty=true;},
        go(points,then=null,speed=1.5){p.route=points.map(q=>V(q[0],q[1]||0,q[2]));p.then=then;p.speed=calm()?speed*3:speed;},
        // Walks on the spot, for scenes in which the church moves past instead.
        stride(distance){p.pace+=distance/1.35;p.dirty=true;p.striding=distance>.0005;},
        put(px,pz,t){p.root.position.set(px,0,pz);if(t!==undefined)p.root.rotation.y=t;p.dirty=true;}
      };
      p.root.scale.setScalar(scale);p.put(x,z,turn);
      scene.add(p.root);people.push(p);return p;
    }
    function movePeople(dt){
      for(const p of people){
        let walking=false;
        if(p.route.length){
          const goal=p.route[0],gap=goal.clone().sub(p.root.position),step=p.speed*dt;
          walking=true;
          if(gap.x||gap.z){
            p.root.rotation.y=Math.atan2(gap.x,gap.z); // settle() makes the turn a smooth one
          }
          if(gap.length()<=step){p.root.position.copy(goal);p.route.shift();
            if(!p.route.length){walking=false;const then=p.then;p.then=null;then&&then();}
          }else p.root.position.add(gap.normalize().multiplyScalar(step));
          p.dirty=true;
        }
        if(!p.dirty)continue;
        PeopleModels.pose(p.figure,p.posture,p.action,walking?clock:p.striding?p.pace:p.phase||1,walking||p.striding,p.orans,{...p.extra,hold:p.plan});
        const settling=PeopleModels.settle(p.figure,dt*p.brisk);
        for(const [name,o] of Object.entries(p.holding))PeopleModels.placeHeld(p.figure,p.plan,name,o);
        p.dirty=settling;
      }
    }

    // ---------- light and frame ----------
    if(!church){
      const hemi=new THREE.HemisphereLight(tint('#e9f0f2'),tint('#a8937a'),.62),sun=new THREE.DirectionalLight(tint('#fff0d6'),1.35);
      sun.position.set(3.5,7,5);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
      Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.5,far:22});sun.shadow.bias=-.0006;sun.shadow.normalBias=.02;
      scene.add(hemi,sun,sun.target);scene.userData.lights={hemi,sun};
      scene.background=tint('#cfdde2');
    }
    // A darker church, so that flames and coals show.
    function dusk(){
      const {hemi,sun}=scene.userData.lights;
      hemi.intensity=.24;hemi.color.copy(tint('#93a6d8'));sun.intensity=.16;sun.color.copy(tint('#ffd9a0'));
      for(const pane of scene.userData.panes||[])pane.color.copy(tint('#5d6a94'));
      scene.background=tint('#1d2334');
    }
    function resize(w,h,insets){if(w!==size.w||h!==size.h)free=insets;size={w,h};freeTo=insets;for(const s of spotList)s.w=0;}
    function update(dt){
      clock+=dt;
      // Before anything has moved, such as behind "Tap to start", the scene takes its place at once.
      const settle=clock?Math.min(1,dt*8):1;
      free=Object.fromEntries(Object.keys(freeTo).map(k=>[k,free[k]+(freeTo[k]-free[k])*settle]));
      if(glide<1)glide=Math.min(1,glide+dt*1000/glideMs);
      if(near.k!==near.to)near.k=calm()?near.to:near.to?Math.min(1,near.k+dt*3):Math.max(0,near.k-dt*3);
      aim();
      const run=tweens;tweens=[];
      for(const t of run){
        t.at+=dt*1000;const k=Math.min(1,t.at/t.ms);t.step(k);
        if(disposed)return;
        if(k<1)tweens.push(t);else t.done&&t.done();
        if(disposed)return;
      }
      movePeople(dt);
      if(disposed)return;
      for(const p of particles){
        if(p.life<=0)continue;
        p.life-=dt;
        if(p.life<=0){p.mesh.visible=false;continue;}
        const k=1-p.life/p.total;
        p.velocity.y-=p.fall*dt;p.mesh.position.addScaledVector(p.velocity,dt);
        p.mesh.scale.setScalar(p.size*(p.grow?1:1-k*.8)+p.grow*k);p.mesh.material.opacity=p.opacity*(1-k);
      }
      placeSpots();
    }
    function render(renderer){if(church)return false;renderer.render(scene,cam);return true;}
    function dispose(){
      if(disposed)return;
      disposed=true;clearSpots();tweens=[];
      for(const p of people){scene.remove(p.root);PeopleModels.dispose(p.figure);}
      if(church){for(const p of particles)scene.remove(p.mesh);cam.clearViewOffset();}
      else if(scene.userData.lights){const s=scene.userData.lights.sun.shadow;s.map&&s.map.dispose();}
      for(const x of owned)x.dispose();
    }
    const S={scene,cam,V,own,mat,ownMat,part,box,tube,ball,ring,lathe,group,picture,tint,tween,fly,shake,view,zoomAt,zoomOut,zoomPan,orbit,inFront,onPlane,
      tap,untap,hitAt,spot,clearSpots,bit,burst,puff,person,dusk,resize,update,render,dispose,
      get size(){return size;},get free(){return free;},get clock(){return clock;},get zoom(){return zoomNow();},get disposed(){return disposed;}};
    return S;
  }

  // ---------- flames ----------
  function flame(S,parent,y,scale=1,light=true){
    const g=S.group(parent,0,y,0);
    const outer=S.part(g,new THREE.SphereGeometry(.04*scale,12,10),S.ownMat({color:'#ffa02e',transparent:true,opacity:.9,toneMapped:false}),0,.07*scale,0);
    outer.scale.set(1,2,1);
    const inner=S.part(g,new THREE.SphereGeometry(.022*scale,10,8),S.ownMat({color:'#fff6c8',toneMapped:false}),0,.055*scale,0);
    inner.scale.set(1,1.9,1);
    const halo=S.part(g,new THREE.SphereGeometry(.13*scale,14,10),S.ownMat({color:'#ffb84d',transparent:true,opacity:.16,depthWrite:false,toneMapped:false}),0,.07*scale,0);
    const lamp=light?new THREE.PointLight(S.tint('#ffb457'),1.5*scale,4.5,1.6):null;
    if(lamp){lamp.position.y=.12*scale;g.add(lamp);}
    const seed=Math.random()*9;
    g.userData.flicker=t=>{
      const f=1+Math.sin(t*13+seed)*.08+Math.sin(t*23+seed)*.05;
      outer.scale.set(1,2*f,1);halo.scale.setScalar(f);if(lamp)lamp.intensity=1.5*scale*f;
    };
    return g;
  }

  // ---------- furniture (standing on the floor at y=0) ----------
  const WOOD='#8a5a34',DARK='#6a4226',STONE='#e4dac6',GOLD='#dcae45',LINEN='#fdfbf4',RED='#a5322c',GREEN='#2f7a4c';
  const cloth3d=(S,p,w,d,y,drop,front)=>{
    const g=S.group(p),m=S.mat(LINEN,'cloth');
    S.box(g,w,.03,d,m,0,y,0);S.box(g,w,drop,.02,m,0,y-drop/2,d/2);
    if(front){S.box(g,.035,drop*.62,.006,S.mat(GOLD,'gold'),0,y-drop*.52,d/2+.014);S.box(g,.15,.035,.006,S.mat(GOLD,'gold'),0,y-drop*.42,d/2+.014);}
    return g;
  };
  const Furniture={
    altar(S){
      const g=S.group();
      S.box(g,1.5,.86,.6,S.mat('#cdbd9f','stone'),0,.43,0);S.box(g,1.62,.08,.7,S.mat('#d3c6ab','stone'),0,.04,0);
      S.box(g,1.9,.1,.82,S.mat('#ab9673','stone'),0,.91,0);
      S.box(g,.05,.42,.02,S.mat(GOLD,'gold'),0,.46,.31);S.box(g,.26,.05,.02,S.mat(GOLD,'gold'),0,.54,.31);
      g.userData.cloth=cloth3d(S,g,1.96,.88,.975,.3,true);g.userData.top=.99;return g;
    },
    ambo(S){
      const g=S.group();
      S.box(g,.62,.08,.5,S.mat(DARK,'wood'),0,.04,0);S.box(g,.46,.98,.34,S.mat(WOOD,'wood'),0,.55,0);
      S.box(g,.66,.05,.54,S.mat(WOOD,'wood'),0,1.1,.02,.32);
      S.box(g,.04,.4,.02,S.mat(GOLD,'gold'),0,.6,.18);S.box(g,.2,.04,.02,S.mat(GOLD,'gold'),0,.68,.18);
      g.userData.top=1.14;g.userData.tilt=.32;return g;
    },
    chair(S){
      const g=S.group();
      S.box(g,.72,.09,.6,S.mat(WOOD,'wood'),0,.45,0);S.box(g,.6,.07,.5,S.mat(RED,'cloth'),0,.52,.02);
      S.box(g,.72,.95,.09,S.mat(WOOD,'wood'),0,.92,-.28);S.box(g,.54,.62,.03,S.mat(RED,'cloth'),0,.92,-.22);
      for(const x of [-.33,.33]){S.box(g,.08,.45,.56,S.mat(DARK,'wood'),x,.22,0);S.box(g,.08,.06,.56,S.mat(WOOD,'wood'),x,.76,.02);S.box(g,.06,.26,.06,S.mat(WOOD,'wood'),x,.62,.24);}
      g.userData.top=.56;return g;
    },
    table(S,w=.95,cloth=true){
      const g=S.group();
      S.box(g,w,.06,.66,S.mat(WOOD,'wood'),0,.8,0);
      for(const x of [-1,1])for(const z of [-1,1])S.box(g,.07,.8,.07,S.mat(DARK,'wood'),x*(w/2-.07),.4,z*.26);
      if(cloth)cloth3d(S,g,w+.05,.7,.84,.2,false);
      g.userData.top=.857;return g;
    },
    // The vesting table in the sacristy, with its drawers.
    vesting(S){
      const g=S.group();
      S.box(g,1.05,.8,.62,S.mat(WOOD,'wood'),0,.42,0);S.box(g,1.12,.06,.7,S.mat(DARK,'wood'),0,.84,0);
      for(let i=0;i<3;i++){S.box(g,.95,.2,.02,S.mat('#9c6a40','wood'),0,.18+i*.24,.315);S.ball(g,.022,S.mat(GOLD,'gold'),-.2,.18+i*.24,.335);S.ball(g,.022,S.mat(GOLD,'gold'),.2,.18+i*.24,.335);}
      g.userData.top=.87;return g;
    },
    crossStand(S){
      const g=S.group();
      S.tube(g,.12,.24,.12,S.mat(DARK,'wood'),0,.06,0);S.tube(g,.045,.06,.2,S.mat(GOLD,'gold'),0,.2,0);
      g.userData.top=.12;return g;
    },
    cupboard(S){
      const g=S.group();
      S.box(g,1.1,1.7,.06,S.mat(DARK,'wood'),0,.85,-.24);
      for(const x of [-.54,.54])S.box(g,.06,1.7,.5,S.mat(WOOD,'wood'),x,.85,0);
      for(const y of [.04,.58,1.12,1.68])S.box(g,1.1,.05,.5,S.mat(WOOD,'wood'),0,y,0);
      for(const s of [-1,1])S.box(g,.5,1.62,.04,S.mat('#9c6a40','wood'),s*.8,.85,.28,0,s*-.35,0);
      g.userData.top=.62;return g;
    },
    // ---------- the sacristy after Mass; each stands or hangs with its foot at y=0 ----------
    wallShelf(S){
      const g=S.group();
      S.box(g,.86,.72,.03,S.mat(DARK,'wood'),0,.36,-.13);for(const x of [-.42,.42])S.box(g,.04,.72,.28,S.mat(WOOD,'wood'),x,.36,0);
      for(const y of [.02,.38,.71])S.box(g,.86,.035,.28,S.mat(WOOD,'wood'),0,y,0);
      [['#2c6e68',.2],['#7a4c9c',.24],['#8a5a34',.22],['#34507e',.25]].forEach(([c,h],i)=>S.box(g,.055,h,.18,S.mat(c,'cloth'),-.34+i*.062,.4+h/2,.01));
      return g;
    },
    wallCupboard(S){
      const g=S.group();
      S.box(g,.86,.76,.03,S.mat(DARK,'wood'),0,.38,-.13);for(const x of [-.42,.42])S.box(g,.04,.76,.3,S.mat(WOOD,'wood'),x,.38,0);
      for(const y of [.02,.38,.75])S.box(g,.86,.035,.3,S.mat(WOOD,'wood'),0,y,0);
      for(const s of [-1,1]){const d=S.group(g,s*.43,.38,.16);d.rotation.y=s*.95;S.box(d,.4,.72,.025,S.mat('#9c6a40','wood'),-s*-.19,0,0);S.ball(d,.018,S.mat(GOLD,'gold'),s*.34,0,.02);}
      return g;
    },
    robeRail(S){
      const g=S.group(),steel=S.mat('#b9bec4','silver');
      S.tube(g,.016,.016,.9,steel,0,.86,0,0,0,Math.PI/2);for(const x of [-.42,.42])S.box(g,.03,.03,.16,S.mat(DARK,'wood'),x,.86,-.07);
      const alb=Props.alb(S);alb.scale.setScalar(.82);alb.position.set(-.24,.02,0);alb.rotation.y=.3;g.add(alb);
      for(const x of [.08,.34]){S.tube(g,.006,.006,.07,steel,x,.825,0);S.box(g,.2,.018,.02,S.mat(WOOD,'wood'),x,.79,0);}
      return g;
    },
    // An ordinary sink: steel, with a tap, and a pipe to the sewer.
    sink(S){
      const g=S.group(),steel=S.mat('#c3ccd1','silver');
      S.box(g,.64,.66,.46,S.mat('#e9ecea','matt'),0,.33,0);S.box(g,.68,.05,.5,steel,0,.7,0);S.box(g,.5,.012,.34,S.mat('#8d989e','silver'),0,.727,.02);S.tube(g,.03,.03,.01,S.mat('#3f474b','matt'),0,.735,.02);
      S.box(g,.02,.5,.01,S.mat('#aab4b6','matt'),0,.32,.232);
      S.tube(g,.016,.016,.24,steel,0,.84,-.18);S.tube(g,.014,.014,.16,steel,0,.95,-.11,Math.PI/2);S.tube(g,.014,.014,.05,steel,0,.925,-.035);S.ball(g,.026,S.mat('#4a86c5','matt'),.06,.88,-.18);
      S.box(g,.72,.6,.02,S.mat('#dfe9ec','matt'),0,1.04,-.24);for(const x of [-.18,0,.18])S.box(g,.008,.6,.004,S.mat('#b9c7cc','matt'),x,1.04,-.228);S.box(g,.72,.008,.004,S.mat('#b9c7cc','matt'),0,1.04,-.228);
      return g;
    },
    // The sacrarium: a stone basin with a cross, whose drain goes straight into the earth.
    sacrarium(S){
      const g=S.group(),stone=S.mat('#d9cfba','stone');
      const soil=S.part(g,new THREE.CircleGeometry(.36,28),S.mat('#6b4a2e','matt'),0,.012,.02,-Math.PI/2);soil.castShadow=false;
      for(let i=0;i<9;i++){const a=i*.7+.2;S.part(g,new THREE.ConeGeometry(.022,.13,5),S.mat(i%2?'#4c8f4f':'#62a35a','matt'),Math.cos(a)*.27,.07,Math.sin(a)*.24+.02,(i%3-1)*.2,0,(i%2-.5)*.4);}
      S.lathe(g,[[0,0],[.15,0],[.1,.08],[.085,.46],[.12,.52],[.3,.62],[.33,.76],[.35,.78],[.31,.78],[.27,.66],[.05,.6],[0,.6]],stone);
      S.tube(g,.035,.035,.01,S.mat('#3a332a','matt'),0,.62,0);S.box(g,.03,.2,.012,S.mat(GOLD,'gold'),0,.33,.098);S.box(g,.11,.03,.012,S.mat(GOLD,'gold'),0,.36,.098);
      S.box(g,.05,.36,.03,S.mat(GOLD,'gold'),0,1.18,-.22);S.box(g,.24,.05,.03,S.mat(GOLD,'gold'),0,1.25,-.22);
      return g;
    },
    // The door to the garden stands open.
    garden(S){
      const g=S.group(),view=S.picture(256,384,(c,w,h)=>{
        const sky=c.createLinearGradient(0,0,0,h*.6);sky.addColorStop(0,'#8ec7ee');sky.addColorStop(1,'#e2f3fb');c.fillStyle=sky;c.fillRect(0,0,w,h);
        c.fillStyle='#ffffff';for(const [x,y,r] of [[60,60,18],[84,52,24],[108,62,17],[190,96,14],[208,90,18]]){c.beginPath();c.arc(x,y,r,0,7);c.fill();}
        c.fillStyle='#7bb163';c.beginPath();c.ellipse(60,235,150,60,0,0,7);c.fill();c.fillStyle='#5d9a4e';c.fillRect(0,230,w,h);
        c.fillStyle='#7a5433';c.fillRect(186,130,14,110);c.fillStyle='#3f7d3f';for(const [x,y,r] of [[170,130,34],[210,120,38],[192,92,36]]){c.beginPath();c.arc(x,y,r,0,7);c.fill();}
        c.fillStyle='#d8c59c';c.beginPath();c.moveTo(96,h);c.lineTo(120,240);c.lineTo(140,240);c.lineTo(190,h);c.fill();
      });
      S.part(g,new THREE.PlaneGeometry(.74,1.42),S.ownMat({map:view}),0,.73,-.2);
      for(const x of [-.41,.41])S.box(g,.08,1.52,.12,S.mat(DARK,'wood'),x,.76,-.17);S.box(g,.9,.08,.12,S.mat(DARK,'wood'),0,1.5,-.17);
      const door=S.group(g,.45,0,-.12);door.rotation.y=.5;S.box(door,.05,1.42,.02,S.mat('#9c6a40','wood'),0,.73,0);
      S.box(g,.74,.1,.3,S.mat('#6b4a2e','matt'),0,.05,-.02);
      const bed=S.group(g,0,.1,0);
      for(let i=0;i<5;i++){
        const x=-.29+i*.145,h=.14+(i%2)*.07;S.tube(bed,.008,.01,h,S.mat('#4c8f4f','matt'),x,h/2,.02*(i%3));
        S.ball(bed,.042,S.mat(['#d8433a','#f0b429','#d879a6','#ffffff','#7a4c9c'][i],'matt'),x,h+.02,.02*(i%3));const bush=S.ball(bed,.075,S.mat('#4c8f4f','matt'),x+.05,.03,-.07);bush.scale.set(1.2,.8,1);
      }
      g.userData.bed=bed;return g;
    },
    wicker(S){const g=S.group();S.lathe(g,[[0,0],[.22,0],[.27,.36],[.29,.37],[.255,.36],[.2,.03],[0,.03]],S.mat('#b98a55','wood'));for(const y of [.1,.2,.3])S.ring(g,.225+y*.13,.012,S.mat('#94693b','wood'),0,y,0,Math.PI/2);for(const s of [-1,1])S.ring(g,.06,.014,S.mat('#94693b','wood'),s*.28,.36,0,0,Math.PI/2);return g;},
    sandBucket(S){const g=S.group(),b=Props.bucket(S,'#c0392b');b.scale.setScalar(1.25);g.add(b);S.part(g,new THREE.ConeGeometry(.19,.07,20),S.mat('#d9c08a','matt'),0,.32,0);return g;},
    bin(S){
      const g=S.group();S.lathe(g,[[0,0],[.19,0],[.24,.44],[.26,.45],[.225,.44],[.18,.03],[0,.03]],S.mat('#4a5b6a','matt'));S.tube(g,.215,.21,.01,S.mat('#26303a','matt'),0,.34,0);
      for(const [x,y,z,r] of [[-.06,.38,.02,.3],[.07,.39,-.04,1.1],[.0,.42,.06,2]])S.part(g,new THREE.DodecahedronGeometry(.06,0),S.mat('#f1ede2','matt'),x,y,z,r,r,0);return g;
    },
    tabernacle(S){
      const g=S.group();
      S.box(g,.6,1,.5,S.mat(STONE,'stone'),0,.5,0);S.box(g,.5,.5,.4,S.mat(GOLD,'gold'),0,1.27,0);
      S.lathe(g,[[0,.24],[.06,.2],[.27,.02],[.27,0]],S.mat(GOLD,'gold'),0,1.52,0);
      S.box(g,.05,.26,.02,S.mat('#fff2c4','gold'),0,1.27,.21);S.box(g,.17,.05,.02,S.mat('#fff2c4','gold'),0,1.32,.21);
      return g;
    }
  };
  // The sanctuary shell: floor, step, carpet, back wall with a crucifix and two windows.
  function church(S,{wall=-3.1,step=true,windows=true,crucifix=true,tone='#ece3d0'}={}){
    const g=S.group();
    S.part(g,new THREE.PlaneGeometry(40,40),S.mat('#d8ccb6','stone'),0,0,0,-Math.PI/2);
    if(step)S.box(g,9,.08,5.4,S.mat('#e7dfcd','stone'),0,.0,wall+2.6);
    S.box(g,14,6.4,.3,S.mat(tone,'stone'),0,3.2,wall-.15);
    S.box(g,14,.22,.12,S.mat('#c9b792','stone'),0,.11,wall+.05);
    for(const x of [-4.6,4.6]){S.tube(g,.24,.28,6,S.mat('#f3ecdd','stone'),x,3,wall+.4);S.box(g,.72,.2,.72,S.mat('#c9b792','stone'),x,.1,wall+.4);}
    if(crucifix){
      const cross=g.userData.crucifix=S.group(g,0,crucifix===true?2.75:crucifix,wall+.06);
      S.box(cross,.12,1.7,.08,S.mat(DARK,'wood'));S.box(cross,.95,.12,.08,S.mat(DARK,'wood'),0,.38,0);
      corpus(S,cross,.95,.06);
    }
    if(windows)for(const x of [-2.35,2.35]){
      const glass=S.picture(128,256,(c,w,h)=>{
        const hues=['#2c6fb0','#c8433a','#e2b03c','#3b8f5a','#7a4c9c','#3a9db8'];
        for(let r=0;r<8;r++)for(let i=0;i<4;i++){c.fillStyle=hues[(r*3+i*5+(x>0?2:0))%6];c.fillRect(i*w/4,r*h/8,w/4,h/8);}
        c.fillStyle='#fff3c9';c.beginPath();c.arc(w/2,h*.36,30,0,7);c.fill();c.fillStyle='#c8433a';c.fillRect(w/2-6,h*.24,12,h*.46);c.fillRect(w/2-28,h*.33,56,12);
        c.strokeStyle='#3b3226';c.lineWidth=4;for(let r=0;r<=8;r++){c.beginPath();c.moveTo(0,r*h/8);c.lineTo(w,r*h/8);c.stroke();}
        for(let i=0;i<=4;i++){c.beginPath();c.moveTo(i*w/4,0);c.lineTo(i*w/4,h);c.stroke();}
      });
      const pane=S.ownMat({map:glass});(S.scene.userData.panes=S.scene.userData.panes||[]).push(pane);
      S.box(g,1.12,2.42,.05,S.mat('#c9b792','stone'),x,2.7,wall+.02);S.part(g,new THREE.PlaneGeometry(.94,2.2),pane,x,2.7,wall+.06);
    }
    return g;
  }
  function corpus(S,parent,size,z){
    const skin=S.mat('#d9b491','matt'),g=S.group(parent,0,.38*size,z);g.scale.setScalar(size);
    S.ball(g,.075,skin,0,.1,.04);S.box(g,.17,.36,.08,skin,0,-.18,.03);S.box(g,.19,.13,.1,S.mat(LINEN,'cloth'),0,-.36,.035);
    S.box(g,.11,.46,.08,skin,0,-.64,.03);
    for(const s of [-1,1])S.tube(g,.026,.032,.42,skin,s*.24,.05,.03,0,0,s*-1.28);
  }

  // ---------- objects (standing on y=0; books lie flat, as the figures expect to hold them) ----------
  function book(S,colour,emblem){
    const g=S.group(null);
    S.box(g,.37,.06,.49,S.mat('#f3e9cf','matt'),.008,.037,0);
    S.box(g,.4,.013,.52,S.mat(colour,'cloth'),0,.007,0);S.box(g,.4,.013,.52,S.mat(colour,'cloth'),0,.071,0);S.box(g,.014,.075,.52,S.mat(colour,'cloth'),-.197,.038,0);
    const gold=S.mat('#f0c85a','gold');
    if(emblem==='cross'){S.box(g,.035,.01,.26,gold,0,.08,0);S.box(g,.16,.01,.035,gold,0,.08,-.05);}
    if(emblem==='lines'){for(let i=0;i<3;i++)S.box(g,.24,.01,.022,gold,0,.08,-.12+i*.08);S.box(g,.12,.01,.022,gold,0,.08,.14);}
    if(emblem==='jewel'){
      S.box(g,.045,.012,.34,gold,0,.08,0);S.box(g,.23,.012,.045,gold,0,.08,-.05);
      for(const x of [-.14,.14])for(const z of [-.19,.19])S.ball(g,.024,S.mat(RED,'matt'),x,.08,z);
      S.ball(g,.03,S.mat('#2f5fa8','matt'),0,.085,-.05);
    }
    for(const [x,c] of [[-.05,GREEN],[.02,'#c9a13e']])S.box(g,.02,.006,.12,S.mat(c,'cloth'),x,.03,.29);
    g.userData.rest=1.05;return g;
  }
  const cupShape=[[0,0],[.105,0],[.1,.02],[.03,.055],[.022,.1],[.042,.13],[.022,.16],[.03,.18],[.082,.235],[.098,.35],[.09,.35],[.072,.25],[0,.21]];
  const Props={
    lectionary:S=>book(S,'#2c6e68','lines'),
    missal:S=>book(S,'#a5322c','cross'),
    gospels:S=>book(S,'#d3a33a','jewel'),
    cup(S,wine=false){const g=S.group(null);S.lathe(g,cupShape,S.mat(GOLD,'gold'));if(wine)S.tube(g,.084,.08,.008,S.mat('#6d1420','matt'),0,.3,0);return g;},
    paten(S,bread=true){
      const g=S.group(null);S.lathe(g,[[0,.004],[.08,.004],[.15,.022],[.15,.028],[.08,.012],[0,.012]],S.mat(GOLD,'gold'));
      if(bread)S.tube(g,.085,.085,.01,S.mat('#fbf3dc','matt'),0,.022,0);return g;
    },
    // Chalice as prepared: purificator over the cup, paten, and the stiff linen pall on top.
    chalice(S){
      const g=Props.cup(S);
      S.box(g,.09,.006,.32,S.mat(LINEN,'cloth'),0,.356,0);for(const z of [-1,1])S.box(g,.09,.13,.006,S.mat(LINEN,'cloth'),0,.295,z*.16);
      const p=Props.paten(S,false);p.position.y=.358;g.add(p);
      S.box(g,.2,.014,.2,S.mat(LINEN,'cloth'),0,.395,0);S.box(g,.02,.004,.09,S.mat(RED,'cloth'),0,.404,0);S.box(g,.09,.004,.02,S.mat(RED,'cloth'),0,.404,0);
      return g;
    },
    chalice2(S){
      const g=Props.cup(S),two=Props.cup(S);g.children.forEach(c=>{c.position.x=-.12;});two.position.x=.12;g.add(two);return g;
    },
    ciborium(S,open=false){
      const g=S.group(null),gold=S.mat(GOLD,'gold');
      S.lathe(g,[[0,0],[.1,0],[.095,.02],[.028,.05],[.024,.11],[.045,.135],[.05,.15],[.14,.19],[.15,.28],[.14,.28],[.12,.2],[0,.18]],gold);
      if(open){for(let i=0;i<7;i++)S.tube(g,.04,.04,.008,S.mat('#fbf3dc','matt'),Math.cos(i)*.06,.24+i*.004,Math.sin(i*2.1)*.06,.2,0,.15);}
      else{S.lathe(g,[[0,.09],[.03,.085],[.12,.035],[.155,.0]],gold,0,.28,0);S.box(g,.016,.1,.016,gold,0,.42,0);S.box(g,.06,.016,.016,gold,0,.435,0);}
      return g;
    },
    cruet(S,liquid){
      const g=S.group(null);
      S.lathe(g,[[0,0],[.075,0],[.095,.06],[.085,.15],[.035,.22],[.032,.27],[.05,.3]],S.mat('#e4f1f5','glass'));
      S.lathe(g,[[0,.008],[.068,.008],[.086,.06],[.08,.13],[0,.13]],S.mat(liquid,'matt'));
      S.ring(g,.05,.011,S.mat('#cfe2e8','silver'),.1,.16,0);S.ball(g,.028,S.mat(GOLD,'gold'),0,.32,0);return g;
    },
    water:S=>Props.cruet(S,'#6fb7dd'),wine:S=>Props.cruet(S,'#8f2036'),
    cruets(S){const g=S.group(null),a=Props.water(S),b=Props.wine(S);a.position.x=-.13;b.position.x=.13;g.add(a,b);S.tube(g,.26,.24,.02,S.mat('#cfd6da','silver'),0,-.012,0);return g;},
    // A pole cross, with the figure of Christ crucified.
    procCross(S,h=1.9){
      const g=S.group(null),gold=S.mat(GOLD,'gold');
      S.tube(g,.022,.024,h-.5,S.mat(WOOD,'wood'),0,(h-.5)/2,0);S.ball(g,.05,gold,0,h-.5,0);
      S.box(g,.05,.56,.035,gold,0,h-.22,0);S.box(g,.38,.05,.035,gold,0,h-.14,0);corpusOn(S,g,h-.14);return g;
    },
    altarCross(S){
      const g=S.group(null),gold=S.mat(GOLD,'gold');
      S.lathe(g,[[0,0],[.13,0],[.12,.03],[.03,.07],[.022,.2],[0,.2]],gold);S.box(g,.045,.56,.03,gold,0,.45,0);S.box(g,.32,.045,.03,gold,0,.53,0);corpusOn(S,g,.53);return g;
    },
    candle(S,h=.3,lit=true,light=false){
      const g=S.group(null);
      S.lathe(g,[[0,0],[.085,0],[.08,.02],[.022,.05],[.02,.2],[.05,.23],[.05,.24],[0,.24]],S.mat(GOLD,'gold'));
      S.tube(g,.032,.034,h,S.mat('#fff7e2','matt'),0,.24+h/2,0);
      if(lit)g.userData.flame=flame(S,g,.24+h,.8,light);return g;
    },
    procCandles(S){const g=S.group(null);for(const x of [-.13,.13]){const c=Props.candle(S);c.position.x=x;g.add(c);}return g;},
    // The thurible hangs from its ring at y=0.
    thuribleHang(S,open=false,chain=.62){
      const g=S.group(null),gold=S.mat(GOLD,'gold');
      S.ring(g,.03,.008,gold,0,0,0);
      for(let i=0;i<3;i++){
        const a=i*2.094,to=S.V(Math.cos(a)*.1,-chain,Math.sin(a)*.1),c=S.tube(g,.005,.005,to.length(),S.mat('#c9b27a','gold'),to.x/2,to.y/2,to.z/2);
        c.quaternion.setFromUnitVectors(S.V(0,1,0),to.clone().normalize());
      }
      const bowl=S.group(g,0,-chain-.12,0);
      S.lathe(bowl,[[0,-.1],[.065,-.1],[.06,-.08],[.03,-.055],[.1,.0],[.12,.09],[.125,.12],[.11,.12],[.09,.02],[0,-.01]],gold);
      S.ring(bowl,.122,.012,gold,0,.12,0,Math.PI/2);
      if(!open){S.lathe(bowl,[[.12,.0],[.105,.07],[.06,.13],[.05,.17],[.02,.21],[0,.22]],gold,0,.125,0);S.ball(bowl,.022,gold,0,.36,0);}
      g.userData.bowl=bowl;return g;
    },
    thurible(S){
      const g=S.group(null),t=Props.thuribleHang(S,false,.34);t.position.set(-.1,.57,0);g.add(t);
      const b=Props.boat(S);b.position.set(.17,0,.02);g.add(b);return g;
    },
    boat(S){
      const g=S.group(null),gold=S.mat(GOLD,'gold');
      S.lathe(g,[[0,0],[.065,0],[.06,.015],[.018,.035],[.016,.08],[0,.08]],gold);const hull=S.ball(g,.1,gold,0,.12,0);hull.scale.set(1.35,.5,.75);return g;
    },
    aspersory(S){
      const g=S.group(null),silver=S.mat('#cfd6da','silver');
      S.lathe(g,[[0,0],[.08,0],[.12,.06],[.125,.14],[.14,.16],[.125,.16],[.11,.06],[0,.03]],silver);S.tube(g,.108,.1,.006,S.mat('#7fbfe0','matt'),0,.12,0);
      S.ring(g,.13,.008,silver,0,.18,0);S.tube(g,.012,.012,.3,silver,.07,.24,0,0,0,-.45);S.ball(g,.035,silver,.14,.38,0);return g;
    },
    // ---------- things for the Priest to put on, hanging from y=1 ----------
    alb(S){
      const g=S.group(null),white=S.mat('#fbfaf5','cloth');S.tube(g,.007,.007,.1,S.mat('#7b7f84','silver'),0,.97,0);
      S.lathe(g,[[.07,.92],[.17,.86],[.19,.6],[.24,.02],[.22,.02]],white).scale.z=.42;for(const s of [-1,1])S.tube(g,.055,.075,.44,white,s*.235,.67,0,0,0,s*.24);
      S.ring(g,.07,.012,S.mat('#e6e2d4','cloth'),0,.92,0,Math.PI/2).scale.y=.6;for(const x of [-.09,0,.09])S.box(g,.006,.66,.004,S.mat('#dedacb','cloth'),x,.4,.1-Math.abs(x)*.2,-.02);return g;
    },
    // ---------- after Mass ----------
    linenPile(S){
      const g=S.group(null);[['#fdfbf4',0],['#f1ede0',.35],['#fdfbf4',-.2]].forEach(([c,r],i)=>S.box(g,.34-i*.02,.035,.26,S.mat(c,'cloth'),0,.02+i*.038,0,0,r));
      S.box(g,.02,.005,.1,S.mat(RED,'cloth'),0,.117,0,0,-.2);S.box(g,.1,.005,.02,S.mat(RED,'cloth'),0,.117,0,0,-.2);g.userData.rest=.45;return g;
    },
    rinseBowl(S){
      const g=S.group(null);S.lathe(g,[[0,0],[.12,0],[.2,.14],[.215,.15],[.19,.14],[.11,.02],[0,.02]],S.mat('#f4f7f7','matt'));S.tube(g,.18,.17,.008,S.mat('#a9d6ea','matt'),0,.11,0);
      S.box(g,.16,.03,.1,S.mat(LINEN,'cloth'),.03,.125,.02,.15,.4,.1);S.box(g,.1,.14,.012,S.mat(LINEN,'cloth'),-.16,.13,.1,-.2,-.6,.1);return g;
    },
    vase(S){
      const g=S.group(null);S.lathe(g,[[0,0],[.075,0],[.1,.1],[.06,.24],[.08,.29]],S.mat('#bfe0ea','glass'));S.lathe(g,[[0,.01],[.07,.01],[.092,.1],[.075,.16],[0,.16]],S.mat('#a9bd8d','matt'));
      for(const [x,z,c] of [[-.09,.02,'#c9a07c'],[.08,.03,'#b98a6a'],[.01,-.06,'#d2b18c']]){const t=S.tube(g,.007,.007,.3,S.mat('#7d8a4a','matt'),x*.7,.33,z,0,0,-x*3.6);t.castShadow=false;S.ball(g,.04,S.mat(c,'matt'),x*1.7,.46,z).scale.y=.7;}return g;
    },
    papers(S){
      const g=S.group(null),print=S.picture(96,128,(c,w,h)=>{c.fillStyle='#fffdf6';c.fillRect(0,0,w,h);c.fillStyle='#34507e';c.fillRect(8,8,80,16);c.fillStyle='#9a968a';for(let y=34;y<120;y+=9)c.fillRect(8,y,y%2?80:66,3);});
      for(let i=0;i<4;i++)S.box(g,.27,.014,.36,S.mat('#f6f1e2','matt'),(i%2)*.012,.008+i*.015,0,0,i*.1-.15);
      S.part(g,new THREE.PlaneGeometry(.27,.36),S.ownMat({map:print}),.012,.062,0,-Math.PI/2,0,.15);g.userData.rest=.6;return g;
    },
    hotCoals(S){
      const g=S.group(null),t=Props.thuribleHang(S,true,.34);t.position.y=.56;g.add(t);
      for(const [x,z] of [[-.04,.02],[.045,.0],[.0,-.05]])S.part(g,new THREE.CylinderGeometry(.036,.038,.03,14),S.ownMat({color:'#ff6a24',toneMapped:false}),x,.2,z);return g;
    },
    // A round coal with a dish in the top, and tongs. The coal is held at the origin; the handle comes to the player.
    coal(S,m){const g=S.group(null);S.part(g,new THREE.CylinderGeometry(.085,.09,.055,26),m);S.ring(g,.055,.011,m,0,.028,0,Math.PI/2);return g;},
    // A coal that catches from one edge: the glow starts at the edge that is in the flame (its near edge, +z) and creeps
    // over it. `heat(h)`: 0 is black, 1 has caught all over, and beyond that it turns to ash.
    ember(S){
      const g=S.group(null),m=S.ownMat({color:'#34302d',roughness:.95},false),now={heat:{value:0},time:{value:0}};
      m.onBeforeCompile=shader=>{
        shader.uniforms.uHeat=now.heat;shader.uniforms.uTime=now.time;
        shader.vertexShader='varying vec3 vCoal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCoal=position;');
        shader.fragmentShader=`varying vec3 vCoal;uniform float uHeat;uniform float uTime;
          float coalHash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
          float coalNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
            return mix(mix(mix(coalHash(i),coalHash(i+vec3(1,0,0)),f.x),mix(coalHash(i+vec3(0,1,0)),coalHash(i+vec3(1,1,0)),f.x),f.y),
              mix(mix(coalHash(i+vec3(0,0,1)),coalHash(i+vec3(1,0,1)),f.x),mix(coalHash(i+vec3(0,1,1)),coalHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
          `+shader.fragmentShader
          .replace('#include <color_fragment>',`#include <color_fragment>
            float grain=coalNoise(vCoal*70.)*.6+coalNoise(vCoal*190.)*.4,far=length(vCoal-vec3(0.,0.,.088))/.18;
            float hot=clamp((uHeat*1.4-far-grain*.22)/.34,0.,1.),ash=clamp((uHeat*1.05-far*.45-.62-grain*.25)*2.2,0.,1.);
            diffuseColor.rgb*=.7+grain*.7;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.42,.38),ash*.75);`)
          .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
            float breath=.88+.12*sin(uTime*3.+grain*9.);
            vec3 ember=mix(vec3(.3,.012,.0),vec3(1.,.17,.012),smoothstep(.1,.6,hot));ember=mix(ember,vec3(1.,.3,.035),smoothstep(.6,1.,hot)*(1.-ash*.6));
            totalEmissiveRadiance+=ember*smoothstep(0.,.25,hot)*(.4+hot*.5)*(1.-.72*smoothstep(.4,.7,grain))*(1.-ash*.45)*breath;`);
      };
      S.part(g,new THREE.CylinderGeometry(.085,.09,.055,36,3),m);S.part(g,new THREE.TorusGeometry(.055,.011,10,36).rotateX(Math.PI/2).translate(0,.028,0),m);
      g.userData.heat=(h,t)=>{now.heat.value=h;now.time.value=t;};return g;
    },
    tongs(S,way){
      const g=S.group(null),steel=S.mat('#b9bec4','silver'),along=way.clone().normalize(),side=new THREE.Vector3(0,1,0).cross(along).normalize();
      for(const s of [-1,1]){
        const from=side.clone().multiplyScalar(s*.088),to=way.clone().addScaledVector(side,s*.022),d=to.clone().sub(from);
        const rod=S.tube(g,.009,.012,d.length(),steel,0,0,0);rod.position.copy(from).addScaledVector(d,.5);rod.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
        S.box(g,.03,.05,.03,steel,from.x,from.y,from.z);
      }
      return g;
    },
    snuffer(S){
      const g=S.group(null),c=Props.candle(S);c.position.x=-.1;g.add(c);
      S.tube(g,.01,.01,.5,S.mat(WOOD,'wood'),.13,.42,0,0,0,.35);S.lathe(g,[[.05,0],[.02,.07],[0,.08]],S.mat(GOLD,'gold'),.04,.64,0);return g;
    },
    // After Mass: the candles are out.
    procSet(S){
      const g=S.group(null),c=Props.procCross(S,1);g.add(c);for(const x of [-.24,.24]){const k=Props.candle(S,.24,false);k.position.x=x;g.add(k);}return g;
    },
    // Four small bells on one handle, standing on their rims.
    handBell(S){
      const g=S.group(null),gold=S.mat(GOLD,'gold');
      S.tube(g,.017,.021,.15,S.mat(DARK,'wood'),0,.3,0);S.ball(g,.026,gold,0,.385,0);S.lathe(g,[[0,.05],[.05,.045],[.1,.015],[.1,0],[0,.02]],gold,0,.18,0);
      for(let i=0;i<4;i++){
        const a=i*1.571+.785,b=S.group(g,Math.cos(a)*.068,0,Math.sin(a)*.068);
        S.lathe(b,[[.062,.0],[.066,.004],[.052,.035],[.042,.09],[.03,.125],[0,.135]],gold,0,.05,0);S.ball(b,.014,S.mat('#8d6a2a','gold'),0,.05,0);S.tube(b,.006,.006,.03,gold,0,.19,0);
      }
      return g;
    },
    booksPile(S){
      const g=S.group(null);[['#a5322c','cross'],['#2c6e68','lines'],['#d3a33a','jewel']].forEach(([c,e],i)=>{const b=book(S,c,e);b.position.y=i*.082;b.rotation.y=i*.16-.16;g.add(b);});g.userData.rest=.45;return g;
    },
    vessels(S){
      const g=S.group(null),a=Props.cup(S),b=Props.ciborium(S),c=Props.paten(S,false);a.position.x=-.17;b.position.x=.16;c.position.z=.22;g.add(a,b,c);return g;
    },
    linens(S){
      const g=S.group(null);
      S.lathe(g,[[0,0],[.2,0],[.25,.22],[.235,.22],[.19,.02],[0,.02]],S.mat('#b98a55','wood'));
      [['#fdfbf4',-.06,.2],['#f3efe2',.07,.22],['#fdfbf4',0,.26]].forEach(([c,x,y],i)=>S.box(g,.22,.05,.2,S.mat(c,'cloth'),x,y,i*.03-.03,.1,i*.6,.12));
      S.box(g,.02,.006,.08,S.mat(RED,'cloth'),0,.29,.03,.1);S.box(g,.08,.006,.02,S.mat(RED,'cloth'),0,.29,.03,.1);return g;
    },
    bucket(S,colour='#8b949b'){
      const g=S.group(null);
      S.lathe(g,[[0,0],[.15,0],[.2,.28],[.21,.29],[.19,.28],[.14,.02],[0,.02]],S.mat(colour,'silver'));S.tube(g,.18,.17,.02,S.mat('#d9c08a','matt'),0,.22,0);S.ring(g,.2,.008,S.mat(colour,'silver'),0,.3,0,.5);return g;
    },
    ashes(S){const g=Props.bucket(S),t=Props.thuribleHang(S,true,.2);t.scale.setScalar(.9);t.position.set(.1,.72,0);t.rotation.z=.5;g.add(t);return g;},
    coalBin(S){
      const g=S.group(null);S.lathe(g,[[0,0],[.15,0],[.19,.36],[.175,.36],[.14,.02],[0,.02]],S.mat('#4a5b6a','matt'));
      for(const [x,y,z] of [[-.05,.36,.03],[.07,.38,-.02],[.0,.48,.04]])S.part(g,new THREE.DodecahedronGeometry(.055,0),S.ownMat({color:'#ff6a24',toneMapped:false}),x,y,z);
      S.box(g,.2,.16,.004,S.mat('#ece6d8','matt'),0,.17,.172,-.1);return g;
    },
    giftTable(S){const g=S.group(null),t=Furniture.table(S,.95);t.scale.setScalar(.6);g.add(t);const p=Props.paten(S);p.position.set(-.1,.515,0);g.add(p);const w=Props.wine(S);w.scale.setScalar(.7);w.position.set(.15,.515,0);g.add(w);return g;},
    vestments(S,colour=GREEN){
      const g=S.group(null);S.tube(g,.012,.012,.12,S.mat('#7b7f84','silver'),0,.93,0);
      S.lathe(g,[[.1,.86],[.2,.74],[.34,.2],[.36,.05]],S.mat(colour,'cloth')).scale.z=.35;
      S.box(g,.06,.72,.01,S.mat('#e4c36d','gold'),0,.44,.115,-.05);S.box(g,.34,.05,.01,S.mat('#e4c36d','gold'),0,.62,.1);return g;
    },
    dustCover(S){const g=S.group(null),a=Furniture.altar(S);a.scale.setScalar(.45);g.add(a);S.box(g,.9,.03,.42,S.mat('#6f8f77','cloth'),0,.462,0);S.box(g,.9,.18,.012,S.mat('#6f8f77','cloth'),0,.375,.212);return g;},
    lamp(S){
      const g=S.group(null),gold=S.mat(GOLD,'gold');for(let i=0;i<3;i++){const a=i*2.094;S.tube(g,.005,.005,.42,gold,Math.cos(a)*.05,.52,Math.sin(a)*.05,Math.sin(a)*.2,0,-Math.cos(a)*-.2);}
      S.lathe(g,[[0,0],[.03,.02],[.09,.1],[.1,.2],[.09,.2],[.0,.06]],gold,0,.1,0);S.lathe(g,[[.06,0],[.075,.1],[.06,.2]],S.mat('#d8332a','glass'),0,.26,0);flame(S,g,.26,.7,false);S.ball(g,.025,gold,0,.74,0);return g;
    },
    toTabernacle(S){const g=S.group(null),t=Furniture.tabernacle(S);t.scale.setScalar(.6);t.position.x=.12;g.add(t);const c=Props.ciborium(S,true);c.position.set(-.27,.32,.16);g.add(c);return g;},
    pourAway(S){
      const g=S.group(null);S.lathe(g,[[.0,.0],[.2,.02],[.24,.16],[.26,.17],[.22,.03],[0,.0]],S.mat('#dfe6e8','silver'));
      const c=Props.cup(S,true);c.position.set(-.1,.56,0);c.rotation.z=-1.9;g.add(c);S.tube(g,.012,.02,.34,S.mat('#7a1624','matt'),.2,.32,0);return g;
    }
  };
  function corpusOn(S,g,y){corpus(S,S.group(g,0,y-.13,.02),.34,0);}

  // A hand in a sleeve, reaching away from the viewer. side: -1 left, 1 right.
  function hand(S,side,sleeve=GREEN){
    const g=S.group(),skin=S.mat('#e2b696'),along=Math.PI/2;
    if(sleeve){S.tube(g,.078,.095,.26,S.mat(sleeve,'cloth'),0,-.02,.24,along);S.tube(g,.081,.081,.028,S.mat(GOLD,'gold'),0,-.02,.12,along);}
    S.tube(g,.062,.072,sleeve?.13:.36,S.mat(LINEN,'cloth'),0,-.01,sleeve?.05:.17,along);
    S.box(g,.095,.034,.105,skin,0,0,-.085);
    for(let i=0;i<4;i++){const len=.078-(i===3?.018:i===0?.006:0);S.tube(g,.0095,.011,len,skin,(-.033+i*.022)*side,-.005,-.135-len/2,along+.16);}
    const thumb=S.group(g,-.048*side,-.004,-.08);thumb.rotation.set(.18,.48*side,.22*side);S.tube(thumb,.011,.013,.068,skin,0,0,-.03,along);
    return g;
  }

  // Wraps a prop so that its base is at the origin and it is 1 unit across, ready to be shown and flown.
  function item(S,prop){
    const holder=S.group(),tilt=new THREE.Group();holder.add(tilt);tilt.add(prop);
    const b=new THREE.Box3().setFromObject(prop),d=b.getSize(new THREE.Vector3()),c=b.getCenter(new THREE.Vector3());
    prop.position.sub(new THREE.Vector3(c.x,b.min.y,c.z));
    const flat=prop.userData.rest||0;
    holder.userData={tilt,tall:flat?0:d.y,big:Math.max(d.x,flat?d.z:d.y),lean:flat};
    tilt.rotation.x=flat;return holder;
  }
  // Keeps an item turning in front of the player, `px` pixels tall, until it is placed. Its place on the screen
  // (show.fx, show.fy) may be changed, so that it can be dragged.
  function present(S,holder,fx,fy,px){
    const u=holder.userData;
    const show={on:true,grow:0,fx,fy,stop(){show.on=false;}};
    show.frame=dt=>{
      if(!show.on)return;
      show.grow=Math.min(1,show.grow+dt*3.5);
      const {at,scale}=S.inFront(show.fx,show.fy,px),k=scale/u.big*ease(show.grow);
      const up=new THREE.Vector3(0,1,0).applyQuaternion(S.cam.quaternion);
      holder.position.copy(at).addScaledVector(up,-u.tall/2*k);
      holder.scale.setScalar(Math.max(.0001,k));holder.rotation.y=Math.sin(S.clock*1.3)*.45;
    };
    show.frame(0);return show;
  }
  // Things to choose from in the scene. A mouse shows the name of the thing under it, and a click chooses it.
  // A finger cannot hover: the first tap shows the name, and a second tap on the same thing chooses it.
  function picker(S,pick){
    let on=null,byTouch=false;
    function show(x,touch=false){
      if(on===x&&byTouch===touch)return;
      if(on&&on!==x)on.spot.mark('quiet').mark('glow',false).say(on.name);
      on=x;byTouch=touch;
      if(x){x.spot.mark('quiet',false).mark('glow').say(touch?x.name+' \u00B7 tap again':x.name);}
    }
    return {
      get on(){return on;},show,
      // at: an object in the scene that the name stays with.
      add(object,name,at,id){
        const x={id,object,name};
        x.spot=S.spot(at,name,()=>{show(null);pick(x);},{kind:'place name quiet',aria:name});x.spot.loose=true;
        x.spot.el.onfocus=()=>{if(x.spot.el.matches(':focus-visible'))show(x);};x.spot.el.onblur=()=>{if(on===x)show(null);};
        S.tap(object,()=>{});object.userData.choice=x;return x;
      },
      hover(hit){show(hit?.object.userData.choice||null);},
      tap(hit,pointer){
        const x=hit?.object.userData.choice;
        if(!x){show(null);return false;}
        if(pointer==='mouse'||on===x&&byTouch){show(null);pick(x);}else show(x,true);
        return true;
      }
    };
  }
  return {create,flame,church,hand,Furniture,Props,item,present,picker};
})();
