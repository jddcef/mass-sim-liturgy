const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {clipFile}=require('./audio-names.cjs');
const context=vm.createContext({console});
for(const file of ['mass-rite.js','mass-scenarios.js','mass-rite-exposition.js','mass-rite-baptism.js','mass-rite-funeral.js',
  'mass-rite-corpus.js','mass-parishes.js','mass-game-logic.js','mass-speech.js']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,file),'utf8'),context,{filename:file});
}
const jobs=vm.runInContext(`
  const unique=new Map();
  // Steps are numbered from 1; steps of rites outside Mass have a name instead (bap:reception).
  const stepLabel=key=>typeof key==='number'?Math.round((key+1)*10)/10:key;
  function collect(list){
    for(const step of STEPS)for(const [sayRole,source] of step.say||[]){
      if(!speaksAloud(sayRole))continue;
      // Matches staticClip(): a second reader uses the reader's voice and an EMHC the Priest's.
      const role=sayRole==='L2'?'L':sayRole==='E'?'P':sayRole;
      const english=speechText(source,languagePacks.get('en'));
      for(const id of ['en','la']){
        const text=speechText(source,languagePacks.get(id));
        if(!text||isSung(text))continue;
        const key=JSON.stringify([id,role,text]);
        const job=unique.get(key)||{language:id,role,text,english,steps:[],otherSteps:[],titles:{}};
        if(source.startsWith('(quietly)')||source.startsWith('(low voice)'))job.quiet=true;
        const label=stepLabel(step.key);
        if(!job.steps.includes(label)&&!job.otherSteps.includes(label))job[list].push(label);
        job.titles[label]??=step.title;
        unique.set(key,job);
      }
    }
  }
  // The ordinary Mass comes first: a clip is named after its first step there, so names stay the same.
  // Optional elements that change what is spoken; each is tried on top of every core combination.
  const variants=[{},{introductory:'C'},{introductory:'sprinkling'},{solemnBlessing:true},{readerCount:2},{deaconCommunion:false},{emhc:true,reservedCommunion:true}];
  for(let mask=0;mask<16;mask++)for(const variant of variants){
    buildScenario({serverCount:5,deacon:!!(mask&1),lector:!!(mask&2),incense:!!(mask&4),bothKinds:!!(mask&8),...variant});
    collect('steps');
  }
  // Then every celebration in the game, with the options that change its words or who says them.
  const changes=[{},{music:'said'},{serverCount:'0'},{incense:true},{solemnBlessing:true},{solemnBlessing:false},{bothKinds:true}];
  for(const preset of Object.values(GAME_PRESETS))for(const deacon of [true,false])for(const lector of [true,false])for(const change of changes){
    const {options}=normaliseGameOptions('PEW',{...preset.fields,deacon,lector,...change,level:'watch'});
    buildScenario(options);
    collect('otherSteps');
  }
  // Last, the lines of the mini-game Ring the altar bell that no celebration says in the same words.
  for(const [role,text] of practiceBellLines()){
    const key=JSON.stringify(['en',role,text]);if(unique.has(key))continue;
    const step=/betrayed/.test(text)?27:/supper/.test(text)?28:26;
    unique.set(key,{language:'en',role,text,english:text,steps:[step],otherSteps:[],titles:{[step]:'Mini-game: Ring the altar bell'}});
  }
  [...unique.values()];
`,context);
const byStep=(a,b)=>typeof a===typeof b?(typeof a==='number'?a-b:a.localeCompare(b)):typeof a==='number'?-1:1;
for(const job of jobs){
  job.steps=[...job.steps.sort(byStep),...job.otherSteps.sort(byStep)];
  job.title=job.titles[job.steps[0]];
  delete job.otherSteps;delete job.titles;
  job.file=clipFile(job.language,job.role,job.text,job.steps[0]);
}
jobs.sort((a,b)=>byStep(a.steps[0],b.steps[0])||a.file.localeCompare(b.file));
if(new Set(jobs.map(job=>job.file)).size!==jobs.length)throw new Error('Duplicate audio filenames');
const output=process.argv[2];
if(!output)throw new Error('Usage: node prepare-audio.cjs <jobs.json>');
fs.writeFileSync(output,JSON.stringify(jobs,null,2));
console.log(`Prepared ${jobs.length} distinct spoken clips.`);
