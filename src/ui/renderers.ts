import { runStateAudit } from '@/audit/stateAudit';
import { getNextAction } from '@/commands/atcCommands';
import { PHASE_LABELS, REQUEST_PHASES } from '@/data/flights';
import { isEatActiveFor } from '@/engine/routing';
import { getStand, STANDS, state } from '@/state/store';
import type { WeatherMode } from '@/types';
import { byId } from '@/ui/dom';
import { escapeHtml, fmtHHMM, fmtTime } from '@/utils/format';

function renderQueueView(list: HTMLElement): void {
  const q = state.queues;
  const rwyArr = state.runwayDir === 'SOUTH' ? '18L' : '36R';
  const rwyDep = state.runwayDir === 'SOUTH' ? '18R' : '36L';

  const arrHtml = q.arr.length
    ? q.arr
        .map((f) => {
          const tight = f.sepAheadNm !== null && f.sepAheadNm < (f.cat === 'E' ? 3.6 : 2.6);
          const clrBadge = f.clearedLand
            ? '<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">已批着陆</span>'
            : `<button data-quickcmd="CLEAR_LAND" data-qfid="${f.id}" class="quick-cmd-btn px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-300 border border-amber-500/50 font-semibold">批准着陆</button>`;
          return `
        <div data-fid="${f.id}" class="flight-strip-card card-surface border rounded-md p-2 cursor-pointer text-[11px] ${f.id === state.selectedFlightId ? 'border-cyan-400' : ''}">
          <div class="flex items-center justify-between gap-1.5">
            <div class="flex items-center gap-1.5">
              <span class="font-mono-tech font-bold px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">#${f.queuePos}</span>
              <span class="font-mono-tech font-bold">${escapeHtml(f.callsign)}</span>
              <span class="font-mono-tech text-[10px] text-sec">${escapeHtml(f.acType)}·${f.cat}</span>
            </div>
            <div class="flex items-center gap-1">${clrBadge}</div>
          </div>
          <div class="flex items-center justify-between mt-1 font-mono-tech text-[10px] text-sec">
            <span>距${rwyArr} <b>${f.distNm}NM</b> · ${f.altFt}ft · ${Math.round(f.speedKt)}kt</span>
            <span class="${tight ? 'text-rose-400 font-bold' : ''}">${f.sepAheadNm !== null ? `前机 ${f.sepAheadNm}NM` : '领航机'}</span>
          </div>
        </div>`;
        })
        .join('')
    : '<div class="text-[11px] text-mut py-2 text-center">当前无五边进近排队</div>';

  const depHtml = q.dep.length
    ? q.dep
        .map((f) => {
          const act = getNextAction(f);
          return `
        <div data-fid="${f.id}" class="flight-strip-card card-surface border rounded-md p-2 cursor-pointer text-[11px] ${f.id === state.selectedFlightId ? 'border-cyan-400' : ''}">
          <div class="flex items-center justify-between gap-1.5">
            <div class="flex items-center gap-1.5">
              <span class="font-mono-tech font-bold px-1.5 py-0.5 rounded ${f.priorityBoost ? 'bg-amber-500/25 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'}">#${f.queuePos}</span>
              <span class="font-mono-tech font-bold">${escapeHtml(f.callsign)}</span>
              <span class="font-mono-tech text-[10px] text-sec">${escapeHtml(f.acType)} · 位${escapeHtml(f.standId)}</span>
            </div>
            <div class="flex items-center gap-1">
              <button data-prio="${f.id}" class="prio-btn px-1.5 py-0.5 rounded border text-[10px] ${f.priorityBoost ? 'border-amber-400 text-amber-300 bg-amber-500/20' : 'border-sub text-sec hover:text-amber-300'}" title="设为优先放飞序列">优先</button>
              ${act ? `<button data-quickcmd="${act.cmd}" data-qfid="${f.id}" class="quick-cmd-btn px-1.5 py-0.5 rounded border text-[10px] font-semibold ${act.cls}">${act.label}</button>` : ''}
            </div>
          </div>
          <div class="flex items-center justify-between mt-1 text-[10px] text-sec">
            <span>${PHASE_LABELS[f.phase] || f.phase} · ${escapeHtml(f.proc)}</span>
            <span class="font-mono-tech">预计等待 ~${Math.max(1, Math.round(f.etaSec / 60))}m</span>
          </div>
        </div>`;
        })
        .join('')
    : '<div class="text-[11px] text-mut py-2 text-center">当前无离港放飞排队</div>';

  const crossHtml = q.cross.length
    ? q.cross
        .map(
          (f) => `
      <div data-fid="${f.id}" class="flight-strip-card card-surface border rounded-md p-2 cursor-pointer text-[11px]">
        <div class="flex items-center justify-between gap-1.5">
          <div class="flex items-center gap-1.5">
            <span class="font-mono-tech font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">#${f.queuePos}</span>
            <span class="font-mono-tech font-bold">${escapeHtml(f.callsign)}</span>
            <span class="font-mono-tech text-[10px] text-sec">${escapeHtml(f.acType)}(${f.cat}类) → 位${escapeHtml(f.standId)}</span>
          </div>
          ${f.phase === 'HOLD_CROSS' ? `<button data-quickcmd="CLEAR_CROSS" data-qfid="${f.id}" class="quick-cmd-btn px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-semibold">批准穿越</button>` : '<span class="text-cyan-400 text-[10px]">穿越中</span>'}
        </div>
      </div>`,
        )
        .join('')
    : '<div class="text-[11px] text-mut py-1.5 text-center">当前无跑道穿越等待</div>';

  list.innerHTML = `
      <div class="space-y-3">
        <div class="space-y-1.5">
          <div class="flex items-center justify-between text-[11px] font-bold text-cyan-400 px-0.5">
            <span>① 进港五边着陆排队 (${rwyArr})</span>
            <span class="font-mono-tech">${q.arr.length} 架</span>
          </div>
          ${arrHtml}
        </div>
        <div class="space-y-1.5 pt-2 border-t border-sub">
          <div class="flex items-center justify-between text-[11px] font-bold text-emerald-400 px-0.5">
            <span>② 离港放飞排序队列 (${rwyDep})</span>
            <span class="font-mono-tech">${q.dep.length} 架</span>
          </div>
          ${depHtml}
        </div>
        <div class="space-y-1.5 pt-2 border-t border-sub">
          <div class="flex items-center justify-between text-[11px] font-bold text-amber-400 px-0.5">
            <span>③ 西跑道穿越等待队列</span>
            <span class="font-mono-tech">${q.cross.length} 架</span>
          </div>
          ${crossHtml}
        </div>
      </div>`;
}

export function renderFlightStrips(): void {
  const list = byId('flightStripList');
  if (state.stripFilter === 'QUEUE') {
    renderQueueView(list);
    return;
  }
  const filtered = state.flights.filter((f) => {
    if (state.stripFilter === 'ARR') return f.dir === 'ARR';
    if (state.stripFilter === 'DEP') return f.dir === 'DEP';
    if (state.stripFilter === 'HOLD') return REQUEST_PHASES.includes(f.phase) || f.userHold;
    return true;
  });

  if (!filtered.length) {
    list.innerHTML = '<div class="text-center text-xs text-sec py-8">当前筛选条件下暂无航班</div>';
    return;
  }

  list.innerHTML = filtered
    .map((f) => {
      const isSel = f.id === state.selectedFlightId;
      const isReq = REQUEST_PHASES.includes(f.phase) || f.userHold;
      const dirColor =
        f.dir === 'ARR'
          ? 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30'
          : 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30';
      const phaseColor = isReq
        ? 'text-amber-400'
        : f.phase === 'TURNAROUND'
          ? 'text-violet-400'
          : 'text-sec';
      const nextAct = getNextAction(f);

      return `
        <div data-fid="${f.id}" class="flight-strip-card card-surface border rounded-lg p-2.5 cursor-pointer transition ${isSel ? 'border-cyan-400 ring-1 ring-cyan-400/40' : ''}">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="font-mono-tech font-bold text-xs ${isSel ? 'text-cyan-400' : ''}">${escapeHtml(f.callsign)}</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded border font-medium ${dirColor}">${f.dir === 'ARR' ? '进港' : '离港'}</span>
              <span class="font-mono-tech text-[10px] px-1 py-0.5 rounded bg-slate-500/15 text-sec">${escapeHtml(f.acType)}·${f.cat}</span>
            </div>
            <span class="font-mono-tech text-[10px] font-semibold text-sec shrink-0">${f.terminal} 位${escapeHtml(f.standId)}/口${escapeHtml(f.gate)}</span>
          </div>
          <div class="flex items-center justify-between mt-1.5 gap-2 text-[11px]">
            <span class="text-sec truncate">${escapeHtml(f.airline)} · ${escapeHtml(f.route)}</span>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="font-medium ${phaseColor}">${f.userHold ? '原地等待' : PHASE_LABELS[f.phase] || f.phase}</span>
              ${nextAct ? `<button data-quickcmd="${nextAct.cmd}" data-qfid="${f.id}" class="quick-cmd-btn px-1.5 py-0.5 rounded border text-[10px] font-semibold transition ${nextAct.cls}">${nextAct.label}</button>` : ''}
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

export function renderControlPanel(): void {
  const ac = state.flights.find((f) => f.id === state.selectedFlightId);
  const emptyEl = byId('noAcSelected');
  const contentEl = byId('acControlContent');

  if (!ac) {
    emptyEl.classList.remove('hidden');
    contentEl.classList.add('hidden');
    return;
  }

  emptyEl.classList.add('hidden');
  contentEl.classList.remove('hidden');

  byId('ctlCallsign').textContent = ac.callsign;
  byId('ctlTypeBadge').textContent = `${ac.acType} · ${ac.cat === 'E' ? 'E类宽体' : 'C类窄体'}`;
  byId('ctlSquawk').textContent = `SQ ${ac.squawk}`;
  const dirEl = byId('ctlDirBadge');
  dirEl.textContent = ac.dir === 'ARR' ? '进港' : '离港';
  dirEl.className =
    ac.dir === 'ARR'
      ? 'text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-400 font-semibold'
      : 'text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-semibold';

  byId('ctlRouteInfo').textContent =
    `${ac.airline} · ${ac.dir === 'ARR' ? `${ac.route} → SHA ${ac.terminal}` : `SHA ${ac.terminal} → ${ac.route}`}`;
  byId('ctlPhase').textContent = ac.userHold ? '人工原地等待' : PHASE_LABELS[ac.phase] || ac.phase;
  byId('ctlAltVs').textContent =
    ac.altFt > 0 ? `${ac.altFt} ft · ${ac.vsFpm > 0 ? '+' : ''}${ac.vsFpm}` : 'GND · 0 fpm';
  byId('ctlTelemetry').textContent =
    `${Math.round(ac.speedKt)} kt · ${String(Math.round(ac.heading)).padStart(3, '0')}°`;
  byId('ctlStandProc').textContent = `位${ac.standId} / 口${ac.gate}`;
  const qLbl =
    ac.queueType === 'ARR'
      ? `进近 #${ac.queuePos}`
      : ac.queueType === 'DEP'
        ? `起飞 #${ac.queuePos}`
        : ac.queueType === 'CROSS'
          ? `穿越 #${ac.queuePos}`
          : '非排队';
  const etaLbl = ac.etaSec > 0 ? `${Math.max(1, Math.round(ac.etaSec / 60))}m` : '--';
  byId('ctlQueueEta').textContent = `${qLbl} · ${etaLbl}`;
  const distLbl =
    ac.queueType === 'ARR' ? `${ac.distNm} NM` : ac.queueType === 'DEP' ? `${ac.distNm} m` : '--';
  const sepLbl = ac.sepAheadNm !== null ? `${ac.sepAheadNm} NM` : '--';
  byId('ctlDistSep').textContent = `${distLbl} / ${sepLbl}`;

  byId('ctlProcLine').innerHTML =
    `<span>程序：${escapeHtml(ac.proc)} · ${escapeHtml(ac.wakeCat)}</span><span>频率：<b class="text-cyan-400">${escapeHtml(ac.activeFreq)}</b></span>`;

  // Populate A-CDM Timestamps Card
  const hasPekFlow = state.pekFlowControl && ac.dir === 'DEP' && ac.route.startsWith('PEK');
  const delayMin = ac.ctotDelayMin + (hasPekFlow ? 15 : 0);
  const delayBadge = byId('ctlDelayBadge');
  if (ac.emergency) {
    delayBadge.textContent = '7700 优先特情';
    delayBadge.className =
      'font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-300 border border-rose-500/50 font-bold';
  } else if (delayMin > 0) {
    delayBadge.textContent = `流控延误 +${delayMin}m`;
    delayBadge.className =
      'font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40';
  } else {
    delayBadge.textContent = '准点运行';
    delayBadge.className =
      'font-mono-tech text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
  }

  if (ac.dir === 'ARR') {
    byId('lblTime1').textContent = 'ALDT';
    byId('valTime1').textContent = fmtHHMM(state.simTimeSec + Math.max(30, ac.etaSec));
    byId('lblTime2').textContent = 'EIBT';
    byId('valTime2').textContent = fmtHHMM(state.simTimeSec + Math.max(240, ac.etaSec + 210));
    byId('lblTime3').textContent = 'SIBT';
    byId('valTime3').textContent = fmtHHMM(ac.sibtSec);
    byId('lblTime4').textContent = '绕滑';
    byId('valTime4').textContent =
      ac.terminal === 'T2' ? (isEatActiveFor(ac) ? '绕滑' : '穿越') : 'T1东';
  } else {
    byId('lblTime1').textContent = 'TOBT';
    byId('valTime1').textContent = fmtHHMM(ac.tobtSec);
    byId('lblTime2').textContent = 'TSAT';
    byId('valTime2').textContent = fmtHHMM(ac.tsatSec + delayMin * 60);
    byId('lblTime3').textContent = 'CTOT';
    byId('valTime3').textContent = fmtHHMM(ac.ctotSec + delayMin * 60);
    byId('lblTime4').textContent = '流控';
    byId('valTime4').textContent = hasPekFlow ? 'PEK限流' : delayMin > 0 ? `+${delayMin}m` : '正常';
  }

  // Workflow & A-CDM 6-Step Progress
  if (ac.phase === 'TURNAROUND') {
    byId('ctlFlowTitle').textContent = 'A-CDM 过站保障 6 节点';
    const pct = Math.round(ac.acdmPct);
    byId('ctlAcdmPct').textContent = `${pct}%`;
    byId('ctlAcdmBar').style.width = `${pct}%`;
    const steps = [
      { label: '1.上轮挡', done: pct >= 12 },
      { label: '2.旅客下客', done: pct >= 28 },
      { label: '3.清洁配餐', done: pct >= 48 },
      { label: '4.加油行李', done: pct >= 68 },
      { label: '5.旅客登机', done: pct >= 86 },
      { label: '6.关舱门', done: pct >= 98 },
    ];
    byId('ctlAcdmSteps').innerHTML = steps
      .map(
        (st) => `
        <div class="py-1 rounded border ${st.done ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400 font-medium' : 'border-sub text-mut'}">${st.label}</div>
      `,
      )
      .join('');
  } else if (ac.dir === 'DEP') {
    byId('ctlFlowTitle').textContent = '离港请求与放行 6 节点';
    const order = [
      'REQ_CLR',
      'REQ_PUSH',
      'PUSHBACK',
      'REQ_TAXI',
      'TAXI_OUT',
      'HOLD_SHORT',
      'LINE_UP',
      'TAKEOFF',
    ];
    const idx = Math.max(0, order.indexOf(ac.phase));
    const pct = Math.min(100, Math.round(((idx + 1) / order.length) * 100));
    byId('ctlAcdmPct').textContent = `${pct}%`;
    byId('ctlAcdmBar').style.width = `${pct}%`;
    const steps = [
      { label: '1.航路放行', done: ac.clearedClr },
      { label: '2.推出开车', done: ac.clearedPush },
      { label: '3.地面滑出', done: ac.clearedTaxi },
      { label: '4.跑道等待', done: ['HOLD_SHORT', 'LINE_UP', 'TAKEOFF'].includes(ac.phase) },
      { label: '5.进道对正', done: ac.clearedLineUp },
      { label: '6.起飞离场', done: ac.clearedTakeoff },
    ];
    byId('ctlAcdmSteps').innerHTML = steps
      .map(
        (st) => `
        <div class="py-1 rounded border ${st.done ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400 font-medium' : 'border-sub text-mut'}">${st.label}</div>
      `,
      )
      .join('');
  } else {
    byId('ctlFlowTitle').textContent = '进港着陆与入位 6 节点';
    const steps = [
      { label: '1.五边进近', done: true },
      { label: '2.着陆许可', done: ac.clearedLand },
      {
        label: '3.着陆滑跑',
        done: ['LANDING', 'VACATING', 'TAXI_IN', 'HOLD_CROSS', 'CROSSING'].includes(ac.phase),
      },
      {
        label: '4.快滑脱离',
        done: ['VACATING', 'TAXI_IN', 'HOLD_CROSS', 'CROSSING'].includes(ac.phase),
      },
      {
        label: ac.usedEat ? '5.圆弧绕滑' : '5.穿越西道',
        done: ['TAXI_IN', 'CROSSING'].includes(ac.phase),
      },
      { label: '6.入位上挡', done: false },
    ];
    const doneCnt = steps.filter((s) => s.done).length;
    const pct = Math.round((doneCnt / steps.length) * 100);
    byId('ctlAcdmPct').textContent = `${pct}%`;
    byId('ctlAcdmBar').style.width = `${pct}%`;
    byId('ctlAcdmSteps').innerHTML = steps
      .map(
        (st) => `
        <div class="py-1 rounded border ${st.done ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-400 font-medium' : 'border-sub text-mut'}">${st.label}</div>
      `,
      )
      .join('');
  }

  byId<HTMLInputElement>('chkAcManualLock').checked = ac.manualLock;

  const sel = byId<HTMLSelectElement>('selReassignStand');
  if (sel.dataset.forFlight !== String(ac.id)) {
    sel.dataset.forFlight = String(ac.id);
    const compatible = STANDS.filter((s) => !s.maintenance && (ac.cat === 'C' || s.maxCat === 'E'));
    sel.innerHTML = compatible
      .map((s) => {
        const busy =
          (s.occupiedBy && s.occupiedBy !== ac.id) || (s.reservedBy && s.reservedBy !== ac.id);
        return `<option value="${s.id}" ${s.id === ac.standId ? 'selected' : ''} ${busy ? 'disabled' : ''}>${s.terminal} 位${s.id}/口${s.gate} (${s.maxCat}${busy ? '·占' : ''})</option>`;
      })
      .join('');
  }
}

export function renderStandDirectory(): void {
  const occ = STANDS.filter((s) => s.occupiedBy).length;
  const res = STANDS.filter((s) => !s.occupiedBy && s.reservedBy).length;
  const maint = STANDS.filter((s) => s.maintenance).length;
  const free = STANDS.length - occ - res - maint;

  byId('stSumOcc').textContent = String(occ);
  byId('stSumRes').textContent = String(res);
  byId('stSumFree').textContent = String(free);
  byId('stSumMaint').textContent = String(maint);

  const list = byId('standDirectoryList');
  const filtered = STANDS.filter((s) => {
    if (state.standFilter === 'T2') return s.terminal === 'T2';
    if (state.standFilter === 'T1') return s.terminal === 'T1';
    if (state.standFilter === 'OCC') return Boolean(s.occupiedBy || s.reservedBy);
    return true;
  });

  list.innerHTML = filtered
    .map((s) => {
      const ac = state.flights.find((f) => f.id === s.occupiedBy || f.id === s.reservedBy);
      let badge =
        '<span class="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">空闲</span>';
      if (s.maintenance) {
        badge =
          '<span class="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-500/30">维护</span>';
      } else if (s.occupiedBy) {
        badge = `<span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold">占用 · ${ac ? escapeHtml(ac.callsign) : ''}</span>`;
      } else if (s.reservedBy) {
        badge = `<span class="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">预留 · ${ac ? escapeHtml(ac.callsign) : ''}</span>`;
      }

      return `
        <div data-sid="${s.id}" class="stand-dir-row card-surface border rounded-lg px-2.5 py-2 cursor-pointer flex items-center justify-between gap-2 text-[11px]">
          <div>
            <div class="font-mono-tech font-bold">
              ${s.terminal} 机位 ${s.id}
              <span class="text-cyan-400 font-semibold ml-1">登机口 ${s.gate}</span>
              <span class="text-[10px] text-mut font-normal ml-1">${s.maxCat}类·${s.kind}</span>
            </div>
            <div class="text-[10px] text-sec mt-0.5">${s.zone}</div>
          </div>
          <div class="shrink-0 font-mono-tech text-[10px]">${badge}</div>
        </div>
      `;
    })
    .join('');
}

export function renderAuditPanel(): void {
  const checks = state.auditResults;
  const el = byId('auditCheckList');
  el.innerHTML = checks
    .map(
      (c) => `
      <div class="card-surface border rounded-lg p-2.5 ${c.ok ? 'border-emerald-500/30' : 'border-rose-500/50 bg-rose-500/10'}">
        <div class="flex items-center justify-between gap-2">
          <span class="font-semibold">${c.title}</span>
          <span class="font-mono-tech text-[10px] px-1.5 py-0.5 rounded ${c.ok ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}">
            ${c.ok ? '✓ 通过' : '⚠ 异常'}
          </span>
        </div>
        <div class="text-[11px] text-sec mt-1 leading-relaxed">${c.detail}</div>
      </div>
    `,
    )
    .join('');
}

export function renderLogs(): void {
  const el = byId('atcLogList');
  el.innerHTML = state.logs
    .map((l) => {
      const col =
        l.level === 'success'
          ? 'text-emerald-400'
          : l.level === 'warn'
            ? 'text-amber-400'
            : l.level === 'error'
              ? 'text-rose-400'
              : 'text-cyan-400';
      return `
        <div class="card-surface border rounded px-2 py-1.5 leading-snug">
          <div class="flex items-center justify-between text-[10px] text-mut mb-0.5">
            <span>${escapeHtml(l.freq)}</span>
            <span>${escapeHtml(l.time)}</span>
          </div>
          <div><span class="font-bold ${col}">[${escapeHtml(l.callsign)}]</span> <span class="text-primary">${escapeHtml(l.msg)}</span></div>
        </div>
      `;
    })
    .join('');
}

export function renderStandPopup(): void {
  const popup = byId('standPopup');
  if (!state.selectedStandId) {
    popup.classList.add('hidden');
    return;
  }
  const s = getStand(state.selectedStandId);
  if (!s) return;

  popup.classList.remove('hidden');
  byId('standPopupTitle').textContent = `${s.terminal} 机位 ${s.id} / 登机口 ${s.gate}`;
  const occAc = state.flights.find((f) => f.id === s.occupiedBy || f.id === s.reservedBy);
  const statusTxt = s.maintenance
    ? '维护关闭'
    : s.occupiedBy
      ? `已占用 (${occAc ? `${escapeHtml(occAc.callsign)} · ${PHASE_LABELS[occAc.phase]}` : ''})`
      : s.reservedBy
        ? `进港预留 (${occAc ? escapeHtml(occAc.callsign) : ''})`
        : '空闲可用';
  byId('standPopupMeta').innerHTML = `
      <div>区域：${s.zone} (${s.kind})</div>
      <div>最大翼展等级：${s.maxCat === 'E' ? 'E类 (可停 B777/B787/A350)' : 'C类 (A320/B737/C919)'}</div>
      <div>当前状态：<span class="font-semibold text-primary">${statusTxt}</span></div>
    `;
  const btnAc = byId('btnInspectStandAc');
  if (occAc) {
    btnAc.classList.remove('hidden');
    btnAc.dataset.fid = String(occAc.id);
  } else {
    btnAc.classList.add('hidden');
  }
  byId('btnToggleStandMaint').textContent = s.maintenance ? '恢复机位可用' : '设为维护关闭';
}

export function syncUI(): void {
  byId('kpiClock').textContent = fmtTime(state.simTimeSec);
  byId('tabCountFlights').textContent = String(state.flights.length);

  const occCount = STANDS.filter((s) => s.occupiedBy).length;
  const resCount = STANDS.filter((s) => !s.occupiedBy && s.reservedBy).length;
  const maintCount = STANDS.filter((s) => s.maintenance).length;
  const freeCount = STANDS.length - occCount - resCount - maintCount;
  const holdingCount = state.flights.filter(
    (f) => REQUEST_PHASES.includes(f.phase) || f.userHold,
  ).length;

  byId('kpiStands').textContent = String(occCount);
  byId('kpiReserved').textContent = String(resCount);
  byId('kpiFree').textContent = String(freeCount);
  byId('kpiMaint').textContent = String(maintCount);
  byId('kpiHolding').textContent = String(holdingCount);

  const flowMap: Record<number, number> = { 1: 30, 2: 45, 3: 59 };
  byId('kpiHourly').textContent = String(flowMap[state.flowLevel] || 45);

  const totalWestArr = state.stats.eatUsedCount + state.stats.crossUsedCount;
  const eatPct = totalWestArr > 0 ? Math.round((state.stats.eatUsedCount / totalWestArr) * 100) : 0;
  byId('kpiEatRate').textContent = `${eatPct}%`;

  // Audit badge sync
  const checks = runStateAudit(false);
  const passCount = checks.filter((c) => c.ok).length;
  const allOk = passCount === checks.length;
  byId('lblAuditBadge').textContent = `校对 ${passCount}/${checks.length}`;
  byId('btnAuditBadge').className = allOk
    ? 'px-2 py-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 transition text-[11px] font-semibold flex items-center gap-1'
    : 'px-2 py-1 rounded-md border border-rose-500/50 bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 transition text-[11px] font-semibold flex items-center gap-1';
  byId('tabAuditDot').className =
    `w-1.5 h-1.5 rounded-full ${allOk ? 'bg-emerald-400' : 'bg-rose-500 pulse-dot'}`;

  byId('hdrRunwayMode').textContent =
    state.runwayDir === 'SOUTH' ? '向南运行 · 18L落 / 18R起' : '向北运行 · 36R落 / 36L起';
  const eatActive = state.eatEnabled && state.weather !== 'LVP';
  byId('hdrEatStatus').textContent = eatActive
    ? '绕滑道启用 (C类免穿跑道)'
    : state.weather === 'LVP'
      ? 'LVP低能见度 · 绕滑强制关闭'
      : '全穿越跑道模式';

  const wMap: Record<WeatherMode, string> = {
    CAVOK: state.runwayDir === 'SOUTH' ? '190° / 8kt · CAVOK' : '010° / 9kt · CAVOK',
    RAIN: state.runwayDir === 'SOUTH' ? '185° / 14kt · 中雨湿滑' : '015° / 13kt · 中雨湿滑',
    LVP: state.runwayDir === 'SOUTH' ? '180° / 5kt · RVR 350m LVP' : '360° / 5kt · RVR 350m LVP',
  };
  byId('mapWeatherBadge').textContent = wMap[state.weather];

  byId('rwslEastDot').className =
    `w-2 h-2 rounded-full ${state.rwsl.eastActive ? 'bg-rose-500' : 'bg-emerald-400'}`;
  byId('rwslWestDot').className =
    `w-2 h-2 rounded-full ${state.rwsl.westActive ? 'bg-rose-500' : 'bg-emerald-400'}`;

  // Update Floating Landing Request Alert Banner
  const q = state.queues;
  const reqLandAc = q.arr.find((f) => f.phase === 'REQ_LAND' && !f.clearedLand);
  const laBanner = byId('landingAlertBanner');
  if (reqLandAc) {
    laBanner.classList.remove('hidden');
    laBanner.dataset.fid = String(reqLandAc.id);
    const rwyArr = state.runwayDir === 'SOUTH' ? '18L' : '36R';
    byId('laCallsign').textContent = reqLandAc.callsign;
    byId('laTitle').textContent = `请求 ${rwyArr} 着陆许可`;
    byId('laRank').textContent = `#${reqLandAc.queuePos || 1}`;
    const sepTxt =
      reqLandAc.sepAheadNm !== null ? `前机间隔 ${reqLandAc.sepAheadNm} NM` : '五边首机';
    byId('laMeta').textContent =
      `距入口 ${reqLandAc.distNm} NM · ${reqLandAc.altFt} ft · ${Math.round(reqLandAc.speedKt)} kt · ${sepTxt}`;
  } else {
    laBanner.classList.add('hidden');
  }

  // Update Emergency / FOD / Flow Control Banner
  const emgAc = state.flights.find((f) => f.emergency);
  const emgEl = byId('emergencyBanner');
  if (state.fodPatrol.active) {
    emgEl.classList.remove('hidden');
    byId('emgBannerText').textContent =
      `东跑道 FOD 巡检关闭中（场务01 在道 · 剩余 ${Math.ceil(state.fodPatrol.timer)}s）`;
  } else if (emgAc) {
    emgEl.classList.remove('hidden');
    byId('emgBannerText').textContent =
      `7700 机载特情：${emgAc.callsign} (${emgAc.acType}) 优先着陆 #1 · 距入口 ${emgAc.distNm} NM`;
  } else if (state.pekFlowControl) {
    emgEl.classList.remove('hidden');
    byId('emgBannerText').textContent = '京沪航路流控生效：PEK 方向离港航班 CTOT 顺延 +15 分钟';
  } else {
    emgEl.classList.add('hidden');
  }

  // Update Bottom Queue Summary Pill & Selected Aircraft Live Telemetry Bar
  byId('qPillArr').textContent = String(q.arr.length);
  byId('qPillDep').textContent = String(q.dep.length);
  byId('qPillCross').textContent = String(q.cross.length);
  const selAc = state.flights.find((f) => f.id === state.selectedFlightId);
  const mtBox = byId('mapLiveTelemetry');
  if (selAc) {
    mtBox.classList.remove('hidden');
    byId('mtCallsign').textContent = `${selAc.callsign} (${selAc.acType})`;
    byId('mtAlt').textContent = selAc.altFt > 0 ? `ALT ${selAc.altFt}ft` : 'ALT GND';
    byId('mtSpd').textContent = `GS ${Math.round(selAc.speedKt)}kt`;
    byId('mtFreq').textContent = selAc.activeFreq;
    byId('mtQueue').textContent =
      selAc.queueType === 'ARR'
        ? `进近#${selAc.queuePos}`
        : selAc.queueType === 'DEP'
          ? `起飞#${selAc.queuePos}`
          : selAc.queueType === 'CROSS'
            ? `穿越#${selAc.queuePos}`
            : `位${selAc.standId}`;
  } else {
    mtBox.classList.add('hidden');
  }

  if (state.activeTab === 'strips') renderFlightStrips();
  if (state.activeTab === 'control') renderControlPanel();
  if (state.activeTab === 'stands') renderStandDirectory();
  if (state.activeTab === 'audit') renderAuditPanel();
  if (state.selectedStandId) renderStandPopup();
}
