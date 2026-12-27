import * as THREE from 'three';
import { SCENE_CONFIG } from '../data/scene.js';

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

      varying vec3 vWorldDirection;

      void main() {
        vec3 dir = normalize(vWorldDirection);
        float elevation = clamp(dir.y, 0.0, 1.0);

        // Blend horizon -> mid dusk -> zenith sky
        vec3 color = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, elevation));
        color = mix(color, uZenithColor, smoothstep(0.2, 0.85, elevation));

        // Soft warm glow around the low setting sun
        float sunAmount = max(dot(dir, normalize(uSunDirection)), 0.0);
        float sunGlow = pow(sunAmount, uSunGlowPower) * 0.55;
        float sunTightGlow = pow(sunAmount, 180.0) * 0.7;
        color += uSunGlowColor * (sunGlow + sunTightGlow);

        // Crisp sun disc
        float sunDisc = smoothstep(uSunDiscCos - 0.0005, uSunDiscCos + 0.0002, sunAmount);
        color = mix(color, uSunCoreColor * 1.4, sunDisc);

        // Warm horizon band bounce just below y = 0
        float belowHorizon = smoothstep(0.0, -0.15, dir.y);
        color = mix(color, uHorizonColor * 0.72, belowHorizon);

        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'SunsetSkyDome';
  return { mesh };
}
