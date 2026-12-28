export const MODEL_CONFIG = {
  enemySoldier: {
    url: '/assets/models/soldiers/enemy_soldier.gltf',
    targetHeight: 1.82,
    rotationY: 0, // Local forward axis; Quaternius rigs face +Z
    activeWeaponNode: 'AK',
    weaponNodeNames: [
      'AK',
      'GrenadeLauncher',
      'Knife_1',
      'Knife_2',
      'Pistol',
      'Revolver',
      'Revolver_Small',
      'RocketLauncher',
      'ShortCannon',
      'Shotgun',
      'Shovel',
      'SMG',
      'Sniper',
      'Sniper_2',
    ],
    clips: {
      walk: ['Walk_Shoot', 'Run_Shoot', 'Walk', 'Run'],
      shoot: ['Idle_Shoot', 'Idle'],
      hit: ['HitReact'],
      death: ['Death'],
      idle: ['Idle'],
    },
    walkTimeScale: 1.15,
    shootTimeScale: 1.0,
    deathTimeScale: 1.25,
    fadeDuration: 0.16,
  },
};

export const TWIN_TURRET_CONFIG = {
  barrelSpacingX: 0.25, // Half-spacing between left and right .50 cal guns (0.50 m center-to-center)
  mountY: 0.095,
  muzzleZ: -2.02,
  recoilKick: 0.075,
  recoilRecovery: 18,
  gunLengthScale: 1.05,
};
