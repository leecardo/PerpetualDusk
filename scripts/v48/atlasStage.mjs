import manifest from '../../docs/v4.8/V48_ASSET_STAGE_MANIFEST.json' with { type: 'json' };

export const atlasStage = manifest.m01_708;
export const additions = manifest.sprites.filter(row => row.stage === 'M01');
