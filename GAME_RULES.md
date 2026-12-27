# GAME_RULES.md — Sea Beach Security

## Core Development Rules
- **Game:** Sea Beach Security, a 3D wave-based beach defence game.
- **Stack:** Three.js, Vite, plain JavaScript modules.
- **Architecture:** Keep game numbers in `src/data`. One system per file.
- **Scope:** Do only the step asked for, and don't break working features.
- **Verification:** After each step, explain how to run and test it.

## Folder Structure
```text
src/
  main.js          start the game and the loop
  data/            scene.js, weapons.js, enemies.js, waves.js
  world/           sky.js, ocean.js, beach.js, lights.js
  entities/        player.js, enemy.js, troop.js, projectile.js
  systems/         waves.js, economy.js, combat.js, airstrike.js
  render/          postprocessing.js, instancing.js
  ui/              hud.js, shop.js, loadout.js
public/assets/     models, textures, sounds, LUT
```

## Confirmed Design Decisions
- **Core loop:** Prepare → fight a wave → collect rewards → shop → harder wave. Lose when base health reaches `0`; win by surviving wave `20`.
- **Visual mood:** Golden-hour sunset (warm low sunlight, glowing sky gradient, horizon haze; god rays later in Step 10).
- **Camera & framing:** Elevated concrete/sandbag bunker looking straight out to sea (`-Z`).
- **Aiming (Step 2+):** Free cursor aiming (pointer stays visible for shooting, shop, and air strike targeting).
- **Economy & shopping:** Kill rewards are added immediately during waves. Unspent money carries over between waves. A 30-second shop break follows each wave, with a button to start the next wave early.
- **Troops:** Hired troops persist across waves until killed and automatically fill preset sandbag/flank slots.
- **Base health & friendly fire:** One shared base health pool across the bunker line. Friendly fire is off (air strikes damage enemies only).
- **Rendering rules:** Use `THREE.PCFShadowMap` (not `PCFSoftShadowMap`) and `THREE.Timer` (not `THREE.Clock`, calling `timer.update()` each frame).

## Enemies and Rewards
Starting values to tune during testing:

| Enemy | Health | Reward | First wave | Behaviour |
| --- | --- | --- | --- | --- |
| Rifle soldier | 30 | $10 | 1 | Walks up the beach and shoots |
| Speedboat | 120 | $40 | 2 | Fast, drops 4 soldiers |
| Heavy gunner | 100 | $35 | 4 | Slow, high damage |
| Jeep | 200 | $60 | 5 | Fast, mounted gun |
| Landing craft | 400 | $120 | 7 | Drops 10 soldiers |
| Tank | 900 | $250 | 10 | Weak to rockets and air strikes |
| Helicopter | 350 | $150 | 12 | Flies over defences |
| Gunship boss | 3000 | $1,000 | 20 | Fires rockets, calls support |

## Weapons and Customization

| Machine gun | Price | Damage | Shots per second | Strength |
| --- | --- | --- | --- | --- |
| Light MG | Free | 10 | 10 | Balanced starter |
| Heavy MG | $800 | 28 | 6 | Boats and jeeps |
| Minigun | $2,000 | 9 | 30 | Crowds of soldiers |
| Autocannon | $3,500 | 70 | 3 | Vehicles and tanks |

Each gun has upgrades with 3 levels:
- **Barrel:** raises damage by 15% per level.
- **Cooling:** delays overheating by 20% per level.
- **Ammo box:** adds 25% more rounds per level.
- **Scope:** improves accuracy and zoom.
- **Skin:** changes the look only — desert, navy, or jungle camouflage.

## Troops, Health, and Air Strikes

| Purchase | Price | Effect |
| --- | --- | --- |
| Rifleman | $150 | Shoots the nearest soldier |
| Sniper | $350 | Long range, targets gunners first |
| Rocket soldier | $500 | Attacks vehicles and boats |
| Medic | $300 | Heals nearby troops |
| Repair base | $200 | Restores 25 health |
| Armour upgrade | $600 | Adds 50 maximum health |
| Air strike | $900 | Bombs a chosen area; 60 second cooldown |

## Wave Management
- Each wave has a **threat budget**: `100 + 60 × wave`. The game spends it on enemy types that are already unlocked.
- Enemy health grows by `8%` per wave.
- Every 5th wave is a heavy attack, and wave `20` is the Gunship boss.
- A `30` second shop break follows each wave, with a button to start early.
- Surviving a wave pays a bonus of `$100 + $25 × wave`.

## Testing Checklist (for later steps)
- [ ] Every enemy can be killed and pays the correct reward.
- [ ] You cannot buy anything without enough money.
- [ ] The next wave starts only after all enemies are gone.
- [ ] Restart resets health, money, troops, and waves.
- [ ] The game stays smooth with 50 enemies on screen.
