# Sea Beach Security: development guide

Prepared by Claude, 27 December 2026

## The game

A 3D wave-based beach defence game that runs in the browser. Enemies arrive by sea and air. You shoot soldiers, boats and vehicles, earn money for each kill, and spend it between waves on weapons, troops, health and air strikes.

The game loop is: **prepare → fight a wave → collect rewards → shop → harder wave**. You lose when the base reaches 0 health and win by surviving wave 20.

## Tools and setup

- **Node.js (LTS)** runs the project.
- **VS Code with the Antigravity extension**, or the standalone Antigravity IDE. Sign in with your Google account.
- **Three.js** draws the 3D graphics, and **Vite** runs the local server.

Run these in the terminal:

```
npm create vite@latest sea-beach-security -- --template vanilla
cd sea-beach-security
npm install
npm install three
npm run dev
```

Open the address shown in the terminal, usually `http://localhost:5173`.

## Folder structure

```
src/
  main.js          start the game and the loop
  data/            weapons.js, enemies.js, waves.js
  world/           ocean.js, beach.js, lights.js
  entities/        player.js, enemy.js, troop.js, projectile.js
  systems/         waves.js, economy.js, combat.js, airstrike.js
  render/          postprocessing.js, instancing.js
  ui/              hud.js, shop.js, loadout.js
public/assets/     models, textures, sounds, LUT
```

Keep all numbers in `data/`, so you can balance the game without touching the logic.

## Enemies and rewards

These are starting values to tune during testing.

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

## Weapons and customization

| Machine gun | Price | Damage | Shots per second | Strength |
| --- | --- | --- | --- | --- |
| Light MG | Free | 10 | 10 | Balanced starter |
| Heavy MG | $800 | 28 | 6 | Boats and jeeps |
| Minigun | $2,000 | 9 | 30 | Crowds of soldiers |
| Autocannon | $3,500 | 70 | 3 | Vehicles and tanks |

Each gun has upgrades with 3 levels:

- **Barrel** raises damage by 15% per level.
- **Cooling** delays overheating by 20% per level.
- **Ammo box** adds 25% more rounds per level.
- **Scope** improves accuracy and zoom.
- **Skin** changes the look only: desert, navy or jungle camouflage.

## Troops, health and air strikes

| Purchase | Price | Effect |
| --- | --- | --- |
| Rifleman | $150 | Shoots the nearest soldier |
| Sniper | $350 | Long range, targets gunners first |
| Rocket soldier | $500 | Attacks vehicles and boats |
| Medic | $300 | Heals nearby troops |
| Repair base | $200 | Restores 25 health |
| Armour upgrade | $600 | Adds 50 maximum health |
| Air strike | $900 | Bombs a chosen area; 60 second cooldown |

## Wave management

- Each wave has a **threat budget**: `100 + 60 × wave`. The game spends it on enemy types that are already unlocked.
- Enemy health grows by 8% per wave.
- Every 5th wave is a heavy attack, and wave 20 is the boss.
- A 30 second shop break follows each wave, with a button to start early.
- Surviving a wave pays a bonus of `$100 + $25 × wave`.

## Graphics

Add these after the game is playable.

| Feature | How to build it in Three.js | Use it for |
| --- | --- | --- |
| Procedural instancing | `InstancedMesh` with random position, size and rotation | Rocks, palms, grass, bullet casings |
| PBR textures | `MeshStandardMaterial` with color, normal and roughness maps | Sand, metal, wood, concrete |
| Planar reflections | The `Water` or `Reflector` add-on | Sea and wet sand |
| Emissive bloom | Emissive materials with `UnrealBloomPass` | Muzzle flashes, tracers, explosions |
| Volumetric light | A god-rays shader or transparent light cones | Sunset rays and searchlights |
| Color grading | ACES tone mapping and `LUTPass` | Warm, cinematic look |

Browser graphics have limits, so aim for a stylised realistic look rather than a console game. Offer Low, Medium and High settings and target 60 frames per second.

For free assets, try Poly Haven for textures and skies, and Kenney or Quaternius for models. Check each asset’s licence before you publish.

## Build it with Antigravity

Give the agent **one step at a time**. Test each step and commit it with Git before the next one.

First, save this as `GAME_RULES.md` in your project and ask the agent to read it:

```
Project: Sea Beach Security, a 3D wave defence game.
Stack: Three.js, Vite, plain JavaScript modules.
Keep game numbers in src/data. One system per file.
Do only the requested step. Do not break working features.
After each step, tell me how to test it.
```

Then use these prompts in order:

1. `Create a 3D scene with a beach, sea, sky, sunlight and a fixed camera behind a machine gun.`
2. `Add mouse aiming and shooting with tracers, overheating and reloading.`
3. `Add rifle soldiers that come from speedboats, with health, damage and a base health bar.`
4. `Add money rewards for kills and a HUD showing health, money, wave and ammo.`
5. `Add the wave system using the threat budget in GAME_RULES.md.` Copy the wave rules into that file first.
6. `Add a shop between waves for guns, upgrades, troops and base repair.`
7. `Add jeeps, landing craft, tanks, helicopters and the boss from data/enemies.js.`
8. `Add an air strike with target marker, planes, explosions and cooldown.`
9. `Add instancing, PBR materials and reflective water.`
10. `Add bloom, god rays, color grading and a graphics quality menu.`
11. `Add sound, pause, saved progress and performance fixes.`

Paste the enemy, weapon and price tables into the prompt when the agent creates the data files.

## Testing checklist

- [ ] Every enemy can be killed and pays the correct reward.
- [ ] You cannot buy anything without enough money.
- [ ] The next wave starts only after all enemies are gone.
- [ ] Restart resets health, money, troops and waves.
- [ ] The game stays smooth with 50 enemies on screen.

When a step fails, give the agent the exact error from the browser console (F12), what you did, and what you expected.
