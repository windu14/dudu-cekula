import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { OrchardTextureSet } from '../../assets/proceduralTextures';
import {
  createInkOutlineMaterial,
  createToonMaterial,
} from '../../assets/toonMaterials';
import {
  ITEM_SPAWN_ZONE,
  SCHOOL_GROUND_Y,
  applyPlayerKnockback3D,
  enqueueDustBurst,
  gameRefs,
  isClearCourtyardPoint,
} from '../engine/gameRefs';
import { LootKind, useGameStore } from '../store/useGameStore';
import { audioEngine } from './AudioEngine';

type DropKind = LootKind | 'iron';

interface ItemSlot {
  active: boolean;
  kind: DropKind;
  phase: 'falling' | 'grounded';
  x: number;
  y: number;
  z: number;
  vy: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  groundTimer: number;
  maxGroundTime: number;
  radius: number;
  points: number;
  bounces: number;
}

interface SparkSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  scale: number;
  color: THREE.Color;
}

interface DropSpec {
  points: number;
  radius: number;
  restY: number;
  gravity: number;
  maxGroundTime: number;
  burstColor: string;
}

const DROP_SPECS: Record<DropKind, DropSpec> = {
  book: {
    points: 15,
    radius: 0.44,
    restY: 0.36,
    gravity: 11.6,
    maxGroundTime: 3.5,
    burstColor: '#2d7ff9',
  },
  can: {
    points: 25,
    radius: 0.42,
    restY: 0.38,
    gravity: 12.2,
    maxGroundTime: 3.5,
    burstColor: '#ff5740',
  },
  fruit: {
    points: 10,
    radius: 0.42,
    restY: 0.36,
    gravity: 10.8,
    maxGroundTime: 3.5,
    burstColor: '#ff7033',
  },
  iron: {
    points: 20,
    radius: 0.56,
    restY: 0.32,
    gravity: 20.5,
    maxGroundTime: 2.0,
    burstColor: '#ffe047',
  },
};

const MAX_SLOTS = 26;
const MAX_SPARKS = 96;
const BLINK_WINDOW = 1.0;

interface FruitSpawnerProps {
  textures: OrchardTextureSet;
}

export const FruitSpawner: React.FC<FruitSpawnerProps> = ({ textures }) => {
  const phase = useGameStore((s) => s.phase);
  const roundId = useGameStore((s) => s.roundId);

  const slotsRef = useRef<ItemSlot[]>(
    Array.from({ length: MAX_SLOTS }, () => ({
      active: false,
      kind: 'fruit' as DropKind,
      phase: 'falling' as const,
      x: 0,
      y: -50,
      z: 0,
      vy: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      spinX: 0,
      spinY: 0,
      spinZ: 0,
      groundTimer: 0,
      maxGroundTime: 3.5,
      radius: 0.42,
      points: 10,
      bounces: 0,
    })),
  );

  const sparksRef = useRef<SparkSlot[]>(
    Array.from({ length: MAX_SPARKS }, () => ({
      active: false,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      maxAge: 0.4,
      scale: 0.12,
      color: new THREE.Color('#ffe047'),
    })),
  );

  const slotGroupsRef = useRef<Array<THREE.Group | null>>(
    Array.from({ length: MAX_SLOTS }, () => null),
  );
  const markerMeshesRef = useRef<Array<THREE.Mesh | null>>(
    Array.from({ length: MAX_SLOTS }, () => null),
  );
  const sparkInstRef = useRef<THREE.InstancedMesh>(null);
  const spawnTimerRef = useRef(0.5);
  const dummyObj = useMemo(() => new THREE.Object3D(), []);
  const tempColor = useMemo(() => new THREE.Color(), []);

  // Shared geometries & cel-shaded cartoon + ink-outline materials
  const resources = useMemo(() => {
    const inkMat = createInkOutlineMaterial(0.036, '#181822');
    const inkThinMat = createInkOutlineMaterial(0.026, '#181822');

    // 1. BUKU (Hardcover Book)
    const bookCoverGeo = new THREE.BoxGeometry(0.68, 0.84, 0.22);
    const bookPagesGeo = new THREE.BoxGeometry(0.6, 0.76, 0.18);
    const bookRibbonGeo = new THREE.BoxGeometry(0.11, 0.26, 0.04);

    const bookCoverMat = createToonMaterial({
      color: '#ffffff',
      map: textures.bookCoverMap,
    });
    const bookPagesMat = createToonMaterial({ color: '#fff8e2' });
    const bookRibbonMat = createToonMaterial({ color: '#ff4b4b' });

    // 2. MAKANAN KALENG (Canned Food)
    const canBodyGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.68, 18);
    const canRimGeo = new THREE.TorusGeometry(0.32, 0.042, 8, 18);
    const canLidGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.05, 18);
    const canTabGeo = new THREE.TorusGeometry(0.085, 0.024, 6, 12);

    const canBodyMat = createToonMaterial({
      color: '#ffffff',
      map: textures.canLabelMap,
    });
    const canMetalMat = createToonMaterial({ color: '#d7e2ec' });

    // 3. BUAH (Stylized Glossy Orchard Fruit)
    const fruitBodyGeo = new THREE.SphereGeometry(0.37, 16, 14);
    const fruitStemGeo = new THREE.CylinderGeometry(0.035, 0.055, 0.24, 8);
    const fruitLeafGeo = new THREE.SphereGeometry(0.16, 10, 8);

    const fruitBodyMat = createToonMaterial({
      color: '#ffffff',
      map: textures.fruitSkinMap,
    });
    const fruitStemMat = createToonMaterial({ color: '#6b3e22' });
    const fruitLeafMat = createToonMaterial({ color: '#4ad64e' });

    // 4. BESI (Industrial Steel I-Beam Hazard)
    const ironBarGeo = new THREE.BoxGeometry(1.24, 0.34, 0.42);
    const ironFlangeGeo = new THREE.BoxGeometry(1.28, 0.11, 0.56);
    const ironBandGeo = new THREE.BoxGeometry(0.24, 0.39, 0.59);

    const ironMat = createToonMaterial({
      color: '#ffffff',
      map: textures.ironMap,
    });
    const ironHazardMat = createToonMaterial({
      color: '#ffffff',
      map: textures.hazardStripeMap,
    });

    // Ground drop marker rings across the 3D schoolyard
    const markerGeo = new THREE.RingGeometry(0.38, 0.58, 24);
    const lootMarkerMat = new THREE.MeshBasicMaterial({
      color: '#ffe047',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const ironMarkerMat = new THREE.MeshBasicMaterial({
      color: '#ff3b30',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });

    // Comic burst sparks
    const sparkGeo = new THREE.OctahedronGeometry(0.18, 0);
    const sparkMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

    return {
      inkMat,
      inkThinMat,
      bookCoverGeo,
      bookPagesGeo,
      bookRibbonGeo,
      bookCoverMat,
      bookPagesMat,
      bookRibbonMat,
      canBodyGeo,
      canRimGeo,
      canLidGeo,
      canTabGeo,
      canBodyMat,
      canMetalMat,
      fruitBodyGeo,
      fruitStemGeo,
      fruitLeafGeo,
      fruitBodyMat,
      fruitStemMat,
      fruitLeafMat,
      ironBarGeo,
      ironFlangeGeo,
      ironBandGeo,
      ironMat,
      ironHazardMat,
      markerGeo,
      lootMarkerMat,
      ironMarkerMat,
      sparkGeo,
      sparkMat,
    };
  }, [textures]);

  useEffect(() => {
    return () => {
      Object.values(resources).forEach((r) => {
        if ('dispose' in r && typeof r.dispose === 'function') {
          r.dispose();
        }
      });
    };
  }, [resources]);

  // Reset pool on round start or menu return
  useEffect(() => {
    spawnTimerRef.current = 0.45;
    for (let i = 0; i < MAX_SLOTS; i++) {
      slotsRef.current[i].active = false;
      const g = slotGroupsRef.current[i];
      if (g) g.visible = false;
      const m = markerMeshesRef.current[i];
      if (m) m.visible = false;
    }
    for (let i = 0; i < MAX_SPARKS; i++) {
      sparksRef.current[i].active = false;
    }
    if (sparkInstRef.current) {
      dummyObj.position.set(0, -100, 0);
      dummyObj.scale.set(0, 0, 0);
      dummyObj.updateMatrix();
      for (let i = 0; i < MAX_SPARKS; i++) {
        sparkInstRef.current.setMatrixAt(i, dummyObj.matrix);
      }
      sparkInstRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [phase, roundId, dummyObj]);

  const emitSparkBurst = (
    x: number,
    y: number,
    z: number,
    colorHex: string,
    count: number,
    speedMul = 1,
  ) => {
    let spawned = 0;
    tempColor.set(colorHex);
    for (let i = 0; i < MAX_SPARKS && spawned < count; i++) {
      const sp = sparksRef.current[i];
      if (sp.active) continue;
      const angle =
        (Math.PI * 2 * spawned) / count + (Math.random() - 0.5) * 0.45;
      const spd = (2.4 + Math.random() * 3.2) * speedMul;
      sp.active = true;
      sp.x = x;
      sp.y = y;
      sp.z = z;
      sp.vx = Math.cos(angle) * spd;
      sp.vy = 2.4 + Math.random() * 3.0;
      sp.vz = Math.sin(angle) * spd;
      sp.age = 0;
      sp.maxAge = 0.34 + Math.random() * 0.24;
      sp.scale = 0.75 + Math.random() * 0.65;
      sp.color.copy(tempColor);
      spawned++;
    }
  };

  const spawnItem = (elapsed: number) => {
    const slotIndex = slotsRef.current.findIndex((s) => !s.active);
    if (slotIndex === -1) return;

    const progress = THREE.MathUtils.clamp(elapsed / 60, 0, 1);
    const ironChance = THREE.MathUtils.lerp(0.18, 0.28, progress);
    const roll = Math.random();

    let kind: DropKind;
    if (roll < ironChance) {
      kind = 'iron';
    } else {
      const lootRoll = (roll - ironChance) / (1 - ironChance);
      if (lootRoll < 0.36) {
        kind = 'fruit';
      } else if (lootRoll < 0.72) {
        kind = 'book';
      } else {
        kind = 'can';
      }
    }

    // Pick a clear open spot inside the schoolyard (never on flagpole, buildings, or trees!)
    let spawnX = 2.0;
    let spawnZ = 4.2;
    for (let attempt = 0; attempt < 12; attempt++) {
      const cx = THREE.MathUtils.lerp(
        ITEM_SPAWN_ZONE.minX,
        ITEM_SPAWN_ZONE.maxX,
        Math.random(),
      );
      const cz = THREE.MathUtils.lerp(
        ITEM_SPAWN_ZONE.minZ,
        ITEM_SPAWN_ZONE.maxZ,
        Math.random(),
      );
      if (!isClearCourtyardPoint(cx, cz, 0.75)) continue;

      let tooClose = false;
      for (let i = 0; i < MAX_SLOTS; i++) {
        const other = slotsRef.current[i];
        if (
          other.active &&
          other.y > 6.5 &&
          Math.hypot(other.x - cx, other.z - cz) < 1.5
        ) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        spawnX = cx;
        spawnZ = cz;
        break;
      }
    }

    const spec = DROP_SPECS[kind];
    const slot = slotsRef.current[slotIndex];
    slot.active = true;
    slot.kind = kind;
    slot.phase = 'falling';
    slot.x = spawnX;
    slot.y = 11.4 + Math.random() * 2.2;
    slot.z = spawnZ;
    slot.vy = kind === 'iron' ? -2.2 : -0.6;
    slot.rotX = Math.random() * 0.6;
    slot.rotY = Math.random() * Math.PI * 2;
    slot.rotZ =
      kind === 'iron'
        ? (Math.random() - 0.5) * 0.35
        : (Math.random() - 0.5) * 0.6;
    slot.spinX = kind === 'iron' ? 0.5 : (Math.random() - 0.5) * 2.6;
    slot.spinY =
      kind === 'iron'
        ? (Math.random() - 0.5) * 2.0
        : (Math.random() - 0.5) * 3.8;
    slot.spinZ =
      kind === 'iron'
        ? (Math.random() - 0.5) * 1.4
        : (Math.random() - 0.5) * 2.2;
    slot.groundTimer = 0;
    slot.maxGroundTime = spec.maxGroundTime;
    slot.radius = spec.radius;
    slot.points = spec.points;
    slot.bounces = 0;
  };

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const store = useGameStore.getState();

    // Animate spark particles regardless of phase
    if (sparkInstRef.current) {
      let dirty = false;
      for (let i = 0; i < MAX_SPARKS; i++) {
        const sp = sparksRef.current[i];
        if (!sp.active) continue;
        dirty = true;
        sp.age += dt;
        if (sp.age >= sp.maxAge) {
          sp.active = false;
          dummyObj.position.set(0, -100, 0);
          dummyObj.scale.set(0, 0, 0);
          dummyObj.updateMatrix();
          sparkInstRef.current.setMatrixAt(i, dummyObj.matrix);
          continue;
        }
        sp.vy -= 14 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.z += sp.vz * dt;
        const life = 1 - sp.age / sp.maxAge;
        const sc = sp.scale * life;
        dummyObj.position.set(sp.x, sp.y, sp.z);
        dummyObj.rotation.set(sp.age * 8, sp.age * 6, 0);
        dummyObj.scale.set(sc, sc, sc);
        dummyObj.updateMatrix();
        sparkInstRef.current.setMatrixAt(i, dummyObj.matrix);
        sparkInstRef.current.setColorAt(i, sp.color);
      }
      if (dirty) {
        sparkInstRef.current.instanceMatrix.needsUpdate = true;
        if (sparkInstRef.current.instanceColor) {
          sparkInstRef.current.instanceColor.needsUpdate = true;
        }
      }
    }

    if (store.phase !== 'playing') {
      return;
    }

    if (gameRefs.hitstopTimer > 0) {
      gameRefs.hitstopTimer = Math.max(0, gameRefs.hitstopTimer - dt);
      return;
    }

    // Spawn cadence ramps smoothly over the 60s round
    const progress = THREE.MathUtils.clamp(gameRefs.roundElapsed / 60, 0, 1);
    const spawnInterval = THREE.MathUtils.lerp(0.72, 0.36, progress);
    spawnTimerRef.current -= dt;
    if (spawnTimerRef.current <= 0) {
      spawnItem(gameRefs.roundElapsed);
      spawnTimerRef.current = spawnInterval * (0.82 + Math.random() * 0.36);
    }

    const px = gameRefs.playerPosition.x;
    const py = gameRefs.playerPosition.y;
    const pz = gameRefs.playerPosition.z;
    const playerCenterY = py + 0.92;
    const elapsedClock = state.clock.elapsedTime;

    for (let i = 0; i < MAX_SLOTS; i++) {
      const slot = slotsRef.current[i];
      const group = slotGroupsRef.current[i];
      const marker = markerMeshesRef.current[i];

      if (!slot.active) {
        if (group) group.visible = false;
        if (marker) marker.visible = false;
        continue;
      }

      const spec = DROP_SPECS[slot.kind];
      const groundRestY = SCHOOL_GROUND_Y + spec.restY;

      if (slot.phase === 'falling') {
        slot.vy -= spec.gravity * dt;
        slot.y += slot.vy * dt;
        slot.rotX += slot.spinX * dt;
        slot.rotY += slot.spinY * dt;
        slot.rotZ += slot.spinZ * dt;

        // Ground landing on schoolyard pavement
        if (slot.y <= groundRestY) {
          slot.y = groundRestY;
          if (slot.kind === 'iron') {
            slot.phase = 'grounded';
            slot.vy = 0;
            slot.rotX = 0;
            slot.rotZ = 0;
            audioEngine.playIronClang(false);
            enqueueDustBurst(
              slot.x,
              SCHOOL_GROUND_Y + 0.06,
              slot.z,
              5,
              0.95,
              '#d6dde5',
            );
            emitSparkBurst(slot.x, SCHOOL_GROUND_Y + 0.28, slot.z, '#ffe047', 6, 0.85);
            gameRefs.cameraTrauma = Math.max(gameRefs.cameraTrauma, 0.14);
          } else if (slot.bounces === 0) {
            slot.bounces = 1;
            slot.vy = 3.2;
            audioEngine.playFruitBounce();
            enqueueDustBurst(
              slot.x,
              SCHOOL_GROUND_Y + 0.04,
              slot.z,
              3,
              0.65,
              '#fff6df',
            );
          } else {
            slot.phase = 'grounded';
            slot.vy = 0;
            slot.rotX = 0;
            slot.rotZ = 0;
          }
        }
      } else {
        slot.groundTimer += dt;
        slot.rotY += (slot.kind === 'iron' ? 0 : 1.45) * dt;
        if (slot.groundTimer >= slot.maxGroundTime) {
          slot.active = false;
          if (group) group.visible = false;
          if (marker) marker.visible = false;
          continue;
        }
      }

      // Full 3D cylindrical collision check
      const horizDist = Math.hypot(slot.x - px, slot.z - pz);
      const dy = Math.abs(slot.y - playerCenterY);
      const hitRadius = slot.kind === 'iron' ? 0.88 : 1.05;
      const hitY = slot.kind === 'iron' ? 0.92 : 1.15;

      if (horizDist <= hitRadius && dy <= hitY) {
        if (slot.kind === 'iron') {
          store.registerIronHit(slot.points);
          audioEngine.playIronClang(true);
          applyPlayerKnockback3D(slot.x, slot.z, 10.2);
          gameRefs.cameraTrauma = Math.min(1, gameRefs.cameraTrauma + 0.62);
          gameRefs.hitstopTimer = 0.055;
          gameRefs.squashImpulse = -0.35;
          emitSparkBurst(
            slot.x,
            Math.max(SCHOOL_GROUND_Y + 0.5, slot.y),
            slot.z,
            '#ff5447',
            14,
            1.35,
          );
          emitSparkBurst(
            slot.x,
            Math.max(SCHOOL_GROUND_Y + 0.5, slot.y),
            slot.z,
            '#ffe047',
            10,
            1.1,
          );
          enqueueDustBurst(px, py + 0.3, pz, 7, 1.0, '#ffcf5c');
        } else {
          store.registerLootCatch(slot.kind, slot.points);
          const comboNow = useGameStore.getState().combo;
          audioEngine.playCatch(comboNow, slot.kind === 'can');
          gameRefs.squashImpulse = 0.24;
          emitSparkBurst(
            slot.x,
            Math.max(SCHOOL_GROUND_Y + 0.5, slot.y),
            slot.z,
            spec.burstColor,
            10,
            1.0,
          );
          emitSparkBurst(
            slot.x,
            Math.max(SCHOOL_GROUND_Y + 0.5, slot.y),
            slot.z,
            '#ffe047',
            5,
            0.85,
          );
        }

        slot.active = false;
        if (group) group.visible = false;
        if (marker) marker.visible = false;
        continue;
      }

      // Update visual group & active child variant
      if (group) {
        let shouldShow = true;
        if (slot.phase === 'grounded') {
          const remaining = slot.maxGroundTime - slot.groundTimer;
          if (remaining < BLINK_WINDOW) {
            shouldShow = Math.floor(remaining * 14) % 2 === 0;
          }
        }
        group.visible = shouldShow;

        const bob =
          slot.phase === 'grounded' && slot.kind !== 'iron'
            ? Math.sin(elapsedClock * 5.2 + i) * 0.06
            : 0;
        group.position.set(slot.x, slot.y + bob, slot.z);
        group.rotation.set(slot.rotX, slot.rotY, slot.rotZ);

        const variantIdx =
          slot.kind === 'book'
            ? 0
            : slot.kind === 'can'
              ? 1
              : slot.kind === 'fruit'
                ? 2
                : 3;
        for (let c = 0; c < group.children.length; c++) {
          group.children[c].visible = c === variantIdx;
        }
      }

      // Update ground drop marker ring while falling
      if (marker) {
        if (slot.phase === 'falling' && slot.y > SCHOOL_GROUND_Y + 0.65) {
          marker.visible = true;
          marker.position.set(slot.x, SCHOOL_GROUND_Y + 0.03, slot.z);
          const heightFactor = THREE.MathUtils.clamp(1 - slot.y / 14, 0.35, 1.18);
          const pulse =
            slot.kind === 'iron'
              ? 1 + Math.sin(elapsedClock * 16 + i) * 0.14
              : 1;
          marker.scale.setScalar(heightFactor * pulse);
          marker.material =
            slot.kind === 'iron'
              ? resources.ironMarkerMat
              : resources.lootMarkerMat;
        } else {
          marker.visible = false;
        }
      }
    }
  });

  return (
    <group name="FallingItems3D">
      {Array.from({ length: MAX_SLOTS }).map((_, idx) => (
        <React.Fragment key={`slot-${idx}`}>
          <group
            ref={(el) => {
              slotGroupsRef.current[idx] = el;
            }}
            visible={false}
          >
            {/* Child 0: BUKU */}
            <group visible={false}>
              <mesh
                geometry={resources.bookCoverGeo}
                material={resources.bookCoverMat}
                castShadow
              />
              <mesh
                geometry={resources.bookCoverGeo}
                material={resources.inkMat}
              />
              <mesh
                position={[0.06, 0, 0]}
                geometry={resources.bookPagesGeo}
                material={resources.bookPagesMat}
              />
              <mesh
                position={[0.04, -0.46, 0.02]}
                geometry={resources.bookRibbonGeo}
                material={resources.bookRibbonMat}
              />
              <mesh
                position={[0.04, -0.46, 0.02]}
                geometry={resources.bookRibbonGeo}
                material={resources.inkThinMat}
              />
            </group>

            {/* Child 1: MAKANAN KALENG */}
            <group visible={false}>
              <mesh
                geometry={resources.canBodyGeo}
                material={resources.canBodyMat}
                castShadow
              />
              <mesh
                geometry={resources.canBodyGeo}
                material={resources.inkMat}
              />
              <mesh
                position={[0, 0.34, 0]}
                geometry={resources.canLidGeo}
                material={resources.canMetalMat}
              />
              <mesh
                position={[0, 0.34, 0]}
                rotation={[Math.PI / 2, 0, 0]}
                geometry={resources.canRimGeo}
                material={resources.canMetalMat}
              />
              <mesh
                position={[0, -0.34, 0]}
                rotation={[Math.PI / 2, 0, 0]}
                geometry={resources.canRimGeo}
                material={resources.canMetalMat}
              />
              <mesh
                position={[0.07, 0.38, 0]}
                rotation={[Math.PI / 2, 0, 0]}
                geometry={resources.canTabGeo}
                material={resources.canMetalMat}
              />
            </group>

            {/* Child 2: BUAH */}
            <group visible={false}>
              <mesh
                scale={[1.05, 0.94, 1.05]}
                geometry={resources.fruitBodyGeo}
                material={resources.fruitBodyMat}
                castShadow
              />
              <mesh
                scale={[1.05, 0.94, 1.05]}
                geometry={resources.fruitBodyGeo}
                material={resources.inkMat}
              />
              <mesh
                position={[0, 0.4, 0]}
                rotation={[0, 0, -0.15]}
                geometry={resources.fruitStemGeo}
                material={resources.fruitStemMat}
              />
              <mesh
                position={[0.16, 0.42, 0.04]}
                rotation={[0.2, 0.3, -0.55]}
                scale={[1.25, 0.42, 0.72]}
                geometry={resources.fruitLeafGeo}
                material={resources.fruitLeafMat}
              />
              <mesh
                position={[0.16, 0.42, 0.04]}
                rotation={[0.2, 0.3, -0.55]}
                scale={[1.25, 0.42, 0.72]}
                geometry={resources.fruitLeafGeo}
                material={resources.inkThinMat}
              />
            </group>

            {/* Child 3: BESI */}
            <group visible={false}>
              <mesh
                geometry={resources.ironBarGeo}
                material={resources.ironMat}
                castShadow
              />
              <mesh
                geometry={resources.ironBarGeo}
                material={resources.inkMat}
              />
              <mesh
                position={[0, 0.17, 0]}
                geometry={resources.ironFlangeGeo}
                material={resources.ironMat}
                castShadow
              />
              <mesh
                position={[0, 0.17, 0]}
                geometry={resources.ironFlangeGeo}
                material={resources.inkMat}
              />
              <mesh
                position={[0, -0.17, 0]}
                geometry={resources.ironFlangeGeo}
                material={resources.ironMat}
                castShadow
              />
              <mesh
                position={[0, -0.17, 0]}
                geometry={resources.ironFlangeGeo}
                material={resources.inkMat}
              />
              <mesh
                position={[-0.44, 0, 0]}
                geometry={resources.ironBandGeo}
                material={resources.ironHazardMat}
              />
              <mesh
                position={[-0.44, 0, 0]}
                geometry={resources.ironBandGeo}
                material={resources.inkThinMat}
              />
              <mesh
                position={[0.44, 0, 0]}
                geometry={resources.ironBandGeo}
                material={resources.ironHazardMat}
              />
              <mesh
                position={[0.44, 0, 0]}
                geometry={resources.ironBandGeo}
                material={resources.inkThinMat}
              />
            </group>
          </group>

          {/* Ground drop marker ring on school courtyard */}
          <mesh
            ref={(el) => {
              markerMeshesRef.current[idx] = el;
            }}
            rotation={[-Math.PI / 2, 0, 0]}
            geometry={resources.markerGeo}
            material={resources.lootMarkerMat}
            visible={false}
          />
        </React.Fragment>
      ))}

      {/* Instanced comic impact/catch sparks */}
      <instancedMesh
        ref={sparkInstRef}
        args={[resources.sparkGeo, resources.sparkMat, MAX_SPARKS]}
        frustumCulled={false}
      />
    </group>
  );
};
