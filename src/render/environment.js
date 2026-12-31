import * as THREE from 'three';
import { SCENE_CONFIG } from '../data/scene.js';

export function createEnvironmentLighting(renderer, scene, initialPreset) {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  // Lightweight procedural golden-hour HDRI-style environment scene baked via PMREM
  const envScene = new THREE.Scene();
  const { sky, lights } = SCENE_CONFIG;
  const sunDir = new THREE.Vector3(...lights.sun.position).normalize();

  const domeGeo = new THREE.SphereGeometry(20, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uZenith: { value: new THREE.Color(sky.zenithColor) },
      uMid: { value: new THREE.Color(sky.midColor) },
      uHorizon: { value: new THREE.Color(sky.horizonColor) },
      uGround: { value: new THREE.Color(0x6d5642) },
      uSunColor: { value: new THREE.Color(sky.sunCoreColor) },
      uSunDir: { value: sunDir },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col;
        if (d.y >= 0.0) {
          col = mix(uHorizon, uMid, smoothstep(0.0, 0.3, d.y));
          col = mix(col, uZenith, smoothstep(0.22, 0.85, d.y));
        } else {
          col = mix(uHorizon * 0.72, uGround, smoothstep(0.0, -0.45, d.y));
        }
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 24.0) * 1.4;
        col += uSunColor * pow(sunAmt, 200.0) * 4.5;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  let envRT = pmremGenerator.fromScene(envScene, 0.03);
  scene.environment = envRT.texture;
  scene.environmentIntensity = initialPreset.envIntensity;

  function applyQuality(preset) {
    scene.environmentIntensity = preset.envIntensity;
  }

  function applyTheme(theme) {
    if (!theme) return;
    if (theme.sky) {
      domeMat.uniforms.uZenith.value.setHex(theme.sky.zenithColor);
      domeMat.uniforms.uMid.value.setHex(theme.sky.midColor);
      domeMat.uniforms.uHorizon.value.setHex(theme.sky.horizonColor);
      domeMat.uniforms.uSunColor.value.setHex(theme.sky.sunCoreColor);
    }
    if (theme.hemi) {
      domeMat.uniforms.uGround.value.setHex(theme.hemi.groundColor);
    }
    if (theme.sun && theme.sun.position) {
      domeMat.uniforms.uSunDir.value.set(...theme.sun.position).normalize();
    }
    const nextRT = pmremGenerator.fromScene(envScene, 0.03);
    scene.environment = nextRT.texture;
    envRT.dispose();
    envRT = nextRT;
  }

  function dispose() {
    scene.environment = null;
    envRT.dispose();
    domeGeo.dispose();
    domeMat.dispose();
    pmremGenerator.dispose();
  }

  return { applyQuality, applyTheme, dispose };
}
