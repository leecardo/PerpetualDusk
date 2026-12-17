import { ALL_24_RUNES_V41, ALL_36_RUNEWORDS_V41, ALL_64_AFFIX_FAMILIES_V41, getEndgameCatalogEntryByIdV41, queryCodexEntriesV41 } from '../../core-sim';
import { formatPayloadLinesZhV41 } from './v41ItemFormatterZh';

export function dropText(source: string) {
  return source.replace(/第([1-5](?:-[1-5])?)章/g, '第 $1 幕').replace(/固定高权掉落|高权/g, '（较易获得）')
    .replace(/与全域套装池|与(?:全域)?(?:世界)?掉落/g, '，其他地区也有机会获得')
    .replace('全域', '各地').replace('苦痛', '折磨');
}

export function searchText(text: string) {
  return text.trim().toLowerCase().replace(/法力|蓝量/g, '魔力').replace(/回蓝|魔力回复/g, '魔力恢复')
    .replace(/吸血/g, '生命偷取').replace(/吸蓝/g, '魔力偷取').replace(/副修|辅修|副职(业)?/g, '副专精')
    .replace(/硬核/g, '专家').replace(/攻速/g, '攻击速度').replace(/转伤/g, '伤害转化')
    .replace(/失活|未生效|不生效/g, '没生效').replace(/无法出征/g, '不能出征')
    .replace(/圣物袋/g, '圣物匣').replace(/boss/g, '首领').replace(/符语/g, '符文之语');
}

// 与装备详情共用实际属性；旧描述仍可作为检索词，但不再展示给玩家。
export function playerCatalog(filter: Parameters<typeof queryCodexEntriesV41>[0]) {
  const keyword = searchText(filter.keyword ?? '');
  return queryCodexEntriesV41({ ...filter, keyword: '' }).flatMap(row => {
    const item = getEndgameCatalogEntryByIdV41(row.entryId);
    let summaryText = row.summaryText;
    if (item) summaryText = `${formatPayloadLinesZhV41(item.mechanismPayload).join(' · ')}｜获取：${dropText(item.acquisitionSource)}`;
    if (row.section === 'affix') {
      const affix = ALL_64_AFFIX_FAMILIES_V41.find(a => a.affixId === row.entryId)!;
      summaryText += `。效果示例：${formatPayloadLinesZhV41(affix.buildPayload(affix.tierRanges[0][0])).join(' · ')}`;
    }
    if (row.section === 'runeword') {
      const word = ALL_36_RUNEWORDS_V41.find(w => w.runewordId === row.entryId)!;
      summaryText = summaryText.replace(/R\d{2}/g, id => ALL_24_RUNES_V41.find(r => r.runeId === id)?.label ?? id);
      summaryText += `。效果示例：${formatPayloadLinesZhV41(word.buildPayload(word.rollableRange.min)).join(' · ')}`;
    }
    if (keyword && !searchText(`${row.entryId} ${row.title} ${row.subtitle} ${row.summaryText} ${summaryText}`).includes(keyword)) return [];
    return [{ ...row, summaryText }];
  });
}
