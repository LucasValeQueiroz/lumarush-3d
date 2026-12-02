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
const DRACO_DECODER_PATH = 'https://unpkg.com/three@0.170.0/examples/jsm/libs/draco/gltf/';

let cachedTemplatePromise = null;

function loadGt911Template() {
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
 * Clones and customizes the GT 911 GLB for a single car instance.
 * Returns `{ group, tailMaterials, setAccent }`.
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

  const plateTex = createLumairamPlateTexture();
  const plateMat = new THREE.MeshStandardMaterial({
    map: plateTex,
    roughness: 0.35,
    metalness: 0.2,
  });

  const tailMaterials = [];
  const accentMaterials = [];
  let windshieldApplied = false;

  group.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const mat = obj.material;
    const matName = (mat && mat.name ? mat.name : '').toLowerCase();
    const meshName = (obj.name || '').toLowerCase();

    // 1. Hide any original trademark logo/emblem meshes (100% copyright-safe!)
    if (matName.includes('logo')) {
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
      // Only map eyes onto the outer/glass windshield mesh (window/glass material)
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

    // 5. Enhance glass, chrome, lights, and rubber for Forza Ultra clarity
    if (mat && typeof mat.clone === 'function') {
      const clonedMat = mat.clone();
      if (matName.includes('lights')) {
        clonedMat.emissive = new THREE.Color('#ff1e38');
        clonedMat.emissiveIntensity = 0.75;
        tailMaterials.push(clonedMat);
      } else if (matName.includes('window') || matName.includes('glass')) {
        clonedMat.roughness = 0.06;
        clonedMat.metalness = 0.2;
        clonedMat.envMapIntensity = 2.0;
      } else if (matName.includes('silver') || matName.includes('tex_shiny')) {
        clonedMat.metalness = 0.85;
        clonedMat.roughness = 0.22;
        clonedMat.envMapIntensity = 1.65;
      }
      obj.material = clonedMat;
    }
  });

  // Mount our original golden-black LUMAIRAM shield crest cleanly on the front nose
  if (crestTexture) {
    const crestMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.17),
      new THREE.MeshPhysicalMaterial({
        map: crestTexture,
        transparent: true,
        roughness: 0.22,
        metalness: 0.58,
        clearcoat: 1.0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    );
    crestMesh.position.set(0, 0.615, 2.02);
    crestMesh.rotation.x = -1.24;
    group.add(crestMesh);
  }

  return {
    group,
    tailMaterials,
    setAccent: (hex) => {
      for (const m of accentMaterials) m.color.set(hex);
    },
  };
}
