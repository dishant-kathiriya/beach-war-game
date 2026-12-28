# Step 16A-Art: Art Upgrade (Animated Soldier & Twin Machine Guns)

## Goal
Upgrade the visual quality of **only two assets first** before Step 16B — using **free, real `.glb` models** while keeping all existing hit detection, stats, skins, and **Low / Med / High** performance working cleanly:

1. **Animated rifle soldier (`.glb`)** — rigged walk, idle, shoot, and death animations via `THREE.AnimationMixer` and `SkeletonUtils.clone` (shared cached asset loaded once!).
2. **Large twin machine guns (`.glb`)** — twin heavy `.50 cal` machine guns mounted side-by-side inside the existing `pitchPivot` recoil group, with dual muzzle flash anchors and alternating/synced recoil.

*(Do NOT replace boats, vehicles, warships, aircraft, or allies in this step — keep scope strictly to the animated soldier and large twin machine guns.)*

## Exact Download Links, Licences & Folders

### 1. Animated Soldier (`.gltf` / CC0 — Installed!)
| Model | Download Page | Licence | Credit Required | Target File Path |
| --- | --- | --- | --- | --- |
| **Quaternius — Toon Shooter Game Kit** *(`Character_Enemy.gltf`, rigged, 17 animations, bundled `AK` node)* | [quaternius.com/packs/toonshootergamekit](https://quaternius.com/packs/toonshootergamekit) *(extracted from local zip)* | **CC0 (Public Domain)** | No (optional credit to Quaternius) | `public/assets/models/soldiers/enemy_soldier.gltf` |
| *Reference rifle copy* **Quaternius `AK.gltf`** | [quaternius.com/packs/toonshootergamekit](https://quaternius.com/packs/toonshootergamekit) | **CC0 (Public Domain)** | No | `public/assets/models/weapons/ak_enemy.gltf` |

### 2. Large Twin Machine Guns (AAA Procedural PBR Twin `.50 cal`)
- **Decision:** The earlier Sketchfab M2 `.50 cal` link returned **404 (Page not found)**, so we removed it and built a **large custom twin `.50 cal` PBR turret** directly in `src/entities/player.js` with:
  - Parallel heavy receivers, ribbed cooling jackets, flared muzzle brakes, side ammo cans with linked brass bullet belts, spade grips, and center reflex ring sight.
  - Independent **alternating left/right barrel recoil**, **dual muzzle flashes**, and **dual tracer anchors**.
  - Full compatibility with our procedural PBR metal maps, weapon skins, and weapon model scaling, plus ultra-fast `Low` performance.
  - Our cached `src/render/models.js` loader supports swapping in a `.glb` weapon later if desired.

## Technical Requirements
- **Shared model loader** (`src/render/models.js`):
  - Uses `GLTFLoader` + `SkeletonUtils.clone` (from `three/examples/jsm/...`).
  - Loads each `.glb` **once** and caches it; never re-fetches per enemy spawn.
  - **Graceful fallback:** if a `.glb` file is missing or fails to load, keep the existing procedural simple shape with no crash or blocking error.
- **Keep hit detection exact:**
  - Do **not** raycast against complex animated `.glb` triangles! Keep the existing invisible `hitbox` (`material.visible = false`) on each soldier so bullet hits, tracer stop points, and DPS remain identical and fast.
  - Keep turret aiming (`yawPivot` / `pitchPivot`), crosshair convergence, and muzzle flash/tracer positions aligned to the **twin gun barrel tips**.
- **Keep `Low` graphics fast:**
  - On `Low`: limit max texture resolution/anisotropy, disable expensive extra normal/env reflections on `.glb` materials if needed, cap shadow-casting complexity, and maintain target FPS without frame drops when many soldiers are on screen.
  - Dispose cloned animation mixers / temporary resources cleanly when enemies die or levels reset.
- **Keep everything working:**
  - Campaign 1 Levels 1–3, separate real/test saves, between-wave shop, skins (tintable turret material hook or graceful fallback), and dev-only `M`/`N`/`FPS` tools stay intact.

## Main Files (when approved)
- `src/data/models.js` — asset paths, scale/rotation/offset tuning, muzzle tip offsets, animation clip names
- `src/render/models.js` — cached `GLTFLoader` + `SkeletonUtils.clone` + `Low`/`Med`/`High` material setup
- `src/entities/enemy.js` — animated soldier model swap + `AnimationMixer` update (invisible hitbox unchanged!)
- `src/entities/player.js` — twin machine gun mount inside `pitchPivot` + dual muzzle anchors + skin/scale hooks
- `src/entities/projectile.js` / `src/systems/combat.js` — alternate left/right muzzle flash & tracer origin cleanly

## Done when
- Both downloaded `.glb` files live under `public/assets/models/soldiers/` and `public/assets/models/weapons/`.
- Rifle soldiers play smooth walk, shoot, and death animations with **exact existing hit detection** (3 Light MG hits still kill a soldier, tracers stop on hit).
- Large twin machine guns render cleanly in the player view, pivot smoothly with mouse aim, recoil when firing, and emit flashes/tracers from both barrel tips.
- Missing `.glb` fallback works gracefully with zero crashes.
- **Low**, **Med**, and **High** all run smoothly (FPS checked on all 3 tiers).
- `npm.cmd run build` passes with zero errors, dev keys/badges stripped from `dist/`.

## Rules
Follow GAME_RULES.md. Do only this step. Keep numbers in src/data. Original art/free CC0-or-credited assets only.
