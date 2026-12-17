/**
 * Layer 3: Independent Stage Rendering Package (`src/render-stage/stageBridge.ts`)
 * - HD-2D WebGL GLSL Tilt-Shift Bokeh DoF + ACES Tone-Mapping + HDR Bloom Compositor
 * - FC 8-Bit Integer Pixel Renderer
 * - Text Gothic Pure-Typography Adapter
 * - v62 Balanced 8-Class Volumetric & Sprite Skill VFX
 */
import {
  BASES, RUNES, RUNE_MAP, UNIQUES, SET_ITEMS, HORADRIC_JEWELS,
  MASTERY_DEFS, MERC_ARCHETYPES, getDualClassTitle,
  CLAW_BASE_IDS, HAND_XBOW_BASE_IDS, isItemBowQuiverOnly, isItemQuiverOffhand, isItemTwoHandedNoOffhand
} from '../core-sim/data';
import { Game } from '../core-sim/state';
import { nowMonotonicMs, switchMainTab, renderAll, renderInventoryView, renderBattleDynamic, renderCombatLogs, renderGambitAndAtlasView, showToast, getUiHooks } from '../core-sim/ports';
import {
  getActiveDamageProfile, getActiveMasteryKit, getActiveDoctrineCode, getHeroAggregatedStats,
  getMercAggregatedStats, getActiveMercSpec, getActiveDifficultySpec,
  findItemAnywhere, calcEnemyEffectiveLightRes, getActiveMasteryKey,
  BuildSynergyCore, Stage6Runtime, uid,
  getActiveSlotBranchProfileV4, resolveEffectiveBranchChoiceV4
} from '../core-sim';
import { ChronicleRuntime, MonsterEcologyRuntime, Stage7Runtime, Stage8Runtime } from '../core-sim/v4/hostSession/shellRuntimeFacadeV4';
import { renderV4StageActionOverlays } from './v4ActionVisualAndAudioMap';
import { createRuntimeNanoBananaBank } from './assets/assetProvider';
import { HD2D_QUAD_VERT_GLSL, HD2D_COMPOSITE_FRAG_GLSL } from './webgl/hd2dShaders';
import { RealSoundFx as SoundFx } from './audio/soundFx';

const stageScenes = new Map<string, { horizon: number; decor: number; floorEnd?: number }>([
  ['stage_a1_catacombs', { horizon: 0.725, decor: 1 }],
  ['stage_a2_arcane_tomb', { horizon: 0.720, decor: 2, floorEnd: 0.84 }], // 平台下方是垂直立面，不是战道。
  ['stage_a3_durance_temple', { horizon: 0.730, decor: 3 }],
  ['stage_a4_hellforge_sanctum', { horizon: 0.755, decor: 4 }],
  ['stage_a5_glacial_worldstone', { horizon: 0.765, decor: 5 }],
  ['stage_end_secret_cow', { horizon: 0.690, decor: 1 }],
  ['stage_end_uber_tristram', { horizon: 0.750, decor: 4 }],
  ['stage_end_reaper_altar', { horizon: 0.740, decor: 5 }],
]);
const bossSprites = new Map([
  ['matrons_den', 'boss_uber_lilith'], ['furnace_of_pain', 'boss_uber_izual'],
  ['wt3_pinnacle_malthael', 'boss_pinnacle_reaper'], ['forgotten_sands', 'boss_act2_duriel'],
  ['uber_mephisto', 'boss_act3_mephisto'], ['wt3_reaper_guard', 'boss_act3_mephisto'],
  ['uber_diablo_pandemonium', 'boss_act4_diablo'], ['uber_diablo_clone', 'boss_act4_diablo'], ['uber_baal', 'boss_act5_baal'],
]);
const actBossSprites = new Map<string, string>();
['andariel', 'duriel', 'mephisto', 'diablo', 'baal'].forEach((name, i) => {
  const key = `boss_act${i + 1}_${name}`;
  actBossSprites.set(String(i + 1), key);
  actBossSprites.set(`act_${i + 1}_${name}`, key);
});

function roleSprite(role) {
  return ['ranged_archer', 'ranged_caster', 'hexer_curser', 'dot_inflictor'].includes(role) ? `mob_${role}` : 'mob_melee_bruiser';
}

function imageReady(img) {
  return (img?.complete && img.naturalWidth > 0) || (typeof img?.getContext === 'function' && img.width > 0);
}

function enemySlot(e, idx, count) {
  if (count >= 6) {
    const col = idx % 3;
    return { lane: [1, 0, 2][col], x: Math.min(11.1, 7.25 + Math.floor(idx / 3) * 1.15 + [0, 0.28, 0.52][col]) };
  }
  const offset = e.isBoss ? 0 : MonsterEcologyRuntime.ROLE_META[e.combatRole]?.stageXOffset || 0;
  return { lane: [1, 0, 2, 0, 2][idx], x: Math.min(11.18, idx === 0 ? 7.38 + offset * 0.42 : 8.15 + idx * 0.45 + offset) };
}

export const ChronicleStageOverlayRenderer: any = {
  drawStageOverlays(ctx, w, h, mode) {
    const sl = this.getActiveSlot();
    const is8Bit = (mode === 'fc_8bit');
    const c = Game.combat;

    // v76 移除顶层无光照的 5~6 个静态骷髅贴纸堆（亡骸残迹改由底层受光层仅在用尸流派下克制渲染 ≤2 处）

    // 2. 苦修剖尸圣礼局部金色圣柱
    if (RealStageBridge.horkBeamFrames > 0) {
      const hp = RealStageBridge.projectStagePoint(w, h, 7.55, 1, is8Bit);
      const alpha = (RealStageBridge.horkBeamFrames / 24) * 0.72;
      RealStageBridge.drawVfxSprite(ctx, 'vfx_holy_consecration', hp.sx, hp.sy - 18, { is8Bit, size: is8Bit ? 50 : 66, alpha, additive: true });
      RealStageBridge.horkBeamFrames -= 1;
    }

    // 3. 赫拉迪姆回城传送门 & 红门裂隙（严格立于地面战道上）
    if (RealStageBridge.portalFrames > 0) {
      const tpPt = RealStageBridge.projectStagePoint(w, h, 1.35, 0, is8Bit);
      const px = tpPt.sx, py = tpPt.sy + 2;
      if (!RealStageBridge.drawSummonPropSprite(ctx, 'sum_mystic_portal', px, py, { is8Bit, height: is8Bit ? 56 : 72, alpha: 0.95 })) {
        ctx.save(); ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(px, py - 24, 16, 28, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      RealStageBridge.portalFrames -= 1;
    }
    if (typeof Stage7Runtime !== 'undefined' && Stage7Runtime.activeSpecialEncounter) {
      const uberPt = RealStageBridge.projectStagePoint(w, h, 10.65, 0, is8Bit);
      RealStageBridge.drawSummonPropSprite(ctx, 'sum_mystic_portal', uberPt.sx, uberPt.sy + 2, {
        is8Bit, height: is8Bit ? 58 : 76, filter: 'hue-rotate(138deg) saturate(2.1)', alpha: 0.88
      });
    }

    // 4. 实时读取主角在 12×3 战场中的精确透视投影坐标（彻底解决前后排流派切换后光环/护盾/祝锤/聚气球锚点错位！）
    const heroStLive = getHeroAggregatedStats();
    const liveKit = getActiveMasteryKit();
    const docLive = liveKit.doctrine || 'A';
    const heroLivePt = RealStageBridge.projectStagePoint(
      w, h,
      RealStageBridge.liveHeroPos?.x || RealStageBridge.getBaseFormationHeroX(sl?.primaryMastery, liveKit),
      RealStageBridge.liveHeroPos?.lane ?? 1,
      is8Bit
    );
    const heroAnchorX = heroLivePt.sx;
    const heroAnchorY = heroLivePt.sy;
    renderV4StageActionOverlays(ctx, heroAnchorX, heroAnchorY, RealStageBridge.frameSeq || 0, ChronicleRuntime.v4Session?.getLiveWorld?.(), is8Bit);
    // v55：地面满套/无限/梦境/凤凰/庇护光环已移至角色脚底底层 RealStageBridge.drawGroundRelicAurasLayer（严格先于精灵渲染并接入湿石 HDR 辉光）；
    // 此处仅叠加角色上半身《谜团》虚空残影、主角/随从《刚毅》寒冰晶甲与非砖化瓦尔神兵红电微芒！
    {
      const mercAliveOv = Boolean(c && c.merc && c.merc.hp > 0);
      const mercLivePt = RealStageBridge.projectStagePoint(
        w, h,
        RealStageBridge.liveMercPos?.x ?? 5.1,
        RealStageBridge.liveMercPos?.lane ?? 1,
        is8Bit
      );
      if ((heroStLive.teleport_oskill || 0) > 0 && c && c.hero.state === 'casting') {
        ctx.save();
        ctx.fillStyle = 'rgba(168, 85, 247, 0.20)';
        ctx.beginPath();
        ctx.ellipse(heroAnchorX - 12, heroAnchorY - (is8Bit ? 20 : 32), is8Bit ? 10 : 14, is8Bit ? 18 : 26, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // v75 移除人物与随从周身彩色圆圈描边（保留纯净立绘与光影）
      // v76 移除半空悬浮的 3x3 小方块粒子
    }

    // 5. 八专精常驻地面领域 / 护体雷盾 / 极地飓风甲 / 狼熊野性嗜血环 / 影散迷雾 / 时空缓速阵 / 高空霜火箭雨实时渲染
    const heroChestOff = is8Bit ? 28 : 44;
    const enemyPackLead = (RealStageBridge.liveEnemyPositions && RealStageBridge.liveEnemyPositions.length > 0)
      ? RealStageBridge.liveEnemyPositions[0]
      : { x: 7.6, lane: 1 };
    const enemyCenterPt = RealStageBridge.projectStagePoint(w, h, enemyPackLead.x + 0.35, 1, is8Bit);
    if (c) {
      if ((c.stormShieldTicks || 0) > 0) {
        RealStageBridge.drawVfxSprite(ctx, 'vfx_static_storm_shield', heroAnchorX, heroAnchorY - heroChestOff, {
          is8Bit, size: is8Bit ? 48 : 64, rot: RealStageBridge.frameSeq * 0.08, alpha: 0.52, additive: true
        });
      }
      if ((c.hurricaneArmorTicks || 0) > 0 && !(sl?.primaryMastery === 'primal_druid' && docLive === 'B')) {
        RealStageBridge.drawVfxSprite(ctx, 'vfx_primal_tornado', heroAnchorX, heroAnchorY - heroChestOff, {
          is8Bit, size: is8Bit ? 48 : 64, alpha: 0.46, additive: true
        });
      }
      // v76 移除敌方脚底常驻压扁六芒星/奇点圆盘贴图，保持地面整洁
      if ((c.arrowRainTicks || 0) > 0 && RealStageBridge.liveEnemyPositions && RealStageBridge.liveEnemyPositions.length > 0) {
        const liveEns = RealStageBridge.liveEnemyPositions;
        const isJavStorm = sl?.primaryMastery === 'valkyrie_ranger' && docLive === 'B';
        for (let ar = 0; ar < 4; ar++) {
          const tgt = liveEns[ar % liveEns.length];
          const tp = RealStageBridge.projectStagePoint(w, h, tgt.x, tgt.lane, is8Bit);
          const prog = ((RealStageBridge.frameSeq * 0.085 + ar * 0.25) % 1);
          const ax = Math.round(tp.sx - (1 - prog) * (isJavStorm ? 24 : 44));
          const ay = Math.round((tp.sy - 14) - (1 - prog) * 96);
          const vKey = isJavStorm
            ? (ar % 2 === 1 ? 'vfx_lightning_arc' : 'vfx_lightning_javelin')
            : (ar % 2 === 1 ? 'vfx_frozen_orb' : 'vfx_golden_arrow_volley');
          RealStageBridge.drawVfxSprite(ctx, vKey, ax, ay, {
            is8Bit,
            size: isJavStorm ? (ar % 2 === 1 ? (is8Bit ? 30 : 40) : (is8Bit ? 42 : 56)) : (ar % 2 === 1 ? (is8Bit ? 24 : 30) : (is8Bit ? 32 : 42)),
            rot: isJavStorm ? 1.24 : 1.10,
            alpha: Math.sin(prog * Math.PI) * 0.88,
            additive: true
          });
        }
      }
    }

    // 5b. v43 副专精 18 点【二阶战场显化】常驻视觉法器/光环/哨卫激光（HD-2D 与 FC 8-Bit 双模式同步可见）
    if (heroStLive.sec_manifested && sl?.secondaryMastery && sl.secondaryMastery !== sl.primaryMastery) {
      const sKey = sl.secondaryMastery;
      const sDoc = heroStLive.sec_doctrine || 'A';
      const shX = heroAnchorX - (is8Bit ? 16 : 22);
      const shY = heroAnchorY - heroChestOff - (is8Bit ? 14 : 20) + Math.round(Math.sin(RealStageBridge.frameSeq * 0.10) * 3);
      if (sKey === 'storm_sorcery') {
        if (sDoc === 'A') {
          RealStageBridge.drawVfxSprite(ctx, 'vfx_static_storm_shield', shX, shY, { is8Bit, size: is8Bit ? 24 : 32, rot: RealStageBridge.frameSeq * 0.14, alpha: 0.78, additive: true });
        } else {
          RealStageBridge.drawVfxSprite(ctx, 'vfx_frozen_orb', heroAnchorX, heroAnchorY - heroChestOff, { is8Bit, size: is8Bit ? 40 : 54, rot: -RealStageBridge.frameSeq * 0.09, alpha: 0.42, additive: true });
        }
      } else if (sKey === 'necrotic_artifice' && sDoc === 'B') {
        RealStageBridge.drawVfxSprite(ctx, 'vfx_necrotic_curse', shX, shY, { is8Bit, size: is8Bit ? 22 : 30, rot: RealStageBridge.frameSeq * 0.08, alpha: 0.74, additive: true });
      } else if (sKey === 'horadric_arcanist') {
        if (sDoc === 'A') {
          RealStageBridge.drawVfxSprite(ctx, 'vfx_arcane_singularity', shX, shY, { is8Bit, size: is8Bit ? 24 : 34, rot: RealStageBridge.frameSeq * 0.11, alpha: 0.76, additive: true });
        } else {
          RealStageBridge.drawVfxSprite(ctx, 'vfx_arcane_singularity', enemyCenterPt.sx, enemyCenterPt.sy - (is8Bit ? 26 : 38), { is8Bit, size: is8Bit ? 38 : 52, rot: -RealStageBridge.frameSeq * 0.12, alpha: 0.62, additive: true });
        }
      } else if (sKey === 'zealot_penitent' && sDoc === 'A') {
        const flagPt = RealStageBridge.projectStagePoint(w, h, 4.72, 0, is8Bit);
        RealStageBridge.drawVfxSprite(ctx, 'vfx_whirlwind_warcry', flagPt.sx, flagPt.sy + 1, { is8Bit, size: is8Bit ? 44 : 60, squashY: 0.38, rot: RealStageBridge.frameSeq * 0.06, alpha: 0.48, additive: true });
        ctx.save();
        ctx.strokeStyle = '#c49a5c'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(flagPt.sx, flagPt.sy + 2); ctx.lineTo(flagPt.sx, flagPt.sy - (is8Bit ? 26 : 36)); ctx.stroke();
        ctx.fillStyle = 'rgba(168, 72, 44, 0.85)';
        ctx.beginPath(); ctx.moveTo(flagPt.sx + 1, flagPt.sy - (is8Bit ? 25 : 35)); ctx.lineTo(flagPt.sx + (is8Bit ? 13 : 18), flagPt.sy - (is8Bit ? 20 : 28)); ctx.lineTo(flagPt.sx + 1, flagPt.sy - (is8Bit ? 14 : 20)); ctx.closePath(); ctx.fill();
        ctx.restore();
      } else if (sKey === 'holy_crusader') {
        if (sDoc === 'A') {
          for (let hi = 0; hi < 2; hi++) {
            const ang = RealStageBridge.frameSeq * 0.10 + hi * Math.PI;
            const hx = Math.round(heroAnchorX + Math.cos(ang) * (is8Bit ? 34 : 46));
            const hy = Math.round((heroAnchorY - heroChestOff) + Math.sin(ang) * (is8Bit ? 13 : 17));
            RealStageBridge.drawVfxSprite(ctx, 'vfx_blessed_hammer', hx, hy, { is8Bit, size: is8Bit ? 20 : 26, rot: ang * 2, alpha: 0.80, additive: true });
          }
        }
      } else if (sKey === 'shadow_assassin' && sDoc === 'A' && (RealStageBridge.frameSeq % 18 < 6) && RealStageBridge.liveEnemyPositions?.length > 0) {
        const tgt = RealStageBridge.liveEnemyPositions[0];
        const tPt = RealStageBridge.projectStagePoint(w, h, tgt.x, tgt.lane, is8Bit);
        for (const [sxLog, sLn] of [[3.56, 0], [3.92, 2]]) {
          const sPt = RealStageBridge.projectStagePoint(w, h, sxLog, sLn, is8Bit);
          const mx = Math.round((sPt.sx + tPt.sx) / 2), my = Math.round((sPt.sy + tPt.sy) / 2 - 18);
          RealStageBridge.drawVfxSprite(ctx, 'vfx_lightning_arc', mx, my, { is8Bit, size: Math.max(36, Math.round(Math.hypot(tPt.sx - sPt.sx, tPt.sy - sPt.sy) * 0.65)), rot: Math.atan2(tPt.sy - sPt.sy, tPt.sx - sPt.sx), alpha: 0.78, additive: true });
        }
      } else if (sKey === 'valkyrie_ranger' && sDoc === 'B') {
        RealStageBridge.drawVfxSprite(ctx, 'vfx_lightning_javelin', enemyCenterPt.sx, enemyCenterPt.sy - (is8Bit ? 24 : 34), { is8Bit, size: is8Bit ? 34 : 46, rot: 1.35, alpha: 0.72, additive: true });
      } else if (sKey === 'primal_druid' && sDoc === 'A') {
        RealStageBridge.drawVfxSprite(ctx, 'vfx_primal_tornado', heroAnchorX, heroAnchorY - heroChestOff, { is8Bit, size: is8Bit ? 42 : 56, alpha: 0.38, additive: true });
      }
    }

    // 6. 第5专精路线A【撒卡兰姆祝锤】：金色翼锤严格围绕圣骑士当前中场真身螺旋公转横扫敌阵（路线B近战绝不渲染祝锤！）
    if (sl?.primaryMastery === 'holy_crusader' && docLive !== 'B' && this.orbitingHammers > 0) {
      const cx = heroAnchorX, cy = heroAnchorY - heroChestOff;
      for (let i = 0; i < this.orbitingHammers; i++) {
        const ang = (RealStageBridge.frameSeq * 0.11) + (i * Math.PI * 2 / this.orbitingHammers);
        const rx = 50 + i * 20;
        const ry = 19 + i * 6;
        const hx = Math.round(cx + Math.cos(ang) * rx);
        const hy = Math.round(cy + Math.sin(ang) * ry);
        RealStageBridge.drawVfxSprite(ctx, 'vfx_blessed_hammer', hx, hy, {
          is8Bit, size: is8Bit ? 28 : 36, rot: ang + RealStageBridge.frameSeq * 0.24, alpha: 0.94, additive: true
        });
      }
    }

    // 7. 第6专精【夜帷刺客】：路线B围绕前排真身旋转武学三聚气球；路线A围绕后排哨卫塔齐射雷光束
    if (sl?.primaryMastery === 'shadow_assassin') {
      if (docLive === 'B') {
        const liveOrbs = Math.min(6, Math.max(0, Number(typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.martialCharges : this.martialCharges) || 0));
        for (let cIdx = 0; cIdx < liveOrbs; cIdx++) {
          const ang = (RealStageBridge.frameSeq * 0.16) + (cIdx * Math.PI * 2) / Math.max(1, liveOrbs);
          const ox = heroAnchorX + Math.cos(ang) * 22;
          const oy = heroAnchorY - 24 + Math.sin(ang) * 9;
          if (!RealStageBridge.drawVfxSprite(ctx, 'vfx_frozen_orb', ox, oy, { is8Bit, size: is8Bit ? 14 : 18, rot: ang, alpha: 0.92, additive: true })) {
            ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(ox, oy, 3.5, 0, Math.PI * 2); ctx.fill();
          }
        }
      } else if (this.sentryLaserFrames > 0) {
        // v62 刺客哨卫电弧减闪修复：不在 Tone-mapping 后叠加 5 道 125px@0.92 高亮白电条，改为每帧最多 2 座轮值哨卫发射纤细青蓝电束
        const sLanes = [0, 2, 1, 0, 2];
        const totalS = Math.min(5, this.activeSentries);
        const maxBeams = Math.min(2, totalS);
        const phaseBase = Math.floor((Game.combat?.tick || 0) / 2);
        for (let b = 0; b < maxBeams; b++) {
          const sIdx = (phaseBase + b * 2) % totalS;
          const sPt = RealStageBridge.projectStagePoint(w, h, 3.68 + sIdx * 0.36, sLanes[sIdx], is8Bit);
          const tPt = RealStageBridge.projectStagePoint(w, h, 7.45 + (sIdx % 2) * 0.65, (sIdx + 1) % 3, is8Bit);
          const sx = sPt.sx, sy = sPt.sy - 18;
          const tx = tPt.sx, ty = tPt.sy - 22;
          const dist = Math.max(40, Math.hypot(tx - sx, ty - sy));
          const ang = Math.atan2(ty - sy, tx - sx);
          ctx.save();
          ctx.strokeStyle = 'rgba(94, 234, 212, 0.42)';
          ctx.lineWidth = is8Bit ? 1.5 : 1.25;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.restore();
          RealStageBridge.drawVfxSprite(ctx, 'vfx_lightning_arc', (sx + tx) * 0.5, (sy + ty) * 0.5, {
            is8Bit, size: Math.min(64, Math.round(dist * 0.46)), rot: ang, alpha: 0.34, additive: true
          });
        }
        this.sentryLaserFrames -= 1;
      }
    }

    if (typeof Stage7Runtime !== 'undefined') {
      drawUberAndAffixOverlays(ctx, w, h, mode);
    }
  },

};

export const PandemoniumStageOverlayRenderer: any = {
  drawUberAndAffixOverlays(ctx, w, h, mode) {
    // 红门崔斯特瑞姆或地表魔君降临时的绯红深渊雾气演出
    if (this.activeSpecialEncounter) {
      ctx.save();
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.42)';
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
      ctx.restore();
    }
    // v75 取消敌方脚下彩色定位光圈（光环词缀已在怪物头顶铭牌清晰标注）
    // 闪电强化（LE）受击放射充能弹电弧火花
    if (this.boltSparkFrames > 0) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const bx = Math.round(w * (0.45 + i * 0.08));
        const by = Math.round(h * (0.52 + (i % 2) * 0.16));
        ctx.strokeRect(bx, by, 6, 6);
      }
      this.boltSparkFrames -= 1;
    }
  },

};

export function drawUberAndAffixOverlays(ctx: CanvasRenderingContext2D, w: number, h: number, mode: string) {
  return PandemoniumStageOverlayRenderer.drawUberAndAffixOverlays.call(Stage7Runtime, ctx, w, h, mode);
}

export function drawChronicleStageOverlays(ctx: CanvasRenderingContext2D, w: number, h: number, mode: string) {
  return ChronicleStageOverlayRenderer.drawStageOverlays.call(ChronicleRuntime, ctx, w, h, mode);
}

// v68 全局 Canvas2D 几何半径防负护栏：彻底根除任何极端帧时序下 arc / ellipse / createRadialGradient 抛出 IndexSizeError
export function installSafeCanvasGeometryGuard() {
  if (typeof CanvasRenderingContext2D === 'undefined') return;
  const proto = CanvasRenderingContext2D.prototype as any;
  if (proto.__pdSafeGeomGuarded) return;
  proto.__pdSafeGeomGuarded = true;
  const origArc = proto.arc;
  if (typeof origArc === 'function') {
    proto.arc = function (x: number, y: number, r: number, sAngle: number, eAngle: number, ccw?: boolean) {
      const safeR = Number.isFinite(r) ? Math.max(0.001, r) : 0.001;
      return origArc.call(this, x, y, safeR, sAngle, eAngle, ccw);
    };
  }
  const origEllipse = proto.ellipse;
  if (typeof origEllipse === 'function') {
    proto.ellipse = function (x: number, y: number, rx: number, ry: number, rot: number, sAngle: number, eAngle: number, ccw?: boolean) {
      const sRx = Number.isFinite(rx) ? Math.max(0.001, rx) : 0.001;
      const sRy = Number.isFinite(ry) ? Math.max(0.001, ry) : 0.001;
      return origEllipse.call(this, x, y, sRx, sRy, rot, sAngle, eAngle, ccw);
    };
  }
  const origRadGrad = proto.createRadialGradient;
  if (typeof origRadGrad === 'function') {
    proto.createRadialGradient = function (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) {
      const sr0 = Number.isFinite(r0) ? Math.max(0, r0) : 0;
      const sr1 = Number.isFinite(r1) ? Math.max(0.001, r1) : 0.001;
      return origRadGrad.call(this, x0, y0, sr0, x1, y1, sr1);
    };
  }
}
installSafeCanvasGeometryGuard();

export const RealStageBridge: any = {
  tier: 'hd2d_diorama',
  lastTickTimeMs: nowMonotonicMs(),
  rafId: null,
  pops: [],
  lootBeams: [],
  recentRelicDrops: [],
  breakFlashFrames: 0,
  _breakFlashPeak: 14,
  impactShakeFrames: 0,
  impactShakeAmp: 0,
  dashGhostFrames: 0,
  dashDir: 1,
  ascensionFlashFrames: 0,
  ascensionLabel: '',
  triggerImpactShake(frames = 3, amp = 2.0) {
    this.impactShakeFrames = Math.max(this.impactShakeFrames || 0, Math.min(8, Math.round(frames)));
    this.impactShakeAmp = Math.max(this.impactShakeAmp || 0, Math.min(4.2, Number(amp) || 2.0));
  },
  triggerBreakpointAscensionFx(title: string, sub = '') {
    this.ascensionFlashFrames = 34;
    this.ascensionLabel = title;
    this.triggerImpactShake(4, 2.2);
    const hx = this.liveHeroPos?.x || 2.2;
    this.pops.push({ text: `⚡档位突破: ${title}`, x: hx, lane: 0, color: '#fde047', ttl: 40 });
    if (sub) {
      this.pops.push({ text: sub, x: hx + 0.15, lane: 1, color: '#6ee7b7', ttl: 34 });
    }
    for (let i = 0; i < 16; i++) {
      const ang = (i * Math.PI * 2) / 16;
      const spd = 1.6 + (i % 3) * 0.9;
      this.spawnHd2dParticle({
        x: 210 + Math.cos(ang) * 14,
        y: 235 + Math.sin(ang) * 8,
        vx: Math.cos(ang) * spd,
        vy: -1.8 - Math.abs(Math.sin(ang)) * 2.2,
        grav: 0.08,
        floorY: 285,
        bounce: 0.3,
        size: 2.2,
        color: i % 2 === 0 ? '#fde047' : '#34d399',
        maxLife: 24,
        streak: true
      });
    }
  },
  lastKnownBrokenIds: new Set(),
  frameSeq: 0,
  portalFrames: 0,
  horkBeamFrames: 0,
  nanoBananaRaw: createRuntimeNanoBananaBank(),
  burstFx: [],
  imgCache: { hd2d_units: {}, fc8_units: {}, hd2d_stages: {}, fc8_stages: {}, hd2d_vfx: {}, fc8_vfx: {}, fc8_icons: {} },
  assetsPreloaded: false,

  preloadNanoBananaAssets() {
    if (this.assetsPreloaded || typeof Image === 'undefined') {
      this.assetsPreloaded = true;
      return Promise.resolve();
    }
    this.assetsPreloaded = true;
    const tasks = [];
    const loadOne = (uri, assignFn) => new Promise<void>(resolve => {
      try {
        const im = new Image();
        im.onload = () => { assignFn(im); resolve(); };
        im.onerror = () => resolve();
        im.src = uri;
      } catch (_) { resolve(); }
    });
    for (const grp of ['hd2d_units', 'fc8_units', 'hd2d_vfx', 'fc8_vfx']) {
      const srcMap = this.nanoBananaRaw[grp] || {};
      for (const [k, meta] of Object.entries<any>(srcMap)) {
        if (meta && meta.uri) {
          tasks.push(loadOne(meta.uri, im => {
            let img: HTMLImageElement | HTMLCanvasElement = im;
            // HD 德鲁伊人形原图朝左；加载时统一为朝右，不改战斗与特效方向。
            if (grp === 'hd2d_units' && k === 'primal_druid') {
              const canvas = document.createElement('canvas');
              canvas.width = im.naturalWidth;
              canvas.height = im.naturalHeight;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.translate(canvas.width, 0);
                ctx.scale(-1, 1);
                ctx.drawImage(im, 0, 0);
                img = canvas;
              }
            }
            this.imgCache[grp][k] = { img, w: meta.w, h: meta.h };
          }));
        }
      }
    }
    for (const grp of ['hd2d_stages', 'fc8_stages']) {
      const srcMap = this.nanoBananaRaw[grp] || {};
      for (const [actK, uri] of Object.entries(srcMap)) {
        if (uri) {
          tasks.push(loadOne(uri, im => { this.imgCache[grp][actK] = im; }));
        }
      }
    }
    const fc8IconMap = this.nanoBananaRaw.fc8_icons || {};
    for (const [ik, rawVal] of Object.entries(fc8IconMap)) {
      const uri = typeof rawVal === 'string' ? rawVal : (rawVal && (rawVal as any).uri ? (rawVal as any).uri : '');
      if (uri) {
        tasks.push(loadOne(uri, im => { this.imgCache.fc8_icons[ik] = im; }));
      }
    }
    const timeout = new Promise(resolve => setTimeout(resolve, 220));
    return Promise.race([Promise.all(tasks), timeout]);
  },

  getActiveSceneActNum(forceAct = null) {
    if (forceAct && forceAct >= 1 && forceAct <= 5) return forceAct;
    if (typeof Stage7Runtime !== 'undefined' && Stage7Runtime.activeSpecialEncounter) return 4;
    const curNode = (typeof Game !== 'undefined' && Game.mapNodes) ? Game.mapNodes[Game.currentNodeIndex || 0] : null;
    if (curNode && curNode.act >= 1 && curNode.act <= 5) return curNode.act;
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
      const dn = ChronicleRuntime.getCurrentDagNode();
      if (dn && dn.act >= 1 && dn.act <= 5) return dn.act;
    }
    return 1;
  },

  getActiveStageKey(forceAct = null, is8Bit = this.tier === 'fc_8bit') {
    if (forceAct != null) return String(forceAct);
    const bank = is8Bit ? this.nanoBananaRaw.fc8_stages : this.nanoBananaRaw.hd2d_stages;
    const curr = Game.mapNodes?.[Game.currentNodeIndex || 0];
    for (const key of [Stage7Runtime.activeSpecialEncounter?.stageKey, curr?.stageKey]) {
      if (typeof key === 'string' && Object.prototype.hasOwnProperty.call(bank, key)) return key;
    }
    return String(this.getActiveSceneActNum());
  },
  getStageDecorAct(forceAct = null, is8Bit = this.tier === 'fc_8bit') {
    return stageScenes.get(this.getActiveStageKey(forceAct, is8Bit))?.decor ?? Number(this.getActiveSceneActNum(forceAct));
  },

  smoothHeroX: null,
  lastFormationSig: '',
  liveHeroPos: { x: 2.15, lane: 1 },
  liveMercPos: { x: 4.95, lane: 1 },
  cultVisualGrade: 'grim_cult', // 'grim_cult' (冷峻邪典低饱和移轴暗调) | 'ember_gothic' (余烬哥特)

  toggleCultVisualGrade() {
    this.cultVisualGrade = this.cultVisualGrade === 'grim_cult' ? 'ember_gothic' : 'grim_cult';
    const btn = document.getElementById('btnToggleCultGrade');
    if (btn) {
      btn.textContent = this.cultVisualGrade === 'grim_cult' ? '🎨 画风: 冷峻邪典 Cult' : '🎨 画风: 余烬哥特原色';
    }
    showToast(this.cultVisualGrade === 'grim_cult'
      ? '已切换至【冷峻邪典 Cult 滤镜】：低饱和冷铁明暗对比 + 八方移轴景深暗角 + 三段骨骼切片动态配饰'
      : '已切换至【余烬哥特原色】：保留暖金烛火饱和度与三段骨骼切片动画', 'info');
  },

  // 三段式网格切片骨骼变形渲染（对单张 Nano Banana 写实立绘实时施加头肩/胸武/披风下摆独立相位呼吸、蓄力后倾与挥砍前突剪切！）
  drawSlicedPuppetSprite(ctx, img, drawW, drawH, opts: Record<string, any> = {}) {
    // v45 防撕裂连续骨骼形变：废除将立绘横向硬切成 3 条错位平移的做法，改用脚底 (0,0) 锚定的连续仿射倾斜与弹性呼吸缩放，彻底根除武器/法杖/披风横向断层撕裂！
    const phaseSeed = opts.phaseSeed || 0;
    const tSec = (typeof this.smoothTimeSec === 'number' && Number.isFinite(this.smoothTimeSec))
      ? this.smoothTimeSec
      : (this.frameSeq * 0.0167);
    const breath = Math.sin(tSec * 3.2 + phaseSeed);
    const sway = Math.sin(tSec * 2.1 + phaseSeed + 1.1);
    const isWindup = opts.phase === 'windup';
    const isActive = opts.phase === 'active';
    const isHit = opts.phase === 'hit_stun';
    const isTurret = Boolean(opts.isTurret);

    let scaleX = 1.0;
    let scaleY = 1.0;
    let shearX = 0.0;
    if (!isTurret) {
      if (isActive) {
        // 近战挥砍前倾突刺 (-0.058)；远程施法/射箭保持稳健重心微仰释放 (-0.020)
        shearX = opts.isMelee ? -0.058 : -0.020;
        scaleX = opts.isMelee ? 1.032 : 1.012;
        scaleY = opts.isMelee ? 0.985 : 1.008;
      } else if (isWindup) {
        shearX = 0.042;
        scaleX = 0.986;
        scaleY = 1.020;
      } else if (isHit) {
        shearX = 0.068;
        scaleX = 1.018;
        scaleY = 0.976;
      } else {
        shearX = sway * 0.011;
        scaleY = 1.0 + breath * 0.013;
        scaleX = 1.0 - breath * 0.006;
      }
    }
    ctx.save();
    ctx.transform(scaleX, 0, shearX, scaleY, 0, 0);
    ctx.drawImage(img, -drawW * 0.5, -drawH, drawW, drawH);
    ctx.restore();
  },

  // 程序化 Canvas/SVG 级矢量动态配饰叠层（八方旅人风旋转几何 Boost 法阵环、飘动邪典残破披风尾带、武器挥砍寒芒弧与受击破防碎晶！）
  drawProceduralCultOrnaments(ctx, u, cx, footY, drawW, drawH, dir, sc) {
    if (u.hideOverheadBars) return;
    ctx.save();
    // v75 移除施法/蓄力时人物与怪脚下的几何定位圆环

    // 2. 主角与随从身后随风猎猎摆动的暗黑残破圣带/披风飘带 (Procedural Cloth Pennant)
    if ((u.id === 'sorc' || u.id === 'merc') && !u.isTurret) {
      const anchorX = cx - dir * Math.round(drawW * 0.18);
      const anchorY = footY - Math.round(drawH * 0.62);
      const w1 = Math.sin(this.frameSeq * 0.14 + u.x) * 6 * sc;
      const w2 = Math.cos(this.frameSeq * 0.11 + u.x) * 9 * sc;
      ctx.strokeStyle = u.id === 'sorc' ? 'rgba(155, 44, 44, 0.58)' : 'rgba(120, 113, 108, 0.50)';
      ctx.lineWidth = Math.max(1.5, 2.4 * sc);
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY);
      ctx.quadraticCurveTo(anchorX - dir * (11 * sc), anchorY + 8 * sc + w1 * 0.4, anchorX - dir * (21 * sc), anchorY + 14 * sc + w2 * 0.5);
      ctx.stroke();
    }

    // 3. 出招爆发帧：仅真实近战挥砍单位绘制金属寒芒刀弧；远程施法/弓标单位在武器发射口绽放凝聚法印星芒！
    if (u.phase === 'active' && !u.isTurret) {
      if (this.isUnitMeleeActor(u)) {
        const slashCol = u.team === 'ally' ? 'rgba(226, 232, 240, 0.72)' : 'rgba(248, 113, 113, 0.68)';
        ctx.strokeStyle = slashCol;
        ctx.lineWidth = Math.max(1.6, 2.6 * sc);
        ctx.beginPath();
        ctx.arc(cx + dir * Math.round(drawW * 0.16), footY - Math.round(drawH * 0.52), Math.max(14, drawH * 0.38), dir > 0 ? -0.85 : Math.PI - 0.85, dir > 0 ? 0.75 : Math.PI + 0.75);
        ctx.stroke();
      }
    }

    // v76 移除受击硬直时半空漂浮的 3x3 像素小方块
    ctx.restore();
  },

  // v39：五幕专属冷峻邪典建筑前景视差与环境微细节层（HD-2D 矢量明暗剪影 + FC 8-Bit 整数像素阶梯块）
  drawCultArchitecturalOverlay(ctx, w, h, shake = 0, is8Bit = false, forceAct = null) {
    const actNum = this.getStageDecorAct(forceAct, is8Bit);
    const t = this.frameSeq || 0;
    ctx.save();
    if (is8Bit) {
      ctx.imageSmoothingEnabled = false;
      const stepT = Math.floor(t / 6);
      if (actNum === 1) {
        // 第一幕（鲜血修道院残垣）：像素铁吊笼锁链微摆 + 斜向冷雨像素点
        const sway = (stepT % 4 === 1) ? 2 : (stepT % 4 === 3 ? -2 : 0);
        ctx.fillStyle = '#07080b';
        for (const bx of [Math.round(w * 0.13), Math.round(w * 0.87)]) {
          for (let y = 0; y < 30; y += 4) ctx.fillRect(bx + sway + shake, y, 3, 3);
          ctx.fillRect(bx - 7 + sway + shake, 30, 17, 3);
          ctx.fillRect(bx - 7 + sway + shake, 48, 17, 3);
          for (const ox of [-7, -1, 5, 8]) ctx.fillRect(bx + ox + sway + shake, 33, 2, 15);
        }
        ctx.fillStyle = 'rgba(165, 184, 206, 0.22)';
        for (let i = 0; i < 16; i++) {
          const rx = ((i * 73 + stepT * 11) % (w - 16)) + 8;
          const ry = ((i * 41 + stepT * 17) % (h - 24)) + 8;
          ctx.fillRect(rx, ry, 1, 5);
        }
      } else if (actNum === 2) {
        // 第二幕（异端星象骸骨古墓）：顶部蚀刻青铜垂摆与飘落骨灰像素尘
        const pendX = Math.round(w * 0.50) + ((stepT % 6 < 3) ? -2 : 2) + shake;
        ctx.fillStyle = 'rgba(168, 136, 78, 0.28)';
        for (let y = 0; y < 22; y += 4) ctx.fillRect(pendX, y, 2, 3);
        ctx.fillRect(pendX - 6, 22, 14, 2);
        ctx.fillStyle = 'rgba(214, 198, 168, 0.22)';
        for (let i = 0; i < 12; i++) {
          const dx = ((i * 89 + stepT * 3) % (w - 20)) + 10;
          const dy = ((i * 53 + stepT * 5) % (h - 30)) + 12;
          ctx.fillRect(dx, dy, 2, 2);
        }
      } else if (actNum === 3) {
        // 第三幕（腐化血祭大圣堂）：垂落骸骨图腾链 + 贴地腐沼毒雾像素带
        ctx.fillStyle = '#080b09';
        for (const tx of [Math.round(w * 0.10), Math.round(w * 0.90)]) {
          for (let y = 0; y < 28; y += 4) ctx.fillRect(tx + shake, y, 2, 3);
          ctx.fillRect(tx - 4 + shake, 28, 10, 6);
        }
        ctx.fillStyle = 'rgba(116, 148, 118, 0.12)';
        const fogOff = (stepT * 4) % 32;
        for (let x = -32 + fogOff; x < w; x += 32) {
          ctx.fillRect(x, Math.round(h * 0.72), 20, 4);
        }
      } else if (actNum === 4) {
        // 第四幕（混沌硫磺骸骨大教堂）：黑铁尖刺拱角 + 上升炼狱余烬像素星
        ctx.fillStyle = '#060506';
        for (let s = 0; s < 5; s++) {
          ctx.fillRect(18 + s * 18 + shake, 0, 3, 14 - s * 2);
          ctx.fillRect(w - 22 - s * 18 + shake, 0, 3, 14 - s * 2);
        }
        ctx.fillStyle = 'rgba(232, 92, 48, 0.34)';
        for (let i = 0; i < 12; i++) {
          const ex = ((i * 83 + stepT * 5) % (w - 24)) + 12;
          const ey = h - 14 - ((i * 37 + stepT * 7) % Math.max(40, h - 30));
          ctx.fillRect(ex, ey, 2, 2);
        }
      } else {
        // 第五幕（亚瑞特日蚀冻土与世界之石）：斜掠冻土灰雪 + 两侧世界之石暗红冷晶脉冲
        ctx.fillStyle = 'rgba(220, 38, 56, 0.16)';
        ctx.fillRect(0, Math.round(h * 0.44), 10, Math.round(h * 0.34));
        ctx.fillRect(w - 10, Math.round(h * 0.44), 10, Math.round(h * 0.34));
        ctx.fillStyle = 'rgba(224, 234, 244, 0.30)';
        for (let i = 0; i < 18; i++) {
          const sx = ((i * 67 + stepT * 13) % (w - 12)) + 6;
          const sy = ((i * 43 + stepT * 9) % (h - 16)) + 6;
          ctx.fillRect(sx, sy, 3, 2);
        }
      }
      ctx.restore();
      return;
    }

    // HD-2D 模式：多层哥特建筑前景剪影视差 + 章节专属邪典氛围光效
    if (actNum === 1) {
      // 第一幕（鲜血修道院残垣）：前景微摆的锈铁审讯吊笼剪影、冷雨斜丝与两侧铁火盆冷琥珀呼吸地光
      for (const [fx, phase] of [[w * 0.085, 0.0], [w * 0.915, 1.9]]) {
        const ang = Math.sin(t * 0.024 + phase) * 0.045;
        ctx.save();
        ctx.translate(fx + shake, 0);
        ctx.rotate(ang);
        ctx.strokeStyle = 'rgba(8, 9, 12, 0.78)';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 34); ctx.stroke();
        ctx.fillStyle = 'rgba(10, 11, 14, 0.74)';
        ctx.fillRect(-10, 34, 20, 3.5);
        ctx.fillRect(-10, 56, 20, 3.5);
        ctx.lineWidth = 1.4;
        for (const rx of [-9, -3, 3, 9]) {
          ctx.beginPath(); ctx.moveTo(rx, 36); ctx.lineTo(rx, 57); ctx.stroke();
        }
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(176, 196, 218, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 24; i++) {
        const rx = ((i * 61 + t * 5.5) % (w + 40)) - 20;
        const ry = ((i * 47 + t * 9.2) % (h + 20)) - 10;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + 13);
      }
      ctx.stroke();
      const pulse = 0.10 + Math.sin(t * 0.09) * 0.03;
      for (const bx of [w * 0.07, w * 0.93]) {
        const bg = ctx.createRadialGradient(bx + shake, h * 0.84, 3, bx + shake, h * 0.84, 72);
        bg.addColorStop(0, `rgba(218, 126, 52, ${pulse})`);
        bg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = bg;
        ctx.fillRect(bx - 75, h * 0.56, 150, h * 0.44);
      }
    } else if (actNum === 2) {
      // 第二幕（异端星象骸骨古墓）：顶部悬垂微摆的青铜星轨铅锤剪影、石墓浮尘与香炉冷烟
      const cx = w * 0.50 + shake;
      const swing = Math.sin(t * 0.02) * 11;
      ctx.strokeStyle = 'rgba(156, 126, 72, 0.24)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx, -18, 56, 0.22 * Math.PI, 0.78 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx + swing, 32);
      ctx.stroke();
      ctx.fillStyle = 'rgba(176, 142, 82, 0.30)';
      ctx.beginPath();
      ctx.arc(cx + swing, 35, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // v76 移除半空漂浮黄褐色小方块
    } else if (actNum === 3) {
      // 第三幕（腐化血祭大圣堂）：上缘枯藤骸骨挂饰剪影与贴地缓慢流淌的腐沼冷雾
      ctx.strokeStyle = 'rgba(9, 12, 10, 0.76)';
      ctx.lineWidth = 2;
      for (const [vx, ph] of [[w * 0.06, 0.4], [w * 0.94, 2.2]]) {
        const sw = Math.sin(t * 0.025 + ph) * 3;
        ctx.beginPath();
        ctx.moveTo(vx + shake, 0);
        ctx.quadraticCurveTo(vx + sw + shake, 22, vx + sw * 1.3 + shake, 44);
        ctx.stroke();
      }
      const mistAlpha = 0.11 + Math.sin(t * 0.03) * 0.03;
      const mg = ctx.createLinearGradient(0, h * 0.64, 0, h * 0.92);
      mg.addColorStop(0, 'rgba(0, 0, 0, 0)');
      mg.addColorStop(0.55, `rgba(118, 138, 122, ${mistAlpha})`);
      mg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = mg;
      ctx.fillRect(0, h * 0.64, w, h * 0.28);
    } else if (actNum === 4) {
      // 第四幕（混沌硫磺骸骨大教堂）：顶部黑铁荆棘肋拱剪影、地面玄武岩法阵暗火脉动与飘升余烬
      ctx.fillStyle = 'rgba(7, 6, 7, 0.80)';
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(74, 0); ctx.quadraticCurveTo(22, 18, 0, 58); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(w, 0); ctx.lineTo(w - 74, 0); ctx.quadraticCurveTo(w - 22, 18, w, 58); ctx.closePath(); ctx.fill();
      const sealGlow = 0.09 + Math.sin(t * 0.06) * 0.035;
      const sg = ctx.createRadialGradient(w * 0.5 + shake, h * 0.84, 6, w * 0.5 + shake, h * 0.84, w * 0.28);
      sg.addColorStop(0, `rgba(210, 56, 28, ${sealGlow})`);
      sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(w * 0.2, h * 0.66, w * 0.6, h * 0.34);
      // v76 移除半空漂浮橙黄色余烬小方块
    } else {
      // 第五幕（亚瑞特日蚀冻土与世界之石）：斜向暴雪灰烬粒子 + 两侧世界之石暗红晶簇冷光脉动
      const crys = 0.13 + Math.sin(t * 0.05) * 0.04;
      for (const cx0 of [0, w]) {
        const cg = ctx.createRadialGradient(cx0 + shake, h * 0.66, 4, cx0 + shake, h * 0.66, 105);
        cg.addColorStop(0, `rgba(188, 28, 48, ${crys})`);
        cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = cg;
        ctx.fillRect(cx0 - 110, h * 0.36, 220, h * 0.58);
      }
      ctx.fillStyle = 'rgba(222, 232, 242, 0.28)';
      for (let i = 0; i < 22; i++) {
        const sx = ((i * 67 + t * 2.8) % (w + 24)) - 12;
        const sy = ((i * 41 + t * 1.7) % (h + 16)) - 8;
        ctx.fillRect(sx, sy, 2.3, 1.4);
      }
    }
    ctx.restore();
  },

  // 八方旅人 Tilt-Shift 微距移轴景深暗角 + 冷峻邪典 Cult 明暗调色后处理层
  applyCultPostGrading(ctx, w, h, is8Bit = false) {
    if (is8Bit) {
      // FC 8-Bit 硬派邪典暗角：四周整数像素暗框 + CRT 扫描线强化
      ctx.save();
      ctx.fillStyle = 'rgba(4, 6, 10, 0.34)';
      ctx.fillRect(0, 0, w, 10);
      ctx.fillRect(0, h - 12, w, 12);
      ctx.fillRect(0, 10, 12, h - 22);
      ctx.fillRect(w - 12, 10, 12, h - 22);
      ctx.restore();
      return;
    }
    ctx.save();
    // 1. 顶部与底部 Tilt-Shift 移轴景深黑雾渐变带（营造微缩立体箱庭压迫感）
    const topVig = ctx.createLinearGradient(0, 0, 0, h * 0.28);
    topVig.addColorStop(0, this.cultVisualGrade === 'grim_cult' ? 'rgba(4, 7, 12, 0.72)' : 'rgba(8, 6, 5, 0.52)');
    topVig.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = topVig;
    ctx.fillRect(0, 0, w, Math.round(h * 0.28));

    const botVig = ctx.createLinearGradient(0, h * 0.74, 0, h);
    botVig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    botVig.addColorStop(1, this.cultVisualGrade === 'grim_cult' ? 'rgba(5, 6, 9, 0.78)' : 'rgba(10, 7, 5, 0.56)');
    ctx.fillStyle = botVig;
    ctx.fillRect(0, Math.round(h * 0.74), w, Math.round(h * 0.26));

    // 2. 冷峻邪典模式专属：冷铁青灰暗部洗色 + 两侧深渊暗角 + 胶片粗颗粒噪点
    if (this.cultVisualGrade === 'grim_cult') {
      const rad = ctx.createRadialGradient(w * 0.5, h * 0.54, w * 0.18, w * 0.5, h * 0.54, w * 0.62);
      rad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      rad.addColorStop(1, 'rgba(6, 10, 16, 0.56)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, w, h);

      // 35mm 冷灰胶片微粒
      ctx.fillStyle = 'rgba(203, 213, 225, 0.045)';
      for (let g = 0; g < 26; g++) {
        const gx = ((this.frameSeq * 73 + g * 97) % w);
        const gy = ((this.frameSeq * 41 + g * 53) % h);
        ctx.fillRect(gx, gy, 2, 1);
      }
    }
    ctx.restore();
  },

  projectStagePoint(w, h, x, lane, is8Bit = false) {
    const clampedLane = Math.max(0, Math.min(2, Number(lane) || 0));
    if (is8Bit) {
      return {
        sx: Math.round(30 + ((x - 0.5) / 11) * (w - 60)),
        sy: Math.round(h * 0.67 + clampedLane * (h * 0.115)),
        sc: 1.0
      };
    }
    const d = clampedLane / 2;
    const rw = (w - 68) * (0.80 + d * 0.20);
    const rl = (w - rw) / 2;
    return {
      sx: Math.round(rl + ((x - 0.5) / 11) * rw),
      sy: Math.round(h * 0.67 + d * (h * 0.23)),
      sc: 0.88 + d * 0.26
    };
  },

  // 判定战场单位是否为贴身肉搏挥砍动作（远程施法者/弓标手在后排施法时绝不向前跨步劈出近战刀芒弧！）
  isUnitMeleeActor(u) {
    if (!u || u.isTurret || u.isFloatingTotem) return false;
    if (u.id === 'sorc' || u.kind === 'sorc') return Boolean(u.isMeleeAct);
    if (u.kind === 'merc') return u.mercType !== 'act1_rogue' && u.mercType !== 'act3_ironwolf';
    if (u.team === 'enemy') {
      if (u.isPrimeBoss || u.isUber) return u.combatRole !== 'ranged_caster' && u.combatRole !== 'hexer_curser';
      return u.combatRole !== 'ranged_archer' && u.combatRole !== 'ranged_caster' && u.combatRole !== 'hexer_curser';
    }
    return true;
  },

  // 计算任意战场单位的真实视觉锚点（与 drawHd2dLitUnit / drawFc8Bit 尺寸及出招位移 1:1 严格对齐）
  getUnitAnchors(u, projPt, is8Bit = false) {
    const p = projPt(u.x, u.lane);
    const sc = (u.scale || 1) * (p.sc || 1);
    const dir = u.team === 'ally' ? 1 : -1;
    const isBoss = Boolean(u.isPrimeBoss || u.isUber);
    const isMeleeUnit = this.isUnitMeleeActor(u);
    const lungePx = u.isTurret ? 0 : (u.phase === 'active'
      ? dir * Math.round((isMeleeUnit ? (is8Bit ? 8 : 9) : 2) * (is8Bit ? 1 : (p.sc || 1)))
      : (u.phase === 'hit_stun' ? -dir * (is8Bit ? 5 : 6) : 0));
    let drawH = 68;
    let drawW = 46;
    if (is8Bit) {
      const hMult = isBoss ? 1.62 : ((u.isElite || u.kind === 'golem' || u.mercType === 'act5_barbarian' || u.summonKey === 'sum_grizzly') ? 1.16 : (u.isSummon ? 0.86 : 1.0));
      drawH = Math.min(isBoss ? 94 : 78, Math.round(55 * hMult));
    } else {
      const baseTall = u.hideOverheadBars ? 72 : (isBoss ? 132 : (u.isElite ? 94 : (u.isTurret ? 54 : 84)));
      drawH = Math.min(isBoss ? 162 : 122, Math.round(baseTall * sc));
    }
    const cx = p.sx + lungePx;
    if (u.denseHeight) drawH = Math.min(drawH, u.denseHeight);
    drawW = Math.round(drawH * 0.68);
    const footY = p.sy + (is8Bit ? 2 : (isBoss ? 8 : 5));
    const chestY = Math.round(footY - drawH * 0.54);
    const muzzleY = Math.round(footY - drawH * (u.isTurret ? 0.66 : 0.63));
    const muzzleX = Math.round(cx + dir * Math.max(12, drawW * 0.36));
    const headTopY = Math.round(footY - drawH - (is8Bit ? 8 : 10));
    return { sx: cx, sy: p.sy, sc: p.sc || 1, dir, footY, chestY, muzzleX, muzzleY, headTopY, drawW, drawH };
  },

  resolveLiveTargetCoord(rawX, rawLane) {
    if (rawX <= 2.65 && this.liveHeroPos) {
      return { x: this.liveHeroPos.x, lane: this.liveHeroPos.lane };
    }
    if (rawX >= 6.45 && this.liveEnemyPositions && this.liveEnemyPositions.length > 0) {
      let best = this.liveEnemyPositions[0];
      let bestD = 999;
      for (const ep of this.liveEnemyPositions) {
        const d = Math.abs(ep.lane - rawLane) * 1.2 + Math.abs(ep.x - rawX) * 0.35;
        if (d < bestD) {
          bestD = d;
          best = ep;
        }
      }
      return { x: best.x, lane: best.lane };
    }
    return { x: rawX, lane: rawLane };
  },

  getUnitSprite(u, is8Bit) {
    const bank = is8Bit ? this.imgCache.fc8_units : this.imgCache.hd2d_units;
    const key = this.resolveUnitAssetKey(u, is8Bit);
    const sp = key && bank[key];
    if (imageReady(sp?.img)) return sp;
    return u.team === 'enemy' ? bank[roleSprite(u.combatRole)] : null;
  },
  resolveUnitAssetKey(u, is8Bit = this.tier === 'fc_8bit') {
    if (!u) return null;
    const assets = is8Bit ? this.nanoBananaRaw.fc8_units : this.nanoBananaRaw.hd2d_units;
    if (typeof u.spriteKey === 'string' && Object.prototype.hasOwnProperty.call(assets, u.spriteKey)) return u.spriteKey;
    if (u.summonKey) return u.summonKey;
    if (u.kind === 'sorc') {
      if (u.mastery === 'primal_druid' && u.doctrine === 'B') {
        return u.branchChoice === 'R' ? 'druid_werebear' : 'druid_werewolf';
      }
      if (u.mastery === 'primal_druid' && u.doctrine === 'C') {
        return 'druid_beastmaster_8c';
      }
      if (u.mastery === 'shadow_assassin' && u.doctrine === 'B') {
        return 'assassin_martial_6b';
      }
      if (u.mastery === 'valkyrie_ranger' && u.doctrine === 'B') {
        return 'valkyrie_javazon';
      }
      if (u.mastery === 'zealot_penitent' && u.doctrine === 'C') {
        return 'zealot_colossus_4c';
      }
      if (u.mastery === 'zealot_penitent' && u.doctrine === 'B') {
        return 'zealot_berserker_2h';
      }
      if (u.mastery === 'holy_crusader' && u.doctrine === 'B') {
        return 'crusader_zeal_sword';
      }
      return u.mastery || 'storm_sorcery';
    }
    if (u.kind === 'merc') return u.mercType || 'act2_desert';
    if (u.kind === 'golem') return 'iron_golem';
    if (u.team === 'enemy') {
      if (typeof u.bossId === 'string' && u.bossId.startsWith('boss_') && assets[u.bossId]) return u.bossId;
      return bossSprites.get(u.bossId) ?? actBossSprites.get(String(u.actBossId ?? u.bossId))
        ?? (u.isCow ? 'mob_hell_cow' : roleSprite(u.combatRole));
    }
    return null;
  },

  BASE_EXACT_ICON_MAP: {
      hunter_bow: 'eq_hunter_bow',
      razor_bow: 'eq_razor_bow',
      grand_matron_bow: 'eq_bow_jav',
      hydra_bow: 'eq_hydra_bow',
      inquisitor_hand_xbow: 'eq_hand_xbow',
      purifier_twin_repeater: 'eq_twin_repeater',
      repeater_xbow: 'eq_crossbow',
      titan_matriarch_jav: 'eq_javelin_spear',
      flail: 'eq_flail_mace',
      knout: 'eq_knout',
      primal_thunder_halberd: 'eq_thunder_halberd',
      elder_feral_staff: 'eq_feral_maul_staff',
      jared_stone: 'eq_jared_stone',
      oculus_base: 'eq_orb_staff',
      oaken_wand: 'eq_necro_wand',
      dimensional_shard: 'eq_dimensional_shard',
      wrist_blade: 'eq_wrist_blade',
      greater_talons: 'eq_greater_talons',
      runic_talons: 'eq_katar_claw',
      katar_phoenix_talon: 'eq_phoenix_talon',
      crystal_sword: 'eq_crystal_sword',
      dimensional_blade: 'eq_dimensional_blade',
      phase_blade: 'eq_sword_blade',
      penitent_chainblade: 'eq_chainblade',
      colossus_blade: 'eq_greatsword_chain',
      voulge_merc: 'eq_voulge_pole',
      bec_de_corbin_merc: 'eq_bec_halberd',
      giant_thresher: 'eq_polearm_axe',
      stygian_pike_merc: 'eq_stygian_pike',
      lance_merc: 'eq_lance_spear',
      war_pike: 'eq_war_pike',
      hunting_quiver: 'eq_hunting_quiver',
      razor_quiver: 'eq_quiver_arrows',
      bladed_quiver: 'eq_bladed_quiver',
      kite_shield: 'eq_kite_shield',
      bone_shield: 'eq_bone_shield',
      heraldic_shield: 'eq_shield_totem',
      round_shield: 'eq_round_shield',
      grim_shield: 'eq_bone_grim_shield',
      royal_shield: 'eq_royal_shield',
      monarch: 'eq_monarch_shield',
      zakarum_shield: 'eq_zakarum_shield',
      shrunken_head: 'eq_shrunken_totem',
      cantor_trophy: 'eq_cantor_trophy',
      worldtree_fetish: 'eq_worldtree_fetish',
      horadric_astrolabe: 'eq_astrolabe_core',
      construct_core_shield: 'eq_construct_furnace',
      skull_cap: 'eq_skull_cap',
      shako_base: 'eq_helm_shako',
      corona: 'eq_royal_crown',
      circlet_base: 'eq_circlet_simple',
      tiara_base: 'eq_tiara_crown',
      diadem: 'eq_circlet_diadem',
      wolf_head: 'eq_wolf_head',
      alpha_helm: 'eq_alpha_helm',
      sky_spirit: 'eq_druid_pelt',
      totemic_antler_pelt: 'eq_antler_crown',
      full_helm_merc: 'eq_full_helm',
      death_mask_merc: 'eq_death_mask',
      demonhead_merc: 'eq_skull_demon_helm',
      quilted_armor: 'eq_quilted_armor',
      breast_plate: 'eq_breast_plate',
      serpentskin: 'eq_light_robe',
      mage_plate: 'eq_mage_plate',
      lacquered_plate: 'eq_lacquered_plate',
      archon_plate: 'eq_body_armor',
      sacred_armor: 'eq_sacred_armor',
      chain_mail_merc: 'eq_chain_mail',
      templar_coat_merc: 'eq_templar_coat',
      merc_archon: 'eq_merc_archon',
      light_gauntlets: 'eq_light_gauntlets',
      sharkskin_gloves: 'eq_sharkskin_gloves',
      vampirebone_gloves: 'eq_gloves',
      heavy_boots: 'eq_heavy_boots',
      battle_boots: 'eq_boots',
      myrmidon_greaves: 'eq_myrmidon_greaves',
      plated_belt: 'eq_plated_belt',
      spiderweb_sash: 'eq_spiderweb_sash',
      runic_belt: 'eq_belt',
      ring_base: 'eq_ring',
      obsidian_signet: 'eq_obsidian_ring',
      amulet_base: 'eq_amulet',
      v41_base_01_broadsword_norm: 'eq_crystal_sword',
      v41_base_01_broadsword_exc: 'eq_dimensional_blade',
      v41_base_01_broadsword_eli: 'eq_sword_blade',
      v41_base_02_waraxe_norm: 'eq_war_axe_1h',
      v41_base_02_waraxe_exc: 'eq_war_axe_1h',
      v41_base_02_waraxe_eli: 'eq_cleaver_axe_eli',
      v41_base_03_scepter_norm: 'eq_holy_scepter',
      v41_base_03_scepter_exc: 'eq_holy_scepter',
      v41_base_03_scepter_eli: 'eq_holy_scepter',
      v41_base_04_claw_norm: 'eq_wrist_blade',
      v41_base_04_claw_exc: 'eq_greater_talons',
      v41_base_04_claw_eli: 'eq_phoenix_talon',
      v41_base_05_dagger_norm: 'eq_venom_dagger',
      v41_base_05_dagger_exc: 'eq_venom_dagger',
      v41_base_05_dagger_eli: 'eq_void_kris',
      v41_base_06_greatsword_norm: 'eq_chainblade',
      v41_base_06_greatsword_exc: 'eq_greatsword_chain',
      v41_base_06_greatsword_eli: 'eq_greatsword_chain',
      v41_base_07_maul_norm: 'eq_feral_maul_staff',
      v41_base_07_maul_exc: 'eq_titan_maul',
      v41_base_07_maul_eli: 'eq_titan_maul',
      v41_base_08_halberd_norm: 'eq_voulge_pole',
      v41_base_08_halberd_exc: 'eq_bec_halberd',
      v41_base_08_halberd_eli: 'eq_thunder_halberd',
      v41_base_09_bow_norm: 'eq_hunter_bow',
      v41_base_09_bow_exc: 'eq_razor_bow',
      v41_base_09_bow_eli: 'eq_hydra_bow',
      v41_base_10_arbalest_norm: 'eq_crossbow',
      v41_base_10_arbalest_exc: 'eq_crossbow',
      v41_base_10_arbalest_eli: 'eq_siege_arbalest',
      v41_base_11_hand_xbow_norm: 'eq_hand_xbow',
      v41_base_11_hand_xbow_exc: 'eq_hand_xbow',
      v41_base_11_hand_xbow_eli: 'eq_twin_repeater',
      v41_base_12_quiver_norm: 'eq_hunting_quiver',
      v41_base_12_quiver_exc: 'eq_quiver_arrows',
      v41_base_12_quiver_eli: 'eq_bladed_quiver',
      v41_base_13_javelin_norm: 'eq_lance_spear',
      v41_base_13_javelin_exc: 'eq_stygian_pike',
      v41_base_13_javelin_eli: 'eq_javelin_spear',
      v41_base_14_throw_knife_norm: 'eq_throwing_knives',
      v41_base_14_throw_knife_exc: 'eq_throwing_knives',
      v41_base_14_throw_knife_eli: 'eq_throwing_knives',
      v41_base_15_throw_axe_norm: 'eq_throwing_axes',
      v41_base_15_throw_axe_exc: 'eq_throwing_axes',
      v41_base_15_throw_axe_eli: 'eq_throwing_axes',
      v41_base_16_wand_norm: 'eq_necro_wand',
      v41_base_16_wand_exc: 'eq_jared_stone',
      v41_base_16_wand_eli: 'eq_dimensional_shard',
      v41_base_17_staff_norm: 'eq_astral_grand_staff',
      v41_base_17_staff_exc: 'eq_astral_grand_staff',
      v41_base_17_staff_eli: 'eq_astral_grand_staff',
      v41_base_18_focus_norm: 'eq_orb_staff',
      v41_base_18_focus_exc: 'eq_star_tome',
      v41_base_18_focus_eli: 'eq_horadric_prism',
      v41_base_19_shield_light_norm: 'eq_kite_shield',
      v41_base_19_shield_light_exc: 'eq_royal_shield',
      v41_base_19_shield_light_eli: 'eq_zakarum_shield',
      v41_base_20_shield_round_norm: 'eq_round_shield',
      v41_base_20_shield_round_exc: 'eq_bone_shield',
      v41_base_20_shield_round_eli: 'eq_bone_grim_shield',
      v41_base_21_shield_tower_norm: 'eq_shield_totem',
      v41_base_21_shield_tower_exc: 'eq_monarch_shield',
      v41_base_21_shield_tower_eli: 'eq_monarch_shield',
      v41_base_22_boot_light_norm: 'eq_wind_light_boots',
      v41_base_22_boot_light_exc: 'eq_wind_light_boots',
      v41_base_22_boot_light_eli: 'eq_boots',
      v41_base_23_boot_iron_norm: 'eq_heavy_boots',
      v41_base_23_boot_iron_exc: 'eq_myrmidon_greaves',
      v41_base_23_boot_iron_eli: 'eq_myrmidon_greaves',
      v41_base_24_helm_heavy_norm: 'eq_skull_cap',
      v41_base_24_helm_heavy_exc: 'eq_full_helm',
      v41_base_24_helm_heavy_eli: 'eq_royal_crown',
      v41_base_25_spirit_crown_norm: 'eq_wolf_head',
      v41_base_25_spirit_crown_exc: 'eq_antler_crown',
      v41_base_25_spirit_crown_eli: 'eq_circlet_diadem',
      v41_base_26_body_armor_norm: 'eq_quilted_armor',
      v41_base_26_body_armor_exc: 'eq_mage_plate',
      v41_base_26_body_armor_eli: 'eq_sacred_armor',
      v41_base_27_gloves_norm: 'eq_light_gauntlets',
      v41_base_27_gloves_exc: 'eq_sharkskin_gloves',
      v41_base_27_gloves_eli: 'eq_gloves',
      v41_base_28_belt_norm: 'eq_plated_belt',
      v41_base_28_belt_exc: 'eq_spiderweb_sash',
      v41_base_28_belt_eli: 'eq_belt',
      v41_base_29_amulet_norm: 'eq_amulet',
      v41_base_29_amulet_exc: 'eq_amulet',
      v41_base_29_amulet_eli: 'eq_pentagram_amulet',
      v41_base_30_ring_norm: 'eq_ring',
      v41_base_30_ring_exc: 'eq_obsidian_ring',
      v41_base_30_ring_eli: 'eq_unique_band'
  } as Record<string, string>,

  resolveRelicIconKey(item: any = null, slotHint = '') {
    if (slotHint === 'gem' || item?.gemId) {
      const gid = String(item?.gemId || item || '');
      if (/^gem_(ruby|sapphire|topaz|emerald|amethyst|bonestone)_g[1-4]$/.test(gid)) return gid;
    }
    if (slotHint === 'torch') return 'eq_charm_torch';
    if (slotHint === 'charm' || item?.relicDefId) {
      if (item) {
        const rDef = String(item.relicDefId || '');
        if (rDef === 'v41_relic_sunder_phys') return 'relic_sunder_phys';
        if (rDef === 'v41_relic_sunder_fire') return 'relic_sunder_fire';
        if (rDef === 'v41_relic_sunder_cold') return 'relic_sunder_cold';
        if (rDef === 'v41_relic_sunder_light') return 'relic_sunder_light';
        if (rDef === 'v41_relic_sunder_poison') return 'relic_sunder_poison';
        if (rDef === 'v41_relic_sunder_magic') return 'relic_sunder_magic';
        if (rDef === 'v41_relic_grand_skiller_arcane') return 'relic_skiller_arcane';
        if (rDef === 'v41_relic_grand_skiller_martial') return 'relic_skiller_martial';
        if (rDef === 'v41_relic_grand_skiller_wild') return 'relic_skiller_wild';
        if (rDef === 'v41_relic_grand_summon_pack') return 'relic_grand_summon';
        if (rDef === 'v41_relic_grand_construct_clock') return 'relic_grand_construct';
        const ug = String(item.uniqueGroup || '');
        if (ug === 'torch') return 'eq_charm_torch';
        if (ug === 'anni') return 'eq_anni_soulstone';
        if (ug.startsWith('sunder') || item.sunderType || item.isSunderRelic || item.stats?.sunderLight) return 'relic_sunder_magic';
        const chH = Number(item.h || item.size || 1);
        if (chH >= 3) return 'eq_grand_charm';
        if (chH === 2) return 'eq_large_charm';
        return 'eq_small_charm';
      }
      return 'eq_grand_charm';
    }
    if (slotHint === 'rune' || item?.runeId) {
      const rMatch = /^R(\d{1,2})$/i.exec(String(item?.runeId || item?.id || ''));
      if (rMatch) {
        const rNum = Math.max(1, Math.min(24, Number(rMatch[1])));
        return `rune_r${String(rNum).padStart(2, '0')}`;
      }
      const ord = Number(item?.order || item?.runeOrder || 24);
      if (ord <= 24 && ord >= 1) return `rune_r${String(ord).padStart(2, '0')}`;
      if (ord < 12) return 'eq_low_rune';
      if (ord <= 21) return 'eq_mid_rune';
      return 'eq_high_rune';
    }
    if (slotHint === 'jewel') {
      if (item) {
        const jTier = String(item.tier || item.rarity || '');
        const jId = String(item.id || item.jewelDefId || '');
        const jLbl = String(item.label || '');
        if (jTier === 'keystone' || item.isKeystone || jId.startsWith('jw_ks_') || jLbl.includes('时序刻面')) return 'eq_keystone_jewel';
        if (jTier === 'unique' || jId.startsWith('jw_facet_')) return 'eq_jewel_facet';
        return 'eq_rare_jewel';
      }
      return 'eq_jewel_facet';
    }
    if (item && (item.v41BaseId || item.baseId)) {
      const bid = String(item.v41BaseId || item.baseId);
      const q = String(item.v41Rarity || item.rarity || item.quality || '');
      if ((bid === 'amulet_base' || bid.startsWith('v41_base_29_amulet')) && (q === 'unique' || q === 'set' || q === 'crafted')) {
        return 'eq_pentagram_amulet';
      }
      if ((bid === 'ring_base' || bid.startsWith('v41_base_30_ring')) && (q === 'unique' || q === 'set')) {
        return 'eq_unique_band';
      }
      const exactIcon = this.BASE_EXACT_ICON_MAP[bid];
      if (exactIcon) return exactIcon;
    }
    const slotDefault: Record<string, string> = {
      weapon: 'eq_sword_blade', alt_weapon: 'eq_crystal_sword',
      shield: 'eq_shield_totem', alt_shield: 'eq_kite_shield',
      helm: 'eq_full_helm', merc_helm: 'eq_skull_demon_helm',
      armor: 'eq_body_armor', merc_armor: 'eq_merc_archon',
      amulet: 'eq_amulet', belt_eq: 'eq_belt',
      gloves: 'eq_gloves', boots: 'eq_boots',
      ring: 'eq_ring', ring_2: 'eq_obsidian_ring',
      merc_weapon: 'eq_polearm_axe'
    };
    return slotDefault[slotHint] || 'eq_sword_blade';
  },

  getRelicIconUri(item: any = null, slotHint = '') {
    const key = this.resolveRelicIconKey(item, slotHint);
    const bank = this.tier === 'fc_8bit' ? (this.nanoBananaRaw.fc8_icons || {}) : (this.nanoBananaRaw.hd2d_icons || {});
    const raw = bank[key];
    return typeof raw === 'string' ? raw : (raw && raw.uri ? raw.uri : '');
  },

  SKILL_EMBLEM_MAP: {
    storm_sorcery:     ['vfx_static_storm_shield', 'vfx_lightning_arc', 'vfx_lightning_arc', 'vfx_static_storm_shield', 'vfx_frozen_orb', 'vfx_meteor_fireball', 'vfx_lightning_arc', 'vfx_frozen_orb'],
    necrotic_artifice: ['vfx_necrotic_curse', 'vfx_bone_spear', 'unit:sum_bone_warrior', 'icon:eq_bone_grim_shield', 'vfx_poison_corpse_blast', 'unit:sum_corpse_pile', 'vfx_bone_spear', 'vfx_poison_corpse_blast'],
    horadric_arcanist: ['icon:eq_astrolabe_core', 'vfx_astral_orbit', 'vfx_astral_orbit', 'icon:eq_horadric_prism', 'vfx_arcane_singularity', 'unit:sum_mystic_portal', 'vfx_astral_orbit', 'vfx_arcane_singularity'],
    zealot_penitent:   ['icon:eq_war_axe_1h', 'vfx_crimson_cleave', 'vfx_whirlwind_warcry', 'icon:eq_skull_demon_helm', 'vfx_blood_nova', 'unit:zealot_berserker_2h', 'vfx_colossus_slam', 'unit:zealot_colossus_4c'],
    holy_crusader:     ['vfx_holy_consecration', 'icon:eq_holy_scepter', 'vfx_blessed_hammer', 'vfx_fist_of_heavens', 'vfx_shield_bash', 'unit:crusader_zeal_sword', 'vfx_holy_consecration', 'vfx_shield_bash'],
    shadow_assassin:   ['unit:sum_clockwork_trap', 'unit:sum_sentry_turret', 'vfx_fire_blast_trap', 'vfx_blade_shuriken', 'vfx_dragon_kick', 'vfx_phoenix_dragon_claw', 'vfx_fire_blast_trap', 'vfx_dragon_kick'],
    valkyrie_ranger:   ['unit:sum_valkyrie', 'icon:eq_hunting_quiver', 'vfx_golden_arrow_volley', 'icon:eq_siege_arbalest', 'vfx_lightning_javelin', 'vfx_boomerang_axe', 'vfx_golden_arrow_volley', 'vfx_boomerang_axe'],
    primal_druid:      ['unit:sum_oak_sage', 'vfx_primal_tornado', 'vfx_volcano_fissure', 'icon:eq_antler_crown', 'vfx_feral_claw_rend', 'unit:druid_werebear', 'vfx_pack_howl', 'unit:druid_beastmaster_8c']
  },

  // 副专精 8 修会 × 18 流派（含 4C 破军巨武与 8C 野兽统御 C 路线）× 4 节点精准独立图标表
  SEC_SKILL_EMBLEM_MAP: {
    storm_sorcery: {
      A: ['icon:eq_orb_staff', 'vfx_static_storm_shield', 'icon:eq_jewel_facet', 'vfx_lightning_arc'],
      B: ['vfx_meteor_fireball', 'icon:eq_star_tome', 'icon:eq_circlet_diadem', 'vfx_frozen_orb']
    },
    necrotic_artifice: {
      A: ['unit:sum_bone_warrior', 'icon:eq_bone_grim_shield', 'icon:eq_necro_wand', 'vfx_bone_spear'],
      B: ['unit:sum_corpse_pile', 'icon:eq_venom_dagger', 'vfx_necrotic_curse', 'vfx_poison_corpse_blast']
    },
    horadric_arcanist: {
      A: ['icon:eq_astrolabe_core', 'vfx_astral_orbit', 'icon:eq_horadric_prism', 'unit:sum_mystic_portal'],
      B: ['icon:eq_astral_grand_staff', 'vfx_static_storm_shield', 'icon:eq_star_tome', 'vfx_arcane_singularity']
    },
    zealot_penitent: {
      A: ['icon:eq_war_axe_1h', 'icon:eq_cleaver_axe_eli', 'icon:eq_skull_demon_helm', 'vfx_whirlwind_warcry'],
      B: ['icon:eq_greatsword_chain', 'unit:zealot_berserker_2h', 'vfx_crimson_cleave', 'vfx_blood_nova'],
      C: ['icon:eq_titan_maul', 'unit:zealot_colossus_4c', 'icon:eq_thunder_halberd', 'vfx_colossus_slam']
    },
    holy_crusader: {
      A: ['vfx_blessed_hammer', 'icon:eq_holy_scepter', 'icon:eq_zakarum_shield', 'vfx_holy_consecration'],
      B: ['vfx_shield_bash', 'icon:eq_monarch_shield', 'unit:crusader_zeal_sword', 'vfx_fist_of_heavens']
    },
    shadow_assassin: {
      A: ['vfx_blade_shuriken', 'unit:sum_clockwork_trap', 'unit:sum_sentry_turret', 'vfx_fire_blast_trap'],
      B: ['icon:eq_wind_light_boots', 'unit:assassin_martial_6b', 'vfx_phoenix_dragon_claw', 'vfx_dragon_kick']
    },
    valkyrie_ranger: {
      A: ['icon:eq_hydra_bow', 'icon:eq_siege_arbalest', 'unit:sum_valkyrie', 'vfx_golden_arrow_volley'],
      B: ['icon:eq_javelin_spear', 'icon:eq_throwing_axes', 'vfx_boomerang_axe', 'vfx_lightning_javelin']
    },
    primal_druid: {
      A: ['vfx_volcano_fissure', 'unit:sum_oak_sage', 'icon:eq_druid_pelt', 'vfx_primal_tornado'],
      B: ['unit:druid_werebear', 'vfx_feral_claw_rend', 'unit:druid_werewolf', 'unit:sum_grizzly'],
      C: ['unit:sum_raven', 'unit:sum_poison_vine', 'unit:druid_beastmaster_8c', 'vfx_pack_howl']
    }
  },

  _resolveEmblemTokenUri(token) {
    if (!token) return '';
    const is8 = this.tier === 'fc_8bit';
    if (token.startsWith('unit:')) {
      const uk = token.slice(5);
      const uBank = is8 ? (this.nanoBananaRaw.fc8_units || {}) : (this.nanoBananaRaw.hd2d_units || {});
      return (uBank[uk] && uBank[uk].uri) ? uBank[uk].uri : '';
    }
    if (token.startsWith('icon:')) {
      const ik = token.slice(5);
      const iBank = is8 ? (this.nanoBananaRaw.fc8_icons || {}) : (this.nanoBananaRaw.hd2d_icons || {});
      const entry = iBank[ik];
      return typeof entry === 'string' ? entry : ((entry && entry.uri) ? entry.uri : '');
    }
    const vBank = is8 ? (this.nanoBananaRaw.fc8_vfx || {}) : (this.nanoBananaRaw.hd2d_vfx || {});
    return (vBank[token] && vBank[token].uri) ? vBank[token].uri : '';
  },

  getSecondarySkillEmblemUri(masteryKey, secDoc = 'A', secNodeIdx = 0) {
    const mMap = (this.SEC_SKILL_EMBLEM_MAP as any)[masteryKey] || this.SEC_SKILL_EMBLEM_MAP.storm_sorcery;
    const row = (secDoc === 'C' && mMap.C ? mMap.C : secDoc === 'B' ? mMap.B : mMap.A) || mMap.A;
    const token = row[Math.max(0, Math.min(row.length - 1, secNodeIdx))] || 'vfx_lightning_arc';
    return this._resolveEmblemTokenUri(token);
  },

  getSkillEmblemUri(masteryKey, nodeIdx = 0, docOverride = null) {
    const doc = docOverride || (typeof getActiveDoctrineCode === 'function' ? getActiveDoctrineCode() : 'A');
    const row = this.SKILL_EMBLEM_MAP[masteryKey] || this.SKILL_EMBLEM_MAP.storm_sorcery;
    let token = row[Math.max(0, Math.min(row.length - 1, nodeIdx))] || 'vfx_lightning_arc';
    if (masteryKey === 'zealot_penitent' && doc === 'C') {
      const cRow = ['icon:eq_titan_maul', 'vfx_crimson_cleave', 'vfx_colossus_slam', 'unit:zealot_colossus_4c'];
      token = cRow[Math.max(0, Math.min(3, nodeIdx))];
    } else if (masteryKey === 'primal_druid' && doc === 'C') {
      const cRow = ['unit:sum_raven', 'unit:sum_poison_vine', 'vfx_pack_howl', 'unit:druid_beastmaster_8c'];
      token = cRow[Math.max(0, Math.min(3, nodeIdx))];
    } else if (masteryKey === 'shadow_assassin' && doc === 'B' && nodeIdx === 0) {
      token = 'unit:assassin_martial_6b';
    } else if (masteryKey === 'shadow_assassin' && doc === 'B' && nodeIdx === 1) {
      token = 'vfx_phoenix_dragon_claw';
    } else if (masteryKey === 'primal_druid' && doc === 'B' && nodeIdx === 0) {
      token = 'unit:druid_werewolf';
    } else if (masteryKey === 'primal_druid' && doc === 'B' && nodeIdx === 1) {
      token = 'vfx_feral_claw_rend';
    } else if (masteryKey === 'valkyrie_ranger' && doc === 'B' && nodeIdx === 1) {
      token = 'vfx_lightning_javelin';
    } else if (masteryKey === 'holy_crusader' && doc === 'B' && nodeIdx === 1) {
      token = 'vfx_shield_bash';
    } else if (masteryKey === 'horadric_arcanist' && doc === 'B' && nodeIdx === 0) {
      token = 'vfx_arcane_singularity';
    } else if (masteryKey === 'horadric_arcanist' && doc === 'B' && nodeIdx === 1) {
      token = 'icon:eq_astral_grand_staff';
    }
    return this._resolveEmblemTokenUri(token);
  },

  drawVfxSprite(ctx, vfxKey, x, y, opts: Record<string, any> = {}) {
    const is8Bit = Boolean(opts.is8Bit);
    const bank = is8Bit ? this.imgCache.fc8_vfx : this.imgCache.hd2d_vfx;
    const sp = bank ? bank[vfxKey] : null;
    if (!sp || !sp.img || !sp.img.complete || !sp.img.naturalWidth) return false;
    const maxDim = opts.size || (is8Bit ? 44 : 56);
    const sc = maxDim / Math.max(1, Math.max(sp.w, sp.h));
    const dw = Math.max(8, Math.round(sp.w * sc * (opts.scaleX || 1)));
    const dh = Math.max(8, Math.round(sp.h * sc * (opts.squashY || 1)));
    ctx.save();
    ctx.imageSmoothingEnabled = !is8Bit;
    if (opts.alpha != null) ctx.globalAlpha = Math.max(0, Math.min(1, opts.alpha));
    if (opts.additive && !is8Bit) ctx.globalCompositeOperation = 'screen';
    if (opts.filter && !is8Bit) ctx.filter = opts.filter;
    ctx.translate(Math.round(x), Math.round(y));
    if (opts.rot) ctx.rotate(opts.rot);
    if (opts.flipX) ctx.scale(-1, 1);
    ctx.drawImage(sp.img, -Math.round(dw / 2), -Math.round(dh / 2), dw, dh);
    ctx.restore();
    return true;
  },

  drawSummonPropSprite(ctx, unitKey, x, y, opts: Record<string, any> = {}) {
    const is8Bit = Boolean(opts.is8Bit);
    const bank = is8Bit ? this.imgCache.fc8_units : this.imgCache.hd2d_units;
    const sp = bank ? bank[unitKey] : null;
    if (!sp || !sp.img || !sp.img.complete || !sp.img.naturalWidth) return false;
    const drawH = opts.height || (is8Bit ? 42 : 52);
    const drawW = Math.max(10, Math.round(drawH * (sp.w / Math.max(1, sp.h))));
    ctx.save();
    ctx.imageSmoothingEnabled = !is8Bit;
    if (opts.alpha != null) ctx.globalAlpha = Math.max(0, Math.min(1, opts.alpha));
    if (opts.filter) ctx.filter = opts.filter;
    ctx.translate(Math.round(x), Math.round(y));
    if (opts.flipX) ctx.scale(-1, 1);
    ctx.drawImage(sp.img, -Math.round(drawW / 2), -drawH, drawW, drawH);
    ctx.restore();
    return true;
  },

  pushBurstFx(vfxKey, x, lane, opts: Record<string, any> = {}) {
    if (!this.burstFx) this.burstFx = [];
    const snapped = opts.exactCoord ? { x, lane } : this.resolveLiveTargetCoord(x, lane);
    this.burstFx.push({
      vfxKey,
      x: Math.max(0.8, Math.min(11.3, snapped.x)),
      lane: Math.max(0, Math.min(2, snapped.lane)),
      age: 0,
      maxAge: opts.maxAge || 16,
      size: opts.size || 62,
      rotSpeed: opts.rotSpeed || 0,
      yOff: opts.yOff ?? -38,
      squashY: opts.squashY || 1
    });
    if (this.burstFx.length > 14) this.burstFx.shift();
    if (this.tier === 'hd2d_diorama') {
      const cw = this.logicalW || 960;
      const ch = this.logicalH || 272;
      const pt = this.projectStagePoint(cw, ch, snapped.x, snapped.lane, false);
      const sy = pt.sy - 36;
      const burstCol = vfxKey.includes('poison') ? '#4ade80' : (vfxKey.includes('holy') ? '#fde047' : (vfxKey.includes('frozen') ? '#7dd3fc' : (vfxKey.includes('arcane') ? '#e879f9' : '#fb7185')));
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1.3 + Math.random() * 3.6;
        this.spawnHd2dParticle({
          x: pt.sx, y: sy,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.1,
          grav: 0.16, floorY: pt.sy + 3,
          size: 1.6 + Math.random() * 1.6,
          color: burstCol,
          maxLife: 16,
          streak: true
        });
      }
    }
  },

  drawBurstFxLayer(ctx, projPt, is8Bit = false, advanceAge = true) {
    if (!this.burstFx || this.burstFx.length === 0) return;
    for (let i = this.burstFx.length - 1; i >= 0; i--) {
      const b = this.burstFx[i];
      if (advanceAge) b.age += 1;
      const t = b.age / Math.max(1, b.maxAge);
      const p = projPt(b.x, b.lane);
      const grow = 0.78 + Math.sin(Math.min(1, t) * Math.PI * 0.75) * 0.34;
      const alpha = (t < 0.25 ? (0.45 + t * 2.1) : Math.max(0, 1.0 - (t - 0.25) / 0.75)) * (advanceAge ? 1.0 : 0.45);
      this.drawVfxSprite(ctx, b.vfxKey, p.sx, p.sy + b.yOff * (p.sc || 1), {
        is8Bit,
        size: Math.round(b.size * grow * (p.sc || 1)),
        rot: b.rotSpeed * b.age,
        squashY: b.squashY,
        alpha,
        additive: true
      });
      if (advanceAge && b.age >= b.maxAge) this.burstFx.splice(i, 1);
    }
  },

  drawStageBackdropImage(ctx, w, h, shake = 0, mode = 'hd2d_diorama', forceAct = null) {
    const actNum = String(this.getActiveSceneActNum(forceAct));
    const grp = mode === 'fc_8bit' ? 'fc8_stages' : 'hd2d_stages';
    const bank = this.imgCache[grp];
    const key = this.getActiveStageKey(forceAct, mode === 'fc_8bit');
    const drawnKey = imageReady(bank[key]) ? key : actNum;
    const im = bank[drawnKey];
    if (!im || !im.complete || !im.naturalWidth) return false;
    const iw = im.naturalWidth;
    const ih = im.naturalHeight;

    // 分别把墙面和可站立地面投射到上下半幅，回退时使用实际绘制背景的分界。
    const actHorMap = { '1': 0.685, '2': 0.690, '3': 0.690, '4': 0.755, '5': 0.760 };
    const scene = stageScenes.get(drawnKey);
    const horFrac = scene?.horizon ?? actHorMap[drawnKey] ?? 0.690;
    const srcWallTop = Math.round(ih * 0.025);
    const srcHorizon = Math.round(ih * horFrac);
    const srcWallH = Math.max(1, srcHorizon - srcWallTop);
    const srcFloorH = Math.max(1, Math.round(ih * (scene?.floorEnd ?? 1)) - srcHorizon);

    const dstHorizon = Math.round(h * 0.50);
    const dstFloorH = h - dstHorizon;

    // 水平方向保持建筑自然宽高比居中取景，避免超宽屏横向拉扁立柱
    const wallDstRatio = w / Math.max(1, dstHorizon);
    const wallSrcRatio = iw / srcWallH;
    let wx = 0, ww = iw;
    if (wallSrcRatio > wallDstRatio) {
      ww = Math.round(srcWallH * wallDstRatio);
      wx = Math.round((iw - ww) * 0.5);
    }

    ctx.save();
    ctx.imageSmoothingEnabled = (mode !== 'fc_8bit');
    // 1) 绘制上半区哥特建筑背景立面
    ctx.drawImage(im, wx, srcWallTop, ww, srcWallH, shake, 0, w, dstHorizon + 2);
    // 2) 地面覆盖全部三条战道。
    ctx.drawImage(im, 0, srcHorizon, iw, srcFloorH, shake, dstHorizon, w, dstFloorH);

    // 3) 墙基与地面交界处自然接触暗影带（消除拼缝并强化地面折角立体纵深）
    const seamG = ctx.createLinearGradient(0, dstHorizon - 10, 0, dstHorizon + 16);
    seamG.addColorStop(0, 'rgba(0, 0, 0, 0)');
    seamG.addColorStop(0.45, mode === 'fc_8bit' ? 'rgba(4, 4, 6, 0.46)' : 'rgba(5, 5, 7, 0.52)');
    seamG.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = seamG;
    ctx.fillRect(0, dstHorizon - 10, w, 26);

    // 克制顶底边缘暗角
    const vig = ctx.createLinearGradient(0, 0, 0, h);
    vig.addColorStop(0, 'rgba(5, 4, 4, 0.30)');
    vig.addColorStop(0.20, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(0.84, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(5, 4, 4, 0.36)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    return true;
  },

  sprites8x8: {
    sorc:  [0x18, 0x3c, 0x7e, 0x3d, 0x3d, 0x7d, 0x6d, 0x45],
    merc:  [0x39, 0x7d, 0x39, 0x7f, 0x79, 0x39, 0x69, 0x69],
    golem: [0x3c, 0x7e, 0xdb, 0xff, 0xff, 0x7e, 0x66, 0xe7],
    boss:  [0xc3, 0x7e, 0xff, 0xdb, 0xff, 0x7e, 0x66, 0xc3],
    mob:   [0x3c, 0x7e, 0x5a, 0x7e, 0x3c, 0x7e, 0x66, 0x42]
  },
  narrativeTimerId: null,

  applyThemeToDom(tierKey, showFeedback = false) {
    const valid = ['text_gothic', 'fc_8bit', 'hd2d_diorama'];
    this.tier = valid.includes(tierKey) ? tierKey : 'hd2d_diorama';
    if (document.documentElement) {
      document.documentElement.setAttribute('data-ui-theme', this.tier);
    }
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        localStorage.setItem('pd_ui_theme_v23', this.tier);
      }
    } catch (_) {}

    const names = {
      text_gothic: '纯文字哥特',
      fc_8bit: 'FC 8-Bit',
      hd2d_diorama: 'HD-2D 剧场'
    };
    const btn = document.getElementById('btnCycleRenderTier');
    if (btn) {
      btn.textContent = names[this.tier];
      btn.title = `快捷键 G：当前视图 ${names[this.tier]}（点击切换 HD-2D / 8-Bit / 纯文字）`;
    }
    const isPureText = this.tier === 'text_gothic';
    const graphBlock = document.getElementById('graphicalStageCanvasBlock');
    if (graphBlock) graphBlock.classList.toggle('hidden', isPureText);
    const hdrDpsBadge = document.getElementById('battleHeaderDpsBadge');
    if (hdrDpsBadge) hdrDpsBadge.classList.toggle('hidden', !isPureText);
    const hudStrip = document.getElementById('compactBattleHudStrip');
    if (hudStrip) {
      hudStrip.classList.toggle('pt-1.5', !isPureText);
      hudStrip.classList.toggle('border-t', !isPureText);
    }
    // v52：纯文字哥特态进入征战界面自动展开【先驱帧状态 + 随从卡 + 怪物词缀抗性 + 战斗日志】；8-Bit/HD-2D 恢复默认清爽折叠态
    const bDrawer = document.getElementById('battleDetailsDrawer');
    const bToggleBtn = document.getElementById('btnToggleBattleDetailsDrawer');
    const shouldOpenDetails = isPureText ? true : Boolean(this._manualBattleDrawerOpen);
    if (bDrawer) bDrawer.classList.toggle('hidden', !shouldOpenDetails);
    if (bToggleBtn) {
      bToggleBtn.textContent = shouldOpenDetails ? '收起详单 ▴' : '详单与日志 ▾';
      bToggleBtn.classList.toggle('hidden', isPureText);
    }
    const stBadge = document.getElementById('stageTierBadge');
    if (stBadge) stBadge.textContent = `视图: ${names[this.tier]}`;
    const pill = document.getElementById('activeThemePillBadge');
    if (pill) pill.textContent = `主题: ${names[this.tier]}`;

    this.resizeCanvas();
    if (typeof Game !== 'undefined') {
      if (Game.activeTab === 'battle') {
        if (typeof renderBattleDynamic === 'function') renderBattleDynamic();
        if (typeof renderCombatLogs === 'function') renderCombatLogs();
      }
      if (Game.activeTab === 'inventory' && typeof renderInventoryView === 'function') renderInventoryView();
      if (Game.activeTab === 'character' && Boolean(BuildSynergyCore)) BuildSynergyCore.renderCharacterSheetView();
      if (Game.activeTab === 'gambit' && typeof renderGambitAndAtlasView === 'function') renderGambitAndAtlasView();
    }
  },

  playNarrativeScroll(chapterTitle, lineText) {
    const badgeEl = document.getElementById('narrativeChapterBadge');
    const textEl = document.getElementById('narrativeTypewriterText');
    const boxEl = document.getElementById('narrativeStageBanner');
    if (!badgeEl || !textEl) return;

    if (this.narrativeTimerId) {
      clearInterval(this.narrativeTimerId);
      this.narrativeTimerId = null;
    }
    badgeEl.textContent = chapterTitle;

    if (boxEl) {
      boxEl.classList.remove('narrative-scroll-fade');
      if (boxEl.offsetWidth) { /* trigger reflow safely when attached */ }
      boxEl.classList.add('narrative-scroll-fade');
    }

    // HD-2D 剧场专属：关键剧情采用羊皮纸打字机逐字浮现；哥特模式即刻铭刻；FC 8-Bit 采用 ▶ 红白机指令提示符！
    if (this.tier === 'fc_8bit') {
      textEl.textContent = `▶ ${lineText}`;
      return;
    }
    if (this.tier !== 'hd2d_diorama') {
      textEl.textContent = lineText;
      return;
    }
    const chars = Array.from(String(lineText || ''));
    if (chars.length === 0) {
      textEl.textContent = '';
      return;
    }
    let idx = 1;
    textEl.textContent = chars[0];
    this.narrativeTimerId = setInterval(() => {
      idx += 2;
      if (idx >= chars.length) {
        textEl.textContent = lineText;
        clearInterval(this.narrativeTimerId);
        this.narrativeTimerId = null;
      } else {
        textEl.textContent = chars.slice(0, idx).join('') + '▌';
      }
    }, 24);
  },

  cycleTier() {
    const order = ['text_gothic', 'fc_8bit', 'hd2d_diorama'];
    const nextTier = order[(order.indexOf(this.tier) + 1) % order.length];
    this.applyThemeToDom(nextTier, true);
  },
  dpr: 1,
  logicalW: 960,
  logicalH: 272,
  liveEnemyPositions: [],
  lastBrokenEnemyPos: null,

  getEffectiveStageDpr(): number {
    if (typeof window === 'undefined') return 1;
    const isMobileOrTouch = window.innerWidth < 768 || (typeof window.matchMedia === 'function' && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
    const maxDpr = isMobileOrTouch ? 1.75 : 2.5;
    return Math.min(maxDpr, Math.max(1, window.devicePixelRatio || 1));
  },

  resizeCanvas() {
    const cvs = document.getElementById('stageRenderCanvas') as HTMLCanvasElement | null;
    if (!cvs || cvs.clientWidth === 0) return;
    const dpr = this.getEffectiveStageDpr();
    const cssW = Math.max(300, Math.round(cvs.clientWidth));
    const minH = (typeof window !== 'undefined' && (window.innerWidth < 768 || window.innerHeight < 580)) ? 148 : 220;
    const cssH = Math.max(minH, Math.round(cvs.clientHeight || 272));
    const physW = Math.round(cssW * dpr);
    const physH = Math.round(cssH * dpr);
    this.dpr = dpr;
    this.logicalW = cssW;
    this.logicalH = cssH;
    if (cvs.width !== physW || cvs.height !== physH) {
      cvs.width = physW;
      cvs.height = physH;
    }
  },
  spawnLootBeam({ tier = 'unique', label = '未鉴定的圣物', subTag = '暗金圣物', itemUid = null, isPreview = false, isT0 = false }) {
    const palette = tier === 'set'
      ? { main: '#28c766', core: '#bbf7d0', glow: 'rgba(40,199,102,0.34)', badgeCls: 'border-[#287a48] bg-[#102418] text-[#5ce08e]', icon: '❖' }
      : tier === 'rune'
      ? { main: '#ea7a2e', core: '#fed7aa', glow: isT0 ? 'rgba(249,115,22,0.50)' : 'rgba(234,122,46,0.36)', badgeCls: 'border-[#c25e1a] bg-[#24150c] text-[#fdba74]', icon: isT0 ? '★◈' : '◈' }
      : tier === 'keystone'
      ? { main: '#e879f9', core: '#fae8ff', glow: 'rgba(217,70,239,0.46)', badgeCls: 'border-[#a21caf] bg-[#210d26] text-[#f5d0fe]', icon: '★❖' }
      : { main: isT0 ? '#facc15' : '#d4af37', core: '#fef9c3', glow: isT0 ? 'rgba(250,204,21,0.48)' : 'rgba(212,175,55,0.35)', badgeCls: isT0 ? 'border-[#eab308] bg-[#29200e] text-[#fef08a] font-bold' : 'border-[#6e5829] bg-[#211b10] text-[#e3c678]', icon: isT0 ? '👑' : '★' };
    const xPos = 6.5 + ((this.lootBeams.length * 1.15 + Math.random() * 0.8) % 3.8);
    const lanePos = (this.lootBeams.length + (tier === 'rune' ? 1 : 0)) % 3;
    const dur = isT0 ? 560 : 440;
    this.lootBeams.push({
      id: uid('beam'),
      tier,
      isT0: Boolean(isT0),
      label: label.length > 22 ? label.slice(0, 21) + '…' : label,
      fullLabel: label,
      subTag,
      itemUid,
      x: xPos,
      lane: lanePos,
      ttl: dur,
      maxTtl: dur,
      ...palette
    });
    if (this.lootBeams.length > 5) this.lootBeams.shift();

    if (!isPreview) {
      this.recentRelicDrops.unshift({
        tier,
        label,
        subTag,
        itemUid,
        badgeCls: palette.badgeCls,
        icon: palette.icon,
        tick: Game.combat.tick
      });
      if (this.recentRelicDrops.length > 4) this.recentRelicDrops.pop();
      this.renderRecentDropsBar();
    }
  },
  triggerDemoLootBeams() {
    this.spawnLootBeam({ tier: 'unique', label: '格里风之眼 [★满变]', subTag: '试演·T0圣杯神物', itemUid: null, isPreview: true, isT0: true });
    this.spawnLootBeam({ tier: 'keystone', label: '★基石宝珠·元素超载', subTag: '试演·基石机制神珠', itemUid: null, isPreview: true, isT0: true });
    this.spawnLootBeam({ tier: 'rune', label: '30# 贝 (Ber)', subTag: '试演·T0终局大符', itemUid: null, isPreview: true, isT0: true });
    SoundFx.t0GrailDrop();
    if (getUiHooks().triggerT0DropCeremony) {
      getUiHooks().triggerT0DropCeremony({
        tier: 'unique',
        title: '格里风之眼 [★满变]',
        subTag: 'T0 圣杯异象试演 · 双螺旋符文光柱与边缘脉冲流光已激发'
      });
    }
    showToast('已激发【T0 圣杯双螺旋神柱 + 基石紫金柱 + 30#高符异象】全感官试演！', 'gold');
  },
  renderRecentDropsBar() {
    const bar = document.getElementById('stageRecentDropsBar');
    if (!bar) return;
    bar.classList.toggle('hidden', this.recentRelicDrops.length === 0);
    bar.classList.toggle('flex', this.recentRelicDrops.length > 0);
    if (this.recentRelicDrops.length === 0) {
      bar.innerHTML = ``;
      return;
    }
    const pills = this.recentRelicDrops.map((d, idx) => {
      if (d.itemUid) {
        return `<button type="button" data-beam-inspect="${d.itemUid}" class="px-2 py-0.5 border ${d.badgeCls} hover:brightness-125 transition cursor-pointer" title="点击直接打开行囊并在原地赫拉迪姆铁匠台中检视该圣物">${d.icon} ${d.label}</button>`;
      }
      return `<span class="px-2 py-0.5 border ${d.badgeCls}">${d.icon} ${d.label}</span>`;
    }).join('');
    bar.innerHTML = `
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-[#a3947d]">近期光柱圣物 (点击直达检视):</span>
        ${pills}
      </div>
    `;
  },
  notifyTick() {
    this.lastTickTimeMs = nowMonotonicMs();
    const kit = getActiveMasteryKit();
    const badgeEl = document.getElementById('stageMasteryKitBadge');
    if (badgeEl && badgeEl.textContent !== `专精武技: ${kit.kitTitle}`) {
      badgeEl.textContent = `专精武技: ${kit.kitTitle}`;
    }
    const heroSt = getHeroAggregatedStats();
    const mercSt = getMercAggregatedStats();
    for (const e of Game.combat.enemies) {
      if (e.hp <= 0) continue;
      const ri = calcEnemyEffectiveLightRes(e, heroSt, mercSt);
      if ((ri.rawBase ?? e.rawLightRes) >= 100 && !ri.immune && !this.lastKnownBrokenIds.has(e.uid)) {
        this.lastKnownBrokenIds.add(e.uid);
        this.breakFlashFrames = 14;
        const bCoord = this.liveEnemyPositions.find(p => p.uid === (e.uid ?? e.id)) ?? this.resolveLiveTargetCoord(7.5, 1);
        this.lastBrokenEnemyPos = bCoord;
        SoundFx.breakShatter();
        this.pops.push({ text: '✦ 破免 BREAK!', x: bCoord.x, lane: bCoord.lane, color: '#f0abfc', ttl: 34, maxTtl: 34, big: true });
      }
    }
    const latestDmg = Game.combat.recentDmgWindow[Game.combat.recentDmgWindow.length - 1];
    if (latestDmg && latestDmg.tick === Game.combat.tick && this.lastDmgPopTick !== Game.combat.tick) {
      this.lastDmgPopTick = Game.combat.tick;
      const liveTargets = (this.liveEnemyPositions && this.liveEnemyPositions.length > 0)
        ? this.liveEnemyPositions
        : [{ x: 7.45, lane: 1 }];
      const hit = Game.combat.enemies.find(e => e._hitFlashFrames > 0);
      const pick = liveTargets.find(p => p.uid === (hit?.uid ?? hit?.id)) ?? liveTargets[0];
      this.pops.push({ text: `-${latestDmg.dmg.toLocaleString()}`, x: pick.x, lane: pick.lane, color: kit.fxColor, ttl: 28, maxTtl: 28 });
    }
  },
  isHeroMeleeVanguard(mKey, kit) {
    const doc = kit?.doctrine || 'A';
    if (mKey === 'zealot_penitent') return true;
    if (mKey === 'primal_druid' && doc === 'B') return true;
    if (mKey === 'holy_crusader' && doc === 'B') return true;
    if (mKey === 'shadow_assassin' && doc === 'B') return true;
    return false;
  },
  isHeroMeleeAction(mKey, kit, skillKind) {
    const doc = kit?.doctrine || 'A';
    if (this.isHeroMeleeVanguard(mKey, kit)) {
      if (skillKind === 'curse_lr') return false;
      // 圣堂路线B【奉献圣地】与荒野路线B【万兽奔袭统帅令】为领域/号令技，无需挥剑劈砍假动作
      if (mKey === 'holy_crusader' && skillKind === 'static_field') return false;
      if (mKey === 'primal_druid' && skillKind === 'static_field') return false;
      return true;
    }
    // 泰坦雷霆标枪马（游侠路线B）：仅单体【充能一击·四重雷矛】突刺首领！
    if (mKey === 'valkyrie_ranger' && doc === 'B' && skillKind === 'light_bolt') return true;
    return false;
  },
  getBaseFormationHeroX(mKey, kit) {
    const doc = kit?.doctrine || 'A';
    if (this.isHeroMeleeVanguard(mKey, kit)) return 5.82;
    if (mKey === 'holy_crusader') return 3.68; // 撒卡兰姆祝锤圣骑：中场神圣螺旋阵位
    if (mKey === 'valkyrie_ranger') return doc === 'B' ? 2.90 : 1.85; // 雷标中排游猎 vs 风之力远后排
    if (mKey === 'shadow_assassin') return 2.05; // 机关亡者哨卫：稳居5座哨卫塔后方安全远程阵位
    if (mKey === 'primal_druid') return 2.05; // 极地风暴元素德：稳居灰熊狂狼后方施法阵位
    if (mKey === 'necrotic_artifice' || mKey === 'horadric_arcanist') return doc === 'B' ? 2.30 : 2.15;
    return 2.05; // 雷暴/冰火女巫后排法系阵位
  },
  buildSnapshot(alpha) {
    const c = Game.combat;
    const mKey = getActiveMasteryKey();
    const kit = getActiveMasteryKit();
    const doc = kit.doctrine || 'A';
    const slotMeta = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot() : null;
    const heroTint = mKey === 'necrotic_artifice' ? '#a3e635'
      : mKey === 'horadric_arcanist' ? (doc === 'B' ? '#fb923c' : '#38bdf8')
      : mKey === 'zealot_penitent' ? '#fb923c'
      : mKey === 'holy_crusader' ? '#fde047'
      : mKey === 'shadow_assassin' ? '#2dd4bf'
      : mKey === 'valkyrie_ranger' ? '#fbbf24'
      : mKey === 'primal_druid' ? '#4ade80' : '#7dd3fc';
    const heroLvl = slotMeta ? (slotMeta.level || 1) : (getHeroAggregatedStats().heroLevel || 1);
    const curSk = c.hero.skillKind || 'light_bolt';
    const heroProg = c.hero.totalF ? Math.max(0, Math.min(1, (c.hero.elapsed + alpha) / c.hero.totalF)) : 0;
    const dense = c.enemies.length >= 6;
    const w = this.logicalW || 960, h = this.logicalH || 272;
    const multiBoss = !dense && c.enemies.filter(e => e.isBoss || e.isUber).length > 1;
    const denseHeight = dense ? Math.round(Math.min(68, w / 11, h * 0.28))
      : multiBoss ? Math.round(Math.min(114, w / 6, h * 0.46)) : 0;
    const targetId = ChronicleRuntime.v4Session?.getLiveWorld?.()?.activeAction?.targetId;
    const computedEnemies = [];
    c.enemies.forEach((e, idx) => {
      if (e.hp <= 0) return;
      const slot = enemySlot(e, idx, c.enemies.length);
      const sway = Math.sin((c.tick + alpha) * 0.12 + idx) * (dense ? 0.045 : 0.14);
      const knock = e.elapsed < 0 ? Math.min(dense ? 0.22 : 1.15, -e.elapsed * 0.14) : 0;
      const x = slot.x + sway + knock + (e._hitFlashFrames > 0 ? 0.065 : 0);
      computedEnemies.push({ e, lane: slot.lane, x: dense ? Math.min(11.1, x) : x });
    });
    this.liveEnemyPositions = computedEnemies.map(ce => ({ uid: ce.e.uid ?? ce.e.id, x: ce.x, lane: ce.lane, isBoss: Boolean(ce.e.isBoss) }));
    const hasEnemy = computedEnemies.length > 0;
    const leadEnemy = computedEnemies.find(({ e }) => targetId != null && (e.uid ?? e.id) === targetId)
      ?? computedEnemies[0] ?? { x: 7.38, lane: 1 };
    const leadEnemyX = leadEnemy.x;
    const isVanguard = this.isHeroMeleeVanguard(mKey, kit);
    const isMeleeAct = this.isHeroMeleeAction(mKey, kit, curSk);
    const baseX = this.getBaseFormationHeroX(mKey, kit);
    let targetHeroX = baseX;
    const targetHeroLane = (hasEnemy && (isVanguard || (c.hero.state === 'casting' && isMeleeAct))) ? leadEnemy.lane : 1;
    let isMeleeDash = false;
    let dashOriginX = baseX;
    if (hasEnemy && (isVanguard || isMeleeAct)) {
      const standX = isVanguard ? Math.max(5.58, leadEnemyX - 1.32) : baseX;
      const contactX = Math.max(6.05, leadEnemyX - 0.66);
      dashOriginX = standX;
      if (c.hero.state === 'casting' && c.hero.fhrLeft <= 0 && isMeleeAct) {
        const strikeCurve = Math.sin(Math.min(1, Math.max(0, heroProg)) * Math.PI);
        targetHeroX = standX + (contactX - standX) * strikeCurve;
        isMeleeDash = strikeCurve > 0.24;
      } else {
        targetHeroX = standX;
      }
    } else if (!hasEnemy && isVanguard) {
      targetHeroX = 4.65;
      dashOriginX = 4.65;
    }
    const formSig = `${slotMeta ? slotMeta.slotId : 'default'}:${mKey}:${doc}`;
    if (this.lastFormationSig !== formSig || this.smoothHeroX == null || !Number.isFinite(this.smoothHeroX)) {
      this.lastFormationSig = formSig;
      this.smoothHeroX = targetHeroX;
      this.smoothHeroLane = targetHeroLane;
    } else {
      const dtScale = Math.max(0.25, Math.min(3.0, (this.frameDtSec || 0.0167) * 60));
      const followAlpha = 1 - Math.pow(1 - 0.36, dtScale);
      this.smoothHeroX += (targetHeroX - this.smoothHeroX) * followAlpha;
      if (Math.abs(targetHeroX - this.smoothHeroX) < 0.008) this.smoothHeroX = targetHeroX;
      const curSL = typeof this.smoothHeroLane === 'number' ? this.smoothHeroLane : targetHeroLane;
      const nextSL = curSL + (targetHeroLane - curSL) * followAlpha;
      this.smoothHeroLane = Math.abs(targetHeroLane - nextSL) < 0.015 ? targetHeroLane : nextSL;
    }
    const heroX = this.smoothHeroX;
    const heroLane = this.smoothHeroLane;
    this.liveHeroPos = { x: heroX, lane: heroLane };

    // v59 零重叠三战道友军编队解算器（896 种主副专精×随从×召唤物组合 100% 保证同战道间距 ≥ 0.46！）
    const occupiedAllySlots = [{ x: targetHeroX, lane: targetHeroLane }];
    const reserveAllySlot = (prefX, prefLane, minGap = 0.46) => {
      const laneOrder = [prefLane, 0, 2, 1].filter((ln, idx, arr) => arr.indexOf(ln) === idx);
      const xOffsets = [0, -0.52, 0.48, -1.02, -1.52, 0.92, -2.02];
      for (const dx of xOffsets) {
        const cx = Math.max(1.45, Math.min(5.86, Number((prefX + dx).toFixed(2))));
        for (const ln of laneOrder) {
          if (!occupiedAllySlots.some(s => s.lane === ln && Math.abs(s.x - cx) < minGap)) {
            occupiedAllySlots.push({ x: cx, lane: ln });
            return { x: cx, lane: ln };
          }
        }
      }
      const fb = { x: Math.max(1.45, prefX - 1.25), lane: prefLane };
      occupiedAllySlots.push(fb);
      return fb;
    };

    // 近战随从动态分列至主角相邻空侧翼（即使首怪切去上战道 lane 0，随从也自动切向 lane 1，绝不叠人！）
    const mercSpec = getActiveMercSpec();
    const mercIsMelee = (Game.mercType !== 'act1_rogue' && Game.mercType !== 'act3_ironwolf');
    const rawMercLane = Game.mercType === 'act1_rogue' ? 0 : (Game.mercType === 'act3_ironwolf' ? 2 : (isVanguard ? (targetHeroLane === 0 ? 1 : 0) : 1));
    const mercProg = c.merc.totalF > 0 ? Math.max(0, Math.min(1, (c.merc.elapsed + alpha) / c.merc.totalF)) : 0;
    let mercLungeOffset = 0;
    if (hasEnemy && c.merc.hp > 0 && c.merc.fhrLeft <= 0) {
      if (mercIsMelee) {
        const peak = 0.45;
        const thrustAmp = (c.merc.isSignatureCast ? 1.05 : 0.72) * (Game.mercType === 'act5_barbarian' ? 1.15 : 1.0);
        mercLungeOffset = mercProg <= peak
          ? Math.sin((mercProg / peak) * (Math.PI * 0.5)) * thrustAmp
          : Math.max(0, Math.cos(((mercProg - peak) / (1 - peak)) * (Math.PI * 0.5)) * thrustAmp);
      } else if (mercProg >= 0.40 && mercProg <= 0.72) {
        mercLungeOffset = -0.14 * Math.sin(((mercProg - 0.40) / 0.32) * Math.PI);
      }
    }
    const baseMercX = (isVanguard && mercIsMelee) ? 5.35 : mercSpec.stageX;
    const mercSlot = c.merc.hp > 0 ? reserveAllySlot(baseMercX, rawMercLane) : { x: baseMercX, lane: rawMercLane };
    const mercX = Math.min(6.85, mercSlot.x + mercLungeOffset);
    const mercLane = mercSlot.lane;
    this.liveMercPos = { x: mercX, lane: mercLane };
    const heroScale = (mKey === 'primal_druid' && doc === 'B') ? ((curSk === 'light_bolt' || curSk === 'static_field') ? 1.24 : 1.16) : 1.08;
    const heroPhase = c.hero.fhrLeft > 0
      ? 'hit_stun'
      : ((c.hero.state === 'casting' && hasEnemy) ? (c.hero.elapsed < c.hero.actionF ? 'windup' : 'active') : 'idle');
    const mercPhase = c.merc.hp <= 0
      ? 'dead'
      : (c.merc.fhrLeft > 0 ? 'hit_stun' : (!hasEnemy ? 'idle' : (c.merc.elapsed >= Math.max(1, c.merc.actionF - 1) && c.merc.elapsed <= c.merc.actionF + 3 ? 'active' : 'windup')));
    const units: any[] = [
      { id: 'sorc', kind: 'sorc', mastery: mKey, doctrine: doc, branchChoice: resolveEffectiveBranchChoiceV4(slotMeta), skillKind: curSk, isMeleeAct, isMeleeDash, dashOriginX, team: 'ally', lvl: heroLvl, x: heroX, lane: heroLane, hp: c.hero.hp, maxHp: Math.max(1, c.hero.maxHp), mp: c.hero.mana, maxMp: Math.max(1, c.hero.maxMana), phase: heroPhase, prog: heroPhase === 'idle' ? 0 : heroProg, color: heroTint, glow: kit.fxColor, scale: mKey === 'primal_druid' && doc === 'B' ? (resolveEffectiveBranchChoiceV4(slotMeta) === 'R' ? heroScale * 1.14 : heroScale * 1.03) : (mKey === 'zealot_penitent' && doc === 'C' ? heroScale * 1.10 : heroScale) },
      { id: 'merc', kind: 'merc', mercType: Game.mercType, team: 'ally', lvl: heroLvl, x: mercX, lane: mercLane, hp: c.merc.hp, maxHp: Math.max(1, c.merc.maxHp), mp: mercProg, maxMp: 1, phase: mercPhase, prog: (mercPhase === 'idle' || mercPhase === 'dead') ? 0 : mercProg, color: mercSpec.tint, glow: mercSpec.tint, scale: Game.mercType === 'act5_barbarian' ? 1.24 : 1.08 }
    ];
    if (slotMeta && slotMeta.ironGolem) {
      const gSlot = reserveAllySlot(5.55, 2);
      units.push({ id: 'golem', kind: 'golem', team: 'ally', lvl: heroLvl, x: gSlot.x, lane: gSlot.lane, hp: slotMeta.ironGolem.hp || slotMeta.ironGolem.maxHp, maxHp: Math.max(1, slotMeta.ironGolem.maxHp), mp: ((c.tick % 18) + alpha) / 18, maxMp: 1, phase: ((c.tick % 14 < 4) && hasEnemy) ? 'active' : 'idle', prog: 0, color: '#cbd5e1', glow: '#f59e0b', scale: 1.24 });
    }
    // v43/v59 正交召唤物三战道零碰撞分流 + 副专精 18 点【二阶战场显化】具象化协战实体！
    const secMKey = slotMeta ? slotMeta.secondaryMastery : '';
    const bSnap = (slotMeta && Boolean(BuildSynergyCore)) ? BuildSynergyCore.ensureBuild(slotMeta) : null;
    const secDocSnap = bSnap && bSnap.secDoctrine === 'B' ? 'B' : 'A';
    const secPtsSnap = bSnap ? Math.min(24, (bSnap.secSkills || []).reduce((a, x) => a + (x || 0), 0)) : 0;
    const secManifestSnap = secPtsSnap >= 18;

    if (mKey === 'necrotic_artifice' || secMKey === 'necrotic_artifice') {
      const skelAtk = (c.tick % 15 < 4) && hasEnemy;
      const isPriNec = mKey === 'necrotic_artifice';
      if (isPriNec || secDocSnap === 'A' || !secManifestSnap) {
        const sk1 = reserveAllySlot(isVanguard ? 4.95 : 5.18, 0);
        units.push({ id: 'sum_skel_1', kind: 'summon', summonKey: 'sum_bone_warrior', isSummon: true, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: sk1.x, lane: sk1.lane, hp: 100, maxHp: 100, phase: skelAtk ? 'active' : 'idle', prog: 0, color: '#bef264', glow: '#84cc16', scale: 0.94 });
      }
      if ((isPriNec && !(slotMeta && slotMeta.ironGolem)) || (!isPriNec && secManifestSnap && secDocSnap === 'A')) {
        const sk2 = reserveAllySlot(5.02, 2);
        units.push({ id: 'sum_skel_2', kind: 'summon', summonKey: 'sum_bone_warrior', isSummon: true, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: sk2.x, lane: sk2.lane, hp: 100, maxHp: 100, phase: ((c.tick + 7) % 15 < 4) && hasEnemy ? 'active' : 'idle', prog: 0, color: '#bef264', glow: '#84cc16', scale: 0.92 });
      }
    }
    if (mKey === 'valkyrie_ranger' || (secMKey === 'valkyrie_ranger' && (secDocSnap === 'A' || !secManifestSnap))) {
      const valkAtk = (c.tick % 16 < 4) && hasEnemy;
      const ascValk = (secMKey === 'valkyrie_ranger' && secManifestSnap && secDocSnap === 'A');
      const vkSlot = reserveAllySlot(isVanguard ? 5.48 : 5.36, isVanguard ? 2 : 0);
      units.push({ id: 'sum_valkyrie', kind: 'summon', summonKey: 'sum_valkyrie', isSummon: true, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: vkSlot.x, lane: vkSlot.lane, hp: 100, maxHp: 100, phase: valkAtk ? 'active' : 'idle', prog: 0, color: '#fde047', glow: '#fbbf24', scale: ascValk ? 1.15 : 1.02 });
    }
    if (mKey === 'primal_druid' || secMKey === 'primal_druid') {
      const isPriDru = (mKey === 'primal_druid');
      const isShapeDru = isPriDru && doc === 'B';
      const packAtk = (c.tick % 14 < 4) && hasEnemy;
      const oakBaseX = isShapeDru ? 4.22 : (isVanguard ? 4.05 : 2.72);
      const floatX = oakBaseX + Math.sin((c.tick + alpha) * 0.08) * 0.12;
      units.push({ id: 'sum_oak', kind: 'summon', summonKey: 'sum_oak_sage', isSummon: true, isFloatingTotem: true, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: floatX, lane: 0, hp: 100, maxHp: 100, phase: 'idle', prog: 0, color: '#86efac', glow: '#4ade80', scale: (!isPriDru && secManifestSnap && secDocSnap === 'A') ? 1.02 : 0.88 });
      if (isPriDru) {
        const grSlot = reserveAllySlot(isShapeDru ? 5.48 : 5.66, isShapeDru ? 2 : 1);
        units.push({ id: 'sum_grizzly', kind: 'summon', summonKey: 'sum_grizzly', isSummon: true, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: grSlot.x, lane: grSlot.lane, hp: 100, maxHp: 100, phase: packAtk ? 'active' : 'idle', prog: 0, color: '#4ade80', glow: '#22c55e', scale: 1.18 });
      }
      if (isPriDru || secDocSnap === 'B') {
        const w1Slot = reserveAllySlot(isShapeDru ? 4.82 : 5.06, 2);
        units.push({ id: 'sum_wolf_1', kind: 'summon', summonKey: 'sum_dire_wolf', isSummon: true, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: w1Slot.x, lane: w1Slot.lane, hp: 100, maxHp: 100, phase: packAtk ? 'active' : 'idle', prog: 0, color: '#bbf7d0', glow: null, scale: 0.90 });
      }
      if (isPriDru || (!isPriDru && secManifestSnap && secDocSnap === 'B')) {
        const w2Slot = reserveAllySlot(isShapeDru ? 4.74 : 4.82, 0);
        units.push({ id: 'sum_wolf_2', kind: 'summon', summonKey: 'sum_dire_wolf', isSummon: true, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: w2Slot.x, lane: w2Slot.lane, hp: 100, maxHp: 100, phase: ((c.tick + 5) % 14 < 4) && hasEnemy ? 'active' : 'idle', prog: 0, color: '#bbf7d0', glow: null, scale: 0.88 });
      }
      if (isPriDru && doc === 'C' && resolveEffectiveBranchChoiceV4(slotMeta) === 'L') {
        const w3Slot = reserveAllySlot(4.48, 1);
        units.push({ id: 'sum_wolf_3', kind: 'summon', summonKey: 'sum_dire_wolf', isSummon: true, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: w3Slot.x, lane: w3Slot.lane, hp: 100, maxHp: 100, phase: ((c.tick + 9) % 14 < 4) && hasEnemy ? 'active' : 'idle', prog: 0, color: '#86efac', glow: '#22c55e', scale: 0.96 });
      }
      if ((isPriDru && doc === 'C') || (!isPriDru && secManifestSnap && String(secDocSnap) === 'C')) {
        const rvSlot = reserveAllySlot(4.36, 0);
        units.push({ id: 'sum_raven_0', kind: 'summon', summonKey: 'sum_raven', isSummon: true, isFloatingTotem: true, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: rvSlot.x, lane: rvSlot.lane, hp: 100, maxHp: 100, phase: packAtk ? 'active' : 'idle', prog: 0, color: '#7dd3fc', glow: '#38bdf8', scale: 0.84 });
        const vnSlot = reserveAllySlot(5.88, 2);
        units.push({ id: 'sum_vine_0', kind: 'summon', summonKey: 'sum_poison_vine', isSummon: true, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: vnSlot.x, lane: vnSlot.lane, hp: 100, maxHp: 100, phase: packAtk ? 'active' : 'idle', prog: 0, color: '#4ade80', glow: '#22c55e', scale: 0.86 });
      }
    }
    if (mKey === 'shadow_assassin' && doc !== 'B' && hasEnemy) {
      const trSlot = reserveAllySlot(6.18, 1);
      units.push({ id: 'sum_trap_mine_0', kind: 'summon', summonKey: 'sum_clockwork_trap', isSummon: true, isTurret: true, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: trSlot.x, lane: trSlot.lane, hp: 100, maxHp: 100, phase: 'idle', prog: 0, color: '#fb923c', glow: '#f97316', scale: 0.78 });
    }
    if (mKey === 'shadow_assassin' && doc !== 'B' && typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.activeSentries || 0) > 0) {
      const sCnt = Math.min(5, ChronicleRuntime.activeSentries || 0);
      const sLanes = [0, 2, 1, 0, 2];
      for (let si = 0; si < sCnt; si++) {
        const stSlot = reserveAllySlot(3.55 + si * 0.42, sLanes[si]);
        units.push({ id: `sum_sentry_${si}`, kind: 'summon', summonKey: 'sum_sentry_turret', isSummon: true, isTurret: true, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: stSlot.x, lane: stSlot.lane, hp: 100, maxHp: 100, phase: 'idle', prog: 0, color: '#2dd4bf', glow: si === 0 ? '#14b8a6' : null, scale: 0.86 });
      }
    }
    // 副修【夜帷刺客】18点二阶显化：倾向A部署2座常驻协战雷光哨卫塔；倾向B显化半透明暗影大师幻象
    if (secMKey === 'shadow_assassin' && mKey !== 'shadow_assassin' && secManifestSnap) {
      if (secDocSnap === 'A') {
        const ss0 = reserveAllySlot(3.56, 0);
        const ss1 = reserveAllySlot(3.92, 2);
        units.push({ id: 'sec_sentry_0', kind: 'summon', summonKey: 'sum_sentry_turret', isSummon: true, isTurret: true, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: ss0.x, lane: ss0.lane, hp: 100, maxHp: 100, phase: 'idle', prog: 0, color: '#2dd4bf', glow: '#14b8a6', scale: 0.84 });
        units.push({ id: 'sec_sentry_1', kind: 'summon', summonKey: 'sum_sentry_turret', isSummon: true, isTurret: true, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: ss1.x, lane: ss1.lane, hp: 100, maxHp: 100, phase: 'idle', prog: 0, color: '#2dd4bf', glow: null, scale: 0.84 });
      } else {
        const smAtk = (c.tick % 18 < 4) && hasEnemy;
        const smSlot = reserveAllySlot(isVanguard ? 5.66 : 5.52, 0);
        units.push({ id: 'sec_shadow_master', kind: 'summon', summonKey: 'shadow_assassin', isSummon: true, spectralAlpha: 0.66, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: smSlot.x, lane: smSlot.lane, hp: 100, maxHp: 100, phase: smAtk ? 'active' : 'idle', prog: 0, color: '#5eead4', glow: '#2dd4bf', scale: 0.94 });
      }
    }
    // 副修【荆棘苦修者】18点二阶显化（倾向B）：前排显化半透明亚瑞特双手巨剑先祖灵协同劈砍
    if (secMKey === 'zealot_penitent' && mKey !== 'zealot_penitent' && secManifestSnap && secDocSnap === 'B') {
      const ancAtk = (c.tick % 18 < 4) && hasEnemy;
      const anSlot = reserveAllySlot(5.60, 2);
      units.push({ id: 'sec_arreat_ancestor', kind: 'summon', summonKey: 'zealot_berserker_2h', isSummon: true, spectralAlpha: 0.68, hideOverheadBars: true, team: 'ally', lvl: heroLvl, x: anSlot.x, lane: anSlot.lane, hp: 100, maxHp: 100, phase: ancAtk ? 'active' : 'idle', prog: 0, color: '#fb923c', glow: '#f59e0b', scale: 0.98 });
    }
    const heroHasCurse = Boolean(c.heroCurses && (c.heroCurses.amplify > 0 || c.heroCurses.decrepify > 0 || c.heroCurses.lower_resist > 0 || c.heroCurses.blood_mana > 0)) || (typeof Stage7Runtime !== 'undefined' && Stage7Runtime.heroAmplifyTicks > 0);
    const heroDotColor = c.heroDots ? (c.heroDots.poisonTicks > 0 ? '#84cc16' : (c.heroDots.burnTicks > 0 ? '#f97316' : (c.heroDots.bleedTicks > 0 ? '#ef4444' : null))) : null;
    units[0].isCursed = heroHasCurse;
    units[0].dotColor = heroDotColor;
    if (units[1]) {
      units[1].isCursed = Boolean(c.mercCurses && (c.mercCurses.amplify > 0 || c.mercCurses.decrepify > 0 || c.mercCurses.lower_resist > 0));
      units[1].dotColor = c.mercDots ? (c.mercDots.poisonTicks > 0 ? '#84cc16' : (c.mercDots.burnTicks > 0 ? '#f97316' : (c.mercDots.bleedTicks > 0 ? '#ef4444' : null))) : null;
    }
    computedEnemies.forEach(({ e, x, lane }) => {
      const eEnergy = e.elapsed < 0 ? 0.12 : Math.max(0.14, Math.min(1, (e.elapsed + alpha) / Math.max(1, e.totalF)));
      const roleColor = e.isBoss ? '#ef4444' : (e.isElite ? '#eab308' : (e.combatRole === 'hexer_curser' ? '#e879f9' : (e.combatRole === 'ranged_caster' ? '#38bdf8' : (e.combatRole === 'ranged_archer' ? '#fbbf24' : (e.combatRole === 'dot_inflictor' ? '#84cc16' : '#a8a096')))));
      const isMalthael = e.bossId === 'wt3_pinnacle_malthael';
      units.push({
        id: e.uid ?? e.id, kind: (e.isBoss || e.isElite) ? 'boss' : 'mob', team: 'enemy', x, lane, denseHeight,
        isTarget: targetId != null && (e.uid ?? e.id) === targetId,
        spriteKey: e.spriteKey || null, isNamedMiElite: Boolean(e.isNamedMiElite), name: e.name,
        combatRole: e.combatRole || 'melee_bruiser', actBossId: e.actBossId || null, bossId: e.bossId || null,
        isCow: Boolean(e.isCow), isPrimeBoss: Boolean(e.isBoss), isElite: Boolean(e.isElite), isUber: Boolean(e.isUber),
        isWt3Pinnacle: Boolean(e.isWt3Pinnacle), reaperPhase2: Boolean(e._reaperPhase2Triggered),
        hitFlashFrames: e._hitFlashFrames || 0, isCursed: (e.lowerResistTicks || 0) > 0,
        dotColor: (e.poisonDotTicks || 0) > 0 ? '#84cc16' : ((e.bleedDotTicks || 0) > 0 ? '#ef4444' : null),
        lvl: e.lvl || 1, hp: e.hp, maxHp: Math.max(1, e.maxHp), mp: eEnergy, maxMp: 1,
        phase: e.elapsed + 1 >= e.totalF ? 'active' : 'idle', prog: eEnergy, color: isMalthael ? '#22d3ee' : roleColor,
        glow: isMalthael ? '#06b6d4' : (e.isBoss ? '#dc2626' : (e.isElite ? '#d97706' : (e.combatRole === 'hexer_curser' ? '#c084fc' : null))),
        scale: isMalthael ? 1.44 : (e.isBoss ? 1.34 : (e.isElite ? 1.16 : 0.98)),
      });
    });
    return units;
  },
  pausedByTabLease: false,
  stopLoopForTabLease() {
    this.pausedByTabLease = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.narrativeTimerId) {
      clearInterval(this.narrativeTimerId);
      this.narrativeTimerId = null;
    }
  },
  startLoopOnce() {
    if (this.pausedByTabLease) return;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.resizeCanvas();
    this.renderLoop();
  },
  paperDoll8BitAnimEnabled: true,
  paperDollShowMerc: true,
  paperDollActionFrames: 0,
  highlightedRelicFxId: '',
  _lastPaperDoll8BitMs: 0,
  _paperDollFrameTick: 0,
  _paperDollOffCvs: null as any,

  triggerPaperDollPosePreview() {
    this.paperDollActionFrames = 12;
    this._paperDollFrameTick = ((this._paperDollFrameTick || 0) + 1) % 240;
    this.renderHero8BitPaperDollCanvases(this._paperDollFrameTick);
  },

  renderLoop(rafTs) {
    if (this.pausedByTabLease) {
      this.rafId = null;
      return;
    }
    this.rafId = requestAnimationFrame((ts) => this.renderLoop(ts));
    const checkNowMs = (typeof rafTs === 'number' && rafTs > 0) ? rafTs : nowMonotonicMs();
    if (Game.activeTab === 'character' || Game.activeTab === 'inventory') {
      const campModalChk = document.getElementById('campfireHallModal');
      const campOpen = campModalChk && !campModalChk.classList.contains('hidden');
      const intervalMs = (this.paperDollActionFrames || 0) > 0 ? 70 : 160;
      if (!campOpen && (this.paperDoll8BitAnimEnabled !== false || (this.paperDollActionFrames || 0) > 0) && (checkNowMs - (this._lastPaperDoll8BitMs || 0)) >= intervalMs) {
        this._lastPaperDoll8BitMs = checkNowMs;
        this._paperDollFrameTick = ((this._paperDollFrameTick || 0) + 1) % 240;
        if ((this.paperDollActionFrames || 0) > 0) this.paperDollActionFrames -= 1;
        this.renderHero8BitPaperDollCanvases(this._paperDollFrameTick);
      }
    }
    if (this.tier === 'text_gothic' || Game.activeTab !== 'battle') return;
    // 篝火选人大厅全屏遮罩开启时暂停底层战场重绘，避免双画布同帧争抢 GPU
    const campModal = document.getElementById('campfireHallModal');
    if (campModal && !campModal.classList.contains('hidden')) return;

    const nowMs = (typeof rafTs === 'number' && rafTs > 0) ? rafTs : nowMonotonicMs();
    const rawDt = this._lastRafMs ? (nowMs - this._lastRafMs) : 16.67;
    this._lastRafMs = nowMs;
    this.frameDtSec = Math.min(0.05, Math.max(0.002, rawDt / 1000));
    this.smoothTimeSec = (this.smoothTimeSec || 0) + (Game.paused ? 0 : this.frameDtSec);

    // 前台可见时直接在 VSync 同一帧开头推进固定步长累加器并读取精确无拍频抖动的插值因子 alpha
    let alpha = 0;
    if (typeof Stage8Runtime !== 'undefined' && typeof Stage8Runtime.stepFromVsync === 'function') {
      const rawAlpha = Stage8Runtime.stepFromVsync(nowMs);
      alpha = typeof rawAlpha === 'number' && Number.isFinite(rawAlpha) ? Math.max(0, Math.min(0.99, rawAlpha)) : 0;
    } else {
      const stepMs = Game.speedMult === 5 ? 8 : Game.speedMult === 2 ? 20 : 40;
      alpha = Game.paused ? 0 : Math.max(0, Math.min(0.99, (nowMs - this.lastTickTimeMs) / stepMs));
    }

    if (typeof document !== 'undefined' && document.hidden) return;
    const cvs = document.getElementById('stageRenderCanvas') as HTMLCanvasElement | null;
    if (!cvs) return;
    const curDpr = this.getEffectiveStageDpr();
    if (cvs.clientWidth > 0 && (cvs.width !== Math.round(cvs.clientWidth * curDpr) || this.dpr !== curDpr)) {
      this.resizeCanvas();
    }
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    const w = this.logicalW || cvs.clientWidth || cvs.width || 960;
    const h = this.logicalH || cvs.clientHeight || cvs.height || 272;
    const dpr = this.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.frameSeq += 1;
    if (this.frameSeq % 6 === 0) {
      const telEl = document.getElementById('stageTelemetry');
      if (telEl) telEl.textContent = `Stage 12×3 · Tick #${Game.combat.tick} · α=${alpha.toFixed(2)}`;
    }
    const units = this.buildSnapshot(alpha);
    if (this.tier === 'fc_8bit') this.drawFc8Bit(ctx, w, h, units);
    else this.drawHd2dDiorama(ctx, w, h, units);
  },
  drawGroundRelicAurasLayer(sCtx, eCtx, w, h, projPt, is8Bit) {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl = ChronicleRuntime.getActiveSlot();
    const c = Game.combat;
    const heroSt = getHeroAggregatedStats();
    const mercSt = getMercAggregatedStats();
    const liveKit = getActiveMasteryKit();
    const heroPt = projPt(
      this.liveHeroPos?.x || this.getBaseFormationHeroX(sl?.primaryMastery, liveKit),
      this.liveHeroPos?.lane ?? 1
    );
    const mercAlive = Boolean(c && c.merc && c.merc.hp > 0);
    const mercPt = projPt(this.liveMercPos?.x ?? 5.1, this.liveMercPos?.lane ?? 1);
    const fSeq = this.frameSeq || 0;

    // v75 取消人物脚底与敌方技能落点的彩色定位椭圆圈（仅保留真实垂直火焰/骨刺/粒子光效与自然黑影）
    const paintEllipseRing = (_cx: any, _cy: any, _rx: any, _ry: any, _strokeCol: any, _lw: any, _dashArr: any = null, _bloomAlpha = 0.55) => {};

    // 1) 职业绿装满套圣辉金环（主角脚底底层）
    if (heroSt.hasFullSetAura) {
      paintEllipseRing(heroPt.sx, heroPt.sy + 2, 26 + Math.sin(fSeq * 0.12) * 3, 8, 'rgba(253, 224, 71, 0.88)', 2.1, null, 0.62);
    }
    // 2) 《无限 Infinity》翠绿信念破抗矩阵环（主角或存活随从各自脚底）
    if ((heroSt.conviction_aura_lvl || 0) > 0) {
      paintEllipseRing(heroPt.sx, heroPt.sy + 3, 29 + Math.sin(fSeq * 0.14) * 2.5, 9, 'rgba(52, 211, 153, 0.86)', 1.9, [6, 4], 0.58);
    }
    if (mercAlive && (mercSt.conviction_aura_lvl || 0) > 0) {
      paintEllipseRing(mercPt.sx, mercPt.sy + 3, 28 + Math.sin(fSeq * 0.14) * 2.5, 8.8, 'rgba(52, 211, 153, 0.86)', 1.9, [6, 4], 0.58);
    }
    // 3) 《梦境 Dream》神圣冲击雷电脉冲环（支持主角双梦 Lv.30 双环 + 随从 3 孔梦境头独立电环！）
    if ((heroSt.holy_shock_aura_lvl || 0) > 0) {
      const isDual = heroSt.holy_shock_aura_lvl >= 25;
      paintEllipseRing(heroPt.sx, heroPt.sy + 1, 22 + (fSeq % 5), 7.4, isDual ? 'rgba(56, 189, 248, 0.94)' : 'rgba(125, 211, 252, 0.78)', isDual ? 2.3 : 1.6, null, isDual ? 0.72 : 0.50);
    }
    if (mercAlive && (mercSt.holy_shock_aura_lvl || 0) > 0) {
      paintEllipseRing(mercPt.sx, mercPt.sy + 1, 21 + (fSeq % 5), 7.0, 'rgba(125, 211, 252, 0.80)', 1.7, null, 0.52);
    }
    // 4) 《凤凰 Phoenix》救赎金红圣火羽环（主角或随从手持 4 孔凤凰长柄均独立渲染！）
    if ((heroSt.redemption_aura_lvl || 0) > 0) {
      paintEllipseRing(heroPt.sx, heroPt.sy + 4, 24 + Math.cos(fSeq * 0.16) * 3, 7.8, 'rgba(251, 146, 60, 0.84)', 1.8, null, 0.56);
    }
    if (mercAlive && (mercSt.redemption_aura_lvl || 0) > 0) {
      paintEllipseRing(mercPt.sx, mercPt.sy + 4, 23 + Math.cos(fSeq * 0.16) * 2.8, 7.4, 'rgba(251, 146, 60, 0.82)', 1.7, null, 0.54);
    }
    // 5) 《青色忿怒》庇护所星辰环 & 《治愈 Cure》祈祷净化翠环
    if ((heroSt.sanctuary_aura_lvl || 0) > 0) {
      paintEllipseRing(heroPt.sx, heroPt.sy + 2, 20 + Math.sin(fSeq * 0.18) * 2, 6.6, 'rgba(165, 243, 252, 0.78)', 1.5, [3, 3], 0.50);
    }
    if (mercAlive && (mercSt.sanctuary_aura_lvl || 0) > 0) {
      paintEllipseRing(mercPt.sx, mercPt.sy + 2, 20 + Math.sin(fSeq * 0.18) * 2, 6.6, 'rgba(165, 243, 252, 0.78)', 1.5, [3, 3], 0.50);
    }
    if (mercAlive && (mercSt.prayer_cleanse_aura || 0) > 0) {
      paintEllipseRing(mercPt.sx, mercPt.sy + 2, 19 + Math.cos(fSeq * 0.13) * 2, 6.2, 'rgba(110, 231, 183, 0.72)', 1.4, null, 0.44);
    }
    // 5.5) v62：德鲁伊路线A【极地飓风甲】常驻寒风冰刃旋涡环（解决护体飓风持续期间不明显的问题）
    if (c && (c.hurricaneArmorTicks || 0) > 0 && sl?.primaryMastery === 'primal_druid' && liveKit?.doctrine !== 'B') {
      const hRx = 33 + Math.sin(fSeq * 0.18) * 3;
      paintEllipseRing(heroPt.sx, heroPt.sy + 1, hRx, 10.5, 'rgba(125, 211, 252, 0.86)', 2.0, [9, 4], 0.56);
      paintEllipseRing(heroPt.sx, heroPt.sy - 14, hRx * 0.78, 7.6, 'rgba(167, 243, 208, 0.78)', 1.5, [6, 5], 0.48);
      for (let wb = 0; wb < 3; wb++) {
        const ang = fSeq * 0.16 + (wb * Math.PI * 2) / 3;
        const bx = heroPt.sx + Math.cos(ang) * hRx;
        const by = (heroPt.sy - 6) + Math.sin(ang) * 9.5;
        for (const tCtx of [sCtx, eCtx]) {
          if (!tCtx) continue;
          tCtx.save();
          tCtx.fillStyle = tCtx === eCtx ? 'rgba(186, 230, 253, 0.62)' : 'rgba(224, 242, 254, 0.90)';
          tCtx.beginPath();
          tCtx.arc(bx, by, tCtx === eCtx ? 3.2 : 2.1, 0, Math.PI * 2);
          tCtx.fill();
          tCtx.restore();
        }
      }
    }

    // 6) v76：仅在当前角色主/副专精真正具备“消耗尸体”机制（死灵尸爆 / 陷阱刺客亡者守卫 / 苦修者挖尸）时，在受光石板层克制绘制最多 2 处低透明亡骸残迹；非用尸流派彻底不渲染骷髅堆！
    const corpseCnt = Number(ChronicleRuntime.corpsesOnStage || 0);
    const usesCorpses = Boolean(
      sl?.primaryMastery === 'necrotic_artifice'
      || sl?.primaryMastery === 'zealot_penitent'
      || (sl?.primaryMastery === 'shadow_assassin' && liveKit?.doctrine !== 'B')
      || (heroSt.sec_manifested && (
        (sl?.secondaryMastery === 'necrotic_artifice' && heroSt.sec_doctrine === 'B')
        || (sl?.secondaryMastery === 'zealot_penitent' && heroSt.sec_doctrine === 'A')
      ))
    );
    if (sCtx && usesCorpses && corpseCnt > 0) {
      const shownCorpses = Math.min(2, corpseCnt);
      for (let ci = 0; ci < shownCorpses; ci++) {
        const cp = projPt(7.45 + ci * 0.85, ci === 0 ? 2 : 0);
        this.drawSummonPropSprite(sCtx, 'sum_corpse_pile', cp.sx, cp.sy + 2, {
          is8Bit,
          height: is8Bit ? 18 : 22,
          alpha: 0.54
        });
      }
    }

    // 7) v76：彻底移除敌方地面左右摆动的黄色/橙色线条光条（sorc_pyre / druid_fissure / necro_miasma 仅保留柔和点光源受光）
    const hasEnemyAlive = Boolean(c && Array.isArray(c.enemies) && c.enemies.some(e => e && e.hp > 0));
    if (hasEnemyAlive && !is8Bit && (c.dualAoeZoneTicks || 0) > 0) {
      const enemyZonePt = projPt(7.6, 1);
      const zk = c.dualAoeZoneKind || 'druid_fissure';
      if (zk === 'necro_miasma') {
        this.addDynamicLight(enemyZonePt.sx, enemyZonePt.sy - 6, 82, 132, 204, 52, 0.65);
      } else {
        this.addDynamicLight(enemyZonePt.sx, enemyZonePt.sy - 6, 86, 249, 115, 22, 0.72);
      }
    }
  },
  drawFc8Bit(ctx, w, h, units) {
    const kit = getActiveMasteryKit();
    ctx.imageSmoothingEnabled = false;
    const drewBg = this.drawStageBackdropImage(ctx, w, h, 0, 'fc_8bit');
    if (!drewBg) {
      ctx.fillStyle = '#0c0b0e'; ctx.fillRect(0, 0, w, Math.floor(h * 0.34));
      ctx.fillStyle = '#171412';
      for (let i = 0; i < 9; i++) {
        const rx = Math.round(i * (w / 9));
        const rh = 14 + ((i * 19) % 26);
        ctx.fillRect(rx, Math.floor(h * 0.34) - rh, Math.ceil(w / 11), rh);
      }
      ctx.fillStyle = '#181512'; ctx.fillRect(0, Math.floor(h * 0.34), w, Math.ceil(h * 0.66));
      for (let l = 0; l < 3; l++) {
        const ly = Math.round(h * 0.48 + l * (h * 0.20));
        ctx.strokeStyle = '#29231e'; ctx.lineWidth = 2; ctx.strokeRect(14, ly - 14, w - 28, 22);
      }
    }
    const fcProj = (x, lane) => this.projectStagePoint(w, h, x, lane, true);
    this.drawGroundRelicAurasLayer(ctx, null, w, h, fcProj, true);
    this.drawLootBeamsLayer(ctx, w, h, fcProj, true);
    const enemies = units.filter(u => u.team === 'enemy').sort((a, b) => Number(b.isTarget) - Number(a.isTarget));
    const plates = [];
    units.sort((a, b) => (a.lane - b.lane) || (a.x - b.x)).forEach(u => {
      if (u.phase === 'dead') return;
      const fp = fcProj(u.x, u.lane);
      const sx = fp.sx;
      const sy = fp.sy;
      const isMeleeU = this.isUnitMeleeActor(u);
      const lunge = u.phase === 'active' ? (u.team === 'ally' ? (isMeleeU ? 8 : 2) : (isMeleeU ? -6 : -2)) : (u.phase === 'hit_stun' ? -5 : 0);
      const bob = u.phase === 'windup' ? -3 : 0;
      if (u.id === 'sorc' && u.isMeleeDash) {
        const ox = Math.round(28 + ((u.dashOriginX - 0.5) / 11) * (w - 56));
        ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
        ctx.fillRect(Math.min(ox, sx), sy - 22, Math.max(8, Math.abs(sx - ox)), 7);
      }
      const sp = this.getUnitSprite(u, true);
      if (sp && sp.img && sp.img.complete && sp.img.naturalWidth > 0) {
        const hMult = (u.isPrimeBoss || u.isUber) ? 1.62 : ((u.isElite || u.kind === 'golem' || u.mercType === 'act5_barbarian' || u.summonKey === 'sum_grizzly') ? 1.16 : (u.isSummon ? (u.scale || 0.92) * 0.88 : 1.0));
        const drawH = Math.min((u.isPrimeBoss || u.isUber) ? 94 : 78, u.denseHeight || 94, Math.round(55 * hMult));
        const drawW = Math.round(drawH * (sp.w / sp.h));
        const cx = sx + (u.isTurret ? 0 : lunge);
        const floatLift = u.isFloatingTotem ? Math.round(-16 + Math.sin(this.frameSeq * 0.11) * 4) : 0;
        const footY = sy + 2 + bob + floatLift;
        ctx.save();
        if (u.spectralAlpha) ctx.globalAlpha = u.spectralAlpha;
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = 'rgba(0,0,0,0.48)';
        ctx.fillRect(cx - Math.round(drawW * 0.34), footY - 3, Math.round(drawW * 0.68), 5);
        if (u.id === 'sorc' && u.isMeleeDash) {
          ctx.globalAlpha = 0.32;
          ctx.drawImage(sp.img, cx - Math.round(drawW / 2) - 18, footY - drawH, drawW, drawH);
          ctx.globalAlpha = 1.0;
        }
        const stepTick8 = Math.floor(((this.smoothTimeSec || 0) * 7.5) + Math.round(u.x * 3)) % 2;
        const wholeStepY = u.isTurret ? 0 : (u.phase === 'windup' ? -1 : (stepTick8 === 1 ? -1 : 0));
        const wholeStepX = u.isTurret ? 0 : (u.phase === 'active' ? 2 : (u.phase === 'windup' ? -1 : (u.phase === 'hit_stun' ? -2 : 0)));
        ctx.translate(cx, footY);
        if (u.team !== 'ally') ctx.scale(-1, 1);
        const halfW8 = Math.round(drawW / 2);
        // 8-Bit 整图整数像素步进（废除腰部切开平移，彻底消除像素角色腰部断裂，同时零 ctx.filter 软件滤镜阻塞！）
        ctx.drawImage(sp.img, -halfW8 + wholeStepX, -drawH + wholeStepY, drawW, drawH);
        // v76 移除 8-Bit 单位身旁悬空的黄色/灰白小方块配饰（攻击动作由武器特效精灵完整呈现）
        ctx.restore();
        if (!u.hideOverheadBars) plates.push({ u, cx, top: footY - drawH + 2 });
      } else {
        const sc = u.kind === 'boss' ? 5 : 4;
        const rows = this.sprites8x8[u.kind] || this.sprites8x8.mob;
        ctx.fillStyle = u.phase === 'hit_stun' ? '#ffffff' : u.color;
        for (let r = 0; r < 8; r++) {
          for (let col = 0; col < 8; col++) {
            const bit = u.team === 'ally' ? 7 - col : col;
            if ((rows[r] >> bit) & 1) ctx.fillRect(sx - 4 * sc + col * sc + lunge, sy - 8 * sc + r * sc + bob, sc, sc);
          }
        }
        plates.push({ u, cx: sx + lunge, top: sy - 8 * sc + bob });
      }
    });
    for (const { u, cx, top } of plates) this.drawOverheadStatusPlate(ctx, u, cx, top, 1, true);
    const sorc = units.find(u => u.id === 'sorc');
    if (sorc && (sorc.phase === 'windup' || sorc.phase === 'active') && enemies.length > 0 && sorc.prog >= 0.36 && sorc.prog <= 0.94) {
      this.drawMasterySkillFx(ctx, sorc, enemies, fcProj, kit, true);
    }
    const mercFc = units.find(u => u.id === 'merc');
    if (mercFc && mercFc.phase !== 'dead' && mercFc.phase !== 'hit_stun' && mercFc.phase !== 'idle' && enemies.length > 0 && mercFc.prog >= 0.36 && mercFc.prog <= 0.88) {
      const mAnc = this.getUnitAnchors(mercFc, fcProj, true);
      const eAnc = this.getUnitAnchors(enemies[0], fcProj, true);
      const isSigM = Boolean(Game.combat?.merc?.isSignatureCast);
      const tM = Math.min(1, (mercFc.prog - 0.36) / 0.50);
      const mx = Math.round(mAnc.muzzleX + (eAnc.sx - mAnc.muzzleX) * tM);
      const my = Math.round(mAnc.muzzleY + (eAnc.chestY - mAnc.muzzleY) * tM);
      if (Game.mercType === 'act1_rogue') {
        this.drawVfxSprite(ctx, Game.mercAura === 'freezing_volley' ? 'vfx_frozen_orb' : 'vfx_golden_arrow_volley', mx, my, { is8Bit: true, size: isSigM ? 38 : 30, alpha: 0.94 });
      } else if (Game.mercType === 'act3_ironwolf') {
        const a3Key = Game.mercAura === 'enchant_pack' ? 'vfx_meteor_fireball' : (Game.mercAura === 'glacial_ward' ? 'vfx_frozen_orb' : 'vfx_lightning_arc');
        this.drawVfxSprite(ctx, a3Key, mx, my, { is8Bit: true, size: isSigM ? 40 : 32, alpha: 0.94 });
      } else if (Game.mercType === 'act5_barbarian' && mercFc.prog <= 0.72) {
        this.drawVfxSprite(ctx, isSigM ? 'vfx_whirlwind_warcry' : 'vfx_crimson_cleave', Math.round((mAnc.muzzleX + eAnc.sx) * 0.5), eAnc.chestY, { is8Bit: true, size: isSigM ? 42 : 32, alpha: 0.90 });
      } else if (Game.mercType === 'act2_desert' && mercFc.prog <= 0.72) {
        this.drawVfxSprite(ctx, 'vfx_lightning_javelin', Math.round((mAnc.muzzleX + eAnc.sx) * 0.52), eAnc.chestY, { is8Bit: true, size: isSigM ? 38 : 28, alpha: 0.88 });
      }
    }
    this.drawEnemyProjectilesFx(ctx, fcProj, true);
    this.drawBurstFxLayer(ctx, fcProj, true);
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    this.drawCultArchitecturalOverlay(ctx, w, h, 0, true);
    this.applyCultPostGrading(ctx, w, h, true);
    if (typeof ChronicleRuntime !== 'undefined') drawChronicleStageOverlays(ctx, w, h, 'fc_8bit');
    this.drawFloatingPops(ctx, w, h);
  },

  // 绘制五幕 HD-2D 哥特战场背景（优先绘制 Nano Banana 五幕宽幅原画，未就绪时优雅回退至矢量残垣）
  drawRuinedCathedralBackdrop(ctx, w, h, shake, forceAct = null) {
    // v45 性能关键修复：移除全屏 Canvas2D ctx.filter（原先在 Canvas2D->WebGL texImage2D 管线下每帧触发 GPU ReadPixels 同步停顿！冷铁饱和度/对比度统一由 WebGL GLSL uGrimMode 零开销完成）
    const okBg = this.drawStageBackdropImage(ctx, w, h, shake, 'hd2d_diorama', forceAct);
    if (okBg) {
      return;
    }
    const horizonY = Math.round(h * 0.37);
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 12);
    sky.addColorStop(0, '#050505');
    sky.addColorStop(0.62, '#120f0c');
    sky.addColorStop(1, '#241b14');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // 残缺黯淡血月 / 破碎世界之石余晖
    const moonX = Math.round(w * 0.80) + shake;
    const moonY = Math.round(h * 0.16);
    const mg = ctx.createRadialGradient(moonX, moonY, 3, moonX, moonY, 44);
    mg.addColorStop(0, 'rgba(214, 184, 132, 0.24)');
    mg.addColorStop(0.5, 'rgba(140, 88, 48, 0.09)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(moonX - 48, moonY - 48, 96, 96);
    ctx.strokeStyle = 'rgba(218, 195, 154, 0.26)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 13, -0.65, Math.PI * 1.15);
    ctx.stroke();

    // 远景：崔斯特瑞姆坍塌哥特大教堂尖拱剪影与墓园歪斜石碑
    ctx.save();
    ctx.fillStyle = '#0d0b09';
    ctx.strokeStyle = '#2c241d';
    ctx.lineWidth = 1;

    // 左侧残破尖拱双窗与断塔
    const archBaseX = Math.round(w * 0.17) + shake;
    ctx.beginPath();
    ctx.moveTo(archBaseX - 38, horizonY);
    ctx.lineTo(archBaseX - 38, horizonY - 46);
    ctx.lineTo(archBaseX - 18, horizonY - 66);
    ctx.lineTo(archBaseX + 4, horizonY - 52);
    ctx.lineTo(archBaseX + 16, horizonY - 60);
    ctx.lineTo(archBaseX + 34, horizonY - 34);
    ctx.lineTo(archBaseX + 38, horizonY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 镂空哥特尖拱窗洞（透出远方微弱余烬光）
    ctx.fillStyle = '#1e1712';
    for (const ox of [-19, 10]) {
      ctx.beginPath();
      ctx.moveTo(archBaseX + ox - 8, horizonY - 4);
      ctx.lineTo(archBaseX + ox - 8, horizonY - 28);
      ctx.quadraticCurveTo(archBaseX + ox, horizonY - 42, archBaseX + ox + 8, horizonY - 28);
      ctx.lineTo(archBaseX + ox + 8, horizonY - 4);
      ctx.closePath();
      ctx.fill();
    }

    // 中央断柱与倾斜十字残碑
    for (const [rx, rh, tilt] of [[0.38, 22, -3], [0.47, 34, 0], [0.55, 17, 4], [0.66, 42, -2], [0.90, 28, 2]]) {
      const px = Math.round(w * rx) + shake;
      ctx.fillStyle = '#110e0c';
      ctx.beginPath();
      ctx.moveTo(px - 7, horizonY);
      ctx.lineTo(px - 6 + tilt, horizonY - rh);
      ctx.lineTo(px + 5 + tilt, horizonY - rh + 4);
      ctx.lineTo(px + 7, horizonY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // 12×3 透视石板废墟地面（梯形黑曜岩地砖 + 裂隙网格线）
    const flGrad = ctx.createLinearGradient(0, horizonY, 0, h * 0.95);
    flGrad.addColorStop(0, '#161310');
    flGrad.addColorStop(0.55, '#1d1814');
    flGrad.addColorStop(1, '#100d0b');
    ctx.fillStyle = flGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.09 + shake, horizonY);
    ctx.lineTo(w * 0.91 + shake, horizonY);
    ctx.lineTo(w * 0.99 + shake, h * 0.94);
    ctx.lineTo(w * 0.01 + shake, h * 0.94);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3b3228';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 透视石板横缝与纵缝
    ctx.strokeStyle = 'rgba(72, 60, 46, 0.35)';
    ctx.lineWidth = 1;
    for (const t of [0.28, 0.58, 0.84]) {
      const yRow = Math.round(horizonY + (h * 0.94 - horizonY) * t);
      const inset = w * (0.09 * (1 - t) + 0.01 * t);
      ctx.beginPath();
      ctx.moveTo(inset + shake, yRow);
      ctx.lineTo(w - inset + shake, yRow);
      ctx.stroke();
    }
    for (let c = 1; c <= 5; c++) {
      const frac = c / 6;
      const topX = w * (0.09 + frac * 0.82) + shake;
      const botX = w * (0.01 + frac * 0.98) + shake;
      ctx.beginPath();
      ctx.moveTo(topX, horizonY);
      ctx.lineTo(botX, h * 0.94);
      ctx.stroke();
    }

    // 后排两侧残存火盆微光（极其克制的暗金暖烛火）
    for (const bxFrac of [0.12, 0.88]) {
      const bx = Math.round(w * bxFrac) + shake;
      const by = horizonY + 3;
      ctx.fillStyle = '#262019';
      ctx.fillRect(bx - 5, by - 8, 10, 10);
      const flicker = 14 + Math.sin(this.frameSeq * 0.17 + bxFrac * 10) * 3;
      const fg = ctx.createRadialGradient(bx, by - 10, 1, bx, by - 10, flicker * 2.1);
      fg.addColorStop(0, 'rgba(234, 158, 72, 0.42)');
      fg.addColorStop(1, 'rgba(234, 158, 72, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(bx - 30, by - 36, 60, 52);
    }
  },

  // 绘制 2.5D 哥特立牌（英雄8专精/4随从/钢铁石魔优先使用 Nano Banana 微缩立牌贴图，其余单位绘制矢量剪影）
  drawPaperStandee(ctx, u, p) {
    const sc = u.scale * p.sc;
    const hUnit = Math.round(40 * sc);
    const wUnit = Math.round(26 * sc);
    const dir = u.team === 'ally' ? 1 : -1;
    const isMeleeUnit = this.isUnitMeleeActor(u);
    const lungeX = u.isTurret ? 0 : (u.phase === 'active' ? dir * Math.round((isMeleeUnit ? 7 : 2) * p.sc) : (u.phase === 'hit_stun' ? -dir * 5 : 0));
    const floatY = u.isFloatingTotem ? Math.round((-20 + Math.sin(this.frameSeq * 0.09) * 4.5) * p.sc) : 0;
    const bobY = (u.phase === 'windup' ? -Math.round(3 * p.sc) : Math.round(Math.sin(this.frameSeq * 0.1 + u.x) * 1.3)) + floatY;
    const cx = p.sx + lungeX;
    const cy = p.sy + bobY;

    const useFc8InCamp = (u.hideOverheadBars && this.tier === 'fc_8bit') || this.hd2dSpriteStyle === 'octopath_pixel';
    const sp = this.getUnitSprite(u, useFc8InCamp);
    if (imageReady(sp?.img)) {
      const isColossalBoss = !u.hideOverheadBars && Boolean(u.isPrimeBoss || u.isUber);
      const baseTall = u.hideOverheadBars ? (useFc8InCamp ? 54 : 66) : (isColossalBoss ? 114 : (u.isElite ? 82 : 72));
      const maxTallCap = isColossalBoss ? 136 : 104;
      const drawH = Math.min(u.denseHeight || maxTallCap, Math.round(baseTall * sc));
      const drawW = Math.round(drawH * (sp.w / sp.h));
      const footY = cy + (isColossalBoss ? 7 : 4);
      ctx.save();
      ctx.imageSmoothingEnabled = !useFc8InCamp;
      // 冷峻接地投影（守关魔神叠加深渊暗血蚀刻压迫法阵与巨型黑雾地影）
      if (isColossalBoss) {
        const dreadR = Math.max(28, drawW * 0.46);
        const dg = ctx.createRadialGradient(cx, footY - 1, 3, cx, footY - 1, dreadR * 1.25);
        dg.addColorStop(0, 'rgba(95, 14, 18, 0.52)');
        dg.addColorStop(0.55, 'rgba(20, 8, 10, 0.46)');
        dg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.ellipse(cx, footY - 1, dreadR * 1.25, Math.max(8, 11 * p.sc), 0, 0, Math.PI * 2);
        ctx.fill();
        // v75 移除首领脚下红色椭圆线框，仅保留深色柔和接地暗影
      } else {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
        ctx.beginPath();
        ctx.ellipse(cx - dir * 2, footY - 1, Math.max(11, drawW * 0.30), Math.max(3.2, 4.5 * p.sc), 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // 近战贴脸突进冷影残像
      if (u.id === 'sorc' && u.isMeleeDash) {
        ctx.globalAlpha = 0.26;
        ctx.drawImage(sp.img, cx - Math.round(drawW / 2) - Math.round(22 * p.sc), footY - drawH, drawW, drawH);
        ctx.globalAlpha = 1.0;
      }
      ctx.translate(cx, footY);
      ctx.scale(dir, 1);
      if (useFc8InCamp) {
        ctx.drawImage(sp.img, -Math.round(drawW / 2), -drawH, drawW, drawH);
      } else {
        this.drawSlicedPuppetSprite(ctx, sp.img, drawW, drawH, {
          phase: u.phase,
          phaseSeed: (u.x || 0) * 1.7 + (u.lane || 0),
          isTurret: u.isTurret
        });
      }
      ctx.restore();
      if (!useFc8InCamp) {
        this.drawProceduralCultOrnaments(ctx, u, cx, footY, drawW, drawH, dir, sc);
      }
      if (!u.hideOverheadBars) {
        this.drawOverheadStatusPlate(ctx, u, cx, footY - drawH + 4, sc, false);
      }
      return;
    }

    ctx.save();
    if (u.id === 'sorc' && u.isMeleeDash) {
      ctx.strokeStyle = 'rgba(245, 194, 107, 0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - Math.round(26 * p.sc), p.sy - Math.round(18 * p.sc));
      ctx.lineTo(cx - 4, p.sy - Math.round(18 * p.sc));
      ctx.moveTo(cx - Math.round(18 * p.sc), p.sy - Math.round(28 * p.sc));
      ctx.lineTo(cx - 2, p.sy - Math.round(28 * p.sc));
      ctx.stroke();
    }
    // 1. 地面透视阴影 + 古铜立牌底座圆盘
    ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
    ctx.beginPath();
    ctx.ellipse(cx - 3, p.sy + 3, wUnit * 0.68, Math.max(4, 6.5 * p.sc), 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1b1713';
    ctx.strokeStyle = u.team === 'ally' ? '#6e5b3e' : '#5c2b29';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(cx, p.sy + 1, wUnit * 0.55, Math.max(3, 4.8 * p.sc), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const bodyFill = u.phase === 'hit_stun' ? '#fff7ed' : '#151210';
    const rimStroke = u.phase === 'hit_stun' ? '#ffffff' : (u.team === 'ally' ? '#e7d7b9' : (u.isPrimeBoss ? '#fca5a5' : '#d6b994'));
    const accentFill = u.phase === 'hit_stun' ? '#ffffff' : u.color;

    ctx.translate(cx, cy);
    ctx.scale(dir, 1);

    // 2. 分角色绘制高辨识度哥特剪影立牌轮廓
    ctx.fillStyle = bodyFill;
    ctx.strokeStyle = rimStroke;
    ctx.lineWidth = 1.45;
    ctx.lineJoin = 'round';

    if (u.kind === 'sorc') {
      const m = u.mastery || 'storm_sorcery';
      // 披风/躯干主体剪影
      ctx.beginPath();
      ctx.moveTo(-wUnit * 0.44, 0);
      ctx.lineTo(-wUnit * 0.34, -hUnit * 0.58);
      if (m === 'zealot_penitent' || m === 'holy_crusader') {
        // 重装宽肩轮廓
        ctx.lineTo(-wUnit * 0.46, -hUnit * 0.72);
        ctx.lineTo(-wUnit * 0.18, -hUnit * 0.78);
        ctx.arc(0, -hUnit * 0.88, wUnit * 0.22, Math.PI * 0.85, Math.PI * 0.15, false);
        ctx.lineTo(wUnit * 0.36, -hUnit * 0.74);
        ctx.lineTo(wUnit * 0.32, 0);
      } else {
        // 兜帽/高领法系与刺客流线披风
        ctx.lineTo(-wUnit * 0.22, -hUnit * 0.78);
        ctx.lineTo(-wUnit * 0.05, -hUnit * 1.02);
        ctx.lineTo(wUnit * 0.18, -hUnit * 0.86);
        ctx.lineTo(wUnit * 0.28, -hUnit * 0.52);
        ctx.lineTo(wUnit * 0.36, 0);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 胸甲/披风内衬专精色纹章
      ctx.fillStyle = accentFill;
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.moveTo(-wUnit * 0.16, -hUnit * 0.16);
      ctx.lineTo(0, -hUnit * 0.68);
      ctx.lineTo(wUnit * 0.16, -hUnit * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      // 6专精标志性武器与头饰剪影
      ctx.strokeStyle = accentFill;
      ctx.fillStyle = accentFill;
      ctx.lineWidth = 2;
      if (m === 'storm_sorcery') {
        // 新月法杖 + 杖顶雷光球
        ctx.beginPath();
        ctx.moveTo(wUnit * 0.36, -2);
        ctx.lineTo(wUnit * 0.46, -hUnit * 1.08);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(wUnit * 0.46, -hUnit * 1.12, 4 * sc, 0, Math.PI * 2);
        ctx.fill();
      } else if (m === 'necrotic_artifice') {
        // 肩部白骨尖刺 + 颅骨魔杖
        ctx.beginPath();
        ctx.moveTo(-wUnit * 0.32, -hUnit * 0.70);
        ctx.lineTo(-wUnit * 0.54, -hUnit * 0.98);
        ctx.moveTo(wUnit * 0.34, -hUnit * 0.15);
        ctx.lineTo(wUnit * 0.52, -hUnit * 0.92);
        ctx.stroke();
        ctx.fillRect(wUnit * 0.46, -hUnit * 0.98, 5 * sc, 5 * sc);
      } else if (m === 'horadric_arcanist') {
        // 背后悬浮赫拉迪姆星轨圆环 + 秘法球
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, -hUnit * 0.86, wUnit * 0.44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(wUnit * 0.44, -hUnit * 0.64, 4.2 * sc, 0, Math.PI * 2);
        ctx.fill();
      } else if (m === 'zealot_penitent') {
        // 亚瑞特双角盔 + 双持狂战士斧
        ctx.beginPath();
        ctx.moveTo(-wUnit * 0.14, -hUnit * 0.95);
        ctx.lineTo(-wUnit * 0.38, -hUnit * 1.14);
        ctx.moveTo(wUnit * 0.12, -hUnit * 0.95);
        ctx.lineTo(wUnit * 0.34, -hUnit * 1.14);
        ctx.stroke();
        // 前手战斧刃
        ctx.beginPath();
        ctx.moveTo(wUnit * 0.36, -hUnit * 0.25);
        ctx.lineTo(wUnit * 0.58, -hUnit * 0.86);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(wUnit * 0.58, -hUnit * 0.78, 6 * sc, -0.8, 1.1);
        ctx.fill();
      } else if (m === 'holy_crusader') {
        // 撒卡兰姆鸢盾 + 高举祝福战锤
        ctx.fillStyle = '#1f1a12';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(wUnit * 0.18, -hUnit * 0.72);
        ctx.lineTo(wUnit * 0.52, -hUnit * 0.72);
        ctx.lineTo(wUnit * 0.48, -hUnit * 0.32);
        ctx.lineTo(wUnit * 0.35, -hUnit * 0.14);
        ctx.lineTo(wUnit * 0.20, -hUnit * 0.32);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 战锤
        ctx.beginPath();
        ctx.moveTo(-wUnit * 0.16, -hUnit * 0.68);
        ctx.lineTo(-wUnit * 0.26, -hUnit * 1.12);
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.fillRect(-wUnit * 0.38, -hUnit * 1.18, 11 * sc, 6 * sc);
      } else if (m === 'shadow_assassin') {
        // 双腕拳剑 (Katars) 寒芒刃锋
        ctx.beginPath();
        ctx.moveTo(wUnit * 0.24, -hUnit * 0.52);
        ctx.lineTo(wUnit * 0.72, -hUnit * 0.68);
        ctx.moveTo(-wUnit * 0.22, -hUnit * 0.44);
        ctx.lineTo(wUnit * 0.54, -hUnit * 0.36);
        ctx.stroke();
      } else if (m === 'valkyrie_ranger') {
        // 朔风游侠：背负羽箭筒 + 前持满月反曲大院长神弓与上弦金箭
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-wUnit * 0.28, -hUnit * 0.68);
        ctx.lineTo(-wUnit * 0.46, -hUnit * 1.02);
        ctx.stroke();
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(wUnit * 0.24, -hUnit * 0.56, hUnit * 0.44, -1.15, 1.15);
        ctx.stroke();
        // 紧绷弓弦与搭弦穿刺金箭
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(wUnit * 0.42, -hUnit * 0.96);
        ctx.lineTo(wUnit * 0.14, -hUnit * 0.56);
        ctx.lineTo(wUnit * 0.42, -hUnit * 0.16);
        ctx.moveTo(wUnit * 0.14, -hUnit * 0.56);
        ctx.lineTo(wUnit * 0.84, -hUnit * 0.56);
        ctx.stroke();
      } else if (m === 'primal_druid') {
        // 荒野古祭司：加尔鹿角狼首冠 + 盘根橡木图腾杖 + 脚下极地飓风环
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(-wUnit * 0.08, -hUnit * 0.96);
        ctx.lineTo(-wUnit * 0.38, -hUnit * 1.22);
        ctx.moveTo(-wUnit * 0.24, -hUnit * 1.10);
        ctx.lineTo(-wUnit * 0.12, -hUnit * 1.24);
        ctx.moveTo(wUnit * 0.10, -hUnit * 0.96);
        ctx.lineTo(wUnit * 0.36, -hUnit * 1.20);
        // 橡木古杖
        ctx.moveTo(wUnit * 0.36, 0);
        ctx.lineTo(wUnit * 0.44, -hUnit * 1.05);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(wUnit * 0.44, -hUnit * 1.08, 4.2 * sc, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (u.kind === 'merc') {
      const mt = u.mercType || 'act2_desert';
      if (mt === 'act1_rogue') {
        // 第一幕修女会游侠·艾莲娜：飘逸高马尾兜帽披风 + 远程穿刺长弓
        ctx.beginPath();
        ctx.moveTo(-wUnit * 0.34, 0);
        ctx.lineTo(-wUnit * 0.24, -hUnit * 0.74);
        ctx.lineTo(-wUnit * 0.42, -hUnit * 0.92); // 飘动马尾翎羽
        ctx.lineTo(0, -hUnit * 1.00);
        ctx.lineTo(wUnit * 0.24, -hUnit * 0.72);
        ctx.lineTo(wUnit * 0.30, 0);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(wUnit * 0.22, -hUnit * 0.55, hUnit * 0.38, -1.1, 1.1); ctx.stroke();
        ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(wUnit * 0.12, -hUnit * 0.55); ctx.lineTo(wUnit * 0.75, -hUnit * 0.55); ctx.stroke();
      } else if (mt === 'act3_ironwolf') {
        // 第三幕库拉斯特铁狼法师·艾苏尔：高领法冠 + 库拉斯特菱形魔盾 + 秘法符文剑
        ctx.beginPath();
        ctx.moveTo(-wUnit * 0.36, 0);
        ctx.lineTo(-wUnit * 0.28, -hUnit * 0.76);
        ctx.lineTo(0, -hUnit * 1.05);
        ctx.lineTo(wUnit * 0.26, -hUnit * 0.74);
        ctx.lineTo(wUnit * 0.34, 0);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        // 魔盾
        ctx.fillStyle = '#0f172a'; ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(wUnit * 0.16, -hUnit * 0.68); ctx.lineTo(wUnit * 0.48, -hUnit * 0.68);
        ctx.lineTo(wUnit * 0.32, -hUnit * 0.18); ctx.closePath(); ctx.fill(); ctx.stroke();
        // 符文剑与悬浮冰雷球
        ctx.beginPath(); ctx.moveTo(-wUnit * 0.18, -hUnit * 0.62); ctx.lineTo(-wUnit * 0.24, -hUnit * 1.12); ctx.stroke();
        ctx.fillStyle = '#7dd3fc'; ctx.beginPath(); ctx.arc(wUnit * 0.42, -hUnit * 0.92, 3.6 * sc, 0, Math.PI * 2); ctx.fill();
      } else if (mt === 'act5_barbarian') {
        // 第五幕亚瑞特重卫·科力克：魁梧宽肩双角重盔 + 斜劈双手巨剑
        ctx.beginPath();
        ctx.moveTo(-wUnit * 0.48, 0);
        ctx.lineTo(-wUnit * 0.44, -hUnit * 0.76);
        ctx.lineTo(-wUnit * 0.34, -hUnit * 1.14);
        ctx.lineTo(0, -hUnit * 0.94);
        ctx.lineTo(wUnit * 0.34, -hUnit * 1.14);
        ctx.lineTo(wUnit * 0.42, -hUnit * 0.74);
        ctx.lineTo(wUnit * 0.42, 0);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        // 巨型双手大剑
        ctx.strokeStyle = '#fdba74'; ctx.lineWidth = 3.0;
        ctx.beginPath(); ctx.moveTo(wUnit * 0.24, -hUnit * 0.28); ctx.lineTo(wUnit * 0.78, -hUnit * 1.12); ctx.stroke();
      } else {
        // 第二幕沙漠枪兵·米山：尖顶铁盔 + 飘带 + 超长斜握无形巨长斧
        ctx.beginPath();
        ctx.moveTo(-wUnit * 0.36, 0);
        ctx.lineTo(-wUnit * 0.26, -hUnit * 0.72);
        ctx.lineTo(0, -hUnit * 1.04);
        ctx.lineTo(wUnit * 0.24, -hUnit * 0.72);
        ctx.lineTo(wUnit * 0.32, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#d6c7ae';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-wUnit * 0.42, -hUnit * 0.18);
        ctx.lineTo(wUnit * 0.85, -hUnit * 1.14);
        ctx.stroke();
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.moveTo(wUnit * 0.72, -hUnit * 1.02);
        ctx.lineTo(wUnit * 0.98, -hUnit * 1.22);
        ctx.lineTo(wUnit * 0.96, -hUnit * 0.92);
        ctx.closePath();
        ctx.fill();
      }
    } else if (u.kind === 'golem') {
      // 钢铁石魔：厚重铆钉构装巨躯 + 熔炉胸口核心
      ctx.beginPath();
      ctx.moveTo(-wUnit * 0.48, 0);
      ctx.lineTo(-wUnit * 0.54, -hUnit * 0.68);
      ctx.lineTo(-wUnit * 0.22, -hUnit * 0.96);
      ctx.lineTo(wUnit * 0.22, -hUnit * 0.96);
      ctx.lineTo(wUnit * 0.54, -hUnit * 0.68);
      ctx.lineTo(wUnit * 0.46, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-wUnit * 0.18, -hUnit * 0.68, wUnit * 0.36, 4 * sc);
    } else if (u.kind === 'boss') {
      // 魔神 / 暗金精英领主：高耸弯曲恶魔双角 + 锯齿背棘骨翼 + 猩红魔眼
      ctx.beginPath();
      ctx.moveTo(-wUnit * 0.48, 0);
      ctx.lineTo(-wUnit * 0.56, -hUnit * 0.64);
      ctx.lineTo(-wUnit * 0.76, -hUnit * 0.94); // 背部骨翼尖刺
      ctx.lineTo(-wUnit * 0.28, -hUnit * 0.82);
      ctx.lineTo(-wUnit * 0.44, -hUnit * 1.18); // 后弯魔角
      ctx.lineTo(-wUnit * 0.06, -hUnit * 0.94);
      ctx.lineTo(wUnit * 0.18, -hUnit * 0.94);
      ctx.lineTo(wUnit * 0.46, -hUnit * 1.20); // 前弯魔角
      ctx.lineTo(wUnit * 0.28, -hUnit * 0.76);
      ctx.lineTo(wUnit * 0.48, -hUnit * 0.46);
      ctx.lineTo(wUnit * 0.40, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 魔神核心裂隙与炽热双目
      ctx.fillStyle = accentFill;
      ctx.fillRect(wUnit * 0.04, -hUnit * 0.84, 4.5 * sc, 2.8 * sc);
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.moveTo(-wUnit * 0.15, -hUnit * 0.30);
      ctx.lineTo(wUnit * 0.05, -hUnit * 0.66);
      ctx.lineTo(wUnit * 0.20, -hUnit * 0.30);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (u.combatRole === 'ranged_archer') {
      // 后排恶魔弓弩手 / 投矛猎手 / 吹箭鬼娃：流线兜帽 + 骸骨反曲猎弓与淬毒箭矢
      ctx.beginPath();
      ctx.moveTo(-wUnit * 0.34, 0);
      ctx.lineTo(-wUnit * 0.26, -hUnit * 0.68);
      ctx.lineTo(-wUnit * 0.04, -hUnit * 1.00);
      ctx.lineTo(wUnit * 0.22, -hUnit * 0.72);
      ctx.lineTo(wUnit * 0.30, 0);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = accentFill;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(wUnit * 0.24, -hUnit * 0.56, hUnit * 0.38, -1.1, 1.1);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(wUnit * 0.10, -hUnit * 0.56);
      ctx.lineTo(wUnit * 0.76, -hUnit * 0.56);
      ctx.stroke();
    } else if (u.combatRole === 'ranged_caster' || u.combatRole === 'hexer_curser') {
      // 死灵咒术巫师 / 遗忘骑士 / 电鬼幽魂：高耸巫妖尖冠长袍 + 颅骨法杖 + 悬浮咒印球
      ctx.beginPath();
      ctx.moveTo(-wUnit * 0.40, 0);
      ctx.lineTo(-wUnit * 0.28, -hUnit * 0.74);
      ctx.lineTo(-wUnit * 0.14, -hUnit * 1.12);
      ctx.lineTo(wUnit * 0.12, -hUnit * 0.88);
      ctx.lineTo(wUnit * 0.28, -hUnit * 0.60);
      ctx.lineTo(wUnit * 0.34, 0);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = accentFill;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(wUnit * 0.30, -2);
      ctx.lineTo(wUnit * 0.48, -hUnit * 1.02);
      ctx.stroke();
      ctx.fillStyle = accentFill;
      ctx.beginPath();
      ctx.arc(wUnit * 0.48, -hUnit * 1.08, 4.2 * sc, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 前排重装恶魔 / 疫毒食尸鬼 / 狂暴牛头怪：羊角剪影 + 锯齿战斧
      ctx.beginPath();
      ctx.moveTo(-wUnit * 0.38, 0);
      ctx.lineTo(-wUnit * 0.32, -hUnit * 0.66);
      ctx.lineTo(-wUnit * 0.26, -hUnit * 1.02);
      ctx.lineTo(0, -hUnit * 0.84);
      ctx.lineTo(wUnit * 0.24, -hUnit * 1.02);
      ctx.lineTo(wUnit * 0.32, -hUnit * 0.62);
      ctx.lineTo(wUnit * 0.34, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = u.combatRole === 'dot_inflictor' ? '#84cc16' : '#ef4444';
      ctx.fillRect(wUnit * 0.06, -hUnit * 0.76, 3.2 * sc, 2.2 * sc);
      ctx.strokeStyle = u.combatRole === 'dot_inflictor' ? '#a3e635' : '#a89f91';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(wUnit * 0.30, -hUnit * 0.32);
      ctx.lineTo(wUnit * 0.56, -hUnit * 0.78);
      ctx.stroke();
    }
    ctx.restore();

    // 3. 双模式统一头顶信息牌：Lv.等级 + 红色生命条(HP) + 蓝色法力/技能条(MP)
    if (!u.hideOverheadBars) this.drawOverheadStatusPlate(ctx, u, cx, cy - hUnit, sc, false);
  },

  drawOverheadStatusPlate(ctx, u, cx, unitTopY, sc = 1.0, is8Bit = false) {
    const hpRatio = Math.max(0, Math.min(1, (u.hp || 0) / Math.max(1, u.maxHp || 1)));
    const mpRatio = Math.max(0, Math.min(1, (u.mp ?? 1) / Math.max(0.0001, u.maxMp || 1)));
    const rankPrefix = u.isUber ? '☠' : (u.isPrimeBoss ? '★' : (u.isElite ? '◆' : ''));
    const lvlText = `${rankPrefix}Lv.${u.lvl || 1}`;
    ctx.save();
    if (u.isNamedMiElite || u.denseHeight) {
      const width = u.denseHeight ? Math.round(u.denseHeight * 0.56) : 42;
      const y = Math.max(12, Math.round(unitTopY - 8));
      const left = Math.round(cx - width / 2);
      if (u.isNamedMiElite) {
        ctx.strokeStyle = '#c084fc';
        ctx.shadowColor = '#a855f7';
        ctx.shadowBlur = is8Bit ? 0 : 5;
        ctx.beginPath();
        ctx.ellipse(cx, y + 2, width * 0.65, 6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = u.isNamedMiElite ? '#fcd34d' : '#241916';
      ctx.fillRect(left - 1, y - 1, width + 2, 7);
      ctx.fillStyle = '#250a12';
      ctx.fillRect(left, y, width, 5);
      ctx.fillStyle = u.isNamedMiElite ? '#a855f7' : '#ce4545';
      ctx.fillRect(left, y, Math.round(width * hpRatio), 3);
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(left, y + 4, Math.round(width * mpRatio), 1);
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a';
      const label = u.isNamedMiElite ? `◆${u.name || lvlText}` : rankPrefix;
      ctx.fillText(label, cx, y - 3, width + 6);
      if (u.isCursed || u.dotColor) {
        ctx.fillStyle = u.isCursed ? '#f0abfc' : u.dotColor;
        ctx.fillText('✦', left - 4, y + 5);
      }
    } else if (is8Bit) {
      const bw = u.isPrimeBoss ? 40 : (u.isElite || u.id === 'sorc' ? 36 : 32);
      const bx = Math.round(cx - bw / 2);
      const by = Math.max(14, Math.round(unitTopY - 12));
      const hpW = Math.round(bw * hpRatio);
      const mpW = Math.round(bw * mpRatio);
      // 像素外框（黑底 + 复古单像素亮边）
      ctx.fillStyle = '#050507';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 10);
      ctx.strokeStyle = u.team === 'ally' ? '#7b8e99' : (u.isPrimeBoss ? '#9e5c58' : (u.isElite ? '#9e8554' : '#575049'));
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - 1.5, by - 1.5, bw + 3, 11);
      // 暗凝血红条 HP (4px) + 1px 分隔 + 幽蓝青金条 MP (3px)（低饱和暗黑调色）
      ctx.fillStyle = '#1f090b';
      ctx.fillRect(bx, by, bw, 4);
      ctx.fillStyle = '#9c2d2d';
      if (hpW > 0) ctx.fillRect(bx, by, hpW, 4);
      ctx.fillStyle = '#091321';
      ctx.fillRect(bx, by + 5, bw, 3);
      ctx.fillStyle = '#345c85';
      if (mpW > 0) ctx.fillRect(bx, by + 5, mpW, 3);
      // FC 8-Bit 复古 8×8 点阵碑刻等级字样 + 四向 1px 深黑铁描边（风化古铜/骨灰低亮度配色）
      const lx = Math.round(cx), ly = by - 5;
      ctx.font = '400 8px "Press Start 2P", "Fusion Pixel 12px Monospaced SC", "SimSun", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#080706';
      ctx.fillText(lvlText, lx - 1, ly);
      ctx.fillText(lvlText, lx + 1, ly);
      ctx.fillText(lvlText, lx, ly - 1);
      ctx.fillText(lvlText, lx, ly + 1);
      ctx.fillStyle = u.team === 'ally' ? '#b39b6d' : (u.isPrimeBoss ? '#b57874' : (u.isElite ? '#b59962' : '#999084'));
      ctx.fillText(lvlText, lx, ly);
    } else {
      const clampSc = Math.min(1.22, Math.max(0.86, sc));
      const bw = Math.round((u.isPrimeBoss ? 46 : (u.isElite || u.id === 'sorc' ? 38 : 32)) * clampSc);
      const bx = Math.round(cx - bw / 2);
      const by = Math.max(15, Math.round(unitTopY - 14 * clampSc));
      const hpW = Math.round(bw * hpRatio);
      const mpW = Math.round(bw * mpRatio);
      // 风化黑铁底槽 + 旧古铜暗金描边
      ctx.fillStyle = 'rgba(9, 8, 7, 0.88)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 10);
      ctx.strokeStyle = u.team === 'ally' ? 'rgba(148, 126, 84, 0.64)' : (u.isPrimeBoss ? 'rgba(156, 76, 72, 0.72)' : (u.isElite ? 'rgba(158, 128, 72, 0.66)' : 'rgba(78, 68, 58, 0.58)'));
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - 1, by - 1, bw + 2, 10);
      // 凝血暗红 HP (4px) + 克制微反光
      ctx.fillStyle = '#1f0b0b';
      ctx.fillRect(bx, by, bw, 4);
      if (hpW > 0) {
        ctx.fillStyle = u.isPrimeBoss ? '#a33131' : '#8f2929';
        ctx.fillRect(bx, by, hpW, 4);
        ctx.fillStyle = 'rgba(206, 148, 142, 0.22)';
        ctx.fillRect(bx, by, hpW, 1);
      }
      // 幽邃青金蓝 MP / 行动能量 (3px)
      ctx.fillStyle = '#0a1322';
      ctx.fillRect(bx, by + 5, bw, 3);
      if (mpW > 0) {
        ctx.fillStyle = '#31577d';
        ctx.fillRect(bx, by + 5, mpW, 3);
        ctx.fillStyle = 'rgba(152, 178, 206, 0.22)';
        ctx.fillRect(bx, by + 5, mpW, 1);
      }
      // 头顶古典罗马碑刻等级铭文（Cinzel / Garamond 衬线体 + 低饱和风化古铜骨色）
      const lx = Math.round(cx), ly = by - 4;
      ctx.save();
      ctx.globalAlpha = 0.90;
      ctx.font = `600 ${u.isPrimeBoss || u.id === 'sorc' ? 11.5 : 10.5}px "Cinzel", "EB Garamond", "Cormorant Garamond", "Palatino Linotype", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(10, 8, 6, 0.90)';
      ctx.strokeText(lvlText, lx, ly);
      ctx.fillStyle = u.team === 'ally' ? '#b89f72' : (u.isPrimeBoss ? '#ba7d78' : (u.isElite ? '#b89c64' : '#9e9589'));
      ctx.fillText(lvlText, lx, ly);
      ctx.restore();
    }
    if (u.isTarget || u.hitFlashFrames > 0) {
      ctx.textAlign = 'center';
      ctx.font = '10px sans-serif';
      ctx.fillStyle = '#fff3ad';
      ctx.fillText('▼', cx, Math.max(10, unitTopY - 21));
    }
    // 头顶诅咒紫红咒印环 & 身周持续 DoT 侵蚀微粒（8-Bit 与 HD-2D 双模式同步可见）
    if (u.isCursed && !u.denseHeight && !u.isNamedMiElite) {
      const cyTop = is8Bit ? Math.max(10, Math.round(unitTopY - 24)) : Math.max(12, Math.round(unitTopY - 27));
      const drewCurse = this.drawVfxSprite(ctx, 'vfx_necrotic_curse', cx, cyTop, {
        is8Bit,
        size: is8Bit ? 24 : 30,
        alpha: 0.92,
        additive: true
      });
      if (!drewCurse) {
        ctx.strokeStyle = u.team === 'ally' ? '#e879f9' : '#818cf8';
        ctx.lineWidth = is8Bit ? 1.5 : 1.8;
        ctx.beginPath();
        ctx.ellipse(Math.round(cx), cyTop, is8Bit ? 10 : 12, 3.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // v76 移除怪物/单位身上半空漂浮的 DoT 彩色小方块
    ctx.restore();
  },

  enemyProjectiles: [],
  pushEnemyProjectileFx(enemy, targetWho, style, color) {
    const idx = (Game.combat && Game.combat.enemies) ? Math.max(0, Game.combat.enemies.indexOf(enemy)) : 0;
    const { lane: fromLane, x: fromX } = this.liveEnemyPositions.find(p => p.uid === (enemy.uid ?? enemy.id))
      ?? enemySlot(enemy, idx, Game.combat?.enemies?.length || 0);
    const toX = targetWho === 'merc' ? (this.liveMercPos?.x || getActiveMercSpec().stageX) : (this.liveHeroPos?.x || this.getBaseFormationHeroX(getActiveMasteryKey(), getActiveMasteryKit()));
    const toLane = targetWho === 'merc' ? (this.liveMercPos?.lane ?? 1) : (this.liveHeroPos?.lane ?? 1);
    this.enemyProjectiles.push({ fromX, fromLane, toX, toLane, style: style || 'orb', color: color || '#f87171', age: 0, maxAge: style === 'beam' ? 9 : 13 });
    if (this.enemyProjectiles.length > 14) this.enemyProjectiles.shift();
  },

  drawEnemyProjectilesFx(ctx, projPt, is8Bit = false, advanceAge = true) {
    if (!this.enemyProjectiles || this.enemyProjectiles.length === 0) return;
    ctx.save();
    const fromChest = is8Bit ? 28 : 44;
    const toChest = is8Bit ? 26 : 42;
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      if (advanceAge) ep.age += 1;
      const t = Math.min(1, ep.age / ep.maxAge);
      const pFrom = projPt(ep.fromX, ep.fromLane);
      const pTo = projPt(ep.toX, ep.toLane);
      const curX = Math.round(pFrom.sx + (pTo.sx - pFrom.sx) * t);
      const curY = Math.round((pFrom.sy - fromChest) + ((pTo.sy - toChest) - (pFrom.sy - fromChest)) * t);
      const ang = Math.atan2((pTo.sy - toChest) - (pFrom.sy - fromChest), pTo.sx - pFrom.sx);
      let drewSprite = false;
      if (ep.style === 'beam') {
        drewSprite = this.drawVfxSprite(ctx, 'vfx_lightning_arc', (pFrom.sx + pTo.sx) * 0.5, (pFrom.sy + pTo.sy) * 0.5 - 22, {
          is8Bit, size: Math.max(48, Math.round(Math.hypot(pTo.sx - pFrom.sx, pTo.sy - pFrom.sy) * 0.72)), rot: ang, alpha: 0.92, additive: true
        });
      } else if (ep.style === 'curse') {
        drewSprite = this.drawVfxSprite(ctx, 'vfx_necrotic_curse', pTo.sx, pTo.sy - 36, {
          is8Bit, size: Math.round((is8Bit ? 28 : 38) * (0.8 + t * 0.35)), alpha: 1 - t * 0.25, additive: true
        });
      } else if (ep.style === 'arrow' || ep.style === 'javelin' || ep.style === 'dart') {
        drewSprite = this.drawVfxSprite(ctx, ep.style === 'javelin' ? 'vfx_lightning_javelin' : 'vfx_golden_arrow_volley', curX, curY, {
          is8Bit, size: ep.style === 'javelin' ? 42 : 28, rot: ang, alpha: 0.92, additive: true
        });
      } else if (ep.style === 'fireball') {
        drewSprite = this.drawVfxSprite(ctx, 'vfx_meteor_fireball', curX, curY, {
          is8Bit, size: is8Bit ? 28 : 34, flipX: true, alpha: 0.95, additive: true
        });
      } else {
        const orbKey = ep.color === '#84cc16' ? 'vfx_poison_corpse_blast' : (ep.color === '#7dd3fc' ? 'vfx_frozen_orb' : (ep.color === '#c084fc' ? 'vfx_arcane_singularity' : 'vfx_bone_spear'));
        drewSprite = this.drawVfxSprite(ctx, orbKey, curX, curY, {
          is8Bit, size: is8Bit ? 24 : 30, rot: orbKey === 'vfx_bone_spear' ? ang : this.frameSeq * 0.22, alpha: 0.92, additive: true
        });
      }
      if (!drewSprite) {
        ctx.strokeStyle = ep.color;
        ctx.fillStyle = ep.color;
        if (ep.style === 'beam') {
          ctx.lineWidth = is8Bit ? 2 : 2.4;
          ctx.beginPath();
          ctx.moveTo(pFrom.sx - 8, pFrom.sy - 24);
          ctx.lineTo((pFrom.sx + pTo.sx) * 0.5, (pFrom.sy + pTo.sy) * 0.5 - 30 + (this.frameSeq % 2 === 0 ? 7 : -7));
          ctx.lineTo(pTo.sx + 6, pTo.sy - 20);
          ctx.stroke();
        } else if (ep.style === 'curse') {
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(pTo.sx, pTo.sy - 34, 12 + t * 10, 5 + t * 3, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (ep.style === 'arrow' || ep.style === 'javelin' || ep.style === 'dart') {
          ctx.lineWidth = ep.style === 'javelin' ? 2.4 : 1.8;
          ctx.beginPath();
          ctx.moveTo(curX + 12, curY - 1);
          ctx.lineTo(curX - 6, curY + 1);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(curX, curY, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (advanceAge && ep.age >= ep.maxAge) this.enemyProjectiles.splice(i, 1);
    }
    ctx.restore();
  },

  // 绘制 8 专精×双流派 Nano Banana 双模式近战刀弧/旋风/龙爪与远程法术/元素/弹道技能特效（v62：支持 eCtx 受控 HDR 辉光回声，彻底解决暗色系贴图被压暗与高亮闪电过曝失衡）
  drawMasterySkillFx(ctx, sorc, enemies, projPt, kit, is8Bit = false, eCtx = null) {
    if (!sorc || !enemies || enemies.length === 0) return;
    const hAnc = this.getUnitAnchors(sorc, projPt, is8Bit);
    const t0Anc = this.getUnitAnchors(enemies[0], projPt, is8Bit);
    const sk = sorc.skillKind || 'light_bolt';
    const doc = kit.doctrine || 'A';
    const mKey = sorc.mastery;
    const isMelee = this.isHeroMeleeAction(mKey, kit, sk);
    const travelT = Math.max(0, Math.min(1, (sorc.prog - 0.36) / 0.56));
    ctx.save();

    // 受控双通道贴图绘制：为低/中亮度特效（龙卷风、火球、骨矛、剑弧、金箭、黑洞、毒爆）补足 eCtx 辉光穿透暗场，对高亮电弧/天拳抑制过曝
    const drawSkillSprite = (vfxKey, x, y, opts: Record<string, any> = {}, hdrEcho = 0.38) => {
      this.drawVfxSprite(ctx, vfxKey, x, y, opts);
      if (!is8Bit && eCtx && hdrEcho > 0) {
        const baseA = opts.alpha != null ? opts.alpha : 0.92;
        this.drawVfxSprite(eCtx, vfxKey, x, y, Object.assign({}, opts, {
          alpha: Math.min(0.62, baseA * hdrEcho),
          additive: true
        }));
      }
    };

    // 1. 槽位0 (curse_lr)：护盾 / 战吼 / 影散 / 野性咆哮 / 布设哨卫 / 诅咒 / 狩猎印记
    if (sk === 'curse_lr') {
      if (mKey === 'storm_sorcery') {
        drawSkillSprite('vfx_static_storm_shield', hAnc.sx, hAnc.chestY, {
          is8Bit, size: is8Bit ? 50 : 66, rot: this.frameSeq * 0.14, alpha: 0.88, additive: true
        }, 0.24);
      } else if (mKey === 'zealot_penitent') {
        drawSkillSprite('vfx_whirlwind_warcry', hAnc.sx, hAnc.chestY, {
          is8Bit, size: Math.round((is8Bit ? 46 : 62) * (0.82 + travelT * 0.28)), alpha: 0.84, additive: true
        }, 0.28);
      } else if (mKey === 'holy_crusader') {
        drawSkillSprite('vfx_holy_consecration', hAnc.sx, hAnc.chestY, {
          is8Bit, size: is8Bit ? 44 : 58, alpha: 0.84, additive: true
        }, 0.24);
      } else if (mKey === 'shadow_assassin') {
        if (doc === 'B') {
          drawSkillSprite('vfx_static_storm_shield', hAnc.sx, hAnc.chestY, {
            is8Bit, size: is8Bit ? 46 : 60, rot: -this.frameSeq * 0.18, filter: is8Bit ? '' : 'hue-rotate(140deg)', alpha: 0.82, additive: true
          }, 0.22);
        } else {
          const tp = projPt(4.2, 1);
          drawSkillSprite('vfx_static_storm_shield', tp.sx, tp.sy - 16, {
            is8Bit, size: is8Bit ? 40 : 50, squashY: 0.50, alpha: 0.76, additive: true
          }, 0.16);
        }
      } else if (mKey === 'primal_druid') {
        if (doc === 'B') {
          drawSkillSprite('vfx_crimson_cleave', hAnc.sx + 6, hAnc.chestY, {
            is8Bit, size: is8Bit ? 54 : 74, filter: is8Bit ? '' : 'hue-rotate(85deg) saturate(1.35)', alpha: 0.94, additive: true
          }, 0.44);
        } else {
          // 极地飓风甲：双层反旋寒风龙卷护体，清晰环绕德鲁伊周身
          drawSkillSprite('vfx_primal_tornado', hAnc.sx, hAnc.chestY - 4, {
            is8Bit, size: is8Bit ? 58 : 78, alpha: 0.94, additive: true
          }, 0.46);
          drawSkillSprite('vfx_static_storm_shield', hAnc.sx, hAnc.chestY + 2, {
            is8Bit, size: is8Bit ? 48 : 64, rot: -this.frameSeq * 0.20, alpha: 0.72, additive: true
          }, 0.26);
        }
      } else if (mKey === 'horadric_arcanist') {
        if (doc === 'B') {
          drawSkillSprite('vfx_static_storm_shield', hAnc.sx, hAnc.chestY, {
            is8Bit, size: is8Bit ? 48 : 64, rot: -this.frameSeq * 0.18,
            filter: is8Bit ? '' : 'hue-rotate(155deg) saturate(1.4)', alpha: 0.86, additive: true
          }, 0.28);
          drawSkillSprite('vfx_arcane_singularity', t0Anc.sx + 10, t0Anc.chestY, {
            is8Bit, size: is8Bit ? 56 : 76, rot: -this.frameSeq * 0.22,
            filter: is8Bit ? '' : 'hue-rotate(48deg) saturate(1.35)', alpha: 0.92, additive: true
          }, 0.38);
        } else {
          drawSkillSprite('vfx_arcane_singularity', t0Anc.sx + 10, t0Anc.chestY, {
            is8Bit, size: is8Bit ? 58 : 80, rot: this.frameSeq * 0.14,
            filter: is8Bit ? '' : 'hue-rotate(-58deg) brightness(1.18)', alpha: 0.90, additive: true
          }, 0.36);
        }
      } else if (mKey === 'valkyrie_ranger') {
        enemies.slice(0, 4).forEach(en => {
          const ea = this.getUnitAnchors(en, projPt, is8Bit);
          drawSkillSprite('vfx_holy_consecration', ea.sx, ea.headTopY, {
            is8Bit, size: Math.round((is8Bit ? 26 : 34) * ea.sc), alpha: 0.92, additive: true
          }, 0.34);
        });
      } else {
        enemies.slice(0, 4).forEach(en => {
          const ea = this.getUnitAnchors(en, projPt, is8Bit);
          drawSkillSprite('vfx_necrotic_curse', ea.sx, ea.headTopY, {
            is8Bit, size: Math.round((is8Bit ? 30 : 40) * ea.sc), alpha: 0.94, additive: true
          }, 0.36);
        });
      }
      ctx.restore();
      return;
    }

    // 2. 近战贴身流派（命中点严格锚定在目标首怪胸膛）
    if (isMelee) {
      const hitX = Math.round(t0Anc.sx - 4);
      const hitY = t0Anc.chestY;
      if (mKey === 'holy_crusader') {
        if (sk === 'chain_light') {
          // 热诚圣焰五连斩：三道扇形交错高速圣金剑弧连斩敌阵！
          for (const [angOff, ox, oy] of [[-0.36, -6, -8], [0.02, 2, 0], [0.38, -4, 8]]) {
            drawSkillSprite('vfx_crimson_cleave', hitX + ox, hitY + oy, {
              is8Bit, size: Math.round((is8Bit ? 50 : 68) * t0Anc.sc), rot: angOff,
              filter: is8Bit ? '' : 'hue-rotate(38deg) brightness(1.3)', alpha: 0.92, additive: true
            }, 0.42);
          }
        } else {
          // 神圣盾击·处决：克制天拳贴图过曝峰值，突出金色盾徽冲击
          drawSkillSprite('vfx_fist_of_heavens', hitX, hitY, {
            is8Bit, size: Math.round((is8Bit ? 44 : 58) * t0Anc.sc), alpha: 0.78, additive: true
          }, 0.10);
        }
      } else if (mKey === 'shadow_assassin') {
        drawSkillSprite('vfx_phoenix_dragon_claw', hitX, hitY, {
          is8Bit, size: Math.round((is8Bit ? 54 : 74) * t0Anc.sc), rot: (this.frameSeq % 2) * 0.18, alpha: 0.94, additive: true
        }, 0.34);
      } else if (mKey === 'valkyrie_ranger') {
        drawSkillSprite('vfx_lightning_javelin', hitX - 6, hitY, {
          is8Bit, size: Math.round((is8Bit ? 56 : 74) * t0Anc.sc), rot: 0.04, alpha: 0.96, additive: true
        }, 0.32);
        drawSkillSprite('vfx_lightning_arc', hitX + 12, hitY, {
          is8Bit, size: Math.round((is8Bit ? 44 : 58) * t0Anc.sc), alpha: 0.76, additive: true
        }, 0.10);
      } else if (mKey === 'zealot_penitent' && doc === 'A' && sk === 'chain_light') {
        // 亚瑞特旋风斩：双层反旋赤金钢铁剑刃风暴
        const midX = Math.round((hAnc.sx + hitX) * 0.5);
        drawSkillSprite('vfx_whirlwind_warcry', midX, hitY + 4, {
          is8Bit, size: Math.round((is8Bit ? 64 : 88) * t0Anc.sc), rot: this.frameSeq * 0.48, squashY: 0.72, alpha: 0.96, additive: true
        }, 0.46);
        drawSkillSprite('vfx_crimson_cleave', hitX, hitY, {
          is8Bit, size: Math.round((is8Bit ? 48 : 64) * t0Anc.sc), rot: -this.frameSeq * 0.42, alpha: 0.86, additive: true
        }, 0.38);
      } else if (mKey === 'zealot_penitent' && doc === 'B') {
        // 狂暴沸血斩：十字交叉赤紫纯魔重劈刀芒
        drawSkillSprite('vfx_crimson_cleave', hitX, hitY, {
          is8Bit, size: Math.round((is8Bit ? 58 : 80) * t0Anc.sc), rot: -0.24, alpha: 0.96, additive: true
        }, 0.48);
        drawSkillSprite('vfx_crimson_cleave', hitX + 4, hitY - 2, {
          is8Bit, size: Math.round((is8Bit ? 50 : 68) * t0Anc.sc), rot: 0.42,
          filter: is8Bit ? '' : 'hue-rotate(-28deg) brightness(1.25)', alpha: 0.88, additive: true
        }, 0.40);
      } else {
        const isDruidFeral = (mKey === 'primal_druid');
        drawSkillSprite('vfx_crimson_cleave', hitX, hitY, {
          is8Bit, size: Math.round((is8Bit ? 58 : 80) * t0Anc.sc),
          filter: (!is8Bit && isDruidFeral) ? 'hue-rotate(85deg) saturate(1.4) brightness(1.18)' : '',
          alpha: 0.96, additive: true
        }, 0.46);
        if (isDruidFeral) {
          drawSkillSprite('vfx_crimson_cleave', hitX + 6, hitY - 5, {
            is8Bit, size: Math.round((is8Bit ? 46 : 64) * t0Anc.sc), rot: 0.36,
            filter: is8Bit ? '' : 'hue-rotate(55deg) brightness(1.25)', alpha: 0.88, additive: true
          }, 0.38);
        }
      }
      ctx.restore();
      return;
    }

    // 3. 远程流派精准弹道与范围奇观
    if (mKey === 'shadow_assassin' && doc !== 'B') {
      // v62 刺客路线A减闪降噪：抑制电阱叠加刺眼白光，保持冷峻青蓝机关质感
      if (sk === 'static_field' || sk === 'light_bolt') {
        const targets = sk === 'static_field' ? enemies.slice(0, 3) : [enemies[0]];
        targets.forEach((en, ti) => {
          const ea = this.getUnitAnchors(en, projPt, is8Bit);
          const tSub = Math.min(1, Math.max(0, travelT * 1.12 - ti * 0.10));
          const sx = Math.round(hAnc.muzzleX + (ea.sx - hAnc.muzzleX) * tSub);
          const arcLift = Math.sin(tSub * Math.PI) * (sk === 'static_field' ? 28 : 16);
          const dstY = sk === 'light_bolt' ? (ea.footY - 6) : ea.chestY;
          const sy = Math.round(hAnc.muzzleY + (dstY - hAnc.muzzleY) * tSub - arcLift);
          drawSkillSprite('vfx_fire_blast_trap', sx, sy, {
            is8Bit, size: sk === 'static_field' ? (is8Bit ? 38 : 50) : (is8Bit ? 28 : 36), rot: this.frameSeq * 0.22 + ti, alpha: sk === 'static_field' ? 0.86 : 0.72, additive: true
          }, 0.18);
          if (sk === 'light_bolt' && tSub > 0.48) {
            drawSkillSprite('vfx_lightning_arc', ea.sx, ea.chestY, {
              is8Bit, size: is8Bit ? 34 : 44, rot: 0.22, alpha: 0.54, additive: true
            }, 0.06);
          }
        });
      } else {
        enemies.slice(0, 3).forEach((en, ti) => {
          const ea = this.getUnitAnchors(en, projPt, is8Bit);
          const tSub = Math.min(1, Math.max(0, travelT * 1.15 - ti * 0.12));
          const sx = Math.round(hAnc.muzzleX + (ea.sx - hAnc.muzzleX) * tSub);
          const sy = Math.round(hAnc.muzzleY + (ea.chestY - hAnc.muzzleY) * tSub);
          drawSkillSprite('vfx_blade_shuriken', sx, sy, {
            is8Bit, size: is8Bit ? 32 : 42, rot: this.frameSeq * 0.48 + ti, alpha: 0.94, additive: true
          }, 0.30);
        });
      }
      ctx.restore();
      return;
    }

    if (mKey === 'storm_sorcery') {
      if (sk === 'static_field') {
        drawSkillSprite('vfx_static_storm_shield', t0Anc.sx + 12, t0Anc.chestY, {
          is8Bit, size: Math.round((is8Bit ? 62 : 84) * (0.68 + travelT * 0.45)), rot: this.frameSeq * 0.2, squashY: 0.56, alpha: 0.86, additive: true
        }, 0.24);
      } else if (doc === 'B' && sk === 'chain_light') {
        const farAnc = this.getUnitAnchors(enemies[Math.min(enemies.length - 1, 2)], projPt, is8Bit);
        const orbX = Math.round(hAnc.muzzleX + (farAnc.sx - hAnc.muzzleX) * travelT);
        const orbY = Math.round(hAnc.muzzleY + (farAnc.chestY - hAnc.muzzleY) * travelT);
        drawSkillSprite('vfx_frozen_orb', orbX, orbY, {
          is8Bit, size: is8Bit ? 50 : 68, rot: this.frameSeq * 0.34, alpha: 0.96, additive: true
        }, 0.42);
        if (travelT >= 0.30) {
          enemies.slice(0, 4).forEach((en, idx) => {
            const ea = this.getUnitAnchors(en, projPt, is8Bit);
            drawSkillSprite('vfx_frozen_orb', ea.sx, ea.chestY, {
              is8Bit, size: is8Bit ? 26 : 36, rot: -this.frameSeq * 0.25 + idx, alpha: 0.86, additive: true
            }, 0.34);
          });
        }
      } else if (doc === 'B' && sk === 'light_bolt') {
        enemies.slice(0, 4).forEach((en, idx) => {
          const ea = this.getUnitAnchors(en, projPt, is8Bit);
          const subT = Math.min(1, Math.max(0, travelT * 1.18 - idx * 0.08));
          const metX = Math.round(ea.sx - (1 - subT) * 58);
          const metY = Math.round((ea.footY - 10) - (1 - subT) * 88);
          drawSkillSprite('vfx_meteor_fireball', metX, metY, {
            is8Bit, size: idx === 0 ? (is8Bit ? 52 : 72) : (is8Bit ? 42 : 58), alpha: 0.96, additive: true
          }, 0.46);
        });
      } else {
        let cur = { sx: hAnc.muzzleX, sy: hAnc.muzzleY };
        const targets = sk === 'chain_light' ? enemies.slice(0, 4) : [enemies[0]];
        targets.forEach(en => {
          const ea = this.getUnitAnchors(en, projPt, is8Bit);
          const dist = Math.max(32, Math.hypot(ea.sx - cur.sx, ea.chestY - cur.sy));
          const ang = Math.atan2(ea.chestY - cur.sy, ea.sx - cur.sx);
          drawSkillSprite('vfx_lightning_arc', Math.round((cur.sx + ea.sx) * 0.5), Math.round((cur.sy + ea.chestY) * 0.5), {
            is8Bit, size: Math.min(96, Math.round(dist * 0.84)), rot: ang, alpha: 0.82, additive: true
          }, 0.12);
          cur = { sx: ea.sx, sy: ea.chestY };
        });
      }
    } else if (mKey === 'necrotic_artifice') {
      if (doc === 'B' && sk === 'light_bolt') {
        enemies.slice(0, 4).forEach((en, idx) => {
          const ea = this.getUnitAnchors(en, projPt, is8Bit);
          drawSkillSprite('vfx_poison_corpse_blast', ea.sx, ea.footY - 8, {
            is8Bit, size: Math.round((is8Bit ? 44 : 60) * (0.82 + travelT * 0.30)), rot: idx * 0.8, alpha: 0.94, additive: true
          }, 0.44);
          drawSkillSprite('vfx_bone_spear', ea.sx, Math.round(ea.footY - 12 - travelT * 18), {
            is8Bit, size: is8Bit ? 42 : 56, rot: -Math.PI * 0.5, alpha: 0.95, additive: true
          }, 0.44);
        });
      } else if (doc === 'B' || sk === 'static_field') {
        enemies.slice(0, 4).forEach((en, idx) => {
          const ea = this.getUnitAnchors(en, projPt, is8Bit);
          drawSkillSprite('vfx_poison_corpse_blast', ea.sx, ea.chestY, {
            is8Bit, size: Math.round((is8Bit ? 48 : 66) * (0.82 + travelT * 0.34)), rot: idx * 0.7 + this.frameSeq * 0.12, alpha: 0.95, additive: true
          }, 0.44);
        });
      } else if (sk === 'chain_light') {
        const farAnc = this.getUnitAnchors(enemies[enemies.length - 1], projPt, is8Bit);
        const bx = Math.round(hAnc.muzzleX + (farAnc.sx - hAnc.muzzleX) * travelT);
        const by = Math.round(hAnc.muzzleY + (farAnc.chestY - hAnc.muzzleY) * travelT);
        const ang = Math.atan2(farAnc.chestY - hAnc.muzzleY, farAnc.sx - hAnc.muzzleX);
        drawSkillSprite('vfx_bone_spear', bx, by, {
          is8Bit, size: is8Bit ? 58 : 78, rot: ang, alpha: 0.98, additive: true
        }, 0.48);
      } else {
        const arcLift = Math.sin(travelT * Math.PI) * 26;
        const bx = Math.round(hAnc.muzzleX + (t0Anc.sx - hAnc.muzzleX) * travelT);
        const by = Math.round(hAnc.muzzleY + (t0Anc.chestY - hAnc.muzzleY) * travelT - arcLift);
        const ang = Math.atan2(t0Anc.chestY - by, Math.max(8, t0Anc.sx - bx));
        drawSkillSprite('vfx_bone_spear', bx, by, {
          is8Bit, size: is8Bit ? 52 : 70, rot: ang, filter: is8Bit ? '' : 'hue-rotate(55deg) brightness(1.22)', alpha: 0.98, additive: true
        }, 0.46);
      }
    } else if (mKey === 'horadric_arcanist') {
      if (doc === 'B' && sk === 'light_bolt') {
        // 路线B【星辰坍缩裂变阵】：暗黑引力核 + 炽热日冕火球双重坍缩
        enemies.slice(0, 4).forEach((en, idx) => {
          const ea = this.getUnitAnchors(en, projPt, is8Bit);
          drawSkillSprite('vfx_arcane_singularity', ea.sx, ea.chestY, {
            is8Bit, size: Math.round((is8Bit ? 46 : 62) * (0.80 + travelT * 0.34)),
            rot: -this.frameSeq * 0.28 + idx * 0.6,
            filter: is8Bit ? '' : 'hue-rotate(46deg) saturate(1.35)', alpha: 0.95, additive: true
          }, 0.44);
          if (idx < 2) {
            drawSkillSprite('vfx_meteor_fireball', ea.sx, ea.chestY - 4, {
              is8Bit, size: is8Bit ? 34 : 46, alpha: 0.78, additive: true
            }, 0.28);
          }
        });
      } else if (doc === 'B' && sk === 'static_field') {
        // 路线B【超新星奇点熔毁】：巨型黑洞坍缩日冕核爆！
        drawSkillSprite('vfx_arcane_singularity', t0Anc.sx + 10, t0Anc.chestY, {
          is8Bit, size: is8Bit ? 72 : 98, rot: -this.frameSeq * 0.34,
          filter: is8Bit ? '' : 'hue-rotate(48deg) saturate(1.45)', alpha: 0.96, additive: true
        }, 0.48);
        drawSkillSprite('vfx_meteor_fireball', t0Anc.sx + 10, t0Anc.chestY - 4, {
          is8Bit, size: is8Bit ? 64 : 88, alpha: 0.92, additive: true
        }, 0.42);
      } else if (doc === 'B' && sk === 'chain_light') {
        // 路线B【视界引力黑洞】：向内旋转的暗金日冕奇点
        drawSkillSprite('vfx_arcane_singularity', t0Anc.sx + 10, t0Anc.chestY, {
          is8Bit, size: is8Bit ? 66 : 90, rot: -this.frameSeq * 0.28,
          filter: is8Bit ? '' : 'hue-rotate(42deg) saturate(1.3)', alpha: 0.96, additive: true
        }, 0.44);
      } else if (sk === 'static_field') {
        // 路线A【星轨稳态折射炮】：贯穿敌阵的星霜青紫棱镜折射核
        drawSkillSprite('vfx_frozen_orb', t0Anc.sx + 8, t0Anc.chestY, {
          is8Bit, size: is8Bit ? 54 : 74, rot: this.frameSeq * 0.28, alpha: 0.90, additive: true
        }, 0.32);
      } else if (sk === 'chain_light') {
        // 路线A【秘法星轨奔流】：青蓝星霜 + 秘法紫双螺旋高速齐射！
        const targets = enemies.slice(0, 3);
        targets.forEach((en, idx) => {
          const ea = this.getUnitAnchors(en, projPt, is8Bit);
          const tSub = Math.min(1, Math.max(0, travelT * 1.15 - idx * 0.10));
          const wobY = Math.round(Math.sin(tSub * Math.PI * 2.4 + idx) * 12);
          const ax = Math.round(hAnc.muzzleX + (ea.sx - hAnc.muzzleX) * tSub);
          const ay = Math.round(hAnc.muzzleY + (ea.chestY - hAnc.muzzleY) * tSub + wobY);
          drawSkillSprite(idx % 2 === 0 ? 'vfx_frozen_orb' : 'vfx_arcane_singularity', ax, ay, {
            is8Bit, size: is8Bit ? 40 : 54, rot: this.frameSeq * 0.30 + idx,
            filter: (!is8Bit && idx % 2 === 1) ? 'hue-rotate(-55deg) brightness(1.18)' : '',
            alpha: 0.92, additive: true
          }, 0.34);
        });
      } else {
        // 路线A【赫拉迪姆破界射线】：聚焦首领胸口的星霜折射聚焦环
        drawSkillSprite('vfx_frozen_orb', t0Anc.sx, t0Anc.chestY, {
          is8Bit, size: is8Bit ? 42 : 56, rot: this.frameSeq * 0.34, alpha: 0.92, additive: true
        }, 0.32);
      }
    } else if (mKey === 'holy_crusader') {
      if (sk === 'static_field') {
        drawSkillSprite('vfx_fist_of_heavens', t0Anc.sx, t0Anc.chestY, {
          is8Bit, size: is8Bit ? 48 : 64, alpha: 0.78, additive: true
        }, 0.14);
      } else if (sk === 'light_bolt') {
        // 天堂之拳：抑制高亮度贴图过曝（alpha 0.78 + 低 HDR 回声），保留神圣天罚质感
        const skyY = Math.round(t0Anc.headTopY - (1 - travelT) * 28 + travelT * (t0Anc.chestY - t0Anc.headTopY));
        drawSkillSprite('vfx_fist_of_heavens', t0Anc.sx, skyY, {
          is8Bit, size: is8Bit ? 52 : 70, alpha: 0.78, additive: true
        }, 0.08);
      } else {
        // 祝福之锤螺旋飞旋：双锤对称环绕飞掠敌群！
        for (const phaseOff of [0, Math.PI]) {
          const ang = travelT * Math.PI * 2.2 + this.frameSeq * 0.13 + phaseOff;
          const rx = 24 + travelT * Math.max(44, Math.abs(t0Anc.sx - hAnc.sx));
          const ry = 10 + travelT * 23;
          const hx = Math.round(hAnc.sx + Math.cos(ang) * rx);
          const hy = Math.round(hAnc.chestY + Math.sin(ang) * ry);
          drawSkillSprite('vfx_blessed_hammer', hx, hy, {
            is8Bit, size: is8Bit ? 42 : 56, rot: this.frameSeq * 0.36 + phaseOff, alpha: 0.95, additive: true
          }, 0.38);
        }
      }
    } else if (mKey === 'valkyrie_ranger') {
      if (sk === 'static_field') {
        if (doc === 'B') {
          enemies.slice(0, 4).forEach((en, idx) => {
            const ea = this.getUnitAnchors(en, projPt, is8Bit);
            const subT = Math.min(1, Math.max(0, travelT * 1.18 - idx * 0.08));
            const jx = Math.round(ea.sx - (1 - subT) * 26);
            const jy = Math.round(ea.chestY - (1 - subT) * 72);
            drawSkillSprite('vfx_lightning_javelin', jx, jy, {
              is8Bit, size: is8Bit ? 48 : 64, rot: 1.22, alpha: 0.95, additive: true
            }, 0.32);
            if (subT >= 0.5) {
              drawSkillSprite('vfx_lightning_arc', ea.sx, ea.chestY, {
                is8Bit, size: is8Bit ? 34 : 44, rot: 1.57, alpha: 0.72, additive: true
              }, 0.10);
            }
          });
        } else {
          enemies.slice(0, 4).forEach((en, idx) => {
            const ea = this.getUnitAnchors(en, projPt, is8Bit);
            const subT = Math.min(1, Math.max(0, travelT * 1.15 - idx * 0.08));
            drawSkillSprite('vfx_golden_arrow_volley', Math.round(ea.sx - (1 - subT) * 36), Math.round(ea.chestY - (1 - subT) * 64), {
              is8Bit, size: is8Bit ? 42 : 56, rot: 1.05, alpha: 0.96, additive: true
            }, 0.46);
          });
        }
      } else if (doc === 'B' && sk === 'chain_light') {
        const jx = Math.round(hAnc.muzzleX + (t0Anc.sx - hAnc.muzzleX) * Math.min(1, travelT * 1.32));
        const jy = Math.round(hAnc.muzzleY + (t0Anc.chestY - hAnc.muzzleY) * Math.min(1, travelT * 1.32));
        const ang0 = Math.atan2(t0Anc.chestY - hAnc.muzzleY, t0Anc.sx - hAnc.muzzleX);
        drawSkillSprite('vfx_lightning_javelin', jx, jy, {
          is8Bit, size: is8Bit ? 56 : 76, rot: ang0, alpha: 0.96, additive: true
        }, 0.32);
        if (travelT >= 0.38) {
          enemies.slice(1, 5).forEach(en => {
            const ea = this.getUnitAnchors(en, projPt, is8Bit);
            const fAng = Math.atan2(ea.chestY - t0Anc.chestY, Math.max(14, ea.sx - t0Anc.sx));
            drawSkillSprite('vfx_lightning_arc', Math.round((t0Anc.sx + ea.sx) * 0.5), Math.round((t0Anc.chestY + ea.chestY) * 0.5), {
              is8Bit, size: is8Bit ? 38 : 50, rot: fAng, alpha: 0.76, additive: true
            }, 0.10);
          });
        }
      } else if (sk === 'chain_light') {
        // 路线A【多重箭扇面齐射】：5 支黄金穿刺箭扇面齐发覆盖上中下三战道！
        const farAnc = this.getUnitAnchors(enemies[enemies.length - 1], projPt, is8Bit);
        for (let f = -2; f <= 2; f++) {
          const dstX = farAnc.sx + 24;
          const dstY = farAnc.chestY + f * (is8Bit ? 13 : 17);
          const vx = Math.round(hAnc.muzzleX + (dstX - hAnc.muzzleX) * travelT);
          const vy = Math.round(hAnc.muzzleY + (dstY - hAnc.muzzleY) * travelT);
          const ang = Math.atan2(dstY - hAnc.muzzleY, dstX - hAnc.muzzleX);
          drawSkillSprite('vfx_golden_arrow_volley', vx, vy, {
            is8Bit, size: is8Bit ? 38 : 52, rot: ang, alpha: 0.96, additive: true
          }, 0.48);
        }
      } else {
        const vx = Math.round(hAnc.muzzleX + (t0Anc.sx - hAnc.muzzleX) * travelT);
        const vy = Math.round(hAnc.muzzleY + (t0Anc.chestY - hAnc.muzzleY) * travelT);
        const ang = Math.atan2(t0Anc.chestY - hAnc.muzzleY, t0Anc.sx - hAnc.muzzleX);
        drawSkillSprite('vfx_golden_arrow_volley', vx, vy, {
          is8Bit, size: is8Bit ? 44 : 58, rot: ang, alpha: 0.98, additive: true
        }, 0.48);
      }
    } else if (mKey === 'primal_druid') {
      if (sk === 'light_bolt') {
        // v62 路线A战术范围【毁天灭地·火山裂】：高空陨石群斜砸而下 + 全场敌群脚下巨型火山熔岩喷发！
        for (let m = 0; m < 4; m++) {
          const ea = this.getUnitAnchors(enemies[m % enemies.length], projPt, is8Bit);
          const laneOffX = m >= enemies.length ? (m - 1.5) * 24 : 0;
          const laneOffY = m >= enemies.length ? (m - 1.5) * 10 : 0;
          const subT = Math.min(1, Math.max(0, travelT * 1.18 - m * 0.07));
          const skyX = Math.round(ea.sx + laneOffX - (1 - subT) * 62);
          const skyY = Math.round((ea.footY + laneOffY - 12) - (1 - subT) * (is8Bit ? 78 : 112));
          drawSkillSprite('vfx_meteor_fireball', skyX, skyY, {
            is8Bit, size: m === 0 ? (is8Bit ? 54 : 76) : (is8Bit ? 44 : 62), alpha: 0.98, additive: true
          }, 0.50);
          if (subT >= 0.35) {
            // 地面火山口向上喷发高耸熔岩火柱
            drawSkillSprite('vfx_meteor_fireball', Math.round(ea.sx + laneOffX), Math.round(ea.footY + laneOffY - 14 - subT * (is8Bit ? 22 : 34)), {
              is8Bit, size: m === 0 ? (is8Bit ? 52 : 72) : (is8Bit ? 42 : 58), rot: -Math.PI * 0.5, alpha: 0.96, additive: true
            }, 0.48);
          }
        }
      } else if (sk === 'static_field') {
        enemies.slice(0, 3).forEach((en, idx) => {
          const ea = this.getUnitAnchors(en, projPt, is8Bit);
          drawSkillSprite('vfx_crimson_cleave', ea.sx, ea.chestY, {
            is8Bit, size: is8Bit ? 52 : 72, rot: idx * 0.35 - 0.2,
            filter: is8Bit ? '' : 'hue-rotate(85deg) saturate(1.4) brightness(1.2)', alpha: 0.95, additive: true
          }, 0.46);
        });
      } else {
        // v62 极地龙卷风群：固定席卷 3 道高耸双层立体龙卷风柱（单BOSS战同样呈三风柱扇面推进，极高辨识度！）
        const fanY = [0, -18, 18];
        for (let ti = 0; ti < 3; ti++) {
          const ea = this.getUnitAnchors(enemies[ti % enemies.length], projPt, is8Bit);
          const extraY = ti < enemies.length ? 0 : fanY[ti];
          const extraX = ti * 14;
          const progT = Math.min(1, Math.max(0, travelT * 1.14 - ti * 0.07));
          const tx = Math.round(hAnc.muzzleX + (ea.sx + extraX - hAnc.muzzleX) * progT);
          const ty = Math.round((hAnc.footY - 28) + ((ea.footY + extraY - 28) - (hAnc.footY - 28)) * progT);
          const wob = Math.round(Math.sin(this.frameSeq * 0.28 + ti * 1.9) * 7);
          // 底层接地主旋风柱
          drawSkillSprite('vfx_primal_tornado', tx + wob, ty, {
            is8Bit, size: is8Bit ? 58 : 84, alpha: 0.98, additive: true
          }, 0.50);
          // 顶层反相扩张风冠（塑造高耸漏斗气旋层次感）
          drawSkillSprite('vfx_primal_tornado', tx - Math.round(wob * 0.7), ty - (is8Bit ? 18 : 26), {
            is8Bit, size: is8Bit ? 44 : 64, flipX: (this.frameSeq + ti) % 2 === 0, alpha: 0.90, additive: true
          }, 0.44);
        }
      }
    }
    ctx.restore();
  },

  // 绘制暗金 / 塔·拉夏绿装 / 高号符文通天爆装光柱层
  drawLootBeamsLayer(ctx, w, h, projPt, is8Bit = false, advanceTtl = true) {
    if (!this.lootBeams || this.lootBeams.length === 0) return;
    ctx.save();
    this.lootBeams = this.lootBeams.filter((b, idx) => {
      if (advanceTtl) b.ttl -= 1;
      if (b.ttl <= 0) return false;
      const fade = b.ttl < 55 ? (b.ttl / 55) : Math.min(1, (b.maxTtl - b.ttl + 6) / 14);
      const p = projPt(b.x, b.lane);
      const colW = Math.round((is8Bit ? (b.isT0 ? 20 : 12) : (b.isT0 ? 32 : 18)) * p.sc);

      ctx.globalAlpha = fade;
      // v76 移除光柱底部彩色椭圆圈与半空 3x3 黄色小方块，仅保留纯粹垂直渐变光柱与黑曜铭牌
      const grad = ctx.createLinearGradient(0, p.sy, 0, 4);
      grad.addColorStop(0, b.glow);
      grad.addColorStop(0.6, b.isT0 ? b.glow : 'rgba(212,175,55,0.12)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(p.sx - Math.floor(colW / 2), 4, colW, p.sy - 2);

      ctx.fillStyle = b.core;
      ctx.globalAlpha = fade * (b.isT0 ? 0.92 : 0.82);
      const coreW = b.isT0 ? 3 : 2;
      ctx.fillRect(p.sx - Math.floor(coreW / 2), 6, coreW, p.sy - 4);

      // 3. 悬浮切角黑曜石碑刻铭牌（古典衬线 + 风化低饱和金属色，错落排布避免重叠）
      if (!is8Bit) {
        ctx.globalAlpha = fade * 0.90;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = '600 11px "Cinzel", "EB Garamond", "Cormorant Garamond", "Noto Serif CJK SC", "Noto Serif SC", "Source Han Serif SC", "Songti SC", serif';
        const cleanIcon = this.formatCultBattleText(b.icon || '❖');
        const tagText = `${cleanIcon} ${b.label}`;
        const tw = Math.ceil(ctx.measureText(tagText).width) + 12;
        const tagY = Math.max(18, p.sy - 64 - (idx % 3) * 20);
        const tagX = Math.max(8, Math.min(w - tw - 8, Math.round(p.sx - tw / 2)));
        const pal = this.temperCultTextColor(b.main || b.core, true);
        ctx.fillStyle = 'rgba(11, 9, 8, 0.90)';
        ctx.fillRect(tagX, tagY - 13, tw, 18);
        ctx.strokeStyle = pal.mid;
        ctx.lineWidth = 1.0;
        ctx.strokeRect(tagX, tagY - 13, tw, 18);
        ctx.fillStyle = pal.top;
        ctx.fillText(tagText, tagX + 6, tagY);
      }
      return true;
    });
    ctx.restore();
  },

  // ==================== v40：真 HD-2D WebGL GLSL 光学箱庭着色器 + 动态点光源受光/长影 + HDR 粒子法术管线 ====================
  hd2dSpriteStyle: 'etched_grimdark', // 'etched_grimdark' (哥特冷铁受光写实) | 'octopath_pixel' (八方高精像素真HD-2D)
  frameLights: [],
  vfxParticles: [],
  shockwaves: [],
  camZoomPunch: 0,
  camFocusX: 0.5,
  _lastHeroSkillHash: '',
  _hdSceneCvs: null,
  _hdEmissiveCvs: null,
  _unitLitCvs: null,
  _unitShadowCvs: null,
  _glState: null,

  toggleHd2dSpriteStyle() {
    this.hd2dSpriteStyle = this.hd2dSpriteStyle === 'etched_grimdark' ? 'octopath_pixel' : 'etched_grimdark';
    const btn = document.getElementById('btnToggleHd2dSpriteStyle');
    if (btn) {
      btn.textContent = this.hd2dSpriteStyle === 'octopath_pixel' ? '⚔ 立绘: 八方高精像素' : '⚔ 立绘: 哥特冷铁写实';
    }
    if (typeof showToast === 'function') {
      showToast(this.hd2dSpriteStyle === 'octopath_pixel'
        ? '已切换至【八方旅人真 HD-2D 像素立绘】：锐利高精像素角色立于 WebGL 光学移轴景深 + HDR 辉光 + 真实斜切长影箱庭！'
        : '已切换至【哥特冷铁雕塑写实立绘】：动态点光源金属边缘受光 + 脚底环境光遮蔽 + 真实斜切长影与湿石倒影！', 'info');
    }
  },

  ensureOffscreenBuffers(w, h) {
    if (typeof document === 'undefined') return null;
    // WebGL 38-tap 光学景深与辉光离屏缓冲上限锁定 1.5x 超采样（在 2x~2.5x 4K/Retina 屏上立省 64% 纹理上传带宽与着色器负载，而头顶铭牌与伤害跳字仍保持原生 2.5x 满物理像素锐度！）
    const glDpr = Math.min(1.5, this.dpr || 1);
    const pw = Math.max(1, Math.round(w * glDpr));
    const ph = Math.max(1, Math.round(h * glDpr));
    if (!this._hdSceneCvs) {
      this._hdSceneCvs = document.createElement('canvas');
      this._hdEmissiveCvs = document.createElement('canvas');
      this._unitLitCvs = document.createElement('canvas');
      this._unitLitCvs.width = 256;
      this._unitLitCvs.height = 256;
      this._unitShadowCvs = document.createElement('canvas');
      this._unitShadowCvs.width = 256;
      this._unitShadowCvs.height = 256;
    }
    if (this._hdSceneCvs.width !== pw || this._hdSceneCvs.height !== ph) {
      this._hdSceneCvs.width = pw;
      this._hdSceneCvs.height = ph;
      this._hdEmissiveCvs.width = pw;
      this._hdEmissiveCvs.height = ph;
    }
    const sCtx = this._hdSceneCvs.getContext('2d');
    const eCtx = this._hdEmissiveCvs.getContext('2d');
    if (sCtx && sCtx.setTransform) sCtx.setTransform(glDpr, 0, 0, glDpr, 0, 0);
    if (eCtx && eCtx.setTransform) eCtx.setTransform(glDpr, 0, 0, glDpr, 0, 0);
    return {
      sCvs: this._hdSceneCvs,
      sCtx,
      eCvs: this._hdEmissiveCvs,
      eCtx
    };
  },

  initWebGLCompositor(w, h) {
    if (typeof document === 'undefined') return null;
    if (this._glState && this._glState.failed) return null;
    if (!this._glState) {
      try {
        const cvs = document.createElement('canvas');
        cvs.width = w;
        cvs.height = h;
        const gl = (typeof cvs.getContext === 'function'
          ? (cvs.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false }) || cvs.getContext('experimental-webgl'))
          : null) as WebGLRenderingContext | null;
        if (!gl || typeof gl.createShader !== 'function') {
          this._glState = { failed: true };
          return null;
        }
        const vsSrc = HD2D_QUAD_VERT_GLSL;
        const fsSrc = HD2D_COMPOSITE_FRAG_GLSL;
        const compile = (type, src) => {
          const sh = gl.createShader(type);
          gl.shaderSource(sh, src);
          gl.compileShader(sh);
          if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
            throw new Error(gl.getShaderInfoLog(sh) || 'GLSL compile error');
          }
          return sh;
        };
        const prog = gl.createProgram();
        gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
        gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          throw new Error(gl.getProgramInfoLog(prog) || 'GLSL link error');
        }
        const quadBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

        const makeTex = () => {
          const t = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, t);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          return t;
        };

        this._glState = {
          failed: false,
          cvs,
          gl,
          prog,
          quadBuf,
          texScene: makeTex(),
          texEmissive: makeTex(),
          aPos: gl.getAttribLocation(prog, 'aPos'),
          uScene: gl.getUniformLocation(prog, 'uScene'),
          uEmissive: gl.getUniformLocation(prog, 'uEmissive'),
          uTexel: gl.getUniformLocation(prog, 'uTexel'),
          uTime: gl.getUniformLocation(prog, 'uTime'),
          uGrimMode: gl.getUniformLocation(prog, 'uGrimMode'),
          uLightOrigin: gl.getUniformLocation(prog, 'uLightOrigin'),
          uShock: gl.getUniformLocation(prog, 'uShock')
        };
      } catch (_) {
        this._glState = { failed: true };
        return null;
      }
    }
    if (this._glState.cvs.width !== w || this._glState.cvs.height !== h) {
      this._glState.cvs.width = w;
      this._glState.cvs.height = h;
    }
    return this._glState;
  },

  triggerShockwave(sx, sy, w, h, strength = 0.85) {
    if (!w || !h) return;
    this.shockwaves.push({
      ux: Math.max(0.05, Math.min(0.95, sx / w)),
      uy: Math.max(0.10, Math.min(0.90, sy / h)),
      r: 0.015,
      maxR: 0.52,
      strength
    });
    if (this.shockwaves.length > 3) this.shockwaves.shift();
  },

  spawnHd2dParticle(opts) {
    if (this.vfxParticles.length > 380) this.vfxParticles.shift();
    this.vfxParticles.push({
      x: opts.x || 0,
      y: opts.y || 0,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      grav: opts.grav ?? 0.14,
      floorY: opts.floorY ?? 9999,
      bounce: opts.bounce ?? 0.42,
      size: opts.size || 2.5,
      color: opts.color || '#ffd580',
      core: opts.core || '#ffffff',
      life: 0,
      maxLife: opts.maxLife || 24,
      streak: Boolean(opts.streak)
    });
  },

  addDynamicLight(x, y, radius, r, g, b, intensity = 1.0) {
    if (this.frameLights.length < 20) {
      this.frameLights.push({ x, y, radius, r, g, b, intensity });
    }
  },

  seedActEnvironmentLights(w, h, eCtx, shake = 0) {
    this.frameLights = [];
    const actNum = this.getStageDecorAct();
    const flick = 0.88 + Math.sin(this.frameSeq * 0.19) * 0.12;
    const addEnv = (fx, fy, rad, r, g, b, inten, drawHdr = true) => {
      const lx = fx * w + shake;
      const ly = fy * h;
      this.addDynamicLight(lx, ly, rad, r, g, b, inten * flick);
      if (drawHdr && eCtx) {
        const grd = eCtx.createRadialGradient(lx, ly, 1, lx, ly, rad * 0.62);
        grd.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${Math.min(0.65, 0.34 * inten * flick)})`);
        grd.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${Math.min(0.28, 0.13 * inten * flick)})`);
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        eCtx.fillStyle = grd;
        eCtx.fillRect(lx - rad, ly - rad, rad * 2, rad * 2);
      }
    };
    if (actNum === 1) {
      addEnv(0.065, 0.79, 130, 255, 138, 56, 1.05);
      addEnv(0.935, 0.79, 130, 255, 138, 56, 1.05);
      addEnv(0.50, 0.20, 175, 132, 165, 210, 0.55, false);
    } else if (actNum === 2) {
      addEnv(0.50, 0.18, 170, 218, 186, 124, 0.85);
      addEnv(0.11, 0.58, 115, 232, 152, 72, 0.75);
      addEnv(0.89, 0.58, 115, 232, 152, 72, 0.75);
    } else if (actNum === 3) {
      addEnv(0.075, 0.63, 125, 245, 98, 48, 1.0);
      addEnv(0.925, 0.63, 125, 245, 98, 48, 1.0);
      addEnv(0.48, 0.25, 165, 124, 172, 138, 0.50, false);
    } else if (actNum === 4) {
      addEnv(0.32, 0.44, 120, 255, 94, 36, 0.95);
      addEnv(0.68, 0.44, 120, 255, 94, 36, 0.95);
      addEnv(0.50, 0.74, 160, 235, 68, 28, 0.85);
    } else {
      addEnv(0.08, 0.62, 140, 236, 42, 74, 1.10);
      addEnv(0.92, 0.62, 140, 236, 42, 74, 1.10);
      addEnv(0.67, 0.17, 175, 168, 202, 240, 0.75);
    }
  },

  // 潮湿石板地面高光反射池：让每道闪电、火球、圣锤与火盆真实照亮脚下裂隙石板
  drawWetStoneLightReflections(sCtx, eCtx, w, h) {
    const floorTop = h * 0.48;
    sCtx.save();
    sCtx.globalCompositeOperation = 'screen';
    for (const L of this.frameLights) {
      const distToFloor = Math.max(0, floorTop - L.y);
      if (distToFloor > L.radius * 0.95) continue;
      const ry = Math.max(floorTop + 6, Math.min(h - 6, L.y + 18));
      const rx = L.x;
      const spreadX = L.radius * 0.78;
      const spreadY = Math.max(14, L.radius * 0.24);
      const alpha = Math.min(0.20, 0.095 * L.intensity);
      sCtx.save();
      sCtx.translate(rx, ry);
      sCtx.scale(1.0, spreadY / Math.max(1, spreadX));
      const g = sCtx.createRadialGradient(0, 0, 1, 0, 0, spreadX);
      g.addColorStop(0, `rgba(${L.r}, ${L.g}, ${L.b}, ${alpha})`);
      g.addColorStop(0.5, `rgba(${L.r}, ${L.g}, ${L.b}, ${alpha * 0.38})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      sCtx.fillStyle = g;
      sCtx.beginPath();
      sCtx.arc(0, 0, spreadX, 0, Math.PI * 2);
      sCtx.fill();
      sCtx.restore();
    }
    sCtx.restore();
  },

  // 程序化分叉电浆闪电链（v62：增加 intensity 可控增益，收敛 eCtx 外层泛光半径，彻底消除多电弧叠加时的刺眼白条）
  drawHdrPlasmaBolt(sCtx, eCtx, x0, y0, x1, y1, rgbGlow = '86,178,255', coreHex = '#ffffff', branches = 2, intensity = 0.85) {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const segs = Math.max(5, Math.min(16, Math.round(dist / 16)));
    const pts = [{ x: x0, y: y0 }];
    const nx = -(y1 - y0) / Math.max(1, dist);
    const ny = (x1 - x0) / Math.max(1, dist);
    const seed = this.frameSeq * 1.37 + x0 * 0.13;
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      const env = Math.sin(t * Math.PI);
      const jitter = (Math.sin(seed * 3.1 + i * 5.7) + Math.cos(seed * 1.9 - i * 3.3)) * 8.0 * env;
      pts.push({
        x: x0 + (x1 - x0) * t + nx * jitter,
        y: y0 + (y1 - y0) * t + ny * jitter
      });
    }
    pts.push({ x: x1, y: y1 });

    const gain = Math.max(0.25, Math.min(1.25, intensity));
    const strokePath = (c, width, style, alpha = 1) => {
      if (!c) return;
      c.save();
      c.globalAlpha = Math.max(0, Math.min(1, alpha));
      c.strokeStyle = style;
      c.lineWidth = width;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
      c.stroke();
      c.restore();
    };

    // 写入受控 HDR 辉光层（锐利电离轮廓，避免整屏泛白）
    strokePath(eCtx, 6.8 * gain, `rgba(${rgbGlow}, ${(0.24 * gain).toFixed(3)})`, 1);
    strokePath(eCtx, 2.9 * gain, `rgba(${rgbGlow}, ${(0.58 * gain).toFixed(3)})`, 1);
    strokePath(eCtx, 1.35, coreHex, 0.78 * gain);
    // 写入主场景层
    strokePath(sCtx, 4.0 * gain, `rgba(${rgbGlow}, ${(0.46 * gain).toFixed(3)})`, 1);
    strokePath(sCtx, 1.65, coreHex, 0.88 * gain);

    // 递归次级电弧分叉
    if (branches > 0 && pts.length >= 5) {
      for (let b = 0; b < branches; b++) {
        const idx = Math.min(pts.length - 2, 2 + ((b * 3 + (this.frameSeq % 3)) % (pts.length - 3)));
        const origin = pts[idx];
        const bAng = Math.atan2(y1 - y0, x1 - x0) + (b % 2 === 0 ? 0.62 : -0.58);
        const bLen = dist * 0.26;
        this.drawHdrPlasmaBolt(sCtx, eCtx, origin.x, origin.y, origin.x + Math.cos(bAng) * bLen, origin.y + Math.sin(bAng) * bLen, rgbGlow, coreHex, 0, gain * 0.72);
      }
    }
  },

  // v76 彻底禁用地面/空中法阵矩形辉光块与几何圆圈，保持画面纯净
  drawHdrBoostRunicCircle() {},

  // 近战重击渐变收尖金属/烈焰新月刀弧丝带 (HDR Tapered Crescent Blade Ribbon)
  drawHdrCrescentSlash(sCtx, eCtx, cx, cy, rawRadius, rgbGlow = '255,110,64', dir = 1, tilt = -0.25) {
    const radius = Math.max(3, Number(rawRadius) || 3);
    for (const target of [eCtx, sCtx]) {
      if (!target) continue;
      const isHdr = target === eCtx;
      target.save();
      target.translate(cx, cy);
      target.scale(dir, 1);
      target.rotate(tilt);

      target.fillStyle = isHdr ? `rgba(${rgbGlow}, 0.92)` : `rgba(${rgbGlow}, 0.68)`;
      target.beginPath();
      target.arc(0, 0, radius, -1.18, 1.12, false);
      target.arc(-radius * 0.24, 2, radius * 0.88, 1.05, -1.12, true);
      target.closePath();
      target.fill();

      // 白炽刀锋最外沿高光芯
      target.strokeStyle = '#ffffff';
      target.lineWidth = isHdr ? 2.8 : 1.6;
      target.beginPath();
      target.arc(0, 0, radius - 1, -1.02, 0.98, false);
      target.stroke();
      target.restore();
    }
  },

  // 飞行投射物 HDR 彗星体积拖尾与辉光弹芯
  drawHdrCometTrail(sCtx, eCtx, x0, y0, curX, curY, rawRadius, rgbGlow = '255,140,56') {
    const radius = Math.max(1.2, Number(rawRadius) || 1.2);
    const ang = Math.atan2(curY - y0, curX - x0);
    const tailLen = Math.min(86, Math.max(24, Math.hypot(curX - x0, curY - y0) * 0.52));
    const tx = curX - Math.cos(ang) * tailLen;
    const ty = curY - Math.sin(ang) * tailLen;
    for (const target of [eCtx, sCtx]) {
      if (!target) continue;
      const isHdr = target === eCtx;
      const grad = target.createLinearGradient(tx, ty, curX, curY);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.65, `rgba(${rgbGlow}, ${isHdr ? 0.55 : 0.35})`);
      grad.addColorStop(1, isHdr ? '#ffffff' : `rgba(${rgbGlow}, 0.95)`);
      target.save();
      target.strokeStyle = grad;
      target.lineWidth = isHdr ? radius * 1.35 : radius * 0.85;
      target.lineCap = 'round';
      target.beginPath();
      target.moveTo(tx, ty);
      target.lineTo(curX, curY);
      target.stroke();

      const orb = target.createRadialGradient(curX, curY, 1, curX, curY, radius * (isHdr ? 1.9 : 1.2));
      orb.addColorStop(0, '#ffffff');
      orb.addColorStop(0.38, `rgba(${rgbGlow}, 0.92)`);
      orb.addColorStop(1, 'rgba(0,0,0,0)');
      target.fillStyle = orb;
      target.beginPath();
      target.arc(curX, curY, radius * (isHdr ? 1.9 : 1.2), 0, Math.PI * 2);
      target.fill();
      target.restore();
    }
  },

  // 八专精 HDR 体积化多层次技能演出（叠加在法术精灵之上并注册实时点光源、溅射物理粒子与屏幕折射冲击波！）
  // 八专精×A/B双路线×4槽位：零全屏频闪、精准解剖锚点（法杖尖/弓弦/胸口/脚底）的局部 HDR 体积能量与粒子特效
  renderHd2dVolumetricSkillSpectacle(sCtx, eCtx, w, h, sorc, enemies, projPt, kit, allUnits = []) {
    if (!sorc || !enemies.length) return;
    const hAnc = this.getUnitAnchors(sorc, projPt, false);
    const t0Anc = this.getUnitAnchors(enemies[0], projPt, false);
    const sk = sorc.skillKind || 'light_bolt';
    const doc = kit.doctrine || 'A';
    const mKey = sorc.mastery;
    const isMelee = this.isHeroMeleeAction(mKey, kit, sk);
    const travelT = Math.max(0, Math.min(1, (sorc.prog - 0.36) / 0.56));

    const actionHash = `${Game.combat.tick}_${mKey}_${sk}_${sorc.prog > 0.52 ? 'hit' : 'cast'}`;
    const isNewImpact = (sorc.prog >= 0.52 && sorc.prog <= 0.68 && this._lastHeroSkillHash !== actionHash);
    if (isNewImpact) this._lastHeroSkillHash = actionHash;

    const masteryPalette = {
      storm_sorcery:     doc === 'B' ? [96, 195, 255] : [110, 185, 255],
      necrotic_artifice: doc === 'B' ? [116, 232, 108] : [208, 240, 214],
      horadric_arcanist: doc === 'B' ? [249, 115, 22] : [56, 189, 248],
      zealot_penitent:   doc === 'B' ? [238, 68, 68] : [250, 142, 68],
      holy_crusader:     [252, 214, 102],
      shadow_assassin:   doc === 'B' ? [250, 136, 64] : [82, 218, 228],
      valkyrie_ranger:   doc === 'B' ? [118, 198, 255] : [250, 204, 104],
      primal_druid:      doc === 'B' ? [94, 224, 128] : [132, 228, 196]
    };
    const liveDmgProf = typeof getActiveDamageProfile === 'function' ? getActiveDamageProfile() : null;
    const convRgb = liveDmgProf && (liveDmgProf as any).convertedFromPhys
      ? (liveDmgProf.elem === 'cold' ? [56, 189, 248] : (liveDmgProf.elem === 'poison' ? [163, 230, 53] : [251, 113, 36]))
      : null;
    const [cr, cg, cb] = convRgb || masteryPalette[mKey] || [220, 185, 110];
    const rgbStr = `${cr},${cg},${cb}`;

    // 施法/增益起手脚下局部几何星环（克制半径 75px 点光源，绝不照亮全屏）
    if (!isMelee) {
      this.drawHdrBoostRunicCircle(sCtx, eCtx, hAnc.sx, hAnc.footY, Math.round(24 * hAnc.sc), rgbStr, 0.55);
      this.addDynamicLight(hAnc.muzzleX, hAnc.muzzleY, 72, cr, cg, cb, 0.85);
    }

    const spawnImpactSparks = (ix, iy, floorY, count = 10, colHex = null) => {
      if (!isNewImpact) return;
      const cStr = colHex || `rgb(${cr},${cg},${cb})`;
      for (let i = 0; i < count; i++) {
        const ang = -Math.PI * 0.85 + Math.random() * Math.PI * 1.7;
        const spd = 1.6 + Math.random() * 3.8;
        this.spawnHd2dParticle({
          x: ix, y: iy,
          vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 1.2,
          grav: 0.18, floorY, bounce: 0.38,
          size: 1.5 + Math.random() * 1.6,
          color: cStr,
          maxLife: 14 + Math.floor(Math.random() * 9),
          streak: true
        });
      }
    };

    // 1. 槽位0 护体/战吼/诅咒/印记/布塔 (curse_lr) — 按职业精准区分，绝不错挂死灵头骨！
    if (sk === 'curse_lr') {
      if (mKey === 'zealot_penitent' || (mKey === 'primal_druid' && doc === 'B')) {
        // 亚瑞特战斗体制吼 / 野性狂暴狼熊咆哮：从英雄胸膛向外扩散双层声波气浪环
        const rWave = 18 + travelT * 36;
        for (const c of [sCtx, eCtx]) {
          if (!c) continue;
          c.save();
          c.strokeStyle = `rgba(${rgbStr}, ${c === eCtx ? (1 - travelT) * 0.85 : (1 - travelT) * 0.65})`;
          c.lineWidth = c === eCtx ? 3.0 : 1.8;
          c.beginPath(); c.arc(hAnc.sx, hAnc.chestY, rWave, 0, Math.PI * 2); c.stroke();
          c.beginPath(); c.arc(hAnc.sx, hAnc.chestY, rWave * 0.65, 0, Math.PI * 2); c.stroke();
          c.restore();
        }
      } else if (mKey === 'shadow_assassin' && doc === 'B') {
        // 影散·速度爆发：刺客周身环绕暗青迷雾残影与聚气星点
        this.drawHdrBoostRunicCircle(sCtx, eCtx, hAnc.sx, hAnc.footY, 28, '45,212,191', 0.85);
      } else if (mKey === 'shadow_assassin' && doc !== 'B') {
        // 布设雷光亡者哨卫：从刺客手中呈抛物线投向中场哨卫阵位 (x=4.2)
        const dstTurret = projPt(4.2, 1);
        const gx = hAnc.muzzleX + (dstTurret.sx - hAnc.muzzleX) * travelT;
        const gy = hAnc.muzzleY + (dstTurret.sy - 14 - hAnc.muzzleY) * travelT - Math.sin(travelT * Math.PI) * 28;
        this.drawHdrCometTrail(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, gx, gy, 7, '82,218,228');
      } else if (mKey === 'necrotic_artifice' || mKey === 'valkyrie_ranger') {
        // 衰老降抗双咒 / 内视狩猎印记：精准锁定每只怪物头顶上方 (headTopY)
        enemies.slice(0, 4).forEach(en => {
          const ea = this.getUnitAnchors(en, projPt, false);
          this.addDynamicLight(ea.sx, ea.headTopY + 12, 56, cr, cg, cb, 0.75);
        });
      }
      return;
    }

    // 2. 近战贴身流派（苦修双路线、圣堂路线B热诚/盾击、刺客路线B凤凰武学、游侠路线B充能雷矛、荒野路线B狼熊扑杀）
    if (isMelee) {
      const hitX = Math.round(t0Anc.sx - 6);
      const hitY = t0Anc.chestY;
      this.addDynamicLight(hitX, hitY, 88, cr, cg, cb, 1.15);

      if (mKey === 'valkyrie_ranger' && doc === 'B') {
        // 充能一击·四重雷矛：枪尖突刺首领胸口 + 向前扇形迸发 4 颗电浆雷球！
        this.drawHdrCrescentSlash(sCtx, eCtx, hitX, hitY, 26, '255,230,128', 1, 0.05);
        for (let b = 0; b < 4; b++) {
          const bAng = -0.55 + b * 0.36;
          const dist = 14 + travelT * 46;
          const bx = hitX + Math.cos(bAng) * dist;
          const by = hitY + Math.sin(bAng) * dist * 0.65;
          this.drawHdrPlasmaBolt(sCtx, eCtx, hitX, hitY, bx, by, '110,198,255', '#ffffff', 0);
        }
        spawnImpactSparks(hitX, hitY, t0Anc.footY, 12, '#7dd3fc');
        return;
      }

      const heroStVfx = typeof getHeroAggregatedStats === 'function' ? getHeroAggregatedStats() : null;
      const hasPrimal2H = Boolean(heroStVfx && (heroStVfx.proc_primal_strike_pct || 0) > 0 && !(Game.equipped && Game.equipped.shield));
      const hasRataThorns = Boolean(heroStVfx && (heroStVfx.rata_flat_damage || 0) > 0);
      if (hasPrimal2H && (sk === 'chain_light' || sk === 'light_bolt')) {
        // v68 双手原初雷霆重武专属特效：苍穹劈落巨型原初雷暴光柱 + 敌阵多目标翡翠雷弧传导！
        this.drawHdrPlasmaBolt(sCtx, eCtx, hitX, 8, hitX, t0Anc.footY - 2, '56,189,248', '#fef08a', 2, 1.05);
        this.drawHdrBoostRunicCircle(sCtx, eCtx, hitX, t0Anc.footY, 36 + Math.round(travelT * 18), '56,189,248', 1.15);
        enemies.slice(1, 4).forEach(en => {
          const ea = this.getUnitAnchors(en, projPt, false);
          this.drawHdrPlasmaBolt(sCtx, eCtx, hitX, hitY, ea.sx, ea.chestY, '56,189,248', '#ffffff', 0, 0.85);
        });
        if (isNewImpact) this.triggerImpactShake(3, 2.2);
      }

      if (mKey === 'holy_crusader' && doc === 'B' && sk === 'light_bolt') {
        // 神圣盾击·处决（含 RATA 荆棘铁壁战领放射金刺与撒卡兰姆十字圣盾轰击！）
        const ringR = Math.max(4, 14 + travelT * 24);
        for (const c of [sCtx, eCtx]) {
          if (!c) continue;
          c.save();
          c.strokeStyle = c === eCtx ? '#ffffff' : '#fde047';
          c.lineWidth = c === eCtx ? 3.2 : 2.0;
          c.beginPath(); c.arc(hitX, hitY, ringR, 0, Math.PI * 2); c.stroke();
          // 撒卡兰姆十字盾印闪光
          c.beginPath();
          c.moveTo(hitX - ringR * 0.85, hitY); c.lineTo(hitX + ringR * 0.85, hitY);
          c.moveTo(hitX, hitY - ringR * 0.95); c.lineTo(hitX, hitY + ringR * 0.95);
          c.stroke();
          c.restore();
        }
        if (hasRataThorns) {
          for (let spk = 0; spk < 6; spk++) {
            const sa = (spk * Math.PI) / 3 + travelT * 0.4;
            this.drawHdrCometTrail(sCtx, eCtx, hitX, hitY, hitX + Math.cos(sa) * (16 + travelT * 26), hitY + Math.sin(sa) * (12 + travelT * 18), 4.2, '251,191,36');
          }
          if (isNewImpact) this.triggerImpactShake(3, 2.0);
        }
        spawnImpactSparks(hitX, hitY, t0Anc.footY, 12, '#fde047');
        return;
      }

      if (mKey === 'primal_druid' && doc === 'B') {
        const activeSlDru = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot?.() : null;
        const isBearBranch = resolveEffectiveBranchChoiceV4(activeSlDru) === 'R';
        if (isBearBranch) {
          // 🐻 撼地巨熊分支：所有攻击皆为琥珀重掌裂地拍击，[7]裂地熊震额外迸发双层大地冲击环与震屏！
          const bearRad = sk === 'chain_light' ? 46 : 36;
          this.drawHdrCrescentSlash(sCtx, eCtx, hitX, hitY, Math.round(bearRad * t0Anc.sc), '245,180,76', 1, 1.32);
          this.drawHdrBoostRunicCircle(sCtx, eCtx, t0Anc.sx, t0Anc.footY, Math.round((sk === 'chain_light' ? 44 : 30) * t0Anc.sc), '245,180,76', 0.95);
          if (sk === 'chain_light' && isNewImpact) this.triggerImpactShake(3, 2.2);
          spawnImpactSparks(hitX, hitY, t0Anc.footY, 14, '#fbbf24');
        } else {
          // 🐺 猎血狼人分支：疾风翠绿/雷霆多道狼爪连环撕裂，绝不混出熊掌特效！
          const hasWolfLight = Boolean(heroStVfx && ((heroStVfx.mi_meph_wolf_lightning || 0) > 0 || hasPrimal2H));
          const clawRgb = hasWolfLight ? '56,189,248' : '94,234,138';
          const streakMax = sk === 'chain_light' ? 2 : 1;
          for (let cl = -1; cl <= streakMax; cl++) {
            const oy = cl * 7;
            this.drawHdrCometTrail(sCtx, eCtx, hitX - 22, hitY - 16 + oy, hitX + 18, hitY + 14 + oy, 4.8, clawRgb);
          }
          if (hasWolfLight && sk === 'chain_light') {
            enemies.slice(1, 4).forEach(en => {
              const ea = this.getUnitAnchors(en, projPt, false);
              this.drawHdrPlasmaBolt(sCtx, eCtx, hitX, hitY, ea.sx, ea.chestY, '56,189,248', '#e0f2fe', 0, 0.80);
            });
          }
          spawnImpactSparks(hitX, hitY, t0Anc.footY, 12, '#6ee7b7');
        }
        return;
      }
      if (mKey === 'zealot_penitent' && doc === 'C') {
        this.drawHdrCrescentSlash(sCtx, eCtx, hitX, hitY, Math.round(48 * t0Anc.sc), '251,146,60', 1, 1.40);
        if (sk === 'chain_light') {
          this.drawHdrBoostRunicCircle(sCtx, eCtx, t0Anc.sx, t0Anc.footY, Math.round(40 * t0Anc.sc), '248,113,113', 0.92);
          if (isNewImpact) this.triggerImpactShake(3, 2.1);
        }
        spawnImpactSparks(hitX, hitY, t0Anc.footY, 14, '#fdba74');
        return;
      }

      if (mKey === 'zealot_penitent' && sk === 'static_field') {
        // 先祖断头处决：巨型垂直断头血刃从目标头顶劈入脚底！
        this.drawHdrCrescentSlash(sCtx, eCtx, hitX, hitY, Math.round(46 * t0Anc.sc), '248,72,58', 1, 1.38);
        spawnImpactSparks(hitX, hitY, t0Anc.footY, 14, '#fb7185');
        return;
      }

      // 标准近战挥砍（v68 升级：苦修旋风自适应 100% 冰冷/剧毒/烈焰转伤涡流色、刺客三球环身双爪马赛克混沌爆）
      if (mKey === 'zealot_penitent' && doc === 'A' && sk === 'chain_light') {
        const midX = Math.round((hAnc.sx + hitX) * 0.5);
        const wwPrimaryRgb = convRgb ? rgbStr : '251,146,60';
        const wwCoreRgb = convRgb ? `${Math.min(255, cr + 55)},${Math.min(255, cg + 45)},${Math.min(255, cb + 55)}` : '253,224,71';
        this.drawHdrBoostRunicCircle(sCtx, eCtx, midX, t0Anc.footY - 8, Math.round(42 * t0Anc.sc), wwPrimaryRgb, 1.12);
        this.drawHdrBoostRunicCircle(sCtx, eCtx, midX, hitY - 4, Math.round(34 * t0Anc.sc), wwCoreRgb, 0.98);
        const spinA = this.frameSeq * 0.42;
        this.drawHdrCrescentSlash(sCtx, eCtx, midX, hitY, Math.round(40 * t0Anc.sc), wwPrimaryRgb, 1, spinA);
        this.drawHdrCrescentSlash(sCtx, eCtx, midX, hitY - 4, Math.round(34 * t0Anc.sc), wwCoreRgb, -1, -spinA);
      } else if (mKey === 'zealot_penitent' && doc === 'B') {
        this.drawHdrCometTrail(sCtx, eCtx, hitX, t0Anc.footY + 2, hitX, t0Anc.headTopY - 8, 12, '244,63,94');
      } else if (mKey === 'holy_crusader' && doc === 'B' && sk === 'chain_light') {
        for (const angZ of [-0.42, 0.0, 0.42]) {
          this.drawHdrCrescentSlash(sCtx, eCtx, hitX, hitY, Math.round(36 * t0Anc.sc), '253,224,71', 1, angZ);
        }
      }
      const tiltA = (this.frameSeq % 2 === 0) ? -0.32 : 0.28;
      this.drawHdrCrescentSlash(sCtx, eCtx, hitX, hitY, Math.round(38 * t0Anc.sc), rgbStr, 1, tiltA);
      const heroDualNow = Boolean(Game.equipped?.shield && BASES[Game.equipped.shield.baseId]?.slot === 'weapon');
      if (sk === 'chain_light' || sk === 'static_field' || mKey === 'shadow_assassin' || heroDualNow) {
        this.drawHdrCrescentSlash(sCtx, eCtx, hitX + 4, hitY - 2, Math.round(32 * t0Anc.sc), '255,236,195', 1, -tiltA + 0.35);
      }
      if (mKey === 'shadow_assassin') {
        // v68 刺客武学聚气三球环身指示 + 双爪十字马赛克凤凰爆！
        const orbs = Math.min(6, Math.max(0, Number(typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.martialCharges : 0)));
        const orbColors = ['251,146,60', '56,189,248', '250,204,21'];
        for (let oi = 0; oi < orbs; oi++) {
          const oa = this.frameSeq * 0.22 + (oi * Math.PI * 2) / Math.max(1, orbs);
          const ox = hAnc.sx + Math.cos(oa) * 21;
          const oy = hAnc.chestY + Math.sin(oa) * 9;
          this.drawHdrCometTrail(sCtx, eCtx, ox - 3, oy, ox, oy, 3.8, orbColors[oi % 3]);
        }
        if (sk === 'static_field') {
          this.drawHdrBoostRunicCircle(sCtx, eCtx, hitX, t0Anc.footY, 42, '249,115,22', 1.12);
          this.drawHdrCrescentSlash(sCtx, eCtx, hitX, hitY, Math.round(42 * t0Anc.sc), '56,189,248', 1, -0.65);
          this.drawHdrCrescentSlash(sCtx, eCtx, hitX, hitY, Math.round(42 * t0Anc.sc), '249,115,22', 1, 0.65);
          if (isNewImpact) this.triggerImpactShake(3, 2.1);
        }
        if (sk === 'chain_light' || sk === 'static_field') {
          enemies.slice(1, 3).forEach(en => {
            const ea = this.getUnitAnchors(en, projPt, false);
            this.drawHdrPlasmaBolt(sCtx, eCtx, hitX, hitY, ea.sx, ea.chestY, '96,205,255', '#ffffff', 1);
          });
        }
      }
      spawnImpactSparks(hitX, hitY, t0Anc.footY, 12);
      return;
    }

    // 3. 远程流派各修会精细化弹道与落点锚定（从法杖/弓弦 muzzle 射向目标胸膛 chestY 或脚底地面 footY！）
    if (mKey === 'storm_sorcery') {
      if (sk === 'static_field') {
        // 静电立场（A/B路线通用）：以敌群为中心展开电磁脉冲环 + 全员胸口跳电！
        this.drawHdrBoostRunicCircle(sCtx, eCtx, t0Anc.sx + 18, t0Anc.footY, 48, '110,198,255', 0.9);
        enemies.slice(0, 4).forEach(en => {
          const ea = this.getUnitAnchors(en, projPt, false);
          this.drawHdrPlasmaBolt(sCtx, eCtx, ea.sx - 12, ea.chestY - 12, ea.sx + 12, ea.chestY + 10, '110,198,255', '#ffffff', 0);
        });
      } else if (doc === 'B' && sk === 'chain_light') {
        // 路线B高频范围【冰封球·凛冬弹幕】：旋转冰核横贯敌阵并向全体恶魔360°放射凛冬冰针！
        const farAnc = this.getUnitAnchors(enemies[Math.min(enemies.length - 1, 2)], projPt, false);
        const orbX = hAnc.muzzleX + (farAnc.sx - hAnc.muzzleX) * travelT;
        const orbY = hAnc.muzzleY + (farAnc.chestY - hAnc.muzzleY) * travelT;
        this.drawHdrCometTrail(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, orbX, orbY, 10, '96,205,255');
        for (let n = 0; n < 8; n++) {
          const na = this.frameSeq * 0.28 + (n * Math.PI * 2) / 8;
          this.drawHdrCometTrail(sCtx, eCtx, orbX, orbY, orbX + Math.cos(na) * 28, orbY + Math.sin(na) * 19, 3.2, '186,230,253');
        }
        this.addDynamicLight(orbX, orbY, 88, 96, 205, 255, 1.08);
        spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 10, '#7dd3fc');
      } else if (doc === 'B' && sk === 'light_bolt') {
        // 路线B战术范围【九天陨石·焦土火海】：多颗重型陨石斜砸全场恶魔脚底并铺开焦土烈焰环！
        enemies.slice(0, 4).forEach((en, idx) => {
          const ea = this.getUnitAnchors(en, projPt, false);
          const subT = Math.min(1, Math.max(0, travelT * 1.16 - idx * 0.08));
          const metX = ea.sx - (1 - subT) * 62;
          const metY = ea.footY - (1 - subT) * 96;
          this.drawHdrCometTrail(sCtx, eCtx, metX - 28, metY - 44, metX, metY, idx === 0 ? 14 : 10, '255,108,42');
          if (subT >= 0.52) {
            this.drawHdrBoostRunicCircle(sCtx, eCtx, ea.sx, ea.footY, idx === 0 ? 30 : 22, '251,146,60', 0.95);
          }
        });
        this.addDynamicLight(t0Anc.sx, t0Anc.footY, 98, 255, 112, 46, 1.2);
        spawnImpactSparks(t0Anc.sx, t0Anc.footY - 6, t0Anc.footY, 14, '#fb923c');
      } else {
        // 路线A：连锁闪电（多目标折线传导） vs 闪电束（单目标高能直贯双芯电浆炮）
        let cur = { sx: hAnc.muzzleX, sy: hAnc.muzzleY };
        const targets = sk === 'chain_light' ? enemies.slice(0, 4) : [enemies[0]];
        targets.forEach((en, idx) => {
          const ea = this.getUnitAnchors(en, projPt, false);
          this.drawHdrPlasmaBolt(sCtx, eCtx, cur.sx, cur.sy, ea.sx, ea.chestY, '104,192,255', '#ffffff', sk === 'light_bolt' ? 2 : (idx === 0 ? 1 : 0));
          this.addDynamicLight(ea.sx, ea.chestY, 82, 104, 192, 255, 1.05);
          cur = { sx: ea.sx, sy: ea.chestY };
        });
        spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 10, '#93c5fd');
      }
      return;
    }

    if (mKey === 'necrotic_artifice') {
      if (sk === 'static_field' || (doc === 'B' && sk === 'chain_light')) {
        // 剧毒蚀骨瘴气 / 剧毒新星·漫延：12 道高饱和翠绿剧毒新星环扇形扩张 + 毒环震波！
        const rNova = 18 + travelT * 78;
        this.drawHdrBoostRunicCircle(sCtx, eCtx, t0Anc.sx + 6, t0Anc.footY - 4, Math.round(rNova * 0.72), '163,230,53', 1.05);
        for (let k = 0; k < 12; k++) {
          const ka = (k * Math.PI * 2) / 12 + travelT * 0.32;
          const px = t0Anc.sx + Math.cos(ka) * rNova;
          const py = t0Anc.chestY + Math.sin(ka) * rNova * 0.44;
          this.drawHdrCometTrail(sCtx, eCtx, t0Anc.sx, t0Anc.chestY, px, py, 6.2, '163,230,53');
        }
        this.addDynamicLight(t0Anc.sx, t0Anc.chestY, 94, 148, 226, 38, 1.08);
      } else if (doc === 'B' && sk === 'light_bolt') {
        // 路线B战术范围【秽血骨牢·瘟疫阵】：全场敌群脚下同时爆开暗红毒血法阵与冲天白骨囚刺！
        enemies.slice(0, 4).forEach((en, idx) => {
          const ea = this.getUnitAnchors(en, projPt, false);
          this.drawHdrBoostRunicCircle(sCtx, eCtx, ea.sx, ea.footY, idx === 0 ? 30 : 24, '225,58,72', 1.12);
          this.drawHdrCometTrail(sCtx, eCtx, ea.sx, ea.footY, ea.sx, ea.chestY - 22 * travelT, idx === 0 ? 12 : 9, idx % 2 === 0 ? '225,58,72' : '163,230,53');
        });
        this.addDynamicLight(t0Anc.sx, t0Anc.chestY, 92, 225, 58, 72, 1.10);
        spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 12, '#ef4444');
      } else if (sk === 'chain_light') {
        // 路线A【白骨之矛·引尸】：笔直惨白苍翠骨矛 + 3 道破空骨环贯穿整排敌军胸膛！
        const farAnc = this.getUnitAnchors(enemies[enemies.length - 1], projPt, false);
        const bx = hAnc.muzzleX + (farAnc.sx + 28 - hAnc.muzzleX) * travelT;
        const by = hAnc.muzzleY + (farAnc.chestY - hAnc.muzzleY) * travelT;
        this.drawHdrCometTrail(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, bx, by, 10.5, '232,248,236');
        for (const frac of [0.38, 0.68, 0.92]) {
          const rx = hAnc.muzzleX + (bx - hAnc.muzzleX) * frac;
          const ry = hAnc.muzzleY + (by - hAnc.muzzleY) * frac;
          for (const tCtx of [sCtx, eCtx]) {
            if (!tCtx) continue;
            tCtx.save();
            tCtx.strokeStyle = tCtx === eCtx ? 'rgba(190, 242, 100, 0.55)' : 'rgba(241, 245, 249, 0.90)';
            tCtx.lineWidth = tCtx === eCtx ? 3.2 : 1.8;
            tCtx.beginPath();
            tCtx.ellipse(rx, ry, 5, 13, 0.15, 0, Math.PI * 2);
            tCtx.stroke();
            tCtx.restore();
          }
        }
        this.addDynamicLight(bx, by, 84, 210, 245, 215, 1.02);
        spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 11, '#ecfccb');
      } else {
        // 路线A【噬魂追猎·号令铁魔】：带弧度曲线追猎首领胸口的幽绿怨灵骨魂！
        const arcY = -Math.sin(travelT * Math.PI) * 30;
        const sx = hAnc.muzzleX + (t0Anc.sx - hAnc.muzzleX) * travelT;
        const sy = hAnc.muzzleY + (t0Anc.chestY - hAnc.muzzleY) * travelT + arcY;
        this.drawHdrCometTrail(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, sx, sy, 11, '163,230,53');
        spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 9, '#bef264');
      }
      return;
    }

    if (mKey === 'horadric_arcanist') {
      if (doc === 'B') {
        if (sk === 'static_field') {
          // 路线B【超新星奇点熔毁】：深渊黑核瞬间坍缩后向外炸裂赤金超新星冲击环与四射熔岩日冕！
          const cxNova = t0Anc.sx + 12;
          const cyNova = t0Anc.chestY;
          const shockR = Math.round(24 + travelT * 64);
          this.drawHdrBoostRunicCircle(sCtx, eCtx, cxNova, t0Anc.footY, shockR, '249,115,22', 1.35);
          this.drawHdrBoostRunicCircle(sCtx, eCtx, cxNova, cyNova, Math.round(shockR * 0.72), '253,224,71', 1.22);
          for (let ray = 0; ray < 6; ray++) {
            const ang = (ray * Math.PI) / 3 + travelT * 0.7;
            const rx = cxNova + Math.cos(ang) * (20 + travelT * 52);
            const ry = cyNova + Math.sin(ang) * (12 + travelT * 32);
            this.drawHdrCometTrail(sCtx, eCtx, cxNova, cyNova, rx, ry, 7.5, ray % 2 === 0 ? '249,115,22' : '253,224,71');
          }
          sCtx.save();
          sCtx.fillStyle = '#07030c';
          sCtx.beginPath(); sCtx.arc(cxNova, cyNova, Math.max(2, 14 * (1 - travelT * 0.35)), 0, Math.PI * 2); sCtx.fill();
          sCtx.strokeStyle = 'rgba(251, 146, 60, 0.95)'; sCtx.lineWidth = 2.2; sCtx.stroke();
          sCtx.restore();
          this.addDynamicLight(cxNova, cyNova, 118, 249, 115, 22, 1.35);
          if (isNewImpact) this.triggerImpactShake(4, 2.5);
          spawnImpactSparks(cxNova, cyNova, t0Anc.footY, 16, '#fb923c');
        } else if (sk === 'chain_light') {
          // 路线B【视界引力黑洞】：敌群中央深渊黑核 + 赤金日冕吸积盘 + 4 道向内拖拽坍缩引力臂！
          const cxHole = t0Anc.sx + 14;
          const cyHole = t0Anc.chestY;
          this.drawHdrBoostRunicCircle(sCtx, eCtx, cxHole, cyHole, 40, '249,115,22', 1.25);
          for (let arm = 0; arm < 4; arm++) {
            const aAng = -this.frameSeq * 0.20 + (arm * Math.PI) / 2;
            const outerR = 48 * (1 - travelT * 0.38);
            const ox = cxHole + Math.cos(aAng) * outerR;
            const oy = cyHole + Math.sin(aAng) * outerR * 0.58;
            this.drawHdrCometTrail(sCtx, eCtx, ox, oy, cxHole, cyHole, 5.6, arm % 2 === 0 ? '249,115,22' : '253,224,71');
          }
          sCtx.save();
          sCtx.fillStyle = '#050308';
          sCtx.beginPath(); sCtx.arc(cxHole, cyHole, 14, 0, Math.PI * 2); sCtx.fill();
          sCtx.strokeStyle = 'rgba(251, 146, 60, 0.92)';
          sCtx.lineWidth = 1.9;
          sCtx.stroke();
          sCtx.restore();
          this.addDynamicLight(cxHole, cyHole, 96, 249, 115, 22, 1.18);
        } else {
          // 路线B【星辰坍缩裂变阵】：从天而降的赤金重力坍缩柱砸入敌阵脚底！
          enemies.slice(0, 4).forEach((en, idx) => {
            const ea = this.getUnitAnchors(en, projPt, false);
            this.drawHdrCometTrail(sCtx, eCtx, ea.sx - 10, Math.max(12, ea.headTopY - 46), ea.sx, ea.footY, idx === 0 ? 8.2 : 6.0, idx % 2 === 0 ? '249,115,22' : '253,224,71');
            this.drawHdrBoostRunicCircle(sCtx, eCtx, ea.sx, ea.footY, idx === 0 ? 32 : 24, '249,115,22', 1.12);
          });
          this.addDynamicLight(t0Anc.sx, t0Anc.chestY, 98, 249, 115, 22, 1.18);
          spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 12, '#fdba74');
        }
      } else {
        // 路线A【星轨棱镜超频】：冷冽星蓝-霓紫棱镜激光与双螺旋星霜弹幕！
        if (sk === 'static_field') {
          // 星轨稳态折射炮：贯穿全排敌军胸膛的星蓝-白核超频棱镜巨型激光！
          const farX = Math.min(w - 24, t0Anc.sx + 118);
          this.drawHdrCometTrail(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, farX, t0Anc.chestY, 13, '56,189,248');
          this.drawHdrPlasmaBolt(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, farX, t0Anc.chestY, '192,132,252', '#ffffff', 0, 0.92);
          this.addDynamicLight(t0Anc.sx, t0Anc.chestY, 96, 56, 189, 248, 1.18);
          spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 12, '#7dd3fc');
        } else if (sk === 'light_bolt') {
          // 赫拉迪姆破界射线（v68 随聚焦层数 1~5 层动态增粗激光束芯并叠加金青双折射聚焦环！）
          const focusStacks = Math.min(5, Math.max(1, (Game.combat && Game.combat.arcanistFocusStacks) || 1));
          const beamW = 8.4 + focusStacks * 1.15;
          this.drawHdrCometTrail(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, t0Anc.sx, t0Anc.chestY, beamW, focusStacks >= 4 ? '125,211,252' : '56,189,248');
          this.drawHdrPlasmaBolt(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, t0Anc.sx, t0Anc.chestY, '56,189,248', '#f0f9ff', focusStacks >= 4 ? 1 : 0, 0.88);
          this.drawHdrBoostRunicCircle(sCtx, eCtx, t0Anc.sx, t0Anc.chestY, 16 + focusStacks * 3 + Math.round(travelT * 10), '56,189,248', 0.98);
          this.addDynamicLight(t0Anc.sx, t0Anc.chestY, 84 + focusStacks * 4, 56, 189, 248, 1.10);
          spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 10, '#7dd3fc');
        } else {
          // 秘法星轨奔流：青蓝星霜与霓紫秘法交织的双螺旋星河！
          const farAnc = this.getUnitAnchors(enemies[Math.min(enemies.length - 1, 2)], projPt, false);
          let tipX = t0Anc.sx, tipY = t0Anc.chestY;
          [-1, 1].forEach(sign => {
            const wx = hAnc.muzzleX + (farAnc.sx - hAnc.muzzleX) * travelT;
            const wy = hAnc.muzzleY + (farAnc.chestY - hAnc.muzzleY) * travelT + sign * Math.sin(travelT * Math.PI * 2.6) * 18;
            tipX = wx; tipY = wy;
            this.drawHdrCometTrail(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, wx, wy, 9.0, sign >= 0 ? '56,189,248' : '217,70,239');
          });
          this.addDynamicLight(tipX, tipY, 88, 56, 189, 248, 1.05);
          spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 10, '#38bdf8');
        }
      }
      return;
    }

    if (mKey === 'holy_crusader') {
      if (sk === 'static_field') {
        this.drawHdrBoostRunicCircle(sCtx, eCtx, t0Anc.sx + 10, t0Anc.footY, 44, '253,224,71', 0.92);
        this.drawHdrBoostRunicCircle(sCtx, eCtx, hAnc.sx, hAnc.footY, 24, '110,231,183', 0.78);
      } else if (sk === 'light_bolt') {
        // 天堂之拳·圣光裁决：适度收敛主雷柱泛光强度（intensity=0.72），清晰呈现圣光弹分裂
        this.drawHdrPlasmaBolt(sCtx, eCtx, t0Anc.sx, 10, t0Anc.sx, t0Anc.chestY, '253,224,71', '#fef9c3', 1, 0.72);
        enemies.slice(1, 4).forEach(en => {
          const ea = this.getUnitAnchors(en, projPt, false);
          this.drawHdrCometTrail(sCtx, eCtx, t0Anc.sx, t0Anc.chestY, ea.sx, ea.chestY, 5.5, '254,240,138');
        });
        this.addDynamicLight(t0Anc.sx, t0Anc.chestY, 84, 253, 224, 71, 0.95);
        spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 10, '#fef08a');
      } else {
        // 祝福之锤螺旋阵：双锤对称 3D 椭圆轨道扫荡敌群
        for (const phaseOff of [0, Math.PI]) {
          const ang = travelT * Math.PI * 2.4 + this.frameSeq * 0.13 + phaseOff;
          const rx = 28 + travelT * Math.max(46, Math.abs(t0Anc.sx - hAnc.sx));
          const ry = 12 + travelT * 26;
          const hx = hAnc.sx + Math.cos(ang) * rx;
          const hy = hAnc.chestY + Math.sin(ang) * ry;
          this.drawHdrCometTrail(sCtx, eCtx, hAnc.sx + Math.cos(ang - 0.5) * rx * 0.85, hAnc.chestY + Math.sin(ang - 0.5) * ry * 0.85, hx, hy, 8.2, '253,224,71');
          if (phaseOff === 0) this.addDynamicLight(hx, hy, 78, 253, 224, 71, 0.96);
        }
      }
      return;
    }

    if (mKey === 'shadow_assassin' && doc !== 'B') {
      // v62 路线A【机关亡者哨卫】视觉降噪：取消英雄每次动作时3座哨卫高频全屏电浆刷屏，仅在超载/电阱命中窗口由单座轮值哨卫点射纤细青蓝电弧！
      const sentries = allUnits.filter(u => u.isTurret);
      if ((sk === 'static_field' || sk === 'light_bolt') && sentries.length > 0 && travelT >= 0.34 && travelT <= 0.76) {
        const activeSentryIdx = Math.floor(this.frameSeq / 3) % sentries.length;
        const st = sentries[activeSentryIdx];
        const sa = this.getUnitAnchors(st, projPt, false);
        const tgt = enemies[activeSentryIdx % enemies.length];
        const ea = this.getUnitAnchors(tgt, projPt, false);
        this.drawHdrPlasmaBolt(sCtx, eCtx, sa.muzzleX, sa.muzzleY, ea.sx, ea.chestY, '45,212,191', '#ccfbf1', 0, 0.48);
      }
      if (sk === 'static_field') {
        enemies.slice(0, 3).forEach((en, ti) => {
          const ea = this.getUnitAnchors(en, projPt, false);
          const tSub = Math.min(1, Math.max(0, travelT * 1.1 - ti * 0.08));
          const bx = hAnc.muzzleX + (ea.sx - hAnc.muzzleX) * tSub;
          const by = hAnc.muzzleY + (ea.footY - 8 - hAnc.muzzleY) * tSub - Math.sin(tSub * Math.PI) * 32;
          this.drawHdrCometTrail(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, bx, by, 7.2, '251,146,60');
        });
        spawnImpactSparks(t0Anc.sx, t0Anc.footY - 6, t0Anc.footY, 9, '#fb923c');
      } else if (sk === 'light_bolt') {
        // 电能守卫·聚能电阱：柔和青蓝地脉法阵 + 单道精致电弧（intensity=0.52，绝不刺眼）
        this.drawHdrBoostRunicCircle(sCtx, eCtx, t0Anc.sx, t0Anc.footY, 22, '56,189,248', 0.62);
        this.drawHdrPlasmaBolt(sCtx, eCtx, t0Anc.sx - 12, t0Anc.footY - 2, t0Anc.sx + 8, t0Anc.chestY - 6, '56,189,248', '#e0f2fe', 0, 0.52);
      } else {
        enemies.slice(0, 3).forEach((en, ti) => {
          const ea = this.getUnitAnchors(en, projPt, false);
          const tSub = Math.min(1, Math.max(0, travelT * 1.12 - ti * 0.1));
          const sx = hAnc.muzzleX + (ea.sx - hAnc.muzzleX) * tSub;
          const sy = hAnc.muzzleY + (ea.chestY - hAnc.muzzleY) * tSub;
          this.drawHdrCometTrail(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, sx, sy, 5.8, '148,163,184');
        });
      }
      return;
    }

    if (mKey === 'valkyrie_ranger') {
      if (sk === 'static_field') {
        if (doc === 'B') {
          enemies.slice(0, 4).forEach((en, idx) => {
            const ea = this.getUnitAnchors(en, projPt, false);
            this.drawHdrPlasmaBolt(sCtx, eCtx, ea.sx - 10, 10, ea.sx, ea.footY - 4, '110,198,255', '#fef08a', idx === 0 ? 1 : 0, 0.74);
            this.drawHdrBoostRunicCircle(sCtx, eCtx, ea.sx, ea.footY, 22, '110,198,255', 0.86);
          });
          this.addDynamicLight(t0Anc.sx, t0Anc.chestY, 90, 110, 198, 255, 1.05);
          spawnImpactSparks(t0Anc.sx, t0Anc.footY - 4, t0Anc.footY, 10, '#7dd3fc');
        } else {
          for (let a = 0; a < 5; a++) {
            const ea = this.getUnitAnchors(enemies[a % enemies.length], projPt, false);
            const subT = Math.min(1, Math.max(0, travelT * 1.18 - a * 0.07));
            const ax = ea.sx - (1 - subT) * 52 + (a - 2) * 8;
            const ay = ea.chestY - (1 - subT) * 92;
            this.drawHdrCometTrail(sCtx, eCtx, ax - 18, ay - 32, ax, ay, 6.2, a % 2 === 0 ? '251,146,60' : '96,205,255');
          }
          this.addDynamicLight(t0Anc.sx, t0Anc.chestY, 86, 251, 176, 72, 1.0);
        }
      } else if (doc === 'B' && sk === 'chain_light') {
        const jx = hAnc.muzzleX + (t0Anc.sx - hAnc.muzzleX) * Math.min(1, travelT * 1.35);
        const jy = hAnc.muzzleY + (t0Anc.chestY - hAnc.muzzleY) * Math.min(1, travelT * 1.35);
        this.drawHdrCometTrail(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, jx, jy, 9, '250,204,21');
        this.drawHdrPlasmaBolt(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, jx, jy, '110,198,255', '#ffffff', 1, 0.76);
        if (travelT >= 0.38) {
          enemies.slice(1, 5).forEach(en => {
            const ea = this.getUnitAnchors(en, projPt, false);
            this.drawHdrPlasmaBolt(sCtx, eCtx, t0Anc.sx, t0Anc.chestY, ea.sx, ea.chestY, '110,198,255', '#ffffff', 0, 0.72);
          });
          spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 10, '#fde047');
        }
      } else if (sk === 'chain_light') {
        // v68 区分【双持手弩净罪审判官（红金+雷青双发连射 & WPS爆裂弹）】与【长弓+箭袋黄金穿云扇面排箭 + 弓弦音爆环】
        const offIdRng = Game.equipped?.shield?.baseId || '';
        const isDualXbow = offIdRng === 'inquisitor_hand_xbow' || offIdRng === 'purifier_repeating_xbow';
        let centerAx = t0Anc.sx, centerAy = t0Anc.chestY;
        if (isDualXbow) {
          for (let f = -2; f <= 2; f++) {
            const dstX = t0Anc.sx + 56;
            const dstY = t0Anc.chestY + f * 14;
            const ax = hAnc.muzzleX + (dstX - hAnc.muzzleX) * travelT;
            const ay = hAnc.muzzleY + (f % 2 === 0 ? -3 : 4) + (dstY - hAnc.muzzleY) * travelT;
            if (f === 0) { centerAx = ax; centerAy = ay; }
            this.drawHdrCometTrail(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, ax, ay, 6.2, f % 2 === 0 ? '251,113,36' : '56,189,248');
          }
          if (travelT >= 0.45) {
            this.drawHdrBoostRunicCircle(sCtx, eCtx, t0Anc.sx, t0Anc.footY, 28, '251,146,60', 1.02);
          }
          this.addDynamicLight(centerAx, centerAy, 88, 251, 146, 60, 1.06);
          spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 12, '#fb923c');
        } else {
          if (travelT <= 0.35) {
            this.drawHdrBoostRunicCircle(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, 15, '253,224,71', 0.72);
          }
          for (let f = -2; f <= 2; f++) {
            const dstX = t0Anc.sx + 54;
            const dstY = t0Anc.chestY + f * 18;
            const ax = hAnc.muzzleX + (dstX - hAnc.muzzleX) * travelT;
            const ay = hAnc.muzzleY + (dstY - hAnc.muzzleY) * travelT;
            if (f === 0) { centerAx = ax; centerAy = ay; }
            this.drawHdrCometTrail(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, ax, ay, 5.8, '253,210,68');
          }
          this.addDynamicLight(centerAx, centerAy, 82, 251, 191, 36, 0.98);
          spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 9, '#fde047');
        }
      } else {
        const ax = hAnc.muzzleX + (t0Anc.sx + 16 - hAnc.muzzleX) * travelT;
        const ay = hAnc.muzzleY + (t0Anc.chestY - hAnc.muzzleY) * travelT;
        this.drawHdrCometTrail(sCtx, eCtx, hAnc.muzzleX, hAnc.muzzleY, ax, ay, 8.2, '253,224,71');
        this.addDynamicLight(ax, ay, 78, 253, 224, 71, 0.95);
        spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 9, '#fde68a');
      }
      return;
    }

    if (mKey === 'primal_druid') {
      if (sk === 'static_field') {
        // 万兽奔袭统帅令：祭司翠绿号角声波环 + 敌群胸口同步浮现鲜明翡翠双爪撕裂痕！
        this.drawHdrBoostRunicCircle(sCtx, eCtx, hAnc.sx, hAnc.footY, 36, '74,222,128', 1.08);
        enemies.slice(0, 3).forEach(en => {
          const ea = this.getUnitAnchors(en, projPt, false);
          this.drawHdrCrescentSlash(sCtx, eCtx, ea.sx, ea.chestY, 32, '74,222,128', 1, -0.32);
          this.drawHdrCrescentSlash(sCtx, eCtx, ea.sx + 5, ea.chestY - 3, 28, '187,247,208', 1, 0.28);
        });
        this.addDynamicLight(t0Anc.sx, t0Anc.chestY, 88, 74, 222, 128, 1.05);
      } else if (sk === 'light_bolt') {
        // v62 路线A战术范围【毁天灭地·火山裂】：天穹坠落赤金火流星群 + 全场敌群地面熔岩火山口裂开并喷射高耸岩浆柱！
        for (let m = 0; m < 4; m++) {
          const ea = this.getUnitAnchors(enemies[m % enemies.length], projPt, false);
          const laneOffX = m >= enemies.length ? (m - 1.5) * 26 : 0;
          const laneOffY = m >= enemies.length ? (m - 1.5) * 11 : 0;
          const cx = ea.sx + laneOffX;
          const fy = ea.footY + laneOffY;
          const subT = Math.min(1, Math.max(0, travelT * 1.18 - m * 0.07));
          // 1) 毁天灭地：从天幕高空斜坠而下的赤红重型火山陨石拖尾
          const metX = cx - (1 - subT) * 68;
          const metY = (fy - 8) - (1 - subT) * 118;
          this.drawHdrCometTrail(sCtx, eCtx, metX - 30, metY - 48, metX, metY, m === 0 ? 15.5 : 11.5, '255,102,32');
          this.drawHdrCometTrail(sCtx, eCtx, metX - 16, metY - 26, metX, metY, m === 0 ? 7.5 : 5.5, '254,240,138');
          // 2) 火山裂：地面赤金熔岩裂口 + 向上猛烈喷发的 66px 火山岩浆柱！
          this.drawHdrBoostRunicCircle(sCtx, eCtx, cx, fy, m === 0 ? 35 : 26, '251,113,36', 1.25);
          const geyserTopY = fy - (28 + 42 * subT);
          this.drawHdrCometTrail(sCtx, eCtx, cx, fy + 3, cx + Math.sin(this.frameSeq * 0.3 + m) * 5, geyserTopY, m === 0 ? 15 : 11, '249,115,22');
          this.drawHdrCometTrail(sCtx, eCtx, cx, fy + 2, cx, geyserTopY + 10, m === 0 ? 7.5 : 5.5, '254,240,138');
        }
        this.addDynamicLight(t0Anc.sx, t0Anc.footY - 18, 114, 255, 118, 38, 1.32);
        spawnImpactSparks(t0Anc.sx, t0Anc.footY - 12, t0Anc.footY, 18, '#fb923c');
      } else {
        // v62 极地龙卷风群：3 道高耸接地 3D 螺旋漏斗气旋席卷三战道（5层透视风环 + 双螺旋寒风流带 + 动态冷翡翠照明 + 冰风碎屑）！
        const fanOffsets = [0, -18, 18];
        let leadWx = t0Anc.sx, leadWy = t0Anc.chestY;
        for (let ti = 0; ti < 3; ti++) {
          const ea = this.getUnitAnchors(enemies[ti % enemies.length], projPt, false);
          const extraY = ti < enemies.length ? 0 : fanOffsets[ti];
          const extraX = ti * 15;
          const progT = Math.min(1, Math.max(0, travelT * 1.14 - ti * 0.07));
          const baseWx = hAnc.muzzleX + (ea.sx + extraX - hAnc.muzzleX) * progT;
          const baseWy = hAnc.footY + (ea.footY + extraY - hAnc.footY) * progT;
          if (ti === 0) { leadWx = baseWx; leadWy = baseWy - 32; }

          // 龙卷风漏斗主干双色上升气流
          const topSway = Math.sin(this.frameSeq * 0.28 + ti * 1.8) * 11;
          this.drawHdrCometTrail(sCtx, eCtx, baseWx, baseWy + 2, baseWx + topSway, baseWy - 72, ti === 0 ? 14 : 11, '110,231,183');
          this.drawHdrCometTrail(sCtx, eCtx, baseWx - 3, baseWy, baseWx - topSway * 0.6, baseWy - 66, ti === 0 ? 7.5 : 5.8, '186,230,253');

          // v75 取消龙卷风外围的几何彩色圆环线框，保留纯粹精灵风柱与粒子光晕
        }
        this.addDynamicLight(leadWx, leadWy, 96, 110, 231, 195, 1.16);
        spawnImpactSparks(t0Anc.sx, t0Anc.chestY, t0Anc.footY, 14, '#a7f3d0');
      }
    }
  },

  updateAndDrawHd2dParticles(sCtx, eCtx, w, h) {
    // v76 移除半空常驻生成的黄色 #e2c792 漂浮粒子（杜绝经过远景散景与 HDR 泛光放大后在空中形成黄色光斑/小方块）
    for (let i = this.vfxParticles.length - 1; i >= 0; i--) {
      const pt = this.vfxParticles[i];
      pt.life += 1;
      if (pt.life >= pt.maxLife) {
        this.vfxParticles.splice(i, 1);
        continue;
      }
      const prevX = pt.x, prevY = pt.y;
      pt.vy += pt.grav;
      pt.x += pt.vx;
      pt.y += pt.vy;
      if (pt.y > pt.floorY) {
        pt.y = pt.floorY;
        pt.vy = -Math.abs(pt.vy) * pt.bounce;
        pt.vx *= 0.76;
      }
      const alpha = 1.0 - pt.life / pt.maxLife;
      for (const target of [eCtx, sCtx]) {
        if (!target) continue;
        const isHdr = target === eCtx;
        target.save();
        target.globalAlpha = isHdr ? alpha * 0.95 : alpha * 0.82;
        if (pt.streak) {
          target.strokeStyle = isHdr ? pt.color : pt.core;
          target.lineWidth = isHdr ? pt.size * 1.35 : pt.size * 0.85;
          target.lineCap = 'round';
          target.beginPath();
          target.moveTo(prevX, prevY);
          target.lineTo(pt.x, pt.y);
          target.stroke();
        } else {
          target.fillStyle = pt.color;
          target.beginPath();
          target.arc(pt.x, pt.y, isHdr ? pt.size * 1.5 : pt.size, 0, Math.PI * 2);
          target.fill();
        }
        target.restore();
      }
    }
    // 推进屏幕空间冲击波半径
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.r += 0.024;
      sw.strength *= 0.89;
      if (sw.r >= sw.maxR || sw.strength < 0.03) {
        this.shockwaves.splice(i, 1);
      }
    }
    this.camZoomPunch *= 0.86;
  },

  // 物理级三维接地角色立牌渲染：湿石平面微倒影 + 动态点光源斜切真实轮廓长影 + 背光体积压暗 + 动态彩色金属边缘受光 (Rim-Light)
  drawHd2dLitUnit(sCtx, eCtx, u, p) {
    const sc = u.scale * p.sc;
    const dir = u.team === 'ally' ? 1 : -1;
    const isMeleeUnit = this.isUnitMeleeActor(u);
    const lungeX = u.isTurret ? 0 : (u.phase === 'active' ? dir * Math.round((isMeleeUnit ? 9 : 2) * p.sc) : (u.phase === 'hit_stun' ? -dir * 6 : 0));
    const floatY = u.isFloatingTotem ? Math.round((-20 + Math.sin(this.frameSeq * 0.09) * 4.5) * p.sc) : 0;
    const bobY = (u.phase === 'windup' ? -Math.round(3.5 * p.sc) : Math.round(Math.sin(this.frameSeq * 0.1 + u.x) * 1.3)) + floatY;
    const cx = p.sx + lungeX;
    const cy = p.sy + bobY;

    const useOctoPixel = (this.hd2dSpriteStyle === 'octopath_pixel') || (u.hideOverheadBars && this.tier === 'fc_8bit');
    const sp = this.getUnitSprite(u, useOctoPixel);
    if (!imageReady(sp?.img)) {
      this.drawPaperStandee(sCtx, u, p);
      return null;
    }

    const isColossalBoss = !u.hideOverheadBars && Boolean(u.isPrimeBoss || u.isUber);
    const baseTall = u.hideOverheadBars ? 72 : (isColossalBoss ? 132 : (u.isElite ? 94 : 84));
    const maxTallCap = isColossalBoss ? 162 : 122;
    const drawH = Math.min(u.denseHeight || maxTallCap, Math.round(baseTall * sc));
    const drawW = Math.max(16, Math.round(drawH * (sp.w / sp.h)));
    const footY = cy + (isColossalBoss ? 8 : 5);

    // 查找影响该角色最强的实时动态点光源（决定长影斜切方向与盔甲边缘光颜色）
    let bestL = { x: cx - dir * 90, y: footY - 80, r: 196, g: 210, b: 232, intensity: 0.55 };
    let bestScore = 0;
    for (const L of this.frameLights) {
      const d = Math.max(24, Math.hypot(L.x - cx, L.y - (footY - drawH * 0.5)));
      const score = (L.intensity * L.radius) / d;
      if (score > bestScore) {
        bestScore = score;
        bestL = L;
      }
    }
    const lightDirX = bestL.x >= cx ? 1 : -1;
    const shadowSkew = Math.max(-0.85, Math.min(0.85, ((cx - bestL.x) / 180) * 0.68));

    // 1. 潮湿黑石地面角色平面微倒影 (Wet-Stone Planar Reflection)
    sCtx.save();
    sCtx.globalAlpha = 0.13;
    sCtx.imageSmoothingEnabled = !useOctoPixel;
    sCtx.translate(cx, footY + 1);
    sCtx.scale(dir, -0.32);
    sCtx.drawImage(sp.img, -Math.round(drawW / 2), -drawH, drawW, drawH);
    sCtx.restore();

    // 2. 真实轮廓透视斜切投射长影 (Skewed Silhouette Cast Shadow · 紧凑脏矩形清理省去 75% 空像素填充)
    if (this._unitShadowCvs) {
      const shCvs = this._unitShadowCvs;
      const shCtx = shCvs.getContext('2d');
      const clW = Math.min(shCvs.width, drawW + 4);
      const clH = Math.min(shCvs.height, drawH + 4);
      shCtx.clearRect(0, 0, clW, clH);
      shCtx.save();
      shCtx.imageSmoothingEnabled = !useOctoPixel;
      shCtx.drawImage(sp.img, 0, 0, drawW, drawH);
      shCtx.globalCompositeOperation = 'source-in';
      const shGrad = shCtx.createLinearGradient(0, 0, 0, drawH);
      shGrad.addColorStop(0, 'rgba(3, 5, 9, 0.10)');
      shGrad.addColorStop(0.55, 'rgba(3, 5, 9, 0.42)');
      shGrad.addColorStop(1, 'rgba(2, 3, 6, 0.76)');
      shCtx.fillStyle = shGrad;
      shCtx.fillRect(0, 0, drawW, drawH);
      shCtx.restore();

      sCtx.save();
      sCtx.translate(cx, footY);
      sCtx.transform(dir, 0, shadowSkew, 0.30, 0, 0);
      sCtx.drawImage(shCvs, 0, 0, drawW, drawH, -Math.round(drawW / 2), -drawH, drawW, drawH);
      sCtx.restore();
    }

    // 脚踝紧贴石板的深渊接触环境遮蔽 (Tight Boot Contact AO)、守关魔神暗血法阵 & v68 绝望III巅峰马萨伊尔死亡灵翼与夺魂黑雾！
    sCtx.save();
    if (u.bossId === 'wt3_pinnacle_malthael') {
      const wingRgb = u.reaperPhase2 ? '34,211,238' : '129,140,248';
      for (const side of [-1, 1]) {
        for (let wf = 0; wf < 3; wf++) {
          const wy0 = footY - drawH * (0.62 + wf * 0.08);
          const wx1 = cx + side * (drawW * (0.52 + wf * 0.16) + Math.sin(this.frameSeq * 0.14 + wf) * 5);
          const wy1 = wy0 - 18 - wf * 9;
          this.drawHdrCometTrail(sCtx, eCtx, cx + side * 6, wy0, wx1, wy1, u.reaperPhase2 ? 5.2 : 4.0, wingRgb);
        }
      }
      this.addDynamicLight(cx, footY - 36, 165, 34, 211, 238, u.reaperPhase2 ? 1.35 : 1.15);
    } else if (isColossalBoss) {
      this.addDynamicLight(cx, footY - 24, 150, 220, 38, 48, 1.12);
    }
    if (u.id === 'sorc' && (this.dashGhostFrames || 0) > 0) {
      const gOff = (this.dashDir || 1) * -22;
      this.drawHdrCometTrail(sCtx, eCtx, cx + gOff * 1.4, footY - drawH * 0.52, cx, footY - drawH * 0.52, 11, (this.dashDir || 1) > 0 ? '251,146,60' : '56,189,248');
    }
    // v75 档位突破仅保留纯粹冲天金辉光柱，移除脚下彩色同心圆圈
    if (u.id === 'sorc' && (this.ascensionFlashFrames || 0) > 0) {
      const ascProg = 1 - this.ascensionFlashFrames / 34;
      this.drawHdrCometTrail(sCtx, eCtx, cx, footY + 2, cx, footY - drawH * (1.05 + ascProg * 0.45), 14 * (1 - ascProg * 0.5), '253,224,71');
      this.addDynamicLight(cx, footY - 26, 135, 250, 204, 21, 1.32 * (1 - ascProg * 0.5));
      this.ascensionFlashFrames -= 1;
    }
    const aoG = sCtx.createRadialGradient(cx, footY, 1, cx, footY, Math.max(14, drawW * 0.34));
    aoG.addColorStop(0, 'rgba(2, 3, 5, 0.82)');
    aoG.addColorStop(0.65, 'rgba(4, 5, 8, 0.38)');
    aoG.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sCtx.fillStyle = aoG;
    sCtx.beginPath();
    sCtx.ellipse(cx, footY, Math.max(14, drawW * 0.34), Math.max(3.5, 4.8 * p.sc), 0, 0, Math.PI * 2);
    sCtx.fill();
    sCtx.restore();

    // 3. 离屏雕塑化受光合成：连续仿射骨骼形变 + 紧凑脏矩形裁剪 + 零 ctx.filter 硬件加速受击闪白与金属边缘受光
    if (this._unitLitCvs) {
      const uCvs = this._unitLitCvs;
      const uCtx = uCvs.getContext('2d');
      const ox = 128, oy = 224;
      const padX = Math.ceil(drawW * 0.65) + 14;
      const padY = Math.ceil(drawH * 1.06) + 12;
      const dirtyX = Math.max(0, ox - padX);
      const dirtyY = Math.max(0, oy - padY);
      const dirtyW = Math.min(uCvs.width - dirtyX, padX * 2);
      const dirtyH = Math.min(uCvs.height - dirtyY, padY + 10);
      uCtx.clearRect(dirtyX, dirtyY, dirtyW, dirtyH);

      // 3a. 先在朝向光源侧偏移 2px 绘制高亮彩色金属边缘光剪影底衬 (Rim-Light Rim)
      const rimShiftScreen = lightDirX * (useOctoPixel ? 2 : 2.1);
      if (u.phase !== 'hit_stun' && bestScore > 0.28) {
        uCtx.save();
        uCtx.imageSmoothingEnabled = !useOctoPixel;
        uCtx.translate(ox + rimShiftScreen, oy);
        uCtx.scale(dir, 1);
        if (useOctoPixel) {
          uCtx.drawImage(sp.img, -Math.round(drawW / 2), -drawH, drawW, drawH);
        } else {
          this.drawSlicedPuppetSprite(uCtx, sp.img, drawW, drawH, {
            phase: u.phase,
            phaseSeed: (u.x || 0) * 1.7 + (u.lane || 0),
            isTurret: u.isTurret,
            isMelee: isMeleeUnit
          });
        }
        uCtx.restore();
        uCtx.save();
        uCtx.globalCompositeOperation = 'source-in';
        const rimAlpha = Math.min(0.92, 0.35 + bestScore * 0.26);
        uCtx.fillStyle = `rgba(${bestL.r}, ${bestL.g}, ${bestL.b}, ${rimAlpha})`;
        uCtx.fillRect(dirtyX, dirtyY, dirtyW, dirtyH);
        uCtx.restore();
      }

      // 3b. 绘制角色本体（零 ctx.filter 软件滤镜，避免触发 GPU ReadPixels 阻塞）
      uCtx.save();
      uCtx.imageSmoothingEnabled = !useOctoPixel;
      uCtx.translate(ox, oy);
      uCtx.scale(dir, 1);
      if (useOctoPixel) {
        const step = Math.floor(((this.smoothTimeSec || 0) * 7.5) + (u.x || 0)) % 2;
        const wholeDx = u.isTurret ? 0 : (u.phase === 'active' ? 2 : u.phase === 'windup' ? -1 : u.phase === 'hit_stun' ? -2 : 0);
        const wholeDy = u.isTurret ? 0 : -step;
        uCtx.drawImage(sp.img, -Math.round(drawW / 2) + wholeDx, -drawH + wholeDy, drawW, drawH);
      } else {
        this.drawSlicedPuppetSprite(uCtx, sp.img, drawW, drawH, {
          phase: u.phase,
          phaseSeed: (u.x || 0) * 1.7 + (u.lane || 0),
          isTurret: u.isTurret
        });
      }
      uCtx.restore();

      // 3c. 对本体叠加硬件加速 source-atop 受击闪白或三维圆柱背光暗面与靴底接地暗化
      uCtx.save();
      uCtx.globalCompositeOperation = 'source-atop';
      if (u.phase === 'hit_stun' || (u.hitFlashFrames || 0) > 0) {
        uCtx.fillStyle = (u.hitFlashFrames || 0) > 0 ? 'rgba(255, 248, 225, 0.42)' : 'rgba(255, 244, 222, 0.56)';
        uCtx.fillRect(dirtyX, dirtyY, dirtyW, dirtyH);
      } else {
        const sideG = uCtx.createLinearGradient(ox - lightDirX * drawW * 0.55, oy - drawH * 0.5, ox + lightDirX * drawW * 0.55, oy - drawH * 0.5);
        sideG.addColorStop(0, 'rgba(4, 7, 13, 0.44)');
        sideG.addColorStop(0.62, 'rgba(6, 9, 15, 0.12)');
        sideG.addColorStop(1, `rgba(${bestL.r}, ${bestL.g}, ${bestL.b}, ${Math.min(0.26, 0.08 + bestScore * 0.07)})`);
        uCtx.fillStyle = sideG;
        uCtx.fillRect(dirtyX, dirtyY, dirtyW, dirtyH);

        const bootAo = uCtx.createLinearGradient(0, oy - drawH * 0.28, 0, oy);
        bootAo.addColorStop(0, 'rgba(0,0,0,0)');
        bootAo.addColorStop(1, 'rgba(3, 4, 7, 0.48)');
        uCtx.fillStyle = bootAo;
        uCtx.fillRect(dirtyX, oy - Math.ceil(drawH * 0.30), dirtyW, Math.ceil(drawH * 0.34));
      }
      uCtx.restore();

      const dstX = cx - ox + dirtyX;
      const dstY = footY - oy + dirtyY;
      if (u.id === 'sorc' && u.isMeleeDash) {
        sCtx.save();
        sCtx.globalAlpha = 0.28;
        sCtx.drawImage(uCvs, dirtyX, dirtyY, dirtyW, dirtyH, dstX - Math.round(24 * p.sc), dstY, dirtyW, dirtyH);
        sCtx.restore();
      }
      if (u.spectralAlpha) {
        sCtx.save();
        sCtx.globalAlpha = u.spectralAlpha;
        sCtx.drawImage(uCvs, dirtyX, dirtyY, dirtyW, dirtyH, dstX, dstY, dirtyW, dirtyH);
        sCtx.restore();
        if (eCtx) {
          eCtx.save();
          eCtx.globalAlpha = 0.18;
          eCtx.drawImage(uCvs, dirtyX, dirtyY, dirtyW, dirtyH, dstX, dstY, dirtyW, dirtyH);
          eCtx.restore();
        }
      } else {
        sCtx.drawImage(uCvs, dirtyX, dirtyY, dirtyW, dirtyH, dstX, dstY, dirtyW, dirtyH);
      }

      if (eCtx && (u.phase === 'hit_stun' || (u.phase === 'active' && (u.id === 'sorc' || isColossalBoss)))) {
        eCtx.save();
        eCtx.globalAlpha = u.phase === 'hit_stun' ? 0.52 : 0.22;
        eCtx.drawImage(uCvs, dirtyX, dirtyY, dirtyW, dirtyH, dstX, dstY, dirtyW, dirtyH);
        eCtx.restore();
      }
    }

    this.drawProceduralCultOrnaments(sCtx, u, cx, footY, drawW, drawH, dir, sc);
    return { u, cx, topY: footY - drawH + 4, sc };
  },

  compositeHd2dToScreen(outCtx, sCvs, eCvs, w, h) {
    const dpr = this.dpr || 1;
    const glDpr = Math.min(1.5, dpr);
    const pw = Math.max(1, Math.round(w * glDpr));
    const ph = Math.max(1, Math.round(h * glDpr));
    const glSt = this.initWebGLCompositor(pw, ph);
    if (glSt && !glSt.failed) {
      const gl = glSt.gl;
      gl.viewport(0, 0, pw, ph);
      gl.useProgram(glSt.prog);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, glSt.texScene);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sCvs);
      gl.uniform1i(glSt.uScene, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, glSt.texEmissive);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, eCvs);
      gl.uniform1i(glSt.uEmissive, 1);

      gl.uniform2f(glSt.uTexel, glDpr / Math.max(1, pw), glDpr / Math.max(1, ph));
      gl.uniform1f(glSt.uTime, typeof this.smoothTimeSec === 'number' ? this.smoothTimeSec : ((this.frameSeq || 0) * 0.016));
      gl.uniform1f(glSt.uGrimMode, this.cultVisualGrade === 'grim_cult' ? 1.0 : 0.0);

      const actNum = this.getStageDecorAct();
      const origX = actNum === 5 ? 0.67 : (actNum === 1 ? 0.48 : 0.50);
      gl.uniform2f(glSt.uLightOrigin, origX, 0.08);

      const sw = this.shockwaves.length > 0 ? this.shockwaves[this.shockwaves.length - 1] : null;
      if (sw) gl.uniform4f(glSt.uShock, sw.ux, sw.uy, sw.r, sw.strength);
      else gl.uniform4f(glSt.uShock, 0.5, 0.5, 0.0, 0.0);

      gl.bindBuffer(gl.ARRAY_BUFFER, glSt.quadBuf);
      gl.enableVertexAttribArray(glSt.aPos);
      gl.vertexAttribPointer(glSt.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      outCtx.save();
      outCtx.imageSmoothingEnabled = (glDpr < dpr);
      outCtx.drawImage(glSt.cvs, 0, 0, pw, ph, 0, 0, w, h);
      outCtx.restore();
      return;
    }

    // 无 WebGL 环境（如纯 Node VM 测试桩）自动优雅回退至多通道 Canvas2D 线性加法 HDR 合成
    outCtx.save();
    outCtx.drawImage(sCvs, 0, 0, w, h);
    outCtx.globalCompositeOperation = 'lighter';
    outCtx.filter = 'blur(8px)';
    outCtx.globalAlpha = 0.85;
    outCtx.drawImage(eCvs, 0, 0, w, h);
    outCtx.filter = 'none';
    outCtx.globalAlpha = 0.95;
    outCtx.drawImage(eCvs, 0, 0, w, h);
    outCtx.restore();
    this.applyCultPostGrading(outCtx, w, h, false);
  },

  drawHd2dDiorama(ctx, w, h, units) {
    const kit = getActiveMasteryKit();
    const bufs = this.ensureOffscreenBuffers(w, h);
    const sCtx = (bufs && bufs.sCtx) ? bufs.sCtx : ctx;
    const eCtx = (bufs && bufs.eCtx) ? bufs.eCtx : null;

    if (sCtx !== ctx) sCtx.clearRect(0, 0, w, h);
    if (eCtx) {
      eCtx.save();
      eCtx.globalCompositeOperation = 'source-over';
      eCtx.fillStyle = '#000000';
      eCtx.fillRect(0, 0, w, h);
      eCtx.restore();
      eCtx.globalCompositeOperation = 'lighter';
    }

    // 1. 稳定无晃眼缩放的五幕冷峻邪典建筑+47%纵深实体石板地面（完全移除引发眩晕的全屏频闪与缩放抽动！）
    this.drawRuinedCathedralBackdrop(sCtx, w, h, 0);
    this.seedActEnvironmentLights(w, h, eCtx, 0);

    const projPt = (x, lane) => this.projectStagePoint(w, h, x, lane, false);

    // v68 微震动打击反馈衰减与战术瞬步残影衰减（克制在 ≤3.4px，拳拳到肉且零眩晕）
    let camShakeX = 0, camShakeY = 0;
    if ((this.impactShakeFrames || 0) > 0) {
      const sAmp = (this.impactShakeAmp || 2.0) * (this.impactShakeFrames / 5);
      camShakeX = Math.round((this.frameSeq % 2 === 0 ? 1 : -1) * sAmp);
      camShakeY = Math.round((this.frameSeq % 3 === 0 ? -0.6 : 0.6) * sAmp);
      this.impactShakeFrames -= 1;
      if (this.impactShakeFrames <= 0) this.impactShakeAmp = 0;
    }
    if ((this.dashGhostFrames || 0) > 0) this.dashGhostFrames -= 1;
    if (camShakeX !== 0 || camShakeY !== 0) {
      sCtx.save();
      sCtx.translate(camShakeX, camShakeY);
      if (eCtx) { eCtx.save(); eCtx.translate(camShakeX, camShakeY); }
    }

    // 破免 BREAK / 红门降临脉冲：动态归一化峰值帧数并严格钳制正半径 rB >= 2（根除 breakFlashFrames=24/26 时的 -8.28571 负半径异常！）
    if (this.breakFlashFrames > 0) {
      if (!this._breakFlashPeak || this.breakFlashFrames > this._breakFlashPeak) {
        this._breakFlashPeak = Math.max(14, this.breakFlashFrames);
      }
      const bp = this.lastBrokenEnemyPos || { x: 7.5, lane: 1 };
      const bPt = projPt(bp.x, bp.lane);
      const progB = Math.max(0, Math.min(1, 1 - this.breakFlashFrames / Math.max(14, this._breakFlashPeak)));
      const rB = Math.max(2, 16 + progB * 34);
      const alphaB = Math.max(0.04, Math.min(0.92, (1 - progB) * 0.85));
      for (const c of [sCtx, eCtx]) {
        if (!c) continue;
        c.save();
        c.strokeStyle = `rgba(232, 121, 249, ${alphaB})`;
        c.lineWidth = c === eCtx ? 3.2 : 1.8;
        c.beginPath(); c.arc(bPt.sx, bPt.sy - 42, rB, 0, Math.PI * 2); c.stroke();
        c.restore();
      }
      this.breakFlashFrames -= 1;
      if (this.breakFlashFrames <= 0) this._breakFlashPeak = 14;
    }

    // 登记爆装通天光柱局部光源
    this.lootBeams.forEach(b => {
      const pb = projPt(b.x, b.lane);
      const rgb = b.tier === 'set' ? [40, 210, 108] : (b.tier === 'rune' ? [245, 132, 46] : [228, 186, 68]);
      this.addDynamicLight(pb.sx, pb.sy - 14, 90, rgb[0], rgb[1], rgb[2], 1.0);
    });

    const sorc = units.find(u => u.id === 'sorc');
    const mercUnit = units.find(u => u.id === 'merc');
    const enemies = units.filter(u => u.team === 'enemy').sort((a, b) => Number(b.isTarget) - Number(a.isTarget));

    // 2. 地面圣物与满套法阵（严格先于角色精灵绘制在石板地砖底层，并同步注入 eCtx 参与湿石倒影与 HDR 辉光！）
    this.drawGroundRelicAurasLayer(sCtx, eCtx, w, h, projPt, false);

    // 2b. 爆装通天光柱
    this.drawLootBeamsLayer(sCtx, w, h, projPt, false, true);
    if (eCtx && this.lootBeams.length > 0) {
      this.drawLootBeamsLayer(eCtx, w, h, projPt, false, false);
    }

    // 3. 八专精精准锚点局部 HDR 体积法术与潮湿石板地面微反光（受击硬直 hit_stun 或跑图 idle 时严禁悬停残影弹道！）
    const hasHeroSkillFx = Boolean(sorc && (sorc.phase === 'windup' || sorc.phase === 'active') && enemies.length > 0 && sorc.prog >= 0.36 && sorc.prog <= 0.94);
    if (hasHeroSkillFx) {
      this.renderHd2dVolumetricSkillSpectacle(sCtx, eCtx, w, h, sorc, enemies, projPt, kit, units);
    }
    this.drawWetStoneLightReflections(sCtx, eCtx, w, h);

    // 4. 物理级三维受光角色与巨型魔神层（湿石微倒影 + 动态斜切长影 + 盔甲边缘受光，全员稳立于石板地面上！）
    const uiPlates = [];
    units.sort((a, b) => (a.lane - b.lane) || (a.x - b.x)).forEach(u => {
      if (u.phase === 'dead') return;
      const p = projPt(u.x, u.lane);
      const plate = this.drawHd2dLitUnit(sCtx, eCtx, u, p);
      if (plate && !u.hideOverheadBars) uiPlates.push(plate);
    });

    // 5. 叠加精准对齐武器口/胸口/脚底的法术贴图、随从远程弹道与敌方弹道（严格单次推进 age 帧计时！）
    if (hasHeroSkillFx) {
      this.drawMasterySkillFx(sCtx, sorc, enemies, projPt, kit, false, eCtx);
    }
    this.drawEnemyProjectilesFx(sCtx, projPt, false, true);
    if (eCtx) this.drawEnemyProjectilesFx(eCtx, projPt, false, false);

    if (mercUnit && mercUnit.phase !== 'dead' && mercUnit.phase !== 'hit_stun' && mercUnit.phase !== 'idle' && enemies.length > 0 && mercUnit.prog >= 0.35 && mercUnit.prog <= 0.88) {
      const mAnc = this.getUnitAnchors(mercUnit, projPt, false);
      const eAnc = this.getUnitAnchors(enemies[0], projPt, false);
      const isSigM = Boolean(Game.combat?.merc?.isSignatureCast);
      const tM = Math.min(1, (mercUnit.prog - 0.35) / 0.50);
      const mx = Math.round(mAnc.muzzleX + (eAnc.sx - mAnc.muzzleX) * tM);
      const my = Math.round(mAnc.muzzleY + (eAnc.chestY - mAnc.muzzleY) * tM);
      const mAng = Math.atan2(eAnc.chestY - mAnc.muzzleY, eAnc.sx - mAnc.muzzleX);
      if (Game.mercType === 'act1_rogue') {
        const isFreeze = Game.mercAura === 'freezing_volley';
        const rgbA1 = isFreeze ? '110,205,255' : (Game.mercAura === 'flame_pierce' ? '251,146,60' : '255,204,102');
        this.drawHdrCometTrail(sCtx, eCtx, mAnc.muzzleX, mAnc.muzzleY, mx, my, isSigM ? 9.0 : 6.5, rgbA1);
        this.drawVfxSprite(sCtx, isFreeze ? 'vfx_frozen_orb' : 'vfx_golden_arrow_volley', mx, my, { is8Bit: false, size: isSigM ? 50 : 38, rot: isFreeze ? this.frameSeq * 0.25 : mAng, alpha: 0.96, additive: true });
        if (isSigM && enemies[1]) {
          const e2Anc = this.getUnitAnchors(enemies[1], projPt, false);
          const mx2 = Math.round(mAnc.muzzleX + (e2Anc.sx - mAnc.muzzleX) * tM);
          const my2 = Math.round(mAnc.muzzleY + (e2Anc.chestY - mAnc.muzzleY) * tM);
          this.drawHdrCometTrail(sCtx, eCtx, mAnc.muzzleX, mAnc.muzzleY, mx2, my2, 6.0, rgbA1);
        }
      } else if (Game.mercType === 'act3_ironwolf') {
        if (Game.mercAura !== 'enchant_pack' && Game.mercAura !== 'glacial_ward') {
          this.drawHdrPlasmaBolt(sCtx, eCtx, mAnc.muzzleX, mAnc.muzzleY, eAnc.sx, eAnc.chestY, '96,190,255', '#ffffff', isSigM ? 2 : 1);
          if (isSigM && enemies[1]) {
            const e2Anc = this.getUnitAnchors(enemies[1], projPt, false);
            this.drawHdrPlasmaBolt(sCtx, eCtx, eAnc.sx, eAnc.chestY, e2Anc.sx, e2Anc.chestY, '125,211,252', '#e0f2fe', 1);
          }
        } else {
          const rgbW = Game.mercAura === 'enchant_pack' ? '255,112,48' : '110,210,255';
          this.drawHdrCometTrail(sCtx, eCtx, mAnc.muzzleX, mAnc.muzzleY, mx, my, isSigM ? 10.5 : 7.5, rgbW);
          this.drawVfxSprite(sCtx, Game.mercAura === 'enchant_pack' ? 'vfx_meteor_fireball' : 'vfx_frozen_orb', mx, my, { is8Bit: false, size: isSigM ? 54 : 40, alpha: 0.96, additive: true });
        }
      } else if (Game.mercType === 'act5_barbarian' && mercUnit.prog <= 0.74) {
        const hitX = Math.round(mAnc.muzzleX + (eAnc.sx - mAnc.muzzleX) * 0.78);
        this.drawHdrCometTrail(sCtx, eCtx, mAnc.muzzleX - 10, mAnc.muzzleY - 14, hitX, eAnc.chestY + 8, isSigM ? 11 : 7.5, isSigM ? '251,146,60' : '248,113,113');
        this.drawVfxSprite(sCtx, isSigM ? 'vfx_whirlwind_warcry' : 'vfx_crimson_cleave', hitX, eAnc.chestY, { is8Bit: false, size: isSigM ? 58 : 44, alpha: 0.92, additive: true });
      } else if (Game.mercType === 'act2_desert' && mercUnit.prog <= 0.74) {
        const tipX = Math.round(mAnc.muzzleX + (eAnc.sx - mAnc.muzzleX) * 0.88);
        const lanceRgb = isSigM ? '250,204,21' : '148,216,255';
        this.drawHdrCometTrail(sCtx, eCtx, mAnc.muzzleX - 12, mAnc.muzzleY, tipX, eAnc.chestY, isSigM ? 9.5 : 6.0, lanceRgb);
        if (isSigM) {
          this.drawHdrCometTrail(sCtx, eCtx, mAnc.muzzleX - 8, mAnc.muzzleY - 9, tipX + 6, eAnc.chestY - 9, 6.5, '125,211,252');
          this.drawVfxSprite(sCtx, 'vfx_lightning_javelin', tipX, eAnc.chestY, { is8Bit: false, size: 46, rot: mAng, alpha: 0.90, additive: true });
        }
      }
    }

    this.drawBurstFxLayer(sCtx, projPt, false, true);
    if (eCtx) this.drawBurstFxLayer(eCtx, projPt, false, false);
    this.updateAndDrawHd2dParticles(sCtx, eCtx, w, h);

    if (camShakeX !== 0 || camShakeY !== 0) {
      sCtx.restore();
      if (eCtx) eCtx.restore();
    }
    // 6. 前景建筑剪影与章节微氛围层
    this.drawCultArchitecturalOverlay(sCtx, w, h, 0, false);

    // 7. WebGL GLSL 光学移轴散景 + 局部软膝 HDR Bloom + ACES 冷铁电影级色调映射上屏
    if (sCtx !== ctx && eCtx) {
      this.compositeHd2dToScreen(ctx, bufs.sCvs, bufs.eCvs, w, h);
    } else {
      this.applyCultPostGrading(ctx, w, h, false);
    }

    // 8. 在高分屏原生 DPR 分辨率下绘制 100% 锐利描边的头顶铭牌与跳字（绝不经受景深模糊！）
    for (const pl of uiPlates) {
      this.drawOverheadStatusPlate(ctx, pl.u, pl.cx, pl.topY, pl.sc, false);
    }
    if (typeof ChronicleRuntime !== 'undefined') drawChronicleStageOverlays(ctx, w, h, 'hd2d_diorama');
    this.drawFloatingPops(ctx, w, h);
  },
  _cultColorCache: new Map(),

  // 将现代彩色立体 Emoji 与冷僻字符统一净化为全古典衬线字库 (Cinzel / Garamond / Noto Serif CJK / SimSun / Fusion Pixel) 100% 原生支持的单色哥特符印
  formatCultBattleText(rawText) {
    let t = String(rawText || '').replace(/[\uFE0E\uFE0F]/g, '');
    const sigilMap: [RegExp, string][] = [
      [/⚡|🧪|✧/g, '◇'],
      [/❄️|❄|🛡|◈|❈/g, '◆'],
      [/🗡|🏹|✝|⚔/g, '†'],
      [/⚙|🐾|🐺|💢|🔥|💣|✦/g, '❖'],
      [/💀|☠|☣/g, '‡']
    ];
    for (const [rx, rep] of sigilMap) t = t.replace(rx, rep);
    // 兜底剥离其余补充平面彩色 Emoji，彻底杜绝系统 Apple/Segoe/Noto Color Emoji 跳出高饱和贴纸或方框
    t = t.replace(/[\u{1F300}-\u{1FAFF}]/gu, '❖');
    return t;
  },

  // 低饱和、克制亮度深渊矿物与风化古金属调色器（将高饱和霓虹色淬炼为旧古铜、骨灰羊皮、凝血铁锈、冷钢灰蓝、古铜绿与暗紫晶）
  temperCultTextColor(rawColor, isImportant = false) {
    const key = `${rawColor || ''}_${isImportant ? 1 : 0}`;
    const hit = this._cultColorCache.get(key);
    if (hit) return hit;

    let hex = String(rawColor || '#c2a673').trim();
    const m3 = /^#([0-9a-fA-F]{3})$/.exec(hex);
    if (m3) hex = '#' + m3[1].split('').map(ch => ch + ch).join('');
    const m6 = /^#([0-9a-fA-F]{6})$/.exec(hex);
    let r = 186, g = 160, b = 112;
    if (m6) {
      const n = parseInt(m6[1], 16);
      r = (n >> 16) & 255;
      g = (n >> 8) & 255;
      b = n & 255;
    }
    const rf = r / 255, gf = g / 255, bf = b / 255;
    const max = Math.max(rf, gf, bf), min = Math.min(rf, gf, bf);
    let h = 38, s = 0.22;
    const d = max - min;
    if (d > 0.001) {
      const l0 = (max + min) / 2;
      s = l0 > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rf) h = ((gf - bf) / d + (gf < bf ? 6 : 0)) * 60;
      else if (max === gf) h = ((bf - rf) / d + 2) * 60;
      else h = ((rf - gf) / d + 4) * 60;
    } else {
      // 中性银灰/白统一微偏暖风化骸骨色温，避免冷白现代电子感
      h = 35;
      s = 0.11;
    }

    // 将柠檬荧光黄(50°~66°)向古旧黄铜/暗金(39°~43°)微移，荧光青绿向古铜绿微收
    if (h >= 44 && h <= 68) h = 39 + (h - 44) * 0.22;
    else if (h > 68 && h <= 115) h = 82 + (h - 68) * 0.35;

    // 大幅压降霓虹饱和度（从 75%~98% 压至 15%~34% 风化矿物色域）并克制明度峰值
    const satCap = isImportant ? 0.34 : 0.27;
    const satFloor = d <= 0.03 ? 0.10 : (isImportant ? 0.20 : 0.15);
    const sOut = Math.min(satCap, Math.max(satFloor, s * 0.34));

    const lMid = isImportant ? 0.60 : 0.55;
    const lTop = isImportant ? 0.67 : 0.61;
    const lBot = isImportant ? 0.47 : 0.43;

    const hslToHex = (hh, ss, ll) => {
      const c = (1 - Math.abs(2 * ll - 1)) * ss;
      const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
      const m = ll - c / 2;
      let r1 = 0, g1 = 0, b1 = 0;
      if (hh < 60) { r1 = c; g1 = x; }
      else if (hh < 120) { r1 = x; g1 = c; }
      else if (hh < 180) { g1 = c; b1 = x; }
      else if (hh < 240) { g1 = x; b1 = c; }
      else if (hh < 300) { r1 = x; b1 = c; }
      else { r1 = c; b1 = x; }
      const toH = v => Math.round(Math.max(0, Math.min(255, (v + m) * 255))).toString(16).padStart(2, '0');
      return `#${toH(r1)}${toH(g1)}${toH(b1)}`;
    };

    const res = {
      top: hslToHex(h, Math.min(0.36, sOut * 0.92), lTop),
      mid: hslToHex(h, sOut, lMid),
      bot: hslToHex(h, Math.min(0.38, sOut * 1.08), lBot)
    };
    if (this._cultColorCache.size > 256) this._cultColorCache.clear();
    this._cultColorCache.set(key, res);
    return res;
  },

  // =========================================================================
  // v71 深度精修版：96×120 原生高精 8-Bit 英雄神龛 + 逐像素轮廓流光着色 +
  // fc8_icons 真实像素兵刃圣徽 + 随从/石魔护卫剪影 + 12帧【战姿演武】技能预览
  // =========================================================================
  computeHero8BitPaperDollProfile() {
    const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized)
      ? ChronicleRuntime.getActiveSlot()
      : null;
    const pri = sl ? (sl.primaryMastery || 'storm_sorcery') : getActiveMasteryKey();
    const sec = sl ? (sl.secondaryMastery || 'horadric_arcanist') : 'horadric_arcanist';
    const doc = getActiveDoctrineCode();
    const st = getHeroAggregatedStats();
    const eq = Game.equipped || {};
    const mainW = eq.weapon || null;
    const offW = eq.shield || null;
    const helm = eq.helm || null;
    const armor = eq.armor || null;
    const ring1 = eq.ring || null;
    const ring2 = eq.ring_2 || null;

    // 1. 解析第 1 层基底 8-Bit 像素角色立绘键值与本命演武技能特效
    let spriteKey = pri;
    const brProfPd = sl ? getActiveSlotBranchProfileV4(sl) : null;
    const brChoicePd = resolveEffectiveBranchChoiceV4(sl);
    let formLabel = brProfPd ? brProfPd.combatFeel.formLabelZh : (MASTERY_DEFS[pri] ? MASTERY_DEFS[pri].name : '先驱');
    if (pri === 'primal_druid' && doc === 'B') {
      const isBear = brChoicePd === 'R';
      spriteKey = isBear ? 'druid_werebear' : 'druid_werewolf';
      formLabel = isBear ? '撼地巨熊形态' : (brChoicePd === 'L' ? '猎血狼人形态' : '野性狼人形态');
    } else if (pri === 'primal_druid' && doc === 'C') {
      spriteKey = 'druid_beastmaster_8c';
      formLabel = brProfPd ? brProfPd.combatFeel.formLabelZh : '野兽统御行者';
    } else if (pri === 'shadow_assassin' && doc === 'B') {
      spriteKey = 'assassin_martial_6b';
      if (!brProfPd) formLabel = '凤凰武学宗师';
    } else if (pri === 'valkyrie_ranger' && doc === 'B') {
      spriteKey = 'valkyrie_javazon';
      if (!brProfPd) formLabel = '裂变投掷女武神';
    } else if (pri === 'zealot_penitent' && doc === 'C') {
      spriteKey = 'zealot_colossus_4c';
      if (!brProfPd) formLabel = '破军巨武重装先驱';
    } else if (pri === 'zealot_penitent' && doc === 'B') {
      spriteKey = 'zealot_berserker_2h';
      if (!brProfPd) formLabel = '沸血狂战先驱';
    } else if (pri === 'holy_crusader' && doc === 'B') {
      spriteKey = 'crusader_zeal_sword';
      if (!brProfPd) formLabel = '圣盾裁决骑士';
    }

    const sigVfxMap: Record<string, string> = {
      storm_sorcery: doc === 'B' ? 'vfx_frozen_orb' : 'vfx_lightning_arc',
      necrotic_artifice: doc === 'B' ? 'vfx_poison_corpse_blast' : 'vfx_bone_spear',
      horadric_arcanist: doc === 'B' ? 'vfx_arcane_singularity' : 'vfx_astral_orbit',
      zealot_penitent: doc === 'C' ? 'vfx_colossus_slam' : doc === 'B' ? 'vfx_blood_nova' : 'vfx_whirlwind_warcry',
      holy_crusader: doc === 'B' ? 'vfx_shield_bash' : 'vfx_blessed_hammer',
      shadow_assassin: doc === 'B' ? 'vfx_dragon_kick' : 'vfx_blade_shuriken',
      valkyrie_ranger: doc === 'B' ? (brChoicePd === 'R' ? 'vfx_boomerang_axe' : 'vfx_lightning_javelin') : 'vfx_golden_arrow_volley',
      primal_druid: doc === 'C' ? 'vfx_pack_howl' : doc === 'B' ? 'vfx_feral_claw_rend' : (brChoicePd === 'R' ? 'vfx_volcano_fissure' : 'vfx_primal_tornado')
    };
    const signatureVfxKey = sigVfxMap[pri] || 'vfx_lightning_arc';

    // 2. 解析第 2 层模块化主副手 12 类真实握持与 fc8_icons 真实 8-Bit 装备像素图标
    const mBase = mainW ? BASES[mainW.baseId] : null;
    const oBase = offW ? BASES[offW.baseId] : null;
    let gripId = 'unarmed';
    let gripLabel = '赤手空拳 · 待佩兵刃';
    const isTwoHandLocked = Boolean(mainW && isItemTwoHandedNoOffhand(mainW, pri));
    const isBowQuiverLocked = Boolean(mainW && isItemBowQuiverOnly(mainW) && !offW);

    if (mainW) {
      const mBid = mainW.baseId || '';
      const oBid = offW ? (offW.baseId || '') : '';
      if (CLAW_BASE_IDS.includes(mBid)) {
        gripId = (offW && CLAW_BASE_IDS.includes(oBid)) ? 'dual_claw' : 'single_claw';
        gripLabel = gripId === 'dual_claw' ? '双持暗影刃爪' : '单持暗影刃爪';
      } else if (HAND_XBOW_BASE_IDS.includes(mBid)) {
        gripId = (offW && HAND_XBOW_BASE_IDS.includes(oBid)) ? 'dual_xbow' : 'single_xbow';
        gripLabel = gripId === 'dual_xbow' ? '双持净罪手弩' : '单持审判手弩';
      } else if (isItemBowQuiverOnly(mainW)) {
        const isHeavyXbow = mBid === 'repeater_xbow';
        const hasQuiv = offW && isItemQuiverOffhand(offW);
        gripId = isHeavyXbow ? 'heavy_xbow' : 'bow_quiver';
        gripLabel = isHeavyXbow
          ? (hasQuiv ? '连发重弩 + 裂隙箭袋' : '双手连发重弩')
          : (hasQuiv ? '神弓 + 背负箭袋' : '双手长弓 (待配箭袋)');
      } else if (isTwoHandLocked) {
        const isPole = mBid === 'primal_thunder_halberd' || Boolean(mBase && (mBase.subType === 'polearm' || mBase.subType === 'spear'));
        gripId = isPole ? 'two_hand_pole' : 'two_hand_staff_sword';
        gripLabel = isPole ? '双手太古战戟 · 独占双槽' : '双手长杖/重剑 · 独占双槽';
      } else if (offW && oBase && oBase.slot === 'weapon') {
        gripId = 'dual_blade';
        gripLabel = '双持左右开弓兵刃';
      } else if (mBid.includes('jav') || (mBase && mBase.subType === 'javelin')) {
        gripId = 'jav_shield';
        gripLabel = offW ? '雷霆标枪 + 圣盾' : '单持投掷标枪';
      } else if (mBid.includes('wand') || (mBase && mBase.subType === 'wand') || ['shrunken_head', 'cantor_trophy', 'construct_core_shield'].includes(oBid)) {
        gripId = 'wand_trophy';
        gripLabel = offW ? '死灵骨杖 + 魂匣盾' : '单持死灵骨杖';
      } else if (mBase && (mBase.subType === 'orb' || mBase.subType === 'staff')) {
        gripId = 'orb_caster';
        gripLabel = offW ? '元素法球 + 符文盾' : '元素秘法球';
      } else if (mBid === 'colossus_blade' && !offW) {
        gripId = 'two_hand_greatsword';
        gripLabel = '巨神重剑 · 双手握持';
      } else {
        gripId = offW ? 'mace_palshield' : 'single_blade';
        gripLabel = offW ? '单手兵刃 + 战盾壁垒' : '单手近战兵刃';
      }
    } else if (offW) {
      gripId = isItemQuiverOffhand(offW) ? 'quiver_only' : 'shield_only';
      gripLabel = isItemQuiverOffhand(offW) ? '仅背负箭袋' : '仅持副手盾牌';
    }

    const qBorderColor = (it: any) => {
      if (!it) return '#2d261e';
      if (it.activeRunewordId) return '#f59e0b';
      if (it.quality === 'unique') return '#eab308';
      if (it.quality === 'set') return '#22c55e';
      if (it.quality === 'crafted') return '#f97316';
      if (it.quality === 'rare') return '#facc15';
      if (it.quality === 'magic') return '#60a5fa';
      return '#a8a29e';
    };

    const mainIconKey = mainW ? this.resolveRelicIconKey(mainW, 'weapon') : '';
    const offIconKey = offW ? this.resolveRelicIconKey(offW, 'shield') : (isTwoHandLocked ? mainIconKey : (isBowQuiverLocked ? 'eq_quiver_arrows' : ''));

    // 3. 解析胸甲与头冠逐像素轮廓流光着色方案
    let armorThemeLabel = '粗布猎魔行装';
    let armorTint = '';
    let rimColor = '#9a845a';
    let helmTint = '#a89476';
    if (armor) {
      if (armor.uniqueId === 'uniq_tyrael') { armorThemeLabel = '泰瑞尔神圣天蓝铠'; armorTint = '#38bdf8'; rimColor = '#7dd3fc'; }
      else if (armor.setItemId === 'set_tal_armor') { armorThemeLabel = '塔·拉夏紫金漆甲'; armorTint = '#a855f7'; rimColor = '#d8b4fe'; }
      else if (armor.setItemId === 'set_ik_armor') { armorThemeLabel = '不朽之王黑曜金甲'; armorTint = '#eab308'; rimColor = '#fde047'; }
      else if (armor.setItemId === 'set_trang_armor') { armorThemeLabel = '塔格奥赤血骨铠'; armorTint = '#ef4444'; rimColor = '#fca5a5'; }
      else if (armor.setItemId === 'set_gris_armor') { armorThemeLabel = '格瑞斯华尔德圣白铠'; armorTint = '#e2e8f0'; rimColor = '#ffffff'; }
      else if (armor.setItemId === 'set_nat_armor') { armorThemeLabel = '娜塔亚暗影翠鳞甲'; armorTint = '#10b981'; rimColor = '#6ee7b7'; }
      else if (armor.setItemId === 'set_kulle_robe') { armorThemeLabel = '佐敦·库勒星界法袍'; armorTint = '#6366f1'; rimColor = '#a5b4fc'; }
      else if (armor.activeRunewordId === 'rw_enigma') { armorThemeLabel = '谜团·虚空符文法铠'; armorTint = '#c084fc'; rimColor = '#e879f9'; }
      else if (armor.activeRunewordId === 'rw_fortitude' || armor.activeRunewordId === 'rw_chains_of_honor') { armorThemeLabel = '高阶符语圣铠'; armorTint = '#f59e0b'; rimColor = '#fcd34d'; }
      else if (armor.activeRunewordId) { armorThemeLabel = '符文之语战甲'; armorTint = '#d97706'; rimColor = '#fbbf24'; }
      else if (armor.quality === 'unique') { armorThemeLabel = '暗金传世胸甲'; armorTint = '#cbb474'; rimColor = '#fde68a'; }
      else if (armor.quality === 'set') { armorThemeLabel = '绿装契约战甲'; armorTint = '#22c55e'; rimColor = '#86efac'; }
      else if (armor.quality === 'crafted') { armorThemeLabel = '赫拉迪姆手工橙甲'; armorTint = '#fb923c'; rimColor = '#fdba74'; }
      else if (armor.quality === 'rare') { armorThemeLabel = '亮金铭文胸甲'; armorTint = '#ca8a04'; rimColor = '#fef08a'; }
    }
    if (helm) {
      if (helm.uniqueId === 'uniq_shako') helmTint = '#22c55e';
      else if (helm.uniqueId === 'uniq_griffon') helmTint = '#fde047';
      else if (helm.uniqueId === 'uniq_coa' || helm.uniqueId === 'uniq_wt3_tragoul_crown') helmTint = '#f59e0b';
      else if (helm.quality === 'set') helmTint = '#34d399';
      else if (helm.quality === 'unique' || helm.activeRunewordId) helmTint = '#eab308';
    }

    // 4. 统计全身装备世界石腐化状态与契约护卫
    const allEquipped = [mainW, offW, helm, armor, eq.amulet, ring1, ring2, eq.belt_eq, eq.gloves, eq.boots].filter(Boolean);
    const corruptedCount = allEquipped.filter(it => it.corrupted).length;
    const equippedCount = allEquipped.length;
    const mercSpec = getActiveMercSpec();
    const mercSpriteKey = mercSpec ? mercSpec.id : 'act2_desert';
    const mercShortName = mercSpec ? mercSpec.shortTab : 'A2米山';
    const hasIronGolem = Boolean(sl && sl.ironGolem);
    const actNum = this.getStageDecorAct(null, true);

    // 5. 检测第 3 层「核心神装与毕业里程碑」专属 8-Bit 像素特效列表
    const hasUniq = (uidKey: string) => allEquipped.some(it => it.uniqueId === uidKey);
    const hasSet = (sidKey: string) => allEquipped.some(it => it.setItemId === sidKey);
    const hasRw = (rwKey: string) => allEquipped.some(it => it.activeRunewordId === rwKey);
    const mercW = eq.merc_weapon || null;
    const placedCharms = (typeof Stage6Runtime !== 'undefined' && Array.isArray(Stage6Runtime.placedCharms))
      ? Stage6Runtime.placedCharms
      : [];
    const hasCharmGroup = (grp: string) => placedCharms.some(c => (c.charm && c.charm.uniqueGroup === grp) || c.uniqueGroup === grp);

    const activeRelicFx: Array<{ id: string; slotGroup: string; name: string; badgeCls: string; hex: string; elemMode?: string; desc: string }> = [];

    if (hasUniq('uniq_tyrael')) {
      activeRelicFx.push({
        id: 'fx_tyrael_wings',
        slotGroup: '背部光翼',
        name: '★泰瑞尔圣光羽翼',
        badgeCls: 'bg-sky-950/90 border-sky-400 text-sky-200',
        hex: '#38bdf8',
        desc: 'T0 太古圣物【泰瑞尔的力量】：肩后舒展 6 道三色渐变 8-Bit 大天使圣光触翼'
      });
    }
    if (hasUniq('uniq_wt3_reaper_blade') || hasUniq('uniq_wt3_tragoul_crown') || hasUniq('uniq_wt3_nephalem_ring') || hasCharmGroup('reaper')) {
      activeRelicFx.push({
        id: 'fx_reaper_wings',
        slotGroup: '背部冥翼',
        name: '💀死神夺魂冥翼',
        badgeCls: 'bg-indigo-950/90 border-cyan-400 text-cyan-200',
        hex: '#22d3ee',
        desc: '绝望III巅峰马萨伊尔限定圣物：肩后展开幽青靛紫双层死神骨翼与升腾魂火'
      });
    }
    if (st.hasFullSetAura) {
      const hasRorg = hasUniq('uniq_royal_grandeur');
      activeRelicFx.push({
        id: 'fx_dual_full_set',
        slotGroup: '脚底圣坛',
        name: hasRorg ? '👑2+3华戒双满套圣环' : '👑职业全套金翠共鸣',
        badgeCls: 'bg-emerald-950/90 border-amber-400 text-amber-200',
        hex: '#fbbf24',
        desc: `${st.activeSetSummary || '套装满阶共鸣'}：石座旋转八芒金翠符文阵，头顶悬浮镶翠五尖皇家金冠`
      });
    }
    if (hasUniq('uniq_griffon') || hasRw('rw_infinity') || (mercW && mercW.activeRunewordId === 'rw_infinity')) {
      activeRelicFx.push({
        id: 'fx_griffon_infinity',
        slotGroup: '雷冕法阵',
        name: '⚡格利风·信念破免环',
        badgeCls: 'bg-amber-950/90 border-emerald-400 text-emerald-200',
        hex: '#34d399',
        desc: '格利风之眼 / 无限信念光环：头冠劈落折线金蓝电弧，石座脉冲翠绿信念破免符文方阵'
      });
    }

    let wepElemMode = '';
    let wepFxTitle = '';
    if (hasUniq('uniq_chillstrife_blade') || hasSet('set_inf_blade') || hasUniq('uniq_deaths_fathom') || hasUniq('uniq_azurewrath_sanctuary')) {
      wepElemMode = 'cold'; wepFxTitle = '❄极寒霜刃晶尘';
    } else if (hasUniq('uniq_venomlash_talon') || hasUniq('uniq_deaths_web')) {
      wepElemMode = 'poison'; wepFxTitle = '☣剧毒蚀骨毒泡';
    } else if (hasUniq('uniq_oathfire_greatsword') || hasRw('rw_phoenix') || hasRw('rw_hand_of_justice')) {
      wepElemMode = 'fire'; wepFxTitle = '🔥炎誓熔火余烬';
    } else if (hasUniq('uniq_ultos_stormmaul') || hasSet('set_warder_halberd') || hasUniq('uniq_titans_revenge') || hasRw('rw_crescent_moon')) {
      wepElemMode = 'light'; wepFxTitle = '⚡原初雷霆电芒';
    } else if (hasUniq('uniq_dagallon_purifier') || hasSet('set_purifier_xbow1') || hasUniq('uniq_bloodsigil_codex') || hasUniq('uniq_windforce') || hasUniq('uniq_doom_repeater')) {
      wepElemMode = 'arcane'; wepFxTitle = '✦圣焰秘仪流光';
    } else if (hasRw('rw_grief') || hasRw('rw_breath_of_the_dying') || hasRw('rw_last_wish')) {
      wepElemMode = 'grief'; wepFxTitle = '⚔悔恨翠焰锋芒';
    }
    if (wepElemMode) {
      const colMap: Record<string, string> = { cold: '#7dd3fc', poison: '#4ade80', fire: '#fb923c', light: '#fde047', arcane: '#e879f9', grief: '#34d399' };
      activeRelicFx.push({
        id: 'fx_elem_conversion_weapon',
        slotGroup: '兵刃流光',
        name: wepFxTitle,
        badgeCls: 'bg-stone-900/95 border-amber-500/70 text-amber-100',
        hex: colMap[wepElemMode] || '#fde047',
        elemMode: wepElemMode,
        desc: '核心专武 / 跨系转伤引擎：主战兵刃圣徽与身侧锋芒持续升腾元素晶粒流光'
      });
    }

    if (hasRw('rw_enigma')) {
      activeRelicFx.push({
        id: 'fx_enigma_phase',
        slotGroup: '虚空折跃',
        name: '🔮谜团相位残像',
        badgeCls: 'bg-purple-950/90 border-purple-400 text-purple-200',
        hex: '#c084fc',
        desc: '传世符语【谜团 (Enigma)】：身畔浮现紫影相位残像与漂浮乔·伊司·贝符文星屑'
      });
    }
    if (hasUniq('uniq_thornwall_bastion') || hasSet('set_warlord_shield') || hasSet('set_warlord_gloves')) {
      activeRelicFx.push({
        id: 'fx_rata_orbit',
        slotGroup: '环绕圣盾',
        name: '🛡RATA荆棘浮游盾',
        badgeCls: 'bg-yellow-950/90 border-yellow-400 text-yellow-200',
        hex: '#facc15',
        desc: '铁壁战领 RATA 反伤流核心：两枚 8-Bit 金色十字荆棘圣盾沿前后立体椭圆轨道环绕护主'
      });
    } else if (hasRw('rw_mosaic') || (pri === 'shadow_assassin' && (hasSet('set_nat_claw') || gripId === 'dual_claw'))) {
      activeRelicFx.push({
        id: 'fx_mosaic_orbs',
        slotGroup: '武学聚气',
        name: '☯三球武学星环',
        badgeCls: 'bg-fuchsia-950/90 border-pink-400 text-pink-200',
        hex: '#f472b6',
        desc: '马赛克 / 双爪武学刺客核心：冰、火、电三枚双色像素武学球沿前后立体轨道高速旋绕'
      });
    }
    if (hasCharmGroup('anni') && hasCharmGroup('torch')) {
      activeRelicFx.push({
        id: 'fx_anni_torch_trinity',
        slotGroup: '双圣火坛',
        name: '🔥毁灭·火炬双圣火',
        badgeCls: 'bg-red-950/90 border-orange-400 text-orange-200',
        hex: '#f97316',
        desc: '10×4 矩阵同时激活【毁灭】与【地狱火炬】：神龛祭坛左右燃起三色跳动红门圣火盆'
      });
    }

    return {
      heroName: sl ? sl.heroName : '尚未创建角色',
      level: sl ? (sl.level || 1) : 1,
      pri,
      sec,
      doc,
      actNum,
      spriteKey,
      signatureVfxKey,
      formLabel,
      gripId,
      gripLabel,
      activeSetNum: Game.activeWeaponSet === 2 ? 'II 套副战' : 'I 套主战',
      armorThemeLabel,
      armorTint,
      rimColor,
      helmTint,
      hasHelm: Boolean(helm),
      hasArmor: Boolean(armor),
      hasMainWeapon: Boolean(mainW),
      hasOffhand: Boolean(offW),
      isTwoHandLocked,
      isBowQuiverLocked,
      mainIconKey,
      offIconKey,
      mainBorderCol: qBorderColor(mainW),
      offBorderCol: offW ? qBorderColor(offW) : (isTwoHandLocked ? '#92400e' : '#2d261e'),
      mercSpriteKey,
      mercShortName,
      hasIronGolem,
      equippedCount,
      corruptedCount,
      activeRelicFx
    };
  },

  drawHero8BitPaperDollToCanvas(cvs: any, prof: any, frameStep = 0) {
    if (!cvs || typeof cvs.getContext !== 'function') return false;
    const ctx = cvs.getContext('2d');
    if (!ctx) return false;
    const cw = cvs.width || 192;
    const ch = cvs.height || 240;
    // v71 升级至 96×120 原生高精细整数像素网格（角色页 192×240 恰好 2.0× 无损整数倍点对点放大，彻底告别方块粗糙感！）
    const GW = 96;
    const GH = 120;
    const sx = cw / GW;
    const sy = ch / GH;
    const px = (gx: number, gy: number, gw: number, gh: number, col: string, alpha = 1) => {
      if (gw <= 0 || gh <= 0) return;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = col;
      const x0 = Math.round(gx * sx);
      const y0 = Math.round(gy * sy);
      const x1 = Math.round((gx + gw) * sx);
      const y1 = Math.round((gy + gh) * sy);
      ctx.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
    };

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cw, ch);

    const f4 = Math.abs(frameStep) % 4;
    const f8 = Math.abs(frameStep) % 8;
    const f12 = Math.abs(frameStep) % 12;
    const actFrames = this.paperDollActionFrames || 0;
    const isAttacking = actFrames > 0;
    const lungeX = isAttacking ? (actFrames > 8 ? -2 : (actFrames > 3 ? 4 : 1)) : 0;
    const bobY = isAttacking ? (actFrames > 4 && actFrames <= 8 ? -2 : 0) : ((f4 === 1 || f4 === 2) ? -1 : 0);
    const hlId = this.highlightedRelicFxId || '';
    const fxAlpha = (id: string, base = 1.0) => (!hlId ? base : (hlId === id ? Math.min(1, base * 1.18) : base * 0.25));
    const hasFx = (id: string) => prof.activeRelicFx.some((f: any) => f.id === id);

    // ==================== LAYER 0: 8-Bit 哥特圣殿石拱窗 + 当前章节真实 8-Bit 场景远景 ====================
    px(0, 0, GW, GH, '#070605');
    px(3, 3, GW - 6, GH - 6, '#110e0b');

    // 嵌入当前章节 fc8_stages 真实 8-Bit 像素场景作为石拱窗远景（带暗角沉浸压暗）
    const stages = this.imgCache.fc8_stages;
    const active = stages[this.getActiveStageKey(null, true)];
    const stageImg = imageReady(active) ? active : stages[this.getActiveSceneActNum()];
    if (stageImg && stageImg.complete && stageImg.naturalWidth > 0) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.drawImage(stageImg, Math.round(7 * sx), Math.round(10 * sy), Math.round(82 * sx), Math.round(86 * sy));
      ctx.restore();
    } else {
      for (let by = 12; by < 92; by += 8) {
        px(8, by, GW - 16, 1, '#1a1511');
        px((by % 16 === 0 ? 24 : 40), by, 1, 8, '#17130f');
      }
    }

    // 哥特双柱拱顶石框与壁挂铁艺火炬
    px(4, 10, 4, 92, '#221c16');
    px(GW - 8, 10, 4, 92, '#221c16');
    px(5, 10, 1, 92, '#3a3025');
    px(GW - 6, 10, 1, 92, '#3a3025');
    // 顶部尖拱阶梯石楣
    px(8, 5, GW - 16, 3, '#2b231b');
    px(14, 3, GW - 28, 2, '#3d3125');
    px(8, 8, 6, 3, '#241d16');
    px(GW - 14, 8, 6, 3, '#241d16');

    // 左右石柱壁挂 8-Bit 烛炬火光
    const torchFlicker = (f4 % 2 === 0) ? 1 : 0;
    for (const tx of [11, GW - 14]) {
      px(tx, 26, 3, 5, '#44372a');
      px(tx, 23 - torchFlicker, 3, 3, '#ea580c', 0.9);
      px(tx + 1, 22 - ((f4 + 1) % 2), 1, 2, '#fef08a', 0.95);
      px(tx - 4, 18, 11, 14, '#f59e0b', 0.08 + torchFlicker * 0.03);
    }

    // 多层斜切黑曜石符文祭坛底座 (y = 95..114)
    px(12, 102, 72, 9, '#1e1914');
    px(16, 97, 64, 5, '#2d251d');
    px(20, 95, 56, 2, '#473a2c');
    px(22, 95, 52, 1, '#7a6348');
    // 祭坛石刻暗金铭文点
    for (let rx = 24; rx <= 70; rx += 8) {
      px(rx, 100, 2, 2, prof.corruptedCount >= 2 ? '#c084fc' : '#6e573b', 0.75);
    }
    px(9, 111, 78, 4, '#13100d');

    // ==================== LAYER 1: 契约随从 & 钢铁石魔后景护卫像素立绘 ====================
    if (this.paperDollShowMerc !== false && this.imgCache && this.imgCache.fc8_units) {
      const mSp = this.imgCache.fc8_units[prof.mercSpriteKey];
      if (mSp && mSp.img && mSp.img.complete && mSp.img.naturalWidth > 0) {
        const mH = Math.round(45 * sy);
        const mW = Math.max(Math.round(18 * sx), Math.round(mH * (mSp.w / Math.max(1, mSp.h))));
        ctx.save();
        ctx.globalAlpha = 0.46;
        ctx.drawImage(mSp.img, Math.round(25 * sx) - Math.round(mW / 2), Math.round((95 + (f4 === 2 ? -1 : 0)) * sy) - mH, mW, mH);
        ctx.restore();
      }
      if (prof.hasIronGolem) {
        const gSp = this.imgCache.fc8_units.iron_golem;
        if (gSp && gSp.img && gSp.img.complete && gSp.img.naturalWidth > 0) {
          const gH = Math.round(44 * sy);
          const gW = Math.max(Math.round(18 * sx), Math.round(gH * (gSp.w / Math.max(1, gSp.h))));
          ctx.save();
          ctx.globalAlpha = 0.50;
          ctx.drawImage(gSp.img, Math.round(72 * sx) - Math.round(gW / 2), Math.round(95 * sy) - gH, gW, gH);
          ctx.restore();
        }
      }
    }

    // ==================== LAYER 2: 石座圣环、后景环绕轨道与多色阶像素光翼 ====================
    if (hasFx('fx_anni_torch_trinity')) {
      const a = fxAlpha('fx_anni_torch_trinity', 0.96);
      for (const bx of [13, 77]) {
        px(bx, 92, 6, 4, '#4a3221', a);
        px(bx + 1, 91, 4, 1, '#9a3412', a);
        px(bx + 1, 87 - (f4 % 2), 4, 4, '#dc2626', a);
        px(bx + 2, 85 - ((f4 + 1) % 2), 2, 4, '#f97316', a);
        px(bx + 2, 84 - (f4 % 2), 1, 2, '#fef08a', a);
      }
    }
    if (hasFx('fx_griffon_infinity')) {
      const a = fxAlpha('fx_griffon_infinity', 0.90);
      const exp = f4 % 2;
      px(20 - exp, 96, 56 + exp * 2, 1, '#10b981', a);
      px(24 - exp, 99, 48 + exp * 2, 1, '#34d399', a * 0.85);
      px(20 - exp, 96, 2, 3, '#a7f3d0', a);
      px(74 + exp, 96, 2, 3, '#a7f3d0', a);
    }
    if (hasFx('fx_dual_full_set')) {
      const a = fxAlpha('fx_dual_full_set', 0.96);
      px(21, 95, 54, 1, '#fbbf24', a);
      px(25, 98, 46, 1, '#34d399', a);
      // 8-Bit 旋转符文刻度点
      for (let k = 0; k < 4; k++) {
        const ang = ((f12 / 12) + k * 0.25) * Math.PI * 2;
        const rx = Math.round(48 + Math.cos(ang) * 23);
        const ry = Math.round(96 + Math.sin(ang) * 2);
        px(rx, ry, 2, 2, k % 2 === 0 ? '#fef08a' : '#6ee7b7', a);
      }
    }

    // 立体椭圆轨道【后半圈】(sin(ang) < 0 在角色躯干后方穿过，营造真实 3D 环绕纵深！)
    const drawOrbitEntities = (frontPass: boolean) => {
      if (hasFx('fx_rata_orbit')) {
        const a = fxAlpha('fx_rata_orbit', 0.95);
        for (let k = 0; k < 2; k++) {
          const ang = (f12 / 12) * Math.PI * 2 + k * Math.PI;
          const isFront = Math.sin(ang) >= 0;
          if (isFront !== frontPass) continue;
          const ox = Math.round(48 + lungeX + Math.cos(ang) * 24);
          const oy = Math.round(60 + bobY + Math.sin(ang) * 7);
          px(ox - 2, oy - 3, 5, 6, '#ca8a04', a);
          px(ox - 1, oy - 2, 3, 4, '#fef08a', a);
          px(ox, oy - 2, 1, 4, '#ffffff', a);
        }
      } else if (hasFx('fx_mosaic_orbs')) {
        const a = fxAlpha('fx_mosaic_orbs', 0.96);
        const orbOuter = ['#0284c7', '#ea580c', '#eab308'];
        const orbCore = ['#bae6fd', '#fed7aa', '#fef9c3'];
        for (let k = 0; k < 3; k++) {
          const ang = (f12 / 12) * Math.PI * 2 + (k * Math.PI * 2) / 3;
          const isFront = Math.sin(ang) >= 0;
          if (isFront !== frontPass) continue;
          const ox = Math.round(48 + lungeX + Math.cos(ang) * 23);
          const oy = Math.round(58 + bobY + Math.sin(ang) * 7);
          px(ox - 1, oy - 1, 4, 4, orbOuter[k], a);
          px(ox, oy, 2, 2, orbCore[k], a);
        }
      }
    };
    drawOrbitEntities(false);

    // 背部三色阶精细像素羽翼：泰瑞尔大天使圣光触翼 / 绝望III马萨伊尔死神夺魂冥翼
    if (hasFx('fx_tyrael_wings') || hasFx('fx_reaper_wings')) {
      const isReaper = hasFx('fx_reaper_wings') && (!hasFx('fx_tyrael_wings') || hlId === 'fx_reaper_wings');
      const wid = isReaper ? 'fx_reaper_wings' : 'fx_tyrael_wings';
      const a = fxAlpha(wid, 0.94);
      const cBase = isReaper ? '#312e81' : '#0369a1';
      const cMid  = isReaper ? '#06b6d4' : '#38bdf8';
      const cTip  = isReaper ? '#cffafe' : '#f0f9ff';
      const flap = (f4 === 1 || f4 === 2) ? -1 : 1;
      for (const side of [-1, 1]) {
        const shoulderX = 48 + lungeX + side * 6;
        for (let wingRow = 0; wingRow < 4; wingRow++) {
          const baseY = 40 + wingRow * 6 + bobY;
          const span = 8 - wingRow;
          for (let s = 1; s <= span; s++) {
            const wx = shoulderX + side * (s * 3);
            const arch = Math.round(-s * (2.2 - wingRow * 0.45) + (s >= span - 1 ? flap : 0));
            const wy = baseY + arch;
            const col = s <= 2 ? cBase : (s <= span - 2 ? cMid : cTip);
            px(wx, wy, 3, 2, col, a * (0.96 - s * 0.06));
            if (s === span && (f8 + wingRow) % 3 === 0) {
              px(wx + side * 2, wy - 2, 1, 1, cTip, a * 0.85);
            }
          }
        }
      }
    }

    // ==================== LAYER 3: 原生高精 fc8_units 英雄立绘 + 逐像素轮廓流光与战甲釉彩 ====================
    const sp = (prof.spriteKey && this.imgCache && this.imgCache.fc8_units)
      ? this.imgCache.fc8_units[prof.spriteKey]
      : null;
    const hasDecodedSprite = Boolean(sp && sp.img && sp.img.complete && sp.img.naturalWidth > 0);
    const heroFootY = 95 + bobY;
    const heroDrawH = Math.round(70 * sy);
    const heroDrawW = hasDecodedSprite
      ? Math.max(Math.round(38 * sx), Math.round(heroDrawH * (sp.w / Math.max(1, sp.h))))
      : Math.round(38 * sx);
    const heroCenterX = Math.round((48 + lungeX) * sx);

    // 脚底接地像素投影
    px(35 + lungeX, 94, 26, 3, '#050403', 0.72);

    // 谜团虚空相位紫影残像（或演武突进残影）
    if (hasFx('fx_enigma_phase') || isAttacking) {
      const a = isAttacking ? 0.52 : fxAlpha('fx_enigma_phase', 0.46);
      const ghostShift = isAttacking ? -6 : (f8 < 4 ? -7 : 7);
      if (hasDecodedSprite) {
        ctx.save();
        ctx.globalAlpha = a * 0.62;
        ctx.drawImage(sp.img, heroCenterX - Math.round(heroDrawW / 2) + Math.round(ghostShift * sx), Math.round(heroFootY * sy) - heroDrawH, heroDrawW, heroDrawH);
        ctx.restore();
      }
      if (hasFx('fx_enigma_phase')) {
        // 漂浮乔·伊司·贝符文紫金微粒
        for (let rk = 0; rk < 3; rk++) {
          const rx = 30 + ((f12 * 3 + rk * 13) % 36);
          const ry = 34 + ((f8 * 4 + rk * 11) % 44);
          px(rx, ry, 2, 2, rk === 0 ? '#e879f9' : '#c084fc', a);
        }
      }
    }

    // 使用离屏像素缓冲实现真正的「贴合角色像素轮廓的 1px 战甲流光描边 + 套装色盘浸染」（彻底消灭悬空粗糙色块！）
    ctx.globalAlpha = 1;
    if (hasDecodedSprite) {
      if (!this._paperDollOffCvs && typeof document !== 'undefined') {
        const oc = document.createElement('canvas');
        oc.width = 256;
        oc.height = 256;
        this._paperDollOffCvs = oc;
      }
      const offCvs = this._paperDollOffCvs;
      const offCtx = offCvs && typeof offCvs.getContext === 'function' ? offCvs.getContext('2d') : null;
      const dx0 = heroCenterX - Math.round(heroDrawW / 2);
      const dy0 = Math.round(heroFootY * sy) - heroDrawH;

      // 3A. 1px 整数像素轮廓边缘光（映射穿戴胸甲色盘或终局圣物辉光）
      if (offCtx && (prof.armorTint || prof.corruptedCount > 0)) {
        const bw = Math.min(240, heroDrawW + 8);
        const bh = Math.min(240, heroDrawH + 8);
        offCtx.save();
        offCtx.imageSmoothingEnabled = false;
        offCtx.clearRect(0, 0, bw, bh);
        offCtx.drawImage(sp.img, 4, 4, heroDrawW, heroDrawH);
        offCtx.globalCompositeOperation = 'source-in';
        offCtx.fillStyle = prof.corruptedCount >= 3 ? '#e879f9' : (prof.rimColor || '#fde68a');
        offCtx.fillRect(0, 0, bw, bh);
        offCtx.restore();

        const pxStepX = Math.max(1, Math.round(sx));
        const pxStepY = Math.max(1, Math.round(sy));
        ctx.save();
        ctx.globalAlpha = prof.armorTint ? 0.58 : 0.36;
        ctx.drawImage(offCvs, 0, 0, bw, bh, dx0 - pxStepX - 4, dy0 - 4, bw, bh);
        ctx.drawImage(offCvs, 0, 0, bw, bh, dx0 + pxStepX - 4, dy0 - 4, bw, bh);
        ctx.drawImage(offCvs, 0, 0, bw, bh, dx0 - 4, dy0 - pxStepY - 4, bw, bh);
        ctx.restore();
      }

      // 3B. 绘制 100% 锐利原生像素英雄本体
      ctx.drawImage(sp.img, dx0, dy0, heroDrawW, heroDrawH);

      // 3C. 穿戴标志性套装/暗金/符语胸甲时，沿真实非透明像素叠一层克制的 18% 战甲色盘光泽
      if (offCtx && prof.armorTint) {
        const bw = Math.min(240, heroDrawW + 4);
        const bh = Math.min(240, heroDrawH + 4);
        offCtx.save();
        offCtx.imageSmoothingEnabled = false;
        offCtx.clearRect(0, 0, bw, bh);
        offCtx.drawImage(sp.img, 0, 0, heroDrawW, heroDrawH);
        offCtx.globalCompositeOperation = 'source-in';
        offCtx.fillStyle = prof.armorTint;
        offCtx.fillRect(0, 0, heroDrawW, heroDrawH);
        offCtx.restore();

        ctx.save();
        ctx.globalAlpha = 0.17;
        ctx.drawImage(offCvs, 0, 0, heroDrawW, heroDrawH, dx0, dy0, heroDrawW, heroDrawH);
        ctx.restore();
      }
    } else {
      // 无头 E2E 环境精细 16 色 8-Bit 像素重甲骑士回退立绘
      const hy = 30 + bobY;
      const hx = 48 + lungeX;
      // 披风后摆
      px(hx - 11, hy + 14, 22, 36, '#3b1d1a');
      px(hx - 9, hy + 16, 18, 34, '#5c2822');
      // 头盔与面甲十字缝
      px(hx - 6, hy, 12, 11, prof.helmTint || '#d6be96');
      px(hx - 4, hy + 4, 8, 2, '#141210');
      px(hx - 1, hy + 4, 2, 6, '#141210');
      // 胸甲与肩铠
      px(hx - 12, hy + 11, 6, 7, prof.rimColor || '#cbb474');
      px(hx + 6, hy + 11, 6, 7, prof.rimColor || '#cbb474');
      px(hx - 8, hy + 12, 16, 20, prof.armorTint || '#78716c');
      px(hx - 5, hy + 15, 10, 12, '#a8a29e', 0.45);
      // 腰带与战裙
      px(hx - 8, hy + 31, 16, 3, '#92400e');
      px(hx - 2, hy + 31, 4, 3, '#fbbf24');
      // 护胫与战靴
      px(hx - 7, hy + 34, 5, 22, '#57534e');
      px(hx + 2, hy + 34, 5, 22, '#57534e');
      px(hx - 8, hy + 56, 6, 5, '#292524');
      px(hx + 2, hy + 56, 6, 5, '#292524');
    }

    // ==================== LAYER 4: 左右悬浮真实 fc8_icons 8-Bit 主副手兵刃圣徽框 ====================
    const drawArmamentCrest = (gx: number, gy: number, iconKey: string, borderCol: string, isOccupied: boolean, is2hGhost = false, isQuiverHint = false) => {
      // 双层斜角像素纹章底框 (20×20)
      px(gx, gy, 20, 20, '#090807', 0.92);
      px(gx, gy, 20, 1, borderCol, 0.95);
      px(gx, gy + 19, 20, 1, borderCol, 0.95);
      px(gx, gy, 1, 20, borderCol, 0.95);
      px(gx + 19, gy, 1, 20, borderCol, 0.95);
      px(gx + 1, gy + 1, 18, 18, '#161310', 0.88);

      const icImg = (iconKey && this.imgCache && this.imgCache.fc8_icons) ? this.imgCache.fc8_icons[iconKey] : null;
      if (icImg && icImg.complete && icImg.naturalWidth > 0 && (isOccupied || is2hGhost || isQuiverHint)) {
        ctx.save();
        ctx.globalAlpha = is2hGhost ? 0.35 : (isQuiverHint ? 0.25 : 0.98);
        ctx.drawImage(icImg, Math.round((gx + 2) * sx), Math.round((gy + 2) * sy), Math.round(16 * sx), Math.round(16 * sy));
        ctx.restore();
      } else if (isOccupied || is2hGhost) {
        // 无头环境精细像素剑盾小徽记
        px(gx + 8, gy + 4, 4, 12, is2hGhost ? '#78716c' : borderCol, is2hGhost ? 0.45 : 0.95);
        px(gx + 5, gy + 11, 10, 2, '#fde047', is2hGhost ? 0.4 : 0.9);
      } else {
        // 空槽十字虚线暗纹
        px(gx + 9, gy + 6, 2, 8, '#302922', 0.8);
        px(gx + 6, gy + 9, 8, 2, '#302922', 0.8);
      }
      if (is2hGhost) {
        // 双手武器独占副手金色锁印点缀
        px(gx + 13, gy + 13, 5, 5, '#78350f', 0.95);
        px(gx + 14, gy + 14, 3, 3, '#fbbf24', 0.98);
      }
    };

    // 左下【主手兵刃圣徽】 & 右下【副手护盾/箭袋/双持圣徽】
    const crestBob = (f4 === 1 || f4 === 2) ? 0 : 1;
    drawArmamentCrest(4, 71 + crestBob, prof.mainIconKey, prof.mainBorderCol, prof.hasMainWeapon, false, false);
    drawArmamentCrest(72, 71 + crestBob, prof.offIconKey, prof.offBorderCol, prof.hasOffhand, prof.isTwoHandLocked, prof.isBowQuiverLocked);

    // ==================== LAYER 5: 前景核心神装流光、立体轨道前半圈与 12帧【战姿演武】技能迸发 ====================
    const wepFx = prof.activeRelicFx.find((f: any) => f.id === 'fx_elem_conversion_weapon');
    if (wepFx) {
      const a = fxAlpha('fx_elem_conversion_weapon', 0.96);
      // 主手圣徽框与角色武器侧同步升腾多颗元素晶粒
      for (let p = 0; p < 3; p++) {
        const py = 69 - ((f12 * 2 + p * 7) % 18);
        const pxLeft = 9 + ((p * 5 + f4) % 10);
        px(pxLeft, py, 2, 2, wepFx.hex, a * (0.95 - p * 0.2));
        const bodySideX = 33 + lungeX - (p % 2) * 3;
        const bodySideY = 58 - ((f12 * 3 + p * 9) % 24) + bobY;
        px(bodySideX, bodySideY, 2, 2, p === 0 ? '#ffffff' : wepFx.hex, a * 0.9);
      }
    }

    if (hasFx('fx_griffon_infinity')) {
      const a = fxAlpha('fx_griffon_infinity', 0.96);
      const lx = 41 + lungeX + ((f8 * 2) % 12);
      const ly = 18 + bobY;
      // 折线 8-Bit 雷冕电弧
      px(lx, ly, 2, 2, '#fef08a', a);
      px(lx + 2, ly + 2, 2, 2, '#38bdf8', a);
      px(lx, ly + 4, 2, 2, '#fde047', a);
    }

    if (hasFx('fx_dual_full_set')) {
      const a = fxAlpha('fx_dual_full_set', 0.98);
      const cy = 14 + (f4 % 2 === 0 ? 0 : -1) + bobY;
      const cx0 = 42 + lungeX;
      // 精细 5 尖像素皇冠 + 祖母绿宝石芯
      px(cx0, cy + 4, 12, 2, '#d97706', a);
      px(cx0 + 1, cy + 3, 10, 1, '#fbbf24', a);
      px(cx0, cy + 1, 2, 3, '#fef08a', a);
      px(cx0 + 5, cy, 2, 4, '#fef08a', a);
      px(cx0 + 10, cy + 1, 2, 3, '#fef08a', a);
      px(cx0 + 5, cy + 4, 2, 1, '#10b981', a);
    }

    // 立体椭圆轨道【前半圈】(在英雄身前掠过！)
    drawOrbitEntities(true);

    // 12 帧【🗡 战姿演武】本命 8-Bit 技能特效爆发预览
    if (isAttacking) {
      const vfxDrawn = this.drawVfxSprite(
        ctx,
        prof.signatureVfxKey || 'vfx_lightning_arc',
        Math.round((62 + (12 - actFrames) * 1.4) * sx),
        Math.round((54 + bobY) * sy),
        { is8Bit: true, size: Math.round(42 * sx), alpha: Math.min(1, actFrames / 5) }
      );
      if (!vfxDrawn) {
        // 纯像素斩击刀芒弧回退
        const arcX = 62 + (12 - actFrames);
        px(arcX, 38 + bobY, 3, 22, '#fef08a', 0.92);
        px(arcX + 3, 42 + bobY, 2, 14, '#38bdf8', 0.85);
      }
    }

    // 腐化圣物暗红星火微粒（穿戴世界石腐化装备时点亮右上角绯红裂隙星芒）
    if (prof.corruptedCount > 0 && f8 % 2 === 0) {
      px(82, 14, 2, 2, '#ef4444', 0.9);
      px(83, 13, 1, 4, '#fca5a5', 0.85);
    }

    // 悬停某枚异象芯片单独聚光时绘制四角金框准星
    if (hlId) {
      px(4, 4, 8, 1, '#fbbf24', 0.98);
      px(4, 4, 1, 8, '#fbbf24', 0.98);
      px(GW - 12, 4, 8, 1, '#fbbf24', 0.98);
      px(GW - 5, 4, 1, 8, '#fbbf24', 0.98);
      px(4, GH - 5, 8, 1, '#fbbf24', 0.98);
      px(4, GH - 12, 1, 8, '#fbbf24', 0.98);
      px(GW - 12, GH - 5, 8, 1, '#fbbf24', 0.98);
      px(GW - 5, GH - 12, 1, 8, '#fbbf24', 0.98);
    }

    // 双层像素外框封边
    px(0, 0, GW, 1, '#57452e');
    px(0, GH - 1, GW, 1, '#57452e');
    px(0, 0, 1, GH, '#57452e');
    px(GW - 1, 0, 1, GH, '#57452e');

    ctx.restore();
    return true;
  },

  renderHero8BitPaperDollCanvases(frameStepOverride?: number) {
    if (typeof document === 'undefined') return null;
    const charCvs = document.getElementById('charHero8BitShrineCanvas');
    const invCvs = document.getElementById('invHero8BitPaperDollCanvas');
    if (!charCvs && !invCvs) return null;
    const prof = this.computeHero8BitPaperDollProfile();
    const fStep = typeof frameStepOverride === 'number' ? frameStepOverride : (this._paperDollFrameTick || 0);
    if (charCvs) this.drawHero8BitPaperDollToCanvas(charCvs, prof, fStep);
    if (invCvs) this.drawHero8BitPaperDollToCanvas(invCvs, prof, fStep);
    return prof;
  },

  drawFloatingPops(ctx, w, h) {
    const is8Bit = (this.tier === 'fc_8bit');
    const slotBuckets = new Map();
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    this.pops = this.pops.filter(p => {
      if (!p._snapped) {
        const resolved = this.resolveLiveTargetCoord(p.x, p.lane);
        p.x = resolved.x;
        p.lane = resolved.lane;
        p.maxTtl = p.maxTtl || p.ttl || 26;
        p.cleanText = this.formatCultBattleText(p.text);
        p._snapped = true;
      }
      const txt = p.cleanText || this.formatCultBattleText(p.text);
      const pt = this.projectStagePoint(w, h, p.x, p.lane, is8Bit);
      const bKey = `${Math.round(p.x)}_${p.lane}`;
      const stackIdx = slotBuckets.get(bKey) || 0;
      slotBuckets.set(bKey, stackIdx + 1);

      const age = Math.max(0, (p.maxTtl || 26) - p.ttl);
      const lifeFrac = p.ttl / Math.max(1, p.maxTtl || 26);
      const headBaseOffset = is8Bit ? 68 : 96;
      const rise = Math.round(age * (is8Bit ? 0.85 : 0.96));
      const sx = Math.round(pt.sx);
      const sy = Math.max(15, Math.round(pt.sy - headBaseOffset - rise - stackIdx * (is8Bit ? 14 : 16)));
      const isImportant = Boolean(p.big) || /!|暴击|终结|破免|BREAK|尸爆|处决|泄压|LEVEL/.test(txt);
      const hasCJK = /[\u4e00-\u9fff]/.test(txt);
      const baseAlpha = isImportant ? 0.93 : 0.86;
      const fadeIn = age < 2 ? 0.72 + age * 0.14 : 1.0;
      const fadeOut = lifeFrac < 0.28 ? Math.max(0, lifeFrac / 0.28) : 1.0;
      const pal = this.temperCultTextColor(p.color || '#c2a673', isImportant);

      ctx.globalAlpha = baseAlpha * fadeIn * fadeOut;
      if (is8Bit) {
        // FC 8-Bit：纯数字/拉丁使用 8px/10px Press Start 2P 经典街机像素体；汉字严格锁定 12px 常规点阵宋体网格 + 深铁黑硬边 + 风化低饱和矿物色
        if (!hasCJK && /^[\x20-\x7E]+$/.test(txt)) {
          ctx.font = `400 ${isImportant ? 10 : 8}px "Press Start 2P", "Fusion Pixel 12px Monospaced SC", "SimSun", monospace`;
        } else {
          ctx.font = '400 12px "Fusion Pixel 12px Proportional SC", "Fusion Pixel 12px Monospaced SC", "SimSun", "NSimSun", "Songti SC", "Noto Serif CJK SC", serif';
        }
        ctx.fillStyle = '#080706';
        ctx.fillText(txt, sx - 1, sy);
        ctx.fillText(txt, sx + 1, sy);
        ctx.fillText(txt, sx, sy - 1);
        ctx.fillText(txt, sx, sy + 1);
        ctx.fillText(txt, sx + 1, sy + 1);
        ctx.fillStyle = pal.mid;
        ctx.fillText(txt, sx, sy);
      } else {
        // HD-2D：罗马石刻碑文衬线 (Cinzel / EB Garamond) + 古籍刻本宋体 (Noto Serif SC / Songti SC) + 上浅下暗风化金属凿刻渐变
        const fontSize = hasCJK ? (isImportant ? 14 : 12.5) : (isImportant ? 15 : 13.5);
        ctx.font = `${isImportant ? 700 : 600} ${fontSize}px "Cinzel", "EB Garamond", "Cormorant Garamond", "Palatino Linotype", "Book Antiqua", Georgia, "Noto Serif CJK SC", "Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", "SimSun", serif`;
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        // 1px 碑刻下沉底影
        ctx.fillStyle = 'rgba(4, 3, 2, 0.72)';
        ctx.fillText(txt, sx, sy + 1.2);
        // 暖黑曜石凿刻描边（摒弃死黑粗卡通边）
        ctx.lineWidth = isImportant ? 2.8 : 2.3;
        ctx.strokeStyle = 'rgba(11, 8, 6, 0.90)';
        ctx.strokeText(txt, sx, sy);
        // 纵向双色阶风化古铜/骨灰碑刻渐变填充（彻底消除高饱和荧光刺眼感）
        const grad = ctx.createLinearGradient(sx, sy - fontSize * 0.52, sx, sy + fontSize * 0.52);
        grad.addColorStop(0, pal.top);
        grad.addColorStop(0.55, pal.mid);
        grad.addColorStop(1, pal.bot);
        ctx.fillStyle = grad;
        ctx.fillText(txt, sx, sy);
      }
      p.ttl -= 1;
      return p.ttl > 0;
    });
    ctx.restore();
  }
};

// Attach back-compat delegate methods onto ChronicleRuntime & Stage7Runtime for external callers/tests
ChronicleRuntime.drawStageOverlays = function(ctx: CanvasRenderingContext2D, w: number, h: number, mode: string) {
  return ChronicleStageOverlayRenderer.drawStageOverlays.call(ChronicleRuntime, ctx, w, h, mode);
};
Stage7Runtime.drawUberAndAffixOverlays = function(ctx: CanvasRenderingContext2D, w: number, h: number, mode: string) {
  return PandemoniumStageOverlayRenderer.drawUberAndAffixOverlays.call(Stage7Runtime, ctx, w, h, mode);
};
