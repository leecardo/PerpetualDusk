import { showToast } from './hudAndViewsController';

export async function exportWholeArchiveV42(): Promise<string> {
  try {
    const bridge = (globalThis as any).PerpetualDuskV41;
    if (!bridge?.exportBundleArchive) throw new Error('双库整档尚未就绪，请等待存档加载');
    return await bridge.exportBundleArchive();
  } catch (error) {
    showToast(error instanceof Error ? error.message : '双库整档导出失败', 'error');
    return '';
  }
}

export async function importWholeArchiveV42(raw: string): Promise<boolean> {
  try {
    const bridge = (globalThis as any).PerpetualDuskV41;
    if (!bridge?.importBundleArchive) throw new Error('双库整档尚未就绪，请等待存档加载');
    return await bridge.importBundleArchive(raw);
  } catch (error) {
    showToast(error instanceof Error ? error.message : '双库整档导入失败，请重新加载后核对', 'error');
    return false;
  }
}
