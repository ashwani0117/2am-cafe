/**
 * LofiAudio — 3-Track BTS Lo-Fi Inspired Study Music Engine
 * ----------------------------------------------------------
 * Uses the Web Audio API to play 3 copyright-safe original lo-fi instrumental
 * loops inspired by the moods of:
 *   1. "pied-piper" — Dreamy hypnotic groove (mid-tempo Rhodes + warm bass)
 *   2. "telepathy"  — Upbeat funky shimmer (bright electric piano + soft pulse)
 *   3. "coffee"     — Cozy café jazz 7th chords + gentle late-night rain
 */

window.LofiAudio = (function () {
  const TRACKS = {
    off: { id: 'off', label: 'Off' },
    'pied-piper': {
      id: 'pied-piper',
      label: 'Pied Piper Vibe (Lo-Fi)',
      intervalMs: 2200,
      rain: false,
      chords: [
        [164.81, 196.0, 246.94, 311.13], // Emaj7/E flavor
        [146.83, 185.0, 220.0, 277.18],  // Dmaj7
        [130.81, 164.81, 196.0, 246.94], // Cmaj7
        [123.47, 155.56, 185.0, 233.08]  // B7-ish dreamy resolve
      ],
      bass: [82.41, 73.42, 65.41, 61.74]
    },
    telepathy: {
      id: 'telepathy',
      label: 'Telepathy Vibe (Funky)',
      intervalMs: 1450,
      rain: false,
      chords: [
        [220.0, 261.63, 329.63, 392.0],  // Am7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [196.0, 246.94, 293.66, 392.0],  // G6
        [164.81, 196.0, 246.94, 293.66]  // Em7
      ],
      bass: [110.0, 87.31, 98.0, 82.41]
    },
    coffee: {
      id: 'coffee',
      label: 'Coffee Vibe (Cafe Rain)',
      intervalMs: 3200,
      rain: true,
      chords: [
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [164.81, 196.0, 246.94, 293.66], // Em7
        [146.83, 174.61, 220.0, 261.63], // Dm7
        [130.81, 164.81, 196.0, 246.94]  // Cmaj7
      ],
      bass: [87.31, 82.41, 73.42, 65.41]
    }
  };

  let ctx = null;
  let masterGain = null;
  let rainSource = null;
  let ambience = false;
  let loopTimer = null;
  let currentTrack = 'off';
  let stepIdx = 0;

  function ensureContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.24;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    return ctx;
  }

  function stopRain() {
    if (rainSource) {
      try {
        rainSource.stop();
      } catch (_e) {
        // ignore
      }
      rainSource = null;
    }
  }

  function startRain() {
    if (!ctx || rainSource) return;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 720;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.012;

    src.connect(lp);
    lp.connect(rainGain);
    rainGain.connect(ctx.destination);
    src.start();
    rainSource = src;
  }

  function playTone(freq, startTime, duration, type = 'sine', peak = 0.075, cutoff = 950) {
    if (!ctx || currentTrack === 'off') return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  }

  function tick() {
    const track = TRACKS[currentTrack];
    if (!track || track.id === 'off' || !ctx) return;

    const now = ctx.currentTime;
    const idx = stepIdx % track.chords.length;
    stepIdx += 1;

    const chord = track.chords[idx];
    const bassFreq = track.bass[idx];
    const dur = (track.intervalMs / 1000) * 0.94;

    if (track.id === 'telepathy') {
      // Bouncy funky electric piano chord hits + crisp bass
      chord.forEach((freq, i) => {
        playTone(freq, now + i * 0.03, dur * 0.45, 'triangle', 0.06, 1500);
        playTone(freq, now + dur * 0.52 + i * 0.02, dur * 0.35, 'triangle', 0.045, 1350);
      });
      playTone(bassFreq, now, dur * 0.4, 'sine', 0.14, 340);
      playTone(bassFreq * 1.5, now + dur * 0.5, dur * 0.32, 'sine', 0.1, 380);
    } else if (track.id === 'pied-piper') {
      // Hypnotic dreamy flute-like top + warm bass groove
      chord.forEach((freq, i) => {
        playTone(freq, now + i * 0.07, dur, 'sine', 0.065, 920);
      });
      playTone(bassFreq, now, dur * 0.48, 'triangle', 0.12, 280);
      playTone(bassFreq, now + dur * 0.55, dur * 0.38, 'triangle', 0.09, 260);
      // Soft shimmering melody echo
      playTone(chord[3] * 2, now + dur * 0.38, dur * 0.5, 'sine', 0.035, 1400);
    } else {
      // Coffee: cozy mellow Rhodes chords + rain
      chord.forEach((freq, i) => {
        playTone(freq, now + i * 0.09, dur, 'sine', 0.07, 860);
        playTone(freq * 1.002, now + i * 0.09, dur, 'triangle', 0.025, 780);
      });
      playTone(bassFreq, now, dur * 0.85, 'sine', 0.1, 240);
      playTone(chord[2] * 2, now + dur * 0.45, dur * 0.45, 'sine', 0.035, 1200);
    }
  }

  function stop() {
    currentTrack = 'off';
    if (masterGain) masterGain.gain.value = 0;
    if (loopTimer) {
      clearInterval(loopTimer);
      loopTimer = null;
    }
    if (!ambience) stopRain();
    return 'off';
  }

  function playTrack(trackId) {
    if (!trackId || trackId === 'off' || !TRACKS[trackId]) {
      return stop();
    }
    if (!ensureContext()) return 'off';

    if (loopTimer) {
      clearInterval(loopTimer);
      loopTimer = null;
    }
    masterGain.gain.value = 0.24;
    currentTrack = trackId;
    stepIdx = 0;

    if (ambience || TRACKS[trackId].rain) startRain();
    else stopRain();

    tick();
    loopTimer = setInterval(tick, TRACKS[trackId].intervalMs);
    return currentTrack;
  }

  function toggle() {
    return currentTrack === 'off' ? playTrack('coffee') : stop();
  }

  return {
    TRACKS,
    setAmbience(enabled) {
      ambience = enabled && Boolean(ensureContext());
      if (ambience) startRain();
      else if (!TRACKS[currentTrack].rain) stopRain();
      return ambience;
    },
    playTrack,
    stop,
    toggle,
    getTrack: () => currentTrack,
    isPlaying: () => currentTrack !== 'off'
  };
})();
