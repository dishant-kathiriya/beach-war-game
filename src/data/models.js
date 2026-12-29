export const MODEL_CONFIG = {
  enemySoldier: {
    url: '/assets/models/soldiers/enemy_soldier.gltf',
    targetHeight: 1.82,
    rotationY: 0,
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
  alliedSoldier: {
    url: '/assets/models/soldiers/allied_soldier.gltf',
    targetHeight: 1.8,
    rotationY: 0,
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
    weaponByTroop: {
      rifleman: 'AK',
      sniper: 'Sniper',
      rocket_soldier: 'RocketLauncher',
      medic: null,
    },
    clips: {
      idle: ['Idle_Shoot', 'Idle'],
      shoot: ['Idle_Shoot', 'Run_Shoot', 'Idle'],
      hit: ['HitReact'],
      death: ['Death'],
    },
    fadeDuration: 0.16,
  },
};

// Static prototype GLB models from sea_beach_security_complete_asset_pack.zip
// All exported Z-up in Blender -> rotate X by -PI/2 to align with Three.js Y-up
export const PACK_MODELS = {
  // Player turret weapons (rotY: Math.PI flips barrels forward toward -Z ocean!)
  weapon_light_mg: { url: '/assets/models/pack/weapons/models/light_machine_gun.glb', targetLength: 2.35, rotX: -Math.PI / 2, rotY: Math.PI, offsetY: 0.08, offsetZ: -0.95 },
  weapon_heavy_mg: { url: '/assets/models/pack/weapons/models/heavy_machine_gun.glb', targetLength: 2.65, rotX: -Math.PI / 2, rotY: Math.PI, offsetY: 0.1, offsetZ: -1.0 },
  weapon_minigun: { url: '/assets/models/pack/weapons/models/minigun.glb', targetLength: 2.55, rotX: -Math.PI / 2, rotY: Math.PI, offsetY: 0.1, offsetZ: -0.95 },
  weapon_autocannon: { url: '/assets/models/pack/weapons/models/autocannon.glb', targetLength: 2.95, rotX: -Math.PI / 2, rotY: Math.PI, offsetY: 0.1, offsetZ: -1.08 },
  // Ground vehicles
  tank: { url: '/assets/models/pack/tanks_and_vehicles/models/main_battle_tank.glb', targetLength: 5.8, rotX: -Math.PI / 2, rotY: 0, groundAlign: true },
  siege_tank: { url: '/assets/models/pack/tanks_and_vehicles/models/main_battle_tank.glb', targetLength: 8.6, rotX: -Math.PI / 2, rotY: 0, groundAlign: true },
  jeep: { url: '/assets/models/pack/tanks_and_vehicles/models/tactical_jeep.glb', targetLength: 4.1, rotX: -Math.PI / 2, rotY: 0, groundAlign: true },
  // Boats & warships (scaled dramatically so boss warships tower over flanking patrol boats!)
  speedboat: { url: '/assets/models/pack/naval_units/models/fast_attack_patrol_boat.glb', targetLength: 5.6, rotX: -Math.PI / 2, rotY: 0, groundAlign: true },
  landing_craft: { url: '/assets/models/pack/naval_units/models/landing_craft.glb', targetLength: 9.8, rotX: -Math.PI / 2, rotY: 0, groundAlign: true },
  patrol_warship: { url: '/assets/models/pack/naval_units/models/frigate.glb', targetLength: 22.0, rotX: -Math.PI / 2, rotY: 0, groundAlign: true },
  armed_warship: { url: '/assets/models/pack/naval_units/models/destroyer.glb', targetLength: 30.0, rotX: -Math.PI / 2, rotY: 0, groundAlign: true },
  battleship: { url: '/assets/models/pack/naval_units/models/battleship.glb', targetLength: 34.0, rotX: -Math.PI / 2, rotY: 0, groundAlign: true },
  // Aircraft
  dogfighter: { url: '/assets/models/pack/air_units_and_airstrikes/models/interceptor_jet.glb', targetLength: 5.4, rotX: -Math.PI / 2, rotY: 0, groundAlign: false },
  fighter_jet: { url: '/assets/models/pack/air_units_and_airstrikes/models/fighter_jet.glb', targetLength: 6.8, rotX: -Math.PI / 2, rotY: 0, groundAlign: false },
  helicopter: { url: '/assets/models/pack/air_units_and_airstrikes/models/attack_helicopter.glb', targetLength: 6.4, rotX: -Math.PI / 2, rotY: 0, groundAlign: false },
  gunship: { url: '/assets/models/pack/air_units_and_airstrikes/models/attack_helicopter.glb', targetLength: 9.4, rotX: -Math.PI / 2, rotY: 0, groundAlign: false },
};

export const TWIN_TURRET_CONFIG = {
  barrelSpacingX: 0.25,
  mountY: 0.095,
  muzzleZ: -2.02,
  recoilKick: 0.075,
  recoilRecovery: 18,
  gunLengthScale: 1.05,
};

// Optional local drop-in GLB/GLTF override map (no external CDNs).
// Place replacement files under public/assets/models/overrides/ and add an entry here:
//   tank: { url: '/assets/models/overrides/tank.glb', targetLength: 5.8, rotY: 0, groundAlign: true }
// See public/assets/models/REPLACEMENT_GUIDE.md for expected scales, axes, clips, and node names.
export const MODEL_OVERRIDES = {};
