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

export const APP_TITLE = "It's Time To Go!";

import type { Voice } from './voices';

/** Notification text: the chosen voice's spoken line, so the banner matches what you hear. */
export function alertMessage(voice: Voice, minutesLeft: number): string {
  return voice.lines[minutesLeft as keyof Voice['lines']] ?? APP_TITLE;
}

/** Short label for the upcoming alerts list. */
export function alertLabel(minutesLeft: number): string {
  if (minutesLeft === 0) return 'Time to go';
  if (minutesLeft === 60) return '1 hour left';
  return `${minutesLeft} mins left`;
}

/** Pure planning step: which alerts fire when. Past alerts are dropped. */
export function planAlerts(leaveAt: Date, minutesBefore: number[], now: Date = new Date()) {
  return [...new Set(minutesBefore)]
    .sort((a, b) => b - a)
    .map((m) => ({ minutesLeft: m, fireAt: new Date(leaveAt.getTime() - m * 60_000) }))
    .filter((a) => a.fireAt.getTime() > now.getTime());
}

export type BarTick = { minutesLeft: number; at: number; final: boolean };

/** Minimum length of the countdown bar's window. */
export const MIN_BAR_WINDOW_MINS = 30;

/**
 * Where the countdown bar starts. The bar covers twice the earliest alert's lead (at least 30 minutes) before
 * leaving, or less if the timer was set later than that. Without this, a timer set many hours ahead (e.g. for
 * tomorrow) squashes every tick into the last sliver of the bar.
 */
export function barStart(setAt: number, leaveAt: number, alertMinutes: number[]): number {
  const windowMins = Math.max(MIN_BAR_WINDOW_MINS, 2 * Math.max(0, ...alertMinutes));
  return Math.max(setAt, leaveAt - windowMins * 60_000);
}

/**
 * Countdown bar geometry. `progress` and each tick's `at` run 0..1 from `start` (see barStart) to the leave time.
 * The final tick is the last alert before leaving (the red one); `redFrom` is where the red zone starts.
 * The leave-time alert (0 mins) is the end of the bar, so it gets no tick.
 */
export function countdownBar(setAt: number, leaveAt: number, alertMinutes: number[], now: number) {
  const start = barStart(setAt, leaveAt, alertMinutes);
  const span = Math.max(1, leaveAt - start);
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const mins = [...new Set(alertMinutes)].filter((m) => m > 0).sort((a, b) => b - a);
  const finalMins = mins.length ? mins[mins.length - 1] : null;
  const ticks: BarTick[] = mins
    .map((m) => ({ minutesLeft: m, at: clamp((leaveAt - m * 60_000 - start) / span), final: m === finalMins }))
    .filter((t) => t.at > 0);
  const final = ticks.find((t) => t.final);
  return { start, progress: clamp((now - start) / span), ticks, redFrom: final ? final.at : 1 };
}
