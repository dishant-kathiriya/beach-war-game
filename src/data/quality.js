export const QUALITY_ORDER = ['low', 'medium', 'high', 'ultra'];
export const DEFAULT_QUALITY = 'medium';

export function isWebview() {
  return typeof window !== 'undefined' && window.__SBS_WEBVIEW__ === true;
}

export function getDefaultQuality() {
  return isWebview() ? 'low' : DEFAULT_QUALITY;
}

export function getEffectiveMaxPixelRatio(qualityId) {
  if (isWebview()) {
    return qualityId === 'low' ? 1.0 : 1.25;
  }
  return (QUALITY_PRESETS[qualityId] || QUALITY_PRESETS[DEFAULT_QUALITY]).maxPixelRatio;
}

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
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    shortLabel: 'ULTRA',
    textureSize: 1024,
    useNormalMaps: true,
    anisotropy: 16,
    envIntensity: 1.22,
    maxPixelRatio: 2.0,
    shadowMapSize: 4096,
    pmremSize: 256,
  },
};

export const PBR_CONFIG = {
  repeats: {
    sand: [10, 6],
    concrete: [4, 2],
    burlap: [2, 1],
    rock: [2, 2],
    metal: [1, 1],
  },
  normalScales: {
    sand: 0.28,
    concrete: 0.34,
    burlap: 0.32,
    rock: 0.48,
    metal: 0.14,
  },
  seed: 1337,
};
