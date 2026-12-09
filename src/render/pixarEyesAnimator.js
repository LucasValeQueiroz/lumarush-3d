/**
 * Interactive Pixar-style expressive windshield eyes animator for LumaRush 3D.
 *
 * Pure state machine (`createPixarEyesController`) + high-FPS 2D Canvas renderer
 * (`renderPixarEyesCanvas`):
 *  - Natural single & double blinking every 2.4–5.0s (fast close, spring open)
 *  - Dynamic gaze tracking: eyes look INTO turns/drifts (`steerAngle`), and
 *    casually glance left/right/up while idling on the grid or in the Garage!
 *  - Speed & Nitro excitement: eyelids lift wider and pupils dilate on hard
 *    acceleration & Nitro boost, with extra bright specular catchlights!
 *  - Confident racer brow squint during Drifts & hilarious wince on wall hits!
 */

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function seededRand(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Pure, deterministic-friendly Pixar eye animation controller (Node-testable).
 */
export function createPixarEyesController(seed = 1) {
  let rngStep = seed * 17 + 3;
  const nextRand = () => {
    rngStep += 1.37;
    return seededRand(rngStep);
  };

  let blinkTimer = 1.4 + nextRand() * 2.4;
  let blinkPhase = -1; // -1 = not blinking, 0..1 = blink cycle progress
  let pendingDoubleBlink = false;

  let idleGlanceTimer = 0.8 + nextRand() * 1.4;
  let idleLookX = 0;
  let idleLookY = 0;

  let lookX = 0;
  let lookY = 0;
  let openness = 0;
  let pupilScale = 1.0;
  let browTilt = 0; // +1 = determined racer V-brow, -0.5 = surprised/wide raised
  let blink = 0;
  let wince = 0;

  let lastDrawn = null;
  let redrawCooldown = 0;

  function step(dt, carState = {}) {
    const safeDt = clamp(dt, 0, 0.08);
    if (safeDt === 0) {
      return { lookX, lookY, openness, pupilScale, browTilt, blink, wince, needsRedraw: false };
    }

    const speed = Math.abs(carState.speed || 0);
    const maxSpeed = 64;
    const speedRatio = clamp(speed / maxSpeed, 0, 1.25);
    const steerAngle = carState.steerAngle || 0;
    const boosting = Boolean(carState.boostActive);
    const drifting = Boolean(carState.drifting);
    const braking = Boolean(carState.braking);
    const wallImpact = clamp(carState.wallHitImpact || 0, 0, 1);

    // 1. Natural single & double blinking
    if (blinkPhase >= 0) {
      // Fast snap close (~75ms), gentle spring open (~135ms) -> ~210ms full blink
      blinkPhase += safeDt / 0.21;
      if (blinkPhase >= 1) {
        blinkPhase = -1;
        blink = 0;
        if (pendingDoubleBlink) {
          pendingDoubleBlink = false;
          blinkTimer = 0.14;
        } else {
          blinkTimer = 2.4 + nextRand() * 2.6;
        }
      } else {
        // Asymmetric ease: peaks at 0.36
        const t = blinkPhase < 0.36 ? blinkPhase / 0.36 : 1 - (blinkPhase - 0.36) / 0.64;
        blink = Math.sin(clamp(t, 0, 1) * Math.PI * 0.5);
      }
    } else {
      blinkTimer -= safeDt;
      if (blinkTimer <= 0) {
        blinkPhase = 0;
        pendingDoubleBlink = nextRand() < 0.22;
      }
      blink = 0;
    }

    // 2. Wince on barrier impact
    const targetWince = wallImpact > 0.28 ? clamp((wallImpact - 0.28) * 1.4, 0, 1) : 0;
    wince += (targetWince - wince) * Math.min(1, 16 * safeDt);

    // 3. Gaze tracking (steer into turns while moving; lively glances while idling on grid/Garage!)
    let targetLookX = 0;
    let targetLookY = 0;
    if (speed > 2.5 || Math.abs(steerAngle) > 0.05) {
      // Negative steerAngle = right turn -> +lookX (canvas right = car's right!)
      targetLookX = clamp(-steerAngle * 2.25, -1, 1);
      targetLookY = boosting ? -0.18 : braking ? 0.14 : -speedRatio * 0.08;
    } else {
      idleGlanceTimer -= safeDt;
      if (idleGlanceTimer <= 0) {
        idleGlanceTimer = 1.3 + nextRand() * 1.9;
        const r = nextRand();
        if (r < 0.32) {
          idleLookX = -0.68 - nextRand() * 0.22; // Glance left
          idleLookY = (nextRand() - 0.5) * 0.25;
        } else if (r < 0.64) {
          idleLookX = 0.68 + nextRand() * 0.22; // Glance right
          idleLookY = (nextRand() - 0.5) * 0.25;
        } else {
          idleLookX = (nextRand() - 0.5) * 0.2; // Look straight ahead at start lights!
          idleLookY = -0.15;
        }
      }
      targetLookX = idleLookX;
      targetLookY = idleLookY;
    }

    lookX += (targetLookX - lookX) * Math.min(1, 10.5 * safeDt);
    lookY += (targetLookY - lookY) * Math.min(1, 9.0 * safeDt);

    // 4. Eyelid openness & brow expression (wide open on acceleration/Nitro, focused squint on Drift!)
    let targetOpenness = speedRatio * 0.22;
    let targetBrow = 0.1;
    let targetPupil = 1.0 + speedRatio * 0.16;

    if (boosting) {
      targetOpenness = 0.38;
      targetBrow = -0.35; // Excited wide-eyed lift!
      targetPupil = 1.38; // Adrenaline dilated pupils!
    } else if (drifting) {
      targetOpenness = -0.16;
      targetBrow = 0.48;  // Confident focused Pixar drift brow!
      targetPupil = 1.12;
    } else if (braking) {
      targetOpenness = -0.1;
      targetBrow = 0.28;
      targetPupil = 0.94;
    }

    if (wince > 0.2) {
      targetPupil = 0.8;
    }

    openness += (targetOpenness - openness) * Math.min(1, 8.5 * safeDt);
    browTilt += (targetBrow - browTilt) * Math.min(1, 8.5 * safeDt);
    pupilScale += (targetPupil - pupilScale) * Math.min(1, 10.0 * safeDt);

    const effectiveBlink = Math.max(blink, wince * 0.88);

    // Throttle canvas redraws (~28 Hz max) and skip when virtually unchanged
    redrawCooldown = Math.max(0, redrawCooldown - safeDt);
    let needsRedraw = false;
    if (redrawCooldown === 0) {
      if (
        !lastDrawn ||
        Math.abs(effectiveBlink - lastDrawn.blink) > 0.015 ||
        Math.abs(lookX - lastDrawn.lookX) > 0.015 ||
        Math.abs(lookY - lastDrawn.lookY) > 0.015 ||
        Math.abs(openness - lastDrawn.openness) > 0.012 ||
        Math.abs(pupilScale - lastDrawn.pupilScale) > 0.012 ||
        Math.abs(browTilt - lastDrawn.browTilt) > 0.015
      ) {
        needsRedraw = true;
        redrawCooldown = 1 / 28;
        lastDrawn = { blink: effectiveBlink, lookX, lookY, openness, pupilScale, browTilt };
      }
    }

    return {
      lookX,
      lookY,
      openness,
      pupilScale,
      browTilt,
      blink: effectiveBlink,
      wince,
      boosting,
      needsRedraw,
    };
  }

  function forceRedraw() {
    lastDrawn = null;
    redrawCooldown = 0;
  }

  return { step, forceRedraw };
}

/**
 * Renders the expressive Pixar windshield eyes onto a 2D Canvas using live
 * animated state (blink, lookX/Y, openness, pupilScale, browTilt, Nitro glow).
 */
export function renderPixarEyesCanvas(canvas, bodyHex, eyeState = {}, lidPalette = null) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const sx = w / 1024;
  const sy = h / 384;

  const lookX = eyeState.lookX ?? 0;
  const lookY = eyeState.lookY ?? 0;
  const openness = eyeState.openness ?? 0;
  const pupilScale = eyeState.pupilScale ?? 1.0;
  const browTilt = eyeState.browTilt ?? 0.1;
  const blink = eyeState.blink ?? 0;
  const boosting = Boolean(eyeState.boosting);

  ctx.clearRect(0, 0, w, h);

  // Outer dark windshield rubber gasket
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  // Bright glossy Pixar sclera
  const scleraGrad = ctx.createLinearGradient(0, 50 * sy, 0, h);
  scleraGrad.addColorStop(0, '#dbe2ea');
  scleraGrad.addColorStop(0.28, '#f8fafc');
  scleraGrad.addColorStop(0.82, '#ffffff');
  scleraGrad.addColorStop(1, '#d6dde6');
  ctx.fillStyle = scleraGrad;
  ctx.beginPath();
  ctx.roundRect(18 * sx, 16 * sy, w - 36 * sx, h - 32 * sy, 26 * sx);
  ctx.fill();

  // Ambient eyelid shadow over sclera
  const shadowY = (118 - openness * 65 + blink * 155) * sy;
  const shadowGrad = ctx.createLinearGradient(0, shadowY, 0, shadowY + 90 * sy);
  shadowGrad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
  shadowGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.fillRect(18 * sx, shadowY, w - 36 * sx, 90 * sy);

  // Subtle vertical bridge shade between left and right eyes
  const bridgeGrad = ctx.createRadialGradient(w * 0.5, h * 0.62, 10 * sx, w * 0.5, h * 0.62, 110 * sx);
  bridgeGrad.addColorStop(0, 'rgba(148, 163, 184, 0.34)');
  bridgeGrad.addColorStop(1, 'rgba(148, 163, 184, 0)');
  ctx.fillStyle = bridgeGrad;
  ctx.fillRect(w * 0.5 - 120 * sx, 110 * sy, 240 * sx, h - 120 * sy);

  // Animated Irises & Dilating Pupils (skip when fully closed for clean blink)
  if (blink < 0.96) {
    const gazeShiftX = lookX * 72 * sx;
    const gazeShiftY = lookY * 34 * sy;
    const eyeCenters = [w * 0.365, w * 0.635];

    for (const baseCx of eyeCenters) {
      const cx = baseCx + gazeShiftX;
      const cy = h * 0.64 + gazeShiftY;

      // Outer dark iris limbal ring
      ctx.fillStyle = '#0f1c18';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 66 * sx, 56 * sy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glossy emerald-teal Pixar iris gradient (brightens slightly during Nitro!)
      const irisGrad = ctx.createRadialGradient(cx, cy + 8 * sy, 12 * sx, cx, cy, 58 * sx);
      irisGrad.addColorStop(0, boosting ? '#67e8f9' : '#5eead4');
      irisGrad.addColorStop(0.42, boosting ? '#0ea5e9' : '#2d6a5c');
      irisGrad.addColorStop(0.78, '#16352e');
      irisGrad.addColorStop(1, '#091512');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 58 * sx, 49 * sy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Dynamic dilating deep-black pupil
      const pRx = 32 * pupilScale * sx;
      const pRy = 28 * pupilScale * sy;
      ctx.fillStyle = '#05070a';
      ctx.beginPath();
      ctx.ellipse(cx, cy, pRx, pRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Crisp Pixar twin specular catchlights (grow & sparkle on Nitro!)
      const glintScale = boosting ? 1.28 : 1.0;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx - 20 * sx, cy - 16 * sy, 14 * glintScale * sx, 11 * glintScale * sy, -0.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath();
      ctx.arc(cx + 16 * sx, cy + 12 * sy, 6.5 * glintScale * sx, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Dynamic body-colored upper eyelids (lift up on acceleration/Nitro, drop smoothly on Blink!)
  const lidLight = lidPalette?.light ?? bodyHex;
  const lidMid = lidPalette?.mid ?? bodyHex;
  const lidDark = lidPalette?.dark ?? '#1e293b';

  const openLift = openness * 72; // positive = eyelids lift higher (wider eyes!)
  const blinkDrop = blink * 255;  // 1.0 = fully sweeps down across windshield
  const edgeY = clamp(174 - openLift + blinkDrop, 72, 378) * sy;
  const archY = clamp(114 - openLift * 1.15 + blinkDrop * 1.08, 42, 378) * sy;
  const centerY = clamp(172 - openLift * 0.75 + browTilt * 38 + blinkDrop * 0.98, 66, 378) * sy;

  const lidGrad = ctx.createLinearGradient(0, 0, 0, Math.max(edgeY, centerY) + 12 * sy);
  lidGrad.addColorStop(0, lidDark);
  lidGrad.addColorStop(0.55, lidMid);
  lidGrad.addColorStop(0.92, lidLight);
  lidGrad.addColorStop(1, lidDark);

  ctx.fillStyle = lidGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, edgeY);
  ctx.quadraticCurveTo(w * 0.72, archY, w * 0.5, centerY);
  ctx.quadraticCurveTo(w * 0.28, archY, 0, edgeY);
  ctx.closePath();
  ctx.fill();

  // Crisp dark eyeliner rim along the moving eyelid edge
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.lineWidth = Math.max(3, 6 * sy);
  ctx.beginPath();
  ctx.moveTo(0, edgeY);
  ctx.quadraticCurveTo(w * 0.28, archY, w * 0.5, centerY);
  ctx.quadraticCurveTo(w * 0.72, archY, w, edgeY);
  ctx.stroke();

  // Subtle lower eyelid rise during full blink / wince for organic Pixar squash
  if (blink > 0.25) {
    const lowerRise = (blink - 0.25) * 65 * sy;
    ctx.fillStyle = lidDark;
    ctx.fillRect(0, h - lowerRise, w, lowerRise);
  }

  // Glossy diagonal glass reflection sheen across windshield
  const sheenGrad = ctx.createLinearGradient(0, 0, w * 0.65, h);
  sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
  sheenGrad.addColorStop(0.42, 'rgba(255, 255, 255, 0.02)');
  sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, 0, w, h);
}
