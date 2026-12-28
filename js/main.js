// 6. ANIMATION LOOP & AUTO-LOAD ./public/Collegemap.glb
    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      const dt = clock.getDelta();

      if (isWalkingRoute && !window.isIndoorMode) {
        camAnimPos = null;
        camAnimTarget = null;
        updateRouteWalk();
      } else if (camAnimPos && camAnimTarget) {
        camera.position.lerp(camAnimPos, Math.min(1, dt * 4));
        controls.target.lerp(camAnimTarget, Math.min(1, dt * 4));
        if (camera.position.distanceTo(camAnimPos) < 1.0) {
          camAnimPos = null;
          camAnimTarget = null;
        }
      }

      if (routeCurve && routePulseMesh) {
        const t = (clock.getElapsedTime() * 0.18) % 1;
        routePulseMesh.position.copy(routeCurve.getPointAt(t));
      }

      if (typeof updateIndoorNav === 'function') {
        updateIndoorNav(clock.getElapsedTime());
      }

      controls.update();
      updatePins();
      renderer.render(scene, camera);
    }

    window.onload = () => {
      animate();
      const loader = new THREE.GLTFLoader();
      const draco = new THREE.DRACOLoader();
      draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
      loader.setDRACOLoader(draco);

      loader.load(
        './Collegemap_diorama.glb',
        (gltf) => mountCampusGLB(gltf.scene, 'Collegemap.glb'),
        undefined,
        () => {
          document.getElementById('status-badge').textContent = 'CLICK LOAD .GLB';
          showToast('Click "Load .GLB" at top right to select Collegemap.glb');
        }
      );
    };