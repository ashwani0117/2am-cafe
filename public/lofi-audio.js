/**
 * LofiAudio — Generative Late-Night Study Cafe Music & Rain Ambience
 * -------------------------------------------------------------------
 * Uses the browser's built-in Web Audio API (zero external MP3 files needed)
 * to play warm lo-fi Rhodes 7th chords + gentle late-night rain shimmer.
 */

window.LofiAudio = (function () {
  let ctx = null;
  let masterGain = null;
  let rainSource = null;
  let chordTimer = null;
  let playing = false;
  let chordIdx = 0;

  // Cozy late-night progression: Fmaj7 -> Em7 -> Dm7 -> Cmaj7
  const CHORDS = [
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [164.81, 196.0, 246.94, 293.66], // Em7
    [146.83, 174.61, 220.0, 261.63], // Dm7
    [130.81, 164.81, 196.0, 246.94]  // Cmaj7
  ];

  function ensureContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.22;
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    return ctx;
  }

  function startRainAmbience() {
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
    rainGain.gain.value = 0.045;

    src.connect(lp);
    lp.connect(rainGain);
    rainGain.connect(masterGain);
    src.start();
    rainSource = src;
  }

  function playWarmNote(freq, startTime, duration, peak = 0.08) {
    if (!ctx || !playing) return;
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 1.002, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.start(startTime);
    osc2.start(startTime);
    osc.stop(startTime + duration + 0.05);
    osc2.stop(startTime + duration + 0.05);
  }

  function scheduleNextChord() {
    if (!playing || !ctx) return;
    const now = ctx.currentTime;
    const notes = CHORDS[chordIdx % CHORDS.length];
    chordIdx += 1;

    notes.forEach((freq, i) => {
      playWarmNote(freq, now + i * 0.09, 3.1, 0.075);
    });

    // Gentle top melody bell note
    const melody = notes[2] * 2;
    playWarmNote(melody, now + 1.35, 1.6, 0.04);
  }

  function start() {
    if (!ensureContext()) return false;
    if (playing) return true;
    playing = true;
    startRainAmbience();
    scheduleNextChord();
    chordTimer = setInterval(scheduleNextChord, 3200);
    return true;
  }

  function stop() {
    playing = false;
    if (chordTimer) {
      clearInterval(chordTimer);
      chordTimer = null;
    }
    if (rainSource) {
      try {
        rainSource.stop();
      } catch (_e) {
        // ignore
      }
      rainSource = null;
    }
    return false;
  }

  function toggle() {
    return playing ? stop() : start();
  }

  return {
    start,
    stop,
    toggle,
    isPlaying: () => playing
  };
})();
