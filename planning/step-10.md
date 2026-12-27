# Step 10: Boss waves

## Goal
Add automatic boss waves every 5th wave with a boss warning and a large boss health bar:
- Wave 5: Armed warship (1500 health, $500).
- Wave 10: Siege tank (3000 health, $800).
- Wave 15: Gunship (3000 health, $1000, moved from wave 20).
- Wave 20: Battleship with separate destructible turrets (8000 health, $2500).

## Main files
enemies.js, waves.js, enemy.js, hud.js

## Done when
- Each boss appears automatically on waves 5, 10, 15, and 20 with a warning and large boss health bar.
- Battleship turrets can be targeted and destroyed separately.
- Each boss pays its exact reward from GAME_RULES.md; defeating wave 20 wins the game.
- `npm.cmd run build` passes and the console has no errors.
- Earlier steps still work.

## Rules
Follow GAME_RULES.md. Do only this step. Keep numbers in src/data.
