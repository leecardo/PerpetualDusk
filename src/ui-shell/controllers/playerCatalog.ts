import { ALL_18_UNIQUE_FACET_JEWELS_V41, ALL_24_GEMS_V41, ALL_24_RUNES_V41, ALL_RELIC_DEFINITIONS_V41, ALL_36_RUNEWORDS_V41, ALL_AFFIX_FAMILIES_V43, formatGrantedTriggerSummaryLineZhV48, getEndgameCatalogEntryByIdV41, queryCodexEntriesV41, resolveSearchAliasTermsV47 } from '../../core-sim';
import { formatPayloadLinesZhV41 } from './v41ItemFormatterZh';
import { extractCatalogEntryTriggersV48 } from './v48TriggerInspectAndContribUi';

export function dropText(source: string) {
  return source.replace(/第([1-5](?:-[1-5])?)章/g, '第 $1 幕').replace(/固定高权掉落|高权/g, '（较易获得）')
    .replace(/与全域套装池|与(?:全域)?(?:世界)?掉落/g, '，其他地区也有机会获得')
    .replace('全域', '各地').replace('苦痛', '折磨');
}

export function searchText(text: string) {
  return text.trim().toLowerCase().replace(/法力|蓝量/g, '魔力').replace(/回蓝|魔力回复/g, '魔力恢复')
    .replace(/吸血/g, '生命偷取').replace(/吸蓝/g, '魔力偷取').replace(/副修|辅修|副职(业)?/g, '副专精')
    .replace(/硬核/g, '专家').replace(/攻速/g, '攻击速度').replace(/转伤/g, '伤害转化')
    .replace(/弹道速度|飞行速度/g, '投射物速度').replace(/毒跳提速|跳伤加速|毒伤加速/g, '毒跳速度')
    .replace(/持续异常强度|流血强度|异常幅度/g, '异常强度')
    .replace(/失活|未生效|不生效/g, '没生效').replace(/无法出征/g, '不能出征')
    .replace(/圣物袋/g, '圣物匣').replace(/boss/g, '首领').replace(/符语/g, '符文之语');
}

// 与装备详情共用实际属性；旧描述仍可作为检索词，但不再展示给玩家。
export function playerCatalog(filter: Parameters<typeof queryCodexEntriesV41>[0]) {
  const queryTerms = resolveSearchAliasTermsV47(filter.keyword ?? '').map(searchText).filter(Boolean);
  return queryCodexEntriesV41({ ...filter, keyword: '' }).flatMap(row => {
    const item = getEndgameCatalogEntryByIdV41(row.entryId);
    let summaryText = row.summaryText;
    if (item) {
      const baseLines = formatPayloadLinesZhV41(item.mechanismPayload, { omitGrantedTriggerLine: true });
      const trigLines = extractCatalogEntryTriggersV48(item).map((x) => formatGrantedTriggerSummaryLineZhV48(x.spec));
      summaryText = `${[...baseLines, ...trigLines].join(' · ')}｜获取：${dropText(item.acquisitionSource)}`;
    }
    if (row.section === 'affix') {
      const affix = ALL_AFFIX_FAMILIES_V43.find(a => a.affixId === row.entryId)!;
      const t1Preview = formatPayloadLinesZhV41(affix.buildPayload(affix.tierRanges[0][0])).join(' · ');
      const t5Preview = formatPayloadLinesZhV41(affix.buildPayload(affix.tierRanges[4][1])).join(' · ');
      summaryText += t1Preview === t5Preview
        ? `。效果示例：${t1Preview}`
        : `。效果区间：T5 [${t1Preview}] ～ T1 [${t5Preview}]`;
    }
    if (row.section === 'runeword') {
      const word = ALL_36_RUNEWORDS_V41.find(w => w.runewordId === row.entryId)!;
      summaryText = summaryText.replace(/R\d{2}/g, id => ALL_24_RUNES_V41.find(r => r.runeId === id)?.label ?? id);
      summaryText += `。效果示例：${formatPayloadLinesZhV41(word.buildPayload(word.rollableRange.min)).join(' · ')}`;
    }
    if (row.section === 'relic' || row.section === 'facet') {
      const def = row.section === 'relic'
        ? ALL_RELIC_DEFINITIONS_V41.find(r => r.relicDefId === row.entryId)
        : ALL_18_UNIQUE_FACET_JEWELS_V41.find(f => f.facetDefId === row.entryId);
      if (def) summaryText += ` ${formatPayloadLinesZhV41(def.payload).join(' · ')}`;
    }
    if (row.section === 'gem' || row.section === 'rune') {
      const def = row.section === 'gem'
        ? ALL_24_GEMS_V41.find(g => g.gemId === row.entryId)
        : ALL_24_RUNES_V41.find(r => r.runeId === row.entryId);
      if (def) {
        const hosts = { W_weapon: '武器', S_caster: '法器', B_shield: '盾', K_boot: '靴', A_armor_jewelry: '护甲/首饰' };
        for (const key of Object.keys(hosts) as (keyof typeof hosts)[]) {
          const lines = formatPayloadLinesZhV41(def.byHost[key]);
          if (lines.length) summaryText += `｜${hosts[key]}：${lines.join(' · ')}`;
        }
      }
    }
    if (queryTerms.length > 0) {
      const secZh = row.section === 'runeword' ? '符文之语' : '';
      const hay = searchText(`${row.entryId} ${secZh} ${row.title} ${row.subtitle} ${row.summaryText} ${summaryText}`);
      if (!queryTerms.some((kw) => hay.includes(kw))) return [];
    }
    return [{ ...row, summaryText }];
  });
}
