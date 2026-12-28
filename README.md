# Sea Beach Security

![Sea Beach Security bunker defence preview](vscode-extension/images/screenshot-bunker.jpg)

A 3D wave-based coastal defence game built with **Three.js**, **Vite**, and plain JavaScript modules.

Defend an elevated concrete and sandbag bunker overlooking the sea against waves of amphibious infantry, paratroopers, armored vehicles, warships, and strike aircraft across themed coastal campaigns.

## Preview

![Boss battle preview](vscode-extension/images/screenshot-boss-battle.jpg)

![Campaign themes](vscode-extension/images/screenshot-campaigns.jpg)

![Weapons showcase](vscode-extension/images/screenshot-weapons.jpg)

## Features

- **25 Procedurally Generated Campaigns** cycling through 4 coastal themes (**Beach**, **Desert**, **Snow**, **Harbor**), with **10 standard levels** (5 waves each, bosses on Levels 3, 6, and 10) plus a **Level 11 Special Boss** fight.
  - *Current playable slice:* Campaign 1, Levels 1–3.
- **Articulated PBR Ground Vehicles** (`src/render/vehicles.js`, `src/data/vehicles.js`):
  - **Tactical Jeep**, **Main Battle Tank**, and **Siege Tank Boss** with layered procedural camouflage, panel seams, rivets, sand-dust weathering, 4-point terrain slope alignment, distance-synced wheel spin & UV-scrolling track treads, independent turret traversal, barrel recoil, muzzle flashes, dust trails, and grounded burning wrecks.
- **Articulated PBR Naval Fleet & Aircraft** (`src/render/fleet.js`, `src/data/fleet.js`):
  - **Speedboat**, **Landing Craft** (animated bow ramp), **Patrol Warship**, **Armed Warship Boss**, and **Battleship Boss** (3 separate destructible triple-barrel turrets) with 4-point Gerstner ocean wave buoyancy, submerged keels, radar bars, and turret recoil/flashes.
  - **Dogfighter**, **Fighter Jet** (twin flickering afterburners), **Helicopter**, and **Gunship Boss** with spinning rotor/prop blur discs, banking/pitch flight tilt, and crash smoke trails.
- **Weapons, Upgrades & Skins**:
  - 5 live-switchable weapons (**1–5**): `Light MG`, `Heavy MG`, `Minigun`, `Twin MG`, `Autocannon` (plus future Campaign 5–25 tier previews on the Gun Upgrade screen).
  - **Damage** and **Fire Rate** upgrades up to Level 10, plus **Cooling**, **Ammo box**, **Scope** (RMB zoom), and turret camouflage **Skins**.
- **Troops, Rockets & Air Strikes**:
  - Hire persistent bunker troops (**Rifleman**, **Sniper**, **Rocket Soldier**, **Medic**), repair/armour the bunker, fire **Rocket salvos (`E`)**, and call targeted **Air Strikes (`Q`)**.
- **Graphics Quality Tiers (`LOW` / `MED` / `HIGH`)**:
  - Scales PBR texture resolution (256 / 512 / 1024 px), normal maps, anisotropy, Gerstner ocean waves, planar reflections, instanced foliage, volumetric clouds, particles, and post-processing (`UnrealBloomPass`, god rays, color grading).
- **Audio & Persistence**:
  - Procedural Web Audio sound engine with pause menu (`P` / `Esc`) and persistent mute toggle.
  - Browser `localStorage` saves unlocked levels, money, owned guns, upgrades, skins, quality setting, and mute state.

## Controls

| Input | Action |
| --- | --- |
| Mouse move | Aim turret |
| Left click (hold) | Fire weapon / confirm Air Strike target |
| Right click (hold) | Scope zoom / cancel Air Strike targeting |
| `R` | Reload |
| `1` – `5` | Switch owned weapons live |
| `E` | Launch rocket salvo |
| `Q` | Toggle Air Strike targeting |
| `P` / `Esc` | Pause / Resume |

*Dev-mode test hotkeys (stripped from production builds):* `M` adds test money (in an isolated test save slot); `N` clears the current wave or starts the next wave.

## Getting Started

```bash
npm install
npm run dev
```

Open the local URL shown in the terminal (default `http://localhost:5173/`).

### Production Build

```bash
npm run build
npm run preview
```

## VS Code / Antigravity Extension (`.vsix`)

Play the full game inside a VS Code or Antigravity Webview panel (with Activity Bar launcher and persistent `globalState` saves):

```bash
npm run package:extension
```

This builds the Vite app into `vscode-extension/media/` (rewriting `/assets/` URLs to relative paths for the Webview CSP) and produces `vscode-extension/sea-beach-security-0.1.0.vsix`.

### Install & Launch
1. **CLI:**
   ```powershell
   code --install-extension "vscode-extension\sea-beach-security-0.1.0.vsix"
   ```
   Or in VS Code / Antigravity: open **Extensions** → `...` menu → **Install from VSIX...** → select `vscode-extension\sea-beach-security-0.1.0.vsix`.
2. **Launch using any shortcut:**
   - **Keyboard shortcut:** **`Ctrl+Alt+B`** (`Cmd+Alt+B` on macOS)
   - **Status Bar:** Click **`▶ Beach Security`** at the bottom-right
   - **Activity Bar:** Click the **Sea Beach Security** icon → **Play Game**
   - **Editor Title Bar:** Click **`▶`** in the top-right corner
   - **Command Palette:** `Ctrl+Shift+P` → **`Sea Beach Security: Play Game`**

## Project Structure

```text
src/
  main.js              Game bootstrap, loop, and quality wiring
  style.css            HUD, menus, shop, and upgrade styling
  data/                All tuning constants, campaigns, enemies, weapons, quality
  world/               Sky, ocean (Gerstner waves), beach terrain, lighting
  entities/            Player turret, enemies, troops, projectiles
  systems/             Waves, combat, economy, loadout, rockets, airstrike, audio, save
  render/              PBR textures, articulated vehicles & fleet, instancing, particles, post-FX
  ui/                  HUD, menus, shop, upgrade screen, live weapon panel
public/assets/
  icons/               SVG UI icons and game emblem
  images/              Menu hero, campaign theme art, and weapon thumbnails
  models/              GLTF/GLB soldier, weapon, and pack prototype models
planning/              Roadmap and per-step design notes
```

## Technical Notes

- Uses `THREE.PCFShadowMap` for shadows and `THREE.Timer` for frame timing.
- Ocean height (`getWaterHeight(x, z, t)`) and beach height (`getGroundHeight(x, z)`) share exact analytical functions between rendering and CPU physics/grounding.
- Respects `prefers-reduced-motion` for camera shake effects.
- See [GAME_RULES.md](./GAME_RULES.md) for full gameplay rules, scaling formulas, and testing checklist.
