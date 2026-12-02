/**
 * Procedural Flat-6 Boxer Sports Car Audio Engine (Web Audio API).
 * Zero external MP3/WAV samples — 100% synthesized in real time:
 *  1. Layered Flat-6 Boxer Engine (detuned dual sawtooth + 1.5x fifth harmonic
 *     triangle + 0.5x sub-oscillator + idle-rumble LFO + WaveShaper exhaust
 *     saturation + dynamic throttle-responsive Low-Pass filter).
 *  2. 6-Speed PDK-style Gear Shifts + High-RPM Throttle Lift-Off Backfire Pops.
 *  3. Dual-Resonant Band-Pass Tire Screech (reacts to drift, brake & speed).
 *  4. High-Speed Wind / Road Noise Immersion Layer.
 *  5. Punctual Events: Metallic/Sub Impact, Dual-Tone Major-Third GT Horn (H),
 *     plus Race Countdown / Mini-Turbo / Takedown / Victory cues.
 */

const GEAR_SPEED_THRESHOLDS = [0, 0.2, 0.37, 0.54, 0.71, 0.87, 1.35];

/**
 * Pure helper computing realistic 6-speed sports car gear (1..6) and normalized
 * RPM (0.12 idle .. 1.0 redline) from current speed and maxSpeed.
 */
export function computeGearAndRpm(speed, maxSpeed = 64) {
  const safeMax = Math.max(1, maxSpeed);
  const ratio = Math.max(0, Math.min(1.25, Math.abs(speed) / safeMax));

  let gear = 1;
  for (let g = 1; g <= 6; g++) {
    if (ratio >= GEAR_SPEED_THRESHOLDS[g - 1]) {
      gear = g;
    }
  }

  const low = GEAR_SPEED_THRESHOLDS[gear - 1];
  const high = GEAR_SPEED_THRESHOLDS[gear];
  const span = Math.max(0.05, high - low);
  const inGearT = Math.max(0, Math.min(1, (ratio - low) / span));

  // Gear 1 starts at idle (0.12); higher gears drop to ~0.52-0.62 on upshift
  const floorRpm = gear === 1 ? 0.12 : 0.48 + (gear - 2) * 0.03;
  const rpm = Math.max(0.12, Math.min(1.0, floorRpm + inGearT * (1.0 - floorRpm)));
  return { gear, rpm };
}

/**
 * Generates a soft-clipping hyperbolic tangent curve for warm exhaust saturation.
 */
function createSaturationCurve(drive = 2.6, samples = 1024) {
  const curve = new Float32Array(samples);
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

/**
 * Generates a seamless pink-tinted noise buffer for organic tire screech, wind,
 * and exhaust backfire pops.
 */
function createPinkNoiseBuffer(ctx, durationSeconds = 2.0) {
  const length = Math.floor(ctx.sampleRate * durationSeconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085;
    b6 = white * 0.115926;
  }
  return buffer;
}

export class CarAudioEngine {
  constructor(options = {}) {
    this.masterVolume = options.masterVolume ?? 0.42;
    this.muted = Boolean(options.muted ?? false);

    this.ctx = null;
    this.initialized = false;
    this.noiseBuffer = null;

    // Nodes
    this.masterGain = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.oscSawA = null;
    this.oscSawB = null;
    this.oscBoxerHarmonic = null;
    this.oscSub = null;
    this.idleLfo = null;
    this.idleLfoGain = null;

    this.tireGain = null;
    this.tireFilterA = null;
    this.tireFilterB = null;

    this.windGain = null;
    this.windBand = null;

    this.hornGain = null;
    this.hornOscA = null;
    this.hornOscB = null;
    this.hornActive = false;

    // Telemetry state for edge-triggered effects (gear shifts & lift-off backfire)
    this.prevGear = 1;
    this.prevThrottle = 0;
    this.lastBackfireAt = -10;
    this.shiftCutUntil = 0;

    this._bindAutoplayUnlock();
  }

  _bindAutoplayUnlock() {
    if (typeof window === 'undefined') return;
    const onGesture = () => {
      this.unlock();
    };
    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture, { passive: true });
  }

  _ensureInit() {
    if (this.initialized || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Master bus + gentle dynamics compressor to prevent clipping
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.12;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
    this.masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    this.noiseBuffer = createPinkNoiseBuffer(ctx, 2.0);

    // =========================================================================
    // 1. LAYERED FLAT-6 BOXER ENGINE SYNTHESIS
    // =========================================================================
    const engineMix = ctx.createGain();
    engineMix.gain.value = 0.72;

    this.oscSawA = ctx.createOscillator();
    this.oscSawA.type = 'sawtooth';
    this.oscSawA.frequency.value = 58;
    this.oscSawA.detune.value = -7;

    this.oscSawB = ctx.createOscillator();
    this.oscSawB.type = 'sawtooth';
    this.oscSawB.frequency.value = 58;
    this.oscSawB.detune.value = 8;

    // 1.5x fifth harmonic triangle gives the signature flat-6 boxer howl
    this.oscBoxerHarmonic = ctx.createOscillator();
    this.oscBoxerHarmonic.type = 'triangle';
    this.oscBoxerHarmonic.frequency.value = 87;
    const harmonicGain = ctx.createGain();
    harmonicGain.gain.value = 0.42;

    // 0.5x sub-oscillator for rich chesty exhaust rumble
    this.oscSub = ctx.createOscillator();
    this.oscSub.type = 'sine';
    this.oscSub.frequency.value = 29;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;

    // Subtle idle-rumble LFO modulating amplitude & slight pitch in low RPM
    this.idleLfo = ctx.createOscillator();
    this.idleLfo.type = 'sine';
    this.idleLfo.frequency.value = 12.5;
    this.idleLfoGain = ctx.createGain();
    this.idleLfoGain.gain.value = 0.05;

    // Exhaust saturation WaveShaper (warm sports-car rasp)
    const waveshaper = ctx.createWaveShaper();
    waveshaper.curve = createSaturationCurve(2.8);
    waveshaper.oversample = '2x';

    // Dynamic Low-Pass Filter (closed & muffled when coasting, open roar on throttle)
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 340;
    this.engineFilter.Q.value = 2.4;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.oscSawA.connect(engineMix);
    this.oscSawB.connect(engineMix);
    this.oscBoxerHarmonic.connect(harmonicGain);
    harmonicGain.connect(engineMix);
    this.oscSub.connect(subGain);
    subGain.connect(engineMix);

    this.idleLfo.connect(this.idleLfoGain);
    this.idleLfoGain.connect(this.engineGain.gain);

    engineMix.connect(waveshaper);
    waveshaper.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.oscSawA.start();
    this.oscSawB.start();
    this.oscBoxerHarmonic.start();
    this.oscSub.start();
    this.idleLfo.start();

    // =========================================================================
    // 2. DUAL-RESONANT TIRE SCREECH (BRAKING & DRIFTING)
    // =========================================================================
    const tireSrc = ctx.createBufferSource();
    tireSrc.buffer = this.noiseBuffer;
    tireSrc.loop = true;

    this.tireFilterA = ctx.createBiquadFilter();
    this.tireFilterA.type = 'bandpass';
    this.tireFilterA.frequency.value = 1220;
    this.tireFilterA.Q.value = 5.5;

    this.tireFilterB = ctx.createBiquadFilter();
    this.tireFilterB.type = 'bandpass';
    this.tireFilterB.frequency.value = 2280;
    this.tireFilterB.Q.value = 6.8;

    this.tireGain = ctx.createGain();
    this.tireGain.gain.value = 0.0;

    tireSrc.connect(this.tireFilterA);
    tireSrc.connect(this.tireFilterB);
    this.tireFilterA.connect(this.tireGain);
    this.tireFilterB.connect(this.tireGain);
    this.tireGain.connect(this.masterGain);
    tireSrc.start();

    // =========================================================================
    // 3. HIGH-SPEED WIND / ROAD IMMERSION LAYER
    // =========================================================================
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;

    const windHighpass = ctx.createBiquadFilter();
    windHighpass.type = 'highpass';
    windHighpass.frequency.value = 380;

    this.windBand = ctx.createBiquadFilter();
    this.windBand.type = 'bandpass';
    this.windBand.frequency.value = 820;
    this.windBand.Q.value = 0.9;

    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0;

    windSrc.connect(windHighpass);
    windHighpass.connect(this.windBand);
    this.windBand.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();

    // =========================================================================
    // 4. DUAL-TONE SPORTS HORN (MAJOR THIRD: 400 Hz + 500 Hz)
    // =========================================================================
    this.hornOscA = ctx.createOscillator();
    this.hornOscA.type = 'sawtooth';
    this.hornOscA.frequency.value = 400;

    this.hornOscB = ctx.createOscillator();
    this.hornOscB.type = 'sawtooth';
    this.hornOscB.frequency.value = 500; // Major third (5:4) European GT horn

    const hornFilter = ctx.createBiquadFilter();
    hornFilter.type = 'bandpass';
    hornFilter.frequency.value = 920;
    hornFilter.Q.value = 1.1;

    this.hornGain = ctx.createGain();
    this.hornGain.gain.value = 0.0;

    this.hornOscA.connect(hornFilter);
    this.hornOscB.connect(hornFilter);
    hornFilter.connect(this.hornGain);
    this.hornGain.connect(this.masterGain);
    this.hornOscA.start();
    this.hornOscB.start();

    this.initialized = true;
  }

  unlock() {
    this._ensureInit();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMasterVolume(vol) {
    this.masterVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.04);
    }
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.masterVolume,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  setEnabled(flag) {
    this.setMuted(!flag);
  }

  /**
   * Main per-frame audio update.
   * Accepts `{ speed, maxSpeed, rpm, throttle, isBraking, isDrifting, gear, boostActive, active }`.
   */
  update(telemetry = {}) {
    const {
      speed = 0,
      maxSpeed = 64,
      throttle = 0,
      isBraking = false,
      isDrifting = false,
      boostActive = false,
      active = true,
    } = telemetry;

    const computed = computeGearAndRpm(speed, maxSpeed);
    const gear = telemetry.gear ?? computed.gear;
    const rpm = Math.max(0.1, Math.min(1.0, telemetry.rpm ?? computed.rpm));
    const speedRatio = Math.max(0, Math.min(1.25, Math.abs(speed) / Math.max(1, maxSpeed)));
    const clampedThrottle = Math.max(0, Math.min(1, Number(throttle) || 0));

    // Edge-triggered gear shift & high-RPM lift-off backfire detection
    const nowSec = this.ctx ? this.ctx.currentTime : performance.now() / 1000;
    let didShift = false;
    let didBackfire = false;

    if (active && !this.muted) {
      if (gear > this.prevGear && speedRatio > 0.16) {
        didShift = true;
        this.shiftCutUntil = nowSec + 0.065;
        this._playGearShiftBark();
      }

      if (
        this.prevThrottle > 0.5 &&
        clampedThrottle < 0.15 &&
        rpm > 0.52 &&
        nowSec - this.lastBackfireAt > 0.45
      ) {
        didBackfire = true;
        this.lastBackfireAt = nowSec;
        this._playBackfirePop();
      }
    }

    this.prevGear = gear;
    this.prevThrottle = clampedThrottle;

    if (!this.initialized || !this.ctx) {
      return { gear, rpm, didShift, didBackfire };
    }

    const now = this.ctx.currentTime;

    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.tireGain.gain.setTargetAtTime(0, now, 0.06);
      this.windGain.gain.setTargetAtTime(0, now, 0.08);
      this.hornGain.gain.setTargetAtTime(0, now, 0.03);
      return { gear, rpm, didShift, didBackfire };
    }

    // 1. Flat-6 Boxer Engine pitch, harmonic & filter modulation
    const inShiftCut = now < this.shiftCutUntil;
    const baseFreq = 52 + rpm * 198 + (boostActive ? 24 : 0);

    this.oscSawA.frequency.setTargetAtTime(baseFreq, now, 0.045);
    this.oscSawB.frequency.setTargetAtTime(baseFreq * 1.004, now, 0.045);
    this.oscBoxerHarmonic.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.045);
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.045);

    // Idle rumble LFO active primarily at low RPM, fading cleanly above 35% RPM
    const idleFactor = Math.max(0, 1 - (rpm - 0.12) / 0.28);
    this.idleLfo.frequency.setTargetAtTime(11 + rpm * 12, now, 0.08);
    this.idleLfoGain.gain.setTargetAtTime(idleFactor * 0.045, now, 0.08);

    // Dynamic Low-Pass Filter: dark muffled burble off-throttle -> fierce roar on-throttle
    const filterCutoff =
      290 +
      rpm * 950 +
      clampedThrottle * (1450 + rpm * 1450) +
      (boostActive ? 850 : 0);
    this.engineFilter.frequency.setTargetAtTime(
      inShiftCut ? Math.max(320, filterCutoff * 0.45) : filterCutoff,
      now,
      inShiftCut ? 0.015 : 0.06,
    );
    this.engineFilter.Q.setTargetAtTime(1.8 + clampedThrottle * 1.9, now, 0.08);

    const targetEngineGain = inShiftCut
      ? 0.08
      : 0.14 + clampedThrottle * 0.14 + rpm * 0.12 + (boostActive ? 0.06 : 0);
    this.engineGain.gain.setTargetAtTime(targetEngineGain, now, inShiftCut ? 0.015 : 0.06);

    // 2. Dynamic Tire Screech (drift & hard braking)
    const screechIntensity = isDrifting
      ? Math.min(1, 0.45 + speedRatio * 0.65)
      : isBraking && speedRatio > 0.25
        ? Math.min(0.75, speedRatio * 0.65)
        : 0;
    const tireTargetGain = screechIntensity * 0.34;
    this.tireGain.gain.setTargetAtTime(tireTargetGain, now, 0.05);
    this.tireFilterA.frequency.setTargetAtTime(1060 + speedRatio * 480, now, 0.07);
    this.tireFilterB.frequency.setTargetAtTime(1980 + speedRatio * 680, now, 0.07);

    // 3. High-Speed Wind / Road Immersion Layer
    const windLevel = Math.max(0, (speedRatio - 0.22) / 0.85);
    this.windGain.gain.setTargetAtTime(windLevel * windLevel * 0.22, now, 0.12);
    this.windBand.frequency.setTargetAtTime(620 + speedRatio * 960, now, 0.12);

    return { gear, rpm, didShift, didBackfire };
  }

  /**
   * Short crisp exhaust bark during sporty PDK upshift.
   */
  _playGearShiftBark() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.Q.value = 1.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.09);
  }

  /**
   * Authentic overrun exhaust pop/backfire when lifting off throttle at high RPM.
   */
  _playBackfirePop() {
    if (!this.initialized || !this.ctx || this.muted) return;
    const offsets = [0, 0.11];
    for (const offset of offsets) {
      const t = this.ctx.currentTime + offset;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(260 + Math.random() * 190, t);
      bp.Q.value = 2.2;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(offset === 0 ? 0.34 : 0.2, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.085);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.1);
    }
  }

  /**
   * Dual-tone European GT sports horn (major third harmonic: 400 Hz + 500 Hz).
   */
  setHorn(active) {
    this.hornActive = Boolean(active);
    if (this.hornActive && !this.muted) {
      this.unlock();
    }
    if (!this.initialized || !this.ctx) return;
    const target = this.hornActive && !this.muted ? 0.28 : 0;
    this.hornGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
  }

  /**
   * Collision / wall impact sound: deep sub thud + metallic noise burst.
   */
  playImpact(intensity = 0.65) {
    if (this.muted) return;
    this.unlock();
    if (!this.initialized || !this.ctx) return;

    const now = this.ctx.currentTime;
    const clamped = Math.max(0.2, Math.min(1.0, intensity));

    // Low impact thump
    const thud = this.ctx.createOscillator();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(128, now);
    thud.frequency.exponentialRampToValueAtTime(36, now + 0.16);
    const thudGain = this.ctx.createGain();
    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(0.42 * clamped, now + 0.008);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.2);

    // Metallic crunch noise burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1550, now);
    bp.Q.value = 1.6;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.32 * clamped, now + 0.006);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.17);
  }

  // Compatibility alias for existing wall-bump calls
  playWallBump(intensity = 0.6) {
    this.playImpact(intensity);
  }

  _playTone(freq, duration, type = 'triangle', volume = 0.35, slideTo = null) {
    if (this.muted) return;
    this.unlock();
    if (!this.initialized || !this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(volume, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  playCountdownBeep(isGo = false) {
    if (isGo) {
      this._playTone(880, 0.35, 'triangle', 0.42, 1175);
    } else {
      this._playTone(440, 0.16, 'sine', 0.32);
    }
  }

  playMiniTurbo() {
    this._playTone(210, 0.38, 'sawtooth', 0.28, 780);
    this._playTone(523.25, 0.28, 'triangle', 0.24, 1046.5);
  }

  playTakedown() {
    this.playImpact(0.95);
    this._playTone(523.25, 0.18, 'triangle', 0.3, 783.99);
    setTimeout(() => this._playTone(783.99, 0.24, 'triangle', 0.34, 1046.5), 110);
  }

  playVictoryFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this._playTone(n, 0.24, 'triangle', 0.35), idx * 120);
    });
  }
}

export function createCarAudioEngine(options = {}) {
  return new CarAudioEngine(options);
}
