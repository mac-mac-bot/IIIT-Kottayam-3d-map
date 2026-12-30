    // 5. EVENT LISTENERS
    function clearRoute() {
      while (routeGroup.children.length) routeGroup.remove(routeGroup.children[0]);
      routeCurve = null;
      routePulseMesh = null;
      const stats = document.getElementById('route-stats');
      if (stats) stats.classList.add('hidden');
    }

    function setLightingMode(night) {
      isNightMode = night;
      const btnDay = document.getElementById('btn-day');
      const btnNight = document.getElementById('btn-night');

      if (night) {
        if (!window.isIndoorMode) {
          scene.background = new THREE.Color('#060b19');
          if (scene.fog) scene.fog.color = new THREE.Color('#060b19');
          ambientLight.intensity = 0.35;
          sunLight.intensity = 0.45;
        }
        if (btnNight) btnNight.className = 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-500 text-white transition';
        if (btnDay) btnDay.className = 'px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-300 hover:bg-white/10 transition';
      } else {
        if (!window.isIndoorMode) {
          scene.background = new THREE.Color('#bae6fd');
          if (scene.fog) scene.fog.color = new THREE.Color('#e0f2fe');
          ambientLight.intensity = 0.75;
          sunLight.intensity = 1.6;
        }
        if (btnDay) btnDay.className = 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-500 text-slate-950 transition';
        if (btnNight) btnNight.className = 'px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-300 hover:bg-white/10 transition';
      }

      if (typeof windowMaterials !== 'undefined') {
        windowMaterials.forEach((m) => {
          m.emissiveIntensity = night ? 1.15 : 0.0;
        });
      }
      if (typeof gateSignMaterials !== 'undefined') {
        gateSignMaterials.forEach((m) => {
          m.emissiveIntensity = night ? 0.9 : 0.2;
        });
      }
      if (window.isIndoorMode && typeof syncIndoorLighting === 'function') {
        syncIndoorLighting();
      }
    }

    function togglePins() {
      showPins = !showPins;
      const btn = document.getElementById('btn-pins');
      if (btn) btn.textContent = `Pins: ${showPins ? 'ON' : 'OFF'}`;
    }

    // Routing controls
    document.getElementById('btn-route').onclick = computeDijkstraRoute;
    document.getElementById('start-select').onchange = computeDijkstraRoute;
    document.getElementById('end-select').onchange = computeDijkstraRoute;

    document.getElementById('btn-swap').onclick = () => {
      const startSel = document.getElementById('start-select');
      const endSel = document.getElementById('end-select');
      const prevStart = startSel.value;
      startSel.value = endSel.value;
      endSel.value = prevStart;
      computeDijkstraRoute();
    };

    document.getElementById('btn-clear-route').onclick = () => {
      clearRoute();
      showToast('Route cleared');
    };

    // Minimize / Expand left Dijkstra drawer
    document.getElementById('btn-drawer-toggle').onclick = (e) => {
      const body = document.getElementById('drawer-body');
      const btn = e.currentTarget;
      const isCollapsed = body.classList.toggle('hidden');
      btn.innerHTML = isCollapsed ? '+' : '&minus;';
      btn.setAttribute('aria-expanded', String(!isCollapsed));
      btn.title = isCollapsed ? 'Expand panel' : 'Minimize panel';
    };

    // Top bar controls
    document.getElementById('btn-reset').onclick = focusAllBuildings;
    document.getElementById('btn-top').onclick = focusTopDownView;
    const indoorAb2Btn = document.getElementById('btn-indoor-ab2');
    if (indoorAb2Btn) {
      indoorAb2Btn.onclick = () => {
        if (typeof stopRouteWalk === 'function') stopRouteWalk();
        if (typeof enterIndoorMode === 'function') enterIndoorMode('ab2');
      };
    }
    const indoorTopBtn = document.getElementById('btn-indoor-top');
    if (indoorTopBtn) {
      indoorTopBtn.onclick = () => {
        if (typeof stopRouteWalk === 'function') stopRouteWalk();
        if (typeof enterIndoorMode === 'function') enterIndoorMode('ab1');
      };
    }
    const indoorDiningBtn = document.getElementById('btn-indoor-dining');
    if (indoorDiningBtn) {
      indoorDiningBtn.onclick = () => {
        if (typeof stopRouteWalk === 'function') stopRouteWalk();
        if (typeof enterIndoorMode === 'function') enterIndoorMode('dining');
      };
    }

    document.getElementById('btn-decor').onclick = (e) => {
      decorGroup.visible = !decorGroup.visible;
      e.target.textContent = `Decor: ${decorGroup.visible ? 'ON' : 'OFF'}`;
      e.target.className = decorGroup.visible
        ? 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 transition'
        : 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/10 text-slate-300 border border-white/15 transition';
    };

    document.getElementById('btn-pins').onclick = togglePins;
    document.getElementById('btn-day').onclick = () => setLightingMode(false);
    document.getElementById('btn-night').onclick = () => setLightingMode(true);

    // Search & Zone Filter Chips
    document.getElementById('building-search').addEventListener('input', (e) => {
      setSearchFilter(e.target.value);
    });

    document.querySelectorAll('.zone-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        setZoneFilter(chip.dataset.zone);
      });
    });

    // Building Info Card controls
    document.getElementById('info-close').onclick = closeBuildingInfo;
    document.getElementById('info-route-btn').onclick = () => {
      if (!activeBuilding) return;
      const startSel = document.getElementById('start-select');
      const endSel = document.getElementById('end-select');
      const targetVal = `b_${activeBuilding.name}`;

      if (startSel.value === targetVal && buildingsList.length >= 2) {
        const alt = buildingsList.find((b) => `b_${b.name}` !== targetVal);
        if (alt) startSel.value = `b_${alt.name}`;
      }

      endSel.value = targetVal;
      computeDijkstraRoute();
      showToast(`Routing to ${activeBuilding.name}`);
    };
    const infoEnterBtn = document.getElementById('info-enter-btn');
    if (infoEnterBtn) {
      infoEnterBtn.onclick = () => {
        if (typeof stopRouteWalk === 'function') stopRouteWalk();
        const nm = (activeBuilding && activeBuilding.name) ? activeBuilding.name.toLowerCase() : '';
        const key = (nm.includes('dining') || nm.includes('mess')) ? 'dining' : (nm.includes('2') ? 'ab2' : 'ab1');
        if (typeof enterIndoorMode === 'function') enterIndoorMode(key);
      };
    }

    // Cancel camera glide when user grabs the scene manually
    controls.addEventListener('start', () => {
      camAnimPos = null;
      camAnimTarget = null;
    });

    // Keyboard shortcuts (ignored while typing inside input/select/textarea)
    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'select' || tag === 'textarea' || e.target.isContentEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      switch (e.key.toLowerCase()) {
        case 'r':
          if (window.isIndoorMode && typeof setIndoorFloor === 'function') {
            setIndoorFloor('both', true);
            showToast('Reset indoor view');
          } else {
            focusAllBuildings();
            showToast('Reset camera view');
          }
          break;
        case 't':
          if (!window.isIndoorMode) {
            focusTopDownView();
            showToast('Top-down view');
          }
          break;
        case 'd':
          setLightingMode(!isNightMode);
          showToast(isNightMode ? 'Night mode' : 'Day mode');
          break;
        case 'p':
          if (!window.isIndoorMode) {
            togglePins();
            showToast(`Pins: ${showPins ? 'ON' : 'OFF'}`);
          }
          break;
        case 'escape':
          if (window.isIndoorMode && typeof exitIndoorMode === 'function') {
            exitIndoorMode();
          } else {
            closeBuildingInfo();
          }
          break;
      }
    });

    // Custom .GLB file loader
    document.getElementById('glb-input').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      const loader = new THREE.GLTFLoader();
      const draco = new THREE.DRACOLoader();
      draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
      loader.setDRACOLoader(draco);
      loader.load(url, (gltf) => {
        mountCampusGLB(gltf.scene, file.name);
        URL.revokeObjectURL(url);
      });
    };

    window.onresize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
