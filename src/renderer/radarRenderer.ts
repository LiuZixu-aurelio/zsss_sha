import {
  HOLDING_POINTS,
  RWY_EAST,
  RWY_WEST,
  WORLD_H,
  WORLD_W,
  X_RWY_EAST,
  X_RWY_WEST,
  X_T1_BLDG,
  X_T1_GATE,
  X_T2_BLDG,
  X_T2_GATE,
  X_TWY_A,
  X_TWY_B,
  X_TWY_C,
  X_TWY_D,
  Y_EAT_NORTH,
  Y_EAT_SOUTH,
  Y_H1,
  Y_H2,
  Y_H3,
  Y_H4,
  Y_H5,
  Y_H6,
  Y_H7,
} from '@/data/airport';
import { PHASE_LABELS, REQUEST_PHASES } from '@/data/flights';
import { STANDS, state } from '@/state/store';
import type { CanvasPalette, Flight, RunwayDef, Stand } from '@/types';
import { byId } from '@/ui/dom';

// =========================================================================
// HIGH-DPI CANVAS RENDERER (REAL CURVED EATs, RETs, STANDS+GATES)
// =========================================================================

let canvasEl: HTMLCanvasElement | null = null;
let ctxRef: CanvasRenderingContext2D | null = null;
let containerEl: HTMLElement | null = null;

export function initRenderer(): {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
} {
  canvasEl = byId<HTMLCanvasElement>('radarCanvas');
  containerEl = byId<HTMLElement>('canvasContainer');
  const context = canvasEl.getContext('2d');
  if (!context) {
    throw new Error('Failed to obtain 2D rendering context for #radarCanvas');
  }
  ctxRef = context;
  return { canvas: canvasEl, container: containerEl };
}

function getContext(): {
  ctx: CanvasRenderingContext2D;
  container: HTMLElement;
} {
  if (!ctxRef || !containerEl) {
    initRenderer();
  }
  return { ctx: ctxRef!, container: containerEl! };
}

export function fitCamera(): void {
  const { container } = getContext();
  const rect = container.getBoundingClientRect();
  const scaleX = (rect.width - 28) / WORLD_W;
  const scaleY = (rect.height - 28) / WORLD_H;
  state.cam.scale = Math.max(0.42, Math.min(scaleX, scaleY));
  state.cam.x = (rect.width - WORLD_W * state.cam.scale) / 2;
  state.cam.y = (rect.height - WORLD_H * state.cam.scale) / 2;
  state.cam.initialized = true;
}

export function resizeCanvas(): void {
  const { ctx, container } = getContext();
  if (!canvasEl) return;
  const rect = container.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvasEl.width = Math.max(1, Math.floor(rect.width * dpr));
  canvasEl.height = Math.max(1, Math.floor(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!state.cam.initialized) fitCamera();
}

export function screenToWorld(sx: number, sy: number): { x: number; y: number } {
  return {
    x: (sx - state.cam.x) / state.cam.scale,
    y: (sy - state.cam.y) / state.cam.scale,
  };
}

export function zoomAt(cx: number, cy: number, factor: number): void {
  const newScale = Math.max(0.42, Math.min(2.8, state.cam.scale * factor));
  const ratio = newScale / state.cam.scale;
  state.cam.x = cx - (cx - state.cam.x) * ratio;
  state.cam.y = cy - (cy - state.cam.y) * ratio;
  state.cam.scale = newScale;
}

export function focusWorldPoint(wx: number, wy: number, minScale = 1.15): void {
  const { container } = getContext();
  const rect = container.getBoundingClientRect();
  state.cam.scale = Math.max(state.cam.scale, minScale);
  state.cam.x = rect.width / 2 - wx * state.cam.scale;
  state.cam.y = rect.height / 2 - wy * state.cam.scale;
}

function getPalette(): CanvasPalette {
  if (state.theme === 'light') {
    return {
      bg: '#e8eef5',
      grid: 'rgba(148, 163, 184, 0.25)',
      apron: '#dce5f0',
      taxiway: '#b6c4d6',
      taxiLine: '#d97706',
      eatStroke: '#0284c7',
      rwyEast: '#334155',
      rwyWest: '#475569',
      rwyMark: '#ffffff',
      terminal: '#cbd5e1',
      terminalStroke: '#64748b',
      text: '#0f172a',
      textMuted: '#475569',
      labelBg: 'rgba(255,255,255,0.93)',
      labelBorder: '#94a3b8',
    };
  }
  return {
    bg: '#070c14',
    grid: 'rgba(30, 41, 59, 0.48)',
    apron: '#0d1524',
    taxiway: '#1b283f',
    taxiLine: 'rgba(245, 158, 11, 0.65)',
    eatStroke: '#22d3ee',
    rwyEast: '#1e293b',
    rwyWest: '#263348',
    rwyMark: 'rgba(241, 245, 249, 0.85)',
    terminal: '#172236',
    terminalStroke: '#38bdf8',
    text: '#e2e8f0',
    textMuted: '#94a3b8',
    labelBg: 'rgba(15, 23, 36, 0.92)',
    labelBorder: '#334155',
  };
}

function traceCurvedEat(ctx: CanvasRenderingContext2D, isNorth: boolean): void {
  ctx.beginPath();
  if (isNorth) {
    ctx.moveTo(X_TWY_B, Y_H1 - 34);
    ctx.quadraticCurveTo(X_TWY_B, Y_EAT_NORTH, (X_TWY_B + X_TWY_D) / 2, Y_EAT_NORTH);
    ctx.quadraticCurveTo(X_TWY_D, Y_EAT_NORTH, X_TWY_D, Y_H1 - 34);
  } else {
    ctx.moveTo(X_TWY_B, Y_H7 + 34);
    ctx.quadraticCurveTo(X_TWY_B, Y_EAT_SOUTH, (X_TWY_B + X_TWY_D) / 2, Y_EAT_SOUTH);
    ctx.quadraticCurveTo(X_TWY_D, Y_EAT_SOUTH, X_TWY_D, Y_H7 + 34);
  }
}

function drawRunway(
  ctx: CanvasRenderingContext2D,
  rwy: RunwayDef,
  fill: string,
  mark: string,
  isWest: boolean,
): void {
  const x0 = rwy.x - rwy.w / 2;
  ctx.fillStyle = fill;
  ctx.fillRect(x0, rwy.y1, rwy.w, rwy.y2 - rwy.y1);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x0, rwy.y1, rwy.w, rwy.y2 - rwy.y1);

  ctx.save();
  ctx.strokeStyle = mark;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(rwy.x, rwy.y1 + 26);
  ctx.lineTo(rwy.x, rwy.y2 - 26);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = mark;
  const drawKeys = (y: number) => {
    for (let dx = -rwy.w / 2 + 4; dx <= rwy.w / 2 - 6; dx += 5) {
      ctx.fillRect(rwy.x + dx, y, 2.5, 11);
    }
  };
  drawKeys(isWest ? (rwy.dispTop ?? rwy.y1 + 4) : rwy.y1 + 4);
  drawKeys(isWest ? (rwy.dispBot ?? rwy.y2 - 4) - 11 : rwy.y2 - 15);

  const isSouth = state.runwayDir === 'SOUTH';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = isSouth ? (isWest ? '#34d399' : '#38bdf8') : 'rgba(255,255,255,0.45)';
  ctx.fillText(rwy.nameS, rwy.x, rwy.y1 + 32);

  ctx.fillStyle = !isSouth ? (isWest ? '#34d399' : '#38bdf8') : 'rgba(255,255,255,0.45)';
  ctx.fillText(rwy.nameN, rwy.x, rwy.y2 - 22);

  const roleTxt = isWest ? '西起 · 起飞跑道' : '东落 · 降落跑道';
  ctx.save();
  ctx.translate(rwy.x, (rwy.y1 + rwy.y2) / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = isWest ? 'rgba(16,185,129,0.22)' : 'rgba(6,182,212,0.22)';
  ctx.beginPath();
  ctx.roundRect(-56, -9, 112, 18, 4);
  ctx.fill();
  ctx.fillStyle = isWest ? '#34d399' : '#38bdf8';
  ctx.font = '700 10px Inter, sans-serif';
  ctx.fillText(roleTxt, 0, 3.5);
  ctx.restore();
}

function drawRwslDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  glow: boolean,
): void {
  ctx.save();
  if (glow) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTerminal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  sub: string,
  p: CanvasPalette,
): void {
  ctx.save();
  ctx.fillStyle = p.terminal;
  ctx.strokeStyle = p.terminalStroke;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();

  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = p.text;
  ctx.font = '700 14px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 0, -4);
  ctx.fillStyle = p.textMuted;
  ctx.font = '500 10px Inter, sans-serif';
  ctx.fillText(sub, 0, 12);
  ctx.restore();
}

function drawStand(ctx: CanvasRenderingContext2D, s: Stand, p: CanvasPalette): void {
  const isSel = state.selectedStandId === s.id;
  let strokeCol = '#10b981';
  let fillCol = 'rgba(16, 185, 129, 0.10)';
  let dashed = false;

  if (s.maintenance) {
    strokeCol = '#f43f5e';
    fillCol = 'rgba(244, 63, 94, 0.25)';
  } else if (s.occupiedBy) {
    strokeCol = '#f59e0b';
    fillCol = 'rgba(245, 158, 11, 0.30)';
  } else if (s.reservedBy) {
    strokeCol = '#06b6d4';
    fillCol = 'rgba(6, 182, 212, 0.20)';
    dashed = true;
  }

  ctx.save();

  // Jetbridge connector to terminal for contact stands
  if (s.kind === '廊桥') {
    ctx.strokeStyle = s.occupiedBy ? 'rgba(245, 158, 11, 0.7)' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (s.terminal === 'T2') {
      ctx.moveTo(X_T2_BLDG + 86, s.y);
      ctx.lineTo(s.x - 24, s.y);
    } else {
      ctx.moveTo(X_T1_BLDG, s.y);
      ctx.lineTo(s.x + 24, s.y);
    }
    ctx.stroke();
  }

  // Stand parking bay box
  ctx.fillStyle = isSel ? 'rgba(56, 189, 248, 0.32)' : fillCol;
  ctx.strokeStyle = isSel ? '#38bdf8' : strokeCol;
  ctx.lineWidth = isSel ? 2.2 : s.occupiedBy ? 1.8 : 1.1;
  if (dashed) ctx.setLineDash([4, 2]);
  ctx.beginPath();
  ctx.roundRect(s.x - 24, s.y - 11, 48, 22, 4);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  // Maintenance cross hatch
  if (s.maintenance) {
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.8)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(s.x - 20, s.y - 7);
    ctx.lineTo(s.x + 20, s.y + 7);
    ctx.moveTo(s.x + 20, s.y - 7);
    ctx.lineTo(s.x - 20, s.y + 7);
    ctx.stroke();
  }

  if (state.layers.stands) {
    // Gate number pill next to terminal
    ctx.font = '700 8.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const gx = s.terminal === 'T2' ? X_T2_GATE + 16 : X_T1_GATE - 16;
    ctx.fillStyle = p.textMuted;
    ctx.fillText(s.gate, gx, s.y + 0.5);

    // Stand number inside/beside bay
    ctx.fillStyle = s.occupiedBy ? '#fef3c7' : p.text;
    ctx.font = '700 8.5px "JetBrains Mono", monospace';
    if (!s.occupiedBy) {
      ctx.fillText(s.id, s.x, s.y + 0.5);
    } else {
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(s.id, s.terminal === 'T2' ? s.x + 36 : s.x - 36, s.y + 0.5);
    }
  }
  ctx.restore();
}

function drawAircraft(ctx: CanvasRenderingContext2D, ac: Flight, p: CanvasPalette): void {
  const isSel = ac.id === state.selectedFlightId;
  const isWide = ac.cat === 'E';
  const scale = isWide ? 1.22 : 0.94;
  const isReq = REQUEST_PHASES.includes(ac.phase) || ac.userHold;

  let color = ac.dir === 'ARR' ? '#06b6d4' : '#10b981';
  if (isReq) color = '#f59e0b';
  if (ac.phase === 'GO_AROUND' || ac.emergency) color = '#f43f5e';
  if (ac.phase === 'TURNAROUND') color = '#a78bfa';

  ctx.save();
  ctx.translate(ac.x, ac.y);

  // Pulsing ring when awaiting ATC clearance
  if (isReq) {
    const pulse = 13 + Math.sin(performance.now() / 240) * 3;
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (ac.emergency) {
    const ep = 16 + Math.sin(performance.now() / 130) * 5;
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, ep, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (ac.yielding) {
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
    ctx.setLineDash([3, 2]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (isSel) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 18 * scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ground Support Equipment (GSE) micro-vehicles during TURNAROUND & PUSHBACK
  if (ac.phase === 'TURNAROUND') {
    if (ac.acdmPct >= 28 && ac.acdmPct <= 68) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-10, -10, 5, 3);
    }
    if (ac.acdmPct >= 48 && ac.acdmPct <= 85) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(4, 7, 6, 3.5);
    }
    ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.fillRect(-14, 12, 28, 3);
    ctx.fillStyle = ac.acdmPct >= 85 ? '#10b981' : '#a78bfa';
    ctx.fillRect(-14, 12, Math.max(2, (ac.acdmPct / 100) * 28), 3);
  } else if (ac.phase === 'PUSHBACK') {
    ctx.fillStyle = '#facc15';
    const tx = ac.terminal === 'T2' ? -13 : 9;
    ctx.fillRect(tx, -2, 4, 4);
  }

  ctx.save();
  ctx.rotate((ac.heading * Math.PI) / 180);
  ctx.scale(scale, scale);

  ctx.fillStyle = color;
  ctx.strokeStyle = state.theme === 'dark' ? '#090e17' : '#ffffff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(2.2, -4);
  ctx.lineTo(11, 2);
  ctx.lineTo(11, 4.2);
  ctx.lineTo(2.2, 1.8);
  ctx.lineTo(1.8, 7.5);
  ctx.lineTo(5.5, 10);
  ctx.lineTo(5.5, 11.5);
  ctx.lineTo(0, 9.8);
  ctx.lineTo(-5.5, 11.5);
  ctx.lineTo(-5.5, 10);
  ctx.lineTo(-1.8, 7.5);
  ctx.lineTo(-2.2, 1.8);
  ctx.lineTo(-11, 4.2);
  ctx.lineTo(-11, 2);
  ctx.lineTo(-2.2, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Data Tag Label
  if (state.layers.labels || isSel) {
    const isParkedTurn = ac.phase === 'TURNAROUND' && !isSel;
    if (isParkedTurn) {
      ctx.font = '600 8.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#c4b5fd';
      ctx.textAlign = 'center';
      ctx.fillText(ac.callsign, 0, -13);
    } else {
      const tagX = ac.terminal === 'T1' && ac.x > X_TWY_A ? -112 : 16;
      const tagY = -16;
      const qBadge = ac.queuePos ? ` #${ac.queuePos}` : '';
      const line1 =
        ac.altFt > 0
          ? `${ac.callsign} ${ac.acType} ${ac.altFt}ft${qBadge}`
          : `${ac.callsign} ${ac.acType} ${Math.round(ac.speedKt)}kt${qBadge}`;
      const line2 =
        ac.phase === 'REQ_LAND'
          ? `请求着陆 · ${ac.distNm}NM · 位${ac.standId}`
          : `${PHASE_LABELS[ac.phase] || ac.phase} · 位${ac.standId}`;
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      const w = Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width) + 12;

      ctx.strokeStyle = isSel ? '#38bdf8' : p.labelBorder;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tagX < 0 ? -5 : 5, -5);
      ctx.lineTo(tagX < 0 ? tagX + w : tagX, tagY + 12);
      ctx.stroke();

      ctx.fillStyle = p.labelBg;
      ctx.strokeStyle = isSel ? '#38bdf8' : color;
      ctx.lineWidth = isSel ? 1.5 : 1;
      ctx.beginPath();
      ctx.roundRect(tagX, tagY, w, 26, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(line1, tagX + 6, tagY + 3);
      ctx.fillStyle = p.textMuted;
      ctx.font = '500 8.5px Inter, sans-serif';
      ctx.fillText(line2, tagX + 6, tagY + 14);
    }
  }

  ctx.restore();
}

export function drawAirport(): void {
  const { ctx, container } = getContext();
  const rect = container.getBoundingClientRect();
  const p = getPalette();

  if (state.followSelected && state.selectedFlightId) {
    const ac = state.flights.find((f) => f.id === state.selectedFlightId);
    if (ac) {
      const targetX = rect.width / 2 - ac.x * state.cam.scale;
      const targetY = rect.height / 2 - ac.y * state.cam.scale;
      state.cam.x += (targetX - state.cam.x) * 0.12;
      state.cam.y += (targetY - state.cam.y) * 0.12;
    }
  }

  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, rect.width, rect.height);

  ctx.save();
  ctx.translate(state.cam.x, state.cam.y);
  ctx.scale(state.cam.scale, state.cam.scale);

  // Subtle Radar Grid
  ctx.strokeStyle = p.grid;
  ctx.lineWidth = 1;
  for (let x = 0; x <= WORLD_W; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, WORLD_H);
    ctx.stroke();
  }
  for (let y = 0; y <= WORLD_H; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD_W, y);
    ctx.stroke();
  }

  // Approach Extended Centerline & ILS Distance Markers (18L / 36R)
  ctx.save();
  ctx.strokeStyle = 'rgba(6, 182, 212, 0.35)';
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.2;
  const isSouthApp = state.runwayDir === 'SOUTH';
  ctx.beginPath();
  if (isSouthApp) {
    ctx.moveTo(X_RWY_EAST, -160);
    ctx.lineTo(X_RWY_EAST, RWY_EAST.y1);
  } else {
    ctx.moveTo(X_RWY_EAST, RWY_EAST.y2);
    ctx.lineTo(X_RWY_EAST, WORLD_H + 160);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = '600 9px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  [1, 3, 5].forEach((nm) => {
    const yTick = isSouthApp ? RWY_EAST.y1 - nm * 44 : RWY_EAST.y2 + nm * 44;
    ctx.strokeStyle = nm === 1 ? 'rgba(245, 158, 11, 0.65)' : 'rgba(6, 182, 212, 0.45)';
    ctx.beginPath();
    ctx.moveTo(X_RWY_EAST - 10, yTick);
    ctx.lineTo(X_RWY_EAST + 10, yTick);
    ctx.stroke();
    ctx.fillStyle = nm === 1 ? '#fbbf24' : '#38bdf8';
    ctx.fillText(nm === 1 ? '1NM (DA)' : `${nm}NM`, X_RWY_EAST + 14, yTick);
  });
  ctx.restore();

  // Apron Pads
  ctx.fillStyle = p.apron;
  ctx.beginPath();
  ctx.roundRect(82, 194, 280, 654, 12);
  ctx.roundRect(796, 206, 260, 510, 12);
  ctx.fill();

  // Taxiway Pavement
  ctx.strokeStyle = p.taxiway;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 16;

  const drawLine = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  // Vertical Parallel Taxiways D, C, B, A
  drawLine(X_TWY_D, Y_H1 - 34, X_TWY_D, Y_H7 + 34);
  drawLine(X_TWY_C, Y_H1, X_TWY_C, Y_H7);
  drawLine(X_TWY_B, Y_H1 - 34, X_TWY_B, Y_H7 + 34);
  drawLine(X_TWY_A, Y_H1, X_TWY_A, Y_H7);

  // Curved End-Around Taxiways (Route North & Route South)
  traceCurvedEat(ctx, true);
  ctx.stroke();
  traceCurvedEat(ctx, false);
  ctx.stroke();

  // Cross-Runway Connectors H1-H7
  drawLine(X_TWY_D, Y_H1, X_TWY_A, Y_H1);
  drawLine(X_TWY_D, Y_H2, X_RWY_EAST, Y_H2);
  drawLine(X_TWY_C, Y_H3, X_RWY_EAST, Y_H3);
  drawLine(X_TWY_D, Y_H4, X_TWY_A, Y_H4);
  drawLine(X_TWY_C, Y_H5, X_RWY_EAST, Y_H5);
  drawLine(X_TWY_D, Y_H6, X_RWY_EAST, Y_H6);
  drawLine(X_TWY_D, Y_H7, X_TWY_A, Y_H7);

  // Angled Rapid Exit Taxiways (RETs off East Runway 18L/36R -> TWY B & TWY A)
  ctx.lineWidth = 13;
  drawLine(X_RWY_EAST, 520, X_TWY_B, Y_H5 + 14);
  drawLine(X_RWY_EAST, 520, X_TWY_A, Y_H5);
  drawLine(X_RWY_EAST, 425, X_TWY_B, Y_H3 - 14);
  drawLine(X_RWY_EAST, 425, X_TWY_A, Y_H3);

  // EAT Highlight Overlay
  if (state.layers.eatHighlight) {
    const eatActive = state.eatEnabled && state.weather !== 'LVP';
    ctx.save();
    ctx.strokeStyle = eatActive ? p.eatStroke : 'rgba(244, 63, 94, 0.45)';
    ctx.lineWidth = 20;
    ctx.globalAlpha = eatActive ? 0.22 : 0.12;
    traceCurvedEat(ctx, true);
    ctx.stroke();
    traceCurvedEat(ctx, false);
    ctx.stroke();
    ctx.restore();
  }

  // Taxiway Yellow Centerlines
  ctx.strokeStyle = p.taxiLine;
  ctx.lineWidth = 1.4;
  drawLine(X_TWY_D, Y_H1 - 34, X_TWY_D, Y_H7 + 34);
  drawLine(X_TWY_C, Y_H1, X_TWY_C, Y_H7);
  drawLine(X_TWY_B, Y_H1 - 34, X_TWY_B, Y_H7 + 34);
  drawLine(X_TWY_A, Y_H1, X_TWY_A, Y_H7);
  traceCurvedEat(ctx, true);
  ctx.stroke();
  traceCurvedEat(ctx, false);
  ctx.stroke();
  [Y_H1, Y_H4, Y_H7].forEach((y) => drawLine(X_TWY_D, y, X_TWY_A, y));
  [Y_H2, Y_H6].forEach((y) => drawLine(X_TWY_D, y, X_RWY_EAST, y));
  [Y_H3, Y_H5].forEach((y) => drawLine(X_TWY_C, y, X_RWY_EAST, y));
  drawLine(X_RWY_EAST, 520, X_TWY_B, Y_H5 + 14);
  drawLine(X_RWY_EAST, 520, X_TWY_A, Y_H5);
  drawLine(X_RWY_EAST, 425, X_TWY_B, Y_H3 - 14);
  drawLine(X_RWY_EAST, 425, X_TWY_A, Y_H3);

  // Runways
  drawRunway(ctx, RWY_EAST, p.rwyEast, p.rwyMark, false);
  drawRunway(ctx, RWY_WEST, p.rwyWest, p.rwyMark, true);

  // 365m Spacing Indicator
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1;
  drawLine(X_RWY_WEST + 20, 305, X_RWY_EAST - 16, 305);
  ctx.fillStyle = p.textMuted;
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('近距 365m', (X_RWY_WEST + X_RWY_EAST) / 2, 297);
  ctx.restore();

  // EAT Visual Screens (目视遮蔽屏, 388m off 18R/36L ends)
  [132, 818].forEach((sy) => {
    ctx.save();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(X_RWY_WEST - 26, sy - 3, 52, 6);
    ctx.fillStyle = '#ffffff';
    for (let sx = X_RWY_WEST - 22; sx < X_RWY_WEST + 22; sx += 12) {
      ctx.fillRect(sx, sy - 3, 6, 6);
    }
    ctx.restore();
  });

  // RWSL Runway Status Lights
  if (state.layers.rwsl) {
    const westCol = state.rwsl.westActive ? '#f43f5e' : '#10b981';
    const eastCol = state.rwsl.eastActive ? '#f43f5e' : '#10b981';
    [Y_H1, Y_H2, Y_H4, Y_H6, Y_H7].forEach((y) => {
      drawRwslDot(ctx, X_RWY_WEST - 27, y, westCol, state.rwsl.westActive);
      drawRwslDot(ctx, X_RWY_WEST + 27, y, westCol, state.rwsl.westActive);
    });
    [Y_H1, Y_H4, Y_H7].forEach((y) => {
      drawRwslDot(ctx, X_RWY_EAST + 22, y, eastCol, state.rwsl.eastActive);
    });
  }

  // Taxiway & Holding Point Labels
  if (state.layers.taxiNames) {
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const drawBadge = (txt: string, x: number, y: number, bg = '#1e293b', fg = '#f59e0b') => {
      const w = Math.max(18, txt.length * 7 + 8);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - 8, w, 16, 3);
      ctx.fill();
      ctx.fillStyle = fg;
      ctx.fillText(txt, x, y + 0.5);
    };
    drawBadge('TWY D', X_TWY_D, 420);
    drawBadge('TWY C', X_TWY_C, 420);
    drawBadge('TWY B', X_TWY_B, 420);
    drawBadge('TWY A', X_TWY_A, 420);
    ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7'].forEach((h, i) => {
      const ys = [Y_H1, Y_H2, Y_H3, Y_H4, Y_H5, Y_H6, Y_H7];
      drawBadge(h, (X_TWY_B + X_RWY_WEST) / 2, ys[i] - 13, 'rgba(15,23,42,0.85)', '#94a3b8');
    });

    const eatOn = state.eatEnabled && state.weather !== 'LVP';
    drawBadge(
      eatOn ? '北绕滑 Route North (1603m · C类)' : '北绕滑 [已关闭]',
      (X_TWY_B + X_TWY_D) / 2,
      Y_EAT_NORTH - 18,
      eatOn ? 'rgba(6,182,212,0.2)' : 'rgba(244,63,94,0.2)',
      eatOn ? '#22d3ee' : '#fb7185',
    );
    drawBadge(
      eatOn ? '南绕滑 Route South (1620m · C类)' : '南绕滑 [已关闭]',
      (X_TWY_B + X_TWY_D) / 2,
      Y_EAT_SOUTH + 18,
      eatOn ? 'rgba(6,182,212,0.2)' : 'rgba(244,63,94,0.2)',
      eatOn ? '#22d3ee' : '#fb7185',
    );

    HOLDING_POINTS.forEach((hp) => {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.textMuted;
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillText(hp.id, hp.x + (hp.x === X_TWY_B ? 16 : -16), hp.y);
    });
  }

  // Terminals T2 & T1
  drawTerminal(ctx, X_T2_BLDG, 206, 86, 512, 'T2 航站楼', '国内主力枢纽 (登机口21-57)', p);
  drawTerminal(ctx, X_T1_BLDG, 224, 76, 476, 'T1 航站楼', '国际/港澳台 + 国内(T01-T19)', p);

  ctx.fillStyle = p.textMuted;
  ctx.font = '600 10px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('4号西远机坪', 142, 778);
  ctx.fillText('(远机口65-68)', 142, 793);

  // Stands + Gate Numbers + Jetbridges
  for (const s of STANDS) {
    drawStand(ctx, s, p);
  }

  // Planned Routes
  if (state.layers.routes) {
    for (const ac of state.flights) {
      if (['TURNAROUND', 'REQ_CLR', 'REQ_PUSH'].includes(ac.phase)) continue;
      const isSel = ac.id === state.selectedFlightId;
      if (!isSel && (ac.phase === 'APPROACH' || ac.phase === 'REQ_LAND')) continue;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ac.x, ac.y);
      for (let i = ac.wpIdx; i < ac.waypoints.length; i++) {
        ctx.lineTo(ac.waypoints[i].x, ac.waypoints[i].y);
      }
      ctx.strokeStyle = isSel
        ? '#38bdf8'
        : ac.dir === 'ARR'
          ? 'rgba(6, 182, 212, 0.28)'
          : 'rgba(16, 185, 129, 0.25)';
      ctx.lineWidth = isSel ? 2.4 : 1.2;
      ctx.setLineDash(isSel ? [6, 4] : [3, 4]);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Live Wake Separation Indicators between consecutive approaching aircraft
  if (state.queues.arr.length >= 2) {
    const arrQ = state.queues.arr;
    for (let i = 1; i < arrQ.length; i++) {
      const prev = arrQ[i - 1];
      const curr = arrQ[i];
      if (prev.phase === 'LANDING' || curr.sepAheadNm === null) continue;
      const wakeMin = curr.cat === 'E' ? 3.0 : 2.2;
      const col =
        curr.sepAheadNm < wakeMin
          ? '#f43f5e'
          : curr.sepAheadNm < wakeMin + 0.8
            ? '#f59e0b'
            : '#10b981';
      const midY = (prev.y + curr.y) / 2;
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(X_RWY_EAST - 24, prev.y);
      ctx.lineTo(X_RWY_EAST - 24, curr.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = p.labelBg;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(X_RWY_EAST - 74, midY - 8, 46, 16, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.font = '700 8.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Δ${curr.sepAheadNm}NM`, X_RWY_EAST - 51, midY + 0.5);
      ctx.restore();
    }
  }

  // FOD Patrol Vehicle on East Runway 18L/36R when active
  if (state.fodPatrol.active) {
    ctx.save();
    ctx.fillStyle = 'rgba(244, 63, 94, 0.14)';
    ctx.fillRect(RWY_EAST.x - RWY_EAST.w / 2, RWY_EAST.y1, RWY_EAST.w, RWY_EAST.y2 - RWY_EAST.y1);
    const fy = state.fodPatrol.y;
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(X_RWY_EAST - 6, fy - 8, 12, 16, 3);
    ctx.fill();
    ctx.stroke();
    const flash = Math.sin(performance.now() / 120) > 0;
    ctx.fillStyle = flash ? '#ef4444' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(X_RWY_EAST, fy, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.font = '700 9px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`场务巡道车 (${Math.ceil(state.fodPatrol.timer)}s)`, X_RWY_EAST + 18, fy + 3);
    ctx.restore();
  }

  // Aircraft Icons, GSE Vehicles & Data Tags
  for (const ac of state.flights) {
    drawAircraft(ctx, ac, p);
  }

  // Compass North
  ctx.save();
  ctx.translate(WORLD_W - 42, 46);
  ctx.strokeStyle = p.textMuted;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#06b6d4';
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(4, -2);
  ctx.lineTo(-4, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = p.text;
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('N', 0, 9);
  ctx.restore();

  ctx.restore();
}
