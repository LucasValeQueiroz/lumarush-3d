import * as THREE from 'three';
import { createAsphaltNormalMap, createAsphaltRoughnessMap } from './pbrTextures.js';
import { batchStaticGroupByMaterial, batchStaticGroupToVertexColor, freezeStaticHierarchy, optimizeSceneryForMobile } from './staticBatcher.js';
import {
  CHECKPOINT_FLASH_DURATION,
  computeCheckpointPierHeight,
  computeCheckpointPulse,
} from '../core/checkpointFx.js';

/**
 * Generates procedural 3D road geometry, red/white racing curbs, colorful
 * guardrails, checkered start line, and the "LumaRush 3D • Lucas & Lumairam" start arch.
 */
export function buildTrackMesh(track, options = {}) {
  const isMobile = Boolean(options.isMobile);
  const group = new THREE.Group();
  const samples = track.samples;
  const n = samples.length;

  // 1. Procedural asphalt texture + optional Forza PBR Normal & Roughness maps
  const roadTex = createRoadTexture();
  const roadRepeatY = Math.round(track.totalLength / 10);
  roadTex.repeat.set(1, roadRepeatY);

  const normalMap = createAsphaltNormalMap(256);
  normalMap.repeat.set(3, roadRepeatY * 2);

  const roughnessMap = createAsphaltRoughnessMap(256);
  roughnessMap.repeat.set(1, roadRepeatY);

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.78,
    metalness: 0.08,
    normalScale: new THREE.Vector2(0.55, 0.55),
  });

  const roadMesh = buildRibbonMesh(samples, -(track.halfWidth + 0.15), track.halfWidth + 0.15, 0.06, roadMat);
  roadMesh.receiveShadow = true;
  roadMesh.userData.keepReceiveShadow = true;
  group.add(roadMesh);

  // 2. Sculpted 3D FIA beveled concrete curbs with PBR rumble-strip normal map & tire rubber wear
  const curbRepeatY = Math.round(track.totalLength / 4.2);
  const curbTex = createCurbTexture();
  curbTex.repeat.set(1, curbRepeatY);
  const curbNormalMap = createCurbNormalMap();
  curbNormalMap.repeat.set(1, curbRepeatY);

  const curbMat = new THREE.MeshStandardMaterial({
    map: curbTex,
    normalMap: curbNormalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.84,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const leftCurb = buildSculptedCurbMesh(
    samples,
    [
      { offset: -(track.halfWidth + 1.44), y: 0.02, u: 1.0 },
      { offset: -(track.halfWidth + 1.16), y: 0.175, u: 0.82 },
      { offset: -(track.halfWidth + 0.34), y: 0.165, u: 0.24 },
      { offset: -(track.halfWidth - 0.12), y: 0.064, u: 0.0 },
    ],
    curbMat,
  );
  const rightCurb = buildSculptedCurbMesh(
    samples,
    [
      { offset: track.halfWidth - 0.12, y: 0.064, u: 0.0 },
      { offset: track.halfWidth + 0.34, y: 0.165, u: 0.24 },
      { offset: track.halfWidth + 1.16, y: 0.175, u: 0.82 },
      { offset: track.halfWidth + 1.44, y: 0.02, u: 1.0 },
    ],
    curbMat,
  );
  leftCurb.castShadow = !isMobile;
  leftCurb.receiveShadow = true;
  leftCurb.userData.keepReceiveShadow = true;
  rightCurb.castShadow = !isMobile;
  rightCurb.receiveShadow = true;
  rightCurb.userData.keepReceiveShadow = true;
  group.add(leftCurb, rightCurb);

  // 3. Realistic Double-Tier Corrugated Armco Steel Guardrails + I-Beam Posts + Reflectors
  const armcoRepeatX = Math.round(track.totalLength / 4.5);
  const armcoTex = createArmcoSteelTexture();
  armcoTex.repeat.set(armcoRepeatX, 1);
  const armcoNormalMap = createArmcoNormalMap();
  armcoNormalMap.repeat.set(armcoRepeatX, 1);

  const armcoMat = new THREE.MeshStandardMaterial({
    map: armcoTex,
    normalMap: armcoNormalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    metalness: 0.76,
    roughness: 0.34,
    side: THREE.DoubleSide,
  });

  roadMat.userData.keepPBR = true;
  curbMat.userData.keepPBR = true;
  armcoMat.userData.keepPBR = true;
  const leftGuardrail = buildArmcoGuardrailSystem(samples, -(track.halfWidth + 1.38), -1, armcoMat);
  const rightGuardrail = buildArmcoGuardrailSystem(samples, track.halfWidth + 1.38, 1, armcoMat);
  leftGuardrail.group.userData.noBatch = true;
  rightGuardrail.group.userData.noBatch = true;
  group.add(leftGuardrail.group, rightGuardrail.group);

  group.userData.shatterGuardrailAt = (hit) => {
    if (!hit) return;
    if (hit.wallSign < 0) {
      leftGuardrail.shatterAt(hit.x, hit.z, hit.vx, hit.vz);
    } else if (hit.wallSign > 0) {
      rightGuardrail.shatterAt(hit.x, hit.z, hit.vx, hit.vz);
    } else {
      leftGuardrail.shatterAt(hit.x, hit.z, hit.vx, hit.vz);
      rightGuardrail.shatterAt(hit.x, hit.z, hit.vx, hit.vz);
    }
  };
  group.userData.resetGuardrails = () => {
    leftGuardrail.reset();
    rightGuardrail.reset();
  };

  // 4. Start / Finish checkered strip & LUMAIRAM arch with animated F1 5-pod start lights
  const startSample = samples[0];
  const { arch: startArch, setStartLights } = buildStartArch(track, startSample);
  group.add(startArch);
  group.userData.setStartLights = setStartLights;

  // 5. Thematic "LUMAIRAM" roadside billboards along scenic turns
  addRoadsideBillboards(group, track);

  // 6. Glowing Asphalt-style Boost Pads on the road surface
  const boostPadTextures = addBoostPads(group, track);

  // 7. Sculpted AAA Parabolic Truss Stunt Jump Ramps with animated neon chevrons & Danger-Sign arch
  const rampDeckTex = addJumpRamps(group, track);
  if (rampDeckTex) boostPadTextures.push(rampDeckTex);

  // 8. Monumental Alpine Cable-Stayed / Suspension Bridge spanning the elevated mountain pass
  addAlpineSuspensionBridge(group, track);

  // 9. AAA Motorsport Checkpoint Portal Gates with concrete footings, wind-waving flags & pulsing sector LEDs
  const checkpointController = addCheckpointGates(group, track);

  // Merge ~200+ static track props (start arch trusses, bridges, ramps, signs, gates) & freeze static matrices!
  if (isMobile) {
    batchStaticGroupToVertexColor(group, {
      useLambert: true,
      disableCastShadow: true,
      disableReceiveShadow: true,
    });
  }
  batchStaticGroupByMaterial(group);
  if (isMobile) {
    optimizeSceneryForMobile(group, { maxAnisotropy: 2, disableReceiveShadow: true });
  }
  freezeStaticHierarchy(group);

  group.userData.setAnisotropy = (value) => {
    roadTex.anisotropy = value;
    curbTex.anisotropy = value;
    curbNormalMap.anisotropy = value;
    armcoTex.anisotropy = value;
    armcoNormalMap.anisotropy = value;
    normalMap.anisotropy = value;
    roughnessMap.anisotropy = value;
    roadTex.needsUpdate = true;
    curbTex.needsUpdate = true;
    armcoTex.needsUpdate = true;
  };

  group.userData.setPbrEnabled = (enabled) => {
    roadMat.normalMap = enabled ? normalMap : null;
    roadMat.roughnessMap = enabled ? roughnessMap : null;
    roadMat.roughness = enabled ? 0.85 : 0.82;
    roadMat.needsUpdate = true;
    curbMat.normalMap = enabled ? curbNormalMap : null;
    curbMat.needsUpdate = true;
    armcoMat.normalMap = enabled ? armcoNormalMap : null;
    armcoMat.needsUpdate = true;
  };

  // Dynamic Wet-Asphalt & Curb Mirror Reflections for Reflective Rain & Sunset dew (zero shader recompile stutter!)
  const dryRoadColor = new THREE.Color('#ffffff');
  const wetRoadColor = new THREE.Color('#8a95a8');
  group.userData.setRoadWetness = (wetness = 0) => {
    const w = Math.max(0, Math.min(1, wetness));
    roadMat.roughness = 0.82 - w * 0.68; // 0.82 dry -> 0.14 glossy rain mirror!
    roadMat.metalness = 0.08 + w * 0.36; // 0.08 dry -> 0.44 wet sky/headlight reflection!
    roadMat.envMapIntensity = 1.0 + w * 1.35;
    roadMat.color.copy(dryRoadColor).lerp(wetRoadColor, w);
    curbMat.roughness = 0.84 - w * 0.56;
    curbMat.envMapIntensity = 1.0 + w * 0.85;
  };

  group.userData.triggerCheckpointFlash = (gateIndex) => {
    checkpointController.triggerFlash(gateIndex);
  };

  group.userData.updateAnimations = (dt) => {
    for (const tex of boostPadTextures) {
      tex.offset.y = (tex.offset.y - dt * 1.8) % 1;
    }
    checkpointController.update(dt);
  };

  return group;
}

/**
 * Builds a sculpted 3D multi-point cross-section concrete racing curb ribbon
 * along the closed track spline (profile points ordered left-to-right for +Y normals).
 */
function buildSculptedCurbMesh(samples, profile, material) {
  const n = samples.length;
  const stride = profile.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const v = i / n;
    for (let p = 0; p < stride; p++) {
      const pt = profile[p];
      positions.push(s.x + s.rx * pt.offset, s.y + pt.y, s.z + s.rz * pt.offset);
      uvs.push(pt.u, v);
    }
    if (i < n) {
      const base = i * stride;
      for (let p = 0; p < stride - 1; p++) {
        indices.push(base + p, base + p + 1, base + stride + p);
        indices.push(base + p + 1, base + stride + p + 1, base + stride + p);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

function buildRibbonMesh(samples, leftOffset, rightOffset, yOffset, material) {
  const n = samples.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const v = i / n;

    const lx = s.x + s.rx * leftOffset;
    const lz = s.z + s.rz * leftOffset;
    const rx = s.x + s.rx * rightOffset;
    const rz = s.z + s.rz * rightOffset;
    const y = s.y + yOffset;

    positions.push(lx, y, lz, rx, y, rz);
    uvs.push(0, v, 1, v);

    if (i < n) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  return new THREE.Mesh(geo, material);
}

/**
 * Builds a realistic FIA / Nürburgring double-tier corrugated Armco galvanized steel
 * guardrail system with a concrete foundation plinth, GPU-instanced steel I-beam
 * support posts, and glowing roadside safety reflectors.
 */
function buildArmcoGuardrailSystem(samples, lateralOffset, sideSign, armcoMat) {
  const railGroup = new THREE.Group();
  const n = samples.length;

  // 1. Concrete safety base plinth extending below meadow ground (-0.55) so hills never float
  const plinthPos = [];
  const plinthIdx = [];
  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const x = s.x + s.rx * (lateralOffset + sideSign * 0.04);
    const z = s.z + s.rz * (lateralOffset + sideSign * 0.04);
    const y0 = Math.min(-0.55, s.y - 0.65);
    const y1 = s.y + 0.24;
    plinthPos.push(x, y0, z, x, y1, z);
    if (i < n) {
      const b = i * 2;
      plinthIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const plinthGeo = new THREE.BufferGeometry();
  plinthGeo.setAttribute('position', new THREE.Float32BufferAttribute(plinthPos, 3));
  plinthGeo.setIndex(plinthIdx);
  plinthGeo.computeVertexNormals();
  const plinthMesh = new THREE.Mesh(
    plinthGeo,
    new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.92, side: THREE.DoubleSide }),
  );
  plinthMesh.receiveShadow = true;
  railGroup.add(plinthMesh);

  // 2. Sculpted 3D Double-Tier W-Beam Corrugated Armco Steel Rail (y = 0.24 .. 1.04)
  const railProfile = [
    { dy: 0.24, dn: 0.0, v: 0.0 },
    { dy: 0.34, dn: -0.09, v: 0.14 },
    { dy: 0.44, dn: 0.02, v: 0.28 },
    { dy: 0.54, dn: -0.09, v: 0.42 },
    { dy: 0.62, dn: 0.03, v: 0.52 },
    { dy: 0.72, dn: -0.09, v: 0.66 },
    { dy: 0.84, dn: 0.02, v: 0.8 },
    { dy: 0.96, dn: -0.09, v: 0.93 },
    { dy: 1.03, dn: 0.05, v: 1.0 },
  ];
  const stride = railProfile.length;
  const railPos = [];
  const railUv = [];
  const railIdx = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const u = i / n;
    for (let p = 0; p < stride; p++) {
      const pt = railProfile[p];
      const off = lateralOffset + sideSign * pt.dn;
      railPos.push(s.x + s.rx * off, s.y + pt.dy, s.z + s.rz * off);
      railUv.push(u, pt.v);
    }
    if (i < n) {
      const base = i * stride;
      for (let p = 0; p < stride - 1; p++) {
        railIdx.push(base + p, base + p + 1, base + stride + p);
        railIdx.push(base + p + 1, base + stride + p + 1, base + stride + p);
      }
    }
  }

  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  railGeo.setAttribute('uv', new THREE.Float32BufferAttribute(railUv, 2));
  railGeo.setIndex(railIdx);
  railGeo.computeVertexNormals();
  const railMesh = new THREE.Mesh(railGeo, armcoMat);
  railMesh.castShadow = true;
  railMesh.receiveShadow = true;
  railGroup.add(railMesh);

  // 3. GPU-Instanced Steel I-Beam Support Posts + Safety Reflectors along outer rail face
  const postStep = 2;
  const postCount = Math.floor(n / postStep);
  const postGeo = new THREE.BoxGeometry(0.14, 1.32, 0.16);
  const postMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    metalness: 0.72,
    roughness: 0.42,
  });
  const postsInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
  postsInst.castShadow = true;
  postsInst.receiveShadow = true;

  const reflCount = Math.ceil(postCount / 2);
  const reflGeo = new THREE.BoxGeometry(0.08, 0.12, 0.22);
  const reflMat = new THREE.MeshStandardMaterial({
    color: sideSign > 0 ? '#ef4444' : '#f8fafc',
    emissive: sideSign > 0 ? '#dc2626' : '#facc15',
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });
  const reflInst = new THREE.InstancedMesh(reflGeo, reflMat, reflCount);

  const dummy = new THREE.Object3D();
  const postSampleIndices = [];
  const origPostMatrices = [];
  const reflSampleIndices = [];
  const origReflMatrices = [];
  let pIdx = 0;
  let rIdx = 0;
  for (let i = 0; i < n && pIdx < postCount; i += postStep) {
    const s = samples[i];
    const yaw = Math.atan2(s.tx, s.tz);
    const px = s.x + s.rx * (lateralOffset + sideSign * 0.14);
    const pz = s.z + s.rz * (lateralOffset + sideSign * 0.14);

    dummy.position.set(px, s.y + 0.44, pz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postsInst.setMatrixAt(pIdx, dummy.matrix);
    postSampleIndices.push(i);
    origPostMatrices.push(dummy.matrix.clone());

    if (pIdx % 2 === 0 && rIdx < reflCount) {
      const rx = s.x + s.rx * (lateralOffset - sideSign * 0.04);
      const rz = s.z + s.rz * (lateralOffset - sideSign * 0.04);
      dummy.position.set(rx, s.y + 1.07, rz);
      dummy.updateMatrix();
      reflInst.setMatrixAt(rIdx, dummy.matrix);
      reflSampleIndices.push(i);
      origReflMatrices.push(dummy.matrix.clone());
      rIdx++;
    }
    pIdx++;
  }
  postsInst.instanceMatrix.needsUpdate = true;
  reflInst.instanceMatrix.needsUpdate = true;
  railGroup.add(postsInst, reflInst);

  // Snapshot original geometry, triangle indices & instance transforms for clean zero-stretch Burnout/BeamNG tear + reset
  const origRailPos = new Float32Array(railPos);
  const origRailIdx = new Uint32Array(railIdx);
  const origPlinthPos = new Float32Array(plinthPos);
  const origPlinthIdx = new Uint32Array(plinthIdx);
  const railTrisPerSeg = (stride - 1) * 6;
  const plinthTrisPerSeg = 6;
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const brokenSegments = new Set();

  function circularSampleDist(a, b) {
    const d = Math.abs(a - b);
    return Math.min(d, n - d);
  }

  /**
   * Physically tears open a clean ~10m breach in the 3D Armco steel rail by degenerating
   * the breached segment triangles (ZERO stretched triangles to ground!), curling & twisting
   * the newly-severed free steel ends outward, breaking the concrete plinth cleanly,
   * knocking out inner InstancedMesh I-beam posts & reflectors 1:1, and bending edge posts!
   */
  function shatterAt(wx, wz, hitVx = 0, hitVz = 0) {
    let centerIdx = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const gx = s.x + s.rx * lateralOffset;
      const gz = s.z + s.rz * lateralOffset;
      const dx = gx - wx;
      const dz = gz - wz;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        centerIdx = i;
      }
    }

    const railAttr = railGeo.attributes.position;
    const railIdxAttr = railGeo.index;
    const plinthIdxAttr = plinthGeo.index;
    const breachSegHalf = 2; // 4 segments (~8.5-10m) cleanly severed open in mid-air!

    const velMag = Math.hypot(hitVx, hitVz) || 1;
    const carryDirX = hitVx / velMag;
    const carryDirZ = hitVz / velMag;

    // 1. Degenerate (zero out) triangle indices of the severed rail & concrete plinth segments
    //    so the Armco steel rail snaps cleanly in mid-air with ZERO stretched wall artifacts!
    for (let segOff = -breachSegHalf; segOff < breachSegHalf; segOff++) {
      const segIdx = (centerIdx + segOff + n) % n;
      brokenSegments.add(segIdx);

      const rStart = segIdx * railTrisPerSeg;
      for (let k = 0; k < railTrisPerSeg; k++) {
        railIdxAttr.array[rStart + k] = 0;
      }
      const pStart = segIdx * plinthTrisPerSeg;
      for (let k = 0; k < plinthTrisPerSeg; k++) {
        plinthIdxAttr.array[pStart + k] = 0;
      }
    }

    // 2. Peel, bend & jagged-twist the two newly-severed free steel rail ends outward!
    const applyFreeEndPeel = (ringIndex, peelFactor, endSign) => {
      const s = samples[ringIndex % n];
      const outX = s.rx * sideSign;
      const outZ = s.rz * sideSign;
      const railBase = ringIndex * stride;

      for (let p = 0; p < stride; p++) {
        const vi = railBase + p;
        const ox = origRailPos[vi * 3];
        const oy = origRailPos[vi * 3 + 1];
        const oz = origRailPos[vi * 3 + 2];
        const hFrac = p / (stride - 1); // top lip flares wider than bottom
        const outPush = (1.15 + hFrac * 0.72) * peelFactor;
        const jaggedTwistY =
          (Math.sin(p * 1.45 + endSign * 1.2) * 0.16 + (hFrac - 0.35) * 0.22) * peelFactor;
        const carryPull = 0.42 * peelFactor;
        railAttr.setXYZ(
          vi,
          ox + outX * outPush + carryDirX * carryPull,
          oy + jaggedTwistY,
          oz + outZ * outPush + carryDirZ * carryPull,
        );
      }
    };

    const edgeDefs = [
      { off: -breachSegHalf, factor: 1.0, sign: -1 },
      { off: -breachSegHalf - 1, factor: 0.44, sign: -1 },
      { off: breachSegHalf, factor: 1.0, sign: 1 },
      { off: breachSegHalf + 1, factor: 0.44, sign: 1 },
    ];
    for (const edge of edgeDefs) {
      const ringIdx = (centerIdx + edge.off + n) % n;
      applyFreeEndPeel(ringIdx, edge.factor, edge.sign);
      if (ringIdx === 0) {
        applyFreeEndPeel(n, edge.factor, edge.sign);
      }
    }

    railIdxAttr.needsUpdate = true;
    plinthIdxAttr.needsUpdate = true;
    railAttr.needsUpdate = true;
    railGeo.computeVertexNormals();

    // 3. 1:1 Knockout of InstancedMesh steel I-beam posts inside breach + bent surviving edge posts!
    for (let i = 0; i < postSampleIndices.length; i++) {
      const dist = circularSampleDist(postSampleIndices[i], centerIdx);
      if (dist <= breachSegHalf) {
        postsInst.setMatrixAt(i, zeroMat);
      } else if (dist === breachSegHalf + 1) {
        const s = samples[postSampleIndices[i]];
        const yaw = Math.atan2(s.tx, s.tz);
        const px = s.x + s.rx * (lateralOffset + sideSign * 0.46);
        const pz = s.z + s.rz * (lateralOffset + sideSign * 0.46);
        dummy.position.set(px, s.y + 0.34, pz);
        dummy.rotation.set(0, yaw, -sideSign * 0.52); // visibly bent outward ~30 deg!
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postsInst.setMatrixAt(i, dummy.matrix);
      }
    }
    postsInst.instanceMatrix.needsUpdate = true;

    // 4. 1:1 Knockout of safety reflectors inside breach so flying reflector shards replace them!
    for (let i = 0; i < reflSampleIndices.length; i++) {
      const dist = circularSampleDist(reflSampleIndices[i], centerIdx);
      if (dist <= breachSegHalf + 1) {
        reflInst.setMatrixAt(i, zeroMat);
      }
    }
    reflInst.instanceMatrix.needsUpdate = true;
  }

  function reset() {
    if (brokenSegments.size === 0) return;
    brokenSegments.clear();

    const railAttr = railGeo.attributes.position;
    railAttr.array.set(origRailPos);
    railAttr.needsUpdate = true;
    railGeo.index.array.set(origRailIdx);
    railGeo.index.needsUpdate = true;
    railGeo.computeVertexNormals();

    const plinthAttr = plinthGeo.attributes.position;
    plinthAttr.array.set(origPlinthPos);
    plinthAttr.needsUpdate = true;
    plinthGeo.index.array.set(origPlinthIdx);
    plinthGeo.index.needsUpdate = true;
    plinthGeo.computeVertexNormals();

    for (let i = 0; i < origPostMatrices.length; i++) {
      postsInst.setMatrixAt(i, origPostMatrices[i]);
    }
    postsInst.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < origReflMatrices.length; i++) {
      reflInst.setMatrixAt(i, origReflMatrices[i]);
    }
    reflInst.instanceMatrix.needsUpdate = true;
  }

  return { group: railGroup, shatterAt, reset };
}

function createArmcoSteelTexture() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#9aa5b1');
  grad.addColorStop(0.16, '#cfd8e3');
  grad.addColorStop(0.3, '#8894a2');
  grad.addColorStop(0.45, '#d5dee8');
  grad.addColorStop(0.54, '#3d4754');
  grad.addColorStop(0.66, '#d2dbe6');
  grad.addColorStop(0.8, '#8a96a4');
  grad.addColorStop(0.94, '#d8e1eb');
  grad.addColorStop(1.0, '#7c8796');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 900; i++) {
    const x = (i * 41) % w;
    const y = (i * 83) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
    ctx.fillRect(x, y, 16 + (i % 24), 1);
  }

  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.fillRect(w - 6, 0, 4, h);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(w - 2, 0, 2, h);

  for (const by of [36, 76, 114, 166, 206, 238]) {
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(w - 14, by, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(w - 14.8, by - 0.8, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.fillRect(42, 162, 68, 12);
  ctx.fillRect(145, 72, 54, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createArmcoNormalMap() {
  const w = 128;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const hf = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const v = y / h;
    const wave = Math.sin(v * Math.PI * 6) * 0.45;
    const gap = Math.abs(v - 0.52) < 0.04 ? -0.9 : 0;
    for (let x = 0; x < w; x++) {
      const seam = x > w - 4 ? -0.7 : 0;
      const brush = ((Math.sin(x * 3.1 + y * 47.3) * 43758.5) % 1) * 0.08;
      hf[y * w + x] = wave + gap + seam + brush;
    }
  }

  const strength = 2.0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const ym = Math.max(0, y - 1);
      const yp = Math.min(h - 1, y + 1);
      const dx = (hf[y * w + xp] - hf[y * w + xm]) * strength;
      const dy = (hf[yp * w + x] - hf[ym * w + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const idx = (y * w + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function buildStartArch(track, s) {
  const arch = new THREE.Group();
  const halfSpan = track.halfWidth + 2.0;

  const steelMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.78,
    roughness: 0.34,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.65,
    roughness: 0.42,
  });
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.9 });

  // 1. Checkered start/finish strip on asphalt
  const checkerTex = createCheckerTexture();
  const stripGeo = new THREE.PlaneGeometry(track.roadWidth, 3.2);
  const stripMat = new THREE.MeshStandardMaterial({
    map: checkerTex,
    roughness: 0.65,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const strip = new THREE.Mesh(stripGeo, stripMat);
  strip.rotation.x = -Math.PI / 2;
  strip.position.y = 0.08;
  arch.add(strip);

  // 2. Twin Steel Lattice Truss Towers with Concrete Footers (F1 / Forza GP Gantry)
  const legGeo = new THREE.CylinderGeometry(0.11, 0.12, 9.2, 8);
  const strutGeo = new THREE.BoxGeometry(0.92, 0.1, 0.1);
  const diagGeo = new THREE.BoxGeometry(1.18, 0.08, 0.08);
  const footerGeo = new THREE.BoxGeometry(1.45, 0.85, 1.45);

  for (const side of [-1, 1]) {
    const tower = new THREE.Group();
    tower.position.set(side * halfSpan, 0, 0);

    const footer = new THREE.Mesh(footerGeo, concreteMat);
    footer.position.y = 0.32;
    footer.receiveShadow = true;
    tower.add(footer);

    // 4 vertical steel truss corner columns
    for (const lx of [-0.42, 0.42]) {
      for (const lz of [-0.42, 0.42]) {
        const leg = new THREE.Mesh(legGeo, steelMat);
        leg.position.set(lx, 4.7, lz);
        leg.castShadow = true;
        tower.add(leg);
      }
    }

    // Horizontal & diagonal steel cross-bracing bays
    for (let bay = 0; bay < 5; bay++) {
      const y = 1.4 + bay * 1.65;
      const barFront = new THREE.Mesh(strutGeo, darkSteelMat);
      barFront.position.set(0, y, 0.42);
      const barBack = new THREE.Mesh(strutGeo, darkSteelMat);
      barBack.position.set(0, y, -0.42);
      const diag = new THREE.Mesh(diagGeo, steelMat);
      diag.position.set(0, y + 0.72, 0.42);
      diag.rotation.z = bay % 2 === 0 ? 0.65 : -0.65;
      tower.add(barFront, barBack, diag);
    }
    arch.add(tower);
  }

  // 3. Overhead Steel Truss Bridge + High-Contrast Motorsport Digital Banner
  const spanWidth = halfSpan * 2 + 1.2;
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(spanWidth, 0.32, 1.15), darkSteelMat);
  topBeam.position.set(0, 9.3, 0);
  const botBeam = new THREE.Mesh(new THREE.BoxGeometry(spanWidth, 0.28, 1.15), darkSteelMat);
  botBeam.position.set(0, 6.75, 0);
  arch.add(topBeam, botBeam);

  const bannerTex = createMotorsportBannerTexture('LUMAIRAM GP', 'LUMARUSH 3D  ★  VALE ENSOLARADO', '#dc2626', '#facc15');
  const bannerGeo = new THREE.BoxGeometry(spanWidth - 0.6, 2.25, 0.92);
  const faceMat = new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.32, metalness: 0.15 });
  const banner = new THREE.Mesh(bannerGeo, [
    darkSteelMat,
    darkSteelMat,
    darkSteelMat,
    darkSteelMat,
    faceMat,
    faceMat,
  ]);
  banner.position.set(0, 8.02, 0);
  banner.castShadow = true;
  arch.add(banner);

  // 4. Formula 1 Style 5-Pod Start Traffic Light Array suspended under gantry center
  //    Each pod has independent upper RED + lower GREEN lenses with sun-hood visors
  //    driven live during the 3-2-1-JÁ! countdown!
  const podHousingGeo = new THREE.BoxGeometry(0.92, 1.56, 0.56);
  const visorGeo = new THREE.BoxGeometry(0.68, 0.08, 0.24);
  const lensGeo = new THREE.CircleGeometry(0.27, 16);
  const podMaterials = [];

  for (let idx = 0; idx < 5; idx++) {
    const i = idx - 2;
    const pod = new THREE.Group();
    pod.position.set(i * 1.65, 5.95, 0);
    const box = new THREE.Mesh(podHousingGeo, darkSteelMat);
    pod.add(box);

    const redMat = new THREE.MeshStandardMaterial({
      color: '#2a0e0e',
      emissive: '#ff1e1e',
      emissiveIntensity: 0,
      roughness: 0.16,
    });
    const greenMat = new THREE.MeshStandardMaterial({
      color: '#0e2918',
      emissive: '#22c55e',
      emissiveIntensity: 0,
      roughness: 0.16,
    });
    podMaterials.push({ redMat, greenMat });

    for (const faceZ of [-0.29, 0.29]) {
      const sign = faceZ > 0 ? 1 : -1;
      const topLens = new THREE.Mesh(lensGeo, redMat);
      topLens.position.set(0, 0.34, faceZ);
      if (faceZ < 0) topLens.rotation.y = Math.PI;

      const botLens = new THREE.Mesh(lensGeo, greenMat);
      botLens.position.set(0, -0.34, faceZ);
      if (faceZ < 0) botLens.rotation.y = Math.PI;

      // Sun-hood visors above each lens for high daylight contrast
      const topVisor = new THREE.Mesh(visorGeo, darkSteelMat);
      topVisor.position.set(0, 0.62, faceZ + sign * 0.09);
      const botVisor = new THREE.Mesh(visorGeo, darkSteelMat);
      botVisor.position.set(0, -0.06, faceZ + sign * 0.09);

      pod.add(topLens, botLens, topVisor, botVisor);
    }
    arch.add(pod);
  }

  function setStartLights(phase = 'idle') {
    const redCount =
      phase === 'red3' ? 2 : phase === 'red2' ? 4 : phase === 'red1' ? 5 : 0;
    const isGreen = phase === 'green';

    for (let idx = 0; idx < podMaterials.length; idx++) {
      const { redMat, greenMat } = podMaterials[idx];
      const redLit = idx < redCount;

      redMat.color.set(redLit ? '#ff3b3b' : '#261010');
      redMat.emissiveIntensity = redLit ? 3.8 : 0.0;

      greenMat.color.set(isGreen ? '#4ade80' : '#0d2618');
      greenMat.emissiveIntensity = isGreen ? 4.0 : 0.0;
    }
  }

  setStartLights('idle');

  arch.position.set(s.x, s.y, s.z);
  arch.rotation.y = Math.atan2(s.tx, s.tz);
  return { arch, setStartLights };
}

function createRoadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle asphalt grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 600; i++) {
    ctx.fillRect((i * 73) % 512, (i * 97) % 256, 2, 2);
  }

  // Crisp white outer shoulder lines
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(14, 0, 8, 256);
  ctx.fillRect(490, 0, 8, 256);

  // Two golden/white dashed dividers creating 3 spacious racing lanes!
  const lane1X = Math.round(512 / 3) - 4;
  const lane2X = Math.round((512 * 2) / 3) - 4;
  ctx.fillStyle = '#fde047';
  for (const lx of [lane1X, lane2X]) {
    ctx.fillRect(lx, 18, 8, 92);
    ctx.fillRect(lx, 146, 8, 92);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-res weathered FIA concrete racing curb albedo:
 * painted crimson & sun-bleached concrete blocks, dark concrete expansion seams,
 * aggregate grit, chipped apex wear, and vulcanized tire rubber scuff marks.
 */
function createCurbTexture() {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // 1. Base weathered racing red & concrete off-white alternating blocks
  ctx.fillStyle = '#c4242b';
  ctx.fillRect(0, 0, w, 256);
  ctx.fillStyle = '#e2e5e9';
  ctx.fillRect(0, 256, w, 256);

  // 2. Subtle concrete aggregate grain & micro-speckle across entire curb
  for (let i = 0; i < 3200; i++) {
    const x = (i * 53 + 17) % w;
    const y = (i * 97 + 31) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // 3. Recessed concrete expansion seams between every painted block (y=0, y=256)
  for (const seamY of [0, 256]) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
    ctx.fillRect(0, seamY, w, 7);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(0, seamY + 7, w, 2);
  }

  // 4. Transverse anti-slip FIA rumble strip grooves (subtle dark shading)
  for (let y = 16; y < h; y += 24) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.fillRect(18, y, w - 36, 5);
  }

  // 5. Inner racing edge concrete wear & chipped paint (u = 0..0.38 is asphalt side)
  const edgeWear = ctx.createLinearGradient(0, 0, 90, 0);
  edgeWear.addColorStop(0, 'rgba(65, 72, 82, 0.45)');
  edgeWear.addColorStop(0.45, 'rgba(65, 72, 82, 0.15)');
  edgeWear.addColorStop(1, 'rgba(65, 72, 82, 0)');
  ctx.fillStyle = edgeWear;
  ctx.fillRect(0, 0, 95, h);

  // 6. Vulcanized dark tire rubber scuff streaks clipped along the racing inner half
  for (let s = 0; s < 14; s++) {
    const sx = 14 + (s * 19) % 115;
    const sy = (s * 67) % h;
    const sh = 70 + (s % 4) * 45;
    ctx.fillStyle = 'rgba(18, 22, 28, 0.16)';
    ctx.fillRect(sx, sy, 6 + (s % 5) * 3, sh);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural PBR Normal Map for FIA sawtooth rumble grooves, block expansion joints,
 * and rough poured-concrete aggregate texture.
 */
function createCurbNormalMap() {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const hf = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const seamDist = Math.min(y % 128, 128 - (y % 128));
    const seamDip = seamDist < 3 ? -0.85 : 0;
    // Sawtooth rumble strip ribs every 12 texels
    const ribPhase = (y % 12) / 12;
    const rib = ribPhase < 0.45 ? ribPhase * 1.3 : (1 - ribPhase) * 0.9;
    for (let x = 0; x < w; x++) {
      const grit = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) * 0.22;
      const inRibZone = x > 8 && x < w - 8 ? 1 : 0.2;
      hf[y * w + x] = seamDip + rib * 0.65 * inRibZone + grit;
    }
  }

  const strength = 2.4;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const ym = (y - 1 + h) % h;
      const yp = (y + 1) % h;
      const dx = (hf[y * w + xp] - hf[y * w + xm]) * strength;
      const dy = (hf[yp * w + x] - hf[ym * w + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const idx = (y * w + x) * 4;
      data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createCheckerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const sq = 16;
  for (let y = 0; y < 64; y += sq) {
    for (let x = 0; x < 256; x += sq) {
      ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#ffffff' : '#0f172a';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMotorsportBannerTexture(title, subtitle, accentHex = '#dc2626', trimHex = '#facc15') {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  // Sleek dark carbon-slate motorsport backdrop
  const bg = ctx.createLinearGradient(0, 0, 1024, 192);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(0.5, '#1e293b');
  bg.addColorStop(1, '#0f172a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 192);

  // Dynamic diagonal motorsport racing stripes on left & right wings
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(140, 0);
  ctx.lineTo(92, 192);
  ctx.lineTo(0, 192);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(884, 0);
  ctx.lineTo(1024, 0);
  ctx.lineTo(1024, 192);
  ctx.lineTo(932, 192);
  ctx.closePath();
  ctx.fill();

  // Crisp metallic gold/accent top & bottom framing rails
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 0, 1024, 12);
  ctx.fillRect(0, 180, 1024, 12);

  // Bold motorsport headline & subtitle
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 66px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 512, 74);

  ctx.fillStyle = trimHex;
  ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(subtitle, 512, 142);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDistanceMarkerTexture(metersText) {
  // HiDPI 512x384 FIA distance braking marker with anisotropy=8 for razor-sharp high-speed legibility
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 178);

  // Red FIA header bar with crisp LUMAIRAM GP label
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(14, 14, 228, 34);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 14px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LUMAIRAM GP', 128, 31);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 88px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(metersText, 128, 114);
  ctx.fillStyle = '#475569';
  ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('METROS', 128, 162);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createTurnChevronTexture(dir = 1) {
  // HiDPI 512x256 reflective FIA corner chevron board
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = '#0f172a';
  for (let i = 0; i < 3; i++) {
    const bx = 24 + i * 76;
    ctx.beginPath();
    if (dir > 0) {
      ctx.moveTo(bx, 16);
      ctx.lineTo(bx + 36, 16);
      ctx.lineTo(bx + 62, 64);
      ctx.lineTo(bx + 36, 112);
      ctx.lineTo(bx, 112);
      ctx.lineTo(bx + 26, 64);
    } else {
      ctx.moveTo(bx + 62, 16);
      ctx.lineTo(bx + 26, 16);
      ctx.lineTo(bx, 64);
      ctx.lineTo(bx + 26, 112);
      ctx.lineTo(bx + 62, 112);
      ctx.lineTo(bx + 36, 64);
    }
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 120);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function addRoadsideBillboards(group, track) {
  // 1. Pro Motorsport Trackside Sponsor Billboards (steel frame + angled struts + floodlights)
  const signs = [
    { frac: 0.14, side: -1, title: 'LUMAIRAM GP', sub: 'MOTORSPORT SERIES', accent: '#dc2626', trim: '#facc15' },
    { frac: 0.36, side: 1, title: 'DRIFT ZONE', sub: 'TOQUE SPACE + CONTRA-ESTERÇO', accent: '#0284c7', trim: '#38bdf8' },
    { frac: 0.62, side: -1, title: 'LUMA ESPORTES', sub: 'LUMARUSH 3D OFFICIAL', accent: '#059669', trim: '#fde047' },
    { frac: 0.84, side: 1, title: 'VALE ENSOLARADO', sub: 'CIRCUITO ALPINO • 950M', accent: '#7c3aed', trim: '#fbbf24' },
  ];

  const steelPostGeo = new THREE.BoxGeometry(0.24, 5.4, 0.24);
  const strutGeo = new THREE.BoxGeometry(0.14, 4.2, 0.14);
  const lampArmVertGeo = new THREE.BoxGeometry(0.08, 0.34, 0.08);
  const lampArmHorizGeo = new THREE.BoxGeometry(0.08, 0.08, 0.52);
  const concreteFootGeo = new THREE.BoxGeometry(0.72, 0.48, 0.72);
  const smallFootGeo = new THREE.BoxGeometry(0.42, 0.36, 0.42);
  const steelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.75, roughness: 0.38 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.5, roughness: 0.45 });
  const concreteFootMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.88, metalness: 0.08 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#fef9c3',
    emissiveIntensity: 1.2,
  });

  const MEADOW_FLOOR_Y = -0.35;

  for (const cfg of signs) {
    const idx = Math.floor(cfg.frac * track.samples.length) % track.samples.length;
    const s = track.samples[idx];
    // Never float roadside billboards off the side of an elevated viaduct/bridge span!
    if (s.y > 1.8) continue;
    const dist = track.halfWidth + 4.3;
    const groundDrop = Math.max(0, s.y - MEADOW_FLOOR_Y);

    const board = new THREE.Group();
    for (const px of [-3.4, 3.4]) {
      const post = new THREE.Mesh(steelPostGeo, steelMat);
      post.position.set(px, 2.2 - groundDrop * 0.5, 0);
      post.scale.y = (5.4 + groundDrop + 0.5) / 5.4;
      post.castShadow = true;
      board.add(post);

      // Anchored concrete footing slab buried cleanly into the meadow terrain (ZERO floating posts!)
      const foot = new THREE.Mesh(concreteFootGeo, concreteFootMat);
      foot.position.set(px, -groundDrop - 0.06, 0);
      foot.receiveShadow = true;
      board.add(foot);

      // Angled rear steel support strut + anchored rear concrete footing
      const strut = new THREE.Mesh(strutGeo, steelMat);
      strut.position.set(px, 1.5 - groundDrop * 0.35, -1.1);
      strut.rotation.x = 0.55;
      board.add(strut);

      const rearFoot = new THREE.Mesh(smallFootGeo, concreteFootMat);
      rearFoot.position.set(px, -groundDrop - 0.08, -2.08);
      rearFoot.receiveShadow = true;
      board.add(rearFoot);
    }

    const tex = createMotorsportBannerTexture(cfg.title, cfg.sub, cfg.accent, cfg.trim);
    const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.12 });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.25, 0.32), [
      frameMat,
      frameMat,
      frameMat,
      frameMat,
      faceMat,
      faceMat,
    ]);
    panel.position.set(0, 3.7, 0);
    panel.castShadow = true;
    board.add(panel);

    // Top overhead billboard floodlights with real steel goose-neck mounting arms (zero floating lamps!)
    for (const lx of [-2.4, 0, 2.4]) {
      const armV = new THREE.Mesh(lampArmVertGeo, steelMat);
      armV.position.set(lx, 4.92, 0.08);
      const armH = new THREE.Mesh(lampArmHorizGeo, steelMat);
      armH.position.set(lx, 5.06, 0.32);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.28), lampMat);
      lamp.position.set(lx, 5.05, 0.55);
      board.add(armV, armH, lamp);
    }

    board.position.set(
      s.x + s.rx * cfg.side * dist,
      s.y,
      s.z + s.rz * cfg.side * dist,
    );
    board.rotation.y = Math.atan2(s.tx, s.tz) + (cfg.side > 0 ? -0.32 : 0.32);
    group.add(board);
  }

  // 2. Real FIA Braking Distance Marker Boards (150m, 100m, 50m) with concrete anchor footings!
  const brakingZones = [
    { frac: 0.055, side: 1, label: '150' },
    { frac: 0.075, side: 1, label: '100' },
    { frac: 0.095, side: 1, label: '50' },
    { frac: 0.48, side: -1, label: '150' },
    { frac: 0.505, side: -1, label: '100' },
    { frac: 0.53, side: -1, label: '50' },
    { frac: 0.72, side: -1, label: '150' },
    { frac: 0.74, side: -1, label: '100' },
    { frac: 0.76, side: -1, label: '50' },
  ];
  const markerPostGeo = new THREE.BoxGeometry(0.1, 2.1, 0.1);
  const markerBoardGeo = new THREE.BoxGeometry(1.45, 1.05, 0.1);

  for (const m of brakingZones) {
    const idx = Math.floor(m.frac * track.samples.length) % track.samples.length;
    const s = track.samples[idx];
    if (s.y > 1.8) continue;
    const dist = track.halfWidth + 2.35;
    const groundDrop = Math.max(0, s.y - MEADOW_FLOOR_Y);

    const grp = new THREE.Group();
    const post = new THREE.Mesh(markerPostGeo, steelMat);
    post.position.y = 0.85 - groundDrop * 0.5;
    post.scale.y = (2.1 + groundDrop + 0.4) / 2.1;
    grp.add(post);

    const foot = new THREE.Mesh(smallFootGeo, concreteFootMat);
    foot.position.set(0, -groundDrop - 0.08, 0);
    grp.add(foot);

    const mTex = createDistanceMarkerTexture(m.label);
    const mMat = new THREE.MeshStandardMaterial({
      map: mTex,
      roughness: 0.38,
      emissive: new THREE.Color('#334155'),
      emissiveIntensity: 0.14,
    });
    const plate = new THREE.Mesh(markerBoardGeo, [frameMat, frameMat, frameMat, frameMat, mMat, mMat]);
    plate.position.y = 1.65;
    plate.castShadow = true;
    grp.add(plate);

    grp.position.set(s.x + s.rx * m.side * dist, s.y, s.z + s.rz * m.side * dist);
    grp.rotation.y = Math.atan2(s.tx, s.tz);
    group.add(grp);
  }

  // 3. High-Visibility Turn Direction Chevron Boards (>>>) with anchored concrete footings
  const chevronFracs = [0.16, 0.19, 0.22, 0.57, 0.60, 0.63, 0.79, 0.82];
  const chevRightMat = new THREE.MeshStandardMaterial({ map: createTurnChevronTexture(1), roughness: 0.4 });
  const chevLeftMat = new THREE.MeshStandardMaterial({ map: createTurnChevronTexture(-1), roughness: 0.4 });
  const chevBoardGeo = new THREE.BoxGeometry(2.6, 1.15, 0.12);

  for (const frac of chevronFracs) {
    const idx = Math.floor(frac * track.samples.length) % track.samples.length;
    const s = track.samples[idx];
    if (s.y > 1.8) continue;
    const side = frac < 0.45 ? 1 : -1;
    const dist = track.halfWidth + 2.5;
    const groundDrop = Math.max(0, s.y - MEADOW_FLOOR_Y);

    const grp = new THREE.Group();
    for (const px of [-0.85, 0.85]) {
      const p = new THREE.Mesh(markerPostGeo, steelMat);
      p.position.set(px, 0.85 - groundDrop * 0.5, 0);
      p.scale.y = (2.1 + groundDrop + 0.4) / 2.1;
      grp.add(p);

      const foot = new THREE.Mesh(smallFootGeo, concreteFootMat);
      foot.position.set(px, -groundDrop - 0.08, 0);
      grp.add(foot);
    }
    const cMat = side > 0 ? chevLeftMat : chevRightMat;
    const board = new THREE.Mesh(chevBoardGeo, [frameMat, frameMat, frameMat, frameMat, cMat, cMat]);
    board.position.y = 1.75;
    board.castShadow = true;
    grp.add(board);

    grp.position.set(s.x + s.rx * side * dist, s.y, s.z + s.rz * side * dist);
    grp.rotation.y = Math.atan2(s.tx, s.tz) + (side > 0 ? -0.45 : 0.45);
    group.add(grp);
  }
}

function createBoostPadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // High-contrast dark metallic base so glowing cyan/gold chevrons pop in bright daylight
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 128, 256);

  // Subtle side neon rails
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, 8, 256);
  ctx.fillRect(120, 0, 8, 256);

  // Crisp glowing cyan/gold forward speed chevrons
  for (let i = 0; i < 3; i++) {
    const y = 26 + i * 82;
    ctx.fillStyle = i % 2 === 0 ? '#22d3ee' : '#facc15';
    ctx.beginPath();
    ctx.moveTo(64, y);
    ctx.lineTo(114, y + 48);
    ctx.lineTo(90, y + 48);
    ctx.lineTo(64, y + 22);
    ctx.lineTo(38, y + 48);
    ctx.lineTo(14, y + 48);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, 122, 250);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addBoostPads(group, track) {
  const textures = [];
  if (!Array.isArray(track.boostPads)) return textures;

  const padGeo = new THREE.PlaneGeometry(5.0, 9.5);
  for (const pad of track.boostPads) {
    const idx = Math.floor(pad.t * track.samples.length) % track.samples.length;
    const s = track.samples[idx];
    const tex = createBoostPadTexture();
    textures.push(tex);

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: '#ffffff',
      emissiveMap: tex,
      emissiveIntensity: 0.9,
      roughness: 0.3,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const mesh = new THREE.Mesh(padGeo, mat);
    mesh.rotation.order = 'YXZ';
    // PlaneGeometry local +Y maps to (0,0,-1) after rotation.x = -PI/2,
    // so add PI to align the chevron tips & scroll animation forward along (s.tx, s.tz).
    mesh.rotation.y = Math.atan2(s.tx, s.tz) + Math.PI;
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(
      s.x + s.rx * (pad.lateralOffset ?? 0),
      s.y + 0.09,
      s.z + s.rz * (pad.lateralOffset ?? 0),
    );
    group.add(mesh);
  }
  return textures;
}

function createJumpRampDeckTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Brushed dark carbon-steel diamond-plate stunt deck
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle steel cross-rib grip lines
  ctx.fillStyle = 'rgba(148, 163, 184, 0.12)';
  for (let y = 0; y < 512; y += 16) {
    ctx.fillRect(20, y, 216, 2);
  }

  // Hazard crimson/gold side edge warning strips
  for (let y = 0; y < 512; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? '#facc15' : '#dc2626';
    ctx.fillRect(0, y, 18, 32);
    ctx.fillRect(238, y, 18, 32);
  }

  // Bright animated cyan/amber launch chevrons pointing forward toward launch lip!
  for (let i = 0; i < 4; i++) {
    const y = 30 + i * 128;
    ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(128, y);
    ctx.lineTo(212, y + 66);
    ctx.lineTo(176, y + 66);
    ctx.lineTo(128, y + 28);
    ctx.lineTo(80, y + 66);
    ctx.lineTo(44, y + 66);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createStuntArchBannerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 86, 512, 10);

  ctx.fillStyle = '#fef08a';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('⚡ SALTO RADICAL ⚡', 256, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds AAA Forza Horizon / Trackmania parabolic steel-truss stunt jump ramps
 * (smooth y = h * u^1.65 kicker curve, scrolling neon launch chevrons, open
 * galvanized steel X-truss sides, glowing LED guide rails, and overhead stunt arch).
 */
function addJumpRamps(group, track) {
  if (!Array.isArray(track.jumpRamps) || track.jumpRamps.length === 0) return null;

  const deckTex = createJumpRampDeckTexture();
  const deckMat = new THREE.MeshStandardMaterial({
    map: deckTex,
    emissive: '#ffffff',
    emissiveMap: deckTex,
    emissiveIntensity: 0.92,
    roughness: 0.36,
    metalness: 0.25,
    side: THREE.DoubleSide,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    metalness: 0.82,
    roughness: 0.3,
  });
  const darkFrameMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.65,
    roughness: 0.42,
  });
  const neonCyanMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 2.6,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: '#fde047',
    emissive: '#f59e0b',
    emissiveIntensity: 3.2,
  });
  const archBannerMat = new THREE.MeshStandardMaterial({
    map: createStuntArchBannerTexture(),
    emissive: '#ffffff',
    emissiveMap: createStuntArchBannerTexture(),
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });

  function addStrut(parent, p1, p2, radius, mat) {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 0.05) return;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat);
    cyl.position.copy(p1).add(p2).multiplyScalar(0.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(cyl);
  }

  for (const ramp of track.jumpRamps) {
    const idx = Math.floor(ramp.t * track.samples.length) % track.samples.length;
    const s = track.samples[idx];
    const w = (ramp.halfWidth ?? 4.5) * 2;
    const len = ramp.lengthMeters ?? 17;
    const h = ramp.height ?? 3.0;
    const hw = w * 0.5;
    const hl = len * 0.5;
    const segs = 12;

    const rampGroup = new THREE.Group();
    const curveY = (u) => 0.04 + h * Math.pow(u, 1.65);

    // 1. Smooth 12-segment parabolic launch deck (upward +Y winding!)
    const pos = [];
    const uvs = [];
    const indices = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const z = -hl + u * len;
      const y = curveY(u);
      pos.push(-hw, y, z, hw, y, z);
      uvs.push(0, u, 1, u);
      if (i < segs) {
        const b = i * 2;
        indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    const topGeo = new THREE.BufferGeometry();
    topGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    topGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    topGeo.setIndex(indices);
    topGeo.computeVertexNormals();
    const deckMesh = new THREE.Mesh(topGeo, deckMat);
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    rampGroup.add(deckMesh);

    // 2. Open galvanized steel X-truss support structure + glowing curved neon guide rails on BOTH sides!
    const trussBays = 5;
    for (const side of [-1, 1]) {
      const sx = side * (hw - 0.14);
      // Curved top chord & glowing LED neon guide rail along the parabolic curve
      for (let i = 0; i < segs; i++) {
        const u0 = i / segs;
        const u1 = (i + 1) / segs;
        const p0 = new THREE.Vector3(sx, curveY(u0) + 0.14, -hl + u0 * len);
        const p1 = new THREE.Vector3(sx, curveY(u1) + 0.14, -hl + u1 * len);
        addStrut(rampGroup, p0, p1, 0.11, darkFrameMat);

        const led0 = new THREE.Vector3(sx - side * 0.1, curveY(u0) + 0.24, -hl + u0 * len);
        const led1 = new THREE.Vector3(sx - side * 0.1, curveY(u1) + 0.24, -hl + u1 * len);
        addStrut(rampGroup, led0, led1, 0.055, neonCyanMat);
      }

      // Open steel truss vertical columns + diagonal X-bracing bays
      for (let b = 1; b <= trussBays; b++) {
        const uPrev = (b - 1) / trussBays;
        const uCurr = b / trussBays;
        const zPrev = -hl + uPrev * len;
        const zCurr = -hl + uCurr * len;
        const yPrev = curveY(uPrev);
        const yCurr = curveY(uCurr);

        const botCurr = new THREE.Vector3(sx, 0, zCurr);
        const topCurr = new THREE.Vector3(sx, yCurr, zCurr);
        const botPrev = new THREE.Vector3(sx, 0, zPrev);
        const topPrev = new THREE.Vector3(sx, yPrev, zPrev);

        addStrut(rampGroup, botCurr, topCurr, 0.12, steelMat);
        addStrut(rampGroup, botPrev, topCurr, 0.075, steelMat);
        if (b > 1) {
          addStrut(rampGroup, topPrev, botCurr, 0.075, steelMat);
        }
      }
      // Bottom horizontal steel base runner
      addStrut(rampGroup, new THREE.Vector3(sx, 0.08, -hl), new THREE.Vector3(sx, 0.08, hl), 0.12, darkFrameMat);
    }

    // Cross-bracing steel beams across the rear launch lip
    addStrut(rampGroup, new THREE.Vector3(-hw, h * 0.5, hl), new THREE.Vector3(hw, h * 0.5, hl), 0.12, steelMat);
    addStrut(rampGroup, new THREE.Vector3(-hw, 0.12, hl), new THREE.Vector3(hw, h, hl), 0.09, steelMat);
    addStrut(rampGroup, new THREE.Vector3(hw, 0.12, hl), new THREE.Vector3(-hw, h, hl), 0.09, steelMat);

    // 3. Forza Danger-Sign Overhead Stunt Arch + Twin Glowing LED Lip Beacons!
    const archZ = hl - 0.3;
    const archH = h + 4.8;
    for (const side of [-1, 1]) {
      const px = side * (hw + 0.15);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, archH, 0.32), darkFrameMat);
      pillar.position.set(px, archH * 0.5, archZ);
      rampGroup.add(pillar);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), beaconMat);
      beacon.position.set(px, archH + 0.25, archZ);
      rampGroup.add(beacon);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(w + 0.7, 1.05, 0.28), [
      darkFrameMat,
      darkFrameMat,
      darkFrameMat,
      darkFrameMat,
      archBannerMat,
      archBannerMat,
    ]);
    header.position.set(0, archH - 0.45, archZ);
    rampGroup.add(header);

    rampGroup.position.set(
      s.x + s.rx * (ramp.lateralOffset ?? 0),
      s.y + 0.04,
      s.z + s.rz * (ramp.lateralOffset ?? 0),
    );
    rampGroup.rotation.y = Math.atan2(s.tx, s.tz);
    group.add(rampGroup);
  }

  return deckTex;
}

/**
 * Builds a monumental Alpine Cable-Stayed / Suspension Bridge along elevated
 * `track.bridgeSections`, featuring towering crimson-steel H-frame pylons,
 * deep canyon concrete piers, steel truss deck underside, sweeping suspension
 * cables, vertical tension hangers, and red aviation beacons.
 */
function addAlpineSuspensionBridge(group, track) {
  if (!Array.isArray(track.bridgeSections) || track.bridgeSections.length === 0) return;

  const samples = track.samples;
  const n = samples.length;
  const halfSpan = track.halfWidth + 2.2;

  const pylonMat = new THREE.MeshStandardMaterial({
    color: '#b91c1c',
    metalness: 0.42,
    roughness: 0.38,
  });
  const pierMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.88,
  });
  const girderMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.72,
    roughness: 0.4,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.85,
    roughness: 0.25,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: '#ff3b3b',
    emissive: '#ef4444',
    emissiveIntensity: 3.4,
  });

  function addCableCylinder(parent, p1, p2, radius, mat) {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 0.1) return;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 6), mat);
    cyl.position.copy(p1).add(p2).multiplyScalar(0.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(cyl);
  }

  for (const bridge of track.bridgeSections) {
    const bridgeGroup = new THREE.Group();
    const startIdx = Math.floor(bridge.startT * n) % n;
    const endIdx = Math.floor(bridge.endT * n) % n;
    const stepCount = endIdx >= startIdx ? endIdx - startIdx : n - startIdx + endIdx;

    // 1. Structural steel box-girder underside & intermediate concrete canyon piers
    for (let k = 0; k <= stepCount; k += 2) {
      const s = samples[(startIdx + k) % n];
      const yaw = Math.atan2(s.tx, s.tz);

      const deckUnder = new THREE.Mesh(
        new THREE.BoxGeometry(halfSpan * 2.05, 1.45, 7.6),
        girderMat,
      );
      deckUnder.position.set(s.x, s.y - 1.18, s.z);
      deckUnder.rotation.y = yaw;
      bridgeGroup.add(deckUnder);

      // Deep canyon concrete support columns every ~35m reaching below valley floor
      if (k % 8 === 0) {
        const pierH = Math.max(8, s.y + 4.5);
        for (const side of [-1, 1]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(2.1, pierH, 2.6), pierMat);
          pier.position.set(
            s.x + s.rx * side * (halfSpan - 2.2),
            s.y - 1.2 - pierH * 0.5,
            s.z + s.rz * side * (halfSpan - 2.2),
          );
          pier.rotation.y = yaw;
          pier.castShadow = true;
          bridgeGroup.add(pier);
        }
      }
    }

    // 2. Towering 36m Crimson-Steel H-Frame Suspension Pylons + Stay Cables!
    const towerTs = Array.isArray(bridge.towerTs) ? bridge.towerTs : [0.28, 0.34];
    const towerTopsLeft = [];
    const towerTopsRight = [];

    for (const tPos of towerTs) {
      const tIdx = Math.floor(tPos * n) % n;
      const s = samples[tIdx];
      const yaw = Math.atan2(s.tx, s.tz);
      const towerH = 34;
      const totalColH = towerH + Math.max(6, s.y + 3);

      const tower = new THREE.Group();
      tower.position.set(s.x, s.y, s.z);
      tower.rotation.y = yaw;

      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(2.2, totalColH, 2.6), pylonMat);
        leg.position.set(side * halfSpan, towerH - totalColH * 0.5, 0);
        leg.castShadow = true;
        tower.add(leg);

        // Red aviation beacon on top of each tower spire
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.48, 10, 10), beaconMat);
        beacon.position.set(side * halfSpan, towerH + 0.55, 0);
        tower.add(beacon);
      }

      // Upper & mid architectural H-frame crossbeams
      for (const cy of [15.5, 29.5]) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2.08, 2.2, 2.2), pylonMat);
        cross.position.set(0, cy, 0);
        cross.castShadow = true;
        tower.add(cross);
      }

      bridgeGroup.add(tower);

      const topL = new THREE.Vector3(
        s.x - s.rx * halfSpan,
        s.y + towerH - 1.2,
        s.z - s.rz * halfSpan,
      );
      const topR = new THREE.Vector3(
        s.x + s.rx * halfSpan,
        s.y + towerH - 1.2,
        s.z + s.rz * halfSpan,
      );
      towerTopsLeft.push(topL);
      towerTopsRight.push(topR);

      // Fan of diagonal cable-stay steel tendons radiating from each tower top to the deck!
      for (const offsetSteps of [-10, -7, -4, -2, 2, 4, 7, 10]) {
        const anchorS = samples[(tIdx + offsetSteps + n) % n];
        const deckL = new THREE.Vector3(
          anchorS.x - anchorS.rx * halfSpan,
          anchorS.y + 0.9,
          anchorS.z - anchorS.rz * halfSpan,
        );
        const deckR = new THREE.Vector3(
          anchorS.x + anchorS.rx * halfSpan,
          anchorS.y + 0.9,
          anchorS.z + anchorS.rz * halfSpan,
        );
        addCableCylinder(bridgeGroup, topL, deckL, 0.14, cableMat);
        addCableCylinder(bridgeGroup, topR, deckR, 0.14, cableMat);
      }
    }

    // Main suspension catenary span connecting the two towers overhead
    if (towerTopsLeft.length >= 2) {
      addCableCylinder(bridgeGroup, towerTopsLeft[0], towerTopsLeft[1], 0.28, cableMat);
      addCableCylinder(bridgeGroup, towerTopsRight[0], towerTopsRight[1], 0.28, cableMat);
    }

    group.add(bridgeGroup);
  }
}

/**
 * Generates a high-contrast motorsport sector flag canvas texture
 * ("SETOR 1..4 • LUMAIRAM GP") with checkered FIA borders & ripstop fabric weave.
 */
function createCheckpointFlagTexture(sectorNum, accentHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Deep carbon-navy ripstop nylon base
  const bg = ctx.createLinearGradient(0, 0, 512, 256);
  bg.addColorStop(0, '#0b1222');
  bg.addColorStop(0.55, '#111c33');
  bg.addColorStop(1, '#0a101d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle diagonal ripstop cloth weave sheen
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 1;
  for (let i = -256; i < 768; i += 12) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
  }

  // Top & bottom motorsport accent bars
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 20);
  ctx.fillRect(0, 236, 512, 20);

  // Checkered FIA strip along the mast edge (x = 0..42) and trailing edge (x = 472..512)
  const sq = 16;
  for (let row = 0; row < 14; row++) {
    for (let col = 0; col < 2; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(col * sq, 20 + row * sq, sq, sq);
      ctx.fillRect(480 + col * sq, 20 + row * sq, sq, sq);
    }
  }

  // Diagonal speed chevron stripes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let c = 0; c < 3; c++) {
    const cx = 360 + c * 34;
    ctx.beginPath();
    ctx.moveTo(cx, 32);
    ctx.lineTo(cx + 22, 32);
    ctx.lineTo(cx + 46, 128);
    ctx.lineTo(cx + 22, 224);
    ctx.lineTo(cx, 224);
    ctx.lineTo(cx + 24, 128);
    ctx.closePath();
    ctx.fill();
  }

  // Bold Sector title & LUMAIRAM GP badge
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accentHex;
  ctx.font = '900 28px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('LUMAIRAM GP • CHECKPOINT', 54, 72);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 76px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(`SETOR ${sectorNum}`, 54, 154);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.font = '700 20px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText('VALE ENSOLARADO  >>>', 56, 206);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds AAA Motorsport Checkpoint Portal Gates along `track.checkpoints`:
 * - Grounded reinforced concrete piers extending down to MEADOW_FLOOR_Y (-0.35)
 * - Twin-chord dark steel lattice masts with cantilevered flag boom arms
 * - GPU vertex-shader wind-waving motorsport sector flags (bolted at u = 0)
 * - Pulsing FIA sector LED bars & top marshal beacons that flash emerald on crossing
 */
function addCheckpointGates(group, track) {
  if (!Array.isArray(track.checkpoints) || track.checkpoints.length === 0) {
    return { update() {}, triggerFlash() {} };
  }

  const samples = track.samples;
  const n = samples.length;
  const halfSpan = track.halfWidth + 1.65;
  const MEADOW_FLOOR_Y = -0.35;
  const FLAG_WIDTH = 3.2;
  const FLAG_HEIGHT = 1.6;

  // Shared static structural materials (batched automatically by staticBatcher!)
  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.92,
    metalness: 0.04,
  });
  const pylonMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.76,
    roughness: 0.34,
  });
  const trimSteelMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.82,
    roughness: 0.28,
  });

  // Shared wind-clock uniform driven by updateAnimations(dt)
  const uFlagTime = { value: 0 };

  // Subdivided flag geometries bolted at local x = 0 so both sides keep non-mirrored UVs:
  // - Left mast (side = -1): x in [0, +FLAG_WIDTH] extending inward toward road center
  // - Right mast (side = +1): x in [-FLAG_WIDTH, 0] extending inward toward road center
  const flagGeoLeft = new THREE.PlaneGeometry(FLAG_WIDTH, FLAG_HEIGHT, 16, 6);
  flagGeoLeft.translate(FLAG_WIDTH * 0.5, 0, 0);
  const flagGeoRight = new THREE.PlaneGeometry(FLAG_WIDTH, FLAG_HEIGHT, 16, 6);
  flagGeoRight.translate(-FLAG_WIDTH * 0.5, 0, 0);

  const sectorColors = [
    { led: '#38bdf8', emissive: '#0ea5e9', accent: '#38bdf8', beacon: '#fde047', beaconEm: '#f59e0b' },
    { led: '#fbbf24', emissive: '#f59e0b', accent: '#fbbf24', beacon: '#38bdf8', beaconEm: '#0284c7' },
    { led: '#a78bfa', emissive: '#7c3aed', accent: '#a78bfa', beacon: '#fde047', beaconEm: '#f59e0b' },
    { led: '#fb7185', emissive: '#e11d48', accent: '#fb7185', beacon: '#fde047', beaconEm: '#f59e0b' },
  ];

  const flashColor = new THREE.Color('#4ade80');
  const flashEmissive = new THREE.Color('#22c55e');
  const gateControllers = [];

  for (let gateIdx = 0; gateIdx < track.checkpoints.length; gateIdx++) {
    const cpT = track.checkpoints[gateIdx];
    const idx = Math.floor(cpT * n) % n;
    const s = samples[idx];
    const palette = sectorColors[gateIdx % sectorColors.length];
    const pierHeight = computeCheckpointPierHeight(s.y, MEADOW_FLOOR_Y);

    // Per-gate animated LED & beacon materials (excluded from static batching via noBatch = true)
    const baseLedColor = new THREE.Color(palette.led);
    const baseLedEmissive = new THREE.Color(palette.emissive);
    const ledMat = new THREE.MeshStandardMaterial({
      color: baseLedColor.clone(),
      emissive: baseLedEmissive.clone(),
      emissiveIntensity: 2.4,
      roughness: 0.25,
      metalness: 0.2,
    });

    const baseBeaconColor = new THREE.Color(palette.beacon);
    const baseBeaconEmissive = new THREE.Color(palette.beaconEm);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: baseBeaconColor.clone(),
      emissive: baseBeaconEmissive.clone(),
      emissiveIntensity: 2.2,
      roughness: 0.18,
      metalness: 0.15,
    });

    // Wind-waving fabric flag material (GPU vertex shader, zero per-frame CPU loop!)
    const flagTex = createCheckpointFlagTexture(gateIdx + 1, palette.accent);
    const flagPhase = gateIdx * 1.7;
    const flagMat = new THREE.MeshStandardMaterial({
      map: flagTex,
      roughness: 0.62,
      metalness: 0.08,
      emissive: new THREE.Color(palette.emissive),
      emissiveIntensity: 0.28,
      side: THREE.DoubleSide,
    });
    flagMat.onBeforeCompile = (shader) => {
      shader.uniforms.uFlagTime = uFlagTime;
      shader.uniforms.uFlagPhase = { value: flagPhase };
      shader.uniforms.uFlagWidth = { value: FLAG_WIDTH };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uFlagTime;
           uniform float uFlagPhase;
           uniform float uFlagWidth;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float fU = clamp(abs(transformed.x) / uFlagWidth, 0.0, 1.0);
           float pinMask = fU * fU;
           float primaryWave = sin(fU * 6.4 - uFlagTime * 5.4 + uFlagPhase) * 0.26 * pinMask;
           float flutterWave = sin(fU * 13.5 - uFlagTime * 9.2 + uv.y * 3.1 + uFlagPhase) * 0.055 * fU;
           float liftY = cos(fU * 4.8 - uFlagTime * 4.2 + uFlagPhase) * 0.045 * pinMask;
           transformed.z += primaryWave + flutterWave;
           transformed.y += liftY;`,
        );
    };

    const gate = new THREE.Group();
    for (const side of [-1, 1]) {
      const px = side * halfSpan;

      // 1. Grounded reinforced concrete anchor pier reaching deep into the meadow floor
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.05, pierHeight, 1.15), concreteMat);
      pier.position.set(px, 0.25 - pierHeight * 0.5, 0);
      pier.castShadow = true;
      pier.receiveShadow = true;
      gate.add(pier);

      // Bolted steel base flange collar sitting on top of the concrete pier
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.96), trimSteelMat);
      collar.position.set(px, 0.34, 0);
      gate.add(collar);

      // 2. Twin-chord sculpted motorsport steel lattice mast (8.4m tall)
      const mastHeight = 8.2;
      for (const zOff of [-0.22, 0.22]) {
        const chord = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, mastHeight, 8), pylonMat);
        chord.position.set(px, 0.35 + mastHeight * 0.5, zOff);
        chord.castShadow = true;
        gate.add(chord);
      }
      // Horizontal lattice cross-braces
      for (let rung = 0; rung < 6; rung++) {
        const ry = 1.2 + rung * 1.25;
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.52), trimSteelMat);
        brace.position.set(px, ry, 0);
        gate.add(brace);
      }

      // 3. Cantilevered top boom arm + diagonal tension strut supporting the racing flag
      const boomLen = FLAG_WIDTH + 0.18;
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, boomLen, 8), trimSteelMat);
      boom.rotation.z = Math.PI * 0.5;
      boom.position.set(px - side * (boomLen * 0.5), 7.62, 0);
      gate.add(boom);

      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.75, 6), trimSteelMat);
      strut.rotation.z = side * 0.85;
      strut.position.set(px - side * 0.65, 7.05, 0);
      gate.add(strut);

      // 4. Vertical multi-segment FIA Sector LED bar facing oncoming & trailing traffic
      const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 6.2, 0.62), ledMat);
      ledStrip.position.set(px - side * 0.16, 4.1, 0);
      ledStrip.userData.noBatch = true;
      gate.add(ledStrip);

      // 3 angled sector accent chevrons on the inner face of the pylon
      for (let k = 0; k < 3; k++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.66), ledMat);
        bar.position.set(px - side * 0.24, 2.2 + k * 1.65, 0);
        bar.userData.noBatch = true;
        gate.add(bar);
      }

      // 5. Top FIA Marshal Beacon dome with metallic housing collar
      const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.24, 10), trimSteelMat);
      beaconBase.position.set(px, 8.62, 0);
      gate.add(beaconBase);

      const beaconDome = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), beaconMat);
      beaconDome.position.set(px, 8.86, 0);
      beaconDome.userData.noBatch = true;
      gate.add(beaconDome);

      // 6. GPU Wind-Waving Motorsport Sector Flag mounted cleanly to the mast & top boom
      // Uses non-mirrored left/right geometry so "SETOR 1..4" reads cleanly on BOTH sides!
      const flagMesh = new THREE.Mesh(side < 0 ? flagGeoLeft : flagGeoRight, flagMat);
      flagMesh.position.set(px - side * 0.14, 6.76, 0);
      flagMesh.userData.noBatch = true;
      gate.add(flagMesh);
    }

    gate.position.set(s.x, s.y, s.z);
    gate.rotation.y = Math.atan2(s.tx, s.tz);
    group.add(gate);

    gateControllers.push({
      index: gateIdx,
      ledMat,
      beaconMat,
      baseLedColor,
      baseLedEmissive,
      baseBeaconColor,
      baseBeaconEmissive,
      flashTimer: 0,
    });
  }

  let elapsedSec = 0;

  return {
    triggerFlash(gateIndex) {
      const target = gateControllers[gateIndex];
      if (target) {
        target.flashTimer = CHECKPOINT_FLASH_DURATION;
      }
    },
    update(dt) {
      const safeDt = Math.min(0.1, Math.max(0, dt || 0));
      elapsedSec += safeDt;
      uFlagTime.value = elapsedSec;

      for (let i = 0; i < gateControllers.length; i++) {
        const g = gateControllers[i];
        if (g.flashTimer > 0) {
          g.flashTimer = Math.max(0, g.flashTimer - safeDt);
        }
        const pulse = computeCheckpointPulse(elapsedSec, g.index, g.flashTimer);
        g.ledMat.emissiveIntensity = pulse.ledIntensity;
        g.beaconMat.emissiveIntensity = pulse.beaconIntensity;

        if (pulse.isFlashing) {
          g.ledMat.color.lerpColors(g.baseLedColor, flashColor, pulse.flashMix);
          g.ledMat.emissive.lerpColors(g.baseLedEmissive, flashEmissive, pulse.flashMix);
          g.beaconMat.color.lerpColors(g.baseBeaconColor, flashColor, pulse.flashMix);
          g.beaconMat.emissive.lerpColors(g.baseBeaconEmissive, flashEmissive, pulse.flashMix);
        } else {
          g.ledMat.color.copy(g.baseLedColor);
          g.ledMat.emissive.copy(g.baseLedEmissive);
          g.beaconMat.color.copy(g.baseBeaconColor);
          g.beaconMat.emissive.copy(g.baseBeaconEmissive);
        }
      }
    },
  };
}
