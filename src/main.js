import './style.css';
import * as THREE from 'three';
import { SCENE_CONFIG } from './data/scene.js';
import { createSky } from './world/sky.js';
import { createOcean } from './world/ocean.js';
import { createBeach } from './world/beach.js';
import { createLights } from './world/lights.js';
import { createPlayerTurret } from './entities/player.js';
import { createProjectiles } from './entities/projectile.js';
import { createCombatSystem } from './systems/combat.js';
import { createHud } from './ui/hud.js';

function init() {
  const { renderer: rCfg, camera: cCfg } = SCENE_CONFIG;

  const renderer = new THREE.WebGLRenderer({ antialias: rCfg.antialias });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, rCfg.maxPixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = rCfg.exposure;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(rCfg.fogColor, rCfg.fogNear, rCfg.fogFar);

  const camera = new THREE.PerspectiveCamera(
    cCfg.fov,
    window.innerWidth / window.innerHeight,
    cCfg.near,
    cCfg.far,
  );
  camera.position.set(...cCfg.position);
  camera.lookAt(...cCfg.lookAt);

  const sky = createSky();
  scene.add(sky.mesh);

  createLights(scene);

  const beach = createBeach();
  scene.add(beach.group);

  const ocean = createOcean();
  scene.add(ocean.mesh);

  const turret = createPlayerTurret();
  scene.add(turret.root);

  const projectiles = createProjectiles(scene, turret.muzzleAnchor);
  const combat = createCombatSystem({
    camera,
    domElement: renderer.domElement,
    turret,
    beach,
    ocean,
    projectiles,
  });
  const hud = createHud();

  const timer = new THREE.Timer();
  timer.connect(document);

  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', onResize);

  function animate() {
    requestAnimationFrame(animate);
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    const elapsed = timer.getElapsed();

    ocean.update(elapsed);
    beach.update(elapsed);
    combat.update(dt);
    projectiles.update(dt);
    hud.update(combat.getState());

    renderer.render(scene, camera);
  }

  animate();
}

init();
