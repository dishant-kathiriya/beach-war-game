export const QUALITY_ORDER = ['low', 'medium', 'high'];
export const DEFAULT_QUALITY = 'medium';

export const QUALITY_PRESETS = {
  low: {
    id: 'low',
    label: 'Low',
    shortLabel: 'LOW',
    textureSize: 256,
    useNormalMaps: false,
    anisotropy: 1,
    envIntensity: 0.45,
    maxPixelRatio: 1.0,
    shadowMapSize: 1024,
    pmremSize: 128,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    shortLabel: 'MED',
    textureSize: 512,
    useNormalMaps: true,
    anisotropy: 4,
    envIntensity: 0.85,
    maxPixelRatio: 1.5,
    shadowMapSize: 2048,
    pmremSize: 256,
  },
  high: {
    id: 'high',
    label: 'High',
    shortLabel: 'HIGH',
    textureSize: 1024,
    useNormalMaps: true,
    anisotropy: 8,
    envIntensity: 1.05,
    maxPixelRatio: 2.0,
    shadowMapSize: 2048,
    pmremSize: 256,
  },
};

export const PBR_CONFIG = {
  repeats: {
    sand: [22, 10],
    concrete: [4, 2],
    burlap: [2, 1],
    rock: [2, 2],
    metal: [1, 1],
  },
  normalScales: {
    sand: 0.36,
    concrete: 0.38,
    burlap: 0.45,
    rock: 0.52,
    metal: 0.25,
  },
  seed: 1337,
};
