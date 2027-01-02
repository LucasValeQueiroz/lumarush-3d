import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

/**
 * Cached loader for the CC-BY 4.0 Draco-compressed GT 911 Carrera 4S 3D model
 * (originally by Karol Miklas, customized for LumaRush 3D with Pixar windshield
 * eyes, dynamic Forza clearcoat paint, LUMAIRAM license plate & nose crest, and
 * trademark logos removed).
 */

const MODEL_URL = './assets/models/gt911-draco.glb';
const DRACO_DECODER_PATH = './vendor/three/addons/libs/draco/gltf/';

let cachedTemplatePromise = null;

export function loadGt911Template() {
  if (cachedTemplatePromise) return cachedTemplatePromise;

  cachedTemplatePromise = new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
    loader.setDRACOLoader(dracoLoader);

    loader.load(
      MODEL_URL,
      (gltf) => {
        const raw = gltf.scene;
        raw.updateMatrixWorld(true);

        // Normalize orientation so front bumper always faces +Z
        let frontZ = 0;
        let frontCount = 0;
        raw.traverse((obj) => {
          if (obj.isMesh && /bumper_front/i.test(obj.name)) {
            const box = new THREE.Box3().setFromObject(obj);
            const c = new THREE.Vector3();
            box.getCenter(c);
            frontZ += c.z;
            frontCount += 1;
          }
        });

        const wrapper = new THREE.Group();
        wrapper.add(raw);
        if (frontCount > 0 && frontZ / frontCount < 0) {
          raw.rotation.y = Math.PI;
        }
        wrapper.updateMatrixWorld(true);

        // Uniformly scale so car length along Z equals 4.42 game units & tires rest at y = 0
        const box = new THREE.Box3().setFromObject(wrapper);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const targetLength = 4.42;
        const scale = targetLength / Math.max(0.001, size.z);
        raw.scale.multiplyScalar(scale);
        wrapper.updateMatrixWorld(true);

        const scaledBox = new THREE.Box3().setFromObject(wrapper);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        raw.position.x -= scaledCenter.x;
        raw.position.z -= scaledCenter.z;
        raw.position.y -= scaledBox.min.y;
        wrapper.updateMatrixWorld(true);

        resolve(wrapper);
      },
      undefined,
      (err) => {
        cachedTemplatePromise = null;
        reject(err);
      },
    );
  });

  return cachedTemplatePromise;
}

/**
 * Generates a crisp metallic LUMAIRAM license plate texture.
 */
function createLumairamPlateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 52, 128);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★', 26, 74);

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 120);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 66px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LUMAIRAM', 280, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let sharedRearBadgeTex = null;
function getRearLuma701BadgeTexture() {
  if (sharedRearBadgeTex) return sharedRearBadgeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');

  // Sleek gloss-carbon GT-RS rear badge plaque with subtle metallic border (100% covers any residual trunk lettering!)
  const bg = ctx.createLinearGradient(0, 0, 512, 112);
  bg.addColorStop(0, '#0b101b');
  bg.addColorStop(0.5, '#172033');
  bg.addColorStop(1, '#0b101b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 112);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 506, 106);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 38px system-ui, sans-serif';
  ctx.fillText('L U M A 7 0 1', 256, 38);

  ctx.fillStyle = '#facc15';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('G T - R S', 256, 80);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedRearBadgeTex = tex;
  return tex;
}

/**
 * Strips any residual rear-center chrome lettering triangles from combined trim meshes
 * (e.g., `boot.009_0`) while preserving 100% of window surrounds and quad exhaust tips.
 */
function stripRearCenterLettering(mesh, carRoot, maxY = 0.96) {
  const geo = mesh.geometry;
  const pos = geo?.attributes?.position;
  if (!pos) return;

  carRoot.updateMatrixWorld(true);
  mesh.updateMatrixWorld(true);
  const rootInv = carRoot.matrixWorld.clone().invert();
  const toCar = new THREE.Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld);
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();

  const srcIdx = geo.index ? geo.index.array : null;
  const triCount = srcIdx ? Math.floor(srcIdx.length / 3) : Math.floor(pos.count / 3);
  const kept = [];

  for (let t = 0; t < triCount; t++) {
    const i0 = srcIdx ? srcIdx[t * 3] : t * 3;
    const i1 = srcIdx ? srcIdx[t * 3 + 1] : t * 3 + 1;
    const i2 = srcIdx ? srcIdx[t * 3 + 2] : t * 3 + 2;
    v0.fromBufferAttribute(pos, i0).applyMatrix4(toCar);
    v1.fromBufferAttribute(pos, i1).applyMatrix4(toCar);
    v2.fromBufferAttribute(pos, i2).applyMatrix4(toCar);
    const cx = (v0.x + v1.x + v2.x) / 3;
    const cy = (v0.y + v1.y + v2.y) / 3;
    const cz = (v0.z + v1.z + v2.z) / 3;
    // Rear trunk lettering sits dead-center directly below the crimson lightbar (|x| < 0.62, y 0.56..maxY, z < -1.80)
    if (Math.abs(cx) < 0.62 && cy > 0.56 && cy < maxY && cz < -1.80) {
      continue;
    }
    kept.push(i0, i1, i2);
  }

  if (kept.length !== triCount * 3) {
    const cloned = geo.clone();
    cloned.setIndex(kept);
    mesh.geometry = cloned;
  }
}

/**
 * Projects clean front-facing UVs onto the real GLB windshield geometry so the
 * expressive Pixar eyes wrap 100% flush across the authentic curved 911 glass!
 */
function applyPlanarFrontUvs(mesh) {
  const geo = mesh.geometry.clone();
  mesh.geometry = geo;
  geo.computeBoundingBox();

  const pos = geo.attributes.position;
  if (!pos) return;

  mesh.updateMatrixWorld(true);
  const worldPts = [];
  const tmp = new THREE.Vector3();
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;

  for (let i = 0; i < pos.count; i++) {
    tmp.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    worldPts.push([tmp.x, tmp.y]);
    if (tmp.x < minX) minX = tmp.x;
    if (tmp.x > maxX) maxX = tmp.x;
    if (tmp.y < minY) minY = tmp.y;
    if (tmp.y > maxY) maxY = tmp.y;
  }

  const spanX = Math.max(0.001, maxX - minX);
  const spanY = Math.max(0.001, maxY - minY);
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const [wx, wy] = worldPts[i];
    // u = 0..1 left-to-right when viewing the car from the front
    uvs[i * 2] = 1 - (wx - minX) / spanX;
    uvs[i * 2 + 1] = (wy - minY) / spanY;
  }

  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Splits an indexed or non-indexed BufferGeometry in car-local space into
 * Left (x < 0) and Right (x >= 0) triangle subsets so combined axle meshes
 * become independent Left & Right wheels that spin and steer around their exact hubs.
 */
function splitGeometryLeftRight(sourceGeo) {
  const geo = sourceGeo.index ? sourceGeo.toNonIndexed() : sourceGeo.clone();
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;

  const leftPos = [];
  const leftNorm = [];
  const leftUv = [];
  const rightPos = [];
  const rightNorm = [];
  const rightUv = [];

  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const targetPos = cx < 0 ? leftPos : rightPos;
    const targetNorm = cx < 0 ? leftNorm : rightNorm;
    const targetUv = cx < 0 ? leftUv : rightUv;

    for (let k = 0; k < 3; k++) {
      const idx = i + k;
      targetPos.push(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
      if (norm) targetNorm.push(norm.getX(idx), norm.getY(idx), norm.getZ(idx));
      if (uv) targetUv.push(uv.getX(idx), uv.getY(idx));
    }
  }

  function makeGeo(pArr, nArr, uArr) {
    if (pArr.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pArr, 3));
    if (nArr.length > 0) {
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nArr, 3));
    } else {
      g.computeVertexNormals();
    }
    if (uArr.length > 0) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uArr, 2));
    }
    return g;
  }

  return {
    left: makeGeo(leftPos, leftNorm, leftUv),
    right: makeGeo(rightPos, rightNorm, rightUv),
  };
}

/**
 * Computes the baked static yaw angle (in radians around Y) of a centered wheel
 * geometry using 2D XZ covariance (PCA): a wheel's rolling diameter (~0.72) is
 * much larger than its tire width (~0.26), so the major principal axis in XZ
 * gives the exact static showroom turn angle baked into the GLB!
 */
function computeBakedWheelYaw(parts) {
  let cxx = 0;
  let czz = 0;
  let cxz = 0;
  for (const p of parts) {
    const pos = p.geo.attributes.position;
    if (!pos) continue;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      cxx += x * x;
      czz += z * z;
      cxz += x * z;
    }
  }
  // Angle between the wheel's major rolling axis and +Z (positive = turned toward +X)
  return 0.5 * Math.atan2(2 * cxz, czz - cxx);
}

/**
 * Finds combined axle wheel meshes (`Cylinder.000_*`, `Cylinder.001_*`), splits
 * them into 4 independent corner wheels (FL, FR, RL, RR), centers each wheel
 * around its exact hub origin, removes any static showroom yaw baked into the
 * front wheels via XZ PCA, and wraps them in `steerPivot -> spinGroup`.
 */
function rigIndependentWheels(group) {
  group.updateMatrixWorld(true);
  const invGroup = new THREE.Matrix4().copy(group.matrixWorld).invert();

  // Group sub-meshes by axle prefix ('cylinder000' vs 'cylinder001'; Three.js strips dots from GLB names!)
  const axles = new Map();
  group.traverse((obj) => {
    if (!obj.isMesh || !obj.visible) return;
    const m = obj.name.match(/^(Cylinder\.?00[01])/i);
    if (!m) return;
    const key = m[1].replace('.', '').toLowerCase();
    if (!axles.has(key)) axles.set(key, []);
    axles.get(key).push(obj);
  });

  const wheelSpins = [];
  const frontPivots = [];

  for (const meshes of axles.values()) {
    const leftParts = [];
    const rightParts = [];

    for (const mesh of meshes) {
      const toLocal = new THREE.Matrix4().multiplyMatrices(invGroup, mesh.matrixWorld);
      const baked = mesh.geometry.clone();
      baked.applyMatrix4(toLocal);

      const { left, right } = splitGeometryLeftRight(baked);
      if (left) leftParts.push({ geo: left, material: mesh.material });
      if (right) rightParts.push({ geo: right, material: mesh.material });

      // Hide original static combined axle mesh
      mesh.visible = false;
    }

    for (const parts of [leftParts, rightParts]) {
      if (parts.length === 0) continue;

      // Compute exact combined bounding box center of this corner wheel
      const wheelBox = new THREE.Box3();
      for (const p of parts) {
        p.geo.computeBoundingBox();
        wheelBox.union(p.geo.boundingBox);
      }
      const center = new THREE.Vector3();
      wheelBox.getCenter(center);

      const steerPivot = new THREE.Group();
      steerPivot.position.copy(center);

      // Translate all parts to exact hub origin (0,0,0) first
      for (const p of parts) {
        p.geo.translate(-center.x, -center.y, -center.z);
      }

      // Straighten any baked static showroom steer angle so wheels point 100% straight
      // along +Z at rest and spin cleanly around their true X axle with ZERO wobble!
      const bakedYaw = computeBakedWheelYaw(parts);
      if (Math.abs(bakedYaw) > 0.01) {
        for (const p of parts) {
          p.geo.rotateY(-bakedYaw);
        }
      }

      const spinGroup = new THREE.Group();
      for (const p of parts) {
        const m = new THREE.Mesh(p.geo, p.material);
        m.castShadow = true;
        m.receiveShadow = true;
        spinGroup.add(m);
      }

      steerPivot.add(spinGroup);
      group.add(steerPivot);

      wheelSpins.push(spinGroup);
      if (center.z > 0) {
        frontPivots.push(steerPivot);
      }
    }
  }

  return { wheelSpins, frontPivots };
}

/**
 * Splits a GLB mesh (baked into car-local `group` coordinates) into N sub-meshes
 * based on a per-triangle classifier `(cx, cy, cz, bounds) => bucketKey`, hiding
 * the original combined mesh and returning `{ [bucketKey]: clonedMaterial }`.
 */
function splitLightMeshIntoZones(mesh, group, invGroup, classifyTri) {
  const toLocal = new THREE.Matrix4().multiplyMatrices(invGroup, mesh.matrixWorld);
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  src.applyMatrix4(toLocal);
  src.computeBoundingBox();

  const bounds = src.boundingBox;
  const pos = src.attributes.position;
  const norm = src.attributes.normal;
  const uv = src.attributes.uv;
  if (!pos) return {};

  const buckets = new Map();
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const key = classifyTri(cx, cy, cz, bounds);
    if (!key) continue;

    let b = buckets.get(key);
    if (!b) {
      b = { p: [], n: [], u: [] };
      buckets.set(key, b);
    }
    for (let k = 0; k < 3; k++) {
      const idx = i + k;
      b.p.push(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
      if (norm) b.n.push(norm.getX(idx), norm.getY(idx), norm.getZ(idx));
      if (uv) b.u.push(uv.getX(idx), uv.getY(idx));
    }
  }

  mesh.visible = false;
  const outMats = {};

  for (const [key, b] of buckets.entries()) {
    if (b.p.length === 0) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
    if (b.n.length > 0) {
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    } else {
      g.computeVertexNormals();
    }
    if (b.u.length > 0) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
    }
    const mat = mesh.material && typeof mesh.material.clone === 'function'
      ? mesh.material.clone()
      : new THREE.MeshStandardMaterial({ color: '#ffffff' });
    // Clear baked GLB emissiveMap (which is black over rear taillights!) so dynamic
    // brake / amber turn / white reverse emissive colors illuminate the real 3D lenses!
    mat.emissiveMap = null;
    mat.needsUpdate = true;
    const subMesh = new THREE.Mesh(g, mat);
    subMesh.castShadow = false;
    subMesh.receiveShadow = true;
    group.add(subMesh);
    outMats[key] = mat;
  }

  return outMats;
}

/**
 * Clones and customizes the Luma701 GLB for a single car instance.
 * Splits real GLB light lenses into 8 independent functional zones:
 * headlights, front L/R DRL + turn signals, rear L/R brake/tail, center brake bar,
 * rear L/R amber turn signals, and rear white reverse lenses.
 */
export async function instantiateGt911Model({
  paintMat,
  windshieldMat,
  crestTexture,
  accentColor = '#facc15',
}) {
  const template = await loadGt911Template();
  const group = template.clone(true);
  group.updateMatrixWorld(true);
  const invGroup = new THREE.Matrix4().copy(group.matrixWorld).invert();

  const plateTex = createLumairamPlateTexture();
  const plateMat = new THREE.MeshStandardMaterial({
    map: plateTex,
    roughness: 0.35,
    metalness: 0.2,
  });

  const lightZones = {
    headlights: [],
    frontLeftTurn: [],
    frontRightTurn: [],
    rearBrake: [],
    rearCenterBrake: [],
    rearLeftTurn: [],
    rearRightTurn: [],
    rearReverse: [],
    brakeRotors: [],
    wheelRims: [],
  };
  const accentMaterials = [];
  const meshesToSplit = [];
  const windshieldMeshes = [];
  const sideMirrorMeshes = [];
  let windshieldApplied = false;

  group.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const mat = obj.material;
    const matName = (mat && mat.name ? mat.name : '').toLowerCase();
    const meshName = (obj.name || '').toLowerCase();

    // 1. Hide ALL original trademark logo/emblem/lettering meshes (100% copyright-safe Luma701!)
    if (
      matName.includes('logo') ||
      matName.includes('badge') ||
      matName.includes('emblem') ||
      matName.includes('text') ||
      matName.includes('letter') ||
      meshName.includes('logo') ||
      meshName.includes('badge') ||
      meshName.includes('emblem') ||
      meshName.includes('text') ||
      meshName.includes('carrera') ||
      meshName.includes('porsche') ||
      meshName.includes('911')
    ) {
      obj.visible = false;
      return;
    }

    // 2. Replace license plate with custom LUMAIRAM plate
    if (matName.includes('license')) {
      obj.material = plateMat;
      return;
    }

    // 3. Apply Pixar expressive eyes directly onto the real curved GLB windshield!
    if (meshName.includes('windshield')) {
      windshieldMeshes.push(obj);
      if (matName.includes('window') || matName.includes('glass') || !windshieldApplied) {
        applyPlanarFrontUvs(obj);
        obj.material = windshieldMat;
        windshieldApplied = true;
      }
      return;
    }

    // 4. Bind body paint ('paint' & 'coat' clearcoat shell) to our dynamic Forza liquid-metal material
    if (matName === 'paint' || matName === 'coat') {
      obj.material = paintMat;
      return;
    }

    // 5. Queue real GLB light assemblies for exact 3D per-zone triangle splitting!
    if (/bumper_front\.?001_2/i.test(obj.name) || /bumper_front\.?009_0/i.test(obj.name)) {
      meshesToSplit.push({ obj, kind: 'frontTurn' });
      return;
    }
    if (/plane\.?001_0/i.test(obj.name)) {
      meshesToSplit.push({ obj, kind: 'rearTail' });
      return;
    }

    // 6. Enhance headlights, rear center light bar, glass, and chrome
    if (mat && typeof mat.clone === 'function') {
      const clonedMat = mat.clone();
      if (/bumper_front\.?004_1/i.test(obj.name) || matName.includes('lights')) {
        // Real Front Oval Projector Headlights (pure LED xenon white)
        clonedMat.emissive = new THREE.Color('#f0f9ff');
        clonedMat.emissiveIntensity = 0.45;
        lightZones.headlights.push(clonedMat);
      } else if (/boot\.?003_0/i.test(obj.name)) {
        // Real Rear Full-Width Center Light Bar: clear baked tex_shiny lettering map/alphaMap/emissiveMap
        // AND strip lower lettering quads (y < 0.805) so ONLY the pure crystal ruby-red lightbar remains!
        stripRearCenterLettering(obj, group, 0.805);
        clonedMat.map = null;
        clonedMat.alphaMap = null;
        clonedMat.emissiveMap = null;
        clonedMat.color = new THREE.Color('#991b1b');
        clonedMat.metalness = 0.35;
        clonedMat.roughness = 0.14;
        clonedMat.emissive = new THREE.Color('#ff1128');
        clonedMat.emissiveIntensity = 1.05;
        clonedMat.needsUpdate = true;
        lightZones.rearCenterBrake.push(clonedMat);
      } else if (matName.includes('window')) {
        // Realistic smoked sports-car cabin glass: reflects HDR sky while revealing the 3D interior & driver inside!
        clonedMat.color = new THREE.Color('#1e293b');
        clonedMat.roughness = 0.05;
        clonedMat.metalness = 0.25;
        clonedMat.envMapIntensity = 2.2;
        clonedMat.transparent = true;
        clonedMat.opacity = 0.44;
        clonedMat.depthWrite = false;
      } else if (matName.includes('glass')) {
        clonedMat.roughness = 0.06;
        clonedMat.metalness = 0.2;
        clonedMat.envMapIntensity = 2.0;
      } else if (matName.includes('material.001')) {
        // Metallic carbon-ceramic brake rotor inside all 4 GLB wheels (heats up incandescent orange on braking!)
        clonedMat.color = new THREE.Color('#cbd5e1');
        clonedMat.metalness = 0.85;
        clonedMat.roughness = 0.24;
        clonedMat.envMapIntensity = 1.8;
        clonedMat.emissive = new THREE.Color('#000000');
        clonedMat.emissiveIntensity = 0;
        lightZones.brakeRotors.push(clonedMat);
      } else if (matName.includes('silver') || matName.includes('tex_shiny') || matName.includes('chrome') || matName.includes('metal') || matName.includes('logo') || matName.includes('badge')) {
        stripRearCenterLettering(obj, group);
        clonedMat.metalness = 0.85;
        clonedMat.roughness = 0.22;
        clonedMat.envMapIntensity = 1.65;
        if (/cylinder/i.test(obj.name || '') || /wheel/i.test(obj.name || '')) {
          lightZones.wheelRims.push(clonedMat);
        }
      } else if (!matName.includes('paint') && !matName.includes('glass') && !matName.includes('light') && !matName.includes('red') && !matName.includes('tire') && !matName.includes('rubber')) {
        // Also strip any residual rear-center emblem lettering on unlabeled trim/plastic sub-meshes
        stripRearCenterLettering(obj, group);
      }
      obj.material = clonedMat;
    }
  });

  // Execute exact triangle splits outside traverse so we don't mutate scene graph while iterating!
  for (const { obj, kind } of meshesToSplit) {
    if (kind === 'frontTurn') {
      // Driver's LEFT is +X, Driver's RIGHT is -X (since nose faces +Z)
      const mats = splitLightMeshIntoZones(obj, group, invGroup, (cx) => (cx >= 0 ? 'left' : 'right'));
      if (mats.left) {
        mats.left.emissive = new THREE.Color('#e2e8f0');
        mats.left.emissiveIntensity = 1.1;
        lightZones.frontLeftTurn.push(mats.left);
      }
      if (mats.right) {
        mats.right.emissive = new THREE.Color('#e2e8f0');
        mats.right.emissiveIntensity = 1.1;
        lightZones.frontRightTurn.push(mats.right);
      }
    } else if (kind === 'rearTail') {
      // Split real curved rear taillight housings into:
      // - Outer corner amber turn signals (left/right)
      // - Lower-inner crisp white reverse lenses
      // - Main ruby-red brake/tail light clusters
      const mats = splitLightMeshIntoZones(obj, group, invGroup, (cx, cy, _cz, bounds) => {
        const maxAbsX = Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x), 0.1);
        const absX = Math.abs(cx);
        const midY = bounds.min.y + (bounds.max.y - bounds.min.y) * 0.44;
        if (absX >= maxAbsX * 0.74) {
          return cx >= 0 ? 'rearLeftTurn' : 'rearRightTurn';
        }
        if (cy < midY && absX < maxAbsX * 0.66) {
          return 'rearReverse';
        }
        return 'rearBrake';
      });
      if (mats.rearBrake) {
        mats.rearBrake.roughness = 0.14;
        mats.rearBrake.metalness = 0.3;
        mats.rearBrake.emissive = new THREE.Color('#ff1128');
        mats.rearBrake.emissiveIntensity = 1.15;
        lightZones.rearBrake.push(mats.rearBrake);
      }
      if (mats.rearLeftTurn) {
        mats.rearLeftTurn.roughness = 0.14;
        mats.rearLeftTurn.metalness = 0.3;
        mats.rearLeftTurn.emissive = new THREE.Color('#ff1128');
        mats.rearLeftTurn.emissiveIntensity = 0.9;
        lightZones.rearLeftTurn.push(mats.rearLeftTurn);
      }
      if (mats.rearRightTurn) {
        mats.rearRightTurn.roughness = 0.14;
        mats.rearRightTurn.metalness = 0.3;
        mats.rearRightTurn.emissive = new THREE.Color('#ff1128');
        mats.rearRightTurn.emissiveIntensity = 0.9;
        lightZones.rearRightTurn.push(mats.rearRightTurn);
      }
      if (mats.rearReverse) {
        mats.rearReverse.roughness = 0.14;
        mats.rearReverse.metalness = 0.25;
        mats.rearReverse.emissive = new THREE.Color('#ffffff');
        mats.rearReverse.emissiveIntensity = 0.0;
        lightZones.rearReverse.push(mats.rearReverse);
      }
    }
  }

  // Mount our original golden-black LUMAIRAM shield crest CONFORMED 100% TO THE CURVED HOOD via Raycaster!
  // Every vertex of the 6x6 shield grid is projected directly onto the real 3D hood surface (+2.5mm normal offset)
  // so ZERO edge ever floats or clips into the curved nose from any close-up angle!
  if (crestTexture) {
    group.updateMatrixWorld(true);
    const bodyPaintMeshes = [];
    group.traverse((obj) => {
      if (obj.isMesh && obj.material === paintMat) bodyPaintMeshes.push(obj);
    });
    const crestGeo = new THREE.PlaneGeometry(0.115, 0.138, 6, 6);
    crestGeo.rotateX(-Math.PI / 2); // lay flat in XZ before raycasting down onto hood
    const pos = crestGeo.attributes.position;
    const raycaster = new THREE.Raycaster();
    const downDir = new THREE.Vector3(0, -1, 0);
    const origin = new THREE.Vector3();
    const invGroupMat = group.matrixWorld.clone().invert();
    const hitLocal = new THREE.Vector3();
    const centerZ = 1.945;

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i) + centerZ;
      origin.set(lx, 1.35, lz).applyMatrix4(group.matrixWorld);
      raycaster.set(origin, downDir);
      const hits = raycaster.intersectObjects(bodyPaintMeshes, false);
      if (hits.length > 0) {
        hitLocal.copy(hits[0].point).applyMatrix4(invGroupMat);
        pos.setXYZ(i, hitLocal.x, hitLocal.y + 0.0035, hitLocal.z);
      } else {
        pos.setXYZ(i, lx, 0.585, lz);
      }
    }
    pos.needsUpdate = true;
    crestGeo.computeVertexNormals();

    const crestMesh = new THREE.Mesh(
      crestGeo,
      new THREE.MeshPhysicalMaterial({
        map: crestTexture,
        transparent: true,
        roughness: 0.22,
        metalness: 0.58,
        clearcoat: 1.0,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    group.add(crestMesh);
  }

  // Mount signature Luma701 GT-RS Active Carbon-Fiber Swan-Neck Rear Spoiler!
  const spoilerWingGroup = new THREE.Group();
  spoilerWingGroup.name = 'luma701-gt-rs-spoiler';

  const carbonWingMat = new THREE.MeshPhysicalMaterial({
    color: '#141820',
    roughness: 0.26,
    metalness: 0.42,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
  });
  const pylonMat = new THREE.MeshStandardMaterial({
    color: '#1f2430',
    roughness: 0.34,
    metalness: 0.84,
  });
  const endplateAccentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.35,
    metalness: 0.4,
    emissive: new THREE.Color(accentColor),
    emissiveIntensity: 0.12,
  });
  accentMaterials.push(endplateAccentMat);

  // Dual CNC-machined GT-RS Uprights bolted cleanly onto the silver rear decklid and sweeping
  // directly into the underside of the airfoil blade at z = -1.66, y = 1.00 (ZERO forward-protruding hooks!)
  const pylonShape = new THREE.Shape();
  // Note: rotateY(Math.PI / 2) maps shape +x -> car -z (backward toward tail)
  pylonShape.moveTo(0.0, -0.04);
  pylonShape.lineTo(0.20, -0.04);
  pylonShape.lineTo(0.26, 0.255);
  pylonShape.lineTo(0.12, 0.255);
  pylonShape.quadraticCurveTo(0.06, 0.12, 0.0, -0.04);
  pylonShape.closePath();
  const pylonGeo = new THREE.ExtrudeGeometry(pylonShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  pylonGeo.rotateY(Math.PI / 2);
  for (const sx of [-0.36, 0.36]) {
    const pylon = new THREE.Mesh(pylonGeo, pylonMat);
    pylon.position.set(sx - 0.012, 0.745, -1.48);
    pylon.castShadow = true;
    spoilerWingGroup.add(pylon);
  }

  // Active Aero Airfoil Blade Pivot (flattens in Nitro DRS, pitches up as Active Airbrake on hard braking!)
  const spoilerBladePivot = new THREE.Group();
  spoilerBladePivot.position.set(0, 1.0, -1.66);
  spoilerWingGroup.add(spoilerBladePivot);

  // Sculpted NACA-style curved GT-RS airfoil profile
  const foilShape = new THREE.Shape();
  foilShape.moveTo(-0.15, 0.010);
  foilShape.quadraticCurveTo(-0.03, 0.028, 0.13, 0.016);
  foilShape.lineTo(0.15, 0.001);
  foilShape.quadraticCurveTo(0.0, -0.014, -0.15, -0.002);
  foilShape.closePath();

  const wingSpan = 1.56;
  const wingGeo = new THREE.ExtrudeGeometry(foilShape, {
    depth: wingSpan,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 3,
  });
  wingGeo.rotateY(Math.PI / 2);
  wingGeo.translate(-wingSpan * 0.5, 0, 0);
  const mainWingMesh = new THREE.Mesh(wingGeo, carbonWingMat);
  mainWingMesh.castShadow = true;
  mainWingMesh.receiveShadow = true;
  spoilerBladePivot.add(mainWingMesh);

  // Sleek proportional aerodynamic GT-RS endplates with matching livery accent racing stripe!
  const endplateShape = new THREE.Shape();
  endplateShape.moveTo(-0.17, -0.044);
  endplateShape.lineTo(0.16, -0.024);
  endplateShape.lineTo(0.18, 0.042);
  endplateShape.lineTo(-0.14, 0.056);
  endplateShape.closePath();
  const endplateGeo = new THREE.ExtrudeGeometry(endplateShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  endplateGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    const ep = new THREE.Mesh(endplateGeo, carbonWingMat);
    ep.position.set(side * (wingSpan * 0.5 + 0.005) - 0.006, 0.0, 0);
    ep.castShadow = true;
    spoilerBladePivot.add(ep);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.014, 0.26), endplateAccentMat);
    stripe.position.set(side * (wingSpan * 0.5 + 0.014), 0.004, 0.0);
    spoilerBladePivot.add(stripe);
  }

  group.add(spoilerWingGroup);

  // Split combined axle meshes into 4 independent spinning & steering wheels!
  const { wheelSpins, frontPivots } = rigIndependentWheels(group);

  // Extract the exact rear-facing glass triangles inside the real GLB exterior side-mirror housings
  // (0.78 < |x| < 1.18, 0.72 < y < 1.04, 0.05 < z < 0.68, normal.z < -0.50) and project live left/right-lane UVs
  // onto a flush -2.5mm overlay mesh so BOTH exterior side mirrors show crystal-clear 60 FPS rear reflections!
  let liveSideMirrorOverlay = null;
  function bindLiveMirrorTexture(mirrorTex) {
    if (!mirrorTex) return false;
    if (liveSideMirrorOverlay) {
      liveSideMirrorOverlay.material.map = mirrorTex;
      liveSideMirrorOverlay.material.needsUpdate = true;
      return true;
    }

    group.updateMatrixWorld(true);
    const invCar = group.matrixWorld.clone().invert();
    const v0 = new THREE.Vector3();
    const v1 = new THREE.Vector3();
    const v2 = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const nrm = new THREE.Vector3();

    const leftTris = [];
    const rightTris = [];
    let lMinX = Infinity, lMaxX = -Infinity, lMinY = Infinity, lMaxY = -Infinity;
    let rMinX = Infinity, rMaxX = -Infinity, rMinY = Infinity, rMaxY = -Infinity;

    group.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry?.attributes?.position) return;
      if (/cylinder|wheel|spoiler|luma701-live-side-mirrors/i.test(obj.name || '')) return;
      const geo = obj.geometry;
      const pos = geo.attributes.position;
      obj.updateMatrixWorld(true);
      const toCar = new THREE.Matrix4().multiplyMatrices(invCar, obj.matrixWorld);
      const srcIdx = geo.index ? geo.index.array : null;
      const triCount = srcIdx ? Math.floor(srcIdx.length / 3) : Math.floor(pos.count / 3);

      for (let t = 0; t < triCount; t++) {
        const i0 = srcIdx ? srcIdx[t * 3] : t * 3;
        const i1 = srcIdx ? srcIdx[t * 3 + 1] : t * 3 + 1;
        const i2 = srcIdx ? srcIdx[t * 3 + 2] : t * 3 + 2;
        v0.fromBufferAttribute(pos, i0).applyMatrix4(toCar);
        v1.fromBufferAttribute(pos, i1).applyMatrix4(toCar);
        v2.fromBufferAttribute(pos, i2).applyMatrix4(toCar);

        const cx = (v0.x + v1.x + v2.x) / 3;
        const cy = (v0.y + v1.y + v2.y) / 3;
        const cz = (v0.z + v1.z + v2.z) / 3;
        const absX = Math.abs(cx);
        if (absX < 0.78 || absX > 1.18 || cy < 0.72 || cy > 1.04 || cz < 0.05 || cz > 0.68) continue;

        e1.subVectors(v1, v0);
        e2.subVectors(v2, v0);
        nrm.crossVectors(e1, e2);
        if (nrm.lengthSq() < 1e-12) continue;
        nrm.normalize();
        // Only keep true rear-facing mirror glass triangles facing back toward the driver (-Z)
        if (nrm.z > -0.50) continue;

        const tri = [v0.clone(), v1.clone(), v2.clone(), nrm.clone()];
        if (cx >= 0) {
          leftTris.push(tri);
          for (let k = 0; k < 3; k++) {
            const p = tri[k];
            if (p.x < lMinX) lMinX = p.x;
            if (p.x > lMaxX) lMaxX = p.x;
            if (p.y < lMinY) lMinY = p.y;
            if (p.y > lMaxY) lMaxY = p.y;
          }
        } else {
          rightTris.push(tri);
          for (let k = 0; k < 3; k++) {
            const p = tri[k];
            if (p.x < rMinX) rMinX = p.x;
            if (p.x > rMaxX) rMaxX = p.x;
            if (p.y < rMinY) rMinY = p.y;
            if (p.y > rMaxY) rMaxY = p.y;
          }
        }
      }
    });

    if (leftTris.length === 0 && rightTris.length === 0) return false;

    const lSpanX = Math.max(0.001, lMaxX - lMinX);
    const lSpanY = Math.max(0.001, lMaxY - lMinY);
    const rSpanX = Math.max(0.001, rMaxX - rMinX);
    const rSpanY = Math.max(0.001, rMaxY - rMinY);

    const outPos = [];
    const outNorm = [];
    const outUv = [];

    const pushTris = (tris, isLeft) => {
      for (const [p0, p1, p2, n] of tris) {
        const pts = [p0, p1, p2];
        for (let k = 0; k < 3; k++) {
          const p = pts[k];
          // Offset 2.5mm backward along -Z to guarantee zero z-fighting against the mirror backing
          outPos.push(p.x, p.y, p.z - 0.0025);
          outNorm.push(n.x, n.y, n.z);
          if (isLeft) {
            const nx = (p.x - lMinX) / lSpanX;
            const ny = (p.y - lMinY) / lSpanY;
            outUv.push(0.56 + nx * 0.42, 0.08 + ny * 0.84);
          } else {
            const nx = (p.x - rMinX) / rSpanX;
            const ny = (p.y - rMinY) / rSpanY;
            outUv.push(0.02 + nx * 0.42, 0.08 + ny * 0.84);
          }
        }
      }
    };
    pushTris(leftTris, true);
    pushTris(rightTris, false);

    const mirrorGeo = new THREE.BufferGeometry();
    mirrorGeo.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
    mirrorGeo.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
    mirrorGeo.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));

    const liveSideMirrorMat = new THREE.MeshBasicMaterial({
      map: mirrorTex,
      color: '#eef5fc',
      side: THREE.DoubleSide,
    });
    liveSideMirrorOverlay = new THREE.Mesh(mirrorGeo, liveSideMirrorMat);
    liveSideMirrorOverlay.name = 'luma701-live-side-mirrors';
    group.add(liveSideMirrorOverlay);
    return true;
  }

  return {
    group,
    lightZones,
    windshieldMeshes,
    spoilerBladePivot,
    tailMaterials: [...lightZones.rearBrake, ...lightZones.rearCenterBrake],
    frontLightMaterials: lightZones.headlights,
    wheelSpins,
    frontPivots,
    bindLiveMirrorTexture,
    setAccent: (hex) => {
      for (const m of accentMaterials) {
        m.color.set(hex);
        if (m.emissive) m.emissive.set(hex);
      }
    },
  };
}
