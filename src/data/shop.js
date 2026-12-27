export const BASE_PURCHASES = {
  repair: {
    id: 'repair',
    name: 'Repair base',
    price: 200,
    healAmount: 25,
    desc: 'Restores 25 health',
    icon: '/assets/icons/repair.svg',
  },
  armour: {
    id: 'armour',
    name: 'Armour upgrade',
    price: 600,
    maxHealthBonus: 50,
    desc: 'Adds 50 maximum health',
    icon: '/assets/icons/armour.svg',
  },
};

export const TROOP_TYPES = {
  rifleman: {
    id: 'rifleman',
    name: 'Rifleman',
    price: 150,
    desc: 'Shoots the nearest soldier',
    icon: '/assets/icons/rifleman.svg',
    health: 60,
    damage: 8,
    fireInterval: 0.85,
    range: 48,
    tracerSpeed: 150,
    tracerColor: 0xffe48c,
    targetMode: 'nearest_soldier',
    colors: { uniform: 0x4f6b47, helmet: 0x354a30, skin: 0xd0a884, weapon: 0x2f353d },
  },
  sniper: {
    id: 'sniper',
    name: 'Sniper',
    price: 350,
    desc: 'Long range, targets gunners first',
    icon: '/assets/icons/sniper.svg',
    health: 50,
    damage: 32,
    fireInterval: 2.1,
    range: 95,
    tracerSpeed: 230,
    tracerColor: 0xb0f0ff,
    targetMode: 'gunner_then_threat',
    colors: { uniform: 0x807052, helmet: 0x5d503a, skin: 0xd0a884, weapon: 0x262b30 },
  },
  rocket_soldier: {
    id: 'rocket_soldier',
    name: 'Rocket soldier',
    price: 500,
    desc: 'Attacks vehicles, boats and air',
    icon: '/assets/icons/rocket.svg',
    health: 70,
    damage: 55,
    fireInterval: 2.6,
    range: 110,
    tracerSpeed: 72,
    tracerColor: 0xff8f40,
    antiAirMultiplier: 1.6,
    targetMode: 'boat_then_vehicle',
    colors: { uniform: 0x455866, helmet: 0x2d3b45, skin: 0xd0a884, weapon: 0x525d3c },
  },
  medic: {
    id: 'medic',
    name: 'Medic',
    price: 300,
    desc: 'Heals nearby troops',
    icon: '/assets/icons/medic.svg',
    health: 65,
    healAmount: 14,
    healInterval: 2.5,
    healRadius: 16,
    targetMode: 'heal',
    colors: { uniform: 0x627380, helmet: 0xf2f4f7, skin: 0xd0a884, badge: 0x4cd964 },
  },
};

export const TROOP_ORDER = ['rifleman', 'sniper', 'rocket_soldier', 'medic'];

// 6 preset flank slots on top of the bunker deck (y = 2.2), keeping the center gun view clear
export const TROOP_SLOTS = [
  [-2.75, 2.2, -0.95],
  [2.75, 2.2, -0.95],
  [-4.35, 2.2, -0.85],
  [4.35, 2.2, -0.85],
  [-5.85, 2.2, -0.7],
  [5.85, 2.2, -0.7],
];

export const SHOP_CONFIG = {
  maxTroopSlots: TROOP_SLOTS.length,
  strayEnemyShotChanceToTroop: 0.3,
  troopDeathFadeDuration: 0.45,
};

export const DEV_TEST_MONEY = 5000;
