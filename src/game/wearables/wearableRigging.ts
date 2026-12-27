import * as THREE from 'three';
import { getToonGradientMap } from '../../assets/toonMaterials';
import {
  TopGarmentStyle,
  WearableItemDef,
  WearableSlot,
  getWearableById,
} from './wearableCatalog';

interface VertexSample {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  si0: number;
  si1: number;
  si2: number;
  si3: number;
  sw0: number;
  sw1: number;
  sw2: number;
  sw3: number;
}

export interface MountedWearableInstance {
  itemId: string;
  slot: WearableSlot;
  objects: THREE.Object3D[];
  dispose: () => void;
}

interface RigAnatomicalMetrics {
  hipsY: number;
  spineY: number;
  spine2Y: number;
  neckY: number;
  shoulderY: number;
  armX: number;
  foreArmX: number;
  centerX: number;
  centerZ: number;
}

function stripMixamoBoneSuffix(name: string): string {
  const afterPipe = name.includes('|') ? name.slice(name.lastIndexOf('|') + 1) : name;
  return afterPipe.replace(/^mixamorig[\d:_.-]*/i, '').toLowerCase();
}

export function findBaseSkinnedMesh(
  root: THREE.Object3D,
): THREE.SkinnedMesh | null {
  let best: THREE.SkinnedMesh | null = null;
  let maxVerts = 0;
  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      const sm = obj as THREE.SkinnedMesh;
      const count = sm.geometry?.attributes?.position?.count ?? 0;
      if (count > maxVerts) {
        maxVerts = count;
        best = sm;
      }
    }
  });
  return best;
}

export function findBoneBySuffix(
  skeleton: THREE.Skeleton,
  suffix: string,
): THREE.Bone | null {
  const target = suffix.toLowerCase();
  for (const bone of skeleton.bones) {
    if (stripMixamoBoneSuffix(bone.name) === target) {
      return bone;
    }
  }
  return null;
}

/**
 * Extracts exact bind-pose bone positions in the base SkinnedMesh's local vertex space.
 * NOTE: In 'attached' bindMode, Three.js overwrites `baseMesh.bindMatrixInverse` with
 * `invert(matrixWorld)` after scaling the character down to 1.75m. Always invert the
 * original `baseMesh.bindMatrix` (or use `boneInverses` directly) so coordinates stay
 * strictly in the geometry's local vertex space!
 */
function extractBindPoseMetrics(
  baseMesh: THREE.SkinnedMesh,
): RigAnatomicalMetrics {
  const skeleton = baseMesh.skeleton;
  const invOrigBind = baseMesh.bindMatrix.clone().invert();
  const tempMat = new THREE.Matrix4();
  const tempPos = new THREE.Vector3();

  const getBindLocalPos = (
    boneSuffix: string,
    fallback: [number, number, number],
  ): THREE.Vector3 => {
    const idx = skeleton.bones.findIndex(
      (b) => stripMixamoBoneSuffix(b.name) === boneSuffix.toLowerCase(),
    );
    if (idx < 0 || !skeleton.boneInverses[idx]) {
      return new THREE.Vector3(...fallback);
    }
    tempMat.copy(skeleton.boneInverses[idx]).invert();
    tempMat.premultiply(invOrigBind);
    tempPos.setFromMatrixPosition(tempMat);
    return tempPos.clone();
  };

  const hips = getBindLocalPos('hips', [0, 52.7, 0]);
  const spine = getBindLocalPos('spine', [0, 58.4, -0.7]);
  const spine2 = getBindLocalPos('spine2', [0, 72.6, -1.7]);
  const neck = getBindLocalPos('neck', [0, 81.2, -2.4]);
  const leftShoulder = getBindLocalPos('leftshoulder', [4.1, 80.1, -2.4]);
  const leftArm = getBindLocalPos('leftarm', [12.3, 78.1, -2.4]);
  const rightArm = getBindLocalPos('rightarm', [-12.3, 78.1, -2.4]);
  const leftForeArm = getBindLocalPos('leftforearm', [25.0, 76.8, -2.8]);
  const rightForeArm = getBindLocalPos('rightforearm', [-25.0, 76.8, -2.8]);

  const armX = (Math.abs(leftArm.x) + Math.abs(rightArm.x)) * 0.5;
  const foreArmX = (Math.abs(leftForeArm.x) + Math.abs(rightForeArm.x)) * 0.5;

  return {
    hipsY: hips.y,
    spineY: spine.y,
    spine2Y: spine2.y,
    neckY: neck.y,
    shoulderY: leftShoulder.y,
    armX,
    foreArmX,
    centerX: hips.x,
    centerZ: (hips.z + spine2.z) * 0.5,
  };
}

function lerpVertex(a: VertexSample, b: VertexSample, t: number): VertexSample {
  const nx = a.nx + (b.nx - a.nx) * t;
  const ny = a.ny + (b.ny - a.ny) * t;
  const nz = a.nz + (b.nz - a.nz) * t;
  const nLen = Math.hypot(nx, ny, nz) || 1;
  // Inherit exact discrete bone indices from the nearer endpoint so skinning never jumps bones
  const src = t < 0.5 ? a : b;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    nx: nx / nLen,
    ny: ny / nLen,
    nz: nz / nLen,
    si0: src.si0,
    si1: src.si1,
    si2: src.si2,
    si3: src.si3,
    sw0: src.sw0,
    sw1: src.sw1,
    sw2: src.sw2,
    sw3: src.sw3,
  };
}

/**
 * Clips a convex polygon against an arbitrary smooth scalar boundary `evalSigned(v) >= 0`.
 * Produces razor-clean tailor-cut hems, sleeve cuffs, and curved crew-necklines.
 */
function clipPolygonByFunc(
  poly: VertexSample[],
  evalSigned: (v: VertexSample) => number,
): VertexSample[] {
  if (poly.length === 0) return poly;
  const out: VertexSample[] = [];
  let prev = poly[poly.length - 1];
  let prevVal = evalSigned(prev);

  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i];
    const currVal = evalSigned(curr);
    const currInside = currVal >= 0;
    const prevInside = prevVal >= 0;

    if (currInside !== prevInside) {
      const denom = prevVal - currVal;
      const t = Math.abs(denom) > 1e-6 ? THREE.MathUtils.clamp(prevVal / denom, 0, 1) : 0.5;
      out.push(lerpVertex(prev, curr, t));
    }
    if (currInside) {
      out.push(curr);
    }

    prev = curr;
    prevVal = currVal;
  }
  return out;
}

/**
 * Generates a crisp 1024x512 3-panel cel-shaded garment atlas:
 *   u in [0.00, 0.42]: Front Torso (DITA comic print, coral collar, teal bottom hem)
 *   u in [0.42, 0.84]: Back Torso (Sporty comic stripes, DITA 01 badge, teal hem)
 *   u in [0.84, 1.00]: Short Sleeves (Teal sleeve fabric + yellow cuff + ink seam)
 */
function generateWearableShirtAtlas(style: TopGarmentStyle): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas unavailable for wearable shirt texture');
  }

  const frontX = 0;
  const frontW = Math.floor(W * 0.42); // 430px
  const backX = frontW;
  const backW = Math.floor(W * 0.42); // 430px
  const sleeveX = backX + backW;
  const sleeveW = W - sleeveX; // 164px

  // 1. FRONT TORSO PANEL
  ctx.fillStyle = style.bodyColor;
  ctx.fillRect(frontX, 0, frontW, H);

  // Subtle cartoon cotton fold shading on sides
  ctx.fillStyle = 'rgba(215, 228, 244, 0.42)';
  ctx.fillRect(frontX, 0, 24, H);
  ctx.fillRect(frontX + frontW - 24, 0, 24, H);

  // Ribbed coral neckline trim (top of UV v near 1 -> canvas y near 0)
  ctx.fillStyle = style.collarColor;
  ctx.fillRect(frontX, 0, frontW, 52);
  ctx.fillStyle = '#181822';
  ctx.fillRect(frontX, 50, frontW, 7);

  // Bottom contrast hem band + coral accent stripe
  ctx.fillStyle = style.hemColor;
  ctx.fillRect(frontX, H - 72, frontW, 72);
  ctx.fillStyle = style.stripeColor;
  ctx.fillRect(frontX, H - 104, frontW, 30);
  ctx.fillStyle = '#181822';
  ctx.fillRect(frontX, H - 108, frontW, 6);
  ctx.fillRect(frontX, H - 74, frontW, 6);

  // Bold comic chest graphic badge ("DITA MARKET ★")
  const fcx = frontX + frontW * 0.5;
  ctx.fillStyle = '#ffe14d';
  ctx.strokeStyle = '#181822';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.roundRect(fcx - 142, 134, 284, 154, 26);
  ctx.fill();
  ctx.stroke();

  ctx.font = '900 84px Fredoka, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#181822';
  ctx.strokeText(style.graphicTitle, fcx, 198);
  ctx.fillStyle = style.stripeColor;
  ctx.fillText(style.graphicTitle, fcx, 198);

  ctx.font = '800 25px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#181822';
  ctx.fillText(style.graphicSubtitle, fcx, 256);

  // 2. BACK TORSO PANEL
  ctx.fillStyle = style.bodyColor;
  ctx.fillRect(backX, 0, backW, H);

  ctx.fillStyle = style.collarColor;
  ctx.fillRect(backX, 0, backW, 52);
  ctx.fillStyle = '#181822';
  ctx.fillRect(backX, 50, backW, 7);

  ctx.fillStyle = style.hemColor;
  ctx.fillRect(backX, H - 72, backW, 72);
  ctx.fillStyle = style.stripeColor;
  ctx.fillRect(backX, H - 104, backW, 30);
  ctx.fillStyle = '#181822';
  ctx.fillRect(backX, H - 108, backW, 6);
  ctx.fillRect(backX, H - 74, backW, 6);

  // Sporty back stripes & number emblem
  const bcx = backX + backW * 0.5;
  ctx.fillStyle = style.stripeColor;
  ctx.fillRect(backX + 54, 132, backW - 108, 36);
  ctx.strokeStyle = '#181822';
  ctx.lineWidth = 7;
  ctx.strokeRect(backX + 54, 132, backW - 108, 36);

  ctx.font = '900 112px Fredoka, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#181822';
  ctx.strokeText(style.backNumber, bcx, 260);
  ctx.fillStyle = '#ffe14d';
  ctx.fillText(style.backNumber, bcx, 260);

  // 3. SLEEVE PANEL (mapped v: 0 = sleeve cuff end, 1 = shoulder seam)
  ctx.fillStyle = style.sleeveColor;
  ctx.fillRect(sleeveX, 0, sleeveW, H);

  // Dark shoulder seam accent line near top (v ~ 1 -> canvas y near 0)
  ctx.fillStyle = '#181822';
  ctx.fillRect(sleeveX, 0, sleeveW, 18);

  // Sunny yellow sleeve cuff band near bottom (v ~ 0 -> canvas y near H)
  ctx.fillStyle = style.cuffColor;
  ctx.fillRect(sleeveX, H - 122, sleeveW, 122);
  ctx.fillStyle = '#181822';
  ctx.fillRect(sleeveX, H - 126, sleeveW, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a production-grade, zero-clipping SkinnedMesh T-shirt directly conformed
 * to the Mixamo base SkinnedMesh with smooth hem/cuff/collar tailoring, clean UV atlas,
 * cel-shaded MeshToonMaterial, and a paired skinned ink outline mesh.
 */
function buildSkinnedTopGarment(
  baseMesh: THREE.SkinnedMesh,
  item: WearableItemDef,
): MountedWearableInstance | null {
  const style = item.topStyle;
  if (!style) return null;

  const srcGeo = baseMesh.geometry;
  const posAttr = srcGeo.attributes.position;
  const normAttr = srcGeo.attributes.normal;
  const siAttr = srcGeo.attributes.skinIndex;
  const swAttr = srcGeo.attributes.skinWeight;
  if (!posAttr || !normAttr || !siAttr || !swAttr) return null;

  const m = extractBindPoseMetrics(baseMesh);

  // Anatomical garment bounds derived directly from the rig's skeleton
  const hemY = m.hipsY + 0.4; // Covers waist cleanly down to waistband
  const sleeveStartX = m.armX * 0.88; // Shoulder seam (~10.8)
  const sleeveEndX =
    m.armX + (m.foreArmX - m.armX) * THREE.MathUtils.clamp(style.sleeveRatio, 0.3, 0.72); // ~19.4
  const neckBaseY = m.neckY; // ~81.2

  // Smooth crew-neck cutout curve: lower U-scoop in front, higher around sides & back
  const evalNeckCut = (v: VertexSample): number => {
    const dx = Math.abs(v.x - m.centerX);
    const isFront = v.z - m.centerZ > 0.5;
    const scoopFactor = Math.exp(-(dx * dx) / 28.0);
    const maxY =
      neckBaseY + 1.1 - scoopFactor * (isFront ? 4.4 : 1.3);
    return maxY - v.y; // >= 0 means inside shirt (below neckline)
  };

  const evalHem = (v: VertexSample) => v.y - hemY;
  const evalRightSleeve = (v: VertexSample) => v.x - (m.centerX - sleeveEndX);
  const evalLeftSleeve = (v: VertexSample) => m.centerX + sleeveEndX - v.x;

  const indexAttr = srcGeo.index;
  const triCount = indexAttr
    ? Math.floor(indexAttr.count / 3)
    : Math.floor(posAttr.count / 3);

  const readVert = (idx: number): VertexSample => ({
    x: posAttr.getX(idx),
    y: posAttr.getY(idx),
    z: posAttr.getZ(idx),
    nx: normAttr.getX(idx),
    ny: normAttr.getY(idx),
    nz: normAttr.getZ(idx),
    si0: siAttr.getX(idx),
    si1: siAttr.getY(idx),
    si2: siAttr.getZ(idx),
    si3: siAttr.getW(idx),
    sw0: swAttr.getX(idx),
    sw1: swAttr.getY(idx),
    sw2: swAttr.getZ(idx),
    sw3: swAttr.getW(idx),
  });

  const positions: number[] = [];
  const outlinePositions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];

  const torsoHeight = Math.max(1, neckBaseY + 1.2 - hemY);
  const torsoHalfW = sleeveStartX + 1.1;

  const pushVertex = (v: VertexSample) => {
    const absX = Math.abs(v.x - m.centerX);
    const relY = THREE.MathUtils.clamp((v.y - hemY) / torsoHeight, 0, 1);
    const isSleeve = absX > sleeveStartX;

    // Tailored fabric thickness offset (prevents skin clipping during extreme motion)
    let loft = 1.42;

    // Natural untucked T-shirt waist drape flare
    if (!isSleeve && relY < 0.42) {
      const flare = (1 - relY / 0.42) * 0.72;
      loft += flare;
    }

    // Thickened ribbed collar lip right around neckline
    const distToNeck = evalNeckCut(v);
    if (!isSleeve && distToNeck < 2.2) {
      loft += (1 - distToNeck / 2.2) * 0.45;
    }

    // Slight loose sleeve cuff flare toward sleeve edge
    if (isSleeve) {
      const sleeveProgress = THREE.MathUtils.clamp(
        (absX - sleeveStartX) / Math.max(1, sleeveEndX - sleeveStartX),
        0,
        1,
      );
      loft += 0.28 + sleeveProgress * 0.58;
    }

    const px = v.x + v.nx * loft;
    const py = v.y + v.ny * loft;
    const pz = v.z + v.nz * loft;

    positions.push(px, py, pz);

    // Extra outward extrusion for the paired skinned comic ink outline
    const outlineLoft = loft + 0.58;
    outlinePositions.push(
      v.x + v.nx * outlineLoft,
      v.y + v.ny * outlineLoft,
      v.z + v.nz * outlineLoft,
    );

    normals.push(v.nx, v.ny, v.nz);
    skinIndices.push(v.si0, v.si1, v.si2, v.si3);
    skinWeights.push(v.sw0, v.sw1, v.sw2, v.sw3);

    // Clean 3-panel UV mapping
    if (isSleeve) {
      const sleeveT = THREE.MathUtils.clamp(
        (absX - sleeveStartX) / Math.max(0.5, sleeveEndX - sleeveStartX),
        0,
        1,
      );
      const u = 0.855 + (1 - sleeveT) * 0.13;
      // v = 1 at shoulder seam, v = 0 at cuff end
      const vCoord = THREE.MathUtils.clamp(1 - sleeveT, 0.01, 0.99);
      uvs.push(u, vCoord);
    } else {
      const normX = THREE.MathUtils.clamp(
        (v.x - m.centerX) / (torsoHalfW * 2) + 0.5,
        0.02,
        0.98,
      );
      const isFrontFace = v.z >= m.centerZ - 0.25;
      const u = isFrontFace
        ? 0.01 + normX * 0.4
        : 0.43 + (1 - normX) * 0.4;
      // Push neckline border vertices slightly toward top collar band in UV
      const vCoord =
        distToNeck < 2.2
          ? THREE.MathUtils.lerp(0.99, 0.91, distToNeck / 2.2)
          : THREE.MathUtils.clamp(relY * 0.9, 0.01, 0.9);
      uvs.push(u, vCoord);
    }
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

    // Fast AABB reject before allocating polygon array
    const y0 = posAttr.getY(i0);
    const y1 = posAttr.getY(i1);
    const y2 = posAttr.getY(i2);
    if (Math.max(y0, y1, y2) < hemY - 0.1 || Math.min(y0, y1, y2) > neckBaseY + 2.5) {
      continue;
    }
    const x0 = posAttr.getX(i0);
    const x1 = posAttr.getX(i1);
    const x2 = posAttr.getX(i2);
    if (
      Math.min(x0, x1, x2) > m.centerX + sleeveEndX + 0.1 ||
      Math.max(x0, x1, x2) < m.centerX - sleeveEndX - 0.1
    ) {
      continue;
    }

    let poly: VertexSample[] = [readVert(i0), readVert(i1), readVert(i2)];
    poly = clipPolygonByFunc(poly, evalHem);
    if (poly.length < 3) continue;
    poly = clipPolygonByFunc(poly, evalLeftSleeve);
    if (poly.length < 3) continue;
    poly = clipPolygonByFunc(poly, evalRightSleeve);
    if (poly.length < 3) continue;
    poly = clipPolygonByFunc(poly, evalNeckCut);
    if (poly.length < 3) continue;

    // Fan-triangulate clipped convex polygon
    for (let k = 1; k < poly.length - 1; k++) {
      pushVertex(poly[0]);
      pushVertex(poly[k]);
      pushVertex(poly[k + 1]);
    }
  }

  if (positions.length === 0) return null;

  const garmentGeo = new THREE.BufferGeometry();
  garmentGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3),
  );
  garmentGeo.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(normals, 3),
  );
  garmentGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  garmentGeo.setAttribute(
    'skinIndex',
    new THREE.Uint16BufferAttribute(skinIndices, 4),
  );
  garmentGeo.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute(skinWeights, 4),
  );
  garmentGeo.computeBoundingSphere();

  const outlineGeo = new THREE.BufferGeometry();
  outlineGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(outlinePositions, 3),
  );
  outlineGeo.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(normals, 3),
  );
  outlineGeo.setAttribute(
    'skinIndex',
    new THREE.Uint16BufferAttribute(skinIndices, 4),
  );
  outlineGeo.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute(skinWeights, 4),
  );
  outlineGeo.computeBoundingSphere();

  const atlasTex = generateWearableShirtAtlas(style);
  const garmentMat = new THREE.MeshToonMaterial({
    color: '#ffffff',
    map: atlasTex,
    gradientMap: getToonGradientMap(),
    side: THREE.DoubleSide,
  });

  // BackSide MeshBasicMaterial natively compiles GPU vertex skinning on SkinnedMesh!
  const outlineMat = new THREE.MeshBasicMaterial({
    color: '#181822',
    side: THREE.BackSide,
  });

  const garmentMesh = new THREE.SkinnedMesh(garmentGeo, garmentMat);
  garmentMesh.name = `Wearable_${item.id}`;
  garmentMesh.castShadow = true;
  garmentMesh.receiveShadow = true;
  garmentMesh.frustumCulled = false;
  garmentMesh.bindMode = baseMesh.bindMode;
  garmentMesh.bind(baseMesh.skeleton, baseMesh.bindMatrix);

  const outlineMesh = new THREE.SkinnedMesh(outlineGeo, outlineMat);
  outlineMesh.name = `WearableOutline_${item.id}`;
  outlineMesh.castShadow = false;
  outlineMesh.receiveShadow = false;
  outlineMesh.frustumCulled = false;
  outlineMesh.bindMode = baseMesh.bindMode;
  outlineMesh.bind(baseMesh.skeleton, baseMesh.bindMatrix);

  const parent = baseMesh.parent ?? baseMesh;
  parent.add(garmentMesh);
  parent.add(outlineMesh);
  garmentMesh.updateMatrixWorld(true);
  outlineMesh.updateMatrixWorld(true);

  return {
    itemId: item.id,
    slot: item.slot,
    objects: [garmentMesh, outlineMesh],
    dispose: () => {
      garmentMesh.parent?.remove(garmentMesh);
      outlineMesh.parent?.remove(outlineMesh);
      garmentGeo.dispose();
      outlineGeo.dispose();
      garmentMat.dispose();
      outlineMat.dispose();
      atlasTex.dispose();
    },
  };
}

/**
 * Universal Wearable Mounter for future DitaMarket items.
 * Supports both live-skinned garments (shirts, jackets, hoodies) and
 * bone-socket attachments (hats, glasses, backpacks, capes).
 */
export function mountWearableOnCharacter(
  rootGroup: THREE.Object3D,
  itemId: string,
): MountedWearableInstance | null {
  const item = getWearableById(itemId);
  if (!item) return null;

  const baseMesh = findBaseSkinnedMesh(rootGroup);
  if (!baseMesh) return null;

  if (item.attachmentMode === 'skinned_garment' && item.slot === 'top') {
    return buildSkinnedTopGarment(baseMesh, item);
  }

  // Bone-attachment socket ready for future hats / glasses / backpacks
  if (item.attachmentMode === 'bone_attachment' && item.targetBone) {
    const bone = findBoneBySuffix(baseMesh.skeleton, item.targetBone);
    if (!bone) return null;
    const anchor = new THREE.Group();
    anchor.name = `BoneSocket_${item.id}`;
    bone.add(anchor);
    return {
      itemId: item.id,
      slot: item.slot,
      objects: [anchor],
      dispose: () => {
        anchor.parent?.remove(anchor);
      },
    };
  }

  return null;
}
