#!/usr/bin/env node
'use strict';

// Fetches open GIS reference measurements for all 124 ADCT parishes:
// 1. City of Cape Town Open Data Portal Layer 11 (2023 LiDAR nDSM BLD_HGHT above ground)
// 2. City of Cape Town Open Data Portal Layer 2 (Photogrammetric 2D footprint & roof MSL elevation)
// 3. OpenStreetMap API v0.6 map.json (building/part footprints, heights, roof tags, Wikipedia/Commons)
// Stores reference-only data under parishes/gis-reference.json and refreshes the model audit.

const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');

const { ADCT_PARISHES } = require('./parishes-adct.js');

const CCT_LIDAR_LAYER_URL = 'https://citymaps.capetown.gov.za/agsext/rest/services/Theme_Based/ODP_SPLIT_12/FeatureServer/11/query';
const CCT_PHOTO_LAYER_URL = 'https://citymaps.capetown.gov.za/agsext/rest/services/Theme_Based/ODP_SPLIT_6/FeatureServer/2/query';
const OSM_MAP_API_URL = 'https://api.openstreetmap.org/api/0.6/map.json';
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const USER_AGENT = 'mass-sim-liturgy-parish-audit/1.0 (+https://github.com/jddcef/mass-sim-liturgy)';
const OUT_GIS_PATH = path.join(__dirname, 'parishes', 'gis-reference.json');

const roundN = (v, n = 2) => (v == null || !Number.isFinite(v)) ? null : Number(v.toFixed(n));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function roundRing(ring) {
  if (!Array.isArray(ring)) return [];
  return ring.map(pt => [roundN(pt[0], 6), roundN(pt[1], 6)]);
}

function isInCapeTownBounds(lat, lon) {
  return Number.isFinite(lat) && Number.isFinite(lon) &&
    lat >= -34.40 && lat <= -33.45 && lon >= 18.25 && lon <= 19.05;
}

function buildCctQueryUrl(lat, lon, radiusDeg = 0.00045) {
  const xmin = (lon - radiusDeg).toFixed(6);
  const ymin = (lat - radiusDeg).toFixed(6);
  const xmax = (lon + radiusDeg).toFixed(6);
  const ymax = (lat + radiusDeg).toFixed(6);
  const params = new URLSearchParams({
    where: '1=1',
    geometry: `${xmin},${ymin},${xmax},${ymax}`,
    geometryType: 'esriGeometryEnvelope',
    spatialRel: 'esriSpatialRelIntersects',
    inSR: '4326',
    outSR: '4326',
    outFields: 'OBJECTID,BLD_HGHT,DATA_SRC,ACQS_PRD,ACQS_MTHD,Shape__Area',
    returnGeometry: 'true',
    f: 'geojson'
  });
  return `${CCT_LIDAR_LAYER_URL}?${params.toString()}`;
}

function buildCctPhotoQueryUrl(lat, lon, radiusDeg = 0.00045) {
  const xmin = (lon - radiusDeg).toFixed(6);
  const ymin = (lat - radiusDeg).toFixed(6);
  const xmax = (lon + radiusDeg).toFixed(6);
  const ymax = (lat + radiusDeg).toFixed(6);
  const params = new URLSearchParams({
    where: '1=1',
    geometry: `${xmin},${ymin},${xmax},${ymax}`,
    geometryType: 'esriGeometryEnvelope',
    spatialRel: 'esriSpatialRelIntersects',
    inSR: '4326',
    outSR: '4326',
    outFields: 'OBJECTID,BLD_HGT,DATA_SRC,ACQS_PRD,ACQS_MTHD,Shape__Area',
    returnGeometry: 'true',
    f: 'geojson'
  });
  return `${CCT_PHOTO_LAYER_URL}?${params.toString()}`;
}

function buildOsmMapUrl(lat, lon, radiusDeg = 0.00055) {
  const minLon = (lon - radiusDeg).toFixed(6);
  const minLat = (lat - radiusDeg).toFixed(6);
  const maxLon = (lon + radiusDeg).toFixed(6);
  const maxLat = (lat + radiusDeg).toFixed(6);
  return `${OSM_MAP_API_URL}?bbox=${minLon},${minLat},${maxLon},${maxLat}`;
}

function buildOverpassQuery(lat, lon, radiusM = 60) {
  const r = Math.max(10, Math.round(Number(radiusM) || 60));
  const la = Number(lat).toFixed(6);
  const lo = Number(lon).toFixed(6);
  return (
    `[out:json][timeout:25];` +
    `(` +
    `way["building"](around:${r},${la},${lo});` +
    `relation["building"](around:${r},${la},${lo});` +
    `way["building:part"](around:${r},${la},${lo});` +
    `);` +
    `out body geom;`
  );
}

function pointInLonLatRing(lon, lat, ring) {
  if (!Array.isArray(ring) || ring.length < 3) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    if (((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-12) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

function approxDistMeters(latA, lonA, latB, lonB) {
  const dLat = (latA - latB) * 111320;
  const dLon = (lonA - lonB) * 111320 * Math.cos(((latA + latB) * 0.5) * Math.PI / 180);
  return Math.hypot(dLat, dLon);
}

function computeRingAreaM2(ring, refLat) {
  if (!Array.isArray(ring) || ring.length < 3) return 0;
  const lon0 = ring[0][0];
  const lat0 = Number.isFinite(refLat) ? refLat : ring[0][1];
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 111320;
  let area2 = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xj = (ring[j][0] - lon0) * kx;
    const yj = (ring[j][1] - lat0) * ky;
    const xi = (ring[i][0] - lon0) * kx;
    const yi = (ring[i][1] - lat0) * ky;
    area2 += xj * yi - xi * yj;
  }
  return roundN(Math.abs(area2) * 0.5, 1);
}

function ringMetrics(ring, refLat, refLon) {
  if (!Array.isArray(ring) || ring.length < 3) {
    return { vertexCount: 0, centroidLat: refLat, centroidLon: refLon, distanceM: Infinity, containsRef: false, areaM2: 0 };
  }
  const last = ring[ring.length - 1];
  const closed = last[0] === ring[0][0] && last[1] === ring[0][1];
  const pts = closed ? ring.slice(0, -1) : ring;
  let sumLon = 0;
  let sumLat = 0;
  for (const pt of pts) {
    sumLon += pt[0];
    sumLat += pt[1];
  }
  const centroidLon = pts.length ? sumLon / pts.length : refLon;
  const centroidLat = pts.length ? sumLat / pts.length : refLat;
  return {
    vertexCount: pts.length,
    centroidLat,
    centroidLon,
    distanceM: approxDistMeters(centroidLat, centroidLon, refLat, refLon),
    containsRef: pointInLonLatRing(refLon, refLat, ring),
    areaM2: computeRingAreaM2(ring, refLat)
  };
}

// A stored outline measured again from a pin that may have moved since it was fetched.
function measurePin(outline, lat, lon) {
  if (!outline || !Array.isArray(outline.ringLonLat) || outline.ringLonLat.length < 3) return outline;
  const m = ringMetrics(outline.ringLonLat, lat, lon);
  return { ...outline, containsPoint: m.containsRef, distanceM: roundN(m.distanceM, 1) };
}

function extractCctRing(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates?.[0])) {
    return geometry.coordinates[0];
  }
  if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates?.[0]?.[0])) {
    return geometry.coordinates[0][0];
  }
  return [];
}

function pickBestCctFeature(geojson, lat, lon) {
  if (!geojson || !Array.isArray(geojson.features) || geojson.features.length === 0) {
    return null;
  }
  const candidates = [];
  for (const feat of geojson.features) {
    const ring = extractCctRing(feat.geometry);
    const props = feat.properties || {};
    const m = ringMetrics(ring, lat, lon);
    const propArea = props.Shape__Area != null && Number.isFinite(Number(props.Shape__Area)) && Number(props.Shape__Area) > 0
      ? roundN(Number(props.Shape__Area), 1)
      : null;
    candidates.push({ feat, props, ring, ...m, resolvedAreaM2: propArea ?? m.areaM2 });
  }
  candidates.sort((a, b) => {
    if (a.containsRef !== b.containsRef) return a.containsRef ? -1 : 1;
    return a.distanceM - b.distanceM;
  });
  return candidates[0] || null;
}

function parseCctResponse(geojson, lat, lon) {
  const best = pickBestCctFeature(geojson, lat, lon);
  if (!best) return null;
  const rawHeight = best.props.BLD_HGHT;
  const lidarHeightM = rawHeight != null && rawHeight !== '' && Number.isFinite(Number(rawHeight))
    ? roundN(Number(rawHeight), 2)
    : null;
  return {
    objectId: best.props.OBJECTID ?? best.feat.id ?? null,
    lidarHeightM,
    areaM2: best.resolvedAreaM2,
    dataSource: best.props.DATA_SRC || null,
    acquisitionPeriod: best.props.ACQS_PRD != null ? String(best.props.ACQS_PRD) : null,
    acquisitionMethod: best.props.ACQS_MTHD || null,
    vertexCount: best.vertexCount,
    containsPoint: best.containsRef,
    distanceM: roundN(best.distanceM, 1),
    ringLonLat: roundRing(best.ring)
  };
}

function parseCctPhotoResponse(geojson, lat, lon) {
  const best = pickBestCctFeature(geojson, lat, lon);
  if (!best) return null;
  // Layer 2 BLD_HGT is roof elevation above mean sea level (MSL), NOT height above ground.
  const rawElev = best.props.BLD_HGT;
  const roofElevMslM = rawElev != null && rawElev !== '' && Number.isFinite(Number(rawElev))
    ? roundN(Number(rawElev), 2)
    : null;
  return {
    objectId: best.props.OBJECTID ?? best.feat.id ?? null,
    roofElevMslM,
    areaM2: best.resolvedAreaM2,
    acquisitionPeriod: best.props.ACQS_PRD != null ? String(best.props.ACQS_PRD) : null,
    acquisitionMethod: best.props.ACQS_MTHD || null,
    vertexCount: best.vertexCount,
    containsPoint: best.containsRef,
    distanceM: roundN(best.distanceM, 1),
    ringLonLat: roundRing(best.ring)
  };
}

function parseMeters(val) {
  if (val == null) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? roundN(val, 2) : null;
  const m = String(val).trim().match(/^(-?\d+(?:\.\d+)?)\s*(?:m|meter|meters|metre|metres)?$/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? roundN(n, 2) : null;
}

function parseLevels(val) {
  if (val == null) return null;
  const n = Number(String(val).trim());
  return Number.isFinite(n) ? n : null;
}

function isChurchLikeTags(tags) {
  if (!tags) return false;
  const bTag = String(tags.building || '').toLowerCase();
  const amenity = String(tags.amenity || '').toLowerCase();
  const denom = String(tags.denomination || '').toLowerCase();
  return ['church', 'cathedral', 'chapel', 'religious'].includes(bTag) ||
    amenity === 'place_of_worship' ||
    denom === 'catholic';
}

function formatOsmResult(best, parts) {
  const tags = best.el.tags || {};
  let heightM = parseMeters(tags.height || tags['building:height']);
  if (heightM == null && parts.length) {
    const partHeights = parts
      .map(p => parseMeters(p.tags?.height || p.tags?.['building:height']))
      .filter(v => v != null);
    if (partHeights.length) heightM = Math.max(...partHeights);
  }
  return {
    osmId: best.el.id ?? null,
    osmType: best.el.type || null,
    name: tags.name || null,
    building: tags.building || tags['building:part'] || null,
    amenity: tags.amenity || null,
    denomination: tags.denomination || null,
    heightM,
    levels: parseLevels(tags['building:levels']),
    roofShape: tags['roof:shape'] || null,
    roofHeightM: parseMeters(tags['roof:height']),
    roofMaterial: tags['roof:material'] || null,
    roofColour: tags['roof:colour'] || tags['roof:color'] || null,
    wallColour: tags['building:colour'] || tags['building:color'] || null,
    wallMaterial: tags['building:material'] || null,
    wikidata: tags.wikidata || null,
    wikipedia: tags.wikipedia || null,
    wikimediaCommons: tags.wikimedia_commons || null,
    addrStreet: tags['addr:street'] || null,
    partCount: parts.length,
    vertexCount: best.vertexCount,
    areaM2: best.areaM2,
    containsPoint: best.containsRef,
    distanceM: roundN(best.distanceM, 1),
    ringLonLat: roundRing(best.ring)
  };
}

function parseOsmMapResponse(json, lat, lon) {
  if (!json || !Array.isArray(json.elements) || json.elements.length === 0) {
    return null;
  }
  const nodeMap = new Map();
  const wayMap = new Map();
  for (const el of json.elements) {
    if (el?.type === 'node' && el.id != null && Number.isFinite(el.lon) && Number.isFinite(el.lat)) {
      nodeMap.set(el.id, [el.lon, el.lat]);
    } else if (el?.type === 'way' && el.id != null) {
      wayMap.set(el.id, el);
    }
  }

  const resolveWayRing = way => {
    if (!way || !Array.isArray(way.nodes)) return [];
    const pts = [];
    for (const nid of way.nodes) {
      const pt = nodeMap.get(nid);
      if (pt) pts.push(pt);
    }
    return pts;
  };

  const resolveElementRing = el => {
    if (el.type === 'way') return resolveWayRing(el);
    if (el.type === 'relation' && Array.isArray(el.members)) {
      const outerMem = el.members.find(m => m.type === 'way' && m.role === 'outer' && wayMap.has(m.ref)) ||
        el.members.find(m => m.type === 'way' && wayMap.has(m.ref));
      if (outerMem) return resolveWayRing(wayMap.get(outerMem.ref));
    }
    return [];
  };

  const tagged = json.elements.filter(el => el && el.tags && (el.type === 'way' || el.type === 'relation'));
  const buildings = tagged.filter(el => el.tags.building);
  const parts = tagged.filter(el => el.tags['building:part']);
  const pool = buildings.length ? buildings : parts;
  if (!pool.length) return null;

  const scored = pool.map(el => {
    const ring = resolveElementRing(el);
    const m = ringMetrics(ring, lat, lon);
    return { el, ring, isChurchTag: isChurchLikeTags(el.tags), ...m };
  }).filter(item => item.ring.length >= 3);

  if (!scored.length) return null;
  scored.sort((a, b) => {
    if (a.containsRef !== b.containsRef) return a.containsRef ? -1 : 1;
    if (a.isChurchTag !== b.isChurchTag) return a.isChurchTag ? -1 : 1;
    return a.distanceM - b.distanceM;
  });
  return formatOsmResult(scored[0], parts);
}

function extractOverpassRing(el) {
  if (!el) return [];
  if (Array.isArray(el.geometry)) {
    return el.geometry.map(pt => [pt.lon, pt.lat]);
  }
  if (Array.isArray(el.members)) {
    const outer = el.members.find(m => m.role === 'outer' && Array.isArray(m.geometry)) ||
      el.members.find(m => Array.isArray(m.geometry));
    if (outer) return outer.geometry.map(pt => [pt.lon, pt.lat]);
  }
  return [];
}

function parseOverpassResponse(json, lat, lon) {
  if (!json || !Array.isArray(json.elements) || json.elements.length === 0) {
    return null;
  }
  const elements = json.elements.filter(el => el && el.tags);
  if (!elements.length) return null;

  const buildings = elements.filter(el => el.tags.building);
  const parts = elements.filter(el => el.tags['building:part']);
  const pool = buildings.length ? buildings : parts;

  const scored = pool.map(el => {
    const ring = extractOverpassRing(el);
    const m = ringMetrics(ring, lat, lon);
    return { el, ring, isChurchTag: isChurchLikeTags(el.tags), ...m };
  });

  scored.sort((a, b) => {
    if (a.containsRef !== b.containsRef) return a.containsRef ? -1 : 1;
    if (a.isChurchTag !== b.isChurchTag) return a.isChurchTag ? -1 : 1;
    return a.distanceM - b.distanceM;
  });

  const best = scored[0];
  return best ? formatOsmResult(best, parts) : null;
}

function summarizeGisMatch(parish, cctMatch, osmMatch, cctPhotoMatch = null) {
  const s = parish.specs || {};
  const eaveH = Number(s.eaveH) || 0;
  const ridgeH = Number(s.ridgeH) || 0;
  const midH = (eaveH + ridgeH) * 0.5;
  const cctLidarHeightM = cctMatch?.lidarHeightM ?? null;
  const cctLidarAreaM2 = cctMatch?.areaM2 ?? null;
  const cctPhotoAreaM2 = cctPhotoMatch?.areaM2 ?? null;
  const cctPhotoElevMslM = cctPhotoMatch?.roofElevMslM ?? null;
  const osmHeightM = osmMatch?.heightM ?? null;
  const osmAreaM2 = osmMatch?.areaM2 ?? null;
  const pinOnBuilding = Boolean(cctMatch?.containsPoint || cctPhotoMatch?.containsPoint || osmMatch?.containsPoint);
  const areaRatioCct = cctMatch?.containsPoint && cctLidarAreaM2 && parish.area > 0
    ? roundN(cctLidarAreaM2 / parish.area, 2)
    : null;
  return {
    cctLidarHeightM,
    cctLidarAreaM2,
    cctPhotoAreaM2,
    cctPhotoElevMslM,
    osmHeightM,
    osmAreaM2,
    deltaMidM: cctLidarHeightM != null ? roundN(cctLidarHeightM - midH, 2) : null,
    deltaRidgeM: cctLidarHeightM != null ? roundN(cctLidarHeightM - ridgeH, 2) : null,
    osmDeltaRidgeM: osmHeightM != null ? roundN(osmHeightM - ridgeH, 2) : null,
    areaRatioCct,
    pinOnBuilding,
    hasBetterFootprintCandidate:
      parish.source === 'satellite_segmentation' &&
      ((cctMatch != null && cctMatch.vertexCount >= 4) ||
       (cctPhotoMatch != null && cctPhotoMatch.vertexCount >= 4) ||
       (osmMatch != null && osmMatch.vertexCount >= 4))
  };
}

function requestJsonOnce(url, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        family: 4,
        timeout: timeoutMs,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json'
        }
      },
      res => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode >= 400) {
            const err = new Error(`HTTP ${res.statusCode}`);
            err.statusCode = res.statusCode;
            return reject(err);
          }
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(new Error(`Invalid JSON: ${e.message}`));
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('Request timeout'));
    });
    req.on('error', reject);
  });
}

async function requestJson(url, timeoutMs = 15000, retries = 1) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await requestJsonOnce(url, timeoutMs);
    } catch (err) {
      lastErr = err;
      const transient = !err.statusCode || err.statusCode === 429 || err.statusCode >= 500;
      if (!transient || attempt >= retries) throw err;
      await sleep(1500 * (attempt + 1));
    }
  }
  throw lastErr;
}

function parseCliArgs(argv) {
  const opts = {
    slug: null,
    resume: false,
    delayMs: 250,
    concurrency: 3,
    cct: true,
    cctPhoto: true,
    osm: true
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--slug' && argv[i + 1]) opts.slug = argv[++i];
    else if (arg === '--resume') opts.resume = true;
    else if (arg === '--delay-ms' && argv[i + 1]) opts.delayMs = Math.max(0, Number(argv[++i]) || 0);
    else if (arg === '--concurrency' && argv[i + 1]) opts.concurrency = Math.max(1, Math.min(8, Number(argv[++i]) || 3));
    else if (arg === '--no-cct') opts.cct = false;
    else if (arg === '--no-cct-photo') opts.cctPhoto = false;
    else if (arg === '--no-osm') opts.osm = false;
  }
  return opts;
}

async function fetchOneParish(parish, opts) {
  const errors = [];
  let cct = null;
  let cctPhoto = null;
  let osm = null;
  const inCct = isInCapeTownBounds(parish.lat, parish.lon);

  const tasks = [];
  if (opts.cct && inCct) {
    tasks.push(
      requestJson(buildCctQueryUrl(parish.lat, parish.lon))
        .then(geo => { cct = parseCctResponse(geo, parish.lat, parish.lon); })
        .catch(err => { errors.push(`cct: ${err.message}`); })
    );
  }
  if (opts.cctPhoto && inCct) {
    tasks.push(
      requestJson(buildCctPhotoQueryUrl(parish.lat, parish.lon))
        .then(geo => { cctPhoto = parseCctPhotoResponse(geo, parish.lat, parish.lon); })
        .catch(err => { errors.push(`cctPhoto: ${err.message}`); })
    );
  }
  if (opts.osm) {
    tasks.push(
      requestJson(buildOsmMapUrl(parish.lat, parish.lon))
        .then(data => { osm = parseOsmMapResponse(data, parish.lat, parish.lon); })
        .catch(err => { errors.push(`osm: ${err.message}`); })
    );
  }
  await Promise.all(tasks);

  return {
    slug: parish.slug,
    fetchedAt: new Date().toISOString(),
    inCapeTownBounds: inCct,
    cct,
    cctPhoto,
    osm,
    summary: summarizeGisMatch(parish, cct, osm, cctPhoto),
    errors
  };
}

function saveGisDocument(doc) {
  doc.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(OUT_GIS_PATH), { recursive: true });
  fs.writeFileSync(OUT_GIS_PATH, JSON.stringify(doc, null, 2) + '\n', 'utf8');
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  let existing = {
    schemaVersion: 1,
    attribution: {
      cityOfCapeTownLidar: 'City of Cape Town Open Data Portal — 2023 LiDAR nDSM 2D Building Footprints Low Detail (ODP_SPLIT_12/Layer 11)',
      cityOfCapeTownPhoto: 'City of Cape Town Open Data Portal — Photogrammetric 2D Building Footprints (ODP_SPLIT_6/Layer 2)',
      openStreetMap: 'OpenStreetMap contributors (ODbL) via OSM API v0.6'
    },
    updatedAt: null,
    parishes: {}
  };
  if (opts.resume && fs.existsSync(OUT_GIS_PATH)) {
    try {
      const loaded = JSON.parse(fs.readFileSync(OUT_GIS_PATH, 'utf8'));
      if (loaded && typeof loaded.parishes === 'object') {
        existing.parishes = loaded.parishes;
      }
    } catch (err) {
      console.warn('Could not read existing gis-reference.json for --resume:', err.message);
    }
  }

  const allTargets = opts.slug
    ? ADCT_PARISHES.filter(p => p.slug === opts.slug)
    : ADCT_PARISHES;

  if (!allTargets.length) {
    console.error('No matching parish found.');
    process.exitCode = 1;
    return;
  }

  const queue = allTargets.filter(p => !(opts.resume && !opts.slug && existing.parishes[p.slug]));
  let cursor = 0;
  let done = 0;
  const total = queue.length;

  async function worker() {
    while (cursor < total) {
      const idx = cursor++;
      const parish = queue[idx];
      const rec = await fetchOneParish(parish, opts);
      existing.parishes[parish.slug] = rec;
      done++;
      const errSuffix = rec.errors.length ? ` (errors: ${rec.errors.join('; ')})` : '';
      console.log(
        `[${done}/${total}] ${parish.slug}: ` +
        `cctH=${rec.cct?.lidarHeightM ?? 'n/a'}m (in=${rec.cct?.containsPoint ?? '-'}), ` +
        `photoA=${rec.cctPhoto?.areaM2 ?? 'n/a'}m2, ` +
        `osm=${rec.osm?.building ?? 'n/a'}${errSuffix}`
      );
      if (done % 15 === 0) saveGisDocument(existing);
      if (opts.delayMs > 0 && cursor < total) await sleep(opts.delayMs);
    }
  }

  const workers = Array.from({ length: Math.min(opts.concurrency, Math.max(1, total)) }, () => worker());
  await Promise.all(workers);

  saveGisDocument(existing);
  console.log(`Saved ${Object.keys(existing.parishes).length} records to ${path.relative(process.cwd(), OUT_GIS_PATH)}.`);

  require('./audit-parish-models.cjs').runAudit(); // here, because the audit itself loads measurePin from this file
}

if (require.main === module) {
  main().catch(err => {
    console.error(err);
    process.exitCode = 1;
  });
}

module.exports = {
  CCT_LIDAR_LAYER_URL,
  CCT_PHOTO_LAYER_URL,
  OSM_MAP_API_URL,
  OVERPASS_URL,
  isInCapeTownBounds,
  buildCctQueryUrl,
  buildCctPhotoQueryUrl,
  buildOsmMapUrl,
  buildOverpassQuery,
  computeRingAreaM2,
  measurePin,
  parseCctResponse,
  parseCctPhotoResponse,
  parseOsmMapResponse,
  parseOverpassResponse,
  summarizeGisMatch,
  parseCliArgs
};
