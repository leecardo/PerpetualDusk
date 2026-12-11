export type RenderTier = 'text_gothic' | 'fc_8bit' | 'hd2d_diorama';

export interface SpriteAtlasItemMeta {
  relPath: string;
  w: number;
  h: number;
  bytes: number;
  isStage: boolean;
}

export type SpriteAtlasManifest = Record<string, Record<string, SpriteAtlasItemMeta>>;
