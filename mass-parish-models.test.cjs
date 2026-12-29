'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const {ADCT_PARISHES}=require('./parishes-adct.js');
const {RealParishSpace}=require('./mass-parish-space.js');
const {parseGlbBuffer}=require('./mass-gltf-loader.js');
const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'assets/parishes/manifest.json'),'utf8'));

assert.equal(ADCT_PARISHES.length,124,'Expected 124 ADCT parishes');
assert.equal(manifest.totalChurches,124,'Manifest church count must be 124');
assert.equal(manifest.churches.length,124,'Manifest entries must be 124');

for(let i=1;i<ADCT_PARISHES.length;i++){
  assert.ok(ADCT_PARISHES[i-1].name.toLowerCase()<=ADCT_PARISHES[i].name.toLowerCase(),
    `Parishes must be sorted alphabetically: ${ADCT_PARISHES[i-1].name} before ${ADCT_PARISHES[i].name}`);
}

const manifestBySlug=new Map(manifest.churches.map(c=>[c.slug,c]));
const seenSlugs=new Set();

assert.equal(manifest.schemaVersion,2,'Manifest schemaVersion must be 2');
assert.ok(Array.isArray(manifest.textures)&&manifest.textures.length===26,'Expected 26 shared procedural textures in manifest');
for(const fname of manifest.textures){
  const tpath=path.join(__dirname,manifest.texturesDir||'assets/parishes/textures',fname);
  assert.ok(fs.existsSync(tpath),'Missing shared texture: '+fname);
  assert.ok(fs.statSync(tpath).size>500,'Empty shared texture: '+fname);
}

for(const p of ADCT_PARISHES){
  assert.ok(!seenSlugs.has(p.slug),'Duplicate slug: '+p.slug);
  seenSlugs.add(p.slug);
  assert.ok(p.tex&&p.tex.wall&&p.tex.roof,'Expected tex profile for '+p.slug);
  assert.ok(fs.existsSync(path.join(__dirname,'assets/parishes/textures',p.tex.wall+'_diffuse.jpg')),'Missing wall diffuse texture for '+p.slug);
  assert.ok(fs.existsSync(path.join(__dirname,'assets/parishes/textures',p.tex.roof+'_diffuse.jpg')),'Missing roof diffuse texture for '+p.slug);
  assert.ok(Array.isArray(p.polygon)&&p.polygon.length>=3,'Valid polygon required for '+p.slug);
  for(const pt of p.polygon){
    assert.ok(Array.isArray(pt)&&pt.length===2&&Number.isFinite(pt[0])&&Number.isFinite(pt[1]),'Finite polygon vertex in '+p.slug);
  }
  assert.ok(p.w>0&&p.l>0&&p.area>0,'Positive dimensions for '+p.slug);
  assert.match(p.specs.wall,/^#[0-9a-f]{6}$/i,'Valid wall hex for '+p.slug);
  assert.match(p.specs.roof,/^#[0-9a-f]{6}$/i,'Valid roof hex for '+p.slug);

  const mEntry=manifestBySlug.get(p.slug);
  assert.ok(mEntry,'Manifest entry missing for '+p.slug);
  assert.equal(mEntry.glb,p.glb,'Manifest GLB path mismatch for '+p.slug);
  const glbPath=path.join(__dirname,p.glb);
  assert.ok(fs.existsSync(glbPath),'Missing GLB file: '+p.glb);
  assert.equal(fs.statSync(glbPath).size,mEntry.bytes,'GLB size mismatch for '+p.slug);
}

// Validate RealParishSpace coordinate round-trips, fixture containment, and polygon-clipped pews across all 124 parishes.
const defaultFixtures=[[500,170],[200,245],[500,58],[866,130],[700,55],[137,85]];
const testPoints=[...defaultFixtures,[500,500],[500,868],[500,980],[1110,150]];

for(const p of ADCT_PARISHES){
  const space=RealParishSpace.create(p);
  assert.ok(Number.isFinite(space.altarScale)&&space.altarScale>=0.42&&space.altarScale<=1.0,'Bounded altarScale for '+p.slug);
  assert.ok(Number.isFinite(space.shadowExtent)&&space.shadowExtent>=15,'Valid shadowExtent for '+p.slug);
  assert.ok(Number.isFinite(space.cameraScale)&&space.cameraScale>=1,'Valid cameraScale for '+p.slug);

  for(const pt of testPoints){
    const [wx,wz]=RealParishSpace.planToWorld(pt,space);
    assert.ok(Number.isFinite(wx)&&Number.isFinite(wz),'Finite world coords for '+p.slug);
    const [rx,ry]=RealParishSpace.worldToPlan(wx,wz,space);
    const err=Math.hypot(rx-pt[0],ry-pt[1]);
    assert.ok(err<0.05,`Roundtrip error ${err} too high for ${p.slug} at [${pt}]`);
  }

  // A nave wider than its sanctuary must not be read as the sacristy, and the sacristy still must be.
  for(const px of [40,500,960,1000,1110])for(const py of px>960?[60,150,215,300]:[60,320,600,860,960]){
    const [rx,ry]=RealParishSpace.worldToPlan(...RealParishSpace.planToWorld([px,py],space),space);
    assert.ok(Math.hypot(rx-px,ry-py)<0.05,`[${px},${py}] came back as [${rx},${ry}] in ${p.slug}`);
  }

  for(const fx of defaultFixtures){
    const [wx,wz]=RealParishSpace.planToWorld(fx,space);
    assert.ok(RealParishSpace.pointInPolygon(wx,wz,p.polygon),`Fixture [${fx}] outside polygon in ${p.slug}`);
  }

  for(const style of ['aisles','full']){
    const {pews,seats}=RealParishSpace.generatePews(space,style);
    assert.ok(pews.length>=2,'At least 2 pew benches for '+p.slug+' ('+style+')');
    assert.ok(seats.length>=6,'At least 6 seats for '+p.slug+' ('+style+')');
    for(const seat of seats){
      assert.ok(RealParishSpace.pointInPolygon(seat.x,seat.z,p.polygon),`Seat outside polygon in ${p.slug}`);
      const plan=RealParishSpace.worldToPlan(seat.x,seat.z,space),[wx,wz]=RealParishSpace.planToWorld(plan,space);
      assert.ok(plan[0]<=960,`Seat [${seat.x},${seat.z}] read as the sacristy in ${p.slug} (${style})`);
      assert.ok(Math.hypot(wx-seat.x,wz-seat.z)<0.01,`Seat [${seat.x},${seat.z}] came back as [${wx},${wz}] in ${p.slug} (${style})`);
    }
  }
}

// Until its model has loaded, a church with a pair of front towers shows both, at the two front corners.
{
  const scope=vm.createContext({console,setTimeout,THREE:require('./vendor/three.min.js'),RealParishSpace,ADCT_PARISHES,fadingWalls:[]});
  vm.runInContext('const scene=new THREE.Scene();'+fs.readFileSync(path.join(__dirname,'mass-parish-shells.js'),'utf8'),scope);
  const towers=slug=>{
    const p=ADCT_PARISHES.find(q=>q.slug===slug),scene=vm.runInContext('scene',scope),shells=vm.runInContext('RealParishShells',scope);
    shells.select(slug,'exterior');
    const found=[];
    scene.traverse(o=>{if(o.geometry?.type==='BoxGeometry'&&o.geometry.parameters.height>p.specs.eaveH+3)found.push(o.position.x);});
    shells.clear();
    return found.sort((a,b)=>a-b);
  };
  const twin=ADCT_PARISHES.find(p=>p.specs.towerPos==='front_twin'),pair=towers(twin.slug),middle=RealParishSpace.create(twin).naveCenterX;
  assert.equal(pair.length,2,'Two towers for '+twin.slug);
  assert.ok(pair[0]<middle&&pair[1]>middle&&pair[1]-pair[0]>4,'One tower on each side of the front in '+twin.slug);
  assert.equal(towers('green_point_sacred_heart').length,1,'One tower where the church has one');
}

// Validate exported multi-node GLB binaries directly via parseGlbBuffer across diverse church archetypes.
const sampleSlugs=[
  'harare_st_therese_of_lisieux',
  'athlone_st_mary_of_the_angels',
  'fish_hoek_st_john_the_evangelist',
  'bothasig_good_shepherd',
  'constantia_our_lady_of_the_visitation',
  'sea_point_our_lady_of_good_hope'
];
const forbiddenCutawayMats=new Set([
  'Mat_Wood','Mat_Marble','Mat_Altar','Mat_AltarTop','Mat_Cloth','Mat_Ambo','Mat_Tabernacle','Mat_TabernacleStand',
  'Mat_Gold','Mat_Cross','Mat_InsideCross','Mat_Corpus','Mat_Statue','Mat_SanctuaryFloor','Mat_Rail','Mat_Column','Mat_Arch','Mat_Beams'
]);

// Every church: walls to look at on the inside, and nothing baked in where the movable furniture and the people go.
for(const {slug} of ADCT_PARISHES){
  const {json}=parseGlbBuffer(fs.readFileSync(path.join(__dirname,'assets/parishes/glb',slug+'.glb')));
  const inside=new Set(json.nodes.filter(n=>n.name.startsWith('Cutaway_')).flatMap(n=>json.meshes[n.mesh].primitives.map(p=>json.materials[p.material]?.name)));
  for(const mat of ['Mat_Inside','Mat_SanctuaryWall'])assert.ok(inside.has(mat),`${mat} missing inside ${slug}`);
  for(const mat of inside)assert.ok(!forbiddenCutawayMats.has(mat),`${mat} must be stripped inside ${slug}`);
}

for(const slug of sampleSlugs){
  const buf=fs.readFileSync(path.join(__dirname,'assets/parishes/glb',slug+'.glb'));
  const {json,getAccessor}=parseGlbBuffer(buf);
  assert.equal(json.asset.version,'2.0','glTF 2.0 version for '+slug);
  const nodeNames=new Set((json.nodes||[]).map(n=>n.name));
  assert.ok(nodeNames.has('Cutaway_Floor'),'Cutaway_Floor node required in '+slug);
  assert.ok(nodeNames.has('Exterior_Roof'),'Exterior_Roof node required in '+slug);
  assert.ok([...nodeNames].some(n=>n.startsWith('Cutaway_Wall_')),'Cutaway wall split required in '+slug);
  assert.ok([...nodeNames].some(n=>n.startsWith('Exterior_Wall_')),'Exterior wall split required in '+slug);

  let floorMaxY=-Infinity;
  for(const node of json.nodes||[]){
    if(node.mesh===undefined)continue;
    const mesh=json.meshes[node.mesh];
    for(const prim of mesh.primitives){
      const matName=json.materials[prim.material]?.name;
      if(node.name.startsWith('Cutaway_')){
        assert.ok(!forbiddenCutawayMats.has(matName),`Baked static furniture ${matName} must be stripped from ${node.name} in ${slug}`);
      }
      const pos=getAccessor(prim.attributes.POSITION);
      const nrm=getAccessor(prim.attributes.NORMAL);
      const uv=getAccessor(prim.attributes.TEXCOORD_0);
      assert.ok(pos&&pos.length>=9&&pos.length%3===0,'Valid POSITION accessor in '+slug);
      assert.ok(nrm&&nrm.length===pos.length,'Valid NORMAL accessor in '+slug);
      assert.ok(uv&&uv.length===pos.length/3*2,'Valid TEXCOORD_0 accessor in '+slug);
      for(let i=0;i<pos.length;i++){
        assert.ok(Number.isFinite(pos[i])&&Number.isFinite(nrm[i]),'Finite vertex/normal in '+slug);
      }
      if(node.name==='Cutaway_Floor'&&matName==='Mat_Floor'){
        for(let i=1;i<pos.length;i+=3)floorMaxY=Math.max(floorMaxY,pos[i]);
      }
    }
  }
  assert.ok(Math.abs(floorMaxY)<0.05,`Interior floor should rest near Y=0.0 in ${slug}, got ${floorMaxY}`);
}

// Validate pre-generated WebP thumbnails for Generic church + all 124 parishes.
const thumbFiles=['generic',...ADCT_PARISHES.map(p=>p.slug)];
let totalThumbBytes=0;
for(const slug of thumbFiles){
  const thumbPath=path.join(__dirname,'assets/parishes/thumbs',slug+'.webp');
  assert.ok(fs.existsSync(thumbPath),'Missing church thumbnail: '+thumbPath);
  const buf=fs.readFileSync(thumbPath);
  assert.equal(buf.subarray(0,4).toString('ascii'),'RIFF','Invalid WebP RIFF header for '+slug);
  assert.equal(buf.subarray(8,12).toString('ascii'),'WEBP','Invalid WebP signature for '+slug);
  assert.ok(buf.length>=500&&buf.length<=30720,`Thumbnail byte size out of range (${buf.length}) for ${slug}`);
  totalThumbBytes+=buf.length;
}
assert.ok(totalThumbBytes<=2*1024*1024,`Total thumbnail bundle too large: ${totalThumbBytes} bytes`);

console.log(`Validated 124 ADCT parishes, RealParishSpace mappings/pews, 6 multi-node GLB binaries, and ${thumbFiles.length} WebP thumbnails (${(totalThumbBytes/1024).toFixed(1)} KB).`);
