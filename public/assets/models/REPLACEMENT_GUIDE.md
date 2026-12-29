# Model Replacement Guide — Sea Beach Security

This project supports **local drop-in `.glb` / `.gltf` overrides** via `MODEL_OVERRIDES` in `src/data/models.js` (no external CDN URLs or code rewrites needed). When an override is registered and loads, it replaces the procedural mesh automatically; otherwise the game falls back cleanly to the existing articulated PBR procedural mesh.

## Where to Place Files
Put custom models under:
```text
public/assets/models/overrides/
```
Then register each key inside `MODEL_OVERRIDES` in `src/data/models.js`, for example:
```js
export const MODEL_OVERRIDES = {
  tank: { url: '/assets/models/overrides/tank.glb', targetLength: 5.8, rotY: 0, groundAlign: true },
  jeep: { url: '/assets/models/overrides/jeep.glb', targetLength: 4.1, rotY: 0, groundAlign: true },
  speedboat: { url: '/assets/models/overrides/speedboat.glb', targetLength: 5.6, rotY: 0, groundAlign: true },
};
```

## Coordinate System & Scale Conventions
- **Units:** Meters (`1 unit = 1 m`)
- **Up axis:** **`+Y`** (Blender exports Z-up → set `rotX: -Math.PI / 2` in `MODEL_OVERRIDES`, or export Y-up from Blender)
- **Forward axis:**
  - **Enemy units** (soldiers, vehicles, boats, warships, aircraft): **`+Z`** (facing toward the bunker)
  - **Player mounted weapons & allied troops:** **`-Z`** (facing out to sea; use `rotY: Math.PI` if your weapon points `+Z`)
- **Pivot:** Ground/waterline contact at **`y = 0`** (`groundAlign: true` auto-aligns `min.y` to `0`; aircraft use `groundAlign: false` to center vertically).

## Expected Override Keys & Target Dimensions

| Key | Category | Target Length / Height | Hitbox `[W, H, L]` | Notes |
| --- | --- | --- | --- | --- |
| `enemySoldier` | Character | `1.82 m` height | `[0.85, 1.9, 0.75]` | Configured via `MODEL_CONFIG.enemySoldier` |
| `alliedSoldier` | Character | `1.80 m` height | — | Configured via `MODEL_CONFIG.alliedSoldier` |
| `jeep` | Vehicle | `4.1 m` length | `[2.4, 2.1, 4.2]` | `groundAlign: true` |
| `tank` | Vehicle | `5.8 m` length | `[3.6, 2.5, 5.8]` | `groundAlign: true` |
| `siege_tank` | Boss Vehicle | `8.6 m` length | `[5.2, 3.6, 7.6]` | `groundAlign: true` |
| `speedboat` | Boat | `5.6 m` length | `[3.0, 1.9, 5.8]` | `y = 0` waterline |
| `landing_craft` | Boat | `9.8 m` length | `[5.4, 2.8, 9.8]` | `y = 0` waterline |
| `patrol_warship` | Warship | `15.2 m`–`22 m` | `[4.4, 4.6, 14.5]` | `y = 0` waterline |
| `armed_warship` | Boss Warship | `18 m`–`30 m` | `[5.0, 5.2, 16.5]` | `y = 0` waterline |
| `battleship` | Boss Warship | `26.5 m`–`34 m` | `[7.2, 6.2, 26.0]` | Keep procedural unless preserving 3 destructible turret hitboxes |
| `dogfighter` | Aircraft | `5.4 m` length | `[5.4, 2.3, 4.6]` | `groundAlign: false` |
| `fighter_jet` | Aircraft | `6.8 m` length | `[6.4, 2.4, 6.8]` | `groundAlign: false` |
| `helicopter` | Aircraft | `6.4 m` length | `[3.4, 2.5, 6.2]` | `groundAlign: false` |
| `gunship` | Boss Aircraft | `9.4 m` length | `[5.6, 3.2, 8.2]` | `groundAlign: false` |
| `weapon_light_mg` | Turret Weapon | `2.35 m` | — | Forward `-Z` |
| `weapon_heavy_mg` | Turret Weapon | `2.65 m` | — | Forward `-Z` |
| `weapon_minigun` | Turret Weapon | `2.55 m` | — | Forward `-Z` |
| `weapon_autocannon` | Turret Weapon | `2.95 m` | — | Forward `-Z` |

## Optional Named Rig Nodes (Auto-Bound)
`src/render/models.js` (`bindRigNodes`) automatically binds these case-insensitive node names when present:
- `Turret` — independent Y-axis yaw tracking toward bunker
- `Barrel` — hydraulic recoil slide along local axis
- `Wheel_*` — distance-synced tire/roadwheel rotation
- `Propeller` (or `Prop`) — continuous spin on aircraft nose
- `Rotor` / `MainRotor` — main helicopter rotor spin
- `TailRotor` / `Tail_Rotor` — tail rotor spin
- `Radar` — spinning warship radar array
- `Ramp` — hinged landing craft bow ramp
- `Muzzle` — exact world-space tracer & muzzle-flash origin

## Optional Skeletal Animation Clips (`AnimationMixer`)
When a GLB contains animations, `src/render/models.js` matches clips case-insensitively:
- `idle` (fallback loop)
- `walk` (stride loop)
- `run` (sprint loop)
- `aim` (combat stance / `idle_shoot`)
- `shoot` (firing cycle)
- `hit` (one-shot flinch)
- `death` (one-shot, clamped on final frame)

When an enemy or troop is removed/recycled, `anim.resetPose()` / `anim.dispose()` stops all actions and unbinds/uncaches the root cleanly.

## Material & Optimization Guidelines
- Use `MeshStandardMaterial` PBR textures (`SRGBColorSpace` for albedo/baseColor, linear for roughness/metallic/normal).
- Embed compressed WebP/JPEG textures (≤1024 px for heroes, ≤512 px for crowds) to keep the `.vsix` extension small.
- Keep `castShadow` and `receiveShadow` controlled automatically by the game's `LOW` / `MED` / `HIGH` quality settings.
