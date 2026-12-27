import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import {
  AnimationStateName,
  CHARACTER_ASSET_MANIFEST,
} from './assetManifest';
import { getToonGradientMap } from './toonMaterials';

export interface LoadedMixamoCharacter {
  rootGroup: THREE.Group;
  clips: Partial<Record<AnimationStateName, THREE.AnimationClip>>;
  boneCount: number;
  detectedPrefix: string;
  dispose: () => void;
}

const TARGET_CHARACTER_HEIGHT = 1.75;

function resolveAssetUrl(assetPath: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = assetPath.replace(/^\/+/, '');
  return `${normalizedBase}${cleanPath}`;
}

function looksLikeBinaryFbx(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 23) return false;
  const bytes = new Uint8Array(buffer.slice(0, 20));
  let header = '';
  for (let i = 0; i < bytes.length; i++) {
    header += String.fromCharCode(bytes[i]);
  }
  return header.startsWith('Kaydara FBX Binary');
}

function looksLikeHtml(buffer: ArrayBuffer): boolean {
  if (looksLikeBinaryFbx(buffer)) return false;
  const bytes = new Uint8Array(buffer.slice(0, 96));
  let str = '';
  for (let i = 0; i < bytes.length; i++) {
    const ch = bytes[i];
    if (ch >= 32 && ch <= 126) {
      str += String.fromCharCode(ch);
    }
  }
  const trimmed = str.trimStart().toLowerCase();
  return (
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<?xml') ||
    trimmed.startsWith('<head') ||
    trimmed.startsWith('<body')
  );
}

async function fetchValidFbxBuffer(
  assetPath: string,
  required: boolean,
): Promise<ArrayBuffer | null> {
  const url = resolveAssetUrl(assetPath);
  let response: Response;
  try {
    response = await fetch(url, { credentials: 'same-origin' });
  } catch (err) {
    if (required) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Network error fetching ${url}: ${msg}`);
    }
    return null;
  }

  if (!response.ok) {
    if (required) {
      throw new Error(`HTTP ${response.status} loading ${url}`);
    }
    return null;
  }

  const buffer = await response.arrayBuffer();
  if (buffer.byteLength < 64 || looksLikeHtml(buffer)) {
    if (required) {
      throw new Error(
        `Invalid FBX payload at ${url} (${buffer.byteLength} bytes — received HTML or empty file)`,
      );
    }
    return null;
  }
  return buffer;
}

function extractResourcePath(url: string): string {
  const idx = url.lastIndexOf('/');
  return idx >= 0 ? url.slice(0, idx + 1) : '';
}

function convertToToonMaterial(mat: THREE.Material): THREE.Material {
  const src = mat as THREE.MeshStandardMaterial & THREE.MeshPhongMaterial;
  const color = src.color ? src.color.clone() : new THREE.Color('#ffffff');

  // Slight comic saturation lift so skin & outfits look lively under toon daylight
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);
  color.setHSL(hsl.h, Math.min(1, hsl.s * 1.12), Math.min(0.95, hsl.l * 1.04));

  const toon = new THREE.MeshToonMaterial({
    name: mat.name,
    color,
    map: src.map ?? null,
    alphaMap: src.alphaMap ?? null,
    emissive: src.emissive ? src.emissive.clone() : new THREE.Color('#000000'),
    emissiveIntensity: src.emissiveIntensity ?? 0,
    emissiveMap: src.emissiveMap ?? null,
    gradientMap: getToonGradientMap(),
    transparent: Boolean(src.alphaMap) || mat.opacity < 0.98,
    opacity: mat.opacity,
    alphaTest: mat.alphaTest,
    side: mat.side,
    depthWrite: true,
  });

  mat.dispose();
  return toon;
}

function normalizeBaseModel(rawModel: THREE.Group): THREE.Group {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'MixamoCharacterRoot';
  rootGroup.add(rawModel);

  rawModel.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        mesh.frustumCulled = false;
      }
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => convertToToonMaterial(m));
      } else if (mesh.material) {
        mesh.material = convertToToonMaterial(mesh.material);
      }
    }
  });

  rawModel.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(rawModel);
  const size = new THREE.Vector3();
  initialBox.getSize(size);

  if (size.y > 0.0001) {
    const scaleFactor = TARGET_CHARACTER_HEIGHT / size.y;
    rawModel.scale.multiplyScalar(scaleFactor);
  } else {
    rawModel.scale.multiplyScalar(0.01);
  }

  rawModel.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(rawModel);
  const center = new THREE.Vector3();
  scaledBox.getCenter(center);

  rawModel.position.x -= center.x;
  rawModel.position.z -= center.z;
  rawModel.position.y -= scaledBox.min.y;
  rawModel.updateMatrixWorld(true);

  return rootGroup;
}

function stripMixamoPrefix(name: string): string {
  const afterPipe = name.includes('|') ? name.slice(name.lastIndexOf('|') + 1) : name;
  return afterPipe.replace(/^mixamorig[\d:_.-]*/i, '');
}

function collectSkeletonMap(root: THREE.Object3D): {
  exactBySuffix: Map<string, string>;
  detectedPrefix: string;
  boneCount: number;
} {
  const exactBySuffix = new Map<string, string>();
  let detectedPrefix = '';
  let boneCount = 0;

  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone || obj.type === 'Bone') {
      boneCount++;
      const suffix = stripMixamoPrefix(obj.name).toLowerCase();
      if (suffix && !exactBySuffix.has(suffix)) {
        exactBySuffix.set(suffix, obj.name);
      }
      if (!detectedPrefix) {
        const match = obj.name.match(/^(mixamorig[\d:_.-]*)/i);
        if (match) {
          detectedPrefix = match[1];
        }
      }
    }
  });

  return { exactBySuffix, detectedPrefix, boneCount };
}

function retargetAndStripClip(
  clip: THREE.AnimationClip,
  animKey: AnimationStateName,
  exactBySuffix: Map<string, string>,
): THREE.AnimationClip {
  let cloned = clip.clone();
  cloned.name = animKey;

  // Mixamo jump.fbx includes a long ground pre-crouch (0..0.42s) and a deep
  // landing roll (1.32..2.37s). Slice cleanly to the crisp takeoff->apex->land arc!
  if (animKey === 'jump' && cloned.duration > 1.6) {
    const fps = 30;
    const startFrame = Math.round(0.42 * fps);
    const endFrame = Math.min(
      Math.floor(cloned.duration * fps),
      Math.round(1.32 * fps),
    );
    if (endFrame > startFrame + 6) {
      cloned = THREE.AnimationUtils.subclip(
        cloned,
        'jump',
        startFrame,
        endFrame,
        fps,
      );
    }
  }

  const shouldStripRootMotion =
    animKey === 'idle' || animKey === 'run' || animKey === 'jump';

  for (const track of cloned.tracks) {
    const dotIdx = track.name.lastIndexOf('.');
    if (dotIdx <= 0) continue;

    const rawBonePath = track.name.slice(0, dotIdx);
    const property = track.name.slice(dotIdx + 1);
    const suffix = stripMixamoPrefix(rawBonePath).toLowerCase();

    const matchedBone = exactBySuffix.get(suffix);
    if (matchedBone) {
      track.name = `${matchedBone}.${property}`;
    }

    // Lock Hips horizontal X/Z root motion; for jump, also damp baked vertical Y
    // so physics controls true jump height cleanly without double-jumping or floor clipping
    if (shouldStripRootMotion && suffix === 'hips' && property === 'position') {
      const values = track.values;
      if (values.length >= 3) {
        const startX = values[0];
        const startY = values[1];
        const startZ = values[2];
        for (let i = 0; i < values.length; i += 3) {
          values[i] = startX;
          values[i + 2] = startZ;
          if (animKey === 'jump') {
            const dy = values[i + 1] - startY;
            values[i + 1] = startY + THREE.MathUtils.clamp(dy * 0.16, -3.5, 9.0);
          }
        }
      }
    }
  }

  return cloned;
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

export async function loadMixamoCharacterBundle(): Promise<LoadedMixamoCharacter> {
  const urls = CHARACTER_ASSET_MANIFEST;

  const baseBuffer = await fetchValidFbxBuffer(urls.baseModel, true);
  if (!baseBuffer) {
    throw new Error(`Missing Mixamo base model at ${urls.baseModel}`);
  }

  const loader = new FBXLoader();
  const baseRaw = loader.parse(
    baseBuffer,
    extractResourcePath(resolveAssetUrl(urls.baseModel)),
  );

  const rootGroup = normalizeBaseModel(baseRaw);
  const { exactBySuffix, detectedPrefix, boneCount } = collectSkeletonMap(rootGroup);

  const clips: Partial<Record<AnimationStateName, THREE.AnimationClip>> = {};

  if (baseRaw.animations && baseRaw.animations.length > 0) {
    clips.idle = retargetAndStripClip(baseRaw.animations[0], 'idle', exactBySuffix);
  }

  const animEntries: Array<[AnimationStateName, string]> = [
    ['idle', urls.animIdle],
    ['run', urls.animRun],
    ['jump', urls.animJump],
    ['victory', urls.animVictory],
  ];

  await Promise.all(
    animEntries.map(async ([stateName, url]) => {
      const animBuffer = await fetchValidFbxBuffer(url, false);
      if (!animBuffer) return;
      const animGroup = loader.parse(
        animBuffer,
        extractResourcePath(resolveAssetUrl(url)),
      );
      if (animGroup.animations && animGroup.animations.length > 0) {
        clips[stateName] = retargetAndStripClip(
          animGroup.animations[0],
          stateName,
          exactBySuffix,
        );
      }
      disposeObjectTree(animGroup);
    }),
  );

  return {
    rootGroup,
    clips,
    boneCount,
    detectedPrefix,
    dispose: () => {
      disposeObjectTree(rootGroup);
    },
  };
}
