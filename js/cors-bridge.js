// Standalone Survey of India CORS / KML Georeferencing Bridge (Zero External Dependencies)
// Features:
// - Native DOMParser KML parsing (<Placemark>, <name>, <description>, <Point>, <LineString>, <Polygon>)
// - KML coordinate order: lon,lat,alt
// - Auto-loads ./data/campus-cors.kml on startup (silent console.info if missing)
// - Manual .kml upload via <input type="file" accept=".kml">
// - Exact WGS84 -> IIIT Kottayam local 3D Terrain mapping + downward raycast (+0.30 offset)
// - Glowing markers + floating sprite labels + LineString/Polygon overlays
// - Smart handling for pan-India CORS Sites KML (displays nearest 5 reference stations + edge compass beacon)
// - Click-to-focus camera + detail card (lat, lon, alt & parsed metadata)

(function () {
  // Calibrated WGS84 -> Local 3D Terrain bounds for IIIT Kottayam (Valavoor Campus)
  const CAMPUS_GEO = {
    minLat: 9.7520630,
    maxLat: 9.7588310,
    minLon: 76.6429750,
    maxLon: 76.6556990,
    minX: -719.7,
    maxX: 712.6,
    minZ: -383.2,
    maxZ: 389.9,
    yOffset: 0.30,
  };
  const CAMPUS_CENTER_LAT = (CAMPUS_GEO.minLat + CAMPUS_GEO.maxLat) * 0.5;
  const CAMPUS_CENTER_LON = (CAMPUS_GEO.minLon + CAMPUS_GEO.maxLon) * 0.5;

  const corsGroup = new THREE.Group();
  corsGroup.name = 'CORS_KML_Overlay';
  let corsVisible = true;
  let loadedPoints = [];
  let loadedLines = [];
  let loadedPolygons = [];
  let inBoundsPoints = [];
  let nearestStations = [];
  let clickableMarkers = [];
  let currentSourceName = '';
  let terrainMeshesCache = null;

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDown = { x: 0, y: 0 };

  function ensureGroupAttached() {
    if (typeof scene !== 'undefined' && corsGroup.parent !== scene) {
      scene.add(corsGroup);
    }
  }

  // =========================================================================
  // WGS84 (lat, lon) -> LOCAL 3D (x, z) + TERRAIN RAYCAST
  // =========================================================================
  function isWithinCampusBounds(lat, lon) {
    return (
      lat >= CAMPUS_GEO.minLat && lat <= CAMPUS_GEO.maxLat &&
      lon >= CAMPUS_GEO.minLon && lon <= CAMPUS_GEO.maxLon
    );
  }

  function latLonToLocalXZ(lat, lon) {
    const u = (lon - CAMPUS_GEO.minLon) / (CAMPUS_GEO.maxLon - CAMPUS_GEO.minLon);
    const v = (lat - CAMPUS_GEO.minLat) / (CAMPUS_GEO.maxLat - CAMPUS_GEO.minLat);
    // North (+lat) -> -Z, South (-lat) -> +Z in Three.js right-handed space
    const x = CAMPUS_GEO.minX + u * (CAMPUS_GEO.maxX - CAMPUS_GEO.minX);
    const z = CAMPUS_GEO.maxZ - v * (CAMPUS_GEO.maxZ - CAMPUS_GEO.minZ);
    return { x, z };
  }

  function distanceKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const toRad = Math.PI / 180;
    const dLat = (lat2 - lat1) * toRad;
    const dLon = (lon2 - lon1) * toRad;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function bearingDeg(lat1, lon1, lat2, lon2) {
    const toRad = Math.PI / 180;
    const y = Math.sin((lon2 - lon1) * toRad) * Math.cos(lat2 * toRad);
    const x =
      Math.cos(lat1 * toRad) * Math.sin(lat2 * toRad) -
      Math.sin(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.cos((lon2 - lon1) * toRad);
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  }

  function compassDir(deg) {
    const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    return dirs[Math.round(deg / 22.5) % 16];
  }

  function getTerrainMeshes() {
    if (terrainMeshesCache && terrainMeshesCache.length) return terrainMeshesCache;
    const terrain = [];
    const fallback = [];
    if (typeof campusGroup !== 'undefined') {
      campusGroup.traverse((obj) => {
        if (!obj.isMesh) return;
        fallback.push(obj);
        if (/terrain|ground|land|hill/i.test(obj.name || '')) terrain.push(obj);
      });
    }
    terrainMeshesCache = terrain.length ? terrain : fallback;
    return terrainMeshesCache;
  }

  function sampleTerrainY(x, z) {
    const meshes = getTerrainMeshes();
    if (!meshes.length) return 35.0 + CAMPUS_GEO.yOffset;
    raycaster.set(new THREE.Vector3(x, 600, z), new THREE.Vector3(0, -1, 0));
    raycaster.near = 0.5;
    raycaster.far = 1200;
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length) return hits[0].point.y + CAMPUS_GEO.yOffset;
    return 35.0 + CAMPUS_GEO.yOffset;
  }

  // =========================================================================
  // KML PARSING (DOMParser — lon,lat,alt order)
  // =========================================================================
  function parseCoordString(str) {
    if (!str) return [];
    const out = [];
    const tokens = String(str).trim().split(/\s+/);
    for (let i = 0; i < tokens.length; i++) {
      const parts = tokens[i].split(',');
      if (parts.length < 2) continue;
      const lon = parseFloat(parts[0]);
      const lat = parseFloat(parts[1]);
      const alt = parts.length >= 3 && parts[2] !== '' ? parseFloat(parts[2]) : null;
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        out.push({ lat, lon, alt: Number.isFinite(alt) ? alt : null });
      }
    }
    return out;
  }

  function extractDescriptionMeta(rawDesc) {
    if (!rawDesc) return { text: '', height: null, rtcm: '', receiver: '', antenna: '', siteName: '' };
    const clean = String(rawDesc);
    const grab = (label) => {
      const re = new RegExp(label + '\\s*<\\/td>\\s*<td[^>]*>([^<]+)', 'i');
      const m = clean.match(re);
      return m ? m[1].trim() : '';
    };
    const heightRaw = grab('Height\\s*\\[m\\]');
    const heightNum = heightRaw ? parseFloat(heightRaw.replace(/,/g, '')) : null;
    const stripped = clean.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return {
      text: stripped.slice(0, 220),
      height: Number.isFinite(heightNum) ? heightNum : null,
      rtcm: grab('RTCM ID'),
      receiver: grab('Receiver type'),
      antenna: grab('Antenna type'),
      siteName: grab('Site name'),
    };
  }

  function parseKML(kmlText) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(kmlText, 'text/xml');
    const parseErr = doc.getElementsByTagName('parsererror');
    if (parseErr && parseErr.length) {
      throw new Error('Invalid KML/XML file.');
    }

    const points = [];
    const lines = [];
    const polygons = [];
    const placemarks = doc.getElementsByTagName('Placemark');

    for (let i = 0; i < placemarks.length; i++) {
      const pm = placemarks[i];
      const nameEl = pm.getElementsByTagName('name')[0];
      const descEl = pm.getElementsByTagName('description')[0];
      const snipEl = pm.getElementsByTagName('Snippet')[0];
      const name = nameEl ? nameEl.textContent.trim() : `Site ${i + 1}`;
      const rawDesc = descEl ? descEl.textContent : '';
      const meta = extractDescriptionMeta(rawDesc);
      const site = (snipEl && snipEl.textContent.trim()) || meta.siteName || '';

      // <Point>
      const ptEls = pm.getElementsByTagName('Point');
      for (let p = 0; p < ptEls.length; p++) {
        const coordEl = ptEls[p].getElementsByTagName('coordinates')[0];
        if (!coordEl) continue;
        const coords = parseCoordString(coordEl.textContent);
        if (!coords.length) continue;
        const c = coords[0];
        points.push({
          name,
          site,
          lat: c.lat,
          lon: c.lon,
          alt: c.alt !== null ? c.alt : meta.height,
          meta,
          inBounds: isWithinCampusBounds(c.lat, c.lon),
          distKm: distanceKm(CAMPUS_CENTER_LAT, CAMPUS_CENTER_LON, c.lat, c.lon),
          bearing: bearingDeg(CAMPUS_CENTER_LAT, CAMPUS_CENTER_LON, c.lat, c.lon),
        });
      }

      // <LineString>
      const lnEls = pm.getElementsByTagName('LineString');
      for (let l = 0; l < lnEls.length; l++) {
        const coordEl = lnEls[l].getElementsByTagName('coordinates')[0];
        if (!coordEl) continue;
        const coords = parseCoordString(coordEl.textContent);
        if (coords.length >= 2) {
          lines.push({ name, meta, coords, inBounds: coords.some((c) => isWithinCampusBounds(c.lat, c.lon)) });
        }
      }

      // <Polygon>
      const plEls = pm.getElementsByTagName('Polygon');
      for (let g = 0; g < plEls.length; g++) {
        const coordEl = plEls[g].getElementsByTagName('coordinates')[0];
        if (!coordEl) continue;
        const coords = parseCoordString(coordEl.textContent);
        if (coords.length >= 3) {
          polygons.push({ name, meta, coords, inBounds: coords.some((c) => isWithinCampusBounds(c.lat, c.lon)) });
        }
      }
    }

    return { points, lines, polygons };
  }

  // =========================================================================
  // 3D RENDERING (Markers, Floating Sprite Labels, Lines, Polygons, Compass)
  // =========================================================================
  function createCorsLabelSprite(text, accentHex = '#22d3ee') {
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 72;
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    const w = Math.max(120, Math.min(340, ctx.measureText(text).width + 38));
    const px = (canvas.width - w) / 2;

    ctx.fillStyle = 'rgba(11, 18, 32, 0.92)';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    const r = 16;
    ctx.beginPath();
    ctx.moveTo(px + r, 10); ctx.lineTo(px + w - r, 10); ctx.quadraticCurveTo(px + w, 10, px + w, 10 + r);
    ctx.lineTo(px + w, 62 - r); ctx.quadraticCurveTo(px + w, 62, px + w - r, 62);
    ctx.lineTo(px + r, 62); ctx.quadraticCurveTo(px, 62, px, 62 - r);
    ctx.lineTo(px, 10 + r); ctx.quadraticCurveTo(px, 10, px + r, 10);
    ctx.closePath(); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, 37);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(22, 4.4, 1);
    sp.renderOrder = 25;
    return sp;
  }

  function clearCorsMeshes() {
    while (corsGroup.children.length) {
      const ch = corsGroup.children[0];
      corsGroup.remove(ch);
      if (ch.geometry) ch.geometry.dispose();
    }
    clickableMarkers = [];
  }

  function renderCorsGeometry() {
    ensureGroupAttached();
    clearCorsMeshes();
    terrainMeshesCache = null;

    const pinMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#059669',
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const lineMat = new THREE.LineBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.92 });
    const polyMat = new THREE.LineBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.85 });

    // 1. Render in-bounds <Point> placemarks flush on Terrain (+0.30 offset)
    inBoundsPoints = loadedPoints.filter((pt) => pt.inBounds);
    inBoundsPoints.forEach((pt) => {
      const { x, z } = latLonToLocalXZ(pt.lat, pt.lon);
      const y = sampleTerrainY(x, z);
      pt.worldPos = new THREE.Vector3(x, y, z);

      const markerGroup = new THREE.Group();
      markerGroup.position.set(x, y, z);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 7.5, 8), pinMat);
      stem.position.y = 3.75;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(2.1, 16, 16), pinMat);
      orb.position.y = 8.4;
      orb.userData = { corsPoint: pt };
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.4, 3.8, 24), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;

      const label = createCorsLabelSprite(pt.name, '#34d399');
      label.position.set(0, 14.0, 0);

      markerGroup.add(stem, orb, ring, label);
      corsGroup.add(markerGroup);
      clickableMarkers.push(orb);
    });

    // 2. Render in-bounds <LineString> elements
    loadedLines.filter((l) => l.inBounds).forEach((ln) => {
      const pts3 = ln.coords.map((c) => {
        const { x, z } = latLonToLocalXZ(c.lat, c.lon);
        return new THREE.Vector3(x, sampleTerrainY(x, z) + 0.15, z);
      });
      const geo = new THREE.BufferGeometry().setFromPoints(pts3);
      corsGroup.add(new THREE.Line(geo, lineMat));
    });

    // 3. Render in-bounds <Polygon> outlines
    loadedPolygons.filter((p) => p.inBounds).forEach((pl) => {
      const pts3 = pl.coords.map((c) => {
        const { x, z } = latLonToLocalXZ(c.lat, c.lon);
        return new THREE.Vector3(x, sampleTerrainY(x, z) + 0.2, z);
      });
      const geo = new THREE.BufferGeometry().setFromPoints(pts3);
      corsGroup.add(new THREE.LineLoop(geo, polyMat));
    });

    // 4. If pan-India CORS KML has NO in-bounds points, place a sleek compass beacon pointing toward the nearest CORS station!
    nearestStations = loadedPoints.slice().sort((a, b) => a.distKm - b.distKm).slice(0, 5);
    if (!inBoundsPoints.length && nearestStations.length) {
      const ns = nearestStations[0];
      const rad = (ns.bearing * Math.PI) / 180;
      // Place indicator along campus terrain rim in direction of nearest station
      const bx = THREE.MathUtils.clamp(Math.sin(rad) * 320, CAMPUS_GEO.minX + 40, CAMPUS_GEO.maxX - 40);
      const bz = THREE.MathUtils.clamp(-Math.cos(rad) * 240, CAMPUS_GEO.minZ + 40, CAMPUS_GEO.maxZ - 40);
      const by = sampleTerrainY(bx, bz);
      ns.worldPos = new THREE.Vector3(bx, by, bz);

      const beaconGroup = new THREE.Group();
      beaconGroup.position.set(bx, by, bz);
      const amberMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 1.6, roughness: 0.25 });
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 18, 8), amberMat);
      tower.position.y = 9;
      const dish = new THREE.Mesh(new THREE.OctahedronGeometry(3.4, 0), amberMat);
      dish.position.y = 20.5;
      dish.userData = { corsPoint: ns };
      const ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 6.4, 24), new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.2;
      const lbl = createCorsLabelSprite(`CORS ${ns.name} • ${ns.distKm.toFixed(1)} km ${compassDir(ns.bearing)}`, '#f59e0b');
      lbl.position.set(0, 29, 0);
      lbl.scale.set(34, 6.2, 1);

      beaconGroup.add(tower, dish, ring, lbl);
      corsGroup.add(beaconGroup);
      clickableMarkers.push(dish);
    }

    corsGroup.visible = corsVisible && !window.isIndoorMode;
  }

  // =========================================================================
  // UI SUMMARY PANEL, FOCUS CAMERA & CLICK DETAILS
  // =========================================================================
  function focusPoint(pt) {
    if (!pt) return;
    if (pt.worldPos && typeof camAnimTarget !== 'undefined') {
      camAnimTarget = pt.worldPos.clone();
      camAnimPos = pt.worldPos.clone().add(new THREE.Vector3(55, 58, 65));
    }
    showPointDetails(pt);
  }

  function showPointDetails(pt) {
    const det = document.getElementById('cors-detail');
    if (!det || !pt) return;
    const altText = pt.alt !== null && Number.isFinite(pt.alt) ? `${pt.alt.toFixed(2)} m` : 'N/A';
    const extras = [];
    if (pt.site) extras.push(`<div><span class="text-slate-400">Site:</span> ${pt.site}</div>`);
    if (pt.meta && pt.meta.rtcm) extras.push(`<div><span class="text-slate-400">RTCM ID:</span> ${pt.meta.rtcm}</div>`);
    if (pt.meta && pt.meta.receiver) extras.push(`<div><span class="text-slate-400">Receiver:</span> ${pt.meta.receiver}</div>`);
    if (pt.meta && pt.meta.antenna) extras.push(`<div><span class="text-slate-400">Antenna:</span> ${pt.meta.antenna}</div>`);
    if (!pt.inBounds) {
      extras.push(`<div class="text-amber-300 font-semibold">${pt.distKm.toFixed(2)} km ${compassDir(pt.bearing)} of campus</div>`);
    }
    det.innerHTML = `
      <div class="font-bold text-emerald-300 text-xs">${pt.name}${pt.inBounds ? '' : ' <span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200">REF</span>'}</div>
      <div class="mt-1 font-mono text-[10px] text-slate-200 space-y-0.5">
        <div>Lat: ${pt.lat.toFixed(7)}° N</div>
        <div>Lon: ${pt.lon.toFixed(7)}° E</div>
        <div>Alt: ${altText}</div>
        ${extras.join('')}
      </div>
    `;
    det.classList.remove('hidden');
  }

  function updateSummaryUI() {
    const stats = document.getElementById('cors-stats');
    const list = document.getElementById('cors-list');
    const srcEl = document.getElementById('cors-source-name');
    if (srcEl) srcEl.textContent = currentSourceName ? currentSourceName : 'No KML loaded';

    if (stats) {
      const pathCount = loadedLines.length + loadedPolygons.length;
      stats.innerHTML = `
        <div><div class="text-[9px] text-slate-400">POINTS</div><div class="text-xs font-bold text-emerald-300">${loadedPoints.length}</div></div>
        <div><div class="text-[9px] text-slate-400">PATHS/POLY</div><div class="text-xs font-bold text-cyan-300">${pathCount}</div></div>
        <div><div class="text-[9px] text-slate-400">ON CAMPUS</div><div class="text-xs font-bold text-amber-300">${inBoundsPoints.length}</div></div>
      `;
    }

    if (!list) return;
    const displayPts = inBoundsPoints.length ? inBoundsPoints : nearestStations;
    if (!displayPts.length) {
      list.innerHTML = '<div class="text-[11px] text-slate-400 py-1">Upload any .kml file to display survey markers.</div>';
      return;
    }

    const header = inBoundsPoints.length
      ? '<div class="text-[10px] uppercase tracking-wider text-emerald-300 font-bold mb-1">On-Campus Survey Points</div>'
      : '<div class="text-[10px] uppercase tracking-wider text-amber-300 font-bold mb-1">Nearest 5 CORS Reference Stations</div>';

    list.innerHTML = header + displayPts.map((pt, idx) => `
      <button type="button" data-cors-idx="${idx}" class="cors-item-btn w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-emerald-500/20 border border-white/10 transition flex items-center justify-between gap-2">
        <span class="truncate text-[11px] font-semibold text-slate-100">${pt.name}${pt.site ? ' • ' + pt.site : ''}</span>
        <span class="text-[10px] font-mono text-cyan-300 shrink-0">${pt.inBounds ? 'ON MAP' : pt.distKm.toFixed(1) + ' km'}</span>
      </button>
    `).join('');

    list.querySelectorAll('.cors-item-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pt = displayPts[Number(btn.dataset.corsIdx)];
        if (pt) focusPoint(pt);
      });
    });
  }

  function loadKMLText(kmlText, sourceName) {
    try {
      const parsed = parseKML(kmlText);
      loadedPoints = parsed.points;
      loadedLines = parsed.lines;
      loadedPolygons = parsed.polygons;
      currentSourceName = sourceName || 'Uploaded KML';
      renderCorsGeometry();
      updateSummaryUI();
      if (typeof showToast === 'function') {
        const msg = inBoundsPoints.length
          ? `CORS KML loaded: ${inBoundsPoints.length} campus point(s)`
          : `CORS KML loaded: ${loadedPoints.length} sites (nearest: ${nearestStations[0]?.name || 'N/A'})`;
        showToast(msg);
      }
    } catch (err) {
      console.warn('[CORS Bridge] Failed to parse KML:', err.message);
      if (typeof showToast === 'function') showToast('Invalid KML file.');
    }
  }

  function clearCorsData() {
    loadedPoints = [];
    loadedLines = [];
    loadedPolygons = [];
    inBoundsPoints = [];
    nearestStations = [];
    currentSourceName = '';
    clearCorsMeshes();
    document.getElementById('cors-detail')?.classList.add('hidden');
    updateSummaryUI();
  }

  function autoLoadDefaultKML() {
    fetch('./data/campus-cors.kml')
      .then((res) => {
        if (!res.ok) {
          console.info('[CORS Bridge] No ./data/campus-cors.kml found — ready for manual upload.');
          return null;
        }
        return res.text();
      })
      .then((text) => {
        if (text) loadKMLText(text, 'campus-cors.kml (SoI)');
      })
      .catch(() => {
        console.info('[CORS Bridge] Auto-load skipped (file:// or missing). Use Upload .KML button.');
      });
  }

  function onPointerUp(e) {
    if (window.isIndoorMode || !corsVisible || !clickableMarkers.length) return;
    if (Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y) > 5) return;
    if (typeof renderer !== 'undefined' && e.target !== renderer.domElement) return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(clickableMarkers, false);
    if (hits.length && hits[0].object.userData.corsPoint) {
      focusPoint(hits[0].object.userData.corsPoint);
    }
  }

  // =========================================================================
  // PHONE GPS vs. SURVEY OF INDIA CORS RTK (MTTA) LIVE SIMULATION
  // =========================================================================
  const SIM_Y_OFFSET = 0.40;
  const SIM_DURATION_SEC = 22.0;
  const simGroup = new THREE.Group();
  simGroup.name = 'CORS_RTK_Simulation';
  simGroup.visible = false;

  const sim = {
    active: false,
    paused: false,
    progress: 0,      // 0..1 along road curve
    lastTs: 0,
    rafId: null,
    curve: null,
    gpsDot: null,
    gpsRing: null,
    gpsLabel: null,
    rtkDot: null,
    rtkRing: null,
    rtkLabel: null,
    errLine: null,
    gpsTrailLine: null,
    rtkTrailLine: null,
    gpsTrailPts: [],
    rtkTrailPts: [],
    driftSeed: 0,
    lastUiUpdate: 0,
    lastDriftErr: 6.4,
    driftX: 0,
    driftZ: 0,
    targetDriftX: 0,
    targetDriftZ: 0,
    nextDriftAt: 0,
  };

  function findGraphKeyMatch(candidates) {
    if (typeof graphNodes === 'undefined' || !graphNodes || !graphNodes.size) return null;
    for (const c of candidates) {
      if (graphNodes.has(c)) return c;
    }
    const keys = Array.from(graphNodes.keys());
    for (const c of candidates) {
      const cn = c.toLowerCase().replace(/[^a-z0-9]/g, '');
      const hit = keys.find((k) => {
        const kn = k.toLowerCase().replace(/[^a-z0-9]/g, '');
        return kn === cn || kn.includes(cn);
      });
      if (hit) return hit;
    }
    return null;
  }

  function buildSimRoadPath() {
    terrainMeshesCache = null;
    const rawPts = [];

    // 1. Prefer REAL road graph shortest path: Main Entrance -> Academic Block - 1
    const startKey = findGraphKeyMatch(['J_MAIN_GATE', 'b_Main Entrance', 'Main Entrance']);
    const endKey = findGraphKeyMatch(['J_AB1_WEST', 'b_Academic Block - 1', 'Academic Block - 1']);

    if (startKey && endKey && typeof graphNodes !== 'undefined' && graphNodes.size) {
      const dist = new Map(), prev = new Map(), vis = new Set(), pq = [{ id: startKey, d: 0 }];
      graphNodes.forEach((_, id) => dist.set(id, Infinity));
      dist.set(startKey, 0);
      while (pq.length) {
        pq.sort((a, b) => a.d - b.d);
        const { id: curr } = pq.shift();
        if (vis.has(curr)) continue;
        vis.add(curr);
        if (curr === endKey) break;
        const node = graphNodes.get(curr);
        if (!node || !node.neighbors) continue;
        node.neighbors.forEach((w, nb) => {
          if (vis.has(nb)) return;
          if (nb.startsWith('b_') && nb !== endKey && nb !== startKey) return;
          const cand = dist.get(curr) + w;
          if (cand < dist.get(nb)) { dist.set(nb, cand); prev.set(nb, curr); pq.push({ id: nb, d: cand }); }
        });
      }
      if (dist.get(endKey) < Infinity) {
        let cur = endKey;
        while (cur) {
          const n = graphNodes.get(cur);
          if (n && n.pos) rawPts.unshift(new THREE.Vector3(n.pos.x, n.pos.y, n.pos.z));
          cur = prev.get(cur);
        }
      }
    }

    // 2. Fallback to active outdoor routeCurve if road keys weren't found
    if (rawPts.length < 2 && typeof routeCurve !== 'undefined' && routeCurve) {
      const samples = routeCurve.getPoints(32);
      samples.forEach((p) => rawPts.push(p.clone()));
    }

    // 3. Final calibrated fallback centerline (Main Gate road -> Academic Block - 1)
    if (rawPts.length < 2) {
      [
        [-220, -155], [-120, -105], [-20, -45], [85, 8],
        [185, 42], [295, 62], [395, 76], [448, 82],
      ].forEach(([x, z]) => rawPts.push(new THREE.Vector3(x, 35, z)));
    }

    // Raycast every path vertex flush onto Terrain (+0.40 vertical offset)
    const grounded = rawPts.map((p) => {
      const y = sampleTerrainY(p.x, p.z) - CAMPUS_GEO.yOffset + SIM_Y_OFFSET;
      return new THREE.Vector3(p.x, y, p.z);
    });
    sim.curve = new THREE.CatmullRomCurve3(grounded, false, 'catmullrom', 0.12);
    return grounded;
  }

  function ensureSimObjects() {
    ensureGroupAttached();
    if (typeof scene !== 'undefined' && simGroup.parent !== scene) scene.add(simGroup);
    if (sim.gpsDot) return;

    // Phone GPS Dot (Red/Orange + wide multipath error ring + faded trail)
    const gpsMat = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ef4444', emissiveIntensity: 1.8, roughness: 0.25 });
    sim.gpsDot = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 16), gpsMat);
    sim.gpsRing = new THREE.Mesh(
      new THREE.RingGeometry(5.6, 6.8, 32),
      new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.52, side: THREE.DoubleSide })
    );
    sim.gpsRing.rotation.x = -Math.PI / 2;
    sim.gpsLabel = createCorsLabelSprite('Phone GPS (~6.4 m)', '#f97316');
    sim.gpsLabel.scale.set(24, 4.8, 1);

    // CORS / RTK Dot (Cyan + tight precision ring + crisp trail)
    const rtkMat = new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 2.0, roughness: 0.2 });
    sim.rtkDot = new THREE.Mesh(new THREE.SphereGeometry(2.5, 16, 16), rtkMat);
    sim.rtkRing = new THREE.Mesh(
      new THREE.RingGeometry(3.0, 4.0, 32),
      new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    sim.rtkRing.rotation.x = -Math.PI / 2;
    sim.rtkLabel = createCorsLabelSprite('CORS RTK (0.03 m)', '#22d3ee');
    sim.rtkLabel.scale.set(24, 4.8, 1);

    // Live error-gap connector line between Phone GPS & CORS RTK
    sim.errLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: '#fb7185', transparent: true, opacity: 0.9 })
    );

    // Trails
    sim.gpsTrailLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.48 })
    );
    sim.rtkTrailLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.98 })
    );

    simGroup.add(
      sim.gpsTrailLine, sim.rtkTrailLine, sim.errLine,
      sim.gpsRing, sim.gpsDot, sim.gpsLabel,
      sim.rtkRing, sim.rtkDot, sim.rtkLabel
    );
  }

  function updateSimButtonUI() {
    const btn = document.getElementById('cors-btn-sim');
    const readout = document.getElementById('cors-sim-readout');
    if (btn) {
      if (!sim.active) btn.textContent = '🛰️ Simulate GPS vs. CORS';
      else if (sim.paused) btn.textContent = '▶ Resume Simulation';
      else btn.textContent = '⏸ Pause Simulation';
    }
    if (readout) readout.classList.toggle('hidden', !sim.active && sim.progress === 0);
  }

  function updateSimPositions(nowMs) {
    if (!sim.curve || !sim.gpsDot) return;
    const t = Math.max(0, Math.min(1, sim.progress));
    const basePos = sim.curve.getPointAt(t);
    const tangent = sim.curve.getTangentAt(Math.min(0.999, t)).normalize();
    const perp = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

    // Exact centerline CORS RTK (MTTA NRTK Fix: ±0.03 m)
    const rtkX = basePos.x + (Math.random() - 0.5) * 0.03;
    const rtkZ = basePos.z + (Math.random() - 0.5) * 0.03;
    const rtkY = sampleTerrainY(rtkX, rtkZ) - CAMPUS_GEO.yOffset + SIM_Y_OFFSET;

    // Realistic Phone GPS multipath drift (±4 to 9 m horizontal noise jumping off-road!)
    if (nowMs >= sim.nextDriftAt) {
      const mag = 4.2 + Math.random() * 4.8; // 4.2m .. 9.0m
      const sign = Math.random() < 0.5 ? -1 : 1;
      const alongJitter = (Math.random() - 0.5) * 2.8;
      sim.targetDriftX = perp.x * mag * sign + tangent.x * alongJitter;
      sim.targetDriftZ = perp.z * mag * sign + tangent.z * alongJitter;
      sim.nextDriftAt = nowMs + 420 + Math.random() * 380;
    }
    sim.driftX += (sim.targetDriftX - sim.driftX) * 0.14;
    sim.driftZ += (sim.targetDriftZ - sim.driftZ) * 0.14;

    const gpsX = basePos.x + sim.driftX;
    const gpsZ = basePos.z + sim.driftZ;
    const gpsY = sampleTerrainY(gpsX, gpsZ) - CAMPUS_GEO.yOffset + SIM_Y_OFFSET;
    const errMeters = Math.hypot(gpsX - rtkX, gpsZ - rtkZ);
    sim.lastDriftErr = Math.max(3.8, Math.min(9.6, errMeters));

    // Place 3D dots, rings & labels
    sim.rtkDot.position.set(rtkX, rtkY + 2.3, rtkZ);
    sim.rtkRing.position.set(rtkX, rtkY + 0.15, rtkZ);
    sim.rtkLabel.position.set(rtkX, rtkY + 9.2, rtkZ);

    sim.gpsDot.position.set(gpsX, gpsY + 2.3, gpsZ);
    sim.gpsRing.position.set(gpsX, gpsY + 0.15, gpsZ);
    sim.gpsLabel.position.set(gpsX, gpsY + 13.8, gpsZ);

    // Connector error line between dots
    sim.errLine.geometry.setFromPoints([
      new THREE.Vector3(rtkX, rtkY + 2.3, rtkZ),
      new THREE.Vector3(gpsX, gpsY + 2.3, gpsZ),
    ]);

    // Update trails (throttled neatly)
    if (!sim.paused) {
      const lastRtk = sim.rtkTrailPts[sim.rtkTrailPts.length - 1];
      if (!lastRtk || lastRtk.distanceToSquared(sim.rtkDot.position) > 2.2) {
        sim.rtkTrailPts.push(new THREE.Vector3(rtkX, rtkY + 0.55, rtkZ));
        sim.gpsTrailPts.push(new THREE.Vector3(gpsX, gpsY + 0.55, gpsZ));
        if (sim.rtkTrailPts.length > 260) { sim.rtkTrailPts.shift(); sim.gpsTrailPts.shift(); }
        sim.rtkTrailLine.geometry.setFromPoints(sim.rtkTrailPts);
        sim.gpsTrailLine.geometry.setFromPoints(sim.gpsTrailPts);
      }
    }

    // Live UI readout (throttled ~5x/sec so DOM stays silky smooth)
    if (nowMs - sim.lastUiUpdate > 180) {
      sim.lastUiUpdate = nowMs;
      const gpsEl = document.getElementById('sim-gps-acc');
      const fillEl = document.getElementById('sim-progress-fill');
      if (gpsEl) gpsEl.textContent = `~${sim.lastDriftErr.toFixed(1)} m`;
      if (fillEl) fillEl.style.width = `${(t * 100).toFixed(1)}%`;
    }
  }

  function simLoop(ts) {
    if (!sim.active) return;
    if (window.isIndoorMode) {
      simGroup.visible = false;
      sim.paused = true;
      updateSimButtonUI();
      return;
    }
    simGroup.visible = true;
    const dt = sim.lastTs ? Math.min(0.08, (ts - sim.lastTs) / 1000) : 0.016;
    sim.lastTs = ts;

    if (!sim.paused) {
      sim.progress += dt / SIM_DURATION_SEC;
      if (sim.progress >= 1) {
        sim.progress = 1;
        sim.paused = true;
        updateSimPositions(ts);
        updateSimButtonUI();
        if (typeof showToast === 'function') showToast('GPS vs. CORS RTK Demo complete — click Reset to replay!');
        sim.rafId = null;
        return;
      }
    }
    updateSimPositions(ts);
    sim.rafId = requestAnimationFrame(simLoop);
  }

  function toggleSimulation() {
    if (window.isIndoorMode) {
      if (typeof showToast === 'function') showToast('Exit Indoor Mode to run outdoor GPS vs. CORS demo.');
      return;
    }
    ensureSimObjects();
    if (!sim.active) {
      buildSimRoadPath();
      sim.progress = 0;
      sim.gpsTrailPts = [];
      sim.rtkTrailPts = [];
      sim.gpsTrailLine.geometry.setFromPoints([]);
      sim.rtkTrailLine.geometry.setFromPoints([]);
      sim.driftX = 0; sim.driftZ = 0; sim.nextDriftAt = 0;
      sim.active = true;
      sim.paused = false;
      sim.lastTs = 0;
      simGroup.visible = true;

      // Gently frame the start/mid corridor so both dots & drift stand out clearly
      const mid = sim.curve.getPointAt(0.32);
      if (typeof camAnimTarget !== 'undefined') {
        camAnimTarget = mid.clone();
        camAnimPos = mid.clone().add(new THREE.Vector3(75, 95, 115));
      }
      updateSimPositions(performance.now());
      updateSimButtonUI();
      sim.rafId = requestAnimationFrame(simLoop);
      if (typeof showToast === 'function') showToast('Simulating Phone GPS (±4–9 m) vs. CORS RTK (0.03 m)...');
    } else if (sim.progress >= 1) {
      resetSimulation();
      toggleSimulation();
    } else {
      sim.paused = !sim.paused;
      sim.lastTs = 0;
      updateSimButtonUI();
      if (!sim.paused && !sim.rafId) sim.rafId = requestAnimationFrame(simLoop);
    }
  }

  function resetSimulation() {
    if (sim.rafId) { cancelAnimationFrame(sim.rafId); sim.rafId = null; }
    sim.active = false;
    sim.paused = false;
    sim.progress = 0;
    sim.lastTs = 0;
    sim.driftX = 0; sim.driftZ = 0;
    sim.gpsTrailPts = [];
    sim.rtkTrailPts = [];
    if (sim.gpsTrailLine) sim.gpsTrailLine.geometry.setFromPoints([]);
    if (sim.rtkTrailLine) sim.rtkTrailLine.geometry.setFromPoints([]);
    simGroup.visible = false;
    const fillEl = document.getElementById('sim-progress-fill');
    const gpsEl = document.getElementById('sim-gps-acc');
    if (fillEl) fillEl.style.width = '0%';
    if (gpsEl) gpsEl.textContent = '~6.4 m';
    updateSimButtonUI();
  }

  // =========================================================================
  // LIVE USER LOCATION TRACKING (navigator.geolocation.watchPosition)
  // =========================================================================
  const LIVE_Y_OFFSET = 0.35;
  const liveGroup = new THREE.Group();
  liveGroup.name = 'CORS_Live_User_Location';
  liveGroup.visible = false;

  const live = {
    active: false,
    watchId: null,
    dot: null,
    ring: null,
    pulseRing: null,
    label: null,
    lastPos: null,
    inBounds: false,
  };

  function ensureLiveObjects() {
    if (typeof scene !== 'undefined' && liveGroup.parent !== scene) scene.add(liveGroup);
    if (live.dot) return;

    const dotMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 2.0,
      roughness: 0.18,
    });
    live.dot = new THREE.Mesh(new THREE.SphereGeometry(2.3, 16, 16), dotMat);
    live.ring = new THREE.Mesh(
      new THREE.CircleGeometry(1.0, 32),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.22, side: THREE.DoubleSide })
    );
    live.ring.rotation.x = -Math.PI / 2;
    live.pulseRing = new THREE.Mesh(
      new THREE.RingGeometry(2.7, 3.6, 32),
      new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    live.pulseRing.rotation.x = -Math.PI / 2;
    live.label = createCorsLabelSprite('You (Live GPS)', '#38bdf8');
    live.label.scale.set(20, 4.0, 1);

    liveGroup.add(live.ring, live.pulseRing, live.dot, live.label);
  }

  function setLiveStatus(html, tone = 'info') {
    const el = document.getElementById('cors-live-status');
    if (!el) return;
    const toneClass = tone === 'error'
      ? 'border-rose-400/45 text-rose-200 bg-rose-950/45'
      : (tone === 'warn'
        ? 'border-amber-400/45 text-amber-200 bg-amber-950/35'
        : 'border-sky-400/35 text-slate-100 bg-slate-950/80');
    el.className = `mt-1.5 rounded-lg border p-2 text-[10px] font-mono leading-snug ${toneClass}`;
    el.innerHTML = html;
    el.classList.remove('hidden');
  }

  function updateLiveButtons() {
    const btn = document.getElementById('cors-btn-live');
    const centerBtn = document.getElementById('cors-btn-center');
    if (btn) {
      btn.textContent = live.active ? '📍 Live Location: ON' : '📍 Live Location: OFF';
      btn.className = live.active
        ? 'flex-1 py-1.5 px-2 rounded-lg bg-sky-500 text-slate-950 border border-sky-300 text-[10px] font-extrabold transition whitespace-nowrap'
        : 'flex-1 py-1.5 px-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 border border-sky-400/35 text-[10px] font-bold transition whitespace-nowrap';
    }
    if (centerBtn) {
      centerBtn.classList.toggle('hidden', !(live.active && live.inBounds && live.lastPos));
    }
  }

  function centerOnUser() {
    if (!live.lastPos || !live.inBounds) return;
    if (typeof camAnimTarget !== 'undefined') {
      camAnimTarget = live.lastPos.clone();
      camAnimPos = live.lastPos.clone().add(new THREE.Vector3(48, 52, 58));
    }
    if (typeof showToast === 'function') showToast('Centered on your live location');
  }

  function handleLivePosition(position) {
    const lat = position.coords.latitude;
    const lon = position.coords.longitude;
    const acc = Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : 15;
    const inside = isWithinCampusBounds(lat, lon);
    live.inBounds = inside;

    if (!inside) {
      const distKm = distanceKm(CAMPUS_CENTER_LAT, CAMPUS_CENTER_LON, lat, lon);
      const brg = compassDir(bearingDeg(CAMPUS_CENTER_LAT, CAMPUS_CENTER_LON, lat, lon));
      liveGroup.visible = false;
      live.lastPos = null;
      setLiveStatus(
        `<div class="font-bold text-amber-300">Outside IIIT Kottayam bounds (${distKm.toFixed(1)} km ${brg} away)</div>` +
        `<div class="mt-0.5 text-slate-200">Lat: ${lat.toFixed(6)}° • Lon: ${lon.toFixed(6)}°</div>` +
        `<div class="text-sky-300">Accuracy: ±${Math.round(acc)} m</div>`,
        'warn'
      );
      updateLiveButtons();
      return;
    }

    ensureLiveObjects();
    terrainMeshesCache = null;
    const { x, z } = latLonToLocalXZ(lat, lon);
    const y = sampleTerrainY(x, z) - CAMPUS_GEO.yOffset + LIVE_Y_OFFSET;
    live.lastPos = new THREE.Vector3(x, y, z);

    // Scale accuracy ring reasonably (campus width ~1432 units ~= ~1.4 km -> ~1 unit ≈ 1 m)
    const ringRadius = Math.max(3.0, Math.min(48.0, acc));
    live.dot.position.set(x, y + 2.1, z);
    live.ring.position.set(x, y + 0.12, z);
    live.ring.scale.set(ringRadius, ringRadius, 1);
    live.pulseRing.position.set(x, y + 0.18, z);
    live.label.position.set(x, y + 8.8, z);
    liveGroup.visible = !window.isIndoorMode;

    setLiveStatus(
      `<div class="font-bold text-emerald-300">● Live on IIIT Kottayam campus</div>` +
      `<div class="mt-0.5 text-slate-200">Lat: ${lat.toFixed(6)}° • Lon: ${lon.toFixed(6)}°</div>` +
      `<div class="text-sky-300">Accuracy: ±${Math.round(acc)} m</div>`,
      'info'
    );
    updateLiveButtons();
  }

  function handleLiveError(err) {
    let msg = 'Unable to retrieve your location.';
    if (err) {
      if (err.code === 1) msg = 'Location permission denied. Allow location access in browser settings.';
      else if (err.code === 2) msg = 'GPS / location signal unavailable right now.';
      else if (err.code === 3) msg = 'Location request timed out. Try moving near a window or outdoors.';
    }
    liveGroup.visible = false;
    live.inBounds = false;
    setLiveStatus(`<div class="font-bold text-rose-300">${msg}</div>`, 'error');
    updateLiveButtons();
  }

  function startLiveLocation() {
    const isSecure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!isSecure) {
      setLiveStatus('<div class="font-bold text-rose-300">Live Location requires HTTPS or localhost.</div>', 'error');
      if (typeof showToast === 'function') showToast('Open over HTTPS or localhost for Live Location.');
      return;
    }
    if (!('geolocation' in navigator)) {
      setLiveStatus('<div class="font-bold text-rose-300">Geolocation is not supported by this browser.</div>', 'error');
      return;
    }
    if (live.watchId !== null) navigator.geolocation.clearWatch(live.watchId);
    live.active = true;
    live.inBounds = false;
    setLiveStatus('<div class="text-sky-300">Acquiring GPS signal…</div>', 'info');
    updateLiveButtons();

    live.watchId = navigator.geolocation.watchPosition(
      handleLivePosition,
      handleLiveError,
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    );
  }

  function stopLiveLocation() {
    if (live.watchId !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(live.watchId);
      live.watchId = null;
    }
    live.active = false;
    live.inBounds = false;
    live.lastPos = null;
    liveGroup.visible = false;
    document.getElementById('cors-live-status')?.classList.add('hidden');
    updateLiveButtons();
  }

  function toggleLiveLocation() {
    if (live.active) {
      stopLiveLocation();
      if (typeof showToast === 'function') showToast('Live Location stopped');
    } else {
      startLiveLocation();
    }
  }

  function bindCorsUI() {
    const panel = document.getElementById('cors-panel');
    document.getElementById('btn-cors-toggle')?.addEventListener('click', () => {
      if (!panel) return;
      panel.classList.toggle('hidden');
    });
    document.getElementById('cors-btn-close')?.addEventListener('click', () => {
      panel?.classList.add('hidden');
    });
    document.getElementById('cors-btn-vis')?.addEventListener('click', (e) => {
      corsVisible = !corsVisible;
      corsGroup.visible = corsVisible && !window.isIndoorMode;
      e.currentTarget.textContent = corsVisible ? 'Layer: ON' : 'Layer: OFF';
      e.currentTarget.className = corsVisible
        ? 'flex-1 py-1.5 rounded-lg bg-emerald-500/25 text-emerald-200 border border-emerald-400/35 text-[10px] font-bold transition'
        : 'flex-1 py-1.5 rounded-lg bg-white/10 text-slate-300 border border-white/15 text-[10px] font-semibold transition';
    });
    document.getElementById('cors-btn-clear')?.addEventListener('click', () => {
      clearCorsData();
      if (typeof showToast === 'function') showToast('CORS / KML overlay cleared');
    });
    document.getElementById('cors-btn-sim')?.addEventListener('click', toggleSimulation);
    document.getElementById('cors-btn-sim-reset')?.addEventListener('click', () => {
      resetSimulation();
      if (typeof showToast === 'function') showToast('GPS vs. CORS simulation reset');
    });
    document.getElementById('cors-btn-live')?.addEventListener('click', toggleLiveLocation);
    document.getElementById('cors-btn-center')?.addEventListener('click', centerOnUser);
    document.getElementById('cors-file-input')?.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => loadKMLText(String(reader.result || ''), file.name);
      reader.readAsText(file);
      e.target.value = '';
    });

    window.addEventListener('pointerdown', (e) => { pointerDown = { x: e.clientX, y: e.clientY }; });
    window.addEventListener('pointerup', onPointerUp);

    // Re-raycast CORS markers once GLB finishes mounting terrain
    setTimeout(autoLoadDefaultKML, 900);
    setTimeout(() => { if (loadedPoints.length && !window.isIndoorMode) renderCorsGeometry(); }, 3200);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindCorsUI);
    else bindCorsUI();
  }

  window.CorsBridge = {
    CAMPUS_GEO,
    latLonToLocalXZ,
    isWithinCampusBounds,
    parseKML,
    loadKMLText,
    clear: clearCorsData,
    startSimulation: toggleSimulation,
    resetSimulation,
    startLiveLocation,
    stopLiveLocation,
    centerOnUser,
    setVisible: (v) => { corsVisible = Boolean(v); corsGroup.visible = corsVisible && !window.isIndoorMode; },
    getStats: () => ({
      points: loadedPoints.length,
      lines: loadedLines.length,
      polygons: loadedPolygons.length,
      inBounds: inBoundsPoints.length,
      nearest: nearestStations.slice(0, 5),
    }),
  };
})();
