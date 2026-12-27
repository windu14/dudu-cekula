import * as THREE from 'three';

let sharedGradientMap: THREE.DataTexture | null = null;

/**
 * Shared 4-band stepped cel-shading gradient map for THREE.MeshToonMaterial.
 * Uses NearestFilter with mipmaps disabled for razor-sharp cartoon shading steps.
 */
export function getToonGradientMap(): THREE.DataTexture {
  if (sharedGradientMap) return sharedGradientMap;

  // 4 crisp anime/cartoon light bands: cool shadow -> mid-dark -> bright base -> sunlit highlight
  const tones = new Uint8Array([
    108, 108, 122, 255,
    176, 176, 184, 255,
    230, 230, 234, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(tones, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return tex;
}

/**
 * Creates a uniform-thickness inverted-hull cartoon ink outline material
 * by extruding back-face vertices along their normals in object space.
 */
export function createInkOutlineMaterial(
  thickness = 0.032,
  color = '#181822',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(color) },
    },
    vertexShader: /* glsl */ `
      uniform float uThickness;
      void main() {
        vec3 extruded = position + normalize(normal) * uThickness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
  });
}

export function createToonMaterial(
  params: THREE.MeshToonMaterialParameters,
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    gradientMap: getToonGradientMap(),
    ...params,
  });
}
