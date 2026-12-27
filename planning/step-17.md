# Step 17: Twin guns, rockets, paratroopers, and explosions

## Goal
Add high-impact original combat features:
- **Twin guns:** dual-barrel turret configuration / upgrade option.
- **Rocket button:** active player-fired rocket salvo with cooldown and HUD button.
- **Paratroopers:** enemy soldiers descending slowly under original parachutes (shootable in mid-air before landing!).
- **Bigger explosions:** layered fireballs, shockwave rings, debris bursts, and subtle camera shake (respecting reduced-motion).
Original art and names only.

## Main files
player.js, combat.js, enemy.js, particles.js, hud.js

## Done when
- Twin guns fire cleanly from dual barrels; Rocket button launches rockets with cooldown.
- Paratroopers descend visibly, can be shot mid-air, and land cleanly on `getGroundHeight(x, z)`.
- Bigger explosions read dramatically without hiding enemies or tanking Low FPS.
- `npm.cmd run build` passes and the console has no errors.
- Earlier steps still work.

## Rules
Follow GAME_RULES.md. Do only this step. Keep numbers in src/data.
