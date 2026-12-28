# Sea Beach Security — 3D Asset Catalogue & Antigravity Implementation Prompt

## Purpose
Upgrade the actual Sea Beach Security game with a coherent collection of detailed 3D military characters, troops, vehicles, boats, ships, aircraft, weapons, and environmental props. This is an asset and visual-quality task, not a gameplay redesign.

The game is a fixed elevated coastal-base defence game built with Three.js, Vite, and plain JavaScript modules. The camera looks out from the bunker towards the sea. Keep the existing game loop, aiming, shooting, damage, enemy AI, wave/campaign progression, economy, saves, and controls intact.

---

# Part A — 3D asset catalogue

## 1. Player defence position and weapons

| Asset | Required visual design | Important details |
|---|---|---|
| Player twin machine-gun turret | Large, convincing mounted twin heavy machine guns | Two distinct barrels, ribbed barrel jackets, receivers, grips, sights, ammo boxes, linked ammunition belts, bolts, mounts, metal finish |
| Light MG | Compact starter gun | Clear barrel, receiver, feed/ammo details, heat and recoil feedback |
| Heavy MG | Larger, heavier weapon variant | Reinforced receiver, larger ammunition feed, heavier mount |
| Minigun | Multi-barrel rotary weapon | Six-barrel cluster, motor housing, ammunition feed, rotating barrel animation if supported |
| Autocannon | Heavy anti-vehicle weapon | Large barrel, recoil mechanism, ammunition drum/feed, strong firing feedback |
| Bunker emplacement | Existing player position, visually refined | Concrete/sandbag structure, metal brackets, bolts, wear, believable contact shadows |

Keep all weapon pivots, muzzle anchors, crosshair convergence, firing origins, and hit logic aligned with the existing player weapon system. Do not replace gameplay hitboxes with visual mesh triangles.

## 2. Friendly troops

Create visually distinct allied units. Use the existing troop roles and preserve their existing behaviour and stats.

| Unit | Silhouette and equipment | Required animation states |
|---|---|---|
| Rifleman | Standard combat uniform, helmet, backpack, rifle | Idle, walk, run if used, aim, shoot, reload if supported, hit, death |
| Sniper | Distinct long rifle, scope, light ghillie/camouflage details | Idle, aim, shoot, reload if supported, hit, death |
| Rocket soldier | Shoulder launcher and ammunition pack | Idle, walk, aim, launch, reload if supported, hit, death |
| Medic | Medical backpack and visible medical markings | Idle, walk, healing/support action, hit, death |

All allied models must be recognisable from the player's elevated camera. Keep friendly/enemy visual identification obvious through consistent uniform colours or small readable team markings.

## 3. Enemy infantry and paratroopers

| Enemy | Visual design | Requirements |
|---|---|---|
| Rifle soldier | Standard enemy infantry | Rigged character, rifle, helmet, readable silhouette, walk/shoot/hit/death animations |
| Heavy gunner | Heavier armour and larger weapon | Bigger silhouette, heavy weapon, slower visual stance, firing animation |
| Paratrooper | Enemy soldier with parachute rig | Open canopy, suspension lines, believable descent pose, shootable while airborne using existing gameplay hitbox |
| Boss infantry variant (optional art variant) | More imposing armour/equipment | Reuse existing boss gameplay configuration; do not invent new stats or wave rules |

Use animation clips from an available rigged asset where possible. Blend transitions cleanly. Avoid stiff T-pose characters, sliding feet, broken weapon grips, and exaggerated animation speed.

## 4. Ground vehicles

| Vehicle | Visual design | Details to model |
|---|---|---|
| Military jeep | Open or lightly armoured utility vehicle | Four wheels, suspension, windscreen, headlights, grille, doors/body panels, mounted gun if appropriate |
| Heavy armoured jeep / technical (visual variant only) | Reinforced enemy vehicle | Armour plates, roll cage, mounted weapon, rugged tyres |
| Main battle tank | Heavy tracked combat vehicle | Hull, tracks, road wheels, turret, main cannon, hatches, optics, lights, armour panels |
| Siege tank boss | Larger, distinct boss tank | Oversized armour, large turret/cannon, visible weak-point details only if existing gameplay supports them |
| Optional transport vehicle | Only if needed to visually represent an existing enemy role | Do not introduce a new gameplay unit without explicit approval |

Vehicle wheels/tracks should move plausibly. Turrets should rotate only if supported by existing behaviour. Ground vehicles must remain aligned to `getGroundHeight(x, z)`.

## 5. Boats and ships

Build a coherent naval fleet. Each vessel should have a different silhouette so the player can identify threats at a distance.

| Vessel | Gameplay/art role | Visual requirements |
|---|---|---|
| Speedboat / motorboat | Fast enemy boat that delivers soldiers | Low-profile hull, windshield, outboard/inboard motor details, wake, spray, troop seating |
| Armed mortar patrol boat | Optional visual variant or new unit only with approval | Patrol-boat hull, deck mortar, ammunition boxes, radar/antenna, crew positions; do not silently change gameplay rules |
| Landing craft | Transports and drops soldiers | Wide ramp bow, flat cargo deck, troop capacity, steel hull, animated ramp only if supported |
| Patrol warship | Standard naval threat | Larger hull, bridge, radar mast, deck guns, railings, windows, wake |
| Armed warship boss | Boss naval vessel | Larger profile, multiple gun positions, strong silhouette, boss health UI remains separate |
| Battleship boss | Large late-game boss | Large hull, multiple turrets, detailed superstructure, destructible turrets only if current gameplay supports them |

Water requirements:
- Boats and ships must use the existing `getWaterHeight(x, z, t)` source of truth.
- The hull should bob and pitch subtly with the same wave time used by the ocean.
- Add wakes, bow spray, foam and water splashes efficiently.
- Never let a vessel float above or sink below the wave surface because the visual mesh uses a different wave formula.

## 6. Aircraft and air threats

| Aircraft | Visual design | Requirements |
|---|---|---|
| Dogfighter plane | Small agile propeller or established campaign aircraft style | Wings, fuselage, tail, cockpit, engine/propeller details, banking turns |
| Fighter jet | Fast modern jet silhouette | Intakes, wings, tail fins, cockpit canopy, engine exhaust, banking/turning animation |
| Helicopter | Military attack/transport helicopter | Main rotor, tail rotor, cockpit, landing skids/wheels, weapons if appropriate, rotor blur/spin |
| Gunship boss | Large attack aircraft/helicopter silhouette matching existing boss role | Distinct boss scale, weapon mounts, readable attack telegraph |
| Air-strike aircraft | Aircraft used for the existing player air-strike sequence | Clear entry/exit path, bomb/drop effect, contrail or exhaust; preserve existing targeting and cooldown |

Aircraft must be visible against the sky, correctly scaled, and animated smoothly. Do not make the model so dark that it disappears against sunset clouds.

## 7. Environmental and battle props

Add selected props only where they improve the existing beach/bunker composition:
- Sandbags, concrete bunker sections, metal railings, ammo crates and wooden supply crates.
- Barrels, fuel drums, warning signs, small radar units, searchlights and communication antennas.
- Beach debris, rocks, driftwood, seaweed and shoreline foam.
- Distant coastal buildings, cliffs, watchtowers and defensive structures.
- Muzzle flashes, shell casings, bullet impacts, dust bursts, smoke, fire, sparks and water splashes.

Use instancing for repeated props and foliage. Do not clutter the firing lane or obscure incoming enemies.

---

# Part B — Art direction and model quality

## 8. One consistent visual style

Use a **stylised-realistic military game style**:
- Believable military proportions and recognisable silhouettes.
- Detailed but optimised 3D geometry.
- PBR materials with convincing metal, painted metal, rubber, fabric, glass, concrete, wood and water response.
- Natural surface wear, edge roughness and restrained dirt; avoid excessive scratches or noisy camouflage.
- Consistent scale, colour palette, lighting response and texture density across all assets.
- Warm golden-hour beach lighting as the primary theme, while keeping units readable against the sky and sea.
- Avoid toy-like low-detail block shapes, random mismatched art styles, overly shiny plastic, and excessive emissive/neon effects.

The final scene should feel cohesive. Do not combine photorealistic vehicles with unrelated cartoon characters unless the chosen style is intentionally consistent across the entire game.

## 9. Technical asset standards

Prefer `.glb` for final runtime assets. `.gltf` is also acceptable if all referenced files are included in the project and paths work after production build.

For each asset:
- Verify the download source and licence before adding it.
- Prefer CC0 or licences that clearly permit the intended use and distribution.
- Record asset name, source URL, licence, attribution requirement and installed path in `ASSETS.md`.
- Do not use ripped assets, paid assets without a licence, or copyrighted franchise/game models.
- Check model orientation, scale, origin/pivot, material setup, texture paths and animation clips.
- Prefer reasonable polygon counts, shared materials and texture atlases.
- Use 1K textures as a sensible default; use higher resolution selectively on close-up player weapons or important hero assets.
- Use LODs or simplified distant representations for ships, aircraft and units that are far from the camera.
- Ensure models have correct normals, no missing textures, no z-fighting and no unintended transparent materials.

The existing project notes identify a Quaternius rigged enemy soldier asset as already installed. Inspect and reuse it before downloading another soldier. Inspect the existing procedural twin-gun implementation before replacing it.

---

# Part C — Integration rules for this project

## 10. Preserve existing gameplay and world alignment

These are strict requirements:
- Do not change weapon damage, fire rate, ammo, heat, reload, enemy health, reward, AI, threat budget, wave timing, campaign scaling, unlock rules, or save schema.
- Do not change mouse aiming, camera framing, cursor behaviour, crosshair convergence or targeting rules.
- Keep existing invisible/simple collision hitboxes. Do not raycast animated character triangles for bullet hits.
- Keep the current enemy and troop behaviour. A new model is a visual replacement, not a new gameplay implementation.
- Ground soldiers, allies and vehicles must continue to use `getGroundHeight(x, z)`.
- Boats and ships must continue to use `getWaterHeight(x, z, t)`.
- Preserve the current quality settings and any existing shared shell/render systems.
- Keep the folder structure and the rule that tunable numbers live in `src/data/`.
- Follow the project's existing `THREE.Timer` and shadow-map conventions in `GAME_RULES.md`; do not casually replace the established loop or renderer settings.

## 11. Recommended asset loading architecture

Inspect existing code first. Extend existing systems instead of creating duplicates.

If not already present, use a shared model loader based on `GLTFLoader` and `SkeletonUtils.clone`:
- Load each model once and cache the source scene and animations.
- Clone skinned characters safely for multiple active instances.
- Use `AnimationMixer` for rigged character animations.
- Keep model paths, scale, rotation, offsets, animation names and LOD thresholds in data/config files.
- Provide a graceful fallback to the existing procedural model if loading fails.
- Dispose of mixers and temporary resources when entities are removed or a level resets.
- Avoid repeated network requests during enemy spawning.

Keep render models separate from gameplay entities. A model wrapper should not own or change the entity's gameplay stats, pathing, targeting, collision or reward logic.

## 12. Low / Medium / High performance tiers

The project targets approximately 60 FPS. Profile actual frame times; do not promise 60 FPS on every device.

| Setting | Low | Medium | High |
|---|---|---|---|
| Model detail | Simplified LOD / lower geometry | Standard models | Highest available model LOD |
| Textures | Lower resolution, limited anisotropy | Standard 1K textures | Selective higher resolution for hero assets |
| Shadows | Fewer shadow casters / lower map cost | Balanced shadows | Higher-quality supported shadows |
| Animation | Update visible/near units; simplify distant units | Normal update range | Full visible character detail |
| Particles | Low caps, pooling | Standard caps | Higher caps with pooling |
| Reflections | Environment-based only where possible | Existing balanced reflection setting | Existing high-tier reflections, only if performance permits |
| Post-processing | Minimal | Existing medium effects | Existing high effects, tuned subtly |

Additional optimisation:
- Use `InstancedMesh` for repeated static props and suitable repeated effects.
- Use object pooling for tracers, shell casings, smoke and impacts.
- Use frustum culling and distance-based LOD.
- Avoid creating new geometry/materials every frame.
- Avoid excessive transparent layers and expensive real-time lights on every projectile.
- Share textures and materials where visually appropriate.
- Make sure asset loading does not block the game or freeze the UI.

---

# Part D — Antigravity execution prompt

## 13. Copy the following instruction into Antigravity

You are working directly inside my existing **Sea Beach Security** project. Read `GAME_RULES.md`, `ROADMAP.md`, `ASSETS.md`, the relevant step documents, and this complete 3D asset catalogue before changing code.

### Objective
Upgrade the actual game visuals by integrating a consistent set of high-quality 3D models for player weapons, friendly troops, enemy infantry, jeeps, tanks, speedboats, mortar/patrol boats, landing craft, warships, battleships, fighter aircraft, helicopters, gunships and air-strike aircraft.

### Phase 1 — Audit the existing project
1. Inspect the actual source files and asset folders.
2. Make an inventory of models already installed and models currently built procedurally.
3. Inspect the existing Quaternius soldier model and twin machine-gun implementation before replacing anything.
4. Identify which current enemy/entity types need a better visual model.
5. Check the model loader, animation system, hitboxes, terrain height, water height and quality settings.
6. Present a short mapping table: gameplay entity → current visual → proposed replacement → asset status/licence.

Do not claim an asset exists until you have verified its file on disk and loaded it successfully.

### Phase 2 — Source and prepare models
1. Prefer CC0 or clearly compatible downloadable `.glb` assets.
2. Verify licence terms and record exact source and attribution in `ASSETS.md`.
3. Reuse already-installed project assets wherever appropriate.
4. Do not use copyrighted game rips or unlicensed marketplace assets.
5. If a suitable model cannot be found or downloaded, report that clearly and keep the current fallback. Do not invent a URL or silently substitute an unrelated model.
6. Prepare consistent scale, orientation, pivots, materials, texture paths and LODs.

### Phase 3 — Integrate in safe groups
Integrate the models in this order:
1. Player twin machine guns and friendly/enemy soldier models.
2. Speedboat, mortar/patrol boat and landing craft.
3. Jeep and tank, including the siege-tank boss visual.
4. Patrol warship, armed warship boss and battleship boss.
5. Dogfighter, fighter jet, helicopter, gunship and air-strike aircraft.
6. Supporting props and model-specific effects.

For every group, connect the visual model to the existing entity. Preserve gameplay behaviour, stats, hitboxes, aiming, spawn timing and rewards exactly.

### Phase 4 — Animations and effects
- Use correct rigged animations for soldier idle, walk, aim, shoot, reload where supported, hit and death.
- Animate vehicle wheels/tracks and naval wake effects only as appropriate to existing movement.
- Animate ship bobbing with the existing water-height function.
- Animate aircraft banking and rotor/propeller motion without changing their path or attack logic.
- Keep muzzle flashes, tracers, recoil and impact effects attached to the correct weapon anchors.
- Do not add visual effects that conceal targets or the crosshair.

### Phase 5 — Quality and performance
- Make each model work on Low, Medium and High.
- Use LOD, instancing, pooled effects, shared materials and texture limits.
- Make distant enemies readable but less expensive to render.
- Check that model shadows do not make the scene too dark or muddy.
- Keep the HUD and crosshair sharp and readable.
- Target stable frame pacing around 60 FPS on suitable hardware; measure rather than guess.

### Phase 6 — Verify the actual result
For each integrated model group:
1. Run `npm.cmd run build`.
2. Launch the game and inspect the browser console.
3. Test Low, Medium and High.
4. Test shooting, hit detection, death/removal and entity reset.
5. Check that ground units follow `getGroundHeight(x, z)`.
6. Check that boats/ships follow `getWaterHeight(x, z, t)`.
7. Check that all animations stop and resources are disposed when entities are removed.
8. Test a busy scene with many enemies.
9. Capture before/after screenshots from the same camera position if possible.

### Non-negotiable rules
- Do not rebuild the game.
- Do not create a separate showcase scene instead of upgrading the real gameplay scene.
- Do not change gameplay rules or progression.
- Do not replace a working asset until its replacement has loaded and been tested.
- Keep graceful fallbacks for missing models.
- Do not mark a model complete just because a file was downloaded; it must render correctly in the actual game.
- Work in small phases and fix regressions before moving on.

### Final report
Report the following honestly:
- Models found already in the project.
- New models actually downloaded and integrated.
- Source, licence and file path for every new model.
- Models still using procedural fallbacks.
- Files changed.
- Animation and LOD work completed.
- Build result and browser-console result.
- FPS/frame-time observations for Low, Medium and High.
- Screenshots or a clear list of remaining visual problems.

Start with the audit, then implement the first high-priority group. Do not stop at a plan.

---

# Part E — Acceptance checklist

- [ ] Every required asset category has an explicit existing-model / replacement / fallback status.
- [ ] Friendly troops are visually distinct from enemies.
- [ ] Riflemen and heavy gunners have clearly different silhouettes.
- [ ] Speedboat, mortar/patrol boat and landing craft are distinguishable at gameplay distance.
- [ ] Jeep and tank have recognisable wheels/tracks, body and turret details.
- [ ] Patrol warship and boss ships have distinct silhouettes and readable deck structures.
- [ ] Dogfighter, fighter jet, helicopter and gunship are distinguishable in the sky.
- [ ] The air-strike aircraft sequence uses a proper aircraft model while preserving existing targeting/cooldown logic.
- [ ] Character animations work without changing hit detection.
- [ ] Ships follow the exact existing ocean-height function.
- [ ] Ground units follow the exact existing ground-height function.
- [ ] Missing asset fallback works without crashing.
- [ ] Low / Medium / High all work.
- [ ] Production build passes and browser console has no new errors.
- [ ] No unlicensed or unrecorded asset has been added.

**Important:** The mortar boat is listed as an optional new visual/gameplay variant because it is not part of the currently documented enemy roster. Do not add it as a new enemy or alter wave rules unless the project owner explicitly approves that gameplay change. It can first be treated as a visual variant of an existing patrol-boat role.
