import { create } from 'zustand';
import { gameRefs } from '../engine/gameRefs';
import { audioEngine } from '../systems/AudioEngine';
import {
  DITA_SHIRT_ITEM_ID,
  WearableSlot,
  getWearableById,
} from '../wearables/wearableCatalog';

export type GamePhase = 'menu' | 'playing' | 'finished';

export type LootKind = 'book' | 'can' | 'fruit';
export type FeedbackTone = 'book' | 'can' | 'fruit' | 'iron';

export interface LootCounts {
  book: number;
  can: number;
  fruit: number;
}

export interface CatchPopupEvent {
  id: number;
  label: string;
  sublabel?: string;
  tone: FeedbackTone;
}

export const ROUND_DURATION_SECONDS = 60;

export const LOOT_EXCHANGE_RATES: Record<LootKind, number> = {
  book: 2000,
  can: 3000,
  fruit: 1500,
};

export const DITA_SHIRT_PRICE = 25000;

const STORAGE_KEY = 'orchard_rush_25d_save_v1';

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type TouchControlsMode = 'auto' | 'on' | 'off';

export type EquippedWearablesMap = Partial<Record<WearableSlot, string>>;

interface PersistedSave {
  highScore: number;
  money: number;
  pendingLoot: LootCounts;
  ownsDitaShirt: boolean;
  equippedDitaShirt: boolean;
  ownedWearables?: string[];
  equippedWearables?: EquippedWearablesMap;
  graphicsQuality?: GraphicsQuality;
  touchControlsMode?: TouchControlsMode;
}

function detectDefaultGraphicsQuality(): GraphicsQuality {
  if (typeof window === 'undefined') return 'high';
  const isTouchOrSmall =
    window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 900;
  const cores = navigator.hardwareConcurrency || 4;
  if (cores <= 2) return 'low';
  if (isTouchOrSmall || cores <= 4) return 'medium';
  return 'high';
}

function readSave(): {
  highScore: number;
  money: number;
  pendingLoot: LootCounts;
  ownedWearables: string[];
  equippedWearables: EquippedWearablesMap;
  graphicsQuality: GraphicsQuality;
  touchControlsMode: TouchControlsMode;
} {
  const defaultQuality = detectDefaultGraphicsQuality();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        highScore: 0,
        money: 0,
        pendingLoot: { book: 0, can: 0, fruit: 0 },
        ownedWearables: [],
        equippedWearables: {},
        graphicsQuality: defaultQuality,
        touchControlsMode: 'auto',
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedSave>;
    const owned = new Set<string>(
      Array.isArray(parsed.ownedWearables) ? parsed.ownedWearables : [],
    );
    if (parsed.ownsDitaShirt) {
      owned.add(DITA_SHIRT_ITEM_ID);
    }

    const equipped: EquippedWearablesMap = {
      ...(parsed.equippedWearables ?? {}),
    };
    if (parsed.equippedDitaShirt && !equipped.top) {
      equipped.top = DITA_SHIRT_ITEM_ID;
    }

    const quality: GraphicsQuality =
      parsed.graphicsQuality === 'low' ||
      parsed.graphicsQuality === 'medium' ||
      parsed.graphicsQuality === 'high'
        ? parsed.graphicsQuality
        : defaultQuality;

    const touchMode: TouchControlsMode =
      parsed.touchControlsMode === 'auto' ||
      parsed.touchControlsMode === 'on' ||
      parsed.touchControlsMode === 'off'
        ? parsed.touchControlsMode
        : 'auto';

    return {
      highScore: Math.max(0, Number(parsed.highScore) || 0),
      money: Math.max(0, Number(parsed.money) || 0),
      pendingLoot: {
        book: Math.max(0, Number(parsed.pendingLoot?.book) || 0),
        can: Math.max(0, Number(parsed.pendingLoot?.can) || 0),
        fruit: Math.max(0, Number(parsed.pendingLoot?.fruit) || 0),
      },
      ownedWearables: Array.from(owned),
      equippedWearables: equipped,
      graphicsQuality: quality,
      touchControlsMode: touchMode,
    };
  } catch {
    return {
      highScore: 0,
      money: 0,
      pendingLoot: { book: 0, can: 0, fruit: 0 },
      ownedWearables: [],
      equippedWearables: {},
      graphicsQuality: defaultQuality,
      touchControlsMode: 'auto',
    };
  }
}

function writeSave(save: PersistedSave): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors
  }
}

export function calculateLootValue(loot: LootCounts): number {
  return (
    loot.book * LOOT_EXCHANGE_RATES.book +
    loot.can * LOOT_EXCHANGE_RATES.can +
    loot.fruit * LOOT_EXCHANGE_RATES.fruit
  );
}

export function formatRupiah(amount: number): string {
  return `Rp ${Math.max(0, Math.floor(amount)).toLocaleString('id-ID')}`;
}

let popupCounter = 0;
const initialSave = readSave();

export interface GameState {
  phase: GamePhase;
  characterReady: boolean;
  characterLoadError: string | null;
  worldReady: boolean;
  worldLoadError: string | null;
  marketOpen: boolean;

  // Performance & Controls Settings
  graphicsQuality: GraphicsQuality;
  touchControlsMode: TouchControlsMode;

  // Round stats
  score: number;
  highScore: number;
  isNewBest: boolean;
  combo: number;
  maxCombo: number;
  timeLeft: number;
  roundLoot: LootCounts;
  ironHits: number;
  roundId: number;

  // Persistent economy & Extensible DitaMarket Wearables
  money: number;
  pendingLoot: LootCounts;
  ownedWearables: string[];
  equippedWearables: EquippedWearablesMap;
  ownsDitaShirt: boolean;
  equippedDitaShirt: boolean;

  audioMuted: boolean;
  lastPopup: CatchPopupEvent | null;

  setCharacterReady: (ready: boolean, error?: string | null) => void;
  setWorldReady: (ready: boolean, error?: string | null) => void;
  setMarketOpen: (open: boolean) => void;
  setGraphicsQuality: (quality: GraphicsQuality) => void;
  setTouchControlsMode: (mode: TouchControlsMode) => void;
  startGame: () => void;
  finishGame: () => void;
  returnToMenu: () => void;
  registerLootCatch: (kind: LootKind, basePoints: number) => void;
  registerIronHit: (penaltyPoints: number) => void;
  exchangePendingLoot: () => number;
  buyWearable: (itemId: string) => boolean;
  toggleEquipWearable: (itemId: string) => void;
  buyDitaShirt: () => boolean;
  toggleEquipDitaShirt: () => void;
  setTimeLeft: (seconds: number) => void;
  toggleMute: () => void;
}

function persistFromState(state: GameState): void {
  writeSave({
    highScore: state.highScore,
    money: state.money,
    pendingLoot: state.pendingLoot,
    ownsDitaShirt: state.ownsDitaShirt,
    equippedDitaShirt: state.equippedDitaShirt,
    ownedWearables: state.ownedWearables,
    equippedWearables: state.equippedWearables,
    graphicsQuality: state.graphicsQuality,
    touchControlsMode: state.touchControlsMode,
  });
}

export const useGameStore = create<GameState>((set, get) => ({
  phase: 'menu',
  characterReady: false,
  characterLoadError: null,
  worldReady: false,
  worldLoadError: null,
  marketOpen: false,

  graphicsQuality: initialSave.graphicsQuality,
  touchControlsMode: initialSave.touchControlsMode,

  score: 0,
  highScore: initialSave.highScore,
  isNewBest: false,
  combo: 0,
  maxCombo: 0,
  timeLeft: ROUND_DURATION_SECONDS,
  roundLoot: { book: 0, can: 0, fruit: 0 },
  ironHits: 0,
  roundId: 0,

  money: initialSave.money,
  pendingLoot: initialSave.pendingLoot,
  ownedWearables: initialSave.ownedWearables,
  equippedWearables: initialSave.equippedWearables,
  ownsDitaShirt: initialSave.ownedWearables.includes(DITA_SHIRT_ITEM_ID),
  equippedDitaShirt: initialSave.equippedWearables.top === DITA_SHIRT_ITEM_ID,

  audioMuted: false,
  lastPopup: null,

  setCharacterReady: (ready, error = null) => {
    set({ characterReady: ready, characterLoadError: error });
  },

  setWorldReady: (ready, error = null) => {
    set({ worldReady: ready, worldLoadError: error });
  },

  setMarketOpen: (open) => {
    set({ marketOpen: open });
  },

  setGraphicsQuality: (quality) => {
    set({ graphicsQuality: quality });
    persistFromState(get());
  },

  setTouchControlsMode: (mode) => {
    set({ touchControlsMode: mode });
    persistFromState(get());
  },

  startGame: () => {
    const state = get();
    if (!state.characterReady || !state.worldReady) return;
    gameRefs.roundTimeRemaining = ROUND_DURATION_SECONDS;
    gameRefs.roundElapsed = 0;
    gameRefs.cameraTrauma = 0;
    gameRefs.hitstopTimer = 0;
    gameRefs.knockbackX = 0;
    gameRefs.knockbackZ = 0;
    gameRefs.squashImpulse = 0.25;
    audioEngine.playStart();
    set((prev) => ({
      phase: 'playing',
      marketOpen: false,
      score: 0,
      isNewBest: false,
      combo: 0,
      maxCombo: 0,
      timeLeft: ROUND_DURATION_SECONDS,
      roundLoot: { book: 0, can: 0, fruit: 0 },
      ironHits: 0,
      lastPopup: null,
      roundId: prev.roundId + 1,
    }));
  },

  finishGame: () => {
    const state = get();
    if (state.phase === 'finished') return;
    const isNewBest = state.score > state.highScore && state.score > 0;
    const nextHighScore = isNewBest ? state.score : state.highScore;

    // Move round's collected items into pendingLoot so player can exchange them for money
    const nextPending: LootCounts = {
      book: state.pendingLoot.book + state.roundLoot.book,
      can: state.pendingLoot.can + state.roundLoot.can,
      fruit: state.pendingLoot.fruit + state.roundLoot.fruit,
    };

    audioEngine.playVictoryFanfare();
    set({
      phase: 'finished',
      timeLeft: 0,
      highScore: nextHighScore,
      isNewBest,
      pendingLoot: nextPending,
    });
    persistFromState(get());
  },

  returnToMenu: () => {
    gameRefs.roundTimeRemaining = ROUND_DURATION_SECONDS;
    gameRefs.roundElapsed = 0;
    gameRefs.knockbackX = 0;
    gameRefs.knockbackZ = 0;
    set({
      phase: 'menu',
      combo: 0,
      lastPopup: null,
      timeLeft: ROUND_DURATION_SECONDS,
    });
  },

  registerLootCatch: (kind, basePoints) => {
    const state = get();
    if (state.phase !== 'playing') return;

    const nextCombo = state.combo + 1;
    const comboMult = 1 + Math.min(Math.floor(nextCombo / 3) * 0.25, 1.5);
    const awarded = Math.round(basePoints * comboMult);
    const nextScore = state.score + awarded;
    const nextMaxCombo = Math.max(state.maxCombo, nextCombo);

    const nextLoot: LootCounts = {
      ...state.roundLoot,
      [kind]: state.roundLoot[kind] + 1,
    };

    const nameLabel =
      kind === 'book' ? 'BUKU' : kind === 'can' ? 'KALENG' : 'BUAH';

    popupCounter += 1;
    set({
      score: nextScore,
      combo: nextCombo,
      maxCombo: nextMaxCombo,
      roundLoot: nextLoot,
      lastPopup: {
        id: popupCounter,
        label: `+${awarded}`,
        sublabel: nextCombo >= 3 ? `${nameLabel} · x${nextCombo}` : nameLabel,
        tone: kind,
      },
    });
  },

  registerIronHit: (penaltyPoints) => {
    const state = get();
    if (state.phase !== 'playing') return;
    popupCounter += 1;
    set({
      score: Math.max(0, state.score - penaltyPoints),
      combo: 0,
      ironHits: state.ironHits + 1,
      lastPopup: {
        id: popupCounter,
        label: `-${penaltyPoints}`,
        sublabel: 'KENA BESI! KOMBO RESET',
        tone: 'iron',
      },
    });
  },

  exchangePendingLoot: () => {
    const state = get();
    const earned = calculateLootValue(state.pendingLoot);
    if (earned <= 0) return 0;

    audioEngine.playCashExchange();
    set({
      money: state.money + earned,
      pendingLoot: { book: 0, can: 0, fruit: 0 },
    });
    persistFromState(get());
    return earned;
  },

  buyWearable: (itemId) => {
    const state = get();
    const item = getWearableById(itemId);
    if (!item) return false;
    if (state.ownedWearables.includes(itemId) || state.money < item.price) {
      return false;
    }

    const nextOwned = [...state.ownedWearables, itemId];
    const nextEquipped: EquippedWearablesMap = {
      ...state.equippedWearables,
      [item.slot]: itemId,
    };

    audioEngine.playVictoryFanfare();
    set({
      money: state.money - item.price,
      ownedWearables: nextOwned,
      equippedWearables: nextEquipped,
      ownsDitaShirt: nextOwned.includes(DITA_SHIRT_ITEM_ID),
      equippedDitaShirt: nextEquipped.top === DITA_SHIRT_ITEM_ID,
    });
    persistFromState(get());
    return true;
  },

  toggleEquipWearable: (itemId) => {
    const state = get();
    const item = getWearableById(itemId);
    if (!item || !state.ownedWearables.includes(itemId)) return;

    const nextEquipped: EquippedWearablesMap = { ...state.equippedWearables };
    if (nextEquipped[item.slot] === itemId) {
      delete nextEquipped[item.slot];
    } else {
      nextEquipped[item.slot] = itemId;
    }

    audioEngine.playCatch(4, false);
    set({
      equippedWearables: nextEquipped,
      equippedDitaShirt: nextEquipped.top === DITA_SHIRT_ITEM_ID,
    });
    persistFromState(get());
  },

  buyDitaShirt: () => get().buyWearable(DITA_SHIRT_ITEM_ID),

  toggleEquipDitaShirt: () => get().toggleEquipWearable(DITA_SHIRT_ITEM_ID),

  setTimeLeft: (seconds) => {
    if (get().timeLeft !== seconds) {
      set({ timeLeft: seconds });
    }
  },

  toggleMute: () => {
    const next = !get().audioMuted;
    audioEngine.setMuted(next);
    set({ audioMuted: next });
  },
}));
