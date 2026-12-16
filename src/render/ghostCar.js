import * as THREE from 'three';
import { formatGhostTime, sampleGhostPose } from '../core/ghostReplay.js';

/**
 * Lightweight Translucent Holographic Ghost Car (Luma701 GT-RS silhouette)
 * Renders the player's Personal Best (or friend's online challenge) Ghost Lap
 * with zero extra physics cost and automatic proximity fade so it never obstructs
 * 1st-person or 3rd-person visibility!
 */
export function createGhostCarRenderer(scene) {
  const root = new THREE.Group();
  root.name = 'lumarush-ghost-car';
  root.visible = false;

  const holoBodyMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: new THREE.Color('#0ea5e9'),
    emissiveIntensity: 1.65,
    roughness: 0.18,
    metalness: 0.35,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  const holoTrimMat = new THREE.MeshBasicMaterial({
    color: '#e0f2fe',
    transparent: true,
    opacity: 0.55,
    wireframe: true,
    depthWrite: false,
  });

  const holoTailMat = new THREE.MeshBasicMaterial({
    color: '#f43f5e',
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });

  // Sculpted fastback GT-RS holographic silhouette scaled to match the 1.70x Luma701 GT-RS
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.72, 6.95), holoBodyMat);
  chassis.position.set(0, 0.78, 0);
  const chassisWire = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.74, 6.98), holoTrimMat);
  chassisWire.position.copy(chassis.position);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.66, 3.25), holoBodyMat);
  cabin.position.set(0, 1.38, -0.35);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.08, 0.48), holoBodyMat);
  wing.position.set(0, 1.62, -2.95);

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.14, 0.08), holoTailMat);
  tailBar.position.set(0, 1.05, -3.50);

  root.add(chassis, chassisWire, cabin, wing, tailBar);

  // Floating holographic Ghost Lap badge sprite above the roof
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 320;
  labelCanvas.height = 64;
  const labelTex = new THREE.CanvasTexture(labelCanvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;
  const labelMat = new THREE.SpriteMaterial({
    map: labelTex,
    transparent: true,
    opacity: 0.9,
    depthTest: false,
  });
  const labelSprite = new THREE.Sprite(labelMat);
  labelSprite.scale.set(4.6, 0.92, 1);
  labelSprite.position.set(0, 2.75, 0);
  root.add(labelSprite);

  scene.add(root);

  let lastBadgeKey = '';

  function refreshBadge(ghost) {
    const key = `${ghost.pilotName}|${ghost.lapTimeMs}`;
    if (key === lastBadgeKey) return;
    lastBadgeKey = key;

    const ctx = labelCanvas.getContext('2d');
    ctx.clearRect(0, 0, 320, 64);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.85)';
    ctx.beginPath();
    ctx.roundRect?.(8, 8, 304, 48, 22);
    if (!ctx.roundRect) ctx.rect(8, 8, 304, 48);
    ctx.fill();

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const name = String(ghost.pilotName || 'FANTASMA').slice(0, 12);
    ctx.fillText(`👻 ${name} • ${formatGhostTime(ghost.lapTimeMs)}`, 160, 33);
    labelTex.needsUpdate = true;
  }

  return {
    root,
    update(activeGhost, playerCarState, visible = false) {
      if (!visible || !activeGhost || !playerCarState) {
        root.visible = false;
        return;
      }

      const pose = sampleGhostPose(activeGhost, playerCarState.currentLapTime || 0);
      if (!pose || pose.finished) {
        root.visible = false;
        return;
      }

      refreshBadge(activeGhost);
      root.visible = true;
      root.position.set(pose.x, pose.y + 0.06, pose.z);
      root.rotation.y = pose.heading;

      // Auto-fade opacity when close to player car so the ghost NEVER obstructs driving visibility
      const dist = Math.hypot(pose.x - playerCarState.x, pose.z - playerCarState.z);
      const proxFade = THREE.MathUtils.clamp((dist - 2.4) / 6.0, 0.22, 1.0);
      holoBodyMat.opacity = 0.34 * proxFade;
      holoTrimMat.opacity = 0.52 * proxFade;
      holoTailMat.opacity = 0.66 * proxFade;
      labelMat.opacity = 0.92 * proxFade;
    },
  };
}
