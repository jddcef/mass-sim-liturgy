'use strict';

// Pure 1:1-metre spatial coordinate mapping and polygon-clipped pew layout
// for real Archdiocese of Cape Town parishes (zero DOM or Three.js dependencies).
const RealParishSpace=(()=>{
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

  function polygonBounds(poly){
    let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity;
    for(const [x,z] of poly){
      if(x<xmin)xmin=x;
      if(x>xmax)xmax=x;
      if(z<zmin)zmin=z;
      if(z>zmax)zmax=z;
    }
    return {xmin,xmax,zmin,zmax,width:xmax-xmin,length:zmax-zmin};
  }

  function pointInPolygon(x,z,poly){
    let inside=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const xi=poly[i][0],zi=poly[i][1];
      const xj=poly[j][0],zj=poly[j][1];
      if(((zi>z)!==(zj>z))&&(x<(xj-xi)*(z-zi)/((zj-zi)||1e-12)+xi)){
        inside=!inside;
      }
    }
    return inside;
  }

  function horizontalSpans(poly,z){
    const xs=[];
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const x0=poly[j][0],z0=poly[j][1];
      const x1=poly[i][0],z1=poly[i][1];
      if((z0<=z&&z1>z)||(z1<=z&&z0>z)){
        xs.push(x0+(z-z0)*(x1-x0)/(z1-z0));
      }
    }
    xs.sort((a,b)=>a-b);
    const spans=[];
    for(let i=0;i+1<xs.length;i+=2){
      if(xs[i+1]-xs[i]>0.05)spans.push([xs[i],xs[i+1]]);
    }
    return spans;
  }

  function spanAt(poly,z,fallbackCenter,fallbackHalf){
    const spans=horizontalSpans(poly,z);
    if(!spans.length)return [fallbackCenter-fallbackHalf,fallbackCenter+fallbackHalf];
    let best=spans.find(([a,b])=>fallbackCenter>=a&&fallbackCenter<=b);
    if(!best)best=spans.reduce((acc,cur)=>(cur[1]-cur[0])>(acc[1]-acc[0])?cur:acc);
    return best;
  }

  function create(parish){
    const poly=parish.polygon;
    const b=polygonBounds(poly);
    const wallInset=0.45;
    const zBack=b.zmin+wallInset;
    const zFront=b.zmax-wallInset;
    const interiorLength=Math.max(4.5,zFront-zBack);
    const sanctuaryDepth=clamp(interiorLength*0.30,Math.min(5.2,interiorLength*0.42),11.0);
    const zStep=zBack+sanctuaryDepth;

    // Sample interior sanctuary cross-sections to find main sanctuary width & centerline.
    const rawCenter=(b.xmin+b.xmax)*0.5;
    let sancInL=-Infinity,sancInR=Infinity;
    const sancMids=[],sancWidths=[];
    for(let k=0;k<5;k++){
      const tz=zBack+0.45+(k/4)*Math.max(1.0,sanctuaryDepth-0.8);
      const [a,c]=spanAt(poly,tz,rawCenter,b.width*0.42);
      if(c-a>1.5){
        sancInL=Math.max(sancInL,a+0.55);
        sancInR=Math.min(sancInR,c-0.55);
        sancMids.push((a+c)*0.5);
        if(k>=1)sancWidths.push(c-a-1.1);
      }
    }
    if(!Number.isFinite(sancInL)||!Number.isFinite(sancInR)||sancInR-sancInL<2.4){
      const [a,c]=spanAt(poly,(zBack+zStep)*0.5,rawCenter,b.width*0.4);
      sancInL=a+0.45;
      sancInR=c-0.45;
    }
    const sancCenterX=sancMids.length?sancMids.reduce((s,v)=>s+v,0)/sancMids.length:(sancInL+sancInR)*0.5;
    sancWidths.sort((a,b)=>a-b);
    const bodyWidth=sancWidths.length?sancWidths[Math.floor(sancWidths.length/2)]:(sancInR-sancInL);
    const sancWidth=Math.max(3.4,bodyWidth);
    const sancUsableHalf=Math.min(sancWidth*0.5,10.5);

    // Sample nave cross-sections for main aisle centerline and outer right wall for sacristy annex.
    const naveMids=[];
    let naveMaxWidth=sancWidth;
    for(let k=0;k<5;k++){
      const tz=zStep+0.8+(k/4)*Math.max(1.5,zFront-zStep-1.6);
      const [a,c]=spanAt(poly,tz,sancCenterX,b.width*0.42);
      if(c-a>2.0){
        naveMids.push((a+c)*0.5);
        naveMaxWidth=Math.max(naveMaxWidth,c-a);
      }
    }
    naveMids.sort((x,y)=>x-y);
    const naveCenterX=naveMids.length?naveMids[Math.floor(naveMids.length/2)]:sancCenterX;

    let sancOuterRight=b.xmin+b.width*0.5;
    for(let k=0;k<5;k++){
      const tz=zBack+0.4+(k/4)*Math.max(1.0,sanctuaryDepth-0.6);
      const [,c]=spanAt(poly,tz,sancCenterX,b.width*0.45);
      if(c>sancOuterRight)sancOuterRight=c;
    }
    sancOuterRight=Math.max(sancOuterRight,sancInR+0.55);

    const maxDim=Math.max(b.width,b.length);
    return {
      slug:parish.slug,
      polygon:poly,
      bounds:b,
      wallInset,
      zBack,
      zStep,
      zFront,
      zSancStart:zBack+0.35,
      zNaveEnd:zFront-0.35,
      interiorLength,
      sanctuaryDepth,
      sancCenterX,
      sancWidth,
      sancUsableHalf,
      sancOuterRight,
      naveCenterX,
      naveMaxWidth,
      altarScale:clamp(sancWidth/12.5,0.42,1.0),
      shadowExtent:Math.max(15,maxDim*0.65),
      cameraScale:Math.max(1,maxDim/22)
    };
  }

  function planZToWorldZ(py,space){
    if(py<=300){
      return space.zSancStart+((py-12)/(300-12))*(space.zStep-space.zSancStart);
    }
    if(py<=868){
      return space.zStep+((py-300)/(868-300))*(space.zNaveEnd-space.zStep);
    }
    return space.zNaveEnd+(py-868)*0.025;
  }

  function worldZToPlanZ(wz,space){
    if(wz<=space.zStep){
      return 12+((wz-space.zSancStart)/(space.zStep-space.zSancStart))*(300-12);
    }
    if(wz<=space.zNaveEnd+1e-9){
      return Math.min(868,300+((wz-space.zStep)/(space.zNaveEnd-space.zStep))*(868-300));
    }
    return 868+(wz-space.zNaveEnd)/0.025;
  }

  function xSpanForPlanY(py,wz,space){
    const zClamped=clamp(wz,space.zSancStart,space.zNaveEnd-0.2);
    const [rawL,rawR]=spanAt(space.polygon,zClamped,py<=300?space.sancCenterX:space.naveCenterX,space.sancUsableHalf);
    const pad=0.55;
    const mid=(rawL+rawR)*0.5;
    const maxHalf=py<=300?space.sancUsableHalf:14.0;
    const half=clamp((rawR-rawL)*0.5-pad,1.7,maxHalf);
    const l=mid-half,r=mid+half;
    if(py>868){
      const outBlend=clamp((py-868)/52,0,1);
      const oL=space.naveCenterX-11.5,oR=space.naveCenterX+11.5;
      return [l+outBlend*(oL-l),r+outBlend*(oR-r)];
    }
    return [l,r];
  }

  // Beyond 960 the plan means the sacristy. Where the nave reaches further right than xSpanForPlanY allows, or has a wing
  // there past a gap, its last strip (950-960) covers all the rest up to the last wall, so that every seat is on the plan.
  const EDGE=950;
  function wideEdge(py,wz,space,xL,xR){
    if(py<=300||py>868)return null;
    const z=clamp(wz,space.zSancStart,space.zNaveEnd-0.2);
    const wall=Math.max(-Infinity,...horizontalSpans(space.polygon,z).map(span=>span[1]))-0.55;
    return wall>xR+1e-6?{from:xL+((EDGE-40)/(960-40))*(xR-xL),to:wall}:null;
  }

  function planToWorld(planXY,space){
    const px=planXY[0],py=planXY[1];
    if(px>960){
      const doorZ=planZToWorldZ(215,space);
      return [space.sancOuterRight+0.45+(px-960)*0.025,doorZ+(py-215)*0.025];
    }
    const wz=planZToWorldZ(py,space);
    const [xL,xR]=xSpanForPlanY(py,wz,space);
    const edge=px>EDGE?wideEdge(py,wz,space,xL,xR):null;
    const wx=edge?edge.from+((px-EDGE)/(960-EDGE))*(edge.to-edge.from):xL+((px-40)/(960-40))*(xR-xL);
    return [wx,wz];
  }

  function worldToPlan(wx,wz,space){
    const py=worldZToPlanZ(wz,space);
    const [xL,xR]=xSpanForPlanY(py,wz,space);
    let px=40+((wx-xL)/Math.max(0.01,xR-xL))*(960-40);
    const edge=px>EDGE?wideEdge(py,wz,space,xL,xR):null;
    if(edge&&wx<=edge.to+1e-6)px=EDGE+((wx-edge.from)/(edge.to-edge.from))*(960-EDGE);
    // The nave can reach further right than the sanctuary, so the main floor comes before the sacristy.
    if(px>960.01&&wx>space.sancOuterRight+0.45){
      const doorZ=planZToWorldZ(215,space);
      return [960+(wx-(space.sancOuterRight+0.45))/0.025,215+(wz-doorZ)/0.025];
    }
    return [px,py];
  }

  // The plan point nearest to p, within `reach` metres, where a fixture and the people round it fit inside the walls and
  // clear of the boxes [left,right,back,front] of other furniture; null when there is none.
  // room: metres needed to the left, to the right, behind and in front, and how far it stays behind the step.
  function fitInside(p,space,[left,right,behind,before,step],boxes=[],reach=3){
    const at=planToWorld(p,space);
    const fits=(x,z)=>z+step<=space.zStep&&[x-left,x,x+right].every(px=>[z-behind,z,z+before].every(pz=>pointInPolygon(px,pz,space.polygon)))&&
      !boxes.some(([l,r,b,f])=>x-left<r&&x+right>l&&z-behind<f&&z+before>b);
    if(fits(...at))return p;
    for(let far=.05;far<=reach;far+=.05)for(let i=0;i<24;i++){
      const x=at[0]+far*Math.cos(i*Math.PI/12),z=at[1]+far*Math.sin(i*Math.PI/12);
      if(!fits(x,z))continue;
      // Where the walls step in or out, a spot beside the step has no place of its own on the plan.
      const plan=worldToPlan(x,z,space),back=planToWorld(plan,space);
      if(Math.hypot(back[0]-x,back[1]-z)<.02)return plan;
    }
    return null;
  }

  function generatePews(space,naveStyle='aisles'){
    const pews=[];
    const seats=[];
    const zStart=space.zStep+1.55;
    const zEnd=space.zNaveEnd-1.45;
    const rowPitch=0.95;
    const aisleHalf=clamp(space.naveMaxWidth*0.075,0.85,1.35);
    const sideMargin=naveStyle==='full'?0.60:clamp(space.naveMaxWidth*0.07,0.75,1.45);
    const seatSpacing=0.62;

    const addBench=(x0,x1,z,side,row)=>{
      const bw=x1-x0;
      if(bw<1.1)return;
      const cx=(x0+x1)*0.5;
      if(!pointInPolygon(cx,z,space.polygon))return;
      pews.push({x:cx,z,width:bw,side,row});
      const count=Math.max(1,Math.floor((bw-0.25)/seatSpacing));
      for(let s=0;s<count;s++){
        const sx=cx-bw*0.5+0.25+(s+0.5)*((bw-0.5)/count);
        if(pointInPolygon(sx,z,space.polygon)){
          seats.push({x:sx,z,row,side});
        }
      }
    };

    let row=0;
    for(let z=zStart;z<=zEnd;z+=rowPitch,row++){
      const spans=horizontalSpans(space.polygon,z);
      for(const [rawL,rawR] of spans){
        const inL=rawL+sideMargin;
        const inR=rawR-sideMargin;
        if(inR-inL<2.6)continue;

        const leftEnd=Math.min(inR,space.naveCenterX-aisleHalf);
        const rightStart=Math.max(inL,space.naveCenterX+aisleHalf);

        for(const [side,a,b] of [['left',inL,leftEnd],['right',rightStart,inR]]){
          const span=b-a;
          if(span<1.1)continue;
          if(span>6.8){
            // Wide nave: split into inner nave block + side-aisle block separated by a 1.1m aisle.
            const innerW=Math.min(5.2,span*0.56);
            if(side==='left'){
              addBench(b-innerW,b,z,side,row);
              addBench(a,b-innerW-1.05,z,side,row);
            }else{
              addBench(a,a+innerW,z,side,row);
              addBench(a+innerW+1.05,b,z,side,row);
            }
          }else{
            addBench(a,b,z,side,row);
          }
        }
      }
    }
    return {pews,seats};
  }

  return {polygonBounds,pointInPolygon,horizontalSpans,spanAt,create,planToWorld,worldToPlan,fitInside,generatePews};
})();

if(typeof module!=='undefined')module.exports={RealParishSpace};
