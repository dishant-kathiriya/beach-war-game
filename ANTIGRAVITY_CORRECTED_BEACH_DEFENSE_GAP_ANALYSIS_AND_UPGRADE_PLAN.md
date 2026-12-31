# Antigravity Master Brief — Upgrade My Existing Beach War Game to Match the Beach Defense Reference

## 0. Read this carefully: the task is a comparison and upgrade, not a new game

I own and built this existing project:

**My current game repository:** https://github.com/dishant-kathiriya/beach-war-game

**Reference game:** War Game: Beach Defense on Google Play  
https://play.google.com/store/apps/details?id=com.horus.beachdefense&hl=en_IN

My current game is already built, but its graphics, presentation, battlefield, weapon appearance, effects, enemy presentation and/or gameplay do not yet look or feel close enough to the reference game. I want you to inspect BOTH projects/game experiences, identify the actual differences, and upgrade MY EXISTING GAME.

Do not misunderstand this as a request to create a new unrelated game, redesign the VS Code extension shell, or merely write a generic game plan. The repository is my work. Preserve it and improve it.

The desired workflow is:

1. Inspect and run my existing project.
2. Study the real reference game, its Play Store screenshots and available gameplay footage.
3. Produce an evidence-based gap analysis comparing my current build against the reference.
4. Create a detailed implementation plan ordered by impact and dependencies.
5. Implement the plan in safe phases in my existing codebase.
6. Run the game, capture screenshots/video where possible, compare again, fix visual and gameplay gaps, and report exactly what changed.

Do not stop after writing a plan unless you hit a genuine blocker such as missing assets, unavailable build dependencies, or an inaccessible reference. Do not ask me to repeat information that can be discovered from the repository.

---

## 1. Non-negotiable working rules

- The existing repository is the source of truth for my current implementation. Inspect it before proposing code changes.
- Do not assume its architecture, engine, framework, rendering pipeline, game loop, controls, or file names. Discover them from the actual files.
- If it is the Three.js + TypeScript + Vite project described in my earlier development context, work with its actual installed versions and existing architecture. Verify `package.json`, lockfile, source imports and current build before relying on that assumption.
- If this game is part of a larger VS Code extension or shared multi-game platform, preserve the extension activation, game registration, webview communication, shared shell, pause/resume, sound, save, ads, settings, and other games. Do not break unrelated games.
- Do not replace the project with a new starter template or rewrite everything just to make the code simpler.
- Do not delete working systems before understanding their purpose.
- Do not make superficial changes such as only increasing brightness, adding a bloom effect, changing colors, or adding more particles and then claiming the game matches the reference.
- Do not use generic placeholder models for final presentation. Temporary placeholders are acceptable only during a clearly labeled prototype stage and must be replaced or explicitly listed as remaining work.
- Do not copy the reference game's proprietary source, models, textures, sounds, logo, name, UI artwork, or exact level assets. Build an original game inspired by its broad gameplay and visual qualities using licensed or original assets.
- Before significant edits, create a Git branch or checkpoint. Preserve uncommitted user work; inspect `git status` first. Never discard or overwrite user changes.
- Keep changes modular, typed, testable and compatible with the existing project.
- After each phase, run the relevant tests, type checks and production build. Fix regressions before continuing.
- Do not claim completion based only on code compiling. Run the game and visually verify the result.

## 2. Research the actual reference game — don't invent features

Reference: **War Game: Beach Defense**, package `com.horus.beachdefense`.

Primary source:
- Google Play listing: https://play.google.com/store/apps/details?id=com.horus.beachdefense&hl=en_IN

Additional public references:
- Gameplay video: https://www.youtube.com/watch?v=9nUyE8VLLPc
- Holiday gameplay video: https://www.youtube.com/watch?v=LyujQi7T06o
- Example gameplay capture: https://www.bluestacks.com/apps/action/war-game-beach-defense-on-pc.html
- Additional listing/screenshots: https://war-game-beach-defense.en.uptodown.com/android

### Publicly advertised reference features

Use the Play Store page and current accessible screenshots/footage to verify these. Treat promotional claims as claims, not as proof of every detail:

- First-person military shooting / fixed-position or mounted defense presentation.
- Defend positions in multiple battlefield locations.
- Beach/coastal, desert and snowy environments are mentioned in the listing.
- Enemy forces include soldiers, tanks, battleships, fighter aircraft and military robots.
- Weapon selection and upgrades are central to combat.
- The listing advertises more than 50 machine-gun types.
- The listing advertises missiles, bazookas, rockets/attachments and airstrike support.
- The listing mentions support attacks such as B-58 bomber support, airdrops and infantry support.
- Battles become more intense over rounds/waves.
- The game supports single-player and offline campaign play.

### Visual details visible in publicly available gameplay/screenshots

Inspect the current Play Store screenshots and gameplay footage directly. In one accessible gameplay capture, the composition includes:

- A first-person defensive firing position with large weapon barrels visible in the foreground.
- A broad, open desert battlefield with a clear horizon and distant attackers.
- Enemy infantry and military vehicles placed at different distances, helping communicate battlefield scale.
- Aircraft visible in the sky.
- Large, bright sky and clear environmental depth.
- A floating aiming reticle.
- A mission/wave label, enemy-remaining counter and timer near the upper right.
- Support controls along the lower left/centre, including repair, infantry, helicopter and airstrike-style abilities.
- A health/defense bar near the bottom.
- Ammunition, reload and rocket indicators near the lower right.

The screenshots also show weapon/arsenal presentation with a large 3D weapon model, weapon specifications and an Equip action. Other Play Store images include vehicle and aircraft scenes and an icy environment. Distinguish gameplay screenshots from promotional/loading art.

**Important:** Do not guess the exact camera position, weapon rig, weapon count, enemy counts, movement rules, level count, economy values or internal engine. Extract those from visible footage or mark them unknown.

### Required reference analysis

Create a reference-analysis document with:

1. Camera style: first-person/vehicle-mounted/stationary or moving; camera height; field of view; weapon placement; aiming model.
2. Battlefield composition: foreground, midground, background, horizon, ocean/desert/snow, enemy approach lanes, skyline and sightlines.
3. Scale: approximate relative size and distance of player weapon, soldiers, tanks, aircraft, ships and environment objects.
4. Lighting: time of day, sky color, sun direction, shadow softness, ambient light and contrast.
5. Materials: metal, painted weapon surfaces, sand, rock, water, vehicle armor, foliage and terrain.
6. Weapon behavior: firing, muzzle flash, recoil, tracer/bullet visibility, reload, zoom, projectile and hit feedback.
7. Enemy behavior: approach direction, movement, attack telegraphs, attack timing, damage response and destruction.
8. Effects: explosions, smoke, fire, dust, sparks, tracers, impact effects, aircraft trails and water effects.
9. HUD: exact positions, hierarchy, icons, counters, health/defense display, weapon/ammo area, support buttons and feedback.
10. Loop: mission start, wave progression, enemy remaining, support usage, win/loss, rewards, weapon upgrades and next battle.
11. Arsenal: weapon categories, specifications, unlock/upgrade presentation and equip/selection behavior.
12. Audio: weapon firing, reload, engine, aircraft, explosions, impacts, ambience and music, only where audible.

For each observation, cite the screenshot/video/timestamp or say it is an inference. Never invent what cannot be verified.

---

## 3. Audit MY existing project first

Before changing code, inspect the repository comprehensively.

### Repository inspection

- Read `README`, project instructions, `AGENTS.md`, docs, package manifests and lockfiles.
- Map every source directory and identify the actual entry point.
- Identify rendering engine/version and graphics pipeline.
- Identify the scene setup, camera, lighting, render loop, controls and resize behavior.
- Identify the existing player/weapon model and how it is positioned relative to the camera.
- Identify terrain, sky, water, buildings, props and environment generation.
- Identify enemy classes, AI, spawn logic, hit detection, damage and destruction.
- Identify wave/mission logic, objective health, HUD and game-state transitions.
- Identify particles, explosions, audio and post-processing.
- Identify asset formats, model loaders, texture formats, shaders and asset paths.
- Identify object pooling, instancing, culling, LOD and performance settings.
- Identify save/progression/weapon selection systems.
- If there is a VS Code extension host and Webview, map the extension-to-game messaging and lifecycle. Keep gameplay code separate from extension-only code.

### Establish a baseline

1. Check Git status and preserve local edits.
2. Install dependencies only if necessary and use the repository's lockfile/package manager.
3. Run the existing development command and production build.
4. Run existing tests and type checking.
5. Launch the current game at a known resolution (record it).
6. Capture screenshots of the title/menu, gameplay, weapon/arsenal screen, HUD, effects and results where these exist.
7. Record frame rate or frame time, draw calls, active objects and major console errors where available.
8. Record current controls and the current complete playable loop.

If the project cannot run, identify the exact failure and fix only the prerequisite blocker before continuing. Do not conceal it.

### Produce a current-game inventory

For every relevant subsystem, record:

- File(s) and class/component(s).
- Current behavior.
- What is working.
- What is incomplete or broken.
- Performance risks.
- Whether it must be preserved, refactored or replaced.

---

## 4. Make a real side-by-side gap analysis

Create `docs/BEACH_DEFENSE_REFERENCE_GAP_ANALYSIS.md` (or the closest existing docs location).

Compare MY captured build with the reference screenshots/footage. Do not use vague statements like "graphics need improvement". Identify visible causes.

Use this matrix and fill the Current Project column from real observations:

| Area | Reference target | My current implementation | Specific gap | Priority | Proposed fix |
|---|---|---|---|---|---|
| Camera / FOV | Match reference perspective and battlefield scale | Inspect | Identify actual difference | P0/P1/P2 | Concrete camera change |
| Weapon foreground | Detailed, correctly scaled weapon occupying intended screen area | Inspect | Model, placement, rig, animation, materials | P0/P1/P2 | Concrete model/rig fix |
| Battlefield | Wide open terrain with layered depth and clear horizon | Inspect | Terrain scale, empty space, missing landmarks | P0/P1/P2 | Environment composition |
| Sky / atmosphere | Convincing sky, sun, depth and atmospheric perspective | Inspect | Flat sky, weak lighting, no depth | P0/P1/P2 | Sky/lighting changes |
| Terrain/materials | Sand/rock/ground with readable PBR detail | Inspect | Flat color, tiling, scale, roughness | P0/P1/P2 | Materials and texture plan |
| Ocean/coast | Water, shoreline and distant coastal details where applicable | Inspect | Missing or artificial coast | P0/P1/P2 | Shoreline/water solution |
| Enemy scale | Readable soldiers and large vehicles at varied distances | Inspect | Enemies too small/large, poor spacing | P0/P1/P2 | Scale and placement tuning |
| Vehicle design | Distinct tanks, aircraft, ships/robots as appropriate | Inspect | Placeholder/static/low-detail models | P0/P1/P2 | Asset and detail plan |
| Weapon animation | Recoil, flash, tracers, reload, impacts | Inspect | Missing/incorrect response | P0/P1/P2 | Animation/VFX plan |
| Explosions | Fireball, smoke, sparks, debris, light and aftermath | Inspect | Flat particles/no depth | P0/P1/P2 | Layered explosion effects |
| Combat readability | Clear hit, damage, target and threat feedback | Inspect | Hard to read combat | P0/P1/P2 | Feedback improvements |
| HUD | Reference-like hierarchy and placement | Inspect | Missing/misaligned/cluttered UI | P0/P1/P2 | HUD restructure |
| Weapon system | Selectable weapons with distinct stats and behavior | Inspect | Only visual swaps or weak differences | P0/P1/P2 | Data-driven weapons |
| Enemy AI | Multiple threat types with distinct attack behavior | Inspect | Static or identical enemies | P0/P1/P2 | State-based enemy AI |
| Mission/waves | Escalating rounds, remaining counter, timer and objective | Inspect | Incomplete or confusing loop | P0/P1/P2 | Wave director |
| Audio | Layered combat and environmental sound | Inspect | Missing/repetitive sound | P0/P1/P2 | Audio event system |
| Performance | Stable frame pacing at target hardware | Inspect | High draw calls/CPU/GPU load | P0/P1/P2 | Profiling and optimization |

Priority definitions:
- **P0:** Blocks the reference feel or core gameplay. Fix first.
- **P1:** Major visual/gameplay fidelity improvement.
- **P2:** Polish, variety and optional refinements.

For each P0/P1 issue, provide a screenshot reference, the file/class that causes it, the precise code/data/asset change, dependencies, expected result and test method.

---

## 5. Visual target: what the upgraded game should feel like

The objective is a visually convincing 3D military defense shooter, not a flat prototype with a gun model pasted onto a colored plane.

### 5.1 Camera and composition

- Match the reference's visible gameplay perspective after studying footage. Do not assume free-roaming FPS if the reference is a fixed/mounted defensive position.
- Set FOV, camera height, near/far planes and weapon framing intentionally.
- The weapon must be visible in the foreground at the correct scale and must not obscure the main battlefield.
- Create meaningful foreground, midground and background layers.
- Preserve a readable horizon and enough open field to see incoming attackers.
- Make enemies readable at gameplay distances; use silhouette, size and contrast deliberately.
- Prevent camera clipping through the weapon, ground or environment.
- Use smooth aim response and controlled camera movement; avoid unwanted jitter.

### 5.2 Battlefield environment

For the first beach level, build a coherent environment:

- Large sand terrain with non-repeating detail and believable color variation.
- Shoreline and ocean with animated waves, Fresnel/specular response and shoreline foam where feasible.
- Distant water horizon and sky depth.
- Rocks, sandbags, defensive emplacement, palm trees or coastal vegetation, ruined structures and military props placed with restraint.
- Distant islands/ships/landmarks to create scale.
- Correct object scale and natural spacing; avoid floating, intersecting and repeated-looking props.
- Ground contact shadows and ambient occlusion where affordable.
- Weather and environmental animation only after the base level is convincing.

For desert and snow maps, use distinct terrain/materials/lighting rather than reusing beach textures with a color tint.

### 5.3 Lighting and materials

- Use a coherent sun direction, ambient/environment lighting and tone mapping.
- Use physically plausible roughness/metalness values for weapons, vehicles, rocks, sand and water.
- Add texture detail at correct world scale. Avoid visibly stretched or tiny tiled textures.
- Use normal/roughness maps where useful.
- Ensure shadows ground objects without becoming too dark or noisy.
- Use restrained bloom and color grading. Never use excessive bloom, neon glow or a global filter to disguise weak assets.
- Avoid washed-out whites, crushed blacks and over-saturated materials.

### 5.4 Weapon model and presentation

- Inspect whether the reference uses a fixed twin-gun mount, another mounted gun, or a handheld/alternate weapon for each gameplay mode. Match the observed setup, not an assumption.
- Use a game-ready high-quality model with believable proportions, correct pivot/origin and proper camera rig.
- Separate moving parts when required: barrel, bolt, feed/belt, magazine, handle, sights and mounted components.
- Add firing recoil, muzzle flash, casing ejection if appropriate, muzzle smoke, tracer/projectile, reload animation and hit response.
- Make weapon switching and attachments visually/behaviorally distinct.
- Weapon model should not float, clip, rotate around a wrong pivot or drift with camera motion.

### 5.5 Military vehicles and aircraft

Create or source properly licensed models with correct scale and silhouettes:

- Infantry soldiers with rigged animation.
- Tanks with tracks, rotating turret and firing effects.
- Armored vehicles with appropriate movement/attack behavior.
- Helicopters with rotor animation and readable flight paths.
- Fighter aircraft with flight banking and attack passes.
- Ships/landing craft for coastal encounters where gameplay needs them.
- Military robots only if implemented as a distinct enemy type rather than an ordinary soldier reskin.

For distant objects, use LODs/simplified animation. Do not render every distant aircraft/tank at full detail.

### 5.6 Effects

Create effects with multiple layers and clear timing:

- Muzzle flash: brief light/flash, shape and smoke.
- Bullet/tracer: visible but not excessively bright.
- Impact: sparks/dust/decal or armor impact based on surface.
- Explosion: flash, expanding fireball, smoke, debris and temporary light.
- Tank destruction: fire, smoke, debris and a persistent wreck where affordable.
- Aircraft: engine/contrail if appropriate, projectile effects and readable attack passes.
- Environment: sand/dust kicked up by vehicles, water splashes near shoreline, wind-driven effects.

Use pooling, bounded particle counts and lifetime cleanup. Effects must not leak memory or degrade frame pacing over time.

---

## 6. Gameplay systems to compare and improve

Do not change a working game loop blindly. First document the current behavior, then make the minimum architecture changes necessary to reach the target.

### 6.1 Combat loop

The target loop should be understandable:

1. Enter battlefield / mission.
2. Show mission name and objective.
3. Spawn attackers in readable lanes and at varied distances.
4. Player aims and shoots, reloads and changes weapon when useful.
5. Player uses limited support abilities strategically.
6. Enemy attacks threaten the player/defensive position/objective.
7. Wave advances; remaining-enemy counter/timer updates accurately.
8. Mission ends with success/failure and a clear results screen.
9. Grant appropriate rewards and save progression exactly once.
10. Return to mission selection/arsenal.

### 6.2 Weapons

Implement weapons as data-driven configurations rather than copy-pasted classes.

Each weapon should define appropriate properties such as:
- id, display name, category, model/asset reference;
- damage and damage type;
- fire mode and fire rate;
- magazine capacity and reserve ammunition;
- reload duration;
- spread, accuracy, recoil and recovery;
- range and projectile speed where relevant;
- armor effectiveness/penetration where relevant;
- aim/zoom/FOV behavior;
- audio/VFX references;
- unlock requirement, upgrade level and upgrade costs.

Weapons must feel different through behavior, not only through a different mesh or bigger damage value. Balance values must be playtested; do not copy arbitrary example numbers into production.

### 6.3 Enemy types and AI

Start with a small set of distinct enemies and add more only after they work:

- Infantry: move between waypoints/cover, attack, react to hits and die convincingly.
- Heavy infantry: slower and tougher with a clear attack pattern.
- Tank: approach/hold position, rotate turret, telegraph and fire, receive armor-specific damage, show damage/destruction state.
- Helicopter: follow a defined flight path, hover/attack/reposition, then exit or be destroyed.
- Fighter aircraft: perform readable flyby/attack patterns; do not make them randomly teleport or fly through terrain.
- Naval attackers: approach on ocean lanes and fire where relevant.
- Boss/heavy unit: multiple readable phases and counterplay.

Use explicit state machines or a clear behavior architecture. Include states such as spawn, approach, acquire target, attack, reposition, damaged, retreat (if applicable), destroyed. Avoid enemies that stand still without a purpose or move in straight lines through obstacles.

### 6.4 Wave director and mission balance

- Make wave composition data-driven.
- Define spawn lanes, spawn intervals, maximum active enemies, enemy caps and difficulty curve.
- Increase challenge through combinations and new attack patterns—not only massive health multipliers.
- Ensure all spawned enemies can be defeated and wave completion cannot soft-lock.
- Add a timeout/failsafe for enemies that get stuck outside the playable area.
- Ensure enemy remaining counters reflect actual active/queued enemies according to a documented rule.
- Provide clear wave start/end feedback.

### 6.5 Support abilities

Only implement support actions that fit the actual game design and can be completed reliably:

- Repair/health regeneration.
- Infantry reinforcement.
- Helicopter or air support.
- Airstrike/artillery.
- Ammunition/supply drop.

Each ability needs an icon, count/cooldown, availability state, activation feedback, effect, sound and save/balance rules. Do not add decorative buttons with no function.

### 6.6 HUD and screen layout

Study actual reference screenshots before positioning. The HUD should communicate combat state without covering targets.

Expected functional information may include:
- mission/level name;
- wave/round;
- enemies remaining;
- timer if the mode uses one;
- player/objective health;
- crosshair/aim feedback;
- selected weapon and ammunition;
- reload action;
- rocket/secondary ammunition;
- support abilities with remaining charges/cooldowns;
- pause/settings.

Make desktop and mobile layouts responsive if both are supported. Use accessible labels and clear pressed/disabled states. Avoid tiny text and low-contrast icons.

---

## 7. Asset and art-production strategy

First inventory what assets already exist. Reuse good assets. Replace weak placeholders selectively.

For each required asset, create an asset register with:
- asset name and role;
- current path;
- current quality/problem;
- required replacement/specification;
- source (original, licensed store, generated, or existing);
- file format and target polygon/texture budget;
- license/attribution status;
- implementation status.

Prioritize in this order:

1. Main weapon visible in the player's view.
2. Beach terrain, shoreline, sky and lighting.
3. One high-quality infantry model and animation set.
4. One convincing tank model and animation/behavior.
5. Muzzle flash, tracer, impact and explosion effects.
6. HUD icons and typography.
7. Additional vehicles, maps and decorative props.

Do not download random models without checking scale, orientation, UVs, material quality, rigging, draw calls and license. Prefer GLB/glTF for web delivery if that is compatible with the current loader/pipeline. Compress geometry/textures where supported by the existing toolchain.

---

## 8. Performance, stability and visual quality controls

Capture baseline and post-change performance. Do not optimize by deleting important visual detail without measuring.

Check:
- frame time and dropped frames;
- render calls and triangles;
- active objects and enemy count;
- texture memory and texture dimensions;
- shader compile/texture loading stalls;
- CPU time for AI and update loops;
- memory growth during repeated waves;
- particle counts and overdraw;
- audio voice count;
- resize/context-loss/restart behavior.

Use only techniques compatible with the actual engine/project:
- object pooling for bullets, impacts and particles;
- instancing for repeated static objects;
- frustum/distance culling;
- LOD for vehicles, soldiers and environment props;
- compressed textures and optimized geometry;
- bounded particles and audio voices;
- throttled AI updates for distant/non-critical entities;
- avoid allocations in per-frame hot paths;
- dispose geometries/materials/textures when scenes are destroyed.

Create Low/Medium/High/Ultra graphics profiles only if the project needs them. Each setting must actually change rendering cost/quality; no fake options. Keep a safe default and verify every profile.

Target frame rate should be chosen from the existing platform and user hardware. Measure first; report actual test hardware and achieved results rather than promising 60 FPS on every machine.

---

## 9. Implementation phases — execute in this order

### Phase 0 — Protect and understand the project

Deliverables:
- Git status/branch checkpoint.
- Project map and architecture notes.
- Successful baseline build or exact blocker report.
- Baseline gameplay screenshots.
- Current feature inventory.

No large refactor in this phase.

### Phase 1 — Reference study and gap analysis

Deliverables:
- `docs/REFERENCE_GAME_ANALYSIS.md`.
- `docs/BEACH_DEFENSE_REFERENCE_GAP_ANALYSIS.md`.
- Evidence-based difference matrix.
- Prioritized fix plan with files/classes and dependencies.
- Visual target board or annotated comparison screenshots if tools permit.

### Phase 2 — Correct the core camera, weapon and scene composition

Do these before building dozens of assets:
- Match the correct gameplay camera/perspective.
- Fix weapon scale, camera attachment, pivot, position and animation.
- Establish the correct battlefield size, horizon, depth and enemy distance.
- Create coherent lighting and environment composition.
- Correct scene scale and object placement.

Acceptance: a screenshot of the current build should visibly resemble the reference's broad visual composition and camera presentation, while using original assets.

### Phase 3 — Build one high-quality beach battlefield

- Finish sand/terrain, shoreline/ocean, sky and lighting.
- Add a small set of well-placed environmental props.
- Add correct shadows/materials and atmospheric depth.
- Check all models' scale, grounding and orientation.

Acceptance: the beach does not look like a flat plane or empty test scene; the player can clearly read foreground, midground and distant battlefield.

### Phase 4 — Weapon feel and combat feedback

- Correct weapon fire/reload/aim behavior.
- Add recoil, muzzle flash, tracers/projectiles, impacts and audio.
- Make weapon switching meaningful.
- Add convincing enemy hit reactions and destruction.

Acceptance: firing must produce consistent visual/audio feedback; bullets must hit the intended target and ammo/reload state must remain correct.

### Phase 5 — Enemy and vehicle behavior

- Complete infantry behavior.
- Add one functioning tank with turret/fire/damage/destruction.
- Add one aircraft/helicopter path and attack behavior if compatible with current scope.
- Add spawn lanes and readable attack patterns.

Acceptance: different enemy types are distinguishable by movement, silhouette and threat behavior.

### Phase 6 — Wave loop, HUD and support systems

- Implement reliable wave director and enemy remaining count.
- Build functional HUD and support abilities.
- Add win/loss, rewards and restart/next mission.
- Ensure no softlocks or duplicate rewards.

Acceptance: a complete battle can be played from start to results and back into another battle.

### Phase 7 — Arsenal, upgrades and progression

- Data-driven weapon definitions.
- Weapon selection/equip.
- Clear weapon stats.
- Upgrade path and unlocks.
- Persistent save and restore.

Acceptance: upgrade/equip survives restart and changes actual in-game weapon behavior.

### Phase 8 — Additional content and polish

Only after one polished beach mission works:
- Additional weapon types.
- More infantry/vehicle types.
- Desert and snow maps.
- More support options.
- Boss waves and survival mode.
- Weather, environmental destruction and extra details.

### Phase 9 — Regression, performance and packaging

- Run all tests/type checks/builds.
- Test every game mode and graphics setting.
- Check extension integration and other games if relevant.
- Test repeated rounds, pause/resume, window resize and restart.
- Check save persistence and error handling.
- Capture final screenshots/video and compare against baseline/reference.
- Package only after all required checks pass.

---

## 10. Definition of done — do not claim complete unless these pass

### Visual
- [ ] Camera/perspective has been compared against reference footage.
- [ ] Weapon model has correct placement, scale and pivot.
- [ ] Battlefield has convincing scale, depth, horizon and lighting.
- [ ] Terrain and important materials are not flat placeholder colors.
- [ ] Enemy silhouettes and distances are readable.
- [ ] Vehicles/aircraft are correctly scaled, oriented and grounded/flying.
- [ ] Muzzle flash, tracers, impacts and explosions are visible and correctly timed.
- [ ] HUD is readable and doesn't hide important targets.
- [ ] Final screenshots are captured at the same resolution as the baseline.

### Gameplay
- [ ] Player can aim, fire, reload and switch weapons.
- [ ] Weapon ammo and reload state never desynchronize.
- [ ] Enemies spawn correctly and can be defeated.
- [ ] Different enemy types use distinct behaviors.
- [ ] Wave counts and completion are accurate.
- [ ] Support abilities perform real actions.
- [ ] Mission success/failure and rewards work.
- [ ] Upgrade/equip changes gameplay, not only UI values.
- [ ] Progress saves/restores correctly.

### Technical
- [ ] Production build succeeds.
- [ ] Typecheck/tests succeed or known pre-existing failures are documented.
- [ ] No new critical console errors.
- [ ] No major memory leak across repeated waves.
- [ ] Performance is measured and reported.
- [ ] Existing extension integration and unrelated games remain functional.
- [ ] Git diff is reviewed; no unrelated files or secrets are included.

---

## 11. Required final report from Antigravity

When finished, write `docs/BEACH_DEFENSE_UPGRADE_REPORT.md` containing:

1. What was in my original project before changes.
2. Reference behaviors and visual details actually verified.
3. The most important gaps found.
4. What you changed, grouped by phase.
5. Exact changed/added files and why.
6. Assets added/replaced and their source/license.
7. Gameplay features now working.
8. Features not completed and the reason.
9. Build/test/typecheck results.
10. Screenshots before and after at matching resolution.
11. Performance before and after, including test hardware/browser/runtime.
12. Known bugs/limitations.
13. Recommended next improvements, ranked by impact.

Never report a feature as completed if it is only represented by a placeholder, UI button, TODO or non-functional mock.

---

## 12. Start now — exact first actions

1. Open the actual current workspace/repository and inspect Git status.
2. Read the project instructions and package manifests.
3. Identify the true game entry point and run the current game.
4. Capture a baseline gameplay screenshot and record the current camera, scene and weapon setup.
5. Open the Google Play reference and available gameplay videos/screenshots. Record observations with evidence.
6. Create the reference analysis and gap-analysis documents.
7. Make a prioritized plan with exact source files/classes and expected results.
8. Implement P0 items first, then run and capture a new screenshot.
9. Compare visually, iterate and continue phase by phase.
10. Preserve all existing unrelated extension/platform functionality.

**The central requirement:** I do not want a generic graphics enhancement. I want you to discover why MY current game looks different from War Game: Beach Defense, explain the exact causes, and then fix those causes in my existing project with verified visual and gameplay results.
