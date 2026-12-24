'use strict';
// Real-time 3D cinematic trailer and attract-mode controller for mass-game.html and mass-3d.html.
// Uses only existing offline Three.js scene builders, GameAudio WebAudio synthesis, and MASS_STATIC_AUDIO / speech synthesis.

const MassTrailer=(()=>{
  let mode=false; // false | 'full' | 'attract'
  let initialised=false;
  let reelId='full';
  let shots=[];
  let shotIndex=0;
  let shotElapsed=0;
  let playing=true;
  let currentPresetKey=null;
  let smoothLookPos=null;
  let firedSfx=new Set();
  let firedVoice=false;
  let trailerVoiceAudio=null;
  let snapshot=null;
  let attractBaseline=null;
  let dom={};

  const toggles={music:true,sfx:true,voice:true,captions:true};
  const TOTAL_BY_REEL={};

  const byId=id=>document.getElementById(id);
  const el=(tag,props={},children=[])=>{
    const node=document.createElement(tag);
    Object.assign(node,props);
    for(const child of [].concat(children))if(child!=null)node.append(child);
    return node;
  };
  const formatTime=s=>{
    const total=Math.max(0,Math.floor(s||0));
    return Math.floor(total/60)+':'+String(total%60).padStart(2,'0');
  };

  function reelTotalDuration(list){
    return list.reduce((sum,shot)=>sum+(shot.duration||6),0);
  }
  function elapsedInReel(){
    let total=0;
    for(let i=0;i<shotIndex&&i<shots.length;i++)total+=shots[i].duration||6;
    return total+Math.min(shotElapsed,shots[shotIndex]?.duration||6);
  }

  function syncViewportSize(){
    const vp=byId('viewport');
    if(!vp||typeof renderer==='undefined'||!renderer||typeof camera3d==='undefined'||!camera3d)return;
    const rect=vp.getBoundingClientRect();
    if(rect.width>0&&rect.height>0){
      camera3d.aspect=rect.width/rect.height;
      camera3d.updateProjectionMatrix();
      renderer.setSize(rect.width,rect.height);
    }
  }

  function captureState(){
    const hasGame=typeof game!=='undefined';
    const hasSteps=typeof STEPS!=='undefined'&&typeof starts!=='undefined'&&typeof stepStart!=='undefined';
    return {
      hadGame:hasGame,
      phase:hasGame?game.phase:null,
      scenario:typeof scenario!=='undefined'?scenario:null,
      roleNameP:typeof ROLE_NAMES!=='undefined'?ROLE_NAMES.P:'Priest',
      steps:hasSteps?STEPS.slice():[],
      starts:hasSteps?starts.slice():[],
      stepStart:hasSteps?stepStart.slice():[],
      total:typeof TOTAL!=='undefined'?TOTAL:0,
      cur3d:typeof cur3d!=='undefined'?cur3d:0,
      progress3d:typeof progress3d!=='undefined'?progress3d:0,
      playing3d:typeof playing3d!=='undefined'?playing3d:false,
      cameraMode:typeof cameraMode!=='undefined'?cameraMode:'overview',
      followPosition:typeof followPosition!=='undefined'&&followPosition?followPosition.clone():null,
      camPos:typeof camera3d!=='undefined'&&camera3d?camera3d.position.clone():null,
      target:typeof controls!=='undefined'&&controls?controls.target.clone():null,
      fov:typeof camera3d!=='undefined'&&camera3d?camera3d.fov:45,
      controlsEnabled:typeof controls!=='undefined'&&controls?controls.enabled:true,
      damping:typeof controls!=='undefined'&&controls?controls.enableDamping:true,
      labelsChecked:!!byId('labels')?.checked,
      setupHidden:byId('gameSetup')?byId('gameSetup').hidden:true,
      summaryHidden:byId('summaryModal')?byId('summaryModal').hidden:true,
      decisionHidden:byId('decision')?byId('decision').hidden:true,
      peek:document.body.classList.contains('setupPeek'),
      audioEnabled:typeof GameAudio!=='undefined'?GameAudio.enabled:true,
      trackPlaying:typeof GameAudio!=='undefined'?GameAudio.trackPlaying:null,
      doorsTarget:hasGame&&game.doorTargets?{sacristy:game.doorTargets.sacristy,main:[...(game.doorTargets.main||[])]}:null,
      pauseStarted:performance.now(),
      focus:document.activeElement
    };
  }

  function applyScenarioLook(scen,vestmentOverride=null){
    if(typeof placeCrucifix==='function'&&scen?.options)placeCrucifix(scen.options.crucifix);
    if(typeof recolour==='function'&&typeof figures!=='undefined'){
      let hex=null;
      if(vestmentOverride&&typeof VESTMENT_COLOURS!=='undefined'&&VESTMENT_COLOURS[vestmentOverride]){
        hex=VESTMENT_COLOURS[vestmentOverride].hex;
      }else{
        const a=typeof readAppearance==='function'?readAppearance():{vestment:'season'};
        const day=typeof liturgicalDay==='function'&&typeof nextSunday==='function'?liturgicalDay(nextSunday(new Date())):{hex:'#2e7d4f'};
        hex=a.vestment==='season'?day.hex:(typeof VESTMENT_COLOURS!=='undefined'&&VESTMENT_COLOURS[a.vestment]?.hex)||day.hex;
      }
      recolour(figures.P,hex);
      recolour(figures.D,hex);
    }
    if(typeof dressForRite==='function')dressForRite(scen?.vesture);
    if(typeof figures!=='undefined'&&figures.P?.bishop)figures.P.bishop.visible=!!scen?.options?.bishop;
    if(typeof cribGroup!=='undefined'&&cribGroup)cribGroup.visible=!!scen?.options?.nativity;
    if(typeof fontGroup!=='undefined'&&fontGroup)fontGroup.visible=!!scen?.options?.baptism;
    if(typeof funeralGroup!=='undefined'&&funeralGroup)funeralGroup.visible=!!scen?.options?.funeral;
    if(typeof objects!=='undefined'){
      if(objects.corpusGround)objects.corpusGround.visible=scen?.options?.rite==='corpus';
      if(objects.corpusStations)objects.corpusStations.visible=!!(scen?.options?.rite==='corpus'&&scen?.options?.corpusStations);
      if(objects.corpusCanopy)objects.corpusCanopy.visible=false;
    }
    if(typeof SceneRealism!=='undefined')SceneRealism.refresh({probe:true});
  }

  function restoreState(state){
    if(!state)return;
    if(typeof ROLE_NAMES!=='undefined')ROLE_NAMES.P=state.roleNameP;
    if(typeof scenario!=='undefined')scenario=state.scenario;
    if(typeof STEPS!=='undefined'&&state.steps.length){
      STEPS.splice(0,STEPS.length,...state.steps);
      starts.splice(0,starts.length,...state.starts);
      stepStart.splice(0,stepStart.length,...state.stepStart);
      TOTAL=state.total;
    }
    if(typeof cur3d!=='undefined')cur3d=Math.max(0,Math.min((typeof STEPS!=='undefined'?STEPS.length:1)-1,state.cur3d));
    if(typeof progress3d!=='undefined')progress3d=state.progress3d;
    applyScenarioLook(scenario);
    if(typeof EXTRA_FIGURES!=='undefined'&&typeof figures!=='undefined'){
      for(const key of Object.keys(EXTRA_FIGURES)){
        if(figures[key]?.root)figures[key].root.visible=false;
      }
    }
    if(typeof camera3d!=='undefined'&&camera3d&&state.camPos){
      camera3d.fov=state.fov||45;
      camera3d.position.copy(state.camPos);
      camera3d.updateProjectionMatrix();
    }
    if(typeof controls!=='undefined'&&controls&&state.target){
      controls.target.copy(state.target);
      controls.enabled=state.controlsEnabled;
      controls.enableDamping=state.damping;
      controls.update();
    }
    if(typeof cameraMode!=='undefined')cameraMode=state.cameraMode;
    if(typeof followPosition!=='undefined')followPosition=state.followPosition?state.followPosition.clone():null;
    if(byId('labels'))byId('labels').checked=state.labelsChecked;
    stopTrailerVoice();
    if(typeof GameAudio!=='undefined'){
      GameAudio.stopTrack(.25);
      GameAudio.setEnabled(state.audioEnabled);
      if(state.trackPlaying&&state.audioEnabled)GameAudio.startTrack(state.trackPlaying);
    }
    if(state.hadGame&&typeof game!=='undefined'){
      const elapsed=performance.now()-state.pauseStarted;
      if(game.active)game.active.started+=elapsed;
      if(typeof gameView!=='undefined'){
        if(gameView.tween)gameView.tween.started+=elapsed;
        if(gameView.speaker)gameView.speaker.started+=elapsed;
      }
      for(const key of Object.keys(game.kneel||{}))game.kneel[key]+=elapsed/1000;
      if(typeof setDoors==='function'&&state.doorsTarget){
        const sacOpen=Math.abs(state.doorsTarget.sacristy||0)>.1;
        const mainOpen=Math.abs(state.doorsTarget.main?.[0]||0)>.1;
        setDoors(sacOpen,true,['sacristy']);
        setDoors(mainOpen,true,['main']);
      }
      if(typeof resumeGameTasks==='function')resumeGameTasks();
    }
    if(byId('gameSetup'))byId('gameSetup').hidden=state.setupHidden;
    if(byId('summaryModal'))byId('summaryModal').hidden=state.summaryHidden;
    if(byId('decision'))byId('decision').hidden=state.decisionHidden;
    document.body.classList.toggle('setupPeek',!!state.peek);
    if(typeof setPlaying==='function'){
      playing3d=false;
      setPlaying(!!state.playing3d);
    }
    syncViewportSize();
    snapScene=true; // another moment: nobody is led over from the last one
    if(typeof renderFrame==='function')renderFrame(0);
    if(state.focus?.isConnected&&typeof state.focus.focus==='function'){
      try{state.focus.focus({preventScroll:true});}catch{}
    }
  }

  function applyShotScene(shot,forceRebuild=false){
    if(typeof buildScenario!=='function'||typeof STEPS==='undefined')return;
    const samePreset=!forceRebuild&&currentPresetKey===shot.preset&&STEPS.some(s=>s.key===shot.stepKey);
    if(!samePreset){
      scenario=buildScenario({...shot.scenario});
      currentPresetKey=shot.preset;
      applyScenarioLook(scenario,shot.vestment||'gold');
      if(typeof objects!=='undefined'&&objects.corpusStations)objects.corpusStations.visible=false;
      if(typeof EXTRA_FIGURES!=='undefined'&&typeof figures!=='undefined'){
        for(const key of Object.keys(EXTRA_FIGURES)){
          if(figures[key]?.root)figures[key].root.visible=false;
        }
      }
    }
    const idx=STEPS.findIndex(s=>s.key===shot.stepKey);
    cur3d=idx>=0?idx:0;
    progress3d=shot.uStart;
    snapScene=true; // another moment: nobody is led over from the last one
    if(typeof renderFrame==='function')renderFrame(0);
  }

  function syncMusic(shot){
    if(mode!=='full'||typeof GameAudio==='undefined')return;
    GameAudio.setEnabled(toggles.music||toggles.sfx);
    if(!toggles.music||!playing){
      if(!toggles.music)GameAudio.stopTrack(.35);
      return;
    }
    if(shot?.music&&GameAudio.trackPlaying!==shot.music){
      GameAudio.startTrack(shot.music);
    }
  }

  function triggerSfxCue(cue){
    if(!toggles.sfx||typeof GameAudio==='undefined'||!GameAudio.enabled)return;
    if(cue.type==='sacristyBell')GameAudio.sacristyBell();
    else if(cue.type==='thurible')GameAudio.thurible(3,.75);
    else if(cue.type==='bell')GameAudio.altarBell(cue.duration||2.0);
  }

  function stopTrailerVoice(){
    if(trailerVoiceAudio){
      trailerVoiceAudio.onended=null;
      trailerVoiceAudio.onerror=null;
      trailerVoiceAudio.pause();
      trailerVoiceAudio.removeAttribute('src');
      trailerVoiceAudio.load();
      trailerVoiceAudio=null;
    }
    if(typeof resetSpeech==='function')resetSpeech();
  }

  function triggerVoiceCue(cue){
    if(!toggles.voice||!cue)return;
    const pack=typeof selectedPack==='function'?selectedPack():null;
    const text=pack&&typeof speechText==='function'?speechText(cue.text,pack):(typeof cleanEnglishSpeech==='function'?cleanEnglishSpeech(cue.text):cue.text);
    if(!text)return;
    const clip=typeof staticClip==='function'?staticClip(text,cue.role):null;
    if(clip&&(typeof useStaticAudio!=='function'||useStaticAudio())&&typeof Audio!=='undefined'){
      stopTrailerVoice();
      const audio=new Audio(clip);
      trailerVoiceAudio=audio;
      const rate=Number(byId('speechRate')?.value||1);
      if(Number.isFinite(rate)&&rate>0)audio.playbackRate=rate;
      const cleanup=()=>{if(trailerVoiceAudio===audio)trailerVoiceAudio=null;};
      audio.onended=cleanup;
      audio.onerror=cleanup;
      audio.play().catch(cleanup);
      return;
    }
    if(typeof speakText==='function'&&typeof useStaticAudio==='function'&&!useStaticAudio()&&typeof selectedVoice==='function'&&selectedVoice(cue.role)){
      speakText(text,cue.role,false,false);
    }
  }

  function loadShot(index,forceRebuild=false){
    if(!shots.length)return;
    shotIndex=Math.max(0,Math.min(shots.length-1,index));
    shotElapsed=0;
    smoothLookPos=null;
    firedSfx.clear();
    firedVoice=false;
    if(mode==='full')stopTrailerVoice();
    const shot=shots[shotIndex];
    applyShotScene(shot,forceRebuild);
    updateUiForShot();
    if(mode==='full')syncMusic(shot);
  }

  function resolveTargetPosition(shot){
    const fallbackH=shot.target?.height??1.35;
    if(shot.target?.role&&typeof figures!=='undefined'){
      const fig=figures[shot.target.role];
      if(fig?.root?.visible){
        return fig.root.position.clone().add(new THREE.Vector3(0,fallbackH,0));
      }
      if(typeof world==='function'&&typeof actorAt==='function'){
        return world(actorAt(cur3d,shot.target.role,progress3d),fallbackH);
      }
    }
    if(shot.target?.prop&&typeof objects!=='undefined'){
      const obj=objects[shot.target.prop];
      if(obj&&obj.visible){
        return obj.position.clone().add(new THREE.Vector3(0,shot.target.height??0,0));
      }
    }
    if(shot.target?.point&&typeof world==='function'){
      return world(shot.target.point,fallbackH);
    }
    return new THREE.Vector3(0,1.4,-7);
  }

  function overrideCamera(dt){
    if(!mode||!shots.length||typeof camera3d==='undefined'||!camera3d||typeof controls==='undefined'||!controls)return;
    const shot=shots[shotIndex];
    const p=Math.max(0,Math.min(1,shotElapsed/(shot.duration||6)));
    const interp=interpolateTrailerShot(shot,p);
    const targetPos=resolveTargetPosition(shot);
    if(!smoothLookPos)smoothLookPos=targetPos.clone();
    else smoothLookPos.lerp(targetPos,1-Math.exp(-Math.min(.1,dt||1/60)*14));
    const look=smoothLookPos.clone().add(new THREE.Vector3(...interp.lookOffset));
    const frame=typeof fitTrailerFrame==='function'?fitTrailerFrame(interp.fov,camera3d.aspect):{fov:interp.fov,distance:1};
    const cam=smoothLookPos.clone().add(new THREE.Vector3(...interp.camOffset).multiplyScalar(frame.distance));
    camera3d.position.copy(cam);
    controls.target.copy(look);
    camera3d.fov=frame.fov;
    camera3d.updateProjectionMatrix();
    camera3d.lookAt(look);
  }

  function update(dt){
    if(!mode||!shots.length)return;
    const shot=shots[shotIndex];
    const dur=shot.duration||6;
    if(playing){
      shotElapsed+=dt;
      const p=Math.min(1,shotElapsed/dur);
      if(mode==='full'){
        if(shot.sfx)shot.sfx.forEach((cue,i)=>{
          if(!firedSfx.has(i)&&p>=cue.at){firedSfx.add(i);triggerSfxCue(cue);}
        });
        if(shot.voice&&!firedVoice&&p>=shot.voice.at){
          firedVoice=true;
          triggerVoiceCue(shot.voice);
        }
      }
      if(shotElapsed>=dur){
        if(shotIndex+1<shots.length){
          loadShot(shotIndex+1);
        }else if(mode==='attract'){
          loadShot(0);
        }else{
          shotElapsed=dur;
          playing=false;
          if(typeof GameAudio!=='undefined')GameAudio.stopTrack(1.2);
          updatePlayButton();
        }
      }
    }
    const activeShot=shots[shotIndex];
    const p=Math.max(0,Math.min(1,shotElapsed/(activeShot.duration||6)));
    const interp=interpolateTrailerShot(activeShot,p);
    progress3d=interp.u;
    updateProgressUi(p,interp.fade);
  }

  function toggleIconSvg(name,size=17){
    return typeof GameIcons!=='undefined'&&GameIcons.svg?GameIcons.svg(name,size):'';
  }

  function injectLaunchButtonIcon(id,iconName){
    const btn=byId(id);
    if(!btn||btn.querySelector('.iconWrap'))return;
    const span=el('span',{className:'iconWrap'});
    span.innerHTML=toggleIconSvg(iconName,16);
    btn.prepend(span);
  }

  function buildTimeline(){
    if(!dom.timeline)return;
    const total=reelTotalDuration(shots)||1;
    dom.segs=shots.map((shot,index)=>{
      const seg=el('button',{type:'button',className:'trailerSeg',title:shot.title});
      seg.setAttribute('aria-label',`Shot ${index+1}: ${shot.title}`);
      seg.style.flexGrow=String((shot.duration||6)/total);
      const fill=el('span',{className:'trailerSegFill'});
      seg.append(fill);
      seg.onclick=()=>{
        playing=true;
        updatePlayButton();
        loadShot(index);
      };
      return {seg,fill};
    });
    dom.timeline.replaceChildren(...dom.segs.map(s=>s.seg));
  }

  function updateToggleUi(){
    if(!dom.toggleBtns)return;
    for(const [key,btn] of Object.entries(dom.toggleBtns)){
      const on=!!toggles[key];
      btn.setAttribute('aria-pressed',String(on));
      btn.classList.toggle('off',!on);
    }
    if(dom.overlay)dom.overlay.classList.toggle('noCaptions',!toggles.captions);
  }

  function updatePlayButton(){
    if(!dom.playBtn)return;
    const finished=mode==='full'&&!playing&&shotIndex===shots.length-1&&shotElapsed>=(shots[shotIndex]?.duration||6)-.01;
    dom.playBtn.innerHTML=toggleIconSvg(playing?'pause':'play',18);
    dom.playBtn.setAttribute('aria-label',playing?'Pause trailer':finished?'Replay trailer':'Play trailer');
    dom.playBtn.title=playing?'Pause (Space)':finished?'Replay from start (Space)':'Play (Space)';
  }

  function updateUiForShot(){
    const shot=shots[shotIndex];
    if(!shot)return;
    if(mode==='attract'){
      if(dom.peekNow)dom.peekNow.textContent='Now showing: '+shot.title;
      window.dispatchEvent(new CustomEvent('mass-trailer-shot',{detail:{id:shot.id,title:shot.title,part:shot.part,preset:shot.preset,vestment:shot.vestment}}));
      return;
    }
    if(!dom.overlay)return;
    const swatchHex=(typeof VESTMENT_COLOURS!=='undefined'&&VESTMENT_COLOURS[shot.vestment]?.hex)||'#d4af37';
    if(dom.swatch)dom.swatch.style.background=swatchHex;
    if(dom.part)dom.part.textContent=shot.part;
    if(dom.title)dom.title.textContent=shot.title;
    if(dom.subtitle)dom.subtitle.textContent=shot.subtitle;
    if(dom.ref)dom.ref.textContent=shot.ref||'';
    if(dom.playCeilBtn){
      const canStay=typeof prepareCelebration==='function';
      dom.playCeilBtn.textContent=canStay?'Play this celebration':'Open in simulator';
    }
    updatePlayButton();
    updateProgressUi(0,0);
  }

  function updateProgressUi(shotFrac,fade){
    if(mode==='attract'){
      if(dom.fade&&document.body.classList.contains('setupPeek')){
        dom.fade.style.opacity=String((fade*.65).toFixed(3));
      }else if(dom.fade){
        dom.fade.style.opacity='0';
      }
      return;
    }
    if(dom.fade)dom.fade.style.opacity=String((fade*.9).toFixed(3));
    if(dom.segs)dom.segs.forEach(({seg,fill},i)=>{
      seg.classList.toggle('active',i===shotIndex);
      seg.classList.toggle('done',i<shotIndex);
      fill.style.width=(i<shotIndex?100:i===shotIndex?shotFrac*100:0).toFixed(1)+'%';
    });
    if(dom.counter){
      const total=TOTAL_BY_REEL[reelId]||reelTotalDuration(shots);
      dom.counter.textContent=`Shot ${shotIndex+1} / ${shots.length} · ${formatTime(elapsedInReel())} / ${formatTime(total)}`;
    }
  }

  function ensureUi(){
    const vp=byId('viewport');
    if(!vp||dom.overlay)return;
    const overlay=el('div',{id:'trailerOverlay',hidden:true});
    const fade=el('div',{id:'trailerFade'});
    fade.setAttribute('aria-hidden','true');

    // Top letterbox bar
    const topBar=el('div',{className:'trailerBar trailerTop'});
    const brand=el('div',{className:'trailerBrand'});
    brand.innerHTML='<span class="iconWrap">'+toggleIconSvg('film',17)+'</span><span>Mass-Sim-Liturgy Trailer</span>';

    const reelsWrap=el('div',{id:'trailerReels',className:'trailerReels',role:'tablist'});
    reelsWrap.setAttribute('aria-label','Trailer reels');
    const reelButtons={};
    for(const key of Object.keys(TRAILER_REELS)){
      const r=TRAILER_REELS[key];
      const btn=el('button',{type:'button',className:'trailerReelBtn',textContent:r.name,title:r.subtitle});
      btn.dataset.reel=key;
      btn.setAttribute('aria-pressed',String(key===reelId));
      btn.onclick=()=>selectReel(key);
      reelButtons[key]=btn;
      reelsWrap.append(btn);
    }

    const topRight=el('div',{className:'trailerTopRight'});
    const toggleWrap=el('div',{className:'trailerToggles'});
    toggleWrap.setAttribute('aria-label','Trailer audio and captions');
    const toggleSpecs=[
      ['music','sing','Organ music','Organ music on/off (M)'],
      ['sfx','bell','Bells and thurible effects','Bells and thurible effects on/off (E)'],
      ['voice','speak','Spoken voice clips','Spoken voice clips on/off (V)'],
      ['captions','captions','Titles and captions','Lower-third titles and captions on/off (C)']
    ];
    const toggleBtns={};
    for(const [key,icon,label,tip] of toggleSpecs){
      const btn=el('button',{type:'button',className:'trailerToggleBtn',title:tip});
      btn.dataset.toggle=key;
      btn.setAttribute('aria-label',label);
      btn.setAttribute('aria-pressed',String(toggles[key]));
      btn.innerHTML=toggleIconSvg(icon,17);
      btn.onclick=()=>setToggle(key,!toggles[key]);
      toggleBtns[key]=btn;
      toggleWrap.append(btn);
    }

    const closeBtn=el('button',{id:'trailerClose',type:'button',className:'trailerCloseBtn',textContent:'✕ Exit',title:'Exit trailer (Esc)'});
    closeBtn.setAttribute('aria-label','Exit trailer');
    closeBtn.onclick=()=>close();

    topRight.append(toggleWrap,closeBtn);
    topBar.append(brand,reelsWrap,topRight);

    // Lower third card
    const card=el('div',{className:'trailerCard'});
    card.setAttribute('aria-live','polite');
    const partRow=el('div',{className:'trailerPartRow'});
    const swatch=el('span',{id:'trailerSwatch',className:'trailerSwatch'});
    const part=el('span',{id:'trailerPart'});
    partRow.append(swatch,part);
    const title=el('h2',{id:'trailerTitle'});
    const subtitle=el('p',{id:'trailerSubtitle'});
    const ref=el('p',{id:'trailerRef'});
    card.append(partRow,title,subtitle,ref);

    // Bottom letterbox bar
    const bottomBar=el('div',{className:'trailerBar trailerBottom'});
    const timeline=el('div',{id:'trailerTimeline',className:'trailerTimeline'});
    const controlsRow=el('div',{className:'trailerControls'});
    const transport=el('div',{className:'trailerTransport'});
    const prevBtn=el('button',{id:'trailerPrev',type:'button',className:'trailerNavBtn',title:'Previous shot (Left arrow)'});
    prevBtn.setAttribute('aria-label','Previous shot');
    prevBtn.innerHTML=toggleIconSvg('skipPrev',17);
    prevBtn.onclick=()=>{playing=true;updatePlayButton();loadShot(shotIndex>0?shotIndex-1:shots.length-1);};

    const playBtn=el('button',{id:'trailerPlay',type:'button',className:'trailerNavBtn trailerPlayBtn'});
    playBtn.onclick=()=>togglePlay();

    const nextBtn=el('button',{id:'trailerNext',type:'button',className:'trailerNavBtn',title:'Next shot (Right arrow)'});
    nextBtn.setAttribute('aria-label','Next shot');
    nextBtn.innerHTML=toggleIconSvg('skipNext',17);
    nextBtn.onclick=()=>{playing=true;updatePlayButton();loadShot((shotIndex+1)%shots.length);};

    const counter=el('span',{id:'trailerCounter',className:'trailerCounter'});
    transport.append(prevBtn,playBtn,nextBtn,counter);

    const playCeilBtn=el('button',{id:'trailerPlayCelebration',type:'button',className:'trailerCtaBtn'});
    playCeilBtn.onclick=()=>launchShotCelebration();
    controlsRow.append(transport,playCeilBtn);
    bottomBar.append(timeline,controlsRow);

    overlay.append(topBar,card,bottomBar);
    vp.append(fade,overlay);

    // Setup peek floating bar (only on mass-game.html)
    let peekNow=null;
    if(byId('gameSetup')){
      const peekBar=el('div',{id:'peekBar'});
      peekNow=el('span',{id:'peekNow',className:'peekNow',textContent:'Live church preview'});
      const peekActions=el('div',{className:'peekActions'});
      const nextScene=el('button',{type:'button',textContent:'Next scene'});
      nextScene.onclick=()=>{if(mode==='attract')loadShot((shotIndex+1)%shots.length);};
      const watchFull=el('button',{type:'button',textContent:'Watch full trailer'});
      watchFull.insertAdjacentHTML('afterbegin','<span class="iconWrap">'+toggleIconSvg('film',15)+'</span>');
      watchFull.onclick=()=>open('full');
      const backBtn=el('button',{type:'button',className:'primary',textContent:'Back to setup'});
      backBtn.onclick=()=>togglePeek(false);
      peekActions.append(nextScene,watchFull,backBtn);
      peekBar.append(peekNow,peekActions);
      document.body.append(peekBar);
      dom.peekBar=peekBar;
    }

    dom={...dom,overlay,fade,reelButtons,toggleBtns,closeBtn,swatch,part,title,subtitle,ref,timeline,playBtn,counter,playCeilBtn,peekNow};
  }

  function launchShotCelebration(){
    const shot=shots[shotIndex];
    const preset=shot?.preset;
    if(!preset)return;
    if(typeof prepareCelebration==='function'&&byId('gamePreset')){
      close();
      byId('gamePreset').value=preset;
      if(typeof choosePreset==='function')choosePreset(preset);
      if(typeof syncPreset==='function')syncPreset();
      if(typeof showSetup==='function')showSetup();
      window.SetupMenus?.showCelebration?.();
      byId('gamePreset').closest('fieldset')?.scrollIntoView({block:'start',behavior:'smooth'});
      if(typeof toast==='function')toast((TRAILER_SHOTS.find(s=>s.preset===preset)?.title||'Celebration')+' selected — choose a role and press Start.');
    }else{
      window.location.href='mass-game.html?preset='+encodeURIComponent(preset);
    }
  }

  function selectReel(id){
    reelId=TRAILER_REELS[id]?id:'full';
    shots=trailerShotsForReel(reelId);
    TOTAL_BY_REEL[reelId]=reelTotalDuration(shots);
    if(dom.reelButtons){
      for(const [k,btn] of Object.entries(dom.reelButtons)){
        btn.setAttribute('aria-pressed',String(k===reelId));
      }
    }
    buildTimeline();
    playing=true;
    loadShot(0,true);
  }

  function togglePlay(){
    if(mode!=='full')return;
    const shot=shots[shotIndex];
    const finished=!playing&&shotIndex===shots.length-1&&shotElapsed>=(shot?.duration||6)-.01;
    if(finished){
      playing=true;
      loadShot(0,true);
      return;
    }
    playing=!playing;
    if(!playing){
      stopTrailerVoice();
      if(typeof GameAudio!=='undefined')GameAudio.stopTrack(.4);
    }else{
      syncMusic(shot);
    }
    updatePlayButton();
  }

  function setToggle(key,value){
    if(!Object.hasOwn(toggles,key))return;
    toggles[key]=!!value;
    if(mode==='full'){
      if(key==='music')syncMusic(shots[shotIndex]);
      if(key==='sfx'&&typeof GameAudio!=='undefined')GameAudio.setEnabled(toggles.music||toggles.sfx);
      if(key==='voice'&&!toggles.voice)stopTrailerVoice();
    }
    updateToggleUi();
  }

  function open(nextReel='full'){
    if(typeof scene==='undefined'||!scene||typeof camera3d==='undefined'||!camera3d)return;
    if(typeof parishEditorOpen==='function'&&parishEditorOpen()){
      if(typeof toast==='function')toast('Apply or cancel the parish draft before opening the trailer.',true);
      return;
    }
    if(typeof performanceCheck!=='undefined'&&performanceCheck)return;
    if(mode==='full'){
      selectReel(nextReel);
      return;
    }
    initialise();
    ensureUi();

    // Reuse pre-attract snapshot if transitioning seamlessly from setup attract mode.
    if(mode==='attract'&&attractBaseline){
      snapshot=attractBaseline;
      attractBaseline=null;
    }else{
      snapshot=captureState();
    }
    document.body.classList.remove('setupPeek');
    if(typeof pauseGameTasks==='function')pauseGameTasks();
    if(typeof setPlaying==='function')setPlaying(false);
    if(typeof setDoors==='function')setDoors(true,true);
    stopTrailerVoice();
    if(typeof GameAudio!=='undefined'){
      GameAudio.ensure();
      GameAudio.stopTrack(.2);
      GameAudio.setEnabled(toggles.music||toggles.sfx);
    }
    if(typeof controls!=='undefined'&&controls){
      controls.enabled=false;
      controls.enableDamping=false;
    }
    if(byId('gameSetup'))byId('gameSetup').hidden=true;
    if(byId('summaryModal'))byId('summaryModal').hidden=true;
    if(byId('decision'))byId('decision').hidden=true;
    if(byId('dirArrow'))byId('dirArrow').hidden=true;

    mode='full';
    currentPresetKey=null;
    document.body.classList.add('trailerActive');
    if(dom.overlay)dom.overlay.hidden=false;
    syncViewportSize();
    updateToggleUi();
    selectReel(nextReel);
    if(dom.closeBtn)dom.closeBtn.focus({preventScroll:true});
  }

  function close(){
    if(mode!=='full')return;
    mode=false;
    currentPresetKey=null;
    smoothLookPos=null;
    document.body.classList.remove('trailerActive');
    if(dom.overlay)dom.overlay.hidden=true;
    if(dom.fade)dom.fade.style.opacity='0';
    const saved=snapshot;
    snapshot=null;
    restoreState(saved);
    if(saved?.hadGame&&typeof game!=='undefined'&&game.phase==='setup'&&!byId('gameSetup')?.hidden){
      startAttract();
    }
  }

  function startAttract(){
    if(mode==='full'||typeof scene==='undefined'||!scene)return;
    if(typeof game==='undefined'||game.phase!=='setup')return;
    if(typeof PracticeRoom!=='undefined'&&PracticeRoom.isOpen())return;
    if(typeof performanceCheck!=='undefined'&&performanceCheck)return;
    initialise();
    ensureUi();
    if(mode==='attract')return;
    if(!attractBaseline)attractBaseline=captureState();
    mode='attract';
    currentPresetKey=null;
    playing=true;
    shots=trailerShotsForReel('full');
    if(typeof controls!=='undefined'&&controls){
      controls.enabled=false;
      controls.enableDamping=false;
    }
    loadShot(0,true);
  }

  function stopAttract(){
    if(mode!=='attract')return;
    mode=false;
    currentPresetKey=null;
    smoothLookPos=null;
    document.body.classList.remove('setupPeek');
    if(dom.fade)dom.fade.style.opacity='0';
    const saved=attractBaseline;
    attractBaseline=null;
    restoreState(saved);
  }

  function resyncAttract(){
    if(mode!=='attract'||!shots.length)return;
    currentPresetKey=null;
    applyShotScene(shots[shotIndex],true);
  }

  function togglePeek(force){
    if(typeof game==='undefined'||game.phase!=='setup')return;
    initialise();
    ensureUi();
    if(mode!=='attract')startAttract();
    const next=force!==undefined?!!force:!document.body.classList.contains('setupPeek');
    document.body.classList.toggle('setupPeek',next);
    if(dom.peekBar&&dom.peekBar.querySelector('.primary')&&next){
      dom.peekBar.querySelector('.primary').focus({preventScroll:true});
    }else if(!next&&byId('peekChurchSetup')){
      byId('peekChurchSetup').focus({preventScroll:true});
    }
  }

  function handleKeydown(event){
    if(mode==='attract'&&document.body.classList.contains('setupPeek')&&event.key==='Escape'){
      event.preventDefault();
      event.stopImmediatePropagation();
      togglePeek(false);
      return;
    }
    if(mode!=='full')return;
    if(event.key==='Escape'){
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
      return;
    }
    if(['INPUT','SELECT','TEXTAREA'].includes(event.target?.tagName))return;
    if(event.code==='Space'){
      event.preventDefault();event.stopImmediatePropagation();
      togglePlay();
    }else if(event.code==='ArrowRight'){
      event.preventDefault();event.stopImmediatePropagation();
      playing=true;updatePlayButton();loadShot((shotIndex+1)%shots.length);
    }else if(event.code==='ArrowLeft'){
      event.preventDefault();event.stopImmediatePropagation();
      playing=true;updatePlayButton();loadShot(shotIndex>0?shotIndex-1:shots.length-1);
    }else if(event.key==='m'||event.key==='M'){
      event.preventDefault();setToggle('music',!toggles.music);
    }else if(event.key==='e'||event.key==='E'){
      event.preventDefault();setToggle('sfx',!toggles.sfx);
    }else if(event.key==='v'||event.key==='V'){
      event.preventDefault();event.stopImmediatePropagation();
      setToggle('voice',!toggles.voice);
    }else if(event.key==='c'||event.key==='C'){
      event.preventDefault();setToggle('captions',!toggles.captions);
    }
  }

  function initialise(){
    if(initialised)return;
    initialised=true;
    for(const [id,name] of [['watchTrailerHeader','film'],['watchTrailerSetup','film'],['watchTrailerExplorer','film'],['peekChurchSetup','eye']]){
      injectLaunchButtonIcon(id,name);
    }
    for(const id of ['watchTrailerHeader','watchTrailerSetup','watchTrailerExplorer']){
      const btn=byId(id);
      if(btn)btn.onclick=()=>open('full');
    }
    if(byId('peekChurchSetup'))byId('peekChurchSetup').onclick=()=>togglePeek(true);
    document.addEventListener('keydown',handleKeydown,true);
    if(typeof game!=='undefined'&&game.phase==='setup'&&!byId('gameSetup')?.hidden&&!mode){
      if(typeof scene!=='undefined'&&scene)startAttract();
      else requestAnimationFrame(()=>{
        if(typeof game!=='undefined'&&game.phase==='setup'&&!byId('gameSetup')?.hidden&&!mode)startAttract();
      });
    }
  }

  if(typeof document!=='undefined'){
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialise);
    else initialise();
  }

  return {
    initialise,open,close,startAttract,stopAttract,resyncAttract,togglePeek,
    selectReel,jumpShot:i=>{playing=true;loadShot(i);},
    nextShot:()=>{if(mode&&shots.length){playing=true;loadShot((shotIndex+1)%shots.length);}},
    togglePlay,setToggle,
    update,overrideCamera,
    isActive:()=>mode,
    isFull:()=>mode==='full',
    isAttract:()=>mode==='attract',
    state:()=>({mode,reelId,shotIndex,shotsTotal:shots.length,shotId:shots[shotIndex]?.id||null,playing,toggles:{...toggles}})
  };
})();
