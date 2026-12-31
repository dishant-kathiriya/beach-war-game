import * as THREE from 'three';
import { PBR_CONFIG } from '../data/quality.js';

function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function buildNormalTexture(heights, size, strength, repeat, anisotropy) {
  const data = new Uint8Array(size * size * 4);
  const idx = (x, y) => ((y + size) % size) * size + ((x + size) % size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = heights[idx(x - 1, y - 1)];
      const t = heights[idx(x, y - 1)];
      const tr = heights[idx(x + 1, y - 1)];
      const l = heights[idx(x - 1, y)];
      const r = heights[idx(x + 1, y)];
      const bl = heights[idx(x - 1, y + 1)];
      const b = heights[idx(x, y + 1)];
      const br = heights[idx(x + 1, y + 1)];

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const o = (y * size + x) * 4;
      data[o] = Math.round((nx * 0.5 + 0.5) * 255);
      data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[o + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildGrayTexture(values, size, repeat, anisotropy, isSRGB) {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    const o = i * 4;
    data[o] = v;
    data[o + 1] = v;
    data[o + 2] = v;
    data[o + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = anisotropy;
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function generateHeightField(type, size, seed) {
  const rng = createRng(seed);
  const heights = new Float32Array(size * size);
  const roughness = new Float32Array(size * size);
  const albedo = new Float32Array(size * size);
  const twoPi = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const grain = rng();

      if (type === 'sand') {
        // Asymmetric wind-blown sand ripples + micro-grain + subtle shell/pebble flecks
        const phase = v * twoPi * 5 + Math.sin(u * twoPi * 2) * 1.15 + Math.cos(u * twoPi * 4) * 0.35;
        const ripple = Math.pow(0.5 + 0.5 * Math.sin(phase), 1.35);
        const crossDune = Math.sin(u * twoPi * 3 - v * twoPi * 2) * 0.16 + 0.5;
        const shellFleck = grain > 0.992 ? 0.22 : grain < 0.015 ? -0.14 : 0;
        const h = THREE.MathUtils.clamp(
          ripple * 0.34 + crossDune * 0.28 + grain * 0.3 + shellFleck,
          0,
          1,
        );
        heights[i] = h;
        albedo[i] = THREE.MathUtils.clamp(0.87 + h * 0.15 + (shellFleck > 0 ? 0.06 : 0), 0, 1);
        roughness[i] = THREE.MathUtils.clamp(0.82 + (1 - ripple) * 0.12 + (grain - 0.5) * 0.08, 0.72, 0.98);
      } else if (type === 'concrete') {
        const seamX = x % Math.floor(size / 2) < 2 ? -0.35 : 0;
        const seamY = y % Math.floor(size / 2) < 2 ? -0.3 : 0;
        const pit = grain < 0.025 ? -0.26 : 0;
        const mottling =
          Math.sin(u * twoPi * 3) * Math.cos(v * twoPi * 3) * 0.18 +
          Math.sin(u * twoPi * 7 + v * twoPi * 5) * 0.1;
        const h = THREE.MathUtils.clamp(0.54 + mottling + (grain - 0.5) * 0.26 + seamX + seamY + pit, 0, 1);
        heights[i] = h;
        albedo[i] = 0.8 + h * 0.23;
        roughness[i] = 0.74 + (1 - h) * 0.22;
      } else if (type === 'burlap') {
        const weaveX = Math.sin(u * twoPi * 32) * 0.5 + 0.5;
        const weaveY = Math.sin(v * twoPi * 26) * 0.5 + 0.5;
        const stitchSeam = Math.abs(v - 0.5) < 0.018 && ((x >> 2) % 2 === 0) ? -0.22 : 0;
        const crease = Math.sin(u * twoPi * 2 + v * twoPi) * 0.12;
        const h = THREE.MathUtils.clamp(
          weaveX * 0.36 + weaveY * 0.36 + crease + grain * 0.22 + stitchSeam,
          0,
          1,
        );
        heights[i] = h;
        albedo[i] = 0.78 + h * 0.27;
        roughness[i] = 0.86 + (1 - h) * 0.12;
      } else if (type === 'rock') {
        const strata = Math.sin(v * twoPi * 5 + Math.sin(u * twoPi * 3) * 1.4) * 0.5 + 0.5;
        const cracks = Math.abs(Math.sin(u * twoPi * 6 - v * twoPi * 4));
        const h = THREE.MathUtils.clamp(strata * 0.55 + cracks * 0.25 + grain * 0.2, 0, 1);
        heights[i] = h;
        albedo[i] = 0.72 + h * 0.32;
        roughness[i] = 0.74 + (1 - h) * 0.24;
      } else {
        // Brushed gunmetal steel
        const brush = Math.sin(v * twoPi * 40 + u * twoPi * 2) * 0.2 + 0.5;
        const wear = Math.sin(u * twoPi * 4) * 0.08;
        const h = THREE.MathUtils.clamp(brush * 0.55 + wear + grain * 0.22, 0, 1);
        heights[i] = h;
        albedo[i] = 0.88 + h * 0.14;
        roughness[i] = 0.28 + (1 - h) * 0.3;
      }
    }
  }

  return { heights, albedo, roughness };
}

function createSurfaceSet(type, preset, maxAnisotropy, seedOffset) {
  const size = preset.textureSize;
  const repeat = PBR_CONFIG.repeats[type];
  const anisotropy = Math.min(preset.anisotropy, maxAnisotropy);
  const { heights, albedo, roughness } = generateHeightField(
    type,
    size,
    PBR_CONFIG.seed + seedOffset,
  );

  const map = buildGrayTexture(albedo, size, repeat, anisotropy, true);
  const roughnessMap = buildGrayTexture(roughness, size, repeat, anisotropy, false);
  const normalMap = preset.useNormalMaps
    ? buildNormalTexture(heights, size, PBR_CONFIG.normalScales[type] * 1.4, repeat, anisotropy)
    : null;

  return { map, roughnessMap, normalMap };
}

export function createPBRMaterialLibrary(renderer, initialPreset) {
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  let sets = {};

  function disposeCurrent() {
    for (const key of Object.keys(sets)) {
      const s = sets[key];
      if (!s) continue;
      if (s.map) s.map.dispose();
      if (s.roughnessMap) s.roughnessMap.dispose();
      if (s.normalMap) s.normalMap.dispose();
    }
    sets = {};
  }

  function applyQuality(preset) {
    disposeCurrent();
    const types = ['sand', 'concrete', 'burlap', 'rock', 'metal'];
    for (let i = 0; i < types.length; i++) {
      sets[types[i]] = createSurfaceSet(types[i], preset, maxAnisotropy, i * 101);
    }
  }

  function getSet(type) {
    return sets[type] || null;
  }

  applyQuality(initialPreset);

  return {
    getSet,
    applyQuality,
    dispose: disposeCurrent,
  };
}
