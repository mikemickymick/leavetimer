// Pure scheduling logic, free of React Native imports so it can be unit tested in Node.

export const ALERT_OPTIONS = [60, 30, 15, 10, 5, 0] as const;
export const DEFAULT_ALERTS: number[] = [30, 15, 10, 5, 0];

/** Resolves a picked clock time to the next future occurrence (today or tomorrow). */
export function nextOccurrence(picked: Date, now: Date = new Date()): Date {
  const target = new Date(now);
  target.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
  if (target.getTime() <= now.getTime()) target.setDate(target.getDate() + 1);
  return target;
}

export function alertMessage(minutesLeft: number): string {
  if (minutesLeft === 0) return 'Time to leave!';
  if (minutesLeft === 60) return 'You have 1 hour left';
  return `You have ${minutesLeft} mins left`;
}

/** Pure planning step: which alerts fire when. Past alerts are dropped. */
export function planAlerts(leaveAt: Date, minutesBefore: number[], now: Date = new Date()) {
  return [...new Set(minutesBefore)]
    .sort((a, b) => b - a)
    .map((m) => ({ minutesLeft: m, fireAt: new Date(leaveAt.getTime() - m * 60_000) }))
    .filter((a) => a.fireAt.getTime() > now.getTime());
}
