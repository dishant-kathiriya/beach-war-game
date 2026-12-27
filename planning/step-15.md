# Step 15: Particles and sky

## Goal
Add a particle simulation for smoke, fire, sea spray, and debris, plus ray-marched volumetric clouds and horizon vapor.
Quality tiers (target 60 FPS):
- **Low:** Reduced particle caps + layered sky cloud cards/planes (no ray-marching).
- **Medium:** Standard instanced particles + half-resolution ray-marched clouds (low step count).
- **High:** High particle caps with soft fading smoke/fire/spray + higher-step ray-marched clouds and subtle atmospheric vapor.

## Main files
particles.js, sky.js, quality.js (data)

## Done when
- Smoke, fire, spray, and debris react cleanly to gunfire, boat wakes, splashes, and explosions.
- Clouds and vapor scale properly across Low / Medium / High with Low fastest (no ray-march stutter on normal laptops).
- Boats still match water height and troops still match ground height.
- `npm.cmd run build` passes and the console has no errors.
- Earlier steps still work.

## Rules
Follow GAME_RULES.md. Do only this step. Keep numbers in src/data.
