import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  CapsuleCollider,
  RapierRigidBody,
  RigidBody,
} from '@react-three/rapier';
import { OrchardTextureSet } from '../../assets/proceduralTextures';
import {
  PLAYER_SPAWN,
  SCHOOL_GROUND_Y,
  constrainToSchoolyard,
  enqueueDustBurst,
  gameRefs,
} from '../engine/gameRefs';
import { useGameStore } from '../store/useGameStore';
import { audioEngine } from '../systems/AudioEngine';
import { PlayerVisual } from './PlayerVisual';

interface PlayerControllerProps {
  textures: OrchardTextureSet;
}

const MOVE_SPEED = 7.6;
const SPRINT_MULTIPLIER = 1.4;
const GRAVITY = 29.0;
const JUMP_VELOCITY = 11.8;
const COYOTE_TIME = 0.12;
const JUMP_BUFFER_TIME = 0.12;
const PLAYER_RADIUS = 0.42;

function shortestAngleDelta(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Full 3D Free-Roam Character Controller (WASD / Arrow keys + 360° mobile joystick + Jump + Sprint),
 * cleanly constrained inside the school courtyard ("Halaman Sekolah") of sekolah.glb.
 */
export const PlayerController: React.FC<PlayerControllerProps> = ({
  textures,
}) => {
  const phase = useGameStore((s) => s.phase);
  const roundId = useGameStore((s) => s.roundId);

  const bodyRef = useRef<RapierRigidBody>(null);
  const visualGroupRef = useRef<THREE.Group>(null);

  const keysRef = useRef({
    forward: false,
    backward: false,
    left: false,
    right: false,
    sprint: false,
  });
  const jumpBufferRef = useRef(0);
  const coyoteTimerRef = useRef(0);
  const verticalVelRef = useRef(0);
  const horizVelXRef = useRef(0);
  const horizVelZRef = useRef(0);
  const groundedRef = useRef(true);
  const dustCooldownRef = useRef(0);
  const gamepadJumpWasDownRef = useRef(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          keysRef.current.forward = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          keysRef.current.backward = true;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          keysRef.current.left = true;
          break;
        case 'KeyD':
        case 'ArrowRight':
          keysRef.current.right = true;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          keysRef.current.sprint = true;
          break;
        case 'Space':
          e.preventDefault();
          if (!e.repeat) {
            jumpBufferRef.current = JUMP_BUFFER_TIME;
          }
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          keysRef.current.forward = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          keysRef.current.backward = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          keysRef.current.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          keysRef.current.right = false;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          keysRef.current.sprint = false;
          break;
      }
    };

    const clearKeys = () => {
      keysRef.current.forward = false;
      keysRef.current.backward = false;
      keysRef.current.left = false;
      keysRef.current.right = false;
      keysRef.current.sprint = false;
      jumpBufferRef.current = 0;
      gameRefs.touchMoveX = 0;
      gameRefs.touchMoveZ = 0;
      gameRefs.touchSprint = false;
      gameRefs.touchJumpPending = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
    };
  }, []);

  useEffect(() => {
    if (phase === 'playing' && bodyRef.current) {
      bodyRef.current.setTranslation(
        { x: PLAYER_SPAWN.x, y: SCHOOL_GROUND_Y, z: PLAYER_SPAWN.z },
        true,
      );
      bodyRef.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
      horizVelXRef.current = 0;
      horizVelZRef.current = 0;
      verticalVelRef.current = 0;
      groundedRef.current = true;
      gameRefs.knockbackX = 0;
      gameRefs.knockbackZ = 0;
      gameRefs.playerPosition.set(PLAYER_SPAWN.x, SCHOOL_GROUND_Y, PLAYER_SPAWN.z);
      gameRefs.playerVelocity.set(0, 0, 0);
      gameRefs.playerYaw = 0;
      gameRefs.playerAnimState = 'idle';
    }
  }, [phase, roundId]);

  useFrame((_, rawDelta) => {
    const body = bodyRef.current;
    if (!body) return;

    if (gameRefs.hitstopTimer > 0) {
      gameRefs.hitstopTimer = Math.max(0, gameRefs.hitstopTimer - rawDelta);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      return;
    }

    const dt = Math.min(rawDelta, 0.05);
    const tPos = body.translation();

    // Menu or Finished: smoothly settle on courtyard floor and face camera for showcase / victory dance
    if (phase !== 'playing') {
      horizVelXRef.current = THREE.MathUtils.damp(horizVelXRef.current, 0, 10, dt);
      horizVelZRef.current = THREE.MathUtils.damp(horizVelZRef.current, 0, 10, dt);
      gameRefs.knockbackX = 0;
      gameRefs.knockbackZ = 0;
      gameRefs.touchJumpPending = false;
      gamepadJumpWasDownRef.current = false;

      if (tPos.y > SCHOOL_GROUND_Y + 0.02 || verticalVelRef.current > 0) {
        verticalVelRef.current -= GRAVITY * dt;
      } else {
        verticalVelRef.current = 0;
        if (Math.abs(tPos.y - SCHOOL_GROUND_Y) > 0.004) {
          body.setTranslation({ x: tPos.x, y: SCHOOL_GROUND_Y, z: tPos.z }, true);
        }
      }

      body.setLinvel(
        {
          x: horizVelXRef.current,
          y: verticalVelRef.current,
          z: horizVelZRef.current,
        },
        true,
      );

      gameRefs.playerYaw +=
        shortestAngleDelta(gameRefs.playerYaw, 0) * (1 - Math.exp(-8 * dt));

      const afterPos = body.translation();
      gameRefs.playerPosition.set(
        afterPos.x,
        Math.max(SCHOOL_GROUND_Y, afterPos.y),
        afterPos.z,
      );
      gameRefs.playerVelocity.set(
        horizVelXRef.current,
        verticalVelRef.current,
        horizVelZRef.current,
      );
      gameRefs.playerGrounded = afterPos.y <= SCHOOL_GROUND_Y + 0.06;
      gameRefs.playerSprinting = false;
      gameRefs.playerSpeedRatio = 0;
      gameRefs.playerAnimState = phase === 'finished' ? 'victory' : 'idle';

      if (visualGroupRef.current) {
        visualGroupRef.current.rotation.y = gameRefs.playerYaw;
      }
      return;
    }

    // Consume pending mobile Jump tap
    if (gameRefs.touchJumpPending) {
      jumpBufferRef.current = JUMP_BUFFER_TIME;
      gameRefs.touchJumpPending = false;
    }

    // Poll HTML5 Gamepad controller (Xbox / PlayStation / DualSense / Generic USB & Bluetooth)
    let gpX = 0;
    let gpZ = 0;
    let gpSprint = false;
    let gpJumpPressed = false;
    if (typeof navigator !== 'undefined' && navigator.getGamepads) {
      const pads = navigator.getGamepads();
      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i];
        if (!pad || !pad.connected) continue;
        const ax0 = pad.axes[0] ?? 0;
        const ax1 = pad.axes[1] ?? 0;
        if (Math.abs(ax0) > 0.18) gpX = ax0;
        if (Math.abs(ax1) > 0.18) gpZ = ax1;

        // D-Pad fallback (Standard Gamepad mapping: 12=Up, 13=Down, 14=Left, 15=Right)
        if (pad.buttons[14]?.pressed) gpX = -1;
        if (pad.buttons[15]?.pressed) gpX = 1;
        if (pad.buttons[12]?.pressed) gpZ = -1;
        if (pad.buttons[13]?.pressed) gpZ = 1;

        // Button 0 (A / Cross) = Jump
        if (pad.buttons[0]?.pressed) gpJumpPressed = true;

        // B/Circle, X/Square, LB/L1, RB/R1, LT/L2, RT/R2 = Sprint
        if (
          pad.buttons[1]?.pressed ||
          pad.buttons[2]?.pressed ||
          pad.buttons[4]?.pressed ||
          pad.buttons[5]?.pressed ||
          pad.buttons[6]?.pressed ||
          pad.buttons[7]?.pressed
        ) {
          gpSprint = true;
        }
        break;
      }
    }

    if (gpJumpPressed && !gamepadJumpWasDownRef.current) {
      jumpBufferRef.current = JUMP_BUFFER_TIME;
    }
    gamepadJumpWasDownRef.current = gpJumpPressed;

    // Full 3D Horizontal Input (WASD/Arrows, HTML5 Gamepad, or 360° Mobile Thumb Joystick)
    const kbX = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
    const kbZ = (keysRef.current.backward ? 1 : 0) - (keysRef.current.forward ? 1 : 0);

    const hasKb = kbX !== 0 || kbZ !== 0;
    const hasGp = Math.abs(gpX) > 0.01 || Math.abs(gpZ) > 0.01;
    let inX = hasKb ? kbX : hasGp ? gpX : gameRefs.touchMoveX;
    let inZ = hasKb ? kbZ : hasGp ? gpZ : gameRefs.touchMoveZ;
    const inputMag = Math.hypot(inX, inZ);
    if (inputMag > 1) {
      inX /= inputMag;
      inZ /= inputMag;
    }

    const hasMoveInput = inputMag > 0.06;
    const isSprinting =
      hasMoveInput &&
      (keysRef.current.sprint || gameRefs.touchSprint || gpSprint);

    const speed = MOVE_SPEED * (isSprinting ? SPRINT_MULTIPLIER : 1.0);
    const targetVx = hasMoveInput ? inX * speed : 0;
    const targetVz = hasMoveInput ? inZ * speed : 0;

    const dampLambda = hasMoveInput ? 15 : 11;
    horizVelXRef.current = THREE.MathUtils.damp(
      horizVelXRef.current,
      targetVx,
      dampLambda,
      dt,
    );
    horizVelZRef.current = THREE.MathUtils.damp(
      horizVelZRef.current,
      targetVz,
      dampLambda,
      dt,
    );

    // Smoothly decay 3D Iron knockback
    gameRefs.knockbackX = THREE.MathUtils.damp(gameRefs.knockbackX, 0, 8.5, dt);
    gameRefs.knockbackZ = THREE.MathUtils.damp(gameRefs.knockbackZ, 0, 8.5, dt);

    const totalVx = horizVelXRef.current + gameRefs.knockbackX;
    const totalVz = horizVelZRef.current + gameRefs.knockbackZ;

    // Grounded check, coyote time, and jump buffering
    const wasGrounded = groundedRef.current;
    const isNearGround =
      tPos.y <= SCHOOL_GROUND_Y + 0.05 && verticalVelRef.current <= 0.1;
    groundedRef.current = isNearGround;

    if (isNearGround) {
      coyoteTimerRef.current = COYOTE_TIME;
      if (!wasGrounded) {
        gameRefs.squashImpulse = -0.32;
        audioEngine.playLand();
        enqueueDustBurst(tPos.x, SCHOOL_GROUND_Y + 0.04, tPos.z, 5, 0.9, '#ffffff');
      }
      if (verticalVelRef.current < 0) {
        verticalVelRef.current = 0;
      }
    } else {
      coyoteTimerRef.current = Math.max(0, coyoteTimerRef.current - dt);
    }

    if (jumpBufferRef.current > 0) {
      jumpBufferRef.current = Math.max(0, jumpBufferRef.current - dt);
      if (coyoteTimerRef.current > 0) {
        verticalVelRef.current = JUMP_VELOCITY;
        groundedRef.current = false;
        coyoteTimerRef.current = 0;
        jumpBufferRef.current = 0;
        gameRefs.squashImpulse = 0.36;
        audioEngine.playJump();
        enqueueDustBurst(tPos.x, SCHOOL_GROUND_Y + 0.06, tPos.z, 6, 1.0, '#ffffff');
      }
    }

    if (!groundedRef.current || verticalVelRef.current > 0) {
      verticalVelRef.current -= GRAVITY * dt;
    }

    // Constrain movement strictly to the School Courtyard ("Halaman Sekolah") & solid obstacles
    const nextX = tPos.x + totalVx * dt;
    const nextZ = tPos.z + totalVz * dt;
    const resolved = constrainToSchoolyard(nextX, nextZ, PLAYER_RADIUS);

    if (resolved.hitBoundary) {
      const clampedY = Math.max(SCHOOL_GROUND_Y, tPos.y);
      body.setTranslation({ x: resolved.x, y: clampedY, z: resolved.z }, true);
      if (Math.abs(resolved.x - nextX) > 0.001) {
        horizVelXRef.current *= 0.25;
        gameRefs.knockbackX *= 0.2;
      }
      if (Math.abs(resolved.z - nextZ) > 0.001) {
        horizVelZRef.current *= 0.25;
        gameRefs.knockbackZ *= 0.2;
      }
    } else if (tPos.y < SCHOOL_GROUND_Y) {
      body.setTranslation({ x: tPos.x, y: SCHOOL_GROUND_Y, z: tPos.z }, true);
    }

    body.setLinvel(
      {
        x: horizVelXRef.current + gameRefs.knockbackX,
        y: verticalVelRef.current,
        z: horizVelZRef.current + gameRefs.knockbackZ,
      },
      true,
    );

    // Smooth 360° yaw rotation toward movement direction
    const speedMag = Math.hypot(horizVelXRef.current, horizVelZRef.current);
    if (speedMag > 0.45) {
      const desiredYaw = Math.atan2(horizVelXRef.current, horizVelZRef.current);
      gameRefs.playerYaw +=
        shortestAngleDelta(gameRefs.playerYaw, desiredYaw) *
        (1 - Math.exp(-14 * dt));
    }

    // Sprint dust puffs
    dustCooldownRef.current = Math.max(0, dustCooldownRef.current - dt);
    if (isSprinting && groundedRef.current && dustCooldownRef.current <= 0) {
      enqueueDustBurst(tPos.x, SCHOOL_GROUND_Y + 0.05, tPos.z, 2, 0.72, '#ffffff');
      dustCooldownRef.current = 0.13;
    }

    const finalPos = body.translation();
    gameRefs.playerPosition.set(
      finalPos.x,
      Math.max(SCHOOL_GROUND_Y, finalPos.y),
      finalPos.z,
    );
    gameRefs.playerVelocity.set(
      horizVelXRef.current,
      verticalVelRef.current,
      horizVelZRef.current,
    );
    gameRefs.playerGrounded = groundedRef.current;
    gameRefs.playerSprinting = isSprinting;
    gameRefs.playerSpeedRatio = speedMag / MOVE_SPEED;

    if (!groundedRef.current || verticalVelRef.current > 0.5) {
      gameRefs.playerAnimState = 'jump';
    } else if (speedMag > 0.55) {
      gameRefs.playerAnimState = 'run';
    } else {
      gameRefs.playerAnimState = 'idle';
    }

    if (visualGroupRef.current) {
      visualGroupRef.current.rotation.y = gameRefs.playerYaw;
    }
  });

  return (
    <RigidBody
      ref={bodyRef}
      type="dynamic"
      colliders={false}
      position={[PLAYER_SPAWN.x, SCHOOL_GROUND_Y, PLAYER_SPAWN.z]}
      enabledRotations={[false, false, false]}
      gravityScale={0}
      mass={1}
      name="PlayerRigidBody"
    >
      <CapsuleCollider args={[0.45, 0.38]} position={[0, 0.85, 0]} />
      <group ref={visualGroupRef}>
        <PlayerVisual textures={textures} />
      </group>
    </RigidBody>
  );
};
