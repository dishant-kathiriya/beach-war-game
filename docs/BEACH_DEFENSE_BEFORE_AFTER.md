# Sea Beach Security — Before & After Upgrade Report

**Date:** 2026-12-29  
**Baseline Commit:** `44ceb09` (VS Code Extension `0.3.0`)  
**Companion Gap Analysis:** [BEACH_DEFENSE_GAP_ANALYSIS.md](file:///e:/vscode%20extention/beach-war-game/docs/BEACH_DEFENSE_GAP_ANALYSIS.md)  
**Important Honesty Note:** Automated live browser screenshot capture is unavailable in this environment (`DevToolsActivePort` not active in Chrome). Therefore, **no fake screenshots are claimed or generated here**. All changes below are verified by production Vite builds, VS Code extension media builds, and Node.js structural/module checks. Use the manual visual checklist in Section 4 to capture matching before/after screenshots (`F3` overlay ON for FPS/CALLS/TRIS).

---

## 1. Before vs. After by System

| System | Before (`44ceb09`) | After (Current Working Tree) | Key Files |
|---|---|---|---|
| **Player Weapons (First-Person Foreground)** | `light_mg`, `heavy_mg`, `minigun`, `autocannon` hid the procedural turret and mounted tiny static untextured blockout GLBs (`3.7–10 KB`). Only `twin_mg` used the detailed PBR rig. | **All 5 playable weapons** use bespoke articulated PBR assemblies with brushed steel normal/roughness maps, brass ammo belts/chutes, cooling shrouds/bands, sights/optics, and live camo skin support (`Standard`, `Desert`, `Navy`, `Jungle`). `MODEL_OVERRIDES` remains active for future user GLBs. | [player.js](file:///e:/vscode%20extention/beach-war-game/src/entities/player.js) |
| **Weapon Animations & Game Feel** | Instant weapon swap, static reload progress bar only, non-spinning minigun barrels, flat camera during bursts. | Live **6-barrel rotary Minigun spin** (spin-up + smooth coast-down), **bolt-handle kick** per shot & reload rack, **reload dip/tilt animation**, **weapon-switch drop/raise arc**, and damped **firing camera kickback** (automatically disabled under `prefers-reduced-motion`). | [combat.js](file:///e:/vscode%20extention/beach-war-game/src/systems/combat.js), [player.js](file:///e:/vscode%20extention/beach-war-game/src/entities/player.js), [main.js](file:///e:/vscode%20extention/beach-war-game/src/main.js) |
| **Battlefield Environment & Scale** | Plain beach slope, single bunker slab, sandbag arc, 6 coastal rocks, ridged cliffs, palms/grass/flank rocks. Center and flanks looked sparse. | Rich layered coastal military environment: **bunker ammo crates w/ brass latches, olive & red fuel drums, field radio w/ whip antenna, steel lip trim**; instanced **Czech steel hedgehogs**, **concrete dragon's teeth**, **concertina barbed-wire coils**, **flanking octagonal concrete pillboxes w/ dark firing slits**, **elevated coastal watchtower**, **charred flank vehicle wrecks**, and **distant anchored naval silhouette fleet** beyond play horizon (clear center sightline!). | [beach.js](file:///e:/vscode%20extention/beach-war-game/src/world/beach.js), [instancing.js](file:///e:/vscode%20extention/beach-war-game/src/render/instancing.js), [terrain.js](file:///e:/vscode%20extention/beach-war-game/src/data/terrain.js) |
| **Theatre Biomes / Themes** | Every campaign rendered the exact same golden-hour sunset beach. | Live **4-theatre palette switching** (`beach`, `desert`, `snow`, `harbor`) updating sky gradient, sun angle/color/intensity, hemisphere ambient bounce, cloud colors, horizon fog, ocean shallow/deep/foam/specular colors, and beach terrain vertex colors + exposure. | [themes.js](file:///e:/vscode%20extention/beach-war-game/src/data/themes.js), [sky.js](file:///e:/vscode%20extention/beach-war-game/src/world/sky.js), [ocean.js](file:///e:/vscode%20extention/beach-war-game/src/world/ocean.js), [lights.js](file:///e:/vscode%20extention/beach-war-game/src/world/lights.js), [beach.js](file:///e:/vscode%20extention/beach-war-game/src/world/beach.js), [postprocessing.js](file:///e:/vscode%20extention/beach-war-game/src/render/postprocessing.js), [main.js](file:///e:/vscode%20extention/beach-war-game/src/main.js) |
| **Combat Feedback & Damage Visuals** | White hit flash & death smoke; alive damaged vehicles looked pristine until exploding. | **Infantry hit-flinch recoil** (`flinchZ` spring-back along `-Z` on non-lethal hits + `'hit'` animation during advance/walk/shoot) and **escalating dark engine smoke** on alive armored vehicles below `48%` HP (`25%` faster smoke frequency below `25%` HP). | [enemy.js](file:///e:/vscode%20extention/beach-war-game/src/entities/enemy.js) |
| **Graphics Quality Tiers** | 3 tiers: `LOW`, `MED`, `HIGH` (`2048` shadow max, `0.75` reflection scale, `16` cloud steps). | **4 real tiers: `LOW`, `MED`, `HIGH`, `ULTRA`** — `ULTRA` increases shadow map to **`4096`**, anisotropy to **`16`**, reflection scale to **`1.0`**, wave segments to **`144×88`**, volumetric cloud steps to **`24`**, grass to **`165`**, palms to **`22`**, rocks to **`64`**, hedgehogs to **`16`**, dragon's teeth to **`16`**, wire coils to **`42`**, distant ships to **`5`**, particle caps (`200/160/220/150`), and brass casings to **`200`**. `LOW` keeps all Phase 1 skips intact (`Reflector` OFF, `cloudSteps: 0`, `grass: 0`, `bloom` OFF) and remains the unsaved VS Code Webview default. | [quality.js](file:///e:/vscode%20extention/beach-war-game/src/data/quality.js), [terrain.js](file:///e:/vscode%20extention/beach-war-game/src/data/terrain.js), [water.js](file:///e:/vscode%20extention/beach-war-game/src/data/water.js), [particles.js](file:///e:/vscode%20extention/beach-war-game/src/data/particles.js), [postprocessing.js](file:///e:/vscode%20extention/beach-war-game/src/data/postprocessing.js), [vehicles.js](file:///e:/vscode%20extention/beach-war-game/src/data/vehicles.js), [fleet.js](file:///e:/vscode%20extention/beach-war-game/src/data/fleet.js), [particles.js](file:///e:/vscode%20extention/beach-war-game/src/render/particles.js), [projectile.js](file:///e:/vscode%20extention/beach-war-game/src/entities/projectile.js) |
| **VS Code Extension Compatibility** | `vscode-extension/` v`0.3.0`, Webview pause/resume, debounced `globalState` save, relative asset paths, zero CDN. | **100% preserved** (`vscode-extension/extension.js` untouched, commands/shortcuts intact). `npm.cmd run build:extension` succeeded cleanly with zero `/assets/` leftovers and zero external CDN links. | [build-extension.mjs](file:///e:/vscode%20extention/beach-war-game/scripts/build-extension.mjs) |

---

## 2. Automated Verification Results

| Check | Result | Details |
|---|---|---|
| `npm.cmd run build` | **PASS** (exit 0) | Vite v8.4.6, 69 modules transformed in `691 ms`. `dist/assets/index-If08qMam.js` `1,034.27 kB` (`276.66 kB` gzip), `dist/assets/index-CUJ0RoHH.css` `29.52 kB` (`6.09 kB` gzip). |
| `npm.cmd run build:extension` | **PASS** (exit 0) | Rebuilt with `--base=./`, rewrote URLs in 1 file, optimized images, kept 19 referenced models (pruned 22 unused/duplicate), verified **zero external CDN URLs**. |
| Node.js tier/theme/turret check | **PASS** (exit 0) | Verified `['low', 'medium', 'high', 'ultra']` present in all 8 config tables (`QUALITY_PRESETS`, `TERRAIN_QUALITY`, `WATER_QUALITY`, `PARTICLE_QUALITY`, `POSTPROCESSING_CONFIG`, `CASING_CONFIG`, `VEHICLE_QUALITY`, `FLEET_QUALITY`); verified all 4 `THEME_CYCLE` entries exist in `THEATRE_THEMES`; verified `createPlayerTurret()` switches cleanly across all 5 weapons (`light_mg`, `heavy_mg`, `minigun`, `twin_mg`, `autocannon`) with rotary cluster present on `minigun`. |
| Phase 1 `LOW` Webview skips check | **PASS** | `lowCloudSteps: 0`, `lowGrass: 0`, `lowReflect: false`; `ultraShadow: 4096`, `ultraGrass: 165`, `ultraReflectScale: 1`. |
| TypeScript check | N/A | Repository uses plain JS ES modules (no `tsconfig.json`). |

---

## 3. Known Untested Conditions & Remaining Work

- **Live visual screenshot capture / frame-time benchmark:** Not executed automatically because Chrome remote debugging (`DevToolsActivePort`) was unavailable in this session. Never infer actual GPU frame rate or visual composition from code alone.
- **Campaign 1 Levels 4+ (`Desert`, `Snow`, `Harbor`):** Live 3D theatre switching (`applyTheatreTheme`) is wired and verified structurally for all 4 themes; Campaigns 2+ remain locked behind the playable slice (`maxCampaign: 1, maxLevel: 3`) in `src/data/campaigns.js` per existing game rules.
- **Optional future art upgrades:** Dropping custom rigged `.glb` soldiers, tanks, or weapons into `public/assets/models/overrides/` (documented in `public/assets/models/REPLACEMENT_GUIDE.md`) can further elevate hero asset realism without changing code.

---

## 4. Manual Visual & Gameplay Smoke-Test Steps

Run `npm.cmd run dev` (open `http://localhost:5173/?fps`) or launch inside VS Code (`Ctrl+Alt+B`, press `F3` for perf overlay):

1. **Foreground Weapons (`1`–`5`, use dev hotkey `M` in `npm.cmd run dev` to buy all 5 weapons quickly):**
   - Inspect **Light MG** (ventilated shroud, carry handle, reflex sight, linked brass belt).
   - Inspect **Heavy MG** (massive receiver, banded shroud, hazard band, boxy muzzle brake).
   - Inspect **Minigun** (hold LMB → verify **6-barrel rotary cluster spins up** and coasts down on release).
   - Inspect **Twin MG** (parallel dual .50 cal barrels, alternating recoil).
   - Inspect **Autocannon** (brass hydraulic recuperators, two-chamber muzzle brake, side optical scope).
   - Press **`R`** → verify **reload dip/tilt + bolt rack animation**. Switch weapons (`1`–`5`) → verify **drop/raise switch animation**. Apply skins in shop/upgrade screen → verify camo updates on all 5 rigs.
2. **Coastal Battlefield Composition:**
   - Look left/right/horizon: verify **ammo crates, olive/red fuel drums, radio mast** on bunker flanks; **Czech steel hedgehogs**, **concrete dragon's teeth**, and **barbed-wire coils** flanking the beach (clear center sightline!); **two side concrete pillboxes**, **right-flank watchtower**, **two charred flank wrecks**, and **distant anchored silhouette ships** on the sea horizon.
   - Verify no prop floats above terrain or blocks enemy spawn lanes.
3. **Quality Tiers (`LOW` → `MED` → `HIGH` → `ULTRA`):**
   - Toggle all 4 pills in top-left HUD and press `F3`: verify `LOW` disables reflections/clouds/grass for fastest Webview FPS, `MED`/`HIGH` enable planar ocean reflections & volumetric clouds & shadows, and `ULTRA` visibly sharpens shadows (`4096`), ocean reflection resolution, foliage density, and particle counts.
4. **Combat Feedback & Waves (`1–3`):**
   - Shoot infantry in Wave 1 → verify **backward hit-flinch** and white/amber/red reticle hit-marker.
   - Damage a Jeep/Tank (`Level 3`) below half HP → verify **escalating dark engine smoke** before it explodes.
   - Complete a level, trigger retry & defeat, reload page → verify `ULTRA`/muted/loadout/cash persist via `save.js`.
5. **VS Code Extension (`Ctrl+Alt+B`):**
   - Confirm `media/` loads cleanly offline, defaults unsaved Webview to `LOW`, pauses when tab is hidden, and saves persist across reloads.
