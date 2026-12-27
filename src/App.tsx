import React from 'react';
import { GameCanvas } from './game/engine/GameCanvas';
import { GameHUD } from './ui/GameHUD';

export default function App() {
  return (
    <main className="relative h-dvh w-screen touch-none overflow-hidden bg-[#8fd3ff] select-none">
      <GameCanvas />
      <GameHUD />
    </main>
  );
}
