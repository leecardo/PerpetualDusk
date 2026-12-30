/**
 * Horadric Dev Inspector Modal & Watchdog UI Controller (`devInspectorController.ts`)
 * Backed strictly by V4.1 Formal Single-Source Catalogs (zero legacy uniques/sets/runes JSON imports).
 */
import { Game } from '../../core-sim/state';
import {
  ALL_18_MONSTER_INFREQUENTS_V41,
  ALL_54_SET_PIECES_V41,
  ALL_72_UNIQUES_V41,
  calcMasteryActionFrames,
  ChronicleRuntime,
  FORMAL_CATALOG_V41,
  getHeroAggregatedStats,
  InvariantAuditorCore,
} from '../../core-sim';
import { closeTopHeaderDrawersUi as closeTopHeaderDrawers } from './eventRouter';
import { showToastUi as showToast } from './hudAndViewsController';
import { escHtmlV41 } from './v41ItemFormatterZh';
import { renderSafeHtml } from './renderSafeHtml';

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

  pushAlert(kind: string, msg: string) {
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
      renderSafeHtml(box, `<div class="text-stone-500">${this.traceFormulaEnabled ? '已开启公式拆解，恢复挂机或推进一帧即可看到实时伤害与命中率拆解明细……' : '点击上方「📐 公式拆解: 关」开启后，实时记录每次出招与受击算式。'}</div>`);
      return;
    }
    renderSafeHtml(box, this.formulaTraces.map((t: any) =>
      `<div class="${t.kind === 'out' ? 'text-sky-200' : 'text-amber-200'} border-b border-stone-900 pb-0.5">${escHtmlV41(t.line)}</div>`
    ).join(''));
  },

  populateSpawnerOptions() {
    const sel = document.querySelector<HTMLSelectElement>('#selDevSpawnItem');
    if (!sel || sel.options.length > 0) return;
    const opts: string[] = [];
    for (const u of ALL_72_UNIQUES_V41) {
      const bLbl = FORMAL_CATALOG_V41.getBaseById(u.baseId)?.label ?? u.baseId;
      opts.push(`<option value="v41cat:${u.catalogId}">[暗金] ${u.label} (${bLbl})</option>`);
    }
    for (const si of ALL_54_SET_PIECES_V41) {
      const bLbl = FORMAL_CATALOG_V41.getBaseById(si.baseId)?.label ?? si.baseId;
      opts.push(`<option value="v41cat:${si.catalogId}">[套装] ${si.label} (${bLbl})</option>`);
    }
    for (const mi of ALL_18_MONSTER_INFREQUENTS_V41) {
      const bLbl = FORMAL_CATALOG_V41.getBaseById(mi.baseId)?.label ?? mi.baseId;
      opts.push(`<option value="v41cat:${mi.catalogId}">[特绿] ${mi.label} (${bLbl})</option>`);
    }
    opts.push(`<option value="v41base:v41_base_26_body_armor_eli:4">[符语底材] 4孔 庇护所圣铠</option>`);
    opts.push(`<option value="v41base:v41_base_06_greatsword_eli:4">[符语底材] 4孔 诸神黄昏巨剑</option>`);
    opts.push(`<option value="v41base:v41_base_17_staff_eli:4">[符语底材] 4孔 永恒视界长杖</option>`);
    opts.push(`<option value="v41base:v41_base_21_shield_tower_eli:3">[符语底材] 3孔 不朽圣城巨盾</option>`);
    renderSafeHtml(sel, opts.join(''));
  },

  renderModal() {
    const repBox = document.getElementById('devAuditReportBox');
    const stampEl = document.getElementById('devWatchdogStamp');
    const alertBox = document.getElementById('devAlertsList');
    const snapEl = document.getElementById('devLiveSnapshotStrip');
    const traceBtn = document.getElementById('btnDevToggleFormulaTrace');
    if (!repBox) return;

    if (stampEl) stampEl.textContent = `最近巡检: Tick #${this.lastAuditTick} · ${this.anomalyCount === 0 ? '✓ 全部通过' : `⚠ ${this.anomalyCount} 项告警`}`;
    renderSafeHtml(repBox, this.lastChecks.map((c: any) => `
      <div class="flex items-start justify-between gap-2 p-1.5 rounded ${c.ok ? 'bg-emerald-950/30 border border-emerald-800/40 text-emerald-200' : 'bg-rose-950/50 border border-rose-600/70 text-rose-200 font-bold'}">
        <span>${c.ok ? '✓' : '✗'} ${escHtmlV41(c.name)}</span>
        <span class="text-right text-[10px] ${c.ok ? 'text-stone-300' : 'text-rose-200'}">${escHtmlV41(c.detail)}</span>
      </div>
    `).join(''));

    if (alertBox) {
      renderSafeHtml(alertBox, this.alerts.length === 0
        ? '<div class="text-emerald-400/80 py-2">✓ 本次会话至今零未捕获 JS 异常、零 Promise 拒绝、零数值越界</div>'
        : this.alerts.map((a: any) => `<div class="p-1.5 rounded bg-rose-950/60 border border-rose-700/60 text-rose-200">${escHtmlV41(`[${a.stamp} · ${a.kind}] ${a.msg}`)}</div>`).join(''));
    }

    if (snapEl) {
      const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
      const st = getHeroAggregatedStats();
      const actF = calcMasteryActionFrames('chain_light', st);
      snapEl.textContent = `当前槽: ${sl ? `${sl.heroName} (Lv.${sl.level} · ${sl.realm} · ${sl.difficulty})` : '-'} | 动作帧: ${actF}f (25fps) | 四抗: 电${st.lightning_resist}% 火${st.fire_resist}% 冰${st.cold_resist}% 毒${st.poison_resist}% | 防御:${st.totalDefense || 0}(闪避${st.est_evade_pct}%)`;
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
    window.addEventListener('error', (ev) => {
      this.pushAlert('JS_ERROR', `${ev.message || 'Runtime Error'} (${ev.lineno || 0}:${ev.colno || 0})`);
    });
    window.addEventListener('unhandledrejection', (ev) => {
      this.pushAlert('PROMISE', ev.reason?.message || String(ev.reason || 'Unhandled Rejection'));
    });

    const openBtn = document.getElementById('btnOpenDevInspector');
    if (openBtn) openBtn.addEventListener('click', () => { closeTopHeaderDrawers(); this.toggleModal(); });
    const closeBtn = document.getElementById('btnCloseDevInspector');
    if (closeBtn) closeBtn.addEventListener('click', () => this.closeModal());
    const auditBtn = document.getElementById('btnDevRunAudit');
    if (auditBtn) auditBtn.addEventListener('click', () => {
      const res = this.runInvariantAudit(false);
      showToast(res.ok ? '✓ 核心引擎与 V4.1 单一数据源不变量体检全部通过（0 异常）！' : `⚠ 检出 ${res.fails} 项不变量偏离，请查看报告`, res.ok ? 'gold' : 'error');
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
    if (chkMirror) chkMirror.addEventListener('change', (e) => {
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
      modal.addEventListener('click', (e) => {
        if (e.target === modal) { this.closeModal(); return; }
        const lvlBtn = (e.target as HTMLElement).closest('.dev-lvl-btn');
        if (lvlBtn) {
          this.setSandboxHeroLevel(Number(lvlBtn.getAttribute('data-dev-set-lvl')) || 88);
        }
      });
    }
  },
});
