    // 4. UI, PINS, FILTERING & INFO CARD
    let activeZone = 'All';
    let searchQuery = '';
    let activeBuilding = null;

    function matchesBuildingFilter(b) {
      const info = b.info || (typeof getBuildingInfo === 'function' ? getBuildingInfo(b.name) : { category: 'Campus', description: '' });
      const zoneOk = activeZone === 'All' || info.category.toLowerCase() === activeZone.toLowerCase();
      const q = searchQuery.trim().toLowerCase();
      const searchOk = !q ||
        b.name.toLowerCase().includes(q) ||
        (info.category || '').toLowerCase().includes(q) ||
        (info.description || '').toLowerCase().includes(q);
      return zoneOk && searchOk;
    }

    function applyBuildingFilters() {
      let visibleCount = 0;
      buildingsList.forEach((b) => {
        const visible = matchesBuildingFilter(b);
        b.isVisible = visible;
        if (b.btnEl) {
          b.btnEl.classList.toggle('hidden', !visible);
        }
        if (b.pinEl && !visible) {
          b.pinEl.style.display = 'none';
        }
        if (visible) visibleCount++;
      });

      const emptyMsg = document.getElementById('building-empty');
      if (emptyMsg) {
        emptyMsg.classList.toggle('hidden', visibleCount > 0 || buildingsList.length === 0);
      }

      // Update active styling on zone filter chips
      document.querySelectorAll('.zone-chip').forEach((chip) => {
        const isActive = chip.dataset.zone === activeZone;
        chip.className = isActive
          ? 'zone-chip px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap bg-cyan-500 text-slate-950 border border-cyan-400/50 shadow transition'
          : 'zone-chip px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap bg-slate-900/85 text-slate-200 hover:bg-white/15 border border-white/15 backdrop-blur-md shadow transition';
      });
    }

    function setZoneFilter(zone) {
      activeZone = zone || 'All';
      applyBuildingFilters();
    }

    function setSearchFilter(query) {
      searchQuery = query || '';
      applyBuildingFilters();
    }

    function openBuildingInfo(b) {
      if (!b) return;
      activeBuilding = b;
      const info = b.info || (typeof getBuildingInfo === 'function' ? getBuildingInfo(b.name) : {
        category: 'Campus',
        description: 'Campus building at IIIT Kottayam.',
        floors: 'Info unavailable',
        timings: 'Standard Campus Hours'
      });

      const card = document.getElementById('info-card');
      if (!card) return;

      document.getElementById('info-name').textContent = b.name;
      document.getElementById('info-category').textContent = info.category || 'Campus';
      document.getElementById('info-desc').textContent = info.description || '';
      document.getElementById('info-floors').textContent = info.floors || '—';
      document.getElementById('info-timings').textContent = info.timings || '—';

      const enterBtn = document.getElementById('info-enter-btn');
      if (enterBtn) {
        const lowerName = b.name.toLowerCase();
        const isAb1 = lowerName === 'academic block - 1';
        const isAb2 = lowerName === 'academic block -2';
        const isDining = lowerName.includes('dining hall') || lowerName === 'dining';
        const hasIndoor = isAb1 || isAb2 || isDining;
        enterBtn.classList.toggle('hidden', !hasIndoor);
        enterBtn.textContent = isDining
          ? 'Indoor View (Dining Hall)'
          : (isAb2 ? 'Enter Building (AB-2 Indoor)' : 'Enter Building (AB-1 Indoor)');
      }

      card.classList.remove('hidden');

      // Highlight the active bottom bar button
      buildingsList.forEach((item) => {
        if (!item.btnEl) return;
        const selected = item === b;
        item.btnEl.classList.toggle('border-cyan-400', selected);
        item.btnEl.classList.toggle('text-cyan-300', selected);
        item.btnEl.classList.toggle('border-white/15', !selected);
      });
    }

    function closeBuildingInfo() {
      activeBuilding = null;
      const card = document.getElementById('info-card');
      if (card) card.classList.add('hidden');
      buildingsList.forEach((item) => {
        if (!item.btnEl) return;
        item.btnEl.classList.remove('border-cyan-400', 'text-cyan-300');
        item.btnEl.classList.add('border-white/15');
      });
    }

    function populateUI() {
      const startSel = document.getElementById('start-select');
      const endSel = document.getElementById('end-select');
      const bar = document.getElementById('building-bar');

      startSel.innerHTML = '';
      endSel.innerHTML = '';
      bar.innerHTML = '';
      pinContainer.innerHTML = '';

      buildingsList.forEach((b) => {
        const val = `b_${b.name}`;
        b.info = typeof getBuildingInfo === 'function' ? getBuildingInfo(b.name) : null;
        b.isVisible = true;

        startSel.insertAdjacentHTML('beforeend', `<option value="${val}">${b.name}</option>`);
        endSel.insertAdjacentHTML('beforeend', `<option value="${val}">${b.name}</option>`);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'px-3.5 py-2 rounded-xl bg-slate-900/85 hover:bg-cyan-500 hover:text-slate-950 backdrop-blur-md border border-white/15 text-xs font-semibold whitespace-nowrap transition shadow-lg';
        btn.textContent = b.name;
        btn.onclick = () => flyToBuilding(b);
        b.btnEl = btn;
        bar.appendChild(btn);

        const pin = document.createElement('div');
        pin.className = 'campus-pin px-2.5 py-1 rounded-full bg-slate-900/85 text-white text-[11px] font-semibold border border-white/25 shadow-lg backdrop-blur-md whitespace-nowrap';
        pin.textContent = b.name;
        pin.onclick = () => flyToBuilding(b);
        b.pinEl = pin;
        pinContainer.appendChild(pin);
      });

      const emptyMsg = document.createElement('div');
      emptyMsg.id = 'building-empty';
      emptyMsg.className = 'hidden px-3.5 py-2 rounded-xl bg-slate-900/85 border border-white/10 text-xs text-slate-400 whitespace-nowrap';
      emptyMsg.textContent = 'No buildings match your filter.';
      bar.appendChild(emptyMsg);

      if (buildingsList.length >= 2) {
        startSel.selectedIndex = 0;
        endSel.selectedIndex = 1;
      }

      applyBuildingFilters();
    }

    function flyToBuilding(b) {
      if (!b) return;
      camAnimTarget = b.pos.clone();
      camAnimPos = b.pos.clone().add(new THREE.Vector3(55, 50, 55));
      openBuildingInfo(b);
    }

    function focusAllBuildings() {
      if (!buildingsList.length) return;
      const box = new THREE.Box3();
      buildingsList.forEach((b) => box.expandByPoint(b.pos));
      const center = box.getCenter(new THREE.Vector3());
      camAnimTarget = center.clone();
      camAnimPos = center.clone().add(new THREE.Vector3(160, 145, 190));
    }

    function focusTopDownView() {
      if (!buildingsList.length) return;
      const box = new THREE.Box3();
      buildingsList.forEach((b) => box.expandByPoint(b.pos));
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxSpan = Math.max(size.x, size.z, 180);
      camAnimTarget = center.clone();
      // Tiny Z offset avoids OrbitControls polar gimbal flip at exact 90deg overhead
      camAnimPos = center.clone().add(new THREE.Vector3(0, maxSpan * 1.45, 1));
    }

    function updatePins() {
      if (!showPins || window.isIndoorMode) {
        pinContainer.style.display = 'none';
        return;
      }
      pinContainer.style.display = 'block';
      buildingsList.forEach((b) => {
        if (!b.pinEl) return;
        if (b.isVisible === false) {
          b.pinEl.style.display = 'none';
          return;
        }
        const p = b.topPos.clone().project(camera);
        if (p.z > 1) {
          b.pinEl.style.display = 'none';
        } else {
          b.pinEl.style.display = 'block';
          b.pinEl.style.left = `${(p.x * 0.5 + 0.5) * window.innerWidth}px`;
          b.pinEl.style.top = `${(-p.y * 0.5 + 0.5) * window.innerHeight}px`;
        }
      });
    }

    // Mobile Bottom-Sheet Controls for Outdoor Drawer (<= 768px only; desktop untouched)
    function isMobileViewport() {
      return window.matchMedia && window.matchMedia('(max-width: 768px)').matches;
    }

    function updateOutdoorSheetSummary() {
      const sumEl = document.getElementById('outdoor-sheet-summary');
      if (!sumEl) return;
      const dist = document.getElementById('stat-dist')?.textContent || '';
      const time = document.getElementById('stat-time')?.textContent || '';
      const statsHidden = document.getElementById('route-stats')?.classList.contains('hidden');
      if (!statsHidden && dist && time) {
        sumEl.textContent = `${dist} • ${time} walk`;
      } else {
        sumEl.textContent = 'Campus Routing';
      }
    }

    function setOutdoorSheetCollapsed(collapsed) {
      const drawer = document.getElementById('nav-drawer');
      const label = document.getElementById('outdoor-sheet-toggle-label');
      if (!drawer) return;
      drawer.classList.toggle('sheet-collapsed', Boolean(collapsed));
      document.body.classList.toggle('outdoor-sheet-open', !collapsed && isMobileViewport());
      if (label) {
        const hasStats = !document.getElementById('route-stats')?.classList.contains('hidden');
        label.textContent = collapsed ? (hasStats ? 'Steps ▲' : 'Route ▲') : 'Hide ▼';
      }
      updateOutdoorSheetSummary();
    }

    function initOutdoorMobileSheet() {
      const handle = document.getElementById('outdoor-sheet-handle');
      const drawer = document.getElementById('nav-drawer');
      const routeBtn = document.getElementById('btn-route');
      if (!drawer) return;

      if (isMobileViewport()) {
        setOutdoorSheetCollapsed(true);
      } else {
        drawer.classList.remove('sheet-collapsed');
        document.body.classList.remove('outdoor-sheet-open');
      }

      if (handle) {
        handle.addEventListener('click', () => {
          setOutdoorSheetCollapsed(!drawer.classList.contains('sheet-collapsed'));
        });
      }

      if (routeBtn) {
        routeBtn.addEventListener('click', () => {
          setTimeout(() => {
            updateOutdoorSheetSummary();
            if (isMobileViewport()) setOutdoorSheetCollapsed(true);
          }, 60);
        });
      }

      window.addEventListener('resize', () => {
        if (!isMobileViewport()) {
          drawer.classList.remove('sheet-collapsed');
          document.body.classList.remove('outdoor-sheet-open');
        }
      });
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initOutdoorMobileSheet);
    } else {
      initOutdoorMobileSheet();
    }
