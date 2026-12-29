#!/usr/bin/env node
'use strict';

// Local geometric, footprint, and metadata auditor for all 124 ADCT church models.
// Produces supplementary reference artifacts under parishes/ without mutating game assets.

const fs = require('node:fs');
const path = require('node:path');

const { ADCT_PARISHES } = require('./parishes-adct.js');
const { RealParishSpace } = require('./mass-parish-space.js');
const { parseGlbBuffer } = require('./mass-gltf-loader.js');
const { measurePin } = require('./fetch-parish-gis-reference.cjs');

const REPO_ROOT = __dirname;
const MANIFEST_PATH = path.join(REPO_ROOT, 'assets', 'parishes', 'manifest.json');
const PARISHES_DIR = path.join(REPO_ROOT, 'parishes');
const GIS_REF_PATH = path.join(PARISHES_DIR, 'gis-reference.json');
const OVERRIDES_PATH = path.join(PARISHES_DIR, 'model-overrides.json');
const OUT_AUDIT_JSON = path.join(PARISHES_DIR, 'model-audit.json');
const OUT_AUDIT_JS = path.join(PARISHES_DIR, 'model-audit-data.js');
const OUT_AUDIT_MD = path.join(PARISHES_DIR, 'MODEL-AUDIT.md');

const FLAG_INFO = {
  'default-fallback-rect': {
    label: 'Default 9.96x22.02m fallback rect',
    severity: 'high',
    description: 'Uses generic ~9.96m x 22.02m rectangular fallback footprint instead of mapped building outline.'
  },
  'skewed-axis': {
    label: 'Skewed polygon axis (>5 deg)',
    severity: 'high',
    description: 'Footprint edges are rotated >5 deg relative to local X/Z axes; axis-aligned roof generators slice diagonally.'
  },
  'floating-cross': {
    label: 'Floating / detached cross',
    severity: 'high',
    description: 'Mat_Cross primitive (or a Mat_Gold bell with no belfry above it) sits >0.25m above or completely off supporting roof/tower geometry.'
  },
  'detached-detail': {
    severity: 'high',
    description: 'Windows or doors more than 0.6 m from any wall: a wall is missing or a detail was placed off the facade.'
  },
  'other-denomination-building': {
    label: "Pin on another denomination's church",
    severity: 'high',
    description: 'Parish pin falls inside a building OpenStreetMap tags as a non-Catholic church; the pin or footprint is probably wrong.'
  },
  'bbox-center-outside': {
    label: 'BBox center outside polygon',
    severity: 'high',
    description: 'Concave/U-shaped/L-shaped footprint whose bounding-box midpoint falls outside the building polygon.'
  },
  'satellite-footprint': {
    label: 'Satellite-segmented footprint',
    severity: 'medium',
    description: 'Footprint came from satellite segmentation rather than an OpenStreetMap building outline.'
  },
  'complex-footprint-wings': {
    label: 'Complex / multi-wing footprint',
    severity: 'medium',
    description: 'Low rectangular fill ratio (<0.55); footprint may merge church nave with parish hall or presbytery.'
  },
  'area-outlier': {
    label: 'Area outlier (<120 or >1100 m2)',
    severity: 'medium',
    description: 'Unusually small chapel (<120 m2) or very large footprint (>1100 m2) worth verifying against aerial view.'
  },
  'roof-height-delta': {
    label: 'GLB roof vs ridgeH delta (>2.5m)',
    severity: 'medium',
    description: 'Measured GLB Exterior_Roof peak differs from specs.ridgeH by more than 2.5 m.'
  },
  'lidar-height-delta': {
    label: 'LiDAR height delta (>3.0m)',
    severity: 'medium',
    description: 'City of Cape Town 2023 LiDAR building height (at pin) differs from modeled eave/ridge midpoint by >3.0 m.'
  },
  'lidar-area-mismatch': {
    label: 'LiDAR footprint area mismatch',
    severity: 'medium',
    description: 'City of Cape Town 2023 LiDAR building area differs by >45% or <0.65x from modeled polygon area (missing wing or merged hall).'
  },
  'pin-off-building': {
    label: 'Pin not inside mapped building',
    severity: 'medium',
    description: 'Parish lat/lon falls outside all returned CCT LiDAR, CCT Photogrammetry, and OSM building polygons.'
  },
  'default-bearing-90': {
    label: 'Default bearing = 90 deg',
    severity: 'low',
    description: 'Bearing is exactly 90.0 deg (common on unoriented fallback footprints; verify sanctuary/entrance direction).'
  },
  'simple-rect-footprint': {
    label: '4-vertex rectangular footprint',
    severity: 'low',
    description: 'Footprint has <=4 vertices; check whether real building has apses, transepts, or side wings.'
  },
  'missing-interior-colors': {
    label: 'Missing interior colors',
    severity: 'low',
    description: 'No interior wood/glass/floor/ceiling palette extracted in catalog colors object.'
  }
};

const roundN = (v, n = 2) => (v == null || !Number.isFinite(v)) ? null : Number(v.toFixed(n));

function computePolygonSkew(polygon) {
  let cx = 0;
  let cy = 0;
  let totalLen = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [x0, z0] = polygon[i];
    const [x1, z1] = polygon[(i + 1) % polygon.length];
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.5) continue;
    const ang = Math.atan2(z1 - z0, x1 - x0);
    cx += len * Math.cos(4 * ang);
    cy += len * Math.sin(4 * ang);
    totalLen += len;
  }
  if (!totalLen) return { skewDeg: 0, coherence: 0 };
  const dom4 = Math.atan2(cy, cx);
  const skewDeg = (dom4 / 4) * (180 / Math.PI);
  const coherence = Math.hypot(cx, cy) / totalLen;
  return {
    skewDeg: roundN(skewDeg, 1),
    coherence: roundN(coherence, 2)
  };
}

function pointInTri2D(px, pz, ax, az, bx, bz, cx, cz) {
  const v0x = cx - ax;
  const v0z = cz - az;
  const v1x = bx - ax;
  const v1z = bz - az;
  const v2x = px - ax;
  const v2z = pz - az;
  const d00 = v0x * v0x + v0z * v0z;
  const d01 = v0x * v1x + v0z * v1z;
  const d02 = v0x * v2x + v0z * v2z;
  const d11 = v1x * v1x + v1z * v1z;
  const d12 = v1x * v2x + v1z * v2z;
  const denom = d00 * d11 - d01 * d01;
  if (Math.abs(denom) < 1e-9) return null;
  const inv = 1 / denom;
  const u = (d11 * d02 - d01 * d12) * inv;
  const v = (d00 * d12 - d01 * d02) * inv;
  if (u >= -1e-4 && v >= -1e-4 && u + v <= 1 + 1e-4) {
    return [1 - u - v, v, u];
  }
  return null;
}

const MAX_CROSS_GAP_M = 0.25;
const MAX_DETAIL_GAP_M = 0.6;

// Centres of the separate panes and doors in a primitive (triangles joined by shared corners).
function pieceCentres(pos, idx, count) {
  const parent = new Map();
  const find = k => { while (parent.get(k) !== k) k = parent.get(k); return k; };
  const key = i => { const k = [0, 1, 2].map(a => pos[i * 3 + a].toFixed(2)).join(); if (!parent.has(k)) parent.set(k, k); return k; };
  const at = t => (idx ? idx[t] : t);
  for (let t = 0; t + 2 < count; t += 3) {
    const root = find(key(at(t)));
    parent.set(find(key(at(t + 1))), root);
    parent.set(find(key(at(t + 2))), find(root));
  }
  const boxes = new Map();
  for (const k of parent.keys()) {
    const p = k.split(',').map(Number), root = find(k);
    if (!boxes.has(root)) boxes.set(root, p.map(v => [v, v]));
    boxes.get(root).forEach((r, a) => { r[0] = Math.min(r[0], p[a]); r[1] = Math.max(r[1], p[a]); });
  }
  return [...boxes.values()].map(b => b.map(([lo, hi]) => (lo + hi) / 2));
}

function pointTriangleDistance(p, t) {
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const a = t.slice(0, 3), b = t.slice(3, 6), c = t.slice(6, 9);
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d00 = dot(ab, ab), d01 = dot(ab, ac), d11 = dot(ac, ac), d20 = dot(ap, ab), d21 = dot(ap, ac);
  const den = d00 * d11 - d01 * d01;
  const v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den;
  const gap = (o, e, s) => Math.hypot(...[0, 1, 2].map(i => p[i] - o[i] - e[i] * s));
  if (den > 1e-12 && v >= 0 && w >= 0 && v + w <= 1) return Math.hypot(...[0, 1, 2].map(i => ap[i] - ab[i] * v - ac[i] * w));
  const edge = (o, e) => gap(o, e, Math.max(0, Math.min(1, dot(sub(p, o), e) / (dot(e, e) || 1))));
  return Math.min(edge(a, ab), edge(a, ac), edge(b, sub(c, b)));
}

// One primitive can hold several crosses (one per tower): group points within 1 m on plan.
function splitCrossBoxes(pos) {
  let groups = [];
  for (let i = 0; i + 2 < pos.length; i += 3) {
    const near = groups.filter(g => g.some(k => Math.hypot(pos[i] - pos[k], pos[i + 2] - pos[k + 2]) <= 1));
    groups = groups.filter(g => !near.includes(g)).concat([near.flat().concat(i)]);
  }
  return groups.map(g => {
    const range = axis => [Math.min(...g.map(k => pos[k + axis])), Math.max(...g.map(k => pos[k + axis]))];
    const [x0, x1] = range(0), [minY, maxY] = range(1), [z0, z1] = range(2);
    return { cx: (x0 + x1) * 0.5, cz: (z0 + z1) * 0.5, minY, maxY };
  });
}

function inspectGlbGeometry(glbBuffer, polygon) {
  const { json, getAccessor } = parseGlbBuffer(glbBuffer);
  let roofMaxY = null;
  let wallMaxY = null;
  let towerMaxY = null;
  let totalMaxY = null;

  const supportTris = [];
  const crossPrims = [];
  const wallTris = [];
  const roofTris = [];
  const detailCentres = [];

  for (const node of json.nodes || []) {
    if (node.mesh === undefined || !node.name) continue;
    const mesh = json.meshes?.[node.mesh];
    if (!mesh) continue;
    const isExt = node.name.startsWith('Exterior_');
    const isRoof = node.name === 'Exterior_Roof';
    const isExtWall = node.name.startsWith('Exterior_Wall_');
    const isTower = node.name === 'Exterior_Tower';

    for (const prim of mesh.primitives || []) {
      const matName = json.materials?.[prim.material]?.name || '';
      const pos = getAccessor(prim.attributes?.POSITION);
      if (!pos || pos.length < 9) continue;
      const idx = prim.indices != null ? getAccessor(prim.indices) : null;

      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      let minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], y = pos[i + 1], z = pos[i + 2];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }

      if (isExt) {
        totalMaxY = totalMaxY == null ? maxY : Math.max(totalMaxY, maxY);
      }
      if (isRoof) {
        roofMaxY = roofMaxY == null ? maxY : Math.max(roofMaxY, maxY);
      } else if (isExtWall) {
        wallMaxY = wallMaxY == null ? maxY : Math.max(wallMaxY, maxY);
      } else if (isTower && matName !== 'Mat_Cross' && matName !== 'Mat_Gold') {
        towerMaxY = towerMaxY == null ? maxY : Math.max(towerMaxY, maxY);
      }

      if (isExt && (matName === 'Mat_Cross' || matName === 'Mat_Gold')) {
        for (const box of splitCrossBoxes(pos)) crossPrims.push({ node: node.name, mat: matName, ...box });
      } else if (isExt) {
        const nIdx = idx ? idx.length : pos.length / 3;
        if (matName === 'Mat_Glass' || matName === 'Mat_Entrance') detailCentres.push(...pieceCentres(pos, idx, nIdx));
        const isWallMat = matName === 'Mat_Walls' || matName === 'Mat_Tower';
        for (let t = 0; t + 2 < nIdx; t += 3) {
          const i0 = (idx ? idx[t] : t) * 3;
          const i1 = (idx ? idx[t + 1] : t + 1) * 3;
          const i2 = (idx ? idx[t + 2] : t + 2) * 3;
          supportTris.push([
            pos[i0], pos[i0 + 1], pos[i0 + 2],
            pos[i1], pos[i1 + 1], pos[i1 + 2],
            pos[i2], pos[i2 + 1], pos[i2 + 2]
          ]);
          if (isWallMat) wallTris.push(supportTris[supportTris.length - 1]);
          if (matName === 'Mat_Roof') roofTris.push(supportTris[supportTris.length - 1]);
        }
      }
    }
  }

  const floatingCrosses = [];
  let crossesOutsidePolygon = 0;

  for (const cp of crossPrims) {
    if (Array.isArray(polygon) && polygon.length >= 3 && !RealParishSpace.pointInPolygon(cp.cx, cp.cz, polygon)) {
      crossesOutsidePolygon++;
    }
    let bestY = -Infinity;
    let hasOverhead = false;
    for (const tr of supportTris) {
      const bary = pointInTri2D(cp.cx, cp.cz, tr[0], tr[2], tr[3], tr[5], tr[6], tr[8]);
      if (bary) {
        const y = bary[0] * tr[1] + bary[1] * tr[4] + bary[2] * tr[7];
        if (y <= cp.minY + 0.6 && y > bestY) {
          bestY = y;
        }
        if (y >= cp.maxY - 0.05) hasOverhead = true;
      }
    }
    // Mat_Gold is the bell: it hangs from the belfry above it, not from below.
    if (cp.mat === 'Mat_Gold' && hasOverhead) continue;
    const supportY = bestY === -Infinity ? null : bestY;
    const gap = supportY == null ? null : cp.minY - supportY;
    if (supportY == null || gap > MAX_CROSS_GAP_M) {
      floatingCrosses.push({
        node: cp.node,
        mat: cp.mat,
        cx: roundN(cp.cx, 2),
        cz: roundN(cp.cz, 2),
        minY: roundN(cp.minY, 2),
        maxY: roundN(cp.maxY, 2),
        supportY: roundN(supportY, 2),
        gap: roundN(gap, 2)
      });
    }
  }

  // Glass higher than every wall belongs to a lantern standing on the roof.
  const wallTop = wallTris.reduce((top, t) => Math.max(top, t[1], t[4], t[7]), -Infinity);

  return {
    roofMaxY: roundN(roofMaxY, 2),
    wallMaxY: roundN(wallMaxY, 2),
    towerMaxY: roundN(towerMaxY, 2),
    totalMaxY: roundN(totalMaxY, 2),
    crossCount: crossPrims.length,
    crossesOutsidePolygon,
    floatingCrosses,
    detachedDetails: detailCentres.filter(c => !(c[1] > wallTop ? roofTris : wallTris).some(t => pointTriangleDistance(c, t) <= MAX_DETAIL_GAP_M)).length
  };
}

function buildReferenceLinks(lat, lon, bearing) {
  const heading = roundN((((Number(bearing) || 0) % 360) + 360) % 360, 1);
  return {
    googleEarth3d: `https://earth.google.com/web/@${lat},${lon},40a,110d,35y,${heading}h,55t,0r`,
    googleMaps3d: `https://www.google.com/maps/@${lat},${lon},95m/data=!3m1!1e3`,
    googleStreetView: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lon}`,
    openStreetMap: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=19/${lat}/${lon}`
  };
}

const isCatholicOsm = osm => /catholic|\bcath\b/i.test(`${osm?.denomination || ''} ${osm?.name || ''}`);
const isOtherChurchOsm = osm => Boolean(osm?.denomination) && !isCatholicOsm(osm);

// Grades a satellite/fallback parish's GIS outline. Being mapped nearby is not enough:
// the nearest building is sometimes another church, a house or a shed.
function gradeFootprintCandidate(parish, { cct, cctPhoto, osm }) {
  if (parish.source !== 'satellite_segmentation') return { grade: null, reason: null };
  const outlines = [cct, cctPhoto, osm].filter(o => o != null && o.vertexCount >= 4);
  if (!outlines.length) return { grade: null, reason: null };
  if (isOtherChurchOsm(osm)) return { grade: 'rejected', reason: `OSM building is ${osm.name || 'a church'} (${osm.denomination})` };
  if (isCatholicOsm(osm)) return { grade: 'confirmed', reason: `OSM names it ${osm.name || 'a Catholic church'}` };
  if (!outlines.some(o => o.containsPoint)) {
    const nearest = outlines.reduce((a, b) => (b.distanceM < a.distanceM ? b : a));
    return { grade: 'rejected', reason: `Pin is not on it (${nearest.distanceM} m away, ${nearest.areaM2} m2)` };
  }
  const tag = osm?.building && osm.building !== 'yes' ? `; OSM tags it building=${osm.building}` : '';
  return { grade: 'unconfirmed', reason: `Pin is on it, but nothing identifies it as the church${tag}` };
}

function normalizeGisEntry(gisRaw, parish) {
  if (!gisRaw) return null;
  // The pin may have moved since the outlines were fetched, so where it lies is worked out from their rings.
  const [cct, cctPhoto, osm] = [gisRaw.cct, gisRaw.cctPhoto, gisRaw.osm].map(o => measurePin(o, parish.lat, parish.lon) || null);
  const eaveH = parish.specs?.eaveH || 0;
  const ridgeH = parish.specs?.ridgeH || 0;
  const midH = (eaveH + ridgeH) * 0.5;
  const cctLidarHeightM = cct && Number.isFinite(cct.lidarHeightM) ? roundN(cct.lidarHeightM, 2) : null;
  const cctDeltaMidM = cctLidarHeightM != null ? roundN(cctLidarHeightM - midH, 2) : null;
  const cctDeltaRidgeM = cctLidarHeightM != null ? roundN(cctLidarHeightM - ridgeH, 2) : null;
  const cctLidarAreaM2 = cct && Number.isFinite(cct.areaM2) ? roundN(cct.areaM2, 1) : null;
  const cctContainsPoint = Boolean(cct?.containsPoint);
  const pinOnBuilding = Boolean(cct?.containsPoint || cctPhoto?.containsPoint || osm?.containsPoint);
  const areaRatioCct = cctContainsPoint && cctLidarAreaM2 && parish.area > 0
    ? roundN(cctLidarAreaM2 / parish.area, 2)
    : null;
  const candidate = gradeFootprintCandidate(parish, { cct, cctPhoto, osm });

  return {
    cctObjectId: cct?.objectId ?? null,
    cctLidarHeightM,
    cctDeltaMidM,
    cctDeltaRidgeM,
    cctLidarAreaM2,
    cctContainsPoint,
    cctDistanceM: cct?.distanceM ?? null,
    cctVertexCount: cct?.vertexCount ?? null,
    cctDataSource: cct?.dataSource || null,
    cctAcquisitionPeriod: cct?.acquisitionPeriod || null,
    cctPhotoObjectId: cctPhoto?.objectId ?? null,
    cctPhotoElevMslM: cctPhoto && Number.isFinite(cctPhoto.roofElevMslM) ? roundN(cctPhoto.roofElevMslM, 2) : null,
    cctPhotoAreaM2: cctPhoto && Number.isFinite(cctPhoto.areaM2) ? roundN(cctPhoto.areaM2, 1) : null,
    cctPhotoVertexCount: cctPhoto?.vertexCount ?? null,
    cctPhotoContainsPoint: Boolean(cctPhoto?.containsPoint),
    osmId: osm?.osmId ?? null,
    osmType: osm?.osmType || null,
    osmName: osm?.name || null,
    osmDenomination: osm?.denomination || null,
    osmBuilding: osm?.building || null,
    osmAmenity: osm?.amenity || null,
    osmHeightM: osm && Number.isFinite(osm.heightM) ? roundN(osm.heightM, 2) : null,
    osmLevels: osm?.levels ?? null,
    osmRoofShape: osm?.roofShape || null,
    osmRoofHeightM: osm && Number.isFinite(osm.roofHeightM) ? roundN(osm.roofHeightM, 2) : null,
    osmRoofMaterial: osm?.roofMaterial || null,
    osmRoofColour: osm?.roofColour || null,
    osmWallColour: osm?.wallColour || null,
    osmPartCount: osm?.partCount ?? 0,
    osmVertexCount: osm?.vertexCount ?? null,
    osmAreaM2: osm && Number.isFinite(osm.areaM2) ? roundN(osm.areaM2, 1) : null,
    osmContainsPoint: Boolean(osm?.containsPoint),
    osmWikidata: osm?.wikidata || null,
    osmWikipedia: osm?.wikipedia || null,
    osmWikimediaCommons: osm?.wikimediaCommons || null,
    pinOnBuilding,
    onOtherDenominationBuilding: isOtherChurchOsm(osm) && Boolean(osm.containsPoint),
    areaRatioCct,
    footprintCandidate: candidate.grade,
    footprintCandidateReason: candidate.reason,
    fetchedAt: gisRaw.fetchedAt || null
  };
}

function evaluateParish(parish, glbBuffer, manifestEntry, gisRaw) {
  const poly = parish.polygon || [];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of poly) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const bboxW = maxX - minX;
  const bboxL = maxZ - minZ;
  const bboxCx = (minX + maxX) * 0.5;
  const bboxCz = (minZ + maxZ) * 0.5;
  const bboxArea = bboxW * bboxL;
  const fillRatio = bboxArea > 0 ? roundN(parish.area / bboxArea, 2) : 1;
  const bboxCenterInside = poly.length >= 3 ? RealParishSpace.pointInPolygon(bboxCx, bboxCz, poly) : true;

  const { skewDeg, coherence: skewCoherence } = computePolygonSkew(poly);
  const glbMetrics = inspectGlbGeometry(glbBuffer, poly);
  const gis = normalizeGisEntry(gisRaw, parish);

  const flags = [];
  const s = parish.specs || {};
  if (Math.abs(parish.w - 9.96) < 0.25 && Math.abs(parish.l - 22.02) < 0.25) flags.push('default-fallback-rect');
  // Hip and dome roofs follow the outline itself, so only roofs built along the axes can slice.
  const axisRoof = !['hip', 'octagonal_dome'].includes(s.roofType);
  if (axisRoof && Math.abs(skewDeg) > 5 && skewCoherence > 0.35) flags.push('skewed-axis');
  if (glbMetrics.floatingCrosses.length > 0) flags.push('floating-cross');
  if (glbMetrics.detachedDetails > 0) flags.push('detached-detail');
  if (!bboxCenterInside) flags.push('bbox-center-outside');
  if (gis?.onOtherDenominationBuilding && !parish.venue) flags.push('other-denomination-building');

  if (parish.source === 'satellite_segmentation') flags.push('satellite-footprint');
  if (fillRatio < 0.55) flags.push('complex-footprint-wings');
  if (parish.area < 120 || parish.area > 1100) flags.push('area-outlier');
  if (glbMetrics.roofMaxY != null && Number.isFinite(s.ridgeH) && Math.abs(glbMetrics.roofMaxY - s.ridgeH) > 2.5) {
    flags.push('roof-height-delta');
  }
  if (gis && gis.cctContainsPoint && gis.cctLidarHeightM != null && Math.abs(gis.cctLidarHeightM - ((s.eaveH + s.ridgeH) * 0.5)) > 3.0) {
    flags.push('lidar-height-delta');
  }
  if (gis && gis.cctContainsPoint && gis.cctLidarAreaM2 >= 40 && parish.area > 0 &&
      (gis.cctLidarAreaM2 / parish.area > 1.45 || gis.cctLidarAreaM2 / parish.area < 0.65)) {
    flags.push('lidar-area-mismatch');
  }
  // An outline is traced by hand where the maps have the building wrong, so being off theirs says nothing there.
  if (gis != null && gis.pinOnBuilding === false && parish.source !== 'satellite_traced') {
    flags.push('pin-off-building');
  }

  if (parish.bearing === 90) flags.push('default-bearing-90');
  if (poly.length <= 4) flags.push('simple-rect-footprint');
  if (!parish.colors || Object.keys(parish.colors).length === 0) flags.push('missing-interior-colors');

  const highTrigger = ['default-fallback-rect', 'skewed-axis', 'floating-cross', 'detached-detail', 'bbox-center-outside', 'other-denomination-building'];
  const medTrigger = [
    'satellite-footprint', 'complex-footprint-wings', 'area-outlier',
    'roof-height-delta', 'lidar-height-delta', 'lidar-area-mismatch', 'pin-off-building'
  ];

  let priority = 'low';
  // No known building: there is nothing to correct the stand-in model against.
  if (parish.venue?.status === 'unknown') priority = 'low';
  else if (flags.some(f => highTrigger.includes(f))) priority = 'high';
  else if (flags.some(f => medTrigger.includes(f))) priority = 'medium';

  return {
    slug: parish.slug,
    name: parish.name,
    deanery: parish.deanery,
    lat: parish.lat,
    lon: parish.lon,
    source: parish.source,
    venue: parish.venue || null,
    w: parish.w,
    l: parish.l,
    area: parish.area,
    bearing: parish.bearing,
    vertexCount: poly.length,
    fillRatio,
    bboxCenterInside,
    skewDeg,
    skewCoherence,
    specs: {
      roofType: s.roofType,
      pitch: s.pitch,
      eaveH: s.eaveH,
      ridgeH: s.ridgeH,
      tower: !!s.tower,
      towerShape: s.towerShape,
      towerPos: s.towerPos,
      towerH: s.towerH,
      parapet: !!s.parapet,
      winStyle: s.winStyle,
      porch: !!s.porch,
      wall: s.wall,
      roof: s.roof,
      trim: s.trim
    },
    glbBytes: manifestEntry?.bytes ?? glbBuffer.length,
    glbMetrics,
    gis,
    flags,
    priority,
    links: buildReferenceLinks(parish.lat, parish.lon, parish.bearing)
  };
}

function buildMarkdownReport(auditDoc, overridesDoc) {
  const { summary, parishes } = auditDoc;
  const overrides = overridesDoc?.overrides || {};
  const lines = [];
  lines.push('# ADCT Church 3D Model Accuracy Audit');
  lines.push('');
  lines.push(`Generated from local GLBs and \`parishes-adct.js\` across **${summary.totalChurches}** Archdiocese of Cape Town parishes.`);
  lines.push('This directory stores supplementary reference and review artifacts; raw Google Maps / Earth imagery is reference-only and never shipped as textures or baked meshes (see [docs/PARISH-INTAKE.md](../docs/PARISH-INTAKE.md)).');
  lines.push('');
  lines.push('## 1. Fleet Summary');
  lines.push('');
  lines.push('| Metric | Count |');
  lines.push('| --- | ---: |');
  lines.push(`| Total parishes audited | ${summary.totalChurches} |`);
  lines.push(`| High priority review | ${summary.byPriority.high || 0} |`);
  lines.push(`| Medium priority review | ${summary.byPriority.medium || 0} |`);
  lines.push(`| Low priority review | ${summary.byPriority.low || 0} |`);
  lines.push(`| OpenStreetMap footprints (\`osm_building\`) | ${summary.bySource.osm_building || 0} |`);
  lines.push(`| Footprints traced by hand from a satellite photo (\`satellite_traced\`) | ${summary.bySource.satellite_traced || 0} |`);
  lines.push(`| Satellite-segmented footprints (\`satellite_segmentation\`) | ${summary.bySource.satellite_segmentation || 0} |`);
  lines.push(`| Pre-seeded / saved overrides (\`model-overrides.json\`) | ${Object.keys(overrides).length} |`);
  lines.push(`| Parishes with external GIS reference merged | ${summary.withGisReference} |`);
  lines.push('');
  lines.push('### Flag Breakdown');
  lines.push('');
  lines.push('| Flag | Severity | Count | Meaning |');
  lines.push('| --- | --- | ---: | --- |');
  for (const [code, info] of Object.entries(FLAG_INFO)) {
    lines.push(`| \`${code}\` | ${info.severity} | ${summary.byFlag[code] || 0} | ${info.description} |`);
  }
  lines.push('');

  const skewed = parishes.filter(p => p.flags.includes('skewed-axis')).sort((a, b) => Math.abs(b.skewDeg) - Math.abs(a.skewDeg));
  lines.push('## 2. High-Priority Geometric Defects');
  lines.push('');
  lines.push(`### 2a. Skewed-Axis Footprints (${skewed.length})`);
  lines.push('');
  lines.push('Polygons whose dominant edges are rotated >5 deg off the local X/Z axes cause axis-aligned gable/stepped-monopitch roof extrusion to slice diagonally across the building:');
  lines.push('');
  lines.push('| Parish | Slug | Skew (deg) | Coherence | Vertices | Roof Type |');
  lines.push('| --- | --- | ---: | ---: | ---: | --- |');
  for (const p of skewed) {
    lines.push(`| ${p.name} | \`${p.slug}\` | ${p.skewDeg} | ${p.skewCoherence} | ${p.vertexCount} | ${p.specs.roofType} |`);
  }
  lines.push('');

  const floating = parishes.filter(p => p.flags.includes('floating-cross'));
  lines.push(`### 2b. Floating / Detached Crosses (${floating.length})`);
  lines.push('');
  lines.push('`Mat_Cross` primitives whose XZ center has >0.25 m vertical clearance above (or misses) supporting `Exterior_*` geometry. The exporter reseats these; run `python export-adct-parishes.py --reseat-crosses` if any appear.');
  lines.push('');
  lines.push('| Parish | Slug | Cross minY (m) | Support Y (m) | Gap (m) | Roof Type |');
  lines.push('| --- | --- | ---: | ---: | ---: | --- |');
  for (const p of floating) {
    const fc = p.glbMetrics.floatingCrosses[0];
    lines.push(`| ${p.name} | \`${p.slug}\` | ${fc.minY} | ${fc.supportY ?? 'none'} | ${fc.gap ?? 'off-mesh'} | ${p.specs.roofType} |`);
  }
  lines.push('');

  const fallbacks = parishes.filter(p => p.flags.includes('default-fallback-rect'));
  lines.push(`### 2c. Generic ~9.96 x 22.02 m Fallback Rectangles (${fallbacks.length})`);
  lines.push('');
  lines.push('These parishes received an unoriented placeholder rectangle (`bearing = 90.0` or generic dimensions) and need real footprints + bearings from OpenStreetMap, Cape Town aerials, or Google Earth:');
  lines.push('');
  lines.push('| Parish | Slug | Deanery | Bearing (deg) | Google Earth 3D |');
  lines.push('| --- | --- | --- | ---: | --- |');
  for (const p of fallbacks) {
    lines.push(`| ${p.name} | \`${p.slug}\` | ${p.deanery} | ${p.bearing} | [Open Earth](${p.links.googleEarth3d}) |`);
  }
  lines.push('');

  const concave = parishes.filter(p => p.flags.includes('bbox-center-outside') || p.flags.includes('complex-footprint-wings'));
  lines.push(`### 2d. Concave / Multi-Wing Footprints (${concave.length})`);
  lines.push('');
  lines.push('| Parish | Slug | Area (m2) | Fill Ratio | BBox Center Inside | Notes |');
  lines.push('| --- | --- | ---: | ---: | --- | --- |');
  for (const p of concave) {
    lines.push(`| ${p.name} | \`${p.slug}\` | ${p.area} | ${p.fillRatio} | ${p.bboxCenterInside ? 'yes' : 'no'} | ${p.flags.join(', ')} |`);
  }
  lines.push('');

  const otherChurch = parishes.filter(p => p.flags.includes('other-denomination-building'));
  lines.push(`### 2e. Pins on Another Denomination's Church (${otherChurch.length})`);
  lines.push('');
  lines.push('Someone who knows the parish should confirm where it actually worships before the model is rebuilt:');
  lines.push('');
  lines.push('| Parish | Slug | OSM Building | Denomination | Model Area (m2) | OSM Area (m2) | Google Maps |');
  lines.push('| --- | --- | --- | --- | ---: | ---: | --- |');
  for (const p of otherChurch) {
    lines.push(`| ${p.name} | \`${p.slug}\` | ${p.gis.osmName ?? 'unnamed'} | ${p.gis.osmDenomination} | ${p.area} | ${p.gis.osmAreaM2} | [Check Pin](${p.links.googleMaps3d}) |`);
  }
  lines.push('');

  const sharing = parishes.filter(p => p.venue);
  lines.push(`### 2f. Parishes Without Their Own Church (${sharing.length})`);
  lines.push('');
  lines.push('Recorded in `shared-buildings.json`. These are not flagged for standing on another church, and a stand-in for an unknown building stays low priority:');
  lines.push('');
  lines.push('| Parish | Slug | Status | Note |');
  lines.push('| --- | --- | --- | --- |');
  for (const p of sharing) lines.push(`| ${p.name} | \`${p.slug}\` | ${p.venue.status} | ${p.venue.label} |`);
  lines.push('');

  let nextSec = 3;
  if (summary.withGisReference > 0) {
    const cctMatched = parishes.filter(p => p.gis?.cctContainsPoint).length;
    const cctPhotoMatched = parishes.filter(p => p.gis?.cctPhotoContainsPoint).length;
    const osmMatched = parishes.filter(p => p.gis?.osmId != null).length;
    const betterCandidates = parishes.filter(p => p.gis?.footprintCandidate);
    const byGrade = grade => betterCandidates.filter(p => p.gis.footprintCandidate === grade).length;

    lines.push(`## ${nextSec}. Open GIS Cross-Check (City of Cape Town 2023 LiDAR & OSM)`);
    lines.push('');
    lines.push(`Cross-checked against City of Cape Town Layer 11 (2023 LiDAR nDSM), Layer 2 (Photogrammetry footprints), and OpenStreetMap API v0.6 (\`parishes/gis-reference.json\`):`);
    lines.push('');
    lines.push('| Open GIS Metric | Count |');
    lines.push('| --- | ---: |');
    lines.push(`| Parishes with GIS data merged | ${summary.withGisReference} |`);
    lines.push(`| Pin inside CCT 2023 LiDAR building (Layer 11) | ${cctMatched} |`);
    lines.push(`| Pin inside CCT Photogrammetry building (Layer 2) | ${cctPhotoMatched} |`);
    lines.push(`| Matched OpenStreetMap building | ${osmMatched} |`);
    lines.push(`| Satellite / fallback parishes with a nearby GIS outline | ${betterCandidates.length} |`);
    lines.push(`| ...confirmed as the Catholic church by OSM | ${byGrade('confirmed')} |`);
    lines.push('');

    const lidarDeltas = parishes
      .filter(p => p.gis?.cctContainsPoint && p.gis?.cctLidarHeightM != null)
      .sort((a, b) => Math.abs(b.gis.cctDeltaMidM || 0) - Math.abs(a.gis.cctDeltaMidM || 0))
      .slice(0, 20);
    if (lidarDeltas.length) {
      lines.push(`### ${nextSec}a. Largest 2023 LiDAR Height Discrepancies (Top ${lidarDeltas.length})`);
      lines.push('');
      lines.push('| Parish | Slug | Modeled Eave / Ridge (m) | 2023 LiDAR H (m) | Delta vs Mid (m) |');
      lines.push('| --- | --- | --- | ---: | ---: |');
      for (const p of lidarDeltas) {
        lines.push(`| ${p.name} | \`${p.slug}\` | ${p.specs.eaveH} / ${p.specs.ridgeH} | ${p.gis.cctLidarHeightM} | ${p.gis.cctDeltaMidM} |`);
      }
      lines.push('');
    }

    const areaMismatches = parishes
      .filter(p => p.flags.includes('lidar-area-mismatch'))
      .sort((a, b) => Math.abs((b.gis?.areaRatioCct || 1) - 1) - Math.abs((a.gis?.areaRatioCct || 1) - 1));
    if (areaMismatches.length) {
      lines.push(`### ${nextSec}b. Footprint Area Discrepancies vs 2023 LiDAR (${areaMismatches.length})`);
      lines.push('');
      lines.push('| Parish | Slug | Modeled Area (m2) | LiDAR Area (m2) | Ratio (LiDAR / Model) |');
      lines.push('| --- | --- | ---: | ---: | ---: |');
      for (const p of areaMismatches) {
        lines.push(`| ${p.name} | \`${p.slug}\` | ${p.area} | ${p.gis.cctLidarAreaM2} | ${p.gis.areaRatioCct} |`);
      }
      lines.push('');
    }

    if (betterCandidates.length) {
      lines.push(`### ${nextSec}c. GIS Outlines for Satellite / Fallback Parishes (${betterCandidates.length})`);
      lines.push('');
      lines.push(`Only the **${byGrade('confirmed')} confirmed** outlines are safe to use as they are. The **${byGrade('unconfirmed')} unconfirmed** ones need a look at aerial or street imagery first. The **${byGrade('rejected')} rejected** ones are a different building.`);
      lines.push('');
      lines.push('| Parish | Slug | Grade | Why | Current Area (m2) | LiDAR Area (m2) | OSM Area (m2) |');
      lines.push('| --- | --- | --- | --- | ---: | ---: | ---: |');
      for (const grade of ['confirmed', 'unconfirmed', 'rejected']) {
        for (const p of betterCandidates.filter(c => c.gis.footprintCandidate === grade)) {
          lines.push(`| ${p.name} | \`${p.slug}\` | ${grade} | ${p.gis.footprintCandidateReason} | ${p.area} | ${p.gis.cctLidarAreaM2 ?? '—'} | ${p.gis.osmAreaM2 ?? '—'} |`);
        }
      }
      lines.push('');
    }

    const offPins = parishes.filter(p => p.flags.includes('pin-off-building'));
    if (offPins.length) {
      lines.push(`### ${nextSec}d. Off-Building Pins (${offPins.length})`);
      lines.push('');
      lines.push('| Parish | Slug | Nearest CCT Dist (m) | Nearest OSM Dist (m) | Google Maps |');
      lines.push('| --- | --- | ---: | ---: | --- |');
      for (const p of offPins) {
        lines.push(`| ${p.name} | \`${p.slug}\` | ${p.gis.cctDistanceM ?? '—'} | ${p.gis.osmId != null ? 'near' : 'none'} | [Check Pin](${p.links.googleMaps3d}) |`);
      }
      lines.push('');
    }
    nextSec++;
  }

  lines.push(`## ${nextSec}. Visual Thumbnail Spot-Check Notes`);
  lines.push('');
  lines.push('Still open:');
  lines.push('- **Delft (`delft_jubilee_church_of_st_lawrence`)**: probably the wrong building. The outline is an unnamed U-shaped building 120 m from the parish pin; a parish film shows one long, low pink building with a gable roof. Its colours and roof are now used, but the right outline is still needed.');
  lines.push('- **Stellenbosch (`stellenbosch_st_nicholas`)**: the outline is an unnamed U-shaped building beside the pin. Visitors\' photos show one long white Cape Dutch building with a dark thatched roof; its colours are now used, but which outline it is must still be confirmed.');
  lines.push('- **Constantia (`constantia_our_lady_of_the_visitation`)**: aligned to its walls, but the real roof is mostly flat with one raised, glazed hall.');
  lines.push('- **Camps Bay (`camps_bay_st_theresa`)**: one roof covers both the small gabled chapel and the modern hall beside it.');
  lines.push('- **Sea Point (`sea_point_our_lady_of_good_hope`)**: 1319.0 m2 multi-wing complex (`fillRatio` 0.47); check whether adjoining wings are parish hall / school buildings.');
  lines.push('');
  nextSec++;

  lines.push(`## ${nextSec}. PC Workflow: Enriching & Reviewing Against Google 3D / Open GIS`);
  lines.push('');
  lines.push('1. **Fetch measured Cape Town 2023 LiDAR building heights + Photogrammetry footprints + OpenStreetMap tags:**');
  lines.push('   ```bash');
  lines.push('   node fetch-parish-gis-reference.cjs --resume');
  lines.push('   ```');
  lines.push('   This writes `parishes/gis-reference.json` and automatically re-runs `node audit-parish-models.cjs` to update `model-audit.json`, `model-audit-data.js`, and this report.');
  lines.push('2. **Inspect models side-by-side against Google Earth / Google 3D / Street View:**');
  lines.push('   ```bash');
  lines.push('   python3 -m http.server 8000');
  lines.push('   ```');
  lines.push('   Open `http://localhost:8000/parish-audit.html`.');
  lines.push('   - Use **Open Google Earth 3D** / **Street View** links (zero API key required, synced to camera heading), or paste a Google Maps JS API key locally in the **Google 3D Live** tab to orbit the photorealistic 3D building beside the `.glb`.');
  lines.push('   - Record height, roof type, tower, bearing, color, or footprint fixes and click **Export model-overrides.json** to save `parishes/model-overrides.json`.');
  lines.push('3. **Feed overrides back into `adct_archive/v2_archive` and re-export:**');
  lines.push('   Apply `parishes/model-overrides.json` in the source generator on your PC, then run `python export-adct-parishes.py`, `node generate-parish-thumbs.mjs`, and `node audit-parish-models.cjs`.');
  lines.push('');
  return lines.join('\n');
}

function runAudit(options = {}) {
  const silent = !!options.silent;
  const writeFiles = options.writeFiles !== false;
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const manifestBySlug = new Map(manifest.churches.map(c => [c.slug, c]));

  let gisBySlug = {};
  if (fs.existsSync(GIS_REF_PATH)) {
    const gisDoc = JSON.parse(fs.readFileSync(GIS_REF_PATH, 'utf8'));
    gisBySlug = gisDoc.parishes || {};
  }

  let overridesDoc = null;
  if (fs.existsSync(OVERRIDES_PATH)) {
    overridesDoc = JSON.parse(fs.readFileSync(OVERRIDES_PATH, 'utf8'));
  }

  const parishes = [];
  const byPriority = { high: 0, medium: 0, low: 0 };
  const bySource = {};
  const byFlag = {};
  let withGisReference = 0;

  for (const parish of ADCT_PARISHES) {
    const glbPath = path.join(REPO_ROOT, parish.glb);
    const glbBuffer = fs.readFileSync(glbPath);
    const mEntry = manifestBySlug.get(parish.slug);
    const evaluated = evaluateParish(parish, glbBuffer, mEntry, gisBySlug[parish.slug] || null);
    parishes.push(evaluated);
    byPriority[evaluated.priority] = (byPriority[evaluated.priority] || 0) + 1;
    bySource[evaluated.source] = (bySource[evaluated.source] || 0) + 1;
    for (const f of evaluated.flags) byFlag[f] = (byFlag[f] || 0) + 1;
    if (evaluated.gis && (evaluated.gis.cctObjectId != null || evaluated.gis.cctPhotoObjectId != null || evaluated.gis.osmId != null)) {
      withGisReference++;
    }
  }

  const auditDoc = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    summary: {
      totalChurches: parishes.length,
      byPriority,
      bySource,
      byFlag,
      withGisReference
    },
    flagDescriptions: FLAG_INFO,
    parishes
  };

  if (writeFiles) {
    fs.mkdirSync(PARISHES_DIR, { recursive: true });
    fs.writeFileSync(OUT_AUDIT_JSON, JSON.stringify(auditDoc, null, 2) + '\n', 'utf8');
    const jsPayload = JSON.stringify(auditDoc);
    const jsContent =
      "'use strict';\n" +
      "// Generated by audit-parish-models.cjs. Used by parish-audit.html.\n" +
      `window.PARISH_MODEL_AUDIT=${jsPayload};\n`;
    fs.writeFileSync(OUT_AUDIT_JS, jsContent, 'utf8');
    fs.writeFileSync(OUT_AUDIT_MD, buildMarkdownReport(auditDoc, overridesDoc), 'utf8');
    if (!silent) {
      console.log(
        `Audited ${parishes.length} ADCT parishes: ` +
        `high=${byPriority.high}, medium=${byPriority.medium}, low=${byPriority.low}, ` +
        `audit-data=${(Buffer.byteLength(jsContent) / 1024).toFixed(1)} KB`
      );
    }
  }

  return auditDoc;
}

if (require.main === module) {
  runAudit();
}

module.exports = {
  FLAG_INFO,
  computePolygonSkew,
  pointInTri2D,
  inspectGlbGeometry,
  buildReferenceLinks,
  normalizeGisEntry,
  gradeFootprintCandidate,
  evaluateParish,
  buildMarkdownReport,
  runAudit
};
