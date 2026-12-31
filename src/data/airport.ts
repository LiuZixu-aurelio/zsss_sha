import type { HoldingPoint, RunwayDef, Stand } from '@/types';

// =========================================================================
// REAL-WORLD ZSSS / SHA GEOMETRY, RUNWAYS, TAXIWAYS, STANDS & GATES
// =========================================================================

export const WORLD_W = 1180;
export const WORLD_H = 960;

export const X_T2_BLDG = 92;
export const X_T2_GATE = 186;
export const X_T2_STAND = 258;
export const X_TWY_D = 346;
export const X_TWY_C = 422;
export const X_RWY_WEST = 506; // 18R / 36L (3300m x 60m, Takeoff Primary)
export const X_TWY_B = 608; // Center Taxiway between 365m close-spaced runways
export const X_RWY_EAST = 710; // 18L / 36R (3400m x 45m, Landing Primary)
export const X_TWY_A = 812; // East Taxiway serving T1
export const X_T1_STAND = 894;
export const X_T1_GATE = 960;
export const X_T1_BLDG = 974;

export const Y_EAT_NORTH = 78; // 北绕滑 Route North (1603m x 23m)
export const Y_H1 = 172;
export const Y_H2 = 248;
export const Y_H3 = 362;
export const Y_H4 = 480;
export const Y_H5 = 598;
export const Y_H6 = 702;
export const Y_H7 = 776;
export const Y_EAT_SOUTH = 874; // 南绕滑 Route South (1620m x 23m)

export const RWY_EAST: RunwayDef = {
  x: X_RWY_EAST,
  y1: 158,
  y2: 790,
  w: 30,
  nameS: '18L',
  nameN: '36R',
  len: '3400m×45m 沥青',
};

export const RWY_WEST: RunwayDef = {
  x: X_RWY_WEST,
  y1: 174,
  y2: 774,
  w: 38,
  dispTop: 198,
  dispBot: 750,
  nameS: '18R',
  nameN: '36L',
  len: '3300m×60m 混凝土',
};

export const HOLDING_POINTS: HoldingPoint[] = [
  { id: 'HP1', x: X_TWY_B, y: Y_H2 + 28, desc: 'B滑北强制等待点' },
  { id: 'HP2', x: X_TWY_B, y: Y_H6 - 28, desc: 'B滑南强制等待点' },
  { id: 'HP3', x: X_TWY_D, y: Y_H1 - 26, desc: '北绕滑出口等待点' },
  { id: 'HP4', x: X_TWY_D, y: Y_H7 + 26, desc: '南绕滑出口等待点' },
];

/**
 * Create the 28 real-mapped ZSSS stands with explicit stand numbers (机位号)
 * and gate numbers (登机口).
 */
export function createInitialStands(): Stand[] {
  const stands: Stand[] = [];

  // T2 North Pier: Stands 221-228 -> Gates 21-28
  [21, 22, 23, 24, 25, 26, 27, 28].forEach((gateNum, i) => {
    stands.push({
      id: String(200 + gateNum),
      gate: String(gateNum),
      terminal: 'T2',
      zone: 'T2 北指廊 (国内)',
      x: X_T2_STAND,
      y: 220 + i * 30,
      twyX: X_TWY_D,
      heading: 270,
      maxCat: gateNum >= 25 ? 'E' : 'C',
      kind: '廊桥',
      occupiedBy: null,
      reservedBy: null,
      maintenance: false,
    });
  });

  // T2 South Pier: Stands 250-257 -> Gates 50-57
  [50, 51, 52, 53, 54, 55, 56, 57].forEach((gateNum, i) => {
    stands.push({
      id: String(200 + gateNum),
      gate: String(gateNum),
      terminal: 'T2',
      zone: 'T2 南指廊 (国内)',
      x: X_T2_STAND,
      y: 486 + i * 30,
      twyX: X_TWY_D,
      heading: 270,
      maxCat: gateNum <= 51 || gateNum >= 56 ? 'E' : 'C',
      kind: '廊桥',
      occupiedBy: null,
      reservedBy: null,
      maintenance: false,
    });
  });

  // Apron 4 West Remote Stands: Stands 401-404 -> Remote Bus Gates 65-68
  [401, 402, 403, 404].forEach((standNum, i) => {
    stands.push({
      id: String(standNum),
      gate: `远${65 + i}`,
      terminal: 'T2',
      zone: '4号西远机坪',
      x: X_T2_STAND,
      y: 742 + i * 28,
      twyX: X_TWY_D,
      heading: 270,
      maxCat: 'E',
      kind: '远机位',
      occupiedBy: null,
      reservedBy: null,
      maintenance: standNum === 404,
    });
  });

  // T1 International / HK-Macau-Taiwan: Stands 101-104 -> Gates T01-T04
  [1, 2, 3, 4].forEach((n, i) => {
    stands.push({
      id: String(100 + n),
      gate: `T0${n}`,
      terminal: 'T1',
      zone: 'T1 国际及港澳台',
      x: X_T1_STAND,
      y: 244 + i * 48,
      twyX: X_TWY_A,
      heading: 90,
      maxCat: 'E',
      kind: '廊桥',
      occupiedBy: null,
      reservedBy: null,
      maintenance: false,
    });
  });

  // T1 Domestic (Spring Airlines 9C etc.): Stands 116-119 -> Gates T16-T19
  [16, 17, 18, 19].forEach((n, i) => {
    stands.push({
      id: String(100 + n),
      gate: `T${n}`,
      terminal: 'T1',
      zone: 'T1 国内区 (春秋等)',
      x: X_T1_STAND,
      y: 500 + i * 48,
      twyX: X_TWY_A,
      heading: 90,
      maxCat: 'C',
      kind: '廊桥',
      occupiedBy: null,
      reservedBy: null,
      maintenance: false,
    });
  });

  return stands;
}
