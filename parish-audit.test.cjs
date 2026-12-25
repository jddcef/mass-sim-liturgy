'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { ADCT_PARISHES } = require('./parishes-adct.js');
const {
  FLAG_INFO,
  computePolygonSkew,
  inspectGlbGeometry,
  evaluateParish,
  buildReferenceLinks,
  runAudit
} = require('./audit-parish-models.cjs');
const { parseGlbBuffer } = require('./mass-gltf-loader.js');
const {
  isInCapeTownBounds,
  buildCctQueryUrl,
  buildCctPhotoQueryUrl,
  buildOsmMapUrl,
  buildOverpassQuery,
  measurePin,
  parseCctResponse,
  parseCctPhotoResponse,
  parseOsmMapResponse,
  parseOverpassResponse,
  summarizeGisMatch
} = require('./fetch-parish-gis-reference.cjs');

process.chdir(__dirname);

// 1. Validate audit pipeline outputs & expected geometric defect detections.
const audit = runAudit({ writeFiles: false, silent: true });
assert.equal(audit.schemaVersion, 1);
assert.equal(audit.summary.totalChurches, 124);
assert.equal(audit.parishes.length, 124);

const bySlug = new Map(audit.parishes.map(p => [p.slug, p]));

// Every axis-built roof must run along its walls. Turning the Cathedral back must be noticed; a hip roof may stay.
const slugsWith = flag => audit.parishes.filter(p => p.flags.includes(flag)).map(p => p.slug);
assert.deepEqual(slugsWith('skewed-axis'), []);
const cathedralParish = ADCT_PARISHES.find(p => p.slug === 'cathedral_st_mary_of_the_flight_into_egypt');
const [turnCos, turnSin] = [Math.cos(0.39), Math.sin(0.39)];
const turned = {
  ...cathedralParish,
  polygon: cathedralParish.polygon.map(([x, z]) => [x * turnCos - z * turnSin, x * turnSin + z * turnCos])
};
const cathedralGlb = fs.readFileSync(cathedralParish.glb);
assert.ok(evaluateParish(turned, cathedralGlb, null, null).flags.includes('skewed-axis'));
const turnedHip = { ...turned, specs: { ...turned.specs, roofType: 'hip' } };
assert.ok(!evaluateParish(turnedHip, cathedralGlb, null, null).flags.includes('skewed-axis'));

// No window or door may hang in the air. Lifting Delft's glass 30 m in memory must be noticed.
assert.deepEqual(slugsWith('detached-detail'), []);

// Lift Woodstock's seated cross by 2 m in memory: the detector must notice.
const woodstock = ADCT_PARISHES.find(p => p.slug === 'woodstock_st_agnes');
const woodstockGlb = Uint8Array.from(fs.readFileSync(woodstock.glb));
assert.equal(inspectGlbGeometry(woodstockGlb.buffer, woodstock.polygon).floatingCrosses.length, 0);
const { json: glbJson } = parseGlbBuffer(woodstockGlb.buffer);
const crossPrim = glbJson.meshes.flatMap(m => m.primitives).find(p => glbJson.materials[p.material].name === 'Mat_Cross');
const crossAcc = glbJson.accessors[crossPrim.attributes.POSITION];
const binStart = 20 + new DataView(woodstockGlb.buffer).getUint32(12, true) + 8;
const crossStart = binStart + glbJson.bufferViews[crossAcc.bufferView].byteOffset + (crossAcc.byteOffset || 0);
const glbView = new DataView(woodstockGlb.buffer);
for (let i = 0; i < crossAcc.count; i++) {
  const at = crossStart + i * 12 + 4;
  glbView.setFloat32(at, glbView.getFloat32(at, true) + 2, true);
}
const lifted = inspectGlbGeometry(woodstockGlb.buffer, woodstock.polygon).floatingCrosses;
assert.equal(lifted.length, 1, 'A cross 2 m above the ridge must be flagged');
assert.ok(Math.abs(lifted[0].gap - 2) < 0.15, `Expected a gap near 2 m, got ${lifted[0].gap}`);

const delft = ADCT_PARISHES.find(p => p.slug === 'delft_jubilee_church_of_st_lawrence');
const delftGlb = Uint8Array.from(fs.readFileSync(delft.glb));
const delftJson = parseGlbBuffer(delftGlb.buffer).json;
const delftBin = 20 + new DataView(delftGlb.buffer).getUint32(12, true) + 8;
const delftView = new DataView(delftGlb.buffer);
for (const prim of delftJson.meshes.filter(m => m.name.startsWith('Exterior_')).flatMap(m => m.primitives)) {
  if (delftJson.materials[prim.material].name !== 'Mat_Glass') continue;
  const acc = delftJson.accessors[prim.attributes.POSITION];
  const start = delftBin + delftJson.bufferViews[acc.bufferView].byteOffset + (acc.byteOffset || 0);
  for (let i = 0; i < acc.count; i++) delftView.setFloat32(start + i * 12 + 4, delftView.getFloat32(start + i * 12 + 4, true) + 30, true);
}
assert.ok(inspectGlbGeometry(delftGlb.buffer, delft.polygon).detachedDetails > 20);

// Two towers put two crosses in one primitive; both must be judged separately.
assert.equal(bySlug.get('wynberg_corpus_christi').glbMetrics.crossCount, 2);

const bredasdorp = bySlug.get('bredasdorp');
assert.ok(bredasdorp.flags.includes('default-fallback-rect'), 'bredasdorp should be flagged as default-fallback-rect');
assert.equal(bredasdorp.priority, 'high');

const durbanville = bySlug.get('durbanville_our_lady_of_perpetual_help');
assert.ok(!durbanville.flags.includes('floating-cross'), 'durbanville_our_lady_of_perpetual_help spire cross must not trigger floating-cross');

// Pure polygon skew & link helpers
const axisRectSkew = computePolygonSkew([[-5, -10], [5, -10], [5, 10], [-5, 10]]);
assert.equal(Math.abs(axisRectSkew.skewDeg), 0);
const links = buildReferenceLinks(-33.928317, 18.419447, -20);
assert.match(links.googleEarth3d, /https:\/\/earth\.google\.com\/web\/@-33\.928317,18\.419447,.*,340h,55t,0r/);
assert.match(links.googleStreetView, /viewpoint=-33\.928317,18\.419447/);
assert.ok(Object.keys(FLAG_INFO).length >= 10);

// 2. Verify generated parishes/model-audit.json & parishes/model-audit-data.js match.
const diskJson = JSON.parse(fs.readFileSync('parishes/model-audit.json', 'utf8'));
assert.equal(diskJson.summary.totalChurches, 124);
assert.ok(diskJson.summary.withGisReference > 0, 'model-audit.json must include live GIS reference counts');
const sandbox = { window: {} };
const jsText = fs.readFileSync('parishes/model-audit-data.js', 'utf8');
assert.ok(Buffer.byteLength(jsText) < 500 * 1024, 'model-audit-data.js must stay compact (<500 KB)');
vm.runInNewContext(jsText, sandbox);
assert.equal(sandbox.window.PARISH_MODEL_AUDIT.summary.totalChurches, 124);
assert.equal(
  JSON.stringify(sandbox.window.PARISH_MODEL_AUDIT.parishes.map(p => p.slug)),
  JSON.stringify(diskJson.parishes.map(p => p.slug))
);
assert.ok(fs.existsSync('parishes/MODEL-AUDIT.md'));

// The saved audit must describe the GLBs in the repository, not an earlier export.
assert.equal(
  JSON.stringify(audit.parishes),
  JSON.stringify(diskJson.parishes),
  'parishes/model-audit.json is out of date: run node audit-parish-models.cjs'
);
assert.deepEqual(
  audit.parishes.filter(p => p.flags.includes('floating-cross')).map(p => p.slug),
  [],
  'Roof crosses must touch the church: run python export-adct-parishes.py --reseat-crosses'
);
const grassyPark = audit.parishes.find(p => p.slug === 'grassy_park_our_lady_queen_of_peace');
assert.equal(grassyPark.glbMetrics.crossCount, 2, 'Grassy Park has a cross and a hung bell');

// A nearby outline is only a footprint candidate when it can be the right church.
const candidateGrade = slug => audit.parishes.find(p => p.slug === slug).gis.footprintCandidate;
const gisParishes = JSON.parse(fs.readFileSync('parishes/gis-reference.json', 'utf8')).parishes;
const paarl = ADCT_PARISHES.find(p => p.slug === 'paarl_st_augustine');
assert.equal(paarl.source, 'osm_building', 'The confirmed outline is in use');
assert.equal(
  evaluateParish({ ...paarl, source: 'satellite_segmentation' }, fs.readFileSync(paarl.glb), null, gisParishes[paarl.slug]).gis.footprintCandidate,
  'confirmed'
);
assert.equal(candidateGrade('makhaza_all_saints'), 'unconfirmed');

// Whether a pin is on the building is measured from where the pin is now, not from where it was when the map was read.
const inside = measurePin(gisParishes[paarl.slug].osm, paarl.lat, paarl.lon);
assert.equal(inside.containsPoint, true);
assert.ok(inside.distanceM < gisParishes[paarl.slug].osm.distanceM, 'The pin has moved to the middle of the outline');
const pinned = pin => evaluateParish({ ...paarl, ...pin }, fs.readFileSync(paarl.glb), null, gisParishes[paarl.slug]);
assert.equal(pinned({}).gis.pinOnBuilding, true);
assert.equal(pinned({ lat: paarl.lat + 0.001 }).gis.pinOnBuilding, false);
assert.ok(pinned({ lat: paarl.lat + 0.001 }).flags.includes('pin-off-building'));
assert.ok(!pinned({ lat: paarl.lat + 0.001, source: 'satellite_traced' }).flags.includes('pin-off-building'));
assert.equal(candidateGrade('bredasdorp'), 'rejected', 'Anglican church 44 m away');
assert.equal(candidateGrade('wallacedene_st_elizabeth'), 'rejected', '6.5 m2 structure beside the pin');
assert.deepEqual(
  audit.parishes.filter(p => p.flags.includes('other-denomination-building')).map(p => p.slug),
  [],
  'Known shared buildings are not flagged'
);
const franschhoek = { ...ADCT_PARISHES.find(p => p.slug === 'franschhoek'), venue: undefined };
const franschhoekGis = JSON.parse(fs.readFileSync('parishes/gis-reference.json', 'utf8')).parishes.franschhoek;
assert.ok(
  evaluateParish(franschhoek, fs.readFileSync(franschhoek.glb), null, franschhoekGis).flags.includes('other-denomination-building'),
  'The same pin is flagged when no shared building is recorded'
);

// Parishes without their own church: the catalog must carry the recorded venue.
const shared = JSON.parse(fs.readFileSync('parishes/shared-buildings.json', 'utf8')).parishes;
assert.deepEqual(Object.fromEntries(ADCT_PARISHES.filter(p => p.venue).map(p => [p.slug, p.venue])), shared);
assert.equal(bySlug.get('caledon').priority, 'low');

// 3. Validate parishes/model-overrides.json & parishes/gis-reference.json schema & slugs.
const adctSlugs = new Set(ADCT_PARISHES.map(p => p.slug));
const overridesDoc = JSON.parse(fs.readFileSync('parishes/model-overrides.json', 'utf8'));
assert.equal(overridesDoc.schemaVersion, 1);
assert.equal(typeof overridesDoc.overrides, 'object');
for (const slug of Object.keys(overridesDoc.overrides)) {
  assert.ok(adctSlugs.has(slug), `Unknown slug in model-overrides.json: ${slug}`);
}

const gisDoc = JSON.parse(fs.readFileSync('parishes/gis-reference.json', 'utf8'));
assert.equal(gisDoc.schemaVersion, 1);
assert.equal(Object.keys(gisDoc.parishes).length, 124, 'gis-reference.json must cover all 124 parishes');

// 4. Test fetch-parish-gis-reference.cjs pure helpers offline with mocked payloads.
assert.equal(isInCapeTownBounds(-33.928317, 18.419447), true);
assert.equal(isInCapeTownBounds(-34.535028, 20.039857), false); // Bredasdorp outside CCT metro

const cctUrl = buildCctQueryUrl(-33.928317, 18.419447);
assert.ok(cctUrl.includes('FeatureServer/11/query'));
assert.ok(cctUrl.includes('BLD_HGHT'));
assert.ok(cctUrl.includes('f=geojson'));

const photoUrl = buildCctPhotoQueryUrl(-33.928317, 18.419447);
assert.ok(photoUrl.includes('ODP_SPLIT_6/FeatureServer/2/query'));
assert.ok(photoUrl.includes('BLD_HGT'));

const osmUrl = buildOsmMapUrl(-33.928317, 18.419447);
assert.ok(osmUrl.includes('api.openstreetmap.org/api/0.6/map.json?bbox='));

const opQuery = buildOverpassQuery(-33.928317, 18.419447, 60);
assert.ok(opQuery.includes('way["building"](around:60,-33.928317,18.419447)'));
assert.ok(opQuery.includes('way["building:part"]'));

const mockCctGeojson = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        OBJECTID: 42,
        BLD_HGHT: 14.85,
        DATA_SRC: '2023 LiDAR nDSM',
        ACQS_PRD: '2023',
        ACQS_MTHD: 'LiDAR',
        Shape__Area: 825.4
      },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [18.4192, -33.9281],
          [18.4197, -33.9281],
          [18.4197, -33.9285],
          [18.4192, -33.9285],
          [18.4192, -33.9281]
        ]]
      }
    }
  ]
};
const cctMatch = parseCctResponse(mockCctGeojson, -33.928317, 18.419447);
assert.equal(cctMatch.objectId, 42);
assert.equal(cctMatch.lidarHeightM, 14.85);
assert.equal(cctMatch.areaM2, 825.4);
assert.equal(cctMatch.vertexCount, 4);
assert.equal(cctMatch.containsPoint, true);

const mockPhotoGeojson = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        OBJECTID: 162945,
        BLD_HGT: 33.63,
        ACQS_PRD: 201312,
        ACQS_MTHD: 'Photogrammetry',
        Shape__Area: 755.0
      },
      geometry: mockCctGeojson.features[0].geometry
    }
  ]
};
const photoMatch = parseCctPhotoResponse(mockPhotoGeojson, -33.928317, 18.419447);
assert.equal(photoMatch.objectId, 162945);
assert.equal(photoMatch.roofElevMslM, 33.63);
assert.equal(photoMatch.lidarHeightM, undefined, 'Layer 2 MSL elevation must never populate lidarHeightM');
assert.equal(photoMatch.areaM2, 755.0);

const mockOsmMapJson = {
  elements: [
    { type: 'node', id: 1, lat: -33.9281, lon: 18.4192 },
    { type: 'node', id: 2, lat: -33.9281, lon: 18.4197 },
    { type: 'node', id: 3, lat: -33.9285, lon: 18.4197 },
    { type: 'node', id: 4, lat: -33.9285, lon: 18.4192 },
    {
      type: 'way',
      id: 203357878,
      nodes: [1, 2, 3, 4, 1],
      tags: {
        amenity: 'place_of_worship',
        building: 'yes',
        denomination: 'catholic',
        name: "St Mary's Cathedral",
        wikipedia: "en:St. Mary's Cathedral, Cape Town",
        wikimedia_commons: "Category:St Mary's Cathedral, Cape Town"
      }
    }
  ]
};
const osmV06 = parseOsmMapResponse(mockOsmMapJson, -33.928317, 18.419447);
assert.equal(osmV06.osmId, 203357878);
assert.equal(osmV06.wikimediaCommons, "Category:St Mary's Cathedral, Cape Town");
assert.equal(osmV06.wikipedia, "en:St. Mary's Cathedral, Cape Town");
assert.equal(osmV06.containsPoint, true);
assert.ok(osmV06.areaM2 > 1500);

const mockOverpassJson = {
  elements: [
    {
      type: 'way',
      id: 1001,
      tags: {
        building: 'cathedral',
        name: "St Mary's Cathedral",
        height: '16.2 m',
        'roof:shape': 'gabled',
        'roof:material': 'metal',
        'building:colour': '#f0ead8'
      },
      geometry: [
        { lat: -33.9281, lon: 18.4192 },
        { lat: -33.9281, lon: 18.4197 },
        { lat: -33.9285, lon: 18.4197 },
        { lat: -33.9285, lon: 18.4192 },
        { lat: -33.9281, lon: 18.4192 }
      ]
    },
    {
      type: 'way',
      id: 1002,
      tags: { 'building:part': 'roof', height: '16.2' },
      geometry: []
    }
  ]
};
const osmMatch = parseOverpassResponse(mockOverpassJson, -33.928317, 18.419447);
assert.equal(osmMatch.osmId, 1001);
assert.equal(osmMatch.building, 'cathedral');
assert.equal(osmMatch.heightM, 16.2);
assert.equal(osmMatch.roofShape, 'gabled');
assert.equal(osmMatch.partCount, 1);

const cathedral = ADCT_PARISHES.find(p => p.slug === 'cathedral_st_mary_of_the_flight_into_egypt');
const summary = summarizeGisMatch(cathedral, cctMatch, osmMatch, photoMatch);
assert.equal(summary.cctLidarHeightM, 14.85);
assert.equal(summary.cctPhotoElevMslM, 33.63);
assert.equal(summary.osmHeightM, 16.2);
assert.equal(summary.deltaRidgeM, -1.15);
assert.equal(summary.pinOnBuilding, true);

const satParish = ADCT_PARISHES.find(p => p.slug === 'bredasdorp');
assert.equal(summarizeGisMatch(satParish, null, osmMatch).hasBetterFootprintCandidate, true);

// 5. Verify parish-audit.html assets & parish-audit.js safety conventions.
const auditHtml = fs.readFileSync('parish-audit.html', 'utf8');
for (const match of auditHtml.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const asset = match[1];
  assert.ok(!/^https?:/.test(asset), `parish-audit.html asset must stay local: ${asset}`);
  assert.ok(fs.existsSync(asset), `parish-audit.html references missing file: ${asset}`);
}
for (const match of auditHtml.matchAll(/<script\b([^>]*)src="([^"]+)"([^>]*)>/g)) {
  assert.ok(!/type\s*=\s*["']module/.test(match[1] + match[3]), 'parish-audit.html must use classic scripts only');
}
const auditJs = fs.readFileSync('parish-audit.js', 'utf8');
assert.doesNotMatch(auditJs, /\binnerHTML\b/, 'parish-audit.js must not use innerHTML');

console.log('Validated parish model audit pipeline, GIS parsers, overrides schema, and workbench assets.');

