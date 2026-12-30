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
