import * as THREE from 'three';
import { SCENE_CONFIG } from '../data/scene.js';

export function createLights(scene) {
  const cfg = SCENE_CONFIG.lights;

  // Low golden-hour sun positioned in front-right over the sea
  const sunLight = new THREE.DirectionalLight(cfg.sun.color, cfg.sun.intensity);
  sunLight.name = 'SunsetKeyLight';
  sunLight.position.set(...cfg.sun.position);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(cfg.sun.shadowMapSize, cfg.sun.shadowMapSize);
  sunLight.shadow.bias = cfg.sun.shadowBias;
  sunLight.shadow.normalBias = cfg.sun.shadowNormalBias;

  const bounds = cfg.sun.shadowBounds;
  sunLight.shadow.camera.left = bounds.left;
  sunLight.shadow.camera.right = bounds.right;
  sunLight.shadow.camera.top = bounds.top;
  sunLight.shadow.camera.bottom = bounds.bottom;
  sunLight.shadow.camera.near = bounds.near;
  sunLight.shadow.camera.far = bounds.far;
  scene.add(sunLight);

  // Soft sky-to-sand ambient bounce
  const hemiLight = new THREE.HemisphereLight(
    cfg.hemisphere.skyColor,
    cfg.hemisphere.groundColor,
    cfg.hemisphere.intensity,
  );
  hemiLight.name = 'SkySandHemiLight';
  scene.add(hemiLight);

  // Strong rear/operator-side fill so the back of the machine gun stays clearly visible
  const rearFillLight = new THREE.DirectionalLight(
    cfg.rearFill.color,
    cfg.rearFill.intensity,
  );
  rearFillLight.name = 'OperatorRearFillLight';
  rearFillLight.position.set(...cfg.rearFill.position);
  scene.add(rearFillLight);

  // Secondary warm bounce from rear-right to sculpt the turret shield and ammo box
  const sideBounceLight = new THREE.DirectionalLight(
    cfg.sideBounce.color,
    cfg.sideBounce.intensity,
  );
  sideBounceLight.name = 'WarmBounceFillLight';
  sideBounceLight.position.set(...cfg.sideBounce.position);
  scene.add(sideBounceLight);

  function applyQuality(preset) {
    if (!preset) return;
    sunLight.castShadow = preset.id !== 'low';
    const size = preset.shadowMapSize;
    if (sunLight.shadow.mapSize.x !== size || sunLight.shadow.mapSize.y !== size) {
      sunLight.shadow.mapSize.set(size, size);
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
    }
  }

  function applyTheme(theme) {
    if (!theme) return;
    if (theme.sun) {
      sunLight.color.setHex(theme.sun.color);
      sunLight.intensity = theme.sun.intensity;
      if (theme.sun.position) sunLight.position.set(...theme.sun.position);
    }
    if (theme.hemi) {
      hemiLight.color.setHex(theme.hemi.skyColor);
      hemiLight.groundColor.setHex(theme.hemi.groundColor);
      hemiLight.intensity = theme.hemi.intensity;
    }
  }

  return { sunLight, hemiLight, rearFillLight, sideBounceLight, applyQuality, applyTheme };
}
