# Sea Beach Security — Complete Asset Pack
Style: Realistic military | Engine: Three.js 0.188

## Included
- Batch 1: characters/troops, tanks/ground vehicles, initial weapons
- Batch 2: patrol boat, landing craft, destroyer, frigate, battleship, aircraft carrier, submarine
- Batch 3: fighter jet, interceptor, bomber, attack helicopter, transport aircraft
- Expanded weapons: LMG, Heavy MG, Minigun, Autocannon, Twin MG, Automatic Grenade Launcher, assault rifle, sniper rifle, rocket launcher, pistol
- `weapons/weapon_loadouts.json`: selectable player gun options for a side loadout/shop panel
- `characters_and_troops/rifleman_animation_requirements.json`: exact rig/animation integration contract
- `manifest.json` and design reference sheets

## Honest asset status
The GLBs are actual static procedural mesh prototypes, useful for blockout and integration testing. They are not rigged or animated. Rifleman walk/run/aim/shoot/reload/hit/death animations require a rigged character GLB and authored animation clips; the included JSON describes the required contract and fallback. Authored PBR texture maps are not included; materials use PBR factors.

## Integration notes
Use GLTFLoader and cache models. Keep collision proxies/hitboxes separate from render meshes. For character instances, use SkeletonUtils.clone and AnimationMixer once a rigged asset is added. Keep player weapon selection data-driven in `src/data/weapons.js` and wire the side panel to owned/unlocked inventory. Do not modify combat balance or campaign progression during visual integration. Confirm coordinates, scale, pivots and muzzle anchors in the actual project.
