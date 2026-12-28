import manifest from '../../docs/v4.8/V48_ASSET_STAGE_MANIFEST.json' with { type: 'json' };

export const stageManifestV48 = manifest;
export const atlasStage = manifest.m02_732;
export const additions = manifest.sprites.filter(row => row.stage === 'M01' || row.stage === 'M02');
export const poseAdditionsB = manifest.sprites.filter(row => row.category === 'B');
