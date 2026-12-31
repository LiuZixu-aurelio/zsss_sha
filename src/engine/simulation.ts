import { isEastRunwayBusy, isWestRunwayBusy, issueCommand } from '@/commands/atcCommands';
import { RWY_EAST, WORLD_H, X_RWY_WEST, Y_H1, Y_H7 } from '@/data/airport';
import { SIDS } from '@/data/flights';
import { spawnRandomFlight } from '@/engine/flightFactory';
import { buildDepartureRoute } from '@/engine/routing';
import { getStand, state } from '@/state/store';
import type { FlightPhase } from '@/types';
import { addLog, showToast } from '@/utils/logger';
import { angleDeg, dist, lerpAngle } from '@/utils/math';

export { isEastRunwayBusy, isWestRunwayBusy };

export function computeQueuesAndTelemetry(): void {
  const isSouth = state.runwayDir === 'SOUTH';
  const thrY = isSouth ? RWY_EAST.y1 : RWY_EAST.y2;
  const depHoldY = isSouth ? Y_H1 : Y_H7;

  // 1. Arrival Queue (sorted by proximity to 18L/36R threshold)
  const arrQueue = state.flights
    .filter((f) => f.dir === 'ARR' && ['APPROACH', 'REQ_LAND', 'LANDING'].includes(f.phase))
    .sort((a, b) => {
      if (a.emergency !== b.emergency) return a.emergency ? -1 : 1;
      const da = isSouth ? thrY - a.y : a.y - thrY;
      const db = isSouth ? thrY - b.y : b.y - thrY;
      return da - db;
    });

  // 2. Departure Queue (sorted by priority boost, then stage progression & proximity to 18R/36L)
  const depStageWeight: Partial<Record<FlightPhase, number>> = {
    LINE_UP: 1,
    HOLD_SHORT: 2,
    TAXI_OUT: 3,
    REQ_TAXI: 4,
    PUSHBACK: 5,
    REQ_PUSH: 6,
    REQ_CLR: 7,
  };
  const depQueue = state.flights
    .filter((f) => f.dir === 'DEP' && depStageWeight[f.phase])
    .sort((a, b) => {
      if (a.priorityBoost !== b.priorityBoost) return a.priorityBoost ? -1 : 1;
      const wa = depStageWeight[a.phase] ?? 99;
      const wb = depStageWeight[b.phase] ?? 99;
      if (wa !== wb) return wa - wb;
      return dist(a.x, a.y, X_RWY_WEST, depHoldY) - dist(b.x, b.y, X_RWY_WEST, depHoldY);
    });

  // 3. Runway Crossing Queue
  const crossQueue = state.flights
    .filter((f) => f.phase === 'HOLD_CROSS' || f.phase === 'CROSSING')
    .sort((a) => (a.phase === 'CROSSING' ? -1 : 1));

  // Reset queue tags
  for (const f of state.flights) {
    f.queueType = null;
    f.queuePos = null;
    f.sepAheadNm = null;
  }

  // Assign Arrival Queue telemetry (distance NM, 3-deg glideslope alt, wake spacing)
  arrQueue.forEach((ac, idx) => {
    ac.queueType = 'ARR';
    ac.queuePos = idx + 1;
    const pxDist = isSouth ? thrY - ac.y : ac.y - thrY;
    if (ac.phase === 'LANDING') {
      ac.distNm = 0;
      ac.altFt = 0;
      ac.vsFpm = 0;
      ac.etaSec = 0;
    } else {
      ac.distNm = Math.max(0.1, Number((pxDist / 44).toFixed(1)));
      ac.altFt = Math.max(50, Math.round(ac.distNm * 318)); // 3° glideslope (~318 ft/NM)
      ac.vsFpm = -Math.round(ac.speedKt * 5.2);
      ac.etaSec = Math.max(5, Math.round((ac.distNm / Math.max(80, ac.speedKt)) * 3600));
    }
    if (idx > 0) {
      const prev = arrQueue[idx - 1];
      const gapPx = Math.abs(ac.y - prev.y);
      ac.sepAheadNm = Number((gapPx / 44).toFixed(1));
    } else {
      ac.sepAheadNm = null;
    }
  });

  // Assign Departure Queue telemetry
  depQueue.forEach((ac, idx) => {
    ac.queueType = 'DEP';
    ac.queuePos = idx + 1;
    const dPx = dist(ac.x, ac.y, X_RWY_WEST, depHoldY);
    ac.distNm = Number((dPx * 4.5).toFixed(0)); // meters to runway hold point
    ac.etaSec = Math.max(15, (idx + 1) * 45);
    ac.altFt = 0;
    ac.vsFpm = 0;
  });

  // Assign Crossing Queue
  crossQueue.forEach((ac, idx) => {
    ac.queueType = 'CROSS';
    ac.queuePos = idx + 1;
  });

  // Airborne Takeoff / Go-Around / Ground Telemetry & Active Frequency
  for (const ac of state.flights) {
    if (ac.phase === 'TAKEOFF') {
      const liftY = isSouth ? 620 : 340;
      const pastLift = isSouth ? ac.y - liftY : liftY - ac.y;
      ac.altFt = pastLift > 0 ? Math.round(pastLift * 9.5) : 0;
      ac.vsFpm = pastLift > 0 ? 2200 : 0;
    } else if (ac.phase === 'GO_AROUND') {
      ac.altFt = Math.min(3000, Math.max(600, ac.altFt + 18));
      ac.vsFpm = 1900;
    } else if (!['APPROACH', 'REQ_LAND'].includes(ac.phase)) {
      ac.altFt = 0;
      ac.vsFpm = 0;
    }

    // Active ATC Frequency mapping
    if (ac.phase === 'REQ_CLR') ac.activeFreq = '121.650 放行';
    else if (['TURNAROUND', 'REQ_PUSH', 'PUSHBACK'].includes(ac.phase))
      ac.activeFreq = '121.550 机坪';
    else if (['REQ_TAXI', 'TAXI_OUT', 'TAXI_IN', 'VACATING'].includes(ac.phase))
      ac.activeFreq = '121.900 地面';
    else if (
      [
        'REQ_LAND',
        'LANDING',
        'HOLD_CROSS',
        'CROSSING',
        'HOLD_SHORT',
        'LINE_UP',
        'TAKEOFF',
        'GO_AROUND',
      ].includes(ac.phase)
    ) {
      ac.activeFreq = '118.100 塔台';
    } else {
      ac.activeFreq = '128.050 进近';
    }
  }

  state.queues = { arr: arrQueue, dep: depQueue, cross: crossQueue };
}

export function updateSimulation(dtReal: number): void {
  if (state.speed === 0) return;
  const dt = Math.min(dtReal, 0.08) * state.speed;
  state.simTimeSec += dt * 4;

  // Update FOD Patrol Vehicle on East Runway 18L/36R
  if (state.fodPatrol.active) {
    state.fodPatrol.timer -= dt;
    const progress = 1 - Math.max(0, state.fodPatrol.timer / 25);
    state.fodPatrol.y = RWY_EAST.y1 + progress * (RWY_EAST.y2 - RWY_EAST.y1);
    if (state.fodPatrol.timer <= 0) {
      state.fodPatrol.active = false;
      addLog(
        '118.100 塔台',
        '场务01',
        '东跑道 FOD 异物巡检完成，道面干净，跑道恢复开放！',
        'success',
      );
      showToast('东跑道 FOD 巡检结束，已恢复降落', 'success');
    }
  }

  state.rwsl.eastActive = isEastRunwayBusy(-1);
  state.rwsl.westActive = isWestRunwayBusy(-1);
  computeQueuesAndTelemetry();

  const spawnIntervals: Record<number, number> = { 1: 28, 2: 18, 3: 11 };
  state.stats.spawnCooldown -= dt;
  if (state.stats.spawnCooldown <= 0) {
    spawnRandomFlight();
    state.stats.spawnCooldown = spawnIntervals[state.flowLevel] || 18;
  }

  const toRemove: number[] = [];
  const weatherFactor = state.weather === 'LVP' ? 0.78 : state.weather === 'RAIN' ? 0.88 : 1.0;

  for (const ac of state.flights) {
    const isAuto = state.autoMode && !ac.manualLock;

    // 1) TURNAROUND AT STAND
    if (ac.phase === 'TURNAROUND') {
      ac.speedKt = 0;
      ac.acdmPct = Math.min(100, ac.acdmPct + dt * 1.9);
      if (ac.acdmPct >= 100) {
        ac.dir = 'DEP';
        ac.phase = 'REQ_CLR';
        ac.reqTimer = 0;
        ac.reqLogged = false;
        ac.proc = SIDS[Math.floor(Math.random() * SIDS.length)];
        const stand = getStand(ac.standId);
        if (stand) {
          stand.reservedBy = null;
          stand.occupiedBy = ac.id;
          ac.waypoints = buildDepartureRoute(ac, stand);
          ac.wpIdx = 0;
        }
        ac.clearedClr = false;
        ac.clearedPush = false;
        ac.clearedTaxi = false;
        ac.clearedCross = false;
        ac.clearedLineUp = false;
        ac.clearedTakeoff = false;
        addLog(
          '121.650 放行',
          ac.callsign,
          `【机组请求】机位${ac.standId}(口${ac.gate})保障完毕，请求航路放行至 ${ac.route}，程序 ${ac.proc}。`,
          'warn',
        );
      }
      continue;
    }

    // 2) REQ_CLR: Requesting ATC Route Clearance at Stand
    if (ac.phase === 'REQ_CLR') {
      ac.speedKt = 0;
      if (isAuto && !ac.userHold) {
        ac.reqTimer += dt;
        if (ac.reqTimer >= 3.0) {
          issueCommand(ac, 'ISSUE_CLR', true);
        }
      }
      continue;
    }

    // 3) REQ_PUSH: Clearance received, Requesting Pushback & Start-up
    if (ac.phase === 'REQ_PUSH') {
      ac.speedKt = 0;
      if (isAuto && !ac.userHold) {
        ac.reqTimer += dt;
        const stand = getStand(ac.standId);
        const blocked =
          stand &&
          state.flights.some((o) => o.id !== ac.id && dist(o.x, o.y, stand.twyX, stand.y) < 46);
        if (ac.reqTimer >= 2.8 && !blocked) {
          issueCommand(ac, 'CLEAR_PUSH', true);
        }
      }
      continue;
    }

    // 4) GO_AROUND
    if (ac.phase === 'GO_AROUND') {
      const dirY = state.runwayDir === 'SOUTH' ? 1 : -1;
      ac.speedKt = Math.min(175, ac.speedKt + dt * 25);
      ac.y += dirY * ac.speedKt * 0.65 * dt;
      ac.heading = dirY > 0 ? 180 : 0;
      if (ac.y > WORLD_H + 130 || ac.y < -130) {
        ac.phase = 'APPROACH';
        ac.clearedLand = false;
        ac.y = state.runwayDir === 'SOUTH' ? -80 : WORLD_H + 80;
        ac.wpIdx = 0;
        ac.speedKt = 138;
        addLog('128.050 进近', ac.callsign, '复飞程序完成，重新建立五边盲降进近。', 'info');
      }
      continue;
    }

    // 5) WAYPOINT FOLLOWING WITH GRANULAR REQUEST GATES
    if (ac.wpIdx >= ac.waypoints.length) {
      toRemove.push(ac.id);
      state.stats.completedMovements++;
      continue;
    }

    const target = ac.waypoints[ac.wpIdx];

    // Gate: Landing clearance request at ~4 NM + Wake Separation + DA Go-Around Protection
    if (
      ac.dir === 'ARR' &&
      (ac.phase === 'APPROACH' || ac.phase === 'REQ_LAND') &&
      !ac.clearedLand
    ) {
      if (ac.distNm <= 4.3) {
        if (ac.phase !== 'REQ_LAND') {
          ac.phase = 'REQ_LAND';
          ac.reqTimer = 0;
        }
        if (!ac.reqLogged) {
          ac.reqLogged = true;
          const rwyArr = state.runwayDir === 'SOUTH' ? '18L' : '36R';
          addLog(
            '118.100 塔台',
            ac.callsign,
            `【着陆请求】五边 ${ac.distNm} NM，高度 ${ac.altFt} ft，申请跑道 ${rwyArr} 着陆许可。`,
            'warn',
          );
        }
        const wakeMin = ac.cat === 'E' ? 3.0 : 2.2;
        const sepOk = ac.sepAheadNm === null || ac.sepAheadNm >= wakeMin;
        if (isAuto) {
          ac.reqTimer += dt;
          if (ac.reqTimer >= 2.2 && !isEastRunwayBusy(ac.id) && sepOk) {
            issueCommand(ac, 'CLEAR_LAND', true);
          }
        }
        if (ac.distNm <= 0.65 && (!ac.clearedLand || isEastRunwayBusy(ac.id))) {
          addLog(
            '118.100 塔台',
            ac.callsign,
            '【安全复飞】到达决断高 (DA) 仍未获着陆许可或跑道占道，自动执行复飞！',
            'error',
          );
          issueCommand(ac, 'GO_AROUND', true);
          continue;
        }
      }
    }

    // Gate: Pushback done -> Request Taxi-Out (REQ_TAXI)
    if (target.holdGate === 'TAXI_OUT_REQ' && dist(ac.x, ac.y, target.x, target.y) < 10) {
      ac.phase = 'REQ_TAXI';
      ac.speedKt = 0;
      ac.heading = state.runwayDir === 'SOUTH' ? 0 : 180;
      if (!ac.reqLogged) {
        ac.reqLogged = true;
        ac.reqTimer = 0;
        addLog(
          '121.900 地面',
          ac.callsign,
          `【机组请求】推出开车完毕，${ac.terminal === 'T2' ? 'D滑' : 'A滑'}到位，申请滑向 ${state.runwayDir === 'SOUTH' ? '18R' : '36L'} 等待点。`,
          'warn',
        );
      }
      if (isAuto && !ac.userHold) {
        ac.reqTimer += dt;
        if (ac.reqTimer >= 2.2) {
          issueCommand(ac, 'CLEAR_TAXI', true);
        }
      }
      if (!ac.clearedTaxi) continue;
    }

    // Gate: Cross West Runway
    if (target.holdGate === 'CROSS_WEST' && dist(ac.x, ac.y, target.x, target.y) < 10) {
      ac.phase = 'HOLD_CROSS';
      ac.speedKt = 0;
      if (!ac.reqLogged) {
        ac.reqLogged = true;
        ac.reqTimer = 0;
        addLog(
          '118.100 塔台',
          ac.callsign,
          `【机组请求】B滑跑道外等待，申请穿越西跑道 ${state.runwayDir === 'SOUTH' ? '18R' : '36L'}。`,
          'warn',
        );
      }
      if (isAuto && !ac.userHold && !isWestRunwayBusy(ac.id)) {
        ac.reqTimer += dt;
        if (ac.reqTimer >= 1.5) issueCommand(ac, 'CLEAR_CROSS', true);
      }
      if (!ac.clearedCross) continue;
    }

    // Gate: Cross East Runway (T1 Departures)
    if (target.holdGate === 'CROSS_EAST' && dist(ac.x, ac.y, target.x, target.y) < 10) {
      ac.phase = 'HOLD_CROSS';
      ac.speedKt = 0;
      if (!ac.reqLogged) {
        ac.reqLogged = true;
        ac.reqTimer = 0;
        addLog(
          '118.100 塔台',
          ac.callsign,
          `【机组请求】A滑跑道外等待，申请穿越东跑道 ${state.runwayDir === 'SOUTH' ? '18L' : '36R'}。`,
          'warn',
        );
      }
      if (isAuto && !ac.userHold && !isEastRunwayBusy(ac.id)) {
        ac.reqTimer += dt;
        if (ac.reqTimer >= 1.5) issueCommand(ac, 'CLEAR_CROSS', true);
      }
      if (!ac.clearedCross) continue;
    }

    // Gate: Hold Short for Takeoff
    if (target.holdGate === 'TAKEOFF_WEST' && dist(ac.x, ac.y, target.x, target.y) < 10) {
      ac.phase = 'HOLD_SHORT';
      ac.speedKt = 0;
      if (!ac.reqLogged) {
        ac.reqLogged = true;
        ac.reqTimer = 0;
        addLog(
          '118.100 塔台',
          ac.callsign,
          `【机组请求】跑道 ${state.runwayDir === 'SOUTH' ? '18R' : '36L'} 外准备好，申请进跑道起飞。`,
          'warn',
        );
      }
      if (isAuto && !ac.userHold && !isWestRunwayBusy(ac.id)) {
        ac.reqTimer += dt;
        if (ac.reqTimer >= 1.8) issueCommand(ac, 'LINE_UP', true);
      }
      if (!ac.clearedLineUp) continue;
    }

    // Gate: Line Up -> Takeoff
    if (target.holdGate === 'CLEAR_TAKEOFF' && dist(ac.x, ac.y, target.x, target.y) < 10) {
      ac.phase = 'LINE_UP';
      ac.speedKt = 0;
      ac.heading = state.runwayDir === 'SOUTH' ? 180 : 0;
      if (isAuto && !ac.userHold && !isWestRunwayBusy(ac.id)) {
        ac.reqTimer += dt;
        if (ac.reqTimer >= 1.5) issueCommand(ac, 'TAKEOFF', true);
      }
      if (!ac.clearedTakeoff) continue;
    }

    if (ac.userHold && !['APPROACH', 'REQ_LAND', 'LANDING', 'TAKEOFF'].includes(ac.phase)) {
      ac.speedKt = 0;
      continue;
    }

    // Ground separation check
    let groundBlocked = false;
    if (['TAXI_IN', 'TAXI_OUT', 'VACATING'].includes(ac.phase)) {
      const desiredHdg = angleDeg(ac.x, ac.y, target.x, target.y);
      for (const o of state.flights) {
        if (o.id === ac.id) continue;
        if (
          [
            'APPROACH',
            'REQ_LAND',
            'TAKEOFF',
            'GO_AROUND',
            'TURNAROUND',
            'REQ_CLR',
            'REQ_PUSH',
          ].includes(o.phase)
        ) {
          continue;
        }
        const d = dist(ac.x, ac.y, o.x, o.y);
        if (d < 36) {
          const angToOther = angleDeg(ac.x, ac.y, o.x, o.y);
          const diff = Math.abs(((angToOther - desiredHdg + 540) % 360) - 180);
          if (diff < 48) {
            groundBlocked = true;
            break;
          }
        }
      }
    }

    ac.yielding = groundBlocked;
    if (groundBlocked) {
      ac.speedKt = Math.max(0, ac.speedKt - 32 * dt);
      continue;
    }

    // Kinematics
    const targetSpd = target.spd * weatherFactor;
    const accel = ac.phase === 'TAKEOFF' ? 42 : ac.phase === 'LANDING' ? 36 : 22;
    if (ac.speedKt < targetSpd) ac.speedKt = Math.min(targetSpd, ac.speedKt + accel * dt);
    else ac.speedKt = Math.max(targetSpd, ac.speedKt - accel * dt);

    const speedScale = ['APPROACH', 'REQ_LAND'].includes(ac.phase)
      ? 0.2
      : ac.phase === 'LANDING'
        ? 0.48
        : 0.72;
    const pxPerSec = Math.max(8, ac.speedKt * speedScale);
    const step = pxPerSec * dt;
    const d = dist(ac.x, ac.y, target.x, target.y);

    const desiredHdg = angleDeg(ac.x, ac.y, target.x, target.y);
    if (ac.phase === 'PUSHBACK') {
      const stand = getStand(ac.standId);
      if (stand) ac.heading = stand.heading;
    } else {
      ac.heading = lerpAngle(ac.heading, desiredHdg, Math.min(1, dt * 8));
    }

    if (d <= step) {
      ac.x = target.x;
      ac.y = target.y;
      ac.wpIdx++;
      ac.reqLogged = false;
      ac.reqTimer = 0;

      if (target.tag) {
        state.stats.eatUsedCount++;
        addLog(
          '121.900 地面',
          ac.callsign,
          `已转入${target.tag}圆弧滑行道，C类机型免穿西跑道直达西机坪。`,
          'success',
        );
      }
      if (target.phase === 'CROSSING') state.stats.crossUsedCount++;

      if (target.phase === 'TURNAROUND') {
        ac.phase = 'TURNAROUND';
        ac.acdmPct = 6;
        const stand = getStand(ac.standId);
        if (stand) {
          stand.reservedBy = null;
          stand.occupiedBy = ac.id;
          ac.heading = stand.heading;
        }
        state.stats.completedMovements++;
        addLog(
          '121.550 机坪',
          ac.callsign,
          `已入位 ${ac.terminal} 机位${ac.standId}(登机口${ac.gate}) 上轮挡，启动 6 节点过站保障。`,
          'success',
        );
      } else if (ac.wpIdx < ac.waypoints.length) {
        const nextPhase = ac.waypoints[ac.wpIdx].phase;
        if (nextPhase !== ac.phase && ac.phase !== 'REQ_LAND') {
          ac.phase = nextPhase;
        }
      }
    } else {
      const ratio = step / d;
      ac.x += (target.x - ac.x) * ratio;
      ac.y += (target.y - ac.y) * ratio;
    }
  }

  if (toRemove.length) {
    state.flights = state.flights.filter((f) => !toRemove.includes(f.id));
    if (state.selectedFlightId !== null && toRemove.includes(state.selectedFlightId)) {
      state.selectedFlightId = state.flights[0] ? state.flights[0].id : null;
    }
  }
}
