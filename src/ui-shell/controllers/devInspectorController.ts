/**
 * Horadric Dev Inspector Modal & Watchdog UI Controller (`devInspectorController.ts`)
 * Extends pure headless `InvariantAuditorCore` (`src/core-sim/combat/invariantAuditor.ts`).
 */
import { UNIQUES, SET_ITEMS, BASES } from '../../core-sim/data';
import { Game } from '../../core-sim/state';
import {
  InvariantAuditorCore, ChronicleRuntime, getHeroAggregatedStats, getMercAggregatedStats,
  calcMasteryActionFrames
} from '../../core-sim';
import { closeTopHeaderDrawersUi as closeTopHeaderDrawers } from './eventRouter';
import { showToastUi as showToast, renderAllUi as renderAll } from './hudAndViewsController';

export const HoradricDevInspector: any = Object.assign(InvariantAuditorCore, {
  isOpen() {
    const el = document.getElementById('devInspectorModal');
    return Boolean(el && !el.classList.contains('hidden'));
  },

  openModal() {
    const el = document.getElementById('devInspectorModal');
    if (!el) return;
    this.populateSpawnerOptions();
    this.runInvariantAudit(false);
    el.classList.remove('hidden');
    this.renderModal();
  },

  closeModal() {
    const el = document.getElementById('devInspectorModal');
    if (el) el.classList.add('hidden');
  },

  toggleModal() {
    if (this.isOpen()) this.closeModal();
    else this.openModal();
  },

  pushAlert(kind, msg) {
    const stamp = `Tick #${Game?.combat?.tick ?? 0}`;
    this.alerts.unshift({ kind, msg: String(msg || '未知异常'), stamp });
    if (this.alerts.length > 30) this.alerts.length = 30;
    this.updateTopBadge();
    if (this.isOpen()) this.renderModal();
  },

  updateTopBadge() {
    const btn = document.getElementById('btnOpenDevInspector');
    if (!btn) return;
    const totalIssues = this.alerts.length + this.anomalyCount;
    if (totalIssues > 0) {
      btn.textContent = `🛠 诊断[~] · ${totalIssues}告警`;
      btn.className = 'ruin-btn px-2 py-1 text-xs mono-num text-rose-200 border-rose-500 bg-rose-950/70 font-bold';
    } else {
      btn.textContent = `🛠 诊断[~]${this.traceFormulaEnabled ? '·📐' : ''}`;
      btn.className = 'ruin-btn px-2 py-1 text-xs mono-num text-emerald-300 border-emerald-800/70';
    }
  },
  renderTracesOnly() {
    const box = document.getElementById('devFormulaTraceBox');
    if (!box) return;
    if (this.formulaTraces.length === 0) {
      box.innerHTML = `<div class="text-stone-500">${this.traceFormulaEnabled ? '已开启公式拆解，恢复挂机或推进一帧即可看到实时伤害与命中率拆解明细……' : '点击上方「📐 公式拆解: 关」开启后，实时记录每次出招与受击算式。'}</div>`;
      return;
    }
    box.innerHTML = this.formulaTraces.map(t =>
      `<div class="${t.kind === 'out' ? 'text-sky-200' : 'text-amber-200'} border-b border-stone-900 pb-0.5">${t.line}</div>`
    ).join('');
  },

  populateSpawnerOptions() {
    const sel = document.querySelector<HTMLSelectElement>('#selDevSpawnItem');
    if (!sel || sel.options.length > 0) return;
    const opts = [];
    for (const u of UNIQUES) {
      opts.push(`<option value="uniq:${u.id}">[暗金] ${u.name} (${BASES[u.baseId]?.name || u.baseId})</option>`);
    }
    for (const si of SET_ITEMS) {
      opts.push(`<option value="set:${si.id}">[绿装] ${si.name}</option>`);
    }
    opts.push(`<option value="base:colossus_blade:6:eth">[底材] 无形 6孔巨神之刃 (死亡呼吸底材)</option>`);
    opts.push(`<option value="base:war_pike:6:eth">[底材] 无形 6孔战枪 (米山死亡呼吸底材)</option>`);
    opts.push(`<option value="base:giant_thresher:4:eth">[底材] 无形 4孔巨长斧 (无限/眼光底材)</option>`);
    opts.push(`<option value="base:runic_talons:3:eth">[底材] 无形 3孔符文爪 (瘟疫底材)</option>`);
    opts.push(`<option value="base:archon_plate:3:norm">[底材] 超强 3孔执政官铠甲 (谜团底材)</option>`);
    opts.push(`<option value="base:monarch:4:norm">[底材] 4孔统治者大盾 (精神底材)</option>`);
    opts.push(`<option value="base:phase_blade:5:norm">[底材] 5孔幻化之刃 (悔恨/CTA底材)</option>`);
    opts.push(`<option value="base:horadric_astrolabe:3:norm">[原创底材] 3孔赫拉迪姆星盘仪 (星界超频底材)</option>`);
    opts.push(`<option value="base:penitent_chainblade:4:eth">[原创底材] 无形 4孔苦修血誓链刃 (血誓狂歌底材)</option>`);
    opts.push(`<option value="base:construct_core_shield:3:norm">[原创底材] 3孔拉斯玛构装魂炉 (构装神机底材)</option>`);
    opts.push(`<option value="base:totemic_antler_pelt:3:norm">[原创底材] 3孔太古鹿角兽灵冠 (双生破界底材)</option>`);
    sel.innerHTML = opts.join('');
  },

  renderModal() {
    const repBox = document.getElementById('devAuditReportBox');
    const stampEl = document.getElementById('devWatchdogStamp');
    const alertBox = document.getElementById('devAlertsList');
    const snapEl = document.getElementById('devLiveSnapshotStrip');
    const traceBtn = document.getElementById('btnDevToggleFormulaTrace');
    if (!repBox) return;

    if (stampEl) stampEl.textContent = `最近巡检: Tick #${this.lastAuditTick} · ${this.anomalyCount === 0 ? '✓ 全部通过' : `⚠ ${this.anomalyCount} 项告警`}`;
    repBox.innerHTML = this.lastChecks.map(c => `
      <div class="flex items-start justify-between gap-2 p-1.5 rounded ${c.ok ? 'bg-emerald-950/30 border border-emerald-800/40 text-emerald-200' : 'bg-rose-950/50 border border-rose-600/70 text-rose-200 font-bold'}">
        <span>${c.ok ? '✓' : '✗'} ${c.name}</span>
        <span class="text-right text-[10px] ${c.ok ? 'text-stone-300' : 'text-rose-200'}">${c.detail}</span>
      </div>
    `).join('');

    if (alertBox) {
      alertBox.innerHTML = this.alerts.length === 0
        ? '<div class="text-emerald-400/80 py-2">✓ 本次会话至今零未捕获 JS 异常、零 Promise 拒绝、零数值越界</div>'
        : this.alerts.map(a => `<div class="p-1.5 rounded bg-rose-950/60 border border-rose-700/60 text-rose-200">[${a.stamp} · ${a.kind}] ${a.msg}</div>`).join('');
    }

    if (snapEl) {
      const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
      const st = getHeroAggregatedStats();
      const actF = calcMasteryActionFrames('chain_light', st);
      snapEl.textContent = `当前槽: ${sl ? `${sl.heroName} (Lv.${sl.level} · ${sl.realm}/${sl.seasonId || 'standard'} · ${sl.difficulty})` : '-'} | 动作帧: ${actF}f (25fps) | 四抗(未封顶): 电${st.uncapped_lightning_resist}% 火${st.uncapped_fire_resist}% 冰${st.uncapped_cold_resist}% 毒${st.uncapped_poison_resist}% | 防御:${st.total_defense}(闪避${st.est_evade_pct}%)`;
    }

    if (traceBtn) {
      traceBtn.textContent = `📐 公式拆解: ${this.traceFormulaEnabled ? '开 (实时捕获中)' : '关'}`;
      traceBtn.className = this.traceFormulaEnabled
        ? 'px-2.5 py-0.5 rounded font-bold bg-sky-900 border border-sky-400 text-sky-100'
        : 'px-2.5 py-0.5 rounded font-bold bg-stone-800 border border-sky-500/60 text-sky-200';
    }
    this.renderTracesOnly();
  },

  bindEvents() {
    window.addEventListener('error', ev => {
      this.pushAlert('JS_ERROR', `${ev.message || 'Runtime Error'} (${ev.lineno || 0}:${ev.colno || 0})`);
    });
    window.addEventListener('unhandledrejection', ev => {
      this.pushAlert('PROMISE', ev.reason?.message || String(ev.reason || 'Unhandled Rejection'));
    });

    const openBtn = document.getElementById('btnOpenDevInspector');
    if (openBtn) openBtn.addEventListener('click', () => { closeTopHeaderDrawers(); this.toggleModal(); });
    const closeBtn = document.getElementById('btnCloseDevInspector');
    if (closeBtn) closeBtn.addEventListener('click', () => this.closeModal());
    const auditBtn = document.getElementById('btnDevRunAudit');
    if (auditBtn) auditBtn.addEventListener('click', () => {
      const res = this.runInvariantAudit(false);
      showToast(res.ok ? '✓ 7 大核心引擎不变量体检全部通过（0 异常）！' : `⚠ 检出 ${res.fails} 项不变量偏离，请查看报告`, res.ok ? 'gold' : 'error');
    });
    const ffBtn = document.getElementById('btnDevFastForward1000');
    if (ffBtn) ffBtn.addEventListener('click', () => this.runFastForwardStress(1000));
    const clrAlerts = document.getElementById('btnDevClearAlerts');
    if (clrAlerts) clrAlerts.addEventListener('click', () => {
      this.alerts = [];
      this.updateTopBadge();
      this.renderModal();
    });
    const toggleTrace = document.getElementById('btnDevToggleFormulaTrace');
    if (toggleTrace) toggleTrace.addEventListener('click', () => {
      this.traceFormulaEnabled = !this.traceFormulaEnabled;
      this.updateTopBadge();
      this.renderModal();
    });
    const chkMirror = document.getElementById('chkDevMirrorCombatLog');
    if (chkMirror) chkMirror.addEventListener('change', e => {
      this.mirrorToCombatLog = Boolean((e.target as HTMLInputElement).checked);
    });
    const clrTraces = document.getElementById('btnDevClearTraces');
    if (clrTraces) clrTraces.addEventListener('click', () => {
      this.formulaTraces = [];
      this.renderTracesOnly();
    });
    const grantBtn = document.getElementById('btnDevGrantAllMats');
    if (grantBtn) grantBtn.addEventListener('click', () => this.grantAllSandboxMaterials());
    const spawnBtn = document.getElementById('btnDevSpawnSelected');
    if (spawnBtn) spawnBtn.addEventListener('click', () => {
      const sel = document.querySelector<HTMLSelectElement>('#selDevSpawnItem');
      if (sel) this.spawnSelectedSandboxItem(sel.value);
    });
    const modal = document.getElementById('devInspectorModal');
    if (modal) {
      modal.addEventListener('click', e => {
        if (e.target === modal) { this.closeModal(); return; }
        const lvlBtn = (e.target as HTMLElement).closest('.dev-lvl-btn');
        if (lvlBtn) {
          this.setSandboxHeroLevel(Number(lvlBtn.getAttribute('data-dev-set-lvl')) || 88);
        }
      });
    }
  }
});
