import * as THREE from 'three';

/**
 * Shared zero-GC uniforms updated once per frame by OrchardWorld.
 * Any blocking school object (gapura sign, fence, pillars, trees, guard post, roofs)
 * smoothly opens a translucent dithered see-through window along the sightline
 * between the camera and the moving character!
 */
export const occlusionUniforms = {
  uOccCamPos: { value: new THREE.Vector3(2, 5, 12) },
  uOccPlayerPos: { value: new THREE.Vector3(2, 1.0, 4.2) },
  uOccEnabled: { value: 1.0 },
};

const FLOOR_NAME_PATTERNS = [
  'dioramabaseslab',
  'schoolyardpaving',
  'frontsidewalk',
  'frontasphaltroad',
  'roadmarkings',
  'curbmarkings',
  'minischoolcourt',
  'gardenturf',
  'gardencurbs',
  'selasarfloor',
];

export function isGroundOrFloorMesh(meshName: string): boolean {
  const lower = (meshName || '').toLowerCase();
  return FLOOR_NAME_PATTERNS.some((pat) => lower.includes(pat));
}

const VERTEX_DECL = /* glsl */ `
#include <common>
varying vec3 vOccWorldPos;
`;

const VERTEX_ASSIGN = /* glsl */ `
#include <project_vertex>
vec4 occWp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  occWp = instanceMatrix * occWp;
#endif
vOccWorldPos = (modelMatrix * occWp).xyz;
`;

const FRAGMENT_DECL = /* glsl */ `
#include <common>
uniform vec3 uOccCamPos;
uniform vec3 uOccPlayerPos;
uniform float uOccEnabled;
varying vec3 vOccWorldPos;

float occBayer4x4(vec2 p) {
  int x = int(mod(floor(p.x), 4.0));
  int y = int(mod(floor(p.y), 4.0));
  int idx = y * 4 + x;
  if (idx == 0) return 0.0 / 16.0;
  if (idx == 1) return 8.0 / 16.0;
  if (idx == 2) return 2.0 / 16.0;
  if (idx == 3) return 10.0 / 16.0;
  if (idx == 4) return 12.0 / 16.0;
  if (idx == 5) return 4.0 / 16.0;
  if (idx == 6) return 14.0 / 16.0;
  if (idx == 7) return 6.0 / 16.0;
  if (idx == 8) return 3.0 / 16.0;
  if (idx == 9) return 11.0 / 16.0;
  if (idx == 10) return 1.0 / 16.0;
  if (idx == 11) return 9.0 / 16.0;
  if (idx == 12) return 15.0 / 16.0;
  if (idx == 13) return 7.0 / 16.0;
  if (idx == 14) return 13.0 / 16.0;
  return 5.0 / 16.0;
}
`;

const FRAGMENT_CUTOUT = /* glsl */ `
if (uOccEnabled > 0.5 && vOccWorldPos.y > uOccPlayerPos.y - 0.82) {
  vec3 seg = uOccPlayerPos - uOccCamPos;
  float segLenSq = max(dot(seg, seg), 0.0001);
  float t = dot(vOccWorldPos - uOccCamPos, seg) / segLenSq;
  // Only cut objects strictly between camera and character (never behind character)
  if (t > 0.04 && t < 0.965) {
    vec3 closest = uOccCamPos + seg * t;
    vec3 diff = vOccWorldPos - closest;
    // Slightly taller oval window to reveal full head-to-toe silhouette cleanly
    diff.y *= 0.78;
    float radialDist = length(diff);
    float innerR = mix(0.85, 1.35, t);
    float outerR = mix(1.55, 2.35, t);
    if (radialDist < outerR) {
      float strength = 1.0 - smoothstep(innerR, outerR, radialDist);
      // Leave ~16% subtle ghosted silhouette so blocking objects read as translucent
      float bayer = occBayer4x4(gl_FragCoord.xy);
      if (strength * 0.84 > bayer) {
        discard;
      }
    }
  }
}
#include <dithering_fragment>
`;

/**
 * Patches a Three.js material in-place via onBeforeCompile so any part of
 * the mesh blocking the camera->character sightline smoothly becomes translucent
 * (Nintendo/AAA dithered see-through cutout with zero alpha-sorting glitches).
 */
export function applyOcclusionSeeThrough(mat: THREE.Material): void {
  if ((mat.userData as { __occPatched?: boolean }).__occPatched) return;
  (mat.userData as { __occPatched?: boolean }).__occPatched = true;

  const prevOnBeforeCompile = mat.onBeforeCompile;
  const prevCacheKey = mat.customProgramCacheKey
    ? mat.customProgramCacheKey.bind(mat)
    : () => '';

  mat.customProgramCacheKey = () => `${prevCacheKey()}|occ_seethrough_v2`;

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) {
      prevOnBeforeCompile(shader, renderer);
    }

    shader.uniforms.uOccCamPos = occlusionUniforms.uOccCamPos;
    shader.uniforms.uOccPlayerPos = occlusionUniforms.uOccPlayerPos;
    shader.uniforms.uOccEnabled = occlusionUniforms.uOccEnabled;

    if (
      shader.vertexShader.includes('#include <common>') &&
      shader.vertexShader.includes('#include <project_vertex>') &&
      shader.fragmentShader.includes('#include <common>') &&
      shader.fragmentShader.includes('#include <dithering_fragment>')
    ) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', VERTEX_DECL)
        .replace('#include <project_vertex>', VERTEX_ASSIGN);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', FRAGMENT_DECL)
        .replace('#include <dithering_fragment>', FRAGMENT_CUTOUT);
    }
  };

  mat.needsUpdate = true;
}
