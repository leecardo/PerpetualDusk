/**
 * PerpetualDusk 无头核心（Headless Core）与多态渲染层（Text / FC 8-Bit / HD-2D）通信契约
 * 铁律：本文件及 src/core/、src/engine/ 下严禁依赖任何浏览器 DOM / Canvas / WebGL API
 */

import type { DamageElement } from '../engine/d2_combat_gambit_engine.ts';
import type { ItemQuality } from '../engine/d2_loot_engine.ts';

/** 三条纵深战线（0=上路后翼, 1=中路主轴, 2=下路侧翼；在 HD-2D 中直接映射为 Z 轴景深平面） */
export type StageLane = 0 | 1 | 2;

/** 微缩战术舞台坐标（x 范围 [0.0, 12.0]：友方驻留 1.2~5.2，敌方驻留 6.2~10.8） */
export interface StagePosition {
  x: number;
  lane: StageLane;
}

/**
 * 动作四相位状态机（严格对齐暗黑2原版帧轴与图形精灵切片需求）：
 * - idle: 待命呼吸帧
 * - windup: 起手蓄力前摇（未达 ActionFrame，此时触发 FHR 硬直将被打断！）
 * - active: 抵达 ActionFrame 出手瞬间（触发弹道发射/近战判定与 HD-2D 点光源峰值）
 * - recovery: 出手后摇收招帧
 * - hit_stun: FHR 受击硬直后仰帧
 */
export type ActionPhase = 'idle' | 'windup' | 'active' | 'recovery' | 'hit_stun';

/** 技能空间几何拓扑（替代笼统的 aoe_all，支撑走位、肉盾卡位与图形弹道渲染） */
export type SkillGeometryKind =
  | 'single'        // 单体锁定
  | 'melee_front'   // 近战前排接触（优先被前排佣兵/召唤物拦截）
  | 'pierce_line'   // 沿当前战线（lane）直线贯穿
  | 'chain_bounce'  // 按舞台欧氏距离向最近未命中目标连续折线弹跳
  | 'ring_nova'     // 以施法者为中心半径 R 的圆环新星
  | 'ground_zone';  // 地面持续区域（火墙/毒雾/暴风雪）

/** 飞行投射物或电弧快照（供 8-Bit / HD-2D 绘制平滑飞行轨迹与动态移动点光源） */
export interface ProjectileSnapshot {
  id: string;
  assetKey: string;
  element: DamageElement;
  geometry: SkillGeometryKind;
  fromPos: StagePosition;
  toPos: StagePosition;
  /** 归一化飞行进度 [0, 1] */
  progress01: number;
  /** 连锁弹跳当前跳数（0 为首跳） */
  chainIndex: number;
}

/** 地面持续法术区域快照 */
export interface GroundZoneSnapshot {
  id: string;
  assetKey: string;
  element: DamageElement;
  center: StagePosition;
  radius: number;
  remainingTicks: number;
}

/** 单个战斗单位的纯数据渲染快照 */
export interface UnitRenderSnapshot {
  uid: string;
  name: string;
  assetKey: string;
  team: 'ally' | 'enemy';
  facing: 'right' | 'left';
  isHero: boolean;
  isMercenary: boolean;
  isElite: boolean;
  isBoss: boolean;
  level: number;
  pos: StagePosition;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  alive: boolean;
  phase: ActionPhase;
  activeSkillName: string;
  /** 当前动作总耗时帧数与已推进帧数 */
  elapsedFrames: number;
  actionFrame: number;
  totalFrames: number;
  /** 当前动作归一化进度 [0, 1] */
  animProgress01: number;
  /** 闪电有效抗性与破免状态（供文字徽章与 HD-2D 破防光环渲染） */
  rawLightningResist: number;
  effectiveLightningResist: number;
  isLightningImmune: boolean;
  immunityBroken: boolean;
  activeAuraKey?: string;
  activeCurseKey?: string;
}

/** 战场地面亡骸实体快照（供死灵尸爆/骨桩折射、苦修战后挖尸及 8-Bit/HD-2D 地面骷髅渲染） */
export interface CorpseRenderSnapshot {
  id: string;
  monsterName: string;
  pos: StagePosition;
  isElite: boolean;
  /** 是否已被苦修【圣物搜刮】翻找过 */
  horked: boolean;
  /** 是否因【骸骨避雷针】蜕变立为导电骨桩 */
  isLightningPylon: boolean;
}

/** 当前 70/30 双专精构建与异构资源读数快照 */
export interface DualMasteryHudSnapshot {
  primaryId: string;
  primaryName: string;
  secondaryId: string;
  secondaryName: string;
  archetypeTitle: string;
  transmuterName: string;
  resourceKind: 'arcane_mana' | 'corpse_and_golem' | 'arcane_heat' | 'penance_fury';
  resourceLabel: string;
  resourceCurrent: number;
  resourceMax: number;
  isOverclocked: boolean;
  corpseCount: number;
  ironGolemItemName?: string;
}

/** 单帧不可变世界快照（由无头逻辑核每 40ms 生成一次） */
export interface WorldSnapshot {
  tick: number;
  timeSec: number;
  biomeAssetKey: string;
  zoneName: string;
  areaLevel: number;
  isTerrorZone: boolean;
  dps: number;
  units: UnitRenderSnapshot[];
  projectiles: ProjectileSnapshot[];
  groundZones: GroundZoneSnapshot[];
  corpses: CorpseRenderSnapshot[];
  dualMastery?: DualMasteryHudSnapshot;
}

/**
 * 非阻塞剧场演出提示（PresentationCue）：
 * 专为 8-Bit / 《八方旅人》HD-2D 准备的镜头、光影与顿帧钩子，绝不阻塞后台 25fps 逻辑时钟！
 */
export interface PresentationCue {
  cueType:
    | 'octopath_break_flash' // 破除免疫瞬间：八方旅人式背景压暗 + 高饱和破防聚光环 + 相机微震
    | 'heavy_hitstop'        // 压碎性打击/暴击：局部精灵顿帧白闪
    | 'unique_beam'          // 暗金/高号符文落地：金色/橙色通天光柱
    | 'boss_presence';       // 魔神或奈非天幻影降临：暗红雾气与低频震动
  focusPos: StagePosition;
  intensity: number;
  /** 建议仅表现层维持的视觉余晖毫秒数（不影响逻辑核 stepTick） */
  visualDurationMs: number;
  label?: string;
}

/** 结构化领域事件流（由无头核产出，各渲染器按需订阅消费） */
export type SimulationEvent =
  | { type: 'SKILL_WINDUP'; tick: number; actorUid: string; actorName: string; skillName: string; totalFrames: number; actionFrame: number }
  | { type: 'SKILL_RELEASE'; tick: number; actorUid: string; actorName: string; skillName: string; geometry: SkillGeometryKind; element: DamageElement }
  | { type: 'DAMAGE_APPLIED'; tick: number; attackerUid: string; targetUid: string; targetName: string; targetPos: StagePosition; amount: number; element: DamageElement; isCrushingBlow: boolean }
  | { type: 'IMMUNITY_BROKEN'; tick: number; targetUid: string; targetName: string; targetPos: StagePosition; rawRes: number; brokenRes: number; sourceLabel: string }
  | { type: 'HIT_RECOVERY_INTERRUPT'; tick: number; victimUid: string; victimName: string; victimPos: StagePosition; fhrFrames: number; interruptedSkill: string }
  | { type: 'GAMBIT_TRIGGERED'; tick: number; actorName: string; ruleLabel: string }
  | { type: 'UNIT_KILLED'; tick: number; victimUid: string; victimName: string; victimPos: StagePosition; isElite: boolean; isBoss: boolean }
  | { type: 'LOOT_DROPPED'; tick: number; itemName: string; quality: ItemQuality; isRune: boolean; dropPos: StagePosition; lp?: number; sockets?: number }
  | { type: 'IRON_GOLEM_FORGED'; tick: number; consumedItemName: string; auraLabel: string; golemHp: number; pos: StagePosition }
  | { type: 'ARCANE_HEAT_DISCHARGE'; tick: number; heatReleased: number; compressedDelayTicks: number; skillName: string }
  | { type: 'CORPSE_HORKED_DOUBLE_TC'; tick: number; corpseName: string; bonusLootName: string; triggeredExplosion: boolean; pos: StagePosition }
  | { type: 'TRANSMUTER_TRIGGERED'; tick: number; transmuterName: string; summary: string; pos: StagePosition }
  | { type: 'PRESENTATION_CUE'; tick: number; cue: PresentationCue };

/** 三代视觉渲染层级枚举 */
export type VisualThemeTier = 'text_gothic' | 'fc_8bit' | 'hd2d_diorama';

/** 单个语义资产在不同视觉主题下的外挂资源描述 */
export interface ThemeAssetEntry {
  assetKey: string;
  displayName: string;
  /** 纯文字模式配置：哥特符号与色值 */
  text: {
    glyph: string;
    colorHex: string;
    roleTag: string;
  };
  /** FC 8-Bit 模式配置：NES 色盘主副色与 8x8 像素位图行掩码 */
  fc8Bit: {
    primaryHex: string;
    secondaryHex: string;
    accentHex: string;
    spriteRows8x8: number[];
    scale: number;
  };
  /** 八方旅人 HD-2D 模式配置：纸片人立牌尺寸、点光源色温与受光法线强度 */
  hd2d: {
    billboardHeightUnits: number;
    tintHex: string;
    emissiveHex?: string;
    pointLightRadius?: number;
    pointLightIntensity?: number;
    castLongShadow: boolean;
  };
}

export interface VisualAssetManifest {
  tier: VisualThemeTier;
  entries: Record<string, ThemeAssetEntry>;
  stageStyle: {
    skyTopHex: string;
    skyBottomHex: string;
    floorStoneHex: string;
    bokehParticleHex: string;
    tiltDegrees: number;
    dofBlurStrength: number;
  };
}

/**
 * 统一渲染适配器接口（IRenderAdapter）
 * 无论是纯文字 DOM、FC 8-Bit Canvas 还是 Three.js/WebGL HD-2D 渲染器，均只实现这 5 个生命周期方法
 */
export interface IRenderAdapter {
  readonly tier: VisualThemeTier;
  readonly displayName: string;
  /** 挂载至宿主容器（在 Node 无头测试中 container 可传 null） */
  mount(container: unknown | null, manifest: VisualAssetManifest): void;
  /** 接收每个逻辑 Tick 产出的结构化事件流（跳字、音效、战报、八方破防聚光等） */
  onSimulationEvents(events: SimulationEvent[], snapshot: WorldSnapshot): void;
  /**
   * 高刷渲染帧回调（60Hz/144Hz）：
   * 利用 prevSnapshot、currSnapshot 与 alpha in [0, 1) 对空间位置和弹道做丝滑插值
   */
  renderFrame(prevSnapshot: WorldSnapshot, currSnapshot: WorldSnapshot, alpha: number): void;
  /** 卸载并释放画布/事件句柄，确保热切换零内存泄漏 */
  unmount(): void;
}
