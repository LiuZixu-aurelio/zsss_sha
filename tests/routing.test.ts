import { beforeEach, describe, expect, it } from 'vitest';

import { createFlight } from '@/engine/flightFactory';
import { buildArrivalRoute, buildDepartureRoute, isEatActiveFor } from '@/engine/routing';
import { getStand, resetAppState, state } from '@/state/store';

describe('ZSSS routing & EAT policy', () => {
  beforeEach(() => {
    resetAppState();
  });

  it('enables EAT for C-class T2 arrivals under CAVOK', () => {
    const ac = createFlight({
      callsign: 'MU2001',
      acType: 'A320',
      cat: 'C',
      dir: 'ARR',
      terminal: 'T2',
      standId: '223',
    });
    expect(ac).not.toBeNull();
    expect(isEatActiveFor(ac!)).toBe(true);
    expect(ac!.usedEat).toBe(true);
    expect(ac!.waypoints.some((w) => w.tag?.includes('南绕滑'))).toBe(true);
  });

  it('forces runway crossing for E-class widebodies even when EAT is enabled', () => {
    const ac = createFlight({
      callsign: 'CZ3524',
      acType: 'A359',
      cat: 'E',
      dir: 'ARR',
      terminal: 'T2',
      standId: '251',
    });
    expect(ac).not.toBeNull();
    expect(isEatActiveFor(ac!)).toBe(false);
    expect(ac!.usedEat).toBe(false);
    expect(ac!.waypoints.some((w) => w.holdGate === 'CROSS_WEST')).toBe(true);
  });

  it('disables EAT under LVP low visibility conditions', () => {
    state.weather = 'LVP';
    const ac = createFlight({
      callsign: 'HO1251',
      acType: 'A320',
      cat: 'C',
      dir: 'ARR',
      terminal: 'T2',
      standId: '224',
    });
    expect(ac).not.toBeNull();
    expect(isEatActiveFor(ac!)).toBe(false);
    expect(ac!.waypoints.some((w) => w.holdGate === 'CROSS_WEST')).toBe(true);
  });

  it('uses north end-around taxiway when operating northbound (36R/36L)', () => {
    state.runwayDir = 'NORTH';
    const stand = getStand('223')!;
    const ac = createFlight({
      callsign: 'FM9101',
      acType: 'B738',
      cat: 'C',
      dir: 'ARR',
      terminal: 'T2',
      standId: '223',
    })!;
    const wps = buildArrivalRoute(ac, stand);
    expect(wps.some((w) => w.tag?.includes('北绕滑'))).toBe(true);
  });

  it('routes T1 departures across East runway before holding short of West runway', () => {
    const stand = getStand('102')!;
    const ac = createFlight({
      callsign: 'JL082',
      acType: 'B788',
      cat: 'E',
      dir: 'DEP',
      terminal: 'T1',
      standId: '102',
      startPhase: 'REQ_CLR',
    })!;
    const wps = buildDepartureRoute(ac, stand);
    const crossEastIdx = wps.findIndex((w) => w.holdGate === 'CROSS_EAST');
    const holdShortIdx = wps.findIndex((w) => w.holdGate === 'TAKEOFF_WEST');
    expect(crossEastIdx).toBeGreaterThan(-1);
    expect(holdShortIdx).toBeGreaterThan(crossEastIdx);
  });
});
