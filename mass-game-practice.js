'use strict';
// The Practice room: the full-screen shell around the mini-games. It owns the question, the thumb
// buttons, the hub, the how-to-play and result cards, the records and the input. The scenes are built by
// mass-game-practice-3d.js and mass-game-practice-games.js. The celebration itself is never rebuilt.
const PracticeRoom=(()=>{
  let opened=false,saved=null,round=null,serial=0,records,storageError='',category='all',layoutDirty=true,byKey=false;
  const chosenOptions={};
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
      else if(['hiss','crackle','pour','cloth'].includes(kind))GameAudio[kind]();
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

  // ---------- hub ----------
  function menu(){
    const last=round?.id;
    stop();
    byId('practiceTitle').textContent='Mini-games';
    byId('practiceMenu').hidden=byId('practiceHelp').hidden=true;byId('practiceProgress').hidden=true;
    const done=Object.keys(records.games).length,total=Object.values(records.games).reduce((sum,g)=>sum+g.stars,0);
    const head=node('div','','practiceHubHead');
    head.append(node('p','Short games that get you ready to serve at Mass.'),
      node('p','\u2605 '+total+' of '+PRACTICE_GAMES.length*3+' stars \u00B7 '+done+' of '+PRACTICE_GAMES.length+' games played','practiceHubTotal'));
    if(storageError)head.append(node('p',storageError,'practiceWarning'));
    const filters=node('div','','practiceFilters');filters.setAttribute('role','group');filters.setAttribute('aria-label','Kinds of game');
    const grid=node('div','','practiceHubGrid');
    for(const [id,name] of [['all','All'],['orientation','Church and order'],['preparation','Preparing'],['handson','Hands-on'],['sound','Bells and music'],['christmas','Christmas']]){
      const b=button(name,()=>{category=id;paint();});b.dataset.cat=id;filters.append(b);
    }
    function paint(){
      for(const b of filters.children)b.setAttribute('aria-pressed',String(b.dataset.cat===category));
      grid.replaceChildren();
      for(const [id,title] of PRACTICE_GAMES){
        const meta=PRACTICE_GAME_META[id],record=records.games[id];
        if(category!=='all'&&meta.category!==category)continue;
        const card=button('',()=>start(id,true),'practiceHubCard');card.dataset.game=id;
        const banner=node('span','','practiceHubBanner');banner.innerHTML=gameBannerSvg(id);
        const foot=node('span','','practiceHubFoot');
        foot.append(record?stars(record.stars):node('span','New','practiceNew'),node('span',meta.modeLabel,'practiceKind'));
        card.append(banner,node('strong',title),node('span',meta.tagline,'practiceHubDesc'),foot);
        grid.append(card);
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
    return '<svg viewBox="0 0 220 74" aria-hidden="true"><rect width="220" height="74" fill="#1c1816"/><rect x="66" y="46" width="16" height="28" fill="#fff7e2"/><path d="M74 14 Q62 32 74 43 Q86 32 74 14Z" fill="#ff9f2e"/><path d="M74 25 Q68 35 74 42 Q80 35 74 25Z" fill="#fff1b8"/><circle cx="74" cy="24" r="19" fill="none" stroke="#55493a" stroke-width="4"/><path d="M74 5 A19 19 0 1 1 57 33" fill="none" stroke="#4ee08a" stroke-width="4"/><ellipse cx="74" cy="22" rx="12" ry="6" fill="#4a3a33"/><path d="M63 25 Q74 31 85 25" stroke="#ff6a24" stroke-width="3" fill="none"/><path d="M84 18 L132 6 M85 23 L132 16" stroke="#b9bec4" stroke-width="3" stroke-linecap="round"/><path d="M148 44 H206 L198 66 H156Z" fill="#c79e43" stroke="#856522" stroke-width="2"/><ellipse cx="177" cy="44" rx="29" ry="6" fill="#3a332d" stroke="#ecc55d" stroke-width="2"/><circle cx="168" cy="43" r="6" fill="#ff982b"/><circle cx="184" cy="42" r="6" fill="#e54d1b"/></svg>';
  }

  // ---------- one game ----------
  function stop(){
    if(!round)return;
    const old=round;round=null;
    old.ended=true;old.play?.stop?.();old.stage.dispose();voice.stop();timer(null);
    byId('practiceSpots').replaceChildren();clearChoices();
    say('');task('','');
    if(old.church&&saved)camera3d.clearViewOffset();
  }
  // A game may ask one question before it starts, or several.
  const questionsOf=game=>game.options||(game.option?[{key:'option',...game.option}]:[]);
  function start(id,intro=false,change={}){
    const game=PracticeGames[id],chosen=chosenOptions[id]={...Object.fromEntries(questionsOf(game).map(q=>[q.key,q.value])),...chosenOptions[id],...change};
    stop();
    const asks=questionsOf(game).length>0;
    const me=round={id,game,church:!!game.usesChurch,chosen,seed:Date.now()+':'+(++serial),timers:[],paused:false,ended:false};
    byId('practiceTitle').textContent=titleOf(id);
    byId('practiceMenu').hidden=byId('practiceHelp').hidden=false;
    closeSheet();
    me.stage=PracticeStage.create({spots:byId('practiceSpots'),church:me.church?{scene,camera:camera3d,target:controls.target}:null});
    layout();
    const live=action=>(...args)=>{if(round===me&&!me.ended&&!me.paused)action(...args);};
    me.play=game.start({
      S:me.stage,option:chosen.option||'',pace:chosen.pace||'',chosen,seed:me.seed,task,say,cue:playCue,leave:menu,
      progress,timer,voice,
      dock:(list,opts)=>dock(list.map(b=>({...b,act:b.act&&live(b.act),hold:b.hold&&live(b.hold)})),opts),
      pressed(on,which){
        const b=byId('practiceChoices').querySelector(which?'.hold[data-id="'+which+'"]':'.hold');if(!b)return;
        b.classList.toggle('pressed',on);if(b.hasAttribute('aria-pressed'))b.setAttribute('aria-pressed',String(on));
      },
      // The buttons are gone for good: the scene may use their place.
      wide(){dock([]);delete byId('practiceChoices').dataset.kept;me.dockSpace=null;},
      later:(ms,action)=>me.timers.push({left:ms/1000,action}),
      // The button works once, and is gone unless the action put up others.
      next(action,label='Next'){
        let used=false;
        const [b]=dock([{text:label,kind:'primary',act:live(()=>{if(used)return;used=true;action();if(b.isConnected)dock([]);})}],{columns:1,focus:true});
      },
      finish:result=>finish(result)
    })||{};
    layout();
    // With nothing to choose the game begins at once; the way to play is behind the question mark.
    if(intro&&asks)howTo(true);
    else{voice.unlock();byId('practiceTask').focus({preventScroll:true});}
    byId('practiceHelp').classList.toggle('hello',intro&&!asks&&!records.games[id]);
  }
  function task(text,detail=''){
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
  function clearChoices(){const box=byId('practiceChoices');box.replaceChildren();delete box.dataset.kept;box.style.height='';}
  function dock(list,{columns=list.length>2?2:Math.max(1,list.length),focus=false}={}){
    const box=byId('practiceChoices'),had=box.contains(document.activeElement);
    if(list.length){delete box.dataset.kept;box.style.height='';}
    else if(box.childElementCount){box.dataset.kept='';box.style.height=box.offsetHeight+'px';}
    box.dataset.columns=columns;
    box.replaceChildren(...list.map(item=>{
      const b=button('',()=>item.act&&item.act(b),item.kind||'');
      if(item.icon)b.innerHTML=icon(item.icon,20);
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
  function howTo(first){
    const me=round;if(!me)return;
    // Whatever is held is let go: its release would not be seen behind the card.
    if(!first){me.play.leave?.();voice.pause();}
    me.paused=true;
    const art=node('div','','practiceArt');art.innerHTML=gameBannerSvg(me.id);
    const steps=node('ol','','practiceSteps');for(const step of typeof me.game.how==='function'?me.game.how(me.chosen):me.game.how)steps.append(node('li',step));
    const parts=[art,node('h3',first?titleOf(me.id):'How to play')],asks=questionsOf(me.game),row=node('div','','practiceSheetButtons');
    const note=me.game.note?[node('p',me.game.note,'practiceNote')]:[];
    let go;
    const play=change=>{start(me.id,false,change);};
    if(!first)parts.push(steps,...note);
    else{
      // Whoever has played before only has to choose; the steps are folded away.
      if(records.games[me.id]){
        const fold=node('details','','practiceFold');fold.append(node('summary','How to play'),steps,...note);
        if(asks.length===1)parts.push(modes(asks[0],me.chosen,play));else for(const o of asks)parts.push(choice(me,o));
        parts.push(fold);
      }else{
        parts.push(steps);
        if(asks.length===1)parts.push(modes(asks[0],me.chosen,play));else for(const o of asks)parts.push(choice(me,o));
        parts.push(...note);
      }
    }
    if(first&&asks.length===1)go=parts.find(p=>p.classList.contains('practiceOption')).querySelector('.primary');
    else{
      go=button(first?'Play':'Carry on',()=>{closeSheet();me.paused=false;if(first)voice.unlock();else{voice.resume();me.play.back?.();}byId('practiceTask').focus({preventScroll:true});},'primary big');
      row.append(go);
      if(!first)row.append(button('Start again',()=>start(me.id,true)));
      parts.push(row);
    }
    sheet('card',first?titleOf(me.id):'How to play',...parts);go.focus({preventScroll:true});
  }
  // The answers to a question. `modes`: each one starts the game. `choice`: chosen first, and started with Play.
  function modes(o,chosen,play,title=o.label){
    const row=node('div','','practiceOption'),list=node('div','','practiceModes'+(o.values.every(([,name])=>name.length<12)&&o.values.length<4?' short':''));
    list.setAttribute('role','group');list.setAttribute('aria-label',title);
    for(const [value,name] of o.values){const b=button(name,()=>play({[o.key]:value}),value===chosen[o.key]?'primary':'');b.dataset.option=value;list.append(b);}
    row.append(node('span',title),list);return row;
  }
  function choice(me,o){
    const row=node('div','','practiceOption'),group=node('div','','practiceSegments');
    group.setAttribute('role','group');group.setAttribute('aria-label',o.label);
    for(const [value,name] of o.values){
      const b=button(name,()=>{
        const card=byId('practiceSheet'),was=card.scrollTop;start(me.id,true,{[o.key]:value});
        card.querySelector('[data-option="'+value+'"]')?.focus({preventScroll:true});card.scrollTop=was;card.classList.add('steady');
      });
      b.dataset.option=value;b.setAttribute('aria-pressed',String(value===me.chosen[o.key]));group.append(b);
    }
    row.append(node('span',o.label),group);return row;
  }

  // ---------- after a game ----------
  // The game that comes next in the list the player chose from.
  function following(id){
    const list=PRACTICE_GAMES.map(g=>g[0]).filter(g=>category==='all'||PRACTICE_GAME_META[g].category===category),at=list.indexOf(id);
    return at<0?PRACTICE_GAMES[(PRACTICE_GAMES.findIndex(g=>g[0]===id)+1)%PRACTICE_GAMES.length][0]:list[(at+1)%list.length];
  }
  // A question may name its answers in the order in which they get harder: {levels:[...]}.
  function nextLevel(me){
    for(const o of questionsOf(me.game)){
      const at=(o.levels||[]).indexOf(me.chosen[o.key]);
      if(at>=0&&at+1<o.levels.length){const value=o.levels[at+1];return {change:{[o.key]:value},name:o.values.find(v=>v[0]===value)[1]};}
    }
    return null;
  }
  // The other ways to play the same game. One tap starts it.
  function otherWays(me){
    const asks=questionsOf(me.game);if(!asks.length)return [];
    const box=node('div','','practiceMore');
    for(const o of asks){
      const row=node('div','','practiceOption'),group=node('div','','practiceSegments');
      group.setAttribute('role','group');group.setAttribute('aria-label','Play again: '+o.label);
      for(const [value,name] of o.values){
        const b=button(name,()=>start(me.id,false,{[o.key]:value}));b.dataset.again=value;b.setAttribute('aria-pressed',String(value===me.chosen[o.key]));group.append(b);
      }
      row.append(node('span',o.label),group);box.append(row);
    }
    return [node('h4','Play again another way'),box];
  }
  // again: the words for the same game once more. ahead: offer the next level first. extra: more buttons.
  function afterwards(me,again,ahead,extra=[]){
    const row=node('div','','practiceSheetButtons'),level=ahead?nextLevel(me):null,other=following(me.id);
    const first=level?button('Next: '+level.name,()=>start(me.id,false,level.change),'primary big whole'):button(again,()=>start(me.id),'primary big whole');
    row.append(first);
    if(level)row.append(button(again,()=>start(me.id)));
    const next=button('',()=>start(other,true));next.dataset.next=other;next.append(node('span','Next game'),node('small',titleOf(other)));
    row.append(...extra,next,button('All games',menu));
    return {row,first};
  }
  // The end of something made rather than won: a picture to keep instead of stars.
  function showcase(me,result){
    playCue('fanfare');say('');clearChoices();
    const parts=[node('h3',result.title)],shot=picture(me);
    if(shot){const img=node('img','','practicePicture');img.src=shot;img.alt='The Priest in the vestments you chose';parts.push(img);}
    parts.push(node('p',result.text,'practiceScore'));
    const extra=[];
    if(shot){const save=node('a','Save picture','practiceSave');save.href=shot;save.download='vestments.jpg';extra.push(save);}
    const {row,first}=afterwards(me,result.again||'Again',false,extra);
    parts.push(...otherWays(me),row);
    sheet('card result made',result.title,...parts);first.focus({preventScroll:true});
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
    const count=practiceStars(result.correct,result.total),best=records.games[me.id]?.stars||0;
    records=recordPractice(records,me.id,count);storageError='';
    try{localStorage.setItem(PRACTICE_STORAGE_KEY,JSON.stringify(records));}
    catch(error){storageError='Your stars could not be saved: '+error.message;}
    try{window.dispatchEvent(new CustomEvent('practiceRecordsChanged',{detail:{id:me.id,stars:count}}));}catch{}
    playCue(count===3?'fanfare':'ok');say('');clearChoices();
    const missed=(result.details||[]).filter(d=>!d.correct);
    const parts=[stars(count,'large'),node('h3',count===3?'Excellent!':count===2?'Well done!':'Good practice!'),
      node('p',result.correct+' out of '+result.total+(count>best&&best?' \u00B7 a new best':''),'practiceScore')];
    if(result.note)parts.push(node('p',result.note,'practiceScore'));
    if(missed.length){
      const list=node('ul','','practiceReview');
      for(const d of missed)list.append(node('li',d.text.replace(/\.$/,'')+PracticeGames.cite(d.ref)));
      parts.push(node('h4','Worth another look'),list);
    }
    if(storageError)parts.push(node('p',storageError,'practiceWarning'));
    const {row,first}=afterwards(me,'Play again',count>1);
    parts.push(...otherWays(me),row);
    sheet('card result','Result: '+count+' of 3 stars',...parts);first.focus({preventScroll:true});
  }

  // ---------- opening and closing ----------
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
      setupHidden:byId('gameSetup').hidden,playing:playing3d,started:performance.now(),track:GameAudio.trackPlaying};
    // The simulator's music would sound under the bells; it comes back on closing.
    GameAudio.stopTrack(.4);
    pauseGameTasks();
    setPlaying(false);
    load();opened=true;followPosition=null;
    byId('practiceClose').setAttribute('aria-label',saved.setupHidden?'Close mini-games and return to the simulator':'Close mini-games');
    byId('gameSetup').hidden=true;byId('practiceRoom').hidden=false;
    saved.inert=[...document.body.children].filter(n=>n!==byId('practiceRoom')&&n.tagName!=='SCRIPT')
      .map(n=>[n,n.inert]);
    for(const [n] of saved.inert)n.inert=true;
    byId('practiceScene').append(renderer.domElement);
    controls.enabled=false;controls.enableDamping=false;
    menu();
  }
  function close(){
    if(!opened)return;
    stop();closeSheet();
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
    if(game.active)game.active.started+=elapsed;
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
  }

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
    // The question and the buttons lie together: below the scene, or beside it on a phone on its side.
    const first=!task.hidden?task:choices.childElementCount?choices:null;
    if(first){
      const d=first.getBoundingClientRect(),side=d.left-box.left>w*.45;
      // Kept while they are briefly away, so that the view does not jump.
      Object.assign(free,round.dockSpace=side?{r:box.right-d.left+8,b:8}:{r:0,b:box.bottom-d.top+6});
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
    byId('openPractice').onclick=open;byId('openMiniGames').onclick=open;byId('practiceClose').onclick=close;
    byId('practiceMenu').onclick=menu;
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
    const surface=byId('practiceScene');
    let press=null,heldKey=null;
    const touches=new Map();
    const playing=()=>opened&&round&&!round.paused&&!round.ended;
    const place=event=>{const r=surface.getBoundingClientRect();return [event.clientX-r.left,event.clientY-r.top];};
    surface.addEventListener('pointerdown',event=>{
      if(!playing())return;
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
      if(!playing())return;
      const [x,y]=place(event);
      if(!press){
        if(event.pointerType==='mouse'){
          const hit=round.stage.hitAt(x,y);surface.style.cursor=hit?'pointer':'';round.play.hover?.(hit);
        }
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
  return {initialise,isOpen:()=>opened,frame,takeover};
})();
