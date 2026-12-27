import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { WORLD_ASSET_MANIFEST } from '../../assets/assetManifest';
import {
  applyOcclusionSeeThrough,
  isGroundOrFloorMesh,
  occlusionUniforms,
} from '../../assets/occlusionSeeThrough';
import { OrchardTextureSet } from '../../assets/proceduralTextures';
import {
  createInkOutlineMaterial,
  createToonMaterial,
} from '../../assets/toonMaterials';
import { SCHOOL_GROUND_Y, gameRefs } from '../engine/gameRefs';
import { useGameStore } from '../store/useGameStore';

interface OrchardWorldProps {
  textures: OrchardTextureSet;
}

interface DustParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  size: number;
  color: THREE.Color;
}

const MAX_DUST = 56;

const CLOUD_POSITIONS: Array<[number, number, number, number]> = [
  [-22, 16, -24, 1.4],
  [-4, 18.5, -28, 1.65],
  [16, 17, -25, 1.45],
  [30, 15.5, -14, 1.25],
  [-28, 15, -4, 1.2],
];

function resolveAssetUrl(assetPath: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = assetPath.replace(/^\/+/, '');
  return `${normalizedBase}${cleanPath}`;
}

function looksLikeBinaryGlb(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const view = new DataView(buffer);
  // Magic ASCII "glTF" in little-endian = 0x46546C67
  return view.getUint32(0, true) === 0x46546c67;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat) continue;
        const std = mat as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.roughnessMap?.dispose();
        std.metalnessMap?.dispose();
        std.emissiveMap?.dispose();
        std.aoMap?.dispose();
        mat.dispose();
      }
    }
  });
}

/**
 * Loads the custom Indonesian School GLB world (`public/assets/world/sekolah.glb`),
 * injects dynamic camera-to-character see-through occlusion on blocking objects,
 * scales visual detail with Low/Medium/High graphics presets, and manages dust puffs.
 */
export const OrchardWorld: React.FC<OrchardWorldProps> = ({ textures }) => {
  const setWorldReady = useGameStore((s) => s.setWorldReady);
  const graphicsQuality = useGameStore((s) => s.graphicsQuality);
  const [schoolScene, setSchoolScene] = useState<THREE.Group | null>(null);

  const cloudGroupRef = useRef<THREE.Group>(null);
  const dustInstRef = useRef<THREE.InstancedMesh>(null);
  const dummyObj = useMemo(() => new THREE.Object3D(), []);
  const tempColor = useMemo(() => new THREE.Color(), []);

  const dustPoolRef = useRef<DustParticle[]>(
    Array.from({ length: MAX_DUST }, () => ({
      active: false,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      maxAge: 0.4,
      size: 0.14,
      color: new THREE.Color('#ffffff'),
    })),
  );

  // Load public/assets/world/sekolah.glb directly with binary GLB header verification
  useEffect(() => {
    let cancelled = false;
    let loadedRoot: THREE.Group | null = null;
    setWorldReady(false, null);

    const url = resolveAssetUrl(WORLD_ASSET_MANIFEST.schoolWorld);

    fetch(url, { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} memuat ${url}`);
        }
        const buffer = await res.arrayBuffer();
        if (!looksLikeBinaryGlb(buffer)) {
          throw new Error(`File world ${url} bukan format .glb valid.`);
        }
        const loader = new GLTFLoader();
        return new Promise<THREE.Group>((resolve, reject) => {
          loader.parse(
            buffer,
            '',
            (gltf) => resolve(gltf.scene),
            (err) => reject(err),
          );
        });
      })
      .then((sceneGroup) => {
        if (cancelled) {
          disposeObjectTree(sceneGroup);
          return;
        }

        // Pass 1: Collect lights and isolate floor/ground materials so they never share a shader with blocking meshes
        const lightsToRemove: THREE.Object3D[] = [];
        const clonedFloorMats = new Map<THREE.Material, THREE.Material>();
        const blockingMeshes: THREE.Mesh[] = [];

        sceneGroup.traverse((obj) => {
          if ((obj as THREE.Light).isLight) {
            lightsToRemove.push(obj);
            return;
          }
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;

            if (isGroundOrFloorMesh(mesh.name)) {
              if (Array.isArray(mesh.material)) {
                mesh.material = mesh.material.map((m) => {
                  if (!clonedFloorMats.has(m)) clonedFloorMats.set(m, m.clone());
                  return clonedFloorMats.get(m)!;
                });
              } else if (mesh.material) {
                if (!clonedFloorMats.has(mesh.material)) {
                  clonedFloorMats.set(mesh.material, mesh.material.clone());
                }
                mesh.material = clonedFloorMats.get(mesh.material)!;
              }
            } else {
              blockingMeshes.push(mesh);
            }
          }
        });

        // Pass 2: Patch all blocking school objects (gapura, fence, pillars, trees, walls, roofs)
        for (const mesh of blockingMeshes) {
          const mats = Array.isArray(mesh.material)
            ? mesh.material
            : [mesh.material];
          for (const mat of mats) {
            if (mat) applyOcclusionSeeThrough(mat);
          }
        }
        lightsToRemove.forEach((l) => l.parent?.remove(l));

        loadedRoot = sceneGroup;
        setSchoolScene(sceneGroup);
        setWorldReady(true, null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal memuat world sekolah.glb.';
        setWorldReady(false, msg);
      });

    return () => {
      cancelled = true;
      if (loadedRoot) {
        disposeObjectTree(loadedRoot);
      }
    };
  }, [setWorldReady]);

  // Toggle shadow casting on school meshes cleanly when graphicsQuality switches
  useEffect(() => {
    if (!schoolScene) return;
    const enableShadows = graphicsQuality !== 'low';
    schoolScene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = enableShadows;
        mesh.receiveShadow = enableShadows;
      }
    });
  }, [schoolScene, graphicsQuality]);

  // Cheerful cartoon sky dome + outer meadow backdrop + puffy clouds + dust puffs
  const skyAndDust = useMemo(() => {
    const skyGeo = new THREE.SphereGeometry(92, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color('#2db7ff') },
        uMid: { value: new THREE.Color('#8be2ff') },
        uHorizon: { value: new THREE.Color('#fff5d6') },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
          col = mix(col, uTop, smoothstep(0.28, 0.85, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const outerLawnGeo = new THREE.PlaneGeometry(180, 180);
    const outerLawnMat = createToonMaterial({
      color: '#ffffff',
      map: textures.grassMap,
    });

    const cloudGeo = new THREE.SphereGeometry(1.1, 10, 8);
    const cloudMat = createToonMaterial({ color: '#ffffff' });
    const cloudInkMat = createInkOutlineMaterial(0.055, '#181822');

    const dustGeo = new THREE.IcosahedronGeometry(0.18, 0);
    const dustMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

    return {
      skyGeo,
      skyMat,
      outerLawnGeo,
      outerLawnMat,
      cloudGeo,
      cloudMat,
      cloudInkMat,
      dustGeo,
      dustMat,
    };
  }, [textures.grassMap]);

  useEffect(() => {
    return () => {
      Object.values(skyAndDust).forEach((r) => r.dispose());
    };
  }, [skyAndDust]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    // Update live see-through occlusion sightline uniforms (zero GC!)
    occlusionUniforms.uOccCamPos.value.copy(state.camera.position);
    occlusionUniforms.uOccPlayerPos.value.set(
      gameRefs.playerPosition.x,
      gameRefs.playerPosition.y + 0.96,
      gameRefs.playerPosition.z,
    );
    occlusionUniforms.uOccEnabled.value = 1.0;

    // Gentle cloud drift
    if (cloudGroupRef.current) {
      cloudGroupRef.current.position.x =
        Math.sin(state.clock.elapsedTime * 0.08) * 3.2;
    }

    // Drain dust burst requests
    const isLow = useGameStore.getState().graphicsQuality === 'low';
    while (gameRefs.dustQueue.length > 0) {
      const req = gameRefs.dustQueue.shift();
      if (!req) break;
      const targetCount = isLow ? Math.max(1, Math.ceil(req.count * 0.45)) : req.count;
      let spawned = 0;
      tempColor.set(req.color ?? '#ffffff');
      for (let i = 0; i < MAX_DUST && spawned < targetCount; i++) {
        const p = dustPoolRef.current[i];
        if (p.active) continue;
        const angle = Math.random() * Math.PI * 2;
        const spd = 0.8 + Math.random() * 1.9;
        p.active = true;
        p.x = req.x + (Math.random() - 0.5) * 0.28;
        p.y = req.y + Math.random() * 0.12;
        p.z = req.z + (Math.random() - 0.5) * 0.28;
        p.vx = Math.cos(angle) * spd;
        p.vy = 1.2 + Math.random() * 1.7;
        p.vz = Math.sin(angle) * spd;
        p.age = 0;
        p.maxAge = 0.34 + Math.random() * 0.24;
        p.size = (0.7 + Math.random() * 0.55) * req.scale;
        p.color.copy(tempColor);
        spawned++;
      }
    }

    if (dustInstRef.current) {
      let anyUpdated = false;
      for (let i = 0; i < MAX_DUST; i++) {
        const p = dustPoolRef.current[i];
        if (!p.active) continue;
        anyUpdated = true;
        p.age += dt;
        if (p.age >= p.maxAge) {
          p.active = false;
          dummyObj.position.set(0, -100, 0);
          dummyObj.scale.set(0, 0, 0);
          dummyObj.updateMatrix();
          dustInstRef.current.setMatrixAt(i, dummyObj.matrix);
          continue;
        }
        p.vy -= 4.2 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const life = 1 - p.age / p.maxAge;
        const sc = p.size * life;
        dummyObj.position.set(p.x, p.y, p.z);
        dummyObj.rotation.set(p.age * 4, p.age * 3, 0);
        dummyObj.scale.set(sc, sc, sc);
        dummyObj.updateMatrix();
        dustInstRef.current.setMatrixAt(i, dummyObj.matrix);
        dustInstRef.current.setColorAt(i, p.color);
      }
      if (anyUpdated) {
        dustInstRef.current.instanceMatrix.needsUpdate = true;
        if (dustInstRef.current.instanceColor) {
          dustInstRef.current.instanceColor.needsUpdate = true;
        }
      }
    }
  });

  return (
    <group name="SekolahWorld">
      {/* Bright stylized sky dome */}
      <mesh geometry={skyAndDust.skyGeo} material={skyAndDust.skyMat} />

      {/* Outer surrounding meadow plane below diorama slab */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.72, 0]}
        geometry={skyAndDust.outerLawnGeo}
        material={skyAndDust.outerLawnMat}
        receiveShadow={graphicsQuality !== 'low'}
      />

      {/* Custom GLB Indonesian School Environment */}
      {schoolScene && <primitive object={schoolScene} />}

      {/* Solid Rapier ground plane matching school courtyard paving */}
      <RigidBody type="fixed" colliders={false} name="SchoolyardGround">
        <CuboidCollider
          args={[20, 0.5, 20]}
          position={[0, SCHOOL_GROUND_Y - 0.5, 2]}
        />
      </RigidBody>

      {/* Puffy outlined cartoon clouds overhead (hidden on Low graphics for max FPS) */}
      {graphicsQuality !== 'low' && (
        <group ref={cloudGroupRef}>
          {CLOUD_POSITIONS.map(([x, y, z, s], idx) => (
            <group key={idx} position={[x, y, z]} scale={[s, s * 0.72, s]}>
              {[
                [0, 0.15, 0, 1.15],
                [-1.0, -0.05, 0.1, 0.85],
                [1.0, -0.05, -0.1, 0.9],
              ].map(([cx, cy, cz, cs], j) => (
                <group key={j} position={[cx, cy, cz]} scale={cs}>
                  <mesh
                    geometry={skyAndDust.cloudGeo}
                    material={skyAndDust.cloudMat}
                  />
                  {graphicsQuality === 'high' && (
                    <mesh
                      geometry={skyAndDust.cloudGeo}
                      material={skyAndDust.cloudInkMat}
                    />
                  )}
                </group>
              ))}
            </group>
          ))}
        </group>
      )}

      {/* Pooled cel-shaded dust puffs */}
      <instancedMesh
        ref={dustInstRef}
        args={[skyAndDust.dustGeo, skyAndDust.dustMat, MAX_DUST]}
        frustumCulled={false}
      />
    </group>
  );
};
