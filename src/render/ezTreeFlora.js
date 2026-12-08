import * as THREE from 'three';

/**
 * Photorealistic GPU-instanced multi-species 3D forest powered by
 * `@dgreenheck/ez-tree` (MIT License, Dan Greenheck).
 * Generates 1 master branching tree template per species (Pine, Oak, Ash,
 * Golden Ipê, Pink Sakura, Bush) and renders all placements via InstancedMesh
 * (only ~12 draw calls for the entire valley forest!).
 */

const SPECIES_CONFIG = {
  pine: { preset: 'Pine Small', targetHeight: 15.0, seed: 4201, leafTint: null },
  oak: { preset: 'Oak Small', targetHeight: 11.8, seed: 7319, leafTint: null },
  ash: { preset: 'Ash Small', targetHeight: 12.4, seed: 5183, leafTint: null },
  ipe: { preset: 'Aspen Small', targetHeight: 11.2, seed: 9103, leafTint: '#facc15' },
  sakura: { preset: 'Aspen Small', targetHeight: 10.8, seed: 6247, leafTint: '#f9a8d4' },
  bush: { preset: 'Bush 1', targetHeight: 2.8, seed: 3011, leafTint: null },
};

/**
 * Builds an instanced EZ-Tree forest Group from placement records:
 * `[{ x, y, z, scale, rotY, species }]`.
 */
export async function buildEzTreeForest(placements) {
  const { Tree } = await import('@dgreenheck/ez-tree');

  // Bucket placements by species
  const bySpecies = new Map();
  for (const p of placements) {
    if (!SPECIES_CONFIG[p.species]) continue;
    if (!bySpecies.has(p.species)) bySpecies.set(p.species, []);
    bySpecies.get(p.species).push(p);
  }

  const forestGroup = new THREE.Group();
  const dummy = new THREE.Object3D();

  for (const [species, list] of bySpecies.entries()) {
    if (list.length === 0) continue;
    const cfg = SPECIES_CONFIG[species];

    const tree = new Tree();
    tree.loadPreset(cfg.preset);
    tree.options.seed = cfg.seed;
    // Fuller, lusher sunlit leaf clusters while keeping GPU instancing fast (40+ FPS!)
    if (tree.options.leaves) {
      if (typeof tree.options.leaves.count === 'number') {
        tree.options.leaves.count = Math.min(tree.options.leaves.count, 24);
      }
      if (typeof tree.options.leaves.size === 'number') {
        tree.options.leaves.size *= 1.42;
      }
    }
    tree.generate();
    tree.updateMatrixWorld(true);

    // Measure template height so every species scales cleanly to real-world proportions
    const box = new THREE.Box3().setFromObject(tree);
    const rawHeight = Math.max(0.1, box.max.y - box.min.y);
    const normScale = cfg.targetHeight / rawHeight;
    const baseYOffset = -box.min.y * normScale;

    // Collect child meshes (branches + leaves) and turn each into a single GPU InstancedMesh
    const parts = [];
    tree.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry || !obj.material) return;
      const geo = obj.geometry.clone();
      geo.scale(normScale, normScale, normScale);
      geo.translate(0, baseYOffset, 0);

      const mat = Array.isArray(obj.material)
        ? obj.material.map((m) => m.clone())
        : obj.material.clone();

      const isLeaf = obj === tree.leavesMesh || /leaf|leaves/i.test(obj.name || '');
      if (isLeaf && !Array.isArray(mat)) {
        if (cfg.leafTint) {
          mat.color = new THREE.Color(cfg.leafTint);
          mat.emissive = new THREE.Color(cfg.leafTint);
          mat.emissiveIntensity = 0.28;
        } else {
          // Subtle sunlit foliage subsurface-scattering lift so canopies look lush & vibrant
          mat.emissive = new THREE.Color('#1d4d26');
          mat.emissiveIntensity = 0.26;
        }
        mat.alphaTest = 0.36;
        mat.side = THREE.DoubleSide;
      }

      parts.push({ geo, mat, castShadow: !isLeaf || species !== 'bush' });
    });

    for (const part of parts) {
      const inst = new THREE.InstancedMesh(part.geo, part.mat, list.length);
      inst.castShadow = part.castShadow;
      inst.receiveShadow = true;

      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      forestGroup.add(inst);
    }
  }

  return forestGroup;
}
