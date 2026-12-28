# Step 16: Campaigns, progression, and menus

> **Status:**
> - **Step 16A** (campaigns, Levels 1–3, main menu, campaign list, level map, separate real/test browser saves): **DONE**
> - **Step 16A-Art** (animated soldier `.glb` & large twin machine guns): **Next** — see [step-16a-art.md](step-16a-art.md)
> - **Step 16B** (gun upgrade screen & upgrades to level 10): **DONE**

## Goal
Replace the single 20-wave mode with **25 data-driven campaigns** generated from formulas (not separate per-campaign code). **Build Campaign 1, Levels 1–3 first** and verify before unlocking the rest.

- **Structure:** 25 campaigns × 10 levels (5 waves each; levels **3, 6, and 10** end with a boss) + **Level 11** special boss fight with a special reward (unlocks after Level 10).
- **Themes (same layout, theme colors/sky/water only):** `beach`, `desert`, `snow`, `harbor`.
- **Difficulty formulas:**
  - Enemy HP & damage: `+(15% per campaign)` × `+(5% per level)` → Campaign 1 (`1.00×–1.50×`), Campaign 10 (`2.35×–3.53×`), Campaign 25 (`4.60×–6.90×`).
  - Rewards: `+(10% per campaign)` → Campaign 1 (`1.00×`), Campaign 10 (`1.90×`), Campaign 25 (`3.40×`).
- **Gun fire power:** Damage and Fire Rate upgrades up to **level 10** on each gun; unlock a stronger gun **every 5 campaigns**.
- **New screens:** Main menu, Campaign list, Level map, and **Gun upgrade** screen with visual bars for **damage, fire rate, magazine, and reload**.
- **Persistence:** Winning a level unlocks the next; save progress, money, guns, and upgrades in browser `localStorage`.
- **Originality:** Original art and names only.

## Main files
campaigns.js (data), save.js (system), menus.js / upgradeScreen.js (ui), weapons.js, waves.js

## Done when
- Campaign 1, Levels 1–3 are playable end-to-end (5 waves each, boss on Level 3).
- Clearing a level unlocks the next and persists money, guns, upgrades, and level progress across page reload.
- Damage/Fire Rate upgrades work up to level 10 with visible stat bars (damage, fire rate, magazine, reload).
- `npm.cmd run build` passes and the console has no errors.
- Earlier gameplay and Low/Med/High graphics still work.

## Rules
Follow GAME_RULES.md. Do only this step. Keep numbers in src/data.
