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
- **Visual mood:** Golden-hour sunset (warm low sunlight, glowing sky gradient, horizon haze; volumetric clouds in Step 15 and god rays/camera effects in Step 16).
- **Camera & framing:** Elevated concrete/sandbag bunker looking straight out to sea (`-Z`).
- **Aiming:** Free cursor aiming (pointer stays visible for shooting, shop, and air strike targeting). Raise the gun's upward aim limit (`maxPitch`) in the aircraft step (Step 9) so planes can be hit.
- **Economy & shopping:** Kill rewards are added immediately during waves. Unspent money carries over between waves. A 60-second shop break follows each wave, with a button to start the next wave early.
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
| Jeep | 200 | $60 | 5 | Fast, mounted machine gun vehicle |
| Landing craft | 400 | $120 | 7 | Drops 10 soldiers |
| Dogfighter plane | 150 | $90 | 8 | Circles and strafes the base |
| Patrol warship | 900 | $220 | 9 | Fires deck guns from the sea |
| Tank | 900 | $250 | 10 | Weak to rockets and air strikes |
| Fighter jet | 250 | $140 | 11 | Fast bombing runs with a warning |
| Helicopter | 350 | $150 | 12 | Flies over defences |

## Boss Waves
Bosses appear automatically every 5th wave with a **boss warning** and a **large boss health bar**:

| Wave | Boss | Health | Reward | Behaviour |
| --- | --- | --- | --- | --- |
| 5 | Armed warship | 1500 | $500 | Heavy coastal warship firing deck guns from the sea |
| 10 | Siege tank | 3000 | $800 | Heavily armoured tank boss; weak to rockets and air strikes |
| 15 | Gunship | 3000 | $1,000 | Moved from wave 20; fires rockets and calls support |
| 20 | Battleship | 8000 | $2,500 | Massive warship with separate destructible turrets |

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
| Rocket soldier | $500 | Attacks vehicles, boats, warships, and aircraft (anti-air damage) |
| Medic | $300 | Heals nearby troops |
| Repair base | $200 | Restores 25 health |
| Armour upgrade | $600 | Adds 50 maximum health |
| Air strike | $900 | Bombs a chosen area; 60 second cooldown |

## Wave Management
- Each wave has a **threat budget**: `100 + 60 × wave`. The game spends it on enemy types that are already unlocked.
- Enemy health grows by `8%` per wave.
- Every 5th wave is a **boss wave** (waves `5`, `10`, `15`, and `20`) with a boss warning and a large boss health bar.
- A `60` second shop break follows each wave, with a button to start early.
- Surviving a wave pays a bonus of `$100 + $25 × wave`.

## Graphics Quality Tiers (Step 12 onward)
Target **60 FPS**. Boats and warships must always match the ocean height (`getWaterHeight(x, z, t)`), and soldiers, troops, and ground vehicles must always match the terrain height (`getGroundHeight(x, z)`).

| Step | Feature | Low | Medium | High |
| --- | --- | --- | --- | --- |
| 12 | PBR materials | Diffuse + basic roughness (512 px / shared) | Full 1K color/normal/roughness | Full 1K/2K PBR + anisotropic filtering |
| 12 | HDRI sky lighting | Baked/low-res sunset gradient + PMREM | 1K HDRI PMREM environment | 2K HDRI PMREM environment |
| 13 | Distant ridged fractal cliffs | Simple low-poly ridge silhouette | Medium-detail ridged cliffs | High-detail ridged cliffs + blend |
| 13 | Instanced procedural foliage | Minimal instances (palms/rocks) | Moderate noise-placed instances | Full instanced palms, grass, rocks |
| 14 | Ocean wave spectrum | 3–4 layered Gerstner waves | 6 layered Gerstner waves | 8 layered Gerstner waves |
| 14 | Ocean reflections | Env-map specular + sun glint | Half-res planar ocean reflection | High-res planar reflection (optional SSR on wet sand only if within 60 FPS) |
| 15 | Smoke/fire/spray/debris particles | Reduced particle caps | Standard instanced particles | High caps + soft fading spray/fire |
| 15 | Volumetric clouds & vapor | Layered sky cloud cards (no ray-march) | Half-res ray-marched clouds (low step count) | Higher-step ray-marched clouds + light vapor |
| 16 | Bloom | Off (or cheap additive glow) | Subtle `UnrealBloomPass` (half-res) | Tuned `UnrealBloomPass` |
| 16 | God rays | Off | Simple radial/cone shafts | Full sunset god-rays pass |
| 16 | Anamorphic lens streaks | Off | Off | Subtle horizontal sun/muzzle streaks |
| 16 | Color grading | ACES tone mapping only | ACES + lightweight LUT/grade | ACES + full color grade/LUT |
| 16 | Subtle motion blur | Off | Off | Subtle velocity/frame blur (toggleable) |

**Ocean wave recommendation:** Use **layered Gerstner waves** (not FFT) so the exact same analytical wave formula drives both vertex displacement on the GPU and CPU `getWaterHeight(x, z, t)` sampling for boat/warship buoyancy at 60 FPS without expensive GPU readbacks.

**Reflection comparison:** Use **planar reflection** for the open flat ocean (crisp off-screen sky/sun/ship/cliff reflections without edge artifacts). Use **screen-space reflections (SSR)** only if worth the cost — e.g. optional on **High** for close-up wet sand — never as the primary ocean reflection.

## Testing Checklist (for later steps)
- [ ] Every enemy and boss can be killed and pays the correct reward.
- [ ] You cannot buy anything without enough money.
- [ ] The next wave starts only after all enemies are gone.
- [ ] Boss warning and large boss health bar appear automatically on waves 5, 10, 15, and 20.
- [ ] Gun can aim high enough to hit dogfighter planes, fighter jets, and helicopters, and Rocket soldiers deal anti-air damage.
- [ ] Boats/warships stay flush with the water height and troops/ground units stay flush with the terrain height at every quality level.
- [ ] Low, Medium, and High quality settings all work and target 60 FPS (Low is fastest).
- [ ] Restart resets health, money, troops, and waves.
- [ ] The game stays smooth with 50 enemies on screen.
