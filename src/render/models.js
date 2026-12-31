import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MODEL_CONFIG, MODEL_OVERRIDES, PACK_MODELS } from '../data/models.js';

function bindRigNodes(root) {
  const bound = {
    turret: null,
    barrel: null,
    wheels: [],
    propeller: null,
    rotor: null,
    tailRotor: null,
    radar: null,
    ramp: null,
    muzzle: null,
  };
  root.traverse((obj) => {
    const n = (obj.name || '').toLowerCase();
    if (!n) return;
    if (!bound.turret && n.includes('turret')) bound.turret = obj;
    else if (!bound.barrel && n.includes('barrel')) bound.barrel = obj;
    else if (n.startsWith('wheel_') || n.startsWith('wheel')) bound.wheels.push(obj);
    else if (!bound.propeller && (n.includes('propeller') || n === 'prop')) bound.propeller = obj;
    else if (!bound.tailRotor && (n.includes('tailrotor') || n.includes('tail_rotor'))) bound.tailRotor = obj;
    else if (!bound.rotor && (n.includes('mainrotor') || n.includes('rotor'))) bound.rotor = obj;
    else if (!bound.radar && n.includes('radar')) bound.radar = obj;
    else if (!bound.ramp && n.includes('ramp')) bound.ramp = obj;
    else if (!bound.muzzle && n.includes('muzzle')) bound.muzzle = obj;
  });
  return bound;
}

function findClip(animations, candidates) {
  if (!animations || animations.length === 0) return null;
  for (const name of candidates) {
    const found = animations.find((clip) => clip.name.toLowerCase() === name.toLowerCase());
    if (found) return found;
  }
  for (const name of candidates) {
    const found = animations.find((clip) => clip.name.toLowerCase().includes(name.toLowerCase()));
    if (found) return found;
  }
  return animations[0];
}

function measureObjectBounds(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const temp = new THREE.Box3();
  let found = false;

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.visible) return;
    if (obj.geometry) {
      obj.geometry.computeBoundingBox();
      if (obj.geometry.boundingBox) {
        temp.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
        box.union(temp);
        found = true;
      }
    }
  });

  return found && !box.isEmpty() ? box : null;
}

export function createModelLibrary({ qualityId = 'medium' } = {}) {
  const loader = new GLTFLoader();
  const cache = new Map();
  const packResolved = new Map();
  let activeQualityId = qualityId;
  let onPackReadyCallbacks = [];

  function applyQualityToClone(root) {
    const isLow = activeQualityId === 'low';
    const isHigh = activeQualityId === 'high' || activeQualityId === 'ultra';
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.frustumCulled = false;
      obj.castShadow = !isLow;
      obj.receiveShadow = isHigh;
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat.isMeshStandardMaterial) {
            mat.envMapIntensity = isLow ? 0.15 : (activeQualityId === 'ultra' ? 0.72 : (isHigh ? 0.58 : 0.38));
            mat.needsUpdate = true;
          }
        }
      }
    });
  }

  function loadRiggedCharacter(cacheKey, cfg) {
    if (cache.has(cacheKey)) return cache.get(cacheKey);
    const promise = new Promise((resolve) => {
      loader.load(
        cfg.url,
        (gltf) => {
          const weaponSet = new Set(cfg.weaponNodeNames || []);
          const defaultWeapon = cfg.activeWeaponNode || 'AK';
          gltf.scene.traverse((obj) => {
            if (weaponSet.has(obj.name)) {
              obj.visible = obj.name === defaultWeapon;
            }
          });
          const box = measureObjectBounds(gltf.scene);
          const rawHeight = box ? Math.max(0.01, box.max.y - box.min.y) : 1;
          const scale = cfg.targetHeight / rawHeight;
          const offsetY = box ? -box.min.y * scale : 0;

          const clips = {};
          for (const [key, list] of Object.entries(cfg.clips)) {
            clips[key] = findClip(gltf.animations, list);
          }

          const entry = { gltf, scale, offsetY, clips, cfg };
          cache.set(`${cacheKey}Resolved`, entry);
          resolve(entry);
        },
        undefined,
        () => resolve(null),
      );
    });
    cache.set(cacheKey, promise);
    return promise;
  }

  function instantiateRiggedCharacter(cacheKey, activeWeaponNode = null, initialClip = 'walk') {
    const entry = cache.get(`${cacheKey}Resolved`);
    if (!entry) return null;
    const { cfg } = entry;
    const clonedScene = cloneSkeleton(entry.gltf.scene);

    const weaponSet = new Set(cfg.weaponNodeNames || []);
    const flashMaterials = [];
    const seenMat = new Map();
    const targetWeapon = activeWeaponNode !== null ? activeWeaponNode : cfg.activeWeaponNode;

    clonedScene.traverse((obj) => {
      if (weaponSet.has(obj.name)) {
        obj.visible = targetWeapon ? obj.name === targetWeapon : false;
      }
      if (obj.isMesh && obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map((m) => {
            if (!seenMat.has(m)) {
              const copy = m.clone();
              seenMat.set(m, copy);
              flashMaterials.push(copy);
            }
            return seenMat.get(m);
          });
        } else {
          if (!seenMat.has(obj.material)) {
            const copy = obj.material.clone();
            seenMat.set(obj.material, copy);
            flashMaterials.push(copy);
          }
          obj.material = seenMat.get(obj.material);
        }
      }
    });

    clonedScene.scale.setScalar(entry.scale);
    clonedScene.position.y = entry.offsetY;
    clonedScene.rotation.y = cfg.rotationY || 0;
    applyQualityToClone(clonedScene);

    const mixer = new THREE.AnimationMixer(clonedScene);
    const actions = {};
    for (const [key, clip] of Object.entries(entry.clips)) {
      if (!clip) continue;
      const action = mixer.clipAction(clip);
      if (key === 'death') {
        action.loop = THREE.LoopOnce;
        action.clampWhenFinished = true;
        action.timeScale = cfg.deathTimeScale || 1.2;
      } else if (key === 'hit') {
        action.loop = THREE.LoopOnce;
        action.clampWhenFinished = false;
      } else if (key === 'walk') {
        action.timeScale = cfg.walkTimeScale || 1.0;
      } else if (key === 'shoot') {
        action.timeScale = cfg.shootTimeScale || 1.0;
      }
      actions[key] = action;
    }

    let currentAction = null;
    let currentState = null;

    function play(stateKey, { force = false } = {}) {
      const next = actions[stateKey] || actions.idle || actions.walk;
      if (!next) return;
      if (!force && currentState === stateKey) return;
      if (currentAction && currentAction !== next) {
        currentAction.fadeOut(cfg.fadeDuration || 0.16);
      }
      next.reset().fadeIn(cfg.fadeDuration || 0.16).play();
      currentAction = next;
      currentState = stateKey;
    }

    const startAction = actions[initialClip] || actions.idle || actions.walk;
    if (startAction) {
      startAction.play();
      currentAction = startAction;
      currentState = initialClip;
    }

    return {
      scene: clonedScene,
      mixer,
      play,
      getState() {
        return currentState;
      },
      hitDuration: entry.clips.hit ? Math.min(0.45, Math.max(0.18, entry.clips.hit.duration * 0.85)) : 0.28,
      resetPose() {
        mixer.stopAllAction();
        mixer.setTime(0);
        currentAction = null;
        currentState = null;
      },
      flashMaterials,
      dispose() {
        mixer.stopAllAction();
        mixer.uncacheRoot(clonedScene);
      },
    };
  }

  function loadPackModel(key) {
    const spec = PACK_MODELS[key];
    if (!spec) return Promise.resolve(null);
    if (cache.has(`pack_${key}`)) return cache.get(`pack_${key}`);

    const promise = new Promise((resolve) => {
      loader.load(
        spec.url,
        (gltf) => {
          const wrapper = new THREE.Group();
          gltf.scene.rotation.order = 'YXZ';
          gltf.scene.rotation.x = spec.rotX ?? 0;
          gltf.scene.rotation.y = spec.rotY ?? 0;
          wrapper.add(gltf.scene);

          const rawBox = measureObjectBounds(wrapper);
          let scale = 1;
          let offsetY = 0;
          let offsetZ = 0;
          if (rawBox) {
            const size = new THREE.Vector3();
            const center = new THREE.Vector3();
            rawBox.getSize(size);
            rawBox.getCenter(center);
            const longest = Math.max(size.z, size.x, 0.01);
            scale = spec.targetLength / longest;
            if (spec.groundAlign) {
              offsetY = -rawBox.min.y * scale;
            } else {
              offsetY = -center.y * scale;
            }
            offsetZ = -center.z * scale;
          }

          const entry = { scene: wrapper, scale, offsetY, offsetZ, spec };
          packResolved.set(key, entry);
          resolve(entry);
        },
        undefined,
        () => resolve(null),
      );
    });

    cache.set(`pack_${key}`, promise);
    return promise;
  }

  function instantiatePackModel(key, { cloneMaterials = true } = {}) {
    const entry = packResolved.get(key);
    if (!entry) return null;

    const root = new THREE.Group();
    const cloned = entry.scene.clone(true);
    cloned.scale.setScalar(entry.scale);
    cloned.position.set(
      0,
      entry.offsetY + (entry.spec.offsetY || 0),
      entry.offsetZ + (entry.spec.offsetZ || 0),
    );
    root.add(cloned);

    const flashMaterials = [];
    if (cloneMaterials) {
      const seen = new Map();
      cloned.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const mapMat = (m) => {
          if (!seen.has(m)) {
            const copy = m.clone();
            seen.set(m, copy);
            flashMaterials.push(copy);
          }
          return seen.get(m);
        };
        obj.material = Array.isArray(obj.material)
          ? obj.material.map(mapMat)
          : mapMat(obj.material);
      });
    }

    applyQualityToClone(cloned);
    return { root, flashMaterials };
  }

  function isPackReady(key) {
    return packResolved.has(key);
  }

  function loadEnemySoldier() {
    return loadRiggedCharacter('enemySoldier', MODEL_CONFIG.enemySoldier);
  }

  function loadAlliedSoldier() {
    return loadRiggedCharacter('alliedSoldier', MODEL_CONFIG.alliedSoldier);
  }

  function instantiateEnemySoldier() {
    return instantiateRiggedCharacter('enemySoldier', MODEL_CONFIG.enemySoldier.activeWeaponNode, 'walk');
  }

  function instantiateAlliedSoldier(troopTypeId = 'rifleman') {
    const weapon = MODEL_CONFIG.alliedSoldier.weaponByTroop[troopTypeId] ?? 'AK';
    return instantiateRiggedCharacter('alliedSoldier', weapon, 'idle');
  }

  function isEnemySoldierReady() {
    return cache.has('enemySoldierResolved');
  }

  function isAlliedSoldierReady() {
    return cache.has('alliedSoldierResolved');
  }

  function setQuality(nextQualityId) {
    activeQualityId = nextQualityId;
  }

  function onPackReady(cb) {
    onPackReadyCallbacks.push(cb);
  }

  function loadOverrideModel(key) {
    const spec = MODEL_OVERRIDES[key];
    if (!spec || !spec.url) return Promise.resolve(null);
    const cacheKey = `override_${key}`;
    if (cache.has(cacheKey)) return cache.get(cacheKey);

    const promise = new Promise((resolve) => {
      loader.load(
        spec.url,
        (gltf) => {
          const wrapper = new THREE.Group();
          gltf.scene.rotation.order = 'YXZ';
          gltf.scene.rotation.x = spec.rotX ?? 0;
          gltf.scene.rotation.y = spec.rotY ?? 0;
          wrapper.add(gltf.scene);

          const rawBox = measureObjectBounds(wrapper);
          let scale = spec.scale ?? 1;
          let offsetY = spec.offsetY ?? 0;
          let offsetZ = spec.offsetZ ?? 0;
          if (rawBox && spec.targetLength) {
            const size = new THREE.Vector3();
            const center = new THREE.Vector3();
            rawBox.getSize(size);
            rawBox.getCenter(center);
            const longest = Math.max(size.z, size.x, 0.01);
            scale = spec.targetLength / longest;
            offsetY = spec.groundAlign ? -rawBox.min.y * scale : -center.y * scale;
            offsetZ = -center.z * scale;
          }

          const clips = {
            idle: findClip(gltf.animations, ['idle']),
            walk: findClip(gltf.animations, ['walk']),
            run: findClip(gltf.animations, ['run', 'walk']),
            aim: findClip(gltf.animations, ['aim', 'idle_shoot', 'idle']),
            shoot: findClip(gltf.animations, ['shoot', 'fire', 'idle_shoot']),
            death: findClip(gltf.animations, ['death', 'die']),
          };
          const entry = {
            gltf,
            scene: wrapper,
            scale,
            offsetY,
            offsetZ,
            clips,
            spec,
            hasAnimations: Boolean(gltf.animations && gltf.animations.length > 0),
          };
          packResolved.set(cacheKey, entry);
          resolve(entry);
        },
        undefined,
        () => resolve(null),
      );
    });

    cache.set(cacheKey, promise);
    return promise;
  }

  function instantiateOverrideModel(key, { cloneMaterials = true } = {}) {
    const entry = packResolved.get(`override_${key}`);
    if (!entry) return null;

    const root = new THREE.Group();
    const cloned = entry.hasAnimations ? cloneSkeleton(entry.scene) : entry.scene.clone(true);
    cloned.scale.setScalar(entry.scale);
    cloned.position.set(0, entry.offsetY, entry.offsetZ);
    root.add(cloned);

    const flashMaterials = [];
    if (cloneMaterials) {
      const seen = new Map();
      cloned.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const mapMat = (m) => {
          if (!seen.has(m)) {
            const copy = m.clone();
            seen.set(m, copy);
            flashMaterials.push(copy);
          }
          return seen.get(m);
        };
        obj.material = Array.isArray(obj.material) ? obj.material.map(mapMat) : mapMat(obj.material);
      });
    }

    applyQualityToClone(cloned);
    const nodes = bindRigNodes(cloned);

    let mixer = null;
    const actions = {};
    if (entry.hasAnimations) {
      mixer = new THREE.AnimationMixer(cloned);
      for (const [k, clip] of Object.entries(entry.clips)) {
        if (!clip) continue;
        const action = mixer.clipAction(clip);
        if (k === 'death') {
          action.loop = THREE.LoopOnce;
          action.clampWhenFinished = true;
        }
        actions[k] = action;
      }
    }

    let currentAction = null;
    let currentState = null;
    const anim = mixer
      ? {
          mixer,
          play(stateKey, { force = false } = {}) {
            const next = actions[stateKey] || actions.idle || actions.walk;
            if (!next || (!force && currentState === stateKey)) return;
            if (currentAction && currentAction !== next) currentAction.fadeOut(0.16);
            next.reset().fadeIn(0.16).play();
            currentAction = next;
            currentState = stateKey;
          },
          resetPose() {
            mixer.stopAllAction();
            mixer.setTime(0);
            currentAction = null;
            currentState = null;
          },
          dispose() {
            mixer.stopAllAction();
            mixer.uncacheRoot(cloned);
          },
        }
      : null;

    return { root, flashMaterials, nodes, anim, isOverrideModel: true };
  }

  function hasOverride(key) {
    return packResolved.has(`override_${key}`);
  }

  function preloadAll() {
    const tasks = [
      loadEnemySoldier(),
      loadAlliedSoldier(),
      ...Object.keys(PACK_MODELS).map((k) => loadPackModel(k)),
      ...Object.keys(MODEL_OVERRIDES).map((k) => loadOverrideModel(k)),
    ];
    return Promise.all(tasks).then((res) => {
      for (const cb of onPackReadyCallbacks) cb();
      onPackReadyCallbacks = [];
      return res;
    });
  }

  return {
    preloadAll,
    onPackReady,
    loadEnemySoldier,
    loadAlliedSoldier,
    instantiateEnemySoldier,
    instantiateAlliedSoldier,
    instantiatePackModel,
    instantiateOverrideModel,
    hasOverride,
    isEnemySoldierReady,
    isAlliedSoldierReady,
    isPackReady,
    setQuality,
  };
}
