import * as THREE from 'three';
import { instantiateGt911Model } from './gt911ModelLoader.js';
import { batchStaticGroupByMaterial, batchStaticGroupToVertexColor, optimizeSceneryForMobile } from './staticBatcher.js';
import { createCockpitInterior } from './cockpitInterior.js';
import { computeBrakeRotorThermalGlow, computeActiveAeroState } from '../core/physics.js';
import { computeRivalDetailLod } from '../core/renderMath.js';
import { shouldUseHighPolyRivalGlb } from '../core/platform.js';
import { createPixarEyesController, renderPixarEyesCanvas } from './pixarEyesAnimator.js';

/**
 * Builds an original Pixar-meets-Forza GT sports coupe inspired by classic
 * rear-engine fastback silhouettes, using a true multi-station parametric lofted
 * body shell (wide muscular rear haunches, narrow teardrop greenhouse, raised
 * front headlight fenders with hood valley), curved wrap-around Pixar eyes
 * windshield, oval 4-point LED headlights, 3-section slatted front bumper,
 * turbo side intakes, full-width crimson LED lightbar, active GT rear spoiler
 * with 3rd brake light, dual oval chrome exhausts, and 5 split Y-spoke gunmetal
 * alloy wheels with fixed yellow brake calipers.
 */
export const CAR_VISUAL_SCALE = 1.70;

// Pre-allocated static THREE.Color constants for 120 FPS zero-allocation lighting hot loops
const C_HL_HIGH = new THREE.Color('#ffffff');
const C_HL_COOL = new THREE.Color('#e0f2fe');
const C_HL_WARM = new THREE.Color('#fef3c7');
const C_AMBER_ON = new THREE.Color('#ff9500');
const C_AMBER_OFF_F = new THREE.Color('#451a03');
const C_AMBER_OFF_R = new THREE.Color('#2a0e05');
const C_DRL_WHITE = new THREE.Color('#f1f5f9');
const C_BRAKE_HARD = new THREE.Color('#ff001e');
const C_BRAKE_MID = new THREE.Color('#ff0a24');
const C_BRAKE_TAIL = new THREE.Color('#ff1128');
const C_REV_WHITE = new THREE.Color('#ffffff');
const C_REV_OFF = new THREE.Color('#111111');

let sharedContactShadowTex = null;
let sharedGroundLightPoolTex = null;

function getGroundLightPoolTexture() {
  if (sharedGroundLightPoolTex) return sharedGroundLightPoolTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.58)');
  grad.addColorStop(0.68, 'rgba(255, 255, 255, 0.16)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedGroundLightPoolTex = tex;
  return tex;
}

function disposeGroupGeometries(group) {
  if (!group) return;
  group.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      obj.geometry.dispose();
    }
  });
  group.clear();
}

export function createCarMesh(options = {}) {
  const primaryColor = options.primaryColor ?? '#9ca3af';
  const accentColor = options.accentColor ?? '#facc15';
  const driverName = options.driverName ?? null;
  const isRival = Boolean(options.isRival);
  const isMobile = Boolean(options.isMobile);
  const graphicsTier = options.graphicsTier || 'medium';

  const root = new THREE.Group();
  root.scale.setScalar(CAR_VISUAL_SCALE);
  const bodyGroup = new THREE.Group();
  const proceduralBodyGroup = new THREE.Group();
  const proceduralWheelsGroup = new THREE.Group();
  const glbContainer = new THREE.Group();
  bodyGroup.add(proceduralBodyGroup, glbContainer);
  root.add(bodyGroup, proceduralWheelsGroup);

  // Use proceduralBodyGroup for all fallback procedural meshes while GLB loads
  const _origBodyAdd = bodyGroup.add.bind(bodyGroup);
  const procTarget = proceduralBodyGroup;

  // Hero car and High/Ultra rivals use identical dual-lobe MeshPhysicalMaterial clearcoat;
  // Low/Medium mobile rivals use calibrated high-gloss MeshStandardMaterial to keep 60-120 FPS.
  const usePhysicalClearcoat = !isRival || graphicsTier === 'high' || graphicsTier === 'ultra';
  const paintMat = !usePhysicalClearcoat
    ? new THREE.MeshStandardMaterial({
        color: primaryColor,
        roughness: 0.12,
        metalness: 0.78,
        envMapIntensity: 2.35,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        color: primaryColor,
        roughness: 0.17,
        metalness: 0.72,
        clearcoat: 1.0,
        clearcoatRoughness: 0.055,
        envMapIntensity: 1.85,
        side: THREE.DoubleSide,
      });

  const caliperMat = isRival
    ? new THREE.MeshStandardMaterial({
        color: accentColor,
        roughness: 0.26,
        metalness: 0.32,
      })
    : new THREE.MeshPhysicalMaterial({
        color: accentColor,
        roughness: 0.25,
        metalness: 0.28,
        clearcoat: 0.85,
        clearcoatRoughness: 0.08,
      });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#111419',
    roughness: 0.52,
    metalness: 0.35,
  });

  const matteGrilleMat = new THREE.MeshStandardMaterial({
    color: '#090b0f',
    roughness: 0.78,
    metalness: 0.18,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e5e7eb',
    metalness: 0.94,
    roughness: 0.14,
  });

  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: isRival && isMobile ? '#94a3b8' : '#2c313a',
    metalness: 0.82,
    roughness: 0.24,
  });

  const glassMat = !usePhysicalClearcoat
    ? new THREE.MeshStandardMaterial({
        color: '#0c1320',
        roughness: 0.08,
        metalness: 0.28,
        envMapIntensity: 1.5,
      })
    : new THREE.MeshPhysicalMaterial({
        color: '#0c1320',
        roughness: 0.06,
        metalness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
      });

  // Soft baked contact AO shadow under the car (works on every tier incl. Potato)
  const aoTex = sharedContactShadowTex || (sharedContactShadowTex = createContactShadowTexture());
  const aoPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.25, 5.25),
    new THREE.MeshBasicMaterial({
      map: aoTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    }),
  );
  aoPlane.rotation.x = -Math.PI / 2;
  aoPlane.position.set(0, 0.025, 0);
  root.add(aoPlane);

  // Floating motorsport driver nameplate above rival cars (friends grid!)
  let badgeSprite = null;
  if (driverName) {
    badgeSprite = createDriverNameSprite(driverName, primaryColor);
    badgeSprite.position.set(0, 2.32, 0);
    root.add(badgeSprite);
  }

  // 1. Sculpted multi-station parametric lofted GT Coupe body shell
  const bodyGeo = buildLoftedGtBodyGeometry();
  const sculptedBody = new THREE.Mesh(bodyGeo, paintMat);
  sculptedBody.castShadow = true;
  sculptedBody.receiveShadow = true;
  bodyGroup.add(sculptedBody);

  // Lower aerodynamic side rocker skirts & undertray (tucked cleanly under body)
  const undertray = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.09, 3.2), matteGrilleMat);
  undertray.position.set(0, 0.255, 0.0);
  bodyGroup.add(undertray);

  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 1.72), darkTrimMat);
    skirt.position.set(side * 0.89, 0.275, 0.01);
    bodyGroup.add(skirt);
  }

  // 2. Curved wrap-around Pixar Windshield with live animated expressive eyes
  const eyesCanvas = document.createElement('canvas');
  eyesCanvas.width = usePhysicalClearcoat ? 512 : 256;
  eyesCanvas.height = usePhysicalClearcoat ? 192 : 96;
  let currentBodyHex = primaryColor;
  const computeLidPalette = (hex) => {
    const base = new THREE.Color(hex);
    return {
      light: base.clone().offsetHSL(0, 0, 0.14).getStyle(),
      mid: base.getStyle(),
      dark: base.clone().offsetHSL(0, 0, -0.18).getStyle(),
    };
  };
  let lidPalette = computeLidPalette(primaryColor);
  const eyeSeed = Math.abs(primaryColor.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0)) % 97 + 1;
  const eyesController = createPixarEyesController(eyeSeed);
  let lastEyeTickMs = typeof performance !== 'undefined' ? performance.now() : 0;

  renderPixarEyesCanvas(eyesCanvas, currentBodyHex, {}, lidPalette);
  const eyesTex = new THREE.CanvasTexture(eyesCanvas);
  eyesTex.colorSpace = THREE.SRGBColorSpace;
  eyesTex.anisotropy = isMobile ? 4 : 8;

  const windshieldMat = !usePhysicalClearcoat
    ? new THREE.MeshStandardMaterial({
        map: eyesTex,
        roughness: 0.14,
        metalness: 0.1,
      })
    : new THREE.MeshPhysicalMaterial({
        map: eyesTex,
        roughness: 0.1,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
      });
  const windshieldGeo = buildCurvedWindshieldGeometry();
  const windshield = new THREE.Mesh(windshieldGeo, windshieldMat);
  bodyGroup.add(windshield);

  // 3. Curved fastback rear glass + rear engine deck cooling louvers
  const rearGlassGeo = buildCurvedRearGlassGeometry();
  const rearGlass = new THREE.Mesh(rearGlassGeo, glassMat);
  bodyGroup.add(rearGlass);

  // Longitudinal engine deck cooling louvers beneath rear glass
  for (let i = -4; i <= 4; i++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.025, 0.34), matteGrilleMat);
    louver.position.set(i * 0.11, 0.945 - Math.abs(i) * 0.008, -1.56);
    louver.rotation.x = -0.26;
    bodyGroup.add(louver);
  }

  // 4. Surface-conforming curved teardrop side windows (zero protruding edges!)
  for (const side of [-1, 1]) {
    const sideGlass = new THREE.Mesh(buildCurvedSideWindowGeometry(side), glassMat);
    bodyGroup.add(sideGlass);
  }

  // 5. Aerodynamic side mirrors on swept stalks + flush door handles
  const mirrorHousingGeo = new THREE.SphereGeometry(0.115, 14, 12);
  const mirrorStalkGeo = new THREE.BoxGeometry(0.16, 0.036, 0.075);
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(mirrorStalkGeo, paintMat);
    stalk.position.set(side * 0.91, 0.94, 0.44);
    stalk.rotation.z = side * 0.25;
    bodyGroup.add(stalk);

    const mirror = new THREE.Mesh(mirrorHousingGeo, paintMat);
    mirror.scale.set(1.28, 0.68, 0.92);
    mirror.position.set(side * 1.03, 0.98, 0.43);
    mirror.castShadow = true;
    bodyGroup.add(mirror);

    // Flush metallic door handle
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.032, 0.16), darkTrimMat);
    handle.position.set(side * 0.935, 0.82, -0.22);
    bodyGroup.add(handle);
  }

  // 6. Recessed Turbo Side Air Intakes ahead of rear wheel arches
  const intakeShape = new THREE.Shape();
  intakeShape.moveTo(0, -0.15);
  intakeShape.lineTo(0.24, -0.12);
  intakeShape.quadraticCurveTo(0.26, 0.04, 0.16, 0.16);
  intakeShape.lineTo(-0.02, 0.13);
  intakeShape.closePath();
  const sideIntakeGeo = new THREE.ExtrudeGeometry(intakeShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  for (const side of [-1, 1]) {
    const scoop = new THREE.Mesh(sideIntakeGeo, matteGrilleMat);
    scoop.position.set(side * 0.955, 0.69, -0.78);
    scoop.rotation.y = side > 0 ? Math.PI / 2 - 0.12 : -Math.PI / 2 + 0.12;
    bodyGroup.add(scoop);

    // Horizontal aero divider vane inside turbo scoop
    const vane = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.022, 0.22), darkTrimMat);
    vane.position.set(side * 0.985, 0.695, -0.69);
    bodyGroup.add(vane);
  }

  // 7. Signature Oval Recessed 4-Point LED Projector Headlights (100% flush on front fender crests)
  const drlMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e0f2fe',
    emissiveIntensity: 1.85,
    roughness: 0.08,
  });
  const headlightGlassMat = isRival
    ? new THREE.MeshStandardMaterial({
        color: '#dbeafe',
        transparent: true,
        opacity: 0.28,
        roughness: 0.1,
        metalness: 0.1,
      })
    : new THREE.MeshPhysicalMaterial({
        color: '#dbeafe',
        transparent: true,
        opacity: 0.28,
        roughness: 0.05,
        metalness: 0.1,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
      });

  for (const side of [-1, 1]) {
    const hlGroup = new THREE.Group();
    hlGroup.position.set(side * 0.72, 0.715, 1.81);
    // Match exact front fender slope so full oval sits flush with zero cut-off
    hlGroup.rotation.x = -0.82;
    hlGroup.rotation.y = side * 0.19;
    hlGroup.rotation.z = -side * 0.14;

    // Complete 360° dark metallic housing bezel
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.024, 12, 28), darkTrimMat);
    bezel.scale.set(0.86, 1.1, 0.55);
    hlGroup.add(bezel);

    // Inner matte-black projector bucket
    const bucket = new THREE.Mesh(new THREE.CircleGeometry(0.168, 24), matteGrilleMat);
    bucket.scale.set(0.86, 1.1, 1);
    bucket.position.z = -0.004;
    hlGroup.add(bucket);

    // Central glossy xenon projector orb
    const projector = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), chromeMat);
    projector.scale.set(1, 1, 0.45);
    projector.position.z = 0.008;
    hlGroup.add(projector);

    // 4-point LED DRL cross/dot signature cleanly inside the oval
    const drlOffsets = [
      [-0.075, 0.088],
      [0.075, 0.088],
      [-0.075, -0.088],
      [0.075, -0.088],
    ];
    for (const [dx, dy] of drlOffsets) {
      const dot = new THREE.Mesh(
        new THREE.BoxGeometry(isRival && isMobile ? 0.026 : 0.038, isRival && isMobile ? 0.013 : 0.018, 0.016),
        drlMat,
      );
      dot.position.set(dx, dy, 0.018);
      dot.rotation.z = Math.atan2(dy, dx);
      hlGroup.add(dot);
    }

    // Sleek low-profile clear glass lens cover (skipped on mobile rivals to eliminate 22 transparent overdraw calls)
    if (!(isRival && isMobile)) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.172, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
        headlightGlassMat,
      );
      dome.rotation.x = Math.PI / 2;
      dome.scale.set(0.86, 1.1, 0.24);
      dome.position.z = 0.004;
      hlGroup.add(dome);
    }

    bodyGroup.add(hlGroup);
  }

  // 8. Bold 3-Section Lower Front Bumper Intakes with Horizontal Slats + Curved Splitter
  // Recessed center wide radiator intake
  const centerGrille = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.21, 0.14), matteGrilleMat);
  centerGrille.position.set(0, 0.37, 2.085);
  bodyGroup.add(centerGrille);

  // Subtle horizontal crossbar inside center intake
  const centerSlat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.018, 0.04), darkTrimMat);
  centerSlat.position.set(0, 0.37, 2.15);
  bodyGroup.add(centerSlat);

  // Side outer intakes with 3 crisp horizontal aerodynamic louvre slats (classic 911 Turbo fascia!)
  for (const side of [-1, 1]) {
    const sideIntake = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.22, 0.15), matteGrilleMat);
    sideIntake.position.set(side * 0.59, 0.375, 2.01);
    sideIntake.rotation.y = side * 0.25;
    bodyGroup.add(sideIntake);

    // Upper slim glowing LED DRL/turn-signal light strip over each outer intake (iconic GT fascia!)
    const intakeLedStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.02, 0.03),
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#f8fafc',
        emissiveIntensity: 1.6,
        roughness: 0.1,
      }),
    );
    intakeLedStrip.position.set(side * 0.59, 0.49, 2.085);
    intakeLedStrip.rotation.y = side * 0.25;
    bodyGroup.add(intakeLedStrip);

    // Subtle amber front-fender side marker light
    const sideMarker = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.024, 0.12),
      new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#fbbf24',
        emissiveIntensity: 0.9,
        roughness: 0.2,
      }),
    );
    sideMarker.position.set(side * 0.985, 0.53, 1.72);
    sideMarker.rotation.y = side * 0.18;
    bodyGroup.add(sideMarker);

    // Twin sculpted hood character crease lines sweeping from windshield to crest
    const creaseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.48, 0.885, 0.92),
      new THREE.Vector3(side * 0.41, 0.81, 1.4),
      new THREE.Vector3(side * 0.26, 0.695, 1.84),
    ]);
    const creaseMesh = new THREE.Mesh(
      new THREE.TubeGeometry(creaseCurve, 14, 0.008, 6, false),
      darkTrimMat,
    );
    bodyGroup.add(creaseMesh);

    for (const sy of [0.32, 0.375, 0.43]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.017, 0.045), gunmetalMat);
      slat.position.set(side * 0.59, sy, 2.08);
      slat.rotation.y = side * 0.25;
      bodyGroup.add(slat);
    }

    // Sculpted painted vertical bumper pillar separating center & outer intakes
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.23, 0.14), paintMat);
    pillar.position.set(side * 0.34, 0.375, 2.08);
    pillar.rotation.y = side * 0.12;
    bodyGroup.add(pillar);
  }

  // Curved front carbon splitter lip hugging the rounded bumper nose
  const splitterCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, 0, -0.22),
    new THREE.Vector3(-0.44, 0, -0.04),
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.44, 0, -0.04),
    new THREE.Vector3(0.78, 0, -0.22),
  ]);
  const splitterGeo = new THREE.TubeGeometry(splitterCurve, 20, 0.034, 8, false);
  splitterGeo.scale(1, 0.52, 1.4);
  const frontSplitter = new THREE.Mesh(splitterGeo, darkTrimMat);
  frontSplitter.position.set(0, 0.255, 2.12);
  bodyGroup.add(frontSplitter);

  // Original Golden-Black LUMAIRAM Shield Crest on nose (100% original emblem; skipped on mobile rivals to save 11 draw calls)
  let crestTex = null;
  if (!(isRival && isMobile)) {
    crestTex = createLumairamCrestTexture();
    const crestMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.15, 0.18),
      isRival
        ? new THREE.MeshStandardMaterial({
            map: crestTex,
            transparent: true,
            roughness: 0.28,
            metalness: 0.45,
          })
        : new THREE.MeshPhysicalMaterial({
            map: crestTex,
            transparent: true,
            roughness: 0.24,
            metalness: 0.55,
            clearcoat: 0.9,
          }),
    );
    crestMesh.position.set(0, 0.655, 1.99);
    crestMesh.rotation.x = -1.1;
    bodyGroup.add(crestMesh);
  }

  // 9. Full-Width Continuous Crimson LED Taillight Bar (iconic rear view!)
  const tailMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ff162b',
    emissiveIntensity: 1.15,
    roughness: 0.12,
  });

  // Recessed smoked dark rear lightbar bezel spanning fender-to-fender
  const rearBezelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.87, -0.015, 0.16),
    new THREE.Vector3(-0.45, -0.004, 0.03),
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.45, -0.004, 0.03),
    new THREE.Vector3(0.87, -0.015, 0.16),
  ]);
  const bezelTube = new THREE.Mesh(
    new THREE.TubeGeometry(rearBezelCurve, 28, 0.044, 10, false),
    matteGrilleMat,
  );
  bezelTube.scale.set(1, 0.85, 1);
  bezelTube.position.set(0, 0.77, -2.06);
  bodyGroup.add(bezelTube);

  // Razor-sharp continuous crimson LED light blade
  const ledCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.85, -0.015, 0.16),
    new THREE.Vector3(-0.45, -0.004, 0.03),
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.45, -0.004, 0.03),
    new THREE.Vector3(0.85, -0.015, 0.16),
  ]);
  const ledBlade = new THREE.Mesh(
    new THREE.TubeGeometry(ledCurve, 28, 0.02, 8, false),
    tailMat,
  );
  ledBlade.scale.set(1, 0.72, 1);
  ledBlade.position.set(0, 0.77, -2.092);
  ledBlade.userData.noBatch = true;
  bodyGroup.add(ledBlade);

  // 10. Sleek Curved Active GT-RS Carbon Rear Spoiler + Endplates + Integrated 3rd Brake Light Strip
  const wingCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, -0.045, 0.12),
    new THREE.Vector3(-0.42, -0.008, 0.02),
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.42, -0.008, 0.02),
    new THREE.Vector3(0.78, -0.045, 0.12),
  ]);
  const wingBladeGeo = new THREE.TubeGeometry(wingCurve, 24, 0.068, 10, false);
  wingBladeGeo.scale(1, 0.34, 1.72);
  const wingBlade = new THREE.Mesh(wingBladeGeo, darkTrimMat);
  wingBlade.position.set(0, 1.03, -1.94);
  wingBlade.castShadow = true;
  bodyGroup.add(wingBlade);

  // GT-RS Carbon Wing Endplates matching the hero Luma701 GT-RS silhouette
  const endplateGeo = new THREE.BoxGeometry(0.032, 0.16, 0.28);
  for (const ex of [-0.79, 0.79]) {
    const plate = new THREE.Mesh(endplateGeo, darkTrimMat);
    plate.position.set(ex, 1.0, -1.82);
    bodyGroup.add(plate);
  }

  // Sculpted black active-wing risers (tucked cleanly beneath the curved airfoil)
  for (const sx of [-0.52, 0.52]) {
    const riser = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.125, 0.17), darkTrimMat);
    riser.position.set(sx, 0.915, -1.91);
    riser.rotation.x = -0.18;
    bodyGroup.add(riser);
  }

  // Center high-mounted red 3rd brake light strip tucked right under spoiler
  const thirdBrake = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.024, 0.03), tailMat);
  thirdBrake.position.set(0, 0.96, -1.98);
  thirdBrake.userData.noBatch = true;
  bodyGroup.add(thirdBrake);

  // 11. Sculpted Rear Diffuser Valance + Dual Large Oval Chrome Exhaust Pipes
  const rearValance = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.24, 0.22), matteGrilleMat);
  rearValance.position.set(0, 0.37, -1.99);
  bodyGroup.add(rearValance);

  // Diffuser vertical aero fins
  for (const fx of [-0.24, 0, 0.24]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.14, 0.18), darkTrimMat);
    fin.position.set(fx, 0.32, -2.06);
    bodyGroup.add(fin);
  }

  // Dual large oval chrome-rimmed exhaust tips with dark inner bores
  const exhaustOuterGeo = new THREE.CylinderGeometry(0.088, 0.095, 0.22, 18);
  exhaustOuterGeo.rotateX(Math.PI / 2);
  exhaustOuterGeo.scale(1.32, 0.88, 1);

  const exhaustInnerGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.23, 16);
  exhaustInnerGeo.rotateX(Math.PI / 2);
  exhaustInnerGeo.scale(1.32, 0.88, 1);

  for (const ex of [-0.5, 0.5]) {
    const tip = new THREE.Mesh(exhaustOuterGeo, chromeMat);
    tip.position.set(ex, 0.36, -2.06);
    bodyGroup.add(tip);

    const bore = new THREE.Mesh(exhaustInnerGeo, matteGrilleMat);
    bore.position.set(ex, 0.36, -2.075);
    bodyGroup.add(bore);
  }

  // 12. 5 Split Y-Spoke (10-Spoke) Gunmetal Alloy Wheels + Yellow Brake Calipers (tucked flush inside fenders!)
  const tireMat = new THREE.MeshStandardMaterial({ color: '#111419', roughness: 0.86, metalness: 0.06 });
  const rotorMat = new THREE.MeshStandardMaterial({ color: '#9ca3af', metalness: 0.88, roughness: 0.32 });

  // Outer tire radius = 0.275 + 0.105 = 0.380 (top of tire at y=0.76, safely inside y=0.85 fenders!)
  const tireTorusGeo = new THREE.TorusGeometry(0.275, 0.105, 14, 28);
  tireTorusGeo.rotateY(Math.PI / 2);
  const tireBarrelGeo = new THREE.CylinderGeometry(0.285, 0.285, 0.23, 26);
  tireBarrelGeo.rotateZ(Math.PI / 2);

  // Machined bright silver outer rim lip + inner dark gunmetal barrel
  const silverLipGeo = new THREE.TorusGeometry(0.255, 0.015, 10, 28);
  silverLipGeo.rotateY(Math.PI / 2);
  const rimInnerRingGeo = new THREE.TorusGeometry(0.228, 0.02, 10, 24);
  rimInnerRingGeo.rotateY(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.066, 0.072, 0.25, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const rotorGeo = new THREE.CylinderGeometry(0.195, 0.195, 0.032, 22);
  rotorGeo.rotateZ(Math.PI / 2);

  // Split Y-spoke bar
  const ySpokeGeo = new THREE.BoxGeometry(0.024, 0.23, 0.022);

  // Fixed painted brake caliper (curved block mounted on non-spinning upright)
  const caliperGeo = new THREE.BoxGeometry(0.068, 0.145, 0.086);

  // Sculpted painted fender wheel-arch eyebrows + dark inner wheel-well backing discs
  const archLipGeo = new THREE.TorusGeometry(0.415, 0.036, 10, 22, Math.PI * 0.92);
  archLipGeo.rotateY(Math.PI / 2);
  const archBackGeo = new THREE.CircleGeometry(0.41, 20);
  archBackGeo.rotateY(Math.PI / 2);

  const wheelSpins = [];
  const frontPivots = [];
  const wheelCoords = [
    { x: -0.9, y: 0.38, z: 1.28, front: true, widthScale: 1.0 },
    { x: 0.9, y: 0.38, z: 1.28, front: true, widthScale: 1.0 },
    { x: -0.94, y: 0.39, z: -1.26, front: false, widthScale: 1.12 },
    { x: 0.94, y: 0.39, z: -1.26, front: false, widthScale: 1.12 },
  ];

  for (const wc of wheelCoords) {
    const sideSign = wc.x < 0 ? -1 : 1;

    // Sculpted painted fender arch flare hugging the wheel cleanly
    const archLip = new THREE.Mesh(archLipGeo, paintMat);
    archLip.position.set(wc.x + sideSign * 0.115, wc.y + 0.02, wc.z);
    archLip.rotation.x = 0.12;
    bodyGroup.add(archLip);

    // Dark recessed wheel-well shadow disc behind the wheel
    const archBack = new THREE.Mesh(archBackGeo, matteGrilleMat);
    archBack.position.set(wc.x - sideSign * 0.06, wc.y + 0.02, wc.z);
    archBack.material = matteGrilleMat;
    if (sideSign < 0) archBack.rotation.y = Math.PI;
    bodyGroup.add(archBack);

    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wc.y, wc.z);

    // Fixed brake caliper (does NOT spin with wheel — skipped on mobile rivals to save 44 draw calls!)
    if (!(isRival && isMobile)) {
      const caliper = new THREE.Mesh(caliperGeo, caliperMat);
      caliper.position.set(sideSign * 0.055, 0.035, wc.front ? -0.135 : 0.135);
      caliper.rotation.x = wc.front ? -0.25 : 0.25;
      pivot.add(caliper);
    }

    const spinGroup = new THREE.Group();
    const tireTorus = new THREE.Mesh(tireTorusGeo, tireMat);
    tireTorus.scale.set(wc.widthScale, 1, 1);
    tireTorus.castShadow = true;
    const tireBarrel = new THREE.Mesh(tireBarrelGeo, tireMat);
    tireBarrel.scale.set(wc.widthScale, 1, 1);
    const hub = new THREE.Mesh(hubGeo, gunmetalMat);
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = sideSign * 0.048;
    spinGroup.add(tireTorus, tireBarrel, hub, rotor);

    const outerX = sideSign * (0.105 * wc.widthScale);
    const silverLip = new THREE.Mesh(silverLipGeo, chromeMat);
    silverLip.position.x = outerX + sideSign * 0.012;
    const innerRing = new THREE.Mesh(rimInnerRingGeo, gunmetalMat);
    innerRing.position.x = outerX;
    spinGroup.add(silverLip, innerRing);

    // 5 Split Y-Spokes (10 radial prongs forming classic GT Y-pattern)
    for (let s = 0; s < 5; s++) {
      const baseAngle = (s / 5) * Math.PI * 2;
      for (const spread of [-0.19, 0.19]) {
        const ang = baseAngle + spread;
        const spoke = new THREE.Mesh(ySpokeGeo, gunmetalMat);
        const r = 0.135;
        spoke.position.set(
          outerX + sideSign * 0.006,
          Math.cos(ang) * r,
          Math.sin(ang) * r,
        );
        spoke.rotation.x = -(ang + spread * 0.65);
        spinGroup.add(spoke);
      }
    }

    // Center cap gold accent dot
    const centerCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.018, 14),
      caliperMat,
    );
    centerCap.rotation.z = Math.PI / 2;
    centerCap.position.x = outerX + sideSign * 0.02;
    spinGroup.add(centerCap);

    // Merge 17 wheel sub-meshes: 1 single glossy vertex-colored Phong draw call per wheel on mobile rivals!
    if (isRival && isMobile) {
      batchStaticGroupToVertexColor(spinGroup, {
        materialType: 'phong',
        shininess: 90,
        specular: '#e2e8f0',
        disableCastShadow: true,
        disableReceiveShadow: true,
      });
    } else {
      batchStaticGroupByMaterial(spinGroup);
    }

    pivot.add(spinGroup);
    proceduralWheelsGroup.add(pivot);

    wheelSpins.push(spinGroup);
    if (wc.front) frontPivots.push(pivot);
  }

  // Move all procedural meshes attached to bodyGroup into proceduralBodyGroup
  for (const child of [...bodyGroup.children]) {
    if (child !== proceduralBodyGroup && child !== glbContainer) {
      proceduralBodyGroup.add(child);
    }
  }
  // Merge ~65 static procedural body sub-meshes: on mobile rivals collapse solid parts into 1 showroom glossy mesh + glowing LED lightbar + crisp windshield!
  if (isRival && isMobile) {
    batchStaticGroupToVertexColor(proceduralBodyGroup, {
      materialType: 'standard',
      roughness: 0.14,
      metalness: 0.74,
      envMapIntensity: 2.05,
      disableCastShadow: false,
      disableReceiveShadow: true,
    });
    batchStaticGroupByMaterial(proceduralBodyGroup);
    windshield.material = new THREE.MeshPhongMaterial({
      map: eyesTex,
      shininess: 110,
      specular: new THREE.Color('#ffffff'),
    });
  } else {
    batchStaticGroupByMaterial(proceduralBodyGroup);
  }

  // Dynamic incandescent ceramic brake disc glow rings + white reverse lights + 3rd brake bar
  // Mounted on bodyGroup so they work seamlessly with BOTH the Draco 911 GLB and procedural fallback!
  const brakeGlowMat = new THREE.MeshBasicMaterial({
    color: '#ff5a1f',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const brakeGlowGeo = new THREE.RingGeometry(0.075, 0.2, 22);
  brakeGlowGeo.rotateY(Math.PI / 2);
  const brakeGlowMeshes = [];
  for (const wc of wheelCoords) {
    const sideSign = wc.x < 0 ? -1 : 1;
    const discGlow = new THREE.Mesh(brakeGlowGeo, brakeGlowMat);
    discGlow.position.set(wc.x + sideSign * 0.02, wc.y, wc.z);
    discGlow.visible = false;
    bodyGroup.add(discGlow);
    brakeGlowMeshes.push(discGlow);
  }

  // Procedural fallback reverse lights (only shown if procedural body is visible;
  // on the Luma701 GLB we drive the actual 3D taillight mesh emissive directly — 100% flush!)
  const reverseLightMat = new THREE.MeshBasicMaterial({
    color: '#f8fafc',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const reverseLightGeo = new THREE.BoxGeometry(0.14, 0.036, 0.024);
  const reverseLights = [];
  for (const sx of [-0.52, 0.52]) {
    const rev = new THREE.Mesh(reverseLightGeo, reverseLightMat);
    rev.position.set(sx, 0.72, -2.06);
    rev.visible = false;
    proceduralBodyGroup.add(rev);
    reverseLights.push(rev);
  }

  const thirdBrakeMat = new THREE.MeshBasicMaterial({
    color: '#ff1e38',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const thirdBrakeBar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.038, 0.045), thirdBrakeMat);
  thirdBrakeBar.position.set(0, 1.15, -1.56);
  thirdBrakeBar.visible = false;
  proceduralBodyGroup.add(thirdBrakeBar);

  // Lightweight Volumetric Fresnel Headlight Beams (active in Reflective Rain & Golden Sunset!)
  const headlightGroup = new THREE.Group();
  headlightGroup.visible = false;
  const beamGeo = new THREE.CylinderGeometry(0.11, 1.25, 6.2, 14, 1, true);
  beamGeo.rotateX(Math.PI / 2);
  beamGeo.translate(0, 0, 3.1); // apex at headlight, flaring forward along +Z
  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color('#e0f2fe') },
      uOpacity: { value: 0.36 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vViewNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float edgeSoft = pow(abs(dot(normalize(vViewNormal), viewDir)), 1.35);
        // vUv.y = 1 near headlight apex, 0 at far cone end
        float distFade = pow(clamp(vUv.y, 0.0, 1.0), 1.65) * smoothstep(0.0, 0.14, vUv.y);
        float alpha = edgeSoft * distFade * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // Soft Volumetric Fresnel Headlight Cones emerging 100% flush from Luma701 oval headlamps (ZERO floating spheres!)
  const headlightBeams = [];
  for (const hx of [-0.64, 0.64]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(hx, 0.65, 1.80);
    beam.rotation.x = 0.065; // angled gently onto the asphalt ahead
    headlightGroup.add(beam);
    headlightBeams.push(beam);
  }
  bodyGroup.add(headlightGroup);

  // Real Three.js Dynamic Environment-Interacting Lights (Hero car only — zero FPS cost on 11 AI rivals!):
  // Aligned flush to Luma701 optical assemblies (oval headlights, rear lightbar/reverse, amber corners):
  const envSpotLights = [];
  let envRearLight = null;
  let envFrontBlinkerLight = null;
  let envRearBlinkerLight = null;
  if (!isRival && !isMobile) {
    for (const hx of [-0.64, 0.64]) {
      const spot = new THREE.SpotLight('#e0f2fe', 0, 76, 0.45, 0.58, 1.45);
      spot.position.set(hx, 0.66, 1.86);
      spot.castShadow = false;
      // Keep visible = true & drive intensity = 0 when off to avoid mid-race Three.js shader recompiles!
      const target = new THREE.Object3D();
      target.position.set(hx * 1.45, -0.9, 24);
      bodyGroup.add(target);
      spot.target = target;
      bodyGroup.add(spot);
      envSpotLights.push({ spot, target, hx });
    }

    envRearLight = new THREE.PointLight('#ff142c', 0, 18, 1.55);
    envRearLight.position.set(0, 0.78, -2.18);
    bodyGroup.add(envRearLight);

    envFrontBlinkerLight = new THREE.PointLight('#ff9500', 0, 13, 1.6);
    envFrontBlinkerLight.position.set(0, 0.56, 2.08);
    bodyGroup.add(envFrontBlinkerLight);

    envRearBlinkerLight = new THREE.PointLight('#ff9500', 0, 13, 1.6);
    envRearBlinkerLight.position.set(0, 0.76, -2.14);
    bodyGroup.add(envRearBlinkerLight);
  }

  // Zero-Shader-Cost Additive Ground-Projected Light Pools (Asphalt 9 / Real Racing 3 technique):
  // Sits at y = 0.032 inside bodyGroup (world carState.y + 0.087m, flush 2.7cm above the +0.06m road mesh!)
  // so headlights, red brake, white reverse & amber turn signals illuminate the asphalt on ALL tiers!
  let groundHeadlightPool = null;
  let groundRearPool = null;
  let groundBlinkerPool = null;
  if (!isRival) {
    const poolTex = getGroundLightPoolTexture();
    const makePoolMat = (hex) =>
      new THREE.MeshBasicMaterial({
        map: poolTex,
        color: hex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });

    groundHeadlightPool = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 19.5), makePoolMat('#e0f2fe'));
    groundHeadlightPool.rotation.x = -Math.PI / 2;
    groundHeadlightPool.position.set(0, 0.032, 10.6);
    groundHeadlightPool.visible = false;
    groundHeadlightPool.renderOrder = 3;
    bodyGroup.add(groundHeadlightPool);

    groundRearPool = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5.4), makePoolMat('#ff142c'));
    groundRearPool.rotation.x = -Math.PI / 2;
    groundRearPool.position.set(0, 0.032, -3.7);
    groundRearPool.visible = false;
    groundRearPool.renderOrder = 3;
    bodyGroup.add(groundRearPool);

    groundBlinkerPool = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 5.8), makePoolMat('#ff9500'));
    groundBlinkerPool.rotation.x = -Math.PI / 2;
    groundBlinkerPool.position.set(1.45, 0.035, 0.1);
    groundBlinkerPool.visible = false;
    groundBlinkerPool.renderOrder = 3;
    bodyGroup.add(groundBlinkerPool);
  }

  let glbLightZones = null;
  let pendingWheelFinish = null;

  function setWheelFinish(finishSpec) {
    if (!finishSpec) return;
    pendingWheelFinish = finishSpec;
    if (!glbLightZones || !glbLightZones.wheelRims) return;
    for (const rm of glbLightZones.wheelRims) {
      rm.color.set(finishSpec.color || '#e2e8f0');
      if (typeof finishSpec.metalness === 'number') rm.metalness = finishSpec.metalness;
      if (typeof finishSpec.roughness === 'number') rm.roughness = finishSpec.roughness;
    }
  }
  let glbWindshieldMeshes = [];
  let glbSpoilerBladePivot = null;
  let spoilerPitchNow = -0.05;
  let glbTailMaterials = [];
  let glbFrontLightMaterials = [];
  let glbWheelSpins = [];
  let glbFrontPivots = [];
  let glbSetAccent = null;
  let glbBindLiveMirror = null;
  let lastHeadlightOpacity = 0;
  let lastHeadlightColor = '#e0f2fe';
  let lastLightSnap = null;
  let cockpitViewActive = false;

  // Detailed 3D GT Cockpit Interior (hero car only — preloaded smoothly during the LUMA ESPORTES boot splash
  // so switching to 1st-person Cockpit is 100% instant with zero pop-in or stutter!)
  let cockpitInterior = null;
  function ensureCockpitInterior() {
    if (isRival || cockpitInterior) return cockpitInterior;
    cockpitInterior = createCockpitInterior();
    bodyGroup.add(cockpitInterior.group);
    if (glbBindLiveMirror && cockpitInterior.mirrorTexture) {
      glbBindLiveMirror(cockpitInterior.mirrorTexture);
    }
    return cockpitInterior;
  }

  function preloadCockpit() {
    const interior = ensureCockpitInterior();
    return interior ? interior.readyPromise : Promise.resolve(true);
  }

  function setCockpitView(active) {
    cockpitViewActive = Boolean(active);
    const interior = cockpitViewActive ? ensureCockpitInterior() : cockpitInterior;
    if (interior) {
      // Unified exterior+interior car: immediately sync 1P vs 3P/Photo visibility (prevents 1P shell showing in Photo Mode!)
      interior.setCockpitActive?.(cockpitViewActive);
    }
    for (const wm of glbWindshieldMeshes) {
      // Hide opaque Pixar eyes windshield ONLY while inside 1st-person Cockpit so driver has crystal-clear forward vision!
      wm.visible = !cockpitViewActive;
    }
  }

  function updateCockpit(telemetry) {
    if (cockpitInterior) {
      cockpitInterior.update({ ...telemetry, isCockpit: cockpitViewActive });
    }
  }

  function applyLightState(snap, colorHex = lastHeadlightColor, envRig = null) {
    if (!snap) return;
    lastLightSnap = snap;
    const hlLevel = snap.headlightLevel ?? 0;
    const active = hlLevel > 0;
    headlightGroup.visible = active;
    if (active) {
      const coneOpacity = hlLevel >= 2 ? 0.54 : Math.max(0.32, lastHeadlightOpacity || 0.36);
      beamMat.uniforms.uOpacity.value = coneOpacity;
      beamMat.uniforms.uColor.value.set(hlLevel >= 2 ? '#ffffff' : colorHex);
      const scaleZ = hlLevel >= 2 ? 1.38 : 1.0;
      const scaleXY = hlLevel >= 2 ? 1.15 : 1.0;
      for (const b of headlightBeams) {
        b.scale.set(scaleXY, scaleXY, scaleZ);
      }
    }

    // Drive real Three.js environment-interacting SpotLights & PointLights (intensity = 0 when off -> zero shader stutter!)
    if (envRig) {
      const hl = envRig.headlights;
      const hlOn = Boolean(hl && hl.active);
      for (const { spot, target, hx } of envSpotLights) {
        spot.intensity = hlOn ? hl.intensity : 0;
        if (hlOn) {
          spot.color.set(hl.color);
          spot.distance = hl.distance;
          spot.angle = hl.angle;
          spot.penumbra = hl.penumbra;
          target.position.set(hx * 1.45, hl.targetY, hl.targetZ);
        }
      }
      if (envRearLight) {
        const rr = envRig.rear;
        const rrOn = Boolean(rr && rr.active);
        envRearLight.intensity = rrOn ? rr.intensity : 0;
        if (rrOn) {
          envRearLight.color.set(rr.color);
          envRearLight.distance = rr.distance;
        }
      }
      if (envFrontBlinkerLight && envRearBlinkerLight) {
        const bl = envRig.blinker;
        const blOn = Boolean(bl && bl.active);
        envFrontBlinkerLight.intensity = blOn ? bl.intensity : 0;
        envRearBlinkerLight.intensity = blOn ? bl.intensity : 0;
        if (blOn) {
          envFrontBlinkerLight.color.set(bl.color);
          envFrontBlinkerLight.distance = bl.distance;
          envFrontBlinkerLight.position.x = bl.offsetX;
          envRearBlinkerLight.color.set(bl.color);
          envRearBlinkerLight.distance = bl.distance;
          envRearBlinkerLight.position.x = bl.offsetX;
        }
      }
    }

    // Drive zero-shader-cost additive ground light pools across ALL tiers:
    // full intensity (1.0x) on mobile / Low / Potato, and calibrated hybrid fill (0.48x) alongside
    // real SpotLight/PointLight on Desktop Medium/High/Ultra so headlights, brake, white reverse,
    // and amber turn-signal pools always visibly illuminate the asphalt & curbs!
    if (groundHeadlightPool && groundRearPool && groundBlinkerPool) {
      const hasRealLights =
        !isMobile &&
        envSpotLights.length > 0 &&
        Boolean(envRig && (envRig.headlights?.active || envRig.rear?.active || envRig.blinker?.active));
      const poolScale = hasRealLights ? 0.48 : 1.0;

      // 1. Headlight beam wash projected onto asphalt ahead
      groundHeadlightPool.visible = active;
      if (active) {
        const isHigh = hlLevel >= 2;
        groundHeadlightPool.material.color.set(isHigh ? '#ffffff' : colorHex);
        groundHeadlightPool.material.opacity = (isHigh ? 0.62 : 0.40) * poolScale;
        groundHeadlightPool.scale.set(isHigh ? 1.24 : 1.0, isHigh ? 1.48 : 1.0, 1);
        groundHeadlightPool.position.z = isHigh ? 13.8 : 10.6;
      }

      // 2. Rear red brake / pure-white reverse glow projected behind bumper
      const brakeLvlPool = snap.brakeLevel ?? 0;
      if (snap.reversing) {
        groundRearPool.visible = true;
        groundRearPool.material.color.set('#f8fafc');
        groundRearPool.material.opacity = 0.58 * poolScale;
        groundRearPool.scale.set(1.12, 1.20, 1);
      } else if (brakeLvlPool >= 2) {
        groundRearPool.visible = true;
        groundRearPool.material.color.set('#ff142c');
        groundRearPool.material.opacity = 0.60 * poolScale;
        groundRearPool.scale.set(1.18, 1.26, 1);
      } else if (brakeLvlPool === 1) {
        groundRearPool.visible = true;
        groundRearPool.material.color.set('#ff1c34');
        groundRearPool.material.opacity = 0.44 * poolScale;
        groundRearPool.scale.set(1.06, 1.12, 1);
      } else if (active) {
        groundRearPool.visible = true;
        groundRearPool.material.color.set('#ff142c');
        groundRearPool.material.opacity = 0.22 * poolScale;
        groundRearPool.scale.set(0.92, 0.90, 1);
      } else {
        groundRearPool.visible = false;
      }

      // 3. Pulsing amber turn-signal / 4-way hazard ground reflection
      const leftOn = Boolean(snap.leftBlink);
      const rightOn = Boolean(snap.rightBlink);
      if (leftOn || rightOn) {
        groundBlinkerPool.visible = true;
        groundBlinkerPool.material.opacity = (leftOn && rightOn ? 0.46 : 0.40) * poolScale;
        groundBlinkerPool.position.x = leftOn && rightOn ? 0 : leftOn ? 1.45 : -1.45;
        groundBlinkerPool.scale.set(leftOn && rightOn ? 1.85 : 1.0, 1.0, 1);
      } else {
        groundBlinkerPool.visible = false;
      }
    }

    if (!glbLightZones) return;

    // 1. Front Oval Projector Headlights (LED White: Off / Low / High Beam)
    const hlColorObj = hlLevel >= 2 ? C_HL_HIGH : colorHex === '#fef3c7' ? C_HL_WARM : C_HL_COOL;
    const hlIntensity = hlLevel >= 2 ? 5.6 : hlLevel === 1 ? 3.2 : 0.35;
    for (const fm of glbLightZones.headlights) {
      fm.emissive.copy(hlColorObj);
      fm.emissiveIntensity = hlIntensity;
    }

    // 2. Front Bumper LED DRL & Left/Right Amber Turn Signals
    for (const m of glbLightZones.frontLeftTurn) {
      if (snap.leftBlink) {
        m.emissive.copy(C_AMBER_ON);
        m.emissiveIntensity = 5.8;
      } else if (snap.leftSignalActive) {
        m.emissive.copy(C_AMBER_OFF_F);
        m.emissiveIntensity = 0.12;
      } else {
        m.emissive.copy(C_DRL_WHITE);
        m.emissiveIntensity = 1.35;
      }
    }
    for (const m of glbLightZones.frontRightTurn) {
      if (snap.rightBlink) {
        m.emissive.copy(C_AMBER_ON);
        m.emissiveIntensity = 5.8;
      } else if (snap.rightSignalActive) {
        m.emissive.copy(C_AMBER_OFF_F);
        m.emissiveIntensity = 0.12;
      } else {
        m.emissive.copy(C_DRL_WHITE);
        m.emissiveIntensity = 1.35;
      }
    }

    // 3. Rear Brake / Tail Lights + Full-Width Center Light Bar
    const brakeLvl = snap.brakeLevel ?? 0;
    const brakeColorObj = brakeLvl >= 2 ? C_BRAKE_HARD : brakeLvl === 1 ? C_BRAKE_MID : C_BRAKE_TAIL;
    const brakeIntensity = brakeLvl >= 2 ? 6.2 : brakeLvl === 1 ? 4.6 : active ? 1.45 : 0.85;
    for (const m of glbLightZones.rearBrake) {
      m.emissive.copy(brakeColorObj);
      m.emissiveIntensity = brakeIntensity;
    }
    for (const m of glbLightZones.rearCenterBrake) {
      m.emissive.copy(brakeColorObj);
      m.emissiveIntensity = brakeLvl > 0 ? 5.4 : active ? 1.2 : 0.75;
    }

    // 4. Rear Outer Amber Turn Signals (Left & Right)
    for (const m of glbLightZones.rearLeftTurn) {
      if (snap.leftBlink) {
        m.emissive.copy(C_AMBER_ON);
        m.emissiveIntensity = 6.0;
      } else if (snap.leftSignalActive) {
        m.emissive.copy(C_AMBER_OFF_R);
        m.emissiveIntensity = 0.1;
      } else {
        m.emissive.copy(brakeColorObj);
        m.emissiveIntensity = brakeLvl > 0 ? 4.4 : active ? 1.2 : 0.75;
      }
    }
    for (const m of glbLightZones.rearRightTurn) {
      if (snap.rightBlink) {
        m.emissive.copy(C_AMBER_ON);
        m.emissiveIntensity = 6.0;
      } else if (snap.rightSignalActive) {
        m.emissive.copy(C_AMBER_OFF_R);
        m.emissiveIntensity = 0.1;
      } else {
        m.emissive.copy(brakeColorObj);
        m.emissiveIntensity = brakeLvl > 0 ? 4.4 : active ? 1.2 : 0.75;
      }
    }

    // 5. Rear Pure White Reverse Lenses (illuminated ONLY when reversing!)
    for (const m of glbLightZones.rearReverse) {
      if (snap.reversing) {
        m.emissive.copy(C_REV_WHITE);
        m.emissiveIntensity = 5.8;
      } else {
        m.emissive.copy(C_REV_OFF);
        m.emissiveIntensity = 0.0;
      }
    }
  }

  function setHeadlights(opacity = 0, colorHex = '#e0f2fe') {
    lastHeadlightOpacity = opacity;
    lastHeadlightColor = colorHex;
    const active = opacity > 0.01;
    if (lastLightSnap) {
      applyLightState(lastLightSnap, colorHex);
      return;
    }
    headlightGroup.visible = active;
    if (active) {
      beamMat.uniforms.uOpacity.value = opacity;
      beamMat.uniforms.uColor.value.set(colorHex);
    }
    for (const fm of glbFrontLightMaterials) {
      fm.emissive.set(colorHex);
      fm.emissiveIntensity = active ? 3.2 : 0.35;
    }
  }

  // Lightweight dual blue Nitro exhaust cones for AI friend rivals (when they hit Boost Pads!)
  const rivalNitroGroup = new THREE.Group();
  rivalNitroGroup.visible = false;
  if (isRival) {
    // Base inside exhaust tip (y=0), tapered flame tip trailing backward (-Z after -PI/2 X rotation!)
    const rivalJetGeo = new THREE.ConeGeometry(0.105, 1.35, 10, 1, true);
    rivalJetGeo.translate(0, 0.675, 0);
    rivalJetGeo.rotateX(-Math.PI / 2);
    const rivalJetMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (const ex of [-0.46, 0.46]) {
      const cone = new THREE.Mesh(rivalJetGeo, rivalJetMat);
      cone.position.set(ex, 0.34, -2.06);
      rivalNitroGroup.add(cone);
    }
    bodyGroup.add(rivalNitroGroup);
  }

  // Asynchronously upgrade to the real CC-BY 4.0 Draco GT 911 Carrera 4S 3D mesh
  // with Pixar windshield eyes, dynamic Forza clearcoat, LUMAIRAM plate/crest
  // & 4 independently rigged spinning/steering wheels!
  if (isRival) {
    // Rivals already have a grounded contact shadow plane; skip expensive shadow-map passes on 11 AI cars
    proceduralBodyGroup.traverse((obj) => {
      if (obj.isMesh) obj.castShadow = false;
    });
    proceduralWheelsGroup.traverse((obj) => {
      if (obj.isMesh) obj.castShadow = false;
    });
  }

  let glbRivalCabin = null;
  let glbRivalShadowProxy = null;
  let heroReadyResolve = null;
  const heroReadyPromise = new Promise((resolve) => {
    heroReadyResolve = resolve;
  });

  // Hero-quality parity: load the real Luma701 GT-RS GLB on ALL 11 rivals on Desktop AND Mobile
  // (shared GPU geometry buffers + 12-triangle shadow hull; falls back to ultra-light procedural only on Mobile "Tá Liso").
  const shouldLoadHighPolyGlb =
    typeof window !== 'undefined' &&
    (!isRival || shouldUseHighPolyRivalGlb({ isMobile, graphicsTier }));
  if (!shouldLoadHighPolyGlb && heroReadyResolve) {
    heroReadyResolve(true);
    heroReadyResolve = null;
  }
  if (shouldLoadHighPolyGlb) {
    instantiateGt911Model({
      paintMat,
      windshieldMat,
      crestTexture: crestTex,
      accentColor,
    })
      .then(({ group, lightZones = null, windshieldMeshes = [], spoilerBladePivot = null, tailMaterials, frontLightMaterials = [], wheelSpins: gSpins, frontPivots: gPivots, bindLiveMirrorTexture = null, setAccent }) => {
        if (!isRival && bindLiveMirrorTexture) {
          glbBindLiveMirror = bindLiveMirrorTexture;
          if (cockpitInterior?.mirrorTexture) {
            bindLiveMirrorTexture(cockpitInterior.mirrorTexture);
          }
        }
        if (isRival || isMobile) {
          // On mobile hero car, replace 44-mesh (369,605-vertex) shadow-map pass with a single 12-triangle shadow hull!
          group.traverse((obj) => {
            if (obj.isMesh) obj.castShadow = false;
          });
          if (!isRival && isMobile) {
            const shadowProxy = new THREE.Mesh(
              new THREE.BoxGeometry(1.86, 0.96, 4.18),
              new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
            );
            shadowProxy.position.set(0, 0.68, 0);
            shadowProxy.castShadow = true;
            shadowProxy.receiveShadow = false;
            glbContainer.add(shadowProxy);
          } else if (isRival) {
            // Rival Parity (Desktop & Mobile): lightweight 12-triangle shadow hull casts real sunlight shadows for all 11 friends!
            const rivalShadowProxy = new THREE.Mesh(
              new THREE.BoxGeometry(1.84, 0.94, 4.14),
              new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
            );
            rivalShadowProxy.position.set(0, 0.68, 0);
            rivalShadowProxy.castShadow = true;
            rivalShadowProxy.receiveShadow = false;
            glbRivalShadowProxy = rivalShadowProxy;
            glbContainer.add(rivalShadowProxy);

            // P5 Rival Parity: solid dark cabin tub + curved GT bucket seats + helmeted friend driver (zero hollow glass!)
            const rivalCabin = new THREE.Group();
            rivalCabin.name = 'rival-gt-cabin-parity';
            const rTubMat = new THREE.MeshStandardMaterial({ color: '#11151d', roughness: 0.82, metalness: 0.1 });
            const rHelmetMat = new THREE.MeshStandardMaterial({ color: '#181e29', roughness: 0.24, metalness: 0.55 });
            const rAccentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.42, metalness: 0.25 });

            const rFloor = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.05, 1.24), rTubMat);
            rFloor.position.set(0, 0.36, 0.04);
            const rDash = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.24, 0.34), rTubMat);
            rDash.position.set(0, 0.72, 0.54);
            const rBulk = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.40, 0.06), rTubMat);
            rBulk.position.set(0, 0.56, -0.56);
            rivalCabin.add(rFloor, rDash, rBulk);

            for (const sx of [0.34, -0.34]) {
              const rSeat = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.32, 6, 10), rTubMat);
              rSeat.scale.set(1.15, 1.0, 0.36);
              rSeat.position.set(sx, 0.66, -0.38);
              rSeat.rotation.x = -0.22;
              const rStripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.28, 4, 8), rAccentMat);
              rStripe.scale.set(1.0, 1.0, 0.3);
              rStripe.position.set(sx, 0.66, -0.33);
              rStripe.rotation.x = -0.22;
              rivalCabin.add(rSeat, rStripe);
            }

            // Helmeted rival driver + torso on LHD seat (+0.34)
            const rTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.22, 6, 8), rTubMat);
            rTorso.position.set(0.34, 0.68, -0.18);
            const rHelmet = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), rHelmetMat);
            rHelmet.scale.set(0.92, 1.0, 1.08);
            rHelmet.position.set(0.34, 0.95, -0.17);
            const rStripeH = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.014, 0.18), rAccentMat);
            rStripeH.position.set(0.34, 1.07, -0.17);
            rivalCabin.add(rTorso, rHelmet, rStripeH);
            glbRivalCabin = rivalCabin;
            glbContainer.add(rivalCabin);
          }
        }
        glbContainer.add(group);
        glbLightZones = lightZones;
        if (pendingWheelFinish) {
          setWheelFinish(pendingWheelFinish);
        }
        glbWindshieldMeshes = windshieldMeshes;
        glbSpoilerBladePivot = spoilerBladePivot;
        setCockpitView(cockpitViewActive);
        glbTailMaterials = tailMaterials;
        glbFrontLightMaterials = frontLightMaterials;
        glbWheelSpins = gSpins;
        glbFrontPivots = gPivots;
        glbSetAccent = setAccent;
        proceduralBodyGroup.visible = false;
        proceduralWheelsGroup.visible = false;
        disposeGroupGeometries(proceduralBodyGroup);
        disposeGroupGeometries(proceduralWheelsGroup);
        if (lastLightSnap) {
          applyLightState(lastLightSnap, lastHeadlightColor);
        } else {
          setHeadlights(lastHeadlightOpacity, lastHeadlightColor);
        }

        // Align the 4 incandescent ceramic brake disc glow rings 1:1 inside the real GLB wheel hubs!
        root.updateMatrixWorld(true);
        if (gSpins.length >= 4) {
          const hubPos = new THREE.Vector3();
          for (let i = 0; i < Math.min(4, gSpins.length, brakeGlowMeshes.length); i++) {
            gSpins[i].getWorldPosition(hubPos);
            bodyGroup.worldToLocal(hubPos);
            const sideSign = hubPos.x < 0 ? -1 : 1;
            // Tuck slightly inside the rim spokes so the molten orange rotor glows FROM INSIDE the wheel!
            brakeGlowMeshes[i].position.set(hubPos.x - sideSign * 0.03, hubPos.y, hubPos.z);
          }
        }
        if (heroReadyResolve) {
          heroReadyResolve(true);
          heroReadyResolve = null;
        }
      })
      .catch(() => {
        // Keep procedural GT coupe seamlessly if offline without Draco decoder
        if (heroReadyResolve) {
          heroReadyResolve(true);
          heroReadyResolve = null;
        }
      });
  }

  let rivalEyeAccum = Math.random() * 0.1;

  function syncFromState(carState, active = true, focusX = null, focusZ = null) {
    if (!active) {
      root.visible = false;
      return;
    }

    let mobileRivalDistSq = 0;
    let animateRivalWheels = true;
    if (isRival && focusX !== null && focusZ !== null) {
      const dxR = carState.x - focusX;
      const dzR = carState.z - focusZ;
      mobileRivalDistSq = dxR * dxR + dzR * dzR;
      const lod = computeRivalDetailLod(mobileRivalDistSq, isMobile);
      if (!lod.visible) {
        root.visible = false;
        return;
      }
      animateRivalWheels = lod.animateWheels;
      if (glbRivalCabin) glbRivalCabin.visible = lod.showCabin;
      if (glbRivalShadowProxy) glbRivalShadowProxy.castShadow = lod.castShadow;
      if (isMobile) {
        proceduralWheelsGroup.visible = mobileRivalDistSq <= 75 * 75;
        if (badgeSprite) {
          badgeSprite.visible = mobileRivalDistSq <= 95 * 95;
        }
      }
    }

    // Slight +0.055m tire-contact cushion prevents rear tires clipping into sloped uphill/downhill asphalt
    root.position.set(carState.x, carState.y + 0.055, carState.z);

    // Respawn invulnerability blink after bot realigns onto track
    if (carState.respawnBlink > 0) {
      root.visible = Math.floor(carState.respawnBlink * 14) % 2 === 0;
    } else {
      root.visible = true;
    }

    if (carState.wrecked) {
      root.rotation.y = carState.heading + (carState.wreckSpinY || 0);
      bodyGroup.position.y = 0;
      bodyGroup.rotation.x = carState.wreckSpinX || 0;
      bodyGroup.rotation.z = carState.wreckSpinZ || 0;
    } else {
      root.rotation.y = carState.heading + (carState.driftAngle || 0);
      bodyGroup.position.y = carState.suspensionOffset || 0;
      bodyGroup.rotation.z = carState.chassisRoll;
      bodyGroup.rotation.x = carState.chassisPitch;
    }

    if (animateRivalWheels) {
      const visualSteer = (carState.steerAngle || 0) * 1.15;
      for (const p of frontPivots) {
        p.rotation.y = visualSteer;
      }
      for (const p of glbFrontPivots) {
        p.rotation.y = visualSteer;
      }
      for (const w of wheelSpins) {
        w.rotation.x = carState.wheelSpin;
      }
      for (const w of glbWheelSpins) {
        w.rotation.x = carState.wheelSpin;
      }
    }

    // Active Aero Luma701 GT-RS Spoiler: Airbrake on braking, DRS on Nitro/Slipstream, Downforce in fast corners!
    if (glbSpoilerBladePivot) {
      const aero = computeActiveAeroState(carState);
      spoilerPitchNow += (aero.wingPitchRad - spoilerPitchNow) * 0.18;
      glbSpoilerBladePivot.rotation.x = spoilerPitchNow;
    }

    const isReversing = Boolean(carState.reversing);
    const tailIntensity = carState.braking ? 3.6 : carState.boostActive ? 2.2 : 1.15;
    tailMat.emissiveIntensity = tailIntensity;
    // When full interactive lightZones are driven by applyLightState (hero car), skip overwriting them here;
    // for AI rivals without a manual light controller, drive ALL 8 LED zones (DRLs, headlights, full-width lightbar, brake & reverse)!
    if (!lastLightSnap) {
      const rivalTailIntensity = carState.braking ? 5.2 : carState.boostActive ? 2.4 : 1.35;
      for (const tm of glbTailMaterials) {
        tm.emissive.copy(C_BRAKE_TAIL);
        tm.emissiveIntensity = rivalTailIntensity;
      }
      if (glbLightZones) {
        for (const m of glbLightZones.rearCenterBrake || []) {
          m.emissive.set('#ff1128');
          m.emissiveIntensity = carState.braking ? 4.8 : 1.25;
        }
        for (const m of glbLightZones.rearLeftTurn || []) {
          m.emissive.set('#ff1128');
          m.emissiveIntensity = carState.braking ? 4.4 : 1.15;
        }
        for (const m of glbLightZones.rearRightTurn || []) {
          m.emissive.copy(C_BRAKE_TAIL);
          m.emissiveIntensity = carState.braking ? 4.4 : 1.15;
        }
        for (const m of glbLightZones.frontLeftTurn || []) {
          m.emissive.copy(C_DRL_WHITE);
          m.emissiveIntensity = 1.45;
        }
        for (const m of glbLightZones.frontRightTurn || []) {
          m.emissive.copy(C_DRL_WHITE);
          m.emissiveIntensity = 1.45;
        }
        const rivalHlColor = lastHeadlightColor === '#fef3c7' ? C_HL_WARM : C_HL_COOL;
        for (const m of glbLightZones.headlights || []) {
          m.emissive.copy(rivalHlColor);
          m.emissiveIntensity = lastHeadlightOpacity > 0.01 ? 3.4 : 0.65;
        }
        for (const rm of glbLightZones.rearReverse || []) {
          rm.emissive.copy(isReversing ? C_REV_WHITE : C_REV_OFF);
          rm.emissiveIntensity = isReversing ? 5.2 : 0.0;
        }
      }
    }

    // Incandescent orange brake discs (glow inside all 4 wheels proportional to brakeHeat!)
    const heat = carState.brakeHeat || 0;
    const showGlow = heat > 0.05 && !(isRival && isMobile && mobileRivalDistSq > 60 * 60);
    if (showGlow) {
      brakeGlowMat.opacity = Math.min(0.95, heat * 0.95);
      brakeGlowMat.color.setRGB(1.0, 0.24 + heat * 0.36, 0.04 + heat * 0.08);
    }
    for (const bg of brakeGlowMeshes) {
      bg.visible = showGlow;
    }
    if (glbLightZones && glbLightZones.brakeRotors && glbLightZones.brakeRotors.length > 0) {
      const thermal = computeBrakeRotorThermalGlow(showGlow ? heat : 0);
      for (const bm of glbLightZones.brakeRotors) {
        if (thermal.active) {
          bm.emissive.setRGB(thermal.r, thermal.g, thermal.b);
          bm.emissiveIntensity = thermal.intensity;
        } else if (bm.emissiveIntensity !== 0) {
          bm.emissive.setRGB(0, 0, 0);
          bm.emissiveIntensity = 0;
        }
      }
    }

    // Procedural fallback reverse LEDs & center high-mount 3rd brake bar
    for (const rl of reverseLights) {
      rl.visible = isReversing;
    }
    thirdBrakeBar.visible = Boolean(carState.braking);
    if (isRival) {
      rivalNitroGroup.visible = Boolean(carState.boostActive) && !carState.wrecked;
      if (rivalNitroGroup.visible) {
        const pulse = 0.85 + Math.sin((carState.totalTime || 0) * 38) * 0.2;
        rivalNitroGroup.scale.set(1, 1, pulse);
      }
    }

    // Animate interactive Pixar windshield eyes:
    // Hero car updates at full 60Hz; distant rivals use distance/frequency LOD (~10Hz within 70m)
    // to eliminate ~90% of redundant 512x256 Canvas2D GPU texture uploads in 12-car packs!
    const nowMs = typeof performance !== 'undefined' ? performance.now() : lastEyeTickMs + 16;
    const eyeDt = Math.min(0.06, Math.max(0.001, (nowMs - lastEyeTickMs) / 1000));
    lastEyeTickMs = nowMs;

    let shouldUpdateEyes = true;
    if (isRival) {
      let rivalDistSq = 0;
      if (focusX !== null && focusZ !== null) {
        const dx = carState.x - focusX;
        const dz = carState.z - focusZ;
        rivalDistSq = dx * dx + dz * dz;

        // Distance shadow culling: rivals > 62m away are outside the 56m directional shadow frustum
        const shouldCastShadow = rivalDistSq <= 62 * 62;
        if (root.userData._rivalCastShadow !== shouldCastShadow) {
          root.userData._rivalCastShadow = shouldCastShadow;
          root.traverse((obj) => {
            if (obj.isMesh && obj !== aoPlane) {
              if (obj.userData._origCastShadow === undefined) {
                obj.userData._origCastShadow = obj.castShadow;
              }
              if (obj.userData._origCastShadow) {
                obj.castShadow = shouldCastShadow;
              }
            }
          });
        }
      }

      rivalEyeAccum += eyeDt;
      const rivalInterval = isMobile ? 0.16 : 0.1;
      const rivalMaxDistSq = isMobile ? 45 * 45 : 70 * 70;
      if (rivalEyeAccum < rivalInterval || rivalDistSq > rivalMaxDistSq) {
        shouldUpdateEyes = false;
      }
    } else if (isMobile) {
      // Cap hero car Canvas->GPU texImage2D uploads to ~20 Hz on 120 Hz mobile screens (>83% fewer uploads!)
      rivalEyeAccum += eyeDt;
      if (rivalEyeAccum < 0.05) {
        shouldUpdateEyes = false;
      }
    }

    if (shouldUpdateEyes) {
      const stepDt = isRival || isMobile ? Math.min(0.18, rivalEyeAccum) : eyeDt;
      if (isRival || isMobile) rivalEyeAccum = 0;
      const eyeState = eyesController.step(stepDt, carState);
      if (eyeState.needsRedraw) {
        renderPixarEyesCanvas(eyesCanvas, currentBodyHex, eyeState, lidPalette);
        eyesTex.needsUpdate = true;
      }
    }
  }

  function setColors(newPrimary, newAccent) {
    paintMat.color.set(newPrimary);
    caliperMat.color.set(newAccent);
    if (glbSetAccent) glbSetAccent(newAccent);
    currentBodyHex = newPrimary;
    lidPalette = computeLidPalette(newPrimary);
    eyesController.forceRedraw();
    renderPixarEyesCanvas(eyesCanvas, currentBodyHex, {}, lidPalette);
    eyesTex.needsUpdate = true;
  }

  return {
    root,
    syncFromState,
    setColors,
    setWheelFinish,
    setHeadlights,
    applyLightState,
    setCockpitView,
    updateCockpit,
    preloadCockpit,
    heroReadyPromise,
  };
}

/**
 * Piecewise smooth cubic Hermite interpolation helper for automotive profile curves.
 */
function sampleProfile(z, points) {
  if (z <= points[0][0]) return points[0][1];
  const last = points.length - 1;
  if (z >= points[last][0]) return points[last][1];
  for (let i = 0; i < last; i++) {
    const [z0, v0] = points[i];
    const [z1, v1] = points[i + 1];
    if (z >= z0 && z <= z1) {
      const t = (z - z0) / (z1 - z0);
      // Smoothstep S-curve for organic automotive tangents
      const s = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * s;
    }
  }
  return points[last][1];
}

// Shared GT Coupe surface profile curves (reused by body, windshield & rear glass for zero clipping)
const GT_Y_TOP_PROFILE = [
  [-2.12, 0.56],
  [-2.02, 0.78],
  [-1.85, 0.88],
  [-1.45, 1.04],
  [-0.95, 1.24],
  [-0.36, 1.34], // Low athletic roof apex
  [0.24, 1.3],   // Top of windshield
  [0.86, 0.89],  // Base of windshield / cowl
  [1.46, 0.79],  // Sloping hood
  [1.92, 0.64],  // Nose crest
  [2.14, 0.5],   // Tall crisp front bumper lip
];

const GT_Y_BOT_PROFILE = [
  [-2.12, 0.34],
  [-1.82, 0.25],
  [-1.4, 0.24],
  [1.4, 0.24],
  [1.86, 0.24],
  [2.14, 0.26],
];

const GT_Y_BELT_PROFILE = [
  [-2.12, 0.56],
  [-1.85, 0.85],
  [-1.25, 0.88],
  [0.0, 0.85],
  [0.88, 0.84],
  [1.45, 0.78],
  [2.14, 0.48],
];

const GT_W_LOWER_PROFILE = [
  [-2.12, 0.78],
  [-1.92, 0.96],
  [-1.3, 1.09],  // Wide Turbo rear haunches enclosing tires!
  [-0.76, 1.01],
  [-0.05, 0.95], // Sculpted door waist
  [0.75, 1.0],
  [1.3, 1.06],   // Wide front fenders enclosing tires!
  [1.82, 0.96],
  [2.04, 0.82],
  [2.14, 0.66],
];

const GT_W_UPPER_PROFILE = [
  [-2.1, 0.64],
  [-1.85, 0.76],
  [-1.25, 0.68],
  [-0.45, 0.64], // Sleek teardrop roof
  [0.25, 0.66],
  [0.86, 0.78],
  [1.5, 0.81],
  [2.02, 0.62],
  [2.12, 0.46],
];

/**
 * Evaluates a point on the upper lofted GT body shell for a given longitudinal z
 * and normalized lateral angle s in [-1, 1] (0 = centerline, ±1 = beltline).
 */
function evalUpperShellPoint(z, s, normalLift = 0) {
  const yTop = sampleProfile(z, GT_Y_TOP_PROFILE);
  const yBelt = Math.min(yTop, sampleProfile(z, GT_Y_BELT_PROFILE));
  const wLow = sampleProfile(z, GT_W_LOWER_PROFILE);
  const wUp = sampleProfile(z, GT_W_UPPER_PROFILE);

  const theta = s * (Math.PI * 0.42);
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const absSin = Math.abs(sinT);

  const tUp = Math.pow(cosT, 0.78);
  const y = yBelt + (yTop - yBelt) * tUp + normalLift;
  const wBlend = Math.pow(cosT, 1.35);
  const halfW = wLow * (1 - wBlend) + wUp * wBlend;
  const shapedSin = Math.sign(sinT) * Math.pow(absSin, 0.86);
  const x = halfW * shapedSin;
  return [x, y];
}

/**
 * Sculpted multi-station lofted GT Coupe body shell:
 * - Iconic teardrop fastback flyline
 * - Wide muscular rear haunches tapering smoothly into a narrower greenhouse
 * - Sloping hood with raised front fender crests cradling the oval headlights
 */
function buildLoftedGtBodyGeometry() {
  const zStations = [];
  const numZ = 44;
  for (let i = 0; i <= numZ; i++) {
    const u = i / numZ;
    // Slightly denser sampling near nose & tail for crisp curvature
    const mapped = 0.5 - 0.5 * Math.cos(u * Math.PI);
    zStations.push(-2.1 + mapped * 4.22);
  }

  const yTopProfile = GT_Y_TOP_PROFILE;
  const yBotProfile = GT_Y_BOT_PROFILE;
  const yBeltProfile = GT_Y_BELT_PROFILE;
  const wLowerProfile = GT_W_LOWER_PROFILE;
  const wUpperProfile = GT_W_UPPER_PROFILE;

  const numTheta = 44;
  const positions = [];
  const indices = [];

  for (let i = 0; i < zStations.length; i++) {
    const z = zStations[i];
    const yTop = sampleProfile(z, yTopProfile);
    const yBot = sampleProfile(z, yBotProfile);
    const yBelt = Math.min(yTop, sampleProfile(z, yBeltProfile));
    const wLow = sampleProfile(z, wLowerProfile);
    const wUp = sampleProfile(z, wUpperProfile);

    // Smooth hood valley + raised front fender crests between z = +0.9 and +2.0
    const hoodZone =
      z > 0.86 && z < 2.02
        ? Math.sin(((z - 0.86) / (2.02 - 0.86)) * Math.PI)
        : 0;

    // Rear haunch shoulder swell between z = -1.85 and -0.65
    const haunchZone =
      z > -1.85 && z < -0.65
        ? Math.sin(((z + 1.85) / 1.2) * Math.PI)
        : 0;

    for (let j = 0; j < numTheta; j++) {
      const theta = (j / numTheta) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const absSin = Math.abs(sinT);

      // Map cosT (+1 = top, 0 = beltline, -1 = bottom)
      let y;
      let halfW;
      if (cosT >= 0) {
        // Upper half: blend from beltline to roof/hood top
        const tUp = Math.pow(cosT, 0.78);
        y = yBelt + (yTop - yBelt) * tUp;
        // Smooth greenhouse tumblehome curve
        const wBlend = Math.pow(cosT, 1.35);
        halfW = wLow * (1 - wBlend) + wUp * wBlend;

        // Raised front headlight fenders + dipped hood center
        if (hoodZone > 0) {
          const fenderCrest = Math.exp(-Math.pow((absSin - 0.74) / 0.22, 2));
          const hoodDip = Math.exp(-Math.pow(absSin / 0.38, 2));
          y += hoodZone * (0.072 * fenderCrest - 0.032 * hoodDip) * Math.pow(cosT, 0.35);
        }

        // Muscular rear shoulder haunch flare
        if (haunchZone > 0) {
          const shoulderFlare = Math.exp(-Math.pow((absSin - 0.82) / 0.2, 2));
          y += haunchZone * 0.032 * shoulderFlare;
          halfW += haunchZone * 0.035 * shoulderFlare;
        }
      } else {
        // Lower half: crisp rounded automotive rocker & bumper undercut
        const tDown = Math.pow(-cosT, 0.62);
        y = yBelt - (yBelt - yBot) * tDown;
        // Slight inward tuck at bottom rocker
        halfW = wLow * (1 - 0.14 * Math.pow(-cosT, 1.8));
      }

      // Super-elliptical side flatness for crisp automotive flanks
      const shapedSin = Math.sign(sinT) * Math.pow(absSin, 0.86);
      const x = halfW * shapedSin;

      positions.push(x, y, z);
    }
  }

  const ringCount = zStations.length;
  // Side quads with verified outward winding: (a, b, c) and (a, c, d)
  for (let i = 0; i < ringCount - 1; i++) {
    for (let j = 0; j < numTheta; j++) {
      const jNext = (j + 1) % numTheta;
      const a = i * numTheta + j;
      const b = (i + 1) * numTheta + j;
      const c = (i + 1) * numTheta + jNext;
      const d = i * numTheta + jNext;
      indices.push(a, b, c, a, c, d);
    }
  }

  // Rear end-cap center vertex (outward normal -Z)
  const rearCenterIdx = positions.length / 3;
  positions.push(0, 0.46, zStations[0] - 0.02);
  for (let j = 0; j < numTheta; j++) {
    const jNext = (j + 1) % numTheta;
    indices.push(j, jNext, rearCenterIdx);
  }

  // Front end-cap center vertex (outward normal +Z)
  const frontCenterIdx = positions.length / 3;
  const lastRingOffset = (ringCount - 1) * numTheta;
  positions.push(0, 0.39, zStations[ringCount - 1] + 0.02);
  for (let j = 0; j < numTheta; j++) {
    const jNext = (j + 1) % numTheta;
    indices.push(lastRingOffset + j, frontCenterIdx, lastRingOffset + jNext);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved wrap-around windshield geometry conforming directly to the lofted body shell
 * with a clean outward lift so there is zero clipping or z-fighting.
 */
function buildCurvedWindshieldGeometry() {
  const segX = 24;
  const segY = 12;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY; // 0 = bottom cowl, 1 = top roof header
    const zCenter = 0.86 - v * 0.6;
    const span = 0.82 - v * 0.08;
    // Taper lift smoothly to 0.005 at top/bottom edges so windshield melts seamlessly into roof!
    const edgeLift = 0.005 + Math.sin(v * Math.PI) * 0.012;

    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX; // 0 = left (-X), 1 = right (+X)
      const s = (u * 2 - 1) * span;
      // Curve back gently at outer A-pillar edges
      const z = zCenter - (s * s) * 0.08;
      const [x, y] = evalUpperShellPoint(z, s, edgeLift);

      positions.push(x, y, z + edgeLift);
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = (iy + 1) * (segX + 1) + ix + 1;
      const d = (iy + 1) * (segX + 1) + ix;
      // Facing +Z / +Y outward
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved fastback rear glass conforming directly to the lofted body shell
 * with a clean outward lift so there is zero clipping with the roof/deck.
 */
function buildCurvedRearGlassGeometry() {
  const segX = 22;
  const segY = 12;
  const positions = [];
  const indices = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY; // 0 = lower rear deck edge, 1 = upper roof edge
    const zCenter = -1.42 + v * 0.66;
    const span = 0.68 - v * 0.04;

    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const s = (u * 2 - 1) * span;
      const z = zCenter + (s * s) * 0.05;
      const [x, y] = evalUpperShellPoint(z, s, 0.022);
      positions.push(x, y, z - 0.014);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = (iy + 1) * (segX + 1) + ix + 1;
      const d = (iy + 1) * (segX + 1) + ix;
      // Facing -Z / +Y outward
      indices.push(a, c, b, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Surface-conforming curved teardrop side window hugging the lofted greenhouse
 * shoulder cleanly with zero protruding fins or z-fighting.
 */
function buildCurvedSideWindowGeometry(side) {
  const segZ = 18;
  const segV = 6;
  const positions = [];
  const indices = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const u = iz / segZ; // 0 = rear quarter tip, 1 = front A-pillar corner
    const z = -1.04 + u * 1.48;
    // Teardrop arc height: tall in center, tapering gracefully to front & rear tips
    const arch = Math.sin(u * Math.PI);
    const sMin = 0.88; // bottom beltline edge
    const sMax = 0.88 - Math.pow(arch, 0.72) * 0.48; // upper roofline curve

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const sMag = sMin + (sMax - sMin) * v;
      const [xRaw, y] = evalUpperShellPoint(z, side * sMag, 0.008);
      const x = xRaw + side * 0.016;
      positions.push(x, y, z);
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iz * (segV + 1) + iv;
      const b = a + 1;
      const c = (iz + 1) * (segV + 1) + iv + 1;
      const d = (iz + 1) * (segV + 1) + iv;
      if (side > 0) {
        indices.push(a, b, c, a, c, d);
      } else {
        indices.push(a, c, b, a, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * High-res Pixar-style expressive eyes painted onto the wrap-around windshield,
 * featuring sculpted body-colored eyelids with a confident central brow dip
 * and glossy emerald-hazel irises with twin catchlights.
 */
function drawWindshieldEyes(canvas, bodyHex) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Dark subtle outer windshield gasket
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  // Inner bright smooth Pixar sclera
  const scleraGrad = ctx.createLinearGradient(0, 50, 0, h);
  scleraGrad.addColorStop(0, '#dbe2ea');
  scleraGrad.addColorStop(0.28, '#f8fafc');
  scleraGrad.addColorStop(0.82, '#ffffff');
  scleraGrad.addColorStop(1, '#d6dde6');
  ctx.fillStyle = scleraGrad;
  ctx.beginPath();
  ctx.roundRect(18, 16, w - 36, h - 32, 26);
  ctx.fill();

  // Subtle ambient shadow under the upper eyelids
  const shadowGrad = ctx.createLinearGradient(0, 120, 0, 210);
  shadowGrad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
  shadowGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.fillRect(18, 120, w - 36, 95);

  // Subtle vertical bridge shade between left and right eyes
  const bridgeGrad = ctx.createRadialGradient(w / 2, h * 0.62, 10, w / 2, h * 0.62, 110);
  bridgeGrad.addColorStop(0, 'rgba(148, 163, 184, 0.34)');
  bridgeGrad.addColorStop(1, 'rgba(148, 163, 184, 0)');
  ctx.fillStyle = bridgeGrad;
  ctx.fillRect(w / 2 - 120, 110, 240, h - 120);

  // Glossy expressive emerald-hazel irises & deep pupils
  const eyeCenters = [w * 0.365, w * 0.635];
  for (const cx of eyeCenters) {
    const cy = h * 0.64;

    // Outer dark iris limbal ring
    ctx.fillStyle = '#0f1c18';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 66, 56, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sophisticated Pixar slate-emerald iris gradient (realistic movie look)
    const irisGrad = ctx.createRadialGradient(cx, cy + 8, 12, cx, cy, 58);
    irisGrad.addColorStop(0, '#5eead4');
    irisGrad.addColorStop(0.42, '#2d6a5c');
    irisGrad.addColorStop(0.78, '#16352e');
    irisGrad.addColorStop(1, '#091512');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 58, 49, 0, 0, Math.PI * 2);
    ctx.fill();

    // Deep black pupil
    ctx.fillStyle = '#05070a';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 33, 29, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp Pixar twin specular catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx - 20, cy - 16, 14, 11, -0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(cx + 16, cy + 12, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sculpted body-colored upper eyelids with confident central V-dip (Pixar GT look)
  const lidColor = new THREE.Color(bodyHex);
  const lidLight = lidColor.clone().offsetHSL(0, 0, 0.14).getStyle();
  const lidMid = lidColor.getStyle();
  const lidDark = lidColor.clone().offsetHSL(0, 0, -0.18).getStyle();

  const lidGrad = ctx.createLinearGradient(0, 0, 0, 195);
  lidGrad.addColorStop(0, lidDark);
  lidGrad.addColorStop(0.55, lidMid);
  lidGrad.addColorStop(0.92, lidLight);
  lidGrad.addColorStop(1, lidDark);

  ctx.fillStyle = lidGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, 176);
  // Right confident arch sweeping down to central brow dip
  ctx.quadraticCurveTo(w * 0.72, 118, w * 0.5, 174);
  // Left confident arch sweeping out to left edge
  ctx.quadraticCurveTo(w * 0.28, 118, 0, 176);
  ctx.closePath();
  ctx.fill();

  // Thin crisp dark eyeliner rim along the eyelid edge
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 176);
  ctx.quadraticCurveTo(w * 0.28, 118, w * 0.5, 174);
  ctx.quadraticCurveTo(w * 0.72, 118, w, 176);
  ctx.stroke();

  // Subtle glossy diagonal glass reflection sheen across windshield
  const sheenGrad = ctx.createLinearGradient(0, 0, w * 0.65, h);
  sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
  sheenGrad.addColorStop(0.42, 'rgba(255, 255, 255, 0.02)');
  sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Original LUMAIRAM golden-black shield crest for the front nose (100% original).
 */
function createLumairamCrestTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Shield silhouette
  ctx.beginPath();
  ctx.moveTo(46, 26);
  ctx.lineTo(210, 26);
  ctx.lineTo(202, 146);
  ctx.quadraticCurveTo(188, 212, 128, 238);
  ctx.quadraticCurveTo(68, 212, 54, 146);
  ctx.closePath();

  const goldGrad = ctx.createLinearGradient(46, 26, 210, 238);
  goldGrad.addColorStop(0, '#fde047');
  goldGrad.addColorStop(0.5, '#d97706');
  goldGrad.addColorStop(1, '#facc15');
  ctx.fillStyle = goldGrad;
  ctx.fill();

  ctx.lineWidth = 10;
  ctx.strokeStyle = '#111827';
  ctx.stroke();

  // Inner dark quadrant styling
  ctx.fillStyle = '#111827';
  ctx.fillRect(68, 44, 58, 72);
  ctx.fillRect(130, 120, 58, 66);

  // Stylized bold geometric "L" emblem for LUMAIRAM
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(102, 62, 22, 114);
  ctx.fillRect(102, 154, 62, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDriverNameSprite(name, accentHex = '#38bdf8') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');

  // Sleek translucent motorsport pill
  ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
  ctx.beginPath();
  ctx.roundRect(8, 10, 240, 52, 26);
  ctx.fill();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(8, 10, 240, 52, 26);
  ctx.stroke();

  // Team color indicator dot
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(36, 36, 10, 0, Math.PI * 2);
  ctx.fill();

  // Crisp bold driver name
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 140, 37);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.35, 0.66, 1);
  return sprite;
}

function createContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 128, 18, 64, 128, 62);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.92)');
  grad.addColorStop(0.65, 'rgba(15, 23, 42, 0.45)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  return new THREE.CanvasTexture(canvas);
}
