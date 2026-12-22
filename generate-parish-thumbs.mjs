#!/usr/bin/env node
'use strict';

// Generates 320x200 WebP thumbnails for all 124 ADCT parishes + generic church under assets/parishes/thumbs/.
// Uses headless Microsoft Edge + Three.js (zero external npm dependencies).
// Pass slugs to redo only those; set BROWSER_PATH to use another Chromium-based browser.

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = __dirname;
const THUMBS_DIR = path.join(REPO, 'assets', 'parishes', 'thumbs');
const EDGE = process.env.BROWSER_PATH || (fs.existsSync(String.raw`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`)
  ? String.raw`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`
  : String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe`);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

const STUDIO_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Parish Thumbnail Studio</title></head>
<body style="margin:0;background:#e6ebf0;">
<canvas id="c" width="320" height="200"></canvas>
<script src="/vendor/three.min.js"></script>
<script src="/mass-gltf-loader.js"></script>
<script src="/parishes-adct.js"></script>
<script>
'use strict';
(function () {
  const W = 320, H = 200;
  const canvas = document.getElementById('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.setPixelRatio(1);
  renderer.outputEncoding = THREE.sRGBEncoding;

  const scene = new THREE.Scene();
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = 4; bgCanvas.height = 256;
  const bgCtx = bgCanvas.getContext('2d');
  const grad = bgCtx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#9fb8cf');
  grad.addColorStop(0.62, '#d5dee3');
  grad.addColorStop(1, '#c8bca4');
  bgCtx.fillStyle = grad;
  bgCtx.fillRect(0, 0, 4, 256);
  scene.background = new THREE.CanvasTexture(bgCanvas);

  const hemi = new THREE.HemisphereLight('#fffdf6', '#6d6253', 0.68);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff2d6', 0.92);
  sun.position.set(18, 28, 22);
  scene.add(sun);
  const rim = new THREE.DirectionalLight('#a8c3de', 0.32);
  rim.position.set(-16, 10, -18);
  scene.add(rim);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48),
    new THREE.MeshStandardMaterial({ color: '#9c927d', roughness: 0.96, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const camera = new THREE.PerspectiveCamera(34, W / H, 0.1, 600);
  const az = 36 * Math.PI / 180;
  const el = 23 * Math.PI / 180;
  const viewDir = new THREE.Vector3(
    Math.cos(el) * Math.sin(az),
    Math.sin(el),
    Math.cos(el) * Math.cos(az)
  ).normalize();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const rightVec = new THREE.Vector3().crossVectors(worldUp, viewDir).normalize();
  const upVec = new THREE.Vector3().crossVectors(viewDir, rightVec).normalize();

  const checkCanvas = document.createElement('canvas');
  checkCanvas.width = 64; checkCanvas.height = 40;
  const checkCtx = checkCanvas.getContext('2d', { willReadFrequently: true });

  function frameAndRender(group) {
    scene.add(group);
    group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    group.position.set(-center.x, -box.min.y, -center.z);
    group.updateMatrixWorld(true);

    const nBox = new THREE.Box3().setFromObject(group);
    const nCenter = nBox.getCenter(new THREE.Vector3());
    const corners = [];
    for (const x of [nBox.min.x, nBox.max.x]) {
      for (const y of [nBox.min.y, nBox.max.y]) {
        for (const z of [nBox.min.z, nBox.max.z]) {
          corners.push(new THREE.Vector3(x, y, z));
        }
      }
    }
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    let dist = 10;
    for (const c of corners) {
      const rel = c.clone().sub(nCenter);
      const rx = Math.abs(rel.dot(rightVec));
      const ry = Math.abs(rel.dot(upVec));
      const rz = rel.dot(viewDir);
      const dX = rx / Math.tan(hFov / 2) + rz;
      const dY = ry / Math.tan(vFov / 2) + rz;
      dist = Math.max(dist, dX * 1.03, dY * 1.03);
    }

    const discRadius = Math.max(size.x, size.z, 12) * 0.85;
    ground.scale.set(discRadius, discRadius, 1);
    ground.position.y = -0.02;

    camera.near = Math.max(0.1, dist * 0.05);
    camera.far = dist * 8 + 100;
    camera.position.copy(nCenter).addScaledVector(viewDir, dist);
    camera.lookAt(nCenter);
    camera.updateProjectionMatrix();

    renderer.render(scene, camera);

    checkCtx.drawImage(canvas, 0, 0, 64, 40);
    const data = checkCtx.getImageData(0, 0, 64, 40).data;
    let minL = 255, maxL = 0;
    for (let i = 0; i < data.length; i += 4) {
      const l = (data[i] + data[i + 1] + data[i + 2]) / 3;
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
    }
    if (maxL - minL < 8) {
      throw new Error('Rendered frame appears blank (contrast ' + (maxL - minL) + ')');
    }
    const url = canvas.toDataURL('image/webp', 0.80);

    scene.remove(group);
    group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) for (const m of [].concat(o.material)) if (m && m.dispose) m.dispose();
    });
    return url;
  }

  function buildGenericChurch() {
    const g = new THREE.Group();
    const mWall = new THREE.MeshStandardMaterial({ color: '#ede3cf', roughness: 0.84 });
    const mPlinth = new THREE.MeshStandardMaterial({ color: '#b7a88e', roughness: 0.9 });
    const mRoof = new THREE.MeshStandardMaterial({ color: '#9c4c3a', roughness: 0.78 });
    const mTrim = new THREE.MeshStandardMaterial({ color: '#7d684a', roughness: 0.72 });
    const mDoor = new THREE.MeshStandardMaterial({ color: '#5b3924', roughness: 0.65 });
    const mGlass = new THREE.MeshStandardMaterial({ color: '#7ea2ba', roughness: 0.25, metalness: 0.15 });
    const mGold = new THREE.MeshStandardMaterial({ color: '#d7b255', roughness: 0.35, metalness: 0.65 });

    const add = (geom, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geom, mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      g.add(m);
      return m;
    };
    add(new THREE.BoxGeometry(24, 0.45, 22.6), mPlinth, 0, 0.225, 0);
    add(new THREE.BoxGeometry(23.2, 5.2, 21.8), mWall, 0, 2.825, 0);

    // Gable ends & pitched roof planes
    const shape = new THREE.Shape();
    shape.moveTo(-11.6, 0);
    shape.lineTo(11.6, 0);
    shape.lineTo(0, 4.0);
    shape.closePath();
    const gableGeom = new THREE.ExtrudeGeometry(shape, { depth: 22.2, bevelEnabled: false });
    gableGeom.translate(0, 5.42, -11.1);
    g.add(new THREE.Mesh(gableGeom, mWall));

    const slopeLen = Math.hypot(12.2, 4.2);
    const slopeAng = Math.atan2(4.2, 12.2);
    add(new THREE.BoxGeometry(slopeLen, 0.28, 22.8), mRoof, -6.0, 7.38, 0, 0, 0, slopeAng);
    add(new THREE.BoxGeometry(slopeLen, 0.28, 22.8), mRoof, 6.0, 7.38, 0, 0, 0, -slopeAng);
    add(new THREE.BoxGeometry(0.45, 0.35, 22.9), mTrim, 0, 9.45, 0);

    // Front double doors + rose window + ridge cross
    add(new THREE.BoxGeometry(3.2, 3.3, 0.35), mTrim, 0, 1.85, 10.95);
    add(new THREE.BoxGeometry(2.6, 2.95, 0.4), mDoor, 0, 1.72, 11.0);
    add(new THREE.CylinderGeometry(1.2, 1.2, 0.3, 24), mGlass, 0, 5.6, 11.05, Math.PI / 2, 0, 0);
    add(new THREE.BoxGeometry(0.22, 1.6, 0.22), mGold, 0, 10.2, 11.1);
    add(new THREE.BoxGeometry(1.0, 0.22, 0.22), mGold, 0, 10.45, 11.1);

    // Arched side windows
    for (const side of [-1, 1]) {
      for (const z of [-6.5, -2.0, 2.5, 7.0]) {
        add(new THREE.BoxGeometry(0.2, 2.4, 1.35), mGlass, side * 11.62, 3.0, z);
      }
    }
    return g;
  }

  const bySlug = new Map((typeof ADCT_PARISHES !== 'undefined' ? ADCT_PARISHES : []).map(p => [p.slug, p]));
  const texCache = new Map();
  function getTex(file, isSRGB) {
    const key = file + ':' + (isSRGB ? 1 : 0);
    if (texCache.has(key)) return texCache.get(key);
    const p = new Promise(resolve => {
      const img = new Image();
      const tex = new THREE.Texture(img);
      tex.flipY = false;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.encoding = isSRGB ? THREE.sRGBEncoding : THREE.LinearEncoding;
      img.onload = () => { tex.needsUpdate = true; resolve(tex); };
      img.onerror = () => resolve(null);
      img.src = '/assets/parishes/textures/' + file;
    });
    texCache.set(key, p);
    return p;
  }

  async function applyParishTextures(root, slug) {
    const parish = bySlug.get(slug);
    const wall = parish?.tex?.wall || 'wall_stucco';
    const roof = parish?.tex?.roof || 'roof_tiles';
    const specs = {
      Mat_Walls: { base: wall, n: 0.8 },
      Mat_Tower: { base: wall, n: 0.8 },
      Mat_Trim: { base: wall, n: 0.55 },
      Mat_Roof: { base: roof, n: 0.95 },
      Mat_Foundation: { base: 'foundation_stone', n: 0.9 },
      Mat_Glass: { base: 'glass_leaded', n: 0.65 },
      Mat_Entrance: { base: 'wood_grain', n: 0.75 },
    };
    const jobs = [];
    root.traverse(obj => {
      if (!obj.isMesh || !obj.visible || !obj.material) return;
      for (const m of [].concat(obj.material)) {
        const sp = specs[m.name];
        if (!sp) continue;
        jobs.push((async () => {
          const [d, nrm] = await Promise.all([
            getTex(sp.base + '_diffuse.jpg', true),
            getTex(sp.base + '_normal.png', false),
          ]);
          if (d) m.map = d;
          if (nrm) {
            m.normalMap = nrm;
            m.normalScale = new THREE.Vector2(sp.n, sp.n);
          }
          m.needsUpdate = true;
        })());
      }
    });
    await Promise.all(jobs);
  }

  window.renderGenericThumb = () => frameAndRender(buildGenericChurch());

  window.renderParishThumb = async slug => {
    const loader = new THREE.GLTFLoader();
    const gltf = await new Promise((resolve, reject) => {
      loader.load('/assets/parishes/glb/' + slug + '.glb', resolve, undefined, reject);
    });
    const root = gltf.scene;
    let extCount = 0;
    root.traverse(obj => {
      if (obj.isMesh) {
        const isExt = (obj.name || '').startsWith('Exterior_');
        if (isExt) { obj.visible = true; extCount++; }
        else obj.visible = false;
      }
    });
    if (extCount === 0) {
      root.traverse(obj => { if (obj.isMesh) obj.visible = true; });
    }
    await applyParishTextures(root, slug);
    return frameAndRender(root);
  };
})();
</script>
</body>
</html>`;

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
      if (cleanUrl === '/studio.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(STUDIO_HTML);
        return;
      }
      const rel = cleanUrl.replace(/^\/+/, '');
      const full = path.resolve(REPO, rel);
      if (!full.startsWith(path.resolve(REPO))) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      fs.readFile(full, (err, data) => {
        if (err) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function launchBrowser(userDataDir) {
  return new Promise((resolve, reject) => {
    const proc = spawn(EDGE, [
      '--headless=new',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), // Chromium will not run as root without it
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    const onData = chunk => {
      stderr += chunk.toString('utf8');
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        proc.stderr.off('data', onData);
        resolve({ proc, wsUrl: m[1] });
      }
    };
    proc.stderr.on('data', onData);
    proc.on('exit', code => reject(new Error(`Browser exited (${code}): ${stderr}`)));
    setTimeout(() => reject(new Error('Timed out waiting for DevTools')), 15000);
  });
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
  }
  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }
  async evalExpr(sessionId, expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    }, sessionId);
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result?.value;
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

function writeWebpDataUrl(dataUrl, destPath) {
  const prefix = 'data:image/webp;base64,';
  if (!dataUrl.startsWith(prefix)) throw new Error('Expected WebP data URL, got ' + dataUrl.slice(0, 32));
  const buf = Buffer.from(dataUrl.slice(prefix.length), 'base64');
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF' || buf.subarray(8, 12).toString('ascii') !== 'WEBP') {
    throw new Error('Invalid WebP header for ' + path.basename(destPath));
  }
  fs.writeFileSync(destPath, buf);
  return buf.length;
}

async function main() {
  fs.mkdirSync(THUMBS_DIR, { recursive: true });
  const { ADCT_PARISHES } = require('./parishes-adct.js');
  const only = process.argv.slice(2);
  const unknown = only.filter(slug => !ADCT_PARISHES.some(p => p.slug === slug));
  if (unknown.length) throw new Error('Unknown parish slugs: ' + unknown.join(', '));
  const slugs = only.length ? only : ADCT_PARISHES.map(p => p.slug);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mass-thumbs-'));
  const { server, port } = await startServer();
  let proc, cdp;
  let totalBytes = 0;

  try {
    const launched = await launchBrowser(tmpDir);
    proc = launched.proc;
    cdp = new CDP(launched.wsUrl);
    await cdp.connect();

    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 400, height: 300, deviceScaleFactor: 1, mobile: false,
    }, sessionId);

    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/studio.html` }, sessionId);
    for (let i = 0; i < 60; i++) {
      if (await cdp.evalExpr(sessionId, `typeof window.renderParishThumb === 'function'`)) break;
      await new Promise(r => setTimeout(r, 100));
    }

    let count = slugs.length;
    if (!only.length) {
      const genUrl = await cdp.evalExpr(sessionId, `window.renderGenericThumb()`);
      totalBytes += writeWebpDataUrl(genUrl, path.join(THUMBS_DIR, 'generic.webp'));
      count++;
    }

    for (const slug of slugs) {
      const dataUrl = await cdp.evalExpr(sessionId, `window.renderParishThumb(${JSON.stringify(slug)})`);
      totalBytes += writeWebpDataUrl(dataUrl, path.join(THUMBS_DIR, slug + '.webp'));
    }

    console.log(`Generated ${count} WebP thumbnails in ${THUMBS_DIR}: ${(totalBytes / 1024).toFixed(1)} KB total (avg ${(totalBytes / count / 1024).toFixed(1)} KB)`);
  } finally {
    if (cdp) cdp.close();
    if (proc) { try { proc.kill(); } catch {} }
    server.close();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch(err => { console.error(err); process.exit(1); });
