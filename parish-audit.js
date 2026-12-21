'use strict';

// Side-by-side 3D model vs. Google 3D / Earth / Open GIS accuracy audit workbench.
// Classic script (no ES module imports; builds DOM strictly via safe element APIs).
const ParishAuditApp = (() => {
  const STORAGE_KEY = 'parish-model-audit-overrides-v1';
  const GMAPS_KEY_STORAGE = 'parish-audit-gmaps-key-v1';
  const CCT_URL = 'https://citymaps.capetown.gov.za/agsext/rest/services/Theme_Based/ODP_SPLIT_12/FeatureServer/11/query';
  const CCT_PHOTO_URL = 'https://citymaps.capetown.gov.za/agsext/rest/services/Theme_Based/ODP_SPLIT_6/FeatureServer/2/query';
  const OSM_MAP_URL = 'https://api.openstreetmap.org/api/0.6/map.json';

  const $ = id => document.getElementById(id);
  const svgEl = (tag, attrs = {}) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  };
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };

  const parishes = Array.isArray(typeof ADCT_PARISHES !== 'undefined' ? ADCT_PARISHES : null) ? ADCT_PARISHES : [];
  const auditDoc = window.PARISH_MODEL_AUDIT || { summary: {}, flagDescriptions: {}, parishes: [] };
  const auditBySlug = new Map((auditDoc.parishes || []).map(p => [p.slug, p]));
  const parishBySlug = new Map(parishes.map(p => [p.slug, p]));

  const OVERRIDE_FIELDS = [
    'status', 'footprint_issue', 'roof_type', 'roof_pitch_deg', 'eave_height_m', 'ridge_height_m',
    'has_tower', 'tower_shape', 'tower_position', 'tower_height_m', 'axis_bearing_deg',
    'entrance_flipped', 'skew_correction_deg', 'window_style', 'has_parapet_battlements',
    'has_front_porch', 'wall_color_hex', 'roof_color_hex', 'trim_color_hex', 'notes'
  ];
  const NUMBER_FIELDS = new Set([
    'roof_pitch_deg', 'eave_height_m', 'ridge_height_m', 'tower_height_m',
    'axis_bearing_deg', 'skew_correction_deg'
  ]);
  const BOOL_FIELDS = new Set([
    'has_tower', 'entrance_flipped', 'has_parapet_battlements', 'has_front_porch'
  ]);

  let overrides = {};
  let liveGisCache = {};
  let filteredSlugs = [];
  let activeSlug = parishes[0]?.slug || null;
  let viewMode = 'exterior';
  let wireframeMode = false;
  let showCompass = true;
  let activeRefTab = 'footprint';
  let gmapsLoadedKey = null;
  let map3dEl = null;
  let syncTimer = null;

  // Three.js scene state
  let renderer = null;
  let scene = null;
  let camera = null;
  let controls = null;
  let modelRoot = null;
  let compassGroup = null;
  let loadSeq = 0;

  function loadStoredOverrides() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : parsed;
      }
    } catch {}
    return {};
  }

  function saveOverrides() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        schemaVersion: 1,
        targetArchive: 'adct_archive/v2_archive',
        updatedAt: new Date().toISOString(),
        overrides
      }));
    } catch {}
  }

  async function seedBaselineOverrides() {
    if (location.protocol === 'file:') return;
    try {
      const res = await fetch('parishes/model-overrides.json');
      if (!res.ok) return;
      const doc = await res.json();
      const base = doc?.overrides;
      if (!base || typeof base !== 'object') return;
      let changed = false;
      for (const [slug, rec] of Object.entries(base)) {
        if (!overrides[slug] && parishBySlug.has(slug)) {
          overrides[slug] = { ...rec };
          changed = true;
        }
      }
      if (changed) {
        saveOverrides();
        renderList();
        if (activeSlug) populateForm();
        updateProgress();
      }
    } catch {}
  }

  function getStatus(slug) {
    return overrides[slug]?.status || 'unreviewed';
  }

  function buildLinks(parish, headingOverride) {
    const h = (((Number.isFinite(headingOverride) ? headingOverride : parish.bearing) % 360) + 360) % 360;
    const hStr = h.toFixed(1);
    return {
      googleEarth3d: `https://earth.google.com/web/@${parish.lat},${parish.lon},40a,110d,35y,${hStr}h,55t,0r`,
      googleMaps3d: `https://www.google.com/maps/@${parish.lat},${parish.lon},95m/data=!3m1!1e3`,
      googleStreetView: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${parish.lat},${parish.lon}`,
      openStreetMap: `https://www.openstreetmap.org/?mlat=${parish.lat}&mlon=${parish.lon}#map=19/${parish.lat}/${parish.lon}`
    };
  }

  function updateProgress() {
    const reviewed = parishes.filter(p => {
      const st = getStatus(p.slug);
      return st && st !== 'unreviewed';
    }).length;
    const fixes = parishes.filter(p => getStatus(p.slug) === 'needs-fix' || getStatus(p.slug) === 'wrong-building').length;
    const verified = parishes.filter(p => getStatus(p.slug) === 'verified').length;
    $('auditProgress').textContent = `${reviewed} of ${parishes.length} reviewed (${verified} verified, ${fixes} flagged)`;
  }

  function populateFilterDropdowns() {
    const deaneries = [...new Set(parishes.map(p => p.deanery).filter(Boolean))].sort();
    const fDeanery = $('fDeanery');
    for (const d of deaneries) {
      const opt = el('option', '', d);
      opt.value = d;
      fDeanery.append(opt);
    }
    const fFlag = $('fFlag');
    const descs = auditDoc.flagDescriptions || {};
    for (const [code, info] of Object.entries(descs)) {
      const count = auditDoc.summary?.byFlag?.[code] ?? '';
      const opt = el('option', '', `${info.label || code}${count !== '' ? ` (${count})` : ''}`);
      opt.value = code;
      fFlag.append(opt);
    }
  }

  function applyFilters() {
    const q = $('searchInput').value.trim().toLowerCase();
    const fPri = $('fPriority').value;
    const fDean = $('fDeanery').value;
    const fFlg = $('fFlag').value;
    const fSrc = $('fSource').value;
    const fStat = $('fStatus').value;

    filteredSlugs = parishes.filter(p => {
      const aud = auditBySlug.get(p.slug);
      if (q && !p.name.toLowerCase().includes(q) && !p.slug.includes(q)) return false;
      if (fPri && aud?.priority !== fPri) return false;
      if (fDean && p.deanery !== fDean) return false;
      if (fFlg && !(aud?.flags || []).includes(fFlg)) return false;
      if (fSrc && p.source !== fSrc) return false;
      if (fStat && getStatus(p.slug) !== fStat) return false;
      return true;
    }).map(p => p.slug);

    $('listCount').textContent = `Showing ${filteredSlugs.length} of ${parishes.length}`;
    if (filteredSlugs.length && !filteredSlugs.includes(activeSlug)) {
      selectParish(filteredSlugs[0]);
    } else {
      renderList();
    }
  }

  function renderList() {
    const list = $('parishList');
    list.replaceChildren();
    for (const slug of filteredSlugs) {
      const p = parishBySlug.get(slug);
      const aud = auditBySlug.get(slug);
      const st = getStatus(slug);

      const card = el('button', 'parishCard' + (slug === activeSlug ? ' selected' : ''));
      card.type = 'button';
      card.setAttribute('role', 'option');
      card.setAttribute('aria-selected', slug === activeSlug ? 'true' : 'false');

      const img = document.createElement('img');
      img.loading = 'lazy';
      img.src = `assets/parishes/thumbs/${slug}.webp`;
      img.alt = '';
      card.append(img);

      const body = document.createElement('div');
      body.style.minWidth = '0';
      body.append(el('div', 'parishCardTitle', p.name));

      const meta = el('div', 'parishCardMeta');
      if (aud) {
        meta.append(el('span', `badge ${aud.priority}`, aud.priority));
      }
      if (st !== 'unreviewed') {
        meta.append(el('span', `badge status-${st}`, st));
      }
      const topFlag = aud?.flags?.[0];
      if (topFlag) meta.append(el('span', '', topFlag));
      body.append(meta);

      card.append(body);
      card.addEventListener('click', () => selectParish(slug));
      list.append(card);
    }
  }

  function initThree() {
    const canvas = $('glCanvas');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;

    scene = new THREE.Scene();
    scene.background = new THREE.Color('#c8d9e8');

    const hemi = new THREE.HemisphereLight('#fffdf5', '#686055', 0.72);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff4de', 0.9);
    sun.position.set(22, 34, 24);
    scene.add(sun);
    const fill = new THREE.DirectionalLight('#9ec0e0', 0.35);
    fill.position.set(-20, 14, -22);
    scene.add(fill);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(90, 48),
      new THREE.MeshStandardMaterial({ color: '#b8ae99', roughness: 0.96, metalness: 0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.49;
    scene.add(ground);

    camera = new THREE.PerspectiveCamera(38, 16 / 10, 0.2, 800);
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.addEventListener('change', onOrbitChange);

    const resize = () => {
      const wrap = canvas.parentElement;
      const w = Math.max(200, wrap.clientWidth);
      const h = Math.max(200, wrap.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(resize).observe(canvas.parentElement);
    } else {
      window.addEventListener('resize', resize);
    }
    resize();

    const loop = () => {
      requestAnimationFrame(loop);
      controls.update();
      renderer.render(scene, camera);
    };
    loop();
  }

  function disposeGroup(group) {
    if (!group) return;
    if (group.parent) group.parent.remove(group);
    group.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        for (const m of [].concat(obj.material)) {
          if (m && typeof m.dispose === 'function') m.dispose();
        }
      }
    });
  }

  function buildProceduralFallback(parish) {
    const group = new THREE.Group();
    group.name = 'Procedural_Fallback';
    const s = parish.specs || {};
    const poly = parish.polygon || [];
    const shape = new THREE.Shape();
    poly.forEach(([x, z], i) => {
      if (i === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();

    const floorMesh = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshStandardMaterial({ color: parish.colors?.floor || '#d2c7b4', roughness: 0.75 })
    );
    floorMesh.name = 'Cutaway_Floor';
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0.01;
    group.add(floorMesh);

    const eaveH = Math.max(3.6, s.eaveH || 5.0);
    const cutH = Math.max(1.8, eaveH * 0.38);
    const wallColor = s.wall || '#dfd6c5';
    const roofColor = s.roof || '#70564c';

    const cutWalls = new THREE.Group();
    cutWalls.name = 'Cutaway_Walls';
    const extWalls = new THREE.Group();
    extWalls.name = 'Exterior_Walls';
    for (let i = 0; i < poly.length; i++) {
      const [x0, z0] = poly[i];
      const [x1, z1] = poly[(i + 1) % poly.length];
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.2) continue;
      const rotY = -Math.atan2(z1 - z0, x1 - x0);
      const cw = new THREE.Mesh(new THREE.BoxGeometry(len, cutH, 0.28), new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.85 }));
      cw.position.set((x0 + x1) * 0.5, cutH * 0.5, (z0 + z1) * 0.5);
      cw.rotation.y = rotY;
      cutWalls.add(cw);

      const ew = new THREE.Mesh(new THREE.BoxGeometry(len, eaveH, 0.28), new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.85 }));
      ew.position.set((x0 + x1) * 0.5, eaveH * 0.5, (z0 + z1) * 0.5);
      ew.rotation.y = rotY;
      extWalls.add(ew);
    }
    group.add(cutWalls, extWalls);

    const extRoof = new THREE.Group();
    extRoof.name = 'Exterior_Roof';
    const xs = poly.map(pt => pt[0]);
    const zs = poly.map(pt => pt[1]);
    const w = Math.max(2, Math.max(...xs) - Math.min(...xs));
    const l = Math.max(2, Math.max(...zs) - Math.min(...zs));
    const cx = (Math.min(...xs) + Math.max(...xs)) * 0.5;
    const cz = (Math.min(...zs) + Math.max(...zs)) * 0.5;
    const ridgeH = Math.max(eaveH + 1.0, s.ridgeH || eaveH + 3.0);
    const roofRise = ridgeH - eaveH;

    if (s.roofType === 'hip' || s.roofType === 'octagonal_dome') {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(w, l) * 0.65, roofRise, 4),
        new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.72 })
      );
      cone.position.set(cx, eaveH + roofRise * 0.5, cz);
      cone.rotation.y = Math.PI / 4;
      cone.scale.set(w / Math.max(1, l), 1, 1);
      extRoof.add(cone);
    } else {
      const slopeHalf = w * 0.5 + 0.3;
      const slopeLen = Math.hypot(slopeHalf, roofRise);
      const tilt = Math.atan2(roofRise, slopeHalf);
      for (const side of [-1, 1]) {
        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(slopeLen, 0.2, l + 0.5),
          new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.72 })
        );
        slab.position.set(cx + side * slopeHalf * 0.5, eaveH + roofRise * 0.5, cz);
        slab.rotation.z = -side * tilt;
        extRoof.add(slab);
      }
    }
    group.add(extRoof);
    return group;
  }

  function applyDisplayModes() {
    if (!modelRoot) return;
    modelRoot.traverse(obj => {
      if (obj.name) {
        if (obj.name === 'Cutaway_Floor') {
          obj.visible = true;
        } else if (obj.name.startsWith('Cutaway_')) {
          obj.visible = viewMode === 'cutaway';
        } else if (obj.name.startsWith('Exterior_')) {
          obj.visible = viewMode === 'exterior';
        }
      }
      if (obj.isMesh && obj.material) {
        for (const m of [].concat(obj.material)) {
          m.wireframe = wireframeMode;
        }
      }
    });
    if (compassGroup) compassGroup.visible = showCompass;
  }

  function buildCompassAndPins(parish, aud) {
    const group = new THREE.Group();
    const radius = Math.max(parish.w || 12, parish.l || 20) * 0.68 + 3.5;

    // Ground circle ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.16, radius, 64),
      new THREE.MeshBasicMaterial({ color: '#334155', side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.02;
    group.add(ring);

    // True North pointer: in local space -Z aligns with parish.bearing clockwise from North.
    const rad = ((Number(parish.bearing) || 0) * Math.PI) / 180;
    const nx = -Math.sin(rad);
    const nz = -Math.cos(rad);
    const arrowLen = Math.max(3.0, radius * 0.22);
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.75, arrowLen, 4),
      new THREE.MeshBasicMaterial({ color: '#dc2626' })
    );
    arrow.position.set(nx * (radius + arrowLen * 0.5), 0.15, nz * (radius + arrowLen * 0.5));
    arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 0, nz));
    group.add(arrow);

    // Entrance (+Z) blue marker & Sanctuary (-Z) gold marker
    const ent = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.3, 0.8),
      new THREE.MeshBasicMaterial({ color: '#2563eb' })
    );
    ent.position.set(0, 0.12, (parish.l || 20) * 0.5 + 1.5);
    group.add(ent);

    const sanc = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.3, 0.8),
      new THREE.MeshBasicMaterial({ color: '#d97706' })
    );
    sanc.position.set(0, 0.12, -(parish.l || 20) * 0.5 - 1.5);
    group.add(sanc);

    // Highlight any floating cross coordinates
    for (const fc of aud?.glbMetrics?.floatingCrosses || []) {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 16, 12),
        new THREE.MeshBasicMaterial({ color: '#ef4444', wireframe: true })
      );
      marker.position.set(fc.cx, (fc.minY + fc.maxY) * 0.5, fc.cz);
      group.add(marker);
    }
    return group;
  }

  function resetCameraForModel(group) {
    group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const span = Math.max(10, Math.hypot(size.x, size.y, size.z));
    controls.target.copy(center);
    camera.position.set(
      center.x + span * 0.78,
      center.y + span * 0.55,
      center.z + span * 0.92
    );
    controls.update();
  }

  function loadThreeModel(parish, aud) {
    const seq = ++loadSeq;
    disposeGroup(modelRoot);
    disposeGroup(compassGroup);
    modelRoot = null;
    compassGroup = null;

    compassGroup = buildCompassAndPins(parish, aud);
    scene.add(compassGroup);

    $('modelLoadBadge').textContent = 'Loading GLB...';
    const loader = new ChurchGltfLoader();
    loader.load(
      parish.glb,
      gltf => {
        if (seq !== loadSeq) {
          disposeGroup(gltf.scene);
          return;
        }
        modelRoot = gltf.scene;
        scene.add(modelRoot);
        applyDisplayModes();
        resetCameraForModel(modelRoot);
        $('modelLoadBadge').textContent = `GLB (${(aud?.glbBytes ? (aud.glbBytes / 1024).toFixed(0) + ' KB' : 'loaded')})`;
        onOrbitChange();
      },
      undefined,
      () => {
        if (seq !== loadSeq) return;
        modelRoot = buildProceduralFallback(parish);
        scene.add(modelRoot);
        applyDisplayModes();
        resetCameraForModel(modelRoot);
        $('modelLoadBadge').textContent = 'Procedural fallback';
        onOrbitChange();
      }
    );
  }

  function getCameraCompassPose() {
    const parish = parishBySlug.get(activeSlug);
    if (!parish || !camera || !controls) return { heading: 0, tilt: 55, range: 85 };
    const dx = controls.target.x - camera.position.x;
    const dy = controls.target.y - camera.position.y;
    const dz = controls.target.z - camera.position.z;
    const relAz = (Math.atan2(dx, -dz) * 180) / Math.PI;
    const heading = ((((Number(parish.bearing) || 0) + relAz) % 360) + 360) % 360;
    const horiz = Math.hypot(dx, dz);
    const tilt = Math.max(5, Math.min(88, (Math.atan2(horiz, Math.max(0.05, -dy)) * 180) / Math.PI));
    const range = Math.max(28, Math.min(240, camera.position.distanceTo(controls.target) * 1.45));
    return {
      heading: Number(heading.toFixed(1)),
      tilt: Number(tilt.toFixed(1)),
      range: Number(range.toFixed(1))
    };
  }

  function onOrbitChange() {
    const parish = parishBySlug.get(activeSlug);
    if (!parish) return;
    const pose = getCameraCompassPose();
    $('cameraOverlay').textContent =
      `View heading: ${pose.heading.toFixed(0)}° (axis ${parish.bearing}°) | Tilt: ${pose.tilt.toFixed(0)}° | Mode: ${viewMode}`;
    $('linkEarth').href = buildLinks(parish, pose.heading).googleEarth3d;

    if (map3dEl && $('syncOrbitCheck').checked && activeRefTab === 'google3d') {
      if (syncTimer) return;
      syncTimer = setTimeout(() => {
        syncTimer = null;
        if (!map3dEl) return;
        try {
          map3dEl.heading = pose.heading;
          map3dEl.tilt = pose.tilt;
          map3dEl.range = pose.range;
        } catch {}
      }, 60);
    }
  }

  function renderFootprintSvg(parish, aud) {
    const svg = $('footprintSvg');
    svg.replaceChildren();

    const poly = parish.polygon || [];
    if (!poly.length) return;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const span = Math.max(10, maxX - minX, maxZ - minZ);
    const scale = 270 / span;
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const sx = x => (x - cx) * scale;
    const sz = z => (z - cz) * scale;

    // Bounding box
    svg.append(svgEl('rect', {
      x: sx(minX).toFixed(1),
      y: sz(minZ).toFixed(1),
      width: ((maxX - minX) * scale).toFixed(1),
      height: ((maxZ - minZ) * scale).toFixed(1),
      fill: 'none',
      stroke: '#94a3b8',
      'stroke-dasharray': '4 4',
      'stroke-width': '1'
    }));

    // Polygon
    const pts = poly.map(([x, z]) => `${sx(x).toFixed(1)},${sz(z).toFixed(1)}`).join(' ');
    svg.append(svgEl('polygon', {
      points: pts,
      fill: 'rgba(59, 130, 246, 0.16)',
      stroke: '#2563eb',
      'stroke-width': '2'
    }));

    // Sanctuary (-Z top) and Entrance (+Z bottom) labels
    const sancLabel = svgEl('text', { x: 0, y: -165, 'text-anchor': 'middle', fill: '#d97706', 'font-size': 12, 'font-weight': 700 });
    sancLabel.textContent = `Sanctuary (-Z) · axis ${parish.bearing}°`;
    svg.append(sancLabel);

    const entLabel = svgEl('text', { x: 0, y: 178, 'text-anchor': 'middle', fill: '#2563eb', 'font-size': 12, 'font-weight': 700 });
    entLabel.textContent = 'Entrance (+Z)';
    svg.append(entLabel);

    // True North compass rose in top-right corner rotated by -bearing
    const rose = svgEl('g', { transform: `translate(162, -155)` });
    rose.append(svgEl('circle', { cx: 0, cy: 0, r: 24, fill: 'rgba(148,163,184,0.12)', stroke: '#64748b' }));
    const needle = svgEl('g', { transform: `rotate(${(-parish.bearing).toFixed(1)})` });
    needle.append(svgEl('polygon', { points: '0,-20 5,-4 -5,-4', fill: '#dc2626' }));
    needle.append(svgEl('line', { x1: 0, y1: -4, x2: 0, y2: 16, stroke: '#64748b', 'stroke-width': 2 }));
    const nText = svgEl('text', { x: 0, y: -23, 'text-anchor': 'middle', fill: '#dc2626', 'font-size': 11, 'font-weight': 700 });
    nText.textContent = 'N';
    needle.append(nText);
    rose.append(needle);
    svg.append(rose);

    // Floating cross markers
    for (const fc of aud?.glbMetrics?.floatingCrosses || []) {
      const fx = sx(fc.cx);
      const fz = sz(fc.cz);
      svg.append(svgEl('circle', { cx: fx.toFixed(1), cy: fz.toFixed(1), r: 6, fill: 'none', stroke: '#ef4444', 'stroke-width': 2 }));
      svg.append(svgEl('line', { x1: (fx - 9).toFixed(1), y1: fz.toFixed(1), x2: (fx + 9).toFixed(1), y2: fz.toFixed(1), stroke: '#ef4444', 'stroke-width': 1.5 }));
      svg.append(svgEl('line', { x1: fx.toFixed(1), y1: (fz - 9).toFixed(1), x2: fx.toFixed(1), y2: (fz + 9).toFixed(1), stroke: '#ef4444', 'stroke-width': 1.5 }));
    }

    $('planInfo').textContent =
      `Vertices: ${poly.length} | Fill ratio: ${aud?.fillRatio ?? '-'} | Axis skew: ${aud?.skewDeg ?? 0}°` +
      (aud?.glbMetrics?.floatingCrosses?.length ? ' | Red crosshair = floating cross' : '');
    $('archSummary').textContent = parish.specs?.summary || '';
  }

  function buildWikiHref(spec, kind) {
    if (!spec) return null;
    if (kind === 'wikipedia') {
      const m = String(spec).match(/^([a-z-]+):(.+)$/i);
      if (m) return `https://${m[1]}.wikipedia.org/wiki/${encodeURIComponent(m[2].trim().replace(/ /g, '_'))}`;
      return `https://en.wikipedia.org/wiki/${encodeURIComponent(String(spec).trim().replace(/ /g, '_'))}`;
    }
    return `https://commons.wikimedia.org/wiki/${encodeURIComponent(String(spec).trim().replace(/ /g, '_'))}`;
  }

  function renderGisPane(parish, aud) {
    const content = $('gisContent');
    content.replaceChildren();

    const pre = aud?.gis || null;
    const live = liveGisCache[parish.slug] || null;
    const cct = live?.cct || (pre?.cctLidarHeightM != null || pre?.cctObjectId != null ? {
      objectId: pre.cctObjectId,
      lidarHeightM: pre.cctLidarHeightM,
      areaM2: pre.cctLidarAreaM2,
      containsPoint: pre.cctContainsPoint,
      distanceM: pre.cctDistanceM,
      dataSource: pre.cctDataSource,
      acquisitionPeriod: pre.cctAcquisitionPeriod,
      vertexCount: pre.cctVertexCount
    } : null);
    const cctPhoto = live?.cctPhoto || (pre?.cctPhotoObjectId != null ? {
      objectId: pre.cctPhotoObjectId,
      roofElevMslM: pre.cctPhotoElevMslM,
      areaM2: pre.cctPhotoAreaM2,
      containsPoint: pre.cctPhotoContainsPoint,
      vertexCount: pre.cctPhotoVertexCount
    } : null);
    const osm = live?.osm || (pre?.osmId != null ? {
      osmId: pre.osmId,
      osmType: pre.osmType,
      name: pre.osmName,
      building: pre.osmBuilding,
      amenity: pre.osmAmenity,
      heightM: pre.osmHeightM,
      levels: pre.osmLevels,
      roofShape: pre.osmRoofShape,
      roofHeightM: pre.osmRoofHeightM,
      roofMaterial: pre.osmRoofMaterial,
      roofColour: pre.osmRoofColour,
      wallColour: pre.osmWallColour,
      partCount: pre.osmPartCount,
      vertexCount: pre.osmVertexCount,
      areaM2: pre.osmAreaM2,
      containsPoint: pre.osmContainsPoint,
      wikipedia: pre.osmWikipedia,
      wikimediaCommons: pre.osmWikimediaCommons
    } : null);

    const makeCard = (title, rows) => {
      const card = el('div', 'gisCard');
      card.append(el('h4', '', title));
      if (!rows.length) {
        card.append(el('p', 'muted small', 'No data loaded yet. Click "Query Cape Town 2023 LiDAR & OSM Now" or run node fetch-parish-gis-reference.cjs on your PC.'));
        return card;
      }
      const tbl = el('table', 'gisTable');
      for (const [k, v] of rows) {
        const tr = document.createElement('tr');
        const tdKey = el('td', '', k);
        const tdVal = document.createElement('td');
        if (v && typeof v === 'object' && v.href) {
          const a = el('a', 'extBtn', v.text);
          a.href = v.href;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          tdVal.append(a);
        } else {
          tdVal.textContent = v == null ? '—' : String(v);
        }
        tr.append(tdKey, tdVal);
        tbl.append(tr);
      }
      card.append(tbl);
      return card;
    };

    const cctRows = cct ? [
      ['Object ID (L11)', cct.objectId],
      ['2023 LiDAR Height', cct.lidarHeightM != null ? `${cct.lidarHeightM} m` : '—'],
      ['Modeled Eave / Ridge', `${parish.specs.eaveH} m / ${parish.specs.ridgeH} m`],
      ['Delta vs Midpoint', cct.lidarHeightM != null ? `${(cct.lidarHeightM - (parish.specs.eaveH + parish.specs.ridgeH) * 0.5).toFixed(2)} m` : '—'],
      ['LiDAR / Model Area', `${cct.areaM2 ?? '—'} m² / ${parish.area} m²`],
      ['Pin Inside / Verts', `${cct.containsPoint ? 'yes' : 'no'} (${cct.distanceM ?? '—'} m) · ${cct.vertexCount ?? '—'}v`],
      ['Photo L2 (Area / Verts / MSL)', cctPhoto ? `${cctPhoto.areaM2 ?? '—'} m² / ${cctPhoto.vertexCount ?? '—'}v / ${cctPhoto.roofElevMslM ?? '—'} m MSL` : '—'],
      ['Source / Period', `${cct.dataSource || '—'} (${cct.acquisitionPeriod || '—'})`]
    ] : (cctPhoto ? [
      ['Photo L2 Object ID', cctPhoto.objectId],
      ['Photo Area / Verts', `${cctPhoto.areaM2 ?? '—'} m² / ${cctPhoto.vertexCount ?? '—'}v`],
      ['Roof Elev (MSL)', cctPhoto.roofElevMslM != null ? `${cctPhoto.roofElevMslM} m` : '—'],
      ['Pin Inside', cctPhoto.containsPoint ? 'yes' : 'no']
    ] : []);

    const osmRows = osm ? [
      ['OSM Element', `${osm.osmType || ''} ${osm.osmId || ''}`.trim()],
      ['Name / Tag', `${osm.name || '—'} (${osm.building || '—'}${osm.amenity ? ', ' + osm.amenity : ''})`],
      ['OSM Area / Verts', `${osm.areaM2 ?? '—'} m² / ${osm.vertexCount ?? '—'}v (${osm.containsPoint ? 'pin inside' : 'off-pin'})`],
      ['OSM Height / Levels', `${osm.heightM != null ? osm.heightM + ' m' : '—'} / ${osm.levels ?? '—'}`],
      ['Roof Shape / Height', `${osm.roofShape || '—'} / ${osm.roofHeightM != null ? osm.roofHeightM + ' m' : '—'}`],
      ['Roof / Wall Colour', `${osm.roofColour || '—'} / ${osm.wallColour || '—'}`],
      ['Building Parts', osm.partCount ?? 0],
      ...(osm.wikipedia ? [['Wikipedia', { text: osm.wikipedia, href: buildWikiHref(osm.wikipedia, 'wikipedia') }]] : []),
      ...(osm.wikimediaCommons ? [['Wikimedia Commons', { text: osm.wikimediaCommons, href: buildWikiHref(osm.wikimediaCommons, 'commons') }]] : [])
    ] : [];

    content.append(
      makeCard('City of Cape Town 2023 LiDAR (L11) & Photo (L2)', cctRows),
      makeCard('OpenStreetMap Building & Heritage Tags', osmRows)
    );
  }

  async function queryLiveGisForActive() {
    const parish = parishBySlug.get(activeSlug);
    if (!parish) return;
    $('gisStatus').textContent = 'Querying open GIS endpoints...';
    const inCct = parish.lat >= -34.40 && parish.lat <= -33.45 && parish.lon >= 18.25 && parish.lon <= 19.05;
    const out = { cct: null, cctPhoto: null, osm: null };
    const errs = [];

    if (inCct) {
      const d = 0.00045;
      const geom = `${(parish.lon - d).toFixed(6)},${(parish.lat - d).toFixed(6)},${(parish.lon + d).toFixed(6)},${(parish.lat + d).toFixed(6)}`;
      try {
        const params = new URLSearchParams({
          where: '1=1', geometry: geom, geometryType: 'esriGeometryEnvelope',
          spatialRel: 'esriSpatialRelIntersects', inSR: '4326', outSR: '4326',
          outFields: 'OBJECTID,BLD_HGHT,DATA_SRC,ACQS_PRD,ACQS_MTHD,Shape__Area', returnGeometry: 'true', f: 'geojson'
        });
        const res = await fetch(`${CCT_URL}?${params.toString()}`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const geo = await res.json();
        const feat = geo.features?.[0];
        if (feat) {
          const ring = feat.geometry?.coordinates?.[0] || feat.geometry?.coordinates?.[0]?.[0] || [];
          out.cct = {
            objectId: feat.properties?.OBJECTID ?? feat.id ?? null,
            lidarHeightM: feat.properties?.BLD_HGHT != null ? Number(Number(feat.properties.BLD_HGHT).toFixed(2)) : null,
            areaM2: feat.properties?.Shape__Area != null ? Number(Number(feat.properties.Shape__Area).toFixed(1)) : null,
            containsPoint: true,
            dataSource: feat.properties?.DATA_SRC || null,
            acquisitionPeriod: feat.properties?.ACQS_PRD || null,
            vertexCount: Math.max(0, ring.length - 1)
          };
        }
      } catch (err) {
        errs.push('CCT L11: ' + err.message);
      }

      try {
        const p2 = new URLSearchParams({
          where: '1=1', geometry: geom, geometryType: 'esriGeometryEnvelope',
          spatialRel: 'esriSpatialRelIntersects', inSR: '4326', outSR: '4326',
          outFields: 'OBJECTID,BLD_HGT,Shape__Area', returnGeometry: 'true', f: 'geojson'
        });
        const res2 = await fetch(`${CCT_PHOTO_URL}?${p2.toString()}`);
        if (res2.ok) {
          const geo2 = await res2.json();
          const feat2 = geo2.features?.[0];
          if (feat2) {
            const ring2 = feat2.geometry?.coordinates?.[0] || feat2.geometry?.coordinates?.[0]?.[0] || [];
            out.cctPhoto = {
              objectId: feat2.properties?.OBJECTID ?? feat2.id ?? null,
              roofElevMslM: feat2.properties?.BLD_HGT != null ? Number(Number(feat2.properties.BLD_HGT).toFixed(2)) : null,
              areaM2: feat2.properties?.Shape__Area != null ? Number(Number(feat2.properties.Shape__Area).toFixed(1)) : null,
              containsPoint: true,
              vertexCount: Math.max(0, ring2.length - 1)
            };
          }
        }
      } catch {}
    }

    try {
      const d = 0.00055;
      const bbox = `${(parish.lon - d).toFixed(6)},${(parish.lat - d).toFixed(6)},${(parish.lon + d).toFixed(6)},${(parish.lat + d).toFixed(6)}`;
      const res = await fetch(`${OSM_MAP_URL}?bbox=${bbox}`, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const els = (data.elements || []).filter(e => e.tags && (e.type === 'way' || e.type === 'relation'));
      const bld = els.find(e => e.tags.building && (e.tags.amenity === 'place_of_worship' || e.tags.building === 'church' || e.tags.building === 'cathedral')) ||
        els.find(e => e.tags.building) || els.find(e => e.tags['building:part']);
      const parts = els.filter(e => e.tags['building:part']);
      if (bld) {
        out.osm = {
          osmId: bld.id,
          osmType: bld.type,
          name: bld.tags.name || null,
          building: bld.tags.building || bld.tags['building:part'] || null,
          amenity: bld.tags.amenity || null,
          heightM: bld.tags.height ? parseFloat(bld.tags.height) : null,
          levels: bld.tags['building:levels'] ? parseFloat(bld.tags['building:levels']) : null,
          roofShape: bld.tags['roof:shape'] || null,
          roofHeightM: bld.tags['roof:height'] ? parseFloat(bld.tags['roof:height']) : null,
          roofMaterial: bld.tags['roof:material'] || null,
          roofColour: bld.tags['roof:colour'] || null,
          wallColour: bld.tags['building:colour'] || null,
          wikipedia: bld.tags.wikipedia || null,
          wikimediaCommons: bld.tags.wikimedia_commons || null,
          partCount: parts.length,
          vertexCount: Array.isArray(bld.nodes) ? Math.max(0, bld.nodes.length - 1) : null
        };
      }
    } catch (err) {
      errs.push('OSM: ' + err.message);
    }

    liveGisCache[parish.slug] = out;
    $('gisStatus').textContent = errs.length ? errs.join(' | ') : 'Updated just now.';
    renderGisPane(parish, auditBySlug.get(parish.slug));
  }

  function updateGoogle3dLocation(parish) {
    if (!map3dEl) return;
    const pose = getCameraCompassPose();
    try {
      map3dEl.center = { lat: parish.lat, lng: parish.lon, altitude: 25 };
      map3dEl.range = pose.range;
      map3dEl.tilt = pose.tilt;
      map3dEl.heading = pose.heading;
    } catch {}
  }

  function loadGoogleMaps3d() {
    const key = $('gmapsKeyInput').value.trim();
    if (!key) {
      $('google3dStatus').textContent = 'Enter a Google Maps JS API key first, or use the Google Earth 3D link above.';
      return;
    }
    try { localStorage.setItem(GMAPS_KEY_STORAGE, key); } catch {}
    const parish = parishBySlug.get(activeSlug);

    const mountMapElement = async () => {
      try {
        await window.google.maps.importLibrary('maps3d');
        const container = $('google3dContainer');
        container.replaceChildren();
        const pose = getCameraCompassPose();
        map3dEl = document.createElement('gmp-map-3d');
        map3dEl.setAttribute('mode', 'hybrid');
        map3dEl.setAttribute('center', `${parish.lat},${parish.lon},25`);
        map3dEl.setAttribute('range', String(pose.range));
        map3dEl.setAttribute('tilt', String(pose.tilt));
        map3dEl.setAttribute('heading', String(pose.heading));
        container.append(map3dEl);
        $('google3dStatus').textContent = 'Google Maps 3D loaded (Photorealistic 3D Tiles).';
      } catch (err) {
        $('google3dStatus').textContent = 'Failed to initialize <gmp-map-3d>: ' + err.message;
      }
    };

    if (window.google?.maps?.importLibrary && gmapsLoadedKey === key) {
      mountMapElement();
      return;
    }

    $('google3dStatus').textContent = 'Loading Google Maps 3D library...';
    gmapsLoadedKey = key;
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=beta&libraries=maps3d`;
    s.onload = mountMapElement;
    s.onerror = () => {
      $('google3dStatus').textContent = 'Could not load Google Maps JS API (check key, billing, or network access).';
    };
    document.head.append(s);
  }

  function populateForm() {
    const parish = parishBySlug.get(activeSlug);
    const rec = overrides[activeSlug] || {};
    const s = parish.specs || {};

    $('ov_status').value = rec.status || 'unreviewed';
    $('ov_footprint_issue').value = rec.footprint_issue || '';
    $('ov_roof_type').value = rec.roof_type || '';
    $('ov_roof_pitch_deg').value = rec.roof_pitch_deg ?? '';
    $('ov_roof_pitch_deg').placeholder = String(s.pitch ?? '');
    $('ov_eave_height_m').value = rec.eave_height_m ?? '';
    $('ov_eave_height_m').placeholder = String(s.eaveH ?? '');
    $('ov_ridge_height_m').value = rec.ridge_height_m ?? '';
    $('ov_ridge_height_m').placeholder = String(s.ridgeH ?? '');
    $('ov_has_tower').value = rec.has_tower === true ? 'true' : rec.has_tower === false ? 'false' : '';
    $('ov_tower_shape').value = rec.tower_shape || '';
    $('ov_tower_position').value = rec.tower_position || '';
    $('ov_tower_height_m').value = rec.tower_height_m ?? '';
    $('ov_tower_height_m').placeholder = String(s.towerH ?? '');
    $('ov_axis_bearing_deg').value = rec.axis_bearing_deg ?? '';
    $('ov_axis_bearing_deg').placeholder = String(parish.bearing ?? '');
    $('ov_entrance_flipped').value = rec.entrance_flipped === true ? 'true' : rec.entrance_flipped === false ? 'false' : '';
    $('ov_skew_correction_deg').value = rec.skew_correction_deg ?? '';
    $('ov_window_style').value = rec.window_style || '';
    $('ov_has_parapet_battlements').value = rec.has_parapet_battlements === true ? 'true' : rec.has_parapet_battlements === false ? 'false' : '';
    $('ov_has_front_porch').value = rec.has_front_porch === true ? 'true' : rec.has_front_porch === false ? 'false' : '';
    $('ov_wall_color_hex').value = rec.wall_color_hex || '';
    $('ov_wall_color_hex').placeholder = s.wall || '#rrggbb';
    $('ov_roof_color_hex').value = rec.roof_color_hex || '';
    $('ov_roof_color_hex').placeholder = s.roof || '#rrggbb';
    $('ov_trim_color_hex').value = rec.trim_color_hex || '';
    $('ov_trim_color_hex').placeholder = s.trim || '#rrggbb';
    $('ov_notes').value = rec.notes || '';

    $('overrideSavedNote').textContent = overrides[activeSlug]
      ? `Saved override (${rec.source || 'manual'})`
      : 'No local override yet';
  }

  function readFormIntoOverride() {
    if (!activeSlug) return;
    const prev = overrides[activeSlug] || {};
    const next = {};
    for (const field of OVERRIDE_FIELDS) {
      const input = $('ov_' + field);
      if (!input) continue;
      const raw = input.value.trim();
      if (field === 'status') {
        if (raw && raw !== 'unreviewed') next.status = raw;
        continue;
      }
      if (!raw) continue;
      if (NUMBER_FIELDS.has(field)) {
        const num = Number(raw);
        if (Number.isFinite(num)) next[field] = num;
      } else if (BOOL_FIELDS.has(field)) {
        next[field] = raw === 'true';
      } else {
        next[field] = raw;
      }
    }
    if (Object.keys(next).length === 0) {
      delete overrides[activeSlug];
    } else {
      next.source = prev.source === 'local-glb-audit' && !prev.editedManually ? 'local-glb-audit' : 'manual-audit';
      next.updatedAt = new Date().toISOString();
      overrides[activeSlug] = next;
    }
    saveOverrides();
    $('overrideSavedNote').textContent = overrides[activeSlug] ? 'Saved to browser storage' : 'No local override yet';
    updateHeaderBadges();
    renderList();
    updateProgress();
  }

  function updateHeaderBadges() {
    const parish = parishBySlug.get(activeSlug);
    const aud = auditBySlug.get(activeSlug);
    const st = getStatus(activeSlug);
    const priBadge = $('activePriorityBadge');
    priBadge.className = 'badge ' + (aud?.priority || 'low');
    priBadge.textContent = (aud?.priority || 'low') + ' priority';
    $('activeSourceBadge').textContent = parish.source;
    const stBadge = $('activeStatusBadge');
    stBadge.className = 'badge status-' + st;
    stBadge.textContent = st;
  }

  function selectParish(slug) {
    const parish = parishBySlug.get(slug);
    if (!parish) return;
    activeSlug = slug;
    const aud = auditBySlug.get(slug);

    $('activeName').textContent = parish.name;
    $('activeMeta').textContent =
      `${parish.deanery} · ${parish.lat.toFixed(5)}, ${parish.lon.toFixed(5)} · ` +
      `${parish.w}×${parish.l} m (${parish.area} m²) · axis ${parish.bearing}°`;
    updateHeaderBadges();

    const chips = $('activeFlags');
    chips.replaceChildren();
    const descs = auditDoc.flagDescriptions || {};
    if (!aud?.flags?.length) {
      chips.append(el('span', 'flagChip', 'No automated flags'));
    } else {
      for (const code of aud.flags) {
        const info = descs[code] || {};
        const chip = el('span', `flagChip ${info.severity || ''}`, info.label || code);
        chip.title = info.description || code;
        chips.append(chip);
      }
    }

    const metrics = $('metricsStrip');
    metrics.replaceChildren();
    const gm = aud?.glbMetrics || {};
    const items = [
      `Roof: ${parish.specs.roofType} (${parish.specs.pitch}°)`,
      `Eave/Ridge: ${parish.specs.eaveH}m / ${parish.specs.ridgeH}m`,
      `GLB Roof Peak: ${gm.roofMaxY ?? '—'}m`,
      ...(aud?.gis?.cctLidarHeightM != null ? [
        `2023 LiDAR H: ${aud.gis.cctLidarHeightM}m${aud.gis.cctContainsPoint ? '' : ' (off-pin)'}`,
        `LiDAR Area: ${aud.gis.cctLidarAreaM2 ?? '—'}m²`
      ] : []),
      `Tower: ${parish.specs.tower ? `${parish.specs.towerShape} (${parish.specs.towerPos}, ${parish.specs.towerH}m)` : 'none'}`,
      `Skew: ${aud?.skewDeg ?? 0}°`,
      `Floating Crosses: ${gm.floatingCrosses?.length || 0}` +
        (gm.floatingCrosses?.length ? ` (gap ${gm.floatingCrosses[0].gap ?? 'off-mesh'}m)` : '')
    ];
    for (const txt of items) metrics.append(el('span', '', txt));

    const links = buildLinks(parish);
    $('linkEarth').href = links.googleEarth3d;
    $('linkMaps').href = links.googleMaps3d;
    $('linkStreetView').href = links.googleStreetView;
    $('linkOsm').href = links.openStreetMap;

    renderFootprintSvg(parish, aud);
    renderGisPane(parish, aud);
    populateForm();
    renderList();
    loadThreeModel(parish, aud);
    updateGoogle3dLocation(parish);
  }

  function stepParish(delta) {
    if (!filteredSlugs.length) return;
    const idx = Math.max(0, filteredSlugs.indexOf(activeSlug));
    const nextIdx = (idx + delta + filteredSlugs.length) % filteredSlugs.length;
    selectParish(filteredSlugs[nextIdx]);
  }

  function setRefTab(tabName) {
    activeRefTab = tabName;
    const map = {
      footprint: [$('tabFootprint'), $('paneFootprint')],
      google3d: [$('tabGoogle3d'), $('paneGoogle3d')],
      gis: [$('tabGis'), $('paneGis')]
    };
    for (const [key, [tabBtn, pane]] of Object.entries(map)) {
      const active = key === tabName;
      tabBtn.classList.toggle('active', active);
      tabBtn.setAttribute('aria-selected', active ? 'true' : 'false');
      pane.hidden = !active;
    }
    if (tabName === 'google3d' && map3dEl && activeSlug) {
      updateGoogle3dLocation(parishBySlug.get(activeSlug));
    }
  }

  function exportOverridesJson() {
    const cleanOverrides = {};
    for (const slug of Object.keys(overrides).sort()) {
      const rec = { ...overrides[slug] };
      if (Object.keys(rec).length) cleanOverrides[slug] = rec;
    }
    const payload = {
      schemaVersion: 1,
      targetArchive: 'adct_archive/v2_archive',
      note: 'Model accuracy audit overrides exported from parish-audit.html',
      updatedAt: new Date().toISOString(),
      overrides: cleanOverrides
    };
    const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'model-overrides.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importOverridesFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const doc = JSON.parse(String(reader.result || '{}'));
        const incoming = doc.overrides && typeof doc.overrides === 'object' ? doc.overrides : doc;
        for (const [slug, rec] of Object.entries(incoming)) {
          if (parishBySlug.has(slug) && rec && typeof rec === 'object') {
            overrides[slug] = { ...rec };
          }
        }
        saveOverrides();
        populateForm();
        applyFilters();
        updateProgress();
      } catch (err) {
        alert('Invalid overrides JSON: ' + err.message);
      }
    };
    reader.readAsText(file);
  }

  function bindEvents() {
    for (const id of ['searchInput', 'fPriority', 'fDeanery', 'fFlag', 'fSource', 'fStatus']) {
      $(id).addEventListener(id === 'searchInput' ? 'input' : 'change', applyFilters);
    }
    $('prevBtn').addEventListener('click', () => stepParish(-1));
    $('nextBtn').addEventListener('click', () => stepParish(1));
    $('quickVerifiedBtn').addEventListener('click', () => {
      $('ov_status').value = 'verified';
      readFormIntoOverride();
    });
    $('quickFixBtn').addEventListener('click', () => {
      $('ov_status').value = 'needs-fix';
      readFormIntoOverride();
    });

    $('modeExteriorBtn').addEventListener('click', () => {
      viewMode = 'exterior';
      $('modeExteriorBtn').classList.add('active');
      $('modeCutawayBtn').classList.remove('active');
      applyDisplayModes();
      onOrbitChange();
    });
    $('modeCutawayBtn').addEventListener('click', () => {
      viewMode = 'cutaway';
      $('modeCutawayBtn').classList.add('active');
      $('modeExteriorBtn').classList.remove('active');
      applyDisplayModes();
      onOrbitChange();
    });
    $('wireframeBtn').addEventListener('click', () => {
      wireframeMode = !wireframeMode;
      $('wireframeBtn').classList.toggle('active', wireframeMode);
      applyDisplayModes();
    });
    $('compassBtn').addEventListener('click', () => {
      showCompass = !showCompass;
      $('compassBtn').classList.toggle('active', showCompass);
      applyDisplayModes();
    });
    $('resetCamBtn').addEventListener('click', () => {
      if (modelRoot) resetCameraForModel(modelRoot);
    });

    $('tabFootprint').addEventListener('click', () => setRefTab('footprint'));
    $('tabGoogle3d').addEventListener('click', () => setRefTab('google3d'));
    $('tabGis').addEventListener('click', () => setRefTab('gis'));
    $('syncEarthHeadingBtn').addEventListener('click', () => onOrbitChange());
    $('loadGoogle3dBtn').addEventListener('click', loadGoogleMaps3d);
    $('forgetKeyBtn').addEventListener('click', () => {
      try { localStorage.removeItem(GMAPS_KEY_STORAGE); } catch {}
      $('gmapsKeyInput').value = '';
      $('google3dStatus').textContent = 'API key cleared from local browser storage.';
    });
    $('queryGisBtn').addEventListener('click', queryLiveGisForActive);

    for (const field of OVERRIDE_FIELDS) {
      const inp = $('ov_' + field);
      if (!inp) continue;
      const evt = inp.tagName === 'SELECT' ? 'change' : 'input';
      inp.addEventListener(evt, () => {
        if (overrides[activeSlug]) overrides[activeSlug].editedManually = true;
        readFormIntoOverride();
      });
    }

    $('resetParishOverrideBtn').addEventListener('click', () => {
      delete overrides[activeSlug];
      saveOverrides();
      populateForm();
      updateHeaderBadges();
      renderList();
      updateProgress();
    });

    $('exportOverridesBtn').addEventListener('click', exportOverridesJson);
    $('importOverridesInput').addEventListener('change', e => importOverridesFile(e.target.files?.[0]));
    $('clearOverridesBtn').addEventListener('click', () => {
      if (!confirm('Clear all locally saved audit overrides in this browser?')) return;
      overrides = {};
      saveOverrides();
      populateForm();
      applyFilters();
      updateProgress();
    });

    document.addEventListener('keydown', e => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'n' || e.key === 'ArrowRight') { e.preventDefault(); stepParish(1); }
      else if (k === 'p' || e.key === 'ArrowLeft') { e.preventDefault(); stepParish(-1); }
      else if (k === 'e') {
        e.preventDefault();
        (viewMode === 'exterior' ? $('modeCutawayBtn') : $('modeExteriorBtn')).click();
      } else if (k === 'v') {
        e.preventDefault();
        $('quickVerifiedBtn').click();
      } else if (k === 'f') {
        e.preventDefault();
        $('quickFixBtn').click();
      }
    });
  }

  function init() {
    if (location.protocol === 'file:') {
      $('fileProtocolBanner').hidden = false;
    }
    overrides = loadStoredOverrides();
    try {
      const savedKey = localStorage.getItem(GMAPS_KEY_STORAGE);
      if (savedKey) $('gmapsKeyInput').value = savedKey;
    } catch {}

    initThree();
    populateFilterDropdowns();
    bindEvents();
    applyFilters();
    // applyFilters only selects a parish when the active one is filtered out, so show the first one here.
    if (activeSlug) selectParish(activeSlug);
    updateProgress();
    seedBaselineOverrides();
  }

  return { init, buildLinks };
})();

ParishAuditApp.init();
