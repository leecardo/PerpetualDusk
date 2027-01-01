import { showToast } from './hudAndViewsController';

export function formatArchiveImportErrorForPlayerV49(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (/取消/.test(raw)) return '已取消导入，当前存档未改动。';
  if (/QuotaExceeded|quota|空间|容量|ENOSPC|storage.*full/i.test(raw)) {
    return '设备可用存储空间不足，备份未能写入；请清理浏览器或磁盘空间后再试。';
  }
  if (/不同记录|冲突|合并|CONFLICT/i.test(raw)) {
    return '本地已有不同的存档记录，为保护现有进度、待领奖励与专家模式状态，已拒绝覆盖；原存档未改动。';
  }
  if (/另一窗口|租约|活跃页面|无有效/i.test(raw)) {
    return '游戏正在另一窗口运行，请回到原窗口或切换至当前窗口后再导入。';
  }
  if (/PD-CHRONICLE|格式|版本|SCHEMA|校验|摘要|CRC|SHA|JSON|base64|atob|SyntaxError|InvalidCharacter/i.test(raw)) {
    return '备份码格式不支持或内容不完整，原存档未改动；请确认复制了完整的 PD-CHRONICLE-V41-BUNDLE- 备份码。';
  }
  return '完整存档备份导入未完成，原存档未改动；请核对备份码与窗口状态后再试。';
}

export async function exportWholeArchiveV42(): Promise<string> {
  try {
    const bridge = (globalThis as any).PerpetualDuskV41;
    if (!bridge?.exportBundleArchive) throw new Error('完整存档备份尚未就绪，请等待存档加载完成');
    return await bridge.exportBundleArchive();
  } catch (error) {
    const raw = error instanceof Error ? error.message : '';
    const msg = /另一窗口|租约|活跃页面/.test(raw)
      ? '游戏正在另一窗口运行，请回到原窗口导出备份。'
      : '完整存档备份导出未完成，请确认当前窗口可正常保存后再试。';
    showToast(msg, 'error');
    return '';
  }
}

export async function importWholeArchiveV42(raw: string): Promise<boolean> {
  try {
    const bridge = (globalThis as any).PerpetualDuskV41;
    if (!bridge?.importBundleArchive) throw new Error('完整存档备份尚未就绪，请等待存档加载完成');
    return await bridge.importBundleArchive(raw);
  } catch (error) {
    showToast(formatArchiveImportErrorForPlayerV49(error), 'error');
    return false;
  }
}
