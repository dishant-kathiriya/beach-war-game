# Step 12: Materials and environment

## Goal
Upgrade surfaces to PBR materials and add HDRI sky lighting (PMREM environment). Introduce the Low / Medium / High quality settings menu targeting 60 FPS:
- **Low:** Simplified materials (512 px / shared roughness) + sunset gradient environment.
- **Medium:** 1K PBR textures (color, normal, roughness) + 1K HDRI PMREM lighting.
- **High:** 1K/2K PBR textures with anisotropic filtering + 2K HDRI PMREM lighting.

## Main files
quality.js (data and settings menu), beach.js, player.js, lights.js, sky.js

## Done when
- PBR materials and HDRI environment lighting look clean without breaking gameplay readability.
- Low / Medium / High toggle works cleanly, Low is fastest, and target is 60 FPS.
- Troops and ground units still match the ground height.
- `npm.cmd run build` passes and the console has no errors.
- Earlier steps still work.

## Rules
Follow GAME_RULES.md. Do only this step. Keep numbers in src/data.
