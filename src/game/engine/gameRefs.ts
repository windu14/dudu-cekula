import * as THREE from 'three';

export interface DustSpawnRequest {
  x: number;
  y: number;
  z: number;
  count: number;
  scale: number;
  color?: string;
}

export interface RectObstacle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CircleObstacle {
  x: number;
  z: number;
  r: number;
}

/**
 * Exact walkable boundaries of the Indonesian School Courtyard ("Halaman Sekolah")
 * derived from `public/assets/world/sekolah.glb`.
 */
export const SCHOOL_GROUND_Y = 0.1;

export const PLAYER_SPAWN = { x: 2.0, y: SCHOOL_GROUND_Y, z: 4.2 };

export const SCHOOLYARD_BOUNDS = {
  minX: -12.3,
  maxX: 12.2,
  minZ: -1.15,
  maxZ: 9.1,
};

/**
 * Open courtyard drop zone for falling items (centered on MiniSchoolCourt
 * and surrounding paved yard, clear of building roofs & trees).
 */
export const ITEM_SPAWN_ZONE = {
  minX: -3.6,
  maxX: 7.4,
  minZ: 0.7,
  maxZ: 8.1,
};

/** Solid building & fixture blockers inside the schoolyard fence */
export const SCHOOL_RECT_OBSTACLES: RectObstacle[] = [
  // West School Wing (Ruang Guru & Perpustakaan + Selasar)
  { minX: -13.0, maxX: -4.15, minZ: -2.5, maxZ: 5.45 },
  // East Canteen / Kiosk + Bike Rack + East Garden
  { minX: 8.65, maxX: 13.5, minZ: -2.5, maxZ: 6.65 },
  // Flagpole 3-tier pedestal (Tiang Bendera)
  { minX: 1.05, maxX: 2.95, minZ: -1.18, maxZ: 0.68 },
  // Basketball hoop base/pole
  { minX: 7.55, maxX: 8.55, minZ: 3.65, maxZ: 4.55 },
  // Front-Left Guard Post (Pos Satpam)
  { minX: -6.65, maxX: -4.15, minZ: 7.15, maxZ: 9.6 },
];

export const SCHOOL_CIRCLE_OBSTACLES: CircleObstacle[] = [
  // Front-Left shade tree trunk
  { x: -10.9, z: 7.55, r: 0.95 },
  // Front-Right shade tree trunk
  { x: 11.2, z: 8.35, r: 0.95 },
  // Palm left of gate
  { x: -1.35, z: 8.8, r: 0.5 },
  // Palm right of gate
  { x: 5.35, z: 8.8, r: 0.5 },
  // Palm west garden
  { x: -8.2, z: 7.2, r: 0.5 },
];

/**
 * Resolves a 2D (X, Z) point + player radius against the schoolyard fence
 * and all courtyard obstacles (buildings, flagpole, guard post, canteen, trees).
 */
export function constrainToSchoolyard(
  x: number,
  z: number,
  radius = 0.42,
): { x: number; z: number; hitBoundary: boolean } {
  let cx = THREE.MathUtils.clamp(
    x,
    SCHOOLYARD_BOUNDS.minX + radius,
    SCHOOLYARD_BOUNDS.maxX - radius,
  );
  let cz = THREE.MathUtils.clamp(
    z,
    SCHOOLYARD_BOUNDS.minZ + radius,
    SCHOOLYARD_BOUNDS.maxZ - radius,
  );
  let hitBoundary = cx !== x || cz !== z;

  // Two passes cleanly resolve corners
  for (let pass = 0; pass < 2; pass++) {
    for (const rect of SCHOOL_RECT_OBSTACLES) {
      const rMinX = rect.minX - radius;
      const rMaxX = rect.maxX + radius;
      const rMinZ = rect.minZ - radius;
      const rMaxZ = rect.maxZ + radius;
      if (cx > rMinX && cx < rMaxX && cz > rMinZ && cz < rMaxZ) {
        const dLeft = Math.abs(cx - rMinX);
        const dRight = Math.abs(rMaxX - cx);
        const dTop = Math.abs(cz - rMinZ);
        const dBot = Math.abs(rMaxZ - cz);
        const minPen = Math.min(dLeft, dRight, dTop, dBot);
        if (minPen === dLeft) cx = rMinX;
        else if (minPen === dRight) cx = rMaxX;
        else if (minPen === dTop) cz = rMinZ;
        else cz = rMaxZ;
        hitBoundary = true;
      }
    }

    for (const c of SCHOOL_CIRCLE_OBSTACLES) {
      const dx = cx - c.x;
      const dz = cz - c.z;
      const minDist = c.r + radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        cx = c.x + (dx / dist) * minDist;
        cz = c.z + (dz / dist) * minDist;
        hitBoundary = true;
      }
    }

    // Re-clamp outer schoolyard fence after obstacle push-out
    const clampedX = THREE.MathUtils.clamp(
      cx,
      SCHOOLYARD_BOUNDS.minX + radius,
      SCHOOLYARD_BOUNDS.maxX - radius,
    );
    const clampedZ = THREE.MathUtils.clamp(
      cz,
      SCHOOLYARD_BOUNDS.minZ + radius,
      SCHOOLYARD_BOUNDS.maxZ - radius,
    );
    if (clampedX !== cx || clampedZ !== cz) {
      cx = clampedX;
      cz = clampedZ;
      hitBoundary = true;
    }
  }

  return { x: cx, z: cz, hitBoundary };
}

/**
 * Checks whether an (x, z) spawn coordinate sits cleanly inside open courtyard space.
 */
export function isClearCourtyardPoint(x: number, z: number, pad = 0.65): boolean {
  for (const rect of SCHOOL_RECT_OBSTACLES) {
    if (
      x >= rect.minX - pad &&
      x <= rect.maxX + pad &&
      z >= rect.minZ - pad &&
      z <= rect.maxZ + pad
    ) {
      return false;
    }
  }
  for (const c of SCHOOL_CIRCLE_OBSTACLES) {
    const dx = x - c.x;
    const dz = z - c.z;
    if (dx * dx + dz * dz < (c.r + pad) * (c.r + pad)) {
      return false;
    }
  }
  return true;
}

/**
 * Mutable 3D simulation refs shared across R3F useFrame systems & 360° touch controls.
 * Mutating these never triggers React re-renders or garbage collection.
 */
export const gameRefs = {
  playerPosition: new THREE.Vector3(PLAYER_SPAWN.x, PLAYER_SPAWN.y, PLAYER_SPAWN.z),
  playerVelocity: new THREE.Vector3(0, 0, 0),
  playerYaw: 0,
  playerGrounded: true,
  playerSprinting: false,
  playerSpeedRatio: 0,
  playerAnimState: 'idle' as 'idle' | 'run' | 'jump' | 'victory',

  // 3D horizontal knockback impulse from Iron beam hits
  knockbackX: 0,
  knockbackZ: 0,

  // 360° mobile thumb joystick state (written by TouchControls, read in useFrame)
  touchMoveX: 0, // -1..+1
  touchMoveZ: 0, // -1..+1
  touchSprint: false,
  touchJumpPending: false,

  // Game feel & camera juice
  squashImpulse: 0,
  cameraTrauma: 0,
  hitstopTimer: 0,

  // Round clock (pushed to Zustand only on whole-second transitions)
  roundTimeRemaining: 60,
  roundElapsed: 0,

  // Lightweight queue for player dust & iron impact sparks
  dustQueue: [] as DustSpawnRequest[],
};

export function enqueueDustBurst(
  x: number,
  y: number,
  z: number,
  count = 5,
  scale = 1,
  color?: string,
): void {
  if (gameRefs.dustQueue.length < 24) {
    gameRefs.dustQueue.push({ x, y, z, count, scale, color });
  }
}

export function applyPlayerKnockback3D(
  fromX: number,
  fromZ: number,
  strength: number,
): void {
  const dx = gameRefs.playerPosition.x - fromX;
  const dz = gameRefs.playerPosition.z - fromZ;
  const len = Math.hypot(dx, dz);
  if (len > 0.01) {
    gameRefs.knockbackX = (dx / len) * strength;
    gameRefs.knockbackZ = (dz / len) * strength;
  } else {
    gameRefs.knockbackX = strength * 0.7;
    gameRefs.knockbackZ = strength * 0.7;
  }
}
