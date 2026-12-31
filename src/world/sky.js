import * as THREE from 'three';
import { SCENE_CONFIG } from '../data/scene.js';
import { CLOUD_CONFIG, PARTICLE_QUALITY } from '../data/particles.js';

export function createSky() {
  const { sky, lights } = SCENE_CONFIG;
  const sunDirection = new THREE.Vector3(...lights.sun.position).normalize();

  const geometry = new THREE.SphereGeometry(
    sky.radius,
    sky.widthSegments,
    sky.heightSegments,
  );

  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color(sky.zenithColor) },
      uMidColor: { value: new THREE.Color(sky.midColor) },
      uHorizonColor: { value: new THREE.Color(sky.horizonColor) },
      uSunGlowColor: { value: new THREE.Color(sky.sunGlowColor) },
      uSunCoreColor: { value: new THREE.Color(sky.sunCoreColor) },
      uSunDirection: { value: sunDirection },
      uSunDiscCos: { value: sky.sunDiscCos },
      uSunGlowPower: { value: sky.sunGlowPower },
      uTime: { value: 0 },
      uCloudSteps: { value: PARTICLE_QUALITY.medium.cloudSteps },
      uVaporStrength: { value: PARTICLE_QUALITY.medium.vaporStrength },
      uCloudLitColor: { value: new THREE.Color(CLOUD_CONFIG.litColor) },
      uCloudShadowColor: { value: new THREE.Color(CLOUD_CONFIG.shadowColor) },
      uVaporColor: { value: new THREE.Color(CLOUD_CONFIG.vaporColor) },
      uCloudWind: { value: CLOUD_CONFIG.windSpeed },
      uCloudCoverage: { value: CLOUD_CONFIG.coverage },
      uCloudDensity: { value: CLOUD_CONFIG.density },
      uSilverLining: { value: CLOUD_CONFIG.silverLiningStrength },
      uDirectOutput: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDirection;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDirection = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunGlowColor;
      uniform vec3 uSunCoreColor;
      uniform vec3 uSunDirection;
      uniform float uSunDiscCos;
      uniform float uSunGlowPower;

      uniform float uTime;
      uniform int uCloudSteps;
      uniform float uVaporStrength;
      uniform vec3 uCloudLitColor;
      uniform vec3 uCloudShadowColor;
      uniform vec3 uVaporColor;
      uniform float uCloudWind;
      uniform float uCloudCoverage;
      uniform float uCloudDensity;
      uniform float uSilverLining;
      uniform float uDirectOutput;

      varying vec3 vWorldDirection;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float cloudFbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        v += noise2(p) * a; p *= 2.05; a *= 0.5;
        v += noise2(p) * a; p *= 2.05; a *= 0.5;
        v += noise2(p) * a;
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDirection);
        vec3 sunDir = normalize(uSunDirection);
        float elevation = clamp(dir.y, 0.0, 1.0);

        // Golden-hour sky gradient
        vec3 color = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, elevation));
        color = mix(color, uZenithColor, smoothstep(0.2, 0.85, elevation));

        // Sun glow & disc
        float sunAmount = max(dot(dir, sunDir), 0.0);
        float sunGlow = pow(sunAmount, uSunGlowPower) * 0.55;
        float sunTightGlow = pow(sunAmount, 180.0) * 0.7;
        color += uSunGlowColor * (sunGlow + sunTightGlow);
        float sunDisc = smoothstep(uSunDiscCos - 0.0005, uSunDiscCos + 0.0002, sunAmount);
        color = mix(color, uSunCoreColor * 1.4, sunDisc);

        // Clouds strictly on the BackSide sky dome (never occlude any aircraft or enemy)
        if (dir.y > 0.05) {
          if (uCloudSteps == 0) {
            // Low tier: zero ray-march loop, single lightweight layered cloud streak
            vec2 uv = dir.xz / max(dir.y + 0.22, 0.22) * 1.15 + vec2(uTime * uCloudWind, 0.0);
            float streak = smoothstep(0.54, 0.82, noise2(uv)) * smoothstep(0.06, 0.22, dir.y) * smoothstep(0.85, 0.35, dir.y);
            vec3 cCol = mix(uCloudShadowColor, uCloudLitColor, 0.5 + 0.5 * sunAmount);
            color = mix(color, cCol, streak * 0.32);
          } else {
            // Medium (8) / High (16) / Ultra (24) ray-marched volumetric cloud slab
            float transmittance = 1.0;
            vec3 cloudAccum = vec3(0.0);
            float elevFade = smoothstep(0.06, 0.2, dir.y) * smoothstep(0.92, 0.42, dir.y);
            float stepSize = 1.0 / float(uCloudSteps);

            for (int i = 0; i < 24; i++) {
              if (i >= uCloudSteps) break;
              float layerT = (float(i) + 0.5) * stepSize;
              float h = mix(0.9, 1.45, layerT);
              vec2 uv = (dir.xz / max(dir.y + 0.22, 0.22)) * (h * 1.1) + vec2(uTime * uCloudWind, uTime * uCloudWind * 0.3);
              float n = cloudFbm(uv);
              float dens = smoothstep(uCloudCoverage, uCloudCoverage + 0.36, n) * elevFade;
              if (dens > 0.01) {
                float silver = pow(sunAmount, 6.0) * uSilverLining;
                vec3 sampleCol = mix(uCloudShadowColor, uCloudLitColor, clamp(layerT * 0.85 + 0.2 + silver * 0.4, 0.0, 1.0));
                sampleCol += uSunGlowColor * silver * (1.0 - layerT * 0.5) * 0.35;
                float alpha = dens * uCloudDensity * stepSize * 2.1;
                cloudAccum += transmittance * sampleCol * alpha;
                transmittance *= (1.0 - clamp(alpha, 0.0, 0.9));
                if (transmittance < 0.08) break;
              }
            }
            color = color * transmittance + cloudAccum;
          }
        }

        // Subtle coastal vapor band strictly on sky dome just above sea horizon
        if (uVaporStrength > 0.0 && dir.y > -0.02 && dir.y < 0.16) {
          float vaporMask = smoothstep(-0.01, 0.03, dir.y) * smoothstep(0.16, 0.02, dir.y);
          float vaporWave = 0.72 + 0.28 * noise2(vec2(dir.x * 5.0 + uTime * 0.04, dir.y * 12.0));
          color = mix(color, uVaporColor, vaporMask * vaporWave * uVaporStrength);
        }

        // Warm horizon band bounce just below y = 0
        float belowHorizon = smoothstep(0.0, -0.15, dir.y);
        color = mix(color, uHorizonColor * 0.72, belowHorizon);

        gl_FragColor = vec4(color, 1.0);
        if (uDirectOutput > 0.5) {
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'SunsetSkyDome';

  function applyQuality(qualityId) {
    const q = PARTICLE_QUALITY[qualityId] || PARTICLE_QUALITY.medium;
    material.uniforms.uCloudSteps.value = q.cloudSteps;
    material.uniforms.uVaporStrength.value = q.vaporStrength;
  }

  function applyTheme(theme) {
    if (!theme) return;
    if (theme.sky) {
      material.uniforms.uZenithColor.value.setHex(theme.sky.zenithColor);
      material.uniforms.uMidColor.value.setHex(theme.sky.midColor);
      material.uniforms.uHorizonColor.value.setHex(theme.sky.horizonColor);
      material.uniforms.uSunGlowColor.value.setHex(theme.sky.sunGlowColor);
      material.uniforms.uSunCoreColor.value.setHex(theme.sky.sunCoreColor);
    }
    if (theme.sun && theme.sun.position) {
      material.uniforms.uSunDirection.value.set(...theme.sun.position).normalize();
    }
    if (theme.cloud) {
      material.uniforms.uCloudLitColor.value.setHex(theme.cloud.litColor);
      material.uniforms.uCloudShadowColor.value.setHex(theme.cloud.shadowColor);
      material.uniforms.uVaporColor.value.setHex(theme.cloud.vaporColor);
    }
  }

  function setDirectOutput(direct) {
    material.uniforms.uDirectOutput.value = direct ? 1.0 : 0.0;
  }

  function update(elapsed) {
    material.uniforms.uTime.value = elapsed;
  }

  return { mesh, applyQuality, applyTheme, setDirectOutput, update };
}
