import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { SCENE_CONFIG } from '../data/scene.js';
import { GERSTNER_WAVES, WATER_COLORS, WATER_QUALITY } from '../data/water.js';

const MAX_WAVES = GERSTNER_WAVES.length;

function normalizeWave(w) {
  const len = Math.hypot(w.dirX, w.dirZ) || 1;
  return {
    dx: w.dirX / len,
    dz: w.dirZ / len,
    amp: w.amp,
    k: (Math.PI * 2) / w.wavelength,
    q: w.steepness,
    speed: w.speed,
  };
}

const NORMALIZED_WAVES = GERSTNER_WAVES.map(normalizeWave);

export function evaluateGerstnerAtRest(x0, z0, elapsed, waveCount = MAX_WAVES) {
  let dx = 0;
  let dy = 0;
  let dz = 0;
  let nx = 0;
  let ny = 1;
  let nz = 0;

  const count = Math.min(waveCount, NORMALIZED_WAVES.length);
  for (let i = 0; i < count; i++) {
    const w = NORMALIZED_WAVES[i];
    const phase = w.k * (w.dx * x0 + w.dz * z0) + elapsed * w.speed;
    const c = Math.cos(phase);
    const s = Math.sin(phase);
    const wa = w.k * w.amp;

    // Sideways (x, z) + vertical (y) Gerstner displacement
    dx += w.q * w.amp * w.dx * c;
    dz += w.q * w.amp * w.dz * c;
    dy += w.amp * s;

    nx -= w.dx * wa * c;
    nz -= w.dz * wa * c;
    ny -= w.q * wa * s;
  }

  const nLen = Math.hypot(nx, ny, nz) || 1;
  return { dx, dy, dz, nx: nx / nLen, ny: ny / nLen, nz: nz / nLen };
}

// Fixed-point inversion so world (x, z) maps accurately onto the sideways-displaced Gerstner surface
export function sampleGerstnerWorld(x, z, elapsed, waveCount = MAX_WAVES) {
  let x0 = x;
  let z0 = z;
  let res = null;
  for (let iter = 0; iter < 4; iter++) {
    res = evaluateGerstnerAtRest(x0, z0, elapsed, waveCount);
    x0 = x - res.dx;
    z0 = z - res.dz;
  }
  return {
    y: SCENE_CONFIG.ocean.surfaceY + res.dy,
    normal: new THREE.Vector3(res.nx, res.ny, res.nz),
    residualX: x0 + res.dx - x,
    residualZ: z0 + res.dz - z,
  };
}

function buildWaveUniforms() {
  const dirs = [];
  const params = []; // (amp, k, steepness, speed)
  for (let i = 0; i < MAX_WAVES; i++) {
    const w = NORMALIZED_WAVES[i];
    dirs.push(new THREE.Vector2(w.dx, w.dz));
    params.push(new THREE.Vector4(w.amp, w.k, w.q, w.speed));
  }
  return { dirs, params };
}

const GERSTNER_VERT_FUNC = /* glsl */ `
  const int MAX_WAVES = ${MAX_WAVES};
  uniform float uTime;
  uniform int uWaveCount;
  uniform vec2 uWaveDirs[MAX_WAVES];
  uniform vec4 uWaveParams[MAX_WAVES];

  void calcGerstner(vec2 restXZ, out vec3 disp, out vec3 normal) {
    disp = vec3(0.0);
    vec3 n = vec3(0.0, 1.0, 0.0);
    for (int i = 0; i < MAX_WAVES; i++) {
      if (i >= uWaveCount) break;
      vec2 d = uWaveDirs[i];
      float amp = uWaveParams[i].x;
      float k = uWaveParams[i].y;
      float q = uWaveParams[i].z;
      float spd = uWaveParams[i].w;
      float phase = k * dot(d, restXZ) + uTime * spd;
      float c = cos(phase);
      float s = sin(phase);
      float wa = k * amp;

      disp.x += q * amp * d.x * c;
      disp.z += q * amp * d.y * c;
      disp.y += amp * s;

      n.x -= d.x * wa * c;
      n.z -= d.y * wa * c;
      n.y -= q * wa * s;
    }
    normal = normalize(n);
  }
`;

function createOceanShader(hasReflector) {
  const { dirs, params } = buildWaveUniforms();
  const sunDir = new THREE.Vector3(...SCENE_CONFIG.lights.sun.position).normalize();
  const rCfg = SCENE_CONFIG.renderer;

  const uniforms = {
    uTime: { value: 0 },
    uWaveCount: { value: 6 },
    uWaveDirs: { value: dirs },
    uWaveParams: { value: params },
    uShallowColor: { value: new THREE.Color(WATER_COLORS.shallow) },
    uDeepColor: { value: new THREE.Color(WATER_COLORS.deep) },
    uFoamColor: { value: new THREE.Color(WATER_COLORS.foam) },
    uSunColor: { value: new THREE.Color(WATER_COLORS.sunSpecular) },
    uSunDir: { value: sunDir },
    uFogColor: { value: new THREE.Color(rCfg.fogColor) },
    uFogNear: { value: rCfg.fogNear },
    uFogFar: { value: rCfg.fogFar },
    uReflectionStrength: { value: hasReflector ? 0.44 : 0.0 },
    uDistortionStrength: { value: hasReflector ? 0.022 : 0.0 },
    uCenterZ: { value: SCENE_CONFIG.ocean.centerZ },
    uDepth: { value: SCENE_CONFIG.ocean.depth },
  };

  if (hasReflector) {
    uniforms.tDiffuse = { value: null };
    uniforms.color = { value: new THREE.Color(WATER_COLORS.reflectorTint) };
    uniforms.textureMatrix = { value: new THREE.Matrix4() };
  }

  return {
    name: hasReflector ? 'GerstnerReflectiveOcean' : 'GerstnerBasicOcean',
    uniforms,
    vertexShader: /* glsl */ `
      ${GERSTNER_VERT_FUNC}
      ${hasReflector ? 'uniform mat4 textureMatrix; varying vec4 vReflUv;' : ''}
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vCrest;

      void main() {
        vec4 baseWorld = modelMatrix * vec4(position, 1.0);
        vec3 disp;
        vec3 n;
        calcGerstner(baseWorld.xz, disp, n);

        vec4 displacedWorld = baseWorld + vec4(disp, 0.0);
        vWorldPos = displacedWorld.xyz;
        vWorldNormal = n;
        vCrest = smoothstep(0.16, 0.34, disp.y);

        ${hasReflector ? 'vReflUv = textureMatrix * vec4(position, 1.0);' : ''}
        gl_Position = projectionMatrix * viewMatrix * displacedWorld;
      }
    `,
    fragmentShader: /* glsl */ `
      ${hasReflector ? 'uniform sampler2D tDiffuse; uniform vec3 color;' : ''}
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFoamColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uReflectionStrength;
      uniform float uDistortionStrength;
      uniform float uCenterZ;
      uniform float uDepth;

      ${hasReflector ? 'varying vec4 vReflUv;' : ''}
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vCrest;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Shallow near shore -> deep navy offshore
        float nearShoreZ = uCenterZ + uDepth * 0.5;
        float distFromShore = clamp((nearShoreZ - vWorldPos.z) / (uDepth * 0.42), 0.0, 1.0);
        vec3 baseCol = mix(uShallowColor, uDeepColor, distFromShore);

        // Diffuse lighting from low golden sun
        float diff = max(dot(N, L), 0.0);
        vec3 col = baseCol * (0.58 + diff * 0.52);

        // Crisp Schlick Fresnel
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = 0.04 + 0.96 * pow(1.0 - ndv, 3.6);

        ${hasReflector ? /* glsl */ `
          vec4 projUv = vReflUv;
          projUv.xy += N.xz * uDistortionStrength * projUv.w;
          vec3 reflCol = texture2DProj(tDiffuse, projUv).rgb * color;
          float reflMix = clamp(fresnel * uReflectionStrength, 0.0, 0.72);
          col = mix(col, reflCol, reflMix);
        ` : /* glsl */ `
          // Low tier: cheap sky-gradient Fresnel tint without extra render pass
          col = mix(col, mix(uFogColor, uSunColor, 0.35), fresnel * 0.32);
        `}

        // Golden sunset specular sun path
        vec3 H = normalize(L + V);
        float specTight = pow(max(dot(N, H), 0.0), 190.0) * 1.4;
        float specBroad = pow(max(dot(N, H), 0.0), 28.0) * 0.25;
        col += uSunColor * (specTight + specBroad);

        // Subtle crest foam highlight
        col = mix(col, uFoamColor, vCrest * 0.24);

        // Match scene horizon fog
        float fogDist = length(vWorldPos - cameraPosition);
        float fogFactor = smoothstep(uFogNear, uFogFar, fogDist);
        col = mix(col, uFogColor, fogFactor);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  };
}

export function createOcean() {
  const cfg = SCENE_CONFIG.ocean;
  const group = new THREE.Group();
  group.name = 'OceanGroup';

  // Persistent invisible flat plane at y = 0 for rock-solid raycasting across all tiers
  const raycastGeo = new THREE.PlaneGeometry(cfg.width, cfg.depth, 1, 1);
  raycastGeo.rotateX(-Math.PI / 2);
  const raycastMesh = new THREE.Mesh(
    raycastGeo,
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  raycastMesh.name = 'OceanSurface';
  raycastMesh.position.set(0, cfg.surfaceY, cfg.centerZ);
  group.add(raycastMesh);

  let activeWaveCount = WATER_QUALITY.medium.waveCount;
  let lastElapsed = 0;
  let currentQualityId = 'medium';
  let visualLowMesh = null;
  let reflector = null;
  let currentVisualGeo = null;

  function disposeVisuals() {
    if (visualLowMesh) {
      group.remove(visualLowMesh);
      visualLowMesh.material.dispose();
      visualLowMesh = null;
    }
    if (reflector) {
      group.remove(reflector);
      if (reflector.getRenderTarget) reflector.getRenderTarget().dispose();
      if (reflector.material) reflector.material.dispose();
      reflector = null;
    }
    if (currentVisualGeo) {
      currentVisualGeo.dispose();
      currentVisualGeo = null;
    }
  }

  function applyQuality(qualityId) {
    currentQualityId = WATER_QUALITY[qualityId] ? qualityId : 'medium';
    const q = WATER_QUALITY[currentQualityId];
    activeWaveCount = q.waveCount;
    disposeVisuals();

    // Rotate the MESH (not geometry) by -PI/2 so Reflector's internal +Z normal points straight UP (+Y)
    currentVisualGeo = new THREE.PlaneGeometry(cfg.width, cfg.depth, q.segmentsX, q.segmentsZ);

    if (q.planarReflection) {
      const tw = Math.max(128, Math.round(window.innerWidth * q.reflectionScale));
      const th = Math.max(128, Math.round(window.innerHeight * q.reflectionScale));
      const shader = createOceanShader(true);
      reflector = new Reflector(currentVisualGeo, {
        clipBias: 0.003,
        textureWidth: tw,
        textureHeight: th,
        color: WATER_COLORS.reflectorTint,
        multisample: 0,
        shader,
      });
      reflector.name = 'OceanReflector';
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.set(0, cfg.surfaceY, cfg.centerZ);
      reflector.material.uniforms.uWaveCount.value = q.waveCount;
      reflector.material.uniforms.uReflectionStrength.value = q.reflectionStrength;
      reflector.material.uniforms.uDistortionStrength.value = q.distortionStrength;
      reflector.material.uniforms.uTime.value = lastElapsed;
      group.add(reflector);
    } else {
      const shader = createOceanShader(false);
      const mat = new THREE.ShaderMaterial({
        uniforms: shader.uniforms,
        vertexShader: shader.vertexShader,
        fragmentShader: shader.fragmentShader,
      });
      mat.uniforms.uWaveCount.value = q.waveCount;
      mat.uniforms.uTime.value = lastElapsed;
      visualLowMesh = new THREE.Mesh(currentVisualGeo, mat);
      visualLowMesh.name = 'OceanLowGerstner';
      visualLowMesh.rotation.x = -Math.PI / 2;
      visualLowMesh.position.set(0, cfg.surfaceY, cfg.centerZ);
      group.add(visualLowMesh);
    }
  }

  function onResize() {
    const q = WATER_QUALITY[currentQualityId];
    if (!q || !q.planarReflection || !reflector) return;
    const tw = Math.max(128, Math.round(window.innerWidth * q.reflectionScale));
    const th = Math.max(128, Math.round(window.innerHeight * q.reflectionScale));
    reflector.getRenderTarget().setSize(tw, th);
  }

  function getWaterHeight(x, z, elapsed = lastElapsed) {
    return sampleGerstnerWorld(x, z, elapsed, activeWaveCount).y;
  }

  function getWaterNormal(x, z, elapsed = lastElapsed) {
    return sampleGerstnerWorld(x, z, elapsed, activeWaveCount).normal;
  }

  function update(elapsed) {
    lastElapsed = elapsed;
    if (reflector && reflector.material.uniforms.uTime) {
      reflector.material.uniforms.uTime.value = elapsed;
    }
    if (visualLowMesh && visualLowMesh.material.uniforms.uTime) {
      visualLowMesh.material.uniforms.uTime.value = elapsed;
    }
  }

  applyQuality('medium');

  return {
    group,
    mesh: raycastMesh,
    getWaterHeight,
    getWaterNormal,
    applyQuality,
    onResize,
    update,
    dispose: disposeVisuals,
  };
}
