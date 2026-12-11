import * as THREE from './lib/three/three.module.min.js';

let sharedPlyBumpTexture = null;
let sharedRoughnessTexture = null;

function createYarnTextures() {
  if (sharedPlyBumpTexture && sharedRoughnessTexture) {
    return { bumpMap: sharedPlyBumpTexture, roughnessMap: sharedRoughnessTexture };
  }

  const size = 128;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  // Deterministic pseudo-random helper for micro-fiber fuzz
  const hash = (x, y) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const u = x / size;
      const v = y / size;

      // 4-ply diagonal twisted yarn ridge wave + subtle cross-grain
      const twistPhase = (u * 3.0 + v * 5.0) * Math.PI * 2;
      const ply = 0.5 + 0.38 * Math.sin(twistPhase) + 0.12 * Math.cos(twistPhase * 2.0);
      const fiberFuzz = (hash(x, y) - 0.5) * 0.22;

      const bumpVal = Math.max(0, Math.min(255, Math.round((ply + fiberFuzz) * 255)));
      bImg.data[idx] = bumpVal;
      bImg.data[idx + 1] = bumpVal;
      bImg.data[idx + 2] = bumpVal;
      bImg.data[idx + 3] = 255;

      const roughVal = Math.max(185, Math.min(255, Math.round((0.84 + 0.12 * (1 - ply) + fiberFuzz * 0.15) * 255)));
      rImg.data[idx] = roughVal;
      rImg.data[idx + 1] = roughVal;
      rImg.data[idx + 2] = roughVal;
      rImg.data[idx + 3] = 255;
    }
  }

  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  sharedPlyBumpTexture = new THREE.CanvasTexture(bumpCanvas);
  sharedPlyBumpTexture.wrapS = THREE.RepeatWrapping;
  sharedPlyBumpTexture.wrapT = THREE.RepeatWrapping;
  sharedPlyBumpTexture.repeat.set(2, 2);

  sharedRoughnessTexture = new THREE.CanvasTexture(roughCanvas);
  sharedRoughnessTexture.wrapS = THREE.RepeatWrapping;
  sharedRoughnessTexture.wrapT = THREE.RepeatWrapping;
  sharedRoughnessTexture.repeat.set(2, 2);

  return { bumpMap: sharedPlyBumpTexture, roughnessMap: sharedRoughnessTexture };
}

export class YarnMaterialLibrary {
  constructor() {
    this.cache = new Map();
    const { bumpMap, roughnessMap } = createYarnTextures();
    this.bumpMap = bumpMap;
    this.roughnessMap = roughnessMap;

    this.coreMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.0,
      bumpMap: this.bumpMap,
      bumpScale: 0.25,
      side: THREE.DoubleSide
    });

    this.smoothMeshMaterial = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.0,
      bumpMap: this.bumpMap,
      bumpScale: 0.35,
      sheen: 0.65,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color('#fffaf2'),
      side: THREE.DoubleSide
    });

    this.safetyEyeMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#0c0d11'),
      roughness: 0.05,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      reflectivity: 0.95
    });

    this.eyeSpecularMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffffff')
    });

    this.blushMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f7a8be'),
      roughness: 0.92,
      sheen: 0.5,
      transparent: true,
      opacity: 0.75
    });

    this.topoSurfaceMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.0,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    this.stepMarkerMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ff5e9c'),
      emissive: new THREE.Color('#c9487c'),
      emissiveIntensity: 0.48,
      roughness: 0.32,
      metalness: 0.05,
      transparent: true,
      opacity: 0.88
    });
  }

  getYarnMaterial(hex, highlighted = false) {
    const key = `${hex}_${highlighted ? 'hi' : 'base'}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const baseCol = new THREE.Color(hex);
    const sheenCol = baseCol.clone().lerp(new THREE.Color('#ffffff'), 0.45);

    const mat = new THREE.MeshPhysicalMaterial({
      color: baseCol,
      roughness: 0.88,
      metalness: 0.0,
      bumpMap: this.bumpMap,
      bumpScale: 0.38,
      roughnessMap: this.roughnessMap,
      sheen: 0.75,
      sheenRoughness: 0.72,
      sheenColor: sheenCol,
      emissive: highlighted ? baseCol.clone().multiplyScalar(0.28) : new THREE.Color('#000000')
    });

    this.cache.set(key, mat);
    return mat;
  }

  getSprinkleMaterial(hex) {
    const key = `sprinkle_${hex}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(hex),
      roughness: 0.72,
      metalness: 0.0,
      sheen: 0.45,
      sheenRoughness: 0.65,
      bumpMap: this.bumpMap,
      bumpScale: 0.18
    });
    this.cache.set(key, mat);
    return mat;
  }
}
