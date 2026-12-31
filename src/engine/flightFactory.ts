import { WORLD_H, X_RWY_EAST, X_RWY_WEST, X_TWY_B, Y_H6 } from '@/data/airport';
import { FLIGHT_TEMPLATES, SIDS, STARS } from '@/data/flights';
import { buildArrivalRoute, buildDepartureRoute } from '@/engine/routing';
import { findAvailableStand, getStand, state } from '@/state/store';
import type { CreateFlightOptions, Flight } from '@/types';
import { addLog } from '@/utils/logger';

export function createFlight(opts: CreateFlightOptions): Flight | null {
  const id = state.nextFlightId++;
  const isArr = opts.dir === 'ARR';
  const stand = opts.standId
    ? getStand(opts.standId)
    : findAvailableStand(opts.terminal || 'T2', opts.cat || 'C');
  if (!stand) return null;

  const sq = String(2100 + ((id * 73) % 5400));
  const ac: Flight = {
    id,
    callsign: opts.callsign,
    airline: opts.airline || '中国东方航空',
    acType: opts.acType || 'A320',
    cat: opts.cat || 'C',
    dir: opts.dir,
    route: opts.route || 'PEK 北京首都',
    terminal: stand.terminal,
    standId: stand.id,
    gate: stand.gate,
    squawk: sq,
    proc: isArr ? STARS[id % STARS.length] : SIDS[id % SIDS.length],
    phase: opts.startPhase || (isArr ? 'APPROACH' : 'REQ_CLR'),
    x: 0,
    y: 0,
    heading: 180,
    speedKt: 0,
    waypoints: [],
    wpIdx: 0,
    manualLock: false,
    userHold: false,
    clearedLand: false,
    clearedClr: false,
    clearedPush: false,
    clearedTaxi: false,
    clearedCross: false,
    clearedLineUp: false,
    clearedTakeoff: false,
    continueApproach: false,
    priorityBoost: false,
    reqTimer: 0,
    reqLogged: false,
    forceCross: null,
    usedEat: false,
    acdmPct: opts.acdmPct !== undefined ? opts.acdmPct : isArr ? 0 : 100,
    altFt: isArr ? 1800 : 0,
    vsFpm: isArr ? -720 : 0,
    distNm: isArr ? 4.5 : 0,
    etaSec: 0,
    sepAheadNm: null,
    wakeCat: (opts.cat || 'C') === 'E' ? 'H 重型' : 'M 中型',
    activeFreq: isArr ? '128.050 进近' : '121.650 放行',
    queueType: null,
    queuePos: null,
    emergency: false,
    yielding: false,
    ctotDelayMin: 0,
    tobtSec: state.simTimeSec + (isArr ? 1800 : 240 + (id % 5) * 90),
    tsatSec: state.simTimeSec + (isArr ? 1920 : 360 + (id % 5) * 90),
    ctotSec: state.simTimeSec + (isArr ? 2400 : 720 + (id % 5) * 120),
    sibtSec: state.simTimeSec + 300,
  };

  if (isArr) {
    stand.reservedBy = ac.id;
    const isSouth = state.runwayDir === 'SOUTH';
    ac.x = X_RWY_EAST;
    ac.y = opts.startY !== undefined ? opts.startY : isSouth ? -65 : WORLD_H + 65;
    ac.heading = isSouth ? 180 : 0;
    ac.speedKt = 138;
    ac.waypoints = buildArrivalRoute(ac, stand);
  } else {
    stand.occupiedBy = ac.id;
    ac.x = stand.x;
    ac.y = stand.y;
    ac.heading = stand.heading;
    ac.speedKt = 0;
    ac.waypoints = buildDepartureRoute(ac, stand);

    if (opts.startPhase === 'TURNAROUND') {
      ac.phase = 'TURNAROUND';
      ac.acdmPct = opts.acdmPct !== undefined ? opts.acdmPct : 35;
    } else if (opts.startPhase === 'REQ_CLR') {
      ac.phase = 'REQ_CLR';
      ac.acdmPct = 100;
    } else if (opts.startPhase === 'REQ_PUSH') {
      ac.phase = 'REQ_PUSH';
      ac.clearedClr = true;
      ac.acdmPct = 100;
    } else if (opts.startPhase === 'TAXI_OUT') {
      stand.occupiedBy = null;
      ac.clearedClr = true;
      ac.clearedPush = true;
      ac.clearedTaxi = true;
      ac.phase = 'TAXI_OUT';
      ac.wpIdx = 2;
      ac.x = stand.twyX;
      ac.y = stand.y;
      ac.heading = state.runwayDir === 'SOUTH' ? 0 : 180;
      ac.speedKt = 16;
    } else if (opts.startPhase === 'HOLD_SHORT') {
      stand.occupiedBy = null;
      ac.clearedClr = true;
      ac.clearedPush = true;
      ac.clearedTaxi = true;
      const holdIdx = ac.waypoints.findIndex((w) => w.phase === 'HOLD_SHORT');
      if (holdIdx >= 0) {
        ac.wpIdx = holdIdx;
        ac.x = ac.waypoints[holdIdx].x;
        ac.y = ac.waypoints[holdIdx].y;
        ac.phase = 'HOLD_SHORT';
        ac.heading = stand.terminal === 'T2' ? 90 : 270;
      }
    }
  }

  state.flights.push(ac);
  return ac;
}

export function seedInitialFlights(): void {
  // 1) 8 OCCUPIED STANDS (visible immediately on T1, T2 North/South, Apron 4)
  createFlight({
    callsign: 'MU5101',
    airline: '中国东方航空',
    acType: 'B77W',
    cat: 'E',
    dir: 'DEP',
    route: 'PEK 北京首都',
    terminal: 'T2',
    standId: '250',
    startPhase: 'REQ_CLR',
  });
  createFlight({
    callsign: 'JL082',
    airline: '日本航空',
    acType: 'B788',
    cat: 'E',
    dir: 'DEP',
    route: 'HND 东京羽田',
    terminal: 'T1',
    standId: '102',
    startPhase: 'REQ_PUSH',
  });
  createFlight({
    callsign: '9C8801',
    airline: '春秋航空',
    acType: 'A320',
    cat: 'C',
    dir: 'DEP',
    route: 'XMN 厦门高崎',
    terminal: 'T1',
    standId: '117',
    startPhase: 'TURNAROUND',
    acdmPct: 58,
  });
  createFlight({
    callsign: 'MU5103',
    airline: '中国东方航空',
    acType: 'A333',
    cat: 'E',
    dir: 'DEP',
    route: 'PEK 北京首都',
    terminal: 'T2',
    standId: '226',
    startPhase: 'TURNAROUND',
    acdmPct: 24,
  });
  createFlight({
    callsign: 'FM9105',
    airline: '上海航空',
    acType: 'B738',
    cat: 'C',
    dir: 'DEP',
    route: 'KMG 昆明长水',
    terminal: 'T2',
    standId: '221',
    startPhase: 'TURNAROUND',
    acdmPct: 42,
  });
  createFlight({
    callsign: 'CZ3528',
    airline: '中国南方航空',
    acType: 'A321',
    cat: 'C',
    dir: 'DEP',
    route: 'SZX 深圳宝安',
    terminal: 'T2',
    standId: '253',
    startPhase: 'TURNAROUND',
    acdmPct: 74,
  });
  createFlight({
    callsign: 'NH968',
    airline: '全日空',
    acType: 'B789',
    cat: 'E',
    dir: 'DEP',
    route: 'HND 东京羽田',
    terminal: 'T1',
    standId: '101',
    startPhase: 'TURNAROUND',
    acdmPct: 16,
  });
  createFlight({
    callsign: 'HO1255',
    airline: '吉祥航空',
    acType: 'B789',
    cat: 'E',
    dir: 'DEP',
    route: 'SYX 三亚凤凰',
    terminal: 'T2',
    standId: '401',
    startPhase: 'TURNAROUND',
    acdmPct: 48,
  });

  // 2) Active Departures on Taxiway / Holding Point
  createFlight({
    callsign: 'CA1502',
    airline: '中国国际航空',
    acType: 'B789',
    cat: 'E',
    dir: 'DEP',
    route: 'PEK 北京首都',
    terminal: 'T2',
    standId: '257',
    startPhase: 'TAXI_OUT',
  });
  createFlight({
    callsign: 'MU5301',
    airline: '中国东方航空',
    acType: 'C919',
    cat: 'C',
    dir: 'DEP',
    route: 'SZX 深圳宝安',
    terminal: 'T2',
    standId: '222',
    startPhase: 'HOLD_SHORT',
  });

  // 3) Active Arrivals (1 on curved Route South EAT, 1 E-class holding at H6, 3 on Final Approach)
  const eatDemo = createFlight({
    callsign: 'HO1251',
    airline: '吉祥航空',
    acType: 'A320',
    cat: 'C',
    dir: 'ARR',
    route: 'CAN 广州白云',
    terminal: 'T2',
    standId: '224',
  });
  if (eatDemo) {
    eatDemo.clearedLand = true;
    eatDemo.wpIdx = 6; // entering curved Route South
    eatDemo.x = X_TWY_B;
    eatDemo.y = 805;
    eatDemo.phase = 'TAXI_IN';
    eatDemo.speedKt = 19;
    eatDemo.heading = 180;
  }

  const crossDemo = createFlight({
    callsign: 'CZ3524',
    airline: '中国南方航空',
    acType: 'A359',
    cat: 'E',
    dir: 'ARR',
    route: 'CAN 广州白云',
    terminal: 'T2',
    standId: '251',
  });
  if (crossDemo) {
    crossDemo.clearedLand = true;
    crossDemo.wpIdx = 6; // at H6 hold short of 18R
    crossDemo.x = X_RWY_WEST + 52;
    crossDemo.y = Y_H6;
    crossDemo.phase = 'HOLD_CROSS';
    crossDemo.speedKt = 0;
    crossDemo.heading = 270;
  }

  const arr1 = createFlight({
    callsign: 'FM9101',
    airline: '上海航空',
    acType: 'B738',
    cat: 'C',
    dir: 'ARR',
    route: 'PEK 北京首都',
    terminal: 'T2',
    standId: '223',
    startY: -10,
  });
  if (arr1) {
    arr1.phase = 'REQ_LAND';
    arr1.wpIdx = 1;
    arr1.reqLogged = true;
    arr1.reqTimer = 0;
  }
  createFlight({
    callsign: 'CX367',
    airline: '国泰航空',
    acType: 'A333',
    cat: 'E',
    dir: 'ARR',
    route: 'HKG 香港国际',
    terminal: 'T1',
    standId: '103',
    startY: -165,
  });
  createFlight({
    callsign: 'MU5306',
    airline: '中国东方航空',
    acType: 'C919',
    cat: 'C',
    dir: 'ARR',
    route: 'CTU 成都双流',
    terminal: 'T2',
    standId: '225',
    startY: -335,
  });

  state.selectedFlightId = state.flights[0] ? state.flights[0].id : null;

  addLog(
    '132.250 ATIS',
    'ZSSS',
    '虹桥通播 ALPHA：向南运行 18L落/18R起，南绕滑启用，风向190°/8kt，CAVOK。',
    'info',
  );
  addLog(
    '121.650 放行',
    'MU5101',
    '【机组请求】T2 250机位(登机口50)，抄收通播ALPHA，申请航路放行至北京首都 PEK。',
    'warn',
  );
  addLog(
    '121.550 机坪',
    'JL082',
    '【机组请求】T1 102机位(登机口T02)，放行已核对，关舱门完毕，申请推出开车。',
    'warn',
  );
  addLog(
    '118.100 塔台',
    'CZ3524',
    '【机组请求】A359宽体机，B滑H6前到位等待，申请穿越西跑道18R进251机位。',
    'warn',
  );
}

export function spawnRandomFlight(): void {
  if (state.flights.length >= 20) return;
  const tpl = FLIGHT_TEMPLATES[Math.floor(Math.random() * FLIGHT_TEMPLATES.length)];
  const [acType, cat] = tpl.types[Math.floor(Math.random() * tpl.types.length)];
  const route = tpl.routes[Math.floor(Math.random() * tpl.routes.length)];
  const num = Math.floor(1000 + Math.random() * 8900);
  const callsign = `${tpl.prefix}${num}`;
  const dir = Math.random() < 0.6 ? 'ARR' : 'DEP';

  if (dir === 'ARR') {
    const spawnY = state.runwayDir === 'SOUTH' ? -70 : WORLD_H + 70;
    const tooClose = state.flights.some(
      (f) => (f.phase === 'APPROACH' || f.phase === 'REQ_LAND') && Math.abs(f.y - spawnY) < 165,
    );
    if (tooClose) return;
  }

  const ac = createFlight({
    callsign,
    airline: tpl.airline,
    acType,
    cat,
    dir,
    route,
    terminal: tpl.term,
    startPhase: dir === 'DEP' ? 'TURNAROUND' : 'APPROACH',
    acdmPct: dir === 'DEP' ? 40 : 0,
  });
  if (ac) {
    if (dir === 'ARR') {
      addLog(
        '128.050 进近',
        ac.callsign,
        `${ac.acType}(${ac.cat}类) 切入${state.runwayDir === 'SOUTH' ? '18L' : '36R'}五边，预分配 ${ac.terminal} 机位${ac.standId}(口${ac.gate})。`,
        'info',
      );
    } else {
      addLog(
        '121.550 机坪',
        ac.callsign,
        `停靠 ${ac.terminal} 机位${ac.standId}(口${ac.gate})，正在进行过站保障。`,
        'info',
      );
    }
  }
}
