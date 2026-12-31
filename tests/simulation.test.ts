import { beforeEach, describe, expect, it } from 'vitest';

import { createFlight, seedInitialFlights } from '@/engine/flightFactory';
import { computeQueuesAndTelemetry, updateSimulation } from '@/engine/simulation';
import { resetAppState, STANDS, state } from '@/state/store';
import { escapeHtml, fmtHHMM, fmtTime } from '@/utils/format';
import { angleDeg, lerpAngle } from '@/utils/math';

describe('Simulation, queues, and utilities', () => {
  beforeEach(() => {
    resetAppState();
  });

  it('initializes 28 stands and 15 seeded flights with valid queues', () => {
    expect(STANDS).toHaveLength(28);
    seedInitialFlights();
    computeQueuesAndTelemetry();

    expect(state.flights).toHaveLength(15);
    expect(state.queues.arr.length).toBeGreaterThanOrEqual(3);
    expect(state.queues.dep.length).toBeGreaterThanOrEqual(4);
    expect(state.queues.cross.length).toBe(1);
    expect(STANDS.filter((s) => s.occupiedBy).length).toBe(8);
  });

  it('prioritizes 7700 emergency aircraft at position #1 in arrival queue', () => {
    seedInitialFlights();
    const lastArr = createFlight({
      callsign: 'MU7700',
      acType: 'A333',
      cat: 'E',
      dir: 'ARR',
      terminal: 'T2',
      standId: '256',
      startY: -400,
    })!;
    lastArr.emergency = true;
    computeQueuesAndTelemetry();
    expect(state.queues.arr[0].callsign).toBe('MU7700');
  });

  it('advances simulation clock and pauses when speed is 0', () => {
    seedInitialFlights();
    const t0 = state.simTimeSec;

    state.speed = 0;
    updateSimulation(0.05);
    expect(state.simTimeSec).toBe(t0);

    state.speed = 2;
    updateSimulation(0.05);
    expect(state.simTimeSec).toBeGreaterThan(t0);
  });

  it('formats times and escapes HTML safely', () => {
    expect(fmtHHMM(8 * 3600 + 5 * 60)).toBe('08:05');
    expect(fmtTime(8 * 3600 + 5 * 60 + 9)).toBe('08:05:09');
    expect(escapeHtml('<script>"x"&\'y\'</script>')).toBe(
      '&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/script&gt;',
    );
  });

  it('computes headings and interpolates angles across 0/360 boundary', () => {
    expect(angleDeg(0, 0, 0, -10)).toBeCloseTo(0);
    expect(angleDeg(0, 0, 10, 0)).toBeCloseTo(90);
    expect(angleDeg(0, 0, 0, 10)).toBeCloseTo(180);
    expect(lerpAngle(350, 10, 0.5)).toBeCloseTo(0);
  });
});
