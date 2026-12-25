// Persistent group so all campus building entrances stay visible permanently
    let permanentEntrancesGroup = null;
    const placedEntrances = [];
    let entrancesBuiltForNodeCount = 0;

    // Multi-side building-to-road graph enhancement state
    const buildingIdSet = new Set();
    let graphEnhancedForNodeCount = 0;

    // Active destination gate info for facing the gate when Walk Route stops
    let activeEndGate = null;
    let walkWatcherBound = false;
    let walkMonitorActive = false;
    let gateFaceAnimId = null;

    function initEntrancesGroup() {
      if (!permanentEntrancesGroup && typeof scene !== 'undefined') {
        permanentEntrancesGroup = new THREE.Group();
        permanentEntrancesGroup.name = 'PermanentBuildingEntrances';
        scene.add(permanentEntrancesGroup);
      }
    }

    function normalizeKey(str) {
      return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    }

    // Format building IDs like "Academic_Block_-_2" -> "ACADEMIC BLOCK - 2"
    function formatBuildingLabel(raw) {
      if (!raw) return 'ENTRANCE';
      return String(raw)
        .replace(/_/g, ' ')
        .replace(/\s*-\s*/g, ' - ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();
    }

    // Create crisp canvas texture for the building name signboard above the gate
    function createSignTexture(buildingName) {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 200;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

      const text = formatBuildingLabel(buildingName);
      let fontSize = 66;
      ctx.font = `700 ${fontSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
      while (ctx.measureText(text).width > 920 && fontSize > 28) {
        fontSize -= 3;
        ctx.font = `700 ${fontSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
      }

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 4);

      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      return tex;
    }

    // Smoothly turn camera to face the destination gate & signboard when Walk Route stops
    function faceDestinationGate(gateInfo) {
      if (!gateInfo || typeof camera === 'undefined') return;
      if (gateFaceAnimId) cancelAnimationFrame(gateFaceAnimId);

      const startPos = camera.position.clone();
      const targetPos = gateInfo.doorPos.clone()
        .addScaledVector(gateInfo.normal, 10.5)
        .add(new THREE.Vector3(0, 3.6, 0));

      const lookTarget = gateInfo.doorPos.clone().add(new THREE.Vector3(0, 3.5, 0));
      const startLook = (typeof controls !== 'undefined' && controls && controls.target)
        ? controls.target.clone()
        : startPos.clone().add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(10));

      const duration = 650;
      const t0 = performance.now();

      function step(now) {
        const p = Math.min(1, (now - t0) / duration);
        const ease = 1 - Math.pow(1 - p, 3);

        camera.position.lerpVectors(startPos, targetPos, ease);
        if (typeof controls !== 'undefined' && controls && controls.target) {
          controls.target.lerpVectors(startLook, lookTarget, ease);
          controls.update();
        } else {
          camera.lookAt(lookTarget);
        }

        if (p < 1) {
          gateFaceAnimId = requestAnimationFrame(step);
        } else {
          gateFaceAnimId = null;
        }
      }

      gateFaceAnimId = requestAnimationFrame(step);
    }

    function setupWalkStopFaceGate() {
      if (walkWatcherBound) return;
      const walkBtn =
        document.getElementById('walkRouteBtn') ||
        document.getElementById('walk-route-btn') ||
        Array.from(document.querySelectorAll('button')).find((b) => /walk\s*route/i.test(b.textContent || ''));

      if (!walkBtn) return;
      walkWatcherBound = true;

      const cancelFaceAnim = () => {
        if (gateFaceAnimId) {
          cancelAnimationFrame(gateFaceAnimId);
          gateFaceAnimId = null;
        }
      };
      window.addEventListener('pointerdown', cancelFaceAnim, { passive: true });
      window.addEventListener('wheel', cancelFaceAnim, { passive: true });

      walkBtn.addEventListener('click', () => {
        if (!activeEndGate) return;

        setTimeout(() => {
          if (!activeEndGate || typeof camera === 'undefined') return;
          const label = (walkBtn.textContent || '').trim();
          const walkingNow = !/walk\s*route/i.test(label);

          if (!walkingNow) {
            walkMonitorActive = false;
            return;
          }

          if (walkMonitorActive) return;
          walkMonitorActive = true;

          let lastCamPos = camera.position.clone();
          let stillFrames = 0;

          function monitorWalk() {
            if (!walkMonitorActive || !activeEndGate) return;

            const currentLabel = (walkBtn.textContent || '').trim();
            const moved = camera.position.distanceTo(lastCamPos);
            lastCamPos.copy(camera.position);

            const nearDest = camera.position.distanceTo(activeEndGate.doorPos) < 26;
            const labelReset = /walk\s*route/i.test(currentLabel);

            if (moved < 0.015) stillFrames++;
            else stillFrames = 0;

            if (labelReset || (nearDest && stillFrames > 14)) {
              walkMonitorActive = false;
              if (nearDest) faceDestinationGate(activeEndGate);
              return;
            }

            requestAnimationFrame(monitorWalk);
          }

          requestAnimationFrame(monitorWalk);
        }, 120);
      });
    }

    // Helper 1: Collect only tall building meshes (skip roads, terrain, routeGroup, doors)
    function getBuildingMeshes() {
      const meshes = [];
      const skipNames = /terrain|ground|land|hill|road|path|walk|grass|sky|tree|lamp|solar|court|field|plinth/i;
      const box = new THREE.Box3();
      const size = new THREE.Vector3();

      scene.traverse((obj) => {
        if (!obj.isMesh || !obj.visible) return;
        let p = obj;
        while (p) {
          if (p === routeGroup || p === permanentEntrancesGroup) return;
          p = p.parent;
        }
        if (skipNames.test(obj.name || '')) return;

        box.setFromObject(obj);
        box.getSize(size);
        if (size.y < 3.0) return;

        meshes.push(obj);
      });
      return meshes;
    }

    function distToBoxXZ(p, box) {
      const dx = Math.max(box.min.x - p.x, 0, p.x - box.max.x);
      const dz = Math.max(box.min.z - p.z, 0, p.z - box.max.z);
      return Math.hypot(dx, dz);
    }

    function findMeshesForBuilding(bId, bPos, allBuildingMeshes) {
      const targetKey = normalizeKey(bId);
      const matched = [];

      for (const m of allBuildingMeshes) {
        let p = m;
        for (let depth = 0; depth < 3 && p; depth++) {
          if (p.name && normalizeKey(p.name) === targetKey) {
            matched.push(m);
            break;
          }
          p = p.parent;
        }
      }
      if (matched.length > 0) return matched;

      // Fallback: pick the building mesh whose footprint contains or is closest to bPos
      let bestMesh = null;
      let bestDist = Infinity;
      const box = new THREE.Box3();

      for (const m of allBuildingMeshes) {
        box.setFromObject(m);
        const d = distToBoxXZ(bPos, box);
        if (d < bestDist) {
          bestDist = d;
          bestMesh = m;
        }
      }
      return (bestMesh && bestDist < 12) ? [bestMesh] : [];
    }

    // Connect each building to nearby roads on ALL clear sides (N/E/S/W) so Dijkstra takes the true shortest path
    function enhanceCampusGraph() {
      if (typeof graphNodes === 'undefined' || !graphNodes || graphNodes.size === 0) return;
      const selectEl = document.getElementById('start-select');
      if (!selectEl || selectEl.options.length === 0) return;
      if (graphEnhancedForNodeCount === graphNodes.size && buildingIdSet.size > 0) return;

      buildingIdSet.clear();
      for (const opt of selectEl.options) {
        if (opt.value) buildingIdSet.add(opt.value);
      }

      const allBuildingMeshes = getBuildingMeshes();
      if (allBuildingMeshes.length === 0) return;

      // Collect all road vertices once
      const roadNodes = [];
      graphNodes.forEach((node, id) => {
        if (!buildingIdSet.has(id) && node && node.pos && node.neighbors && node.neighbors.size > 0) {
          roadNodes.push({ id, node });
        }
      });
      if (roadNodes.length === 0) return;

      const raycaster = new THREE.Raycaster();
      const skipOutdoor = /main.?entrance|football|basketball|ground/i;
      const maxConnectDist = 28; // connect roads passing within 28 units of any side of the building

      for (const bId of buildingIdSet) {
        if (skipOutdoor.test(bId)) continue;
        const bNode = graphNodes.get(bId);
        if (!bNode || !bNode.pos) continue;

        const ownMeshes = findMeshesForBuilding(bId, bNode.pos, allBuildingMeshes);
        if (ownMeshes.length === 0) continue;

        const ownSet = new Set(ownMeshes);
        const otherMeshes = allBuildingMeshes.filter((m) => !ownSet.has(m));

        const bBox = new THREE.Box3();
        ownMeshes.forEach((m) => bBox.expandByObject(m));
        const bCenter = new THREE.Vector3();
        bBox.getCenter(bCenter);

        // Group nearby road nodes into 8 angular sectors around the building
        const sectors = Array.from({ length: 8 }, () => []);
        for (const r of roadNodes) {
          const p = r.node.pos;
          const dXZ = distToBoxXZ(p, bBox);
          if (dXZ < 0.3 || dXZ > maxConnectDist) continue;
          if (Math.abs(p.y - bNode.pos.y) > 25) continue;

          const angle = Math.atan2(p.z - bCenter.z, p.x - bCenter.x);
          const sec = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 8) % 8;
          sectors[sec].push({ id: r.id, node: r.node, dXZ });
        }

        const chosenPositions = [];
        // Keep track of already connected neighbor positions
        bNode.neighbors.forEach((_, existingNbId) => {
          const nb = graphNodes.get(existingNbId);
          if (nb && nb.pos) chosenPositions.push(nb.pos.clone());
        });

        for (const list of sectors) {
          if (list.length === 0) continue;
          list.sort((a, b) => a.dXZ - b.dXZ);

          const tries = Math.min(5, list.length);
          for (let i = 0; i < tries; i++) {
            const cand = list[i];
            const rp = cand.node.pos;

            // Avoid clustering duplicate links right next to an existing one
            let tooClose = false;
            for (const cp of chosenPositions) {
              if (cp.distanceTo(rp) < 16) {
                tooClose = true;
                break;
              }
            }
            if (tooClose) continue;

            // Ensure no OTHER building blocks the line from this road node to this building
            const targetPt = new THREE.Vector3(
              THREE.MathUtils.clamp(rp.x, bBox.min.x, bBox.max.x),
              rp.y + 1.5,
              THREE.MathUtils.clamp(rp.z, bBox.min.z, bBox.max.z)
            );
            const origin = new THREE.Vector3(rp.x, rp.y + 1.5, rp.z);
            const dir = new THREE.Vector3().subVectors(targetPt, origin);
            const distToWall = dir.length();

            let blocked = false;
            if (distToWall > 0.5 && otherMeshes.length > 0) {
              raycaster.set(origin, dir.normalize());
              raycaster.near = 0.2;
              raycaster.far = distToWall - 0.3;
              const hits = raycaster.intersectObjects(otherMeshes, false);
              if (hits.length > 0) blocked = true;
            }
            if (blocked) continue;

            const weight = Math.max(2, cand.dXZ + 2);
            bNode.neighbors.set(cand.id, weight);
            cand.node.neighbors.set(bId, weight);
            chosenPositions.push(rp.clone());
            break;
          }
        }
      }

      graphEnhancedForNodeCount = graphNodes.size;
    }

    // Helper 2: Raycast from the ROAD toward the BUILDING to find the exact OUTER wall
    function findOuterWallPoint(pts, isStart, wallMeshes) {
      const raycaster = new THREE.Raycaster();
      const maxSteps = Math.min(12, pts.length - 1);

      for (let step = 1; step <= maxSteps; step++) {
        const outsideIdx = isStart ? step : (pts.length - 1 - step);
        const insideIdx = isStart ? (step - 1) : (pts.length - step);
        const outPt = pts[outsideIdx];
        const inPt = pts[insideIdx];

        const horizDir = new THREE.Vector3(inPt.x - outPt.x, 0, inPt.z - outPt.z);
        const segLen = horizDir.length();
        if (segLen < 0.05) continue;
        horizDir.normalize();

        const roadGroundY = outPt.y - 0.9;
        const midGroundY = ((outPt.y + inPt.y) * 0.5) - 0.9;
        const testYs = [
          roadGroundY + 1.8,
          roadGroundY + 3.8,
          midGroundY + 2.0,
          midGroundY + 5.0,
          roadGroundY + 0.6
        ];

        for (const ty of testYs) {
          const origin = new THREE.Vector3(outPt.x, ty, outPt.z);
          raycaster.set(origin, horizDir);
          raycaster.near = 0.05;
          raycaster.far = segLen + 0.5;

          const hits = raycaster.intersectObjects(wallMeshes, false);
          for (const hit of hits) {
            if (!hit.face) continue;

            const worldNormal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
            if (Math.abs(worldNormal.y) > 0.35) continue;

            worldNormal.y = 0;
            if (worldNormal.lengthSq() < 0.001) continue;
            worldNormal.normalize();

            if (worldNormal.dot(horizDir) > 0) worldNormal.negate();

            const frac = Math.min(1, hit.distance / segLen);
            const groundY = THREE.MathUtils.lerp(outPt.y, inPt.y, Math.min(0.4, frac)) - 0.9;

            const doorPos = new THREE.Vector3(hit.point.x, groundY, hit.point.z)
              .addScaledVector(worldNormal, 0.25);

            const routeStop = new THREE.Vector3(hit.point.x, groundY + 0.75, hit.point.z)
              .addScaledVector(worldNormal, 2.3);

            return { found: true, doorPos, normal: worldNormal, routeStop, keepIdx: outsideIdx };
          }
        }
      }

      const fallbackIdx = isStart ? 1 : (pts.length - 2);
      const roadPt = pts[fallbackIdx];
      const targetPt = isStart ? pts[0] : pts[pts.length - 1];
      const normal = new THREE.Vector3(roadPt.x - targetPt.x, 0, roadPt.z - targetPt.z);
      if (normal.lengthSq() < 0.001) normal.set(0, 0, 1);
      else normal.normalize();

      return {
        found: false,
        doorPos: new THREE.Vector3(roadPt.x, roadPt.y - 0.9, roadPt.z),
        normal,
        routeStop: roadPt.clone(),
        keepIdx: fallbackIdx
      };
    }

    // Helper 3: Modern architectural glass Building Entrance WITH Building Name Signboard
    function createBuildingEntrance(doorPos, outwardNormal, buildingName = 'ENTRANCE') {
      const entrance = new THREE.Group();

      const wallWhiteMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.65, metalness: 0.05 });
      const graniteMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.75, metalness: 0.08 });
      const stepTrimMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.7 });
      const metalMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7, roughness: 0.28 });

      // 1. Sleek Granite Steps
      const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.9, 2.5), stepTrimMat);
      basePlinth.position.set(0, -0.45, 0.9);
      const step1 = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.22, 2.3), graniteMat);
      step1.position.set(0, 0.11, 0.85);
      const step2 = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.22, 1.45), graniteMat);
      step2.position.set(0, 0.33, 0.45);
      entrance.add(basePlinth, step1, step2);

      // 2. Warm Interior Lobby Glow
      const lobbyMat = new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: '#fbbf24',
        emissiveIntensity: 0.45,
        roughness: 0.9
      });
      const lobbyBack = new THREE.Mesh(new THREE.BoxGeometry(3.8, 4.1, 0.14), lobbyMat);
      lobbyBack.position.set(0, 2.45, -0.02);
      entrance.add(lobbyBack);

      // 3. White Side Columns + Dark Aluminum Frame
      const leftCol = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.75, 0.65), wallWhiteMat);
      leftCol.position.set(-2.22, 2.55, 0.15);
      const rightCol = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.75, 0.65), wallWhiteMat);
      rightCol.position.set(2.22, 2.55, 0.15);

      const leftMullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.3, 0.28), metalMat);
      leftMullion.position.set(-1.94, 2.45, 0.15);
      const rightMullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.3, 0.28), metalMat);
      rightMullion.position.set(1.94, 2.45, 0.15);
      const topTransom = new THREE.Mesh(new THREE.BoxGeometry(4.02, 0.18, 0.3), metalMat);
      topTransom.position.set(0, 4.55, 0.15);
      entrance.add(leftCol, rightCol, leftMullion, rightMullion, topTransom);

      // 4. Tinted Blue-Glass Double Doors (slightly open)
      const glassMat = new THREE.MeshStandardMaterial({
        color: '#1e3a5f',
        emissive: '#38bdf8',
        emissiveIntensity: 0.12,
        metalness: 0.35,
        roughness: 0.08,
        transparent: true,
        opacity: 0.68
      });
      const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(1.55, 3.95, 0.08), glassMat);
      leftDoor.position.set(-1.28, 2.38, 0.45);
      leftDoor.rotation.y = 0.42;
      const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(1.55, 3.95, 0.08), glassMat);
      rightDoor.position.set(1.28, 2.38, 0.45);
      rightDoor.rotation.y = -0.42;
      entrance.add(leftDoor, rightDoor);

      // Brushed Steel Door Handles
      const handleMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.15 });
      const hLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 8), handleMat);
      hLeft.position.set(-0.68, 2.25, 0.78);
      const hRight = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 8), handleMat);
      hRight.position.set(0.68, 2.25, 0.78);
      entrance.add(hLeft, hRight);

      // 5. Cantilevered Glass & Aluminum Canopy Roof
      const canopyFrame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 2.2), metalMat);
      canopyFrame.position.set(0, 4.92, 1.0);
      const canopyGlass = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 0.06, 1.85),
        new THREE.MeshStandardMaterial({
          color: '#38bdf8',
          metalness: 0.2,
          roughness: 0.1,
          transparent: true,
          opacity: 0.35
        })
      );
      canopyGlass.position.set(0, 5.02, 1.0);

      const glowMat = new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        emissive: '#fef08a',
        emissiveIntensity: 0.6
      });
      const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.07, 0.08), glowMat);
      glowStrip.position.set(0, 4.86, 2.1);
      entrance.add(canopyFrame, canopyGlass, glowStrip);

      // 6. Building Name Signboard mounted right on top of the canopy facing outward
      const signBack = new THREE.Mesh(new THREE.BoxGeometry(5.45, 1.1, 0.16), metalMat);
      signBack.position.set(0, 5.56, 1.98);
      const signTex = createSignTexture(buildingName);
      const signFaceMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: '#ffffff',
        emissiveMap: signTex,
        emissiveIntensity: 0.55,
        roughness: 0.35
      });
      const signFace = new THREE.Mesh(new THREE.PlaneGeometry(5.32, 1.0), signFaceMat);
      signFace.position.set(0, 5.56, 2.07);
      entrance.add(signBack, signFace);

      // 7. Mini Architectural Planter Pots
      const potMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.75 });
      const bushMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 });
      [-2.65, 2.65].forEach((px) => {
        const pot = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 0.65), potMat);
        pot.position.set(px, 0.52, 1.35);
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10), bushMat);
        bush.position.set(px, 1.02, 1.35);
        entrance.add(pot, bush);
      });

      // 8. Subtle Ground Beacon Ring
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide
      });
      const floorRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.35, 28), ringMat);
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.set(0, 0.25, 2.45);
      floorRing.visible = false;
      entrance.add(floorRing);

      entrance.position.copy(doorPos);
      entrance.lookAt(doorPos.clone().add(outwardNormal));
      entrance.userData = { glowMat, glassMat, floorRing, ringMat, signFaceMat, buildingName: formatBuildingLabel(buildingName) };

      return entrance;
    }

    function updateEntranceSignLabel(entranceGroup, buildingName) {
      if (!entranceGroup || !entranceGroup.userData || !buildingName) return;
      const formatted = formatBuildingLabel(buildingName);
      if (entranceGroup.userData.buildingName === formatted) return;
      const { signFaceMat } = entranceGroup.userData;
      if (signFaceMat) {
        if (signFaceMat.map) signFaceMat.map.dispose();
        const newTex = createSignTexture(formatted);
        signFaceMat.map = newTex;
        signFaceMat.emissiveMap = newTex;
        signFaceMat.needsUpdate = true;
        entranceGroup.userData.buildingName = formatted;
      }
    }

    function setEntranceAccent(entranceGroup, activeHex = null) {
      if (!entranceGroup || !entranceGroup.userData) return;
      const { glowMat, glassMat, floorRing, ringMat } = entranceGroup.userData;

      if (!activeHex) {
        if (glowMat) {
          glowMat.color.set('#e2e8f0');
          glowMat.emissive.set('#fef08a');
          glowMat.emissiveIntensity = 0.6;
        }
        if (glassMat) {
          glassMat.emissive.set('#38bdf8');
          glassMat.emissiveIntensity = 0.12;
        }
        if (floorRing) floorRing.visible = false;
      } else {
        if (glowMat) {
          glowMat.color.set(activeHex);
          glowMat.emissive.set(activeHex);
          glowMat.emissiveIntensity = 2.4;
        }
        if (glassMat) {
          glassMat.emissive.set(activeHex);
          glassMat.emissiveIntensity = 0.4;
        }
        if (floorRing && ringMat) {
          ringMat.color.set(activeHex);
          floorRing.visible = true;
        }
      }
    }

    function ensurePermanentEntrance(doorPos, outwardNormal, buildingName = 'ENTRANCE', minSpacing = 12.0) {
      initEntrancesGroup();
      for (const item of placedEntrances) {
        if (item.pos.distanceTo(doorPos) < minSpacing) {
          if (buildingName && buildingName !== 'ENTRANCE') {
            updateEntranceSignLabel(item.group, buildingName);
          }
          return item.group;
        }
      }
      const door = createBuildingEntrance(doorPos, outwardNormal, buildingName);
      permanentEntrancesGroup.add(door);
      placedEntrances.push({ group: door, pos: doorPos.clone() });
      return door;
    }

    function getOutwardRoadPath(bId, firstNbId, maxHops = 10) {
      const bNode = graphNodes.get(bId);
      const firstNode = graphNodes.get(firstNbId);
      if (!bNode || !firstNode) return [];

      const path = [
        bNode.pos.clone().add(new THREE.Vector3(0, 0.9, 0)),
        firstNode.pos.clone().add(new THREE.Vector3(0, 0.9, 0))
      ];
      const visited = new Set([bId, firstNbId]);
      let currId = firstNbId;

      for (let i = 0; i < maxHops; i++) {
        const currNode = graphNodes.get(currId);
        if (!currNode) break;
        if (currNode.pos.distanceTo(bNode.pos) > 35) break;

        let bestNext = null;
        let bestDist = currNode.pos.distanceTo(bNode.pos);
        currNode.neighbors.forEach((_, nextId) => {
          if (visited.has(nextId) || buildingIdSet.has(nextId)) return;
          const nextNode = graphNodes.get(nextId);
          if (!nextNode) return;
          const d = nextNode.pos.distanceTo(bNode.pos);
          if (d > bestDist) {
            bestDist = d;
            bestNext = nextId;
          }
        });

        if (!bestNext) break;
        visited.add(bestNext);
        path.push(graphNodes.get(bestNext).pos.clone().add(new THREE.Vector3(0, 0.9, 0)));
        currId = bestNext;
      }
      return path;
    }

    // Place sleek permanent entrances with building name signboards on all campus buildings
    function buildAllCampusEntrances() {
      if (typeof graphNodes === 'undefined' || !graphNodes || graphNodes.size === 0) return;
      const selectEl = document.getElementById('start-select');
      if (!selectEl || selectEl.options.length === 0) return;

      enhanceCampusGraph();
      if (entrancesBuiltForNodeCount === graphNodes.size && placedEntrances.length > 0) return;

      initEntrancesGroup();
      while (permanentEntrancesGroup.children.length) {
        permanentEntrancesGroup.remove(permanentEntrancesGroup.children[0]);
      }
      placedEntrances.length = 0;

      const wallMeshes = getBuildingMeshes();
      if (wallMeshes.length === 0) return;

      const skipOutdoor = /main.?entrance|football|basketball|court|ground/i;

      for (const opt of selectEl.options) {
        const bId = opt.value;
        const label = opt.textContent || bId;
        if (!bId || skipOutdoor.test(label) || skipOutdoor.test(bId)) continue;

        const bNode = graphNodes.get(bId);
        if (!bNode || !bNode.neighbors) continue;

        bNode.neighbors.forEach((_, nbId) => {
          if (buildingIdSet.has(nbId)) return;
          const outPath = getOutwardRoadPath(bId, nbId, 10);
          if (outPath.length < 2) return;
          const info = findOuterWallPoint(outPath, true, wallMeshes);
          if (info.found) {
            ensurePermanentEntrance(info.doorPos, info.normal, label, 15.0);
          }
        });
      }

      entrancesBuiltForNodeCount = graphNodes.size;
      setupWalkStopFaceGate();
    }

    setInterval(() => {
      if (typeof graphNodes !== 'undefined' && graphNodes && graphNodes.size > 0) {
        if (graphNodes.size !== graphEnhancedForNodeCount) enhanceCampusGraph();
        if (graphNodes.size !== entrancesBuiltForNodeCount) buildAllCampusEntrances();
      }
      setupWalkStopFaceGate();
    }, 1000);

    // 3. DIJKSTRA SHORTEST PATH ALGORITHM
    function computeDijkstraRoute() {
      while (routeGroup.children.length) routeGroup.remove(routeGroup.children[0]);
      routeCurve = null;
      activeEndGate = null;
      walkMonitorActive = false;
      if (typeof setWalkRoutePoints === 'function') setWalkRoutePoints(null);

      enhanceCampusGraph();
      buildAllCampusEntrances();
      placedEntrances.forEach((item) => setEntranceAccent(item.group, null));

      const startSel = document.getElementById('start-select');
      const endSel = document.getElementById('end-select');
      const startId = startSel.value;
      const endId = endSel.value;
      if (!startId || !endId || startId === endId) return;

      const startLabel = startSel.options[startSel.selectedIndex]?.textContent || startId;
      const endLabel = endSel.options[endSel.selectedIndex]?.textContent || endId;

      const dist = new Map();
      const prev = new Map();
      const visited = new Set();
      const pq = [{ id: startId, d: 0 }];

      graphNodes.forEach((_, id) => dist.set(id, Infinity));
      dist.set(startId, 0);

      while (pq.length > 0) {
        pq.sort((a, b) => a.d - b.d);
        const { id: curr } = pq.shift();
        if (visited.has(curr)) continue;
        visited.add(curr);
        if (curr === endId) break;

        const node = graphNodes.get(curr);
        if (!node) continue;
        node.neighbors.forEach((w, nextId) => {
          if (visited.has(nextId)) return;
          // Never shortcut through an intermediate building
          if (buildingIdSet.has(nextId) && nextId !== endId) return;

          const cand = dist.get(curr) + w;
          if (cand < dist.get(nextId)) {
            dist.set(nextId, cand);
            prev.set(nextId, curr);
            pq.push({ id: nextId, d: cand });
          }
        });
      }

      if (dist.get(endId) === Infinity) {
        showToast('No road connection found between these two blocks.');
        return;
      }

      const pts = [];
      let curr = endId;
      while (curr) {
        const n = graphNodes.get(curr);
        pts.unshift(n.pos.clone().add(new THREE.Vector3(0, 0.9, 0)));
        curr = prev.get(curr);
      }

      if (pts.length >= 2) {
        const wallMeshes = getBuildingMeshes();
        const startInfo = findOuterWallPoint(pts, true, wallMeshes);
        const endInfo = findOuterWallPoint(pts, false, wallMeshes);

        let trimmedPts = [];
        if (startInfo.keepIdx <= endInfo.keepIdx) {
          trimmedPts.push(startInfo.routeStop);
          for (let i = startInfo.keepIdx; i <= endInfo.keepIdx; i++) {
            trimmedPts.push(pts[i]);
          }
          trimmedPts.push(endInfo.routeStop);
        } else {
          trimmedPts = [startInfo.routeStop, endInfo.routeStop];
        }

        const cleanPts = [trimmedPts[0]];
        for (let i = 1; i < trimmedPts.length; i++) {
          if (trimmedPts[i].distanceTo(cleanPts[cleanPts.length - 1]) > 0.3) {
            cleanPts.push(trimmedPts[i]);
          }
        }
        if (cleanPts.length < 2) cleanPts.push(endInfo.routeStop.clone());

        routeCurve = new THREE.CatmullRomCurve3(cleanPts, false, 'catmullrom', 0.15);

        // Build dedicated Walk Route points that approach & stop straight in front of the destination gate
        let walkPts = cleanPts;
        if (endInfo.found) {
          activeEndGate = { doorPos: endInfo.doorPos.clone(), normal: endInfo.normal.clone() };
          const frontApproach = endInfo.doorPos.clone()
            .addScaledVector(endInfo.normal, 12.0)
            .add(new THREE.Vector3(0, 0.75, 0));
          const frontStop = endInfo.doorPos.clone()
            .addScaledVector(endInfo.normal, 9.0)
            .add(new THREE.Vector3(0, 0.75, 0));

          walkPts = cleanPts.filter((p, idx) => idx === 0 || p.distanceTo(endInfo.doorPos) > 10.5);
          if (walkPts[walkPts.length - 1].distanceTo(frontApproach) > 1.0) walkPts.push(frontApproach);
          walkPts.push(frontStop);
        }

        if (typeof setWalkRoutePoints === 'function') setWalkRoutePoints(walkPts);
        setupWalkStopFaceGate();

        // Sleek glowing cyan route line
        const tubeGeo = new THREE.TubeGeometry(routeCurve, Math.max(64, cleanPts.length * 14), 0.55, 10, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: '#0ea5e9',
          emissive: '#38bdf8',
          emissiveIntensity: 1.9,
          roughness: 0.25
        });
        routeGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

        routePulseMesh = new THREE.Mesh(
          new THREE.SphereGeometry(1.3, 16, 16),
          new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#38bdf8', emissiveIntensity: 3.5 })
        );
        routeGroup.add(routePulseMesh);

        // Highlight active Start (Emerald) & Destination (Cyan) doors with building names
        if (startInfo.found) {
          const startDoor = ensurePermanentEntrance(startInfo.doorPos, startInfo.normal, startLabel, 10.0);
          setEntranceAccent(startDoor, '#10b981');
        }
        if (endInfo.found) {
          const endDoor = ensurePermanentEntrance(endInfo.doorPos, endInfo.normal, endLabel, 10.0);
          setEntranceAccent(endDoor, '#22d3ee');
        }

        // Compute real door-to-door route distance in meters
        let realMeters = 0;
        for (let i = 1; i < cleanPts.length; i++) {
          realMeters += cleanPts[i].distanceTo(cleanPts[i - 1]);
        }
        const meters = Math.max(1, Math.round(realMeters));

        document.getElementById('stat-dist').textContent = `${meters} m`;
        document.getElementById('stat-time').textContent = `${Math.max(1, Math.round(meters / 75))} min`;
        document.getElementById('stat-nodes').textContent = `${visited.size}`;
        document.getElementById('route-stats').classList.remove('hidden');
      }
    }

    // Remove missing Hostel_Rec_Court_1 & rename Hostel_Rec_Court_2 -> Hostel_Rec_Court_1
    (function setupHostelRecCourtFix() {
      const style = document.createElement('style');
      style.textContent = '[data-hidden-court1="1"] { display: none !important; }';
      document.head.appendChild(style);

      let fixing = false;

      function applyCourtFix() {
        if (fixing) return;
        fixing = true;
        try {
          ['start-select', 'end-select'].forEach((id) => {
            const sel = document.getElementById(id);
            if (!sel) return;
            Array.from(sel.options).forEach((opt) => {
              const txt = (opt.textContent || '').trim();
              if (txt === 'Hostel_Rec_Court_2' || txt === 'Hostel Rec Court 2') {
                opt.textContent = txt.includes('_') ? 'Hostel_Rec_Court_1' : 'Hostel Rec Court 1';
                opt.dataset.renamedCourt2 = '1';
              } else if (
                (txt === 'Hostel_Rec_Court_1' || txt === 'Hostel Rec Court 1') &&
                opt.dataset.renamedCourt2 !== '1'
              ) {
                opt.remove();
              }
            });
          });

          document.querySelectorAll('button, div, span, h1, h2, h3, h4, p').forEach((el) => {
            if (el.children.length > 0) return;
            const txt = (el.textContent || '').trim();

            if (txt === 'Hostel_Rec_Court_2' || txt === 'Hostel Rec Court 2') {
              el.textContent = txt.includes('_') ? 'Hostel_Rec_Court_1' : 'Hostel Rec Court 1';
              el.dataset.renamedCourt2 = '1';
            } else if (txt === 'Hostel_Rec_Court_1' || txt === 'Hostel Rec Court 1') {
              if (el.dataset.renamedCourt2 === '1') return;
              if (el.tagName === 'BUTTON') {
                el.remove();
              } else {
                el.dataset.hiddenCourt1 = '1';
              }
            } else if (el.dataset.renamedCourt2 === '1') {
              delete el.dataset.renamedCourt2;
            }
          });
        } finally {
          fixing = false;
        }
      }

      const observer = new MutationObserver(applyCourtFix);
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true
      });

      window.addEventListener('DOMContentLoaded', applyCourtFix);
      setTimeout(applyCourtFix, 500);
      setTimeout(applyCourtFix, 1500);
      applyCourtFix();
    })();
    // =========================================================================
    // CUSTOM 3D IIIT KOTTAYAM MAIN ENTRANCE GATE (Auto-placed at Main Entrance)
    // =========================================================================
    (function setupIIITKMainGate() {
      // Quick tweak settings (thevai na mattum maathikkonga)
      const GATE_SCALE = 1.0;          // Perusa venum na 1.25, chinnadha venum na 0.8
      const GATE_ROTATE_OFFSET = 0;    // Gate direction thiruppa Math.PI (180°) or Math.PI/2 (90°)

      let mainGateGroup = null;
      let builtForCount = 0;

      // 1. Central Black Granite Signboard Texture (Logo + Hindi, English, Malayalam in Gold)
      function createMainGateMonumentTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 1024;
        canvas.height = 420;
        const ctx = canvas.getContext('2d');

        // Polished black granite gradient
        const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
        bg.addColorStop(0, '#0b1120');
        bg.addColorStop(0.5, '#111827');
        bg.addColorStop(1, '#090d16');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Diamond IIIT Kottayam Emblem at top center
        ctx.save();
        ctx.translate(canvas.width / 2, 86);
        ctx.rotate(Math.PI / 4);
        const logoGrad = ctx.createLinearGradient(-34, -34, 34, 34);
        logoGrad.addColorStop(0, '#34d399');
        logoGrad.addColorStop(0.5, '#0ea5e9');
        logoGrad.addColorStop(1, '#1d4ed8');
        ctx.fillStyle = logoGrad;
        ctx.fillRect(-34, -34, 68, 68);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 3;
        ctx.strokeRect(-34, -34, 68, 68);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-13, -13, 26, 26);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-6, -6, 12, 12);
        ctx.restore();

        // Gold metallic lettering
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
        ctx.shadowBlur = 6;

        // Line 1: Hindi
        ctx.fillStyle = '#eab308';
        ctx.font = '700 42px "Nirmala UI", "Segoe UI", sans-serif';
        ctx.fillText('भारतीय सूचना प्रौद्योगिकी संस्थान कोट्टायम', canvas.width / 2, 186);

        // Line 2: English
        ctx.fillStyle = '#fde047';
        ctx.font = '700 37px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('Indian Institute of Information Technology, Kottayam', canvas.width / 2, 248);

        // Line 3: Malayalam
        ctx.fillStyle = '#eab308';
        ctx.font = '700 30px "Nirmala UI", "Kartika", sans-serif';
        ctx.fillText('ഇന്ത്യൻ ഇൻസ്റ്റിറ്റ്യൂട്ട് ഓഫ് ഇൻഫർമേഷൻ ടെക്നോളജി കോട്ടയം', canvas.width / 2, 310);

        const tex = new THREE.CanvasTexture(canvas);
        tex.needsUpdate = true;
        return tex;
      }

      // Helper: build a slanted cylindrical pillar connecting bottomPt to topPt
      function createSlantedPillar(bottomPt, topPt, radius, mat) {
        const dir = new THREE.Vector3().subVectors(topPt, bottomPt);
        const len = dir.length();
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.06, len, 14), mat);
        cyl.position.copy(bottomPt).addScaledVector(dir, 0.5);
        cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        cyl.castShadow = true;
        return cyl;
      }

      // Helper: compute exact point along the curved wing roof underside (t = 0 outer -> t = 1 inner peak)
      function getWingUndersidePt(side, t, zPos) {
        const u = 1 - t;
        const x = side * (u * u * 11.6 + 2 * u * t * 6.6 + t * t * 0.8);
        const y = u * u * 4.25 + 2 * u * t * 7.8 + t * t * 9.2 + 0.12;
        return new THREE.Vector3(x, y, zPos);
      }

      // 2. Construct the full 3D IIIT Kottayam Main Entrance Gate
      function createIIITKMainGateMesh() {
        const group = new THREE.Group();
        group.name = 'IIITK_Main_Entrance_Gate';

        const whiteRoofMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45, metalness: 0.15 });
        const roofTrimMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5, metalness: 0.4 });
        const orangePillarMat = new THREE.MeshStandardMaterial({ color: '#ea8c4a', roughness: 0.38, metalness: 0.25 });
        const graniteMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.22, metalness: 0.35 });
        const darkStoneMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.75, metalness: 0.1 });
        const redTowerMat = new THREE.MeshStandardMaterial({ color: '#a83b2d', roughness: 0.8 });
        const tileRoofMat = new THREE.MeshStandardMaterial({ color: '#4a2c2a', roughness: 0.85 });
        const bushGreenMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 });
        const shrubPurpleMat = new THREE.MeshStandardMaterial({ color: '#5b1e3b', roughness: 0.9 });

        // --- A. TWIN CURVED WHITE WING CANOPIES + SLANTED ORANGE V-PILLARS ---
        [-1, 1].forEach((side) => {
          const shape = new THREE.Shape();
          if (side === -1) {
            shape.moveTo(-11.6, 4.25);
            shape.quadraticCurveTo(-6.6, 7.8, -0.8, 9.2);
            shape.lineTo(-0.8, 9.65);
            shape.quadraticCurveTo(-6.6, 8.2, -11.6, 4.6);
          } else {
            shape.moveTo(0.8, 9.2);
            shape.quadraticCurveTo(6.6, 7.8, 11.6, 4.25);
            shape.lineTo(11.6, 4.6);
            shape.quadraticCurveTo(6.6, 8.2, 0.8, 9.65);
          }
          shape.closePath();

          const wingGeo = new THREE.ExtrudeGeometry(shape, {
            depth: 4.4,
            bevelEnabled: true,
            bevelThickness: 0.08,
            bevelSize: 0.08,
            bevelSegments: 2,
            curveSegments: 24
          });
          wingGeo.translate(0, 0, -2.2);

          const wingMesh = new THREE.Mesh(wingGeo, whiteRoofMat);
          wingMesh.castShadow = true;
          wingMesh.receiveShadow = true;
          group.add(wingMesh);

          // Underside structural ribs along the curved roof
          [0.18, 0.45, 0.72].forEach((t) => {
            const p = getWingUndersidePt(side, t, 0);
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 4.1), roofTrimMat);
            rib.position.set(p.x, p.y - 0.08, 0);
            group.add(rib);
          });

          // Slanted Orange V-Pillar Pairs (Inner pair beside monument + Outer pair outside road)
          [-1.35, 1.35].forEach((zBase) => {
            const zTop = zBase * 1.15;

            // Inner V-pair framing the central black granite monument
            const innerBase = new THREE.Vector3(side * 3.15, -1.2, zBase);
            group.add(createSlantedPillar(innerBase, getWingUndersidePt(side, 0.86, zTop), 0.24, orangePillarMat));
            group.add(createSlantedPillar(innerBase, getWingUndersidePt(side, 0.58, zTop), 0.24, orangePillarMat));

            // Outer V-pair outside the road carriageway
            const outerBase = new THREE.Vector3(side * 9.85, -1.2, zBase);
            group.add(createSlantedPillar(outerBase, getWingUndersidePt(side, 0.07, zTop), 0.24, orangePillarMat));
            group.add(createSlantedPillar(outerBase, getWingUndersidePt(side, 0.34, zTop), 0.24, orangePillarMat));

            // Concrete plinth footing at pillar bases (prevents floating on slopes)
            [3.15, 9.85].forEach((bx) => {
              const foot = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 1.1), darkStoneMat);
              foot.position.set(side * bx, -0.5, zBase);
              group.add(foot);
            });
          });
        });

        // --- B. CENTRAL BLACK GRANITE MONUMENT & PLANTER BED ---
        const monShape = new THREE.Shape();
        monShape.moveTo(-2.65, -1.0);
        monShape.lineTo(2.65, -1.0);
        monShape.lineTo(2.65, 2.05);
        monShape.quadraticCurveTo(0, 2.85, -2.65, 2.05);
        monShape.closePath();

        const monGeo = new THREE.ExtrudeGeometry(monShape, {
          depth: 0.72,
          bevelEnabled: true,
          bevelThickness: 0.05,
          bevelSize: 0.05,
          bevelSegments: 2,
          curveSegments: 20
        });
        monGeo.translate(0, 0, -0.36);
        const monument = new THREE.Mesh(monGeo, graniteMat);
        monument.castShadow = true;
        group.add(monument);

        // Front & Back Gold Lettering Sign Panels
        const monTex = createMainGateMonumentTexture();
        const monFaceMat = new THREE.MeshStandardMaterial({
          map: monTex,
          emissive: '#ffffff',
          emissiveMap: monTex,
          emissiveIntensity: 0.35,
          roughness: 0.25,
          metalness: 0.2
        });
        const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 1.95), monFaceMat);
        frontFace.position.set(0, 1.48, 0.42);
        const backFace = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 1.95), monFaceMat);
        backFace.position.set(0, 1.48, -0.42);
        backFace.rotation.y = Math.PI;
        group.add(frontFace, backFace);

        // Dark stepped stone planter box around monument base
        const planter = new THREE.Mesh(new THREE.BoxGeometry(6.3, 1.65, 2.55), darkStoneMat);
        planter.position.set(0, -0.22, 0.25);
        group.add(planter);

        // Two round trimmed green bushes flanking the monument
        [-2.35, 2.35].forEach((bx) => {
          const bush = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 12), bushGreenMat);
          bush.scale.set(1.05, 0.88, 1.0);
          bush.position.set(bx, 1.0, 0.95);
          group.add(bush);
        });

        // Low reddish-purple ornamental plants across planter front
        for (let sx = -1.65; sx <= 1.65; sx += 0.48) {
          const shrub = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), shrubPurpleMat);
          shrub.scale.set(1.2, 0.65, 1.1);
          shrub.position.set(sx, 0.72, 1.12);
          group.add(shrub);
        }

        // --- C. LEFT-SIDE TERRACOTTA RED SECURITY GUARD TOWER ---
        const towerGroup = new THREE.Group();
        towerGroup.position.set(-13.2, 0, 0.3);

        const towerBody = new THREE.Mesh(new THREE.BoxGeometry(2.5, 6.8, 2.5), redTowerMat);
        towerBody.position.set(0, 2.4, 0);
        towerGroup.add(towerBody);

        // White decorative cornice & trim band near top
        const whiteTrim = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.24, 2.7), whiteRoofMat);
        whiteTrim.position.set(0, 4.75, 0);
        const upperWindowFrame = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.45, 2.6), whiteRoofMat);
        upperWindowFrame.position.set(0, 3.6, 0);
        const upperWindowGlass = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 1.1, 2.66),
          new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.2, metalness: 0.4 })
        );
        upperWindowGlass.position.set(0, 3.6, 0);

        // Ground doorway cutout
        const guardDoor = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.15, 2.62), darkStoneMat);
        guardDoor.position.set(0, 1.08, 0);

        // Traditional Kerala sloped tiled roof + white eaves
        const eaves = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.22, 3.5), whiteRoofMat);
        eaves.position.set(0, 5.8, 0);
        const hipRoof = new THREE.Mesh(new THREE.ConeGeometry(2.55, 1.45, 4), tileRoofMat);
        hipRoof.position.set(0, 6.62, 0);
        hipRoof.rotation.y = Math.PI / 4;

        towerGroup.add(whiteTrim, upperWindowFrame, upperWindowGlass, guardDoor, eaves, hipRoof);

        // Small white IIITK direction board next to guard tower
        const poleMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.7, roughness: 0.3 });
        [-0.5, 0.5].forEach((px) => {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), poleMat);
          pole.position.set(px - 0.6, 1.0, 1.85);
          towerGroup.add(pole);
        });
        const miniBoard = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.95, 0.08), whiteRoofMat);
        miniBoard.position.set(-0.6, 1.7, 1.85);
        towerGroup.add(miniBoard);

        group.add(towerGroup);

        group.scale.setScalar(GATE_SCALE);
        return group;
      }

      // 3. Auto-find "Main Entrance" node and orient gate cleanly across the entry road
      function placeMainEntranceGate() {
        if (typeof scene === 'undefined' || typeof graphNodes === 'undefined' || !graphNodes || graphNodes.size === 0) return;
        const selectEl = document.getElementById('start-select');
        if (!selectEl || selectEl.options.length === 0) return;
        if (builtForCount === graphNodes.size && mainGateGroup) return;

        // Find the Main Entrance option & compute campus center
        let mainId = null;
        const campusCenter = new THREE.Vector3();
        let centerCount = 0;

        for (const opt of selectEl.options) {
          const id = opt.value;
          const label = opt.textContent || id;
          const n = graphNodes.get(id);
          if (n && n.pos) {
            if (/main.?entrance/i.test(label) || /main.?entrance/i.test(id)) {
              mainId = id;
            } else {
              campusCenter.add(n.pos);
              centerCount++;
            }
          }
        }
        if (!mainId) return;
        if (centerCount > 0) campusCenter.divideScalar(centerCount);

        const mainNode = graphNodes.get(mainId);
        if (!mainNode || !mainNode.pos) return;

        // Trace ~12 units along the road from Main Entrance to get exact road direction
        let roadDir = new THREE.Vector3().subVectors(campusCenter, mainNode.pos).setY(0);
        if (mainNode.neighbors && mainNode.neighbors.size > 0) {
          let bestDir = null;
          let bestAlign = -Infinity;
          const toCenter = roadDir.clone().normalize();

          mainNode.neighbors.forEach((_, nbId) => {
            const nb = graphNodes.get(nbId);
            if (!nb || !nb.pos) return;

            // Walk a few hops along the road for a smooth, accurate tangent
            let currId = nbId;
            const seen = new Set([mainId, nbId]);
            let farPos = nb.pos.clone();

            for (let step = 0; step < 8; step++) {
              const cn = graphNodes.get(currId);
              if (!cn || !cn.neighbors) break;
              let nextBest = null;
              let maxD = farPos.distanceTo(mainNode.pos);
              cn.neighbors.forEach((__, nid) => {
                if (seen.has(nid)) return;
                const nn = graphNodes.get(nid);
                if (!nn || !nn.pos) return;
                const d = nn.pos.distanceTo(mainNode.pos);
                if (d > maxD && d < 24) {
                  maxD = d;
                  nextBest = nid;
                }
              });
              if (!nextBest) break;
              seen.add(nextBest);
              farPos = graphNodes.get(nextBest).pos.clone();
              currId = nextBest;
            }

            const dVec = new THREE.Vector3().subVectors(farPos, mainNode.pos).setY(0);
            if (dVec.lengthSq() > 0.1) {
              dVec.normalize();
              const align = dVec.dot(toCenter);
              if (align > bestAlign) {
                bestAlign = align;
                bestDir = dVec;
              }
            }
          });

          if (bestDir) roadDir = bestDir;
        }

        if (roadDir.lengthSq() < 0.001) roadDir.set(0, 0, 1);
        else roadDir.normalize();

        // Outward vector faces visitors arriving from outside campus
        const outwardDir = roadDir.clone().negate();

        if (mainGateGroup) {
          scene.remove(mainGateGroup);
          mainGateGroup = null;
        }

        mainGateGroup = createIIITKMainGateMesh();
        mainGateGroup.position.copy(mainNode.pos);
        mainGateGroup.lookAt(mainNode.pos.clone().add(outwardDir));
        if (GATE_ROTATE_OFFSET !== 0) {
          mainGateGroup.rotateY(GATE_ROTATE_OFFSET);
        }

        scene.add(mainGateGroup);
        builtForCount = graphNodes.size;
      }

      setInterval(placeMainEntranceGate, 1000);
    })();
    // =========================================================================
    // REMOVE OLD ENTRANCE AT MAIN ENTRANCE (Keep only the new IIITK 3D Gate)
    // =========================================================================
    (function removeOldMainEntrance() {
      const keepNames = /terrain|ground|land|hill|road|path|walk|asphalt|pave|grass|sky|tree|palm|leaf|leaves|foliage|trunk|bush|plant|lamp|light|academic|admin|hostel|dining|bungalow|substation|theatre|court|field/i;
      const oldGateNames = /main.?entrance|entrance|gate|arch|security|guard|cabin|welcome/i;

      function isInsideGroup(obj, groupName) {
        let p = obj;
        while (p) {
          if (p.name === groupName) return true;
          p = p.parent;
        }
        return false;
      }

      function hasMatchingAncestorName(obj, regex) {
        let p = obj;
        for (let i = 0; i < 4 && p; i++) {
          if (p.name && regex.test(p.name)) return true;
          p = p.parent;
        }
        return false;
      }

      function hideOldEntrance() {
        if (typeof scene === 'undefined' || typeof graphNodes === 'undefined' || !graphNodes || graphNodes.size === 0) return;
        const selectEl = document.getElementById('start-select');
        if (!selectEl || selectEl.options.length === 0) return;

        // 1. Find Main Entrance position
        let mainPos = null;
        for (const opt of selectEl.options) {
          const id = opt.value;
          const label = opt.textContent || id;
          if (/main.?entrance/i.test(label) || /main.?entrance/i.test(id)) {
            const n = graphNodes.get(id);
            if (n && n.pos) {
              mainPos = n.pos;
              break;
            }
          }
        }
        if (!mainPos) return;

        // 2. Hide any small auto-generated glass doorway near Main Entrance
        if (typeof permanentEntrancesGroup !== 'undefined' && permanentEntrancesGroup) {
          permanentEntrancesGroup.children.forEach((door) => {
            if (door.position.distanceTo(mainPos) < 22) {
              door.visible = false;
            }
          });
        }

        // 3. Hide old entrance meshes at Main Entrance (without touching road, trees, or new gate)
        const box = new THREE.Box3();
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();

        scene.traverse((obj) => {
          if (!obj.isMesh || !obj.visible) return;
          if (isInsideGroup(obj, 'IIITK_Main_Entrance_Gate')) return;
          if (isInsideGroup(obj, 'PermanentBuildingEntrances')) return;

          let p = obj;
          while (p) {
            if (typeof routeGroup !== 'undefined' && p === routeGroup) return;
            p = p.parent;
          }

          if (hasMatchingAncestorName(obj, keepNames)) return;

          box.setFromObject(obj);
          box.getCenter(center);
          box.getSize(size);

          // Skip terrain/roads and flat ground markings
          if (size.x > 45 || size.z > 45 || size.y < 0.4) return;

          const distXZ = Math.hypot(center.x - mainPos.x, center.z - mainPos.z);
          const isNamedOldGate = hasMatchingAncestorName(obj, oldGateNames);

          if ((isNamedOldGate && distXZ < 35) || distXZ < 18) {
            obj.visible = false;
          }
        });
      }

      setInterval(hideOldEntrance, 1000);
    })();
 // =========================================================================
    // CUSTOM 3D IIITK ACADEMIC COMPLEX + JUNCTION WALKWAY & STEPS + OAT
    // =========================================================================
    (function setupIIITKAcademicComplexAndOAT() {
      // Quick tweak settings (thevai na mattum maathikkonga)
      const FLIP_FRONT_DIRECTION = false; // Buildings ulta-vaa thirumbi irundhaa true nu podunga
      const SHOW_FRONT_PLAZA = false;     // Grey front plaza venum na true nu maathunga
      const AB2_ADMIN_GAP = 13.5;         // AB2 & Admin naduvula steps/walkway gap
      const ADMIN_AB1_GAP = 15.0;         // Admin & AB1 naduvula green courtyard gap (innum venum na 18.0)
      const HEIGHT_SCALE = 0.92;          // Building height adjust panna
      const OAT_ROTATE_OFFSET = 0;        // Open Air Theatre angle thiruppa
      const OAT_SCALE = 1.0;              // Open Air Theatre size adjust panna

      let complexGroup = null;
      let oatGroup = null;
      let builtForCount = 0;

      function isInsideCustomBuild(obj) {
        let p = obj;
        while (p) {
          if (
            p.name === 'IIITK_Academic_Complex' ||
            p.name === 'IIITK_Open_Air_Theatre' ||
            p.name === 'IIITK_Main_Entrance_Gate' ||
            (typeof routeGroup !== 'undefined' && p === routeGroup) ||
            (typeof permanentEntrancesGroup !== 'undefined' && p === permanentEntrancesGroup)
          ) return true;
          p = p.parent;
        }
        return false;
      }

      // --- Procedural Textures ---
      function createWindowRowTexture(cols = 2, frameColor = '#1e293b') {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        const ctx = c.getContext('2d');

        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0, '#2a3d54');
        grad.addColorStop(0.5, '#172536');
        grad.addColorStop(1, '#223449');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 256, 256);

        ctx.fillStyle = 'rgba(186, 230, 253, 0.16)';
        ctx.fillRect(18, 18, 86, 220);

        ctx.strokeStyle = frameColor;
        ctx.lineWidth = 14;
        ctx.strokeRect(7, 7, 242, 242);
        ctx.lineWidth = 10;
        for (let i = 1; i < cols; i++) {
          const x = (256 / cols) * i;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, 256);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(0, 128);
        ctx.lineTo(256, 128);
        ctx.stroke();

        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      }

      function createAdminGlassTexture() {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 512;
        const ctx = c.getContext('2d');

        const g = ctx.createLinearGradient(0, 0, 0, 512);
        g.addColorStop(0, '#276a8c');
        g.addColorStop(0.5, '#1d5675');
        g.addColorStop(1, '#16455e');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 512, 512);

        ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
        ctx.beginPath();
        ctx.moveTo(0, 110);
        ctx.lineTo(512, 0);
        ctx.lineTo(512, 165);
        ctx.lineTo(0, 290);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(226, 232, 240, 0.6)';
        ctx.lineWidth = 5;
        for (let x = 64; x < 512; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, 512);
          ctx.stroke();
        }
        for (let y = 128; y < 512; y += 128) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(512, y);
          ctx.stroke();
        }

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.repeat.set(2, 1);
        tex.needsUpdate = true;
        return tex;
      }

      function createSkybridgeGlassTexture() {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 128;
        const ctx = c.getContext('2d');

        const g = ctx.createLinearGradient(0, 0, 0, 128);
        g.addColorStop(0, '#137c96');
        g.addColorStop(0.5, '#0e6278');
        g.addColorStop(1, '#0a4a5c');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 512, 128);

        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 7;
        for (let x = 0; x <= 512; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, 128);
          ctx.stroke();
        }
        ctx.lineWidth = 6;
        ctx.strokeRect(0, 3, 512, 122);

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.repeat.set(3, 1);
        tex.needsUpdate = true;
        return tex;
      }

      function createPlazaTileTexture() {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        const ctx = c.getContext('2d');

        ctx.fillStyle = '#aeb6bf';
        ctx.fillRect(0, 0, 256, 256);

        ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
        ctx.lineWidth = 2;
        for (let i = 0; i <= 256; i += 32) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, 256);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(256, i);
          ctx.stroke();
        }

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(6, 3);
        tex.needsUpdate = true;
        return tex;
      }

      // Helper: create a sloped/straight metal beam or handrail bar connecting two 3D points
      function createBeamBetween(p1, p2, radius, mat, name = 'IIITK_Skybridge_Walk') {
        const dir = new THREE.Vector3().subVectors(p2, p1);
        const len = dir.length();
        if (len < 0.05) return null;
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), mat);
        cyl.name = name;
        cyl.position.copy(p1).addScaledVector(dir, 0.5);
        cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        return cyl;
      }

      function findOriginalBlockMeshes(bId, bLabel, bNode, matchRegex) {
        const matched = new Set();
        const labelNorm = normalizeKey(bLabel);
        const idNorm = normalizeKey(bId);

        scene.traverse((obj) => {
          if (!obj.isMesh || !obj.visible || isInsideCustomBuild(obj)) return;
          let p = obj;
          for (let d = 0; d < 5 && p; d++) {
            const nm = p.name || '';
            if (nm) {
              const nn = normalizeKey(nm);
              if (
                matchRegex.test(nm) ||
                (labelNorm && (nn === labelNorm || nn.startsWith(labelNorm))) ||
                (idNorm && idNorm.length > 4 && (nn === idNorm || nn.startsWith(idNorm)))
              ) {
                matched.add(obj);
                break;
              }
            }
            p = p.parent;
          }
        });

        const allWalls = getBuildingMeshes();
        if (matched.size === 0 && bNode && bNode.neighbors && allWalls.length > 0) {
          bNode.neighbors.forEach((_, nbId) => {
            if (buildingIdSet.has(nbId)) return;
            const outPath = getOutwardRoadPath(bId, nbId, 10);
            if (outPath.length < 2) return;
            const info = findOuterWallPoint(outPath, true, allWalls);
            if (info.found && info.hitObject && !isInsideCustomBuild(info.hitObject)) {
              matched.add(info.hitObject);
            }
          });
        }

        if (matched.size === 0 && bNode && bNode.pos && allWalls.length > 0) {
          let best = null;
          let bestDist = Infinity;
          const box = new THREE.Box3();
          const size = new THREE.Vector3();
          for (const m of allWalls) {
            if (isInsideCustomBuild(m)) continue;
            box.setFromObject(m);
            box.getSize(size);
            if (size.x > 180 || size.z > 180) continue;
            const d = distToBoxXZ(bNode.pos, box);
            if (d < bestDist) {
              bestDist = d;
              best = m;
            }
          }
          if (best && bestDist < 22) matched.add(best);
        }

        if (matched.size > 0) {
          const baseBox = new THREE.Box3();
          matched.forEach((m) => baseBox.expandByObject(m));

          const ignoreOther = /terrain|ground|land|hill|road|path|walk|grass|sky|tree|palm|lamp|hostel|dining|bungalow|substation|theatre|court|field/i;
          const mBox = new THREE.Box3();
          const mCenter = new THREE.Vector3();
          const mSize = new THREE.Vector3();

          scene.traverse((obj) => {
            if (!obj.isMesh || !obj.visible || matched.has(obj) || isInsideCustomBuild(obj)) return;
            if (ignoreOther.test(obj.name || '')) return;
            mBox.setFromObject(obj);
            mBox.getCenter(mCenter);
            mBox.getSize(mSize);
            if (mSize.x > 150 || mSize.z > 150) return;

            if (
              mCenter.x >= baseBox.min.x + 1.0 && mCenter.x <= baseBox.max.x - 1.0 &&
              mCenter.z >= baseBox.min.z + 1.0 && mCenter.z <= baseBox.max.z - 1.0 &&
              mBox.max.y >= baseBox.min.y - 1.0 && mBox.min.y <= baseBox.max.y + 3.0
            ) {
              matched.add(obj);
            }
          });
        }

        return Array.from(matched);
      }

      function computeAlignedFootprint(meshes, sharedRight, sharedFront, bNode, scaleFactor = 0.84) {
        const pts = [];
        const v = new THREE.Vector3();
        let minY = Infinity;
        let maxY = -Infinity;

        meshes.forEach((m) => {
          m.updateWorldMatrix(true, false);
          const posAttr = m.geometry && m.geometry.attributes && m.geometry.attributes.position;
          if (!posAttr) return;
          const stride = Math.max(1, Math.floor(posAttr.count / 1200));
          for (let i = 0; i < posAttr.count; i += stride) {
            v.fromBufferAttribute(posAttr, i).applyMatrix4(m.matrixWorld);
            pts.push(v.clone());
            if (v.y < minY) minY = v.y;
            if (v.y > maxY) maxY = v.y;
          }
        });

        let roadY = null;
        if (bNode && bNode.neighbors && bNode.neighbors.size > 0) {
          let sumY = 0;
          let cnt = 0;
          bNode.neighbors.forEach((_, nbId) => {
            const nb = graphNodes.get(nbId);
            if (nb && nb.pos) { sumY += nb.pos.y; cnt++; }
          });
          if (cnt > 0) roadY = sumY / cnt;
        }
        if (roadY === null && bNode && bNode.pos) roadY = bNode.pos.y;

        if (pts.length < 4) {
          if (!bNode || !bNode.pos) return null;
          return {
            center: new THREE.Vector3(bNode.pos.x, roadY ?? bNode.pos.y, bNode.pos.z),
            frontNormal: sharedFront.clone(),
            rightAxis: sharedRight.clone(),
            width: 38,
            depth: 26,
            height: 14.0 * HEIGHT_SCALE
          };
        }

        let minU = Infinity, maxU = -Infinity;
        let minV = Infinity, maxV = -Infinity;
        pts.forEach((p) => {
          const pu = p.x * sharedRight.x + p.z * sharedRight.z;
          const pv = p.x * sharedFront.x + p.z * sharedFront.z;
          if (pu < minU) minU = pu;
          if (pu > maxU) maxU = pu;
          if (pv < minV) minV = pv;
          if (pv > maxV) maxV = pv;
        });

        const midU = (minU + maxU) * 0.5;
        const midV = (minV + maxV) * 0.5;
        const groundY = (roadY !== null)
          ? THREE.MathUtils.clamp(roadY, minY, maxY - 8.0)
          : minY;

        const center = new THREE.Vector3(
          sharedRight.x * midU + sharedFront.x * midV,
          groundY,
          sharedRight.z * midU + sharedFront.z * midV
        );

        return {
          center,
          frontNormal: sharedFront.clone(),
          rightAxis: sharedRight.clone(),
          width: Math.max(18, (maxU - minU) * scaleFactor),
          depth: Math.max(15, (maxV - minV) * scaleFactor),
          height: Math.max(11.0, (maxY - groundY) * HEIGHT_SCALE)
        };
      }

      function addWindowGrid(parent, xStart, xEnd, zFace, zSign, baseY, floorH, numFloors, winMat, gapSkipX = null, gapHalfW = 0) {
        const span = xEnd - xStart;
        if (span < 3.8) return;
        const count = Math.max(2, Math.round(span / 4.8));
        const step = span / count;
        const winW = Math.min(2.35, step * 0.52);
        const winH = Math.min(2.2, floorH * 0.52);

        for (let f = 0; f < numFloors; f++) {
          const cy = baseY + f * floorH + floorH * 0.54;
          for (let i = 0; i < count; i++) {
            const wx = xStart + (i + 0.5) * step;
            if (gapSkipX !== null && Math.abs(wx - gapSkipX) < gapHalfW) continue;
            const win = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), winMat);
            win.position.set(wx, cy, zFace + zSign * 0.08);
            if (zSign < 0) win.rotation.y = Math.PI;
            parent.add(win);
          }
        }
      }

      function addParapetRoof(parent, W, H, D, wallMat, roofMat) {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(W - 0.9, 0.25, D - 0.9), roofMat);
        deck.position.set(0, H + 0.08, 0);
        parent.add(deck);

        const pH = 0.72;
        const fP = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, pH, 0.48), wallMat);
        fP.position.set(0, H + pH * 0.5, D * 0.5 - 0.2);
        const bP = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, pH, 0.48), wallMat);
        bP.position.set(0, H + pH * 0.5, -D * 0.5 + 0.2);
        const lP = new THREE.Mesh(new THREE.BoxGeometry(0.48, pH, D), wallMat);
        lP.position.set(-W * 0.5 + 0.2, H + pH * 0.5, 0);
        const rP = new THREE.Mesh(new THREE.BoxGeometry(0.48, pH, D), wallMat);
        rP.position.set(W * 0.5 - 0.2, H + pH * 0.5, 0);
        parent.add(fP, bP, lP, rP);
      }

      // -----------------------------------------------------------------------
      // 1. ACADEMIC BLOCK 2
      // -----------------------------------------------------------------------
      function buildAcademicBlock2(fp, shared) {
        const g = new THREE.Group();
        g.name = 'IIITK_Academic_Block_2';
        const { width: W, height: H, depth: D } = fp;
        const numFloors = 3;
        const floorH = H / numFloors;

        const plinth = new THREE.Mesh(new THREE.BoxGeometry(W - 0.05, 10.0, D - 0.05), shared.plinthMat);
        plinth.position.set(0, -5.0, 0);
        g.add(plinth);

        const mainBody = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), shared.wallWhiteMat);
        mainBody.position.set(0, H * 0.5, 0);
        mainBody.castShadow = true;
        mainBody.receiveShadow = true;
        g.add(mainBody);

        addParapetRoof(g, W, H, D, shared.wallWhiteMat, shared.roofGreyMat);

        for (let f = 1; f < numFloors; f++) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.2, D + 0.2), shared.trimGreyMat);
          band.position.set(0, f * floorH, 0);
          g.add(band);
        }

        const stripeW = THREE.MathUtils.clamp(W * 0.095, 3.0, 5.2);
        const blueStripe = new THREE.Mesh(new THREE.BoxGeometry(stripeW, H - 0.2, 0.35), shared.cobaltBlueMat);
        blueStripe.position.set(0, H * 0.5, D * 0.5 + 0.05);
        g.add(blueStripe);

        addWindowGrid(g, -W * 0.5 + 1.4, W * 0.5 - 1.4, D * 0.5, 1, 0.15, floorH, numFloors, shared.winMat, 0, stripeW * 0.72);
        addWindowGrid(g, -W * 0.5 + 1.4, W * 0.5 - 1.4, -D * 0.5, -1, 0.15, floorH, numFloors, shared.winMat);

        [-1, 1].forEach((s) => {
          const sideX = s * (W * 0.5 + 0.08);
          const cnt = Math.max(2, Math.round((D - 2.4) / 4.8));
          const step = (D - 2.4) / cnt;
          const winW = Math.min(2.3, step * 0.52);
          const winH = Math.min(2.2, floorH * 0.52);
          for (let f = 0; f < numFloors; f++) {
            const cy = 0.15 + f * floorH + floorH * 0.54;
            for (let i = 0; i < cnt; i++) {
              const wz = -D * 0.5 + 1.2 + (i + 0.5) * step;
              const sw = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), shared.winMat);
              sw.position.set(sideX, cy, wz);
              sw.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
              g.add(sw);
            }
          }
        });

        g.position.copy(fp.center);
        g.lookAt(fp.center.clone().add(fp.frontNormal));
        return g;
      }

     // -----------------------------------------------------------------------
      // 2. ADMIN BLOCK (Auto-Leveled Flat Above Ground Slope + Front Pillars & Verandah)
      // -----------------------------------------------------------------------
      function buildAdminBlock(fp, shared) {
        const g = new THREE.Group();
        g.name = 'IIITK_Admin_Block';
        const { width: W, height: H, depth: D } = fp;

        // Building innum konjam mela venum na indha number-a increase pannunga (e.g. 0.5 or 1.0)
        const ADMIN_EXTRA_LIFT = 0.25;

        // Auto-level Admin Block to the highest grass point across its footprint so uphill side never sinks
        try {
          const terrainMeshes = [];
          const tBox = new THREE.Box3();
          const tSize = new THREE.Vector3();

          scene.traverse((obj) => {
            if (!obj.isMesh || !obj.visible || isInsideCustomBuild(obj)) return;
            let p = obj;
            while (p) {
              if (p.name && p.name.startsWith('IIITK_')) return;
              p = p.parent;
            }
            if (/tree|palm|leaf|leaves|foliage|trunk|bush|lamp|light|sky|building|block|hostel|dining|roof|wall/i.test(obj.name || '')) return;
            tBox.setFromObject(obj);
            tBox.getSize(tSize);
            if (tSize.x > 40 || tSize.z > 40) terrainMeshes.push(obj);
          });

          if (terrainMeshes.length > 0) {
            const rc = new THREE.Raycaster();
            const down = new THREE.Vector3(0, -1, 0);
            let maxHitY = -Infinity;

            const uFracs = [-0.49, -0.25, 0, 0.25, 0.49];
            const vOffsets = [-D * 0.35, 0, D * 0.5, D * 0.5 + 2.4];

            for (const uf of uFracs) {
              for (const vo of vOffsets) {
                const sx = fp.center.x + fp.rightAxis.x * (uf * W) + fp.frontNormal.x * vo;
                const sz = fp.center.z + fp.rightAxis.z * (uf * W) + fp.frontNormal.z * vo;
                rc.set(new THREE.Vector3(sx, fp.center.y + 25, sz), down);
                const hits = rc.intersectObjects(terrainMeshes, false);
                for (const h of hits) {
                  if (h.point.y >= fp.center.y - 6 && h.point.y <= fp.center.y + 8) {
                    if (h.point.y > maxHitY) maxHitY = h.point.y;
                    break;
                  }
                }
              }
            }

            if (maxHitY > -Infinity) {
              fp.center.y = maxHitY + ADMIN_EXTRA_LIFT;
            }
          }
        } catch (e) {
          console.warn('[Admin Block Auto-Level] fallback:', e);
        }

        // Open verandah gap between the front pillars and the recessed blue glass wall
        const colonnadeD = THREE.MathUtils.clamp(D * 0.16, 3.6, 5.2);
        const coreD = D - colonnadeD;
        const coreCenterZ = -colonnadeD * 0.5;
        const glassZ = D * 0.5 - colonnadeD;
        const pillarZ = D * 0.5 - 0.58;

        const glassH = H * 0.65;
        const fasciaH = H - glassH;

        // 1. Solid Concrete Foundation Plinth (extends cleanly under building & verandah so left side never floats)
        const foundationMat = new THREE.MeshStandardMaterial({ color: '#8b95a3', roughness: 0.88, metalness: 0.04 });
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.45, 12.0, D + 0.65), foundationMat);
        plinth.position.set(0, -5.98, 0.08);
        plinth.receiveShadow = true;
        g.add(plinth);

        // 2. Main Solid Building Core (recessed behind the front verandah)
        const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, coreD), shared.brightWhiteMat);
        body.position.set(0, H * 0.5, coreCenterZ);
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);

        // 3. Overhanging Upper White Fascia Box (projects forward over the freestanding pillars)
        const overhangD = colonnadeD + 0.35;
        const upperOverhang = new THREE.Mesh(
          new THREE.BoxGeometry(W + 0.25, fasciaH + 0.08, overhangD),
          shared.brightWhiteMat
        );
        upperOverhang.position.set(0, glassH + fasciaH * 0.5, glassZ + overhangD * 0.5 - 0.1);
        upperOverhang.castShadow = true;
        upperOverhang.receiveShadow = true;
        g.add(upperOverhang);

        const soffitMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.85, metalness: 0.04 });
        const soffit = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.14, colonnadeD + 0.1), soffitMat);
        soffit.position.set(0, glassH - 0.04, glassZ + colonnadeD * 0.5);
        g.add(soffit);

        // 4. Full Roof Slab + Perimeter Roof Safety Handrails
        const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, 0.4, D + 0.5), shared.adminRoofMat);
        roofSlab.position.set(0, H + 0.18, 0);
        g.add(roofSlab);

        const railTop = new THREE.Mesh(new THREE.BoxGeometry(W, 0.14, 0.14), shared.trimGreyMat);
        railTop.position.set(0, H + 0.98, D * 0.5 - 0.16);
        const railMid = new THREE.Mesh(new THREE.BoxGeometry(W, 0.08, 0.08), shared.trimGreyMat);
        railMid.position.set(0, H + 0.62, D * 0.5 - 0.16);
        g.add(railTop, railMid);

        const railPosts = Math.max(8, Math.round(W / 4.2));
        for (let i = 0; i <= railPosts; i++) {
          const rx = THREE.MathUtils.lerp(-W * 0.5 + 0.3, W * 0.5 - 0.3, i / railPosts);
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.12), shared.trimGreyMat);
          post.position.set(rx, H + 0.55, D * 0.5 - 0.16);
          g.add(post);
        }

        [-1, 1].forEach((side) => {
          const sx = side * (W * 0.5 - 0.16);
          const sTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, D), shared.trimGreyMat);
          sTop.position.set(sx, H + 0.98, 0);
          const sMid = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, D), shared.trimGreyMat);
          sMid.position.set(sx, H + 0.62, 0);
          g.add(sTop, sMid);
          const sPosts = Math.max(6, Math.round(D / 4.4));
          for (let i = 0; i <= sPosts; i++) {
            const rz = THREE.MathUtils.lerp(-D * 0.5 + 0.3, D * 0.5 - 0.3, i / sPosts);
            const sp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.12), shared.trimGreyMat);
            sp.position.set(sx, H + 0.55, rz);
            g.add(sp);
          }
        });

        // 5. Flat Front Verandah Floor Slab (sits level from left to right)
        const verandahFloor = new THREE.Mesh(
          new THREE.BoxGeometry(W + 0.5, 0.44, colonnadeD + 0.55),
          shared.brightWhiteMat
        );
        verandahFloor.position.set(0, 0.22, glassZ + colonnadeD * 0.5 + 0.12);
        verandahFloor.receiveShadow = true;
        g.add(verandahFloor);

        // 6. Recessed Blue Glass Curtain Wall + Center Double Doors
        const glassPlane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.8, glassH - 0.35), shared.adminGlassMat);
        glassPlane.position.set(0, glassH * 0.5 + 0.18, glassZ + 0.08);
        g.add(glassPlane);

        const doorW = THREE.MathUtils.clamp(W * 0.095, 3.2, 5.2);
        const doorOverlay = new THREE.Mesh(
          new THREE.PlaneGeometry(doorW, glassH * 0.45),
          new THREE.MeshStandardMaterial({ color: '#376f82', roughness: 0.28, metalness: 0.25 })
        );
        doorOverlay.position.set(0, glassH * 0.225 + 0.25, glassZ + 0.14);
        g.add(doorOverlay);

        // 7. 7 Freestanding Tall White Pillars standing cleanly IN FRONT of the glass wall
        const bays = 6;
        for (let i = 0; i <= bays; i++) {
          const cx = THREE.MathUtils.lerp(-W * 0.5 + 0.65, W * 0.5 - 0.65, i / bays);
          const colW = (i === 0 || i === bays) ? 1.1 : 0.88;
          const colD = 0.92;

          const col = new THREE.Mesh(
            new THREE.BoxGeometry(colW, glassH - 0.22, colD),
            shared.brightWhiteMat
          );
          col.position.set(cx, 0.44 + (glassH - 0.22) * 0.5, pillarZ);
          col.castShadow = true;
          col.receiveShadow = true;
          g.add(col);

          const colFoot = new THREE.Mesh(
            new THREE.BoxGeometry(colW + 0.18, 0.24, colD + 0.18),
            shared.trimGreyMat
          );
          colFoot.position.set(cx, 0.52, pillarZ);
          g.add(colFoot);
        }

        // 8. 3-Row Side Facade Windows
        const sideWinMat = new THREE.MeshStandardMaterial({ color: '#4c8ca3', roughness: 0.22, metalness: 0.3 });
        const sideFloors = 3;
        const sideFloorH = (H - 1.2) / sideFloors;
        [-1, 1].forEach((s) => {
          const sideX = s * (W * 0.5 + 0.09);
          const usableD = Math.max(6.0, coreD - 2.8);
          const cnt = Math.max(4, Math.round(usableD / 3.4));
          const step = usableD / cnt;
          const winW = Math.min(1.9, step * 0.55);
          const winH = Math.min(2.1, sideFloorH * 0.56);
          const zStart = -D * 0.5 + 1.4;
          for (let f = 0; f < sideFloors; f++) {
            const cy = 0.8 + f * sideFloorH + sideFloorH * 0.5;
            for (let i = 0; i < cnt; i++) {
              const wz = zStart + (i + 0.5) * step;
              const sw = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), sideWinMat);
              sw.position.set(sideX, cy, wz);
              sw.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
              g.add(sw);
            }
          }
        });

        const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(W - 3.0, glassH * 0.68), shared.adminGlassMat);
        backGlass.position.set(0, glassH * 0.54, -D * 0.5 - 0.1);
        backGlass.rotation.y = Math.PI;
        g.add(backGlass);

        // 9. 2 Oval Red-Flower Beds with Deep Planter Bases (level on both sides, never buried or floating)
        const curbMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 });
        const hedgeMat = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.9 });
        const redFlowerMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.75 });
        [-1, 1].forEach((side) => {
          const bedCx = side * (W * 0.28);
          const bedW = Math.max(6.0, W * 0.24);

          const bedRetainer = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.1, 4.5, 1.5), foundationMat);
          bedRetainer.name = 'IIITK_Admin_Flower_Plinth';
          bedRetainer.position.set(bedCx, -2.25, D * 0.5 + 2.0);
          g.add(bedRetainer);

          const bedCurb = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.3, 1.6), curbMat);
          bedCurb.name = 'IIITK_Admin_Flower_Plinth';
          bedCurb.position.set(bedCx, 0.15, D * 0.5 + 2.0);
          g.add(bedCurb);

          const dots = Math.max(5, Math.round(bedW / 1.4));
          for (let i = 0; i < dots; i++) {
            const fx = bedCx + THREE.MathUtils.lerp(-bedW * 0.42, bedW * 0.42, i / (dots - 1));
            const bush = new THREE.Mesh(new THREE.SphereGeometry(0.4, 7, 7), hedgeMat);
            bush.name = 'IIITK_Admin_Flower_Plinth';
            bush.scale.set(1.1, 0.6, 1.1);
            bush.position.set(fx, 0.35, D * 0.5 + 2.0);
            const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 7), redFlowerMat);
            bloom.name = 'IIITK_Admin_Flower_Plinth';
            bloom.position.set(fx, 0.6, D * 0.5 + 2.0);
            g.add(bush, bloom);
          }
        });

        g.position.copy(fp.center);
        g.lookAt(fp.center.clone().add(fp.frontNormal));
        return g;
      }
    // -----------------------------------------------------------------------
      // 3. ACADEMIC BLOCK 1 (Bigger Yellow Pillars & Portico, No Black Glass Tower)
      // -----------------------------------------------------------------------
      function buildAcademicBlock1(fp, adminCenter, shared) {
        const g = new THREE.Group();
        g.name = 'IIITK_Academic_Block_1';
        const { width: W, height: H, depth: D } = fp;
        const numFloors = 3;
        const floorH = H / numFloors;

        // Corner closer to Admin Block (-1 when Admin is on left of AB1)
        let cornerSign = -1;
        if (adminCenter) {
          const toAdmin = new THREE.Vector3().subVectors(adminCenter, fp.center).setY(0);
          cornerSign = toAdmin.dot(fp.rightAxis) >= 0 ? 1 : -1;
        }
        const dirR = -cornerSign;

        function makeMultiPaneWinTex() {
          const c = document.createElement('canvas');
          c.width = 256;
          c.height = 256;
          const ctx = c.getContext('2d');
          const gr = ctx.createLinearGradient(0, 0, 0, 256);
          gr.addColorStop(0, '#1e3044');
          gr.addColorStop(0.5, '#0c1520');
          gr.addColorStop(1, '#1a2a3c');
          ctx.fillStyle = gr;
          ctx.fillRect(0, 0, 256, 256);

          ctx.fillStyle = 'rgba(186, 230, 253, 0.16)';
          ctx.fillRect(14, 14, 72, 228);

          ctx.strokeStyle = '#070a0f';
          ctx.lineWidth = 14;
          ctx.strokeRect(7, 7, 242, 242);
          ctx.lineWidth = 10;
          [85, 171].forEach((x) => {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, 256);
            ctx.stroke();
          });
          ctx.beginPath();
          ctx.moveTo(0, 122);
          ctx.lineTo(256, 122);
          ctx.stroke();

          const tex = new THREE.CanvasTexture(c);
          tex.needsUpdate = true;
          return tex;
        }

        function makeCurbStripeTex() {
          const c = document.createElement('canvas');
          c.width = 256;
          c.height = 32;
          const ctx = c.getContext('2d');
          for (let i = 0; i < 8; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#64748b' : '#f1f5f9';
            ctx.fillRect(i * 32, 0, 32, 32);
          }
          const tex = new THREE.CanvasTexture(c);
          tex.wrapS = THREE.RepeatWrapping;
          tex.repeat.set(3, 1);
          tex.needsUpdate = true;
          return tex;
        }

        function makeBrownDomeTex() {
          const c = document.createElement('canvas');
          c.width = 512;
          c.height = 128;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#5c3c2c';
          ctx.fillRect(0, 0, 512, 128);
          ctx.strokeStyle = '#3d251a';
          ctx.lineWidth = 4;
          for (let x = 0; x < 512; x += 32) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, 128);
            ctx.stroke();
          }
          const tex = new THREE.CanvasTexture(c);
          tex.wrapS = THREE.RepeatWrapping;
          tex.needsUpdate = true;
          return tex;
        }

        const crispWhiteMat = new THREE.MeshStandardMaterial({ color: '#edf1f5', roughness: 0.68, metalness: 0.03 });
        const galleryGreyMat = new THREE.MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.84, metalness: 0.04 });
        const twinColMat = new THREE.MeshStandardMaterial({ color: '#b4bcc6', roughness: 0.72, metalness: 0.06 });
        const recessDarkMat = new THREE.MeshStandardMaterial({ color: '#333b45', roughness: 0.88 });
        const yellowPillarMat = new THREE.MeshStandardMaterial({ color: '#cfc476', roughness: 0.68, metalness: 0.06 });
        const domeBrownMat = new THREE.MeshStandardMaterial({ map: makeBrownDomeTex(), roughness: 0.76, metalness: 0.06 });
        const ab1WinMat = new THREE.MeshStandardMaterial({ map: makeMultiPaneWinTex(), roughness: 0.16, metalness: 0.38 });
        const curbMat = new THREE.MeshStandardMaterial({ map: makeCurbStripeTex(), roughness: 0.82 });
        const darkLobbyMat = new THREE.MeshStandardMaterial({ color: '#141a22', roughness: 0.28, metalness: 0.35 });

        // 1. Deep Ground Plinth + Main 3-Storey Crisp White Core
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(W - 0.05, 10.0, D - 0.05), shared.plinthMat);
        plinth.position.set(0, -5.0, 0);
        g.add(plinth);

        const mainBody = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), crispWhiteMat);
        mainBody.position.set(0, H * 0.5, 0);
        mainBody.castShadow = true;
        mainBody.receiveShadow = true;
        g.add(mainBody);

        addParapetRoof(g, W, H, D, crispWhiteMat, shared.roofGreyMat);

       // 2. FULL 360° CIRCULAR DOMED PORTICO (Bigger Portico Only — Main Building Untouched)
        const porchR = THREE.MathUtils.clamp(Math.min(W * 0.28, D * 0.46), 8.8, 12.0);
        const porchH = floorH * 1.42;
        const porchX = cornerSign * Math.max(0, W * 0.5 - porchR * 0.92);
        // Push full radius outside the front wall so 100% full circle is cleanly visible (zero wall clipping)
        const porchZ = D * 0.5 + porchR + 0.65;

        const porticoGroup = new THREE.Group();
        porticoGroup.name = 'IIITK_AB1_Portico_Plinth';
        porticoGroup.position.set(porchX, 0, porchZ);

        // Smooth full-circle paved base pad
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(porchR + 0.7, porchR + 1.0, 6.8, 56), shared.plinthMat);
        pad.name = 'IIITK_AB1_Portico_Plinth';
        pad.position.set(0, -3.35, 0);
        porticoGroup.add(pad);

        // Smooth full-circle white ring fascia beam
        const ringBeam = new THREE.Mesh(new THREE.CylinderGeometry(porchR, porchR, 1.38, 56), crispWhiteMat);
        ringBeam.position.set(0, porchH, 0);
        ringBeam.castShadow = true;
        porticoGroup.add(ringBeam);

        // Warm underside ceiling soffit
        const soffit = new THREE.Mesh(
          new THREE.CylinderGeometry(porchR - 0.45, porchR - 0.45, 0.14, 48),
          new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#fef3c7', emissiveIntensity: 0.22, roughness: 0.9 })
        );
        soffit.position.set(0, porchH - 0.64, 0);
        porticoGroup.add(soffit);

        // Smooth full-circle brown ribbed conical dome + white apex cap
        const coneH = porchR * 0.36;
        const brownCone = new THREE.Mesh(new THREE.ConeGeometry(porchR * 0.96, coneH, 48), domeBrownMat);
        brownCone.position.set(0, porchH + 0.66 + coneH * 0.5, 0);
        brownCone.castShadow = true;
        porticoGroup.add(brownCone);

        const whiteApexCap = new THREE.Mesh(new THREE.ConeGeometry(porchR * 0.22, coneH * 0.26, 36), crispWhiteMat);
        whiteApexCap.position.set(0, porchH + 0.66 + coneH * 0.88, 0);
        porticoGroup.add(whiteApexCap);

        // 8 Big, Thick Yellow Pillars evenly spaced around the ENTIRE 360° circle
        // (offset by PI/8 so front & building doorway stay open)
        const pillarCount = 8;
        for (let i = 0; i < pillarCount; i++) {
          const ang = (i / pillarCount) * Math.PI * 2 + Math.PI / pillarCount;
          const px = Math.cos(ang) * (porchR * 0.80);
          const pz = Math.sin(ang) * (porchR * 0.80);

          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.94, porchH, 20), yellowPillarMat);
          col.position.set(px, porchH * 0.5, pz);
          col.castShadow = true;
          porticoGroup.add(col);

          const curbBase = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.24, 0.48, 20), curbMat);
          curbBase.name = 'IIITK_AB1_Portico_Plinth';
          curbBase.position.set(px, 0.24, pz);
          porticoGroup.add(curbBase);
        }

        // Main lobby entrance door on the building wall right behind the full circle
        const mainEntryDoor = new THREE.Mesh(
          new THREE.BoxGeometry(Math.min(5.2, porchR * 0.58), floorH * 0.88, 0.45),
          darkLobbyMat
        );
        mainEntryDoor.position.set(porchX, floorH * 0.44, D * 0.5 + 0.16);
        g.add(mainEntryDoor);
        g.add(porticoGroup);
       

        // 4. CONTINUOUS 3-STOREY FRONT FACADE (Seamless without black glass tower)
        const xMin = -W * 0.5 + 0.4;
        const xMax = W * 0.5 - 0.4;
        const span = xMax - xMin;
        const midX = 0;
        const zFace = D * 0.5;

        const topFloorY = 2 * floorH;
        const topBacking = new THREE.Mesh(new THREE.BoxGeometry(span, floorH * 0.78, 0.28), galleryGreyMat);
        topBacking.position.set(midX, topFloorY + floorH * 0.52, zFace - 0.04);
        g.add(topBacking);

        [1, 2, 3].forEach((fIdx) => {
          const bandH = fIdx === 3 ? 0.95 : 0.48;
          const bandY = fIdx === 3 ? (H - bandH * 0.25) : (fIdx * floorH);
          const band = new THREE.Mesh(new THREE.BoxGeometry(span + 0.25, bandH, 0.75), crispWhiteMat);
          band.position.set(midX, bandY, zFace + 0.26);
          g.add(band);
        });

        const bayCount = Math.max(4, Math.round(span / 4.4));
        const bayW = span / bayCount;
        const winW = Math.min(2.75, bayW * 0.64);
        const winH = floorH * 0.66;
        const recessBayIdx = bayCount >= 4 ? Math.floor(bayCount * (dirR > 0 ? 0.68 : 0.32)) : -1;

        for (let b = 0; b < bayCount; b++) {
          const bx = xMin + (b + 0.5) * bayW;
          const topWin = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), ab1WinMat);
          topWin.position.set(bx, topFloorY + floorH * 0.52, zFace + 0.14);
          g.add(topWin);
        }
        for (let b = 0; b <= bayCount; b++) {
          const px = xMin + b * bayW;
          const pier = new THREE.Mesh(new THREE.BoxGeometry(0.52, floorH * 0.88, 0.75), crispWhiteMat);
          pier.position.set(px, topFloorY + floorH * 0.5, zFace + 0.28);
          g.add(pier);
        }

        for (let b = 0; b < bayCount; b++) {
          const bx = xMin + (b + 0.5) * bayW;

          if (b === recessBayIdx) {
            const slotW = bayW * 0.86;
            const slotH = floorH * 2.02;

            const darkSlot = new THREE.Mesh(new THREE.BoxGeometry(slotW * 0.58, slotH, 0.42), recessDarkMat);
            darkSlot.position.set(bx, slotH * 0.5, zFace + 0.02);
            g.add(darkSlot);

            const innerDoor = new THREE.Mesh(new THREE.PlaneGeometry(slotW * 0.42, slotH * 0.86), darkLobbyMat);
            innerDoor.position.set(bx, slotH * 0.44, zFace + 0.24);
            g.add(innerDoor);

            [-1, 1].forEach((side) => {
              const outerFrame = new THREE.Mesh(new THREE.BoxGeometry(0.55, slotH, 0.92), crispWhiteMat);
              outerFrame.position.set(bx + side * (slotW * 0.48), slotH * 0.5, zFace + 0.34);
              const innerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, slotH - 0.1, 14), twinColMat);
              innerCol.position.set(bx + side * (slotW * 0.26), slotH * 0.5, zFace + 0.42);
              innerCol.castShadow = true;
              g.add(outerFrame, innerCol);
            });
          } else {
            for (let f = 0; f < 2; f++) {
              const wy = f * floorH + floorH * 0.52;
              const wMesh = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), ab1WinMat);
              wMesh.position.set(bx, wy, zFace + 0.1);
              g.add(wMesh);
            }
          }
        }

        for (let b = 0; b <= bayCount; b++) {
          const px = xMin + b * bayW;
          const pier = new THREE.Mesh(new THREE.BoxGeometry(0.56, floorH * 2.02, 0.72), crispWhiteMat);
          pier.position.set(px, floorH, zFace + 0.26);
          g.add(pier);
        }

        // Front striped planter cleanly placed beside the bigger portico (no overlap)
        const bedStart = porchX + dirR * (porchR + 1.4);
        const bedEnd = dirR * (W * 0.5 - 1.0);
        const bedSpan = (bedEnd - bedStart) * dirR;
        if (bedSpan > 6.0) {
          const bedMid = (bedStart + bedEnd) * 0.5;
          const bedW = Math.min(bedSpan * 0.86, 18.0);
          const bedCurb = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.32, 2.2), curbMat);
          bedCurb.name = 'IIITK_AB1_Planter_Plinth';
          bedCurb.position.set(bedMid, 0.16, zFace + 1.45);
          const soil = new THREE.Mesh(
            new THREE.BoxGeometry(bedW - 0.4, 0.26, 1.8),
            new THREE.MeshStandardMaterial({ color: '#9a7b52', roughness: 0.95 })
          );
          soil.name = 'IIITK_AB1_Planter_Plinth';
          soil.position.set(bedMid, 0.22, zFace + 1.45);
          g.add(bedCurb, soil);

          const shrubMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.88 });
          const plantCount = Math.max(3, Math.round(bedW / 3.8));
          for (let i = 0; i < plantCount; i++) {
            const px = bedMid + THREE.MathUtils.lerp(-bedW * 0.35, bedW * 0.35, i / Math.max(1, plantCount - 1));
            const bush = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), shrubMat);
            bush.name = 'IIITK_AB1_Planter_Plinth';
            bush.scale.set(1.2, 0.85, 1.1);
            bush.position.set(px, 0.65, zFace + 1.45);
            g.add(bush);
          }
        }

        // 5. BACK & SIDE FACADES
        addWindowGrid(g, -W * 0.5 + 1.4, W * 0.5 - 1.4, -D * 0.5, -1, 0.15, floorH, numFloors, ab1WinMat);

        [-1, 1].forEach((s) => {
          const sideX = s * (W * 0.5);
          const isAdminSide = s === cornerSign;
          const cnt = Math.max(3, Math.round((D - 2.4) / 4.4));
          const step = (D - 2.4) / cnt;
          const winW2 = Math.min(2.4, step * 0.58);
          const winH2 = floorH * 0.62;

          if (isAdminSide) {
            const topBand = new THREE.Mesh(new THREE.BoxGeometry(0.24, floorH * 0.78, D - 1.4), galleryGreyMat);
            topBand.position.set(sideX - s * 0.04, 2 * floorH + floorH * 0.52, 0);
            g.add(topBand);

            [1, 2, 3].forEach((fIdx) => {
              const sBand = new THREE.Mesh(
                new THREE.BoxGeometry(0.65, fIdx === 3 ? 0.85 : 0.42, D + 0.15),
                crispWhiteMat
              );
              sBand.position.set(sideX + s * 0.22, fIdx === 3 ? H - 0.2 : fIdx * floorH, 0);
              g.add(sBand);
            });

            for (let i = 0; i <= cnt; i++) {
              const pz = -D * 0.5 + 1.2 + i * step;
              const pier = new THREE.Mesh(new THREE.BoxGeometry(0.65, H, 0.5), crispWhiteMat);
              pier.position.set(sideX + s * 0.22, H * 0.5, pz);
              g.add(pier);
            }
          }

          for (let f = 0; f < numFloors; f++) {
            const cy = f * floorH + floorH * 0.52;
            for (let i = 0; i < cnt; i++) {
              const wz = -D * 0.5 + 1.2 + (i + 0.5) * step;
              const sw = new THREE.Mesh(new THREE.PlaneGeometry(winW2, winH2), ab1WinMat);
              sw.position.set(sideX + s * 0.12, cy, wz);
              sw.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
              g.add(sw);
            }
          }
        });

        g.position.copy(fp.center);
        g.lookAt(fp.center.clone().add(fp.frontNormal));
        g.userData = {
          porchLocalPos: new THREE.Vector3(porchX, 0, porchZ + porchR * 0.4)
        };
        return g;
      }

      // -----------------------------------------------------------------------
      // 4. PHOTO-ACCURATE AB2 <-> ADMIN JUNCTION (Bent Skybridge + Mid-Level
      //    Railed Walking Platform + Twin Golden Pillars + Concrete Landing +
      //    Wide Brown Grand Steps) + ADMIN <-> AB1 SKYBRIDGE
      // -----------------------------------------------------------------------
      function buildGlassSkybridge(ab2Fp, adminFp, ab1Fp, sharedRight, shared) {
        const g = new THREE.Group();
        g.name = 'IIITK_Skybridge_Walk';

        const right = sharedRight.clone().normalize();
        const front = adminFp.frontNormal.clone().normalize();
        const baseY = (ab2Fp.center.y + adminFp.center.y) * 0.5;

        const bridgeFloorY = baseY + Math.max(8.2, adminFp.height * 0.68);
        const bridgeH = Math.max(3.1, adminFp.height * 0.24);
        const bridgeCenterY = bridgeFloorY + bridgeH * 0.5;
        const bridgeW = 3.6;

        const walkY = baseY + Math.max(4.4, adminFp.height * 0.35);
        const walkW = 3.2;
        const landingY = baseY + 2.6;

        function worldPt(u, y, v) {
          return new THREE.Vector3(
            right.x * u + front.x * v,
            y,
            right.z * u + front.z * v
          );
        }

        // Helper: build one segment of Upper Teal-Glass Skybridge + Lower Railed Walking Platform + Columns
        function buildDoubleDeckSegment(uA, vA, uB, vB, addWalkway, numColPairs) {
          const pA = worldPt(uA, bridgeCenterY, vA);
          const pB = worldPt(uB, bridgeCenterY, vB);
          const dir = new THREE.Vector3().subVectors(pB, pA);
          const len = dir.length();
          if (len < 1.0) return;

          const seg = new THREE.Group();
          seg.name = 'IIITK_Skybridge_Walk';

          // Upper Teal-Glass Skybridge
          const glassCore = new THREE.Mesh(new THREE.BoxGeometry(bridgeW, bridgeH, len), shared.skybridgeGlassMat);
          glassCore.name = 'IIITK_Skybridge_Walk';
          seg.add(glassCore);

          const topCap = new THREE.Mesh(new THREE.BoxGeometry(bridgeW + 0.55, 0.42, len + 0.35), shared.brightWhiteMat);
          topCap.name = 'IIITK_Skybridge_Walk';
          topCap.position.y = bridgeH * 0.5 + 0.2;
          const botCap = new THREE.Mesh(new THREE.BoxGeometry(bridgeW + 0.45, 0.4, len + 0.35), shared.brightWhiteMat);
          botCap.name = 'IIITK_Skybridge_Walk';
          botCap.position.y = -bridgeH * 0.5 - 0.2;
          seg.add(topCap, botCap);

          // Lower Open-Air Grey Concrete Walking Platform + Double Metal Handrails
          if (addWalkway) {
            const relWalkY = walkY - bridgeCenterY;

            const deck = new THREE.Mesh(new THREE.BoxGeometry(walkW, 0.34, len + 0.4), shared.walkwayMat);
            deck.name = 'IIITK_Skybridge_Walk';
            deck.position.y = relWalkY;
            deck.receiveShadow = true;
            seg.add(deck);

            // Safety curb edge on both sides of the walking platform
            [-walkW * 0.47, walkW * 0.47].forEach((rx) => {
              const curb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, len + 0.2), shared.trimGreyMat);
              curb.name = 'IIITK_Skybridge_Walk';
              curb.position.set(rx, relWalkY + 0.22, 0);

              const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len + 0.2), shared.railMat);
              topRail.name = 'IIITK_Skybridge_Walk';
              topRail.position.set(rx, relWalkY + 1.15, 0);

              const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, len + 0.2), shared.railMat);
              midRail.name = 'IIITK_Skybridge_Walk';
              midRail.position.set(rx, relWalkY + 0.68, 0);

              seg.add(curb, topRail, midRail);

              const postCnt = Math.max(2, Math.round(len / 2.2));
              for (let i = 0; i <= postCnt; i++) {
                const pz = THREE.MathUtils.lerp(-len * 0.45, len * 0.45, i / postCnt);
                const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.05, 0.07), shared.railMat);
                post.name = 'IIITK_Skybridge_Walk';
                post.position.set(rx, relWalkY + 0.65, pz);
                seg.add(post);
              }
            });
          }

          // Clean white vertical structural support columns descending from skybridge to below ground
          const colTopRel = -bridgeH * 0.5 - 0.35;
          const colBotRel = (baseY - 7.5) - bridgeCenterY;
          const colH = Math.max(4.0, colTopRel - colBotRel);
          for (let i = 1; i <= numColPairs; i++) {
            const frac = i / (numColPairs + 1);
            const cz = THREE.MathUtils.lerp(-len * 0.42, len * 0.42, frac);
            [-bridgeW * 0.42, bridgeW * 0.42].forEach((cx) => {
              const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, colH, 10), shared.brightWhiteMat);
              col.name = 'IIITK_Skybridge_Walk';
              col.position.set(cx, colBotRel + colH * 0.5, cz);
              col.castShadow = true;
              seg.add(col);
            });
          }

          seg.position.copy(pA).addScaledVector(dir, 0.5);
          seg.lookAt(pB);
          g.add(seg);
        }

        // Compute exact inner wall coordinates for AB2, Admin Block, and AB1
        const uAB2 = ab2Fp.center.dot(right);
        const uAdmin = adminFp.center.dot(right);
        const uAB1 = ab1Fp.center.dot(right);
        const vAdmin = adminFp.center.dot(front);
        const vAB2 = ab2Fp.center.dot(front);

        const ab2Dir = uAB2 < uAdmin ? -1 : 1; // -1 when AB2 is on left
        const ab1Dir = -ab2Dir;

        const uAB2Wall = uAB2 - ab2Dir * (ab2Fp.width * 0.5);
        const uAdminToAB2Wall = uAdmin + ab2Dir * (adminFp.width * 0.5);
        const uAdminToAB1Wall = uAdmin + ab1Dir * (adminFp.width * 0.5);
        const uAB1Wall = uAB1 - ab1Dir * (ab1Fp.width * 0.5);

        const gapAB2Admin = Math.abs(uAdminToAB2Wall - uAB2Wall);

        // --- A. AB2 <-> ADMIN BLOCK BENT SKYBRIDGE + WALKING PLATFORM ---
        // Rear anchor on Admin Block side wall
        const uAdminStart = uAdminToAB2Wall - ab2Dir * 1.5;
        const vAdminBack = vAdmin - adminFp.depth * 0.36;

        // Angled front elbow positioned cleanly inside the AB2-Admin gap near AB2's front-right side
        const elbowOffsetFromAB2 = THREE.MathUtils.clamp(gapAB2Admin * 0.42, 3.2, 6.2);
        const uElbow = uAB2Wall - ab2Dir * elbowOffsetFromAB2;
        const vAB2Front = vAB2 + ab2Fp.depth * 0.5;
        const vElbow = Math.min(vAB2Front - 3.6, vAdminBack + Math.min(8.0, adminFp.depth * 0.25));

        // Connection point tucked cleanly into AB2's inner side wall (creates the signature photo bend!)
        const uAB2Join = uAB2Wall + ab2Dir * 1.8;
        const vAB2Join = vElbow - 3.6;

        // Segment 1 (Admin rear -> Angled Elbow) + Segment 2 (Angled Elbow -> AB2 wall)
        buildDoubleDeckSegment(uAdminStart, vAdminBack, uElbow, vElbow, true, 3);
        buildDoubleDeckSegment(uElbow, vElbow, uAB2Join, vAB2Join, true, 1);

        // Seamless faceted Corner Hub at the elbow (eliminates any hollow seam at the bend!)
        const hubGroup = new THREE.Group();
        hubGroup.name = 'IIITK_Skybridge_Walk';
        const hubPos = worldPt(uElbow, 0, vElbow);
        hubGroup.position.set(hubPos.x, 0, hubPos.z);

        const hubR = bridgeW * 0.56;
        const hubGlass = new THREE.Mesh(new THREE.CylinderGeometry(hubR, hubR, bridgeH, 8), shared.skybridgeGlassMat);
        hubGlass.name = 'IIITK_Skybridge_Walk';
        hubGlass.position.y = bridgeCenterY;
        const hubTop = new THREE.Mesh(new THREE.CylinderGeometry(hubR + 0.32, hubR + 0.32, 0.42, 8), shared.brightWhiteMat);
        hubTop.name = 'IIITK_Skybridge_Walk';
        hubTop.position.y = bridgeCenterY + bridgeH * 0.5 + 0.2;
        const hubBot = new THREE.Mesh(new THREE.CylinderGeometry(hubR + 0.26, hubR + 0.26, 0.4, 8), shared.brightWhiteMat);
        hubBot.name = 'IIITK_Skybridge_Walk';
        hubBot.position.y = bridgeCenterY - bridgeH * 0.5 - 0.2;

        // Circular/octagonal mid-level walkway hub connecting both angled decks smoothly
        const walkHub = new THREE.Mesh(new THREE.CylinderGeometry(walkW * 0.62, walkW * 0.62, 0.36, 8), shared.walkwayMat);
        walkHub.name = 'IIITK_Skybridge_Walk';
        walkHub.position.y = walkY;
        hubGroup.add(hubGlass, hubTop, hubBot, walkHub);
        g.add(hubGroup);

        // --- B. SIGNATURE TWIN GOLDEN-YELLOW ACCENT PILLARS AT THE ELBOW ---
        const yellowH = (bridgeFloorY - 0.15) - landingY;
        const uYellowBase = uElbow;
        const vYellowBase = vElbow + 1.35;
        [-0.52, 0.52].forEach((offset) => {
          const pPos = worldPt(uYellowBase + offset, landingY + yellowH * 0.5, vYellowBase);
          const yPillar = new THREE.Mesh(new THREE.BoxGeometry(0.46, yellowH, 0.65), shared.goldPillarMat);
          yPillar.name = 'IIITK_Skybridge_Walk';
          yPillar.position.copy(pPos);
          yPillar.lookAt(pPos.clone().add(front));
          yPillar.castShadow = true;
          g.add(yPillar);
        });

        // --- C. RAISED CONCRETE LANDING TERRACE + WIDE DARK-BROWN GRAND STEPS ---
        const landingW = THREE.MathUtils.clamp(gapAB2Admin * 0.78, 6.2, 11.5);
        const landingD = 5.4;
        const uLanding = uAB2Wall - ab2Dir * (landingW * 0.5 + 0.45);
        const vLanding = vElbow + 1.6;

        const stairGroup = new THREE.Group();
        stairGroup.name = 'IIITK_Stair_Plinth';
        const lPos = worldPt(uLanding, baseY, vLanding);
        stairGroup.position.copy(lPos);
        stairGroup.lookAt(lPos.clone().add(front));

        const landRelH = landingY - baseY; // ~2.6 units above baseY

        // Raised Concrete Landing Terrace + Deep Retaining Foundation (never floats on hill slopes)
        const terraceTop = new THREE.Mesh(new THREE.BoxGeometry(landingW, 0.36, landingD), shared.walkwayMat);
        terraceTop.name = 'IIITK_Stair_Plinth';
        terraceTop.position.set(0, landRelH - 0.18, 0);
        terraceTop.receiveShadow = true;

        const terraceBase = new THREE.Mesh(new THREE.BoxGeometry(landingW - 0.15, landRelH + 7.5, landingD - 0.15), shared.plinthMat);
        terraceBase.name = 'IIITK_Stair_Plinth';
        terraceBase.position.set(0, (landRelH - 7.5) * 0.5 - 0.18, 0);
        stairGroup.add(terraceTop, terraceBase);

        // Front-left concrete landing corner parapet & small metal guardrail (visible beside AB2 in photo)
        const guardLen = Math.min(2.6, landingW * 0.32);
        const sideSign = ab2Dir; // side closer to AB2
        const gxStart = sideSign * (landingW * 0.5 - 0.18);
        const gxEnd = sideSign * (landingW * 0.5 - guardLen);
        const gzFront = landingD * 0.5 - 0.18;

        const gBar1 = createBeamBetween(
          new THREE.Vector3(gxStart, landRelH + 0.95, gzFront),
          new THREE.Vector3(gxEnd, landRelH + 0.95, gzFront),
          0.045, shared.railMat, 'IIITK_Stair_Plinth'
        );
        const gBar2 = createBeamBetween(
          new THREE.Vector3(gxStart, landRelH + 0.5, gzFront),
          new THREE.Vector3(gxEnd, landRelH + 0.5, gzFront),
          0.035, shared.railMat, 'IIITK_Stair_Plinth'
        );
        if (gBar1) stairGroup.add(gBar1);
        if (gBar2) stairGroup.add(gBar2);
        [gxStart, gxEnd].forEach((px) => {
          const gp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.0, 0.08), shared.railMat);
          gp.name = 'IIITK_Stair_Plinth';
          gp.position.set(px, landRelH + 0.5, gzFront);
          stairGroup.add(gp);
        });

        // Wide Dark-Brown Grand Staircase descending forward (+Z) from the landing terrace
        const stairW = landingW * 0.88;
        const stairRun = 6.8;
        const stairDrop = landRelH + 0.65;
        const numSteps = 12;
        const stepDepth = stairRun / numSteps;
        const stepRise = stairDrop / numSteps;
        const stairOffsetX = -sideSign * (landingW - stairW) * 0.35; // tucked nicely alongside the landing corner

        for (let i = 0; i < numSteps; i++) {
          const yTop = landRelH - (i + 1) * stepRise;
          const yBot = -6.5;
          const h = Math.max(0.4, yTop - yBot);
          const zCenter = landingD * 0.5 + (i + 0.5) * stepDepth;

          const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(stairW, h, stepDepth + 0.04), shared.stairBrownMat);
          stepMesh.name = 'IIITK_Stair_Plinth';
          stepMesh.position.set(stairOffsetX, yBot + h * 0.5, zCenter);
          stepMesh.castShadow = true;
          stepMesh.receiveShadow = true;
          stairGroup.add(stepMesh);

          // Crisp darker horizontal riser edge line for realistic step definition
          const riserLine = new THREE.Mesh(new THREE.BoxGeometry(stairW + 0.02, stepRise * 0.72, 0.05), shared.stairRiserMat);
          riserLine.name = 'IIITK_Stair_Plinth';
          riserLine.position.set(stairOffsetX, yTop + stepRise * 0.36, landingD * 0.5 + i * stepDepth + 0.02);
          stairGroup.add(riserLine);
        }

        // Sloped Concrete Side Walls & Metal Stair Handrails on both sides of the grand steps
        [-1, 1].forEach((s) => {
          const rx = stairOffsetX + s * (stairW * 0.5 + 0.14);

          // Concrete stepped side stringer beam
          const pTopCheek = new THREE.Vector3(rx, landRelH + 0.05, landingD * 0.5);
          const pBotCheek = new THREE.Vector3(rx, landRelH - stairDrop + 0.05, landingD * 0.5 + stairRun);
          const cheek = createBeamBetween(pTopCheek, pBotCheek, 0.18, shared.walkwayMat, 'IIITK_Stair_Plinth');
          if (cheek) stairGroup.add(cheek);

          // Sleek sloped top & middle metal handrails
          const topBar = createBeamBetween(
            new THREE.Vector3(rx, landRelH + 1.05, landingD * 0.5),
            new THREE.Vector3(rx, landRelH - stairDrop + 1.05, landingD * 0.5 + stairRun),
            0.045, shared.railMat, 'IIITK_Stair_Plinth'
          );
          const midBar = createBeamBetween(
            new THREE.Vector3(rx, landRelH + 0.6, landingD * 0.5),
            new THREE.Vector3(rx, landRelH - stairDrop + 0.6, landingD * 0.5 + stairRun),
            0.032, shared.railMat, 'IIITK_Stair_Plinth'
          );
          if (topBar) stairGroup.add(topBar);
          if (midBar) stairGroup.add(midBar);

          // Handrail vertical posts (top, mid, bottom)
          [0, 0.5, 1].forEach((f) => {
            const py = landRelH - f * stairDrop;
            const pz = landingD * 0.5 + f * stairRun;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.05, 8), shared.railMat);
            post.name = 'IIITK_Stair_Plinth';
            post.position.set(rx, py + 0.52, pz);
            stairGroup.add(post);
          });
        });

        // Short access steps tucked behind the landing connecting landingY -> walkY (walking platform)
        const accessRiseTotal = walkY - landingY;
        if (accessRiseTotal > 0.3) {
          const accSteps = 5;
          const accW = Math.min(2.6, landingW * 0.34);
          const accDepth = 0.48;
          for (let i = 0; i < accSteps; i++) {
            const ay = landRelH + ((i + 1) / accSteps) * accessRiseTotal;
            const aMesh = new THREE.Mesh(new THREE.BoxGeometry(accW, ay - landRelH + 0.2, accDepth), shared.walkwayMat);
            aMesh.name = 'IIITK_Stair_Plinth';
            aMesh.position.set(0, landRelH + (ay - landRelH) * 0.5, -landingD * 0.35 - i * accDepth);
            stairGroup.add(aMesh);
          }
        }

        g.add(stairGroup);

        // --- D. ADMIN BLOCK <-> ACADEMIC BLOCK 1 SKYBRIDGE (Right Side) ---
        const uAdminRightStart = uAdminToAB1Wall - ab1Dir * 1.5;
        const uAB1Join = uAB1Wall + ab1Dir * 1.5;
        buildDoubleDeckSegment(uAdminRightStart, vAdminBack, uAB1Join, vAdminBack, true, 2);

        return g;
      }

      // -----------------------------------------------------------------------
      // 5. OPTIONAL COMPACT FRONT PLAZA (toggle with SHOW_FRONT_PLAZA at top)
      // -----------------------------------------------------------------------
      function buildCompactFrontPlaza(adminFp, ab1Mesh, shared) {
        const g = new THREE.Group();
        g.name = 'IIITK_Plaza_Court_Plinth';

        const plazaW = adminFp.width * 1.25;
        const plazaD = 12.0;

        const forwardPos = adminFp.center.clone()
          .addScaledVector(adminFp.frontNormal, adminFp.depth * 0.5 + plazaD * 0.5 + 0.2);

        if (ab1Mesh && ab1Mesh.userData && ab1Mesh.userData.porchLocalPos) {
          ab1Mesh.updateMatrixWorld(true);
          const porchWorld = ab1Mesh.userData.porchLocalPos.clone().applyMatrix4(ab1Mesh.matrixWorld);
          const lateralShift = new THREE.Vector3().subVectors(porchWorld, forwardPos).dot(adminFp.rightAxis);
          forwardPos.addScaledVector(adminFp.rightAxis, lateralShift * 0.22);
        }

        const deck = new THREE.Mesh(new THREE.BoxGeometry(plazaW, 0.3, plazaD), shared.plazaTileMat);
        deck.name = 'IIITK_Plaza_Court_Plinth';
        deck.position.set(0, 0.1, 0);
        deck.receiveShadow = true;

        const skirt = new THREE.Mesh(new THREE.BoxGeometry(plazaW - 0.25, 4.0, plazaD - 0.25), shared.plinthMat);
        skirt.name = 'IIITK_Plaza_Court_Plinth';
        skirt.position.set(0, -2.0, 0);
        g.add(deck, skirt);

        g.position.set(forwardPos.x, adminFp.center.y, forwardPos.z);
        g.lookAt(g.position.clone().add(adminFp.frontNormal));
        return g;
      }

      // -----------------------------------------------------------------------
      // 6. CUSTOM 3D OPEN AIR THEATRE (3-Tier Hollow Stepped Amphitheatre)
      // -----------------------------------------------------------------------
      function offsetCCWPolygon(pts, offset) {
        const n = pts.length;
        const out = [];
        for (let i = 0; i < n; i++) {
          const prev = pts[(i - 1 + n) % n];
          const curr = pts[i];
          const next = pts[(i + 1) % n];

          const d1x = curr[0] - prev[0], d1y = curr[1] - prev[1];
          const l1 = Math.hypot(d1x, d1y) || 1;
          const n1x = d1y / l1, n1y = -d1x / l1;

          const d2x = next[0] - curr[0], d2y = next[1] - curr[1];
          const l2 = Math.hypot(d2x, d2y) || 1;
          const n2x = d2y / l2, n2y = -d2x / l2;

          let mx = n1x + n2x;
          let my = n1y + n2y;
          const ml = Math.hypot(mx, my);
          if (ml < 0.001) {
            out.push([curr[0] + n1x * offset, curr[1] + n1y * offset]);
          } else {
            mx /= ml;
            my /= ml;
            const denom = Math.max(0.42, mx * n1x + my * n1y);
            const scale = offset / denom;
            out.push([curr[0] + mx * scale, curr[1] + my * scale]);
          }
        }
        return out;
      }

      function createOATMesh(scaleMultiplier = 1.0) {
        const g = new THREE.Group();
        g.name = 'IIITK_Open_Air_Theatre';

        const concreteMat = new THREE.MeshStandardMaterial({ color: '#ddd8cf', roughness: 0.85, metalness: 0.03 });
        const riserBrownMat = new THREE.MeshStandardMaterial({ color: '#7a2c1e', roughness: 0.78, metalness: 0.04 });
        const baseSkirtMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.9 });

        const rawInner = [
          [-9.8, 3.8],
          [-7.6, -2.2],
          [-2.0, -7.4],
          [3.6, -8.0],
          [5.0, 2.2],
          [7.2, 4.4],
          [1.2, 9.6],
          [-1.2, 7.0],
          [-0.6, 5.4]
        ];

        const innerPoly = rawInner.map(([x, y]) => [x * scaleMultiplier, y * scaleMultiplier]);
        const tierWidths = [0.95 * scaleMultiplier, 0.95 * scaleMultiplier, 1.15 * scaleMultiplier];
        const tierHeights = [0.68, 1.36, 2.04];

        const ringPolys = [innerPoly];
        let acc = 0;
        for (let t = 0; t < 3; t++) {
          acc += tierWidths[t];
          ringPolys.push(offsetCCWPolygon(innerPoly, acc));
        }

        for (let t = 0; t < 3; t++) {
          const innerP = ringPolys[t];
          const outerP = ringPolys[t + 1];

          const shape = new THREE.Shape();
          outerP.forEach(([x, y], idx) => {
            if (idx === 0) shape.moveTo(x, y);
            else shape.lineTo(x, y);
          });
          shape.closePath();

          const hole = new THREE.Path();
          for (let idx = innerP.length - 1; idx >= 0; idx--) {
            const [x, y] = innerP[idx];
            if (idx === innerP.length - 1) hole.moveTo(x, y);
            else hole.lineTo(x, y);
          }
          hole.closePath();
          shape.holes.push(hole);

          const bottomY = (t === 0 || t === 2) ? -4.2 : (tierHeights[t - 1] - 0.15);
          const depth = tierHeights[t] - bottomY;

          const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
          const mesh = new THREE.Mesh(geo, concreteMat);
          mesh.name = 'IIITK_Open_Air_Theatre_Plinth';
          mesh.rotation.x = -Math.PI / 2;
          mesh.position.y = bottomY;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          g.add(mesh);

          const riserBottom = t === 0 ? 0.0 : tierHeights[t - 1];
          const riserH = tierHeights[t] - riserBottom - 0.08;
          for (let i = 0; i < innerP.length; i++) {
            const a = innerP[i];
            const b = innerP[(i + 1) % innerP.length];
            const dx = b[0] - a[0];
            const dy = b[1] - a[1];
            const len = Math.hypot(dx, dy);
            if (len < 0.2) continue;

            const inX = -dy / len;
            const inY = dx / len;
            const mx = (a[0] + b[0]) * 0.5 + inX * 0.04;
            const my = (a[1] + b[1]) * 0.5 + inY * 0.04;

            const riser = new THREE.Mesh(new THREE.BoxGeometry(len, riserH, 0.08), riserBrownMat);
            riser.name = 'IIITK_Open_Air_Theatre_Plinth';
            riser.position.set(mx, riserBottom + riserH * 0.5, -my);
            riser.rotation.y = Math.atan2(dy, dx);
            g.add(riser);
          }
        }

        const wingStart = [5.8 * scaleMultiplier, 2.2 * scaleMultiplier];
        const wingEnd = [10.4 * scaleMultiplier, -4.6 * scaleMultiplier];
        const wdx = wingEnd[0] - wingStart[0];
        const wdy = wingEnd[1] - wingStart[1];
        const wLen = Math.hypot(wdx, wdy);
        const wAngle = Math.atan2(wdy, wdx);
        const wCx = (wingStart[0] + wingEnd[0]) * 0.5;
        const wCy = (wingStart[1] + wingEnd[1]) * 0.5;

        const wingGroup = new THREE.Group();
        wingGroup.name = 'IIITK_Open_Air_Theatre_Plinth';
        wingGroup.position.set(wCx, 0, -wCy);
        wingGroup.rotation.y = wAngle;

        const wingMain = new THREE.Mesh(new THREE.BoxGeometry(wLen, 5.4, 2.3 * scaleMultiplier), concreteMat);
        wingMain.name = 'IIITK_Open_Air_Theatre_Plinth';
        wingMain.position.set(0, -1.1, 0);
        const wingInnerStep = new THREE.Mesh(new THREE.BoxGeometry(wLen - 0.6, 0.85, 1.15 * scaleMultiplier), baseSkirtMat);
        wingInnerStep.name = 'IIITK_Open_Air_Theatre_Plinth';
        wingInnerStep.position.set(0, 1.35, 0);
        const wingRiser = new THREE.Mesh(new THREE.BoxGeometry(wLen - 0.4, 0.55, 0.12), riserBrownMat);
        wingRiser.name = 'IIITK_Open_Air_Theatre_Plinth';
        wingRiser.position.set(0, 1.55, -0.58 * scaleMultiplier);
        wingGroup.add(wingMain, wingInnerStep, wingRiser);
        g.add(wingGroup);

        return g;
      }

      function hideOldOATMeshes(oatNode) {
        if (!oatNode || !oatNode.pos) return;
        const keepNames = /terrain|ground|land|hill|road|path|walk|grass|sky|tree|palm|lamp|academic|admin|hostel|dining|bungalow|substation|court|field/i;
        const oatNames = /theatre|theater|oat|amphitheat/i;
        const box = new THREE.Box3();
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();

        scene.traverse((obj) => {
          if (!obj.isMesh || !obj.visible || isInsideCustomBuild(obj)) return;
          const nm = obj.name || '';
          if (keepNames.test(nm)) return;

          box.setFromObject(obj);
          box.getCenter(center);
          box.getSize(size);
          if (size.x > 65 || size.z > 65) return;

          const distXZ = Math.hypot(center.x - oatNode.pos.x, center.z - oatNode.pos.z);
          let isNamedOAT = oatNames.test(nm);
          let p = obj.parent;
          for (let i = 0; i < 3 && p && !isNamedOAT; i++) {
            if (p.name && oatNames.test(p.name)) isNamedOAT = true;
            p = p.parent;
          }

          if ((isNamedOAT && distXZ < 38) || (distXZ < 16 && size.y < 8)) {
            obj.visible = false;
          }
        });
      }

      function hideOldBridgeMeshes(ab2Fp, adminFp, ab1Fp) {
        const minX = Math.min(ab2Fp.center.x, adminFp.center.x, ab1Fp.center.x) - 10;
        const maxX = Math.max(ab2Fp.center.x, adminFp.center.x, ab1Fp.center.x) + 10;
        const minZ = Math.min(ab2Fp.center.z, adminFp.center.z, ab1Fp.center.z) - 10;
        const maxZ = Math.max(ab2Fp.center.z, adminFp.center.z, ab1Fp.center.z) + 10;
        const ignore = /terrain|ground|land|hill|road|path|walk|grass|sky|tree|palm|lamp|hostel|dining|bungalow|substation|theatre|court|field/i;
        const box = new THREE.Box3();
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();

        scene.traverse((obj) => {
          if (!obj.isMesh || !obj.visible || isInsideCustomBuild(obj)) return;
          if (ignore.test(obj.name || '')) return;
          box.setFromObject(obj);
          box.getCenter(center);
          box.getSize(size);
          if (size.x > 70 || size.z > 70 || size.y > 14 || size.y < 1.0) return;

          if (
            center.x >= minX && center.x <= maxX &&
            center.z >= minZ && center.z <= maxZ &&
            box.min.y > adminFp.center.y + 1.5
          ) {
            obj.visible = false;
          }
        });
      }

      function applyAcademicComplexAndOAT() {
        try {
          if (typeof scene === 'undefined' || typeof graphNodes === 'undefined' || !graphNodes || graphNodes.size === 0) return;
          const selectEl = document.getElementById('start-select');
          if (!selectEl || selectEl.options.length === 0) return;
          if (builtForCount === graphNodes.size && complexGroup) return;

          let ab1 = null, ab2 = null, admin = null, oat = null;
          let diningPos = null, footballPos = null;

          for (const opt of selectEl.options) {
            const id = opt.value;
            const label = (opt.textContent || id || '').trim();
            const node = graphNodes.get(id);
            if (!node || !node.pos) continue;

            if (/academic[\s_-]*block[\s_-]*1\b/i.test(label) || /academic[\s_-]*block[\s_-]*1\b/i.test(id)) {
              ab1 = { id, label, node };
            } else if (/academic[\s_-]*block[\s_-]*2\b/i.test(label) || /academic[\s_-]*block[\s_-]*2\b/i.test(id)) {
              ab2 = { id, label, node };
            } else if (/admin[\s_-]*block\b/i.test(label) || /admin[\s_-]*block\b/i.test(id)) {
              admin = { id, label, node };
            } else if (/theatre|theater|open[\s_-]*area|open[\s_-]*air|\boat\b/i.test(label) || /theatre|theater|open[\s_-]*area|open[\s_-]*air|\boat\b/i.test(id)) {
              oat = { id, label, node };
            } else if (/dining/i.test(label) || /dining/i.test(id)) {
              diningPos = node.pos;
            } else if (/football/i.test(label) || /football/i.test(id)) {
              footballPos = node.pos;
            }
          }

          if (!ab1 || !ab2 || !admin) return;

          let sharedRight = new THREE.Vector3().subVectors(ab1.node.pos, ab2.node.pos).setY(0);
          if (sharedRight.lengthSq() < 1.0) sharedRight.set(1, 0, 0);
          else sharedRight.normalize();

          const upVec = new THREE.Vector3(0, 1, 0);
          let sharedFront = new THREE.Vector3().crossVectors(sharedRight, upVec).normalize();

          if (diningPos) {
            const toDining = new THREE.Vector3().subVectors(diningPos, admin.node.pos).setY(0);
            if (sharedFront.dot(toDining) > 0) sharedFront.negate();
          } else if (footballPos) {
            const toFootball = new THREE.Vector3().subVectors(footballPos, admin.node.pos).setY(0);
            if (sharedFront.dot(toFootball) < 0) sharedFront.negate();
          }
          if (FLIP_FRONT_DIRECTION) sharedFront.negate();

          sharedRight = new THREE.Vector3().crossVectors(upVec, sharedFront).normalize();

          const origAB2 = findOriginalBlockMeshes(ab2.id, ab2.label, ab2.node, /academic[\s_-]*block[\s_-]*2\b/i);
          const origAdmin = findOriginalBlockMeshes(admin.id, admin.label, admin.node, /admin[\s_-]*block\b/i);
          const origAB1 = findOriginalBlockMeshes(ab1.id, ab1.label, ab1.node, /academic[\s_-]*block[\s_-]*1\b/i);

          const fpAB2 = computeAlignedFootprint(origAB2, sharedRight, sharedFront, ab2.node, 0.82);
          const fpAdmin = computeAlignedFootprint(origAdmin, sharedRight, sharedFront, admin.node, 0.92);
          const fpAB1 = computeAlignedFootprint(origAB1, sharedRight, sharedFront, ab1.node, 0.82);
          if (!fpAB2 || !fpAdmin || !fpAB1) return;

          // --- BIGGER ADMIN BLOCK + DEDICATED SPACE FOR AB2-ADMIN STEPS & WALKING PLATFORM ---
          const uAB2 = fpAB2.center.dot(sharedRight);
          const uAB1 = fpAB1.center.dot(sharedRight);
          const ab2IsLeft = uAB2 < uAB1;
          const leftFp = ab2IsLeft ? fpAB2 : fpAB1;
          const rightFp = ab2IsLeft ? fpAB1 : fpAB2;

          const innerLeftEdge = leftFp.center.dot(sharedRight) + leftFp.width * 0.5;
          const innerRightEdge = rightFp.center.dot(sharedRight) - rightFp.width * 0.5;
          const openSpan = innerRightEdge - innerLeftEdge;

          const avgAcadWidth = (fpAB1.width + fpAB2.width) * 0.5;
          const avgAcadDepth = (fpAB1.depth + fpAB2.depth) * 0.5;
          const avgAcadHeight = (fpAB1.height + fpAB2.height) * 0.5;

          if (openSpan > 22) {
            const leftGap = ab2IsLeft ? Math.min(AB2_ADMIN_GAP, openSpan * 0.24) : Math.min(ADMIN_AB1_GAP, openSpan * 0.14);
            const rightGap = ab2IsLeft ? Math.min(ADMIN_AB1_GAP, openSpan * 0.14) : Math.min(AB2_ADMIN_GAP, openSpan * 0.24);
            const adminLeftEdge = innerLeftEdge + leftGap;
            const adminRightEdge = innerRightEdge - rightGap;

            fpAdmin.width = Math.max(34, adminRightEdge - adminLeftEdge);
            const targetAdminU = (adminLeftEdge + adminRightEdge) * 0.5;
            const currentAdminU = fpAdmin.center.dot(sharedRight);
            fpAdmin.center.addScaledVector(sharedRight, targetAdminU - currentAdminU);
          } else {
            fpAdmin.width = Math.max(fpAdmin.width * 1.25, avgAcadWidth * 0.75);
          }

          fpAdmin.depth = THREE.MathUtils.clamp(Math.max(fpAdmin.depth * 1.25, avgAcadDepth * 1.0), 30, avgAcadDepth * 1.18);
          fpAdmin.height = Math.max(13.0, avgAcadHeight * 0.90);

          const avgFrontV = ((fpAB1.center.dot(sharedFront) + fpAB1.depth * 0.5) + (fpAB2.center.dot(sharedFront) + fpAB2.depth * 0.5)) * 0.5;
          const targetAdminV = (avgFrontV + 3.5) - fpAdmin.depth * 0.5;
          const currentAdminV = fpAdmin.center.dot(sharedFront);
          fpAdmin.center.addScaledVector(sharedFront, targetAdminV - currentAdminV);

          origAB2.forEach((m) => { m.visible = false; });
          origAdmin.forEach((m) => { m.visible = false; });
          origAB1.forEach((m) => { m.visible = false; });
          hideOldBridgeMeshes(fpAB2, fpAdmin, fpAB1);

          if (complexGroup) {
            scene.remove(complexGroup);
            complexGroup = null;
          }

          const shared = {
            wallWhiteMat: new THREE.MeshStandardMaterial({ color: '#d4dbe3', roughness: 0.84, metalness: 0.02 }),
            brightWhiteMat: new THREE.MeshStandardMaterial({ color: '#dfe5ec', roughness: 0.76, metalness: 0.04 }),
            roofGreyMat: new THREE.MeshStandardMaterial({ color: '#b4c0cc', roughness: 0.92, metalness: 0.02 }),
            adminRoofMat: new THREE.MeshStandardMaterial({ color: '#bccad3', roughness: 0.88, metalness: 0.03 }),
            trimGreyMat: new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.78, metalness: 0.08 }),
            plinthMat: new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.9 }),
            walkwayMat: new THREE.MeshStandardMaterial({ color: '#c4ccd4', roughness: 0.86, metalness: 0.04 }),
            railMat: new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.38, metalness: 0.55 }),
            goldPillarMat: new THREE.MeshStandardMaterial({ color: '#c99616', roughness: 0.42, metalness: 0.2 }),
            stairBrownMat: new THREE.MeshStandardMaterial({ color: '#4f3026', roughness: 0.84, metalness: 0.04 }),
            stairRiserMat: new THREE.MeshStandardMaterial({ color: '#2e1a14', roughness: 0.9, metalness: 0.02 }),
            cobaltBlueMat: new THREE.MeshStandardMaterial({ color: '#0f439e', roughness: 0.28, metalness: 0.3 }),
            brownRoofMat: new THREE.MeshStandardMaterial({ color: '#6e3422', roughness: 0.84, metalness: 0.04 }),
            beigePillarMat: new THREE.MeshStandardMaterial({ color: '#c4be96', roughness: 0.78, metalness: 0.04 }),
            winMat: new THREE.MeshStandardMaterial({ map: createWindowRowTexture(2), roughness: 0.22, metalness: 0.32 }),
            adminGlassMat: new THREE.MeshStandardMaterial({ map: createAdminGlassTexture(), roughness: 0.14, metalness: 0.35 }),
            skybridgeGlassMat: new THREE.MeshStandardMaterial({ map: createSkybridgeGlassTexture(), roughness: 0.18, metalness: 0.32 }),
            plazaTileMat: new THREE.MeshStandardMaterial({ map: createPlazaTileTexture(), roughness: 0.9, metalness: 0.02 })
          };

          complexGroup = new THREE.Group();
          complexGroup.name = 'IIITK_Academic_Complex';

          const ab2Mesh = buildAcademicBlock2(fpAB2, shared);
          const adminMesh = buildAdminBlock(fpAdmin, shared);
          const ab1Mesh = buildAcademicBlock1(fpAB1, fpAdmin.center, shared);
          const skybridgeMesh = buildGlassSkybridge(fpAB2, fpAdmin, fpAB1, sharedRight, shared);

          complexGroup.add(ab2Mesh, adminMesh, ab1Mesh, skybridgeMesh);

          if (SHOW_FRONT_PLAZA) {
            const plazaMesh = buildCompactFrontPlaza(fpAdmin, ab1Mesh, shared);
            complexGroup.add(plazaMesh);
          }

          scene.add(complexGroup);
          complexGroup.updateMatrixWorld(true);

          if (oat && oat.node && oat.node.pos) {
            hideOldOATMeshes(oat.node);

            if (oatGroup) {
              scene.remove(oatGroup);
              oatGroup = null;
            }

            oatGroup = createOATMesh(1.15 * OAT_SCALE);
            oatGroup.position.copy(oat.node.pos);
            oatGroup.lookAt(oat.node.pos.clone().add(sharedFront));
            if (OAT_ROTATE_OFFSET !== 0) {
              oatGroup.rotateY(OAT_ROTATE_OFFSET);
            }
            scene.add(oatGroup);
          }

          if (typeof permanentEntrancesGroup !== 'undefined' && permanentEntrancesGroup) {
            permanentEntrancesGroup.children.forEach((door) => {
              const nm = door.userData && door.userData.buildingName ? door.userData.buildingName : '';
              if (/academic[\s_-]*block|admin[\s_-]*block|theatre|theater|open[\s_-]*area|open[\s_-]*air/i.test(nm)) {
                door.visible = false;
              }
            });
          }

          builtForCount = graphNodes.size;
        } catch (err) {
          console.error('[IIITK Complex & OAT] Error:', err);
        }
      }

      setInterval(applyAcademicComplexAndOAT, 1000);
    })();
   // =========================================================================
    // CUSTOM 3D "I ❤️ IIITK" SELFIE MONUMENT (In Front of Left Tree, Snapped to Grass)
    // =========================================================================
    (function setupILoveIIITKMonument() {
      // Quick tweak settings (position/size innum adjust panna idha mattum maathunga)
      const MONUMENT_SCALE = 1.35;      // Perusa venum na 1.6, chinnatha venum na 1.0
      const DISTANCE_IN_FRONT = 22.0;   // Marathuku munnadi dooram (munnadi na 25.0, pinnaadi na 18.0)
      const SIDE_OFFSET = -20.0;        // Left side maram pakkam shift (innum left na -24.0, right na -16.0)
      const ROTATE_OFFSET = 0;          // Konjam angle thiruppa (e.g. 0.25 or -0.25)
      const SHOW_FLAGPOLE = true;       // Right side flagpole venam na false nu podunga

      let monumentGroup = null;
      let builtForAdminUuid = null;

      // 1. Yellow & Black Striped Curb Texture
      function createYellowBlackCurbTex() {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 64;
        const ctx = c.getContext('2d');
        for (let i = 0; i < 16; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#111827';
          ctx.fillRect(i * 32, 0, 32, 64);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.repeat.set(2, 1);
        tex.needsUpdate = true;
        return tex;
      }

      // 2. Interlocking Checker Paver Texture for the Island Base
      function createInterlockPaverTex() {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(0, 0, 256, 256);
        const step = 32;
        for (let y = 0; y < 256; y += step) {
          for (let x = 0; x < 256; x += step) {
            if (((x / step) + (y / step)) % 2 === 0) {
              ctx.fillStyle = '#94a3b8';
              ctx.fillRect(x + 3, y + 3, step - 6, step - 6);
            }
          }
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(4, 2);
        tex.needsUpdate = true;
        return tex;
      }

      // 3. Left White IIITK Logo Signboard Texture
      function createLeftLogoBoardTex() {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 320;
        const ctx = c.getContext('2d');

        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, 512, 320);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, 502, 310);

        ctx.save();
        ctx.translate(120, 155);
        ctx.rotate(Math.PI / 4);
        const grd = ctx.createLinearGradient(-56, -56, 56, 56);
        grd.addColorStop(0, '#16a34a');
        grd.addColorStop(0.55, '#0ea5e9');
        grd.addColorStop(1, '#1d4ed8');
        ctx.fillStyle = grd;
        ctx.fillRect(-54, -54, 108, 108);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-26, -26, 52, 52);
        ctx.fillStyle = '#15803d';
        ctx.fillRect(-10, -10, 20, 20);
        ctx.restore();

        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = '700 30px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('Indian Institute of', 218, 108);
        ctx.fillText('Information Technology', 218, 150);
        ctx.fillStyle = '#15803d';
        ctx.font = '800 34px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('KOTTAYAM', 218, 200);

        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      }

      // 4. Right Blue Tech Poster Signboard Texture
      function createRightPosterBoardTex() {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 320;
        const ctx = c.getContext('2d');

        const bg = ctx.createLinearGradient(0, 0, 512, 320);
        bg.addColorStop(0, '#0f172a');
        bg.addColorStop(0.5, '#1d4ed8');
        bg.addColorStop(1, '#0c4a6e');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 512, 320);

        const glow = ctx.createRadialGradient(256, 160, 15, 256, 160, 145);
        glow.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
        glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, 512, 320);

        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, 504, 312);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#e0f2fe';
        ctx.font = '700 28px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('IIIT KOTTAYAM', 256, 86);

        ctx.fillStyle = '#ffffff';
        ctx.font = '800 32px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('INNOVATION &', 256, 148);
        ctx.fillText('EXCELLENCE', 256, 190);

        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(110, 234, 292, 42);
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
        ctx.fillText('VALAVOOR CAMPUS', 256, 256);

        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      }

      // 5. Pure 3D Extruded Shapes for I, ❤️, T, K
      function makeLetterI(mat) {
        const s = new THREE.Shape();
        s.moveTo(0, 0);
        s.lineTo(0.32, 0);
        s.lineTo(0.32, 1.38);
        s.lineTo(0, 1.38);
        s.closePath();
        const geo = new THREE.ExtrudeGeometry(s, {
          depth: 0.24,
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize: 0.025,
          bevelSegments: 2
        });
        geo.translate(0, 0, -0.12);
        const m = new THREE.Mesh(geo, mat);
        m.name = 'IIITK_ILoveIIITK_Plinth';
        m.castShadow = true;
        return m;
      }

      function makeLetterT(mat) {
        const s = new THREE.Shape();
        s.moveTo(0.31, 0);
        s.lineTo(0.61, 0);
        s.lineTo(0.61, 1.10);
        s.lineTo(0.92, 1.10);
        s.lineTo(0.92, 1.38);
        s.lineTo(0, 1.38);
        s.lineTo(0, 1.10);
        s.lineTo(0.31, 1.10);
        s.closePath();
        const geo = new THREE.ExtrudeGeometry(s, {
          depth: 0.24,
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize: 0.025,
          bevelSegments: 2
        });
        geo.translate(0, 0, -0.12);
        const m = new THREE.Mesh(geo, mat);
        m.name = 'IIITK_ILoveIIITK_Plinth';
        m.castShadow = true;
        return m;
      }

      function makeLetterK(mat) {
        const s = new THREE.Shape();
        s.moveTo(0, 0);
        s.lineTo(0.30, 0);
        s.lineTo(0.30, 0.54);
        s.lineTo(0.44, 0.68);
        s.lineTo(0.70, 0);
        s.lineTo(1.02, 0);
        s.lineTo(0.58, 0.76);
        s.lineTo(0.98, 1.38);
        s.lineTo(0.66, 1.38);
        s.lineTo(0.30, 0.82);
        s.lineTo(0.30, 1.38);
        s.lineTo(0, 1.38);
        s.closePath();
        const geo = new THREE.ExtrudeGeometry(s, {
          depth: 0.24,
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize: 0.025,
          bevelSegments: 2
        });
        geo.translate(0, 0, -0.12);
        const m = new THREE.Mesh(geo, mat);
        m.name = 'IIITK_ILoveIIITK_Plinth';
        m.castShadow = true;
        return m;
      }

      function makeHeart3D(mat) {
        const s = new THREE.Shape();
        s.moveTo(0, 0.02);
        s.bezierCurveTo(0.46, 0.34, 0.80, 0.74, 0.74, 1.10);
        s.bezierCurveTo(0.69, 1.36, 0.36, 1.46, 0.14, 1.26);
        s.bezierCurveTo(0.05, 1.18, 0.01, 1.10, 0, 1.04);
        s.bezierCurveTo(-0.01, 1.10, -0.05, 1.18, -0.14, 1.26);
        s.bezierCurveTo(-0.36, 1.46, -0.69, 1.36, -0.74, 1.10);
        s.bezierCurveTo(-0.80, 0.74, -0.46, 0.34, 0, 0.02);
        s.closePath();

        const geo = new THREE.ExtrudeGeometry(s, {
          depth: 0.28,
          bevelEnabled: true,
          bevelThickness: 0.05,
          bevelSize: 0.04,
          bevelSegments: 3,
          curveSegments: 24
        });
        geo.translate(0, 0, -0.14);
        const m = new THREE.Mesh(geo, mat);
        m.name = 'IIITK_ILoveIIITK_Plinth';
        m.castShadow = true;
        return m;
      }

      // 6. Build Full 3D "I ❤️ IIITK" Monument Group
      function createILoveIIITKMesh() {
        const g = new THREE.Group();
        g.name = 'IIITK_ILoveIIITK_Monument';

        const greenLetterMat = new THREE.MeshStandardMaterial({
          color: '#159947',
          emissive: '#064e24',
          emissiveIntensity: 0.22,
          roughness: 0.32,
          metalness: 0.15
        });
        const redHeartMat = new THREE.MeshStandardMaterial({
          color: '#dc2626',
          emissive: '#991b1b',
          emissiveIntensity: 0.32,
          roughness: 0.22,
          metalness: 0.18
        });
        const blackSteelMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.45, metalness: 0.65 });
        const silverSteelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.3, metalness: 0.78 });
        const plinthMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9 });
        const paverMat = new THREE.MeshStandardMaterial({ map: createInterlockPaverTex(), roughness: 0.88 });
        const curbMat = new THREE.MeshStandardMaterial({ map: createYellowBlackCurbTex(), roughness: 0.75 });
        const purpleBushMat = new THREE.MeshStandardMaterial({ color: '#4a152a', roughness: 0.9 });
        const greenBushMat = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.88 });

        // Raised island base + yellow-black striped border curb
        const islandW = 10.6;
        const islandD = 3.8;
        const islandH = 0.34;

        const underBase = new THREE.Mesh(new THREE.BoxGeometry(islandW - 0.1, 4.0, islandD - 0.1), plinthMat);
        underBase.name = 'IIITK_ILoveIIITK_Plinth';
        underBase.position.set(0, -2.0, 0);
        g.add(underBase);

        const deck = new THREE.Mesh(new THREE.BoxGeometry(islandW - 0.45, islandH, islandD - 0.45), paverMat);
        deck.name = 'IIITK_ILoveIIITK_Plinth';
        deck.position.set(0, islandH * 0.5, 0);
        deck.receiveShadow = true;
        g.add(deck);

        const curbT = 0.26;
        const curbH = islandH + 0.08;
        const frontCurb = new THREE.Mesh(new THREE.BoxGeometry(islandW, curbH, curbT), curbMat);
        frontCurb.name = 'IIITK_ILoveIIITK_Plinth';
        frontCurb.position.set(0, curbH * 0.5, islandD * 0.5 - curbT * 0.5);

        const backCurb = new THREE.Mesh(new THREE.BoxGeometry(islandW, curbH, curbT), curbMat);
        backCurb.name = 'IIITK_ILoveIIITK_Plinth';
        backCurb.position.set(0, curbH * 0.5, -islandD * 0.5 + curbT * 0.5);

        const leftCurb = new THREE.Mesh(new THREE.BoxGeometry(curbT, curbH, islandD - curbT * 2), curbMat);
        leftCurb.name = 'IIITK_ILoveIIITK_Plinth';
        leftCurb.position.set(-islandW * 0.5 + curbT * 0.5, curbH * 0.5, 0);

        const rightCurb = new THREE.Mesh(new THREE.BoxGeometry(curbT, curbH, islandD - curbT * 2), curbMat);
        rightCurb.name = 'IIITK_ILoveIIITK_Plinth';
        rightCurb.position.set(islandW * 0.5 - curbT * 0.5, curbH * 0.5, 0);

        g.add(frontCurb, backCurb, leftCurb, rightCurb);

        // Sculpture stand + curved silver steel frame
        const signGroup = new THREE.Group();
        signGroup.name = 'IIITK_ILoveIIITK_Plinth';
        signGroup.position.set(-0.65, islandH, 0.05);

        const topBarY = 1.98;
        const botBarY = 0.56;

        const topBar = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.14, 0.22), blackSteelMat);
        topBar.name = 'IIITK_ILoveIIITK_Plinth';
        topBar.position.set(0.15, topBarY, 0);
        signGroup.add(topBar);

        const botBar = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.12, 0.22), blackSteelMat);
        botBar.name = 'IIITK_ILoveIIITK_Plinth';
        botBar.position.set(-0.95, botBarY, 0);
        signGroup.add(botBar);

        [-3.95, -0.95, 2.05].forEach((lx) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, botBarY + 0.08, 0.16), blackSteelMat);
          leg.name = 'IIITK_ILoveIIITK_Plinth';
          leg.position.set(lx, botBarY * 0.5, 0);
          signGroup.add(leg);
        });

        const leftArcCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-4.02, 0.08, 0),
          new THREE.Vector3(-3.98, 0.92, 0),
          new THREE.Vector3(-3.55, 1.65, 0),
          new THREE.Vector3(-2.82, topBarY, 0)
        ]);
        const leftArc = new THREE.Mesh(new THREE.TubeGeometry(leftArcCurve, 24, 0.065, 10, false), silverSteelMat);
        leftArc.name = 'IIITK_ILoveIIITK_Plinth';
        signGroup.add(leftArc);

        const rightArcCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(3.14, topBarY, 0),
          new THREE.Vector3(3.38, 1.48, 0),
          new THREE.Vector3(3.00, 0.88, 0),
          new THREE.Vector3(2.05, botBarY, 0)
        ]);
        const rightArc = new THREE.Mesh(new THREE.TubeGeometry(rightArcCurve, 24, 0.065, 10, false), silverSteelMat);
        rightArc.name = 'IIITK_ILoveIIITK_Plinth';
        signGroup.add(rightArc);

        // 3D "I ❤️ IIITK" letters
        const lettersY = topBarY + 0.07;

        const lI0 = makeLetterI(greenLetterMat);
        lI0.position.set(-2.72, lettersY, 0);

        const heart = makeHeart3D(redHeartMat);
        heart.position.set(-1.52, lettersY, 0);

        const lI1 = makeLetterI(greenLetterMat);
        lI1.position.set(-0.62, lettersY, 0);

        const lI2 = makeLetterI(greenLetterMat);
        lI2.position.set(-0.14, lettersY, 0);

        const lI3 = makeLetterI(greenLetterMat);
        lI3.position.set(0.34, lettersY, 0);

        const lT = makeLetterT(greenLetterMat);
        lT.position.set(0.84, lettersY, 0);

        const lK = makeLetterK(greenLetterMat);
        lK.position.set(1.94, lettersY, 0);

        signGroup.add(lI0, heart, lI1, lI2, lI3, lT, lK);

        // Two signboards underneath the letters
        function addDoubleSidedBoard(xPos, yPos, w, h, tex) {
          const bGroup = new THREE.Group();
          bGroup.name = 'IIITK_ILoveIIITK_Plinth';
          bGroup.position.set(xPos, yPos, 0);

          const backing = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), silverSteelMat);
          backing.name = 'IIITK_ILoveIIITK_Plinth';
          const faceMat = new THREE.MeshStandardMaterial({
            map: tex,
            emissive: '#ffffff',
            emissiveMap: tex,
            emissiveIntensity: 0.25,
            roughness: 0.35
          });
          const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.04, h - 0.04), faceMat);
          frontFace.name = 'IIITK_ILoveIIITK_Plinth';
          frontFace.position.z = 0.045;

          const backFace = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.04, h - 0.04), faceMat);
          backFace.name = 'IIITK_ILoveIIITK_Plinth';
          backFace.position.z = -0.045;
          backFace.rotation.y = Math.PI;

          bGroup.add(backing, frontFace, backFace);
          return bGroup;
        }

        const leftBoard = addDoubleSidedBoard(-2.05, 1.18, 1.72, 1.06, createLeftLogoBoardTex());
        const rightBoard = addDoubleSidedBoard(0.45, 1.14, 1.82, 1.02, createRightPosterBoardTex());
        signGroup.add(leftBoard, rightBoard);

        g.add(signGroup);

        // Ornamental shrubs + slim flagpole
        if (SHOW_FLAGPOLE) {
          const poleH = 8.5;
          const poleX = 3.55;
          const poleZ = 0.35;

          const poleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.35, 12), plinthMat);
          poleBase.name = 'IIITK_ILoveIIITK_Plinth';
          poleBase.position.set(poleX, islandH + 0.17, poleZ);

          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, poleH, 12), silverSteelMat);
          pole.name = 'IIITK_ILoveIIITK_Plinth';
          pole.position.set(poleX, islandH + poleH * 0.5, poleZ);
          pole.castShadow = true;

          const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), silverSteelMat);
          finial.name = 'IIITK_ILoveIIITK_Plinth';
          finial.position.set(poleX, islandH + poleH + 0.08, poleZ);

          g.add(poleBase, pole, finial);
        }

        [
          [3.1, 0.55, 0.62],
          [3.6, 0.52, 0.72],
          [4.15, 0.50, 0.58],
          [3.85, 0.25, 0.52],
          [-4.3, 0.52, 0.45]
        ].forEach(([bx, bz, r]) => {
          const bush = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10), purpleBushMat);
          bush.name = 'IIITK_ILoveIIITK_Plinth';
          bush.scale.set(1.25, 0.68, 1.15);
          bush.position.set(bx, islandH + r * 0.42, bz);
          g.add(bush);
        });

        [-4.1, -2.5, 2.3, 4.2].forEach((gx) => {
          const gb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), greenBushMat);
          gb.name = 'IIITK_ILoveIIITK_Plinth';
          gb.scale.set(1.3, 0.75, 1.1);
          gb.position.set(gx, islandH + 0.28, -1.15);
          g.add(gb);
        });

        g.scale.setScalar(MONUMENT_SCALE);
        return g;
      }

      // 7. Auto-place in front of the left-side tree & snap cleanly onto terrain height
      function placeILoveIIITKMonument() {
        if (typeof scene === 'undefined') return;
        const adminObj = scene.getObjectByName('IIITK_Admin_Block');
        if (!adminObj) return;
        if (builtForAdminUuid === adminObj.uuid && monumentGroup) return;

        let adminD = 30;
        adminObj.children.forEach((child) => {
          if (child.isMesh && child.geometry && child.geometry.type === 'BoxGeometry' && child.geometry.parameters) {
            const p = child.geometry.parameters;
            if (p.height > 8 && p.width > 15 && p.depth > 12 && child.position.y > 0) {
              adminD = p.depth;
            }
          }
        });

        if (monumentGroup) {
          scene.remove(monumentGroup);
          monumentGroup = null;
        }

        adminObj.updateMatrixWorld(true);
        const localPos = new THREE.Vector3(SIDE_OFFSET, 0, adminD * 0.5 + DISTANCE_IN_FRONT);
        const worldPos = localPos.applyMatrix4(adminObj.matrixWorld);

        // Raycast down onto campus terrain mesh so monument rests flat on the grass near the tree
        const raycaster = new THREE.Raycaster();
        raycaster.set(new THREE.Vector3(worldPos.x, worldPos.y + 30, worldPos.z), new THREE.Vector3(0, -1, 0));
        const terrainMeshes = [];
        const box = new THREE.Box3();
        const size = new THREE.Vector3();

        scene.traverse((obj) => {
          if (!obj.isMesh || !obj.visible) return;
          if (/tree|palm|leaf|leaves|foliage|trunk|bush|lamp|light|sky/i.test(obj.name || '')) return;
          let p = obj;
          while (p) {
            if (
              p.name === 'IIITK_ILoveIIITK_Monument' ||
              p.name === 'IIITK_Academic_Complex' ||
              p.name === 'IIITK_Main_Entrance_Gate' ||
              (typeof routeGroup !== 'undefined' && p === routeGroup) ||
              (typeof permanentEntrancesGroup !== 'undefined' && p === permanentEntrancesGroup)
            ) return;
            p = p.parent;
          }
          box.setFromObject(obj);
          box.getSize(size);
          if (size.x > 40 || size.z > 40) terrainMeshes.push(obj);
        });

        const hits = raycaster.intersectObjects(terrainMeshes, false);
        const validHit = hits.find((h) => h.point.y >= worldPos.y - 12 && h.point.y <= worldPos.y + 4);
        if (validHit) {
          worldPos.y = validHit.point.y;
        }

        monumentGroup = createILoveIIITKMesh();
        monumentGroup.position.copy(worldPos);
        monumentGroup.quaternion.copy(adminObj.quaternion);
        if (ROTATE_OFFSET !== 0) {
          monumentGroup.rotateY(ROTATE_OFFSET);
        }

        scene.add(monumentGroup);
        builtForAdminUuid = adminObj.uuid;
      }

      setInterval(placeILoveIIITKMonument, 1000);
    })();
    // =========================================================================
    // UPSCALE MAIN ENTRANCE GATE (Makes IIITK Main Entrance Gate Bigger & Grander)
    // =========================================================================
    (function upscaleIIITKMainEntranceGate() {
      // Quick tweak settings (innum perusa venum na numbers-a increase pannunga)
      const GATE_WIDTH_SCALE = 1.75;   // Left-Right agalam (innum perusa venum na 2.0 or 2.2)
      const GATE_HEIGHT_SCALE = 1.95;  // Gate uyaram (innum tall venum na 2.2 or 2.4)
      const GATE_DEPTH_SCALE = 1.75;   // Front-Back thickness
      const GATE_Y_OFFSET = 0.0;       // Konjam mela thookanum na 0.4, keezha na -0.3

      function applyGateScale() {
        if (typeof scene === 'undefined') return;

        let gateObj = scene.getObjectByName('IIITK_Main_Entrance_Gate');
        if (!gateObj) {
          scene.traverse((obj) => {
            if (!gateObj && obj.name && /iiitk[\s_-]*main[\s_-]*entrance[\s_-]*gate/i.test(obj.name)) {
              gateObj = obj;
            }
          });
        }
        if (!gateObj) return;

        if (!gateObj.userData.origTransformSaved) {
          gateObj.updateMatrixWorld(true);
          gateObj.userData.origScale = gateObj.scale.clone();
          gateObj.userData.origPos = gateObj.position.clone();
          const box = new THREE.Box3().setFromObject(gateObj);
          const center = new THREE.Vector3();
          box.getCenter(center);
          gateObj.userData.origPivot = new THREE.Vector3(center.x, box.min.y, center.z);
          gateObj.userData.isWorldZeroGroup = gateObj.position.lengthSq() < 0.01;
          gateObj.userData.origTransformSaved = true;
        }

        const baseScale = gateObj.userData.origScale;
        const basePos = gateObj.userData.origPos;

        gateObj.scale.set(
          baseScale.x * GATE_WIDTH_SCALE,
          baseScale.y * GATE_HEIGHT_SCALE,
          baseScale.z * GATE_DEPTH_SCALE
        );

        if (gateObj.userData.isWorldZeroGroup) {
          const p = gateObj.userData.origPivot;
          gateObj.position.set(
            p.x * (1 - GATE_WIDTH_SCALE),
            p.y * (1 - GATE_HEIGHT_SCALE) + GATE_Y_OFFSET,
            p.z * (1 - GATE_DEPTH_SCALE)
          );
        } else {
          gateObj.position.set(basePos.x, basePos.y + GATE_Y_OFFSET, basePos.z);
        }
      }

      setInterval(applyGateScale, 800);
    })();
   // =========================================================================
    // REMOVE HOSTEL AREA FOOTBALL GROUND (Handles Sloped, Terrain-Merged & Split Meshes)
    // =========================================================================
    (function removeHostelFootballGround() {
      const texPitchCache = new WeakMap();
      const processedMeshes = new WeakSet();

      let cachedAnamudiPos = null;
      let cachedManimalaPos = null;
      let cachedDiningPos = null;
      let cachedMainFootballPos = null;
      let cachedBasketballPos = null;
      let cachedGrassMaterial = null;
      let shiftClickBound = false;

      function isCustomProtected(obj) {
        let p = obj;
        while (p) {
          if (
            (p.name && p.name.startsWith('IIITK_')) ||
            (typeof routeGroup !== 'undefined' && p === routeGroup) ||
            (typeof permanentEntrancesGroup !== 'undefined' && p === permanentEntrancesGroup)
          ) return true;
          p = p.parent;
        }
        return false;
      }

      // Detect striped green football pitch texture with white field markings
      function isPitchTexture(tex) {
        if (!tex) return false;
        if (texPitchCache.has(tex)) return texPitchCache.get(tex);

        let result = false;
        let canCache = false;
        try {
          const img = tex.image;
          if (img && img.data && img.width > 0 && img.height > 0) {
            // DataTexture path
            canCache = true;
            const d = img.data;
            const stride = Math.max(1, Math.floor((d.length / 4) / 1024)) * 4;
            let total = 0, greenPx = 0, whitePx = 0;
            for (let i = 0; i < d.length; i += stride) {
              const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
              if (a < 50) continue;
              total++;
              if (g > r + 15 && g > b + 15 && g > 70) greenPx++;
              if (r > 185 && g > 185 && b > 185 && Math.abs(r - g) < 35 && Math.abs(g - b) < 35) whitePx++;
            }
            result = total > 0 && (greenPx / total) > 0.42 && whitePx >= 3;
          } else if (img && (img.width > 0 || img.naturalWidth > 0)) {
            canCache = true;
            const c = document.createElement('canvas');
            c.width = 48;
            c.height = 48;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0, 48, 48);
            const d = ctx.getImageData(0, 0, 48, 48).data;
            let total = 0, greenPx = 0, whitePx = 0;
            for (let i = 0; i < d.length; i += 4) {
              const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
              if (a < 50) continue;
              total++;
              if (g > r + 15 && g > b + 15 && g > 70) greenPx++;
              if (r > 185 && g > 185 && b > 185 && Math.abs(r - g) < 35 && Math.abs(g - b) < 35) whitePx++;
            }
            result = total > 0 && (greenPx / total) > 0.42 && whitePx >= 6;
          }
        } catch (e) {
          result = false;
        }

        if (canCache) texPitchCache.set(tex, result);
        return result;
      }

      function meshHasPitchTexture(mesh) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        return mats.some((m) => m && m.map && isPitchTexture(m.map));
      }

      function cacheLandmarkPositions() {
        if (typeof graphNodes === 'undefined' || !graphNodes || graphNodes.size === 0) return;
        const selectEl = document.getElementById('start-select');
        if (!selectEl) return;

        for (const opt of selectEl.options) {
          const id = opt.value;
          const label = (opt.textContent || id || '').trim();
          const node = graphNodes.get(id);
          if (!node || !node.pos) continue;
          const full = label + ' ' + id;

          if (!cachedAnamudiPos && /anamudi/i.test(full)) {
            cachedAnamudiPos = node.pos.clone();
          } else if (!cachedManimalaPos && /manimala/i.test(full)) {
            cachedManimalaPos = node.pos.clone();
          } else if (!cachedDiningPos && /dining/i.test(full)) {
            cachedDiningPos = node.pos.clone();
          } else if (!cachedMainFootballPos && /football/i.test(full) && !/hostel/i.test(full)) {
            cachedMainFootballPos = node.pos.clone();
          } else if (!cachedBasketballPos && /basketball/i.test(full)) {
            cachedBasketballPos = node.pos.clone();
          }
        }
      }

      function isNearMainSportsArea(x, z) {
        if (cachedMainFootballPos && Math.hypot(x - cachedMainFootballPos.x, z - cachedMainFootballPos.z) < 62) {
          return true;
        }
        if (cachedBasketballPos && Math.hypot(x - cachedBasketballPos.x, z - cachedBasketballPos.z) < 52) {
          return true;
        }
        return false;
      }

      function isInHostelPitchZone(x, z) {
        if (isNearMainSportsArea(x, z)) return false;
        const dA = cachedAnamudiPos ? Math.hypot(x - cachedAnamudiPos.x, z - cachedAnamudiPos.z) : Infinity;
        const dM = cachedManimalaPos ? Math.hypot(x - cachedManimalaPos.x, z - cachedManimalaPos.z) : Infinity;
        const dD = cachedDiningPos ? Math.hypot(x - cachedDiningPos.x, z - cachedDiningPos.z) : Infinity;
        return dA < 130 || dM < 130 || dD < 130;
      }

      // Grab the exact mint-green campus grass material from the main terrain
      function findCampusGrassMaterial() {
        if (cachedGrassMaterial) return cachedGrassMaterial;
        const box = new THREE.Box3();
        const size = new THREE.Vector3();
        let bestArea = 0;

        scene.traverse((obj) => {
          if (!obj.isMesh || !obj.visible || isCustomProtected(obj)) return;
          if (meshHasPitchTexture(obj)) return;
          box.setFromObject(obj);
          box.getSize(size);
          const area = size.x * size.z;
          if (area < 8000 || area <= bestArea) return;

          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && !m.map && m.color && m.color.g > m.color.r * 1.15 && m.color.g > m.color.b * 1.05) {
              bestArea = area;
              cachedGrassMaterial = m;
              break;
            }
          }
        });

        if (!cachedGrassMaterial) {
          cachedGrassMaterial = new THREE.MeshStandardMaterial({ color: '#64d382', roughness: 0.92, metalness: 0.0 });
        }
        return cachedGrassMaterial;
      }

      // Check if solid campus terrain already exists underneath a given pitch center
      function hasTerrainUnderneath(center, ignoreMesh) {
        const candidates = [];
        const b = new THREE.Box3();
        const s = new THREE.Vector3();

        scene.traverse((obj) => {
          if (!obj.isMesh || !obj.visible || obj === ignoreMesh || isCustomProtected(obj)) return;
          b.setFromObject(obj);
          b.getSize(s);
          if (s.x > 100 || s.z > 100) candidates.push(obj);
        });

        if (candidates.length === 0) return false;
        const rc = new THREE.Raycaster();
        rc.set(new THREE.Vector3(center.x, center.y + 8, center.z), new THREE.Vector3(0, -1, 0));
        const hits = rc.intersectObjects(candidates, false);
        return hits.some((h) => Math.abs(h.point.y - center.y) < 3.5);
      }

      // If BOTH football grounds were merged into one geometry, remove/recolor ONLY the hostel-side triangles
      function stripHostelTrianglesFromMergedPitch(mesh) {
        const geo = mesh.geometry;
        if (!geo || !geo.attributes || !geo.attributes.position) return;

        mesh.updateWorldMatrix(true, false);
        const pos = geo.attributes.position;
        const indexAttr = geo.index;
        const triCount = indexAttr ? indexAttr.count / 3 : pos.count / 3;

        const vA = new THREE.Vector3();
        const vB = new THREE.Vector3();
        const vC = new THREE.Vector3();
        const triCenter = new THREE.Vector3();

        const keepIndices = [];
        const hostelIndices = [];

        for (let t = 0; t < triCount; t++) {
          const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
          const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

          vA.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
          vB.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
          vC.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);

          triCenter.copy(vA).add(vB).add(vC).multiplyScalar(1 / 3);

          if (!isNearMainSportsArea(triCenter.x, triCenter.z)) {
            hostelIndices.push(i0, i1, i2);
          } else {
            keepIndices.push(i0, i1, i2);
          }
        }

        if (hostelIndices.length === 0) return;

        if (keepIndices.length === 0) {
          // Entire mesh was outside main sports area
          const mBox = new THREE.Box3().setFromObject(mesh);
          const mCenter = new THREE.Vector3();
          mBox.getCenter(mCenter);
          if (hasTerrainUnderneath(mCenter, mesh)) {
            mesh.visible = false;
          } else {
            mesh.material = findCampusGrassMaterial();
          }
          return;
        }

        // Keep only the Main Football Ground triangles on the original pitch mesh
        const clonedGeo = geo.clone();
        clonedGeo.clearGroups();
        clonedGeo.setIndex(keepIndices);
        mesh.geometry = clonedGeo;

        // Check if terrain exists under the removed hostel triangles; if not, patch seamlessly with grass material
        const sampleIdx = hostelIndices[0];
        const samplePt = new THREE.Vector3().fromBufferAttribute(pos, sampleIdx).applyMatrix4(mesh.matrixWorld);
        if (!hasTerrainUnderneath(samplePt, mesh) && mesh.parent) {
          const patchGeo = geo.clone();
          patchGeo.clearGroups();
          patchGeo.setIndex(hostelIndices);
          const patchMesh = new THREE.Mesh(patchGeo, findCampusGrassMaterial());
          patchMesh.name = 'IIITK_Hostel_Grass_Patch';
          patchMesh.position.copy(mesh.position);
          patchMesh.quaternion.copy(mesh.quaternion);
          patchMesh.scale.copy(mesh.scale);
          patchMesh.receiveShadow = true;
          mesh.parent.add(patchMesh);
        }
      }

      function removeOrBlendPitchMesh(obj, center) {
        if (hasTerrainUnderneath(center, obj)) {
          obj.visible = false;
        } else {
          obj.material = findCampusGrassMaterial();
        }
      }

      function hideHostelFootballPitch() {
        if (typeof scene === 'undefined') return;
        cacheLandmarkPositions();

        const excludeStrict = /tree|palm|leaf|leaves|foliage|trunk|bush|lamp|light|sky|window|door|roof|anamudi|manimala|sahyadri|meenachil|academic|admin|dining|bungalow|substation|basketball/i;
        const pitchNameRegex = /football|soccer|pitch|turf|field|goalpost|goal[\s_-]*post|rec[\s_-]*court/i;

        const hiddenBoxes = [];
        const box = new THREE.Box3();
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();

        scene.traverse((obj) => {
          if (!obj.isMesh || !obj.visible || isCustomProtected(obj) || processedMeshes.has(obj)) return;
          const nm = obj.name || '';
          const parentNm = obj.parent ? (obj.parent.name || '') : '';
          if (excludeStrict.test(nm)) return;

          box.setFromObject(obj);
          box.getCenter(center);
          box.getSize(size);

          const maxXZ = Math.max(size.x, size.z);
          const minXZ = Math.min(size.x, size.z);
          const hasPitchTex = meshHasPitchTexture(obj);
          const isNamedPitch = pitchNameRegex.test(nm) || pitchNameRegex.test(parentNm);

          // Case 1: Merged mesh containing BOTH football pitches
          if ((hasPitchTex || isNamedPitch) && maxXZ > 85) {
            processedMeshes.add(obj);
            stripHostelTrianglesFromMergedPitch(obj);
            console.log('[Hostel Pitch Remover] Stripped hostel pitch from merged mesh:', nm || parentNm);
            return;
          }

          // Never touch giant campus terrain or tall buildings
          if (maxXZ > 85 || size.y > 18) return;
          // Never touch the main Football Ground or Basketball Court
          if (isNearMainSportsArea(center.x, center.z)) return;

          // Case 2: Separate sloped/flat mesh with football pitch texture OR pitch name
          if ((hasPitchTex && minXZ >= 5.0) || (isNamedPitch && minXZ >= 4.0)) {
            processedMeshes.add(obj);
            removeOrBlendPitchMesh(obj, center);
            hiddenBoxes.push(box.clone());
            console.log('[Hostel Pitch Remover] Removed pitch mesh:', nm || parentNm, size);
            return;
          }

          // Case 3: Unnamed bright-green rectangular pitch sitting in the Anamudi/Manimala hostel zone
          if (isInHostelPitchZone(center.x, center.z) && minXZ >= 7.0 && maxXZ <= 65 && size.y <= 14) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            const isVividGreen = mats.some((m) => m && m.color && m.color.g > 0.34 && m.color.g > m.color.r * 1.35 && m.color.g > m.color.b * 1.35);
            if (isVividGreen && !/road|path|asphalt/i.test(nm)) {
              processedMeshes.add(obj);
              removeOrBlendPitchMesh(obj, center);
              hiddenBoxes.push(box.clone());
              console.log('[Hostel Pitch Remover] Removed unnamed green pitch:', nm || parentNm, size);
            }
          }
        });

        // Clean up any separate white lines / goalposts sitting right on top of the removed pitch
        if (hiddenBoxes.length > 0) {
          scene.traverse((obj) => {
            if (!obj.isMesh || !obj.visible || isCustomProtected(obj)) return;
            if (excludeStrict.test(obj.name || '')) return;
            box.setFromObject(obj);
            box.getCenter(center);
            box.getSize(size);
            if (size.x > 55 || size.z > 55 || size.y > 8) return;

            for (const hb of hiddenBoxes) {
              if (
                center.x >= hb.min.x - 1.5 && center.x <= hb.max.x + 1.5 &&
                center.z >= hb.min.z - 1.5 && center.z <= hb.max.z + 1.5 &&
                center.y >= hb.min.y - 2.0 && center.y <= hb.max.y + 6.0
              ) {
                obj.visible = false;
                break;
              }
            }
          });
        }
      }

      // Backup: Hold SHIFT + Click directly on any stray pitch mesh to hide/blend it & log its exact name
      function bindShiftClickBackup() {
        if (shiftClickBound || typeof camera === 'undefined') return;
        const canvas = (typeof renderer !== 'undefined' && renderer && renderer.domElement)
          ? renderer.domElement
          : document.querySelector('canvas');
        if (!canvas) return;
        shiftClickBound = true;

        canvas.addEventListener('click', (e) => {
          if (!e.shiftKey || typeof scene === 'undefined') return;
          const rect = canvas.getBoundingClientRect();
          const ndc = new THREE.Vector2(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
          );
          const rc = new THREE.Raycaster();
          rc.setFromCamera(ndc, camera);
          const hits = rc.intersectObjects(scene.children, true).filter((h) => h.object && h.object.isMesh && h.object.visible);
          if (hits.length === 0) return;

          const hit = hits[0];
          const m = hit.object;
          const b = new THREE.Box3().setFromObject(m);
          const s = new THREE.Vector3();
          const c = new THREE.Vector3();
          b.getSize(s);
          b.getCenter(c);
          console.log('[SHIFT+CLICK INSPECT]', {
            name: m.name,
            parent: m.parent ? m.parent.name : '',
            size: s,
            hasMap: !!(m.material && m.material.map),
            isArrayMat: Array.isArray(m.material)
          });

          if (Math.max(s.x, s.z) < 90 && !isCustomProtected(m)) {
            removeOrBlendPitchMesh(m, c);
          }
        });
      }

      setInterval(() => {
        hideHostelFootballPitch();
        bindShiftClickBackup();
      }, 700);
    })();
    // =========================================================================
    // CUSTOM 3D MAIN ENTRANCE SPLIT ROAD (Aligned to Existing Road + Clears Middle Trees)
    // =========================================================================
    (function setupMainEntranceSplitRoad() {
      // Quick tweak settings (thevai na mattum indha numbers-a adjust pannunga)
      const LANE_WIDTH_SCALE = 1.05;  // Road agalam innum perusa venum na 1.2 nu maathunga
      const OUTSIDE_LENGTH = 26.0;    // Gate-ku veliya existing road-oda merge aagura neelam
      const INSIDE_LENGTH = 18.0;     // Gate-ku ulla existing road-oda merge aagura neelam
      const TREE_CLEAR_MARGIN = 2.4;  // Road orathula irukura trees clear panna margin (innum clear venum na 3.5)
      const BOARD_SHIFT_X = 0.0;      // Split center konjam left/right nagartha (-1.0 or +1.0)

      let splitRoadGroup = null;
      let builtGateSignature = null;
      let activeRoadFrame = null;

      function isCustomProtected(obj) {
        let p = obj;
        while (p) {
          if (
            (p.name && p.name.startsWith('IIITK_')) ||
            (typeof routeGroup !== 'undefined' && p === routeGroup) ||
            (typeof permanentEntrancesGroup !== 'undefined' && p === permanentEntrancesGroup)
          ) return true;
          p = p.parent;
        }
        return false;
      }

      // Read true sRGB color channels across all Three.js versions
      function getSRGBChannels(color) {
        const hex = (typeof THREE.SRGBColorSpace !== 'undefined')
          ? color.getHex(THREE.SRGBColorSpace)
          : color.getHex();
        return {
          r: ((hex >> 16) & 255) / 255,
          g: ((hex >> 8) & 255) / 255,
          b: (hex & 255) / 255,
          hexStr: '#' + hex.toString(16).padStart(6, '0')
        };
      }

      function markTextureSRGB(tex) {
        if ('colorSpace' in tex && typeof THREE.SRGBColorSpace !== 'undefined') {
          tex.colorSpace = THREE.SRGBColorSpace;
        } else if ('encoding' in tex && typeof THREE.sRGBEncoding !== 'undefined') {
          tex.encoding = THREE.sRGBEncoding;
        }
        tex.needsUpdate = true;
        return tex;
      }

      function findGateObject() {
        let gateObj = scene.getObjectByName('IIITK_Main_Entrance_Gate');
        if (!gateObj) {
          scene.traverse((obj) => {
            if (!gateObj && obj.name && /iiitk[\s_-]*main[\s_-]*entrance[\s_-]*gate/i.test(obj.name)) {
              gateObj = obj;
            }
          });
        }
        return gateObj;
      }

      // Collect existing campus road meshes, terrain meshes & exact grass/road materials
      function collectSceneSurfaces(gateCenter) {
        const roadMeshes = [];
        const terrainMeshes = [];
        let roadHex = '#5f7288';
        let roadRoughness = 0.88;
        let grassMat = null;
        let bestRoadDist = Infinity;
        let bestGrassArea = 0;

        const b = new THREE.Box3();
        const c = new THREE.Vector3();
        const s = new THREE.Vector3();

        const skipAll = /tree|palm|coconut|leaf|leaves|foliage|trunk|bush|lamp|light|pole|sky|window|door|roof|hostel|academic|admin|dining|bungalow|substation|basketball|football|pitch/i;
        const roadNameRe = /road|path|walk|street|asphalt|way|drive|lane/i;

        scene.traverse((obj) => {
          if (!obj.isMesh || !obj.visible || obj.isInstancedMesh || isCustomProtected(obj)) return;
          const nm = obj.name || '';
          if (skipAll.test(nm)) return;

          b.setFromObject(obj);
          b.getCenter(c);
          b.getSize(s);

          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          const mat = mats.find((m) => m && m.color && !m.map);

          if (mat) {
            const col = getSRGBChannels(mat.color);
            const area = s.x * s.z;

            // Main campus grass terrain
            if (area > 6000 && col.g > col.r * 1.12 && col.g > col.b * 1.02) {
              terrainMeshes.push(obj);
              if (area > bestGrassArea) {
                bestGrassArea = area;
                grassMat = mat;
              }
              return;
            }

            // Existing slate-grey campus roads (supports single merged campus road mesh too)
            const isSlateGrey =
              col.r > 0.22 && col.r < 0.68 &&
              col.g > 0.25 && col.g < 0.72 &&
              col.b > 0.28 && col.b < 0.80 &&
              Math.abs(col.r - col.g) < 0.16 &&
              col.b >= col.r - 0.04 &&
              !(col.g > col.r + 0.12);

            if ((roadNameRe.test(nm) || isSlateGrey) && Math.max(s.x, s.z) > 6) {
              roadMeshes.push(obj);
              const d = Math.hypot(c.x - gateCenter.x, c.z - gateCenter.z);
              if (d < bestRoadDist) {
                bestRoadDist = d;
                roadHex = col.hexStr;
                if (typeof mat.roughness === 'number') roadRoughness = mat.roughness;
              }
              return;
            }
          }

          if (s.x > 40 || s.z > 40) {
            terrainMeshes.push(obj);
          }
        });

        return {
          roadMeshes,
          terrainMeshes,
          allGroundMeshes: [...terrainMeshes, ...roadMeshes],
          roadHex,
          roadRoughness,
          grassMat
        };
      }

      // Detect exact gate arch span & center (excluding the red guard cabin on the left)
      function analyzeGateFrame(gateObj) {
        gateObj.updateWorldMatrix(true, true);
        const fullBox = new THREE.Box3().setFromObject(gateObj);
        const fullSize = new THREE.Vector3();
        fullBox.getSize(fullSize);

        const archPts = [];
        const fallbackPts = [];
        const tmp = new THREE.Vector3();
        const mBox = new THREE.Box3();
        const mCenter = new THREE.Vector3();
        const mSize = new THREE.Vector3();

        gateObj.traverse((m) => {
          if (!m.isMesh || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position) return;
          mBox.setFromObject(m);
          mBox.getCenter(mCenter);
          mBox.getSize(mSize);

          const mats = Array.isArray(m.material) ? m.material : [m.material];
          const mat = mats[0];
          const col = mat && mat.color ? getSRGBChannels(mat.color) : null;

          const isOrangePillar = col && col.r > 0.65 && col.g > 0.35 && col.g < 0.85 && col.b < 0.38;
          const isUpperWhiteArch =
            col &&
            col.r > 0.80 && col.g > 0.80 && col.b > 0.80 &&
            (mCenter.y > fullBox.min.y + fullSize.y * 0.52 || Math.max(mSize.x, mSize.z) > 4.5);

          const pos = m.geometry.attributes.position;
          const step = Math.max(1, Math.floor(pos.count / 24));
          for (let i = 0; i < pos.count; i += step) {
            tmp.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
            const pt2 = new THREE.Vector2(tmp.x, tmp.z);
            fallbackPts.push(pt2);
            if (isOrangePillar || isUpperWhiteArch) archPts.push(pt2);
          }
        });

        const pts = archPts.length >= 12 ? archPts : fallbackPts;
        if (pts.length < 2) return null;

        let meanX = 0, meanZ = 0;
        for (const p of pts) {
          meanX += p.x;
          meanZ += p.y;
        }
        meanX /= pts.length;
        meanZ /= pts.length;

        let sxx = 0, szz = 0, sxz = 0;
        for (const p of pts) {
          const dx = p.x - meanX;
          const dz = p.y - meanZ;
          sxx += dx * dx;
          szz += dz * dz;
          sxz += dx * dz;
        }
        const principalAngle = 0.5 * Math.atan2(2 * sxz, sxx - szz);
        const spanAxis = new THREE.Vector3(Math.cos(principalAngle), 0, Math.sin(principalAngle)).normalize();

        let minU = Infinity, maxU = -Infinity;
        for (const p of pts) {
          const u = (p.x - meanX) * spanAxis.x + (p.y - meanZ) * spanAxis.z;
          if (u < minU) minU = u;
          if (u > maxU) maxU = u;
        }
        const archSpan = Math.max(12.0, maxU - minU);
        const midU = (minU + maxU) * 0.5;
        const origin = new THREE.Vector3(
          meanX + spanAxis.x * midU,
          fullBox.min.y,
          meanZ + spanAxis.z * midU
        );

        // Forward direction pointing INTO the campus (Admin / Academic complex)
        let forward = new THREE.Vector3(-spanAxis.z, 0, spanAxis.x).normalize();
        const adminObj = scene.getObjectByName('IIITK_Admin_Block') || scene.getObjectByName('IIITK_Academic_Complex');
        const campusTarget = new THREE.Vector3(0, fullBox.min.y, 0);
        if (adminObj) {
          new THREE.Box3().setFromObject(adminObj).getCenter(campusTarget);
        }
        const toCampus = new THREE.Vector3().subVectors(campusTarget, origin).setY(0);
        if (toCampus.lengthSq() > 1.0 && forward.dot(toCampus) < 0) {
          forward.negate();
        }

        // Local frame: +X = Right (OUT), -X = Left (IN), -Z = INTO campus, +Z = OUTSIDE gate
        const up = new THREE.Vector3(0, 1, 0);
        const basisX = new THREE.Vector3().crossVectors(forward, up).normalize();
        const basisZ = forward.clone().negate().normalize();
        origin.addScaledVector(basisX, BOARD_SHIFT_X);

        return { origin, basisX, basisY: up, basisZ, archSpan, fullBox };
      }

      // Raycast across existing road meshes to trace exact centerline X(z) & road width
      function traceExistingRoadSpine(frame, roadMeshes, zStart, zEnd) {
        const { origin, basisX, basisZ } = frame;
        const rc = new THREE.Raycaster();
        const down = new THREE.Vector3(0, -1, 0);
        const widths = [];

        function findRoadIntervalsAtZ(lz, searchCenterX, searchHalfSpan) {
          const hitsX = [];
          const stepX = 0.55;
          const xMin = searchCenterX - searchHalfSpan;
          const xMax = searchCenterX + searchHalfSpan;

          for (let lx = xMin; lx <= xMax; lx += stepX) {
            const wx = origin.x + basisX.x * lx + basisZ.x * lz;
            const wz = origin.z + basisX.z * lx + basisZ.z * lz;
            rc.set(new THREE.Vector3(wx, origin.y + 30, wz), down);
            const hits = rc.intersectObjects(roadMeshes, false);
            if (hits.some((h) => h.point.y >= origin.y - 12 && h.point.y <= origin.y + 12)) {
              hitsX.push(lx);
            }
          }

          const intervals = [];
          let start = null, prev = null;
          for (const x of hitsX) {
            if (start === null) {
              start = prev = x;
            } else if (x - prev <= stepX * 1.8) {
              prev = x;
            } else {
              intervals.push({ center: (start + prev) * 0.5, width: prev - start + stepX });
              start = prev = x;
            }
          }
          if (start !== null) {
            intervals.push({ center: (start + prev) * 0.5, width: prev - start + stepX });
          }
          return intervals;
        }

        function traceDirection(dirSign, maxDist) {
          const pts = [{ z: 0, x: 0 }];
          let prevX = 0;
          let slope = 0;
          const stepZ = 2.0;

          for (let d = stepZ; d <= maxDist + 1.0; d += stepZ) {
            const lz = dirSign * d;
            const predX = prevX + slope * stepZ;
            const intervals = roadMeshes.length > 0 ? findRoadIntervalsAtZ(lz, predX, 11.0) : [];

            let chosen = null;
            let bestScore = Infinity;
            for (const iv of intervals) {
              if (iv.width < 1.2 || iv.width > 14.0) continue;
              const dist = Math.abs(iv.center - predX);
              if (dist < 6.5 && dist < bestScore) {
                bestScore = dist;
                chosen = iv;
              }
            }

            if (chosen) {
              const newX = chosen.center;
              const instSlope = (newX - prevX) / stepZ;
              slope = slope * 0.45 + THREE.MathUtils.clamp(instSlope, -1.05, 1.05) * 0.55;
              prevX = newX;
              if (chosen.width >= 2.2 && chosen.width <= 8.5) widths.push(chosen.width);
            } else {
              prevX = predX;
            }
            pts.push({ z: lz, x: prevX });
          }

          // Smooth minor jitter along traced spine
          for (let pass = 0; pass < 2; pass++) {
            const copy = pts.map((p) => p.x);
            for (let i = 1; i < pts.length - 1; i++) {
              pts[i].x = copy[i - 1] * 0.25 + copy[i] * 0.5 + copy[i + 1] * 0.25;
            }
          }
          return pts;
        }

        const outPts = traceDirection(1, zStart);
        const inPts = traceDirection(-1, -zEnd);

        widths.sort((a, b) => a - b);
        const existingRoadW = widths.length > 0 ? widths[Math.floor(widths.length * 0.5)] : 4.4;

        function lookupPts(pts, absZ) {
          if (absZ <= 0) return 0;
          const idx = absZ / 2.0;
          const i0 = Math.min(pts.length - 1, Math.floor(idx));
          const i1 = Math.min(pts.length - 1, i0 + 1);
          const f = idx - i0;
          return THREE.MathUtils.lerp(pts[i0].x, pts[i1].x, f);
        }

        return {
          existingRoadW: THREE.MathUtils.clamp(existingRoadW, 3.4, 7.0),
          getRoadX(z) {
            return z >= 0 ? lookupPts(outPts, z) : lookupPts(inPts, -z);
          }
        };
      }

      // Clean lane surface texture matching exact existing campus road color
      function createLaneTexture(roadHex, isLeftLane, lengthUnits) {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 512;
        const ctx = c.getContext('2d');

        ctx.fillStyle = roadHex;
        ctx.fillRect(0, 0, 256, 512);

        // Subtle crisp white outer edge + dashed center divider
        ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
        if (isLeftLane) {
          ctx.fillRect(8, 0, 8, 512);
          for (let y = 20; y < 512; y += 96) {
            ctx.fillRect(246, y, 6, 46);
          }
        } else {
          ctx.fillRect(240, 0, 8, 512);
          for (let y = 20; y < 512; y += 96) {
            ctx.fillRect(4, y, 6, 46);
          }
        }

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(1, Math.max(3, Math.round(lengthUnits / 8)));
        return markTextureSRGB(tex);
      }

      // Crisp white painted road marking texture: "IN ↑" (Left) or "↓ OUT" (Right)
      function createLaneMarkingTexture(isInLane) {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 512;
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, 256, 512);

        ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (isInLane) {
          // Bold upward arrow pointing INTO campus (-Z)
          ctx.beginPath();
          ctx.moveTo(128, 36);
          ctx.lineTo(208, 156);
          ctx.lineTo(156, 156);
          ctx.lineTo(156, 294);
          ctx.lineTo(100, 294);
          ctx.lineTo(100, 156);
          ctx.lineTo(48, 156);
          ctx.closePath();
          ctx.fill();

          ctx.font = '900 104px "Segoe UI", system-ui, sans-serif';
          ctx.fillText('IN', 128, 408);
        } else {
          // "OUT" + bold downward arrow pointing OUT of campus (+Z)
          ctx.font = '900 92px "Segoe UI", system-ui, sans-serif';
          ctx.fillText('OUT', 128, 108);

          ctx.beginPath();
          ctx.moveTo(128, 476);
          ctx.lineTo(208, 356);
          ctx.lineTo(156, 356);
          ctx.lineTo(156, 218);
          ctx.lineTo(100, 218);
          ctx.lineTo(100, 356);
          ctx.lineTo(48, 356);
          ctx.closePath();
          ctx.fill();
        }

        return markTextureSRGB(new THREE.CanvasTexture(c));
      }

      // Remove palm trees / bushes standing on the gate road corridor (handles Mesh & InstancedMesh)
      function clearTreesOnGateRoad(roadData) {
        if (!roadData || typeof scene === 'undefined') return;
        const { origin, basisX, basisZ, zStart, zEnd, getCorridorBounds } = roadData;

        const treeNameRe = /tree|palm|coconut|trunk|leaf|leaves|foliage|canopy|crown|frond|bush|plant|shrub/i;
        const skipNonTreeRe = /terrain|ground|land|hill|road|path|walk|street|asphalt|building|block|hostel|admin|academic|dining|bungalow|substation|gate|arch|pillar|cabin|guard|board|sky|lamp|light|pole|football|basketball|court/i;

        function worldToLocalXZ(wx, wz) {
          const dx = wx - origin.x;
          const dz = wz - origin.z;
          return {
            lx: dx * basisX.x + dz * basisX.z,
            lz: dx * basisZ.x + dz * basisZ.z
          };
        }

        function isInsideRoadCorridor(wx, wz, extraMargin) {
          const { lx, lz } = worldToLocalXZ(wx, wz);
          if (lz < zEnd - 1.5 || lz > zStart + 2.0) return false;
          const bounds = getCorridorBounds(lz);
          return lx >= bounds.minX - extraMargin && lx <= bounds.maxX + extraMargin;
        }

        function looksLikeTreePart(mesh, size) {
          const nm = mesh.name || '';
          const pNm = mesh.parent ? (mesh.parent.name || '') : '';
          if (skipNonTreeRe.test(nm)) return false;
          if (treeNameRe.test(nm) || treeNameRe.test(pNm)) return true;

          // Unnamed low-poly palm trunks (brown) or foliage (green)
          const maxXZ = Math.max(size.x, size.z);
          if (maxXZ > 15 || size.y > 28 || size.y < 0.8) return false;

          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          return mats.some((m) => {
            if (!m || !m.color) return false;
            const c = getSRGBChannels(m.color);
            const isGreenLeaf = c.g > 0.28 && c.g > c.r * 1.12 && c.g > c.b * 1.12;
            const isBrownTrunk = c.r > 0.25 && c.r > c.g && c.g > c.b * 1.05 && c.b < 0.45 && maxXZ < 4.5 && size.y >= 2.0;
            return isGreenLeaf || isBrownTrunk;
          });
        }

        const removedCenters = [];
        const box = new THREE.Box3();
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();

        // Pass 1: Remove tree trunks/groups & instanced trees inside the gate road corridor
        scene.traverse((obj) => {
          if (!obj.isMesh || !obj.visible || isCustomProtected(obj)) return;
          if (skipNonTreeRe.test(obj.name || '')) return;

          if (obj.isInstancedMesh && obj.geometry) {
            if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
            const gb = obj.geometry.boundingBox;
            if (!gb) return;
            const gs = new THREE.Vector3();
            gb.getSize(gs);
            if (!looksLikeTreePart(obj, gs)) return;

            obj.updateWorldMatrix(true, false);
            const instMat = new THREE.Matrix4();
            const worldMat = new THREE.Matrix4();
            const pos = new THREE.Vector3();
            const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
            let changed = false;

            for (let i = 0; i < obj.count; i++) {
              obj.getMatrixAt(i, instMat);
              worldMat.multiplyMatrices(obj.matrixWorld, instMat);
              pos.setFromMatrixPosition(worldMat);
              if (isInsideRoadCorridor(pos.x, pos.z, TREE_CLEAR_MARGIN)) {
                obj.setMatrixAt(i, zeroMat);
                removedCenters.push({ x: pos.x, z: pos.z });
                changed = true;
              }
            }
            if (changed) obj.instanceMatrix.needsUpdate = true;
            return;
          }

          box.setFromObject(obj);
          box.getCenter(center);
          box.getSize(size);
          if (!looksLikeTreePart(obj, size)) return;

          if (isInsideRoadCorridor(center.x, center.z, TREE_CLEAR_MARGIN)) {
            // If parent is a compact tree group (trunk + fronds), hide the whole tree cleanly
            if (obj.parent && obj.parent !== scene && !isCustomProtected(obj.parent)) {
              const pBox = new THREE.Box3().setFromObject(obj.parent);
              const pSize = new THREE.Vector3();
              pBox.getSize(pSize);
              if (Math.max(pSize.x, pSize.z) < 16 && pSize.y < 30) {
                obj.parent.visible = false;
                removedCenters.push({ x: center.x, z: center.z });
                return;
              }
            }
            obj.visible = false;
            removedCenters.push({ x: center.x, z: center.z });
          }
        });

        // Pass 2: Clean up any separate palm canopy/frond meshes sitting right above a removed trunk
        if (removedCenters.length > 0) {
          scene.traverse((obj) => {
            if (!obj.isMesh || !obj.visible || obj.isInstancedMesh || isCustomProtected(obj)) return;
            box.setFromObject(obj);
            box.getCenter(center);
            box.getSize(size);
            if (!looksLikeTreePart(obj, size)) return;

            for (const rcPt of removedCenters) {
              if (Math.hypot(center.x - rcPt.x, center.z - rcPt.z) < 4.5) {
                obj.visible = false;
                break;
              }
            }
          });
        }
      }

      function buildSplitRoad() {
        if (typeof scene === 'undefined' || typeof THREE === 'undefined') return;
        const gateObj = findGateObject();
        if (!gateObj) return;

        const frame = analyzeGateFrame(gateObj);
        if (!frame) return;

        const sig = [
          gateObj.uuid,
          frame.fullBox.min.x.toFixed(1),
          frame.fullBox.max.x.toFixed(1),
          frame.fullBox.min.z.toFixed(1),
          frame.fullBox.max.z.toFixed(1)
        ].join('_');

        if (builtGateSignature === sig && splitRoadGroup) {
          clearTreesOnGateRoad(activeRoadFrame);
          return;
        }

        const { origin, basisX, basisY, basisZ, archSpan } = frame;
        const surfaces = collectSceneSurfaces(origin);

        const zStart = OUTSIDE_LENGTH;
        const zEnd = -INSIDE_LENGTH;
        const totalLen = zStart - zEnd;

        // Trace the real existing road centerline outside & inside the gate
        const spine = traceExistingRoadSpine(frame, surfaces.roadMeshes, zStart, zEnd);

        const rc = new THREE.Raycaster();
        const down = new THREE.Vector3(0, -1, 0);

        function sampleSurfaceRelY(lx, lz) {
          if (surfaces.allGroundMeshes.length === 0) return 0;
          const wx = origin.x + basisX.x * lx + basisZ.x * lz;
          const wz = origin.z + basisX.z * lx + basisZ.z * lz;
          rc.set(new THREE.Vector3(wx, origin.y + 30, wz), down);
          const hits = rc.intersectObjects(surfaces.allGroundMeshes, false);
          let highestY = -Infinity;
          for (const h of hits) {
            if (h.point.y >= origin.y - 12 && h.point.y <= origin.y + 12) {
              if (h.point.y > highestY) highestY = h.point.y;
            }
          }
          return highestY > -Infinity ? (highestY - origin.y) : 0;
        }

        // Dynamic lane sizing: wide under both arches, tapering cleanly into existing road at both ends
        const fullLaneW = THREE.MathUtils.clamp(archSpan * 0.245 * LANE_WIDTH_SCALE, 4.2, 7.6);
        const endLaneW = Math.max(spine.existingRoadW * 0.50, 2.0);
        const archOffsetX = THREE.MathUtils.clamp(archSpan * 0.30, fullLaneW * 0.85 + 2.3, archSpan * 0.355);

        const flatHalfZ = 3.0;       // Straight passage directly under the two arches
        const splitEndOutZ = 14.5;   // Where Left & Right merge outside the gate
        const splitEndInZ = 11.5;    // Where Left & Right merge inside the gate

        function smooth01(t) {
          const c = THREE.MathUtils.clamp(t, 0, 1);
          return c * c * (3 - 2 * c);
        }

        function splitBulge(z) {
          const az = Math.abs(z);
          const sEnd = z >= 0 ? splitEndOutZ : splitEndInZ;
          if (az <= flatHalfZ) return 1.0;
          if (az >= sEnd) return 0.0;
          return 1.0 - smooth01((az - flatHalfZ) / (sEnd - flatHalfZ));
        }

        function spineCenterX(z) {
          const az = Math.abs(z);
          const alignEnd = z >= 0 ? splitEndOutZ + 1.5 : splitEndInZ + 1.5;
          if (az <= flatHalfZ) return 0;
          const blend = smooth01((az - flatHalfZ) / (alignEnd - flatHalfZ));
          return spine.getRoadX(z) * blend;
        }

        function laneWidthAtZ(z) {
          const az = Math.abs(z);
          const taperStart = z >= 0 ? splitEndOutZ : splitEndInZ;
          const endLen = z >= 0 ? zStart : -zEnd;
          if (az <= taperStart) return fullLaneW;
          const t = smooth01((az - taperStart) / Math.max(2.0, endLen - taperStart));
          return THREE.MathUtils.lerp(fullLaneW, endLaneW, t);
        }

        function laneCenterX(side, z) {
          const lw = laneWidthAtZ(z);
          const mergeOffset = lw * 0.5;
          const offset = mergeOffset + (archOffsetX - mergeOffset) * splitBulge(z);
          return spineCenterX(z) + side * offset;
        }

        function roadYLiftAtZ(z) {
          // Stay cleanly above old road near gate, then taper flush onto existing road at both ends
          const distFromEnd = Math.min(zStart - z, z - zEnd);
          const endFade = smooth01(distFromEnd / 5.0);
          return THREE.MathUtils.lerp(0.035, 0.24, endFade);
        }

        // Build curved terrain-hugging ribbon for one lane (Left IN or Right OUT)
        function createCurvedLaneMesh(side, mat) {
          const stepsZ = 56;
          const stepsX = 4;
          const positions = [];
          const uvs = [];
          const indices = [];

          for (let iz = 0; iz <= stepsZ; iz++) {
            const fracZ = iz / stepsZ;
            const z = THREE.MathUtils.lerp(zStart, zEnd, fracZ);
            const cx = laneCenterX(side, z);
            const lw = laneWidthAtZ(z);
            const yLift = roadYLiftAtZ(z);

            const dz = 0.25;
            const cxPrev = laneCenterX(side, z + dz);
            const cxNext = laneCenterX(side, z - dz);
            const tx = cxNext - cxPrev;
            const tz = -2 * dz;
            const tLen = Math.hypot(tx, tz) || 1;
            const nx = -tz / tLen;
            const nz = tx / tLen;

            for (let ix = 0; ix <= stepsX; ix++) {
              const u = ix / stepsX;
              const offsetW = (u - 0.5) * lw;
              const px = cx + nx * offsetW;
              const pz = z + nz * offsetW;
              const py = sampleSurfaceRelY(px, pz) + yLift;

              positions.push(px, py, pz);
              uvs.push(u, fracZ);
            }
          }

          const rowStride = stepsX + 1;
          for (let iz = 0; iz < stepsZ; iz++) {
            for (let ix = 0; ix < stepsX; ix++) {
              const a = iz * rowStride + ix;
              const b = a + 1;
              const c = (iz + 1) * rowStride + ix;
              const d = c + 1;
              indices.push(a, b, c);
              indices.push(b, d, c);
            }
          }

          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
          geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
          geo.setIndex(indices);
          geo.computeVertexNormals();

          const mesh = new THREE.Mesh(geo, mat);
          mesh.name = 'IIITK_Main_Entrance_SplitRoad_Part';
          mesh.receiveShadow = true;
          return mesh;
        }

        // Raised native-grass center island around the board (completely buries the old road strip underneath)
        function createCenterBoardIsland(grassMat, curbMat) {
          const grp = new THREE.Group();
          grp.name = 'IIITK_Main_Entrance_SplitRoad_Part';

          const stepsZ = 32;
          const zMaxOut = splitEndOutZ - 0.6;
          const zMaxIn = -(splitEndInZ - 0.6);
          const positions = [];
          const indices = [];
          const leftCurbPts = [];
          const rightCurbPts = [];

          for (let iz = 0; iz <= stepsZ; iz++) {
            const z = THREE.MathUtils.lerp(zMaxOut, zMaxIn, iz / stepsZ);
            const lw = laneWidthAtZ(z);
            const xL = laneCenterX(-1, z) + lw * 0.5 - 0.08;
            const xR = laneCenterX(1, z) - lw * 0.5 + 0.08;
            const xM = (xL + xR) * 0.5;
            const safeXL = Math.min(xL, xM - 0.04);
            const safeXR = Math.max(xR, xM + 0.04);

            const yL = sampleSurfaceRelY(safeXL, z) + 0.30;
            const yM = sampleSurfaceRelY(xM, z) + 0.34;
            const yR = sampleSurfaceRelY(safeXR, z) + 0.30;

            positions.push(safeXL, yL, z);
            positions.push(xM, yM, z);
            positions.push(safeXR, yR, z);

            leftCurbPts.push(new THREE.Vector3(safeXL, yL + 0.04, z));
            rightCurbPts.push(new THREE.Vector3(safeXR, yR + 0.04, z));
          }

          for (let iz = 0; iz < stepsZ; iz++) {
            const r0 = iz * 3;
            const r1 = (iz + 1) * 3;
            indices.push(r0, r0 + 1, r1);
            indices.push(r0 + 1, r1 + 1, r1);
            indices.push(r0 + 1, r0 + 2, r1 + 1);
            indices.push(r0 + 2, r1 + 2, r1 + 1);
          }

          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
          geo.setIndex(indices);
          geo.computeVertexNormals();

          const islandMesh = new THREE.Mesh(geo, grassMat);
          islandMesh.name = 'IIITK_Main_Entrance_SplitRoad_Part';
          islandMesh.receiveShadow = true;
          grp.add(islandMesh);

          [leftCurbPts, rightCurbPts].forEach((pts) => {
            const curve = new THREE.CatmullRomCurve3(pts);
            const curbTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.16, 6, false), curbMat);
            curbTube.name = 'IIITK_Main_Entrance_SplitRoad_Part';
            grp.add(curbTube);
          });

          return grp;
        }

        // Painted white "IN ↑" / "↓ OUT" decal aligned exactly along each lane's forward tangent
        function createPaintedMarking(side, zCenter, tex) {
          const lw = laneWidthAtZ(zCenter);
          const w = Math.min(lw * 0.56, 3.0);
          const h = w * 1.95;
          const geo = new THREE.PlaneGeometry(w, h, 2, 6);
          geo.rotateX(-Math.PI / 2);

          const cx = laneCenterX(side, zCenter);
          const dz = 0.3;
          // Unit forward vector pointing INTO campus (-Z direction)
          const tx = laneCenterX(side, zCenter - dz) - laneCenterX(side, zCenter + dz);
          const tz = -2 * dz;
          const tLen = Math.hypot(tx, tz) || 1;
          const fx = tx / tLen;
          const fz = tz / tLen;
          // Perpendicular right vector (+X when straight)
          const rxVec = -fz;
          const rzVec = fx;

          const yLift = roadYLiftAtZ(zCenter) + 0.055;
          const pos = geo.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const lx = pos.getX(i);
            const lz = pos.getZ(i); // -h/2 = canvas top (front), +h/2 = canvas bottom (back)
            const px = cx + rxVec * lx + fx * (-lz);
            const pz = zCenter + rzVec * lx + fz * (-lz);
            const py = sampleSurfaceRelY(px, pz) + yLift;
            pos.setXYZ(i, px, py, pz);
          }
          pos.needsUpdate = true;
          geo.computeVertexNormals();

          const mat = new THREE.MeshStandardMaterial({
            map: tex,
            transparent: true,
            roughness: 0.55,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -4
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.name = 'IIITK_Main_Entrance_SplitRoad_Part';
          return mesh;
        }

        const leftLaneMat = new THREE.MeshStandardMaterial({
          map: createLaneTexture(surfaces.roadHex, true, totalLen),
          roughness: surfaces.roadRoughness,
          metalness: 0.04,
          polygonOffset: true,
          polygonOffsetFactor: -2
        });
        const rightLaneMat = new THREE.MeshStandardMaterial({
          map: createLaneTexture(surfaces.roadHex, false, totalLen),
          roughness: surfaces.roadRoughness,
          metalness: 0.04,
          polygonOffset: true,
          polygonOffsetFactor: -2
        });

        // Clone native campus grass material so center island matches grass color 100%
        const islandGrassMat = surfaces.grassMat
          ? surfaces.grassMat.clone()
          : new THREE.MeshStandardMaterial({ color: '#5fd17c', roughness: 0.92, metalness: 0.0 });
        islandGrassMat.polygonOffset = true;
        islandGrassMat.polygonOffsetFactor = -3;

        const curbMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.8 });
        const inMarkingTex = createLaneMarkingTexture(true);
        const outMarkingTex = createLaneMarkingTexture(false);

        const g = new THREE.Group();
        g.name = 'IIITK_Main_Entrance_SplitRoad';

        const rotMat = new THREE.Matrix4().makeBasis(basisX, basisY, basisZ);
        g.position.copy(origin);
        g.quaternion.setFromRotationMatrix(rotMat);

        // 1. Wide Left Lane (IN) & Wide Right Lane (OUT) aligned seamlessly to existing road
        g.add(createCurvedLaneMesh(-1, leftLaneMat));
        g.add(createCurvedLaneMesh(1, rightLaneMat));

        // 2. Native-grass center island around the board (hides old road cleanly)
        g.add(createCenterBoardIsland(islandGrassMat, curbMat));

        // 3. Crisp "IN ↑" (Left) & "↓ OUT" (Right) lane arrows pointing straight along each lane
        [7.2, -6.2].forEach((zPos) => {
          g.add(createPaintedMarking(-1, zPos, inMarkingTex));
          g.add(createPaintedMarking(1, zPos, outMarkingTex));
        });

        if (splitRoadGroup) {
          scene.remove(splitRoadGroup);
          splitRoadGroup = null;
        }

        splitRoadGroup = g;
        scene.add(splitRoadGroup);
        builtGateSignature = sig;

        // Save road corridor bounds & clear any palm/trees standing on the road
        activeRoadFrame = {
          origin,
          basisX,
          basisZ,
          zStart,
          zEnd,
          getCorridorBounds(lz) {
            const lw = laneWidthAtZ(lz);
            return {
              minX: laneCenterX(-1, lz) - lw * 0.5,
              maxX: laneCenterX(1, lz) + lw * 0.5
            };
          }
        };
        clearTreesOnGateRoad(activeRoadFrame);
      }

      setInterval(buildSplitRoad, 900);
    })();