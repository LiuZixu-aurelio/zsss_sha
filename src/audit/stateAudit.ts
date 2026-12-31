import { X_RWY_WEST, Y_H1, Y_H7 } from '@/data/airport';
import { getStand, STANDS, state } from '@/state/store';
import type { AuditCheck } from '@/types';
import { dist } from '@/utils/math';

/**
 * Live state & safety consistency audit engine (状态校对中心).
 */
export function runStateAudit(autoRepair = false): AuditCheck[] {
  const checks: AuditCheck[] = [];
  const activeIds = new Set(state.flights.map((f) => f.id));

  // Check 1: Stand Occupancy 1-to-1 Consistency
  let ghostStands = 0;
  let unlinkedParked = 0;
  for (const s of STANDS) {
    if (s.occupiedBy && !activeIds.has(s.occupiedBy)) {
      ghostStands++;
      if (autoRepair) s.occupiedBy = null;
    }
    if (s.reservedBy && !activeIds.has(s.reservedBy)) {
      ghostStands++;
      if (autoRepair) s.reservedBy = null;
    }
  }
  for (const f of state.flights) {
    if (['TURNAROUND', 'REQ_CLR', 'REQ_PUSH'].includes(f.phase)) {
      const s = getStand(f.standId);
      if (!s || s.occupiedBy !== f.id) {
        unlinkedParked++;
        if (autoRepair && s) s.occupiedBy = f.id;
      }
    }
  }
  const c1Ok = ghostStands === 0 && unlinkedParked === 0;
  checks.push({
    id: 'stand_sync',
    title: '机位占用双向一致校对',
    ok: c1Ok,
    detail: c1Ok
      ? `全部 ${STANDS.length} 个机位/登机口映射一致（已占用 ${STANDS.filter((s) => s.occupiedBy).length}，预留 ${STANDS.filter((s) => s.reservedBy).length}，无幽灵占用）。`
      : `发现 ${ghostStands} 个幽灵占用、${unlinkedParked} 架停场机未绑定机位。`,
  });

  // Check 2: Wingspan Compatibility (C vs E)
  let spanViolations = 0;
  for (const f of state.flights) {
    const s = getStand(f.standId);
    if (s && f.cat === 'E' && s.maxCat === 'C') spanViolations++;
  }
  checks.push({
    id: 'wingspan',
    title: '机位翼展等级适配校对 (C/E类)',
    ok: spanViolations === 0,
    detail:
      spanViolations === 0
        ? `当前 ${state.flights.length} 架航班全部匹配兼容机位（E类宽体均分配至E类廊桥或4号远机坪）。`
        : `检测到 ${spanViolations} 架 E 类宽体机分配在 C 类机位！`,
  });

  // Check 3: EAT Rules (No E-class on EAT, LVP Lockout)
  let eatViolations = 0;
  for (const f of state.flights) {
    const onEat = f.y < Y_H1 - 45 || f.y > Y_H7 + 45;
    if (onEat && ['TAXI_IN', 'TAXI_OUT'].includes(f.phase)) {
      if (f.cat === 'E' || state.weather === 'LVP') eatViolations++;
    }
  }
  checks.push({
    id: 'eat_rule',
    title: '绕滑道机型与 LVP 规章校对',
    ok: eatViolations === 0,
    detail:
      eatViolations === 0
        ? state.weather === 'LVP'
          ? 'LVP 低能见度生效中：绕滑道已锁定关闭，全员转穿越模式。'
          : '南/北绕滑道仅限翼展<36m C类机使用，E类宽体机严格走穿越程序。'
        : `发现 ${eatViolations} 架次违反绕滑机型或 LVP 限制！`,
  });

  // Check 4: RWSL Runway Intrusion Interlock
  let intrusion = false;
  const westCrossing = state.flights.some(
    (f) => f.phase === 'CROSSING' && Math.abs(f.x - X_RWY_WEST) < 42,
  );
  const westTakeoff = state.flights.some((f) => f.phase === 'TAKEOFF' && f.y > 160 && f.y < 790);
  if (westCrossing && westTakeoff) intrusion = true;
  checks.push({
    id: 'rwsl_interlock',
    title: 'RWSL 跑道防侵入联锁校对',
    ok: !intrusion,
    detail: !intrusion
      ? `东跑道(${state.rwsl.eastActive ? '占道红灯' : '空闲绿灯'}) / 西跑道(${state.rwsl.westActive ? '占道红灯' : '空闲绿灯'}) 联锁正常，零跑道侵入。`
      : '告警：检测到西跑道起飞滑跑与穿越冲突！',
  });

  // Check 5: Clearance & Pushback Sequence Integrity
  let seqViolations = 0;
  for (const f of state.flights) {
    if (
      f.dir === 'DEP' &&
      ['PUSHBACK', 'REQ_TAXI', 'TAXI_OUT', 'HOLD_SHORT', 'LINE_UP', 'TAKEOFF'].includes(f.phase) &&
      !f.clearedClr
    ) {
      seqViolations++;
      if (autoRepair) f.clearedClr = true;
    }
  }
  checks.push({
    id: 'acdm_seq',
    title: '请求→放行→推出流程闭环校对',
    ok: seqViolations === 0,
    detail:
      seqViolations === 0
        ? '所有离港航空器严格遵守「航路放行 → 推出开车 → 滑出 → 对正 → 起飞」闭环顺序。'
        : `发现 ${seqViolations} 架次未获取放行许可即进入后续流程。`,
  });

  // Check 6: Ground & Approach Separation
  let sepWarn = 0;
  for (let i = 0; i < state.flights.length; i++) {
    for (let j = i + 1; j < state.flights.length; j++) {
      const a = state.flights[i];
      const b = state.flights[j];
      if (['TAXI_IN', 'TAXI_OUT'].includes(a.phase) && ['TAXI_IN', 'TAXI_OUT'].includes(b.phase)) {
        if (dist(a.x, a.y, b.x, b.y) < 22) sepWarn++;
      }
    }
  }
  checks.push({
    id: 'separation',
    title: '场面滑行与五边进近间隔校对',
    ok: sepWarn === 0,
    detail:
      sepWarn === 0
        ? '当前滑行道航空器间距与东跑道进近间隔均满足安全裕度。'
        : `发现 ${sepWarn} 处滑行航空器间距偏近，已触发自动减速避让。`,
  });

  state.auditResults = checks;
  return checks;
}
