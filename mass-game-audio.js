'use strict';
// Offline sound effects synthesised with WebAudio: no files, no network.
const GameAudio=(()=>{
  let ctx=null,master=null,enabled=true;
  function ensure(){
    if(!ctx){
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)return null;
      ctx=new AC();
      // A gentle limiter keeps overlapping bells from clipping, which is what
      // lets the quieter cues be set at a sensible level.
      const limiter=ctx.createDynamicsCompressor();
      limiter.threshold.value=-14;limiter.knee.value=10;limiter.ratio.value=8;limiter.attack.value=.003;limiter.release.value=.25;
      limiter.connect(ctx.destination);
      master=ctx.createGain();master.gain.value=.55;master.connect(limiter);
    }
    if(ctx.state==='suspended')ctx.resume();
    return ctx;
  }
  function tone(freq,start,decay,gain,type='sine'){
    const o=ctx.createOscillator(),g=ctx.createGain();
    o.type=type;o.frequency.value=freq;
    g.gain.setValueAtTime(0,start);
    g.gain.linearRampToValueAtTime(gain,start+.004);
    g.gain.exponentialRampToValueAtTime(.0001,start+decay);
    o.connect(g).connect(master);o.start(start);o.stop(start+decay+.05);
  }
  // Bells: modal synthesis of cast bronze. Each partial is a pair of slightly
  // detuned modes (the bell is never perfectly round), which gives the slow
  // shimmer of a real bell. A clapper transient and a small church reverb
  // stop it sounding electronic.
  let room=null;
  function reverb(){
    if(room)return room;
    // Stone absorbs highs faster than lows, so the tail darkens as it decays;
    // a few discrete early reflections give the room a size.
    const sr=ctx.sampleRate,seconds=2.4,frames=Math.ceil(sr*seconds),ir=ctx.createBuffer(2,frames,sr);
    for(let ch=0;ch<2;ch++){
      const data=ir.getChannelData(ch);
      let lp=0;
      for(let i=0;i<frames;i++){
        const x=i/frames;
        lp+=(.55-.47*Math.sqrt(x))*((Math.random()*2-1)-lp);
        data[i]=i<sr*.018?0:lp*Math.pow(1-x,2.4)*2.2;
      }
      for(const [ms,amp] of [[19,.5],[27,.42],[38,.36],[52,.3],[67,.22]]){
        data[Math.round(sr*(ms+ch*3.5)/1000)]+=amp*(ch?-1:1);
      }
    }
    const convolver=ctx.createConvolver(),wet=ctx.createGain(),input=ctx.createGain(),tone=ctx.createBiquadFilter();
    convolver.buffer=ir;wet.gain.value=.42;
    // Softens the attack and trims the harshest top end.
    tone.type='lowpass';tone.frequency.value=7200;tone.Q.value=.5;
    input.connect(tone);tone.connect(master);tone.connect(convolver).connect(wet).connect(master);
    room=input;
    return room;
  }
  // [frequency ratio, amplitude, decay ratio]: a small cast handbell
  // (altar bell cluster) and a larger church-type bell (sacristy bell).
  const HANDBELL=[[1,1,1],[2.32,.42,.62],[4.25,.2,.38],[6.63,.1,.24],[9.38,.05,.16]];
  const TOWER=[[.5,.55,1.25],[1,.8,1],[1.19,.45,.82],[1.5,.25,.6],[2,.5,.52],[2.51,.18,.36],[2.66,.14,.32],[3.01,.1,.26],[4.17,.05,.18]];
  let click=null;
  function clickBuffer(){
    if(click)return click;
    const frames=Math.ceil(ctx.sampleRate*.02);
    click=ctx.createBuffer(1,frames,ctx.sampleRate);
    const data=click.getChannelData(0);
    for(let i=0;i<frames;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/frames,6);
    return click;
  }
  function strike(f,at,decay,gain,modes=HANDBELL){
    const out=reverb(),bell=ctx.createGain();bell.gain.value=gain;bell.connect(out);
    for(const [ratio,amp,dr] of modes){
      const freq=f*ratio,life=decay*dr;
      if(freq>16000)continue;
      // Only the lowest partials beat audibly; the rest need one oscillator.
      for(const split of ratio<3?[-1,1]:[0]){
        const o=ctx.createOscillator(),g=ctx.createGain();
        o.frequency.value=freq*(1+split*(.0007+ratio*.0002));
        g.gain.setValueAtTime(0,at);
        g.gain.linearRampToValueAtTime(ratio<3?amp*.5:amp,at+.0015+.0006*ratio);
        g.gain.setTargetAtTime(0,at+.002,life/5);
        o.connect(g).connect(bell);o.start(at);o.stop(at+life+.1);
      }
    }
    // The clapper's metallic tick.
    const src=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),g=ctx.createGain();
    src.buffer=clickBuffer();bp.type='bandpass';bp.frequency.value=Math.min(9000,f*3.1);bp.Q.value=2.5;g.gain.value=.35;
    src.connect(bp).connect(g).connect(bell);src.start(at);
  }
  // A cluster of four small bells on one handle, shaken: each shake sets
  // a couple of bells ringing with uneven force, the earlier ones still sounding.
  const CLUSTER=[1568,1760,1976,2349];
  function altarBell(duration=1.6){
    if(!enabled||!ensure())return;
    const now=ctx.currentTime+.02,shakes=Math.max(4,Math.round(duration*9));
    for(let i=0;i<shakes;i++){
      const at=now+i*.11+Math.random()*.035,fadeOut=i>shakes-4?(shakes-i)/4:1;
      const order=[0,1,2,3].sort(()=>Math.random()-.5);
      for(let n=0;n<2+(Math.random()<.4?1:0);n++){
        const f=CLUSTER[order[n]]*(1+(Math.random()-.5)*.002);
        strike(f,at+n*(.006+Math.random()*.02),1.9,(.021+Math.random()*.021)*fadeOut);
      }
    }
  }
  function sacristyBell(){
    if(!enabled||!ensure())return;
    const now=ctx.currentTime+.02;
    strike(587,now,4.5,.13,TOWER);strike(587,now+1.05,4.5,.09,TOWER);
  }
  function noiseBurst(at,length,freq,gain,q=6){
    const frames=Math.ceil(ctx.sampleRate*length),buffer=ctx.createBuffer(1,frames,ctx.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<frames;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/frames,3);
    const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),g=ctx.createGain();
    src.buffer=buffer;filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=q;g.gain.value=gain;
    src.connect(filter).connect(g).connect(master);src.start(at);
  }
  // A short metallic ring: inharmonic partials that die quickly, like a
  // link of chain or the thurible's lid touching its bowl.
  function clink(at,base,gain,decay=.12){
    const bus=ctx.createGain();bus.gain.value=gain;bus.connect(master);bus.connect(reverb());
    for(const [ratio,amp,dr] of [[1,1,1],[1.51,.6,.7],[2.34,.45,.5],[3.18,.25,.35]]){
      const o=ctx.createOscillator(),g=ctx.createGain();
      o.frequency.value=base*ratio*(1+(Math.random()-.5)*.01);
      g.gain.setValueAtTime(0,at);
      g.gain.linearRampToValueAtTime(amp,at+.001);
      g.gain.setTargetAtTime(0,at+.002,decay*dr/4);
      o.connect(g).connect(bus);o.start(at);o.stop(at+decay*dr*1.6+.05);
    }
    const src=ctx.createBufferSource(),hp=ctx.createBiquadFilter(),g=ctx.createGain();
    src.buffer=clickBuffer();hp.type='highpass';hp.frequency.value=2500;g.gain.value=.5;
    src.connect(hp).connect(g).connect(bus);src.start(at);
  }
  // Each swing: the chains slide, clink against the bowl, then rattle as they settle.
  function thurible(swings=3,interval=.9){
    if(!enabled||!ensure())return;
    const now=ctx.currentTime+.08;
    for(let i=0;i<swings;i++){
      const at=now+i*interval;
      noiseBurst(at-.05,.07,2400,.009,.8);
      clink(at,2100+Math.random()*500,.085,.16);
      clink(at+.012,3300+Math.random()*400,.043,.1);
      tone(190,at,.1,.012);
      clink(at+.11,2700+Math.random()*500,.05,.1);
      for(let n=0;n<3;n++)clink(at+.2+n*.035+Math.random()*.02,3600+Math.random()*1800,.014,.05);
    }
  }
  // One swing at a time, for the mini-game. out: the chains run out. clean: they are drawn tight at the right
  // moment. slack: pulled too soon, they only rattle. clatter: pulled late, the bowl knocks against them.
  function chain(kind){
    if(!enabled||!ensure())return;
    const now=ctx.currentTime+.01;
    if(kind==='out'){noiseBurst(now,.22,1700,.03,.8);clink(now+.02,3100,.02,.06);}
    else if(kind==='clean'){
      clink(now,2250,.12,.24);clink(now+.012,3370,.055,.15);tone(190,now,.1,.014);
      clink(now+.13,2800,.035,.1);
    }else if(kind==='slack'){
      let at=now;for(let i=0;i<7;i++){clink(at,1500+Math.random()*900,.03*(1-i*.09),.03);noiseBurst(at,.03,1300,.03,1);at+=.03+Math.random()*.04;}
    }else if(kind==='clatter'){
      for(let i=0;i<5;i++)clink(now+i*.045+Math.random()*.015,1050+Math.random()*1100,.075*(1-i*.14),.07);
      soft(170,now,.16,.12,.8,700,'triangle');
    }
  }
  // Something hot: a short hiss.
  function hiss(){
    if(!enabled||!ensure())return;
    const now=ctx.currentTime+.01;noiseBurst(now,.5,5200,.16,.7);noiseBurst(now+.05,.7,3400,.07,.7);
  }
  // One small spark of the coal.
  function crackle(strength=1){
    if(!enabled||!ensure())return;
    const now=ctx.currentTime+.005;
    for(let i=0;i<1+(Math.random()<.4?1:0);i++)noiseBurst(now+i*(.02+Math.random()*.03),.012+Math.random()*.014,2600+Math.random()*3200,(.22+Math.random()*.32)*strength,1.6);
  }
  // Water or wine poured from a jug.
  function trickle(){
    if(!enabled||!ensure())return;
    const now=ctx.currentTime+.01;noiseBurst(now,.8,1500,.16,.6);
    for(let i=0;i<11;i++)soft(420+Math.random()*520,now+.04+i*.06+Math.random()*.03,.07,.11*(1-i*.05),1.5,2600);
  }
  // A soft, slowly swelling hum marks a time of silence without breaking it.
  function silence(){
    if(!enabled||!ensure())return;
    const now=ctx.currentTime;
    for(const [f,gain] of [[196,.05],[294,.03],[392,.012]]){
      const o=ctx.createOscillator(),g=ctx.createGain();
      o.type='sine';o.frequency.value=f;
      g.gain.setValueAtTime(0,now);
      g.gain.linearRampToValueAtTime(gain,now+.7);
      g.gain.exponentialRampToValueAtTime(.0001,now+3.2);
      o.connect(g).connect(master);o.start(now);o.stop(now+3.3);
    }
  }
  // A softened tone: pitch bends slightly, low-passed so it never buzzes.
  function soft(freq,start,decay,gain,bend=1,cut=2400,type='sine'){
    const o=ctx.createOscillator(),f=ctx.createBiquadFilter(),g=ctx.createGain();
    o.type=type;o.frequency.setValueAtTime(freq,start);o.frequency.exponentialRampToValueAtTime(freq*bend,start+decay);
    f.type='lowpass';f.frequency.value=cut;
    g.gain.setValueAtTime(0,start);
    g.gain.linearRampToValueAtTime(gain,start+.006);
    g.gain.exponentialRampToValueAtTime(.0001,start+decay);
    o.connect(f).connect(g).connect(master);o.start(start);o.stop(start+decay+.05);
  }
  // A key turning, then the latch.
  function unlock(){
    if(!enabled||!ensure())return;
    const now=ctx.currentTime+.01;
    noiseBurst(now,.05,2600,.27,1.8);noiseBurst(now+.18,.07,1500,.37,1.5);
    soft(150,now+.18,.14,.075,.8,500,'triangle');clink(now+.19,2300,.06,.08);
  }
  // A small two-note chime, from the same bell model as the altar bell.
  function correct(){
    if(!enabled||!ensure())return;
    const now=ctx.currentTime+.01;strike(880,now,.6,.08);strike(1319,now+.11,.8,.095);
  }
  // A muted, falling "no": soft enough to correct without startling.
  function wrong(){
    if(!enabled||!ensure())return;
    const now=ctx.currentTime+.01;soft(233,now,.3,.25,.93,900,'triangle');soft(185,now+.13,.4,.25,.9,800,'triangle');
  }
  function tick(){
    if(!enabled||!ensure())return;
    const now=ctx.currentTime+.005;soft(1900,now,.05,.37,.9,5000);noiseBurst(now,.012,3500,.3,.7);
  }
  // Backing track for the screen operator: a soft organ-like chord loop, different for each part.
  // Illustrative only: a parish would play its own licensed recordings.
  // A tower bell, worked out once for each note and then replayed, so that a phone can ring many at once.
  const cast=new Map();
  function castBell(midi){
    if(cast.has(midi))return cast.get(midi);
    const rate=22050,length=Math.round(rate*3.4),buffer=ctx.createBuffer(1,length,rate),data=buffer.getChannelData(0);
    const f=440*Math.pow(2,(midi-69)/12);
    for(const [ratio,amp,decay] of TOWER)for(const split of ratio<3?[-1,1]:[0]){
      const w=2*Math.PI*f*ratio*(1+split*(.0006+ratio*.0002))/rate;if(w>2.8)continue;
      // Each partial is a turning vector that slowly shrinks: two multiplications a sample instead of a sine.
      const shrink=Math.exp(-5/(rate*3.2*decay)),c=Math.cos(w)*shrink,s=Math.sin(w)*shrink;
      let x=0,y=(split?amp*.5:amp)*(ratio===.5?.7:ratio===1.19?.7:1);
      for(let i=0;i<length;i++){data[i]+=x;const n=x*c+y*s;y=y*c-x*s;x=n;}
    }
    for(let i=0;i<60;i++)data[i]*=i/60;
    for(let i=0;i<2000;i++)data[length-1-i]*=i/2000;
    cast.set(midi,buffer);return buffer;
  }
  function towerBell(midi,gain=.2){
    if(!enabled||!ensure())return;
    const now=ctx.currentTime,src=ctx.createBufferSource(),g=ctx.createGain();
    src.buffer=castBell(midi);g.gain.value=gain;src.connect(g).connect(master);g.connect(reverb());src.start(now);
    const hit=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),hg=ctx.createGain();
    hit.buffer=clickBuffer();bp.type='bandpass';bp.frequency.value=1500;bp.Q.value=1.5;hg.gain.value=gain*.9;hit.connect(bp).connect(hg).connect(master);hit.start(now);
  }
  // One soft note of a music box, for the Christmas carols.
  function chime(midi,gain=.07){if(enabled&&ensure())strike(440*Math.pow(2,(midi-69)/12),ctx.currentTime+.01,2.2,gain);}
  // Makes the notes of a tune ready before it starts.
  function prepareBells(midis){if(enabled&&ensure())for(const midi of new Set(midis))castBell(midi);}
  // A soft organ chord under the bells.
  function organ(midis,length=2,gain=.03){
    if(!enabled||!ensure())return;
    const now=ctx.currentTime+.01;
    for(const midi of midis)for(const [ratio,level] of [[1,1],[2,.35]]){
      const o=ctx.createOscillator(),g=ctx.createGain();
      o.type='triangle';o.frequency.value=440*Math.pow(2,(midi-69)/12)*ratio;
      g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(gain*level,now+.25);
      g.gain.setValueAtTime(gain*level,now+Math.max(.3,length-.35));g.gain.linearRampToValueAtTime(0,now+length+.25);
      o.connect(g).connect(master);o.start(now);o.stop(now+length+.3);
    }
  }
  // A rope pulled at the wrong moment, a puff of wind, and a microphone that squeals.
  function thud(){if(enabled&&ensure()){const now=ctx.currentTime;soft(120,now,.14,.22,.7,420,'triangle');noiseBurst(now,.05,420,.16,1);}}
  function gust(loud=1){if(enabled&&ensure()){const now=ctx.currentTime;for(let i=0;i<5;i++)noiseBurst(now+i*.17,.32,520+i*60,(.09+.03*Math.sin(i))*loud,.8);}}
  function squeal(loud=1){if(enabled&&ensure()){const now=ctx.currentTime;soft(1870,now,.9,.05*loud,1.06,6000);soft(2810,now+.1,.8,.025*loud,1.04,6000);}}
  // A light switch, and the pages of a book that is laid open. These and the hum are set by what a phone's small
  // speaker carries: hardly anything below 700 Hz.
  function lightSwitch(){if(enabled&&ensure()){const now=ctx.currentTime+.01;noiseBurst(now,.05,1900,3.2,.9);soft(210,now,.09,.3,.8,900,'triangle');noiseBurst(now+.09,.04,2900,2.2,.9);}}
  function pages(){if(enabled&&ensure()){const now=ctx.currentTime+.01;soft(130,now,.12,.3,.75,420,'triangle');noiseBurst(now,.07,900,.9,.8);for(const [at,long,gain] of [[.14,.2,.4],[.32,.26,.6],[.56,.16,.35]])noiseBurst(now+at,long,3000+at*2200,gain,.7);}}
  // A strip of palm that is pulled over: a dry rustle that ends in a small snap.
  function leaf(){if(enabled&&ensure()){const now=ctx.currentTime+.01;for(const [at,long,gain] of [[0,.09,.35],[.07,.12,.5],[.17,.08,.3]])noiseBurst(now+at,long,2600+at*4200,gain,.8);noiseBurst(now+.24,.03,1900,.8,1.2);}}
  // A microphone with a bad contact: it hums and crackles until someone sees to it.
  let hum=null,humBuffer=null;
  function micHum(on){
    if(!on){
      if(!hum)return;
      const {src,g}=hum,now=ctx.currentTime;hum=null;
      g.gain.cancelScheduledValues(now);g.gain.setTargetAtTime(0,now,.04);src.stop(now+.3);return;
    }
    if(hum||!enabled||!ensure())return;
    if(!humBuffer){
      // Two seconds of 100 Hz and its overtones, so that the loop has no seam and a small speaker can carry it.
      const rate=22050,length=rate*2,data=(humBuffer=ctx.createBuffer(1,length,rate)).getChannelData(0);
      for(let i=0;i<length;i++)for(const [n,amp] of [[1,.16],[2,.2],[3,.16],[5,.14],[8,.15],[11,.13],[14,.11],[19,.08],[23,.05]])data[i]+=amp*Math.sin(2*Math.PI*100*n*i/rate);
      for(const at of [.21,.26,.34,.9,1.32,1.37,1.41,1.78])for(let i=0,from=Math.round(at*rate);i<700;i++)data[from+i]+=(Math.random()*2-1)*1.6*Math.exp(-i/160);
    }
    const src=ctx.createBufferSource(),g=ctx.createGain(),now=ctx.currentTime;
    src.buffer=humBuffer;src.loop=true;g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(.3,now+.12);
    src.connect(g).connect(master);src.start(now);hum={src,g};
  }
  // Late for Mass: a jump, the landing, a splash and a taxi's hooter. Pitched for the small speaker of a phone.
  function hop(){if(enabled&&ensure()){const now=ctx.currentTime;soft(620,now,.16,.16,1.9,5000,'triangle');}}
  function step(){if(enabled&&ensure()){const now=ctx.currentTime;soft(240,now,.07,.18,.7,900,'triangle');noiseBurst(now,.04,1400,.35,.9);}}
  function splash(){if(enabled&&ensure()){const now=ctx.currentTime;for(const [at,long,f,g] of [[0,.16,1300,1],[.05,.26,2400,.8],[.16,.22,3300,.5]])noiseBurst(now+at,long,f,g,.7);}}
  function hoot(){if(enabled&&ensure()){const now=ctx.currentTime;for(const at of [0,.2])for(const f of [740,932])soft(f,now+at,.17,.14,1,3200,'triangle');}}
  // The lighters: a spark wheel, a match along its box, one that catches and one that snaps. Scratchy sounds, which a
  // phone's small speaker carries well.
  function flick(){if(enabled&&ensure()){const now=ctx.currentTime+.005;noiseBurst(now,.035,3400,4.2,.8);noiseBurst(now+.05,.16,1500,1.4,.7);}}
  function scrape(){if(enabled&&ensure()){const now=ctx.currentTime;for(let i=0;i<4;i++)noiseBurst(now+i*.035,.08,2600+i*350,.75,.9);}}
  function match(){if(enabled&&ensure()){const now=ctx.currentTime;noiseBurst(now,.1,3600,1.1,.8);noiseBurst(now+.06,.5,1900,1.5,.5);noiseBurst(now+.1,.75,950,.9,.6);}}
  function snap(){if(enabled&&ensure()){const now=ctx.currentTime+.005;noiseBurst(now,.04,2300,7.5,.9);noiseBurst(now+.035,.07,1350,4,1);}}
  // Cleaning: a blade through wax, one stroke of a small saw, and a cloth that rubs brass and squeaks once it is clean.
  // They swell and fade without a click, and hardly anything is left above `top`, so that they sound dull and full.
  function scuff(at,length,top,gain){
    const frames=Math.ceil(ctx.sampleRate*length),buffer=ctx.createBuffer(1,frames,ctx.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<frames;i++)data[i]=(Math.random()*2-1)*Math.sin(Math.PI*Math.pow(i/frames,.6));
    const src=ctx.createBufferSource(),low=ctx.createBiquadFilter(),again=ctx.createBiquadFilter(),high=ctx.createBiquadFilter(),g=ctx.createGain();
    src.buffer=buffer;low.type=again.type='lowpass';low.frequency.value=again.frequency.value=top;low.Q.value=again.Q.value=.5;high.type='highpass';high.frequency.value=260;g.gain.value=gain;
    src.connect(low).connect(again).connect(high).connect(g).connect(master);src.start(at);
  }
  function shave(soft=1){if(enabled&&ensure())scuff(ctx.currentTime,.19,soft?800:1150,soft?.5:.4);}
  function sawing(){if(enabled&&ensure()){const now=ctx.currentTime;for(let i=0;i<4;i++)scuff(now+i*.036,.06,1250,.7);}}
  function rub(clean=0){if(enabled&&ensure())scuff(ctx.currentTime,.2,850+clean*350,.33);}
  // The altar linens: a fold laid over, the iron on damp linen, hands in water and water poured out. All low and soft.
  function linen(){if(enabled&&ensure()){const now=ctx.currentTime;scuff(now,.26,620,.42);scuff(now+.16,.18,460,.4);}}
  function ironing(){if(enabled&&ensure())scuff(ctx.currentTime,.3,520,.34);}
  function swish(){if(enabled&&ensure()){const now=ctx.currentTime;scuff(now,.34,760,.4);scuff(now+.14,.3,560,.34);}}
  function pour(){if(enabled&&ensure()){const now=ctx.currentTime;for(let i=0;i<9;i++)scuff(now+i*.15,.3,620+90*(i%3),.36);}}
  // What sounds for as long as it burns: the roar of the blow torch, or the buzz of the electric arc.
  let burning=null;const burnerSound={};
  function burner(name){
    if((burning?.name||null)===(name||null))return;
    if(burning){const {src,g}=burning,now=ctx.currentTime;burning=null;g.gain.cancelScheduledValues(now);g.gain.setTargetAtTime(0,now,.035);src.stop(now+.25);}
    if(!name||!enabled||!ensure())return;
    if(!burnerSound[name]){
      const rate=22050,length=rate*2,data=(burnerSound[name]=ctx.createBuffer(1,length,rate)).getChannelData(0);
      if(name==='arc')for(let i=0;i<length;i++){const t=i/rate,beat=Math.pow(Math.abs(Math.sin(2*Math.PI*50*t)),6);data[i]=beat*((Math.random()*2-1)*.5+Math.sin(2*Math.PI*2100*t)*.3+Math.sin(2*Math.PI*3300*t)*.2);}
      else{let low=0;for(let i=0;i<length;i++){const white=Math.random()*2-1;low+=(white-low)*.32;data[i]=low*1.1*(1+.25*Math.sin(2*Math.PI*7*i/rate));}
        // The end runs into the beginning, so that the loop has no seam.
        for(let i=0;i<2000;i++){const k=i/2000;data[length-2000+i]=data[length-2000+i]*(1-k)+data[i]*k;}}
    }
    const src=ctx.createBufferSource(),g=ctx.createGain(),now=ctx.currentTime;
    src.buffer=burnerSound[name];src.loop=true;if(name!=='arc')src.loopStart=2000/22050;
    g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(name==='arc'?.5:.55,now+.06);
    src.connect(g).connect(master);src.start(now);burning={src,g,name};
  }
  let track=null;
  const PROGRESSIONS=[[0,5,7,0],[0,9,5,7],[0,7,9,5],[0,4,5,7],[0,5,9,7]];
  // Cloth that is pulled straight: a soft rustle, in the range the small speaker of a phone carries.
  function cloth(){if(enabled&&ensure()){const now=ctx.currentTime+.01;for(const [at,long,gain] of [[0,.16,.3],[.1,.22,.42],[.27,.14,.22]])noiseBurst(now+at,long,1500+at*2600,gain,.6);}}
  // A bunch of keys that swings, a key or a bolt that goes home, the motor of a gate, and hinges that want oil.
  function keys(loud=1){if(enabled&&ensure()){const now=ctx.currentTime+.01;for(let i=0;i<4;i++)clink(now+i*.045+Math.random()*.02,2500+Math.random()*2200,.05*loud,.09);}}
  function bolt(loud=1){if(enabled&&ensure()){const now=ctx.currentTime+.01;clink(now,900,.11*loud,.1);soft(190,now,.12,.24*loud,.7,900,'triangle');noiseBurst(now,.05,1500,.8*loud,1);}}
  function gateMotor(seconds=3){if(enabled&&ensure()){const now=ctx.currentTime+.01;for(const [f,gain] of [[118,.03],[236,.03],[708,.012]]){
    const o=ctx.createOscillator(),g=ctx.createGain();o.type='triangle';o.frequency.setValueAtTime(f*.8,now);o.frequency.linearRampToValueAtTime(f,now+.4);
    g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(gain,now+.25);g.gain.setValueAtTime(gain,now+seconds-.3);g.gain.linearRampToValueAtTime(0,now+seconds);
    o.connect(g).connect(master);o.start(now);o.stop(now+seconds+.05);}bolt(.6);}}
  function creak(){if(enabled&&ensure()){const now=ctx.currentTime+.01;for(let i=0;i<9;i++)soft(300+i*22+Math.random()*30,now+i*.085,.08,.035,1.12,2600,'sawtooth');}}
  function startTrack(name='hymn'){
    stopTrack(.2);
    if(!enabled||!ensure())return;
    let hash=0;for(const c of name)hash=(hash*31+c.charCodeAt(0))>>>0;
    const root=174.6*Math.pow(2,(hash%5)/12),progression=PROGRESSIONS[hash%PROGRESSIONS.length];
    const bus=ctx.createGain();bus.gain.setValueAtTime(0,ctx.currentTime);bus.gain.linearRampToValueAtTime(.9,ctx.currentTime+1.2);bus.connect(master);
    const state={bus,name,bar:0,next:ctx.currentTime+.05,timer:null};
    const chord=(semitone,at,length)=>{
      for(const [interval,gain] of [[0,.035],[4,.022],[7,.022],[12,.014],[-12,.03]]){
        const f=root*Math.pow(2,(semitone+interval+(interval===4&&semitone%12===9?-1:0))/12);
        const o=ctx.createOscillator(),g=ctx.createGain();
        o.type=interval===-12?'sine':'triangle';o.frequency.value=f;
        g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(gain,at+.25);
        g.gain.setValueAtTime(gain,at+length-.3);g.gain.linearRampToValueAtTime(0,at+length);
        o.connect(g).connect(bus);o.start(at);o.stop(at+length+.05);
      }
    };
    const schedule=()=>{
      while(state.next<ctx.currentTime+2.5){
        chord(progression[state.bar%progression.length],state.next,2.2);
        state.next+=2.2;state.bar++;
      }
    };
    schedule();
    state.timer=setInterval(schedule,500);
    track=state;
  }
  function stopTrack(fade=1.5){
    if(!track)return;
    const state=track;track=null;
    clearInterval(state.timer);
    if(ctx){
      const now=ctx.currentTime;
      state.bus.gain.cancelScheduledValues(now);
      state.bus.gain.setValueAtTime(state.bus.gain.value,now);
      state.bus.gain.linearRampToValueAtTime(0,now+fade);
      setTimeout(()=>state.bus.disconnect(),(fade+3)*1000);
    }
  }
  return {ensure,keys,bolt,gateMotor,creak,linen,ironing,swish,pour,shave,sawing,rub,flick,scrape,match,snap,burner,towerBell,chime,prepareBells,organ,thud,gust,squeal,lightSwitch,pages,leaf,micHum,hop,step,splash,hoot,cloth,altarBell,sacristyBell,thurible,chain,hiss,crackle,trickle,silence,unlock,correct,wrong,tick,startTrack,stopTrack,
    get trackPlaying(){return track?.name||null;},
    setEnabled(v){enabled=!!v;if(!enabled){stopTrack(.2);micHum(false);burner(null);}},get enabled(){return enabled;}};
})();
