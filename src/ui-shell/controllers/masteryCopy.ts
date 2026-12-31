import type { ClassIdV4, MasteryIdV4, KeystoneTemplateKindV4, TransmutationChannelSpecV4 } from '../../core-sim/v4/contracts';
import { ELEMENT_LABELS_ZH_V41 as elements } from './v41ItemFormatterZh';

export const triggerText: Record<KeystoneTemplateKindV4, string> = {
  Count: '累计使用 3 次技能后可追加伤害。一次技能多次命中只算一次',
  Cooldown: '冷却结束后，使用技能可追加伤害，不用特意攒次数',
  ActualPaid: '起手实际消耗累计达到 24 点后可追加伤害并获得护盾。免费施放不计入',
  Upkeep: '有持续区域或飞行中的攻击时，配合光环、护盾或同伴等效果，可定期追加伤害并获得护盾',
  Transform: '冷却结束后，使用技能可追加伤害，不要求角色变身',
  Unit: '使用技能时可让同伴追击。需要有能作战的野兽、亡灵或随从',
  DefenseReaction: '格挡、招架、闪避或护盾破裂时可反击。护甲越高，反击越强',
};

const CASTER_CLASSES: readonly ClassIdV4[] = ['c1_elementalist', 'c2_necromancer', 'c3_astromancer'];

// 对应 directedKeystoneRuntime 中优先于通用效果结算的职业搭配（注意勿含带空格的「 · 」以保持56组分隔统计）。
export function pairEffect(primary: ClassIdV4, secondary: MasteryIdV4, template: KeystoneTemplateKindV4): string {
  const isCaster = CASTER_CLASSES.includes(primary);
  if (isCaster && (secondary === '4A' || secondary === '4C'))
    return `主攻多蓄力 0.2 秒换取${secondary === '4C' ? '巨力崩解 1.42 倍' : '双刃蓄爆 1.24 倍'}高倍率，在场亡灵同步协击`;
  if (isCaster && secondary === '7A')
    return '冷却结束后，主攻施法同步激发风矢穿透齐射追加伤害';
  if (isCaster && (secondary === '5A' || secondary === '5B'))
    return '每 1 秒自动绽放圣光奉献脉冲伤害并为自身补充神圣护盾';
  if (isCaster && secondary === '6A')
    return '冷却结束后，主攻命中立即在目标脚下引爆暗影陷阱追加爆发伤害';
  if (isCaster && secondary === '2B' && primary !== 'c2_necromancer')
    return '冷却结束后，法术命中向周围扩散凋零疫云，持续造成剧毒伤害';
  if (primary === 'c4_bloodsworn' && secondary === '2A') return '冷却结束后，使用技能可获得骨盾，适合近身作战';
  if (secondary === '7B') {
    if (primary === 'c8_druid') return '使用技能可把持续效果移到目标附近，持续时间不重置。没有持续效果时追加物理伤害';
    if (primary === 'c3_astromancer' || primary === 'c6_assassin') return '引力坍缩、凤凰武学可把持续效果移到目标附近，持续时间不重置。星轨运转、机关诡术则追加伤害';
    if (primary !== 'c1_elementalist') return '使用技能可把持续效果移到目标附近，不延长持续时间。场上没有持续效果时无法移动';
  }
  if (primary === 'c7_ranger' && secondary === '8A') return '冷却结束后，使用技能可对目标追加物理风压伤害';
  if (primary === 'c8_druid' && (secondary === '1A' || secondary === '1B'))
    return `冷却结束后，使用技能可让同伴追加${secondary === '1A' ? '闪电' : '火焰'}伤害。没有同伴时由角色追加伤害`;
  return triggerText[template];
}

export function channelText(c: TransmutationChannelSpecV4, invested?: number): string {
  if (c.kind !== 'stage3_conversion' || !c.fromElements?.length || !c.toElements?.length) {
    return c.label.replace('→', '提升').replace('点伤', '附加伤害').replace('施速', '施法速度').replace('攻速', '攻击速度').replace('合法', '部分技能的').replace('实付后', '消耗资源后的').replace('质量', '效果');
  }
  const cap = (c.maxConversionAt15 ?? 0.6) * 100;
  const percent = (n: number) => `${Number((cap * n / 15).toFixed(2))}%`;
  const value = invested == null ? `最高 ${percent(15)}` : `当前 ${percent(invested)}${invested < 15 ? `，再投 1 点 ${percent(invested + 1)}` : '（已满）'}`;
  const toText = c.toElements.map((e) => elements[e]).join('+');
  const fromText = c.toElements.length === 2
    ? `异系均分双转${toText}（本系互转另一半）`
    : `${c.fromElements.map((e) => elements[e]).join('/')}伤害转为${toText}伤害`;
  const isToPhys = c.toElements.includes('phys') && c.toElements.length === 1;
  const rider = c.channelId.startsWith('4c_t_') && isToPhys
    ? '，附带碎甲'
    : c.channelId.startsWith('4b_t_') && isToPhys
      ? '，附带沸血流血与汲取'
      : c.channelId.startsWith('7b_t_') && isToPhys
        ? '，附带破甲弹片'
        : c.channelId.startsWith('5b_t_') && isToPhys
          ? '，附带圣盾护佑'
          : c.channelId === '7a_t_all_to_cold'
            ? '，寒冰箭纯冰定位，联动冰穿与冻伤；需转物理可选裂变投掷[破甲猎矢]'
            : '';
  return `${fromText}（${value}${rider}）`;
}
