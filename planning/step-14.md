# Step 14: Ocean

## Goal
Upgrade the sea with a wave spectrum and reflections.

### Wave spectrum recommendation: Layered Gerstner vs. FFT
- **Recommended: Layered Gerstner waves.** The same analytical formula drives GPU vertex displacement and CPU `getWaterHeight(x, z, t)` sampling so boats and warships stay flush on the waves at 60 FPS without expensive GPU readbacks or duplicated FFT simulations.
- **Why not FFT (for now):** Higher shader/memory cost and no cheap CPU height readback for gameplay buoyancy on a normal laptop.

### Reflections: Planar vs. Screen-Space (SSR)
- **Planar reflection (recommended primary ocean reflection):** Crisp, accurate reflections of the sunset sky, sun, distant cliffs, and offshore warships even when off-screen, with no edge artifacts on a flat sea plane.
- **SSR (use only where worth the cost):** Keep **off** on Low/Medium (poor edge/horizon results and high fragment cost on open water). Allow SSR only as an optional **High**-tier enhancement for close-up wet sand if 60 FPS holds.

### Quality tiers (target 60 FPS)
- **Low:** 3–4 layered Gerstner waves + environment-map specular/sun glint (no extra reflection render pass).
- **Medium:** 6 layered Gerstner waves + half-res planar ocean reflection.
- **High:** 8 layered Gerstner waves + higher-res planar reflection (optional wet-sand SSR only if FPS holds).

## Main files
ocean.js, waterData.js (data), enemy.js

## Done when
- Boats and warships bob flush on the exact wave surface (`getWaterHeight(x, z, t)`).
- Reflections work cleanly across Low / Medium / High with Low fastest and target 60 FPS.
- `npm.cmd run build` passes and the console has no errors.
- Earlier steps still work.

## Rules
Follow GAME_RULES.md. Do only this step. Keep numbers in src/data.
