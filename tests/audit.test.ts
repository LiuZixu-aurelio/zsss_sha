import { beforeEach, describe, expect, it } from 'vitest';

import { runStateAudit } from '@/audit/stateAudit';
import { createFlight, seedInitialFlights } from '@/engine/flightFactory';
import { getStand, resetAppState, STANDS, state } from '@/state/store';

describe('Live state & safety consistency audit', () => {
  beforeEach(() => {
    resetAppState();
  });

  it('passes all 6 checks on the seeded initial scenario', () => {
    seedInitialFlights();
    const results = runStateAudit(false);
    expect(results).toHaveLength(6);
    expect(results.every((c) => c.ok)).toBe(true);
  });

  it('detects and auto-repairs ghost stand occupancy and unlinked parked flights', () => {
    STANDS[0].occupiedBy = 9999;
    const ac = createFlight({
      callsign: 'MU5101',
      acType: 'B77W',
      cat: 'E',
      dir: 'DEP',
      terminal: 'T2',
      standId: '250',
      startPhase: 'REQ_CLR',
    })!;
    getStand('250')!.occupiedBy = null;

    const before = runStateAudit(false).find((c) => c.id === 'stand_sync');
    expect(before?.ok).toBe(false);

    runStateAudit(true);
    expect(STANDS[0].occupiedBy).toBeNull();
    expect(getStand('250')!.occupiedBy).toBe(ac.id);
    const after = runStateAudit(false).find((c) => c.id === 'stand_sync');
    expect(after?.ok).toBe(true);
  });

  it('detects wingspan mismatch when an E-class aircraft is assigned to a C-class stand', () => {
    createFlight({
      callsign: 'CA1502',
      acType: 'B789',
      cat: 'E',
      dir: 'DEP',
      terminal: 'T2',
      standId: '221', // maxCat C
      startPhase: 'REQ_CLR',
    });
    const check = runStateAudit(false).find((c) => c.id === 'wingspan');
    expect(check?.ok).toBe(false);
  });

  it('detects and repairs missing route clearance on departing flight', () => {
    const ac = createFlight({
      callsign: 'MU5301',
      acType: 'C919',
      cat: 'C',
      dir: 'DEP',
      terminal: 'T2',
      standId: '222',
      startPhase: 'TAXI_OUT',
    })!;
    ac.clearedClr = false;
    state.flights = [ac];

    expect(runStateAudit(false).find((c) => c.id === 'acdm_seq')?.ok).toBe(false);
    runStateAudit(true);
    expect(ac.clearedClr).toBe(true);
    expect(runStateAudit(false).find((c) => c.id === 'acdm_seq')?.ok).toBe(true);
  });
});
