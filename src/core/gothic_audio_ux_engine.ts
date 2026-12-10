/**
 * 环节 09：哥特暗黑程序化多轨声学合成蓝图、防爆音复音限流器与移动端抽屉/全键盘热键交互无头引擎
 * Zero-UI Headless Core Module (`src/core/gothic_audio_ux_engine.ts`)
 *
 * 核心架构与还原：
 * 1. 零 DOM 依赖的程序化声学合成谱（Procedural Gothic Synth Patch Blueprint）：
 *    - 无头核心不直接耦合浏览器 `AudioContext`，而是为 9 类标志性暗黑 II / HD-2D 事件产出精确的物理建模多轨音色包络谱（`GothicSynthPatch`）：
 *      * `low_rune_clink`（1#~20# 符文石清脆敲击）
 *      * `high_rune_choir_bell`（23# Mal ~ 31# Jah 高号符文非谐波金属石磬泛音簇 + 长余晖残响）
 *      * `unique_gothic_gong`（暗金/地狱火炬/毁灭小符落地大教堂 D3 青铜钟鸣 + 五度泛音下潜）
 *      * `octopath_break_shatter`（八方旅人式破除免疫瞬间：高频带通白噪玻璃碎裂瞬态 + 65Hz 冲击低音）
 *      * `town_portal_whoosh`（回城卷轴空间撕裂双失谐三角波扫频）
 *      * `potion_gulp`（腰带药水瞬饮水泡包络）
 *      * `horadric_transmute_chime`（赫拉迪姆方块 D 小调哥特三和弦琶音 D4-F4-A4-D5）
 *      * `vaal_corrupt_slam` / `vaal_brick_shatter`（世界之石腐化重锤 vs 砖化锯齿崩解）
 * 2. 125fps 高倍速防爆音复音限流与微移调器（Polyphony Voice Limiter & Micro-Detune）：
 *    - 在 5x (125fps) 高频刷怪或连抽结算下，按事件优先级（高号符文 100 > 暗金/破免 90 > 腐化/合成 75 > 传送/药水/普通符文 40）执行最小冷却间隔去重、最大并发声部裁剪与 `±30 cents` 微移调，彻底消除相位叠加爆音。
 * 3. 移动端单手大拇指热区抽屉与桌面全热键无冲突路由（Mobile Tactical Drawer & Hotkey Router）：
 *    - 纯函数式热键解析器：自动识别 `<input>/<textarea>/<select>` 焦点避让，映射 `Space`（暂停）、`S`（倍速）、`G`（三态舞台热切）、`1..4`（腰带药水与喂米山）、`E`（路点100%入库）、`T`（回城卷轴保底抢救）、`M`（静音切换）与移动端抽屉折叠状态机。
 */

export type GothicSoundCueId =
  | 'low_rune_clink'
  | 'high_rune_choir_bell'
  | 'unique_gothic_gong'
  | 'octopath_break_shatter'
  | 'town_portal_whoosh'
  | 'potion_gulp'
  | 'horadric_transmute_chime'
  | 'vaal_corrupt_slam'
  | 'vaal_brick_shatter';

export type SynthWaveformKind =
  | 'sine'
  | 'triangle'
  | 'sawtooth'
  | 'square'
  | 'white_noise_burst';

export type FilterBiquadKind = 'lowpass' | 'bandpass' | 'highpass';

export interface SynthVoicePartial {
  waveform: SynthWaveformKind;
  startFreqHz: number;
  endFreqHz: number;
  delayMs: number;
  attackSec: number;
  decaySec: number;
  peakGain: number;
  pan: number; // -1.0 (左) .. +1.0 (右)
  filter?: {
    kind: FilterBiquadKind;
    startCutoffHz: number;
    endCutoffHz: number;
    qFactor: number;
  };
}

export interface GothicSynthPatch {
  cueId: GothicSoundCueId;
  nameZh: string;
  priority: number;        // 0..100，复音满载时高优先级抢占低优先级
  minCooldownMs: number;   // 高倍速防重叠最小触发间隔
  maxDetuneCents: number;  // 连续触发微移调幅度，防止同频相位抵消或刺耳驻波
  partials: SynthVoicePartial[];
}

export const GOTHIC_SYNTH_PATCH_REGISTRY: Record<GothicSoundCueId, GothicSynthPatch> = {
  low_rune_clink: {
    cueId: 'low_rune_clink',
    nameZh: '普通符文石清脆落音 (1#~20#)',
    priority: 45,
    minCooldownMs: 65,
    maxDetuneCents: 30,
    partials: [
      {
        waveform: 'triangle',
        startFreqHz: 1318.5, // E6
        endFreqHz: 1290.0,
        delayMs: 0,
        attackSec: 0.004,
        decaySec: 0.14,
        peakGain: 0.11,
        pan: -0.1,
      },
      {
        waveform: 'sine',
        startFreqHz: 1760.0, // A6
        endFreqHz: 1760.0,
        delayMs: 55,
        attackSec: 0.005,
        decaySec: 0.22,
        peakGain: 0.09,
        pan: 0.12,
      },
    ],
  },
  high_rune_choir_bell: {
    cueId: 'high_rune_choir_bell',
    nameZh: '高号符文天籁石磬泛音 (23# Mal ~ 31# Jah)',
    priority: 100,
    minCooldownMs: 90,
    maxDetuneCents: 15,
    partials: [
      {
        waveform: 'triangle',
        startFreqHz: 1174.66, // D6 基音
        endFreqHz: 1174.66,
        delayMs: 0,
        attackSec: 0.003,
        decaySec: 0.65,
        peakGain: 0.16,
        pan: -0.2,
      },
      {
        waveform: 'sine',
        startFreqHz: 1760.0, // A6 纯五度泛音
        endFreqHz: 1760.0,
        delayMs: 45,
        attackSec: 0.006,
        decaySec: 0.85,
        peakGain: 0.14,
        pan: 0.2,
      },
      {
        waveform: 'sine',
        startFreqHz: 2637.02, // E7 非谐波高频晶莹石磬泛音
        endFreqHz: 2610.0,
        delayMs: 95,
        attackSec: 0.004,
        decaySec: 1.05,
        peakGain: 0.11,
        pan: 0.0,
      },
    ],
  },
  unique_gothic_gong: {
    cueId: 'unique_gothic_gong',
    nameZh: '暗金/火炬落地大教堂青铜钟鸣',
    priority: 92,
    minCooldownMs: 110,
    maxDetuneCents: 12,
    partials: [
      {
        waveform: 'triangle',
        startFreqHz: 146.83, // D3 大钟基频
        endFreqHz: 144.5,
        delayMs: 0,
        attackSec: 0.012,
        decaySec: 0.95,
        peakGain: 0.18,
        pan: 0,
        filter: { kind: 'lowpass', startCutoffHz: 1400, endCutoffHz: 320, qFactor: 2.2 },
      },
      {
        waveform: 'sine',
        startFreqHz: 293.66, // D4 八度共鸣
        endFreqHz: 293.66,
        delayMs: 30,
        attackSec: 0.015,
        decaySec: 0.82,
        peakGain: 0.13,
        pan: -0.15,
      },
      {
        waveform: 'sine',
        startFreqHz: 440.0, // A4 五度圣咏余晖
        endFreqHz: 438.0,
        delayMs: 115,
        attackSec: 0.02,
        decaySec: 0.9,
        peakGain: 0.1,
        pan: 0.15,
      },
    ],
  },
  octopath_break_shatter: {
    cueId: 'octopath_break_shatter',
    nameZh: '八方旅人式破除免疫玻璃碎裂冲击',
    priority: 90,
    minCooldownMs: 180,
    maxDetuneCents: 20,
    partials: [
      {
        waveform: 'white_noise_burst',
        startFreqHz: 3200,
        endFreqHz: 950,
        delayMs: 0,
        attackSec: 0.002,
        decaySec: 0.24,
        peakGain: 0.18,
        pan: 0,
        filter: { kind: 'bandpass', startCutoffHz: 3600, endCutoffHz: 1100, qFactor: 1.8 },
      },
      {
        waveform: 'sawtooth',
        startFreqHz: 110.0,
        endFreqHz: 48.0,
        delayMs: 5,
        attackSec: 0.004,
        decaySec: 0.34,
        peakGain: 0.16,
        pan: 0,
        filter: { kind: 'lowpass', startCutoffHz: 420, endCutoffHz: 85, qFactor: 2.5 },
      },
      {
        waveform: 'sine',
        startFreqHz: 1567.98, // G6 冰晶碎屑尾音
        endFreqHz: 2093.0,
        delayMs: 65,
        attackSec: 0.003,
        decaySec: 0.28,
        peakGain: 0.08,
        pan: 0.25,
      },
    ],
  },
  town_portal_whoosh: {
    cueId: 'town_portal_whoosh',
    nameZh: '回城卷轴空间折叠传送嗡鸣',
    priority: 78,
    minCooldownMs: 220,
    maxDetuneCents: 10,
    partials: [
      {
        waveform: 'triangle',
        startFreqHz: 196.0,
        endFreqHz: 587.33,
        delayMs: 0,
        attackSec: 0.04,
        decaySec: 0.48,
        peakGain: 0.13,
        pan: -0.2,
        filter: { kind: 'bandpass', startCutoffHz: 260, endCutoffHz: 1450, qFactor: 3.0 },
      },
      {
        waveform: 'sine',
        startFreqHz: 293.66,
        endFreqHz: 880.0,
        delayMs: 45,
        attackSec: 0.05,
        decaySec: 0.52,
        peakGain: 0.1,
        pan: 0.2,
      },
    ],
  },
  potion_gulp: {
    cueId: 'potion_gulp',
    nameZh: '腰带药水瞬饮气泡音',
    priority: 35,
    minCooldownMs: 95,
    maxDetuneCents: 35,
    partials: [
      {
        waveform: 'sine',
        startFreqHz: 310,
        endFreqHz: 620,
        delayMs: 0,
        attackSec: 0.008,
        decaySec: 0.09,
        peakGain: 0.09,
        pan: 0,
      },
      {
        waveform: 'sine',
        startFreqHz: 420,
        endFreqHz: 790,
        delayMs: 70,
        attackSec: 0.008,
        decaySec: 0.11,
        peakGain: 0.08,
        pan: 0.05,
      },
    ],
  },
  horadric_transmute_chime: {
    cueId: 'horadric_transmute_chime',
    nameZh: '赫拉迪姆方块合成哥特琶音 (D小调)',
    priority: 82,
    minCooldownMs: 150,
    maxDetuneCents: 10,
    partials: [
      { waveform: 'triangle', startFreqHz: 293.66, endFreqHz: 293.66, delayMs: 0, attackSec: 0.008, decaySec: 0.36, peakGain: 0.11, pan: -0.25 },
      { waveform: 'triangle', startFreqHz: 349.23, endFreqHz: 349.23, delayMs: 65, attackSec: 0.008, decaySec: 0.38, peakGain: 0.11, pan: -0.08 },
      { waveform: 'triangle', startFreqHz: 440.0, endFreqHz: 440.0, delayMs: 130, attackSec: 0.008, decaySec: 0.42, peakGain: 0.12, pan: 0.08 },
      { waveform: 'sine', startFreqHz: 587.33, endFreqHz: 587.33, delayMs: 195, attackSec: 0.01, decaySec: 0.62, peakGain: 0.14, pan: 0.25 },
    ],
  },
  vaal_corrupt_slam: {
    cueId: 'vaal_corrupt_slam',
    nameZh: '世界之石瓦尔腐化觉醒重锤',
    priority: 88,
    minCooldownMs: 160,
    maxDetuneCents: 12,
    partials: [
      { waveform: 'triangle', startFreqHz: 523.25, endFreqHz: 523.25, delayMs: 0, attackSec: 0.005, decaySec: 0.25, peakGain: 0.14, pan: -0.1 },
      { waveform: 'triangle', startFreqHz: 783.99, endFreqHz: 1046.5, delayMs: 85, attackSec: 0.008, decaySec: 0.55, peakGain: 0.15, pan: 0.1 },
    ],
  },
  vaal_brick_shatter: {
    cueId: 'vaal_brick_shatter',
    nameZh: '世界之石腐化砖化坍缩低吼',
    priority: 88,
    minCooldownMs: 160,
    maxDetuneCents: 15,
    partials: [
      {
        waveform: 'sawtooth',
        startFreqHz: 155.56,
        endFreqHz: 46.25,
        delayMs: 0,
        attackSec: 0.006,
        decaySec: 0.52,
        peakGain: 0.16,
        pan: 0,
        filter: { kind: 'lowpass', startCutoffHz: 680, endCutoffHz: 110, qFactor: 3.2 },
      },
    ],
  },
};

export interface ScheduledCueExecution {
  allowed: boolean;
  reason?: 'muted' | 'cooldown_throttled' | 'polyphony_dropped';
  patch?: GothicSynthPatch;
  detuneRatio?: number;
  scaledMasterGain?: number;
}

/**
 * 无头声学复音限流与微移调调度器（防止 5x 倍速高频掉落时削波爆音）
 */
export class GothicAudioScheduler {
  private enabled: boolean;
  private masterVolume: number; // 0.0 .. 1.0
  private readonly maxConcurrentVoices: number;
  private lastPlayedAtMs: Map<GothicSoundCueId, number>;
  private activeVoiceExpiries: Array<{ expiresAtMs: number; priority: number }>;
  private detuneStepCounter: number;

  constructor(maxConcurrentVoices = 12) {
    this.enabled = false;
    this.masterVolume = 0.75;
    this.maxConcurrentVoices = Math.max(4, maxConcurrentVoices);
    this.lastPlayedAtMs = new Map();
    this.activeVoiceExpiries = [];
    this.detuneStepCounter = 0;
  }

  public setEnabled(flag: boolean): void {
    this.enabled = flag;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, Number(vol) || 0));
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public scheduleCue(cueId: GothicSoundCueId, nowMs: number): ScheduledCueExecution {
    if (!this.enabled || this.masterVolume <= 0.001) {
      return { allowed: false, reason: 'muted' };
    }

    const patch = GOTHIC_SYNTH_PATCH_REGISTRY[cueId];
    const prevMs = this.lastPlayedAtMs.get(cueId);
    if (prevMs !== undefined && nowMs - prevMs < patch.minCooldownMs) {
      return { allowed: false, reason: 'cooldown_throttled' };
    }

    // 清理已自然衰减完毕的声部
    this.activeVoiceExpiries = this.activeVoiceExpiries.filter((v) => v.expiresAtMs > nowMs);

    const neededVoices = patch.partials.length;
    if (this.activeVoiceExpiries.length + neededVoices > this.maxConcurrentVoices) {
      // 尝试淘汰优先级严格低于当前音效的最老低优声部
      this.activeVoiceExpiries.sort((a, b) => a.priority - b.priority || a.expiresAtMs - b.expiresAtMs);
      while (
        this.activeVoiceExpiries.length + neededVoices > this.maxConcurrentVoices &&
        this.activeVoiceExpiries.length > 0 &&
        this.activeVoiceExpiries[0]!.priority < patch.priority
      ) {
        this.activeVoiceExpiries.shift();
      }
      if (this.activeVoiceExpiries.length + neededVoices > this.maxConcurrentVoices) {
        return { allowed: false, reason: 'polyphony_dropped' };
      }
    }

    this.lastPlayedAtMs.set(cueId, nowMs);
    this.detuneStepCounter = (this.detuneStepCounter + 1) % 5;
    const offsets = [-1, 0.5, 0, -0.5, 1];
    const cents = offsets[this.detuneStepCounter]! * patch.maxDetuneCents;
    const detuneRatio = Number(Math.pow(2, cents / 1200).toFixed(5));

    for (const p of patch.partials) {
      const durMs = p.delayMs + (p.attackSec + p.decaySec) * 1000;
      this.activeVoiceExpiries.push({
        expiresAtMs: nowMs + durMs,
        priority: patch.priority,
      });
    }

    return {
      allowed: true,
      patch,
      detuneRatio,
      scaledMasterGain: Number(this.masterVolume.toFixed(3)),
    };
  }
}

/**
 * 根据符文序号（1#..33#）自动路由普通符文清脆音 vs 23# Mal 及以上高号符文天籁石磬音
 */
export function selectRuneDropCue(runeOrder: number): GothicSoundCueId {
  return runeOrder >= 23 ? 'high_rune_choir_bell' : 'low_rune_clink';
}

// ============================================================================
// 移动端底部快捷战术抽屉与桌面全键盘热键无冲突路由协议
// ============================================================================

export type QuickActionCommand =
  | 'TOGGLE_PAUSE'
  | 'CYCLE_SPEED'
  | 'CYCLE_RENDER_TIER'
  | 'TOGGLE_AUDIO_MUTE'
  | 'DRINK_REJUV'
  | 'DRINK_HEAL'
  | 'DRINK_MANA'
  | 'FEED_MERC'
  | 'PERFECT_WAYPOINT_EXTRACT'
  | 'EMERGENCY_TOWN_PORTAL'
  | 'TOGGLE_MOBILE_DRAWER'
  | 'SWITCH_TAB_BATTLE'
  | 'SWITCH_TAB_INVENTORY'
  | 'SWITCH_TAB_WORKSHOP'
  | 'SWITCH_TAB_GAMBIT'
  | 'SWITCH_TAB_GRAIL';

export interface KeyEventDescriptor {
  key: string;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  activeElementTag?: string; // 'INPUT' | 'TEXTAREA' | 'SELECT' | 'BODY' 等
}

/**
 * 解析全局键盘快捷键，严格避让输入框焦点与浏览器系统组合键（Ctrl/Cmd）
 */
export function resolveGlobalHotkeyCommand(ev: KeyEventDescriptor): QuickActionCommand | null {
  if (ev.ctrlKey || ev.metaKey) return null;
  const tag = (ev.activeElementTag || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return null;
  }

  if (ev.altKey) {
    if (ev.key === '1') return 'SWITCH_TAB_BATTLE';
    if (ev.key === '2') return 'SWITCH_TAB_INVENTORY';
    if (ev.key === '3') return 'SWITCH_TAB_WORKSHOP';
    if (ev.key === '4') return 'SWITCH_TAB_GAMBIT';
    if (ev.key === '5') return 'SWITCH_TAB_GRAIL';
    return null;
  }

  switch (ev.key) {
    case ' ':
      return 'TOGGLE_PAUSE';
    case 's':
    case 'S':
      return 'CYCLE_SPEED';
    case 'g':
    case 'G':
      return 'CYCLE_RENDER_TIER';
    case 'm':
    case 'M':
      return 'TOGGLE_AUDIO_MUTE';
    case '1':
      return 'DRINK_REJUV';
    case '2':
      return 'DRINK_HEAL';
    case '3':
      return 'DRINK_MANA';
    case '4':
      return 'FEED_MERC';
    case 'e':
    case 'E':
      return 'PERFECT_WAYPOINT_EXTRACT';
    case 't':
    case 'T':
      return 'EMERGENCY_TOWN_PORTAL';
    case 'd':
    case 'D':
      return 'TOGGLE_MOBILE_DRAWER';
    default:
      return null;
  }
}

export interface ResponsiveDrawerLayoutSpec {
  viewportWidthPx: number;
  isCompactMobile: boolean;
  dockHeightPx: number;
  recommendedCanvasHeightPx: number;
  touchTargetMinPx: 44;
}

/**
 * 计算自适应视口布局与移动端单手大拇指热区参数（确保 >=44px WCAG 触控热区且底部内容零遮挡）
 */
export function computeResponsiveDrawerLayout(viewportWidthPx: number): ResponsiveDrawerLayoutSpec {
  const isCompactMobile = viewportWidthPx < 768;
  return {
    viewportWidthPx,
    isCompactMobile,
    dockHeightPx: isCompactMobile ? 60 : 48,
    recommendedCanvasHeightPx: isCompactMobile ? 176 : 216,
    touchTargetMinPx: 44,
  };
}