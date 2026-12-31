export function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function angleDeg(x1: number, y1: number, x2: number, y2: number): number {
  const rad = Math.atan2(x2 - x1, -(y2 - y1));
  return ((rad * 180) / Math.PI + 360) % 360;
}

export function lerpAngle(a: number, b: number, t: number): number {
  const diff = ((b - a + 540) % 360) - 180;
  return (a + diff * t + 360) % 360;
}
