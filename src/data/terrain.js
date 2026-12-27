export const CLIFF_CONFIG = {
  // Positioned behind every enemy lane (z = -68) so cliffs frame both screen edges without hiding enemies
  width: 34,
  depth: 26,
  centerX: 53,
  centerZ: -74,
  baseY: -0.6,
  maxHeight: 20.5,
  frequency: 0.068,
  lacunarity: 2.05,
  gain: 0.5,
  seed: 4242,
  colors: {
    base: 0x3f3c3b,
    mid: 0x6b5a4d,
    cap: 0x4f5a3e,
  },
};

export const FOLIAGE_CONFIG = {
  seed: 9001,
  minAbsX: 17.5,
  maxAbsX: 36,
  minZ: -25.5,
  maxZ: -11.5,
  palm: {
    trunkHeightMin: 4.8,
    trunkHeightMax: 7.4,
    trunkRadiusBottom: 0.28,
    trunkRadiusTop: 0.14,
    trunkColor: 0x6e5239,
    frondColor: 0x496b38,
    frondCount: 6,
    frondLength: 2.9,
    noiseThreshold: 0.25,
  },
  grass: {
    minScale: 0.65,
    maxScale: 1.25,
    color: 0x627341,
    noiseThreshold: 0.15,
  },
  rock: {
    minScale: 0.55,
    maxScale: 1.65,
    color: 0x5c554c,
    noiseThreshold: 0.18,
  },
};

export const TERRAIN_QUALITY = {
  low: {
    cliffSegX: 12,
    cliffSegZ: 5,
    cliffOctaves: 2,
    cliffUsePBR: false,
    palmCount: 4,
    grassCount: 0,
    rockCount: 10,
    castShadows: false,
  },
  medium: {
    cliffSegX: 28,
    cliffSegZ: 10,
    cliffOctaves: 4,
    cliffUsePBR: true,
    palmCount: 10,
    grassCount: 42,
    rockCount: 24,
    castShadows: true,
  },
  high: {
    cliffSegX: 48,
    cliffSegZ: 18,
    cliffOctaves: 5,
    cliffUsePBR: true,
    palmCount: 16,
    grassCount: 95,
    rockCount: 44,
    castShadows: true,
  },
};
