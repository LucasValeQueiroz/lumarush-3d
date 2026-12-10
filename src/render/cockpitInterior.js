import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

/**
 * Photorealistic 3D GT Cockpit Interior & Real Rigged 3D Human Driver Arms for Luma701:
 * - Loads real sculpted 3D leather/carbon GT interior meshes (`assets/models/gt-interior-draco.glb`,
 *   MIT/CC0 from Three.js) with exterior body/wheels/trademarks hidden so the Luma701 outer shell
 *   stays 100% spotless and authentic.
 * - Drives the real 3D `steering_wheel` mesh (carbon + stitched leather + metal paddles +
 *   live RPM `steering_red_lights` LED bar!) synced to front-wheel steering.
 * - Loads real rigged 3D human arms & sculpted gloved hands (`assets/models/driver-hands.glb`,
 *   CC-BY J-Toastie, weapon mesh hidden) posed onto the steering wheel with live steering motion.
 * - Mounts a crisp backlit 3-dial digital/analog LUMA701 gauge cluster right behind the wheel
 *   plus a warm cabin dome fill light so leather grain, carbon weave & gloved hands pop in Rain/Sunset.
 */

const INTERIOR_MODEL_URL = './assets/models/gt-interior-draco.glb';
const HANDS_MODEL_URL = './assets/models/driver-hands.glb';
const DRACO_DECODER_PATH = 'https://unpkg.com/three@0.170.0/examples/jsm/libs/draco/gltf/';

const EXTERIOR_HIDE_RE =
  /^(body|lights|lights_red|leds|grills|yellow_trim|glass|wheel|rim_|tire|brake|nuts|centre|brakes)/i;

function createSharedGltfLoader() {
  const loader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
  loader.setDRACOLoader(dracoLoader);
  return loader;
}

export function createCockpitInterior() {
  const group = new THREE.Group();
  group.name = 'luma701-real-gt-cockpit';
  // Exclusively visible in 1st-Person Cockpit view (zero clipping on exterior Luma701 body!)
  group.visible = false;

  // Subtle warm cabin dome light so the real leather, carbon fiber & gloved hands look rich in Rain/Sunset!
  const cabinLight = new THREE.PointLight('#e2e8f0', 0, 4.2, 1.4);
  cabinLight.position.set(0.22, 1.06, 0.25);
  group.add(cabinLight);

  let realSteeringWheel = null;
  let realSteeringBaseRotZ = 0;
  let realSteeringBaseRotY = 0;
  let realShiftLightMat = null;
  let realWipersMesh = null;
  let realWipersBaseRot = 0;

  let handsPivot = null;
  let handsBaseRotZ = 0;
  let leftUpperArm = null;
  let rightUpperArm = null;
  let leftLowerArm = null;
  let rightLowerArm = null;

  // Live Backlit 3-Dial Digital/Analog Instrument Cluster mounted inside the real GT binnacle!
  const gaugeCanvas = document.createElement('canvas');
  gaugeCanvas.width = 512;
  gaugeCanvas.height = 192;
  const gaugeTex = new THREE.CanvasTexture(gaugeCanvas);
  gaugeTex.colorSpace = THREE.SRGBColorSpace;
  const gaugeMat = new THREE.MeshStandardMaterial({
    map: gaugeTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: gaugeTex,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.08,
  });
  const gaugeScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.118), gaugeMat);
  gaugeScreen.position.set(0.35, 0.835, 0.56);
  gaugeScreen.rotation.y = Math.PI;
  gaugeScreen.rotation.x = 0.08;
  group.add(gaugeScreen);

  // Load real sculpted 3D GT Leather/Carbon Cockpit Interior GLB
  if (typeof window !== 'undefined') {
    const loader = createSharedGltfLoader();

    loader.load(
      INTERIOR_MODEL_URL,
      (gltf) => {
        const interiorRoot = gltf.scene;
        // Ferrari GLB faces -Z -> rotate 180° around Y so nose faces +Z (matching Luma701!)
        interiorRoot.rotation.y = Math.PI;
        // Scale gently to match Luma701 4.42m cabin envelope cleanly
        interiorRoot.scale.setScalar(0.96);
        interiorRoot.position.set(0, -0.02, 0.04);
        interiorRoot.updateMatrixWorld(true);

        interiorRoot.traverse((obj) => {
          const name = obj.name || '';

          // Capture the real 3D steering wheel node (contains carbon, leather, paddles & shift LEDs!)
          if (/^steering_wheel$/i.test(name)) {
            realSteeringWheel = obj;
            realSteeringBaseRotZ = obj.rotation.z;
            realSteeringBaseRotY = obj.rotation.y;
          }
          if (/^wipers$/i.test(name)) {
            realWipersMesh = obj;
            realWipersBaseRot = obj.rotation.z;
          }

          if (!obj.isMesh) return;
          const matName = (obj.material && obj.material.name ? obj.material.name : '').toLowerCase();

          // Hide exterior body shell, wheels, glass & exterior logos — keep 100% REAL sculpted interior!
          if (EXTERIOR_HIDE_RE.test(name) || matName.includes('body_color') || matName.includes('glass_gray')) {
            obj.visible = false;
            return;
          }

          obj.castShadow = false;
          obj.receiveShadow = true;

          // Customize steering wheel center cap to LUMAIRAM dark-gold & wire real shift-light LEDs!
          if (/steering_centre/i.test(name) && obj.material) {
            obj.material = new THREE.MeshStandardMaterial({
              color: '#1e293b',
              roughness: 0.35,
              metalness: 0.72,
            });
          } else if (/steering_red_lights/i.test(name) && obj.material) {
            realShiftLightMat = new THREE.MeshStandardMaterial({
              color: '#3f0a0a',
              emissive: new THREE.Color('#ef4444'),
              emissiveIntensity: 0.2,
              roughness: 0.25,
            });
            obj.material = realShiftLightMat;
          } else if (matName.includes('carbon_fiber') && obj.material && typeof obj.material.clone === 'function') {
            // Sleek dark automotive carbon-fiber weave finish (replaces bright untextured white!)
            const m = obj.material.clone();
            m.color.set('#1a1f29');
            m.roughness = 0.34;
            m.metalness = 0.45;
            obj.material = m;
          } else if (matName.includes('interior_light') && obj.material && typeof obj.material.clone === 'function') {
            const m = obj.material.clone();
            m.color.set('#2b3240');
            m.roughness = 0.72;
            obj.material = m;
          } else if (matName.includes('metal_gray') && obj.material && typeof obj.material.clone === 'function') {
            const m = obj.material.clone();
            m.color.set('#475569');
            m.roughness = 0.32;
            m.metalness = 0.82;
            obj.material = m;
          } else if (matName.includes('leather_red') && obj.material && typeof obj.material.clone === 'function') {
            const m = obj.material.clone();
            m.roughness = 0.62;
            obj.material = m;
          } else if (matName.includes('leather') && obj.material && typeof obj.material.clone === 'function') {
            const m = obj.material.clone();
            m.color.set('#1b2029');
            m.roughness = 0.66;
            obj.material = m;
          } else if (matName.includes('interior_dark') && obj.material && typeof obj.material.clone === 'function') {
            const m = obj.material.clone();
            m.color.set('#202632');
            m.roughness = 0.72;
            obj.material = m;
          }
        });

        group.add(interiorRoot);

        // Align our backlit 3-dial LUMA701 gauge screen & driver hands directly to the real steering_wheel!
        if (realSteeringWheel) {
          group.updateMatrixWorld(true);
          const swPos = new THREE.Vector3();
          realSteeringWheel.getWorldPosition(swPos);
          group.worldToLocal(swPos);
          // Place gauge screen neatly behind the real steering wheel inside the leather binnacle
          gaugeScreen.position.set(swPos.x, swPos.y + 0.055, swPos.z + 0.21);
          cabinLight.position.set(swPos.x - 0.1, swPos.y + 0.28, swPos.z - 0.12);
          if (group.userData.handsTiltFrame) {
            group.userData.handsTiltFrame.position.set(swPos.x, swPos.y - 0.01, swPos.z);
          }
        }
      },
      undefined,
      () => {
        // Keep graceful fallback if model fails to load
      },
    );

    // Load REAL Sculpted & Rigged 3D Human Driver Arms + Gloved Hands (`driver-hands.glb`)!
    // Collapse the asymmetric rifle-trigger arm and mirror the clean sculpted gloved arm via SkeletonUtils
    // so BOTH real 3D gloved human hands grip 9-o'clock & 3-o'clock symmetrically on the GT wheel!
    loader.load(
      HANDS_MODEL_URL,
      (gltf) => {
        function prepareSingleDriverArm(sourceScene) {
          sourceScene.traverse((obj) => {
            const name = obj.name || '';
            if (/akm|magazine|trigger|bolt|bullet|gun/i.test(name)) {
              obj.visible = false;
              return;
            }
            if (obj.isBone) {
              // Three.js GLTFLoader strips dots from bone names (e.g. 'UpperArm.R.001' -> 'UpperArmR001')!
              if (/UpperArm\.?L/i.test(name)) {
                obj.rotation.x += 0.24;
                obj.rotation.z -= 0.16;
              }
              // Collapse the asymmetric right arm completely on BOTH clones so we get EXACTLY 2 symmetric hands!
              if (/UpperArm\.?R|LowerArm\.?R|Hand\.?R/i.test(name)) {
                obj.scale.setScalar(0.0001);
              }
              if (/IndexBeginning|DoubleFingersBeginning/i.test(name)) {
                obj.rotation.x += 0.68;
              }
              if (/Index\.?|DoubleFingers\.?/i.test(name) && !/Beginning/i.test(name)) {
                obj.rotation.x += 0.55;
              }
            }
            if (obj.isMesh) {
              obj.frustumCulled = false;
              obj.castShadow = false;
              obj.receiveShadow = true;
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if (!m) continue;
                const mn = (m.name || '').toLowerCase();
                if (mn.includes('shirt')) {
                  m.color.set('#1e3a8a');
                  m.roughness = 0.82;
                } else if (mn.includes('glove')) {
                  m.color.set('#181c24');
                  m.roughness = 0.62;
                }
              }
            }
          });
          sourceScene.scale.setScalar(0.031);
          sourceScene.rotation.set(0.04, -Math.PI / 2, 0);
          sourceScene.position.set(0.05, 0.03, -0.075);
          return sourceScene;
        }

        const leftRig = prepareSingleDriverArm(gltf.scene);
        const rightRig = prepareSingleDriverArm(SkeletonUtils.clone(gltf.scene));

        // Mount Left Arm (+X = 9 o'clock) & Mirrored Right Arm (-X = 3 o'clock) symmetrically!
        const leftArmMount = new THREE.Group();
        leftArmMount.position.set(0.145, -0.015, 0.0);
        leftArmMount.add(leftRig);

        const rightArmMount = new THREE.Group();
        rightArmMount.position.set(-0.145, -0.015, 0.0);
        rightArmMount.scale.set(-1, 1, 1);
        rightArmMount.add(rightRig);

        // Tilt outer frame to match steering column angle so rotating Z tracks the exact wheel rim circle!
        const handsTiltFrame = new THREE.Group();
        handsTiltFrame.rotation.x = -0.32;
        handsPivot = new THREE.Group();
        handsPivot.add(leftArmMount, rightArmMount);
        handsTiltFrame.add(handsPivot);

        if (realSteeringWheel) {
          group.updateMatrixWorld(true);
          const swPos = new THREE.Vector3();
          realSteeringWheel.getWorldPosition(swPos);
          group.worldToLocal(swPos);
          handsTiltFrame.position.set(swPos.x, swPos.y - 0.01, swPos.z);
        } else {
          handsTiltFrame.position.set(0.34, 0.78, 0.35);
        }
        handsBaseRotZ = handsPivot.rotation.z;
        group.userData.handsTiltFrame = handsTiltFrame;
        group.add(handsTiltFrame);
      },
      undefined,
      () => {
        // Graceful fallback if offline
      },
    );
  }

  // Crisp anti-glare 3-dial GT instrument cluster renderer
  let lastDrawMs = -1000;
  function drawGauges({ kmh = 0, rpm = 0.15, gear = '1', boostPct = 0, leftBlink = false, rightBlink = false, headlightLevel = 0 }) {
    const ctx = gaugeCanvas.getContext('2d');
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, 512, 192);

    const drawDial = (cx, cy, r, ring = '#475569') => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#0c1322';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = ring;
      ctx.stroke();
    };

    // Left dial: Turbo Boost
    drawDial(102, 108, 58, '#334155');
    ctx.beginPath();
    ctx.arc(102, 108, 46, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, boostPct), false);
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TURBO', 102, 114);

    // Center hero dial: GT Tachometer
    drawDial(256, 104, 74, '#64748b');
    for (let t = 0; t <= 8; t++) {
      const a = Math.PI * 0.75 + (t / 8) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * 54, 104 + Math.sin(a) * 54);
      ctx.lineTo(256 + Math.cos(a) * 66, 104 + Math.sin(a) * 66);
      ctx.lineWidth = t >= 7 ? 4 : 2;
      ctx.strokeStyle = t >= 7 ? '#ef4444' : '#cbd5e1';
      ctx.stroke();
    }
    const clampedRpm = Math.max(0, Math.min(1, rpm));
    const needleAngle = Math.PI * 0.75 + clampedRpm * Math.PI * 1.5;
    ctx.save();
    ctx.translate(256, 104);
    ctx.rotate(needleAngle);
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(58, 0);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ef4444';
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(256, 104, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();

    ctx.fillStyle = gear === 'R' ? '#ffffff' : clampedRpm > 0.88 ? '#ef4444' : '#fde047';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText(String(gear), 256, 150);

    // Right dial: Digital Speedometer
    drawDial(410, 108, 58, '#334155');
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 35px system-ui, sans-serif';
    ctx.fillText(String(Math.round(kmh)), 410, 114);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('KM/H', 410, 136);

    // Top Tell-Tales
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.fillStyle = leftBlink ? '#22c55e' : '#1e293b';
    ctx.fillText('◀', 156, 26);
    ctx.fillStyle = rightBlink ? '#22c55e' : '#1e293b';
    ctx.fillText('▶', 356, 26);

    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = headlightLevel >= 2 ? '#60a5fa' : headlightLevel === 1 ? '#22d3ee' : '#334155';
    ctx.fillText(headlightLevel >= 2 ? 'ALTO' : headlightLevel === 1 ? 'FAROL' : 'DRL', 256, 20);

    gaugeTex.needsUpdate = true;
  }

  drawGauges({});

  let wiperPhase = 0;

  function update({
    steerAngle = 0,
    kmh = 0,
    rpm = 0.15,
    gear = '1',
    boostPct = 0,
    lightSnap = null,
    isCockpit = false,
    isRaining = false,
    dt = 1 / 60,
  }) {
    const active = Boolean(isCockpit);
    group.visible = active;
    cabinLight.intensity = active ? 2.4 : 0;
    if (!active) return;

    // Quick-ratio GT steering lock (~36°) so wheel & both gloved hands stay cleanly on the rim
    // without arms ever crossing the gauges or dropping off-screen!
    const wheelTurn = Math.max(-0.62, Math.min(0.62, steerAngle * 1.45));
    if (realSteeringWheel) {
      realSteeringWheel.rotation.y = realSteeringBaseRotY - wheelTurn;
    }
    if (handsPivot) {
      handsPivot.rotation.z = handsBaseRotZ - wheelTurn * 0.62;
    }

    // Drive real 3D steering wheel RPM shift lights!
    if (realShiftLightMat) {
      realShiftLightMat.emissiveIntensity = rpm > 0.72 ? 1.8 + (rpm - 0.72) * 8.0 : 0.15;
    }

    // Subtle rain wiper animation on real 3D wipers mesh
    if (realWipersMesh) {
      if (isRaining) {
        wiperPhase += dt * 4.2;
        realWipersMesh.rotation.z = realWipersBaseRot + Math.sin(wiperPhase) * 0.08;
      } else {
        realWipersMesh.rotation.z = realWipersBaseRot;
      }
    }

    // Update backlit 3-dial gauges at ~20 Hz
    const nowMs = typeof performance !== 'undefined' ? performance.now() : lastDrawMs + 50;
    if (nowMs - lastDrawMs >= 48) {
      lastDrawMs = nowMs;
      drawGauges({
        kmh,
        rpm,
        gear,
        boostPct,
        leftBlink: Boolean(lightSnap && lightSnap.leftBlink),
        rightBlink: Boolean(lightSnap && lightSnap.rightBlink),
        headlightLevel: lightSnap ? lightSnap.headlightLevel : 0,
      });
    }
  }

  return { group, update };
}
