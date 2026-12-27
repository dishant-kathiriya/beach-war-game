# Step 13: Terrain and foliage

## Goal
Add ridged fractal terrain for **distant cliffs only** (keeping the playable beach slope untouched for clean gameplay/pathing) and noise-based procedural foliage (palms, grass tufts, coastal rocks) using `InstancedMesh`.
Quality tiers (target 60 FPS):
- **Low:** Simple low-poly distant cliff silhouette and minimal instanced foliage.
- **Medium:** Medium-detail ridged cliffs and moderate noise-placed instances.
- **High:** High-detail ridged cliffs and dense instanced palms, grass, and rocks.

## Main files
instancing.js, beach.js, quality.js (data)

## Done when
- Distant cliffs use ridged fractal noise without altering playable beach collision/height.
- Foliage is placed procedurally with `InstancedMesh` and stays smooth with 50 enemies.
- Troops and ground vehicles still match `getGroundHeight(x, z)` exactly.
- Low / Medium / High tiers work and Low is fastest.
- `npm.cmd run build` passes and the console has no errors.
- Earlier steps still work.

## Rules
Follow GAME_RULES.md. Do only this step. Keep numbers in src/data.
