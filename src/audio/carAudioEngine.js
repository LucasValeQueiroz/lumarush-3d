/**
 * Procedural Flat-6 Boxer Sports Car Audio Engine (Web Audio API — Ultra Edition).
 * Zero external MP3/WAV samples — 100% real-time acoustic physical modeling:
 *  1. Custom PeriodicWave Flat-6 Boxer Combustion Spectrum (1-6-2-4-3-5 firing harmonics)
 *     + dual detuned banks + 1.5x fifth harmonic + 0.5x sub-rumble + idle LFO
 *     + WaveShaper exhaust saturation + 3-Band Exhaust Formant Resonators
 *     (Muffler 135 Hz + Boxer Mid-Bark 480 Hz + GT3 Redline Wail 1650 Hz)
 *     + dynamic throttle-driven Low-Pass Filter.
 *  2. Mechanical Air Intake Induction Layer (throttle-modulated filtered roar).
 *  3. Twin-Turbo Spool Whine + Blow-Off Valve (BOV) Flutter + Multi-Crackle
 *     Overrun Exhaust Backfire on high-RPM lift-off + PDK Upshift & Downshift Blips.
 *  4. Dual-Resonant Band-Pass Tire Screech (drift, braking & speed).
 *  5. High-Speed Wind / Road Noise Immersion Layer.
 *  6. Punctual Events: Metallic/Sub Impact, Dual-Tone Major-Third GT Horn (H),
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

  const floorRpm = gear === 1 ? 0.12 : 0.48 + (gear - 2) * 0.03;
  const rpm = Math.max(0.12, Math.min(1.0, floorRpm + inGearT * (1.0 - floorRpm)));
  return { gear, rpm };
}

/**
 * Pure helper computing authentic 1st-person GT cabin acoustic damping vs exterior
 * open-air exhaust resonance, plus a crisp 16 Hz GT3 redline rev-limiter bounce.
 */
export function computeCockpitAcousticProfile({
  isCockpit = false,
  rpm = 0.15,
  throttle = 0,
  boostActive = false,
  nowSec = 0,
} = {}) {
  const filterCutoffMult = isCockpit ? 0.78 : 1.0;
  const intakeMult = isCockpit ? 1.22 : 1.0;
  const windMult = isCockpit ? 0.72 : 1.0;
  const atRedline = rpm >= 0.985 && throttle > 0.7 && !boostActive;
  const revLimiterCut = atRedline && Math.sin(nowSec * Math.PI * 32) > 0.25;
  return { filterCutoffMult, intakeMult, windMult, revLimiterCut };
}

/**
 * Generates an asymmetric soft-clipping exhaust saturation curve (even + odd harmonics).
 */
function createSaturationCurve(drive = 3.2, samples = 1024) {
  const curve = new Float32Array(samples);
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    // Slight asymmetry produces warm even-order exhaust pipe resonance
    curve[i] = Math.tanh((x + 0.08 * x * x) * drive) / norm;
  }
  return curve;
}

/**
 * Builds a custom PeriodicWave modeling a 6-cylinder Flat-6 Boxer combustion pulse.
 */
function createBoxerCombustionWave(ctx) {
  const real = new Float32Array(13);
  const imag = new Float32Array(13);
  // Strong fundamental (1), 2nd, dominant 3rd (flat-6 bark!), 4th, 6th, 9th
  imag[1] = 1.0;
  imag[2] = 0.62;
  imag[3] = 0.88;
  imag[4] = 0.36;
  imag[5] = 0.24;
  imag[6] = 0.52;
  imag[7] = 0.16;
  imag[8] = 0.18;
  imag[9] = 0.28;
  imag[10] = 0.1;
  imag[12] = 0.16;
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

/**
 * Pure motorsport tire acoustic synthesizer profile:
 * - Dry asphalt: high-Q dual-resonant rubber screech modulated by real slip angle & speed.
 * - Wet asphalt (roadWetness 0..1): widens bandpass Q and shifts spectrum upward into
 *   realistic hydroplaning wet-asphalt sizzle without allocating extra AudioNodes.
 */
export function computeTireAcoustics({
  speedRatio = 0,
  slipAngle = 0,
  roadWetness = 0,
  isDrifting = false,
  isBraking = false,
  isWheelspinning = false,
} = {}) {
  const sr = Math.max(0, Math.min(1.25, Number(speedRatio) || 0));
  const slip = Math.max(0, Math.min(1, Math.abs(Number(slipAngle) || 0) / 0.55));
  const wet = Math.max(0, Math.min(1, Number(roadWetness) || 0));

  let intensity = 0;
  if (isDrifting) {
    intensity = Math.min(1.0, 0.55 + sr * 0.35 + slip * 0.25);
  } else if (isWheelspinning) {
    intensity = 0.72;
  } else if (isBraking && sr > 0.22) {
    intensity = Math.min(0.78, sr * 0.68);
  } else if (wet > 0.15 && sr > 0.28) {
    // Subtle continuous wet-road tire water hiss even while cruising straight in rain
    intensity = Math.min(0.32, wet * sr * 0.34);
  }

  return {
    gain: Number((intensity * (0.34 - wet * 0.06)).toFixed(4)),
    freqA: Math.round(1040 + sr * 420 + slip * 360 + wet * 880),
    freqB: Math.round(1920 + sr * 620 + slip * 540 + wet * 1150),
    qA: Number((5.5 - wet * 4.0).toFixed(2)),
    qB: Number((6.8 - wet * 4.9).toFixed(2)),
  };
}

/**
 * Generates a seamless pink-tinted noise buffer for organic intake, tire screech,
 * wind, turbo BOV flutter, and exhaust backfire crackles.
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
    this.masterVolume = options.masterVolume ?? 0.44;
    this.muted = Boolean(options.muted ?? false);

    this.ctx = null;
    this.initialized = false;
    this.noiseBuffer = null;

    // Master & Engine nodes
    this.masterGain = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.formantWail = null;
    this.oscBankA = null;
    this.oscBankB = null;
    this.oscBoxerFifth = null;
    this.oscSub = null;
    this.idleLfo = null;
    this.idleLfoGain = null;

    // Mechanical air intake & twin-turbo spool
    this.intakeFilter = null;
    this.intakeGain = null;
    this.turboOsc = null;
    this.turboGain = null;

    // Tire screech & wind
    this.tireGain = null;
    this.tireFilterA = null;
    this.tireFilterB = null;
    this.windGain = null;
    this.windBand = null;

    // Sports horn
    this.hornGain = null;
    this.hornOscA = null;
    this.hornOscB = null;
    this.hornActive = false;

    // Edge-triggered telemetry state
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

    // Master bus + gentle dynamics compressor for punchy, clip-free output
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 18;
    compressor.ratio.value = 4.5;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.11;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
    this.masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    this.noiseBuffer = createPinkNoiseBuffer(ctx, 2.0);
    const boxerWave = createBoxerCombustionWave(ctx);

    // =========================================================================
    // 1. LAYERED FLAT-6 BOXER ENGINE + 3-BAND EXHAUST FORMANT RESONATORS
    // =========================================================================
    const engineMix = ctx.createGain();
    engineMix.gain.value = 0.68;

    // Left & Right Boxer cylinder banks (custom Flat-6 PeriodicWave, subtly detuned)
    this.oscBankA = ctx.createOscillator();
    this.oscBankA.setPeriodicWave(boxerWave);
    this.oscBankA.frequency.value = 54;
    this.oscBankA.detune.value = -8;

    this.oscBankB = ctx.createOscillator();
    this.oscBankB.setPeriodicWave(boxerWave);
    this.oscBankB.frequency.value = 54;
    this.oscBankB.detune.value = 9;

    // 1.5x fifth-harmonic triangle (signature 911 flat-6 wail)
    this.oscBoxerFifth = ctx.createOscillator();
    this.oscBoxerFifth.type = 'triangle';
    this.oscBoxerFifth.frequency.value = 81;
    const fifthGain = ctx.createGain();
    fifthGain.gain.value = 0.36;

    // 0.5x sub-octave exhaust punch
    this.oscSub = ctx.createOscillator();
    this.oscSub.type = 'sine';
    this.oscSub.frequency.value = 27;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.62;

    // Lumpy idle-rumble LFO at low RPM
    this.idleLfo = ctx.createOscillator();
    this.idleLfo.type = 'sine';
    this.idleLfo.frequency.value = 13;
    this.idleLfoGain = ctx.createGain();
    this.idleLfoGain.gain.value = 0.055;

    // Asymmetric warm exhaust saturation
    const waveshaper = ctx.createWaveShaper();
    waveshaper.curve = createSaturationCurve(3.1);
    waveshaper.oversample = '2x';

    // 3 Acoustic Exhaust Formants (Muffler Bass -> Boxer Mid-Bark -> GT3 Redline Wail)
    const formantMuffler = ctx.createBiquadFilter();
    formantMuffler.type = 'peaking';
    formantMuffler.frequency.value = 135;
    formantMuffler.Q.value = 1.6;
    formantMuffler.gain.value = 8.5;

    const formantBark = ctx.createBiquadFilter();
    formantBark.type = 'peaking';
    formantBark.frequency.value = 480;
    formantBark.Q.value = 2.0;
    formantBark.gain.value = 6.5;

    this.formantWail = ctx.createBiquadFilter();
    this.formantWail.type = 'peaking';
    this.formantWail.frequency.value = 1650;
    this.formantWail.Q.value = 2.2;
    this.formantWail.gain.value = 0.0;

    // Dynamic Throttle-Responsive Low-Pass Filter
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 340;
    this.engineFilter.Q.value = 2.1;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.oscBankA.connect(engineMix);
    this.oscBankB.connect(engineMix);
    this.oscBoxerFifth.connect(fifthGain);
    fifthGain.connect(engineMix);
    this.oscSub.connect(subGain);
    subGain.connect(engineMix);

    this.idleLfo.connect(this.idleLfoGain);
    this.idleLfoGain.connect(this.engineGain.gain);

    engineMix.connect(waveshaper);
    waveshaper.connect(formantMuffler);
    formantMuffler.connect(formantBark);
    formantBark.connect(this.formantWail);
    this.formantWail.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.oscBankA.start();
    this.oscBankB.start();
    this.oscBoxerFifth.start();
    this.oscSub.start();
    this.idleLfo.start();

    // =========================================================================
    // 2. MECHANICAL AIR INTAKE INDUCTION + TWIN-TURBO SPOOL WHINE
    // =========================================================================
    const intakeSrc = ctx.createBufferSource();
    intakeSrc.buffer = this.noiseBuffer;
    intakeSrc.loop = true;

    this.intakeFilter = ctx.createBiquadFilter();
    this.intakeFilter.type = 'bandpass';
    this.intakeFilter.frequency.value = 420;
    this.intakeFilter.Q.value = 1.4;

    this.intakeGain = ctx.createGain();
    this.intakeGain.gain.value = 0.0;

    intakeSrc.connect(this.intakeFilter);
    this.intakeFilter.connect(this.intakeGain);
    this.intakeGain.connect(this.masterGain);
    intakeSrc.start();

    // Subtle Twin-Turbo turbine spool whine
    this.turboOsc = ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 2600;
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0.0;
    this.turboOsc.connect(this.turboGain);
    this.turboGain.connect(this.masterGain);
    this.turboOsc.start();

    // =========================================================================
    // 3. DUAL-RESONANT TIRE SCREECH (BRAKING & DRIFTING)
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
    // 4. HIGH-SPEED WIND / ROAD IMMERSION LAYER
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
    // 5. DUAL-TONE SPORTS HORN (MAJOR THIRD: 400 Hz + 500 Hz)
    // =========================================================================
    this.hornOscA = ctx.createOscillator();
    this.hornOscA.type = 'sawtooth';
    this.hornOscA.frequency.value = 400;

    this.hornOscB = ctx.createOscillator();
    this.hornOscB.type = 'sawtooth';
    this.hornOscB.frequency.value = 500;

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

    // 7. Dynamic FIA Sawtooth Curb Rumble ("BRRRRR!" synced to wheel speed)
    this.curbOsc = ctx.createOscillator();
    this.curbOsc.type = 'sawtooth';
    this.curbOsc.frequency.value = 34;
    const curbFilter = ctx.createBiquadFilter();
    curbFilter.type = 'lowpass';
    curbFilter.frequency.value = 210;
    this.curbGain = ctx.createGain();
    this.curbGain.gain.value = 0.0;
    this.curbOsc.connect(curbFilter);
    curbFilter.connect(this.curbGain);
    this.curbGain.connect(this.masterGain);
    this.curbOsc.start();

    // 8. Off-Road Grass / Gravel Rolling Noise
    const gravelSrc = ctx.createBufferSource();
    gravelSrc.buffer = this.noiseBuffer;
    gravelSrc.loop = true;
    this.gravelFilter = ctx.createBiquadFilter();
    this.gravelFilter.type = 'bandpass';
    this.gravelFilter.frequency.value = 460;
    this.gravelFilter.Q.value = 0.9;
    this.gravelGain = ctx.createGain();
    this.gravelGain.gain.value = 0.0;
    gravelSrc.connect(this.gravelFilter);
    this.gravelFilter.connect(this.gravelGain);
    this.gravelGain.connect(this.masterGain);
    gravelSrc.start();

    // 9. Alpine Suspension Bridge Metallic Deck Hum
    const bridgeSrc = ctx.createBufferSource();
    bridgeSrc.buffer = this.noiseBuffer;
    bridgeSrc.loop = true;
    this.bridgeFilter = ctx.createBiquadFilter();
    this.bridgeFilter.type = 'bandpass';
    this.bridgeFilter.frequency.value = 175;
    this.bridgeFilter.Q.value = 4.2;
    this.bridgeGain = ctx.createGain();
    this.bridgeGain.gain.value = 0.0;
    bridgeSrc.connect(this.bridgeFilter);
    this.bridgeFilter.connect(this.bridgeGain);
    this.bridgeGain.connect(this.masterGain);
    bridgeSrc.start();

    // 10. Main Grandstand Cheering Crowd Ambience
    const crowdSrc = ctx.createBufferSource();
    crowdSrc.buffer = this.noiseBuffer;
    crowdSrc.loop = true;
    this.crowdFilter = ctx.createBiquadFilter();
    this.crowdFilter.type = 'bandpass';
    this.crowdFilter.frequency.value = 920;
    this.crowdFilter.Q.value = 1.4;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.0;
    crowdSrc.connect(this.crowdFilter);
    this.crowdFilter.connect(this.crowdGain);
    this.crowdGain.connect(this.masterGain);
    crowdSrc.start();

    // 11. Ambient Rainstorm & Wet Spray Hiss (active in Reflective Rain weather)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;
    this.rainFilter = ctx.createBiquadFilter();
    this.rainFilter.type = 'bandpass';
    this.rainFilter.frequency.value = 1850;
    this.rainFilter.Q.value = 0.7;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.0;
    rainSrc.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSrc.start();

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

    const nowSec = this.ctx ? this.ctx.currentTime : performance.now() / 1000;
    let didShift = false;
    let didBackfire = false;

    if (active && !this.muted) {
      // Upshift PDK bark
      if (gear > this.prevGear && speedRatio > 0.16) {
        didShift = true;
        this.shiftCutUntil = nowSec + 0.06;
        this._playGearShiftBark();
      } else if (gear < this.prevGear && isBraking && speedRatio > 0.22) {
        // Downshift rev-match blip
        this._playGearShiftBark(0.18, 420);
      }

      // High-RPM lift-off: Multi-crackle overrun exhaust backfire + Turbo BOV flutter!
      if (
        this.prevThrottle > 0.5 &&
        clampedThrottle < 0.15 &&
        rpm > 0.52 &&
        nowSec - this.lastBackfireAt > 0.45
      ) {
        didBackfire = true;
        this.lastBackfireAt = nowSec;
        this._playBackfireAndBov();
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
      this.intakeGain.gain.setTargetAtTime(0, now, 0.06);
      this.turboGain.gain.setTargetAtTime(0, now, 0.06);
      this.tireGain.gain.setTargetAtTime(0, now, 0.06);
      this.windGain.gain.setTargetAtTime(0, now, 0.08);
      this.hornGain.gain.setTargetAtTime(0, now, 0.03);
      this.curbGain.gain.setTargetAtTime(0, now, 0.05);
      this.gravelGain.gain.setTargetAtTime(0, now, 0.06);
      this.bridgeGain.gain.setTargetAtTime(0, now, 0.08);
      this.crowdGain.gain.setTargetAtTime(0, now, 0.12);
      this.rainGain.gain.setTargetAtTime(0, now, 0.12);
      return { gear, rpm, didShift, didBackfire };
    }

    // 1. Flat-6 Boxer Engine pitch, formants & filter modulation
    const acoustic = computeCockpitAcousticProfile({
      isCockpit: Boolean(telemetry.isCockpit),
      rpm,
      throttle: clampedThrottle,
      boostActive,
      nowSec: now,
    });
    const inShiftCut = now < this.shiftCutUntil || acoustic.revLimiterCut;
    const baseFreq = 48 + rpm * 192 + (boostActive ? 22 : 0);

    this.oscBankA.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.oscBankB.frequency.setTargetAtTime(baseFreq * 1.005, now, 0.04);
    this.oscBoxerFifth.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.04);
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);

    // Idle rumble LFO
    const idleFactor = Math.max(0, 1 - (rpm - 0.12) / 0.28);
    this.idleLfo.frequency.setTargetAtTime(11.5 + rpm * 14, now, 0.08);
    this.idleLfoGain.gain.setTargetAtTime(idleFactor * 0.05, now, 0.08);

    // GT3 high-RPM metallic wail formant opens smoothly above 55% RPM
    const wailDb = Math.max(0, (rpm - 0.52) / 0.48) * (7.5 + clampedThrottle * 4.0);
    this.formantWail.gain.setTargetAtTime(wailDb, now, 0.07);
    this.formantWail.frequency.setTargetAtTime(1450 + rpm * 750, now, 0.07);

    // Dynamic Low-Pass Filter (warmer resonant cabin profile in 1st-person Cockpit!)
    const filterCutoff =
      (310 +
        rpm * 1050 +
        clampedThrottle * (1600 + rpm * 1650) +
        (boostActive ? 950 : 0)) *
      acoustic.filterCutoffMult;
    this.engineFilter.frequency.setTargetAtTime(
      inShiftCut ? Math.max(300, filterCutoff * 0.42) : filterCutoff,
      now,
      inShiftCut ? 0.015 : 0.055,
    );

    const targetEngineGain = inShiftCut
      ? 0.07
      : 0.15 + clampedThrottle * 0.15 + rpm * 0.13 + (boostActive ? 0.06 : 0);
    this.engineGain.gain.setTargetAtTime(targetEngineGain, now, inShiftCut ? 0.015 : 0.055);

    // 2. Mechanical Air Intake Roar & Twin-Turbo Spool Whine
    const intakeLevel = (clampedThrottle * (0.06 + rpm * 0.16) + (boostActive ? 0.08 : 0)) * acoustic.intakeMult;
    this.intakeGain.gain.setTargetAtTime(inShiftCut ? 0.01 : intakeLevel, now, 0.06);
    this.intakeFilter.frequency.setTargetAtTime(280 + rpm * 1150, now, 0.06);

    const turboSpool =
      clampedThrottle * Math.max(0, (rpm - 0.42) / 0.58) * 0.028 + (boostActive ? 0.026 : 0);
    this.turboGain.gain.setTargetAtTime(turboSpool, now, 0.09);
    this.turboOsc.frequency.setTargetAtTime(2500 + rpm * 3100 + (boostActive ? 900 : 0), now, 0.08);

    // 3. Dynamic Tire Screech (drift, launch wheelspin burnout & hard braking)
    const isWheelspinning = Boolean(telemetry.isWheelspinning);
    const tireAc = computeTireAcoustics({
      speedRatio,
      slipAngle: telemetry.slipAngle || 0,
      roadWetness: telemetry.roadWetness ?? (telemetry.isRaining ? 1 : 0),
      isDrifting,
      isBraking,
      isWheelspinning,
    });
    this.tireGain.gain.setTargetAtTime(tireAc.gain, now, 0.05);
    this.tireFilterA.frequency.setTargetAtTime(tireAc.freqA, now, 0.07);
    this.tireFilterB.frequency.setTargetAtTime(tireAc.freqB, now, 0.07);
    this.tireFilterA.Q.setTargetAtTime(tireAc.qA, now, 0.08);
    this.tireFilterB.Q.setTargetAtTime(tireAc.qB, now, 0.08);

    // 4. High-Speed Wind / Road Immersion Layer (attenuated by sealed glass in 1st-person Cockpit)
    const windLevel = Math.max(0, (speedRatio - 0.22) / 0.85);
    this.windGain.gain.setTargetAtTime(windLevel * windLevel * 0.22 * acoustic.windMult, now, 0.12);
    this.windBand.frequency.setTargetAtTime(620 + speedRatio * 960, now, 0.12);

    // 5. Dynamic Surface & Track-Environment Layers (FIA Curb, Off-Road Gravel, Bridge Hum & Grandstand Crowd)
    const envLevels = computeSurfaceAudioLevels({
      speedRatio,
      surfaceType: telemetry.surfaceType || 'asphalt',
      onBridge: Boolean(telemetry.onBridge),
      nearGrandstand: Boolean(telemetry.nearGrandstand),
      isRaining: Boolean(telemetry.isRaining),
    });
    this.curbOsc.frequency.setTargetAtTime(envLevels.curbFreq, now, 0.04);
    this.curbGain.gain.setTargetAtTime(envLevels.curbLevel, now, 0.04);
    this.gravelFilter.frequency.setTargetAtTime(340 + speedRatio * 460, now, 0.07);
    this.gravelGain.gain.setTargetAtTime(envLevels.offRoadLevel, now, 0.06);
    this.bridgeFilter.frequency.setTargetAtTime(145 + speedRatio * 110, now, 0.09);
    this.bridgeGain.gain.setTargetAtTime(envLevels.bridgeLevel, now, 0.1);
    this.crowdGain.gain.setTargetAtTime(envLevels.crowdLevel, now, 0.22);
    this.rainFilter.frequency.setTargetAtTime(1600 + speedRatio * 950, now, 0.15);
    this.rainGain.gain.setTargetAtTime(envLevels.rainLevel, now, 0.18);

    return { gear, rpm, didShift, didBackfire };
  }

  _playGearShiftBark(volume = 0.28, freq = 320) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, now);
    bp.Q.value = 1.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(volume, now + 0.009);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.095);
  }

  /**
   * Authentic overrun multi-crackle exhaust backfire + Twin-Turbo BOV flutter ("psshh-tu-tu").
   */
  _playBackfireAndBov() {
    if (!this.initialized || !this.ctx || this.muted) return;

    // 3 staggered overrun exhaust pops/crackles
    const popSchedule = [
      { dt: 0, vol: 0.36, freq: 270 },
      { dt: 0.095, vol: 0.24, freq: 380 },
      { dt: 0.205, vol: 0.17, freq: 310 },
    ];
    for (const p of popSchedule) {
      const t = this.ctx.currentTime + p.dt;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(p.freq + Math.random() * 90, t);
      bp.Q.value = 2.0;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(p.vol, t + 0.007);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.085);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.1);
    }

    // Subtle Turbo Blow-Off Valve (BOV) air flutter ("psshh-tu-tu")
    const bovSchedule = [0.02, 0.09, 0.16];
    bovSchedule.forEach((dt, idx) => {
      const t = this.ctx.currentTime + dt;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2800 - idx * 420, t);
      bp.Q.value = 3.2;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11 / (idx + 1), t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.08);
    });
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

  playWallBump(intensity = 0.6) {
    this.playImpact(intensity);
  }

  /**
   * Dedicated Burnout-style 3-layer metallic Armco guardrail tear + sub-bass chassis crunch
   * + staggered steel I-beam post snaps.
   */
  playGuardrailSmash() {
    if (this.muted) return;
    this.unlock();
    if (!this.initialized || !this.ctx) return;

    const now = this.ctx.currentTime;

    // Layer 1: Deep chassis crunch thump (135 Hz -> 36 Hz)
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(135, now);
    subOsc.frequency.exponentialRampToValueAtTime(36, now + 0.24);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.55, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(now);
    subOsc.stop(now + 0.3);

    // Layer 2: Galvanized steel sheet tearing noise sweep
    const tearSrc = this.ctx.createBufferSource();
    tearSrc.buffer = this.noiseBuffer;
    const tearBp = this.ctx.createBiquadFilter();
    tearBp.type = 'bandpass';
    tearBp.frequency.setValueAtTime(1650, now);
    tearBp.frequency.exponentialRampToValueAtTime(520, now + 0.34);
    tearBp.Q.value = 2.4;
    const tearGain = this.ctx.createGain();
    tearGain.gain.setValueAtTime(0.001, now);
    tearGain.gain.linearRampToValueAtTime(0.46, now + 0.015);
    tearGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    tearSrc.connect(tearBp);
    tearBp.connect(tearGain);
    tearGain.connect(this.masterGain);
    tearSrc.start(now);
    tearSrc.stop(now + 0.4);

    // Layer 3: Inharmonic metallic clang + staggered I-beam post snaps
    const metallicFreqs = [
      { f: 640, dt: 0, dur: 0.22, vol: 0.22 },
      { f: 935, dt: 0.015, dur: 0.19, vol: 0.18 },
      { f: 1410, dt: 0.045, dur: 0.15, vol: 0.14 },
      { f: 780, dt: 0.095, dur: 0.16, vol: 0.16 },
    ];
    for (const m of metallicFreqs) {
      const t = now + m.dt;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(m.f, t);
      osc.frequency.exponentialRampToValueAtTime(m.f * 0.62, t + m.dur);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(m.vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + m.dur);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + m.dur + 0.02);
    }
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

  playBlinkerRelay(isTick = true) {
    // Authentic short mechanical automotive flasher relay "tick... tock..."
    if (!this.ready || this.muted || !this.ctx || !this.masterGain) return;
    const freq = isTick ? 1180 : 860;
    this._playTone(freq, 0.022, 'triangle', 0.14, freq * 0.62);
  }

  playCheckpointChime(sectorNum = 1) {
    // Crisp motorsport sector telemetry two-tone chime ascending per sector (S1..S4)
    if (!this.ready || this.muted || !this.ctx || !this.masterGain) return;
    const baseNotes = [587.33, 659.25, 739.99, 880.0];
    const root = baseNotes[Math.max(0, (sectorNum - 1) % baseNotes.length)];
    this._playTone(root, 0.14, 'triangle', 0.24, root * 1.02);
    setTimeout(() => {
      this._playTone(root * 1.5, 0.22, 'sine', 0.26, root * 1.52);
    }, 68);
  }

  playVictoryFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this._playTone(n, 0.24, 'triangle', 0.35), idx * 120);
    });
  }

  playRivalPassBy(pan = 0, intensity = 0.7) {
    if (!this.ready || this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return false;
    const now = this.ctx.currentTime;
    if (now - (this.lastPassByAt || -10) < 0.65) return false;
    this.lastPassByAt = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(940, now);
    bp.frequency.exponentialRampToValueAtTime(210, now + 0.26);

    const g = this.ctx.createGain();
    const peak = Math.min(0.28, Math.max(0.06, intensity * 0.26));
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.065);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    src.connect(bp);
    bp.connect(g);
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.9, Math.min(0.9, pan)), now);
      g.connect(panner);
      panner.connect(this.masterGain);
    } else {
      g.connect(this.masterGain);
    }
    src.start(now);
    src.stop(now + 0.29);
    return true;
  }
}

/**
 * Pure zero-allocation spatial detector for high-speed rival pass-by Doppler whooshes.
 */
export function computeRivalDopplerWhoosh(playerState, rivals) {
  if (!playerState || !Array.isArray(rivals) || rivals.length === 0) {
    return { trigger: false, pan: 0, intensity: 0 };
  }
  const pSpd = Math.abs(Number(playerState.speed) || 0);
  if (pSpd < 14) return { trigger: false, pan: 0, intensity: 0 };

  const fx = Math.sin(playerState.heading || 0);
  const fz = Math.cos(playerState.heading || 0);
  const rx = -fz;
  const rz = fx;

  let bestInt = 0;
  let bestPan = 0;
  for (let i = 0; i < rivals.length; i++) {
    const r = rivals[i];
    if (!r || r.wrecked) continue;
    const dx = r.x - playerState.x;
    const dz = r.z - playerState.z;
    const fwd = dx * fx + dz * fz;
    if (Math.abs(fwd) > 4.2) continue;
    const lat = dx * rx + dz * rz;
    const absLat = Math.abs(lat);
    if (absLat < 1.2 || absLat > 7.2) continue;
    const relSpd = Math.abs(pSpd - Math.abs(Number(r.speed) || 0));
    if (relSpd < 6.5) continue;
    const prox = 1 - absLat / 7.2;
    const spdFactor = Math.min(1, relSpd / 24);
    const intensity = prox * (0.45 + spdFactor * 0.55);
    if (intensity > bestInt) {
      bestInt = intensity;
      bestPan = Math.max(-0.85, Math.min(0.85, lat / 6.0));
    }
  }
  if (bestInt <= 0.12) return { trigger: false, pan: 0, intensity: 0 };
  return {
    trigger: true,
    pan: Number(bestPan.toFixed(2)),
    intensity: Number(bestInt.toFixed(2)),
  };
}

/**
 * Pure deterministic mixer for dynamic surface & track-environment audio layers:
 * - FIA red/white curb sawtooth rumble ("BRRRRR!")
 * - Off-road meadow grass/gravel rolling crunch
 * - Alpine Suspension Bridge metallic steel-deck hum
 * - Main Grandstand cheering crowd ambience on the start/finish straight
 */
export function computeSurfaceAudioLevels({
  speedRatio = 0,
  surfaceType = 'asphalt',
  onBridge = false,
  nearGrandstand = false,
  isRaining = false,
} = {}) {
  const s = Math.max(0, Math.min(1.25, Number(speedRatio) || 0));
  const curbLevel = surfaceType === 'curb' && s > 0.06 ? Math.min(0.24, 0.07 + s * 0.16) : 0;
  const curbFreq = 22 + s * 42;
  const offRoadLevel = surfaceType === 'offroad' && s > 0.05 ? Math.min(0.32, 0.08 + s * 0.24) : 0;
  const bridgeLevel = onBridge && surfaceType !== 'air' && s > 0.1 ? Math.min(0.26, s * 0.22) : 0;
  const crowdLevel = nearGrandstand ? Math.min(0.14, 0.055 + s * 0.075) : 0;
  const rainLevel = isRaining ? Math.min(0.2, 0.075 + s * 0.11) : 0;
  return { curbLevel, curbFreq, offRoadLevel, bridgeLevel, crowdLevel, rainLevel };
}

export function createCarAudioEngine(options = {}) {
  return new CarAudioEngine(options);
}
