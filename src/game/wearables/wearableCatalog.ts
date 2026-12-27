export type WearableSlot = 'top' | 'hat' | 'back' | 'glasses' | 'accessory';

export type WearableAttachmentMode = 'skinned_garment' | 'bone_attachment';

export interface TopGarmentStyle {
  bodyColor: string;
  sleeveColor: string;
  collarColor: string;
  cuffColor: string;
  hemColor: string;
  stripeColor: string;
  graphicTitle: string;
  graphicSubtitle: string;
  backNumber: string;
  /** Fraction from shoulder/upper-arm toward elbow (0.35..0.65 for short sleeve) */
  sleeveRatio: number;
}

export interface WearableItemDef {
  id: string;
  name: string;
  badge: string;
  description: string;
  slot: WearableSlot;
  price: number;
  attachmentMode: WearableAttachmentMode;
  /** Target Mixamo bone suffix when attachmentMode === 'bone_attachment' */
  targetBone?: string;
  topStyle?: TopGarmentStyle;
}

export const DITA_SHIRT_ITEM_ID = 'dita_street_tee';

/**
 * Extensible DitaMarket wearable registry.
 * Any future clothing or accessory added here automatically works with
 * DitaMarket purchase/equip persistence and mounts onto the player's 3D rig.
 */
export const WEARABLE_CATALOG: WearableItemDef[] = [
  {
    id: DITA_SHIRT_ITEM_ID,
    name: 'Kaos 3D Dita Edition',
    badge: 'Skinned 3D · Fleksibel',
    description:
      'Kaos streetwear cel-shaded menyatu langsung dengan tulang karakter Mixamo—ikut bergerak lentur saat lari, lompat, dan joget!',
    slot: 'top',
    price: 25000,
    attachmentMode: 'skinned_garment',
    topStyle: {
      bodyColor: '#ffffff',
      sleeveColor: '#2ad1c9',
      collarColor: '#ff5447',
      cuffColor: '#ffe14d',
      hemColor: '#2ad1c9',
      stripeColor: '#ff5447',
      graphicTitle: 'DITA',
      graphicSubtitle: 'MARKET ★',
      backNumber: '01',
      sleeveRatio: 0.56,
    },
  },
];

export function getWearableById(id: string): WearableItemDef | undefined {
  return WEARABLE_CATALOG.find((item) => item.id === id);
}
