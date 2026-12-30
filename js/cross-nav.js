// Standalone Cross-Building Door-to-Door Routing Module (Indoor -> Outdoor -> Indoor)
// Loaded right after js/indoor-nav.js and js/voice-nav.js
// Hooks cleanly into REAL existing APIs:
//   - Indoor: findIndoorPath (AB-1), findAB2Path (AB-2), findDHPath (Dining Hall),
//             enterIndoorMode, exitIndoorMode, startIndoorWalk, stopIndoorWalk, VoiceNav
//   - Outdoor: graphNodes, buildingsList, computeDijkstraRoute, startRouteWalk, stopRouteWalk (SILENT!)

(function () {
  // Real verified building configurations & exit/entrance node IDs
  const BUILDINGS = {
    ab1: {
      key: 'ab1',
      name: 'Academic Block - 1',
      short: 'AB-1',
      outdoorName: 'Academic Block - 1',
      exits: [
        { id: 'ab1_entry_w', label: 'Main Entrance (SW)', outdoorConnector: 'J_AB1_WEST' },
        { id: 'ab1_exit_ne', label: 'NE Exit',            outdoorConnector: 'R11_01' },
      ],
      getRooms: () => (window.AB1_ROOMS || []).concat(window.AB1_F1_ROOMS || []),
      findPath: (s, e, lo) => window.findIndoorPath ? window.findIndoorPath(s, e, lo) : null,
      fallbackOrigin: { x: 455.23, y: 40.43, z: 81.18 },
    },
    ab2: {
      key: 'ab2',
      name: 'Academic Block - 2',
      short: 'AB-2',
      outdoorName: 'Academic Block -2',
      exits: [
        { id: 'f0_lobby',  label: 'Ground Main Entry', outdoorConnector: 'J_AB2_WEST' },
        { id: 'f0_exit_n', label: 'Ground North Entry', outdoorConnector: 'R19_05' },
        { id: 'f0_exit_s', label: 'Ground South Exit',  outdoorConnector: 'J_AB2_PATH_S' },
        { id: 'exit_n',    label: 'F1 North Exit',      outdoorConnector: 'R19_05' },
        { id: 'exit_s',    label: 'F1 South Exit',      outdoorConnector: 'J_AB2_PATH_S' },
      ],
      getRooms: () => [].concat(
        window.AB2_F0_ROOMS || [],
        window.AB2_F1_ROOMS || [],
        window.AB2_F2_ROOMS || [],
        window.AB2_F3_ROOMS || []
      ),
      findPath: (s, e, lo) => window.findAB2Path ? window.findAB2Path(s, e, lo) : null,
      fallbackOrigin: { x: 206.8, y: 35.2, z: 124.1 },
    },
    dining: {
      key: 'dining',
      name: 'Dining Hall',
      short: 'Dining Hall',
      outdoorName: 'Dining Hall',
      exits: [
        { id: 'dh0_entry', label: 'Main Entrance', outdoorConnector: 'J_DINING_W' },
      ],
      getRooms: () => [].concat(
        window.DH_F0_ROOMS || [],
        window.DH_F1_ROOMS || [],
        window.DH_F2_ROOMS || []
      ),
      findPath: (s, e, lo) => window.findDHPath ? window.findDHPath(s, e, lo) : null,
      fallbackOrigin: { x: 120, y: 36, z: 185 },
    },
  };

  let activeCrossPlan = null;
  let crossWalk = {
    active: false,
    leg: 0, // 1 = source indoor, 2 = outdoor campus, 3 = dest indoor
    plan: null,
  };
  let isMinimized = false;

  // Value encoding: "in:ab1:ab1f1_105" | "out:Admin Block"
  function parseSelection(val) {
    if (!val) return null;
    if (val.startsWith('in:')) {
      const parts = val.split(':');
      return { kind: 'indoor', bldg: parts[1], roomId: parts.slice(2).join(':') };
    }
    if (val.startsWith('out:')) {
      return { kind: 'outdoor', name: val.slice(4) };
    }
    return null;
  }

  function findOutdoorNodeId(buildingName) {
    if (typeof graphNodes === 'undefined' || !graphNodes || !graphNodes.size) return null;
    const direct = `b_${buildingName}`;
    if (graphNodes.has(direct)) return direct;
    const targetNorm = String(buildingName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    for (const k of graphNodes.keys()) {
      if (!k.startsWith('b_')) continue;
      const kn = k.slice(2).toLowerCase().replace(/[^a-z0-9]/g, '');
      if (kn === targetNorm || kn.includes(targetNorm) || targetNorm.includes(kn)) return k;
    }
    return null;
  }

  function computeOutdoorLeg(fromName, toName, fromConn, toConn) {
    const startId = (fromConn && typeof graphNodes !== 'undefined' && graphNodes.has(fromConn))
      ? fromConn
      : findOutdoorNodeId(fromName);
    const endId = (toConn && typeof graphNodes !== 'undefined' && graphNodes.has(toConn))
      ? toConn
      : findOutdoorNodeId(toName);

    // Run real outdoor Dijkstra over graphNodes if loaded
    if (startId && endId && typeof graphNodes !== 'undefined' && graphNodes.size) {
      if (startId === endId) return { distance: 0, startId, endId, pathCount: 1, live: true };
      const dist = new Map(), visited = new Set(), prev = new Map();
      const pq = [{ id: startId, d: 0 }];
      graphNodes.forEach((_, id) => dist.set(id, Infinity));
      dist.set(startId, 0);
      while (pq.length) {
        pq.sort((a, b) => a.d - b.d);
        const { id: curr } = pq.shift();
        if (visited.has(curr)) continue;
        visited.add(curr);
        if (curr === endId) break;
        const node = graphNodes.get(curr);
        if (!node || !node.neighbors) continue;
        node.neighbors.forEach((w, nextId) => {
          if (visited.has(nextId)) return;
          if (nextId.startsWith('b_') && nextId !== endId) return;
          const cand = dist.get(curr) + w;
          if (cand < dist.get(nextId)) {
            dist.set(nextId, cand);
            prev.set(nextId, curr);
            pq.push({ id: nextId, d: cand });
          }
        });
      }
      if (dist.get(endId) < Infinity) {
        let count = 0, c = endId;
        while (c) { count++; c = prev.get(c); }
        return { distance: dist.get(endId), startId, endId, pathCount: count, live: true };
      }
    }

    // Fallback estimate using known building origins when GLB is not yet mounted
    const findOrigin = (nm) => {
      const b = Object.values(BUILDINGS).find((x) => x.outdoorName === nm || x.name === nm);
      return b ? b.fallbackOrigin : { x: 250, y: 35, z: 120 };
    };
    const a = findOrigin(fromName), b = findOrigin(toName);
    const est = Math.hypot(a.x - b.x, a.z - b.z);
    return { distance: est, startId: startId || `b_${fromName}`, endId: endId || `b_${toName}`, pathCount: 2, live: false };
  }

  function getRoomLabel(bldgKey, roomId) {
    const cfg = BUILDINGS[bldgKey];
    if (!cfg) return roomId;
    const r = cfg.getRooms().find((x) => x.id === roomId);
    if (!r) return roomId;
    const flr = r.floor === 0 ? 'G' : `F${r.floor}`;
    return `${flr} • ${r.label}`;
  }

  // =========================================================================
  // CORE 3-LEG PLANNER (Evaluates all exit/entrance pairs, picks shortest!)
  // =========================================================================
  function planCrossRoute(fromVal, toVal, liftOnly = false) {
    const src = parseSelection(fromVal);
    const dst = parseSelection(toVal);
    if (!src || !dst) return null;

    // Case 1: Same indoor building -> delegate directly
    if (src.kind === 'indoor' && dst.kind === 'indoor' && src.bldg === dst.bldg) {
      const cfg = BUILDINGS[src.bldg];
      const res = cfg.findPath(src.roomId, dst.roomId, liftOnly);
      if (!res) return null;
      return {
        mode: 'same_building',
        bldg: src.bldg,
        srcRoom: src.roomId,
        dstRoom: dst.roomId,
        liftOnly,
        totalDistance: res.distance,
        legs: [{
          num: 1, kind: 'indoor', bldg: src.bldg,
          title: `Inside ${cfg.short}`,
          fromId: src.roomId, toId: dst.roomId,
          detail: `${getRoomLabel(src.bldg, src.roomId)} → ${getRoomLabel(src.bldg, dst.roomId)}`,
          distance: res.distance,
          steps: res.path.length,
        }],
      };
    }

    // Case 2: Both outdoor landmarks -> delegate directly
    if (src.kind === 'outdoor' && dst.kind === 'outdoor') {
      const outRes = computeOutdoorLeg(src.name, dst.name, null, null);
      return {
        mode: 'outdoor_only',
        srcName: src.name,
        dstName: dst.name,
        totalDistance: outRes.distance,
        legs: [{
          num: 1, kind: 'outdoor',
          title: 'Outdoor Campus Walk',
          fromName: src.name, toName: dst.name,
          detail: `${src.name} → ${dst.name}`,
          distance: outRes.distance,
          steps: outRes.pathCount,
        }],
      };
    }

    // Case 3: Cross-Building Door-to-Door (Indoor -> Outdoor -> Indoor)
    if (src.kind === 'indoor' && dst.kind === 'indoor') {
      const sCfg = BUILDINGS[src.bldg];
      const dCfg = BUILDINGS[dst.bldg];
      let best = null;

      for (const sExit of sCfg.exits) {
        const leg1 = sCfg.findPath(src.roomId, sExit.id, liftOnly);
        if (!leg1) continue;
        for (const dEnt of dCfg.exits) {
          const leg3 = dCfg.findPath(dEnt.id, dst.roomId, liftOnly);
          if (!leg3) continue;
          const leg2 = computeOutdoorLeg(sCfg.outdoorName, dCfg.outdoorName, sExit.outdoorConnector, dEnt.outdoorConnector);
          const total = leg1.distance + leg2.distance + leg3.distance;
          if (!best || total < best.totalDistance) {
            best = {
              mode: 'cross_3leg',
              liftOnly,
              totalDistance: total,
              legs: [
                {
                  num: 1, kind: 'indoor', bldg: src.bldg,
                  title: `Inside ${sCfg.short}`,
                  fromId: src.roomId, toId: sExit.id,
                  exitLabel: sExit.label,
                  detail: `${getRoomLabel(src.bldg, src.roomId)} → Exit via ${sExit.label}`,
                  distance: leg1.distance,
                  steps: leg1.path.length,
                  path: leg1.path,
                  crossFloor: leg1.crossFloor,
                  connector: leg1.connector,
                },
                {
                  num: 2, kind: 'outdoor',
                  title: 'Outdoor Campus Walk',
                  fromName: sCfg.outdoorName, toName: dCfg.outdoorName,
                  fromConnector: sExit.outdoorConnector, toConnector: dEnt.outdoorConnector,
                  detail: `${sCfg.short} (${sExit.outdoorConnector}) → ${dCfg.short} (${dEnt.outdoorConnector})`,
                  distance: leg2.distance,
                  steps: leg2.pathCount,
                  live: leg2.live,
                },
                {
                  num: 3, kind: 'indoor', bldg: dst.bldg,
                  title: `Inside ${dCfg.short}`,
                  fromId: dEnt.id, toId: dst.roomId,
                  entryLabel: dEnt.label,
                  detail: `Enter via ${dEnt.label} → ${getRoomLabel(dst.bldg, dst.roomId)}`,
                  distance: leg3.distance,
                  steps: leg3.path.length,
                  path: leg3.path,
                  crossFloor: leg3.crossFloor,
                  connector: leg3.connector,
                },
              ],
            };
          }
        }
      }
      return best;
    }

    // Case 4: Indoor -> Outdoor OR Outdoor -> Indoor (2-leg mixed route)
    if (src.kind === 'indoor' && dst.kind === 'outdoor') {
      const sCfg = BUILDINGS[src.bldg];
      let best = null;
      for (const sExit of sCfg.exits) {
        const leg1 = sCfg.findPath(src.roomId, sExit.id, liftOnly);
        if (!leg1) continue;
        const leg2 = computeOutdoorLeg(sCfg.outdoorName, dst.name, sExit.outdoorConnector, null);
        const total = leg1.distance + leg2.distance;
        if (!best || total < best.totalDistance) {
          best = {
            mode: 'mixed_2leg',
            liftOnly,
            totalDistance: total,
            legs: [
              { num: 1, kind: 'indoor', bldg: src.bldg, title: `Inside ${sCfg.short}`, fromId: src.roomId, toId: sExit.id, detail: `${getRoomLabel(src.bldg, src.roomId)} → Exit via ${sExit.label}`, distance: leg1.distance, steps: leg1.path.length },
              { num: 2, kind: 'outdoor', title: 'Outdoor Campus Walk', fromName: sCfg.outdoorName, toName: dst.name, detail: `${sCfg.short} → ${dst.name}`, distance: leg2.distance, steps: leg2.pathCount },
            ],
          };
        }
      }
      return best;
    }

    if (src.kind === 'outdoor' && dst.kind === 'indoor') {
      const dCfg = BUILDINGS[dst.bldg];
      let best = null;
      for (const dEnt of dCfg.exits) {
        const leg2 = computeOutdoorLeg(src.name, dCfg.outdoorName, null, dEnt.outdoorConnector);
        const leg3 = dCfg.findPath(dEnt.id, dst.roomId, liftOnly);
        if (!leg3) continue;
        const total = leg2.distance + leg3.distance;
        if (!best || total < best.totalDistance) {
          best = {
            mode: 'mixed_2leg',
            liftOnly,
            totalDistance: total,
            legs: [
              { num: 1, kind: 'outdoor', title: 'Outdoor Campus Walk', fromName: src.name, toName: dCfg.outdoorName, detail: `${src.name} → ${dCfg.short}`, distance: leg2.distance, steps: leg2.pathCount },
              { num: 2, kind: 'indoor', bldg: dst.bldg, title: `Inside ${dCfg.short}`, fromId: dEnt.id, toId: dst.roomId, detail: `Enter via ${dEnt.label} → ${getRoomLabel(dst.bldg, dst.roomId)}`, distance: leg3.distance, steps: leg3.path.length },
            ],
          };
        }
      }
      return best;
    }

    return null;
  }

  // =========================================================================
  // VIEW A SINGLE LEG ON SCREEN
  // =========================================================================
  function setSelectValueFuzzy(selectId, targetName) {
    const sel = document.getElementById(selectId);
    if (!sel) return false;
    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const t = norm(targetName);
    for (let i = 0; i < sel.options.length; i++) {
      const optVal = sel.options[i].value.replace(/^b_/, '');
      if (norm(optVal) === t || norm(sel.options[i].textContent) === t) {
        sel.selectedIndex = i;
        return true;
      }
    }
    return false;
  }

  function viewLeg(leg, autoStartWalk = false) {
    if (!leg) return;
    if (leg.kind === 'indoor') {
      if (typeof window.stopRouteWalk === 'function') window.stopRouteWalk();
      if (typeof window.enterIndoorMode === 'function') window.enterIndoorMode(leg.bldg);
      const sSel = document.getElementById('indoor-start');
      const eSel = document.getElementById('indoor-end');
      const accEl = document.getElementById('indoor-accessible-toggle');
      if (accEl && activeCrossPlan && typeof activeCrossPlan.liftOnly === 'boolean') {
        accEl.checked = activeCrossPlan.liftOnly;
        accEl.dispatchEvent(new Event('change'));
      }
      if (sSel) sSel.value = leg.fromId;
      if (eSel) eSel.value = leg.toId;
      if (typeof window.computeIndoorRoute === 'function') window.computeIndoorRoute();
      if (autoStartWalk && typeof window.startIndoorWalk === 'function') {
        setTimeout(() => { if (crossWalk.active) window.startIndoorWalk(); }, 180);
      }
    } else if (leg.kind === 'outdoor') {
      // Strictly cancel indoor speech before entering silent outdoor leg!
      if (window.VoiceNav) window.VoiceNav.stopSession();
      if (typeof window.exitIndoorMode === 'function' && window.isIndoorMode) window.exitIndoorMode();
      setSelectValueFuzzy('start-select', leg.fromName);
      setSelectValueFuzzy('end-select', leg.toName);
      if (typeof computeDijkstraRoute === 'function') computeDijkstraRoute();
      if (autoStartWalk && typeof startRouteWalk === 'function') {
        setTimeout(() => { if (crossWalk.active) startRouteWalk(); }, 220);
      }
    }
  }

  // =========================================================================
  // SEAMLESS MULTI-LEG FULL WALK HANDOFF (Leg 1 -> Leg 2 Silent -> Leg 3)
  // =========================================================================
  function updateLegBadge(text) {
    const badge = document.getElementById('cross-leg-badge');
    const txt = document.getElementById('cross-leg-badge-text');
    if (!badge || !txt) return;
    if (!crossWalk.active || !text) {
      badge.classList.add('hidden');
      return;
    }
    txt.textContent = text;
    badge.classList.remove('hidden');
  }

  function runCrossWalkLeg(legIdx) {
    if (!crossWalk.active || !crossWalk.plan) return;
    const legs = crossWalk.plan.legs;
    if (legIdx >= legs.length) {
      const last = legs[legs.length - 1];
      stopCrossWalk();
      if (typeof showToast === 'function') showToast(`Arrived at ${last.title} destination!`);
      return;
    }
    crossWalk.leg = legIdx + 1;
    const leg = legs[legIdx];
    // Re-arm leg completion callback before starting each leg (ensures Leg 1 -> Leg 2 -> Leg 3 always chains cleanly!)
    if (leg.kind === 'indoor') {
      window._crossNavOnIndoorArrive = () => {
        if (!crossWalk.active) return;
        if (window.VoiceNav) window.VoiceNav.cancel();
        const nextIdx = crossWalk.leg;
        setTimeout(() => runCrossWalkLeg(nextIdx), 650);
      };
    } else {
      window._crossNavOnOutdoorArrive = () => {
        if (!crossWalk.active) return;
        const nextIdx = crossWalk.leg;
        setTimeout(() => runCrossWalkLeg(nextIdx), 450);
      };
    }
    const badgeText = leg.kind === 'outdoor'
      ? `Leg ${legIdx + 1}/${legs.length} • Campus Walk (Silent)`
      : `Leg ${legIdx + 1}/${legs.length} • ${leg.title}`;
    updateLegBadge(badgeText);
    viewLeg(leg, true);
  }

  function startCrossWalk() {
    if (!activeCrossPlan) computeAndRenderCrossRoute();
    if (!activeCrossPlan || !activeCrossPlan.legs.length) {
      if (typeof showToast === 'function') showToast('Select valid Start and Destination rooms.');
      return;
    }
    setPanelOpen(false);
    crossWalk.active = true;
    crossWalk.plan = activeCrossPlan;
    crossWalk.leg = 0;
    runCrossWalkLeg(0);
  }

  function stopCrossWalk() {
    crossWalk.active = false;
    crossWalk.plan = null;
    crossWalk.leg = 0;
    window._crossNavOnIndoorArrive = null;
    window._crossNavOnOutdoorArrive = null;
    if (window.VoiceNav) window.VoiceNav.stopSession();
    if (typeof window.stopIndoorWalk === 'function') window.stopIndoorWalk({ restoreCam: false, hideAvatar: true });
    if (typeof window.stopRouteWalk === 'function') window.stopRouteWalk();
    updateLegBadge('');
  }

  // =========================================================================
  // UI POPULATION, PANEL OPEN/MINIMIZE & ITINERARY RENDER
  // =========================================================================
  function populateCrossDropdowns() {
    const fSel = document.getElementById('cross-start');
    const tSel = document.getElementById('cross-end');
    if (!fSel || !tSel) return;

    const prevF = fSel.value, prevT = tSel.value;
    const groups = ['ab1', 'ab2', 'dining'].map((key) => {
      const cfg = BUILDINGS[key];
      const opts = cfg.getRooms().map((r) => {
        const tag = r.floor === 0 ? 'G' : `F${r.floor}`;
        return `<option value="in:${key}:${r.id}">${cfg.short} • ${tag} • ${r.icon} ${r.label}</option>`;
      }).join('');
      return `<optgroup label="${cfg.name}">${opts}</optgroup>`;
    });

    // Outdoor Campus Landmarks (from live buildingsList if loaded, otherwise default main campus blocks)
    const outNames = (typeof buildingsList !== 'undefined' && buildingsList.length)
      ? buildingsList.map((b) => b.name)
      : ['Admin Block', 'Main Entrance', 'Dining Hall', 'Academic Block - 1', 'Academic Block -2', 'Open Area Theatre', 'Football Ground', 'Anamudi Hostel', 'Manimala Hostel', 'Meenachil Hostel', 'Sahyadri Hostel'];
    const outOpts = outNames.map((n) => `<option value="out:${n}">🏛 ${n}</option>`).join('');
    groups.push(`<optgroup label="Outdoor Campus Landmarks">${outOpts}</optgroup>`);

    const html = groups.join('');
    fSel.innerHTML = html;
    tSel.innerHTML = html;

    // Default showcase route: AB-1 F1 AA 105 ECE Lab -> AB-2 F3 BC 306 Cyber Lab
    fSel.value = prevF || 'in:ab1:ab1f1_105';
    tSel.value = prevT || 'in:ab2:f3_cyber_lab';
    if (!fSel.value) fSel.value = 'in:ab1:ab1f1_105';
    if (!tSel.value) tSel.value = 'in:ab2:f3_cyber_lab';
  }

  function renderItinerary(plan) {
    const outEl = document.getElementById('cross-results');
    if (!outEl) return;
    if (!plan) {
      outEl.innerHTML = '<div class="text-xs text-rose-300 text-center py-2">No connected route found with current accessibility option.</div>';
      outEl.classList.remove('hidden');
      return;
    }

    const totalM = Math.round(plan.totalDistance);
    const estMin = Math.max(1, Math.round(totalM / 68));
    const cards = plan.legs.map((leg, i) => {
      const accent = leg.kind === 'outdoor'
        ? 'border-amber-400/35 bg-amber-500/10'
        : (leg.bldg === 'ab1' ? 'border-indigo-400/35 bg-indigo-500/10' : (leg.bldg === 'dining' ? 'border-orange-400/35 bg-orange-500/10' : 'border-cyan-400/35 bg-cyan-500/10'));
      const badgeColor = leg.kind === 'outdoor' ? 'text-amber-300' : (leg.bldg === 'ab1' ? 'text-indigo-300' : 'text-cyan-300');
      const icon = leg.kind === 'outdoor' ? '🚶' : '🏢';
      return `
        <div class="rounded-xl border ${accent} p-2.5 flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="text-[10px] font-bold uppercase tracking-wider ${badgeColor}">Leg ${i + 1}: ${icon} ${leg.title}</div>
            <div class="text-[11px] text-slate-100 mt-0.5 leading-snug">${leg.detail}</div>
            <div class="text-[10px] text-slate-300 mt-0.5 font-mono">${Math.round(leg.distance)} m • ${leg.steps} steps${leg.kind === 'outdoor' ? ' • Silent' : ''}</div>
          </div>
          <button type="button" data-view-leg="${i}" class="cross-view-leg shrink-0 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-cyan-500 hover:text-slate-950 text-[10px] font-bold text-slate-100 border border-white/15 transition">View Leg</button>
        </div>
      `;
    }).join('');

    outEl.innerHTML = `
      <div class="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-950/80 border border-white/10 text-[11px]">
        <span class="font-bold text-emerald-300">Total: ${totalM} m</span>
        <span class="font-bold text-cyan-300">~${estMin} min walk</span>
        <span class="text-slate-300">${plan.legs.length} ${plan.legs.length === 1 ? 'leg' : 'legs'}</span>
      </div>
      <div class="mt-2 space-y-2">${cards}</div>
    `;
    outEl.classList.remove('hidden');

    outEl.querySelectorAll('.cross-view-leg').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.viewLeg);
        if (plan.legs[idx]) {
          setPanelOpen(false);
          viewLeg(plan.legs[idx], false);
        }
      });
    });
  }

  function computeAndRenderCrossRoute() {
    const fSel = document.getElementById('cross-start');
    const tSel = document.getElementById('cross-end');
    const lo = Boolean(document.getElementById('cross-accessible')?.checked);
    if (!fSel || !tSel) return null;
    activeCrossPlan = planCrossRoute(fSel.value, tSel.value, lo);
    renderItinerary(activeCrossPlan);
    return activeCrossPlan;
  }

  function setPanelOpen(open) {
    const panel = document.getElementById('cross-nav-panel');
    if (!panel) return;
    if (open) {
      populateCrossDropdowns();
      isMinimized = false;
      panel.classList.remove('hidden', 'cross-minimized');
      const body = document.getElementById('cross-nav-body');
      const minBtn = document.getElementById('cross-btn-min');
      if (body) body.classList.remove('hidden');
      if (minBtn) minBtn.textContent = '— Minimize';
      computeAndRenderCrossRoute();
    } else {
      panel.classList.add('hidden');
    }
  }

  function bindCrossNavUI() {
    document.getElementById('btn-room-to-room')?.addEventListener('click', () => setPanelOpen(true));
    document.getElementById('btn-indoor-cross')?.addEventListener('click', () => setPanelOpen(true));
    document.getElementById('cross-btn-close')?.addEventListener('click', () => setPanelOpen(false));
    document.getElementById('cross-btn-min')?.addEventListener('click', (e) => {
      isMinimized = !isMinimized;
      document.getElementById('cross-nav-body')?.classList.toggle('hidden', isMinimized);
      e.currentTarget.textContent = isMinimized ? 'Expand ⤢' : '— Minimize';
    });
    document.getElementById('cross-btn-swap')?.addEventListener('click', () => {
      const f = document.getElementById('cross-start'), t = document.getElementById('cross-end');
      if (!f || !t) return;
      const tmp = f.value; f.value = t.value; t.value = tmp;
      computeAndRenderCrossRoute();
    });
    document.getElementById('cross-start')?.addEventListener('change', computeAndRenderCrossRoute);
    document.getElementById('cross-end')?.addEventListener('change', computeAndRenderCrossRoute);
    document.getElementById('cross-accessible')?.addEventListener('change', computeAndRenderCrossRoute);
    document.getElementById('cross-btn-show')?.addEventListener('click', () => {
      const plan = computeAndRenderCrossRoute();
      if (plan && plan.legs.length) {
        viewLeg(plan.legs[0], false);
        if (typeof showToast === 'function') showToast(`Showing Leg 1/${plan.legs.length}: ${plan.legs[0].title}`);
      }
    });
    document.getElementById('cross-btn-walk')?.addEventListener('click', startCrossWalk);
    document.getElementById('cross-leg-stop')?.addEventListener('click', () => {
      stopCrossWalk();
      if (typeof showToast === 'function') showToast('Cross-building walk stopped');
    });
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindCrossNavUI);
    else bindCrossNavUI();
  }

  window.CrossNav = {
    open: () => setPanelOpen(true),
    close: () => setPanelOpen(false),
    planCrossRoute,
    startCrossWalk,
    stopCrossWalk,
    viewLeg,
  };
})();
