// 2. MOUNT, STYLE & POPULATE EXACT GLB SCENE + PROCEDURAL CAMPUS LANDMARKS
let windowMaterials = [];
let gateSignMaterials = [];
const _windowTextureCache = new Map();

// Guided Walk-Through Camera state
let walkCurve = null;
let isWalkingRoute = false;
let walkProgress = 0; // 0 to 1 along the path
const WALK_DURATION_MS = 14000; // Total tour duration (14 seconds)
const WALK_EYE_HEIGHT = 4.5; // Height above road surface
let lastWalkTimestamp = 0;

function setWalkRoutePoints(routePoints) {
  const btn = document.getElementById('walkRouteBtn');
  if (!routePoints || routePoints.length < 2) {
    walkCurve = null;
    isWalkingRoute = false;
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Walk Route';
    }
    return;
  }

  // Clone points as THREE.Vector3 and smooth the path with CatmullRomCurve3
  const vectors = routePoints.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  walkCurve = new THREE.CatmullRomCurve3(vectors);
  if (btn) btn.disabled = false;
}

function startRouteWalk() {
  if (!walkCurve) return;
  isWalkingRoute = true;
  walkProgress = 0;
  lastWalkTimestamp = performance.now();
  const btn = document.getElementById('walkRouteBtn');
  if (btn) btn.textContent = 'Stop Walk';
}

function stopRouteWalk() {
  isWalkingRoute = false;
  const btn = document.getElementById('walkRouteBtn');
  if (btn) btn.textContent = 'Walk Route';
}

// Call this inside your animate() loop right before controls.update()
function updateRouteWalk() {
  if (!isWalkingRoute || !walkCurve) return;

  const now = performance.now();
  const dt = now - lastWalkTimestamp;
  lastWalkTimestamp = now;

  walkProgress += dt / WALK_DURATION_MS;
  if (walkProgress >= 1) {
    walkProgress = 1;
    stopRouteWalk();
    if (typeof window._crossNavOnOutdoorArrive === 'function') {
      const cb = window._crossNavOnOutdoorArrive;
      window._crossNavOnOutdoorArrive = null;
      cb();
    }
  }

  const pos = walkCurve.getPointAt(walkProgress);
  camera.position.set(pos.x, pos.y + WALK_EYE_HEIGHT, pos.z);

  const lookAheadT = Math.min(walkProgress + 0.04, 1);
  const lookAtPos = walkCurve.getPointAt(lookAheadT);
  controls.target.set(
    lookAtPos.x,
    lookAtPos.y + WALK_EYE_HEIGHT * 0.65,
    lookAtPos.z
  );
}

// Wire up #walkRouteBtn and allow user mouse drag to interrupt auto-walk
function initWalkRouteUI() {
  const walkRouteBtn = document.getElementById('walkRouteBtn');
  if (walkRouteBtn) {
    walkRouteBtn.addEventListener('click', () => {
      if (isWalkingRoute) stopRouteWalk();
      else startRouteWalk();
    });
  }

  if (typeof controls !== 'undefined' && controls) {
    controls.addEventListener('start', () => {
      if (isWalkingRoute) stopRouteWalk();
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initWalkRouteUI);
} else {
  initWalkRouteUI();
}

// Procedural Window Canvas Textures (day reflective glass + night emissive glow)
function getBuildingWindowTextures(wallHex) {
  if (_windowTextureCache.has(wallHex)) return _windowTextureCache.get(wallHex);

  const size = 256;
  const cols = 4;
  const rows = 2;
  const cellW = size / cols;
  const cellH = size / rows;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = size;
  emissiveCanvas.height = size;
  const eCtx = emissiveCanvas.getContext('2d');

  // Base wall color & black emissive background
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  // Subtle floor slab band & plaster micro-lines
  for (let r = 0; r < rows; r++) {
    const slabY = r * cellH;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.fillRect(0, slabY, size, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(0, slabY + 6, size, 2);

    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + 13;
      const wy = slabY + 24;
      const ww = cellW - 26;
      const wh = cellH - 48;

      // Outer window frame recess
      ctx.fillStyle = '#334155';
      ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

      // Glass pane gradient (dark reflective blue-slate)
      const grad = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.45, '#1e3a5f');
      grad.addColorStop(0.65, '#335c81');
      grad.addColorStop(1, '#0b1220');
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Subtle diagonal sky reflection stripe
      ctx.fillStyle = 'rgba(186, 230, 253, 0.18)';
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.15, wy);
      ctx.lineTo(wx + ww * 0.45, wy);
      ctx.lineTo(wx, wy + wh * 0.72);
      ctx.lineTo(wx, wy + wh * 0.38);
      ctx.closePath();
      ctx.fill();

      // Mullion crossbars
      ctx.fillStyle = '#475569';
      ctx.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);
      ctx.fillRect(wx, wy + wh * 0.56, ww, 2.5);

      // Concrete sill ledge
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(wx - 4, wy + wh + 2, ww + 8, 5);

      // Deterministic lit windows for Night mode (~62% warm lit)
      const seed = (r * 7 + c * 13 + wallHex.charCodeAt(1)) % 11;
      if (seed < 7) {
        eCtx.fillStyle = seed % 2 === 0 ? '#fde68a' : '#fdba74';
        eCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        // Darken mullions on emissive map too
        eCtx.fillStyle = '#111827';
        eCtx.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);
        eCtx.fillRect(wx, wy + wh * 0.56, ww, 2.5);
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = 4;

  const result = { map, emissiveMap };
  _windowTextureCache.set(wallHex, result);
  return result;
}

// Re-project crisp world-space UVs onto vertical wall faces and separate wall/roof material groups
function applyBuildingWindowGeometry(child, wallHex, roofHex, addWindows) {
  const srcGeo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
  srcGeo.computeBoundingBox();

  const posAttr = srcGeo.attributes.position;
  const vertCount = posAttr.count;
  const minY = srcGeo.boundingBox.min.y;

  const wallPos = [];
  const wallNorm = [];
  const wallUV = [];
  const roofPos = [];
  const roofNorm = [];
  const roofUV = [];

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();

  // Scale in GLB world units per texture repeat (4 bays x 2 floors)
  const tileW = 24;
  const tileH = 18;

  for (let i = 0; i < vertCount; i += 3) {
    a.fromBufferAttribute(posAttr, i);
    b.fromBufferAttribute(posAttr, i + 1);
    c.fromBufferAttribute(posAttr, i + 2);

    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac).normalize();

    const isVerticalWall = addWindows && Math.abs(n.y) < 0.55;

    if (isVerticalWall) {
      tangent.crossVectors(up, n);
      if (tangent.lengthSq() < 1e-6) tangent.set(1, 0, 0);
      else tangent.normalize();

      for (const v of [a, b, c]) {
        wallPos.push(v.x, v.y, v.z);
        wallNorm.push(n.x, n.y, n.z);
        wallUV.push(v.dot(tangent) / tileW, (v.y - minY) / tileH);
      }
    } else {
      for (const v of [a, b, c]) {
        roofPos.push(v.x, v.y, v.z);
        roofNorm.push(n.x, n.y, n.z);
        roofUV.push(v.x / 20, v.z / 20);
      }
    }
  }

  const outGeo = new THREE.BufferGeometry();
  const allPos = new Float32Array(wallPos.concat(roofPos));
  const allNorm = new Float32Array(wallNorm.concat(roofNorm));
  const allUV = new Float32Array(wallUV.concat(roofUV));

  outGeo.setAttribute('position', new THREE.BufferAttribute(allPos, 3));
  outGeo.setAttribute('normal', new THREE.BufferAttribute(allNorm, 3));
  outGeo.setAttribute('uv', new THREE.BufferAttribute(allUV, 2));

  const wallCount = wallPos.length / 3;
  const roofCount = roofPos.length / 3;
  outGeo.clearGroups();
  if (wallCount > 0) outGeo.addGroup(0, wallCount, 0);
  if (roofCount > 0) outGeo.addGroup(wallCount, roofCount, 1);

  child.geometry = outGeo;

  const tex = addWindows ? getBuildingWindowTextures(wallHex) : null;
  const wallMat = new THREE.MeshStandardMaterial({
    color: addWindows ? '#ffffff' : wallHex,
    map: tex ? tex.map : null,
    emissive: addWindows ? new THREE.Color('#fde68a') : new THREE.Color('#000000'),
    emissiveMap: tex ? tex.emissiveMap : null,
    emissiveIntensity: addWindows && isNightMode ? 1.15 : 0.0,
    roughness: addWindows ? 0.45 : 0.72,
    metalness: addWindows ? 0.2 : 0.05,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: roofHex,
    roughness: 0.58,
    metalness: 0.14,
  });

  if (addWindows) windowMaterials.push(wallMat);
  child.material = [wallMat, roofMat];
}

// Helper: sample Terrain mesh Y range across a rectangular footprint so pads sit flush without floating
function sampleTerrainFootprint(terrainMesh, cx, cz, widthX, depthZ) {
  if (!terrainMesh) return { minY: 28, maxY: 34 };
  const raycaster = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  let minY = Infinity;
  let maxY = -Infinity;

  const steps = [-0.5, 0, 0.5];
  for (const fx of steps) {
    for (const fz of steps) {
      raycaster.set(new THREE.Vector3(cx + fx * widthX, 500, cz + fz * depthZ), down);
      const hits = raycaster.intersectObject(terrainMesh, false);
      if (hits.length > 0) {
        const y = hits[0].point.y;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!isFinite(minY) || !isFinite(maxY)) return { minY: 28, maxY: 34 };
  return { minY, maxY };
}

function sampleTerrainY(terrainMesh, x, z, fallbackY = 38) {
  if (!terrainMesh) return fallbackY;
  const raycaster = new THREE.Raycaster(new THREE.Vector3(x, 500, z), new THREE.Vector3(0, -1, 0));
  const hits = raycaster.intersectObject(terrainMesh, false);
  return hits.length > 0 ? hits[0].point.y : fallbackY;
}

// Procedural IIIT Kottayam Main Entrance Gate Texture
function createGateSignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Deep slate architectural signboard background
  const grad = ctx.createLinearGradient(0, 0, 1024, 256);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#0e2a47');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Cyan accent border
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 996, 228);

  // Main title
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 92px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('IIIT KOTTAYAM', 512, 112);

  // Subtitle
  ctx.fillStyle = '#67e8f9';
  ctx.font = '600 32px system-ui, -apple-system, sans-serif';
  ctx.fillText('INDIAN INSTITUTE OF INFORMATION TECHNOLOGY • VALAVOOR', 512, 186);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

// Procedural Main Entrance Gate placed on Road-15
function createMainEntranceGate(roadMeshes, terrainMesh) {
  const targetX = 642.8;
  const targetZ = 88.2;
  const y = sampleTerrainY(terrainMesh, targetX, targetZ, 48.0);
  const center = new THREE.Vector3(targetX, y, targetZ);

  // Align gate perpendicular to Road-15 heading near targetZ
  let rotY = 0;
  const road15 = roadMeshes.find((r) => (r.name || '').toLowerCase() === 'road-15');
  if (road15 && road15.geometry && road15.geometry.attributes.position) {
    const pos = road15.geometry.attributes.position;
    const bandA = [];
    const bandB = [];
    const wp = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      wp.fromBufferAttribute(pos, i).applyMatrix4(road15.matrixWorld);
      if (Math.hypot(wp.x - targetX, wp.z - targetZ) < 12) bandA.push(wp.clone());
      else if (Math.hypot(wp.x - targetX, wp.z - targetZ) < 35) bandB.push(wp.clone());
    }

    if (bandA.length > 0 && bandB.length > 0) {
      const avgA = bandA.reduce((acc, v) => acc.add(v), new THREE.Vector3()).divideScalar(bandA.length);
      const avgB = bandB.reduce((acc, v) => acc.add(v), new THREE.Vector3()).divideScalar(bandB.length);
      const dir = new THREE.Vector3().subVectors(avgB, avgA);
      rotY = Math.atan2(dir.x, dir.z);
    }
  }

  const gateGroup = new THREE.Group();
  gateGroup.name = 'Main_Entrance_Gate';
  gateGroup.position.copy(center);
  gateGroup.rotation.y = rotY;

  const pillarSpan = 26;
  const pillarH = 14.5;

  const stoneMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.65, metalness: 0.08 });
  const darkBaseMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.35 });
  const accentMat = new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.45, metalness: 0.25 });
  const lampGlowMat = new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#facc15', emissiveIntensity: 1.8 });

  // Left & Right Pillars
  [-pillarSpan / 2, pillarSpan / 2].forEach((px) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.5, 5.6), darkBaseMat);
    base.position.set(px, 0.2, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    gateGroup.add(base);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(4.2, pillarH, 4.2), stoneMat);
    shaft.position.set(px, pillarH / 2 + 0.5, 0);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    gateGroup.add(shaft);

    const band = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.3, 4.5), accentMat);
    band.position.set(px, pillarH - 2.2, 0);
    gateGroup.add(band);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.0, 5.2), darkBaseMat);
    cap.position.set(px, pillarH + 0.9, 0);
    cap.castShadow = true;
    gateGroup.add(cap);

    const bollard = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 12), lampGlowMat);
    bollard.position.set(px, pillarH + 2.0, 0);
    gateGroup.add(bollard);
  });

  // Compact Security Guard Kiosk beside right pillar
  const kiosk = new THREE.Mesh(new THREE.BoxGeometry(5.2, 6.2, 5.2), stoneMat);
  kiosk.position.set(pillarSpan / 2 + 4.8, 2.2, 0);
  kiosk.castShadow = true;
  kiosk.receiveShadow = true;
  gateGroup.add(kiosk);
  const kioskRoof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.9, 6.4), accentMat);
  kioskRoof.position.set(pillarSpan / 2 + 4.8, 5.7, 0);
  kioskRoof.castShadow = true;
  gateGroup.add(kioskRoof);

  // Overhead Canopy / Arch Beam
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(pillarSpan + 10, 2.2, 6.8), darkBaseMat);
  archBeam.position.set(0, pillarH - 0.1, 0);
  archBeam.castShadow = true;
  archBeam.receiveShadow = true;
  gateGroup.add(archBeam);

  const canopyTop = new THREE.Mesh(new THREE.BoxGeometry(pillarSpan + 12, 0.7, 8.2), accentMat);
  canopyTop.position.set(0, pillarH + 1.35, 0);
  canopyTop.castShadow = true;
  gateGroup.add(canopyTop);

  // Double-sided "IIIT KOTTAYAM" Signboard
  const signTex = createGateSignTexture();
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: new THREE.Color('#22d3ee'),
    emissiveMap: signTex,
    emissiveIntensity: isNightMode ? 0.9 : 0.2,
    roughness: 0.35,
    metalness: 0.25,
  });
  gateSignMaterials.push(signMat);

  const signW = pillarSpan - 2.5;
  const signH = 5.4;
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(signW + 0.8, signH + 0.8, 1.4), darkBaseMat);
  signFrame.position.set(0, pillarH - 2.6, 0);
  signFrame.castShadow = true;
  gateGroup.add(signFrame);

  const signFront = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), signMat);
  signFront.position.set(0, pillarH - 2.6, 0.74);
  gateGroup.add(signFront);

  const signBack = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), signMat);
  signBack.position.set(0, pillarH - 2.6, -0.74);
  signBack.rotation.y = Math.PI;
  gateGroup.add(signBack);

  campusGroup.add(gateGroup);

  return {
    name: 'Main Entrance',
    pos: new THREE.Vector3(center.x, center.y + 1.0, center.z),
    topPos: new THREE.Vector3(center.x, center.y + pillarH + 5.5, center.z),
    exclusion: { cx: center.x, cz: center.z, hw: 20, hd: 12 }
  };
}

// Procedural Football Ground Turf Texture
function createFootballTurfTexture() {
  const w = 1024;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Alternating mowed grass stripes
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#16a34a';
    ctx.fillRect((i * w) / stripes, 0, w / stripes + 1, h);
  }

  const m = 42;
  const pw = w - m * 2;
  const ph = h - m * 2;

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.lineWidth = 6;

  // Outer pitch boundary
  ctx.strokeRect(m, m, pw, ph);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(w / 2, m);
  ctx.lineTo(w / 2, h - m);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 7, 0, Math.PI * 2);
  ctx.fill();

  // Left & Right penalty boxes, 6-yard boxes, penalty spots & arcs
  const penW = 140;
  const penH = 310;
  const sixW = 48;
  const sixH = 148;
  const penTop = (h - penH) / 2;
  const sixTop = (h - sixH) / 2;

  ctx.strokeRect(m, penTop, penW, penH);
  ctx.strokeRect(m, sixTop, sixW, sixH);
  ctx.strokeRect(w - m - penW, penTop, penW, penH);
  ctx.strokeRect(w - m - sixW, sixTop, sixW, sixH);

  ctx.beginPath();
  ctx.arc(m + 96, h / 2, 6, 0, Math.PI * 2);
  ctx.arc(w - m - 96, h / 2, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(m + 96, h / 2, 68, -0.68, 0.68);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w - m - 96, h / 2, 68, Math.PI - 0.68, Math.PI + 0.68);
  ctx.stroke();

  // Corner arcs
  const cr = 18;
  ctx.beginPath(); ctx.arc(m, m, cr, 0, Math.PI / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(w - m, m, cr, Math.PI / 2, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(w - m, h - m, cr, Math.PI, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(m, h - m, cr, Math.PI * 1.5, Math.PI * 2); ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

// Procedural Football Ground with concrete retaining plinth, lines, goal posts & corner flags
function createFootballGround(terrainMesh, cx, cz) {
  const lengthX = 86;
  const widthZ = 52;
  const { minY, maxY } = sampleTerrainFootprint(terrainMesh, cx, cz, lengthX, widthZ);
  const surfaceY = maxY + 0.5;
  const plinthH = Math.max(4, surfaceY - minY + 5);

  const group = new THREE.Group();
  group.name = 'Football_Ground_Relocated';

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(lengthX + 3, plinthH, widthZ + 3),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9, metalness: 0.05 })
  );
  plinth.position.set(cx, surfaceY - plinthH / 2 - 0.08, cz);
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  group.add(plinth);

  const turfTex = createFootballTurfTexture();
  const pitch = new THREE.Mesh(
    new THREE.PlaneGeometry(lengthX, widthZ),
    new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.85, metalness: 0.02 })
  );
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.set(cx, surfaceY, cz);
  pitch.receiveShadow = true;
  group.add(pitch);

  // Goal posts + subtle netting on both West & East ends
  const postMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35, metalness: 0.4 });
  const netMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.32, side: THREE.DoubleSide });
  const goalW = 10.5;
  const goalH = 3.8;
  const goalD = 2.6;
  const endOffset = lengthX / 2 - 3.6;

  [-1, 1].forEach((dir) => {
    const gx = cx + dir * endOffset;
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, goalH, 8), postMat);
    p1.position.set(gx, surfaceY + goalH / 2, cz - goalW / 2);
    const p2 = p1.clone();
    p2.position.set(gx, surfaceY + goalH / 2, cz + goalW / 2);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, goalW + 0.36, 8), postMat);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(gx, surfaceY + goalH, cz);
    group.add(p1, p2, bar);

    const netBack = new THREE.Mesh(new THREE.PlaneGeometry(goalW, goalH), netMat);
    netBack.rotation.y = Math.PI / 2;
    netBack.position.set(gx + dir * goalD, surfaceY + goalH / 2, cz);
    const netTop = new THREE.Mesh(new THREE.PlaneGeometry(goalD, goalW), netMat);
    netTop.rotation.x = -Math.PI / 2;
    netTop.position.set(gx + (dir * goalD) / 2, surfaceY + goalH, cz);
    group.add(netBack, netTop);
  });

  // Corner flags
  const flagPoleMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 });
  const flagMat = new THREE.MeshStandardMaterial({ color: '#ef4444', side: THREE.DoubleSide });
  [-1, 1].forEach((sx) => {
    [-1, 1].forEach((sz) => {
      const fx = cx + sx * (lengthX / 2 - 3.6);
      const fz = cz + sz * (widthZ / 2 - 3.4);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 6), flagPoleMat);
      pole.position.set(fx, surfaceY + 1.1, fz);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), flagMat);
      flag.position.set(fx + 0.55, surfaceY + 1.9, fz);
      group.add(pole, flag);
    });
  });

  campusGroup.add(group);

  return {
    name: 'Football Ground',
    pos: new THREE.Vector3(cx, surfaceY + 0.5, cz),
    topPos: new THREE.Vector3(cx, surfaceY + 6.5, cz),
    exclusion: { cx, cz, hw: lengthX / 2 + 8, hd: widthZ / 2 + 8 }
  };
}

// Procedural Basketball Court Texture (terracotta outer apron + deep blue court + crisp white markings)
function createBasketballCourtTexture() {
  const w = 1024;
  const h = 600;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Terracotta outer apron
  ctx.fillStyle = '#c2410c';
  ctx.fillRect(0, 0, w, h);

  const m = 48;
  const cw = w - m * 2;
  const ch = h - m * 2;

  // Royal blue inner court
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(m, m, cw, ch);

  // Terracotta paint keys
  const keyW = 175;
  const keyH = 165;
  ctx.fillStyle = '#ea580c';
  ctx.fillRect(m, (h - keyH) / 2, keyW, keyH);
  ctx.fillRect(w - m - keyW, (h - keyH) / 2, keyW, keyH);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.lineWidth = 7;

  // Boundary & mid-court line
  ctx.strokeRect(m, m, cw, ch);
  ctx.beginPath();
  ctx.moveTo(w / 2, m);
  ctx.lineTo(w / 2, h - m);
  ctx.stroke();

  // Center circle
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 62, 0, Math.PI * 2);
  ctx.stroke();

  // Keys + free throw circles
  ctx.strokeRect(m, (h - keyH) / 2, keyW, keyH);
  ctx.strokeRect(w - m - keyW, (h - keyH) / 2, keyW, keyH);

  ctx.beginPath();
  ctx.arc(m + keyW, h / 2, keyH / 2, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w - m - keyW, h / 2, keyH / 2, Math.PI / 2, Math.PI * 1.5);
  ctx.stroke();

  // 3-point arcs
  ctx.beginPath();
  ctx.arc(m + 42, h / 2, 205, -1.16, 1.16);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w - m - 42, h / 2, 205, Math.PI - 1.16, Math.PI + 1.16);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

// Procedural Basketball Court with retaining plinth, markings & two hoops
function createBasketballCourt(terrainMesh, cx, cz) {
  const lengthX = 34;
  const widthZ = 20;
  const { minY, maxY } = sampleTerrainFootprint(terrainMesh, cx, cz, lengthX, widthZ);
  const surfaceY = maxY + 3.5; // Raised from 0.5 → 3.5 so no slope pokes through
  const plinthH = Math.max(8, surfaceY - minY + 8); // Deeper plinth so it never floats

  const group = new THREE.Group();
  group.name = 'Basketball_Court_Relocated';

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(lengthX + 2.4, plinthH, widthZ + 2.4),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9, metalness: 0.05 })
  );
  plinth.position.set(cx, surfaceY - plinthH / 2 - 0.08, cz);
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  group.add(plinth);

  const courtTex = createBasketballCourtTexture();
  const court = new THREE.Mesh(
    new THREE.PlaneGeometry(lengthX, widthZ),
    new THREE.MeshStandardMaterial({ map: courtTex, roughness: 0.72, metalness: 0.05 })
  );
  court.rotation.x = -Math.PI / 2;
  court.position.set(cx, surfaceY, cz);
  court.receiveShadow = true;
  group.add(court);

  // Two Basketball Hoops
  const poleMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7, roughness: 0.35 });
  const boardMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#f97316', metalness: 0.5, roughness: 0.4 });

  [-1, 1].forEach((dir) => {
    const px = cx + dir * (lengthX / 2 - 0.8);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 5.2, 8), poleMat);
    pole.position.set(px, surfaceY + 2.6, cz);
    pole.castShadow = true;

    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 0.22), poleMat);
    arm.position.set(px - dir * 1.1, surfaceY + 4.8, cz);

    const board = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.1, 3.2), boardMat);
    board.position.set(px - dir * 2.1, surfaceY + 5.0, cz);
    board.castShadow = true;

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.07, 8, 16), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(px - dir * 2.65, surfaceY + 4.45, cz);

    group.add(pole, arm, board, rim);
  });

  campusGroup.add(group);

  return {
    name: 'Basketball Court',
    pos: new THREE.Vector3(cx, surfaceY + 0.5, cz),
    topPos: new THREE.Vector3(cx, surfaceY + 7.5, cz),
    exclusion: { cx, cz, hw: lengthX / 2 + 7, hd: widthZ / 2 + 7 }
  };
}

function mountCampusGLB(gltfScene, fileName) {
  while (campusGroup.children.length) campusGroup.remove(campusGroup.children[0]);
  while (decorGroup.children.length) decorGroup.remove(decorGroup.children[0]);
  while (routeGroup.children.length) routeGroup.remove(routeGroup.children[0]);
  pinContainer.innerHTML = '';
  buildingsList = [];
  windowMaterials = [];
  gateSignMaterials = [];
  graphNodes.clear();
  routeCurve = null;
  routePulseMesh = null;
  setWalkRoutePoints(null);

  // Keep decorations OFF by default on load (toggleable via #btn-decor)
  decorGroup.visible = false;
  const decorBtn = document.getElementById('btn-decor');
  if (decorBtn) {
    decorBtn.textContent = 'Decor: OFF';
    decorBtn.className = 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/10 text-slate-300 border border-white/15 transition';
  }

  gltfScene.updateMatrixWorld(true);
  campusGroup.add(gltfScene);

  // Exclusion footprints for relocated Football Ground & Basketball Court behind Admin Block
  const footballCenter = { x: 320, z: 298 };
  const basketballCenter = { x: 398, z: 304 };
  const exclusionZones = [
    { cx: footballCenter.x, cz: footballCenter.z, hw: 51, hd: 34 },
    { cx: basketballCenter.x, cz: basketballCenter.z, hw: 24, hd: 17 },
  ];
  const isInsideExclusion = (x, z) =>
    exclusionZones.some((zBox) => Math.abs(x - zBox.cx) <= zBox.hw && Math.abs(z - zBox.cz) <= zBox.hd);

  let terrainMesh = null;
  const roadMeshes = [];
  const oatPlaceholders = [];

  gltfScene.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = true;
    child.receiveShadow = true;

    const name = child.name || '';
    const parentName = child.parent ? child.parent.name : '';
    const lower = name.toLowerCase();

    // Hide any pre-baked GLB trees sitting inside the new Football Ground / Basketball Court footprint
    if (name.startsWith('Palm_') || name.startsWith('Tree_')) {
      const wp = new THREE.Vector3();
      child.getWorldPosition(wp);
      if (isInsideExclusion(wp.x, wp.z)) {
        child.visible = false;
      }
      return;
    }

    // Relocate old Sports_Court_East / Sports_Ground_Main out of their original locations
    if (lower === 'sports_court_east' || lower === 'sports_ground_main') {
      child.visible = false;
      child.castShadow = false;
      child.receiveShadow = false;
      return;
    }

    // A. Terrain: keep 100% of exact Blender vertices, apply Western Ghats elevation colors
    if (name === 'Terrain' || lower.includes('terrain')) {
      terrainMesh = child;
      const geo = child.geometry;
      const pos = geo.attributes.position;
      geo.computeBoundingBox();
      const minY = geo.boundingBox.min.y;
      const maxY = geo.boundingBox.max.y;
      const colors = new Float32Array(pos.count * 3);
      const cLow = new THREE.Color('#2d5a3c');
      const cMid = new THREE.Color('#3f704d');
      const cHigh = new THREE.Color('#6b7f59');

      for (let i = 0; i < pos.count; i++) {
        const t = THREE.MathUtils.clamp((pos.getY(i) - minY) / (maxY - minY || 1), 0, 1);
        const c = t < 0.5
          ? cLow.clone().lerp(cMid, t * 2)
          : cMid.clone().lerp(cHigh, (t - 0.5) * 2);
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      child.material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.02,
      });
    }
    // B. Roads: style pedestrian paths vs service roads
    else if (name.startsWith('Road-') || parentName.toLowerCase().includes('road')) {
      roadMeshes.push(child);
      const isPed = parentName.toLowerCase().includes('pedestrian');
      child.material = new THREE.MeshStandardMaterial({
        color: isPed ? '#cbd5e1' : '#334155',
        roughness: 0.85,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
    }
    // C. Open Air Theatre / OAT: hide solid box geometry, keep pin & Dijkstra routing target
    else if (lower.includes('theatre') || /\boat\b/i.test(name)) {
      const box = new THREE.Box3().setFromObject(child);
      const center = box.getCenter(new THREE.Vector3());
      child.visible = false;
      child.castShadow = false;
      child.receiveShadow = false;
      oatPlaceholders.push({
        name,
        x: center.x,
        z: center.z,
        fallbackY: box.min.y + 1.0
      });
    }
    // D. Buildings: Kerala architectural colors + crisp procedural windows + rooftop solar panels (in decorGroup)
    else if (
      parentName.toLowerCase().includes('building') ||
      name.includes('Block') ||
      name.includes('Hostel') ||
      name.includes('Dining') ||
      name.includes('Bungalow') ||
      name.includes('Substation') ||
      name.startsWith('element.')
    ) {
      const box = new THREE.Box3().setFromObject(child);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());

      let wallHex = '#f8fafc';
      let roofHex = '#9a3412';
      if (lower.includes('academic')) { wallHex = '#e2e8f0'; roofHex = '#1e3a8a'; }
      else if (lower.includes('hostel')) { wallHex = '#fef3c7'; roofHex = '#b45309'; }
      else if (lower.includes('admin')) { wallHex = '#f1f5f9'; roofHex = '#0f766e'; }
      else if (lower.includes('dining')) { wallHex = '#ffedd5'; roofHex = '#c2410c'; }
      else if (lower.includes('bungalow')) { wallHex = '#fefce8'; roofHex = '#9a3412'; }

      const shouldAddWindows =
        lower.includes('academic') ||
        lower.includes('admin') ||
        lower.includes('hostel') ||
        lower.includes('dining') ||
        lower.includes('bungalow');

      if (shouldAddWindows) {
        applyBuildingWindowGeometry(child, wallHex, roofHex, true);
      } else {
        applyBuildingWindowGeometry(child, wallHex, roofHex, false);
      }

      // Solid orange roof cap for hollow buildings missing a top face in the GLB
      if (lower.includes('hostel_rec_court_2')) {
        const orangeRoofCap = new THREE.Mesh(
          new THREE.BoxGeometry(size.x, 0.5, size.z),
          new THREE.MeshStandardMaterial({
            color: '#ea580c',
            roughness: 0.55,
            metalness: 0.15,
          })
        );
        orangeRoofCap.position.set(center.x, box.max.y, center.z);
        orangeRoofCap.castShadow = true;
        orangeRoofCap.receiveShadow = true;
        campusGroup.add(orangeRoofCap);
      }

      // Rooftop solar panels on large buildings (added to decorGroup, toggled via Decor button)
      if (size.x > 12 && size.z > 12 && !name.startsWith('element.')) {
        const solar = new THREE.Mesh(
          new THREE.BoxGeometry(size.x * 0.42, 0.35, size.z * 0.42),
          new THREE.MeshStandardMaterial({ color: '#1e3a8a', metalness: 0.8, roughness: 0.2 })
        );
        solar.position.set(center.x, box.max.y + 0.25, center.z);
        decorGroup.add(solar);
      }

      if (!name.startsWith('element.')) {
        buildingsList.push({
          name,
          pos: new THREE.Vector3(center.x, box.min.y + 0.5, center.z),
          topPos: new THREE.Vector3(center.x, box.max.y + 4, center.z),
        });
      }
    }
  });

  // Register Open Area Theatre pin flushed to actual terrain height
  oatPlaceholders.forEach((oat) => {
    const ty = sampleTerrainY(terrainMesh, oat.x, oat.z, oat.fallbackY);
    buildingsList.push({
      name: oat.name,
      pos: new THREE.Vector3(oat.x, ty + 0.5, oat.z),
      topPos: new THREE.Vector3(oat.x, ty + 8, oat.z),
    });
  });

  // E. Procedural Main Entrance Gate, Relocated Football Ground & Basketball Court
  const gateEntry = createMainEntranceGate(roadMeshes, terrainMesh);
  const footballEntry = createFootballGround(terrainMesh, footballCenter.x, footballCenter.z);
  const basketballEntry = createBasketballCourt(terrainMesh, basketballCenter.x, basketballCenter.z);

  exclusionZones.push(gateEntry.exclusion);
  buildingsList.push(
    { name: gateEntry.name, pos: gateEntry.pos, topPos: gateEntry.topPos },
    { name: footballEntry.name, pos: footballEntry.pos, topPos: footballEntry.topPos },
    { name: basketballEntry.name, pos: basketballEntry.pos, topPos: basketballEntry.topPos }
  );

  // F. Raycast Street Lamps & Tropical Trees into decorGroup (skip sports grounds & gate)
  if (terrainMesh) {
    const raycaster = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7 });
    const bulbMat = new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#facc15', emissiveIntensity: 2.2 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.75 });

    const lampSpots = [];
    roadMeshes.forEach((road) => {
      const pos = road.geometry.attributes.position;
      if (!pos) return;
      for (let i = 0; i < pos.count; i += 4) {
        const wp = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(road.matrixWorld);
        if (isInsideExclusion(wp.x + 2, wp.z + 2)) continue;
        if (lampSpots.some((p) => p.distanceTo(wp) < 28)) continue;
        lampSpots.push(wp);

        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 5, 6), poleMat);
        pole.position.set(wp.x + 2, wp.y + 2.5, wp.z + 2);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), bulbMat);
        bulb.position.set(wp.x + 2, wp.y + 5.1, wp.z + 2);
        decorGroup.add(pole, bulb);
      }
    });

    const bBox = new THREE.Box3();
    buildingsList.forEach((b) => bBox.expandByPoint(b.pos));
    const cCenter = buildingsList.length ? bBox.getCenter(new THREE.Vector3()) : new THREE.Vector3(160, 40, 20);

    for (let i = 0; i < 240; i++) {
      const angle = (i * 137.5 * Math.PI) / 180;
      const radius = 22 + ((i * 23) % 310);
      const x = cCenter.x + Math.cos(angle) * radius;
      const z = cCenter.z + Math.sin(angle) * radius;

      if (isInsideExclusion(x, z)) continue;
      if (buildingsList.some((b) => Math.hypot(b.pos.x - x, b.pos.z - z) < 18)) continue;

      raycaster.set(new THREE.Vector3(x, 400, z), down);
      const hits = raycaster.intersectObject(terrainMesh, false);
      if (hits.length > 0) {
        const y = hits[0].point.y;
        const s = 0.9 + (i % 5) * 0.25;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * s, 0.5 * s, 6 * s, 6), trunkMat);
        trunk.position.set(x, y + 3 * s, z);
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.8 * s, 1), leafMat);
        crown.position.set(x, y + 6.8 * s, z);
        decorGroup.add(trunk, crown);
      }
    }
  }

  // G. Build Dijkstra Graph from REAL Road-1..21 Vertices
  const getRoadNode = (v) => {
    const key = `r_${Math.round(v.x)}_${Math.round(v.z)}`;
    if (!graphNodes.has(key)) {
      graphNodes.set(key, { id: key, pos: v.clone(), neighbors: new Map() });
    }
    return key;
  };
  const link = (a, b, mult = 1.0) => {
    if (a === b) return;
    const na = graphNodes.get(a), nb = graphNodes.get(b);
    if (!na || !nb) return;
    const dist = na.pos.distanceTo(nb.pos) * mult;
    na.neighbors.set(b, dist);
    nb.neighbors.set(a, dist);
  };

  roadMeshes.forEach((road) => {
    const pos = road.geometry.attributes.position;
    const idx = road.geometry.index;
    if (!pos) return;
    const toW = (i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(road.matrixWorld);
    if (idx) {
      for (let i = 0; i < idx.count; i += 3) {
        const a = getRoadNode(toW(idx.getX(i)));
        const b = getRoadNode(toW(idx.getX(i + 1)));
        const c = getRoadNode(toW(idx.getX(i + 2)));
        link(a, b); link(b, c); link(c, a);
      }
    }
  });

  const rNodes = Array.from(graphNodes.values());
  for (let i = 0; i < rNodes.length; i++) {
    for (let j = i + 1; j < rNodes.length; j++) {
      if (rNodes[i].pos.distanceTo(rNodes[j].pos) < 12.0) {
        link(rNodes[i].id, rNodes[j].id, 1.05);
      }
    }
  }

  buildingsList.sort((a, b) => a.name.localeCompare(b.name));
  buildingsList.forEach((b) => {
    const bId = `b_${b.name}`;
    graphNodes.set(bId, { id: bId, pos: b.pos.clone(), neighbors: new Map() });
    rNodes
      .map((r) => ({ id: r.id, d: b.pos.distanceTo(r.pos) }))
      .sort((x, y) => x.d - y.d)
      .slice(0, 2)
      .forEach((nr) => link(bId, nr.id, 1.0));
  });

  // H. Update UI Controls & Pins + Deep-Link (?focus=)
  document.getElementById('status-badge').textContent = `${fileName.toUpperCase()} (${buildingsList.length} BLOCKS)`;
  populateUI();
  if (typeof closeBuildingInfo === 'function') closeBuildingInfo();

  const focusParam = new URLSearchParams(window.location.search).get('focus');
  const focusTarget = focusParam
    ? buildingsList.find((b) => b.name.toLowerCase().includes(focusParam.trim().toLowerCase()))
    : null;

  if (focusTarget) {
    flyToBuilding(focusTarget);
    showToast(`Focused on ${focusTarget.name}`);
  } else {
    focusAllBuildings();
    showToast(`Loaded ${fileName} with ${buildingsList.length} locations!`);
  }

  if (buildingsList.length >= 2) computeDijkstraRoute();
}