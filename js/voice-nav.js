// Standalone Indoor Turn-by-Turn Voice Navigation Module (Indoor Walk Route ONLY)
// Audio-only guidance via browser-native window.speechSynthesis (NO mic, NO SpeechRecognition, NO API keys)
// Supports: Academic Block - 1, Academic Block - 2 (Floors 0-3), Dining Hall (Floors 0-2)

(function () {
  const STORAGE_KEY = 'iiitk_voice_nav_muted';
  const synth = (typeof window !== 'undefined' && 'speechSynthesis' in window) ? window.speechSynthesis : null;

  let isMuted = false;
  try {
    isMuted = localStorage.getItem(STORAGE_KEY) === '1';
  } catch (_) {}

  let selectedVoice = null;
  let activeCues = [];
  let spokenCueIds = new Set();
  let lastSpokenText = '';
  let lastSpokenAt = 0;
  let isPrimed = false;

  // =========================================================================
  // VOICE SELECTION & MOBILE UNLOCK
  // =========================================================================
  function pickBestVoice() {
    if (!synth) return null;
    const voices = synth.getVoices ? synth.getVoices() : [];
    if (!voices || !voices.length) return null;
    const preferred = ['en-in', 'en_in', 'en-gb', 'en_gb', 'en-us', 'en_us'];
    for (const lang of preferred) {
      const hit = voices.find((v) => (v.lang || '').toLowerCase() === lang);
      if (hit) { selectedVoice = hit; return hit; }
    }
    const anyEn = voices.find((v) => (v.lang || '').toLowerCase().startsWith('en'));
    selectedVoice = anyEn || voices[0];
    return selectedVoice;
  }

  if (synth) {
    pickBestVoice();
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', pickBestVoice);
    } else if ('onvoiceschanged' in synth) {
      synth.onvoiceschanged = pickBestVoice;
    }
  }

  function unlock() {
    if (!synth || isMuted || isPrimed) return;
    isPrimed = true;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      u.rate = 1.0;
      synth.speak(u);
    } catch (_) {}
  }

  function cancel() {
    if (!synth) return;
    try { synth.cancel(); } catch (_) {}
  }

  function speak(text, opts = {}) {
    if (!synth || isMuted || !text) return;
    // Strict indoor-only safety gate: never speak while viewing the outdoor campus map
    if (typeof window !== 'undefined' && window.isIndoorMode === false && !opts.allowOutside) return;

    const clean = String(text).replace(/\s+/g, ' ').trim();
    if (!clean) return;

    const now = Date.now();
    if (!opts.force && clean === lastSpokenText && now - lastSpokenAt < 1800) return;

    try {
      if (opts.interrupt !== false) synth.cancel();
      const u = new SpeechSynthesisUtterance(clean);
      const voice = selectedVoice || pickBestVoice();
      if (voice) {
        u.voice = voice;
        u.lang = voice.lang || 'en-IN';
      } else {
        u.lang = 'en-IN';
      }
      u.rate = 1.03;
      u.pitch = 1.0;
      u.volume = 1.0;
      synth.speak(u);
      lastSpokenText = clean;
      lastSpokenAt = now;
    } catch (_) {}
  }

  // =========================================================================
  // INDOOR WALK BAR MUTE / UNMUTE TOGGLE
  // =========================================================================
  function syncButtons() {
    const btn = document.getElementById('walk-btn-voice');
    if (!btn) return;
    btn.textContent = isMuted ? '🔇' : '🔊';
    btn.title = isMuted ? 'Indoor Voice Muted (Click to unmute)' : 'Indoor Voice ON (Click to mute)';
    btn.setAttribute('aria-pressed', String(!isMuted));
    btn.classList.toggle('opacity-60', isMuted);
  }

  function setMuted(muted) {
    isMuted = Boolean(muted);
    try { localStorage.setItem(STORAGE_KEY, isMuted ? '1' : '0'); } catch (_) {}
    if (isMuted) cancel();
    syncButtons();
  }

  function toggleMute() {
    setMuted(!isMuted);
    if (!isMuted) {
      isPrimed = false;
      unlock();
      speak('Indoor voice navigation on.', { interrupt: true, force: true });
    }
    return !isMuted;
  }

  // =========================================================================
  // GEOMETRIC TURN CLASSIFICATION (Signed Angle in Three.js XZ Plane)
  // Right-handed coords (+X right, +Z viewer, +Y up):
  //   crossY = ax*bz - az*bx  =>  >0 = RIGHT turn, <0 = LEFT turn
  // =========================================================================
  function classifyTurnAngle(ax, az, bx, bz) {
    const la = Math.hypot(ax, az);
    const lb = Math.hypot(bx, bz);
    if (la < 1e-5 || lb < 1e-5) return { type: 'straight', deg: 0, phrase: 'Go straight' };

    const ux = ax / la, uz = az / la;
    const vx = bx / lb, vz = bz / lb;
    const cross = ux * vz - uz * vx;
    const dot = Math.max(-1, Math.min(1, ux * vx + uz * vz));
    const deg = (Math.atan2(cross, dot) * 180) / Math.PI;
    const absDeg = Math.abs(deg);

    if (absDeg < 25) return { type: 'straight', deg, phrase: 'Go straight' };
    if (absDeg <= 60) {
      return deg > 0
        ? { type: 'slight_right', deg, phrase: 'Keep slightly right' }
        : { type: 'slight_left', deg, phrase: 'Keep slightly left' };
    }
    if (absDeg <= 135) {
      return deg > 0
        ? { type: 'right', deg, phrase: 'Turn right' }
        : { type: 'left', deg, phrase: 'Turn left' };
    }
    return { type: 'uturn', deg, phrase: 'Turn around' };
  }

  function floorSpokenName(f) {
    if (f === 0) return 'the Ground Floor';
    if (f === 1) return 'the 1st Floor';
    if (f === 2) return 'the 2nd Floor';
    if (f === 3) return 'the 3rd Floor';
    return `Floor ${f}`;
  }

  function cleanDestName(raw) {
    return String(raw || 'your destination')
      .replace(/^F\d\s+|^G\s+/, '')
      .replace(/[^\w\s&()/-]/g, '')
      .replace(/\s+/g, ' ')
      .trim() || 'your destination';
  }

  // =========================================================================
  // INDOOR CUE GENERATOR (Corridors + Aisles + Stairs + Lift Transitions)
  // =========================================================================
  function buildIndoorVoiceCues(segments, destLabel) {
    if (!segments || !segments.length) return [];
    const dest = cleanDestName(destLabel);
    const lookAhead = 4.5; // indoor look-ahead ~4-5m before turns
    const cues = [];

    const segStartDist = [];
    let totalDist = 0;
    segments.forEach((s) => {
      segStartDist.push(totalDist);
      totalDist += s.dist || 0;
    });

    // Compute initial straight corridor run
    let initDist = 0;
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      if (s.type !== 'walk') break;
      initDist += s.dist || 0;
      const nx = segments[i + 1];
      if (nx && nx.type === 'walk') {
        const t = classifyTurnAngle(
          s.to.x - s.from.x, s.to.z - s.from.z,
          nx.to.x - nx.from.x, nx.to.z - nx.from.z
        );
        if (t.type !== 'straight') break;
      }
    }

    cues.push({
      id: 'in_start',
      atDist: 0,
      turnType: 'start',
      text: initDist >= 4
        ? `Starting indoor navigation to ${dest}. Head straight for ${Math.max(5, Math.round(initDist))} meters.`
        : `Starting indoor navigation to ${dest}.`,
    });

    let lastTurnDist = -99;
    let i = 0;
    while (i < segments.length) {
      const s = segments[i];
      const dStart = segStartDist[i];

      // Vertical transition (group consecutive Lift or Stairs segments on the same shaft)
      if (s.type === 'lift_wait' || s.type === 'lift_ride' || s.type === 'stairs') {
        const isLift = s.type === 'lift_wait' || s.type === 'lift_ride';
        const conn = s.connector || (isLift ? 'the Lift' : 'the stairs');
        const fromFloor = s.fromFloor;
        let toFloor = s.toFloor;
        let j = i;
        while (j + 1 < segments.length) {
          const nxt = segments[j + 1];
          const sameKind = isLift
            ? (nxt.type === 'lift_wait' || nxt.type === 'lift_ride' || nxt.type === 'lift_exit')
            : (nxt.type === 'stairs');
          if (sameKind && (!nxt.connector || nxt.connector === conn)) {
            toFloor = nxt.toFloor;
            j++;
          } else break;
        }
        const dirWord = toFloor > fromFloor ? 'up' : 'down';
        const connSpoken = isLift ? 'the Lift' : conn;
        cues.push({
          id: `vert_${i}`,
          atDist: Math.max(0.2, dStart - 0.5),
          turnType: isLift ? 'lift' : 'stairs',
          text: `Take ${connSpoken} ${dirWord} to ${floorSpokenName(toFloor)}.`,
        });

        // Combine exit + immediate corridor turn if applicable
        const exitIdx = j + 1;
        if (exitIdx < segments.length && segments[exitIdx].type === 'walk') {
          const w1 = segments[exitIdx];
          const w2 = segments[exitIdx + 1];
          if (w2 && w2.type === 'walk') {
            const turn = classifyTurnAngle(
              w1.to.x - w1.from.x, w1.to.z - w1.from.z,
              w2.to.x - w2.from.x, w2.to.z - w2.from.z
            );
            if (turn.type !== 'straight' && (w1.dist || 0) <= 14) {
              const phraseLower = turn.phrase.charAt(0).toLowerCase() + turn.phrase.slice(1);
              cues.push({
                id: `exit_${exitIdx}`,
                atDist: segStartDist[exitIdx] + 0.3,
                turnType: turn.type,
                deg: Math.round(turn.deg),
                text: `Exit ${connSpoken} and ${phraseLower}.`,
              });
              lastTurnDist = segStartDist[exitIdx] + (w1.dist || 0);
            }
          }
        }

        i = j + 1;
        continue;
      }

      // Upcoming corridor turn cues (~4-5m look-ahead)
      if (s.type === 'walk' && i + 1 < segments.length && segments[i + 1].type === 'walk') {
        const nx = segments[i + 1];
        const turn = classifyTurnAngle(
          s.to.x - s.from.x, s.to.z - s.from.z,
          nx.to.x - nx.from.x, nx.to.z - nx.from.z
        );
        const turnDist = dStart + (s.dist || 0);
        if (turn.type !== 'straight' && turnDist - lastTurnDist >= 7 && turnDist < totalDist - 2) {
          const trig = Math.max(dStart + 0.4, turnDist - lookAhead);
          const lead = turnDist - trig;
          const phraseLower = turn.phrase.charAt(0).toLowerCase() + turn.phrase.slice(1);
          const cueText = (lead >= 4.0 && (s.dist || 0) >= 12)
            ? `In ${Math.round(lead)} meters, ${phraseLower}.`
            : `${turn.phrase} ahead.`;
          cues.push({
            id: `in_turn_${i}`,
            atDist: trig,
            turnType: turn.type,
            deg: Math.round(turn.deg),
            text: cueText,
          });
          lastTurnDist = turnDist;
        }
      }

      i++;
    }

    cues.push({
      id: 'in_arrival',
      atDist: Math.max(0, totalDist - 1.2),
      turnType: 'arrival',
      text: `You have arrived at ${dest}.`,
    });

    cues.sort((a, b) => a.atDist - b.atDist);
    return cues;
  }

  // =========================================================================
  // LIVE INDOOR WALK SYNC API
  // =========================================================================
  function startSession(cues) {
    cancel();
    activeCues = Array.isArray(cues) ? cues : [];
    spokenCueIds = new Set();
    unlock();
    updateProgress(0);
  }

  function updateProgress(distTraveled) {
    if (!activeCues.length) return;
    if (typeof window !== 'undefined' && window.isIndoorMode === false) return;
    for (let i = 0; i < activeCues.length; i++) {
      const cue = activeCues[i];
      if (distTraveled >= cue.atDist && !spokenCueIds.has(cue.id)) {
        spokenCueIds.add(cue.id);
        speak(cue.text, { interrupt: cue.turnType === 'arrival' || cue.turnType === 'lift' || cue.turnType === 'stairs' });
      }
    }
  }

  function announceArrival(destLabel) {
    const arrivalCue = activeCues.find((c) => c.turnType === 'arrival');
    if (arrivalCue && !spokenCueIds.has(arrivalCue.id)) {
      spokenCueIds.add(arrivalCue.id);
      speak(arrivalCue.text, { interrupt: true, force: true });
    } else if (!arrivalCue) {
      speak(`You have arrived at ${cleanDestName(destLabel)}.`, { interrupt: true, force: true });
    }
  }

  function stopSession() {
    cancel();
    activeCues = [];
    spokenCueIds = new Set();
  }

  function bindVoiceUI() {
    document.getElementById('walk-btn-voice')?.addEventListener('click', toggleMute);
    syncButtons();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindVoiceUI);
    else bindVoiceUI();
  }

  window.VoiceNav = {
    isMuted: () => isMuted,
    setMuted,
    toggleMute,
    syncButtons,
    unlock,
    cancel,
    speak,
    classifyTurnAngle,
    buildIndoorVoiceCues,
    startSession,
    updateProgress,
    announceArrival,
    stopSession,
  };
})();
