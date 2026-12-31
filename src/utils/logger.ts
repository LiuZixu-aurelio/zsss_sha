import { state } from '@/state/store';
import type { LogLevel } from '@/types';
import { fmtTime } from '@/utils/format';

let onLogUpdate: (() => void) | null = null;

export function setOnLogUpdate(cb: (() => void) | null): void {
  onLogUpdate = cb;
}

export function addLog(
  freq: string,
  callsign: string,
  msg: string,
  level: LogLevel = 'info',
): void {
  state.logs.unshift({
    time: fmtTime(state.simTimeSec),
    freq,
    callsign,
    msg,
    level,
  });
  if (state.logs.length > 100) state.logs.pop();
  if (state.activeTab === 'logs' && onLogUpdate) {
    onLogUpdate();
  }
}

export function showToast(msg: string, type: LogLevel = 'info'): void {
  if (typeof document === 'undefined') return;
  const box = document.getElementById('toastBox');
  if (!box) return;

  const el = document.createElement('div');
  const colors: Record<LogLevel, string> = {
    info: 'border-cyan-500/50 bg-slate-900/95 text-cyan-300',
    success: 'border-emerald-500/50 bg-slate-900/95 text-emerald-300',
    warn: 'border-amber-500/50 bg-slate-900/95 text-amber-300',
    error: 'border-rose-500/50 bg-slate-900/95 text-rose-300',
  };
  el.className = `px-3 py-2 rounded-lg border text-xs shadow-lg backdrop-blur transition-opacity duration-300 ${colors[type] || colors.info}`;
  el.textContent = msg;
  box.appendChild(el);
  window.setTimeout(() => {
    el.style.opacity = '0';
    window.setTimeout(() => el.remove(), 300);
  }, 2800);
}
