/**
 * 微缩战术舞台空间几何判定与插值工具（12 x 3 纵深战线）
 * 同时服务于：纯文字方位语义描述、FC 8-Bit 像素碰撞/弹道、HD-2D 三维舞台坐标映射
 */

import type {
  SkillGeometryKind,
  StageLane,
  StagePosition,
  UnitRenderSnapshot,
} from './render_protocol.ts';

export const STAGE_MIN_X = 0.5;
export const STAGE_MAX_X = 11.5;

/** 战线间等效横向距离折算系数（用于圆环新星与连锁闪电欧氏距离计算） */
const LANE_METRIC_WEIGHT = 1.45;

/** 计算两个舞台坐标间的战术欧氏距离 */
export function stageDistance(a: StagePosition, b: StagePosition): number {
  const dx = a.x - b.x;
  const dy = (a.lane - b.lane) * LANE_METRIC_WEIGHT;
  return Math.hypot(dx, dy);
}

/** 在两个逻辑帧快照之间对舞台坐标做线性插值（供 60/144Hz 图形渲染器消除 25fps 卡顿感） */
export function lerpStagePosition(
  prev: StagePosition,
  curr: StagePosition,
  alpha: number
): { x: number; laneFloat: number } {
  const t = Math.max(0, Math.min(1, alpha));
  return {
    x: prev.x + (curr.x - prev.x) * t,
    laneFloat: prev.lane + (curr.lane - prev.lane) * t,
  };
}

/** 将空间坐标翻译为纯文字模式下的暗黑战术方位标签 */
export function describePositionInText(pos: StagePosition, team: 'ally' | 'enemy'): string {
  const laneLabel = pos.lane === 0 ? '上翼' : pos.lane === 1 ? '中轴' : '下翼';
  if (team === 'ally') {
    const depth = pos.x >= 4.0 ? '前排顶线' : '后排咏唱位';
    return `${depth}·${laneLabel}`;
  }
  const depth = pos.x <= 6.8 ? '压境前锋' : '深处后阵';
  return `${depth}·${laneLabel}`;
}

/**
 * 根据技能空间几何拓扑筛选受击目标序列：
 * - melee_front: 自动被敌方最靠前的单位（如顶在前排的佣兵米山）卡位拦截
 * - pierce_line: 贯穿主目标所在战线（lane）上的所有敌军
 * - chain_bounce: 从主目标出发按舞台距离贪心弹跳至最多 maxTargets 个未命中邻居
 * - ring_nova: 命中以 originPos 为圆心、radius 半径内的所有敌军
 */
export function resolveGeometryTargets(
  geometry: SkillGeometryKind,
  originPos: StagePosition,
  candidates: UnitRenderSnapshot[],
  primaryTargetUid?: string,
  options: { maxBounceCount?: number; novaRadius?: number } = {}
): UnitRenderSnapshot[] {
  const alive = candidates.filter((u) => u.alive && u.hp > 0);
  if (alive.length === 0) return [];

  const byClosest = [...alive].sort((a, b) => stageDistance(originPos, a.pos) - stageDistance(originPos, b.pos));
  const primary = alive.find((u) => u.uid === primaryTargetUid) ?? byClosest[0];

  switch (geometry) {
    case 'melee_front': {
      // 近战优先攻击离自身 X 轴最近的前排单位（体现米山前排肉盾卡位价值！）
      return [byClosest[0]];
    }
    case 'single': {
      return [primary];
    }
    case 'pierce_line': {
      const targetLane: StageLane = primary.pos.lane;
      const inLane = alive
        .filter((u) => u.pos.lane === targetLane)
        .sort((a, b) => Math.abs(a.pos.x - originPos.x) - Math.abs(b.pos.x - originPos.x));
      return inLane.length > 0 ? inLane : [primary];
    }
    case 'ring_nova': {
      const r = options.novaRadius ?? 3.8;
      return alive.filter((u) => stageDistance(originPos, u.pos) <= r);
    }
    case 'ground_zone': {
      const r = options.novaRadius ?? 2.6;
      return alive.filter((u) => stageDistance(primary.pos, u.pos) <= r);
    }
    case 'chain_bounce': {
      const maxJumps = Math.max(1, options.maxBounceCount ?? 4);
      const hitOrder: UnitRenderSnapshot[] = [primary];
      const visited = new Set<string>([primary.uid]);
      let cursorPos = primary.pos;

      while (hitOrder.length < maxJumps) {
        let nearest: UnitRenderSnapshot | undefined;
        let bestDist = Infinity;
        for (const cand of alive) {
          if (visited.has(cand.uid)) continue;
          const d = stageDistance(cursorPos, cand.pos);
          if (d <= 4.8 && d < bestDist) {
            bestDist = d;
            nearest = cand;
          }
        }
        if (!nearest) break;
        hitOrder.push(nearest);
        visited.add(nearest.uid);
        cursorPos = nearest.pos;
      }
      return hitOrder;
    }
  }
}
