import * as THREE from 'three';
import { SCENE_CONFIG } from '../data/scene.js';

export function createOcean() {
  const cfg = SCENE_CONFIG.ocean;

  const geometry = new THREE.PlaneGeometry(
    cfg.width,
    cfg.depth,
    cfg.widthSegments,
    cfg.depthSegments,
  );
  geometry.rotateX(-Math.PI / 2);

  const posAttr = geometry.attributes.position;
  const vertexCount = posAttr.count;
  const baseX = new Float32Array(vertexCount);
  const baseZ = new Float32Array(vertexCount);
  const colors = new Float32Array(vertexCount * 3);

  const shallowColor = new THREE.Color(cfg.shallowColor);
  const deepColor = new THREE.Color(cfg.deepColor);
  const tempColor = new THREE.Color();

  for (let i = 0; i < vertexCount; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    baseX[i] = x;
    baseZ[i] = z;

    // Plane local z spans [+depth/2 near beach .. -depth/2 at horizon]
    const distFactor = THREE.MathUtils.clamp(
      (cfg.depth / 2 - z) / (cfg.depth * 0.45),
      0,
      1,
    );
    tempColor.copy(shallowColor).lerp(deepColor, distFactor);
    colors[i * 3] = tempColor.r;
    colors[i * 3 + 1] = tempColor.g;
    colors[i * 3 + 2] = tempColor.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: cfg.roughness,
    metalness: cfg.metalness,
    envMapIntensity: 0.35,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'OceanSurface';
  mesh.position.set(0, cfg.surfaceY, cfg.centerZ);
  mesh.receiveShadow = true;

  function update(elapsed) {
    const waves = cfg.waves;
    for (let i = 0; i < vertexCount; i++) {
      const x = baseX[i];
      const z = baseZ[i];
      let y = 0;
      for (let w = 0; w < waves.length; w++) {
        const wave = waves[w];
        y += Math.sin(x * wave.freqX + z * wave.freqZ + elapsed * wave.speed) * wave.amp;
      }
      posAttr.setY(i, y);
    }
    posAttr.needsUpdate = true;
    geometry.computeVertexNormals();
  }

  update(0);

  return { mesh, update };
}
