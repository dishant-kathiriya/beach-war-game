# Step 18: Camera effects

## Goal
Add post-processing camera effects: bloom, god rays, anamorphic lens streaks, color grading, and subtle motion blur. (Moved from old Step 16.)
Quality tiers (target 60 FPS):
- **Low:** ACES tone mapping only (bloom, god rays, streaks, and motion blur off).
- **Medium:** Half-res `UnrealBloomPass` + simple radial/cone god rays + lightweight color grade/LUT.
- **High:** Tuned bloom + full sunset god-rays pass + subtle horizontal anamorphic lens streaks + full color grading/LUT + subtle toggleable motion blur.

## Main files
postprocessing.js, quality.js (data)

## Done when
- Every effect stays subtle and keeps enemies, crosshair, and HUD sharply readable.
- Low / Medium / High tiers all work cleanly, Low is fastest, and target is 60 FPS.
- `npm.cmd run build` passes and the console has no errors.
- Earlier steps still work.

## Rules
Follow GAME_RULES.md. Do only this step. Keep numbers in src/data.
