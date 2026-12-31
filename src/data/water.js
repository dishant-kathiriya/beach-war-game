export const GERSTNER_WAVES = [
  // [dirX, dirZ, amplitude, wavelength, steepness, speed]
  { dirX: 0.25, dirZ: 0.97, amp: 0.16, wavelength: 24, steepness: 0.22, speed: 1.4 },
  { dirX: -0.45, dirZ: 0.89, amp: 0.11, wavelength: 17, steepness: 0.2, speed: 1.75 },
  { dirX: 0.72, dirZ: 0.69, amp: 0.08, wavelength: 12, steepness: 0.18, speed: 2.05 },
  { dirX: -0.82, dirZ: 0.57, amp: 0.055, wavelength: 8.5, steepness: 0.16, speed: 2.35 },
  // Medium tier adds waves 5-6
  { dirX: 0.1, dirZ: 0.99, amp: 0.045, wavelength: 6.2, steepness: 0.14, speed: 2.6 },
  { dirX: -0.22, dirZ: -0.97, amp: 0.032, wavelength: 4.8, steepness: 0.12, speed: 2.9 },
  // High tier adds waves 7-8
  { dirX: 0.94, dirZ: -0.34, amp: 0.025, wavelength: 3.9, steepness: 0.11, speed: 3.1 },
  { dirX: -0.62, dirZ: -0.78, amp: 0.018, wavelength: 3.1, steepness: 0.1, speed: 3.35 },
];

export const WATER_QUALITY = {
  low: {
    waveCount: 4,
    planarReflection: false,
    reflectionScale: 0,
    reflectionStrength: 0,
    distortionStrength: 0,
    segmentsX: 56,
    segmentsZ: 36,
  },
  medium: {
    waveCount: 6,
    planarReflection: true,
    reflectionScale: 0.5,
    reflectionStrength: 0.44,
    distortionStrength: 0.022,
    segmentsX: 88,
    segmentsZ: 52,
  },
  high: {
    waveCount: 8,
    planarReflection: true,
    reflectionScale: 0.75,
    reflectionStrength: 0.58,
    distortionStrength: 0.028,
    segmentsX: 112,
    segmentsZ: 68,
  },
  ultra: {
    waveCount: 8,
    planarReflection: true,
    reflectionScale: 0.85,
    reflectionStrength: 0.66,
    distortionStrength: 0.032,
    segmentsX: 144,
    segmentsZ: 88,
  },
};

export const WATER_COLORS = {
  shallow: 0x2f6f82,
  deep: 0x102e47,
  foam: 0xdcebf0,
  sunSpecular: 0xffdea8,
  reflectorTint: 0xffffff,
};
