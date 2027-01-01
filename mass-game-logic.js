'use strict';
// Pure game rules for the Holy Mass simulator. No DOM access: tested in Node.

const GAME_LEVELS={
  watch:{id:'watch',name:'Watch',blurb:'No questions: watch the whole Mass from your role while every duty is done for you. You can switch questions back on at any time.',options:1,timer:0,attempts:1,watch:true},
  guided:{id:'guided',name:'Guided',blurb:'The next duty is highlighted. Click "Do it" and you are moved along.',options:1,timer:0,attempts:1},
  choice:{id:'choice',name:'Choice',blurb:'Pick the right action, words or place from a few options.',options:4,timer:0,attempts:2},
  timed:{id:'timed',name:'Timed',blurb:'As Choice, but each decision has a countdown.',options:4,timer:12,attempts:2},
  expert:{id:'expert',name:'Expert',blurb:'No hints. Click where to go, find the words in your book, choose from every action.',options:0,timer:0,attempts:2}
};
// Watch behaves like Guided whenever questions are switched back on.
const isGuided=level=>level==='guided'||level==='watch';
function defaultGameLevel({compact=false}={}){
  return compact?'guided':'choice';
}

const GAME_ROLES={
  P:{name:'Priest',actor:'P',sayRole:'P',start:'sacristy',book:'Roman Missal',nudges:true},
  D:{name:'Deacon',actor:'D',sayRole:'D',start:'sacristy',book:'Book of the Gospels',nudges:true},
  S:{name:'Altar server (book, bell and vessels)',actor:'S',start:'sacristy'},
  X:{name:'Cross-bearer',actor:'X',start:'sacristy'},
  C1:{name:'Candle-bearer',actor:'C1',start:'sacristy'},
  T:{name:'Thurifer',actor:'T',start:'sacristy'},
  MB:{name:'Mitre-bearer',actor:'MB',start:'sacristy'},
  CB:{name:'Crozier-bearer',actor:'CB',start:'sacristy'},
  L:{name:'Lector',actor:'L',sayRole:'L',start:'sacristy',book:'Lectionary'},
  L2:{name:'Second reader',actor:'L2',sayRole:'L2',start:'pew',book:'Lectionary'},
  U:{name:'Collection usher',actor:'U',start:'pew'},
  E:{name:'Extraordinary minister of Holy Communion',actor:'E',sayRole:'E',start:'pew',book:'Communion ministry card'},
  MC:{name:'Master of Ceremonies',actor:null,start:'sacristy',director:true,nudges:true},
  SAC:{name:'Sacristan',actor:null,start:'sacristy'},
  PEW:{name:'Member of the congregation',actor:null,sayRole:'ppl',start:'outside',book:'Pew missal'},
  AV:{name:'Screen operator',actor:null,start:'desk'}
};

const GAME_DEFAULT_OPTIONS={
  deacon:true,lector:true,serverCount:5,incense:true,bothKinds:false,
  gloria:true,creed:true,secondReading:true,introductory:'A',music:'sung',
  solemnBlessing:false,giftsProcession:true,eucharisticPrayer:'II',
  bells:{start:true,epiclesis:true,elevation:true},
  readerCount:1,lectorProcession:false,collection:true,emhc:false,reservedCommunion:true,deaconCommunion:true,openChurch:true,
  crucifix:'wall',crossStand:'right',projector:false,bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,palmSunday:false,holyThursday:false,goodFriday:false,baptism:false,funeral:false,
  lapses:true,detail:'key',symbols:true,seed:1,
  rite:'mass',minister:'lay'
};

// Plan coordinates beyond the 1000x830 church: the sacristy annex lies past the right wall.
const SACRISTY=[1110,150];
const OUTSIDE=[500,960];
const MC_HOME=[578,46];
const MC_START=[535,795];
const SACRISTAN_SEAT=[905,745];
const AV_DESK=[860,792];
const PEW_ZONE=[[150,350,450,715],[550,350,850,715]];

const GAME_PLACES=[
  {id:'avDesk',name:"the screen operator's desk at the back",at:AV_DESK,r:30},
  {id:'sacristy',name:'the sacristy',at:SACRISTY,r:115},
  {id:'outside',name:'outside the church doors',at:OUTSIDE,r:60},
  {id:'stoup',name:'the holy-water stoup by the door',at:[440,866],r:28},
  {id:'giftTable',name:'the gift table at the back',at:[621,770],r:35},
  {id:'font',name:'the baptismal font by the door',at:[330,792],r:32},
  {id:'procession',name:'the back of the church (procession line)',at:[500,770],r:55},
  {id:'chair',name:"the celebrant's chair",at:[500,58],r:22},
  {id:'deaconChair',name:"the Deacon's seat",at:[450,62],r:18},
  {id:'bookStand',name:'beside the chair, holding the Missal',at:[542,82],r:16},
  {id:'serverBench',name:"the altar servers' bench",at:[720,58],r:95},
  {id:'altarP',name:"the Priest's place at the altar",at:[500,122],r:22},
  {id:'altarD',name:"the Deacon's place at the altar",at:[452,122],r:26},
  {id:'altarFront',name:'in front of the altar, to reverence it',at:[500,258],r:45},
  {id:'altarRight',name:'the right-hand side of the altar',at:[618,116],r:30},
  {id:'altarLeft',name:'the left-hand side of the altar',at:[392,150],r:30},
  {id:'crossStand',name:'the stand for the processional cross',at:[670,142],r:14},
  {id:'altar',name:'the altar',at:[500,170],r:60},
  {id:'credence',name:'the credence table',at:[858,125],r:55},
  {id:'washStand',name:'the washing stand beside the altar',at:[640,150],r:28},
  {id:'ambo',name:'the ambo',at:[200,222],r:65},
  {id:'tabernacle',name:'the tabernacle',at:[137,85],r:45},
  {id:'communion',name:'the Communion station at the sanctuary step',at:[500,292],r:28},
  {id:'sanctuaryStep',name:'the sanctuary step',at:[660,245],r:40},
  {id:'readerSeat',name:"the readers' places with the congregation",at:HOME.L,r:70},
  {id:'usherSeat',name:"the usher's place in the congregation",at:HOME.U,r:25},
  {id:'emhcSeat',name:"the EMHC's place in the congregation",at:HOME.E,r:25},
  {id:'aisle',name:'the central aisle',at:[500,520],r:45},
  {id:'door',name:'the church door',at:[500,860],r:40},
  {id:'sacristyDoor',name:'the outside door of the sacristy',at:[1250,150],r:30},
  {id:'mainDoors',name:'the main doors, from the inside',at:[500,805],r:30},
  {id:'sanctuaryDoor',name:'inside the church by the sacristy door',at:[948,222],r:40},
  {id:'coffinPlace',name:'the place for the coffin at the head of the aisle',at:[500,372],r:42},
  {id:'corpusStation1',name:'the first outdoor station',at:[650,1080],r:48},
  {id:'corpusStation2',name:'the second outdoor station',at:[500,1270],r:48},
  {id:'corpusStation3',name:'the third outdoor station',at:[350,1080],r:48}
];

function hashString(text){
  let h=2166136261;
  for(const c of String(text)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}
  return h>>>0;
}
function seededRandom(seed){
  let a=hashString(seed)||1;
  return ()=>{
    a|=0;a=a+0x6D2B79F5|0;
    let t=Math.imul(a^a>>>15,1|a);
    t=t+Math.imul(t^t>>>7,61|t)^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}
function shuffled(list,random){
  const copy=[...list];
  for(let i=copy.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}
  return copy;
}
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

function serverTeam(count){
  return [[],['S'],['S','X'],['S','C1','C2'],['S','X','C1','C2'],['S','X','C1','C2','T']][count]||[];
}

// Makes the celebration consistent with the chosen role (the role must exist in it).
function normaliseGameOptions(role,raw={}){
  const o={...GAME_DEFAULT_OPTIONS,...raw,bells:{...GAME_DEFAULT_OPTIONS.bells,...(raw.bells||{})}};
  const notes=[];
  if(!GAME_ROLES[role])throw new RangeError('Unknown role '+role);
  if(o.rite==='exposition')return normaliseExposition(role,o,notes);
  if(o.rite==='baptism')return normaliseBaptismRite(role,o,notes);
  if(o.rite==='funeral')return normaliseFuneralRite(role,o,notes);
  if(o.rite==='corpus')return normaliseCorpusRite(role,o,notes);
  o.rite='mass';
  o.serverCount=Math.max(0,Math.min(5,Number(o.serverCount)||0));
  if(role==='D'&&!o.deacon){o.deacon=true;notes.push('A Deacon was added because you are playing the Deacon.');}
  if(role==='L'&&!o.lector){o.lector=true;notes.push('A lay lector was added because you are playing the lector.');}
  if(role==='L2'){o.lector=true;o.readerCount=2;notes.push('Two readers are selected for the second-reader role.');}
  if(role==='U')o.collection=true;
  if(role==='AV'&&!o.projector){o.projector=true;notes.push('A projector and screen were added because you are the screen operator.');}
  o.projector=!!o.projector;
  if(role==='E'){o.emhc=true;notes.push('An authorised EMHC assists when genuinely needed; this is not assumed at every Mass.');}
  o.readerCount=Number(o.readerCount)===2?2:1;
  if(role==='L2'&&!o.secondReading){o.secondReading=true;notes.push('Second Reading enabled for the second reader.');}
  const minimum={S:1,X:2,C1:3,T:5}[role];
  if(minimum&&o.serverCount<minimum){o.serverCount=minimum;notes.push('Altar server count raised to '+minimum+' so that your role exists.');}
  if(role==='X'&&o.serverCount===3){o.serverCount=4;notes.push('Altar server count raised to 4: with three altar servers there is no cross-bearer.');}
  if(role==='T'&&!o.incense){o.incense=true;notes.push('Incense switched on because you are the thurifer.');}
  if(o.incense&&o.serverCount===0){o.incense=false;notes.push('Incense needs at least one altar server here, so it was switched off.');}
  o.nativity=!!o.nativity;
  o.confirmation=!!o.confirmation;
  o.candlemas=!!o.candlemas;
  if(o.candlemas&&(o.nativity||o.holyThursday)){o.candlemas=false;notes.push('Christmas, Candlemas and Holy Thursday are different days, so Candlemas was switched off.');}
  if(o.candlemas&&(role==='MB'||role==='CB')){o.candlemas=false;notes.push('Candlemas is modelled with the parish Priest presiding, so it was switched off for the Bishop\u2019s bearers.');}
  if(o.candlemas){
    // The Presentation of the Lord, the Solemn Entrance (Roman Missal, 2 February, nn. 2-7, 13-15).
    if(o.confirmation){o.confirmation=false;notes.push('Confirmation is not combined with the blessing of candles in this simulator, so it was switched off.');}
    if(o.bishop){o.bishop=false;notes.push('Candlemas is modelled with the parish Priest presiding, so the Bishop was switched off.');}
    if(!o.gloria){o.gloria=true;notes.push('The Gloria is sung as soon as the procession reaches the altar (Roman Missal, Presentation of the Lord, n. 7).');}
    if(o.introductory!=='A'){o.introductory='A';notes.push('The blessing of candles and the procession replace the Penitential Act (Roman Missal, Presentation of the Lord, n. 7).');}
    if(o.eucharisticPrayer==='IV'){o.eucharisticPrayer='III';notes.push('Eucharistic Prayer IV has its own Preface, so Eucharistic Prayer III is used with the Preface of the Presentation (GIRM 365d).');}
  }
  o.ashWednesday=!!o.ashWednesday;
  if(o.ashWednesday&&(o.nativity||o.candlemas||o.holyThursday)){o.ashWednesday=false;notes.push('Ash Wednesday is a different day from Christmas, Candlemas and Holy Thursday, so it was switched off.');}
  if(o.ashWednesday&&(role==='MB'||role==='CB')){o.ashWednesday=false;notes.push('Ash Wednesday is modelled with the parish Priest presiding, so it was switched off for the Bishop\u2019s bearers.');}
  if(o.ashWednesday){
    // Ash Wednesday: the ashes are blessed and given after the Homily (Roman Missal, Ash Wednesday).
    if(o.confirmation){o.confirmation=false;notes.push('Confirmation is not celebrated as a ritual Mass on Ash Wednesday (GIRM 372), so it was switched off.');}
    if(o.bishop){o.bishop=false;notes.push('Ash Wednesday is modelled with the parish Priest presiding, so the Bishop was switched off.');}
    if(o.gloria){o.gloria=false;notes.push('The Gloria is not sung in Lent (GIRM 53).');}
    if(o.creed){o.creed=false;notes.push('The Creed is not said on a Lenten weekday (GIRM 68).');}
    if(o.introductory!=='A'){o.introductory='A';notes.push('The Penitential Act is omitted: the giving of ashes takes its place (Roman Missal, Ash Wednesday).');}
    if(o.eucharisticPrayer==='IV'){o.eucharisticPrayer='III';notes.push('Eucharistic Prayer IV has its own Preface, so Eucharistic Prayer III is used with a Preface of Lent (GIRM 365d).');}
  }
  o.palmSunday=!!o.palmSunday;
  if(o.palmSunday&&(o.nativity||o.candlemas||o.ashWednesday||o.holyThursday)){o.palmSunday=false;notes.push('Palm Sunday is a different day from Christmas, Candlemas, Ash Wednesday and Holy Thursday, so it was switched off.');}
  if(o.palmSunday&&(role==='MB'||role==='CB')){o.palmSunday=false;notes.push('Palm Sunday is modelled with the parish Priest presiding, so it was switched off for the Bishop\u2019s bearers.');}
  if(o.palmSunday){
    // Palm Sunday: the blessing of palms, the procession, and the Passion (Roman Missal, Palm Sunday).
    if(o.confirmation){o.confirmation=false;notes.push('Confirmation is not celebrated as a ritual Mass on Palm Sunday (GIRM 372), so it was switched off.');}
    if(o.bishop){o.bishop=false;notes.push('Palm Sunday is modelled with the parish Priest presiding, so the Bishop was switched off.');}
    if(o.gloria){o.gloria=false;notes.push('The Gloria is not sung in Lent (GIRM 53).');}
    if(!o.creed){o.creed=true;notes.push('The Creed is said on Sundays in Lent (GIRM 68).');}
    if(o.introductory!=='A'){o.introductory='A';notes.push('The blessing of palms and the procession replace the Penitential Act (Roman Missal, Palm Sunday, n. 17).');}
    if(o.eucharisticPrayer==='IV'){o.eucharisticPrayer='III';notes.push('Eucharistic Prayer IV has its own Preface, so Eucharistic Prayer III is used with the Preface of Palm Sunday (GIRM 365d).');}
  }
  o.holyThursday=!!o.holyThursday;
  if(o.holyThursday&&(o.nativity||o.candlemas||o.ashWednesday||o.palmSunday)){o.holyThursday=false;notes.push('Holy Thursday is a different day from Christmas, Candlemas, Ash Wednesday and Palm Sunday, so it was switched off.');}
  if(o.holyThursday&&(role==='MB'||role==='CB')){o.holyThursday=false;notes.push('Holy Thursday is modelled with the parish Priest presiding, so it was switched off for the Bishop\u2019s bearers.');}
  if(o.holyThursday){
    // Holy Thursday: Evening Mass of the Lord's Supper (Roman Missal).
    if(o.confirmation){o.confirmation=false;notes.push('Confirmation is not celebrated as a ritual Mass on Holy Thursday (GIRM 372), so it was switched off.');}
    if(o.bishop){o.bishop=false;notes.push('Holy Thursday is modelled with the parish Priest presiding, so the Bishop was switched off.');}
    if(!o.gloria){o.gloria=true;notes.push('The Gloria is sung solemnly with bells on Holy Thursday (Roman Missal, Holy Thursday, n. 7).');}
    if(o.creed){o.creed=false;notes.push('The Creed is not said on Holy Thursday (Roman Missal, Holy Thursday, n. 13).');}
    if(o.reservedCommunion){o.reservedCommunion=false;notes.push('The tabernacle is empty, so no hosts are fetched from it: all are consecrated at this Mass, for today and for Good Friday (Roman Missal, Holy Thursday, n. 2).');}
    if(o.eucharisticPrayer!=='I'){o.eucharisticPrayer='I';notes.push('Eucharistic Prayer I (the Roman Canon) is used on Holy Thursday with its proper formulas (Roman Missal, Holy Thursday, nn. 33–35).');}
    if(o.bells.epiclesis||o.bells.elevation){
      o.bells={...o.bells,epiclesis:false,elevation:false};
      notes.push('After the Gloria, bells remain silent until the Easter Vigil, so consecration bells were switched off.');
    }
  }
  o.goodFriday=!!o.goodFriday;
  if(o.goodFriday&&(o.nativity||o.candlemas||o.ashWednesday||o.palmSunday||o.holyThursday)){o.goodFriday=false;notes.push('Good Friday is a different day from Christmas, Candlemas, Ash Wednesday, Palm Sunday and Holy Thursday, so it was switched off.');}
  if(o.goodFriday&&(role==='MB'||role==='CB')){o.goodFriday=false;notes.push('Good Friday is modelled with the parish Priest presiding, so it was switched off for the Bishop\u2019s bearers.');}
  if(o.goodFriday&&role==='U'){o.goodFriday=false;notes.push('No collection is taken up on Good Friday, so Good Friday was switched off for the collection usher (Roman Missal, Good Friday, nn. 22\u201323).');}
  if(o.goodFriday&&role==='T'){o.goodFriday=false;notes.push('No incense is used on Good Friday, so Good Friday was switched off for the thurifer.');}
  if(o.goodFriday){
    // Good Friday: Celebration of the Passion of the Lord (Roman Missal).
    if(o.confirmation){o.confirmation=false;notes.push('Confirmation is not celebrated as a ritual Mass on Good Friday (GIRM 372), so it was switched off.');}
    if(o.bishop){o.bishop=false;notes.push('Good Friday is modelled with the parish Priest presiding, so the Bishop was switched off.');}
    if(o.gloria){o.gloria=false;notes.push('The Gloria is omitted in the Passion of the Lord (strict liturgical silence).');}
    if(o.creed){o.creed=false;notes.push('The Creed is not said on Good Friday.');}
    if(o.incense){o.incense=false;notes.push('No incense is used on Good Friday, and the Passion is read without candles or incense, so it was switched off.');}
    if(o.giftsProcession){o.giftsProcession=false;notes.push('There is no presentation of the gifts on Good Friday.');}
    if(o.collection){o.collection=false;notes.push('No collection is taken up during the Celebration of the Passion: Communion follows at once when the Blessed Sacrament is brought to the altar (Roman Missal, Good Friday, nn. 22\u201323).');}
    if(o.bothKinds){o.bothKinds=false;notes.push('Communion is from the reserved Sacrament consecrated on Holy Thursday.');}
    if(o.reservedCommunion){o.reservedCommunion=false;notes.push('The tabernacle is empty: the Blessed Sacrament is brought from the place of repose (Roman Missal, Good Friday, n. 22).');}
    if(o.bells.start||o.bells.epiclesis||o.bells.elevation){
      o.bells={start:false,epiclesis:false,elevation:false};
      notes.push('All bells remain strictly silent on Good Friday.');
    }
  }
  if(o.nativity){
    // Christmas is a solemnity: Gloria and Creed (GIRM 53, 68), a Nativity Preface, and no ritual Mass (GIRM 372).
    if(o.confirmation){o.confirmation=false;notes.push('Confirmation is not celebrated as a ritual Mass on a solemnity such as Christmas (GIRM 372), so it was switched off.');}
    if(!o.gloria){o.gloria=true;notes.push('The Gloria is sung at Christmas (GIRM 53).');}
    if(!o.creed){o.creed=true;notes.push('The Creed is said at Christmas, and all genuflect at the Incarnation (GIRM 68, 137).');}
    if(o.eucharisticPrayer==='IV'){o.eucharisticPrayer='I';notes.push('Eucharistic Prayer IV has its own Preface, so the Roman Canon is used with the Preface of the Nativity (GIRM 365d).');}
  }
  if(o.confirmation){
    // Confirmation within Mass: the Bishop confers it; the Creed is omitted and its own blessing is given.
    if(!o.bishop){o.bishop=true;notes.push('The Bishop presides, because he confers Confirmation.');}
    if(o.creed){o.creed=false;notes.push('The Creed is omitted: the candidates have already professed the faith (Ordo Confirmationis 31).');}
    o.solemnBlessing=true;
  }
  o.bishop=!!o.bishop;
  if((role==='MB'||role==='CB')&&!o.bishop){o.bishop=true;notes.push('The Bishop presides, because you are one of his bearers.');}
  o.baptism=!!o.baptism;
  if(o.baptism){
    // Baptism of children within Mass (Ordo Baptismi Parvulorum 29), modelled at a parish Mass.
    const clash=o.nativity?'Christmas':o.candlemas?'the Presentation of the Lord':o.ashWednesday?'Ash Wednesday':o.confirmation?'Confirmation':o.holyThursday?'Holy Thursday':o.goodFriday?'Good Friday':o.bishop?'the Bishop presiding':'';
    if(clash){o.baptism=false;notes.push('Baptism within Mass is not combined with '+clash+' in this simulator, so it was switched off.');}
  }
  if(o.baptism){
    if(o.creed){o.creed=false;notes.push('The Creed is omitted: the profession of faith is made at the font (Ordo Baptismi Parvulorum 29).');}
    if(o.introductory!=='A'){o.introductory='A';notes.push('The reception of the children at the door replaces the greeting and the Penitential Act (Ordo Baptismi Parvulorum 29).');}
    o.solemnBlessing=true;
  }
  o.funeral=!!o.funeral;
  if(o.funeral){
    // The Funeral Mass (GIRM 380-385; Order of Christian Funerals 154-176), modelled at a parish Mass.
    const clash=o.nativity?'Christmas':o.candlemas?'the Presentation of the Lord':o.ashWednesday?'Ash Wednesday':o.confirmation?'Confirmation':o.baptism?'Baptism':o.palmSunday?'Palm Sunday':o.holyThursday?'Holy Thursday':o.goodFriday?'Good Friday':o.bishop?'the Bishop presiding':'';
    if(clash){o.funeral=false;notes.push('A Funeral Mass is not combined with '+clash+' in this simulator (GIRM 380), so it was switched off.');}
    else if(role==='MB'||role==='CB'){o.funeral=false;notes.push('The Funeral Mass is modelled with the parish Priest presiding, so it was switched off for the Bishop\u2019s bearers.');}
  }
  if(o.funeral){
    if(o.gloria){o.gloria=false;notes.push('The Gloria is not sung at a Funeral Mass on a weekday, because it is sung or said only on Sundays outside Advent and Lent, on solemnities and feasts, and at celebrations of a more solemn character (GIRM 53).');}
    if(o.creed){o.creed=false;notes.push('The Creed is not said at a Funeral Mass on a weekday, because it is sung or said only on Sundays and solemnities, and at celebrations of a more solemn character (GIRM 68).');}
    if(o.introductory!=='A'){o.introductory='A';notes.push('The reception of the body at the door replaces the greeting and the Penitential Act (Order of Christian Funerals 159).');}
    if(o.solemnBlessing){o.solemnBlessing=false;notes.push('The final commendation takes the place of the blessing and dismissal (Order of Christian Funerals 170).');}
  }
  if(o.bishop){
    if(!o.deacon){o.deacon=true;notes.push('A Deacon assists the Bishop (Pontificales ritus 6).');}
    if(!o.lector){o.lector=true;notes.push('A lay reader proclaims the readings while the Bishop presides from the cathedra.');}
    if(o.serverCount<1){o.serverCount=1;notes.push('An altar server holds the book before the Bishop (Pontificales ritus 2).');}
  }
  if(o.bothKinds&&!o.deacon){o.bothKinds=false;notes.push('Communion under both kinds needs the Deacon in this simulator, so it was switched off.');}
  if(o.serverCount===0&&(o.bells.epiclesis||o.bells.elevation)){
    o.bells={...o.bells,epiclesis:false,elevation:false};
    notes.push('No altar servers: the altar bell is not rung.');
  }
  if(!['A','C','sprinkling'].includes(o.introductory))o.introductory='A';
  if(!['key','all'].includes(o.detail))o.detail='key';
  if(!GAME_LEVELS[o.level])o.level='choice';
  if(typeof CRUCIFIX_PLACES!=='undefined'&&!CRUCIFIX_PLACES[o.crucifix])o.crucifix='wall';
  if(typeof CROSS_STANDS!=='undefined'&&!CROSS_STANDS[o.crossStand])o.crossStand='right';
  return {options:o,notes};
}

// Exposition (mass-rite-exposition.js): a Priest or Deacon gives Benediction; a lay minister exposes and
// reposes only (HCWEOM 91; CIC 943). Up to two servers: a server, and a thurifer when incense is used.
const EXPOSITION_ROLES={lay:['E','S','T','PEW'],priest:['P','S','T','PEW'],deacon:['D','S','T','PEW']};
function normaliseExposition(role,o,notes){
  o.minister=EXPOSITION_ROLES[o.minister]?o.minister:'lay';
  if(!EXPOSITION_ROLES[o.minister].includes(role)){
    const names=EXPOSITION_ROLES[o.minister].map(r=>GAME_ROLES[r].name).join(', ');
    throw new RangeError('The '+GAME_ROLES[role].name+' has no part in this celebration. Choose one of: '+names+'.');
  }
  o.serverCount=Math.max(0,Math.min(2,Number(o.serverCount)||0));
  if(role==='S'&&o.serverCount<1){o.serverCount=1;notes.push('An altar server was added because you are playing the altar server.');}
  if(role==='T'){
    if(o.serverCount<2){o.serverCount=2;notes.push('Two altar servers are needed so that there is a thurifer.');}
    if(!o.incense){o.incense=true;notes.push('Incense switched on because you are the thurifer.');}
  }
  if(o.incense&&o.serverCount<2){o.incense=false;notes.push('Incense needs a thurifer (two altar servers) here, so it was switched off.');}
  Object.assign(o,{deacon:o.minister==='deacon',bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,palmSunday:false,holyThursday:false,goodFriday:false,baptism:false,funeral:false,lector:false,bothKinds:false,collection:false,projector:false,emhc:o.minister==='lay',readerCount:1,lectorProcession:false,
    music:'sung',bells:{start:false,epiclesis:false,elevation:false}});
  if(role==='E')notes.push('Only an instituted acolyte or an authorised extraordinary minister may expose the Blessed Sacrament, when no Priest or Deacon is available; they do not give the blessing.');
  if(!['key','all'].includes(o.detail))o.detail='key';
  if(!GAME_LEVELS[o.level])o.level='choice';
  if(typeof CRUCIFIX_PLACES!=='undefined'&&!CRUCIFIX_PLACES[o.crucifix])o.crucifix='wall';
  if(typeof CROSS_STANDS!=='undefined'&&!CROSS_STANDS[o.crossStand])o.crossStand='right';
  return {options:o,notes};
}
// Baptism of children outside Mass (mass-rite-baptism.js): a Priest or Deacon baptizes (CIC 861), with
// at most one server; the family (parent and godparent) is not a playable role.
const BAPTISM_ROLES={priest:['P','S','PEW'],deacon:['D','S','PEW']};
function normaliseBaptismRite(role,o,notes){
  o.minister=BAPTISM_ROLES[o.minister]?o.minister:'priest';
  if(!BAPTISM_ROLES[o.minister].includes(role)){
    const names=BAPTISM_ROLES[o.minister].map(r=>GAME_ROLES[r].name).join(', ');
    throw new RangeError('The '+GAME_ROLES[role].name+' has no part in this celebration. Choose one of: '+names+'.');
  }
  o.serverCount=Math.max(0,Math.min(1,Number(o.serverCount)||0));
  if(role==='S'&&o.serverCount<1){o.serverCount=1;notes.push('An altar server was added because you are playing the altar server.');}
  Object.assign(o,{deacon:o.minister==='deacon',incense:false,bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,baptism:true,funeral:false,lector:false,bothKinds:false,collection:false,projector:false,emhc:false,readerCount:1,lectorProcession:false,
    music:o.music==='said'?'said':'sung',bells:{start:false,epiclesis:false,elevation:false}});
  if(!['key','all'].includes(o.detail))o.detail='key';
  if(!GAME_LEVELS[o.level])o.level='choice';
  if(typeof CRUCIFIX_PLACES!=='undefined'&&!CRUCIFIX_PLACES[o.crucifix])o.crucifix='wall';
  if(typeof CROSS_STANDS!=='undefined'&&!CROSS_STANDS[o.crossStand])o.crossStand='right';
  return {options:o,notes};
}
// The funeral liturgy outside Mass (mass-rite-funeral.js): a Priest presides, or a Deacon when no Priest
// is available (OCF 14). Up to two servers: a server with the holy water, and a thurifer when incense is used.
const FUNERAL_ROLES={priest:['P','S','T','PEW'],deacon:['D','S','T','PEW']};
function normaliseFuneralRite(role,o,notes){
  o.minister=FUNERAL_ROLES[o.minister]?o.minister:'priest';
  if(!FUNERAL_ROLES[o.minister].includes(role)){
    const names=FUNERAL_ROLES[o.minister].map(r=>GAME_ROLES[r].name).join(', ');
    throw new RangeError('The '+GAME_ROLES[role].name+' has no part in this celebration. Choose one of: '+names+'.');
  }
  o.serverCount=Math.max(0,Math.min(2,Number(o.serverCount)||0));
  if(role==='S'&&o.serverCount<1){o.serverCount=1;notes.push('An altar server was added because you are playing the altar server.');}
  if(role==='T'&&o.serverCount<2){o.serverCount=2;notes.push('Two altar servers are needed so that there is a thurifer.');}
  Object.assign(o,{deacon:o.minister==='deacon',incense:o.serverCount===2,bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,baptism:false,funeral:true,lector:false,bothKinds:false,collection:false,projector:false,emhc:false,readerCount:1,lectorProcession:false,
    music:o.music==='said'?'said':'sung',bells:{start:false,epiclesis:false,elevation:false}});
  if(!['key','all'].includes(o.detail))o.detail='key';
  if(!GAME_LEVELS[o.level])o.level='choice';
  if(typeof CRUCIFIX_PLACES!=='undefined'&&!CRUCIFIX_PLACES[o.crucifix])o.crucifix='wall';
  if(typeof CROSS_STANDS!=='undefined'&&!CROSS_STANDS[o.crossStand])o.crossStand='right';
  return {options:o,notes};
}
// Corpus Christi: a Priest carries the Sacrament; up to four servers form the procession,
// with a fifth server as thurifer. Canopy, lights and stations follow local custom.
const CORPUS_ROLES={priest:['P','S','X','C1','T','PEW']};
function normaliseCorpusRite(role,o,notes){
  o.minister='priest';
  if(!CORPUS_ROLES.priest.includes(role)){
    throw new RangeError('The '+GAME_ROLES[role].name+' has no part in this celebration. Choose one of: '+CORPUS_ROLES.priest.map(r=>GAME_ROLES[r].name).join(', ')+'.');
  }
  o.serverCount=Math.max(0,Math.min(5,Number(o.serverCount)||0));
  const minimum={S:1,X:2,C1:3,T:5}[role];
  if(minimum&&o.serverCount<minimum){o.serverCount=minimum;notes.push('Altar server count raised to '+minimum+' so that your role exists.');}
  if(role==='T'&&!o.incense){o.incense=true;notes.push('Incense switched on because you are playing the thurifer.');}
  if(o.serverCount<5&&o.incense){o.incense=false;notes.push('Incense needs a fifth altar server for the thurifer here, so it was switched off.');}
  Object.assign(o,{rite:'corpus',deacon:false,incense:o.serverCount===5&&!!o.incense,bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,palmSunday:false,holyThursday:false,goodFriday:false,baptism:false,funeral:false,lector:false,bothKinds:false,collection:false,projector:false,emhc:false,readerCount:1,lectorProcession:false,
    music:'sung',bells:{start:false,epiclesis:false,elevation:false},
    corpusCanopy:o.corpusCanopy!==false,corpusTorches:o.corpusTorches!==false,corpusStations:o.corpusStations!==false});
  if(role==='S'&&o.serverCount<1){o.serverCount=1;notes.push('An altar server was added because you are playing the altar server.');}
  if(o.serverCount<4&&o.corpusCanopy){o.corpusCanopy=false;notes.push('Four altar servers are needed to carry the canopy, so it was switched off.');}
  if(o.serverCount<4&&o.corpusTorches){o.corpusTorches=false;notes.push('Two candle-bearers are needed for the procession lights, so they were switched off.');}
  if(!['key','all'].includes(o.detail))o.detail='key';
  if(!GAME_LEVELS[o.level])o.level='choice';
  if(typeof CRUCIFIX_PLACES!=='undefined'&&!CRUCIFIX_PLACES[o.crucifix])o.crucifix='wall';
  if(typeof CROSS_STANDS!=='undefined'&&!CROSS_STANDS[o.crossStand])o.crossStand='right';
  return {options:o,notes};
}
// The roles that exist in each rite outside Mass, by minister.
const RITE_ROLES={exposition:EXPOSITION_ROLES,baptism:BAPTISM_ROLES,funeral:FUNERAL_ROLES,corpus:CORPUS_ROLES};
const isDevotionRite=options=>!!options&&options.rite!==undefined&&options.rite!=='mass';

function scenarioRequest(options){
  const keys=['deacon','lector','serverCount','incense','bothKinds','gloria','creed','secondReading','introductory','music','solemnBlessing','giftsProcession','eucharisticPrayer','bells','crucifix','crossStand','readerCount','lectorProcession','collection','emhc','reservedCommunion','deaconCommunion','openChurch','projector','rite','minister','bishop','confirmation','nativity','candlemas','ashWednesday','palmSunday','holyThursday','goodFriday','baptism','funeral'];
  return Object.fromEntries(keys.map(k=>[k,k==='bells'?{...options.bells}:options[k]]));
}

// Celebration presets for the setup sheet. Field names match the form; editing any field afterwards
// makes the choice "custom". Weekday: no Gloria or Creed outside feasts and solemnities (GIRM 53, 68),
// and usually said, with no servers (judgement call: a quiet weekday Mass for the Priest to practise).
const GAME_PRESETS={
  sunday:{name:'Sunday Mass',blurb:'Sung, Deacon, four altar servers (cross and candles), no incense, Gloria and Creed, two readings.',fields:{
    deacon:true,serverCount:'4',lector:true,readerCount:'1',lectorProcession:false,collection:true,emhc:false,reservedCommunion:true,deaconCommunion:true,
    incense:false,bothKinds:false,gloria:true,creed:true,secondReading:true,giftsProcession:true,solemnBlessing:false,introductory:'A',music:'sung',eucharisticPrayer:'II',
    bellStart:true,bellEpiclesis:true,bellElevation:true,bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,palmSunday:false,holyThursday:false,goodFriday:false,baptism:false,funeral:false}},
  sundayIncense:{name:'Sunday Mass with incense',blurb:'Sung, Deacon, five altar servers with a thurifer, incense, Gloria and Creed, two readings.',fields:{
    deacon:true,serverCount:'5',lector:true,readerCount:'1',lectorProcession:false,collection:true,emhc:false,reservedCommunion:true,deaconCommunion:true,
    incense:true,bothKinds:false,gloria:true,creed:true,secondReading:true,giftsProcession:true,solemnBlessing:false,introductory:'A',music:'sung',eucharisticPrayer:'II',
    bellStart:true,bellEpiclesis:true,bellElevation:true,bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,palmSunday:false,holyThursday:false,goodFriday:false,baptism:false,funeral:false}},
  weekday:{name:'Weekday Mass',blurb:'Said, no altar servers or Deacon, no Gloria or Creed, one reading: practice for the Priest.',fields:{
    deacon:false,serverCount:'0',lector:false,readerCount:'1',lectorProcession:false,collection:false,emhc:false,reservedCommunion:true,deaconCommunion:true,
    incense:false,bothKinds:false,gloria:false,creed:false,secondReading:false,giftsProcession:false,solemnBlessing:false,introductory:'A',music:'said',eucharisticPrayer:'II',
    bellStart:false,bellEpiclesis:false,bellElevation:false,bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,palmSunday:false,holyThursday:false,goodFriday:false,baptism:false,funeral:false}},
  solemnity:{name:'Solemnity',blurb:'As Sunday, with the Roman Canon and a Solemn Blessing.',fields:{
    deacon:true,serverCount:'5',lector:true,readerCount:'2',lectorProcession:false,collection:true,emhc:false,reservedCommunion:true,deaconCommunion:true,
    incense:true,bothKinds:false,gloria:true,creed:true,secondReading:true,giftsProcession:true,solemnBlessing:true,introductory:'A',music:'sung',eucharisticPrayer:'I',
    bellStart:true,bellEpiclesis:true,bellElevation:true,bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,palmSunday:false,holyThursday:false,goodFriday:false,baptism:false,funeral:false}},
  pontifical:{name:'Mass with the Bishop',blurb:'As a solemnity, with the Bishop presiding: mitre- and crozier-bearers in vimps, the homily from the cathedra and the pontifical blessing.',fields:{
    deacon:true,serverCount:'5',lector:true,readerCount:'2',lectorProcession:false,collection:true,emhc:false,reservedCommunion:true,deaconCommunion:true,
    incense:true,bothKinds:false,gloria:true,creed:true,secondReading:true,giftsProcession:true,solemnBlessing:false,introductory:'A',music:'sung',eucharisticPrayer:'I',
    bellStart:true,bellEpiclesis:true,bellElevation:true,bishop:true,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,palmSunday:false,holyThursday:false,goodFriday:false,baptism:false,funeral:false}},
  confirmation:{name:'Confirmation Mass',blurb:'The Bishop confers Confirmation within Mass: the candidates presented after the Gospel, the renewal of baptismal promises, the laying on of hands and the anointing with chrism; no Creed.',fields:{
    deacon:true,serverCount:'5',lector:true,readerCount:'2',lectorProcession:false,collection:true,emhc:false,reservedCommunion:true,deaconCommunion:true,
    incense:true,bothKinds:false,gloria:true,creed:false,secondReading:true,giftsProcession:true,solemnBlessing:true,introductory:'A',music:'sung',eucharisticPrayer:'I',
    bellStart:true,bellEpiclesis:true,bellElevation:true,bishop:true,confirmation:true,nativity:false,candlemas:false,ashWednesday:false,palmSunday:false,holyThursday:false,goodFriday:false,baptism:false,funeral:false}},
  nativity:{name:'Christmas Mass during the Night',blurb:'A solemnity: the Christmas Proclamation before Mass, all genuflect at the Incarnation in the Creed, and the blessing of the crib at the universal prayer.',fields:{
    deacon:true,serverCount:'5',lector:true,readerCount:'2',lectorProcession:false,collection:true,emhc:false,reservedCommunion:true,deaconCommunion:true,
    incense:true,bothKinds:false,gloria:true,creed:true,secondReading:true,giftsProcession:true,solemnBlessing:true,introductory:'A',music:'sung',eucharisticPrayer:'I',
    bellStart:true,bellEpiclesis:true,bellElevation:true,bishop:false,confirmation:false,nativity:true,candlemas:false,ashWednesday:false,palmSunday:false,holyThursday:false,goodFriday:false,baptism:false,funeral:false}},
  candlemas:{name:'Candlemas (Presentation of the Lord)',blurb:'The feast of 2 February: the blessing of candles at the back of the church, the procession with lighted candles and the Canticle of Simeon, then the Gloria at once.',fields:{
    deacon:true,serverCount:'5',lector:true,readerCount:'1',lectorProcession:false,collection:true,emhc:false,reservedCommunion:true,deaconCommunion:true,
    incense:true,bothKinds:false,gloria:true,creed:false,secondReading:false,giftsProcession:true,solemnBlessing:false,introductory:'A',music:'sung',eucharisticPrayer:'III',
    bellStart:false,bellEpiclesis:true,bellElevation:true,bishop:false,confirmation:false,nativity:false,candlemas:true,ashWednesday:false,palmSunday:false,holyThursday:false,goodFriday:false,baptism:false,funeral:false}},
  ashWednesday:{name:'Ash Wednesday',blurb:'The beginning of Lent: no Penitential Act, Gloria or Alleluia; after the Homily the Priest blesses the ashes and gives them to the faithful.',fields:{
    deacon:true,serverCount:'4',lector:true,readerCount:'2',lectorProcession:false,collection:true,emhc:false,reservedCommunion:true,deaconCommunion:true,
    incense:false,bothKinds:false,gloria:false,creed:false,secondReading:true,giftsProcession:true,solemnBlessing:false,introductory:'A',music:'sung',eucharisticPrayer:'III',
    bellStart:false,bellEpiclesis:true,bellElevation:true,bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:true,palmSunday:false,holyThursday:false,goodFriday:false,baptism:false,funeral:false}},
  palmSunday:{name:'Palm Sunday',blurb:'Palm Sunday of the Passion of the Lord: blessing of palms at the back of the church, procession, no Gloria, and the Passion proclaimed in parts.',fields:{
    deacon:true,serverCount:'5',lector:true,readerCount:'2',lectorProcession:false,collection:true,emhc:false,reservedCommunion:true,deaconCommunion:true,
    incense:true,bothKinds:false,gloria:false,creed:true,secondReading:true,giftsProcession:true,solemnBlessing:false,introductory:'A',music:'sung',eucharisticPrayer:'III',
    bellStart:false,bellEpiclesis:true,bellElevation:true,bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,palmSunday:true,holyThursday:false,goodFriday:false,baptism:false,funeral:false}},
  holyThursday:{name:'Holy Thursday (Mass of the Lord\u2019s Supper)',blurb:'Evening Mass of the Lord\u2019s Supper: bells at the Gloria then silent until the Easter Vigil, the Mandatum (washing of feet), Roman Canon with proper formulas, transfer of the Blessed Sacrament to the Altar of Repose, and stripping of the altar.',fields:{
    deacon:true,serverCount:'5',lector:true,readerCount:'2',lectorProcession:false,collection:true,emhc:false,reservedCommunion:true,deaconCommunion:true,
    incense:true,bothKinds:false,gloria:true,creed:false,secondReading:true,giftsProcession:true,solemnBlessing:false,introductory:'A',music:'sung',eucharisticPrayer:'I',
    bellStart:true,bellEpiclesis:false,bellElevation:false,bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,palmSunday:false,holyThursday:true,goodFriday:false,baptism:false,funeral:false}},
  goodFriday:{name:'Good Friday (Celebration of the Passion of the Lord)',blurb:'Celebration of the Passion of the Lord: silent entrance and prostration before the bare altar, the Passion of St John without candles or incense, the Solemn Intercessions, the Adoration of the Holy Cross, and Holy Communion from the reserved Sacrament.',fields:{
    deacon:true,serverCount:'5',lector:true,readerCount:'2',lectorProcession:false,collection:false,emhc:false,reservedCommunion:true,deaconCommunion:true,
    incense:false,bothKinds:false,gloria:false,creed:false,secondReading:true,giftsProcession:false,solemnBlessing:false,introductory:'A',music:'sung',eucharisticPrayer:'I',
    bellStart:false,bellEpiclesis:false,bellElevation:false,bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,palmSunday:false,holyThursday:false,goodFriday:true,baptism:false,funeral:false}},

  baptismMass:{name:'Sunday Mass with Baptism',blurb:'The children are received at the door, baptized at the font after the Homily (litany, promises, water, chrism, white garment and candle) and the parents blessed at the end; no Penitential Act or Creed.',fields:{
    deacon:true,serverCount:'4',lector:true,readerCount:'1',lectorProcession:false,collection:true,emhc:false,reservedCommunion:true,deaconCommunion:true,
    incense:false,bothKinds:false,gloria:true,creed:false,secondReading:true,giftsProcession:true,solemnBlessing:true,introductory:'A',music:'sung',eucharisticPrayer:'II',
    bellStart:true,bellEpiclesis:true,bellElevation:true,bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,palmSunday:false,holyThursday:false,goodFriday:false,baptism:true,funeral:false}},
  funeralMass:{name:'Funeral Mass',blurb:'The body is received at the door with holy water and the white pall, then Mass in violet without Gloria or Creed, and the final commendation with incense and the Song of Farewell.',fields:{
    deacon:true,serverCount:'5',lector:true,readerCount:'1',lectorProcession:false,collection:false,emhc:false,reservedCommunion:true,deaconCommunion:true,
    incense:true,bothKinds:false,gloria:false,creed:false,secondReading:true,giftsProcession:true,solemnBlessing:false,introductory:'A',music:'sung',eucharisticPrayer:'II',
    bellStart:true,bellEpiclesis:true,bellElevation:true,bishop:false,confirmation:false,nativity:false,candlemas:false,ashWednesday:false,palmSunday:false,holyThursday:false,goodFriday:false,baptism:false,funeral:true}},
  corpusChristi:{name:'Corpus Christi procession',blurb:'After Mass, the Priest carries the Blessed Sacrament in procession. The Mass itself is not depicted; canopy, lights, route incense and stations are local customs.',fields:{
    rite:'corpus',minister:'priest',serverCount:'5',incense:true,corpusCanopy:true,corpusTorches:true,corpusStations:true}},
  // Exposition presets: "rite" and "minister" are not form fields; the preset choice carries them.
  adorationLay:{name:'Adoration (lay-led)',blurb:'An authorised lay minister exposes the Blessed Sacrament for adoration and reposes it; no blessing.',fields:{
    rite:'exposition',minister:'lay',serverCount:'1',incense:false}},
  benediction:{name:'Exposition and Benediction',blurb:'The Priest in cope exposes the Blessed Sacrament, incenses it, and blesses the people with the monstrance.',fields:{
    rite:'exposition',minister:'priest',serverCount:'2',incense:true}},
  benedictionDeacon:{name:'Exposition and Benediction (Deacon)',blurb:'The Deacon in cope exposes the Blessed Sacrament, incenses it, and blesses the people with the monstrance.',fields:{
    rite:'exposition',minister:'deacon',serverCount:'2',incense:true}},
  baptism:{name:'Baptism of Children',blurb:'The Priest receives the child at the door, then the word of God, the litany, the anointing, the promises, the baptism at the font, the chrism, white garment and candle, the Lord\u2019s Prayer and the blessing.',fields:{
    rite:'baptism',minister:'priest',serverCount:'1'}},
  baptismDeacon:{name:'Baptism of Children (Deacon)',blurb:'The same rite with the Deacon as the ordinary minister of Baptism (CIC 861).',fields:{
    rite:'baptism',minister:'deacon',serverCount:'1'}},
  funeral:{name:'Funeral Liturgy outside Mass',blurb:'The Priest receives the body at the door, then the Liturgy of the Word, the intercessions, the Lord\u2019s Prayer and the final commendation with holy water and incense.',fields:{
    rite:'funeral',minister:'priest',serverCount:'2'}},
  funeralDeacon:{name:'Funeral Liturgy outside Mass (Deacon)',blurb:'The same liturgy led by a Deacon, as when no Priest is available (Order of Christian Funerals 14).',fields:{
    rite:'funeral',minister:'deacon',serverCount:'2'}}
};
// Browsing categories, not a calendar engine or additional seasonal rites.
const SETUP_CELEBRATION_GROUPS=[
  {id:'advent',name:'Advent',colour:'violet',presets:[],note:'No Advent-specific celebration is available yet.'},
  {id:'christmas',name:'Christmas',colour:'white',presets:['nativity']},
  {id:'ordinary',name:'Ordinary Time',colour:'green',presets:['weekday','sunday','sundayIncense'],note:'General Mass practice presets, not seasonal propers. Ordinary Time occurs before Lent and returns after Pentecost.'},
  {id:'lent',name:'Lent',colour:'violet',presets:['ashWednesday']},
  {id:'holyWeek',name:'Holy Week',colour:'red',presets:['palmSunday'],note:'Palm Sunday; the Paschal Triduum is shown separately.'},
  {id:'triduum',name:'Paschal Triduum',colour:'neutral',presets:['holyThursday','goodFriday'],note:'Holy Thursday (white) and Good Friday (red). The Easter Vigil is not available yet.'},
  {id:'easter',name:'Easter',colour:'white',presets:[],note:'No Easter-specific celebration is available yet.'},
  {id:'feasts',name:'Feasts & solemnities',colour:'neutral',presets:['candlemas','solemnity'],note:'Not a season. Candlemas is the feast of 2 February.'},
  {id:'bishop',name:'With the Bishop',colour:'neutral',presets:['pontifical']},
  {id:'sacraments',name:'Baptism & Confirmation',colour:'neutral',presets:['baptismMass','baptism','baptismDeacon','confirmation']},
  {id:'funerals',name:'Funerals',colour:'neutral',presets:['funeralMass','funeral','funeralDeacon']},
  {id:'worship',name:'Eucharistic worship',colour:'neutral',presets:['adorationLay','benediction','benedictionDeacon','corpusChristi']}
];
const SETUP_CELEBRATION_FLAGS=['confirmation','nativity','candlemas','ashWednesday','palmSunday','holyThursday','goodFriday','baptism','funeral'];
const SETUP_CORPUS_FLAGS=['corpusCanopy','corpusTorches','corpusStations'];
function setupCelebrationFlags(values,contextPreset){
  const preset=GAME_PRESETS[contextPreset]?.fields||{};
  const rite=values.rite||preset.rite||'mass';
  if(rite==='corpus')return SETUP_CORPUS_FLAGS.slice();
  if(rite!=='mass')return [];
  return SETUP_CELEBRATION_FLAGS.filter(name=>values[name]===true||preset[name]===true);
}
// The form fields a preset controls; a preset is "current" only while all of them still match.
function applyPreset(id,current={}){
  const preset=GAME_PRESETS[id];
  return preset?{...current,...preset.fields,preset:id}:{...current,preset:'custom'};
}
function matchingPreset(values){
  const rite=values.rite||'mass';
  for(const [id,preset] of Object.entries(GAME_PRESETS)){
    if((preset.fields.rite||'mass')!==rite)continue;
    if(Object.entries(preset.fields).every(([k,v])=>values[k]===undefined||String(values[k])===String(v)))return id;
  }
  return 'custom';
}
// The preset a game's final options amount to, in the setup form's field names. When the role
// forced a change (for example the Thurifer switches incense on), the options may match another
// preset; if they match none, the celebration chosen in the form is credited.
function presetForOptions(options,chosen){
  const fields={deacon:options.deacon,serverCount:String(options.serverCount),lector:options.lector,readerCount:String(options.readerCount),
    lectorProcession:options.lectorProcession,collection:options.collection,emhc:options.emhc,reservedCommunion:options.reservedCommunion,deaconCommunion:options.deaconCommunion,
    incense:options.incense,bothKinds:options.bothKinds,gloria:options.gloria,creed:options.creed,secondReading:options.secondReading,giftsProcession:options.giftsProcession,
    solemnBlessing:options.solemnBlessing,introductory:options.introductory,music:options.music,eucharisticPrayer:options.eucharisticPrayer,
    bellStart:options.bells?.start,bellEpiclesis:options.bells?.epiclesis,bellElevation:options.bells?.elevation,
    bishop:isDevotionRite(options)?undefined:!!options.bishop,
    confirmation:isDevotionRite(options)?undefined:!!options.confirmation,
    nativity:isDevotionRite(options)?undefined:!!options.nativity,
    candlemas:isDevotionRite(options)?undefined:!!options.candlemas,
    ashWednesday:isDevotionRite(options)?undefined:!!options.ashWednesday,
    palmSunday:isDevotionRite(options)?undefined:!!options.palmSunday,
    holyThursday:isDevotionRite(options)?undefined:!!options.holyThursday,
    goodFriday:isDevotionRite(options)?undefined:!!options.goodFriday,
    baptism:isDevotionRite(options)?undefined:!!options.baptism,
    funeral:isDevotionRite(options)?undefined:!!options.funeral,
    corpusCanopy:options.corpusCanopy,corpusTorches:options.corpusTorches,corpusStations:options.corpusStations,
    rite:options.rite||'mass',minister:isDevotionRite(options)?options.minister:undefined};
  const id=matchingPreset(fields);
  if(id!=='custom')return id;
  return GAME_PRESETS[chosen]&&(GAME_PRESETS[chosen].fields.rite||'mass')===fields.rite?chosen:'custom';
}

// ---------- the Path: celebrations and seniority ----------
// The path orders celebrations by liturgical precedence and ceremonial demand. Every celebration
// that exists in the simulator can be played at any time ("soft" progression); the path only
// recommends an order and awards seniority. `preset` links a celebration to GAME_PRESETS;
// celebrations without one are "in preparation". `at` is a point on the 1000x1200 path map and
// `colour` is the liturgical colour of the day (GIRM 346).
const PATH_BRANCHES={
  main:{name:'The Mass through the year'},
  devotion:{name:'Eucharistic worship outside Mass'},
  seasonal:{name:'Rites of the seasons'},
  pontifical:{name:'With the Bishop'},
  sacraments:{name:'Christian initiation'},
  funerals:{name:'The rites for the dead'},
  triduum:{name:'The Sacred Paschal Triduum'}
};
const CELEBRATIONS=[
  {id:'feria',name:'Weekday Mass',precedence:'Feria',branch:'main',station:1,preset:'weekday',colour:'green',icon:'book',at:[500,80],after:[],
    blurb:'A quiet said Mass on a weekday: no Gloria or Creed, one reading. The place to learn the order of Mass.'},
  {id:'dominica',name:'Sunday Mass',precedence:"The Lord's Day",branch:'main',station:2,preset:'sunday',colour:'green',icon:'cross',at:[330,215],after:['feria'],
    blurb:'The parish Sunday Mass: sung, with Deacon, readers, cross and candles, Gloria and Creed.'},
  {id:'dominicaIncense',name:'Sunday Mass with incense',precedence:"The Lord's Day, solemnly",branch:'main',station:3,preset:'sundayIncense',colour:'green',icon:'thurible',at:[600,345],after:['dominica'],
    blurb:'Sunday with a thurifer: incense at the entrance, the Gospel, the gifts and the elevations.'},
  {id:'solemnity',name:'Solemnity',precedence:'Solemnity',branch:'main',station:4,preset:'solemnity',colour:'white',icon:'chalice',at:[390,480],after:['dominicaIncense'],
    blurb:'A great feast: the Roman Canon and a Solemn Blessing, with the full team of altar servers.'},
  {id:'pontifical',name:'Mass with the Bishop',precedence:'Pontifical Mass',branch:'main',station:5,preset:'pontifical',colour:'white',icon:'mitre',at:[610,630],after:['solemnity'],
    blurb:'The Bishop presides: mitre- and crozier-bearers wearing vimps, an altar server holding the book, the homily from the cathedra and the pontifical blessing.'},
  {id:'nativity',name:'Christmas Mass',precedence:'Solemnity of the Nativity',branch:'main',station:6,preset:'nativity',colour:'white',icon:'candle',at:[390,790],after:['pontifical'],
    blurb:'Mass during the Night: the Christmas Proclamation, all genuflect at "and by the Holy Spirit was incarnate", the blessing of the crib.'},
  {id:'holyThursday',name:'Holy Thursday',precedence:'Evening Mass of the Lord\u2019s Supper',branch:'triduum',station:7,preset:'holyThursday',colour:'white',icon:'basin',at:[300,1070],after:['nativity','palmSunday','corpusChristi','confirmation'],
    blurb:'Bells at the Gloria then silence, the washing of feet, the transfer of the Blessed Sacrament to the altar of repose, the stripping of the altar.'},
  {id:'goodFriday',name:'Good Friday',precedence:'Celebration of the Passion of the Lord',branch:'triduum',station:7,preset:'goodFriday',colour:'red',icon:'crucifix',at:[500,1070],after:['holyThursday'],
    blurb:'Prostration in silence, the Passion of St John, the Solemn Intercessions, the Adoration of the Holy Cross and Communion from the reserved Sacrament.'},
  {id:'easterVigil',name:'Easter Vigil',precedence:'The Easter Vigil in the Holy Night',branch:'triduum',station:7,colour:'white',icon:'candle',at:[700,1070],after:['goodFriday'],
    blurb:'The new fire, the Paschal candle and the Exsultet, the readings, the Gloria with bells, Baptism and the renewal of promises.'},
  {id:'adorationLay',name:'Adoration (lay-led)',precedence:'Exposition without Benediction',branch:'devotion',colour:'white',icon:'tabernacle',at:[820,225],after:['dominica'],
    preset:'adorationLay',blurb:'An authorised lay minister exposes the Blessed Sacrament and later reposes it, without giving the blessing.'},
  {id:'benediction',name:'Exposition and Benediction',precedence:'Exposition, Adoration and Benediction',branch:'devotion',colour:'white',icon:'bless',at:[820,420],after:['adorationLay','dominicaIncense'],
    preset:'benediction',alsoPresets:['benedictionDeacon'],blurb:'The Priest or Deacon in cope and humeral veil, incense, hymns, and the blessing with the monstrance.'},
  {id:'corpusChristi',name:'Corpus Christi procession',precedence:'Eucharistic procession',branch:'devotion',colour:'white',icon:'walk',at:[820,600],after:['benediction'],preset:'corpusChristi',
    blurb:'After Mass, the Priest carries the Blessed Sacrament in procession. The route, canopy, lights, incense and any prayer stations follow local direction and custom; the procession ends with Benediction and reposition.'},
  {id:'confirmation',name:'Confirmation Mass',precedence:'Pontifical Mass with Confirmation',branch:'pontifical',colour:'red',icon:'chrism',at:[760,820],after:['pontifical'],
    preset:'confirmation',blurb:'The Bishop confirms: the candidates and sponsors, the laying on of hands and the anointing with chrism; the Creed is omitted.'},
  {id:'baptism',name:'Baptism of children',precedence:'Christian initiation',branch:'sacraments',colour:'white',icon:'font',at:[140,360],after:['dominica'],
    preset:'baptism',alsoPresets:['baptismDeacon','baptismMass'],blurb:'At the font by the door: the reception, the word of God, the anointing, the promises, the baptism, the chrism, white garment and candle. Play it on its own or within Sunday Mass.'},
  {id:'candlemas',name:'Candlemas',precedence:'Presentation of the Lord',branch:'seasonal',colour:'white',icon:'candle',at:[140,565],after:['solemnity'],
    preset:'candlemas',blurb:'The blessing of candles at the back of the church, the procession with lighted candles and the Canticle of Simeon, then the Gloria at once.'},
  {id:'ashWednesday',name:'Ash Wednesday',precedence:'Beginning of Lent',branch:'seasonal',colour:'purple',icon:'ashes',at:[140,710],after:['candlemas'],
    preset:'ashWednesday',blurb:'No Penitential Act, Gloria or Alleluia; after the Homily the Priest blesses the ashes and gives them to the faithful.'},
  {id:'palmSunday',name:'Palm Sunday',precedence:'Palm Sunday of the Passion of the Lord',branch:'seasonal',colour:'red',icon:'palm',at:[140,855],after:['ashWednesday'],
    preset:'palmSunday',blurb:'The blessing of palms, the procession, and the Passion read in parts.'},
  {id:'funeral',name:'Funeral',precedence:'The Order of Christian Funerals',branch:'funerals',colour:'purple',icon:'coffin',at:[890,1050],after:['dominicaIncense'],
    preset:'funeralMass',alsoPresets:['funeral','funeralDeacon'],blurb:'The body is received at the door with holy water and the pall; after the Liturgy of the Word the final commendation with incense and the Song of Farewell. Play the Funeral Mass or the funeral liturgy outside Mass.'}
];
// Seniority, in the manner of an altar servers' guild. A rank needs every listed celebration to
// have been "served" (in any role). Ranks that depend on celebrations still in preparation wait.
const SENIORITY_RANKS=[
  {id:'aspirant',name:'Aspirant',needs:[],blurb:'Welcome to the sacristy.'},
  {id:'server',name:'Altar server',needs:['feria'],blurb:'You know the order of Mass.'},
  {id:'senior',name:'Senior Altar Server',needs:['dominica','dominicaIncense'],blurb:'You can serve the Sunday Mass, with or without incense.'},
  {id:'head',name:'Head Altar Server',needs:['solemnity'],blurb:'You can lead the altar servers on a solemnity.'},
  {id:'mc',name:'Master of Ceremonies',needs:['pontifical','nativity'],blurb:'You can direct a Mass with the Bishop and the Christmas liturgy.'},
  {id:'triduum',name:'Master of Ceremonies of the Triduum',needs:['holyThursday','goodFriday','easterVigil'],blurb:'You have served the summit of the liturgical year.'}
];
// Keep stored mark IDs so existing progress survives; every finished celebration counts.
const TWO_STAR_PERCENT=70,THREE_STAR_PERCENT=90;
const MARKS=['none','attended','served','distinction'];
const MARK_STARS={none:0,attended:1,served:2,distinction:3};
const MARK_NAMES={none:'Not yet',attended:'Completed (1 star)',served:'Completed (2 stars)',distinction:'Completed (3 stars)'};
const PROGRESS_VERSION=1;
const celebrationById=id=>CELEBRATIONS.find(c=>c.id===id)||null;
const celebrationAvailable=c=>!!(c&&c.preset&&GAME_PRESETS[c.preset]);
function celebrationForPreset(presetId){
  return CELEBRATIONS.find(c=>c.preset&&(c.preset===presetId||(c.alsoPresets||[]).includes(presetId)))||null;
}
function emptyProgress(){return {_v:PROGRESS_VERSION,celebrations:{}};}
function normaliseProgress(raw){
  const progress=emptyProgress();
  if(!raw||typeof raw!=='object'||typeof raw.celebrations!=='object'||!raw.celebrations)return progress;
  for(const [id,entry] of Object.entries(raw.celebrations)){
    if(!celebrationById(id)||!entry||typeof entry.roles!=='object')continue;
    const roles={};
    for(const [role,r] of Object.entries(entry.roles)){
      if(!GAME_ROLES[role]||!r)continue;
      roles[role]={mark:MARKS.includes(r.mark)?r.mark:'none',best:Math.max(0,Math.min(100,Number(r.best)||0)),plays:Math.max(0,Number(r.plays)||0)};
    }
    progress.celebrations[id]={roles};
  }
  return progress;
}
function markFor(result){
  if(result.watched||isGuided(result.level)||!GAME_LEVELS[result.level])return 'attended';
  const percent=Number(result.percent)||0;
  if(percent>=THREE_STAR_PERCENT)return 'distinction';
  return percent>=TWO_STAR_PERCENT?'served':'attended';
}
const betterMark=(a,b)=>MARKS.indexOf(a)>=MARKS.indexOf(b)?a:b;
// Records a finished celebration. Returns {progress, entry, celebration, rankBefore, rankAfter}, or
// null when the celebration is not on the path (for example "Custom" options).
function recordCelebration(progress,result){
  const celebration=celebrationById(result.celebration)||celebrationForPreset(result.preset);
  if(!celebration||!celebrationAvailable(celebration)||!GAME_ROLES[result.role])return null;
  const next=normaliseProgress(progress);
  const rankBefore=seniorityFor(next);
  const entry=next.celebrations[celebration.id]||(next.celebrations[celebration.id]={roles:{}});
  const old=entry.roles[result.role]||{mark:'none',best:0,plays:0};
  const mark=markFor(result);
  const scored=!result.watched&&!isGuided(result.level);
  entry.roles[result.role]={mark:betterMark(old.mark,mark),best:scored?Math.max(old.best,Number(result.percent)||0):old.best,plays:old.plays+1};
  return {progress:next,mark,entry,celebration,rankBefore,rankAfter:seniorityFor(next)};
}
function celebrationStatus(progress,id){
  const celebration=celebrationById(id);
  const entry=progress?.celebrations?.[id];
  let mark='none',best=0;
  const roles=[];
  for(const [role,r] of Object.entries(entry?.roles||{})){
    mark=betterMark(mark,r.mark);best=Math.max(best,r.best||0);
    if(MARK_STARS[r.mark]>0)roles.push(role);
  }
  return {id,available:celebrationAvailable(celebration),mark,stars:MARK_STARS[mark],best,completedRoles:roles,triedRoles:Object.keys(entry?.roles||{})};
}
// Every star on the Path: the best mark of each celebration, added up.
const pathStars=progress=>CELEBRATIONS.reduce((sum,c)=>sum+celebrationStatus(progress,c.id).stars,0);
const isCompleted=(progress,id)=>celebrationStatus(progress,id).stars>0;
function seniorityFor(progress){
  let rank=SENIORITY_RANKS[0];
  for(const r of SENIORITY_RANKS){
    if(r.needs.every(id=>isCompleted(progress,id)))rank=r;else break;
  }
  return rank;
}
// The next rank and what it still needs (null at the top).
function nextRank(progress){
  const current=SENIORITY_RANKS.indexOf(seniorityFor(progress));
  const rank=SENIORITY_RANKS[current+1];
  if(!rank)return null;
  const missing=rank.needs.filter(id=>!isCompleted(progress,id));
  return {rank,missing,ready:missing.every(id=>celebrationAvailable(celebrationById(id)))};
}
// Recommend unfinished celebrations, main line first, then side branches and the Triduum.
function nextRecommended(progress){
  const playable=CELEBRATIONS.filter(celebrationAvailable);
  const order=[
    ...playable.filter(c=>c.branch==='main'),
    ...playable.filter(c=>c.branch!=='main'&&c.branch!=='triduum'),
    ...playable.filter(c=>c.branch==='triduum')
  ];
  return order.find(c=>!isCompleted(progress,c.id))||null;
}

// Roles that can be taken over during Mass: anyone present in this celebration, plus the
// M.C., sacristan and a parishioner (who are always there) and the screen operator with a projector.
// The celebrant's title: the Bishop when he presides.
function gameRoleName(role,options){
  return role==='P'&&options?.bishop?'Bishop':GAME_ROLES[role]?.name||role;
}
function switchableRoles(visible,options={}){
  const roles=Object.keys(GAME_ROLES).filter(role=>{
    const actor=GAME_ROLES[role].actor;
    if(actor)return visible.has(actor);
    if(role==='AV')return !!options.projector;
    return true;
  });
  if(isDevotionRite(options))return roles.filter(role=>(RITE_ROLES[options.rite]?.[options.minister]||[]).includes(role));
  return roles;
}
// After a role switch, everything already past is done; the new role's duties start from now.
function stopsFrom(stops,elapsed){
  for(const stop of stops)stop.done=stop.time<elapsed-1e-4;
  return stops.filter(stop=>!stop.done);
}

// Screen operator: slides and backing tracks. Parts with a "track" need the music started;
// "acapella" parts only need the lyrics slide; said parts show a slide of the people's words.
// Which parts use a track is a judgement call: parishes vary widely.
const MEDIA_PARTS=[
  {key:0,id:'entrance',title:'Entrance hymn',sung:'track',hymn:true},
  {key:5,id:'confiteor',title:'I confess (Confiteor)',sung:'slide',said:'slide'},
  {key:6,id:'kyrie',title:'Kyrie',sung:'acapella',said:'slide'},
  {key:7,id:'gloria',title:'Gloria',sung:'track',said:'slide'},
  {key:10,id:'psalm',title:'Responsorial Psalm',sung:'acapella',said:'slide'},
  {key:12,id:'alleluia',title:'Gospel Acclamation',sung:'track',said:'slide'},
  {key:15,id:'creed',title:'Creed',sung:'slide',said:'slide'},
  {key:17,id:'offertory',title:'Offertory hymn',sung:'track',hymn:true},
  {key:24,id:'sanctus',title:'Sanctus (Holy, Holy, Holy)',sung:'track',said:'slide'},
  {key:28,id:'mystery',title:'The Mystery of Faith',sung:'track',said:'slide'},
  {key:30,id:'amen',title:'Great Amen',sung:'acapella'},
  {key:31,id:'pater',title:"Lord's Prayer",sung:'acapella',said:'slide'},
  {key:33,id:'agnus',title:'Agnus Dei (Lamb of God)',sung:'track',said:'slide'},
  {key:35,id:'communion',title:'Communion hymn',sung:'track',hymn:true},
  {key:39,id:'recessional',title:'Recessional hymn',sung:'track',hymn:true}
];
// Seconds of warning before a part, then the window (in seconds) to start it.
const MEDIA_WINDOW={watch:0,guided:0,choice:10,timed:6,expert:6};
const MEDIA_WARNING=8;
function deriveMediaCues(steps=STEPS,startTimes,options={},detail='key'){
  if(!options.projector)return [];
  const sung=options.music!=='said';
  const cues=[];
  let clock=0;
  steps.forEach((step,i)=>{
    const start=startTimes?startTimes[i]:clock;
    clock=start+step.dur;
    let part=MEDIA_PARTS.find(p=>p.key===step.key);
    if(options.candlemas&&step.key===-.5)part={key:-.5,id:'candles',title:'Antiphon at the lighting of candles',sung:'acapella',said:'slide'};
    else if(part&&options.candlemas&&step.key===0)part={...part,title:'Canticle of Simeon (procession with candles)'};
    if(options.palmSunday&&step.key===-.5)part={key:-.5,id:'palms',title:'Antiphon & Blessing of Palms (Hosanna)',sung:'acapella',said:'slide'};
    else if(part&&options.palmSunday&&step.key===0)part={...part,title:'All Glory, Laud and Honour (procession with palms)'};
    else if(part&&options.palmSunday&&step.key===12)part={...part,title:'Verse before the Gospel (Christ became obedient for us)'};
    if(options.palmSunday&&step.key===13)part={key:13,id:'passion',title:'The Passion of the Lord (in parts)',sung:'track',said:'slide'};
    if(options.ashWednesday&&step.key===14.5)part={key:14.5,id:'ashes',title:'Chants during the giving of ashes',sung:'track',said:'slide'};
    else if(part&&options.ashWednesday&&step.key===12)part={...part,title:'Gospel Acclamation (no Alleluia in Lent)'};
    if(options.holyThursday&&step.key===14.5)part={key:14.5,id:'mandatum',title:'Antiphons at the Washing of Feet (Ubi caritas)',sung:'track',said:'slide'};
    if(options.holyThursday&&step.key===38.5)part={key:38.5,id:'pangeLingua',title:'Pange lingua gloriosi (procession to the Altar of Repose)',sung:'track',said:'slide'};
    if(options.holyThursday&&step.key===39)part={key:39,id:'recessional',title:'Stripping of the Altar (in silence)',sung:'slide',said:'slide'};
    if(options.goodFriday&&step.key===0)return;
    if(options.goodFriday&&step.key===12)part={...part,title:'Verse before the Gospel (Christ became obedient for us)'};
    if(options.goodFriday&&step.key===13)part={key:13,id:'passion',title:'The Passion of the Lord according to John (in parts)',sung:'track',said:'slide'};
    if(options.goodFriday&&step.key===16.5)part={key:16.5,id:'ecceLignum',title:'Showing of the Holy Cross (Ecce lignum Crucis)',sung:'acapella',said:'slide'};
    if(options.goodFriday&&step.key===16.7)part={key:16.7,id:'improperia',title:'Adoration of the Holy Cross (Crucem tuam / Reproaches)',sung:'track',said:'slide'};
    if(options.goodFriday&&(step.key===39||step.key===40))return;
    if(options.baptism&&step.key===16)part={key:16,id:'litany',title:'Litany of the Saints (for the children)',sung:'acapella',said:'slide'};
    else if(options.baptism&&step.key===16.5)part={key:16.5,id:'promises',title:'Renunciation of sin and profession of faith',sung:'slide',said:'slide'};
    if(options.funeral&&step.key===38.5)part={key:38.5,id:'farewell',title:'Song of Farewell',sung:'track',said:'slide'};
    else if(options.funeral&&step.key===40)part={key:40,id:'paradisum',title:'In paradisum (May the angels lead you)',sung:'track',hymn:true};
    if(part&&step.key===5&&options.introductory==='sprinkling')part={key:5,id:'asperges',title:'Asperges / Vidi aquam',sung:'track',said:'slide'};
    else if(part&&step.key===5&&options.introductory==='C')part={key:5,id:'invocations',title:'Lord, have mercy (invocations)',sung:'slide',said:'slide'};
    if(!part)return;
    const mode=sung?part.sung:part.said;
    if(!mode)return;
    const span=chantSpan(steps,i,startTimes,start);
    const base={step:i,key:step.key,title:part.title,part:part.id,ref:step.ref};
    cues.push({...base,id:'media:'+part.id+':start',action:'start',mode,time:part.hymn&&span?span.start:start,hymn:!!part.hymn});
    // A track is faded out when its chant ends (the entrance chant runs on through the reverence
    // and incensation, ending before the Sign of the Cross); at "key" detail only hymns ask for it.
    if(mode==='track'&&(part.hymn||detail==='all')){
      const end=span?span.end:start+step.dur;
      const last=span?span.last:i;
      cues.push({...base,step:last,key:steps[last].key,id:'media:'+part.id+':stop',action:'stop',mode,time:end-Math.min(.4,steps[last].dur*.03),hymn:!!part.hymn});
    }
  });
  return cues;
}
// Where the people's sung line (♪) of step i starts and, continuing through following steps, ends.
function chantSpan(steps,i,startTimes,start){
  const startOf=j=>{if(startTimes)return startTimes[j];let t=start;for(let k=i;k<j;k++)t+=steps[k].dur;return t;};
  const sung=step=>(step.say||[]).find(line=>line[0]==='ppl'&&/♪/.test(line[1]));
  const first=sung(steps[i]);
  if(!first)return null;
  let last=i,line=first;
  while(last+1<steps.length){
    const next=sung(steps[last+1]);
    if(!next||next[1]!==first[1]||next[2]>.05||line[3]<.97)break;
    last++;line=next;
  }
  return {start:start+first[2]*steps[i].dur,end:startOf(last)+line[3]*steps[last].dur,last};
}
const MEDIA_ACTIONS={
  track:part=>'▶ Play the '+part+' backing track with its lyrics',
  acapella:part=>'Show the '+part+' lyrics only (sung unaccompanied)',
  slide:part=>'Show the '+part+' words on the screen'
};
function mediaDecision(cue,level,seed=1,all=[]){
  const random=seededRandom('media|'+seed+'|'+cue.id);
  const rules=GAME_LEVELS[level]||GAME_LEVELS.choice;
  const window=MEDIA_WINDOW[level]??10;
  const base={id:cue.id,kind:'media',title:cue.title,ref:cue.mode==='track'?'Judgement call (parish music practice); GIRM 39-41':'GIRM 39-41; judgement call',
    level,attempts:rules.attempts,input:'options',timer:window,duty:cue,cue};
  if(cue.action==='stop'){
    const correct='■ Fade out the '+cue.title+' track now';
    const options=[correct,'Leave it playing into the next part','Turn the volume up','Skip to the next slide and leave the music'].map(label=>({label,correct:label===correct}));
    return {...base,prompt:cue.title+' is ending. What do you do with the music?',correct,options:isGuided(level)?options.slice(0,1):shuffled(options,random).slice(0,rules.options||4),
      explain:'Fade the track gently as the part ends, so it does not run over the next prayer.'};
  }
  const correct=MEDIA_ACTIONS[cue.mode](cue.title);
  const others=all.filter(c=>c.action==='start'&&c.part!==cue.part).map(c=>MEDIA_ACTIONS[c.mode](c.title));
  const wrongMode=Object.entries(MEDIA_ACTIONS).filter(([mode])=>mode!==cue.mode).map(([,f])=>f(cue.title));
  const pool=[...wrongMode,...shuffled(others,random).slice(0,3),'Wait: nothing to start yet'];
  const want=level==='expert'?6:(rules.options||4)-1;
  const options=isGuided(level)?[{label:correct,correct:true}]:shuffled([correct,...pickDistractors(correct,pool,want,random)],random).map(label=>({label,correct:label===correct}));
  const how={track:'it is accompanied, so the backing track starts with the lyrics',acapella:'it is sung unaccompanied, so show the lyrics but no track',slide:'the people say it, so show the words only'}[cue.mode];
  return {...base,prompt:'Up next: '+cue.title+'. Start it now.',correct,options,explain:cue.title+': '+how+'.'};
}

function placeFor(point,role){
  if(role&&HOME[role]&&distance(point,HOME[role])<8)return {id:'home',name:'your own seat',at:HOME[role],r:12};
  let best=null;
  for(const place of GAME_PLACES){
    const d=distance(point,place.at);
    if(d<=place.r&&(!best||d/place.r<best.d))best={place,d:d/place.r};
  }
  if(best)return best.place;
  if(point[1]>=232&&point[1]<300)return {id:'sanctuaryFoot',name:'your place in line at the foot of the sanctuary',at:point,r:30};
  if(point[1]<232&&distance(point,[500,140])<140)return {id:'nearAltar',name:'your place close to the altar',at:point,r:25};
  if(point[1]<295)return {id:'sanctuary',name:'a place in the sanctuary',at:point,r:30};
  if(point[1]>840)return {id:'door',name:'the church door',at:[500,860],r:40};
  return {id:'nave',name:'a place in the nave',at:point,r:40};
}
// 'aisles' keeps side aisles by the walls; 'full' runs the benches to the walls (centre aisle only).
let pewLayout='aisles';
function setPewLayout(style){
  pewLayout=style==='full'?'full':'aisles';
  PEW_ZONE.splice(0,PEW_ZONE.length,...(pewLayout==='full'?[[60,350,450,715],[550,350,940,715]]:[[150,350,450,715],[550,350,850,715]]));
  return pewLayout;
}
function inPews(point){
  return PEW_ZONE.some(([l,t,r,b])=>point[0]>=l&&point[0]<=r&&point[1]>=t&&point[1]<=b);
}

// Straight lines, but through an aisle rather than across pews.
function routeBetween(from,to){
  if(typeof ChurchProfiles!=='undefined'&&ChurchProfiles.active)return ChurchProfiles.route(from,to);
  const crossesPews=[from,to].some(inPews)||
    (Math.max(from[1],to[1])>350&&Math.min(from[1],to[1])<715&&
     !(Math.abs(from[0]-500)<45&&Math.abs(to[0]-500)<45)&&
     !(pewLayout==='aisles'&&from[0]>870&&to[0]>870)&&!(pewLayout==='aisles'&&from[0]<130&&to[0]<130));
  if(!crossesPews)return [to];
  const middle=(from[0]+to[0])/2;
  const aisle=pewLayout==='full'?500:middle<300?110:middle>700?890:500;
  const top=Math.min(from[1],to[1]);
  const startY=inPews(from)?from[1]:Math.max(350,Math.min(715,from[1]));
  const endY=inPews(to)?to[1]:Math.max(345,Math.min(720,to[1]));
  void top;
  return [[aisle,startY],[aisle,endY],to];
}

const GENERIC_ACTS=['genuflects to the tabernacle','sits down','kneels','bows to the altar','rings the bell','incenses the altar','picks up the Missal','extends hands','lights a candle','returns to the sacristy'];
const PLACE_DISTRACTORS=['altarFront','chair','credence','ambo','altar','altarP','washStand','serverBench','communion','tabernacle','bookStand','sanctuaryStep','aisle','readerSeat'];

// Every duty of one role in the current STEPS, in order.
function deriveDuties(role,steps=STEPS,options={}){
  const info=GAME_ROLES[role]||{};
  const actor=info.actor===undefined?role:info.actor;
  const sayRole=info.sayRole||(actor&&['P','D','L','Ps'].includes(actor)?actor:null);
  const duties=[];
  let lastSay=null;
  steps.forEach((step,i)=>{
    const base={step:i,key:step.key,title:step.title,part:step.part,ref:step.ref,role};
    if(role==='P'&&step.key===14&&!(step.homilyPlaces?.length===1)){
      duties.push({...base,type:'homily',t:0,end:.28,to:AMBO,targets:[AMBO,CHAIR],text:'choose the ambo or the chair for the homily',answer:"the ambo or the celebrant's chair"});
    }
    if(actor){
      const groups=[];
      for(const seg of segs(step.mv?.[actor])){
        if(role==='P'&&step.key===14)continue;
        const last=groups[groups.length-1];
        if(last&&seg.a-last.b<.035){last.b=seg.b;last.to=seg.p[seg.p.length-1];}
        else groups.push({a:seg.a,b:seg.b,to:seg.p[seg.p.length-1]});
      }
      for(const g of groups){
        const from=actorAt(i,actor,g.a);
        if(distance(from,g.to)<20)continue;
        const place=placeFor(g.to,actor);
        duties.push({...base,type:'move',t:g.a,end:g.b,from,to:g.to,place:place.id,text:'go to '+place.name,answer:place.name});
      }
      for(const [text,a,b] of step.acts?.[actor]||[]){
        if(!text)continue;
        duties.push({...base,type:'act',t:a,end:b,text,answer:text,...(step.alsoRight?.[text]?{alsoRight:step.alsoRight[text]}:{})});
      }
      if(actor==='S'&&step.key!==0){
        for(const [a,b] of step.bell||[]){
          const covered=(step.acts?.S||[]).some(([text,x,y])=>/bell/.test(text)&&a>=x-.01&&a<=y);
          if(!covered)duties.push({...base,type:'act',t:a,end:b,text:'rings the bell',answer:'rings the bell'});
        }
      }
    }
    if(role==='SAC'&&step.key===0&&(step.bell||[]).length){
      duties.push({...base,type:'act',t:0,end:step.bell[0][1],text:'rings the sacristy bell as the procession sets out',answer:'rings the sacristy bell as the procession sets out'});
    }
    if(sayRole){
      for(const [who,text,a,b] of step.say||[]){
        if(who!==sayRole)continue;
        // A chant that simply continues into the next step is one duty, not several.
        if(lastSay&&lastSay.text===text&&lastSay.step>=i-1){lastSay.step=i;continue;}
        const duty={...base,type:'say',t:a,end:b,text,answer:text};
        duties.push(duty);lastSay={text,step:i};
      }
    }
    if(role==='PEW'){
      let previous=i>0?postureList(i-1).slice(-1)[0][0]:'stand',asked=false;
      for(const [name,t] of postureList(i)){
        // Where the people may keep either posture throughout, they are asked once and either is right.
        if(name!==previous&&!(step.postureAlso&&asked)){
          duties.push({...base,type:'posture',t,end:Math.min(1,t+.08),text:name,answer:name,...(step.postureAlso?{also:step.postureAlso}:{})});
          asked=true;
        }
        previous=name;
      }
    }
  });
  duties.sort((x,y)=>x.step-y.step||x.t-y.t||(x.type==='posture'?-1:0));
  duties.forEach((d,n)=>{d.id=role+':'+d.step+':'+d.type+':'+n;});
  return duties;
}

// Which duties become interactive decisions: key moments only, or every duty.
function selectDecisionDuties(duties,detail='key'){
  if(detail==='all')return duties.slice();
  // Keep a gesture and a spoken line as well as the moves at each key moment.
  const seen=new Set();
  return duties.filter(d=>{
    if(d.type==='move'||d.type==='posture')return true;
    if(d.key===20&&/incenses the Priest|incenses the people/.test(d.text))return true;
    const key=d.step+':'+d.type;
    if(seen.has(key))return false;
    seen.add(key);return true;
  });
}

function sayPool(sayRole){
  const lines=[];
  for(const source of [STEPS,ORIGINAL_STEPS]){
    source.forEach((step,i)=>{
      for(const [who,text] of step.say||[])if(who===sayRole)lines.push({text,step:i,key:step.key??i});
    });
  }
  return lines;
}
function actPool(actor){
  const acts=[];
  for(const step of ORIGINAL_STEPS.concat(STEPS)){
    for(const [text] of step.acts?.[actor]||[])if(text)acts.push(text);
  }
  return [...new Set([...acts,...GENERIC_ACTS])];
}

// The EMHC speaks one line at Mass, so its own lines offer nothing else to choose from (GIRM 161).
const EXTRA_SAY_DISTRACTORS={E:['Receive the Body of Christ.','This is the Body of Christ.','Amen.']};
// The same gesture has several names, for example "profound bow" and "bows to the altar" (GIRM 274-275), so another name for
// what is right is never offered as a wrong answer. What others do ("... while all kneel") does not count.
const SAME_GESTURE=[/\bgenuflects?\b/,/\bbows?\b/,/^kneels\b/,/\bsits\b/,/\brings the bell\b/,/\bincenses the altar\b/,/\bhands extended\b|\bextends (his )?hands\b/];
function sameGesture(a,b){
  const own=text=>String(text).split(' while ')[0];
  return SAME_GESTURE.some(gesture=>gesture.test(own(a))&&gesture.test(own(b)));
}
function pickDistractors(correct,pool,count,random,avoid=[]){
  const banned=new Set([correct,...avoid].map(x=>String(x).toLowerCase()));
  const result=[];
  for(const item of shuffled([...new Set(pool)],random)){
    if(result.length>=count)break;
    if(banned.has(String(item).toLowerCase()))continue;
    banned.add(String(item).toLowerCase());
    result.push(item);
  }
  return result;
}

function decisionTimer(level,kind){
  if(level!=='timed')return 0;
  return {move:12,act:10,say:14,posture:8,cue:10,nudge:12,task:12,place:12}[kind]||12;
}

// Turns one duty into a decision for the chosen level.
function buildDecision(duty,level,seed=1,allDuties=[]){
  const random=seededRandom(seed+'|'+duty.id);
  const rules=GAME_LEVELS[level]||GAME_LEVELS.choice;
  const prompt={move:'Where do you go now?',act:'What do you do now?',say:duty.role==='PEW'?'What do you say or sing now?':'What do you say now?',posture:'What posture now?'}[duty.type];
  // What the same person does at about the same moment, or is still doing, is not a wrong answer either.
  const simultaneous=allDuties.filter(d=>d.step===duty.step&&d.type===duty.type&&(Math.abs(d.t-duty.t)<.12||d.type==='act'&&d.t<duty.t&&d.end>duty.t)).map(d=>d.answer);
  const decision={id:duty.id,kind:duty.type,duty,prompt,correct:duty.answer,timer:decisionTimer(level,duty.type),ref:duty.ref,title:duty.title,level,attempts:rules.attempts,input:'options',options:[]};
  const want=rules.options?rules.options-1:0;
  let distractors=[];
  if(duty.type==='move'){
    decision.target=duty.to;
    const altarFamily=new Set(['altar','altarP','altarD','altarFront','altarRight','altarLeft']);
    const near=PLACE_DISTRACTORS.map(id=>GAME_PLACES.find(p=>p.id===id)).filter(p=>p&&p.id!==duty.place&&distance(p.at,duty.to)>100&&
      !(altarFamily.has(duty.place)&&altarFamily.has(p.id))&&!(duty.to[1]<232&&distance(duty.to,[500,140])<140&&altarFamily.has(p.id)));
    distractors=shuffled(near,random).slice(0,want).map(p=>({label:p.name,at:p.at}));
    if(level==='expert')decision.input='floor';
  }else if(duty.type==='homily'){
    decision.kind='move';
    decision.prompt='Where will you preach the homily? Either place is permitted.';
    decision.targets=duty.targets;
    decision.target=AMBO;
    decision.correctValues=['the ambo',"the celebrant's chair"];
    decision.options=[{label:'the ambo',at:AMBO,correct:true},{label:"the celebrant's chair",at:CHAIR,correct:true}];
    if(level==='expert')decision.input='floor';
    return decision;
  }else if(duty.type==='posture'){
    distractors=['stand','sit','kneel'].filter(x=>x!==duty.answer).slice(0,Math.min(2,want)).map(label=>({label}));
  }else if(duty.type==='say'){
    const sayRole=GAME_ROLES[duty.role]?.sayRole||duty.role;
    const pool=sayPool(sayRole).filter(l=>Math.abs(l.step-duty.step)<=6).map(l=>l.text);
    distractors=pickDistractors(duty.answer,pool.length>3?pool:sayPool(sayRole).map(l=>l.text),want,random,simultaneous).map(label=>({label}));
    if(distractors.length<want)distractors.push(...pickDistractors(duty.answer,EXTRA_SAY_DISTRACTORS[sayRole]||[],want-distractors.length,random,[...simultaneous,...distractors.map(d=>d.label)]).map(label=>({label})));
    if(level==='expert')decision.input='book';
  }else{
    const actor=GAME_ROLES[duty.role]?.actor||duty.role;
    const right=[duty.answer,...simultaneous,...(duty.alsoRight||[])];
    const pool=actPool(actor).filter(text=>!right.some(name=>sameGesture(name,text)));
    if(level==='expert'){
      decision.input='palette';
      distractors=pickDistractors(duty.answer,pool,11,random,simultaneous).map(label=>({label}));
    }else distractors=pickDistractors(duty.answer,pool,want,random,simultaneous).map(label=>({label}));
    if(duty.alsoRight&&!isGuided(level)){
      // Another right answer takes the place of a wrong one.
      distractors=[...duty.alsoRight.map(label=>({label,correct:true})),...distractors.slice(duty.alsoRight.length)];
      decision.correctValues=[duty.answer,...duty.alsoRight];
      decision.explain='Right here: '+decision.correctValues.join(', or ')+'.';
    }
  }
  const correctOption={label:duty.answer,correct:true,...(duty.type==='move'?{at:duty.to}:{})};
  decision.options=isGuided(level)?[correctOption]:shuffled([correctOption,...distractors.map(d=>({correct:false,...d}))],random);
  if(duty.type==='posture'){
    const right=duty.also||[duty.answer];
    if(!isGuided(level))decision.options=['stand','sit','kneel'].map(label=>({label,correct:right.includes(label)}));
    if(duty.also){
      decision.correctValues=right;
      decision.explain='The people may '+right.join(' or ')+' throughout.';
    }
  }
  return decision;
}

const MOVE_TOLERANCE=45;
function checkAnswer(decision,answer){
  if(decision.kind==='move'&&Array.isArray(answer)){
    return (decision.targets||[decision.target]).some(target=>distance(answer,target)<=MOVE_TOLERANCE);
  }
  if(decision.correctValues)return decision.correctValues.includes(answer);
  if(decision.kind==='cue'||decision.kind==='nudge')return decision.correctRoles.includes(answer);
  if(decision.kind==='task'&&decision.validIds)return decision.validIds.includes(answer);
  if(decision.kind==='place'){
    if(Array.isArray(answer))return decision.places.some(id=>{const p=GAME_PLACES.find(x=>x.id===id);return p&&distance(answer,p.at)<=Math.max(p.r,35);});
    return decision.places.includes(answer)||decision.options.some(o=>o.correct&&o.label===answer);
  }
  if(decision.kind==='pew')return Array.isArray(answer)&&inPews(answer);
  return String(answer).trim().toLowerCase()===String(decision.correct).trim().toLowerCase();
}

const SCORE_RULES={first:100,retry:40,expert:150,expertRetry:60,timeBonus:50,nudge:80,lateNudge:0,wrongNudge:-20};
function createScoreboard(){
  return {points:0,possible:0,skipped:0,decisions:0,correct:0,firstTry:0,wrong:0,timeouts:0,lapsesCaught:0,lapsesMissed:0,log:[]};
}
// One finished decision. attempt is 1-based; remaining is the timer fraction left (0-1).
function scoreDecision({level,correct,attempt=1,remaining=0,timedOut=false}){
  if(timedOut||!correct)return 0;
  const expert=level==='expert';
  let points=attempt<=1?(expert?SCORE_RULES.expert:SCORE_RULES.first):(expert?SCORE_RULES.expertRetry:SCORE_RULES.retry);
  if(level==='timed'&&attempt<=1)points+=Math.round(SCORE_RULES.timeBonus*Math.max(0,Math.min(1,remaining)));
  if(isGuided(level))points=Math.round(points/4);
  return points;
}
function maxScore(level){
  const base=level==='expert'?SCORE_RULES.expert:SCORE_RULES.first;
  return isGuided(level)?Math.round(base/4):base+(level==='timed'?SCORE_RULES.timeBonus:0);
}
// The most a decision can bring. One with its own scoring, like the pack-away checklist, says so in `possible`.
function maxPoints(decision){
  if(decision.noScore)return 0;
  return decision.possible??(decision.kind==='nudge'?SCORE_RULES.nudge:maxScore(decision.level));
}
function recordResult(board,decision,result){
  const points=decision.kind==='nudge'
    ?(result.correct?SCORE_RULES.nudge:0)
    :scoreDecision({level:decision.level,...result});
  board.points+=points;
  board.possible+=maxPoints(decision);
  board.decisions++;
  if(result.correct){board.correct++;if((result.attempt||1)<=1)board.firstTry++;}
  else if(result.timedOut)board.timeouts++;
  else board.wrong++;
  if(decision.kind==='nudge'){if(result.correct)board.lapsesCaught++;else board.lapsesMissed++;}
  board.log.push({id:decision.id,title:decision.title,kind:decision.kind,prompt:decision.prompt,correct:result.correct,answer:result.answer,expected:decision.correct,ref:decision.ref,points,timedOut:!!result.timedOut,attempt:result.attempt||1});
  return points;
}
function penalise(board,points,reason,ref){
  board.points+=points;
  board.log.push({title:reason,kind:'penalty',correct:false,points,ref});
}
// A duty done for the player while questions were off.
function recordSkipped(board,decision){board.skipped+=maxPoints(decision);}
// The percentage is of the whole celebration: what was done for the player counts as not answered, at its full worth.
function gradeBoard(board){
  const possible=board.possible+board.skipped;
  const percent=possible?Math.max(0,Math.round(board.points/possible*100)):0;
  const verdict=percent>=90?'Exemplary: ready to serve at a solemn Mass.':percent>=75?'Well done: a few points to revise.':percent>=50?'Good start: practise the marked steps.':'Keep practising with Guided involvement.';
  return {percent,verdict};
}

// NPC lapses that a Priest, Deacon or M.C. must notice and correct.
const LAPSE_COUNTS={watch:0,guided:2,choice:3,timed:3,expert:4};
function lapseCandidates(playerRole,visible,steps=STEPS){
  const roles=['D','S','X','C1','C2','T','MB','CB','L','L2','Ps','U','E'].filter(r=>visible.has(r)&&r!==playerRole);
  const result=[];
  for(const role of roles){
    for(const duty of deriveDuties(role,steps)){
      if(duty.type==='say'||duty.text==='kneels'||/^kneels/.test(duty.text))continue;
      if(duty.key===0||duty.key===40||duty.key===1)continue;
      result.push({...duty,role});
    }
  }
  return result.sort((a,b)=>a.step-b.step||a.t-b.t);
}
function planLapses({playerRole,level='choice',enabled=true,seed=1,visible,steps=STEPS,avoid=[]}){
  if(!enabled||GAME_LEVELS[level]?.watch||!GAME_ROLES[playerRole]?.nudges)return [];
  const random=seededRandom('lapse|'+seed);
  const avoidIds=new Set(avoid.map(d=>d.step+':'+d.t.toFixed(3)));
  const pool=lapseCandidates(playerRole,visible,steps).filter(d=>!avoidIds.has(d.step+':'+d.t.toFixed(3)));
  const count=Math.min(pool.length,(LAPSE_COUNTS[level]??3)+(playerRole==='MC'?2:0));
  const chosen=[];
  for(let n=0;n<count;n++){
    const from=Math.floor(n*pool.length/count), to=Math.floor((n+1)*pool.length/count);
    const options=pool.slice(from,to).filter(d=>!chosen.some(c=>Math.abs(c.step-d.step)<2));
    if(!options.length)continue;
    const duty=options[Math.floor(random()*options.length)];
    const kind=playerRole==='MC'&&chosen.length%2===1?'wrong':'missed';
    chosen.push({id:'lapse:'+duty.id,role:duty.role,step:duty.step,key:duty.key,t:duty.t,kind,duty,ref:duty.ref,title:duty.title,
      wrongAction:kind==='wrong'?'sits down instead':'looks away',
      expected:duty.text});
  }
  return chosen;
}
function lapseRecoverySeconds(level){
  return {watch:0,guided:0,choice:20,timed:12,expert:20}[level]??20;
}
function nudgeDecision(lapse,level,visible){
  const correctRoles=lapse.role==='C1'||lapse.role==='C2'?[lapse.role]:[lapse.role];
  const ministers=[...visible].filter(r=>!['P','ppl','G1','G2'].includes(r));
  return {id:lapse.id,kind:'nudge',prompt:'Who needs a reminder? Due now: '+lapse.expected+'.',correctRoles,correct:ROLE_NAMES[lapse.role],
    ref:lapse.ref,title:lapse.title,level,timer:lapseRecoverySeconds(level),attempts:3,input:level==='expert'?'figure':'options',
    options:ministers.map(r=>({label:ROLE_NAMES[r]+(ministers.filter(o=>ROLE_NAMES[o]===ROLE_NAMES[r]).length>1?' '+(ministers.filter(o=>ROLE_NAMES[o]===ROLE_NAMES[r]).indexOf(r)+1):''),role:r,correct:correctRoles.includes(r)})),lapse};
}

// The M.C. cues ministers before their duties.
function deriveCues(visible,steps=STEPS,detail='key'){
  const roles=['D','S','X','C1','C2','T','MB','CB','L','L2','Ps','U','E'].filter(r=>visible.has(r));
  const all=[];
  for(const role of roles){
    for(const duty of deriveDuties(role,steps)){
      if(duty.type==='say'||/^kneels/.test(duty.text)||duty.text==='profound bow'||duty.text===TABERNACLE_REVERENCE||duty.text==='bows')continue;
      if(duty.key===40)continue;
      all.push({...duty,role});
    }
  }
  all.sort((a,b)=>a.step-b.step||a.t-b.t);
  const cues=[];
  for(const duty of all){
    const same=cues.find(c=>c.step===duty.step&&Math.abs(c.t-duty.t)<.04&&c.type===duty.type&&describeCue(c)===describeCue(duty));
    // Several may set out at the same moment, but only those who go to the place that was named are right.
    if(same){if(!same.correctRoles.includes(duty.role))same.correctRoles.push(duty.role);continue;}
    if(detail==='key'&&cues.some(c=>c.step===duty.step)&&
      !(duty.key===20&&/incenses the Priest/.test(duty.text)))continue;
    cues.push({...duty,correctRoles:[duty.role]});
  }
  return cues;
}
function describeCue(duty){
  if(duty.type==='move')return 'Someone must now go to '+placeFor(duty.to,duty.role).name.replace('your own seat','their seat')+'.';
  return 'Due now: "'+duty.text+'".';
}
function cueDecision(cue,level,visible,seed=1){
  const random=seededRandom('cue|'+seed+'|'+cue.id);
  const ministers=[...visible].filter(r=>!['P','ppl','G1','G2'].includes(r));
  let options=ministers.map(r=>({label:ROLE_NAMES[r]+(r.startsWith('C')?' ('+r+')':''),role:r,correct:cue.correctRoles.includes(r)}));
  if(isGuided(level))options=options.filter(o=>o.correct).slice(0,1);
  else if(level!=='expert'){
    const right=options.filter(o=>o.correct).slice(0,1);
    options=shuffled([...right,...shuffled(options.filter(o=>!o.correct),random).slice(0,3)],random);
  }
  return {id:'cue:'+cue.id,kind:'cue',prompt:'Cue the right minister. '+describeCue(cue),correctRoles:cue.correctRoles,correct:cue.correctRoles.map(r=>ROLE_NAMES[r]).join(' or '),
    ref:cue.ref,title:cue.title,level,timer:decisionTimer(level,'cue'),attempts:GAME_LEVELS[level].attempts,input:level==='expert'?'figure':'options',options,duty:cue};
}

// Sacristan: items to set out before Mass (GIRM 105, 117-118) and to put away after it.
function sacristanSetup(options,team=serverTeam(options.serverCount)){
  const has=r=>team.includes(r);
  const ep=options.eucharisticPrayer||'II';
  const items=[
    {id:'altarCloth',name:'White cloth on the altar',place:'altar',needed:!options.goodFriday,trap:!!options.goodFriday,ref:options.goodFriday?'Roman Missal, Friday of the Passion of the Lord, n. 3':'GIRM 117, 304',reason:options.goodFriday?'The altar is completely bare at the start: without a cross, candles or cloths.':undefined},
    {id:'altarClothGF',name:'White altar cloth folded on the credence, spread just before Communion',place:'credence',needed:!!options.goodFriday,ref:'Roman Missal, Friday of the Passion of the Lord, n. 22',reason:'A cloth is spread on the altar, with the corporal and the Missal, only when the Blessed Sacrament is brought back.'},
    {id:'altarCandles',name:'Candles on or near the altar, lit',place:'altar',needed:!options.goodFriday,trap:!!options.goodFriday,ref:options.goodFriday?'Roman Missal, Friday of the Passion of the Lord, n. 3':'GIRM 117, 307',reason:options.goodFriday?'The altar is completely bare at the start: without a cross, candles or cloths.':undefined},
    {id:'altarCross',name:'Cross set up on its stand near the altar',place:['crossStand','altar'],needed:!has('X')&&!options.goodFriday,ref:'GIRM 117, 122, 308',reason:'Without a cross-bearer the cross is already in place beside the altar.'},
    {id:'procCross',name:'Processional cross ready in the sacristy',place:'sacristy',needed:has('X')&&!options.goodFriday,ref:'GIRM 120b, 122',reason:'It is carried in the procession and then placed near the altar.'},
    {id:'procCandles',name:options.goodFriday?'Two candles ready in the sacristy to accompany the Cross':'Two processional candles ready, lit',place:'sacristy',needed:has('C1'),ref:options.goodFriday?'Roman Missal, Friday of the Passion of the Lord, n. 15':'GIRM 117, 120b',reason:options.goodFriday?'The ministers enter in silence; the candles accompany the veiled Cross for the Showing.':undefined},
    {id:'gospels',name:'Book of the Gospels ready for the procession',place:'sacristy',needed:!options.goodFriday&&(options.deacon||options.lector&&options.lectorProcession),ref:'GIRM 117, 120d, 172, 194',reason:'Carried by the Deacon (or by a lector who joins the procession if there is no Deacon).'},
    {id:'gospelsAltar',name:'Book of the Gospels placed on the altar',place:'altar',needed:!options.goodFriday&&!options.deacon&&!(options.lector&&options.lectorProcession),ref:'GIRM 117',reason:'With nobody to carry it, it may be placed on the altar beforehand.'},
    {id:'lectionary',name:'Lectionary on the ambo, marked',place:'ambo',needed:true,ref:'GIRM 118b'},
    {id:'faithfulCandles',name:'Candles for the faithful, given out at the door as people arrive',place:['procession','stoup'],needed:!!options.candlemas,ref:'Roman Missal, Presentation of the Lord, nn. 2, 13',reason:'The faithful hold them, lit, for the blessing and the procession.'},
    {id:'palms',name:'Branches of palm (or other trees) for the faithful and ministers, with holy water ready',place:['procession','stoup'],needed:!!options.palmSunday,ref:'Roman Missal, Palm Sunday, nn. 2, 13',reason:'The faithful hold them for the blessing and the procession.'},
    {id:'passionTexts',name:'Passion narrative marked in the Lectionary or Passion booklets',place:'ambo',needed:!!options.palmSunday||!!options.goodFriday,ref:options.goodFriday?'Roman Missal, Friday of the Passion of the Lord, n. 9':'Roman Missal, Palm Sunday, n. 21',reason:'The Passion is proclaimed in parts at the ambo.'},
    {id:'ashes',name:'Vessel of ashes (from last year\u2019s blessed palms)',place:'credence',needed:!!options.ashWednesday,ref:'Roman Missal, Ash Wednesday',reason:'The Priest blesses them after the Homily and gives them to the faithful.'},
    {id:'pitcherBasin',name:'Pitcher of water, basin and towels for the Washing of Feet (Mandatum)',place:'credence',needed:!!options.holyThursday,ref:'Roman Missal, Holy Thursday, n. 11',reason:'The Priest washes the feet of the chosen faithful after the Homily.'},
    {id:'gremialTowel',name:'Linen gremial or towel for the Priest during the Mandatum',place:'sacristy',needed:!!options.holyThursday,ref:'Roman Missal, Holy Thursday, n. 11; custom',reason:'The Priest puts aside his chasuble and puts on the towel.'},
    {id:'humeralVeil',name:'White humeral veil for the transfer of the Most Blessed Sacrament',place:'credence',needed:!!options.holyThursday||!!options.goodFriday,ref:options.goodFriday?'Roman Missal, Friday of the Passion of the Lord, n. 22':'Roman Missal, Holy Thursday, n. 37',reason:options.goodFriday?'The Deacon or the Priest wears it when he brings the Blessed Sacrament back to the altar for Communion.':'The Priest wears it when carrying the ciborium to the Altar of Repose.'},
    {id:'veiledCross',name:'Crucifix draped in a violet veil (ready for the Adoration of the Holy Cross)',place:'sacristy',needed:!!options.goodFriday,ref:'Roman Missal, Friday of the Passion of the Lord, n. 15',reason:'The Cross is brought in procession from the sacristy for the Ostensio Crucis.'},
    {id:'commCandles',name:'Two candlesticks for Communion from the Altar of Repose',place:'credence',needed:!!options.goodFriday,ref:'Roman Missal, Friday of the Passion of the Lord, n. 21'},
    {id:'ciboriumRepose',name:'Additional altar breads consecrated for Communion on Good Friday',place:options.giftsProcession?'giftTable':'credence',needed:!!options.holyThursday,ref:'Roman Missal, Holy Thursday, n. 2',reason:'Enough hosts must be consecrated for Communion today and tomorrow; the tabernacle was completely empty.'},
    {id:'proclamation',name:'Text of the Christmas Proclamation (Roman Martyrology) for the cantor',place:'ambo',needed:!!options.nativity,ref:'Martyrologium Romanum, 25 December; Directory on Popular Piety 111',reason:'The cantor sings it at the ambo before Mass begins.'},
    {id:'missal',name:'Roman Missal marked ('+(options.candlemas?'rite of the candles, ':'')+(options.palmSunday?'commemoration of the entrance, ':'')+(options.ashWednesday?'blessing of ashes, ':'')+(options.holyThursday?'Evening Mass of the Lord\u2019s Supper, Mandatum, proper Roman Canon, ':'')+(options.goodFriday?'Celebration of the Passion of the Lord, Passion of St John, Solemn Intercessions, Adoration of the Cross, Communion, ':'')+(options.funeral?'Mass for the Dead, reception and final commendation, ':'')+(options.goodFriday?'Prayer after Communion, Prayer over the People':'Collect, Preface, EP '+ep+(options.solemnBlessing?', Solemn Blessing':''))+')',place:['credence','chair','bookStand'],needed:true,ref:'GIRM 118a'},
    {id:'chalice',name:'Chalice with purificator, paten and pall',place:'credence',needed:!options.goodFriday,ref:'GIRM 118c'},
    {id:'corporal',name:'Corporal',place:'credence',needed:true,ref:'GIRM 118c; Roman Missal, Friday of the Passion of the Lord, n. 21'},
    {id:'water',name:'Cruet of water',place:'credence',needed:!options.goodFriday,ref:'GIRM 118c'},
    {id:'lavabo',name:'Lavabo bowl, jug and towel',place:'credence',needed:!options.goodFriday,ref:'GIRM 118c'},
    {id:'commPlate',name:'Communion plate for the faithful',place:'credence',needed:true,ref:'GIRM 118c'},
    {id:'wine',name:'Cruet of wine',place:options.giftsProcession?'giftTable':'credence',needed:!options.goodFriday,ref:options.giftsProcession?'GIRM 73, 118c':'GIRM 118c',reason:options.giftsProcession?'The faithful bring it up in the procession of the gifts.':'No procession of the gifts today.'},
    {id:'ciborium',name:'Ciborium with altar breads',place:options.giftsProcession?'giftTable':'credence',needed:!options.goodFriday,ref:options.giftsProcession?'GIRM 73, 118c':'GIRM 118c'},
    {id:'emhcVessel',name:'Additional ciborium for the authorised EMHC',place:'credence',needed:!!options.emhc,ref:'GIRM 118c, 162'},
    {id:'collectionBasket',name:'Collection basket ready for the usher',place:'giftTable',needed:!!options.collection,ref:'GIRM 105c; Roman Missal (Holy Land collection)'},
    {id:'chalice2',name:'Second chalice for Communion under both kinds',place:'credence',needed:!!options.bothKinds,ref:'GIRM 118c, 285a'},
    {id:'aspersory',name:'Holy-water vessel and sprinkler',place:options.candlemas||options.palmSunday?'procession':'credence',needed:options.introductory==='sprinkling'||!!options.candlemas||!!options.ashWednesday||!!options.palmSunday,
      ref:options.candlemas?'Roman Missal, Presentation of the Lord, n. 5':options.palmSunday?'Roman Missal, Palm Sunday, n. 6':options.ashWednesday?'Roman Missal, Ash Wednesday':'GIRM 51; Missal App. II',reason:options.candlemas?'The candles are blessed and sprinkled at the back of the church.':options.palmSunday?'The branches are blessed and sprinkled at the back of the church.':options.ashWednesday?'The Priest sprinkles the ashes with holy water.':undefined},
    {id:'thurible',name:'Thurible with lit charcoal, and boat with incense',place:'sacristy',needed:!!options.incense,ref:'GIRM 120a, 276'},
    {id:'altarBell',name:'Altar bell at the sanctuary step',place:'sanctuaryStep',needed:!(options.holyThursday||options.goodFriday)&&!!(options.bells.epiclesis||options.bells.elevation),ref:'GIRM 150 (local custom)'},
    {id:'sacristyBell',name:'Sacristy bell by the door',place:'sacristy',needed:!(options.holyThursday||options.goodFriday)&&!!options.bells.start,ref:'Local custom'},
    {id:'vestP',name:'Vestments for the Priest (alb, stole, chasuble)',place:'sacristy',needed:true,ref:'GIRM 337'},
    {id:'vestD',name:'Vestments for the Deacon (alb, stole, dalmatic)',place:'sacristy',needed:!!options.deacon,ref:'GIRM 338'},
    {id:'insignia',name:'The Bishop\u2019s mitre and pastoral staff',place:'sacristy',needed:!!options.bishop,ref:'Pontificales ritus 18-19; CB 128',reason:'The Bishop vests in the sacristy and wears them in the procession.'},
    {id:'vimps',name:'Two vimps for the mitre- and crozier-bearers',place:'sacristy',needed:!!options.bishop,ref:'Custom (Elliot, Ceremonies Explained for Servers)',reason:'The bearers hold the insignia through the vimps, not with bare hands.'},
    {id:'chrism',name:'Vessel of holy chrism (from the ambry)',place:options.baptism?'font':'credence',needed:!!options.confirmation||!!options.baptism,ref:options.baptism?'Ordo Baptismi Parvulorum 62':'Ordo Confirmationis 19, 26',reason:options.baptism?'The celebrant anoints the crown of the child\u2019s head after the baptism.':'The Deacon brings it to the Bishop for the anointing.'},
    {id:'oilCat',name:'Oil of catechumens (from the ambry)',place:'font',needed:!!options.baptism,ref:'Ordo Baptismi Parvulorum 50',reason:'The child is anointed on the breast after the prayer of exorcism.'},
    {id:'fontWater',name:'Water in the font, and a towel',place:'font',needed:!!options.baptism,ref:'Ordo Baptismi Parvulorum 18-20; 25; 53-54; 60'},
    {id:'garment',name:'White garment for the child',place:'font',needed:!!options.baptism,ref:'Ordo Baptismi Parvulorum 63'},
    {id:'bcandle',name:'Baptismal candle, with the paschal candle lit beside the font',place:'font',needed:!!options.baptism,ref:'Ordo Baptismi Parvulorum 64; Roman Missal, Pentecost Sunday rubric',reason:'The godparent lights the child\u2019s candle from the paschal candle.'},
    {id:'register',name:'Baptismal register and certificate',place:'sacristy',needed:!!options.baptism,ref:'CIC 877 §1'},
    {id:'funeralWater',name:'Holy-water vessel and sprinkler for the reception of the body',place:'procession',needed:!!options.funeral,ref:options.rite==='funeral'?'Order of Christian Funerals 185':'Order of Christian Funerals 160',reason:'The Priest sprinkles the coffin at the door, recalling Baptism; it is used again at the commendation.'},
    {id:'funeralPall',name:'White funeral pall, folded',place:'procession',needed:!!options.funeral,ref:(options.rite==='funeral'?'Order of Christian Funerals 186':'Order of Christian Funerals 161')+', 38',reason:'The family or the ministers place it on the coffin after the sprinkling.'},
    {id:'paschalFuneral',name:'Paschal candle on its stand by the place for the coffin, lit',place:'coffinPlace',needed:!!options.funeral,ref:'Order of Christian Funerals 35',reason:'The coffin is placed near it, a sign of Christ\u2019s victory over death.'},
    {id:'funeralVest',name:'Violet (or white or black) vestments for the Priest'+(options.deacon?' and Deacon':''),place:'sacristy',needed:!!options.funeral,ref:'Order of Christian Funerals 39; GIRM 346d'},
    {id:'chrismWash',name:'Water, basin and towel (with lemon and bread, by custom) for the Bishop to wash his hands',place:'credence',needed:!!options.confirmation,ref:'Ordo Confirmationis 19, 29; custom'},
    {id:'vestS',name:'Albs or cassock and surplice for '+team.length+' altar server'+(team.length===1?'':'s'),place:'sacristy',needed:team.length>0,ref:'GIRM 339'},
    {id:'lamp',name:'Sanctuary lamp burning before the tabernacle',place:'tabernacle',needed:!options.holyThursday&&!options.goodFriday,ref:'GIRM 316; Roman Missal, Holy Thursday, n. 2; Good Friday, n. 1',reason:options.goodFriday?'On Good Friday the main tabernacle is completely empty and open, and the sanctuary lamp is extinguished.':options.holyThursday?'On Holy Thursday the main tabernacle is entirely empty beforehand.':'The sanctuary lamp burns while the Blessed Sacrament is reserved.'},
    {id:'hosts',name:'Bring consecrated hosts out of the tabernacle onto the altar',place:'altar',needed:false,trap:true,ref:'GIRM 85',reason:'Not a sacristan task, and the faithful should ideally receive hosts consecrated at the same Mass.'}
  ];
  return items.map(item=>({...item,places:[].concat(item.place)}));
}
// Leftover holy water is never sent into the sewer. No single law gives the place, but blessed things are treated
// with reverence (CIC 1171), and the sacrarium is the basin whose drain runs into the earth (GIRM 334).
const HOLY_WATER_REF='Custom for blessed things; cf. CIC 1171, GIRM 334';
const HOLY_WATER_WHY='Holy water is blessed, so it goes back to the earth: into the garden, or into the sacrarium, the basin whose drain runs into the ground.';
function sacristanPackAway(options,team=serverTeam(options.serverCount)){
  const has=r=>team.includes(r);
  return [
    {id:'candlesOut',name:'Extinguish the altar candles',place:'altar',needed:true,ref:'Judgement call (after the ministers leave)'},
    {id:'procBack',name:'Return the processional cross and candles to the sacristy',place:'sacristy',needed:(has('X')||has('C1'))&&!options.goodFriday,ref:'GIRM 105'},
    {id:'booksBack',name:'Return the Missal, Lectionary and Book of the Gospels',place:'sacristy',needed:true,ref:'GIRM 105'},
    {id:'vessels',name:options.goodFriday?'Wash the Communion plate (no chalice or paten was used today)':'Wash the chalice, paten and ciborium (already purified at Mass)',place:'sacristy',needed:true,ref:options.goodFriday?'Roman Missal, Friday of the Passion of the Lord, nn. 21, 29':'GIRM 163, 183, 279'},
    {id:'linens',name:'Purificators, corporal and towel to the linen basket',place:'sacristy',needed:true,ref:'GIRM 105'},
    {id:'cruets',name:'Rinse and put away the cruets',place:'sacristy',needed:!options.goodFriday,ref:'GIRM 105'},
    {id:'thuribleOut',name:'Empty the thurible safely into the sand or ash bucket',place:'sacristy',needed:!!options.incense,ref:'Judgement call (fire safety)'},
    {id:'aspersoryBack',name:'Pour the leftover holy water into the garden or the sacrarium, then put the vessel and sprinkler away',place:'sacristy',needed:options.introductory==='sprinkling'||!!options.candlemas||!!options.ashWednesday||!!options.palmSunday,ref:HOLY_WATER_REF,reason:HOLY_WATER_WHY},
    {id:'palmsAway',name:'Clear and store leftover blessed palms reverently',place:'sacristy',needed:!!options.palmSunday,ref:'Judgement call (custom for blessed things)'},
    {id:'ashesAway',name:'Dispose of leftover blessed ashes reverently (into the earth or the sacrarium)',place:'sacristy',needed:!!options.ashWednesday,ref:'Judgement call (custom for blessed things)'},
    {id:'stripAltarLinens',name:'Altar cloths and frontals removed in silence after the stripping of the altar',place:'sacristy',needed:!!options.holyThursday||!!options.goodFriday,ref:options.goodFriday?'Roman Missal, Friday of the Passion of the Lord, n. 33':'Roman Missal, Holy Thursday, n. 41',reason:options.goodFriday?'After the celebration the altar is stripped, but the Cross remains with two or four candlesticks.':undefined},
    {id:'basinBack',name:'Wash, dry and store the pitcher, basin and towels used for the Mandatum',place:'sacristy',needed:!!options.holyThursday,ref:'GIRM 105'},
    {id:'emptyStoups',name:'Empty the holy-water stoups for the Triduum into the garden or the sacrarium',place:'sacristy',needed:!!options.holyThursday,ref:'Custom (Paschale Solemnitatis); cf. CIC 1171, GIRM 334',reason:HOLY_WATER_WHY},
    {id:'crossPlaced',name:'Leave the Holy Cross on or near the altar between the two candles',place:'altar',needed:!!options.goodFriday,ref:'Roman Missal, Friday of the Passion of the Lord, n. 33',reason:'The Cross remains with candles for prayer and veneration throughout the remainder of the day.'},
    {id:'bellBack',name:'Put the altar bell away',place:'sacristy',needed:!(options.holyThursday||options.goodFriday)&&!!(options.bells.epiclesis||options.bells.elevation),ref:'GIRM 105'},
    {id:'chrismBack',name:'Return the holy chrism to the ambry',place:'sacristy',needed:!!options.confirmation||!!options.baptism,ref:options.baptism?'Custom':'Ordo Confirmationis 19; custom',reason:'The holy oils are kept locked and safe.'},
    {id:'oilCatBack',name:'Return the oil of catechumens to the ambry',place:'sacristy',needed:!!options.baptism,ref:'Custom',reason:'The holy oils are kept locked and safe.'},
    {id:'paschalOut',name:options.funeral?'Extinguish the paschal candle and return it to the font':'Extinguish the paschal candle by the font',place:options.funeral?'coffinPlace':'font',needed:!!options.baptism||!!options.funeral,ref:'Judgement call (after the ministers leave)'},
    {id:'pallAway',name:'Fold the white pall, and pour the leftover holy water into the garden or the sacrarium',place:'sacristy',needed:!!options.funeral,ref:HOLY_WATER_REF,reason:HOLY_WATER_WHY},
    {id:'giftTable',name:'Clear the gift table',place:'giftTable',needed:!!options.giftsProcession,ref:'GIRM 105'},
    {id:'vestments',name:'Hang up the vestments',place:'sacristy',needed:true,ref:'GIRM 105'},
    {id:'dustCover',name:'Put the dust cover on the altar cloth',place:'altar',needed:!options.holyThursday&&!options.goodFriday,trap:!!options.holyThursday||!!options.goodFriday,ref:'Local custom; Roman Missal, Holy Thursday, n. 41; Good Friday, n. 33',reason:(options.holyThursday||options.goodFriday)?'The altar remains stripped and bare after the service.':'The dust cover protects the altar cloth.'},
    {id:'lampOut',name:'Extinguish the sanctuary lamp',place:'tabernacle',needed:!!options.holyThursday||!!options.goodFriday,trap:!options.holyThursday&&!options.goodFriday,ref:'Roman Missal, Holy Thursday, n. 42; Good Friday, n. 1',reason:(options.holyThursday||options.goodFriday)?'The main tabernacle remains empty and open, and the sanctuary lamp is extinguished.':'It burns permanently while the Blessed Sacrament is reserved.'},
    {id:'hostsAway',name:'Move the remaining hosts into the tabernacle yourself',place:'tabernacle',needed:false,trap:true,ref:'GIRM 163',reason:'The Priest or Deacon reserves the Blessed Sacrament during Mass.'},
    {id:'pourAway',name:'Pour the remaining Precious Blood down the sink',place:'sacristy',needed:false,trap:true,ref:'GIRM 163, 182',reason:'What remains is consumed at the altar, never poured away.'},
    {id:'holyWaterSink',name:'Tip leftover holy water down the sink',place:'sacristy',needed:false,trap:true,ref:HOLY_WATER_REF,reason:HOLY_WATER_WHY},
    {id:'charcoalBin',name:'Tip the lit charcoal into the rubbish bin',place:'sacristy',needed:false,trap:true,ref:'Judgement call (fire safety)',reason:'Lit charcoal goes into a sand or ash bucket.'}
  ].map(item=>({...item,places:[].concat(item.place)}));
}
// Sacristan training: opening a locked church before anyone else arrives. The order is common
// parish practice (judgement call): in through the sacristy, then the main doors from inside.
const SACRISTAN_ARRIVAL=[1320,260];
const CUPBOARD=[1180,190];
function sacristanOpening(){
  const ref='Judgement call (common parish practice; GIRM 105)';
  const place=id=>GAME_PLACES.find(p=>p.id===id);
  const opt=(id,correct)=>({label:place(id).name,correct,at:place(id).at});
  return [
    {id:'unlock',kind:'place',prompt:'You are the first to arrive and the church is locked. Which door do you unlock?',ref,places:['sacristyDoor'],target:place('sacristyDoor').at,correct:place('sacristyDoor').name,
      explain:'Let yourself in by the sacristy; the main doors are opened from inside.',options:[opt('sacristyDoor',true),opt('outside',false),opt('door',false)]},
    {id:'enter',kind:'place',prompt:'The sacristy door is open. Where do you go?',ref,places:['sacristy'],target:SACRISTY,correct:place('sacristy').name,
      options:[opt('sacristy',true),opt('altar',false),opt('ambo',false)]},
    {id:'lights',kind:'task',prompt:'You are in the sacristy. What do you do first?',ref:'GIRM 316; judgement call',correct:'Switch on the lights and check the sanctuary lamp is burning',
      explain:'The sanctuary lamp burns while the Blessed Sacrament is reserved; if it has gone out, relight it.',
      options:['Switch on the lights and check the sanctuary lamp is burning','Ring the sacristy bell','Light the altar candles straight away'].map((label,i)=>({label,correct:i===0}))},
    {id:'openMain',kind:'place',prompt:'Now open the main doors so the faithful can come in.',ref,places:['mainDoors'],target:place('mainDoors').at,correct:place('mainDoors').name,
      explain:'From inside, so the church is never left open and empty.',options:[opt('mainDoors',true),opt('outside',false),opt('credence',false)]}
  ];
}
// Order for taking things out of the cupboard: vestments first (they stay in the sacristy),
// then the altar, then the credence and the rest. Items not needed stay in the cupboard.
function cupboardOrder(items){
  const rank=item=>item.places[0]==='sacristy'?0:item.places[0]==='altar'?1:item.places[0]==='credence'?2:3;
  return items.map((item,i)=>({item,i})).sort((a,b)=>rank(a.item)-rank(b.item)||a.i-b.i).map(x=>x.item);
}
// Seconds before a visual hint shows where the next thing goes.
function hintDelay(level){return level==='guided'?0:level==='expert'?12:6;}
function checklistScore(items,done){
  const chosen=new Set(done);
  let correct=0,missed=0,traps=0,extra=0;
  for(const item of items){
    if(item.needed&&chosen.has(item.id))correct++;
    else if(item.needed)missed++;
    else if(chosen.has(item.id))(item.trap?traps++:extra++);
  }
  const needed=items.filter(i=>i.needed).length;
  return {correct,missed,traps,extra,needed,complete:missed===0,points:correct*50-traps*60-extra*20,possible:needed*50};
}

// Bells and thurible clinks with absolute times.
function deriveSoundCues(steps=STEPS,startTimes){
  const cues=[];
  let clock=0;
  steps.forEach((step,i)=>{
    const start=startTimes?startTimes[i]:clock;
    clock=start+step.dur;
    for(const [a,b] of step.bell||[]){
      cues.push({type:step.key===0?'sacristyBell':'bell',step:i,key:step.key,time:start+a*step.dur,until:start+b*step.dur});
    }
    for(const [,text,a,b] of step.say||[]){
      if(/^\((?:brief silence|silence|silent prayer|sacred silence)\)$/i.test(text))cues.push({type:'silence',step:i,key:step.key,time:start+a*step.dur,until:start+b*step.dur});
    }
    for(const [actor,acts] of Object.entries(step.acts||{})){
      for(const [text,a,b] of acts){
        if(!/incens/i.test(text||''))continue;
        const match=/\((\d+)\s*swings?\)/.exec(text);
        const swings=match?Number(match[1]):(/altar|gifts|offerings/i.test(text)?6:3);
        cues.push({type:'thurible',step:i,key:step.key,actor,time:start+a*step.dur,until:start+b*step.dur,swings});
      }
    }
  });
  return cues.sort((a,b)=>a.time-b.time);
}

// The sacristy bell cue that should sound when a question opens just before the procession moves off.
function preProcessionBell(cues,stopTime,firstStepEnd=Infinity){
  if(!(stopTime<firstStepEnd))return null;
  return (cues||[]).find(c=>c.type==='sacristyBell'&&c.key===0&&!c.rung&&stopTime<=c.until+1e-6)||null;
}
// After going back in time, bells from then on may ring again.
function rewindCues(cues,time){
  for(const cue of cues||[])if(cue.time>=time-1e-6)cue.rung=false;
}

// The player's book: every text of today's rite, those of added rites too, plus omitted ordinary ones, grouped by part.
function buildBook(sayRole,steps=STEPS){
  const used=new Set(steps.map(s=>s.key));
  const entries=steps.map(step=>({step,key:step.key,today:true}));
  // Rites other than Mass have string keys: their book holds only their own texts.
  if(typeof steps[0]?.key!=='string')ORIGINAL_STEPS.forEach((step,key)=>{
    if(used.has(key))return;
    const next=entries.findIndex(entry=>entry.key>key);
    entries.splice(next<0?entries.length:next,0,{step,key,today:false});
  });
  const pages=[];
  for(const {step,key,today} of entries){
    const lines=(step.say||[]).filter(([who])=>who===sayRole).map(([,text])=>text);
    if(!lines.length)continue;
    let page=pages.find(p=>p.part===step.part);
    if(!page){page={part:step.part,sections:[]};pages.push(page);}
    page.sections.push({key,title:step.title,ref:step.ref,lines,today,note:today?'':'(when prescribed / not used today)'});
  }
  return pages;
}
function findInBook(book,text){
  for(let p=0;p<book.length;p++)for(const s of book[p].sections)if(s.lines.includes(text))return {page:p,key:s.key};
  return null;
}

// What each role does before the procession.
function preMassTasks(role,options,team=serverTeam(options.serverCount),startPos){
  const tasks=[];
  const vest=(ref,correct,wrong)=>tasks.push({id:'vest',kind:'task',prompt:'Vest for Mass. What do you put on?',ref,options:shuffled([correct,...wrong],seededRandom(role+'vest')).map(label=>({label,correct:label===correct})),correct});
  if(role==='P')vest('GIRM 337','Alb, stole and chasuble',['Alb and dalmatic','Cassock and surplice only','Cope over a surplice']);
  if(role==='D')vest('GIRM 338, 340','Alb, diagonal stole and dalmatic',['Alb, stole and chasuble','Cassock and surplice only','Alb with the stole around the neck']);
  if(role==='MB'||role==='CB')vest('GIRM 339; custom (Elliot, Ceremonies Explained for Servers)','Alb (or cassock and surplice), with a white vimp over the shoulders',['Dalmatic','Stole over the alb','Cope']);
  if(['S','X','C1','T'].includes(role))vest('GIRM 339','Alb (or cassock and surplice)',['Dalmatic','Stole over the alb','Chasuble']);
  if(role==='L'||role==='L2')tasks.push({id:'prepare',kind:'task',prompt:'Before Mass, what should you check?',ref:'GIRM 118b; 196',correct:'Find and read through today\'s reading in the Lectionary',options:[
    'Find and read through today\'s reading in the Lectionary','Mark the Preface in the Missal','Light the thurible','Put on a stole'].map(label=>({label,correct:label.startsWith('Find')}))});
  const carry=options.goodFriday&&['D','X','C1','L'].includes(role)&&(role!=='L'||options.lectorProcession)
    // Good Friday begins in silence at a bare altar: no Book, cross or candles are carried in.
    ?['Nothing: the ministers go to the altar in silence','Roman Missal, Good Friday, nn. 3, 5']:{MB:['Nothing: the Bishop wears the mitre in the procession','CB 128; Pontificales ritus 18'],CB:['Nothing: the Bishop carries the pastoral staff in the procession','CB 128; Pontificales ritus 19'],D:['Book of the Gospels','GIRM 172'],X:['Processional cross','GIRM 120b'],C1:['A lit processional candle','GIRM 120b'],T:['Thurible with burning incense','GIRM 120a, 276'],L:options.deacon||!options.lectorProcession?null:['Book of the Gospels (slightly elevated)','GIRM 194']}[role];
  if(carry){
    const pool=['Book of the Gospels','Processional cross','A lit processional candle','Thurible with burning incense','The Roman Missal','The chalice','Nothing'];
    const correct=carry[0];
    const options2=shuffled([correct,...pool.filter(x=>!correct.startsWith(x)&&!x.startsWith(correct)).slice(0,3)],seededRandom(role+'carry'));
    tasks.push({id:'carry',kind:'task',prompt:'What do you carry in the procession?',ref:carry[1],correct,options:options2.map(label=>({label,correct:label===correct}))});
  }
  if(role==='MC'){
    const order=procOrder(options,team);
    // A Priest who walks in alone has no order to line up; with two people both wrong orders are the same.
    const correct=order.join(' → ');
    const wrong=[[...order].reverse(),['Priest',...order.filter(x=>x!=='Priest')]].map(list=>list.join(' → '));
    const choices=[...new Set([correct,...wrong])];
    if(choices.length>1)tasks.push({id:'order',kind:'task',prompt:'Line up the procession. Which order is correct?',ref:'GIRM 120, 172',correct,options:shuffled(choices,seededRandom('mcorder')).map(label=>({label,correct:label===correct}))});
    tasks.push({id:'credence',kind:'task',prompt:'Final check of the credence table. What must be there?',...(options.goodFriday
      ?{ref:'Roman Missal, Good Friday, n. 22',correct:'Altar cloth, corporal and Missal, to spread before Communion',options:[
        'Altar cloth, corporal and Missal, to spread before Communion','Chalice, wine and water','The Book of the Gospels','The thurible'].map(label=>({label,correct:label.startsWith('Altar cloth')}))}
      :{ref:'GIRM 118c',correct:'Chalice, corporal, purificator, water, lavabo set',options:[
        'Chalice, corporal, purificator, water, lavabo set','The Book of the Gospels','The thurible','The Lectionary'].map(label=>({label,correct:label.startsWith('Chalice')}))})});
  }
  if(role==='E'||role==='U')tasks.push({id:'prepare',kind:'task',prompt:'Check your ministry before Mass.',ref:role==='E'?'GIRM 162':'GIRM 105c',
    correct:role==='E'?'Confirm authorisation and the Communion station; wait in your pew':'Prepare the collection basket and wait in your pew',
    options:(role==='E'?['Confirm authorisation and the Communion station; wait in your pew','Take a ciborium from the altar yourself','Purify the chalice yourself']:
      ['Prepare the collection basket and wait in your pew','Put collection money on the altar','Begin the collection during the Gospel']).map((label,i)=>({label,correct:i===0}))});
  if(['L','L2','U','E'].includes(role)&&!(role==='L'&&options.lectorProcession)){
    const place=role==='U'?'usherSeat':role==='E'?'emhcSeat':'readerSeat';
    const seat=GAME_PLACES.find(p=>p.id===place);
    tasks.push({id:'line',kind:'place',prompt:'Wait in your place with the congregation.',ref:'GIRM 43; parish seating custom',
      target:HOME[role],places:[place],correct:seat.name,options:[{label:seat.name,correct:true},{label:'the back of the church (procession line)',correct:false},{label:'the altar',correct:false}]});
    return tasks;
  }
  if(role==='AV'){
    tasks.push({id:'prepare',kind:'task',prompt:'Before Mass, how do you prepare the screen?',ref:'Judgement call (parish practice); GIRM 39-41 on singing',
      correct:"Load today's slides and backing tracks in the order of Mass and test the sound",options:shuffled([
        "Load today's slides and backing tracks in the order of Mass and test the sound",'Play music loudly while people pray before Mass','Leave the projector off until the Gospel','Put the slides in alphabetical order'],seededRandom('avprep')).map(label=>({label,correct:label.startsWith('Load')}))});
    const desk=GAME_PLACES.find(p=>p.id==='avDesk');
    tasks.push({id:'line',kind:'place',prompt:'Go to the operator desk.',ref:'Judgement call (parish practice)',target:AV_DESK,places:['avDesk'],correct:desk.name,
      options:shuffled([{label:desk.name,correct:true},{label:'the credence table',correct:false},{label:'the ambo',correct:false},{label:'the back of the church (procession line)',correct:false}],seededRandom('avline'))});
    return tasks;
  }
  if(role==='PEW'){
    tasks.push({id:'stoup',kind:'place',prompt:'You arrive at the church. Where do you go first?',ref:'Custom: signing oneself with holy water on entering',places:['stoup'],correct:'the holy-water stoup by the door',
      options:[{label:'the holy-water stoup by the door',correct:true},{label:"the celebrant's chair",correct:false},{label:'the credence table',correct:false}]});
    // On Holy Thursday and Good Friday the tabernacle is empty, so the reverence is made to the altar.
    const empty=options.holyThursday||options.goodFriday,reverence=empty?'Bow to the altar':'Genuflect toward the tabernacle';
    tasks.push({id:'reverence',kind:'task',prompt:'Before entering your pew, what do you do?',
      ref:empty?'Roman Missal, '+(options.holyThursday?'Holy Thursday, n. 2':'Good Friday, n. 3')+'; custom':'GIRM 274 (by analogy); custom',correct:reverence,explain:empty?'The tabernacle is empty today.':'',options:[
      reverence,empty?'Genuflect toward the tabernacle':'Ring the altar bell','Bow to the ambo','Light a candle on the altar'].map(label=>({label,correct:label===reverence}))});
    tasks.push({id:'pew',kind:'pew',prompt:'Find a place in a pew.',ref:'Judgement call',correct:'any pew',options:[]});
  }else if(role!=='SAC'&&startPos&&startPos[1]<300){
    // Ministers who do not walk in the procession wait in the sanctuary.
    const place=GAME_PLACES.find(p=>p.id!=='altar'&&distance(startPos,p.at)<=p.r)||GAME_PLACES.find(p=>p.id==='serverBench');
    tasks.push({id:'line',kind:'place',prompt:'You do not walk in the procession. Where do you wait for it?',ref:'GIRM 120 (judgement call: this altar server waits in the sanctuary)',target:startPos,places:[place.id],correct:place.name,
      options:shuffled([{label:place.name,correct:true},{label:'the back of the church (procession line)',correct:false},{label:'the ambo',correct:false},{label:"the celebrant's chair",correct:false}],seededRandom(role+'line'))});
  }else if(role!=='SAC'){
    const target=startPos||(role==='MC'?MC_START:[500,770]);
    tasks.push({id:'line',kind:'place',prompt:options.goodFriday?'Go to the back of the church, to walk to the altar in silence with the others.':'Go to your place in the entrance procession at the back of the church.',
      ref:options.goodFriday?'Roman Missal, Good Friday, n. 5':'GIRM 120',target,places:['procession'],correct:'the back of the church (procession line)',
      options:shuffled([{label:'the back of the church (procession line)',correct:true},{label:"the celebrant's chair",correct:false},{label:'the credence table',correct:false},{label:'the ambo',correct:false}],seededRandom(role+'line'))});
  }
  return tasks;
}
// After the recession: back to the sacristy, then one closing task.
function postMassTasks(role,options){
  const tasks=[];
  if(['L','L2','U','E'].includes(role)&&!(role==='L'&&options.lectorProcession)){
    const correct=role==='U'?'Secure the collection according to parish procedures':role==='E'?'Leave the vessels for the Priest, Deacon or instituted acolyte to purify':'Check that the Lectionary is put away if that is your task';
    return [{id:'close',kind:'task',prompt:'After the exit procession, what is your closing task?',ref:'GIRM 105, 162, 196, 279; local practice',correct,
      options:[correct,'Leave during the final blessing','Take sacred vessels home'].map((label,i)=>({label,correct:i===0}))}];
  }
  if(role==='AV'){
    const correct='Fade out, show a blank or welcome slide, then shut down the projector';
    return [{id:'close',kind:'task',prompt:'The recessional hymn has ended. What do you do?',ref:'Judgement call (parish practice)',correct,
      options:shuffled([correct,'Leave the last hymn looping','Switch off mid-verse as the Priest reaches the door','Start the next Mass\'s slides now'],seededRandom('avclose')).map(label=>({label,correct:label===correct}))}];
  }
  if(role==='PEW'){
    const leave=options.goodFriday?'After the ministers have gone out, in silence, having genuflected to the Cross':'After the ministers have gone out (and the hymn has ended)';
    tasks.push({id:'leave',kind:'task',prompt:options.goodFriday?'The celebration has ended. When do you leave?':'Mass has ended. When do you leave?',ref:options.goodFriday?'Roman Missal, Good Friday, n. 32 (judgement call on custom)':'GIRM 90, 169 (judgement call on custom)',correct:leave,
      options:shuffled([leave,'Straight after receiving Communion','During the final Blessing','Before the Dismissal, to beat the traffic'],seededRandom('pewleave')).map(label=>({label,correct:label.startsWith('After the ministers')}))});
    return tasks;
  }
  if(role==='SAC')return tasks;
  tasks.push({id:'where',kind:'place',prompt:options.goodFriday?'The ministers have left in silence. Where do you go?':'The procession has left the church. Where do you go?',ref:'GIRM 169, 186',places:['sacristy'],correct:'the sacristy',
    options:shuffled([{label:'the sacristy',correct:true},{label:'the altar',correct:false},{label:'the ambo',correct:false},{label:"the celebrant's chair",correct:false}],seededRandom(role+'where'))});
  const close={
    P:['Bow to the cross with the ministers, then take off the vestments','Count the collection','Pour away what remains in the chalice','Leave the vestments on the altar'],
    D:[options.goodFriday?'Take off the vestments in silence; the altar is stripped later':'Bow to the cross, then help put the Book of the Gospels away and unvest','Consume the remaining hosts in the sacristy','Extinguish the sanctuary lamp','Leave straight away in the dalmatic'],
    MC:['Bow to the cross, thank the ministers and check that everything is put away','Ring the altar bell again','Relight the candles for the next Mass','Leave the books open on the ambo'],
    L:['Bow to the cross with the others, then return the Lectionary if it is your job','Take the Lectionary home','Leave the Book of the Gospels on the floor','Ring the sacristy bell']
  }[role]||['Bow to the cross, put your item away safely and hang up your alb'+(options.incense&&role==='T'?' (charcoal into the sand bucket)':''),'Leave the thurible on the altar','Keep the alb on and go home','Blow out the sanctuary lamp'];
  tasks.push({id:'sacristy',kind:'task',prompt:'In the sacristy: what now?',ref:role==='MC'?'GIRM 106; CB 34-36 (judgement call)':'GIRM 105; custom',correct:close[0],
    options:shuffled(close,seededRandom(role+'close')).map(label=>({label,correct:label===close[0]}))});
  return tasks;
}
// Baptism of children outside Mass: before and after (Ordo Baptismi Parvulorum 35, 67-71; CIC 861).
function baptismPreTasks(role,options,startPos){
  const tasks=[];
  const choose=(id,prompt,ref,correct,wrong)=>tasks.push({id,kind:'task',prompt,ref,correct,
    options:shuffled([correct,...wrong],seededRandom(role+id+'bap')).map(label=>({label,correct:label===correct}))});
  if(role==='P'||role==='D')choose('vest','Vest for the Baptism. What do you put on?','Ordo Baptismi Parvulorum 35; Ceremonial of Bishops 66 by analogy',
    role==='P'?'Alb (or cassock and surplice) and a white stole':'Alb (or cassock and surplice) and a white stole, worn diagonally',
    ['Alb, stole and chasuble, as for Mass','A cope and humeral veil','Cassock only, without a stole']);
  if(role==='D')choose('minister','May you, as Deacon, baptize?','CIC 861 §1; Ordo Baptismi Parvulorum, Praenotanda generalia 11',
    'Yes: the Deacon is an ordinary minister of Baptism',
    ['No: only a Priest may baptize','Only in danger of death','Only if the Bishop gives permission each time']);
  if(role==='S')choose('vest','Vest to serve. What do you put on?','Custom; GIRM 339 by analogy','Alb (or cassock and surplice)',['Stole over the alb','Cope','Chasuble']);
  if(role==='S')choose('prepare','What must be ready at the font?','Ordo Baptismi Parvulorum 18-20; 25; 53-54; custom',
    'Water in the font, the oils of catechumens and chrism, the white garment, the baptismal candle and a towel, with the paschal candle lit',
    ['The chalice and cruets','The monstrance and humeral veil','The collection baskets']);
  if(role==='PEW'){
    const correct='In the pews, until the celebrant receives the child at the door';
    tasks.push({id:'arrive',kind:'task',prompt:'You are a guest at a Baptism. Where are you when it begins?',ref:'Ordo Baptismi Parvulorum 35-37 (judgement call)',correct,
      options:shuffled([correct,'Standing at the font already','In the sanctuary','Outside, waiting to leave'],seededRandom('pewbaparrive')).map(label=>({label,correct:label===correct}))});
    return tasks;
  }
  const place=GAME_PLACES.find(p=>p.id==='sacristy');
  tasks.push({id:'line',kind:'place',prompt:'Where do you wait until it is time to begin?',ref:'Ordo Baptismi Parvulorum 35 (judgement call)',target:startPos||place.at,places:[place.id],correct:place.name,
    options:shuffled([{label:place.name,correct:true},{label:'the font',correct:false},{label:'the ambo',correct:false},{label:"the celebrant's chair",correct:false}],seededRandom(role+'bapline'))});
  return tasks;
}
function baptismPostTasks(role){
  if(role==='PEW'){
    const correct='After the blessing, when the ministers have gone out';
    return [{id:'leave',kind:'task',prompt:'The child has been baptized and blessed. When do you leave?',ref:'Ordo Baptismi Parvulorum 70-71 (judgement call)',correct,
      options:shuffled([correct,'Straight after the pouring of the water','During the Lord\u2019s Prayer','Before the blessing, to beat the traffic'],seededRandom('pewbapleave')).map(label=>({label,correct:label===correct}))}];
  }
  const tasks=[{id:'where',kind:'place',prompt:'The rite is over. Where do you go?',ref:'Ordo Baptismi Parvulorum 71 (judgement call)',places:['sacristy'],correct:'the sacristy',
    options:shuffled([{label:'the sacristy',correct:true},{label:'the altar',correct:false},{label:'the ambo',correct:false},{label:"the celebrant's chair",correct:false}],seededRandom(role+'bapwhere'))}];
  const close={
    P:'Take off the stole and alb, and record the Baptism in the register',
    D:'Take off the stole and alb, and record the Baptism in the register',
    S:'Return the holy oils to the ambry, put the towel to wash and hang up your alb'}[role];
  const wrong=['Pour the chrism back into the font','Leave the holy oils on the table by the font','Keep the vestments on and go home'];
  tasks.push({id:'sacristy',kind:'task',prompt:'In the sacristy: what now?',ref:role==='S'?'Custom (the holy oils are kept locked)':'CIC 877 §1',correct:close,
    options:shuffled([close,...wrong],seededRandom(role+'bapclose')).map(label=>({label,correct:label===close}))});
  return tasks;
}
// The funeral liturgy outside Mass: before and after (Order of Christian Funerals 14, 39, 177-203).
function funeralPreTasks(role,options,startPos){
  const tasks=[];
  const choose=(id,prompt,ref,correct,wrong)=>tasks.push({id,kind:'task',prompt,ref,correct,
    options:shuffled([correct,...wrong],seededRandom(role+id+'fun')).map(label=>({label,correct:label===correct}))});
  if(role==='P'||role==='D')choose('vest','Vest for the funeral liturgy outside Mass. What do you put on?','Order of Christian Funerals 182, 39; custom',
    role==='P'?'Alb (or cassock and surplice) and a violet stole; a cope may be worn':'Alb (or cassock and surplice) and a violet stole, worn diagonally',
    ['Alb, stole and chasuble, as for Mass','A white cope and humeral veil','Cassock only, without a stole']);
  if(role==='D')choose('minister','May you, as Deacon, lead this funeral liturgy?','Order of Christian Funerals 14',
    'Yes: when no Priest is available, a Deacon presides at the funeral liturgy outside Mass',
    ['No: only a Priest may lead any funeral','Only if the family asks for a Deacon','Yes, and you may also celebrate the Funeral Mass']);
  if(role==='S'||role==='T')choose('vest','Vest to serve. What do you put on?','Custom; GIRM 339 by analogy','Alb (or cassock and surplice)',['Stole over the alb','Cope','Chasuble']);
  if(role==='T')choose('carry','What do you prepare for the final commendation?','Order of Christian Funerals 197; custom','Thurible with lit charcoal, and the boat with incense',['The monstrance','The processional cross','The baptismal candle']);
  if(role==='S')choose('prepare','What must be ready before the coffin arrives?','Order of Christian Funerals 35, 185-187; custom',
    'The holy water and sprinkler and the white pall at the door, and the paschal candle lit where the coffin will rest',
    ['The chalice and cruets','The monstrance and humeral veil','The collection baskets']);
  if(role==='PEW'){
    const correct='In the pews, until the coffin is received at the door';
    tasks.push({id:'arrive',kind:'task',prompt:'You have come to a funeral. Where are you when it begins?',ref:'Order of Christian Funerals 183 (judgement call)',correct,
      options:shuffled([correct,'Standing in the sanctuary','At the place for the coffin already','Outside, waiting to leave'],seededRandom('pewfunarrive')).map(label=>({label,correct:label===correct}))});
    return tasks;
  }
  const place=GAME_PLACES.find(p=>p.id==='sanctuaryDoor');
  tasks.push({id:'line',kind:'place',prompt:'Where do you wait until the coffin arrives?',ref:'Order of Christian Funerals 183 (judgement call)',target:startPos||place.at,places:[place.id],correct:place.name,
    options:shuffled([{label:place.name,correct:true},{label:'the place for the coffin at the head of the aisle',correct:false},{label:'the ambo',correct:false},{label:"the celebrant's chair",correct:false}],seededRandom(role+'funline'))});
  return tasks;
}
function funeralPostTasks(role){
  if(role==='PEW'){
    const correct='After the coffin has been carried out, following the family';
    return [{id:'leave',kind:'task',prompt:'The final commendation is over. When do you leave?',ref:'Order of Christian Funerals 203 (judgement call)',correct,
      options:shuffled([correct,'Before the coffin, to get to the car first','During the Song of Farewell','Straight after the readings'],seededRandom('pewfunleave')).map(label=>({label,correct:label===correct}))}];
  }
  const tasks=[{id:'where',kind:'place',prompt:'The coffin has been carried out. Where do you go?',ref:'Order of Christian Funerals 203 (judgement call)',places:['sacristy'],correct:'the sacristy',
    options:shuffled([{label:'the sacristy',correct:true},{label:'the altar',correct:false},{label:'the ambo',correct:false},{label:"the celebrant's chair",correct:false}],seededRandom(role+'funwhere'))}];
  const close={
    P:'Take off the stole and alb, and note the funeral in the parish register',
    D:'Take off the stole and alb, and note the funeral in the parish register',
    S:'Fold the white pall, pour the leftover holy water into the garden or the sacrarium, and hang up your alb',
    T:'Empty the thurible into the sand bucket and hang up your alb'}[role];
  const wrong=['Pour the holy water down the sink','Leave the pall on the floor by the door','Keep the vestments on and go home'];
  tasks.push({id:'sacristy',kind:'task',prompt:'In the sacristy: what now?',ref:role==='S'||role==='T'?'GIRM 105 by analogy; custom':'CIC 1182',correct:close,
    options:shuffled([close,...wrong],seededRandom(role+'funclose')).map(label=>({label,correct:label===close}))});
  return tasks;
}
function corpusPreTasks(role,options,startPos){
  if(role==='PEW')return preMassTasks('PEW',options);
  const tasks=[];
  const add=(id,prompt,ref,correct,wrong)=>tasks.push({id,kind:'task',prompt,ref,correct,
    options:shuffled([correct,...wrong],seededRandom(role+id+'corpus')).map(label=>({label,correct:label===correct}))});
  if(role==='P')add('vest','For the procession after Mass, what vesture does the Priest wear?','HCWEOM 101-108; local custom',
    'White cope over alb and stole',['Chasuble only, as though this were a Mass','A Deacon’s dalmatic','No vestments']);
  if(role==='T')add('thurible','What do you carry in the procession?','HCWEOM 77; local custom','The thurible and incense boat',
    ['The monstrance','The processional cross','The canopy']);
  if(['S','X','C1','C2'].includes(role))add('procession','What is your place in the procession?','HCWEOM 101-104; local custom',
    role==='X'?'Lead with the processional cross':role==='C1'||role==='C2'?'Walk with the lights beside the Blessed Sacrament':'Walk in the procession and assist with the canopy when customary',
    ['Carry the Blessed Sacrament instead of the Priest','Walk ahead of the procession alone','Remain in the sanctuary']);
  const place=GAME_PLACES.find(p=>p.id==='sanctuaryDoor');
  tasks.push({id:'line',kind:'place',prompt:'Where do you wait for the procession to begin?',ref:'HCWEOM 101-104; local route',
    target:startPos||place.at,places:[place.id],correct:place.name,
    options:shuffled([{label:place.name,correct:true},{label:'the ambo',correct:false},{label:'the sacristy door outside',correct:false},{label:"the celebrant's chair",correct:false}],seededRandom(role+'corpusline'))});
  return tasks;
}
function corpusPostTasks(role){
  if(role==='PEW')return [{id:'leave',kind:'task',prompt:'When do you leave?',ref:'HCWEOM 108; Directory on Popular Piety 163',
    correct:'After the Blessed Sacrament has been reposed',
    options:shuffled(['After the Blessed Sacrament has been reposed','During the procession','Before Benediction','As soon as the procession returns'],seededRandom('corpuspew')).map(label=>({label,correct:label==='After the Blessed Sacrament has been reposed'}))}];
  const correct=role==='P'?'Return the cope and humeral veil to the sacristy':'Return procession items and vestments to the sacristy';
  return [{id:'sacristy',kind:'task',prompt:'After the Sacrament has been reposed, what do you do?',ref:'Custom',correct,
    options:shuffled([correct,'Leave the monstrance exposed and unattended','Put the Blessed Sacrament in the sacristy cupboard','Leave the church before reposition'],seededRandom(role+'corpuspost')).map(label=>({label,correct:label===correct}))}];
}
// Exposition: before and after (HCWEOM 91-92, 100).
function devotionPreTasks(role,options,startPos){
  if(options.rite==='baptism')return baptismPreTasks(role,options,startPos);
  if(options.rite==='funeral')return funeralPreTasks(role,options,startPos);
  if(options.rite==='corpus')return corpusPreTasks(role,options,startPos);
  if(role==='PEW')return preMassTasks('PEW',options);
  const tasks=[];
  const choose=(id,prompt,ref,correct,wrong)=>tasks.push({id,kind:'task',prompt,ref,correct,
    options:shuffled([correct,...wrong],seededRandom(role+id+'exp')).map(label=>({label,correct:label===correct}))});
  if(role==='P'||role==='D')choose('vest','Vest for Exposition and Benediction. What do you put on?','HCWEOM 92','Alb (or cassock and surplice), white stole and white cope',
    [role==='P'?'Alb, stole and chasuble':'Alb, stole and chasuble, as for Mass','Alb, diagonal stole and dalmatic','Cassock only, without a stole']);
  if(role==='D')choose('bless','May you, as Deacon, give the blessing with the monstrance?','HCWEOM 91, 99; CIC 943',
    'Yes: the Priest or Deacon is the ordinary minister, and blesses with the humeral veil',
    ['No: only a Priest may give Benediction','Only if the Bishop is present','Yes, but without the humeral veil']);
  if(role==='S'||role==='T')choose('vest','Vest to serve. What do you put on?','Custom; GIRM 339 by analogy','Alb (or cassock and surplice)',['Stole over the alb','Cope','Chasuble']);
  if(role==='T')choose('carry','What do you carry in?','HCWEOM 93','Thurible with burning incense',['The monstrance','The processional cross','Nothing']);
  if(role==='S')choose('prepare','What must be ready in the sanctuary?','HCWEOM 92, 99; custom',
    options.minister!=='lay'?'The humeral veil, and the bell if the parish rings it at the blessing':'Seats and the book of prayers for the adoration',
    ['The chalice and cruets','The Book of the Gospels on the altar','The collection baskets']);
  if(role==='E')choose('prepare','Before the exposition, what must be true?','HCWEOM 91; CIC 943',
    'I am authorised; I may expose and repose the Sacrament but not bless with it',
    ['I will bless the people with the monstrance at the end','I may leave the Sacrament exposed with nobody present','Anyone in the pew may expose the Sacrament']);
  const place=GAME_PLACES.find(p=>p.id==='sanctuaryDoor');
  tasks.push({id:'line',kind:'place',prompt:'Where do you wait until it is time to begin?',ref:'Judgement call',target:startPos||place.at,places:[place.id],correct:place.name,
    options:shuffled([{label:place.name,correct:true},{label:'the back of the church (procession line)',correct:false},{label:'the ambo',correct:false},{label:"the celebrant's chair",correct:false}],seededRandom(role+'expline'))});
  return tasks;
}
function devotionPostTasks(role,options){
  if(options.rite==='baptism')return baptismPostTasks(role);
  if(options.rite==='funeral')return funeralPostTasks(role);
  if(options.rite==='corpus')return corpusPostTasks(role);
  if(role==='PEW'){
    const correct='After the reposition, when the ministers have gone out';
    return [{id:'leave',kind:'task',prompt:'The Blessed Sacrament has been reposed. When do you leave?',ref:'HCWEOM 100 (judgement call on custom)',correct,
      options:shuffled([correct,'As soon as the Sacrament is exposed','During the blessing','Before the reposition, to beat the traffic'],seededRandom('pewexpleave')).map(label=>({label,correct:label===correct}))}];
  }
  const tasks=[{id:'where',kind:'place',prompt:'The ministers have left the church. Where do you go?',ref:'HCWEOM 100',places:['sacristy'],correct:'the sacristy',
    options:shuffled([{label:'the sacristy',correct:true},{label:'the altar',correct:false},{label:'the ambo',correct:false},{label:"the celebrant's chair",correct:false}],seededRandom(role+'expwhere'))}];
  const close={
    P:'Take off the cope, humeral veil and stole and put them away',
    D:'Take off the cope, humeral veil and stole and put them away',
    E:'Make sure the tabernacle is locked and the key is returned to its safe place',
    S:'Put the humeral veil and bell away and hang up your alb',
    T:'Put the charcoal safely in the sand bucket and hang up your alb'}[role];
  const wrong=['Leave the tabernacle key in the door','Leave the monstrance on the altar for next time','Keep the vestments on and go home'];
  tasks.push({id:'sacristy',kind:'task',prompt:'In the sacristy: what now?',ref:role==='E'?'CIC 938 §5; custom':'Custom',correct:close,
    options:shuffled([close,...wrong],seededRandom(role+'expclose')).map(label=>({label,correct:label===close}))});
  return tasks;
}
function procOrder(options,team){
  const order=[];
  if(team.includes('T'))order.push('Thurifer');
  if(team.includes('X'))order.push(team.includes('C1')?'Cross between candles':'Cross-bearer');
  else if(team.includes('C1'))order.push('Candle-bearers');
  if(team.includes('S'))order.push('Altar server');
  if(options.lector&&options.lectorProcession)order.push('Lector');
  if(options.deacon)order.push('Deacon');
  order.push(options.bishop?'Bishop':'Priest');
  if(options.bishop)order.push('Mitre- and crozier-bearers');
  return order;
}

// Points the cross-stand place (and the spot for incensing the cross) at the chosen layout.
function setCrossPlaces(options={}){
  const stand=typeof CROSS_STANDS!=='undefined'?(CROSS_STANDS[options.crossStand]||CROSS_STANDS.right).at:[670,126];
  const crossStand=GAME_PLACES.find(p=>p.id==='crossStand');
  crossStand.at=[stand[0],stand[1]+16];
  const index=GAME_PLACES.findIndex(p=>p.id==='beforeCross');
  if(index>=0)GAME_PLACES.splice(index,1);
  if(typeof incensedCross==='undefined')return null;
  const cross=incensedCross({crucifix:options.crucifix||'wall',crossStand:options.crossStand||'right'});
  // Listed first so that it wins over the nearby washing stand or altar corners.
  GAME_PLACES.unshift({id:'beforeCross',name:cross.kind==='crucifix'?'in front of the altar, facing the crucifix':'before the processional cross, to incense it',at:cross.stop,r:20});
  return cross;
}

// The answer given on the player's behalf when questions are switched off.
function autoAnswer(decision){
  if(decision.input==='checklist')return (decision.items||[]).filter(i=>i.needed).map(i=>i.id);
  if(decision.kind==='pew')return 'auto';
  if(decision.correctRoles?.length)return decision.correctRoles[0];
  if((decision.kind==='move'||decision.kind==='place')&&decision.target)return decision.target.slice();
  const option=[...(decision.options||[]),...(decision.extraOptions||[])].find(o=>o.correct);
  if(option)return option.role??option.value??option.label;
  return decision.correct;
}
function nextTimerAllowance(current,timedOut){return timedOut?Math.min(30,current+5):current;}
function nextQuestionStop(stops,current,requested){
  const next=stops.find(stop=>!stop.done&&stop.time>current+1e-4);
  if(!next)return null;
  // Seeking never skips an unanswered decision: snap to the first upcoming stop.
  return requested>current?next:null;
}
// ---------- optional practice room ----------
const PRACTICE_STORAGE_KEY='massGamePractice';
const PRACTICE_GAMES=[
  ['MG01','Know your church'],['MG02','Sacristy scramble'],['MG03','Line up the procession'],
  ['MG04','What comes next?'],['MG05','Book-marker challenge'],['MG06','M.C. spot-check'],
  ['MG07','Route rehearsal'],['MG08','Pack away properly'],['MG09','Sound desk'],
  ['MG10','Swing the thurible'],['MG11','Light the candles'],['MG12','Light the charcoal for the thurible'],
  ['MG13','At the altar'],['MG14','Ring the tower bells'],['MG15','Dress the Priest'],
  ['MG16','Ring the altar bell'],['MG17','Carry the candle'],
  ['MG18','Build the nativity scene'],['MG19','Decorate the Christmas tree'],
  ['MG20','Watch the Priest'],['MG21','Fold a palm cross'],
  ['MG22','Late for Mass!'],['MG23','Did you know?'],['MG24','Parish charades'],
  ['MG25','Dress the altar servers'],['MG26','Open the church'],['MG27','Candles and brass'],['MG28','Care for the altar linens'],
  ['MG29','Catechism class'],['MG30','Handle the thurible']
];
const PRACTICE_GAME_META={
  MG01:{id:'MG01',category:'orientation',categoryLabel:'Church & Order',icon:'church',modeLabel:'Explore',tagline:'Fly around the church and find what you are asked for.'},
  MG02:{id:'MG02',category:'preparation',categoryLabel:'Preparation & Care',icon:'sacristy',modeLabel:'Place it',tagline:'Put each object where it belongs before Mass.'},
  MG03:{id:'MG03',category:'preparation',categoryLabel:'Preparation & Care',icon:'cross',modeLabel:'Line up',tagline:'Send the ministers up the aisle in the right order.'},
  MG04:{id:'MG04',category:'orientation',categoryLabel:'Church & Order',icon:'choices',modeLabel:'Quiz',tagline:'Watch a moment of the Mass, then say what happens next.'},
  MG05:{id:'MG05',category:'orientation',categoryLabel:'Church & Order',icon:'book',modeLabel:'Memory',tagline:'Mark the book with ribbons, then find the pages again.'},
  MG06:{id:'MG06',category:'preparation',categoryLabel:'Preparation & Care',icon:'eye',modeLabel:'Spot it',tagline:'Something may be out of place. Tap it before Mass begins.'},
  MG07:{id:'MG07',category:'orientation',categoryLabel:'Church & Order',icon:'walk',modeLabel:'Find the way',tagline:'Draw the way through the church, round the benches.'},
  MG08:{id:'MG08',category:'preparation',categoryLabel:'Preparation & Care',icon:'chalice',modeLabel:'Drag & drop',tagline:'After Mass, drag each thing to its proper place.'},
  MG09:{id:'MG09',category:'sound',categoryLabel:'Bells & Music',icon:'screen',modeLabel:'Get ready',tagline:'Open the right microphone, music and slide in time.'},
  MG10:{id:'MG10',category:'handson',categoryLabel:'Virtual Coordination',icon:'thurible',modeLabel:'Timing',tagline:'Swing it out, then pull it back before it burns your hand.'},
  MG11:{id:'MG11',category:'handson',categoryLabel:'Virtual Coordination',icon:'candle',modeLabel:'Steady hand',tagline:'Matches, a taper, even a blow torch: pick a lighter and mind the wax!'},
  MG12:{id:'MG12',category:'handson',categoryLabel:'Virtual Coordination',icon:'lamp',modeLabel:'Hold & release',tagline:'Hold each coal in the candle flame until it catches.'},
  MG13:{id:'MG13',category:'handson',categoryLabel:'Virtual Coordination',icon:'altar',modeLabel:'First person',tagline:'Offer the bread and wine, show the Host and the chalice, and break the Host, through the Priest\u2019s eyes.'},
  MG14:{id:'MG14',category:'sound',categoryLabel:'Bells & Music',icon:'bell',modeLabel:'Music',tagline:'Pull the ropes in time and play a tune on the bells.'},
  MG15:{id:'MG15',category:'preparation',categoryLabel:'Preparation & Care',icon:'vestment',modeLabel:'Dress up',tagline:'Put the vestments on, set them straight, choose the right colour, or design your own.'},
  MG16:{id:'MG16',category:'sound',categoryLabel:'Bells & Music',icon:'bell',modeLabel:'Right moment',tagline:'Watch the Priest and ring at just the right moment.'},
  MG17:{id:'MG17',category:'handson',categoryLabel:'Virtual Coordination',icon:'candle',modeLabel:'Keep pace',tagline:'Walk beside the cross and keep your flame alight.'},
  MG18:{id:'MG18',category:'christmas',categoryLabel:'Christmas',icon:'star',modeLabel:'Build it',tagline:'Set out the crib from Advent to the Epiphany.'},
  MG19:{id:'MG19',category:'christmas',categoryLabel:'Christmas',icon:'tree',modeLabel:'Create',tagline:'Hang the signs of the Bible story, then light the tree.'},
  MG20:{id:'MG20',category:'handson',categoryLabel:'Virtual Coordination',icon:'eye',modeLabel:'Stay alert',tagline:'He needs you, and says so with a look, a nod or a hand. Did you see it?'},
  MG21:{id:'MG21',category:'handson',categoryLabel:'Virtual Coordination',icon:'cross',modeLabel:'Fold it',tagline:'Turn one strip of palm into a cross for Palm Sunday.'},
  MG22:{id:'MG22',category:'orientation',categoryLabel:'Church & Order',icon:'timer',modeLabel:'Run and jump',tagline:'You overslept! Dodge, jump and get to church on time.'},
  MG23:{id:'MG23',category:'together',categoryLabel:'With Friends',icon:'choices',modeLabel:'Quiz',tagline:'Play alone, or pass one phone round. Every answer teaches you something.'},
  MG24:{id:'MG24',category:'together',categoryLabel:'With Friends',icon:'person',modeLabel:'Party game',tagline:'Hold up the phone and guess the word that your friends explain or act.'},
  MG25:{id:'MG25',category:'preparation',categoryLabel:'Preparation & Care',icon:'vestment',modeLabel:'Dress up',tagline:'Tie the cincture, straighten the albs and check the whole group.'},
  MG26:{id:'MG26',category:'handson',categoryLabel:'Virtual Coordination',icon:'key',modeLabel:'Find the key',tagline:'One bunch, far too many keys. Open the gate, the sacristy and the big church doors.'},
  MG27:{id:'MG27',category:'preparation',categoryLabel:'Preparation & Care',icon:'candle',modeLabel:'Trim & polish',tagline:'Trim the old wax, then rub the candlestick until you see the window in it.'},
  MG28:{id:'MG28',category:'preparation',categoryLabel:'Preparation & Care',icon:'vestment',modeLabel:'Wash, iron & fold',tagline:'Rinse, wash, iron and fold the corporal, the purificator and the finger towel.'},
  MG29:{id:'MG29',category:'orientation',categoryLabel:'Church & Order',icon:'people',modeLabel:'Memory',tagline:'The children stand up one by one, each with a part of the lesson. Who stood up when?'},
  MG30:{id:'MG30',category:'handson',categoryLabel:'Virtual Coordination',icon:'thurible',modeLabel:'Right grip',tagline:'Which hand goes where? Open the lid, hold it up for the Priest, and never touch the hot bowl.'}
};
// ---------- levels ----------
// One settings object for each level of a game; the first is the game as it opens. `note` says what is new, `timed`
// is added to it when the game has a clock, and `hints:false` starts that level without hints. The rest is read by the
// game itself. MG24 grows harder by itself and has none.
const PRACTICE_LEVELS={
  MG01:[{},{note:'Every place in the sanctuary',count:8},{note:'Every place, and only its description to go by',count:8,hints:false}],
  MG02:[{},{},{note:'The places have no names',blind:true},{note:'The places have no names',blind:true}],
  MG03:[{},{note:'No hints',bare:true},{note:'No hints',bare:true}],
  MG04:[{},{note:'Eight questions',next:5,order:3,near:7},{note:'Ten questions, with closer answers',next:6,order:4,near:4}],
  MG05:[{},{note:'Five ribbons',ribbons:5},{note:'Six ribbons',ribbons:6}],
  MG06:[{},{note:'Eight scenes, and more that can be missing',scenes:8,more:true},{note:'Ten scenes and no hints',scenes:10,more:true,bare:true}],
  MG07:[{},{note:'Eight errands, always with something in the way',count:8,blocks:1},{note:'Two things in the way each time',count:8,blocks:2}],
  MG08:[{},{note:'More to put away',jobs:12},{note:'Everything there is, and the places have no names',jobs:15,blind:true}],
  MG09:[{},{note:'Ten moments',count:10,quick:1.25,timed:'less time for each'},{note:'Twelve moments, and two microphones squeal',count:12,quick:1.5,timed:'even less time'}],
  // `pace` hurries the thurible and the coal; `band` narrows the time or the zone in which it is right.
  MG10:[{},{note:'The bowl swings quicker',pace:1.12,band:.92},{note:'Quicker again',pace:1.25,band:.85},{note:'The quickest swing of all',pace:1.4,band:.8}],
  MG11:[{},{note:'Five candles, any lighter',candles:'five',breeze:1.35,timed:'more breeze'},{note:'Only a box with ten matches',candles:'four',lighters:['match'],box:10,breeze:1.35},
    {note:'Four candles, each with a different lighter',candles:'four',once:true,breeze:1.5,timed:'a strong breeze'},{note:'Only the blow torch is left!',candles:'close',lighters:['torch']}],
  MG12:[{},{note:'Four coals',coals:4,pace:1.15,band:.85,timed:'a smaller green zone'},{note:'Five coals',coals:5,pace:1.3,band:.7,timed:'a very small green zone'}],
  MG13:[{},{note:'The consecration',part:'consecration'},{note:'Breaking the Host',part:'fraction'},
    {note:'All three parts from memory: nobody tells you what comes next',part:'full',memory:true},{note:'All three parts from memory, and nothing has its name on it',part:'full',memory:true,blind:true}],
  MG14:[{},{timed:'a little quicker',quick:1.04},{timed:'a little quicker',quick:1.08},{timed:'quicker',quick:1.12},{timed:'quicker',quick:1.16},{timed:'the quickest',quick:1.2}],
  MG15:[{},{note:'Things hang crooked: set them straight',mode:'straight'},{note:'Find the colour of the day',mode:'day'},
    {note:'More days, with feasts you have not seen yet',mode:'day',days:6,more:true},{note:'Nine days',mode:'day',days:9,more:true}],
  MG16:[{},{note:'Only his words and movements to go by',quiet:true,quick:1.1,timed:'he moves on a little sooner'},{note:'Only his words and movements to go by',quiet:true,quick:1.2,timed:'he moves on sooner'}],
  MG17:[{},{note:'More draughts',draughts:4,pace:1.1,zone:.88,timed:'a quicker walk'},{note:'Five draughts',draughts:5,pace:1.2,zone:.78,timed:'the quickest walk'}],
  MG18:[{},{note:'From memory: the places have no names',hints:false,blind:true},{note:'From memory, and the places do not even show',hints:false,blind:true,hidden:true}],
  MG19:[{},{note:'Eight signs, new ones first',count:8},{note:'Ten signs, with four to choose from',count:10,choices:4}],
  MG20:[{},{note:'More signs from the Priest',signs:1,window:.8,timed:'and they are shorter'},{note:'A sign at almost every moment',signs:2,window:.65,timed:'and they are very short'}],
  MG21:[{},{note:'From memory: no finger shows the way',hints:false},{note:'From memory, and every fold has to be exact',hints:false,strict:.6}],
  MG22:[{},{note:'Quicker, with new things on the road'},...Array.from({length:6},()=>({note:'Quicker again'}))],
  MG23:[{},{note:'New questions',seconds:20,timed:'20 seconds each'},{note:'New questions',seconds:12,timed:'12 seconds each'}],
  MG25:[{},{note:'No hints, and nobody is ready yet',hints:false,busy:true},{note:'No hints, and five servers to dress',hints:false,busy:true,servers:5}],
  // The keys, bars, bolts and seconds of each level are in practiceKeysLevel.
  MG26:[{},{note:'12 keys, two heavy bars, and locks that turn the other way'},{note:'14 keys, and the electricity is off!'},{note:'16 keys, and more that look alike'},
    {note:'18 keys'},{note:'18 keys, and the electricity is off again'},{note:'18 keys, and very little time at the toilet door'}],
  MG27:[{},{note:'The little saw, for a thick rim of wax',candle:'altar',stick:'knop',saw:true,drips:7},{note:'A pair of candlesticks, and more old wax',candle:'altar',stick:'tall',saw:true,drips:9,units:2,soil:1.3},
    {note:'The Easter Candle and its tall stand, without hints',candle:'easter',stick:'easter',saw:true,drips:11,soil:1.6,hints:false}],
  // `linens` in the order of the work; `pour`: where the first water could go; `spilled`: the Precious Blood on the altar cloth.
  MG28:[{},{note:'A church without a sacrarium, and the pall',linens:['corporal','purificator','towel','pall'],pour:['garden','sink','drain']},
    {note:'The altar cloth, with a stain',linens:['altar','corporal','purificator'],spilled:true},
    {note:'From memory: every fold without hints',linens:['purificator','corporal','towel','altar'],hints:false,strict:true}],
  // `lessons` are taken in turn; `pace` hurries the children; `mixed`: any order, and a child may stand up more than once.
  MG29:[{},{note:'Five children, and the Mysteries of the Rosary',lessons:['joyful','sorrowful','glorious','luminous']},
    {note:'Seven children, and lists of seven',lessons:['sacraments','gifts']},{note:'A whole prayer, line by line',lessons:['hailMary','gloryBe','ourFather']},
    {note:'Ten children, and they are quicker',lessons:['commandments'],pace:1.25},
    {note:'In any order, without hints, and a child may stand up twice',lessons:['sacraments','gifts'],mixed:true,hints:false}],
  // `tall`: how tall the Priest is; `tire`: how quickly the arms sink, in metres a second; `room`: how exactly the height must fit.
  MG30:[{},{note:'A taller Priest, three spoonfuls, and your arms get tired',tall:1.07,spoons:3,tire:.03,room:.055},
    {note:'From memory: nothing lights up',tall:.93,spoons:3,tire:.03,room:.05,hints:false},
    {note:'From memory, and nobody tells you what comes next',tall:1.04,spoons:3,tire:.045,room:.045,hints:false,memory:true}]
};
// What a game asks about first (which Mass, whose book, which tune) changes by itself from level to level.
const PRACTICE_TURNS={
  MG02:['sunday','lector','incense','weekday'],MG03:['sunday','lector','incense'],MG04:['sunday','incense','weekday'],
  MG05:['P','D','PEW','P_WEEKDAY'],MG08:['sunday','incense','weekday'],
  MG14:['angelus','call','joyful','praise','faithful','silent'],MG16:['ii','iii']
};
// Things not met yet on this visit come first.
const unmetFirst=(list,met,key='id')=>[...list.filter(x=>!met.includes(x[key])),...list.filter(x=>met.includes(x[key]))];
// MG10. One swing: at phase 0 the bowl leaves the hand, at 1 it is at the far end, at 2 it would be back at the hand.
// time: seconds from the hand to the far end; limit and inner: how close to 1 the pull must be; burn: too late.
const PRACTICE_SWING={time:{slow:.85,standard:.55,assisted:1},limit:{slow:.34,standard:.26,assisted:.34},inner:{slow:.15,standard:.11,assisted:.15},burn:1.8};
// What the thurible is swung towards. Each of these is honoured with three swings (GIRM 277).
const PRACTICE_INCENSED={left:'the Book of the Gospels',centre:'the altar cross',right:'the Easter candle'};
// How far from the end of the swing it still counts as in time.
const practiceSwingLimit=state=>PRACTICE_SWING.limit[state.mode]*state.tight;
function practiceSwingEnd(state){
  const gap=state.phase-1,limit=practiceSwingLimit(state)+1e-9;
  const quality=state.phase>=PRACTICE_SWING.burn?'hot':Math.abs(gap)<=PRACTICE_SWING.inner[state.mode]*state.tight+1e-9?'perfect':
    Math.abs(gap)<=limit?'good':gap<0?'early':'late';
  const clean=quality==='perfect'||quality==='good',points=clean?2:quality==='late'||quality==='early'&&state.phase>=.4?1:0;
  const next={...state,flying:false,phase:0,index:state.index+1,attempts:state.attempts+1,correct:state.correct+points,
    streak:clean?state.streak+1:0,swingSeq:state.swingSeq+1};
  next.bestStreak=Math.max(state.bestStreak,next.streak);
  next.lastSwing={quality,points,clean,phase:state.phase,seq:next.swingSeq};
  next.message={perfect:'Perfect! A clean clink of the chains.'+(next.streak>2?' '+next.streak+' in a row.':''),
    good:'Good. The chains sound right.',
    early:'Too soon: the chains go slack and rattle. Let the bowl swing right out.',
    late:'A little late: the chains clatter. Pull while the ring is green.',
    hot:'Hot! The bowl came back to your hand. Pull it back sooner.'}[quality];
  next.done=next.index>=state.goals;
  return next;
}
// `rules`: {pace, band} for both, and {coals} for MG12.
function practiceHandsOn(id,mode,seed,rules={}){
  if(!['MG10','MG12'].includes(id)||!['standard','slow','assisted'].includes(mode))
    throw new RangeError('Unsupported hands-on practice');
  const random=seededRandom(seed),coals=rules.coals||3;
  // Three things are honoured in turn, with three swings each (GIRM 277).
  const pattern=shuffled(['left','centre','right'],random).flatMap(d=>[d,d,d]);
  return {id,mode,index:0,phase:0,elapsed:0,correct:0,attempts:0,streak:0,bestStreak:0,lastSwing:null,swingSeq:0,flying:false,
    glow:0,lit:[],pulseSeq:0,lastPulse:null,
    pattern,
    goals:id==='MG10'?pattern.length:coals,pace:rules.pace||1,tight:rules.band||1,
    glows:shuffled(coals===5?[46,54,62,72,82]:coals===4?[48,58,69,80]:[50,64,78],random),band:(mode==='standard'?9:14)*(rules.band||1),holding:false,message:'Ready.',done:false};
}
function practiceHandsOnTick(state,seconds){
  if(state.done||state.mode==='assisted')return state;
  const dt=Math.max(0,Math.min(.1,seconds));
  if(state.id==='MG10'){
    if(!state.flying)return state;
    const next={...state,phase:state.phase+dt*state.pace/PRACTICE_SWING.time[state.mode]};
    return next.phase<PRACTICE_SWING.burn?next:practiceSwingEnd({...next,phase:PRACTICE_SWING.burn});
  }
  const speed=state.mode==='slow'?.45:1;
  const next={...state,elapsed:state.elapsed+dt*speed,phase:(state.phase+dt*speed/2)%1};
  if(state.id==='MG12'){
    // In the flame the coal heats up. Out of it, it cools again.
    next.glow=Math.max(0,state.glow+dt*(state.holding?(state.mode==='slow'?18:30)*state.pace:-40));
    if(next.glow>=100)return {...next,glow:0,holding:false,attempts:state.attempts+1,
      pulseSeq:state.pulseSeq+1,lastPulse:{ok:false,index:state.index,seq:state.pulseSeq+1,why:'long'},
      message:'Too long: the coal crumbled in the flame. Take a fresh one.'};
  }
  return next;
}
function practiceHandsOnAction(state,action){
  if(state.done)return state;
  const next={...state};
  if(action==='skip'){
    next.index++;next.flying=false;next.phase=0;
    next.message='Skipped.';
  }else if(state.id==='MG10'){
    if(action==='forward'&&!state.flying)return {...state,flying:true,phase:state.mode==='assisted'?1:0,message:'Now pull it back.'};
    return action==='pull'&&state.flying?practiceSwingEnd(state):state;
  }else if(state.id==='MG12'){
    if(action==='more'){
      // Without timing, the coal is heated a little at a time.
      next.glow=Math.min(100,state.glow+10);
      next.message='The coal is hotter. Take it out when the ring is green.';
    }else if(action==='hold'){
      next.holding=true;
    }else if(action==='release'){
      next.holding=false;
      // Brushing past the flame is not an attempt.
      if(state.glow<8)return next;
      const target=state.glows[state.index],ok=Math.abs(state.glow-target)<=state.band;
      const seq=(state.pulseSeq||0)+1,short=state.glow<target;
      next.pulseSeq=seq;
      next.lastPulse={ok,index:state.index,seq,...(ok?{}:{why:short?'short':'long'})};
      next.attempts++;
      if(ok){
        next.lit=[...state.lit,state.index];next.correct++;next.index++;next.glow=0;
        next.message='It has caught. Coal '+next.index+' goes into the thurible.';
      }else if(short)next.message='Too soon: it has not caught yet. Hold it in the flame a little longer.';
      else{next.glow=0;next.message='Too long: the coal crumbled. Take a fresh one.';}
    }
  }
  next.done=next.index>=state.goals;
  return next;
}
function practiceHandsOnResult(state){
  const units=state.id==='MG10'?2:1,goals=state.goals;
  return {correct:state.correct,total:Math.max(goals,state.attempts)*units,details:[]};
}
// ---------- MG13: At the altar ----------
const PRACTICE_ALTAR_MODES={prep:'Preparing the gifts',consecration:'The consecration',fraction:'Breaking the Host',full:'All three parts'};
const PRACTICE_ALTAR_THINGS={corporal:'Corporal',missal:'Roman Missal',purificator:'Purificator',chalice:'Chalice',paten:'Paten with the bread',ciborium:'Ciborium',wine:'Wine',water:'Water',bowl:'Jug and bowl'};
// kind: `place` a thing somewhere, `lift` it to a height, `pour`, let a `drop` fall, `do` something with it, or make a
// `gesture`. `zones`: where it may go; `notThere`: why not elsewhere. `before` and `voice`: words heard before and after,
// as [who, words, words as shown]. All of them have a recording.
const PRACTICE_ALTAR_STEPS=[
  {id:'corporal',phase:'prep',kind:'place',object:'corporal',zones:['centre'],ask:'Spread the corporal.',hint:'The square linen cloth goes in the middle of the altar.',why:'The bread and wine will stand on the corporal.',ref:'GIRM 73, 139'},
  {id:'missal',phase:'prep',kind:'place',object:'missal',zones:['left'],ask:'Bring the Roman Missal.',hint:'Here the book goes on the left, so that the Priest can read from it.',why:'The Priest reads the prayers from the Missal.',ref:'GIRM 73, 139'},
  {id:'purificator',phase:'prep',kind:'place',object:'purificator',zones:['right'],ask:'Lay down the purificator.',hint:'This small cloth lies beside the corporal, on the right.',why:'The chalice is dried with the purificator.',ref:'GIRM 73, 139'},
  {id:'chalice',phase:'prep',kind:'place',object:'chalice',zones:['right'],ask:'Bring the chalice.',hint:'It waits on the right, because the wine is poured there.',notThere:'Not there yet. The chalice is still empty, and the wine is poured at the side of the altar.',why:'The empty chalice waits at the side, where the wine is poured.',ref:'GIRM 139, 142'},
  {id:'paten',phase:'prep',kind:'place',object:'paten',zones:['left','right'],ask:'The gifts are brought up. Bring the paten.',tip:'It holds the large host.',hint:'It waits at one side, left or right.',notThere:'Not on the corporal yet. First he lifts it up and blesses God.',why:'The paten waits at the side until the bread is offered.',ref:'GIRM 140\u2013141'},
  {id:'ciborium',phase:'prep',kind:'place',object:'ciborium',zones:['centre'],ask:'Bring the ciborium.',tip:'It holds the hosts for the people.',hint:'It goes onto the corporal in the middle and stays there.',why:'The ciborium stands on the corporal. Its hosts are offered together with the large one.',ref:'GIRM 73, 141'},
  {id:'offerBread',phase:'prep',kind:'lift',object:'paten',height:'low',ask:'What does he lift to offer the bread?',hint:'The paten with the large host. The ciborium stays on the corporal.',lift:'Hold the paten a little above the altar.',why:'He raises only the paten, a little, once for all the bread, and then puts it on the corporal.',ref:'GIRM 141',voice:[['P','Blessed are you, Lord God of all creation','Blessed are you, Lord God of all creation\u2026']]},
  {id:'wine',phase:'prep',kind:'pour',object:'wine',ask:'What goes into the chalice first?',tip:'He stands at the side of the altar.',hint:'First the wine, then a little water.',why:'The wine is poured first, at the side of the altar.',ref:'GIRM 142'},
  {id:'water',phase:'prep',kind:'drop',object:'water',ask:'And what is added to the wine?',hint:'A little water.',why:'Only a little water is added to the wine.',ref:'GIRM 142',voice:[['P','By the mystery of this water and wine may we come to share in the divinity of Christ who humbled himself to share in our humanity.']]},
  {id:'offerWine',phase:'prep',kind:'lift',object:'chalice',height:'low',ask:'What does he offer now?',hint:'The chalice.',lift:'Hold the chalice a little above the altar.',why:'He raises the chalice a little with both hands, and then puts it on the corporal.',ref:'GIRM 142',voice:[['P','Blessed are you fruit of the vine','Blessed are you\u2026 fruit of the vine\u2026']]},
  {id:'wash',phase:'prep',kind:'do',object:'bowl',ask:'What does he do next, at the side?',hint:'He washes his hands.',why:'He washes his hands at the side of the altar.',ref:'GIRM 145',voice:[['P','Wash me, O Lord, from my iniquity and cleanse me from my sin.']]},
  {id:'prayer',phase:'prep',kind:'gesture',gesture:'open',ask:'The Prayer over the Offerings.',tip:'How does he hold his hands?',hint:'He opens his hands to pray for everyone.',why:'He says the Prayer over the Offerings with open hands, and everyone answers Amen.',ref:'GIRM 146',
    before:[['P','Pray, brethren, that my sacrifice and yours may be acceptable to God, the almighty Father.'],['ppl','May the Lord accept the sacrifice at your hands for the praise and glory of his name, for our good and the good of all his holy Church.']],voice:[['ppl','Amen.']]},
  {id:'epiclesis',phase:'consecration',kind:'gesture',gesture:'over',ask:'He asks for the Holy Spirit to come upon the gifts.',tip:'How does he hold his hands?',hint:'He holds them over the bread and wine.',why:'He holds his hands over the gifts as he asks for the Holy Spirit.',ref:'GIRM 79c',voice:[['P','Make holy, therefore, these gifts, we pray','Make holy, therefore, these gifts, we pray\u2026']]},
  {id:'body',phase:'consecration',kind:'do',object:'paten',ask:'What does he take first?',hint:'He takes the bread.',why:'He takes the bread and says the words of Jesus.',ref:'GIRM 79d',voice:[['P','TAKE THIS, ALL OF YOU, AND EAT OF IT, FOR THIS IS MY BODY, WHICH WILL BE GIVEN UP FOR YOU.']]},
  {id:'showHost',phase:'consecration',kind:'lift',height:'high',ask:'Show the Host to the people.',hint:'High enough for everyone to see.',lift:'Lift it high enough for everyone to see.',why:'He shows the Host to the people, puts it back on the paten, and genuflects.',ref:'GIRM 150, 274',bell:true},
  {id:'blood',phase:'consecration',kind:'do',object:'chalice',ask:'What does he take now?',hint:'He takes the chalice.',why:'He takes the chalice and says the words of Jesus.',ref:'GIRM 79d',voice:[['P','TAKE THIS, ALL OF YOU, AND DRINK FROM IT, FOR THIS IS THE CHALICE OF MY BLOOD DO THIS IN MEMORY OF ME.','TAKE THIS, ALL OF YOU, AND DRINK FROM IT, FOR THIS IS THE CHALICE OF MY BLOOD\u2026 DO THIS IN MEMORY OF ME.']]},
  {id:'showChalice',phase:'consecration',kind:'lift',height:'high',ask:'Show the chalice to the people.',hint:'High enough for everyone to see.',lift:'Lift it high enough for everyone to see.',why:'He shows the chalice to the people, puts it on the corporal, and genuflects.',ref:'GIRM 150, 274',bell:true},
  {id:'doxology',phase:'consecration',kind:'lift',object:['paten','chalice'],height:'mid',ask:'The end of the Eucharistic Prayer. What does he lift up?',tip:'Tap it.',hint:'The paten with the Host and the chalice, both together.',lift:'Lift them both up.',why:'He lifts up the paten with the Host and the chalice together, and everyone answers Amen.',ref:'GIRM 151',voice:[['P','Through him, and with him, and in him, O God, almighty Father, in the unity of the Holy Spirit, all glory and honor is yours, for ever and ever.'],['ppl','Amen.']]},
  {id:'breakHost',phase:'fraction',kind:'do',ask:'Lamb of God\u2026 Break the Host.',tip:'Tap it, or swipe across it.',hint:'He breaks the Host in two over the paten.',why:'He breaks the Host over the paten while the Lamb of God is sung.',ref:'GIRM 83, 155',voice:[['ppl','Lamb of God, you take away the sins of the world grant us peace.','Lamb of God, you take away the sins of the world\u2026 grant us peace.']]},
  {id:'particle',phase:'fraction',kind:'do',ask:'Break off a small piece.',tip:'Tap the left half.',hint:'A small piece comes from one of the halves.',why:'He breaks a small piece from the Host.',ref:'GIRM 83, 155'},
  {id:'commingle',phase:'fraction',kind:'place',zones:['chalice'],ask:'Where does the small piece go?',tip:'Tap the place.',hint:'It goes into the chalice.',notThere:'Not there. It goes into the chalice.',why:'He puts the small piece into the chalice: the Body and Blood of the Lord are one.',ref:'GIRM 83, 155',voice:[['P','May this mingling of the Body and Blood of our Lord Jesus Christ bring eternal life to us who receive it.']]},
  {id:'behold',phase:'fraction',kind:'lift',height:'low',over:'chalice',ask:'Show the people the Lamb of God.',hint:'He holds the Host a little above the chalice.',lift:'Hold the broken Host together, a little above the chalice.',why:'He genuflects, and holds the Host a little above the paten or the chalice, facing the people.',ref:'GIRM 157',voice:[['P','Behold the Lamb of God, behold him who takes away the sins of the world. Blessed are those called to the supper of the Lamb.'],['ppl','Lord, I am not worthy that you should enter under my roof, but only say the word and my soul shall be healed.']]}
];
function practiceAltarRound(mode='prep'){
  if(!Object.hasOwn(PRACTICE_ALTAR_MODES,mode))throw new RangeError('Unsupported altar practice mode');
  return {id:'MG13',mode,steps:PRACTICE_ALTAR_STEPS.filter(s=>mode==='full'||s.phase===mode),index:0,selected:null,missed:[],ok:null,message:'',done:false};
}
// action: 'select:thing', 'zone:place', 'gesture:open' or 'gesture:over', 'do' when the lifting, pouring or breaking is
// done, and 'slip:words' when it went wrong. The first try at each step counts.
function practiceAltarAction(state,action){
  if(state.done)return state;
  const step=state.steps[state.index],[verb,what]=[action.split(':')[0],action.slice(action.indexOf(':')+1)],things=[].concat(step.object||[]);
  const miss=message=>({...state,ok:false,message,missed:state.missed.includes(step.id)?state.missed:[...state.missed,step.id]});
  const pass=()=>{const index=state.index+1;return {...state,ok:true,index,selected:null,message:step.why,done:index>=state.steps.length};};
  if(verb==='slip')return miss(what);
  if(verb==='select'){
    if(!things.length||state.selected)return state;
    return things.includes(what)?{...state,ok:null,selected:what,message:''}:miss('Not that yet. '+step.hint);
  }
  if(verb==='zone'){
    if(step.kind!=='place'||things.length&&!state.selected)return state;
    return step.zones.includes(what)?pass():miss(step.notThere&&(what==='centre'||!things.length)?step.notThere:'Not there. '+step.hint);
  }
  if(verb==='gesture'){
    if(step.kind!=='gesture')return state;
    return step.gesture===what?pass():miss('Not like that. '+step.hint);
  }
  if(verb==='do'&&!['place','gesture'].includes(step.kind)&&(!things.length||state.selected))return pass();
  return state;
}
function practiceAltarResult(state){
  const details=state.steps.map(s=>({correct:!state.missed.includes(s.id),text:s.why,ref:s.ref}));
  return {correct:details.filter(d=>d.correct).length,total:details.length,details};
}
const PRACTICE_SCENARIOS=[
  {id:'weekday',name:'Weekday Mass - one altar server',fields:{serverCount:1,deacon:false,incense:false,lectorProcession:false,giftsProcession:false}},
  {id:'sunday',name:'Sunday Mass - four altar servers',fields:{serverCount:4,deacon:false,incense:false,lectorProcession:false,giftsProcession:true}},
  {id:'incense',name:'Sunday Mass - five altar servers, incense and Deacon',fields:{serverCount:5,deacon:true,incense:true,lectorProcession:false,giftsProcession:true}},
  {id:'lector',name:'Sunday Mass - cross-bearer and processing lector',fields:{serverCount:2,deacon:false,incense:false,lectorProcession:true,giftsProcession:true}}
];
function practiceOptions(id){
  const scenario=PRACTICE_SCENARIOS.find(s=>s.id===id);
  if(!scenario)throw new RangeError('Unsupported practice scenario');
  return normaliseGameOptions('MC',{...scenario.fields,lector:true,collection:false}).options;
}
// The facts of a scenario that decide the answers, in one line.
function practiceScenarioBrief(id){
  const o=practiceOptions(id);
  return [o.serverCount===1?'1 altar server':o.serverCount+' altar servers',o.deacon?'a Deacon':'no Deacon',
    o.incense?'incense':'no incense',...(o.lectorProcession?['a lector in the procession']:[]),
    o.giftsProcession?'the people bring up the gifts':'nobody brings up the gifts'].join(' \u00B7 ');
}
// Where everyone is in the middle of a moment of the Mass, on the floor plan, for a small 3D tableau.
function practiceTableau(key){
  const step=ORIGINAL_STEPS[key];
  if(!step)throw new RangeError('Unsupported Mass moment');
  const at=Object.fromEntries(Object.entries(HOME).map(([who,p])=>[who,p.slice()]));
  for(let k=0;k<=key;k++){
    for(const [who,moves] of Object.entries(ORIGINAL_STEPS[k].mv||{})){
      for(const move of Array.isArray(moves)?moves:[moves])
        if(k<key||move.a<=.55)at[who]=move.p[move.p.length-1].slice();
    }
  }
  const posture=Array.isArray(step.posture)?step.posture.filter(([,t])=>t<=.5).pop()[0]:step.posture;
  return {key,posture,at,orans:!!step.orans?.P,raise:step.raise?.[0]?.[0]||''};
}
function practiceChurchRound(entries,seed,count=5,met=[]){
  const clues={
    altar:['The table at the centre of the Eucharistic celebration.','GIRM 296'],
    ambo:['The place from which the readings are proclaimed.','GIRM 309'],
    chair:['The seat of the minister who presides.','GIRM 310'],
    credence:['The table where vessels and the hand-washing set are prepared.','GIRM 118c'],
    tabernacle:['The place where the Blessed Sacrament is reserved.','GIRM 314'],
    missal:['The book containing the prayers of the Mass.','GIRM 118a'],
    chalice:['The cup prepared for the Eucharistic celebration.','GIRM 118c'],
    cross:['The cross carried at the entrance.','GIRM 120b']
  };
  return unmetFirst(shuffled(entries.filter(e=>clues[e.key]&&
    (e.kind==='object'?!['altar','ambo','chair','credence','tabernacle'].includes(e.key):e.kind==='place')),seededRandom(seed)),met,'key')
    .slice(0,count).map(e=>({...e,clue:clues[e.key][0],ref:clues[e.key][1]}));
}
function practiceSacristyRound(id,seed){
  const options=practiceOptions(id);
  // A bounded cupboard exercise, not a claim to cover every preparation duty.
  const pool=new Set(['lectionary','missal','chalice','water','wine','ciborium',
    'procCross','procCandles','altarCross','gospels','gospelsAltar','thurible','chalice2','aspersory']);
  return shuffled(sacristanSetup(options).filter(item=>pool.has(item.id)),seededRandom(seed));
}
// One object at a time. Where the same thing is listed twice (carried in, or already in place), only the
// copy needed today is dealt, so the player is never asked about both.
function practiceSacristyCards(id,seed){
  const items=practiceSacristyRound(id,seed),twins=[['gospels','gospelsAltar'],['procCross','altarCross']];
  const drop=new Set();
  for(const pair of twins){
    const [a,b]=pair.map(key=>items.find(item=>item.id===key));
    if(a&&b)drop.add(a.needed?b.id:a.id);
  }
  return items.filter(item=>!drop.has(item.id));
}
// `more`: the cross, the candles or the cruets can be missing too.
function practiceInspectionRound(seed,{scenes=6,more=false}={}){
  const random=seededRandom(seed);
  const faults=shuffled(['chalice','lectionary','missal','missingBook','cloth',...(more?['cross','candles','cruets']:[])],random).slice(0,scenes-2);
  return shuffled([...faults,'ready','ready'],random).map((fault,index)=>{
    const props={chalice:'credence',lectionary:'ambo',missal:'chair'};
    if(fault==='chalice')props.chalice='altar';
    if(fault==='lectionary')props.lectionary='chair';
    if(fault==='missal')props.missal='ambo';
    if(fault==='missingBook')delete props.lectionary;
    return {id:index,fault,props,cloth:fault!=='cloth',cross:fault!=='cross',candles:fault!=='candles',cruets:fault!=='cruets',gospels:random()<.5,
      hint:fault==='ready'?'Check the books, vessels and altar cloth. A permitted arrangement is not an error.':
        fault==='cloth'?'Look at the altar surface.':
        fault==='cross'?'Look at what stands near the altar.':fault==='candles'?'Look at what should burn during Mass.':
        fault==='cruets'?'Count what is ready for the preparation of the gifts.':
        fault==='missingBook'?'Look at the reading place.':'Check where each book and vessel has been prepared.'};
  });
}
function practiceInspectionAnswer(scene,target){
  const cases={
    ready:{target:'nothing',text:'Nothing wrong in this supported preparation set: Lectionary at the ambo, Missal near the chair, chalice at the credence and white altar cloth in place.',ref:'GIRM 117-118'},
    chalice:{target:'chalice',text:'Before Mass, prepare the chalice at the credence, not on the altar. It is brought to the altar at the preparation of the gifts.',ref:'GIRM 118c, 306'},
    lectionary:{target:'lectionary',text:'The Lectionary belongs at the ambo, not on the chair.',ref:'GIRM 118b'},
    missal:{target:'missal',text:'Prepare the Missal near the chair, not on the ambo.',ref:'GIRM 118a'},
    missingBook:{target:'ambo',text:'The reading place is missing its Lectionary. Prepare it at the ambo.',ref:'GIRM 118b'},
    cloth:{target:'altar',text:'The altar needs at least one white cloth before this ordinary Mass.',ref:'GIRM 117'},
    cross:{target:'crossStand',text:'On or close to the altar there is a cross with the figure of Christ crucified. Nobody carries one in today, so it must be in place.',ref:'GIRM 117'},
    candles:{target:'altar',text:'At least two lighted candles stand on or next to the altar. Nobody carries them in today, so they must be in place.',ref:'GIRM 117'},
    cruets:{target:'credence',text:'The wine and the water belong on the credence table, because nobody brings up the gifts today.',ref:'GIRM 118c'}
  };
  const answer=cases[scene.fault];
  if(!answer)throw new RangeError('Unsupported inspection scene');
  return {...answer,correct:target===answer.target};
}
function practiceProcessionRound(id,seed){
  const options=practiceOptions(id),team=serverTeam(options.serverCount);
  const ranks=procOrder(options,team).map((name,index)=>{
    const role={'Thurifer':'T','Cross-bearer':'X','Candle-bearers':'C1',
      'Cross between candles':'X','Altar server':'S','Lector':'L','Deacon':'D','Priest':'P'}[name];
    const carry=preMassTasks(role,options,team).find(task=>task.id==='carry');
    return {id:String(index),name,kit:name==='Cross between candles'?'Processional cross and two candles':
      name==='Candle-bearers'?'Two processional candles':carry?carry.correct:'No carried object in this exercise',
      ref:carry?carry.ref:'GIRM 120; simplified arrangement'};
  });
  return {ranks,available:shuffled(ranks,seededRandom(seed)),
    kits:[...new Set(ranks.map(r=>r.kit).concat(['The Roman Missal','The chalice']))]};
}
function practiceSacristyResult(items,placements){
  const details=items.map(item=>{
    const chosen=placements[item.id]||'cupboard';
    const correct=item.needed?item.places.includes(chosen):chosen==='cupboard';
    return {id:item.id,correct,text:item.name+': '+(item.needed?item.places.join(' or '):'leave in the cupboard'),
      ref:item.ref};
  });
  return {correct:details.filter(d=>d.correct).length,total:details.length,details};
}
function practiceProcessionResult(ranks,order,kits){
  const details=ranks.map((rank,index)=>({id:rank.id,
    correct:order[index]===rank.id&&kits[rank.id]===rank.kit,
    text:(index+1)+'. '+rank.name+' - '+rank.kit,ref:rank.ref}));
  return {correct:details.filter(d=>d.correct).length,total:details.length,details};
}
function practiceScenarioSteps(id){
  const options=practiceOptions(id);
  const removed=new Set(options.incense?[]:[2,20]);
  const weekday=id==='weekday';
  if(!options.gloria||weekday)removed.add(7);
  if(!options.creed||weekday)removed.add(15);
  if(!options.secondReading||weekday)removed.add(11);
  if(options.introductory!=='A')removed.add(6);
  return ORIGINAL_STEPS.map((step,key)=>({...step,key})).filter(step=>!removed.has(step.key));
}
const PRACTICE_SEQUENCE_SCENARIOS=[
  ['sunday','Sunday Mass'],
  ['weekday','Weekday Mass'],
  ['incense','Sunday Mass with incense']
];
function practiceSequenceRound(scenarioId,seed,{next=4,order=2,near=10}={}){
  const steps=practiceScenarioSteps(scenarioId);
  const random=seededRandom(seed);
  const postureName=p=>typeof p==='string'?p:Array.isArray(p)&&p[0]?p[0][0]:'stand';
  // Pick distinct step indices (0 <= i < steps.length - 1) for "what comes next?"
  const nextIndices=shuffled(Array.from({length:steps.length-1},(_,i)=>i),random).slice(0,next);
  const nextQuestions=nextIndices.map((idx,qIdx)=>{
    const cur=steps[idx],nxt=steps[idx+1];
    const pool=steps.filter((_,j)=>j!==idx&&j!==idx+1)
      .sort((a,b)=>Math.abs(steps.indexOf(a)-idx)-Math.abs(steps.indexOf(b)-idx));
    const nearby=pool.slice(0,Math.min(near,pool.length));
    const distractors=shuffled(nearby,random).slice(0,3);
    const options=shuffled([nxt,...distractors],random).map(s=>({
      id:String(s.key),title:s.title,part:s.part,posture:postureName(s.posture)
    }));
    const excerpt=(cur.text||'').length>140?cur.text.slice(0,137).replace(/\s+\S*$/,'')+'...':(cur.text||'');
    return {
      id:'seq-next-'+qIdx,kind:'next',
      current:{id:String(cur.key),title:cur.title,part:cur.part,posture:postureName(cur.posture),text:excerpt,ref:cur.ref||''},
      options,correctId:String(nxt.key),correctTitle:nxt.title,ref:nxt.ref||cur.ref||'GIRM'
    };
  });
  // Pick non-overlapping 4-step windows for ordering.
  const windows=[];
  for(let k=0;k<=steps.length-4;k+=4)windows.push(k);
  const chosenStarts=shuffled(windows,random).slice(0,order);
  const orderQuestions=chosenStarts.map((start,qIdx)=>{
    const slice=steps.slice(start,start+4);
    const items=slice.map(s=>({id:String(s.key),title:s.title,part:s.part,posture:postureName(s.posture),ref:s.ref||''}));
    const correctOrder=items.map(x=>x.id);
    let initialOrder=shuffled(correctOrder,random);
    if(initialOrder.every((id,i)=>id===correctOrder[i]))initialOrder=[initialOrder[1],initialOrder[0],...initialOrder.slice(2)];
    const parts=[...new Set(items.map(x=>x.part))];
    return {
      id:'seq-order-'+qIdx,kind:'order',partLabel:parts.join(' -> '),
      items,initialOrder,correctOrder,
      ref:items.map(x=>x.ref).find(Boolean)||'Order of Mass'
    };
  });
  return shuffled([...nextQuestions,...orderQuestions],random);
}
function practiceSequenceAnswer(question,answer){
  if(!question||(question.kind!=='next'&&question.kind!=='order'))
    throw new RangeError('Unsupported sequence question');
  if(question.kind==='next'){
    const correct=answer===question.correctId;
    return {correct,target:question.correctId,
      text:'After '+question.current.title+' comes '+question.correctTitle+'.',ref:question.ref};
  }
  const correct=Array.isArray(answer)&&answer.length===question.correctOrder.length&&
    answer.every((id,i)=>id===question.correctOrder[i]);
  const names=question.correctOrder.map(id=>question.items.find(x=>x.id===id)?.title||id);
  return {correct,text:'Correct order: '+names.join(' -> ')+'.',ref:question.ref};
}
const PRACTICE_BOOK_ROLES=[
  ['P','Priest \u2014 Sunday Roman Missal'],
  ['P_WEEKDAY','Priest \u2014 Weekday Roman Missal'],
  ['D','Deacon \u2014 Book of the Gospels & Prayers'],
  ['PEW','Congregation \u2014 Pew Missal']
];
const PRACTICE_RIBBON_COLOURS=[
  {id:'gold',name:'Gold ribbon',hex:'#c8962e'},
  {id:'crimson',name:'Crimson ribbon',hex:'#9f2d2d'},
  {id:'green',name:'Green ribbon',hex:'#2f6f46'},
  {id:'ivory',name:'Ivory ribbon',hex:'#6f6351'},
  {id:'violet',name:'Violet ribbon',hex:'#6a3d8f'},
  {id:'blue',name:'Blue ribbon',hex:'#2b62c0'}
];
function practiceBookRound(roleId,seed,count=4){
  const spec={
    P:{sayRole:'P',scenario:'incense',bookName:'Roman Missal (Sunday)'},
    P_WEEKDAY:{sayRole:'P',scenario:'weekday',bookName:'Roman Missal (Weekday)'},
    D:{sayRole:'D',scenario:'incense',bookName:'Book of the Gospels & Deacon Prayers'},
    PEW:{sayRole:'ppl',scenario:'incense',bookName:'Pew Missal'}
  }[roleId];
  if(!spec)throw new RangeError('Unsupported book role');
  const random=seededRandom(seed);
  const steps=practiceScenarioSteps(spec.scenario);
  const pages=buildBook(spec.sayRole,steps);
  const todaySections=[];
  pages.forEach((page,pageIndex)=>{
    for(const sec of page.sections){
      if(sec.today)todaySections.push({pageIndex,part:page.part,key:sec.key,title:sec.title,ref:sec.ref||'Order of Mass',lines:sec.lines});
    }
  });
  // Spread across distinct pages first, then fill up.
  const pageGroups=shuffled(pages.map((_,i)=>i),random);
  const picked=[];
  for(const pi of pageGroups){
    if(picked.length>=count)break;
    const pool=todaySections.filter(s=>s.pageIndex===pi&&!picked.some(p=>p.key===s.key));
    if(pool.length)picked.push(shuffled(pool,random)[0]);
  }
  const rest=shuffled(todaySections.filter(s=>!picked.some(p=>p.key===s.key)),random);
  while(picked.length<count&&rest.length)picked.push(rest.shift());
  const targets=picked.map((sec,idx)=>{
    const rawLine=sec.lines[0]||'';
    const clean=rawLine.replace(/[♪]/g,'').trim();
    const excerpt=clean.length>72?clean.slice(0,69).replace(/\s+\S*$/,'')+'...':clean;
    return {
      id:'ribbon-'+idx,
      ribbon:PRACTICE_RIBBON_COLOURS[idx],
      key:sec.key,pageIndex:sec.pageIndex,part:sec.part,title:sec.title,
      excerpt,
      clue:'In '+sec.part+', find the text beginning: "'+excerpt+'"',
      ref:sec.ref
    };
  });
  return {roleId,bookName:spec.bookName,pages,targets};
}
function practiceBookRibbonResult(targets,placements){
  const map=placements||{};
  const details=targets.map(t=>{
    const chosen=map[t.id];
    const correct=chosen===t.key;
    return {id:t.id,correct,text:t.ribbon.name+' -> '+t.title+' ('+t.part+')',ref:t.ref};
  });
  return {correct:details.filter(d=>d.correct).length,total:details.length,details};
}
function practiceBookFindAnswer(target,chosenKey){
  if(!target)throw new RangeError('Unsupported book target');
  const correct=chosenKey===target.key;
  return {correct,target:target.key,text:target.title+' is in '+target.part+'.',ref:target.ref};
}
// ---------- MG08: Pack away properly ----------
// Where things go in the sacristy after Mass. Some places are there to be avoided.
const PRACTICE_PACK_PLACES=[
  ['shelf','Book shelf'],['cupboard','Cupboard'],['rail','Vestment rail'],
  ['priest','The Priest'],['sink','Sink'],['sacrarium','Sacrarium'],['garden','Garden'],
  ['stand','Cross stand'],['basket','Linen basket'],['bucket','Sand bucket'],['bin','Rubbish bin']
];
const PACK_EARTH=['garden','sacrarium'],PACK_SEWER='The sink drains into the sewer. ';
// no: what to say for a place that is wrong for a reason worth knowing. always: dealt in every round.
const PRACTICE_PACK_ITEMS=[
  {id:'holyWater',name:'Leftover holy water',places:PACK_EARTH,always:true,ref:HOLY_WATER_REF,reason:HOLY_WATER_WHY,
    no:{sink:PACK_SEWER+'Holy water is blessed, so it goes back to the earth.',cupboard:'Pour the water out first. Where may blessed water go?'}},
  {id:'preciousBlood',name:'A chalice with some of the Precious Blood left',places:['priest'],always:true,ref:'GIRM 163; Redemptionis Sacramentum 107',
    reason:'What is left of the Precious Blood is consumed by the Priest or another minister. It is never poured away.',
    no:{sink:'Never! The Precious Blood is never poured away.',sacrarium:'Never, not even into the sacrarium. The Precious Blood is not poured away.',garden:'Never! The Precious Blood is not poured on the ground.',
      cupboard:'Not yet: it must be consumed and the chalice purified first. Who does that?'}},
  {id:'hosts',name:'A ciborium with some Hosts left',places:['priest'],ref:'GIRM 163',
    reason:'The Priest consumes the Hosts or takes them to the tabernacle.',
    no:{cupboard:'The Blessed Sacrament is kept only in the tabernacle. Who takes it there?',sacrarium:'Never! The Blessed Sacrament is never put into the sacrarium.'}},
  {id:'charcoal',name:'Hot charcoal from the thurible',places:['bucket'],when:o=>o.incense,always:true,ref:'Judgement call (fire safety)',
    reason:'In sand it can cool safely.',no:{bin:'Hot charcoal would set the bin on fire!',garden:'Dry leaves could catch fire. Let it cool safely first.',cupboard:'It is still burning hot!'}},
  {id:'firstRinse',name:'Water from the first wash of the altar linens',places:PACK_EARTH,ref:'Redemptionis Sacramentum 120',
    reason:'The first washing is done by hand, and that water goes into the sacrarium or the ground. After that they are washed as usual.',
    no:{sink:PACK_SEWER+'This water touched the linens used at the altar, so it goes into the earth.'}},
  {id:'linens',name:'Used purificators and corporal',places:['basket'],ref:'Redemptionis Sacramentum 120; GIRM 105',reason:'They are washed by hand first, apart from other washing.',
    no:{bin:'These are altar linens. They are washed and used again.',cupboard:'They were used at this Mass. They need washing first.'}},
  {id:'flowerWater',name:'Old water from the flower vases',places:['sink','garden'],ref:'',reason:'It is ordinary water, so the sink will do. The garden is glad of it too.',
    no:{sacrarium:'The sacrarium is kept for blessed things and for water used to clean the holy vessels and linens.'}},
  {id:'vestments',name:'The vestments',places:['rail'],ref:'GIRM 105',reason:'Hung up, they stay free of creases.',no:{basket:'They are not washed after every Mass. Hang them up.'}},
  {id:'books',name:'The Missal, Lectionary and Book of the Gospels',places:['shelf'],ref:'GIRM 105',reason:'The Lectionary and the Book of the Gospels are treated with special care.'},
  {id:'vessels',name:'The clean chalice, paten and ciborium',places:['cupboard'],ref:'GIRM 163, 183, 279',reason:'They were purified at Mass, so they can be washed, dried and locked away.'},
  {id:'cruets',name:'The rinsed cruets',places:['cupboard'],ref:'GIRM 105',reason:'Clean and dry, they are ready for the next Mass.'},
  {id:'bell',name:'The altar bell',places:['cupboard'],when:o=>o.bells.epiclesis||o.bells.elevation,ref:'GIRM 105',reason:'It will be needed at the next Mass.'},
  {id:'boat',name:'The incense boat',places:['cupboard'],when:o=>o.incense,ref:'GIRM 105',reason:'Incense must stay dry.'},
  {id:'procSet',name:'The processional cross and candles',places:['stand'],when:(o,team)=>team.includes('X')||team.includes('C1'),ref:'GIRM 105',reason:'The cross stands upright, ready to lead the next procession.'},
  {id:'newsletters',name:'Last week\u2019s newsletters',places:['bin'],ref:'',reason:'Plain paper is just rubbish.'}
];
function practicePackAwayRound(scenarioId,seed,count=10){
  const options=practiceOptions(scenarioId),team=serverTeam(options.serverCount),random=seededRandom(seed);
  const used=PRACTICE_PACK_ITEMS.filter(item=>!item.when||item.when(options,team));
  const always=used.filter(item=>item.always),rest=shuffled(used.filter(item=>!item.always),random);
  return shuffled([...always,...rest.slice(0,count-always.length)],random);
}
function practicePackAwayDrop(item,placeId){
  const place=PRACTICE_PACK_PLACES.find(([id])=>id===placeId);
  if(!place)throw new RangeError('Unsupported sacristy place');
  const correct=item.places.includes(placeId);
  return {correct,text:correct?item.reason:item.no?.[placeId]||
    (placeId==='priest'?'The Priest does not need this. Try another place.':'It does not go there. Try another place.')};
}
// choices: the first place tried for each thing.
function practicePackAwayResult(items,choices){
  const names=Object.fromEntries(PRACTICE_PACK_PLACES);
  const details=items.map(item=>({id:item.id,correct:item.places.includes(choices?.[item.id]),
    text:item.name+' \u2192 '+item.places.map(id=>names[id]).join(' or ')+(item.reason?'. '+item.reason:''),ref:item.ref}));
  return {correct:details.filter(d=>d.correct).length,total:details.length,details};
}
// ---------- MG14: Ring the tower bells ----------
// Tunes are written in scale degrees: "5," is below the key note, "2'" above it; ":2" is two beats; "~" is a
// bell kept swinging. All are older than 1900: Beethoven 1824, Wade's Adeste fideles 1751, Gruber 1818 and the
// Genevan psalter 1551. "L1" names a bell instead, for ringing that is not a tune.
const PRACTICE_BELL_TUNES={
  angelus:{name:'The Angelus',bells:1,root:55,bpm:60,easy:.92,
    score:'L1:2 L1:2 L1:7 / L1:2 L1:2 L1:7 / L1:2 L1:2 L1:7 / L1:1.5 L1:1.5 L1:1.5 L1:1.5 L1:1.5 L1:1.5 L1:1.5 L1:1.5 L1:4',
    words:['The Angel of the Lord declared unto Mary: and she conceived of the Holy Spirit. Hail Mary\u2026',
      'Behold the handmaid of the Lord: be it done unto me according to your word. Hail Mary\u2026',
      'And the Word was made flesh: and dwelt among us. Hail Mary\u2026','Let us pray\u2026']},
  call:{name:'Call to Mass',bells:4,root:60,bpm:104,easy:.74,lanePitches:[0,2,4,7],
    score:'L1:2 L1:2 L1:2 L1:2 / L2 L1 L2 L1 L2 L1 L2 L1 / L3 L2 L1:2 L3 L2 L1:2 L3 L2 L1:2 / L4 L3 L2 L1 L4 L3 L2 L1 L4 L3 L2 L1 / L3 L4 L1 L2 L3 L4 L1 L2 / L4 L3 L2 L1 L4 L3 L2 L1:5~'},
  joyful:{name:'Joyful, joyful',bells:4,root:62,bpm:112,easy:.72,
    score:'3 3 4 5 5 4 3 2 1 1 2 3 3:1.5 2:.5 2:2 / 3 3 4 5 5 4 3 2 1 1 2 3 2:1.5 1:.5 1:2 / 2 2 3 1 2 3:.5 4:.5 3 1 2 3:.5 4:.5 3 2 1 2 5,:2 / 3 3 4 5 5 4 3 2 1 1 2 3 2:1.5 1:.5 1:5~'},
  faithful:{name:'O come, all ye faithful',bells:4,root:67,bpm:112,easy:.72,
    score:"1 1:2 5, 1 2:2 5,:2 / 3 2 3 4 3:2 2 1 / 1:2 7, 6, 7, 1 2 3 7,:2 6,:1.5 5,:.5 5,:3 / 1 1 7, 1 2 1:2 5, 3 3 2 3 4 3:2 2 / 3 4 3 2 1 7,:2 1 4 3:2 2:1.5 1:.5 1:5~"},
  silent:{name:'Silent night',bells:4,root:58,bpm:92,easy:.8,
    score:"5:1.5 6:.5 5 3:3 5:1.5 6:.5 5 3:3 / 2':2 2' 7:3 1':2 1' 5:3 / 6:2 6 1':1.5 7:.5 6 5:1.5 6:.5 5 3:3 / 6:2 6 1':1.5 7:.5 6 5:1.5 6:.5 5 3:3 / 2':2 2' 4':1.5 2':.5 7 1':3 3':3 / 1' 5 3 5:1.5 4:.5 2 1:5~"},
  praise:{name:'Praise God (Old Hundredth)',bells:4,root:67,bpm:96,easy:.78,
    score:'1 1 7, 6, 5, 1 2 3:2 / 3 3 3 2 1 4 3 2:2 / 1 2 3 2 1 6, 7, 1:2 / 5 3 1 2 4 3 2 1:5~'}
};
const BELL_MODES={
  slow:{perfect:.13,good:.28,lead:2.6},standard:{perfect:.08,good:.18,lead:1.9},assisted:{perfect:9,good:9,lead:2.2}
};
function bellScore(tune){
  const steps=[0,2,4,5,7,9,11],notes=[];
  let beat=0;
  tune.score.split('/').forEach((part,section)=>{
    for(const token of part.trim().split(/\s+/)){
      const [,name,beats,hold]=/^([^:~]+)(?::([\d.]+))?(~)?$/.exec(token),length=Number(beats||1);
      const note={beat,beats:length,section,hold:!!hold};
      if(name[0]==='L'){note.lane=Number(name[1])-1;note.midi=tune.root+(tune.lanePitches?.[note.lane]||0);}
      else note.midi=tune.root+steps[name[0]-1]+12*((name.match(/'/g)||[]).length-(name.match(/,/g)||[]).length);
      notes.push(note);beat+=length;
    }
  });
  if(notes[0].lane===undefined){
    // Four ropes for more than four notes: lower notes on the left, shared out by how often they are rung.
    const pitches=[...new Set(notes.map(n=>n.midi))].sort((a,b)=>a-b);
    let before=0;
    const lane=new Map(pitches.map((p,i)=>{
      const count=notes.filter(n=>n.midi===p).length,middle=(before+count/2)/notes.length;before+=count;
      return [p,pitches.length<=4?i:Math.min(3,Math.floor(middle*4))];
    }));
    for(const n of notes)n.lane=lane.get(n.midi);
  }
  return {notes,beats:beat};
}
function practiceBells(tuneId,mode,quick=1){
  const tune=Object.hasOwn(PRACTICE_BELL_TUNES,tuneId)&&PRACTICE_BELL_TUNES[tuneId],rules=Object.hasOwn(BELL_MODES,mode)&&BELL_MODES[mode];
  if(!tune||!rules)throw new RangeError('Unsupported bell practice');
  const seconds=60/(tune.bpm*(mode==='standard'?1:tune.easy)*quick),{notes}=bellScore(tune);
  // At the easy pace the quick notes in between ring by themselves.
  const all=notes.map((n,i)=>({i,t:n.beat*seconds,lane:n.lane,midi:n.midi,section:n.section,
    hold:n.hold&&mode!=='assisted'?(n.beats-1.5)*seconds:0,auto:mode==='slow'&&n.beats<1}));
  return {id:'MG14',tune:tuneId,mode,bells:tune.bells,notes:all,sections:Math.max(...all.map(n=>n.section))+1,lead:rules.lead,
    time:-rules.lead-.6,marks:all.map(()=>''),streak:0,best:0,strays:0,peals:0,holding:null,last:null,seq:0,done:false};
}
const bellPending=state=>state.notes.find(n=>!n.auto&&!state.marks[n.i]);
function practiceBellsTick(state,seconds){
  if(state.done)return state;
  const rules=BELL_MODES[state.mode],next={...state,time:state.time+Math.max(0,Math.min(.25,seconds))};
  if(state.mode==='assisted'){
    // The music waits for the player.
    const wait=bellPending(state);
    if(wait)next.time=Math.min(next.time,wait.t);
  }
  for(const n of state.notes){
    if(next.marks[n.i])continue;
    if(n.auto?next.time>=n.t:next.time>n.t+rules.good){
      if(next.marks===state.marks)next.marks=state.marks.slice();
      next.marks[n.i]=n.auto?'auto':'missed';
      next.seq++;next.last={kind:next.marks[n.i],lane:n.lane,midi:n.midi,i:n.i};
      if(!n.auto)next.streak=0;
    }
  }
  if(next.holding&&next.time>=next.holding.until){next.peals++;next.holding=null;}
  if(!next.holding&&next.marks.every(Boolean)&&next.time>state.notes[state.notes.length-1].t+.6)next.done=true;
  return next;
}
function practiceBellsPull(state,lane){
  if(state.done)return state;
  const rules=BELL_MODES[state.mode],next={...state,seq:state.seq+1};
  let note=null;
  if(state.mode==='assisted'){const wait=bellPending(state);if(wait&&wait.lane===lane&&state.time>=wait.t-state.lead)note=wait;}
  else note=state.notes.find(n=>n.lane===lane&&!n.auto&&!state.marks[n.i]&&Math.abs(state.time-n.t)<=rules.good);
  if(!note){
    next.strays++;next.streak=0;
    next.last={kind:'stray',lane};return next;
  }
  const off=state.time-note.t,kind=Math.abs(off)<=rules.perfect?'perfect':'good';
  next.marks=state.marks.slice();next.marks[note.i]=kind;
  if(state.mode==='assisted')next.time=Math.max(state.time,note.t);
  next.streak++;next.best=Math.max(state.best,next.streak);
  next.last={kind,lane,midi:note.midi,i:note.i,early:off<0};
  if(note.hold)next.holding={i:note.i,lane,midi:note.midi,until:note.t+note.hold};
  return next;
}
function practiceBellsRelease(state,lane){
  if(!state.holding||state.holding.lane!==lane)return state;
  return {...state,holding:null};
}
function practiceBellsResult(state){
  const asked=state.notes.filter(n=>!n.auto),holds=asked.filter(n=>n.hold).length;
  const hit=asked.filter(n=>/perfect|good/.test(state.marks[n.i])).length;
  // A few stray pulls are forgiven; hammering every rope is not.
  return {correct:hit+state.peals,total:asked.length+holds+Math.max(0,state.strays-4),details:[]};
}
const PRACTICE_BELL_DAYS=[
  {id:'sunday',when:'Sunday morning, before Mass.',ring:true,why:'Bells call the people together for Mass.',ref:'Book of Blessings, blessing of bells'},
  {id:'vigil',when:'The Easter Vigil. The Gloria begins.',ring:true,why:'The bells ring again at the Gloria of the Easter Vigil.',ref:'Roman Missal, Easter Vigil'},
  {id:'thursday',when:'Holy Thursday evening. The Gloria begins.',ring:true,why:'Bells are rung during this Gloria. After it they are silent.',ref:'Roman Missal, Holy Thursday, n. 7'},
  {id:'friday',when:'Good Friday afternoon, before the service.',ring:false,why:'After the Gloria of Holy Thursday the bells are silent until the Gloria of the Easter Vigil, unless the Bishop decides otherwise.',ref:'Roman Missal, Holy Thursday, n. 7'},
  {id:'saturday',when:'Holy Saturday morning.',ring:false,why:'The bells wait for the Gloria of the Easter Vigil.',ref:'Roman Missal, Holy Thursday, n. 7'}
];
function practiceBellDays(seed){
  const random=seededRandom(seed+'|days'),pick=ring=>shuffled(PRACTICE_BELL_DAYS.filter(d=>d.ring===ring),random)[0];
  return shuffled([pick(true),pick(false)],random);
}

// ---------- MG15: Dress the Priest ----------
const PRACTICE_VEST_COLOURS=['green','purple','white','red','rose'];
const PRACTICE_VESTING=[
  {id:'alb',name:'Alb',why:'The alb goes on first, over his other clothes.',ref:'GIRM 336'},
  {id:'cincture',name:'Cincture',why:'The cincture ties the alb at the waist. Some albs fit without one.',ref:'GIRM 336'},
  {id:'stole',name:'Stole',why:'The stole goes over the alb.',ref:'GIRM 337, 340'},
  {id:'chasuble',name:'Chasuble',why:'The chasuble is worn over the alb and stole.',ref:'GIRM 337'}
];
// Hangs beside the Priest's own vestments, but is not for him to wear.
const PRACTICE_VEST_OTHER={id:'dalmatic',name:'Dalmatic',why:'The dalmatic is the vestment of the Deacon.',ref:'GIRM 338'};
const PRACTICE_VEST_MODES=[['dress','Dress the Priest'],['design','Design your own vestments']];
const PRACTICE_ALBS=[['plain','Plain alb'],['crosses','Alb with crosses'],['band','Alb with a woven band'],['lace','Alb with lace']];
const PRACTICE_CINCTURES=[['white','White cincture'],['gold','Gold cincture'],['both','White and gold cincture']];
const PRACTICE_STOLES=[['ends','Gold ends'],['crosses','Crosses'],['grain','Wheat and grapes'],['fringe','Long fringe']];
const PRACTICE_CHASUBLES=[['gothic','Gothic: wide'],['bell','Bell: very full'],['roman','Roman: open sides']];
const PRACTICE_BANDS=[['plain','No bands'],['column','One band'],['cross','A cross'],['y','A Y shape'],['twin','Two bands']];
const PRACTICE_SYMBOLS=[['none','No symbol'],['cross','Cross'],['ihs','IHS: Jesus'],['chirho','Chi-Rho: Christ'],['alpha','Alpha and Omega'],['grain','Wheat and grapes'],['dove','Dove: Holy Spirit'],['marian','Mary']];
const PRACTICE_CLOTHS={
  green:{name:'Green',use:'Green is for Ordinary Time.',ref:'GIRM 346c'},
  purple:{name:'Violet',use:'Violet is for Advent and Lent, and it may be worn at Masses for the Dead.',ref:'GIRM 346d'},
  white:{name:'White',use:'White is for the Easter and Christmas seasons, feasts of the Lord and of Our Lady, angels, and saints who were not martyrs.',ref:'GIRM 346a'},
  red:{name:'Red',use:'Red is for Palm Sunday, Good Friday, Pentecost, Apostles and martyrs.',ref:'GIRM 346b'},
  rose:{name:'Rose',use:'Rose may be used on two Sundays, Gaudete and Laetare, where it is the practice.',ref:'GIRM 346f'},
  gold:{name:'Gold',use:'Festive, more precious vestments may be used on more solemn days, even if they are not of the colour of the day.',ref:'GIRM 346g'},
  black:{name:'Black',use:'Black may be worn at Masses for the Dead, where it is allowed.',ref:'GIRM 346e'}
};
// How a vestment hangs once it is on: `turn` twists it round him, `level` lets one side hang lower, `ends` makes one
// end longer. The value runs from -1 to 1; more than 0 means too far to the right, or too low on the right, as seen.
const PRACTICE_STRAIGHT=.15;
const practiceStraight=value=>Math.abs(value)<=PRACTICE_STRAIGHT;
// `rules`: how many `days`, `more` of them to draw from, and those already `met`.
function practiceVestingRound(mode,seed,{days:count=4,more=false,met=[]}={}){
  if(!['easy','straight','day'].includes(mode))throw new RangeError('Unsupported vesting practice');
  const random=seededRandom(seed+'|vesting|'+mode),pick=list=>list[Math.floor(random()*list.length)];
  // At first four of the five colours; the first day is one on which only one colour is right.
  let days=mode==='day'?practiceColourRound(seed,Math.max(5,count),{more,met}):[];
  if(days.length){days=[...days.filter(d=>!d.also),...days.filter(d=>d.also)];const first=days.shift();days=[first,...shuffled(days,random).slice(0,count-1)];}
  // One set of one colour for the first two levels: not white, which would be hard to see against the alb.
  const set=pick(PRACTICE_VEST_COLOURS.filter(c=>c!=='white'));
  const make=(kind,colour=set,style)=>{
    if(kind==='alb'){const [id,name]=style||pick(PRACTICE_ALBS);return {kind,style:id,name};}
    if(kind==='cincture'){const [id,name]=pick(PRACTICE_CINCTURES);return {kind,style:id,name};}
    const word=PRACTICE_CLOTHS[colour].name;
    if(kind==='stole')return {kind,colour,style:pick(PRACTICE_STOLES)[0],name:word+' stole'};
    if(kind==='dalmatic')return {kind,colour,name:word+' dalmatic'};
    const [cut,label]=style||pick(PRACTICE_CHASUBLES);
    return {kind:'chasuble',colour,cut,bands:pick(PRACTICE_BANDS.slice(1))[0],symbol:pick(PRACTICE_SYMBOLS)[0],name:word+' chasuble, '+label.split(':')[0]};
  };
  const wrong=(day,n)=>shuffled(PRACTICE_VEST_COLOURS.filter(c=>c!==day.colour&&!day.also?.includes(c)),random).slice(0,n);
  const rail=i=>{
    const day=days[i];let list;
    if(!day){const albs=shuffled(PRACTICE_ALBS,random),cuts=shuffled(PRACTICE_CHASUBLES,random);
      list=[make('alb',set,albs[0]),make('alb',set,albs[1]),make('cincture'),make('stole'),make('stole'),make('chasuble',set,cuts[0]),make('chasuble',set,cuts[1]),make('dalmatic')];}
    else if(i===0)list=[make('alb'),make('cincture'),make('stole',day.colour),make('stole',wrong(day,1)[0]),make('chasuble',day.colour),...wrong(day,3).map(c=>make('chasuble',c))];
    else list=[...PRACTICE_VEST_COLOURS,...shuffled(PRACTICE_VEST_COLOURS,random).slice(0,3)].map(c=>make('chasuble',c));
    return shuffled(list,random).map((x,n)=>({...x,id:i+'-'+n}));
  };
  const kinds=PRACTICE_VESTING.map(v=>v.id),steps=[...kinds.map(kind=>({kind,day:0})),...days.slice(1).map((d,i)=>({kind:'chasuble',day:i+1}))];
  // At the harder levels most things go on crooked, but one of them is straight already.
  const crooked=mode==='easy'?[]:steps.filter(x=>mode==='straight'||['stole','chasuble'].includes(x.kind)),lucky=pick(crooked.length?crooked:[null]);
  for(const x of crooked){
    x.way=x.kind==='alb'?'level':x.kind==='chasuble'?random()<.65?'turn':'level':'ends';
    x.skew=x===lucky?0:(random()<.5?-1:1)*(.45+random()*.5);
  }
  return {id:'MG15',mode,colour:set,days,steps,rails:days.length?days.map((d,i)=>rail(i)):[rail(0)]};
}
function practiceVestingPick(round,index,item){
  const step=round.steps[index],day=round.days[step.day],rule=PRACTICE_VESTING.find(v=>v.id===step.kind);
  if(item.kind==='dalmatic')return {ok:false,say:PRACTICE_VEST_OTHER.why,ref:PRACTICE_VEST_OTHER.ref};
  if(item.kind!==step.kind){
    const worn=round.steps.slice(0,index).some(x=>x.kind===item.kind);
    return {ok:false,say:worn?'He is already wearing '+(item.kind==='alb'?'an alb':'a '+item.kind)+'.':'Not yet. Something else goes on before the '+item.kind+'.',ref:rule.ref};
  }
  if(!day||!item.colour)return {ok:true,say:rule.why,ref:rule.ref};
  const cloth=PRACTICE_CLOTHS[item.colour];
  if(!practiceColourAnswer(day,item.colour).correct)return {ok:false,colour:true,say:'Not '+cloth.name.toLowerCase()+' today. '+cloth.use,ref:cloth.ref};
  return {ok:true,say:item.kind==='stole'?rule.why+' It has the colour of the day.':day.why,ref:day.ref};
}
// tries: for each step, how many tries the choice and the straightening took.
function practiceVestingResult(round,tries){
  const worth=n=>n===1?2:n===2?1:0,details=[];
  round.steps.forEach((x,i)=>{
    const t=tries[i]||{},day=round.days[x.day],rule=PRACTICE_VESTING.find(v=>v.id===x.kind),coloured=day&&['stole','chasuble'].includes(x.kind);
    details.push({correct:t.pick===1,points:worth(t.pick),text:coloured?day.name+': '+day.why:rule.why,ref:coloured?day.ref:rule.ref});
    if(x.way)details.push({correct:t.fix===1,points:worth(t.fix),text:{alb:'The hem of the alb is level all round',cincture:'The two ends of the cincture hang equally low',stole:'Both sides of the stole hang equally low',chasuble:x.way==='turn'?'The middle of the chasuble is in the middle of his chest':'The chasuble hangs equally low on both sides'}[x.kind],ref:''});
  });
  return {correct:details.reduce((n,d)=>n+d.points,0),total:details.length*2,details};
}
// ---------- design your own ----------
const PRACTICE_DESIGN_STEPS=[
  {id:'alb',ask:'Choose an alb',choices:PRACTICE_ALBS},
  {id:'cincture',ask:'Choose a cincture',choices:PRACTICE_CINCTURES},
  {id:'colour',ask:'Choose the colour',choices:Object.entries(PRACTICE_CLOTHS).map(([id,c])=>[id,c.name])},
  {id:'stole',ask:'Decorate the stole',choices:PRACTICE_STOLES},
  {id:'cut',ask:'Choose the shape of the chasuble',choices:PRACTICE_CHASUBLES},
  {id:'bands',ask:'Choose the bands',choices:PRACTICE_BANDS},
  {id:'symbol',ask:'Choose a symbol',choices:PRACTICE_SYMBOLS}
];
const PRACTICE_DESIGN_START={alb:'plain',cincture:'white',colour:'white',stole:'ends',cut:'gothic',bands:'column',symbol:'none'};
const PRACTICE_COLOUR_DAYS=[
  {id:'ordinary',name:'A Sunday in Ordinary Time',colour:'green',why:'Green is the colour of Ordinary Time.',ref:'GIRM 346c'},
  {id:'weekday',name:'A weekday in Ordinary Time',colour:'green',why:'Green is the colour of Ordinary Time.',ref:'GIRM 346c'},
  {id:'advent1',name:'First Sunday of Advent',colour:'purple',why:'Violet is used in Advent.',ref:'GIRM 346d'},
  {id:'gaudete',name:'Third Sunday of Advent (Gaudete)',colour:'rose',also:['purple'],why:'Rose may be used on this Sunday, where it is the practice. Violet is right too.',ref:'GIRM 346f'},
  {id:'christmas',name:'Christmas Day',colour:'white',why:'White is used in the Christmas season.',ref:'GIRM 346a'},
  {id:'johnEvangelist',name:'St John the Evangelist, 27 December',colour:'white',why:'Feasts of the Evangelists are red, but this one is white.',ref:'GIRM 346a'},
  {id:'ash',name:'Ash Wednesday',colour:'purple',why:'Violet is used in Lent.',ref:'GIRM 346d'},
  {id:'laetare',name:'Fourth Sunday of Lent (Laetare)',colour:'rose',also:['purple'],why:'Rose may be used on this Sunday, where it is the practice. Violet is right too.',ref:'GIRM 346f'},
  {id:'palm',name:'Palm Sunday',colour:'red',why:'Red is used on Palm Sunday of the Lord\u2019s Passion.',ref:'GIRM 346b'},
  {id:'holyThursday',name:'Holy Thursday, Mass of the Lord\u2019s Supper',colour:'white',why:'White is used for celebrations of the Lord other than of his Passion.',ref:'GIRM 346a'},
  {id:'goodFriday',name:'Good Friday',colour:'red',why:'Red is used on Good Friday.',ref:'GIRM 346b'},
  {id:'easter',name:'Easter Sunday',colour:'white',why:'White is used in the Easter season.',ref:'GIRM 346a'},
  {id:'pentecost',name:'Pentecost Sunday',colour:'red',why:'Red is used on Pentecost Sunday.',ref:'GIRM 346b'},
  {id:'corpus',name:'The Body and Blood of Christ',colour:'white',why:'White is used for celebrations of the Lord other than of his Passion.',ref:'GIRM 346a'},
  {id:'baptist',name:'Birth of St John the Baptist, 24 June',colour:'white',why:'He was a martyr, but his birthday is kept in white.',ref:'GIRM 346a'},
  {id:'peterPaul',name:'Saints Peter and Paul, 29 June',colour:'red',why:'Red is used on the feasts of the Apostles.',ref:'GIRM 346b'},
  {id:'lwanga',name:'St Charles Lwanga and Companions, 3 June',colour:'red',why:'They were martyrs of Uganda. Red is used for martyrs.',ref:'GIRM 346b'},
  {id:'assumption',name:'The Assumption of Mary',colour:'white',why:'White is used for celebrations of the Blessed Virgin Mary.',ref:'GIRM 346a'},
  {id:'francis',name:'St Francis of Assisi, 4 October',colour:'white',why:'White is used for saints who were not martyrs.',ref:'GIRM 346a'},
  {id:'allSaints',name:'All Saints, 1 November',colour:'white',why:'White is used on the Solemnity of All Saints.',ref:'GIRM 346a'},
  {id:'allSouls',name:'All Souls, 2 November',colour:'purple',also:['white'],why:'Violet may be worn at Masses for the Dead. Some countries also allow white or black.',ref:'GIRM 346d\u2013e'},
  {id:'king',name:'Christ the King',colour:'white',why:'White is used for celebrations of the Lord other than of his Passion.',ref:'GIRM 346a'}
];
// Days that come up from the second level on.
const PRACTICE_COLOUR_MORE=[
  {id:'paul',name:'Conversion of St Paul, 25 January',colour:'white',why:'Feasts of the Apostles are red, but this one is white.',ref:'GIRM 346a'},
  {id:'chair',name:'Chair of St Peter, 22 February',colour:'white',why:'Feasts of the Apostles are red, but this one is white.',ref:'GIRM 346a'},
  {id:'joseph',name:'St Joseph, 19 March',colour:'white',why:'White is used for saints who were not martyrs, even in Lent.',ref:'GIRM 346a'},
  {id:'annunciation',name:'The Annunciation, 25 March',colour:'white',why:'White is used for celebrations of the Lord other than of his Passion, even in Lent.',ref:'GIRM 346a'},
  {id:'mark',name:'St Mark, 25 April',colour:'red',why:'Red is used on the feasts of the Evangelists.',ref:'GIRM 346b'},
  {id:'transfiguration',name:'The Transfiguration, 6 August',colour:'white',why:'White is used for celebrations of the Lord other than of his Passion.',ref:'GIRM 346a'},
  {id:'lawrence',name:'St Lawrence, 10 August',colour:'red',why:'This deacon of Rome was a martyr. Red is used for martyrs.',ref:'GIRM 346b'},
  {id:'holyCross',name:'The Exaltation of the Holy Cross, 14 September',colour:'red',why:'Red is used for celebrations of the Lord\u2019s Passion.',ref:'GIRM 346b'},
  {id:'archangels',name:'Saints Michael, Gabriel and Raphael, 29 September',colour:'white',why:'White is used for celebrations of the Holy Angels.',ref:'GIRM 346a'},
  {id:'immaculate',name:'The Immaculate Conception, 8 December',colour:'white',why:'White is used for celebrations of the Blessed Virgin Mary, even in Advent.',ref:'GIRM 346a'},
  {id:'stephen',name:'St Stephen, 26 December',colour:'red',why:'He was the first martyr. His feast is red, even in the Christmas season.',ref:'GIRM 346b'},
  {id:'innocents',name:'The Holy Innocents, 28 December',colour:'red',why:'These children are honoured as martyrs. Red is used for martyrs.',ref:'GIRM 346b'}
];
function practiceColourRound(seed,count=8,{more=false,met=[]}={}){
  const random=seededRandom(seed+'|colours'),deck=unmetFirst(shuffled(more?[...PRACTICE_COLOUR_DAYS,...PRACTICE_COLOUR_MORE]:PRACTICE_COLOUR_DAYS,random),met);
  // Every colour comes up at least once.
  const first=PRACTICE_VEST_COLOURS.map(colour=>deck.find(d=>d.colour===colour));
  return shuffled([...first,...deck.filter(d=>!first.includes(d)).slice(0,count-first.length)],random);
}
function practiceColourAnswer(day,colour){
  return {correct:day.colour===colour||!!day.also?.includes(colour),colour:day.colour,text:day.name+': '+day.why,ref:day.ref};
}

// ---------- MG16: Ring the altar bell ----------
const PRACTICE_BELL_PRAYERS={ii:'Eucharistic Prayer II',iii:'Eucharistic Prayer III'};
// `pose` is what the Priest does; `ring`: true, false, or 'free' where local customs differ.
function practiceAltarBell(prayer,mode,seed,quick=1){
  if(!Object.hasOwn(PRACTICE_BELL_PRAYERS,prayer)||!['slow','standard','assisted'].includes(mode))throw new RangeError('Unsupported altar bell practice');
  const two=prayer==='ii',random=seededRandom(seed+'|'+prayer);
  const early='Not yet. He has only taken it into his hands. Wait until he shows it.',words='Not during these words. Wait until he lifts it up to show it.';
  const parts=[
    {id:'preface',words:'Lift up your hearts.',reply:'We lift them up to the Lord.',action:'The Preface begins.',pose:'orans',ring:false,why:'The bell is not rung at the Preface.',dur:4.5},
    {id:'sanctus',by:'ppl',words:'Holy, Holy, Holy Lord God of hosts\u2026 Hosanna in the highest.',action:'Everyone sings the Sanctus.',pose:'pray',ring:false,why:'The Missal does not ask for the bell here.',dur:5},
    {id:'holy',words:two?'You are indeed Holy, O Lord, the fount of all holiness.':'You are indeed Holy, O Lord.',action:'The Priest prays with open hands.',pose:'orans',ring:false,why:'Not yet. Wait until he holds his hands over the gifts.',dur:4.5},
    {id:'epiclesis',words:two?'Make holy, therefore, these gifts, we pray\u2026':'\u2026by the same Spirit graciously make holy these gifts\u2026',action:'He holds his hands over the bread and wine.',pose:'over',ring:true,why:'A little before the consecration, the bell is a signal to the people.',ref:'GIRM 150',dur:5},
    {id:'bread',words:two?'At the time he was betrayed,\u2026 he took bread\u2026':'For on the night he was betrayed he himself took bread\u2026',action:'He takes the bread into his hands.',pose:'bread',ring:false,why:early,dur:4.5},
    {id:'body',words:'TAKE THIS, ALL OF YOU, AND EAT OF IT, FOR THIS IS MY BODY, WHICH WILL BE GIVEN UP FOR YOU.',action:'He bows and says the words of Jesus.',pose:'breadBow',ring:false,why:words,dur:5.5},
    {id:'showHost',words:'',action:'He shows the Host to the people.',pose:'host',ring:true,why:'The bell may be rung as the Priest shows the Host.',ref:'GIRM 150',dur:5},
    {id:'genuflect1',words:'',action:'He genuflects.',pose:'genuflect',ring:'free',dur:3},
    {id:'wine',words:'In a similar way, when supper was ended, he took the chalice\u2026',action:'He takes the chalice into his hands.',pose:'cup',ring:false,why:early,dur:4.5},
    {id:'blood',words:'TAKE THIS, ALL OF YOU, AND DRINK FROM IT, FOR THIS IS THE CHALICE OF MY BLOOD\u2026 DO THIS IN MEMORY OF ME.',action:'He bows and says the words of Jesus.',pose:'cupBow',ring:false,why:words,dur:5.5},
    {id:'showChalice',words:'',action:'He shows the chalice to the people.',pose:'chalice',ring:true,why:'The bell may be rung as the Priest shows the chalice.',ref:'GIRM 150',dur:5},
    {id:'genuflect2',words:'',action:'He genuflects.',pose:'genuflect',ring:'free',dur:3},
    {id:'mystery',words:'The mystery of faith.',reply:'We proclaim your Death, O Lord, and profess your Resurrection until you come again.',action:'Everyone answers.',pose:'pray',ring:false,why:'Now the people answer. The bell is silent.',dur:5},
    {id:'doxology',words:'Through him, and with him, and in him, O God, almighty Father, in the unity of the Holy Spirit, all glory and honor is yours, for ever and ever.',action:'He lifts up the paten and the chalice.',pose:'both',ring:false,why:'He lifts them, but this is not the moment for the bell. The people answer Amen.',dur:6}
  ];
  const beats=parts.map(p=>({...p,dur:p.dur*(.85+random()*.45)*(mode==='standard'?.85:1.15)/quick}));
  return {id:'MG16',prayer,mode,beats,index:0,time:0,points:0,wrong:[],rung:beats.map(()=>''),message:'',ok:null,seq:0,done:false};
}
// What is heard in one moment, as [who speaks, the words]: the text on the screen without its dots.
const bellSpoken=text=>text.replace(/\u2026/g,' ').replace(/\s+/g,' ').trim();
function practiceBellVoices(beat){
  return [beat.words&&[beat.by||'P',bellSpoken(beat.words),beat.words],beat.reply&&['ppl',bellSpoken(beat.reply),beat.reply]].filter(Boolean);
}
// Every line of the game, for the recordings.
function practiceBellLines(){
  const lines=Object.keys(PRACTICE_BELL_PRAYERS).flatMap(prayer=>practiceAltarBell(prayer,'slow',0).beats.flatMap(practiceBellVoices));
  return [...new Map([...lines,['ppl','Amen.']].map(([role,text])=>[role+text,[role,text]])).values()];
}
const ALTAR_BELL_PROMPT={slow:2.4,standard:1.5,assisted:Infinity};
function altarBellNext(state){
  const beat=state.beats[state.index],next={...state,index:state.index+1,time:0};
  if(beat.ring===true&&!state.rung[state.index]){
    next.rung=state.rung.slice();next.rung[state.index]='missed';next.seq++;next.ok=false;
    next.message='The bell was missed. '+beat.why;
  }
  next.done=next.index>=state.beats.length;
  return next;
}
// `speaking`: the words of this moment are still being heard, so the next one waits for them.
function practiceAltarBellTick(state,seconds,speaking=false){
  if(state.done||state.mode==='assisted')return state;
  const next={...state,time:state.time+Math.max(0,Math.min(.25,seconds))};
  if(speaking)next.time=Math.max(state.time,Math.min(next.time,state.beats[state.index].dur-.6));
  return next.time>=state.beats[state.index].dur?altarBellNext(next):next;
}
function practiceAltarBellAct(state,action){
  if(state.done)return state;
  if(action==='silent')return altarBellNext(state);
  const beat=state.beats[state.index],next={...state,seq:state.seq+1},was=state.rung[state.index];
  if(beat.ring===true){
    // Ringing again in the same moment changes nothing: many places ring three times.
    if(!was){
      const prompt=state.time<=ALTAR_BELL_PROMPT[state.mode];
      next.points+=prompt?3:2;next.rung=state.rung.slice();next.rung[state.index]=prompt?'prompt':'late';
      next.message=(prompt?'':'A little late, but right. ')+beat.why;next.ok=true;
    }
  }else if(beat.ring==='free'){next.message='Some places ring here as well.';next.ok=true;}
  else if(!was){
    next.rung=state.rung.slice();next.rung[state.index]='wrong';next.wrong=[...state.wrong,beat.id];next.message=beat.why;next.ok=false;
  }
  return state.mode==='assisted'?{...altarBellNext(next),message:next.message,ok:next.ok}:next;
}
function practiceAltarBellResult(state){
  const asked=state.beats.map((b,i)=>({b,mark:state.rung[i]})).filter(({b,mark})=>b.ring===true||mark==='wrong');
  return {correct:state.points,total:state.beats.filter(b=>b.ring===true).length*3+state.wrong.length,
    details:asked.map(({b,mark})=>({correct:/prompt|late/.test(mark),text:b.action.replace(/\.$/,'')+': '+(mark==='wrong'?'no bell. ':'ring. ')+b.why,ref:b.ref||'GIRM 150'}))};
}

// ---------- MG17: Carry the candle ----------
const CANDLE_AISLE=21,CANDLE_STRETCHES=12;
// `rules`: more `draughts`, a quicker `pace`, and a narrower `zone` beside the cross.
function practiceCandleWalk(mode,seed,rules={}){
  if(!['slow','standard','assisted'].includes(mode))throw new RangeError('Unsupported candle practice');
  const random=seededRandom(seed+'|candle'),pace=(mode==='standard'?1:.78)*(rules.pace||1),gusts=rules.draughts||3;
  // How the cross goes: a list of [metres, speed]; speed 0 is a stop, and its first number is then in seconds.
  const plan=[[1.6,.75]];
  let made=1.6;
  const kinds=shuffled(['stop','slow','quick','slow','stop','quick'],random);
  for(let i=0;made<CANDLE_AISLE-2.4;i++){
    const kind=kinds[i%kinds.length],length=Math.min(CANDLE_AISLE-2-made,1.4+random()*1.5);
    if(kind==='stop')plan.push([1.4+random(),0]);
    plan.push([length,kind==='quick'?1.25:kind==='slow'?.6:.95]);made+=length;
  }
  plan.push([CANDLE_AISLE-made,.6]);
  const draughts=(gusts===5?[.13,.3,.47,.64,.81]:gusts===4?[.16,.38,.6,.8]:[.22,.47,.74]).map((k,i)=>({at:CANDLE_AISLE*(k+random()*.08),side:random()<.5?-1:1,length:1.9+random()*.6,id:i}));
  // Without timing: what the cross does turn by turn.
  const turns=shuffled([0,1,1,2,'draught',1,0,2,'draught',1,2,0,...Array(gusts-3).fill(['draught',2,1]).flat()],random);
  if(turns[0]===0)turns.push(turns.shift());
  return {id:'MG17',mode,pace,plan,part:0,partAt:0,cross:0,me:0,speed:0,crossSpeed:0,shield:false,flame:1,out:0,draughts,draught:null,
    zone:(mode==='standard'?.42:.6)*(rules.zone||1),stretch:0,inside:0,ticks:0,lost:false,marks:[],outs:0,turns,turn:0,done:false};
}
function practiceCandleTick(state,seconds,{walk=false,shield=false}={}){
  if(state.done||state.mode==='assisted')return state;
  const dt=Math.max(0,Math.min(.1,seconds)),s={...state,shield};
  // The cross-bearer.
  let part=s.plan[s.part],want=part?part[1]*s.pace:0;
  s.crossSpeed+=(want-s.crossSpeed)*Math.min(1,dt*3.2);
  if(part){
    if(part[1]){const step=s.crossSpeed*dt;s.cross+=step;s.partAt+=step;}else s.partAt+=dt;
    if(s.partAt>=part[0]){s.part++;s.partAt=0;}
  }
  // The player. A shielding hand slows the walk a little; relighting stops it.
  if(s.out>0){s.out=Math.max(0,s.out-dt);if(!s.out)s.flame=1;}
  const top=s.out?0:walk?(shield?1.05:1.55)*s.pace:0;
  s.speed+=(top-s.speed)*Math.min(1,dt*(walk?2.6:4.2));
  s.me=Math.min(s.me+s.speed*dt,CANDLE_AISLE+.3);
  // Draughts from the side doors.
  const due=s.draughts.find(d=>s.cross>=d.at);
  if(due&&!s.draught){s.draughts=s.draughts.filter(d=>d!==due);s.draught={...due,left:due.length,warn:s.mode==='slow'?1:.6};}
  if(s.draught){
    s.draught={...s.draught};
    if(s.draught.warn>0)s.draught.warn-=dt;
    else{
      s.draught.left-=dt;
      if(!shield&&!s.out)s.flame-=dt*(s.mode==='slow'?.55:.8);
      if(s.draught.left<=0)s.draught=null;
    }
  }
  if(!s.draught&&!s.out)s.flame=Math.min(1,s.flame+dt*.35);
  if(s.flame<=0&&!s.out){s.flame=0;s.out=1.3;s.outs++;s.lost=true;}
  // One mark for each stretch of the aisle.
  s.ticks++;if(Math.abs(s.me-s.cross)<=s.zone)s.inside++;
  const over=s.part>=s.plan.length;
  if(s.cross>=(s.stretch+1)*CANDLE_AISLE/CANDLE_STRETCHES||over&&s.stretch<CANDLE_STRETCHES){
    s.marks=[...s.marks,s.inside/s.ticks>=.6&&!s.lost];s.stretch++;s.inside=s.ticks=0;s.lost=false;
  }
  s.done=over&&s.stretch>=CANDLE_STRETCHES;
  return s;
}
// Turn by turn: 0, 1 or 2 steps to stay level with the cross, or 'shield' in a draught.
function practiceCandleTurn(state,choice){
  if(state.done||state.mode!=='assisted')return state;
  const want=state.turns[state.turn],right=want==='draught'?choice==='shield':choice===want,step=typeof want==='number'?want:0;
  return {...state,cross:state.cross+step,me:state.cross+step,marks:[...state.marks,right],turn:state.turn+1,
    outs:state.outs+Number(want==='draught'&&!right),done:state.turn+1>=state.turns.length};
}
function practiceCandleResult(state){
  return {correct:state.marks.filter(Boolean).length,total:state.mode==='assisted'?state.turns.length:CANDLE_STRETCHES,
    details:state.outs?[{correct:false,text:'Your flame went out '+(state.outs===1?'once':state.outs+' times')+'. Cup a hand round it as soon as you feel a draught',ref:''}]:[]};
}

// ---------- MG22: Late for Mass! ----------
// A run through three lanes to the church. Everything is measured in metres along the road; lanes are -1, 0 and 1.
// `low` things can be jumped or passed, `tall` ones only passed. `far` keeps a thing at least that many rows apart.
const PRACTICE_RUN={rows:28,gap:1.5,lead:26,out:30,spare:6,arrive:4,air:.64,rise:1,clear:.28,body:.3,speed:7.8,faster:1.14,within:.5,levels:8,
  things:{
    dog:{kind:'low',half:.35,where:[0,2],say:'Sorry, Wagter! Go back to sleep.'},
    puddle:{kind:'low',half:.45,where:[0,1,2],row:true,say:'Splash! One wet Sunday sock.'},
    naartjies:{kind:'low',half:.35,where:[0,1],row:true,say:'Naartjies everywhere!'},
    cement:{kind:'low',half:.45,where:[0,2],row:true,say:'Wet cement. That footprint is there for ever.'},
    penguin:{kind:'low',half:.25,where:[1],crosses:true,say:'Sorry, penguin. You are better dressed than I am.'},
    bin:{kind:'tall',half:.35,where:[0,1,2],say:'Who puts the bin out on a Sunday?'},
    taxi:{kind:'tall',half:2.3,where:[0,1],far:3,say:'\u201CChurch? Hop in!\u201D No time, driver!'},
    auntie:{kind:'tall',half:.35,where:[0,2],far:9,say:'\u201CAnd how is your mother?\u201D After Mass, Auntie!'},
    braai:{kind:'tall',half:.6,where:[0,1],far:9,say:'\u201CA chop for the road?\u201D Not before Communion, Uncle!',ref:'Can. 919 \u00A71'},
    baboon:{kind:'tall',half:.4,where:[1,2],far:3,say:'The baboon has your sandwich. You were fasting anyway.'},
    ostrich:{kind:'tall',half:.4,where:[1,2],far:3,say:'The ostrich was here first.'}
  }};
const practiceRunStage=(at,length)=>Math.min(2,Math.floor(at/length*3));
// The run gets quicker all the way to the church, and each round begins quicker than the last.
const practiceRunPace=(state,at)=>state.base*(1+PRACTICE_RUN.within*Math.max(0,Math.min(1,at/state.length)));
function practiceRun(level,seed,lessons=false){
  const R=PRACTICE_RUN;
  if(!Number.isInteger(level)||level<1||level>R.levels)throw new RangeError('Unsupported run');
  const random=seededRandom(seed+'|run'),pick=list=>list[Math.floor(random()*list.length)];
  const base=R.speed*Math.pow(R.faster,level-1),between=i=>(R.gap-.06*(level-1))*(1-.18*i/R.rows);
  let length=R.lead+R.out;for(let i=0;i<R.rows;i++)length+=base*(1+R.within*i/R.rows)*between(i);
  const state={base,length};
  const rows=[],coins=[],last={};let at=R.lead,way=0,previous='';
  const choose=(kind,i,test=()=>true)=>{
    const stage=practiceRunStage(at,length),fits=([id,t])=>t.kind===kind&&t.where.includes(stage)&&i-(last[id]??-99)>=(t.far||0)&&test(t);
    const all=Object.entries(R.things).filter(fits),fresh=all.filter(([id])=>id!==previous),id=pick(fresh.length?fresh:all)[0];
    last[id]=i;return id;
  };
  for(let i=0;i<R.rows;i++){
    const things=[],lesson=lessons&&i<2?i:-1,roll=random(),others=[-1,0,1].filter(l=>l!==way);
    let next=way;
    if(lesson===1||lesson<0&&roll<.2){
      // The whole road: only a jump helps.
      const id=choose('low',i,t=>t.row);for(const lane of [-1,0,1])things.push({lane,id});
    }else if(lesson<0&&roll<.38){
      // A low thing where the player runs, with something tall beside it.
      const id=choose('low',i),thing={lane:way,id};if(R.things[id].crosses)thing.from=way||pick([-1,1]);
      if(R.things[id].crosses)thing.from=-thing.from;
      things.push(thing,{lane:pick(others),id:choose('tall',i)});
    }else if(lesson===0||roll<.68)things.push({lane:way,id:choose('tall',i)});
    else{
      // One gap in the wall.
      next=pick(others);for(const lane of [-1,0,1])if(lane!==next)things.push({lane,id:choose('tall',i)});
    }
    const blocked=lane=>things.some(t=>t.lane===lane&&R.things[t.id].kind==='tall'),low=things.some(t=>t.lane===next&&R.things[t.id].kind==='low');
    if(blocked(next))next=pick(others.filter(l=>!blocked(l)&&Math.abs(l-way)===1).concat(others.filter(l=>!blocked(l))).slice(0,2));
    // Coins that rolled out of the collection envelope show a good way.
    if(low)for(const k of [-1,0,1])coins.push({at:at+k*1.05,lane:next,y:1.25-Math.abs(k)*.3});
    else if(i>1&&random()<.6)for(let k=0;k<4;k++)coins.push({at:at-1.5+k*1.15,lane:next,y:.55});
    previous=things[things.length-1].id;rows.push({at,things});way=next;
    at+=practiceRunPace(state,at)*between(i)*(lesson<0?1:1.25);
  }
  length=state.length=at+R.out;
  // The time the whole way takes, and a little more.
  let par=0;for(let d=0;d<length;d+=.5)par+=.5/Math.min(practiceRunPace(state,d),3+d*1.2);
  return {id:'MG22',level,base,length,rows,coins,me:0,speed:0,lane:0,x:0,air:-1,next:0,brushed:-1,got:[],
    limit:par+R.spare,left:par+R.spare,crash:null,done:false,events:[]};
}
// Where a thing stands across the road when it is `gap` metres ahead: some cross it, and are across in good time.
function practiceRunX(thing,gap){
  if(thing.from===undefined)return thing.lane;
  const k=Math.max(0,Math.min(1,(18-gap)/11));return thing.from+(thing.lane-thing.from)*k;
}
function practiceRunAct(state,move){
  if(state.done)return state;
  if(move==='left'||move==='right'){
    const lane=Math.max(-1,Math.min(1,state.lane+(move==='left'?-1:1)));
    return lane===state.lane?state:{...state,lane};
  }
  if(move!=='jump')return state;
  // A jump asked for just before landing is made on landing.
  if(state.air>=0)return PRACTICE_RUN.air-state.air<.2?{...state,again:true}:state;
  return {...state,air:0,jumps:(state.jumps||0)+1};
}
const practiceRunHeight=air=>air<0?0:PRACTICE_RUN.rise*4*(air/PRACTICE_RUN.air)*(1-air/PRACTICE_RUN.air);
function practiceRunTick(state,seconds){
  if(state.done)return state;
  const R=PRACTICE_RUN,dt=Math.max(0,Math.min(.05,seconds)),s={...state,events:[]};
  const note=(type,extra={})=>s.events.push({type,...extra});
  if(s.air>=0){s.air+=dt;if(s.air>=R.air){s.air=-1;note('land');if(s.again){s.air=0;s.again=false;}}}
  // Lane changes glide; about a fifth of a second for one lane.
  const step=dt*5.4,away=s.lane-s.x;s.x=Math.abs(away)<=step?s.lane:s.x+Math.sign(away)*step;
  const row=s.rows[s.next],half=t=>R.things[t.id].half,tall=t=>R.things[t.id].kind==='tall',was=s.me;
  s.left=Math.max(0,s.left-dt);
  s.speed=Math.min(practiceRunPace(s,s.me),s.speed+dt*9);s.me+=s.speed*dt;
  const y=practiceRunHeight(s.air);
  if(row&&s.brushed!==s.next){
    const hit=row.things.find(t=>Math.abs(row.at-s.me)<half(t)+R.body&&Math.abs(practiceRunX(t,row.at-s.me)-s.x)<.5&&(tall(t)||y<R.clear));
    if(hit&&tall(hit)&&was>row.at-half(hit)-R.body){
      // Already beside it: the runner only brushes against its side, and is put back.
      s.brushed=s.next;s.speed*=.7;
      s.lane=[-1,0,1].filter(l=>!row.things.some(t=>t.lane===l&&tall(t))).sort((a,b)=>Math.abs(a-s.x)-Math.abs(b-s.x))[0];
      note('brush',{thing:hit});
    }else if(hit){
      // Into it: that is the end of this run.
      s.crash={thing:hit,row:s.next};s.done=true;s.speed=0;note('crash',s.crash);return s;
    }
  }
  const caught=[];
  s.coins.forEach((c,i)=>{if(Math.abs(c.at-s.me)<.6&&Math.abs(c.lane-s.x)<.5&&Math.abs(c.y-(y+.7))<.85&&!s.got.includes(i))caught.push(i);});
  if(caught.length){s.got=[...s.got,...caught];for(const coin of caught)note('coin',{coin});}
  if(row&&s.me>row.at+Math.max(...row.things.map(half))+R.body){note('pass',{row:s.next});s.next++;}
  if(s.me>=s.length)s.done=true;
  return s;
}
function practiceRunResult(state){
  const R=PRACTICE_RUN,home=!state.crash&&state.done,kind=state.crash&&R.things[state.crash.thing.id].kind;
  return {correct:state.next+(home?R.arrive:0),total:state.rows.length+R.arrive,
    details:kind?[{correct:false,text:kind==='low'?'Green means jump: swipe up a moment before you reach it':'Red means go round: swipe left or right in good time'}]:[]};
}

// ---------- MG07: Route rehearsal ----------
// The training church on the simulator's floor plan: [left, top, right, bottom].
const PRACTICE_FLOOR={bounds:[60,30,940,880],
  blocks:[{id:'benchesL',name:'the benches',box:[150,350,450,715]},{id:'benchesR',name:'the benches',box:[550,350,850,715]},
    {id:'altar',name:'the altar',box:[415,138,585,202]},{id:'ambo',name:'the ambo',box:[168,190,232,250]},
    {id:'chair',name:'the chair',box:[465,30,535,78]},{id:'credence',name:'the credence table',box:[810,92,906,146]},
    {id:'seats',name:'the servers\u2019 seats',box:[600,30,790,68]},
    {id:'gifts',name:'the gifts table',box:[586,752,656,792]},{id:'font',name:'the font',box:[298,762,362,822]}]};
const PRACTICE_FLOOR_EXTRAS={
  centre:{id:'queue',name:'the people in the centre aisle',note:'People are standing in the centre aisle.',box:[462,430,538,640]},
  left:{id:'pram',name:'the pram',note:'A pram is standing in the left aisle.',box:[60,505,150,585]},
  right:{id:'flowers',name:'the flowers',note:'There are flowers in the right aisle.',box:[850,480,940,560]}
};
const PRACTICE_ERRANDS=[
  {id:'gifts',from:[700,100],to:[621,825],who:'server',task:'Walk from the servers\u2019 seats to the gifts table.',place:'Gifts table',extras:['centre','right','']},
  {id:'doors',from:[915,215],to:[500,835],who:'server',task:'Go from the sacristy door to the main doors for the procession.',place:'Main doors',extras:['right','centre']},
  {id:'reader',from:[500,372],to:[262,268],who:'reader',task:'Go up to the ambo to read.',place:'Ambo',extras:['']},
  {id:'hymnbook',from:[895,770],to:[105,400],who:'usher',task:'Take a hymn book to the family by the left wall.',place:'Family',extras:['','left']},
  {id:'cruets',from:[858,180],to:[625,170],who:'server',task:'Bring the cruets to the side of the altar.',place:'Altar',extras:['']},
  {id:'visitor',from:[500,835],to:[105,315],who:'usher',task:'Show the visitor to the space at the front left.',place:'Front left',extras:['left','centre','']},
  {id:'unwell',from:[895,320],to:[500,835],who:'usher',task:'Someone feels unwell. Walk with them to the main doors.',place:'Main doors',extras:['right','centre']},
  {id:'bringUp',from:[621,825],to:[500,275],who:'server',task:'Lead the gifts up to the altar.',place:'Altar',extras:['','centre']},
  {id:'candles',from:[840,205],to:[205,290],who:'server',task:'Carry a candle to the ambo for the Gospel.',place:'Ambo',extras:['']},
  {id:'collection',from:[105,330],to:[860,825],who:'usher',task:'Take the collection basket to the back on the right.',place:'Back right',extras:['left','centre']}
];
// A finger is not exact: a drawn way may pass closer to things than the way that is shown.
const ROUTE_ROOM=7,ROUTE_CLEAR=20,ROUTE_REACH=52;
const inBox=([x,y],[l,t,r,b],room=0)=>x>l-room&&x<r+room&&y>t-room&&y<b+room;
function routeBlock(errand,point,room=ROUTE_ROOM){
  const [l,t,r,b]=PRACTICE_FLOOR.bounds;
  if(point[0]<l+room-1||point[0]>r-room+1||point[1]<t||point[1]>b)return {id:'wall',name:'the wall'};
  return [...PRACTICE_FLOOR.blocks,...(errand.extra?[errand.extra]:[]),...(errand.also?[errand.also]:[])].find(o=>inBox(point,o.box,room))||null;
}
// `blocks`: how many things stand in the way of every errand. There is always a way left.
function practiceRouteRound(seed,count=6,{blocks=0,met=[]}={}){
  const random=seededRandom(seed+'|routes');
  return unmetFirst(shuffled(PRACTICE_ERRANDS,random),met).slice(0,count).map(e=>{
    if(blocks){
      const all=Object.values(PRACTICE_FLOOR_EXTRAS),sets=blocks>1?all.map(x=>all.filter(y=>y!==x)):all.map(x=>[x]);
      const open=shuffled(sets,random).filter(([extra,also])=>practiceRouteBest({...e,extra,also}));
      // One that belongs to this errand first, because that one stands where people usually walk.
      const suits=x=>e.extras.some(id=>id&&PRACTICE_FLOOR_EXTRAS[id]===x);
      const [extra,also]=open.find(set=>set.some(suits))||open[0]||[null];
      return {...e,extra,...(also?{also}:{})};
    }
    const extra=PRACTICE_FLOOR_EXTRAS[shuffled(e.extras,random)[0]]||null;
    return {...e,extra};
  });
}
// Walks along a drawn line and reports the first thing it runs into.
function practiceRouteCheck(errand,path){
  if(!path?.length||distance(path[0],errand.from)>ROUTE_REACH)return {ok:false,reason:'start',at:errand.from};
  const points=[errand.from,...path];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],n=Math.max(1,Math.ceil(distance(a,b)/6));
    for(let k=1;k<=n;k++){
      const p=[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n],hit=routeBlock(errand,p);
      // The errand may end or begin right beside a piece of furniture.
      if(hit&&distance(p,errand.to)>ROUTE_REACH*.5&&distance(p,errand.from)>ROUTE_REACH*.5)return {ok:false,reason:'hit',hit,at:p,part:i};
    }
  }
  const end=points[points.length-1];
  if(distance(end,errand.to)>ROUTE_REACH)return {ok:false,reason:'short',at:end};
  return {ok:true};
}
// A good way through, found on a grid and then straightened.
function practiceRouteBest(errand){
  const cell=20,[l,t,r,b]=PRACTICE_FLOOR.bounds,cols=Math.floor((r-l)/cell),rows=Math.floor((b-t)/cell);
  const at=i=>[l+(i%cols+.5)*cell,t+(Math.floor(i/cols)+.5)*cell],near=p=>{
    let best=-1,d=Infinity;for(let i=0;i<cols*rows;i++){const q=distance(at(i),p);if(q<d&&!routeBlock(errand,at(i),ROUTE_CLEAR)){d=q;best=i;}}return best;};
  const start=near(errand.from),goal=near(errand.to),cost=new Map([[start,0]]),before=new Map(),open=new Set([start]);
  while(open.size){
    let now=-1;for(const i of open)if(now<0||cost.get(i)<cost.get(now))now=i;
    open.delete(now);if(now===goal)break;
    const x=now%cols,y=Math.floor(now/cols);
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
      const nx=x+dx,ny=y+dy,i=ny*cols+nx;
      if(!dx&&!dy||nx<0||ny<0||nx>=cols||ny>=rows||routeBlock(errand,at(i),ROUTE_CLEAR))continue;
      if(dx&&dy&&(routeBlock(errand,at(y*cols+nx),ROUTE_CLEAR)||routeBlock(errand,at(ny*cols+x),ROUTE_CLEAR)))continue;
      const c=cost.get(now)+Math.hypot(dx,dy);
      if(c<(cost.get(i)??Infinity)-1e-9){cost.set(i,c);before.set(i,now);open.add(i);}
    }
  }
  if(!cost.has(goal))return null;
  const full=[errand.to];for(let i=goal;i!==undefined;i=before.get(i))full.unshift(at(i));
  full.unshift(errand.from);
  const clear=(p,q)=>{const n=Math.ceil(distance(p,q)/6);for(let k=0;k<=n;k++){const m=[p[0]+(q[0]-p[0])*k/n,p[1]+(q[1]-p[1])*k/n];if(routeBlock(errand,m,ROUTE_CLEAR-1)&&distance(m,errand.to)>26&&distance(m,errand.from)>26)return false;}return true;};
  const path=[full[0]];
  for(let i=0;i<full.length-1;){let j=full.length-1;while(j>i+1&&!clear(full[i],full[j]))j--;path.push(full[j]);i=j;}
  return path;
}
function practiceRouteResult(errands,tries){
  const details=errands.map((e,i)=>({correct:tries[i]===1,points:tries[i]===1?2:tries[i]===2?1:0,
    text:e.task.replace(/\.$/,'')+': '+(e.extra?[e.extra,e.also].filter(Boolean).map(x=>x.note.replace(/\.$/,'').replace(/^./,m=>m.toLowerCase())).join(' and ')+', so choose another way':'keep to the aisles and go round the furniture'),ref:''}));
  return {correct:details.reduce((sum,d)=>sum+d.points,0),total:errands.length*2,details};
}

// ---------- MG09: Sound desk ----------
const PRACTICE_DESK_CHANNELS=[{id:'priest',name:'Priest'},{id:'ambo',name:'Ambo'},{id:'music',name:'Music'}];
const PRACTICE_DESK_MOMENTS=[
  {id:'entrance',name:'Entrance hymn',cue:'Everyone sings as the procession comes in.',live:['music'],slide:'Entrance hymn',ref:'GIRM 47\u201348'},
  {id:'greeting',name:'Greeting',cue:'The Priest greets the people from the chair.',live:['priest'],off:'Nobody can hear the Priest!',ref:'GIRM 50'},
  {id:'gloria',name:'Gloria',cue:'Everyone sings the Gloria with the music.',live:['music'],slide:'Gloria',ref:'GIRM 53'},
  {id:'collect',name:'Collect',cue:'The Priest prays from the chair.',live:['priest'],off:'Nobody can hear the prayer!',ref:'GIRM 54'},
  {id:'reading',name:'First Reading',cue:'The lector reads at the ambo.',live:['ambo'],off:'Nobody can hear the lector!',ref:'GIRM 128'},
  {id:'psalm',name:'Responsorial Psalm',cue:'The psalm is sung at the ambo without music.',live:['ambo'],slide:'Psalm response',ref:'GIRM 61'},
  {id:'gospel',name:'The Gospel',cue:'The Gospel is proclaimed at the ambo.',live:['ambo'],off:'Nobody can hear the Gospel!',ref:'GIRM 58, 60'},
  {id:'creed',name:'Creed',cue:'The Priest leads the Creed from the chair.',live:['priest'],slide:'Creed',ref:'GIRM 68, 137'},
  {id:'prayers',name:'Prayer of the Faithful',cue:'The lector reads the intentions at the ambo.',live:['ambo'],off:'Nobody can hear the intentions!',ref:'GIRM 71'},
  {id:'offertory',name:'Offertory hymn',cue:'Everyone sings while the gifts are brought up.',live:['music'],slide:'Offertory hymn',ref:'GIRM 74'},
  {id:'prayer',name:'Eucharistic Prayer',cue:'The Priest prays at the altar.',live:['priest'],off:'Nobody can hear the Eucharistic Prayer!',ref:'GIRM 32, 78'},
  {id:'father',name:'The Lord\u2019s Prayer',cue:'The Priest leads. Everyone prays without music.',live:['priest'],slide:'The Lord\u2019s Prayer',ref:'GIRM 81'},
  {id:'communion',name:'Communion hymn',cue:'Everyone sings during Communion.',live:['music'],slide:'Communion hymn',ref:'GIRM 86'},
  {id:'silence',name:'Silence after Communion',cue:'Everyone prays quietly.',live:[],on:'It should be silent now.',ref:'GIRM 45, 88'},
  {id:'blessing',name:'Final blessing',cue:'The Priest blesses the people.',live:['priest'],off:'Nobody can hear the blessing!',ref:'GIRM 90'},
  {id:'recessional',name:'Closing hymn',cue:'Everyone sings as the ministers leave.',live:['music'],slide:'Closing hymn',ref:'Judgement call (parish music practice)'}
];
function practiceDeskRound(seed,count=8){
  const random=seededRandom(seed+'|desk'),order=new Map(PRACTICE_DESK_MOMENTS.map((m,i)=>[m.id,i]));
  const pick=(list,n)=>shuffled(list,random).slice(0,n),chosen=new Set([PRACTICE_DESK_MOMENTS[order.get('silence')]]);
  for(const [channel,n] of [['music',count>8?4:3],['ambo',count>11?4:count>8?3:2],['priest',count>11?3:2]])for(const m of pick(PRACTICE_DESK_MOMENTS.filter(m=>m.live[0]===channel),n))chosen.add(m);
  const list=[...chosen].slice(0,count).sort((a,b)=>order.get(a.id)-order.get(b.id));
  const slides=PRACTICE_DESK_MOMENTS.filter(m=>m.slide).map(m=>m.slide);
  // One microphone squeals during the round, and two in a long one.
  const live=list.filter(m=>m.live.length&&m.live[0]!=='music'),squeal=[live[Math.floor(random()*live.length)]?.id];
  if(count>11)squeal.push(live.find((m,i)=>m.id!==squeal[0]&&live[i-1]?.id!==squeal[0]&&live[i+1]?.id!==squeal[0])?.id);
  return list.map(m=>({...m,squeal:squeal.includes(m.id),slides:m.slide?shuffled([m.slide,...pick(slides.filter(s=>s!==m.slide),2)],random):[]}));
}
function practiceDeskAnswer(moment,up,slide){
  const missing=moment.live.filter(id=>!up.includes(id)),extra=up.filter(id=>!moment.live.includes(id)),slideOk=!moment.slide||slide===moment.slide;
  const name=id=>PRACTICE_DESK_CHANNELS.find(ch=>ch.id===id).name;
  const faders=!missing.length&&!extra.length;
  const say=missing.length?moment.off||(missing[0]==='music'?'Where is the music?':'Nobody can hear!')
    :extra.length?moment.on||(extra[0]==='music'?'The music is still playing!':'The '+(extra[0]==='ambo'?'ambo':'Priest\u2019s')+' microphone is still open!'):'';
  const want=moment.live.length?'only '+moment.live.map(name).join(' and ')+' up':'everything down';
  return {faders,slide:slideOk,correct:Number(faders)+Number(slideOk&&!!moment.slide),total:moment.slide?2:1,say,
    text:moment.name+': '+want+(moment.slide?', with the words of the '+moment.slide.replace(/^The /,''):''),ref:moment.ref};
}
// ---------- MG18: Build the nativity scene ----------
// Which figure goes where, and what waits. The order follows Pope Francis, Admirabile signum (2019): the Child is
// laid in the manger at Christmas (n. 8) and the Wise Men come as the Epiphany draws near (n. 9).
const PRACTICE_CRIB_PLACES={above:'above the stable',roof:'on the roof',back:'at the back of the stable',
  beside:'beside the manger',middle:'in the middle',field:'out in the field',later:'kept for later'};
const PRACTICE_CRIB_FIGURES=[
  {id:'manger',name:'the manger',places:['middle'],clue:'Everyone will gather round it.',why:'Animals eat from a manger. It became the first bed of Jesus.',ref:'Luke 2:7'},
  {id:'mary',name:'Mary',places:['beside'],clue:'She will stay close to her Child.',why:'Mary looks at her Child and shows him to everyone who comes.',ref:'Admirabile signum 7'},
  {id:'joseph',name:'Joseph',places:['beside'],clue:'He protects the Child and his Mother.',why:'Joseph watches over Jesus and Mary.',ref:'Admirabile signum 7'},
  {id:'ox',name:'the ox',places:['back'],clue:'It lives here, and makes room for its guests.',why:'Saint Francis had an ox and a donkey at the first crib, in Greccio in 1223.',ref:'Admirabile signum 2'},
  {id:'donkey',name:'the donkey',places:['back'],clue:'It rests indoors, next to the ox.',why:'Isaiah says that the ox and the donkey know the crib of their master.',ref:'Isaiah 1:3'},
  {id:'shepherds',name:'the shepherds',places:['field'],clue:'They were keeping watch over their flock at night.',why:'The shepherds were in the fields when the angel came. They were the first to hear the news.',ref:'Luke 2:8\u201311'},
  {id:'sheep',name:'the sheep',places:['field'],clue:'They stay near the shepherds.',why:'All creation rejoices at the coming of the Messiah.',ref:'Admirabile signum 5'},
  {id:'angel',name:'the angel',places:['roof','above'],clue:'The angel brings good news from heaven.',why:'The angel told the shepherds that a Saviour was born for them.',ref:'Luke 2:10\u201311'},
  {id:'star',name:'the star',places:['above','roof'],clue:'People far away must be able to see it.',why:'The star led the Wise Men to the place where the Child was.',ref:'Matthew 2:9'},
  {id:'jesus',name:'the Child Jesus',places:['later'],clue:'It is still Advent.',why:'We lay the Child Jesus in the manger at Christmas.',ref:'Admirabile signum 8'},
  {id:'kings',name:'the Wise Men',places:['later'],clue:'It is still Advent, and they have a long way to come.',why:'The Wise Men come as the Epiphany draws near.',ref:'Admirabile signum 9'}
];
const PRACTICE_CRIB_GIFTS=[
  {id:'gold',name:'Gold',asks:'Which gift honours Jesus as King?',why:'Gold honours Jesus as King.',ref:'Admirabile signum 9'},
  {id:'incense',name:'Frankincense',asks:'Which gift honours Jesus as God?',why:'Incense honours Jesus as God.',ref:'Admirabile signum 9'},
  {id:'myrrh',name:'Myrrh',asks:'Which gift shows that Jesus became man, and would die for us?',why:'Myrrh was used at burials. It honours his humanity.',ref:'Admirabile signum 9'}
];
// Everyone may come to the crib: these visitors are all right (Admirabile signum 6).
const PRACTICE_CRIB_VISITORS=[{id:'water',name:'Water carrier'},{id:'baker',name:'Baker'},{id:'drummer',name:'Musician'},{id:'children',name:'Children'},{id:'poor',name:'Someone poor'}];
function practiceCribRound(seed){
  const random=seededRandom(seed+'|crib'),later=shuffled(PRACTICE_CRIB_FIGURES.filter(f=>f.places[0]==='later'),random);
  const [manger,...others]=PRACTICE_CRIB_FIGURES.filter(f=>f.places[0]!=='later');
  const list=[manger,...shuffled(others,random)];
  // The two that must wait come up among the others, never at the very start.
  list.splice(2+Math.floor(random()*3),0,later[0]);
  list.splice(6+Math.floor(random()*4),0,later[1]);
  return list;
}
function practiceCribAnswer(figure,place){
  const correct=figure.places.includes(place),goal=correct?place:figure.places[0];
  return {correct,goal,text:figure.name.charAt(0).toUpperCase()+figure.name.slice(1)+': '+PRACTICE_CRIB_PLACES[goal]+'. '+figure.why,ref:figure.ref};
}
function practiceCribGifts(seed){return shuffled(PRACTICE_CRIB_GIFTS,seededRandom(seed+'|gifts'));}

// ---------- MG19: Decorate the Christmas tree ----------
// Signs of the Bible story, in its own order. The tree itself recalls the tree in Eden and the Cross (Directory on
// Popular Piety 109). Hanging the story on a tree is a custom, often called a Jesse tree.
const PRACTICE_TREE_SIGNS=[
  {id:'apple',name:'Apple',asks:'Adam and Eve ate the fruit of the tree.',why:'Painters often show that fruit as an apple.',ref:'Genesis 3:6'},
  {id:'ark',name:'Ark',asks:'Noah and the animals were saved from the flood.',why:'God kept Noah and his family safe in the ark.',ref:'Genesis 7:7'},
  {id:'ram',name:'Ram',asks:'Abraham did not have to give up his son Isaac.',why:'God gave Abraham a ram to offer in place of Isaac.',ref:'Genesis 22:13'},
  {id:'ladder',name:'Ladder',asks:'Jacob dreamed of angels going up and down.',why:'Jacob saw a ladder that reached to heaven.',ref:'Genesis 28:12'},
  {id:'coat',name:'Coat',asks:'Jacob gave his son Joseph a special present.',why:'His brothers were jealous of the fine coat.',ref:'Genesis 37:3\u20134'},
  {id:'tablets',name:'Stone tablets',asks:'Moses came down the mountain with God\u2019s commandments.',why:'The Ten Commandments were written on two tablets of stone.',ref:'Exodus 31:18'},
  {id:'harp',name:'Harp',asks:'David, the shepherd boy, played music for the king.',why:'David played the harp for King Saul.',ref:'1 Samuel 16:23'},
  {id:'shoot',name:'Green shoot',asks:'Isaiah promised new life from the family of Jesse.',why:'A shoot grows from the stump of Jesse, the father of David. Jesus was born of that family.',ref:'Isaiah 11:1'},
  {id:'fish',name:'Big fish',asks:'Jonah spent three days in the deep.',why:'Jonah prayed to God from inside a great fish.',ref:'Jonah 2'},
  {id:'lily',name:'Lily',asks:'Mary said yes to the angel Gabriel.',why:'Artists put a lily beside Mary when the angel comes to her.',ref:'Luke 1:26\u201338'},
  {id:'hammer',name:'Hammer',asks:'Joseph, the husband of Mary, worked with his hands.',why:'Jesus was known as the carpenter\u2019s son.',ref:'Matthew 13:55'},
  {id:'shell',name:'Shell',asks:'John the Baptist baptised people in the river.',why:'A shell is often used to pour the water at Baptism.',ref:'Mark 1:4\u20135'},
  {id:'wheat',name:'Wheat',asks:'Jesus called himself the living bread.',why:'Bethlehem, where he was born, means \u201Chouse of bread\u201D.',ref:'John 6:51'},
  {id:'candle',name:'Candle',asks:'Jesus is the light of the world.',why:'Christ is the true light, who gives light to everyone.',ref:'John 1:9; 8:12'}
];
const PRACTICE_TREE_GIFTS=[
  {id:'poor',name:'Something for the poor',right:true},{id:'big',name:'The biggest box'},{id:'self',name:'One for myself'}
];
const PRACTICE_TREE_GIFT={asks:'Which gift should every family remember?',why:'Among the gifts there should be something for the poor. They belong to every Christian family.',ref:'Directory on Popular Piety 109'};
function practiceTreeRound(seed,count=6,{met=[],choices=3}={}){
  const random=seededRandom(seed+'|tree'),order=new Map(PRACTICE_TREE_SIGNS.map((s,i)=>[s.id,i]));
  return unmetFirst(shuffled(PRACTICE_TREE_SIGNS,random),met).slice(0,count).sort((a,b)=>order.get(a.id)-order.get(b.id))
    .map(sign=>({...sign,choices:shuffled([sign,...shuffled(PRACTICE_TREE_SIGNS.filter(s=>s!==sign),random).slice(0,choices-1)],random).map(s=>s.id)}));
}
// A thing on the tree hangs at an angle `a` round the trunk and a height `h` from 0 (lowest branches) to 1 (top).
// `sizes` is how far each thing reaches from the point where it hangs, so that no two ever touch.
const PRACTICE_TREE={levels:3,sides:4,low:.03,high:.86,
  sizes:{sign:.21,red:.13,gold:.13,blue:.13,straw:.17,bow:.19,bell:.16},
  radius:h=>1.1*(1-h)+.08,rise:2.65};
const treeGap=(p,q)=>{
  const turn=Math.atan2(Math.sin(p.a-q.a),Math.cos(p.a-q.a));
  return Math.hypot(turn*PRACTICE_TREE.radius((p.h+q.h)/2),(p.h-q.h)*PRACTICE_TREE.rise);
};
// How much of the tree is decorated, looking from all four sides at the bottom, the middle and the top.
function practiceTreeParts(hung){
  const {levels,sides}=PRACTICE_TREE,seen=new Set();
  for(const {a,h} of hung){
    const turn=((a+Math.PI/sides)/(2*Math.PI)%1+1)%1;
    seen.add(Math.min(levels-1,Math.max(0,Math.floor(h/.9*levels)))+':'+Math.floor(turn*sides)%sides);
  }
  return {done:seen.size,total:levels*sides};
}
// Where a thing really ends up: as near as possible to the place asked for, without covering another.
function practiceTreeHang(hung,{a,h},size){
  const {low,high}=PRACTICE_TREE,want={a,h:Math.max(low,Math.min(high,h)),size};
  const free=p=>hung.every(q=>treeGap(p,q)>=size+q.size);
  if(free(want))return want;
  for(let r=.06;r<1.2;r+=.06)for(let i=0;i<12;i++){
    const t=i*Math.PI/6,height=want.h+Math.sin(t)*r/PRACTICE_TREE.rise;
    if(height<low||height>high)continue;
    const p={a:a+Math.cos(t)*r/PRACTICE_TREE.radius(height),h:height,size};
    if(free(p))return p;
  }
  // Crowded all round: the nearest free place anywhere on the tree, or null when it is full.
  let best=null,nearest=Infinity;
  for(let height=low;height<=high;height+=.025)for(let i=0;i<90;i++){
    const p={a:a+i*Math.PI/45,h:height,size},far=treeGap(p,want);
    if(far<nearest&&free(p)){nearest=far;best=p;}
  }
  return best;
}
// The emptiest place on the side that faces the player, for hanging with a button. Bare parts of the tree come first.
function practiceTreeFree(hung,front,size){
  const done=practiceTreeParts(hung).done;
  let best=null,most=-1;
  for(let i=0;i<8;i++)for(let k=-2;k<=2;k++){
    const p={a:front+k*.36+(i%2)*.18,h:.07+i*.105},near=Math.min(9,...hung.map(q=>treeGap(p,q)-size-q.size));
    const room=near-Math.abs(k)*.01-Math.abs(i-3)*.004+(near>=0&&practiceTreeParts([...hung,p]).done>done?1:0);
    if(room>most){most=room;best=p;}
  }
  return best;
}
function practiceTreeResult({signs=[],hung=[],gift=null}){
  const details=signs.map(s=>({correct:s.correct,text:s.name+': '+s.asks+' '+s.why,ref:s.ref}));
  const parts=practiceTreeParts(hung),spread=Math.floor(parts.done/parts.total*3+1e-9);
  if(spread<3)details.push({correct:false,text:'Go all the way round the tree: '+parts.done+' of its '+parts.total+' parts had something on them'});
  if(gift)details.push({correct:gift.correct,text:PRACTICE_TREE_GIFT.why,ref:PRACTICE_TREE_GIFT.ref});
  return {correct:signs.filter(s=>s.correct).length+spread+Number(!!gift?.correct),total:signs.length+3+(gift?1:0),details};
}
// ---------- MG20: Watch the Priest ----------
// What he may need. `missed` is what happens when nobody comes.
const PRACTICE_WATCH_NEEDS={
  come:{name:'Go to him',done:'You go to him quietly.',missed:'He had to stop and wait for a server.'},
  book:{name:'Bring the book',done:'You bring the Missal and put it in front of him.',missed:'He had no book for the prayer, and everyone waited.'},
  light:{name:'See to the light',done:'You go to the switch, and the lamp is on again.',missed:'He had to read in the dark.'},
  sound:{name:'See to the sound',done:'You tell the sound desk, and the microphone works again.',missed:'The people at the back heard nothing.'}
};
// Every sign begins with a look at the player: that is what sets it apart from the gestures of the Mass.
const PRACTICE_WATCH_SIGNS=[
  {id:'nod',need:'come',how:'nod',text:'He looked at you and nodded'},
  {id:'beckon',need:'come',how:'hand',text:'He looked at you and called you with his fingers'},
  {id:'tilt',need:'come',how:'head',text:'He looked at you and tilted his head: come here'},
  {id:'bookEyes',need:'book',how:'eyes',text:'His eyes went to you, then down to the empty book stand'},
  {id:'bookHead',need:'book',how:'head',text:'He looked at you, then down to where the book should be'},
  {id:'bookHands',need:'book',how:'hand',text:'He looked at you and opened his hands like a book'},
  {id:'lightEyes',need:'light',how:'eyes',text:'His eyes went to you, then up to the dark lamp'},
  {id:'lightHead',need:'light',how:'head',text:'He looked at you, then up to the dark lamp'},
  {id:'lightHand',need:'light',how:'hand',text:'He looked at you and pointed up to the lamp with an open hand'},
  {id:'ear',need:'sound',how:'hand',text:'He looked at you and put his hand to his ear'},
  {id:'mic',need:'sound',how:'head',text:'He looked at you, then at the microphone, and shook his head'}
];
// The gestures that belong to the Mass, and are not signs to a server.
const PRACTICE_WATCH_GESTURES={
  open:'He opened his hands to pray. That belongs to the Mass.',
  bowHead:'He bowed his head at the name of Jesus. That belongs to the Mass.',
  bow:'He bowed during the Creed, as everyone does. That belongs to the Mass.',
  ambo:'He looked at the reader, not at you.',
  people:'He looked at the people, not at you.',
  page:'He turned a page of the Missal.',
  cleanse:'He was cleansing the chalice.',
  bless:'He was blessing the people.'
};
const PRACTICE_WATCH_BEATS=[
  {id:'greeting',place:'chair',part:'Greeting',words:'\u201CThe Lord be with you.\u201D',gesture:'open',needs:[]},
  {id:'gloria',place:'chair',part:'Gloria',words:'\u201CGlory to God in the highest\u2026\u201D',gesture:'bowHead',needs:['book','come','sound','light']},
  {id:'collect',place:'chair',part:'Collect',words:'\u201CLet us pray.\u201D',gesture:'open',needs:[],quiet:true,why:'He was praying the Collect with open hands. He does not give signs while he prays.',ref:'GIRM 127'},
  {id:'reading',place:'chair',sit:true,part:'First Reading',words:'\u201CA reading from the Book of the Prophet Isaiah.\u201D',gesture:'ambo',needs:['sound','light','come']},
  {id:'psalm',place:'chair',sit:true,part:'Responsorial Psalm',words:'\u201CThe Lord is my shepherd\u2026\u201D',gesture:'people',needs:['light','come','sound']},
  {id:'creed',place:'chair',part:'Creed',words:'\u201CI believe in one God\u2026\u201D',gesture:'bow',needs:['come','light','sound'],ref:'GIRM 137'},
  {id:'intercessions',place:'chair',part:'Prayer of the Faithful',words:'\u201CLord, hear our prayer.\u201D',gesture:'people',needs:['come','sound','light']},
  {id:'gifts',place:'altar',part:'Preparation of the Gifts',words:'(The collection is taken up.)',gesture:'page',needs:['book','light','come','sound'],lead:3},
  {id:'eucharistic',place:'altar',part:'Eucharistic Prayer',words:'\u201CLift up your hearts.\u201D',gesture:'open',needs:[],quiet:true,why:'This is the Eucharistic Prayer. He gives no signs now: listen with reverence and in silence.',ref:'GIRM 78'},
  {id:'cleansing',place:'altar',part:'After Communion',words:'(He cleanses the vessels.)',gesture:'cleanse',needs:['come','light','sound']},
  {id:'notices',place:'altar',part:'Notices',words:'\u201CThere are a few notices.\u201D',gesture:'people',needs:['sound','come','light']},
  {id:'blessing',place:'altar',part:'Blessing',words:'\u201CMay almighty God bless you\u2026\u201D',gesture:'bless',needs:[],quiet:true,ref:'GIRM 167'}
];
const PRACTICE_WATCH_PLACES={desk:'Go to the sound desk',switch:'Go to the light switches',sacristy:'Go to the sacristy',choir:'Go to the choir',usher:'Speak to an usher',door:'Open a side door'};
// What he whispers. `beats`: only at these moments.
const PRACTICE_WATCH_MESSAGES=[
  {to:'desk',text:'My microphone whistles. Ask them to turn it down a little.'},
  {to:'switch',text:'The people cannot see their books. More light, please.'},
  {to:'choir',text:'Only two verses of the next hymn, please.'},
  {to:'usher',text:'A lady in the second bench is not well. Someone must help her.'},
  {to:'door',text:'It is very hot in here. Let in some air, please.'},
  {to:'sacristy',text:'The intercessions are still on the vesting table. Please fetch them.',beats:['gloria','reading','psalm']},
  {to:'sacristy',text:'We need one more ciborium. It is in the cupboard.',beats:['gifts']},
  {to:'sacristy',text:'I left my notices on the vesting table. Please fetch them.',beats:['cleansing']}
];
const PRACTICE_WATCH_DISTRACTIONS=['friend','child','bird'];
const WATCH_WINDOW={slow:4.6,standard:2.7},WATCH_REST=1.1,WATCH_AWAY=2.8,WATCH_CALM=1.6;
// The longest a sign can last: seen at the second time, or missed.
const watchSpan=(mode,part=1)=>2*(WATCH_WINDOW[mode]||WATCH_WINDOW.slow)*part+WATCH_REST;
// `before`: the plan of the round just played, so that the next one is as unlike it as can be.
// `more` signs than usual, and `part` of the usual time to see each.
function practiceWatch(mode,seed,before=null,{signs:more=0,window:part=1}={}){
  if(!['slow','standard','assisted'].includes(mode))throw new RangeError('Unsupported watching practice');
  const random=seededRandom(seed+'|watch'),count=(mode==='standard'?7:6)+more,pick=list=>list[Math.floor(random()*list.length)];
  const open=PRACTICE_WATCH_BEATS.filter(b=>b.needs.length).map(b=>b.id);
  // Which moments have a sign, and for what: all four needs come up, and none more than twice (three times at full speed).
  const draw=()=>{
    let p;
    do{
      p=Object.fromEntries(shuffled(open,random).slice(0,count).map(id=>[id,pick(PRACTICE_WATCH_BEATS.find(b=>b.id===id).needs)]));
    }while(Object.keys(PRACTICE_WATCH_NEEDS).some(need=>{const n=Object.values(p).filter(x=>x===need).length;return !n||n>(count>6?3:2);}));
    return p;
  };
  let plan=draw();
  if(before){
    const alike=p=>open.filter(id=>p[id]===before[id]).length;
    for(let i=0;i<40&&alike(plan);i++){const other=draw();if(alike(other)<alike(plan))plan=other;}
  }
  const signs=shuffled(PRACTICE_WATCH_SIGNS,random),messages=shuffled(PRACTICE_WATCH_MESSAGES,random),kinds=shuffled(PRACTICE_WATCH_DISTRACTIONS,random);
  const take=(list,test)=>{const i=list.findIndex(test);return i<0?null:list.splice(i,1)[0];};
  let distracted=0;
  const beats=PRACTICE_WATCH_BEATS.map(b=>{
    const need=plan[b.id],beat={...b,gesture:need==='book'&&b.gesture==='page'?'people':b.gesture,sign:null,distraction:null},lead=(b.lead||0)+1.3;
    if(need){
      beat.sign=take(signs,s=>s.need===need)||pick(PRACTICE_WATCH_SIGNS.filter(s=>s.need===need));
      if(need==='come'){
        const m=take(messages,x=>!x.beats||x.beats.includes(b.id));
        beat.message={to:m.to,text:m.text,options:shuffled([m.to,...shuffled(Object.keys(PRACTICE_WATCH_PLACES).filter(k=>k!==m.to),random).slice(0,2)],random)};
      }
    }
    // The gesture of the Mass and the sign come in either order, clear of each other.
    // The player sees how much of the moment is left, so a moment that could have a sign keeps room for one either
    // way: its length must not give the sign away.
    const span=watchSpan(mode,part),room=b.needs.length>0,first=lead+random()*1.8,signFirst=room&&random()<.4;
    const signAt=signFirst?first:first+3.6+random()*2.4;
    beat.gestureAt=signFirst?first+span+.6:first;
    beat.signAt=need?signAt:null;
    beat.dur=(!room||signFirst?beat.gestureAt+3.4:signAt+span+.8)+random()*1.2;
    // Something else asks for attention, often just before a sign; never while he prays.
    if(!b.quiet&&b.id!=='greeting'&&(need?random()<.7:true)&&distracted<5)
      beat.distraction={kind:kinds[distracted++%kinds.length],at:need&&random()<.6?Math.max(b.lead||.4,beat.signAt-1.3):lead+random()*2};
    return beat;
  });
  // Without timing: one movement after the other, the player says which are signs.
  const turns=[];
  if(mode==='assisted'){
    const keep=new Set([...shuffled(['greeting','collect','blessing',...open],random).slice(0,4),'eucharistic']);
    for(const [i,b] of beats.entries()){
      const own=[...(keep.has(b.id)?[{beat:i,sign:false}]:[]),...(b.sign?[{beat:i,sign:true}]:[])];
      turns.push(...(b.gestureAt>b.signAt?own.reverse():own));
    }
  }
  return {id:'MG20',mode,part,window:(WATCH_WINDOW[mode]||WATCH_WINDOW.slow)*part,plan,beats,turns,turn:0,index:turns.length?turns[0].beat:0,time:0,phase:'watch',signal:null,distraction:null,away:0,looks:0,
    points:0,calm:0,gesture:-9,marks:[],falses:[],message:'',ok:null,done:false};
}
function practiceWatchTick(state,seconds){
  if(state.done||state.mode==='assisted'||state.phase!=='watch')return state;
  const dt=Math.max(0,Math.min(.1,seconds)),s={...state},beat=s.beats[s.index];
  s.away=Math.max(0,s.away-dt);s.calm=Math.max(0,s.calm-dt);
  if(s.distraction){const left=s.distraction.left-dt;s.distraction=left>0?{...s.distraction,left}:null;}
  // The moment goes on during a sign, so the time left shows nothing about it.
  const before=s.time;s.time+=dt;
  const now=at=>at!==null&&before<at&&s.time>=at;
  if(now(beat.gestureAt))s.gesture=beat.gestureAt;
  if(beat.distraction&&now(beat.distraction.at))s.distraction={kind:beat.distraction.kind,left:4.5};
  if(s.signal){
    const signal=s.signal={...s.signal,left:s.signal.left-dt};
    if(signal.left<=0){
      // Not seen: he waits a moment and gives a clearer sign. After that it is missed.
      if(signal.stage===1)s.signal={stage:2,left:s.window+WATCH_REST};
      else return practiceWatchMiss(s);
    }
    return s;
  }
  if(now(beat.signAt))s.signal={stage:1,left:s.window};
  else if(s.time>=beat.dur){
    if(s.index+1<s.beats.length)Object.assign(s,{index:s.index+1,time:0,gesture:-9});else s.done=true;
    // Nothing keeps the player from a prayer.
    if(s.beats[s.index].quiet)Object.assign(s,{distraction:null,away:0});
  }
  return s;
}
function practiceWatchMiss(state){
  const beat=state.beats[state.index],need=PRACTICE_WATCH_NEEDS[beat.sign.need];
  return {...state,phase:'missed',signal:null,distraction:null,away:0,ok:false,message:beat.sign.text+'. '+need.missed,
    marks:[...state.marks,{beat:state.index,points:0,missed:true}]};
}
// action: 'notice', 'part' (without timing: no sign), 'look' (at the distraction), 'back', 'need:…', 'errand:…' or 'resume'.
function practiceWatchAct(state,action){
  if(state.done)return state;
  const beat=state.beats[state.index],untimed=state.mode==='assisted',turn=state.turns[state.turn];
  const [verb,value]=action.split(':');
  const settle=(right,message)=>{
    const points=state.earned+(right?1:0);
    return {...state,phase:'resolved',signal:null,points:state.points+points,ok:right,message,marks:[...state.marks,{beat:state.index,points,missed:false,right}]};
  };
  if(state.phase==='watch'){
    if(verb==='look'&&state.distraction)return {...state,away:WATCH_AWAY,looks:state.looks+1,distraction:null};
    if(verb==='back')return {...state,away:0};
    if(verb==='part'&&untimed){
      if(turn.sign)return practiceWatchMiss(state);
      return {...state,phase:'resolved',points:state.points+1,ok:true,message:beat.why||PRACTICE_WATCH_GESTURES[beat.gesture]};
    }
    if(verb!=='notice'||state.away>0)return state;
    if(untimed?turn.sign:state.signal)
      return {...state,phase:'answer',distraction:null,earned:untimed||state.signal.stage===1?2:1,ok:null,message:''};
    // Tapping on and on is one mistake, not many.
    if(state.calm>0)return state;
    const seen=untimed||state.time-state.gesture<3.6;
    const text=beat.quiet&&beat.why?beat.why:seen?PRACTICE_WATCH_GESTURES[beat.gesture]:'He gave no sign. Wait until he looks your way.';
    return {...state,phase:untimed?'resolved':'watch',calm:WATCH_CALM,falses:[...state.falses,{beat:state.index,text}],ok:false,message:text};
  }
  if(state.phase==='answer'&&verb==='need'&&PRACTICE_WATCH_NEEDS[value]){
    const need=beat.sign.need;
    if(value!==need)return settle(false,beat.sign.text+'. '+({come:'He wanted you to come to him.',book:'He wanted the book.',light:'He meant the light.',sound:'He meant the sound.'})[need]);
    if(need==='come')return {...state,phase:'message',ok:null,message:''};
    return settle(true,PRACTICE_WATCH_NEEDS[need].done);
  }
  if(state.phase==='message'&&verb==='errand'&&beat.message.options.includes(value)){
    const right=value===beat.message.to;
    return settle(right,right?'Quick and quiet. Well done.':'He asked: \u201C'+beat.message.text+'\u201D');
  }
  if(verb==='resume'&&(state.phase==='resolved'||state.phase==='missed')){
    const next={...state,phase:'watch',signal:null,ok:null,message:'',calm:0};
    // After a sign the moment carries on from where the sign would have ended.
    if(!untimed)next.time=Math.max(next.time,beat.signAt+watchSpan(state.mode,state.part));
    if(untimed){next.turn++;next.done=next.turn>=next.turns.length;if(!next.done)next.index=next.turns[next.turn].beat;}
    return next;
  }
  return state;
}
// How much of the current moment is left, from 1 to 0.
const practiceWatchLeft=state=>state.done?0:Math.max(0,1-state.time/state.beats[state.index].dur);
function practiceWatchResult(state){
  const signs=state.marks.length*3,quiet=state.turns.filter(t=>!t.sign).length;
  const about=m=>state.beats[m.beat].part+': '+state.beats[m.beat].sign.text.replace(/^H/,'h')+'. ';
  const details=state.marks.map(m=>({correct:m.points===3,text:about(m)+(m.missed?'You did not see it.':!m.right?'That meant: '+PRACTICE_WATCH_NEEDS[state.beats[m.beat].sign.need].name.toLowerCase()+(state.beats[m.beat].message?', and do what he asks.':'.'):m.points===3?'You saw it the first time.':'You saw it the second time.')}));
  for(const f of state.falses)details.push({correct:false,text:state.beats[f.beat].part+': no sign. '+f.text,ref:state.beats[f.beat].ref});
  return {correct:state.points,total:signs+(state.mode==='assisted'?quiet:state.falses.length),details};
}

// ---------- side quests: a mini-game offered beside the Mass ----------
// Which mini-games suit which role while everybody waits for the procession.
const SIDE_QUESTS_BEFORE={
  P:['MG15','MG05'],D:['MG05','MG13'],S:['MG16','MG07'],T:['MG12','MG30','MG10'],C1:['MG11','MG17'],X:['MG03'],MB:['MG03'],CB:['MG03'],
  MC:['MG06','MG03'],SAC:['MG14'],AV:['MG09'],L:['MG07'],L2:['MG07'],U:['MG07'],E:['MG07'],PEW:['MG01']
};
const SIDE_QUEST_ASKS={
  MG01:'Look around and get to know the church?',MG03:'Line up the procession?',MG04:'Do you remember what comes next at Mass?',
  MG05:'Mark the pages of the book?',MG06:'Check that everything is in its place?',MG07:'Practise finding your way through the church?',
  MG08:'Help to pack everything away?',MG09:'Try out the sound desk?',MG10:'Practise swinging the thurible?',MG11:'Light the candles?',
  MG12:'Light the charcoal for the thurible?',MG30:'Practise holding the thurible for the Priest?',MG13:'Practise preparing the altar?',MG14:'Ring the tower bells to call the people?',
  MG15:'Practise putting on the vestments?',MG16:'Practise ringing the altar bell?',MG17:'Practise carrying the candle?',
  MG18:'Build the nativity scene?',MG19:'Decorate the Christmas tree?'
};
// Side quests belong to a Mass that leaves room for them: none on Good Friday, at a funeral or outside Mass.
function sideQuestsFit(options,level){
  return options.sideQuests!==false&&!GAME_LEVELS[level]?.watch&&(options.rite||'mass')==='mass'&&!options.goodFriday&&!options.funeral;
}
// The games for this moment ('before' or 'after'), each with the choice that comes nearest to today's Mass.
function sideQuestChoices(role,options,level,when){
  if(!sideQuestsFit(options,level))return [];
  const weekday=!options.secondReading&&!options.creed,team=weekday?'weekday':options.incense?'incense':'sunday';
  const own={MG03:options.lectorProcession&&!options.incense?'lector':team,MG04:team,MG08:team,MG05:role==='D'?'D':weekday?'P_WEEKDAY':'P',
    MG13:'prep',MG15:'dress',MG16:options.eucharisticPrayer==='III'?'iii':'ii'};
  const usable={MG10:options.incense,MG12:options.incense,MG30:options.incense,MG14:options.bells?.start&&!options.holyThursday,MG16:options.bells?.epiclesis||options.bells?.elevation};
  const ids=when==='before'?SIDE_QUESTS_BEFORE[role]||[]
    :options.nativity?['MG18','MG19']:['S','X','C1','T','MB','CB'].includes(role)?['MG08']:['MG04'];
  return ids.filter(id=>!(id in usable)||usable[id]).map(id=>({id,ask:SIDE_QUEST_ASKS[id],...(own[id]?{option:own[id]}:{})}));
}
// Only one is offered: the one with the fewest stars so far.
function pickSideQuest(choices,records){
  const stars=c=>records?.games?.[c.id]?.stars||0;
  return choices.reduce((best,c)=>!best||stars(c)<stars(best)?c:best,null);
}
// Watch the Priest inside the Mass: where he may give a sign, as parts of the step. Never while he prays, and
// never after the Liturgy of the Word. While he preaches only the light or the sound can trouble him.
const SIDE_WATCH_SLOTS=[
  {key:9,at:.3,until:.97},{key:10,at:.3,until:.97},{key:11,at:.3,until:.97},
  {key:14,title:'Homily',at:.4,until:.84,preaching:true},{key:15,title:'Profession of Faith',at:.64,until:.97},{key:16,title:'Universal Prayer',at:.3,until:.8}
];
const SIDE_WATCH_NEEDS=['come','light','sound'];
// `busy`: the moments at which the player has something else to do; a sign keeps clear of them.
function sideWatchPlan(steps,starts,busy,seed,options={}){
  const random=seededRandom(seed+'|sidewatch'),slots=[];
  for(const slot of SIDE_WATCH_SLOTS){
    const step=steps.findIndex(s=>s.key===slot.key);
    if(step<0||slot.title&&!steps[step].title.startsWith(slot.title)||slot.preaching&&options.bishop)continue;
    // Without a reader he reads himself, and then he has no eyes for the server.
    if(!slot.preaching&&(steps[step].say||[]).some(([who,,a,b])=>who==='P'&&a<slot.until&&b>slot.at))continue;
    const time=starts[step]+slot.at*steps[step].dur,until=starts[step]+slot.until*steps[step].dur;
    if(!busy.some(t=>t>=time-1&&t<=until+.5))slots.push({step,key:slot.key,part:steps[step].title,time,until,preaching:!!slot.preaching});
  }
  const chosen=shuffled(slots,random).slice(0,3).sort((a,b)=>a.time-b.time);
  // Different troubles where there is a choice, and only signs that can be seen from some way off.
  let needs=shuffled(SIDE_WATCH_NEEDS,random);
  const at=chosen.findIndex(s=>s.preaching);
  if(at>=0&&needs[at]==='come'){const other=chosen.length>1?(at+1)%chosen.length:2;[needs[at],needs[other]]=[needs[other],needs[at]];}
  const messages=shuffled(PRACTICE_WATCH_MESSAGES.filter(m=>!m.beats||m.beats.includes('reading')),random);
  return chosen.map((slot,i)=>{
    const need=needs[i],sign=shuffled(PRACTICE_WATCH_SIGNS.filter(s=>s.need===need&&s.how!=='eyes'),random)[0],entry={...slot,sign};
    if(need==='come'){
      const m=messages.find(x=>!x.beats||slot.key<=11);
      entry.message={to:m.to,text:m.text,options:shuffled([m.to,...shuffled(Object.keys(PRACTICE_WATCH_PLACES).filter(k=>k!==m.to),random).slice(0,2)],random)};
    }
    return entry;
  });
}
const sideWatchFits=(role,options,level)=>role==='S'&&sideQuestsFit(options,level);
// ---------- MG21: Fold a palm cross ----------
// One strip of palm leaf, folded the way palm crosses are really made (St Nicholas Center, "Make Palm Crosses").
// Sizes are in widths of the strip. `move` is what the player does; `choice` steps are asked when the hints are off.
const PRACTICE_PALM_STEPS=[
  {id:'split',move:'Pull the leaf apart',task:'Pull one strip off the leaf.',detail:'Drag down from the top.'},
  {id:'top',choice:true,place:'height',move:'Fold the top down',task:'Fold the top down over the front.',detail:'First move the mark to where the top of the cross should be.'},
  {id:'corner',choice:true,place:'head',move:'Fold a corner to the right',task:'Now a corner: fold the long end to the right.',detail:'Move the mark: about a quarter of the way down.'},
  {id:'wrap',choice:true,move:'Wind it round the middle',task:'Wind the long end round, behind first.',detail:'It must go round 2\u00BD times.'},
  {id:'flip',move:'Turn it over',task:'2\u00BD times round. Now turn it over.',detail:'Drag to the right.'},
  {id:'arm1',choice:true,place:'right',move:'Fold the first arm',task:'Make the first arm: fold the long end back.',detail:'Move the mark: a little longer than the top.'},
  {id:'arm2',place:'left',move:'Fold the second arm',task:'Now the other arm. Make both the same length.',detail:'Move the mark, then fold the long end back.'},
  {id:'up',choice:true,move:'Fold it up at the middle',task:'Fold a corner in the middle, so that the long end points up.',detail:'Drag up.'},
  {id:'tuck',choice:true,move:'Slip it down behind the middle',task:'Slip the end down behind the loops in the middle.',detail:'Drag down.'},
  {id:'over',choice:true,move:'Bring it up over the front',task:'Bring the end up over the front.',detail:'Drag up.'},
  {id:'tuck2',move:'Slip it behind once more',task:'Slip it behind the loops a second time.',detail:'Drag down.'},
  {id:'tight',choice:true,move:'Pull it tight',task:'Pull the end tight.',detail:'Drag down. This locks the cross.'}
];
const PRACTICE_PALM={half:5,range:{height:[7.5,14],head:[1.9,4.8],right:[1.8,5],left:[1.8,5]},best:{height:11,head:3,right:3.5,left:3.5}};
const PRACTICE_PALM_WHY={asks:'Why do we keep a blessed palm cross at home?',why:'It is a sign of our faith in Jesus Christ, the King who won the victory over death. It is not a lucky charm.',
  ref:'Directory on Popular Piety 139',options:[{id:'faith',name:'To show our faith in Christ the King',right:true},{id:'luck',name:'To bring good luck'},{id:'evil',name:'To frighten evil spirits away'}]};
// Three moves to choose from: the right one, and two others from the same cross.
function practicePalmChoices(id,seed){
  const right=PRACTICE_PALM_STEPS.find(s=>s.id===id),random=seededRandom(seed+'|palm|'+id);
  const others=shuffled(PRACTICE_PALM_STEPS.filter(s=>s!==right&&s.id!=='split'),random).slice(0,2);
  return shuffled([right,...others],random).map(s=>s.id);
}
// Where the mark for a fold first stands: never where it should stay.
function practicePalmStart(key,size,seed){
  const [low,high]=PRACTICE_PALM.range[key],random=seededRandom(seed+'|mark|'+key),best=practicePalmBest(key,size);
  const far=best*((key==='height'?.17:.28)+random()*.09),up=best+far<=high,down=best-far>=low;
  return up&&(!down||random()<.5)?best+far:Math.max(low,best-far);
}
function practicePalmBest(key,size){
  return key==='head'?size.height*.27:key==='right'?Math.min(4.6,size.head*1.17):key==='left'?size.right:PRACTICE_PALM.best.height;
}
const PALM_WORDS={
  height:['A good height for a cross.','That will do, though the cross comes out rather {}.','The cross comes out very {}.','tall','short','The height'],
  head:['Just the right place for the arms.','That will do. The arms sit a little {}.','The arms sit very {}.','low','high','The place of the arms'],
  right:['A good length for an arm.','That will do. The arm is a little {}.','The arm is very {}.','long','short','The first arm'],
  left:['Both arms are the same.','Nearly the same: this arm is a little {}.','This arm is much {} than the other.','longer','shorter','The second arm']
};
// How well a fold is placed: two points, one or none.
// `strict` below 1 leaves less room for a fold that is only nearly right.
function practicePalmPlace(key,value,size,strict=1){
  const best=practicePalmBest(key,size),off=value/best-1,[near,far]=(key==='left'?[.09,.22]:key==='height'?[.15,.27]:[.24,.45]).map(x=>x*strict);
  const points=Math.abs(off)<=near?2:Math.abs(off)<=far?1:0,words=PALM_WORDS[key];
  const text=words[2-points].replace('{}',off>0?words[3]:words[4]);
  return {key,points,of:2,said:text,text:words[5]+': '+text.charAt(0).toLowerCase()+text.slice(1)};
}
function practicePalmResult(marks){
  return {correct:marks.reduce((n,m)=>n+m.points,0),total:marks.reduce((n,m)=>n+m.of,0),
    details:marks.map(m=>({correct:m.points===m.of,text:m.text,ref:m.ref}))};
}
// ---------- the shape of the strip ----------
// The strip never stretches: every fold is a bend round a small cylinder, and what lies beyond it moves along
// unchanged. A fold begins as a wide loop at the tip that rolls to its place and closes there, as it does when a leaf
// is pulled over by its end, so each step starts exactly where the one before it ended.
// `motion` gives how far each step has come, from 0 to 1; `wrap` counts half turns; `loose` is 1 until it is pulled tight.
const PALM_LAYER=.02,PALM_TURN=.6;
function practicePalmFolds(size,motion,length){
  const t=PALM_LAYER,{height,head,right,left}=size,c=height-head,folds=[];
  let s0=0,w0=0,dir=1,z=0,o=1,going=true;
  const add=(s,d,start,r,angle,sign,slant=0)=>folds.push({s,d,start,r,angle,sign,slant});
  const roll=(p,tail)=>{const reach=Math.min(tail,9);return reach*(1-p)+(tail-reach)*Math.pow(1-p,6);};
  const wide=(p,end)=>end+.75*Math.min(1,(1-p)*2.5);
  const opening=p=>Math.PI*Math.min(1,p/.08);
  function straight(p,at,to){
    if(!going)return;if(!(p>0)){going=false;return;}
    const end=Math.abs(to-z)/2,s=s0+dir*(at-w0),r=wide(p,end),here=s+roll(p,length-s);
    add(here,[0,1],-r,r,opening(p),Math.sign(to-z)*o);
    s0=s;w0=at+dir*(Math.PI-2)*end;dir=-dir;z=to;o=-o;
  }
  function corner(p,at,to,side,next){
    if(!going)return;if(!(p>0)){going=false;return;}
    const end=Math.abs(to-z)/2,s=s0+dir*(at-w0),r=wide(p,end),here=s+roll(p,length-s);
    add(here,[side*Math.SQRT1_2,Math.SQRT1_2],-Math.PI*r/2,r,opening(p),Math.sign(to-z)*o,-side);
    s0=s;w0=next;dir=1;z=to;o=-o;
  }
  // The end curls over backwards into a loop and slips down behind; then the loop is pulled small.
  function through(p,at,to){
    if(!going)return;if(!(p>0)){going=false;return;}
    const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);},curl=smooth(p/.55),pull=smooth((p-.55)/.45);
    const a=PALM_TURN,sin=Math.sin(a),cos=Math.cos(a),gap=Math.abs(to-z),s=s0+dir*(at-w0),whole=Math.PI+2*a;
    const first=Math.max(.5,(length-s-.4+gap/sin)/(2*cos/sin+whole)),last=gap/(2*cos)*1.02+(motion.loose??1)*.3;
    const r=first+(last-first)*pull,leg=(2*r*cos-gap)/(2*sin),arc=r*whole,front=-o,edge=Math.min(.3,leg*.6+.004);
    add(s,[0,1],-edge*a/2,edge,a*curl,front);
    if(curl>1e-4)add(s+leg,[0,1],0,arc/(whole*curl),whole*curl,-front);
    add(s+2*leg+arc,[0,1],-edge*a/2,edge,a*curl,front);
    s0=s+2*leg+arc;w0=at;dir=-1;z=to;o=-o;
  }
  const m=motion,half=i=>Math.max(0,Math.min(1,(m.wrap||0)-i));
  straight(m.top,height,t);
  corner(m.corner,c,2*t,-1,0);
  straight(half(0),.56,-3*t);straight(half(1),-.56,3*t);straight(half(2),.575,-4*t);straight(half(3),-.575,4*t);straight(half(4),.59,-5*t);
  // From here on the cross has been turned over, so the player sees it from the other side.
  straight(m.arm1,-right,-6*t);straight(m.arm2,left,-7*t);
  corner(m.up,0,-8*t,1,c);
  through(m.tuck,c+.56,-2*t);straight(m.over,c-.6,-9*t);through(m.tuck2,c+.6,-t);
  return {folds,s0,w0,done:going,neck:c+.62,corner:height+head};
}
const PALM_DONE={top:1,corner:1,wrap:5,arm1:1,arm2:1,up:1,tuck:1,over:1,tuck2:1,loose:0};
// Long enough for the end to finish just above the foot of the cross, whatever sizes were chosen.
function practicePalmLength(size){const end=practicePalmFolds(size,PALM_DONE,60);return end.s0+end.w0-.7;}
const palmWidth=(s,length)=>{const x=Math.max(0,s/length-.6)/.4;return .5*(1-.5*Math.pow(x,1.4))*Math.min(1,.12+(length-s)*.55);};
// Where the point `s` along and `u` across the strip is. A point beyond a fold is carried by all folds before it.
function palmPoint(folds,s,u){
  let x=u,y=s,n=0,past=false;
  for(let i=folds.length-1;i>=0;i--){
    const f=folds[i],[du,ds]=f.d,far=x*du+(y-f.s)*ds-f.start;
    if(!past&&far<=0)continue;
    const along=-x*ds+(y-f.s)*du,arc=f.r*f.angle,on=past?f.angle:Math.min(f.angle,far/f.r),rest=past||far>arc?far-arc:0;
    const depth=f.r-n*f.sign,sin=Math.sin(on),cos=Math.cos(on),out=f.start+depth*sin+rest*cos;
    n=(f.r-depth*cos+rest*sin)*f.sign;
    x=out*du-along*ds;y=f.s+out*ds+along*du;past=true;
  }
  return [x,y,n];
}
// The rows of points across the strip, close together where it bends and slanted along the corners.
function practicePalmRows(folds,length){
  const rows=[];
  for(let q=0;q<length;q+=.5)rows.push(q);
  const slants=folds.filter(f=>f.slant).map(f=>{const h=f.r*f.angle*Math.SQRT1_2+.02;return {s:f.s,k:f.slant,h,ramp:Math.max(.42,.5-h)};});
  for(const f of folds){
    const k=f.slant?Math.SQRT2:1,a=f.s+f.start*k,b=a+f.r*f.angle*k,many=f.angle>3.3?26:14;
    for(let i=0;i<=many;i++)rows.push(a+(b-a)*i/many);
  }
  for(const c of slants)for(let i=0;i<=6;i++)rows.push(c.s-c.h-c.ramp*i/6,c.s+c.h+c.ramp*i/6);
  const slant=q=>{for(const c of slants){const d=Math.abs(q-c.s);if(d<c.h+c.ramp)return c.k*(d<=c.h?1:1-(d-c.h)/c.ramp);}return 0;};
  return [...rows.filter(q=>q>0&&q<length),0,length-.002].sort((p,q)=>p-q).map(q=>({q,slant:slant(q)}));
}
// All points of the strip, `across` to a row. `motion.back` bends the head of the cross out of the way.
function practicePalmShape(size,motion,across=5,length=practicePalmLength(size)){
  return palmLay(practicePalmFolds(size,motion,length),length,across,(motion.back||0)*1.3);
}
// The other half of the leaf, coming away from the tip down like the skin of a banana.
function practicePalmPeel(length,p,across=5){
  const r=1.1;
  return palmLay({folds:p>0?[{s:length*(1-p),d:[-.22,.9755],start:0,r,angle:Math.PI*Math.min(1,p/.08),sign:1,slant:0}]:[]},length,across,0);
}
function palmLay(plan,length,across,back){
  const rows=practicePalmRows(plan.folds,length),points=[],where=[],bend=.7;
  for(const {q,slant} of rows)for(let i=0;i<across;i++){
    const v=i/(across-1)*2-1,u=v*palmWidth(q,length),s=q+u*slant,p=palmPoint(plan.folds,s,u);
    if(back>0&&s<plan.corner&&p[1]>plan.neck){
      const far=p[1]-plan.neck,on=Math.min(back,far/bend),rest=Math.max(0,far-bend*back),depth=bend-p[2];
      p[1]=plan.neck+depth*Math.sin(on)+rest*Math.cos(on);p[2]=bend-depth*Math.cos(on)+rest*Math.sin(on);
    }
    points.push(p);where.push([v,s]);
  }
  return {points,where,rows:rows.length,across,length};
}

// ---------- MG23: Did you know? ----------
// Every question teaches one fact. Each was read in the source named in `ref` (see docs/SOURCES.md, round 72).
// q: the question; a: the right answer; no: three wrong ones; fact: what the player takes home.
const PRACTICE_TRIVIA=[
  // The Mass
  {id:'mass',topic:'mass',q:'The word “Mass” comes from a Latin word. What does it mean?',a:'Sending out',no:['Sitting down','Singing together','Looking up'],fact:'Mass ends with a sending, in Latin “missio”. We go out to do God’s will in our daily lives.',ref:'CCC 1332'},
  {id:'eucharist',topic:'mass',q:'What does the word “Eucharist” mean first of all?',a:'Thanksgiving',no:['Meeting','Promise','Journey'],fact:'At Mass the Church thanks God the Father for everything he has done: for creating, saving and sanctifying us.',ref:'CCC 1360'},
  {id:'amen',topic:'mass',q:'In Hebrew, “Amen” comes from the same root as which word?',a:'Believe',no:['Finish','Listen','Goodbye'],fact:'The root means solid, trustworthy and faithful. “Amen” says that God is faithful and that we trust him.',ref:'CCC 1062'},
  {id:'alleluia',topic:'mass',q:'Which word is not sung at Mass during Lent?',a:'Alleluia',no:['Amen','Hosanna','Holy'],fact:'In Lent another verse is sung before the Gospel. The Alleluia comes back at the Easter Vigil.',ref:'GIRM 62; Universal Norms 28'},
  {id:'kyrie',topic:'mass',q:'“Kyrie, eleison” is still sung in Latin Masses. Which language is it?',a:'Greek',no:['Latin','Hebrew','Italian'],fact:'It means “Lord, have mercy”. The Latin Mass took these Greek words over from the Christians of the East.',ref:'Catholic Encyclopedia, Kyrie Eleison'},
  {id:'justin',topic:'mass',q:'When did St Justin explain the Mass to the Roman emperor?',a:'Around the year 155',no:['Around the year 655','Around the year 1155','Around the year 1555'],fact:'He described the readings, the prayers and Communion. The Mass has kept the same basic shape ever since.',ref:'CCC 1345'},
  {id:'gloria',topic:'mass',q:'Whose song opens the Gloria: “Glory to God in the highest”?',a:'The angels’ at Bethlehem',no:['King David’s','The Three Kings’','Noah’s'],fact:'The angels praised God with these words on the night Jesus was born, and the shepherds heard them.',ref:'Luke 2:14'},
  {id:'sanctus',topic:'mass',q:'Which prophet heard angels calling “Holy, holy, holy”?',a:'Isaiah',no:['Jonah','Elijah','Daniel'],fact:'He saw the seraphim round God’s throne. At every Mass we join in their song.',ref:'Isaiah 6:1-3'},
  {id:'worthy',topic:'mass',q:'“Lord, I am not worthy that you should enter under my roof.” Who first said this to Jesus?',a:'A Roman centurion',no:['Zacchaeus','St Peter','Mary Magdalene'],fact:'He asked Jesus to heal his servant from far away. We pray in his words before Communion.',ref:'Matthew 8:8'},
  {id:'lamb',topic:'mass',q:'Who first pointed to Jesus and called him the Lamb of God?',a:'St John the Baptist',no:['St Thomas','St Joseph','Pontius Pilate'],fact:'The Priest repeats “Behold the Lamb of God” when he shows us the Host before Communion.',ref:'John 1:29'},
  {id:'boaz',topic:'mass',q:'“The Lord be with you!” Who greets his harvest workers like this in the Bible?',a:'Boaz',no:['Noah','Moses','Solomon'],fact:'Boaz says it in the Book of Ruth. The greeting we hear at Mass is more than two thousand years old.',ref:'Ruth 2:4'},
  {id:'hosanna',topic:'mass',q:'What does “Hosanna” mean?',a:'Save us!',no:['Be quiet!','Good morning!','Come and eat!'],fact:'The crowds called it out when Jesus rode into Jerusalem. We sing it in the “Holy, Holy, Holy”.',ref:'CCC 559'},
  {id:'water',topic:'mass',q:'What is mixed with the wine in the chalice?',a:'A little water',no:['A little salt','A little honey','A little oil'],fact:'It recalls the blood and water from the side of Jesus, and it stands for us, joined to him.',ref:'GIRM 142; Council of Trent, DH 1748'},
  {id:'fast',topic:'mass',q:'For how long before Communion do we take no food?',a:'At least one hour',no:['At least five minutes','At least six hours','A whole day'],fact:'Water and medicine are always allowed. The old, the sick and those who care for them need not keep the hour.',ref:'Canon 919'},
  {id:'breaking',topic:'mass',q:'What did the first Christians call the Mass?',a:'The Breaking of Bread',no:['The Long Prayer','The Sunday School','The Quiet Hour'],fact:'Jesus broke bread at the Last Supper. All who share the one broken Bread become one body in him.',ref:'CCC 1329'},
  {id:'yeast',topic:'mass',q:'In the Latin Church, what is never in the bread for Mass?',a:'Yeast',no:['Water','Wheat','Flour'],fact:'The bread is made only from wheat, and it is unleavened: an ancient tradition of the Latin Church.',ref:'GIRM 320'},
  {id:'gospel',topic:'mass',q:'When the Gospel is read at Mass, who is speaking to us?',a:'Christ himself',no:['St Paul','The Pope','Moses'],fact:'Christ is present in his word. That is why we stand up to welcome him with the Alleluia.',ref:'GIRM 29, 62'},
  {id:'knee',topic:'mass',q:'Which knee touches the ground when you genuflect?',a:'The right knee',no:['The left knee','Both knees','Neither knee'],fact:'Going down on the right knee is a sign of adoration. We do it for Jesus in the Blessed Sacrament.',ref:'GIRM 274'},
  {id:'chant',topic:'mass',q:'Which kind of singing has pride of place in the Roman liturgy?',a:'Gregorian chant',no:['Christmas carols','Opera','Brass band music'],fact:'It belongs to the Roman liturgy in a special way. Other sacred music is welcome too, if it helps us to pray.',ref:'GIRM 41'},
  // In the church
  {id:'cathedral',topic:'church',q:'A cathedral is named after something inside it. What?',a:'The Bishop’s chair',no:['The biggest bell','The high altar','The font'],fact:'The chair is called the “cathedra”. It is a sign that the Bishop teaches and leads his people.',ref:'Benedict XVI, 22 February 2006'},
  {id:'lateran',topic:'church',q:'Which church is the Pope’s own cathedral?',a:'St John Lateran',no:['St Peter’s Basilica','The Sistine Chapel','St Mary Major'],fact:'It is the cathedral of Rome, dedicated in the fourth century, and is called the mother of all churches.',ref:'Leo XIV, 9 November 2025'},
  {id:'altar',topic:'church',q:'The altar in a church is a sign of someone. Who?',a:'Christ',no:['Abraham','Moses','St Peter'],fact:'A fixed altar is a sign of Christ Jesus, the living stone. The Priest and the Deacon greet it with a kiss.',ref:'GIRM 49, 298'},
  {id:'relics',topic:'church',q:'What may be placed under an altar when it is dedicated?',a:'Relics of Saints',no:['Gold coins','A Bible','Blessed palms'],fact:'It is an old custom that the Church keeps. She must first be sure that the relics are real.',ref:'GIRM 302'},
  {id:'lamp',topic:'church',q:'A lamp burns beside the tabernacle. What does it tell you?',a:'Jesus is present there',no:['Mass starts soon','The church is open','Today is a feast'],fact:'The lamp burns all the time to show and honour the presence of Christ in the Blessed Sacrament.',ref:'Canon 940; GIRM 316'},
  {id:'incense',topic:'church',q:'In the Psalms, what is like incense rising to God?',a:'Our prayer',no:['The morning mist','The smoke of a battle','A flying bird'],fact:'“Let my prayer rise before you like incense.” At Mass it is a sign of reverence and of prayer.',ref:'Psalm 141:2; GIRM 276'},
  {id:'ambo',topic:'church',q:'What is the place called where the readings are proclaimed?',a:'The ambo',no:['The font','The credence table','The sacristy'],fact:'The readings and the psalm are proclaimed there, and at the Easter Vigil the Exsultet, the Easter Proclamation.',ref:'GIRM 309'},
  // Vestments
  {id:'rose',topic:'vestments',q:'On how many Sundays of the year may the Priest wear rose?',a:'Two',no:['One','Four','Ten'],fact:'Gaudete Sunday in Advent and Laetare Sunday in Lent, two joyful Sundays in quieter seasons.',ref:'GIRM 346'},
  {id:'red',topic:'vestments',q:'Which colour is worn at Mass on Pentecost Sunday?',a:'Red',no:['Green','Violet','White'],fact:'Red is also worn on Palm Sunday, on Good Friday and on the feasts of martyrs.',ref:'GIRM 346'},
  {id:'dalmatic',topic:'vestments',q:'What is the Deacon’s own vestment called?',a:'The dalmatic',no:['The chasuble','The mitre','The humeral veil'],fact:'He wears it over the alb and the stole. The Priest wears a chasuble.',ref:'GIRM 337-338'},
  {id:'stole',topic:'vestments',q:'How does a Deacon wear his stole?',a:'Across, from his left shoulder',no:['Hanging straight down in front','Tied round his waist','Folded over his arm'],fact:'It crosses his chest to the right side. A Priest’s stole hangs straight down in front.',ref:'GIRM 340'},
  {id:'alb',topic:'vestments',q:'Which garment do Bishop, Priest and Deacon all wear under their vestments at Mass?',a:'The alb',no:['The cope','The mitre','The surplice'],fact:'The alb is the garment shared by ministers of every rank. A cincture may tie it at the waist.',ref:'GIRM 336'},
  {id:'garment',topic:'vestments',q:'What does the white garment at a Baptism show?',a:'We have put on Christ',no:['We are visitors','We are very clean','We are getting married'],fact:'The newly baptised has risen with Christ. The candle, lit from the Easter candle, shows that Christ is our light.',ref:'CCC 1243'},
  // The Church's year
  {id:'easter',topic:'year',q:'How does the Church know when Easter is?',a:'From a full moon',no:['It is always in April','The Pope picks a day','100 days after Christmas'],fact:'It is the Sunday after the first full moon following the March equinox. The Council of Nicaea agreed on this in 325.',ref:'CCC 1170'},
  {id:'fifty',topic:'year',q:'How long does the season of Easter last?',a:'Fifty days',no:['One day','Eight days','Twelve days'],fact:'From Easter Sunday to Pentecost, the Church celebrates as if it were one single “great Sunday”.',ref:'Universal Norms 22'},
  {id:'newyear',topic:'year',q:'On which day does the Church’s year begin?',a:'First Sunday of Advent',no:['1 January','Easter Sunday','Ash Wednesday'],fact:'It is the Sunday on or nearest to 30 November, so the Church’s new year starts before Christmas.',ref:'Universal Norms 40; Benedict XVI, 29 November 2008'},
  {id:'friday',topic:'year',q:'On which of these days is Mass not celebrated?',a:'Good Friday',no:['Ash Wednesday','Christmas Eve','All Souls’ Day'],fact:'By ancient tradition the Church remembers the Lord’s Passion instead, with readings, the Cross and Communion.',ref:'Paschale Solemnitatis 59'},
  {id:'vigil',topic:'year',q:'Which celebration is called the mother of all vigils?',a:'The Easter Vigil',no:['Midnight Mass','New Year’s Eve','The Vigil of Pentecost'],fact:'It begins after nightfall and ends before dawn, on the holy night when the Lord rose.',ref:'Universal Norms 21'},
  {id:'cycle',topic:'year',q:'Sunday Gospels follow Years A, B and C. Which Gospel belongs to Year A?',a:'Matthew',no:['Mark','Luke','John'],fact:'Mark belongs to Year B and Luke to Year C. In Year B, some Sundays turn to John to hear about the Bread of Life.',ref:'Homiletic Directory 140-144'},
  {id:'ashes',topic:'year',q:'What are the ashes of Ash Wednesday made from?',a:'Last year’s blessed palms',no:['Old candles','Burnt incense','Old hymn books'],fact:'Olive or other branches blessed the year before are burnt. The joy of Palm Sunday becomes a sign of penance.',ref:'Roman Missal, Ash Wednesday'},
  {id:'birthday',topic:'year',q:'The Church celebrates the birth of Jesus, of Mary and of which other Saint?',a:'St John the Baptist',no:['St Peter','St Joseph','St Paul'],fact:'His birthday is on 24 June. Other Saints are usually remembered on the day they died.',ref:'Directory on Popular Piety 225'},
  {id:'gaudete',topic:'year',q:'The third Sunday of Advent is called “Gaudete”. What does it mean?',a:'Rejoice',no:['Hurry','Be silent','Light a candle'],fact:'It is the first word of the Entrance Antiphon in Latin: “Rejoice in the Lord always”. Christmas is near!',ref:'Catholic Encyclopedia, Gaudete Sunday'},
  {id:'sunday',topic:'year',q:'Why is Sunday the Lord’s Day?',a:'Jesus rose on that day',no:['Jesus was baptised on it','Moses chose it','The Romans rested on it'],fact:'Christ rose on the first day of the week, and Christians have met on that day since the Apostles.',ref:'CCC 1166'},
  // Saints and people
  {id:'stephen',topic:'people',q:'Who was the first Christian martyr?',a:'St Stephen',no:['St Peter','St Paul','St George'],fact:'He prayed for the people who were stoning him. His feast is on 26 December, the day after Christmas.',ref:'Acts 7:59-60; Roman Martyrology, 26 December'},
  {id:'tarcisius',topic:'people',q:'Who is the patron Saint of altar servers?',a:'St Tarcisius',no:['St Christopher','St Valentine','St Nicholas'],fact:'He was a boy in Rome in the third century. He died rather than give up the Eucharist he was carrying to others.',ref:'Benedict XVI, 4 August 2010'},
  {id:'greccio',topic:'people',q:'Who set up the famous living crib at Greccio in 1223?',a:'St Francis of Assisi',no:['St Nicholas','St Benedict','St Patrick'],fact:'There was a manger full of hay, with a real ox and a donkey. There were no statues at all.',ref:'Admirabile signum 2'},
  {id:'cecilia',topic:'people',q:'Which Saint is honoured as the patron of music?',a:'St Cecilia',no:['St Agnes','St Monica','St Lucy'],fact:'She was a young martyr of Rome. Her day is 22 November.',ref:'St John Paul II, 22 November 2003'},
  {id:'servant',topic:'people',q:'What did Pope St Gregory the Great like to call himself?',a:'Servant of the servants of God',no:['King of kings','Prince of Rome','Lord of the Church'],fact:'He thought that a Bishop should be humble above all, as God was humble when he became our servant in Christ.',ref:'Benedict XVI, 4 June 2008'},
  {id:'matthias',topic:'people',q:'Who took the place of Judas among the twelve Apostles?',a:'St Matthias',no:['St Luke','St Stephen','St Timothy'],fact:'The Apostles prayed and then drew lots, and the lot fell on Matthias.',ref:'Acts 1:26'},
  {id:'antioch',topic:'people',q:'Where were the followers of Jesus first called Christians?',a:'Antioch',no:['Rome','Bethlehem','Nazareth'],fact:'Antioch was a great city in the east of the Roman Empire. Barnabas and Paul taught there.',ref:'Acts 11:26'},
  {id:'aquinas',topic:'people',q:'Who wrote the texts for the feast of Corpus Christi?',a:'St Thomas Aquinas',no:['St Francis of Assisi','St Patrick','St Peter'],fact:'Pope Urban IV asked him to when he began the feast in 1264. They are still used today.',ref:'Benedict XVI, 17 November 2010'},
  {id:'daswa',topic:'people',q:'Which South African headmaster was declared Blessed in 2015?',a:'Benedict Daswa',no:['Isidore Bakanja','Charles Lwanga','Cyprian Tansi'],fact:'This father of eight was killed in 1990 for his faith, after he refused to give money for witchcraft.',ref:'Decree on his martyrdom, 2015; Pope Francis, 13 September 2015'},
  // The Bible and prayer
  {id:'books',topic:'bible',q:'How many books are in the Catholic Bible?',a:'73',no:['12','50','100'],fact:'There are 46 in the Old Testament and 27 in the New. The Bible is a whole library!',ref:'CCC 120'},
  {id:'psalm',topic:'bible',q:'How many verses are in the shortest psalm?',a:'Two',no:['Seven','Ten','Twelve'],fact:'Psalm 117 calls all the nations to praise the Lord, because his love is strong and he is faithful for ever.',ref:'Psalm 117'},
  {id:'jerome',topic:'bible',q:'“Ignorance of the Scriptures is ignorance of Christ.” Which Saint said this?',a:'St Jerome',no:['St Christopher','St George','St Tarcisius'],fact:'He gave his life to translating and explaining the Bible. If you want to know Jesus, open it and read!',ref:'CCC 133'},
  {id:'hailmary',topic:'bible',q:'Who spoke the first words of the Hail Mary?',a:'The angel Gabriel',no:['St Joseph','St John','A shepherd'],fact:'The next words are Elizabeth’s: “Blessed are you among women”. So the prayer begins with the Gospel.',ref:'Luke 1:28, 42; CCC 2676'},
  {id:'emmaus',topic:'bible',q:'How did two disciples at Emmaus recognise the risen Jesus?',a:'When he broke bread',no:['By his clothes','By his footprints','By a bright star'],fact:'He had walked with them and explained the Scriptures. Then he took bread, blessed it and broke it, as at Mass.',ref:'Luke 24:30-35'},
  {id:'melchizedek',topic:'bible',q:'Which king and priest brought out bread and wine for Abraham?',a:'Melchizedek',no:['David','Solomon','Herod'],fact:'The Church sees in his gift a sign of the Mass. He is named in the First Eucharistic Prayer.',ref:'Genesis 14:18; CCC 1333'},
  {id:'peace',topic:'bible',q:'What did the risen Jesus say first to his frightened disciples behind locked doors?',a:'Peace be with you',no:['Follow me','Cast your nets','Why did you run?'],fact:'At Mass the Priest wishes us the same peace of the Lord before Communion.',ref:'John 20:19'}
];
const PRACTICE_TRIVIA_TOPICS={mass:'The Mass',church:'In the church',vestments:'Vestments',year:'The Church’s year',people:'Saints and people',bible:'The Bible'};
const PRACTICE_TRIVIA_PLAYERS=[['Red','#c8433a'],['Blue','#2b62c0'],['Green','#2f8a50'],['Gold','#d49117'],['Purple','#7b4bb3'],['Pink','#d9628f']];
const PRACTICE_TRIVIA_SECONDS=30;
// Ten questions alone; together everybody has the same number, and nobody waits too long.
const practiceTriviaTurns=players=>players<2?10:players<5?5:4;
// The questions of one round. Those in `seen` (the ones played longest ago first) come only when the others have
// run out, and the topics take turns.
function practiceTriviaRound(seed,players=1,seen=[]){
  if(!Number.isInteger(players)||players<1||players>PRACTICE_TRIVIA_PLAYERS.length)throw new RangeError('Invalid number of players');
  const random=seededRandom(seed+'|trivia'),count=players*practiceTriviaTurns(players);
  const mixed=shuffled(PRACTICE_TRIVIA,random),fresh=mixed.filter(q=>!seen.includes(q.id));
  const old=mixed.filter(q=>seen.includes(q.id)).sort((a,b)=>seen.indexOf(a.id)-seen.indexOf(b.id));
  const byTopic=list=>{
    const piles=shuffled(Object.keys(PRACTICE_TRIVIA_TOPICS),random).map(topic=>list.filter(q=>q.topic===topic)),out=[];
    for(let i=0;out.length<list.length;i++)for(const pile of piles)if(pile[i])out.push(pile[i]);
    return out;
  };
  const list=[...byTopic(fresh).slice(0,count),...old].slice(0,count);
  return list.map((item,i)=>{
    const [first,second,third]=shuffled(item.no,random);
    return {...item,player:i%players,turn:Math.floor(i/players),choices:shuffled([item.a,first,second,third],random),
      // What stays when the hint takes two wrong answers away.
      hint:[item.a,first]};
  });
}
// Keeps the newest at the end. A few always stay out of it, so that a round can be filled.
function practiceTriviaSeen(seen,ids){
  const known=new Set(PRACTICE_TRIVIA.map(q=>q.id)),old=(Array.isArray(seen)?seen:[]).filter(id=>known.has(id)&&!ids.includes(id));
  return [...new Set([...old,...ids])];
}
// answers: one {choice, hinted} for each question; a choice of '' means that the time ran out. Together, a right
// answer earns two points, and one with a hint earns one. Alone, a hint is free.
function practiceTriviaResult(round,answers,players=1){
  const details=round.map((q,i)=>{
    const correct=answers[i]?.choice===q.a;
    return {correct,player:q.player,points:correct?players>1&&answers[i].hinted?1:2:0,text:q.q.replace(/[.?]$/,'?')+' '+q.a+'. '+q.fact,ref:q.ref};
  });
  const board=PRACTICE_TRIVIA_PLAYERS.slice(0,players).map(([name,colour],player)=>{
    const mine=details.filter(d=>d.player===player);
    return {name,colour,player,points:mine.reduce((sum,d)=>sum+d.points,0),correct:mine.filter(d=>d.correct).length,total:mine.length};
  }).sort((a,b)=>b.points-a.points||a.player-b.player);
  const best=board.filter(p=>p.points===board[0].points),names=best.map(p=>p.name);
  const title=players<2?'':!board[0].points?'Nobody scored this time':best.length===players?'It is a draw!'
    :best.length>1?names.slice(0,-1).join(', ')+' and '+names[names.length-1]+' win!':names[0]+' wins!';
  return {correct:details.filter(d=>d.correct).length,total:details.length,details,board,title};
}

// ---------- MG25: Dress the altar servers ----------
// What can be out of order, where it is seen, and the steps that put it right.
const PRACTICE_DRESS_FAULTS={
  alb:{place:'alb',name:'The alb is not on yet',steps:['alb'],why:'The alb goes on over everyday clothes.',ref:'GIRM 119, 336'},
  neck:{place:'neck',name:'The everyday collar shows',steps:['neck'],why:'Everyday clothes should not show at the neck of the alb. Where they do, an amice is worn.',ref:'GIRM 336'},
  twist:{place:'alb',name:'The alb sits crooked',steps:['twist'],why:'The alb hangs evenly all round.'},
  sleeve:{place:'sleeves',name:'One sleeve is pushed up',steps:['sleeve'],why:'Both sleeves reach the wrists.'},
  tie:{place:'cincture',name:'The cincture is not tied',steps:['middle','fold','round','thread','height','snug','side'],why:'The alb is tied at the waist with a cincture, unless it is made to fit without one.',ref:'GIRM 119, 336'},
  loose:{place:'cincture',name:'The cincture is loose',steps:['snug'],why:'So the cincture does not slip down during Mass.'},
  height:{place:'cincture',name:'The cincture is not at the waist',steps:['height'],why:'The cincture sits at the waist, above the hips.'},
  side:{place:'cincture',name:'The knot is in the wrong place',steps:['side'],why:'The tassels hang at one side, and at the same side for everyone.'},
  long:{place:'hem',name:'The alb is too long',steps:['long'],why:'The hem ends just above the shoes, so that nobody trips on the steps.'},
  hair:{place:'hair',name:'Long hair hangs loose',steps:['gather','band'],why:'Long hair is tied back. It stays clear of the candles and out of the eyes.'}
};
const PRACTICE_DRESS_PLACES=[['hair','Hair','neat'],['neck','Collar','neat'],['alb','Alb','straight'],['sleeves','Sleeves','even'],['cincture','Cincture','well tied'],['hem','Hem','just right']];
// The cincture is doubled and tied with a girth hitch, as servers commonly do.
const PRACTICE_DRESS_TIE=[
  {id:'middle',move:'Make the tassels level',task:'Make the two tassels level.',detail:'The cord hangs over the hand. Pull one end: when both hang level, the hand holds the middle.'},
  {id:'fold',move:'Fold the loop over',task:'Fold the loop down over the cord.',detail:'That makes two small loops, side by side, with the cord crossing in front of both.'},
  {id:'round',move:'Take the tassels round the waist',task:'Take the tassels round the waist.',detail:'The loops stay in front. The tassels go round the back and come to the front again.'},
  {id:'thread',move:'Pass the tassels through the loops',task:'Pass both tassels through the two loops.',detail:'The loops close round them when the cord is pulled, and that holds the knot.'},
  {id:'height',move:'Bring it to the waist',task:'Bring the cincture to the waist.',detail:'Not on the hips, and not under the chest.'},
  {id:'snug',move:'Pull it snug',task:'Pull the tassels until the cincture sits snug.',detail:'Loose, it slides down. Too tight, the alb is pinched into sharp folds.'},
  {id:'side',move:'Slide the knot to the side',task:'Slide the knot to the side.',detail:'The tassels hang beside the leg, not in the middle.'}
];
// Steps with a right measure. right: what counts as right; below and above: what is said otherwise.
const PRACTICE_DRESS_MEASURE={
  middle:{range:[-.3,.3],right:[-.035,.035],below:'The tassel on the left hangs lower.',above:'The tassel on the right hangs lower.',words:['Left is lower','Level','Right is lower'],good:'Level. The hand holds the middle of the cord.'},
  twist:{range:[-.9,.9],right:[-.09,.09],below:'A little more to the right.',above:'A little more to the left.',words:['Too far left','Straight','Too far right'],good:'Straight, from the chin to the hem.'},
  height:{range:[-.15,.15],right:[-.028,.028],below:'It sits on the hips. A little higher.',above:'It sits under the chest. A little lower.',words:['Too low','At the waist','Too high'],good:'At the waist, above the hips.'},
  snug:{range:[.2,1.3],right:[.87,1.04],below:'Still loose. See, it slides down.',above:'That pinches: the alb is squeezed into folds. Let it out a little.',words:['Loose','Snug','Too tight'],good:'Snug, and still easy to breathe.'},
  side:{range:[-1.3,1.3],right:[.45,.85],below:'A little more to the side.',above:'That is too far round.',words:['Not yet','At the side','Too far'],good:'The knot is at the side, and the tassels hang beside the leg.'},
  long:{range:[-.1,1.7],right:[.82,1.16],below:'The hem still reaches the shoes.',above:'Now it is too short.',words:['Too long','Just right','Too short'],good:'The extra cloth falls over the cincture.'}
};
const PRACTICE_DRESS_NAMES=['Thandi','Liam','Naledi','Daniel','Grace','Sipho','Amahle','Peter','Zinhle','Joseph','Lerato','Michael'];
// Four servers: one in everyday clothes, one with the cincture in the hand, one untidy and one who is ready.
// Somebody always has long hair that hangs loose. The one who still has to dress stands at the end, beside the alb.
// `busy`: nobody is ready yet. `servers`: four or five.
function practiceDressRound(seed,{servers:count=4,busy=false}={}){
  const random=seededRandom(seed+'|dress'),names=shuffled(PRACTICE_DRESS_NAMES,random),pick=list=>list[Math.floor(random()*list.length)];
  const lists=[['alb','twist','tie'],['tie',pick(['sleeve','neck'])],[pick(['loose','side','height']),'long'],busy?[pick(['neck','sleeve'])]:[]];
  if(count>4)lists.push([pick(['loose','side','height']),pick(['neck','sleeve'])]);
  const loose=Math.floor(random()*3);lists[loose].push('hair');
  const servers=lists.map((faults,i)=>{
    const sign=random()<.5?-1:1;
    return {name:names[i],faults,long:i===loose||i===3&&random()<.6,sex:random()<.5?'female':'male',size:.8+random()*.13,arm:sign,
      start:{middle:-sign*(.11+random()*.12),twist:sign*(.38+random()*.2),snug:.35+random()*.12,side:-(.15+random()*.5),long:0,height:(random()<.5?-1:1)*(.085+random()*.045)}};
  });
  return [...shuffled(servers.slice(1),random),servers[0]];
}
// Is it right? at: -1 not far enough, 0 right, 1 too far.
function practiceDressJudge(step,value){
  const m=PRACTICE_DRESS_MEASURE[step],at=value<m.right[0]-1e-9?-1:value>m.right[1]+1e-9?1:0;
  return {right:!at,at,word:m.words[at+1],said:at<0?m.below:at>0?m.above:m.good};
}
// What can be put right at a place now. The hem is measured only once the cincture is tied, and nothing before the alb is on.
function practiceDressAt(faults,place){
  const here=faults.find(f=>PRACTICE_DRESS_FAULTS[f].place===place);
  if(faults.includes('alb')&&place!=='alb'&&place!=='hair')return {wait:'First the alb.'};
  if(here==='long'&&faults.some(f=>f==='tie'||f==='loose'||f==='height'))return {wait:'First the cincture, then the hem.'};
  return here?{fault:here}:{};
}
// Without hints the player says what comes next in tying: the right step among three.
function practiceDressChoices(step,seed){
  const random=seededRandom(seed+'|tie|'+step),others=shuffled(PRACTICE_DRESS_TIE.filter(s=>s.id!==step),random).slice(0,2);
  return shuffled([PRACTICE_DRESS_TIE.find(s=>s.id===step),...others],random).map(s=>s.id);
}
function practiceDressResult(marks){
  return {correct:marks.filter(m=>m.correct).length,total:marks.length,details:marks};
}
// How high the cincture lies at an angle. Too loose, it slides down over the hips and hangs lower in front.
// m.height: how far from the waist it was put; m.drop 0..1: 0 while hands hold it up.
function practiceDressLevel(m,waist,angle=0){
  const loose=Math.max(0,Math.min(1,(.9-m.snug)/.6))*(m.drop||0);
  return waist+(m.height||0)-loose*(.115+.022*Math.cos(angle-(m.side||0)));
}
const PRACTICE_DRESS_ROPE=.0072;
// The cincture as two strands, each a line of points from the middle of the cord to its tassel, in the figure's own
// space (metres, the figure faces +z; angle 0 is the front, a quarter turn is its left side).
// m: {off: how far the middle is from the hand, fold 0..1, at: 0 in the hand .. 1 at the waist, round 0..1, thread 0..1,
// snug 0..1.3, side: the angle of the knot, height, drop}. shape: {y: height of the waist, half: half the length of the
// cord, hold: the hand, robe(angle, y): how far out the alb is}.
// The knot is a real girth hitch: the doubled cord folds over into two loops, its middle crosses in front of both strands,
// and the tassels go down through both loops, so that a pull closes the loops round them.
// The cord keeps its length in every state: what the loops and the waist do not need hangs down.
function practiceDressCord(m,shape){
  const mix=(a,b,k)=>a+(b-a)*k,clamp=k=>Math.max(0,Math.min(1,k)),smooth=k=>{k=clamp(k);return k*k*(3-2*k);},TAU=Math.PI*2,R=PRACTICE_DRESS_ROPE;
  const snug=Math.min(1,m.snug),tight=smooth((snug-.3)/.62),slack=.02*(1-smooth((snug-.3)/.55))*(1-.5*(m.drop||0));
  const level=a=>practiceDressLevel(m,shape.y,a),r=a=>shape.robe(a,level(a))+R+.001+slack;
  const phi=m.side,yw=level(phi),near=r(phi),at=smooth(m.at),fold=clamp(m.fold);
  // Two loops, each long L and wide W; v0: how far each strand is from the middle of the knot.
  const L=mix(.105,.058,tight),W=mix(.05,4.6*R,tight),v0=mix(mix(.013,.02,at),R*1.1,tight);
  const roll=Math.PI*.47*at,cr=Math.cos(roll),sr=Math.sin(roll);
  const turn=Math.PI/2*smooth(m.round/.12),c=Math.cos(turn),s=Math.sin(turn);
  const face=phi*at,side=[Math.cos(face),0,-Math.sin(face)],out=[Math.sin(face),0,Math.cos(face)];
  const lift=(W+R)*at,stand=near+lift;
  const C=[mix(shape.hold[0],Math.sin(phi)*stand,at),mix(shape.hold[1],yw,at),mix(shape.hold[2],Math.cos(phi)*stand,at)+.12*Math.sin(Math.PI*at)];
  // u: along the cord, away from where the strands leave; v: across; n: towards the viewer.
  const place=(u,v,n)=>[0,1,2].map(i=>C[i]+side[i]*(u*s+v*c)+out[i]*n+(i===1?u*c-v*s:0));
  const mid=L*.55,apex=L,cross=L*.1;
  // The way round one loop from its strand: [u, w away from the strand, e in front of it].
  const LOOP=[[0,0,0],[L*.2,0,0],[L*.4,0,0]];
  for(let i=0;i<=8;i++){const a=Math.PI*i/8;LOOP.push([mid+(apex-mid)*Math.sin(a),W/2*(1-Math.cos(a)),0]);}
  LOOP.push([L*.38,W,.2*R],[L*.24,W*.92,1.1*R],[L*.14,W*.68,2*R],[cross,W*.36,2.3*R]);
  const half=LOOP.length;
  const wrap=m.round*(TAU-(L+.035)/near),lay=(a,y,more=0)=>{const k=shape.robe(a,y)+R+.001+more;return [Math.sin(a)*k,Math.max(.014,y),Math.cos(a)*k];};
  return [-1,1].map(k=>{
    const line=LOOP.map(([u,w,e],i)=>{
      let lean=0;
      if(i>=7){const d=apex-u;u=apex+d*Math.cos(Math.PI*fold);lean=Math.sin(Math.PI*fold)*d;w*=mix(.62,1,fold);e*=smooth(fold*2-1);}
      return place(u,k*(v0+w*cr+e*sr),e*cr-w*sr+lean);
    });
    // The middle of the cord crosses in front of both strands.
    const d=apex-cross,u=apex+(d+.012*(1-fold))*Math.cos(Math.PI*fold),n=Math.sin(Math.PI*fold)*d+2.3*R*smooth(fold*2-1);
    line.push(place(u,k*(v0+.9*R*sr),n),place(u,k*v0*.5,n),place(u,0,n));line.reverse();
    // Round the waist, away from the loops: from the knot, which stands a little out, back onto the alb.
    const steps=Math.ceil(wrap/.07);
    for(let i=1;i<=steps;i++){const w=wrap*i/steps,a=phi-w,q=r(a)+.001*k+lift*(1-smooth(w*near/.07));line.push([Math.sin(a)*q,level(a)-k*mix(v0,R,smooth(w/.4)),Math.cos(a)*q]);}
    let long=0;for(let i=1;i<line.length;i++)long+=Math.hypot(...line[i].map((v,j)=>v-line[i-1][j]));
    const whole=shape.half+k*m.off,tail=Math.max(.02,shape.half-long),end=line[line.length-1];
    // Straight down from the hand; at the waist it lies on the alb. What is too long lies on the floor.
    const from=phi-wrap,bend=tail*(1-smooth(m.thread)),low=Math.max(.014,end[1]-bend),lies=smooth(m.round/.3);
    const down=y=>{const p=lay(from,y,.004);return [mix(end[0]+k*.004,p[0],lies),p[1],mix(end[2]+.004,p[2],lies)];};
    for(let i=1;i<=12;i++)line.push(down(mix(end[1],low,i/12)));
    if(m.thread<=0){const p=line[line.length-1],a=mix(k*.4,from,lies);line.push([p[0]+Math.sin(a)*2,.014,p[2]+Math.cos(a)*2]);}
    else{
      // Up again beside the loops, over, and down through both of them: the less hangs in the bend, the further it is through.
      const up=phi+(L+.03)/near,through=stand-W*.5,hole=mix(L*.6,L*.56,tight)+k*R*1.03,arch=mix(.055,.024,tight);
      const knot=(u,y,q)=>[Math.sin(phi)*q+Math.cos(phi)*u,yw+y,Math.cos(phi)*q-Math.sin(phi)*u];
      for(let i=0;i<=12;i++)line.push(lay(up,mix(low,yw,i/12),mix(.01,.03,Math.sin(Math.PI*i/12))));
      line.push(knot(L+.012+k*R*.6,arch*.75,through),knot(L*.8+k*R*.9,arch+R*2,through),knot(hole,arch,through));
      for(let y=arch-.012;y>-arch;y-=.012)line.push(knot(hole,y,through));
      const a=phi+hole/near;
      for(let y=yw-arch-.02;y>.02;y-=.03){const p=lay(a,y,.004),q=knot(hole,0,through),e=smooth((yw-arch-y)/.16),x=mix(q[0],p[0],e),z=mix(q[2],p[2],e);
        line.push([x,y,z].map((v,j)=>j===1?v:v*Math.max(1,Math.hypot(p[0],p[2])/Math.hypot(x,z))));}
      line.push(lay(a,.014,1));
    }
    return dressEven(line,whole,PRACTICE_DRESS_POINTS);
  });
}
const PRACTICE_DRESS_POINTS=380;
// The first `length` metres of a line, as `count` points at even distances, with its corners rounded.
function dressEven(line,length,count){
  const out=[line[0].slice()],step=length/(count-1);
  let i=1,from=line[0],need=step;
  while(out.length<count&&i<line.length){
    const to=line[i],d=Math.hypot(to[0]-from[0],to[1]-from[1],to[2]-from[2]);
    if(d<need){need-=d;from=to;i++;continue;}
    from=from.map((v,j)=>v+(to[j]-v)*need/d);out.push(from.slice());need=step;
  }
  while(out.length<count)out.push(out[out.length-1].slice());
  for(let pass=0;pass<4;pass++)for(let j=0;j<3;j++){
    let before=out[0][j];
    for(let n=1;n<count-1;n++){const here=out[n][j];out[n][j]=here*.5+(before+out[n+1][j])*.25;before=here;}
  }
  return out;
}
// ---------- MG26: Open the church ----------
// A bunch of keys, and the doors it opens. A lock shows what its key looks like. An old key is known by the shape of its
// head, its metal and the number of its teeth; a small modern key by the colour of its cap and the sign on it.
const PRACTICE_KEY_HEADS={round:'round',clover:'clover',diamond:'diamond',heart:'heart',square:'square'};
const PRACTICE_KEY_METALS={brass:'brass',steel:'steel',iron:'black iron'};
const PRACTICE_KEY_COLOURS={red:'red',blue:'blue',green:'green',yellow:'yellow'};
const PRACTICE_KEY_SIGNS={circle:'circle',triangle:'triangle',square:'square',star:'star'};
const PRACTICE_KEY_PLACES=['the hall kitchen','the organ loft','the piano','the bell tower','the old boiler room','the candle cupboard','the garden shed','the broom cupboard','the noticeboard','the lost property box','the choir cupboard','the parish office','the tea trolley'];
const PRACTICE_KEY_MYSTERY='Nobody knows what this key opens, and nobody dares to throw it away.';
// Level by level the bunch grows and more keys look alike. On every third level the electricity is off.
function practiceKeysLevel(level){
  const n=Math.max(1,Math.floor(level)||1);
  return {level:n,keys:Math.min(18,8+2*n),alike:Math.min(4,1+Math.ceil(n/2)),small:Math.min(6,2+Math.ceil(n/2)),powerCut:n%3===0,
    bars:n>1?2:1,bolts:n>1?['top','middle','foot']:['top','foot'],seconds:Math.max(18,44-4*n)};
}
function practiceKeysRound(level,seed){
  const rules=practiceKeysLevel(level),random=seededRandom(seed+'|keys|'+rules.level),pick=list=>list[Math.floor(random()*list.length)];
  const FEATURES={old:{head:Object.keys(PRACTICE_KEY_HEADS),metal:Object.keys(PRACTICE_KEY_METALS),teeth:[2,3,4]},
    small:{colour:Object.keys(PRACTICE_KEY_COLOURS),sign:Object.keys(PRACTICE_KEY_SIGNS)}};
  const taken=new Set(),keys=[],mark=k=>Object.keys(FEATURES[k.kind]).map(f=>k[f]).join();
  const add=k=>{if(taken.has(mark(k)))return null;taken.add(mark(k));keys.push(k);return k;};
  const make=kind=>{const k={kind};for(const [f,list] of Object.entries(FEATURES[kind]))k[f]=pick(list);return k;};
  const fresh=(kind,opens)=>{for(;;){const k=add({...make(kind),opens});if(k)return k;}};
  // A key that differs from another in one thing only.
  const alike=(k,feature)=>{for(const value of shuffled(FEATURES[k.kind][feature].filter(v=>v!==k[feature]),random))if(add({...k,[feature]:value,opens:''}))return;};
  const right={sacristy:fresh('old','sacristy'),church:fresh('old','church'),toilet:fresh('small','toilet')};
  if(rules.powerCut)right.gate=fresh('small','gate');
  for(const id of ['church','sacristy'])for(let i=0;i<rules.alike-(id==='sacristy'?1:0);i++)alike(right[id],['teeth','metal','head'][i%3]);
  alike(right.toilet,'sign');alike(right.toilet,'colour');
  while(keys.filter(k=>k.kind==='small').length<rules.small)fresh('small','');
  while(keys.length<rules.keys)fresh('old','');
  const places=shuffled(PRACTICE_KEY_PLACES,random);
  const bunch=shuffled(keys,random).map((k,i)=>({...k,id:i,of:k.opens?'':i%4===3?'':places[i%places.length]}));
  const lock=id=>{const k=bunch.find(b=>b.opens===id);return {id,key:k.id,kind:k.kind,turns:id==='church'?2:id==='sacristy'?1:.5,
    // Most locks open clockwise. From the second level on, some do not.
    way:rules.level>1&&random()<.4?-1:1,...Object.fromEntries(Object.keys(FEATURES[k.kind]).map(f=>[f,k[f]]))};};
  const colours=shuffled(FEATURES.small.colour,random),signs=shuffled(FEATURES.small.sign,random),does=shuffled(['gate','lamp','garage','nothing'],random);
  return {...rules,bunch,locks:Object.fromEntries(Object.keys(right).map(id=>[id,lock(id)])),
    remote:does.map((what,i)=>({colour:colours[i],sign:signs[i],does:what}))};
}
function practiceKeysTell(k){
  return k.kind==='old'?PRACTICE_KEY_METALS[k.metal]+', '+PRACTICE_KEY_HEADS[k.head]+' head, '+k.teeth+' teeth':PRACTICE_KEY_COLOURS[k.colour]+' cap with a '+PRACTICE_KEY_SIGNS[k.sign];
}
// in: the key goes into the lock; opens: it also turns.
function practiceKeysTry(key,lock){
  if(key.kind!==lock.kind)return {in:false,opens:false,said:key.kind==='old'?'Far too big for this small lock.':'Far too small. It would fall right through.'};
  if(key.kind==='old'){
    if(key.metal!==lock.metal)return {in:false,opens:false,said:'It does not go in. Look at the metal of the lock.'};
    if(key.head!==lock.head)return {in:false,opens:false,said:'It does not go in. Look at the sign above the keyhole.'};
    if(key.teeth!==lock.teeth)return {in:true,opens:false,said:'It goes in, but it does not turn. Count the studs under the keyhole, and the teeth.'};
  }else{
    if(key.colour!==lock.colour)return {in:false,opens:false,said:'It does not go in. Look at the colour round the lock.'};
    if(key.sign!==lock.sign)return {in:true,opens:false,said:'It goes in, but it does not turn. Look at the sign above the lock.'};
  }
  return {in:true,opens:true,said:''};
}
// A heavy bar lies in two brackets. Lifted near its middle, both ends rise; lifted near one end, the other stays down.
// ends: the height of the left and the right end. at: where it is held, from -1 to 1. lift: how far, in metres.
const PRACTICE_BAR_CLEAR=.16;
function practiceBarLift(rest,at,lift){
  const up=Math.max(0,lift),far=Math.max(0,Math.min(1,1-(Math.abs(at)-.3)/.5));
  return [Math.max(rest[0],up*(at<0?1:far)),Math.max(rest[1],up*(at>0?1:far))];
}
// Let go: an end that is above its bracket stays lying on it, the other sinks back.
function practiceBarRest(ends){return ends.map(h=>h>=PRACTICE_BAR_CLEAR?PRACTICE_BAR_CLEAR:0);}
const practiceBarFree=ends=>ends.every(h=>h>=PRACTICE_BAR_CLEAR);
// The toilet is a bonus: it can make up for a miss, but never costs a star.
function practiceKeysResult(play){
  const tries=n=>n<=1?2:n===2?1:0,details=[
    {correct:play.gate<=1,text:'At the gate, look for the sign that shows which button or key belongs to it.'},
    {correct:play.sacristy<=1,text:'The sacristy lock shows the metal, the head and the teeth of its key.'},
    {correct:play.church<=1,text:'Compare every part of the key with the lock before you try it.'},
    {correct:play.rattles<1,text:'Look for every bar and bolt before you pull a big door.'}];
  const got=(play.gate<=1?1:0)+tries(play.sacristy)+tries(play.church)+(play.rattles<1?1:0);
  return {correct:Math.min(6,got+(play.inTime?1:0)),total:6,details};
}
// ---------- MG11: Light the candles ----------
// The scene and these rules share one set of measures: x to the right and y upwards from the top of the table.
// Each lighter handles in its own way:
//   gas    burns all the time; the breeze bends its flame.
//   match  is struck first, with a quick and level stroke, and burns down.
//   taper  takes its flame from the little lamp or from a candle that burns, and goes out when it is rushed.
//   arc    has no flame, so no breeze; the wick must be right between its two prongs, and its charge is short.
//   torch  lights at once, but kicks, and melts all the wax that it touches.
const LIGHTERS=[
  {id:'gas',name:'Gas lighter',short:'Lighter'},{id:'match',name:'Matches',short:'Matches'},{id:'taper',name:'Taper',short:'Taper'},
  {id:'arc',name:'Electric arc lighter',short:'Arc'},{id:'torch',name:'Blow torch',short:'Torch'}
];
const LAMP_FLAME={x:-1.12,y:.2};
const CANDLE_SETS={
  three:[['Small candle',-.42,.12,.47,.083,0],['Tall candle',.22,.16,.83,.076,.05],['Easter Candle',.92,.2,1.12,.120,.075]],
  four:[['First candle',-.5,.12,.56,.081,0],['Second candle',0,.12,.92,.076,.05],['Third candle',.5,.12,.69,.081,0],['Fourth candle',1,.12,1.06,.076,.06]],
  five:[['First candle',-.68,.12,.49,.081,0],['Second candle',-.24,.12,.76,.076,.05],['Third candle',.2,.12,1.03,.076,0],['Fourth candle',.64,.12,.76,.076,.06],['Fifth candle',1.08,.12,.49,.081,0]],
  close:[['First candle',-.55,.12,.67,.081,0],['Second candle',-.17,.12,.90,.076,0],['Third candle',.21,.12,.58,.081,.05],['Fourth candle',.59,.12,1.01,.076,0],['Fifth candle',.97,.12,.76,.081,0]]
};
const WAX_ROWS=38,WAX_COLUMNS=32,WICK_LENGTH=.09;
// The wax of one candle is a grid of radii, row by row from the bottom. Heat takes wax away, the molten wax runs
// down along the channels that it finds, and sets again as drips. Where the candle gets thin, it bends over.
function practiceWax(height,radius,rim,random=Math.random,rows=WAX_ROWS,columns=WAX_COLUMNS){
  const n=rows*columns,channel=[];
  for(let j=0;j<columns;j++)channel.push(random());
  return {height,radius,rows,columns,step:(height+rim)/(rows-1),
    r:new Float32Array(n).fill(radius),liquid:new Float32Array(n),top:new Float32Array(columns).fill(height+rim),
    channel,middle:height,wick:height+WICK_LENGTH,pool:0,bend:0,bendAt:height*.5,soft:0,melted:0,whole:radius*radius*n,wet:false};
}
const waxRim=wax=>wax.top.reduce((sum,t)=>sum+t,0)/wax.columns-wax.middle;
const waxBuried=wax=>waxRim(wax)>.028;
const waxLeft=wax=>Math.max(0,1-wax.melted/wax.whole);
// The middle line of the candle at a height: straight below the thin place, bent over above it.
function waxLine(wax,y){
  const from=wax.bendAt,soft=.16;
  if(!wax.bend||y<=from)return {x:0,y,turn:0};
  let x=0,at=from,turn=0;const parts=8,step=Math.min(soft,y-from)/parts;
  for(let i=0;i<parts;i++){turn=wax.bend*(i+.5)*step/soft;x-=Math.sin(turn)*step;at+=Math.cos(turn)*step;}
  turn=wax.bend*Math.min(1,(y-from)/soft);
  if(y>from+soft){x-=Math.sin(wax.bend)*(y-from-soft);at+=Math.cos(wax.bend)*(y-from-soft);}
  return {x,y:at,turn};
}
// `y` is the height of the hot spot on the candle; the heat comes from the left (column columns/2).
function practiceWaxHeat(wax,y,strength,seconds){
  const m=wax.columns,spread=.045,amount=strength*seconds;
  for(let j=0;j<m;j++){
    const face=.16+.84*Math.max(0,-Math.cos(j/m*Math.PI*2));
    const gap=wax.top[j]-y,edge=gap<0?0:Math.exp(-gap*gap/(2*spread*spread));
    const fall=Math.min(amount*2.2*edge*face,Math.max(0,wax.top[j]-.03));
    if(fall){
      wax.top[j]-=fall;const row=Math.max(0,Math.min(wax.rows-1,Math.floor(wax.top[j]/wax.step)));
      wax.liquid[row*m+j]+=fall*.35;wax.melted+=wax.r[row*m+j]**2*fall/wax.step;wax.wet=true;
    }
    for(let i=Math.max(0,Math.floor((y-3*spread)/wax.step));i<wax.rows&&i*wax.step<Math.min(wax.top[j],y+3*spread);i++){
      const d=i*wax.step-y,k=i*m+j,melt=Math.min(amount*Math.exp(-d*d/(2*spread*spread))*face,Math.max(0,wax.r[k]-wax.radius*.16));
      if(melt>0){wax.melted+=2*wax.r[k]*melt;wax.r[k]-=melt;wax.liquid[k]+=melt*1.1;wax.wet=true;}
    }
  }
  wax.soft=Math.min(1,wax.soft+seconds*strength*9);
}
function practiceWaxFlow(wax,seconds){
  if(!wax.wet&&!wax.soft)return false;
  const m=wax.columns,down=Math.min(.9,seconds*.42/wax.step),set=Math.min(.5,seconds*1.5),side=Math.min(.3,seconds*12);
  let wet=0;
  for(let i=0;i<wax.rows;i++)for(let j=0;j<m;j++){
    const k=i*m+j;let l=wax.liquid[k];if(l<1e-6){wax.liquid[k]=0;continue;}
    const run=l*down;l-=run;
    if(i)wax.liquid[k-m]+=run;else wax.pool+=run;
    const left=(j+m-1)%m,right=(j+1)%m,to=wax.channel[left]>wax.channel[right]?left:right;
    if(wax.channel[to]>wax.channel[j]){const move=l*side;l-=move;wax.liquid[i*m+to]+=move;}
    const room=Math.max(0,wax.radius*1.6-wax.r[k]),hard=Math.min(l*set,room);
    wax.r[k]+=hard;wax.liquid[k]=l-hard;wet+=wax.liquid[k];
  }
  // The rim levels out a little, and the wax in the middle sinks with it.
  const top=wax.top.slice(),ease=Math.min(.24,seconds*2.5*wax.soft);
  for(let j=0;j<m;j++)wax.top[j]+=(top[(j+1)%m]+top[(j+m-1)%m]-2*top[j])*ease;
  const level=wax.top.reduce((sum,t)=>sum+t,0)/m;
  wax.middle=Math.min(wax.middle,level);wax.wick=Math.min(wax.wick,wax.middle+.17);
  let thin=1;
  for(let i=2;i*wax.step<wax.middle-.05;i++){
    let sum=0;for(let j=0;j<m;j++)sum+=wax.r[i*m+j];
    const here=sum/m/wax.radius;if(here<thin){thin=here;if(wax.bend<.05)wax.bendAt=Math.max(.02,i*wax.step-.08);}
  }
  const goal=Math.max(0,Math.min(1.5,(.76-thin)*5.5));
  if(goal>wax.bend)wax.bend+=(goal-wax.bend)*Math.min(1,seconds*1.7*wax.soft);
  wax.soft=Math.max(0,wax.soft-seconds*.4);wax.wet=wet>1e-4;
  return true;
}
function practiceLighting(mode,seed,rules={}){
  if(!['standard','slow','assisted'].includes(mode))throw new RangeError('Unsupported pace');
  const random=seededRandom(seed),lighters=rules.lighters||LIGHTERS.map(l=>l.id);
  const state={mode,rules,random,lighters:[...lighters],tool:null,x:-.08,y:.3,wind:0,time:random()*20,alight:false,burn:0,charge:1,firing:false,
    heat:0,at:-1,relight:0,rush:0,kick:0,box:rules.box||20,slips:0,ruined:0,boxes:0,used:[],done:false,
    candles:CANDLE_SETS[rules.candles||'three'].map(([name,x,base,height,radius,rim])=>({name,x,base,height,radius,rim,lit:false,by:null,gone:0,warned:false,wax:practiceWax(height,radius,rim,random)}))};
  if(lighters.length===1)practiceTakeLighter(state,lighters[0]);
  return state;
}
function practiceTakeLighter(state,id){
  if(state.done||!state.lighters.includes(id)||state.tool===id)return false;
  Object.assign(state,{tool:id,alight:id==='gas',burn:0,charge:1,firing:false,heat:0,at:-1,relight:0,rush:0,kick:0});
  return true;
}
// Where the wick of a candle is: its middle, and its tip.
function practiceWick(candle){
  const wax=candle.wax,at=waxLine(wax,wax.middle+Math.min(.05,(wax.wick-wax.middle)*.55)),tip=waxLine(wax,wax.wick);
  return {x:candle.x+at.x,y:candle.base+at.y,tipX:candle.x+tip.x,tipY:candle.base+tip.y,turn:tip.turn};
}
// One stroke along the box. `length` is measured in strips, `slant` is sideways movement for each step along it.
function practiceStrike(state,{length,seconds,slant=0}){
  if(state.tool!=='match'||state.alight||state.done)return null;
  const easy=state.mode!=='standard';
  const how=state.mode==='assisted'?'lit':slant>(easy?.85:.6)?'crooked':length<.6?'short':seconds/length<(easy?.055:.08)?'hard':seconds/length>(easy?1:.65)?'slow':'lit';
  if(how==='short'||how==='slow')return how;
  state.box--;state.burn=0;state.heat=0;
  if(how==='lit')state.alight=true;else{state.slips++;refillMatches(state);}
  return how;
}
// Nobody is left without a match: the next box costs a point instead.
function refillMatches(state){if(state.box<=0){state.box=state.rules.box||20;state.boxes++;}}
function practiceTrimWick(state,index){
  const c=state.candles[index];if(!c||c.lit||c.gone||!waxBuried(c.wax))return false;
  c.wax.top.fill(c.wax.middle);return true;
}
// How near the wick must be, and how long that takes.
const LIGHTER_REACH={gas:[.14,.7],match:[.12,.65],taper:[.12,.7],arc:[.042,.75],torch:[.055,.28]};
// Returns what happened: [{kind, index}]. The state itself is changed, because the wax is a large grid.
// `haste`: how much faster than a finger the hand may go before a taper goes out; a mouse is quicker.
function practiceLightingTick(state,seconds,{x,y,fire=false,haste=1}){
  const events=[],happen=(kind,index)=>events.push({kind,index}),dt=Math.max(0,Math.min(.05,seconds));
  if(!dt)return events;
  const calm=state.mode==='assisted',easy=state.mode!=='standard',tool=state.tool,ease=easy?1.3:1;
  state.time+=dt*(easy?.6:1);
  state.wind=calm||state.done?0:(Math.sin(state.time*1.4)*.65+Math.cos(state.time*2.3)*.35)*(state.rules.breeze||1);
  for(const [index,c] of state.candles.entries()){
    if(c.gone){c.gone-=dt;if(c.gone<=0){c.gone=0;c.warned=false;c.wax=practiceWax(c.height,c.radius,0,state.random);happen('fresh',index);}}
    else practiceWaxFlow(c.wax,dt);
  }
  if(!tool||state.done)return events;
  const step=Math.min(1,dt*12),dx=(x-state.x)*step,dy=(y-state.y)*step,speed=Math.hypot(dx,dy)/dt;
  state.x+=dx;state.y+=dy;
  // What shakes the hand: nothing much, but the torch kicks for as long as it burns.
  state.firing=fire&&(tool==='torch'||tool==='arc'&&state.charge>0&&!state.flat);
  if(!fire)state.flat=false;
  state.kick=tool==='torch'&&state.firing&&!calm?Math.min(1,state.kick+dt*.9):Math.max(0,state.kick-dt*3);
  const kick=state.kick*(easy?.5:1),shake=calm?0:tool==='arc'?.007/ease:0;
  const tip=state.tip={x:state.x-kick*.07+Math.sin(state.time*5)*shake,y:state.y+kick*.06*(1+Math.sin(state.time*9)*.8)+Math.cos(state.time*6.1)*shake};
  const bends={gas:.055,match:.075,taper:.08}[tool]||0;
  const hot=state.hot={x:tip.x+state.wind*bends*(easy?.6:1),y:tip.y};
  if(tool==='match'&&state.alight&&!calm){
    state.burn+=dt/(easy?15:9);
    if(state.burn>=1){state.alight=false;state.burn=0;state.heat=0;state.slips++;refillMatches(state);happen('burnt');}
  }
  if(tool==='arc'&&!calm){
    if(state.firing){state.charge-=dt/(easy?3.4:2.4);if(state.charge<=0){state.charge=0;state.flat=true;state.firing=false;state.slips++;happen('flat');}}
    else state.charge=Math.min(1,state.charge+dt*.55);
  }
  if(tool==='taper'){
    if(state.alight){
      // One quick jerk does no harm: the flame goes out when the rush lasts.
      state.rush=calm?0:Math.max(0,state.rush+(speed>(easy?3.2:2.3)*haste?dt:-dt*2));
      if(state.rush>.13){state.alight=false;state.rush=0;state.heat=0;state.relight=0;state.slips++;happen('out');}
    }
    else{
      const flames=[LAMP_FLAME,...state.candles.filter(c=>c.lit&&!c.gone).map(c=>{const w=practiceWick(c);return {x:w.tipX,y:w.tipY+.05};})];
      const near=flames.some(f=>Math.hypot(f.x-state.x,f.y-state.y)<.13*ease);
      state.relight=near?state.relight+dt/.45:Math.max(0,state.relight-dt*2);
      if(state.relight>=1){state.relight=0;state.alight=true;happen('taken');}
    }
  }
  if(tool==='torch'&&state.firing)for(const [index,c] of state.candles.entries()){
    if(c.gone)continue;
    // The jet runs from the nozzle, left of its hot tip, to the right and fades behind it.
    const line=waxLine(c.wax,Math.max(0,Math.min(c.wax.middle,tip.y-c.base))),along=c.x+line.x-c.radius-tip.x;
    if(along<-.24||along>.7)continue;
    const strength=.085*(easy?.7:1)*(along>0?Math.exp(-along/.2):1);
    let height=tip.y-c.base;
    // On a candle that has bent over, the jet meets the wax where the bent part is.
    if(c.wax.bend>.1&&height>c.wax.bendAt)height=c.wax.bendAt+Math.min(c.wax.middle-c.wax.bendAt,(height-c.wax.bendAt)/Math.max(.35,Math.cos(c.wax.bend*.7)));
    if(height>-.05)practiceWaxHeat(c.wax,height,strength,dt);
    if(!c.warned&&waxLeft(c.wax)<.9){c.warned=true;happen('melting',index);}
    if(c.wax.bend>1.02||c.wax.middle<c.height*.34){c.lit=false;c.gone=2.2;state.ruined++;state.heat=0;happen('melted',index);}
  }
  // The nearest candle that still has to be lit.
  let best=-1,distance=9;
  for(const [index,c] of state.candles.entries()){
    if(c.lit||c.gone)continue;
    const w=practiceWick(c);let d;
    if(tool==='torch'){const along=w.x-tip.x;d=along<-.14?9:Math.hypot(Math.max(0,along-.1),w.y-tip.y);}
    else if(tool==='arc')d=Math.hypot(w.x-tip.x,(w.y-tip.y)*.8);
    else d=Math.hypot(w.x-hot.x,(w.tipY-hot.y)*.9);
    if(d<distance){distance=d;best=index;}
  }
  if(best!==state.at){state.at=best;state.heat=0;}
  const c=state.candles[best],burning=tool==='arc'||tool==='torch'?state.firing:state.alight;
  let near=false;
  if(c){
    const buried=waxBuried(c.wax),[reach,time]=LIGHTER_REACH[tool];
    // Under a rim of wax the prongs do not reach the wick at all; the torch has to melt its way in.
    near=distance<reach*ease*(buried?(tool==='arc'?0:tool==='torch'?.6:.5):1);
    if(tool==='arc'&&buried&&state.firing&&distance<.09&&!state.told){state.told=true;happen('buried',best);}
    if(near&&burning){
      state.heat+=dt/time;
      if(state.heat>=1){
        c.lit=true;c.by=tool;state.heat=0;state.at=-1;state.used.push(tool);state.told=false;happen('lit',best);
        if(state.rules.once&&state.candles.some(k=>!k.lit)&&state.lighters.length>1){state.lighters=state.lighters.filter(id=>id!==tool);state.tool=null;state.firing=false;state.alight=false;}
      }
    }else state.heat=Math.max(0,state.heat-dt*1.6);
  }
  state.near=near;
  if(state.candles.every(k=>k.lit&&!k.gone)){state.done=true;state.firing=false;happen('done');}
  return events;
}
function practiceLightingResult(state){
  const total=state.candles.length*4,left=state.candles.map(c=>waxLeft(c.wax));
  // The first small slip is free. A candle that melted away costs as much as the candle.
  const lost=Math.max(0,state.slips-1)+state.boxes+state.ruined*4+left.reduce((sum,l)=>sum+(l<.55?2:l<.8?1:0),0);
  return {correct:Math.max(0,total-lost),total,details:[],wax:Math.round(left.reduce((a,b)=>a+b,0)/left.length*100)};
}
// MG27: old wax on a candle, and tarnish on its candlestick.
// Trimming: drips stand out from the side (a grid of radii, as in MG11) and an uneven rim stands above the wick.
//   knife  takes off a little with every stroke. On cold wax it is slow, and a wild stroke breaks a piece out of the
//          candle. Soft wax comes away in curls. Wax that is too soft is dented.
//   saw    works to and fro through the rim, and best in cold wax: soft wax sticks to its teeth.
// A candle that burns for a while gets soft, and cools again; one that burns too long makes new drips.
const TRIM_CANDLES={
  small:{name:'candle',height:.62,radius:.1,rim:.045,tough:1},
  altar:{name:'altar candle',height:.7,radius:.115,rim:.1,tough:2.6},
  easter:{name:'Easter Candle',height:1.02,radius:.135,rim:.12,tough:3}
};
const TRIM_ROWS=60,TRIM_COLUMNS=64,TRIM_COLD=.32,TRIM_SOFT=.9;
const roundWay=(d,n)=>{d=((d%n)+n)%n;return d>n/2?d-n:d;};
function trimDrip(state,column,length,size,r=state.wax.r){
  const w=state.wax,wide=1.5+state.random()*1.1,from=w.middle+.01,end=Math.max(.03,from-length),bend=state.random()*6;
  for(let i=0;i<w.rows;i++){
    const y=i*w.step;if(y<end-.05)continue;
    // Thin where it ran down, with a bead at its end.
    const bead=Math.exp(-(((y-end-.012)/.024)**2)),along=y<end?bead:.62+.12*Math.sin(y*31+bend)+.5*bead,mid=column+Math.sin(y*9+bend)*.8;
    for(let j=0;j<w.columns;j++){
      const d=roundWay(j-mid,w.columns)/(wide*(1+bead*.35)),k=i*w.columns+j;
      r[k]=Math.min(w.radius*1.45,Math.max(r[k],w.radius+size*along*Math.exp(-d*d)));
    }
  }
}
// A drip that runs down while the candle burns: what it will add, uncovered from the top by a drop of liquid wax.
// It takes a clear place on the side that the player sees, if there is one.
function trimRun(state,front){
  const w=state.wax,rows=[.9,.75,.6].map(k=>Math.floor(w.middle*k/w.step)*w.columns);
  let column=0,least=Infinity;
  for(let n=0;n<8;n++){
    const j=front+(state.random()-.5)*22,near=[-3,0,3].map(d=>((Math.round(j)+d)%w.columns+w.columns)%w.columns);
    const full=rows.reduce((sum,row)=>sum+near.reduce((s,q)=>s+Math.max(0,w.r[row+q]-w.radius),0),0)+state.runs.reduce((s,run)=>s+(Math.abs(roundWay(run.column-j,w.columns))<5?1:0),0);
    if(full<least){least=full;column=j;}
  }
  const length=state.height*(.25+state.random()*.2),after=w.r.slice(),add=[];
  trimDrip(state,column,length,state.radius*.22,after);
  for(let k=0;k<after.length;k++)if(after[k]>w.r[k])add.push([k,after[k]-w.r[k]]);
  state.runs.push({column,length,add,at:0,shown:new Float32Array(add.length)});
}
function trimRunning(state,dt){
  const w=state.wax;if(!state.runs.length)return;
  w.liquid.fill(0);
  for(const run of state.runs){
    run.at=Math.min(1,run.at+dt/1.3);
    const front=w.middle+.04-(run.length+.12)*run.at;
    run.add.forEach(([k,more],n)=>{
      const y=Math.floor(k/w.columns)*w.step,seen=Math.max(run.shown[n],Math.min(1,Math.max(0,(y-front)/.05)));
      w.r[k]+=more*(seen-run.shown[n]);run.shown[n]=seen;
    });
    if(run.at<1)for(let i=0;i<w.rows;i++)for(let d=-5;d<=5;d++){
      const e=(i*w.step-front-.03)/.022,j=((Math.round(run.column)+d)%w.columns+w.columns)%w.columns,k=i*w.columns+j;
      if(Math.abs(e)<3)w.liquid[k]=Math.max(w.liquid[k],state.radius*.2*Math.exp(-e*e-d*d/5)*Math.min(1,(1-run.at)*6));
    }
  }
  state.runs=state.runs.filter(run=>run.at<1);
}
const trimOver=w=>{let sum=0;for(let i=0;i*w.step<=w.middle;i++)for(let j=0;j<w.columns;j++)sum+=Math.max(0,w.r[i*w.columns+j]-w.radius);return sum;};
function practiceTrim(kind,seed,{drips=5,saw=false}={}){
  const k=TRIM_CANDLES[kind];if(!k)throw new RangeError('Unsupported candle');
  const random=seededRandom(seed+'|trim'),wax=practiceWax(k.height,k.radius,k.rim*1.35,random,TRIM_ROWS,TRIM_COLUMNS);
  const state={kind,...k,wax,random,saw,soft:0,lit:false,burnt:0,over:0,runs:[],drips:0,chips:0,dents:0,rush:0,press:0,clogged:false,done:false,kerf:new Float32Array(TRIM_COLUMNS)};
  wax.wick=wax.middle+.055;
  const a=random()*6,b=random()*6;
  for(let j=0;j<TRIM_COLUMNS;j++){const t=j/TRIM_COLUMNS*Math.PI*2;wax.top[j]=wax.middle+k.rim*(1+.2*Math.sin(t+a)+.13*Math.sin(t*3+b));}
  for(let i=0;i<drips;i++)trimDrip(state,(i+random()*.6)/drips*TRIM_COLUMNS,k.height*(.22+random()*.6),k.radius*(.19+random()*.15));
  state.first=trimOver(wax);return state;
}
function practiceTrimLight(state,on){if(state.done||state.lit===on)return false;state.lit=on;state.over=state.drips=0;return true;}
// `front`: the column that faces the player.
function practiceTrimTick(state,seconds,front=0){
  const dt=Math.max(0,Math.min(.05,seconds)),events=[];
  if(state.done)return events;
  state.soft=Math.max(0,Math.min(1,state.soft+(state.lit?dt/6:-dt/22)));
  // Half a second in the red, and it drips; then again and again until it is blown out. That counts as one slip.
  if(state.lit&&state.soft>=TRIM_SOFT){
    state.over+=dt;
    if(state.over>.5+state.drips*1.1){if(!state.drips++)state.burnt++;trimRun(state,front);events.push('drip');}
  }
  trimRunning(state,dt);
  if(state.soft<.3)state.clogged=false;
  return events;
}
function trimGouge(state,column,y,deep){
  const w=state.wax;
  for(let i=0;i<w.rows;i++)for(let j=0;j<w.columns;j++){
    const d=roundWay(j-column,w.columns)/3,e=(i*w.step-y)/.035,k=i*w.columns+j;w.r[k]=Math.max(Math.min(w.r[k],w.radius*.7),w.r[k]-Math.exp(-d*d-e*e)*(Math.max(0,w.r[k]-w.radius)+deep));
  }
}
// One small movement of the blade. `column` and `y`: where it is on the wax; `front`: the column that faces the player;
// `move`: how far it went, `across`: how much of that to the side. Returns {taken, event, piece}.
function practiceTrimCut(state,{tool='knife',column,y,front=column,move,across=0,seconds}){
  const w=state.wax,out={taken:0,event:'',piece:null};
  if(state.done||state.lit||!(move>0)||!(seconds>0))return out;
  if(tool==='saw'){
    if(!state.saw||Math.abs(y-w.middle)>.13)return out;
    const sticky=state.soft>.45,rate=1.3*(sticky?.15:1),side=[];let work=0;
    for(let d=-11;d<=11;d++){
      const j=((Math.round(front)+d)%w.columns+w.columns)%w.columns;
      if(w.top[j]-w.middle<=.001)continue;
      const add=Math.min(1-state.kerf[j],Math.abs(across)*rate);state.kerf[j]+=add;work+=add;side.push(j);
    }
    out.taken=work*.002;
    if(work&&sticky&&!state.clogged){state.clogged=true;out.event='clog';}
    if(side.length&&side.every(j=>state.kerf[j]>=1)){
      out.piece={columns:side,tops:side.map(j=>w.top[j])};out.event='piece';for(const j of side)w.top[j]=w.middle;
    }
    return out;
  }
  const speed=move/seconds,warm=Math.max(0,Math.min(1,(state.soft-.12)/(TRIM_COLD-.12))),rate=.09+.86*warm;
  for(let i=Math.max(0,Math.floor((y-.045)/w.step));i<w.rows&&i*w.step<=Math.min(w.middle+w.step,y+.045);i++)for(let d=-5;d<=5;d++){
    const j=((Math.round(column)+d)%w.columns+w.columns)%w.columns,k=i*w.columns+j,extra=w.r[k]-w.radius;
    if(extra<=0)continue;
    const e=(i*w.step-y)/.045,take=Math.min(extra,move*rate*Math.max(0,1-e*e)*Math.max(.15,1-(d/5.5)**2));w.r[k]-=take;out.taken+=take;
  }
  if(y>w.middle-.05)for(let d=-5;d<=5;d++){
    const j=((Math.round(column)+d)%w.columns+w.columns)%w.columns,extra=w.top[j]-w.middle;
    if(extra<=0)continue;
    const take=Math.min(extra,move*rate*.95/state.tough*(1-(d/6)**2));w.top[j]-=take;out.taken+=take*2;
  }
  // The blade only does harm while it is really cutting.
  state.rush=out.taken>1e-5&&!warm&&speed>2.6?state.rush+seconds:Math.max(0,state.rush-seconds*1.5);
  state.press=out.taken>1e-5&&state.soft>TRIM_SOFT?state.press+seconds:Math.max(0,state.press-seconds);
  if(state.rush>.14){state.rush=0;state.chips++;trimGouge(state,column,Math.min(y,w.middle-.05),state.radius*.2);out.event='chip';}
  else if(state.press>.4){state.press=0;state.dents++;trimGouge(state,column,Math.min(y,w.middle-.05),state.radius*.12);out.event='dent';}
  return out;
}
// What is left to do: shares of the drips and of the rim, and the column where most of it is.
function practiceTrimLeft(state){
  const w=state.wax,sums=new Float32Array(w.columns);let drips=0,rim=0,high=0;
  for(let j=0;j<w.columns;j++){
    for(let i=0;i*w.step<=w.middle;i++){const e=Math.max(0,w.r[i*w.columns+j]-w.radius);drips+=e;sums[j]+=e;high=Math.max(high,e);}
    const r=Math.max(0,w.top[j]-w.middle);rim=Math.max(rim,r);sums[j]+=r;
  }
  let at=0,most=-1;
  for(let j=0;j<w.columns;j++){let s=0;for(let d=-6;d<=6;d++)s+=sums[(j+d+w.columns)%w.columns];if(s>most){most=s;at=j;}}
  return {drips:Math.min(1,drips/state.first),rim:rim/state.rim,at,clean:!state.runs.length&&drips<state.first*.05&&high<state.radius*.09&&rim<.014};
}
// The last crumbs go by themselves: `k` runs from 0 to 1.
function practiceTrimFinish(state,k=1){
  const w=state.wax;state.done=true;state.lit=false;state.runs=[];w.liquid.fill(0);
  for(let i=0;i<w.r.length;i++)if(w.r[i]>w.radius)w.r[i]-=(w.r[i]-w.radius)*k;
  for(let j=0;j<w.columns;j++)w.top[j]-=(w.top[j]-w.middle)*k;
}

// The candlesticks: outlines [radius, height] from the foot to the rim of the cup.
const BRASS_STICKS={
  plain:{name:'candlestick',line:[[.2,0],[.2,.03],[.17,.05],[.08,.085],[.045,.13],[.036,.2],[.036,.33],[.05,.36],[.036,.39],[.045,.43],[.12,.47],[.135,.5]]},
  knop:{name:'candlestick',line:[[.21,0],[.21,.03],[.185,.05],[.15,.06],[.07,.11],[.04,.17],[.038,.23],[.065,.26],[.092,.305],[.065,.35],[.038,.38],[.038,.46],[.055,.49],[.14,.53],[.155,.56]]},
  tall:{name:'candlestick',line:[[.21,0],[.21,.03],[.18,.06],[.09,.1],[.045,.15],[.07,.18],[.04,.21],[.035,.31],[.06,.34],[.09,.38],[.06,.42],[.035,.45],[.035,.54],[.06,.57],[.14,.61],[.155,.64]]},
  easter:{name:'stand',line:[[.25,0],[.25,.035],[.22,.06],[.12,.1],[.06,.16],[.085,.19],[.05,.23],[.045,.36],[.075,.4],[.115,.455],[.075,.51],[.045,.55],[.045,.68],[.075,.71],[.17,.76],[.185,.79]]}
};
const BRASS_ROWS=64,BRASS_COLUMNS=64;
// `t` is the tarnish and `g` the dirty film of polish on each small patch; brass shines where both are gone.
// Polish loosens the tarnish and leaves the film; a clean cloth takes the film off and gets black from it.
function practiceBrass(kind,seed,{soil=1}={}){
  const stick=BRASS_STICKS[kind];if(!stick)throw new RangeError('Unsupported candlestick');
  const random=seededRandom(seed+'|brass'),line=stick.line,lengths=[0];
  for(let i=1;i<line.length;i++)lengths.push(lengths[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]));
  const length=lengths[lengths.length-1],points=[];
  for(let n=0;n<BRASS_ROWS;n++){
    const at=n/(BRASS_ROWS-1)*length;let i=1;while(i<line.length-1&&lengths[i]<at)i++;
    const k=(at-lengths[i-1])/(lengths[i]-lengths[i-1]);points.push([line[i-1][0]+(line[i][0]-line[i-1][0])*k,line[i-1][1]+(line[i][1]-line[i-1][1])*k]);
  }
  const n=BRASS_ROWS*BRASS_COLUMNS,t=new Float32Array(n),g=new Float32Array(n),waves=Array.from({length:7},()=>[1+Math.floor(random()*5),2+random()*14,random()*6]);
  for(let i=0;i<BRASS_ROWS;i++)for(let j=0;j<BRASS_COLUMNS;j++){
    const v=i/BRASS_ROWS,u=j/BRASS_COLUMNS*Math.PI*2;let s=0;for(const [a,b,c] of waves)s+=Math.sin(u*a+v*b*2+c);
    t[i*BRASS_COLUMNS+j]=Math.max(.45,Math.min(1,.78+s*.07+random()*.08));
  }
  let all=0;for(const x of t)all+=x;
  return {kind,name:stick.name,points,length,t,g,rows:BRASS_ROWS,columns:BRASS_COLUMNS,soil,dirt:0,room:all*.42/soil,black:false,smear:0,smears:0,folds:0,done:false};
}
// One small movement of the cloth: `u` round the brass (0 to 1), `v` from foot to rim (0 to 1).
function practiceBrassRub(state,{tool,u,v,move}){
  const out={work:0,event:''};if(state.done||!(move>0))return out;
  const reach=.112*Math.max(1,state.points[0][0]*4.8),m=state.columns,row=v*(state.rows-1),col=u*m,step=state.length/(state.rows-1);
  for(let i=Math.max(0,Math.ceil(row-reach/step));i<=Math.min(state.rows-1,row+reach/step);i++){
    const dy=(i-row)*step/reach,turn=2*Math.PI*Math.max(.03,state.points[i][0])/m;
    // A cloth bends round a thin stem, but not to its back.
    const most=Math.min(m*.24,reach/turn);
    for(let d=-Math.floor(most);d<=most;d++){
      const near=1-dy*dy-(d/(most+.5))**2;if(near<=0)continue;
      const j=((Math.round(col)+d)%m+m)%m,k=i*m+j,w=Math.min(1,near*1.6);
      if(tool==='polish'){
        const take=Math.min(state.t[k],move*4.8*w);state.t[k]-=take;
        state.g[k]=Math.min(1,Math.max(state.g[k]+take*.85,Math.min(.4,state.g[k]+move*2*w)));out.work+=take;
      }else if(state.black)state.g[k]=Math.min(.6,Math.max(state.g[k],Math.min(.5,state.g[k]+move*.7*w)));
      else{const take=Math.min(state.g[k],move*6.5*w);state.g[k]-=take;state.dirt+=take/state.room;out.work+=take;}
    }
  }
  if(tool==='cloth'){
    if(state.black){const was=state.smear;state.smear+=move;if(was<=2&&state.smear>2){state.smears++;out.event='smear';}}
    else if(state.dirt>=1){state.dirt=1;state.black=true;state.smear=0;out.event='black';}
  }
  return out;
}
function practiceBrassTurnCloth(state){if(state.done||state.dirt<.02)return false;state.dirt=0;state.black=false;state.smear=0;state.folds++;return true;}
function practiceBrassLeft(state){
  const m=state.columns,sums=new Float32Array(m);let tarnish=0,film=0,spots=0;
  for(let k=0;k<state.t.length;k++){const a=state.t[k],b=state.g[k];tarnish+=a;film+=b;sums[k%m]+=a+b;if(Math.max(a,b)>.3)spots++;}
  let at=0,most=-1;
  for(let j=0;j<m;j++){let s=0;for(let d=-6;d<=6;d++)s+=sums[(j+d+m)%m];if(s>most){most=s;at=j;}}
  const n=state.t.length;tarnish/=n;film/=n;
  return {tarnish,film,at,shine:Math.max(0,1-(tarnish+film)/.8),clean:tarnish<.04&&film<.045&&spots<n*.04};
}
function practiceBrassFinish(state,k=1){state.done=true;for(let i=0;i<state.t.length;i++){state.t[i]*=1-k;state.g[i]*=1-k;}}
// Four points for each candle and each candlestick. The first small slip is free.
function practiceCareResult(candles,sticks){
  const total=(candles.length+sticks.length)*4,add=(list,key)=>list.reduce((sum,x)=>sum+x[key],0);
  const slips={chips:add(candles,'chips'),dents:add(candles,'dents'),drips:add(candles,'burnt'),smears:add(sticks,'smears')};
  const lost=Math.max(0,Object.values(slips).reduce((a,b)=>a+b,0)-1);
  return {correct:Math.max(0,total-lost),total,details:[],slips};
}
// MG29: Catechism class. Each child knows one part of a lesson that has an order of its own. They stand up one after
// the other and say it; the player taps the same children in the same order, with more of them in every round.
// `say`: how the parts are joined when the whole lesson is written out.
const PRACTICE_CLASS_LESSONS={
  cross:{title:'The Sign of the Cross',parts:['In the name of the Father,','and of the Son,','and of the Holy Spirit.','Amen.'],say:' ',ref:'CCC 2157'},
  marks:{title:'The four marks of the Church',parts:['One','Holy','Catholic','Apostolic'],ref:'CCC 811'},
  virtues:{title:'The four cardinal virtues',parts:['Prudence','Justice','Fortitude','Temperance'],ref:'CCC 1805'},
  joyful:{title:'The Joyful Mysteries',parts:['The Annunciation','The Visitation','The Nativity','The Presentation','The Finding in the Temple'],ref:'Compendium of the Catechism, Appendix A'},
  sorrowful:{title:'The Sorrowful Mysteries',parts:['The Agony in the Garden','The Scourging at the Pillar','The Crowning with Thorns','The Carrying of the Cross','The Crucifixion'],ref:'Compendium of the Catechism, Appendix A'},
  glorious:{title:'The Glorious Mysteries',parts:['The Resurrection','The Ascension','The Descent of the Holy Spirit','The Assumption','The Coronation of Mary'],ref:'Compendium of the Catechism, Appendix A'},
  luminous:{title:'The Luminous Mysteries',parts:['The Baptism of Jesus','The Wedding Feast of Cana','The Proclamation of the Kingdom','The Transfiguration','The Institution of the Eucharist'],ref:'Compendium of the Catechism, Appendix A'},
  sacraments:{title:'The seven sacraments',parts:['Baptism','Confirmation','The Eucharist','Penance','The Anointing of the Sick','Holy Orders','Matrimony'],ref:'CCC 1113'},
  gifts:{title:'The seven gifts of the Holy Spirit',parts:['Wisdom','Understanding','Counsel','Fortitude','Knowledge','Piety','Fear of the Lord'],ref:'CCC 1831'},
  gloryBe:{title:'The Glory Be',parts:['Glory be to the Father,','and to the Son,','and to the Holy Spirit,','as it was in the beginning,','is now, and ever shall be,','world without end. Amen.'],say:' ',ref:'Compendium of the Catechism, Appendix A'},
  hailMary:{title:'The Hail Mary',parts:['Hail Mary, full of grace,','the Lord is with thee.','Blessed art thou among women,','and blessed is the fruit of thy womb, Jesus.','Holy Mary, Mother of God,','pray for us sinners,','now and at the hour of our death.','Amen.'],say:' ',ref:'Compendium of the Catechism, Appendix A'},
  ourFather:{title:'The Our Father',parts:['Our Father, who art in heaven,','hallowed be thy name;','thy kingdom come,','thy will be done','on earth as it is in heaven.','Give us this day our daily bread,','and forgive us our trespasses,','as we forgive those who trespass against us;','and lead us not into temptation,','but deliver us from evil.'],say:' ',ref:'Compendium of the Catechism, Part Four'},
  commandments:{title:'The Ten Commandments',parts:['I am the Lord your God: you shall not have strange gods before me.','You shall not take the name of the Lord your God in vain.','Remember to keep holy the Lord\u2019s Day.','Honour your father and your mother.','You shall not kill.','You shall not commit adultery.','You shall not steal.','You shall not bear false witness against your neighbour.','You shall not covet your neighbour\u2019s wife.','You shall not covet your neighbour\u2019s goods.'],say:'number',ref:'CCC 2051'}
};
const PRACTICE_CLASS_NAMES=['Thandi','Luke','Grace','Sipho','Mia','Themba','Anna','Daniel','Zanele','Joseph'];
// How many children stand up in each round, by the number of parts.
const PRACTICE_CLASS_STEPS={4:[2,3,4],5:[2,3,4,5],6:[3,4,5,6],7:[3,5,6,7],8:[3,5,7,8],10:[4,6,8,10]};
// children[seat] is {name, part}; order lists the seats as they stand up. met: lessons that were finished before.
function practiceClass(seed,rules={},met=[]){
  const random=seededRandom('class|'+seed),ids=rules.lessons||['cross','marks','virtues'];
  const id=ids.find(x=>!met.includes(x))||ids[Math.floor(random()*ids.length)],lesson=PRACTICE_CLASS_LESSONS[id];
  if(!lesson)throw Error('Unsupported lesson: '+id);
  const n=lesson.parts.length,natural=lesson.parts.map((_,i)=>i),names=shuffled(PRACTICE_CLASS_NAMES,random);
  // Never from left to right, which would need no memory. The first two parts are always kept apart.
  let seats;do seats=shuffled(natural,random);while(Math.abs(seats.indexOf(0)-seats.indexOf(1))===1||seats.filter((p,i)=>p===i).length>n/3);
  let order=natural.map(part=>seats.indexOf(part));
  if(rules.mixed){
    order=[];
    while(order.length<n+1){const seat=Math.floor(random()*n);if(!order.slice(-2).includes(seat))order.push(seat);}
  }
  const steps=PRACTICE_CLASS_STEPS[n].map((k,i,all)=>rules.mixed&&i===all.length-1?n+1:k);
  return {id,children:seats.map((part,i)=>({name:names[i],part})),order,steps,round:0,at:0,slips:0,misses:0,points:0,event:'',done:false};
}
const practiceClassAsked=state=>state.order.slice(0,state.steps[state.round]);
const practiceClassPart=(state,seat)=>PRACTICE_CLASS_LESSONS[state.id].parts[state.children[seat].part];
// event: 'right', 'round' (the last child of this round), 'end' (of the whole lesson) or 'wrong'.
function practiceClassTap(state,seat){
  if(state.done)return state;
  const asked=practiceClassAsked(state);
  // The player keeps the place and tries another child. `misses` counts the wrong children for this one place.
  if(asked[state.at]!==seat)return {...state,slips:state.slips+1,misses:state.misses+1,event:'wrong'};
  if(state.at+1<asked.length)return {...state,at:state.at+1,misses:0,event:'right'};
  const next={...state,at:0,slips:0,misses:0,round:state.round+1,points:state.points+Math.max(0,2-state.slips),event:'round'};
  return next.round<state.steps.length?next:{...next,event:'end',done:true};
}
// The class shows it once more, only because the player asks. Like a mistake, it costs a point.
const practiceClassAgain=state=>({...state,at:0,slips:state.slips+1,misses:0,event:'again'});
// Every round is a fifth quicker than the one before. `pace` is that of the level.
const practiceClassSpeed=(state,pace=1)=>pace*Math.pow(1.2,Math.min(state.round,state.steps.length-1));
// How long one child has: words that are new, or shown again, need time to be read.
const practiceClassSeconds=(text,speed,fresh)=>Math.max(fresh?.4+text.length*.01:.35,(fresh?.95+text.length*.03:.8+text.length*.012)/speed);
const practiceClassResult=state=>({correct:state.points,total:state.steps.length*2});
function practiceClassText(id){
  const {parts,say}=PRACTICE_CLASS_LESSONS[id];
  return say==='number'?parts.map((p,i)=>(i+1)+'. '+p).join(' '):say?parts.join(say):parts.map((p,i)=>i?p.replace(/^The /,'the '):p).join(', ')+'.';
}
// MG30: Handling the thurible. Which hand holds which part, and in what order. Lengths are in metres; the lid and the
// sliding ring go from 0 (down) to 1 (up). `ref` is given only where a document says it; the rest is common practice.
const THURIBLE_GRIP='Ceremonial of Bishops, footnote 75',THURIBLE_CUSTOM='Judgement call (common custom)';
const PRACTICE_THURIBLE={chain:.7,lidTop:.15,lift:.17,ring:.56,near:[.045,.16],swing:[.3,.85],open:.8,fast:4.5,spoon:1.7,swings:3};
const PRACTICE_THURIBLE_PARTS={
  disc:{name:'Disc',text:'The disc at the top. All the chains meet here, and the left hand holds them just under it.'},
  pull:{name:'Middle chain',text:'The chain in the middle, with a small ring on top. It raises the lid.'},
  slide:{name:'Sliding ring',text:'It goes over all the chains. Down, it keeps the lid shut. Up, it sets the lid free.'},
  chains:{name:'Three chains',text:'They carry the bowl. The right hand holds them above the lid.'},
  lid:{name:'Lid: hot!',hot:true},
  bowl:{name:'Bowl: hot!',hot:true}
};
// move: the hand takes the part and then brings it up or down. cue: what the player who knows the order is told instead.
const PRACTICE_THURIBLE_STEPS=[
  {id:'top',hand:'left',part:'disc',ask:'Take the thurible off its stand.',hint:'Left hand: at the top, just under the disc.',cue:'The Priest is coming with the incense.',
    why:'The left hand holds the top of the chains, just under the disc.',ref:THURIBLE_GRIP},
  {id:'low',hand:'right',part:'chains',ask:'Now the other hand.',hint:'Right hand: on the chains, above the lid.',cue:'The Priest is coming with the incense.',
    why:'The right hand holds the chains lower down, above the hot lid.',ref:THURIBLE_GRIP},
  {id:'free',hand:'right',part:'slide',move:1,ask:'Slide the ring up the chains.',hint:'As long as it is down, the lid stays shut.',cue:'The Priest is coming with the incense.',
    why:'First the sliding ring goes up. Then the lid can open.',ref:THURIBLE_CUSTOM},
  {id:'open',hand:'right',part:'pull',move:1,ask:'Pull up the middle chain.',hint:'Take it by its small ring. It raises the lid.',cue:'The Priest is coming with the incense.',
    why:'The middle chain raises the lid. Nobody touches the lid itself.',ref:THURIBLE_CUSTOM},
  {id:'under',hand:'right',part:'chains',ask:'Right hand back on the three chains.',hint:'Above the open lid. The left hand now keeps the lid open.',cue:'The Priest is coming with the incense.',
    why:'The left hand keeps the lid open. The right hand steadies the chains above it.',ref:THURIBLE_CUSTOM},
  {id:'height',hand:'right',part:'chains',move:1,ask:'Hold it up for the Priest.',hint:'So high that his forearm is level.',cue:'The Priest is ready.',
    why:'Hold the bowl so high that the Priest neither bends down nor reaches up.',ref:THURIBLE_CUSTOM},
  {id:'close',hand:'right',part:'pull',move:-1,ask:'Let the lid down gently.',hint:'With the small ring of the middle chain.',cue:'He has blessed the incense.',
    why:'Let the lid down gently with the middle chain, so that it does not bang.',ref:THURIBLE_CUSTOM},
  {id:'lock',hand:'right',part:'slide',move:-1,ask:'Slide the ring down again.',hint:'Now the lid cannot open during the swing.',cue:'He has blessed the incense.',
    why:'The sliding ring goes down again, so that the lid stays shut.',ref:THURIBLE_CUSTOM},
  {id:'near',hand:'right',part:'chains',ask:'Make ready to swing.',hint:'Right hand on the chains, a hand above the lid.',cue:'Make ready to swing.',
    why:'To swing it, the right hand holds the chains near the lid, but not on it.',ref:THURIBLE_GRIP},
  {id:'fingers',ask:'How do your fingers hold the chains?',hint:'Look at the hand.',cue:'How do your fingers hold the chains?',
    why:'All the chains go between the first and the middle finger, and the hand closes round them.',ref:'Peter J. Elliott, Ceremonies of the Modern Roman Rite 216'},
  {id:'swing',ask:'Swing it gently, three times.',hint:'Pull it to the right and let go. The left hand rests on your breast.',cue:'Swing it gently, three times.',
    why:'Swing gently and evenly. Only the arm moves, not the head or the body.',ref:THURIBLE_GRIP}
];
const PRACTICE_THURIBLE_FINGERS=[
  {id:'between',text:'All chains between two fingers',right:true,why:'Yes. So it hangs safely, and the hand can guide it.'},
  {id:'middle',text:'Only the middle chain',why:'That chain only pulls at the lid. The three others carry the bowl.'},
  {id:'tips',text:'With the fingertips',why:'The chains slip through. Close your hand round them.'}
];
// Each step is worth two points. `slips` counts what went wrong in each of them.
function practiceThurible(rules={}){
  return {at:0,ahead:false,slips:PRACTICE_THURIBLE_STEPS.map(()=>0),hot:0,spoons:rules.spoons||2,room:rules.room||.065,tall:rules.tall||1,tire:rules.tire||0,
    given:0,spoon:0,swings:0,event:'',text:'',done:false};
}
const practiceThuribleStep=state=>PRACTICE_THURIBLE_STEPS[state.at]||null;
function practiceThuribleSlip(state,text,event='wrong'){
  return {...state,slips:state.slips.map((n,i)=>i===state.at?n+1:n),hot:state.hot+(event==='hot'?1:0),event,text};
}
function practiceThuribleNext(state){
  // The two hands may take hold in either order.
  const at=state.at+(state.at===0&&state.ahead?2:1);
  return {...state,at,ahead:false,event:'step',text:'',done:at>=PRACTICE_THURIBLE_STEPS.length};
}
// A hand touches a part. 'step': right, and nothing more to do. 'hold': right, now move it. 'ahead': the right hand came first.
function practiceThuribleTouch(state,hand,part){
  const step=practiceThuribleStep(state);if(!step||!step.hand)return state;
  if(PRACTICE_THURIBLE_PARTS[part].hot)return practiceThuribleSlip(state,part==='lid'?'Hot! Never touch the lid. The middle chain raises it.':'Hot! Never touch the bowl. Hold only the chains.','hot');
  if(state.at===0&&hand==='right'&&part==='chains')return {...state,ahead:true,event:'ahead',text:''};
  if(hand===step.hand&&part===step.part)return step.move?{...state,event:'hold',text:''}:practiceThuribleNext(state);
  if(hand==='left')return practiceThuribleSlip(state,'The left hand goes to the top, just under the disc.');
  if(part==='disc')return practiceThuribleSlip(state,state.at<2?'The left hand holds the top. The right hand goes lower down.':'The left hand is there already.');
  return practiceThuribleSlip(state,{
    top:'Not yet. First hold it safely with both hands.',low:'Not yet. First hold it safely with both hands.',
    free:part==='pull'?'The sliding ring is still down, so the lid cannot open.':'You hold the chains already. Something still keeps the lid shut.',
    open:part==='slide'?'The ring is up already. Now the lid itself.':'The lid is still shut. What raises it?',
    under:'Leave that now. The right hand steadies the three chains.',height:'Leave that now. Hold the three chains.',
    close:part==='slide'?'The lid is still open. Let it down first.':'The lid is still open.',
    lock:part==='pull'?'The lid is down already. What keeps it shut?':'Not yet. What keeps the lid shut?',
    near:part==='slide'?'Leave the ring there. It keeps the lid shut.':'Leave that one. It would open the lid.'}[step.id]);
}
// The part in the hand has come to `k` (0 down, 1 up); `speed` is how fast the lid came down, in lids a second.
function practiceThuribleMove(state,k,speed=0){
  const step=practiceThuribleStep(state);
  if(!step?.move||step.id==='height'||(step.move>0?k<(step.id==='open'?PRACTICE_THURIBLE.open:.92):k>.03))return state;
  const bang=step.id==='close'&&speed>PRACTICE_THURIBLE.fast;
  const next=practiceThuribleNext(bang?practiceThuribleSlip(state,''):state);
  return bang?{...next,event:'bang',text:'Bang! Let it down more gently next time.'}:next;
}
// The height of the rim of the bowl at which the Priest's forearm is level.
const practiceThuribleHeight=state=>1.06*state.tall;
// The Priest puts in the incense, as long as the bowl is at the right height. spoon: 0 to 1, one spoonful.
function practiceThuribleHold(state,height,seconds){
  if(practiceThuribleStep(state)?.id!=='height')return state;
  const off=height-practiceThuribleHeight(state);
  if(Math.abs(off)>state.room){
    const side=off<0?'low':'high';
    // Only incense that was already on its way is spilled.
    return state.spoon>.3&&state.spoon<.62?{...practiceThuribleSlip(state,off<0?'Too low! Some incense fell beside it.':'Too high! Some incense fell beside it.','spilled'),spoon:0,side}:{...state,spoon:state.spoon>=.62?state.spoon:0,event:'',side};
  }
  const spoon=state.spoon+seconds/PRACTICE_THURIBLE.spoon,given=spoon>=1?state.given+1:state.given;
  const next={...state,spoon:spoon>=1?0:spoon,given,side:'',event:state.spoon<.62&&spoon>=.62?'incense':''};
  return given>=state.spoons?practiceThuribleNext(next):next;
}
// Where the right hand took the chains, measured up from the top of the lid.
function practiceThuribleNear(state,gap){
  const [low,high]=PRACTICE_THURIBLE.near;
  if(gap<low)return practiceThuribleSlip(state,'Too near the hot lid. Go a little higher.');
  if(gap>high)return practiceThuribleSlip(state,'Too far up: the bowl would swing about. Go lower, nearer to the lid.');
  return practiceThuribleNext(state);
}
function practiceThuribleFingers(state,id){
  const f=PRACTICE_THURIBLE_FINGERS.find(x=>x.id===id);
  return f.right?practiceThuribleNext(state):practiceThuribleSlip(state,f.why);
}
// One swing, by how far out the bowl went, in radians.
function practiceThuribleSwing(state,angle){
  const [low,high]=PRACTICE_THURIBLE.swing;
  if(practiceThuribleStep(state)?.id!=='swing')return state;
  if(angle<low)return {...state,event:'small',text:'A little further out.'};
  if(angle>high)return practiceThuribleSlip(state,'Too far! Hot coals could fall out.','wild');
  const swings=state.swings+1;
  return swings>=PRACTICE_THURIBLE.swings?{...practiceThuribleNext(state),swings}:{...state,swings,event:'swing',text:''};
}
function practiceThuribleResult(state){
  const points=state.slips.map(n=>Math.max(0,2-n));
  return {correct:points.reduce((a,b)=>a+b,0),total:points.length*2,
    details:PRACTICE_THURIBLE_STEPS.map((s,i)=>({correct:!state.slips[i],text:s.why,ref:s.ref})).filter(d=>!d.correct)};
}
// MG28: washing, ironing and folding the altar linens.
// What the Church says and what is only custom are kept apart: `ref` names the document, and `custom` marks what a parish
// may do in another way. Sizes are those of real linens, two units to the metre.
//   rinse  whether it is rinsed by hand first; `up` the side that is up when the folding begins (null: either)
//   folds  the edges that may be folded next, step by step; each edge goes over once
//   half   the last fold meets the other end instead of going two thirds of the way
const LINEN_CARE='USCCB, The Care and Cleansing of Altar Linens',LINEN_WASH='Redemptionis Sacramentum 120';
const PRACTICE_LINENS={
  corporal:{name:'corporal',w:.9,h:.9,cross:'front',rinse:true,up:true,folds:[['bottom'],['top'],['left','right'],['left','right']],
    use:'It lay under the Host and the chalice.',sort:'The corporal lay under the Body and Blood of Christ. If you see a crumb of a host on it, tell the Priest first.',
    iron:'Flat and smooth, so that no crumb can hide in it.',side:'The cross side must be up. It lay under the Host, so it is folded to the inside.',
    order:'First the edge near you, then the far edge, then the two sides. Then it opens on the altar like a book.',
    folded:'Nine squares, with the cross side inside. So the folds hold any small crumbs of the Host.',ref:LINEN_CARE},
  purificator:{name:'purificator',w:.86,h:.6,cross:'middle',rinse:true,up:false,folds:[['bottom','top'],['bottom','top'],['left','right'],['left','right']],turn:true,
    use:'It wiped the chalice.',sort:'The purificator wiped the chalice, so it is wet with the Precious Blood.',
    iron:'No starch here: it has to soak up well.',side:'The cross side must be down, so that the cross is on the outside at the end.',
    order:'First the two long edges, so that you have a long strip. Then the two ends.',
    folded:'In three, and in three again, with the cross on top.',ref:LINEN_CARE},
  towel:{name:'finger towel',w:.7,h:.5,cross:'',rinse:false,up:null,folds:[['bottom','top'],['bottom','top'],['left','right']],half:true,
    use:'The Priest dried his hands on it.',sort:'The finger towel only dried the Priest\u2019s hands. It goes straight to the wash.',
    iron:'It has no cross. So you can tell it from the purificator.',side:'',
    order:'First the two long edges, so that you have a long strip. Then one end over to the other.',
    folded:'In three, and then in half. So it does not look like a purificator.',ref:''},
  pall:{name:'cover of the pall',w:.42,h:.42,cross:'large',rinse:true,up:null,folds:[],
    use:'It covered the chalice.',sort:'The pall covered the chalice. Take the linen cover off its stiff board first.',
    iron:'Only the linen cover, without the board.',
    store:{ask:'The cover is smooth. What now?',right:'board',options:[['board','Slip it back on its board'],['fold','Fold it in three']],why:'The cover of the pall stays flat. It goes back on its stiff board.'},ref:LINEN_CARE},
  altar:{name:'altar cloth',w:1.7,h:.62,cross:'five',rinse:false,up:null,folds:[],
    use:'It lay on the altar, and nothing was spilled on it.',sort:'An altar cloth goes straight to the wash, unless the Precious Blood was spilled on it.',
    spilled:'The Precious Blood was spilled on this altar cloth, so it is rinsed by hand first.',
    iron:'Only a part of it fits on the table.',
    store:{ask:'How do you keep it without creases?',right:'roll',options:[['roll','Roll it on a tube'],['fold','Fold it up small']],why:'On a tube it gets no creases. Many sacristies do this; others hang it up.'},ref:LINEN_CARE}
};
const PRACTICE_LINEN_POUR={
  sacrarium:{name:'Sacrarium',right:true,why:'Yes. The sacrarium drains straight into the earth.'},
  garden:{name:'Earth in the garden',right:true,why:'Yes. Without a sacrarium, pour it on the earth where nobody walks.'},
  sink:{name:'Ordinary sink',why:'Not there. That water goes into the sewer.'},
  drain:{name:'Drain in the yard',why:'Not there. That drain goes into the sewer.'}
};
const linenRinse=(kind,spilled)=>kind==='altar'?!!spilled:PRACTICE_LINENS[kind].rinse;

// ---------- the cloth and its folds ----------
// The cloth lies round the middle of the table: x to the right, y away from the player. Every fold takes all that lies
// beyond a line and rolls it over the rest, first in a wide loop and in the end flat. `off` is how far the edge has gone.
const LINEN_GAP=.0024,LINEN_FLAT=LINEN_GAP*Math.PI/2;
function practiceLinen(kind){
  const l=PRACTICE_LINENS[kind];if(!l)throw new RangeError('Unsupported linen');
  return {kind,w:l.w,h:l.h,up:false,folds:[],used:[],box:{left:-l.w/2,right:l.w/2,bottom:-l.h/2,top:l.h/2},high:0};
}
const practiceLinenNext=s=>(PRACTICE_LINENS[s.kind].folds[s.used.length]||[]).filter(side=>!s.used.includes(side));
const practiceLinenSideOk=s=>PRACTICE_LINENS[s.kind].up===null||PRACTICE_LINENS[s.kind].up===s.up;
// How far an edge has to go: two thirds of the cloth, or the whole way for a fold in half.
function practiceLinenWay(s,side){
  const l=PRACTICE_LINENS[s.kind],flat=side==='left'||side==='right';
  return l.half&&flat?s.box.right-s.box.left:(flat?s.w:s.h)*2/3;
}
function practiceLinenFold(s,side,off,loft=0){
  const flat=side==='left'||side==='right',sign=side==='right'||side==='top'?1:-1;
  const bend=Math.max(LINEN_FLAT,Math.min(loft,off*.8)),beyond=(Math.max(0,off)+bend)/2;
  return {side,axis:flat?0:1,sign,at:s.box[side]-sign*beyond,bend,high:s.high};
}
function practiceLinenAdd(s,side){
  const f=practiceLinenFold(s,side,practiceLinenWay(s,side));
  s.folds.push(f);s.used.push(side);s.box[side]=f.at;s.high=s.high*2+LINEN_GAP;return f;
}
// 'ok', 'short' or 'far', for an edge that is let go; `strict` makes the target smaller.
function practiceLinenPlace(s,side,off,strict=false){
  const way=practiceLinenWay(s,side),room=(side==='left'||side==='right'?s.w:s.h)*(strict?.07:.13);
  return Math.abs(off-way)<=room?'ok':off<way?'short':'far';
}
// Where a point of the flat cloth is after the folds: [x, y, height].
function practiceLinenPoint(folds,x,y,z=0){
  const p=[x,y];
  for(const f of folds){
    const d=f.sign*(p[f.axis]-f.at);if(d<=0)continue;
    const a=Math.min(d,f.bend)/f.bend*Math.PI,r=f.bend/Math.PI,rel=z-f.high,sin=d>=f.bend?0:Math.sin(a),cos=d>=f.bend?-1:Math.cos(a);
    p[f.axis]=f.at+f.sign*(r*sin-Math.max(0,d-f.bend)-rel*sin);z=f.high+r*(1-cos)+rel*cos;
  }
  return [p[0],p[1],z];
}
// The altar cloth on its tube: `k` from 0 to 1 is how much of it is rolled up, from the right.
const LINEN_TUBE=.075;
function practiceLinenRoll(s,k,x,y){
  const from=s.w/2-k*s.w,d=x-from;if(d<=0)return [x,y,0];
  const r=LINEN_TUBE+(s.w-d)*.006,a=d/LINEN_TUBE;return [from+r*Math.sin(a),y,LINEN_TUBE-r*Math.cos(a)+s.w*.006];
}

// ---------- the iron and the soap ----------
function practiceIron(kind,seed){
  const l=PRACTICE_LINENS[kind],random=seededRandom(seed+'|iron|'+kind),columns=24,rows=Math.max(10,Math.round(24*l.h/l.w));
  return {w:l.w,h:l.h,columns,rows,r:Float32Array.from({length:columns*rows},()=>.75+random()*.25),still:0,warned:false,scorch:[],done:false};
}
// One small movement of the hot iron, or none. Resting on one spot first warns and then leaves a brown mark.
function practiceIronStroke(s,{x,y,move,seconds}){
  const out={taken:0,event:''};if(s.done)return out;
  const on=Math.abs(x)<s.w/2+.02&&Math.abs(y)<s.h/2+.02;
  if(!on||move>seconds*.05){s.still=0;s.warned=false;}else s.still+=seconds;
  if(s.still>1&&!s.warned){s.warned=true;out.event='warn';}
  if(s.still>2.4){s.still=0;s.warned=false;s.scorch.push([x,y]);out.event='scorch';}
  if(!(move>0))return out;
  for(let i=0;i<s.rows;i++)for(let j=0;j<s.columns;j++){
    const dx=((j+.5)/s.columns-.5)*s.w-x,dy=((i+.5)/s.rows-.5)*s.h-y,near=1-(dx/.1)**2-(dy/.125)**2;
    if(near<=0)continue;
    const k=i*s.columns+j,take=Math.min(s.r[k],move*13*Math.min(1,near*2));s.r[k]-=take;out.taken+=take;
  }
  return out;
}
function practiceIronLeft(s){let sum=0,spots=0;for(const v of s.r){sum+=v;if(v>.3)spots++;}const n=s.r.length;return {smooth:1-Math.min(1,sum/n/.875),clean:sum/n<.06&&spots<n*.03};}
function practiceStains(kind,seed){
  const l=PRACTICE_LINENS[kind],random=seededRandom(seed+'|stain|'+kind),n=kind==='altar'?3:4;
  return Array.from({length:n},(_,i)=>({x:((i+.5)/n-.5)*l.w*.72+(random()-.5)*.05,y:(random()-.5)*l.h*.55,r:.045+random()*.03,left:1,lipstick:kind==='purificator'&&i===n-1}));
}
function practiceStainRub(stains,x,y,move){
  let taken=0;
  for(const s of stains){const near=1-Math.hypot(s.x-x,s.y-y)/(s.r+.09);if(near<=0)continue;const take=Math.min(s.left,move*2.6*Math.min(1,near*2));s.left-=take;taken+=take;}
  return taken;
}
function practiceStars(correct,total){
  const percent=total>0?correct/total*100:0;
  return percent>=THREE_STAR_PERCENT?3:percent>=TWO_STAR_PERCENT?2:1;
}
function normalisePracticeRecords(raw){
  const result={_v:1,games:{}};
  if(!raw||raw._v!==1||!raw.games)return result;
  for(const [id] of PRACTICE_GAMES){
    const entry=raw.games[id];
    if(!entry||!Number.isSafeInteger(entry.completed)||entry.completed<1||
      !Number.isInteger(entry.stars)||entry.stars<1||entry.stars>3)continue;
    result.games[id]={completed:entry.completed,stars:entry.stars};
  }
  return result;
}
function recordPractice(raw,id,stars){
  if(!PRACTICE_GAMES.some(game=>game[0]===id)||!Number.isInteger(stars)||stars<1||stars>3)
    throw new RangeError('Invalid practice result');
  const result=normalisePracticeRecords(raw),previous=result.games[id];
  result.games[id]={completed:Math.min(Number.MAX_SAFE_INTEGER,(previous?.completed||0)+1),
    stars:Math.max(previous?.stars||0,stars)};
  return result;
}

// ---------- MG24: Parish charades ----------
// A party game for one phone held on the forehead: the others explain or act the word, the holder guesses. Every
// card is a word and a short line that helps whoever explains it (the hint). Only everyday things and Bible stories
// are acted, never the sacraments, the consecration or the Passion.
const PRACTICE_PARTY_PACKS=[
  {id:'church',name:'In the church',icon:'church',colour:'#1d5a45',about:'Objects and places',cards:[
    ['Altar','The table where Mass is offered'],['Ambo','The readings are proclaimed here'],
    ['Tabernacle','The Blessed Sacrament is kept in it'],['Sanctuary lamp','Its light shows that Christ is present'],
    ['Chalice','It holds the wine that becomes the Blood of Christ'],['Paten','The plate for the large host'],
    ['Ciborium','A vessel with a lid, for the people\u2019s hosts'],['Cruets','Two small jugs, water and wine'],
    ['Corporal','A square cloth laid on the altar'],['Purificator','The small cloth that dries the chalice'],
    ['Pall','A stiff square that covers the chalice'],['Thurible','It swings and smokes'],
    ['Incense','Grains that make fragrant smoke'],['Holy water','You bless yourself with it at the door'],
    ['Baptismal font','Where babies become children of God'],['Easter Candle','Tall, lit from the new fire each year'],
    ['Crucifix','A cross with the figure of Jesus'],['Monstrance','It shows the Host for adoration'],
    ['Roman Missal','The big book of the prayers of Mass'],['Lectionary','The book of the readings'],
    ['Collection basket','It goes from bench to bench'],['Altar bell','A server rings it'],
    ['Bell tower','You hear it all over town'],['Pew','You sit on it, with everybody else'],
    ['Kneeler','Soft for the knees, loud when it drops'],['Confessional','Where you tell your sins to a priest'],
    ['Sacristy','The room where the Priest vests'],['Stained-glass window','Bible stories in coloured light'],
    ['Stations of the Cross','Fourteen pictures along the walls'],['Organ','Music with pipes and pedals'],
    ['Hymn book','Number 214, all the verses'],['Rosary beads','Five decades on a string'],
    ['Alb','The long white robe'],['Stole','A long band round the Priest\u2019s neck'],
    ['Chasuble','The outer vestment, in the colour of the day'],['Mitre','The Bishop\u2019s tall hat']]},
  {id:'people',name:'Who is it?',icon:'person',colour:'#234f8f',about:'People who serve the Church',cards:[
    ['Pope','The Bishop of Rome'],['Bishop','He leads a diocese'],['Cardinal','He may help to choose a pope'],
    ['Priest','He celebrates Mass'],['Deacon','He proclaims the Gospel at Mass'],
    ['Altar server','Carries the cross, the candles and the book'],['Thurifer','The server with the incense'],
    ['Reader','Proclaims the first reading'],['Sacristan','Gets everything ready before Mass'],
    ['Organist','Plays with hands and feet'],['Choir','They sing together'],['Usher','Welcomes you and shows you a seat'],
    ['Master of ceremonies','Keeps a big celebration in order'],['Catechist','Teaches the faith'],
    ['Godparent','Stands beside you at your Baptism'],['Nun','A sister who lives in a convent'],
    ['Monk','He lives and prays in a monastery'],['Hermit','Lives alone to pray'],
    ['Missionary','Takes the Gospel to far places'],['Seminarian','He is studying to be a priest'],
    ['Parish secretary','Answers the phone and knows everybody'],['Bride','Often dressed in white'],
    ['Baby at a baptism','May cry when the water comes'],['Pilgrim','On a long journey to a holy place'],
    ['Bell-ringer','Pulls the rope'],['Flower arranger','Makes the church beautiful'],
    ['Swiss Guard','A soldier at the Vatican in a striped uniform'],['Apostle','One of twelve sent by Jesus'],
    ['Prophet','Speaks in God\u2019s name'],['Martyr','Died for the faith'],['Guardian angel','Watches over you'],
    ['Hospital chaplain','Visits the sick']]},
  {id:'mass',name:'At Mass',icon:'book',colour:'#7b2334',about:'Prayers and moments',cards:[
    ['Entrance procession','They walk up the aisle while we sing'],['Sign of the Cross','Forehead, chest, left shoulder, right'],
    ['I confess','\u201CThrough my fault\u201D'],['Lord, have mercy','Kyrie, eleison'],
    ['Gloria','The angels\u2019 song, left out in Lent'],['Collect','The prayer after \u201CLet us pray\u201D, before the readings'],
    ['First reading','Most often from the Old Testament'],['Psalm','We sing or say the response'],
    ['Alleluia','Not sung in Lent'],['Gospel','We stand up to hear it'],['Homily','The Priest explains the readings'],
    ['Creed','\u201CI believe in one God\u201D'],['Prayer of the Faithful','After the Creed, we ask God for what the world needs'],
    ['Collection','Out come the coins and the notes'],['Presentation of the Gifts','People bring up the bread and wine'],
    ['Washing of hands','A server pours the water'],['Holy, Holy, Holy','\u201CHeaven and earth are full of your glory\u201D'],
    ['Eucharistic Prayer','The heart of Mass, at the altar'],['Mystery of faith','\u201CWe proclaim your Death, O Lord\u201D'],
    ['Our Father','The prayer Jesus taught us'],['Sign of peace','We turn to the people near us'],
    ['Lamb of God','Sung while the Host is broken'],['Holy Communion','We come up in a line to receive'],
    ['Silence','Nobody says a word'],['Blessing','Just before we go'],['Dismissal','\u201CGo in peace\u201D'],
    ['Announcements','Tea after Mass, and whose car is blocking the gate'],['Amen','It means: so be it'],
    ['Genuflection','Down on the right knee'],['Incensing the altar','Smoke all the way round']]},
  {id:'saints',name:'Saints',icon:'star',colour:'#8a5a12',about:'Friends of God',cards:[
    ['St Peter','Fisherman, first pope, holds the keys'],['St Paul','Fell to the ground on the way to Damascus'],
    ['St Joseph','A carpenter, husband of Mary'],['St Mary Magdalene','First to see the risen Jesus, in the garden'],
    ['St Francis of Assisi','Preached to the birds'],['St Clare','A friend of Francis, she founded the Poor Clares'],
    ['St Anthony of Padua','Ask him when you lose your keys'],['St Patrick','Ireland, and a shamrock'],
    ['St George','The one with the dragon'],['St Nicholas','A bishop, and the first Father Christmas'],
    ['St Joan of Arc','A French girl in armour'],['St Christopher','Carried a child over a river'],
    ['St Cecilia','Patron of musicians'],['St Lucy','Pray to her for your eyes'],
    ['St Stephen','The first martyr; his day is 26 December'],['St Lawrence','Roasted on a gridiron, and he joked about it'],
    ['St Augustine','A bishop in Africa who wrote his Confessions'],['St Monica','Prayed for years for her son Augustine'],
    ['St Benedict','Wrote the Rule for monks'],['St Martin of Tours','Cut his cloak in half for a beggar'],
    ['St Bernadette','Saw Our Lady at Lourdes'],['St Th\u00E9r\u00E8se of Lisieux','The Little Flower'],
    ['St Martin de Porres','From Peru, often shown with a broom'],['St Josephine Bakhita','A slave from Sudan who became a sister'],
    ['St Charles Lwanga','A martyr of Uganda'],['Blessed Benedict Daswa','A school principal from Limpopo, killed for his faith'],
    ['St John Paul II','The pope from Poland'],['St Teresa of Calcutta','Cared for the dying, in a white and blue sari'],
    ['St Maximilian Kolbe','Gave his life for another man in Auschwitz'],['St Carlo Acutis','A teenager who was good with computers'],
    ['St Ignatius of Loyola','A soldier who founded the Jesuits'],['St Veronica','Wiped the face of Jesus with a cloth'],
    ['St Valentine','His day is 14 February'],['St Thomas Aquinas','A great teacher, nicknamed the Dumb Ox']]},
  {id:'bible',name:'Bible people',icon:'gospels',colour:'#5a3a78',about:'From Adam to Zacchaeus',cards:[
    ['Adam and Eve','A garden, a snake and some fruit'],['Noah','Animals, two by two'],['Abraham','As many children as the stars'],
    ['Joseph and his brothers','A fine coat, and a lot of jealousy'],['Moses','He led the people through the sea'],
    ['Pharaoh','He would not let the people go'],['Samson','Do not cut his hair'],['Ruth','She would not leave her mother-in-law'],
    ['Samuel','A boy who heard God call in the night'],['King David','A shepherd who played the harp'],
    ['Goliath','Very tall, beaten by a small stone'],['King Solomon','So wise, and he built the Temple'],
    ['Elijah','Went up in a chariot of fire'],['Daniel','A night with the lions'],['Jonah','Three days inside a fish'],
    ['Queen Esther','She went to the king, and saved her people'],['Job','He lost everything but kept his faith'],
    ['Angel Gabriel','Brought the news to Mary'],['Elizabeth','Cousin of Mary, mother of John'],
    ['Shepherds of Bethlehem','They heard the angels at night'],['Wise Men','They followed a star'],
    ['King Herod','He was afraid of a baby in Bethlehem'],['John the Baptist','Ate locusts, baptised in the river'],
    ['Zacchaeus','Short, so he climbed a tree'],['Martha','Busy in the kitchen'],['Lazarus','He came out of the tomb'],
    ['Good Samaritan','He stopped to help the wounded man'],['Prodigal son','He spent it all, then came home'],
    ['Doubting Thomas','He had to see to believe'],['Pontius Pilate','He washed his hands'],
    ['Simon of Cyrene','He helped to carry the cross'],['Nicodemus','He came to Jesus by night']]},
  {id:'feasts',name:'Feasts and seasons',icon:'calendar',colour:'#a03c2c',about:'Round the Church\u2019s year',cards:[
    ['Advent','Four candles on a wreath'],['Christmas','Jesus is born'],['Midnight Mass','Church in the dark, on 24 December'],
    ['Nativity scene','A stable with small figures'],['Epiphany','The Wise Men arrive with gifts'],
    ['Baptism of the Lord','In the river Jordan'],['Candlemas','Blessed candles, on 2 February'],
    ['Ash Wednesday','You go home with a mark on your forehead'],['Lent','Forty days to prepare'],
    ['Fasting','Eating less, for God'],['Palm Sunday','We wave branches'],['Holy Thursday','The washing of feet'],
    ['Good Friday','No Mass: we listen, kiss the Cross and receive Communion'],['Easter Vigil','A fire outside, in the night'],
    ['Easter','Christ is risen'],['Easter egg','Chocolate, and hidden in the garden'],
    ['Divine Mercy Sunday','A week after Easter'],['Ascension','Jesus goes up to heaven'],
    ['Pentecost','Wind and tongues of fire'],['Trinity Sunday','Father, Son and Holy Spirit'],
    ['Corpus Christi','The Blessed Sacrament goes out in procession'],['Assumption','Mary is taken up to heaven'],
    ['All Saints','Every saint on one day'],['All Souls','We pray for the dead'],
    ['Christ the King','The last Sunday of the Church\u2019s year'],['Immaculate Conception','Mary, free from sin from her first moment'],
    ['Ordinary Time','The green weeks'],['Baptism','Water, and a new name'],['First Communion','Often in white, with the family there'],
    ['Confirmation','The Bishop often comes for it'],['Wedding','Two people say yes, with rings'],
    ['Ordination','A man becomes a deacon, a priest or a bishop'],['Pilgrimage','A journey to a holy place'],
    ['Parish bazaar','Cakes, a raffle and second-hand books']]},
  {id:'act',name:'Act it out',icon:'walk',colour:'#17616e',act:true,about:'No talking!',cards:[
    ['Ringing the tower bell','Pull that long rope'],['Lighting a tall candle','Stretch!'],
    ['Blowing out the candles','Mind the wax'],['Carrying the processional cross','Slow, straight and high'],
    ['Swinging the thurible','Not too high'],['Playing the organ','Hands and feet'],['Conducting the choir','Everybody watch me'],
    ['Taking up the collection','Along every row'],['Arriving late for Mass','On tiptoe'],
    ['Looking for a seat','Excuse me, is this one free?'],['Trying not to yawn','It was a short night'],
    ['Trying to keep a child quiet','Shhh!'],['A phone ringing in church','Where is it?'],
    ['Finding the page in the hymn book','What number was it?'],['Singing very loudly','With feeling'],
    ['Sweeping the church','Every corner'],['Arranging the flowers','A little to the left'],
    ['Polishing the brass','Until it shines'],['Ironing the altar cloth','No creases'],
    ['A microphone that does not work','Tap, tap'],['Pouring tea after Mass','Milk and sugar?'],
    ['Waving palm branches','Hosanna!'],['Decorating the Christmas tree','The star goes on top'],
    ['Riding a camel to Bethlehem','It is a long way'],['Noah building the ark','Hammer, saw, look at the sky'],
    ['Animals going into the ark','Two by two'],['David and Goliath','One small stone'],
    ['Jonah and the big fish','Gulp'],['Daniel and the lions','Nice kitty'],['Moses parting the sea','Lift up your staff'],
    ['Peter catching fish','The net is nearly breaking'],['Zacchaeus up the tree','Can you see him?'],
    ['A shepherd counting sheep','One has gone missing'],['St George and the dragon','Mind the fire'],
    ['St Christopher crossing the river','The child gets heavier'],['A church mouse','Small, quick and fond of crumbs']]}
];
PRACTICE_PARTY_PACKS.push({id:'mix',name:'A bit of everything',icon:'choices',colour:'#3b3f58',about:'All the packs you explain',
  cards:PRACTICE_PARTY_PACKS.filter(p=>!p.act).flatMap(p=>p.cards)});
// Auto draws from the same words, by how well known they are: these are the easy and the hard ones, the rest lie between.
const PRACTICE_PARTY_EASY=['Altar','Holy water','Collection basket','Altar bell','Bell tower','Pew','Hymn book','Rosary beads','Organ','Crucifix','Stained-glass window',
  'Pope','Bishop','Priest','Altar server','Choir','Nun','Bride','Baby at a baptism','Guardian angel','Bell-ringer','Flower arranger',
  'Sign of the Cross','Our Father','Sign of peace','Holy Communion','Amen','Silence','Collection','Alleluia','Gospel','Announcements','Blessing',
  'St Peter','St Paul','St Joseph','St Francis of Assisi','St Patrick','St George','St Nicholas','St Valentine','St Christopher',
  'Adam and Eve','Noah','Moses','King David','Goliath','Daniel','Jonah','Samson','Angel Gabriel','Shepherds of Bethlehem','Wise Men','Good Samaritan',
  'Christmas','Easter','Easter egg','Nativity scene','Palm Sunday','Good Friday','Lent','Wedding','Baptism','First Communion','Midnight Mass','Parish bazaar','Fasting'];
const PRACTICE_PARTY_HARD=['Ambo','Paten','Ciborium','Cruets','Corporal','Purificator','Pall','Monstrance','Lectionary','Alb','Stole','Chasuble','Mitre',
  'Cardinal','Thurifer','Sacristan','Master of ceremonies','Catechist','Hermit','Seminarian','Swiss Guard','Hospital chaplain',
  'Collect','Presentation of the Gifts','Mystery of faith','Eucharistic Prayer','Genuflection','Dismissal','Incensing the altar',
  'St Cecilia','St Lucy','St Lawrence','St Augustine','St Monica','St Martin of Tours','St Martin de Porres','St Josephine Bakhita','St Charles Lwanga','Blessed Benedict Daswa',
  'St Maximilian Kolbe','St Ignatius of Loyola','St Thomas Aquinas','St Clare','St Veronica',
  'Ruth','Samuel','Elijah','Queen Esther','Job','Simon of Cyrene','Nicodemus','Pharaoh',
  'Candlemas','Epiphany','Trinity Sunday','Corpus Christi','Assumption','Immaculate Conception','Christ the King','Divine Mercy Sunday','Ordination','Ordinary Time'];
PRACTICE_PARTY_PACKS.unshift({id:'auto',name:'Auto',icon:'star',colour:'#1e569c',about:'Easy words first, then slowly harder',
  cards:PRACTICE_PARTY_PACKS.find(p=>p.id==='mix').cards});
const practicePartyLevel=word=>PRACTICE_PARTY_EASY.includes(word)?1:PRACTICE_PARTY_HARD.includes(word)?3:2;
// How hard a word Auto looks for, from 1 to 3. It climbs a little with every word and with every round, and it is the
// same for each team in a round.
const practicePartyClimb=(round,index)=>Math.min(3,1+round*.35+index*.06);
const PRACTICE_PARTY_TEAMS=['Matthew','Mark','Luke','John'];
// Three stars for the best turn come at this pace, one word in seven and a half seconds.
const practicePartyGoal=seconds=>Math.round(seconds/7.5);
// The words of one turn. Words already seen today come last, so a pack repeats only when it has run out.
function practicePartyDraw(packId,seen,seed,round=0){
  const pack=PRACTICE_PARTY_PACKS.find(p=>p.id===packId);if(!pack)throw new RangeError('Unknown pack');
  const random=seededRandom(seed+'|party'),mixed=shuffled(pack.cards,random).map(([word,hint])=>({word,hint}));
  const list=[...mixed.filter(c=>!seen.has(c.word)),...mixed.filter(c=>seen.has(c.word))];
  if(packId!=='auto')return list;
  // Each time the nearest level that still has a word; new words of any level come before words already seen.
  return mixed.map((_,i)=>{
    const want=practicePartyClimb(round,i),level=Math.floor(want)+Number(random()<want%1),fresh=list.some(c=>!seen.has(c.word));
    let best=0,far=9;
    list.forEach((c,k)=>{const d=Math.abs(practicePartyLevel(c.word)-level);if(d<far&&(!fresh||!seen.has(c.word))){far=d;best=k;}});
    return list.splice(best,1)[0];
  });
}
// Which way is up for a phone, from the angles it reports (degrees): `side` is 1 when its right-hand edge points up
// and -1 for the left-hand edge; `face` is 1 when the screen faces the ceiling and -1 when it faces the floor.
function practicePartyPose(beta,gamma){
  const b=beta*Math.PI/180,g=gamma*Math.PI/180;
  return {side:-Math.cos(b)*Math.sin(g),face:Math.cos(b)*Math.cos(g)};
}
// One reading of the tilt. A nod down is "got it" and up is "pass", once each time: the phone has to come back
// upright before the next one counts.
function practicePartyTilt(ready,pose){
  if(Math.abs(pose.face)<.34)return {ready:true,mark:null};
  if(ready&&pose.face<-.62)return {ready:false,mark:'got'};
  if(ready&&pose.face>.62)return {ready:false,mark:'pass'};
  return {ready,mark:null};
}
const practicePartyRaised=pose=>Math.abs(pose.side)>.8&&Math.abs(pose.face)<.34;
// `turns` is a list of {team,got}. Only when every team has had as many turns is there a fair winner.
function practicePartyScore(turns,teams,seconds){
  const totals=Array(teams).fill(0),played=Array(teams).fill(0);
  for(const t of turns){totals[t.team]+=t.got;played[t.team]++;}
  const top=Math.max(...totals),leaders=totals.flatMap((n,i)=>n===top?[i]:[]);
  const goal=practicePartyGoal(seconds),best=Math.max(0,...turns.map(t=>t.got));
  return {totals,even:turns.length>0&&played.every(n=>n===played[0]),leaders,best,correct:Math.min(goal,best),total:goal};
}

// ---------- search index (round 8) ----------
const SEARCH_CATEGORIES=[
  {id:'roles',name:'Roles',icon:'person'},
  {id:'vessels',name:'Sacred vessels',icon:'chalice'},
  {id:'books',name:'Books',icon:'book'},
  {id:'processional',name:'Processional items and bell',icon:'cross'},
  {id:'gifts',name:'Gifts and collection',icon:'cruets'},
  {id:'linens',name:'Linens',icon:'linen'},
  {id:'places',name:'Furniture and places',icon:'altar'}
];
const SEARCH_OBJECTS={
  chalice:{name:'Chalice',cat:'vessels',icon:'chalice',main:true,also:'cup precious blood'},
  ciborium:{name:'Ciborium',cat:'vessels',icon:'ciborium',main:true,also:'hosts communion'},
  ciborium2:{name:'Ciborium of reserved hosts',cat:'vessels',icon:'ciborium',also:'tabernacle reserved sacrament'},
  ewer:{name:'Lavabo ewer, bowl and towel',cat:'vessels',icon:'lavabo',main:true,also:'washing of hands'},
  missal:{name:'Roman Missal',cat:'books',icon:'book',main:true,also:'sacramentary prayers'},
  gospels:{name:'Book of the Gospels',cat:'books',icon:'gospels',main:true,also:'evangeliary'},
  cross:{name:'Processional cross',cat:'processional',icon:'cross',main:true,also:'crucifix'},
  cand1:{name:'Processional candle (first)',cat:'processional',icon:'candle',main:true,also:'acolyte candles torch'},
  cand2:{name:'Processional candle (second)',cat:'processional',icon:'candle',also:'acolyte candles torch'},
  thurible:{name:'Thurible',cat:'processional',icon:'thurible',main:true,also:'incense censer'},
  bell:{name:'Altar bell',cat:'processional',icon:'bell',also:'sanctus bells'},
  bread:{name:'Bread for the offertory',cat:'gifts',icon:'host',main:true,also:'hosts gifts'},
  wine:{name:'Wine and water cruets',cat:'gifts',icon:'cruets',main:true,also:'gifts'},
  collection:{name:'Collection basket',cat:'gifts',icon:'collection',main:true,also:'offering money'},
  corporal:{name:'Corporal',cat:'linens',icon:'linen',main:true,also:'altar linen'}
};
const SEARCH_PLACES={altar:['altar',true],ambo:['ambo',true],chair:['chair',true],credence:['credence',true],tabernacle:['tabernacle',true],
  crossStand:['cross',false],serverBench:['chair',false],washStand:['lavabo',false],sanctuaryStep:['walk',false],giftTable:['cruets',false],
  sacristy:['sacristy',false],stoup:['water',false],avDesk:['screen',false],door:['door',false]};

// Entries for the search box: roles present in this Mass, objects and furniture.
function buildSearchIndex(roles){
  const entries=[];
  for(const {key,name,icon} of roles||[])entries.push({id:'role:'+key,kind:'role',key,name,cat:'roles',icon:icon||'person',main:['P','D','S','MC','SAC','L'].includes(key),keywords:name.toLowerCase()});
  for(const [key,o] of Object.entries(SEARCH_OBJECTS))entries.push({id:'object:'+key,kind:'object',key,name:o.name,cat:o.cat,icon:o.icon,main:!!o.main,keywords:(o.name+' '+(o.also||'')).toLowerCase()});
  for(const [key,[icon,main]] of Object.entries(SEARCH_PLACES)){
    const place=GAME_PLACES.find(p=>p.id===key);
    if(!place)continue;
    const name=place.name.replace(/^the /,'');
    entries.push({id:'place:'+key,kind:'place',key,name:name[0].toUpperCase()+name.slice(1),cat:'places',icon,main,keywords:name.toLowerCase(),at:place.at,r:place.r});
  }
  return entries;
}

// Ranks matches: name prefix, word prefix, name substring, then keyword substring.
function searchEntries(entries,query){
  const q=String(query||'').trim().toLowerCase();
  if(!q)return [];
  const out=[];
  for(const entry of entries){
    const name=entry.name.toLowerCase();
    const at=name.indexOf(q);
    let rank=at===0?0:at>0&&/[\s(,'-]/.test(name[at-1])?1:at>0?2:entry.keywords.includes(q)?3:-1;
    if(rank<0)continue;
    out.push({entry,rank,match:at>=0?[at,q.length]:null});
  }
  return out.sort((a,b)=>a.rank-b.rank||(b.entry.main-a.entry.main)||a.entry.name.localeCompare(b.entry.name));
}

// What the role does next, or when the object/place is next used, from the current point.
function nextUseFor(entry,steps,index,progress){
  const list=x=>!x?[]:Array.isArray(x)?x:[x];
  const label=role=>(typeof ACTORS!=='undefined'&&ACTORS[role]?.name.split(/[,(]/)[0].trim())||role;
  for(let i=Math.max(0,index);i<steps.length;i++){
    const step=steps[i],after=i===index?progress:-1;
    if(entry.kind==='role'){
      const act=(step.acts?.[entry.key]||[]).find(([text,a])=>text&&a>after&&!/^(stands|sits|kneels)$/.test(text));
      const line=(step.say||[]).find(([role,,a])=>role===entry.key&&a>after);
      const move=list(step.mv?.[entry.key]).find(s=>s.a>after);
      const t=Math.min(act?act[1]:2,line?line[2]:2,move?move.a:2);
      if(t>1)continue;
      const what=act&&act[1]===t?act[0]:line&&line[2]===t?'says “'+line[1]+'”':'moves to '+placeFor(move.p[move.p.length-1],entry.key).name.replace(/^your /,'their ');
      return {step:i,title:step.title,what,soon:i===index};
    }
    if(entry.kind==='object'){
      const use=(step.props?.[entry.key]||[]).find(u=>(u.t??u.a)>after);
      if(!use)continue;
      const what=use.by?'taken by the '+label(use.by).toLowerCase():'placed at '+placeFor(use.at).name;
      return {step:i,title:step.title,what,soon:i===index};
    }
    if(entry.kind==='place'){
      for(const [role,segments] of Object.entries(step.mv||{})){
        const move=list(segments).find(s=>s.a>after&&Math.hypot(s.p[s.p.length-1][0]-entry.at[0],s.p[s.p.length-1][1]-entry.at[1])<=entry.r);
        if(move)return {step:i,title:step.title,what:'the '+label(role).toLowerCase()+' goes there',soon:i===index};
      }
    }
  }
  return null;
}

const GIRM_COLOUR_RATIONALE={
  white:"White (Albus) is used in the Offices and Masses of the Paschal season and of Christmas; on celebrations of the Lord other than of his Passion; on celebrations of the Blessed Virgin Mary, the Holy Angels, and of Saints who were not Martyrs (GIRM 346a).",
  red:"Red (Ruber) is used on Palm Sunday of the Lord's Passion, Good Friday, Pentecost Sunday, celebrations of the Lord's Passion, on birthday feasts of the Apostles and Evangelists, and on celebrations of Martyr Saints (GIRM 346b).",
  green:"Green (Viridis) is used in the Offices and Masses of Ordinary Time (GIRM 346c).",
  purple:"Violet or purple (Violaceus) is used in Advent and Lent, and may be used in Offices and Masses for the Dead (GIRM 346d).",
  rose:"Rose (Rosaceus) may be used on Gaudete Sunday (Third Sunday of Advent) and on Laetare Sunday (Fourth Sunday of Lent) (GIRM 346f).",
  gold:"Gold (Aureus) or silver may be worn on more solemn days in place of white, red or green (GIRM 346g)."
};

const LITURGICAL_COLOUR_HEX={
  white:'#f5f3e9',
  red:'#a92424',
  green:'#27683d',
  purple:'#582d7c',
  rose:'#b2576c',
  gold:'#c99e32'
};

const LITURGICAL_LATIN_NAME={
  white:'Albus',
  red:'Ruber',
  green:'Viridis',
  purple:'Violaceus',
  rose:'Rosaceus',
  gold:'Aureus'
};

function liturgicalBreviary(options={},date=new Date()){
  const o=options||{};
  if(o.rite==='corpus')return {
    title:'Corpus Christi Eucharistic Procession',
    season:'Eucharistic Worship',
    rank:'Solemnity of the Most Holy Body and Blood of Christ',
    colour:'white',
    colourName:'White',
    colourHex:LITURGICAL_COLOUR_HEX.white,
    latinColour:'Albus',
    colourRationale:'White is used for the Most Holy Eucharist (GIRM 346a).',
    preface:'Not applicable (procession outside Mass)',
    penitentialAct:'Not applicable',
    gloria:'Not applicable',
    creed:'Not applicable',
    acclamation:'Not applicable',
    eucharisticPrayer:'Not applicable (procession outside Mass)',
    blessing:'Concluding Eucharistic blessing with the Blessed Sacrament (Directory on Popular Piety 163)',
    readings:'The Mass is not depicted; the procession follows Mass (Directory on Popular Piety 162)',
    specialRites:[
      'The procession normally follows Mass and carries the Host consecrated during it (Directory on Popular Piety 162)',
      'Canopy, lights and incense follow local custom; stations with blessing are optional when customary and pastorally useful (HCWEOM 75, 77)',
      'The procession concludes with Eucharistic Benediction and reposition (HCWEOM 108; Directory on Popular Piety 163)'
    ]
  };
  if(o.rite==='exposition'||isDevotionRite(o)){
    const isLay=o.minister==='lay';
    const isD=o.minister==='deacon';
    return {
      title:isLay?'Adoration of the Blessed Sacrament (Lay-led)':('Exposition and Benediction with the '+(isD?'Deacon':'Priest')),
      season:'Eucharistic Worship',
      rank:'Liturgy of the Blessed Sacrament',
      colour:'white',
      colourName:'White',
      colourHex:LITURGICAL_COLOUR_HEX.white,
      latinColour:'Albus',
      colourRationale:'White is the colour of Eucharistic adoration, majesty and joy (HCWEOM 92; GIRM 346a).',
      preface:'Not applicable (no Mass; Exposition outside Mass)',
      penitentialAct:'Omitted',
      gloria:'Omitted',
      creed:'Omitted',
      acclamation:'Omitted',
      eucharisticPrayer:'Not applicable (Worship outside Mass)',
      blessing:isLay?'Omitted (a lay minister neither incenses nor gives the blessing)':'Eucharistic Blessing with the Monstrance and Humeral Veil',
      readings:'Scripture readings, psalms or canticles for adoration (HCWEOM 95)',
      specialRites:[
        'Exposition of the Blessed Sacrament in the monstrance',
        isLay?'No incense (lay minister)':'Kneeling incensation with three double swings of the thurible',
        'Sacred silence for meditation and prayer',
        isLay?'Concluding prayer without blessing':'Chanting of Tantum Ergo and Eucharistic blessing',
        'Reposition into the tabernacle and Divine Praises'
      ]
    };
  }

  let title,season,rank,colour,preface,specialRites=[],penitentialAct,gloria,creed,acclamation,blessing;

  if(o.goodFriday){
    title='Friday of the Passion of the Lord (Good Friday)';
    season='The Sacred Paschal Triduum';
    rank='Celebration of the Passion of the Lord';
    colour='red';
    preface='None (No Eucharistic Prayer)';
    penitentialAct='Omitted (Ministers enter in silence and prostrate before the bare altar)';
    gloria='Omitted (strictly forbidden)';
    acclamation='Lenten verse without Alleluia ("Christ became obedient for us even unto death...")';
    creed='Omitted (Roman Missal, Friday of the Passion of the Lord)';
    blessing='Prayer over the People ("May your abundant blessing, Lord, come down upon your people"); no blessing or dismissal';
    specialRites=[
      'Ministers enter in silence and prostrate before the bare altar while the faithful kneel',
      'Proclamation of the Passion of the Lord according to John in parts without candles or incense',
      'The Ten Solemn Intercessions chanted with kneeler/standing biddings',
      'Showing and Adoration of the Holy Cross (Ecce lignum Crucis) with three elevations and genuflections',
      'Distribution of Holy Communion from the hosts reserved at the Altar of Repose on Holy Thursday',
      'Silent departure with genuflection to the Cross; altar stripped bare'
    ];
  }else if(o.holyThursday){
    title='Thursday of the Lord\u2019s Supper (Evening Mass of the Lord\u2019s Supper)';
    season='The Sacred Paschal Triduum';
    rank='Mass of the Lord\u2019s Supper';
    colour='white';
    preface='Preface of the Most Holy Eucharist I (The Sacrifice and the Sacrament of Christ)';
    penitentialAct={A:'Confiteor (Form A)',C:'Invocations (Form C)',sprinkling:'Sprinkling rite'}[o.introductory]||'Confiteor (Form A)';
    gloria='Sung solemnly with bells ringing; bells then silent until the Easter Vigil';
    acclamation='Lenten verse without Alleluia ("Praise to you, Lord Jesus Christ")';
    creed='Omitted (Roman Missal, Holy Thursday, n. 13)';
    blessing='Omitted (Mass concludes with the transfer of the Blessed Sacrament)';
    specialRites=[
      'Ringing of church bells and altar bells during the Gloria, followed by strict silence',
      'Washing of the Feet (Mandatum) with pitcher, basin and towels after the Homily',
      'Roman Canon (EP I) with proper Communicantes, Hanc igitur and Qui pridie',
      'Transfer of the Most Blessed Sacrament to the Altar of Repose with humeral veil and Pange Lingua',
      'Stripping of the altar (Denudatio altaris) in silence; main tabernacle left open and unlit'
    ];
  }else if(o.palmSunday){
    title='Palm Sunday of the Passion of the Lord';
    season='Lent (Holy Week)';
    rank='Sunday of the Passion of the Lord (a Sunday of Lent, opening Holy Week)';
    colour='red';
    preface='Preface of Palm Sunday (The Passion of the Lord)';
    penitentialAct='Omitted (already commemorated in the entrance rites; Missal n. 17)';
    gloria='Omitted (Lent; GIRM 53)';
    acclamation='Lenten verse without Alleluia ("Praise to you, Lord Jesus Christ")';
    creed='Niceno-Constantinopolitan Creed (prescribed on Sundays of Lent; GIRM 68)';
    blessing='Prayer over the People before the final blessing';
    specialRites=[
      'Blessing and sprinkling of palm branches at the back of the church',
      'Procession with palm branches singing "All Glory, Laud and Honour"',
      'Proclamation of the Passion in parts at the ambo without candles or incense',
      'Genuflection and brief silence at the death of the Lord'
    ];
  }else if(o.ashWednesday){
    title='Ash Wednesday';
    season='Lent';
    rank='Beginning of the Season of Lent (Privileged Day)';
    colour='purple';
    preface='Preface of Lent';
    penitentialAct='Omitted (replaced by the blessing and distribution of ashes)';
    gloria='Omitted (Lent; GIRM 53)';
    acclamation='Lenten verse without Alleluia ("Praise to you, Lord Jesus Christ")';
    creed='Omitted (Roman Missal, Ash Wednesday)';
    blessing='Prayer over the People';
    specialRites=[
      'Blessing and sprinkling of ashes after the Homily',
      'Imposition of ashes with the words "Repent, and believe in the Gospel"',
      "Ablution of the Priest's hands at the credence table"
    ];
  }else if(o.candlemas){
    title='The Presentation of the Lord (Candlemas)';
    season='Feast of the Lord';
    rank='Feast of the Lord';
    colour='white';
    preface='Preface of the Presentation of the Lord';
    penitentialAct='Omitted (replaced by the entrance procession)';
    gloria='Sung (Feast of the Lord; GIRM 53)';
    acclamation='Alleluia';
    creed='Omitted (Feast of the Lord)';
    blessing='Solemn Blessing';
    specialRites=[
      'Blessing of candles with holy water at the church entrance',
      'Procession with lighted candles singing the Canticle of Simeon (Nunc Dimittis)',
      'Candles extinguished before the Collect'
    ];
  }else if(o.nativity){
    title='The Nativity of the Lord: Mass during the Night';
    season='Christmas';
    rank='Solemnity';
    colour='white';
    preface='Preface of the Nativity I–III';
    penitentialAct={A:'Confiteor (Form A)',C:'Invocations (Form C)',sprinkling:'Sprinkling rite'}[o.introductory]||'Confiteor (Form A)';
    gloria='Sung solemnly with altar bells';
    acclamation='Alleluia';
    creed='Niceno-Constantinopolitan Creed (all genuflect at the Incarnation)';
    blessing='Solemn Blessing of Christmas';
    specialRites=[
      'Christmas Proclamation (Kalenda) chanted before Mass begins',
      'All genuflect during the Creed at "and by the Holy Spirit was incarnate"',
      'Blessing of the crib in the nave during the Universal Prayer'
    ];
  }else if(o.confirmation){
    title='Mass with the Conferral of Confirmation';
    season='Ritual Mass';
    rank='Ritual Mass';
    colour='red';
    preface='Preface of the Holy Spirit (or of the day)';
    penitentialAct='Penitential Act';
    gloria=o.gloria?'Sung':'Omitted';
    acclamation='Alleluia';
    creed='Omitted (replaced by the Renewal of Baptismal Promises)';
    blessing='Pontifical Blessing ("Sit nomen Domini benedictum")';
    specialRites=[
      'Presentation of the candidates after the Gospel',
      'Renewal of Baptismal Promises and Laying on of Hands',
      'Anointing with Sacred Chrism on the forehead with the sign of peace',
      "Ministers in vimps holding the Bishop's mitre and pastoral staff"
    ];
  }else if(o.bishop){
    title='Stational Mass with the Bishop';
    season='Solemn Liturgy';
    rank='Stational Mass';
    colour='white';
    preface='Preface of the day';
    penitentialAct='Penitential Act';
    gloria=o.gloria?'Sung':'Omitted';
    acclamation='Alleluia';
    creed=o.creed?'Niceno-Constantinopolitan Creed':'Omitted';
    blessing='Pontifical Blessing with triple Sign of the Cross';
    specialRites=[
      'Ministers in vimps caring for the mitre and pastoral staff',
      'Homily preached by the Bishop from the cathedra',
      'Pontifical blessing with triple Sign of the Cross'
    ];
  }else{
    const preset=matchingPreset(o);
    const day=typeof liturgicalDay==='function'?liturgicalDay(date):{season:'Ordinary Time',name:'Ordinary Time',colour:'green'};
    const alleluia=!['Lent','The Sacred Paschal Triduum'].includes(day.season);
    if(preset==='solemnity'){
      title='Solemnity of the Lord';
      season='Solemnity';
      rank='Solemnity';
      colour='white';
      preface='Proper Preface of the Solemnity';
      penitentialAct={A:'Confiteor (Form A)',C:'Invocations (Form C)',sprinkling:'Sprinkling rite'}[o.introductory]||'Confiteor';
      gloria='Sung';
      acclamation='Alleluia';
      creed='Niceno-Constantinopolitan Creed';
      blessing='Solemn Blessing';
    }else if(preset==='weekday'||(typeof isWeekdayMass==='function'&&isWeekdayMass(o))){
      title='Weekday Mass';
      season=day.season||'Ordinary Time';
      rank='Weekday (Ferial)';
      colour=day.colour==='rose'?'purple':(day.colour||'green');
      preface='Common Preface (or seasonal)';
      penitentialAct={A:'Confiteor (Form A)',C:'Invocations (Form C)',sprinkling:'Sprinkling rite'}[o.introductory]||'Confiteor';
      gloria='Omitted (Weekday; GIRM 53)';
      acclamation=alleluia?'Alleluia':'Lenten verse without Alleluia';
      creed='Omitted (Weekday; GIRM 68)';
      blessing='Simple Blessing';
    }else{
      title='Sunday Mass'+(o.incense?' with Incense':'');
      season=day.season||'Ordinary Time';
      rank='Sunday of the Lord';
      colour=day.colour||'green';
      preface='Preface of Sundays in Ordinary Time (or seasonal)';
      penitentialAct={A:'Confiteor (Form A)',C:'Invocations (Form C)',sprinkling:'Blessing and Sprinkling of Holy Water'}[o.introductory]||'Confiteor (Form A)';
      gloria=o.gloria?'Sung':'Omitted';
      acclamation=alleluia?'Alleluia':'Lenten verse without Alleluia';
      creed=o.creed?'Niceno-Constantinopolitan Creed':'Omitted';
      blessing=o.solemnBlessing?'Solemn Blessing':'Simple Blessing';
    }
  }

  // The sheet and the ministers' vestments share one list of the days with a colour of their own.
  if(typeof properColour==='function')colour=properColour(o)||colour;
  if(o.vestment&&o.vestment!=='season'){
    colour=o.vestment;
  }

  const colourName={green:'Green',purple:'Violet',white:'White',red:'Red',rose:'Rose',gold:'Gold'}[colour]||colour;
  const latinColour=LITURGICAL_LATIN_NAME[colour]||'Viridis';
  const colourHex=LITURGICAL_COLOUR_HEX[colour]||'#27683d';
  const colourRationale=GIRM_COLOUR_RATIONALE[colour]||GIRM_COLOUR_RATIONALE.green;

  return {
    title,
    season,
    rank,
    colour,
    colourName,
    colourHex,
    latinColour,
    colourRationale,
    preface,
    penitentialAct,
    gloria,
    creed,
    acclamation,
    eucharisticPrayer:o.goodFriday?'None (No Eucharistic Prayer)':'Eucharistic Prayer '+(o.eucharisticPrayer||'II'),
    blessing,
    readings:o.goodFriday?'Passion of our Lord Jesus Christ according to John (Jn 18:1—19:42)':(o.secondReading?'Two readings before the Gospel (Lectionary)':'One reading before the Gospel (Lectionary)'),
    specialRites
  };
}

// ---------- cinematic trailer reels and shot choreography ----------
const TRAILER_REELS={
  full:{id:'full',name:'Full Trailer',subtitle:'The Order of Mass & the Liturgical Year'},
  mass:{id:'mass',name:'The Order of Mass',subtitle:'From Entrance Procession to Holy Communion'},
  year:{id:'year',name:'Through the Liturgical Year',subtitle:'Christmas, Candlemas, Lent, Confirmation & Benediction'}
};

const TRAILER_SHOTS=[
  {
    id:'entrance',
    reel:'mass',
    preset:'sundayIncense',
    scenario:{rite:'mass',deacon:true,serverCount:5,lector:true,incense:true,bothKinds:true,collection:true,giftsProcession:true,gloria:true,creed:true,secondReading:true,deaconCommunion:true},
    vestment:'gold',
    part:'Introductory Rites',
    title:'The Entrance Procession',
    subtitle:'Preceded by smoking thurible, processional cross and lighted candles, the ministers enter the house of God.',
    ref:'Order of Mass 1; GIRM 47–48, 120',
    stepKey:0,
    uStart:.08,
    uEnd:.62,
    duration:6.5,
    music:'entrance',
    sfx:[{at:.06,type:'sacristyBell'},{at:.38,type:'thurible'}],
    target:{role:'D',height:1.35},
    camFrom:[2.2,1.5,4.4],
    camTo:[-1.8,1.3,3.4],
    fovFrom:44,
    fovTo:38
  },
  {
    id:'incenseAltar',
    reel:'mass',
    preset:'sundayIncense',
    scenario:{rite:'mass',deacon:true,serverCount:5,lector:true,incense:true,bothKinds:true,collection:true,giftsProcession:true,gloria:true,creed:true,secondReading:true,deaconCommunion:true},
    vestment:'gold',
    part:'Introductory Rites',
    title:'Veneration & Incensation of the Altar',
    subtitle:'Rising like evening prayer, fragrant clouds of incense encircle the altar of sacrifice.',
    ref:'GIRM 49, 123, 276–277',
    stepKey:2,
    uStart:.18,
    uEnd:.88,
    duration:6.0,
    music:'entrance',
    sfx:[{at:.12,type:'thurible'},{at:.55,type:'thurible'}],
    target:{role:'P',height:1.30},
    camFrom:[3.8,1.1,3.4],
    camTo:[-3.2,1.45,3.2],
    fovFrom:38,
    fovTo:34
  },
  {
    id:'greeting',
    reel:'mass',
    preset:'sundayIncense',
    scenario:{rite:'mass',deacon:true,serverCount:5,lector:true,incense:true,bothKinds:true,collection:true,giftsProcession:true,gloria:true,creed:true,secondReading:true,deaconCommunion:true},
    vestment:'gold',
    part:'Introductory Rites',
    title:'The Liturgical Greeting',
    subtitle:'“The Lord be with you.” From the presidential chair, the celebrant gathers the assembly in Christ.',
    ref:'Order of Mass 2; GIRM 50, 124',
    stepKey:4,
    uStart:.06,
    uEnd:.90,
    duration:5.2,
    music:'entrance',
    voice:{at:.12,role:'P',text:'The Lord be with you.'},
    target:{role:'P',height:1.35},
    camFrom:[-2.0,.45,3.9],
    camTo:[1.6,.55,3.2],
    fovFrom:36,
    fovTo:30
  },
  {
    id:'gospel',
    reel:'mass',
    preset:'sundayIncense',
    scenario:{rite:'mass',deacon:true,serverCount:5,lector:true,incense:true,bothKinds:true,collection:true,giftsProcession:true,gloria:true,creed:true,secondReading:true,deaconCommunion:true},
    vestment:'gold',
    part:'Liturgy of the Word',
    title:'Proclamation of the Holy Gospel',
    subtitle:'Flanked by lighted candles and fragrant incense, the Deacon proclaims the living Word of Christ from the ambo.',
    ref:'Order of Mass 15–16; GIRM 60, 134, 175',
    stepKey:13,
    uStart:.20,
    uEnd:.85,
    duration:6.2,
    music:'alleluia',
    sfx:[{at:.35,type:'thurible'}],
    voice:{at:.08,role:'D',text:'The Lord be with you.'},
    target:{role:'D',height:1.35},
    camFrom:[3.0,.45,3.6],
    camTo:[2.0,.55,2.7],
    fovFrom:35,
    fovTo:29
  },
  {
    id:'offertory',
    reel:'mass',
    preset:'sundayIncense',
    scenario:{rite:'mass',deacon:true,serverCount:5,lector:true,incense:true,bothKinds:true,collection:true,giftsProcession:true,gloria:true,creed:true,secondReading:true,deaconCommunion:true},
    vestment:'gold',
    part:'Liturgy of the Eucharist',
    title:'Preparation of the Gifts',
    subtitle:'Bread and wine, fruit of the earth and work of human hands, are offered at the altar.',
    ref:'Order of Mass 23–27; GIRM 141–143',
    stepKey:19,
    uStart:.28,
    uEnd:.86,
    duration:5.8,
    music:'offertory',
    voice:{at:.72,role:'ppl',text:'Blessed be God for ever.'},
    target:{point:[488,145],height:1.45},
    camFrom:[-2.8,.75,3.0],
    camTo:[2.2,.65,2.8],
    fovFrom:36,
    fovTo:31
  },
  {
    id:'elevationHost',
    reel:'mass',
    preset:'sundayIncense',
    scenario:{rite:'mass',deacon:true,serverCount:5,lector:true,incense:true,bothKinds:true,collection:true,giftsProcession:true,gloria:true,creed:true,secondReading:true,deaconCommunion:true},
    vestment:'gold',
    part:'The Eucharistic Prayer',
    title:'Consecration & Elevation of the Host',
    subtitle:'“Take this, all of you, and eat of it, for this is my Body, which will be given up for you.”',
    ref:'Order of Mass 90; GIRM 79d, 150',
    stepKey:26,
    uStart:.32,
    uEnd:.82,
    duration:6.8,
    music:'sanctus',
    sfx:[{at:.24,type:'bell',duration:2.2},{at:.28,type:'thurible'}],
    target:{role:'P',height:1.80},
    camFrom:[-2.3,.25,4.1],
    camTo:[1.2,.15,3.3],
    fovFrom:37,
    fovTo:30
  },
  {
    id:'elevationChalice',
    reel:'mass',
    preset:'sundayIncense',
    scenario:{rite:'mass',deacon:true,serverCount:5,lector:true,incense:true,bothKinds:true,collection:true,giftsProcession:true,gloria:true,creed:true,secondReading:true,deaconCommunion:true},
    vestment:'gold',
    part:'The Eucharistic Prayer',
    title:'Consecration & Elevation of the Chalice',
    subtitle:'“This is the chalice of my Blood, the Blood of the new and eternal covenant… Do this in memory of me.”',
    ref:'Order of Mass 91; GIRM 79d, 150',
    stepKey:27,
    uStart:.45,
    uEnd:.76,
    duration:6.6,
    music:'sanctus',
    sfx:[{at:.10,type:'bell',duration:2.2},{at:.16,type:'thurible'}],
    target:{role:'P',height:1.98},
    camFrom:[2.4,.25,4.3],
    camTo:[-1.3,.15,3.5],
    fovFrom:38,
    fovTo:32
  },
  {
    id:'doxology',
    reel:'mass',
    preset:'sundayIncense',
    scenario:{rite:'mass',deacon:true,serverCount:5,lector:true,incense:true,bothKinds:true,collection:true,giftsProcession:true,gloria:true,creed:true,secondReading:true,deaconCommunion:true},
    vestment:'gold',
    part:'The Eucharistic Prayer',
    title:'The Concluding Doxology & Great Amen',
    subtitle:'“Through him, and with him, and in him… all glory and honour is yours, for ever and ever.”',
    ref:'Order of Mass 98; GIRM 151, 180',
    stepKey:30,
    uStart:.12,
    uEnd:.84,
    duration:5.8,
    music:'sanctus',
    voice:{at:.58,role:'ppl',text:'♪ Amen. ♪'},
    target:{point:[476,122],height:1.80},
    camFrom:[0,.25,3.6],
    camTo:[0,1.45,6.4],
    fovFrom:34,
    fovTo:42
  },
  {
    id:'communion',
    reel:'mass',
    preset:'sundayIncense',
    scenario:{rite:'mass',deacon:true,serverCount:5,lector:true,incense:true,bothKinds:true,collection:true,giftsProcession:true,gloria:true,creed:true,secondReading:true,deaconCommunion:true},
    vestment:'gold',
    part:'The Communion Rite',
    title:'The Communion Procession',
    subtitle:'“The Body of Christ.” — “Amen.” The faithful approach in procession to receive the Bread of Life.',
    ref:'Order of Mass 133–137; GIRM 86, 160–161',
    stepKey:35,
    uStart:.30,
    uEnd:.82,
    duration:6.2,
    music:'communion',
    voice:{at:.18,role:'P',text:'The Body of Christ.'},
    target:{point:[500,305],height:1.25},
    camFrom:[-3.2,1.6,4.8],
    camTo:[2.8,1.2,3.6],
    fovFrom:38,
    fovTo:33
  },
  {
    id:'nativityCrib',
    reel:'year',
    preset:'nativity',
    scenario:{rite:'mass',deacon:true,serverCount:5,lector:true,incense:true,nativity:true,gloria:true,creed:true,secondReading:true},
    vestment:'white',
    part:'Through the Liturgical Year — Christmas',
    title:'Christmas Mass during the Night',
    subtitle:'With hands outstretched toward the Bethlehem manger, the Priest invokes God’s blessing as we adore the Word made flesh.',
    ref:'Martyrologium Romanum; Book of Blessings 1562–1564',
    stepKey:16,
    uStart:.76,
    uEnd:.96,
    duration:5.8,
    music:'christmas',
    target:{point:[92,316],height:.95},
    camFrom:[4.3,1.25,3.8],
    camTo:[2.9,1.05,2.7],
    fovFrom:40,
    fovTo:34
  },
  {
    id:'candlemasLight',
    reel:'year',
    preset:'candlemas',
    scenario:{rite:'mass',deacon:true,serverCount:5,lector:true,incense:true,candlemas:true,gloria:true},
    vestment:'white',
    part:'Through the Liturgical Year — 2 February',
    title:'Candlemas: Procession of Light',
    subtitle:'“A light for revelation to the Gentiles.” All carry lighted candles as Christ is presented in the Temple.',
    ref:'Roman Missal, 2 February (Presentation of the Lord), nn. 6–7',
    stepKey:0,
    uStart:.15,
    uEnd:.78,
    duration:6.0,
    music:'candlemas',
    sfx:[{at:.25,type:'thurible'}],
    target:{point:[500,480],height:1.25},
    camFrom:[-2.8,1.5,-4.0],
    camTo:[2.4,1.1,-3.2],
    fovFrom:38,
    fovTo:32
  },
  {
    id:'ashWednesday',
    reel:'year',
    preset:'ashWednesday',
    scenario:{rite:'mass',deacon:true,serverCount:4,lector:true,incense:false,ashWednesday:true},
    vestment:'purple',
    part:'Through the Liturgical Year — Season of Lent',
    title:'Ash Wednesday: Imposition of Ashes',
    subtitle:'“Remember that you are dust, and to dust you shall return.” Marked with the sign of penance, the Church begins the Forty Days.',
    ref:'Roman Missal, Ash Wednesday',
    stepKey:14.5,
    uStart:.24,
    uEnd:.78,
    duration:5.8,
    music:'lent',
    target:{point:[500,298],height:1.40},
    camFrom:[4.2,.75,2.8],
    camTo:[2.8,.65,2.0],
    fovFrom:40,
    fovTo:35
  },
  {
    id:'confirmationChrism',
    reel:'year',
    preset:'confirmation',
    scenario:{rite:'mass',deacon:true,serverCount:5,lector:true,incense:true,bishop:true,confirmation:true},
    vestment:'red',
    part:'Through the Liturgical Year — Pontifical Rites',
    title:'Confirmation: Anointing with Sacred Chrism',
    subtitle:'“Be sealed with the Gift of the Holy Spirit.” The Bishop traces the cross with Sacred Chrism upon the candidate’s forehead.',
    ref:'Ordo Confirmationis 26–29',
    stepKey:14.6,
    uStart:.42,
    uEnd:.72,
    duration:6.0,
    music:'pentecost',
    voice:{at:.45,role:'ppl',text:'Amen.'},
    target:{point:[500,282],height:1.40},
    camFrom:[-3.4,.55,2.2],
    camTo:[-2.3,.45,1.4],
    fovFrom:36,
    fovTo:30
  },
  {
    id:'benediction',
    reel:'year',
    preset:'benediction',
    scenario:{rite:'exposition',minister:'priest',serverCount:2,incense:true},
    vestment:'white',
    part:'Through the Liturgical Year — Eucharistic Adoration',
    title:'Exposition & Eucharistic Benediction',
    subtitle:'Clothed in white cope and humeral veil, the Priest raises the golden Monstrance to trace the Sign of the Cross in sacred silence.',
    ref:'HCWEOM 92, 99',
    stepKey:'exp:blessing',
    uStart:.43,
    uEnd:.76,
    duration:6.8,
    music:'benediction',
    sfx:[{at:.14,type:'bell',duration:2.4},{at:.24,type:'thurible'}],
    target:{role:'P',height:1.45},
    camFrom:[-2.4,.15,3.8],
    camTo:[2.1,.40,4.2],
    fovFrom:34,
    fovTo:29
  }
];

function trailerShotsForReel(reelId='full'){
  const id=TRAILER_REELS[reelId]?reelId:'full';
  if(id==='full')return TRAILER_SHOTS.slice();
  return TRAILER_SHOTS.filter(shot=>shot.reel===id);
}

function interpolateTrailerShot(shot,shotProgress){
  if(!shot||typeof shot!=='object')throw new TypeError('Shot definition is required');
  const p=Math.max(0,Math.min(1,Number(shotProgress)||0));
  const ease=p*p*(3-2*p);
  const lerp=(a,b)=>ease<=0?a:ease>=1?b:a+(b-a)*ease;
  const u=shot.uStart+(shot.uEnd-shot.uStart)*p;
  const from=shot.camFrom||[0,1,3],to=shot.camTo||from;
  const lookFrom=shot.lookOffsetFrom||[0,0,0],lookTo=shot.lookOffsetTo||lookFrom;
  const fovFrom=shot.fovFrom||35,fovTo=shot.fovTo||fovFrom;
  // Cross-dissolve veil opacity at the start and end of each shot.
  const fade=p<=0||p>=1?1:p<.08?(1-p/.08):p>.92?(p-.92)/.08:0;
  return {
    progress:p,
    ease,
    u,
    camOffset:[lerp(from[0],to[0]),lerp(from[1],to[1]),lerp(from[2],to[2])],
    lookOffset:[lerp(lookFrom[0],lookTo[0]),lerp(lookFrom[1],lookTo[1]),lerp(lookFrom[2],lookTo[2])],
    fov:lerp(fovFrom,fovTo),
    fade:Math.max(0,Math.min(1,fade))
  };
}

// Trailer shots are composed for a 16:9 screen. With a fixed vertical field of
// view a portrait phone sees only a narrow slice of that width, so the shot
// becomes a close-up of a torso. Widen the view a little and pull the camera
// back along its own offset so most of the composed width stays in frame.
const TRAILER_REFERENCE_ASPECT=16/9;
function fitTrailerFrame(fov,aspect){
  const f=Number(fov)||35,a=Number(aspect);
  if(!(a>0)||a>=TRAILER_REFERENCE_ASPECT)return {fov:f,distance:1};
  const rad=Math.PI/180,half=Math.tan(f*rad/2);
  const shortfall=.8*TRAILER_REFERENCE_ASPECT/a;
  if(shortfall<=1)return {fov:f,distance:1};
  // Share the correction between a wider lens and a longer camera distance.
  const widened=Math.min(Math.max(f,62),f*1.5,2*Math.atan(half*Math.sqrt(shortfall))/rad);
  const seen=Math.tan(widened*rad/2)/half;
  return {fov:widened,distance:Math.min(2.2,Math.max(1,shortfall/seen))};
}

// One-tap starts for the Quick start menu. Each is an ordinary Sunday Mass, so a newcomer decides
// only what to do in it. "game" holds the setup fields that no celebration preset controls.
// ---------- sources ----------
// The paragraph numbers behind the rules are for those who look them up: they show only with "Show sources" on.
// Takes the bracketed ones out of a sentence and leaves the rest of the bracket, so "(Lent; GIRM 53)" is "(Lent)".
const SOURCE_NOTE=/[\s:,]*\b(?:(?:GIRM|HCWEOM|GILM|CIC|CCC|CB|OCF|OBP|OE|OM|RS)\s+\d|can\.\s*\d|(?:Roman )?Missal(?:,| nn?\.| App)|Book of Blessings \d|Directory on Popular Piety \d|Order of (?:Mass|Christian Funerals) \d|Ordo [A-Z]\w+(?: \w+)? \d|Paschale Solemnitatis|Pontificales ritus|Admirabile signum).*$/;
function withoutSources(text){
  return text.replace(/\s*\(([^()]*)\)/g,(all,inside)=>{
    const parts=inside.split(';');
    if(!parts.some(part=>SOURCE_NOTE.test(part)))return all;
    const rest=parts.map(part=>part.replace(SOURCE_NOTE,'').trim()).filter(Boolean).join('; ');
    return rest?' ('+rest+')':'';
  });
}
const QUICK_START_GAME={detail:'key',lapses:false,symbols:true};
const QUICK_STARTS=[
  {id:'watch',icon:'eye',role:'PEW',level:'watch',preset:'sunday',name:'Watch a Mass',blurb:'Sit with the congregation and see it all happen. No questions.'},
  {id:'serve',icon:'bell',role:'S',level:'guided',preset:'sunday',name:'Serve at the altar',blurb:'Be an altar server. The game shows you each thing to do.'},
  {id:'priest',icon:'vestment',role:'P',level:'guided',preset:'sunday',name:'Be the Priest',blurb:'Lead a Sunday Mass, with every step shown to you.'}
];
// The few choices shown first on its "Choose for yourself" page; the rest are one tap further.
const QUICK_PRESETS=['sunday','sundayIncense','weekday','nativity'];
const QUICK_ROLES=['P','D','S','L','PEW'];

const SETUP_MENU_LAYOUTS={
  quick:{id:'quick',name:'Quick start',short:'Quick',shell:'hud',description:'Three ready-made starts, or choose for yourself. Smaller options stay out of the way.'},
  lobby:{id:'lobby',name:'Mobile Lobby',short:'Lobby',shell:'hud',description:'Live 3D church centrepiece, side event cards, bottom screen dock and a big Start button.'},
  showcase:{id:'showcase',name:'Hero Stage',short:'Stage',shell:'hud',description:'Full-bleed 3D church with floating Role and Celebration spotlight cards and a slim dock.'},
  arcade:{id:'arcade',name:'Tabbed Hub',short:'Tabs',shell:'hud',description:'App-style 5-tab bottom bar (Home, Roles, Year, Practice, Settings) over the live church.'},
  stacks:{id:'stacks',name:'Card stacks',short:'Stacks',shell:'sheet',description:'Browse five role families in a classic sheet. Open a stack, pick a role, and keep the rest tucked away.'},
  dashboard:{id:'dashboard',name:'Dashboard',short:'Dashboard',shell:'sheet',description:'A role library on the left, your celebration and involvement on the right.'},
  steps:{id:'steps',name:'Step by step',short:'Steps',shell:'sheet',description:'One decision at a time: your role, your involvement, then your celebration.'},
  classic:{id:'classic',name:'Original menu',short:'Classic',shell:'sheet',description:'The existing long form, for comparison. No choices are lost when switching layouts.'}
};
// Quick start is the first menu a new player sees; a menu chosen under Layout is remembered.
function normaliseMenuLayout(id){
  return Object.hasOwn(SETUP_MENU_LAYOUTS,id)?id:'quick';
}

// ---------- links to one mini-game ----------
// The address ends in #mg21-fold-a-palm-cross. Only the number counts when it is opened, so a link that somebody
// has already sent keeps working when the game gets another name. Every game in PRACTICE_GAMES has its link.
const GAME_ADDRESS='https://jddcef.github.io/mass-sim-liturgy/mass-game.html';
function practiceLinkName(id){
  const entry=PRACTICE_GAMES.find(game=>game[0]===id);
  if(!entry)throw new RangeError('Unknown mini-game: '+id);
  return (id+'-'+entry[1]).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-+$/,'');
}
function practiceLink(id){return GAME_ADDRESS+'#'+practiceLinkName(id);}
// The game that an address names, '' when it names a mini-game that is not here, or null for anything else.
function practiceLinkGame(hash){
  const found=/^#?(mg\d+)(?:-|$)/i.exec(hash||'');
  if(!found)return null;
  const id=found[1].toUpperCase();
  return PRACTICE_GAMES.some(game=>game[0]===id)?id:'';
}

if(typeof module!=='undefined')module.exports={GAME_LEVELS,defaultGameLevel,normaliseExposition,EXPOSITION_ROLES,normaliseBaptismRite,BAPTISM_ROLES,normaliseFuneralRite,FUNERAL_ROLES,normaliseCorpusRite,CORPUS_ROLES,RITE_ROLES,isDevotionRite,devotionPreTasks,devotionPostTasks,isGuided,setCrossPlaces,autoAnswer,GAME_ROLES,GAME_PLACES,normaliseGameOptions,deriveDuties,buildDecision,checkAnswer,scoreDecision,maxPoints,recordSkipped,planLapses,deriveCues,sacristanSetup,sacristanPackAway,sacristanOpening,cupboardOrder,hintDelay,SACRISTAN_ARRIVAL,CUPBOARD,deriveSoundCues,preProcessionBell,rewindCues,buildBook,preMassTasks,postMassTasks,setPewLayout,inPews,routeBetween,buildSearchIndex,searchEntries,nextUseFor,SEARCH_CATEGORIES,SEARCH_OBJECTS,GAME_PRESETS,applyPreset,matchingPreset,presetForOptions,PATH_BRANCHES,CELEBRATIONS,SENIORITY_RANKS,MARK_NAMES,MARK_STARS,TWO_STAR_PERCENT,THREE_STAR_PERCENT,celebrationById,celebrationAvailable,celebrationForPreset,emptyProgress,normaliseProgress,markFor,recordCelebration,celebrationStatus,seniorityFor,nextRank,nextRecommended,liturgicalBreviary,LITURGICAL_COLOUR_HEX,LITURGICAL_LATIN_NAME,GIRM_COLOUR_RATIONALE};
if(typeof module!=='undefined')Object.assign(module.exports,{GAME_ADDRESS,practiceLinkName,practiceLink,practiceLinkGame});
if(typeof module!=='undefined')Object.assign(module.exports,{PRACTICE_STORAGE_KEY,PRACTICE_SCENARIOS,
  PRACTICE_GAMES,PRACTICE_GAME_META,PRACTICE_LEVELS,PRACTICE_TURNS,practiceHandsOn,practiceHandsOnTick,practiceHandsOnAction,practiceHandsOnResult,
  PRACTICE_ALTAR_MODES,PRACTICE_ALTAR_THINGS,PRACTICE_ALTAR_STEPS,practiceAltarRound,practiceAltarAction,practiceAltarResult,
  practiceOptions,practiceScenarioBrief,practiceTableau,practiceChurchRound,practiceSacristyRound,practiceSacristyCards,practiceInspectionRound,practiceInspectionAnswer,practiceProcessionRound,
  PRACTICE_WATCH_BEATS,PRACTICE_WATCH_SIGNS,PRACTICE_WATCH_GESTURES,PRACTICE_WATCH_NEEDS,PRACTICE_WATCH_PLACES,practiceWatch,practiceWatchTick,practiceWatchAct,practiceWatchLeft,practiceWatchResult,
  PRACTICE_PALM,PRACTICE_PALM_STEPS,PRACTICE_PALM_WHY,practicePalmChoices,practicePalmStart,practicePalmBest,practicePalmPlace,practicePalmResult,practicePalmLength,practicePalmShape,practicePalmPeel,
  practiceSacristyResult,practiceProcessionResult,PRACTICE_SEQUENCE_SCENARIOS,practiceSequenceRound,practiceSequenceAnswer,
  PRACTICE_BOOK_ROLES,PRACTICE_RIBBON_COLOURS,practiceBookRound,practiceBookRibbonResult,practiceBookFindAnswer,
  PRACTICE_PACK_PLACES,PRACTICE_PACK_ITEMS,practicePackAwayRound,practicePackAwayDrop,practicePackAwayResult,
  PRACTICE_SWING,PRACTICE_INCENSED,practiceSwingLimit,
  PRACTICE_BELL_TUNES,PRACTICE_BELL_DAYS,practiceBells,practiceBellsTick,practiceBellsPull,practiceBellsRelease,practiceBellsResult,practiceBellDays,
  PRACTICE_VEST_COLOURS,PRACTICE_VESTING,PRACTICE_VEST_OTHER,PRACTICE_VEST_MODES,PRACTICE_CLOTHS,PRACTICE_STRAIGHT,practiceStraight,practiceVestingRound,practiceVestingPick,practiceVestingResult,PRACTICE_DESIGN_STEPS,PRACTICE_DESIGN_START,PRACTICE_COLOUR_DAYS,PRACTICE_COLOUR_MORE,practiceColourRound,practiceColourAnswer,
  PRACTICE_BELL_PRAYERS,practiceBellVoices,practiceBellLines,practiceAltarBell,practiceAltarBellTick,practiceAltarBellAct,practiceAltarBellResult,
  PRACTICE_RUN,practiceRun,practiceRunX,practiceRunAct,practiceRunHeight,practiceRunTick,practiceRunStage,practiceRunPace,practiceRunResult,
  LIGHTERS,LAMP_FLAME,CANDLE_SETS,practiceLighting,practiceTakeLighter,practiceStrike,practiceTrimWick,practiceWick,practiceLightingTick,practiceLightingResult,practiceWax,practiceWaxHeat,practiceWaxFlow,TRIM_CANDLES,BRASS_STICKS,practiceTrim,practiceTrimTick,practiceTrimLight,practiceTrimCut,practiceTrimLeft,practiceTrimFinish,practiceBrass,practiceBrassRub,practiceBrassTurnCloth,practiceBrassLeft,practiceBrassFinish,practiceCareResult,PRACTICE_LINENS,PRACTICE_LINEN_POUR,LINEN_WASH,LINEN_CARE,linenRinse,practiceLinen,practiceLinenNext,practiceLinenSideOk,practiceLinenWay,practiceLinenFold,practiceLinenAdd,practiceLinenPlace,practiceLinenPoint,practiceLinenRoll,practiceIron,practiceIronStroke,practiceIronLeft,practiceStains,practiceStainRub,waxLine,waxLeft,waxBuried,
  practiceCandleWalk,practiceCandleTick,practiceCandleTurn,practiceCandleResult,
  PRACTICE_FLOOR,PRACTICE_FLOOR_EXTRAS,PRACTICE_ERRANDS,practiceRouteRound,practiceRouteCheck,practiceRouteBest,practiceRouteResult,
  withoutSources,PRACTICE_DESK_CHANNELS,PRACTICE_DESK_MOMENTS,practiceDeskRound,practiceDeskAnswer,
  PRACTICE_CRIB_PLACES,PRACTICE_CRIB_FIGURES,PRACTICE_CRIB_GIFTS,PRACTICE_CRIB_VISITORS,practiceCribRound,practiceCribAnswer,practiceCribGifts,
  PRACTICE_TREE,PRACTICE_TREE_SIGNS,PRACTICE_TREE_GIFTS,PRACTICE_TREE_GIFT,practiceTreeRound,practiceTreeParts,practiceTreeHang,practiceTreeFree,practiceTreeResult,
  PRACTICE_DRESS_FAULTS,PRACTICE_DRESS_PLACES,PRACTICE_DRESS_TIE,PRACTICE_DRESS_MEASURE,practiceDressRound,practiceDressJudge,practiceDressAt,practiceDressChoices,practiceDressResult,practiceDressCord,practiceDressLevel,
  PRACTICE_KEY_HEADS,PRACTICE_KEY_METALS,PRACTICE_KEY_COLOURS,PRACTICE_KEY_SIGNS,PRACTICE_KEY_PLACES,PRACTICE_KEY_MYSTERY,practiceKeysLevel,practiceKeysRound,practiceKeysTell,practiceKeysTry,PRACTICE_BAR_CLEAR,practiceBarLift,practiceBarRest,practiceBarFree,practiceKeysResult,
  PRACTICE_TRIVIA,PRACTICE_TRIVIA_TOPICS,PRACTICE_TRIVIA_PLAYERS,PRACTICE_TRIVIA_SECONDS,practiceTriviaTurns,practiceTriviaRound,practiceTriviaSeen,practiceTriviaResult,
  PRACTICE_CLASS_LESSONS,PRACTICE_CLASS_NAMES,PRACTICE_CLASS_STEPS,practiceClass,practiceClassAsked,practiceClassPart,practiceClassTap,practiceClassAgain,practiceClassSpeed,practiceClassSeconds,practiceClassResult,practiceClassText,
  practiceStars,normalisePracticeRecords,recordPractice,
  SIDE_QUESTS_BEFORE,SIDE_QUEST_ASKS,sideQuestsFit,sideQuestChoices,pickSideQuest,SIDE_WATCH_SLOTS,sideWatchPlan,sideWatchFits});
if(typeof module!=='undefined')Object.assign(module.exports,{SETUP_CELEBRATION_GROUPS,SETUP_CELEBRATION_FLAGS,SETUP_CORPUS_FLAGS,setupCelebrationFlags,
  TRAILER_REELS,TRAILER_SHOTS,trailerShotsForReel,interpolateTrailerShot,fitTrailerFrame,SETUP_MENU_LAYOUTS,normaliseMenuLayout,
  pathStars,QUICK_STARTS,QUICK_START_GAME,QUICK_PRESETS,QUICK_ROLES});
