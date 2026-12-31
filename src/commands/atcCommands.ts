import { X_RWY_EAST, X_RWY_WEST } from '@/data/airport';
import { isEatActiveFor } from '@/engine/routing';
import { getStand, state } from '@/state/store';
import type { AtcCommand, Flight, NextAction } from '@/types';
import { addLog, showToast } from '@/utils/logger';

let onStateChange: (() => void) | null = null;

export function setOnStateChange(cb: (() => void) | null): void {
  onStateChange = cb;
}

export function isWestRunwayBusy(excludeId: number): boolean {
  return state.flights.some((f) => {
    if (f.id === excludeId) return false;
    if (f.phase === 'LINE_UP' || f.phase === 'TAKEOFF' || f.phase === 'CROSSING') {
      return Math.abs(f.x - X_RWY_WEST) < 62;
    }
    return false;
  });
}

export function isEastRunwayBusy(excludeId: number): boolean {
  if (state.fodPatrol.active) return true;
  return state.flights.some((f) => {
    if (f.id === excludeId) return false;
    if (f.phase === 'LANDING' || f.phase === 'VACATING') return true;
    if (f.phase === 'CROSSING' && Math.abs(f.x - X_RWY_EAST) < 62) return true;
    return false;
  });
}

export function issueCommand(ac: Flight | undefined | null, cmd: AtcCommand, silent = false): void {
  if (!ac) return;
  const rwyArr = state.runwayDir === 'SOUTH' ? '18L' : '36R';
  const rwyDep = state.runwayDir === 'SOUTH' ? '18R' : '36L';

  if (cmd === 'ISSUE_CLR') {
    if (ac.phase !== 'REQ_CLR') {
      if (!silent) showToast(`${ac.callsign} 当前不处于请求放行阶段`, 'warn');
      return;
    }
    ac.clearedClr = true;
    ac.phase = 'REQ_PUSH';
    ac.reqTimer = 0;
    ac.userHold = false;
    addLog(
      '121.650 放行',
      ac.callsign,
      `【放行颁发】放行至 ${ac.route}，跑道 ${rwyDep}，${ac.proc} 离场，应答机 ${ac.squawk}，准备好联系机坪 121.550。`,
      'success',
    );
    if (!silent) showToast(`已向 ${ac.callsign} 颁发航路放行许可`, 'success');
  } else if (cmd === 'CLEAR_PUSH') {
    if (ac.phase !== 'REQ_PUSH') {
      if (!silent) {
        showToast(
          ac.phase === 'REQ_CLR'
            ? `请先为 ${ac.callsign} 颁发航路放行许可！`
            : `${ac.callsign} 当前不在请求推出阶段`,
          'warn',
        );
      }
      return;
    }
    const stand = getStand(ac.standId);
    if (stand) stand.occupiedBy = null;
    ac.clearedPush = true;
    ac.phase = 'PUSHBACK';
    ac.reqTimer = 0;
    ac.reqLogged = false;
    ac.userHold = false;
    addLog(
      '121.550 机坪',
      ac.callsign,
      `【批准推出】机位${ac.standId}(口${ac.gate}) 批准推出开车，机头朝${state.runwayDir === 'SOUTH' ? '北' : '南'}。`,
      'success',
    );
    if (!silent) showToast(`已批准 ${ac.callsign} 推出开车`, 'success');
  } else if (cmd === 'CLEAR_TAXI') {
    if (ac.phase !== 'REQ_TAXI') {
      if (!silent) showToast(`${ac.callsign} 当前未处于请求滑出阶段`, 'warn');
      return;
    }
    ac.clearedTaxi = true;
    ac.userHold = false;
    ac.wpIdx++;
    ac.phase = 'TAXI_OUT';
    ac.reqLogged = false;
    addLog(
      '121.900 地面',
      ac.callsign,
      `【批准滑出】沿 ${ac.terminal === 'T2' ? 'D滑、C滑' : 'A滑'} 滑至跑道 ${rwyDep} 外等待点。`,
      'success',
    );
    if (!silent) showToast(`已批准 ${ac.callsign} 滑出待飞`, 'success');
  } else if (cmd === 'CLEAR_LAND') {
    if (ac.phase !== 'APPROACH' && ac.phase !== 'REQ_LAND') {
      if (!silent) showToast(`${ac.callsign} 当前不在进近着陆阶段`, 'warn');
      return;
    }
    if (!silent && isEastRunwayBusy(ac.id)) {
      showToast(`警告：东跑道 ${rwyArr} RWSL 红灯占道，可先下达「继续进近」`, 'error');
      return;
    }
    ac.clearedLand = true;
    ac.continueApproach = false;
    ac.phase = 'APPROACH';
    if (ac.wpIdx === 0) ac.wpIdx = 1;
    addLog(
      '118.100 塔台',
      ac.callsign,
      `【批准着陆】跑道 ${rwyArr} 可以着陆（距入口 ${ac.distNm} NM），脱离后${ac.terminal === 'T2' && isEatActiveFor(ac) ? '沿B滑进圆弧绕滑' : '联系地面 121.900'}。`,
      'success',
    );
    if (!silent) showToast(`已批准 ${ac.callsign} 在 ${rwyArr} 着陆`, 'success');
  } else if (cmd === 'CONTINUE_APP') {
    if (ac.phase !== 'APPROACH' && ac.phase !== 'REQ_LAND') {
      if (!silent) showToast('仅进近航空器可下达继续进近指令', 'warn');
      return;
    }
    ac.continueApproach = true;
    ac.speedKt = Math.max(115, ac.speedKt - 12);
    addLog(
      '118.100 塔台',
      ac.callsign,
      `【继续进近】跑道 ${rwyArr} 继续进近，减速至 120 kt 保持间隔，听候着陆许可。`,
      'info',
    );
    if (!silent) showToast(`已指令 ${ac.callsign} 继续进近并减速保持间隔`, 'info');
  } else if (cmd === 'CLEAR_CROSS') {
    if (ac.phase !== 'HOLD_CROSS') {
      if (!silent) showToast(`${ac.callsign} 当前未在跑道外等待穿越`, 'warn');
      return;
    }
    const needWest = ac.dir === 'ARR';
    if (
      !silent &&
      ((needWest && isWestRunwayBusy(ac.id)) || (!needWest && isEastRunwayBusy(ac.id)))
    ) {
      showToast('安全联锁拦截：RWSL 红灯占道，严禁穿越跑道！', 'error');
      addLog(
        '118.100 塔台',
        ac.callsign,
        'RWSL 跑道进入灯(REL)亮红，穿越许可被安全联锁拒绝！',
        'error',
      );
      return;
    }
    ac.clearedCross = true;
    ac.userHold = false;
    ac.wpIdx++;
    ac.phase = 'CROSSING';
    ac.reqLogged = false;
    addLog(
      '118.100 塔台',
      ac.callsign,
      `【批准穿越】批准迅速穿越跑道 ${needWest ? rwyDep : rwyArr}，脱离后报告。`,
      'success',
    );
    if (!silent) showToast(`已批准 ${ac.callsign} 穿越跑道`, 'success');
  } else if (cmd === 'LINE_UP') {
    if (ac.phase !== 'HOLD_SHORT') {
      if (!silent) showToast(`${ac.callsign} 当前未到达起飞跑道外等待点`, 'warn');
      return;
    }
    if (!silent && isWestRunwayBusy(ac.id)) {
      showToast(`西跑道 ${rwyDep} 正被占用，请稍候对正`, 'warn');
      return;
    }
    ac.clearedLineUp = true;
    ac.userHold = false;
    ac.wpIdx++;
    ac.phase = 'LINE_UP';
    ac.reqTimer = 0;
    addLog('118.100 塔台', ac.callsign, `【进跑道】跑道 ${rwyDep} 进跑道对正等待。`, 'info');
    if (!silent) showToast(`${ac.callsign} 正在进入 ${rwyDep} 对正`, 'info');
  } else if (cmd === 'TAKEOFF') {
    if (ac.phase !== 'LINE_UP' && ac.phase !== 'HOLD_SHORT') {
      if (!silent) showToast(`${ac.callsign} 未处于起飞等待或对正阶段`, 'warn');
      return;
    }
    if (ac.phase === 'HOLD_SHORT') {
      ac.clearedLineUp = true;
      ac.wpIdx++;
    }
    ac.clearedTakeoff = true;
    ac.userHold = false;
    const toIdx = ac.waypoints.findIndex((w) => w.phase === 'TAKEOFF');
    if (toIdx >= 0) ac.wpIdx = toIdx;
    ac.phase = 'TAKEOFF';
    addLog(
      '118.100 塔台',
      ac.callsign,
      `【批准起飞】跑道 ${rwyDep} 可以起飞，离场程序 ${ac.proc}，离地联系进近 128.050。`,
      'success',
    );
    if (!silent) showToast(`已放行 ${ac.callsign} 起飞！`, 'success');
  } else if (cmd === 'TOGGLE_HOLD') {
    ac.userHold = !ac.userHold;
    ac.manualLock = true;
    addLog(
      '121.900 地面',
      ac.callsign,
      ac.userHold ? '原地等待，保持当前位置。' : '取消等待，恢复滑行。',
      'warn',
    );
    if (!silent)
      showToast(
        ac.userHold ? `已指令 ${ac.callsign} 原地等待` : `已恢复 ${ac.callsign} 运行`,
        'warn',
      );
  } else if (cmd === 'GO_AROUND') {
    if (!['APPROACH', 'REQ_LAND', 'LANDING'].includes(ac.phase)) {
      if (!silent) showToast('仅进近或刚着陆航空器可执行复飞', 'warn');
      return;
    }
    ac.phase = 'GO_AROUND';
    ac.speedKt = 148;
    addLog(
      '118.100 塔台',
      ac.callsign,
      '【指令复飞】立即复飞！按标准复飞程序爬升至900米联系进近。',
      'error',
    );
    if (!silent) showToast(`已向 ${ac.callsign} 下达复飞指令！`, 'error');
  }

  if (onStateChange) onStateChange();
}

/**
 * Context-aware primary next-action helper for flight strips.
 */
export function getNextAction(ac: Flight): NextAction | null {
  if (ac.phase === 'REQ_CLR') {
    return {
      cmd: 'ISSUE_CLR',
      label: '颁发放行',
      cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    };
  }
  if (ac.phase === 'REQ_PUSH') {
    return {
      cmd: 'CLEAR_PUSH',
      label: '批准推出',
      cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    };
  }
  if (ac.phase === 'REQ_TAXI') {
    return {
      cmd: 'CLEAR_TAXI',
      label: '批准滑出',
      cls: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    };
  }
  if (ac.phase === 'REQ_LAND') {
    return {
      cmd: 'CLEAR_LAND',
      label: '批准着陆',
      cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    };
  }
  if (ac.phase === 'HOLD_CROSS') {
    return {
      cmd: 'CLEAR_CROSS',
      label: '批准穿越',
      cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    };
  }
  if (ac.phase === 'HOLD_SHORT') {
    return {
      cmd: 'LINE_UP',
      label: '进跑道',
      cls: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    };
  }
  if (ac.phase === 'LINE_UP') {
    return {
      cmd: 'TAKEOFF',
      label: '批准起飞',
      cls: 'bg-emerald-500/25 text-emerald-300 border-emerald-500/50',
    };
  }
  return null;
}
