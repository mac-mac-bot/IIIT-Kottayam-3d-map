// 7. STANDALONE INDOOR NAVIGATION MODULE — Academic Block - 1 (Polished Isolated Cutaway)
// Strictly hides ALL non-indoor scene.children (including custom dijkstra.js groups,
// gazebo, trees, roads, debris, and AB-1 exterior shell) on enter, and restores every
// object's exact original .visible state on exit.

(function () {
  const FLOOR_W = 108;
  const FLOOR_D = 122;
  const EXPLODED_GAP = 56; // crisp generous exploded architectural separation in "Both" mode
  const WALL_H = 4.2;
  const WALL_T = 0.85;

  // Fallback exact center of Academic Block - 1 from Collegemap_diorama.glb
  const FALLBACK_ORIGIN = { x: 455.23, y: 40.43, z: 81.18 };

  // Indoor App State
  let indoorRoot = null;
  let studioGrid = null;
  let studioFillLight = null;
  let floor0Group = null;
  let floor1Group = null;
  let verticalGuidesGroup = null;
  let stairsShaftGroup = null;
  let indoorRouteGroup = null;
  let routeF0Group = null;
  let routeF1Group = null;
  let routeStairsGroup = null;
  let roomLabelSprites = new Map(); // roomId -> { sprite, baseW, baseH }
  let activeFloorView = '0'; // '0' | '1' | 'both'
  let currentRouteData = null;
  let indoorAnimCurve = null;
  let directionalChevrons = [];
  let beaconRings = [];
  let savedOutdoorState = null;
  let savedSceneVisibility = []; // [{ obj, visible }]
  let originVec = new THREE.Vector3(FALLBACK_ORIGIN.x, FALLBACK_ORIGIN.y, FALLBACK_ORIGIN.z);

  window.isIndoorMode = false;

  // Room definitions (local coordinates relative to AB-1 footprint center)
  // X: West(-) -> East(+), Z: North(-) -> South(+)
  const INDOOR_ROOMS = [
    // --- FLOOR 0 (Ground Floor) ---
    { id: 'f0_entrance',   floor: 0, label: 'Main Entrance',    cx: 0,   cz: 57,  w: 22, d: 8,  color: '#06b6d4', selectable: true, labelY: 4.8 },
    { id: 'f0_lobby',      floor: 0, label: 'Lobby',            cx: 0,   cz: 42,  w: 40, d: 22, color: '#1e40af', selectable: true, labelY: 4.6 },
    { id: 'f0_reception',  floor: 0, label: 'Reception',        cx: 34,  cz: 42,  w: 26, d: 22, color: '#0f766e', selectable: true, labelY: 4.6 },
    { id: 'f0_lh101',      floor: 0, label: 'Lecture Hall 101', cx: -33, cz: 12,  w: 38, d: 34, color: '#2563eb', selectable: true, labelY: 5.0 },
    { id: 'f0_lh102',      floor: 0, label: 'Lecture Hall 102', cx: 33,  cz: 12,  w: 38, d: 34, color: '#2563eb', selectable: true, labelY: 5.0 },
    { id: 'f0_restroom',   floor: 0, label: 'Restroom (F0)',    cx: 33,  cz: -34, w: 34, d: 28, color: '#475569', selectable: true, labelY: 4.6 },
    { id: 'f0_stairs',     floor: 0, label: 'Staircase A (F0)', cx: -30, cz: -34, w: 30, d: 28, color: '#d97706', selectable: true, labelY: 5.4 },

    // --- FLOOR 1 (First Floor) ---
    { id: 'f1_stairs',     floor: 1, label: 'Staircase A (F1)', cx: -30, cz: -34, w: 30, d: 28, color: '#d97706', selectable: true, labelY: 5.4 },
    { id: 'f1_corridor',   floor: 1, label: 'Corridor',         cx: 0,   cz: 4,   w: 20, d: 90, color: '#334155', selectable: true, labelY: 4.2 },
    { id: 'f1_lab201',     floor: 1, label: 'Computer Lab 201', cx: -33, cz: 4,   w: 38, d: 34, color: '#0891b2', selectable: true, labelY: 5.0 },
    { id: 'f1_seminar202', floor: 1, label: 'Seminar Hall 202', cx: 33,  cz: 12,  w: 38, d: 46, color: '#6366f1', selectable: true, labelY: 5.0 },
    { id: 'f1_faculty203', floor: 1, label: 'Faculty Room 203', cx: -31, cz: 40,  w: 34, d: 24, color: '#0d9488', selectable: true, labelY: 4.6 },
    { id: 'f1_restroom',   floor: 1, label: 'Restroom (F1)',    cx: 33,  cz: -34, w: 34, d: 28, color: '#475569', selectable: true, labelY: 4.6 },
  ];

  // Clean Indoor Navigation Graph (2D XZ per floor; vertical elevation synced dynamically)
  const INDOOR_NODES = {
    // Floor 0 waypoints
    f0_entrance:  { floor: 0, xz: [0, 56] },
    f0_lobby:     { floor: 0, xz: [0, 42] },
    f0_reception: { floor: 0, xz: [30, 42] },
    f0_c_south:   { floor: 0, xz: [0, 12] },
    f0_lh101:     { floor: 0, xz: [-28, 12] },
    f0_lh102:     { floor: 0, xz: [28, 12] },
    f0_c_north:   { floor: 0, xz: [0, -32] },
    f0_restroom:  { floor: 0, xz: [28, -32] },
    f0_stairs:    { floor: 0, xz: [-26, -32] },

    // Floor 1 waypoints
    f1_stairs:     { floor: 1, xz: [-26, -32] },
    f1_c_north:    { floor: 1, xz: [0, -32] },
    f1_restroom:   { floor: 1, xz: [28, -32] },
    f1_corridor:   { floor: 1, xz: [0, 4] },
    f1_lab201:     { floor: 1, xz: [-28, 4] },
    f1_c_sem:      { floor: 1, xz: [0, 12] },
    f1_seminar202: { floor: 1, xz: [28, 12] },
    f1_c_south:    { floor: 1, xz: [0, 38] },
    f1_faculty203: { floor: 1, xz: [-26, 38] },
  };

  const INDOOR_EDGES = [
    // Floor 0
    ['f0_entrance', 'f0_lobby'],
    ['f0_lobby', 'f0_reception'],
    ['f0_lobby', 'f0_c_south'],
    ['f0_c_south', 'f0_lh101'],
    ['f0_c_south', 'f0_lh102'],
    ['f0_c_south', 'f0_c_north'],
    ['f0_c_north', 'f0_restroom'],
    ['f0_c_north', 'f0_stairs'],

    // Vertical connector: Staircase A (Floor 0 <-> Floor 1)
    ['f0_stairs', 'f1_stairs'],

    // Floor 1
    ['f1_stairs', 'f1_c_north'],
    ['f1_c_north', 'f1_restroom'],
    ['f1_c_north', 'f1_corridor'],
    ['f1_corridor', 'f1_lab201'],
    ['f1_corridor', 'f1_c_sem'],
    ['f1_c_sem', 'f1_seminar202'],
    ['f1_c_sem', 'f1_c_south'],
    ['f1_c_south', 'f1_faculty203'],
  ];

  // Build weighted adjacency list once
  const INDOOR_ADJ = new Map();
  Object.keys(INDOOR_NODES).forEach((id) => INDOOR_ADJ.set(id, []));
  INDOOR_EDGES.forEach(([a, b]) => {
    const na = INDOOR_NODES[a];
    const nb = INDOOR_NODES[b];
    const dy = na.floor === nb.floor ? 0 : 22;
    const w = Math.hypot(na.xz[0] - nb.xz[0], dy, na.xz[1] - nb.xz[1]);
    INDOOR_ADJ.get(a).push({ id: b, w });
    INDOOR_ADJ.get(b).push({ id: a, w });
  });

  function getFloor1OffsetY() {
    return activeFloorView === 'both' ? EXPLODED_GAP : 0;
  }

  function getNodeLocalPos(id) {
    const n = INDOOR_NODES[id];
    const floorY = n.floor === 1 ? getFloor1OffsetY() : 0;
    return new THREE.Vector3(n.xz[0], floorY + 1.45, n.xz[1]);
  }

  // Crisp 3D canvas sprite label for rooms & floor badges
  function createLabelSprite(text, accentColor, scaleW = 24, scaleH = 4.6, bgColor = 'rgba(15, 23, 42, 0.94)') {
    const canvas = document.createElement('canvas');
    canvas.width = 440;
    canvas.height = 84;
    const ctx = canvas.getContext('2d');

    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    const textW = Math.min(canvas.width - 48, ctx.measureText(text).width);
    const pillW = Math.max(150, textW + 46);
    const px = (canvas.width - pillW) / 2;

    ctx.fillStyle = bgColor;
    ctx.strokeStyle = accentColor || '#22d3ee';
    ctx.lineWidth = 4;
    const r = 18;
    ctx.beginPath();
    ctx.moveTo(px + r, 10);
    ctx.lineTo(px + pillW - r, 10);
    ctx.quadraticCurveTo(px + pillW, 10, px + pillW, 10 + r);
    ctx.lineTo(px + pillW, 74 - r);
    ctx.quadraticCurveTo(px + pillW, 74, px + pillW - r, 74);
    ctx.lineTo(px + r, 74);
    ctx.quadraticCurveTo(px, 74, px, 74 - r);
    ctx.lineTo(px, 10 + r);
    ctx.quadraticCurveTo(px, 10, px + r, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, 43);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 1.0,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(scaleW, scaleH, 1);
    sprite.renderOrder = 30;
    return sprite;
  }

  // Highlight active Start / End / Staircase labels & gracefully dim non-route labels
  function updateLabelHierarchy(routeData) {
    const startId = routeData && routeData.path.length ? routeData.path[0] : null;
    const endId = routeData && routeData.path.length ? routeData.path[routeData.path.length - 1] : null;
    const pathSet = new Set(routeData ? routeData.path : []);

    roomLabelSprites.forEach(({ sprite, baseW, baseH }, roomId) => {
      if (!routeData || !routeData.path.length) {
        sprite.material.opacity = 0.92;
        sprite.scale.set(baseW, baseH, 1);
        return;
      }

      const isEndpoint = roomId === startId || roomId === endId;
      const isActiveStair = routeData.usesStairs && (roomId === 'f0_stairs' || roomId === 'f1_stairs');
      const isOnPath = pathSet.has(roomId);

      if (isEndpoint) {
        sprite.material.opacity = 1.0;
        sprite.scale.set(baseW * 1.16, baseH * 1.16, 1);
        sprite.renderOrder = 40;
      } else if (isActiveStair) {
        sprite.material.opacity = 1.0;
        sprite.scale.set(baseW * 1.08, baseH * 1.08, 1);
        sprite.renderOrder = 38;
      } else if (isOnPath) {
        sprite.material.opacity = 0.88;
        sprite.scale.set(baseW, baseH, 1);
        sprite.renderOrder = 32;
      } else {
        sprite.material.opacity = 0.32;
        sprite.scale.set(baseW * 0.88, baseH * 0.88, 1);
        sprite.renderOrder = 24;
      }
    });
  }

  // Cutaway room floor tile + low semi-transparent architectural partition walls
  function buildRoomMesh(room) {
    const g = new THREE.Group();
    const { cx, cz, w, d, color } = room;

    const floorTile = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 1.0, d - 1.0),
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.65,
        metalness: 0.14,
        transparent: true,
        opacity: 0.78,
      })
    );
    floorTile.rotation.x = -Math.PI / 2;
    floorTile.position.set(cx, 0.25, cz);
    floorTile.receiveShadow = true;
    g.add(floorTile);

    const tileOutline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(w - 0.8, 0.12, d - 0.8)),
      new THREE.LineBasicMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.42 })
    );
    tileOutline.position.set(cx, 0.32, cz);
    g.add(tileOutline);

    // Low semi-transparent cutaway walls with crisp illuminated top rims
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.4,
      metalness: 0.18,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const wallCapMat = new THREE.LineBasicMaterial({ color: '#f1f5f9', transparent: true, opacity: 0.8 });

    const addWall = (px, pz, sx, sz) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, WALL_H, sz), wallMat);
      m.position.set(px, WALL_H / 2 + 0.1, pz);
      m.renderOrder = 2;
      g.add(m);

      const cap = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(sx, 0.08, sz)),
        wallCapMat
      );
      cap.position.set(px, WALL_H + 0.1, pz);
      g.add(cap);
    };

    if (room.id !== 'f1_corridor' && room.id !== 'f0_entrance') {
      const skipEast = room.cx < -12 || room.id === 'f0_lobby';
      const skipWest = room.cx > 12;
      const skipSouth = room.id === 'f0_lobby';

      addWall(cx, cz - d / 2, w, WALL_T);
      if (!skipSouth) addWall(cx, cz + d / 2, w, WALL_T);

      if (!skipWest) {
        addWall(cx - w / 2, cz, WALL_T, d);
      } else {
        const seg = (d - 11) / 2;
        if (seg > 1) {
          addWall(cx - w / 2, cz - d / 2 + seg / 2, WALL_T, seg);
          addWall(cx - w / 2, cz + d / 2 - seg / 2, WALL_T, seg);
        }
      }

      if (!skipEast) {
        addWall(cx + w / 2, cz, WALL_T, d);
      } else {
        const seg = (d - 11) / 2;
        if (seg > 1) {
          addWall(cx + w / 2, cz - d / 2 + seg / 2, WALL_T, seg);
          addWall(cx + w / 2, cz + d / 2 - seg / 2, WALL_T, seg);
        }
      }
    }

    // Mini staircase treads visual inside Staircase A room on each slab
    if (room.id.includes('stairs')) {
      const miniStepMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#b45309',
        emissiveIntensity: 0.5,
        roughness: 0.35,
      });
      for (let i = 0; i < 6; i++) {
        const h = 0.5 + i * 0.4;
        const step = new THREE.Mesh(new THREE.BoxGeometry(9.0, h, 2.4), miniStepMat);
        step.position.set(cx + 4, 0.35 + h / 2, cz + 7 - i * 2.8);
        g.add(step);
      }
    }

    const badgeColor = room.id.includes('stairs')
      ? '#f59e0b'
      : room.id === 'f0_entrance'
        ? '#22d3ee'
        : '#38bdf8';
    const baseW = 24;
    const baseH = 4.6;
    const label = createLabelSprite(room.label, badgeColor, baseW, baseH);
    label.position.set(cx, room.labelY + 1.6, cz);
    g.add(label);
    roomLabelSprites.set(room.id, { sprite: label, baseW, baseH });

    return g;
  }

  // Crisp architectural floor slab + neatly aligned side floor badge
  function buildFloorGroup(floorIdx) {
    const g = new THREE.Group();
    const accentHex = floorIdx === 0 ? '#22d3ee' : '#818cf8';

    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(FLOOR_W, 1.6, FLOOR_D),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        roughness: 0.62,
        metalness: 0.22,
      })
    );
    slab.position.set(0, -0.8, 0);
    slab.receiveShadow = true;
    g.add(slab);

    const rim = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(FLOOR_W + 0.5, 1.7, FLOOR_D + 0.5)),
      new THREE.LineBasicMaterial({ color: accentHex })
    );
    rim.position.set(0, -0.8, 0);
    g.add(rim);

    // Central corridor floor strip on Floor 0
    if (floorIdx === 0) {
      const corrStrip = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 90),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.78 })
      );
      corrStrip.rotation.x = -Math.PI / 2;
      corrStrip.position.set(0, 0.2, 4);
      g.add(corrStrip);
    }

    INDOOR_ROOMS.filter((r) => r.floor === floorIdx).forEach((room) => {
      g.add(buildRoomMesh(room));
    });

    // Neat floor badge aligned cleanly outside the East edge of each slab (zero overlap)
    const floorBadge = createLabelSprite(
      floorIdx === 0 ? 'FLOOR 0 • GROUND' : 'FLOOR 1 • FIRST',
      accentHex,
      37,
      7.0,
      floorIdx === 0 ? 'rgba(8, 51, 68, 0.96)' : 'rgba(30, 27, 75, 0.96)'
    );
    floorBadge.position.set(FLOOR_W / 2 + 24, 1.5, floorIdx === 0 ? 18 : -10);
    g.add(floorBadge);

    return g;
  }

  // Subtle vertical corner guide lines + Staircase A shaft linking exploded Floor 0 <-> Floor 1
  function rebuildExplodedConnectors(heightSpan) {
    [verticalGuidesGroup, stairsShaftGroup].forEach((grp) => {
      if (!grp) return;
      while (grp.children.length) grp.remove(grp.children[0]);
    });

    // 4 subtle vertical dashed guide lines aligning the two floor slab corners
    const cornerLineMat = new THREE.LineBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.24,
    });
    const hw = FLOOR_W / 2;
    const hd = FLOOR_D / 2;
    [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].forEach(([x, z]) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, 0, z),
        new THREE.Vector3(x, heightSpan, z),
      ]);
      verticalGuidesGroup.add(new THREE.Line(geo, cornerLineMat));
    });

    // Staircase A glowing amber stepped shaft connecting Floor 0 <-> Floor 1
    const sx = -26;
    const sz = -32;
    const steps = 16;
    const stepMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#d97706',
      emissiveIntensity: 0.65,
      roughness: 0.3,
      metalness: 0.3,
    });

    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const tread = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.9, 2.2), stepMat);
      tread.position.set(sx, 0.8 + t * (heightSpan - 1.2), sz + 9 - t * 18);
      stairsShaftGroup.add(tread);
    }

    const shaftBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(13, heightSpan, 22)),
      new THREE.LineBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.55 })
    );
    shaftBox.position.set(sx, heightSpan / 2, sz);
    stairsShaftGroup.add(shaftBox);

    // Compact badge beside the vertical Staircase A shaft
    const stairBadge = createLabelSprite('STAIRCASE A', '#f59e0b', 22, 4.2, 'rgba(69, 26, 3, 0.95)');
    stairBadge.position.set(sx - 20, heightSpan * 0.5, sz);
    stairsShaftGroup.add(stairBadge);
  }

  // Resolve AB-1 center strictly from GLB bounds or fallback
  function resolveAB1Origin() {
    let ab1Mesh = null;
    if (typeof campusGroup !== 'undefined') {
      campusGroup.traverse((obj) => {
        if (obj.isMesh && (obj.name || '').toLowerCase() === 'academic block - 1') {
          ab1Mesh = obj;
        }
      });
    }

    if (ab1Mesh) {
      const box = new THREE.Box3().setFromObject(ab1Mesh);
      const center = box.getCenter(new THREE.Vector3());
      originVec.set(center.x, box.min.y + 1.0, center.z);
    } else {
      originVec.set(FALLBACK_ORIGIN.x, FALLBACK_ORIGIN.y, FALLBACK_ORIGIN.z);
    }
  }

  function ensureIndoorScene() {
    resolveAB1Origin();

    if (indoorRoot) {
      indoorRoot.position.copy(originVec);
      return;
    }

    roomLabelSprites.clear();

    indoorRoot = new THREE.Group();
    indoorRoot.name = 'AB1_Indoor_View';
    indoorRoot.position.copy(originVec);
    indoorRoot.visible = false;

    // Clean dark studio grid sitting neatly below Floor 0
    studioGrid = new THREE.GridHelper(320, 32, '#1e3a5f', '#152036');
    studioGrid.position.set(0, -4.5, 0);
    indoorRoot.add(studioGrid);

    studioFillLight = new THREE.HemisphereLight('#e0f2fe', '#0b1120', 1.25);
    indoorRoot.add(studioFillLight);

    floor0Group = buildFloorGroup(0);
    floor1Group = buildFloorGroup(1);
    verticalGuidesGroup = new THREE.Group();
    stairsShaftGroup = new THREE.Group();

    indoorRouteGroup = new THREE.Group();
    routeF0Group = new THREE.Group();
    routeF1Group = new THREE.Group();
    routeStairsGroup = new THREE.Group();
    indoorRouteGroup.add(routeF0Group, routeF1Group, routeStairsGroup);

    indoorRoot.add(floor0Group, floor1Group, verticalGuidesGroup, stairsShaftGroup, indoorRouteGroup);
    scene.add(indoorRoot);

    populateIndoorDropdowns();
  }

  function populateIndoorDropdowns() {
    const startSel = document.getElementById('indoor-start');
    const endSel = document.getElementById('indoor-end');
    if (!startSel || !endSel) return;

    startSel.innerHTML = '';
    endSel.innerHTML = '';

    INDOOR_ROOMS.filter((r) => r.selectable).forEach((r) => {
      const label = `F${r.floor} • ${r.label}`;
      startSel.insertAdjacentHTML('beforeend', `<option value="${r.id}">${label}</option>`);
      endSel.insertAdjacentHTML('beforeend', `<option value="${r.id}">${label}</option>`);
    });

    startSel.value = 'f0_entrance';
    endSel.value = 'f1_lab201';
  }

  // Dijkstra shortest-path on indoor node/edge graph
  function findIndoorPath(startId, endId) {
    if (!INDOOR_NODES[startId] || !INDOOR_NODES[endId]) return null;
    if (startId === endId) return { path: [startId], distance: 0, crossFloor: false, usesStairs: false };

    const dist = new Map();
    const prev = new Map();
    const visited = new Set();
    const pq = [{ id: startId, d: 0 }];

    Object.keys(INDOOR_NODES).forEach((id) => dist.set(id, Infinity));
    dist.set(startId, 0);

    while (pq.length > 0) {
      pq.sort((a, b) => a.d - b.d);
      const { id: curr } = pq.shift();
      if (visited.has(curr)) continue;
      visited.add(curr);
      if (curr === endId) break;

      const neighbors = INDOOR_ADJ.get(curr) || [];
      for (const edge of neighbors) {
        if (visited.has(edge.id)) continue;
        const cand = dist.get(curr) + edge.w;
        if (cand < dist.get(edge.id)) {
          dist.set(edge.id, cand);
          prev.set(edge.id, curr);
          pq.push({ id: edge.id, d: cand });
        }
      }
    }

    if (dist.get(endId) === Infinity) return null;

    const path = [];
    let curr = endId;
    while (curr) {
      path.unshift(curr);
      curr = prev.get(curr);
    }

    const crossFloor = path.some((id) => INDOOR_NODES[id].floor === 0) &&
                       path.some((id) => INDOOR_NODES[id].floor === 1);

    return {
      path,
      distance: dist.get(endId),
      crossFloor,
      usesStairs: path.includes('f0_stairs') && path.includes('f1_stairs'),
    };
  }

  function clearIndoorRoute() {
    [routeF0Group, routeF1Group, routeStairsGroup].forEach((grp) => {
      if (!grp) return;
      while (grp.children.length) grp.remove(grp.children[0]);
    });
    indoorAnimCurve = null;
    directionalChevrons = [];
    beaconRings = [];
  }

  function addGlowingTube(targetGroup, points, coreColor, haloColor) {
    if (points.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.04);
    const segs = Math.max(24, points.length * 16);

    const halo = new THREE.Mesh(
      new THREE.TubeGeometry(curve, segs, 1.8, 8, false),
      new THREE.MeshBasicMaterial({
        color: haloColor,
        transparent: true,
        opacity: 0.32,
        depthTest: false,
      })
    );
    halo.renderOrder = 14;

    const core = new THREE.Mesh(
      new THREE.TubeGeometry(curve, segs, 0.85, 8, false),
      new THREE.MeshBasicMaterial({
        color: coreColor,
        depthTest: false,
      })
    );
    core.renderOrder = 16;

    targetGroup.add(halo, core);
  }

  // Distinct 3D Start (green) & End (red) beacons with stem + glowing orb + pulsing ring
  function addBeaconMarker(targetGroup, pos, coreHex, ringHex) {
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 4.4, 8),
      new THREE.MeshBasicMaterial({ color: ringHex, depthTest: false })
    );
    stem.position.set(pos.x, pos.y + 2.2, pos.z);
    stem.renderOrder = 18;

    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(2.3, 18, 18),
      new THREE.MeshBasicMaterial({ color: coreHex, depthTest: false })
    );
    orb.position.set(pos.x, pos.y + 4.9, pos.z);
    orb.renderOrder = 22;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.9, 28),
      new THREE.MeshBasicMaterial({
        color: ringHex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthTest: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, pos.y - 0.35, pos.z);
    ring.renderOrder = 17;
    beaconRings.push(ring);

    targetGroup.add(stem, orb, ring);
  }

  // Rebuild active glowing route meshes, directional chevrons & beacons
  function renderIndoorRouteMeshes() {
    clearIndoorRoute();
    if (!currentRouteData || !currentRouteData.path || currentRouteData.path.length < 2) {
      updateLabelHierarchy(null);
      return;
    }

    const path = currentRouteData.path;
    const f0Pts = [];
    const f1Pts = [];
    const stairPts = [];
    const fullPts = [];

    for (let i = 0; i < path.length; i++) {
      const id = path[i];
      const nextId = path[i + 1];
      const p = getNodeLocalPos(id);
      fullPts.push(p.clone());

      if (INDOOR_NODES[id].floor === 0) f0Pts.push(p.clone());
      else f1Pts.push(p.clone());

      if (nextId && INDOOR_NODES[id].floor !== INDOOR_NODES[nextId].floor) {
        const np = getNodeLocalPos(nextId);
        const mid = p.clone().lerp(np, 0.5);
        stairPts.push(p.clone(), mid, np.clone());
        fullPts.push(mid);
      }
    }

    if (f0Pts.length >= 2) addGlowingTube(routeF0Group, f0Pts, '#67e8f9', '#06b6d4');
    if (f1Pts.length >= 2) addGlowingTube(routeF1Group, f1Pts, '#a5b4fc', '#6366f1');
    if (stairPts.length >= 2) addGlowingTube(routeStairsGroup, stairPts, '#fde047', '#f59e0b');

    const startId = path[0];
    const endId = path[path.length - 1];
    addBeaconMarker(
      INDOOR_NODES[startId].floor === 0 ? routeF0Group : routeF1Group,
      getNodeLocalPos(startId),
      '#10b981',
      '#6ee7b7'
    );
    addBeaconMarker(
      INDOOR_NODES[endId].floor === 0 ? routeF0Group : routeF1Group,
      getNodeLocalPos(endId),
      '#ef4444',
      '#fda4af'
    );

    // Animated directional chevron cones gliding smoothly along the route
    indoorAnimCurve = new THREE.CatmullRomCurve3(fullPts, false, 'catmullrom', 0.04);
    const chevronCount = currentRouteData.crossFloor ? 4 : 3;
    const chevronParent = currentRouteData.crossFloor
      ? routeStairsGroup
      : (INDOOR_NODES[startId].floor === 0 ? routeF0Group : routeF1Group);

    for (let k = 0; k < chevronCount; k++) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(1.5, 3.6, 8),
        new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false })
      );
      cone.rotation.x = Math.PI / 2; // point along +Z local for lookAt()
      const holder = new THREE.Group();
      holder.add(cone);
      holder.renderOrder = 26;
      holder.userData.phase = k / chevronCount;
      chevronParent.add(holder);
      directionalChevrons.push(holder);
    }

    updateLabelHierarchy(currentRouteData);
  }

  // Tight, balanced 3/4 isometric camera framing shifted right of the left control sidebar
  function frameIndoorCamera(view) {
    const isBoth = view === 'both';
    const focusY = isBoth ? EXPLODED_GAP * 0.5 : 2;
    // Shift look-at target west (-X) on desktop so the entire floor stack clears the left 320px sidebar
    const sidebarShiftX = window.innerWidth >= 900 ? (isBoth ? -26 : -20) : 0;

    const target = new THREE.Vector3(originVec.x + sidebarShiftX, originVec.y + focusY, originVec.z + 2);
    const offset = isBoth
      ? new THREE.Vector3(78, 92, 162)
      : new THREE.Vector3(34, 108, 98);

    camAnimTarget = target;
    camAnimPos = target.clone().add(offset);
  }

  function setIndoorFloor(view, moveCamera = true) {
    activeFloorView = view;
    if (!floor0Group || !floor1Group || !stairsShaftGroup || !verticalGuidesGroup) return;

    const isBoth = view === 'both';
    floor0Group.visible = view === '0' || isBoth;
    floor1Group.visible = view === '1' || isBoth;
    floor1Group.position.y = isBoth ? EXPLODED_GAP : 0;
    verticalGuidesGroup.visible = isBoth;
    stairsShaftGroup.visible = isBoth;

    if (isBoth) rebuildExplodedConnectors(EXPLODED_GAP);

    if (routeF0Group) routeF0Group.visible = view === '0' || isBoth;
    if (routeF1Group) routeF1Group.visible = view === '1' || isBoth;
    if (routeStairsGroup) routeStairsGroup.visible = isBoth;

    if (currentRouteData) renderIndoorRouteMeshes();

    document.querySelectorAll('.indoor-floor-btn').forEach((btn) => {
      const isActive = btn.dataset.floor === view;
      btn.className = isActive
        ? 'indoor-floor-btn flex-1 py-1.5 rounded-lg text-[11px] font-bold bg-cyan-500 text-slate-950 transition'
        : 'indoor-floor-btn flex-1 py-1.5 rounded-lg text-[11px] font-semibold bg-white/10 text-slate-200 hover:bg-white/20 transition';
    });

    if (moveCamera && window.isIndoorMode) {
      frameIndoorCamera(view);
    }
  }

  function computeIndoorRoute() {
    if (!indoorRouteGroup) return;
    currentRouteData = null;
    clearIndoorRoute();

    const startSel = document.getElementById('indoor-start');
    const endSel = document.getElementById('indoor-end');
    const statsEl = document.getElementById('indoor-stats');
    if (!startSel || !endSel) return;

    const startId = startSel.value;
    const endId = endSel.value;
    if (!startId || !endId) return;

    if (startId === endId) {
      if (statsEl) {
        statsEl.classList.remove('hidden');
        document.getElementById('indoor-stat-dist').textContent = '0 m';
        document.getElementById('indoor-stat-floors').textContent = `F${INDOOR_NODES[startId].floor}`;
        document.getElementById('indoor-stat-steps').textContent = 'Same room';
      }
      updateLabelHierarchy(null);
      setIndoorFloor(String(INDOOR_NODES[startId].floor), true);
      return;
    }

    const res = findIndoorPath(startId, endId);
    if (!res) {
      showToast('No indoor path found between these rooms.');
      return;
    }

    currentRouteData = res;

    // Auto-switch to exploded "Both" view for cross-floor routes
    if (res.crossFloor) {
      setIndoorFloor('both', true);
    } else {
      setIndoorFloor(String(INDOOR_NODES[startId].floor), true);
    }

    if (statsEl) {
      statsEl.classList.remove('hidden');
      const meters = Math.round(res.distance);
      document.getElementById('indoor-stat-dist').textContent = `${meters} m`;
      document.getElementById('indoor-stat-floors').textContent = res.usesStairs
        ? `F${INDOOR_NODES[startId].floor} → F${INDOOR_NODES[endId].floor}`
        : `Floor ${INDOOR_NODES[startId].floor}`;
      document.getElementById('indoor-stat-steps').textContent = res.usesStairs ? 'Via Staircase A' : `${res.path.length} nodes`;
    }
  }

  function enterIndoorMode() {
    ensureIndoorScene();
    if (window.isIndoorMode) {
      setIndoorFloor(activeFloorView, true);
      return;
    }

    if (typeof stopRouteWalk === 'function') stopRouteWalk();

    // Save camera, lighting & sky state
    savedOutdoorState = {
      camPos: camera.position.clone(),
      camTarget: controls.target.clone(),
      showPins,
      bg: scene.background ? scene.background.clone() : new THREE.Color('#bae6fd'),
      fog: scene.fog,
      ambientIntensity: ambientLight.intensity,
      sunIntensity: sunLight.intensity,
    };

    // STRICT EXTERIOR CULLING: hide EVERY non-light child of scene except indoorRoot!
    // Guarantees complexGroup, oatGroup, monumentGroup, mainGateGroup, permanentEntrancesGroup,
    // splitRoadGroup, campusGroup, decorGroup, routeGroup, trees, gazebo & AB-1 shell are 100% hidden.
    savedSceneVisibility = [];
    scene.children.forEach((obj) => {
      if (obj === indoorRoot || obj.isLight) return;
      savedSceneVisibility.push({ obj, visible: obj.visible });
      obj.visible = false;
    });

    window.isIndoorMode = true;
    showPins = false;
    pinContainer.style.display = 'none';
    if (typeof closeBuildingInfo === 'function') closeBuildingInfo();

    // Clean dark studio backdrop with zero fog
    scene.background = new THREE.Color('#0b1120');
    scene.fog = null;
    ambientLight.intensity = 0.85;
    sunLight.intensity = 1.05;

    indoorRoot.visible = true;

    const navDrawer = document.getElementById('nav-drawer');
    const bottomDock = document.getElementById('bottom-dock');
    const indoorPanel = document.getElementById('indoor-panel');
    if (navDrawer) navDrawer.classList.add('hidden');
    if (bottomDock) bottomDock.classList.add('hidden');
    if (indoorPanel) indoorPanel.classList.remove('hidden');

    computeIndoorRoute();
    showToast('Academic Block - 1 • Indoor View');
  }

  function exitIndoorMode() {
    if (!window.isIndoorMode) return;
    window.isIndoorMode = false;

    if (indoorRoot) indoorRoot.visible = false;

    // Restore EVERY scene child's exact pre-indoor visibility state
    savedSceneVisibility.forEach(({ obj, visible }) => {
      obj.visible = visible;
    });
    savedSceneVisibility = [];

    if (savedOutdoorState) {
      showPins = savedOutdoorState.showPins;
      scene.background = savedOutdoorState.bg;
      scene.fog = savedOutdoorState.fog;
      ambientLight.intensity = savedOutdoorState.ambientIntensity;
      sunLight.intensity = savedOutdoorState.sunIntensity;

      // Sync Day/Night if user pressed D while inside Indoor View
      if (typeof setLightingMode === 'function') {
        setLightingMode(isNightMode);
      }

      camAnimPos = savedOutdoorState.camPos.clone();
      camAnimTarget = savedOutdoorState.camTarget.clone();
      savedOutdoorState = null;
    }

    const navDrawer = document.getElementById('nav-drawer');
    const bottomDock = document.getElementById('bottom-dock');
    const indoorPanel = document.getElementById('indoor-panel');
    if (navDrawer) navDrawer.classList.remove('hidden');
    if (bottomDock) bottomDock.classList.remove('hidden');
    if (indoorPanel) indoorPanel.classList.add('hidden');

    showToast('Returned to Outdoor Campus Map');
  }

  // Called once per frame from js/main.js
  function updateIndoorNav(elapsedSec) {
    if (!window.isIndoorMode) return;

    // Animate directional chevron cones gliding from Start -> End
    if (indoorAnimCurve && directionalChevrons.length > 0) {
      const speed = currentRouteData && currentRouteData.crossFloor ? 0.14 : 0.2;
      directionalChevrons.forEach((holder) => {
        const t = (elapsedSec * speed + holder.userData.phase) % 1;
        const tNext = Math.min(1, t + 0.015);
        const pos = indoorAnimCurve.getPointAt(t);
        const look = indoorAnimCurve.getPointAt(tNext);
        holder.position.copy(pos);
        if (pos.distanceToSquared(look) > 1e-6) {
          holder.lookAt(look);
        }
      });
    }

    // Subtle pulsing scale on Start / End beacon rings
    if (beaconRings.length > 0) {
      const pulse = 1 + Math.sin(elapsedSec * 3.8) * 0.18;
      beaconRings.forEach((r) => {
        r.scale.set(pulse, pulse, 1);
      });
    }
  }

  function bindIndoorUI() {
    const startSel = document.getElementById('indoor-start');
    const endSel = document.getElementById('indoor-end');
    const swapBtn = document.getElementById('indoor-swap');
    const routeBtn = document.getElementById('indoor-route-btn');
    const exitTopBtn = document.getElementById('btn-indoor-exit');
    const exitBottomBtn = document.getElementById('btn-indoor-exit-bottom');

    if (startSel) startSel.onchange = computeIndoorRoute;
    if (endSel) endSel.onchange = computeIndoorRoute;
    if (routeBtn) routeBtn.onclick = computeIndoorRoute;
    if (swapBtn) {
      swapBtn.onclick = () => {
        if (!startSel || !endSel) return;
        const prev = startSel.value;
        startSel.value = endSel.value;
        endSel.value = prev;
        computeIndoorRoute();
      };
    }

    document.querySelectorAll('.indoor-floor-btn').forEach((btn) => {
      btn.addEventListener('click', () => setIndoorFloor(btn.dataset.floor, true));
    });

    if (exitTopBtn) exitTopBtn.onclick = exitIndoorMode;
    if (exitBottomBtn) exitBottomBtn.onclick = exitIndoorMode;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindIndoorUI);
  } else {
    bindIndoorUI();
  }

  window.enterIndoorMode = enterIndoorMode;
  window.exitIndoorMode = exitIndoorMode;
  window.setIndoorFloor = setIndoorFloor;
  window.computeIndoorRoute = computeIndoorRoute;
  window.updateIndoorNav = updateIndoorNav;
  window.findIndoorPath = findIndoorPath;
  window.INDOOR_ROOMS = INDOOR_ROOMS;
  window.INDOOR_NODES = INDOOR_NODES;
  window.INDOOR_EDGES = INDOOR_EDGES;
})();
