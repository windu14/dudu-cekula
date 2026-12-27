export type CharacterAssetKey =
  | 'baseModel'
  | 'animIdle'
  | 'animRun'
  | 'animJump'
  | 'animVictory';

export type AnimationStateName = 'idle' | 'run' | 'jump' | 'victory';

export type CharacterAssetManifest = Record<CharacterAssetKey, string>;

export const CHARACTER_ASSET_MANIFEST: CharacterAssetManifest = {
  baseModel: '/assets/character/base_3D_model_rigging.fbx',
  animIdle: '/assets/character/idle.fbx',
  animRun: '/assets/character/run.fbx',
  animJump: '/assets/character/jump.fbx',
  animVictory: '/assets/character/goyang_selesai.fbx',
};

export const WORLD_ASSET_MANIFEST = {
  schoolWorld: '/assets/world/sekolah.glb',
} as const;
