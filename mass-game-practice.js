'use strict';
// Optional exercises use their own state; the celebration is never rebuilt.
const PracticeRoom=(()=>{
  let opened=false,saved=null,round=null,serial=0,records,storageError='',lastFrame=0,lastPaint=0,activeCategory='all';
  const byId=id=>document.getElementById(id);
  const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;return n;};
  function button(text,action){
    const n=node('button',text);n.type='button';n.onclick=action;return n;
  }
  function select(label,values,value,change){
    const wrap=node('label',label+' '),input=node('select');
    for(const [id,name] of values){const option=node('option',name);option.value=id;input.append(option);}
    input.value=value;input.onchange=()=>change(input.value);wrap.append(input);return wrap;
  }
  function iconMarkup(name,size=20){
    return typeof GameIcons!=='undefined'&&GameIcons.svg?GameIcons.svg(name,size):'';
  }
  function playCue(kind){
    if(typeof GameAudio==='undefined')return;
    try{
      if(kind==='ok')GameAudio.correct();
      else if(kind==='bad')GameAudio.wrong();
      else if(kind==='tick')GameAudio.tick();
      else if(kind==='thurible')GameAudio.thurible(1,.25);
      else if(kind==='fanfare')GameAudio.altarBell(.65);
    }catch{}
  }
  function load(){
    storageError='';
    try{records=normalisePracticeRecords(JSON.parse(localStorage.getItem(PRACTICE_STORAGE_KEY)));}
    catch(error){records=normalisePracticeRecords(null);storageError='Practice records could not be loaded: '+error.message;}
  }
  function announce(text){byId('practiceFeedback').textContent=text;}
  function setProgress(current,total,statuses=[]){
    const bar=byId('practiceProgress');
    if(!bar)return;
    if(!total||total<=0){bar.hidden=true;bar.replaceChildren();return;}
    bar.hidden=false;
    const label=node('span','Step '+Math.min(current+1,total)+' of '+total);
    label.className='practiceProgressLabel';
    const pips=node('div');pips.className='practicePips';pips.setAttribute('aria-hidden','true');
    for(let i=0;i<total;i++){
      const pip=node('span');
      const st=statuses[i]||(i<current?'done':i===current?'current':'upcoming');
      pip.className='practicePip '+st;
      pips.append(pip);
    }
    bar.replaceChildren(label,pips);
  }
  function starsHtml(count,max=3){
    let html='<span class="practiceStars" aria-hidden="true">';
    for(let i=1;i<=max;i++){
      html+='<span class="practiceStar '+(i<=count?'filled':'empty')+'">&#9733;</span>';
    }
    return html+'</span>';
  }
  function clear(){
    byId('practiceBoard')?.remove();
    byId('practiceHud3d')?.remove();
    if(typeof Practice3D!=='undefined')Practice3D.unmount();
    if(opened&&typeof controls!=='undefined')controls.enabled=true;
    byId('practiceRoom').classList.remove('handsOn','visualPractice','stage3d');
    byId('practiceScene').setAttribute('aria-label','Practice church view');
    byId('practiceContent').replaceChildren();byId('practiceMarkers').replaceChildren();
    byId('practiceLeaders').replaceChildren();
    setProgress(0,0);
    announce('');
  }
  function visualBoard(label,extraClass=''){
    byId('practiceBoard')?.remove();
    byId('practiceRoom').classList.add('handsOn','visualPractice');
    const board=node('div');board.id='practiceBoard';board.setAttribute('aria-label',label);
    if(extraClass)board.classList.add(extraClass);
    byId('practiceScene').append(board);
    return board;
  }
  function menu(){
    round=null;clear();
    byId('practiceTitle').textContent='Practice room';
    byId('practiceMenu').hidden=true;
    const content=byId('practiceContent');
    const totalGames=PRACTICE_GAMES.length;
    const completedCount=PRACTICE_GAMES.filter(([id])=>records.games[id]).length;
    const totalStars=PRACTICE_GAMES.reduce((sum,[id])=>sum+(records.games[id]?.stars||0),0);
    const maxStars=totalGames*3;

    const summary=node('div');summary.className='practiceMasteryCard';
    const sumHead=node('div');sumHead.className='practiceMasteryHead';
    sumHead.append(node('strong','Mastery: '+completedCount+' / '+totalGames+' games'),node('span','\u2605 '+totalStars+' / '+maxStars));
    const track=node('div');track.className='practiceMasteryTrack';
    const fill=node('div');fill.className='practiceMasteryFill';
    fill.style.width=(maxStars?Math.round(totalStars/maxStars*100):0)+'%';
    track.append(fill);
    summary.append(sumHead,track);
    content.append(summary);

    content.append(node('p','Optional exercises with untimed alternatives. Completion and 1-3 performance stars are separate from The Path. Illustrative, not an approved ceremonial.'));
    content.append(node('p','Preparation and procession support only the four ordinary Mass arrangements listed inside them, not special rites or celebrations with a Bishop. M.C. inspection covers only the labelled pre-Mass preparation set.'));
    if(storageError)announce(storageError);

    const board=visualBoard('Practice room games','practiceHub');
    const header=node('div');header.className='practiceHubHeader';
    const titleWrap=node('div');
    titleWrap.append(node('h3','Choose a practice exercise'),node('p','Pick any card to begin. Replay freely to improve accuracy.'));
    header.append(titleWrap);

    const filters=node('div');filters.className='practiceCategoryTabs';
    const categories=[['all','All ('+totalGames+')'],['orientation','Church & Order'],['preparation','Preparation & Care'],['handson','Virtual Coordination']];
    for(const [catId,catName] of categories){
      const tab=button(catName,()=>{activeCategory=catId;renderHubCards(grid,filters);});
      tab.dataset.cat=catId;tab.setAttribute('aria-pressed',String(activeCategory===catId));
      filters.append(tab);
    }
    header.append(filters);board.append(header);

    const grid=node('div');grid.className='practiceHubGrid';board.append(grid);
    renderHubCards(grid,filters);
  }
  function gameBannerSvg(id){
    if(id==='MG01')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#dfeaf0"/><path d="M55 74 V26 Q110 2 165 26 V74Z" fill="#f7eed9" stroke="#b39869" stroke-width="2"/><rect x="82" y="48" width="56" height="22" fill="#c9a578" stroke="#7d5d38"/><path d="M110 18 V38 M102 26 H118" stroke="#c89a32" stroke-width="3"/><circle cx="72" cy="40" r="10" fill="#165ab8"/><text x="72" y="44" text-anchor="middle" font-size="11" font-weight="bold" fill="#fff">1</text><circle cx="148" cy="44" r="10" fill="#28733e"/><text x="148" y="48" text-anchor="middle" font-size="11" font-weight="bold" fill="#fff">2</text></svg>';
    if(id==='MG02')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#efe2c6"/><rect x="24" y="10" width="172" height="54" rx="4" fill="#a8794c" stroke="#6c4928" stroke-width="2"/><rect x="32" y="16" width="156" height="42" fill="#6f4c2d"/><line x1="32" y1="38" x2="188" y2="38" stroke="#caa77d" stroke-width="3"/><path d="M58 19 H76 Q75 29 67 30 V36 H73 V38 H61 V36 H67 V30 Q59 29 58 19Z" fill="#ecc55d"/><rect x="102" y="19" width="18" height="19" rx="2" fill="#b33b2e"/><rect x="142" y="21" width="11" height="17" rx="3" fill="#cde6ee"/><rect x="157" y="21" width="11" height="17" rx="3" fill="#a84356"/></svg>';
    if(id==='MG03')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#e6dcc6"/><polygon points="75,4 145,4 176,74 44,74" fill="#faf3e3" stroke="#bfa97c" stroke-width="1.5"/><circle cx="110" cy="18" r="5" fill="#27683d"/><circle cx="88" cy="36" r="5" fill="#f8f4e6" stroke="#7c633b"/><circle cx="110" cy="36" r="5" fill="#f8f4e6" stroke="#7c633b"/><line x1="110" y1="26" x2="110" y2="44" stroke="#c89a32" stroke-width="2.5"/><circle cx="132" cy="36" r="5" fill="#f8f4e6" stroke="#7c633b"/><circle cx="110" cy="57" r="6" fill="#d4aa46"/></svg>';
    if(id==='MG04')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#e6eef7"/><rect x="16" y="20" width="48" height="34" rx="6" fill="#fffaf0" stroke="#4f74a6" stroke-width="2"/><rect x="86" y="20" width="48" height="34" rx="6" fill="#fffaf0" stroke="#4f74a6" stroke-width="2"/><rect x="156" y="20" width="48" height="34" rx="6" fill="#d8f0df" stroke="#28733e" stroke-width="2"/><path d="M67 37 H82 M78 33 L83 37 L78 41 M137 37 H152 M148 33 L153 37 L148 41" stroke="#1e569c" stroke-width="2.5" fill="none" stroke-linecap="round"/><text x="40" y="41" text-anchor="middle" font-size="13" font-weight="bold" fill="#2b3e56">1</text><text x="110" y="41" text-anchor="middle" font-size="13" font-weight="bold" fill="#2b3e56">2</text><text x="180" y="41" text-anchor="middle" font-size="13" font-weight="bold" fill="#1d5b2f">3?</text></svg>';
    if(id==='MG05')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#efe4d2"/><rect x="36" y="10" width="148" height="52" rx="5" fill="#6b3e22"/><rect x="43" y="14" width="66" height="44" rx="2" fill="#fffaf0"/><rect x="111" y="14" width="66" height="44" rx="2" fill="#fffaf0"/><line x1="52" y1="24" x2="98" y2="24" stroke="#9b2b25" stroke-width="2.5"/><line x1="52" y1="32" x2="96" y2="32" stroke="#cbb896" stroke-width="2"/><line x1="120" y1="24" x2="166" y2="24" stroke="#9b2b25" stroke-width="2.5"/><line x1="120" y1="32" x2="164" y2="32" stroke="#cbb896" stroke-width="2"/><path d="M74 52 V69 L79 65 L84 69 V52Z" fill="#c8962e"/><path d="M102 52 V71 L107 67 L112 71 V52Z" fill="#9f2d2d"/><path d="M138 52 V69 L143 65 L148 69 V52Z" fill="#2f6f46"/></svg>';
    if(id==='MG06')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#ece2ce"/><rect x="66" y="34" width="88" height="28" fill="#c6a37f" stroke="#7d5d3d"/><rect x="64" y="31" width="92" height="8" fill="#fffdf5"/><circle cx="110" cy="36" r="18" fill="#ffffffcc" stroke="#1e569c" stroke-width="3"/><line x1="123" y1="49" x2="137" y2="63" stroke="#1e569c" stroke-width="4" stroke-linecap="round"/><path d="M103 36 L108 41 L118 30" fill="none" stroke="#28733e" stroke-width="3" stroke-linecap="round"/></svg>';
    if(id==='MG08')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#efe6d3"/><rect x="18" y="18" width="56" height="44" rx="6" fill="#dff2e3" stroke="#498a5b" stroke-width="2"/><rect x="82" y="18" width="56" height="44" rx="6" fill="#e9e4d8" stroke="#8d7f66" stroke-width="2"/><rect x="146" y="18" width="56" height="44" rx="6" fill="#fbe4df" stroke="#ba553f" stroke-width="2"/><path d="M38 41 L44 47 L55 34" fill="none" stroke="#28733e" stroke-width="3" stroke-linecap="round"/><line x1="100" y1="40" x2="120" y2="40" stroke="#6b5d49" stroke-width="3" stroke-linecap="round"/><path d="M166 32 L182 48 M182 32 L166 48" stroke="#b9422c" stroke-width="3" stroke-linecap="round"/></svg>';
    if(id==='MG10')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#1f1a15"/><circle cx="46" cy="34" r="13" fill="none" stroke="#ffd35c" stroke-width="2.5" opacity=".7"/><circle cx="110" cy="24" r="15" fill="none" stroke="#3ce882" stroke-width="3"/><circle cx="174" cy="34" r="13" fill="none" stroke="#ffd35c" stroke-width="2.5" opacity=".7"/><line x1="110" y1="6" x2="122" y2="46" stroke="#bfa46b" stroke-width="2"/><path d="M108 46 H136 L130 60 H114Z" fill="#d9b258"/><path d="M108 46 Q122 33 136 46Z" fill="#ecc96e"/><circle cx="102" cy="30" r="6" fill="#e5e0d8" opacity=".4"/><circle cx="112" cy="22" r="8" fill="#e5e0d8" opacity=".35"/></svg>';
    if(id==='MG11')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#141926"/><rect x="44" y="42" width="18" height="24" rx="2" fill="#fbf1d6"/><path d="M53 26 Q47 34 53 40 Q59 34 53 26Z" fill="#ff9f2e"/><rect x="102" y="26" width="14" height="40" rx="2" fill="#fbf1d6"/><path d="M109 11 Q104 19 109 24 Q114 19 109 11Z" fill="#ff9f2e"/><rect x="156" y="14" width="24" height="52" rx="3" fill="#fbf1d6"/><path d="M168 24 V44 M160 32 H176" stroke="#a82b24" stroke-width="3"/><circle cx="168" cy="12" r="8" fill="none" stroke="#4ee08a" stroke-width="2" stroke-dasharray="3 2"/></svg>';
    if(id==='MG13')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#231c17"/><rect x="28" y="42" width="164" height="28" fill="#f7f1e3" stroke="#bfa97c"/><rect x="78" y="42" width="64" height="18" fill="#fffdf8" stroke="#9b2c25" stroke-width="1.2"/><path d="M132 16 H156 L149 28 H139 L144 35 V42 H147 H141 V35 L139 28 Z" fill="#d8ae48" stroke="#7d5d1a"/><path d="M101 24 A11 11 0 0 0 101 44 Z" fill="#faf0d8" stroke="#c8b38a"/><path d="M106 24 A11 11 0 0 1 106 44 Z" fill="#faf0d8" stroke="#c8b38a"/><circle cx="122" cy="24" r="2.6" fill="#faf0d8"/><path d="M44 74 L74 48 L88 53 L64 74Z" fill="#275b35"/><path d="M176 74 L146 48 L132 53 L156 74Z" fill="#275b35"/><circle cx="84" cy="49" r="5" fill="#e2b696"/><circle cx="136" cy="49" r="5" fill="#e2b696"/></svg>';
    return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#1c1816"/><path d="M54 34 H166 L150 64 H70 Z" fill="#c79e43" stroke="#856522" stroke-width="2"/><ellipse cx="110" cy="34" rx="56" ry="10" fill="#3a332d" stroke="#ecc55d" stroke-width="2.5"/><circle cx="82" cy="34" r="10" fill="#ff982b"/><circle cx="110" cy="31" r="11" fill="#e54d1b"/><circle cx="138" cy="34" r="10" fill="#52565e"/><circle cx="110" cy="31" r="17" fill="none" stroke="#4ee08a" stroke-width="2"/></svg>';
  }
  function renderHubCards(grid,filters){
    for(const b of filters.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.cat===activeCategory));
    grid.replaceChildren();
    for(const [id,title] of PRACTICE_GAMES){
      const meta=(typeof PRACTICE_GAME_META!=='undefined'&&PRACTICE_GAME_META[id])||{category:'orientation',categoryLabel:'Practice',icon:'star',modeLabel:'Exercise',tagline:''};
      if(activeCategory!=='all'&&meta.category!==activeCategory)continue;
      const record=records.games[id];
      const card=button('',()=>start(id));
      card.className='practiceHubCard cat-'+meta.category+(record?' completed':'');
      card.dataset.game=id;
      card.setAttribute('aria-label',id+' '+title+(record?' - '+record.completed+' completed, best '+record.stars+'/3 stars':' - not yet played'));

      const banner=node('div');banner.className='practiceHubBanner';
      banner.innerHTML=gameBannerSvg(id);
      const modePill=node('span',meta.modeLabel||meta.categoryLabel);modePill.className='practiceModePill';
      const idPill=node('span',id);idPill.className='practiceIdPill';
      banner.append(idPill,modePill);

      const body=node('div');body.className='practiceHubBody';
      const h=node('strong',title);h.className='practiceHubTitle';
      const desc=node('span',meta.tagline);desc.className='practiceHubDesc';
      body.append(h,desc);

      const foot=node('div');foot.className='practiceHubFoot';
      const stars=node('span');stars.innerHTML=starsHtml(record?record.stars:0,3);
      const runs=node('small',record?record.completed+' run'+(record.completed===1?'':'s'):'New');
      foot.append(stars,runs);

      card.append(banner,body,foot);
      grid.append(card);
    }
  }
  function open(){
    if(opened)return;
    const wasAttract=typeof MassTrailer!=='undefined'&&MassTrailer.isAttract();
    if(typeof MassTrailer!=='undefined'){
      if(MassTrailer.isFull())MassTrailer.close();
      MassTrailer.stopAttract();
    }
    saved={focus:document.activeElement,position:camera3d.position.clone(),target:controls.target.clone(),
      mode:cameraMode,cameraSelect:byId('camera').value,follow:followPosition,fov:camera3d.fov,enabled:controls.enabled,
      damping:controls.enableDamping,wasAttract,
      parent:renderer.domElement.parentNode,next:renderer.domElement.nextSibling,
      setupHidden:byId('gameSetup').hidden,playing:playing3d,started:performance.now()};
    pauseGameTasks();
    setPlaying(false);
    load();opened=true;
    byId('practiceClose').textContent=saved.setupHidden?'Return to simulator':'Return to setup';
    byId('gameSetup').hidden=true;byId('practiceRoom').hidden=false;
    saved.inert=[...document.body.children].filter(n=>n!==byId('practiceRoom')&&n.tagName!=='SCRIPT')
      .map(n=>[n,n.inert]);
    for(const [n] of saved.inert)n.inert=true;
    byId('practiceScene').append(renderer.domElement);
    controls.enabled=true;controls.enableDamping=false;camera3d.fov=45;setCamera('overview');
    menu();byId('practiceClose').focus();
  }
  function close(){
    if(!opened)return;
    opened=false;round=null;clear();byId('practiceRoom').hidden=true;
    byId('practiceMarkers').replaceChildren();
    byId('practiceLeaders').replaceChildren();
    for(const [n,inert] of saved.inert)n.inert=inert;
    saved.parent.insertBefore(renderer.domElement,saved.next);
    const viewport=byId('viewport');
    renderer.setSize(viewport.clientWidth,viewport.clientHeight);
    camera3d.aspect=viewport.clientWidth/viewport.clientHeight;
    camera3d.fov=saved.fov;camera3d.updateProjectionMatrix();
    cameraMode=saved.mode;followPosition=saved.follow;
    byId('camera').value=saved.cameraSelect;controls.enabled=saved.enabled;controls.enableDamping=saved.damping;
    camera3d.position.copy(saved.position);controls.target.copy(saved.target);controls.update();
    byId('gameSetup').hidden=saved.setupHidden;
    const elapsed=performance.now()-saved.started;
    if(game.active)game.active.started+=elapsed;
    if(gameView.tween)gameView.tween.started+=elapsed;
    if(gameView.speaker)gameView.speaker.started+=elapsed;
    for(const key of Object.keys(game.kneel||{}))game.kneel[key]+=elapsed/1000;
    resumeGameTasks();
    if(saved.playing)setPlaying(true);
    if(saved.wasAttract&&!saved.setupHidden&&typeof game!=='undefined'&&game.phase==='setup'&&typeof MassTrailer!=='undefined'){
      MassTrailer.startAttract();
    }
    if(saved.focus?.isConnected)saved.focus.focus();
  }
  function start(id,mode='standard'){
    clear();
    byId('practiceMenu').hidden=false;
    round={id,seed:Date.now()+':'+(++serial),scenario:'weekday',placements:{},kits:{},wrong:0,index:0,hints:new Set(),statuses:[]};
    byId('practiceTitle').textContent=PRACTICE_GAMES.find(game=>game[0]===id)[1];
    if(['MG10','MG11','MG12'].includes(id)){renderHandsOn(mode);return;}
    if(id==='MG13'){renderAltar(mode==='standard'?'full':mode);return;}
    if(id==='MG06'){
      round.inspections=practiceInspectionRound(round.seed);round.answers=[];
      renderInspection();
    }else if(id==='MG04'){
      round.scenario='sunday';round.questions=practiceSequenceRound(round.scenario,round.seed);round.answers=[];
      renderSequence();
    }else if(id==='MG05'){
      round.bookRole='P';round.bookData=practiceBookRound(round.bookRole,round.seed);
      round.bookPhase='place';round.bookPage=0;round.ribbons={};round.activeRibbon=round.bookData.targets[0].id;
      round.bookAnswers=[];round.bookExpert=false;
      renderBookChallenge();
    }else if(id==='MG08'){
      round.scenario='sunday';round.packItems=practicePackAwayRound(round.scenario,round.seed);round.packChoices={};
      renderPackAway();
    }else if(id==='MG01'){
      setCamera('overview');
      const entries=buildSearchIndex([]).filter(entry=>searchTarget(entry));
      round.targets=practiceChurchRound(entries,round.seed);
      round.candidates=entries.filter(entry=>round.targets.some(t=>t.id===entry.id));
      if(!round.targets.length){announce('No supported scene targets are visible. Return to setup and select a church view.');return;}
      renderChurch();
    }else renderExercise(true);
  }

  // ---------- MG10, MG11, MG12 (3D Three.js Stage) ----------
  function attachDoneBanner(hud,onFinish=()=>finish(practiceHandsOnResult(round.hand)),onReplay=()=>renderHandsOn(round.hand.mode)){
    const banner=node('div');banner.id='practiceDoneBanner';banner.className='practiceDoneBanner';banner.hidden=true;
    const stars=node('div');stars.id='practiceDoneStars';
    const msg=node('strong','Round complete!');msg.id='practiceDoneTitle';
    const sub=node('span','');sub.id='practiceDoneSub';
    const row=node('div');row.className='practiceActionRow';
    const finBtn=button('\u2713 Finish & Save',onFinish);finBtn.className='practicePrimaryBtn';
    const replayBtn=button('\u21BB Play Again',onReplay);
    row.append(finBtn,replayBtn);
    banner.append(stars,msg,sub,row);
    hud.append(banner);
  }
  function renderHandsOn(mode){
    clear();lastFrame=performance.now();lastPaint=0;
    round.hand=practiceHandsOn(round.id,mode,round.seed);
    round.handHistory=[];round.handBadge=null;round.handPulseUntil=0;
    round.pointerTarget=null;round.swipeStart=null;round.prevLitCount=0;
    const content=byId('practiceContent');
    content.append(select('Controls (changing restarts this round)',[
      ['standard','Standard'],['slow','Slow'],['assisted','Assisted - untimed, manual timing steps']
    ],mode,value=>{renderHandsOn(value);announce('Round restarted with '+value+' controls.');}));
    content.append(node('p','Simulation only. No real flame, fuel, charcoal or hot equipment. Do not copy this game with real objects.'));

    if(typeof Practice3D!=='undefined'){
      round.stage3d=true;
      Practice3D.mount(round.id);
      if(typeof controls!=='undefined')controls.enabled=false;
      byId('practiceRoom').classList.add('stage3d');
      byId('practiceScene').setAttribute('aria-label',
        round.id==='MG10'?'3D thurible swing stage':round.id==='MG11'?'3D candle lighting stage':'3D charcoal kindling stage');
      const hud=node('div');hud.id='practiceHud3d';hud.setAttribute('role','region');
      hud.setAttribute('aria-label','3D mini-game overlay');
      byId('practiceScene').append(hud);

      if(round.id==='MG10'){
        content.append(node('p','Virtual coordination game, NOT an incensation rubric or universal swing pattern. Wait for the shrinking ring to turn GREEN, then click the glowing target (or press \u2190 \u2191 \u2192).'));
        hud.innerHTML=`
          <div class="hud3dTop">
            <div id="practiceDirectionBanner" class="practiceDirectionBanner"></div>
            <div id="practiceBeatStrip" class="practiceBeatStrip"></div>
            <div class="hud3dTopRight">
              <div id="practiceStreakPill" class="practiceStreakPill" hidden></div>
              <button type="button" class="hud3dResetBtn" id="practiceHudReset" aria-label="Reset round" title="Reset round">&#8635;</button>
            </div>
          </div>
          <div class="hud3dTargets" role="group" aria-label="Swing targets">
            <button type="button" class="hud3dTargetBtn" data-dir="left">\u25C0 Left</button>
            <button type="button" class="hud3dTargetBtn" data-dir="centre">\u25B2 Centre</button>
            <button type="button" class="hud3dTargetBtn" data-dir="right">Right \u25B6</button>
          </div>
          <div id="practiceFloatingJudge" class="practiceFloatingJudge" hidden></div>
          <div class="hud3dBottom">
            <div class="practiceMeter practiceMeter3d" aria-hidden="true">
              <span class="practiceBand"></span>
              <span id="practiceNeedle"></span>
            </div>
            <div class="hud3dHint">Wait for the ring to turn GREEN, then click the glowing target (or press &larr; &uarr; &rarr;)</div>
          </div>`;
        for(const tb of hud.querySelectorAll('.hud3dTargetBtn')){
          tb.onclick=()=>handsAction(tb.dataset.dir);
        }
        const btnRow=node('div');btnRow.className='practiceActionRow';
        btnRow.append(
          button('\u25C0 Swing Left',()=>handsAction('left')),
          button('\u25B2 Centre',()=>handsAction('centre')),
          button('Swing Right \u25B6',()=>handsAction('right'))
        );
        content.append(btnRow);
        if(mode==='assisted'){
          const stepBtn=button('Advance marker +10 (T)',()=>handsAction('step'));stepBtn.className='practicePrimaryBtn';
          content.append(stepBtn);
        }
        content.append(node('p',mode==='assisted'?'Time is stopped. Advance the marker to 50, then click the glowing target.':'Pendulum passes the golden centre arc cleanly; timing window is '+(mode==='slow'?'22-78 (wide).':'30-70.')));
      }else if(round.id==='MG11'){
        content.append(node('p','Candles progress from Easy (open wick) to Hard (deep wax crater). Guide the 3D flame over the wick and hold steady, or use \u2702 Trim wax rim if a deep candle is stubborn. Game progression only, not a ritual lighting order.'));
        hud.innerHTML=`
          <div class="hud3dTop">
            <div class="mg11Tray3d" id="practiceCandleTray"></div>
            <div class="hud3dTopRight">
              <div id="practiceCandleHint" class="hud3dCandleHint">Guide the flame to the wick</div>
              <button type="button" class="hud3dResetBtn" id="practiceHudReset" aria-label="Reset round" title="Reset round">&#8635;</button>
            </div>
          </div>
          <div class="hud3dMidTools">
            <button type="button" id="practiceTrimBtn" class="hud3dTrimBtn" hidden>\u2702 Trim wax rim</button>
          </div>
          <div class="hud3dBottom">
            <div class="mg11IgniteWrap" aria-hidden="true">
              <span class="mg11IgniteLabel">Ignition</span>
              <div class="mg11IgniteTrack"><div id="practiceIgniteFill" class="mg11IgniteFill"></div></div>
            </div>
            <div class="practiceBalance practiceBalance3d" aria-hidden="true">
              <span class="practiceDangerLeft"></span>
              <span class="practiceBand"></span>
              <span class="practiceDangerRight"></span>
              <span id="practiceBalanceNeedle"></span>
            </div>
            <div id="practiceBalanceText" class="hud3dBalanceText" aria-hidden="true"></div>
          </div>`;
        byId('practiceTrimBtn').onclick=()=>handsAction('trim');
        const dpad=node('div');dpad.className='practiceDpad';
        const up=button('\u25B2 Up',()=>handsAction('up'));up.className='dpadUp';
        const left=button('\u25C0 Left',()=>handsAction('left'));left.className='dpadLeft';
        const right=button('Right \u25B6',()=>handsAction('right'));right.className='dpadRight';
        const down=button('\u25BC Down',()=>handsAction('down'));down.className='dpadDown';
        dpad.append(up,left,right,down);
        content.append(dpad);
        const balRow=node('div');balRow.className='practiceActionRow';
        balRow.append(button('Balance -10 (A)',()=>handsAction('balanceLeft')),button('Balance +10 (D)',()=>handsAction('balanceRight')));
        content.append(balRow);
        const trimPanel=button('\u2702 Trim wax rim (X)',()=>handsAction('trim'));trimPanel.id='practiceTrimPanelBtn';
        const lightBtn=button('Light wick (L)',()=>handsAction('light'));lightBtn.className='practicePrimaryBtn';
        const actRow=node('div');actRow.className='practiceActionRow';
        actRow.append(trimPanel,lightBtn);
        content.append(actRow);
      }else{
        content.append(node('p','Abstract 3D charcoal-symbol puzzle, NOT an ignition procedure. Match the target glow level (arrows or mouse wheel), then click the 3D censer or press P on the green band.'));
        hud.innerHTML=`
          <div class="hud3dTop">
            <div class="mg12Tray3d" id="practiceCoalTray"></div>
            <div class="hud3dTopRight">
              <div id="practiceCoalHint" class="hud3dCandleHint">Match glow, then click censer on green</div>
              <button type="button" class="hud3dResetBtn" id="practiceHudReset" aria-label="Reset round" title="Reset round">&#8635;</button>
            </div>
          </div>
          <div class="hud3dBottom">
            <div class="mg12GlowBar3d" aria-hidden="true">
              <span class="mg12GlowLbl">Glow</span>
              <div class="mg12GlowTrack3d">
                <div id="practiceGlowTargetBand" class="mg12GlowTarget3d"></div>
                <div id="practiceGlowFill" class="mg12GlowFill3d"></div>
              </div>
              <strong id="practiceGlowReadout" class="mg12GlowVal">0 / 30</strong>
            </div>
            <div class="practiceMeter practiceMeter3d" aria-hidden="true">
              <span class="practiceBand"></span>
              <span id="practiceNeedle"></span>
            </div>
            <div class="hud3dHint">Scroll wheel or &larr;/&rarr; adjusts glow &middot; Click 3D bowl or press P on green</div>
          </div>`;
        const btnRow=node('div');btnRow.className='practiceActionRow';
        btnRow.append(button('Glow -10',()=>handsAction('less')),button('Glow +10',()=>handsAction('more')));
        const pulseBtn=button('Send symbolic pulse (P)',()=>handsAction('pulse'));pulseBtn.className='practicePrimaryBtn';
        content.append(btnRow,pulseBtn);
        if(mode==='assisted'){
          const stepBtn=button('Advance marker +10 (T)',()=>handsAction('step'));stepBtn.className='practicePrimaryBtn';
          content.append(stepBtn);
        }
        content.append(node('p',mode==='assisted'?'Time is stopped. Advance the marker to 50, then pulse.':'Marker repeats every '+(mode==='slow'?'4.4':'2')+' seconds. Centre is 50; target band is '+(mode==='slow'?'32-68.':'38-62.')));
      }
      byId('practiceHudReset').onclick=()=>renderHandsOn(round.hand.mode);
      attachDoneBanner(hud);
    }

    const stats=node('p');stats.id='practiceStats';content.append(stats);
    const utilRow=node('div');utilRow.className='practiceActionRow';
    const skip=button('Skip target',()=>handsAction('skip'));skip.id='practiceSkip';
    utilRow.append(skip,button('Finish round now',()=>finish(practiceHandsOnResult(round.hand))),
      button('\u21BB Reset round',()=>renderHandsOn(round.hand.mode)));
    content.append(utilRow);
    paintHandsOn();content.querySelector('select').focus();
    announce('New round. '+(mode==='assisted'?'Untimed controls enabled.':'Slow or Assisted controls are available.'));
  }
  function candleArtworkSvg(index,lit){
    const flame=lit?'<path class="candleFlameAnim" d="M40 6 Q32 18 40 26 Q48 18 40 6 Z" fill="#ff9f2e"/><path d="M40 12 Q36 20 40 25 Q44 20 40 12 Z" fill="#fff7c2"/>':'';
    if(index===0){
      return flame+'<line x1="40" y1="26" x2="40" y2="38" stroke="#3c2f24" stroke-width="2.2"/><rect x="22" y="38" width="36" height="54" rx="5" fill="#fffaf0" stroke="#9b7b43" stroke-width="2"/><path d="M12 92 H68 L60 106 H20 Z" fill="#cfa64d" stroke="#6f531d" stroke-width="2"/><rect x="28" y="106" width="24" height="8" rx="2" fill="#b48a34"/>';
    }
    if(index===1){
      return flame+'<line x1="40" y1="26" x2="40" y2="35" stroke="#3c2f24" stroke-width="2"/><rect x="30" y="35" width="20" height="58" rx="3" fill="#fffaf0" stroke="#9b7b43" stroke-width="2"/><path d="M22 93 H58 L46 102 V120 H58 L62 130 H18 L22 120 H34 V102 Z" fill="#d4aa46" stroke="#6f531d" stroke-width="2"/>';
    }
    return flame+'<line x1="40" y1="26" x2="40" y2="33" stroke="#3c2f24" stroke-width="2.4"/><rect x="24" y="33" width="32" height="74" rx="4" fill="#fff8e2" stroke="#9b7b43" stroke-width="2"/><path d="M40 46 V82 M29 61 H51" stroke="#b3342c" stroke-width="4" stroke-linecap="round"/><circle cx="40" cy="61" r="3" fill="#e5b84b"/><circle cx="40" cy="48" r="2.4" fill="#e5b84b"/><circle cx="40" cy="79" r="2.4" fill="#e5b84b"/><circle cx="31" cy="61" r="2.4" fill="#e5b84b"/><circle cx="49" cy="61" r="2.4" fill="#e5b84b"/><text x="36" y="42" font-size="8" font-weight="bold" fill="#8b2922">A</text><text x="36" y="95" font-size="8" font-weight="bold" fill="#8b2922">\u03A9</text><path d="M18 107 H62 L55 126 H25 Z" fill="#d4aa46" stroke="#6f531d" stroke-width="2"/>';
  }
  function handsAction(action){
    if(!round?.hand)return;
    const prev=round.hand;
    round.hand=practiceHandsOnAction(prev,action);
    const next=round.hand;
    if(prev.id==='MG10'&&['left','centre','right','skip'].includes(action)&&next.index>prev.index){
      const gained=next.correct-prev.correct;
      const q=next.lastSwing?.quality;
      const outcome=action==='skip'?'miss':q==='perfect'?'hit':gained===2?'hit':gained===1?'partial':'miss';
      round.handHistory[prev.index]=outcome;
      const label=action==='skip'?'Skipped':q==='perfect'?'PERFECT!':gained===2?'GOOD!':q==='timing'?'OFF-BEAT':'WRONG TARGET';
      round.handBadge={text:label,kind:outcome,until:performance.now()+1100};
      if(outcome==='hit')playCue('thurible');
      else playCue(outcome==='partial'?'tick':'bad');
    }else if(prev.id==='MG11'){
      if(next.correct>prev.correct){playCue('ok');round.pointerTarget=null;round.prevLitCount=next.lit.length;}
      else if(next.attempts>prev.attempts)playCue('bad');
      else if(action!=='step')playCue('tick');
    }else if(prev.id==='MG12'){
      if(next.correct>prev.correct){playCue('ok');round.handPulseUntil=performance.now()+650;}
      else if(next.attempts>prev.attempts){playCue('bad');round.handPulseUntil=performance.now()+450;}
      else if(action==='less'||action==='more')playCue('tick');
    }
    paintHandsOn(0);
    announce(round.hand.message+' '+byId('practiceStats').textContent);
  }
  function paintHandsOnVisuals(now=performance.now(),dt=0){
    const state=round?.hand,surface=byId('practiceHud3d')||byId('practiceBoard');
    if(!state||!surface)return;
    if(round.stage3d&&typeof Practice3D!=='undefined')Practice3D.update(state,dt,now);
    const total=state.id==='MG10'?8:3;
    setProgress(Math.min(state.index,total),total,
      state.id==='MG10'?Array.from({length:8},(_,i)=>round.handHistory[i]?(round.handHistory[i]==='hit'?'done':round.handHistory[i]==='partial'?'partial':'wrong'):i===state.index&&!state.done?'current':'upcoming'):
      Array.from({length:3},(_,i)=>i<state.index?(state.lit.includes(i)?'done':'wrong'):i===state.index&&!state.done?'current':'upcoming'));

    if(state.id==='MG10'){
      const needle=byId('practiceNeedle');
      if(needle)needle.style.left=state.phase*100+'%';
      const band=surface.querySelector('.practiceBand');
      if(band)band.style.width=state.mode==='slow'?'56%':'40%';
      const inWindow=Math.abs(state.phase-.5)<=(state.mode==='slow'?.28:.20)+1e-9;
      const dir=byId('practiceDirectionBanner');
      if(dir){
        if(state.done){dir.textContent='All 8 swings complete';dir.className='practiceDirectionBanner done';}
        else{
          const want=state.pattern[state.index];
          dir.textContent=(inWindow?'SWING NOW: ':'AIM ')+want.toUpperCase();
          dir.className='practiceDirectionBanner '+want+(inWindow?' ready':'');
        }
      }
      for(const tb of surface.querySelectorAll('.hud3dTargetBtn')){
        const active=!state.done&&tb.dataset.dir===state.pattern[state.index];
        tb.classList.toggle('active',active);
        tb.classList.toggle('green',active&&inWindow);
        tb.disabled=state.done;
      }
      const strip=byId('practiceBeatStrip');
      if(strip){
        strip.replaceChildren();
        for(let i=0;i<8;i++){
          const pip=node('span',String(i+1));
          const res=round.handHistory[i];
          pip.className='practiceBeatPip'+(res?' '+res:'')+(i===state.index&&!state.done?' active':'');
          strip.append(pip);
        }
      }
      const streak=byId('practiceStreakPill');
      if(streak){
        streak.hidden=!(state.streak>1);
        if(state.streak>1)streak.textContent='Streak \u00D7'+state.streak;
      }
      const badge=byId('practiceFloatingJudge');
      if(badge){
        if(round.handBadge&&now<round.handBadge.until){
          badge.hidden=false;badge.textContent=round.handBadge.text;badge.className='practiceFloatingJudge '+round.handBadge.kind;
        }else badge.hidden=true;
      }
    }else if(state.id==='MG11'){
      const c=state.candles[Math.min(state.index,2)];
      const steady=c?.steady||24,reach=c?.reach||9;
      const balNeedle=byId('practiceBalanceNeedle');
      if(balNeedle)balNeedle.style.left=(state.tilt+100)/2+'%';
      const band=surface.querySelector('.practiceBalance3d .practiceBand');
      if(band)band.style.width=steady+'%';
      const balText=byId('practiceBalanceText');
      if(balText)balText.textContent='Steadiness '+Math.round(state.tilt)+' (steady band -'+steady+' to +'+steady+'; reset at \u00B175)';
      const tray=byId('practiceCandleTray');
      if(tray){
        tray.replaceChildren(...state.candles.map((cd,i)=>{
          const isLit=state.lit.includes(i);
          const chip=node('div');chip.className='mg11TrayItem'+(isLit?' lit':i===state.index&&!state.done?' active':'');
          chip.innerHTML='<svg viewBox="0 0 80 140" width="24" height="38">'+candleArtworkSvg(i,isLit)+'</svg><span>'+cd.name+' <em>'+cd.difficulty+'</em></span>';
          return chip;
        }));
      }
      const canTrim=!state.done&&c&&c.wellDepth>0&&!c.trimmed;
      const trimHud=byId('practiceTrimBtn'),trimPanel=byId('practiceTrimPanelBtn');
      if(trimHud)trimHud.hidden=!canTrim;
      if(trimPanel)trimPanel.disabled=!canTrim;
      const igniteFill=byId('practiceIgniteFill');
      if(igniteFill)igniteFill.style.width=Math.round((state.ignite||0)*100)+'%';
      const hintEl=byId('practiceCandleHint');
      if(hintEl){
        if(state.done)hintEl.textContent='All three candles lit!';
        else{
          const reached=Math.hypot(state.x-c.x,state.y-c.y)<=reach;
          const balanced=Math.abs(state.tilt)<=steady;
          if(reached&&balanced)hintEl.textContent='Holding steady \u2014 lighting '+c.name+' ('+Math.round((state.ignite||0)*100)+'%)';
          else if(reached)hintEl.textContent='At the wick, but tilted \u2014 steady within -'+steady+'..+'+steady;
          else hintEl.textContent=c.difficulty+': guide flame to '+c.name+(canTrim?' (or Trim wax)':'');
        }
      }
    }else{
      const needle=byId('practiceNeedle');
      if(needle)needle.style.left=state.phase*100+'%';
      const band=surface.querySelector('.practiceBand');
      if(band)band.style.width=state.mode==='slow'?'36%':'24%';
      const targetGlow=state.glows[Math.min(state.index,2)];
      const coalTray=byId('practiceCoalTray');
      if(coalTray){
        coalTray.replaceChildren(...[0,1,2].map(i=>{
          const isLit=state.lit.includes(i),isActive=i===state.index&&!state.done;
          const chip=node('div','Coal '+(i+1)+(isLit?' \u2713':i<state.index?' (skipped)':''));
          chip.className='mg11TrayItem'+(isLit?' lit':isActive?' active':'');
          return chip;
        }));
      }
      const coalHint=byId('practiceCoalHint');
      if(coalHint){
        if(state.done)coalHint.textContent='All 3 charcoals addressed!';
        else{
          const glowOk=Math.abs(state.glow-targetGlow)<=10;
          coalHint.textContent=glowOk?'Glow matched ('+targetGlow+')! Click censer on green band':'Target glow: '+targetGlow+' (current '+state.glow+')';
        }
      }
      const fill=byId('practiceGlowFill'),tBand=byId('practiceGlowTargetBand'),readout=byId('practiceGlowReadout');
      if(fill&&tBand&&readout){
        fill.style.width=state.glow+'%';
        const matched=Math.abs(state.glow-targetGlow)<=10;
        fill.classList.toggle('matched',matched&&!state.done);
        const low=Math.max(0,targetGlow-10),high=Math.min(100,targetGlow+10);
        tBand.style.left=low+'%';tBand.style.width=(high-low)+'%';
        readout.textContent=state.done?'Done':state.glow+' / '+targetGlow;
      }
    }
    const doneBanner=byId('practiceDoneBanner');
    if(doneBanner){
      doneBanner.hidden=!state.done;
      if(state.done){
        const r=practiceHandsOnResult(state),stars=practiceStars(r.correct,r.total);
        const dStars=byId('practiceDoneStars'),dSub=byId('practiceDoneSub');
        if(dStars)dStars.innerHTML=starsHtml(stars,3);
        if(dSub)dSub.textContent=r.correct+' / '+r.total+' accuracy points \u2014 Save result or play again';
      }
    }
  }
  function paintHandsOnAria(){
    const state=round?.hand,surface=byId('practiceHud3d')||byId('practiceBoard');
    if(!state||!surface)return;
    const total=state.id==='MG10'?8:3;
    const target=state.done?'All targets visited - choose Finish round now.':
      state.id==='MG10'?'Swing '+(state.index+1)+' / 8: aim '+state.pattern[state.index]:
      state.id==='MG11'?'Candle '+(state.index+1)+' / 3: '+state.candles[state.index].name:
      'Symbol '+(state.index+1)+' / 3: target glow '+state.glows[state.index];
    const status=state.id==='MG11'?'Reach '+Math.round(state.x)+', '+Math.round(state.y)+'; steadiness '+Math.round(state.tilt)+'.':
      'Arc '+Math.round(state.phase*100)+' / 100.'+(state.id==='MG12'?' Glow '+state.glow+'.':'');
    byId('practiceStats').textContent=target+' '+status+' Targets visited: '+Math.min(total,state.index)+'.';
    const cue=byId('practiceBoardCue');
    if(cue)cue.textContent=target;
    surface.setAttribute('aria-label',target+' '+status);
    byId('practiceSkip').disabled=state.done;
  }
  function paintHandsOn(dt=0){
    paintHandsOnVisuals(performance.now(),dt);
    paintHandsOnAria();
  }

  // ---------- MG13: At the Altar (First-Person 3D) ----------
  function renderAltar(mode='full'){
    clear();lastFrame=performance.now();lastPaint=0;
    round.altar=practiceAltarRound(mode);
    const content=byId('practiceContent');
    content.append(select('Altar sequence',
      Object.entries(PRACTICE_ALTAR_MODES).map(([k,m])=>[k,m.label]),
      mode,value=>{renderAltar(value);announce('Altar sequence set to '+PRACTICE_ALTAR_MODES[value].label+'.');}));
    content.append(node('p','First-person priestly view: click glowing altar zones, staged items, or Host halves directly in 3D, or use the quick-action buttons below.'));
    const stats=node('p');stats.id='practiceStats';content.append(stats);

    const list=node('ol');list.id='practiceAltarList';list.className='practiceAltarList';
    for(const s of round.altar.steps){
      const li=node('li',s.title);
      li.dataset.stepId=s.id;
      list.append(li);
    }
    content.append(list);

    const utilRow=node('div');utilRow.className='practiceActionRow';
    const hintBtn=button('Hint',()=>altarAction('hint'));
    const skipBtn=button('Skip step',()=>altarAction('skip'));skipBtn.id='practiceSkip';
    utilRow.append(hintBtn,skipBtn,button('Finish round now',()=>finish(practiceAltarResult(round.altar))),
      button('\u21BB Reset round',()=>renderAltar(round.altar.mode)));
    content.append(utilRow);

    const has3D=typeof Practice3D!=='undefined';
    round.stage3d=has3D;
    if(has3D){
      byId('practiceRoom').classList.add('handsOn','stage3d');
      byId('practiceScene').setAttribute('aria-label','MG13 first-person 3D altar stage');
      if(typeof controls!=='undefined')controls.enabled=false;
      Practice3D.mount('MG13');
      const hud=node('div');hud.id='practiceHud3d';hud.setAttribute('role','region');
      hud.setAttribute('aria-label','First-person altar controls');
      const topBar=node('div');topBar.className='hud3dTop';
      const dirBanner=node('div','At the altar');dirBanner.id='practiceDirectionBanner';dirBanner.className='practiceDirectionBanner';
      const topRight=node('div');topRight.className='hud3dTopRight';
      const stepBadge=node('span','Step 1 / '+round.altar.steps.length);stepBadge.id='practiceAltarBadge';stepBadge.className='practiceStreakPill';
      const resetIconBtn=button('\u21BB',()=>renderAltar(round.altar.mode));
      resetIconBtn.id='practiceHudReset';resetIconBtn.className='hud3dResetBtn';
      resetIconBtn.setAttribute('aria-label','Restart round');resetIconBtn.title='Restart round';
      topRight.append(stepBadge,resetIconBtn);
      topBar.append(dirBanner,topRight);

      const midWrap=node('div');midWrap.className='hud3dAltarMid';
      const prayerRibbon=node('div','');prayerRibbon.id='practiceAltarPrayer';prayerRibbon.className='hud3dPrayerRibbon';
      midWrap.append(prayerRibbon);

      const bottom=node('div');bottom.className='hud3dBottom';
      const actionBar=node('div');actionBar.id='practiceAltarBar';actionBar.className='hud3dAltarBar';
      const altarButtons=[
        ['prep','zone:left','Missal \u2192 Left (1)'],
        ['prep','zone:centre','Corporal / Vessels \u2192 Centre (2)'],
        ['prep','zone:right','Purificator \u2192 Right (3)'],
        ['fraction','action:breakHost','Break Host (4)'],
        ['fraction','action:breakParticle','Detach Particle (5)'],
        ['fraction','zone:chalice','Place in Chalice (6)']
      ];
      for(const [phase,act,label] of altarButtons){
        const b=button(label,()=>altarAction(act));
        b.className='hud3dTargetBtn';
        b.dataset.phase=phase;
        b.dataset.action=act;
        actionBar.append(b);
      }
      const hudHintBtn=button('Hint',()=>altarAction('hint'));
      hudHintBtn.className='hud3dTargetBtn hud3dAltarHintBtn';
      actionBar.append(hudHintBtn);

      const hint=node('div','');hint.id='practiceAltarHint';hint.className='hud3dHint';
      bottom.append(actionBar,hint);
      hud.append(topBar,midWrap,bottom);
      attachDoneBanner(hud,()=>finish(practiceAltarResult(round.altar)),()=>renderAltar(round.altar.mode));
      byId('practiceScene').append(hud);
    }

    paintAltar();
    content.querySelector('select').focus();
    announce(round.altar.message);
  }
  function altarAction(action){
    if(!round?.altar)return;
    const prev=round.altar;
    round.altar=practiceAltarAction(prev,action);
    const next=round.altar;
    if(next.correct>prev.correct)playCue(next.done?'fanfare':'ok');
    else if(next.mistakes>prev.mistakes)playCue('bad');
    else playCue('tick');
    paintAltar();
    announce(next.message+' '+byId('practiceStats').textContent);
  }
  function paintAltar(){
    const state=round?.altar;
    if(!state)return;
    const total=state.steps.length;
    const cur=state.done?null:state.steps[state.index];
    setProgress(state.index,total,state.steps.map((_,i)=>i<state.index?'done':i===state.index&&!state.done?'current':'upcoming'));
    const statsText=(cur?(cur.phase==='fraction'?'Agnus Dei':'Preparation')+' '+(state.index+1)+'/'+total+': '+cur.title:
      'All '+total+' altar steps completed.')+' Accuracy: '+state.correct+' / '+Math.max(total,state.attempts)+'.';
    byId('practiceStats').textContent=statsText;
    const skipBtn=byId('practiceSkip');
    if(skipBtn)skipBtn.disabled=state.done;

    const list=byId('practiceAltarList');
    if(list){
      [...list.children].forEach((li,i)=>{
        const step=state.steps[i];
        li.className=i<state.index?'done':i===state.index&&!state.done?'current':'';
        li.textContent=(i<state.index?'\u2713 ':'')+(step?step.title:'');
      });
    }

    const dirBanner=byId('practiceDirectionBanner');
    if(dirBanner){
      dirBanner.textContent=state.done?'Altar rite complete!':(cur.phase==='fraction'?'Agnus Dei: ':'Prep: ')+cur.title;
      dirBanner.className='practiceDirectionBanner'+(state.done?' done ready':'');
    }
    const badge=byId('practiceAltarBadge');
    if(badge)badge.textContent='Step '+Math.min(state.index+(state.done?0:1),total)+' / '+total;
    const prayer=byId('practiceAltarPrayer');
    if(prayer){
      const pText=cur?(cur.prayer+' \u2014 '+cur.cite):'May this mingling of the Body and Blood of our Lord Jesus Christ bring eternal life to us who receive it. \u2014 GIRM 83, 155';
      prayer.textContent=pText;
    }
    const hintEl=byId('practiceAltarHint');
    if(hintEl)hintEl.textContent=state.message;

    const bar=byId('practiceAltarBar');
    if(bar){
      const curPhase=cur?cur.phase:state.steps[total-1].phase;
      const showHint=state.lastFeedback==='hint'||state.hintsUsed>0;
      for(const b of bar.querySelectorAll('button')){
        if(b.dataset.phase){
          b.hidden=b.dataset.phase!==curPhase;
          b.disabled=state.done;
          b.classList.toggle('green',showHint&&!!cur&&b.dataset.action===cur.target);
        }else{
          b.disabled=state.done;
        }
      }
    }

    const doneBanner=byId('practiceDoneBanner');
    if(doneBanner){
      doneBanner.hidden=!state.done;
      if(state.done){
        const r=practiceAltarResult(state),stars=practiceStars(r.correct,r.total);
        const dStars=byId('practiceDoneStars'),dSub=byId('practiceDoneSub');
        if(dStars)dStars.innerHTML=starsHtml(stars,3);
        if(dSub)dSub.textContent=r.correct+' / '+r.total+' accuracy points \u2014 Save result or play again';
      }
    }
  }

  // ---------- MG01: Know Your Church ----------
  function renderChurch(){
    const content=byId('practiceContent');content.replaceChildren();
    round.camFocus=null;setCamera('overview');
    setProgress(round.index,round.targets.length,round.statuses);
    const target=round.targets[round.index];
    content.append(node('p','Find '+(round.index+1)+' of '+round.targets.length+': '+(round.expert?target.clue:target.name)));
    content.append(node('p','Choose a numbered marker on the 3D scene. Lines connect displaced markers to their targets. Drag to orbit or scroll to zoom.'));
    const controlsRow=node('div');controlsRow.className='practiceActionRow';
    controlsRow.append(
      button(round.expert?'Use Beginner named clues':'Use Expert description clues',()=>{round.expert=!round.expert;renderChurch();}),
      button('Reset view',()=>{round.camFocus=null;setCamera('overview');announce('Camera reset to overview.');})
    );
    content.append(controlsRow);
    const hintBtn=button('Picture hint',()=>{
      round.hints.add(target.id);
      const hintBox=byId('practiceHint');
      hintBox.hidden=false;
      hintBox.innerHTML='<div class="practiceHintFrame">'+iconMarkup(target.icon,52)+'<div><strong>'+target.name+'</strong><small>'+target.ref+'</small></div></div>';
      playCue('tick');
      announce('Hint: '+target.name+'. '+target.ref);
    });
    content.append(hintBtn);
    const hint=node('div');hint.id='practiceHint';hint.hidden=true;content.append(hint);
    content.append(button('Reveal and continue',()=>{round.wrong++;playCue('bad');found(target,true);}));
    byId('practiceMarkers').replaceChildren();
    byId('practiceLeaders').replaceChildren();
    round.candidates.forEach((entry,index)=>{
      const marker=button(String(index+1),()=>{
        if(entry.id===target.id){playCue('ok');found(target,false);}
        else{
          round.wrong++;playCue('bad');
          marker.classList.remove('wrongPulse');void marker.offsetWidth;marker.classList.add('wrongPulse');
          announce('Not yet. That is '+entry.name+'. Try another marker.');
        }
      });
      marker.className='practiceMarker';marker.dataset.target=entry.id;
      marker.setAttribute('aria-label','Scene location '+(index+1));
      marker.onfocus=()=>marker.classList.add('focused');
      marker.onblur=()=>marker.classList.remove('focused');
      byId('practiceMarkers').append(marker);
      const line=document.createElementNS('http://www.w3.org/2000/svg','line');
      byId('practiceLeaders').append(line);
    });
    frame();
  }
  function found(target,revealed){
    round.statuses[round.index]=revealed?'wrong':'done';
    setProgress(round.index,round.targets.length,round.statuses);
    const sceneTarget=searchTarget(target);
    if(sceneTarget)round.camFocus={to:sceneTarget.position.clone().add(new THREE.Vector3(0,.6,0)),started:performance.now()};
    const feedback=(revealed?'Revealed: ':'Found: ')+target.name+'. '+target.clue+' '+target.ref;
    const marker=[...byId('practiceMarkers').children].find(n=>n.dataset.target===target.id);
    if(marker)marker.classList.add('correct');
    const nextBtn=button('Continue',()=>{
      round.index++;
      if(round.index===round.targets.length)finish({correct:round.targets.length,
        total:round.targets.length+round.wrong+round.hints.size,details:[]});
      else renderChurch();
    });
    nextBtn.className='practicePrimaryBtn';
    byId('practiceContent').replaceChildren(node('p',feedback),nextBtn);
    for(const n of byId('practiceMarkers').children)n.disabled=true;
    nextBtn.focus();announce(feedback);
  }

  // ---------- Illustrated SVG Libraries (MG02, MG03, MG06) ----------
  const pictureNames={lectionary:'Lectionary',missal:'Missal',chalice:'Chalice set',chalice2:'Second chalice',
    water:'Water cruet',wine:'Wine cruet',ciborium:'Altar breads',procCross:'Processional cross',
    altarCross:'Altar cross',procCandles:'Processional candles',gospels:'Gospels: procession',
    gospelsAltar:'Gospels: altar',thurible:'Thurible & boat',aspersory:'Holy-water set'};
  function picture(id){
    const book=colour=>'<path d="M20 22 L75 15 L83 68 L28 77Z" fill="'+colour+'"/><path d="M28 70 L80 62 L83 68 L28 77Z" fill="#fff5d5"/><path d="M45 27 L52 26 L53 38 L63 36 L64 43 L54 45 L56 59 L49 60 L47 46 L38 48 L37 41 L46 39Z" fill="#edc85d"/>';
    const cup='<path d="M27 21 H73 Q72 48 53 50 V67 H67 L73 76 H27 L33 67 H47 V50 Q28 48 27 21Z" fill="#d4aa46"/><ellipse cx="50" cy="21" rx="23" ry="6" fill="#f3d37e"/>';
    const cross='<path d="M46 9 H54 V26 H71 V34 H54 V81 H46 V34 H29 V26 H46Z" fill="#d4aa46"/>';
    const candle=x=>'<path d="M'+x+' 27 v45 h12 V27Z" fill="#fff8d8"/><path d="M'+(x+6)+' 9 Q'+(x-3)+' 22 '+(x+6)+' 25 Q'+(x+16)+' 21 '+(x+6)+' 9" fill="#e69b36"/><path d="M'+(x-4)+' 77 h20" stroke="#a27c2e" stroke-width="6"/>';
    let art;
    if(['lectionary','missal','gospels','gospelsAltar'].includes(id))art=book(id==='lectionary'?'#32716c':id==='missal'?'#b04436':'#9b742a');
    else if(['chalice','chalice2'].includes(id))art=cup+(id==='chalice'?'<path d="M60 31 L87 35 L82 59 L60 55Z" fill="#fff"/><ellipse cx="25" cy="71" rx="17" ry="5" fill="#edc85d"/>':'');
    else if(['procCross','altarCross'].includes(id))art=cross+(id==='altarCross'?'<path d="M30 81 H70" stroke="#71582d" stroke-width="7"/>':'');
    else if(id==='procCandles')art=candle(23)+candle(65);
    else if(id==='water'||id==='wine')art='<path d="M39 12 H59 V29 Q75 37 74 66 Q74 78 49 78 Q25 78 26 66 Q25 38 41 29Z" fill="#d4e5e9"/><path d="M29 52 H71 V66 Q71 75 49 75 Q29 75 29 66Z" fill="'+(id==='wine'?'#9e4053':'#6eb7d5')+'"/><path d="M73 36 Q96 35 87 58 L75 60 M37 13 H62" fill="none" stroke="#688592" stroke-width="5"/>';
    else if(id==='ciborium')art=cup+'<path d="M26 20 Q50 1 74 20Z" fill="#f3d37e"/><path d="M50 1 V14 M44 7 H56" stroke="#936a20" stroke-width="4"/>';
    else if(id==='thurible')art='<path d="M36 8 L24 56 M36 8 L61 56 M36 8 V56" fill="none" stroke="#6b6864" stroke-width="2"/><path d="M20 55 H65 L57 76 H28Z M24 52 Q42 31 62 52Z" fill="#d4aa46"/><path d="M72 72 Q82 55 94 72 L88 79 H75Z" fill="#d4aa46"/>';
    else art='<path d="M22 44 Q47 25 72 44 L64 75 H30Z" fill="#a5bec7"/><path d="M35 41 Q47 15 62 42 M70 69 L84 23" fill="none" stroke="#596f79" stroke-width="6"/><ellipse cx="85" cy="20" rx="8" ry="12" fill="#a5bec7"/>';
    return '<svg viewBox="0 0 100 90" aria-hidden="true" focusable="false"><g stroke="#594a34" stroke-width="1.5" stroke-linejoin="round">'+art+'</g></svg>';
  }
  function furnishing(id,cloth=true){
    let art;
    if(id==='altar')art='<path d="M15 30 H145 V45 H15Z M32 45 V83 H49 V45 M112 45 V83 H129 V45" fill="#c6a37f"/>'+
      (cloth?'<path d="M12 27 H148 V52 L137 58 V38 H25 V58 L12 52Z" fill="#fffdf3"/>':'');
    else if(id==='ambo'||id==='bookStand')art='<path d="M42 20 L110 10 L124 33 L56 44Z M64 42 H103 V80 H64Z M49 80 H119 V88 H49Z" fill="#a87d51"/><path d="M78 48 V72 M70 56 H88" stroke="#e8cd81" stroke-width="3"/>';
    else if(id==='chair')art='<path d="M50 10 H110 V57 H50Z M44 51 H117 V64 H44Z M49 64 V86 M111 64 V86" fill="#9b493c" stroke="#77542f" stroke-width="6"/>';
    else if(id==='crossStand')art='<path d="M76 5 H84 V21 H101 V29 H84 V77 H76 V29 H59 V21 H76Z M58 80 H102 V87 H58Z" fill="#c6a04d"/>';
    else if(id==='cupboard')art='<path d="M13 5 H147 V88 H13Z" fill="#92653e"/><path d="M21 13 H139 V79 H21Z" fill="#644930"/><path d="M21 45 H139 M80 13 V79" stroke="#c6a37f" stroke-width="5"/>';
    else if(id==='sacristy')art='<path d="M22 8 H138 V15 H22Z M28 15 V86 M132 15 V86 M28 49 H132" fill="none" stroke="#92653e" stroke-width="7"/><path d="M56 20 L49 27 L36 32 L47 49 L55 43 V76 H105 V43 L113 49 L124 32 L111 27 L104 20Z" fill="#f8f3da"/>';
    else art='<path d="M15 36 H145 V46 H15Z M28 46 V86 M132 46 V86" fill="#92653e"/><path d="M17 33 H143 V39 H17Z" fill="#fff5d5"/>';
    return '<svg viewBox="0 0 160 95" aria-hidden="true" focusable="false"><g stroke="#594a34" stroke-width="1.5">'+art+'</g></svg>';
  }

  // ---------- MG02: Sacristy Scramble ----------
  function renderPreparation(){
    const scrollTop=byId('practiceBoard')?.scrollTop||0;
    round.selected=null;
    const board=visualBoard('Sacristy preparation board');
    const placedCount=round.items.filter(i=>round.placements[i.id]&&round.placements[i.id]!=='cupboard').length;
    const neededCount=round.items.filter(i=>i.needed).length;
    const topBar=node('div');topBar.className='practiceBoardHeader';
    topBar.append(node('h3','Sacristy preparation board'),node('span','Placed from cupboard: '+placedCount+' \u00B7 Needed for this Mass: '+neededCount));
    board.append(topBar);
    const grid=node('div');grid.className='practicePrepGrid';board.append(grid);
    const places=[['cupboard','Cupboard - keep unused items here'],['sacristy','Sacristy - ready to carry'],
      ['altar','Altar'],['credence','Credence'],['ambo','Ambo'],['chair','Chair'],
      ['bookStand','Book stand'],['giftTable','Gifts table'],['crossStand','Cross stand']];
    for(const [id,name] of places){
      const zone=node('section');zone.className='practiceZone';zone.dataset.place=id;
      const destination=button('',()=>placeSelected(id));destination.className='practiceDestination';
      destination.innerHTML=furnishing(id);destination.append(node('span',name));
      destination.setAttribute('aria-label','Place selected object: '+name);
      zone.append(destination);
      const shelf=node('div');shelf.className='practiceShelf';zone.append(shelf);
      for(const item of round.items.filter(item=>(round.placements[item.id]||'cupboard')===id)){
        const object=button('',()=>{
          round.selected=round.selected===item.id?null:item.id;
          for(const n of board.querySelectorAll('[data-item]'))n.setAttribute('aria-pressed',String(n.dataset.item===round.selected));
          for(const z of board.querySelectorAll('.practiceZone'))z.classList.toggle('dropReady',!!round.selected&&z.dataset.place!==id);
          playCue('tick');
          announce(round.selected?'Picked up '+item.name+'. Choose a destination or the cupboard.':'Object put down.');
        });
        object.className='practiceObject';object.dataset.item=item.id;object.draggable=true;
        object.setAttribute('aria-pressed','false');object.setAttribute('aria-label',item.name+'; currently '+name);
        object.innerHTML=picture(item.id);object.append(node('span',pictureNames[item.id]));
        if(id!=='cupboard'){
          const result=practiceSacristyResult([item],round.placements).details[0];
          object.classList.add(result.correct?'placedRight':'placedWrong');
          object.append(node('small',result.correct?'\u2713 OK':'\u21BB Review'));
        }
        object.ondragstart=event=>{
          round.selected=item.id;event.dataTransfer.setData('text/plain',item.id);event.dataTransfer.effectAllowed='move';
          for(const z of board.querySelectorAll('.practiceZone'))z.classList.toggle('dropReady',z.dataset.place!==id);
        };
        object.ondragend=()=>{
          round.selected=null;
          for(const z of board.querySelectorAll('.practiceZone'))z.classList.remove('dropReady');
        };
        shelf.append(object);
      }
      zone.ondragover=event=>{if(round.selected){event.preventDefault();event.dataTransfer.dropEffect='move';}};
      zone.ondrop=event=>{event.preventDefault();placeSelected(id);};
      grid.append(zone);
    }
    board.scrollTop=scrollTop;
    function placeSelected(place){
      const item=round.items.find(item=>item.id===round.selected);
      if(!item){announce('Pick an object first, then choose its destination.');return;}
      round.placements[item.id]=place;
      const result=practiceSacristyResult([item],round.placements).details[0];
      playCue(result.correct?'ok':'bad');
      renderPreparation();
      byId('practiceBoard').querySelector('[data-item="'+item.id+'"]').focus({preventScroll:true});
      announce((result.correct?'Correct placement. ':'Review placement. ')+result.text+'. '+(item.reason||'')+' '+result.ref);
    }
  }

  // ---------- MG06: M.C. Spot-Check ----------
  function renderInspection(){
    clear();
    const scene=round.inspections[round.index],content=byId('practiceContent');
    setProgress(round.index,round.inspections.length,round.statuses);
    content.append(node('h3','Inspection '+(round.index+1)+' / '+round.inspections.length));
    content.append(node('p','Ordinary Mass, before the entrance: inspect the books, chalice and white altar cloth. Cross and two candles are already in place. Other preparation is assumed ready. This is a fixed illustrated training church, not your saved church layout.'));
    content.append(node('p','Click a misplaced object, or the furnishing missing its preparation. Some scenes are correct. Nothing is wrong merely because the Book of the Gospels is on the altar.'));
    const actionRow=node('div');actionRow.className='practiceActionRow';
    actionRow.append(button('Hint',()=>{playCue('tick');announce(scene.hint);}));
    const nothing=button('Nothing wrong',()=>inspect('nothing'));nothing.className='practicePrimaryBtn';
    actionRow.append(nothing);
    content.append(actionRow);
    const board=visualBoard('Before-Mass inspection scene');
    board.classList.add('practiceInspection');
    board.append(node('h3','Before the entrance'));
    const church=node('div');church.className='practiceChurch';board.append(church);
    const backdrop=node('div');backdrop.className='practiceChurchBack';backdrop.setAttribute('aria-hidden','true');
    backdrop.innerHTML='<svg viewBox="0 0 600 440" preserveAspectRatio="none"><path d="M0 0 H600 V440 H0Z" fill="#e4d6bc"/><path d="M0 240 H600 V440 H0Z" fill="#c7b394"/><g fill="#a8c6ce" stroke="#b09b78" stroke-width="10"><path d="M55 150 V70 Q85 0 115 70 V150Z"/><path d="M485 150 V70 Q515 0 545 70 V150Z"/></g><path d="M296 25 H304 V56 H328 V64 H304 V117 H296 V64 H272 V56 H296Z" fill="#806537"/><g fill="#fff8d8"><path d="M225 150 H233 V195 H225Z"/><path d="M367 150 H375 V195 H367Z"/></g><g fill="#c48b28"><path d="M228 136 Q218 146 228 149 Q238 145 228 136"/><path d="M370 136 Q360 146 370 149 Q380 145 370 136"/></g><path d="M0 340 H600 M0 400 H600 M200 240 L100 440 M400 240 L500 440" stroke="#ad9879" fill="none"/></svg>';
    backdrop.querySelector('svg').insertAdjacentHTML('beforeend','<g fill="#e1c29c" stroke="#e1c29c" stroke-width="4" stroke-linecap="round"><circle cx="300" cy="48" r="5"/><path d="M282 59 L300 64 L318 59 M300 64 V81 L296 101 M300 81 L304 101" fill="none"/></g>');
    church.append(backdrop);
    for(const [id,name] of [['altar','Altar'],['ambo','Ambo'],['chair','Chair'],['credence','Credence']]){
      const region=node('div');region.className='practiceScenePlace scene-'+id;region.dataset.place=id;
      const place=button('',()=>inspect(id));place.className='practiceFurnishing';place.dataset.inspect=id;
      place.innerHTML=furnishing(id,scene.cloth);place.append(node('span',name));
      place.setAttribute('aria-label','Inspect '+name+(id==='altar'?(scene.cloth?', with white cloth':', bare surface'):''));
      region.append(place);
      const props=node('div');props.className='practiceSceneObjects';region.append(props);
      for(const [item,location] of Object.entries(scene.props)){
        if(location!==id)continue;
        const object=button('',()=>inspect(item));object.dataset.inspect=item;object.className='practiceInspectObject';
        object.innerHTML=picture(item);object.append(node('span',pictureNames[item]));
        object.setAttribute('aria-label','Inspect '+pictureNames[item]+' at '+name);props.append(object);
      }
      if(id==='altar'&&scene.gospels){
        const gospel=button('',()=>inspect('gospels'));gospel.className='practiceInspectObject';gospel.dataset.inspect='gospels';
        gospel.innerHTML=picture('gospelsAltar');gospel.append(node('span','Gospels'));props.append(gospel);
      }
      church.append(region);
    }
    nothing.focus();
    function inspect(target){
      if(round.answered)return;
      round.answered=true;
      const result=practiceInspectionAnswer(scene,target);
      round.answers.push(result);
      round.statuses[round.index]=result.correct?'done':'wrong';
      setProgress(round.index,round.inspections.length,round.statuses);
      playCue(result.correct?'ok':'bad');
      for(const n of board.querySelectorAll('button')){
        n.disabled=true;
        if(n.dataset.inspect===result.target)n.classList.add('inspectionAnswer');
        else if(!result.correct&&n.dataset.inspect===target)n.classList.add('inspectionWrong');
      }
      const nextBtn=button(round.index+1===round.inspections.length?'Finish inspection':'Next scene',()=>{
        round.index++;round.answered=false;
        if(round.index===round.inspections.length)finish({correct:round.answers.filter(answer=>answer.correct).length,
          total:round.answers.length,details:round.answers});
        else renderInspection();
      });
      nextBtn.className='practicePrimaryBtn';
      content.replaceChildren(node('h3',result.correct?'Good inspection':'Review this scene'),
        node('p',result.text+' '+result.ref),
        node('p','Only the stated preparation set is assessed; this is not a complete inspection of a church.'),
        nextBtn);
      announce((result.correct?'Correct. ':'Not this time. ')+result.text+' '+result.ref);
      nextBtn.focus();
    }
  }

  // ---------- MG03: Line Up the Procession (Visual Aisle Board) ----------
  function rankIllustration(name){
    const person=(x,vest,item='')=>'<g transform="translate('+x+',4)"><circle cx="16" cy="11" r="6" fill="#f1d3b3" stroke="#5b462e" stroke-width="1.4"/><path d="M7 20 Q16 16 25 20 L27 48 H5 Z" fill="'+vest+'" stroke="#5b462e" stroke-width="1.4"/>'+item+'</g>';
    if(name==='Thurifer')return '<svg viewBox="0 0 56 56" aria-hidden="true">'+person(8,'#f8f4e6','<line x1="27" y1="28" x2="36" y2="44" stroke="#6f5830" stroke-width="1.6"/><circle cx="36" cy="46" r="5" fill="#d4aa46" stroke="#6f531d" stroke-width="1.4"/>')+'</svg>';
    if(name==='Cross between candles')return '<svg viewBox="0 0 92 56" aria-hidden="true">'+
      person(2,'#f8f4e6','<rect x="24" y="14" width="3.5" height="22" fill="#fff8d8" stroke="#8b6928" stroke-width="1"/><circle cx="25.7" cy="11" r="2.3" fill="#e69b36"/>')+
      person(30,'#f8f4e6','<path d="M16 4 V36 M10 11 H22" stroke="#d4aa46" stroke-width="3" stroke-linecap="round"/>')+
      person(58,'#f8f4e6','<rect x="4" y="14" width="3.5" height="22" fill="#fff8d8" stroke="#8b6928" stroke-width="1"/><circle cx="5.7" cy="11" r="2.3" fill="#e69b36"/>')+
      '</svg>';
    if(name==='Candle-bearers')return '<svg viewBox="0 0 68 56" aria-hidden="true">'+
      person(2,'#f8f4e6','<rect x="24" y="14" width="3.5" height="22" fill="#fff8d8" stroke="#8b6928" stroke-width="1"/><circle cx="25.7" cy="11" r="2.3" fill="#e69b36"/>')+
      person(34,'#f8f4e6','<rect x="4" y="14" width="3.5" height="22" fill="#fff8d8" stroke="#8b6928" stroke-width="1"/><circle cx="5.7" cy="11" r="2.3" fill="#e69b36"/>')+
      '</svg>';
    if(name==='Cross-bearer')return '<svg viewBox="0 0 56 56" aria-hidden="true">'+person(12,'#f8f4e6','<path d="M24 4 V36 M18 11 H30" stroke="#d4aa46" stroke-width="3" stroke-linecap="round"/>')+'</svg>';
    if(name==='Deacon')return '<svg viewBox="0 0 56 56" aria-hidden="true">'+person(12,'#2f6f46','<rect x="19" y="16" width="11" height="14" rx="1.5" fill="#d4aa46" stroke="#6a4f1f" stroke-width="1.2"/>')+'</svg>';
    if(name==='Priest')return '<svg viewBox="0 0 56 56" aria-hidden="true">'+person(12,'#27683d','<path d="M13 20 V48 M19 20 V48" stroke="#e4c36d" stroke-width="1.6"/>')+'</svg>';
    if(name==='Lector')return '<svg viewBox="0 0 56 56" aria-hidden="true">'+person(12,'#46586b','<rect x="19" y="21" width="10" height="12" rx="1.5" fill="#9b742a" stroke="#5b462e" stroke-width="1"/>')+'</svg>';
    return '<svg viewBox="0 0 56 56" aria-hidden="true">'+person(12,'#f8f4e6','')+'</svg>';
  }
  function renderProcessionBoard(){
    const scrollTop=byId('practiceBoard')?.scrollTop||0;
    const board=visualBoard('Procession line-up board','practiceAisleBoard');
    const head=node('div');head.className='practiceAisleEndpoint front';
    head.textContent='\u25B2 FRONT OF PROCESSION \u2014 TOWARDS THE ALTAR';
    board.append(head);

    const lane=node('div');lane.className='practiceAisleLane';board.append(lane);
    let dragRankId=null;
    round.order.forEach((id,index)=>{
      const rank=round.procession.ranks.find(r=>r.id===id);
      const card=node('div');card.className='practiceRankCard';card.draggable=true;card.dataset.rankCard=id;
      const num=node('span',String(index+1));num.className='practiceRankNum';
      const art=node('span');art.className='practiceRankArt';art.innerHTML=rankIllustration(rank.name);
      const info=node('div');info.className='practiceRankInfo';
      info.append(node('strong',rank.name));
      const kitSel=select('Carried',[ ['','Choose objects'],...round.procession.kits.map(k=>[k,k]) ],round.kits[id]||'',value=>{
        round.kits[id]=value;
        playCue('tick');
        updateProcessionAssigned();
      });
      kitSel.querySelector('select').dataset.rank=id;
      kitSel.querySelector('select').setAttribute('aria-label','Carried objects for '+rank.name);
      info.append(kitSel);

      const moves=node('div');moves.className='practiceRankMoves';
      for(const [delta,label,sym] of [[-1,'Move earlier','\u25B2'],[1,'Move later','\u25BC']]){
        const move=button(sym+' '+(delta<0?'Earlier':'Later'),()=>{
          const other=index+delta;
          [round.order[index],round.order[other]]=[round.order[other],round.order[index]];
          playCue('tick');
          renderExercise(false);
          byId('practiceBoard').querySelector('[data-rank="'+id+'"]')?.focus();
        });
        move.disabled=index+delta<0||index+delta>=round.order.length;
        move.setAttribute('aria-label',label+': '+rank.name);
        moves.append(move);
      }
      card.ondragstart=e=>{dragRankId=id;card.classList.add('dragging');e.dataTransfer.setData('text/plain',id);e.dataTransfer.effectAllowed='move';};
      card.ondragend=()=>{dragRankId=null;card.classList.remove('dragging');for(const c of lane.querySelectorAll('.dropOver'))c.classList.remove('dropOver');};
      card.ondragover=e=>{if(dragRankId&&dragRankId!==id){e.preventDefault();card.classList.add('dropOver');}};
      card.ondragleave=()=>card.classList.remove('dropOver');
      card.ondrop=e=>{
        e.preventDefault();card.classList.remove('dropOver');
        if(!dragRankId||dragRankId===id)return;
        const from=round.order.indexOf(dragRankId),to=round.order.indexOf(id);
        if(from<0||to<0)return;
        const [moved]=round.order.splice(from,1);
        round.order.splice(to,0,moved);
        playCue('tick');
        renderExercise(false);
      };
      card.append(num,art,info,moves);
      lane.append(card);
    });
    const tail=node('div');tail.className='practiceAisleEndpoint back';
    tail.textContent='ENTRANCE DOORS (BACK OF NAVE)';
    board.append(tail);
    board.scrollTop=scrollTop;
  }
  function updateProcessionAssigned(){
    const el=byId('practiceProcStatus');
    if(!el||!round?.order)return;
    const assigned=round.order.filter(id=>!!round.kits[id]).length;
    el.textContent='Objects assigned: '+assigned+' / '+round.order.length;
  }
  function renderExercise(reset){
    const content=byId('practiceContent');content.replaceChildren();
    content.append(select('Practice scenario',PRACTICE_SCENARIOS.map(s=>[s.id,s.name]),round.scenario,value=>{
      round.scenario=value;round.seed+=':scenario';renderExercise(true);announce('Scenario changed; a new round is ready.');
    }));
    if(round.id==='MG02'){
      if(reset){round.items=practiceSacristyRound(round.scenario,round.seed);round.placements={};}
      content.append(node('p','Pick an illustrated object, then tap a destination to place it; or drag with a mouse. Tab + Enter/Space works too. Leave unnecessary items in the cupboard.'));
      content.append(node('p','Selected preparations only. GIRM 118a places the Missal near the chair; the credence and book stand remain accepted schematic simulator alternatives. Altar cloth, fixed candles and other preparations are assumed ready.'));
      renderPreparation();
      const row=node('div');row.className='practiceActionRow';
      const fin=button('Finish preparation',()=>finish(practiceSacristyResult(round.items,round.placements)));fin.className='practicePrimaryBtn';
      row.append(button('Reset board',()=>{renderExercise(true);announce('All objects returned to the cupboard.');}),fin);
      content.append(row);
    }else{
      if(reset){
        round.procession=practiceProcessionRound(round.scenario,round.seed);
        round.order=round.procession.available.map(r=>r.id);round.kits={};
      }
      content.append(node('p','Front of procession first (top of aisle towards the altar). Reorder ranks by clicking Earlier/Later or dragging cards, and choose each rank\u2019s carried objects.'));
      content.append(node('p','The cross and two candles share one rank, not three single-file positions. Spacing and the unladen altar server arrangement are schematic (GIRM 120, 172, 188, 194).'));
      const status=node('p');status.id='practiceProcStatus';status.className='practiceInlineStat';content.append(status);
      renderProcessionBoard();
      updateProcessionAssigned();
      const fin=button('Finish procession',()=>finish(practiceProcessionResult(round.procession.ranks,round.order,round.kits)));
      fin.className='practicePrimaryBtn';
      content.append(fin);
    }
  }

  // ---------- MG04: What Comes Next? ----------
  function renderSequence(){
    clear();
    const content=byId('practiceContent');
    content.append(select('Practice scenario',PRACTICE_SEQUENCE_SCENARIOS,round.scenario,value=>{
      round.scenario=value;round.seed+=':seq';round.index=0;round.answers=[];round.statuses=[];
      round.questions=practiceSequenceRound(round.scenario,round.seed);
      renderSequence();announce('Scenario changed; new sequence round ready.');
    }));
    const q=round.questions[round.index];
    setProgress(round.index,round.questions.length,round.statuses);
    content.append(node('h3','Question '+(round.index+1)+' of '+round.questions.length));
    content.append(node('p',q.kind==='next'?'Read the current Mass moment on the board, then choose what comes immediately next (keys 1-4 also work).':'Reorder the four moments in liturgical sequence from earliest (1) to latest (4).'));

    const board=visualBoard('Mass sequence board','practiceSequenceBoard');
    round.seqAnswered=false;

    if(q.kind==='next'){
      const cur=node('div');cur.className='practiceSeqCurrent';
      const head=node('div');head.className='practiceSeqHead';
      const partPill=node('span',q.current.part);partPill.className='practicePartPill';
      const post=node('span');post.className='practicePostureBadge';post.innerHTML=iconMarkup(q.current.posture,18)+' '+q.current.posture;
      head.append(partPill,post);
      cur.append(head,node('h3',q.current.title),node('p',q.current.text));
      if(q.current.ref)cur.append(node('small',q.current.ref));
      board.append(cur);

      const arrow=node('div','\u2193 What comes immediately next? \u2193');arrow.className='practiceSeqArrow';
      board.append(arrow);

      const grid=node('div');grid.className='practiceSeqChoices';
      q.options.forEach((opt,idx)=>{
        const btn=button('',()=>submitNext(opt.id));
        btn.className='practiceSeqOption';btn.dataset.optId=opt.id;btn.dataset.choiceIndex=String(idx+1);
        const num=node('span',String(idx+1));num.className='practiceChoiceKey';
        const body=node('div');body.className='practiceChoiceBody';
        body.append(node('strong',opt.title),node('small',opt.part+' \u00B7 '+opt.posture));
        btn.append(num,body);
        grid.append(btn);
      });
      board.append(grid);
      board.querySelector('.practiceSeqOption')?.focus();
    }else{
      round.seqOrder=[...q.initialOrder];
      const hdr=node('div');hdr.className='practiceSeqOrderHead';
      hdr.append(node('h3','Put these four moments in order'),node('span',q.partLabel));
      board.append(hdr);
      const list=node('div');list.className='practiceSeqOrderList';board.append(list);
      const checkBtn=button('Check order',()=>submitOrder());checkBtn.className='practicePrimaryBtn';
      board.append(checkBtn);
      paintOrderList(list);
      list.querySelector('button')?.focus();
    }

    function paintOrderList(list){
      list.replaceChildren();
      let dragId=null;
      round.seqOrder.forEach((id,idx)=>{
        const item=q.items.find(x=>x.id===id);
        const row=node('div');row.className='practiceSeqOrderCard';row.draggable=true;row.dataset.seqId=id;
        const num=node('span',String(idx+1));num.className='practiceRankNum';
        const info=node('div');info.className='practiceRankInfo';
        info.append(node('strong',item.title),node('small',item.part+' \u00B7 '+item.posture));
        const moves=node('div');moves.className='practiceRankMoves';
        for(const [delta,label,sym] of [[-1,'Move earlier','\u25B2'],[1,'Move later','\u25BC']]){
          const m=button(sym,()=>{
            const other=idx+delta;
            [round.seqOrder[idx],round.seqOrder[other]]=[round.seqOrder[other],round.seqOrder[idx]];
            playCue('tick');
            paintOrderList(list);
            list.querySelector('[data-seq-id="'+id+'"] button:not(:disabled)')?.focus();
          });
          m.disabled=idx+delta<0||idx+delta>=round.seqOrder.length;
          m.setAttribute('aria-label',label+': '+item.title);
          moves.append(m);
        }
        row.ondragstart=e=>{dragId=id;row.classList.add('dragging');e.dataTransfer.setData('text/plain',id);};
        row.ondragend=()=>{dragId=null;row.classList.remove('dragging');for(const c of list.querySelectorAll('.dropOver'))c.classList.remove('dropOver');};
        row.ondragover=e=>{if(dragId&&dragId!==id){e.preventDefault();row.classList.add('dropOver');}};
        row.ondragleave=()=>row.classList.remove('dropOver');
        row.ondrop=e=>{
          e.preventDefault();row.classList.remove('dropOver');
          if(!dragId||dragId===id)return;
          const from=round.seqOrder.indexOf(dragId),to=round.seqOrder.indexOf(id);
          const [moved]=round.seqOrder.splice(from,1);
          round.seqOrder.splice(to,0,moved);
          playCue('tick');paintOrderList(list);
        };
        row.append(num,info,moves);
        list.append(row);
      });
    }
    function submitNext(chosenId){
      if(round.seqAnswered)return;
      round.seqAnswered=true;
      const res=practiceSequenceAnswer(q,chosenId);
      round.answers.push(res);
      round.statuses[round.index]=res.correct?'done':'wrong';
      setProgress(round.index,round.questions.length,round.statuses);
      playCue(res.correct?'ok':'bad');
      for(const b of board.querySelectorAll('.practiceSeqOption')){
        b.disabled=true;
        if(b.dataset.optId===res.target)b.classList.add('seqCorrect');
        else if(!res.correct&&b.dataset.optId===chosenId)b.classList.add('seqWrong');
      }
      showSequenceFeedback(res);
    }
    function submitOrder(){
      if(round.seqAnswered)return;
      round.seqAnswered=true;
      const res=practiceSequenceAnswer(q,round.seqOrder);
      round.answers.push(res);
      round.statuses[round.index]=res.correct?'done':'wrong';
      setProgress(round.index,round.questions.length,round.statuses);
      playCue(res.correct?'ok':'bad');
      for(const b of board.querySelectorAll('button'))b.disabled=true;
      board.querySelectorAll('.practiceSeqOrderCard').forEach((card,i)=>{
        card.draggable=false;
        card.classList.add(round.seqOrder[i]===q.correctOrder[i]?'seqCorrect':'seqWrong');
      });
      showSequenceFeedback(res);
    }
    function showSequenceFeedback(res){
      const nextBtn=button(round.index+1===round.questions.length?'Finish sequence':'Next question',()=>{
        round.index++;
        if(round.index===round.questions.length)finish({correct:round.answers.filter(a=>a.correct).length,total:round.answers.length,details:round.answers});
        else renderSequence();
      });
      nextBtn.className='practicePrimaryBtn';
      content.replaceChildren(node('h3',res.correct?'Correct':'Review sequence'),node('p',res.text+' '+res.ref),nextBtn);
      announce((res.correct?'Correct. ':'Review. ')+res.text+' '+res.ref);
      nextBtn.focus();
    }
    round.seqSubmitIndex=idx=>{
      const qCur=round.questions[round.index];
      if(!qCur||qCur.kind!=='next'||round.seqAnswered)return;
      const opt=qCur.options[idx];
      if(opt)submitNext(opt.id);
    };
  }

  // ---------- MG05: Book-Marker Challenge ----------
  function renderBookChallenge(){
    clear();
    const content=byId('practiceContent');
    const data=round.bookData;
    const totalSteps=data.targets.length*2;
    const currentStep=round.bookPhase==='place'?Object.keys(round.ribbons).length:data.targets.length+round.index;
    setProgress(Math.min(currentStep,totalSteps-1),totalSteps,round.statuses);

    content.append(select('Book & role',PRACTICE_BOOK_ROLES,round.bookRole,value=>{
      round.bookRole=value;round.seed+=':book';round.bookData=practiceBookRound(value,round.seed);
      round.bookPhase='place';round.bookPage=0;round.ribbons={};round.activeRibbon=round.bookData.targets[0].id;
      round.bookAnswers=[];round.index=0;round.statuses=[];
      renderBookChallenge();announce('Book changed to '+round.bookData.bookName+'.');
    }));

    if(round.bookPhase==='place'){
      content.append(node('h3','Phase 1: Place 4 silk ribbons'));
      content.append(node('p','Select a ribbon below, flip to the right part of '+data.bookName+', and click a section on the spread to clip your bookmark.'));
      const list=node('div');list.className='practiceRibbonList';
      for(const t of data.targets){
        const placedKey=round.ribbons[t.id];
        const placedTitle=placedKey!==undefined?data.pages.flatMap(p=>p.sections).find(s=>s.key===placedKey)?.title:'Not placed';
        const btn=button('',()=>{round.activeRibbon=t.id;playCue('tick');renderBookChallenge();});
        btn.className='practiceRibbonTask'+(round.activeRibbon===t.id?' active':'')+(placedKey!==undefined?' placed':'');
        btn.innerHTML='<span class="practiceRibbonSwatch" style="background:'+t.ribbon.hex+'"></span><span class="practiceRibbonMeta"><strong>'+t.ribbon.name+': '+t.title+'</strong><small>'+t.part+' \u00B7 '+placedTitle+'</small></span>';
        list.append(btn);
      }
      content.append(list);
      const placedCount=Object.keys(round.ribbons).length;
      const beginBtn=button('Begin find prompts ('+placedCount+' / 4 placed)',()=>{
        const phase1=practiceBookRibbonResult(data.targets,round.ribbons);
        round.phase1Result=phase1;
        phase1.details.forEach((d,i)=>{round.statuses[i]=d.correct?'done':'wrong';});
        round.bookPhase='find';round.index=0;round.bookAnswered=false;
        playCue('tick');
        renderBookChallenge();
        announce('Ribbons scored ('+phase1.correct+' of 4). Now find each section when prompted.');
      });
      beginBtn.className='practicePrimaryBtn';
      content.append(beginBtn);
    }else{
      const t=data.targets[round.index];
      content.append(node('h3','Phase 2: Prompt '+(round.index+1)+' of '+data.targets.length));
      content.append(button(round.bookExpert?'Use Beginner title clues':'Use Expert excerpt clues',()=>{round.bookExpert=!round.bookExpert;renderBookChallenge();}));
      const cueBox=node('div');cueBox.className='practiceBookCueBox';
      cueBox.append(node('strong',round.bookExpert?t.clue:t.title+' ('+t.part+')'));
      content.append(cueBox);
      content.append(node('p','Use your clipped ribbon tabs at the top of the book or the page tabs to jump to the passage, then click that section.'));
    }

    const board=visualBoard('Open liturgical book spread','practiceBookBoard');
    const topStrip=node('div');topStrip.className='practiceBookTabs';
    data.pages.forEach((pg,idx)=>{
      const tab=button(pg.part,()=>{round.bookPage=idx;playCue('tick');renderBookChallenge();});
      tab.className='practiceBookTab'+(idx===round.bookPage?' active':'');
      topStrip.append(tab);
    });
    board.append(topStrip);

    // Quick-jump ribbon bookmarks at the top of the spread
    const ribbonBar=node('div');ribbonBar.className='practiceRibbonBar';
    for(const t of data.targets){
      const key=round.ribbons[t.id];
      if(key===undefined)continue;
      const pgIdx=data.pages.findIndex(p=>p.sections.some(s=>s.key===key));
      const secTitle=data.pages[pgIdx]?.sections.find(s=>s.key===key)?.title||'Bookmark';
      const jump=button(t.ribbon.name.split(' ')[0]+': '+secTitle,()=>{
        if(pgIdx>=0){round.bookPage=pgIdx;playCue('tick');renderBookChallenge();}
      });
      jump.className='practiceRibbonBookmark';
      jump.style.setProperty('--ribbon',t.ribbon.hex);
      ribbonBar.append(jump);
    }
    if(ribbonBar.children.length)board.append(ribbonBar);

    const spread=node('div');spread.className='practiceBookSpread';
    const pg=data.pages[round.bookPage]||data.pages[0];
    const head=node('div');head.className='practiceBookSpreadHead';
    const prev=button('\u25C0 Prev',()=>{if(round.bookPage>0){round.bookPage--;playCue('tick');renderBookChallenge();}});
    prev.disabled=round.bookPage===0;
    const next=button('Next \u25B6',()=>{if(round.bookPage<data.pages.length-1){round.bookPage++;playCue('tick');renderBookChallenge();}});
    next.disabled=round.bookPage>=data.pages.length-1;
    head.append(prev,node('strong',pg.part+' (Page '+(round.bookPage+1)+' / '+data.pages.length+')'),next);
    spread.append(head);

    const secGrid=node('div');secGrid.className='practiceBookSections';
    for(const sec of pg.sections){
      const card=button('',()=>selectBookSection(sec));
      card.className='practiceBookSection'+(sec.today?'':' omitted');
      card.dataset.secKey=String(sec.key);
      const secHead=node('div');secHead.className='practiceBookSecHead';
      secHead.append(node('strong',sec.title));
      const badges=node('span');badges.className='practiceBookSecRibbons';
      for(const t of data.targets){
        if(round.ribbons[t.id]===sec.key){
          const tag=node('span',t.ribbon.name.split(' ')[0]);
          tag.className='practiceSilkTag';tag.style.background=t.ribbon.hex;
          badges.append(tag);
        }
      }
      secHead.append(badges);
      card.append(secHead);
      if(sec.note)card.append(node('small',sec.note));
      const preview=node('p',(sec.lines||[]).slice(0,2).join(' '));
      card.append(preview);
      secGrid.append(card);
    }
    spread.append(secGrid);board.append(spread);

    function selectBookSection(sec){
      if(round.bookPhase==='place'){
        const active=round.activeRibbon||data.targets[0].id;
        round.ribbons[active]=sec.key;
        const nextUnplaced=data.targets.find(t=>round.ribbons[t.id]===undefined);
        if(nextUnplaced)round.activeRibbon=nextUnplaced.id;
        playCue('tick');
        renderBookChallenge();
        announce('Clipped ribbon at '+sec.title+'.');
      }else{
        if(round.bookAnswered)return;
        round.bookAnswered=true;
        const target=data.targets[round.index];
        const res=practiceBookFindAnswer(target,sec.key);
        round.bookAnswers.push(res);
        const stepIdx=data.targets.length+round.index;
        round.statuses[stepIdx]=res.correct?'done':'wrong';
        setProgress(stepIdx,totalSteps,round.statuses);
        playCue(res.correct?'ok':'bad');
        for(const b of secGrid.querySelectorAll('button')){
          b.disabled=true;
          if(Number(b.dataset.secKey)===target.key)b.classList.add('bookCorrect');
          else if(!res.correct&&Number(b.dataset.secKey)===sec.key)b.classList.add('bookWrong');
        }
        const nextBtn=button(round.index+1===data.targets.length?'Finish book challenge':'Next prompt',()=>{
          round.index++;round.bookAnswered=false;
          if(round.index===data.targets.length){
            const details=[...round.phase1Result.details,...round.bookAnswers];
            finish({correct:round.phase1Result.correct+round.bookAnswers.filter(a=>a.correct).length,total:details.length,details});
          }else renderBookChallenge();
        });
        nextBtn.className='practicePrimaryBtn';
        content.replaceChildren(node('h3',res.correct?'Passage found':'Review passage'),node('p',res.text+' '+res.ref),nextBtn);
        announce((res.correct?'Correct. ':'Review. ')+res.text+' '+res.ref);
        nextBtn.focus();
      }
    }
  }

  // ---------- MG08: Pack Away Properly ----------
  function packIcon(id){
    if(/candle|paschal/.test(id))return 'candle';
    if(/proc/.test(id))return 'cross';
    if(/book/.test(id))return 'book';
    if(/vessel|hosts/.test(id))return 'chalice';
    if(/linen|dust/.test(id))return 'linen';
    if(/cruet|pour/.test(id))return 'cruets';
    if(/thurible|charcoal/.test(id))return 'thurible';
    if(/aspersory/.test(id))return 'sprinkler';
    if(/gift/.test(id))return 'credence';
    if(/vestment/.test(id))return 'vestment';
    if(/lamp/.test(id))return 'lamp';
    return 'sacristy';
  }
  function renderPackAway(){
    const scrollTop=byId('practiceBoard')?.scrollTop||0;
    clear();
    const content=byId('practiceContent');
    content.append(select('Practice scenario',PRACTICE_SCENARIOS.map(s=>[s.id,s.name]),round.scenario,value=>{
      round.scenario=value;round.seed+=':pack';round.packItems=practicePackAwayRound(value,round.seed);round.packChoices={};
      renderPackAway();announce('Scenario changed; new pack-away tray ready.');
    }));
    content.append(node('p','Sort every after-Mass item into the right bin: put away normally, leave as not used in this Mass, or refuse unsafe/improper actions. Pick a card and tap a bin, or drag with a mouse.'));
    const sortedCount=round.packItems.filter(i=>!!round.packChoices[i.id]).length;
    setProgress(sortedCount,round.packItems.length,round.packItems.map(i=>round.packChoices[i.id]?(round.packChoices[i.id]===i.expected?'done':'wrong'):'upcoming'));
    const stat=node('p','Sorted: '+sortedCount+' / '+round.packItems.length);stat.className='practiceInlineStat';content.append(stat);

    const row=node('div');row.className='practiceActionRow';
    const fin=button('Finish pack-away',()=>finish(practicePackAwayResult(round.packItems,round.packChoices)));
    fin.className='practicePrimaryBtn';
    row.append(button('Reset tray',()=>{round.packChoices={};renderPackAway();announce('All cards returned to the tray.');}),fin);
    content.append(row);

    const board=visualBoard('After-Mass pack-away board','practicePackBoard');
    round.packSelected=null;

    const tray=node('section');tray.className='practicePackTray';tray.dataset.bin='tray';
    const trayHead=button('After-Mass tray (tap to return a card here)',()=>sortSelected(''));
    trayHead.className='practiceBinHeader';
    tray.append(trayHead);
    const trayList=node('div');trayList.className='practicePackCards';tray.append(trayList);
    for(const item of round.packItems.filter(i=>!round.packChoices[i.id])){
      trayList.append(makePackCard(item,'tray'));
    }
    tray.ondragover=e=>{if(round.packSelected){e.preventDefault();}};
    tray.ondrop=e=>{e.preventDefault();sortSelected('');};
    board.append(tray);

    const binsGrid=node('div');binsGrid.className='practicePackBins';
    for(const [binId,binTitle] of PRACTICE_PACK_BINS){
      const bin=node('section');bin.className='practicePackBin bin-'+binId;bin.dataset.bin=binId;
      const head=button(binTitle,()=>sortSelected(binId));head.className='practiceBinHeader';
      head.setAttribute('aria-label','Sort selected card into '+binTitle);
      const list=node('div');list.className='practicePackCards';
      for(const item of round.packItems.filter(i=>round.packChoices[i.id]===binId)){
        list.append(makePackCard(item,binId));
      }
      bin.ondragover=e=>{if(round.packSelected){e.preventDefault();}};
      bin.ondrop=e=>{e.preventDefault();sortSelected(binId);};
      bin.append(head,list);
      binsGrid.append(bin);
    }
    board.append(binsGrid);
    board.scrollTop=scrollTop;

    function makePackCard(item,currentBin){
      const card=button('',()=>{
        round.packSelected=round.packSelected===item.id?null:item.id;
        for(const n of board.querySelectorAll('[data-pack]'))n.setAttribute('aria-pressed',String(n.dataset.pack===round.packSelected));
        for(const b of board.querySelectorAll('.practicePackBin'))b.classList.toggle('dropReady',!!round.packSelected&&b.dataset.bin!==currentBin);
        playCue('tick');
        announce(round.packSelected?'Picked up: '+item.name+'. Choose a bin.':'Card put down.');
      });
      card.className='practicePackCard';card.dataset.pack=item.id;card.draggable=true;card.setAttribute('aria-pressed','false');
      card.innerHTML='<span class="practicePackIcon">'+iconMarkup(packIcon(item.id),22)+'</span><span class="practicePackName">'+item.name+'</span>';
      if(currentBin!=='tray'){
        const right=currentBin===item.expected;
        card.classList.add(right?'placedRight':'placedWrong');
        card.append(node('small',right?'\u2713 OK':'\u21BB Review'));
      }
      card.ondragstart=e=>{
        round.packSelected=item.id;e.dataTransfer.setData('text/plain',item.id);
        for(const b of board.querySelectorAll('.practicePackBin'))b.classList.toggle('dropReady',b.dataset.bin!==currentBin);
      };
      card.ondragend=()=>{
        round.packSelected=null;
        for(const b of board.querySelectorAll('.practicePackBin'))b.classList.remove('dropReady');
      };
      return card;
    }
    function sortSelected(binId){
      const item=round.packItems.find(i=>i.id===round.packSelected);
      if(!item){announce('Pick an after-Mass card first, then choose a bin.');return;}
      if(binId)round.packChoices[item.id]=binId;
      else delete round.packChoices[item.id];
      const right=binId&&binId===item.expected;
      if(binId)playCue(right?'ok':'bad');else playCue('tick');
      renderPackAway();
      byId('practiceBoard').querySelector('[data-pack="'+item.id+'"]')?.focus({preventScroll:true});
      announce(binId?((right?'Correct bin. ':'Review bin. ')+item.name+(item.reason?' - '+item.reason:'')+' '+item.ref):'Returned to tray.');
    }
  }

  // ---------- Finish & Records ----------
  function finish(result){
    const stars=practiceStars(result.correct,result.total),id=round.id,mode=round.hand?.mode||round.altar?.mode||'standard';
    records=recordPractice(records,id,stars);
    try{localStorage.setItem(PRACTICE_STORAGE_KEY,JSON.stringify(records));}
    catch(error){storageError='Completed this round, but practice records could not be saved: '+error.message;}
    try{window.dispatchEvent(new CustomEvent('practiceRecordsChanged',{detail:{id,stars}}));}catch{}
    playCue(stars===3?'fanfare':'ok');
    clear();round=null;
    byId('practiceMenu').hidden=false;
    const pct=result.total>0?Math.round(result.correct/result.total*100):0;
    const content=byId('practiceContent');
    const medal=node('div');medal.className='practiceFinishMedal';
    medal.innerHTML=starsHtml(stars,3);
    const title=node('h3','Round completed - '+stars+'/3 stars');
    const scorePill=node('p',result.correct+' / '+result.total+' accuracy points ('+pct+'%). Completion has no passing-score gate. '+(storageError||'Practice progress saved separately.'));
    scorePill.className='practiceFinishScore';
    content.append(medal,title,scorePill);

    if(result.details?.length){
      const reviewList=node('ul');reviewList.className='practiceReviewList';
      for(const detail of result.details){
        const li=node('li');li.className=detail.correct?'reviewOk':'reviewFix';
        li.textContent=(detail.correct?'\u2713 ':'\u21BB ')+detail.text+'. '+detail.ref;
        reviewList.append(li);
      }
      content.append(reviewList);
    }
    const actions=node('div');actions.className='practiceActionRow';
    const again=button('Play again',()=>start(id,mode));again.className='practicePrimaryBtn';
    actions.append(again,button('Choose another game',menu));
    content.append(actions);
    again.focus();announce('Round completed. '+stars+' of 3 stars.');
  }

  // ---------- 60fps Frame Loop ----------
  function frame(){
    if(!opened)return;
    const surface=byId('practiceScene'),width=surface.clientWidth,height=surface.clientHeight;
    if(renderer.domElement.clientWidth!==width||renderer.domElement.clientHeight!==height){
      renderer.setSize(width,height);camera3d.aspect=width/height;camera3d.updateProjectionMatrix();
    }
    if(round?.hand){
      const now=performance.now(),dt=Math.min(.1,Math.max(0,(now-lastFrame)/1000));
      lastFrame=now;
      const prev=round.hand;
      let next=practiceHandsOnTick(prev,dt);
      if(round.id==='MG11'&&round.pointerTarget&&!next.done){
        next=practiceHandsOnAim(next,round.pointerTarget.x,round.pointerTarget.y,dt);
      }
      round.hand=next;
      if(round.id==='MG11'){
        if(next.lit.length>round.prevLitCount){
          playCue('ok');round.pointerTarget=null;round.prevLitCount=next.lit.length;
        }else if(next.attempts>prev.attempts&&next.lit.length===prev.lit.length){
          playCue('bad');round.pointerTarget=null;
        }
      }
      if(prev.message!==next.message)announce(next.message);
      paintHandsOnVisuals(now,dt);
      if(now-lastPaint>=100){paintHandsOnAria();lastPaint=now;}
      return;
    }
    if(round?.altar){
      const now=performance.now(),dt=Math.min(.1,Math.max(0,(now-lastFrame)/1000));
      lastFrame=now;
      if(round.stage3d&&typeof Practice3D!=='undefined')Practice3D.update(round.altar,dt,now);
      return;
    }
    if(round?.id!=='MG01')return;
    if(round.camFocus){
      controls.target.lerp(round.camFocus.to,.12);
      controls.update();
      if(controls.target.distanceTo(round.camFocus.to)<.05)round.camFocus=null;
    }
    const rect=renderer.domElement.getBoundingClientRect();
    const placed=[];
    round.candidates.forEach((entry,index)=>{
      const marker=byId('practiceMarkers').children[index],target=searchTarget(entry);
      if(!marker||!target)return;
      const point=target.position.clone();point.y+=.8;point.project(camera3d);
      const anchorX=rect.left+(point.x+1)*rect.width/2,anchorY=rect.top+(1-point.y)*rect.height/2;
      let x=Math.max(rect.left+24,Math.min(rect.right-24,anchorX));
      let y=Math.max(rect.top+24,Math.min(rect.bottom-24,anchorY));
      const origin={x,y},candidates=[];
      for(let dx=-4;dx<=4;dx++)for(let dy=-4;dy<=4;dy++)candidates.push({x:origin.x+48*dx,y:origin.y+48*dy,d:dx*dx+dy*dy});
      const free=candidates.sort((a,b)=>a.d-b.d).find(p=>p.x>=rect.left+24&&p.x<=rect.right-24&&p.y>=rect.top+24&&p.y<=rect.bottom-24&&
        placed.every(other=>Math.abs(other.x-p.x)>=46||Math.abs(other.y-p.y)>=46));
      if(free){x=free.x;y=free.y;}
      placed.push({x,y});
      marker.style.left=x+'px';marker.style.top=y+'px';
      marker.hidden=point.z<-1||point.z>1;
      const line=byId('practiceLeaders').children[index];
      if(line){
        line.setAttribute('x1',anchorX);line.setAttribute('y1',anchorY);
        line.setAttribute('x2',x);line.setAttribute('y2',y);
      }
    });
  }
  function render3D(){
    if(!opened||!round?.stage3d||typeof Practice3D==='undefined'||!Practice3D.isActive())return false;
    const surface=byId('practiceScene');
    return Practice3D.render(renderer,surface.clientWidth,surface.clientHeight);
  }
  function initialise(){
    byId('openPractice').onclick=open;byId('openMiniGames').onclick=open;byId('practiceClose').onclick=close;
    byId('practiceMenu').onclick=menu;
    const sceneEl=byId('practiceScene');
    sceneEl.addEventListener('pointerdown',event=>{
      if(!opened||!round?.stage3d)return;
      if(event.target.closest('#practicePanel,button,select,#practiceDoneBanner'))return;
      const rect=renderer.domElement.getBoundingClientRect();
      if(round.altar&&!round.altar.done){
        const act=Practice3D.pickAltar(event.clientX,event.clientY,rect);
        if(act)altarAction(act);
        return;
      }
      if(!round.hand||round.hand.done)return;
      if(round.id==='MG10'){
        const hit=Practice3D.pickTarget(event.clientX,event.clientY,rect);
        if(hit){handsAction(hit);round.swipeStart=null;return;}
        round.swipeStart={x:event.clientX,y:event.clientY};
      }else if(round.id==='MG11'){
        round.pointerActive=true;
        round.pointerTarget=Practice3D.pointerToWorkPlane(event.clientX,event.clientY,rect,round.hand);
      }else if(round.id==='MG12'){
        handsAction('pulse');
      }
    });
    sceneEl.addEventListener('wheel',event=>{
      if(!opened||round?.id!=='MG12'||!round?.stage3d||!round?.hand||round.hand.done)return;
      event.preventDefault();
      handsAction(event.deltaY<0?'more':'less');
    },{passive:false});
    sceneEl.addEventListener('pointermove',event=>{
      if(!opened||!round?.stage3d)return;
      if(event.target.closest('#practicePanel,button,select,#practiceDoneBanner'))return;
      if(round.id==='MG13'&&round.altar&&!round.altar.done){
        Practice3D.setAltarPointer(event.clientX,event.clientY,renderer.domElement.getBoundingClientRect());
        return;
      }
      if(round.id!=='MG11'||!round.hand||round.hand.done)return;
      round.pointerTarget=Practice3D.pointerToWorkPlane(event.clientX,event.clientY,renderer.domElement.getBoundingClientRect(),round.hand);
    });
    sceneEl.addEventListener('pointerleave',()=>{if(round){round.pointerTarget=null;round.pointerActive=false;}});
    window.addEventListener('pointerup',event=>{
      if(!opened||!round?.stage3d)return;
      if(round.id==='MG10'&&round.swipeStart){
        const dx=event.clientX-round.swipeStart.x,dy=event.clientY-round.swipeStart.y;
        round.swipeStart=null;
        if(Math.hypot(dx,dy)>=24){
          handsAction(dx<-22?'left':dx>22?'right':'centre');
        }else{
          const zone=Practice3D.pickZone(event.clientX,event.clientY,renderer.domElement.getBoundingClientRect());
          if(zone)handsAction(zone);
        }
      }
      if(round.id==='MG11')round.pointerActive=false;
    });
    document.addEventListener('keydown',event=>{
      if(!opened)return;
      if(event.key==='Escape'){event.preventDefault();close();}
      if(round?.altar&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&event.target.tagName!=='SELECT'){
        const akeys={'1':'zone:left',ArrowLeft:'zone:left','2':'zone:centre',ArrowUp:'zone:centre','3':'zone:right',ArrowRight:'zone:right',
          '4':'action:breakHost',b:'action:breakHost','5':'action:breakParticle',p:'action:breakParticle','6':'zone:chalice',c:'zone:chalice',h:'hint'};
        const aact=akeys[event.key]||akeys[event.key.toLowerCase()];
        if(aact){event.preventDefault();if(!event.repeat)altarAction(aact);}
      }else if(round?.hand&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&event.target.tagName!=='SELECT'){
        const keys=round.id==='MG10'?{ArrowLeft:'left',a:'left',ArrowUp:'centre',w:'centre',ArrowRight:'right',d:'right',t:'step',...(event.target.tagName!=='BUTTON'?{' ':'centre'}:{})}:
          round.id==='MG11'?{ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',a:'balanceLeft',d:'balanceRight',l:'light',x:'trim'}:
          {ArrowLeft:'less',ArrowRight:'more',p:'pulse',t:'step'};
        const action=keys[event.key]||keys[event.key.toLowerCase()];
        if(action){event.preventDefault();if(!event.repeat||round.id==='MG11')handsAction(action);}
      }else if(round?.id==='MG04'&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&event.target.tagName!=='SELECT'){
        if(['1','2','3','4'].includes(event.key)&&round.seqSubmitIndex){
          event.preventDefault();round.seqSubmitIndex(Number(event.key)-1);
        }
      }
      // Prevent celebration shortcuts while retaining native button/selection keys.
      event.stopImmediatePropagation();
      if(event.key==='Tab'){
        const focusable=[...byId('practiceRoom').querySelectorAll('button:not(:disabled),select')].filter(n=>!n.hidden&&n.offsetParent!==null);
        const first=focusable[0],last=focusable[focusable.length-1];
        if(first&&last){
          if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
          else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
        }
      }
    },true);
  }
  return {initialise,isOpen:()=>opened,frame,render3D};
})();
