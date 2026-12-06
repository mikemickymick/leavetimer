import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

import { planAlerts, alertMessage } from './plan';

export { ALERT_OPTIONS, DEFAULT_ALERTS, nextOccurrence } from './plan';

const CHANNEL_ID = 'leave-alerts';
const TAG = 'leave-timer';

export function configureNotifications(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Asks for notification (and, on Android 12+, exact alarm) permission. Returns false if notifications are denied. */
export async function ensurePermissions(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Leave alerts',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 400, 200, 400],
    });
  }

  let { granted } = await Notifications.getPermissionsAsync();
  if (!granted) ({ granted } = await Notifications.requestPermissionsAsync());
  if (!granted) return false;

  if (Platform.OS === 'android') {
    const exact = await Notifications.getExactAlarmPermissionsAsync();
    // Without this, Android may deliver alerts minutes late. Not fatal, so ignore a refusal.
    if (!exact.granted && exact.canAskAgain) {
      await Notifications.requestExactAlarmPermissionsAsync().catch(() => undefined);
    }
  }
  return true;
}

export async function cancelLeaveAlerts(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content.data?.tag === TAG)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

/** Replaces any existing plan with alerts for the given leave time. Returns the number scheduled. */
export async function scheduleLeaveAlerts(leaveAt: Date, minutesBefore: number[]): Promise<number> {
  await cancelLeaveAlerts();
  const plan = planAlerts(leaveAt, minutesBefore);
  for (const { minutesLeft, fireAt } of plan) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Leave Timer',
        body: alertMessage(minutesLeft),
        sound: 'default',
        data: { tag: TAG, leaveAt: leaveAt.getTime() },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: fireAt,
        channelId: CHANNEL_ID,
        delivery: 'alarmClock',
      },
    });
  }
  return plan.length;
}

/** Recovers the active leave time from the OS schedule, so the app needs no storage of its own. */
export async function getActiveLeaveTime(): Promise<Date | null> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const times = scheduled
    .filter((n) => n.content.data?.tag === TAG)
    .map((n) => Number(n.content.data?.leaveAt))
    .filter((t) => Number.isFinite(t) && t > Date.now());
  return times.length ? new Date(Math.max(...times)) : null;
}
