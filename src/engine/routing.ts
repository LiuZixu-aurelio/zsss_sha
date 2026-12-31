import {
  RWY_WEST,
  WORLD_H,
  X_RWY_EAST,
  X_RWY_WEST,
  X_TWY_A,
  X_TWY_B,
  X_TWY_C,
  X_TWY_D,
  Y_EAT_NORTH,
  Y_EAT_SOUTH,
  Y_H1,
  Y_H2,
  Y_H3,
  Y_H5,
  Y_H6,
  Y_H7,
} from '@/data/airport';
import { state } from '@/state/store';
import type { Flight, Stand, Waypoint } from '@/types';

export function isEatActiveFor(ac: Flight): boolean {
  if (ac.forceCross === true) return false;
  if (ac.forceCross === false && ac.cat === 'C' && state.weather !== 'LVP') return true;
  return state.eatEnabled && state.weather !== 'LVP' && ac.cat === 'C';
}

export function appendWestTaxiIn(
  wps: Waypoint[],
  ac: Flight,
  stand: Stand,
  isSouth: boolean,
): void {
  const useEat = isEatActiveFor(ac);
  ac.usedEat = useEat;
  if (useEat) {
    // Curved End-Around Taxiway (smooth 5-point sweeping arc around 18R/36L end)
    if (isSouth) {
      wps.push({ x: X_TWY_B, y: Y_H7 + 34, phase: 'TAXI_IN', spd: 20, tag: '南绕滑 BS/S' });
      wps.push({ x: X_TWY_B - 28, y: Y_EAT_SOUTH - 14, phase: 'TAXI_IN', spd: 19 });
      wps.push({ x: (X_TWY_B + X_TWY_D) / 2, y: Y_EAT_SOUTH, phase: 'TAXI_IN', spd: 20 });
      wps.push({ x: X_TWY_D + 28, y: Y_EAT_SOUTH - 14, phase: 'TAXI_IN', spd: 19 });
      wps.push({ x: X_TWY_D, y: Y_H7 + 34, phase: 'TAXI_IN', spd: 18 });
    } else {
      wps.push({ x: X_TWY_B, y: Y_H1 - 34, phase: 'TAXI_IN', spd: 20, tag: '北绕滑 BN/N' });
      wps.push({ x: X_TWY_B - 28, y: Y_EAT_NORTH + 14, phase: 'TAXI_IN', spd: 19 });
      wps.push({ x: (X_TWY_B + X_TWY_D) / 2, y: Y_EAT_NORTH, phase: 'TAXI_IN', spd: 20 });
      wps.push({ x: X_TWY_D + 28, y: Y_EAT_NORTH + 14, phase: 'TAXI_IN', spd: 19 });
      wps.push({ x: X_TWY_D, y: Y_H1 - 34, phase: 'TAXI_IN', spd: 18 });
    }
    wps.push({ x: X_TWY_D, y: stand.y, phase: 'TAXI_IN', spd: 15 });
    wps.push({ x: stand.x, y: stand.y, phase: 'TURNAROUND', spd: 7 });
  } else {
    const crossY = isSouth ? Y_H6 : Y_H2;
    wps.push({ x: X_TWY_B, y: crossY, phase: 'TAXI_IN', spd: 17 });
    wps.push({
      x: X_RWY_WEST + 52,
      y: crossY,
      phase: 'HOLD_CROSS',
      spd: 11,
      holdGate: 'CROSS_WEST',
    });
    wps.push({ x: X_TWY_C, y: crossY, phase: 'CROSSING', spd: 22 });
    wps.push({ x: X_TWY_D, y: crossY, phase: 'TAXI_IN', spd: 17 });
    wps.push({ x: X_TWY_D, y: stand.y, phase: 'TAXI_IN', spd: 15 });
    wps.push({ x: stand.x, y: stand.y, phase: 'TURNAROUND', spd: 7 });
  }
}

export function buildArrivalRoute(ac: Flight, stand: Stand): Waypoint[] {
  const isSouth = state.runwayDir === 'SOUTH';
  const wps: Waypoint[] = [];
  if (isSouth) {
    // Final approach corridor: request landing early at ~4 NM (y=-12), touchdown at y=175
    wps.push({ x: X_RWY_EAST, y: -12, phase: 'APPROACH', spd: 138, holdGate: 'LAND_EAST' });
    wps.push({ x: X_RWY_EAST, y: 175, phase: 'LANDING', spd: 130 });
    wps.push({ x: X_RWY_EAST, y: 520, phase: 'LANDING', spd: 38 });
    if (stand.terminal === 'T1') {
      // Angled rapid exit right/east to TWY A
      wps.push({ x: X_RWY_EAST + 48, y: 562, phase: 'VACATING', spd: 24 });
      wps.push({ x: X_TWY_A, y: Y_H5, phase: 'TAXI_IN', spd: 18 });
      wps.push({ x: X_TWY_A, y: stand.y, phase: 'TAXI_IN', spd: 14 });
      wps.push({ x: stand.x, y: stand.y, phase: 'TURNAROUND', spd: 7 });
    } else {
      // Angled Rapid Exit Taxiway (RET B5) from 18L to TWY B
      wps.push({ x: X_RWY_EAST - 48, y: 566, phase: 'VACATING', spd: 25 });
      wps.push({ x: X_TWY_B, y: Y_H5 + 14, phase: 'TAXI_IN', spd: 19 });
      appendWestTaxiIn(wps, ac, stand, true);
    }
  } else {
    // Northbound 36R landing: request landing early at ~4 NM
    wps.push({
      x: X_RWY_EAST,
      y: WORLD_H + 12,
      phase: 'APPROACH',
      spd: 138,
      holdGate: 'LAND_EAST',
    });
    wps.push({ x: X_RWY_EAST, y: 770, phase: 'LANDING', spd: 130 });
    wps.push({ x: X_RWY_EAST, y: 425, phase: 'LANDING', spd: 38 });
    if (stand.terminal === 'T1') {
      wps.push({ x: X_RWY_EAST + 48, y: 385, phase: 'VACATING', spd: 24 });
      wps.push({ x: X_TWY_A, y: Y_H3, phase: 'TAXI_IN', spd: 18 });
      wps.push({ x: X_TWY_A, y: stand.y, phase: 'TAXI_IN', spd: 14 });
      wps.push({ x: stand.x, y: stand.y, phase: 'TURNAROUND', spd: 7 });
    } else {
      // Angled Rapid Exit Taxiway (RET B3) from 36R to TWY B
      wps.push({ x: X_RWY_EAST - 48, y: 382, phase: 'VACATING', spd: 25 });
      wps.push({ x: X_TWY_B, y: Y_H3 - 14, phase: 'TAXI_IN', spd: 19 });
      appendWestTaxiIn(wps, ac, stand, false);
    }
  }
  return wps;
}

export function buildDepartureRoute(_ac: Flight, stand: Stand): Waypoint[] {
  const isSouth = state.runwayDir === 'SOUTH';
  const wps: Waypoint[] = [];
  const rwyEntryY = isSouth ? Y_H1 : Y_H7;
  const rwyStartY = isSouth ? (RWY_WEST.dispTop ?? RWY_WEST.y1) : (RWY_WEST.dispBot ?? RWY_WEST.y2);
  const rwyEndY = isSouth ? 875 : 85;
  const sidTurnX = isSouth ? X_RWY_WEST - 70 : X_RWY_WEST + 75;
  const exitY = isSouth ? 1090 : -130;

  // Realistic pushback arc: push tail-out to TWY, curve slightly opposite taxi direction
  const pushOffsetY = isSouth ? 14 : -14;
  if (stand.terminal === 'T2') {
    wps.push({ x: stand.x + 48, y: stand.y, phase: 'PUSHBACK', spd: 6 });
    wps.push({
      x: X_TWY_D,
      y: stand.y + pushOffsetY,
      phase: 'REQ_TAXI',
      spd: 5,
      holdGate: 'TAXI_OUT_REQ',
    });
    wps.push({ x: X_TWY_D, y: rwyEntryY + (isSouth ? 20 : -20), phase: 'TAXI_OUT', spd: 18 });
    wps.push({ x: X_TWY_D + 22, y: rwyEntryY, phase: 'TAXI_OUT', spd: 15 });
    wps.push({ x: X_TWY_C, y: rwyEntryY, phase: 'TAXI_OUT', spd: 15 });
    wps.push({
      x: X_RWY_WEST - 46,
      y: rwyEntryY,
      phase: 'HOLD_SHORT',
      spd: 10,
      holdGate: 'TAKEOFF_WEST',
    });
  } else {
    wps.push({ x: stand.x - 46, y: stand.y, phase: 'PUSHBACK', spd: 6 });
    wps.push({
      x: X_TWY_A,
      y: stand.y + pushOffsetY,
      phase: 'REQ_TAXI',
      spd: 5,
      holdGate: 'TAXI_OUT_REQ',
    });
    wps.push({ x: X_TWY_A, y: rwyEntryY + (isSouth ? 20 : -20), phase: 'TAXI_OUT', spd: 18 });
    wps.push({ x: X_TWY_A - 22, y: rwyEntryY, phase: 'TAXI_OUT', spd: 15 });
    wps.push({
      x: X_RWY_EAST + 46,
      y: rwyEntryY,
      phase: 'HOLD_CROSS',
      spd: 10,
      holdGate: 'CROSS_EAST',
    });
    wps.push({ x: X_TWY_B, y: rwyEntryY, phase: 'CROSSING', spd: 22 });
    wps.push({
      x: X_RWY_WEST + 48,
      y: rwyEntryY,
      phase: 'HOLD_SHORT',
      spd: 10,
      holdGate: 'TAKEOFF_WEST',
    });
  }
  wps.push({
    x: X_RWY_WEST,
    y: rwyEntryY,
    phase: 'LINE_UP',
    spd: 12,
    holdGate: 'CLEAR_TAKEOFF',
  });
  wps.push({ x: X_RWY_WEST, y: rwyStartY, phase: 'LINE_UP', spd: 14 });
  wps.push({ x: X_RWY_WEST, y: rwyEndY, phase: 'TAKEOFF', spd: 156 });
  wps.push({ x: sidTurnX, y: exitY, phase: 'TAKEOFF', spd: 195 });
  return wps;
}
