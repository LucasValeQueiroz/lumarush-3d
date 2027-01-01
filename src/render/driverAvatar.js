import * as THREE from 'three';
import {
  solveTwoBoneElbow,
  computeContinuousRimTangent,
  computeSolidRimWristTarget,
} from '../core/armIk.js';

/**
 * Realistic first-person racing driver built on a full skinned human avatar
 * (`assets/models/driver-avatar.glb`, Ready Player Me sample from Three.js examples).
 *
 * Deterministic 3D hand-frame alignment (zero guessed wrist angles):
 *  1. Resets arm/hand/finger bones to bind pose every frame (idempotent).
 *  2. Solves 2-bone analytical elbow IK (`solveTwoBoneElbow`) from shoulder -> elbow -> wrist.
 *  3. Measures the hand's actual bone basis (`fwd` = Hand->Middle1, `across` = Pinky1->Index1,
 *     `palm` = outward palm normal) and rotates `Hand` via an exact basis-to-basis matrix so:
 *       - Palm presses flat against the outer rim (`-radial`)
 *       - Thumb side (`across`) points upward along the rim tangent (`+tangent`)
 *       - Fingers wrap forward around the rim (`+wheelForward`)
 *  4. Curls every finger phalanx around the exact `across` axis toward the palm so all 5 fingers
 *     grip the rotating 9h & 3h steering wheel rim tightly without splaying upward!
 */

const HEAD_MESH_RE = /^(EyeLeft|EyeRight|Wolf3D_Head|Wolf3D_Teeth|Wolf3D_Beard|Wolf3D_Hair|Mesh)$/i;
const LOWER_BODY_HIDE_RE = /^(Wolf3D_Headwear|.*Hat.*|.*Cap.*)/i;
const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
const FINGER_CURL = [0.78, 0.92, 0.62];
const THUMB_TIP_CURL = [0.08, 0.10];

const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _mCur = new THREE.Matrix4();
const _mWant = new THREE.Matrix4();
const _mDelta = new THREE.Matrix4();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

function setWorldQuaternion(bone, worldQuat) {
  if (bone.parent) {
    bone.parent.getWorldQuaternion(_q3);
    bone.quaternion.copy(_q3.invert().multiply(worldQuat));
  } else {
    bone.quaternion.copy(worldQuat);
  }
  bone.updateMatrixWorld(true);
}

/** Rotates `bone` so that segment `bone -> childBone` points at `targetWorld`. */
function aimBone(bone, childBone, targetWorld) {
  bone.updateWorldMatrix(true, true);
  bone.getWorldPosition(_v1);
  childBone.getWorldPosition(_v2);
  const cur = _v2.sub(_v1);
  const want = _v3.copy(targetWorld).sub(_v1);
  if (cur.lengthSq() < 1e-10 || want.lengthSq() < 1e-10) return;
  cur.normalize();
  want.normalize();
  _q1.setFromUnitVectors(cur, want);
  bone.getWorldQuaternion(_q2);
  _q2.premultiply(_q1);
  setWorldQuaternion(bone, _q2);
}

/** Applies a world-space rotation `(axisWorld, angle)` to `bone`. */
function rotateBoneWorld(bone, axisWorld, angle) {
  bone.updateWorldMatrix(true, false);
  bone.getWorldQuaternion(_q2);
  _q1.setFromAxisAngle(axisWorld, angle);
  _q2.premultiply(_q1);
  setWorldQuaternion(bone, _q2);
}

export function createDriverAvatar({ group, loader, url, onLoaded }) {
  const state = {
    root: null,
    bones: null,
    headMeshes: [],
    helmetGroup: null,
    neckBone: null,
    headBone: null,
    headVisible: false,
    rest: new Map(),
    ready: false,
    seated: false,
  };

  function buildGtRacingHelmet() {
    // Sleek sculpted gloss-carbon GT-RS full-face motorsport helmet mounted to Head bone!
    const helmet = new THREE.Group();
    helmet.name = 'luma-gt-racing-helmet';

    const shellMat = new THREE.MeshPhysicalMaterial({
      color: '#141923',
      roughness: 0.22,
      metalness: 0.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    });
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: '#0b1220',
      roughness: 0.08,
      metalness: 0.85,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      roughness: 0.35,
      metalness: 0.25,
    });

    // Main aerodynamic dome
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 14), shellMat);
    dome.scale.set(0.92, 1.02, 1.08);
    dome.position.set(0, 0.075, -0.005);
    helmet.add(dome);

    // Lower chin bar & jaw guard
    const chin = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.112, 0.095, 16), shellMat);
    chin.position.set(0, 0.005, 0.025);
    chin.scale.set(0.95, 1.0, 1.05);
    helmet.add(chin);

    // Curved dark-iridium racing visor across the front (+Z)
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.136, 0.132, 0.068, 16, 1, true, -Math.PI * 0.36, Math.PI * 0.72),
      visorMat,
    );
    visor.position.set(0, 0.068, 0.015);
    helmet.add(visor);

    // Contoured crimson racing stripe hugging the curved helmet dome cleanly (zero flat box ends!)
    const stripeGeo = new THREE.TorusGeometry(0.141, 0.007, 8, 22, Math.PI * 0.72);
    stripeGeo.rotateY(Math.PI / 2);
    stripeGeo.rotateX(-Math.PI * 0.14);
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(0, 0.078, -0.005);
    helmet.add(stripe);

    // Seated naturally at eye/head level on the proportional adult GT driver with clean roof headroom
    helmet.position.set(0, -0.004, 0.004);
    helmet.scale.setScalar(0.96);

    return helmet;
  }

  function setHeadVisible(visible) {
    const show = Boolean(visible);
    state.headVisible = show;
    // Hide raw avatar face/hair/hat meshes in favor of the sleek GT-RS full-face racing helmet!
    for (const m of state.headMeshes) {
      m.visible = false;
    }
    if (state.helmetGroup) {
      state.helmetGroup.visible = show;
    }
    if (state.neckBone) state.neckBone.scale.setScalar(show ? 0.96 : 0.0001);
    if (state.headBone) state.headBone.scale.setScalar(show ? 0.94 : 0.0001);
  }

  function boneByName(root, name) {
    return root.getObjectByName(name) || null;
  }

  function collectBones(root) {
    const b = {};
    for (const side of ['Left', 'Right']) {
      b[side] = {
        arm: boneByName(root, `${side}Arm`),
        fore: boneByName(root, `${side}ForeArm`),
        hand: boneByName(root, `${side}Hand`),
        index1: boneByName(root, `${side}HandIndex1`),
        middle1: boneByName(root, `${side}HandMiddle1`),
        pinky1: boneByName(root, `${side}HandPinky1`),
        fingers: FINGERS.map((f) => [1, 2, 3].map((i) => boneByName(root, `${side}Hand${f}${i}`))),
        thumb: [1, 2, 3].map((i) => boneByName(root, `${side}HandThumb${i}`)),
      };
    }
    return b;
  }

  function groupLocalPos(obj, out) {
    obj.getWorldPosition(out);
    return group.worldToLocal(out);
  }

  function seat(swCenterLocal) {
    if (!state.root || !state.bones || state.seated) return;
    const { Left, Right } = state.bones;
    if (!Left.arm || !Right.arm || !Left.fore || !Left.hand) return;

    group.updateMatrixWorld(true);
    state.root.updateMatrixWorld(true);

    // Face the car's nose (+Z): driver's LEFT arm must sit on +X.
    const l = groupLocalPos(Left.arm, new THREE.Vector3());
    const r = groupLocalPos(Right.arm, new THREE.Vector3());
    if (l.x < r.x) {
      state.root.rotation.y += Math.PI;
      state.root.updateMatrixWorld(true);
    }

    // Fit arm reach (shoulder -> wrist) to realistic adult GT coupe driver scale (0.47 m reach -> ~1.62 m seated adult)
    const sh = groupLocalPos(Left.arm, new THREE.Vector3());
    const wr = groupLocalPos(Left.hand, new THREE.Vector3());
    const reach = sh.distanceTo(wr) || 0.56;
    const fit = THREE.MathUtils.clamp(0.47 / reach, 0.44, 1.5);
    state.root.scale.multiplyScalar(fit);
    state.root.updateMatrixWorld(true);

    // Compact lower spine slightly so pelvis & suit coat-tail rest cleanly ON TOP of the GT3 bucket seat cushion
    // (y >= 0.44m) and NEVER poke beneath the car's rocker panel while preserving exact adult shoulder/helmet height!
    const hips = boneByName(state.root, 'Hips');
    const spine = boneByName(state.root, 'Spine');
    const spine1 = boneByName(state.root, 'Spine1');
    if (hips) hips.scale.set(0.96, 0.84, 0.96);
    if (spine) spine.scale.set(1.0, 0.85, 1.0);
    if (spine1) spine1.scale.set(1.0, 0.88, 1.0);
    state.root.updateMatrixWorld(true);

    // Seat shoulders proportionally inside the GT bucket seat (~128° athletic motorsport elbow bend)
    const sl = groupLocalPos(Left.arm, new THREE.Vector3());
    const sr = groupLocalPos(Right.arm, new THREE.Vector3());
    const mid = sl.add(sr).multiplyScalar(0.5);
    const want = new THREE.Vector3(swCenterLocal.x, swCenterLocal.y + 0.006, swCenterLocal.z - 0.39);
    state.root.position.add(want.sub(mid));
    state.root.updateMatrixWorld(true);

    // Deterministic world-space semi-reclined GT racing leg pose via aimBone (100% immune to RPM's 180° Z rest hip flip!):
    // Thighs angle slightly up over the bucket seat bolster, shins extend forward into the pedal box strictly ABOVE y=0.38m
    // (above the 0.34m floorPan and 0.28m chassis rocker panel) so feet/shins NEVER poke underneath the car!
    const poseSeatedLeg = (sideName, sideSign) => {
      const upLeg = boneByName(state.root, `${sideName}UpLeg`);
      const leg = boneByName(state.root, `${sideName}Leg`);
      const foot = boneByName(state.root, `${sideName}Foot`);
      const toeBase = boneByName(state.root, `${sideName}ToeBase`);
      if (!upLeg || !leg || !foot) return;

      // Compact thigh & shin length slightly so boots sit cleanly inside the pedal box ahead of the firewall (z < 0.65m)
      upLeg.scale.set(0.95, 0.84, 0.95);
      leg.scale.set(0.92, 0.78, 0.92);
      state.root.updateMatrixWorld(true);

      const hipL = groupLocalPos(upLeg, new THREE.Vector3());
      const kneeRestL = groupLocalPos(leg, new THREE.Vector3());
      const footRestL = groupLocalPos(foot, new THREE.Vector3());
      const thighLen = hipL.distanceTo(kneeRestL) || 0.32;
      const shinLen = kneeRestL.distanceTo(footRestL) || 0.29;

      // 1. Aim thigh forward (+Z) and slightly upward (+0.04m) over the front bolster of the GT bucket seat
      const kneeTarget = new THREE.Vector3(
        hipL.x + sideSign * 0.045,
        Math.max(0.44, hipL.y + 0.04),
        hipL.z + thighLen * 0.94,
      );
      group.localToWorld(kneeTarget);
      aimBone(upLeg, leg, kneeTarget);

      // 2. Aim shin mostly forward (+Z) and gently down into the pedal box, strictly clamped ABOVE y = 0.38m!
      const kneeActualL = groupLocalPos(leg, new THREE.Vector3());
      const footTarget = new THREE.Vector3(
        kneeActualL.x + sideSign * 0.015,
        Math.max(0.38, kneeActualL.y - shinLen * 0.18),
        kneeActualL.z + shinLen * 0.94,
      );
      group.localToWorld(footTarget);
      aimBone(leg, foot, footTarget);

      // 3. Angle boot upright against the racing pedals
      if (toeBase) {
        const footActualL = groupLocalPos(foot, new THREE.Vector3());
        const toeTarget = new THREE.Vector3(
          footActualL.x,
          footActualL.y + 0.11,
          footActualL.z + 0.09,
        );
        group.localToWorld(toeTarget);
        aimBone(foot, toeBase, toeTarget);
      }
    };
    poseSeatedLeg('Left', 1);
    poseSeatedLeg('Right', -1);

    state.neckBone = boneByName(state.root, 'Neck');
    state.headBone = boneByName(state.root, 'Head');
    if (state.headBone && !state.helmetGroup) {
      state.helmetGroup = buildGtRacingHelmet();
      state.headBone.add(state.helmetGroup);
    }
    setHeadVisible(state.headVisible);

    const drive = [];
    for (const side of [Left, Right]) {
      drive.push(side.arm, side.fore, side.hand, ...side.thumb);
      for (const chain of side.fingers) drive.push(...chain);
    }
    for (const bone of drive) {
      if (bone) state.rest.set(bone, bone.quaternion.clone());
    }
    state.seated = true;
    state.ready = true;
  }

  function load() {
    loader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        root.traverse((obj) => {
          if (obj.isMesh) {
            obj.frustumCulled = false;
            obj.castShadow = false;
            obj.receiveShadow = true;
            if (LOWER_BODY_HIDE_RE.test(obj.name || '')) {
              obj.visible = false;
              return;
            }
            if (HEAD_MESH_RE.test(obj.name || '')) {
              state.headMeshes.push(obj);
              obj.visible = state.headVisible && !/^Wolf3D_Hair$/i.test(obj.name || '');
            }
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (!m) continue;
              const matName = (m.name || '').toLowerCase();
              if (matName.includes('outfit_top') && m.color) {
                m.color.set('#27438f');
              } else if (matName.includes('outfit_bottom') && m.color) {
                m.color.set('#1c2436');
              } else if (matName.includes('outfit_footwear') && m.color) {
                m.color.set('#141820');
              }
            }
          }
        });
        state.root = root;
        state.bones = collectBones(root);
        group.add(root);
        if (onLoaded) onLoaded();
      },
      undefined,
      () => {},
    );
  }

  const _shoulder = new THREE.Vector3();
  const _grip = new THREE.Vector3();
  const _wrist = new THREE.Vector3();
  const _pole = new THREE.Vector3();
  const _elbow = new THREE.Vector3();
  const _elbowWorld = new THREE.Vector3();
  const _wristWorld = new THREE.Vector3();
  const _wheelCenter = new THREE.Vector3();
  const _radial = new THREE.Vector3();
  const _wheelFwd = new THREE.Vector3();
  const _tangent = new THREE.Vector3();
  const _curFwd = new THREE.Vector3();
  const _curAcross = new THREE.Vector3();
  const _curPalm = new THREE.Vector3();
  const _wantFwd = new THREE.Vector3();
  const _wantAcross = new THREE.Vector3();
  const _wantPalm = new THREE.Vector3();
  const _curlAxis = new THREE.Vector3();
  const _pHand = new THREE.Vector3();
  const _pMid = new THREE.Vector3();
  const _pIdx = new THREE.Vector3();
  const _pPnk = new THREE.Vector3();
  const _shiftPos = new THREE.Vector3();
  const _shiftWrist = new THREE.Vector3();
  const _qWheelHand = new THREE.Quaternion();
  const _qShiftHand = new THREE.Quaternion();
  const _upAxis = new THREE.Vector3(0, 1, 0);
  const _tmp = new THREE.Vector3();

  function solveArm(side, sideSign, gripTarget, wheelObj, shiftBlend = 0, shifterTarget = null) {
    const bones = state.bones[side];
    if (!bones.arm || !bones.fore || !bones.hand || !gripTarget) return;

    // 1. Reset driven bones to bind pose
    for (const [bone, q] of state.rest) {
      if (bone.name.startsWith(side)) bone.quaternion.copy(q);
    }
    bones.arm.updateWorldMatrix(true, true);

    groupLocalPos(bones.arm, _shoulder);
    groupLocalPos(gripTarget, _grip);
    groupLocalPos(wheelObj, _tmp);

    // Real-life 9h/3h Tangent Palm Grip + Smooth Upper-Rim Turn Clearance:
    // Calibrated for the realistic 0.47m adult driver hand scale (+4mm over 0.36m).
    const turnClimb = THREE.MathUtils.clamp((_grip.y - _tmp.y - 0.015) / 0.12, 0, 1);
    const solidWrist = computeSolidRimWristTarget(
      _tmp,
      _grip,
      0.036 + turnClimb * 0.026,
      0.030 + turnClimb * 0.044,
      0.004,
    );
    _wrist.set(solidWrist.x, solidWrist.y, solidWrist.z);

    const isShifting = side === 'Right' && shiftBlend > 0.001 && shifterTarget;
    if (isShifting) {
      groupLocalPos(shifterTarget, _shiftPos);
      // Calibrated for realistic 0.47m adult hand length: lands palm center cleanly ON TOP of the GT-RS shift knob!
      _shiftWrist.set(_shiftPos.x + 0.020, _shiftPos.y + 0.034, _shiftPos.z - 0.072);
      _wrist.lerp(_shiftWrist, shiftBlend);
      // Natural human clearance arc: pulls back (-Z) toward driver to cleanly clear the solid 3:00 wheel rim!
      const arc = Math.sin(shiftBlend * Math.PI);
      _wrist.z -= 0.078 * arc;
      _wrist.x -= 0.024 * arc;
      _wrist.y -= 0.012 * arc;
    }

    groupLocalPos(bones.fore, _tmp);
    const L1 = _shoulder.distanceTo(_tmp) || 0.29;
    const foreLocal = _tmp.clone();
    groupLocalPos(bones.hand, _tmp);
    const L2 = foreLocal.distanceTo(_tmp) || 0.27;

    // Elbow bends cleanly downward & outward
    _pole.set(_shoulder.x + sideSign * 0.34, _shoulder.y - 0.46, _shoulder.z - 0.05);
    const e = solveTwoBoneElbow(_shoulder, _wrist, _pole, L1, L2);
    _elbow.set(e.x, e.y, e.z);

    _elbowWorld.copy(_elbow);
    group.localToWorld(_elbowWorld);
    _wristWorld.copy(_wrist);
    group.localToWorld(_wristWorld);

    aimBone(bones.arm, bones.fore, _elbowWorld);
    aimBone(bones.fore, bones.hand, _wristWorld);

    // 2. Deterministic Hand-Frame Alignment from exact wheel geometry!
    if (bones.middle1 && bones.index1 && bones.pinky1) {
      bones.hand.updateWorldMatrix(true, true);
      bones.hand.getWorldPosition(_pHand);
      bones.middle1.getWorldPosition(_pMid);
      bones.index1.getWorldPosition(_pIdx);
      bones.pinky1.getWorldPosition(_pPnk);

      _curFwd.subVectors(_pMid, _pHand).normalize();
      _curAcross.subVectors(_pIdx, _pPnk).normalize();
      _curPalm.crossVectors(_curFwd, _curAcross).normalize();
      _curAcross.crossVectors(_curPalm, _curFwd).normalize();

      wheelObj.updateWorldMatrix(true, false);
      wheelObj.getWorldPosition(_wheelCenter);
      gripTarget.getWorldPosition(_radial);
      _radial.sub(_wheelCenter).normalize();

      // Wheel forward axis (toward hood / +Z of cabin; wheelObj uses Blender Z-up local space!)
      _wheelFwd.set(0, 0, 1).transformDirection(group.matrixWorld).normalize();
      // Continuous rim tangent (NEVER flips 180° when wheel rotates past ±90°!)
      const contTan = computeContinuousRimTangent(_wheelFwd, _radial, sideSign);
      _tangent.set(contTan.x, contTan.y, contTan.z);

      _wantFwd.copy(_wheelFwd);
      _wantAcross.copy(_tangent);
      _wantPalm.crossVectors(_wantFwd, _wantAcross).normalize();

      // Slight natural 12° outward roll around _wantFwd so the back of the hand angles outward/upward
      // matching a real-life 9:00 / 3:00 sports-car grip!
      _q1.setFromAxisAngle(_wantFwd, -sideSign * 0.22);
      _wantAcross.applyQuaternion(_q1).normalize();
      _wantPalm.crossVectors(_wantFwd, _wantAcross).normalize();

      _mCur.makeBasis(_curFwd, _curAcross, _curPalm);
      _mWant.makeBasis(_wantFwd, _wantAcross, _wantPalm);
      _mDelta.copy(_mWant).multiply(_mCur.transpose());

      _q1.setFromRotationMatrix(_mDelta);
      bones.hand.getWorldQuaternion(_qWheelHand);
      _qWheelHand.premultiply(_q1);

      if (isShifting) {
        // Palm-down grip over the spherical GT gear shift knob (fingers forward, palm facing -Y)
        _tmp.set(0, 1, 0).transformDirection(group.matrixWorld).normalize();
        const knobFwd = _wheelFwd.clone().addScaledVector(_tmp, -0.35).normalize();
        const knobAcross = new THREE.Vector3().crossVectors(_tmp, knobFwd).normalize(); // points toward driver's left (+X)
        const knobPalm = new THREE.Vector3().crossVectors(knobFwd, knobAcross).normalize();
        _mWant.makeBasis(knobFwd, knobAcross, knobPalm);
        _mDelta.copy(_mWant).multiply(_mCur.transpose());
        _q1.setFromRotationMatrix(_mDelta);
        bones.hand.getWorldQuaternion(_qShiftHand);
        _qShiftHand.premultiply(_q1);
        _qWheelHand.slerp(_qShiftHand, shiftBlend);
      }

      setWorldQuaternion(bones.hand, _qWheelHand);

      // 3. Curl the 4 fingers firmly around the rim (or cup snugly around the spherical GT shift knob)
      _curlAxis.copy(_wantAcross).multiplyScalar(-sideSign);
      const knobCupExtra = isShifting ? shiftBlend * 0.24 : 0;
      for (const chain of bones.fingers) {
        for (let i = 0; i < chain.length; i++) {
          if (chain[i]) rotateBoneWorld(chain[i], _curlAxis, FINGER_CURL[i] + knobCupExtra);
        }
      }

      // 4. Real-Life Upward Front-Rim Thumb Placement on wheel, and cupped inward around the shift knob during gear changes!
      const thumbRimWeight = isShifting ? 1 - shiftBlend : 1;
      const thumbShiftWeight = isShifting ? shiftBlend : 0;
      if (bones.thumb[0]) {
        if (thumbRimWeight > 0.05) {
          rotateBoneWorld(bones.thumb[0], _wantPalm, 0.22 * thumbRimWeight);
          rotateBoneWorld(bones.thumb[0], _curlAxis, -0.18 * thumbRimWeight);
        }
        if (thumbShiftWeight > 0.05) {
          rotateBoneWorld(bones.thumb[0], _wantPalm, -0.45 * thumbShiftWeight);
          rotateBoneWorld(bones.thumb[0], _curlAxis, 0.55 * thumbShiftWeight);
        }
      }
      if (bones.thumb[1]) {
        rotateBoneWorld(bones.thumb[1], _wantPalm, 0.08 * thumbRimWeight - 0.22 * thumbShiftWeight);
        rotateBoneWorld(bones.thumb[1], _curlAxis, THUMB_TIP_CURL[0] + 0.45 * thumbShiftWeight);
      }
      if (bones.thumb[2]) {
        rotateBoneWorld(bones.thumb[2], _curlAxis, THUMB_TIP_CURL[1] + 0.35 * thumbShiftWeight);
      }
    }
  }

  function update(gripLeft, gripRight, wheelObj, options = {}) {
    if (!state.ready || !wheelObj) return;
    const shiftBlend = options.shiftBlend || 0;
    const shifterTarget = options.shifterTarget || null;
    solveArm('Left', 1, gripLeft, wheelObj, 0, null);
    solveArm('Right', -1, gripRight, wheelObj, shiftBlend, shifterTarget);
  }

  return { load, seat, update, setHeadVisible, state };
}
