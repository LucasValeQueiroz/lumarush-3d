/**
 * Pure WebAudio procedural racing sound engine:
 * - Dynamic RPM engine purr (dual detuned oscillators + lowpass filter)
 * - Drift tire screech (bandpass filtered noise)
 * - Mini-Turbo whoosh / ignition chime
 * - 3-2-1-GO countdown beeps and victory fanfare
 */

export function createSynthAudio() {
  let ctx = null;
  let masterGain = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineFilter = null;
  let engineGain = null;
  let driftGain = null;
  let driftFilter = null;

  let enabled = true;
  let initialized = false;
  let lastBoostActive = false;
  let lastWallHit = false;

  function ensureInit() {
    if (initialized || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = enabled ? 0.35 : 0;
    masterGain.connect(ctx.destination);

    // Engine synth
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 320;
    engineFilter.Q.value = 2.2;

    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;

    engineOsc1 = ctx.createOscillator();
    engineOsc1.type = 'sawtooth';
    engineOsc1.frequency.value = 65;

    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'triangle';
    engineOsc2.frequency.value = 130;

    engineOsc1.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(masterGain);

    engineOsc1.start();
    engineOsc2.start();

    // Drift tire screech (looped noise buffer -> bandpass filter)
    const bufferSize = ctx.sampleRate * 1.5;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    driftFilter = ctx.createBiquadFilter();
    driftFilter.type = 'bandpass';
    driftFilter.frequency.value = 1450;
    driftFilter.Q.value = 3.5;

    driftGain = ctx.createGain();
    driftGain.gain.value = 0;

    noiseSrc.connect(driftFilter);
    driftFilter.connect(driftGain);
    driftGain.connect(masterGain);
    noiseSrc.start();

    initialized = true;
  }

  function unlock() {
    ensureInit();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(enabled ? 0.35 : 0, ctx.currentTime, 0.04);
    }
  }

  function playTone(freq, duration, type = 'triangle', volume = 0.35, slideTo = null) {
    if (!enabled) return;
    unlock();
    if (!ctx || !masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(volume, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  function playCountdownBeep(isGo = false) {
    if (isGo) {
      playTone(880, 0.35, 'triangle', 0.45, 1175);
    } else {
      playTone(440, 0.16, 'sine', 0.35);
    }
  }

  function playMiniTurbo() {
    playTone(220, 0.38, 'sawtooth', 0.32, 820);
    playTone(523.25, 0.28, 'triangle', 0.25, 1046.5);
  }

  function playWallBump(intensity = 0.6) {
    const vol = Math.min(0.48, 0.22 + intensity * 0.25);
    playTone(135, 0.14, 'triangle', vol, 48);
  }

  function playTakedown() {
    playTone(160, 0.28, 'sawtooth', 0.45, 38);
    playTone(523.25, 0.18, 'triangle', 0.32, 783.99);
    setTimeout(() => playTone(783.99, 0.24, 'triangle', 0.35, 1046.5), 110);
  }

  function playVictoryFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => playTone(n, 0.24, 'triangle', 0.38), idx * 120);
    });
  }

  function update(carState, raceActive) {
    if (!initialized || !ctx) return;
    const now = ctx.currentTime;

    if (!raceActive || !enabled) {
      engineGain.gain.setTargetAtTime(0, now, 0.08);
      driftGain.gain.setTargetAtTime(0, now, 0.06);
      lastBoostActive = false;
      return;
    }

    const speedRatio = Math.min(1.3, Math.abs(carState.speed) / 54);
    const baseFreq = 58 + speedRatio * 145 + (carState.boostActive ? 35 : 0);
    engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
    engineOsc2.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.05);
    engineFilter.frequency.setTargetAtTime(280 + speedRatio * 1100 + (carState.boostActive ? 500 : 0), now, 0.06);
    engineGain.gain.setTargetAtTime(0.14 + speedRatio * 0.14, now, 0.08);

    // Tire screech on drift
    const targetDriftVol = carState.drifting ? 0.18 : 0;
    driftGain.gain.setTargetAtTime(targetDriftVol, now, 0.05);
    if (carState.drifting) {
      driftFilter.frequency.setTargetAtTime(carState.driftLevel >= 2 ? 1950 : 1450, now, 0.06);
    }

    // Trigger Mini-Turbo launch sound on rising edge
    if (carState.boostActive && !lastBoostActive) {
      playMiniTurbo();
    }
    lastBoostActive = Boolean(carState.boostActive);

    // Trigger wall ricochet thump on impact
    if (carState.wallHit && !lastWallHit) {
      playWallBump(carState.wallHitImpact || 0.6);
    }
    lastWallHit = Boolean(carState.wallHit);
  }

  return {
    unlock,
    setEnabled,
    playCountdownBeep,
    playMiniTurbo,
    playWallBump,
    playTakedown,
    playVictoryFanfare,
    update,
  };
}
