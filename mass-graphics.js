'use strict';
// Graphics detail levels shared by the 3D explorer and the game. Pure: tested in Node.
// "auto" starts from device hints, then AutoDetailTuner measures real frames and moves along AUTO_STEPS.
// Standard and higher use local surface textures.
// Each level above High adds one large step in graphics cost (see mass-realism.js):
//   Ultra: 1024-pixel textures with normal and roughness maps, clear-coated marble and wood,
//          reflections captured from the church, 4096 shadows, smoother curves, glowing flames and glass.
//   Realistic: adds candlelight, window light shafts and post-processing (ambient occlusion, bloom,
//          filmic colour) on a floating-point, multisampled frame.
//   Cinematic: renders that frame at twice the width and height (supersampling) with finer occlusion.
// Optional providers for High and above can return a cleanup function for switching back down.

const GRAPHICS_KEY='massGraphics';
const ULTRA_DETAIL={shadows:true,shadowSize:4096,crowd:1,antialias:true,textures:true,textureSize:1024,
  anisotropy:16,normalMaps:true,physical:true,reflections:'scene',glow:true,smooth:true};
const GRAPHICS_PROFILES={
  low:{id:'low',rank:0,name:'Low (fast, sparse congregation)',pixelRatio:1,shadows:false,shadowSize:512,crowd:.2,antialias:false,textures:false},
  standard:{id:'standard',rank:1,name:'Standard (textured, half congregation)',pixelRatio:2,shadows:true,shadowSize:1024,crowd:.5,antialias:true,textures:true,textureSize:256},
  high:{id:'high',rank:2,name:'High (sharper textures, three-quarter congregation)',pixelRatio:3,shadows:true,shadowSize:2048,crowd:.75,antialias:true,textures:true,textureSize:512},
  ultra:{id:'ultra',rank:3,name:'Ultra (detailed materials, reflections and glow)',pixelRatio:3,...ULTRA_DETAIL,lights:0,shafts:false,post:null},
  realistic:{id:'realistic',rank:4,name:'Realistic (candlelight, ambient occlusion and bloom; strong graphics card)',pixelRatio:3,...ULTRA_DETAIL,
    lights:6,shafts:true,
    post:{msaa:4,renderScale:1,exposure:.95,vignette:.24,grain:.012,
      ao:{samples:12,scale:.5,radius:.45,bias:.025,strength:.9},
      bloom:{levels:5,threshold:1.8,knee:.5,strength:.5}}},
  cinematic:{id:'cinematic',rank:5,name:'Cinematic (supersampled; very strong graphics card)',pixelRatio:3,...ULTRA_DETAIL,
    lights:10,shafts:true,
    post:{msaa:2,renderScale:2,exposure:.95,vignette:.24,grain:.01,
      ao:{samples:24,scale:.5,radius:.45,bias:.02,strength:.95},
      bloom:{levels:6,threshold:1.8,knee:.5,strength:.55}}}
};
// What Auto may use, cheapest first. "people" is the figure level while People is also on Auto.
// Medium exists only here: sharper and fuller than Low, without the cost of shadows and textures.
const AUTO_STEPS=[
  {...GRAPHICS_PROFILES.low,label:'Fastest',people:'blocks'},
  {...GRAPHICS_PROFILES.low,label:'Low',people:'simple'},
  {...GRAPHICS_PROFILES.low,label:'Medium',people:'natural',pixelRatio:1.5,crowd:.35,antialias:true},
  {...GRAPHICS_PROFILES.standard,label:'Standard',people:'natural'}
];
function autoStartStep(device={}){
  const memory=device.deviceMemory,cores=device.cores;
  const short=Math.min(device.width||1280,device.height||800);
  if((memory&&memory<=2)||(cores&&cores<=2))return 0;
  return short<520?2:3;
}
function chooseGraphicsProfile(choice='auto',device={}){
  return GRAPHICS_PROFILES[choice]||AUTO_STEPS[autoStartStep(device)];
}
// Which congregation members stay visible for a crowd share (deterministic, spread evenly).
function crowdVisible(index,share){
  if(share>=1)return true;
  return Math.floor((index+1)*share)>Math.floor(index*share);
}
const GRAPHICS_CHECK_CANDIDATES=[
  {detail:'low',people:'blocks'},{detail:'low',people:'simple'},
  {detail:'standard',people:'simple'},{detail:'standard',people:'natural'},
  {detail:'high',people:'natural'},{detail:'ultra',people:'detailed'},
  {detail:'realistic',people:'lifelike'},{detail:'cinematic',people:'lifelike'}
];
const GRAPHICS_FRAME_BUDGET=25;
function frameTimeSummary(samples){
  if(!samples.length||samples.some(value=>!Number.isFinite(value)||value<=0))throw new Error('Frame samples must be positive finite milliseconds.');
  const sorted=[...samples].sort((a,b)=>a-b),median=sorted[Math.floor(sorted.length/2)];
  const p90=sorted[Math.ceil(sorted.length*.9)-1];
  return {median,p90,fps:1000/median,smooth:p90<=GRAPHICS_FRAME_BUDGET};
}
// Silent counterpart of the performance check, for Auto. Fed every frame time while the app is in use,
// it climbs when frames are comfortably fast and drops when they are slow. A step that proved too slow is
// not tried again, so it settles instead of swinging back and forth.
const AUTO_SLOW_MS=28,AUTO_SETTLE_MS=1500,AUTO_WINDOW_MS=2500;
class AutoDetailTuner{
  constructor({step=0,ceiling=AUTO_STEPS.length-1}={}){
    const last=AUTO_STEPS.length-1,clamp=value=>Math.max(0,Math.min(last,Math.round(Number(value))||0));
    this.ceiling=clamp(ceiling);this.step=Math.min(clamp(step),this.ceiling);
    this.proven=-1;this.slowRuns=0;this.dropped=null;this.capMs=0;this.saved=null;
    this.tooSlow=this.ceiling<last?this.ceiling+1:null;
    this.reset();
  }
  reset(){this.samples=[];this.elapsed=0;this.settle=AUTO_SETTLE_MS;}
  move(step){this.step=step;this.slowRuns=0;this.reset();return step;}
  // Returns the new step when the detail should change, otherwise null. "ready" is false while frame
  // times mean nothing (figures rebuilding, tab hidden); "canSwitch" is false while a question is open.
  update(dt,ready=true,canSwitch=true){
    if(!ready||!(dt>0)||dt>1000){this.reset();return null;}
    if(this.settle>0){this.settle-=dt;return null;}
    this.samples.push(dt);this.elapsed+=dt;
    if(this.elapsed<AUTO_WINDOW_MS||this.samples.length<10)return null;
    const {median,p90}=frameTimeSummary(this.samples);
    this.samples=[];this.elapsed=0;
    if(!canSwitch)return null;
    const slow=median>Math.max(AUTO_SLOW_MS,this.capMs*1.3),dropped=this.dropped;
    this.dropped=null;
    // Dropping did not help: the browser itself limits the frame rate (a phone saving battery draws 30
    // frames a second whatever the detail), so keep the better picture.
    if(dropped&&slow&&median<=45&&median>dropped.median*.85){
      this.capMs=median;this.ceiling=dropped.step;
      this.saved={step:dropped.step};
      return this.move(dropped.step);
    }
    if(slow){
      const known=this.proven>=this.step;
      if(++this.slowRuns<(known?2:1)||this.step===0)return null;
      this.ceiling=this.step-1;
      // A step that ran well earlier is only too slow for now (a warm phone, another app): not remembered.
      if(!known){this.tooSlow=this.step;this.saved={step:this.ceiling,ceiling:this.ceiling};}
      this.dropped={step:this.step,median};
      return this.move(this.step-1);
    }
    this.slowRuns=0;
    if(this.step>this.proven){
      this.proven=this.step;
      this.saved={step:this.step,...(this.tooSlow===null?{}:{ceiling:this.tooSlow-1})};
    }
    if(p90<=GRAPHICS_FRAME_BUDGET&&this.step<this.ceiling)return this.move(this.step+1);
    return null;
  }
}
const GRAPHICS_AUTO_KEY='massGraphicsAuto',AUTO_MEMORY_MS=30*24*3600*1000;
// The remembered result of earlier visits. It expires, so a browser or phone update gets a fresh chance.
function readAutoResult(text,now=Date.now()){
  try{
    const value=JSON.parse(text),valid=n=>Number.isInteger(n)&&n>=0&&n<AUTO_STEPS.length;
    if(!valid(value?.step)||!(now-value.at<AUTO_MEMORY_MS))return null;
    return {step:value.step,...(valid(value.ceiling)?{ceiling:value.ceiling}:{})};
  }catch{return null;}
}
class GraphicsPerformanceCheck{
  constructor(candidates=GRAPHICS_CHECK_CANDIDATES){
    if(!candidates.length)throw new Error('A performance check needs at least one candidate.');
    this.candidates=candidates;this.index=0;this.stage='next';this.results=[];this.samples=[];
    this.since=0;this.preparing=0;this.last=0;
  }
  finish(reason='measured'){
    this.stage='done';
    const passed=this.results.filter(result=>result.smooth);
    return {type:'complete',recommendation:passed[passed.length-1]||this.results[0]||null,reason};
  }
  update(now,ready=true){
    if(!Number.isFinite(now))throw new Error('The performance check needs a finite frame timestamp.');
    if(this.stage==='done')return null;
    if(this.stage==='next'){
      this.stage='warm';this.since=this.preparing=now;this.samples=[];
      return {type:'candidate',candidate:this.candidates[this.index]};
    }
    if(!ready){
      if(this.stage==='sample'){
        this.stage='warm';this.samples=[];this.preparing=now;
      }
      this.since=now;
      if(now-this.preparing>20000){
        this.stage='done';return {type:'error',message:'Figure preparation took too long. Try a lower People level before checking again.'};
      }
      return null;
    }
    if(this.stage==='warm'){
      if(now-this.since<400)return null;
      this.stage='sample';this.since=this.last=now;return null;
    }
    const dt=now-this.last;this.last=now;
    if(dt>0)this.samples.push(dt);
    const elapsed=now-this.since;
    if(!this.samples.length||elapsed<800||this.samples.length<12&&elapsed<2000)return null;
    const result={...this.candidates[this.index],...frameTimeSummary(this.samples)};
    this.results.push(result);
    if(!result.smooth||this.index===this.candidates.length-1)return this.finish();
    this.index++;this.stage='next';return null;
  }
}
const GraphicsDetail={
  providers:[],
  activeProviders:new Map(),
  addTextureProvider(fn){this.providers.push(fn);},
  applyTextureProviders(context,enabled){
    if(!enabled){
      for(const cleanup of this.activeProviders.values())if(typeof cleanup==='function')cleanup();
      this.activeProviders.clear();
      return;
    }
    for(const provider of this.providers)if(!this.activeProviders.has(provider)){
      try{this.activeProviders.set(provider,provider(context));}
      catch(error){console.warn('Texture provider failed',error);}
    }
  },
  storedChoice(){
    try{return (typeof localStorage!=='undefined'&&localStorage.getItem(GRAPHICS_KEY))||'auto';}catch{return 'auto';}
  },
  store(choice){try{localStorage.setItem(GRAPHICS_KEY,choice);}catch{}},
  device(){
    if(typeof window==='undefined')return {};
    return {deviceMemory:navigator.deviceMemory,cores:navigator.hardwareConcurrency,width:window.screen?.width||window.innerWidth,height:window.screen?.height||window.innerHeight};
  },
  autoResult(){
    try{return readAutoResult(localStorage.getItem(GRAPHICS_AUTO_KEY));}catch{return null;}
  },
  storeAutoResult(result){
    // Unchanged results keep their first date, so they still expire.
    const known=this.autoResult();
    if(known&&known.step===result.step&&known.ceiling===result.ceiling)return;
    try{localStorage.setItem(GRAPHICS_AUTO_KEY,JSON.stringify({...result,at:Date.now()}));}catch{}
  },
  autoTuner(){return new AutoDetailTuner(this.autoResult()||{step:autoStartStep(this.device())});},
  profile(choice=this.storedChoice()){
    if(GRAPHICS_PROFILES[choice])return GRAPHICS_PROFILES[choice];
    const known=this.autoResult();
    return known?AUTO_STEPS[known.step]:chooseGraphicsProfile(choice,this.device());
  }
};
if(typeof module!=='undefined')module.exports={AUTO_STEPS,autoStartStep,AutoDetailTuner,readAutoResult,GRAPHICS_PROFILES,chooseGraphicsProfile,crowdVisible,GraphicsDetail,
  GRAPHICS_CHECK_CANDIDATES,GRAPHICS_FRAME_BUDGET,frameTimeSummary,GraphicsPerformanceCheck};
