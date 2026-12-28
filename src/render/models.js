import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MODEL_CONFIG } from '../data/models.js';

function findClip(animations, candidates) {
  if (!animations || animations.length === 0) return null;
  for (const name of candidates) {
    const found = animations.find((clip) => clip.name === name);
    if (found) return found;
  }
  return animations[0];
}

function measureCharacterScaleAndOffset(scene, targetHeight) {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const temp = new THREE.Box3();
  let foundMesh = false;

  scene.traverse((obj) => {
    if (!obj.isMesh || !obj.visible) return;
    if (obj.geometry) {
      obj.geometry.computeBoundingBox();
      if (obj.geometry.boundingBox) {
        temp.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld);
        box.union(temp);
        foundMesh = true;
      }
    }
  });

  if (!foundMesh || box.isEmpty()) {
    return { scale: 1, offsetY: 0 };
  }

  const rawHeight = Math.max(0.01, box.max.y - box.min.y);
  const scale = targetHeight / rawHeight;
  const offsetY = -box.min.y * scale;
  return { scale, offsetY };
}

export function createModelLibrary({ qualityId = 'medium' } = {}) {
  const loader = new GLTFLoader();
  const cache = new Map();
  let activeQualityId = qualityId;

  function applyQualityToClone(root) {
    const isLow = activeQualityId === 'low';
    const isHigh = activeQualityId === 'high';
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = !isLow;
      obj.receiveShadow = isHigh;
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat.isMeshStandardMaterial) {
            mat.envMapIntensity = isLow ? 0.15 : (isHigh ? 0.65 : 0.42);
            mat.needsUpdate = true;
          }
        }
      }
    });
  }

  function loadEnemySoldier() {
    const cfg = MODEL_CONFIG.enemySoldier;
    if (cache.has('enemySoldier')) {
      return cache.get('enemySoldier');
    }

    const promise = new Promise((resolve) => {
      loader.load(
        cfg.url,
        (gltf) => {
          // Hide all bundled weapons except the rifleman AK before measuring height
          const weaponSet = new Set(cfg.weaponNodeNames);
          gltf.scene.traverse((obj) => {
            if (weaponSet.has(obj.name)) {
              obj.visible = obj.name === cfg.activeWeaponNode;
            }
          });

          const { scale, offsetY } = measureCharacterScaleAndOffset(gltf.scene, cfg.targetHeight);
          const entry = {
            gltf,
            scale,
            offsetY,
            clips: {
              walk: findClip(gltf.animations, cfg.clips.walk),
              shoot: findClip(gltf.animations, cfg.clips.shoot),
              hit: findClip(gltf.animations, cfg.clips.hit),
              death: findClip(gltf.animations, cfg.clips.death),
              idle: findClip(gltf.animations, cfg.clips.idle),
            },
          };
          entry.ready = true;
          cache.set('enemySoldierResolved', entry);
          resolve(entry);
        },
        undefined,
        () => {
          // Graceful fallback to procedural soldier if missing or failed
          resolve(null);
        },
      );
    });

    cache.set('enemySoldier', promise);
    return promise;
  }

  function instantiateEnemySoldier() {
    const entry = cache.get('enemySoldierResolved');
    if (!entry) return null;

    const cfg = MODEL_CONFIG.enemySoldier;
    const clonedScene = cloneSkeleton(entry.gltf.scene);

    // Keep only the active weapon visible on each clone & clone materials only for hit-flash safety
    const weaponSet = new Set(cfg.weaponNodeNames);
    const flashMaterials = [];
    const seenMat = new Map();

    clonedScene.traverse((obj) => {
      if (weaponSet.has(obj.name)) {
        obj.visible = obj.name === cfg.activeWeaponNode;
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
    clonedScene.rotation.y = cfg.rotationY;
    applyQualityToClone(clonedScene);

    const mixer = new THREE.AnimationMixer(clonedScene);
    const actions = {};
    for (const [key, clip] of Object.entries(entry.clips)) {
      if (!clip) continue;
      const action = mixer.clipAction(clip);
      if (key === 'death') {
        action.loop = THREE.LoopOnce;
        action.clampWhenFinished = true;
        action.timeScale = cfg.deathTimeScale;
      } else if (key === 'hit') {
        action.loop = THREE.LoopOnce;
        action.clampWhenFinished = false;
      } else if (key === 'walk') {
        action.timeScale = cfg.walkTimeScale;
      } else if (key === 'shoot') {
        action.timeScale = cfg.shootTimeScale;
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
        currentAction.fadeOut(cfg.fadeDuration);
      }
      next.reset().fadeIn(cfg.fadeDuration).play();
      currentAction = next;
      currentState = stateKey;
    }

    // Start immediately in walking pose
    if (actions.walk) {
      actions.walk.play();
      currentAction = actions.walk;
      currentState = 'walk';
    }

    return {
      scene: clonedScene,
      mixer,
      play,
      flashMaterials,
      dispose() {
        mixer.stopAllAction();
        mixer.uncacheRoot(clonedScene);
      },
    };
  }

  function setQuality(nextQualityId) {
    activeQualityId = nextQualityId;
  }

  function isEnemySoldierReady() {
    return cache.has('enemySoldierResolved');
  }

  function preloadAll() {
    return Promise.all([loadEnemySoldier()]);
  }

  return {
    preloadAll,
    loadEnemySoldier,
    instantiateEnemySoldier,
    isEnemySoldierReady,
    setQuality,
  };
}
