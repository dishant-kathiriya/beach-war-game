# Sea Beach Security — Visual & Gameplay Overhaul Report

**Date:** 2026-12-30  
**Repository:** `e:\vscode extention\beach-war-game`  
**Stack:** Three.js (`^0.188.0`), Vite (`^8.4.6`), `three-mesh-bvh` (`^0.10.1`), plain ES modules (`src/`), CommonJS VS Code extension (`vscode-extension/extension.js`)

---

## 1. Current ("Before") Screenshot Analysis

Three baseline screenshots captured prior to the overhaul (`docs/screenshots/before/`) revealed the exact visual, framing, and progression defects:

1. **Menu & Progression Lock (`screenshots/before/before_menu.png`, `screenshots/before/before_campaign_lock.png`)**:
   - The main menu footer stated `Playable now: Campaign 1 · Levels 1–3 · Save stored in browser`.
   - On the Campaign 1 Level Map, Levels 4–10 and Special Boss Level 11 were permanently gated with `NEXT SLICE`, while Campaigns 2–25 were labeled `PREVIEW` because `CAMPAIGN_CONFIG.playableSlice` in `src/data/campaigns.js` was capped at `{ maxCampaign: 1, maxLevel: 3 }`.
   - Even after clearing Level 3, Level 4 remained unplayable.

2. **Weapon Framing & Battlefield Composition (`screenshots/before/before_gameplay_c1l1.png`)**:
   - **Center-screen gun occlusion:** The single-barrel `Light MG` sat directly at `x = 0` on a central green tripod with a central yoke plate, tall vertical side armor shields (`x = ±0.42`), and a center sight stem bisecting the player's crosshair sightline.
   - **Minimal battlefield depth:** The beach slope was largely bare sand with a single low sandbag ring, simple flanking hedgehogs, flat-shaded cliff cones, two plain palms, and boxy distant ship silhouettes without offshore islands, lighthouse landmarks, barbed wire, concrete dragon's teeth, overhead bunker canopy, or ground debris.
   - **Single soldier visibility:** Only one wading soldier appeared in deep shoreline surf without a deterministic multi-domain showcase wave (`?testWave=1`).

---

## 2. Reference Design Analysis (7 Visual Reference Screenshots)

Studying the 7 visual design reference screenshots (without using any image as a flat background plane, sprite, or fake 3D object) established five concrete 3D design targets:

1. **Lower-Left & Lower-Right Twin-Gun Framing:** Two heavy weapon assemblies positioned in the left and right lower foreground corners (`x ≈ ±0.68 m`) behind a low concrete-and-sandbag parapet, keeping the entire central firing lane (`x ∈ [-0.45, +0.45]`) open for clear target acquisition.
2. **Rich Mechanical Weapon Detail:** Perforated/slotted barrel cooling shrouds, flash suppressors / slotted tank muzzle brakes, brushed steel receivers with top covers & reciprocating charging bolts, outboard olive ammo cans/drums with brass clasp latches, curved linked brass ammo belts, and spent brass casings collecting on the bunker deck.
3. **Layered Invasion Composition:**
   - *Immediate foreground:* Twin guns, stacked burlap sandbag arc with low center sightline, weathered concrete deck, flank ammo crates, fuel drums, field radio with whip antenna, and overhead timber/camo-netting canopy with shaded corner bunker lamp.
   - *Midground beach:* Track-marked wet-to-dry sand with pebbles/shells, shoreline Czech steel hedgehogs, concertina barbed wire, concrete dragon's teeth, flanking octagonal concrete pillboxes, coastal watchtower, charred flank vehicle wrecks, and advancing infantry/tanks.
   - *Ocean & horizon:* Animated Gerstner surf with lacy shoreline foam, planar ocean reflections (`MED+`), landing craft/warships, distant horizon fleet silhouettes, rugged coastal cliffs, and offshore islands including a lighthouse island with a rotating beacon.
4. **Combined-Arms Combat Readability:** Distinct ground infantry, heavy gunners, jeeps, main battle tanks, dogfighters, fighter jets, attack helicopters, speedboats, landing craft, and warships with moving parts and event-driven combat VFX (muzzle flashes, tracers, dust puffs, water splashes, scorch decals, damage smoke, and multi-layered explosions).
5. **Atmospheric Depth Across Theatres:** Distinct lighting, sky, cloud, ocean, cliff, island, and foliage palettes across `beach`, `desert`, `snow`, and `harbor` campaigns.

---

## 3. Models Replaced & Upgraded

| Asset / Category | Upgrade Summary | Files |
|---|---|---|
| **Player Weapons (All 5 Playable Classes + 5 Campaign Tiers)** | Replaced single center-mounted weapon rigs with **bespoke lateral twin-gun assemblies** (`barrelSpacingX = 0.68`, `mountY = -0.14`, `toeInYaw = 0.025`) for `light_mg`, `heavy_mg`, `minigun` (dual 6-barrel `rotaryClusters`), `twin_mg`, and `autocannon` (hydraulic brass recuperators + 2-chamber tank muzzle brakes + side scopes), plus campaign tiers (`stormbreak_twin`, `vanguard_rotary`, `ironcrest_cannon`, `tidefall_flak`, `solstice_railgun`). Preserved `MODEL_OVERRIDES` compatibility. | `src/entities/player.js`, `src/data/models.js`, `src/data/weapons.js`, `src/systems/loadout.js` |
| **Ground Vehicles & Infantry** | Articulated `jeep`, `tank`, and `siege_tank` with distance-synced rotating wheels/UV-scrolled treads, 4-point terrain alignment, independent traversing turrets, recoiling barrels, whip antennas, and low-HP engine smoke. Upgraded `heavy_gunner` procedural soldier with armored plate carrier, helmet/visor, ammo pack, and box-fed MG; fixed hit-flinch (`model.visual`) and skeletal `'hit'` animation recovery. | `src/render/vehicles.js`, `src/entities/enemy.js`, `src/render/models.js` |
| **Naval Fleet & Aircraft** | Upgraded `speedboat`, `landing_craft` (animated bow ramp), `patrol_warship`, `armed_warship`, and `battleship` (rotating radar, destructible turrets, wave buoyancy); upgraded `dogfighter`, `fighter_jet`, `helicopter`, and `gunship` (propellers, rotors, banking, contrails, bombing runs) and enabled `createOverrideModelWrapper` across all air/boss/naval spawners. | `src/render/fleet.js`, `src/entities/enemy.js`, `src/data/fleet.js` |
| **Battlefield & Horizon Props** | Added overhead timber-and-camo canopy with diagonal corner knee braces and a cleanly suspended shaded corner bunker lamp, stacked pillowed burlap sandbags with cinch cords, flank ammo crates/drums/radio, Czech hedgehogs, concrete dragon's teeth, concertina wire coils, flanking concrete pillboxes, watchtower, charred flank wrecks, offshore islands + lighthouse island with soft additive beacon glow, curved segmented palm trunks with multi-tier crowns, and horizon silhouette ships; batched static geometry and instanced fortifications to cut draw calls roughly in half. | `src/world/beach.js`, `src/render/instancing.js`, `src/data/terrain.js` |

*Custom GLB replacements remain supported via `MODEL_OVERRIDES` in `src/data/models.js` (`public/assets/models/REPLACEMENT_GUIDE.md`).*

---

## 4. Materials, Shaders & Lighting Improvements

- **Sand, Concrete, Burlap, Rock & Gun Metal PBR (`src/render/textures.js`, `src/world/beach.js`):** Procedural diffuse, roughness, and normal maps scaled by tier (`256 / 512 / 1024 px`, `1×–16×` anisotropy) with tire/tread track darkening and instanced pebbles/shells on the beach approach.
- **Gerstner Ocean & Shoreline Foam (`src/world/ocean.js`, `src/data/water.js`):** 4/6/8/8 analytical Gerstner waves synced between GPU vertex displacement and CPU `getWaterHeight(x, z, t)` buoyancy, Schlick Fresnel, lacy procedural shoreline surf foam (`ShaderMaterial` in `beach.js`), and planar `Reflector` reflections on `MED+`.
- **Ray-Marched Sky & Wind-Sway Vegetation (`src/world/sky.js`, `src/render/instancing.js`):** Fixed GLSL loop bound (`i < 24`) so `ULTRA` executes full 24-step ray-marched clouds (`0/8/16/24` across `LOW/MED/HIGH/ULTRA`); added `onBeforeCompile` wind sway shaders to instanced palm trunks, frond crowns, and beach grass, plus live 4-theatre tinting (`terrainFoliage.applyTheme`, `environment.applyTheme`).
- **HDR Post-Processing (`src/render/postprocessing.js`, `src/data/postprocessing.js`):** Upgraded `EffectComposer` to `THREE.HalfFloatType` on `MED+` with selective `UnrealBloomPass` (`threshold >= 0.96`), sunset god rays, subtle anamorphic streaks (`HIGH+`), vignette, and color grading while preserving `THREE.ACESFilmicToneMapping` and `THREE.PCFShadowMap`.

---

## 5. Camera & Weapon Framing Corrections

- Removed the central green tripod, central yoke plate, tall center armor shields, and central sight stem from `x ∈ [-0.45, +0.45]`.
- Positioned twin weapon assemblies laterally (`x = ±0.68 m`, `y = -0.14 m`, `toeInYaw = 0.025 rad`) on low pintle cradles behind the sandbag arc, keeping the center crosshair firing lane completely unobstructed.
- Updated `src/systems/combat.js` to compute steady aim from the midpoint of `turret.muzzleAnchors[0]` and `[1]`, fire alternating tracers from each barrel, pass `ejectPos` from `turret.ejectionAnchors` to `projectile.js`, spin dual `rotaryClusters` on Minigun/Vanguard Rotary, reciprocate bolt handles & linked belt rounds, and animate reload dips and weapon switches (`1–5`).

---

## 6. Enemy Visibility Corrections (All 7 Root Causes Resolved)

1. **Premature `SkinnedMesh` Frustum Culling:** Disabled `frustumCulled = false` across instantiated GLTF/GLB/procedural enemy and troop meshes (`src/render/models.js`, `src/entities/enemy.js`, `src/entities/troop.js`).
2. **Off-Screen Fighter Jet Cooldown & Warning:** Constrained `fighter_jet` `passStartX <= 22`, reduced `cooldownBetweenRuns` to `1.4s`, and implemented a visible banking turnaround inside `|x| <= 22, z ∈ [-62, -42]`.
3. **Paratrooper Narrow-Viewport Clipping:** Clamped `paratrooper` `dropY <= 9.0` and `dropXLimit <= 10.0`.
4. **Off-Screen / Prop-Clipped Ground Vehicles:** Clamped `jeep`, `tank`, and `siege_tank` `entryX` to `±17.5` (`entryZ: -21.5`) and kept the mid-beach vehicle approach corridor (`|x| <= 18.5, z ∈ [-24, -18]`) clear of flank wrecks and shoreline obstacles.
5. **Deep-Water Infantry Spawns:** Moved infantry `wadeSpawnZ` from `-36.5` to `-30.5` in shallow surf so soldiers stay visible above wave crests.
6. **Long Retreating Vessel Tail:** Despawned retreating `speedboat` / `landing_craft` at `z <= -66` after troop drop completes so `enemiesRemaining` never lingers on fogged-out retreating hulls.
7. **Hit-Flinch, Animation Recovery, Immediate Wave Spawn & Spawner Overrides:** Assigned `model.visual` on soldier/heavy gunner models, guarded `hitReactTimer` recovery back to `'walk'`/`'shoot'`, set initial `spawnTimer = 0` on wave start so Level 1 enemies enter immediately, scoped live domain bounds clamping strictly to `!enemy.dead`, and enabled `createOverrideModelWrapper` across all air/naval/boss spawners.
- **Deterministic Test Wave (`?testWave=1` / `window.__SBS_DEBUG__.triggerTestWave()`):** Added `waves.startTestWave()` (`src/systems/waves.js`) and wired `?testWave=1` in `src/main.js` (isolated via `testWaveActive` so real `localStorage` progression/money is never mutated) to showcase infantry, heavy gunner, tank, dogfighter, helicopter, and speedboat simultaneously without changing normal Campaign 1 Level 1 pacing.

---

## 7. Campaign Progression Fix (`25 Campaigns × 11 Levels`)

- **`src/data/campaigns.js`:** Opened `CAMPAIGN_CONFIG.playableSlice` to `{ maxCampaign: 25, maxLevel: 11 }`.
- **`src/systems/save.js`:** Updated `sanitizeSave()` to reconcile pre-existing legacy saves so `levelsByCampaign[c]` is at least `Math.min(11, maxCleared + 1)` and clearing Level 10 unlocks Level 11 plus Campaign `c + 1` Level 1 (`c < 25`).
- **`src/ui/menus.js`:** Replaced `PREVIEW` / `NEXT SLICE` restrictions with `UNLOCKED` / `LOCKED` campaign badges and `CLEARED` / `PLAY` / `LOCKED` level statuses; updated the main menu note to `All 25 Campaigns · Levels 1–11 (Special Boss unlocks after Level 10) · Save stored in browser`.
- **`src/main.js` & `src/ui/hud.js`:** Added Level 11 -> `(activeCampaign + 1, 1)` `Next Campaign` progression and dynamic victory subtitles for Level 1–9, Level 10, Level 11, Campaign 25 final clear, and non-persisting test waves.

---

## 8. Four-Profile Quality Scaling & RTX 3050 4GB VRAM Budget

| Tier | Default Context | Textures / Aniso | Shadows (`PCFShadowMap`) | Ocean Waves / Reflection | Clouds / Post-FX | Foliage / Obstacles / Ships |
|---|---|---|---|---|---|---|
| **`LOW`** | Unsaved VS Code Webview default (`window.__SBS_WEBVIEW__ === true`) | `256 px` · `1×` · Normal OFF | `1024` (`castShadows: false`) | 4 waves · Planar OFF (`56×36`) | 0 cloud steps · Bloom OFF | 4 palms · 0 grass · 4 hedgehogs · 1 ship |
| **`MED`** | Unsaved Browser default | `512 px` · `4×` · Normal ON | `2048` | 6 waves · Planar `0.50×` (`88×52`) | 8 steps · `HalfFloat` Bloom + Grade | 10 palms · 42 grass · 8 hedgehogs · 3 ships |
| **`HIGH`** | User selectable | `1024 px` · `8×` · Normal ON | `2048` | 8 waves · Planar `0.75×` (`112×68`) | 16 steps · Bloom + God Rays + Streaks | 16 palms · 95 grass · 12 hedgehogs · 4 ships |
| **`ULTRA`** | User selectable (never forced default) | `1024 px` · `16×` · Normal ON | `4096` | 8 waves · Planar `0.85×` (`144×88`) | 24 steps · `samples <= 2` MSAA + Full FX | 22 palms · 165 grass · 16 hedgehogs · 5 ships |

**4GB VRAM Safeguards:** Procedural maps capped at `<= 1024 px`, Webview DPR capped at `1.0` (`LOW`) / `1.25` (`MED+`), browser DPR capped at `2.0`, `ULTRA` MSAA capped at `2` samples (auto-dropping to `0` above `2.5M` backing pixels), `ULTRA` planar `reflectionScale` capped at `0.85`, and pooled `InstancedMesh` particles (`maxDecals = 48`, `maxCasings <= 200`).

---

## 9. Before & After Screenshots (Captured Live)

### Before Overhaul
- **Main Menu (`before_menu.png`):**  
  ![Before Main Menu](screenshots/before/before_menu.png)
- **Post-Level-3 Progression Lock (`before_campaign_lock.png`):**  
  ![Before Campaign Lock](screenshots/before/before_campaign_lock.png)
- **Center-Blocked Gameplay (`before_gameplay_c1l1.png`):**  
  ![Before Gameplay C1L1](screenshots/before/before_gameplay_c1l1.png)

### After Overhaul
- **Deterministic Combined-Arms Test Wave (`?testWave=1&fps=1`, `MED` — `CALLS 626 · TRIS 128257`):** Twin Light MGs framing a clear center lane, diagonal canopy braces + suspended bunker lamp, 3 rifle soldiers, heavy gunner, tank advancing from the right flank, speedboat, helicopter, dogfighter with contrail, soft lighthouse beacon, and horizon fleet:  
  ![After Test Wave](screenshots/after/after_gameplay_testwave.png)
- **`ULTRA` Quality + Twin Autocannon (`CALLS 604 · TRIS 190287`):** Twin Autocannons active (`20/20`), high-detail tank with whip antenna, infantry with HP bar & hit-marker, helicopter, dogfighter, speedboat, `4096` shadows, and 24-step volumetric sky/bloom:  
  ![After Ultra Quality](screenshots/after/after_quality_ultra.png)
- **`LOW` Quality / VS Code Webview Default (`window.__SBS_WEBVIEW__ = true` — `CALLS 131 · TRIS 48120`):** Active `C1 · L1 · W1/5` gameplay defaulting automatically to `LOW` with lightweight `131` draw calls, shadows disabled (`castShadows: false`), twin Light MGs, and an advancing rifle soldier visible in the left surf:  
  ![After Low Quality Webview Default](screenshots/after/after_quality_low.png)
- **Post-Level-3 Unlock (`after_campaign_unlocked.png`):** Levels 1–3 marked `CLEARED`, Level 4 unlocked `PLAY`, Levels 5–11 `LOCKED`, and zero `NEXT SLICE` restrictions:  
  ![After Campaign Unlocked](screenshots/after/after_campaign_unlocked.png)
- **Campaign 1 Level 1 Normal Pacing (`MED` — `CALLS 300 · TRIS 126061`):** Unhurried `C1 · L1 · W1/5` combat with planar ocean reflections and an advancing rifle soldier entering along the left surf line:  
  ![After Gameplay C1L1](screenshots/after/after_gameplay_c1l1.png)
- **Campaign 2 Desert Theatre Theme (`MED` — `CALLS 300 · TRIS 126061`):** Ochre desert sand, warm desert sky/lighting, desert-tinted cliffs and islands, and an advancing rifle soldier visible in the left surf:  
  ![After Desert Theme](screenshots/after/after_theme_desert.png)

---

## 10. Build & Automated Verification Results

| Command / Check | Outcome | Summary |
|---|---|---|
| `npm.cmd run build` | **PASS (exit 0)** | Vite v8.4.6 transformed 69 modules (`dist/index.html` `0.45 kB`, CSS `29.52 kB`, JS `1,074.27 kB` / `289.35 kB` gzip). |
| `npm.cmd run build:extension` | **PASS (exit 0)** | Rebuilt with `--base=./`, copied to `vscode-extension/media/`, rewrote `/assets/` -> `assets/`, kept 19 referenced models (pruned 22 unused files, `301.3 KB`), verified **zero external CDN URLs**. |
| `node tests/verify_overhaul.mjs --screenshots` | **PASS (exit 0)** | Verified extension media hygiene, `THREE.PCFShadowMap`, `THREE.Timer`, 24-step clouds, Ultra model fidelity, Webview `LOW` default (`131` calls on C1L1; `testWave` tier scaling `LOW 249 / MED 590 / HIGH 600 / ULTRA 606` calls, `47,616` to `190,383` tris), `25 × 11` campaign unlock, legacy save reconciliation, live `?testWave=1` (save isolation, LMB fire, R reload, keys `1–5`, `LOW/MED/HIGH/ULTRA` switching), post-L3 unlock, C1L1 enemy spawn, and C2 Desert theme with **0 console errors, 0 exceptions, and 0 HTTP >=400 failures**. |

---

## 11. Remaining Limitations

- **Headless Software WebGL Frame Rate:** Automated browser screenshots were captured under headless Microsoft Edge with `--use-angle=swiftshader` (CPU software rasterization, `1–3 FPS`), so frame-time numbers in those captures reflect software emulation rather than native GPU hardware (`RTX 3050` laptop hardware profiling was not executed in this environment).
- **Procedural vs. Custom External GLB Hero Art:** Player twin-gun assemblies, battlefield fortifications, and procedural fallback soldiers/obstacles use custom Three.js PBR geometry rather than external high-poly photogrammetry/sculpted `.glb` packs; teams wanting bespoke external `.glb` models can drop them into `public/assets/models/overrides/` via `MODEL_OVERRIDES` (`public/assets/models/REPLACEMENT_GUIDE.md`).
- **Large Main Bundle Warning:** Vite reports the single JS chunk (`~1,074 kB` minified / `~289 kB` gzipped) exceeds `500 kB` because Three.js and game modules bundle together for straightforward offline VS Code Webview packaging.
