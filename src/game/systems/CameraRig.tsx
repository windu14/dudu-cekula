import React, { useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { PLAYER_SPAWN, gameRefs } from '../engine/gameRefs';
import { useGameStore } from '../store/useGameStore';

// Pre-allocated scratch vectors (zero GC inside useFrame)
const _desiredPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();

/**
 * Full 3D 3rd-Person Follow Camera for exploring the schoolyard (`sekolah.glb`),
 * with responsive portrait adaptation, trauma shake on Iron hits,
 * and unobstructed victory dance framing.
 */
export const CameraRig: React.FC = () => {
  const { camera, size } = useThree();
  const phase = useGameStore((s) => s.phase);

  const currentLookRef = useRef(
    new THREE.Vector3(PLAYER_SPAWN.x, 1.5, PLAYER_SPAWN.z - 0.8),
  );
  const orbitAngleRef = useRef(0);
  const shakeTimeRef = useRef(0);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    shakeTimeRef.current += dt;

    const aspect = size.width / Math.max(1, size.height);
    const portraitFactor =
      aspect < 0.9 ? THREE.MathUtils.clamp((0.9 - aspect) / 0.45, 0, 1) : 0;

    const perspCam = camera as THREE.PerspectiveCamera;
    if (perspCam.isPerspectiveCamera) {
      const targetFov = THREE.MathUtils.lerp(45, 55, portraitFactor);
      if (Math.abs(perspCam.fov - targetFov) > 0.05) {
        perspCam.fov = THREE.MathUtils.damp(perspCam.fov, targetFov, 8, dt);
        perspCam.updateProjectionMatrix();
      }
    }

    const px = gameRefs.playerPosition.x;
    const py = gameRefs.playerPosition.y;
    const pz = gameRefs.playerPosition.z;

    if (phase === 'menu') {
      // Hero framing of character in front of school building & red-white flagpole
      orbitAngleRef.current += dt * 0.24;
      const swayX = Math.sin(orbitAngleRef.current) * 1.1;
      const distZ = THREE.MathUtils.lerp(5.8, 7.6, portraitFactor);
      _desiredPos.set(px + swayX, py + 2.35, pz + distZ);
      _desiredLook.set(px, py + 1.55, pz - 1.2);
    } else if (phase === 'finished') {
      // Full-body victory dance framing (offset right on desktop so left-center stage is 100% open!)
      orbitAngleRef.current += dt * 0.55;
      const sway = Math.sin(orbitAngleRef.current) * 0.28;
      const dist = THREE.MathUtils.lerp(4.4, 5.4, portraitFactor);
      const desktopRightOffset = THREE.MathUtils.lerp(0.82, 0, portraitFactor);
      _desiredPos.set(
        px + desktopRightOffset + Math.sin(sway) * dist,
        py + 1.65,
        pz + Math.cos(sway) * dist,
      );
      _desiredLook.set(px + desktopRightOffset, py + 0.96, pz);
    } else {
      // Smooth 3rd-person angled follow camera across the full 3D schoolyard
      const followBack = THREE.MathUtils.lerp(7.8, 10.2, portraitFactor);
      const followUp = THREE.MathUtils.lerp(5.6, 7.2, portraitFactor);
      const camX = THREE.MathUtils.clamp(px * 0.85 + 0.25, -10.5, 11.2);
      const camZ = THREE.MathUtils.clamp(pz + followBack, 5.5, 17.5);
      _desiredPos.set(camX, py + followUp, camZ);
      _desiredLook.set(px, py + 1.2, pz - 0.65);
    }

    const posLambda = phase === 'finished' ? 4.8 : phase === 'menu' ? 3.5 : 6.4;
    const lookLambda = phase === 'finished' ? 5.8 : 8.5;

    camera.position.lerp(_desiredPos, 1 - Math.exp(-posLambda * dt));
    currentLookRef.current.lerp(_desiredLook, 1 - Math.exp(-lookLambda * dt));

    if (gameRefs.cameraTrauma > 0.002) {
      const shake = gameRefs.cameraTrauma * gameRefs.cameraTrauma * 0.4;
      const st = shakeTimeRef.current * 48;
      camera.position.x += Math.sin(st) * shake;
      camera.position.y += Math.cos(st * 1.41) * shake * 0.78;
      gameRefs.cameraTrauma = Math.max(0, gameRefs.cameraTrauma - dt * 1.9);
    }

    camera.lookAt(currentLookRef.current);
  });

  return null;
};
