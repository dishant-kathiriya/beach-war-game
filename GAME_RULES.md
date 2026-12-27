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
- **Core loop:** Main Menu → Campaign List → Level Map → prepare/upgrade → fight a 5-wave level → unlock next level & save progress → special boss Level 11 unlocks after Level 10. (Replaces the earlier single 20-wave mode.)
- **Campaigns:** **25 campaigns** generated from data formulas (not separate code), reusing the same level layout with 4 theme palettes (**beach**, **desert**, **snow**, **harbor**). Each campaign has **10 standard levels** (5 waves each; levels **3, 6, and 10** end with a boss) plus **Level 11** (special boss fight with a special reward, unlocked after clearing Level 10).
- **First build milestone:** Build **Campaign 1, Levels 1 to 3** first, verify the full loop, menus, upgrades, and browser save before unlocking all 25 campaigns.
- **Originality:** Original art, geometry, UI, and names only.
- **Visual mood:** Golden-hour sunset (warm low sunlight, glowing sky gradient, horizon haze; volumetric clouds in Step 15 and god rays/camera effects in Step 18).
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

## Campaign Mode, Themes & Scaling Formulas (Step 16 onward)
Replaces the earlier single 20-wave mode. All 25 campaigns and their levels are **generated procedurally from formulas in `src/data/campaigns.js`**, never separate per-campaign code.

- **Structure per campaign:**
  - **10 standard levels** (`5` waves per level). Levels **3, 6, and 10** end with a boss wave.
  - **Level 11 (Special Boss):** Unlocks after clearing Level 10; awards a special reward (bonus money / exclusive gun tier or skin).
- **4 themes (same layout, theme colors/lighting/sky only):**
  - `beach` (warm golden sunset sand & teal sea)
  - `desert` (ochre dunes, amber sky, arid rocky seafront)
  - `snow` (crisp frosted shore, icy slate water, pale dusk sky)
  - `harbor` (industrial concrete quay, steel-blue water, dusk lanterns/haze)
- **Scaling formulas (linear, easy to tune in `src/data/`):**
  - Campaign multiplier: `1 + 0.15 × (campaign - 1)` *(+15% enemy HP & damage per campaign)*
  - Level multiplier: `1 + 0.05 × (level - 1)` *(+5% enemy HP & damage per level)*
  - Total HP / damage multiplier: `campaignMult × levelMult`
  - Reward multiplier: `1 + 0.10 × (campaign - 1)` *(+10% rewards per campaign)*

| Campaign | Campaign Mult | Lvl 1 HP/DMG | Lvl 10 HP/DMG | Lvl 11 Special Boss | Reward Mult |
| --- | --- | --- | --- | --- | --- |
| **1** | `1.00×` | `1.00×` | `1.45×` | `1.50×` | `1.00×` |
| **10** | `2.35×` | `2.35×` | `3.41×` | `3.53×` | `1.90×` |
| **25** | `4.60×` | `4.60×` | `6.67×` | `6.90×` | `3.40×` |

*(Note: Linear scaling is used instead of compounding `1.15^24 ≈ 28.6×` so Campaign 25 remains playable with upgraded guns unlocked every 5 campaigns.)*

### Expanded Gun Progression & Fire Power (Step 16)
- Each gun has **Damage** and **Fire Rate** upgrades up to **level 10** (in addition to Cooling, Ammo box, Scope, and Skins).
- A stronger gun tier unlocks **every 5 campaigns** (Campaigns 1, 5, 10, 15, 20, 25).
- The **Gun Upgrade screen** displays visual stat bars for **Damage**, **Fire Rate**, **Magazine**, and **Reload**.

### New Screens & Persistence (Step 16)
- **Main Menu**, **Campaign List** (25 themed campaigns), **Level Map** (Levels 1–10 + locked/unlocked Level 11 special boss), and **Gun Upgrade** screen.
- Winning a level unlocks the next. **Browser `localStorage` saves** unlocked campaigns/levels, money, owned guns, and upgrade levels.

### Extra Combat Features (Step 17)
- **Twin guns** (dual-barrel alternating/paired fire mode).
- **Rocket button** (active player-fired rocket salvo with cooldown).
- **Paratroopers** (enemy troops descending under parachutes).
- **Bigger explosions** (layered fireballs, shockwaves, debris, and subtle hit shake).

## Graphics Quality Tiers (Step 12 onward)
Target **60 FPS**. Boats and warships must always match the ocean height (`getWaterHeight(x, z, t)`), and soldiers, troops, and ground vehicles must always match the terrain height (`getGroundHeight(x, z)`).

| Step | Feature | Low | Medium | High |
| --- | --- | --- | --- | --- |
| 12 | PBR materials | Diffuse + basic roughness (256 px) | 512 px color/normal/roughness | 1024 px PBR + anisotropic filtering |
| 12 | HDRI sky lighting | Low-res sunset PMREM (`0.45`) | PMREM (`0.85`) | PMREM (`1.05`) |
| 13 | Distant ridged fractal cliffs | Simple low-poly ridge silhouette | Medium-detail ridged cliffs | High-detail ridged cliffs + blend |
| 13 | Instanced procedural foliage | Minimal instances (`0` grass) | Moderate noise-placed instances | Full instanced palms, grass, rocks |
| 14 | Ocean wave spectrum | 4 layered Gerstner waves | 6 layered Gerstner waves | 8 layered Gerstner waves |
| 14 | Ocean reflections | No planar reflection pass | Half-res (`0.5×`) planar reflection | Higher-res (`0.75×`) planar reflection |
| 15 | Smoke/fire/spray/debris particles | Reduced particle caps | Standard instanced particles | High caps + soft fading spray/fire |
| 15 | Volumetric clouds & vapor | Layered sky streak (no ray-march) | 8-step ray-marched clouds | 16-step ray-marched clouds + vapor |
| 18 | Bloom | Off | Subtle `UnrealBloomPass` (half-res) | Tuned `UnrealBloomPass` |
| 18 | God rays | Off | Simple radial/cone shafts | Full sunset god-rays pass |
| 18 | Anamorphic lens streaks | Off | Off | Subtle horizontal sun/muzzle streaks |
| 18 | Color grading | ACES tone mapping only | ACES + lightweight LUT/grade | ACES + full color grade/LUT |
| 18 | Subtle motion blur | Off | Off | Subtle toggleable blur |

**Ocean wave recommendation:** Use **layered Gerstner waves** (not FFT) so the exact same analytical wave formula drives both vertex displacement on the GPU and CPU `getWaterHeight(x, z, t)` sampling for boat/warship buoyancy at 60 FPS without expensive GPU readbacks.

**Reflection comparison:** Use **planar reflection** for the open flat ocean (crisp off-screen sky/sun/ship/cliff reflections without edge artifacts). Use **screen-space reflections (SSR)** only if worth the cost — e.g. optional on **High** for close-up wet sand — never as the primary ocean reflection.

## Testing Checklist (for later steps)
- [ ] Every enemy and boss can be killed and pays the correct scaled reward.
- [ ] You cannot buy anything without enough money.
- [ ] The next wave starts only after all enemies are gone.
- [ ] Boss warning and large boss health bar appear automatically on levels 3, 6, 10, and special boss level 11.
- [ ] Gun can aim high enough to hit dogfighter planes, fighter jets, helicopters, and paratroopers, and Rocket soldiers deal anti-air damage.
- [ ] Boats/warships stay flush with the water height and troops/ground units stay flush with the terrain height at every quality level.
- [ ] Low, Medium, and High quality settings all work and target 60 FPS (Low is fastest).
- [ ] Campaign 1 Levels 1–3 unlock sequentially and save progress, money, guns, and upgrades in `localStorage`.
- [ ] The game stays smooth with 50 enemies on screen.
