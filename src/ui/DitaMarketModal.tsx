import React, { useState } from 'react';
import {
  Check,
  Coins,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import {
  calculateLootValue,
  formatRupiah,
  LOOT_EXCHANGE_RATES,
  useGameStore,
} from '../game/store/useGameStore';
import { WEARABLE_CATALOG } from '../game/wearables/wearableCatalog';
import { DitaShirt3D } from './DitaShirt3D';

export const DitaMarketModal: React.FC = () => {
  const marketOpen = useGameStore((s) => s.marketOpen);
  const setMarketOpen = useGameStore((s) => s.setMarketOpen);
  const money = useGameStore((s) => s.money);
  const pendingLoot = useGameStore((s) => s.pendingLoot);
  const ownedWearables = useGameStore((s) => s.ownedWearables);
  const equippedWearables = useGameStore((s) => s.equippedWearables);
  const exchangePendingLoot = useGameStore((s) => s.exchangePendingLoot);
  const buyWearable = useGameStore((s) => s.buyWearable);
  const toggleEquipWearable = useGameStore((s) => s.toggleEquipWearable);

  const [notice, setNotice] = useState<string | null>(null);

  if (!marketOpen) return null;

  const pendingValue = calculateLootValue(pendingLoot);
  const totalPendingCount =
    pendingLoot.book + pendingLoot.can + pendingLoot.fruit;

  const handleExchange = () => {
    const earned = exchangePendingLoot();
    if (earned > 0) {
      setNotice(`Berhasil ditukar! +${formatRupiah(earned)} masuk dompet.`);
    }
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#181822]/70 p-3 sm:p-5">
      <div className="relative flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-[3px] border-[#181822] bg-[#fff8e4] shadow-[8px_8px_0_#181822]">
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b-[3px] border-[#181822] bg-[#ff5447] px-4 py-3 text-white sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#181822] bg-[#ffe14d] text-[#181822] shadow-[2px_2px_0_#181822]">
              <Store className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div>
              <h2 className="font-display text-xl leading-none font-bold tracking-wide text-white [text-shadow:2px_2px_0_#181822] sm:text-2xl">
                DITAMARKET
              </h2>
              <p className="text-[11px] font-bold text-[#fff3cc]">
                Tukar Barang &amp; Pasang Outfit 3D ke Karakter
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-xl border-2 border-[#181822] bg-[#ffe14d] px-3 py-1.5 text-xs font-extrabold text-[#181822] shadow-[2px_2px_0_#181822] sm:text-sm">
              <Coins className="h-4 w-4 text-[#d97706]" />
              <span className="tabular-nums">{formatRupiah(money)}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setMarketOpen(false);
              }}
              aria-label="Tutup DitaMarket"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-2 border-[#181822] bg-[#fff8e4] text-[#181822] shadow-[2px_2px_0_#181822] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
            >
              <X className="h-5 w-5 stroke-[2.8]" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex flex-col gap-3.5 overflow-y-auto p-4 sm:p-5">
          {notice && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[#181822] bg-[#4de077] px-3.5 py-2 text-xs font-extrabold text-[#181822] shadow-[3px_3px_0_#181822] sm:text-sm">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 shrink-0" />
                {notice}
              </span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="cursor-pointer rounded-md px-1.5 py-0.5 text-xs hover:bg-black/10"
              >
                OK
              </button>
            </div>
          )}

          {/* Exchange Loot Section */}
          <div className="rounded-2xl border-[3px] border-[#181822] bg-[#e9f8ff] p-3.5 shadow-[4px_4px_0_#181822]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold tracking-wide text-[#181822] uppercase">
                  Kasir Tukar Barang
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#2b3040]">
                  <span className="rounded-lg border-2 border-[#181822] bg-[#dbeafe] px-2 py-0.5">
                    Buku: {pendingLoot.book} (
                    {formatRupiah(LOOT_EXCHANGE_RATES.book)})
                  </span>
                  <span className="rounded-lg border-2 border-[#181822] bg-[#fee2e2] px-2 py-0.5">
                    Kaleng: {pendingLoot.can} (
                    {formatRupiah(LOOT_EXCHANGE_RATES.can)})
                  </span>
                  <span className="rounded-lg border-2 border-[#181822] bg-[#ffedd5] px-2 py-0.5">
                    Buah: {pendingLoot.fruit} (
                    {formatRupiah(LOOT_EXCHANGE_RATES.fruit)})
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={pendingValue <= 0}
                onClick={handleExchange}
                className={`flex items-center gap-1.5 rounded-xl border-2 border-[#181822] px-3.5 py-2 text-xs font-extrabold shadow-[3px_3px_0_#181822] transition-transform sm:text-sm ${
                  pendingValue > 0
                    ? 'cursor-pointer bg-[#4de077] text-[#181822] hover:-translate-y-0.5 active:translate-y-0.5'
                    : 'cursor-not-allowed bg-[#d7dce3] text-[#6a7282] shadow-none'
                }`}
              >
                <RefreshCw className="h-4 w-4 stroke-[2.5]" />
                {totalPendingCount > 0
                  ? `Tukar +${formatRupiah(pendingValue)}`
                  : 'Belum Ada Barang'}
              </button>
            </div>
          </div>

          {/* Wearable Catalog Items (Extensible for future clothes/accessories!) */}
          {WEARABLE_CATALOG.map((item) => {
            const owned = ownedWearables.includes(item.id);
            const equipped = equippedWearables[item.slot] === item.id;
            const canAfford = money >= item.price;
            const deficit = Math.max(0, item.price - money);

            return (
              <div
                key={item.id}
                className="rounded-2xl border-[3px] border-[#181822] bg-white p-3.5 shadow-[4px_4px_0_#181822]"
              >
                {item.topStyle && <DitaShirt3D style={item.topStyle} />}

                <div className="mt-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="inline-block rounded-lg border-2 border-[#181822] bg-[#2ad1c9] px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-[#181822] uppercase">
                      {item.badge}
                    </div>
                    <h3 className="font-display mt-1 text-xl font-bold text-[#181822]">
                      {item.name}
                    </h3>
                    <p className="text-xs font-semibold text-[#4b5263]">
                      {item.description}
                    </p>
                  </div>
                  <div className="shrink-0 rounded-xl border-2 border-[#181822] bg-[#ffe14d] px-3 py-1.5 text-right shadow-[2px_2px_0_#181822]">
                    <div className="text-[10px] font-extrabold text-[#6b4d00] uppercase">
                      Harga
                    </div>
                    <div className="font-display text-base font-bold text-[#181822] tabular-nums">
                      {formatRupiah(item.price)}
                    </div>
                  </div>
                </div>

                <div className="mt-3.5">
                  {owned ? (
                    <button
                      type="button"
                      onClick={() => {
                        toggleEquipWearable(item.id);
                        setNotice(
                          equipped
                            ? `${item.name} dilepas dari karakter.`
                            : `${item.name} langsung terpasang di badan karakter!`,
                        );
                      }}
                      className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border-[3px] border-[#181822] px-4 py-3 text-sm font-extrabold shadow-[4px_4px_0_#181822] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 ${
                        equipped
                          ? 'bg-[#4de077] text-[#181822]'
                          : 'bg-[#ffe14d] text-[#181822]'
                      }`}
                    >
                      <Check className="h-5 w-5 stroke-[3]" />
                      {equipped
                        ? 'Terpasang di Karakter (Klik untuk Lepas)'
                        : `Pakai ${item.name}`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => {
                        if (buyWearable(item.id)) {
                          setNotice(
                            `${item.name} berhasil dibeli & langsung terpasang di karakter!`,
                          );
                        }
                      }}
                      className={`flex w-full items-center justify-center gap-2 rounded-2xl border-[3px] border-[#181822] px-4 py-3 text-sm font-extrabold transition-transform ${
                        canAfford
                          ? 'cursor-pointer bg-[#ff5447] text-white shadow-[4px_4px_0_#181822] hover:-translate-y-0.5 active:translate-y-0.5'
                          : 'cursor-not-allowed bg-[#e2e6ed] text-[#646d7e]'
                      }`}
                    >
                      <ShoppingBag className="h-5 w-5 stroke-[2.5]" />
                      {canAfford
                        ? `Beli & Pasang · ${formatRupiah(item.price)}`
                        : `Kurang ${formatRupiah(deficit)} — Kumpulkan & Tukar Barang!`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
