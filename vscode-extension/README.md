<div align="center">
  <img src="https://raw.githubusercontent.com/dishant-kathiriya/beach-war-game/main/vscode-extension/assets/icon.png" alt="Sea Beach Security Icon" width="128" height="128" />
  <h1>Sea Beach Security</h1>
  <p><strong>An offline-first 3D wave-based coastal defence game inside VS Code and Antigravity.</strong></p>
  <p>Defend your elevated bunker overlooking the sea against amphibious troops, armored tanks, warships, and strike aircraft across 25 themed campaigns.</p>
</div>

<p align="center">
  <img src="https://raw.githubusercontent.com/dishant-kathiriya/beach-war-game/main/vscode-extension/docs/screenshots/bunker.jpg" alt="Bunker Defence Preview" width="49%" />
  <img src="https://raw.githubusercontent.com/dishant-kathiriya/beach-war-game/main/vscode-extension/docs/screenshots/boss-battle.jpg" alt="Battleship Boss Battle Preview" width="49%" />
</p>

---

## Quick Launch

- **Keyboard Shortcut:** Press **`Ctrl+Alt+B`** (`Cmd+Alt+B` on macOS)
- **Activity Bar:** Click the **Sea Beach Security** icon and click **Play Sea Beach Security**
- **Editor Title Bar:** Click the **`▶`** icon in the top-right corner of the editor
- **Status Bar:** Click **`▶ Beach Security`** (appears once activated)
- **Command Palette:** Press `Ctrl+Shift+P` and run **`Sea Beach Security: Play Game`**

---

## Features

- **100% Local & Offline**: All 3D models, icons, textures, and procedural Web Audio run locally inside the Webview with zero telemetry or external network requests.
- **Persistent Saves**: Money, unlocked levels, weapons, upgrades, skins, graphics tier, and mute state persist via VS Code `globalState`.
- **Articulated PBR Military Units**:
  - **Ground Vehicles**: Tactical Jeep, Main Battle Tank, and Siege Tank Boss with terrain slope alignment, spinning wheels, UV-scrolled tracks, independent turret tracking, recoil, dust trails, and charred wrecks.
  - **Naval Fleet**: Speedboat, Landing Craft (animated bow ramp), Patrol Warship, Armed Warship Boss, and Battleship Boss (3 destructible triple-barrel turrets) with 4-point ocean wave buoyancy.
  - **Aircraft**: Dogfighter, Fighter Jet (twin afterburners), Helicopter, and Gunship Boss with spinning rotor/prop blur discs and flight tilt.
- **Graphics Quality Tiers (`LOW` / `MED` / `HIGH`)**: Adapts PBR texture resolution, Gerstner ocean waves, planar reflections, volumetric clouds, particles, and post-processing.

---

## Preview Gallery

### 25 Coastal Campaigns · 4 Themes
![Campaign themes showcase](https://raw.githubusercontent.com/dishant-kathiriya/beach-war-game/main/vscode-extension/docs/screenshots/campaigns.jpg)

### 5 Live-Switchable Weapons (`1-5`) · Upgrades to Level 10
![Weapons showcase](https://raw.githubusercontent.com/dishant-kathiriya/beach-war-game/main/vscode-extension/docs/screenshots/weapons.jpg)

---

## Controls

| Input | Action |
| :--- | :--- |
| Mouse move | Aim turret |
| Left click (hold) | Fire weapon / confirm Air Strike target |
| Right click (hold) | Scope zoom / cancel Air Strike targeting |
| `R` | Reload |
| `1` – `5` | Switch owned weapons live |
| `E` | Launch rocket salvo |
| `Q` | Toggle Air Strike targeting |
| `P` / `Esc` | Pause / Resume |
