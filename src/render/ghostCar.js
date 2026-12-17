import * as THREE from 'three';
import { formatGhostTime, sampleGhostPose } from '../core/ghostReplay.js';
import { loadGt911Template } from './gt911ModelLoader.js';

/**
 * Translucent Holographic Ghost Car using the REAL 3D `Luma701 GT-RS` silhouette
 * (clones the already-cached `gt911-draco.glb` with a Gran Turismo / Forza-style
 * Fresnel holographic cyan shader, zero extra physics cost, and smooth proximity fade).
 */
export function createGhostCarRenderer(scene) {
  const root = new THREE.Group();
  root.name = 'lumarush-ghost-car';
  root.visible = false;

  const holoUniforms = {
    uColor: { value: new THREE.Color('#38bdf8') },
    uRimColor: { value: new THREE.Color('#e0f2fe') },
    uOpacity: { value: 0.42 },
    uTime: { value: 0 },
  };

  const holoShaderMat = new THREE.ShaderMaterial({
    uniforms: holoUniforms,
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying float vWorldY;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        vWorldY = (modelMatrix * vec4(position, 1.0)).y;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uRimColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying float vWorldY;
      void main() {
        float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.2);
        float scan = 0.88 + 0.12 * sin(vWorldY * 26.0 - uTime * 5.0);
        vec3 col = mix(uColor, uRimColor, fresnel * 0.85) * (0.95 + fresnel * 1.1) * scan;
        float alpha = clamp((0.16 + fresnel * 0.72) * uOpacity, 0.0, 0.92);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
  });

  const holoTailMat = new THREE.MeshBasicMaterial({
    color: '#fb7185',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  // Real 3D Luma701 GT-RS Holographic Shell (reuses cached gt911-draco.glb — zero extra decode!)
  const glbHoloHolder = new THREE.Group();
  glbHoloHolder.scale.setScalar(1.70);
  glbHoloHolder.position.y = 0.055;
  root.add(glbHoloHolder);

  // Minimal fallback sleek low-poly silhouette ONLY while GLB cache resolves on first boot
  const fallbackGroup = new THREE.Group();
  const fallbackMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const fbBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.92, 4.2, 6, 12), fallbackMat);
  fbBody.rotation.x = Math.PI / 2;
  fbBody.scale.set(1.38, 1.0, 0.52);
  fbBody.position.set(0, 0.82, 0);
  fallbackGroup.add(fbBody);
  root.add(fallbackGroup);

  if (typeof window !== 'undefined') {
    loadGt911Template()
      .then((template) => {
        const clone = template.clone(true);
        clone.traverse((obj) => {
          if (!obj.isMesh) return;
          obj.castShadow = false;
          obj.receiveShadow = false;
          const nm = (obj.name || '').toLowerCase();
          if (/boot\.?003_0|plane\.?001_0/i.test(nm)) {
            obj.material = holoTailMat;
          } else {
            obj.material = holoShaderMat;
          }
        });
        glbHoloHolder.add(clone);
        fallbackGroup.visible = false;
      })
      .catch(() => {
        // Keep sleek fallback capsule if GLB is unavailable
      });
  }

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
      holoUniforms.uTime.value = (playerCarState.currentLapTime || 0) * 0.001;
      holoUniforms.uOpacity.value = 0.56 * proxFade;
      holoTailMat.opacity = 0.72 * proxFade;
      fallbackMat.opacity = 0.24 * proxFade;
      labelMat.opacity = 0.92 * proxFade;
    },
  };
}
