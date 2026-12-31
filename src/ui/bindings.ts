import { runStateAudit } from '@/audit/stateAudit';
import { issueCommand } from '@/commands/atcCommands';
import { RWY_EAST, WORLD_H } from '@/data/airport';
import { createFlight } from '@/engine/flightFactory';
import { buildArrivalRoute, buildDepartureRoute } from '@/engine/routing';
import { computeQueuesAndTelemetry } from '@/engine/simulation';
import {
  fitCamera,
  focusWorldPoint,
  initRenderer,
  resizeCanvas,
  screenToWorld,
  zoomAt,
} from '@/renderer/radarRenderer';
import { getStand, STANDS, state } from '@/state/store';
import type {
  AircraftCategory,
  AtcCommand,
  FlightDirection,
  FlowLevel,
  MapLayers,
  RunwayDirection,
  StandFilter,
  StripFilter,
  TabName,
  TerminalId,
  WeatherMode,
} from '@/types';
import { byId } from '@/ui/dom';
import { refreshIcons } from '@/ui/icons';
import {
  renderAuditPanel,
  renderFlightStrips,
  renderLogs,
  renderStandDirectory,
  renderStandPopup,
  syncUI,
} from '@/ui/renderers';
import { fmtHHMM } from '@/utils/format';
import { addLog, showToast } from '@/utils/logger';
import { dist } from '@/utils/math';

export function switchTab(tabName: TabName): void {
  state.activeTab = tabName;
  document.querySelectorAll<HTMLElement>('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  document.querySelectorAll<HTMLElement>('.tab-panel').forEach((p) => {
    p.classList.add('hidden');
  });
  byId(`panel-${tabName}`).classList.remove('hidden');
  if (tabName === 'logs') renderLogs();
  syncUI();
}

export function bindEvents(): void {
  const { canvas, container } = initRenderer();

  document.querySelectorAll<HTMLElement>('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab as TabName | undefined;
      if (tab) switchTab(tab);
    });
  });

  byId('kpiStandBox').addEventListener('click', () => switchTab('stands'));
  byId('btnAuditBadge').addEventListener('click', () => switchTab('audit'));

  // Landing Alert Banner quick buttons
  const getLaAc = () =>
    state.flights.find((f) => f.id === Number(byId('landingAlertBanner').dataset.fid));
  byId('btnLaClear').addEventListener('click', () => issueCommand(getLaAc(), 'CLEAR_LAND', false));
  byId('btnLaContinue').addEventListener('click', () =>
    issueCommand(getLaAc(), 'CONTINUE_APP', false),
  );
  byId('btnLaGoAround').addEventListener('click', () =>
    issueCommand(getLaAc(), 'GO_AROUND', false),
  );

  // Map Queue Pill -> opens Queue view directly
  byId('btnMapQueuePill').addEventListener('click', () => {
    switchTab('strips');
    const qFilterBtn = document.querySelector<HTMLElement>('.filter-btn[data-filter="QUEUE"]');
    if (qFilterBtn) qFilterBtn.click();
  });

  // Flight strip click, priority toggle & quick-action button (delegated)
  byId('flightStripList').addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const pBtn = target.closest<HTMLElement>('.prio-btn');
    if (pBtn) {
      e.stopPropagation();
      const ac = state.flights.find((f) => f.id === Number(pBtn.dataset.prio));
      if (ac) {
        ac.priorityBoost = !ac.priorityBoost;
        computeQueuesAndTelemetry();
        showToast(
          ac.priorityBoost
            ? `已将 ${ac.callsign} 设为优先放飞序列`
            : `已取消 ${ac.callsign} 优先排序`,
          'info',
        );
        syncUI();
      }
      return;
    }

    const qBtn = target.closest<HTMLElement>('.quick-cmd-btn');
    if (qBtn) {
      e.stopPropagation();
      const ac = state.flights.find((f) => f.id === Number(qBtn.dataset.qfid));
      const cmd = qBtn.dataset.quickcmd as AtcCommand | undefined;
      if (cmd) issueCommand(ac, cmd, false);
      return;
    }

    const card = target.closest<HTMLElement>('.flight-strip-card');
    if (!card) return;
    state.selectedFlightId = Number(card.dataset.fid);
    state.selectedStandId = null;
    byId('standPopup').classList.add('hidden');
    switchTab('control');
  });

  // Stand directory click (delegated)
  byId('standDirectoryList').addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const row = target.closest<HTMLElement>('.stand-dir-row');
    if (!row) return;
    const s = getStand(row.dataset.sid);
    if (!s) return;
    state.selectedStandId = s.id;
    focusWorldPoint(s.x, s.y);
    renderStandPopup();
  });

  document.querySelectorAll<HTMLElement>('.stfilter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.standFilter = (btn.dataset.stfilter as StandFilter) || 'ALL';
      document.querySelectorAll<HTMLElement>('.stfilter-btn').forEach((b) => {
        b.className =
          b === btn
            ? 'stfilter-btn px-2 py-1 rounded text-[11px] font-semibold bg-cyan-500/20 text-cyan-400 border border-cyan-500/40'
            : 'stfilter-btn px-2 py-1 rounded text-[11px] font-medium card-surface border text-sec';
      });
      renderStandDirectory();
    });
  });

  // Audit Manual Fix button
  byId('btnRunAuditFix').addEventListener('click', () => {
    const res = runStateAudit(true);
    const passed = res.filter((r) => r.ok).length;
    renderAuditPanel();
    syncUI();
    showToast(
      `全量状态校对完成：${passed}/${res.length} 项合规通过`,
      passed === res.length ? 'success' : 'warn',
    );
  });

  // Strip Filters
  document.querySelectorAll<HTMLElement>('.filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.stripFilter = (btn.dataset.filter as StripFilter) || 'ALL';
      document.querySelectorAll<HTMLElement>('.filter-btn').forEach((b) => {
        b.className =
          b === btn
            ? 'filter-btn px-2 py-1 rounded text-[11px] font-semibold bg-cyan-500/20 text-cyan-400 border border-cyan-500/40'
            : 'filter-btn px-2 py-1 rounded text-[11px] font-medium card-surface border text-sec';
      });
      renderFlightStrips();
    });
  });

  byId('btnQuickSpawn').addEventListener('click', () => switchTab('config'));

  // Auto / Manual Mode Toggle
  byId('btnAutoToggle').addEventListener('click', () => {
    state.autoMode = !state.autoMode;
    const btn = byId('btnAutoToggle');
    const lbl = byId('lblAutoMode');
    if (state.autoMode) {
      lbl.textContent = '自动调度';
      btn.className =
        'px-2 py-1 rounded text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 hover:bg-emerald-500/30 transition flex items-center gap-1';
      showToast('已切换为全自动调度：系统将自动批复放行、推出、滑出与起降请求', 'success');
    } else {
      lbl.textContent = '人工管制';
      btn.className =
        'px-2 py-1 rounded text-xs font-semibold bg-amber-500/20 text-amber-400 border border-amber-500/40 hover:bg-amber-500/30 transition flex items-center gap-1';
      showToast('已切换为人工管制：所有放行、推出、滑出、穿越与起降需手动批复', 'warn');
    }
  });

  // Speed buttons
  document.querySelectorAll<HTMLElement>('.speed-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.speed = Number(btn.dataset.speed);
      document.querySelectorAll<HTMLElement>('.speed-btn').forEach((b) => {
        b.className =
          b === btn
            ? 'speed-btn px-1.5 py-1 rounded bg-cyan-500/25 text-cyan-400 font-semibold transition'
            : 'speed-btn px-1.5 py-1 rounded hover:bg-slate-500/20 transition';
      });
    });
  });

  // Theme toggle
  byId('btnThemeToggle').addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    document.body.classList.toggle('theme-light', state.theme === 'light');
    const icon = byId('iconTheme');
    icon.setAttribute('data-lucide', state.theme === 'dark' ? 'sun' : 'moon');
    refreshIcons();
  });

  // Aircraft Manual Command Buttons
  document.querySelectorAll<HTMLElement>('.cmd-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ac = state.flights.find((f) => f.id === state.selectedFlightId);
      const cmd = btn.dataset.cmd as AtcCommand | undefined;
      if (cmd) issueCommand(ac, cmd, false);
    });
  });

  byId<HTMLInputElement>('chkAcManualLock').addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    const ac = state.flights.find((f) => f.id === state.selectedFlightId);
    if (ac) {
      ac.manualLock = input.checked;
      showToast(
        ac.manualLock ? `${ac.callsign} 已锁定单机人工接管` : `${ac.callsign} 已交回自动调度`,
        'info',
      );
    }
  });

  byId('btnCenterSelected').addEventListener('click', () => {
    const ac = state.flights.find((f) => f.id === state.selectedFlightId);
    if (!ac) return;
    focusWorldPoint(ac.x, ac.y);
  });

  byId('btnApplyStand').addEventListener('click', () => {
    const ac = state.flights.find((f) => f.id === state.selectedFlightId);
    const sel = byId<HTMLSelectElement>('selReassignStand');
    const newStandId = sel.value;
    if (!ac || !newStandId || newStandId === ac.standId) return;
    const oldStand = getStand(ac.standId);
    const newStand = getStand(newStandId);
    if (!newStand || newStand.maintenance || newStand.occupiedBy || newStand.reservedBy) {
      showToast('目标机位不可用', 'error');
      return;
    }
    if (oldStand) {
      if (oldStand.reservedBy === ac.id) oldStand.reservedBy = null;
      if (oldStand.occupiedBy === ac.id) oldStand.occupiedBy = null;
    }
    ac.standId = newStand.id;
    ac.gate = newStand.gate;
    ac.terminal = newStand.terminal;
    if (ac.dir === 'ARR') {
      newStand.reservedBy = ac.id;
      if (ac.phase === 'APPROACH' || ac.phase === 'REQ_LAND') {
        ac.waypoints = buildArrivalRoute(ac, newStand);
        ac.wpIdx = 0;
      } else {
        ac.waypoints = [
          { x: newStand.twyX, y: ac.y, phase: 'TAXI_IN', spd: 16 },
          { x: newStand.twyX, y: newStand.y, phase: 'TAXI_IN', spd: 16 },
          { x: newStand.x, y: newStand.y, phase: 'TURNAROUND', spd: 7 },
        ];
        ac.wpIdx = 0;
      }
    } else {
      newStand.occupiedBy = ac.id;
      ac.x = newStand.x;
      ac.y = newStand.y;
      ac.heading = newStand.heading;
      ac.waypoints = buildDepartureRoute(ac, newStand);
      ac.wpIdx = 0;
    }
    addLog(
      '121.550 机坪',
      ac.callsign,
      `机位变更为 ${newStand.terminal} 机位${newStand.id}(登机口${newStand.gate})。`,
      'info',
    );
    showToast(`${ac.callsign} 已改派至 位${newStand.id}/口${newStand.gate}`, 'success');
    sel.dataset.forFlight = '';
    syncUI();
  });

  byId('btnToggleAcEat').addEventListener('click', () => {
    const ac = state.flights.find((f) => f.id === state.selectedFlightId);
    if (!ac || ac.dir !== 'ARR' || ac.terminal !== 'T2') {
      showToast('仅进港前往 T2 西机坪的航班支持切换绕滑/穿越', 'warn');
      return;
    }
    if (ac.cat === 'E') {
      showToast('E类宽体机受翼展与垂尾高度限制，禁止进入绕滑道！', 'error');
      return;
    }
    ac.forceCross = ac.usedEat ? true : false;
    const stand = getStand(ac.standId);
    if ((ac.phase === 'APPROACH' || ac.phase === 'REQ_LAND') && stand) {
      ac.waypoints = buildArrivalRoute(ac, stand);
      ac.wpIdx = 0;
    }
    showToast(
      ac.forceCross ? `${ac.callsign} 改为穿越西跑道模式` : `${ac.callsign} 改为圆弧绕滑模式`,
      'info',
    );
  });

  // Runway Direction
  const setRunwayDir = (dir: RunwayDirection) => {
    if (state.runwayDir === dir) return;
    state.runwayDir = dir;
    const btnS = byId('cfgDirSouth');
    const btnN = byId('cfgDirNorth');
    const onCls =
      'py-2 px-2 rounded border border-cyan-500/50 bg-cyan-500/20 text-cyan-400 font-semibold transition';
    const offCls =
      'py-2 px-2 rounded border border-sub card-surface text-sec hover:border-cyan-500/40 transition';
    btnS.className = dir === 'SOUTH' ? onCls : offCls;
    btnN.className = dir === 'NORTH' ? onCls : offCls;
    addLog(
      '132.250 ATIS',
      'ZSSS',
      `跑道运行方向切换为${dir === 'SOUTH' ? '向南运行 (18L落 / 18R起)' : '向北运行 (36R落 / 36L起)'}。`,
      'warn',
    );
    showToast(`已切换为${dir === 'SOUTH' ? '向南运行 (18L/18R)' : '向北运行 (36R/36L)'}`, 'info');
    syncUI();
  };
  byId('cfgDirSouth').addEventListener('click', () => setRunwayDir('SOUTH'));
  byId('cfgDirNorth').addEventListener('click', () => setRunwayDir('NORTH'));

  byId<HTMLInputElement>('cfgEatToggle').addEventListener('change', (e) => {
    state.eatEnabled = (e.target as HTMLInputElement).checked;
    addLog(
      '118.100 塔台',
      'ZSSS',
      state.eatEnabled
        ? '南/北绕滑道开放，C类落地西机坪航班启用绕滑。'
        : '绕滑道关闭，所有进西机坪航班转穿越模式。',
      'warn',
    );
    syncUI();
  });

  document.querySelectorAll<HTMLElement>('.weather-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.weather = (btn.dataset.weather as WeatherMode) || 'CAVOK';
      document.querySelectorAll<HTMLElement>('.weather-btn').forEach((b) => {
        b.className =
          b === btn
            ? 'weather-btn py-1.5 rounded border border-cyan-500/50 bg-cyan-500/20 text-cyan-400 font-semibold'
            : 'weather-btn py-1.5 rounded border border-sub card-surface text-sec';
      });
      if (state.weather === 'LVP') {
        addLog(
          '132.250 ATIS',
          'ZSSS',
          '启动低能见度运行程序 (LVP)：按规章自动停用绕滑道，全员切换穿越模式。',
          'error',
        );
        showToast('LVP 低能见度运行激活：绕滑已自动关闭', 'warn');
      } else {
        addLog(
          '132.250 ATIS',
          'ZSSS',
          `气象更新：${state.weather === 'CAVOK' ? 'CAVOK 晴朗' : '中雨道面湿滑'}。`,
          'info',
        );
      }
      syncUI();
    });
  });

  byId<HTMLInputElement>('cfgFlowSlider').addEventListener('input', (e) => {
    state.flowLevel = Number((e.target as HTMLInputElement).value) as FlowLevel;
    const labels: Record<FlowLevel, string> = {
      1: '低峰 (30架次/h)',
      2: '常态 (45架次/h)',
      3: '虹桥高峰 (59架次/h)',
    };
    byId('cfgFlowLabel').textContent = labels[state.flowLevel];
    syncUI();
  });

  const layerMap: Record<string, keyof MapLayers> = {
    lyrTaxiNames: 'taxiNames',
    lyrEatHighlight: 'eatHighlight',
    lyrRwsl: 'rwsl',
    lyrLabels: 'labels',
    lyrRoutes: 'routes',
    lyrStands: 'stands',
  };
  Object.entries(layerMap).forEach(([elId, key]) => {
    byId<HTMLInputElement>(elId).addEventListener('change', (e) => {
      state.layers[key] = (e.target as HTMLInputElement).checked;
    });
  });

  byId('btnSpawnFlight').addEventListener('click', () => {
    const csInput = byId<HTMLInputElement>('spnCallsign');
    const callsign = (csInput.value || 'MU9191').trim().toUpperCase();
    const dir = byId<HTMLSelectElement>('spnDir').value as FlightDirection;
    const [acType, cat] = byId<HTMLSelectElement>('spnType').value.split('|') as [
      string,
      AircraftCategory,
    ];
    const terminal = byId<HTMLSelectElement>('spnTerm').value as TerminalId;
    const ac = createFlight({
      callsign,
      airline: callsign.startsWith('9C')
        ? '春秋航空'
        : callsign.startsWith('CA')
          ? '中国国航'
          : callsign.startsWith('CZ')
            ? '中国南航'
            : '中国东方航空',
      acType,
      cat,
      dir,
      route: terminal === 'T1' ? 'HND 东京羽田' : 'PEK 北京首都',
      terminal,
      startPhase: dir === 'DEP' ? 'REQ_CLR' : 'APPROACH',
    });
    if (!ac) {
      showToast(`${terminal} 暂无可用兼容机位`, 'error');
      return;
    }
    state.selectedFlightId = ac.id;
    addLog(
      dir === 'ARR' ? '128.050 进近' : '121.650 放行',
      ac.callsign,
      `手动投放 ${ac.acType}(${ac.cat}类) ${dir === 'ARR' ? '进港' : '离港请求放行'}，分配 ${ac.terminal} 位${ac.standId}(口${ac.gate})。`,
      'success',
    );
    showToast(`已投放 ${ac.callsign} (位${ac.standId}/口${ac.gate})`, 'success');
    const m = callsign.match(/^([A-Z0-9]{2})(\d+)$/);
    if (m) csInput.value = `${m[1]}${Number(m[2]) + 1}`;
    switchTab('control');
  });

  byId('btnClearLogs').addEventListener('click', () => {
    state.logs = [];
    renderLogs();
  });

  // Stand Popup Controls
  byId('btnCloseStandPopup').addEventListener('click', () => {
    state.selectedStandId = null;
    byId('standPopup').classList.add('hidden');
  });

  byId('btnInspectStandAc').addEventListener('click', (e) => {
    const fid = Number((e.currentTarget as HTMLElement).dataset.fid);
    if (!fid) return;
    state.selectedFlightId = fid;
    state.selectedStandId = null;
    byId('standPopup').classList.add('hidden');
    switchTab('control');
  });

  byId('btnToggleStandMaint').addEventListener('click', () => {
    const s = getStand(state.selectedStandId);
    if (!s) return;
    if (!s.maintenance && (s.occupiedBy || s.reservedBy)) {
      showToast('该机位当前有航班占用或预留，无法关闭维护', 'warn');
      return;
    }
    s.maintenance = !s.maintenance;
    addLog(
      '121.550 机坪',
      `机位${s.id}`,
      s.maintenance
        ? `机位${s.id}(口${s.gate}) 设为维护关闭。`
        : `机位${s.id}(口${s.gate}) 维护结束恢复可用。`,
      'warn',
    );
    showToast(`机位 ${s.id} ${s.maintenance ? '已关闭维护' : '已恢复可用'}`, 'info');
    renderStandPopup();
    syncUI();
  });

  // Canvas Camera Controls
  const updateFollowBtn = () => {
    const btn = byId('btnFollowAc');
    btn.className = state.followSelected
      ? 'px-2 py-1 rounded text-[11px] font-semibold bg-cyan-500/25 text-cyan-400 transition flex items-center gap-1'
      : 'px-2 py-1 rounded text-[11px] font-medium hover:bg-slate-500/20 transition flex items-center gap-1 text-sec';
  };

  byId('btnZoomIn').addEventListener('click', () =>
    zoomAt(container.clientWidth / 2, container.clientHeight / 2, 1.2),
  );
  byId('btnZoomOut').addEventListener('click', () =>
    zoomAt(container.clientWidth / 2, container.clientHeight / 2, 0.83),
  );
  byId('btnResetView').addEventListener('click', () => {
    state.followSelected = false;
    updateFollowBtn();
    fitCamera();
  });
  byId('btnFollowAc').addEventListener('click', () => {
    state.followSelected = !state.followSelected;
    updateFollowBtn();
  });

  let dragging = false;
  let dragMoved = false;
  let lastX = 0;
  let lastY = 0;

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    dragMoved = false;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    if (Math.hypot(dx, dy) > 4) dragMoved = true;
    if (dragMoved) {
      state.followSelected = false;
      updateFollowBtn();
      state.cam.x += dx;
      state.cam.y += dy;
      lastX = e.clientX;
      lastY = e.clientY;
    }
  });

  const handleCanvasClick = (wx: number, wy: number) => {
    let bestAc = null;
    let bestD = 22;
    for (const ac of state.flights) {
      const d = dist(wx, wy, ac.x, ac.y);
      if (d < bestD) {
        bestD = d;
        bestAc = ac;
      }
    }
    if (bestAc) {
      state.selectedFlightId = bestAc.id;
      state.selectedStandId = null;
      byId('standPopup').classList.add('hidden');
      switchTab('control');
      return;
    }
    for (const s of STANDS) {
      if (Math.abs(wx - s.x) <= 25 && Math.abs(wy - s.y) <= 13) {
        state.selectedStandId = s.id;
        renderStandPopup();
        return;
      }
    }
  };

  canvas.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    if (!dragMoved) {
      const rect = canvas.getBoundingClientRect();
      const pt = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      handleCanvasClick(pt.x, pt.y);
    }
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      zoomAt(e.clientX - rect.left, e.clientY - rect.top, e.deltaY < 0 ? 1.12 : 0.89);
    },
    { passive: false },
  );

  // A-CDM Slot Delay & Priority Buttons in Control Panel
  byId('btnDelayCtot').addEventListener('click', () => {
    const ac = state.flights.find((f) => f.id === state.selectedFlightId);
    if (!ac) return;
    ac.ctotDelayMin += 3;
    addLog(
      '121.650 放行',
      ac.callsign,
      `流控时隙更新：CTOT 顺延至 ${fmtHHMM(ac.ctotSec + ac.ctotDelayMin * 60)} (+${ac.ctotDelayMin}m)。`,
      'warn',
    );
    showToast(`${ac.callsign} CTOT 已顺延 +3 分钟`, 'warn');
    syncUI();
  });

  byId('btnTogglePriorityAc').addEventListener('click', () => {
    const ac = state.flights.find((f) => f.id === state.selectedFlightId);
    if (!ac) return;
    ac.priorityBoost = !ac.priorityBoost;
    computeQueuesAndTelemetry();
    showToast(
      ac.priorityBoost ? `${ac.callsign} 已提升至优先队列 #1` : `已取消 ${ac.callsign} 优先状态`,
      'info',
    );
    syncUI();
  });

  // Emergency Drill 1: 7700 Priority Landing
  byId('btnTrigMayday').addEventListener('click', () => {
    let target = state.flights.find(
      (f) => f.dir === 'ARR' && ['APPROACH', 'REQ_LAND'].includes(f.phase),
    );
    if (!target) {
      target =
        createFlight({
          callsign: 'MU7700',
          airline: '中国东方航空',
          acType: 'A333',
          cat: 'E',
          dir: 'ARR',
          route: 'CTU 成都双流',
          terminal: 'T2',
          startY: state.runwayDir === 'SOUTH' ? -25 : WORLD_H + 25,
        }) ?? undefined;
    }
    if (!target) {
      showToast('暂无可用备降机位', 'error');
      return;
    }
    target.emergency = true;
    target.squawk = '7700';
    target.phase = 'REQ_LAND';
    target.reqLogged = true;
    state.selectedFlightId = target.id;
    computeQueuesAndTelemetry();
    addLog(
      '118.100 塔台',
      target.callsign,
      '【MAYDAY 7700】宣布紧急情况申请优先着陆！其余进港航班注意避让，已预留应急救援通道。',
      'error',
    );
    showToast(`特情演练：${target.callsign} 挂 7700 申请优先着陆`, 'error');
    syncUI();
  });

  // Emergency Drill 2: East Runway FOD Patrol
  byId('btnTrigFod').addEventListener('click', () => {
    if (state.fodPatrol.active) {
      showToast('场务巡道车正在跑道执行检查', 'warn');
      return;
    }
    state.fodPatrol.active = true;
    state.fodPatrol.timer = 25;
    state.fodPatrol.y = RWY_EAST.y1;
    addLog(
      '118.100 塔台',
      '场务01',
      '【跑道临时关闭】东跑道发现疑似 FOD 外来物，场务巡道车上道检查（约25秒），暂停降落！',
      'error',
    );
    showToast('东跑道已临时关闭：场务01上道巡检', 'warn');
    syncUI();
  });

  // Emergency Drill 3: PEK Flow Control Toggle
  byId('btnTrigPekFlow').addEventListener('click', () => {
    state.pekFlowControl = !state.pekFlowControl;
    byId('lblPekFlowState').textContent = state.pekFlowControl ? '生效中' : '未启用';
    addLog(
      '121.650 放行',
      'ZSSS',
      state.pekFlowControl
        ? '【京沪流控】北京首都(PEK)方向实施 15 分钟 CTOT 流量控制。'
        : '【流控解除】PEK 方向恢复正常放行间隔。',
      state.pekFlowControl ? 'warn' : 'success',
    );
    showToast(
      state.pekFlowControl ? '已开启 PEK 方向 CTOT 流控 (+15m)' : '已解除 PEK 方向流控',
      'info',
    );
    syncUI();
  });

  // Clear Emergency Banner Button
  byId('btnClearEmergency').addEventListener('click', () => {
    state.fodPatrol.active = false;
    state.pekFlowControl = false;
    byId('lblPekFlowState').textContent = '未启用';
    state.flights.forEach((f) => {
      f.emergency = false;
    });
    addLog('118.100 塔台', 'ZSSS', '所有突发特情与临时流控已解除，机场恢复正常运行。', 'success');
    showToast('特情与流控已全部解除', 'success');
    syncUI();
  });

  // Keyboard Shortcuts (ignore when typing in inputs)
  window.addEventListener('keydown', (e) => {
    const activeTag = document.activeElement?.tagName;
    if (activeTag && ['INPUT', 'SELECT', 'TEXTAREA'].includes(activeTag)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      const nextSpd = state.speed === 0 ? 1 : 0;
      const btn = document.querySelector<HTMLElement>(`.speed-btn[data-speed="${nextSpd}"]`);
      if (btn) btn.click();
    } else if (e.key === '1' || e.key === '2' || e.key === '5') {
      const btn = document.querySelector<HTMLElement>(`.speed-btn[data-speed="${e.key}"]`);
      if (btn) btn.click();
    } else if (e.key.toLowerCase() === 'r') {
      byId('btnResetView').click();
    } else if (e.key.toLowerCase() === 'm') {
      byId('btnAutoToggle').click();
    }
  });

  window.addEventListener('resize', resizeCanvas);
}
