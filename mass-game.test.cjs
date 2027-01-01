const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');

const context=vm.createContext({assert,console});
for(const file of ['mass-rite.js','mass-scenarios.js','mass-rite-exposition.js','mass-rite-baptism.js','mass-rite-funeral.js','mass-rite-corpus.js','mass-parishes.js','mass-game-logic.js','mass-game-icons.js']){
  vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
}
const same=(a,b,m)=>assert.equal(JSON.stringify(a),JSON.stringify(b),m);
const run=code=>vm.runInContext(code,context);
const G=name=>run(name);

// Optional practice never writes celebration progress or setup records.
{
  const scenarios=G('PRACTICE_SCENARIOS');
  for(const scenario of scenarios){
    const options=G('practiceOptions')(scenario.id);
    assert.equal(options.rite,'mass');assert.equal(options.bishop,false);
    const items=G('practiceSacristyRound')(scenario.id,42);
    assert.equal(items.length,14);
    assert.ok(items.some(i=>i.needed)&&items.some(i=>!i.needed));
    same(items,G('practiceSacristyRound')(scenario.id,42),'seeded cupboard replay');
    const placements=Object.fromEntries(items.filter(i=>i.needed).map(i=>[i.id,i.places[0]]));
    const perfect=G('practiceSacristyResult')(items,placements);
    assert.equal(perfect.correct,perfect.total);
    assert.ok(G('practiceSacristyResult')(items,{}).correct<perfect.total);
    const distractor=items.find(i=>!i.needed);
    placements[distractor.id]=distractor.places[0];
    assert.equal(G('practiceSacristyResult')(items,placements).correct,perfect.total-1);
    const cards=G('practiceSacristyCards')(scenario.id,42),dealt=cards.map(i=>i.id);
    assert.equal(cards.length,12);
    for(const pair of [['gospels','gospelsAltar'],['procCross','altarCross']])
      assert.equal(pair.filter(id=>dealt.includes(id)).length,1,'one copy of '+pair[0]);
    assert.ok(items.filter(i=>i.needed).every(i=>dealt.includes(i.id)),'every needed object is dealt');
    assert.equal(G('practiceScenarioBrief')(scenario.id).includes('no incense'),!options.incense);
    const procession=G('practiceProcessionRound')(scenario.id,42);
    const ids=procession.ranks.map(r=>r.id),kits=Object.fromEntries(procession.ranks.map(r=>[r.id,r.kit]));
    const result=G('practiceProcessionResult')(procession.ranks,ids,kits);
    assert.equal(result.correct,result.total);
    assert.ok(G('practiceProcessionResult')(procession.ranks,[...ids].reverse(),kits).correct<result.total);
    assert.equal(procession.ranks.at(-1).name,'Priest');
    if(options.incense)assert.equal(procession.ranks[0].name,'Thurifer');
    if(options.serverCount===4||options.serverCount===5){
      const cross=procession.ranks.find(r=>r.name==='Cross between candles');
      assert.equal(cross.kit,'Processional cross and two candles');
    }
    if(options.deacon)assert.equal(procession.ranks.find(r=>r.name==='Deacon').kit,'Book of the Gospels');
  }
  assert.throws(()=>G('practiceOptions')('goodFriday'),/Unsupported/);
  const entries=G('buildSearchIndex')([]);
  const targets=G('practiceChurchRound')(entries,'one');
  assert.equal(targets.length,5);assert.equal(new Set(targets.map(t=>t.id)).size,5);
  assert.ok(targets.every(t=>t.clue&&t.ref));
  same(targets,G('practiceChurchRound')(entries,'one'));
  assert.notEqual(JSON.stringify(targets),JSON.stringify(G('practiceChurchRound')(entries,'two')));
  assert.equal(G('practiceChurchRound')([],42).length,0);
  for(const [correct,total,stars] of [[0,5,1],[69,100,1],[70,100,2],[89,100,2],[90,100,3],[5,5,3]])
    assert.equal(G('practiceStars')(correct,total),stars);
  const previous={_v:1,games:{MG01:{completed:2,stars:3}},celebrations:{keep:true}};
  const recorded=G('recordPractice')(previous,'MG01',1);
  assert.equal(recorded.games.MG01.completed,3);assert.equal(recorded.games.MG01.stars,3);
  assert.equal(previous.games.MG01.completed,2);assert.equal(recorded.celebrations,undefined);
  same(G('normalisePracticeRecords')({_v:1,games:{MG01:{completed:-1,stars:8}}}),{_v:1,games:{}});
  assert.throws(()=>G('recordPractice')(null,'MG99',1),/Invalid/);
  assert.equal(G('PRACTICE_STORAGE_KEY'),'massGamePractice');
}

{
  const create=G('practiceInspectionRound'),answer=G('practiceInspectionAnswer');
  same(create('scene-seed'),create('scene-seed'),'inspection replay is deterministic');
  assert.notEqual(JSON.stringify(create('one')),JSON.stringify(create('two')));
  const seen=new Set();
  for(let seed=0;seed<100;seed++){
    const scenes=create(seed);
    assert.equal(scenes.length,6);
    assert.equal(scenes.filter(s=>s.fault==='ready').length,2,'include genuinely correct scenes in every round');
    assert.equal(new Set(scenes.filter(s=>s.fault!=='ready').map(s=>s.fault)).size,4);
    for(const scene of scenes){
      seen.add(scene.fault);
      const expected=answer(scene,'nothing');
      assert.equal(answer(scene,expected.target).correct,true);
      assert.equal(answer(scene,'not-a-target').correct,false);
      assert.ok(expected.text&&expected.ref.startsWith('GIRM'));
      const wrongBooks=Object.entries(scene.props).filter(([id,place])=>({chalice:'credence',lectionary:'ambo',missal:'chair'})[id]!==place);
      if(scene.fault==='ready'){
        assert.equal(wrongBooks.length,0);assert.equal(scene.cloth,true);
        assert.equal(expected.correct,true);
      }else assert.equal(expected.correct,false);
      if(scene.fault==='missingBook')assert.equal(scene.props.lectionary,undefined);
      else assert.ok(scene.props.lectionary);
      if(['chalice','lectionary','missal'].includes(scene.fault))assert.equal(wrongBooks.length,1);
      else assert.equal(wrongBooks.length,0);
    }
  }
  assert.equal(seen.size,6,'all supported situations occur');
  const previous={_v:1,games:{MG02:{completed:2,stars:3},MG12:{completed:1,stars:2}}};
  const updated=G('recordPractice')(previous,'MG06',3);
  assert.equal(updated.games.MG06.stars,3);
  same(updated.games.MG02,previous.games.MG02);same(updated.games.MG12,previous.games.MG12);
  assert.throws(()=>answer({fault:'unknown'},'nothing'),/Unsupported/);
}

{
  const groups=G('SETUP_CELEBRATION_GROUPS'),presets=G('GAME_PRESETS');
  const ids=groups.flatMap(group=>Array.from(group.presets));
  same(ids.slice().sort(),Object.keys(presets).sort(),'every celebration appears once in the seasonal browser');
  assert.equal(new Set(ids).size,ids.length,'no duplicate celebration shortcuts');
  same(Array.from(groups.slice(0,7),group=>group.id),['advent','christmas','ordinary','lent','holyWeek','triduum','easter']);
  for(const id of ['advent','easter'])assert.equal(groups.find(group=>group.id===id).presets.length,0,'do not invent seasonal rites');
  assert.ok(groups.find(group=>group.id==='feasts').presets.includes('candlemas'));
  const visible=G('setupCelebrationFlags');
  same(visible(presets.sunday.fields,'sunday'),[],'ordinary Sunday has no special celebration toggles');
  for(const [id,preset] of Object.entries(presets)){
    const expected=preset.fields.rite==='corpus'?Array.from(G('SETUP_CORPUS_FLAGS')):(preset.fields.rite||'mass')==='mass'
      ?Array.from(G('SETUP_CELEBRATION_FLAGS')).filter(name=>preset.fields[name]===true):[];
    same(visible(preset.fields,id),expected,id+' shows only its own celebration features');
  }
  same(visible({...presets.nativity.fields,nativity:false},'nativity'),['nativity'],'can re-enable an edited celebration feature');
  same(visible({nativity:true},'custom'),['nativity'],'old custom saves keep active features visible');
  same(visible({nativity:true,funeral:true,rite:'exposition'},'benediction'),[],'outside Mass ignores retained Mass flags');
  same(visible({rite:'corpus',corpusCanopy:false,corpusTorches:false,corpusStations:false},'corpusChristi'),
    ['corpusCanopy','corpusTorches','corpusStations'],'Corpus custom options stay available when switched off');
  same(visible({rite:'mass',corpusCanopy:true,corpusTorches:true,corpusStations:true},'sunday'),[],
    'retained Corpus choices do not clutter a Mass');
  for(const name of ['eye','guide','choices','timer','target']){
    assert.ok(G('GameIcons').PATHS[name],name+' involvement icon exists');
  }
}

{
  const create=G('practiceHandsOn'),act=G('practiceHandsOnAction'),tick=G('practiceHandsOnTick'),result=G('practiceHandsOnResult');
  assert.throws(()=>create('MG04','standard',1),/Unsupported/);
  assert.throws(()=>create('MG10','invalid',1),/Unsupported/);
  for(const id of ['MG10','MG12']){
    for(const mode of ['standard','slow','assisted']){
      let s=create(id,mode,42);
      assert.equal(result(s).correct,0);assert.equal(G('practiceStars')(result(s).correct,result(s).total),1);
      if(id==='MG10')same(tick(s,.1),s,'nothing moves until the thurible is swung');
      if(id==='MG10')s=act(s,'forward');
      const flying=JSON.stringify(s),moved=tick(s,id==='MG10'?.1:1);
      assert.equal(JSON.stringify(s),flying,'ticks do not mutate state');
      if(id==='MG10')assert.ok(Math.abs(moved.phase-(mode==='assisted'?1:.1/G('PRACTICE_SWING').time[mode]))<1e-12,'MG10 swings out');
      else assert.ok(Math.abs(moved.phase-(mode==='assisted'?0:mode==='slow'?.0225:.05))<1e-12);
      if(mode==='assisted')same(tick(s,100),s,'assisted mode has no clock or drift');
      for(let i=0;i<3;i++)s=act(s,'skip');
      assert.ok(result(s).total>0);
      const record=G('recordPractice')({_v:1,games:{MG01:{completed:2,stars:3}}},id,1);
      assert.equal(record.games[id].completed,1);assert.equal(record.games.MG01.stars,3);
      assert.equal(record.games.MG01.completed,2);
    }
  }
  // MG10: one tap swings the thurible out, the next pulls it back.
  const p10=create('MG10','assisted',42),swingRules=G('PRACTICE_SWING');
  same(p10,create('MG10','assisted',42),'seeded replay');
  assert.equal(p10.pattern.length,9);
  for(let i=0;i<9;i+=3)assert.ok(p10.pattern[i]===p10.pattern[i+1]&&p10.pattern[i]===p10.pattern[i+2],'three swings each (GIRM 277)');
  same([...new Set(p10.pattern)].sort(),['centre','left','right']);
  same(Object.keys(G('PRACTICE_INCENSED')).sort(),['centre','left','right']);
  assert.ok([43,44,45].some(seed=>create('MG10','assisted',seed).pattern.join()!==p10.pattern.join()),'the order changes');
  same(act(p10,'pull'),p10,'there is nothing to pull back yet');
  for(const mode of ['standard','slow']){
    const limit=swingRules.limit[mode],inner=swingRules.inner[mode],out=act(create('MG10',mode,42),'forward');
    same(act(out,'forward'),out,'a swing in the air cannot be started again');
    for(const [phase,quality,points] of [[.1,'early',0],[.45,'early',1],[1-limit-.01,'early',1],[1-limit,'good',2],[1-inner,'perfect',2],[1,'perfect',2],
      [1+inner,'perfect',2],[1+limit,'good',2],[1+limit+.01,'late',1],[1.79,'late',1]]){
      const state={...out,phase},next=act(state,'pull');
      assert.equal(next.lastSwing.quality,quality,mode+' '+phase);assert.equal(next.correct,points);
      assert.equal(next.flying,false);assert.equal(next.index,1);assert.equal(state.correct,0,'actions do not mutate state');
    }
    // Nobody pulls: the hot bowl comes back to the hand, once.
    let s=out,seconds=0;
    while(s.flying&&seconds<5){s=tick(s,.02);seconds+=.02;}
    assert.equal(s.lastSwing.quality,'hot');assert.equal(s.correct,0);assert.equal(s.index,1);assert.match(s.message,/^Hot!/);
    assert.ok(Math.abs(seconds-swingRules.burn*swingRules.time[mode])<.03);
    same(tick(s,.1),s,'the next swing waits for the player');
  }
  assert.ok(swingRules.limit.slow*swingRules.time.slow>1.8*swingRules.limit.standard*swingRules.time.standard,'Easy gives much more time');
  for(const [id,correct,attempts,stars] of [
    ['MG10',11,9,1],['MG10',14,9,2],['MG10',16,9,2],['MG10',17,9,3],
    ['MG12',2,2,1],['MG12',3,5,1],['MG12',3,3,3],['MG12',3,4,2]
  ]){
    const points=result({...create(id,'assisted',1),correct,attempts});
    assert.equal(G('practiceStars')(points.correct,points.total),stars,'full round denominator and retry penalties');
  }
  let swing=create('MG10','assisted',42);
  while(!swing.done)swing=act(act(swing,'forward'),'pull');
  same(result(swing),{correct:18,total:18,details:[]});
  assert.equal(swing.bestStreak,9);
  same(act(swing,'forward'),swing,'completed state ignores input');
  same(tick(swing,.1),swing,'completed state stops animating');
  let burnt=create('MG10','standard',1);
  for(let i=0;i<2000&&!burnt.done;i++)burnt=burnt.flying?tick(burnt,.05):act(burnt,'forward');
  assert.equal(burnt.done,true);assert.equal(result(burnt).correct,0,'never pulling back still finishes');

  // MG12: hold to brighten, let go in the green
  let coal=create('MG12','standard',1);
  same([...coal.glows].sort(),[50,64,78]);
  assert.ok(coal.band<create('MG12','slow',1).band,'Slow has a wider green zone');
  coal=act(coal,'hold');assert.equal(coal.holding,true);
  const brighter=tick(coal,.1);assert.ok(brighter.glow>coal.glow);
  assert.ok(tick({...brighter,holding:false},.1).glow<brighter.glow,'it cools out of the flame');
  same(act({...coal,glow:7},'release').attempts,0,'brushing past the flame is not an attempt');
  const target=coal.glows[0];
  for(const [glow,ok] of [[target-9,true],[target+9,true],[target-9.1,false],[target+9.1,false]]){
    const next=act({...coal,glow},'release');
    assert.equal(next.index,ok?1:0);assert.equal(next.lastPulse.ok,ok);assert.equal(next.attempts,1);
  }
  const short=act({...coal,glow:target-20},'release'),long=act({...coal,glow:target+15},'release');
  assert.match(short.message,/Too soon/);assert.equal(short.lastPulse.why,'short');assert.equal(short.glow,target-20,'a coal that is still warm can go straight back');
  assert.match(long.message,/Too long/);assert.equal(long.lastPulse.why,'long');assert.equal(long.glow,0,'a fresh coal is cold');
  const over=tick({...coal,glow:99.9},.1);
  assert.equal(over.glow,0);assert.equal(over.holding,false);assert.equal(over.attempts,1);assert.equal(over.index,0);assert.equal(over.lastPulse.why,'long');
  for(let seed=0;seed<6;seed++){
    coal=create('MG12','assisted',seed);
    while(!coal.done){
      while(coal.glow<coal.glows[coal.index]-coal.band)coal=act(coal,'more');
      coal=act(coal,'release');
    }
    same(result(coal),{correct:3,total:3,details:[]});
  }
  same(coal.lit,[0,1,2]);
  assert.equal(coal.pulseSeq,3);assert.equal(coal.lastPulse.ok,true);
  const skippedCoal=act(create('MG12','assisted',1),'skip');
  same(skippedCoal.lit,[],'skipping must not light a charcoal symbol');
  assert.equal(act({...create('MG12','assisted',1),glow:100},'more').glow,100);
  const saved=G('recordPractice')(G('recordPractice')(null,'MG12',3),'MG12',1);
  assert.equal(saved.games.MG12.completed,2);assert.equal(saved.games.MG12.stars,3);
}

{
  // MG11: each lighter lights every candle when it is used well, and each one has a fault of its own.
  const make=G('practiceLighting'),take=G('practiceTakeLighter'),strike=G('practiceStrike'),trim=G('practiceTrimWick'),wick=G('practiceWick'),
    tick=G('practiceLightingTick'),result=G('practiceLightingResult'),left=G('waxLeft'),buried=G('waxBuried'),lamp=G('LAMP_FLAME'),stars=G('practiceStars');
  const all=[...G('LIGHTERS')].map(l=>l.id),levels=[...G('PRACTICE_LEVELS').MG11],kinds=list=>[...list].map(e=>e.kind);
  assert.throws(()=>make('quick',1),/Unsupported/);
  same(all,['gas','match','taper','arc','torch']);
  // Goes to a place without hurry, and works the button when it is there.
  function play(s,pick){
    const seen=[];
    for(let i=0;i<4000&&!s.done;i++){
      if(!s.tool)take(s,pick(s));
      if(s.tool==='match'&&!s.alight)strike(s,{length:1,seconds:.25});
      const at=s.candles.findIndex(c=>!c.lit&&!c.gone);if(at>=0&&s.tool!=='torch')trim(s,at);
      const fine=s.tool==='arc'||s.tool==='torch',w=at<0?null:wick(s.candles[at]);
      let goal=s.tool==='taper'&&!s.alight?lamp:!w?s:fine?w:{x:w.tipX-s.wind*.045,y:w.tipY};
      const gap=Math.hypot(goal.x-s.x,goal.y-s.y),k=Math.min(1,.1/(gap||1));
      seen.push(...kinds(tick(s,1/60,{x:s.x+(goal.x-s.x)*k,y:s.y+(goal.y-s.y)*k,fire:fine&&gap<.03})));
    }
    return seen;
  }
  for(const mode of ['standard','slow','assisted'])for(const id of all)for(const rules of [{},...levels.filter(l=>!l.lighters&&!l.once)]){
    const s=make(mode,7,rules);take(s,id);const seen=play(s,()=>id);
    assert.ok(s.done,mode+' '+id);assert.equal(seen.filter(e=>e==='lit').length,s.candles.length);
    assert.equal(stars(result(s).correct,result(s).total),3,'three stars for clean work with '+id);
  }
  for(const rules of levels){const s=make('standard',3,rules);play(s,q=>q.lighters[0]);assert.ok(s.done);if(rules.once)assert.equal(new Set(s.used).size,s.candles.length,'every candle has another lighter');}
  // One lighter is in the hand from the start when there is only one.
  assert.equal(make('slow',1,{lighters:['torch']}).tool,'torch');assert.equal(take(make('slow',1,{lighters:['torch']}),'gas'),false);
  // The stroke: quick, long and level. A poor stroke only scrapes; a wild one costs the match.
  const box=make('standard',1,{lighters:['match'],box:3});
  assert.equal(strike(box,{length:1,seconds:1.2}),'slow');assert.equal(strike(box,{length:.3,seconds:.1}),'short');assert.equal(box.box,3);
  assert.equal(strike(box,{length:1,seconds:.03}),'hard');assert.equal(strike(box,{length:1,seconds:.2,slant:1}),'crooked');assert.equal(box.box,1);
  assert.equal(strike(box,{length:1,seconds:.2}),'lit');assert.equal(strike(box,{length:1,seconds:.2}),null,'one match at a time');
  let ends=[];for(let i=0;i<700;i++)ends.push(...kinds(tick(box,1/60,{x:0,y:.3})));
  same(ends,['burnt']);assert.equal(box.alight,false);assert.equal(box.box,3,'a new box, so nobody is stuck');assert.equal(box.boxes,1);
  const patient=make('assisted',1);take(patient,'match');assert.equal(strike(patient,{length:1,seconds:.001}),'lit');
  for(let i=0;i<3000;i++)tick(patient,1/60,{x:0,y:.3});assert.equal(patient.alight,true,'without timing a match does not burn down');
  // The taper takes its flame from the lamp, and loses it in a long rush but not in a jerk.
  const taper=make('standard',1);take(taper,'taper');assert.equal(taper.alight,false);
  for(let i=0;i<90;i++)tick(taper,1/60,lamp);assert.equal(taper.alight,true);
  for(let i=0;i<20;i++)tick(taper,1/60,{x:lamp.x+.4,y:.3});assert.equal(taper.alight,true);
  for(let i=0;i<30;i++)tick(taper,1/60,{x:1.2,y:1});assert.equal(taper.alight,false);
  // The arc does not reach a wick that is deep in wax, whose rim is trimmed away; its charge runs out and comes back.
  const arc=make('standard',1);take(arc,'arc');assert.ok(buried(arc.candles[1].wax));
  const deep=wick(arc.candles[1]);ends=[];for(let i=0;i<200;i++)ends.push(...kinds(tick(arc,1/60,{...deep,fire:true})));
  same(ends,['buried','flat']);assert.equal(arc.candles[1].lit,false);assert.equal(trim(arc,1),true);assert.equal(trim(arc,1),false);assert.equal(left(arc.candles[1].wax),1);
  for(let i=0;i<60;i++)tick(arc,1/60,{x:0,y:.3});assert.ok(arc.charge>.5);
  // The torch on the wax: it runs, sets again as drips, bends the candle over, and in the end there is a new candle.
  const torch=make('standard',1);take(torch,'torch');const fat=torch.candles[1];let bent=0,wide=0;ends=[];
  for(let i=0;i<420;i++){ends.push(...kinds(tick(torch,1/60,{x:.14,y:.6,fire:!torch.ruined})));bent=Math.max(bent,fat.wax.bend);wide=Math.max(wide,...fat.wax.r);
    assert.ok(fat.wax.r.every(r=>r>0&&r<=fat.radius*1.61)&&fat.wax.top.every(Number.isFinite));}
  same(ends,['melting','melted','fresh']);assert.ok(bent>1&&wide>fat.radius*1.2);assert.equal(fat.wax.bend,0);assert.equal(left(fat.wax),1);assert.equal(torch.ruined,1);
  assert.equal(left(torch.candles[0].wax),1,'nothing behind the nozzle melts');
  assert.ok(stars(result({...torch,slips:0}).correct,result(torch).total)<3);
}

// MG14: the tower bells. A steady ringer can ring every tune at every pace.
{
  const create=G('practiceBells'),tick=G('practiceBellsTick'),pull=G('practiceBellsPull'),release=G('practiceBellsRelease'),result=G('practiceBellsResult'),stars=G('practiceStars');
  assert.throws(()=>create('bogus','slow'),/Unsupported/);assert.throws(()=>create('joyful','fast'),/Unsupported/);
  const ring=(tune,mode,skill)=>{
    let s=create(tune,mode),guard=0;const down=new Set();
    while(!s.done&&guard++<20000){
      s=tick(s,1/60);
      for(const lane of [...down])if(!s.holding){s=release(s,lane);down.delete(lane);}
      const n=s.notes.find(x=>!x.auto&&!s.marks[x.i]);
      if(n&&s.time>=n.t-1e-9&&skill(n)){s=pull(s,n.lane);if(s.holding)down.add(n.lane);}
    }
    assert.ok(s.done,tune+' '+mode+' ends');return s;
  };
  for(const [id,tune] of Object.entries(G('PRACTICE_BELL_TUNES'))){
    for(const mode of ['slow','standard','assisted']){
      const s=ring(id,mode,()=>true),r=result(s);
      assert.equal(r.correct,r.total,id+' '+mode+' can be rung perfectly');
      assert.ok(s.notes.every((n,i)=>!i||n.t>s.notes[i-1].t),'one bell at a time, in order');
      assert.ok(s.notes.every(n=>n.lane>=0&&n.lane<tune.bells&&n.midi>=50&&n.midi<=84));
      const last=s.notes[s.notes.length-1].t;
      assert.ok(last<75&&last>15,id+' '+mode+' lasts '+last.toFixed(0)+'s');
      if(tune.bells===4)assert.equal(new Set(s.notes.map(n=>n.lane)).size,4,'all four ropes are used');
      // Higher notes are never further left.
      for(const a of s.notes)for(const b of s.notes)if(a.midi<b.midi)assert.ok(a.lane<=b.lane);
    }
    if(id==='angelus')assert.equal(stars(result(ring(id,'slow',()=>false)).correct,18),1);
  }
  const angelus=create('angelus','slow');
  same([0,1,2,3].map(k=>angelus.notes.filter(n=>n.section===k).length),[3,3,3,9],'three, three, three and nine');
  // The opening notes of the hymns, as steps from the key note.
  const opening=(id,n)=>create(id,'standard').notes.slice(0,n).map(x=>x.midi-create(id,'standard').notes[0].midi);
  same(opening('faithful',10),[0,0,-5,0,2,-5,4,2,4,5]);
  same(opening('joyful',8),[0,0,1,3,3,1,0,-2]);
  same(opening('praise',9),[0,0,-1,-3,-5,0,2,4,4]);
  same(opening('silent',4),[0,2,0,-3]);
  // Judging: early and late are both allowed; a wrong rope or a wild pull is not.
  let s=create('call','standard');
  while(s.time<-.15)s=tick(s,.01);
  assert.equal(pull(s,0).last.kind,'good');assert.equal(pull(s,1).last.kind,'stray');
  const before=JSON.stringify(s);pull(s,0);tick(s,.05);assert.equal(JSON.stringify(s),before,'state is not changed in place');
  let wild=create('joyful','slow');for(let i=0;i<4000&&!wild.done;i++){wild=tick(wild,.02);if(i%6===0)for(let lane=0;lane<4;lane++)wild=pull(wild,lane);}
  assert.equal(stars(result(wild).correct,result(wild).total),1,'pulling every rope all the time earns one star');
  // A held bell let go too soon loses only the peal.
  let held=create('praise','standard');while(!held.holding&&!held.done){held=tick(held,1/60);const n=held.notes.find(x=>!held.marks[x.i]);if(held.time>=n.t)held=pull(held,n.lane);}
  held=release(held,held.holding.lane);for(let i=0;i<900&&!held.done;i++)held=tick(held,1/60);
  assert.equal(result(held).total-result(held).correct,1);
  for(let seed=0;seed<20;seed++)same([...G('practiceBellDays')(seed)].map(d=>d.ring).sort(),[false,true],'one day to ring and one to keep silent');
}
// MG15: vestment colours
{
  const days=G('PRACTICE_COLOUR_DAYS'),round=G('practiceColourRound'),answer=G('practiceColourAnswer'),colours=G('PRACTICE_VEST_COLOURS');
  same(colours.map(k=>k),['green','purple','white','red','rose']);
  const vesting=G('PRACTICE_VESTING'),make=G('practiceVestingRound'),check=G('practiceVestingPick'),score=G('practiceVestingResult');
  same(vesting.map(v=>v.id),['alb','cincture','stole','chasuble'],'GIRM 336-337');
  assert.throws(()=>make('design',1),/Unsupported/);
  for(const mode of ['easy','straight','day'])for(let seed=0;seed<25;seed++){
    const r=make(mode,seed);same(r,make(mode,seed));
    same(r.steps.slice(0,4).map(x=>x.kind),['alb','cincture','stole','chasuble']);
    assert.ok(r.rails.every(l=>l.length===8&&new Set(l.map(x=>x.id)).size===8&&l.every(x=>x.name)),'eight things hang on the rail');
    // Something right is always on the rail, and something wrong too.
    r.steps.forEach((x,i)=>{const list=r.rails[x.day].map(item=>check(r,i,item));assert.ok(list.some(a=>a.ok)&&list.some(a=>!a.ok),mode+' '+seed+' '+i);assert.ok(list.every(a=>a.say&&/^GIRM/.test(a.ref)));});
    const crooked=r.steps.filter(x=>x.way);
    same([r.steps.length,crooked.length,crooked.filter(x=>x.skew===0).length],{easy:[4,0,0],straight:[4,4,1],day:[7,5,1]}[mode]);
    assert.ok(crooked.every(x=>x.skew===0||Math.abs(x.skew)>=.45&&Math.abs(x.skew)<=1),'crooked is clearly crooked');
    if(mode==='easy')assert.equal(new Set(r.rails[0].filter(x=>x.colour).map(x=>x.colour)).size,1,'at the first level every choice of style is right');
    if(mode==='day'){assert.ok(!r.days[0].also);assert.equal(new Set(r.days.map(d=>d.colour)).size,4);}
    const full=score(r,r.steps.map(x=>({pick:1,fix:1}))),second=score(r,r.steps.map(x=>({pick:2,fix:2})));
    assert.equal(full.correct,full.total);assert.equal(second.correct*2,second.total);assert.equal(score(r,[]).correct,0);
  }
  {
    const r=make('straight',3),by=kind=>r.rails[0].find(x=>x.kind===kind);
    assert.match(check(r,0,by('chasuble')).say,/^Not yet/);assert.match(check(r,2,by('alb')).say,/already wearing an alb/);assert.match(check(r,3,by('dalmatic')).say,/Deacon/);
    const d=make('day',5),bad=d.rails[1].find(x=>!check(d,4,x).ok);assert.ok(check(d,4,bad).colour);assert.match(check(d,4,bad).say,/^Not \w+ today/);
    assert.ok(G('practiceStraight')(.1)&&!G('practiceStraight')(-.3));
    const steps=G('PRACTICE_DESIGN_STEPS'),start=G('PRACTICE_DESIGN_START');
    same(steps.map(x=>x.id),Object.keys(start));assert.ok(steps.every(x=>x.choices.length>=3&&x.choices.length<=8&&x.choices.some(([id])=>id===start[x.id])));
  }
  assert.ok(!vesting.some(v=>v.id==='dalmatic'),'the dalmatic is the Deacon\u2019s (GIRM 338)');
  for(const day of days){
    assert.ok(colours.includes(day.colour)&&/^GIRM 346/.test(day.ref)&&day.why,day.id);
    assert.ok(answer(day,day.colour).correct);assert.ok(!answer(day,day.colour==='red'?'green':'red').correct);
  }
  const by=Object.fromEntries(days.map(d=>[d.id,d.colour]));
  same([by.johnEvangelist,by.baptist,by.peterPaul,by.palm,by.allSaints],['white','white','red','red','white']);
  assert.ok(answer(days.find(d=>d.id==='gaudete'),'purple').correct,'violet is always right on Gaudete Sunday');
  for(let seed=0;seed<30;seed++){
    const list=round(seed);assert.equal(list.length,8);assert.equal(new Set(list.map(d=>d.id)).size,8);
    same([...new Set(list.map(d=>d.colour))].sort(),[...colours].sort());same(list,round(seed));
  }
  // The dates agree with the simulator's own Sunday calendar.
  const sunday=(y,m,d)=>run('liturgicalDay(new Date('+y+','+(m-1)+','+d+'))').colour;
  same([sunday(2026,11,29),sunday(2026,12,13),sunday(2026,3,15),sunday(2026,3,29),sunday(2026,5,24),sunday(2026,11,22)],
    ['advent1','gaudete','laetare','palm','pentecost','king'].map(id=>by[id]));
}
// MG16: the altar bell
{
  const create=G('practiceAltarBell'),tick=G('practiceAltarBellTick'),act=G('practiceAltarBellAct'),result=G('practiceAltarBellResult'),stars=G('practiceStars');
  assert.throws(()=>create('iv','slow',1),/Unsupported/);
  const play=(prayer,mode,when)=>{let s=create(prayer,mode,7),guard=0;while(!s.done&&guard++<9000){const b=s.beats[s.index];
    if(mode==='assisted'){s=act(s,when(b,0)?'ring':'silent');continue;}
    if(when(b,s.time)&&!s.rung[s.index])s=act(s,'ring');s=tick(s,1/30);}assert.ok(s.done);return result(s);};
  for(const prayer of ['ii','iii'])for(const mode of ['slow','standard','assisted']){
    const s=create(prayer,mode,3);
    same(s.beats.filter(b=>b.ring===true).map(b=>b.id),['epiclesis','showHost','showChalice'],'GIRM 150');
    const good=play(prayer,mode,(b,t)=>b.ring===true&&(mode==='assisted'||t>.4));same([good.correct,good.total],[9,9]);
    assert.equal(play(prayer,mode,()=>false).correct,0,'never ringing earns nothing');
    const always=play(prayer,mode,()=>true);assert.equal(stars(always.correct,always.total),1);
    assert.ok(play(prayer,mode,b=>b.ring===true||b.ring==='free').correct===9,'local customs are not marked wrong');
    // While the words are heard, the moment lasts; it ends soon after them.
    if(mode!=='assisted'){let s=create(prayer,mode,3);for(let i=0;i<900;i++)s=tick(s,1/30,true);assert.equal(s.index,0);for(let i=0;i<21;i++)s=tick(s,1/30);assert.equal(s.index,1);}
  }
  assert.equal(play('ii','standard',(b,t)=>b.ring===true&&t>2.5).correct,6,'late ringing earns two of three');
  // Every line has a recording, in the voice of the one who says it.
  const clips=JSON.parse(fs.readFileSync('audio/audio-manifest.json','utf8')).clips,lines=G('practiceBellLines')();
  assert.equal(lines.length,16);for(const [role,text] of lines)assert.ok(clips[JSON.stringify(['en',role,text])],role+': '+text);
  same(G('practiceBellVoices')({words:'One\u2026 two\u2026',reply:'Three.'}),[['P','One two','One\u2026 two\u2026'],['ppl','Three.','Three.']]);same(G('practiceBellVoices')({words:''}),[]);
}
// MG17: carrying the candle beside the cross
{
  const create=G('practiceCandleWalk'),tick=G('practiceCandleTick'),turn=G('practiceCandleTurn'),result=G('practiceCandleResult');
  for(const mode of ['slow','standard'])for(let seed=0;seed<12;seed++){
    let s=create(mode,seed),t=0;
    while(!s.done&&t<90){s=tick(s,1/60,{walk:s.me+s.speed*.22<s.cross+s.crossSpeed*.12,shield:!!s.draught});t+=1/60;}
    assert.ok(s.done&&t>14&&t<60,mode+' '+seed+' takes '+t.toFixed(0)+'s');
    assert.ok(result(s).correct>=11,mode+' '+seed+' careful walk: '+result(s).correct);assert.equal(s.outs,0);
    let rush=create(mode,seed);t=0;while(!rush.done&&t<90){rush=tick(rush,1/60,{walk:true});t+=1/60;}
    assert.ok(result(rush).correct<=4,'rushing ahead: '+result(rush).correct);assert.ok(rush.outs>=2,'an open flame goes out in a draught');
  }
  let s=create('assisted',4);same(tick(s,1,{walk:true}),s);
  while(!s.done){const w=s.turns[s.turn];s=turn(s,w==='draught'?'shield':w);}
  same([result(s).correct,result(s).total],[12,12]);
}
// Levels: each game offers more than the round it opens with, and every level can be won.
{
  const levels=G('PRACTICE_LEVELS'),turns=G('PRACTICE_TURNS'),games=G('PRACTICE_GAMES'),stars=G('practiceStars');
  // MG24 is a party game that grows harder by itself.
  same(games.map(g=>g[0]).filter(id=>!levels[id]),['MG24']);
  for(const [id,list] of Object.entries(levels)){
    assert.ok(games.some(g=>g[0]===id),id);assert.ok(list.length>=3,id+' has further levels');same(list[0],{},id+' opens as it always did');
    for(const [i,l] of list.entries())assert.ok(!i||l.note||l.timed||turns[id],id+' '+(i+1)+' says what is new');
  }
  for(const [id,list] of Object.entries(turns)){assert.ok(levels[id],id);assert.equal(new Set(list).size,list.length,id);}
  for(const id of ['MG02','MG03','MG04','MG08'])for(const key of turns[id])assert.ok(G('PRACTICE_SCENARIOS').some(s=>s.id===key),id+' '+key);
  for(const key of turns.MG14)assert.ok(G('PRACTICE_BELL_TUNES')[key],key);
  same(G('unmetFirst')([{id:'a'},{id:'b'},{id:'c'}],['a','b']).map(x=>x.id),['c','a','b']);

  // The church, the inspection, the sequence, the book and packing away.
  const entries=G('buildSearchIndex')([]),church=G('practiceChurchRound'),inspect=G('practiceInspectionRound');
  const first=church(entries,'one'),more=church(entries,'two',levels.MG01[1].count,first.map(e=>e.key));
  assert.equal(new Set(more.map(e=>e.key)).size,8);assert.ok(more.every(e=>e.clue&&e.ref));
  assert.ok(more.slice(0,3).every(e=>!first.some(f=>f.key===e.key)),'new things come first');
  const faults=new Set();
  for(let seed=0;seed<40;seed++){
    for(const rules of levels.MG06.slice(1)){
      const scenes=inspect(seed,rules);same(scenes,inspect(seed,rules));assert.equal(scenes.length,rules.scenes);
      assert.equal(scenes.filter(s=>s.fault==='ready').length,2,'two scenes have everything');
      for(const s of scenes){faults.add(s.fault);assert.equal(Number(!s.cross)+Number(!s.candles)+Number(!s.cruets),['cross','candles','cruets'].includes(s.fault)?1:0);}
    }
    assert.ok(inspect(seed).every(s=>s.cross&&s.candles&&s.cruets),'the first level keeps to its own five');
    for(const key of turns.MG04)for(const rules of levels.MG04){
      const r=G('practiceSequenceRound')(key,seed,rules);same(r,G('practiceSequenceRound')(key,seed,rules));
    }
    for(const [i,rules] of levels.MG05.entries())for(const role of turns.MG05){
      const targets=G('practiceBookRound')(role,seed,rules.ribbons).targets;assert.equal(targets.length,rules.ribbons||4,role+' '+(i+1));
      assert.ok(targets.length<=G('PRACTICE_RIBBON_COLOURS').length,'a ribbon for every place');
    }
    for(const rules of levels.MG08)for(const key of turns.MG08){
      const jobs=G('practicePackAwayRound')(key,seed,rules.jobs);assert.equal(new Set(jobs.map(j=>j.id)).size,jobs.length);
      assert.ok(jobs.length>=10&&jobs.length<=(rules.jobs||10),key+' '+jobs.length);
    }
  }
  for(const f of ['cross','candles','cruets'])assert.ok(faults.has(f),f+' comes up');

  // Vestments: Red and White as in GIRM 346, and the new days are really new.
  const days=G('PRACTICE_COLOUR_DAYS'),later=G('PRACTICE_COLOUR_MORE'),of=c=>later.filter(d=>d.colour===c).map(d=>d.id);
  same(of('red'),['mark','lawrence','holyCross','stephen','innocents']);
  same(of('white'),['paul','chair','joseph','annunciation','transfiguration','archangels','immaculate']);
  for(const d of later)assert.equal(d.ref,d.colour==='red'?'GIRM 346b':'GIRM 346a',d.id);
  assert.equal(new Set([...days,...later].map(d=>d.id)).size,days.length+later.length);
  const seen=G('practiceColourRound')(5).map(d=>d.id),next=G('practiceColourRound')(6,10,{more:true,met:seen});
  assert.equal(next.length,10);assert.ok(next.every(d=>!seen.includes(d.id)),'ten days not met yet');

  // Errands: one or two things in the way of each, and always a way round them.
  const best=G('practiceRouteBest'),route=G('practiceRouteCheck');
  for(let seed=0;seed<12;seed++)for(const {count,blocks} of levels.MG07.slice(1)){
    const list=G('practiceRouteRound')(seed,count,{blocks});assert.equal(new Set(list.map(e=>e.id)).size,count);
    for(const e of list){assert.equal([e.extra,e.also].filter(Boolean).length,blocks,e.id);assert.notEqual(e.extra,e.also);const way=best(e);assert.ok(way&&route(e,way).ok,e.id+' has a way');}
  }

  // Sound desk: the moments stay in order, and microphones squeal only while live.
  for(let seed=0;seed<30;seed++)for(const [i,rules] of levels.MG09.entries()){
    const list=G('practiceDeskRound')(seed,rules.count),all=G('PRACTICE_DESK_MOMENTS').map(m=>m.id),at=list.map(m=>all.indexOf(m.id));
    assert.equal(list.length,rules.count||8);assert.ok(at.every((n,k)=>!k||n>at[k-1]),'in the order of Mass');
    const squeals=list.filter(m=>m.squeal);assert.equal(squeals.length,i===2?2:1);assert.ok(squeals.every(m=>m.live.length));
  }

  // The vestments: every level can be done, and the later ones bring days that have not come yet.
  const vest=G('practiceVestingRound'),wear=G('practiceVestingPick');
  for(let seed=0;seed<20;seed++){
    let met=[];
    for(const rules of levels.MG15){
      const options={days:rules.days,more:rules.more,met},r=vest(rules.mode||'easy',seed,options),count=rules.mode==='day'?rules.days||4:0;same(r,vest(rules.mode||'easy',seed,options));
      assert.equal(r.days.length,count);assert.equal(new Set(r.days.map(d=>d.id)).size,count);assert.equal(r.steps.length,4+Math.max(0,count-1));
      assert.ok(r.steps.every((x,i)=>r.rails[x.day].some(item=>wear(r,i,item).ok)),'something right hangs there');
      if(count===6)assert.ok(r.days.filter(d=>met.includes(d.id)).length<=1,'new days come first');
      met=[...met,...r.days.map(d=>d.id)];
    }
  }

  // At the altar: every level names a part that there is.
  for(const rules of levels.MG13.slice(1))assert.ok(G('practiceAltarRound')(rules.part).steps.length,rules.part);

  // Thurible and coals: a player who is up to .07 seconds off still wins every level.
  const hands=G('practiceHandsOn'),act=G('practiceHandsOnAction'),tick=G('practiceHandsOnTick'),scored=G('practiceHandsOnResult');
  for(const mode of ['slow','standard'])for(let seed=0;seed<10;seed++){
    for(const rules of levels.MG10){
      let s=hands('MG10',mode,seed,rules),steps=0;const late=[-.07,0,.07],quick=(rules.pace||1)/G('PRACTICE_SWING').time[mode];
      while(!s.done&&steps++<9000){
        if(!s.flying){s=act(s,'forward');continue;}
        s=tick(s,1/120);if(s.flying&&s.phase>=1+late[s.index%3]*quick)s=act(s,'pull');
      }
      const r=scored(s);assert.ok(s.done,'MG10');assert.equal(stars(r.correct,r.total),3,mode+' pace '+rules.pace+': '+r.correct+'/'+r.total);
    }
    for(const rules of levels.MG12){
      let s=hands('MG12',mode,seed,rules),steps=0,tries=0;const late=[-.07,0,.07];
      assert.equal(s.glows.length,rules.coals||3);assert.ok(s.glows.every(g=>g-s.band>8&&g+s.band<98),'the whole green zone can be reached');
      while(!s.done&&steps++<9000){
        if(!s.holding)s=act(s,'hold');
        s=tick(s,1/120);const speed=(mode==='slow'?18:30)*(rules.pace||1);
        if(s.holding&&s.glow>=s.glows[s.index]+late[s.index%3]*speed){s=act(s,'release');tries++;}
      }
      const r=scored(s);assert.equal(r.correct,r.total,mode+' coals '+rules.coals);assert.equal(tries,rules.coals||3,'at the first try');
    }
  }

  // Tower bells, altar bell and the candle beside the cross.
  const bells=G('practiceBells');
  for(const tune of turns.MG14)for(const {quick} of levels.MG14){
    const n=bells(tune,'standard',quick).notes;assert.ok(n.every((x,i)=>!i||x.t-n[i-1].t>.2),tune+' '+quick+' leaves time for each rope');
  }
  for(const prayer of turns.MG16)for(const {quick} of levels.MG16)for(const mode of ['slow','standard']){
    let s=G('practiceAltarBell')(prayer,mode,7,quick),guard=0;
    while(!s.done&&guard++<9000){const b=s.beats[s.index];if(b.ring===true&&s.time>1&&!s.rung[s.index])s=G('practiceAltarBellAct')(s,'ring');s=G('practiceAltarBellTick')(s,1/30);}
    const r=G('practiceAltarBellResult')(s);assert.equal(stars(r.correct,r.total),3,'a second is time enough: '+prayer+' '+mode+' '+quick+' '+r.correct+'/'+r.total);
  }
  for(const mode of ['slow','standard'])for(let seed=0;seed<8;seed++)for(const rules of levels.MG17){
    let s=G('practiceCandleWalk')(mode,seed,rules),t=0;assert.equal(s.draughts.length,rules.draughts||3);
    while(!s.done&&t<90){s=G('practiceCandleTick')(s,1/60,{walk:s.me+s.speed*.12<s.cross+s.crossSpeed*.12,shield:!!s.draught});t+=1/60;}
    const r=G('practiceCandleResult')(s);assert.ok(s.done&&!s.outs&&r.correct>=10,mode+' '+seed+' '+rules.draughts+': '+r.correct+'/'+r.total);
    let a=G('practiceCandleWalk')('assisted',seed,rules);while(!a.done){const w=a.turns[a.turn];a=G('practiceCandleTurn')(a,w==='draught'?'shield':w);}
    const ar=G('practiceCandleResult')(a);assert.equal(ar.correct,ar.total,'without a clock');
  }

  // Watch the Priest: more signs, never while he prays, and six tenths of a second to react is enough.
  const watch=G('practiceWatch');
  for(const mode of ['slow','standard'])for(let seed=0;seed<12;seed++)for(const rules of levels.MG20){
    let s=watch(mode,seed,null,rules),t=0,since=0;
    const own=s.beats.filter(b=>b.sign);assert.equal(own.length,Math.min(8,(mode==='standard'?7:6)+(rules.signs||0)),mode+' '+rules.signs);
    assert.ok(own.every(b=>!b.quiet));
    while(!s.done&&t++<60000){
      if(s.phase==='answer')s=G('practiceWatchAct')(s,'need:'+s.beats[s.index].sign.need);
      else if(s.phase==='message')s=G('practiceWatchAct')(s,'errand:'+s.beats[s.index].message.to);
      else if(s.phase!=='watch')s=G('practiceWatchAct')(s,'resume');
      else if(s.signal&&(since+=1/30)>.6)s=G('practiceWatchAct')(s,'notice');
      if(!s.signal)since=0;
      s=G('practiceWatchTick')(s,1/30);
    }
    const r=G('practiceWatchResult')(s);assert.ok(s.done);assert.equal(r.correct,r.total,mode+' '+seed+' '+rules.signs);
  }

  // Jesse tree, palm cross, quiz and dressing.
  for(let seed=0;seed<30;seed++)for(const rules of levels.MG19){
    const list=G('practiceTreeRound')(seed,rules.count,{choices:rules.choices});assert.equal(new Set(list.map(s=>s.id)).size,rules.count||6);
    for(const s of list){assert.equal(new Set(s.choices).size,rules.choices||3);assert.ok(s.choices.includes(s.id));}
  }
  const place=G('practicePalmPlace'),palm=G('PRACTICE_PALM');
  const size={...palm.best},strict=levels.MG21[2].strict;
  for(const key of ['left','right','head','height'])for(const off of [.95,1,1.05])assert.equal(place(key,G('practicePalmBest')(key,size)*off,size,strict).points,2,key+' within a twentieth');
  assert.ok(place('left',3.5*1.08,size).points===2&&place('left',3.5*1.08,size,strict).points<2,'the last level asks for more care');
  assert.ok(levels.MG23.slice(1).every(l=>l.seconds>=12&&l.seconds<30));
  for(let seed=0;seed<40;seed++)for(const rules of levels.MG25.slice(1)){
    const list=G('practiceDressRound')(seed,rules);same(list,G('practiceDressRound')(seed,rules));
    assert.equal(list.length,rules.servers||4);assert.equal(new Set(list.map(s=>s.name)).size,list.length);
    assert.ok(list.every(s=>s.faults.length),'nobody is ready yet');assert.ok(list[list.length-1].faults.includes('alb'));
  }
}
// MG22: the run to church
{
  const create=G('practiceRun'),tick=G('practiceRunTick'),act=G('practiceRunAct'),result=G('practiceRunResult'),R=G('PRACTICE_RUN'),stars=G('practiceStars');
  const is=(row,lane,kind)=>row.things.some(t=>t.lane===lane&&R.things[t.id].kind===kind),tall=(row,lane)=>is(row,lane,'tall'),low=(row,lane)=>is(row,lane,'low');
  // A player who looks at the next row only, and stops caring after `until` rows.
  function play(lvl,seed,{until=99,lessons=false,fps=60}={}){
    let s=create(lvl,seed,lessons),t=0,top=0;const events=[];
    while(!s.done&&t<200){
      const row=s.rows[s.next];
      if(row&&s.next<until){
        const seconds=(row.at-s.me)/Math.max(4,s.speed);
        if(tall(row,s.lane)&&seconds<.95){
          const want=[-1,0,1].filter(l=>!tall(row,l)).sort((a,b)=>Math.abs(a-s.lane)-Math.abs(b-s.lane))[0];
          s=act(s,want<s.lane?'left':'right');
        }else if(low(row,s.lane)&&s.air<0&&seconds<R.air/2)s=act(s,'jump');
      }
      s=tick(s,1/fps);t+=1/fps;top=Math.max(top,s.speed);events.push(...s.events.map(e=>e.type));
    }
    return {s,t,top,events};
  }
  let last=99;
  for(let lvl=1;lvl<=R.levels;lvl++){
    let longest=0;
    for(let seed=0;seed<25;seed++){
      const {s,t,top}=play(lvl,seed,{fps:seed%2?60:25}),r=result(s);
      assert.ok(s.done&&!s.crash,'level '+lvl+' seed '+seed+' can be run to the end');
      assert.equal(r.correct,r.total);same(r.details,[]);assert.ok(s.got.length>10,'coins on the way');
      assert.ok(s.left>3,'the clock allows for the whole way: '+s.left.toFixed(1));assert.ok(top>s.base*1.45,'quicker towards the end');
      longest=Math.max(longest,t);
      for(const [i,row] of s.rows.entries()){
        assert.ok([-1,0,1].some(l=>!tall(row,l)),'never a wall');assert.equal(new Set(row.things.map(x=>x.lane)).size,row.things.length);
        for(const x of row.things){const d=R.things[x.id];if(d.far)assert.ok(!s.rows.slice(Math.max(0,i-d.far+1),i).some(q=>q.things.some(z=>z.id===x.id)),x.id+' is not seen twice at once');}
      }
    }
    assert.ok(longest<last&&longest<60,'each round is over sooner: '+longest.toFixed(0)+'s');last=longest;
  }
  // Running into something ends the run at once, whatever it is, and the round stays as quick as it was.
  for(let seed=0;seed<30;seed++){
    const {s,events}=play(2,seed,{until:5}),r=result(s);
    assert.ok(s.crash&&s.done&&s.next>=5&&s.next<28);assert.equal(events.filter(e=>e==='crash').length,1);
    assert.ok(r.correct<r.total&&r.correct===s.next);assert.match(r.details[0].text,R.things[s.crash.thing.id].kind==='low'?/jump/:/go round/);
    same(tick(s,1/60),s);
  }
  // Nothing ever makes the runner wait: without a crash the way gets shorter with every step, also in the first round.
  {let s=create(1,3,true),before=-1;while(!s.done){s=tick(s,1/60);if(!s.crash)assert.ok(s.me>before);before=s.me;}assert.ok(s.crash&&s.next===0);
    assert.equal(R.things[create(1,3,true).rows[0].things[0].id].kind,'tall');assert.equal(create(1,3,true).rows[1].things.length,3);}
  // Swerving into the side of something already beside the runner is only a brush.
  {
    let s=create(1,1);s={...s,rows:[{at:40,things:[{lane:1,id:'taxi'}]}],coins:[]};let brushed=0;
    while(!s.done){if(s.me>39&&s.lane===0&&!brushed)s=act(s,'right');s=tick(s,1/60);brushed+=s.events.filter(e=>e.type==='brush').length;}
    assert.equal(brushed,1);assert.equal(s.crash,null);assert.equal(s.lane,0);
  }
  assert.throws(()=>create(0,1),/Unsupported/);assert.throws(()=>create(9,1),/Unsupported/);
}
// MG07: every errand can be walked, and the drawn way is really checked
{
  const errands=G('PRACTICE_ERRANDS'),extras=G('PRACTICE_FLOOR_EXTRAS'),check=G('practiceRouteCheck'),best=G('practiceRouteBest');
  let blockedStraight=0;
  for(const e of errands)for(const key of e.extras){
    const errand={...e,extra:extras[key]||null},way=best(errand);
    assert.ok(way,e.id+' '+key+' has a way');
    const r=check(errand,way);assert.ok(r.ok,e.id+' '+key+': '+JSON.stringify(r));
    assert.ok(way.length<=12);
    if(!check(errand,[e.from,e.to]).ok)blockedStraight++;
    if(key)assert.ok(best({...e,extra:null}),'and one without the obstacle');
  }
  assert.ok(blockedStraight>=10,'most errands cannot be done in a straight line');
  const gifts={...errands.find(e=>e.id==='gifts'),extra:extras.centre};
  assert.equal(check(gifts,[gifts.from,[680,280],[500,300],[500,740],gifts.to]).hit.id,'queue');
  assert.ok(/bench/.test(check(gifts,[gifts.from,[700,400],gifts.to]).hit.name));
  assert.equal(check(gifts,[gifts.from,[680,280],[500,300]]).reason,'short');assert.equal(check(gifts,[[100,800]]).reason,'start');
  for(let seed=0;seed<20;seed++){const list=G('practiceRouteRound')(seed);assert.equal(new Set(list.map(e=>e.id)).size,6);}
  const list=G('practiceRouteRound')(1);
  same([G('practiceRouteResult')(list,[1,1,1,1,1,1]).correct,G('practiceRouteResult')(list,[1,2,0,1,1,1]).correct],[12,9]);
}
// Sources stay out of the game's sentences unless they are switched on
{
  const plain=G('withoutSources');
  for(const [text,want] of [
    ['Omitted (Lent; GIRM 53).','Omitted (Lent).'],['Put everything away (GIRM 105).','Put everything away.'],
    ['No Creed (Roman Missal, Holy Thursday, n. 13).','No Creed.'],['Omitted (already commemorated in the entrance rites; Missal n. 17)','Omitted (already commemorated in the entrance rites)'],
    ['Violet (black or, where permitted, white are also allowed: OCF 39)','Violet (black or, where permitted, white are also allowed)'],
    ['A star (Matthew 2:9)','A star (Matthew 2:9)'],['Place the Roman Missal (on the left)','Place the Roman Missal (on the left)'],
    ['Alb (or cassock and surplice)','Alb (or cassock and surplice)']])assert.equal(plain(text),want);
}
// MG09: the sound desk
{
  const round=G('practiceDeskRound'),answer=G('practiceDeskAnswer'),moments=G('PRACTICE_DESK_MOMENTS');
  for(let seed=0;seed<30;seed++){
    const list=round(seed);assert.equal(list.length,8);assert.ok(list.some(m=>m.id==='silence'));
    assert.equal(list.filter(m=>m.squeal).length,1);
    const order=list.map(m=>moments.findIndex(x=>x.id===m.id));same(order,[...order].sort((a,b)=>a-b),'in the order of Mass');
    for(const m of list){
      const right=answer(m,m.live,m.slide);assert.equal(right.correct,right.total);assert.equal(right.say,'');
      if(m.slide){assert.equal(m.slides.length,3);assert.ok(m.slides.includes(m.slide));assert.equal(answer(m,m.live,'').correct,1);}
      const all=answer(m,['priest','ambo','music'],m.slide);assert.ok(!all.faders&&all.say);
    }
  }
  assert.match(answer(moments.find(m=>m.id==='reading'),[],'').say,/lector/);
  assert.match(answer(moments.find(m=>m.id==='silence'),['music'],'').say,/silent/);
}
// MG18: the nativity scene
{
  const figures=G('PRACTICE_CRIB_FIGURES'),places=G('PRACTICE_CRIB_PLACES'),round=G('practiceCribRound'),answer=G('practiceCribAnswer'),gifts=G('practiceCribGifts');
  for(const f of figures)assert.ok(f.clue&&f.why&&f.ref&&f.places.every(p=>places[p]),f.id);
  same(figures.filter(f=>f.places.includes('later')).map(f=>f.id),['jesus','kings'],'the Child waits for Christmas and the Wise Men for the Epiphany');
  const orders=new Set();
  for(let seed=0;seed<40;seed++){
    const list=round(seed);same(list,round(seed));orders.add(list.map(f=>f.id).join());
    assert.equal(list[0].id,'manger');same(list.map(f=>f.id).sort(),figures.map(f=>f.id).sort());
    const waits=list.map((f,i)=>f.places[0]==='later'?i:-1).filter(i=>i>=0);assert.ok(waits[0]>=2&&waits[1]-waits[0]>1);
    for(const f of list){
      for(const p of f.places)same([answer(f,p).correct,answer(f,p).goal],[true,p]);
      const wrong=Object.keys(places).find(p=>!f.places.includes(p));same([answer(f,wrong).correct,answer(f,wrong).goal],[false,f.places[0]]);
    }
    same(gifts(seed).map(g=>g.id).sort(),['gold','incense','myrrh']);
  }
  assert.ok(orders.size>20);
  assert.ok(answer(figures.find(f=>f.id==='angel'),'above').correct,'an angel may also hang above the stable');
  assert.match(answer(figures.find(f=>f.id==='jesus'),'middle').text,/^The Child Jesus: kept for later/);
}
// MG19: the Christmas tree
{
  const signs=G('PRACTICE_TREE_SIGNS'),round=G('practiceTreeRound'),parts=G('practiceTreeParts'),hang=G('practiceTreeHang'),free=G('practiceTreeFree'),result=G('practiceTreeResult'),stars=G('practiceStars');
  assert.equal(new Set(signs.map(s=>s.id)).size,signs.length);
  for(const s of signs)assert.ok(s.asks&&s.why&&/\d/.test(s.ref)&&!s.asks.toLowerCase().includes(s.name.toLowerCase()),s.id+' does not give itself away');
  for(let seed=0;seed<40;seed++){
    const list=round(seed);same(list,round(seed));assert.equal(new Set(list.map(s=>s.id)).size,6);
    const order=list.map(s=>signs.findIndex(x=>x.id===s.id));same(order,[...order].sort((a,b)=>a-b),'in the order of the Bible');
    for(const s of list){assert.equal(new Set(s.choices).size,3);assert.ok(s.choices.includes(s.id));}
  }
  // Every part counts once, whichever way the tree has been turned.
  same(parts([]),{done:0,total:12});
  const all=[];for(const h of [.1,.45,.8])for(let i=0;i<4;i++)all.push({a:i*Math.PI/2,h});
  assert.equal(parts(all).done,12);assert.equal(parts(all.map(p=>({...p,a:p.a-40*Math.PI}))).done,12);
  assert.equal(parts([{a:.1,h:.1},{a:-.1,h:.2},{a:2*Math.PI,h:.05}]).done,1);
  // Things never touch each other, however often the same branch is tapped: measured straight through the air,
  // from the points where they hang (signs hang a little further out).
  const tree=G('PRACTICE_TREE'),{sizes}=tree,out=p=>tree.radius(p.h)+(p.size===sizes.sign?.15:.05);
  const apart=(p,q)=>Math.hypot(Math.sin(p.a)*out(p)-Math.sin(q.a)*out(q),Math.cos(p.a)*out(p)-Math.cos(q.a)*out(q),(p.h-q.h)*tree.rise);
  const clear=(hung,p)=>hung.every(q=>apart(p,q)>=p.size+q.size-1e-9);
  const pretty=['red','straw','gold','bow','blue','bell'].map(id=>sizes[id]);
  for(const h of [.03,.4,.86])for(const kinds of [pretty,[sizes.red],[sizes.bow]]){
    const hung=[];
    for(let i=0;i<66;i++){
      const p=hang(hung,{a:0,h},i<6?sizes.sign:kinds[i%kinds.length]);
      if(!p){assert.ok(i>=46,'room for forty decorations, not only '+(i-6));break;}
      assert.ok(clear(hung,p),'number '+(i+1)+' at height '+h);hung.push(p);
    }
  }
  // A tree with no room left says so.
  const packed=[];for(let h=0;h<=.9;h+=.03)for(let i=0;i<80;i++)packed.push({a:i*Math.PI/40,h,size:sizes.red});
  assert.equal(hang(packed,{a:0,h:.4},sizes.red),null);
  same(hang([],{a:1,h:2},sizes.red),{a:1,h:tree.high,size:sizes.red});
  // Pressing the button while the tree turns decorates all of it, whatever is chosen.
  for(const kinds of [pretty,...pretty.map(x=>[x])]){
    const auto=[];for(let i=0;i<32;i++){const size=kinds[i%kinds.length],p=hang(auto,free(auto,i*.45,size),size);if(p){assert.ok(clear(auto,p));auto.push(p);}}
    assert.equal(parts(auto).done,12,'all round with '+kinds);
  }
  const right=round(1).map(s=>({...s,correct:true})),wrong=right.map(s=>({...s,correct:false}));
  same([result({signs:right,hung:all,gift:{correct:true}}).correct,result({signs:right,hung:all,gift:{correct:true}}).total],[10,10]);
  assert.equal(stars(result({signs:right,hung:all.slice(0,5),gift:{correct:true}}).correct,10),2);
  assert.equal(result({signs:wrong,hung:[],gift:{correct:false}}).correct,0);
  same([result({hung:all,gift:{correct:true}}).correct,result({hung:all,gift:{correct:true}}).total],[4,4],'decorating freely');
  assert.match(result({hung:all.slice(0,5)}).details[0].text,/5 of its 12 parts/);
}

// MG20: Watch the Priest
{
  const create=G('practiceWatch'),tick=G('practiceWatchTick'),act=G('practiceWatchAct'),result=G('practiceWatchResult'),stars=G('practiceStars');
  const signs=G('PRACTICE_WATCH_SIGNS'),needs=G('PRACTICE_WATCH_NEEDS'),beats=G('PRACTICE_WATCH_BEATS'),gestures=G('PRACTICE_WATCH_GESTURES'),places=G('PRACTICE_WATCH_PLACES');
  assert.throws(()=>create('fast',1),/Unsupported/);
  for(const s of signs)assert.ok(needs[s.need]&&/look|eyes went to you/.test(s.text),s.id+' starts with a look at the player');
  for(const b of beats)assert.ok(gestures[b.gesture],b.id);
  // No sign is possible while he prays, above all in the Eucharistic Prayer.
  for(const id of ['collect','eucharistic','blessing'])same(beats.find(b=>b.id===id).needs,[],id);
  for(let seed=0;seed<60;seed++)for(const mode of ['slow','standard','assisted']){
    const s=create(mode,seed),own=s.beats.filter(b=>b.sign);
    assert.equal(own.length,mode==='standard'?7:6);same([...new Set(own.map(b=>b.sign.need))].sort(),['book','come','light','sound']);
    for(const b of s.beats){
      if(b.quiet)assert.ok(!b.sign&&!b.distraction,b.id+' stays free of signs and distractions');
      assert.ok(b.dur>b.gestureAt+3);
      if(!b.sign)continue;
      assert.ok(beats.find(x=>x.id===b.id).needs.includes(b.sign.need));
      assert.ok(Math.abs(b.signAt-b.gestureAt)>=3.6,'a sign is clear of the gesture beside it');
      assert.equal(!!b.message,b.sign.need==='come');
      if(b.message){assert.equal(new Set(b.message.options).size,3);assert.ok(b.message.options.includes(b.message.to)&&b.message.options.every(o=>places[o]));}
      assert.ok(!(b.sign.need==='book'&&b.gesture==='page'),'he cannot turn the page of a missing book');
    }
    if(mode==='assisted'){assert.equal(s.turns.filter(t=>t.sign).length,6);assert.ok(s.turns.some(t=>!t.sign&&s.beats[t.beat].id==='eucharistic'));}
  }
  same(create('slow',3),create('slow',3));
  // A new round is unlike the one before: other needs at other moments.
  for(const mode of ['slow','standard','assisted']){
    let before=null;
    for(let i=0;i<30;i++){
      const {plan}=create(mode,'again'+i,before);
      if(before)assert.ok(beats.filter(b=>b.needs.length&&plan[b.id]===before[b.id]).length<=1,mode+': at most one moment is as it was');
      before=plan;
    }
  }
  // The bar counts down evenly through a moment, and keeps the same pace when a sign begins.
  {
    const left=G('practiceWatchLeft');let s=create('slow',4),last=1,index=0,rate=0,signs=0;
    for(let i=0;i<9000&&!s.done;i++){
      const was=s;s=tick(s,1/30);
      if(s.phase!=='watch'){s=act(s,'resume');last=left(s);continue;}
      if(s.index!==index||s.done){index=s.index;last=left(s);rate=0;continue;}
      const step=last-left(s);assert.ok(step>0);if(rate)assert.ok(Math.abs(step-rate)<1e-9,'even');rate=step;last=left(s);
      if(s.signal&&!was.signal)signs++;
    }
    assert.ok(s.done&&signs===6);
    // A moment that could have had a sign is as long as one that has.
    const spread=has=>{const d=[];for(let i=0;i<60;i++)for(const b of create('slow',i).beats)if(b.needs.length&&!b.lead&&!!b.sign===has)d.push(b.dur);return d.reduce((x,y)=>x+y)/d.length;};
    assert.ok(Math.abs(spread(true)-spread(false))<1);
  }
  // player(state) returns an action or nothing.
  const play=(mode,player,seed=4)=>{let s=create(mode,seed),guard=0;while(!s.done&&guard++<60000){const a=player(s);if(a)s=act(s,a);s=tick(s,1/30);}assert.ok(s.done,mode+' ends');return s;};
  const reply=s=>s.phase==='answer'?'need:'+s.beats[s.index].sign.need:s.phase==='message'?'errand:'+s.beats[s.index].message.to:s.phase!=='watch'?'resume':'';
  const good=s=>reply(s)||(s.mode==='assisted'?s.turns[s.turn].sign?'notice':'part':s.signal?'notice':'');
  for(const mode of ['slow','standard','assisted'])for(let seed=0;seed<4;seed++){
    const r=result(play(mode,good,seed));assert.equal(r.correct,r.total);assert.ok(r.details.every(d=>d.correct&&/first time/.test(d.text)));
  }
  const late=play('slow',s=>reply(s)||(s.signal?.stage===2?'notice':'')),rl=result(late);
  assert.equal(rl.correct,12,'seen at the second sign: two points of three');assert.match(rl.details[0].text,/second time/);
  const asleep=play('slow',reply);
  same([result(asleep).correct,asleep.marks.every(m=>m.missed),stars(result(asleep).correct,result(asleep).total)],[0,true,1]);
  // Tapping all the time is not a way to three stars.
  const mash=play('standard',s=>reply(s)||'notice');assert.ok(mash.falses.length>5&&stars(result(mash).correct,result(mash).total)<3);
  // A quick second tap costs nothing, and does not answer the next question.
  let s=create('slow',4);s=act(s,'notice');assert.equal(s.falses.length,1);assert.equal(act(s,'notice'),s);
  while(!s.signal)s=tick(s,1/30);
  s=act(s,'notice');assert.equal(s.phase,'answer');assert.equal(act(s,'notice'),s);assert.equal(act(s,'resume'),s);assert.equal(tick(s,1),s,'the Mass waits for the answer');
  // Looking away: he may give a sign meanwhile, and it cannot be answered before looking back.
  s=create('slow',4);while(!s.done&&!s.distraction){s=tick(s,1/30);if(s.phase!=='watch')s=act(s,'resume');}
  // A prayer begins: the distraction ends and the player looks back.
  for(const extra of [{away:2},{distraction:{kind:'bird',left:4}}]){
    const c=create('slow',4),i=c.beats.findIndex(b=>b.id==='collect')-1;
    const next=tick({...c,index:i,time:c.beats[i].dur-.01,...extra},1/30);
    same([next.index,next.away,next.distraction],[i+1,0,null]);
  }
  s=act(s,'look');assert.ok(s.away>0&&s.looks===1&&!s.distraction);assert.equal(act(s,'notice'),s);assert.equal(act(s,'back').away,0);
}

// MG21: Fold a palm cross
{
  const steps=G('PRACTICE_PALM_STEPS'),palm=G('PRACTICE_PALM'),shape=G('practicePalmShape'),long=G('practicePalmLength'),place=G('practicePalmPlace'),best=G('practicePalmBest'),result=G('practicePalmResult'),stars=G('practiceStars');
  // The order in which such a cross is really folded.
  same(steps.map(s=>s.id),['split','top','corner','wrap','flip','arm1','arm2','up','tuck','over','tuck2','tight']);
  assert.equal(palm.half,5,'2\u00BD times round');
  for(const s of steps.filter(s=>s.choice))for(let seed=0;seed<20;seed++){
    const list=G('practicePalmChoices')(s.id,seed);assert.equal(new Set(list).size,3);assert.ok(list.includes(s.id));
  }
  for(const size of [palm.best,{height:7.5,head:1.9,right:1.8,left:5},{height:14,head:4.8,right:5,left:1.8}]){
    const length=long(size),fine=size===palm.best?100:12,motion={wrap:0,loose:1,back:0};
    // The middle line of the strip at even distances.
    const line=()=>{
      const s=shape(size,motion,3),mid=[];for(let i=1;i<s.points.length;i+=3)mid.push([s.where[i][1],s.points[i]]);
      let j=1;return Array.from({length:Math.floor(length*4)},(_,k)=>{const at=k/4;while(mid[j][0]<at)j++;const [a,p]=mid[j-1],[b,q]=mid[j],t=b>a?(at-a)/(b-a):0;return p.map((v,i)=>v+(q[i]-v)*t);});
    };
    const gap=(p,q)=>Math.hypot(...p.map((v,i)=>v-q[i]));let before=line();
    const play=(key,to,back)=>{for(let i=0;i<=fine;i++){
      motion[key]=key==='loose'?1-i/fine:i/fine*to;
      if(back)motion.back=Math.sin(Math.PI*i/fine);
      const now=line();
      // Nothing near the cross jumps. The far end, off the screen, may be quick.
      if(fine===100)now.forEach((p,i)=>{if(Math.abs(p[0])<5&&Math.abs(before[i][0])<5&&p[1]>-1&&p[1]<16&&key!=='wrap'&&key!=='top'&&key!=='corner'&&key!=='arm1')assert.ok(gap(p,before[i])<1.7,key+' moves smoothly');});
      if(i===0)assert.ok(now.every((p,j)=>gap(p,before[j])<.02),key+' starts where the last step ended');
      for(let j=1;j<now.length;j++)assert.ok(gap(now[j],now[j-1])<.27,key+': the leaf never stretches');
      before=now;
    }motion.back=0;};
    for(const [key,to,back] of [['top',1],['corner',1],['wrap',5],['arm1',1],['arm2',1],['up',1],['tuck',1,true],['over',1],['tuck2',1,true],['loose',1]])play(key,to,back);
    // The finished cross has the sizes that were chosen, and its end lies just above the foot.
    const all=shape(size,motion).points,reach=(i,f)=>f(...all.map(p=>p[i]));
    assert.ok(Math.abs(reach(1,Math.max)-size.height)<.1&&Math.abs(reach(1,Math.min))<.01);
    assert.ok(Math.abs(reach(0,Math.max)-size.left)<.1&&Math.abs(reach(0,Math.min)+size.right)<.1);
    const end=all[all.length-1];assert.ok(Math.abs(end[1]-.7)<.1);
    // The end is held: it passes in front of the upright and behind every loop round the middle.
    const inside=before.filter(p=>Math.abs(p[1]-(size.height-size.head))<.2&&Math.abs(p[0])<.05).map(p=>p[2]);
    assert.ok(inside.some(z=>z<-.015&&z>-.05)&&inside.some(z=>z<-.09));
  }
  // The mark never starts in the right place, and always inside its range.
  for(let seed=0;seed<80;seed++)for(const key of ['height','head','right','left']){
    const size={height:9+seed%5,head:2.8,right:2+seed%3,left:3},from=G('practicePalmStart')(key,size,seed),[low,high]=palm.range[key];
    assert.ok(from>=low&&from<=high,key);assert.ok(place(key,from,size).points<2,key+' has to be moved');
    assert.equal(place(key,Math.max(low,Math.min(high,best(key,size))),size).points,2,key);
  }
  const size={...palm.best},perfect=['height','head','right','left'].map(k=>place(k,best(k,size),size));
  assert.equal(stars(result(perfect).correct,result(perfect).total),3);
  assert.match(place('left',5,size).text,/much longer/);assert.match(place('left',3,size).said,/little shorter/);
  assert.equal(G('PRACTICE_PALM_WHY').options.filter(o=>o.right).length,1);
}

// MG23: Did you know?
{
  const bank=G('PRACTICE_TRIVIA'),topics=G('PRACTICE_TRIVIA_TOPICS'),create=G('practiceTriviaRound'),turns=G('practiceTriviaTurns'),seenList=G('practiceTriviaSeen'),result=G('practiceTriviaResult');
  assert.equal(new Set(bank.map(q=>q.id)).size,bank.length);
  assert.equal(new Set(bank.map(q=>q.q)).size,bank.length);
  for(const q of bank){
    assert.ok(topics[q.topic]&&q.ref&&q.fact&&/\?$/.test(q.q),q.id+' is a question with a topic, a fact and a source');
    assert.equal(new Set([q.a,...q.no]).size,4,q.id+' has four different answers');
    assert.ok(q.q.length<=100&&q.fact.length<=135&&[q.a,...q.no].every(a=>a.length<=34),q.id+' fits on a phone');
  }
  for(let players=1;players<=6;players++){
    const n=turns(players),round=create('a',players);
    assert.equal(round.length,players*n);
    assert.equal(new Set(round.map(q=>q.id)).size,round.length,'no question twice in a round');
    round.forEach((q,i)=>{
      same([q.player,q.turn],[i%players,Math.floor(i/players)],'players take turns');
      same([...q.choices].sort(),[q.a,...q.no].sort());
      assert.ok(q.hint.length===2&&q.hint.includes(q.a)&&q.hint.every(a=>q.choices.includes(a)));
    });
    same(round,create('a',players),'seeded replay');
  }
  same([...new Set(create(5).slice(0,6).map(q=>q.topic))].length,6,'the topics take turns');
  assert.throws(()=>create(1,0),/players/);assert.throws(()=>create(1,7),/players/);
  // Every question comes round before one is repeated, and then the oldest come first.
  let seen=[];const met=new Set();
  for(let i=0;i<Math.floor(bank.length/10);i++){for(const q of create(i,1,seen)){assert.ok(!met.has(q.id),'fresh questions first');met.add(q.id);seen=seenList(seen,[q.id]);}}
  const last=create('last',1,seen).map(q=>q.id),left=bank.length%10;
  same(last.slice(left),seen.slice(0,10-left),'then the ones played longest ago');
  same(seenList(['mass','gone','amen'],['mass']),['amen','mass']);same(seenList(null,[]),[]);
  const solo=create(3),right=solo.map(q=>({choice:q.a,hinted:true}));
  same([result(solo,right).correct,result(solo,right).total],[10,10]);
  assert.equal(result(solo,solo.map(()=>({choice:'',hinted:false}))).correct,0,'time ran out');
  const three=create(4,3),answers=three.map(q=>({choice:q.player===0?q.no[0]:q.a,hinted:q.player===2}));
  const end=result(three,answers,3);
  same(end.board.map(p=>[p.name,p.points]),[['Blue',10],['Green',5],['Red',0]]);assert.equal(end.title,'Blue wins!');
  assert.equal(result(three,three.map(q=>({choice:q.a})),3).title,'It is a draw!');
  assert.equal(result(three,three.map(q=>({choice:q.player?q.a:''})),3).title,'Blue and Green win!');
  assert.equal(result(three,three.map(()=>({choice:''})),3).title,'Nobody scored this time');
}

// MG24: Parish charades
{
  const packs=G('PRACTICE_PARTY_PACKS'),draw=G('practicePartyDraw'),pose=G('practicePartyPose'),tilt=G('practicePartyTilt'),raised=G('practicePartyRaised'),score=G('practicePartyScore'),icons=G('GameIcons').PATHS;
  const plain=t=>t.normalize('NFD').toLowerCase().replace(/[^a-z ]/g,'');
  for(const p of packs){
    assert.ok(icons[p.icon]&&p.about&&p.cards.length>=30,p.id);
    assert.equal(new Set(p.cards.map(c=>c[0])).size,p.cards.length,p.id+' has every word once');
    for(const [word,hint] of p.cards){
      assert.ok(word.length<=36&&hint&&hint.length<=70,word);
      // Whoever explains may not say the word, so the hint does not either.
      if(!p.act)for(const part of plain(word).split(' '))if(part.length>3&&!['with','after'].includes(part))
        assert.ok(!plain(hint).split(' ').includes(part),word+' is not in its own hint');
    }
  }
  const act=packs.find(p=>p.act);
  assert.ok(!act.cards.some(([w])=>/consecrat|elevat|communion|confess|baptis|crucif|bless|host|chalice|priest/i.test(w)),'nothing sacred is acted');
  assert.ok(!packs.find(p=>p.id==='mix').cards.some(c=>act.cards.includes(c)));
  same(draw('bible',new Set(),1),draw('bible',new Set(),1));
  const first=draw('bible',new Set(),1).slice(0,10).map(c=>c.word),rest=draw('bible',new Set(first),2);
  same(rest.slice(-10).map(c=>c.word).sort(),[...first].sort(),'words already seen come last');
  assert.throws(()=>draw('bogus',new Set(),1),/Unknown/);
  // Auto: easy words first, slowly harder in a turn and from round to round, and no word twice.
  const level=G('practicePartyLevel'),mix=packs.find(p=>p.id==='mix').cards.map(c=>c[0]),mean=l=>l.reduce((s,c)=>s+level(c.word),0)/l.length;
  assert.equal(packs[0].id,'auto');
  for(const w of [...G('PRACTICE_PARTY_EASY'),...G('PRACTICE_PARTY_HARD')])assert.ok(mix.includes(w),w+' is a card');
  assert.ok(!G('PRACTICE_PARTY_EASY').some(w=>G('PRACTICE_PARTY_HARD').includes(w)));
  const starts=[],later=[],rounds=[0,2,4,6].map(()=>[]);
  for(let seed=0;seed<40;seed++){
    const d=draw('auto',new Set(),seed);same(d.map(c=>c.word).sort(),[...mix].sort());
    assert.equal(level(d[0].word),1);starts.push(...d.slice(0,4));later.push(...d.slice(10,16));
    rounds.forEach((r,i)=>r.push(...draw('auto',new Set(),seed,i*2).slice(0,8)));
  }
  assert.ok(mean(starts)<1.25&&mean(later)>1.5&&mean(later)<2.1);
  rounds.reduce((a,r)=>{assert.ok(mean(r)>a+.1,'harder every round');return mean(r);},0);
  const known=new Set(draw('auto',new Set(),3).slice(0,150).map(c=>c.word));
  assert.ok(draw('auto',known,4).slice(0,mix.length-150).every(c=>!known.has(c.word)),'new words before words already seen');
  // A phone lying on the table, standing upright, and held sideways on the forehead.
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' is '+b);
  near(pose(0,0).face,1);near(pose(180,0).face,-1);near(pose(90,0).face,0);near(pose(90,0).side,0);
  near(pose(0,-90).side,1);near(pose(0,90).side,-1);
  assert.ok(raised(pose(0,-85))&&raised(pose(0,88))&&!raised(pose(90,0))&&!raised(pose(10,-45)));
  // Each nod counts once, and only after the phone has been upright.
  let ready=false;const marks=[];
  for(const face of [.9,.1,-.5,-.7,-.9,-.7,-.5,-.65,-.2,0,.5,.7,.9,.1]){const t=tilt(ready,{side:1,face});ready=t.ready;if(t.mark)marks.push(t.mark);}
  same(marks,['got','pass']);
  const s=score([{team:0,got:4},{team:1,got:9},{team:0,got:5}],2,60);
  same([s.totals,s.even,s.leaders,s.best,s.correct,s.total],[[9,9],false,[0,1],9,8,8]);
  assert.ok(score([{team:0,got:4},{team:1,got:9}],2,60).even);assert.ok(!score([{team:0,got:1}],3,60).even);
  same([score([{team:0,got:3}],1,90).correct,score([{team:0,got:3}],1,90).total],[3,12]);
}

// MG25: dressing the altar servers
{
  const faults=G('PRACTICE_DRESS_FAULTS'),places=G('PRACTICE_DRESS_PLACES').map(p=>p[0]),tie=G('PRACTICE_DRESS_TIE'),measure=G('PRACTICE_DRESS_MEASURE');
  const round=G('practiceDressRound'),judge=G('practiceDressJudge'),at=G('practiceDressAt'),choices=G('practiceDressChoices'),result=G('practiceDressResult');
  for(const [id,f] of Object.entries(faults))assert.ok(places.includes(f.place)&&f.name&&f.why&&f.steps.length,id);
  same(tie.map(s=>s.id),['middle','fold','round','thread','height','snug','side']);same(faults.tie.steps,tie.map(s=>s.id));
  const seen=new Set();
  for(let seed=0;seed<60;seed++){
    const list=round(seed);same(list,round(seed));assert.equal(list.length,4);
    assert.equal(new Set(list.map(s=>s.name)).size,4);
    assert.ok(list[3].faults.includes('alb'),'the server beside the clothes stand still has to dress');
    assert.equal(list.filter(s=>s.faults.includes('alb')).length,1);
    assert.equal(list.filter(s=>!s.faults.length).length,1,'one server is ready already');
    assert.equal(list.filter(s=>s.faults.includes('hair')).length,1,'loose long hair in every round');
    assert.equal(list.filter(s=>s.faults.includes('tie')).length,2,'the cincture is tied twice, so that it is learned');
    for(const s of list){
      s.faults.forEach(f=>seen.add(f));if(s.faults.includes('hair'))assert.ok(s.long);
      // Whatever is wrong starts clearly wrong, and everything can be put right in some order.
      for(const f of s.faults)for(const step of faults[f].steps)if(measure[step])assert.equal(judge(step,step==='snug'?.3:s.start[step]).right,false,f+' '+step);
      const left=[...s.faults];let guard=20;
      while(left.length&&guard--){const now=places.map(p=>at(left,p).fault).find(Boolean);assert.ok(now,left.join());left.splice(left.indexOf(now),1);}
      assert.equal(left.length,0);
    }
  }
  assert.equal(seen.size,Object.keys(faults).length,'every fault comes up');
  same(at(['alb','tie'],'cincture'),{wait:'First the alb.'});same(at(['loose','long'],'hem'),{wait:'First the cincture, then the hem.'});
  same(at(['height','long'],'hem'),{wait:'First the cincture, then the hem.'});same(at(['long'],'hem'),{fault:'long'});same(at(['long'],'neck'),{});
  for(const [id,m] of Object.entries(measure)){
    const [low,high]=m.right;assert.ok(m.range[0]<low&&high<m.range[1]);
    same([judge(id,m.range[0]).at,judge(id,(low+high)/2).at,judge(id,m.range[1]).at],[-1,0,1],id);
  }
  for(const s of tie){const c=choices(s.id,7);assert.equal(new Set(c).size,3);assert.ok(c.includes(s.id));}
  same([result([{correct:true},{correct:false,text:'x'}]).correct,result([{correct:true},{correct:false,text:'x'}]).total],[1,2]);

  // The cord keeps its length and never jumps, from the hand to the finished knot.
  const cord=G('practiceDressCord'),waist=.15,shape={y:1.07,half:1.8,hold:[-.3,1.69,.33],robe:(a,y)=>waist+Math.max(0,1.07-y)*.09};
  const length=l=>l.slice(1).reduce((sum,p,i)=>sum+Math.hypot(...p.map((v,j)=>v-l[i][j])),0);
  // The knot would hold: each tassel goes through each of the two loops, exactly once, before and after it is pulled.
  function holds(lines,when){
    const middle=lines[0][0];
    for(const [k,loop] of lines.entries()){
      // A loop: from the middle of the cord out and back until it passes behind that same middle part.
      const flat=p=>[p[0]*Math.cos(state.side)-p[2]*Math.sin(state.side),p[1],p[0]*Math.sin(state.side)+p[2]*Math.cos(state.side)],ring=[];
      const start=flat(middle)[0];let out=false;
      for(const p of loop){const q=flat(p);ring.push(q);if(q[0]>start+.02)out=true;if(out&&q[0]<start)break;}
      const height=ring.reduce((sum,q)=>sum+q[1],0)/ring.length;
      for(const tail of lines){
        let through=0;
        // Only the part after the way round the body.
        const line=tail.slice(Math.floor(tail.length*.35)).map(flat);
        for(let i=1;i<line.length;i++){
          const a=line[i-1],b=line[i];if((a[1]-height)*(b[1]-height)>=0||b[2]<0)continue;
          const f=(height-a[1])/(b[1]-a[1]),x=a[0]+(b[0]-a[0])*f,z=a[2]+(b[2]-a[2])*f;let inside=false;
          for(let m=0,n=ring.length-1;m<ring.length;n=m++){const p=ring[m],q=ring[n];if((p[2]>z)!==(q[2]>z)&&x<(q[0]-p[0])*(z-p[2])/(q[2]-p[2])+p[0])inside=!inside;}
          if(inside)through+=Math.sign(a[1]-b[1]);
        }
        assert.equal(through,1,'the tassels pass through loop '+k+' ('+when+')');
      }
    }
  }
  const state={off:.12,fold:0,at:0,round:0,thread:0,snug:.3,side:0,height:-.1,drop:0};let last=null;
  for(const [key,to] of [['off',.02],['fold',1],['at',1],['round',1],['thread',1],['height',0],['drop',1],['snug',1.27],['snug',1],['side',.62]]){
    const from=state[key];
    for(let i=0;i<=60;i++){
      state[key]=from+(to-from)*i/60;const lines=cord(state,shape);
      lines.forEach((line,k)=>{
        assert.ok(line.flat().every(Number.isFinite));assert.ok(line.every(p=>p[1]>0),'nothing below the floor');
        assert.ok(Math.abs(length(line)/(1.8+(k?1:-1)*state.off)-1)<.06,key+' '+i+' '+length(line));
        if(last)line.forEach((p,n)=>assert.ok(Math.hypot(...p.map((v,j)=>v-last[k][n][j]))<.16,key+' '+i+' moves smoothly'));
      });
      last=lines;
    }
    if(key==='thread'||state.thread)holds(last,key);
  }
  // At the end both tassels hang at the side, level and well above the shoes.
  const ends=last.map(l=>l[l.length-1]);
  assert.ok(ends.every(p=>p[0]>.05&&p[1]>.25&&p[1]<.8),JSON.stringify(ends));assert.ok(Math.abs(ends[0][1]-ends[1][1])<.08);
  // Loose, it slides down; at the right measure it stays where it was put; hands hold it up.
  const level=G('practiceDressLevel');
  assert.ok(level({snug:.3,drop:1},1.07)<.98);assert.equal(level({snug:.95,drop:1},1.07),1.07);assert.ok(Math.abs(level({snug:.3,drop:0,height:.1},1.07)-1.17)<1e-9);
  for(let i=20;i<90;i++)assert.ok(level({snug:i/100,drop:1},1.07)<=level({snug:i/100+.01,drop:1},1.07),'the tighter, the higher');
  // Round the body, not through it.
  for(const line of last)for(const p of line)if(Math.abs(p[1]-1.07)<.02)assert.ok(Math.hypot(p[0],p[2])>waist);
}

// MG26: the keys of the church
{
  const round=G('practiceKeysRound'),attempt=G('practiceKeysTry'),tell=G('practiceKeysTell'),rules=G('practiceKeysLevel');
  for(let level=1;level<=12;level++)for(let seed=0;seed<25;seed++){
    const r=round(level,seed);same(r,round(level,seed));
    assert.equal(r.bunch.length,r.keys);assert.equal(new Set(r.bunch.map(tell)).size,r.keys,'no two keys are the same');
    same(r.bunch.map(k=>k.id),r.bunch.map((k,i)=>i));
    assert.equal(!!r.locks.gate,level%3===0,'without electricity the gate has a padlock');
    assert.equal(r.remote.filter(b=>b.does==='gate').length,1);assert.equal(new Set(r.remote.map(b=>b.colour)).size,4);assert.equal(new Set(r.remote.map(b=>b.sign)).size,4);
    for(const lock of Object.values(r.locks)){
      // Exactly one key opens a lock, and the lock shows which: this is never a matter of guessing.
      same(r.bunch.filter(k=>attempt(k,lock).opens).map(k=>k.id),[lock.key]);assert.equal(tell(r.bunch[lock.key]),tell(lock));
      for(const k of r.bunch)if(k.id!==lock.key)assert.ok(attempt(k,lock).said);
      assert.ok(level>1||lock.way===1,'the first level only turns clockwise');
    }
    assert.ok(r.bunch.some(k=>attempt(k,r.locks.church).in&&!attempt(k,r.locks.church).opens),'a key with other teeth goes in but does not turn');
    for(const k of r.bunch)assert.ok(!(k.opens&&k.of),'a key of the game is not said to open something else');
  }
  assert.ok(rules(1).keys<rules(2).keys&&rules(2).keys<rules(3).keys);assert.equal(rules(50).keys,18);assert.ok(rules(50).seconds>=18);assert.equal(rules(0).level,1);
  // What the level list promises is what the level brings.
  [...G('PRACTICE_LEVELS').MG26].forEach(({note},i)=>{if(!note)return assert.equal(i,0);
    assert.equal(Number(note.match(/^\d+/)[0]),rules(i+1).keys);assert.equal(/electricity/.test(note),rules(i+1).powerCut);});
  // The bar: near the middle both ends rise, near an end only that one, and a cleared end stays on its bracket.
  const lift=G('practiceBarLift'),rest=G('practiceBarRest'),free=G('practiceBarFree'),clear=G('PRACTICE_BAR_CLEAR');
  assert.ok(free(lift([0,0],0,clear)));same(lift([0,0],.9,.2),[0,.2]);same(rest(lift([0,0],.9,.2)),[0,clear]);
  assert.ok(free(lift(rest(lift([0,0],.9,.2)),-.9,.2)));same(rest(lift([0,0],0,.1)),[0,0]);same(lift([0,0],0,-1),[0,0]);
  const result=G('practiceKeysResult'),best={gate:1,sacristy:1,church:1,rattles:0,inTime:true};
  same([result(best).correct,result(best).total],[6,6]);same(result({...best,inTime:false}).correct,6);
  same(result({gate:4,sacristy:5,church:2,rattles:2,inTime:false}).correct,1);same(result({gate:4,sacristy:5,church:2,rattles:2,inTime:true}).correct,2);
}

// MG29: the catechism class
{
  const make=G('practiceClass'),tap=G('practiceClassTap'),again=G('practiceClassAgain'),asked=G('practiceClassAsked'),result=G('practiceClassResult'),text=G('practiceClassText'),lessons=G('PRACTICE_CLASS_LESSONS'),stars=G('practiceStars');
  const levels=[...G('PRACTICE_LEVELS').MG29],used=new Set(['cross','marks','virtues']);
  for(const [i,rules] of levels.entries())for(let seed=0;seed<40;seed++){
    let s=make(seed,rules);same(s,make(seed,rules));for(const id of rules.lessons||[])used.add(id);
    const n=lessons[s.id].parts.length;
    assert.equal(s.children.length,n);assert.equal(new Set(s.children.map(c=>c.name)).size,n,'every child has a name of its own');
    same(s.children.map(c=>c.part).sort((a,b)=>a-b),[...Array(n).keys()]);
    if(!rules.mixed)same(s.order.map(seat=>s.children[seat].part),[...Array(n).keys()],'the lesson keeps its own order');
    s.order.forEach((seat,k)=>assert.ok(!k||seat!==s.order[k-1],'nobody stands up twice running'));
    assert.equal(s.steps[s.steps.length-1],s.order.length,'the last round has the whole lesson '+i);
    while(!s.done){const before=s.round;for(const seat of asked(s))s=tap(s,seat);assert.equal(s.round,before+1);}
    assert.equal(stars(result(s).correct,result(s).total),3);assert.equal(tap(s,0),s);
  }
  same([...used].sort(),Object.keys(lessons).sort(),'every lesson is used');
  // A slip or another look costs a point of that round only.
  let s=make(1);const [a,b]=asked(s);s=tap(s,b);same([s.event,s.at,s.slips],['wrong',0,1]);s=tap(tap(s,a),b);same([s.event,s.points,s.slips],['round',1,0]);
  {let r=make(1);const [x,y]=asked(r);r=tap(r,x);r=tap(tap(r,x),x);same([r.event,r.at,r.slips,r.misses],['wrong',1,2,2],'a slip keeps the place');same([again(r).at,again(r).misses],[0,0]);assert.equal(tap(r,y).event,'round');}
  s=again(again(again(s)));for(const seat of asked(s))s=tap(s,seat);assert.equal(s.points,1);
  // Each round is quicker than the last, in every level, but new words can still be read.
  const speed=G('practiceClassSpeed'),seconds=G('practiceClassSeconds');
  for(const rules of levels){
    let r=make(4,rules);const speeds=[];while(!r.done){speeds.push(speed(r,rules.pace));for(const seat of asked(r))r=tap(r,seat);}
    speeds.forEach((v,i)=>assert.ok(!i||v>speeds[i-1]));
    for(const {parts} of Object.values(lessons))for(const text of parts){
      const known=speeds.map(v=>seconds(text,v,false)),fresh=speeds.map(v=>seconds(text,v,true));
      known.forEach((t,i)=>{assert.ok(t>=.35&&fresh[i]>=.4+text.length*.01&&fresh[i]>t,text);if(i)assert.ok(t<known[i-1]&&fresh[i]<fresh[i-1],text+' is quicker in round '+(i+1));});
    }
  }
  // A finished lesson makes way for the next.
  same([make(3).id,make(3,{},['cross']).id,make(3,{},['cross','marks']).id],['cross','marks','virtues']);assert.ok(lessons[make(3,{},['cross','marks','virtues']).id]);
  assert.equal(text('cross'),'In the name of the Father, and of the Son, and of the Holy Spirit. Amen.');
  assert.equal(text('sacraments'),'Baptism, Confirmation, the Eucharist, Penance, the Anointing of the Sick, Holy Orders, Matrimony.');
  assert.match(text('commandments'),/^1\. I am the Lord your God: .* 10\. You shall not covet your neighbour\u2019s goods\.$/);
  assert.throws(()=>make(1,{lessons:['none']}),/Unsupported/);
}

// MG30: handling the thurible
{
  const make=G('practiceThurible'),touch=G('practiceThuribleTouch'),move=G('practiceThuribleMove'),hold=G('practiceThuribleHold'),level=G('practiceThuribleHeight'),near=G('practiceThuribleNear'),fingers=G('practiceThuribleFingers'),swing=G('practiceThuribleSwing'),result=G('practiceThuribleResult');
  const steps=G('PRACTICE_THURIBLE_STEPS'),parts=G('PRACTICE_THURIBLE_PARTS'),rules=G('PRACTICE_THURIBLE'),choices=G('PRACTICE_THURIBLE_FINGERS'),step=s=>steps[s.at]?.id;
  for(const s of steps){assert.ok(s.ask&&s.hint&&s.cue&&s.why&&s.ref,s.id+' needs its words');if(s.part)assert.ok(parts[s.part]&&!parts[s.part].hot,s.id+' never asks for a hot part');}
  assert.equal(choices.filter(f=>f.right).length,1);
  const fill=s=>{let n=0;while(step(s)==='height'&&n++<5000)s=hold(s,level(s),1/60);return s;};
  const play=(r,until='')=>{
    let s=make(r);
    while(!s.done&&step(s)!==until){
      const x=steps[s.at];
      if(x.id==='height')s=fill(s);else if(x.id==='near')s=near(s,.1);else if(x.id==='fingers')s=fingers(s,'between');else if(x.id==='swing')s=swing(s,.6);
      else{s=touch(s,x.hand,x.part);if(x.move){assert.equal(s.event,'hold');s=move(s,x.move>0?1:0,1);}}
    }
    return s;
  };
  for(const r of G('PRACTICE_LEVELS').MG30){const s=play(r);assert.ok(s.done);same([result(s).correct,result(s).total],[steps.length*2,steps.length*2]);assert.equal(s.given,r.spoons||2);}
  // Either hand may come first, but the left belongs at the top and the right lower down.
  let s=touch(make(),'right','chains');assert.equal(s.event,'ahead');s=touch(s,'left','disc');assert.equal(step(s),'free');same(s.slips,steps.map(()=>0));
  assert.equal(touch(make(),'right','disc').event,'wrong');assert.equal(touch(make(),'left','chains').event,'wrong');
  // Nobody may ever touch the lid or the bowl, and no wrong part is without an explanation.
  for(const x of steps)if(x.hand)for(const part of Object.keys(parts))for(const hand of ['left','right']){
    const before=play({},x.id),after=touch(before,hand,part);
    if(parts[part].hot)same([after.event,after.hot,after.at],['hot',1,before.at]);
    else if(after.event==='wrong'){assert.ok(after.text,x.id+' '+part);assert.equal(after.at,before.at);assert.equal(after.slips[before.at],1);}
  }
  // The lid opens only after the sliding ring, and bangs when it is dropped.
  assert.match(touch(play({},'free'),'right','pull').text,/ring is still down/);
  s=touch(play({},'close'),'right','pull');assert.equal(move(s,.5,1),s);assert.equal(move(s,0,1).event,'step');
  {const bang=move(s,0,rules.fast+1);same([bang.event,step(bang),result({...bang}).details.length],['bang','lock',1]);}
  // Too low or too high the Priest waits; incense that is on its way is spilled.
  s=play({},'height');assert.equal(hold(s,level(s)-.2,1).side,'low');assert.equal(hold(s,level(s)+.2,1).side,'high');assert.equal(hold(s,level(s)+.2,1).slips[s.at],0);
  {const pouring={...s,spoon:.5},lost=hold(pouring,level(s)-.2,1/60);same([lost.event,lost.spoon,lost.slips[s.at],lost.given],['spilled',0,1,0]);}
  assert.ok(level(make({tall:1.07}))>level(make())&&level(make())>level(make({tall:.93})));
  // The right hand for the swing: near the lid, but not on it.
  s=play({},'near');for(const gap of [0,.03,.25])assert.equal(near(s,gap).event,'wrong');assert.equal(step(near(s,.1)),'fingers');
  s=play({},'fingers');for(const f of choices)assert.equal(fingers(s,f.id).at>s.at,!!f.right);
  s=play({},'swing');same([swing(s,.1).event,swing(s,.1).slips[s.at],swing(s,1.1).event,swing(s,1.1).slips[s.at],swing(s,.5).swings],['small',0,'wild',1,1]);
}

// MG28: the altar linens
{
  const linens=G('PRACTICE_LINENS'),make=G('practiceLinen'),next=G('practiceLinenNext'),sideOk=G('practiceLinenSideOk'),way=G('practiceLinenWay'),fold=G('practiceLinenFold'),add=G('practiceLinenAdd'),place=G('practiceLinenPlace'),at=G('practiceLinenPoint'),roll=G('practiceLinenRoll'),rinse=G('linenRinse'),pour=G('PRACTICE_LINEN_POUR');
  const iron=G('practiceIron'),stroke=G('practiceIronStroke'),smooth=G('practiceIronLeft'),stains=G('practiceStains'),rub=G('practiceStainRub'),levels=G('PRACTICE_LEVELS').MG28,dt=1/60;
  assert.throws(()=>make('wrong'),/Unsupported/);
  // What touched the Sacred Species is rinsed first; the finger towel is not, and the altar cloth only after a spill.
  same(Object.keys(linens).filter(k=>rinse(k,false)),['corporal','purificator','pall']);assert.ok(rinse('altar',true));
  same(Object.keys(pour).filter(k=>pour[k].right),['sacrarium','garden']);
  for(const l of levels){
    for(const k of l.linens||[])assert.ok(linens[k]);
    const to=l.pour||['sacrarium','sink'];assert.equal(to.filter(k=>pour[k].right).length,1);
    // Every level has a stain to wash out and something to rinse.
    assert.ok((l.linens||['purificator']).some(k=>k==='purificator'||k==='altar'&&l.spilled));
  }
  const all=(kind,choose)=>{const s=make(kind);s.up=linens[kind].up===true;while(next(s).length){const list=next(s);add(s,choose(list));}return s;};
  for(const choose of [l=>l[0],l=>l[l.length-1]]){
    for(const kind of ['corporal','purificator','towel']){
      const s=all(kind,choose),l=linens[kind],b=s.box,wide=l.half?2:3;
      assert.ok(Math.abs(b.right-b.left-l.w/wide)<.012&&Math.abs(b.top-b.bottom-l.h/3)<.012,kind+' has the right size');
      // Every point lies inside the folded cloth and above the table, and no two layers are in one place.
      const layers=new Set();
      for(let i=0;i<=30;i++)for(let j=0;j<=30;j++){
        const p=at(s.folds,(j/30-.5)*l.w,(i/30-.5)*l.h);
        assert.ok(p.every(Number.isFinite)&&p[0]>b.left-.02&&p[0]<b.right+.02&&p[1]>b.bottom-.02&&p[1]<b.top+.02&&p[2]>-1e-6&&p[2]<.06,kind+' '+p);
      }
      for(let i=0;i<3;i++)for(let j=0;j<wide;j++)layers.add(at(s.folds,((j+.5)/wide-.5)*l.w,((i+.5)/3-.5)*l.h)[2].toFixed(4));
      assert.equal(layers.size,3*wide,kind+' has '+3*wide+' layers');
    }
    // The corporal keeps its cross inside: its cross side is up, and the cross is covered. The hem and the corners of all are inside.
    const c=all('corporal',choose),cross=at(c.folds,0,-.36*.9)[2],tops=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)tops.push(at(c.folds,(j-1)*.3,(i-1)*.3)[2]);
    assert.ok(cross<Math.max(...tops)-1e-6);
    // The purificator lies with its cross side down, so the cross is at the very bottom, and on top once it is turned over.
    const p=all('purificator',choose);assert.equal(at(p.folds,0,0)[2],0);
  }
  // A corporal is folded near edge, far edge, sides; the others start with their long edges.
  const c=make('corporal');assert.ok(!sideOk(c),'it is ironed face down, so it has to be turned over');c.up=true;assert.ok(sideOk(c));
  same(next(c),['bottom']);add(c,'bottom');same(next(c),['top']);add(c,'top');same(next(c),['left','right']);add(c,'right');same(next(c),['left']);
  const t=make('towel');assert.ok(sideOk(t));same(next(t),['bottom','top']);assert.ok(sideOk(make('purificator')));
  // An edge that is pulled follows the finger without a jump, and has to be let go near the right place.
  for(const side of ['bottom','top','left','right']){
    const s=make('purificator'),flat=side==='left'||side==='right',sign=side==='right'||side==='top'?1:-1,edge=sign*(flat?s.w:s.h)/2;let was=null;
    for(let off=0;off<=way(s,side)+.05;off+=.002){
      const q=at([fold(s,side,off,.15)],flat?edge:0,flat?0:edge);if(was)assert.ok(Math.hypot(q[0]-was[0],q[1]-was[1],q[2]-was[2])<.012,side+' '+off);was=q;
      assert.ok(Math.abs(q[flat?0:1]-(edge-sign*off))<.06);
    }
    const go=way(s,side);assert.equal(place(s,side,go),'ok');assert.equal(place(s,side,go*.7),'short');assert.equal(place(s,side,go*1.3),'far');
    assert.equal(place(s,side,go*.86),'ok');assert.equal(place(s,side,go*.86,true),'short');
  }
  const a=make('altar');for(let k=0;k<=1;k+=.1)for(let x=-.85;x<=.85;x+=.05){const q=roll(a,k*.93,x,.1);assert.ok(q.every(Number.isFinite)&&q[2]>=-.02&&q[2]<.2);}
  // The iron: a calm player gets every linen smooth without a mark; an iron that rests warns first and then burns.
  for(const kind of Object.keys(linens)){
    const s=iron(kind,7),l=linens[kind],rows=Math.ceil(l.h/.16);let time=0;
    for(let pass=0;pass<4&&!smooth(s).clean;pass++)for(let r=0;r<rows;r++)for(let x=-l.w/2;x<=l.w/2;x+=.9*dt){assert.equal(stroke(s,{x,y:((r+.5)/rows-.5)*l.h,move:.9*dt,seconds:dt}).event,'');time+=dt;}
    assert.ok(smooth(s).clean&&time<16&&!s.scorch.length,kind+' '+time);
  }
  const hot=iron('towel',1),events=[];for(let i=0;i<215;i++){const e=stroke(hot,{x:0,y:0,move:0,seconds:dt}).event;if(e)events.push(e);}same(events,['warn','scorch','warn']);
  const off=iron('towel',1);for(let i=0;i<400;i++)assert.equal(stroke(off,{x:2,y:0,move:0,seconds:dt}).event,'','beside the linen it may rest');
  for(const kind of ['purificator','altar']){
    const list=stains(kind,3),l=linens[kind];assert.ok(list.every(q=>Math.abs(q.x)<l.w/2&&Math.abs(q.y)<l.h/2));
    for(let n=0;n<400&&list.some(q=>q.left>.06);n++){const q=list.find(q=>q.left>.06);rub(list,q.x,q.y,.02);}assert.ok(list.every(q=>q.left<=.06));
  }
}

// MG27: trimming candles and polishing brass
{
  const make=G('practiceTrim'),tick=G('practiceTrimTick'),light=G('practiceTrimLight'),cut=G('practiceTrimCut'),left=G('practiceTrimLeft'),finish=G('practiceTrimFinish');
  const brass=G('practiceBrass'),rub=G('practiceBrassRub'),fold=G('practiceBrassTurnCloth'),dull=G('practiceBrassLeft'),result=G('practiceCareResult'),stars=G('practiceStars'),dt=1/60;
  const levels=[...G('PRACTICE_LEVELS').MG27];
  assert.throws(()=>make('wrong',1),/Unsupported/);assert.throws(()=>brass('wrong',1),/Unsupported/);
  // Strokes with the knife where the most wax is; `speed` in table units a second.
  function carve(s,speed=.9){
    let t=0;
    for(let n=0;n<4000&&t<300;n++){
      const l=left(s);if(l.clean)break;
      const top=s.wax.top,high=[...top].indexOf(Math.max(...top)),column=l.rim>.14?high:l.at+(n%5-2)*2.5;
      if(l.rim>.14)for(let i=0;i<20;i++){cut(s,{column:column+i%10-5,y:s.wax.middle+.01,move:speed*dt,seconds:dt});t+=dt;tick(s,dt);}
      else for(let y=s.wax.middle+.02;y>0;y-=speed*dt){cut(s,{column,y,move:speed*dt,seconds:dt});t+=dt;tick(s,dt);}
    }
    return t;
  }
  const warm=(s,to)=>{light(s,true);let t=0;while(s.soft<to){tick(s,dt);t+=dt;}light(s,false);return t;};
  const sawOff=s=>{let pieces=0,t=0;for(let side=0;side<8;side++)for(let i=0;i<600;i++){const r=cut(s,{tool:'saw',column:side*8,front:side*8,y:s.wax.middle,move:.015,across:i%20<10?.015:-.015,seconds:dt});t+=dt;if(r.piece){pieces++;break;}if(!r.taken)break;}return {pieces,t};};
  // The knife alone is enough on every candle. Warming the wax first saves time, on the same candle.
  for(const kind of Object.keys(G('TRIM_CANDLES')))for(const seed of [1,2]){
    const cold=make(kind,seed),soft=make(kind,seed),slow=carve(cold),quick=warm(soft,.8)+carve(soft);
    assert.ok(left(cold).clean&&left(soft).clean,kind+' can be done');assert.ok(quick<slow*.8,kind+' '+quick.toFixed(0)+' '+slow.toFixed(0));
    assert.equal(cold.chips+cold.dents+soft.chips+soft.dents+soft.burnt,0,'calm work does no harm');
  }
  // The saw takes the thick rim off in pieces, far sooner than the knife, but not from soft wax.
  const saw=make('altar',3,{saw:true}),plain=make('altar',3),off=sawOff(saw);
  assert.ok(off.pieces>=3&&left(saw).rim<.01);carve(saw);const t0=carve(plain);assert.ok(left(plain).clean&&off.t<t0*.5);
  const sticky=make('altar',3,{saw:true});warm(sticky,.8);assert.equal(cut(sticky,{tool:'saw',column:0,y:sticky.wax.middle,move:.02,across:.02,seconds:dt}).event,'clog');
  assert.equal(cut(make('small',1),{tool:'saw',column:0,y:.62,move:.02,across:.02,seconds:dt}).taken,0,'no saw at the first level');
  // Wild strokes break cold wax, wax that is too soft is dented, and a candle that burns too long drips again.
  const wild=make('small',1);carve(wild,4);assert.ok(wild.chips>0);assert.ok(Math.min(...wild.wax.r)>=wild.radius*.69);
  const mush=make('small',1);light(mush,true);let drips=0,red=0,first=0,jump=0,before=mush.wax.r.slice();
  for(let i=0;i<560;i++){if(mush.soft>=.9)red+=dt;drips+=tick(mush,dt).length;if(drips&&!first)first=red;mush.wax.r.forEach((r,k)=>{jump=Math.max(jump,Math.abs(r-before[k]));});before=mush.wax.r.slice();}
  assert.ok(first>.3&&first<.8,'it drips soon after the red is reached: '+first);assert.ok(drips>=3&&mush.burnt===1,'one slip each time it burns too long');
  assert.ok(jump<mush.radius*.12,'a drip runs down, it does not appear at once: '+jump/mush.radius);
  assert.equal(cut(mush,{column:0,y:.3,move:.02,seconds:dt}).taken,0,'not while it burns');
  light(mush,false);for(let n=0;n<300&&!mush.dents;n++)cut(mush,{column:left(mush).at,y:.62-n%60*.01,move:.01,seconds:dt});assert.ok(mush.dents>0);
  finish(wild);assert.ok(left(wild).clean&&wild.wax.r.every(Number.isFinite));

  // Brass: first the polish, then the cloth, all the way round. A black cloth has to be turned over.
  function shine(s,turnOver=true){
    let folds=0;
    for(const tool of ['polish','cloth'])for(let pass=0;pass<14;pass++){
      const l=dull(s);if(l.clean||tool==='polish'&&l.tarnish<.01)break;
      for(let q=0;q<8;q++)for(let y=0;y<=s.length;y+=.07)for(let i=0;i<12;i++){
        if(rub(s,{tool,u:q/8+.03*Math.sin(i),v:Math.min(1,y/s.length),move:.018}).event==='black'&&turnOver){fold(s);folds++;}
      }
    }
    return folds;
  }
  for(const kind of Object.keys(G('BRASS_STICKS'))){
    const s=brass(kind,5),before=dull(s);assert.ok(before.shine<.2);
    for(let i=0;i<200;i++)rub(s,{tool:'cloth',u:.5,v:.5,move:.02});assert.equal(dull(s).tarnish,before.tarnish,'a cloth alone does not take tarnish off');
    assert.ok(shine(s)>=1,kind+' makes the cloth black');assert.ok(dull(s).clean,kind+' shines');assert.equal(s.smears,0);
  }
  const lazy=brass('plain',5);shine(lazy,false);assert.ok(!dull(lazy).clean&&lazy.smears===1,'a black cloth only smears, and costs one point');
  // Every level has a candle and a candlestick that exist; clean work earns three stars and the first slip is free.
  for(const l of levels){assert.ok(make(l.candle||'small',1,l)&&brass(l.stick||'plain',1,l));}
  const clean={chips:0,dents:0,burnt:0},cloth={smears:0};
  same([result([clean],[cloth]).correct,result([{...clean,chips:1}],[cloth]).correct,result([{...clean,chips:3}],[{smears:9}]).correct],[8,8,0]);
  assert.equal(stars(result([clean],[cloth]).correct,8),3);
}

// MG04, MG05, MG08, MG13 and expanded practice metadata
{
  const games=G('PRACTICE_GAMES'),meta=G('PRACTICE_GAME_META'),icons=G('GameIcons').PATHS;
  same(games.map(g=>g[0]),['MG01','MG02','MG03','MG04','MG05','MG06','MG07','MG08','MG09','MG10','MG11','MG12','MG13','MG14','MG15','MG16','MG17','MG18','MG19','MG20','MG21','MG22','MG23','MG24','MG25','MG26','MG27','MG28','MG29','MG30']);
  for(const [id] of games){
    assert.ok(meta[id]&&meta[id].tagline&&meta[id].modeLabel&&!meta[id].duration&&icons[meta[id].icon],id+' metadata and icon exist');
  }
  assert.throws(()=>G('recordPractice')(null,'MG99',1),/Invalid/);

  // MG13: At the altar: the gifts, the consecration and the breaking of the Host
  const altarRound=G('practiceAltarRound'),altarAct=G('practiceAltarAction'),altarRes=G('practiceAltarResult'),altarSteps=G('PRACTICE_ALTAR_STEPS');
  same(Object.keys(G('PRACTICE_ALTAR_MODES')),['prep','consecration','fraction','full']);
  assert.throws(()=>altarRound('bogus'),/Unsupported/);
  same(altarRound('prep').steps.map(x=>x.id),['corporal','missal','purificator','chalice','paten','ciborium','offerBread','wine','water','offerWine','wash','prayer']);
  same(altarRound('consecration').steps.map(x=>x.id),['epiclesis','body','showHost','blood','showChalice','doxology']);
  same(altarRound('fraction').steps.map(x=>x.id),['breakHost','particle','commingle','behold']);
  assert.equal(altarRound('full').steps.length,altarSteps.length);
  for(const x of altarSteps){assert.ok(x.ask&&x.hint&&x.why&&x.ref,x.id+' needs its words');if(x.kind==='lift')assert.ok(['low','mid','high'].includes(x.height)&&x.lift,x.id);}
  // Every spoken line has a recording.
  {const box={window:{}};vm.runInNewContext(fs.readFileSync('audio/audio-manifest.js','utf8'),box);
    for(const x of altarSteps)for(const [role,text] of [...(x.before||[]),...(x.voice||[])])assert.ok(box.window.MASS_STATIC_AUDIO.clips[JSON.stringify(['en',role,text])],'no recording for: '+text);}
  // The right way through all of it
  const altarRight=x=>x.kind==='place'?[...(x.object?['select:'+x.object]:[]),'zone:'+x.zones[0]]:x.kind==='gesture'?['gesture:'+x.gesture]:[...(x.object?['select:'+[].concat(x.object)[0]]:[]),'do'];
  let altar=altarRound('full');const untouched=JSON.stringify(altar);
  for(const x of altar.steps)for(const move of altarRight(x))altar=altarAct(altar,move);
  assert.equal(JSON.stringify(altarRound('full')),untouched);assert.ok(altar.done);
  same([altarRes(altar).correct,altarRes(altar).total],[22,22]);assert.equal(altarAct(altar,'do'),altar);
  // The chalice and the paten do not go onto the corporal at once; either side will do for the paten.
  let prep0=altarRound('prep');for(const id of ['corporal','missal','purificator'])for(const move of altarRight(prep0.steps.find(x=>x.id===id)))prep0=altarAct(prep0,move);
  prep0=altarAct(prep0,'select:chalice');
  const early=altarAct(prep0,'zone:centre');assert.equal(early.ok,false);assert.equal(early.index,3);assert.match(early.message,/still empty/);same(early.missed,['chalice']);same(prep0.missed,[]);
  prep0=altarAct(early,'zone:right');assert.equal(prep0.index,4);
  assert.match(altarAct(altarAct(prep0,'select:paten'),'zone:centre').message,/First he lifts it up/);
  for(const side of ['left','right'])assert.equal(altarAct(altarAct(prep0,'select:paten'),'zone:'+side).index,5);
  // Bread before wine, wine before water, and only a little water
  prep0=altarAct(altarAct(prep0,'select:paten'),'zone:left');prep0=altarAct(prep0,'select:ciborium');
  assert.equal(altarAct(prep0,'zone:left').ok,false,'the ciborium goes onto the corporal at once');prep0=altarAct(prep0,'zone:centre');
  assert.equal(altarAct(prep0,'do'),prep0,'nothing is offered before it is chosen');
  assert.match(altarAct(prep0,'select:chalice').message,/paten with the large host/);
  assert.equal(altarAct(prep0,'select:ciborium').ok,false,'only the paten is lifted, once for all the bread');
  prep0=altarAct(altarAct(prep0,'select:paten'),'do');
  assert.match(altarAct(prep0,'select:water').message,/First the wine/);
  prep0=altarAct(altarAct(prep0,'select:wine'),'do');
  const much=altarAct(altarAct(prep0,'select:water'),'slip:Only a little water.');assert.equal(much.ok,false);assert.equal(much.selected,'water');assert.equal(altarAct(much,'do').index,9);
  // A step counts as missed once, however often it goes wrong.
  let gesture=altarRound('consecration');gesture=altarAct(altarAct(gesture,'gesture:open'),'gesture:open');same(gesture.missed,['epiclesis']);
  gesture=altarAct(gesture,'gesture:over');assert.equal(gesture.index,1);assert.equal(altarRes({...gesture}).correct,5);
  assert.match(altarAct(altarAct(altarAct(altarRound('fraction'),'do'),'do'),'zone:paten').message,/into the chalice/);
  const rec13=G('recordPractice')(null,'MG13',3);
  assert.equal(rec13.games.MG13.completed,1);assert.equal(rec13.games.MG13.stars,3);

  // MG04: What comes next?
  const seqScenarios=G('PRACTICE_SEQUENCE_SCENARIOS'),seqRound=G('practiceSequenceRound'),seqAns=G('practiceSequenceAnswer');
  for(const [sid] of seqScenarios){
    const qs=seqRound(sid,'seq-42');
    same(qs,seqRound(sid,'seq-42'),'MG04 deterministic replay '+sid);
    assert.equal(qs.length,6);
    assert.equal(qs.filter(q=>q.kind==='next').length,4);
    assert.equal(qs.filter(q=>q.kind==='order').length,2);
    for(const q of qs){
      if(q.kind==='next'){
        assert.equal(q.options.length,4);
        assert.equal(new Set(q.options.map(o=>o.id)).size,4);
        assert.ok(q.options.some(o=>o.id===q.correctId));
        assert.equal(seqAns(q,q.correctId).correct,true);
        const wrongOpt=q.options.find(o=>o.id!==q.correctId);
        const wrongRes=seqAns(q,wrongOpt.id);
        assert.equal(wrongRes.correct,false);assert.ok(wrongRes.ref&&wrongRes.text);
      }else{
        assert.equal(q.items.length,4);
        assert.notEqual(JSON.stringify(q.initialOrder),JSON.stringify(q.correctOrder),'initial order must be shuffled');
        assert.equal(seqAns(q,q.correctOrder).correct,true);
        assert.equal(seqAns(q,q.initialOrder).correct,false);
      }
    }
  }
  assert.throws(()=>seqRound('goodFriday',1),/Unsupported/);
  assert.throws(()=>seqAns({kind:'bad'},'x'),/Unsupported/);

  // MG04 tableau: ministers stand where the rite puts them in the middle of the moment
  const tableau=G('practiceTableau');
  same(tableau(9).at.L,[200,222],'the lector is at the ambo for the first reading');
  assert.equal(tableau(9).posture,'sit');assert.equal(tableau(13).posture,'stand');
  assert.equal(tableau(26).posture,'kneel');assert.equal(tableau(26).raise,'host');
  assert.equal(tableau(8).orans,true);
  for(let k=0;k<41;k++)assert.ok(['stand','sit','kneel'].includes(tableau(k).posture),'posture '+k);
  assert.throws(()=>tableau(99),/Unsupported/);

  // MG05: Book-marker challenge
  const bookRoles=G('PRACTICE_BOOK_ROLES'),bookRound=G('practiceBookRound'),ribbonRes=G('practiceBookRibbonResult'),bookFind=G('practiceBookFindAnswer');
  for(const [rid] of bookRoles){
    const b=bookRound(rid,'book-42');
    same(b,bookRound(rid,'book-42'),'MG05 deterministic replay '+rid);
    assert.equal(b.targets.length,4);
    assert.equal(new Set(b.targets.map(t=>t.key)).size,4);
    assert.equal(new Set(b.targets.map(t=>t.ribbon.id)).size,4);
    const placements=Object.fromEntries(b.targets.map(t=>[t.id,t.key]));
    const rPerfect=ribbonRes(b.targets,placements);
    assert.equal(rPerfect.correct,4);assert.equal(rPerfect.total,4);
    placements[b.targets[0].id]=-999;
    assert.equal(ribbonRes(b.targets,placements).correct,3);
    assert.equal(bookFind(b.targets[0],b.targets[0].key).correct,true);
    assert.equal(bookFind(b.targets[0],-999).correct,false);
  }
  assert.throws(()=>bookRound('X',1),/Unsupported/);

  // MG08: Pack away properly
  const packRound=G('practicePackAwayRound'),packResult=G('practicePackAwayResult'),drop=G('practicePackAwayDrop');
  const packPlaces=G('PRACTICE_PACK_PLACES').map(([id])=>id),packItems=G('PRACTICE_PACK_ITEMS'),thing=id=>packItems.find(i=>i.id===id);
  for(const item of packItems){
    assert.ok(item.places.length&&item.places.every(id=>packPlaces.includes(id)),item.id);
    for(const id of Object.keys(item.no||{}))assert.ok(packPlaces.includes(id)&&!item.places.includes(id),item.id+' '+id);
    for(const id of packPlaces){const d=drop(item,id);assert.equal(d.correct,item.places.includes(id));assert.ok(d.correct||d.text);}
  }
  // Holy water goes back to the earth, never into the sewer; the Precious Blood is never poured away at all.
  same(thing('holyWater').places,['garden','sacrarium']);
  assert.match(drop(thing('holyWater'),'sink').text,/sewer/);
  same(thing('firstRinse').places,['garden','sacrarium'],'Redemptionis Sacramentum 120');
  same(thing('preciousBlood').places,['priest']);
  for(const id of ['sink','sacrarium','garden'])assert.match(drop(thing('preciousBlood'),id).text,/Never/);
  assert.equal(drop(thing('charcoal'),'bin').correct,false);
  assert.throws(()=>drop(thing('bell'),'attic'),/Unsupported/);
  for(const scenario of G('PRACTICE_SCENARIOS'))for(let seed=0;seed<12;seed++){
    const items=packRound(scenario.id,'pack-'+seed);
    same(items,packRound(scenario.id,'pack-'+seed),'MG08 deterministic replay '+scenario.id);
    assert.equal(items.length,10);assert.equal(new Set(items.map(i=>i.id)).size,10);
    assert.ok(items.some(i=>i.id==='holyWater')&&items.some(i=>i.id==='preciousBlood'));
    assert.equal(items.some(i=>i.id==='charcoal'),scenario.id==='incense','hot charcoal only where there was incense');
    assert.ok(scenario.id!=='weekday'||!items.some(i=>i.id==='procSet'),'no processional cross with one server');
    const choices=Object.fromEntries(items.map(i=>[i.id,i.places[i.places.length-1]]));
    const perfect=packResult(items,choices);
    assert.equal(perfect.correct,10);assert.equal(perfect.total,10);
    assert.ok(perfect.details.every(d=>d.text));
    choices[items[0].id]=packPlaces.find(id=>!items[0].places.includes(id));
    assert.equal(packResult(items,choices).correct,9);
    assert.equal(packResult(items,{}).correct,0);
  }
  assert.throws(()=>packRound('goodFriday',1),/Unsupported/);

  // Record isolation across new IDs
  let rec={_v:1,games:{MG01:{completed:2,stars:3}}};
  for(const id of ['MG04','MG05','MG08','MG13'])rec=G('recordPractice')(rec,id,2);
  assert.equal(rec.games.MG01.completed,2);assert.equal(rec.games.MG04.stars,2);
  assert.equal(rec.games.MG05.stars,2);assert.equal(rec.games.MG08.stars,2);assert.equal(rec.games.MG13.stars,2);
}

{
  const profiles=G('ChurchProfiles');
  for(const style of ['aisles','full']){
    const p=profiles.base();p.seating.style=style;
    profiles.activate(p);
    for(const r of profiles.checks(p)){
      same(G('routeBetween')(r.from,r.to),r.path,'game uses the same routes as the editor');
    }
  }
  profiles.activate(null);
}

const buildScenario=G('buildScenario'), STEPS=G('STEPS');
const setup=(role,raw={})=>{
  const {options,notes}=G('normaliseGameOptions')(role,raw);
  const scenario=buildScenario(G('scenarioRequest')(options));
  return {options,notes,scenario};
};

// ---- option normalisation ----
{
  const norm=G('normaliseGameOptions');
  let r=norm('T',{serverCount:2,incense:false});
  assert.equal(r.options.serverCount,5);assert.equal(r.options.incense,true);assert.ok(r.notes.length>=2);
  r=norm('X',{serverCount:3});assert.equal(r.options.serverCount,4);
  r=norm('D',{deacon:false});assert.equal(r.options.deacon,true);
  r=norm('L',{lector:false});assert.equal(r.options.lector,true);
  r=norm('P',{serverCount:0,incense:true,bothKinds:true,deacon:false});
  assert.equal(r.options.incense,false);assert.equal(r.options.bothKinds,false);
  assert.equal(r.options.bells.elevation,false);
  assert.throws(()=>norm('nobody',{}),/Unknown role/);
  for(const role of Object.keys(G('GAME_ROLES'))){
    const {scenario}=setup(role,{});
    const actor=G('GAME_ROLES')[role].actor;
    if(actor)assert.ok(scenario.visible.has(actor),role+' must be visible');
  }
}

// ---- new scenario options ----
{
  const base=buildScenario({deacon:true,lector:true,serverCount:5,incense:true}).options;
  assert.equal(STEPS.length,41);assert.equal(base.gloria,true);
  const keys=()=>STEPS.map(s=>s.key);
  buildScenario({deacon:true,lector:true,serverCount:5,incense:true,gloria:false,creed:false,secondReading:false});
  assert.equal(STEPS.length,38);for(const k of [7,11,15])assert.ok(!keys().includes(k));
  buildScenario({deacon:true,lector:true,serverCount:5,incense:true,introductory:'sprinkling'});
  assert.ok(!keys().includes(6));
  buildScenario({deacon:true,lector:true,serverCount:5,incense:true,bells:{start:true}});
  same(STEPS[0].bell,[[0,.06]]);
  buildScenario({deacon:true,lector:true,serverCount:5,incense:true,bells:{epiclesis:false,elevation:false}});
  assert.ok(STEPS.every(s=>!(s.bell||[]).length));
  buildScenario({deacon:true,lector:true,serverCount:5,incense:true,eucharisticPrayer:'III'});
  assert.ok(STEPS.some(s=>/EP III/.test(s.ref)));
  buildScenario({deacon:true,lector:true,serverCount:5,incense:true,music:'said'});
  assert.ok(STEPS.length<=41);
  // baseline restored
  buildScenario({deacon:true,lector:true,serverCount:5,incense:true});
  assert.equal(STEPS.length,41);
}
{
  const {scenario}=setup('U',{collection:true,giftsProcession:true});
  const collection=STEPS.find(s=>s.key===17.5),gifts=STEPS.find(s=>s.key===18);
  assert.equal(scenario.options.collection,true);
  assert.ok(collection&&gifts);
  const collectionIndex=STEPS.indexOf(collection),giftsIndex=STEPS.indexOf(gifts);
  same(G('actorAt')(collectionIndex,'U',1),G('actorAt')(giftsIndex,'U',0),'usher continues from collection into the offertory procession');
  assert.match(gifts.text,/same presentation|joins the presentation/i);
  assert.match(gifts.text,/away from the altar/i);
  assert.ok(gifts.props.collection.some(event=>event.at?.[0]===710&&event.at?.[1]===280));
}

// ---- duties and decisions per role ----
for(const role of ['P','D','S','X','C1','T','L','PEW','SAC']){
  const {options}=setup(role,{});
  const duties=G('deriveDuties')(role,STEPS,options);
  if(role!=='SAC')assert.ok(duties.length>5,role+' has duties');
  for(let i=1;i<duties.length;i++){
    const a=duties[i-1],b=duties[i];
    assert.ok(a.step<b.step||(a.step===b.step&&a.t<=b.t+1e-9),role+' duties ordered');
  }
  assert.equal(new Set(duties.map(d=>d.id)).size,duties.length);
  const key=G('selectDecisionDuties')(duties,'key');
  assert.ok(key.length<=duties.length&&key.length>0||role==='SAC');
  for(const level of ['guided','choice','timed','expert']){
    for(const duty of key){
      const d=G('buildDecision')(duty,level,7,duties);
      assert.equal(d.options.filter(o=>o.correct).length,duty.type==='homily'?2:1,role+' '+level+' correct options: '+duty.text);
      if(level==='guided')assert.equal(d.options.length,duty.type==='homily'?2:1);
      if(level==='choice'&&duty.type!=='posture')assert.ok(d.options.length>=2,'choices for '+duty.text);
      assert.equal(d.timer>0,level==='timed');
      const right=d.options.find(o=>o.correct);
      assert.ok(G('checkAnswer')(d,duty.type==='move'?duty.to:right.label));
      for(const o of d.options.filter(o=>!o.correct))assert.ok(!G('checkAnswer')(d,o.label),'distractor wrong: '+o.label);
      if(level==='expert'&&duty.type==='move')assert.equal(d.input,'floor');
      if(level==='expert'&&duty.type==='say')assert.equal(d.input,'book');
    }
  }
  if(role==='S'){
    assert.ok(duties.some(d=>/bell/.test(d.text)),'server rings the bell');
    assert.ok(duties.some(d=>d.type==='move'&&d.place==='credence'),'server goes to the credence');
  }
  if(role==='P')assert.ok(duties.some(d=>d.type==='say'));
  if(role==='PEW')assert.ok(duties.some(d=>d.type==='posture'&&d.answer==='kneel'));
}
// decisions are deterministic for a seed
{
  setup('P',{});
  const duty=G('deriveDuties')('P').find(d=>d.type==='say');
  same(JSON.stringify(G('buildDecision')(duty,'choice',3)),JSON.stringify(G('buildDecision')(duty,'choice',3)));
  const move=G('deriveDuties')('P').find(d=>d.type==='move');
  const dec=G('buildDecision')(move,'expert',3);
  assert.ok(G('checkAnswer')(dec,[move.to[0]+20,move.to[1]+20]));
  assert.ok(!G('checkAnswer')(dec,[move.to[0]+200,move.to[1]]));
}
// incense duties only with incense
{
  setup('T',{});
  assert.ok(G('deriveDuties')('T').some(d=>/incens|thurible|swing/i.test(d.text)));
  setup('S',{incense:false,serverCount:4});
  assert.ok(!G('deriveDuties')('S').some(d=>/incenses/i.test(d.text)));
}

// ---- scoring and timers ----
{
  const score=G('scoreDecision');
  assert.equal(score({level:'choice',correct:true,attempt:1}),100);
  assert.equal(score({level:'choice',correct:true,attempt:2}),40);
  assert.equal(score({level:'expert',correct:true,attempt:1}),150);
  assert.equal(score({level:'timed',correct:true,attempt:1,remaining:.5}),125);
  assert.equal(score({level:'timed',correct:true,timedOut:true}),0);
  assert.equal(score({level:'choice',correct:false}),0);
  assert.equal(score({level:'guided',correct:true}),25);
  assert.equal(G('decisionTimer')('choice','act'),0);
  assert.ok(G('decisionTimer')('timed','say')>G('decisionTimer')('timed','posture'));
  const board=G('createScoreboard')();
  const d={id:'x',kind:'act',level:'timed',ref:'GIRM 1',title:'T',correct:'a'};
  G('recordResult')(board,d,{correct:true,attempt:1,remaining:1});
  G('recordResult')(board,d,{correct:false,timedOut:true});
  assert.equal(board.points,150);assert.equal(board.possible,300);assert.equal(board.timeouts,1);
  assert.equal(G('gradeBoard')(board).percent,50);
  assert.equal(board.log[0].ref,'GIRM 1');
}

// ---- sacristan checklists ----
{
  const {options}=setup('SAC',{incense:false,bothKinds:false,introductory:'A',giftsProcession:true});
  let items=G('sacristanSetup')(options);
  const need=id=>items.find(i=>i.id===id).needed;
  assert.equal(need('thurible'),false);assert.equal(need('chalice2'),false);assert.equal(need('aspersory'),false);
  assert.equal(need('chalice'),true);same(items.find(i=>i.id==='wine').places,['giftTable']);
  assert.ok(items.some(i=>i.trap));
  const o2=setup('SAC',{incense:true,bothKinds:true,introductory:'sprinkling',giftsProcession:false,serverCount:5,bells:{start:true}}).options;
  items=G('sacristanSetup')(o2);
  for(const id of ['thurible','chalice2','aspersory','sacristyBell','procCross','procCandles'])assert.equal(need(id),true,id);
  same(items.find(i=>i.id==='wine').places,['credence']);
  const neededIds=items.filter(i=>i.needed).map(i=>i.id);
  let s=G('checklistScore')(items,neededIds);
  assert.ok(s.complete);assert.equal(s.points,s.possible);
  s=G('checklistScore')(items,[...neededIds.slice(1),'hosts']);
  assert.equal(s.missed,1);assert.equal(s.traps,1);assert.ok(!s.complete);
  const pack=G('sacristanPackAway')(o2);
  assert.ok(pack.find(i=>i.id==='thuribleOut').needed);
  assert.ok(pack.find(i=>i.id==='lampOut').trap&&!pack.find(i=>i.id==='lampOut').needed);
  assert.equal(G('sacristanPackAway')(options).find(i=>i.id==='thuribleOut').needed,false);
  // Leftover holy water goes into the garden or the sacrarium; an ordinary drain is always a mistake.
  const waterJobs=G('sacristanPackAway')({...options,introductory:'sprinkling'});
  assert.equal(waterJobs.find(i=>i.id==='holyWaterSink').trap,true);assert.equal(waterJobs.find(i=>i.id==='holyWaterSink').needed,false);
  for(const id of ['aspersoryBack','emptyStoups','pallAway'])assert.match(waterJobs.find(i=>i.id===id).name,/garden or the sacrarium/,id);
  assert.equal(waterJobs.find(i=>i.id==='aspersoryBack').needed,true);
}

// ---- NPC lapses, nudges and M.C. cues ----
{
  const {scenario,options}=setup('P',{});
  const lapses=G('planLapses')({playerRole:'P',level:'choice',seed:4,visible:scenario.visible});
  assert.equal(lapses.length,3);
  for(const l of lapses){assert.notEqual(l.role,'P');assert.ok(scenario.visible.has(l.role));}
  for(let i=1;i<lapses.length;i++)assert.ok(lapses[i].step-lapses[i-1].step>=2);
  same(G('planLapses')({playerRole:'S',visible:scenario.visible}),[]);
  same(G('planLapses')({playerRole:'P',enabled:false,visible:scenario.visible}),[]);
  const n=G('nudgeDecision')(lapses[0],'choice',scenario.visible);
  assert.ok(G('checkAnswer')(n,lapses[0].role));
  assert.ok(!G('checkAnswer')(n,'P'));
  const board=G('createScoreboard')();
  G('recordResult')(board,n,{correct:true});assert.equal(board.lapsesCaught,1);assert.equal(board.points,80);
  void options;
  const mc=setup('MC',{});
  const mcl=G('planLapses')({playerRole:'MC',level:'expert',seed:2,visible:mc.scenario.visible});
  assert.equal(mcl.length,6);assert.ok(mcl.some(l=>l.kind==='wrong'));
  const cues=G('deriveCues')(mc.scenario.visible,STEPS,'key');
  assert.ok(cues.length>10);
  const steps=new Set();for(const c of cues){
    assert.ok(!steps.has(c.step)||c.key===20&&/incenses the Priest/.test(c.text));
    steps.add(c.step);
  }
  for(const level of ['guided','choice','timed','expert']){
    const cd=G('cueDecision')(cues[3],level,mc.scenario.visible,1);
    assert.ok(cd.options.some(o=>o.correct));
    assert.ok(G('checkAnswer')(cd,cues[3].correctRoles[0]));
  }
  // simultaneous candle-bearers both count as right
  const twin=G('deriveCues')(mc.scenario.visible,STEPS,'all').find(c=>c.correctRoles.includes('C1')&&c.correctRoles.includes('C2'));
  assert.ok(twin,'candle-bearers act together');
}

// ---- sound cues and the book ----
{
  setup('P',{bells:{start:true}});
  let cues=G('deriveSoundCues')(STEPS,G('stepStart'));
  assert.equal(cues.filter(c=>c.type==='sacristyBell').length,1);
  assert.ok(cues.filter(c=>c.type==='bell').length>=2);
  assert.ok(cues.some(c=>c.type==='thurible'&&c.swings>=2));
  for(let i=1;i<cues.length;i++)assert.ok(cues[i].time>=cues[i-1].time);
  // The sacristy bell sounds as a question opens just before the procession moves off.
  const start=G('stepStart');
  const bell=G('preProcessionBell')(cues,0,start[1]);
  assert.equal(bell?.type,'sacristyBell');
  assert.equal(G('preProcessionBell')(cues,start[1]+1,start[1]),null,'not for later questions');
  assert.equal(G('preProcessionBell')(cues,bell.until+.5,start[1]),null,'not once the bell has passed');
  bell.rung=true;
  assert.equal(G('preProcessionBell')(cues,0,start[1]),null,'rings only once');
  G('rewindCues')(cues,0);
  assert.equal(G('preProcessionBell')(cues,0,start[1]),bell,'going back lets it ring again');
  setup('P',{incense:false,bells:{start:false,epiclesis:false,elevation:false}});
  cues=G('deriveSoundCues')(STEPS,G('stepStart'));
  assert.equal(cues.filter(c=>c.type!=='silence').length,0,'no bells or thurible');
  assert.ok(cues.some(c=>c.type==='silence'),'silences are marked with a soft sound');
  setup('P',{gloria:false});
  const book=G('buildBook')('P');
  assert.ok(book.length>=4);
  const sections=book.flatMap(p=>p.sections);
  assert.ok(sections.some(s=>!s.today),'omitted texts are kept, marked not used today');
  const line=G('deriveDuties')('P').find(d=>d.type==='say');
  assert.ok(G('findInBook')(book,line.text));
}

// ---- pre-Mass tasks ----
{
  for(const role of ['P','D','S','X','C1','T','L','MC','PEW']){
    const {options}=setup(role,{});
    const tasks=G('preMassTasks')(role,options);
    assert.ok(tasks.length>=1,role);
    for(const t of tasks)if(t.options.length)assert.equal(t.options.filter(o=>o.correct).length,1,role+' '+t.id);
  }
  {
    const {options}=setup('S',{});
    const line=G('preMassTasks')('S',options,G('serverTeam')(5),G('starts')[0].pos.S).find(t=>t.id==='line');
    assert.equal(line.places[0],'serverBench','the book server waits at the bench, not in the procession');
    assert.ok(G('checkAnswer')({...line,level:'expert'},[720,60]));
    assert.ok(!G('checkAnswer')({...line,level:'expert'},[500,770]));
    const back=G('preMassTasks')('X',options,G('serverTeam')(5),G('starts')[0].pos.X).find(t=>t.id==='line');
    assert.ok(G('checkAnswer')(back,[500,730]));
  }
  for(const role of ['P','D','S','T','L','MC','PEW','SAC']){
    const {options}=setup(role,{});
    const tasks=G('postMassTasks')(role,options);
    if(role==='SAC'){assert.equal(tasks.length,0);continue;}
    for(const t of tasks)assert.equal(t.options.filter(o=>o.correct).length,1,role+' '+t.id);
    if(tasks[0].kind==='place')assert.ok(G('checkAnswer')(tasks[0],[1110,150]),'sacristy floor click');
  }
  const {options}=setup('MC',{});
  const order=G('procOrder')(options,G('serverTeam')(5));
  assert.equal(order[0],'Thurifer');assert.equal(order[order.length-1],'Priest');
  assert.equal(G('placeFor')([500,58],'P').id,'home');
  assert.equal(G('placeFor')([860,128]).id,'credence');
  assert.equal(G('placeFor')([1100,160]).id,'sacristy');
  const route=G('routeBetween')([300,500],[700,100]);
  assert.ok(route.length>1);
}
// ---- watch level, questions off ----
{
  const levels=G('GAME_LEVELS');
  assert.equal(Object.keys(levels)[0],'watch');assert.ok(levels.watch.watch);
  assert.ok(G('isGuided')('watch'));assert.ok(G('isGuided')('guided'));assert.ok(!G('isGuided')('choice'));
  const {options,scenario}=setup('P',{lapses:true});
  same(G('planLapses')({playerRole:'P',level:'watch',seed:4,visible:scenario.visible}),[],'no lapses when watching');
  const auto=G('autoAnswer'),check=G('checkAnswer');
  for(const level of ['choice','expert','timed'])for(const role of ['P','S','T','L','D']){
    const {options:o}=setup(role,{});
    const duties=G('deriveDuties')(role,STEPS,o);
    for(const duty of duties){
      const d=G('buildDecision')(duty,level,7,duties);
      assert.ok(check(d,auto(d)),'autoAnswer must be correct: '+role+' '+level+' '+d.title);
    }
  }
  const items=G('sacristanSetup')(options,scenario.team||[]);
  same(auto({input:'checklist',items}),items.filter(i=>i.needed).map(i=>i.id));
  assert.equal(auto({kind:'nudge',correctRoles:['C1'],options:[]}),'C1');
}

// ---- crucifix and processional-cross placement ----
{
  const CP=G('CRUCIFIX_PLACES'),CS=G('CROSS_STANDS'),inc=G('incensedCross'),circ=G('altarCircuit');
  for(const crucifix of Object.keys(CP))for(const crossStand of Object.keys(CS)){
    const c=inc({crucifix,crossStand});
    assert.equal(c.kind,CP[crucifix].nearAltar?'crucifix':'processional',crucifix);
    if(c.kind==='processional')same(c.at,CS[crossStand].at);
    const circuit=circ(c.stop);
    assert.notEqual(circuit.end,'FL','circuit must not end where it began');
    assert.ok(circuit.path.length>=4);
    for(const incense of [true,false])for(const serverCount of [1,3,5]){
      const {options,scenario}=setup('P',{crucifix,crossStand,incense,serverCount});
      void scenario;
      const stand=STEPS.find(s=>s.key===39)?.props?.cross?.find(e=>e.at);
      if(stand&&serverCount>=2)same(stand.at,CS[crossStand].at,'cross returns to its stand');
      const step=STEPS.find(s=>s.key===2);
      if(!options.incense){assert.ok(!step,'no incensing step without incense');continue;}
      same(step.cross.at,c.at);
      const holders=step.props.thurible.map(e=>e.by);
      assert.equal(holders[0],'P');assert.notEqual(holders[1],'P','thurible returned');
      assert.ok(step.acts.P.some(a=>/incenses the cross/.test(a[0])));
    }
  }
  // GAME_PLACES follows the stand; the incensing spot wins over the washing stand.
  const cross=G('setCrossPlaces')({crucifix:'none',crossStand:'left'});
  assert.equal(cross.kind,'processional');
  assert.equal(G('placeFor')(cross.stop).id,'beforeCross');
  same(G('GAME_PLACES').find(p=>p.id==='crossStand').at,[330,142]);
  G('setCrossPlaces')({crucifix:'wall',crossStand:'right'});
  assert.equal(G('GAME_PLACES').filter(p=>p.id==='beforeCross').length,1);
  const norm=G('normaliseGameOptions')('P',{crucifix:'bogus',crossStand:'nowhere'}).options;
  assert.equal(norm.crucifix,'wall');assert.equal(norm.crossStand,'right');
}

// ---- symbols ----
{
  const I=G('GameIcons');
  assert.equal(I.iconFor('Ring the bell'),'bell');
  assert.equal(I.iconFor('Cruet of wine'),'cruets');
  same(I.targetFor('Incense the crucifix'),{cross:true});
  same(I.targetFor('Chalice with purificator'),{prop:'chalice'});
  assert.equal(I.iconFor('Thurifer','role'),'person');
  for(const [,icon] of I.RULES)assert.ok(I.PATHS[icon],'icon '+icon+' has a drawing');
  assert.match(I.svg('bell'),/^<svg[^>]*>.*<\/svg>$/s);
  for(const item of G('sacristanSetup')(setup('SAC',{}).options,[]))assert.ok(I.iconFor(item.name),'icon for '+item.name);
}
// ---- round 3: the Sign of the Cross is its own decision, not hidden behind the walk to the chair ----
{
  const {options}=setup('P',{});
  const key=G('selectDecisionDuties')(G('deriveDuties')('P',STEPS,options),'key');
  const index=STEPS.findIndex(s=>s.title==='Sign of the Cross');
  const greeting=STEPS.findIndex(s=>s.title==='Greeting');
  assert.ok(index>=0&&index<greeting,'the Sign of the Cross comes before the Greeting');
  const here=key.filter(d=>d.step===index);
  assert.ok(here.some(d=>d.type==='move'),'moves to the chair');
  assert.ok(here.some(d=>d.type==='act'&&/signs/.test(d.text)),'signs himself');
  assert.ok(here.some(d=>d.type==='say'&&/Father/.test(d.text)),'speaks the words before the Greeting');
  const actions=key.filter(d=>d.type!=='move'&&d.type!=='posture'&&!(d.key===20&&/incenses the Priest|incenses the people/.test(d.text)));
  assert.equal(new Set(actions.map(d=>d.step+':'+d.type)).size,actions.length,'one gesture and spoken line at each key moment');
}

// ---- round 3: season colours ----
{
  const day=d=>JSON.parse(JSON.stringify(run('liturgicalDay(new Date('+JSON.stringify(d+'T12:00:00')+'))')));
  assert.equal(day('2025-12-07').colour,'purple');
  assert.equal(day('2025-12-14').colour,'rose');
  assert.equal(day('2026-02-22').colour,'purple');
  assert.equal(day('2026-03-15').colour,'rose');
  assert.equal(day('2026-03-29').colour,'red');
  assert.equal(day('2026-04-05').colour,'white');
  assert.equal(day('2026-05-24').colour,'red');
  assert.equal(day('2026-08-02').colour,'green');
  assert.equal(day('2026-01-11').season,'Christmas');
  assert.equal(day('2026-11-22').colour,'white');
  assert.equal(run('easterSunday(2026).toDateString()'),'Sun Apr 05 2026');
  assert.equal(run('easterSunday(2025).toDateString()'),'Sun Apr 20 2025');
  assert.equal(run('nextSunday(new Date(2026,9,14)).toDateString()'),'Sun Oct 18 2026');
  assert.equal(run('nextSunday(new Date(2026,9,18)).toDateString()'),'Sun Oct 18 2026');
}
// ---- parish ministries and fair decisions ----
{
  const {options,scenario}=setup('P',{readerCount:2,emhc:true,reservedCommunion:true,collection:true,lectorProcession:false});
  assert.ok(scenario.visible.has('L2')&&scenario.visible.has('E')&&scenario.visible.has('U'));
  same(G('starts')[0].pos.L,G('HOME').L);
  assert.ok(!STEPS.find(s=>s.key===0).mv.L);
  const second=STEPS.find(s=>s.key===11);
  assert.ok(second.say.some(([role])=>role==='L2'));
  assert.ok(!second.say.some(([role])=>role==='L'));
  const cues=G('deriveCues')(scenario.visible,STEPS,'key');
  assert.ok(cues.some(c=>c.key===17.5&&c.correctRoles.includes('U')&&/begins/.test(c.text)));
  const incensing=STEPS.find(s=>s.key===20);
  const priest=incensing.acts.D.find(([text])=>text==='incenses the Priest');
  const people=incensing.acts.D.find(([text])=>text==='incenses the people');
  assert.ok(priest[2]<people[1]);
  assert.equal(G('propAt')(STEPS.indexOf(incensing),'thurible',.94).by,'D','minister retains thurible until the people have been incensed');
  assert.ok(cues.some(c=>c.key===20&&c.text==='incenses the Priest'));
  const communion=STEPS.find(s=>s.key===35);
  assert.ok(communion.mv.E[0].a>communion.acts.P.find(([text])=>text==='receives Communion')[2]);
  assert.ok(communion.acts.E.some(([text])=>/from the Priest/.test(text)));
  const reserve=STEPS.find(s=>s.key===36);
  assert.ok(reserve.acts.D.some(([text])=>/reposes/.test(text)));
  assert.ok(!reserve.acts.E);
  assert.ok(!STEPS.some(s=>s.key===34.5)&&communion.acts.D.some(([text])=>/opening the tabernacle/.test(text)),'reserved hosts are fetched during Communion');
  for(const key of [38,39,40])assert.equal(STEPS.find(s=>s.key===key).posture,'stand');
  assert.ok(STEPS.find(s=>s.key===32).dur>=20);
  const duties=G('deriveDuties')('P',STEPS,options);
  const homily=duties.find(d=>d.type==='homily');
  for(const level of ['watch','guided','choice','timed','expert']){
    const d=G('buildDecision')(homily,level,1,duties);
    for(const target of [G('AMBO'),G('CHAIR')])assert.ok(G('checkAnswer')(d,target));
    assert.ok(G('checkAnswer')(d,'the ambo'));
    assert.ok(G('checkAnswer')(d,"the celebrant's chair"));
  }
  G('chooseHomilyPlace')(G('AMBO'));
  const index=STEPS.findIndex(s=>s.key===14);
  same(G('actorAt')(index,'P',.5),G('AMBO'));
  G('chooseHomilyPlace')(G('CHAIR'));
  same(G('actorAt')(index,'P',.5),G('CHAIR'));
  const nudge=G('nudgeDecision')({id:'test',role:'S',expected:'ring the bell',title:'Elevation'},'expert',scenario.visible);
  assert.match(nudge.prompt,/ring the bell/);
  for(const duty of duties.filter(d=>d.type==='move'&&['altarP','altarD','altarFront','altarRight','altarLeft','altar'].includes(d.place))){
    const d=G('buildDecision')(duty,'choice',1,duties);
    for(const option of d.options.filter(o=>!o.correct))assert.ok(G('distance')(option.at,duty.to)>100);
  }
  for(const role of ['L2','U','E']){
    const config=setup(role,{deacon:false,lector:false,secondReading:false});
    assert.ok(config.scenario.visible.has(G('GAME_ROLES')[role].actor));
    assert.ok(G('deriveDuties')(role,STEPS,config.options).length>0);
    const tasks=G('preMassTasks')(role,config.options,config.scenario.team,G('HOME')[role]);
    assert.ok(tasks.some(task=>task.id==='line'&&task.target[1]>310));
    assert.ok(!G('postMassTasks')(role,config.options).some(task=>task.id==='where'));
  }
  for(let mask=0;mask<32;mask++){
    const config=setup('P',{deacon:!!(mask&1),lectorProcession:!!(mask&2),readerCount:2,
      emhc:!!(mask&4),reservedCommunion:!!(mask&8),giftsProcession:!!(mask&16),incense:!!(mask&2)});
    for(let i=0;i<STEPS.length;i++)for(const u of [0,.5,1]){
      const pos=Object.fromEntries(Object.keys(G('ACTORS')).map(role=>[role,G('actorAt')(i,role,u)]));
      for(const p of Object.values(pos))assert.ok(p.every(Number.isFinite));
      for(const name of Object.keys(G('PROP_DEF'))){
        const state=G('propAt')(i,name,u,pos);
        assert.ok(G('resolveProp')(state,pos,name).every(Number.isFinite));
        if(state.by&&!state.h)assert.ok(config.scenario.visible.has(state.by),name+' has a visible holder');
      }
    }
  }
  assert.equal(G('nextTimerAllowance')(0,true),5);
  assert.equal(G('nextTimerAllowance')(30,true),30);
  assert.equal(G('nextTimerAllowance')(10,false),10);
  const stops=[{time:10,done:true},{time:20},{time:30}];
  same(G('nextQuestionStop')(stops,12,100),stops[1]);
  assert.equal(G('nextQuestionStop')(stops,12,5),null);
}
// ---- round 5: Deacon Communion, sacristan opening, cupboard and hints ----
{
  const says=(scenario,role,text)=>G('STEPS').some(s=>(s.say||[]).some(([r,t])=>r===role&&t===text));
  let {options,scenario}=setup('P',{deacon:true});
  assert.equal(options.deaconCommunion,true);
  assert.ok(says(scenario,'D','The Body of Christ.'),'the Deacon distributes Communion by default');
  ({scenario}=setup('P',{deacon:true,deaconCommunion:false}));
  assert.ok(!says(scenario,'D','The Body of Christ.'));
  ({options}=setup('SAC',{}));
  assert.equal(options.openChurch,true);
  const opening=G('sacristanOpening')();
  same(opening.map(t=>t.id),['unlock','enter','lights','openMain']);
  assert.equal(opening[0].correct,'the outside door of the sacristy');
  assert.equal(opening[3].correct,'the main doors, from the inside');
  for(const task of opening){
    assert.equal(task.options.filter(o=>o.correct).length,1,task.id);
    assert.equal(task.options.find(o=>o.correct).label,task.correct,task.id);
    if(task.kind==='place')assert.ok(task.target,task.id+' has a target');
  }
  const items=G('sacristanSetup')(options);
  const ordered=G('cupboardOrder')(items);
  assert.equal(ordered.length,items.length);
  same(new Set(ordered.map(i=>i.id)).size,items.length);
  const firstOther=ordered.findIndex(i=>i.places[0]!=='sacristy');
  assert.ok(ordered.slice(firstOther).every(i=>i.places[0]!=='sacristy'),'vestments and sacristy things come first');
  assert.equal(G('hintDelay')('guided'),0);
  assert.ok(G('hintDelay')('choice')>0&&G('hintDelay')('expert')>G('hintDelay')('choice'));
  const places=G('GAME_PLACES');
  assert.ok(places.some(p=>p.id==='sacristyDoor')&&places.some(p=>p.id==='mainDoors'));
  const nudge=G('nudgeDecision')({id:'x',role:'C2',expected:'lights the candle'},'choice',new Set(['P','C1','C2','S']));
  same(nudge.options.map(o=>o.label),['Candle-bearer 1','Candle-bearer 2','Altar server']);
  assert.equal(nudge.options.find(o=>o.correct).role,'C2');
}
// ---- offline materials and reversible detail ----
{
  const {SURFACE_FINISHES,surfaceTextureSize,surfaceSample,surfaceRoughness,surfaceNormal}=require('./mass-materials.js');
  const {GRAPHICS_PROFILES,GraphicsDetail}=require('./mass-graphics.js');
  assert.equal(surfaceTextureSize(GRAPHICS_PROFILES.low),0);
  assert.equal(surfaceTextureSize(GRAPHICS_PROFILES.standard),256);
  assert.equal(surfaceTextureSize(GRAPHICS_PROFILES.high),512);
  for(const id of ['ultra','realistic','cinematic'])assert.equal(surfaceTextureSize(GRAPHICS_PROFILES[id]),1024,id+' textures');
  assert.equal(surfaceTextureSize({id:'high',textures:true}),512,'older saved profiles keep their size');
  for(let i=0;i<40;i++){
    const sample=surfaceSample('marble',(i+.3)/40,(i*11+.7)/40),r=surfaceRoughness('marble',sample);
    assert.ok(r>=.05&&r<=1,'roughness in range');
  }
  assert.ok(surfaceRoughness('marble',{value:.72,height:.18})>surfaceRoughness('marble',{value:.96,height:.5})+.2,'joints are duller than polished marble');
  {
    const n=4,flat=new Float32Array(n*n).fill(.5);
    assert.deepEqual(surfaceNormal(flat,n,1,2,1),[0,0,1],'flat relief faces outward');
    const ramp=new Float32Array(n*n).map((_,i)=>(i%n)*.01);
    const tilt=surfaceNormal(ramp,n,1,1,1);
    assert.ok(tilt[0]<0&&Math.abs(tilt[1])<1e-9,'normal leans away from rising relief');
    assert.ok(Math.abs(Math.hypot(...tilt)-1)<1e-9,'unit normal');
    const rows=new Float32Array(n*n).map((_,i)=>Math.floor(i/n)*.01);
    assert.ok(surfaceNormal(rows,n,1,1,1)[1]>0,'relief rising down the canvas tilts up (texture v runs upwards)');
    assert.deepEqual(surfaceNormal(ramp,n,0,1,1),surfaceNormal(ramp,n,0,1,1),'deterministic');
  }
  assert.ok(SURFACE_FINISHES.gold.metalness>.5);
  assert.ok(SURFACE_FINISHES.marble.roughness<SURFACE_FINISHES.sandstone.roughness);
  for(const kind of Object.keys(SURFACE_FINISHES)){
    const values=new Set();
    for(let i=0;i<24;i++){
      const u=(i+.37)/24,v=(i*7+.61)/24;
      const sample=surfaceSample(kind,u,v);
      assert.deepEqual(sample,surfaceSample(kind,u,v),'deterministic '+kind);
      assert.ok(sample.value>=0&&sample.value<=1&&sample.height>=0&&sample.height<=1);
      for(const periodic of [surfaceSample(kind,u+1,v),surfaceSample(kind,u,v+1)]){
        assert.ok(Math.abs(periodic.value-sample.value)<1e-10,'seamless '+kind);
        assert.ok(Math.abs(periodic.height-sample.height)<1e-10,'seamless bump '+kind);
      }
      values.add(sample.value.toFixed(5));
    }
    assert.ok(values.size>8,'visible variation in '+kind);
  }
  assert.throws(()=>surfaceSample('invalid',0,0),/Unknown surface/);
  let installed=0,removed=0;
  GraphicsDetail.addTextureProvider(()=>{installed++;return ()=>removed++;});
  GraphicsDetail.applyTextureProviders({},true);
  GraphicsDetail.applyTextureProviders({},true);
  assert.equal(installed,1,'providers install only once');
  GraphicsDetail.applyTextureProviders({},false);
  assert.equal(removed,1,'providers release High-only resources');
  GraphicsDetail.applyTextureProviders({},false);
  GraphicsDetail.applyTextureProviders({},true);
  assert.equal(installed,2);
  GraphicsDetail.applyTextureProviders({},false);
  GraphicsDetail.providers.length=0;

  const THREE=require('./vendor/three.min.js');
  const canvases=[];
  const ctx=vm.createContext({THREE,document:{createElement:()=>{
    const canvas={getContext:()=>({
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData:image=>{canvas.image=image;}
    })};
    canvases.push(canvas);return canvas;
  }}});
  vm.runInContext(fs.readFileSync('mass-materials.js','utf8'),ctx);
  const surfaces=vm.runInContext('ChurchMaterials',ctx);
  surfaces.reflection=function(sceneReflection){return sceneReflection&&this.sceneProbe?this.sceneProbe:null;};
  const scene=new THREE.Scene(),renderer={capabilities:{getMaxAnisotropy:()=>2}};
  const base=new THREE.MeshStandardMaterial({color:'#e5d7bc',roughness:.78});
  const floor=new THREE.Mesh(new THREE.BoxGeometry(22,.34,7.5),base);
  scene.add(floor);
  surfaces.assign(floor,'marble');
  assert.equal(floor.material,base,'Low retains untextured base');
  const pos=floor.geometry.attributes.position,uv=floor.geometry.attributes.uv;
  for(let i=0;i<uv.count;i++)if(floor.geometry.attributes.normal.getY(i)>.5){
    assert.ok(Math.abs(uv.getX(i)-pos.getX(i)/1.5)<1e-6);
    assert.ok(Math.abs(uv.getY(i)-pos.getZ(i)/1.5)<1e-6,'square slabs use physical dimensions');
  }
  surfaces.configure(scene,renderer,GRAPHICS_PROFILES.standard);
  const standard=floor.material;
  assert.equal(standard.map.image.width,256);
  assert.equal(standard.map.encoding,THREE.sRGBEncoding);
  assert.equal(standard.bumpMap.encoding,THREE.LinearEncoding);
  assert.equal(standard.map.anisotropy,2,'anisotropy bounded by GPU support');
  assert.equal(standard.map.wrapS,THREE.RepeatWrapping);
  assert.equal(base.map,null,'shared colour material is never mutated');
  assert.ok(new Set(canvases[0].image.data).size>16,'texture contains actual pixel detail');
  surfaces.configure(scene,renderer,GRAPHICS_PROFILES.high);
  assert.equal(floor.material.map.image.width,512);
  floor.userData.fadeMaterial=floor.material.clone();
  floor.material=floor.userData.fadeMaterial;
  surfaces.configure(scene,renderer,GRAPHICS_PROFILES.low);
  assert.equal(floor.material,floor.userData.fadeMaterial,'active first-person fade survives switches');
  assert.equal(floor.material.map,null);
  assert.equal(floor.material.opacity,.22);
  assert.equal(floor.userData.solidMaterial,base);
  surfaces.configure(scene,renderer,GRAPHICS_PROFILES.standard);
  assert.equal(floor.userData.solidMaterial,standard);
  assert.equal(floor.material.map,standard.map);
  floor.material=floor.userData.solidMaterial;
  for(const profile of Object.values(GRAPHICS_PROFILES))surfaces.configure(scene,renderer,profile);
  const count=surfaces.materials.size;
  for(let i=0;i<5;i++)for(const profile of Object.values(GRAPHICS_PROFILES))surfaces.configure(scene,renderer,profile);
  assert.equal(surfaces.materials.size,count,'switching reuses cached materials');
  assert.equal(surfaces.textures.size,3,'one texture set per recipe and resolution');
  surfaces.configure(scene,renderer,GRAPHICS_PROFILES.ultra);
  const ultra=floor.material;
  assert.equal(ultra.type,'MeshPhysicalMaterial','Ultra clear-coats polished marble');
  assert.equal(ultra.clearcoat,SURFACE_FINISHES.marble.coat);
  assert.equal(ultra.map.image.width,1024);
  assert.equal(ultra.normalMap.image.width,1024);
  assert.equal(ultra.roughnessMap.image.width,1024);
  assert.equal(ultra.bumpMap,null,'normal map replaces the bump map');
  assert.equal(ultra.roughness,1,'roughness comes from the map');
  assert.equal(ultra.normalMap.encoding,THREE.LinearEncoding);
  assert.equal(ultra.map.anisotropy,2,'anisotropy still bounded by GPU support');
  assert.ok(ultra.color.equals(standard.color),'same colour in every textured level');
  assert.equal(GRAPHICS_PROFILES.realistic.textureSize,GRAPHICS_PROFILES.ultra.textureSize);
  surfaces.configure(scene,renderer,GRAPHICS_PROFILES.cinematic);
  assert.equal(floor.material,ultra,'levels above Ultra share its materials');
  const probe=new THREE.Texture();
  surfaces.setEnvironment(probe);
  assert.equal(ultra.envMap,probe,'captured church reflection reaches Ultra materials');
  assert.equal(standard.envMap,null,'lower levels keep the painted reflection');
  surfaces.setEnvironment(null);
  assert.equal(ultra.envMap,null);
  floor.userData.fadeMaterial=floor.material.clone();
  floor.material=floor.userData.fadeMaterial;
  surfaces.configure(scene,renderer,GRAPHICS_PROFILES.standard);
  assert.equal(floor.material,floor.userData.fadeMaterial,'fade survives a change of material type');
  assert.equal(floor.material.type,'MeshStandardMaterial');
  assert.equal(floor.material.map,standard.map);
  assert.equal(floor.material.opacity,.22);
  surfaces.configure(scene,renderer,GRAPHICS_PROFILES.ultra);
  assert.equal(floor.material.type,'MeshPhysicalMaterial');
  assert.equal(floor.material.transparent,true);
  assert.equal(floor.userData.solidMaterial,ultra);
  floor.material=floor.userData.solidMaterial;
  surfaces.configure(scene,renderer,GRAPHICS_PROFILES.standard);
  const late=new THREE.Mesh(new THREE.BoxGeometry(2,.1,.5),base);
  scene.add(late);surfaces.assign(late,'wood');
  assert.ok(late.material.map,'new scene extras inherit the current profile');
  delete late.userData.surfaceType;late.material=base;
  surfaces.configure(scene,renderer,GRAPHICS_PROFILES.low);
  surfaces.configure(scene,renderer,GRAPHICS_PROFILES.standard);
  assert.equal(late.material,base,'disabled cupboard objects remain grey');
  surfaces.assign(floor,'slate',base);
  assert.equal(floor.userData.surfaceType,'slate');
  surfaces.configure(scene,renderer,GRAPHICS_PROFILES.low);
  assert.equal(floor.material,base,'appearance changes retain an untextured fallback');
}
// ---- realistic rendering (mass-realism.js): helpers, glow, smoother curves, candlelight and light shafts ----
{
  const THREE=require('./vendor/three.min.js');
  const R=require('./mass-realism.js');
  const {GRAPHICS_PROFILES:P}=require('./mass-graphics.js');
  const kernel=R.aoKernel(12);
  assert.equal(kernel.length,12);
  assert.deepEqual(R.aoKernel(12),kernel,'deterministic occlusion kernel');
  for(const [x,y,z] of R.aoKernel(24)){
    const length=Math.hypot(x,y,z);
    assert.ok(z>0&&length>=.1-1e-9&&length<=1+1e-9,'samples stay inside the hemisphere');
  }
  const lengths=kernel.map(k=>Math.hypot(...k));
  assert.ok(Math.min(...lengths)<.2&&Math.max(...lengths)>.8,'kernel reaches near and far');
  let low=Infinity,high=-Infinity;
  for(let t=0;t<30;t+=.013)for(let i=0;i<10;i++){const f=R.candleFlicker(t,i);low=Math.min(low,f);high=Math.max(high,f);}
  assert.ok(low>=.86&&high<=1.14&&high-low>.15,'candles flicker gently');
  assert.notEqual(R.candleFlicker(1,0),R.candleFlicker(1,1),'flames flicker out of step');
  const points=[{x:3,y:0,z:0},{x:1,y:0,z:0},{x:-1,y:0,z:0},{x:0,y:2,z:0}],origin={x:0,y:0,z:0};
  assert.deepEqual(R.nearestIndices(points,origin,3),[1,2,3],'ties keep the lower index');
  assert.deepEqual(R.nearestIndices(points,origin,9),[1,2,3,0]);
  assert.deepEqual(R.nearestIndices(points,origin,0),[]);
  const size=(...args)=>{const s=R.postTargetSize(...args);return [s.width,s.height];};
  assert.deepEqual(size(1920,1080,1),[1920,1080]);
  assert.deepEqual(size(1920,1080,2,R.REALISM_MAX_PIXELS),[3840,2160],'Cinematic renders four times the pixels');
  assert.deepEqual(size(2560,1440,2,R.REALISM_MAX_PIXELS),[3840,2160],'supersampling capped at 4K pixels');
  assert.deepEqual(size(5120,2880,2,R.REALISM_MAX_PIXELS),[5120,2880],'never below the screen itself');
  assert.deepEqual(size(5120,2880,2,Infinity,4096),[4096,2304],'within the largest texture allowed');
  assert.deepEqual(size(0,0,2),[2,2]);
  for(const x of [0,.002,.04,.18,.5,1])assert.ok(Math.abs(R.linearToSRGB(R.srgbToLinear(x))-x)<1e-9);
  assert.deepEqual(R.acesFilmic([0,0,0]),[0,0,0]);
  assert.ok(R.acesFilmic([1e4,1e4,1e4]).every(c=>c>.999),'highlights roll off to white');
  let previous=-1;
  for(let v=0;v<=8;v+=.25){
    const [r,g,b]=R.acesFilmic([v,v,v],.95);
    assert.ok(Math.abs(r-g)<1e-3&&Math.abs(g-b)<1e-3,'grey stays grey');
    assert.ok(r>=previous,'brighter in, brighter out');previous=r;
  }
  for(const colour of [[0xcc/255,0xd9/255,0xde/255],[.1,.2,.3],[.95,.9,.8]]){
    const back=R.acesFilmic(R.displayToLinear(colour,.95),.95).map(R.linearToSRGB);
    back.forEach((c,i)=>assert.ok(Math.abs(c-colour[i])<.002,'background colour survives tone mapping'));
  }
  assert.ok(R.acesFilmic(R.displayToLinear([0,0,0])).every(c=>c<.001),'black stays black');
  const shape=geometry=>[geometry.type,geometry.parameters];
  assert.deepEqual(R.smoothParameters(...shape(new THREE.SphereGeometry(.04,10,8))),[.04,24,16,0,Math.PI*2,0,Math.PI]);
  assert.deepEqual(R.smoothParameters(...shape(new THREE.CylinderGeometry(.045,.045,.28,12))),[.045,.045,.28,24,1,false,0,Math.PI*2]);
  assert.deepEqual(R.smoothParameters(...shape(new THREE.TorusGeometry(.3,.024,6,18))),[.3,.024,12,48,Math.PI*2]);
  for(const kept of [new THREE.SphereGeometry(1,24,16),new THREE.SphereGeometry(1,6,4),new THREE.CylinderGeometry(1,1,1,4),
    new THREE.CylinderGeometry(1,1,1,32),new THREE.TorusGeometry(1,.1,4,6),new THREE.BoxGeometry(1,1,1)])
    assert.equal(R.smoothParameters(...shape(kept)),null,kept.type+' keeps its intended shape');
  assert.equal(R.smoothParameters('SphereGeometry',undefined),null);
  for(const kind of Object.keys(R.REALISM_GLOW))assert.ok(R.glowIntensity(kind,true)>R.glowIntensity(kind,false)&&R.glowIntensity(kind,false)>0,kind);
  assert.equal(R.glowIntensity('table',true),0);
  assert.equal(R.shaftAlpha(0,.5),0);assert.equal(R.shaftAlpha(1,.5),0);assert.equal(R.shaftAlpha(.5,1),0);
  assert.equal(R.shaftAlpha(.5,0),0,'beams fade in from the glass');
  let peak=0;
  for(let u=0;u<=1;u+=.05)for(let a=0;a<=1;a+=.05){const s=R.shaftAlpha(u,a);assert.ok(s>=0&&s<=1);peak=Math.max(peak,s);}
  assert.ok(peak>.8);
  assert.ok(R.shaftAlpha(.5,.05)<.1,'the glass keeps its colours under the beam');
  assert.ok(R.shaftAlpha(.5,.35)>R.shaftAlpha(.5,.1)&&R.shaftAlpha(.5,.35)>R.shaftAlpha(.5,.8),'beams fade in, then towards the floor');

  const clock={t:0},logs=[];
  const sandbox=vm.createContext({THREE,performance:{now:()=>clock.t*1000},console:{info:m=>logs.push(m),warn:m=>logs.push(m)}});
  vm.runInContext(fs.readFileSync('mass-realism.js','utf8'),sandbox);
  const realism=vm.runInContext('SceneRealism',sandbox);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  const renderer={capabilities:{isWebGL2:false},extensions:{has:()=>false},toneMapping:THREE.ACESFilmicToneMapping,compile(){}};
  const base=new THREE.MeshStandardMaterial({color:'#ffbf50'});
  const flame=(x,parent=scene)=>{
    const m=new THREE.Mesh(new THREE.SphereGeometry(.04,10,8),base);
    m.position.set(x,1,0);m.userData.glow='flame';parent.add(m);return m;
  };
  const near=flame(1),far=flame(30),candle=new THREE.Group();
  candle.visible=false;scene.add(candle);flame(.5,candle);
  const faded=flame(2);
  faded.userData.solidMaterial=base;faded.userData.fadeMaterial=base.clone();faded.material=faded.userData.fadeMaterial;
  const moved=new THREE.Mesh(new THREE.SphereGeometry(.1,10,8).translate(0,1,0),base),block=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),base);
  scene.add(moved,block);
  const windows=new THREE.Group();
  for(const x of [-4,4]){
    const win=new THREE.Group(),glass=new THREE.Mesh(new THREE.BoxGeometry(1.1,2.3,.06),new THREE.MeshStandardMaterial({color:'#9fc3c8'}));
    win.position.set(x,3.1,-10.5);glass.userData.glow='window';win.add(glass);windows.add(win);
  }
  scene.add(windows);
  const coarse=near.geometry,children=scene.children.length;
  const context={scene,renderer,camera,THREE,overlay:[],windows:()=>windows,walls:()=>[],dynamic:()=>[]};
  assert.equal(realism.active(),false);
  realism.configure(context,P.high);
  assert.equal(realism.active(),false,'High keeps the plain renderer');
  assert.equal(near.material,base);
  realism.configure(context,P.ultra);
  assert.equal(realism.active(),true);
  assert.notEqual(near.material,base);
  const linear=base.color.clone().convertSRGBToLinear();
  assert.ok(near.material.emissive.equals(linear),'flames glow in their own (linearised) colour');
  assert.equal(near.material.emissiveIntensity,R.glowIntensity('flame',false));
  assert.equal(far.material,near.material,'one glow material per colour and strength');
  assert.ok(near.material.color.equals(linear),'flames keep their full colour');
  assert.notEqual(base.color.getHexString(),near.material.color.getHexString(),'the shared colour stays in sRGB');
  const glass=windows.children[0].children[0];
  assert.ok(glass.material.emissive.equals(new THREE.Color('#9fc3c8').convertSRGBToLinear())&&glass.material.color.r<.2*glass.material.emissive.r,
    'stained glass shines by its own light rather than the room lamps');
  assert.equal(base.emissive.getHex(),0,'shared colour material is never mutated');
  assert.equal(faded.material,faded.userData.fadeMaterial,'a faded figure stays see-through');
  assert.equal(faded.userData.solidMaterial,near.material,'and glows again when it returns');
  assert.equal(near.geometry.parameters.widthSegments,24,'coarse spheres are smoothed');
  assert.equal(moved.geometry.parameters.widthSegments,10,'reshaped geometry is left alone');
  assert.equal(block.geometry.type,'BoxGeometry');
  assert.equal(scene.children.length,children,'Ultra adds no lights or beams');
  assert.equal(renderer.toneMapping,THREE.ACESFilmicToneMapping);

  const realistic={...P.realistic,reflections:false};
  realism.configure(context,realistic);
  realism.configure(context,realistic);
  assert.equal(logs.filter(m=>/WebGL 2/.test(m)).length,1,'without WebGL 2 it falls back once, quietly');
  assert.equal(renderer.toneMapping,THREE.ACESFilmicToneMapping);
  const lights=[];
  scene.traverse(o=>{if(o.isPointLight)lights.push(o);});
  assert.equal(lights.length,P.realistic.lights,'fixed pool of candle lights');
  let draws=0;
  clock.t=5;
  realism.render(()=>{draws++;});
  assert.equal(draws,1);
  assert.equal(lights.filter(l=>l.intensity>0).length,3,'one light per visible flame; put-away hand candles stay dark');
  assert.ok(lights.some(l=>l.intensity>0&&Math.abs(l.position.x-1)<1e-9&&Math.abs(l.position.y-1.06)<1e-9),'light sits just above its flame');
  candle.visible=true;clock.t=7;
  realism.render(()=>{});
  assert.equal(lights.filter(l=>l.intensity>0).length,4,'a lit hand candle lends its own light');
  const beams=scene.children.find(o=>o.name==='Window light');
  assert.equal(beams.children.length,2,'one beam per window');
  assert.equal(beams.visible,true);
  const beam=beams.children[0];
  beam.geometry.computeBoundingBox();
  assert.ok(beam.geometry.boundingBox.max.z>-8&&beam.geometry.boundingBox.min.y<1,'beams slant down into the church');
  const hits=[];
  beam.raycast(new THREE.Raycaster(),hits);
  assert.equal(hits.length,0,'beams never block clicks');
  windows.visible=false;
  realism.render(()=>{});
  assert.equal(beams.visible,false,'no beams without windows');
  windows.visible=true;

  renderer.capabilities.isWebGL2=true;renderer.extensions.has=name=>name==='EXT_color_buffer_float';
  realism.configure(context,realistic);
  assert.equal(renderer.toneMapping,THREE.NoToneMapping,'tone mapping moves into the post-processing pass');
  assert.equal(near.material.emissiveIntensity,R.glowIntensity('flame',true),'brighter glow feeds the bloom');
  realism.configure(context,{...P.cinematic,reflections:false});
  const twin=near.geometry;
  let released=0;
  twin.addEventListener('dispose',()=>released++);
  realism.configure(context,P.standard);
  assert.equal(realism.active(),false);
  assert.equal(near.material,base,'switching down restores every material');
  assert.equal(faded.userData.solidMaterial,base);
  assert.equal(near.geometry,coarse,'and the original geometry');
  assert.equal(released,1,'smoothed copies are freed');
  assert.equal(scene.children.length,children,'lights and beams removed');
  assert.equal(renderer.toneMapping,THREE.ACESFilmicToneMapping);
  realism.configure(context,P.ultra);
  let freed=0;
  coarse.addEventListener('dispose',()=>freed++);
  near.geometry.dispose();
  assert.equal(freed,1,'disposing a smoothed mesh also frees its original');
  for(let n=0;n<3;n++)for(const id of ['low','ultra','realistic','cinematic','high'])realism.configure(context,P[id]);
  assert.equal(scene.children.length,children,'switching levels leaves nothing behind');
  assert.equal(near.material,base);
}
// ---- controller regressions: revealed answer and score rollback ----
// ---- round 7: presets, reserved hosts, role switching, screen operator, graphics ----
{
  const presets=G('GAME_PRESETS');
  assert.ok(presets.sunday&&presets.weekday);
  const weekday=G('applyPreset')('weekday',{deacon:true,gloria:true});
  assert.equal(weekday.gloria,false);assert.equal(weekday.creed,false);assert.equal(weekday.serverCount,'0');assert.equal(weekday.preset,'weekday');
  assert.equal(G('matchingPreset')(presets.weekday.fields),'weekday');
  assert.equal(G('matchingPreset')(presets.sunday.fields),'sunday');
  assert.equal(G('matchingPreset')({...presets.sunday.fields,gloria:false}),'custom');
  assert.equal(G('applyPreset')('nope',{a:1}).preset,'custom');
  // Weekday preset as the priest: a valid Mass with no Gloria or Creed decisions.
  const {options:wk}=setup('P',{...presets.weekday.fields,level:'choice'});
  assert.equal(wk.serverCount,0);assert.equal(wk.gloria,false);
  assert.equal(G('normaliseGameOptions')('P',{}).options.reservedCommunion,true,'reserved hosts by default');
  // Bell at the start is on by default.
  assert.equal(G('normaliseGameOptions')('P',{}).options.bells.start,true);

  const visible=new Set(['P','D','S','L']);
  const roles=G('switchableRoles')(visible,{projector:false});
  assert.ok(roles.includes('P')&&roles.includes('MC')&&roles.includes('SAC')&&roles.includes('PEW'));
  assert.ok(!roles.includes('AV'),'no screen operator without a projector');
  assert.ok(!roles.includes('T'),'absent ministers cannot be taken over');
  assert.ok(G('switchableRoles')(visible,{projector:true}).includes('AV'));
  const stops=[{time:1},{time:5},{time:9}];
  same(G('stopsFrom')(stops,5).map(s=>s.time),[5,9]);
  assert.equal(stops[0].done,true);

  const av=G('normaliseGameOptions')('AV',{projector:false,music:'sung'});
  assert.equal(av.options.projector,true);assert.ok(av.notes.some(n=>/projector/.test(n)));
  const scen=buildScenario(G('scenarioRequest')(av.options));
  const starts=[];let clock=0;for(const step of scen.steps||STEPS){starts.push(clock);clock+=step.dur;}
  const cues=G('deriveMediaCues')(STEPS,null,av.options,'key');
  assert.ok(cues.length>5);
  assert.ok(cues.every((c,i)=>i===0||c.time>=cues[i-1].time),'cues in time order');
  const sanctus=cues.find(c=>c.part==='sanctus'&&c.action==='start');
  assert.equal(sanctus.mode,'track');
  assert.equal(cues.find(c=>c.part==='kyrie').mode,'acapella');
  assert.ok(cues.some(c=>c.part==='entrance'&&c.action==='stop'),'hymn tracks are faded out');
  {
    const at=key=>{let t=0;for(const s of STEPS){if(s.key===key)return t;t+=s.dur;}};
    const stop=cues.find(c=>c.part==='entrance'&&c.action==='stop');
    assert.ok(stop.time>at(2)&&stop.time<at(3),'entrance hymn runs through the incensation and ends before the Sign of the Cross');
    assert.equal(cues.find(c=>c.part==='confiteor').key,5,'Confiteor slide at the Penitential Act');
    assert.ok(cues.find(c=>c.part==='offertory').time<at(18),'offertory chant starts at the preparation of the altar');
  }
  assert.ok(!cues.some(c=>c.part==='sanctus'&&c.action==='stop'),'only hymns fade at key detail');
  assert.ok(G('deriveMediaCues')(STEPS,null,av.options,'all').some(c=>c.part==='sanctus'&&c.action==='stop'));
  same(G('deriveMediaCues')(STEPS,null,{...av.options,projector:false}),[]);
  const said=G('deriveMediaCues')(STEPS,null,{...av.options,music:'said'});
  assert.ok(said.every(c=>c.mode==='slide'),'said Mass: words only');
  assert.ok(!said.some(c=>c.part==='entrance'),'no hymns at a said Mass');
  const sprinkle=G('deriveMediaCues')(STEPS,null,{...av.options,introductory:'sprinkling'});
  assert.ok(sprinkle.some(c=>c.part==='asperges'&&c.mode==='track'));
  for(const level of ['guided','choice','timed','expert']){
    for(const cue of cues){
      const d=G('mediaDecision')(cue,level,7,cues);
      assert.equal(d.options.filter(o=>o.correct).length,1,cue.id+' '+level);
      assert.equal(d.options.find(o=>o.correct).label,d.correct);
      assert.equal(new Set(d.options.map(o=>o.label)).size,d.options.length,'no duplicate options');
      if(level==='guided')assert.equal(d.options.length,1);
      if(level==='timed')assert.ok(d.timer>0&&d.timer<=G('MEDIA_WINDOW').choice);
    }
  }
  assert.ok(G('MEDIA_WARNING')>0);
  G('setCrossPlaces')(av.options);
  const pre=G('preMassTasks')('AV',av.options),post=G('postMassTasks')('AV',av.options);
  assert.equal(pre.find(t=>t.id==='line').correct,"the screen operator's desk at the back",'desk even after the cross places are set');
  assert.ok(pre.some(t=>t.places&&t.places.includes('avDesk')));
  assert.ok(post.length>=1);
  assert.ok(G('GAME_PLACES').some(p=>p.id==='avDesk'));

  const gfx=require('./mass-graphics.js');
  assert.equal(gfx.chooseGraphicsProfile('low').id,'low');
  assert.equal(gfx.chooseGraphicsProfile('auto',{deviceMemory:2,cores:2,width:800}).id,'low');
  assert.equal(gfx.chooseGraphicsProfile('auto',{deviceMemory:8,cores:8,width:1600,height:900}).id,'standard');
  assert.equal(gfx.chooseGraphicsProfile('high').id,'high');
  for(const id of ['ultra','realistic','cinematic'])assert.equal(gfx.chooseGraphicsProfile(id).id,id);
  assert.equal(gfx.chooseGraphicsProfile('auto',{deviceMemory:32,cores:32,width:3840,height:2160}).id,'standard','Auto never picks the costly levels');
  const ranks=Object.values(gfx.GRAPHICS_PROFILES).map(p=>p.rank);
  assert.deepEqual(ranks,[0,1,2,3,4,5],'levels ordered by cost');
  const P=gfx.GRAPHICS_PROFILES;
  assert.ok(P.ultra.shadowSize>P.high.shadowSize&&P.ultra.normalMaps&&P.ultra.physical&&!P.ultra.post);
  assert.ok(P.realistic.post&&P.realistic.lights>0&&P.realistic.shafts&&P.realistic.post.renderScale===1);
  assert.ok(P.cinematic.post.renderScale>1&&P.cinematic.post.ao.samples>P.realistic.post.ao.samples&&P.cinematic.lights>P.realistic.lights);
  assert.equal(gfx.crowdVisible(5,1),true);
  const shown=Array.from({length:100},(_,i)=>gfx.crowdVisible(i,.5)).filter(Boolean).length;
  assert.ok(shown>35&&shown<65,'about half the crowd at 50%');
  for(const [id,count] of [['low',20],['standard',50],['high',75],['ultra',100],['realistic',100],['cinematic',100]]){
    assert.equal(Array.from({length:100},(_,i)=>gfx.crowdVisible(i,P[id].crowd)).filter(Boolean).length,count,id+' congregation share');
  }
  assert.equal(gfx.frameTimeSummary(Array(20).fill(25)).smooth,true,'40 fps meets the frame budget');
  assert.equal(gfx.frameTimeSummary(Array(20).fill(25.01)).smooth,false,'slower than 40 fps fails the frame budget');
  assert.equal(gfx.frameTimeSummary([10,10,10,10,10,10,10,10,40,50]).p90,40,'slow tail is measured, not just average fps');
  for(const samples of [[],[0],[NaN],[Infinity],[-1]])assert.throws(()=>gfx.frameTimeSummary(samples),/positive finite/);
  // Auto: phones start at Medium, then the tuner follows measured frame times.
  assert.equal(gfx.autoStartStep({cores:6,width:390,height:844}),2,'a phone starts at Medium');
  assert.equal(gfx.chooseGraphicsProfile('auto',{cores:6,width:390,height:844}).people,'natural');
  assert.equal(gfx.autoStartStep({cores:2,width:390,height:844}),0);
  assert.deepEqual(gfx.AUTO_STEPS.map(s=>s.id),['low','low','low','standard'],'Auto never uses the costly levels');
  // cost(step, seconds) is the frame time a simulated device needs.
  const drive=(tuner,cost,seconds,canSwitch=()=>true)=>{
    const moves=[];
    for(let t=0;t<seconds*1000;){const dt=cost(tuner.step,t/1000);t+=dt;const step=tuner.update(dt,true,canSwitch(t/1000));if(step!==null)moves.push(step);}
    return moves;
  };
  let tuner=new gfx.AutoDetailTuner({step:2});
  assert.deepEqual(drive(tuner,()=>16.7,60),[3],'a fast phone climbs to Standard and stays');
  assert.deepEqual(tuner.saved,{step:3});
  tuner=new gfx.AutoDetailTuner({step:2});
  assert.deepEqual(drive(tuner,step=>[10,14,17,45][step],120),[3,2],'a mid-range phone tries Standard once');
  assert.deepEqual(tuner.saved,{step:2,ceiling:2},'and remembers not to retry it');
  tuner=new gfx.AutoDetailTuner(tuner.saved);
  assert.deepEqual(drive(tuner,step=>[10,14,17,45][step],60),[],'the next visit starts settled');
  assert.deepEqual(tuner.saved,{step:2,ceiling:2},'and still remembers the limit for the visit after that');
  tuner=new gfx.AutoDetailTuner({step:2});
  assert.deepEqual(drive(tuner,step=>[24,40,70,140][step],120),[1,0],'a slow phone steps down to Fastest');
  tuner=new gfx.AutoDetailTuner({step:2});
  assert.deepEqual(drive(tuner,()=>33.4,120),[1,2],'a 30 fps battery-saver limit does not cost picture quality');
  tuner=new gfx.AutoDetailTuner({step:2});
  assert.deepEqual(drive(tuner,(step,t)=>t<30?16.7:step===3?40:20,90),[3,2],'a phone that heats up drops a step');
  assert.deepEqual(tuner.saved,{step:3},'but the slowdown is not remembered');
  tuner=new gfx.AutoDetailTuner({step:2});
  assert.deepEqual(drive(tuner,()=>16.7,30,()=>false),[],'nothing changes while a question is open');
  tuner=new gfx.AutoDetailTuner({step:2});
  for(let i=0;i<2000;i++)assert.equal(tuner.update(200,false),null,'frames while rebuilding are ignored');
  const month=31*24*3600*1000;
  assert.deepEqual(gfx.readAutoResult(JSON.stringify({step:2,ceiling:2,at:1000}),2000),{step:2,ceiling:2});
  for(const bad of [null,'','{','{"step":9,"at":1}',JSON.stringify({step:2,at:0})])assert.equal(gfx.readAutoResult(bad,month),null);
  const candidates=gfx.GRAPHICS_CHECK_CANDIDATES;
  assert.deepEqual(candidates[0],{detail:'low',people:'blocks'});
  const check=new gfx.GraphicsPerformanceCheck(candidates.slice(0,2));
  assert.equal(check.update(0).type,'candidate');
  check.update(1200,false);
  check.update(1599,true);
  assert.equal(check.stage,'warm','figure preparation must not count as measurement or warmup');
  check.update(1600,true);
  assert.equal(check.stage,'sample');
  let time=1600,completion=null,sawSecond=false;
  for(let i=0;i<200&&!completion;i++){
    time+=check.index?50:16;
    const event=check.update(time);
    if(event?.type==='candidate')sawSecond=true;
    if(event?.type==='complete')completion=event;
  }
  assert.ok(sawSecond);
  assert.equal(completion.recommendation.people,'blocks','first slow pair keeps the last smooth pair');
  assert.equal(check.results.length,2);
  assert.equal(check.update(time+16),null,'completed checks stop sampling');
  const fast=new gfx.GraphicsPerformanceCheck(candidates.slice(0,2));
  let fastDone=null;
  for(let i=0;i<300&&!fastDone;i++){
    const event=fast.update(i*16);
    if(event?.type==='complete')fastDone=event;
  }
  assert.equal(fastDone.recommendation.people,'simple','recommends the highest measured smooth pair');
  const slow=new gfx.GraphicsPerformanceCheck(candidates);
  let slowDone=null;
  for(let i=0;i<50&&!slowDone;i++){
    const event=slow.update(i*100);
    if(event?.type==='complete')slowDone=event;
  }
  assert.equal(slow.results.length,1,'stop before trying heavier modes on a slow device');
  assert.equal(slowDone.recommendation.smooth,false,'report when even the minimum is slow');
  const waiting=new gfx.GraphicsPerformanceCheck(candidates);
  waiting.update(0);
  assert.equal(waiting.update(20001,false).type,'error','bounded preparation has an explicit failure');
  const interrupted=new gfx.GraphicsPerformanceCheck(candidates);
  interrupted.update(0);interrupted.update(400);interrupted.update(416);
  interrupted.update(500,false);
  assert.equal(interrupted.stage,'warm','new geometry work restarts warmup');
  assert.equal(interrupted.samples.length,0,'samples from before a rebuild are discarded');
  assert.throws(()=>new gfx.GraphicsPerformanceCheck([]),/at least one/);
}
// ---- controller regressions: revealed answer and score rollback ----
{
  // Highlight action: camera or scene interaction clears the fade; it returns after 5 s idle.
  const view=fs.readFileSync('mass-game-view.js','utf8');
  const fade=vm.runInNewContext(view.match(/const HIGHLIGHT_IDLE=[^\n]*/)[0]+';'+view.match(/function highlightFade\(idleSeconds\)\{[\s\S]*?\n\}/)[0]+';highlightFade');
  assert.equal(fade(NaN),1,'untouched: full highlight');
  assert.equal(fade(0),0,'just touched: no fade');
  assert.equal(fade(4.9),0);
  assert.ok(fade(5.75)>0&&fade(5.75)<1,'fade returns gradually');
  assert.equal(fade(7),1);
  assert.match(view,/function cameraNudge\(action\)\{\n  if\(!camera3d\|\|!controls\)return;\n  noteSceneInteraction\(\);/,'camera pad and V key count as interaction');
  assert.match(view,/canvas\.addEventListener\('wheel',noteSceneInteraction/);
  assert.ok(!/decisionOptions[^\n]*noteSceneInteraction/.test(fs.readFileSync('mass-game.js','utf8')),'answering does not clear the fade');
}
{
  let now=100,pauses=0,resumes=0;
  const clock={
    performance:{now:()=>now},gameTasksPaused:false,
    game:{kneel:{P:2}},gameView:{tween:{started:20},speaker:{started:30}}
  };
  clock.pauseGameTasks=()=>{pauses++;clock.gameTasksPaused=true;};
  clock.resumeGameTasks=()=>{resumes++;clock.gameTasksPaused=false;};
  const source=fs.readFileSync('mass-game.js','utf8').match(/function pauseGameForPerformance\(\)\{[\s\S]*?\n\}/)[0];
  const resume=vm.runInNewContext(source+';pauseGameForPerformance()',clock);
  assert.equal(pauses,1);
  now=600;resume();
  assert.equal(resumes,1);
  assert.equal(clock.gameView.tween.started,520);
  assert.equal(clock.gameView.speaker.started,530);
  assert.equal(clock.game.kneel.P,2.5);
  clock.gameTasksPaused=true;
  const alreadyPaused=vm.runInNewContext(source+';pauseGameForPerformance()',clock);
  now=900;alreadyPaused();
  assert.equal(pauses,1);
  assert.equal(resumes,1,'an already-paused game stays paused');
}
{
  const ui=vm.createContext({
    assert,console,scene:null,clearTimeout:()=>{},performance:{now:()=>100},
    document:{body:{classList:{remove:()=>{}}},createElement:()=>({append:()=>{}})},
    GameAudio:{correct:()=>{},wrong:()=>{},stopTrack:()=>{},startTrack:()=>{}}
  });
  for(const file of ['mass-rite.js','mass-scenarios.js','mass-game-logic.js','mass-game.js']){
    vm.runInContext(fs.readFileSync(file,'utf8'),ui,{filename:file});
  }
  vm.runInContext(`
    const nodes={
      decision:{className:'',hidden:false},
      decisionOptions:{buttons:[],querySelectorAll(){return this.buttons;}},
      decisionTimer:{hidden:false},
      decisionFeedback:{replaceChildren(){}},
      decisionContinue:{hidden:true,focus(){}},
      bookModal:{hidden:false},
      gameLog:{children:[1,2,3],get firstElementChild(){return {remove:()=>this.children.shift()};}}
    };
    const $=id=>nodes[id];
    updateScore=()=>{};logResult=()=>{};clearMarkers=()=>{};setHighlight=()=>{};toast=()=>{};
    let jumped,playing,resolved=0;
    jump=(...args)=>{jumped=args;};setPlaying=value=>{playing=value;};
    const options=[{label:'correct',correct:true},{label:'wrong'}];
    nodes.decisionOptions.buttons=options.map(o=>({
      dataset:{value:JSON.stringify(o.label)},disabled:false,classList:{add(){}}
    }));
    const active={finished:false,decision:{options,correct:'correct',attempts:2,noScore:true},
      spent:0,attempt:3,resolve:()=>resolved++};
    game.active=active;game.level='choice';
    finish(active,{correct:false,answer:'wrong'});
    assert.equal(nodes.decisionOptions.buttons[0].disabled,false);
    assert.equal(nodes.decisionOptions.buttons[1].disabled,true);
    assert.equal(nodes.decisionContinue.hidden,false);
    nodes.decisionOptions.buttons[0].onclick();
    assert.equal(resolved,1);
    assert.equal(game.active,null);
    nodes.decisionContinue.onclick();
    assert.equal(resolved,1,'stale Continue cannot resolve twice');

    const prior={time:2,done:true},later={time:4,done:true};
    const oldBoard=createScoreboard();
    game.phase='mass';game.gen=3;game.stops=[prior,later];game.autoCount=4;
    game.history=[{stop:prior,board:oldBoard,autoCount:1,logLen:1}];
    game.board.points=200;game.board.log.push({correct:true});
    game.active={timer:1};game.busy=true;game.lapse={role:'S'};
    nodes.bookModal.hidden=false;
    redoPrevious();
    assert.equal(game.gen,4);
    assert.equal(game.history.length,0);
    assert.equal(JSON.stringify(game.board),JSON.stringify(oldBoard));
    assert.equal(game.autoCount,1);
    assert.equal(nodes.gameLog.children.length,1);
    assert.equal(prior.done,false);assert.equal(later.done,false);
    assert.equal(game.active,null);assert.equal(game.lapse,null);assert.equal(game.busy,false);
    assert.equal(nodes.bookModal.hidden,true);
    assert.equal(jumped[0],0);assert.equal(playing,true);

    // A skipped side quest resolves without scoring.
    const before=JSON.stringify(game.board);
    let skipped=null;
    logLine=()=>{};
    nodes.decision.hidden=false;
    const quest={finished:false,decision:{sideQuest:true,prompt:'Who needs a reminder?'},resolve:o=>{skipped=o;}};
    game.active=quest;
    skipSideQuest(quest);
    assert.equal(skipped.skipped,true);
    assert.equal(skipped.correct,false);
    assert.equal(JSON.stringify(game.board),before);
    assert.equal(game.active,null);
    skipSideQuest(quest);
    assert.equal(skipped.skipped,true,'only once');
  `,ui);
}
// Practice pauses pending decision callbacks and pre/post choreography delays.
{
  let now=0,id=0;
  const callbacks=new Map();
  const ui=vm.createContext({console,scene:null,performance:{now:()=>now},
    setTimeout:(action,delay)=>{callbacks.set(++id,{action,delay});return id;},
    clearTimeout:key=>callbacks.delete(key)});
  for(const file of ['mass-rite.js','mass-scenarios.js','mass-game-logic.js','mass-game.js'])
    vm.runInContext(fs.readFileSync(file,'utf8'),ui,{filename:file});
  vm.runInContext(`let called=0;const pending=gameTimeout(()=>called++,1000);`,ui);
  assert.equal(callbacks.values().next().value.delay,1000);
  now=400;vm.runInContext('pauseGameTasks()',ui);
  assert.equal(callbacks.size,0,'pending callbacks suspended');
  now=5400;vm.runInContext('resumeGameTasks()',ui);
  assert.equal(callbacks.values().next().value.delay,600,'practice time is not consumed');
  vm.runInContext('clearGameTimeout(pending)',ui);
  assert.equal(callbacks.size,0,'cancel remains effective after resume');
  vm.runInContext('pauseGameTasks();gameTimeout(()=>called++,50)',ui);
  assert.equal(callbacks.size,0,'new tasks also wait while paused');
  now=9400;vm.runInContext('resumeGameTasks()',ui);
  const callback=callbacks.values().next().value;
  assert.equal(callback.delay,50);
  callback.action();
  assert.equal(vm.runInContext('called',ui),1);
  assert.equal(vm.runInContext('gameTasks.size',ui),0);

  // A mini-game opened from the setup sheet: the game goes on only when both are closed.
  vm.runInContext('pauseGameTasks();gameTimeout(()=>called++,80);pauseGameTasks();resumeGameTasks()',ui);
  assert.equal(callbacks.size,1,'still waiting behind the sheet');
  vm.runInContext('resumeGameTasks()',ui);
  assert.equal(callbacks.size,2);
  vm.runInContext('resumeGameTasks()',ui);
  assert.equal(callbacks.size,2,'one resume too many changes nothing');

  // Opening the setup sheet holds the whole game; Back carries on, also when a question was open.
  vm.runInContext(`
    const nodes={};
    const $=id=>nodes[id]??={hidden:true,firstElementChild:{style:{}},classList:{set:new Set(),toggle(name,on){on?this.set.add(name):this.set.delete(name);},contains(name){return this.set.has(name);}}};
    GameAudio={tick(){}};window={};playing3d=true;setPlaying=value=>{playing3d=value;};
    previewNotes=showHighScores=syncPathStrip=()=>{};
    PathView={isOpen:()=>false};
    let timedOut=0;finish=()=>{timedOut++;};
    Object.assign(game,{phase:'mass',role:'P',active:{seen:performance.now(),spent:0,finished:false,lastTick:99,decision:{timer:10,input:'options'}}});
  `,ui);
  const tick=ms=>{for(let t=0;t<ms;t+=100){now+=100;vm.runInContext('updateDecisionTimer()',ui);}};
  const state=code=>vm.runInContext(code,ui);
  tick(2000);
  assert.equal(state('game.active.spent'),2000);
  state('showSetup()');
  assert.equal(state('playing3d'),false);
  assert.ok(state('gameTasksPaused')>0,'those who are walking wait too');
  state('showSetup()');
  tick(20000);
  assert.equal(state('game.active.spent'),2000,'no time is lost behind the sheet');
  state('cancelSetup()');
  assert.equal(state('gameTasksPaused'),0);
  assert.equal(state('playing3d'),true,'the clock runs again after the answer');
  tick(1000);
  assert.equal(state('game.active.spent'),3000);
  for(const cover of ['bookModal','breviaryModal']){
    state(`$('${cover}').hidden=false`);tick(20000);
    assert.equal(state('game.active.spent'),3000,'no time is lost behind '+cover);
    state(`$('${cover}').hidden=true`);
  }
  state("$('decision').classList.toggle('minimized',true)");tick(20000);
  assert.equal(state('game.active.spent'),3000,'no time is lost while the question is folded away');
  state("$('decision').classList.toggle('minimized',false)");
  // Another tab: the same call comes when this one goes out of sight and when it is back.
  for(const away of [60000,600]){state('restartQuestionFrame()');now+=away;state('restartQuestionFrame()');}
  tick(400);
  assert.equal(state('game.active.spent'),3400,'nor with the tab out of sight');
  state('pauseGameTasks()');now+=700;state('resumeGameTasks()');tick(100);
  assert.equal(state('game.active.spent'),3500,'nor during a short pause without pictures');
  now+=1000;state('updateDecisionTimer()');
  assert.equal(state('game.active.spent'),4500,'a slow computer has no more time than others');
  now+=3600000;state('updateDecisionTimer()');
  assert.equal(state('game.active.spent'),5500,'and a computer that was asleep does not lose the question');
  assert.equal(state('timedOut'),0);
  tick(7000);
  assert.ok(state('timedOut')>0);
  // A paused game stays paused after Back.
  state('playing3d=false;showSetup();cancelSetup()');
  assert.equal(state('playing3d'),false);
}
// "What comes next?": quick taps judge a question once (a second answer used to fall to the next question).
{
  const source=fs.readFileSync('mass-game-practice-games.js','utf8').match(/function judge\(q,answer\)\{[\s\S]*?\n      \}/)[0];
  const c={cue(){},say(){},task(){},progress(){},next(){},finish(){}};
  const run=vm.runInNewContext(`const answers=[],questions=[{kind:'next',correctId:'1',correctTitle:''},{kind:'next',correctId:'2',correctTitle:''}];let index=0;
    const practiceSequenceAnswer=(q,a)=>({correct:a===q.correctId,text:'',ref:''}),moment=()=>{},ask=()=>{},cite=()=>'';
    ${source};
    (n,a)=>{judge(questions[n],a);return [index,answers.length].join();}`,{c});
  assert.equal(run(0,'1'),'1,1');
  assert.equal(run(0,'1'),'1,1','the same question again changes nothing');
  assert.equal(run(1,'2'),'2,2');
  assert.equal(run(1,'2'),'2,2','nor after the last question');
}
// ---- one gesture, one answer; the book; the score ----
{
  // Every line that a role has to say can be found in that role's book, in every celebration (Expert).
  const presets=G('GAME_PRESETS'),roles=G('GAME_ROLES');
  let spoken=0;
  for(const [id,preset] of Object.entries(presets))for(const [role,info] of Object.entries(roles)){
    let made;
    try{made=setup(role,{...preset.fields,level:'expert'});}catch{continue;}
    const duties=G('deriveDuties')(role,STEPS,made.options);
    if(info.sayRole){
      const book=G('buildBook')(info.sayRole,STEPS);
      for(const duty of duties.filter(d=>d.type==='say')){
        spoken++;
        assert.ok(G('findInBook')(book,duty.text),id+' '+role+': not in the book: '+duty.text);
      }
      assert.ok(book.every(page=>page.part&&page.sections.length),id+' '+role);
      const today=book.flatMap(page=>page.sections).filter(s=>s.today).map(s=>s.key);
      for(const page of book){
        const order=page.sections.filter(s=>s.today).map(s=>STEPS.findIndex(step=>step.key===s.key));
        same(order,[...order].sort((a,b)=>a-b),'in the order of the rite: '+id+' '+page.part);
      }
      assert.equal(new Set(today).size,today.length);
    }
    // Another name for the right gesture is never a wrong answer (GIRM 274-275).
    for(const duty of duties.filter(d=>d.type==='act'))for(const level of ['choice','expert']){
      const decision=G('buildDecision')(duty,level,3,duties);
      for(const option of decision.options.filter(o=>!o.correct))
        for(const right of [duty.answer,...(duty.alsoRight||[])])assert.ok(!G('sameGesture')(right,option.label),id+' '+role+': "'+option.label+'" beside "'+right+'"');
    }
  }
  assert.ok(spoken>1000,'lines checked: '+spoken);
  const same2=G('sameGesture');
  assert.ok(same2('profound bow','bows to the altar')&&same2('genuflects','genuflects to the tabernacle')&&same2('kneels in silent prayer','kneels'));
  assert.ok(!same2('genuflects to the tabernacle','profound bow')&&!same2('stands and holds the Cross raised while all kneel','kneels')&&!same2('says: "Bow down for the blessing"','bows'));
  // The Priest has no line of his own in the Corpus Christi procession, so the game offers no book.
  setup('P',presets.corpusChristi.fields);
  same(G('buildBook')('P',STEPS),[]);

  // With incense, only the server goes to the credence table for the Washing of Hands.
  const incense=setup('MC',{...presets.sundayIncense.fields});
  const washing=G('deriveCues')(incense.scenario.visible,STEPS,'key').find(c=>c.key===21);
  same(washing.correctRoles,['S']);
  for(const detail of ['key','all'])for(const cue of G('deriveCues')(incense.scenario.visible,STEPS,detail).filter(c=>c.type==='move'))
    for(const role of cue.correctRoles)assert.ok(G('segs')(STEPS[cue.step].mv[role]).some(walk=>G('describeCue')({...cue,role,to:walk.p.at(-1)})===G('describeCue')(cue)),
      role+' goes to the place that was named: '+cue.title);

  // Asked about every duty, the M.C. cues each place that somebody goes to at the same moment.
  const both=G('deriveCues')(incense.scenario.visible,STEPS,'all').filter(c=>c.key===21&&c.type==='move'&&c.t===0);
  same(both.map(c=>c.correctRoles),[['S'],['T']]);
  assert.equal(new Set(both.map(c=>G('describeCue')(c))).size,2);

  // Questions switched off after one right answer do not give three stars.
  const grade=G('gradeBoard'),skip=G('recordSkipped'),board=G('createScoreboard')(),duty={kind:'act',level:'choice',title:'T',correct:'a'};
  for(let i=0;i<40;i++)skip(board,duty);
  assert.equal(grade(board).percent,0);
  G('recordResult')(board,duty,{correct:true,attempt:1});
  assert.equal(grade(board).percent,2);
  // Each skipped duty counts at its own worth: a pack-away checklist of ten tasks as 500 points, a missed reminder as 80.
  const expert=G('createScoreboard')(),items=Array.from({length:12},(_,i)=>({id:'i'+i,needed:i<10}));
  for(let i=0;i<10;i++)G('recordResult')(expert,{...duty,level:'expert'},{correct:true,attempt:1});
  assert.equal(grade(expert).percent,100);
  skip(expert,{kind:'checklist',level:'expert',items,possible:G('checklistScore')(items,[]).possible});
  assert.equal(grade(expert).percent,75);
  skip(expert,{kind:'nudge',level:'expert'});
  assert.equal(expert.skipped,580);
  skip(expert,{...duty,noScore:true});
  assert.equal(expert.skipped,580);
}
// ---- Good Friday and Holy Thursday: the tasks and questions around the celebration ----
{
  const task=(role,options,id,when='preMassTasks')=>{
    const made=setup(role,options);
    const list=when==='preMassTasks'?G(when)(role,made.options,made.scenario.team,role==='PEW'?undefined:[500,770]):G(when)(role,made.options);
    return list.find(t=>t.id===id);
  };
  const friday=G('GAME_PRESETS').goodFriday.fields,thursday=G('GAME_PRESETS').holyThursday.fields;
  for(const role of ['D','X','C1'])assert.match(task(role,friday,'carry').correct,/^Nothing/,role+' carries nothing in on Good Friday');
  assert.equal(task('D',thursday,'carry').correct,'Book of the Gospels');
  assert.match(task('MC',friday,'credence').correct,/^Altar cloth/);
  for(const fields of [friday,thursday]){
    const reverence=task('PEW',fields,'reverence');
    assert.equal(reverence.correct,'Bow to the altar');
    assert.ok(reverence.options.some(o=>/Genuflect/.test(o.label)&&!o.correct),'the tabernacle is empty');
  }
  assert.equal(task('PEW',G('GAME_PRESETS').sunday.fields,'reverence').correct,'Genuflect toward the tabernacle');
  assert.match(task('PEW',friday,'leave','postMassTasks').correct,/genuflected to the Cross/);
  assert.ok(!/Book of the Gospels/.test(task('D',friday,'sacristy','postMassTasks').correct));
  for(const [fields,needed] of [[friday,true],[thursday,true],[G('GAME_PRESETS').sunday.fields,false]])
    assert.equal(G('sacristanSetup')(setup('SAC',fields).options).find(i=>i.id==='humeralVeil').needed,needed);
  for(const fields of [friday,thursday]){
    const {options,notes}=G('normaliseGameOptions')('P',{...fields,reservedCommunion:true});
    assert.equal(options.reservedCommunion,false);
    assert.ok(notes.some(note=>/tabernacle is empty/.test(note)));
  }
  // Kneeling is right too at the prostration, and is offered beside it.
  for(const role of ['P','D']){
    const {options}=setup(role,friday),duties=G('deriveDuties')(role,STEPS,options),duty=duties.find(d=>/^prostrates/.test(d.text));
    for(const level of ['choice','timed','expert'])for(let seed=0;seed<40;seed++){
      const decision=G('buildDecision')(duty,level,seed,duties),plain=G('buildDecision')({...duty,alsoRight:undefined},level,seed,duties);
      same(decision.options.filter(o=>o.correct).map(o=>o.label).sort(),['kneels',duty.answer]);
      assert.equal(decision.options.length,plain.options.length,'as many answers as elsewhere');
      for(const o of decision.options)assert.equal(G('checkAnswer')(decision,o.label),o.correct,o.label);
    }
    same(G('buildDecision')(duty,'guided',1,duties).options.map(o=>o.label),[duty.answer]);
    assert.ok(!duties.some(d=>/^rises/.test(d.text)&&d.alsoRight),'only while they pray, not when they rise');
  }
  // At the Solemn Intercessions the people are asked once, and may stand or kneel.
  const {options}=setup('PEW',friday),duties=G('deriveDuties')('PEW',STEPS,options),asked=duties.filter(d=>d.key===16&&d.type==='posture');
  assert.equal(asked.length,1);
  for(const level of ['choice','timed','expert']){
    const decision=G('buildDecision')(asked[0],level,1,duties);
    for(const [answer,right] of [['stand',true],['kneel',true],['sit',false]]){
      assert.equal(G('checkAnswer')(decision,answer),right,answer);
      assert.equal(decision.options.find(o=>o.label===answer).correct,right);
    }
  }
  // Without incense the congregation sits at the Washing of Hands and stands for "Pray, brethren".
  const sunday=setup('PEW',G('GAME_PRESETS').sunday.fields);
  assert.ok(!sunday.options.incense);
  const postures=G('deriveDuties')('PEW',STEPS,sunday.options).filter(d=>d.type==='posture');
  assert.ok(!postures.some(d=>d.key===21)&&postures.some(d=>d.key===22&&d.text==='stand'));
  setup('P',G('GAME_PRESETS').sundayIncense.fields);
}
// ---- round 8: nave seating, search index, next use, speech held for answers ----
{
  const setPewLayout=G('setPewLayout'),inPews=G('inPews'),routeBetween=G('routeBetween');
  assert.equal(setPewLayout('full'),'full');
  assert.ok(inPews([90,500]),'benches reach the side walls');
  const route=routeBetween([90,500],[500,300]);
  assert.equal(route[0][0],500,'leaves the benches by the centre aisle');
  assert.ok(route.slice(0,-1).every(p=>p[0]===500),'no side aisle in this layout');
  assert.equal(setPewLayout('aisles'),'aisles');
  assert.ok(!inPews([90,500]),'side aisle by the wall again');
  assert.equal(routeBetween([300,500],[200,300])[0][0],110,'side aisle used when it exists');

  const index=G('buildSearchIndex')([{key:'P',name:'Priest'},{key:'S',name:'Altar server'},{key:'T',name:'Thurifer'}]);
  const cats=new Set(index.map(e=>e.cat));
  for(const c of G('SEARCH_CATEGORIES'))assert.ok(cats.has(c.id),'category has entries: '+c.id);
  for(const c of G('SEARCH_CATEGORIES'))assert.ok(index.some(e=>e.cat===c.id&&e.main),'category has a main entry: '+c.id);
  assert.ok(index.every(e=>G('GameIcons').PATHS[e.icon]),'every entry has a symbol');
  const search=G('searchEntries');
  same(search(index,'').length,0);
  same(search(index,'chal').map(r=>r.entry.id)[0],'object:chalice');
  same(search(index,'chal')[0].match,[0,4],'match range to highlight');
  same(search(index,'incense').map(r=>r.entry.id),['object:thurible'],'keywords find synonyms');
  assert.equal(search(index,'missal')[0].entry.id,'object:missal');
  assert.ok(search(index,'server').some(r=>r.entry.id==='role:S'));

  const next=G('nextUseFor'),find=id=>index.find(e=>e.id===id);
  const thurible=next(find('object:thurible'),STEPS,0,0);
  assert.equal(STEPS[thurible.step].props.thurible.length>0,true);
  assert.match(thurible.what,/taken by the priest/);
  const chalice=next(find('object:chalice'),STEPS,0,0);
  assert.match(chalice.title,/Preparation/);
  const later=next(find('object:chalice'),STEPS,chalice.step+1,0);
  assert.ok(!later||later.step>chalice.step,'looks only forward');
  const priest=next(find('role:P'),STEPS,0,0);
  assert.equal(priest.step,0);assert.equal(priest.soon,true);
  const ambo=next(find('place:ambo'),STEPS,0,0);
  assert.match(ambo.title,/Reading/);
  assert.equal(next(find('object:thurible'),STEPS,STEPS.length-1,1),null,'nothing after the end');
}
{
  const ctx=vm.createContext({assert,console,scene:null,clearTimeout:()=>{},performance:{now:()=>100},document:{body:{classList:{remove:()=>{}}},createElement:()=>({append:()=>{}})}});
  for(const file of ['mass-rite.js','mass-scenarios.js','mass-game-logic.js','mass-game-quests.js','mass-game.js'])vm.runInContext(fs.readFileSync(file,'utf8'),ctx,{filename:file});
  vm.runInContext(`
    game.phase='mass';
    game.stops=[{time:10,type:'decision',done:false},{time:30,type:'cue',done:false}];
    assert.equal(speechHeld(10),true,'a line starting at an unanswered question waits');
    assert.equal(speechHeld(12),true,'and so does a line after it');
    assert.equal(speechHeld(5),false,'earlier lines play');
    game.stops[0].done=true;
    assert.equal(speechHeld(10),false,'plays once answered');
    game.phase='pre';
    assert.equal(speechHeld(40),false,'only during Mass');
  `,ctx);
}
// ---- round 10: the Path (celebrations and seniority) ----
{
  const presets=G('GAME_PRESETS'),match=G('matchingPreset');
  assert.equal(match(presets.sunday.fields),'sunday');
  assert.equal(match(presets.sundayIncense.fields),'sundayIncense');
  assert.equal(presets.sunday.fields.incense,false);assert.equal(presets.sundayIncense.fields.incense,true);
  // The setup form's defaults (incense on, five servers) still match a named preset.
  assert.equal(match({...presets.sundayIncense.fields}),'sundayIncense');
  const C=G('CELEBRATIONS'),byId=G('celebrationById'),avail=G('celebrationAvailable');
  const ids=new Set(C.map(c=>c.id));
  assert.equal(ids.size,C.length,'unique ids');
  for(const c of C){
    for(const a of c.after)assert.ok(ids.has(a),c.id+' follows a known celebration '+a);
    assert.ok(G('PATH_BRANCHES')[c.branch],c.id+' has a branch');
    assert.ok(c.at[0]>=0&&c.at[0]<=1000&&c.at[1]>=0&&c.at[1]<=1200,c.id+' is on the map');
    assert.ok(G('GameIcons').PATHS[c.icon],c.id+' icon');
    if(c.preset)assert.ok(presets[c.preset],c.id+' preset exists');
  }
  same(C.filter(avail).map(c=>c.id),['feria','dominica','dominicaIncense','solemnity','pontifical','nativity','holyThursday','goodFriday','adorationLay','benediction','corpusChristi','confirmation','baptism','candlemas','ashWednesday','palmSunday','funeral'],'seventeen celebrations are playable now');
  assert.equal(G('celebrationForPreset')('baptismMass').id,'baptism','Mass with Baptism credits Baptism');
  assert.equal(G('celebrationForPreset')('baptismDeacon').id,'baptism');
  assert.equal(G('celebrationForPreset')('benedictionDeacon').id,'benediction','the Deacon form credits Benediction');
  assert.equal(avail(byId('easterVigil')),false);
  // Every available celebration starts in every role it has; other roles are refused with a reason.
  for(const c of C.filter(avail))for(const role of Object.keys(G('GAME_ROLES'))){
    const raw={...presets[c.preset].fields,serverCount:Number(presets[c.preset].fields.serverCount)};
    const roles=raw.rite?G('RITE_ROLES')[raw.rite][raw.minister]:null;
    if(roles&&!roles.includes(role))assert.throws(()=>setup(role,raw),/has no part/,c.id+' refuses '+role);
    else setup(role,raw);
  }
  // Seniority ranks have known requirements, in order.
  for(const r of G('SENIORITY_RANKS'))for(const id of r.needs)assert.ok(ids.has(id),r.id+' needs '+id);
  // Marks.
  const mark=G('markFor');
  assert.equal(mark({level:'watch',watched:true,percent:0}),'attended');
  assert.equal(mark({level:'guided',percent:100}),'attended');
  assert.equal(mark({level:'choice',percent:69}),'attended');
  assert.equal(mark({level:'choice',percent:70}),'served');
  assert.equal(mark({level:'choice',percent:100}),'distinction','three stars do not require a harder involvement');
  assert.equal(mark({level:'expert',percent:95}),'distinction');
  for(const level of ['choice','timed','expert']){
    for(const [percent,stars] of [[0,1],[69,1],[70,2],[89,2],[90,3],[100,3]]){
      assert.equal(G('MARK_STARS')[mark({level,percent})],stars,level+' at '+percent+'%');
    }
    assert.equal(mark({level,percent:100,watched:true}),'attended','watching overrides a score');
  }
  // Recording progress and seniority.
  const record=G('recordCelebration'),rank=G('seniorityFor');
  let p=G('emptyProgress')();
  assert.equal(rank(p).id,'aspirant');
  assert.equal(G('nextRecommended')(p).id,'feria');
  assert.equal(record(p,{preset:'custom',role:'P',level:'choice',percent:100}),null,'custom options are not on the path');
  let r=record(p,{preset:'weekday',role:'P',level:'watch',watched:true,percent:0});
  p=r.progress;assert.equal(r.celebration.id,'feria');assert.equal(rank(p).id,'server','watching to completion raises seniority');
  assert.equal(G('nextRecommended')(p).id,'dominica','completion advances recommendations regardless of score');
  r=record(p,{preset:'weekday',role:'P',level:'choice',percent:80});
  p=r.progress;assert.equal(r.rankBefore.id,'server');assert.equal(r.rankAfter.id,'server');
  r=record(p,{preset:'weekday',role:'P',level:'choice',percent:50});
  p=r.progress;assert.equal(p.celebrations.feria.roles.P.mark,'served','a worse result keeps the best mark');
  assert.equal(p.celebrations.feria.roles.P.best,80);assert.equal(p.celebrations.feria.roles.P.plays,3);
  assert.equal(G('nextRecommended')(p).id,'dominica');
  p=record(p,{preset:'sunday',role:'S',level:'timed',percent:75}).progress;
  assert.equal(rank(p).id,'server','senior needs both Sundays');
  p=record(p,{celebration:'dominicaIncense',role:'T',level:'expert',percent:92}).progress;
  assert.equal(rank(p).id,'senior');
  assert.equal(G('celebrationStatus')(p,'dominicaIncense').mark,'distinction');
  p=record(p,{preset:'solemnity',role:'MC',level:'choice',percent:90}).progress;
  assert.equal(rank(p).id,'head');
  const next=G('nextRank')(p);
  assert.equal(next.rank.id,'mc');assert.equal(next.ready,true,'the M.C. rank can be earned now Christmas is playable');
  same(next.missing,['pontifical','nativity']);
  assert.equal(G('nextRecommended')(p).id,'pontifical','then the Mass with the Bishop');
  p=record(p,{preset:'pontifical',role:'MB',level:'choice',percent:90}).progress;
  assert.equal(G('nextRecommended')(p).id,'nativity','then Christmas');
  p=record(p,{preset:'nativity',role:'T',level:'choice',percent:90}).progress;
  assert.equal(rank(p).id,'mc','Master of Ceremonies after the Bishop and Christmas');
  assert.equal(G('nextRank')(p).ready,false,'the Triduum waits for celebrations in preparation');
  assert.equal(G('nextRecommended')(p).id,'adorationLay','then the devotions');
  p=record(p,{preset:'adorationLay',role:'E',level:'choice',percent:90}).progress;
  r=record(p,{preset:'benedictionDeacon',role:'D',level:'choice',percent:90});
  assert.equal(r.celebration.id,'benediction');p=r.progress;
  assert.equal(G('nextRecommended')(p).id,'corpusChristi','then the Corpus Christi procession');
  p=record(p,{preset:'corpusChristi',role:'P',level:'choice',percent:90}).progress;
  assert.equal(G('nextRecommended')(p).id,'confirmation','then the Confirmation Mass');
  p=record(p,{preset:'confirmation',role:'CB',level:'choice',percent:90}).progress;
  assert.equal(G('nextRecommended')(p).id,'baptism','then Christian initiation');
  p=record(p,{preset:'baptismDeacon',role:'S',level:'choice',percent:90}).progress;
  assert.equal(G('nextRecommended')(p).id,'candlemas','then the rites of the seasons');
  p=record(p,{preset:'candlemas',role:'C1',level:'choice',percent:90}).progress;
  assert.equal(G('nextRecommended')(p).id,'ashWednesday','then Ash Wednesday');
  p=record(p,{preset:'ashWednesday',role:'S',level:'choice',percent:90}).progress;
  assert.equal(G('nextRecommended')(p).id,'palmSunday','then Palm Sunday');
  p=record(p,{preset:'palmSunday',role:'S',level:'choice',percent:90}).progress;
  assert.equal(G('nextRecommended')(p).id,'funeral','then the rites for the dead');
  r=record(p,{preset:'funeralDeacon',role:'T',level:'choice',percent:90});
  assert.equal(r.celebration.id,'funeral');p=r.progress;
  assert.equal(G('nextRecommended')(p).id,'holyThursday','then Holy Thursday (the summit of the Triduum)');
  p=record(p,{preset:'holyThursday',role:'P',level:'choice',percent:90}).progress;
  assert.equal(G('nextRecommended')(p).id,'goodFriday','then Good Friday (the Passion of the Lord)');
  p=record(p,{preset:'goodFriday',role:'P',level:'choice',percent:90}).progress;
  assert.equal(G('nextRecommended')(p),null,'all playable celebrations served');
  // Stored progress is cleaned on load.
  const clean=G('normaliseProgress')({celebrations:{feria:{roles:{P:{mark:'served',best:500,plays:2},ZZ:{mark:'served'}}},bogus:{roles:{}}}});
  same(Object.keys(clean.celebrations),['feria']);same(Object.keys(clean.celebrations.feria.roles),['P']);
  assert.equal(clean.celebrations.feria.roles.P.best,100);
  assert.equal(G('normaliseProgress')('junk').celebrations&&Object.keys(G('normaliseProgress')(null).celebrations).length,0);
  const migrated=G('normaliseProgress')({_v:1,celebrations:{
    feria:{roles:{P:{mark:'attended',best:25,plays:1}}},
    dominica:{roles:{S:{mark:'served',best:75,plays:2}}},
    dominicaIncense:{roles:{T:{mark:'distinction',best:95,plays:3}}}
  }});
  assert.equal(rank(migrated).id,'senior','legacy completions count without losing progress');
  assert.equal(G('celebrationStatus')(migrated,'feria').stars,1);
  assert.equal(G('celebrationStatus')(migrated,'dominica').stars,2);
  assert.equal(G('celebrationStatus')(migrated,'dominicaIncense').stars,3);
  same(G('celebrationStatus')(migrated,'feria').completedRoles,['P']);
  for(const level of ['watch','guided','choice','timed','expert']){
    const completed=record(G('emptyProgress')(),{preset:'weekday',role:'P',level,percent:0}).progress;
    assert.equal(rank(completed).id,'server',level+' with no score earns the milestone');
    assert.equal(G('nextRank')(completed).rank.id,'senior');
    assert.equal(G('nextRecommended')(completed).id,'dominica');
  }
  let zeroScore=G('emptyProgress')();
  for(const preset of ['weekday','sunday','sundayIncense','solemnity','pontifical','nativity']){
    zeroScore=record(zeroScore,{preset,role:'P',level:'choice',percent:0}).progress;
  }
  assert.equal(rank(zeroScore).id,'mc','all available milestones can be earned without a passing score');
  let stars=record(G('emptyProgress')(),{preset:'weekday',role:'P',level:'choice',percent:95}).progress;
  stars=record(stars,{preset:'weekday',role:'P',level:'guided',percent:100}).progress;
  stars=record(stars,{preset:'weekday',role:'P',level:'choice',percent:0}).progress;
  assert.equal(G('celebrationStatus')(stars,'feria').stars,3,'replaying never lowers earned stars');
  assert.equal(stars.celebrations.feria.roles.P.best,95,'Guided does not inflate the best scored result');
  assert.equal(stars.celebrations.feria.roles.P.plays,3);
  // The credited celebration follows the final options.
  const pfo=G('presetForOptions');
  const opts=(role,preset)=>G('normaliseGameOptions')(role,{...presets[preset].fields,serverCount:Number(presets[preset].fields.serverCount),readerCount:Number(presets[preset].fields.readerCount),
    bells:{start:presets[preset].fields.bellStart,epiclesis:presets[preset].fields.bellEpiclesis,elevation:presets[preset].fields.bellElevation}}).options;
  for(const id of Object.keys(presets).filter(id=>!presets[id].fields.rite))assert.equal(pfo(opts('P',id),id),id,id+' round-trips');
  assert.equal(pfo(opts('T','sunday'),'sunday'),'sundayIncense','the thurifer brings incense to Sunday');
  assert.equal(pfo(opts('E','weekday'),'weekday'),'weekday','an EMHC on a weekday still credits the weekday');
  assert.equal(pfo(opts('E','weekday'),'custom'),'custom');
  for(const id of ['adorationLay','benediction','benedictionDeacon']){
    const role=G('EXPOSITION_ROLES')[presets[id].fields.minister][0];
    assert.equal(pfo(opts(role,id),id),id,id+' round-trips with its minister');
    assert.equal(pfo(opts('PEW',id),id),id,id+' round-trips from the pew');
  }
  for(const id of ['baptism','baptismDeacon']){
    const role=G('BAPTISM_ROLES')[presets[id].fields.minister][0];
    assert.equal(pfo(opts(role,id),id),id,id+' round-trips with its minister');
    assert.equal(pfo(opts('S',id),id),id,id+' round-trips from the server');
  }
  assert.equal(pfo(opts('P','baptismMass'),'sunday'),'baptismMass','Mass with Baptism is its own preset');
  assert.equal(pfo(opts('T','adorationLay'),'adorationLay'),'adorationLay','a thurifer at lay-led adoration still credits it');
  assert.equal(pfo(opts('P','weekday'),'benediction'),'weekday');
  assert.equal(pfo({...opts('P','weekday'),music:'sung',gloria:true},'benediction'),'custom','a Mass is never credited as Benediction');
}
// ---- round 11: Exposition, adoration and Benediction (HCWEOM 82-100; CIC 943) ----
{
  const presets=G('GAME_PRESETS');
  const raw=id=>({...presets[id].fields,serverCount:Number(presets[id].fields.serverCount)});
  const lay=setup('E',raw('adorationLay')),priest=setup('P',raw('benediction'));
  assert.equal(lay.options.rite,'exposition');assert.equal(lay.options.minister,'lay');
  same([...lay.scenario.visible],['E','S']);same([...priest.scenario.visible],['P','S','T']);
  let keys=STEPS.map(s=>s.key);
  assert.ok(keys.every(k=>typeof k==='string'&&k.startsWith('exp:')),'string keys keep Mass special cases away');
  assert.ok(keys.includes('exp:blessing')&&keys.includes('exp:incense'));
  assert.ok(STEPS.find(s=>s.key==='exp:blessing').acts.P.some(([a])=>/blesses the people/.test(a)));
  // The lay form never blesses with the Sacrament (HCWEOM 91; CIC 943).
  setup('E',raw('adorationLay'));
  keys=STEPS.map(s=>s.key);
  assert.ok(!keys.includes('exp:blessing'),'no Benediction without a Priest');
  assert.ok(!STEPS.some(s=>Object.values(s.acts||{}).flat().some(([a])=>/bless/.test(a))),'no blessing acts in the lay form');
  assert.ok(STEPS.every(s=>s.ref),'every step cites its source');
  // Props: the Sacrament leaves the tabernacle, rests in the monstrance and returns.
  const lunette=run("STEPS.map((_,i)=>propAt(i,'lunette',1,Object.fromEntries(Object.keys(ACTORS).map(a=>[a,actorAt(i,a,1)]))))");
  same(lunette[keys.indexOf('exp:silence')].at,[500,160]);
  assert.equal(lunette.at(-1).h,true,'reposed at the end');
  // Duties exist for every role present; the book holds only this rite's texts.
  for(const [role,form] of [['E','adorationLay'],['S','adorationLay'],['P','benediction'],['S','benediction'],['T','benediction'],['PEW','benediction']]){
    setup(role,raw(form));
    assert.ok(G('deriveDuties')(role,STEPS,setup(role,raw(form)).options).length>0,role+' has duties in '+form);
  }
  setup('P',raw('benediction'));
  const book=G('buildBook')('P',STEPS);
  assert.ok(book.length&&book.every(p=>['Exposition','Adoration','Benediction','Reposition'].includes(p.part)));
  // Option rules: up to two servers, incense needs a thurifer, Mass-only options off.
  const norm=G('normaliseGameOptions');
  assert.equal(norm('T',raw('adorationLay')).options.incense,true);
  assert.equal(norm('T',raw('adorationLay')).options.serverCount,2);
  assert.equal(norm('E',{...raw('adorationLay'),serverCount:5,incense:true}).options.serverCount,2);
  assert.equal(norm('E',{...raw('adorationLay'),serverCount:1,incense:true}).options.incense,false);
  assert.equal(norm('P',raw('benediction')).options.deacon,false);
  assert.throws(()=>norm('P',raw('adorationLay')),/has no part/);
  assert.throws(()=>norm('D',raw('benediction')),/has no part/);
  // The Deacon form (HCWEOM 91-92, 99): the Deacon exposes, incenses and blesses, in cope and humeral veil.
  const deacon=setup('D',raw('benedictionDeacon'));
  same([...deacon.scenario.visible],['D','S','T']);
  assert.equal(deacon.options.deacon,true);assert.equal(deacon.scenario.vesture.role,'D');
  const blessing=STEPS.find(s=>s.key==='exp:blessing');
  assert.ok(blessing.acts.D.some(([a])=>/blesses the people/.test(a))&&!blessing.acts.P);
  same(Object.keys(blessing.veil),['D']);
  assert.ok(STEPS.every(s=>!Object.keys(s.mv||{}).includes('P')),'no Priest in the Deacon form');
  assert.ok(G('deriveDuties')('D',STEPS,deacon.options).length>0);
  assert.throws(()=>norm('P',raw('benedictionDeacon')),/has no part/);
  const dPre=G('devotionPreTasks')('D',deacon.options,[952,250]);
  assert.ok(dPre[0].correct.includes('cope'));assert.ok(dPre.some(t=>t.id==='bless'&&/ordinary minister/.test(t.correct)));
  assert.ok(G('devotionPostTasks')('D',{}).some(t=>/cope/.test(t.correct)));
  assert.equal(priest.scenario.vesture.role,'P');assert.equal(lay.scenario.vesture,null,'the lay minister wears no cope');
  same(G('switchableRoles')(new Set(['P','S','T']),norm('P',raw('benediction')).options),['P','S','T','PEW']);
  // Before and after: cope for the Priest, the authorisation question for the lay minister.
  const pre=G('devotionPreTasks');
  assert.ok(pre('P',norm('P',raw('benediction')).options,[952,250])[0].correct.includes('cope'));
  assert.ok(pre('E',norm('E',raw('adorationLay')).options,[952,250]).some(t=>/not bless/.test(t.correct)));
  assert.equal(pre('PEW',norm('PEW',raw('benediction')).options)[0].id,'stoup');
  assert.equal(G('devotionPostTasks')('PEW',{})[0].id,'leave');
  assert.ok(G('devotionPostTasks')('E',{}).some(t=>/tabernacle is locked/.test(t.correct)));
  // Mass still builds afterwards.
  setup('P',{});assert.equal(STEPS[0].key,0);
}
// ---- round 17: Mass with the Bishop ----
{
  const norm=G('normaliseGameOptions'),presets=G('GAME_PRESETS');
  let r=norm('MB',{deacon:false,lector:false,serverCount:0});
  assert.equal(r.options.bishop,true,'a bearer brings the Bishop');
  assert.equal(r.options.deacon,true);assert.equal(r.options.lector,true);assert.ok(r.options.serverCount>=1);
  assert.ok(r.notes.some(n=>/Pontificales ritus 6/.test(n)));
  r=norm('P',{});assert.equal(r.options.bishop,false,'the Bishop is optional');
  const raw={...presets.pontifical.fields,serverCount:Number(presets.pontifical.fields.serverCount)};
  const {options,scenario}=setup('P',raw);
  assert.equal(G('presetForOptions')(options,'pontifical'),'pontifical');
  assert.equal(G('celebrationForPreset')('pontifical').id,'pontifical');
  assert.ok(scenario.visible.has('MB')&&scenario.visible.has('CB'));
  assert.equal(G('gameRoleName')('P',options),'Bishop');
  assert.equal(G('gameRoleName')('P',{}),'Priest');
  // The homily from the cathedra is not a choice for the Bishop.
  assert.ok(!G('deriveDuties')('P',STEPS,options).some(d=>d.type==='homily'));
  for(const role of ['MB','CB']){
    const duties=G('deriveDuties')(role,STEPS,options);
    assert.ok(duties.length>5,role+' has duties');
    assert.ok(duties.some(d=>/mitre|staff/.test(d.text)),role+' handles the insignia');
    const pre=G('preMassTasks')(role,options);
    assert.ok(pre.some(t=>/vimp/.test(t.correct)),role+' vests with a vimp');
  }
  assert.ok(G('procOrder')(options,G('serverTeam')(options.serverCount)).includes('Bishop'));
  assert.ok(G('sacristanSetup')(options).some(i=>i.id==='vimps'&&i.needed));
  assert.ok(G('deriveCues')(scenario.visible,STEPS).some(c=>c.role==='MB'||c.role==='CB'),'the M.C. cues the bearers');
  // Without the Bishop the bearers are absent and the Priest is named as before.
  const plain=setup('P',{...raw,bishop:false});
  assert.ok(!plain.scenario.visible.has('MB'));
  assert.equal(G('presetForOptions')(plain.options,'pontifical'),'pontifical','a changed preset still credits the chosen celebration');
}
// ---- round 18: Confirmation within Mass ----
{
  const norm=G('normaliseGameOptions'),presets=G('GAME_PRESETS');
  let r=norm('S',{confirmation:true,bishop:false,creed:true,deacon:false,solemnBlessing:false});
  assert.ok(r.options.bishop&&r.options.deacon&&!r.options.creed&&r.options.solemnBlessing,'the Bishop confirms; no Creed');
  assert.ok(r.notes.some(n=>/Ordo Confirmationis 31/.test(n)));
  assert.equal(norm('P',{}).options.confirmation,false);
  assert.equal(norm('E',{rite:'exposition',confirmation:true}).options.confirmation,false,'not at Exposition');
  const raw={...presets.confirmation.fields,serverCount:Number(presets.confirmation.fields.serverCount)};
  const {options,scenario}=setup('D',raw);
  assert.equal(G('presetForOptions')(options,'confirmation'),'confirmation');
  assert.equal(G('celebrationForPreset')('confirmation').id,'confirmation');
  assert.ok(scenario.visible.has('K')&&scenario.visible.has('SP'));
  assert.ok(!STEPS.some(s=>s.key===15),'no Creed');
  assert.ok(G('deriveDuties')('D',STEPS,options).some(d=>/chrism|candidates/.test(d.text)),'the Deacon presents the candidates and the chrism');
  assert.ok(G('deriveDuties')('S',STEPS,options).some(d=>/pours water over the Bishop/.test(d.text)),'a server washes the Bishop\u2019s hands');
  for(const role of ['MB','CB','P','PEW','MC','SAC'])setup(role,raw);
  const items=G('sacristanSetup')(options);
  assert.ok(items.some(i=>i.id==='chrism'&&i.needed&&i.places.includes('credence')));
  assert.ok(G('sacristanPackAway')(options).some(i=>i.id==='chrismBack'&&i.needed));
  assert.ok(!G('sacristanSetup')(setup('P',{}).options).some(i=>i.id==='chrism'&&i.needed));
  assert.equal(G('GameIcons').iconFor('anoints the forehead with chrism, tracing the cross'),'chrism');
  assert.ok(!G('deriveCues')(scenario.visible,STEPS).some(c=>c.role==='K'||c.role==='SP'),'the candidates are not cued as ministers');
  assert.equal(G('presetForOptions')(setup('D',{...presets.pontifical.fields,serverCount:5}).options,'pontifical'),'pontifical','the plain Bishop\u2019s Mass is not Confirmation');
  setup('P',{});assert.equal(STEPS[0].key,0);
}
// ---- round 19: Christmas Mass during the Night ----
{
  const norm=G('normaliseGameOptions'),presets=G('GAME_PRESETS');
  let r=norm('P',{nativity:true,confirmation:true,creed:false,gloria:false,eucharisticPrayer:'IV'});
  assert.ok(r.options.nativity&&!r.options.confirmation&&r.options.creed&&r.options.gloria&&r.options.eucharisticPrayer==='I');
  for(const ref of ['GIRM 372','GIRM 53','GIRM 68','GIRM 365d'])assert.ok(r.notes.some(n=>n.includes(ref)),ref);
  assert.equal(norm('P',{}).options.nativity,false);
  assert.equal(norm('E',{rite:'exposition',nativity:true}).options.nativity,false,'not at Exposition');
  const raw={...presets.nativity.fields,serverCount:Number(presets.nativity.fields.serverCount)};
  const {options,scenario}=setup('S',raw);
  assert.equal(G('presetForOptions')(options,'nativity'),'nativity');
  assert.equal(G('presetForOptions')(setup('P',{...presets.solemnity.fields,serverCount:Number(presets.solemnity.fields.serverCount)}).options,'solemnity'),'solemnity','a plain solemnity is not Christmas');
  assert.equal(G('celebrationForPreset')('nativity').id,'nativity');
  setup('S',raw);
  assert.equal(STEPS[0].key,-.5,'the Proclamation comes first');
  assert.ok(scenario.visible.has('Ps'));
  assert.ok(G('deriveDuties')('S',STEPS,options).some(d=>/genuflect/.test(d.text)&&d.key===15),'the server genuflects at the Creed');
  for(const role of ['D','T','MC','SAC','PEW','P'])setup(role,raw);
  const items=G('sacristanSetup')(options);
  assert.ok(items.some(i=>i.id==='proclamation'&&i.needed&&i.places.includes('ambo')));
  assert.ok(!G('sacristanSetup')(setup('P',{}).options).some(i=>i.id==='proclamation'&&i.needed));
  setup('P',{});assert.equal(STEPS[0].key,0);
}
// ---- round 20: Candlemas (the Presentation of the Lord) ----
{
  const norm=G('normaliseGameOptions'),presets=G('GAME_PRESETS');
  let r=norm('P',{candlemas:true,gloria:false,introductory:'sprinkling',eucharisticPrayer:'IV',bishop:true,confirmation:true});
  const o=r.options;
  assert.ok(o.candlemas&&o.gloria&&o.introductory==='A'&&o.eucharisticPrayer==='III'&&!o.bishop&&!o.confirmation);
  for(const ref of ['n. 7','GIRM 365d'])assert.ok(r.notes.some(n=>n.includes(ref)),ref);
  assert.ok(r.notes.some(n=>/Bishop was switched off/.test(n)));
  assert.ok(r.notes.some(n=>/Confirmation .*switched off/.test(n)));
  r=norm('P',{candlemas:true,nativity:true});
  assert.ok(!r.options.candlemas&&r.options.nativity,'Christmas wins');
  r=norm('MB',{candlemas:true});
  assert.ok(!r.options.candlemas&&r.options.bishop,'the bearers play the Bishop’s Mass');
  assert.equal(norm('P',{}).options.candlemas,false);
  assert.equal(norm('E',{rite:'exposition',candlemas:true}).options.candlemas,false,'not at Exposition');
  const raw={...presets.candlemas.fields,serverCount:Number(presets.candlemas.fields.serverCount)};
  const {options,scenario}=setup('S',raw);
  assert.equal(G('presetForOptions')(options,'candlemas'),'candlemas');
  assert.equal(G('presetForOptions')(setup('P',{...presets.sundayIncense.fields,serverCount:5}).options,'sundayIncense'),'sundayIncense','a plain Sunday is not Candlemas');
  assert.equal(G('celebrationForPreset')('candlemas').id,'candlemas');
  setup('S',raw);
  assert.equal(STEPS[0].title,'Blessing of Candles');
  assert.ok(G('deriveDuties')('S',STEPS,options).some(d=>d.key===-.5&&/holy water/.test(d.text)),'the server holds the holy water');
  for(const role of ['P','D','T','C1','X','MC','SAC','PEW','L','AV'])setup(role,{...raw,projector:role==='AV'});
  const items=G('sacristanSetup')(options);
  assert.ok(items.some(i=>i.id==='faithfulCandles'&&i.needed&&i.places.includes('procession')));
  assert.ok(items.some(i=>i.id==='aspersory'&&i.needed&&i.places.includes('procession')));
  assert.ok(G('sacristanPackAway')(options).some(i=>i.id==='aspersoryBack'&&i.needed));
  assert.ok(!G('sacristanSetup')(setup('P',{}).options).some(i=>i.id==='faithfulCandles'&&i.needed));
  const av=setup('AV',{...raw,projector:true});
  const cues=G('deriveMediaCues')(STEPS,null,av.options,'all');
  assert.ok(cues.some(c=>c.part==='candles'),'a slide for the antiphon at the lighting of candles');
  assert.ok(cues.some(c=>c.part==='entrance'&&/Simeon/.test(c.title)));
  assert.ok(!cues.some(c=>c.part==='confiteor'||c.part==='kyrie'),'no Penitential Act or Kyrie');
  // With incense and fewer than five servers, the first server holds the holy water, then brings the thurible and leads.
  for(let serverCount=1;serverCount<=5;serverCount++)for(const deacon of [true,false]){
    const small=setup('S',{...raw,serverCount,incense:true,deacon}).options;
    assert.ok(small.incense&&small.candlemas&&small.serverCount===serverCount);
    const acts=G('deriveDuties')('S',STEPS,small).filter(d=>d.key===-.5&&d.type==='act').map(d=>d.text);
    same(acts,['holds the holy water for the Priest',...(serverCount<5?['puts the holy water down on the gift table','brings the thurible to the Priest']:[])]);
    assert.equal(G('deriveDuties')('S',STEPS,small).some(d=>d.key===0&&/holy water back/.test(d.text)),serverCount===5);
    // The player is asked for every stop, and nothing changes hands before the server is there.
    const moves=key=>G('deriveDuties')('S',STEPS,small).filter(d=>d.key===key&&d.type==='move'),blessing=moves(-.5);
    same(blessing.map(d=>d.place),serverCount<5?['giftTable','procession','nave']:[]);
    if(serverCount<5){
      const [toTable,toPriest]=blessing,held=(name,u)=>G('propAt')(0,name,u,G('START_POS')).by;
      assert.equal(held('ewer',toTable.end),'S','the holy water is carried to the gift table');
      assert.ok(!held('thurible',toTable.end)&&!held('ewer',toPriest.t)&&held('thurible',toPriest.t)==='S','and changed for the thurible there');
    }
  }
  setup('P',{});assert.equal(STEPS[0].key,0);
}
// ---- round 21: Ash Wednesday ----
{
  const norm=G('normaliseGameOptions'),presets=G('GAME_PRESETS');
  let r=norm('P',{ashWednesday:true,gloria:true,creed:true,introductory:'sprinkling',eucharisticPrayer:'IV',bishop:true,confirmation:true});
  const o=r.options;
  assert.ok(o.ashWednesday&&!o.gloria&&!o.creed&&o.introductory==='A'&&o.eucharisticPrayer==='III'&&!o.bishop&&!o.confirmation);
  for(const ref of ['GIRM 53','GIRM 68','GIRM 365d','GIRM 372','Ash Wednesday'])assert.ok(r.notes.some(n=>n.includes(ref)),ref);
  for(const other of [{candlemas:true},{nativity:true}]){
    r=norm('P',{ashWednesday:true,...other});
    assert.ok(!r.options.ashWednesday,'a different day wins');
  }
  assert.ok(!norm('CB',{ashWednesday:true}).options.ashWednesday,'the bearers play the Bishop\u2019s Mass');
  assert.equal(norm('P',{}).options.ashWednesday,false);
  assert.equal(norm('E',{rite:'exposition',ashWednesday:true}).options.ashWednesday,false,'not at Exposition');
  const raw={...presets.ashWednesday.fields,serverCount:Number(presets.ashWednesday.fields.serverCount)};
  const {options}=setup('S',raw);
  assert.equal(G('presetForOptions')(options,'ashWednesday'),'ashWednesday');
  assert.equal(G('presetForOptions')(setup('P',{...presets.sunday.fields,serverCount:Number(presets.sunday.fields.serverCount)}).options,'sunday'),'sunday','a plain Sunday is not Ash Wednesday');
  assert.equal(G('celebrationForPreset')('ashWednesday').id,'ashWednesday');
  setup('D',raw);
  assert.ok(G('deriveDuties')('D',STEPS,options).some(d=>d.key===14.3&&/ashes/.test(d.text)),'the Deacon holds the ashes');
  setup('S',raw);
  assert.ok(G('deriveDuties')('S',STEPS,options).some(d=>d.key===14.3),'the server holds the holy water');
  for(const role of ['P','D','S','C1','X','MC','SAC','PEW','L','AV'])setup(role,{...raw,projector:role==='AV'});
  const items=G('sacristanSetup')(options);
  assert.ok(items.some(i=>i.id==='ashes'&&i.needed&&i.places.includes('credence')));
  assert.ok(items.some(i=>i.id==='aspersory'&&i.needed&&i.places.includes('credence')));
  assert.ok(items.some(i=>i.id==='missal'&&/blessing of ashes/.test(i.name)));
  const away=G('sacristanPackAway')(options);
  assert.ok(away.some(i=>i.id==='aspersoryBack'&&i.needed)&&away.some(i=>i.id==='ashesAway'&&i.needed));
  assert.ok(!G('sacristanSetup')(setup('P',{}).options).some(i=>i.id==='ashes'&&i.needed));
  const av=setup('AV',{...raw,projector:true});
  const cues=G('deriveMediaCues')(STEPS,null,av.options,'all');
  assert.ok(cues.some(c=>c.part==='ashes'),'music during the giving of ashes');
  assert.ok(cues.some(c=>c.part==='alleluia'&&/no Alleluia/.test(c.title)));
  assert.ok(!cues.some(c=>c.part==='confiteor'||c.part==='kyrie'||c.part==='gloria'||c.part==='creed'));
  setup('P',{});assert.equal(STEPS[0].key,0);
}
// ---- round 22: Baptism of children, within Mass and on its own (Ordo Baptismi Parvulorum; CIC 861) ----
{
  const norm=G('normaliseGameOptions'),presets=G('GAME_PRESETS');
  const raw=id=>({...presets[id].fields,serverCount:Number(presets[id].fields.serverCount),readerCount:Number(presets[id].fields.readerCount||1)});
  // Within Mass: no Creed, the reception replaces the Penitential Act, the solemn blessing of the parents.
  let r=norm('P',{baptism:true,creed:true,introductory:'sprinkling',solemnBlessing:false});
  assert.ok(r.options.baptism&&!r.options.creed&&r.options.introductory==='A'&&r.options.solemnBlessing);
  assert.ok(r.notes.filter(n=>/Ordo Baptismi Parvulorum 29/.test(n)).length===2);
  for(const other of [{nativity:true},{candlemas:true},{ashWednesday:true},{confirmation:true},{bishop:true}]){
    r=norm('P',{baptism:true,...other});
    assert.ok(!r.options.baptism&&r.notes.some(n=>/Baptism within Mass is not combined/.test(n)),JSON.stringify(other)+' wins');
  }
  assert.ok(!norm('MB',{baptism:true}).options.baptism,'the bearers play the Bishop\u2019s Mass');
  assert.equal(norm('P',{}).options.baptism,false);
  assert.equal(norm('E',{rite:'exposition',baptism:true}).options.baptism,false,'not at Exposition');
  const {options,scenario}=setup('S',raw('baptismMass'));
  assert.equal(G('presetForOptions')(options,'baptismMass'),'baptismMass');
  assert.equal(G('presetForOptions')(setup('P',raw('sunday')).options,'sunday'),'sunday','a plain Sunday is not a Baptism');
  assert.ok(scenario.visible.has('BP')&&scenario.visible.has('GP'));
  setup('S',raw('baptismMass'));
  assert.ok(!STEPS.some(s=>s.key===15)&&!STEPS.some(s=>[3,4,5,6].includes(s.key)),'no Creed or Penitential Act');
  assert.ok(STEPS.some(s=>s.key===16.6),'the baptism follows the litany');
  for(const role of ['P','D','S','X','C1','MC','SAC','PEW','L','AV'])setup(role,{...raw('baptismMass'),projector:role==='AV'});
  setup('D',raw('baptismMass'));
  assert.ok(G('deriveDuties')('D',STEPS,options).some(d=>/oil|chrism|font/.test(d.text)),'the Deacon assists at the font');
  assert.ok(!G('deriveCues')(scenario.visible,STEPS).some(c=>c.role==='BP'||c.role==='GP'),'the family is not cued as ministers');
  const items=G('sacristanSetup')(options);
  for(const id of ['chrism','oilCat','fontWater','garment','bcandle','register'])assert.ok(items.some(i=>i.id===id&&i.needed),id+' is needed');
  assert.ok(items.find(i=>i.id==='chrism').places.includes('font'));
  const away=G('sacristanPackAway')(options);
  for(const id of ['chrismBack','oilCatBack','paschalOut'])assert.ok(away.some(i=>i.id===id&&i.needed),id);
  assert.ok(!G('sacristanSetup')(setup('P',{}).options).some(i=>['oilCat','garment','bcandle'].includes(i.id)&&i.needed));
  const av=setup('AV',{...raw('baptismMass'),projector:true});
  const cues=G('deriveMediaCues')(STEPS,null,av.options,'all');
  assert.ok(cues.some(c=>c.part==='litany')&&cues.some(c=>c.part==='promises'));
  assert.ok(!cues.some(c=>c.part==='confiteor'||c.part==='kyrie'||c.part==='creed'));
  const icon=G('GameIcons').iconFor;
  assert.equal(icon('anoints the child with the oil of catechumens'),'chrism');
  assert.equal(icon('Put the white garment on the child'),'vestment');
  assert.equal(icon('Light the baptismal candle from the paschal candle'),'candle');
  // Outside Mass: the Priest or the Deacon (CIC 861), with at most one server.
  for(const id of ['baptism','baptismDeacon']){
    const minister=presets[id].fields.minister,cel=minister==='deacon'?'D':'P';
    const s=setup(cel,raw(id));
    assert.equal(s.options.rite,'baptism');assert.equal(s.options.baptism,true);
    assert.equal(s.options.deacon,minister==='deacon');
    assert.ok(STEPS.every(st=>typeof st.key==='string'&&st.key.startsWith('bap:')),'string keys keep Mass special cases away');
    assert.ok(G('deriveDuties')(cel,STEPS,s.options).length>5,cel+' has duties');
    assert.ok(G('deriveDuties')('S',STEPS,setup('S',raw(id)).options).length>0,'the server has duties');
    setup('PEW',raw(id));
    for(const role of ['X','T','E','MC','SAC','MB',minister==='deacon'?'P':'D'])assert.throws(()=>norm(role,raw(id)),/has no part/,id+' refuses '+role);
    same(G('switchableRoles')(new Set([cel,'S','BP','GP']),s.options),[cel,'S','PEW']);
    assert.equal(G('celebrationForPreset')(id).id,'baptism');
  }
  assert.equal(norm('S',{...raw('baptism'),serverCount:0}).options.serverCount,1,'the server role adds a server');
  assert.equal(norm('P',{...raw('baptism'),serverCount:4,incense:true}).options.serverCount,1);
  assert.equal(norm('P',{...raw('baptism'),incense:true}).options.incense,false);
  const pre=G('devotionPreTasks'),post=G('devotionPostTasks');
  const dOpts=norm('D',raw('baptismDeacon')).options;
  assert.ok(pre('D',dOpts,[952,250]).some(t=>t.id==='minister'&&/ordinary minister/.test(t.correct)),'the Deacon may baptize');
  assert.ok(pre('P',norm('P',raw('baptism')).options,[952,250])[0].correct.includes('white stole'));
  assert.ok(pre('S',norm('S',raw('baptism')).options,[948,222]).some(t=>/oils of catechumens and chrism/.test(t.correct)));
  assert.equal(pre('PEW',norm('PEW',raw('baptism')).options)[0].id,'arrive');
  assert.equal(post('PEW',dOpts)[0].id,'leave');
  assert.ok(post('D',dOpts).some(t=>/register/.test(t.correct)));
  assert.ok(post('S',dOpts).some(t=>/ambry/.test(t.correct)));
  assert.ok(post('E',{rite:'exposition'}).some(t=>/tabernacle is locked/.test(t.correct)),'Exposition keeps its own tasks');
  setup('P',{});assert.equal(STEPS[0].key,0);
}
// ---- round 23: Funerals, the Funeral Mass and the funeral liturgy outside Mass (OCF 14, 154-203; GIRM 380-385) ----
{
  const norm=G('normaliseGameOptions'),presets=G('GAME_PRESETS');
  const raw=id=>({...presets[id].fields,serverCount:Number(presets[id].fields.serverCount),readerCount:Number(presets[id].fields.readerCount||1)});
  // Within Mass: no Gloria or Creed, the reception replaces the Penitential Act, the commendation replaces the blessing.
  let r=norm('P',{funeral:true,gloria:true,creed:true,introductory:'sprinkling',solemnBlessing:true});
  assert.ok(r.options.funeral&&!r.options.gloria&&!r.options.creed&&r.options.introductory==='A'&&!r.options.solemnBlessing);
  assert.equal(r.notes.length,4);
  for(const other of [{nativity:true},{candlemas:true},{ashWednesday:true},{confirmation:true},{bishop:true},{baptism:true}]){
    r=norm('P',{funeral:true,...other});
    assert.ok(!r.options.funeral&&r.notes.some(n=>/Funeral Mass is not combined/.test(n)),JSON.stringify(other)+' wins');
  }
  assert.ok(!norm('MB',{funeral:true}).options.funeral,'the bearers play the Bishop\u2019s Mass');
  assert.equal(norm('P',{}).options.funeral,false);
  assert.equal(norm('E',{rite:'exposition',funeral:true}).options.funeral,false,'not at Exposition');
  assert.equal(norm('P',{rite:'baptism',funeral:true}).options.funeral,false,'not at a Baptism');
  const {options,scenario}=setup('S',raw('funeralMass'));
  assert.equal(G('presetForOptions')(options,'funeralMass'),'funeralMass');
  assert.equal(G('celebrationForPreset')('funeralMass').id,'funeral');
  assert.ok(scenario.visible.has('FD')&&scenario.visible.has('FM'));
  setup('S',raw('funeralMass'));
  assert.ok(!STEPS.some(s=>[3,4,5,6,7,15,39].includes(s.key)),'no greeting, Penitential Act, Gloria, Creed or blessing');
  assert.ok(STEPS.some(s=>s.key===38.5)&&STEPS.some(s=>s.key===40),'the commendation and the procession out');
  for(const role of ['P','D','S','T','X','C1','MC','SAC','PEW','L','AV'])setup(role,{...raw('funeralMass'),projector:role==='AV'});
  setup('T',raw('funeralMass'));
  assert.ok(G('deriveDuties')('T',STEPS,options).some(d=>d.key>=38&&d.key<39),'the thurifer serves the commendation');
  assert.ok(!G('deriveCues')(scenario.visible,STEPS).some(c=>c.role==='FD'||c.role==='FM'),'the family is not cued as ministers');
  const items=G('sacristanSetup')(options);
  for(const id of ['funeralWater','funeralPall','paschalFuneral','funeralVest'])assert.ok(items.some(i=>i.id===id&&i.needed),id+' is needed');
  assert.ok(items.find(i=>i.id==='paschalFuneral').places.includes('coffinPlace'));
  assert.ok(items.find(i=>i.id==='missal').name.includes('final commendation'));
  const away=G('sacristanPackAway')(options);
  assert.ok(away.some(i=>i.id==='pallAway'&&i.needed)&&away.find(i=>i.id==='paschalOut').places.includes('coffinPlace'));
  assert.ok(!G('sacristanSetup')(setup('P',{}).options).some(i=>['funeralWater','funeralPall','paschalFuneral'].includes(i.id)&&i.needed));
  const av=setup('AV',{...raw('funeralMass'),projector:true});
  const cues=G('deriveMediaCues')(STEPS,null,av.options,'all');
  assert.ok(cues.some(c=>c.part==='farewell')&&cues.some(c=>c.part==='paradisum'));
  assert.ok(!cues.some(c=>['confiteor','kyrie','gloria','creed','recessional'].includes(c.part)));
  const icon=G('GameIcons').iconFor;
  assert.equal(icon('The bearers carry the coffin out'),'coffin');
  assert.equal(icon('Place the white pall on the coffin'),'coffin');
  assert.equal(icon('Help place the white pall'),'vestment');
  // Outside Mass: the Priest, or the Deacon when no Priest is available (OCF 14), with up to two servers.
  for(const id of ['funeral','funeralDeacon']){
    const minister=presets[id].fields.minister,cel=minister==='deacon'?'D':'P';
    const s=setup(cel,raw(id));
    assert.equal(s.options.rite,'funeral');assert.equal(s.options.funeral,true);assert.equal(s.options.incense,true);
    assert.equal(s.options.deacon,minister==='deacon');
    assert.ok(STEPS.every(st=>typeof st.key==='string'&&st.key.startsWith('fun:')),'string keys keep Mass special cases away');
    assert.ok(G('deriveDuties')(cel,STEPS,s.options).length>5,cel+' has duties');
    for(const role of ['S','T'])assert.ok(G('deriveDuties')(role,STEPS,setup(role,raw(id)).options).length>0,role+' has duties');
    setup('PEW',raw(id));
    for(const role of ['X','E','MC','SAC','MB','L',minister==='deacon'?'P':'D'])assert.throws(()=>norm(role,raw(id)),/has no part/,id+' refuses '+role);
    same(G('switchableRoles')(new Set([cel,'S','T','FD','FM']),s.options),[cel,'S','T','PEW']);
    assert.equal(G('celebrationForPreset')(id).id,'funeral');
    assert.equal(G('presetForOptions')(s.options,id),id);
  }
  assert.equal(norm('T',{...raw('funeral'),serverCount:0}).options.serverCount,2,'the thurifer role adds two servers');
  r=norm('P',{...raw('funeral'),serverCount:1,incense:true}).options;
  assert.ok(r.serverCount===1&&!r.incense,'no thurifer, no incense');
  assert.equal(norm('P',{...raw('funeral'),serverCount:5}).options.serverCount,2);
  const pre=G('devotionPreTasks'),post=G('devotionPostTasks');
  const dOpts=norm('D',raw('funeralDeacon')).options;
  assert.ok(pre('D',dOpts,[952,250]).some(t=>t.id==='minister'&&/no Priest is available/.test(t.correct)),'the Deacon may lead it');
  assert.ok(pre('P',norm('P',raw('funeral')).options,[952,250])[0].correct.includes('violet stole'));
  assert.ok(pre('S',norm('S',raw('funeral')).options,[948,222]).some(t=>/white pall/.test(t.correct)));
  assert.ok(pre('T',norm('T',raw('funeral')).options,[946,278]).some(t=>/Thurible/.test(t.correct)));
  assert.equal(pre('PEW',norm('PEW',raw('funeral')).options)[0].id,'arrive');
  assert.equal(post('PEW',dOpts)[0].id,'leave');
  assert.ok(post('T',dOpts).some(t=>/sand bucket/.test(t.correct)));
  assert.ok(post('S',dOpts).some(t=>/pall/.test(t.correct)));
  setup('P',{});assert.equal(STEPS[0].key,0);
}
// ---- round 24: Palm Sunday ----
{
  const norm=G('normaliseGameOptions'),presets=G('GAME_PRESETS');
  let r=norm('P',{palmSunday:true,gloria:true,creed:false,introductory:'sprinkling',eucharisticPrayer:'IV',bishop:true,confirmation:true});
  const o=r.options;
  assert.ok(o.palmSunday&&!o.gloria&&o.creed&&o.introductory==='A'&&o.eucharisticPrayer==='III'&&!o.bishop&&!o.confirmation);
  for(const ref of ['GIRM 53','GIRM 68','GIRM 365d','GIRM 372','Palm Sunday'])assert.ok(r.notes.some(n=>n.includes(ref)),ref);
  for(const other of [{candlemas:true},{nativity:true},{ashWednesday:true}]){
    r=norm('P',{palmSunday:true,...other});
    assert.ok(!r.options.palmSunday,'a different day wins');
  }
  assert.ok(!norm('CB',{palmSunday:true}).options.palmSunday,'the bearers play the Bishop\u2019s Mass');
  assert.equal(norm('P',{}).options.palmSunday,false);
  assert.equal(norm('E',{rite:'exposition',palmSunday:true}).options.palmSunday,false,'not at Exposition');
  const raw={...presets.palmSunday.fields,serverCount:Number(presets.palmSunday.fields.serverCount)};
  const {options}=setup('S',raw);
  assert.equal(G('presetForOptions')(options,'palmSunday'),'palmSunday');
  assert.equal(G('presetForOptions')(setup('P',{...presets.sundayIncense.fields,serverCount:5}).options,'sundayIncense'),'sundayIncense','a plain Sunday is not Palm Sunday');
  assert.equal(G('celebrationForPreset')('palmSunday').id,'palmSunday');
  setup('S',raw);
  assert.equal(STEPS[0].title,'Blessing of Palms');
  assert.ok(G('deriveDuties')('S',STEPS,options).some(d=>d.key===-.5&&/holy water/.test(d.text)),'the server holds the holy water');
  setup('D',raw);
  assert.ok(G('deriveDuties')('D',STEPS,options).some(d=>d.key===13&&/Passion/.test(d.title)),'the Deacon narrates the Passion');
  for(const role of ['P','D','S','C1','X','MC','SAC','PEW','L','AV'])setup(role,{...raw,projector:role==='AV'});
  const items=G('sacristanSetup')(options);
  assert.ok(items.some(i=>i.id==='palms'&&i.needed&&i.places.includes('procession')));
  assert.ok(items.some(i=>i.id==='passionTexts'&&i.needed&&i.places.includes('ambo')));
  assert.ok(items.some(i=>i.id==='aspersory'&&i.needed&&i.places.includes('procession')));
  assert.ok(items.some(i=>i.id==='missal'&&/commemoration of the entrance/.test(i.name)));
  const away=G('sacristanPackAway')(options);
  assert.ok(away.some(i=>i.id==='aspersoryBack'&&i.needed)&&away.some(i=>i.id==='palmsAway'&&i.needed));
  assert.ok(!G('sacristanSetup')(setup('P',{}).options).some(i=>i.id==='palms'&&i.needed));
  const av=setup('AV',{...raw,projector:true});
  const cues=G('deriveMediaCues')(STEPS,null,av.options,'all');
  assert.ok(cues.some(c=>c.part==='palms'),'music and slide during the blessing of palms');
  assert.ok(cues.some(c=>c.part==='entrance'&&/All Glory, Laud and Honour/.test(c.title)));
  assert.ok(cues.some(c=>c.part==='passion'),'slide and track for the Passion');
  assert.ok(!cues.some(c=>c.part==='confiteor'||c.part==='kyrie'||c.part==='gloria'));
  // With incense and fewer than five servers, the first server holds the holy water, then brings the thurible and leads.
  for(let serverCount=1;serverCount<=5;serverCount++)for(const deacon of [true,false]){
    const small=setup('S',{...raw,serverCount,incense:true,deacon}).options;
    assert.ok(small.incense&&small.palmSunday&&small.serverCount===serverCount);
    const acts=G('deriveDuties')('S',STEPS,small).filter(d=>d.key===-.5&&d.type==='act').map(d=>d.text);
    same(acts,['holds the holy water for the Priest',...(serverCount<5?['puts the holy water down on the gift table','brings the thurible to the Priest']:[])]);
    assert.equal(G('deriveDuties')('S',STEPS,small).some(d=>d.key===0&&/holy water back/.test(d.text)),serverCount===5);
    // The player is asked for every stop, and nothing changes hands before the server is there.
    const moves=key=>G('deriveDuties')('S',STEPS,small).filter(d=>d.key===key&&d.type==='move'),blessing=moves(-.5);
    same(blessing.map(d=>d.place),serverCount<5?['giftTable','procession','nave']:[]);
    if(serverCount<5){
      const [toTable,toPriest]=blessing,held=(name,u)=>G('propAt')(0,name,u,G('START_POS')).by;
      assert.equal(held('ewer',toTable.end),'S','the holy water is carried to the gift table');
      assert.ok(!held('thurible',toTable.end)&&!held('ewer',toPriest.t)&&held('thurible',toPriest.t)==='S','and changed for the thurible there');
    }
    // At the Collect a server who is still holding the thurible puts it down, then fetches the Missal, then brings it.
    const collect=moves(8),at=STEPS.findIndex(s=>s.key===8);
    same(collect.map(d=>d.place),[...(serverCount<5?['serverBench']:[]),'credence','bookStand','home']);
    const [fetch,bring]=collect.slice(-3);
    assert.notEqual(G('propAt')(at,'thurible',fetch.t,G('START_POS')).by,'S','the thurible is down before the Missal is fetched');
    assert.ok(G('propAt')(at,'missal',fetch.end-.01,G('START_POS')).at&&G('propAt')(at,'missal',bring.t,G('START_POS')).by==='S','the Missal is taken up at the credence');
  }
  setup('P',{});assert.equal(STEPS[0].key,0);
}

// ---- round 25: liturgical season ribbon and breviary ----
{
  const breviary=G('liturgicalBreviary');
  const presets=G('GAME_PRESETS');
  const on=d=>new Date(d+'T12:00:00');
  const ordinarySunday=on('2026-08-02');

  const palm=breviary(presets.palmSunday.fields,ordinarySunday);
  assert.equal(palm.colour,'red');
  assert.equal(palm.latinColour,'Ruber');
  assert.equal(palm.title,'Palm Sunday of the Passion of the Lord');
  assert.equal(palm.preface,'Preface of Palm Sunday (The Passion of the Lord)');
  assert.ok(palm.specialRites.some(r=>/palm branches/.test(r)));

  const ash=breviary(presets.ashWednesday.fields,ordinarySunday);
  assert.equal(ash.colour,'purple');
  assert.equal(ash.latinColour,'Violaceus');
  assert.equal(ash.title,'Ash Wednesday');
  assert.ok(ash.specialRites.some(r=>/ashes/.test(r)));

  const candle=breviary(presets.candlemas.fields,ordinarySunday);
  assert.equal(candle.colour,'white');
  assert.equal(candle.latinColour,'Albus');
  assert.ok(candle.specialRites.some(r=>/candles/.test(r)));

  const nat=breviary(presets.nativity.fields,ordinarySunday);
  assert.equal(nat.colour,'white');
  assert.equal(nat.latinColour,'Albus');
  assert.equal(nat.season,'Christmas');

  const conf=breviary(presets.confirmation.fields,ordinarySunday);
  assert.equal(conf.colour,'red');
  assert.equal(conf.latinColour,'Ruber');
  assert.ok(conf.specialRites.some(r=>/Chrism/.test(r)));

  const bish=breviary(presets.pontifical.fields,ordinarySunday);
  assert.equal(bish.colour,'white');
  assert.equal(bish.latinColour,'Albus');

  const sun=breviary(presets.sunday.fields,ordinarySunday);
  assert.equal(sun.season,'Ordinary Time');
  assert.equal(sun.colour,'green');
  assert.equal(sun.latinColour,'Viridis');

  // Seasonal Sunday colours across the liturgical year
  const advent2=breviary(presets.sunday.fields,on('2026-12-06'));
  assert.equal(advent2.season,'Advent');
  assert.equal(advent2.colour,'purple');
  assert.equal(advent2.latinColour,'Violaceus');

  const gaudete=breviary(presets.sunday.fields,on('2026-12-13'));
  assert.equal(gaudete.season,'Advent');
  assert.equal(gaudete.colour,'rose');
  assert.equal(gaudete.latinColour,'Rosaceus');

  const lent1=breviary(presets.sunday.fields,on('2026-02-22'));
  assert.equal(lent1.season,'Lent');
  assert.equal(lent1.colour,'purple');
  assert.equal(lent1.latinColour,'Violaceus');
  assert.ok(/without Alleluia/.test(lent1.acclamation));

  const laetare=breviary(presets.sunday.fields,on('2026-03-15'));
  assert.equal(laetare.season,'Lent');
  assert.equal(laetare.colour,'rose');
  assert.equal(laetare.latinColour,'Rosaceus');

  const easter2=breviary(presets.sunday.fields,on('2026-04-12'));
  assert.equal(easter2.season,'Easter');
  assert.equal(easter2.colour,'white');
  assert.equal(easter2.latinColour,'Albus');

  const pentecost=breviary(presets.sunday.fields,on('2026-05-24'));
  assert.equal(pentecost.season,'Easter');
  assert.equal(pentecost.colour,'red');
  assert.equal(pentecost.latinColour,'Ruber');

  const christmasSun=breviary(presets.sunday.fields,on('2026-12-27'));
  assert.equal(christmasSun.season,'Christmas');
  assert.equal(christmasSun.colour,'white');
  assert.equal(christmasSun.latinColour,'Albus');

  // Weekday breviary follows the liturgical season for fixed dates
  const weekdayOrd=breviary(presets.weekday.fields,on('2026-08-05'));
  assert.equal(weekdayOrd.season,'Ordinary Time');
  assert.equal(weekdayOrd.colour,'green');
  assert.equal(weekdayOrd.latinColour,'Viridis');

  const weekdayAdvent=breviary(presets.weekday.fields,on('2026-12-09'));
  assert.equal(weekdayAdvent.season,'Advent');
  assert.equal(weekdayAdvent.colour,'purple');
  assert.equal(weekdayAdvent.latinColour,'Violaceus');

  const weekdayLent=breviary(presets.weekday.fields,on('2026-02-25'));
  assert.equal(weekdayLent.season,'Lent');
  assert.equal(weekdayLent.colour,'purple');
  assert.equal(weekdayLent.latinColour,'Violaceus');
  assert.ok(/without Alleluia/.test(weekdayLent.acclamation));

  // Holy Week: Lent and violet up to Thursday, then the Triduum; no Alleluia before the Easter Vigil.
  for(const day of ['2026-03-30','2026-03-31','2026-04-01','2026-04-02'])for(const preset of ['weekday','sunday']){
    const sheet=breviary(presets[preset].fields,on(day));
    same([sheet.season,sheet.colour],['Lent','purple'],day);
    assert.ok(/without Alleluia/.test(sheet.acclamation),day);
  }
  for(const [day,colour] of [['2026-04-03','red'],['2026-04-04','purple']]){
    const sheet=breviary(presets.weekday.fields,on(day));
    same([sheet.season,sheet.colour],['The Sacred Paschal Triduum',colour],day);
    assert.ok(/without Alleluia/.test(sheet.acclamation),day);
  }
  same([breviary(presets.weekday.fields,on('2026-04-06')).season,breviary(presets.weekday.fields,on('2026-04-06')).acclamation],['Easter','Alleluia']);

  // The ministers wear the colour of the celebration, as the sheet says, whatever the coming Sunday.
  const vestments=G('vestmentDay'),own={palmSunday:'red',goodFriday:'red',confirmation:'red',ashWednesday:'purple',funeralMass:'purple',
    holyThursday:'white',nativity:'white',candlemas:'white'};
  for(const [id,colour] of Object.entries(own))for(const day of ['2026-08-02','2026-04-05','2026-12-13']){
    const {options}=setup('P',presets[id].fields),worn=vestments(options,on(day));
    same([worn.colour,worn.proper],[colour,true],id+' on '+day);
    assert.equal(breviary(presets[id].fields,on(day)).colour,colour,id+' on the sheet');
  }
  const worn=(id,day)=>vestments(setup('P',presets[id].fields).options,on(day)).colour;
  // A weekday Mass follows its own day; a Sunday Mass the coming Sunday.
  same(['2026-03-24','2026-03-31','2026-12-10','2026-04-04'].map(day=>worn('weekday',day)),['purple','purple','purple','purple']);
  same(['2026-03-24','2026-03-31','2026-12-10','2026-08-03'].map(day=>worn('sunday',day)),['red','white','rose','green']);
  assert.equal(worn('weekday','2026-12-13'),'purple','rose is for the Sunday only');

  const exp=breviary(presets.benediction.fields,ordinarySunday);
  assert.equal(exp.colour,'white');
  assert.equal(exp.season,'Eucharistic Worship');

  const lay=breviary(presets.adorationLay.fields,ordinarySunday);
  assert.equal(lay.colour,'white');
  assert.ok(/Lay-led/.test(lay.title));

  const ht=breviary(presets.holyThursday.fields,ordinarySunday);
  assert.equal(ht.colour,'white');
  assert.equal(ht.latinColour,'Albus');
  assert.equal(ht.season,'The Sacred Paschal Triduum');
  assert.ok(ht.specialRites.some(r=>/Mandatum|Washing of the Feet/.test(r)));
  assert.ok(ht.specialRites.some(r=>/Altar of Repose/.test(r)));
  assert.ok(ht.specialRites.some(r=>/Stripping of the altar/.test(r)));

  const gf=breviary(presets.goodFriday.fields,ordinarySunday);
  assert.equal(gf.colour,'red');
  assert.equal(gf.latinColour,'Ruber');
  assert.equal(gf.season,'The Sacred Paschal Triduum');
  assert.ok(gf.specialRites.some(r=>/Prostration|prostrate/i.test(r)));
  assert.ok(gf.specialRites.some(r=>/Passion of the Lord according to John/i.test(r)));
  assert.ok(gf.specialRites.some(r=>/Adoration of the Holy Cross/i.test(r)));
  assert.ok(gf.specialRites.some(r=>/Altar of Repose/i.test(r)));
}

// ---- round 26: Holy Thursday (Mass of the Lord's Supper) ----
{
  const presets=G('GAME_PRESETS'),norm=G('normaliseGameOptions');
  assert.ok(presets.holyThursday,'holyThursday preset exists');
  assert.equal(presets.holyThursday.fields.holyThursday,true);
  assert.equal(presets.holyThursday.fields.gloria,true);
  assert.equal(presets.holyThursday.fields.creed,false);
  assert.equal(presets.holyThursday.fields.eucharisticPrayer,'I');
  assert.equal(presets.holyThursday.fields.bellEpiclesis,false);
  assert.equal(presets.holyThursday.fields.bellElevation,false);
  assert.equal(norm('E',{rite:'exposition',holyThursday:true}).options.holyThursday,false,'not at Exposition');
  const raw={...presets.holyThursday.fields,serverCount:Number(presets.holyThursday.fields.serverCount)};
  const {options}=setup('S',raw);
  assert.equal(G('presetForOptions')(options,'holyThursday'),'holyThursday');
  assert.equal(G('celebrationForPreset')('holyThursday').id,'holyThursday');
  assert.equal(G('celebrationForPreset')('holyThursday').branch,'triduum');
  assert.equal(G('celebrationForPreset')('holyThursday').station,7);
  // Small server teams with incense can be chosen in setup: the first server also carries the thurible.
  for(const role of ['P','D','S'])for(let serverCount=1;serverCount<=5;serverCount++)for(const deacon of [true,false]){
    const small=setup(role,{...raw,serverCount,incense:true,deacon}).options;
    assert.equal(small.serverCount,serverCount);
    assert.ok(small.incense&&small.holyThursday);
    const leads=G('deriveDuties')('S',STEPS,small).some(d=>d.key===38.5&&/smoking thurible/.test(d.text));
    assert.equal(leads,serverCount<5,serverCount+' servers: the first server '+(serverCount<5?'leads':'does not lead')+' with the thurible');
    if(serverCount<5)assert.equal(G('deriveDuties')('S',STEPS,small).filter(d=>d.key===38.5).map(d=>d.type==='move'?'walk':d.text.split(' ')[0]).join(),'walk,presents,walk,leads,walk,brings',serverCount+' servers: the first server is asked to go to the Priest, to lead him and to bring him the thurible at the Altar of Repose');
  }
  setup('S',raw);
  assert.ok(STEPS.some(s=>s.key===14.5&&s.title==='Washing of the Feet (Mandatum)'));
  assert.ok(STEPS.some(s=>s.key===38.5&&s.title==='Transfer of the Blessed Sacrament to the Altar of Repose'));
  assert.ok(STEPS.some(s=>s.key===39&&s.title==='Stripping of the Altar (Denudatio altaris)'));
  assert.ok(!STEPS.some(s=>s.key===15),'no Creed on Holy Thursday');
  assert.ok(!STEPS.some(s=>s.key===38),'no final blessing');
  assert.ok(!STEPS.some(s=>s.key===40),'no recession with hymn');
  assert.ok(G('deriveDuties')('S',STEPS,options).some(d=>d.key===14.5&&/basin/.test(d.text)),'the server assists with the basin');
  setup('D',raw);
  assert.ok(G('deriveDuties')('D',STEPS,options).some(d=>d.key===14.5),'the Deacon assists at the Mandatum');
  assert.ok(G('deriveDuties')('D',STEPS,options).some(d=>d.key===38.5),'the Deacon accompanies the Blessed Sacrament');
  for(const role of ['P','D','S','C1','X','MC','SAC','PEW','L','AV'])setup(role,{...raw,projector:role==='AV'});
  const items=G('sacristanSetup')(options);
  assert.ok(items.some(i=>i.id==='pitcherBasin'&&i.needed&&i.places.includes('credence')));
  assert.ok(items.some(i=>i.id==='gremialTowel'&&i.needed&&i.places.includes('sacristy')));
  assert.ok(items.some(i=>i.id==='humeralVeil'&&i.needed&&i.places.includes('credence')));
  assert.ok(items.some(i=>i.id==='ciboriumRepose'&&i.needed));
  assert.ok(items.some(i=>i.id==='lamp'&&!i.needed),'main tabernacle is empty beforehand');
  const away=G('sacristanPackAway')(options);
  assert.ok(away.some(i=>i.id==='stripAltarLinens'&&i.needed));
  assert.ok(away.some(i=>i.id==='basinBack'&&i.needed));
  assert.ok(away.some(i=>i.id==='emptyStoups'&&i.needed));
  assert.ok(away.some(i=>i.id==='lampOut'&&i.needed&&!i.trap),'sanctuary lamp is extinguished after Mass on Holy Thursday');
  assert.ok(away.some(i=>i.id==='dustCover'&&i.trap),'altar is left stripped, no dust cover');
  const av=setup('AV',{...raw,projector:true});
  const cues=G('deriveMediaCues')(STEPS,null,av.options,'all');
  assert.ok(cues.some(c=>c.part==='mandatum'),'slide and track for Mandatum');
  assert.ok(cues.some(c=>c.part==='pangeLingua'),'slide and track for Pange Lingua');
  assert.ok(cues.some(c=>c.part==='recessional'&&c.title.includes('Stripping of the Altar')),'stripping in silence');
  setup('P',{});assert.equal(STEPS[0].key,0);
}

// ---- round 27: Good Friday (Celebration of the Passion of the Lord) ----
{
  const presets=G('GAME_PRESETS'),norm=G('normaliseGameOptions');
  assert.ok(presets.goodFriday,'goodFriday preset exists');
  assert.equal(presets.goodFriday.fields.goodFriday,true);
  assert.equal(presets.goodFriday.fields.gloria,false);
  assert.equal(presets.goodFriday.fields.creed,false);
  assert.equal(presets.goodFriday.fields.incense,false);
  assert.equal(presets.goodFriday.fields.bellStart,false);
  assert.equal(presets.goodFriday.fields.bellEpiclesis,false);
  assert.equal(presets.goodFriday.fields.bellElevation,false);
  assert.equal(norm('E',{rite:'exposition',goodFriday:true}).options.goodFriday,false,'not at Exposition');
  const raw={...presets.goodFriday.fields,serverCount:Number(presets.goodFriday.fields.serverCount)};
  const {options}=setup('S',raw);
  assert.equal(G('presetForOptions')(options,'goodFriday'),'goodFriday');
  assert.equal(G('celebrationForPreset')('goodFriday').id,'goodFriday');
  assert.equal(G('celebrationForPreset')('goodFriday').branch,'triduum');
  assert.equal(G('celebrationForPreset')('goodFriday').station,7);
  setup('S',raw);
  assert.ok(STEPS.some(s=>s.key===1&&s.title==='Reverence & Prostration in Silence'));
  assert.ok(STEPS.some(s=>s.key===13&&s.title==='The Passion of the Lord according to John'));
  assert.ok(STEPS.some(s=>s.key===16&&s.title==='The Solemn Intercessions (Orationes Solemnes)'));
  assert.ok(STEPS.some(s=>s.key===16.5&&s.title==='Showing of the Holy Cross (Ecce lignum Crucis)'));
  assert.ok(STEPS.some(s=>s.key===16.7&&s.title==='Adoration of the Holy Cross (Adoratio Sanctae Crucis)'));
  assert.ok(STEPS.some(s=>s.key===17.5&&s.title==='Bringing the Blessed Sacrament from the Altar of Repose'));
  assert.ok(STEPS.some(s=>s.key===36&&s.title==='Reposition of the Blessed Sacrament'));
  assert.equal(presets.goodFriday.fields.collection,false,'no collection on Good Friday');
  assert.equal(norm('S',{...raw,collection:true}).options.collection,false,'a collection is switched off on Good Friday');
  {
    const prep=G('sacristanSetup')(options),needed=id=>prep.find(i=>i.id===id).needed;
    for(const id of ['altarCloth','altarCandles','altarCross','procCross','gospels','gospelsAltar'])assert.equal(needed(id),false,id+' is not set out: the altar is bare (Roman Missal, Good Friday, n. 3)');
    assert.equal(needed('altarClothGF'),true,'altar cloth waits on the credence until Communion (n. 22)');
    assert.equal(needed('passionTexts'),true);
    assert.doesNotMatch(prep.find(i=>i.id==='missal').name,/Preface|EP /,'no Preface or Eucharistic Prayer to mark');
    const away=G('sacristanPackAway')(options);
    assert.doesNotMatch(away.find(i=>i.id==='vessels').name,/chalice, paten/,'no chalice was used');
    assert.equal(away.find(i=>i.id==='stripAltarLinens').needed,true,'altar stripped after the celebration (n. 33)');
    assert.equal(away.find(i=>i.id==='procBack').needed,false,'the Cross and its candles stay at the altar (n. 33)');
    const usher=G('normaliseGameOptions')('U',{goodFriday:true});
    assert.equal(usher.options.goodFriday,false,'no collection usher on Good Friday');
    assert.equal(usher.options.collection,true);
    assert.ok(usher.notes.some(n=>/collection usher/.test(n)));
    const thurifer=G('normaliseGameOptions')('T',{goodFriday:true});
    assert.equal(thurifer.options.goodFriday,false,'no thurifer on Good Friday');
    assert.equal(thurifer.options.incense,true);
    assert.ok(thurifer.notes.some(n=>/thurifer/.test(n)&&/Good Friday/.test(n)));
    const chosen=norm('SAC',{...raw,incense:true});
    assert.equal(chosen.options.incense,false,'incense is switched off on Good Friday');
    assert.equal(G('sacristanSetup')(chosen.options).find(i=>i.id==='thurible').needed,false,'no thurible to prepare');
    assert.equal(G('sacristanPackAway')(chosen.options).find(i=>i.id==='thuribleOut').needed,false,'or to empty');
  }
  assert.ok(STEPS.some(s=>s.key===38&&s.title==='Prayer over the People'));
  assert.ok(STEPS.some(s=>s.key===40&&s.title==='Silent Departure'));
  assert.ok(!STEPS.some(s=>s.key===7),'no Gloria on Good Friday');
  assert.ok(!STEPS.some(s=>s.key===15),'no Creed on Good Friday');
  assert.ok(!STEPS.some(s=>s.key===26),'no Eucharistic Prayer or Consecration on Good Friday');
  assert.ok(!STEPS.some(s=>s.key===32),'no Sign of Peace on Good Friday');
  assert.ok(!STEPS.some(s=>s.key===33),'no Agnus Dei on Good Friday');
  assert.ok(!STEPS.some(s=>s.key===39),'no recessional hymn on Good Friday');
  setup('P',raw);
  assert.ok(G('deriveDuties')('P',STEPS,options).some(d=>d.key===1&&/prostrate/i.test(d.text)),'the Priest prostrates before the altar');
  assert.ok(G('deriveDuties')('P',STEPS,options).some(d=>d.key===16.5&&/Cross|Crucis/i.test(d.text)),'the Priest shows the Cross');
  setup('D',raw);
  assert.ok(G('deriveDuties')('D',STEPS,options).some(d=>d.key===1&&/prostrate/i.test(d.text)),'the Deacon prostrates before the altar');
  assert.ok(G('deriveDuties')('D',STEPS,options).some(d=>d.key===16&&/kneel|stand/i.test(d.text)),'the Deacon announces the biddings');
  assert.ok(G('deriveDuties')('D',STEPS,options).some(d=>d.key===17.5&&/Repose|ciborium/i.test(d.text)),'the Deacon brings the Blessed Sacrament from the Altar of Repose');
  for(const role of ['P','D','S','C1','X','MC','SAC','PEW','L','AV'])setup(role,{...raw,projector:role==='AV'});
  const items=G('sacristanSetup')(options);
  assert.ok(items.some(i=>i.id==='veiledCross'&&i.needed&&i.places.includes('sacristy')));
  assert.ok(items.some(i=>i.id==='commCandles'&&i.needed&&i.places.includes('credence')));
  assert.ok(items.some(i=>i.id==='lamp'&&!i.needed),'main tabernacle is empty and lamp extinguished beforehand');
  assert.ok(items.some(i=>i.id==='chalice'&&!i.needed),'no chalice needed on Good Friday');
  assert.ok(items.some(i=>i.id==='wine'&&!i.needed),'no wine needed on Good Friday');
  const away=G('sacristanPackAway')(options);
  assert.ok(away.some(i=>i.id==='crossPlaced'&&i.needed));
  assert.ok(away.some(i=>i.id==='lampOut'&&i.needed&&!i.trap),'sanctuary lamp extinguished');
  assert.ok(away.some(i=>i.id==='dustCover'&&i.trap),'altar remains bare, no dust cover');
  const av=setup('AV',{...raw,projector:true});
  const cues=G('deriveMediaCues')(STEPS,null,av.options,'all');
  assert.ok(cues.some(c=>c.part==='passion'),'slide and track for Passion of St John');
  assert.ok(cues.some(c=>c.part==='ecceLignum'),'slide and chant for Ecce lignum Crucis');
  assert.ok(cues.some(c=>c.part==='improperia'),'slide and track for Reproaches / Adoration of the Cross');
  assert.ok(!cues.some(c=>c.part==='entrance'),'silent entrance on Good Friday');
  assert.ok(!cues.some(c=>c.part==='recessional'),'silent departure on Good Friday');
  setup('P',{});assert.equal(STEPS[0].key,0);
}

// ---- cinematic trailer reels, shot choreography and interpolation ----
{
  const reels=G('TRAILER_REELS'),shots=G('TRAILER_SHOTS');
  const forReel=G('trailerShotsForReel'),interp=G('interpolateTrailerShot');
  const icons=G('GameIcons').PATHS,presets=G('GAME_PRESETS');
  for(const name of ['film','pause','skipNext','skipPrev','captions','eye','sing','bell','speak']){
    assert.ok(icons[name],'trailer icon '+name+' exists');
  }
  same(Object.keys(reels).sort(),['full','mass','year']);
  assert.equal(forReel('full').length,shots.length);
  assert.equal(forReel('mass').length,9);
  assert.equal(forReel('year').length,5);
  assert.equal(forReel('unknown').length,shots.length,'unknown reel falls back to full');
  assert.equal(new Set(shots.map(s=>s.id)).size,shots.length,'trailer shot ids are unique');
  for(const shot of shots){
    assert.ok(reels[shot.reel],'valid reel for '+shot.id);
    assert.ok(presets[shot.preset],'valid preset for '+shot.id);
    assert.ok(shot.duration>0&&shot.uStart>=0&&shot.uStart<shot.uEnd&&shot.uEnd<=1,'valid range for '+shot.id);
    assert.ok(Array.isArray(shot.camFrom)&&shot.camFrom.length===3&&shot.camFrom.every(Number.isFinite));
    assert.ok(Array.isArray(shot.camTo)&&shot.camTo.length===3&&shot.camTo.every(Number.isFinite));
    assert.ok(shot.fovFrom>=18&&shot.fovFrom<=65&&shot.fovTo>=18&&shot.fovTo<=65);
    const sc=G('buildScenario')(shot.scenario);
    const step=STEPS.find(s=>s.key===shot.stepKey);
    assert.ok(step,shot.id+' references an existing step key: '+shot.stepKey);
    if(shot.target.role)assert.ok(sc.visible.has(shot.target.role),shot.id+' target role visible');
    else if(shot.target.prop)assert.ok(['host','chalice','monstrance'].includes(shot.target.prop));
    else assert.ok(Array.isArray(shot.target.point)&&shot.target.point.length===2);
    if(shot.sfx)for(const cue of shot.sfx)assert.ok(cue.at>=0&&cue.at<=1&&['sacristyBell','thurible','bell'].includes(cue.type));
    if(shot.voice)assert.ok(cueRoleOk(shot.voice.role)&&shot.voice.at>=0&&shot.voice.at<=1);
    const atStart=interp(shot,0),atMid=interp(shot,.5),atEnd=interp(shot,1);
    assert.ok(Math.abs(atStart.u-shot.uStart)<1e-9&&Math.abs(atEnd.u-shot.uEnd)<1e-9);
    for(let i=0;i<3;i++){
      assert.ok(Math.abs(atStart.camOffset[i]-shot.camFrom[i])<1e-9,'starts at camFrom');
      assert.ok(Math.abs(atEnd.camOffset[i]-shot.camTo[i])<1e-9,'ends at camTo');
    }
    assert.equal(atStart.fade,1);assert.equal(atMid.fade,0);assert.equal(atEnd.fade,1);
    assert.ok(Math.abs(interp(shot,-1).progress)<1e-9&&Math.abs(interp(shot,2).progress-1)<1e-9);
  }
  function cueRoleOk(r){return ['P','D','L','L2','Ps','E','ppl'].includes(r);}
  // Portrait screens keep most of the shot's composed width in frame.
  const fit=G('fitTrailerFrame');
  same(fit(40,16/9),{fov:40,distance:1});same(fit(40,2.4),{fov:40,distance:1});
  for(const fov of [18,34,44,65])for(const aspect of [.46,.75,1,1.4]){
    const f=fit(fov,aspect),rad=Math.PI/180;
    assert.ok(f.fov>=fov&&f.fov<=Math.max(fov,fov*1.5)&&f.distance>=1&&f.distance<=2.2,'bounded portrait framing');
    const width=Math.tan(f.fov*rad/2)*aspect*f.distance,reference=Math.tan(fov*rad/2)*16/9;
    assert.ok(width>=.6*reference||f.distance===2.2,'portrait keeps width for fov '+fov+' aspect '+aspect);
  }
  setup('P',{});
}

// ---- menu layouts registry & runtime switcher helpers ----
{
  const layouts=G('SETUP_MENU_LAYOUTS'),normalise=G('normaliseMenuLayout'),icons=G('GameIcons').PATHS;
  same(Object.keys(layouts).sort(),['arcade','classic','dashboard','lobby','quick','showcase','stacks','steps']);
  for(const [id,def] of Object.entries(layouts)){
    assert.equal(def.id,id);
    assert.ok(def.name&&def.short&&def.description);
    assert.ok(['hud','sheet'].includes(def.shell),'valid shell for '+id);
    assert.equal(normalise(id),id);
  }
  assert.equal(normalise('unknown'),'quick');
  assert.equal(normalise(''),'quick');
  // Quick start: every one-tap start is a Mass its role can take part in, with nothing to correct.
  const presets=G('GAME_PRESETS'),roles=G('GAME_ROLES'),levels=G('GAME_LEVELS');
  for(const start of G('QUICK_STARTS')){
    assert.ok(presets[start.preset]&&roles[start.role]&&levels[start.level]&&icons[start.icon],'quick start '+start.id);
    const {options,notes}=G('normaliseGameOptions')(start.role,{...G('applyPreset')(start.preset,{}),...G('QUICK_START_GAME'),serverCount:Number(presets[start.preset].fields.serverCount)});
    same(notes,[]);
    assert.equal(options.lapses,false);
  }
  for(const id of G('QUICK_PRESETS'))assert.ok(presets[id],'quick celebration '+id);
  for(const id of G('QUICK_ROLES'))assert.ok(roles[id],'quick role '+id);
  // The star total shown in the menu counts the best mark of each celebration on the Path.
  const total=G('pathStars'),record=G('recordCelebration');
  assert.equal(total(G('emptyProgress')()),0);
  let progress=record(null,{preset:'sunday',role:'P',level:'choice',percent:100}).progress;
  assert.equal(total(progress),3);
  progress=record(progress,{preset:'sunday',role:'D',level:'guided',percent:0}).progress;
  assert.equal(total(progress),3,'a second role in the same celebration keeps its best mark');
  progress=record(progress,{preset:'weekday',role:'P',level:'watch',watched:true}).progress;
  assert.equal(total(progress),4);
  // The loading wheel has its own small calendar, which must agree with the game's for every day of forty years.
  {
    const html=fs.readFileSync('mass-game.html','utf8'),code=html.slice(html.indexOf('function seasonWheel('),html.indexOf('\ntry{\n  const now=seasonWheel'));
    const wheel=vm.runInNewContext(code+';seasonWheel'),agree={violet:'purple'};
    let last=0;
    for(let year=2020;year<2060;year++)for(let day=1;day<=365;day++){
      const date=new Date(year,0,day),mine=wheel(date),game=run('liturgicalDay(new Date('+year+',0,'+day+'))'),where=date.toDateString();
      assert.ok(mine.angle>=0&&mine.angle<360&&(mine.angle>last||mine.season==='Advent'),'the wheel moves on: '+where);last=mine.angle;
      const under=[...mine.gradient.matchAll(/(#\w+) ([\d.]+)deg ([\d.]+)deg/g)].find(([,,from,to])=>mine.angle>=+from&&mine.angle<+to);
      assert.equal(under?.[1],mine.hex,'the pointer rests on the colour of the day: '+where);
      const easter=run('easterSunday('+year+')'),before=Math.round((easter-date)/864e5);
      if(before>0&&before<7){assert.equal(mine.season,'Lent',where);continue;} // liturgicalDay is a Sunday calendar.
      assert.equal(mine.season,game.season,where);
      if(date.getDay()===0&&!['All Saints','The Most Holy Trinity','The Most Holy Body and Blood of Christ'].includes(game.name))assert.equal(agree[mine.colour]||mine.colour,game.colour,where);
    }
  }
  // The unarranged form must stay behind the loading screen until the last script has run.
  const page=fs.readFileSync('mass-game.html','utf8');
  assert.ok(page.indexOf("classList.add('booting')")<page.indexOf('<body'),'loading screen is set before the page is drawn');
  assert.ok(page.lastIndexOf("classList.replace('booting','booted')")>page.lastIndexOf('<script src='),'and lifted after the last script');
  for(const name of ['sliders','layout','star','home']){
    assert.ok(icons[name],'menu layout icon '+name+' exists');
  }
}

// ---- compact/mobile default game level ----
{
  const defaultLevel=G('defaultGameLevel');
  assert.equal(defaultLevel(),'choice');
  assert.equal(defaultLevel({compact:false}),'choice');
  assert.equal(defaultLevel({compact:true}),'guided');
}

// ---- every Choice question offers a real choice, in every Mass and for every role ----
{
  const presets=G('GAME_PRESETS'),optionsFor=G('applyPreset');
  let games=0;
  for(const id of Object.keys(presets)){
    const base=optionsFor(id,{});
    if(G('isDevotionRite')(base))continue;
    for(const role of Object.keys(G('GAME_ROLES'))){
      const config=setup(role,base),duties=G('deriveDuties')(role,STEPS,config.options);
      const questions=[
        ...G('preMassTasks')(role,config.options,config.scenario.team,G('HOME')[role]||[500,700]).filter(t=>t.kind==='task'&&t.options),
        ...duties.map(duty=>G('buildDecision')(duty,'choice',1,duties))
      ];
      for(const q of questions){
        const labels=q.options.map(o=>o.label),where=id+' / '+role+': '+(q.title||q.prompt);
        assert.ok(labels.length>=2,'more than one option for '+where);
        assert.equal(new Set(labels).size,labels.length,'no repeated option for '+where);
        assert.ok(q.options.some(o=>o.correct),'a correct option for '+where);
      }
      games++;
    }
  }
  assert.ok(games>=200);
  setup('P',{});
}
// Still boxes that look alike are drawn as one mesh, in exactly the place and finish they had apart.
{
  const THREE=require('./vendor/three.min.js');
  const source=fs.readFileSync('mass-3d.js','utf8'),ctx=vm.createContext({THREE,markGlow:(o,kind)=>{o.userData.glow=kind;}});
  vm.runInContext(fs.readFileSync('mass-materials.js','utf8'),ctx);
  vm.runInContext(source.slice(source.indexOf('const JOINABLE='),source.indexOf('// Tags a light source'))+'\nthis.join=joinBoxes;this.again=joinGeometry;this.rest=restWhenHidden;',ctx);
  const surfaces=vm.runInContext('ChurchMaterials',ctx),root=new THREE.Group(),tilted=new THREE.Group();
  root.position.set(5,0,5);tilted.position.set(0,1,0);tilted.rotation.z=.3;root.add(tilted);
  const oak=new THREE.MeshStandardMaterial({color:'#8f6842'}),glass=new THREE.MeshStandardMaterial({color:'#9fc3c8'});
  const block=(parent,material,x,tag={})=>{
    const m=new THREE.Mesh(new THREE.BoxGeometry(2,.1,.4),material);m.position.x=x;Object.assign(m.userData,tag);parent.add(m);return m;
  };
  const benches=[block(root,oak,-3),block(tilted,oak,3)];
  benches.forEach(b=>surfaces.assign(b,'wood'));
  const panes=[block(root,glass,1,{glow:'window'}),block(root,glass,2,{glow:'window'})],lone=block(root,glass,0),wall=block(root,oak,4,{fadeMaterial:oak});
  root.updateMatrixWorld(true);
  const bounds=()=>{root.updateMatrixWorld(true);return new THREE.Box3().setFromObject(root);};
  const corner=benches[1].localToWorld(new THREE.Vector3(1,.05,.2)),before=bounds(),joined=ctx.join(root);
  assert.equal(joined.length,2,'one mesh for the benches, one for the panes');
  assert.ok(bounds().min.distanceTo(before.min)<1e-5&&bounds().max.distanceTo(before.max)<1e-5,'nothing moves');
  const bench=joined.find(j=>j.parts.includes(benches[0])).mesh,pane=joined.find(j=>j.parts.includes(panes[0])).mesh;
  assert.equal(bench.userData.surfaceType,'wood');
  assert.equal(pane.userData.glow,'window');
  assert.ok(lone.parent===root&&wall.parent===root,'a lone box and a wall that fades stay as they are');
  const at=bench.geometry.attributes.position,point=new THREE.Vector3();let nearest=9;
  for(let i=0;i<at.count;i++)nearest=Math.min(nearest,bench.localToWorld(point.fromBufferAttribute(at,i)).distanceTo(corner));
  assert.ok(nearest<1e-5,'a tilted box keeps its tilt');
  assert.deepEqual([...bench.geometry.attributes.uv.array.slice(0,48)],[...benches[0].geometry.attributes.uv.array],'wood grain keeps its scale');
  // Choosing another parish moves the benches: the same mesh is joined afresh.
  benches[0].position.x=-6;ctx.again(joined.find(j=>j.mesh===bench).parts,root,bench.geometry);
  assert.ok(Math.abs(bounds().min.x-(before.min.x-3))<1e-5);
  // Hidden people cost nothing until they are seen again.
  const person=ctx.rest(new THREE.Group()),arm=new THREE.Group();person.add(arm);root.add(person);
  person.visible=false;arm.position.x=2;root.updateMatrixWorld(true);
  assert.equal(arm.matrixWorld.elements[12],0);
  person.visible=true;root.updateMatrixWorld(true);
  assert.equal(arm.matrixWorld.elements[12],7,'in place in the frame they reappear');
}

console.log('mass-game tests passed');

// ---------- side quests ----------
{
  const base=G('normaliseGameOptions')('P',{}).options,choices=G('sideQuestChoices'),pick=G('pickSideQuest');
  const ids=(role,change={},when='before',level='guided')=>Array.from(choices(role,{...base,...change},level,when),c=>c.id);
  for(const role of Object.keys(G('GAME_ROLES'))){
    assert.ok(ids(role).length,'every role has a side quest before a Sunday Mass with incense: '+role);
    assert.equal(ids(role,{},'after').length,1);
    for(const id of [...ids(role),...ids(role,{},'after'),...ids(role,{nativity:true},'after')]){
      assert.ok(G('PRACTICE_GAMES').some(g=>g[0]===id));assert.ok(G('SIDE_QUEST_ASKS')[id]);
    }
    for(const change of [{goodFriday:true},{funeral:true},{rite:'exposition'},{rite:'corpus'},{sideQuests:false}])
      for(const when of ['before','after'])assert.equal(ids(role,change,when).length,0,role+' '+JSON.stringify(change));
    assert.equal(ids(role,{},'before','watch').length,0,'nothing is asked of somebody who only watches');
  }
  same(ids('S',{bells:{start:true,epiclesis:false,elevation:false}}),['MG07'],'no altar bell game when the bell is silent');
  assert.equal(ids('SAC',{holyThursday:true}).length,0);
  same(ids('PEW',{nativity:true},'after'),['MG18','MG19']);
  assert.equal(choices('D',base,'guided','before').find(c=>c.id==='MG13').option,'prep','the breaking of the Host is no side quest');
  assert.equal(pick([],{games:{}}),null);
  const two=choices('T',base,'guided','before');
  assert.equal(pick(two,{games:{}}).id,'MG12');assert.equal(pick(two,{games:{MG12:{completed:1,stars:2}}}).id,'MG30');

  const plan=G('sideWatchPlan'),steps=G('ORIGINAL_STEPS').map((s,key)=>({...s,key})),starts=[];
  let clock=0;for(const s of steps){starts.push(clock);clock+=s.dur;}
  const seenNeeds=new Set(),seenParts=new Set();
  const alone=steps.map(s=>[9,10].includes(s.key)?{...s,say:[['P','(reads)',.2,.9]]}:s);
  for(let seed=0;seed<30;seed++)assert.ok(plan(alone,starts,[],seed).every(s=>s.key>10),'no signs while he reads himself');
  for(let seed=0;seed<200;seed++){
    const signs=plan(steps,starts,[],seed);
    assert.equal(signs.length,3);same(signs,plan(steps,starts,[],seed));
    assert.equal(new Set(signs.map(s=>s.sign.need)).size,3);
    for(const s of signs){
      seenNeeds.add(s.sign.need);seenParts.add(s.key);
      assert.ok([9,10,11,14,15,16].includes(s.key),'only in the Liturgy of the Word, never at the Gospel');
      assert.ok(s.time<s.until&&s.sign.how!=='eyes'&&s.sign.need!=='book');
      assert.ok(!(s.key===14&&s.sign.need==='come'),'he does not call anyone while he preaches');
      const step=steps[s.step],a=(s.time-starts[s.step])/step.dur;
      if(!s.preaching)assert.ok(!(step.say||[]).some(([who,,from,to])=>who==='P'&&a>=from&&a<to),'he does not sign while he speaks');
      if(s.message)assert.ok(s.message.options.includes(s.message.to)&&new Set(s.message.options).size===3);
    }
    const busy=[starts[10]+4],kept=plan(steps,starts,busy,seed);
    assert.ok(kept.every(s=>s.key!==10),'a sign keeps clear of the player\'s own duties');
  }
  assert.equal(seenNeeds.size,3);assert.equal(seenParts.size,6);
  assert.equal(G('sideWatchFits')('S',base,'guided'),true);assert.equal(G('sideWatchFits')('T',base,'guided'),false);
}

// Links that open one mini-game
{
  const games=G('PRACTICE_GAMES'),link=G('practiceLink'),opens=G('practiceLinkGame'),names=new Set();
  for(const [id] of games){
    const url=link(id),name=url.split('#')[1];names.add(name);
    assert.match(url,/^https:\/\/jddcef\.github\.io\/mass-sim-liturgy\/mass-game\.html#mg\d+(-[a-z0-9]+)+$/,'letters, digits and hyphens survive every messaging app');
    assert.equal(opens('#'+name),id);
  }
  assert.equal(names.size,games.length);
  assert.equal(link('MG21').split('#')[1],'mg21-fold-a-palm-cross');
  assert.equal(opens('#mg21-an-earlier-name'),'MG21','a link outlives the name of its game');
  assert.equal(opens('#MG21'),'MG21');
  assert.equal(opens('#mg999-gone'),'','an unknown game leads to the list');
  for(const other of ['','#','#mg','#mg21x','#altar','#x-mg21',undefined])assert.equal(opens(other),null,String(other));
  assert.throws(()=>link('MG999'),/Unknown/);
}
