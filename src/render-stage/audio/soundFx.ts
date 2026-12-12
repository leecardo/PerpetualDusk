/**
 * Procedural Gothic Web Audio API Synthesizer (`src/render-stage/audio/soundFx.ts`)
 */
export const RealSoundFx: any = {
  enabled: false,
  masterVol: 0.75,
  ctx: null,
  masterBus: null,
  compressor: null,
  noiseBuffer: null,
  droneNodes: null,
  droneEnabled: false,
  lastCueMs: {},
  detuneIdx: 0,

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.masterBus = this.ctx.createGain();
      this.masterBus.gain.setValueAtTime(this.masterVol, this.ctx.currentTime);
      this.masterBus.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      // 预生成 0.4 秒白噪声缓冲供八方旅人破免玻璃碎裂与空间撕裂滤波使用
      const len = Math.floor(this.ctx.sampleRate * 0.4);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this._touchUnlockBound && typeof document !== 'undefined') {
      this._touchUnlockBound = true;
      const unlockAudio = () => {
        if (this.enabled && this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
      };
      document.addEventListener('pointerdown', unlockAudio, { passive: true });
      document.addEventListener('touchend', unlockAudio, { passive: true });
    }
  },

  setMasterVolume(vol0to1) {
    this.masterVol = Math.max(0, Math.min(1, vol0to1));
    if (this.masterBus && this.ctx) {
      this.masterBus.gain.setTargetAtTime(this.masterVol, this.ctx.currentTime, 0.02);
    }
  },

  canTriggerCue(key, cooldownMs) {
    if (!this.enabled || this.masterVol <= 0.001) return false;
    const now = performance.now();
    if (this.lastCueMs[key] && now - this.lastCueMs[key] < cooldownMs) return false;
    this.lastCueMs[key] = now;
    return true;
  },

  nextDetuneRatio(maxCents = 20) {
    const steps = [-1, 0.5, 0, -0.5, 1];
    this.detuneIdx = (this.detuneIdx + 1) % steps.length;
    return Math.pow(2, (steps[this.detuneIdx] * maxCents) / 1200);
  },

  playTone(freq, duration, type = 'sine', gainVal = 0.09, slideFreq = null, delayMs = 0, filterSpec = null) {
    if (!this.enabled || this.masterVol <= 0.001) return;
    this.init();
    if (!this.ctx || !this.masterBus) return;
    const start = this.ctx.currentTime + delayMs / 1000;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freq), start);
    if (slideFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(24, slideFreq), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainVal, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);

    if (filterSpec) {
      const flt = this.ctx.createBiquadFilter();
      flt.type = filterSpec.kind || 'lowpass';
      flt.frequency.setValueAtTime(filterSpec.f0, start);
      if (filterSpec.f1) flt.frequency.exponentialRampToValueAtTime(filterSpec.f1, start + duration);
      flt.Q.setValueAtTime(filterSpec.q || 1.8, start);
      osc.connect(flt);
      flt.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(this.masterBus);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  },

  playNoiseBurst(duration = 0.24, gainVal = 0.16, f0 = 3400, f1 = 980) {
    if (!this.enabled || this.masterVol <= 0.001) return;
    this.init();
    if (!this.ctx || !this.noiseBuffer || !this.masterBus) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(f0, now);
    flt.frequency.exponentialRampToValueAtTime(f1, now + duration);
    flt.Q.setValueAtTime(2.0, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(flt);
    flt.connect(gain);
    gain.connect(this.masterBus);
    src.start(now);
    src.stop(now + duration);
  },

  runeDrop(order = 8) {
    if (order >= 23) {
      this.highRuneDrop();
      return;
    }
    if (!this.canTriggerCue('low_rune', 65)) return;
    const d = this.nextDetuneRatio(25);
    this.playTone(1318.5 * d, 0.14, 'triangle', 0.11);
    this.playTone(1760.0 * d, 0.23, 'sine', 0.09, null, 55);
  },

  // 23# Mal ~ 31# Jah 高号符文天籁石磬三泛音长余晖
  highRuneDrop() {
    if (!this.canTriggerCue('high_rune', 85)) return;
    const d = this.nextDetuneRatio(12);
    this.playTone(1174.66 * d, 0.65, 'triangle', 0.15, null, 0);
    this.playTone(1760.0 * d, 0.85, 'sine', 0.13, null, 45);
    this.playTone(2637.02 * d, 1.05, 'sine', 0.10, 2610 * d, 95);
  },

  // 暗金/火炬/毁灭落地哥特大教堂 D3 青铜钟鸣
  uniqueDrop() {
    if (!this.canTriggerCue('unique_gong', 110)) return;
    const d = this.nextDetuneRatio(10);
    this.playTone(146.83 * d, 0.92, 'triangle', 0.17, 144.5 * d, 0, { kind: 'lowpass', f0: 1400, f1: 300, q: 2.2 });
    this.playTone(293.66 * d, 0.78, 'sine', 0.12, null, 30);
    this.playTone(440.0 * d, 0.86, 'sine', 0.09, null, 110);
  },

  // 八方旅人式破除免疫玻璃碎裂轰鸣
  breakShatter() {
    if (!this.canTriggerCue('break_shatter', 180)) return;
    this.playNoiseBurst(0.24, 0.17, 3600, 1050);
    this.playTone(110, 0.34, 'sawtooth', 0.15, 48, 5, { kind: 'lowpass', f0: 420, f1: 85, q: 2.4 });
    this.playTone(1567.98, 0.28, 'sine', 0.08, 2093, 65);
  },

  // 捏碎回城卷轴空间折叠嗡鸣
  portalWhoosh() {
    if (!this.canTriggerCue('tp_whoosh', 200)) return;
    this.playTone(196, 0.48, 'triangle', 0.13, 587.33, 0, { kind: 'bandpass', f0: 260, f1: 1450, q: 2.8 });
    this.playTone(293.66, 0.52, 'sine', 0.10, 880, 45);
  },

  // 瞬饮腰带药水气泡音
  potionGulp() {
    if (!this.canTriggerCue('potion', 90)) return;
    this.playTone(310, 0.09, 'sine', 0.08, 620, 0);
    this.playTone(420, 0.11, 'sine', 0.07, 790, 68);
  },

  // 赫拉迪姆方块 D 小调四音琶音
  cubeTransmute() {
    if (!this.canTriggerCue('cube_chime', 140)) return;
    this.playTone(293.66, 0.34, 'triangle', 0.10, null, 0);
    this.playTone(349.23, 0.36, 'triangle', 0.10, null, 65);
    this.playTone(440.00, 0.40, 'triangle', 0.11, null, 130);
    this.playTone(587.33, 0.58, 'sine', 0.13, null, 195);
  },

  // 奈非天升级 D 大调圣堂金钟凯旋和弦
  levelUpChime() {
    if (!this.canTriggerCue('lvl_up', 220)) return;
    this.playTone(293.66, 0.45, 'triangle', 0.13, null, 0);
    this.playTone(369.99, 0.48, 'triangle', 0.12, null, 70);
    this.playTone(440.00, 0.55, 'sine', 0.13, null, 140);
    this.playTone(587.33, 0.85, 'sine', 0.16, null, 210);
  },

  socketClink() {
    if (!this.canTriggerCue('socket', 65)) return;
    this.playTone(880, 0.09, 'square', 0.06, 440);
  },

  corruptSlam(bricked) {
    if (!this.canTriggerCue('vaal', 150)) return;
    if (bricked) {
      this.playTone(155.56, 0.52, 'sawtooth', 0.15, 46.25, 0, { kind: 'lowpass', f0: 680, f1: 110, q: 3.0 });
    } else {
      this.playTone(523.25, 0.22, 'triangle', 0.13, null, 0);
      this.playTone(783.99, 0.48, 'triangle', 0.14, 1046.5, 85);
    }
  },

  t0GrailDrop() {
    if (!this.canTriggerCue('t0_grail', 260)) return;
    // 哥特大教堂管风琴五度底座 + 圣钟高频泛音琶音
    this.playTone(146.83, 0.95, 'triangle', 0.14, null, 0, { kind: 'lowpass', f0: 920, f1: 420, q: 1.5 });
    this.playTone(220.00, 0.92, 'sine', 0.12, null, 35);
    this.playTone(587.33, 0.55, 'triangle', 0.13, null, 70);
    this.playTone(880.00, 0.65, 'sine', 0.12, null, 145);
    this.playTone(1174.66, 0.95, 'sine', 0.15, null, 230);
  },

  forgeAwakenChord() {
    if (!this.canTriggerCue('forge_awaken', 220)) return;
    this.playTone(196.00, 0.75, 'triangle', 0.13, null, 0, { kind: 'lowpass', f0: 1200, f1: 580, q: 1.6 });
    this.playTone(392.00, 0.55, 'sine', 0.11, null, 60);
    this.playTone(587.33, 0.58, 'triangle', 0.12, null, 130);
    this.playTone(783.99, 0.82, 'sine', 0.14, 987.77, 210);
  },

  setAmbientDrone(active) {
    this.droneEnabled = Boolean(active);
    if (!this.droneEnabled || !this.enabled) {
      if (this.droneNodes) {
        try { this.droneNodes.o1.stop(); this.droneNodes.o2.stop(); } catch (_) {}
        this.droneNodes = null;
      }
      return;
    }
    this.init();
    if (!this.ctx || !this.masterBus || this.droneNodes) return;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    o1.type = 'triangle'; o1.frequency.value = 55.0; // A1
    o2.type = 'sine'; o2.frequency.value = 82.41;    // E2
    flt.type = 'lowpass'; flt.frequency.value = 180;
    g.gain.value = 0.032; // -28dB 轻柔暗黑深渊呼吸底噪
    o1.connect(flt); o2.connect(flt); flt.connect(g); g.connect(this.masterBus);
    o1.start(); o2.start();
    this.droneNodes = { o1, o2, g };
  }
};
