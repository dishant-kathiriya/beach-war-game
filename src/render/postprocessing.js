import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { POSTPROCESSING_CONFIG } from '../data/postprocessing.js';
import { SCENE_CONFIG } from '../data/scene.js';

const SunsetGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSunScreenPos: { value: new THREE.Vector2(0.75, 0.72) },
    uSunVisible: { value: 1.0 },
    uGodRaysStrength: { value: 0.0 },
    uAnamorphicStrength: { value: 0.0 },
    uVignetteStrength: { value: 0.18 },
    uWarmth: { value: 0.05 },
    uContrast: { value: 1.05 },
    uSaturation: { value: 1.07 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uSunScreenPos;
    uniform float uSunVisible;
    uniform float uGodRaysStrength;
    uniform float uAnamorphicStrength;
    uniform float uVignetteStrength;
    uniform float uWarmth;
    uniform float uContrast;
    uniform float uSaturation;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = max(texel.rgb, vec3(0.0));

      // Lightweight sunset radial god-ray glow (kept subtle so horizon enemies stay crisp)
      if (uGodRaysStrength > 0.001 && uSunVisible > 0.01) {
        vec2 toSun = vUv - uSunScreenPos;
        float dist = length(toSun);
        float halo = exp(-dist * 3.8);
        float angle = atan(toSun.y, toSun.x);
        float rays = 0.65 + 0.35 * sin(angle * 7.0) * sin(angle * 11.0 + 1.4);
        vec3 rayCol = vec3(1.0, 0.78, 0.5) * halo * rays * uGodRaysStrength * uSunVisible * 0.48;
        col += rayCol;
      }

      // Very subtle horizontal anamorphic lens streak on High tier only
      if (uAnamorphicStrength > 0.001 && uSunVisible > 0.01) {
        float dy = abs(vUv.y - uSunScreenPos.y);
        float dx = abs(vUv.x - uSunScreenPos.x);
        float streak = exp(-dy * 42.0) * exp(-dx * 2.2);
        col += vec3(1.0, 0.84, 0.62) * streak * uAnamorphicStrength * uSunVisible * 0.45;
      }

      // Golden-hour white balance & gentle contrast/saturation curve in linear space
      col *= vec3(1.0 + uWarmth, 1.0 + uWarmth * 0.35, 1.0 - uWarmth * 0.55);
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = pow(max(col, vec3(0.0)), vec3(1.0 / max(0.85, 0.96 + (uContrast - 1.0) * 0.4)));
      col = max((col - 0.18) * uContrast + 0.18, vec3(0.0));

      // Restrained edge vignette drawing focus toward the bunker sightline
      vec2 vc = vUv - 0.5;
      float vig = 1.0 - dot(vc, vc) * uVignetteStrength * 1.35;
      col *= clamp(vig, 0.72, 1.0);

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

export function createPostProcessing(renderer, scene, camera, initialQualityId = 'medium') {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const sunWorldDir = new THREE.Vector3(...SCENE_CONFIG.lights.sun.position).normalize();
  const tempSun = new THREE.Vector3();

  const MAX_ULTRA_MSAA_PIXELS = 2500000;
  let currentQualityId = initialQualityId;
  let enabled = false;
  let currentSamples = 0;

  function computeDesiredSamples(qualityId, logicalW, logicalH, dpr) {
    if (qualityId !== 'ultra') return 0;
    const backingPixels = Math.round(logicalW * dpr) * Math.round(logicalH * dpr);
    if (backingPixels > MAX_ULTRA_MSAA_PIXELS) return 0;
    const maxCap = renderer.capabilities.maxSamples || 0;
    return Math.min(2, maxCap);
  }

  function createComposerTarget(logicalW, logicalH, dpr, samples) {
    const bw = Math.max(1, Math.round(logicalW * dpr));
    const bh = Math.max(1, Math.round(logicalH * dpr));
    return new THREE.WebGLRenderTarget(bw, bh, {
      type: THREE.HalfFloatType,
      samples,
    });
  }

  const initialDpr = renderer.getPixelRatio();
  currentSamples = computeDesiredSamples(initialQualityId, width, height, initialDpr);
  const initialRT = createComposerTarget(width, height, initialDpr, currentSamples);
  const composer = new EffectComposer(renderer, initialRT);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.round(width * 0.5)), Math.max(1, Math.round(height * 0.5))),
    0.16,
    0.35,
    0.98,
  );
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(SunsetGradeShader);
  composer.addPass(gradePass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  function applyQuality(qualityId) {
    currentQualityId = POSTPROCESSING_CONFIG[qualityId] ? qualityId : 'medium';
    const cfg = POSTPROCESSING_CONFIG[currentQualityId];
    enabled = cfg.enabled;

    bloomPass.enabled = cfg.bloom;
    bloomPass.strength = cfg.bloomStrength;
    bloomPass.radius = cfg.bloomRadius;
    bloomPass.threshold = Math.max(0.96, cfg.bloomThreshold);

    gradePass.enabled = cfg.grade;
    gradePass.uniforms.uGodRaysStrength.value = cfg.godRaysStrength;
    gradePass.uniforms.uAnamorphicStrength.value = cfg.anamorphicStrength;
    gradePass.uniforms.uVignetteStrength.value = cfg.vignetteStrength;
    gradePass.uniforms.uWarmth.value = cfg.warmth;
    gradePass.uniforms.uContrast.value = cfg.contrast;
    gradePass.uniforms.uSaturation.value = cfg.saturation;

    onResize();
  }

  function onResize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = renderer.getPixelRatio();
    const cfg = POSTPROCESSING_CONFIG[currentQualityId] || POSTPROCESSING_CONFIG.medium;
    const nextSamples = computeDesiredSamples(currentQualityId, w, h, dpr);
    if (nextSamples !== currentSamples) {
      currentSamples = nextSamples;
      composer.reset(createComposerTarget(w, h, dpr, currentSamples));
    }
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    bloomPass.setSize(
      Math.max(1, Math.round(w * cfg.bloomScale)),
      Math.max(1, Math.round(h * cfg.bloomScale)),
    );
  }

  function render() {
    if (!enabled) {
      renderer.render(scene, camera);
      return;
    }

    if (gradePass.enabled) {
      tempSun.copy(sunWorldDir).multiplyScalar(320).add(camera.position).project(camera);
      const inFront = tempSun.z < 1.0 && tempSun.z > -1.0;
      gradePass.uniforms.uSunVisible.value = inFront ? 1.0 : 0.0;
      gradePass.uniforms.uSunScreenPos.value.set(
        tempSun.x * 0.5 + 0.5,
        tempSun.y * 0.5 + 0.5,
      );
    }

    composer.render();
  }

  function applyTheme(theme) {
    if (theme && theme.sun && theme.sun.position) {
      sunWorldDir.set(...theme.sun.position).normalize();
    }
  }

  function isEnabled() {
    return enabled;
  }

  function dispose() {
    composer.dispose();
    if (bloomPass.dispose) bloomPass.dispose();
  }

  applyQuality(initialQualityId);

  return {
    applyQuality,
    applyTheme,
    onResize,
    render,
    isEnabled,
    dispose,
  };
}
