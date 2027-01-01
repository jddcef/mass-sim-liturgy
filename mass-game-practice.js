'use strict';
// The Practice room: the full-screen shell around the mini-games. It owns the instruction line, the thumb
// buttons, the hub, the how-to-play and result cards, the records and the input. The scenes are built by
// mass-game-practice-3d.js and mass-game-practice-games.js. The celebration itself is never rebuilt.
const PracticeRoom=(()=>{
  // quest: one game played beside the Mass, {id, option, back, done}; there is no hub then, only the way back.
  let quest=null;
  let opened=false,saved=null,round=null,serial=0,records,storageError='',category='all',layoutDirty=true,byKey=false;
  const chosenOptions={};
  // For this visit only: the level each game is at, and what a game has already shown (`c.met`).
  const levels={},met={};
  const byId=id=>document.getElementById(id);
  const node=(tag,text,className)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(className)n.className=className;return n;};
  function button(text,action,className){
    const n=node('button',text,className);n.type='button';n.onclick=()=>action(n);return n;
  }
  const icon=(name,size=20)=>typeof GameIcons!=='undefined'&&GameIcons.svg?GameIcons.svg(name,size):'';
  function playCue(kind){
    if(typeof GameAudio==='undefined')return;
    try{
      if(kind==='ok')GameAudio.correct();
      else if(kind==='bad')GameAudio.wrong();
      else if(kind==='tick')GameAudio.tick();
      else if(kind==='thurible')GameAudio.thurible(1,.25);
      else if(kind==='fanfare')GameAudio.altarBell(.65);
      else if(kind==='altarBell')GameAudio.altarBell(1.1);
      else if(kind==='thud')GameAudio.thud();
      else if(kind==='gust')GameAudio.gust();
      else if(kind==='squeal')GameAudio.squeal();
      else if(['out','clean','slack','clatter'].includes(kind))GameAudio.chain(kind);
      else if(kind==='hot'){GameAudio.chain('clatter');GameAudio.hiss();}
      else if(kind==='pour')GameAudio.trickle();
      else if(['hiss','crackle','cloth'].includes(kind))GameAudio[kind]();
    }catch{}
  }
  // ---------- words that are heard ----------
  // Plays the app's own recordings one after the other, through a single player: the tap on Play unlocks it, so that
  // phones let it speak later. A line without a recording is read by a voice of the device itself, if there is one.
  const voice=(()=>{
    const SILENCE='data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
    let player=null,ready=[],queue=[],line=null,left=0,held=false,turn=0,synth=false;
    const clip=([role,text])=>window.MASS_STATIC_AUDIO?.clips?.[JSON.stringify(['en',role,text])]||'';
    const heard=()=>typeof GameAudio==='undefined'||GameAudio.enabled;
    function next(){
      line=queue.shift()||null;held=false;
      if(!line)return;
      const me=++turn,go=()=>{if(me===turn)next();},path=clip(line.words);
      line.shown?.(line.words[2]||line.words[1]);left=4+line.words[1].length*.14;
      if(!heard()){go();return;}
      if(!path){aloud(go);return;}
      player=player||new Audio();player.onended=go;player.onerror=()=>{if(me===turn)aloud(go);};
      player.src=path;player.play().catch(error=>{if(error.name!=='AbortError')go();});
    }
    function aloud(go){
      const own=typeof localVoices==='undefined'?null:localVoices.find(v=>/^en/i.test(v.lang));
      if(!own||!window.speechSynthesis){go();return;}
      const u=new SpeechSynthesisUtterance(line.words[1].toLowerCase());u.voice=own;u.lang=own.lang;u.onend=u.onerror=go;synth=true;speechSynthesis.speak(u);
    }
    function stop(){
      turn++;queue=[];line=null;held=false;
      if(player){player.onended=player.onerror=null;player.pause();}
      if(synth){synth=false;speechSynthesis.cancel();}
    }
    return {
      stop,get speaking(){return !!line;},
      // lines: [who, words, words as shown]. `shown` is told each line as it begins.
      say(lines,shown){stop();queue=lines.map(words=>({words,shown}));next();},
      prepare(lines){ready=heard()?lines.map(clip).filter(Boolean).map(path=>{const a=new Audio();a.preload='auto';a.src=path;return a;}):[];},
      unlock(){if(line||!heard())return;player=player||new Audio();player.onended=player.onerror=null;player.src=SILENCE;player.play().catch(()=>{});},
      pause(){if(line&&player&&!player.paused){held=true;player.pause();}else if(line&&synth)stop();},
      resume(){if(held){held=false;player.play().catch(()=>{});}},
      // A line that never ends must not hold up the game.
      tick(dt){if(line&&(left-=dt)<0){if(player)player.pause();next();}}
    };
  })();
  function load(){
    storageError='';
    try{records=normalisePracticeRecords(JSON.parse(localStorage.getItem(PRACTICE_STORAGE_KEY)));}
    catch(error){records=normalisePracticeRecords(null);storageError='Your practice stars could not be loaded: '+error.message;}
  }
  const titleOf=id=>PRACTICE_GAMES.find(game=>game[0]===id)[1];
  function stars(count,size=''){
    const n=node('span','','practiceStars '+size);n.setAttribute('role','img');n.setAttribute('aria-label',count+' of 3 stars');
    for(let i=1;i<=3;i++)n.append(node('span','\u2605',i<=count?'filled':'empty'));
    return n;
  }

  // ---------- the card that sits over the scene: hub, how to play, results ----------
  let pressed=false;
  function sheet(kind,label,...children){
    const s=byId('practiceSheet');pressed=false;
    s.className=kind;s.setAttribute('aria-label',label);s.replaceChildren(...children);s.hidden=false;s.scrollTop=0;
    byId('practiceRoom').dataset.sheet=kind;
    // The game below waits, and cannot be reached with the keyboard, while a card is open.
    for(const id of ['practiceSpots','practiceDock','practiceTask'])byId(id).inert=true;
    layoutDirty=true;
  }
  function closeSheet(){
    const s=byId('practiceSheet');
    s.hidden=true;s.replaceChildren();delete byId('practiceRoom').dataset.sheet;
    for(const id of ['practiceSpots','practiceDock','practiceTask'])byId(id).inert=false;
    layoutDirty=true;
  }

  // ---------- links to one game ----------
  const SHARE_ICON='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M8.6 10.700l6.800-3.900 M8.600 13.300l6.800 3.900"/><circle cx="6" cy="12" r="2.900"/><circle cx="18" cy="5.500" r="2.900"/><circle cx="18" cy="18.500" r="2.900"/></svg>';
  function shareButton(id,text=''){
    const b=button('',()=>share(id),'practiceShare');b.innerHTML=SHARE_ICON;
    if(text)b.append(node('span',text));else b.setAttribute('aria-label','Share '+titleOf(id));
    return b;
  }
  // A phone opens its own list of apps. On a computer the link is copied, ready to paste. Where neither is
  // allowed, the link itself is shown.
  async function share(id){
    const url=practiceLink(id),text=titleOf(id)+' \u2013 a mini-game from the Holy Mass simulator. '+PRACTICE_GAME_META[id].tagline;
    if(navigator.share&&window.matchMedia?.('(pointer: coarse)').matches){
      try{await navigator.share({title:titleOf(id),text,url});return;}
      catch(error){if(error.name==='AbortError')return;}
    }
    try{await navigator.clipboard.writeText(url);shared('Link copied. Paste it into a message.');}
    catch{shared('Copy this link and send it:',url);}
  }
  let sharedTimer=0;
  function shared(text,url=''){
    const n=byId('practiceShared');clearTimeout(sharedTimer);
    n.replaceChildren(node('span',text));n.hidden=false;
    if(url){
      const field=node('input');field.type='text';field.readOnly=true;field.value=url;field.setAttribute('aria-label','Link to this mini-game');
      n.append(field,button('Close',hideShared));field.focus({preventScroll:true});field.select();
    }else sharedTimer=setTimeout(hideShared,3500);
  }
  function hideShared(){clearTimeout(sharedTimer);byId('practiceShared').hidden=true;}
  // While a game is open its link stands in the address bar as well. A side quest belongs to the Mass, not to a link.
  function showAddress(id){
    if(quest||!id&&practiceLinkGame(location.hash)===null)return;
    try{history.replaceState(history.state,'',id?'#'+practiceLinkName(id):location.pathname+location.search);}catch{}
  }
  // From the list or by a link a game begins at its first level, however far the player came before.
  function openGame(id){setLevel(id,1);start(id,true);}
  // Opens the game that the address names. A game that is not here, or no longer, leads to the list of all games.
  function followLink(){
    const id=practiceLinkGame(location.hash);
    if(id===null||quest)return;
    if(!opened)open();
    if(id&&round?.id!==id)openGame(id);else if(!id)menu();
  }

  // ---------- hub ----------
  function menu(){
    if(quest){close();return;}
    const last=round?.id;
    stop();showAddress('');
    byId('practiceTitle').textContent='Mini-games';
    byId('practiceMenu').hidden=byId('practiceLevel').hidden=byId('practiceHelp').hidden=byId('practiceHints').hidden=byId('practiceRestart').hidden=true;byId('practiceProgress').hidden=true;
    const done=Object.keys(records.games).length,total=Object.values(records.games).reduce((sum,g)=>sum+g.stars,0);
    const head=node('div','','practiceHubHead');
    head.append(node('p','Short games that get you ready to serve at Mass.'),
      node('p','\u2605 '+total+' of '+PRACTICE_GAMES.length*3+' stars \u00B7 '+done+' of '+PRACTICE_GAMES.length+' games played','practiceHubTotal'));
    if(storageError)head.append(node('p',storageError,'practiceWarning'));
    const filters=node('div','','practiceFilters');filters.setAttribute('role','group');filters.setAttribute('aria-label','Kinds of game');
    const grid=node('div','','practiceHubGrid');
    for(const [id,name] of [['all','All'],['orientation','Church and order'],['preparation','Preparing'],['handson','Hands-on'],['sound','Bells and music'],['christmas','Christmas'],['together','With friends']]){
      const b=button(name,()=>{category=id;paint();});b.dataset.cat=id;filters.append(b);
    }
    function paint(){
      for(const b of filters.children)b.setAttribute('aria-pressed',String(b.dataset.cat===category));
      grid.replaceChildren();
      for(const [id,title] of PRACTICE_GAMES){
        const meta=PRACTICE_GAME_META[id],record=records.games[id];
        if(category!=='all'&&meta.category!==category)continue;
        const card=button('',()=>openGame(id),'practiceHubCard');card.dataset.game=id;
        const banner=node('span','','practiceHubBanner');banner.innerHTML=gameBannerSvg(id);
        const foot=node('span','','practiceHubFoot');
        foot.append(record?stars(record.stars):node('span','New','practiceNew'),node('span',meta.modeLabel,'practiceKind'));
        card.append(banner,node('strong',title),node('span',meta.tagline,'practiceHubDesc'),foot);
        const item=node('div','','practiceHubItem');item.append(card,shareButton(id));grid.append(item);
      }
    }
    paint();
    sheet('hub','Mini-games',head,filters,grid);
    (last&&grid.querySelector('[data-game='+last+']')||byId('practiceClose')).focus({preventScroll:!last});
  }
  function gameBannerSvg(id){
    if(id==='MG01')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#dfeaf0"/><path d="M55 74 V26 Q110 2 165 26 V74Z" fill="#f7eed9" stroke="#b39869" stroke-width="2"/><rect x="82" y="48" width="56" height="22" fill="#c9a578" stroke="#7d5d38"/><path d="M110 18 V38 M102 26 H118" stroke="#c89a32" stroke-width="3"/><circle cx="72" cy="40" r="10" fill="#165ab8"/><text x="72" y="44" text-anchor="middle" font-size="11" font-weight="bold" fill="#fff">1</text><circle cx="148" cy="44" r="10" fill="#28733e"/><text x="148" y="48" text-anchor="middle" font-size="11" font-weight="bold" fill="#fff">2</text></svg>';
    if(id==='MG02')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#efe2c6"/><rect x="24" y="10" width="172" height="54" rx="4" fill="#a8794c" stroke="#6c4928" stroke-width="2"/><rect x="32" y="16" width="156" height="42" fill="#6f4c2d"/><line x1="32" y1="38" x2="188" y2="38" stroke="#caa77d" stroke-width="3"/><path d="M58 19 H76 Q75 29 67 30 V36 H73 V38 H61 V36 H67 V30 Q59 29 58 19Z" fill="#ecc55d"/><rect x="102" y="19" width="18" height="19" rx="2" fill="#b33b2e"/><rect x="142" y="21" width="11" height="17" rx="3" fill="#cde6ee"/><rect x="157" y="21" width="11" height="17" rx="3" fill="#a84356"/></svg>';
    if(id==='MG03')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#e6dcc6"/><polygon points="75,4 145,4 176,74 44,74" fill="#faf3e3" stroke="#bfa97c" stroke-width="1.5"/><circle cx="110" cy="18" r="5" fill="#27683d"/><circle cx="88" cy="36" r="5" fill="#f8f4e6" stroke="#7c633b"/><circle cx="110" cy="36" r="5" fill="#f8f4e6" stroke="#7c633b"/><line x1="110" y1="26" x2="110" y2="44" stroke="#c89a32" stroke-width="2.5"/><circle cx="132" cy="36" r="5" fill="#f8f4e6" stroke="#7c633b"/><circle cx="110" cy="57" r="6" fill="#d4aa46"/></svg>';
    if(id==='MG04')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#e6eef7"/><rect x="16" y="20" width="48" height="34" rx="6" fill="#fffaf0" stroke="#4f74a6" stroke-width="2"/><rect x="86" y="20" width="48" height="34" rx="6" fill="#fffaf0" stroke="#4f74a6" stroke-width="2"/><rect x="156" y="20" width="48" height="34" rx="6" fill="#d8f0df" stroke="#28733e" stroke-width="2"/><path d="M67 37 H82 M78 33 L83 37 L78 41 M137 37 H152 M148 33 L153 37 L148 41" stroke="#1e569c" stroke-width="2.5" fill="none" stroke-linecap="round"/><text x="40" y="41" text-anchor="middle" font-size="13" font-weight="bold" fill="#2b3e56">1</text><text x="110" y="41" text-anchor="middle" font-size="13" font-weight="bold" fill="#2b3e56">2</text><text x="180" y="41" text-anchor="middle" font-size="13" font-weight="bold" fill="#1d5b2f">3?</text></svg>';
    if(id==='MG05')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#efe4d2"/><rect x="36" y="10" width="148" height="52" rx="5" fill="#6b3e22"/><rect x="43" y="14" width="66" height="44" rx="2" fill="#fffaf0"/><rect x="111" y="14" width="66" height="44" rx="2" fill="#fffaf0"/><line x1="52" y1="24" x2="98" y2="24" stroke="#9b2b25" stroke-width="2.5"/><line x1="52" y1="32" x2="96" y2="32" stroke="#cbb896" stroke-width="2"/><line x1="120" y1="24" x2="166" y2="24" stroke="#9b2b25" stroke-width="2.5"/><line x1="120" y1="32" x2="164" y2="32" stroke="#cbb896" stroke-width="2"/><path d="M74 52 V69 L79 65 L84 69 V52Z" fill="#c8962e"/><path d="M102 52 V71 L107 67 L112 71 V52Z" fill="#9f2d2d"/><path d="M138 52 V69 L143 65 L148 69 V52Z" fill="#2f6f46"/></svg>';
    if(id==='MG06')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#ece2ce"/><rect x="66" y="34" width="88" height="28" fill="#c6a37f" stroke="#7d5d3d"/><rect x="64" y="31" width="92" height="8" fill="#fffdf5"/><circle cx="110" cy="36" r="18" fill="#ffffffcc" stroke="#1e569c" stroke-width="3"/><line x1="123" y1="49" x2="137" y2="63" stroke="#1e569c" stroke-width="4" stroke-linecap="round"/><path d="M103 36 L108 41 L118 30" fill="none" stroke="#28733e" stroke-width="3" stroke-linecap="round"/></svg>';
    if(id==='MG08')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#efe6d3"/><rect x="12" y="8" width="58" height="42" rx="3" fill="#8a5a34"/><rect x="17" y="13" width="48" height="14" fill="#5b3d25"/><rect x="17" y="31" width="48" height="14" fill="#5b3d25"/><rect x="22" y="15" width="7" height="12" fill="#a5322c"/><rect x="31" y="15" width="7" height="12" fill="#2c6e68"/><rect x="40" y="15" width="7" height="12" fill="#d3a33a"/><path d="M150 40 H206 Q204 54 190 55 H166 Q152 54 150 40Z" fill="#d9d0bd" stroke="#94876c" stroke-width="2"/><path d="M174 55 H182 V68 H174Z" fill="#c9bfa9"/><path d="M146 70 q6-9 12 0 q6-11 12 0 q6-9 12 0 q6-11 12 0 q6-9 12 0Z" fill="#4c8f4f"/><path d="M178 10 V28 M171 16 H185" stroke="#c89a32" stroke-width="3"/><path d="M96 60 q-1-17 14-17 t14 17Z" fill="#cfd6da" stroke="#7d878d" stroke-width="2"/><ellipse cx="110" cy="44" rx="11" ry="3" fill="#7fbfe0"/><path d="M118 32 Q134 14 150 26" fill="none" stroke="#1e569c" stroke-width="3" stroke-dasharray="2 6" stroke-linecap="round"/><path d="M146 19 L154 29 L142 31Z" fill="#1e569c"/></svg>';
    if(id==='MG10')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#1f1a15"/><path d="M64 60 A92 92 0 0 0 158 36" fill="none" stroke="#ecc96e" stroke-width="2" stroke-dasharray="3 6" opacity=".7"/><circle cx="160" cy="34" r="17" fill="none" stroke="#3ce882" stroke-width="3.5"/><path d="M84 4 L160 26" stroke="#bfa46b" stroke-width="2"/><g transform="rotate(-62 160 34)"><path d="M147 32 H173 L167 45 H153Z" fill="#d9b258"/><path d="M147 32 Q160 18 173 32Z" fill="#ecc96e"/></g><path d="M20 74 Q26 52 44 50 L66 48 Q72 50 68 55 L56 58 Q50 70 48 74Z" fill="#e2b696"/><path d="M8 74 L18 52 L34 58 L28 74Z" fill="#2f7a4c"/><path d="M132 60 H108 M114 54 L107 60 L114 66" stroke="#ffd35c" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="184" cy="16" r="7" fill="#e5e0d8" opacity=".4"/><circle cx="196" cy="8" r="9" fill="#e5e0d8" opacity=".3"/></svg>';
    if(id==='MG11')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#141926"/><rect x="44" y="42" width="18" height="24" rx="2" fill="#fbf1d6"/><path d="M53 26 Q47 34 53 40 Q59 34 53 26Z" fill="#ff9f2e"/><rect x="102" y="26" width="14" height="40" rx="2" fill="#fbf1d6"/><path d="M109 11 Q104 19 109 24 Q114 19 109 11Z" fill="#ff9f2e"/><rect x="156" y="14" width="24" height="52" rx="3" fill="#fbf1d6"/><path d="M168 24 V44 M160 32 H176" stroke="#a82b24" stroke-width="3"/><circle cx="168" cy="12" r="8" fill="none" stroke="#4ee08a" stroke-width="2" stroke-dasharray="3 2"/></svg>';
    if(id==='MG13')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#231c17"/><rect x="28" y="42" width="164" height="28" fill="#f7f1e3" stroke="#bfa97c"/><rect x="78" y="42" width="64" height="18" fill="#fffdf8" stroke="#9b2c25" stroke-width="1.2"/><path d="M132 16 H156 L149 28 H139 L144 35 V42 H147 H141 V35 L139 28 Z" fill="#d8ae48" stroke="#7d5d1a"/><path d="M101 24 A11 11 0 0 0 101 44 Z" fill="#faf0d8" stroke="#c8b38a"/><path d="M106 24 A11 11 0 0 1 106 44 Z" fill="#faf0d8" stroke="#c8b38a"/><circle cx="122" cy="24" r="2.6" fill="#faf0d8"/><path d="M44 74 L74 48 L88 53 L64 74Z" fill="#275b35"/><path d="M176 74 L146 48 L132 53 L156 74Z" fill="#275b35"/><circle cx="84" cy="49" r="5" fill="#e2b696"/><circle cx="136" cy="49" r="5" fill="#e2b696"/></svg>';
    if(id==='MG07')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#efe6d3"/><g fill="#a5713f"><rect x="52" y="16" width="42" height="8"/><rect x="52" y="32" width="42" height="8"/><rect x="52" y="48" width="42" height="8"/><rect x="126" y="16" width="42" height="8"/><rect x="126" y="32" width="42" height="8"/><rect x="126" y="48" width="42" height="8"/></g><path d="M36 64 H110 V10 H184" fill="none" stroke="#1e569c" stroke-width="4" stroke-dasharray="2 8" stroke-linecap="round"/><circle cx="34" cy="64" r="6" fill="#1e569c"/><path d="M186 2 a8 8 0 0 1 8 8 c0 5-8 13-8 13 s-8-8-8-13 a8 8 0 0 1 8-8z" fill="#c8433a"/><circle cx="186" cy="10" r="3" fill="#fff"/></svg>';
    if(id==='MG09')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#232a33"/><rect x="130" y="10" width="70" height="42" rx="3" fill="#eaf2fb" stroke="#6f7f92" stroke-width="2"/><path d="M142 22 H188 M142 31 H180 M142 40 H184" stroke="#5a7390" stroke-width="3"/><g stroke="#0f1318" stroke-width="5" stroke-linecap="round"><path d="M30 12 V62 M62 12 V62 M94 12 V62"/></g><rect x="19" y="18" width="22" height="11" rx="3" fill="#f0b429"/><rect x="51" y="46" width="22" height="11" rx="3" fill="#e6ebf0"/><rect x="83" y="32" width="22" height="11" rx="3" fill="#3f8fe0"/><path d="M165 52 V62 M150 64 H180" stroke="#6f7f92" stroke-width="3"/></svg>';
    if(id==='MG14')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#2a3557"/><path d="M20 6 H200" stroke="#8a5a34" stroke-width="6"/><g stroke="#e9dcc0" stroke-width="2"><path d="M50 24 V74 M90 24 V74 M130 24 V74 M170 24 V74"/></g><g fill="#dcae45"><path d="M36 30 Q38 10 50 10 Q62 10 64 30Z"/><path d="M78 28 Q80 10 90 10 Q100 10 102 28Z"/><path d="M119 26 Q121 10 130 10 Q139 10 141 26Z"/><path d="M160 25 Q162 10 170 10 Q178 10 180 25Z"/></g><circle cx="50" cy="48" r="7" fill="#3f8fe0"/><circle cx="90" cy="60" r="7" fill="#35b36b"/><circle cx="130" cy="40" r="7" fill="#f0b429"/><circle cx="170" cy="54" r="7" fill="#e4573d"/><path d="M30 66 H190" stroke="#fff" stroke-width="2" opacity=".7"/></svg>';
    if(id==='MG15')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#efe4d2"/><path d="M14 10 H206" stroke="#7a5433" stroke-width="4"/><g stroke="#6b5a42" stroke-width="1"><path d="M26 64 L34 18 H48 L56 64Z" fill="#2f7a4c"/><path d="M62 64 L70 18 H84 L92 64Z" fill="#6a3d8f"/><path d="M98 64 L106 18 H120 L128 64Z" fill="#fbf8ee"/><path d="M134 64 L142 18 H156 L164 64Z" fill="#b3262d"/><path d="M170 64 L178 18 H192 L200 64Z" fill="#dc8fa6"/></g><g stroke="#e4c36d" stroke-width="3"><path d="M41 20 V62 M77 20 V62 M113 20 V62 M149 20 V62 M185 20 V62"/></g></svg>';
    if(id==='MG16')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#f0e3c8"/><rect x="24" y="44" width="100" height="26" fill="#fffdf5" stroke="#bfa97c"/><circle cx="74" cy="22" r="12" fill="#fff8e2" stroke="#d8b866" stroke-width="2"/><path d="M74 2 V6 M54 22 H58 M90 22 H94 M60 8 L63 11 M88 8 L85 11" stroke="#d8a83a" stroke-width="2.5" stroke-linecap="round"/><g transform="rotate(18 164 40)"><rect x="160" y="8" width="8" height="20" rx="3" fill="#6a4226"/><path d="M144 54 Q146 28 164 28 Q182 28 184 54Z" fill="#dcae45" stroke="#94701f"/><circle cx="164" cy="57" r="4" fill="#94701f"/></g><path d="M132 34 Q126 42 130 52 M196 22 Q204 32 200 44" stroke="#c58a12" stroke-width="3" fill="none" stroke-linecap="round"/></svg>';
    if(id==='MG17')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#e6dcc6"/><polygon points="84,0 136,0 172,74 48,74" fill="#a5322c"/><path d="M110 8 V62 M99 20 H121" stroke="#e2b84a" stroke-width="4"/><rect x="70" y="30" width="9" height="34" fill="#fff7e2"/><path d="M74.500 12 Q67 23 74.500 29 Q82 23 74.500 12Z" fill="#ff9f2e"/><rect x="141" y="30" width="9" height="34" fill="#fff7e2"/><path d="M145.500 12 Q138 23 145.500 29 Q153 23 145.500 12Z" fill="#ff9f2e"/><path d="M10 26 H42 M4 38 H50 M14 50 H40" stroke="#8fb3d9" stroke-width="3" stroke-linecap="round"/></svg>';
    if(id==='MG18')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#1b2a5e"/><g fill="#fff3cf"><circle cx="22" cy="14" r="1.6"/><circle cx="52" cy="26" r="1.2"/><circle cx="176" cy="12" r="1.6"/><circle cx="202" cy="30" r="1.3"/><circle cx="150" cy="22" r="1.1"/><circle cx="34" cy="38" r="1.1"/></g><path d="M0 74 V58 Q40 44 84 56 T220 52 V74Z" fill="#75684f"/><path d="M110 2 L112.500 9 L120 10 L114 14 L116 21 L110 17 L104 21 L106 14 L100 10 L107.500 9Z" fill="#ffe58a"/><path d="M66 46 L110 22 L154 46" fill="none" stroke="#c79b52" stroke-width="6" stroke-linejoin="round"/><path d="M74 46 V74 M146 46 V74" stroke="#8a5a34" stroke-width="4"/><path d="M84 74 Q83 54 92 53 Q101 54 101 74Z" fill="#2f62ad"/><circle cx="92" cy="51" r="4.500" fill="#e3b994"/><path d="M121 74 Q120 50 129 49 Q138 50 138 74Z" fill="#8c5a3a"/><circle cx="129" cy="46" r="4.500" fill="#c98f63"/><path d="M99 63 H121 L117 72 H103Z" fill="#8a5a34"/><ellipse cx="110" cy="62" rx="9" ry="3.500" fill="#fffdf4"/><circle cx="117" cy="61" r="2.800" fill="#e3b994"/><circle cx="110" cy="60" r="14" fill="#ffd98a" opacity=".25"/></svg>';
    if(id==='MG19')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#efe0cf"/><rect y="62" width="220" height="12" fill="#a5322c"/><rect x="105" y="60" width="10" height="9" fill="#6a4226"/><path d="M110 8 L126 28 H119 L134 44 H126 L142 62 H78 L94 44 H86 L101 28 H94Z" fill="#2f7d47"/><path d="M98 27 Q112 33 122 26 M91 43 Q112 51 130 42 M84 58 Q112 66 137 56" fill="none" stroke="#ffd35c" stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round"/><circle cx="104" cy="37" r="3.500" fill="#c9252d"/><circle cx="117" cy="40" r="3.500" fill="#e3ac2c"/><circle cx="98" cy="54" r="3.500" fill="#2b62c0"/><circle cx="112" cy="55" r="3.500" fill="#c9252d"/><circle cx="125" cy="54" r="3.500" fill="#e3ac2c"/><circle cx="110" cy="22" r="3" fill="#c9252d"/><path d="M110 1 L112 6 L117.500 6.500 L113.500 10 L115 15.500 L110 12.500 L105 15.500 L106.500 10 L102.500 6.500 L108 6Z" fill="#e8b93c"/><rect x="52" y="48" width="20" height="17" fill="#2b62c0"/><path d="M62 48 V65 M52 56 H72" stroke="#fff" stroke-width="3"/><rect x="148" y="44" width="22" height="21" fill="#c8242c"/><path d="M159 44 V65 M148 54 H170" stroke="#ffe08a" stroke-width="3"/></svg>';
    if(id==='MG20')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#e4dcc9"/><rect x="152" y="46" width="68" height="28" fill="#cdbd9f"/><rect x="148" y="41" width="72" height="8" fill="#fffdf5"/><path d="M84 74 Q86 44 106 41 Q128 44 130 74Z" fill="#2f7a4c"/><path d="M104 42 V74" stroke="#e4c36d" stroke-width="4"/><circle cx="107" cy="27" r="14" fill="#e3b994"/><path d="M93 27 Q92 11 108 12 Q121 13 120 22 Q108 17 101 22 Q99 28 96 33Z" fill="#5b3b24"/><ellipse cx="111" cy="27" rx="3.600" ry="2.600" fill="#fff"/><circle cx="110" cy="27.400" r="1.700" fill="#2b2116"/><path d="M94 58 Q80 56 72 46" fill="none" stroke="#fdfbf4" stroke-width="8" stroke-linecap="round"/><circle cx="69" cy="43" r="4.500" fill="#e3b994"/><g fill="none" stroke="#c58a12" stroke-width="3" stroke-linecap="round"><path d="M56 36 Q50 43 54 51"/><path d="M47 31 Q38 43 44 56"/></g><path d="M14 24 Q26 12 38 24 Q26 36 14 24Z" fill="#fff" stroke="#1e569c" stroke-width="2.500"/><circle cx="26" cy="24" r="4.500" fill="#1e569c"/></svg>';
    if(id==='MG21')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#7a5030"/><path d="M0 24 H220 M0 50 H220" stroke="#5d3a20" stroke-width="2"/><g stroke="#6f8f2c" stroke-width="1.500"><path d="M20 8 H31 V68 H20Z" fill="#cfd57e"/><path d="M66 10 H77 V68 H66Z" fill="#cfd57e"/><path d="M66 30 L77 41 H112 V30Z" fill="#b4c65a"/><path d="M160 5 H172 V70 H160Z" fill="#cfd57e"/><path d="M138 22 H194 V34 H138Z" fill="#dfe19a"/><path d="M159 20 H173 V36 H159Z" fill="#b4c65a"/></g><path d="M41 38 H54 M49 33 L55 38 L49 43 M118 38 H130 M125 33 L131 38 L125 43" fill="none" stroke="#fff3cf" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    if(id==='MG22')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#bfe0f1"/><path d="M0 40 L40 34 L62 14 H128 L146 34 L220 40 V74 H0Z" fill="#8ba3b4"/><path d="M58 15 Q95 7 132 15 Q95 21 58 15Z" fill="#fff"/><path d="M0 40 H220 V74 H0Z" fill="#9cc487"/><path d="M88 40 H132 L190 74 H30Z" fill="#7d8287"/><path d="M103 42 L84 74 M117 42 L136 74" stroke="#f7f4e8" stroke-width="2" stroke-dasharray="7 5"/><path d="M99 41 V27 L110 19 L121 27 V41Z" fill="#fdfaf1"/><path d="M110 9 V19 M106 12.500 H114" stroke="#c79a2e" stroke-width="2.200"/><path d="M107 41 V33 Q110 29 113 33 V41Z" fill="#ffd97a"/><rect x="146" y="46" width="16" height="22" rx="2" fill="#2e6e4a"/><rect x="144" y="43" width="20" height="5" rx="2" fill="#23553a"/><circle cx="84" cy="34" r="6" fill="#8a5a34"/><path d="M80 41 L89 42 L88 55 L78 54Z" fill="#c8322b"/><path d="M80 54 L70 60 L62 56 M87 54 L93 62 L88 70" fill="none" stroke="#2b3a55" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M81 44 L72 49 L68 43 M88 44 L96 49 L101 43" fill="none" stroke="#c8322b" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><g fill="#f3c232" stroke="#b98a18"><circle cx="112" cy="52" r="4"/><circle cx="117" cy="60" r="4.500"/></g></svg>';
    if(id==='MG23')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#26304f"/><path d="M58 8 H162 a10 10 0 0 1 10 10 V38 a10 10 0 0 1-10 10 H120 L108 60 L104 48 H58 a10 10 0 0 1-10-10 V18 a10 10 0 0 1 10-10Z" fill="#fffaf0"/><text x="110" y="40" text-anchor="middle" font-size="32" font-weight="bold" fill="#1e569c">?</text><g fill="#fff7e2"><rect x="16" y="42" width="10" height="26"/><rect x="194" y="42" width="10" height="26"/><rect x="34" y="52" width="8" height="16"/><rect x="178" y="52" width="8" height="16"/></g><g fill="#ff9f2e"><path d="M21 26 Q14 35 21 40 Q28 35 21 26Z"/><path d="M199 26 Q192 35 199 40 Q206 35 199 26Z"/><path d="M38 39 Q33 46 38 50 Q43 46 38 39Z"/><path d="M182 39 Q177 46 182 50 Q187 46 182 39Z"/></g><g><circle cx="72" cy="30" r="6" fill="#c8433a"/><circle cx="148" cy="30" r="6" fill="#2f8a50"/></g></svg>';
    if(id==='MG24')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#234f8f"/><path d="M78 74c0-16 14-22 32-22s32 6 32 22z" fill="#e0a526"/><circle cx="110" cy="38" r="17" fill="#b57a50"/><path d="M102 44q8 7 16 0" fill="none" stroke="#2b1a10" stroke-width="2.5" stroke-linecap="round"/><rect x="74" y="9" width="72" height="26" rx="5" fill="#1c1a22"/><rect x="78" y="12" width="64" height="20" rx="2" fill="#fff6dd"/><text x="110" y="27" text-anchor="middle" font-size="13" font-weight="bold" fill="#2b2116">Noah</text><g fill="#fff6dd"><path d="M12 16h44v20H34l-8 9v-9H12z"/><path d="M164 22h44v20h-14v9l-8-9h-22z"/></g><g fill="none" stroke="#234f8f" stroke-width="2.6" stroke-linecap="round"><path d="M20 26q5-7 10 0t10 0 8 0"/><path d="M172 32h28"/></g></svg>';
    if(id==='MG25')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#e9dfca"/><path d="M0 8 H220" stroke="#7a5433" stroke-width="5"/><g fill="#fbf8ee" stroke="#b9a67e" stroke-width="1.5"><path d="M44 27 Q56 22 68 27 L77 52 L70 54 L68 47 L72 72 H40 L44 47 L42 54 L35 52Z"/><path d="M98 27 Q110 22 122 27 L131 52 L124 54 L122 47 L126 72 H94 L98 47 L96 54 L89 52Z"/><path d="M152 27 Q164 22 176 27 L185 52 L178 54 L176 47 L180 72 H148 L152 47 L150 54 L143 52Z"/></g><g fill="none" stroke="#c89a32" stroke-width="2.500" stroke-linecap="round"><path d="M44 47 H68 M62 47 V63 M66 47 V61"/><path d="M98 47 H122 M116 47 V63 M120 47 V61"/><path d="M150 50 Q164 57 178 47 M166 53 L170 68 M166 53 L161 64"/></g><g fill="#3a2618"><path d="M47 16 Q47 7 56 7 Q65 7 65 16Z"/><path d="M99 30 Q99 7 110 7 Q121 7 121 30 L117 28 V14 H103 V28Z"/><path d="M155 16 Q155 7 164 7 Q173 7 173 16Z"/></g><g fill="#c98f63"><circle cx="56" cy="17" r="7"/><circle cx="110" cy="17" r="7"/><circle cx="164" cy="17" r="7"/></g></svg>';
    if(id==='MG26')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#6b4228"/><path d="M36 0V74M74 0V74M146 0V74M184 0V74" stroke="#4f2f1b" stroke-width="2"/><rect x="0" y="50" width="220" height="13" fill="#a5713f" stroke="#4f2f1b"/><path d="M24 46V67H34V46M186 46V67H196V46" fill="none" stroke="#2c2a2c" stroke-width="4"/><circle cx="110" cy="16" r="13" fill="none" stroke="#cfd6da" stroke-width="3"/><g fill="none" stroke-width="4.500" stroke-linecap="round"><g stroke="#e2b04a"><circle cx="110" cy="33" r="5"/><path d="M110 38V66M110 58h8M110 65h8"/></g><g stroke="#cfd6da"><circle cx="124" cy="29" r="5"/><path d="M127 33L143 55M138 48l6-4M142 54l6-4"/></g><g stroke="#2f2d30"><circle cx="96" cy="29" r="5"/><path d="M93 33L77 55M82 48l-6-4"/></g></g></svg>';
    if(id==='MG27')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#e6dcc6"/><rect y="62" width="220" height="12" fill="#8a5a34"/><path d="M50 62 V20 Q51 12 57 17 Q62 21 68 15 Q74 11 76 20 V34 Q82 38 80 45 Q77 48 76 42 V62Z" fill="#fff3d0" stroke="#cdb27a" stroke-width="1.500"/><path d="M63 19 V10" stroke="#2f241a" stroke-width="2"/><path d="M74 24 L112 8 L114 14 L80 30Z" fill="#dfe5ea" stroke="#5b6670"/><path d="M112 11 L130 4" stroke="#7a4a28" stroke-width="7" stroke-linecap="round"/><path d="M146 62 Q148 54 160 52 L163 36 Q156 32 163 28 L162 20 Q148 19 147 13 H187 Q186 19 172 20 L171 28 Q178 32 171 36 L174 52 Q186 54 188 62Z" fill="#dcae45" stroke="#94701f" stroke-width="1.500"/><path d="M146 62 Q148 54 160 52 L163 36 Q156 32 163 28 L162 20 Q148 19 147 13 H164 V62Z" fill="#6b5630"/><path d="M196 10 L198 17 L205 19 L198 21 L196 28 L194 21 L187 19 L194 17Z" fill="#fff" stroke="#c89a32"/></svg>';
    if(id==='MG29')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#e9dfca"/><rect x="8" y="6" width="58" height="34" rx="2" fill="#2f5a47" stroke="#8a5a34" stroke-width="3"/><path d="M37 11 V35 M29 19 H45" stroke="#f4f1e2" stroke-width="2.500" stroke-linecap="round"/><path d="M19 66 V57 Q30 48 41 57 V66Z" fill="#3f7fc1"/><circle cx="30" cy="44" r="8" fill="#e3b994"/><path d="M67 66 V57 Q78 48 89 57 V66Z" fill="#c8433a"/><circle cx="78" cy="44" r="8" fill="#8a5a34"/><path d="M115 68 V35 Q126 26 137 35 V68Z" fill="#e2b03c"/><circle cx="126" cy="22" r="8" fill="#b57a50"/><path d="M163 66 V57 Q174 48 185 57 V66Z" fill="#3b8f5a"/><circle cx="174" cy="44" r="8" fill="#5b3b24"/><rect y="64" width="220" height="10" fill="#8a5a34"/><path d="M146 6 H200 a7 7 0 0 1 7 7 V21 a7 7 0 0 1-7 7 H152 L141 31 L143 22 V13 a7 7 0 0 1 3-7Z" fill="#fff" stroke="#8b6f3f" stroke-width="1.500"/><g fill="#1e569c"><circle cx="160" cy="17" r="3.500"/><circle cx="174" cy="17" r="3.500"/><circle cx="188" cy="17" r="3.500"/></g></svg>';
    if(id==='MG30')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#39495d"/><g stroke="#e9bd58" stroke-width="1.600" fill="none"><path d="M110 9 L110 30 L94 54 M110 9 V30 L126 54"/></g><path d="M110 3 V42" stroke="#eaf2fa" stroke-width="2"/><circle cx="110" cy="3.500" r="2.800" fill="none" stroke="#eaf2fa" stroke-width="1.600"/><ellipse cx="110" cy="10" rx="8" ry="2.200" fill="#e9bd58"/><ellipse cx="110" cy="30" rx="4.500" ry="2" fill="none" stroke="#ffe6a0" stroke-width="2"/><path d="M95 53 Q98 43 107 42 H113 Q122 43 125 53Z" fill="#e9bd58"/><path d="M94 56 H126 Q125 66 114 68 L117 72 H103 L106 68 Q95 66 94 56Z" fill="#cf9f3c"/><g fill="#ff7a2a"><circle cx="103" cy="49" r="1.600"/><circle cx="110" cy="49" r="1.600"/><circle cx="117" cy="49" r="1.600"/></g><path d="M52 24 L96 14 Q106 11 107 16 Q107 21 98 23 L60 36Z" fill="#e0ae8b"/><path d="M34 22 L62 20 L66 36 L38 44Z" fill="#fbf8ef"/><path d="M168 42 L124 34 Q114 31 113 36 Q113 41 122 43 L160 54Z" fill="#e0ae8b"/><path d="M186 40 L158 38 L154 54 L182 62Z" fill="#fbf8ef"/><path d="M140 60 q6-4 0-9 M148 64 q7-5 0-11" stroke="#ff6a4a" stroke-width="2.200" fill="none" stroke-linecap="round"/></svg>';
    if(id==='MG28')return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#8fa9b8"/><path d="M18 14 H80 V66 H18Z" fill="#fffdf6" stroke="#b9b29f" stroke-width="1.500"/><path d="M18 31 H80 M18 49 H80 M39 14 V66 M59 14 V66" stroke="#c9c2ae" stroke-dasharray="4 3"/><path d="M49 53 V62 M45 56.500 H53" stroke="#b3262d" stroke-width="2"/><path d="M88 40 H100 M95 35 L101 40 L95 45" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M108 26 H136 V54 H108Z" fill="#fffdf6" stroke="#b9b29f" stroke-width="1.500"/><path d="M108 50 H136 M132 26 V54" stroke="#c9c2ae"/><path d="M148 58 Q150 36 176 34 H204 V58Z" fill="#dfe5ea" stroke="#5b6670" stroke-width="1.500"/><path d="M146 58 H206 V63 H146Z" fill="#8d959e"/><path d="M168 34 Q170 18 186 18 H198 Q204 18 202 34" fill="none" stroke="#1f4f8f" stroke-width="7" stroke-linecap="round"/></svg>';
    return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#1c1816"/><rect x="66" y="46" width="16" height="28" fill="#fff7e2"/><path d="M74 14 Q62 32 74 43 Q86 32 74 14Z" fill="#ff9f2e"/><path d="M74 25 Q68 35 74 42 Q80 35 74 25Z" fill="#fff1b8"/><circle cx="74" cy="24" r="19" fill="none" stroke="#55493a" stroke-width="4"/><path d="M74 5 A19 19 0 1 1 57 33" fill="none" stroke="#4ee08a" stroke-width="4"/><ellipse cx="74" cy="22" rx="12" ry="6" fill="#4a3a33"/><path d="M63 25 Q74 31 85 25" stroke="#ff6a24" stroke-width="3" fill="none"/><path d="M84 18 L132 6 M85 23 L132 16" stroke="#b9bec4" stroke-width="3" stroke-linecap="round"/><path d="M148 44 H206 L198 66 H156Z" fill="#c79e43" stroke="#856522" stroke-width="2"/><ellipse cx="177" cy="44" rx="29" ry="6" fill="#3a332d" stroke="#ecc55d" stroke-width="2"/><circle cx="168" cy="43" r="6" fill="#ff982b"/><circle cx="184" cy="42" r="6" fill="#e54d1b"/></svg>';
  }

  // ---------- one game ----------
  function stop(){
    if(!round)return;
    const old=round;round=null;
    byId('practiceReady')?.remove();
    old.ended=true;old.play?.stop?.();old.stage.dispose();voice.stop();timer(null);
    byId('practiceSpots').replaceChildren();byId('practiceChoices').replaceChildren();
    byId('practiceChoices').style.minHeight='';
    say('');task('','');
    if(old.church&&saved)camera3d.clearViewOffset();
  }
  // ---------- levels ----------
  // PRACTICE_LEVELS has the settings of every level of a game, and PRACTICE_TURNS the Masses, books or tunes that a
  // game goes through as its levels go up. Every level is open from the start, and the best stars are kept per game.
  // `plain`: the choice in a game that has no levels, such as only decorating.
  const levelsOf=id=>PracticeGames[id].plain&&chosenOptions[id]?.option===PracticeGames[id].plain?[]:PRACTICE_LEVELS[id]||[];
  const rulesOf=id=>levelsOf(id)[(levels[id]||1)-1]||{};
  function setLevel(id,level){
    if(level===(levels[id]||1))return;
    const had=rulesOf(id).hints===false;
    levels[id]=level;
    const none=rulesOf(id).hints===false;
    // Restarting a level keeps the player's own choice of hints; another level sets them as that level needs them.
    if(chosenOptions[id]&&(none||had))chosenOptions[id].hints=none?false:PracticeGames[id].hints;
  }
  // What the game asks about when the level changes by so many steps.
  function turnOf(me,steps){
    const turns=PRACTICE_TURNS[me.id];if(!turns)return null;
    const n=turns.length,at=Math.max(0,turns.indexOf(me.chosen.option));
    return turns[((at+steps)%n+n)%n];
  }
  function levelNote(me,level,steps=level-me.level){
    const rules=levelsOf(me.id)[level-1],option=turnOf(me,steps),pace=me.chosen[questionsOf(me.game).find(q=>q.pace)?.key],values=questionsOf(me.game).find(q=>q.key==='option')?.values;
    const parts=[option&&values?.find(([value])=>value===option)?.[1],rules.note,pace!=='assisted'&&rules.timed].filter(Boolean);
    // One sentence, however many parts it has.
    return parts.map((part,i)=>i&&parts.length>1?part.charAt(0).toLowerCase()+part.slice(1):part).join(', ');
  }
  function goTo(level,steps=level-round.level){
    const me=round,option=turnOf(me,steps);
    setLevel(me.id,level);
    start(me.id,false,option?{option}:{},true);
    if(me.game.quick)startNow();
  }
  function levelButton(text,note,action,className=''){
    const b=button('',action,'practiceUp '+className);
    b.append(node('strong',text));if(note)b.append(node('span',note));
    return b;
  }
  function addLevelButton(){
    const b=button('',()=>{if(round&&!round.ended&&byId('practiceSheet').hidden)chooseLevel();});
    b.id='practiceLevel';b.hidden=true;b.append(node('b'),node('span','Level'));
    byId('practiceHelp').before(b);
  }
  function showLevel(me){
    const b=byId('practiceLevel');b.hidden=levelsOf(me.id).length<2;
    b.firstChild.textContent=me.level;b.setAttribute('aria-label','Level '+me.level+' of '+levelsOf(me.id).length+'. Choose a level');
  }
  function chooseLevel(){
    const me=round;
    me.play.leave?.();voice.pause();me.paused=true;
    const list=node('div','','practiceLevels');
    levelsOf(me.id).forEach((rules,i)=>{
      const b=levelButton('Level '+(i+1),levelNote(me,i+1),()=>goTo(i+1),i+1===me.level?'now':'');
      if(i+1===me.level)b.setAttribute('aria-current','true');
      list.append(b);
    });
    const go=button('Carry on',()=>carryOn(me),'primary big'),row=node('div','','practiceSheetButtons');
    row.append(go);if(quest)row.append(button(quest.back,close));
    sheet('card','Choose a level',node('h3','Choose a level'),list,row);go.focus({preventScroll:true});
  }
  // Hints can be switched at any time. A game that has them declares `hints:true` (on at first) or `hints:false`
  // (off at first), reads `c.hints`, which is always up to date, and returns `hints(on)` to hear of a change.
  function addHintsButton(){
    const b=button('',()=>{
      const me=round;if(!me)return;
      me.chosen.hints=!me.chosen.hints;showHints(me);playCue('tick');
      if(!me.ended)me.play.hints?.(me.chosen.hints);
    });
    b.id='practiceHints';b.hidden=true;
    b.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><path class="glass" d="M8.6 15.5c0-2-2.8-3.4-2.8-7a6.200 6.200 0 0 1 12.400 0c0 3.600-2.800 5-2.800 7z"/><path d="M9.200 18.500h5.600 M10.300 21.300h3.400"/></svg>';
    b.append(node('span','Hints'));byId('practiceHelp').before(b);
  }
  // Start over, with the same choices. A game that has more to keep than its choices returns its own `restart()`.
  function addRestartButton(){
    const b=button('',()=>{if(!round)return;if(round.play.restart&&!round.ended){closeSheet();if(!round.waiting)round.paused=false;round.play.restart();}else start(round.id);});
    b.id='practiceRestart';b.hidden=true;b.setAttribute('aria-label','Start over');
    b.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5.200 8.500a8 8 0 1 1-1.200 5.500 M4.600 3.500v5.200h5.200"/></svg>';
    byId('practiceHelp').before(b);
  }
  // A game with a clock (`clock:true`, or a choice of pace) shows its scene and waits for the first tap. That tap
  // only starts the clock: the game does not get it. A tap on a pace starts at that pace.
  function getReady(me){
    me.waiting=me.paused=true;
    const box=node('div','');box.id='practiceReady';
    const begin=()=>{if(!me.waiting)return;voice.unlock();me.waiting=me.paused=false;box.remove();byId('practiceTask').focus({preventScroll:true});};
    const go=button('',begin,'practiceGo');
    // Anywhere below the top bar, also when the finger slides a little, which a phone does not count as a click.
    // The click that a phone sends after the touch must not reach the buttons underneath.
    const onPace=event=>event.target.closest('.practiceSegments button');
    box.addEventListener('pointerup',event=>{if(!onPace(event))begin();});
    box.addEventListener('touchend',event=>{if(!onPace(event)&&event.cancelable)event.preventDefault();});
    go.append(node('span','Tap to start'));box.append(go);
    const low=node('div','','practiceReadyLow'),pace=questionsOf(me.game).find(q=>q.pace);
    if(pace)low.append(segments(me,pace,value=>{
      if(value!==me.chosen[pace.key])start(me.id,false,{[pace.key]:value});
      byId('practiceReady')?.querySelector('.practiceGo').click();
    }));
    if(me.game.caution)low.append(node('p',me.game.caution));
    box.append(low);byId('practiceDock').after(box);go.focus({preventScroll:true});
  }
  function startNow(){byId('practiceReady')?.querySelector('.practiceGo').click();}
  function segments(me,o,choose){
    const group=node('div','','practiceSegments');
    group.setAttribute('role','group');group.setAttribute('aria-label',o.label);
    for(const [value,name] of o.values){
      const b=button(name,()=>choose(value));
      b.dataset.option=value;b.setAttribute('aria-pressed',String(value===me.chosen[o.key]));group.append(b);
    }
    return group;
  }
  function showHints(me){
    const b=byId('practiceHints');b.hidden=me.game.hints===undefined;b.setAttribute('aria-pressed',String(!!me.chosen.hints));
  }
  // A game may ask one question before it starts, or several. Without a question, or with only one about the pace,
  // it opens on its scene. How to play waits behind the ? button.
  const questionsOf=game=>game.options||(game.option?[{key:'option',...game.option}]:[]);
  const asks=game=>questionsOf(game).some(q=>!q.pace);
  // `on`: the player goes straight on from a round of this game that has just ended.
  function start(id,intro=false,change={},on=false){
    const game=PracticeGames[id],chosen=chosenOptions[id]={hints:game.hints,...Object.fromEntries(questionsOf(game).map(q=>[q.key,q.value])),...chosenOptions[id],...change};
    stop();
    const me=round={id,game,church:!!game.usesChurch,chosen,seed:Date.now()+':'+(++serial),timers:[],paused:false,ended:false,
      level:levels[id]||1,rules:rulesOf(id),mouse:!!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches};
    byId('practiceTitle').textContent=titleOf(id);
    byId('practiceMenu').hidden=!!quest;byId('practiceHelp').hidden=false;
    showHints(me);showLevel(me);byId('practiceRestart').hidden=false;
    placeTask(!!game.top);
    closeSheet();
    me.stage=PracticeStage.create({spots:byId('practiceSpots'),church:me.church?{scene,camera:camera3d,target:controls.target}:null});
    layout();
    showAddress(id);
    const live=action=>(...args)=>{if(round===me&&!me.ended&&!me.paused)action(...args);};
    me.play=game.start({
      S:me.stage,option:chosen.option||'',pace:chosen.pace||'',chosen,seed:me.seed,level:me.level,rules:me.rules,met:met[id]||(met[id]=[]),goesOn:on,get mouse(){return me.mouse;},get hints(){return !!chosen.hints;},setHints(on){chosen.hints=on;showHints(me);},task,say,cue:playCue,leave:menu,
      progress,timer,voice,
      dock:(list,opts)=>dock(list.map(b=>({...b,act:b.act&&live(b.act),hold:b.hold&&live(b.hold)})),opts),
      pressed(on,which){
        const b=byId('practiceChoices').querySelector(which?'.hold[data-id="'+which+'"]':'.hold');if(!b)return;
        b.classList.toggle('pressed',on);if(b.hasAttribute('aria-pressed'))b.setAttribute('aria-pressed',String(on));
      },
      // The buttons are gone for good: the scene may use their place, and the instruction moves out of the way to the top.
      wide({top=true}={}){dock([]);byId('practiceChoices').style.minHeight='';me.dockSpace=null;placeTask(top||!!game.top);layoutDirty=true;},
      later:(ms,action)=>me.timers.push({left:ms/1000,action}),
      // The button works once, and is gone unless the action put up others.
      next(action,label='Next'){
        let used=false;
        const [b]=dock([{text:label,kind:'primary',act:live(()=>{if(used)return;used=true;action();if(b.isConnected)dock([]);})}],{columns:1,focus:true,passing:true});
      },
      finish:result=>finish(result)
    })||{};
    byId('practiceDock').classList.toggle('slim',!!game.slim);layout();
    if(intro&&asks(game))howTo(true);
    else if(game.clock||questionsOf(game).some(q=>q.pace))getReady(me);
    else{voice.unlock();byId('practiceTask').focus({preventScroll:true});}
  }
  // The instruction stands right above the buttons that answer it. Only where there are no buttons does it go to the top.
  function placeTask(top){
    const t=byId('practiceTask'),home=byId(top?'practiceTop':'practiceDock');
    if(t.parentNode===home)return;
    const had=document.activeElement===t;
    if(top)home.append(t);else byId('practiceChoices').before(t);
    if(had)t.focus({preventScroll:true});
    layoutDirty=true;
  }
  // `line`: a short instruction on one line, for a scene that needs the height of a phone.
  function task(text,detail='',{line=false}={}){
    byId('practiceTask').classList.toggle('line',line);
    byId('practiceInstruction').textContent=text;
    const d=byId('practiceDetail');d.textContent=detail;d.hidden=!detail;
    byId('practiceTask').hidden=!text;
  }
  // The time that is left, as a clock beside the instruction; null when there is no hurry.
  function timer(left,limit){
    const n=byId('practiceTimer'),on=left!==null&&Number.isFinite(left);
    if(n.hidden===on){n.hidden=!on;byId('practiceTask').classList.toggle('timed',on);layoutDirty=true;}
    if(!on)return;
    const text=String(Math.max(0,Math.ceil(left)));if(n.textContent!==text)n.textContent=text;
    n.style.setProperty('--left',Math.max(0,Math.min(100,left/limit*100)).toFixed(1)+'%');n.classList.toggle('soon',left<limit*.3);
  }
  function say(text,kind=''){
    const n=byId('practiceFeedback');n.textContent=text;n.className=kind;
  }
  function progress(at,total){
    const bar=byId('practiceProgress');bar.hidden=false;
    bar.setAttribute('aria-label',Math.min(at,total)+' of '+total+' done');
    bar.replaceChildren(...Array.from({length:total},(_,i)=>node('i','',i<at?'done':i===at?'now':'')));
  }
  function dock(list,{columns=list.length>2?2:Math.max(1,list.length),focus=false,passing=!list.length}={}){
    const box=byId('practiceChoices'),had=box.contains(document.activeElement);
    // Between two questions, or with only "Next", the buttons keep the room they had, so that the instruction above
    // them stays where it is.
    box.style.minHeight='';
    if(passing)box.style.minHeight=(round.held=Math.max(round.held||0,box.offsetHeight))+'px';
    else{round.held=0;placeTask(!!round.game.top);}
    box.dataset.columns=columns;
    box.replaceChildren(...list.map(item=>{
      const b=button('',()=>item.act&&item.act(b),item.kind||'');
      if(item.icon)b.innerHTML=icon(item.icon,20);
      if(item.picture)b.append(item.picture);
      if(item.colour){const dot=node('i','','ribbonDot');dot.style.background=item.colour;b.append(dot);}
      b.append(node('span',item.text));
      if(item.aria)b.setAttribute('aria-label',item.aria);
      if(item.id!==undefined)b.dataset.id=item.id;
      if(item.disabled)b.disabled=true;
      if(item.hold){
        b.onpointerdown=event=>{event.preventDefault();b.focus({preventScroll:true});try{b.setPointerCapture(event.pointerId);}catch{}item.hold(true);};
        b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>item.hold(false);
        b.oncontextmenu=event=>event.preventDefault();
        // Space and Enter hold the focused button too. A click without a pointer comes from assistive technology:
        // it rings a bell once, or switches a held button on and off.
        b.holdAction=item.hold;
        if(!item.once)b.setAttribute('aria-pressed','false');
        b.onclick=event=>{
          if(event.detail)return;
          if(item.once){item.hold(true);item.hold(false);}else item.hold(!b.classList.contains('pressed'));
        };
      }
      return b;
    }));
    layoutDirty=true;
    // Keyboard players keep their place when the buttons change.
    if(byKey&&(had||focus))box.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
    return [...box.children];
  }

  // ---------- how to play, and the result ----------
  function carryOn(me,again=true){
    closeSheet();byId('practiceRestart').hidden=false;showLevel(me);me.paused=!!me.waiting;
    if(!me.waiting){if(again){voice.resume();me.play.back?.();}else voice.unlock();}
    (byId('practiceReady')?.firstChild||byId('practiceTask')).focus({preventScroll:true});
  }
  function howTo(first){
    const me=round;if(!me)return;
    // Whatever is held is let go: its release would not be seen behind the card.
    if(!first){me.play.leave?.();voice.pause();}
    me.paused=true;
    const art=node('div','','practiceArt');art.innerHTML=gameBannerSvg(me.id);
    const parts=[art,node('h3',first?titleOf(me.id):'How to play')];
    byId('practiceRestart').hidden=first;if(first)byId('practiceLevel').hidden=true;
    // The first card only asks; the ? button explains.
    if(!first){const steps=node('ol','','practiceSteps');for(const step of typeof me.game.how==='function'?me.game.how(me):me.game.how)steps.append(node('li',step));parts.push(steps);}
    if(first)for(const o of questionsOf(me.game)){
      const row=node('div','','practiceOption');
      row.append(node('span',o.label),segments(me,o,value=>{
        const card=byId('practiceSheet'),was=card.scrollTop;start(me.id,true,{[o.key]:value});
        card.querySelector('[data-option="'+value+'"]')?.focus({preventScroll:true});card.scrollTop=was;card.classList.add('steady');
      }));parts.push(row);
    }
    if(!first&&me.game.note)parts.push(node('p',me.game.note,'practiceNote'));
    const go=button(first?'Play':'Carry on',()=>carryOn(me,!first),'primary big');
    const row=node('div','','practiceSheetButtons');row.append(go);
    if(!first&&asks(me.game))row.append(button('Choose again',()=>start(me.id,true)));
    if(!first&&!quest)parts.push(shareButton(me.id,'Share this game'));
    // On a phone this card covers the closing cross.
    if(quest)row.append(button(quest.back,close));
    parts.push(row);
    sheet('card',first?titleOf(me.id):'How to play',...parts);go.focus({preventScroll:true});
  }
  // The end of something made rather than won: a picture to keep instead of stars.
  function showcase(me,result){
    playCue('fanfare');say('');byId('practiceChoices').replaceChildren();
    const parts=[node('h3',result.title)],shot=picture(me);
    if(shot){const img=node('img','','practicePicture');img.src=shot;img.alt=result.picture;parts.push(img);}
    parts.push(node('p',result.text,'practiceScore'));
    const again=button(result.again||'Play again',()=>start(me.id),'primary big'),row=node('div','','practiceSheetButtons');
    row.append(again);
    if(shot){const save=node('a','Save picture','practiceSave');save.href=shot;save.download=result.file;row.append(save);}
    if(asks(me.game))row.append(button('Choose again',()=>start(me.id,true)));
    row.append(button(quest?quest.back:'Other games',menu));
    parts.push(row);
    sheet('card result made',result.title,...parts);again.focus({preventScroll:true});
  }
  // What the middle of the scene shows now.
  function picture(me){
    const ratio=renderer.getPixelRatio();
    try{
      // Drawn finer than the screen, so that it is worth keeping.
      if(ratio<2)renderer.setPixelRatio(2);
      const from=renderer.domElement;me.stage.render(renderer);
      const k=from.width/me.stage.size.w,f=me.stage.free,h=me.stage.size.h-f.t-f.b,w=Math.min(me.stage.size.w-f.l-f.r,h*.72),x=f.l+(me.stage.size.w-f.l-f.r-w)/2;
      const to=document.createElement('canvas');to.width=Math.round(Math.min(900,w*k));to.height=Math.round(to.width*h/w);
      to.getContext('2d').drawImage(from,x*k,f.t*k,w*k,h*k,0,0,to.width,to.height);return to.toDataURL('image/jpeg',.9);
    }catch{return '';}finally{if(ratio<2){renderer.setPixelRatio(ratio);me.stage.render(renderer);}}
  }
  function finish(result){
    const me=round;if(!me||me.ended)return;
    me.ended=true;timer(null);
    if(result.free){showcase(me,result);return;}
    // Several players share a `board` instead of stars, which belong to one player's records.
    const board=result.board,count=board?3:practiceStars(result.correct,result.total),best=records.games[me.id]?.stars||0;
    if(!board){
      records=recordPractice(records,me.id,count);storageError='';
      try{localStorage.setItem(PRACTICE_STORAGE_KEY,JSON.stringify(records));}
      catch(error){storageError='Your stars could not be saved: '+error.message;}
      try{window.dispatchEvent(new CustomEvent('practiceRecordsChanged',{detail:{id:me.id,stars:count}}));}catch{}
    }
    playCue(result.cue||(count===3?'fanfare':'ok'));say('');byId('practiceChoices').replaceChildren();
    const missed=(result.details||[]).filter(d=>!d.correct);
    const parts=[stars(count,'large'),node('h3',result.title||(count===3?'Excellent!':count===2?'Well done!':'Good practice!')),
      node('p',result.score||result.correct+' out of '+result.total+(count>best&&best?' \u00B7 a new best':''),'practiceScore')];
    if(board){
      const list=node('ol','','practiceBoard');
      for(const p of board){
        const row=node('li'),dot=node('i');dot.style.background=p.colour;
        row.append(dot,node('strong',p.name),node('span',p.points+(p.points===1?' point':' points')));list.append(row);
      }
      parts.splice(0,1);parts.push(list);
    }
    if(result.note)parts.push(node('p',result.note,'practiceScore'));
    if(missed.length){
      const list=node('ul','','practiceReview');
      for(const d of missed)list.append(node('li',d.text.replace(/\.$/,'')+PracticeGames.cite(d.ref)));
      parts.push(node('h4','Worth another look'),list);
    }
    if(!quest)parts.push(shareButton(me.id,'Share this game'));
    if(storageError)parts.push(node('p',storageError,'practiceWarning'));
    // The next level first; `stay` is for a round that has to be tried again. A game without levels has only its replay.
    const steps=levelsOf(me.id).length,up=steps>1&&!result.stay,last=up&&me.level>=steps,turning=!!PRACTICE_TURNS[me.id];
    if(steps>1)parts.splice(board?0:1,0,node('p','Level '+me.level,'practiceLevelLine'));
    const row=node('div','','practiceSheetButtons'),main=quest?'':'primary big',again=button(result.again||'Play again',()=>{
      // In a quick game the tap on this button is the first tap as well.
      start(me.id,false,{},true);if(me.game.quick)startNow();
    },up?'':main);
    const next=up&&(last?levelButton('Another round',turning?levelNote(me,me.level,1):'',()=>goTo(me.level,1),main)
      :levelButton('Next level',levelNote(me,me.level+1),()=>goTo(me.level+1),main));
    const on=button(quest?quest.back:'Other games',menu,quest?'primary big':'');
    // After the last level "Another round" is the replay, unless it goes on to another Mass, book or tune.
    const more=[...(next?[next]:[]),...(last&&!turning?[]:[again])];
    // The game that comes next in real life, such as swinging the thurible after holding it.
    if(result.then&&!quest)more.push(button(result.then.text,()=>openGame(result.then.id)));
    row.classList.toggle('levels',!!next);
    row.append(...(quest?[on,...more]:[...more,on]));parts.push(row);
    sheet('card result',board?'Result: '+result.title:'Result: '+count+' of 3 stars',...parts);(quest?on:next||again).focus({preventScroll:true});
  }

  // ---------- opening and closing ----------
  function open(only=null){
    if(opened)return;
    quest=only;
    const wasAttract=typeof MassTrailer!=='undefined'&&MassTrailer.isAttract();
    if(typeof MassTrailer!=='undefined'){
      if(MassTrailer.isFull())MassTrailer.close();
      MassTrailer.stopAttract();
    }
    saved={focus:document.activeElement,position:camera3d.position.clone(),target:controls.target.clone(),
      mode:cameraMode,cameraSelect:byId('camera').value,follow:followPosition,fov:camera3d.fov,enabled:controls.enabled,
      damping:controls.enableDamping,wasAttract,
      parent:renderer.domElement.parentNode,next:renderer.domElement.nextSibling,
      setupHidden:byId('gameSetup').hidden,playing:playing3d,started:performance.now(),track:GameAudio.trackPlaying};
    // The simulator's music would sound under the bells; it comes back on closing.
    GameAudio.stopTrack(.4);
    pauseGameTasks();
    setPlaying(false);
    load();opened=true;followPosition=null;
    byId('practiceClose').setAttribute('aria-label',quest?quest.back:saved.setupHidden?'Close mini-games and return to the simulator':'Close mini-games');
    byId('gameSetup').hidden=true;byId('practiceRoom').hidden=false;
    saved.inert=[...document.body.children].filter(n=>n!==byId('practiceRoom')&&n.tagName!=='SCRIPT')
      .map(n=>[n,n.inert]);
    for(const [n] of saved.inert)n.inert=true;
    byId('practiceScene').append(renderer.domElement);
    controls.enabled=false;controls.enableDamping=false;
    if(quest)setLevel(quest.id,1),start(quest.id,!quest.option,quest.option?{option:quest.option}:{});else menu();
  }
  function close(){
    if(!opened)return;
    stop();closeSheet();hideShared();showAddress('');
    opened=false;byId('practiceRoom').hidden=true;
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
    if(gameView.tween)gameView.tween.started+=elapsed;
    if(gameView.speaker)gameView.speaker.started+=elapsed;
    for(const key of Object.keys(game.kneel||{}))game.kneel[key]+=elapsed/1000;
    resumeGameTasks();
    if(saved.track)GameAudio.startTrack(saved.track);
    if(saved.playing)setPlaying(true);
    if(saved.wasAttract&&!saved.setupHidden&&typeof game!=='undefined'&&game.phase==='setup'&&typeof MassTrailer!=='undefined'){
      MassTrailer.startAttract();
    }
    if(saved.focus?.isConnected)saved.focus.focus();
    const over=quest;quest=null;over?.done();
  }
  const savedStars=()=>{load();return records;};

  // ---------- every frame ----------
  // Tells the stage which part of the screen the instruction and the buttons leave free.
  function layout(){
    if(!round?.stage)return;
    layoutDirty=false;
    const surface=byId('practiceScene'),w=surface.clientWidth,h=surface.clientHeight;
    if(!w||!h)return;
    if(renderer.domElement.clientWidth!==w||renderer.domElement.clientHeight!==h)renderer.setSize(w,h);
    const box=surface.getBoundingClientRect(),top=byId('practiceTop').getBoundingClientRect(),choices=byId('practiceChoices'),task=byId('practiceTask');
    const free={l:0,r:0,b:8,...round.dockSpace,t:Math.max(0,top.bottom-box.top)};
    const below=[task.parentNode.id==='practiceDock'&&!task.hidden&&task,(choices.childElementCount||choices.style.minHeight)&&choices].filter(Boolean);
    if(below.length){
      const d=byId('practiceDock').getBoundingClientRect(),was=round.dockSpace;
      const side=d.left-box.left>w*.45,b=side?8:box.bottom-Math.min(...below.map(n=>n.getBoundingClientRect().top))+6;
      // A line more or less in the instruction does not move the view: only a clearly larger or smaller dock does.
      Object.assign(free,round.dockSpace=side?{r:box.right-d.left+2,b}:{r:0,b:was&&!was.r&&was.b>b&&was.b-b<60?was.b:b});
    }
    round.stage.resize(w,h,free);
  }
  function tick(dt){
    const me=round;
    if(!me)return;
    const surface=byId('practiceScene');
    if(layoutDirty||surface.clientWidth!==me.stage.size.w||surface.clientHeight!==me.stage.size.h){if(surface.clientWidth!==me.stage.size.w)me.dockSpace=null;layout();}
    // A finished game keeps its last moment moving behind the result card.
    const step=me.paused?0:dt;
    if(step)voice.tick(step);
    if(step&&!me.ended){
      const due=[];
      for(const t of me.timers){t.left-=step;if(t.left<=0)due.push(t);}
      me.timers=me.timers.filter(t=>t.left>0);
      for(const t of due){if(round!==me||me.ended)return;t.action();}
      if(round===me&&!me.ended&&me.play.update)me.play.update(step);
    }
    if(round===me)me.stage.update(step);
  }
  // Called before the simulator prepares its own frame. Unless a game is set in the simulator's church, the
  // whole of that work is skipped, which keeps the games smooth on phones.
  function takeover(dt){
    if(!opened)return false;
    if(round?.church)return false;
    tick(dt);
    if(round&&!round.church)round.stage.render(renderer);
    return true;
  }
  function frame(dt=1/60){
    if(!opened||!round?.church)return;
    for(const l of sceneLabels)l.visible=false;
    tick(dt);
  }

  // ---------- input ----------
  function initialise(){
    byId('openPractice').onclick=byId('openMiniGames').onclick=()=>open();byId('practiceClose').onclick=close;
    byId('practiceMenu').onclick=menu;addLevelButton();addHintsButton();addRestartButton();
    // A card can open while a finger still holds a button of the game. Letting go there is not a tap on the card:
    // only a press that began on the card counts (and the keyboard or a screen reader, whose clicks have no detail).
    const card=byId('practiceSheet');
    card.addEventListener('pointerdown',()=>{pressed=true;},true);
    card.addEventListener('click',event=>{
      const own=pressed||!event.detail;pressed=false;
      if(!own){event.stopPropagation();event.preventDefault();}
    },true);
    byId('practiceHelp').onclick=()=>{if(round&&!round.ended&&byId('practiceSheet').hidden)howTo(false);};
    if(typeof ResizeObserver!=='undefined'){
      const watch=new ResizeObserver(()=>{layoutDirty=true;});
      for(const id of ['practiceTop','practiceTask','practiceChoices'])watch.observe(byId(id));
    }
    const notice=node('div');notice.id='practiceShared';notice.setAttribute('role','status');notice.hidden=true;byId('practiceRoom').append(notice);
    // On the window, so that it comes after the trailer behind the menu has started: closing the game brings it back.
    window.addEventListener('DOMContentLoaded',followLink);window.addEventListener('hashchange',followLink);
    const surface=byId('practiceScene');
    let press=null,heldKey=null;
    const touches=new Map();
    const playing=()=>opened&&round&&!round.paused&&!round.ended;
    const place=event=>{const r=surface.getBoundingClientRect();return [event.clientX-r.left,event.clientY-r.top];};
    surface.addEventListener('pointerdown',event=>{
      if(!playing())return;
      round.mouse=event.pointerType==='mouse';
      const [x,y]=place(event);
      if(round.play.multi){
        // Games for two thumbs follow every finger by itself.
        try{surface.setPointerCapture(event.pointerId);}catch{}
        touches.set(event.pointerId,round);round.play.down(x,y,event.pointerId);return;
      }
      if(press)return;
      try{surface.setPointerCapture(event.pointerId);}catch{}
      press={id:event.pointerId,x,y,lastX:x,lastY:y,moved:false,mine:!!round.play.down?.(x,y,undefined,event.pointerType)};
    });
    surface.addEventListener('pointermove',event=>{
      if(!playing()){surface.style.cursor='';return;}
      const [x,y]=place(event);
      if(!press){
        // A game may follow the mouse while no button is down; `hover(x,y)` then answers with the pointer to show.
        if(event.pointerType==='mouse'){round.mouse=true;surface.style.cursor=round.play.hover?round.play.hover(x,y):round.stage.hitAt(x,y)?'pointer':'';}
        return;
      }
      if(event.pointerId!==press.id)return;
      if(Math.hypot(x-press.x,y-press.y)>9)press.moved=true;
      if(press.mine)round.play.move?.(x,y);
      else if(press.moved&&!round.play.swipe&&round.stage.orbit.on){
        const o=round.stage.orbit;
        o.yaw=Math.max(-o.maxYaw,Math.min(o.maxYaw,o.yaw-(x-press.lastX)*.005));
        o.pitch=Math.max(-o.maxPitch,Math.min(o.maxPitch,o.pitch-(y-press.lastY)*.004));
      }
      press.lastX=x;press.lastY=y;
    });
    const release=(event,cancelled)=>{
      const owner=touches.get(event.pointerId);
      if(owner){touches.delete(event.pointerId);if(owner===round&&opened)round.play.up?.(event.pointerId);return;}
      if(!press||event.pointerId!==press.id)return;
      const p=press,[x,y]=place(event);press=null;
      if(!opened||!round)return;
      // A game may say what happens to a touch that is broken off by the phone; otherwise it simply ends.
      if(p.mine){if(cancelled&&round.play.cancel)round.play.cancel();else round.play.up?.(undefined,cancelled);return;}
      if(cancelled||!playing())return;
      if(p.moved){round.play.swipe?.(x-p.x,y-p.y);return;}
      const hit=round.stage.hitAt(x,y);
      if(!round.play.tap?.(hit,event.pointerType)&&hit)hit.object.userData.tap();
    };
    surface.addEventListener('pointerup',event=>release(event,false));
    surface.addEventListener('pointercancel',event=>release(event,true));
    // A wheel or two fingers on a trackpad: only games that ask for it, such as turning pages.
    surface.addEventListener('wheel',event=>{if(playing()&&round.play.wheel){event.preventDefault();round.play.wheel(event.deltaX,event.deltaY);}},{passive:false});
    surface.addEventListener('contextmenu',event=>event.preventDefault());
    // After a touch the browser also sends a click to whatever is now under the finger, such as a name that has just
    // appeared there. The scene has already dealt with the touch.
    surface.addEventListener('touchend',event=>{if(event.cancelable)event.preventDefault();},{passive:false});
    window.addEventListener('blur',()=>{if(playing())round.play.leave?.();});
    document.addEventListener('pointerdown',()=>{byKey=false;},true);
    document.addEventListener('keydown',event=>{
      if(!opened)return;
      byKey=true;
      const s=byId('practiceSheet');
      if(event.key==='Escape'){
        event.preventDefault();
        if(!round)close();
        else if(!s.hidden&&round.paused&&!round.ended&&s.querySelector('.primary'))s.querySelector('.primary').click();
        else menu();
      }else if(playing()&&!event.altKey&&!event.ctrlKey&&!event.metaKey){
        const enter=event.key===' '||event.key==='Enter',grip=enter&&event.target.holdAction;
        const native=enter&&event.target.tagName==='BUTTON';
        const key=event.key.length===1?event.key.toLowerCase():event.key;
        if(grip){
          // The focused button or rope is held for as long as the key is.
          event.preventDefault();
          if(!event.repeat){heldKey={key:event.key,round,hold:grip};grip(true);}
        }else if(!native&&event.key!=='Tab'){
          if(round.play.keyUp&&event.repeat)event.preventDefault();
          else if(round.play.key?.(key,true))event.preventDefault();
          else if(/^[1-9]$/.test(key)){
            const b=[...byId('practiceChoices').children][Number(key)-1];
            if(b&&!b.disabled&&!b.classList.contains('hold')){event.preventDefault();b.click();}
          }
        }
      }
      // Prevent celebration shortcuts while retaining native button keys.
      event.stopImmediatePropagation();
      if(event.key==='Tab'){
        const list=[...byId('practiceRoom').querySelectorAll('button:not(:disabled)')].filter(n=>n.offsetParent!==null&&!n.closest('[inert]'));
        const first=list[0],last=list[list.length-1];
        if(first&&last){
          if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
          else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
        }
      }
    },true);
    document.addEventListener('keyup',event=>{
      if(heldKey?.key===event.key){
        const held=heldKey;heldKey=null;event.preventDefault();
        if(playing()&&round===held.round)held.hold(false);
        return;
      }
      if(!playing()||!round.play.keyUp)return;
      const key=event.key.length===1?event.key.toLowerCase():event.key;
      if(round.play.key(key,false))event.preventDefault();
    },true);
  }
  return {initialise,playQuest:open,records:savedStars,isOpen:()=>opened,frame,takeover};
})();
