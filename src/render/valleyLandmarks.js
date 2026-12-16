import * as THREE from 'three';
import { batchStaticGroupByMaterial, freezeStaticHierarchy } from './staticBatcher.js';

/**
 * AAA Forza Horizon / F1-grade valley landmarks for Sunny Valley:
 * 1. Architectural motorsport grandstand with cantilevered steel canopy,
 *    6 concrete tiers, bucket seats, LUMAIRAM GP fascia, waving festival flags,
 *    and ~130 GPU-instanced animated cheering spectators (Mexican wave + arms!).
 * 2. Authentic Dutch/Alpine stone-and-timber windmill with cobblestone masonry
 *    plinth, wrap-around timber balcony, whitewashed stucco tower, mullioned
 *    windows, bell-shaped shingled LatheGeometry cap, and 4 wooden lattice
 *    sails with woven linen canvas.
 */

function createGrandstandFasciaTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  // Carbon-slate motorsport background
  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1e293b');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 160);

  // Crimson & gold racing stripes
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 1024, 16);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 16, 1024, 6);
  ctx.fillRect(0, 144, 1024, 16);

  // Checkered end blocks
  const sq = 22;
  for (let side = 0; side < 2; side++) {
    const startX = side === 0 ? 18 : 1024 - 18 - sq * 3;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
        ctx.fillRect(startX + c * sq, 28 + r * sq, sq, sq);
      }
    }
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LUMAIRAM GP', 512, 74);

  ctx.fillStyle = '#fde047';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText('ARQUIBANCADA PRINCIPAL • VALE ENSOLARADO', 512, 122);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createStoneMasonryTexture() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Mortar bed
  ctx.fillStyle = '#7c756c';
  ctx.fillRect(0, 0, w, h);

  const rows = 8;
  const rowH = h / rows;
  const stonePalette = ['#8f877b', '#7a746b', '#9e9587', '#6d6861', '#a99f8f'];

  for (let r = 0; r < rows; r++) {
    const cols = 4 + (r % 2);
    const colW = w / cols;
    const offset = (r % 2) * (colW * 0.45);
    for (let c = -1; c <= cols; c++) {
      const idx = Math.abs(r * 7 + c * 13) % stonePalette.length;
      const sx = c * colW + offset + 2;
      const sy = r * rowH + 2;
      ctx.fillStyle = stonePalette[idx];
      ctx.fillRect(sx, sy, colW - 4, rowH - 4);

      // Subtle bevel highlight & underside shadow
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(sx, sy, colW - 4, 3);
      ctx.fillStyle = 'rgba(15,23,42,0.22)';
      ctx.fillRect(sx, sy + rowH - 7, colW - 4, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStuccoPlasterTexture() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#f5efe6');
  grad.addColorStop(0.75, '#efe6d8');
  grad.addColorStop(1, '#d8cbb8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle organic plaster speckle
  for (let i = 0; i < 1600; i++) {
    const x = (i * 53) % w;
    const y = (i * 97) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(120,100,80,0.07)' : 'rgba(255,255,255,0.09)';
    ctx.fillRect(x, y, 3, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoofShingleTexture() {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#5c261d';
  ctx.fillRect(0, 0, w, h);

  const rows = 12;
  const rowH = h / rows;
  const tones = ['#7c2d1e', '#6b2519', '#8a3524', '#5c1f15'];
  for (let r = 0; r < rows; r++) {
    const cols = 10;
    const colW = w / cols;
    const off = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      ctx.fillStyle = tones[Math.abs(r * 5 + c * 3) % tones.length];
      ctx.fillRect(c * colW + off + 1, r * rowH + 1, colW - 2, rowH - 2);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(c * colW + off + 1, (r + 1) * rowH - 3, colW - 2, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSailCanvasTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f6eedc';
  ctx.fillRect(0, 0, 128, 256);

  // Subtle woven linen grid & stitched seams
  ctx.strokeStyle = 'rgba(138, 108, 72, 0.25)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 26) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y);
    ctx.stroke();
  }
  for (let x = 0; x < 128; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  // Warm weathered border
  ctx.strokeStyle = '#9a6b3e';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 122, 250);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds an F1 / Forza Horizon architectural main grandstand with ~130
 * GPU-instanced animated cheering spectators and waving festival flags.
 */
export function buildProGrandstand() {
  const stand = new THREE.Group();

  const concreteMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.88 });
  const darkConcreteMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.9 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.78, roughness: 0.34 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.65, roughness: 0.42 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.36, metalness: 0.12 });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35, metalness: 0.2 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#fef9c3',
    emissiveIntensity: 1.4,
  });

  const width = 32;
  const rows = 6;
  const tierH = 0.82;
  const tierD = 1.45;

  // 1. Structural concrete plinth + 6 stepped seating tiers
  const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(width + 1.2, 1.4, rows * tierD + 2.6), darkConcreteMat);
  basePlinth.position.set(0, 0.35, -rows * tierD * 0.45);
  basePlinth.receiveShadow = true;
  stand.add(basePlinth);

  for (let r = 0; r < rows; r++) {
    const tier = new THREE.Mesh(new THREE.BoxGeometry(width, tierH + 0.12, tierD + 0.25), concreteMat);
    tier.position.set(0, 1.05 + r * tierH, -r * tierD);
    tier.castShadow = true;
    tier.receiveShadow = true;
    stand.add(tier);
  }

  // Rear concrete windbreak wall + side cheeks
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(width + 0.8, rows * tierH + 2.8, 0.55), concreteMat);
  backWall.position.set(0, (rows * tierH + 2.8) * 0.5 + 0.4, -(rows - 0.35) * tierD);
  backWall.castShadow = true;
  stand.add(backWall);

  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, rows * tierH + 1.4, rows * tierD + 1.4), concreteMat);
    sideWall.position.set(side * (width * 0.5 + 0.2), (rows * tierH) * 0.5 + 0.6, -rows * tierD * 0.45);
    sideWall.castShadow = true;
    stand.add(sideWall);
  }

  // 2. Front parapet wall with LUMAIRAM GP motorsport sponsor fascia + safety handrail
  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 1.55, 0.42), darkSteelMat);
  frontWall.position.set(0, 1.35, 1.05);
  frontWall.castShadow = true;
  stand.add(frontWall);

  const fasciaMat = new THREE.MeshStandardMaterial({
    map: createGrandstandFasciaTexture(),
    roughness: 0.35,
    metalness: 0.15,
  });
  const fasciaBoard = new THREE.Mesh(new THREE.PlaneGeometry(width, 1.48), fasciaMat);
  fasciaBoard.position.set(0, 1.38, 1.28);
  stand.add(fasciaBoard);

  const handrail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.08, 0.08), steelMat);
  handrail.position.set(0, 2.28, 1.05);
  stand.add(handrail);

  // 3. Central stairways with yellow safety nosing
  for (const stairX of [-6.2, 6.2]) {
    for (let r = 0; r < rows; r++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, tierD), goldMat);
      step.position.set(stairX, 1.52 + r * tierH, -r * tierD);
      stand.add(step);
    }
  }

  // 4. Cantilevered F1 steel canopy roof + angled H-columns + truss ribs + floodlights
  const roofY = 9.4;
  const colPositions = [-14.5, -7.25, 0, 7.25, 14.5];
  for (const cx of colPositions) {
    // Rear vertical steel H-column
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.36, 9.6, 0.42), steelMat);
    col.position.set(cx, 4.8, -(rows - 0.15) * tierD);
    col.castShadow = true;
    stand.add(col);

    // Cantilevered overhead truss beam extending out over all 6 rows
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, rows * tierD + 3.8), darkSteelMat);
    beam.position.set(cx, roofY - 0.25, -rows * tierD * 0.42 + 0.35);
    beam.rotation.x = 0.09;
    beam.castShadow = true;
    stand.add(beam);

    // Diagonal tension tie brace
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 4.4), steelMat);
    brace.position.set(cx, 7.6, -(rows - 1.3) * tierD);
    brace.rotation.x = -0.62;
    stand.add(brace);
  }

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(width + 2.4, 0.28, rows * tierD + 4.0), canopyMat);
  canopy.position.set(0, roofY + 0.1, -rows * tierD * 0.42 + 0.35);
  canopy.rotation.x = 0.09;
  canopy.castShadow = true;
  stand.add(canopy);

  // Crimson & gold front roof valance
  const valance = new THREE.Mesh(new THREE.BoxGeometry(width + 2.5, 0.62, 0.22), crimsonMat);
  valance.position.set(0, roofY - 0.52, 2.05);
  stand.add(valance);
  const valanceTrim = new THREE.Mesh(new THREE.BoxGeometry(width + 2.55, 0.14, 0.25), goldMat);
  valanceTrim.position.set(0, roofY - 0.84, 2.05);
  stand.add(valanceTrim);

  // Overhead stadium LED floodlights
  for (const lx of [-11, -3.6, 3.6, 11]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 0.4), lampMat);
    pod.position.set(lx, roofY - 0.68, 1.45);
    stand.add(pod);
  }

  // 5. Waving Festival Flags along the canopy roof
  const flagColors = ['#ef4444', '#facc15', '#38bdf8', '#22c55e', '#f97316', '#a855f7'];
  const flags = [];
  const poleGeo = new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6);
  const flagGeo = new THREE.PlaneGeometry(1.45, 0.82, 4, 1);
  flagGeo.translate(0.725, 0, 0);

  for (let f = 0; f < 6; f++) {
    const fx = -13.5 + f * 5.4;
    const pole = new THREE.Mesh(poleGeo, steelMat);
    pole.position.set(fx, roofY + 1.0, 1.75);
    stand.add(pole);

    const flagMat = new THREE.MeshStandardMaterial({
      color: flagColors[f % flagColors.length],
      roughness: 0.55,
      side: THREE.DoubleSide,
    });
    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.position.set(fx, roofY + 1.85, 1.75);
    flagMesh.userData.noBatch = true;
    flagMesh.userData.dynamic = true;
    stand.add(flagMesh);
    flags.push({ mesh: flagMesh, phase: f * 0.95 });
  }

  // 6. GPU-Instanced Molded Stadium Seats + ~132 Animated Cheering Spectators!
  const seats = [];
  const spectators = [];
  const seatCols = 24;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < seatCols; c++) {
      const x = -14.4 + (c / (seatCols - 1)) * 28.8;
      // Leave clean space for the 2 central stairways
      if (Math.abs(x - -6.2) < 1.15 || Math.abs(x - 6.2) < 1.15) continue;
      const baseY = 1.5 + r * tierH;
      const baseZ = -r * tierD;
      seats.push({ x, y: baseY, z: baseZ, row: r });

      // ~90% stadium attendance for vibrant packed race-day feel
      const hash = Math.sin(r * 19.3 + c * 7.1) * 43758.5453;
      const frac = hash - Math.floor(hash);
      if (frac > 0.1) {
        spectators.push({
          x: x + (frac - 0.5) * 0.14,
          y: baseY,
          z: baseZ + 0.16,
          row: r,
          colNorm: c / (seatCols - 1),
          phase: frac * Math.PI * 2,
          cheerFreq: 3.4 + (frac * 2.2),
          heightScale: 0.88 + frac * 0.24,
          isStanding: frac > 0.68,
        });
      }
    }
  }

  // Instanced bucket seats (1 draw call)
  const seatGeo = new THREE.BoxGeometry(0.62, 0.56, 0.42);
  const seatMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.08 });
  const seatInst = new THREE.InstancedMesh(seatGeo, seatMat, seats.length);
  const dummy = new THREE.Object3D();
  const seatColA = new THREE.Color('#1d4ed8');
  const seatColB = new THREE.Color('#1e3a8a');
  seats.forEach((s, i) => {
    dummy.position.set(s.x, s.y + 0.26, s.z - 0.14);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    seatInst.setMatrixAt(i, dummy.matrix);
    seatInst.setColorAt(i, s.row % 2 === 0 ? seatColA : seatColB);
  });
  seatInst.instanceMatrix.needsUpdate = true;
  if (seatInst.instanceColor) seatInst.instanceColor.needsUpdate = true;
  stand.add(seatInst);

  // GPU-Instanced Spectators: Torsos + Heads + Raised Cheering Arms (3 draw calls total!)
  const count = spectators.length;
  const torsoGeo = new THREE.CapsuleGeometry(0.24, 0.42, 4, 8);
  const headGeo = new THREE.SphereGeometry(0.19, 8, 8);
  const armGeo = new THREE.CapsuleGeometry(0.075, 0.36, 3, 6);

  const fanMat = new THREE.MeshStandardMaterial({ roughness: 0.65 });
  const torsoInst = new THREE.InstancedMesh(torsoGeo, fanMat, count);
  const headInst = new THREE.InstancedMesh(headGeo, fanMat, count);
  const leftArmInst = new THREE.InstancedMesh(armGeo, fanMat, count);
  const rightArmInst = new THREE.InstancedMesh(armGeo, fanMat, count);

  const jerseyPalette = [
    '#ef4444', '#2563eb', '#facc15', '#10b981', '#f8fafc',
    '#f97316', '#8b5cf6', '#ec4899', '#0ea5e9', '#1e293b',
  ];
  const skinPalette = ['#f8d5b8', '#e8b896', '#c68c63', '#8d5524', '#f3c6a5'];
  const cTmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const jersey = jerseyPalette[(i * 7 + spectators[i].row * 3) % jerseyPalette.length];
    const skin = skinPalette[(i * 5 + spectators[i].row) % skinPalette.length];
    cTmp.set(jersey);
    torsoInst.setColorAt(i, cTmp);
    leftArmInst.setColorAt(i, cTmp);
    rightArmInst.setColorAt(i, cTmp);
    cTmp.set(skin);
    headInst.setColorAt(i, cTmp);
  }
  torsoInst.instanceColor.needsUpdate = true;
  headInst.instanceColor.needsUpdate = true;
  leftArmInst.instanceColor.needsUpdate = true;
  rightArmInst.instanceColor.needsUpdate = true;

  stand.add(torsoInst, headInst, leftArmInst, rightArmInst);

  function update(elapsed) {
    // Animate stadium flags waving in the alpine breeze
    for (const f of flags) {
      f.mesh.rotation.y = Math.sin(elapsed * 4.2 + f.phase) * 0.28 + 0.15;
      f.mesh.rotation.z = Math.cos(elapsed * 3.1 + f.phase) * 0.06;
    }

    // Animate ~130 cheering spectators with a rolling Mexican stadium wave + arm cheering!
    const wavePos = (elapsed * 0.45) % 1.4;
    for (let i = 0; i < count; i++) {
      const sp = spectators[i];
      const waveDist = Math.abs(sp.colNorm - wavePos);
      const waveBoost = waveDist < 0.22 ? Math.cos((waveDist / 0.22) * Math.PI * 0.5) : 0;
      const bounce =
        Math.abs(Math.sin(elapsed * sp.cheerFreq + sp.phase)) * (sp.isStanding ? 0.22 : 0.1) +
        waveBoost * 0.34;
      const baseH = sp.y + (sp.isStanding ? 0.58 : 0.42) + bounce;

      // Torso
      dummy.position.set(sp.x, baseH, sp.z);
      dummy.rotation.set(0, 0, Math.sin(elapsed * sp.cheerFreq + sp.phase) * 0.07);
      dummy.scale.set(1, sp.heightScale, 1);
      dummy.updateMatrix();
      torsoInst.setMatrixAt(i, dummy.matrix);

      // Head
      dummy.position.set(sp.x, baseH + 0.52 * sp.heightScale, sp.z);
      dummy.rotation.set(0, Math.sin(elapsed * 1.4 + sp.phase) * 0.22, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      headInst.setMatrixAt(i, dummy.matrix);

      // Cheering arms raised up!
      const armRaise = 0.55 + waveBoost * 1.15 + Math.sin(elapsed * (sp.cheerFreq + 1.5) + sp.phase) * 0.45;
      dummy.position.set(sp.x - 0.31, baseH + 0.24 + armRaise * 0.14, sp.z + 0.06);
      dummy.rotation.set(-0.35, 0, 0.35 + armRaise * 0.55);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      leftArmInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sp.x + 0.31, baseH + 0.24 + armRaise * 0.14, sp.z + 0.06);
      dummy.rotation.set(-0.35, 0, -(0.35 + armRaise * 0.55));
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rightArmInst.setMatrixAt(i, dummy.matrix);
    }

    torsoInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    leftArmInst.instanceMatrix.needsUpdate = true;
    rightArmInst.instanceMatrix.needsUpdate = true;
  }

  // Initial pose
  update(0);

  // Merge ~90 static grandstand concrete/steel/step meshes by material & freeze static matrices
  batchStaticGroupByMaterial(stand);
  freezeStaticHierarchy(stand);

  return { group: stand, update };
}

/**
 * Builds an authentic Dutch / Alpine stone-and-timber windmill with cobblestone
 * masonry base, wrap-around wooden gallery balcony, whitewashed stucco upper tower,
 * arched oak door, glowing mullioned windows, bell-shaped shingled cap, rear
 * tailpole bracing, and 4 detailed timber-lattice canvas sails.
 */
export function buildRealisticWindmill() {
  const windmill = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    map: createStoneMasonryTexture(),
    roughness: 0.92,
    metalness: 0.04,
  });
  const stuccoMat = new THREE.MeshStandardMaterial({
    map: createStuccoPlasterTexture(),
    roughness: 0.86,
    metalness: 0.02,
  });
  const shingleMat = new THREE.MeshStandardMaterial({
    map: createRoofShingleTexture(),
    roughness: 0.78,
    metalness: 0.06,
  });
  const oakMat = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.82 });
  const darkTimberMat = new THREE.MeshStandardMaterial({ color: '#3b2414', roughness: 0.86 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.82, roughness: 0.38 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.85, roughness: 0.25 });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#f59e0b',
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });
  const sailMat = new THREE.MeshStandardMaterial({
    map: createSailCanvasTexture(),
    roughness: 0.76,
    side: THREE.DoubleSide,
  });

  // 1. Octagonal cobblestone masonry foundation plinth (y = 0 .. 4.6)
  const stoneBase = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 4.6, 4.8, 10), stoneMat);
  stoneBase.position.y = 2.4;
  stoneBase.castShadow = true;
  stoneBase.receiveShadow = true;
  windmill.add(stoneBase);

  // 2. Wrap-around timber gallery balcony at y = 4.75
  const galleryDeck = new THREE.Mesh(new THREE.CylinderGeometry(5.15, 5.05, 0.28, 16), oakMat);
  galleryDeck.position.y = 4.75;
  galleryDeck.castShadow = true;
  galleryDeck.receiveShadow = true;
  windmill.add(galleryDeck);

  // Angled wooden support brackets under the balcony
  const bracketGeo = new THREE.BoxGeometry(0.24, 1.75, 0.26);
  const railPostGeo = new THREE.BoxGeometry(0.14, 1.12, 0.14);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const br = new THREE.Mesh(bracketGeo, darkTimberMat);
    br.position.set(Math.sin(a) * 4.35, 3.95, Math.cos(a) * 4.35);
    br.rotation.y = a;
    br.rotation.x = 0.42;
    windmill.add(br);

    const post = new THREE.Mesh(railPostGeo, oakMat);
    post.position.set(Math.sin(a) * 4.95, 5.4, Math.cos(a) * 4.95);
    windmill.add(post);
  }
  const topRail = new THREE.Mesh(new THREE.TorusGeometry(4.95, 0.09, 6, 24), darkTimberMat);
  topRail.rotation.x = Math.PI / 2;
  topRail.position.y = 5.95;
  windmill.add(topRail);
  const midRail = new THREE.Mesh(new THREE.TorusGeometry(4.95, 0.06, 6, 24), oakMat);
  midRail.rotation.x = Math.PI / 2;
  midRail.position.y = 5.45;
  windmill.add(midRail);

  // 3. Tapered whitewashed stucco upper tower (y = 4.8 .. 14.8)
  const upperTower = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 3.72, 10.2, 16), stuccoMat);
  upperTower.position.y = 9.9;
  upperTower.castShadow = true;
  upperTower.receiveShadow = true;
  windmill.add(upperTower);

  // Decorative dark-timber horizontal belt rings
  for (const ry of [8.2, 12.6, 14.85]) {
    const rad = ry < 10 ? 3.32 : ry < 13 ? 2.82 : 2.6;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.11, 6, 20), darkTimberMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    windmill.add(ring);
  }

  // 4. Arched oak entrance doorway at front base + stone threshold
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.85, 0.55), darkTimberMat);
  doorFrame.position.set(0, 1.45, 4.18);
  windmill.add(doorFrame);
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.55, 0.62), oakMat);
  doorPanel.position.set(0, 1.35, 4.22);
  windmill.add(doorPanel);

  // 5. Recessed mullioned windows with timber shutters & warm golden glow
  const winAngles = [0.55, -0.55, Math.PI * 0.5, -Math.PI * 0.5, Math.PI];
  for (let wIdx = 0; wIdx < winAngles.length; wIdx++) {
    const a = winAngles[wIdx];
    const wy = wIdx % 2 === 0 ? 7.6 : 10.8;
    const wr = wy < 9 ? 3.38 : 3.0;
    const winGrp = new THREE.Group();

    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.48, 0.24), darkTimberMat);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.22, 0.28), windowGlowMat);
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.25, 0.32), darkTimberMat);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.32), darkTimberMat);
    winGrp.add(frame, glass, mullionV, mullionH);

    // Open wooden shutters on left & right
    for (const s of [-1, 1]) {
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.42, 0.1), oakMat);
      shutter.position.set(s * 0.78, 0, 0.08);
      shutter.rotation.y = s * -0.25;
      winGrp.add(shutter);
    }

    winGrp.position.set(Math.sin(a) * wr, wy, Math.cos(a) * wr);
    winGrp.rotation.y = a;
    windmill.add(winGrp);
  }

  // 6. Sculpted bell-shaped shingled ogee cap (LatheGeometry) + brass finial + rear tailpole
  const capPoints = [
    new THREE.Vector2(2.85, 0.0),
    new THREE.Vector2(2.92, 0.45),
    new THREE.Vector2(2.65, 1.35),
    new THREE.Vector2(2.05, 2.35),
    new THREE.Vector2(1.15, 3.25),
    new THREE.Vector2(0.32, 3.95),
    new THREE.Vector2(0.0, 4.25),
  ];
  const capGeo = new THREE.LatheGeometry(capPoints, 18);
  const capMesh = new THREE.Mesh(capGeo, shingleMat);
  capMesh.position.y = 14.8;
  capMesh.castShadow = true;
  windmill.add(capMesh);

  // Brass spire finial on top of cap
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.35, 8), brassMat);
  finial.position.y = 19.6;
  windmill.add(finial);

  // Rear wooden tailpole (authentic Dutch windmill cap-turning pole)
  const tailpole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 12.2, 8), oakMat);
  tailpole.position.set(0, 10.6, -4.4);
  tailpole.rotation.x = 0.36;
  tailpole.castShadow = true;
  windmill.add(tailpole);

  // 7. Authentic 4-Blade Wooden Lattice Windmill Sails with Woven Linen Canvas
  // Positioned forward (+4.25m) & tilted outward (+0.08 rad around +X so bottom tips swing +0.86m AWAY from tower/balcony!)
  const bladesGroup = new THREE.Group();
  bladesGroup.position.set(0, 15.9, 4.25);
  bladesGroup.rotation.x = 0.08;
  bladesGroup.userData.noBatch = true;
  bladesGroup.userData.dynamic = true;

  // Heavy windshaft axle + iron-banded hub extending back into the shingled cap
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 4.0, 12), darkTimberMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = -1.65;
  bladesGroup.add(shaft);

  const hubCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.55, 12), ironMat);
  hubCollar.rotation.x = Math.PI / 2;
  bladesGroup.add(hubCollar);

  const hubCap = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 10), brassMat);
  hubCap.position.z = 0.32;
  bladesGroup.add(hubCap);

  const stockGeo = new THREE.BoxGeometry(0.28, 10.8, 0.24);
  const rungGeo = new THREE.BoxGeometry(2.15, 0.1, 0.1);
  const edgeRailGeo = new THREE.BoxGeometry(0.1, 8.6, 0.1);
  const sailClothGeo = new THREE.PlaneGeometry(1.72, 8.35);

  for (let b = 0; b < 4; b++) {
    const pivot = new THREE.Group();
    pivot.rotation.z = (b * Math.PI) / 2;

    // Main tapered timber stock beam
    const stock = new THREE.Mesh(stockGeo, darkTimberMat);
    stock.position.y = 5.4;
    stock.castShadow = true;
    pivot.add(stock);

    // Trailing outer lattice edge rail
    const edgeRail = new THREE.Mesh(edgeRailGeo, oakMat);
    edgeRail.position.set(1.92, 6.3, 0.04);
    pivot.add(edgeRail);

    // 11 wooden cross-lattice rungs
    for (let r = 0; r < 11; r++) {
      const rung = new THREE.Mesh(rungGeo, oakMat);
      rung.position.set(0.96, 2.15 + r * 0.84, 0.04);
      pivot.add(rung);
    }

    // Woven linen canvas sailcloth slightly pitched (8°) to catch the alpine wind!
    const sail = new THREE.Mesh(sailClothGeo, sailMat);
    sail.position.set(1.04, 6.35, 0.12);
    sail.rotation.y = 0.14;
    sail.castShadow = true;
    pivot.add(sail);

    bladesGroup.add(pivot);
  }

  // Merge 44 wooden rungs + stocks + rails + sails inside spinning bladesGroup into ~5 draw calls!
  batchStaticGroupByMaterial(bladesGroup);
  windmill.add(bladesGroup);

  // Merge static tower brackets, posts, rings & windows and freeze immobile matrices
  batchStaticGroupByMaterial(windmill);
  freezeStaticHierarchy(windmill);

  return { group: windmill, bladesGroup };
}
