import React, { useEffect, useState } from 'react';
import {
  Apple,
  BookOpen,
  Coins,
  Flame,
  Gamepad2,
  Hammer,
  Package,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  Sparkles,
  Store,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  calculateLootValue,
  formatRupiah,
  ROUND_DURATION_SECONDS,
  useGameStore,
  type GraphicsQuality,
  type TouchControlsMode,
} from '../game/store/useGameStore';
import { DitaMarketModal } from './DitaMarketModal';
import { TouchControls } from './TouchControls';

const ComicLogoBadge: React.FC = () => (
  <svg
    viewBox="0 0 88 88"
    className="h-14 w-14 shrink-0 drop-shadow-[3px_3px_0_#181822] sm:h-16 sm:w-16"
    aria-hidden="true"
  >
    <rect
      x="6"
      y="6"
      width="76"
      height="76"
      rx="20"
      fill="#ffe14d"
      stroke="#181822"
      strokeWidth="5"
    />
    {/* Book */}
    <rect
      x="18"
      y="30"
      width="24"
      height="32"
      rx="4"
      fill="#2d7ff9"
      stroke="#181822"
      strokeWidth="4"
    />
    <line x1="25" y1="30" x2="25" y2="62" stroke="#181822" strokeWidth="3.5" />
    {/* Fruit */}
    <circle
      cx="55"
      cy="51"
      r="16"
      fill="#ff5447"
      stroke="#181822"
      strokeWidth="4"
    />
    <path
      d="M55 35 C58 26, 68 24, 70 30 C64 34, 59 35, 55 35 Z"
      fill="#4de077"
      stroke="#181822"
      strokeWidth="3.5"
      strokeLinejoin="round"
    />
    {/* Comic shine */}
    <ellipse cx="49" cy="45" rx="3.5" ry="5.5" fill="#ffffff" />
  </svg>
);

export const GameHUD: React.FC = () => {
  const phase = useGameStore((s) => s.phase);
  const characterReady = useGameStore((s) => s.characterReady);
  const characterLoadError = useGameStore((s) => s.characterLoadError);
  const worldReady = useGameStore((s) => s.worldReady);
  const worldLoadError = useGameStore((s) => s.worldLoadError);
  const allReady = characterReady && worldReady;
  const loadError = characterLoadError || worldLoadError;
  const score = useGameStore((s) => s.score);
  const highScore = useGameStore((s) => s.highScore);
  const isNewBest = useGameStore((s) => s.isNewBest);
  const combo = useGameStore((s) => s.combo);
  const maxCombo = useGameStore((s) => s.maxCombo);
  const timeLeft = useGameStore((s) => s.timeLeft);
  const roundLoot = useGameStore((s) => s.roundLoot);
  const pendingLoot = useGameStore((s) => s.pendingLoot);
  const money = useGameStore((s) => s.money);
  const equippedDitaShirt = useGameStore((s) => s.equippedDitaShirt);
  const audioMuted = useGameStore((s) => s.audioMuted);
  const graphicsQuality = useGameStore((s) => s.graphicsQuality);
  const touchControlsMode = useGameStore((s) => s.touchControlsMode);
  const lastPopup = useGameStore((s) => s.lastPopup);

  const startGame = useGameStore((s) => s.startGame);
  const returnToMenu = useGameStore((s) => s.returnToMenu);
  const setMarketOpen = useGameStore((s) => s.setMarketOpen);
  const exchangePendingLoot = useGameStore((s) => s.exchangePendingLoot);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const setGraphicsQuality = useGameStore((s) => s.setGraphicsQuality);
  const setTouchControlsMode = useGameStore((s) => s.setTouchControlsMode);

  const [visiblePopupId, setVisiblePopupId] = useState<number | null>(null);
  const [exchangedToast, setExchangedToast] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    if (!lastPopup) return;
    setVisiblePopupId(lastPopup.id);
    const timer = window.setTimeout(() => {
      setVisiblePopupId((curr) => (curr === lastPopup.id ? null : curr));
    }, 800);
    return () => window.clearTimeout(timer);
  }, [lastPopup]);

  useEffect(() => {
    if (!exchangedToast) return;
    const timer = window.setTimeout(() => setExchangedToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [exchangedToast]);

  const timeProgress = Math.max(
    0,
    Math.min(100, (timeLeft / ROUND_DURATION_SECONDS) * 100),
  );
  const isUrgent = phase === 'playing' && timeLeft <= 10;
  const pendingCount = pendingLoot.book + pendingLoot.can + pendingLoot.fruit;
  const pendingValue = calculateLootValue(pendingLoot);

  const handleQuickExchange = () => {
    const earned = exchangePendingLoot();
    if (earned > 0) {
      setExchangedToast(`+${formatRupiah(earned)} masuk dompet!`);
    }
  };

  const popupToneClass =
    lastPopup?.tone === 'iron'
      ? 'bg-[#ff4b4b] text-white'
      : lastPopup?.tone === 'can'
        ? 'bg-[#ffe14d] text-[#181822]'
        : lastPopup?.tone === 'book'
          ? 'bg-[#60a5fa] text-[#181822]'
          : 'bg-[#4de077] text-[#181822]';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Startup Mixamo FBX + Sekolah GLB Loading Overlay */}
      {!allReady && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#74ceff] px-6 text-center">
          <div className="mb-5 flex items-center gap-3">
            <ComicLogoBadge />
            <div className="text-left">
              <h1 className="font-display text-3xl leading-none font-bold tracking-tight text-white [text-shadow:3px_3px_0_#181822] sm:text-4xl">
                ORCHARD
              </h1>
              <p className="font-display text-2xl leading-none font-bold tracking-tight text-[#ffe14d] [text-shadow:3px_3px_0_#181822] sm:text-3xl">
                RUSH 3D
              </p>
            </div>
          </div>

          {loadError ? (
            <div className="max-w-md rounded-2xl border-[3px] border-[#181822] bg-[#ff5447] px-5 py-4 text-white shadow-[5px_5px_0_#181822]">
              <div className="font-display text-lg font-bold">
                Gagal Memuat Aset 3D
              </div>
              <p className="mt-1 text-xs font-semibold text-[#fff3e6]">
                {loadError}
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl border-[3px] border-[#181822] bg-[#fff8e4] px-5 py-3 text-[#181822] shadow-[5px_5px_0_#181822]">
              <div className="h-5 w-5 animate-spin rounded-full border-[3px] border-[#181822] border-t-[#ff5447]" />
              <span className="text-sm font-extrabold tracking-wide">
                Menyiapkan Karakter &amp; Halaman Sekolah...
              </span>
            </div>
          )}
        </div>
      )}

      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Score + Live Haul (Playing) OR Best & Wallet (Menu/Finished) */}
        {phase === 'playing' ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2.5 rounded-2xl border-[3px] border-[#181822] bg-[#fff8e4] px-3.5 py-2 shadow-[4px_4px_0_#181822]">
              <div>
                <div className="text-[10px] font-black tracking-wider text-[#5b6275] uppercase">
                  Skor
                </div>
                <div className="font-display text-2xl leading-none font-bold text-[#181822] tabular-nums sm:text-3xl">
                  {score}
                </div>
              </div>

              {combo >= 2 && (
                <div className="flex items-center gap-1 rounded-xl border-2 border-[#181822] bg-[#ffe14d] px-2.5 py-1 text-xs font-black text-[#181822] shadow-[2px_2px_0_#181822]">
                  <Flame className="h-3.5 w-3.5 text-[#ff5447]" />
                  x{combo}
                </div>
              )}
            </div>

            {/* Live Round Loot Counters */}
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1 rounded-xl border-2 border-[#181822] bg-[#dbeafe] px-2 py-0.5 text-[11px] font-black text-[#181822] shadow-[2px_2px_0_#181822]">
                <BookOpen className="h-3.5 w-3.5 text-[#2563eb]" />
                <span className="tabular-nums">{roundLoot.book}</span>
              </div>
              <div className="flex items-center gap-1 rounded-xl border-2 border-[#181822] bg-[#fee2e2] px-2 py-0.5 text-[11px] font-black text-[#181822] shadow-[2px_2px_0_#181822]">
                <Package className="h-3.5 w-3.5 text-[#dc2626]" />
                <span className="tabular-nums">{roundLoot.can}</span>
              </div>
              <div className="flex items-center gap-1 rounded-xl border-2 border-[#181822] bg-[#ffedd5] px-2 py-0.5 text-[11px] font-black text-[#181822] shadow-[2px_2px_0_#181822]">
                <Apple className="h-3.5 w-3.5 text-[#ea580c]" />
                <span className="tabular-nums">{roundLoot.fruit}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {highScore > 0 && (
              <div className="flex items-center gap-1.5 rounded-2xl border-[3px] border-[#181822] bg-[#fff8e4] px-3 py-1.5 text-xs font-black text-[#181822] shadow-[3px_3px_0_#181822] sm:text-sm">
                <Trophy className="h-4 w-4 text-[#f59e0b]" />
                <span className="tabular-nums">Rekor {highScore}</span>
              </div>
            )}

            <div className="flex items-center gap-1.5 rounded-2xl border-[3px] border-[#181822] bg-[#ffe14d] px-3 py-1.5 text-xs font-black text-[#181822] shadow-[3px_3px_0_#181822] sm:text-sm">
              <Coins className="h-4 w-4 text-[#b45309]" />
              <span className="tabular-nums">{formatRupiah(money)}</span>
            </div>
          </div>
        )}

        {/* Top-Center: Round Timer (Playing) */}
        {phase === 'playing' && (
          <div className="flex flex-col items-center gap-1.5">
            <div
              className={`flex min-w-[116px] flex-col items-center rounded-2xl border-[3px] border-[#181822] px-4 py-1.5 shadow-[4px_4px_0_#181822] sm:min-w-[144px] ${
                isUrgent ? 'bg-[#ff5447] text-white' : 'bg-[#fff8e4] text-[#181822]'
              }`}
            >
              <div className="flex items-baseline gap-1">
                <span className="font-display text-2xl leading-none font-bold tabular-nums sm:text-3xl">
                  {timeLeft}
                </span>
                <span className="text-[11px] font-black uppercase">dtk</span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full border-2 border-[#181822] bg-white">
                <div
                  className={`h-full transition-all duration-300 ${
                    isUrgent ? 'bg-[#ffe14d]' : 'bg-[#4de077]'
                  }`}
                  style={{ width: `${timeProgress}%` }}
                />
              </div>
            </div>

            {equippedDitaShirt && (
              <div className="flex items-center gap-1 rounded-xl border-2 border-[#181822] bg-[#2ad1c9] px-2.5 py-0.5 text-[10px] font-black text-[#181822] shadow-[2px_2px_0_#181822]">
                <Sparkles className="h-3 w-3" />
                DITA STYLE ★
              </div>
            )}
          </div>
        )}

        {/* Top-Right: DitaMarket shortcut + Settings + Audio Toggle */}
        <div className="pointer-events-auto relative flex items-center gap-2">
          {phase !== 'playing' && (
            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                setMarketOpen(true);
              }}
              className="relative flex cursor-pointer items-center gap-1.5 rounded-2xl border-[3px] border-[#181822] bg-[#2ad1c9] px-3 py-2 text-xs font-black text-[#181822] shadow-[4px_4px_0_#181822] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 sm:px-3.5 sm:text-sm"
            >
              <Store className="h-4 w-4 stroke-[2.6]" />
              <span>DitaMarket</span>
              {pendingCount > 0 && (
                <span className="ml-0.5 rounded-lg border-2 border-[#181822] bg-[#ff5447] px-1.5 py-0.2 text-[10px] font-black text-white">
                  {pendingCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-label="Pengaturan Grafik dan Kontrol"
            className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl border-[3px] border-[#181822] shadow-[4px_4px_0_#181822] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 ${
              settingsOpen
                ? 'bg-[#ffe14d] text-[#181822]'
                : 'bg-[#fff8e4] text-[#181822]'
            }`}
          >
            <Settings className="h-5 w-5 stroke-[2.6]" />
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={audioMuted ? 'Nyalakan suara' : 'Matikan suara'}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl border-[3px] border-[#181822] bg-[#fff8e4] text-[#181822] shadow-[4px_4px_0_#181822] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
          >
            {audioMuted ? (
              <VolumeX className="h-5 w-5 stroke-[2.6]" />
            ) : (
              <Volume2 className="h-5 w-5 stroke-[2.6]" />
            )}
          </button>

          {/* Settings Popover (Graphics Quality + Touch Controls) */}
          {settingsOpen && (
            <div className="absolute top-12 right-0 z-50 w-72 rounded-2xl border-[3px] border-[#181822] bg-[#fff8e4] p-3.5 text-[#181822] shadow-[6px_6px_0_#181822] sm:w-80">
              <div className="flex items-center justify-between border-b-2 border-[#181822]/15 pb-2">
                <span className="font-display text-base font-bold tracking-tight">
                  Pengaturan Game
                </span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="Tutup pengaturan"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border-2 border-[#181822] bg-white hover:bg-[#fee2e2]"
                >
                  <X className="h-4 w-4 stroke-[2.8]" />
                </button>
              </div>

              {/* Graphics Quality Selector */}
              <div className="mt-3">
                <div className="text-[11px] font-black tracking-wide text-[#5b6275] uppercase">
                  Kualitas Grafik
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'low', label: 'Low' },
                      { id: 'medium', label: 'Medium' },
                      { id: 'high', label: 'High' },
                    ] as { id: GraphicsQuality; label: string }[]
                  ).map((opt) => {
                    const active = graphicsQuality === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setGraphicsQuality(opt.id)}
                        className={`cursor-pointer rounded-xl border-2 border-[#181822] py-1.5 text-xs font-black transition-transform active:translate-y-0.5 ${
                          active
                            ? 'bg-[#ffe14d] text-[#181822] shadow-[2px_2px_0_#181822]'
                            : 'bg-white text-[#5b6275] hover:bg-[#fef3c7]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1 text-[10px] font-bold text-[#5b6275]">
                  {graphicsQuality === 'low'
                    ? 'Ringan · Tanpa bayangan & efek ekstra (hemat baterai HP).'
                    : graphicsQuality === 'medium'
                      ? 'Seimbang · Bayangan halus & stabil di HP maupun laptop.'
                      : 'Maksimal · Resolusi tajam, bayangan HD & efek bloom.'}
                </p>
              </div>

              {/* Touch Controls Mode Selector */}
              <div className="mt-3 border-t-2 border-[#181822]/15 pt-2.5">
                <div className="text-[11px] font-black tracking-wide text-[#5b6275] uppercase">
                  Joystick Layar Sentuh
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'on', label: 'Aktif' },
                      { id: 'off', label: 'Mati' },
                    ] as { id: TouchControlsMode; label: string }[]
                  ).map((opt) => {
                    const active = touchControlsMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTouchControlsMode(opt.id)}
                        className={`cursor-pointer rounded-xl border-2 border-[#181822] py-1.5 text-xs font-black transition-transform active:translate-y-0.5 ${
                          active
                            ? 'bg-[#2ad1c9] text-[#181822] shadow-[2px_2px_0_#181822]'
                            : 'bg-white text-[#5b6275] hover:bg-[#e0f2fe]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 flex items-center gap-1.5 rounded-xl border-2 border-[#181822] bg-[#e0f2fe] px-2.5 py-1.5 text-[10px] font-extrabold text-[#181822]">
                <Gamepad2 className="h-3.5 w-3.5 shrink-0 text-[#0284c7]" />
                <span>Support Keyboard, Layar Sentuh &amp; Gamepad</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* CENTER FEEDBACK POPUPS (Playing) */}
      {phase === 'playing' && lastPopup && visiblePopupId === lastPopup.id && (
        <div
          key={lastPopup.id}
          className="pointer-events-none fixed top-24 left-1/2 z-30 -translate-x-1/2"
        >
          <div
            className={`flex flex-col items-center rounded-2xl border-[3px] border-[#181822] px-4 py-1.5 shadow-[4px_4px_0_#181822] ${popupToneClass}`}
          >
            <span className="font-display text-2xl leading-none font-bold sm:text-3xl">
              {lastPopup.label}
            </span>
            {lastPopup.sublabel && (
              <span className="mt-0.5 text-[10px] font-black tracking-wide uppercase">
                {lastPopup.sublabel}
              </span>
            )}
          </div>
        </div>
      )}

      {/* MENU OVERLAY */}
      {phase === 'menu' && allReady && (
        <div className="pointer-events-none flex flex-1 flex-col items-center justify-between py-2 sm:py-5">
          {/* Comic Title */}
          <div className="mt-1 flex items-center gap-3.5">
            <ComicLogoBadge />
            <div className="text-left">
              <h1 className="font-display text-4xl leading-none font-bold tracking-tight text-white [text-shadow:4px_4px_0_#181822] sm:text-5xl">
                ORCHARD
              </h1>
              <p className="font-display text-3xl leading-none font-bold tracking-tight text-[#ffe14d] [text-shadow:4px_4px_0_#181822] sm:text-4xl">
                RUSH 3D
              </p>
            </div>
          </div>

          {/* Bottom Menu CTA Deck (keeps center character clear) */}
          <div className="pointer-events-auto mb-2 flex w-full max-w-md flex-col items-center gap-2.5">
            {exchangedToast && (
              <div className="rounded-xl border-2 border-[#181822] bg-[#4de077] px-3.5 py-1.5 text-xs font-black text-[#181822] shadow-[3px_3px_0_#181822]">
                {exchangedToast}
              </div>
            )}

            <div className="flex w-full flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={startGame}
                className="group flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border-[3px] border-[#181822] bg-[#ff5447] px-6 py-3.5 text-base font-black text-white shadow-[5px_5px_0_#181822] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 sm:text-lg"
              >
                <Play className="h-5 w-5 fill-current stroke-[2.5]" />
                MAIN SEKARANG!
              </button>

              <button
                type="button"
                onClick={() => setMarketOpen(true)}
                className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-[3px] border-[#181822] bg-[#ffe14d] px-5 py-3.5 text-base font-black text-[#181822] shadow-[5px_5px_0_#181822] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
              >
                <Store className="h-5 w-5 stroke-[2.6]" />
                DitaMarket
              </button>
            </div>

            {pendingValue > 0 && (
              <button
                type="button"
                onClick={handleQuickExchange}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-[3px] border-[#181822] bg-[#4de077] px-4 py-2 text-xs font-black text-[#181822] shadow-[4px_4px_0_#181822] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 sm:text-sm"
              >
                <RefreshCw className="h-4 w-4 stroke-[2.6]" />
                Tukar {pendingCount} Barang ke Uang (+{formatRupiah(pendingValue)})
              </button>
            )}

            <div className="rounded-xl border-2 border-[#181822] bg-[#fff8e4] px-3.5 py-1.5 text-center text-[11px] font-extrabold text-[#181822] shadow-[3px_3px_0_#181822]">
              WASD / Joystick / Gamepad · Spasi Lompat · Shift Lari · Jelajahi Halaman Sekolah!
            </div>
          </div>
        </div>
      )}

      {/* VICTORY OVERLAY: Unobstructed Stage for Character Dance */}
      {phase === 'finished' && (
        <>
          {/* DESKTOP / LANDSCAPE: Right-docked sleek comic card (leaves left/center 100% open for dance!) */}
          <div className="pointer-events-none hidden flex-1 items-center justify-end pr-1 md:flex">
            <div className="pointer-events-auto w-80 rounded-3xl border-[3px] border-[#181822] bg-[#fff8e4] p-4 shadow-[7px_7px_0_#181822]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-block rounded-lg border-2 border-[#181822] bg-[#ffe14d] px-2.5 py-0.5 text-[10px] font-black tracking-wider text-[#181822] uppercase">
                  {isNewBest ? 'REKOR BARU!' : 'RONDE SELESAI!'}
                </span>
                <span className="text-[11px] font-black text-[#5b6275]">
                  Kombo x{maxCombo}
                </span>
              </div>

              <h2 className="font-display mt-1.5 text-3xl leading-none font-bold text-[#181822] tabular-nums">
                Skor {score}
              </h2>

              {exchangedToast && (
                <div className="mt-2 rounded-xl border-2 border-[#181822] bg-[#4de077] px-3 py-1 text-xs font-black text-[#181822]">
                  {exchangedToast}
                </div>
              )}

              {/* Compact Haul Summary */}
              <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-xl border-2 border-[#181822] bg-[#dbeafe] py-1.5">
                  <div className="text-[9px] font-black text-[#1e3a8a] uppercase">
                    Buku
                  </div>
                  <div className="font-display text-lg font-bold text-[#181822] tabular-nums">
                    {roundLoot.book}
                  </div>
                </div>
                <div className="rounded-xl border-2 border-[#181822] bg-[#fee2e2] py-1.5">
                  <div className="text-[9px] font-black text-[#991b1b] uppercase">
                    Kaleng
                  </div>
                  <div className="font-display text-lg font-bold text-[#181822] tabular-nums">
                    {roundLoot.can}
                  </div>
                </div>
                <div className="rounded-xl border-2 border-[#181822] bg-[#ffedd5] py-1.5">
                  <div className="text-[9px] font-black text-[#9a3412] uppercase">
                    Buah
                  </div>
                  <div className="font-display text-lg font-bold text-[#181822] tabular-nums">
                    {roundLoot.fruit}
                  </div>
                </div>
              </div>

              {/* Exchange Loot Button */}
              {pendingValue > 0 && (
                <button
                  type="button"
                  onClick={handleQuickExchange}
                  className="mt-3 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-[3px] border-[#181822] bg-[#4de077] px-3 py-2.5 text-xs font-black text-[#181822] shadow-[4px_4px_0_#181822] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
                >
                  <Coins className="h-4 w-4 stroke-[2.6]" />
                  Tukar Uang (+{formatRupiah(pendingValue)})
                </button>
              )}

              {/* Action Buttons */}
              <div className="mt-3 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={startGame}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-[3px] border-[#181822] bg-[#ff5447] px-4 py-2.5 text-sm font-black text-white shadow-[4px_4px_0_#181822] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
                >
                  <RotateCcw className="h-4 w-4 stroke-[2.8]" />
                  Main Lagi
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMarketOpen(true)}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-[3px] border-[#181822] bg-[#ffe14d] px-3 py-2 text-xs font-black text-[#181822] shadow-[3px_3px_0_#181822] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
                  >
                    <Store className="h-4 w-4 stroke-[2.6]" />
                    DitaMarket
                  </button>
                  <button
                    type="button"
                    onClick={returnToMenu}
                    className="cursor-pointer rounded-2xl border-[3px] border-[#181822] bg-white px-3.5 py-2 text-xs font-black text-[#181822] shadow-[3px_3px_0_#181822] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
                  >
                    Menu
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* MOBILE PORTRAIT: Slim top stats ribbon + compact bottom action bar (center 100% open for dance!) */}
          <div className="pointer-events-none flex flex-1 flex-col items-center justify-between py-2 md:hidden">
            <div className="pointer-events-auto flex flex-col items-center gap-1.5">
              <div className="flex items-center gap-2.5 rounded-2xl border-[3px] border-[#181822] bg-[#fff8e4] px-3.5 py-1.5 shadow-[4px_4px_0_#181822]">
                <span className="rounded-lg border-2 border-[#181822] bg-[#ffe14d] px-2 py-0.5 text-[10px] font-black text-[#181822] uppercase">
                  {isNewBest ? 'REKOR!' : 'SELESAI'}
                </span>
                <span className="font-display text-xl font-bold text-[#181822] tabular-nums">
                  {score}
                </span>
                <span className="text-[11px] font-black text-[#2563eb]">
                  B:{roundLoot.book}
                </span>
                <span className="text-[11px] font-black text-[#dc2626]">
                  K:{roundLoot.can}
                </span>
                <span className="text-[11px] font-black text-[#ea580c]">
                  F:{roundLoot.fruit}
                </span>
              </div>

              {exchangedToast && (
                <div className="rounded-xl border-2 border-[#181822] bg-[#4de077] px-3 py-1 text-[11px] font-black text-[#181822] shadow-[2px_2px_0_#181822]">
                  {exchangedToast}
                </div>
              )}
            </div>

            <div className="pointer-events-auto flex w-full max-w-sm flex-col gap-2">
              {pendingValue > 0 && (
                <button
                  type="button"
                  onClick={handleQuickExchange}
                  className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-[3px] border-[#181822] bg-[#4de077] px-3 py-2 text-xs font-black text-[#181822] shadow-[4px_4px_0_#181822]"
                >
                  <Coins className="h-4 w-4 stroke-[2.6]" />
                  Tukar Barang (+{formatRupiah(pendingValue)})
                </button>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={startGame}
                  className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-[3px] border-[#181822] bg-[#ff5447] px-3 py-2.5 text-xs font-black text-white shadow-[4px_4px_0_#181822]"
                >
                  <RotateCcw className="h-4 w-4 stroke-[2.8]" />
                  Main Lagi
                </button>
                <button
                  type="button"
                  onClick={() => setMarketOpen(true)}
                  className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border-[3px] border-[#181822] bg-[#ffe14d] px-3 py-2.5 text-xs font-black text-[#181822] shadow-[4px_4px_0_#181822]"
                >
                  <Store className="h-4 w-4 stroke-[2.6]" />
                  DitaMarket
                </button>
                <button
                  type="button"
                  onClick={returnToMenu}
                  className="cursor-pointer rounded-2xl border-[3px] border-[#181822] bg-white px-3 py-2.5 text-xs font-black text-[#181822] shadow-[4px_4px_0_#181822]"
                >
                  Menu
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* BOTTOM LEGEND (Desktop Playing) */}
      {phase === 'playing' && (
        <div className="hidden justify-center sm:flex">
          <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border-[3px] border-[#181822] bg-[#fff8e4] px-4 py-1.5 text-xs font-black text-[#181822] shadow-[4px_4px_0_#181822]">
            <span className="flex items-center gap-1">
              <BookOpen className="h-3.5 w-3.5 text-[#2563eb]" />
              Buku +15
            </span>
            <span className="flex items-center gap-1">
              <Package className="h-3.5 w-3.5 text-[#dc2626]" />
              Kaleng +25
            </span>
            <span className="flex items-center gap-1">
              <Apple className="h-3.5 w-3.5 text-[#ea580c]" />
              Buah +10
            </span>
            <span className="flex items-center gap-1 text-[#dc2626]">
              <Hammer className="h-3.5 w-3.5" />
              Besi -20 (Hindari!)
            </span>
          </div>
        </div>
      )}

      {/* 2.5D Mobile Touch Controls & DitaMarket Modal */}
      <TouchControls />
      <DitaMarketModal />
    </div>
  );
};
