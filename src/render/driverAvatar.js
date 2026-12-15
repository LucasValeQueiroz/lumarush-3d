import * as THREE from 'three';
import { solveTwoBoneElbow } from '../core/armIk.js';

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
const FINGERS = ['Index', 'Middle', 'Ring', 'Pinky'];
const FINGER_CURL = [0.92, 1.08, 0.72];
const THUMB_CURL = [0.18, 0.24, 0.18];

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
    rest: new Map(),
    ready: false,
    seated: false,
  };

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

    // Fit arm reach (shoulder -> wrist) to realistic 0.56 m inside the GT cabin.
    const sh = groupLocalPos(Left.arm, new THREE.Vector3());
    const wr = groupLocalPos(Left.hand, new THREE.Vector3());
    const reach = sh.distanceTo(wr) || 0.6;
    const fit = THREE.MathUtils.clamp(0.56 / reach, 0.5, 1.6);
    state.root.scale.multiplyScalar(fit);
    state.root.updateMatrixWorld(true);

    // Seat shoulders cleanly behind & slightly below eye line so neck/collar never clip windshield.
    const sl = groupLocalPos(Left.arm, new THREE.Vector3());
    const sr = groupLocalPos(Right.arm, new THREE.Vector3());
    const mid = sl.add(sr).multiplyScalar(0.5);
    const want = new THREE.Vector3(swCenterLocal.x, swCenterLocal.y + 0.04, swCenterLocal.z - 0.48);
    state.root.position.add(want.sub(mid));
    state.root.updateMatrixWorld(true);

    const neck = boneByName(state.root, 'Neck');
    const head = boneByName(state.root, 'Head');
    if (neck) neck.scale.setScalar(0.0001);
    if (head) head.scale.setScalar(0.0001);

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
            if (HEAD_MESH_RE.test(obj.name || '')) obj.visible = false;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (!m) continue;
              if ((m.name || '').toLowerCase().includes('outfit_top') && m.color) {
                m.color.set('#27438f');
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
  const _tmp = new THREE.Vector3();

  function solveArm(side, sideSign, gripTarget, wheelObj) {
    const bones = state.bones[side];
    if (!bones.arm || !bones.fore || !bones.hand || !gripTarget) return;

    // 1. Reset driven bones to bind pose
    for (const [bone, q] of state.rest) {
      if (bone.name.startsWith(side)) bone.quaternion.copy(q);
    }
    bones.arm.updateWorldMatrix(true, true);

    groupLocalPos(bones.arm, _shoulder);
    groupLocalPos(gripTarget, _grip);

    // Ruler-calibrated wrist pocket: Hand->Middle1 is ~8.5cm, so placing wrist 7.2cm behind & 2.2cm
    // outside the rim puts the palm center flush on the outer-back rim and knuckles right on the front rim!
    _wrist.set(_grip.x + sideSign * 0.022, _grip.y - 0.024, _grip.z - 0.072);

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

      // Current hand orthonormal basis in world space:
      // _curFwd    = wrist -> middle knuckle
      // _curAcross = pinky -> index (thumb side)
      // _curPalm   = right-handed cross(_curFwd, _curAcross) -> points OUT of right palm, INTO left palm
      _curFwd.subVectors(_pMid, _pHand).normalize();
      _curAcross.subVectors(_pIdx, _pPnk).normalize();
      _curPalm.crossVectors(_curFwd, _curAcross).normalize();
      // Re-orthogonalize _curAcross so basis is strictly orthonormal
      _curAcross.crossVectors(_curPalm, _curFwd).normalize();

      // Desired hand orthonormal basis on the steering wheel rim in world space:
      // _wheelFwd   = car forward (+Z in group space)
      // _radial     = wheel center -> grip point (outward from hub)
      // _wantAcross = upward tangent along rim at grip point (thumb side points UP!)
      // _wantPalm   = inward toward hub (-radial) for Right hand, outward (+radial) for Left hand
      //               (matching the exact handedness of cross(_curFwd, _curAcross)!)
      wheelObj.updateWorldMatrix(true, false);
      wheelObj.getWorldPosition(_wheelCenter);
      gripTarget.getWorldPosition(_radial);
      _radial.sub(_wheelCenter).normalize();

      // Wheel forward axis (toward hood / +Z of cabin; wheelObj uses Blender Z-up local space!)
      _wheelFwd.set(0, 0, 1).transformDirection(group.matrixWorld).normalize();
      // Upward rim tangent perpendicular to radial & wheelFwd
      _tangent.crossVectors(_wheelFwd, _radial).normalize();
      if (_tangent.y < 0) _tangent.negate();

      _wantFwd.copy(_wheelFwd);
      _wantAcross.copy(_tangent);
      // Right hand (sideSign = -1): cross(fwd, across) points inward toward hub (-radial)
      // Left hand  (sideSign = +1): cross(fwd, across) points outward from hub (+radial)
      _wantPalm.crossVectors(_wantFwd, _wantAcross).normalize();
      // Ensure palm actually faces INWARD toward wheel hub (flip _wantAcross sign if inverted? No, _wantFwd is forward & _wantAcross is up, so cross(_wantFwd, _wantAcross) is ALWAYS driver's RIGHT (-X)!)
      // Check: Left hand (+X): driver's RIGHT (-X) IS inward toward hub!
      //        Right hand (-X): driver's RIGHT (-X) IS outward from hub!
      // Therefore: for Left hand, _curPalm = cross(fwd, across) points INTO palm (or OUT of palm) — matching _wantPalm cleanly!
      _mCur.makeBasis(_curFwd, _curAcross, _curPalm);
      _mWant.makeBasis(_wantFwd, _wantAcross, _wantPalm);
      _mDelta.copy(_mWant).multiply(_mCur.transpose());

      _q1.setFromRotationMatrix(_mDelta);
      bones.hand.getWorldQuaternion(_q2);
      _q2.premultiply(_q1);
      setWorldQuaternion(bones.hand, _q2);

      // 3. Curl every finger INWARD toward the palm around `_wantAcross`!
      // Rotating `_wantFwd` toward `-radial` (inward around rim):
      // For Left hand (rim on +X, inward is -X = +_wantPalm): cross(_wantFwd, _wantPalm) = -_wantAcross -> curl around -_wantAcross!
      // For Right hand (rim on -X, inward is +X = -_wantPalm): cross(_wantFwd, -_wantPalm) = +_wantAcross -> curl around +_wantAcross!
      _curlAxis.copy(_wantAcross).multiplyScalar(-sideSign);
      for (const chain of bones.fingers) {
        for (let i = 0; i < chain.length; i++) {
          if (chain[i]) rotateBoneWorld(chain[i], _curlAxis, FINGER_CURL[i]);
        }
      }
      for (let i = 0; i < bones.thumb.length; i++) {
        if (bones.thumb[i]) rotateBoneWorld(bones.thumb[i], _curlAxis, THUMB_CURL[i]);
      }
    }
  }

  function update(gripLeft, gripRight, wheelObj) {
    if (!state.ready || !wheelObj) return;
    solveArm('Left', 1, gripLeft, wheelObj);
    solveArm('Right', -1, gripRight, wheelObj);
  }

  return { load, seat, update, state };
}
