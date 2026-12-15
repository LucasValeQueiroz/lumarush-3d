import * as THREE from 'three';

/**
 * Photorealistic GPU-instanced multi-species 3D forest powered by
 * `@dgreenheck/ez-tree` (MIT License, Dan Greenheck).
 * Generates 1 master branching tree template per species (Pine, Oak, Ash,
 * Golden Ipê, Pink Sakura, Bush) and renders all placements via InstancedMesh
 * (only ~12 draw calls for the entire valley forest!).
 */

const SPECIES_CONFIG = {
  pine: { preset: 'Pine Medium', targetHeight: 17.5, seed: 4201, leafTint: '#3f7d3c', emissive: '#1b4720' },
  oak: { preset: 'Oak Medium', targetHeight: 13.5, seed: 7319, leafTint: '#4d963e', emissive: '#225426' },
  ash: { preset: 'Ash Medium', targetHeight: 14.0, seed: 5183, leafTint: '#59a642', emissive: '#265c29' },
  ipe: { preset: 'Aspen Medium', targetHeight: 12.6, seed: 9103, leafTint: '#facc15', emissive: '#ca8a04' },
  sakura: { preset: 'Aspen Medium', targetHeight: 12.2, seed: 6247, leafTint: '#f9a8d4', emissive: '#db2777' },
  bush: { preset: 'Bush 2', targetHeight: 3.1, seed: 3011, leafTint: '#48963c', emissive: '#1e4d23' },
};

/**
 * Builds an instanced EZ-Tree forest Group from placement records:
 * `[{ x, y, z, scale, rotY, species }]`.
 */
export async function buildEzTreeForest(placements, options = {}) {
  const isMobile = Boolean(options.isMobile);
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
    // Dense, lush, sunlit full canopies while keeping GPU instancing blazing fast!
    if (tree.options.leaves) {
      if (typeof tree.options.leaves.count === 'number') {
        tree.options.leaves.count = isMobile
          ? Math.min(18, Math.max(tree.options.leaves.count, 14))
          : Math.min(36, Math.max(tree.options.leaves.count, 26));
      }
      if (typeof tree.options.leaves.size === 'number') {
        tree.options.leaves.size *= isMobile ? 1.32 : 1.65;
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
        mat.color = new THREE.Color(cfg.leafTint);
        mat.emissive = new THREE.Color(cfg.emissive);
        mat.emissiveIntensity = species === 'ipe' || species === 'sakura' ? 0.36 : 0.28;
        mat.roughness = 0.72;
        mat.alphaTest = 0.32;
        mat.side = THREE.DoubleSide;
      }

      parts.push({ geo, mat, castShadow: !isLeaf || species !== 'bush' });
    });

    for (const part of parts) {
      const inst = new THREE.InstancedMesh(part.geo, part.mat, list.length);
      inst.castShadow = !isMobile && part.castShadow;
      inst.receiveShadow = !isMobile;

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
