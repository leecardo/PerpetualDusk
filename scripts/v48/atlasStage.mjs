import manifest from '../../docs/v4.8/V48_ASSET_STAGE_MANIFEST.json' with { type: 'json' };

export const stageManifestV48 = manifest;
export const atlasStage = manifest.v483;
export const additions = manifest.sprites;
export const poseAdditionsB = manifest.sprites.filter(row => row.category === 'B');
