import * as THREE from 'three';
import { batchStaticGroupByMaterial } from './staticBatcher.js';

/**
 * Realistic Forza Horizon Festival Hot-Air Balloons:
 *  - True teardrop Envelope geometry (`LatheGeometry`) with 16 inflated vertical
 *    nylon gore panels that catch directional sunlight & shadows naturally
 *  - High-res 1024x512 multi-gore festival nylon texture with ripstop weave & LUMAIRAM band
 *  - Metal throat ring, 4 angled steel suspension cables, burner frame & flickering
 *    live propane burner flame pulsing periodically
 *  - Textured woven wicker gondola basket with dark leather bolster rim & corner posts
 */

function createBalloonEnvelopeGeometry() {
  // Authentic teardrop / pear hot-air balloon profile (y from -6.2 throat to +8.2 crown)
  const profile = [
    new THREE.Vector2(1.45, -6.1),  // Open throat skirt
    new THREE.Vector2(1.85, -5.0),
    new THREE.Vector2(2.75, -3.5),
    new THREE.Vector2(4.05, -1.6),
    new THREE.Vector2(5.35, 0.4),
    new THREE.Vector2(6.25, 2.3),   // Widest equator
    new THREE.Vector2(6.35, 3.8),
    new THREE.Vector2(5.75, 5.4),
    new THREE.Vector2(4.35, 6.9),
    new THREE.Vector2(2.35, 7.9),
    new THREE.Vector2(0.05, 8.3),   // Crown cap
  ];

  const radialSegments = 64;
  const geo = new THREE.LatheGeometry(profile, radialSegments);

  // Sculpt 16 inflated vertical nylon gore scallops around circumference
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.2) {
      const theta = Math.atan2(z, x);
      const gorePuff = 1 + 0.032 * Math.abs(Math.sin(theta * 8));
      // Strongest puff near the equator, smooth near throat & crown
      const heightWeight = Math.max(0, 1 - Math.abs(y - 2.2) / 9.2);
      const scale = 1 + (gorePuff - 1) * heightWeight;
      pos.setX(i, x * scale);
      pos.setZ(i, z * scale);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function createBalloonFabricTexture(palette, label = 'LUMAIRAM') {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const gores = 16;
  const goreW = canvas.width / gores;

  // Vertical alternating nylon gore panels
  for (let g = 0; g < gores; g++) {
    const col = palette.gores[g % palette.gores.length];
    ctx.fillStyle = col;
    ctx.fillRect(g * goreW, 0, goreW + 1, canvas.height);

    // Subtle vertical stitched seam line between gores
    ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.fillRect(g * goreW, 0, 2.5, canvas.height);
  }

  // Horizontal festival chevron / diamond accent band around upper/lower equator
  ctx.fillStyle = palette.band;
  ctx.fillRect(0, 200, canvas.width, 96);
  ctx.fillStyle = palette.trim;
  ctx.fillRect(0, 192, canvas.width, 10);
  ctx.fillRect(0, 294, canvas.width, 10);

  // Decorative diamond chevrons along upper crown & lower skirt
  ctx.fillStyle = palette.trim;
  for (let g = 0; g < gores; g++) {
    const cx = (g + 0.5) * goreW;
    ctx.beginPath();
    ctx.moveTo(cx, 132);
    ctx.lineTo(cx + goreW * 0.42, 162);
    ctx.lineTo(cx, 190);
    ctx.lineTo(cx - goreW * 0.42, 162);
    ctx.closePath();
    ctx.fill();
  }

  // Clean LUMAIRAM festival banner repeated cleanly on opposite sides
  ctx.fillStyle = palette.textColor;
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 248);
  ctx.fillText(label, 768, 248);

  // Subtle horizontal ripstop nylon seam rings
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 2;
  for (let y = 48; y < canvas.height; y += 52) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createWickerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#8b5a2b';
  ctx.fillRect(0, 0, 128, 128);

  // Woven wicker basket pattern
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 16) {
      const offset = (y / 8) % 2 === 0 ? 0 : 8;
      ctx.fillStyle = (x + y) % 16 === 0 ? '#a97142' : '#73471f';
      ctx.fillRect((x + offset) % 128, y, 13, 6);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFestivalBalloons(scene) {
  const envelopeGeo = createBalloonEnvelopeGeometry();
  const wickerTex = createWickerTexture();

  const wickerMat = new THREE.MeshStandardMaterial({
    map: wickerTex,
    roughness: 0.92,
    metalness: 0.02,
  });
  const leatherMat = new THREE.MeshStandardMaterial({ color: '#3b2314', roughness: 0.72 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.8, roughness: 0.3 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65 });

  const palettes = [
    { gores: ['#dc2626', '#f8fafc', '#b91c1c', '#facc15'], band: '#0f172a', trim: '#facc15', textColor: '#fef08a' },
    { gores: ['#0284c7', '#f8fafc', '#1d4ed8', '#38bdf8'], band: '#f8fafc', trim: '#f59e0b', textColor: '#0f172a' },
    { gores: ['#7c3aed', '#f8fafc', '#ec4899', '#fbbf24'], band: '#1e1b4b', trim: '#fbbf24', textColor: '#ffffff' },
    { gores: ['#059669', '#f8fafc', '#0d9488', '#fde047'], band: '#064e3b', trim: '#fde047', textColor: '#fef9c3' },
    { gores: ['#ea580c', '#fef3c7', '#dc2626', '#facc15'], band: '#1c1917', trim: '#fb923c', textColor: '#fed7aa' },
  ];

  const balloonDefs = [
    { pos: [52, 46, 178], scale: 1.05, phase: 0.0, freq: 0.72 },
    { pos: [198, 54, -18], scale: 1.12, phase: 2.1, freq: 0.65 },
    { pos: [-52, 49, -118], scale: 1.0, phase: 4.2, freq: 0.8 },
    { pos: [148, 60, 215], scale: 0.92, phase: 1.3, freq: 0.76 },
    { pos: [-115, 56, 92], scale: 1.08, phase: 3.5, freq: 0.68 },
  ];

  const balloons = [];

  balloonDefs.forEach((def, idx) => {
    const group = new THREE.Group();
    const palette = palettes[idx % palettes.length];
    const fabricTex = createBalloonFabricTexture(palette);

    // 1. Sculpted 16-gore teardrop nylon envelope
    const envMat = new THREE.MeshStandardMaterial({
      map: fabricTex,
      roughness: 0.56,
      metalness: 0.04,
      emissive: '#ff8a2b',
      emissiveIntensity: 0.04,
      side: THREE.DoubleSide,
    });
    const envelope = new THREE.Mesh(envelopeGeo, envMat);
    group.add(envelope);

    // 2. Reinforced metal throat collar ring + burner frame
    const throatRing = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.12, 8, 24), metalMat);
    throatRing.rotation.x = Math.PI / 2;
    throatRing.position.y = -6.1;
    group.add(throatRing);

    const burnerBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.35, 0.95), metalMat);
    burnerBox.position.y = -7.35;
    group.add(burnerBox);

    // 3. Live flickering propane burner flame jet shooting up into the throat!
    const flameGeo = new THREE.ConeGeometry(0.52, 2.2, 10);
    const flameMat = new THREE.MeshBasicMaterial({
      color: '#ff9e2c',
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.y = -6.2;
    flame.userData.noBatch = true;
    group.add(flame);

    // 4. 4 tension suspension cables from throat ring down to gondola basket corners
    const corners = [
      [-1.05, -1.05],
      [1.05, -1.05],
      [1.05, 1.05],
      [-1.05, 1.05],
    ];
    for (const [cx, cz] of corners) {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.6, 6), ropeMat);
      cable.position.set(cx * 0.92, -7.8, cz * 0.92);
      cable.rotation.z = cx > 0 ? 0.09 : -0.09;
      cable.rotation.x = cz > 0 ? -0.09 : 0.09;
      group.add(cable);
    }

    // 5. Woven wicker gondola basket with dark leather padded rim
    const basket = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.95, 2.3), wickerMat);
    basket.position.y = -10.2;
    group.add(basket);

    const rim = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.28, 2.5), leatherMat);
    rim.position.y = -9.18;
    group.add(rim);

    // Merge 4 suspension cables + burner/ring meshes by material inside each balloon
    batchStaticGroupByMaterial(group);

    group.position.set(...def.pos);
    group.scale.setScalar(def.scale);
    scene.add(group);

    balloons.push({
      mesh: group,
      envMat,
      flame,
      baseY: def.pos[1],
      freq: def.freq,
      phase: def.phase,
    });
  });

  function update(elapsed, dt) {
    for (const b of balloons) {
      b.mesh.position.y = b.baseY + Math.sin(elapsed * b.freq + b.phase) * 2.8;
      b.mesh.rotation.y += dt * 0.09;
      // Subtle gentle wind sway
      b.mesh.rotation.z = Math.sin(elapsed * 0.45 + b.phase) * 0.04;

      // Periodic realistic propane burner firing burst (lights up the throat & lower envelope!)
      const burnWave = Math.sin(elapsed * 0.9 + b.phase * 1.7);
      const firing = burnWave > 0.35;
      if (firing) {
        const flicker = 0.78 + Math.sin(elapsed * 38 + b.phase) * 0.25;
        b.flame.visible = true;
        b.flame.scale.set(0.9, flicker, 0.9);
        b.envMat.emissiveIntensity = 0.22 * flicker;
      } else {
        b.flame.visible = false;
        b.envMat.emissiveIntensity = 0.03;
      }
    }
  }

  return { balloons, update };
}
