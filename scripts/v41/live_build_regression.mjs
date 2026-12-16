import assert from 'node:assert/strict';
import { build } from 'esbuild';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
const dir=mkdtempSync(`${tmpdir()}/build13-`);
await build({ stdin: { contents: `
 export * from './src/core-sim/formulas/buildSynergyEngine.ts';
 export * from './src/core-sim/v4/hostSession/v41BuildSyncHelperV4.ts';
 export * from './src/core-sim/v4/progression/pointSchedule.ts';
 export * from './src/core-sim/v4/hostSession/shellMasteryProjectionV4.ts';
 export * from './src/core-sim/v4/progression/skillPools.ts';
 export * from './src/core-sim/v4/hostSession/v4LiveSession.ts';
`, resolveDir: process.cwd() }, bundle: true, platform: 'node', outfile:`${dir}/test.cjs` });
const api = {exports:(await import(`${dir}/test.cjs`)).default};
rmSync(dir,{recursive:true});
const {BuildSynergyCore: core,computeSyncedV4BuildFromHostSlotV4: sync} = api.exports;
const slot = (level, n) => ({level,primaryMastery:'primal_druid',secondaryMastery:'storm_sorcery',difficulty:'normal',unlockedActsByDiff:{normal:Array.from({length:n},(_,i)=>i+1)},questRewards:{bonusSkillPts:4}});
for(const level of [1,9,10,99]) for(let n=0;n<=5;n++) {
 const sl=slot(level,n), p=core.getPointPools(sl), budget=api.exports.computeSkillPointBudgetsV4(level,n);
 assert.equal(p.totalStatEarned,budget.freeAttributePoints);
 assert.equal(p.totalSkillEarned,budget.totalSkillPoints);
 assert.equal(p.unspentPrimary+p.unspentSecondary+p.spentSkill,p.totalSkillEarned);
 assert.equal(sync(sl,{normalMilestonesCleared:5}).nextBuild.normalMilestonesCleared,n);
}
const old=slot(99,5);
old.charBuild={doctrine:'A',secDoctrine:'A',priSkills:[20,20,20,15,0,0],secSkills:[0,0,12,12],vit:495};
const original=structuredClone(old.charBuild);
core.ensureBuild(old);
assert.deepEqual(old.allocationReview.original,original);
assert.match(old.allocationReview.reason,/75\/65/);
assert.match(old.allocationReview.reason,/495\/490/);
const restored=JSON.parse(JSON.stringify(old));
core.ensureBuild(restored);
assert.deepEqual(restored.allocationReview,old.allocationReview);
for (const mode of ['dual_class','class_expertise']) {
 const sl=slot(99,5), b=core.ensureBuild(sl);
 b.secMode=mode;
 b.priSkills=[10,25,15,15,0,0];
 b.branchChoice='R';
 const {def}=api.exports.secondaryOptionsV4(sl);
 b.secResId=def.resonanceChoices.at(-1).choiceId;
 b.secChannelId=def.transmutationChannels.at(-1).channelId;
 const dual=def.transmutationChannels.length>1;
 if(dual) { b.secChannel2=def.transmutationChannels[0].channelId; b.secSplit=4; }
 b.secInhChoiceId=def.inheritanceChoices.at(-1).choiceId;
 for(const n of [0,1,5,10,15]) {
  b.secSkills=[5,10,n,5];
  const {nextBuild,errors}=sync(sl,{});
  assert.deepEqual(errors,[]);
  assert.deepEqual(sync(JSON.parse(JSON.stringify(sl)),{}).nextBuild,nextBuild);
  assert.equal(nextBuild.secondary.kind,mode);
  assert.equal(nextBuild.secondary.resonanceChoiceId,b.secResId);
  assert.equal(nextBuild.secondary.inheritanceChoiceId,b.secInhChoiceId);
  assert.deepEqual(nextBuild.secondary.transmutationChannels,dual ? [{channelId:b.secChannelId,points:6},{channelId:b.secChannel2,points:4}] : [{channelId:b.secChannelId,points:10}]);
  const p=api.exports.evaluateSkillPoolsV4(nextBuild,{inheritanceSpecificSoft:30});
  assert.equal(p.inheritanceMilestoneTier,n);
  assert.ok(p.keystoneActive && p.dualTransmuteUnlocked);
 }
 b.secSkills[1]=9;
 b.secChannel2=def.transmutationChannels[0].channelId;
 b.secSplit=4;
 assert.match(sync(sl,{}).errors.join(),/双通道/);
 b.secSkills[1]=10;
 b.secInhChoiceId='invalid';
 assert.match(sync(sl,{}).errors.join(),/传承/);
}
console.log('Budget and historical allocation checks passed');
