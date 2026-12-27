import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { gameRefs } from '../game/engine/gameRefs';
import { useGameStore } from '../game/store/useGameStore';

const MAX_STICK_RADIUS = 44;
const SPRINT_THRESHOLD = 0.82;

/**
 * 360° Comic-Outline Mobile Touch Controls:
 * Analog thumb joystick (with outer-ring auto-sprint) + tactile Jump button.
 * Writes directly to mutable gameRefs without per-frame React re-renders.
 */
export const TouchControls: React.FC = () => {
  const phase = useGameStore((s) => s.phase);
  const marketOpen = useGameStore((s) => s.marketOpen);
  const touchControlsMode = useGameStore((s) => s.touchControlsMode);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  const stickBaseRef = useRef<HTMLDivElement>(null);
  const stickKnobRef = useRef<HTMLDivElement>(null);
  const jumpBtnRef = useRef<HTMLButtonElement>(null);

  const stickPointerIdRef = useRef<number | null>(null);
  const stickCenterRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const checkTouch = () => {
      const coarse =
        typeof window !== 'undefined' &&
        (window.matchMedia('(pointer: coarse)').matches ||
          'ontouchstart' in window ||
          navigator.maxTouchPoints > 0 ||
          window.innerWidth < 768);
      setIsTouchDevice(coarse);
    };
    checkTouch();
    window.addEventListener('resize', checkTouch);
    return () => window.removeEventListener('resize', checkTouch);
  }, []);

  const showControls =
    touchControlsMode === 'on' ||
    (touchControlsMode === 'auto' && isTouchDevice);

  useEffect(() => {
    if (!showControls || phase !== 'playing' || marketOpen) {
      stickPointerIdRef.current = null;
      gameRefs.touchMoveX = 0;
      gameRefs.touchMoveZ = 0;
      gameRefs.touchSprint = false;
      gameRefs.touchJumpPending = false;
    }
  }, [showControls, phase, marketOpen]);

  if (!showControls || phase !== 'playing' || marketOpen) {
    return null;
  }

  const updateStick = (clientX: number, clientY: number) => {
    const dx = clientX - stickCenterRef.current.x;
    const dy = clientY - stickCenterRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MAX_STICK_RADIUS);
    const angle = Math.atan2(dy, dx);

    const knobX = Math.cos(angle) * clamped;
    const knobY = Math.sin(angle) * clamped;
    const norm = clamped / MAX_STICK_RADIUS;

    gameRefs.touchMoveX = norm > 0.08 ? Math.cos(angle) * norm : 0;
    gameRefs.touchMoveZ = norm > 0.08 ? Math.sin(angle) * norm : 0;
    gameRefs.touchSprint = norm >= SPRINT_THRESHOLD;

    if (stickKnobRef.current) {
      stickKnobRef.current.style.transform = `translate3d(${knobX}px, ${knobY}px, 0)`;
      stickKnobRef.current.style.backgroundColor =
        norm >= SPRINT_THRESHOLD ? '#ffe14d' : '#fff8e4';
    }
  };

  const resetStick = () => {
    stickPointerIdRef.current = null;
    gameRefs.touchMoveX = 0;
    gameRefs.touchMoveZ = 0;
    gameRefs.touchSprint = false;
    if (stickKnobRef.current) {
      stickKnobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
      stickKnobRef.current.style.backgroundColor = '#fff8e4';
    }
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== null) return;
    e.preventDefault();
    const el = stickBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    stickCenterRef.current = {
      x: rect.left + rect.width * 0.5,
      y: rect.top + rect.height * 0.5,
    };
    stickPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointerIdRef.current) return;
    e.preventDefault();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== stickPointerIdRef.current) return;
    e.preventDefault();
    resetStick();
  };

  const handleJumpDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    gameRefs.touchJumpPending = true;
    if (jumpBtnRef.current) {
      jumpBtnRef.current.style.transform = 'translateY(3px) scale(0.94)';
    }
  };

  const handleJumpUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (jumpBtnRef.current) {
      jumpBtnRef.current.style.transform = 'translateY(0) scale(1)';
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between px-5 pb-6">
      {/* Bottom-left: 360° Comic Analog Thumb Joystick */}
      <div
        ref={stickBaseRef}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className="pointer-events-auto relative flex h-32 w-32 touch-none items-center justify-center rounded-full border-[3px] border-[#181822] bg-[#fff8e4]/85 shadow-[5px_5px_0_#181822] select-none"
      >
        <div className="pointer-events-none absolute inset-2.5 rounded-full border-2 border-dashed border-[#181822]/35" />
        <div
          ref={stickKnobRef}
          className="pointer-events-none h-14 w-14 rounded-full border-[3px] border-[#181822] bg-[#fff8e4] shadow-[3px_3px_0_#181822]"
        />
      </div>

      {/* Bottom-right: Tactile Comic Jump Button */}
      <button
        ref={jumpBtnRef}
        type="button"
        onPointerDown={handleJumpDown}
        onPointerUp={handleJumpUp}
        onPointerCancel={handleJumpUp}
        aria-label="Lompat"
        className="pointer-events-auto flex h-20 w-20 touch-none flex-col items-center justify-center rounded-full border-[3px] border-[#181822] bg-[#ff5447] text-white shadow-[5px_5px_0_#181822] transition-transform select-none"
      >
        <ArrowUp className="h-8 w-8 stroke-[3.2]" />
        <span className="text-[10px] leading-none font-black uppercase">
          LOMPAT
        </span>
      </button>
    </div>
  );
};
