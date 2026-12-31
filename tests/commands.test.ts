import { beforeEach, describe, expect, it } from 'vitest';

import {
  getNextAction,
  isEastRunwayBusy,
  isWestRunwayBusy,
  issueCommand,
} from '@/commands/atcCommands';
import { X_RWY_WEST } from '@/data/airport';
import { createFlight } from '@/engine/flightFactory';
import { getStand, resetAppState, state } from '@/state/store';

describe('ATC commands & RWSL safety interlock', () => {
  beforeEach(() => {
    resetAppState();
  });

  it('enforces departure clearance order: CLR -> PUSH -> TAXI', () => {
    const ac = createFlight({
      callsign: 'MU5101',
      acType: 'B77W',
      cat: 'E',
      dir: 'DEP',
      terminal: 'T2',
      standId: '250',
      startPhase: 'REQ_CLR',
    })!;
    const stand = getStand('250')!;
    expect(stand.occupiedBy).toBe(ac.id);
    expect(getNextAction(ac)?.cmd).toBe('ISSUE_CLR');

    // Attempt pushback before clearance should be ignored
    issueCommand(ac, 'CLEAR_PUSH', false);
    expect(ac.phase).toBe('REQ_CLR');
    expect(ac.clearedPush).toBe(false);

    // Issue clearance -> REQ_PUSH
    issueCommand(ac, 'ISSUE_CLR', false);
    expect(ac.clearedClr).toBe(true);
    expect(ac.phase).toBe('REQ_PUSH');
    expect(getNextAction(ac)?.cmd).toBe('CLEAR_PUSH');

    // Clear pushback -> frees stand and enters PUSHBACK
    issueCommand(ac, 'CLEAR_PUSH', false);
    expect(ac.clearedPush).toBe(true);
    expect(ac.phase).toBe('PUSHBACK');
    expect(stand.occupiedBy).toBeNull();
  });

  it('blocks crossing west runway when occupied (RWSL interlock)', () => {
    const dep = createFlight({
      callsign: 'MU5301',
      acType: 'C919',
      cat: 'C',
      dir: 'DEP',
      terminal: 'T2',
      standId: '222',
      startPhase: 'HOLD_SHORT',
    })!;
    dep.phase = 'TAKEOFF';
    dep.x = X_RWY_WEST;

    const arr = createFlight({
      callsign: 'CZ3524',
      acType: 'A359',
      cat: 'E',
      dir: 'ARR',
      terminal: 'T2',
      standId: '251',
    })!;
    arr.phase = 'HOLD_CROSS';
    arr.clearedCross = false;

    expect(isWestRunwayBusy(arr.id)).toBe(true);
    issueCommand(arr, 'CLEAR_CROSS', false);
    expect(arr.clearedCross).toBe(false);
    expect(arr.phase).toBe('HOLD_CROSS');
  });

  it('treats east runway as busy during FOD patrol', () => {
    state.fodPatrol.active = true;
    expect(isEastRunwayBusy(-1)).toBe(true);

    const arr = createFlight({
      callsign: 'FM9101',
      acType: 'B738',
      cat: 'C',
      dir: 'ARR',
      terminal: 'T2',
      standId: '223',
      startY: -10,
    })!;
    arr.phase = 'REQ_LAND';
    issueCommand(arr, 'CLEAR_LAND', false);
    expect(arr.clearedLand).toBe(false);
  });

  it('allows go-around only for approaching/landing aircraft', () => {
    const arr = createFlight({
      callsign: 'CX367',
      acType: 'A333',
      cat: 'E',
      dir: 'ARR',
      terminal: 'T1',
      standId: '103',
    })!;
    issueCommand(arr, 'GO_AROUND', false);
    expect(arr.phase).toBe('GO_AROUND');

    const dep = createFlight({
      callsign: 'MU5101',
      acType: 'B77W',
      cat: 'E',
      dir: 'DEP',
      terminal: 'T2',
      standId: '250',
      startPhase: 'REQ_CLR',
    })!;
    issueCommand(dep, 'GO_AROUND', false);
    expect(dep.phase).toBe('REQ_CLR');
  });
});
