/**
 * PerpetualDusk v23 — Three-Theme Full-UI Synchronized Skin & Open-Source Commercial Typography Matrix
 * All fonts are 100% open-source commercial-safe (SIL OFL 1.1 / MIT):
 * - text_gothic: Cinzel + Noto Serif SC (900 Heavy) titles; Sarasa Mono SC / Noto Sans SC + JetBrains Mono affixes
 * - fc_8bit: Press Start 2P + Fusion Pixel 12px (strict 12px / 24px integer scaling) + NES double-line stepped border
 * - hd2d_diorama: Cormorant Garamond + LXGW WenKai Bold titles; Noto Serif SC Medium warm parchment + milestone typewriter
 */

export type UiThemeTier = 'text_gothic' | 'fc_8bit' | 'hd2d_diorama';

export interface ThemeTypographySpec {
  id: UiThemeTier;
  displayName: string;
  license: 'SIL OFL 1.1';
  titleFontStack: string;
  bodyFontStack: string;
  affixFontStack: string;
  minAffixPx: number;
  affixLineHeight: number;
  tabularNums: true;
  milestoneTypewriter: boolean;
}

export const TRI_THEME_TYPOGRAPHY_MATRIX: Record<UiThemeTier, ThemeTypographySpec> = {
  text_gothic: {
    id: 'text_gothic',
    displayName: '纯文字哥特',
    license: 'SIL OFL 1.1',
    titleFontStack: '"Cinzel", "Noto Serif SC", "Source Han Serif SC", serif',
    bodyFontStack: '"Sarasa Mono SC", "Sarasa Gothic SC", "Noto Sans Mono CJK SC", "Noto Sans SC", sans-serif',
    affixFontStack: '"JetBrains Mono", "Sarasa Mono SC", "Noto Sans SC", monospace',
    minAffixPx: 13,
    affixLineHeight: 1.34,
    tabularNums: true,
    milestoneTypewriter: false,
  },
  fc_8bit: {
    id: 'fc_8bit',
    displayName: 'FC 8-Bit 像素',
    license: 'SIL OFL 1.1',
    titleFontStack: '"Press Start 2P", "Fusion Pixel 12px Proportional SC", monospace',
    bodyFontStack: '"Fusion Pixel 12px Proportional SC", "Fusion Pixel 12px Monospaced SC", monospace',
    affixFontStack: '"Fusion Pixel 12px Monospaced SC", monospace',
    minAffixPx: 12, // strict 1x integer multiple of native 12px bitmap grid
    affixLineHeight: 1.3333, // exact 16px row step
    tabularNums: true,
    milestoneTypewriter: false,
  },
  hd2d_diorama: {
    id: 'hd2d_diorama',
    displayName: 'HD-2D 八方剧场',
    license: 'SIL OFL 1.1',
    titleFontStack: '"Cormorant Garamond", "LXGW WenKai", "Noto Serif SC", serif',
    bodyFontStack: '"Noto Serif SC", "Source Han Serif SC", Georgia, serif',
    affixFontStack: '"JetBrains Mono", "Noto Serif SC", serif',
    minAffixPx: 13,
    affixLineHeight: 1.34,
    tabularNums: true,
    milestoneTypewriter: true,
  },
};
