# Changelog

## 0.4.0
- **Twin-Gun Foreground Overhaul:** Rebuilt all 10 weapon assemblies into lower-left and lower-right twin foreground mounts (`barrelSpacingX = 0.68`) keeping the central firing lane unobstructed, with cooling shrouds, muzzle brakes, reciprocating bolts, outboard ammo cans, linked brass belts, spinning rotary barrels, recoil/reload/switch animations, and shell ejection (`MODEL_OVERRIDES` preserved).
- **Coastal Battlefield & Theme Rebuild:** Upgraded procedural PBR sand/rock/concrete/burlap materials, added beach tracks/shells/pebbles, stitched sandbags, overhead timber/camo canopy with suspended bunker lamp, hedgehogs, dragon's teeth, concertina wire, pillboxes, watchtower, charred flank wrecks, offshore islands + lighthouse island beacon, wind-animated curved palms, 4-theatre tinting (`beach`, `desert`, `snow`, `harbor`), and `HalfFloatType` post-processing (`MED+`).
- **Four Graphics Tiers (`LOW` / `MED` / `HIGH` / `ULTRA`):** Added `ULTRA` tier (`4096` shadows, `16×` anisotropy, `24`-step volumetric clouds, `0.85×` planar ocean reflection, capped MSAA) while keeping `LOW` as the unsaved VS Code Webview default.
- **Enemy Visibility & Progression Fixes:** Fixed `SkinnedMesh` frustum culling, constrained jet/paratrooper/vehicle/infantry/boat bounds and despawns, added hit-flinch recovery and low-HP smoke, set `spawnTimer = 0` on wave start, added `?testWave=1` deterministic showcase wave, and unlocked sequential progression across all 25 campaigns × 11 levels (fixing the post-Level-3 lock) with legacy save migration.

## 0.3.0
- **Phase 1 — VS Code Webview Performance:** Visibility pause/resume (`visibilitychange` & `sbs:visibility`) with delta clamping (`<= 0.05s`) and mute-respecting audio suspend/resume; Webview `LOW` default + DPR caps (`1.0` LOW / `1.25` MED & HIGH); debounced `localStorage` (`250 ms`) & `globalState.update` (`~300 ms`) with flush on hide/dispose; pooled projectiles, impact particles, ripples/wakes, sand puffs, shockwaves, vehicles, and fleet; toggleable `F3` / `?fps` perf overlay with multi-pass `CALLS` / `TRIS`.
- **Phase 2 — Visuals, Model Pipeline & Combat Juice:** Local `MODEL_OVERRIDES` GLB loader with `bindRigNodes` & `AnimationMixer` cleanup (`REPLACEMENT_GUIDE.md`); upgraded bunker turret & infantry silhouettes with idle sway, walk bob, aim lean, and recoil; sharper tracers, armor spark bursts, reticle hit-marker flash (white / amber crit / red kill), and pooled cash popups.
- **Phase 3 — Game Logic & Economy:** Explicit `GAME_STATES` enum; restored `+8%` per-wave HP growth and `$100 + $25 × wave` bonus in campaign mode; infantry head weak-point (`1.9×`), small-arms armor resistance (`0.75×` Jeep / `0.5×` Tank & Siege Tank), and Autocannon anti-armor bonus (`1.35×`); defeat consolation bonus preventing `$0` soft-locks.
- **Phase 4 — Bundle Shrink & Packaging QA:** Automated packaged JPEG compression (`960 px`, q76) inside `build-extension.mjs`, pruned 22 unused/duplicate prototype models from the Webview bundle, and added automated zero-CDN / zero-`/assets/` checks.

## 0.2.1
- Phase 1 VS Code Webview performance fixes:
  - Pause `requestAnimationFrame` and mute/suspend Web Audio when hidden (`visibilitychange` & `sbs:visibility`); clamp delta on resume (`<= 0.05s`) without overriding user mute state.
  - Default unsaved Webview quality to `LOW` (`window.__SBS_WEBVIEW__ === true`) and cap DPR (`1.0` on `LOW`, `1.25` on `MED`/`HIGH`).
  - Debounced `localStorage` (`250 ms`) and `globalState.update` (`~300 ms`) with immediate flush on hide/dispose.
  - Pooled projectiles, impact particles, ripples/wakes, sand puffs, shockwaves, and articulated vehicle/fleet instances to cut allocation spikes and fix inline geometry leaks.
  - Added toggleable perf overlay (`F3` or `?fps`) showing FPS, accurate multi-pass `renderer.info.render.calls`, and triangles.

## 0.2.0
- Aligned extension manifest, `assets/` layout, `viewsWelcome` launcher, and `docs/screenshots/` README structure with `Typing Aim` for clean Visual Studio Marketplace & Open VSX publishing.
- Removed redundant `activationEvents` (VS Code `^1.85.0` auto-activates from `contributes`).
- Compressed packaged media images and preview screenshots for a compact `.vsix` under 2.5 MB.

## 0.1.0
- Initial release with 3D golden-hour coastal bunker defence, articulated PBR ground vehicles, naval fleet, and aircraft.
- Added `Ctrl+Alt+B` / `Cmd+Alt+B` shortcut, editor title play icon, and custom armored badge icon.
