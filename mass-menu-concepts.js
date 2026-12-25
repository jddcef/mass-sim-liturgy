'use strict';

// Move the existing controls so layout changes retain values and event handlers.
window.SetupMenus=(()=>{
  // Without a 3D view the game never builds its setup form (see initialiseGame), so there is nothing to lay out.
  if(typeof scene!=='undefined'&&!scene)return null;
  const setupModal=document.getElementById('gameSetup');
  const form=document.getElementById('setupForm');
  const fieldsets=Array.from(form.children).filter(node=>node.tagName==='FIELDSET');
  const roles=document.getElementById('roleCards');
  const roleCards=Array.from(roles.children);
  const roleOrder=roleCards.map(card=>card.querySelector('input').value);
  const levelCards=Array.from(document.querySelectorAll('#levelCards input[name="level"]')).map(input=>input.closest('label'));
  const celebration=fieldsets[2],gameOptions=fieldsets[3];
  const options=celebration.querySelector('.optionGrid');
  const churchPickerGroup=document.getElementById('churchPickerGroup');
  const churchHomeSlot=document.createElement('div');
  churchHomeSlot.className='churchHomeSlot';
  if(churchPickerGroup)churchPickerGroup.before(churchHomeSlot);
  const optionNodes=Array.from(options.children).filter(node=>node!==churchPickerGroup);
  const gameGrid=gameOptions.querySelector('.optionGrid');
  const gameNodes=Array.from(gameGrid.children);
  const heroActions=form.querySelector('.setupHeroActions');
  const practiceBtn=document.getElementById('openPractice');
  const trailerBtn=document.getElementById('watchTrailerSetup');
  const peekBtn=document.getElementById('peekChurchSetup');
  const cancelBtn=document.getElementById('cancelSetup');
  const startBtn=document.getElementById('startGame');
  const notesEl=document.getElementById('setupNotes');
  const scoresEl=document.getElementById('highScores');
  const actions=form.querySelector('.sheetActions');
  const intro=form.querySelector('h2 + p');
  const originalIntro=intro.textContent;
  const MENU_STORAGE_KEY='massMenuLayout';

  const heroAnchor=document.createComment('Original hero actions position');
  heroActions.before(heroAnchor);
  const gameAnchor=document.createComment('Original game options position');
  gameOptions.before(gameAnchor);
  const notesAnchor=document.createComment('Original setup notes position');
  notesEl.before(notesAnchor);
  const scoresAnchor=document.createComment('Original high scores position');
  scoresEl.before(scoresAnchor);

  const make=(tag,className,text)=>{
    const node=document.createElement(tag);
    if(className)node.className=className;
    if(text)node.textContent=text;
    return node;
  };
  const iconSvg=(name,size=18)=>typeof GameIcons!=='undefined'&&GameIcons.svg?GameIcons.svg(name,size):'';
  const layoutDefs=typeof SETUP_MENU_LAYOUTS!=='undefined'?SETUP_MENU_LAYOUTS:{
    quick:{id:'quick',name:'Quick start',short:'Quick',shell:'hud',description:'Three ready-made starts, or choose for yourself. Smaller options stay out of the way.'},
    lobby:{id:'lobby',name:'Mobile Lobby',short:'Lobby',shell:'hud',description:'Live 3D church centrepiece, side event cards, bottom screen dock and a big Start button.'},
    showcase:{id:'showcase',name:'Hero Stage',short:'Stage',shell:'hud',description:'Full-bleed 3D church with floating Role and Celebration spotlight cards and a slim dock.'},
    arcade:{id:'arcade',name:'Tabbed Hub',short:'Tabs',shell:'hud',description:'App-style 5-tab bottom bar (Home, Roles, Year, Practice, Settings) over the live church.'},
    stacks:{id:'stacks',name:'Card stacks',short:'Stacks',shell:'sheet',description:'Browse five role families. Open a stack, pick a role, and keep the rest tucked away.'},
    dashboard:{id:'dashboard',name:'Dashboard',short:'Dashboard',shell:'sheet',description:'A role library on the left, your celebration and involvement on the right.'},
    steps:{id:'steps',name:'Step by step',short:'Steps',shell:'sheet',description:'One decision at a time: your role, your involvement, then your celebration.'},
    classic:{id:'classic',name:'Original menu',short:'Classic',shell:'sheet',description:'The existing long form, for comparison. No choices are lost when switching layouts.'}
  };
  const isHud=id=>layoutDefs[id]?.shell==='hud';
  const loadSavedLayout=()=>{try{return localStorage.getItem(MENU_STORAGE_KEY)||'';}catch{return '';}};
  const saveLayout=id=>{try{localStorage.setItem(MENU_STORAGE_KEY,id);}catch{}};

  const families=[
    ['Ordained ministers','Priest and Deacon',['P','D'],'vestment'],
    ['Altar & procession','Altar servers and bearers',['S','X','C1','T','MB','CB'],'candle'],
    ['Word & Communion','Readers and EMHC',['L','L2','E'],'book'],
    ['Support & coordination','Preparation and practical duties',['MC','SAC','U','AV'],'sacristy'],
    ['Congregation','Take part from the pews',['PEW'],'people']
  ];

  // Classic sheet toolbar selector + quick pills back to Live 3D HUD designs.
  const toolbar=make('details','menuConcepts');
  toolbar.append(make('summary','','Menu layout'));
  const pickerLabel=make('label','','Try a menu layout');
  const picker=make('select');
  picker.id='menuConcept';
  const hudGroup=make('optgroup');hudGroup.label='Live 3D game layouts';
  const sheetGroup=make('optgroup');sheetGroup.label='Form sheet layouts';
  Object.values(layoutDefs).forEach(def=>{
    const option=make('option','',def.name);
    option.value=def.id;
    (def.shell==='hud'?hudGroup:sheetGroup).append(option);
  });
  picker.append(hudGroup,sheetGroup);
  pickerLabel.append(picker);
  const description=make('p','menuDescription');
  description.id='menuDescription';
  picker.setAttribute('aria-describedby',description.id);
  const quickSwitchRow=make('div','menuQuickSwitch');
  const quickSwitchButtons=Object.values(layoutDefs).map(def=>{
    const btn=make('button','menuQuickBtn',def.name);
    btn.type='button';
    btn.dataset.layout=def.id;
    btn.addEventListener('click',()=>applyLayout(def.id,true));
    quickSwitchRow.append(btn);
    return btn;
  });
  toolbar.append(pickerLabel,description,quickSwitchRow);
  form.prepend(toolbar);

  const body=make('div','menuBody');
  fieldsets[0].before(body);
  const sheetChurchBar=make('section','sheetChurchBar');
  sheetChurchBar.id='sheetChurchBar';
  const sheetChurchHead=make('div','sheetChurchBarHead');
  sheetChurchHead.append(make('strong','','Church building'),make('span','small','Choose one of 124 Cape Town parish churches or keep the generic training church.'));
  const sheetChurchHost=make('div','sheetChurchHost');
  sheetChurchBar.append(sheetChurchHead,sheetChurchHost);
  body.before(sheetChurchBar);
  const groupNav=make('nav','menuFamilyNav');
  groupNav.setAttribute('aria-label','Role families');
  const groups=families.map(([title,subtitle,ids,icon],index)=>{
    const detail=make('details','menuRoleGroup');
    detail.name='setup-role-family';
    const summary=make('summary');
    const badge=make('span','menuFamilyIcon');
    badge.innerHTML=iconSvg(icon,24);
    const heading=make('span','menuFamilyHeading');
    const count=make('small','menuFamilyCount');
    heading.append(make('strong','',title),make('small','',subtitle));
    summary.append(badge,heading,count);
    const cards=make('div','cards menuGroupCards');
    detail.append(summary,cards);
    summary.addEventListener('click',event=>{
      if(layout==='dashboard')event.preventDefault();
    });
    const button=make('button','','');
    button.type='button';
    button.append(make('strong','',title),make('small','',subtitle));
    button.addEventListener('click',()=>{activeFamily=index;refreshGroups();});
    groupNav.append(button);
    return {detail,summary,cards,count,button,ids};
  });
  const familyNote=make('p','small menuFamilyNote','Browsing groups, not ranks. All take part in the celebration.');
  const selected=make('div','menuSelection');
  const selectedName=make('strong');
  const selectedBlurb=make('p');
  selected.append(make('small','menuEyebrow','YOUR ROLE'),selectedName,selectedBlurb);
  selected.setAttribute('aria-live','polite');

  const involvement=[
    ['watch','eye','Just watch','No questions; your duties happen automatically.'],
    ['guided','guide','Follow a hint','The right action is highlighted. Click to continue.'],
    ['choice','choices','Choose an answer','Pick from a few answers, with two tries.'],
    ['timed','timer','Beat the clock','Answer choices with a countdown.'],
    ['expert','target','Find it yourself','No hints: select places, people and book passages.']
  ];
  involvement.forEach(([id,icon,title,text])=>{
    const card=form.querySelector(`#levelCards input[value="${id}"]`).closest('label');
    Array.from(card.childNodes).filter(node=>node.nodeType===Node.TEXT_NODE).forEach(node=>node.remove());
    const symbol=make('span','menuLevelIcon');
    symbol.setAttribute('aria-hidden','true');
    symbol.innerHTML=iconSvg(icon,24);
    card.querySelector('strong').before(symbol);
    card.append(make('b','menuLevelTag',title),make('small','menuLevelHelp',text));
  });

  const difficulty=make('details','menuAdvanced menuDifficulty');
  difficulty.append(make('summary','','Challenge & assistance'));
  const difficultyGrid=make('div','optionGrid');
  difficulty.append(make('p','small','Adjust the number of questions, extra duties and answer aids. Watch has no questions, but extra preparation tasks can still lengthen a run.'),difficultyGrid);
  const difficultyNames=['detail','lapses','openChurch','symbols'];
  const difficultyNodes=difficultyNames.map(name=>form.elements[name].closest('label'));
  const decisionLabel=form.elements.detail.closest('label');
  decisionLabel.append(make('small','menuSettingHelp','Key moments asks less often; Every duty adds more questions.'));
  form.elements.lapses.closest('label').append(make('small','menuSettingHelp','Extra reminders to spot, for Priest, Deacon and M.C.'));
  form.elements.openChurch.closest('label').append(make('small','menuSettingHelp','Adds opening and preparation tasks for the Sacristan.'));
  form.elements.symbols.closest('label').append(make('small','menuSettingHelp','Visual answer aids; turn off for less assistance.'));

  const advanced=make('details','menuAdvanced');
  advanced.append(make('summary','','Fine-tune celebration & church'));
  const advancedGrid=make('div','optionGrid');
  advanced.append(advancedGrid);
  const preferences=make('details','menuAdvanced');
  preferences.append(make('summary','','Sound, camera & sources'));
  const preferenceGrid=make('div','optionGrid');
  preferences.append(make('p','small','Presentation preferences, separate from the challenge settings.'),preferenceGrid);
  const contextual=make('section','menuContext');
  contextual.append(make('h3','','This celebration'));
  const contextNote=make('p','small');
  const contextGrid=make('div','optionGrid');
  contextual.append(contextNote,contextGrid);
  const specialNodes=[...SETUP_CELEBRATION_FLAGS,...SETUP_CORPUS_FLAGS].map(name=>form.elements[name].closest('label'));

  const seasonalBrowser=make('div','menuCelebrations');
  seasonalBrowser.append(make('h3','','Through the liturgical year'),make('p','small','Colour tints are browsing cues, not automatic vestment choices. Only existing celebrations are playable.'));
  const seasonGrid=make('div','menuSeasonGrid');
  const otherGrid=make('div','menuSeasonGrid');
  seasonalBrowser.append(seasonGrid,make('h3','','Other celebrations & rites'),otherGrid);

  const presetSelect=document.getElementById('gamePreset');
  const presetValue=presetSelect.value;
  const presetOptions=new Map(Array.from(presetSelect.options).map(option=>[option.value,option]));
  presetSelect.replaceChildren();
  const seasonGroups=SETUP_CELEBRATION_GROUPS.map((group,index)=>{
    const detail=make('details',`menuSeason menuTint-${group.colour}`);
    const summary=make('summary');
    summary.append(make('strong','',group.name),make('small','',group.presets.length?`${group.presets.length} available`:'Not yet available'));
    detail.append(summary);
    if(group.note)detail.append(make('p','small',group.note));
    const optgroup=make('optgroup');
    optgroup.label=group.name;
    const buttons=group.presets.map(id=>{
      optgroup.append(presetOptions.get(id));
      const button=make('button','menuCelebrationPick',GAME_PRESETS[id].name);
      button.type='button';
      button.dataset.preset=id;
      if(id==='holyThursday'||id==='goodFriday')button.classList.add(id==='holyThursday'?'menuTint-white':'menuTint-red');
      button.addEventListener('click',()=>{
        presetSelect.value=id;
        presetSelect.dispatchEvent(new Event('change',{bubbles:true}));
      });
      detail.append(button);
      return button;
    });
    if(group.presets.length)presetSelect.append(optgroup);
    (index<7?seasonGrid:otherGrid).append(detail);
    return {detail,buttons,group};
  });
  presetSelect.append(presetOptions.get('custom'));
  presetSelect.value=presetValue;
  let contextPreset=GAME_PRESETS[presetValue]?presetValue:null;

  function refreshCelebration(id){
    if(id&&GAME_PRESETS[id])contextPreset=id;
    const current=presetSelect.value;
    const values=formValues();
    const rite=values.rite||GAME_PRESETS[current]?.fields.rite||'mass';
    const flags=setupCelebrationFlags({...values,rite},contextPreset);
    specialNodes.forEach(node=>{node.hidden=!flags.includes(node.querySelector('input').name);});
    contextual.hidden=flags.length===0;
    contextNote.textContent=current==='custom'?'Customised celebration: only its relevant features are shown. Choose another celebration above to change its type.':GAME_PRESETS[current]?.name||'Your own choice of options.';
    seasonGroups.forEach(({detail,buttons,group})=>{
      detail.classList.toggle('hasSelection',group.presets.includes(current));
      buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.preset===current)));
    });
  }

  function groupAdvancedOptions(){
    advancedGrid.replaceChildren();
    contextGrid.replaceChildren(...specialNodes);
    let section;
    for(const node of optionNodes.slice(optionNodes.findIndex(node=>node.classList.contains('optionHead')))){
      if(specialNodes.includes(node))continue;
      if(node.classList.contains('optionHead')){
        section=make('section','menuSettingsSection');
        const grid=make('div','optionGrid');
        section.append(node,grid);
        advancedGrid.append(section);
      }else section.querySelector('.optionGrid').append(node);
    }
    advancedGrid.prepend(contextual);
    difficultyGrid.replaceChildren(...difficultyNodes);
    preferenceGrid.replaceChildren(...gameNodes.filter(node=>!difficultyNodes.includes(node)));
    fieldsets[1].append(difficulty);
  }

  const stepNav=make('nav','menuSteps');
  stepNav.setAttribute('aria-label','Setup steps');
  const stepButtons=['Your role','Involvement','Celebration'].map((title,index)=>{
    const button=make('button','',`${index+1}. ${title}`);
    button.type='button';
    button.addEventListener('click',()=>showStep(index,true));
    stepNav.append(button);
    return button;
  });
  body.before(stepNav);
  const back=make('button','','Back'),next=make('button','','Next');
  back.type=next.type='button';
  back.addEventListener('click',()=>showStep(step-1,true));
  next.addEventListener('click',()=>showStep(step+1,true));
  actions.prepend(back,next);

  // Enhance existing action buttons without overwriting SVG nodes added by MassTrailer.
  function upgradeActionButtons(){
    if(!practiceBtn.querySelector('.hudBtnTitle')){
      const glyph=make('span','hudPracticeGlyph');glyph.setAttribute('aria-hidden','true');glyph.innerHTML=iconSvg('gamepad',20);
      const wrap=make('span','hudBtnMeta');
      const title=make('strong','hudBtnTitle','Mini-games');
      const sub=make('small','hudCardSub',`${PRACTICE_GAMES.length} games to play`);
      wrap.append(title,sub);
      practiceBtn.replaceChildren(glyph,wrap);
      practiceBtn._hudSub=sub;
    }
    if(!trailerBtn.querySelector('.hudBtnTitle')){
      const wrap=make('span','hudBtnMeta');
      const title=make('strong','hudBtnTitle','Watch trailer');
      const sub=make('small','hudCardSub','14 live scenes');
      wrap.append(title,sub);
      const icon=trailerBtn.querySelector('.iconWrap');
      trailerBtn.replaceChildren(...(icon?[icon,wrap]:[wrap]));
    }
    if(!peekBtn.querySelector('.hudBtnTitle')){
      const title=make('span','hudBtnTitle','Peek at church');
      const icon=peekBtn.querySelector('.iconWrap');
      peekBtn.replaceChildren(...(icon?[icon,title]:[title]));
    }
    if(!startBtn.querySelector('.hudBtnTitle')){
      const glyph=make('span','hudStartGlyph');glyph.setAttribute('aria-hidden','true');glyph.innerHTML=iconSvg('play',20);
      const title=make('span','hudBtnTitle','Start');
      startBtn.replaceChildren(glyph,title);
    }
  }
  upgradeActionButtons();

  // Build Live 3D HUD shell (hidden in sheet modes; zero duplicate form IDs).
  const hudShell=make('div','hudShell');
  hudShell.hidden=true;
  const hudStaging=make('div','hudStaging');
  hudStaging.hidden=true;
  form.prepend(hudShell);
  form.append(hudStaging);

  const hudTopBar=make('div','hudTopBar');
  const hudTopLeft=make('div','hudTopGroup hudTopLeft');
  const hudBackSlot=make('div','hudBackSlot');
  const hudRankPill=make('button','hudPill hudRankPill');
  hudRankPill.type='button';
  hudRankPill.title='Open The Path through the liturgical year';
  const hudRankIcon=make('span','hudPillIcon');
  const hudRankText=make('span','hudPillLabel');
  const hudRankStars=make('span','hudStarBadge');
  hudRankPill.append(hudRankIcon,hudRankText,hudRankStars);
  hudRankPill.addEventListener('click',()=>{if(typeof PathView!=='undefined')PathView.open();});

  const hudSeasonPill=make('button','hudPill hudSeasonPill');
  hudSeasonPill.type='button';
  hudSeasonPill.title='Open Liturgical Breviary (today’s Ordo and rubrics)';
  const hudSeasonDot=make('span','hudColourDot');
  const hudSeasonText=make('span','hudPillLabel');
  hudSeasonPill.append(hudSeasonDot,hudSeasonText);
  hudSeasonPill.addEventListener('click',()=>{if(typeof openBreviary==='function')openBreviary(formValues());});

  const hudChurchBtn=make('button','hudPill hudChurchPill');
  hudChurchBtn.id='hudChurchBtn';
  hudChurchBtn.type='button';
  hudChurchBtn.title='Choose a real Cape Town parish or the generic church';
  const hudChurchIcon=make('span','hudPillIcon');
  hudChurchIcon.innerHTML=iconSvg('church',16);
  const hudChurchLabel=make('span','hudPillLabel','Church: Generic church');
  const hudChurchChevron=make('span','hudChevron','▾');
  hudChurchBtn.append(hudChurchIcon,hudChurchLabel,hudChurchChevron);
  hudChurchBtn.addEventListener('click',()=>openDrawer('church'));

  hudTopLeft.append(hudBackSlot,hudChurchBtn,hudRankPill,hudSeasonPill);

  const hudTopRight=make('div','hudTopGroup hudTopRight');
  const hudLayoutWrap=make('div','hudLayoutWrap');
  const hudLayoutToggle=make('button','hudPill hudLayoutBtn');
  hudLayoutToggle.id='hudLayoutToggle';
  hudLayoutToggle.type='button';
  hudLayoutToggle.setAttribute('aria-haspopup','true');
  hudLayoutToggle.setAttribute('aria-expanded','false');
  const hudLayoutIcon=make('span','hudPillIcon');
  hudLayoutIcon.innerHTML=iconSvg('layout',16);
  const hudLayoutLabel=make('span','hudPillLabel','Layout: Lobby');
  const hudLayoutChevron=make('span','hudChevron','▾');
  hudLayoutToggle.append(hudLayoutIcon,hudLayoutLabel,hudLayoutChevron);

  const hudLayoutPopover=make('div','hudLayoutPopover');
  hudLayoutPopover.id='hudLayoutPopover';
  hudLayoutPopover.hidden=true;
  hudLayoutPopover.setAttribute('role','region');
  hudLayoutPopover.setAttribute('aria-label','Choose menu layout');
  hudLayoutPopover.append(
    make('strong','hudPopoverHead','Switch menu layout'),
    make('p','hudPopoverNote','Your chosen role, celebration and settings stay selected.')
  );
  const hudLayoutGroups=[['Live 3D game layouts','hud'],['Classic form sheets','sheet']].map(([heading,shellKind])=>{
    const sec=make('div','hudPopoverSection');
    sec.append(make('small','hudPopoverSubhead',heading));
    Object.values(layoutDefs).filter(d=>d.shell===shellKind).forEach(def=>{
      const opt=make('button','hudLayoutOption');
      opt.type='button';
      opt.dataset.layout=def.id;
      const head=make('span','hudLayoutOptHead');
      head.append(make('strong','',def.name),make('small','hudLayoutBadge',shellKind==='hud'?'Live 3D':'Sheet'));
      opt.append(head,make('small','hudLayoutOptDesc',def.description));
      opt.addEventListener('click',()=>{
        applyLayout(def.id,true);
        setLayoutPopover(false);
      });
      sec.append(opt);
    });
    hudLayoutPopover.append(sec);
    return sec;
  });
  void hudLayoutGroups;
  hudLayoutWrap.append(hudLayoutToggle,hudLayoutPopover);

  const hudPeekSlot=make('div','hudPeekSlot');
  const hudSoundBtn=make('button','hudPill hudSoundBtn');
  hudSoundBtn.type='button';
  hudSoundBtn.title='Toggle game bells and recorded audio';
  const hudSoundIcon=make('span','hudPillIcon');
  hudSoundBtn.append(hudSoundIcon);
  hudSoundBtn.addEventListener('click',()=>{
    const field=form.elements.sound;
    if(field){
      field.checked=!field.checked;
      field.dispatchEvent(new Event('change',{bubbles:true}));
      if(typeof GameAudio!=='undefined')GameAudio.setEnabled(field.checked);
    }
    refreshHudData();
  });
  const hudExplorerLink=make('a','hudPill hudLinkPill','3D Explorer');
  hudExplorerLink.href='mass-3d.html';
  hudExplorerLink.title='Open standalone 3D explorer';
  hudTopRight.append(hudLayoutWrap,hudPeekSlot,hudSoundBtn,hudExplorerLink);
  hudTopBar.append(hudTopLeft,hudTopRight);

  // Middle stage: Left/Right event & bonus rails + Center-bottom spotlights
  const hudStage=make('div','hudStage');
  const hudRailLeft=make('div','hudRail hudRailLeft');
  const hudPathCard=make('button','hudEventCard hudPathCard');
  hudPathCard.type='button';
  hudPathCard.innerHTML='<span class="hudCardGlyph" aria-hidden="true">'+iconSvg('star',18)+'</span>';
  const hudPathMetaWrap=make('span','hudCardMeta');
  const hudPathEyebrow=make('small','hudCardEyebrow','THE PATH · NEXT');
  const hudPathTitle=make('strong','hudCardTitle','Sunday Mass');
  const hudPathSub=make('small','hudCardSub','Liturgical Year');
  hudPathMetaWrap.append(hudPathEyebrow,hudPathTitle,hudPathSub);
  hudPathCard.append(hudPathMetaWrap);
  hudPathCard.addEventListener('click',()=>{if(typeof PathView!=='undefined')PathView.open();});

  const hudBrevCard=make('button','hudEventCard hudBrevCard');
  hudBrevCard.type='button';
  hudBrevCard.innerHTML='<span class="hudCardGlyph" aria-hidden="true">'+iconSvg('book',18)+'</span>';
  const hudBrevMetaWrap=make('span','hudCardMeta');
  const hudBrevEyebrow=make('small','hudCardEyebrow',"TODAY'S ORDO");
  const hudBrevTitle=make('strong','hudCardTitle','Ordinary Time');
  const hudBrevSub=make('small','hudCardSub','Rubrics & colours');
  hudBrevMetaWrap.append(hudBrevEyebrow,hudBrevTitle,hudBrevSub);
  hudBrevCard.append(hudBrevMetaWrap);
  hudBrevCard.addEventListener('click',()=>{if(typeof openBreviary==='function')openBreviary(formValues());});
  hudRailLeft.append(hudPathCard,hudBrevCard);

  const hudCenterStage=make('div','hudCenterStage');
  const hudSceneChip=make('div','hudSceneChip');
  const hudSceneDot=make('span','hudLiveDot');
  const hudSceneLabel=make('span','hudSceneLabel','Live church preview');
  const hudSceneNext=make('button','hudSceneNext');
  hudSceneNext.type='button';
  hudSceneNext.title='Next live scene preview';
  hudSceneNext.setAttribute('aria-label','Next live scene preview');
  hudSceneNext.innerHTML=iconSvg('skipNext',15);
  hudSceneNext.addEventListener('click',()=>{window.MassTrailer?.nextShot?.();});
  hudSceneChip.append(hudSceneDot,hudSceneLabel,hudSceneNext);

  const hudNoteChip=make('p','hudNoteChip');
  hudNoteChip.hidden=true;

  // Lobby loadout strip
  const hudLoadoutStrip=make('div','hudLoadoutStrip');
  const makeLoadoutChip=(eyebrow,onClick)=>{
    const btn=make('button','hudLoadoutChip');
    btn.type='button';
    const media=make('span','hudChipMedia');
    const copy=make('span','hudChipCopy');
    const eye=make('small','hudChipEye',eyebrow);
    const val=make('strong','hudChipVal');
    copy.append(eye,val);
    btn.append(media,copy);
    btn.addEventListener('click',onClick);
    return {btn,media,val};
  };
  const chipRole=makeLoadoutChip('YOUR ROLE',()=>openDrawer('roles'));
  const chipCeleb=makeLoadoutChip('CELEBRATION',()=>openDrawer('celebration'));
  const chipMode=makeLoadoutChip('INVOLVEMENT',()=>openDrawer('mode'));
  const chipParish=makeLoadoutChip('CHURCH',()=>openDrawer('church'));
  hudLoadoutStrip.append(chipRole.btn,chipCeleb.btn,chipMode.btn,chipParish.btn);

  // Hero Stage (showcase) two spotlight cards
  const hudSpotlightGrid=make('div','hudSpotlightGrid');
  const spotRoleCard=make('div','hudSpotCard hudSpotRole');
  const spotRoleHead=make('div','hudSpotHead');
  const spotPrevRole=make('button','hudMiniNavBtn','◀');
  spotPrevRole.type='button';spotPrevRole.setAttribute('aria-label','Previous role');
  const spotNextRole=make('button','hudMiniNavBtn','▶');
  spotNextRole.type='button';spotNextRole.setAttribute('aria-label','Next role');
  const spotAllRoles=make('button','hudTextBtn','All 16 roles');
  spotAllRoles.type='button';
  spotAllRoles.addEventListener('click',()=>openDrawer('roles'));
  const spotActionsWrap=make('div','hudSpotActions');
  spotActionsWrap.append(spotPrevRole,spotNextRole,spotAllRoles);
  spotRoleHead.append(make('small','hudCardEyebrow','ROLE SPOTLIGHT'),spotActionsWrap);
  const spotRoleBody=make('div','hudSpotBody');
  const spotRolePortrait=make('span','hudSpotPortrait');
  const spotRoleCopy=make('div','hudSpotCopy');
  const spotRoleName=make('strong','hudSpotTitle');
  const spotRoleBlurb=make('p','hudSpotDesc');
  spotRoleCopy.append(spotRoleName,spotRoleBlurb);
  spotRoleBody.append(spotRolePortrait,spotRoleCopy);
  spotRoleCard.append(spotRoleHead,spotRoleBody);

  const cycleRole=delta=>{
    const idx=roleOrder.indexOf(chosenRole());
    const nextRole=roleOrder[(idx+delta+roleOrder.length)%roleOrder.length];
    const input=form.querySelector(`#roleCards input[value="${nextRole}"]`);
    if(input){
      input.checked=true;
      input.dispatchEvent(new Event('change',{bubbles:true}));
    }
  };
  spotPrevRole.addEventListener('click',()=>cycleRole(-1));
  spotNextRole.addEventListener('click',()=>cycleRole(1));

  const spotCelebCard=make('div','hudSpotCard hudSpotCeleb');
  const spotCelebHead=make('div','hudSpotHead');
  const spotCelebTag=make('span','hudSpotTag');
  const spotCelebDot=make('span','hudColourDot');
  spotCelebTag.append(spotCelebDot,make('small','hudCardEyebrow','CELEBRATION & MODE'));
  const spotChangeCeleb=make('button','hudTextBtn','Change celebration');
  spotChangeCeleb.type='button';
  spotChangeCeleb.addEventListener('click',()=>openDrawer('celebration'));
  const spotChangeChurch=make('button','hudTextBtn','Church');
  spotChangeChurch.type='button';
  spotChangeChurch.addEventListener('click',()=>openDrawer('church'));
  const spotCelebActions=make('div','hudSpotActions');
  spotCelebActions.append(spotChangeChurch,spotChangeCeleb);
  spotCelebHead.append(spotCelebTag,spotCelebActions);
  const spotCelebTitle=make('strong','hudSpotTitle');
  const spotCelebBlurb=make('p','hudSpotDesc');
  const spotLevelBar=make('div','hudLevelPills');
  const spotLevelBtns=involvement.map(([id,icon])=>{
    const lvl=typeof GAME_LEVELS!=='undefined'&&GAME_LEVELS[id]?GAME_LEVELS[id].name:id;
    const btn=make('button','hudLevelPill');
    btn.type='button';
    btn.dataset.level=id;
    btn.innerHTML=iconSvg(icon,14)+'<span>'+lvl+'</span>';
    btn.addEventListener('click',()=>{
      const input=form.querySelector(`#levelCards input[value="${id}"]`);
      if(input){
        input.checked=true;
        input.dispatchEvent(new Event('change',{bubbles:true}));
      }
    });
    spotLevelBar.append(btn);
    return btn;
  });
  spotCelebCard.append(spotCelebHead,spotCelebTitle,spotCelebBlurb,spotLevelBar);
  hudSpotlightGrid.append(spotRoleCard,spotCelebCard);

  // Tabbed Hub (arcade) Home centerpiece
  const hudArcadeHero=make('div','hudArcadeHero');
  const arcadeHeroPortrait=make('span','hudArcadePortrait');
  const arcadeHeroText=make('div','hudArcadeCopy');
  const arcadeHeroRole=make('strong','hudArcadeRole');
  const arcadeHeroMeta=make('p','hudArcadeMeta');
  arcadeHeroText.append(arcadeHeroRole,arcadeHeroMeta);
  const arcadeQuickChurch=make('button','hudTextBtn','Church');
  arcadeQuickChurch.type='button';
  arcadeQuickChurch.addEventListener('click',()=>openDrawer('church'));
  const arcadeQuickMode=make('button','hudTextBtn','Change');
  arcadeQuickMode.type='button';
  arcadeQuickMode.addEventListener('click',()=>openDrawer('roles'));
  const arcadeQuickActions=make('div','hudSpotActions');
  arcadeQuickActions.append(arcadeQuickChurch,arcadeQuickMode);
  hudArcadeHero.append(arcadeHeroPortrait,arcadeHeroText,arcadeQuickActions);

  hudCenterStage.append(hudSceneChip,hudNoteChip,hudLoadoutStrip,hudSpotlightGrid,hudArcadeHero);

  const hudRailRight=make('div','hudRail hudRailRight');
  const hudPracticeMount=make('div','hudMountSlot');
  const hudTrailerMount=make('div','hudMountSlot');
  hudRailRight.append(hudPracticeMount,hudTrailerMount);

  hudStage.append(hudRailLeft,hudCenterStage,hudRailRight);

  // Drawer overlay for focused sub-screens & Tabbed Hub tab pages
  const hudDrawer=make('div','hudDrawer');
  hudDrawer.id='hudDrawer';
  hudDrawer.hidden=true;
  const hudDrawerPanel=make('div','hudDrawerPanel');
  const hudDrawerHead=make('div','hudDrawerHead');
  const hudDrawerTitleWrap=make('div','hudDrawerTitleWrap');
  const hudDrawerIcon=make('span','hudDrawerIcon');
  const hudDrawerTitle=make('h2','hudDrawerTitle');
  hudDrawerTitleWrap.append(hudDrawerIcon,hudDrawerTitle);
  const hudDrawerActions=make('div','hudDrawerHeadActions');
  const hudDrawerStartBtn=make('button','hudDrawerStart','Start Mass');
  hudDrawerStartBtn.type='button';
  hudDrawerStartBtn.addEventListener('click',()=>form.requestSubmit());
  const hudDrawerClose=make('button','hudDrawerClose','✕ Done');
  hudDrawerClose.type='button';
  hudDrawerClose.addEventListener('click',()=>{
    if(layout==='arcade')selectArcadeTab('home');
    else closeDrawer();
  });
  hudDrawerActions.append(hudDrawerStartBtn,hudDrawerClose);
  hudDrawerHead.append(hudDrawerTitleWrap,hudDrawerActions);
  const hudDrawerBody=make('div','hudDrawerBody');
  hudDrawerBody.id='hudDrawerBody';
  hudDrawerPanel.append(hudDrawerHead,hudDrawerBody);
  hudDrawer.append(hudDrawerPanel);
  hudDrawer.addEventListener('click',event=>{
    if(event.target===hudDrawer&&layout!=='arcade')closeDrawer();
  });

  // Tabbed Hub Practice panel (mounts real #openPractice, #highScores, Path & Trailer reels)
  const hudPracticeHub=make('div','hudPracticeHub');
  const phGrid=make('div','hudPracticeGrid');
  const phMiniCard=make('section','hudPracticeCard');
  phMiniCard.append(make('h3','','Mini-games & Practice Room'),make('p','small','Untimed hands-on preparation, church orientation and altar server drills.'));
  const phPracticeStats=make('p','hudPracticeStats');
  const phPracticeSlot=make('div','hudPracticeSlot');
  phMiniCard.append(phPracticeStats,phPracticeSlot);

  const phPathCard=make('section','hudPracticeCard');
  phPathCard.append(make('h3','','The Path & Seniority'));
  const phPathSummary=make('p','small');
  const phPathBtn=make('button','primary','Open The Path');
  phPathBtn.type='button';
  phPathBtn.addEventListener('click',()=>{if(typeof PathView!=='undefined')PathView.open();});
  phPathCard.append(phPathSummary,phPathBtn);

  const phTrailerCard=make('section','hudPracticeCard');
  phTrailerCard.append(make('h3','','Cinematic 3D Trailer'),make('p','small','Real-time camera tours rendered live inside the church.'));
  const phTrailerRow=make('div','hudTrailerReelBtns');
  [['full','Full Trailer (14)'],['mass','Order of Mass (9)'],['year','Liturgical Year (5)']].forEach(([id,label])=>{
    const b=make('button','',label);b.type='button';
    b.addEventListener('click',()=>window.MassTrailer?.open?.(id));
    phTrailerRow.append(b);
  });
  phTrailerCard.append(phTrailerRow);

  const phScoresCard=make('section','hudPracticeCard hudPracticeScores');
  phScoresCard.append(make('h3','','Saved progress'));
  const phScoresSlot=make('div','hudScoresSlot');
  phScoresCard.append(phScoresSlot);

  phGrid.append(phMiniCard,phPathCard,phTrailerCard,phScoresCard);
  hudPracticeHub.append(phGrid);

  // Bottom dock (adapts across Lobby, Showcase and Tabbed Hub)
  const hudBottomDock=make('div','hudBottomDock');
  const hudDockBtns=make('div','hudDockBtns');
  const makeDockBtn=(id,icon,title,onClick)=>{
    const btn=make('button','hudDockBtn');
    btn.type='button';
    btn.dataset.dock=id;
    const g=make('span','hudDockGlyph');g.innerHTML=iconSvg(icon,19);
    const meta=make('span','hudDockMeta');
    const t=make('strong','',title);
    const sub=make('small','hudDockSub','');
    meta.append(t,sub);
    btn.append(g,meta);
    btn.addEventListener('click',onClick);
    return {btn,sub};
  };
  const dockRoles=makeDockBtn('roles','vestment','Roles',()=>openDrawer('roles'));
  const dockCeleb=makeDockBtn('celebration','calendar','Celebration',()=>openDrawer('celebration'));
  const dockMode=makeDockBtn('mode','choices','Mode',()=>openDrawer('mode'));
  const dockSettings=makeDockBtn('settings','sliders','Settings',()=>openDrawer('settings'));
  const dockButtonsList=[dockRoles,dockCeleb,dockMode,dockSettings];

  // Showcase slim dock quick buttons
  const showPathDock=makeDockBtn('showPath','star','The Path',()=>{if(typeof PathView!=='undefined')PathView.open();});
  const showBrevDock=makeDockBtn('showBrev','book','Ordo',()=>{if(typeof openBreviary==='function')openBreviary(formValues());});
  const showSettingsDock=makeDockBtn('showSettings','sliders','Settings',()=>openDrawer('settings'));
  const showPracticeDockSlot=make('div','hudDockSlot');
  const showTrailerDockSlot=make('div','hudDockSlot');

  const hudStartSlot=make('div','hudStartSlot');

  const hudTabBar=make('nav','hudTabBar');
  hudTabBar.setAttribute('aria-label','Setup screens');
  hudTabBar.setAttribute('role','tablist');
  const arcadeTabs=[
    ['home','home','Home'],
    ['roles','vestment','Roles'],
    ['year','calendar','Year'],
    ['practice','star','Practice'],
    ['settings','sliders','Settings']
  ].map(([id,icon,label])=>{
    const btn=make('button','hudTabBtn');
    btn.type='button';
    btn.role='tab';
    btn.dataset.tab=id;
    btn.innerHTML='<span class="hudTabGlyph" aria-hidden="true">'+iconSvg(icon,19)+'</span><strong>'+label+'</strong>';
    btn.addEventListener('click',()=>selectArcadeTab(id));
    hudTabBar.append(btn);
    return btn;
  });

  hudBottomDock.append(hudDockBtns,hudStartSlot,hudTabBar);
  const hudWorkspace=make('div','hudWorkspace');
  hudWorkspace.append(hudStage,hudDrawer);
  hudShell.append(hudTopBar,hudWorkspace,hudBottomDock);

  // ---- Quick start: three one-tap starts, then a short page to choose for yourself ----
  const quickPanel=make('div','quickPanel');
  const quickHome=make('section','quickPage');
  const quickHomeTitle=make('h2','','Welcome to Holy Mass');
  const quickCards=make('div','quickCards');
  QUICK_STARTS.forEach(start=>{
    const card=make('button','quickCard');
    card.type='button';
    card.dataset.start=start.id;
    const glyph=make('span','quickGlyph');glyph.setAttribute('aria-hidden','true');glyph.innerHTML=iconSvg(start.icon,26);
    const copy=make('span','quickCopy');
    copy.append(make('strong','',start.name),make('small','',start.blurb));
    const go=make('span','quickGo');go.setAttribute('aria-hidden','true');go.innerHTML=iconSvg('play',18);
    card.append(glyph,copy,go);
    card.addEventListener('click',()=>startFromCard(start));
    quickCards.append(card);
  });
  // The player's own setup as a sentence. Each dotted part is changed on the spot: a real select lies,
  // unseen, over the words, so a phone opens its own list.
  const quickOwnCard=make('div','quickOwnCard'),quickOwn=make('button','quickOwn');
  quickOwn.type='button';
  quickOwn.append(make('strong','','Choose for yourself'),make('span','quickArrow','›'));
  quickOwn.addEventListener('click',()=>showQuickPage('choose',true));
  const quickOwnSummary=make('p','quickSentence','Now set to: ');
  const quickWord=(label,choose)=>{
    const wrap=make('span','quickWord'),text=make('span'),select=make('select');
    text.setAttribute('aria-hidden','true');
    select.setAttribute('aria-label',label);
    // Neither event reaches the form: it would redraw this sentence before the choice is taken.
    select.addEventListener('input',event=>event.stopPropagation());
    select.addEventListener('change',event=>{event.stopPropagation();choose(select.value);});
    wrap.append(text,select);
    return {wrap,select,show(value){select.value=value;text.textContent=select.selectedOptions[0]?.textContent||'';}};
  };
  const quickRoleWord=quickWord('Role',id=>pickField(`#roleCards input[value="${id}"]`));
  const quickPresetWord=quickWord('Celebration',id=>pickField('#gamePreset',id));
  const quickLevelWord=quickWord('How much help',id=>pickField(`#levelCards input[value="${id}"]`));
  quickOwnSummary.append(quickRoleWord.wrap,' · ',quickPresetWord.wrap,' · ',quickLevelWord.wrap);
  const quickOwnStart=make('button','quickOwnStart','Start');
  quickOwnStart.type='button';
  quickOwnStart.setAttribute('aria-label','Start with these choices');
  quickOwnStart.addEventListener('click',()=>form.requestSubmit());
  quickOwnCard.append(quickOwn,quickOwnSummary,quickOwnStart);
  const quickFoot=make('div','quickFoot');
  const quickPath=make('button','','The Path');
  quickPath.type='button';
  quickPath.addEventListener('click',()=>PathView.open());
  quickHome.append(quickHomeTitle,make('p','quickLead','Tap one to begin a Sunday Mass straight away.'),quickCards,quickOwnCard,quickFoot);

  const quickChoose=make('section','quickPage');
  const quickBack=make('button','quickBack','‹ Back');
  quickBack.type='button';
  quickBack.addEventListener('click',()=>showQuickPage('home',true));
  const quickChooseTitle=make('h2','','Choose for yourself');
  quickChooseTitle.tabIndex=-1;
  const quickHead=make('div','quickHead');
  quickHead.append(quickBack,quickChooseTitle);
  const quickBody=make('div','quickBody');
  const pickField=(selector,value)=>{
    const input=form.querySelector(selector);
    if(input.type==='radio')input.checked=true;else input.value=value;
    input.dispatchEvent(new Event('change',{bubbles:true}));
  };
  const quickSection=(title,more,drawer)=>{
    const section=make('div','quickSection'),head=make('div','quickSectionHead'),list=make('div','quickChips');
    const heading=make('h3','',title);
    heading.id='quick-'+title.toLowerCase().replace(/[^a-z]+/g,'-');
    list.setAttribute('role','group');list.setAttribute('aria-labelledby',heading.id);
    head.append(heading);
    if(more){
      const button=make('button','quickMore',more);
      button.type='button';
      button.addEventListener('click',()=>openDrawer(drawer));
      head.append(button);
    }
    section.append(head,list);
    quickBody.append(section);
    return list;
  };
  const quickPresetList=quickSection('Which Mass?',`All ${Object.keys(GAME_PRESETS).length} celebrations`,'celebration');
  const quickRoleList=quickSection('Who are you?',`All ${roleOrder.length} roles`,'roles');
  const quickLevelList=quickSection('How much help?');
  quickLevelList.classList.add('quickLevels');
  const quickNote=make('p','quickNote');
  quickNote.setAttribute('role','status');
  const quickExtras=make('div','quickExtras');
  const quickChurch=make('button'),quickOptions=make('button','','More options');
  quickChurch.type=quickOptions.type='button';
  quickChurch.addEventListener('click',()=>openDrawer('church'));
  quickOptions.addEventListener('click',()=>openDrawer('settings'));
  quickExtras.append(quickChurch,quickOptions);
  quickBody.append(quickNote,quickExtras);
  const quickStartSlot=make('div','quickStartSlot');
  quickChoose.append(quickHead,quickBody,quickStartSlot);
  quickPanel.append(quickHome,quickChoose);
  hudWorkspace.prepend(quickPanel);

  const quickRoleName=id=>id==='S'?'Altar server':id==='PEW'?'Congregation':GAME_ROLES[id].name;
  const quickPresetName=id=>GAME_PRESETS[id]?.name||'Custom celebration';
  quickRoleWord.select.append(...roleOrder.map(id=>new Option(quickRoleName(id),id)));
  quickPresetWord.select.append(...Array.from(presetSelect.children,node=>node.cloneNode(true)));
  quickPresetWord.select.querySelector('option[value="custom"]').hidden=true;
  quickLevelWord.select.append(...involvement.map(([id])=>new Option(GAME_LEVELS[id].name,id)));
  // Keeps the same buttons while only the selection moves, so keyboard focus is not lost.
  function fillQuickList(list,ids,current,label,choose){
    const shown=ids.includes(current)?ids:[current,...ids];
    if(list.dataset.ids!==shown.join()){
      const focused=list.contains(document.activeElement);
      list.dataset.ids=shown.join();
      list.replaceChildren(...shown.map(id=>{
        const button=make('button','quickChip');
        button.type='button';
        button.dataset.value=id;
        button.append(...label(id));
        button.addEventListener('click',()=>choose(id));
        return button;
      }));
      if(focused)Array.from(list.children).find(button=>button.dataset.value===current)?.focus({preventScroll:true});
    }
    Array.from(list.children).forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.value===current)));
  }
  function refreshQuick(shortParish){
    const role=chosenRole(),level=chosenLevel(),preset=presetSelect.value;
    quickRoleWord.show(role);quickPresetWord.show(preset);quickLevelWord.show(level);
    fillQuickList(quickPresetList,QUICK_PRESETS,preset,id=>[make('strong','',quickPresetName(id))],id=>pickField('#gamePreset',id));
    fillQuickList(quickRoleList,QUICK_ROLES,role,id=>[rolePortrait(id),make('strong','',quickRoleName(id))],id=>pickField(`#roleCards input[value="${id}"]`));
    fillQuickList(quickLevelList,involvement.map(([id])=>id),level,id=>{
      const [,icon,title,text]=involvement.find(([known])=>known===id);
      const glyph=make('span','quickGlyph');glyph.setAttribute('aria-hidden','true');glyph.innerHTML=iconSvg(icon,20);
      const copy=make('span','quickCopy');copy.append(make('strong','',title),make('small','',text));
      return [glyph,copy];
    },id=>pickField(`#levelCards input[value="${id}"]`));
    quickNote.textContent=notesEl.textContent.trim();
    quickNote.hidden=!quickNote.textContent;
    quickChurch.textContent='Church: '+shortParish;
  }
  function showQuickPage(page,focus=false){
    quickHome.hidden=page!=='home';
    quickChoose.hidden=page==='home';
    if(focus)(page==='home'?quickOwn:quickChooseTitle).focus({preventScroll:true});
  }
  showQuickPage('home');

  // A one-tap start only borrows the setup form. The player's own choices are put by, and come back when
  // the menu next opens; until then "Play again" repeats the one-tap start. What is saved for the next
  // visit stays the player's own setup (readForm).
  let ownSetup=null,cardRunning=null,gameWhenOpened;
  function writeSetup(values){
    for(const [name,value] of Object.entries(values)){
      const field=form.elements[name];
      if(!field)continue;
      if(field.type==='checkbox')field.checked=!!value;
      else field.value=String(value);
    }
    syncPreset();
    previewNotes();
    refreshSelection();
  }
  const fillFromCard=start=>writeSetup({...GAME_PRESETS[start.preset].fields,rite:'mass',minister:'priest',...QUICK_START_GAME,role:start.role,level:start.level});
  function startFromCard(start){
    ownSetup={...formValues(),role:chosenRole(),level:chosenLevel()};
    fillFromCard(start);
    form.requestSubmit();
    if(setupModal.hidden)cardRunning=start;
    else restoreOwnSetup();
  }
  function restoreOwnSetup(){
    if(!ownSetup)return;
    const values=ownSetup;
    ownSetup=null;
    writeSetup(values);
  }
  function followSetupVisibility(){
    if(!setupModal.hidden){gameWhenOpened=game.gen;return;}
    if(ownSetup||!cardRunning)return;
    // Closed by starting the player's own game (every start has a new number) ...
    if(game.gen!==gameWhenOpened){cardRunning=null;return;}
    // ... or to go back to a game begun from a card.
    ownSetup={...formValues(),role:chosenRole(),level:chosenLevel()};
    fillFromCard(cardRunning);
  }

  let layout='lobby',step=0,activeFamily=0,activeDrawer=null,arcadeTab='home',drawerOpener=null;
  const chosenRole=()=>form.querySelector('input[name="role"]:checked')?.value||'P';
  const chosenLevel=()=>form.querySelector('input[name="level"]:checked')?.value||'choice';

  function returnNodesToStaging(){
    if(!isHud(layout))return;
    hudDrawerBody.classList.remove('churchDrawerBody');
    if(churchPickerGroup)churchHomeSlot.append(churchPickerGroup);
    fieldsets[1].append(difficulty);
    hudStaging.append(fieldsets[0],fieldsets[1],fieldsets[2],fieldsets[3],advanced,preferences,notesEl,scoresEl);
    hudPracticeHub.remove();
  }

  function mountDrawerContent(kind){
    returnNodesToStaging();
    hudDrawerBody.classList.toggle('churchDrawerBody',kind==='church');
    const titles={
      roles:['vestment','Choose Your Role'],
      celebration:['calendar','Choose Celebration'],
      year:['calendar','Celebrations & The Liturgical Year'],
      mode:['choices','Involvement & Challenge'],
      church:['church','Choose Church & Parish'],
      practice:['star','Mini-Games, The Path & Trailer'],
      settings:['sliders','Church, Voices & Preferences']
    };
    const [ic,label]=titles[kind]||['sliders','Setup'];
    hudDrawerIcon.innerHTML=iconSvg(ic,20);
    hudDrawerTitle.textContent=label;
    if(kind==='roles'){
      hudDrawerBody.replaceChildren(fieldsets[0]);
      activeFamily=Math.max(0,groups.findIndex(group=>group.ids.includes(chosenRole())));
      refreshSelection();
    }else if(kind==='celebration'||kind==='year'){
      refreshCelebration();
      hudDrawerBody.replaceChildren(fieldsets[2]);
    }else if(kind==='mode'){
      difficulty.open=true;
      hudDrawerBody.replaceChildren(fieldsets[1]);
    }else if(kind==='church'){
      const panel=make('div','hudChurchDrawer');
      panel.append(make('p','small','Filter by deanery or name to celebrate inside a 3D Cape Town parish church, or choose the generic training church.'));
      if(churchPickerGroup)panel.append(churchPickerGroup);
      hudDrawerBody.replaceChildren(panel);
    }else if(kind==='practice'){
      refreshPracticeHub();
      phPracticeSlot.append(practiceBtn);
      phScoresSlot.append(scoresEl);
      hudDrawerBody.replaceChildren(hudPracticeHub);
    }else if(kind==='settings'){
      advanced.open=true;
      preferences.open=true;
      refreshCelebration();
      if(churchPickerGroup)churchHomeSlot.append(churchPickerGroup);
      hudDrawerBody.replaceChildren(fieldsets[1],advanced,preferences,notesEl,scoresEl);
      if(layout==='lobby'||layout==='showcase'){
        // Keep Involvement in Mode screen for lobby; only show Challenge inside settings when desired,
        // or show Church & Sound settings cleanly in Settings drawer.
        hudStaging.append(fieldsets[1]);
        hudDrawerBody.replaceChildren(advanced,preferences,notesEl,scoresEl);
      }else if(layout==='quick'){
        // Three closed groups to open as wanted, not one long page.
        hudStaging.append(fieldsets[1]);
        difficulty.open=advanced.open=preferences.open=false;
        hudDrawerBody.replaceChildren(difficulty,advanced,preferences,notesEl,scoresEl);
      }
    }
    hudDrawerBody.scrollTop=0;
  }

  function openDrawer(kind){
    if(!isHud(layout))return;
    if(layout==='arcade'&&kind!=='church'){
      const map={roles:'roles',celebration:'year',mode:'settings',settings:'settings'};
      selectArcadeTab(map[kind]||kind);
      return;
    }
    if(activeDrawer===kind&&!hudDrawer.hidden){
      if(layout==='arcade')selectArcadeTab('home');
      else closeDrawer();
      return;
    }
    drawerOpener=document.activeElement;
    activeDrawer=kind;
    mountDrawerContent(kind);
    hudDrawer.hidden=false;
    hudShell.classList.add('drawerOpen');
    dockButtonsList.forEach(({btn})=>btn.setAttribute('aria-pressed',String(btn.dataset.dock===kind)));
    showSettingsDock.btn.setAttribute('aria-pressed',String(kind==='settings'));
    hudChurchBtn.setAttribute('aria-pressed',String(kind==='church'));
    hudDrawerClose.focus({preventScroll:true});
  }

  function closeDrawer(){
    activeDrawer=null;
    hudDrawer.hidden=true;
    hudShell.classList.remove('drawerOpen');
    dockButtonsList.forEach(({btn})=>btn.setAttribute('aria-pressed','false'));
    showSettingsDock.btn.setAttribute('aria-pressed','false');
    hudChurchBtn.setAttribute('aria-pressed','false');
    if(isHud(layout))returnNodesToStaging();
    if(layout==='quick'&&quickPanel.contains(drawerOpener))drawerOpener.focus({preventScroll:true});
    drawerOpener=null;
  }

  function selectArcadeTab(tab){
    arcadeTab=tab||'home';
    arcadeTabs.forEach(btn=>btn.setAttribute('aria-selected',String(btn.dataset.tab===arcadeTab)));
    if(layout!=='arcade')return;
    if(arcadeTab==='home'){
      activeDrawer=null;
      hudDrawer.hidden=true;
      hudShell.classList.remove('drawerOpen');
      hudChurchBtn.setAttribute('aria-pressed','false');
      returnNodesToStaging();
      hudPracticeMount.append(practiceBtn);
      hudTrailerMount.append(trailerBtn);
    }else{
      activeDrawer=arcadeTab;
      hudChurchBtn.setAttribute('aria-pressed','false');
      mountDrawerContent(arcadeTab);
      hudDrawer.hidden=false;
      hudShell.classList.add('drawerOpen');
    }
  }

  function refreshPracticeHub(){
    try{
      const raw=typeof PRACTICE_STORAGE_KEY!=='undefined'?JSON.parse(localStorage.getItem(PRACTICE_STORAGE_KEY)||'null'):null;
      const rec=typeof normalisePracticeRecords==='function'?normalisePracticeRecords(raw):{games:{}};
      const entries=Object.values(rec.games||{});
      const done=entries.reduce((s,e)=>s+(e.completed||0),0);
      const stars=entries.reduce((s,e)=>s+(e.stars||0),0);
      phPracticeStats.textContent=entries.length?`${entries.length} exercises completed (${done} runs, ★ ${stars})`:'No exercises completed yet on this device.';
    }catch{
      phPracticeStats.textContent='Open the interactive church practice exercises.';
    }
    if(typeof PathView!=='undefined'){
      const p=PathView.load();
      const rec=typeof nextRecommended==='function'?nextRecommended(p):null;
      phPathSummary.textContent=PathView.rankLine(p)+(rec?' Recommended next: '+rec.name+'.':'');
    }
  }

  function setLayoutPopover(open){
    hudLayoutPopover.hidden=!open;
    hudLayoutToggle.setAttribute('aria-expanded',String(open));
  }

  hudLayoutToggle.addEventListener('click',event=>{
    event.stopPropagation();
    setLayoutPopover(hudLayoutPopover.hidden);
  });
  document.addEventListener('pointerdown',event=>{
    if(!hudLayoutPopover.hidden&&!hudLayoutWrap.contains(event.target))setLayoutPopover(false);
  });

  function refreshGroups(){
    groups.forEach((group,index)=>{
      const chosen=group.ids.includes(chosenRole());
      group.count.textContent=chosen?'Selected':`${group.ids.length} ${group.ids.length===1?'role':'roles'}`;
      group.detail.classList.toggle('hasSelection',chosen);
      group.button.setAttribute('aria-pressed',String(activeFamily===index));
      group.detail.hidden=layout==='dashboard'&&index!==activeFamily;
      if(layout==='dashboard')group.summary.tabIndex=-1;
      else group.summary.removeAttribute('tabindex');
      if(layout==='dashboard')group.detail.open=index===activeFamily;
    });
  }

  function refreshSelection(){
    const card=roleCards.find(node=>node.querySelector('input').value===chosenRole());
    selectedName.textContent=card.querySelector('strong').textContent;
    selectedBlurb.textContent=Array.from(card.childNodes).filter(node=>node.nodeType===Node.TEXT_NODE).map(node=>node.textContent).join('');
    refreshGroups();
  }

  let lastAttractTitle='The Entrance Procession';
  function refreshHudData(){
    if(!isHud(layout))return;
    const role=chosenRole();
    const level=chosenLevel();
    const vals=typeof formValues==='function'?formValues():{};
    const preset=presetSelect.value;
    const presetName=GAME_PRESETS[preset]?.name||'Custom celebration';
    const roleInfo=GAME_ROLES[role]||{name:role};
    const roleBlurb=(typeof ROLE_BLURBS!=='undefined'&&ROLE_BLURBS[role])||'';
    const lvlInfo=GAME_LEVELS[level]||{name:level};
    const brev=typeof liturgicalBreviary==='function'?liturgicalBreviary(vals):{season:'Ordinary Time',title:'Sunday Mass',colourName:'Green',colourHex:'#27683d'};

    const roleIcon=typeof ROLE_ICONS!=='undefined'?ROLE_ICONS[role]||'vestment':'vestment';
    hudRankIcon.innerHTML=iconSvg(roleIcon,15);
    if(typeof PathView!=='undefined'){
      const prog=PathView.load();
      const rank=seniorityFor(prog);
      const totalStars=pathStars(prog);
      const next=nextRecommended(prog);
      hudRankText.textContent=rank.name;
      hudRankStars.textContent=`★ ${totalStars}`;
      hudPathTitle.textContent=next?next.name:presetName;
      hudPathSub.textContent=`${rank.name} · ★ ${totalStars}`;
      hudPathCard.style.setProperty('--hud-accent',brev.colourHex||'#c9a64a');
    }

    hudSeasonDot.style.background=brev.colourHex||'#27683d';
    hudSeasonText.textContent=brev.title.length>24?brev.title.slice(0,22)+'…':brev.title;
    hudBrevTitle.textContent=brev.season;
    hudBrevSub.textContent=`${brev.colourName} · Rubrics & readings`;
    hudBrevCard.style.setProperty('--hud-accent',brev.colourHex||'#27683d');

    const soundOn=!!form.elements.sound?.checked;
    hudSoundIcon.innerHTML=iconSvg(soundOn?'speaker':'none',16);
    hudSoundBtn.classList.toggle('muted',!soundOn);
    hudSoundBtn.setAttribute('aria-pressed',String(soundOn));
    hudSoundBtn.setAttribute('aria-label',soundOn?'Sound on':'Sound muted');

    try{
      const raw=typeof PRACTICE_STORAGE_KEY!=='undefined'?JSON.parse(localStorage.getItem(PRACTICE_STORAGE_KEY)||'null'):null;
      const rec=typeof normalisePracticeRecords==='function'?normalisePracticeRecords(raw):{games:{}};
      const stars=Object.values(rec.games||{}).reduce((s,e)=>s+(e.stars||0),0);
      if(practiceBtn._hudSub)practiceBtn._hudSub.textContent=`${PRACTICE_GAMES.length} games`+(stars?` · ★ ${stars}`:' to play');
    }catch{}

    const noteText=notesEl.textContent.trim();
    hudNoteChip.textContent=noteText;
    hudNoteChip.hidden=!noteText;

    // Loadout chips & dock subtitles
    if(typeof rolePortrait==='function'){
      chipRole.media.replaceChildren(rolePortrait(role));
      spotRolePortrait.replaceChildren(rolePortrait(role));
      arcadeHeroPortrait.replaceChildren(rolePortrait(role));
    }
    chipRole.val.textContent=roleInfo.name;
    const dot=make('span','hudColourDot');
    dot.style.background=brev.colourHex||'#27683d';
    chipCeleb.media.replaceChildren(dot);
    chipCeleb.val.textContent=presetName;
    const lvlSpec=involvement.find(([id])=>id===level)||involvement[2];
    chipMode.media.innerHTML=iconSvg(lvlSpec[1],20);
    chipMode.val.textContent=lvlInfo.name;
    const realParish=typeof RealParishShells!=='undefined'?RealParishShells.active():null;
    const shortParish=realParish?(realParish.name.split(':').pop().trim()):'Generic church';
    const thumbImg=document.createElement('img');
    thumbImg.className='hudChipThumb';
    thumbImg.alt='';
    thumbImg.src='assets/parishes/thumbs/'+(realParish?realParish.slug:'generic')+'.webp';
    thumbImg.addEventListener('error',()=>{chipParish.media.innerHTML=iconSvg('church',20);},{once:true});
    chipParish.media.replaceChildren(thumbImg);
    chipParish.val.textContent=shortParish;
    hudChurchLabel.textContent='Church: '+shortParish;
    hudChurchBtn.title=realParish?`Church: ${realParish.name} (${realParish.deanery}) — click to change`:'Generic training church — click to choose a Cape Town parish';

    dockRoles.sub.textContent=roleInfo.name;
    dockCeleb.sub.textContent=presetName;
    dockMode.sub.textContent=lvlInfo.name;
    dockSettings.sub.textContent=realParish?shortParish:(soundOn?'Sound on':'Muted');
    showPathDock.sub.textContent=hudRankStars.textContent||'Progress';
    showBrevDock.sub.textContent=brev.colourName;
    showSettingsDock.sub.textContent=soundOn?'Sound on':'Muted';

    // Showcase cards
    spotRoleName.textContent=roleInfo.name;
    spotRoleBlurb.textContent=roleBlurb;
    spotCelebDot.style.background=brev.colourHex||'#27683d';
    spotCelebTitle.textContent=presetName;
    spotCelebBlurb.textContent=GAME_PRESETS[preset]?.blurb||'Your custom combination of rites and church options.';
    spotLevelBtns.forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.level===level)));

    // Arcade hero card
    arcadeHeroRole.textContent=`${roleInfo.name} · ${lvlInfo.name}`;
    arcadeHeroMeta.textContent=`${presetName} · ${shortParish}`;

    if(layout==='quick')refreshQuick(shortParish);

    const attractActive=typeof MassTrailer!=='undefined'&&MassTrailer.isAttract();
    hudSceneLabel.textContent=attractActive?'Live: '+lastAttractTitle:'Paused game preview';
    hudSceneNext.hidden=!attractActive;
    hudSceneDot.style.background=attractActive?'#66d48d':'#e5be67';

    hudBackSlot.hidden=cancelBtn.hidden;
  }

  function syncHud(){
    // At once, not from the observer below: The Path and the trailer choose a celebration right after opening the menu.
    if(!setupModal.hidden)restoreOwnSetup();
    const hudMode=isHud(layout);
    const active=hudMode&&!setupModal.hidden;
    setupModal.classList.toggle('hudMode',hudMode);
    document.body.classList.toggle('setupHud',active);
    if(active)refreshHudData();
  }

  function showStep(index,focus=false){
    step=Math.max(0,Math.min(2,index));
    fieldsets.slice(0,3).forEach((fieldset,i)=>{fieldset.hidden=layout==='steps'&&i!==step;});
    stepButtons.forEach((button,i)=>{
      if(i===step)button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    });
    back.hidden=layout!=='steps'||step===0;
    next.hidden=layout!=='steps'||step===2;
    startBtn.hidden=layout==='steps'&&step!==2;
    if(focus&&layout==='steps'){
      fieldsets[step].tabIndex=-1;
      fieldsets[step].focus();
      form.scrollTop=0;
    }
  }

  function arrangeCompactGroups(classic){
    if(classic){
      roles.className='cards';
      roles.replaceChildren(...roleCards);
      options.replaceChildren(...optionNodes);
      specialNodes.forEach(node=>{node.hidden=false;});
      gameGrid.replaceChildren(...gameNodes);
      advanced.remove();preferences.remove();difficulty.remove();seasonalBrowser.remove();
    }else{
      roles.className='menuRoleFamilies';
      roles.replaceChildren(groupNav,...groups.map(group=>group.detail));
      groups.forEach(group=>{
        group.cards.replaceChildren(...group.ids.map(id=>roleCards.find(card=>card.querySelector('input').value===id)));
        group.detail.open=group.ids.includes(chosenRole());
      });
      roles.after(familyNote,selected);
      const firstHeading=optionNodes.findIndex(node=>node.classList.contains('optionHead'));
      options.replaceChildren(...optionNodes.slice(0,firstHeading));
      options.before(seasonalBrowser);
      groupAdvancedOptions();
    }
  }

  function applyLayout(value,persist=false){
    layout=typeof normaliseMenuLayout==='function'?normaliseMenuLayout(value):(Object.hasOwn(layoutDefs,value)?value:'lobby');
    if(persist)saveLayout(layout);
    const def=layoutDefs[layout];
    const hudMode=def.shell==='hud';
    const classic=layout==='classic';

    picker.value=layout;
    form.dataset.menu=layout;
    form.dataset.shell=def.shell;
    description.textContent=def.description;
    quickSwitchButtons.forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.layout===layout)));
    hudLayoutLabel.textContent='Layout: '+def.short;
    hudLayoutPopover.querySelectorAll('.hudLayoutOption').forEach(opt=>opt.setAttribute('aria-pressed',String(opt.dataset.layout===layout)));
    setLayoutPopover(false);

    // Clear drawer/tab staging cleanly before reshuffling controls
    activeDrawer=null;
    hudDrawer.hidden=true;
    hudShell.classList.remove('drawerOpen');
    dockButtonsList.forEach(({btn})=>btn.setAttribute('aria-pressed','false'));

    intro.textContent=classic?originalIntro:'Choose your role, involvement and celebration. The detailed settings are optional.';
    groupNav.hidden=layout!=='dashboard';
    familyNote.hidden=selected.hidden=classic;
    stepNav.hidden=layout!=='steps';
    fieldsets.forEach(fs=>{fs.hidden=false;});

    peekBtn.querySelector('.hudBtnTitle').textContent=hudMode?'Peek':'Peek at church';
    startBtn.querySelector('.hudBtnTitle').textContent=hudMode?'Start Mass':'Start';

    arrangeCompactGroups(classic);

    if(hudMode){
      hudShell.hidden=false;
      sheetChurchBar.hidden=true;
      body.hidden=true;
      toolbar.hidden=true;
      heroActions.hidden=true;
      actions.hidden=true;
      intro.hidden=true;
      document.getElementById('setupTitle').hidden=true;

      hudPeekSlot.append(peekBtn);
      hudBackSlot.append(cancelBtn);
      hudStartSlot.append(startBtn);
      if(churchPickerGroup)churchHomeSlot.append(churchPickerGroup);
      hudStaging.append(fieldsets[0],fieldsets[1],fieldsets[2],fieldsets[3],advanced,preferences,notesEl,scoresEl);

      quickPanel.hidden=layout!=='quick';
      hudStage.hidden=hudBottomDock.hidden=layout==='quick';
      if(layout==='quick'){
        quickFoot.replaceChildren(practiceBtn,quickPath,trailerBtn);
        quickStartSlot.append(startBtn);
        showQuickPage('home');
      }else if(layout==='showcase'){
        hudPracticeMount.replaceChildren();
        hudTrailerMount.replaceChildren();
        showPracticeDockSlot.append(practiceBtn);
        showTrailerDockSlot.append(trailerBtn);
        hudDockBtns.replaceChildren(showPathDock.btn,showPracticeDockSlot,showBrevDock.btn,showTrailerDockSlot,showSettingsDock.btn);
      }else if(layout==='arcade'){
        hudPracticeMount.append(practiceBtn);
        hudTrailerMount.append(trailerBtn);
        hudDockBtns.replaceChildren();
        selectArcadeTab('home');
      }else{
        hudPracticeMount.append(practiceBtn);
        hudTrailerMount.append(trailerBtn);
        hudDockBtns.replaceChildren(...dockButtonsList.map(d=>d.btn));
      }
      startBtn.hidden=false;
    }else{
      hudShell.hidden=true;
      sheetChurchBar.hidden=!churchPickerGroup;
      if(churchPickerGroup)sheetChurchHost.append(churchPickerGroup);
      body.hidden=false;
      toolbar.hidden=false;
      heroActions.hidden=false;
      actions.hidden=false;
      intro.hidden=false;
      document.getElementById('setupTitle').hidden=false;

      heroAnchor.after(heroActions);
      heroActions.replaceChildren(practiceBtn,trailerBtn,peekBtn);
      notesAnchor.after(notesEl);
      actions.replaceChildren(back,next,cancelBtn,startBtn);
      scoresAnchor.after(scoresEl);

      if(classic){
        gameAnchor.after(gameOptions);
        body.after(...fieldsets);
      }else{
        body.append(...fieldsets.slice(0,3));
        celebration.append(advanced,preferences);
        advanced.open=false;
        preferences.open=false;
        difficulty.open=false;
        gameOptions.remove();
      }
    }

    activeFamily=Math.max(0,groups.findIndex(group=>group.ids.includes(chosenRole())));
    refreshSelection();
    if(!classic)refreshCelebration();
    showStep(step);
    syncHud();
  }

  picker.addEventListener('change',event=>{
    event.stopPropagation();
    applyLayout(picker.value,true);
  });
  form.addEventListener('change',event=>{
    if(event.target.name==='role'||event.target.name==='level')refreshSelection();
    if(layout!=='classic')refreshCelebration();
    refreshHudData();
  });
  form.addEventListener('input',refreshHudData);
  window.addEventListener('mass-trailer-shot',event=>{
    if(event.detail?.title){
      lastAttractTitle=event.detail.title;
      hudSceneLabel.textContent='Live: '+lastAttractTitle;
      hudSceneNext.hidden=false;
      hudSceneDot.style.background='#66d48d';
    }
  });

  // Escape closes HUD popover/drawer before leaving setup, and handles arcade tabs cleanly.
  // On window, to run before the game's own Escape, which closes the setup and resumes the game.
  window.addEventListener('keydown',event=>{
    if(setupModal.hidden||!isHud(layout)||event.key!=='Escape')return;
    // Anything open above the setup takes Escape first.
    if(document.body.classList.contains('setupPeek')||document.querySelector('.modal:not(#gameSetup):not([hidden]),dialog[open]'))return;
    if(!hudLayoutPopover.hidden){
      event.preventDefault();event.stopImmediatePropagation();
      setLayoutPopover(false);
      hudLayoutToggle.focus({preventScroll:true});
      return;
    }
    if(layout==='arcade'&&arcadeTab!=='home'){
      event.preventDefault();event.stopImmediatePropagation();
      selectArcadeTab('home');
      return;
    }
    if(!hudDrawer.hidden){
      event.preventDefault();event.stopImmediatePropagation();
      closeDrawer();
      return;
    }
    if(layout==='quick'&&quickHome.hidden){
      event.preventDefault();event.stopImmediatePropagation();
      showQuickPage('home',true);
    }
  },true);

  // Enter on an early wizard page advances rather than silently starting a game.
  form.addEventListener('submit',event=>{
    if(layout==='steps'&&step<2){
      event.preventDefault();event.stopImmediatePropagation();
      showStep(step+1,true);
    }
  },true);

  new MutationObserver(()=>{followSetupVisibility();syncHud();}).observe(setupModal,{attributes:true,attributeFilter:['hidden']});
  window.addEventListener('realParishChange',()=>refreshHudData());
  window.addEventListener('practiceRecordsChanged',()=>{refreshPracticeHub();refreshHudData();});

  const requestedMenu=new URLSearchParams(location.search).get('menu');
  applyLayout(requestedMenu||loadSavedLayout()||'lobby',false);

  return {
    syncHud,
    ownSetup:()=>ownSetup,
    applyLayout:(id,persist=true)=>applyLayout(id,persist),
    openDrawer,
    closeDrawer,
    selectTab:selectArcadeTab,
    showCelebration:()=>{
      if(layout==='steps'){showStep(2);return;}
      if(isHud(layout)){
        if(layout==='arcade')selectArcadeTab('home');
        else closeDrawer();
        if(layout==='quick')showQuickPage('choose');
        refreshHudData();
        chipCeleb.btn.classList.remove('hudPulse');
        void chipCeleb.btn.offsetWidth;
        chipCeleb.btn.classList.add('hudPulse');
      }
    },
    refresh:id=>{
      if(layout!=='classic')refreshCelebration(id);
      else if(GAME_PRESETS[id])contextPreset=id;
      refreshHudData();
    }
  };
})();