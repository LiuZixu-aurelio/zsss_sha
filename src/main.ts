import '@/styles/main.css';

import { setOnStateChange } from '@/commands/atcCommands';
import { seedInitialFlights } from '@/engine/flightFactory';
import { computeQueuesAndTelemetry, updateSimulation } from '@/engine/simulation';
import { drawAirport, resizeCanvas } from '@/renderer/radarRenderer';
import { bindEvents } from '@/ui/bindings';
import { refreshIcons } from '@/ui/icons';
import { renderLogs, syncUI } from '@/ui/renderers';
import { setOnLogUpdate } from '@/utils/logger';

let lastFrame = performance.now();
let uiAccum = 0;

function tick(now: number): void {
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;

  updateSimulation(dt);
  drawAirport();

  uiAccum += dt;
  if (uiAccum >= 0.3) {
    uiAccum = 0;
    syncUI();
  }
  requestAnimationFrame(tick);
}

function bootstrap(): void {
  setOnLogUpdate(renderLogs);
  setOnStateChange(syncUI);

  refreshIcons();
  resizeCanvas();
  seedInitialFlights();
  computeQueuesAndTelemetry();
  bindEvents();
  syncUI();
  renderLogs();

  lastFrame = performance.now();
  requestAnimationFrame(tick);
}

if (document.readyState === 'complete') {
  bootstrap();
} else {
  window.addEventListener('load', bootstrap, { once: true });
}
