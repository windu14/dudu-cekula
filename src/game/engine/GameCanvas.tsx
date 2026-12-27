import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import { createOrchardTextureSet } from '../../assets/proceduralTextures';
import { OrchardWorld } from '../entities/OrchardWorld';
import { PlayerController } from '../entities/PlayerController';
import { gameRefs } from './gameRefs';
import { GraphicsQuality, useGameStore } from '../store/useGameStore';
import { audioEngine } from '../systems/AudioEngine';
import { CameraRig } from '../systems/CameraRig';
import { FruitSpawner } from '../systems/FruitSpawner';

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      rendererStr,
    );
  } catch {
    return false;
  }
}

const RoundClockController: React.FC = () => {
  const phase = useGameStore((s) => s.phase);
  const lastWholeSecondRef = useRef<number>(60);

  useFrame((_, rawDelta) => {
    if (phase !== 'playing') return;
    if (gameRefs.hitstopTimer > 0) return;

    const dt = Math.min(rawDelta, 0.05);
    gameRefs.roundElapsed += dt;
    gameRefs.roundTimeRemaining = Math.max(0, gameRefs.roundTimeRemaining - dt);

    const wholeSec = Math.ceil(gameRefs.roundTimeRemaining);
    if (wholeSec !== lastWholeSecondRef.current) {
      lastWholeSecondRef.current = wholeSec;
      useGameStore.getState().setTimeLeft(wholeSec);

      if (wholeSec > 0 && wholeSec <= 5) {
        audioEngine.playCountdownTick(wholeSec <= 3);
      }
    }

    if (gameRefs.roundTimeRemaining <= 0) {
      useGameStore.getState().finishGame();
    }
  });

  return null;
};

interface ToonSceneProps {
  isSoftwareGl: boolean;
  quality: GraphicsQuality;
}

const ToonScene: React.FC<ToonSceneProps> = ({ isSoftwareGl, quality }) => {
  const { gl, setDpr } = useThree();
  const maxAniso = gl.capabilities.getMaxAnisotropy();

  const desiredAniso =
    quality === 'low' ? 2 : quality === 'medium' ? Math.min(4, maxAniso) : Math.min(8, maxAniso);
  const textures = useMemo(
    () => createOrchardTextureSet(desiredAniso),
    [desiredAniso],
  );

  // Dynamically adjust DPR & shadow map cleanly when user switches Low / Medium / High
  useEffect(() => {
    const devPr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    if (isSoftwareGl || quality === 'low') {
      setDpr(1);
    } else if (quality === 'medium') {
      setDpr(Math.min(devPr, 1.5));
    } else {
      setDpr(Math.min(devPr, 2));
    }
    gl.shadowMap.enabled = !isSoftwareGl && quality !== 'low';
    gl.shadowMap.needsUpdate = true;
  }, [gl, isSoftwareGl, quality, setDpr]);

  useEffect(() => {
    return () => {
      textures.dispose();
    };
  }, [textures]);

  const enableShadows = !isSoftwareGl && quality !== 'low';
  const shadowSize: [number, number] =
    quality === 'high' ? [2048, 2048] : [1024, 1024];
  const enableBloom = !isSoftwareGl && quality === 'high';

  return (
    <>
      {/* Crisp cel-shaded daytime pastel sky horizon */}
      <color attach="background" args={['#b8f0ff']} />
      <fog attach="fog" args={['#d8f7ff', 38, 100]} />

      {/* Crisp bright cartoon key sun light */}
      <directionalLight
        key={`sun-${quality}`}
        position={[12, 22, 14]}
        intensity={2.25}
        color="#fffef5"
        castShadow={enableShadows}
        shadow-mapSize={shadowSize}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
        shadow-camera-near={2}
        shadow-camera-far={60}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />

      {/* Luminous sky-cyan & meadow-green cartoon fill light */}
      <hemisphereLight args={['#a8ecff', '#7ce06c', 1.15]} />

      <Physics gravity={[0, -24, 0]}>
        <OrchardWorld textures={textures} />
        <PlayerController textures={textures} />
      </Physics>

      <FruitSpawner textures={textures} />
      <CameraRig />
      <RoundClockController />

      {enableBloom && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={1.15} intensity={0.28} />
        </EffectComposer>
      )}
    </>
  );
};

export const GameCanvas: React.FC = () => {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const graphicsQuality = useGameStore((s) => s.graphicsQuality);

  const initialDpr: number | [number, number] =
    isSoftwareGl || graphicsQuality === 'low'
      ? 1
      : graphicsQuality === 'medium'
        ? [1, 1.5]
        : [1, 2];

  return (
    <div className="fixed inset-0 h-dvh w-screen touch-none overflow-hidden select-none">
      <Canvas
        shadows={!isSoftwareGl && graphicsQuality !== 'low'}
        dpr={initialDpr}
        camera={{ fov: 45, near: 0.2, far: 160, position: [2, 3.5, 11.4] }}
        gl={{
          antialias: !isSoftwareGl && graphicsQuality !== 'low',
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
      >
        <ToonScene isSoftwareGl={isSoftwareGl} quality={graphicsQuality} />
      </Canvas>
    </div>
  );
};
