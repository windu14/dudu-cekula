import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { AnimationStateName } from '../../assets/assetManifest';
import {
  LoadedMixamoCharacter,
  loadMixamoCharacterBundle,
} from '../../assets/fbxPipeline';
import { OrchardTextureSet } from '../../assets/proceduralTextures';
import { SCHOOL_GROUND_Y, gameRefs } from '../engine/gameRefs';
import { useGameStore } from '../store/useGameStore';
import {
  MountedWearableInstance,
  mountWearableOnCharacter,
} from '../wearables/wearableRigging';

interface PlayerVisualProps {
  textures: OrchardTextureSet;
}

/** Physics airtime for JUMP_VELOCITY=11.8 / GRAVITY=29.0 (~0.814s) */
const EXPECTED_JUMP_AIRTIME = 0.82;

/**
 * Direct Mixamo FBX character visual with:
 * - AnimationMixer state machine (jump timing synchronized to physics airtime)
 * - Live SkinnedMesh & Bone-Socket Wearable Equipment Mounting (DitaMarket items
 *   wrap seamlessly onto the base rig and flex naturally with every animation!)
 */
export const PlayerVisual: React.FC<PlayerVisualProps> = ({ textures }) => {
  const setCharacterReady = useGameStore((s) => s.setCharacterReady);
  const equippedWearables = useGameStore((s) => s.equippedWearables);
  const [fbxBundle, setFbxBundle] = useState<LoadedMixamoCharacter | null>(null);

  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<
    Partial<Record<AnimationStateName, THREE.AnimationAction>>
  >({});
  const currentStateRef = useRef<AnimationStateName | null>(null);
  const fbxWrapperRef = useRef<THREE.Group>(null);
  const shadowRef = useRef<THREE.Mesh>(null);
  const mountedWearablesRef = useRef<Map<string, MountedWearableInstance>>(
    new Map(),
  );
  const squashCurrentRef = useRef(0);

  const shadowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: textures.contactShadowMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.48,
      }),
    [textures.contactShadowMap],
  );

  useEffect(() => {
    return () => {
      shadowMat.dispose();
    };
  }, [shadowMat]);

  useEffect(() => {
    let cancelled = false;
    let loadedBundle: LoadedMixamoCharacter | null = null;

    setCharacterReady(false, null);

    loadMixamoCharacterBundle()
      .then((bundle) => {
        if (cancelled) {
          bundle.dispose();
          return;
        }

        loadedBundle = bundle;
        const mixer = new THREE.AnimationMixer(bundle.rootGroup);
        const actions: Partial<Record<AnimationStateName, THREE.AnimationAction>> =
          {};

        (['idle', 'run', 'jump', 'victory'] as AnimationStateName[]).forEach(
          (key) => {
            const clip = bundle.clips[key];
            if (!clip) return;
            const action = mixer.clipAction(clip);
            if (key === 'jump') {
              action.setLoop(THREE.LoopOnce, 1);
              action.clampWhenFinished = true;
              // Match trimmed jump clip length smoothly to physics airtime
              action.timeScale = THREE.MathUtils.clamp(
                clip.duration / EXPECTED_JUMP_AIRTIME,
                0.95,
                1.65,
              );
            } else {
              action.setLoop(THREE.LoopRepeat, Infinity);
            }
            actions[key] = action;
          },
        );

        mixerRef.current = mixer;
        actionsRef.current = actions;
        currentStateRef.current = null;

        const initialAction =
          actions.idle || actions.run || actions.victory || actions.jump;
        if (initialAction) {
          initialAction.reset().play();
          currentStateRef.current = 'idle';
        }

        setFbxBundle(bundle);
        setCharacterReady(true, null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to load Mixamo FBX character assets.';
        setCharacterReady(false, message);
      });

    return () => {
      cancelled = true;
      mountedWearablesRef.current.forEach((inst) => inst.dispose());
      mountedWearablesRef.current.clear();
      if (mixerRef.current) {
        mixerRef.current.stopAllAction();
        mixerRef.current = null;
      }
      actionsRef.current = {};
      currentStateRef.current = null;
      if (loadedBundle) {
        loadedBundle.dispose();
      }
    };
  }, [setCharacterReady]);

  // Dynamically mount / unmount equipped DitaMarket wearables onto the live Mixamo rig
  useEffect(() => {
    if (!fbxBundle) return;

    const desiredIds = new Set(
      Object.values(equippedWearables).filter(
        (id): id is string => typeof id === 'string' && id.length > 0,
      ),
    );

    // Unmount removed wearables cleanly
    mountedWearablesRef.current.forEach((inst, id) => {
      if (!desiredIds.has(id)) {
        inst.dispose();
        mountedWearablesRef.current.delete(id);
      }
    });

    // Mount newly equipped wearables directly onto skeleton / bones
    desiredIds.forEach((id) => {
      if (mountedWearablesRef.current.has(id)) return;
      const mounted = mountWearableOnCharacter(fbxBundle.rootGroup, id);
      if (mounted) {
        mountedWearablesRef.current.set(id, mounted);
      }
    });
  }, [fbxBundle, equippedWearables]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    // Update grounded contact shadow directly beneath feet on schoolyard paving
    if (shadowRef.current) {
      const height = Math.max(0, gameRefs.playerPosition.y - SCHOOL_GROUND_Y);
      const s = THREE.MathUtils.clamp(1.22 - height * 0.14, 0.48, 1.22);
      shadowRef.current.scale.set(s, s, 1);
      shadowRef.current.position.y = -height + 0.025;
      shadowMat.opacity = THREE.MathUtils.clamp(0.48 - height * 0.08, 0.14, 0.48);
    }

    const mixer = mixerRef.current;
    if (!mixer || !fbxBundle) return;

    const desiredState = gameRefs.playerAnimState;
    const actions = actionsRef.current;

    if (desiredState !== currentStateRef.current) {
      const nextAction =
        actions[desiredState] || actions.idle || actions.run || actions.victory;
      const prevAction = currentStateRef.current
        ? actions[currentStateRef.current]
        : null;

      if (nextAction && nextAction !== prevAction) {
        const fadeDuration =
          desiredState === 'jump'
            ? 0.055
            : currentStateRef.current === 'jump'
              ? 0.13
              : desiredState === 'victory'
                ? 0.22
                : 0.14;

        nextAction.reset();
        nextAction.enabled = true;
        nextAction.setEffectiveWeight(1);

        if (prevAction) {
          prevAction.crossFadeTo(nextAction, fadeDuration, true);
        } else {
          nextAction.fadeIn(fadeDuration);
        }
        nextAction.play();
      }
      currentStateRef.current = desiredState;
    }

    if (desiredState === 'run' && actions.run) {
      const speedScale = THREE.MathUtils.clamp(
        0.78 + gameRefs.playerSpeedRatio * 0.42,
        0.78,
        1.35,
      );
      actions.run.timeScale = speedScale;
    }

    mixer.update(dt);

    // Subtle tactile catch / jump squash-and-stretch impulse
    if (fbxWrapperRef.current) {
      if (Math.abs(gameRefs.squashImpulse) > 0.001) {
        squashCurrentRef.current = THREE.MathUtils.damp(
          squashCurrentRef.current,
          gameRefs.squashImpulse,
          18,
          dt,
        );
        gameRefs.squashImpulse = THREE.MathUtils.damp(
          gameRefs.squashImpulse,
          0,
          10,
          dt,
        );
      } else {
        squashCurrentRef.current = THREE.MathUtils.damp(
          squashCurrentRef.current,
          0,
          12,
          dt,
        );
      }
      const sq = squashCurrentRef.current;
      fbxWrapperRef.current.scale.set(
        1 - sq * 0.065,
        1 + sq * 0.11,
        1 - sq * 0.065,
      );
    }
  });

  if (!fbxBundle) {
    return null;
  }

  return (
    <group name="MixamoPlayerVisual">
      <mesh
        ref={shadowRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.025, 0]}
        material={shadowMat}
      >
        <planeGeometry args={[1.35, 1.35]} />
      </mesh>
      <group ref={fbxWrapperRef}>
        <primitive object={fbxBundle.rootGroup} />
      </group>
    </group>
  );
};
